/* Loaded flat brush. The bundle turns with the hand. Its outer hairs leave
   separate trails, while the middle carries an unbroken reservoir of ink. */
(() => {
  'use strict';
  const {min,max,round,sqrt,hypot,abs,floor,sin,cos} = Math;
  const clamp = t => min(1,max(0,t));
  const mix = (a,b,t) => a+(b-a)*t;
  function smooth(t) { t=clamp(t); return t*t*(3-2*t); }
  function hash(n) {
    n=Math.imul(n^(n>>>16),0x7feb352d);
    n=Math.imul(n^(n>>>15),0x846ca68b);
    return ((n^(n>>>16))>>>0)/4294967296;
  }
  function noise(seed,u) {
    const i=floor(u);
    return mix(hash(seed+i),hash(seed+i+1),smooth(u-i))-.5;
  }
  const coords=Array.from({length:19001},(_,i)=>String((i-4500)/10));
  function fmt(v) { const k=round(v*10); return coords[k+4500] ?? k/10; }
  const xy=(x,y)=>fmt(x)+' '+fmt(y);
  const closed=points=>'M'+points.join('L')+'Z';
  const reflect='translate(1000 0) scale(-1 1)';

  // A common paper tooth in sheet coordinates. It stays put across neighbouring
  // passes and through replay, and needs just one definition in the export.
  function tooth() {
    let dust='',grit='',cloud='';
    for(let i=0;i<1900;i++) {
      const j=i*1531, x=hash(j+1)*163, y=hash(j+2)*163, t=hash(j+3);
      const d='M'+xy(x,y)+'l'+xy(.24+t*t*1.6,hash(j+5)*1.4-.9);
      if(i<95) grit+=d;
      else if(i<310) cloud+='M'+xy(x,y)+'l'+xy(t*6,(hash(j+7)-.5)*3);
      else dust+=d;
    }
    return '<pattern id="flat-tooth" width="163" height="163" patternUnits="userSpaceOnUse">'+
      '<g fill="none" stroke="#c1b8aa" stroke-linecap="round">'+
      '<path d="'+cloud+'" stroke-width="3.3" opacity=".021"/>'+
      '<path d="'+dust+'" stroke-width=".84" opacity=".14"/>'+
      '<path d="'+grit+'" stroke-width="1.1" opacity=".33"/></g></pattern>';
  }

  function bundle(stroke,seed) {
    const pts=Nib.sampleStroke(stroke.points), end=pts.length-1;
    const w=stroke.width, step=end?pts[end].s/end:1;
    const look=min(end,max(2,round(min(w*.21,41)/step)));
    const frames=[];
    const angle=-.27+noise(seed+182,0)*.32;
    let dx=cos(angle),dy=sin(angle),load,pace;
    // Spread rotation over the width of the heel so a quick reversal doesn't
    // flip every bristle from one side of the stroke to the other.
    for(let i=0;i<=end;i++) {
      const p=pts[i], s=p.s;
      const a=pts[max(0,i-look)], b=pts[min(end,i+look)];
      const tx=b.x-a.x,ty=b.y-a.y,l=hypot(tx,ty);
      if(l>.001) {
        const turn=Math.atan2(dx*ty-dy*tx,dx*tx+dy*ty);
        const rate=i?min(.31,5.5*step/w):smooth(l/(.115*w));
        const delta= i ? max(-rate,min(rate,turn*.46)) : turn*rate;
        const u=dx*cos(delta)-dy*sin(delta);
        dy=dx*sin(delta)+dy*cos(delta); dx=u;
      }
      const speed=(b.s-a.s)/max(1,b.t-a.t);
      const fast=smooth((speed-.45)/2.55);
      pace=i?mix(pace,fast,.22):fast;
      const pressure=p.p==null ? .84-.28*pace : clamp(p.p);
      const target=.50+.55*sqrt(pressure);
      load=i?mix(load,target,.16):target;
      const r=w*.5*load*(.965+.081*noise(seed+13,s/107)+.047*noise(seed+79,s/53));
      const lean=.139+.13*noise(seed+24,s/159);
      frames.push({x:p.x,y:p.y,s,r,dx,dy,vx:r*(-dy+lean*dx),vy:r*(dx+lean*dy),pace});
    }
    return frames;
  }
  const point=(p,v,d=0)=>xy(p.x+p.vx*v+p.dx*d,p.y+p.vy*v+p.dy*d);
  function print(stroke,edge,amount,open) {
    const start=stroke.points[0];
    const seed=(round(start.x*9)*131071+round(start.y*13)*48571)>>>0;
    const F=bundle(stroke,seed),n=F.length-1,w=stroke.width;
    const first=F[0],last=F[n],length=last.s;
    const grain=clamp((edge-.6)/4.4), wet=clamp(amount);
    const size=clamp(w/220);
    const strength=.18+1.27*grain;
    const ink=[],top=[],bottom=[],heel=[],toe=[];
    const travel=smooth(length/(w*.78)), lift=open ? 0 : travel;
    // A pause puts the bristles back together. Only the lifting edge is
    // affected, even if the last travelling sample was a fast flick.
    const hold=Number.isFinite(stroke.liftTime) && Number.isFinite(stroke.points.at(-1).t)
      ? smooth((stroke.liftTime-stroke.points.at(-1).t-55)/360) : 0;
    const split=lift*min(1.17,(.22+.76*last.pace+.34*(1-wet))*strength)*(1-.91*hold);
    const grey='#93918b', carbon='#09090c';
    function layer(d,fill,opacity,attrs) {
      if(!d || opacity<.0005) return;
      ink.push({d,fill,opacity:round(min(1,opacity)*1000)/1000,...attrs});
    }
    function line(d,stroke,width,opacity) {
      layer(d,'none',opacity,{stroke,'stroke-width':round(width*100)/100,
        'stroke-linecap':'round','stroke-linejoin':'round'});
    }
    // A wet heel and a lifting toe. Longitudinal correlations group the hairs
    // in small bunches. A fast lift separates the bunches into torn ends.
    function cap(v,atEnd) {
      const a=atEnd?last:first, key=seed+(atEnd?12457:8849),t=v+1;
      const crown=sqrt(max(0,1-v**4));
      const ridge=.102*noise(key,t*4)+.064*noise(key+83,t*19)+.038*noise(key+116,t*77);
      const pull=atEnd ? split*(.70*noise(key+71,t*6)+.37*noise(key+61,t*26)+.18*noise(key+53,t*97)) : 0;
      return a.r*crown*max(.034,.45-.14*travel+ridge*strength+pull);
    }
    function bank(p,side) {
      const key=seed+side*1057;
      return side*(1+strength*(.042*noise(key,p.s/31)+.022*noise(key+806,p.s/8)+.015*noise(key+411,p.s/2.64)));
    }
    for(const f of F) { top.push(point(f,bank(f,-1))); bottom.push(point(f,bank(f,1))); }
    const teeth=round(73+size*185);
    for(let j=1;j<teeth;j++) {
      const h=2*j/teeth-1;
      toe.push(point(last,h,cap(h,true)));
      heel.push(point(first,-h,-cap(-h,false)));
    }
    const body=closed(top.concat(toe,bottom.reverse(),heel));
    // A tight turn or a reversal can fold a strip inside out. The outside
    // contour already sums the windings of its swept triangles. Flip only
    // the inverted ones so nearby folds add pigment instead of cutting holes.
    let joins='';
    function invert(ax,ay,bx,by,cx,cy) {
      if ((bx-ax)*(cy-ay) >= (by-ay)*(cx-ax)) return;
      const tri=closed([xy(ax,ay),xy(cx,cy),xy(bx,by)]);
      joins+=tri+tri;
    }
    for(let i=1;i<F.length;i++) {
      const a=F[i-1],b=F[i];
      for(const side of [-1,1]){
        const av=bank(a,side),bv=bank(b,side);
        const ax=a.x+a.vx*av, ay=a.y+a.vy*av;
        const bx=b.x+b.vx*bv, by=b.y+b.vy*bv;
        if (side<0) {
          invert(a.x,a.y,ax,ay,bx,by);
          invert(a.x,a.y,bx,by,b.x,b.y);
        } else {
          invert(a.x,a.y,b.x,b.y,ax,ay);
          invert(ax,ay,b.x,b.y,bx,by);
        }
      }
    }
    layer(body+joins,'#101014',.49+.51*wet);
    const stain=[],high=[],low=[],thread=[],stray=[],char=[],wash=[],shine=[];
    // Keep spacing in paper units, not pointer events. The middle paints
    // even with an almost empty brush. Dry tracks thin out towards the edge.
    const stride=max(1,Math.ceil(n/(open?65:139)));
    const samples=[first];
    for(let i=1;i<n;i++) {
      // Keep both sides of a sharp turn even in a very long gesture.
      const p=F[i],a=samples.at(-1);
      if(i%stride===0 || abs(p.dx*a.dy-p.dy*a.dx)>.16) samples.push(p);
    }
    if(n) samples.push(last);
    const paths=open?12:round(16+20*size);
    for(let j=0;j<paths;j++){
      const key=seed+j*12431+219;
      const side=j%2===0?1:-1;
      const outer=j<8;
      const broad=j>=8 && j<15;
      const radius=outer ? .004+.022*hash(key+1) : broad ? .04+.114*hash(key+4) : .004+.024*hash(key+4);
      const v=side*(outer ? .961+.083*hash(key+2):(.967-radius)*hash(key+2));
      const group=outer ? (j%3?low:stain) : broad ? (j%2?high:stain) : j%3 ? wash : char;
      const bandA=[],bandB=[],hair=[];
      const period=47+hash(key+95)*92;
      const minS=outer ? .025:.18;
      const offset=hash(key+83);
      const span=p=>radius*(minS+smooth(.47+1.54*noise(key+79,p.s/period)))*
          (1+.41*noise(key+14,p.s/19));
      function tuck(f,q,half,extension) {
        bandA.push(point(f,q-half,extension));
        bandB.push(point(f,q+half,extension));
        if(!broad&&(!outer||hash(key+921)>.48))hair.push(point(f,q+half*.87,extension));
      }
      tuck(first,v,0,-cap(v,false)*offset);
      for(const f of samples) {
        const q=v+.031*noise(seed+822,f.s/78)+
          (outer ? .072:.019)*noise(key+9,f.s/49)+(outer ? .027:.011)*noise(key+19,f.s/10);
        const half=span(f);
        tuck(f,q,half,0);
      }
      tuck(last,v,0,cap(v,true)*(.33+.76*offset));
      group.push(closed(bandA.concat(bandB.reverse())));
      if(hair.length)(outer?stray:thread).push('M'+hair.join('L'));
    }
    // Individual wisps break the silhouette at both ends. The pale channels
    // between them are bare paper, so they also work over earlier marks.
    for(const sign of [-1,1]) {
      const f=sign===1?last:first;
      const count=open?45:round(65+size*126);
      const reach=(sign===1 ? .057+.41*split:.039)*strength;
      for(let j=0;j<count;j++) {
        const k=seed+8371*sign+113*j;
        const v=(j+hash(k))/count*1.99-.995;
        const d=cap(v,sign===1);
        const bunch=.27+smooth(.45+noise(seed+662,v*5))*1.13;
        const len=reach*f.r*bunch*(.12+hash(k+5)**3*1.32);
        const tip=sign*(d+len);
        const r=.002+hash(k+31)**3*.019;
        const q=v+.014*noise(k+4,0)+(.054+.078*noise(seed+551,v*3))*len/f.r;
        const root=sign*(d*.66-.07*f.r);
        const shape=closed([point(f,v-r,root),point(f,v-r*.63,sign*d),
          point(f,q,tip),point(f,v+r,sign*d*.85),point(f,v+r,root)]);
        (j%5?low:stain).push(shape);
        if(j%2&&abs(v)<.993)stray.push('M'+point(f,v,root)+'L'+point(f,q,tip+sign*len*.44));
        if(!open && hash(k+41)<.41+.18*travel) {
          const p=point(f,v,sign*(d*.73));
          shine.push('M'+p+'L'+point(f,v-.013*hash(k+6),-sign*f.r*hash(k+3)**2*(.07+.43*travel)));
        }
      }
    }
    layer(stain.join(''),carbon,.26+.29*wet);
    layer(high.join(''),grey,.099*strength);
    layer(low.join(''),'#141418',.56+.34*wet);
    layer(char.join(''),carbon,.52);
    layer(wash.join(''),grey,.142*strength);
    line(thread.join(''),grey,.55+.58*size,.296*strength);
    line(shine.join(''),grey,.36+.73*size,.32*strength);
    line(stray.join(''),'#111116',.58+.65*size,.72);
    if(!open)layer(body+joins,'url(#flat-tooth)',.81);
    return ink;
  }
  function layers(stroke,edge,amount,open) {
    const paths=print(stroke,edge,amount,open);
    if(stroke.mirror && stroke.points.some(p=>abs(p.x-500)>.01)) {
      paths.push(...paths.map(p=>({...p,transform:reflect})));
    }
    return paths;
  }
  globalThis.FlatInk={layers,defs:tooth()};
})();
