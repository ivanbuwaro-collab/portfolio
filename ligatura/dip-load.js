/* A second ink rides one tine of the nib. Its reservoir survives pen lifts.
   Distances are measured on the same pair of edges that form the printed stroke. */
(() => {
  'use strict';
  const recent = [];
  const cellSize = 32;
  const reach = 16;
  const empty = {charge:0, width:0, nx:0, ny:0};
  const clamp = x => Math.min(1,Math.max(0,x));
  const mix = (a,b,t) => a+(b-a)*t;
  function smooth(a,b,x) {
    const t = clamp((x-a)/(b-a));
    return t*t*(3-2*t);
  }
  function key(x,y) { return (x<<16) ^ (y&0xffff); }

  function station(point,reflected,remaining) {
    const x = reflected ? 1000-point.x : point.x;
    const nx = reflected ? -point.nx : point.nx;
    const {y,ny,half,s} = point;
    return {x,y,nx,ny,half,s,charge:smooth(0,.94,remaining),
      redX:x+nx*half, redY:y+ny*half, blackX:x-nx*half, blackY:y-ny*half};
  }

  function place(index,a,b,before,after,tap,order) {
    const redDX = b.redX-a.redX, redDY = b.redY-a.redY;
    const blackDX = b.blackX-a.blackX, blackDY = b.blackY-a.blackY;
    const segment = {a,b,before,after,tap,order,redDX,redDY,blackDX,blackDY,
      redInv:1/(redDX*redDX+redDY*redDY || 1), blackInv:1/(blackDX*blackDX+blackDY*blackDY || 1)};
    const pad = tap ? reach+a.half : reach;
    const x0 = Math.floor((Math.min(a.redX,b.redX,a.blackX,b.blackX)-pad)/cellSize);
    const x1 = Math.floor((Math.max(a.redX,b.redX,a.blackX,b.blackX)+pad)/cellSize);
    const y0 = Math.floor((Math.min(a.redY,b.redY,a.blackY,b.blackY)-pad)/cellSize);
    const y1 = Math.floor((Math.max(a.redY,b.redY,a.blackY,b.blackY)+pad)/cellSize);
    for (let x=x0;x<=x1;x++) {
      for (let y=y0;y<=y1;y++) {
        const id=key(x,y);
        const bucket=index.get(id);
        if (bucket) bucket.push(segment);
        else index.set(id,[segment]);
      }
    }
  }

  function lookup(index,x,y,details) {
    const bucket = index.get(key(Math.floor(x/cellSize),Math.floor(y/cellSize)));
    let bestDistance = reach*reach, best, bestT, bestRedDistance;
    // At an exact overlap the later deposit owns the paper.
    for (let i=(bucket?.length || 0)-1;i>=0;i--) {
      const segment = bucket[i], a = segment.a;
      let distance,t,redDistance;
      if (segment.tap) {
        const r = Math.hypot(x-a.x,y-a.y)-a.half;
        distance=r*r; t=0;
        redDistance=(x-a.redX)**2+(y-a.redY)**2;
      } else {
        const rx=x-a.redX, ry=y-a.redY, bx=x-a.blackX, by=y-a.blackY;
        const rt=clamp((rx*segment.redDX+ry*segment.redDY)*segment.redInv);
        const bt=clamp((bx*segment.blackDX+by*segment.blackDY)*segment.blackInv);
        redDistance=(rx-rt*segment.redDX)**2+(ry-rt*segment.redDY)**2;
        const black=(bx-bt*segment.blackDX)**2+(by-bt*segment.blackDY)**2;
        distance=Math.min(redDistance,black); t=redDistance<=black ? rt : bt;
      }
      // The two prints of a mirrored stroke arrive together. Where their
      // opposite tines coincide on the centre fold, both can contribute red.
      const mirroredTie=best && best.order===segment.order &&
        Math.abs(distance-bestDistance)<1e-8 && redDistance<bestRedDistance;
      if (distance<bestDistance-1e-8 || mirroredTie) {
        bestDistance=distance; bestRedDistance=redDistance; best=segment; bestT=t;
      }
    }
    if (!best) return details ? empty : 0;
    const {a,b} = best;
    let nx=mix(a.nx,b.nx,bestT), ny=mix(a.ny,b.ny,bestT);
    const norm=Math.hypot(nx,ny);
    if (norm>0) { nx/=norm; ny/=norm; }
    const half=mix(a.half,b.half,bestT);
    const offset=(x-mix(a.x,b.x,bestT))*nx + (y-mix(a.y,b.y,bestT))*ny;
    const side=smooth(.15,.83,.5+.5*offset/Math.max(.35,half));
    // The tines touch on a hairline: a little collected ink reaches both.
    const share=mix(.88+.12*side,side,smooth(.45,3.8,half));
    const remaining=mix(best.before,best.after,bestT);
    const charge=share*smooth(0,.94,remaining);
    return details ? {charge,width:2*half,nx:-nx,ny:-ny} : charge;
  }

  function from(strokes,amount,initialRemaining,continuous=false) {
    amount=clamp(Number(amount)||0);
    const seeded=Number.isFinite(initialRemaining);
    const seed=continuous ? 1 : seeded ? clamp(initialRemaining) : null;
    const parts=strokes.map(stroke=>({rails:Nib.railSamples(stroke),mirror:!!stroke.mirror,dip:stroke.dip}));
    const saved=recent.find(item=>item.continuous===continuous && item.amount===amount && item.seed===seed && item.parts.length===parts.length &&
      parts.every((p,i)=>p.rails===item.parts[i].rails && p.mirror===item.parts[i].mirror && p.dip===item.parts[i].dip));
    if (saved) return saved.field;
    const index=new Map();
    const capacity=145 + 875*Math.pow(amount,.92);
    const first=parts.find(p=>p.rails.length);
    const initial=seed ?? (first?.dip===false ? 0 : 1);
    let remaining=amount ? initial : 0;
    const mayPrint=remaining>0 || (amount>0 && parts.some(p=>p.dip===true && p.rails.length));
    const runs=[];
    let order=0;
    for (const {rails,mirror,dip} of parts) {
      if (!rails.length || !mayPrint) continue;
      if (dip===true) remaining=1;
      const tap=rails.length===1;
      let a=station(rails[0],false,remaining), reflectedA=mirror && station(rails[0],true,remaining);
      const run=[], reflectedRun=[];
      if (remaining>0) {
        run.push(a); runs.push(run);
        if (mirror) { reflectedRun.push(reflectedA); runs.push(reflectedRun); }
      }
      for (let i=tap ? 0 : 1;i<rails.length;i++) {
        const p=rails[Math.max(0,i-1)], q=rails[i];
        const before=remaining;
        // A broad, pressed stroke transfers more liquid per travelled unit.
        // Mirroring makes a second print of this deposit without reloading the pen.
        if (!continuous) {
          const cost=tap ? (1.8+p.half*.65) : (q.s-p.s)*(.62+(p.half+q.half)*.026);
          remaining=Math.max(0,remaining-cost/capacity);
        }
        const b=station(q,false,remaining);
        if (before>0 && !tap) run.push(b);
        place(index,a,b,before,remaining,tap,++order);
        a=b;
        if (mirror) {
          const reflectedB=station(q,true,remaining);
          if (before>0 && !tap) reflectedRun.push(reflectedB);
          place(index,reflectedA,reflectedB,before,remaining,tap,order);
          reflectedA=reflectedB;
        }
      }
    }
    const field=(x,y)=>lookup(index,x,y,false);
    field.read=(x,y)=>lookup(index,x,y,true);
    field.continuous=continuous;
    field.remaining=remaining;
    field.runs=runs;
    field.strokes=strokes;
    field.hasColor=runs.length>0;
    recent.unshift({amount,seed,parts,field,continuous});
    if (recent.length>4) recent.pop();
    return field;
  }
  globalThis.DipLoad={from};
})();
