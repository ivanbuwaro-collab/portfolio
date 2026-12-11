/* Absorbent paper. Saturated lips develop a dilute wash and stain nearby fibres.
   The paper structure lives in sheet coordinates, so it survives a welded join. */
(() => {
  'use strict';
  const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
  const mix = (a, b, t) => a + (b - a) * t;
  // Reuse decimal spellings when writing thousands of nearby contour points.
  const numbers=[];
  function decimal(tenth) {
    if(tenth< -1200 || tenth>12000)return String(tenth/10);
    const index=tenth+1200;
    return numbers[index] || (numbers[index]=String(tenth/10));
  }
  const pair=(x,y)=>decimal(x)+(y<0?'':' ')+decimal(y);
  const xy=(x,y)=>pair(Math.round(x*10),Math.round(y*10));
  function smooth(lo, hi, value) {
    const t = clamp((value - lo) / (hi - lo), 0, 1);
    return t * t * (3 - 2 * t);
  }
  function hash(x, y, seed) {
    let n = Math.imul(x, 0x9e3779b1) ^ Math.imul(y, 0x85ebca77) ^ Math.imul(seed, 0x27d4eb2d);
    n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
    n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }
  function field(x, y, seed) {
    const i = Math.floor(x), j = Math.floor(y);
    let u = x - i, v = y - j;
    u = u*u*(3-2*u);
    v = v*v*(3-2*v);
    return mix(mix(hash(i,j,seed), hash(i+1,j,seed), u), mix(hash(i,j+1,seed), hash(i+1,j+1,seed), u), v);
  }

  // Prepare the edges once. The normals point toward the bare paper on both
  // outer outlines and counters (the nib engine supplies opposite windings).
  const ringCache=new Map();
  let cachedPoints=0;
  function paperRing(key) {
    const cached=ringCache.get(key);
    if(cached) return cached;
    const vertices=key.split('L').map(pair=>pair.split(',').map(Number));
    const sites=[];
    let area=0,perimeter=0;
    for(let i=0;i<vertices.length;i++){
      const [x,y]=vertices[i],[ex,ey]=vertices[(i+1)%vertices.length];
      const dx=ex-x,dy=ey-y,length=Math.hypot(dx,dy);
      area+=x*ey-ex*y;perimeter+=length;
      if(length<.015)continue;
      const n=Math.ceil(length/3.3),nx=dy/length,ny=-dx/length;
      for(let j=0;j<n;j++){
        const px=x+dx*(j+.5)/n,py=y+dy*(j+.5)/n;
        const formation=field(px/85,py/85,17),patch=field(px/37,py/37,27);
        const facing=.5+.5*(nx*.83+ny*.55);
        const supply=smooth(.29,.72,formation*.40+patch*.34+facing*.26);
        const angle=.43+(field(px/57,py/57,47)-.5)*1.48;
        sites.push({x:px,y:py,nx,ny,supply,patch,fx:Math.cos(angle),fy:Math.sin(angle)});
      }
    }
    const counterRoom=area<0?Math.max(.7,Math.abs(area)/Math.max(1,perimeter)*.55):Infinity;
    const result={sites,counterRoom};
    ringCache.set(key,result);
    cachedPoints+=sites.length;
    while(cachedPoints>16000 && ringCache.size>1) {
      const first=ringCache.keys().next().value;
      cachedPoints-=ringCache.get(first).sites.length;
      ringCache.delete(first);
    }
    return result;
  }

  // Fibre channels in the sheet carry a thin edge of water farther along the
  // grain than across it. Their spacing is irregular and their direction drifts.
  function fibre(x,y) {
    const u=x*.89+y*.45, v=y*.89-x*.45;
    const warp=(field(x/55,y/55,43)-.5)*39+(field(x/20,y/20,46)-.5)*7.5;
    const vein=field(u/10.2,(v+warp)/2.05,59);
    const cross=field((u+v*.63)/8.5,(v-u*.63-warp*.42)/2.05,61);
    const clump=field(x/24,y/24,81);
    const dust=field(x/1.76,y/1.76,73);
    const grain=mix(vein,cross,smooth(.25,.78,clump)*.78);
    return clamp((grain*.66+clump*.19+dust*.15-.18)/.65,0,1);
  }

  // Cache the paper only, never the ink. Lazily allocated rows total at
  // most 1.3 MB for the visible sheet. Welding another stroke reuses them.
  const pitch=1.75, size=Math.ceil(1000/pitch), rows=[];
  function paperAt(i,j) {
    const row=i>=0 && i<size && j>=0 && j<size ? (rows[j]??=new Uint32Array(size)) : null;
    if(row?.[i])return row[i];
    const x=i*pitch,y=j*pitch,permeability=fibre(x,y);
    const clump=field(x/27,y/27,29),fine=hash(i,j,107)-.5;
    // Store the local wetting threshold, stain density and rim trapping.
    const threshold=clamp(.058+.27*(1-permeability)+.23*(.52-clump),0,1);
    const stain=.46+.62*clump+.40*permeability+.17*fine;
    const rim=.29*(.16+.98*field(x/19,y/19,39));
    const value=Math.round(threshold*1024) | Math.round(stain*512)<<10 | Math.round(rim*1024)<<20;
    if(row)row[i]=value;
    return value;
  }

  function deposits(d,edge,amount,wetness) {
    const spots=[];
    let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
    function spot(p,along,across,offset,counterRoom,load,central=false) {
      const x=p.x+p.nx*offset,y=p.y+p.ny*offset;
      const rx=Math.sqrt((along*p.fx)**2+(across*p.fy)**2);
      const ry=Math.sqrt((along*p.fy)**2+(across*p.fx)**2);
      minX=Math.min(minX,x-rx);minY=Math.min(minY,y-ry);maxX=Math.max(maxX,x+rx);maxY=Math.max(maxY,y+ry);
      spots.push({x,y,rx,ry,fx:p.fx,fy:p.fy,nx:p.nx,ny:p.ny,along,across,counterRoom,load,offset,central});
    }
    for(const match of d.matchAll(/M([^Z]+)Z/g)){
      const {sites,counterRoom}=paperRing(match[1]);
      let previous;
      for(const p of sites){
        const water=wetness?clamp(wetness(p.x,p.y),0,1):.6;
        const load=smooth(.11,.84,water);
        if(load<.02)continue;
        const radius=(21+edge*4.65)*amount*load*(.29+1.25*p.supply)*(.69+.76*p.patch);
        if(radius<.56)continue;
        if(previous && (p.x-previous.x)**2+(p.y-previous.y)**2<Math.min(10,radius*.36))continue;
        previous=p;
        spot(p,1+radius*1.21,1+radius*.81,Math.min(radius*.08,counterRoom*.25),counterRoom,.48+.52*load);
      }
    }
    for(const {x,y,nx,ny,half,load} of wetness?.tracks||[]) {
      const scatter=field(x/48,y/48,33);
      const width=Math.min(half*1.6,9+half)*smooth(0,.45,amount);
      const strength=load*(.5+.58*scatter);
      if(width>.5)spot({x,y,nx,ny,fx:-ny,fy:nx},Math.min(25,8+width),width,(scatter-.5)*half,Infinity,Math.min(1,strength),true);
    }
    // A stationary nib feeds a much wider pool than its outline suggests.
    // Water fans out in lobes along several local bundles of fibres.
    for(const {x,y,radius} of wetness?.pools||[]) {
      const r=radius*amount*1.92;
      if(r<1)continue;
      spot({x,y,nx:0,ny:0,fx:1,fy:0},r,r*.95,0,Infinity,1);
      for(let i=0;i<7;i++) {
        const theta=Math.PI*2*(i+field(x/40,y/40,i+100))/7;
        const nx=Math.cos(theta),ny=Math.sin(theta);
        const size=r*(.55+.55*field(x/12,y/12,i+80));
        spot({x,y,nx,ny,fx:nx,fy:ny},size,size*.63,.34*r,Infinity,.73);
      }
    }
    if(!spots.length)return null;
    // Keep an absolute sample lattice when the path is enlarged or welded.
    let step=pitch;
    while((maxX-minX+10)*(maxY-minY+10)/step**2>1600000) step*=2;
    const ox=Math.floor(minX/step)-2,oy=Math.floor(minY/step)-2;
    const width=Math.ceil(maxX/step)-ox+3,height=Math.ceil(maxY/step)-oy+3;
    const water=new Uint8Array(width*height), active=[];
    for(const p of spots){
      const x0=Math.ceil((p.x-p.rx)/step)-ox,x1=Math.floor((p.x+p.rx)/step)-ox;
      const y0=Math.ceil((p.y-p.ry)/step)-oy,y1=Math.floor((p.y+p.ry)/step)-oy;
      const invA=1/p.along**2,invB=1/p.across**2;
      const xx=p.fx*p.fx*invA+p.fy*p.fy*invB, yy=p.fy*p.fy*invA+p.fx*p.fx*invB;
      const cross=2*p.fx*p.fy*(invA-invB);
      for(let iy=y0;iy<=y1;iy++){
        const dy=(iy+oy)*step-p.y;
        for(let ix=x0;ix<=x1;ix++){
          const dx=(ix+ox)*step-p.x, reach=dx*dx*xx+dy*dy*yy+dx*dy*cross;
          if(reach>=1)continue;
          const normal=dx*p.nx+dy*p.ny+p.offset;
          let amount=(1-(p.central?Math.max(0,reach):Math.sqrt(Math.max(0,reach))))*p.load;
          if(normal>0 && normal>p.counterRoom*.7)amount*=1-smooth(p.counterRoom*.7,p.counterRoom,normal);
          const value=Math.round(amount*255),idx=ix+iy*width;
          if(value<=water[idx])continue;
          if(!water[idx])active.push(idx);
          water[idx]=value;
        }
      }
    }
    // Turn the connected water field into deposited pigment. Raised patches
    // retain small pools. Fibrous interstices at the wet front remain clear.
    const density=smooth(0,.27,amount);
    const stride=step/pitch;
    for(const idx of active){
      const paper=paperAt((idx%width+ox)*stride,(Math.floor(idx/width)+oy)*stride);
      const threshold=(paper&1023)/1024, stain=((paper>>10)&1023)/512;
      const arrival=(water[idx]/255-threshold)/(1-threshold);
      if(arrival<=0){water[idx]=0;continue;}
      const shade=.28*arrival+.92*arrival*arrival;
      const rim=(1-smooth(0,.16,arrival))*(paper>>20)/1024;
      water[idx]=Math.round(255*clamp((shade*stain+rim)*density,0,1));
    }
    // The paper surface breaks up even a continuous wetting front.
    const project=(x,y)=>{
      const u=Math.round(x*2),v=Math.round(y*2);
      return [x+(hash(u,v,63)-.5)*1.54,y+(hash(u,v,27)-.5)*1.54];
    };
    return {water,active,width,ox,oy,step,project};
  }

  // March a small set of pigment concentrations into editable closed paths.
  // Shared lattice edges have shared vertex IDs, including at a saddle.
  const contourCases=[
    [],[3,0],[0,1],[3,1],[1,2],null,[0,2],[3,2],
    [2,3],[2,0],null,[2,1],[1,3],[1,0],[0,3],[]
  ];
  function smallPolygon(points) {
    if(points.length<3)return '';
    const out=[points[0]];
    let last=points[0],prev=points[1];
    for(let i=2;i<points.length;i++){
      const next=points[i],dx=next[0]-last[0],dy=next[1]-last[1];
      const error=(prev[0]-last[0])*dy-(prev[1]-last[1])*dx;
      const ahead=(prev[0]-last[0])*(next[0]-prev[0])+(prev[1]-last[1])*(next[1]-prev[1]);
      if(error*error>.031*(dx*dx+dy*dy) || ahead<0 || dx*dx+dy*dy>50) {
        out.push(prev);last=prev;
      }
      prev=next;
    }
    out.push(prev);
    if(out.length<3)return '';
    const end=out[out.length-1],start=out[0];
    let x=Math.round((end[0]+start[0])*5),y=Math.round((end[1]+start[1])*5);
    let path='M'+pair(x,y);
    for(let i=0;i<out.length;i++){
      const a=out[i], b=out[(i+1)%out.length];
      const nextX=Math.round((a[0]+b[0])*5), nextY=Math.round((a[1]+b[1])*5);
      if(i%6===0)path+='Q'+xy(a[0],a[1])+' '+pair(nextX,nextY);
      else path+='t'+pair(nextX-x,nextY-y);
      x=nextX;y=nextY;
    }
    return path+'Z';
  }
  function paths(grid,levels) {
    const {water,width,active,ox,oy,step,project}=grid;
    const visited=new Uint8Array(water.length);
    const cells=[];
    for(const i of active){
      if(water[i]<levels[0])continue;
      for(const a of [i-width-1,i-width,i-1,i])if(!visited[a]){
        visited[a]=1;
        const t=water[a],r=water[a+1],b=water[a+1+width],l=water[a+width];
        cells.push({a,t,r,b,l,lo:Math.min(t,r,b,l),hi:Math.max(t,r,b,l)});
      }
    }
    const lines=[], touched=[];
    const firstLink=new Int32Array(water.length*2),secondLink=new Int32Array(water.length*2);
    function connect(u,v) {
      // Neighbour IDs start at one in the table so that zero means unused.
      if(firstLink[u])secondLink[u]=v+1;
      else { firstLink[u]=v+1; touched.push(u); }
      if(firstLink[v])secondLink[v]=u+1;
      else { firstLink[v]=u+1; touched.push(v); }
    }
    const ids=[0,0,0,0];
    for(const level of levels){
      touched.length=0;
      for(const cell of cells){
        if(cell.lo>=level || cell.hi<level)continue;
        const {a,t,r,b,l}=cell;
        const mask=(t>=level?1:0)|(r>=level?2:0)|(b>=level?4:0)|(l>=level?8:0);
        const edges=contourCases[mask] || (((t+r+b+l)*.25>=level)===(mask===5)?[0,1,2,3]:[3,0,1,2]);
        ids[0]=a*2; ids[1]=(a+1)*2+1; ids[2]=(a+width)*2; ids[3]=a*2+1;
        for(let k=0;k<edges.length;k+=2)connect(ids[edges[k]],ids[edges[k+1]]);
      }
      const loops=[];
      for(const first of touched){
        if(!firstLink[first])continue;
        const points=[];
        let at=first,previous=-1;
        do {
          const index=at>>1,vertical=at&1;
          const value=water[index],other=water[index+(vertical?width:1)];
          const fraction=(level-value)/(other-value);
          const x=(index%width+ox+(vertical?0:fraction))*step;
          const y=(Math.floor(index/width)+oy+(vertical?fraction:0))*step;
          points.push(project ? project(x,y) : [x,y]);
          const neighbor=firstLink[at]-1;
          const next=neighbor===previous?secondLink[at]-1:neighbor;
          firstLink[at]=0;
          previous=at;at=next;
        } while(at!==first && firstLink[at]);
        loops.push(smallPolygon(points));
      }
      lines.push(loops.join(''));
    }
    return lines;
  }
  // Within a wet patch, a few individual fibres take up a little more ink
  // than the surrounding paper. Trace only sections the water actually reaches.
  function veins(grid,amount) {
    const {water,width,active,ox,oy,step}=grid;
    const groups=[[],[],[],[]], spacing=5.35;
    const minCol=Math.floor(ox*step/spacing),minRow=Math.floor(oy*step/spacing);
    const cols=Math.floor((ox+width)*step/spacing)-minCol+1;
    const rows=Math.floor((oy+water.length/width)*step/spacing)-minRow+1;
    const buckets=new Uint8Array(cols*rows);
    const sample=(x,y)=>{
      const ix=Math.round(x/step)-ox,iy=Math.round(y/step)-oy;
      return ix<0 || ix>=width || iy<0 || iy>=water.length/width?0:water[ix+iy*width]/255;
    };
    for(const idx of active){
      if(water[idx]<12)continue;
      const col=Math.floor((idx%width+ox)*step/spacing);
      const row=Math.floor((Math.floor(idx/width)+oy)*step/spacing);
      const bucket=(row-minRow)*cols+col-minCol;
      if(buckets[bucket])continue;
      buckets[bucket]=1;
      const x=(col+hash(col,row,122))*spacing,y=(row+hash(col,row,127))*spacing;
      const waterAtRoot=sample(x,y), random=hash(col,row,144);
      if(waterAtRoot<.04 || random>.34+.55*field(x/28,y/28,132))continue;
      const dx=sample(x-2,y)-sample(x+2,y),dy=sample(x,y-2)-sample(x,y+2);
      const outwardLength=Math.hypot(dx,dy);
      if(outwardLength<.045)continue;
      const strand=hash(col,row,147);
      const angle=.43+(field(x/52,y/52,47)-.5)*1.6+(strand-.5)*.8+(strand<.24?1.12:0);
      let fx=Math.cos(angle),fy=Math.sin(angle);
      if(fx*dx+fy*dy<0){fx=-fx;fy=-fy;}
      const reach=(3.8+8.7*hash(col,row,151)**2)*(strand>.87?1.4:1)*(.81+waterAtRoot)*amount;
      const endX=x+fx*reach,endY=y+fy*reach;
      // Stained veins fray only a short way beyond the wash front.
      if(sample(x+fx*reach*.22,y+fy*reach*.22)<.02)continue;
      const bend=(hash(col,row,155)-.5)*reach*.24;
      const cx=x+fx*reach*.46-fy*bend,cy=y+fy*reach*.46+fx*bend;
      const half=(.36+.75*hash(col,row,158))*(.84+waterAtRoot);
      const back=.32+reach*.22;
      const d='M'+xy(x-fx*back,y-fy*back)+'Q'+xy(cx-fy*half,cy+fx*half)+' '+xy(endX,endY)+'Q'+xy(cx+fy*half,cy-fx*half)+' '+xy(x-fx*back,y-fy*back)+'Z';
      const strength=(.28+waterAtRoot)*(.14+.62*hash(col,row,157));
      groups[strength<.17?0:strength<.34?1:2].push(d);
      // Tiny grains of soot lodged in creases and just beneath the rim.
      if(waterAtRoot<.42 && strand>.45) {
        const px=endX+fx*strand,py=endY+fy*strand;
        const r=.35+.95*hash(col,row,163)**3;
        groups[3].push('M'+xy(px-r,py)+'q'+xy(.6*r,-1.6*r)+' '+xy(2*r,-.7*r)+'q'+xy(0,1.9*r)+' '+xy(-2*r,.7*r)+'Z');
      }
    }
    return groups.flatMap((paths,i)=>paths.length?[{d:paths.join(''),fill:'#28282a',opacity:[.15,.29,.42,.43][i]*smooth(0,.35,amount)}]:[]);
  }
  let last;
  function layers(d,edge,amount,wetness,baseGrain=.72) {
    if(!d) return [];
    edge=clamp(Number(edge)||2.2,.1,15);
    amount=clamp(Number(amount)||0,0,1);
    baseGrain=clamp(Number(baseGrain)||0,0,1);
    if(last && last.d===d && last.edge===edge && last.amount===amount && last.wetness===wetness && last.baseGrain===baseGrain) return last.result;
    let core;
    if(baseGrain>0) {
      const ink=InkGrain.render(d,edge,baseGrain);
      core=[{d:ink.veil,fill:'#17171a',opacity:.34},{d:ink.body,fill:'#17171a'},{d:ink.flecks,fill:'#17171a',opacity:.84}];
    } else {
      core=[{d,fill:'none',stroke:'#17171a','stroke-width':edge,filter:'none','fill-rule':'evenodd','stroke-linejoin':'round','stroke-linecap':'round'}];
    }
    if(!amount) return core;
    const grid=deposits(d,edge,amount,wetness);
    const levels=[4,24,47,72,99,126,151,180,216];
    const contours=grid?paths(grid,levels):[];
    const result=[];
    const alpha=[.124,.095,.12,.165,.218,.255,.35,.46,.61];
    for(let i=0;i<levels.length;i++) {
      if(!contours[i])continue;
      const layer={d:contours[i],fill:i===0?'#625341':i<4?'#344249':'#0d0f14',opacity:alpha[i],'fill-rule':'evenodd'};
      // Pigment catches on the receding front of the puddle.
      if(i===0||i===3)Object.assign(layer,{stroke:'#101321','stroke-width':i===0?1.35:1.8,'stroke-linejoin':'round'});
      result.push(layer);
    }
    if(grid)result.push(...veins(grid,amount));
    const stain=smooth(0,.63,amount);
    result.push({d,fill:'#15171e',opacity:stain*.34,'fill-rule':'evenodd'});
    for(const layer of core)result.push({...layer,opacity:(layer.opacity??1)*(1-.28*stain)});
    last={d,edge,amount,wetness,baseGrain,result};
    return result;
  }
  globalThis.WashiInk={layers,contours:paths,veins};
})();
