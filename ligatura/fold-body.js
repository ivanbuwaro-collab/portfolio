/* Ink carried in a folded metal nib. The blade can ride its full edge or turn
   onto a corner. An uninked channel in the deposit is transparent paper. */
(() => {
  'use strict';
  const cache = new WeakMap();
  const clamp = (x,lo=0,hi=1) => Math.max(lo,Math.min(hi,x));
  const mix = (a,b,t) => a+(b-a)*t;
  function smooth(a,b,x) {
    const t=clamp((x-a)/(b-a));
    return t*t*(3-2*t);
  }
  function random(index,seed) {
    let n=Math.imul(index,0x68e31da4)^Math.imul(seed,0x1b56c4e9);
    n=Math.imul(n^(n>>>16),0x7feb352d);
    n=Math.imul(n^(n>>>15),0x846ca68b);
    return ((n^(n>>>16))>>>0)/4294967296;
  }
  function noise(s,period,seed) {
    const x=s/period, i=Math.floor(x), t=x-i;
    return mix(random(i,seed),random(i+1,seed),t*t*(3-2*t));
  }
  const coord = p=>Math.round(p[0]*10)/10+' '+(Math.round(p[1]*10)/10);
  const mid=(a,b)=>[(a[0]+b[0])*.5,(a[1]+b[1])*.5];
  // A rounded join follows the blade around a bend without smoothing away
  // the longitudinal paper tooth. Each track rejoins in a pointed end.
  function closed(points) {
    if(points.length<3)return '';
    let d='M'+coord(mid(points.at(-1),points[0]));
    for(let i=0;i<points.length;i++){
      const p=points[i],q=points[(i+1)%points.length];
      // A midpoint reflects this control onto the next vertex; occasionally
      // write the explicit control to bound rounding error in long curves.
      d+=(i%6 ? 'T' : 'Q'+coord(p)+' ')+coord(mid(p,q));
    }
    return d+'Z';
  }
  function track(stations,range,hole=false) {
    const marks=[];
    let low=[],high=[];
    function pair(p,a,b) {
      low.push([p.x+p.vx*a,p.y+p.vy*a]);
      high.push([p.x+p.vx*b,p.y+p.vy*b]);
    }
    function closeRun() {
      if(low.length>1)marks.push(closed(hole ? high.concat(low.reverse()) : low.concat(high.reverse())));
      low=[];high=[];
    }
    let previous;
    for(const p of stations) {
      const [a,b]=range(p);
      if((b-a)*p.span>.032) {
        if(previous && !low.length)pair(previous,previous.tip,previous.tip);
        pair(p,a,b);
      } else if(low.length) {
        pair(p,(a+b)*.5,(a+b)*.5);closeRun();
      }
      previous={x:p.x,y:p.y,vx:p.vx,vy:p.vy,tip:(a+b)*.5};
    }
    closeRun();
    return marks.join('');
  }
  function stations(stroke,rails,edge) {
    const points=Nib.sampleStroke(stroke.points);
    const last=rails.length-1, length=rails[last].s;
    const width=clamp(Number(stroke.width)||24,.5,180);
    const base= Math.round(rails[0].x*3)*7+Math.round(rails[0].y*3)*13;
    const out=[];
    const force=Math.min(1,length/(width*1.6));
    let wetSpeed=.5;
    for(let i=0;i<=last;i++) {
      const r=rails[i],p=points[i];
      const a=points[Math.max(0,i-2)],b=points[Math.min(last,i+2)];
      const dt=b.t-a.t;
      const speed=dt>0 ? clamp((b.s-a.s)/dt,0,9) : wetSpeed;
      wetSpeed=i ? mix(wetSpeed,speed,.43) : speed;
      const dry=smooth(.42,1.9,wetSpeed);
      const pressure=p.p===null ? .69+.18/(1+wetSpeed) : p.p;
      const s=r.s;
      const tooth=noise(s,4.1,base+11), fibres=noise(s,12.6,base+17), patch=noise(s,49,base+1);
      const roll=.17*(noise(s,115,base+5)-.5);
      const angle=-.49+roll;
      const edgeX=Math.cos(angle),edgeY=Math.sin(angle);
      const face=edgeX*r.nx+edgeY*r.ny;
      const aperture=.027+.973*Math.pow(Math.abs(face),1.25);
      const entry=smooth(0,Math.min(length*.24,width*1.02+6),s);
      const lift=smooth(0,Math.min(length*.30,width*(dry*.96+.62)+8),length-s);
      const taper=Math.sqrt(entry*lift);
      const pressed=.12+.88*Math.pow(pressure,.69);
      const blade=force*width*pressed*(.81+.14*(1-dry));
      const lip=edge*(.24+.14*(1-dry));
      let span=taper*(blade*aperture+.25*r.half+lip);
      const wide=smooth(3,18,span);
      const rough=wide*(.35+dry*.65)*((tooth-.5)*.13+(fibres-.5)*.078)+(.5-patch)*.04;
      span*=1+rough;
      const side=face/(Math.abs(face)+.11);
      const tangent=edgeX*r.ny-edgeY*r.nx;
      const shear=blade*taper*tangent*side*.73;
      const vx=r.nx*span+r.ny*shear, vy=r.ny*span-r.nx*shear;
      const bias=.5+(.06*(patch-.5)+.055*side)*wide;
      const wx=r.x-vx*bias,wy=r.y-vy*bias;
      const found={x:wx,y:wy,vx,vy,span,tx:r.ny,ty:-r.nx,s};
      // Slight asymmetry of the folded lips makes paper channels preferentially
      // collect on one bank. Their width wanders along the stroke and can vanish.
      const travel=smooth(.15,.94,s/(width*7+210));
      const drag=(.19+.65*dry+.22*travel)*(1.12-.25*pressure);
      const nSlow=noise(s,85,base+19), nFast=noise(s,14,base+31);
      const foot=.22+.20*(patch-.5)+.035*(fibres-.5)+.018*(tooth-.5);
      const gap=wide*(.029+.30*drag)*smooth(.39,.73,.70*nSlow+.30*nFast+.23*drag);
      const burr=wide*(.6+.6*drag)*smooth(.30,.82,.39*noise(s,11.3,base+103)+.61*noise(s,4.1,base+107));
      const slim=.71+.15*(nSlow-.5)+.045*(fibres-.5);
      const dust=wide*smooth(.48,.78,.56*noise(s,37,base+49)+.44*noise(s,7,base+13)+.18*dry);
      found.seed=base;
      found.porosity=wide*(.38+.58*dry+.17*travel)*smooth(.22,.74,.53*patch+.28*nSlow+.19*noise(s,19,base+42));
      found.cut=[foot-gap*.24,foot+gap*(.57+burr*1.14)];
      const scuff=smooth(.53,.73,.54*noise(s,68,base+73)+.46*noise(s,19,base+79)+dry*.07);
      found.score=[slim-.014*dust*scuff,slim+(.02+.07*burr)*dust*scuff];
      found.branch=found.cut[1]+.027+.073*(noise(s,46,base+67)-.5);
      found.branchWidth=wide*(.014+.050*burr)*smooth(.52,.81,.54*noise(s,33,base+37)+.46*noise(s,9,base+83))*smooth(.006,.025,gap);
      found.flank=wide*(.042+.084*dry)*(1+.5*(patch-.5));
      found.centre=.49+.09*(nSlow-.5);
      found.glaze=wide*drag*smooth(.44,.80,.72*noise(s,68,base+71)+.28*fibres)*.10;
      out.push(found);
    }
    return out;
  }
  // Small voids in the ink film gather along the drying lip and at the banks
  // of a larger tear. Their long axis follows the dragged fibres of the sheet.
  function grainWindows(row) {
    const shapes=[];
    for(const p of row) {
      if(p.porosity<.06)continue;
      const station=Math.round(p.s/3.2);
      for(let j=0;j<8;j++) {
        const cell=station*8+j,seed=p.seed;
        if(random(cell,seed+170)>p.porosity*.87)continue;
        const choose=random(cell,seed+174),f=random(cell,seed+193);
        let u;
        if(choose<.24) u=.018+.18*f*f;
        else if(choose<.90) u=p.cut[1]+.009+.25*f*f;
        else u=.33+.52*f;
        if((u>p.cut[0]-.008 && u<p.cut[1]+.008) || (u>p.score[0]-.006 && u<p.score[1]+.006))continue;
        const shift=(random(cell,seed+203)-.5)*3.2;
        const x=p.x+p.vx*u+p.tx*shift, y=p.y+p.vy*u+p.ty*shift;
        const a=.40+Math.pow(random(cell,seed+207),2)*(2.2+p.porosity*2.9);
        const b=Math.min(.012*p.span+.54,.11+.79*random(cell,seed+227));
        const turn=.33*(random(cell,seed+209)-.5);
        const tx=p.tx-p.ty*turn,ty=p.ty+p.tx*turn;
        const at=(along,across)=>coord([x+tx*along-ty*across,y+ty*along+tx*across]);
        shapes.push('M'+at(-a,0)+'Q'+at(-a*.07,b*1.4)+' '+at(a,0)+'Q'+at(a*.29,-b)+' '+at(-a,0)+'Z');
      }
    }
    return shapes.join('');
  }
  function tap(p,edge) {
    const size=p.half*3.26+edge*.55;
    const seed=Math.round(p.x*11+p.y*221), tilt=random(41,seed)*.37;
    const path=points=>closed(points.map(([x,y])=>[p.x+size*(x+tilt*y),p.y+size*(y-tilt*x)]));
    const print=path([[-1.15,-.13],[-.38,-.52],[.91,-.72],[1.21,-.47],[.61,.01],[-.52,.66],[-1.07,.54]]);
    const slit=path([[-.78,.24],[-.2,.08],[.7,-.45],[.1,-.22],[-.53,.02]]);
    const lip=path([[-.84,.35],[-.53,.52],[.19,.14],[-.41,.31]]);
    return [{d:print+slit,fill:'#151517','fill-rule':'evenodd'},{d:lip,fill:'#3e3a39'}];
  }
  function print(stroke,edge) {
    const rails=Nib.railSamples(stroke);
    const old=cache.get(stroke);
    if(old && old.rails===rails && old.edge===edge) return old.layers;
    let layers=[];
    if(rails.length===1) layers=tap(rails[0],edge);
    if(rails.length>1) {
      const row=stations(stroke,rails,edge);
      const solid=track(row,()=>[0,1])+track(row,p=>p.cut,true)+track(row,p=>p.score,true)+track(row,p=>[p.branch,p.branch+p.branchWidth],true)+grainWindows(row);
      layers=[{d:solid,fill:'#151517','fill-rule':'nonzero'}];
      const flank=track(row,p=>[1-p.flank,1]);
      const wash=track(row,p=>[p.centre,p.centre+p.glaze]);
      if(flank)layers.push({d:flank,fill:'#29282b'});
      if(wash)layers.push({d:wash,fill:'#29272a'});
    }
    cache.set(stroke,{rails,edge,layers});
    return layers;
  }
  function layers(strokes,edge=2.2) {
    const result=[];
    edge=clamp(Number(edge)||2.2,.3,12);
    for(const stroke of strokes) {
      for(const layer of print(stroke,edge)) {
        result.push(layer);
        if(stroke.mirror)result.push({...layer,transform:'translate(1000 0) scale(-1 1)'});
      }
    }
    return result;
  }
  globalThis.FoldBody={layers};
})();
