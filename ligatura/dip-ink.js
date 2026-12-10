/* A one-sided dip. Red and black share the nib, then part into fine strands
   as the red reservoir runs out. Every coloured deposit is vector ink. */
(() => {
  'use strict';
  const clamp = (x,lo=0,hi=1) => Math.min(hi,Math.max(lo,x));
  const mix = (a,b,t) => a+(b-a)*t;
  function smooth(a,b,x) {
    const t=clamp((x-a)/(b-a));
    return t*t*(3-2*t);
  }
  function hash(x,y,k) {
    let n=Math.imul(x,0x1f1f1f1f)^Math.imul(y,0x85ebca77)^Math.imul(k,0x27d4eb2d);
    n=Math.imul(n^(n>>>16),0x7feb352d);
    n=Math.imul(n^(n>>>15),0x846ca68b);
    return ((n^(n>>>16))>>>0)/4294967296;
  }
  function paper(x,y,scale,k) {
    x/=scale; y/=scale;
    const i=Math.floor(x),j=Math.floor(y);
    let u=x-i,v=y-j; u=u*u*(3-2*u); v=v*v*(3-2*v);
    return mix(mix(hash(i,j,k),hash(i+1,j,k),u),mix(hash(i,j+1,k),hash(i+1,j+1,k),u),v);
  }

  function blackInk(d,edge,grain) {
    if (!grain) return [{d,fill:'none',stroke:'#17171a','stroke-width':edge,filter:'none',
      'fill-rule':'evenodd','stroke-linejoin':'round','stroke-linecap':'round'}];
    const ink=InkGrain.render(d,edge,grain);
    return [{d:ink.veil, fill:'#17171a',opacity:.34},{d:ink.body, fill:'#17171a'},
      {d:ink.flecks, fill:'#17171a',opacity:.84}];
  }

  const round = x => Math.round(x*10)/10;
  const xy = p => round(p[0])+' '+round(p[1]);
  const mid = (a,b) => [mix(a[0],b[0],.5),mix(a[1],b[1],.5)];

  function spline(points,reverse) {
    if(points.length<3)return '';
    // Consistent winding keeps deposits joined when printed strokes overlap.
    let area=0;
    for(let i=0,j=points.length-1;i<points.length;j=i++)
      area+=points[j][0]*points[i][1]-points[i][0]*points[j][1];
    if(Math.abs(area)<.014) return '';
    if((area<0)!==reverse)points.reverse();
    const last=points.length-1;
    let path='M'+xy(mid(points[last],points[0]))+'Q'+xy(points[0])+' ';
    for(let i=0;i<points.length;i++){
      if(i)path+=i%17===0?'Q'+xy(points[i])+' ':'T';
      path+=xy(mid(points[i],points[(i+1)%points.length]));
    }
    return path+'Z';
  }

  function stripe(samples,range,hole) {
    const paths=[];
    let outer=[],inner=[];
    function end() {
      if(outer.length>1)paths.push(spline(outer.concat(inner.reverse()),hole));
      outer=[];inner=[];
    }
    function pair(s,a,b) {
      outer.push([s.x+s.nx*a,s.y+s.ny*a]);
      inner.push([s.x+s.nx*b,s.y+s.ny*b]);
    }
    let previous;
    for(const s of samples){
      const [a,b]=range(s);
      if(b-a>.025){
        if(!outer.length && previous)pair(previous,previous.tip,previous.tip);
        pair(s,a,b);
      }else if(outer.length){
        pair(s,(a+b)*.5,(a+b)*.5);
        end();
      }
      previous={x:s.x,y:s.y,nx:s.nx,ny:s.ny,tip:(a+b)*.5};
    }
    end();
    return paths.join('');
  }

  // Laminar mixing: the red bank is broad on a newly charged tine. Black
  // returns first through a few narrow channels, then takes over the edge.
  function deposit(point,edge,grain,continuous) {
    const q=point.charge, width=point.half*2;
    // On a hairline the tines nearly touch. Keep the red meniscus to
    // one side of the black edge, even at full charge on an upstroke.
    const fine=continuous ? 1-smooth(.4,edge*3.8,width) : 0;
    const shift=fine*(edge*.64+.37);
    const x=point.redX+point.nx*shift,y=point.redY+point.ny*shift;
    const patch=paper(x,y,74,149), curl=paper(x,y,24,171), tooth=paper(x,y,5,173);
    const irregular=grain*((patch-.5)*.49+(curl-.5)*.21+(tooth-.5)*.07);
    const lengthwise=smooth(.008,.90,q);
    const bank=width*(.58+.65*irregular)*lengthwise;
    const margin=(edge*.54+Math.min(width*.13,2))*Math.sqrt(q)*(1-.13*fine);
    const dry=1-smooth(.16,.91,q);
    const foot=-(edge*(.18+.43*curl)+Math.min(width,52)*(.08+.28*patch+.26*irregular)*grain)*smooth(.025,.65,q);
    const wet=foot+bank+margin;
    // Paper breaks in the thickest deposits form narrow, tapering islands.
    const split=mix(foot,wet,.52+.20*(patch-.5)+.095*(curl-.5));
    const gap=Math.min(bank*.11,1.05+edge*.43)*grain*smooth(2,12,bank)*
      smooth(.32,.68,patch+.47*(curl-.5));
    const s={x,y,nx:-point.nx,ny:-point.ny,q,patch,curl,tooth,dry,foot,wet,split,gap,grain};
    const sep=grain*((curl-.5)*.15+(tooth-.5)*.045);
    s.oxide=mix(foot,wet,clamp(.65+.26*q+irregular*.31,.42,.97));
    s.red=mix(foot,wet,clamp(smooth(.13,.74,q+sep)*(.92+irregular*.26)));
    s.fire=mix(foot,s.red,clamp(smooth(.37,.91,q-irregular*.22)*(.89+.13*(patch-.5))));
    s.bleach=mix(foot,wet,.80+.11*(patch-.5)+.08*(curl-.5));
    return s;
  }

  function cutBand(s,a,b) {
    const lo=clamp(s.split-s.gap,a,b), hi=clamp(s.split+s.gap,a,b);
    return [lo,hi];
  }
  function finger(s,at,weight) {
    const body=s.wet-s.foot;
    const location=mix(s.foot,s.wet,at);
    const width=weight*s.grain*smooth(3,14,body)*(.20+.062*body);
    return [location-width*.5,location+width*.5];
  }

  // Small unprinted paper pores and grain, placed in the local orientation of
  // the stroke. Four quadratic coordinates keep a 3000px print entirely vector.
  function fibre(s,x,y,tangent,length,width,reverse) {
    const tx=-s.ny*length+s.nx*tangent, ty=s.nx*length+s.ny*tangent;
    const nx=s.nx*width*(reverse?-1:1),ny=s.ny*width*(reverse?-1:1);
    const a=xy([x-tx,y-ty]), b=xy([x+tx,y+ty]);
    return 'M'+a+'Q'+xy([x+nx-tx*.15,y+ny-ty*.15])+' '+b+'Q'+xy([x-nx+tx*.21,y-ny+ty*.21])+' '+a+'Z';
  }
  function paperGrain(samples,grain,collection,holes) {
    if(!grain)return;
    for(let i=1;i<samples.length;i++){
      const s=samples[i],a=samples[i-1];
      const width=s.wet-s.foot;
      if(width<1.6 || s.q<.065)continue;
      const len=Math.hypot(s.x-a.x,s.y-a.y);
      const ix=Math.floor((s.x+a.x)*4),iy=Math.floor((s.y+a.y)*4);
      const density=.28+.64*s.patch+.24*s.tooth;
      const count=Math.min(13,Math.floor(width*Math.min(6,len)*density*grain/5.5+hash(ix,iy,197)));
      for(let j=0;j<count;j++){
        const seed=211+j*17, t=hash(ix,iy,seed), u=.055+.885*hash(ix,iy,seed+1);
        const midline=mix(s.foot,s.wet,u);
        if(Math.abs(midline-s.split)<s.gap+.15)continue;
        const x=mix(a.x,s.x,t)+s.nx*midline,y=mix(a.y,s.y,t)+s.ny*midline;
        const roll=hash(ix,iy,seed+4), radius=.27+1.31*hash(ix,iy,seed+2)**2;
        const halfWidth=.15+.36*hash(ix,iy,seed+3)**2;
        const tilt=radius*(hash(ix,iy,seed+5)-.5)*.8;
        if(roll<.22 && midline>s.foot+halfWidth+.28){
          const mark=fibre(s,x,y,tilt,radius,halfWidth*1.52,true);
          for(const [key,limit] of [['wash',s.wet],['base',s.oxide],['oxide',s.red],['red',s.fire]]){
            if(midline+halfWidth+.4<limit)holes[key].push(mark);
          }
        }else{
          const key=roll<.52?'earth':'grain';
          collection[key].push(fibre(s,x,y,tilt,radius,halfWidth*1.95,false));
        }
      }
    }
  }

  function colouredStroke(run,edge,grain,collection,continuous) {
    if(run.length<2)return;
    const samples=run.map(p=>deposit(p,edge,grain,continuous));
    const pores={wash:[],base:[],oxide:[],red:[]};
    paperGrain(samples,grain,collection,pores);
    function paint(key,range,pierce=true) {
      const positive=stripe(samples,range,false);
      if(!positive)return;
      const holes=pierce?stripe(samples,s=>cutBand(s,...range(s)),true):'';
      collection[key].push(positive+holes+(pores[key]?.join('') || ''));
    }
    paint('wash',s=>[s.foot,s.wet]);
    paint('base',s=>[s.foot,s.oxide]);
    paint('oxide',s=>[s.foot,s.red]);
    paint('red',s=>[s.foot,s.fire]);
    paint('gold',s=>finger(s,.19+.22*s.curl-.11*s.patch,
      1.48*smooth(.41,.85,s.patch+.36*(s.tooth-.5))*smooth(.38,.8,s.q)));
    paint('umber',s=>finger(s,.14+.14*s.dry+.12*(s.curl-.5),
      (.32+.98*s.dry)*smooth(.19,.71,s.patch+.52*(s.curl-.5))));
    paint('silt',s=>finger(s,.63+.15*(s.patch-.5)+.21*(s.curl-.5),
      (.22+.72*s.dry)*smooth(.27,.75,s.curl+.23*(s.tooth-.5))));
    paint('silt',s=>finger(s,.84+.09*(s.curl-.5),
      s.q*.58*smooth(.42,.71,s.patch)));
  }

  function printedLip(ring,edge,grain,field,collection) {
    const samples=InkGrain.rail(ring,edge,grain).map(p=>{
      const q=field(p.x,p.y);
      const rng=paper(p.x,p.y,25,113);
      const lo=(p.b[0]-p.x)*p.nx+(p.b[1]-p.y)*p.ny;
      const hi=(p.a[0]-p.x)*p.nx+(p.a[1]-p.y)*p.ny;
      // Preserve the actual pressure-sensitive, fractured lip of the black nib.
      const foot=mix(lo,hi,.12+grain*(rng-.5)*.18);
      const wet=mix(foot,hi,smooth(.012,.43,q));
      const red=mix(foot,wet,smooth(.17,.79,q+(rng-.5)*.09));
      const fire=mix(foot,red,smooth(.42,.96,q-(rng-.5)*.09));
      return {x:p.x,y:p.y,nx:p.nx,ny:p.ny,foot,wet,red,fire};
    });
    samples.push(samples[0]);
    for(const [key,limit] of [['base','wet'],['oxide','red'],['red','fire']]){
      const path=stripe(samples,s=>[s.foot,s[limit]],false);
      if(path)collection[key].push(path);
    }
  }

  const colours={wash:['#d45547',.39],base:['#73313c',.97],oxide:['#bc3c33',.98],
    red:['#ed3c1e',.99],gold:['#ffb45a',.78],umber:['#552736',.78],silt:['#9f332b',.72],
    earth:['#70332e',.31],grain:['#f9aa82',.48]};
  function material(d,edge,field,grain,base) {
    if(field.hasColor===false)return base;
    const paths=Object.fromEntries(Object.keys(colours).map(k=>[k,[]]));
    for(const run of field.runs||[])colouredStroke(run,edge,grain,paths,field.continuous);
    // The full-length stripe already carries all its own pigment. The
    // outline is still needed by the drying pen and untextured dots.
    if(!field.continuous || (!grain && field.runs.some(run=>run.length===1))) {
      for(const ring of InkGrain.readRings(d))printedLip(ring,edge,grain,field,paths);
    }
    for(const [key,marks] of Object.entries(paths)){
      if(marks.length) {
        const [fill,opacity]=colours[key];
        base.push({d:marks.join(''),fill,opacity,'fill-rule':'nonzero'});
      }
    }
    return base;
  }

  let previous;
  function layers(d,edge=2.2,amount=1,field,baseGrain=.72) {
    edge=clamp(Number(edge)||2.2,.1,15); baseGrain=clamp(Number(baseGrain)||0);
    if(previous && previous.d===d && previous.edge===edge && previous.amount===amount &&
       previous.field===field && previous.baseGrain===baseGrain)return previous.result;
    const base=blackInk(d,edge,baseGrain);
    if (field?.strokes) base.push(...Tines.print(field.strokes,edge,baseGrain,'dip',field));
    const result=d && amount>0 && field ? material(d,edge,field,baseGrain,base) : base;
    previous={d,edge,amount,field,baseGrain,result};
    return result;
  }
  globalThis.DipInk={layers};
})();
