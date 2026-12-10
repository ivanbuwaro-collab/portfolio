/* A Gray–Scott reaction on an unrolled strip of ink. The surface slope
   and the concentration are traced as SVG paths, including on export. */
(() => {
  'use strict';
  const cache = new WeakMap();
  const clamp = t => Math.max(0,Math.min(1,t));
  const mirror = 'translate(1000 0) scale(-1 1)';
  const steps = 420;

  function culture(row,random,amount) {
    const length = row.at(-1).s;
    let span = 0;
    for (const p of row) span = Math.max(span,2*p.half);
    // Cap the simulation size for long gestures, independently of screen zoom.
    const step = Math.max(.72,span/76,Math.sqrt(length*span/30000),length/1100);
    const width = Math.max(10,Math.ceil(length/step)+2);
    const height = Math.max(9,Math.ceil(span/step)+2);
    const n = width*height;
    const u = new Float32Array(n).fill(1), v = new Float32Array(n);
    const strength = new Float32Array(n);
    const active = [];
    const relief = new Float32Array(n);
    const lightS = new Float32Array(width), lightT = new Float32Array(width);
    const depth = new Float32Array(n);
    const centre = (height-1)/2;
    const spacing = length/(width-3);
    const project = (x,y) => {
      const p = Monotype.section(row,(x-1)*spacing);
      const offset = (y-centre)*step;
      return [p.x+p.nx*offset,p.y+p.ny*offset];
    };
    // Smooth the contact with the dark rim. Each release starts from the
    // same islands, including on reload and in the reflected impression.
    for (let x=1;x<width-1;x++) {
      const p = Monotype.section(row,(x-1)*spacing);
      // Project a light in the upper left onto the tangent and across the nib.
      lightS[x]=.57*p.ny-.82*p.nx;
      lightT[x]=.57*p.nx+.82*p.ny;
      const broad = clamp((2*p.half/span-.14)/.46);
      for (let y=1;y<height-1;y++) {
        const d = Math.abs((y-centre)*step-p.v*.18);
        const margin = p.half-d;
        const i = x+width*y;
        strength[i] = clamp((margin-step*.45)/Math.max(step,p.half*.28));
        if (strength[i]>0) {
          active.push(i);
          relief[i]=Math.sqrt(clamp(1-(d/p.half)**2));
          strength[i]*=broad;
        }
      }
    }
    function inoculate(x,y,r) {
      for (let a=Math.max(1,Math.floor(x-r));a<=Math.min(width-2,x+r);a++) {
        for (let b=Math.max(1,Math.floor(y-r));b<=Math.min(height-2,y+r);b++) {
          if ((a-x)**2+(b-y)**2>r*r) continue;
          const i = a+b*width;
          u[i] = .39+.15*random();
          v[i] = .34+.32*random();
        }
      }
    }
    const islands = Math.ceil(active.length/(220-105*amount));
    for (let j=0; j<islands; j++) {
      const i = active[Math.floor(random()*active.length)];
      inoculate(i%width,Math.floor(i/width),2+random()*2.3);
    }
    const field = {width,active,ox:0,oy:0,step:1,project,water:new Uint8Array(n)};
    return {u,v,nextU:u.slice(),nextV:v.slice(),field,strength,depth,relief,lightS,lightT,iteration:0};
  }

  function develop(state,until) {
    const {width,water}=state.field;
    let {u,v,nextU,nextV} = state;
    const end = water.length-width;
    // Simultaneous Euler steps with fixed reagent concentrations outside
    // the print. Neighbours are read only from the previous pair of fields.
    for (;state.iteration<until;state.iteration++) {
      for (let row=width; row<end; row+=width) for (let i=row+1; i<row+width-1; i++) {
        const a=u[i], b=v[i], reaction=a*b*b;
        const du=u[i-1]+u[i+1]+u[i-width]+u[i+width]-4*a;
        const dv=v[i-1]+v[i+1]+v[i-width]+v[i+width]-4*b;
        nextU[i]=a+.16*du-reaction+.0416*(1-a);
        nextV[i]=b+.08*dv+reaction-.1035*b;
      }
      [u,nextU]=[nextU,u];
      [v,nextV]=[nextV,v];
    }
    Object.assign(state,{u,v,nextU,nextV});
  }

  function pores(state,amount,progress) {
    const {field,strength,v,relief,depth,lightS,lightT}=state;
    const {active,water,width}=field;
    const threshold = Math.round(194-60*amount);
    const alpha = Math.min(1,amount*3)*Math.min(1,progress*4);
    for (const i of active) {
      const concentration = v[i]*strength[i]*600;
      water[i]=Math.min(255,Math.round(concentration));
      // The fluid thins towards each pore. Keep a raised dark lip around it.
      const erosion = clamp((concentration-threshold+146)/155);
      depth[i]=relief[i]*(1-.91*erosion**1.4);
    }
    const [rim,mid,core] = WashiInk.contours(field,[threshold-15,threshold+19,threshold+63]);
    // The wet surface settles while the pores open. Bring the reflection
    // to rest at a fixed angle for history, reduced motion and export.
    const tilt = .78*(1-progress)**2;
    const c=Math.cos(tilt), s=Math.sin(tilt);
    for (const i of active) {
      const x=i%width;
      const ds=depth[i+1]-depth[i-1], dt=depth[i+width]-depth[i-width];
      const along=c*lightS[x]-s*lightT[x];
      const across=s*lightS[x]+c*lightT[x];
      const facing=ds*along+dt*across;
      const tangent=ds*across-dt*along;
      const sideLight=Math.max(0,-facing-.12)*.72;
      const reflection=clamp(Math.max(facing*1.97,sideLight)-1.9*tangent*tangent+depth[i]*.093);
      water[i]=Math.round(255*reflection);
    }
    const [wash,gloss,sheen,glint] = WashiInk.contours(field,[31,92,153,222]);
    return [
      {d:wash,fill:'#667280',opacity:.35*alpha},
      {d:gloss,fill:'#8993a1',opacity:.38*alpha},
      {d:sheen,fill:'#bcc3c9',opacity:.63*alpha},
      {d:glint,fill:'#fffef8',opacity:.94*alpha},
      {d:rim,knockout:true,opacity:.23*alpha},
      {d:mid,knockout:true,opacity:.49*alpha},
      {d:core,knockout:true,opacity:alpha}
    ].map(path=>({...path,'fill-rule':'evenodd'}));
  }

  // With absorbed ink the paper stays matte. Fibres carry a dilute fringe
  // beyond the stroke, while darker pigment collects along both banks.
  function paperPrint(row,body,edge) {
    let seed = (Math.round(row[0].x*39)*2671+Math.round(row[0].y*53))>>>0;
    const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    const q=n=>Math.round(n*10)/10;
    const xy=(p,d,s=0)=>q(p.x+p.nx*d+p.ny*s)+' '+q(p.y+p.ny*d-p.nx*s);
    const loop=(l,r)=>'M'+l.concat(r.reverse()).join('L')+'Z';
    const fringe=[], sediment=[], flecks=[], dilute=[];
    for (const side of [-1,1]) {
      const border=[], bleed=[], darker=[], soaked=[];
      let wet=0, drift=0;
      for (const p of row) {
        const a=side<0?p.lo:p.hi;
        const taper=Math.min(1,p.half/8);
        const scale=side*taper*(.48+.23*edge);
        wet=wet*.89+.11*rand();
        drift=drift*.95+.05*rand();
        const spread=.4+wet*(1.45+6*rand()**3);
        border.push(xy(p,a-scale*.9));
        bleed.push(xy(p,a+scale*spread));
        darker.push(xy(p,a+scale*(.1+rand()**4*1.3)));
        soaked.push(xy(p,a-scale*(.52+rand()*1.4+drift*p.half*.24)));
        if (taper>.1 && rand()<.52) {
          const s=(rand()-.5)*4;
          const root=a+scale*.28;
          fringe.push('M'+xy(p,root,s)+'L'+xy(p,a+scale*(1.5+rand()**3*6),s+rand()*2)+'L'+xy(p,root,s+.6+rand()*1.2)+'Z');
        }
        if (p.half<3) continue;
        const dots=Math.floor(p.half/9+rand());
        for (let j=0;j<dots;j++) {
          const d=a*(.12+.85*rand());
          const size=.19+rand()**2*1.03;
          const s=rand()*3;
          flecks.push('M'+xy(p,d,s)+'l'+q(size)+' '+q(size*.5)+'l'+q(-size*.2)+' '+q(size+rand()*.6)+'Z');
        }
      }
      fringe.push(loop(border,bleed));
      sediment.push(loop(darker,soaked));
    }
    // The last few bristles leave streaks of diluted pigment inside
    // the swash. Their direction follows the hand around bends.
    for (let n=0;n<row.length*.14;n++) {
      const start=Math.floor(rand()*row.length), len=4+Math.floor(rand()*38);
      const l=[], r=[];
      let centre=(rand()-.5)*1.73;
      const breadth=.012+.155*rand()**3;
      for (let j=0;j<len && start+j<row.length;j++) {
        const p=row[start+j];
        centre=Math.max(-.91,Math.min(.91,centre+(rand()-.5)*.039));
        const w=Math.sin(Math.PI*j/(len-1))*Math.min(1-Math.abs(centre),breadth*(.29+.95*rand()));
        l.push(xy(p,(centre-w)*p.half));
        r.push(xy(p,(centre+w)*p.half));
      }
      if (l.length>2) dilute.push(loop(l,r));
    }
    return [
      {d:fringe.join(''),fill:'#604734',opacity:.38},
      {d:body.d,fill:'#161515',opacity:.97},
      {d:dilute.join(''),fill:'#88796a',opacity:.25},
      {d:sediment.join(''),fill:'#0b0908',opacity:.84},
      {d:flecks.join(''),fill:'#b09a7a',opacity:.53}
    ];
  }

  function paperPores(state,amount,progress) {
    const {field,strength,v}=state;
    const {water,active,width}=field;
    const level=Math.round(180-62*amount);
    for (const i of active) {
      // Stable grain breaks the front of the wash into tiny dry islands.
      const h=Math.imul(i^(i>>>3),0x9e3779b1)>>>0;
      const fibre=(h/4294967296-.5)*.39;
      const vein=.065*Math.sin((i%width)*.5+Math.floor(i/width)*1.72);
      water[i]=Math.min(255,Math.round(v[i]*strength[i]*600*(1+fibre+vein)));
    }
    const [ink,bleed,wash,dry]=WashiInk.contours(field,[level-52,level-17,level+12,level+41]);
    const alpha=Math.min(1,amount*3)*Math.min(1,progress*4);
    return [
      {d:ink,fill:'#0c0a08',opacity:.86*alpha},
      {d:bleed,knockout:true,opacity:.24*alpha},
      {d:wash,knockout:true,opacity:.79*alpha},
      {d:dry,knockout:true,opacity:alpha}
    ].map(path=>({...path,'fill-rule':'evenodd'}));
  }

  // A few colonies stand proud of the edge. Record the entire branching
  // skeleton once so new shoots grow out of existing stems, in any frame.
  function colonies(row,random,amount) {
    const limbs = [];
    function branch(x,y,angle,length,radius,start,finish,depth) {
      const curve = (random()-.5)*1.58;
      const points = [];
      const count = Math.max(4,Math.ceil(length/5.6));
      const step = length/count;
      const bulb = 1.2+random()*.31;
      let heading = angle-curve*.35;
      for (let j=0;j<=count;j++) {
        const t = j/count;
        const r = radius*(1-.32*t+.3*(1-t)**4)*(.82+random()*.34)*(j>=count-1 ? bulb : 1);
        points.push({x,y,r,heading});
        heading += curve/count+.24*(random()-.5);
        x += Math.cos(heading)*step;
        y += Math.sin(heading)*step;
      }
      limbs.push({points,start,finish});
      if (!depth || length<6 || radius<1.4) return;
      let side = random()<.5 ? -1 : 1;
      const n = depth>1 ? 3+Math.floor(random()*2) : 1+Math.floor(random()*2);
      for (let j=0;j<n;j++) {
        const at = (.2+(j+.1+random()*.67)*.67/n);
        const k = Math.round(at*count);
        const p = points[k];
        const a = p.heading+side*(.63+random()*.52);
        const reach = (.41+random()*.36)*length;
        const fork = start+(finish-start)*k/count;
        const end = fork+(1-fork)*(.53+random()*.47);
        branch(p.x,p.y,a,reach,p.r*(.59+random()*.18),fork,end,depth-1);
        side *= -1;
      }
    }
    const length = row.at(-1).s;
    const dab = length < 135;
    for (const side of [-1,1]) {
      let s = dab ? length*(.14+.1*random()) : 12+random()*38;
      while (s<length) {
        const p = Monotype.section(row,s);
        const scale = Math.min(1,p.half/4);
        const a = Math.atan2(p.ny*side,p.nx*side)+(random()-.5)*1.45;
        // Leave breathing space on the inside of a return bend.
        const before=Monotype.section(row,Math.max(0,s-30));
        const after=Monotype.section(row,Math.min(length,s+30));
        const inward=Math.max(0,side*(before.nx*after.ny-before.ny*after.nx));
        const span = (14+1.4*p.half)*scale*(.4+.7*amount)*(1-.65*inward);
        const reach = span*(.23+random()**1.36*.89);
        const radius = Math.min(reach*.39,scale*(3.3+.245*p.half)*(.55+.6*random()));
        if (reach>2 && radius>.6) {
          const anchor = side*(p.half-radius*.43);
          const start = .04+random()*.25;
          branch(p.x+p.nx*anchor,p.y+p.ny*anchor,a,reach,radius,start,.53+.37*random(),reach>span*.53 ? 2 : 1);
        }
        s += (dab ? length*.28 : 27+p.half*1.47)*(.53+random()*.95)/(.54+.56*amount);
      }
    }
    return limbs;
  }

  // The lip of each growing tube catches light on the side facing the
  // studio lamp. A smaller, dark hollow in the lip suggests a polyp.
  function branchLayers(limbs,progress,amount,natural) {
    const stems=[],wash=[],shine=[],tips=[],pits=[],rims=[];
    const xy=(x,y)=>Math.round(x*10)/10+' '+Math.round(y*10)/10;
    function band(left,right,end) {
      // Pair control points from the root on BOTH sides. When a new
      // segment grows at the tip, the completed bends must stay still.
      let path='M'+xy(...left[0]);
      const last=left.length-1;
      for (let j=1;j<last;j+=2) path+='Q'+xy(...left[j])+' '+xy(...left[j+1]);
      if (last%2) path+='L'+xy(...left[last]);
      path+='Q'+xy(...end)+' '+xy(...right[last]);
      if (last%2) path+='L'+xy(...right[last-1]);
      for (let j=last-last%2-1;j>0;j-=2) path+='Q'+xy(...right[j])+' '+xy(...right[j-1]);
      return path+'Z';
    }
    for (const {points,start,finish} of limbs) {
      if (progress<=start) continue;
      const t=clamp((progress-start)/(finish-start));
      const k=(points.length-1)*t;
      const count=Math.ceil(k);
      const l=[],r=[],a=[],b=[],c=[],d=[];
      let lip;
      for (let j=0;j<=count;j++) {
        const p=points[j], last=points[Math.max(0,j-1)];
        const f=j===count ? 1+k-count : 1;
        const x=last.x+f*(p.x-last.x), y=last.y+f*(p.y-last.y);
        const radius=(last.r+f*(p.r-last.r))*Math.min(1,.12+t*2);
        const angle=last.heading+f*(p.heading-last.heading);
        const tx=Math.cos(angle),ty=Math.sin(angle);
        const side=.57*ty-.82*tx;
        const offset=.56*side+.08*Math.sin(2.41*Math.min(j,k));
        const point=(v,u=0)=>[x+radius*(tx*u-ty*v),y+radius*(ty*u+tx*v)];
        l.push(point(-1)); r.push(point(1));
        a.push(point(offset-.32)); b.push(point(offset+.32));
        c.push(point(offset-.076)); d.push(point(offset+.076));
        if (j===count) lip={point,radius,offset};
      }
      const {point,radius,offset}=lip;
      stems.push(band(l,r,point(0,1.74)));
      wash.push(band(a,b,point(offset,.91)));
      if (radius>1.27) {
        shine.push(band(c,d,point(offset,.3)));
        const tip=(...args)=>xy(...point(...args));
        rims.push('M'+tip(-.88,.28)+'Q'+tip(-.32,1.43)+' '+tip(.85,.29)+'Q'+tip(.44,.93)+' '+tip(-.88,.28)+'Z');
        pits.push('M'+tip(-.73,.18)+'Q'+tip(-.3,-.93)+' '+tip(.71,.09)+'Q'+tip(.08,1.01)+' '+tip(-.73,.18)+'Z');
        tips.push('M'+tip(-.65,-.18)+'Q'+tip(.05,-.8)+' '+tip(.63,-.08)+'Q'+tip(.11,-1.09)+' '+tip(-.65,-.18)+'Z');
      }
    }
    const opacity=Math.min(1,amount*4);
    return [
      {d:stems.join(''),fill:natural?'#1c1817':'#13151b',opacity},
      {d:wash.join(''),fill:natural?'#6c5e51':'#647387',opacity:(natural ? .27 : .49)*opacity},
      {d:shine.join(''),fill:natural?'#8d7a68':'#c7d3e4',opacity:(natural ? .26 : .46)*opacity},
      {d:pits.join(''),fill:'#080709',opacity},
      {d:rims.join(''),fill:natural?'#a08c76':'#c3d3de',opacity:.7*opacity},
      {d:tips.join(''),fill:natural?'#baa68b':'#fffefa',opacity:.92*opacity}
    ].filter(p=>p.d);
  }

  function layers(stroke,edge,amount,{openLast=false,progress=1,inkStyle='metal'}={}) {
    const rails=Nib.railSamples(stroke);
    const natural = inkStyle === 'natural';
    if (!rails.length) return [];
    const iteration = openLast || !amount ? 0 : Math.round(steps*clamp(progress));
    let saved=cache.get(stroke);
    // Rewind by starting with the original seeds. Keep only SVG paths at rest.
    if (!saved || saved.rails!==rails || saved.edge!==edge || saved.natural!==natural || saved.amount!==amount || saved.mirror!==stroke.mirror ||
        (natural && saved.openLast!==openLast) || iteration<saved.iteration || (!saved.iteration && iteration)) {
      const {row,random,body}=Monotype.impression(stroke,rails,edge);
      const base=natural && !openLast ? paperPrint(row,body,edge) : [body];
      const state=iteration ? culture(row,random,amount) : null;
      if (state) state.limbs=colonies(row,random,amount);
      saved={base,natural,openLast,edge,amount,rails,mirror:stroke.mirror,state};
      cache.set(stroke,saved);
    }
    if (saved.iteration===iteration) return saved.layers;
    const result=saved.base.slice();
    if (iteration) {
      develop(saved.state,iteration);
      result.unshift(...branchLayers(saved.state.limbs,iteration/steps,amount,natural));
      const developInk = natural ? paperPores : pores;
      result.push(...developInk(saved.state,amount,iteration/steps));
      if (iteration===steps) saved.state=null;
    }
    if (stroke.mirror) result.push(...result.map(path=>({...path,transform:mirror})));
    saved.iteration=iteration;
    saved.layers=result;
    return result;
  }
  globalThis.CoralInk={layers};
})();
