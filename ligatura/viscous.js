/* Elastic ink. Sample the two banks of each deposit, then stretch filaments
   through the empty space between facing banks. Units are sheet coordinates. */
(() => {
  'use strict';
  const cache = new WeakMap();
  const mirror = 'translate(1000 0) scale(-1 1)';
  const black = '#131316';
  const clamp = (n,lo=0,hi=1) => Math.max(lo,Math.min(hi,n));
  const xy = (x,y) => Math.round(x*100)/100+' '+Math.round(y*100)/100;
  const at = p => xy(p.x,p.y);
  const offset = (p,dx,dy,t) => xy(p.x+dx*t,p.y+dy*t);
  function random(seed) {
    let x = Math.imul(seed ^ (seed>>>16),0x7feb352d);
    x = Math.imul(x ^ (x>>>15),0x846ca68b);
    return ((x ^ (x>>>16))>>>0)/4294967296;
  }
  function noise(seed,u) {
    const i=Math.floor(u), t=u-i;
    return random(seed+i)*(1-t)+random(seed+i+1)*t;
  }
  function bead(p,r) {
    const k=r*.5523, {x,y}=p;
    return 'M'+xy(x-r,y)+'C'+xy(x-r,y-k)+' '+xy(x-k,y-r)+' '+xy(x,y-r)+
      'S'+xy(x+r,y-k)+' '+xy(x+r,y)+' '+xy(x+k,y+r)+' '+xy(x,y+r)+
      ' '+xy(x-r,y+k)+' '+xy(x-r,y)+'Z';
  }

  // A slow bend holds a high, glossy ridge of ink. Its narrow reflections
  // break into flecks at the dry side, following the contour of the nib.
  function body(row) {
    if (row.length===1) {
      const p=row[0], r=p.half, dot=(x,y)=>({x:p.x+x*r,y:p.y+y*r});
      const at=(x,y)=>xy(p.x+x*r,p.y+y*r);
      const crescent='M'+at(-.84,.14)+'C'+at(-.94,-.5)+' '+at(-.32,-1.11)+' '+at(.42,-.69)+'Q'+at(-.56,-.81)+' '+at(-.84,.14)+'Z';
      const glint='M'+at(-.75,-.23)+'Q'+at(-.47,-.83)+' '+at(-.04,-.7)+'Q'+at(-.43,-.55)+' '+at(-.75,-.23)+'Z';
      return [{d:bead(p,r),fill:black},{d:crescent,fill:'#444449'},
        {d:glint+bead(dot(.16,-.67),.067*r),fill:'#dfded9'}];
    }
    const dark=[], light=[], shine=[];
    function band(paths,centre,radius) {
      const left=[], right=[];
      function flush() {
        if (left.length>1) paths.push('M'+left.join('L')+'L'+right.reverse().join('L')+'Z');
        left.length=right.length=0;
      }
      for (const p of row) {
        const c=centre(p)*p.half, r=radius(p);
        const lo=offset(p,p.nx,p.ny,c-r), hi=offset(p,p.nx,p.ny,c+r);
        if (r<.015) {
          if (left.length>1) {
            left.push(lo); right.push(hi);
            flush();
          }
          left[0]=lo; right[0]=hi;
        } else {
          left.push(lo); right.push(hi);
        }
      }
      flush();
    }
    band(dark,()=>0,p=>p.half);
    band(light,p=>-.72+.05*p.grain,p=>p.half*(.10+.09*p.glaze));
    band(shine,p=>-.69+.10*p.glaze,p=>Math.min(2.1,p.half*.12)*clamp(3*p.glaze-1.25));
    band(shine,p=>.83-.08*p.glaze,p=>Math.min(.9,p.half*.04)*clamp(5*p.grain-3.85));
    return [{d:dark.join(''),fill:black},{d:light.join(''),fill:'#252529'},
      {d:shine.join(''),fill:'#b9b6b3',opacity:.72}];
  }
  function track(stroke,edge,paint) {
    const rails=Nib.railSamples(stroke);
    const saved=cache.get(stroke);
    if (saved && saved.rails===rails && saved.edge===edge && saved.paint===paint &&
        saved.mirror===stroke.mirror) return saved;
    const width=clamp(stroke.width,1,180);
    const length=rails.at(-1).s;
    const seed=Math.round(rails[0].x*5)+Math.round(rails[0].y*7)*349;
    const samples=paint ? Nib.sampleStroke(stroke.points) : [];
    const row=rails.map((p,i) => {
      if (!paint) {
        // Contour pens deposit ink on the outline, leaving a clear centre.
        const wide=stroke.brush?.mode==='fold' || stroke.brush?.mode==='monotype' || stroke.brush?.mode==='coral';
        const half=wide ? width*(.12+.23*Math.abs(.88*p.nx-.47*p.ny))*
          clamp(Math.min(p.s,length-p.s)/width) : p.half;
        return {...p,i,half};
      }
      const a=samples[Math.max(0,i-2)], b=samples[Math.min(i+2,samples.length-1)];
      const speed=b.t>a.t ? (b.s-a.s)/(b.t-a.t) : 1;
      const pressure=samples[i].p ?? .55+.42/(1+speed);
      const face=Math.abs(.86*p.nx-.51*p.ny);
      const grain=noise(seed,p.s/4.8);
      const glaze=noise(seed+1234,p.s/31)*.65+grain*.35;
      const radius=width*(.10+.38*pressure)*(.30+.70*face)+edge*.37;
      const taper=clamp(Math.min(p.s,length-p.s)/Math.min(.39*length,width*1.63+8));
      const half=length ? radius*Math.sin(taper*Math.PI*.5)*(.952+.091*grain)*clamp(length/width) : p.half*2.48+edge*.38;
      return {...p,half,grain,glaze,speed,i};
    });
    const result={edge,rails,paint,mirror:stroke.mirror,row,seed,body:paint ? body(row) : []};
    if (stroke.mirror) result.flipped=row.map(p=>({...p,x:1000-p.x,nx:-p.nx}));
    cache.set(stroke,result);
    return result;
  }

  // A coarse grid covers earlier strokes and the returning part of this one.
  // Probe every fourth rail. An ordinary bend has too little arc length
  // between samples to qualify for a bridge back onto its own stroke.
  const cell=105;
  const key=(x,y)=>x*65536+y;
  function index(row,grid,mirrored) {
    for (let i=0;i<row.length;i+=4) {
      const p=row[i];
      const id=key(Math.floor(p.x/cell),Math.floor(p.y/cell));
      if (!grid.has(id)) grid.set(id,[]);
      grid.get(id).push({row,p,mirrored});
    }
  }
  function closest(row,p,grid,reach,bridges) {
    const x0=Math.floor((p.x-reach)/cell),x1=Math.floor((p.x+reach)/cell);
    const y0=Math.floor((p.y-reach)/cell),y1=Math.floor((p.y+reach)/cell);
    let best, top=0;
    for (let x=x0;x<=x1;x++) for (let y=y0;y<=y1;y++) {
      const bucket=grid.get(key(x,y));
      if (!bucket) continue;
      for (const {row:other,p:q,mirrored} of bucket) {
        const dx=q.x-p.x,dy=q.y-p.y;
        const d=Math.sqrt(dx*dx+dy*dy);
        if (row===other && p.s-q.s<d*1.42+35) continue;
        const gap=d-p.half-q.half;
        if (gap<14 || gap>reach || q.half<.45) continue;
        const side=(p.nx*dx+p.ny*dy)/d;
        const facing=-(q.nx*dx+q.ny*dy)/d;
        if (Math.abs(side)<.51 || Math.abs(facing)<.42) continue;
        const score=Math.abs(side*facing)*(.9+.1*clamp(q.half/9))*
          (1-.45*gap/reach)*(.25+.75*clamp((gap-16)/58));
        if (score>top) {
          const mx=(p.x+q.x)/2,my=(p.y+q.y)/2;
          if (bridges.some(b=>(b.mx-mx)**2+(b.my-my)**2<135**2)) continue;
          best={p,q,other,score,gap,mx,my,mirrored};
          top=score;
        }
      }
    }
    return top>.27 ? best : null;
  }
  function anchor(row,i,target) {
    const p=row[i];
    const side=Math.sign(p.nx*(target.x-p.x)+p.ny*(target.y-p.y));
    const bank=delta=>{
      const q=row[clamp(i+delta,0,row.length-1)];
      const distance=side*Math.max(0,q.half-.55);
      return {x:q.x+q.nx*distance,y:q.y+q.ny*distance};
    };
    return {...bank(0),half:p.half,bank};
  }
  function meniscus(a,dx,dy,span,bias,point) {
    const n=Math.max(1,Math.round(span/3.2));
    const left=a.bank(-Math.ceil(n*(1+bias))), right=a.bank(Math.ceil(n*(1-bias)));
    const neck=offset(a,dx,dy,span*.06);
    return 'M'+at(left)+'Q'+neck+' '+point+'Q'+neck+' '+at(right)+
      'L'+at(a.bank(Math.round(n*.5)))+'L'+offset(a,dx,dy,-Math.min(a.half*.7,2.5))+
      'L'+at(a.bank(-Math.round(n*.5)))+'Z';
  }
  function filament(a,b,r,bow,snap) {
    const length=Math.hypot(b.x-a.x,b.y-a.y);
    if (length<12) return [];
    const dx=(b.x-a.x)/length,dy=(b.y-a.y)/length;
    const control={x:(a.x+b.x)/2-dy*bow,y:(a.y+b.y)/2+dx*bow};
    // Place the tapered tips directly on the taut quadratic, even for an
    // asymmetric film. At rupture the two halves recoil along the tangents.
    const fan=(p,sign,scale)=>{
      const span=Math.min(length*.22,3+Math.sqrt(p.half)*5.6)*clamp(r*1.7,.48,1.15)*scale;
      const t=span/length;
      const bend=bow*2*t*(snap ? 1 : 1-t);
      const point=xy(p.x+dx*sign*span-dy*bend,p.y+dy*sign*span+dx*bend);
      return meniscus(p,dx*sign,dy*sign,span,sign*clamp(bow/14,-.45,.45),point);
    };
    let film=fan(a,1,1)+fan(b,-1,1);
    let line='M'+at(a)+'Q'+at(control)+' '+at(b);
    if (snap) {
      const tip=(p,t)=>({x:p.x+(control.x-p.x)*t,y:p.y+(control.y-p.y)*t});
      const u=tip(a,.72),v=tip(b,.51);
      line='M'+at(a)+'L'+at(u)+'M'+at(b)+'L'+at(v);
      film+=bead(u,r*5.2)+bead(v,r*3.9)+bead(tip(a,.86),r*2.1);
    } else if (bow>4.5 && r>.5) {
      film+=bead({x:(a.x+control.x*2+b.x)/4,y:(a.y+control.y*2+b.y)/4},r*3.5);
    }
    return [{d:fan(a,1,1.45)+fan(b,-1,1.32),fill:black,opacity:.38},
      {d:film,fill:black},{d:line,stroke:black,'stroke-width':r*2,fill:'none'}];
  }
  function bundle(row,pair,amount,seed) {
    const {p,q,other,gap}=pair;
    const alignment=p.nx*q.nx+p.ny*q.ny>=0 ? 1 : -1;
    const count=1+Math.floor(amount*(gap>78 ? 3.25 : 2.25));
    const paths=[];
    for (let i=0;i<count;i++) {
      const side=i===1 ? -1 : 1;
      const spread=i===0 ? 0 : side*Math.min(58,gap*.35)*(i===3 ? 1.74 : 1);
      const move=Math.round(spread*(.57+random(seed+i)*.64)/3.2);
      const pull=Math.round(spread*(.36+random(seed+12+i)*.66)/3.2);
      const start=p.i+move, end=q.i+alignment*(i===2 ? -pull : pull);
      if (!row[start] || !other[end]) continue;
      const a=anchor(row,start,other[end]), b=anchor(other,end,row[start]);
      const r=(.36+.61*amount)*(i===0 ? 1 : .47+.29*random(seed+i+91));
      const bow=gap*(random(seed+i+33)-.5)*.23;
      const snap=i===1 && p.speed>1.7;
      paths.push(...filament(a,b,r,bow,snap));
    }
    return paths;
  }
  function threads(track,grid,amount,bridges) {
    const {row,seed}=track;
    if (!amount || row.length<7) return {paths:[],contacts:[]};
    const reach=45+amount*265;
    const paths=[],contacts=[];
    function connect(pair) {
      // The sampled rail indices move slightly while drawing. Tie the
      // strands' sizes and direction to each successive contact instead.
      const bundleSeed=seed+contacts.length*71;
      const {mx,my}=pair;
      contacts.push({mx,my});
      const reflected=track.mirror && pair.mirrored;
      if (reflected) contacts.push({mx:1000-mx,my});
      for (const path of bundle(row,pair,amount,bundleSeed)) {
        paths.push(path);
        if (reflected) paths.push({...path,transform:mirror});
      }
    }
    // Choose a single strongest contact per passage. Leave long quiet
    // stretches between bundles, even when two strokes run in parallel.
    let best=null, start=0, next=0;
    for (let i=4;i<row.length;i+=4) {
      const p=row[i];
      if (p.s<next || p.half<1) continue;
      const pair=closest(row,p,grid,reach,bridges);
      if (pair && (!best || pair.score>best.score)) {
        if (!best) start=p.s;
        best=pair;
      }
      if (best && p.s-start>215) {
        connect(best);
        next=best.p.s+625;
        best=null;
      }
    }
    if (best) connect(best);
    return {paths,contacts};
  }
  function layers(strokes,edge=2.2,amount=.72,{prior=[]}={}) {
    const grid=new Map(), result=[], bridges=[];
    // Prefix tokens invalidate cached contacts whenever any previous ink
    // changes without keeping a strong reference to old drawing histories.
    let prefix=null;
    function add(item,stretch) {
      index(item.row,grid,item.mirror);
      if (item.flipped) index(item.flipped,grid,true);
      if (!item.token || item.prefix!==prefix || item.amount!==stretch) {
        item.prefix=prefix;
        item.amount=stretch;
        item.token={};
        if (item.paint) item.threads=threads(item,grid,clamp(stretch),bridges);
      }
      prefix=item.token;
      if (item.paint) bridges.push(...item.threads.contacts);
    }
    for (const stroke of prior) {
      if (!stroke.points.length || SigilFinish.editsInk(stroke.brush?.mode)) continue;
      const item=track(stroke,stroke.brush?.edge ?? edge,stroke.brush?.mode==='viscous');
      add(item,stroke.brush?.amount ?? amount);
    }
    for (const stroke of strokes) {
      if (!stroke.points.length) continue;
      const item=track(stroke,edge,true);
      add(item,amount);
      result.push(...item.threads.paths);
      for (const layer of item.body) {
        result.push(layer);
        if (stroke.mirror) result.push({...layer,transform:mirror});
      }
    }
    return result;
  }
  globalThis.Viscous={layers};
})();
