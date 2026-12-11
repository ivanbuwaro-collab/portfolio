/* Wet margins on a common sheet. The pen stays vector throughout. A small
   concentration grid is only used to locate the additional vector contours. */
(() => {
  'use strict';
  const pitch=2.5, pad=12, N=400+2*pad, count=N*N;
  const ink=new Float32Array(count), tmp=new Float32Array(count);
  const near=new Float32Array(count), wide=new Float32Array(count);
  const tooth=new Float32Array(count), grain=new Float32Array(count);
  const ready=new Uint8Array(count);
  const clip=x=>x<=0?0:x>=1?1:x;
  const strength={fold:1,ink:1,flat:.89,blow:.87,dry:.34,viscous:.78,monotype:.57,scrape:.43,washi:.46};
  function noise(i,j,k){
    let h=Math.imul(i,0x9e3779b1)^Math.imul(j,0x85ebca77)^Math.imul(k,0x27d4eb2d);
    h=Math.imul(h^(h>>>16),0x7feb352d);
    h=Math.imul(h^(h>>>15),0x846ca68b);
    return ((h^(h>>>16))>>>0)/4294967296-.5;
  }
  function field(x,y,k){
    const a=Math.floor(x),b=Math.floor(y);
    let u=x-a,v=y-b;
    u*=u*(3-2*u);v*=v*(3-2*v);
    return (noise(a,b,k)*(1-u)+noise(a+1,b,k)*u)*(1-v)
        +(noise(a,b+1,k)*(1-u)+noise(a+1,b+1,k)*u)*v;
  }
  function structure(i){
    if(ready[i])return;
    const x=(i%N-pad)*pitch,y=((i/N|0)-pad)*pitch;
    const a=field(x/65,y/58,17), b=field(x/27,y/26,27), c=field(x/11,y/13,41);
    const u=x*.88+y*.47,v=y*.88-x*.47+a*31+b*11+c*4;
    // Local fibre bundles favour some routes. Geometry stays fixed under ink.
    tooth[i]=a*.78+b*.55+c*.32;
    grain[i]=field(u/14,v/3.3,59)*.72+field((v+.5*u)/8,(u-v*.48)/2.7,61)*.42+noise(i%N,i/N|0,33)*.28;
    ready[i]=1;
  }
  // Separable conservative moving averages approximate diffusion at two
  // length scales. Zero padding lies outside the visible artboard.
  function blur(src,dst,r){
    const inv=1/(2*r+1);
    for(let j=0;j<count;j+=N){
      let sum=0;
      for(let i=j;i<j+r;i++)sum+=src[i];
      for(let i=j;i<j+N;i++){
        if(i<j+N-r)sum+=src[i+r];
        if(i>j+r)sum-=src[i-r-1];
        tmp[i]=sum*inv;
      }
    }
    for(let j=0;j<N;j++){
      let sum=0;
      for(let i=j;i<N*r;i+=N)sum+=tmp[i];
      for(let i=j;i<count;i+=N){
        if(i<count-r*N)sum+=tmp[i+r*N];
        if(i>=(r+1)*N)sum-=tmp[i-(r+1)*N];
        dst[i]=sum*inv;
      }
    }
  }
  let surface,local;
  function context(){
    const canvas=typeof document==='undefined' ? new OffscreenCanvas(N,N) : document.createElement('canvas');
    canvas.width=canvas.height=N;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    if(!ctx)throw new Error('Нет контекста Canvas');
    return ctx;
  }
  function deposit(ctx,run){
    ctx.save();
    ctx.translate(pad+.5,pad+.5);ctx.scale(1/pitch,1/pitch);
    for(const layer of run.paths){
      if(layer.knockout||!layer.d||layer.fill==='url(#flat-tooth)')continue;
      // Pale ink edges are already diluted. The outer wash cannot feed itself.
      const a=layer.opacity??1;
      if(a<.12)continue;
      InkScraper.stamp(ctx,layer);
    }
    ctx.restore();
  }
  function raster(runs, deposited){
    surface??=context();
    surface.clearRect(0,0,N,N);
    for(const run of runs){
      const k=(strength[run.mode]??1)*(.68+.32*Math.sqrt(run.strength??1));
      if(k===1){deposit(surface,run);continue;}
      local??=context();local.clearRect(0,0,N,N);
      deposit(local,run);
      surface.globalAlpha=k;
      surface.drawImage(local.canvas,0,0);surface.globalAlpha=1;
    }
    const data=surface.getImageData(0,0,N,N).data;
    const timed=runs.flatMap(run=>['fold','ink','washi','dry'].includes(run.mode)?run.strokes||[]:[]);
    const wet=timed.length ? InkWater.from(timed) : null;
    for(let i=0;i<count;i++){
      const mark=data[4*i+3];
      if(deposited)deposited[i]=mark/255;
      if(!mark){ink[i]=0;continue;}
      const x=(i%N-pad)*pitch, y=((i/N|0)-pad)*pitch;
      // Fast hairlines carry less water. The areas between two passes stay wet.
      ink[i]=mark/255*(.80+(wet ? .66*wet(x,y) : 0));
    }
    // A stationary pen feeds water beyond its narrow point of contact.
    if(wet)for(const {x,y,radius} of wet.pools){
      const r=Math.min(22,radius*.25)/pitch, cx=pad+x/pitch,cy=pad+y/pitch;
      for(let j=Math.max(1,Math.floor(cy-r));j<=Math.min(N-2,cy+r);j++){
        for(let k=Math.max(1,Math.floor(cx-r));k<=Math.min(N-2,cx+r);k++){
          const drop=clip(1-((k-cx)**2+(j-cy)**2)/(r*r));
          ink[j*N+k]=Math.max(ink[j*N+k],drop);
        }
      }
    }
  }
  // The fraction moving during first contact and the fraction a later wash
  // can lift describe different properties. These are studio presets.
  const recipes={
    crisp:{mobile:.04,rewet:.46},
    halo:{mobile:.36,rewet:1.15}
  };
  const stockFlow={
    full:{steps:7,radius:2,reach:.27,texture:.30},
    half:{steps:18,radius:3,reach:.48,texture:.72},
    raw:{steps:31,radius:5,reach:.57,texture:1}
  };
  function fixedOpacity(recipe,paper){
    if(recipe==='crisp'&&paper==='full')return 1;
    const f=recipes[recipe].mobile;
    return 1-f*(paper==='raw'?.65:paper==='half'?.52:.35);
  }

  // This solver moves an actual portion of the deposited ink. Moving mass
  // takes one of four neighbouring routes or stays put. Each step fixes some
  // of it on the fibres. Water pools influence the direction without creating
  // pigment. The pen's original vectors carry the remaining, fixed portion.
  function transported(runs,paper,recipe){
    const settings=stockFlow[paper];
    const deposit=new Float32Array(count);
    raster(runs,deposit);
    blur(ink,near,settings.radius);
    blur(near,wide,settings.radius+1);
    let left=N,top=N,right=-1,bottom=-1;
    for(let i=0;i<count;i++){
      if(!deposit[i])continue;
      const x=i%N,y=i/N|0;
      left=Math.min(left,x);right=Math.max(right,x);
      top=Math.min(top,y);bottom=Math.max(bottom,y);
    }
    if(right<left)return [];
    // A one-cell reflecting boundary lies outside every possible path, except
    // inside the existing padded region beyond the edge of the artboard.
    const extra=settings.steps+2;
    left=Math.max(1,left-extra);right=Math.min(N-2,right+extra);
    top=Math.max(1,top-extra);bottom=Math.min(N-2,bottom+extra);
    const width=right-left+1,height=bottom-top+1,length=width*height;
    let moving=new Float32Array(length),next=new Float32Array(length);
    const fixed=new Float32Array(length),rates=new Float32Array(length*6);
    // Coefficients sample the four adjacent fibres. Initialise their halo too,
    // so the result is independent of every previously rendered location.
    for(let y=top-1;y<=bottom+1;y++)for(let x=left-1;x<=right+1;x++){
      structure(y*N+x);
    }
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
      const i=x+y*width,j=left+x+(top+y)*N,k=i*6;
      moving[i]=deposit[j];
      const ax=near[j-1]-near[j+1]+.65*(wide[j-1]-wide[j+1]);
      const ay=near[j-N]-near[j+N]+.65*(wide[j-N]-wide[j+N]);
      const rough=settings.texture;
      const permeability=clip(.53+1.15*tooth[j]+.69*grain[j]);
      // An isolated rail lays a shallower film than the belly of a downstroke.
      // Flow slows toward dry paper, leaving a continuous gradient to the tip.
      const wetFilm=clip(.62*near[j]+.94*wide[j]);
      const advance=settings.reach*(.28+.72*wetFilm)*(.58+.84*permeability)/
        (Math.abs(ax)+Math.abs(ay)+.031);
      const dx=ax*advance+.13*rough*(grain[j+1]-grain[j-1]);
      const dy=ay*advance+.13*rough*(grain[j+N]-grain[j-N]);
      const diffusion=.076+.088*permeability;
      const west=x ? diffusion+Math.max(0,-dx) : 0;
      const east=x+1<width ? diffusion+Math.max(0,dx) : 0;
      const north=y ? diffusion+Math.max(0,-dy) : 0;
      const south=y+1<height ? diffusion+Math.max(0,dy) : 0;
      const total=west+east+north+south;
      const catchRate=.020+.082*(1-permeability)**2+.021*(1-wetFilm);
      const scale=(1-catchRate)*Math.min(1,.95/total);
      rates[k]=west*scale;rates[k+1]=east*scale;
      rates[k+2]=north*scale;rates[k+3]=south*scale;
      rates[k+4]=catchRate;rates[k+5]=1-catchRate-total*scale;
    }
    for(let t=0;t<settings.steps;t++){
      next.fill(0);
      for(let i=0,k=0;i<length;i++,k+=6){
        const m=moving[i];
        if(!m)continue;
        fixed[i]+=m*rates[k+4];
        next[i]+=m*rates[k+5];
        if(rates[k])next[i-1]+=m*rates[k];
        if(rates[k+1])next[i+1]+=m*rates[k+1];
        if(rates[k+2])next[i-width]+=m*rates[k+2];
        if(rates[k+3])next[i+width]+=m*rates[k+3];
      }
      const swap=next;next=moving;moving=swap;
    }
    const mobile=recipes[recipe].mobile;
    const water=new Uint8Array(count),active=[];
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
      const i=x+y*width,j=left+x+(top+y)*N;
      // Convert deposited mass to optical density before tracing contours.
      const value=Math.round(255*(1-Math.exp(-2.75*mobile*(fixed[i]+moving[i]))));
      if(value>=5){water[j]=value;active.push(j)}
    }
    const project=(x,y)=>{
      const u=Math.round(x*3),v=Math.round(y*3);
      return [x+noise(u,v,54)*settings.texture,y+noise(u,v,145)*settings.texture];
    };
    const grid={width:N,ox:-pad,oy:-pad,step:pitch,project,water,active};
    const levels=[5,14,28,47,70,95,124,151,179,207,232,248];
    const paths=WashiInk.contours(grid,levels);
    const result=[];
    let applied=0;
    for(let i=0;i<paths.length;i++){
      if(!paths[i])continue;
      const opacity=(levels[i]+(levels[i+1]??255))/510;
      const delta=(opacity-applied)/(1-applied);
      result.push({d:paths[i],opacity:Math.round(1000*delta)/1000,fill:'#191a20','fill-rule':'evenodd'});
      applied=opacity;
    }
    if(recipe==='halo' && paper!=='full'){
      const amount=paper==='raw'?.82:.48;
      for(const path of WashiInk.veins(grid,amount)){
        result.push({...path,opacity:Math.round(path.opacity*amount*480)/1000});
      }
    }
    return result;
  }

  function solve(runs,paper) {
    if(!runs.length)return [];
    const recipe=runs[0].recipe;
    if(paper==='full'&&recipe!=='halo')return [];
    if(Object.hasOwn(recipes,recipe))return transported(runs,paper,recipe);
    raster(runs);
    const raw=paper==='raw';
    blur(ink,near,raw?3:2);
    blur(near,near,raw?3:2);
    blur(near,wide,raw?8:4);
    blur(wide,wide,raw?8:4);
    const water=new Uint8Array(count), active=[];
    const front=new Uint8Array(count), edge=[];
    for(let y=2;y<N-2;y++){
      for(let i=N*y+2,last=N*(y+1)-2;i<last;i++){
        const d=wide[i], n=near[i];
        if(d<.001&&n<.002)continue;
        structure(i);
        const e=tooth[i], g=grain[i];
        // The wetting threshold and the amount trapped at the front vary
        // independently. Less pigment moves off a hairline than off a pool.
        const spread=clip(.45+e*1.7+g*.33);
        const h=d*(.58+1.26*spread+.49*g)-(.26-.178*spread);
        const core=clip(n*(1+.75*e+.69*g));
        const toe=clip(h*18);
        const fog=clip(core*1.84+Math.max(0,h)*.73+toe*(.095+.09*spread+.21*g)+.23*d);
        const soft=clip(1.38*core+d*(.14+1.65*spread+.88*g));
        // A narrow, wick-rich fringe binds the dark heart and the wash. Local
        // variation is stronger around pools, where the fibres can be seen.
        const wick=clip(n*3.4)*clip(.8+e+.68*g);
        const close=clip(n*2.9);
        const density=clip((raw?fog:soft)*.89+.36*wick+.13*close);
        if(density>.012) {water[i]=Math.round(255*density);active.push(i);}
        if(!raw||h<-.038||h>.076||n>.43)continue;
        const wetBand=clip((h+.038)*8.7);
        const brake=clip(1.12-2.2*n)*clip(1.05-1.1*ink[i])*clip(d*9);
        const trapped=4*wetBand*(1-wetBand)*brake*clip(.64+.63*e+.52*g+.95*field((i%N)/11,(i/N|0)/9,91));
        if(trapped>.13){front[i]=Math.round(255*trapped);edge.push(i);}
      }
    }
    const project=(x,y)=>{
      const u=Math.round(x*3),v=Math.round(y*3);
      const tooth=raw?2.18:1.55;
      return [x+noise(u,v,54)*tooth,y+noise(u,v,145)*tooth];
    };
    const grid={width:N,ox:-pad,oy:-pad,step:pitch,project,water,active};
    const levels=[8,24,44,71,94,122,153,184,213,236];
    const opacities=raw?[.049,.074,.09,.111,.137,.167,.20,.252,.32,.38]:[.038,.048,.073,.091,.112,.147,.17,.212,.26,.32];
    const result=[];
    const path=(d,opacity,fill)=>{if(d)result.push({d,opacity,fill,'fill-rule':'evenodd'});};
    WashiInk.contours(grid,levels).forEach((d,j)=>path(d,opacities[j],j<2?'#373636':j<4?'#23252b':'#12131a'));
    if(edge.length){
      const contours=WashiInk.contours({...grid,water:front,active:edge},raw?[48,136]:[92]);
      contours.forEach((d,i)=>path(d,i?.48:.30,'#212126'));
    }
    result.push(...WashiInk.veins(grid,raw?.86:.53));
    return result;
  }
  globalThis.PaperSizing={solve,recipes,fixedOpacity};
})();
