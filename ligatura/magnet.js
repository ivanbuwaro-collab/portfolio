/* Magnetic ink. The printed silhouette, shaded faces and their normals are
   built only when the hand or field moves. Relighting changes no coordinates. */
(() => {
  'use strict';
  const {abs, min, max, round, sin, cos, atan2, hypot, PI, exp} = Math;
  const clamp = t=>max(0,min(1,t)), mix=(a,b,t)=>a+(b-a)*t;
  const num=x=>round(x*10)/10;
  const coords=Array.from({length:18001},(_,i)=>String((i-4000)/10));
  function fmt(v){const i=round(v*10);return coords[i+4000]??i/10}
  const xy=(x,y)=>fmt(x)+' '+fmt(y);
  const rad=PI/180;
  const silver='#f4faff', mirror='translate(1000 0) scale(-1 1)';
  const palette=['#0b0d12','#101115','#141419','#18191e','#1d1e22','#25272e','#32343a'];
  const bands=31;
  function random(seed) {
    let x=(seed|0)||421;
    return ()=>{ x^=x<<13; x^=x>>>17; x^=x<<5; return (x>>>0)/4294967296; };
  }
  const circle=(x,y,r)=>'M'+xy(x-r,y)+'a'+xy(r,r)+' 0 1 1 '+xy(r*2,0)+'a'+xy(r,r)+' 0 1 1 '+xy(-2*r,0)+'Z';
  function nodes(stroke) {
    // Fixed arc-length steps keep the phase, speed and seed at a given point
    // unchanged when a long fast tail is added to a slow section.
    const p=stroke.points, roots=[];
    let s=0, next=0;
    const step=max(3.7,stroke.width*.030);
    for(let i=1;i<p.length;i++) {
      const a=p[i-1],b=p[i],dx=b.x-a.x,dy=b.y-a.y,d=hypot(dx,dy);
      if(!d || d>5000)continue;
      for(;next<=s+d;next+=step){
        const f=(next-s)/d;
        roots.push({x:a.x+f*dx,y:a.y+f*dy,s:next,t:mix(a.t,b.t,f),
          p:a.p==null||b.p==null?null:mix(a.p,b.p,f)});
      }
      s+=d;
    }
    if(roots.length<2)return [{...p[0],s:0,theta:0,load:1}];
    for(let i=0;i<roots.length;i++) {
      const q=roots[i],a=roots[max(i-3,0)],b=roots[min(roots.length-1,i+3)];
      q.theta=atan2(b.y-a.y,b.x-a.x);
      const speed=(b.s-a.s)/max(1,b.t-a.t);
      q.load=q.p===null ? .16+.84/(1+(speed/1.01)**1.84):.14+.86*clamp(q.p);
    }
    return roots;
  }

  // Live gestures use the very same vertices on a canvas. Feeding thousands
  // of SVG commands back through the DOM on each move stalls slower phones.
  class Chunks{
    parts=[];
    size=0;
    moveTo(x,y){
      if(this.size++%24===0){this.part=new Path2D();this.parts.push(this.part)}
      this.part.moveTo(x,y);
    }
    lineTo(x,y){this.part.lineTo(x,y)}
    arc(x,y,r){this.part.arc(x,y,r,0,2*PI)}
    closePath(){this.part.closePath()}
  }
  const batch=live=>live ? new Chunks() : [];
  const collect=b=>Array.isArray(b) ? b.join('') : b;
  function facet(b,x,y,x1,y1,x2,y2,x3,y3){
    if(Array.isArray(b)){
      b.push('M'+xy(x,y)+'L'+xy(x1,y1)+' '+xy(x2,y2)+(x3==null?'':' '+xy(x3,y3))+'Z');
    }else{
      b.moveTo(x,y);b.lineTo(x1,y1);b.lineTo(x2,y2);
      if(x3!=null)b.lineTo(x3,y3);
      b.closePath();
    }
  }
  function build(stroke,edge,amount,{open=false,progress=1,field=null,live=false}={}) {
    const roots=nodes(stroke),tap=roots.length===1, start=roots[0];
    const seed=(round(start.x*13)*7133 ^ round(start.y*9)*27371 ^ 928699);
    // A resting magnet lifts a taller tuft without re-seeding the powder.
    const wait=tap && Number.isFinite(stroke.liftTime) && Number.isFinite(start.t) ?
      clamp((stroke.liftTime-start.t-220)/850) : 0;
    const w=max(12,min(250,stroke.width*(1+.42*wait))), detail=.62+edge*.22;
    const faces=palette.map(()=>batch(live)),shine=Array.from({length:bands},()=>batch(live));
    // Old sketches retain the exact chain layout that they were drawn with.
    const legacy=stroke.brush?.mode==='magnet' && !stroke.brush.filings;
    const sparkle=Array.from({length:bands},()=>batch(live));
    const shadows=Array.from({length:3},()=>batch(live)), core=[],droplets=[],contact=[],lights=[],paths=[];
    const add=(d,attrs,light,solid=false)=>{
      if(!d)return;
      const path={d,...attrs};
      const index=paths.push(path)-1;
      if(light)lights.push({...light,index});
      if(solid)contact.push(path);
    };
    let left=[],right=[];
    function thread(x,y,theta,thick){
      const dx=-sin(theta)*thick,dy=cos(theta)*thick;
      left.push(xy(x+dx,y+dy));right.push(xy(x-dx,y-dy));
    }
    function bead(x,y,r) {
      core.push(circle(x,y,r));
      if(r>4)droplets.push({x,y,r});
    }
    // Each hand movement lays down a closed dark spine and loose grains.
    // Height is controlled by the hand. Neighbouring chains share a field
    // direction, while the individual grains turn a few degrees either way.
    function powder(layer,x,y,r){
      if(live){layer.moveTo(x+r,y);layer.arc(x,y,r,0,2*PI)}
      else layer.push(circle(x,y,r));
    }
    function chain(x,y,angle,length,restLength,weight,bend,g){
      const r0=weight*(.41+.91*g()), tx=cos(angle),ty=sin(angle);
      // Stretch the same particles when the hand moves, without reseeding
      // them each time a tip crosses a length threshold.
      const count=min(15,max(1,round(restLength/(5.8+g()*6.1))));
      const step=length/count, phase=g()-.5, exposed=g();
      const roll=.19*phase+.23*(g()-.5);
      let sx=x,sy=y;
      for(let k=0;k<count;k++){
        const u=(k+.5)/count, t=angle+u*bend+.205*(g()-.5);
        const dx=cos(t),dy=sin(t);
        const breadth=r0*(1-.44*u)*(.68+.66*g());
        const nx=-dy*breadth,ny=dx*breadth;
        // The tips break into discrete particles. Keep the overlaps at
        // the roots so that a thumbnail still reads as a single ink mark.
        const len=step*(1.17+.08*g()-u*u*(.18+.39*g()));
        const ex=sx+dx*len,ey=sy+dy*len;
        const slant=(g()-.5)*.6, end=.53+.42*g();
        const shade=Math.floor(5*g()**2);
        facet(faces[shade],sx-nx,sy-ny,sx+.78*nx,sy+.78*ny,
          ex+nx*end,ey+ny*end,ex-nx*.72+slant*dx,ey-ny*.72+slant*dy);
        if(k===count-1 || g()<.21)powder(faces[shade],ex,ey,breadth*(.54+.58*g()));
        // Give a whole chain one face normal, then let it roll along its
        // length. Only the exposed bevel can catch the moving strip light.
        const n=(tap ? .83*tx : (sx-500)*.00183+.42*tx*ty-.13*tx)
          +roll+.54*(u-.52)+.15*(g()-.5);
        const b=round(clamp(.5+.456*n)*(bands-1));
        const f=.09+.26*g(), h=.35+.26*g(), hot=g();
        const rx=sx+dx*len*f+nx*h,ry=sy+dy*len*f+ny*h;
        const px=ex+nx*end,py=ey+ny*end;
        const edge=.87*min(breadth,1.42);
        if(exposed>.47 && len>3.2 && abs(n)<1.18){
          facet(shine[b],rx,ry,px,py,px+dy*edge*.48,py-dx*edge*.48,
            rx+dy*edge*.84,ry-dx*edge*.84);
          if(hot>.62 && exposed>.62){
            const fraction=.28+.58*hot;
            facet(sparkle[b],px,py,mix(px,rx,fraction),mix(py,ry,fraction),
              mix(px,rx,.6*fraction)+dy*edge*1.25,mix(py,ry,.6*fraction)-dx*edge*1.25);
          }
        }
        if(k===0 && exposed>.63 && length>12){
          const level=min(2,Math.floor(length/48)), shadow=shadows[level];
          const x1=x+tx*length*.64,y1=y+ty*length*.64;
          if(live){shadow.moveTo(x,y);shadow.lineTo(x1,y1)}
          else shadow.push('M'+xy(x,y)+'L'+xy(x1,y1));
        }
        sx+=dx*step;sy+=dy*step;
      }
    }
    function layFilings(){
      const phase=(seed%367)*.027, crest=random(seed^0x788ce31),
        frequency=.0107+.0049*crest(), direction=cos(start.theta)<0?1:-1;
      // Aperiodic groups of steep crests, low satellites and bare stretches.
      // Use travelled distance, never the final stroke length or mean speed.
      const peaks=[];
      for(let s=45+crest()*137;s<roots.at(-1).s+300;){
        const scale=.70+.39*crest(), spread=22+crest()*26;
        peaks.push([s,spread,scale]);
        if(crest()>.2)peaks.push([s+61+crest()*51,16+crest()*13,scale*(.35+.36*crest())]);
        s+=196+crest()*193;
      }
      let first=0;
      const focus=field||(open&&!tap ? {...roots.at(-1),strength:.27} : null);
      if(tap)bead(start.x,start.y,.177*w);
      for(let i=0;i<roots.length;i+=min(8,1+Math.floor(i/810))){
        const p=roots[i],g=random(seed^Math.imul(i+1,0x9e3779b1));
        while(first<peaks.length && peaks[first][0]<p.s-185)first++;
        let wave=.022;
        for(let j=first;j<peaks.length&&peaks[j][0]<p.s+185;j++){
          const [s,d,h]=peaks[j];
          wave+=h*exp(-.5*((s-p.s)/d)**2);
        }
        const load=p.p==null ? clamp((p.load-.145)*1.25) : clamp(p.p);
        const crestHeight=p.p==null ? (.063+.99*load)*wave : load**1.21*(1.08+.07*wave);
        const height=tap ? 1 : min(1.12,crestHeight);
        const thickness=1.08+w*(.012*load+.059*height)*(.58+.47*amount);
        const size=w*height*(.57+.57*amount);
        const sway=sin(phase-.73+p.s*frequency*.83)+.11*sin(p.s*.047+phase*.33);
        const normal=p.theta+direction*PI/2+sway*.816;
        const liftAngle=focus?atan2(focus.y-p.y,focus.x-p.x):0;
        const d2=focus ? (focus.x-p.x)**2+(focus.y-p.y)**2:0;
        const lift=focus ? (focus.strength??1)*exp(-d2/(w*w*1.95+2900)):0;
        if(!tap){
          thread(p.x,p.y,p.theta,thickness*(.77+.39*g()));
          const offset=(g()-.5)*thickness*1.38;
          powder(faces[0],p.x-offset*sin(p.theta),p.y+offset*cos(p.theta),(.41+.53*g())*thickness);
          if(height>.38 && g()<.042){
            const r=thickness*(.53+.86*g());
            bead(p.x+sin(p.theta)*direction*r*.49,p.y-cos(p.theta)*direction*r*.49,r);
          }
        }
        const branches=tap ? round(16+11*amount) : 1;
        const rise=tap ? .19+.81*progress : 1;
        for(let j=0;j<branches;j++){
          const a=tap ? j/branches*2*PI+phase+.20*g() : normal;
          const pull=lift*(tap ? .83 : .92);
          const pulled=pull ? atan2(mix(sin(a),sin(liftAngle),pull),mix(cos(a),cos(liftAngle),pull)) : a;
          const tall=tap ? .4+.26*sin(3*a+phase)+.32*g() : .63+.48*g();
          const base=1.5+size*tall, len=rise*(base+lift*(.14*w+.38*size));
          const amountHere=amount*(tap ? 7.9 : 1.45+8.54*height);
          const total=round(.7+amountHere*(.61+.83*g()));
          const bend=.18*sin(phase+p.s*.041)+.24*(g()-.5);
          const radius=(1.09+.008*w)*detail*(.70+.45*min(height,1));
          for(let k=0;k<total;k++){
            const t=pulled+(g()+g()-1)*.59+.19*(g()-.5);
            const fraction=.29+.80*g();
            const offset=(g()-.5)*thickness*1.4, jitter=(g()-.5)*4.3;
            const x=p.x-offset*sin(p.theta)+jitter*cos(p.theta);
            const y=p.y+offset*cos(p.theta)+jitter*sin(p.theta);
            chain(x,y,t,len*fraction,base*fraction,radius,bend+.26*(g()-.5),random(g()*4294967296));
          }
          // Fines around the damaged edge, in small isolated spills.
          if(tap || g()<.24+.17*height){
            const a=pulled+PI*(g()<.47?1:0),dist=thickness+(.045+.28*g())*w;
            const count=round(1+g()**2*6);
            for(let k=0;k<count;k++){
              const t=a+(g()-.5)*1.9,r=(.1+g())*dist;
              powder(faces[0],p.x+cos(t)*r,p.y+sin(t)*r,(.34+g()**3*1.24)*detail);
            }
          }
        }
      }
    }

    function originalFilings(){
      function tuft(x,y,a,size,thick,count,g,bend,pickup,rise) {
        // Chains consist of dark tapered shards with a fractured silver face.
        for(let j=0;j<count;j++){
          const dir=a+(g()+g()-1)*.51, len=size*(.23+.81*g()), twist=bend+.44*(g()-.5);
          const n=max(1,min(11,round(len/(8+13*g()))));
          const r=thick*(.35+.8*g()), shift=(g()-.5)*thick*4;
          let sx=x+cos(dir+PI/2)*shift,sy=y+sin(dir+PI/2)*shift;
          for(let k=0;k<n;k++){
            const u=(k+.5)/n, t=dir+u*twist+.31*(g()-.5), along=len*rise/n;
            const tx=cos(t),ty=sin(t),v=along*(.93+.16*g());
            const ex=sx+tx*v,ey=sy+ty*v, radius=max(.28,r*(1-.55*u)*(.57+.75*g()));
            const nx=-ty*radius,ny=tx*radius;
            const ox=sx+.85*nx,oy=sy+.85*ny,fx=ex+.65*nx,fy=ey+.65*ny;
            const tipX=ex-.28*nx,tipY=ey-.28*ny;
            const level=min(2,Math.floor(u*len/45));
            const shade=Math.floor(g()**2*4.95);
            facet(faces[shade],sx-nx,sy-ny,ox,oy,fx,fy,tipX,tipY);
            facet(faces[min(6,shade+1+Math.floor(g()*2))],sx+tx*v*.19+nx*.16,sy+ty*v*.19+ny*.16,
              fx,fy,ex-tx*v*.2-nx*.42,ey-ty*v*.2-ny*.42);
            // Project a tilted face normal onto the light's travel. A broad
            // shoulder survives reduction to phone size around the narrow peak.
            const normal=(tap ? .86*tx:.69*(sx-500)/500+.93*tx*ty)+.47*(g()+g()-1)+.24*pickup;
            if(g()>.19 && abs(normal)<1.13){
              const band=round(clamp(.5+.46*normal)*(bands-1));
              facet(shine[band],ox,oy,fx,fy,tipX,tipY,sx+tx*v*.09-nx*.38,sy+ty*v*.09-ny*.38);
            }
            if(j%2===0){
              const shadow=shadows[level];
              if(live){shadow.moveTo(sx,sy);shadow.lineTo(ex,ey)}
              else shadow.push('M'+xy(sx,sy)+'L'+xy(ex,ey));
            }
            sx+=tx*along;sy+=ty*along;
          }
        }
      }
      const freq=.027+(seed%71)*.00006, phase=(seed%201)*.042;
      // Lower sampling density progressively only on very long gestures.
      const pulse=(s)=>.50+.25*sin(s*freq+phase)+.16*cos(s*freq*1.74-phase)+.09*cos(s*.081);
      if(tap)bead(start.x,start.y,w*.185);
      let lastBead=-120;
      for(let i=0;i<roots.length;i+=min(8,1+Math.floor(i/810))){
        const p=roots[i],g=random(seed^Math.imul(i+1,0x9e3779b1)),wave=pulse(p.s);
        const side=sin(phase*.6+p.s*.006)>.68?1:-1;
        const height=tap?1:Math.pow(p.load,.83)*(.10+1.18*clamp(wave)**1.58);
        const thickness=.81+height*w*.094;
        if(!tap){
          thread(p.x,p.y,p.theta,thickness*(.83+.27*g()));
          if(height>.26 && p.s-lastBead>114 && (i===0 || wave>.60 && pulse(p.s+5)<wave && pulse(p.s-5)<=wave)){
            const r=w*(.044+.097*height);
            bead(p.x+sin(p.theta)*side*r*.78,p.y-cos(p.theta)*side*r*.78,r);lastBead=p.s;
          }
        }
        const length=(.094+height)*w*(.45+.62*amount);
        const bend=.36*sin(phase+p.s*.056)+.4*(g()-.5);
        const normal=p.theta+side*PI/2 + .61*sin(phase+p.s*.022)+.16*(g()-.5);
        const focus=field||(open&&!tap?roots.at(-1):null);
        let lift=0,angle=normal;
        if(focus){
          const dx=focus.x-p.x,dy=focus.y-p.y;
          lift=focus.strength??1;
          lift*=exp(-((dx*dx+dy*dy)/(w*w*1.88+2400)));
          if(hypot(dx,dy)>2)angle+=lift*atan2(sin(atan2(dy,dx)-angle),cos(atan2(dy,dx)-angle));
        }
        const rise=tap ? .21+.79*progress:1;
        const branches=tap?round(14+14*amount):1;
        for(let h=0;h<branches;h++){
          let a=angle;
          if(tap){
            a=h/branches*2*PI+phase+.24*g();
            if(lift>0){
              const target=atan2(focus.y-p.y,focus.x-p.x);
              a+=lift*.81*atan2(sin(target-a),cos(target-a));
            }
          }else if(g()<.105)a+=PI+.36*g();
          const size=tap?(.34+.66*g())*length:length*(.45+.69*g());
          const mass=tap?1:height;
          const n=round(1+(tap?2:0)+amount*(1.32+mass*6.1)*(.50+.72*g()));
          const radius=(1.38+.009*w)*(.68+.6*mass)*detail;
          const root=tap?w*.123:thickness*(g()-.5);
          tuft(p.x+root*cos(a),p.y+root*sin(a),a,size,radius,n,g,bend,lift,rise*(1+.45*lift));
          // Let some grains lie flat outside the tuft.
          for(let k=0;k<(tap?6:3);k++){
            const t=a+(g()-.5)*2.15, dist=(.18+g()*.9)*size*rise;
            const x=p.x+cos(t)*dist,y=p.y+sin(t)*dist;
            const r=(.39+g()**3*1.31)*detail;
            if(live){faces[k%2].moveTo(x+r,y);faces[k%2].arc(x,y,r,0,2*PI)}
            else faces[k%2].push(circle(x,y,r));
          }
        }
      }

    }
    if(legacy)originalFilings();
    else layFilings();
    for(let i=0;i<3;i++){
      add(collect(shadows[i]),{fill:'none',stroke:'#24202b','stroke-linecap':'round','stroke-width':num(detail*(2.85+.69*i))},
        {kind:'shadow',z:[3,8,15][i]});
    }
    if(left.length>1)add('M'+left.join('L')+'L'+right.reverse().join('L')+'Z',{fill:'#14161c'},null,true);
    add(core.join(''),{fill:'#0f1117'},null,true);
    for(const {x,y,r} of droplets){
      const local=(a,b)=>xy(x+a*r,y+b*r);
      const lens=(w,h,shift)=>'M'+local(-w,shift)+'Q'+local(-.16,shift+h)+' '+local(w,shift-.075)+'Q'+local(.08,shift+h*.34)+' '+local(-w,shift)+'Z';
      if(!legacy){
        add(lens(.61,.25,.56)+lens(.24,.095,.68),{fill:'#a8afbd'},{kind:'drop',x,y});
        continue;
      }
      add(circle(x,y+.13*r,r*.82),{fill:'#161a21'},{kind:'drop',x,y});
      add(circle(x,y+.29*r,r*.56),{fill:'#242937'},{kind:'drop',x,y});
      add(lens(.79,.50,.36),{fill:'#5a6474'},{kind:'drop',x,y});
      add(lens(.47,.24,.48)+lens(.22,.06,.69),{fill:'#ecf4ff'},{kind:'drop',x,y});
      add(lens(.46,-.16,-.76),{fill:'#808899'},{kind:'drop',x,y});
    }
    // Partition opaque outlines too. Very large self-intersecting paths are
    // costly for mobile rasterizers even when only the light changes.
    faces.forEach((batch,i)=>{
      if(live)add(batch,{fill:palette[i]},null,true);
      else for(let j=0;j<batch.length;j+=96)add(batch.slice(j,j+96).join(''),{fill:palette[i]},null,true);
    });
    shine.forEach((batch,i)=>add(collect(batch),{fill:silver},{kind:'glint',angle:170*i/(bands-1)-85}));
    sparkle.forEach((batch,i)=>add(collect(batch),{fill:'#fffef9'},{kind:'spark',angle:170*i/(bands-1)-85}));
    if(stroke.mirror && !(tap && abs(start.x-500)<.25)){
      const offset=paths.length, copies=new Map();
      for(const p of paths.slice()){
        const mirrored={...p,transform:mirror};copies.set(p,mirrored);paths.push(mirrored);
      }
      contact.push(...contact.map(p=>copies.get(p)));
      lights.push(...lights.map(l=>({...l,index:l.index+offset,reflected:true})));
    }
    const pigment=new Set(contact);
    const solids=[];
    paths.forEach((p,i)=>{if(pigment.has(p))solids.push({i,fill:p.fill})});
    const model={paths,lights,contact,legacy,solids,dark:false};
    illuminate(model,-32,'mixed');
    return model;
  }
  function illuminate(model,angle,style,group){
    const soft=style==='soft',hard=style==='hard';
    const dark=style==='silhouette';
    if(model.dark!==dark){
      for(const {i,fill} of model.solids){
        const color=dark ? '#171719' : fill;
        model.paths[i].fill=color;
        group?.children[i].setAttribute('fill',color);
      }
      model.dark=dark;
    }
    for(const l of model.lights){
      const p=model.paths[l.index],a=l.reflected?-angle:angle;
      let k, v;
      if(l.kind==='glint' || l.kind==='spark'){
        const d=a-l.angle;
        const narrow=exp(-((d/7.6)**2)),broad=exp(-((d/24)**2));
        const value=l.kind==='spark' ? (soft ? .035 : .985)*exp(-((d/5.3)**2)) :
          soft ? .043+.28*broad :
          hard ? .006+.055*broad+.93*narrow :
          .025+.055*exp(-((l.angle/36)**2))+.093*broad+.41*narrow;
        const strength=model.legacy ? .47 : 1;
        k='opacity';v=dark ? 0 : round(min(1,value*strength)*100)/100;
      }else{
        k='transform';
        const prefix=l.reflected?mirror+' ':'';
        const droplet=l.kind==='drop';
        const distance=droplet ? 0 : l.z*(soft ? .48:hard?1:.78);
        v=droplet ? prefix+'rotate('+num(180+a*(soft ? .68:1))+' '+xy(l.x,l.y)+')'
          : prefix+'translate('+xy(-distance*sin(a*rad),distance*cos(a*rad))+')';
        const opacity=dark ? 0 : droplet ? (soft ? .26:.53) : soft ? .035:hard ? .09:.057;
        if(p.opacity!==opacity){
          p.opacity=opacity;group?.children[l.index].setAttribute('opacity',opacity);
        }
      }
      if(p[k]!==v){p[k]=v;group?.children[l.index].setAttribute(k,v)}
    }
  }
  function preview(ctx,stroke,edge,amount,options,{angle,style}){
    const model=build(stroke,edge,amount,{...options,live:true});
    illuminate(model,angle,style);
    for(const p of model.paths){
      if(p.opacity===0)continue;
      ctx.save();
      if(p.transform?.startsWith(mirror)){ctx.translate(1000,0);ctx.scale(-1,1)}
      const transform=p.transform?.replace(mirror,'').trim();
      if(transform){
        const [a,b,c]=transform.slice(transform.indexOf('(')+1,-1).split(' ').map(Number);
        if(transform.startsWith('rotate')){ctx.translate(b,c);ctx.rotate(a*rad);ctx.translate(-b,-c)}
        else ctx.translate(a,b);
      }
      ctx.globalAlpha=p.opacity ?? 1;
      const shapes=typeof p.d==='string' ? [new Path2D(p.d)] : p.d.parts;
      if(p.stroke){
        ctx.lineCap='round';ctx.lineWidth=p['stroke-width'];ctx.strokeStyle=p.stroke;for(const shape of shapes)ctx.stroke(shape);
      }else{ctx.fillStyle=p.fill;for(const shape of shapes)ctx.fill(shape)}
      ctx.restore();
    }
  }
  globalThis.InkMagnet={build,illuminate,preview};
})();

// Recorded in the same units as the other studies. No prerendered frames.
if(typeof PenGesture==='function'){
  const plume=PenGesture(24,[118,670,.04,2.3],[
    [233,453,659,147,766,174,.43,1.1],
    [886,171,647,498,443,522,.99,.42],
    [257,546,218,423,339,382,.41,.93],
    [510,321,839,687,709,777,.77,.58],
    [585,865,233,825,154,743,.02,2.64]
  ]);
  plume.brush={mode:'magnet',filings:2,width:129,edge:2.4,amount:.88,grain:.72};
  const point=PenGesture(24,[337,686,.85,.75],[]);
  point.brush={...plume.brush,width:92};
  globalThis.plumeStudy={name:'Поле',strokes:[plume,point]};
  // The pressure profile of the arcing stroke in the earlier film study.
  const crest=PenGesture(24,[54,548,.001,2.22],[
    [88,561,127,570,150,575,.162,1.4],
    [195,581,256,581,281,580,.025,1.9],
    [327,580,354,576,383,570,.977,.31],
    [422,559,437,555,451,551,.33,.45],
    [466,548,480,545,510,541,.65,.35],
    [520,539,546,537,580,529,.168,1.37],
    [609,522,633,516,684,505,.86,.44],
    [672,504,705,500,726,494,.063,1.35],
    [733,490,739,489,760,487,.197,1.28],
    [797,479,815,477,847,474,.10,1.62],
    [881,470,920,470,946,472,.001,2.4]
  ]);
  crest.brush={...plume.brush};
  globalThis.magnetStudy={name:'Гребень',strokes:[crest]};
}
