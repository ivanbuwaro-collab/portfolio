/* A dry split nib. Its bristles can part only as far as the actual strip of ink allows. */
(() => {
  'use strict';
  const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
  const mix=(a,b,t)=>a+(b-a)*t;
  function ramp(a,b,x) {
    const t=clamp((x-a)/(b-a),0,1);
    return t*t*(3-2*t);
  }
  function randomCorner(x,y,seed) {
    let n=Math.imul(x,0x45d9f3b)^Math.imul(y,0x344b2d)^Math.imul(seed,0x2c1b3c6d);
    n=Math.imul(n^(n>>>16),0x7feb352d); n=Math.imul(n^(n>>>15),0x846ca68b);
    return ((n^(n>>>16))>>>0)/4294967296;
  }
  function field(x,y,scale,seed) {
    x/=scale;y/=scale;
    const i=Math.floor(x),j=Math.floor(y),u=ramp(0,1,x-i),v=ramp(0,1,y-j);
    return mix(mix(randomCorner(i,j,seed),randomCorner(i+1,j,seed),u),
               mix(randomCorner(i,j+1,seed),randomCorner(i+1,j+1,seed),u),v);
  }

  // The inward normal at a welded outline can point into an adjacent stroke or
  // a narrow neck. Find the first real boundary: fibres never bridge a white counter.
  const cellSize=32;
  const cellKey=(x,y)=>(x+4096)*8192+y;
  function geometry(d) {
    const rings=[],grid=new Map();
    for(const [,source] of d.matchAll(/M([^Z]+)Z/g)){
      const ring=source.split('L').map(pair=>pair.split(',').map(Number));
      if(ring.length<3)continue;
      rings.push(ring);
      for(let i=0;i<ring.length;i++){
        const [x,y]=ring[i],[bx,by]=ring[(i+1)%ring.length];
        const segment={x,y,dx:bx-x,dy:by-y};
        const i0=Math.floor(Math.min(x,bx)/cellSize),i1=Math.floor(Math.max(x,bx)/cellSize);
        const j0=Math.floor(Math.min(y,by)/cellSize),j1=Math.floor(Math.max(y,by)/cellSize);
        for(let ix=i0;ix<=i1;ix++)for(let iy=j0;iy<=j1;iy++){
          const key=cellKey(ix,iy),bucket=grid.get(key);
          if(bucket)bucket.push(segment);else grid.set(key,[segment]);
        }
      }
    }
    return {rings,grid};
  }
  function breadth(grid,x,y,nx,ny) {
    const reach=45,px=x+nx*reach,py=y+ny*reach;
    const i0=Math.floor(Math.min(x,px)/cellSize),i1=Math.floor(Math.max(x,px)/cellSize);
    const j0=Math.floor(Math.min(y,py)/cellSize),j1=Math.floor(Math.max(y,py)/cellSize);
    let distance=reach;
    for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++) {
      const bucket=grid.get(cellKey(i,j)); if(!bucket)continue;
      for(const s of bucket){
        const cross=nx*s.dy-ny*s.dx;
        if(Math.abs(cross)<1e-8)continue;
        const ax=s.x-x,ay=s.y-y,u=(ax*ny-ay*nx)/cross;
        if(u<-.00001||u>1.00001)continue;
        const t=(ax*s.dy-ay*s.dx)/cross;
        if(t>.006 && t<distance)distance=t;
      }
    }
    return distance;
  }
  function grainProfile(ring,grid) {
    const points=[];
    for(let i=0;i<ring.length;i++){
      const [x,y]=ring[i],[bx,by]=ring[(i+1)%ring.length];
      const length=Math.hypot(bx-x,by-y); if(length<.015)continue;
      const count=Math.ceil(length/3.6);
      for(let j=0;j<count;j++)points.push([mix(x,bx,j/count),mix(y,by,j/count)]);
    }
    const n=points.length;
    const profile=points.map(([x,y],i)=>{
      let ax=x,ay=y,bx=x,by=y;
      let left=0,right=0;
      const reach=5.8;
      for(let k=1;k<Math.min(n,14) && (left<reach||right<reach);k++){
        if(left<reach){
          const [px,py]=points[(i-k+n)%n],l=Math.hypot(px-ax,py-ay);
          const f=l ? Math.min(1,(reach-left)/l) : 0;
          ax=mix(ax,px,f);ay=mix(ay,py,f);left+=l;
        }
        if(right<reach){
          const [px,py]=points[(i+k)%n],l=Math.hypot(px-bx,py-by);
          const f=l ? Math.min(1,(reach-right)/l) : 0;
          bx=mix(bx,px,f);by=mix(by,py,f);right+=l;
        }
      }
      const l1=Math.hypot(x-ax,y-ay)||1,l2=Math.hypot(bx-x,by-y)||1;
      const ux=(x-ax)/l1,uy=(y-ay)/l1,vx=(bx-x)/l2,vy=(by-y)/l2;
      const tangentLength=Math.hypot(ux+vx,uy+vy);
      const tx=tangentLength>.02?(ux+vx)/tangentLength:vx;
      const ty=tangentLength>.02?(uy+vy)/tangentLength:vy;
      const nx=-ty,ny=tx, facing=(1+nx*.65-ny*.76)*.5;
      const safeTurn=ramp(-.72,.56,ux*vx+uy*vy);
      const depth=breadth(grid,x,y,nx,ny);
      const wx=x+nx*19,wy=y+ny*19;
      const slope=field(wx,wy,118,22),pool=field(wx,wy,49,35);
      const grain=field(x,y,13,17),dust=field(x+nx*3,y+ny*3,5.5,89);
      // A long coherent tear can have one or two erratic smaller fibres in it.
      const crest=ramp(.31,.67,.40*slope+.37*pool+.23*facing);
      const tooth=ramp(.44,.77,pool*.58+grain*.42);
      return {x,y,nx,ny,depth,safeTurn,facing,slope,pool,grain,dust,crest,tooth};
    });
    // Before a fork a bundle draws together over some distance. Ray hits are
    // discontinuous at a welded junction; a bounded taper removes the sawtooth
    // that a direct, point-by-point offset would leave in those tight spaces.
    const lengths=profile.map((p,i)=>{
      const previous=profile[(i+n-1)%n];
      return Math.hypot(p.x-previous.x,p.y-previous.y);
    });
    for(const direction of [1,-1]){
      // Two laps propagate through the seam of a closed ring regardless of its start.
      for(let k=0;k<2*n;k++){
        const i=direction===1?k%n:n-1-k%n;
        const j=(i-direction+n)%n, p=profile[i],neighbor=profile[j];
        const distance=direction===1?lengths[i]:lengths[j];
        p.depth=Math.min(p.depth,neighbor.depth+.55*distance);
        p.safeTurn=Math.min(p.safeTurn,neighbor.safeTurn+distance/16);
      }
    }
    return profile;
  }

  const fmt=n=>Math.round(n*10)/10;
  // A small iterative simplification preserves the pointed ends of every fibre.
  function pointsPath(points) {
    if(points.length<3)return '';
    const n=points.length, keep=new Uint8Array(n), stack=[[0,n-1]];
    keep[0]=keep[n-1]=1;
    while(stack.length){
      const [a,b]=stack.pop(), [x,y]=points[a], dx=points[b][0]-x,dy=points[b][1]-y;
      const len=dx*dx+dy*dy;
      let far=-1,err=.021;
      for(let i=a+1;i<b;i++){
        const ux=points[i][0]-x,uy=points[i][1]-y;
        const t=len?clamp((ux*dx+uy*dy)/len,0,1):0;
        const ex=ux-t*dx,ey=uy-t*dy,d2=ex*ex+ey*ey;
        if(d2>err){far=i;err=d2;}
      }
      if(far>=0){keep[far]=1;stack.push([a,far],[far,b]);}
    }
    const out=[];
    for(let i=0;i<n;i++)if(keep[i])out.push(fmt(points[i][0])+' '+fmt(points[i][1]));
    return out.length<3?'':'M'+out.join(' ')+'Z';
  }

  function deposited(samples) {
    const gap=samples.findIndex(p=>p.r<.055);
    const edge=(p,side)=>[p.x+p.nx*(p.offset+side*p.r),p.y+p.ny*(p.offset+side*p.r)];
    if(gap<0)return pointsPath(samples.map(p=>edge(p,1)))+pointsPath(samples.map(p=>edge(p,-1)).reverse());
    let top=[],bottom=[];
    const out=[];
    for(let j=1;j<=samples.length;j++){
      const i=(j+gap)%samples.length,p=samples[i];
      if(p.r>=.055){
        if(!top.length){const prior=samples[(i-1+samples.length)%samples.length];top.push(edge(prior,0));}
        top.push(edge(p,1));bottom.push(edge(p,-1));
      }else if(top.length){
        top.push(edge(p,0));out.push(pointsPath(top.concat(bottom.reverse())));
        top=[];bottom=[];
      }
    }
    return out.join('');
  }
  function coat(profile,edge,amount) {
    if(profile.length<3)return ['','','',''];
    const core=[],cleft=[],filament=[],chalk=[];
    const splitAmount=Math.pow(amount,.64), wear=ramp(0,.82,amount);
    for(const p of profile){
      const {x,y,nx,ny,depth,safeTurn,crest,grain,dust,pool,slope,facing,tooth}=p;
      // The deep line travels through the material, not parallel around the outside.
      // Keep at least a fifth of the white strip open even on its broadest shoulder.
      const load=ramp(.7,12,depth), open=crest*safeTurn*splitAmount;
      const reach=Math.min(depth*.53,5+edge*5.2+5.4*load);
      const split=open*reach;
      const undercut=load*open;
      const gain=.62+.55*pool+.25*facing;
      const rough=amount*open*((grain-.5)*.49+(dust-.5)*.25);
      const shift=edge*rough;
      const outerWidth=edge*(.68+.46*load)*gain;
      const dryZone=ramp(.40,.67,.57*slope+.43*pool);
      const loss=dryZone*ramp(.50,.77,.71*grain+.29*dust)*safeTurn;
      const lift=ramp(.16,.76,loss)*wear;
      const outerR=outerWidth*(1-.42*undercut)*(1-.998*lift)*(.58+.42*safeTurn);
      const base=-Math.min(2.2,edge*.53)*open+shift;
      chalk.push({x,y,nx,ny,offset:base,r:outerWidth*.70*lift*(1-wear*ramp(.67,.97,loss))});
      core.push({x,y,nx,ny,offset:base,r:outerR});
      const width=edge*(.30+.37*pool+.23*grain);
      const inside=clamp(base+split,base,Math.max(base,depth*.54));
      const bloom=ramp(.14,.46,open);
      cleft.push({x,y,nx,ny,offset:inside,r:width*bloom*safeTurn*(.3+.7*load)*(1-.60*lift)});
      const fine=ramp(.25,.68,open) * ramp(.27,.64,.65*tooth+.35*facing)*ramp(3,14,depth);
      const run=.23+.37*grain+.18*pool;
      filament.push({x,y,nx,ny,offset:base+split*run,r:edge*(.23+.16*grain)*fine});
    }
    return [deposited(core),deposited(cleft),deposited(filament),deposited(chalk)];
  }
  let previousPath=null,previousProfiles,previousEdge,previousAmount,previousResult;
  function layers(d,edge,amount) {
    if(!d)return [];
    edge=clamp(Number(edge)||2.2,.15,18);
    amount=clamp(Number(amount)||0,0,1);
    if(d===previousPath && edge===previousEdge && amount===previousAmount)return previousResult;
    if(d!==previousPath){
      const {rings,grid}=geometry(d);
      previousProfiles=rings.map(r=>grainProfile(r,grid));
    }
    const main=[],split=[],fibres=[],chalk=[];
    for(const profile of previousProfiles){
      const [a,b,c,e]=coat(profile,edge,amount);main.push(a);split.push(b);fibres.push(c);chalk.push(e);
    }
    previousPath=d;previousEdge=edge;previousAmount=amount;
    previousResult=[
      {d:chalk.join(''),fill:'#827e78',opacity:.83},
      {d:fibres.join(''),fill:'#625d57',opacity:.88},
      {d:split.join(''),fill:'#48443f'},
      {d:main.join(''),fill:'#262523'}
    ];
    return previousResult;
  }
  globalThis.DryPen={layers};
})();
