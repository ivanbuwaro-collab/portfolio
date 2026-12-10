/* Hoarfrost. Faceted six-axis dendrites rooted in the actual ink contour. */
(() => {
  'use strict';
  const clamp = v => Math.min(1,Math.max(0,v));
  // One decimal drawing unit is smaller than an export pixel. Reuse
  // coordinate strings during the drag to keep mobile allocations low.
  const coords = Array.from({length:15601},(_,i) => String((i-2800)/10));
  const coord = v => coords[Math.round(v*10)+2800] ?? Math.round(v*10)/10;
  const xy = (x,y) => coord(x)+' '+coord(y);
  const mirror = 'translate(1000 0) scale(-1 1)';
  function random(seed) {
    return () => (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  }
  const {sin,cos,abs,min,max,sqrt,PI}=Math;
  const sixth=PI/3;
  // Ice branches inherit one of the six basal axes. A few neighbours share
  // a growth spurt, leaving open slots between successive bands of teeth.
  // Distances down the branch are fixed BEFORE the growth front is applied.
  function crystal(length,amount,r) {
    const twigs=[];
    let end=0;
    function stem(x,y,a,len,distance,rank) {
      const dx=cos(a),dy=sin(a);
      const radius=rank===0 ? .73+len*.022 : rank===1 ? .73+len*.039 : .41+len*.081;
      twigs.push({x,y,dx,dy,len,radius,distance,rank,glare:r(),dent:r()});
      end=max(end,distance+len);
      if(rank>=2 || len<6) return;
      const phase=r()*6.28, period=7+r()*12, bias=(r()-.5)*.46;
      const pitch=(rank ? 4.35 : 6.0)*(.79+r()*.21)/(amount*.72+.46);
      const reach=(rank ? .37 : .245)+r()*.125;
      for(let u=pitch*(.62+r()*.45);u<len-pitch*.36;u+=pitch*(.65+r()*.57)){
        const span=(.88+.24*cos(period*u/len+phase))*reach*len*(1-u/len)**.52;
        for(const side of [-1,1]){
          if(r()<(rank ? .145 : .082)+.32*(1-amount)) continue;
          const pivot=u+side*pitch*(r()-.5)*.55;
          const size=span*(.65+.5*r()+side*bias);
          if(size<1.5) continue;
          const angle=a+side*sixth+(r()-.5)*.068;
          stem(x+dx*pivot,y+dy*pivot,angle,size,distance+pivot,rank+1);
        }
      }
    }
    stem(0,0,0,length,0,0);
    return {twigs,end,length};
  }

  // A single cached set of local crystals follows the hand while it turns.
  let last;
  function forest(seed,width,amount,drop) {
    if(last && last.seed===seed && last.width===width && last.amount===amount && last.drop===drop) return last.trees;
    const r=random(seed),trees=[];
    function plant(length,offset,tilt,twin=false) {
      const shape=crystal(length,amount,random(r()*4294967296));
      trees.push({...shape,offset,tilt,twin});
    }
    plant(135,0,0);
    if(drop) {
      // On a single drop the six arms share a lattice. Dragging draws
      // material into the leading arm and leaves smaller basal crystals.
      for(let i=1;i<6;i++) plant(101+28*r(),0,(i>3?i-6:i)*sixth);
      // A longer sweep can nucleate a second crystal against the first.
      plant(64+r()*36,0,(r()<.5 ? 1:-1)*(.32+r()*.40),true);
    } else {
      const dominant=r()<.5?-1:1;
      for(const side of [-1,1]){
        const high=dominant===side;
        const pos=side*(.13+r()*.15);
        plant((high?78:38)+r()*40,pos,side*(.19+.42*r()));
        plant(29+r()*43,pos*.41,side*(.51+.64*r()));
        plant(25+r()*47,side*(.56+.36*r()),side*(.08+.33*r())+(r()-.5)*.37);
      }
      for(let i=0;i<width*(.034+.098*amount);i++){
        const u=2*r()-1;
        plant(4+30*r()**2,u,u*.45+(r()-.5)*1.48);
      }
    }
    last={seed,width,amount,drop,trees};
    return trees;
  }
  function touch(points,read) {
    const p=points[0];
    if (read(p.x,p.y)>.12) return p;
    for(let i=1;i<points.length;i++) {
      const a=points[i-1],b=points[i];
      const count=Math.min(1400,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)));
      for(let j=1;j<=count;j++) {
        const x=a.x+(b.x-a.x)*j/count,y=a.y+(b.y-a.y)*j/count;
        if(read(x,y)>.12) return {x,y};
      }
    }
  }
  // March through the body of the ink. A few pinholes do not sever the rim.
  function rim(p,dx,dy,read) {
    let last=0;
    for(let d=1;d<=400 && d<last+5;d++) {
      if(read(p.x+d*dx,p.y+d*dy)>.12) last=d;
    }
    return last;
  }
  // Walk sideways along the actual contour. Stop at a break rather than
  // jumping across bare paper to an unrelated stroke.
  function trace(x,y,ax,ay,span,read,side) {
    const wall=[0];
    let shift=0,gap=0;
    for(let u=1;u<=span*.56;u++) {
      const px=x-ay*u*side,py=y+ax*u*side;
      const hit=d=>read(px+ax*d,py+ay*d)>.12;
      let found=false;
      for(let n=0;n<=8;n++) {
        if(hit(shift-n)) {shift-=n;found=true;break;}
        if(n && hit(shift+n)) {shift+=n;found=true;break;}
      }
      if(!found) {
        if(++gap>2) break;
        wall.push(null);
        continue;
      }
      for(let d=0;d<8 && hit(shift+1);d++) shift++;
      gap=0;
      wall.push(shift);
    }
    return wall;
  }
  // A dark stepped shaft, a silver-blue cleavage plane and a broken glint.
  // All strokes are closed silhouettes, including the finest ice needles.
  function draw(tree,x0,y0,angle,scale,thickness,growth,ink) {
    const tx=cos(angle),ty=sin(angle);
    const front=tree.end*growth;
    for(const twig of tree.twigs) {
      const {x,y,dx,dy,len,distance,radius,rank,glare,dent}=twig;
      if(distance>=front) continue;
      const block=min(len,front-distance);
      const w=radius*thickness*min(1,block/len*3);
      if(rank===2 && (w<.34 || block*scale<1.55)) continue;
      const l=block*scale;
      const cx=x0+scale*(tx*x-ty*y),cy=y0+scale*(ty*x+tx*y);
      const vx=tx*dx-ty*dy,vy=ty*dx+tx*dy;
      const pt=(u,v)=>xy(cx+vx*u-vy*v*w,cy+vy*u+vx*v*w);
      const neck=l-min(w*1.67,l*.38);
      const shoulder=neck*(.69+.21*dent);
      if(rank===2 || len<6) {
        // Short spurs use local deltas to keep the saved SVG compact.
        const rel=(u,v)=>xy(vx*u-vy*v*w,vy*u+vx*v*w);
        ink.dark.push('M'+pt(0,-.8)+'l'+rel(neck,-.09)+' '+rel(l-neck,.89)+' '+rel(-l+neck,.73)+' '+rel(-neck,.1)+'Z');
      } else {
        ink.dark.push('M'+pt(-.5*w,-.86)+' '+pt(shoulder,-.74)+' '+pt(neck,-1.27)+' '+pt(l,0)+' '+
          pt(neck,1.08)+' '+pt(shoulder,.62)+' '+pt(0,1)+'Z');
      }
      // Tiny chipped plates collect just beyond some ridges. Their position
      // belongs to the final tip, so no loose grain slides during growth.
      if(rank>0 && dent>.78 && l>3 && block>len*.92) {
        const r=(dent-.67)*min(4,w*3.1)*(block/len-.92)*12.5;
        const f=len*scale+1.3+4*glare;
        ink.chips.push('M'+pt(f,(glare-.5)*4)+'l'+xy(-r*vy,r*vx)+' '+xy(-r*vx*1.5+r*vy,-r*vy*1.5-r*vx)+'Z');
      }
      if((rank===2 && (glare<.82 || w<.56)) || l<3) continue;
      // Fade the glint through the axis as the hand rotates the facet.
      const s=Math.tanh((vy-vx*.69)*7);
      const side=glare<.22 ? -s:s;
      const plane='M'+pt(.03*l,side*.68)+' '+pt(neck,side*.45)+' '+pt(l,0)+' '+pt(shoulder,0)+'Z';
      (glare<.36?ink.shade:ink.ridge).push(plane);
      if(glare>.61 || rank===0){
        (rank===0 ? ink.ridge:ink.shine).push('M'+pt(neck,side*.86)+' '+pt(l,0)+' '+pt(neck,-side*.09)+' '+pt(shoulder,side*.34)+'Z');
        if(rank===0 || (rank===1 && glare>.86)) {
          ink.shine.push('M'+pt(.14*l,side*.71)+' '+pt((.36+.26*dent)*l,side*.44)+' '+pt(.31*l,side*.32)+'Z');
        }
      }
    }
  }
  function colony(origin,stroke,edge,read,progress,trees,width) {
    const start=stroke.points[0],end=stroke.points.at(-1);
    const dx=end.x-origin.x,dy=end.y-origin.y;
    const distance=Math.hypot(dx,dy);
    const slop=stroke.finger ? 11 : 6;
    const tap=distance<=slop;
    const drop=!!stroke.reservoir;
    let angle=Math.atan2(dy,dx),depth=0,left,right;
    const span=width*1.45;
    if(drop) {
      const initial=-PI/2+sin(origin.x*7+origin.y*3)*.44;
      const turn=clamp((distance-slop)/35);
      if(turn<1) {
        // Resolve the turn from its first deliberate motion. Otherwise two
        // adjacent samples either side of 180° can spin the whole rosette.
        const aim=stroke.points.find(p=>Math.hypot(p.x-origin.x,p.y-origin.y)>slop) || end;
        const heading=Math.atan2(aim.y-origin.y,aim.x-origin.x);
        const delta=heading-initial, steer=angle-heading;
        angle=initial+turn*(Math.atan2(sin(delta),cos(delta))+Math.atan2(sin(steer),cos(steer)));
      }
    } else {
      depth=rim(origin,cos(angle),sin(angle),read);
      if(tap || depth>max(80,distance)) {
        const aim=angle;
        let score=Infinity;
        for(let i=0;i<32;i++) {
          const a=-PI/2+i*PI/16;
          const ux=cos(a),uy=sin(a);
          const d=rim(origin,ux,uy,read);
          const x=origin.x+(d+70)*ux,y=origin.y+(d+70)*uy;
          const fit=d+.001*i+(tap?0:60*(1-cos(a-aim)))+.85*max(0,-x,x-1000,-y,y-1000);
          if (fit<score) {score=fit;angle=a;depth=d;}
        }
      }
    }
    const ax=cos(angle),ay=sin(angle);
    const rootX=origin.x+ax*depth,rootY=origin.y+ay*depth;
    if(!drop) {
      left=trace(rootX,rootY,ax,ay,span,read,-1);
      right=trace(rootX,rootY,ax,ay,span,read,1);
    }
    const exposed=max(0,distance-depth);
    const pressure=start.p==null ? .5:clamp(start.p);
    const speed=distance/max(1,end.t-start.t || 1);
    const pull=1-Math.exp(-exposed/84);
    const wind=clamp((speed-.27)/1.76)*pull;
    const base=51+.30*width;
    const height=min(342,Math.hypot(base,.93*exposed));
    const size=(.54+edge*.21)*(.83+.34*pressure)*(1-.125*wind);
    const ink={dark:[],shade:[],ridge:[],shine:[],chips:[]};
    for(const tree of trees) {
      const {length,tilt,offset}=tree;
      let x0=rootX,y0=rootY,scale=height/135;
      let lean=angle+tilt;
      if(tree.twin){
        scale=scale*clamp((exposed-58)/204)*(.96-.37*wind);
        if(scale<.02) continue;
      } else if(drop && tilt) {
        scale=base/135*(1-pull*(abs(tilt)<1.1 ? .31 : .81));
      } else if(offset) {
        const wall=offset<0?left:right;
        const spread=min(1,(wall.length-1)/(span*.56));
        if(spread<.21 && (length<26 || abs(tilt)<.23)) continue;
        const u=Math.round(offset*spread*span*.54);
        const shift=wall[abs(u)];
        if(shift==null) continue;
        lean+=tilt*.52*(1-spread);
        x0+=ax*shift-ay*u;
        y0+=ay*shift+ax*u;
        scale=min(1.36,sqrt(scale))*(.63+.5*spread)*(1-.18*wind);
      }
      const delay=.22*abs(offset);
      const growth=clamp((progress-delay)/(1-delay)*(1+.23*(1-length/135)));
      if(!growth) continue;
      draw(tree,x0,y0,lean,scale,size*min(2.25,scale**.82),growth,ink);
    }
    const paths=[];
    if(ink.chips.length) paths.push({d:ink.chips.join(''),fill:'#292c33',opacity:.81});
    // Bound contour complexity on low-end phones. Batch opaque geometry
    // without creating an SVG element for every tooth.
    for(const [batch,fill] of [[ink.dark,'#101115'],[ink.shade,'#252932'],[ink.ridge,'#404858'],[ink.shine,'#b5bfcb']]){
      for(let i=0;i<batch.length;i+=120) paths.push({d:batch.slice(i,i+120).join(''),fill});
    }
    return paths;
  }
  function layers(stroke,edge,amount,read,progress=1) {
    const p=stroke.points[0];
    if(!p || progress<=0) return [];
    const seed=(Math.imul(Math.round(p.x*33),0x45d9f3b)^Math.imul(Math.round(p.y*31),0x7f4a7c15))>>>0;
    const width=max(35,min(240,stroke.width||145));
    const origin=touch(stroke.points,read);
    const reflected=(x,y)=>read(1000-x-.00001,y);
    const opposite=stroke.mirror && stroke.points.some(q=>abs(q.x-500)>.01) && touch(stroke.points,reflected);
    if (!origin && !opposite) return [];
    const trees=forest(seed,width,clamp(amount),!!stroke.reservoir);
    const paths=origin ? colony(origin,stroke,edge,read,progress,trees,width) : [];
    if(opposite) {
      // The virtual reservoir is perfectly symmetric. Reuse its paths.
      const right=stroke.reservoir && origin ? paths.slice() : colony(opposite,stroke,edge,reflected,progress,trees,width);
      for(const layer of right) paths.push({...layer,transform:mirror});
    }
    return paths;
  }
  globalThis.InkFrost={layers};
})();
