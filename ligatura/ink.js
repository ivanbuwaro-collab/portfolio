/* Ink left by the two lips of a pen. All marks are finished vector shapes. */
(() => {
  'use strict';
  const empty = () => ({body:'', veil:'', flecks:''});
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const mix = (a,b,t) => a + (b-a)*t;
  function smooth(a,b,x) {
    const t = clamp((x-a)/(b-a),0,1);
    return t*t*(3-2*t);
  }
  function hash(x,y,k) {
    let n = Math.imul(x,0x1f1f1f1f) ^ Math.imul(y,0x85ebca77) ^ Math.imul(k,0x27d4eb2d);
    n = Math.imul(n ^ n>>>16,0x7feb352d);
    n = Math.imul(n ^ n>>>15,0x846ca68b);
    return ((n ^ n>>>16) >>> 0) / 4294967296;
  }
  function noise(x,y,scale,seed) {
    x /= scale; y /= scale;
    const i=Math.floor(x), j=Math.floor(y);
    let u=x-i,v=y-j; u=u*u*(3-2*u); v=v*v*(3-2*v);
    return mix(mix(hash(i,j,seed),hash(i+1,j,seed),u),
               mix(hash(i,j+1,seed),hash(i+1,j+1,seed),u),v);
  }
  const parseCache = new Map(), ringCache = new Map(), depositCache = new WeakMap();
  let cachedPoints=0;
  function readRings(d) {
    let rings=parseCache.get(d);
    if (rings) return rings;
    rings=[];
    for (const match of d.matchAll(/M([^Z]+)Z/g)) {
      const key=match[1], cached=ringCache.get(key);
      if(cached){
        ringCache.delete(key); ringCache.set(key,cached);
        rings.push(cached);
        continue;
      }
      const pairs=key.split('L').map(v=>v.split(',').map(Number));
      const points=[];
      for(let i=0;i<pairs.length;i++){
        const [ax,ay]=pairs[i],[bx,by]=pairs[(i+1)%pairs.length];
        const distance=Math.hypot(bx-ax,by-ay);
        if(distance<0.015) continue;
        const steps=Math.max(1,Math.ceil(distance/3.2));
        for(let j=0;j<steps;j++) points.push([mix(ax,bx,j/steps),mix(ay,by,j/steps)]);
      }
      if(points.length<3)continue;
      ringCache.set(key,points); cachedPoints+=points.length;
      while(cachedPoints>17000 && ringCache.size>1) {
        const oldest=ringCache.keys().next().value;
        cachedPoints-=ringCache.get(oldest).length;
        ringCache.delete(oldest);
      }
      rings.push(points);
    }
    if(parseCache.size>=3) parseCache.delete(parseCache.keys().next().value);
    parseCache.set(d,rings);
    return rings;
  }

  // Use world-space fields: sharing a wet junction cannot restart the texture
  // on the rest of the loops. Look along the contour in units of distance.
  function rail(ring,edge,amount) {
    const count=ring.length, active=smooth(0,.88,amount);
    return ring.map(([x,y],i)=>{
      const reach=7.6;
      let ax=x,ay=y,bx=x,by=y;
      let before=0,after=0;
      for(let k=1;k<=Math.min(count-1,15) && (before<reach || after<reach);k++){
        if(before<reach) {
          const [px,py]=ring[(i-k+count)%count], ds=Math.hypot(px-ax,py-ay);
          const f=ds ? Math.min(1,(reach-before)/ds) : 0;
          ax=mix(ax,px,f);ay=mix(ay,py,f);before+=ds;
        }
        if(after<reach) {
          const [px,py]=ring[(i+k)%count], ds=Math.hypot(px-bx,py-by);
          const f=ds ? Math.min(1,(reach-after)/ds) : 0;
          bx=mix(bx,px,f);by=mix(by,py,f);after+=ds;
        }
      }
      const dx1=x-ax,dy1=y-ay, dx2=bx-x,dy2=by-y;
      const length1=Math.hypot(dx1,dy1)||1, length2=Math.hypot(dx2,dy2)||1;
      const cross=(dx1*dy2-dy1*dx2)/(length1*length2);
      const dot=clamp((dx1*dx2+dy1*dy2)/(length1*length2),-1,1);
      const turn=Math.atan2(cross,dot);
      let tx=dx1/length1+dx2/length2,ty=dy1/length1+dy2/length2;
      if(Math.hypot(tx,ty)<.01) {tx=dx2/length2;ty=dy2/length2;}
      const length=Math.hypot(tx,ty)||1, nx=-ty/length,ny=tx/length;
      const lip=.5+.5*(nx*.83+ny*.56);
      const pooled=smooth(.18,1.36,-turn) * (1-smooth(1.80,2.95,-turn)*.86);
      const tip=smooth(1.65,3.0,Math.abs(turn));
      const wx=x+nx*11, wy=y+ny*11;
      const broad=noise(wx,wy,94,11), middle=noise(wx,wy,29,53);
      const fine=noise(x+nx*3,y+ny*3,8.5,31);
      const grain=noise(wx,wy,5.6,73);
      const supply=.32*broad+.28*middle+.34*lip+.06*fine;
      const dark=smooth(.31,.67,supply);
      const shoulder=smooth(.53,.83,supply);
      const streak=smooth(.57,.84,middle) * smooth(.43,.88,lip);
      // Paper fibres occasionally lift ink clear: quiet stretches between the
      // losses are considerably longer than the small breaks themselves.
      const drySpot=smooth(.57,.84,fine)*smooth(.43,.64,middle)*smooth(.23,.68,1-supply*.72);
      const thin = 1-tip*.87;
      const offset=amount*edge*((middle-.5)*.48+(grain-.5)*.34+pooled*.27)*(1-tip);
      const wetVeil=thin*(.43+.58*dark+.31*shoulder);
      const veilWidth=edge*.5*mix(1,wetVeil*(1-smooth(.70,.95,drySpot)),active);
      // A low-supply rail becomes a translucent grey track. The black
      // core thins continuously into individual dry gaps and opens again.
      const dry=.22+amount*.17;
      const coverage=smooth(dry,dry+.20,supply+pooled*.17);
      const wetWidth=edge*.5*thin*(.17+.77*dark+.97*shoulder+.37*streak+.82*pooled);
      const weathering=(.89+.22*grain)*(1-.98*smooth(.28,.78,drySpot));
      const core=Math.max(0, mix(edge*.5,wetWidth*coverage*weathering,active));
      const bx0=x+nx*offset,by0=y+ny*offset;
      // Throw the broadest deposit into the recess at a join, keeping its outer silhouette sharp.
      const eccentric=amount*edge*(shoulder*.10+pooled*.20)*(1-tip);
      return {
        x,y,nx,ny,
        va:[bx0+nx*veilWidth,by0+ny*veilWidth],
        vb:[bx0-nx*veilWidth,by0-ny*veilWidth],
        a:[bx0+nx*(core+eccentric),by0+ny*(core+eccentric)],
        b:[bx0-nx*(core-eccentric),by0-ny*(core-eccentric)],core,veilWidth
      };
    });
  }

  const number=v=>Math.round(v*10)/10;
  // Drop only points that lie within one eighth of an artboard unit of
  // their chord. Rounded, short coordinates keep the export usable as paths.
  function compact(points) {
    if(points.length<4) return points;
    const keep=new Uint8Array(points.length);keep[0]=keep[points.length-1]=1;
    const work=[[0,points.length-1]], tolerance2=.013;
    while(work.length){
      const [a,b]=work.pop(),[x,y]=points[a], dx=points[b][0]-x,dy=points[b][1]-y;
      const chord=dx*dx+dy*dy;
      let max=tolerance2,far=-1;
      for(let i=a+1;i<b;i++){
        const px=points[i][0]-x,py=points[i][1]-y;
        const t=chord ? clamp((px*dx+py*dy)/chord,0,1) : 0;
        const ex=px-dx*t,ey=py-dy*t,err=ex*ex+ey*ey;
        if(err>max){max=err;far=i;}
      }
      if(far>=0){keep[far]=1;work.push([a,far],[far,b]);}
    }
    return points.filter((_,i)=>keep[i]);
  }
  function loop(points) {
    if(points.length<3) return '';
    return 'M'+compact(points).map(([x,y])=>number(x)+' '+number(y)).join(' ')+'Z';
  }
  function strip(points,a,b) {
    // Identical winding for all deposited rails; overlapping hairlines stay black.
    return loop(points.map(p=>p[a]))+loop(points.map(p=>p[b]).reverse());
  }
  function ribbonPath(samples,edge,veil) {
    const cutoff=edge*.034, width=veil?'veilWidth':'core',a=veil?'va':'a',b=veil?'vb':'b';
    const firstGap=samples.findIndex(p=>p[width]<cutoff);
    if(firstGap<0) return strip(samples,a,b);
    const result=[];
    let left=[],right=[];
    for(let k=1;k<=samples.length;k++){
      const i=(firstGap+k)%samples.length,p=samples[i];
      if(p[width]>=cutoff){
        if(!left.length){
          const prev=samples[(i-1+samples.length)%samples.length];
          left.push([prev.x,prev.y]);right.push([prev.x,prev.y]);
        }
        left.push(p[a]);right.push(p[b]);
      }else if(left.length){
        left.push([p.x,p.y]);result.push(loop(left.concat(right.reverse())));
        left=[];right=[];
      }
    }
    return result.join('');
  }

  // Paper-fixed pinhead pools, accepted only beside an external lip.
  // Never seed marks by an SVG vertex index or they would jump on overlap.
  function collectFlecks(samples,cells,edge) {
    const cell=54, reach=6.5+edge*1.35;
    for(let i=0;i<samples.length;i++){
      const a=samples[i], b=samples[(i+1)%samples.length];
      const ix0=Math.floor((Math.min(a.x,b.x)-reach)/cell), ix1=Math.floor((Math.max(a.x,b.x)+reach)/cell);
      const iy0=Math.floor((Math.min(a.y,b.y)-reach)/cell), iy1=Math.floor((Math.max(a.y,b.y)+reach)/cell);
      for(let ix=ix0;ix<=ix1;ix++)for(let iy=iy0;iy<=iy1;iy++){
        const key=ix+':'+iy;
        let f=cells.get(key);
        if(f===undefined){
          f=hash(ix,iy,103)>.62 ? {
            x:(ix+.08+.84*hash(ix,iy,131))*cell,
            y:(iy+.08+.84*hash(ix,iy,193))*cell,
            size:.89+1.24*hash(ix,iy,23), distance:Infinity, exterior:false
          }:null;
          cells.set(key,f);
        }
        if(!f) continue;
        const dx=b.x-a.x,dy=b.y-a.y, len=dx*dx+dy*dy;
        const t=clamp(((f.x-a.x)*dx+(f.y-a.y)*dy)/(len||1),0,1);
        const vx=f.x-a.x-t*dx,vy=f.y-a.y-t*dy,d2=vx*vx+vy*vy;
        if(d2<f.distance) {
          f.distance=d2;
          f.exterior=(vx*a.nx+vy*a.ny)<0;
        }
      }
    }
  }
  function fleckPaths(cells,edge,amount) {
    const paths=[],reach=6.5+edge*1.35;
    for(const f of cells.values()){
      if(!f || !f.exterior || f.distance>reach*reach || f.distance<(2+edge*.7)**2)continue;
      const weight=smooth(.18,.84,amount);
      const r=f.size*Math.pow(edge/2.2,.72)*weight;
      if(r<.25)continue;
      const x=number(f.x), y=number(f.y), rx=number(r*1.12), ry=number(r*.9);
      paths.push('M'+number(x-rx)+' '+y+'a'+rx+' '+ry+' -25 1 0 '+number(2*rx)+' 0a'+rx+' '+ry+' -25 1 0 '+number(-2*rx)+' 0Z');
    }
    return paths.join('');
  }
  let lastD,lastEdge,lastAmount,lastResult;
  function render(d,edge,amount) {
    if(!d)return empty();
    edge=clamp(Number(edge)||2.2,.1,15);
    amount=clamp(Number(amount)||0,0,1);
    if(d===lastD && edge===lastEdge && amount===lastAmount)return lastResult;
    const body=[],veil=[],cells=new Map();
    for(const ring of readRings(d)){
      // New pen events usually change only one outer contour. Reuse the
      // complete deposit in every other counter, including its nearest flecks.
      let deposit=depositCache.get(ring);
      if(!deposit || deposit.edge!==edge || deposit.amount!==amount) {
        const samples=rail(ring,edge,amount), nearby=new Map();
        if(amount>.18)collectFlecks(samples,nearby,edge);
        const reach2=(6.5+edge*1.35)**2;
        deposit={edge,amount,veil:ribbonPath(samples,edge,true),body:ribbonPath(samples,edge,false),
          flecks:[...nearby].filter(([,f])=>f && f.distance<=reach2)};
        depositCache.set(ring,deposit);
      }
      veil.push(deposit.veil); body.push(deposit.body);
      for(const [key,f] of deposit.flecks){
        const previous=cells.get(key);
        if(!previous || f.distance<previous.distance)cells.set(key,f);
      }
    }
    lastD=d;lastEdge=edge;lastAmount=amount;
    lastResult={body:body.join(''),veil:veil.join(''),flecks:fleckPaths(cells,edge,amount)};
    return lastResult;
  }
  globalThis.InkGrain={render, readRings, rail};
})();
