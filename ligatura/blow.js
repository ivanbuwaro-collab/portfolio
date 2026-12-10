/* A puff starts at the first patch of ink under the nozzle. Lengths and
   branching sites are measured from that pickup, so a longer drag extends
   the same rivulets instead of scattering a fresh set on each frame. */
(() => {
  'use strict';
  const clamp = x => Math.max(0,Math.min(1,x));
  const xy = (x,y) => Math.round(x*100)/100+' '+Math.round(y*100)/100;
  function random(seed) {
    return () => {
      seed = (Math.imul(seed,1664525)+1013904223) >>> 0;
      return seed/4294967296;
    };
  }

  function pickup(points,radius,read) {
    const first=points[0];
    let best, nearest=radius*radius+1;
    // Sample every pixel: even a satellite of a pen flick can feed a line.
    for (let j=-radius;j<=radius;j++) {
      for (let i=-radius;i<=radius;i++) {
        const d=i*i+j*j;
        if (d>=nearest) continue;
        const x=first.x+i, y=first.y+j;
        if (read(x,y)>.09) {
          best={x,y,t:first.t,p:first.p};
          nearest=d;
        }
      }
    }
    if (best) return best;
    for (let i=1;i<points.length;i++) {
      const a=points[i-1], b=points[i];
      const dx=b.x-a.x,dy=b.y-a.y, length=Math.hypot(dx,dy);
      if (!length) continue;
      const steps=Math.ceil(length*1.25);
      for (let k=1;k<=steps;k++) {
        const u=k/steps;
        for (let j=0;j<=2*radius;j++) {
          const off=(j%2 ? 1 : -1)*Math.ceil(j/2);
          const x=a.x+dx*u-dy/length*off, y=a.y+dy*u+dx/length*off;
          if (read(x,y)>.09) return {x,y,t:a.t+(b.t-a.t)*u,p:b.p};
        }
      }
    }
  }

  function drop(x,y,r) {
    const k=.5523*r;
    return 'M'+xy(x-r,y)+'C'+xy(x-r,y-k)+' '+xy(x-k,y-r)+' '+xy(x,y-r)+
      'S'+xy(x+r,y-k)+' '+xy(x+r,y)+' '+xy(x+k,y+r)+' '+xy(x,y+r)+
      ' '+xy(x-r,y+k)+' '+xy(x-r,y)+'Z';
  }
  function contour(pts) {
    const tail=pts.at(-1);
    let d='M'+xy((pts[0].x+tail.x)/2,(pts[0].y+tail.y)/2);
    for (let i=0;i<pts.length;i++) {
      const a=pts[i],b=pts[(i+1)%pts.length];
      d+='Q'+xy(a.x,a.y)+' '+xy((a.x+b.x)/2,(a.y+b.y)/2);
    }
    return d+'Z';
  }
  function tones() {
    const dark=[], glaze=[], stain=[], wash=[], sheen=[], gloss=[], glint=[];
    function layers() {
      return [
        {d:dark.join(''),fill:'#0e0f12'},
        {d:glaze.join(''),fill:'#30343b',opacity:.24},
        {d:stain.join(''),fill:'#26292e',opacity:.65},
        {d:wash.join(''),fill:'#4d545f',opacity:.49},
        {d:sheen.join(''),fill:'#8c97a2',opacity:.43},
        {d:gloss.join(''),fill:'#dbe0df',opacity:.70},
        {d:glint.join(''),fill:'#fffef8',opacity:.96}
      ].filter(layer => layer.d);
    }
    return {dark,glaze,stain,wash,sheen,gloss,glint,layers};
  }

  // A soft, wavering footprint. The broad skylight pools at the upper left;
  // the opposite lip holds a much thinner reflection from the paper.
  function wetDrop(ink,x,y,r,seed) {
    if (r<6) {
      ink.dark.push(drop(x,y,r));
      if (r<1.1) return;
      ink.wash.push(drop(x-r*.13,y-r*.19,r*.69));
      ink.glint.push(drop(x-r*.36,y-r*.45,r*.21));
      return;
    }
    const rng=random(seed);
    const phase=6.28*rng(), light=4.09+.36*(rng()-.5);
    function polar(a,t) {
      const edge=1+.049*Math.sin(3*a+phase)+.031*Math.sin(5*a+phase*3)+
        .017*Math.cos(a*9-phase)+.008*Math.cos(a*21)-.005*Math.sin(a*43+phase);
      return {x:x+Math.cos(a)*t*r*edge,y:y+Math.sin(a)*t*r*edge*.96};
    }
    const body=Array.from({length:80},(_,i)=>polar(Math.PI*i/40,1));
    ink.dark.push(contour(body));
    // Two irregular banks taper to a point at each end of a highlight.
    function crescent(layer,axis,length,bank,depth) {
      const outer=[], inner=[];
      const count=Math.max(5,Math.ceil(length*7));
      for (let i=0;i<=count;i++) {
        const u=i/count, a=axis+length*(u-.5);
        const width=depth*Math.sin(u*Math.PI)**.72;
        const lip=bank+.044*Math.sin(4*a+phase)+.018*Math.cos(12*a)+.034*(rng()-.5);
        outer.push(polar(a,lip));
        inner.push(polar(a,lip-width*(.79+.27*rng())));
      }
      layer.push(contour(outer.concat(inner.reverse())));
    }
    ink.glaze.push(contour(body.map(p=>({x:x+.925*(p.x-x),y:y+.925*(p.y-y)}))));
    crescent(ink.stain,light+.2,4.63,.86,.64);
    crescent(ink.stain,light+3.15,2.6,.90,.32);
    crescent(ink.wash,light-.24,2.66,.81,.41);
    crescent(ink.wash,light+2.86,1.74,.90,.135);
    crescent(ink.sheen,light,1.56,.79,.29);
    crescent(ink.sheen,light+3.22,.66,.9,.078);
    crescent(ink.gloss,light-.11,.97,.769,.194);
    crescent(ink.glint,light-.25,.51,.759,.126);
    crescent(ink.glint,light+.17,.16,.737,.09);
    for (let i=0;i<24;i++) {
      const p=polar(light+(rng()-.5)*1.93,.53+rng()*.26);
      const layer=i%5 ? ink.sheen : ink.glint;
      layer.push(drop(p.x,p.y,r*(.004+.029*rng()**2)));
    }
  }
  function dropLayers(x,y,r,finish) {
    if (!(r>0)) return [];
    const ink=finish==='natural' ? paperTones() : tones();
    const deposit=finish==='natural' ? paperDrop : wetDrop;
    deposit(ink,x,y,r,Math.round(x*7)*8191+Math.round(y*7));
    return ink.layers();
  }

  function ribbon(row,layer,offset,width) {
    const left=[],right=[];
    let tip;
    function flush() {
      if (left.length>1) layer.push(contour(left.concat(right.reverse())));
      left.length=right.length=0;
    }
    for (const p of row) {
      const centre=offset(p), weight=width(p);
      const bank = u => ({x:p.x-p.dy*p.r*u,y:p.y+p.dx*p.r*u});
      if (weight<=0) {
        tip=bank(centre);
        if (left.length) {
          left.push(tip);
          right.push(tip);
          flush();
        }
      } else {
        if (tip) {
          left.push(tip);
          right.push(tip);
          tip=null;
        }
        left.push(bank(centre-weight));
        right.push(bank(centre+weight));
      }
    }
    flush();
  }
  function wetRibbon(ink,row,key) {
    const rng=random(key+174);
    // Project the reflected light onto the local bank. Small bends send the
    // highlight across the channel, narrow necks and dry patches break it.
    let shine=.55;
    for (const p of row) {
      shine=.62*shine+.38*rng();
      p.side=.53*p.dy-.85*p.dx;
      p.wet=clamp((p.r-.6)*.53);
      p.halfLight=(.55+.23*shine)*p.side;
      p.glow=clamp(2.8*(shine-.26))*(.42+.58*Math.abs(p.side))*p.wet;
    }
    ribbon(row,ink.dark,()=>0,()=>1);
    ribbon(row,ink.stain,p=>.08*p.side,p=>.75*p.wet);
    ribbon(row,ink.wash,p=>p.halfLight*.48,p=>p.wet*(.25+.18*p.glow));
    ribbon(row,ink.sheen,p=>p.halfLight*.85,p=>.24*p.glow);
    ribbon(row,ink.wash,p=>-.8*p.side,p=>Math.max(0,p.wet-.45)*.17);
    ribbon(row,ink.gloss,p=>p.halfLight,p=>.23*(p.glow-.33));
    ribbon(row,ink.glint,p=>p.halfLight,p=>.32*(p.glow-.71));
  }

  function paperTones() {
    const halo=[],wash=[],body=[],bank=[],grain=[];
    function layers() {
      return [
        {d:halo.join(''),fill:'#725942',opacity:.15},
        {d:wash.join(''),fill:'#4d3b30',opacity:.31},
        {d:body.join(''),fill:'#211c19',opacity:.85},
        {d:bank.join(''),fill:'#100f0e',opacity:.83},
        {d:grain.join(''),fill:'#95826a',opacity:.38}
      ].filter(layer => layer.d);
    }
    return {halo,wash,body,bank,grain,layers};
  }
  // A tenth of a sheet unit is enough to hold a torn edge. Keep all the
  // fibres in the same few paths, including those around a large puddle.
  const rough = (x,y) => Math.round(x*10)/10+' '+Math.round(y*10)/10;
  const loop = pts => 'M'+pts.join('L')+'Z';
  function fleck(x,y,dx,dy,w) {
    return 'M'+rough(x-dx,y-dy)+'l'+rough(dx-w*dy,dy+w*dx)+' '+
      rough(dx+w*dy,dy-w*dx)+' '+rough(-dx+w*dy*.6,-dy-w*dx*.6)+'Z';
  }
  function absorb(ink,boundary,seed) {
    const rng=random(seed+926);
    const halo=[],wash=[],body=[],inner=[];
    let tide=.42, spread=.3;
    for (const {x,y,nx,ny,r} of boundary) {
      const at = d => rough(x+nx*d,y+ny*d);
      spread=.67*spread+.33*rng();
      tide=.84*tide+.16*rng();
      const tooth=Math.min(1,r*.62);
      const front=tooth*(.15+spread*1.65+1.57*rng());
      const lip=tooth*(rng()-.57)*.84;
      const pooling=clamp(.49+3.6*(tide-.5)+.44*(rng()-.5));
      halo.push(at(front));
      wash.push(at(front*(.17+.44*rng())));
      body.push(at(lip));
      inner.push(at(lip-.14*r-Math.min(.76*r,4.4)*pooling));
      // A few long threads take up extra pigment. Most end in the wash.
      if (r>.9 && rng()<.56) {
        const tip=front*(.42+1.75*rng()**2);
        const lean=(rng()-.5)*1.65;
        const dx=tip*(nx-ny*lean),dy=tip*(ny+nx*lean);
        ink.wash.push(fleck(x+dx*.4,y+dy*.4,dx*.64,dy*.64,.13+.25*rng()));
        if (rng()<.24) ink.halo.push(fleck(x+dx*1.34,y+dy*1.34,.3+dx*.19,dy*.3,.52));
      }
      if (r>1.5 && rng()<.56) {
        const d=r*rng()*.91;
        ink.grain.push(fleck(x-nx*d,y-ny*d,.35+rng(),rng()-.46,.14+.52*rng()));
      }
    }
    ink.halo.push(loop(halo));
    ink.wash.push(loop(wash));
    ink.body.push(loop(body));
    ink.bank.push(loop(body)+loop(inner.reverse()));
  }
  function paperDrop(ink,x,y,r,seed) {
    if (r<2.3) {
      ink.bank.push(drop(x,y,r*.93));
      if (r>.8) ink.wash.push(drop(x,y,r*1.32));
      return;
    }
    const rng=random(seed);
    const phase=6.28*rng();
    const count=Math.min(196,Math.ceil(r*4.6)+7);
    const rim=[];
    for (let i=0;i<count;i++) {
      const a=Math.PI*2*i/count;
      const nx=Math.cos(a),ny=Math.sin(a)*.96;
      const radius=r*(1+.049*Math.sin(3*a+phase)+.031*Math.sin(5*a+phase*3)+
        .017*Math.cos(a*9-phase)+.008*Math.cos(a*21)-.005*Math.sin(a*43+phase));
      rim.push({x:x+nx*radius,y:y+ny*radius,nx,ny,r:radius});
    }
    absorb(ink,rim,seed);
    // Small pigment blooms interrupt the even tone of a broad dried pool.
    if (r>7) {
      for (let i=0;i<10;i++) {
        const a=6.28*rng(), d=(.37+.51*rng())*r;
        const cx=x+d*Math.cos(a),cy=y+d*Math.sin(a);
        const bloom=[], size=Math.min(.95*r-d,r*(.13+.23*rng()));
        for (let j=0;j<18;j++) {
          const t=j*Math.PI/9, radius=size*(.49+.55*rng());
          bloom.push(rough(cx+radius*Math.cos(t),cy+radius*Math.sin(t)*.82));
        }
        ink.bank.push(loop(bloom));
      }
    }
  }
  function paperRibbon(ink,row,key) {
    const left=[], right=[];
    for (let i=0;i<row.length;i++) {
      const p=row[i];
      const r=p.r*(i===0 ? .59 : 1);
      const bank = (nx,ny) => ({x:p.x+nx*r,y:p.y+ny*r,nx,ny,r});
      left.push(bank(p.dy,-p.dx));
      right.push(bank(-p.dy,p.dx));
    }
    const rim=left.concat(right.reverse());
    absorb(ink,rim.map((p,i)=>{
      const a=rim[(i+rim.length-1)%rim.length], b=rim[(i+1)%rim.length];
      return {...p,x:.5*p.x+.25*(a.x+b.x),y:.5*p.y+.25*(a.y+b.y)};
    }),key);
  }

  function puff(stroke,edge,amount,read,finish) {
    const {points,width} = stroke;
    const end=points.at(-1);
    const root=pickup(points,Math.round(2+width*.21),read);
    if (!root) return [];
    const dx=end.x-root.x, dy=end.y-root.y;
    const distance=Math.hypot(dx,dy);
    if (distance<4 || Math.hypot(end.x-points[0].x,end.y-points[0].y)<3) return [];
    const angle=Math.atan2(dy,dx);
    const speed=clamp(distance/Math.max(4,end.t-root.t)/2.8);
    const pressure=root.p ?? .64;
    const reach=Math.min(600,distance*(.76+.25*speed+.1*pressure));
    let ink=0;
    for (let y=-8;y<=8;y++) for (let x=-8;x<=8;x++) ink+=read(root.x+x,root.y+y);
    const load=.28+.72*Math.sqrt(ink/289);
    const weight=(.53+.47*load)*(.57+edge*.2)*(.8+pressure*.28)*Math.sqrt(width/52);
    const fan=(.59+.69*Math.sqrt(width/52))*(.80+amount*.2);
    const seed=Math.round(root.x*7)*8191+Math.round(root.y*7);
    const bulb=Math.min(10*weight,reach*.22);
    const natural=finish==='natural';
    const paint=natural ? paperTones() : tones();
    const deposit=natural ? paperDrop : wetDrop;
    const trace=natural ? paperRibbon : wetRibbon;
    deposit(paint,root.x+dx/distance*bulb*.46,root.y+dy/distance*bulb*.46,bulb,seed);

    function rivulet(source,bearing,length,size,key,branch) {
      if (length<2) return;
      const rng=random(key);
      const row=[];
      let x=source.x,y=source.y,veer=0, swell=.86;
      const step=branch ? 2.2 : 3.3;
      const thick=Math.min(length*.16,weight*size);
      const forkAt=51+rng()*99;
      const side=rng()<.5 ? -1 : 1;
      const forkLength=.26+rng()*.26;
      for (let i=0;i<=Math.ceil(length/step);i++) {
        const s=Math.min(length,i*step);
        const rough=clamp(s/35);
        veer=.64*veer+(rng()-.5)*(.23+.79*rough);
        const a=bearing+veer+(rng()-.5)*.5*rough;
        const tx=Math.cos(a),ty=Math.sin(a);
        const travel=i ? s-(i-1)*step : 0;
        x+=tx*travel; y+=ty*travel;
        swell=.40*swell+.60*rng();
        const neck=.18+.82*Math.pow(1-s/length,.96);
        const foot=(branch ? .61 : 2.58)*Math.exp(-s/(4*thick+5));
        const r=thick*(neck*(.16+1.69*swell)+foot);
        row.push({x,y,dx:tx,dy:ty,r});
        if (i>3 && rng()<.048) {
          const spread=(rng()<.5 ? -1 : 1)*(r+3+rng()*15);
          deposit(paint,x-ty*spread,y+tx*spread,.28+rng()*1.22*weight,key+i);
        }
      }
      const tip=row.at(-1);
      const bead=thick*(branch ? .79 : .85)*(.61+random(key+181)()*.88);
      trace(paint,row,key);
      deposit(paint,x,y,bead,key);
      // A few droplets cling to the banks; small breaks interrupt the
      // reflection, which should be most apparent near a wet shoulder.
      const flecks=random(key+1227);
      for (let i=3;i<row.length;i++) {
        const p=row[i];
        if (flecks()<.095) {
          const delta=p.r*(flecks()-.5)*1.48;
          deposit(paint,p.x-p.dy*delta,p.y+p.dx*delta,p.r*(.45+.82*flecks()),key+i);
        }
        if (!branch && flecks()<.39) {
          const radius=.24+.52*flecks();
          if (natural) continue;
          const delta=p.r*p.side*radius;
          paint.gloss.push(drop(p.x-p.dy*delta,p.y+p.dx*delta,Math.min(1.23,p.r*.25)));
        }
      }
      if (!branch) {
        const n=Math.floor(forkAt/step);
        if (amount>.23 && row[n] && length>forkAt+5) {
          rivulet(row[n],bearing+side*(.44+.29*amount),(length-forkAt)*forkLength,
            size*(.22+.24*amount),key+9527,true);
        }
      }
      const endDrop=random(key+83);
      if (length>20 && endDrop()<.68) {
        const offset=bead+4+endDrop()*16;
        deposit(paint,x+tip.dx*offset,y+tip.dy*offset,bead*(.24+.29*endDrop()),key+4);
      }
    }

    const arms=1+Math.floor(amount*3.85);
    const handed=random(seed+123)()<.5 ? -1 : 1;
    for (let i=0;i<arms;i++) {
      const key=seed+5713*i, rng=random(key+230);
      const side=i===0 ? 0 : (i%2 ? 1 : -1)*handed;
      const spread=side*(.22+.116*rng())*Math.ceil(i/2)*fan;
      const length=reach*(i===0 ? 1 : .42+.39*rng());
      rivulet(root,angle+spread,length,i===0 ? 4.9 : 2.2+1.1*rng(),key,false);
    }
    const hollow=Math.min(8*load,reach*.1);
    function local(along,across) {
      return xy(root.x+(dx*along-dy*across)*hollow/distance,
        root.y+(dy*along+dx*across)*hollow/distance);
    }
    const hollowPath='M'+local(-1.62,.7)+'Q'+local(-1.31,-1.83)+' '+local(.9,-1.18)+
      'Q'+local(-.69,-.84)+' '+local(-1.62,.7)+'Z';
    return [
      {d:hollowPath,knockout:true,opacity:.38},
      ...paint.layers()
    ];
  }
  function layers(stroke,edge,amount,read,finish) {
    if (stroke.points.length<2) return [];
    const paths=puff(stroke,edge,amount,read,finish);
    if (stroke.mirror) {
      const back=puff(stroke,edge,amount,(x,y)=>read(1000-x,y),finish);
      for (const path of back) paths.push({...path,transform:'translate(1000 0) scale(-1 1)'});
    }
    return paths;
  }
  const ease = u => { const t=clamp(u);return t*t*(3-2*t); };
  const interval = (s,lo,hi) => ease((s-lo)/(hi-lo));

  // A fixed pitch along the actual drag keeps eddies and breaking points
  // attached to the paper as more input samples arrive. Speeds are sheet
  // units per millisecond, computed across a window, not one touch event.
  function stream(points,root,pitch,limit,local) {
    const line=[{x:root.x,y:root.y,t:points[0].t,s:0}];
    let a=root, s=0;
    for (let k=1;k<points.length && s<limit;k++) {
      const b=points[k], dx=b.x-a.x,dy=b.y-a.y;
      const len=Math.hypot(dx,dy);
      if (len<.001) continue;
      const end=Math.min(limit,s+len);
      for(let d=line.length*pitch;d<=end;d+=pitch) {
        const u=(d-s)/len;
        line.push({x:a.x+u*dx,y:a.y+u*dy,t:a.t+u*(b.t-a.t),s:d});
      }
      s=end;
      a=b;
    }
    if (s-line.at(-1).s>.4 && s<limit) line.push({x:a.x,y:a.y,t:a.t,s});
    const n=line.length-1;
    const at=i=>line[Math.max(0,Math.min(n,i))];
    let lastSpeed=1;
    const rows=line.map((p,i)=>{
      const l=at(i-10), h=at(i+10), r=Math.min(4,i,n-i);
      // Geometry can look ahead to round a bend. Breakup must only use
      // the distance and time already travelled at this point on the paper.
      const from=local ? at(i-5) : l, to=local ? p : h;
      const dt=to.t-from.t;
      const speed=dt>0 ? Math.min(5,(to.s-from.s)/dt) : local ? lastSpeed : 1;
      lastSpeed=speed;
      let x=0,y=0;
      for(let j=-r;j<=r;j++) {
        const q=at(i+j),w=(1+r-Math.abs(j))/(1+r)**2;
        x+=q.x*w;y+=q.y*w;
      }
      const dx=h.x-p.x,dy=h.y-p.y,tx=p.x-l.x,ty=p.y-l.y;
      const turn=Math.atan2(tx*dy-ty*dx,dx*tx+dy*ty);
      return {x,y,s:p.s,speed,turn};
    });
    return rows;
  }

  // Dry crescents left at the pickup. A cut only affects existing pigment:
  // the translucent footprint of a new drop is its own separate print.
  function retreat(source,r,dx,dy,pull,paint,deposit,key,fresh) {
    const rng=random(key+5368),paths=[];
    const skew=rng()*.31-.15, phase=rng()*6.28;
    const at=(a,u)=>{
      const ripple=1+.034*Math.cos(3*a+phase)+.021*Math.sin(5*a-phase)+.009*Math.cos(16*a);
      return {x:source.x+r*u*ripple*(Math.cos(a)+skew*Math.sin(a)),
        y:source.y+r*u*ripple*Math.sin(a)*.94};
    };
    const arc=(a0,angle,outer,inner)=>{
      const hi=[],lo=[],count=Math.ceil(40*angle/Math.PI);
      for(let i=0;i<=count;i++) {
        const a=a0+angle*i/count,rag=.021*Math.sin(5*a+key)+.018*Math.sin(3*a)+.012*rng();
        hi.push(at(a,outer+rag));
        lo.push(at(a,inner+rag));
      }
      return contour(hi.concat(lo.reverse()));
    };
    const start=Math.atan2(dy,dx)+.74+rng()*.86;
    if(!fresh) paths.push({d:drop(source.x,source.y,r*1.04),opacity:.86*pull,knockout:true});
    else paths.push({d:contour(Array.from({length:80},(_,i)=>at(i*Math.PI/40,1))),
      fill:'#6c5b48',opacity:(.038+.042*rng())*pull});
    paths.push({d:arc(start,3.1+1.6*rng(),1,.83+.081*rng()),fill:'#665744',opacity:.09*pull},
      {d:arc(start+.3+rng(),1.3+2.2*rng(),.99,.965),fill:'#3f3024',opacity:(.14+.17*rng())*pull});
    const count=9+Math.floor(18*rng());
    for(let i=0;i<count;i++) {
      const p=at(start+4.95*rng(),.74+.21*rng());
      const rad=(.29+rng()**4*Math.min(2.55,.078*r))*pull;
      if(rad>.16) deposit(paint,p.x,p.y,rad,key+i);
    }
    return paths;
  }

  function drift(stroke,edge,amount,read,finish) {
    const {points,width,dropRadius}=stroke, fresh=dropRadius>0;
    const root=fresh || read(points[0].x,points[0].y)>.09 ? points[0] : pickup([points[0]],Math.round(2+width*.21),read);
    if(!root) return [];
    const seed=Math.round(root.x*7)*8191+Math.round(root.y*7);
    const key=(Math.imul(seed^(seed>>>16),0x7feb352d)>>>0);
    const rng=random(key);
    const pitch=3.15;
    // Saved version-2 gestures keep their original silhouette on replay.
    const local=stroke.flow!==2;
    const rows=stream(points,root,pitch,1120,local),n=rows.length-1, length=rows[n].s;
    if(length<3) return fresh ? dropLayers(root.x,root.y,dropRadius,finish) : [];
    const wet=finish!=='natural', paint=wet ? tones() : paperTones();
    const deposit=wet?wetDrop:paperDrop, trace=wet?wetRibbon:paperRibbon;
    let r=dropRadius;
    if(!fresh) {
      // Estimate the local reservoir, including partial contact with a thin line.
      const range=Math.max(7,Math.min(56,width*.44));
      let area=0;
      for(let j=0;j<20;j++) {
        const a=j*Math.PI/10,dx=Math.cos(a),dy=Math.sin(a);
        for(let k=1;k<=10;k++) {
          const d=range*(k-.5)/10;
          area+=read(root.x+d*dx,root.y+d*dy)*(2*k-1);
        }
      }
      r=Math.max(2,range*Math.sqrt(area/2000));
    }
    const scale=Math.sqrt(width/66), vol=fresh?1:.28+.72*clamp(r/(width*.35));
    const load=(.46+.17*edge)*(.82+.28*(root.p??.64))*scale*vol;
    const pull=interval(length,0,r*4+42);
    const dir=rows[Math.min(n,8)],mag=Math.hypot(dir.x-root.x,dir.y-root.y)||1;
    const dx=(dir.x-root.x)/mag,dy=(dir.y-root.y)/mag;
    const paths=retreat(root,r,dx,dy,pull,paint,deposit,key,fresh);

    const impulse=p=>interval(p.speed/(stroke.finger?1.16:1),1.64,2.48);
    const shoulder=2.6*r+31;
    if (local) {
      // Carry a flick forward for just a fraction of the bead spacing.
      // A slow segment after it can immediately form a new continuous jet.
      let burst=0, prev=0;
      for (const p of rows) {
        burst=Math.max(impulse(p),burst-(p.s-prev)/16);
        p.breakup=burst*interval(p.s,35,123)*interval(p.s,1.5*r,shoulder);
        prev=p.s;
      }
    } else {
      let burst=0;
      for(let i=n;i>=0;i--) {
        const p=rows[i];
        burst=Math.max(impulse(p)*interval(p.s,35,123),burst-.0017);
        p.breakup=burst*interval(p.s,1.5*r,shoulder);
      }
    }
    // A change of bearing splits the current. The primary follows the
    // pointer, the second tongue keeps the incoming momentum.
    const turns=[];
    for(let i=9;i<n-6 && turns.length<3;i++){
      const v=Math.abs(rows[i].turn);
      if(amount<.04 || v<.43 || v<Math.abs(rows[i-1].turn) || v<=Math.abs(rows[i+1].turn)) continue;
      if(turns.length && i-turns.at(-1)<37) continue;
      turns.push(i);
    }

    const phase=rng()*6.28, spacing=(24+rng()*17)*(.57+.43*scale);
    const wobble=phase+4.7*rng(), ripple=16+24*rng();
    let bend=0, fat=.5;
    const trunk=random(key+3057);
    const wind=random(key+8395);
    const lean=(wind()-.5)*41, gust=35+89*wind(), force=.68+.65*wind(), drift=.57+1.2*wind();
    for(let i=0;i<=n;i++){
      const p=rows[i];
      const a=rows[Math.max(0,i-3)],b=rows[Math.min(n,i+3)];
      const len=Math.hypot(b.x-a.x,b.y-a.y)||1;
      p.dx=(b.x-a.x)/len;p.dy=(b.y-a.y)/len;
    }
    for(let i=0;i<=n;i++){
      const p=rows[i],s=p.s;
      bend=.74*bend+2*(trunk()-.5);
      fat=.67*fat+.33*trunk();
      const slip=Math.sin(s/gust+.17*Math.sin(s*.048))*lean;
      const off=(bend+.7*Math.sin(.085*s+wobble))*interval(s,0,32)*(1.2+.6*scale)
        +slip*interval(s,32,183)*(.63+.37*amount);
      p.x-=off*p.dy;p.y+=off*p.dx;
      const swell=1+1.45*Math.max(0,Math.cos(wobble+s/ripple))**6;
      let neck=load*force*(.6+5.4*Math.exp(-s/(204*scale*drift)))*(.82+.38*fat)*(.8+.28/(.45+p.speed));
      neck*=1+(swell-1)*(.25+.45*amount);
      for(const index of turns) {
        const d=s-rows[index].s;
        neck+=amount*load*4.1*Math.exp(-Math.abs(d)/(d<0?64:26));
      }
      const foot=r*(.77+.14*amount)*Math.exp(-Math.max(0,s-r*.71)/(r*.69+3));
      const pulse=Math.cos(6.283*s/spacing+phase+.67*Math.sin(s/43+wobble));
      p.pulse=pulse;
      p.r=(Math.max(foot,neck)*(.64+.66*fat))*Math.max(0,1+p.breakup*(1.83*pulse-1.64));
    }
    // The stretched foot leaves a crescent at the back of the old drop.
    const shift=Math.min((.73+.36*rng())*r,length*.36)*interval(length,0,2*r+19);
    for(const p of rows) p.r*=interval(p.s,shift*.43,shift+r*.38);
    // The starting pool and side filaments respond to their own pass.
    // Neither should dry up when the hand accelerates further downstream.
    const rootBreak=rows[local ? Math.min(n,Math.ceil(shoulder/pitch)) : n].breakup;
    deposit(paint,root.x+shift*dx,root.y+shift*dy,r*(1-pull*(.39+.19*rng()+.17*rootBreak)),seed);

    function droplets(row,k,scatter) {
      const spr=random(k+417);
      for(let i=1;i<row.length;i++) {
        const p=row[i],j=p.breakup||0;
        if(j>.15 && i+1<row.length && p.pulse>=row[i-1].pulse && p.pulse>row[i+1].pulse) {
          deposit(paint,p.x,p.y,Math.min(15,(3+9*spr())*Math.sqrt(j*load)),k+i);
        }
        if(spr()<scatter*(.13+.67*j)) {
          const margin=(spr()<.5?-1:1)*(p.r+2+spr()**2*(19+42*j));
          deposit(paint,p.x-p.dy*margin,p.y+p.dx*margin,.33+spr()**3*(1.52+2.7*j)*Math.sqrt(load),k-i);
        }
      }
    }
    function filament(start,angle,size,reach,seed,curve,tip) {
      if(reach<5 || size<.33) return;
      const rr=random(seed),tail=[];
      let {x,y}=start,vein=0,q=.5;
      const count=Math.ceil(reach/2.7);
      for(let i=0;i<=count;i++){
        const s=Math.min(reach,i*2.7);
        vein=.67*vein+(rr()-.5)*.52;
        q=.58*q+.42*rr();
        const a=angle+vein+curve*Math.sin(.017*s)+.09*Math.sin(.069*s);
        const dx=Math.cos(a),dy=Math.sin(a),ds=i?s-(i-1)*2.7:0;
        x+=dx*ds;y+=dy*ds;
        const r=size*(.12+.88*Math.exp(-s/(51+size*10)))*(.56+.86*q)*(1-.78*interval(s,reach-24,reach));
        tail.push({x,y,r,dx,dy});
      }
      trace(paint,tail,seed);droplets(tail,seed,.52);
      if(tip>.25) deposit(paint,x,y,Math.min(7,tip*interval(reach,5,47)),seed+35);
      return tail;
    }
    const feed=rng()<.5?-1:1;
    const extras=Math.floor(amount*(.65+3.92*rng()));
    for(let i=0;i<extras;i++){
      const index=Math.round((r*.72+11+rng()*(78+39*i)+i*38)/pitch);
      if(index>=n) break;
      const p=rows[index],dir=rows[Math.max(0,index-6)];
      const side=i%2?-feed:feed;
      const a=Math.atan2(dir.dy,dir.dx)+side*(.24+.78*rng());
      const nearFork=turns.length?interval(rows[turns[0]].s-p.s,40,89):1;
      const split=local ? impulse(p) : rows[Math.min(n,index+21)].breakup;
      const size=load*(1.77+4.37*rng())*amount*(1-split)**2*nearFork;
      const reach=Math.min(54+218*rng(),(length-p.s)*(.27+.46*rng()));
      const fork=filament(p,a,size,reach,key+73+i*17,-side*rng()*.58,rng()**2*size);
      if(size>3.21 && fork?.length>27 && amount>.64) {
        const joint=fork[23];
        filament(joint,Math.atan2(joint.dy,joint.dx)+side*.58,size*.48,(reach-64)*.68,key+501+i*17,-side*.19,.22*size);
      }
    }
    for(const index of turns) {
      const p=rows[index],a=rows[Math.max(0,index-13)],t=Math.sign(p.turn);
      const angle=Math.atan2(p.y-a.y,p.x-a.x)-t*(.10+.11*amount);
      const span=(length-p.s)*(.58+.27*amount);
      const size=amount*load*8.4*(1-.79*p.breakup);
      const arm=filament(p,angle,size,Math.min(343,span),key+index*531,.22*t,3.3*load);
      if(arm?.length>31 && amount>.58) {
        const point=arm[27];
        filament(point,angle+t*.61,size*.36,Math.min(105,(span-72)*.59),key+index*263,.21*t,load);
      }
    }
    // Interrupt the material itself at a broken neck. This matters for
    // absorbent paper, whose ragged banks cannot simply have zero width.
    let start=0;
    for(let i=0;i<=n+1;i++) {
      if(i<=n && rows[i].r>.08) continue;
      if(i-start>1) trace(paint,rows.slice(start,i),key+start);
      start=i+1;
    }
    droplets(rows,key+678,1);
    const tip=rows[n];
    if(length>2*r) {
      const bead=Math.min(13,load*(1.73+5.33*random(key+495)())+tip.r*.36)*interval(length,2*r,3*r+19);
      if(bead>.15) deposit(paint,tip.x,tip.y,bead,key+71);
    }
    return paths.concat(paint.layers());
  }

  function flowPuff(stroke,edge,amount,read,finish) {
    const paths=drift(stroke,edge,amount,read,finish);
    if(stroke.mirror && stroke.points.some(p=>Math.abs(p.x-500)>.25)) {
      const back=stroke.dropRadius ? paths.slice() : drift(stroke,edge,amount,(x,y)=>read(1000-x,y),finish);
      for(const path of back) paths.push({...path,transform:'translate(1000 0) scale(-1 1)'});
    }
    return paths;
  }
  globalThis.InkBlow={layers,pickup,dropLayers,puff:flowPuff};
})();
