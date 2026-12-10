/* Curved mirror ribbons. Everything, down to the little reflected windows,
   stays editable vector geometry at print size. */
(() => {
  'use strict';

  const cache = new WeakMap();
  const clamp = (v, lo=0, hi=1) => Math.max(lo, Math.min(hi,v));
  const coord = x => Math.round(x*100)/100;
  const xy = (x,y) => coord(x)+' '+coord(y);
  const ease = x => { x=clamp(x); return x*x*(3-2*x); };
  const defs = `
    <radialGradient id="chrome-pearl" cx=".39" cy=".28" r=".76">
      <stop stop-color="#fff"/><stop offset=".26" stop-color="#cad6e3"/>
      <stop offset=".395" stop-color="#8593a8"/><stop offset=".42" stop-color="#222637"/>
      <stop offset=".48" stop-color="#080910"/><stop offset=".68" stop-color="#14161c"/>
      <stop offset=".85" stop-color="#8c929c"/><stop offset=".915" stop-color="#eef6ff"/>
      <stop offset=".957" stop-color="#1a1f2e"/><stop offset="1" stop-color="#070912"/>
    </radialGradient>`;

  // A tap has no tangent. Reflect the same bright canopy and dark horizon
  // in a spherical surface, with the outer rim foreshortened to a crescent.
  function pearl(x,y,r,edge,polish) {
    const point = (a,b) => xy(x+a*r,y+b*r);
    const p = (d,fill,opacity=1) => ({d,fill,opacity:coord(opacity)});
    const disc='M'+point(-1,0)+'a'+xy(r,r)+' 0 1 1 '+xy(2*r,0)+'a'+xy(r,r)+' 0 1 1 '+xy(-2*r,0)+'Z';
    return [
      {d:disc,fill:'url(#chrome-pearl)',stroke:'#0a0b12','stroke-width':coord(edge*.65)},
      p('M'+point(-.98,-.02)+'C'+point(-.52,.25)+' '+point(.36,-.68)+' '+point(.97,-.14)+'C'+point(.25,-.32)+' '+point(.12,.83)+' '+point(-.95,.23)+'Z','#070911'),
      p('M'+point(-.88,-.09)+'Q'+point(-.51,-1.17)+' '+point(.43,-.81)+'Q'+point(.19,-.71)+' '+point(.08,-.53)+'Q'+point(-.54,-.45)+' '+point(-.88,-.09)+'Z','#fff',.46+.54*polish),
      p('M'+point(.14,-.54)+'Q'+point(.27,-.74)+' '+point(.46,-.78)+'L'+point(.53,-.73)+'Q'+point(.35,-.62)+' '+point(.31,-.53)+'Z','#fff',.35+.45*polish),
      p('M'+point(-.94,.25)+'Q'+point(-.71,.48)+' '+point(-.28,.55)+'Q'+point(-.61,.55)+' '+point(-.94,.25)+'Z','#fafbfe',polish),
      p('M'+point(.01,.84)+'Q'+point(.72,.71)+' '+point(.91,.07)+'Q'+point(.87,.75)+' '+point(.01,.84)+'Z','#fff',.45+.55*polish),
      p(disc,'#738198',.36*(1-polish))
    ];
  }

  // Extrude the pen on its local normal. Slow travel opens the middle of
  // the stroke; a fast exit pulls the metal back to a fine point.
  function profile(stroke,rails,width,pools) {
    const points=Nib.sampleStroke(stroke.points);
    const last=rails.length-1, length=rails[last].s;
    const section=rails.map(({x,y,nx,ny,half,s},i)=>{
      const a=points[Math.max(i-4,0)], b=points[Math.min(i+4,last)];
      const speed=b.t>a.t?(b.s-a.s)/(b.t-a.t):1;
      const slow=1/(1+speed*speed*1.52);
      const taper=Math.sin(Math.PI/2*Math.min(1,s/(.8*width+7),(length-s)/(1.2*width+7)));
      const r=half*(1.02+.38*slow)+width*(.095+.17*slow)*taper;
      return {x,y,nx,ny,r,s,slow};
    });
    const tip=section[last], pressure=points[last].p;
    const lift=pressure===null ? 1 : ease(pressure*1.9);
    const bulb=width*ease(length/(1.65*width))*ease((tip.slow-.34)/.53)*lift*.61;
    const loads=[];
    if (bulb>.55) loads.push({s:length,r:bulb});
    const short=width*.63*ease(1-length/(2.1*width));
    if(short>.4) loads.push({s:length*.5,r:short});
    // A loop can pass through the same point twice. Attach each pause
    // to its distance along the gesture, not to the closest crossing.
    let distance=0, index=0;
    for(const pool of pools){
      while(index<pool.index){
        const a=stroke.points[index],b=stroke.points[++index];
        distance+=Math.hypot(b.x-a.x,b.y-a.y);
      }
      loads.push({s:distance,r:width*1.36*Math.sqrt(pool.strength)});
    }
    // A reversal is a crease, not a square end. Draw both sides back
    // into the centre before the pen normal changes sign.
    for(let i=1;i<last;i++){
      const p=section[i],a=section[i-1],b=section[i+1];
      const turn=a.nx*b.nx+a.ny*b.ny;
      if(turn>.35)continue;
      const reach=Math.min(42,.52*width+7);
      for(let j=Math.max(0,i-14);j<=Math.min(last,i+14);j++){
        const row=section[j];
        const narrow=.065+.935*ease(Math.abs(row.s-p.s)/reach);
        row.limit=Math.min(row.limit??1,narrow);
      }
    }
    for (const row of section) if(row.limit) row.r*=row.limit;
    // The cap is part of the ribbon, so the room's reflections wrap over
    // its surface instead of a circular decal interrupting the stroke.
    for (const load of loads) {
      for(const row of section) {
        const z=Math.abs(row.s-load.s)/load.r;
        if(z>2.8) continue;
        const dome=load.r/(1+z*z*(.54+z*z*.24));
        row.r=Math.pow(row.r**4+dome**4,.25);
      }
    }
    function cap(p,sign){
      if (p.r<.5) return [];
      const rows=[];
      for(let i=1;i<=9;i++){
        const angle=i*Math.PI/18;
        const offset=p.r*sign*Math.sin(angle);
        rows.push({...p,x:p.x+offset*p.ny,y:p.y-offset*p.nx,s:p.s+offset,r:p.r*Math.cos(angle)});
      }
      return rows;
    }
    const rows=[...cap(section[0],-1).reverse(),...section,...cap(tip,1)];
    rows.forEach((p,i)=>{
      const a=rows[Math.max(0,i-2)], b=rows[Math.min(rows.length-1,i+2)];
      const ds=Math.max(.01,b.s-a.s);
      p.slope=clamp((b.r-a.r)/ds,-1,1);
      p.bend=clamp(((b.nx-a.nx)*p.ny-(b.ny-a.ny)*p.nx)*p.r/ds,-1,1);
    });
    return rows;
  }

  // Keep a crossing opaque by drawing the second pass on top of the
  // first one. Choose a seam between the two visits, away from the crossing.
  function ribbon(stroke,rails,width,edge,polish,pools) {
    const rows=profile(stroke,rails,width,pools), paths=[];
    const cell=clamp(width*.54,9,36), cells=new Map();
    let from=0;
    for(let i=0;i<rows.length;i++){
      const p=rows[i], key=Math.floor(p.x/cell)*4096+Math.floor(p.y/cell);
      const previous=cells.get(key);
      if(previous>=from && p.s-rows[previous].s>cell*3.5){
        const cut=Math.floor((i+previous)/2);
        paths.push(...coating(rows.slice(from,cut+1),width,edge,polish));
        from=cut-1;
      }
      cells.set(key,i);
    }
    paths.push(...coating(rows.slice(from),width,edge,polish));
    return paths;
  }

  // Hold a short, straight run as one segment until a new point would
  // displace any of the intervening samples by more than 0.085 paper units.
  function trace(points,reverse) {
    const last=points.length-2;
    let a=reverse?last:0, step=reverse?-2:2;
    let result=xy(points[a],points[a+1]);
    while(a!==(reverse?0:last)){
      const x=points[a],y=points[a+1];
      let b=a+step;
      extend: for(let i=b+step;i>=0 && i<=last && Math.abs(i-a)<40;i+=step){
        const dx=points[i]-x,dy=points[i+1]-y;
        const err=.085**2*(dx*dx+dy*dy);
        for(let j=a+step;j!==i;j+=step){
          const px=points[j]-x,py=points[j+1]-y;
          const progress=dx*px+dy*py;
          if((dx*py-dy*px)**2>err || progress<=0 || progress>dx*dx+dy*dy)break extend;
        }
        b=i;
      }
      result+=' '+xy(points[b],points[b+1]);
      a=b;
    }
    return result;
  }

  function coating(rows,width,edge,polish) {
    const strips=[];
    function band(i,row,l,h) {
      const {x,y,nx,ny,r}=row;
      const current=(strips[i]??={left:[],right:[],d:''});
      if(h<=l || h-l<.006){
        if(current.left.length) close(current);
        return;
      }
      const extent=i?r:r+Math.min(.36*edge,r*.32);
      current.left.push(x+nx*extent*l,y+ny*extent*l);
      current.right.push(x+nx*extent*h,y+ny*extent*h);
    }
    function close(c) {
      if (c.left.length>2) c.d+='M'+trace(c.left,false)+' '+trace(c.right,true)+'Z';
      c.left.length=c.right.length=0;
    }
    rows.forEach(p=>{
      const {slope,bend}=p;
      const sky=-.89*p.ny-.45*p.nx;
      const angle=p.s/(54+width*.69)+p.ny*1.14;
      const wave=Math.sin(angle), glint=Math.cos(1.74*angle+p.nx*.93);
      const h=clamp(.47*sky+.139*wave-.33*slope+.41*bend,-.69,.69);
      const w=clamp(.31+.147*Math.sin(.86*angle+.9)-.108*glint+.042*p.slow,.085,.52);
      const spec=ease(.58+.68*glint-.34*wave+.52*slope);
      const strip=(i,c,span)=>band(i,p,Math.max(-.958,c-span),Math.min(.958,c+span));
      band(0,p,-1,1);
      strip(1,h,w*1.65);
      strip(2,h,w*1.32);
      strip(3,h,w);
      strip(4,h+.16*w,w*.74);
      strip(5,h+.25*w,w*.54*(.5+spec*.5));
      strip(6,h+.29*w,w*(.027+spec*.32));
      strip(7,h-.57*w,w*.117);
      strip(8,h-.84*w,w*.082*spec);
      const rim=.784-.093*wave+.044*glint;
      const gloss=.079+.048*Math.sin(angle*1.11)+.023*sky;
      strip(9,rim,gloss*1.38);
      strip(10,rim+.024,gloss*.78);
      strip(11,rim+.032,gloss*(.12+.43*spec));
      const rear=-.84-.052*glint+.068*wave;
      strip(12,rear,.063+.043*spec);
      strip(13,rear-.023,.026+.017*spec);
      strip(14,rear-.027,.034*ease(.49-.8*glint));
      // A hard window edge comes in and out of view at the shoulder.
      const pane=ease(1.5*glint-.05+.56*slope);
      strip(15,h+w*(.81-.52*pane),w*.098*pane);
      strip(16,h-w*(.3+.12*pane),w*.196*pane);
    });
    const fills=['#080a11','#202635','#465167','#828fa2','#b9c6d5','#e2ecf9','#ffffff','#141925','#ffffff','#3a414f','#a3abba','#ffffff','#434c5b','#a7b5c4','#ffffff','#090e19','#ffffff'];
    const opacity=[1,.93,.94,1,1,.45+.55*polish,.28+.72*polish,.23+.77*polish,polish,.9,.63+.37*polish,polish,.97,.59+.41*polish,polish,polish,.57+.43*polish];
    const layers=[];
    strips.forEach((c,i)=>{
      close(c);
      if(!c.d || !opacity[i])return;
      const attrs={d:c.d,fill:fills[i]};
      if(opacity[i]!==1) attrs.opacity=coord(opacity[i]);
      layers.push(attrs);
    });
    if(polish<.87) layers.push({d:strips[0].d,fill:'#738196',opacity:coord(.38*(1-polish)**2)});
    return layers;
  }

  function render(stroke,edge,polish) {
    const rails=Nib.railSamples(stroke);
    if (!rails.length) return [];
    const pools=(stroke.pools || []).filter(p=>p?.strength>0 && (p.index??0)<stroke.points.length);
    const stamp=[edge,polish,stroke.mirror,...pools.map(p=>p.index+'='+p.strength)].join('/');
    const saved=cache.get(stroke);
    if(saved?.rails===rails && saved.stamp===stamp)return saved.paths;
    const width=clamp(Number(stroke.width)||24,1,180);
    const start=rails[0];
    let paths;
    if(rails.at(-1).s<Math.max(1,width*.25)){
      const dwell=pools.at(-1)?.strength||0;
      paths=pearl(start.x,start.y,width*(.63+.79*Math.sqrt(dwell)),edge,polish);
    } else paths=ribbon(stroke,rails,width,edge,polish,pools);
    if(stroke.mirror && (rails.length>1||Math.abs(start.x-500)>.25)){
      paths.push(...paths.map(p=>({...p,transform:'translate(1000 0) scale(-1 1)'})));
    }
    cache.set(stroke,{rails,stamp,paths});
    return paths;
  }
  function layers(d,edge=2.2,amount=.72,wetness={}) {
    if(!wetness.strokes?.length) return d?[{d,fill:'url(#chrome-pearl)',stroke:'#0a0b11','stroke-width':edge*.72}]:[];
    return wetness.strokes.flatMap(stroke=>render(stroke,edge,clamp(amount)));
  }
  globalThis.ChromeInk={layers,defs};
})();
