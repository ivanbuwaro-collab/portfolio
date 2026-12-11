/* A pointed brush laid on smooth paper. The welded print is opaque.
   A narrow, loaded rim follows each gesture, including its mirrored copy. */
(() => {
  'use strict';
  const ink = '#19191a';
  const cache = new WeakMap();
  const clamp = v => Math.min(1,Math.max(0,v));
  const fmt = n => Math.round(n*100)/100;
  const xy = (x,y) => fmt(x)+' '+fmt(y);
  function rand(n) {
    n = Math.imul(n ^ (n >>> 16),0x7feb352d);
    n = Math.imul(n ^ (n >>> 15),0x846ca68b);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }
  function field(seed,t) {
    const j = Math.floor(t), u = t-j;
    return rand(seed+j)*(1-u) + rand(seed+j+1)*u;
  }
  // Midpoint quadratics smooth joins but keep the capillary edge visible.
  function contour(points) {
    const mid = (a,b) => xy((a[0]+b[0])/2,(a[1]+b[1])/2);
    let d = 'M'+mid(points.at(-1),points[0]);
    for (let i=0; i<points.length; i++) {
      const p=points[i];
      d += (i%5 ? 'T' : 'Q'+xy(p[0],p[1])+' ')+mid(p,points[(i+1)%points.length]);
    }
    return d+'Z';
  }
  function pool(p,r,seed,grain) {
    const points=[];
    for (let j=0;j<20;j++) {
      const a=j*Math.PI/10;
      const radius=r*(1.022 + grain*(.06*Math.sin(a*3+seed) + .09*(rand(seed+j)-.5)));
      points.push([p.x+radius*Math.cos(a),p.y+radius*Math.sin(a)*.95]);
    }
    return contour(points);
  }
  function impression(rails,stroke,edge,grain,seed) {
    const cached=cache.get(rails);
    if (cached && cached.edge===edge && cached.grain===grain) return cached;
    const left=[],right=[],wick=[];
    const length=rails.at(-1).s;
    const width=stroke.width;
    const minHalf=Math.max(edge*.46,stroke.finger ? 1.15 : .54);
    const short=clamp(1-length/Math.max(6,width*.68));
    for (const p of rails) {
      const wet=1/(1+1.4*p.speed);
      const t=clamp(Math.min(p.s,length-p.s)/Math.min(length*.32,13));
      const tip=t*(2-t);
      const extra=Math.min(width*.09,3.3)*(.28+.72*wet);
      const base=minHalf*(.77+.23*tip) + p.half + extra*tip + width*.088*short;
      const tooth=grain*tip*(.19+Math.sqrt(base)*.24)*(.75+.8*wet);
      for (const side of [-1,1]) {
        const id=seed+side*8192;
        const pulp=field(id,p.s/4.1);
        const patch=field(id+761,p.s/26);
        const radius=base+tooth*(pulp+patch-.8);
        const nx=p.nx*side,ny=p.ny*side;
        const x=p.x+nx*radius, y=p.y+ny*radius;
        (side<0?left:right).push([x,y]);
        // Keep small slips of absorbed pigment attached to the wet lip.
        if (tooth>.2 && pulp>.64 && patch>.42) {
          const r=tooth*(.45+pulp);
          wick.push('M'+xy(x+ny*2.4-nx*r,y-nx*2.4-ny*r)+
            'Q'+xy(x+nx*r*1.8,y+ny*r*1.8)+' '+xy(x-ny*3-nx*r,y+nx*3-ny*r)+'Z');
        }
      }
    }
    const result={edge,grain,body:contour(left.concat(right.reverse())),wick:wick.join('')};
    cache.set(rails,result);
    return result;
  }
  function layers(d,edge,amount,strokes=[],openLast=false) {
    const paths=[];
    const grain=clamp(Number(amount)||0);
    edge=Math.max(.1,Number(edge)||2.2);
    // Nib.path has already welded overlapping strokes and mirrored the geometry.
    // The core also covers sharp reversals where the two normals change sides.
    if (d) paths.push({d,fill:ink,'fill-rule':'nonzero',stroke:ink,'stroke-width':edge*.44,'stroke-linejoin':'round'});
    for (const stroke of strokes) {
      const rails=Nib.railSamples(stroke);
      if (!rails.length) continue;
      const start=rails[0], seed=Math.round(start.x*71)+Math.round(start.y*131);
      const add=(path,opacity=1)=>{
        if (!path) return;
        const layer={d:path,fill:ink};
        if (opacity!==1) layer.opacity=opacity;
        paths.push(layer);
        if (stroke.mirror) paths.push({...layer,transform:'translate(1000 0) scale(-1 1)'});
      };
      const pools=(stroke.pools || []).filter(p=>p.index<stroke.points.length && p.strength>0);
      if (rails.length===1) {
        const first=stroke.points[0];
        // When the same stroke is replayed partially, no future hold may leak in.
        const dwell=pools[0]?.strength ?? (stroke.points.length===1 && !stroke.pools && !(openLast && stroke===strokes.at(-1))
          ? clamp(((stroke.liftTime??first.t)-first.t-340)/1000) : 0);
        const r=(start.half*1.75+edge*.51)*(1+.88*Math.sqrt(dwell));
        add(pool(start,r,seed,grain));
      } else {
        const mark=impression(rails,stroke,edge,grain,seed);
        add(mark.wick,.45);
        add(mark.body);
        for (const p of pools) {
          const r=(stroke.width*.21+edge*.55)*(1+.87*Math.sqrt(p.strength));
          add(pool(p,r,seed+p.index,grain));
        }
      }
    }
    return paths;
  }
  globalThis.SolidInk={layers};
})();
