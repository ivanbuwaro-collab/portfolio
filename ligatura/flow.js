/* A second pass over a real print. The grid determines transfer only.
   Pigment removal, deposits and the source remain vector shapes. */
(() => {
  'use strict';
  const {Math}=globalThis;
  const step=1000/288, pad=7, N=288+2*pad, K=N*N;
  const clip=t=>t<0?0:t>1?1:t;
  const smooth=t=>{t=clip(t);return t*t*(3-2*t)};
  const absorb={full:.21,half:.62,raw:1};
  const drying={full:15500,half:12800,raw:10500};
  const ns='http://www.w3.org/2000/svg';
  function strength(brush){
    if(brush.mode==='water')return 0;
    return Number.isFinite(brush.strength)?clip(brush.strength):1;
  }
  function tone(brush){
    // Deposited pigment is attenuated as one layer. A loaded brush and a
    // dilute mixture have independent controls, including on opaque nibs.
    return Math.round(1000*Math.pow(strength(brush),.86))/1000;
  }
  function waterPaths(stroke){
    const {points,width,mirror}=stroke;
    const line=points.length>1?'M'+points.map(p=>p.x+' '+p.y).join('L'):'M'+points[0].x+' '+points[0].y+'h.01';
    const p={d:line,'stroke-linecap':'round','stroke-linejoin':'round','stroke-width':width,stroke:'#4a5559',fill:'none'};
    return mirror?[p,{...p,transform:'translate(1000 0) scale(-1 1)'}]:[p];
  }
  let ctx;
  const footprints=new WeakMap(), extents=new WeakMap(), reactions=new WeakMap();
  // Only recent contacts need grids. History retains small vector results.
  const recent=[];
  function stamp(run){
    prepare();
    const key=run.strokes[0], stored=footprints.get(key);
    if(stored && stored.last===run.strokes.at(-1))return stored;
    if(!ctx){
      const canvas=document.createElement('canvas');
      canvas.width=canvas.height=N;
      ctx=canvas.getContext('2d',{willReadFrequently:true});
    }
    ctx.clearRect(0,0,N,N);ctx.save();
    ctx.translate(pad+.5,pad+.5);ctx.scale(1/step,1/step);
    const isWater=run.brush.mode==='water';
    for(const path of (isWater ? waterPaths(run.scaledStrokes[0]) : run.paths)){
      if(path.knockout&&run.brush.mode!=='monotype')continue;
      InkScraper.stamp(ctx,path);
    }
    ctx.restore();
    const pixels=ctx.getImageData(0,0,N,N).data;
    const m=new Float32Array(K);
    let left=N,top=N,right=0,bottom=0;
    for(let i=0;i<K;i++){
      if(!pixels[4*i+3])continue;
      const x=i%N,y=i/N|0;
      left=Math.min(left,x);right=Math.max(right,x);
      top=Math.min(top,y);bottom=Math.max(bottom,y);
      m[i]=pixels[4*i+3]/255;
    }
    if(isWater){
      // Capillary advance over the fixed fibre field. A broad wetting front
      // and a grain-scale threshold keep a dab from printing a circular hole.
      const wide=blur(blur(m,4),5),edge=blur(m,2);
      left=Math.max(2,left-9);top=Math.max(2,top-9);
      right=Math.min(N-3,right+9);bottom=Math.min(N-3,bottom+9);
      for(let y=top;y<=bottom;y++)for(let x=left,i=y*N+x;x<=right;x++,i++){
        const f=fibre[i],g=drift[i],h=wide[i];
        const track=.64*h+.22*edge[i]+.14*m[i];
        const w=track+Math.min(1,h*6)*(f*.67+g*.53);
        m[i]=clip(.11*m[i]+.99*smooth((w-.12)/.73));
      }
    }
    const near=blur(m,2),far=blur(near,3);
    const result={m,near,far,left,top,right,bottom,last:run.strokes.at(-1)};
    extents.set(key,{left,right,top,bottom});
    footprints.set(key,result);recent.push(key);
    while(recent.length>14)footprints.delete(recent.shift());
    return result;
  }
  const tmp=new Float32Array(K);
  function blur(src,r){
    const dst=new Float32Array(K),side=1/(2*r+1);
    for(let k=0;k<K;k+=N){
      let sum=0;
      for(let i=k;i<k+r;i++)sum+=src[i];
      for(let i=k;i<k+N;i++){
        if(i<k+N-r)sum+=src[i+r];if(i>k+r)sum-=src[i-r-1];
        tmp[i]=sum*side;
      }
    }
    for(let k=0;k<N;k++){
      let sum=0;
      for(let i=k;i<k+r*N;i+=N)sum+=tmp[i];
      for(let i=k;i<K;i+=N){
        if(i<K-r*N)sum+=tmp[i+r*N];if(i>k+r*N)sum-=tmp[i-(r+1)*N];
        dst[i]=sum*side;
      }
    }
    return dst;
  }
  function hash(i,j){
    let q=Math.imul(i,374761393)+Math.imul(j,668265263);
    q=Math.imul(q^q>>>13,1274126177);
    return ((q^q>>>16)>>>0)/4294967296-.5;
  }
  function field(x,y){
    const a=Math.floor(x),b=Math.floor(y),u=smooth(x-a),v=smooth(y-b);
    return (hash(a,b)*(1-u)+hash(a+1,b)*u)*(1-v)+(hash(a,b+1)*(1-u)+hash(a+1,b+1)*u)*v;
  }
  const fibre=new Float32Array(K),drift=new Float32Array(K);
  let ready=false;
  function prepare(){
    if(ready)return;
    ready=true;
    for(let i=0;i<K;i++){
      const x=i%N,y=i/N|0;
      fibre[i]=field(x/13,y/10)*.81+field(x/4,y/5)*.51+
        field((x+y)/7,(x*.62-y)/1.8)*.38+hash(x,y)*.18;
      drift[i]=field(x/7+45,y/9+120)*.86+field((x+y*.41)/2.9,(y-x*.3)/6)*.38;
    }
  }
  function relief(x,y){
    const k=Math.round(y/step+pad)*N+Math.round(x/step+pad),f=fibre[k]||0;
    return [x+f*2.5+hash(x*7,y*6)*1.85,y+f*1.8+hash(y*3,x*6)*2.4];
  }
  function layers(src,mask=false){
    const water=new Uint8Array(K),active=[];
    let peak=0;
    for(let row=1;row<N-1;row++)for(let i=row*N+1,end=i+N-2;i<end;i++){
      const c=Math.round(255*clip(src[i]));
      if(c>=8){water[i]=c;active.push(i);if(c>peak)peak=c}
    }
    if(!active.length)return [];
    const values=mask ? [8,24,43,63,83,103,121,138,154,169,183,197,211,225,239] : [8,25,54,92,136,180,218,245];
    const levels=values.filter(k=>k<=peak);
    const grid={width:N,ox:-pad,oy:-pad,water,active,step,project:relief};
    const paths=WashiInk.contours(grid,levels),result=[];
    let applied=0;
    for(let j=0;j<paths.length;j++){
      const d=paths[j];if(!d)continue;
      const a=Math.min(.968,(levels[j]+(values[j+1]||252))/510);
      const opacity=Math.round(1000*(a-applied)/(1-applied))/1000;
      applied=a;
      result.push({d,fill:mask?'black':j<2?'#35373a':'#101218','fill-rule':'evenodd',opacity});
    }
    return result;
  }
  // Chamfer distance to the nearer dry edge gives a direction for expulsion,
  // including bends, individual drops, and both halves of a mirrored stroke.
  function depth(mask){
    const d=new Float32Array(K);
    for(let i=N+1;i<K-N-1;i++)if(mask[i]>.31)d[i]=Math.min(d[i-1]+1,d[i-N]+1,d[i-N-1]+1.414,d[i-N+1]+1.414);
    for(let i=K-N-2;i>N;i--)if(d[i])d[i]=Math.min(d[i],d[i+1]+1,d[i+N]+1,d[i+N+1]+1.414,d[i+N-1]+1.414);
    return blur(d,1);
  }
  function settle(arr,x,y,mass){
    x=Math.min(N-2,Math.max(1,x));y=Math.min(N-2,Math.max(1,y));
    const u=x%1,v=y%1,j=(x|0)+(y|0)*N;
    arr[j]+=mass*(1-u)*(1-v);arr[j+1]+=mass*u*(1-v);
    arr[j+N]+=mass*(1-u)*v;arr[j+N+1]+=mass*u*v;
  }
  const empty={loss:[],rim:[],resist:[]};
  function react(printed,run,stock){
    const stroke=run.strokes[0], start=stroke.began;
    const bar=stroke.dryBefore??0;
    // New gestures are independent layers. Only older saved drawings can
    // contain wet overlaps, whose timing and masks are part of the picture.
    if(!printed.length||printed.at(-1).endIndex<bar||!Number.isFinite(start)||run.openLast||
       ['scrape','blow'].includes(run.brush.mode))return empty;
    let store=reactions.get(stroke);
    if(!store){store={};reactions.set(stroke,store)}
    if(store[stock])return store[stock];
    const duration=drying[stock],a=absorb[stock],c=strength(run.brush),water=c===0;
    const entering=PaperSizing.recipes[run.brush.recipe]?.rewet??1;
    const loss=[],out=new Float32Array(K),hold=new Float32Array(K);
    let b,front,any=false,veil=false;
    for(let j=printed.length-1;j>=0;j--){
      const source=printed[j],last=source.strokes.at(-1);
      if(source.endIndex<bar)break;
      const age=(start-last.ended)/duration;
      if(!Number.isFinite(age)||age>=1)break;
      const wasWater=source.brush.mode==='water';
      if(wasWater&&water)continue;
      b??=stamp(run);
      // Small bounds outlive the expensive grids. A burst of dots on the
      // opposite side of a sheet should not repopulate the whole cache.
      const box=extents.get(source.strokes[0]);
      if(box && (box.left>b.right+10 || box.right<b.left-10 ||
                 box.top>b.bottom+10 || box.bottom<b.top-10))continue;
      const p=stamp(source);
      const x0=Math.max(2,Math.max(b.left,p.left)-5),x1=Math.min(N-3,Math.min(b.right,p.right)+5);
      const y0=Math.max(2,Math.max(b.top,p.top)-5),y1=Math.min(N-3,Math.min(b.bottom,p.bottom)+5);
      if(x0>x1||y0>y1)continue;
      const t=clip(age),liquid=1-smooth(t/.48),damp=smooth(t/.36)*(1-smooth((t-.47)/.48));
      const mobile=(1-smooth(t))*(.42+.58*liquid);
      const old=strength(source.brush),dose=water?1:clip((old-c+.07)*1.16);
      const pickup=PaperSizing.recipes[source.brush.recipe]?.rewet??1;
      const flow=mobile*(.29+.71*a)*(.055+(water?.93:.69)*dose)*pickup;
      const previousTone=tone(source.brush);
      let cut;
      for(let y=y0;y<=y1;y++)for(let x=x0,i=y*N+x0;x<=x1;x++,i++){
        if(b.far[i]<.004||p.far[i]<.004)continue;
        const f=fibre[i];
        if(wasWater&&b.m[i]){
          // Prior clear water can mix with a new mark even before the pores fill.
          const soaked=Math.min(1,.36*p.m[i]+.98*p.far[i]);
          const amount=soaked*(.55*liquid+.43*damp)*(.45+.55*a)*(.83+.5*f+.47*drift[i])*entering;
          hold[i]=Math.max(hold[i],amount);veil=true;
          const h=p.near[i];
          out[i]+=(.11+.3*a)*4*h*(1-h)*b.near[i]*c*liquid*(1+f)*entering;
          // Entrained pigment migrates into the periphery of a clear underwash.
          if(liquid>.01){
            const slope=p.front??=depth(p.m);
            const dx=slope[i-1]-slope[i+1],dy=slope[i-N]-slope[i+N];
            const len=Math.hypot(dx,dy)||1,move=slope[i]*(.82+drift[i]*.51+f*.3);
            settle(out,x+dx/len*move,y+dy/len*move,amount*c*.78*liquid*b.m[i]);
          }
          any=true;continue;
        }
        if(wasWater)continue;
        if(!water&&damp>.02&&b.near[i]<.93&&p.near[i]<.8){
          // A pale vein needs facing wet edges. Across a transverse junction
          // the gradients are orthogonal, so the new stroke stays continuous.
          const u=p.far[i+1]-p.far[i-1],v=p.far[i+N]-p.far[i-N];
          const s=b.far[i+1]-b.far[i-1],q=b.far[i+N]-b.far[i-N];
          const dot=-(u*s+v*q)/Math.sqrt((u*u+v*v)*(s*s+q*q)+1e-8);
          const parallel=smooth((dot-.76)/.22);
          const band=parallel*clip(.8+f*.47)*smooth(p.far[i]*4)*smooth(1-p.m[i])*
            (1-smooth((b.near[i]-.45)/.45))*damp;
          if(band>.01){hold[i]=Math.max(hold[i],.45*a*band);veil=true}
        }
        if(flow<=.04||p.m[i]<.008)continue;
        const contact=water?clip(.41*b.m[i]+.34*b.near[i]+.33*b.far[i]):clip(.59*b.m[i]+.62*b.near[i]+.11*b.far[i]);
        if(contact<.015)continue;
        const move=Math.min(.89,flow*contact*((water?.65:.77)+.32*f+.37*drift[i]+.12*hash(y,x)));
        if(move<.033)continue;
        front??=depth(b.m);
        cut??=new Float32Array(K);
        cut[i]=move*clip(.77+p.m[i]*.6);
        const dx=front[i-1]-front[i+1],dy=front[i-N]-front[i+N],len=Math.hypot(dx,dy);
        const pull=(.80+.27*f+.14*a+.31*drift[i])*front[i]+a*(.8+f*3.1+drift[i]*2.9);
        const m=cut[i]*p.m[i]*previousTone;
        const ux=dx/(len||1),uy=dy/(len||1),across=f*pull*.24;
        const sx=ux*pull+across*uy,sy=uy*pull-across*ux;
        settle(out,x+sx,y+sy,m*.71);settle(out,x+.64*sx,y+.64*sy,m*.29);
        any=true;
      }
      if(cut){
        const diffuse=blur(cut,1);
        if(water)for(let k=0;k<K;k++)diffuse[k]=.61*diffuse[k]+.39*cut[k];
        const lift=layers(diffuse,true);
        if(lift.length)loss.push({index:j,paths:lift});
      }
    }
    if(!any&&!veil)return store[stock]=empty;
    let rim=[];
    if(any){
      const small=blur(out,1),broad=blur(small,2);
      for(let i=0;i<K;i++){
        const d=out[i]*.22+small[i]*.51+broad[i]*.27;
        out[i]=1-Math.exp(-d*(1.16+.4*fibre[i]));
      }
      rim=layers(out);
    }
    return store[stock]={loss,rim,resist:veil?layers(blur(hold,1),true):[]};
  }
  // SVG layer opacity is applied after all bristles have been painted. A mask
  // belongs only to the affected deposit, so dry marks below it are untouched.
  function group(...nodes){
    const g=document.createElementNS(ns,'g');g.append(...nodes);return g;
  }
  function masked(node,paths,id){
    if(!paths.length)return node;
    const mask=document.createElementNS(ns,'mask'),base=document.createElementNS(ns,'rect');
    mask.id=id;mask.setAttribute('maskUnits','userSpaceOnUse');
    for(const [k,v] of Object.entries({x:0,y:0,width:1000,height:1000})){
      mask.setAttribute(k,v);base.setAttribute(k,v);
    }
    base.setAttribute('fill','white');
    const holes=group();
    SigilFinish.paintLayers(holes,paths);
    mask.append(base,holes);
    const g=group(node);g.setAttribute('mask','url(#'+id+')');
    return group(mask,g);
  }
  function combine(runs,beds,stock){
    const masks=[],wash=[];
    for(const [i,r] of runs.entries()){
      const flow=r.flow||empty;
      for(const {index,paths} of flow.loss){
        (masks[index]??=[]).push(...paths);
      }
      if(flow.resist.length)(masks[i]??=[]).push(...flow.resist);
      if(flow.rim.length){
        const g=group();SigilFinish.paintLayers(g,flow.rim);
        wash[i]=g;
      }
    }
    let stack=[];
    for(const [i,r] of runs.entries()){
      const {brush,under}=r;
      const mode=brush.mode,alpha=tone(brush);
      if(under){under.replaceChildren(...stack);stack=[]}
      if(wash[i])stack.push(wash[i]);
      if(!alpha)continue;
      const isNib=mode==='fold'||mode==='ink';
      const bed=beds?.[i];
      // A cut's previous stack must not get the overprint's mask or tone.
      const pigment=under?r.pigment:r.group;
      if(Object.hasOwn(PaperSizing.recipes,brush.recipe)){
        const fixed=PaperSizing.fixedOpacity(brush.recipe,stock);
        if(under)r.group.removeAttribute('opacity');
        if(fixed<1)pigment.setAttribute('opacity',fixed);
        else pigment.removeAttribute('opacity');
      }else if(isNib && stock!=='full')r.group.setAttribute('opacity',stock==='raw'?.76:.91);
      else r.group.removeAttribute('opacity');
      let wrapper;
      if(under){
        wrapper=group();
        r.group.children[2].replaceWith(wrapper);
      }
      let node=bed?group(bed,pigment):pigment;
      if(alpha<1){node=group(node);node.setAttribute('opacity',alpha)}
      node=masked(node,masks[i]||[],'wet-'+i);
      if(under){wrapper.append(node);stack.push(r.group);}
      else stack.push(node);
    }
    return stack;
  }
  globalThis.InkFlow={react,combine,tone,strength,drying};
})();
