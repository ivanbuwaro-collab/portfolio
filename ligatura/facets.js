/* A sawn agate. Nearby centres precipitate common mineral bands, with
   denser, partly fused shells where the gesture slows or collects ink. */
(() => {
  'use strict';
  const {sin,cos,PI,sqrt,min,max,round,abs} = Math;
  const xy = (x,y) => round(x*10)/10+' '+round(y*10)/10;
  const mirror = 'translate(1000 0) scale(-1 1)';
  const clamp = t => min(1,max(0,t));
  const mix = (a,b,t) => a+(b-a)*t;
  const smooth = x => {const u=clamp(x); return u*u*(3-2*u);};
  const seedAt = p => (round(p.x*9)*131071 + round(p.y*11)*48571)>>>0;
  function noise(n) {
    n = Math.imul(n^(n>>>16),0x7feb352d);
    n = Math.imul(n^(n>>>15),0x846ca68b);
    return ((n^(n>>>16))>>>0)/4294967296;
  }
  // Sample the mineral directly in paper space. At tight bends or crossed
  // strokes a single field makes the veins meet instead of folding a strip
  // back on itself. Only cells in range of a seed need evaluating.
  function mineral(stroke,read,progress) {
    const pts=Nib.sampleStroke(stroke.points);
    if(!pts.length)return;
    const w=stroke.width, end=pts.at(-1), seed=seedAt(pts[0]);
    const phase=noise(seed)*2*PI;
    const L=end.s, pitch=max(w*.84,L/64);
    const size=w*(.12+.88*(1-(1-clamp(progress))**2));
    const nuclei=[];
    const inspect=stroke.mirror ? (x,y)=>max(read(x,y),read(1000-x,y)) : read;
    let tapAxis=phase;
    // A tap over a hairline should prolong the line along its own tangent.
    if(!L && !stroke.reservoir) {
      let a=0,b=0;
      for(let i=0;i<32;i++) {
        const t=PI*i/16;
        const pigment=inspect(end.x+.056*w*cos(t),end.y+.056*w*sin(t));
        a+=pigment*cos(2*t); b+=pigment*sin(2*t);
      }
      if(Math.hypot(a,b)>.3)tapAxis=.5*Math.atan2(b,a);
    }
    let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
    function grow(x,y,angle,r,s,bias) {
      const extent=1.23*max(r,s);
      nuclei.push({x,y,c:cos(angle),d:sin(angle),r,s,bias,extent});
      x0=min(x0,x-extent);x1=max(x1,x+extent);
      y0=min(y0,y-extent);y1=max(y1,y+extent);
    }
    // Fixed pitch along the gesture keeps earlier nuclei in place.
    for(let i=0;i*pitch<=L+pitch*.46;i++) {
      const j=min(pts.length-1,round(i*pitch*(pts.length-1)/(L||1)));
      const a=pts[max(0,j-8)], b=pts[min(pts.length-1,j+8)], p=pts[j];
      const k=seed+5739*i;
      const direction=L ? Math.atan2(b.y-a.y,b.x-a.x) : tapAxis;
      const c=cos(direction),s=sin(direction);
      const speed=(b.s-a.s)/max(1,b.t-a.t);
      const force=p.p??(L ? .18+.77/(1+speed) : .69);
      let density=.67;
      if(!stroke.reservoir) {
        let pigment=0;
        for(let t=-3;t<=3;t++)pigment+=inspect(p.x-t*s*w*.082,p.y+t*c*w*.082);
        density=clamp(pigment/7);
      }
      const spread=.51+force*.47+density*.23;
      const r=size*(.60+.16*noise(k+4))*(1-.10*smooth(L/w));
      const thickness=size*(.37+.135*noise(k+22))*spread;
      const angle=direction+.49*(noise(k+7)-.5);
      const bias=i ? .01+.28*noise(k+44)**2+.81*(1-smooth((L-i*pitch+pitch*.46)/pitch)) : 0;
      grow(p.x,p.y,angle,r,thickness,bias);
      if(noise(k+18)>.36 || !i) {
        const dx=(.38+.47*noise(k+559))*r*(noise(k+155)<.5?1:-1);
        const dy=(noise(k+435)-.5)*thickness;
        grow(p.x+dx*c-dy*s,p.y+dx*s+dy*c,angle+.89,r*.47,thickness*.71,bias+.1+.28*noise(k-5));
      }
    }
    const h=max(w*.027,1.65,sqrt((x1-x0)*(y1-y0)/108000));
    x0=Math.floor(x0/h)*h-2*h; y0=Math.floor(y0/h)*h-2*h;
    const cols=Math.ceil((x1-x0)/h)+3, rows=Math.ceil((y1-y0)/h)+3;
    const values=new Float32Array(cols*rows).fill(2);
    for(const {x,y,c,d,r,s,bias,extent} of nuclei) {
      const lo=Math.ceil((x-extent-x0)/h),hi=Math.floor((x+extent-x0)/h);
      const top=Math.ceil((y-extent-y0)/h),bottom=Math.floor((y+extent-y0)/h);
      for(let j=top;j<=bottom;j++) for(let i=lo;i<=hi;i++) {
        const xx=x0+i*h-x,yy=y0+j*h-y;
        const u=(xx*c+yy*d)/r,v=(-xx*d+yy*c)/s;
        const radius=sqrt(u*u+v*v);
        // Cut facets into the radial field; retain softer curves between them.
        const plane=max(abs(u),abs(.22*u+.96*v),abs(.81*u+.58*v),abs(.67*u-.75*v));
        const value=radius*.32+plane*.68+bias;
        const id=j*cols+i, prev=values[id], bridge=max(0,.20-abs(prev-value));
        values[id]=min(prev,value)-bridge*bridge/.8;
      }
    }
    for(let j=0;j<rows;j++) for(let i=0;i<cols;i++) {
      const index=j*cols+i;
      if(values[index]>1.22)continue;
      const u=(x0+i*h)/w,v=(y0+j*h)/w;
      const warp=.079*sin(8*u+4*v+phase)+.048*cos(9*v-13*u)+
        .041*sin(21*v+13*u-phase)+.017*cos(24*u-35*v)+
        .010*sin(56*u+47*v)+.017*(noise(seed+round(u*70)*831+round(v*70))-.5);
      values[index]+=warp*(.55+.45*values[index]);
    }

    // Follow a level set with the dark side to the left. Each closed loop
    // crosses at least one right-facing edge, including islands and holes.
    const seen=new Uint8Array(values.length);
    // Skip collinear subpixel vertices shared by consecutive bands.
    const limit=max(.34,.09*h);
    function contour(t) {
      let path='';
      seen.fill(0);
      for(let start=0;start<values.length;start++) {
        if(values[start]>t || values[start+1]<=t || seen[start])continue;
        let p=start,step=1;
        let d='',count=0,ax,ay,bx,by;
        do {
          if(step===1)seen[p]=1;
          const f=(t-values[p])/(values[p+step]-values[p]);
          const x=x0+(p%cols+(abs(step)===1?step*f:0))*h;
          const y=y0+(Math.floor(p/cols)+(abs(step)===1?0:step*f/cols))*h;
          if(!count) {
            d='M'+xy(x,y);
            ax=x; ay=y;
          } else if(abs((bx-ax)*(y-ay)-(by-ay)*(x-ax))>limit*(abs(x-ax)+abs(y-ay))) {
            d+='L'+xy(bx,by);
            ax=bx; ay=by;
          }
          bx=x;by=y;
          const turn=abs(step)===1?step*cols:-step/cols;
          if(values[p+turn]>t)step=turn;
          else if(values[p+step+turn]<=t) {p+=step+turn;step=-turn;}
          else p+=turn;
          count++;
        } while((p!==start || step!==1) && count<values.length*2);
        if(count>3)path+=d+'L'+xy(bx,by)+'Z';
      }
      return path;
    }
    return {w,seed,nuclei,contour};
  }

  function rings(stroke,edge,amount,read,progress) {
    const field=mineral(stroke,read,progress);
    if(!field)return [];
    const {w,seed,nuclei,contour}=field;
    const paths=[];
    const contrast=.18+.82*amount;
    const ink='#141417';
    function pigment(d,alpha,weight=0,colour=ink) {
      if(!d || alpha<=0)return;
      const opacity=round(1000*clamp(alpha*contrast))/1000;
      if(weight)paths.push({d,fill:'none',stroke:colour,opacity,'stroke-width':round(weight*100)/100,
        'stroke-linejoin':'round','stroke-linecap':'round'});
      else paths.push({d,fill:colour,opacity,'fill-rule':'evenodd'});
    }
    const shell=contour(1);
    if(!stroke.reservoir)paths.push({d:shell,opacity:round(1000*clamp(1.06*contrast))/1000,knockout:true,'fill-rule':'evenodd'});
    // Keep neighbouring bands legible when the brush is very small.
    const resolution=.54+.46*smooth((w-36)/80);
    const count=max(5,round((18-1.85*edge)*resolution));
    let outer=shell;
    for(let i=0;i<count;i++) {
      const f=(i+1+(i===count-1 ? 0 : .56*(noise(seed+389*i)-.5)))/count;
      const level=1-.83*(.32*f+.68*f**1.29);
      const inner=contour(level);
      const weight=[1,.61,.27,.89,.99,.2,.073,.73,.96,.33,.68,.13][i%12];
      pigment(outer+inner,weight,0,i%4===1?'#312923':ink);
      pigment(outer,.91,max(.54,w*(.005+.014*noise(seed+i*547)**2)),i%3===2?'#ccc5b3':ink);
      if(i%2===1 && w>72) {
        pigment(contour(level+.33/count),.77,max(.45,w*.006),weight>.8?'#b9b8b2':ink);
      }
      outer=inner;
    }
    pigment(outer,.96);

    // Broken light on the facets of the inner cavities. All cuts use the
    // same north-west light, while the stone follows the hand.
    let shadows='',quartz='',mica='',grit='',fissures='';
    for(let i=0;i<nuclei.length;i++) {
      const {x,y,r,s,c,d,bias}=nuclei[i];
      if(bias>=.98)continue;
      const key=seed+917*i;
      const point=(u,v)=>xy(x+u*c*r-v*d*s,y+u*d*r+v*c*s);
      const core=max(0,.275-bias);
      const faces=round(23*resolution);
      for(let j=0;j<faces;j++) {
        const k=key+47*j;
        const a=(j+noise(k)*.74)*2*PI/faces;
        const cx=cos(a),sy=sin(a);
        const px=(t,w)=>point(t*cx-w*sy,t*sy+w*cx);
        const l=core*(.76+.46*noise(k+2)), tip=l*(.08+.67*noise(k+6));
        const z=l*(.045+.11*noise(k+7)),edge=tip+(l-tip)*.34;
        if(core>.03) {
          const a=px(tip,0),b=px(l,-z),e=px(edge,z),f=px(l,z);
          shadows+='M'+a+'L'+b+'L'+f+'L'+e+'Z';
          const face='M'+a+'L'+px(l,.14*z)+'L'+f+'L'+e+'Z';
          if(cx*(c+d)+sy*(c-d)<-.22 || noise(k+16)>.87)mica+=face;
          else quartz+=face;
        }
        if(j%7===1 && bias<.23) {
          let t=.21,vein='M'+px(t,0);
          for(let h=0;h<5;h++) {
            t+=.033+.096*noise(k+h+41);
            vein+='L'+px(t,.085*(noise(k+h+28)-.5));
          }
          fissures+=vein;
        }
        const radius=(.73+.32*noise(k+12))*(1-bias);
        const z1=.006+.032*noise(k+15)**3;
        grit+='M'+px(radius,-z1)+'L'+px(radius+z1*2,0)+'L'+px(radius,z1)+'L'+px(radius-z1,0)+'Z';
      }
    }
    pigment(shadows,.72);
    pigment(quartz,.45,0,'#838382');
    pigment(mica,.79,0,'#e1dfd6');
    pigment(fissures,.42,max(.46,.004*w),'#ebe9d9');
    pigment(grit,.74);
    return paths;
  }
  function layers(stroke,mode,edge,amount,read=()=>0,progress=1) {
    const start=stroke.points[0],w=stroke.width;
    if(!start || !(w>0) || !Number.isFinite(w) || progress<=0)return [];
    if(mode==='water')return InkWaterDrop.layers(stroke,edge,amount,read,progress);
    const reflect=stroke.mirror && stroke.points.some(p=>abs(p.x-500)>.01);
    if(mode==='agate') {
      const paths=rings(stroke,edge,amount,read,progress);
      return reflect ? paths.concat(paths.map(p=>({...p,transform:mirror}))) : paths;
    }
    let base=[];
    if(stroke.reservoir) {
      const r=max(6,w*.096);
      base=InkBlow.dropLayers(start.x,start.y,r,'natural');
      read=(x,y)=>Number(Math.min((x-start.x)**2,stroke.mirror?(1000-x-start.x)**2:Infinity)+(y-start.y)**2<=r*r);
      if(reflect)base=base.concat(base.map(p=>({...p,transform:mirror})));
    }
    return base.concat(InkFrost.layers(stroke,edge,amount,read,progress));
  }
  // The test paper carries the same broad, feathered wash three times.
  // Its edges follow the recorded hand and can be exposed during replay.
  function strip(stroke,open) {
    const pts=Nib.sampleStroke(stroke.points);
    if(pts.length<2) return [];
    const a=[],b=[],speck=[],tooth=[];
    for(let i=0;i<pts.length;i++){
      const p=pts[i], f=clamp(p.s/898), x=p.x,y=p.y;
      const r=(1-Math.exp(-18*f))*Math.sin(PI*f)**1.12*(1.44-.81*f)*86;
      const tip=open ? Math.sqrt(smooth((pts.at(-1).s-p.s)/114)) : 1;
      const d=(r*(1+.017*sin(f*31))+.88*noise(i*521))*tip;
      const u=y-d, v=y+d*.92;
      a.push(xy(x,u));
      b.push(xy(x,v));
      for(let j=0;j<5;j++){
        const k=i*1351+77*j;
        const h=j===0?u:j===1?v:mix(u,v,noise(k+431));
        const w=.44+noise(k+878)**2*1.98;
        const m='M'+xy(x+noise(k)*3,h)+'l'+xy(-w,.48*w);
        (j<2?tooth:speck).push(m);
      }
    }
    return [{d:'M'+a.join('L')+'L'+b.reverse().join('L')+'Z',fill:'#1b1918',opacity:.954},
      {d:tooth.join(''),fill:'none',stroke:'#151214','stroke-width':1.7,opacity:.54},
      {d:speck.join(''),fill:'none',stroke:'#8a8173','stroke-width':.96,opacity:.34}];
  }
  globalThis.InkFacets={layers,strip};
})();
