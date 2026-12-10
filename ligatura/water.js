/* Water moves ink from the wet centre to successive drying fronts.
   Only contact with an existing mark clears paper. On a fresh mark the
   same transparent washes and sediment carry the entire impression. */
(() => {
  'use strict';
  const tau = Math.PI*2;
  const clamp = x => Math.max(0,Math.min(1,x));
  function ease(x) { const t=clamp(x); return t*t*(3-2*t); }
  function random(seed) {
    return () => {
      seed = (Math.imul(seed,1664525)+1013904223)>>>0;
      return seed/4294967296;
    };
  }

  // A periodic noise function keeps the seam between the first and last
  // points closed. All octaves belong to the drop, not the animation frame.
  function periodic(rng, count) {
    const n = Array.from({length:count},()=>2*rng()-1);
    n.push(n[0]);
    return t => {
      const f=(t-Math.floor(t))*count, i=Math.floor(f);
      return n[i]+(n[i+1]-n[i])*ease(f-i);
    };
  }

  function profile(seed,edge) {
    const rng = random(seed), n=176;
    const tilt = .30+.17*edge;
    const fields=[4,8,12,19,39,86,161,314,6,16,48].map(k=>periodic(rng,k));
    const rays=[];
    const lip = rng()*.25+(rng()<.5 ? .36 : -.08);
    for(let i=0;i<n;i++) {
      const t=i/n, a=t*tau;
      const [a0,a1,a2,a3,a4,a5,a6,a7,b0,b1,b2]=fields.map(f=>f(t));
      const lobes=.141*a0+.132*a1+.097*a2;
      const edgeNoise=tilt*(.104*a3+.085*a4+.052*a5+.022*a6+.012*a7);
      const crest=.91+lobes+.377*Math.exp(17*(Math.cos(a-lip*tau)-1));
      const first=crest+.50*edgeNoise+.068*b1;
      const last=crest+edgeNoise+.107+.073*b0+.087*b2;
      const f = a + tilt*(.023*a4+.013*a5+.010*a6);
      rays.push({x:Math.cos(f),y:Math.sin(f),first,last,cloud:b0*.13+b1*.085+b2*.038,
        n:a7*.025+a5*.04+a4*.032+a2*.065});
    }
    return rays;
  }

  // The broad axis of the footprint tends to follow the wet stroke.
  function contact(p,width,read) {
    let touched=read(p.x,p.y)>.055, a=0,b=0,total=0;
    for (let i=0;i<20;i++) {
      const t=tau*i/20, cx=Math.cos(t)*width, sy=Math.sin(t)*width;
      for (const d of [.028,.085,.17,.27,.4]) {
        const v=read(p.x+cx*d,p.y+sy*d);
        if (v>.055) touched=true;
        total+=v;
        a+=v*Math.cos(t*2);
        b+=v*Math.sin(t*2);
      }
    }
    if (!touched) return;
    return {axis:Math.hypot(a,b)>.075*total ? .5*Math.atan2(b,a) : null,
      density:clamp(total/100)};
  }

  let cached;
  function layers(stroke,edge,amount,read=()=>0,progress=1) {
    const points=stroke.points, start=points[0], end=points[points.length-1];
    if(!start || progress<=0) return [];
    const width=stroke.width, mirror=stroke.mirror;
    if (!(width>0)) return [];
    if(![start.x,start.y,end.x,end.y,width].every(Number.isFinite))return [];
    const seed=(Math.imul(Math.round(start.x*12),93493)^Math.imul(Math.round(start.y*12),77369))>>>0;
    const test = mirror ? (x,y)=>Math.max(read(x,y),read(1000-x,y)) : read;
    const mark=stroke.reservoir ? {axis:null,density:.65} : contact(start,width,test);
    if(!mark) return [];
    const {axis,density}=mark;
    if(!cached || seed!==cached.seed || edge!==cached.edge)
      cached={seed,edge,rays:profile(seed,edge)};
    const {rays}=cached, n=rays.length;
    const rng=random(seed^0xad53bdcb);
    const dx=end.x-start.x,dy=end.y-start.y,dist=Math.hypot(dx,dy);
    const pull=1-Math.exp(-dist/width), step=clamp(progress);
    const offset=.45*width*pull/(dist||1);
    const x=start.x+dx*offset, y=start.y+dy*offset;
    const angle=(axis??(rng()-.5)*1.85)+(rng()-.5)*.51, dir=Math.atan2(dy,dx);
    // Stretch in the drag direction instead of spinning the grain.
    const c=Math.cos(angle),s=Math.sin(angle);
    const pressure=end.p??start.p??.5;
    const size=width*(.83+.21*Math.sqrt(density))*(.90+.20*pressure)*(1-.83*Math.pow(1-step,2.25));
    const along=.55,across=.365+.085*rng();
    const u=Math.cos(dir),v=Math.sin(dir);
    const widen=pull*1.07, narrow=1-pull*.17;
    const xFromU=along*size*(c*narrow+u*(c*u+s*v)*widen);
    const yFromU=along*size*(s*narrow+v*(c*u+s*v)*widen);
    const xFromV=across*size*(-s*narrow+u*(-s*u+c*v)*widen);
    const yFromV=across*size*(c*narrow+v*(-s*u+c*v)*widen);
    const force=(.09+.91*amount)*(.62+.38*ease(step*1.58));
    const paths=[];
    function deposit(d,alpha,cut=false) {
      if(!d || (cut && stroke.reservoir)) return;
      const opacity=Math.round(1000*clamp(alpha*force))/1000;
      if(opacity) paths.push({d,opacity,'fill-rule':'evenodd',...(cut ? {knockout:true} : {fill:'#171617'})});
    }
    function xy(u,v) {
      return (Math.round((x+xFromU*u+xFromV*v)*10)/10)+' '+(Math.round((y+yFromU*u+yFromV*v)*10)/10);
    }
    function loop(fn,stride=1,drift=0) {
      let d='',px,py,fx,fy,mid;
      for(let i=0;i<=n;i+=stride) {
        const a=rays[i%n], r=i<n?fn(a,i):0;
        const u=i<n?a.x*r+drift:fx,v=i<n?a.y*r-drift*.49:fy;
        if(!i){fx=u;fy=v;}
        else {
          mid=xy((u+px)*.5,(v+py)*.5);
          d+='Q'+xy(px,py)+' '+mid;
        }
        px=u;py=v;
      }
      return 'M'+mid+d+'Z';
    }

    // Loosen the underlying wash before the rim settles. The lighter tide
    // behind the leading edge survives even against a solid black stroke.
    const front=loop(a=>a.last);
    const inner=loop(a=>a.first-.016+a.n);
    const late=ease((step-.22)/.78);
    if(!stroke.reservoir) {
      deposit(loop(a=>a.last+.22+.4*a.cloud+1.44*a.n,2),.094,true);
      deposit(loop(a=>a.last+.082+.78*a.n),.33,true);
      deposit(front,.62,true);
      deposit(inner,.72,true);
      deposit(loop(a=>a.first*.77+a.cloud,2),.86,true);
    }
    // Adjacent fronts catch one another in some places and separate into
    // deep scallops elsewhere. Narrow, darker rims gather on the leeward side.
    const pool=loop(a=>a.first*.88+.66*a.cloud+.63*a.n);
    const water=loop(a=>Math.max(.18,a.first*.68+a.cloud+1.33*a.n),2);
    const drift=.22*(rng()-.5);
    deposit(loop(a=>a.last+.17+.8*a.cloud+a.n,2)+inner,.077);
    deposit(loop(a=>a.last+.09+.81*a.n)+water,.09);
    deposit(front+water,.17);
    deposit(front+pool,.37);
    deposit(front+loop(a=>a.last-.039-.63*a.n),.87);
    deposit(inner+loop(a=>a.first-.063-.23*a.n),.53);
    deposit(pool+loop(a=>a.first*.81+a.cloud,2),.2);
    // Multiple dilute fronts soften the step from clear water to ink.
    for(let i=0;i<9;i++) {
      const f=i/9;
      deposit(loop(a=>Math.max(.04,a.first*(.94-.74*f)+a.cloud+1.53*a.n+.24*(rng()-.5)),4,drift*f)+
        loop(a=>Math.max(.06,a.first*(.56-.49*f)+.95*a.cloud+.12*(rng()-.5)),4,drift*(f+.4)),.093);
    }

    // Capillary fans. The same channels carry pigment in towards the pool
    // and out into the dry paper. Each fork tapers independently.
    let lace='',sediment='',specks='',bloom='',cores='';
    function branch(u,v,angle,length,radius,depth) {
      const left=[],right=[];
      for(let i=0;i<=5;i++) {
        const span=radius*(1-i*.18)*(.56+.85*rng());
        const cx=Math.cos(angle),sy=Math.sin(angle);
        left.push(xy(u-sy*span,v+cx*span));
        right.push(xy(u+sy*span,v-cx*span));
        u+=cx*length*.2; v+=sy*length*.2;
        angle+=(rng()-.5)*.88;
        if(depth && i===2)branch(u,v,angle+(rng()>.5?1:-1)*(.36+.62*rng()),length*.68,span*.68,depth-1);
      }
      lace+='M'+left.join('L')+'L'+right.reverse().join('L')+'Z';
    }
    for(let j=0;j<19;j++) {
      const index=Math.floor(rng()*n), span=3+Math.floor(9*rng());
      const left=[],right=[];
      for(let k=0;k<=span;k++) {
        const a=rays[(index+k)%n], t=Math.sin(Math.PI*k/span);
        const r=a.last+.025*t, rr=r-(.033+.17*rng())*t;
        left.push(xy(a.x*r,a.y*r));
        right.push(xy(a.x*rr,a.y*rr));
        if(k>0 && k<span && rng()<.47) {
          // Choose the topology before applying the growth factor. The
          // number of random draws must stay constant throughout the bloom.
          const reach=.06+.37*rng()**2;
          branch(a.x*rr,a.y*rr,Math.atan2(a.y,a.x)+(rng()-.5)*.87,reach*late+.04,.014+.026*rng(),reach>.25?2:1);
        }
      }
      sediment+='M'+left.join('L')+'L'+right.reverse().join('L')+'Z';
    }
    for(let i=0;i<94;i++) {
      const a=rays[Math.floor(n*rng())], r=a.first+.02;
      branch(a.x*r,a.y*r,Math.atan2(-a.y,-a.x)+(rng()-.5)*.6,.12+.38*rng(),.001+.015*rng(),0);
    }
    // A few satellite pools leave fine dark edges of their own.
    for(let j=0;j<11;j++) {
      const a=rays[Math.floor(n*rng())], r=a.last+.06+.39*rng()**2;
      const u=a.x*r,v=a.y*r,z=(.022+.13*rng()**3)*late;
      let left='',right='';
      for(let i=0;i<22;i++) {
        const t=tau*i/22, d=z*(.85+.22*rng());
        const c=Math.cos(t)*d, s=Math.sin(t)*d;
        left+=(i?'L':'M')+xy(u+c,v+s);
        right+=(i?'L':'M')+xy(u+c*.78,v+s*.80);
      }
      bloom+=left+'Z'; cores+=right+'Z';
    }
    for(let j=0;j<248;j++) {
      const a=rays[Math.floor(n*rng())], r=a.last+(rng()-.47)*(.11+.87*rng()**2);
      const u=a.x*r,v=a.y*r,z=.003+.025*rng()**4;
      specks+='M'+xy(u-z,v)+'L'+xy(u,v-z*1.21)+'L'+xy(u+z,v)+'L'+xy(u,v+z*1.52)+'Z';
    }
    deposit(sediment,.86);
    deposit(lace,.49);
    deposit(bloom,.45*late,true);
    deposit(cores,.82*late,true);
    deposit(bloom,.21*late);
    deposit(bloom+cores,.59*late);
    deposit(specks,.73*late);
    if(mirror && points.some(p=>Math.abs(p.x-500)>.01))
      return paths.concat(paths.map(p=>({...p,transform:'translate(1000 0) scale(-1 1)'})));
    return paths;
  }

  globalThis.InkWaterDrop={layers};
})();
