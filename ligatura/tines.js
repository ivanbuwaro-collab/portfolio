/* A split nib carries a heavier bead on one tine. Preserve the white
   channel, especially on the return stroke. The centre line and its
   time samples are shared with the outline, replay and red reservoir. */
(() => {
  'use strict';
  const clamp = x=>Math.max(0,Math.min(1,x));
  const fmt = n=>Math.round(n*10)/10;
  function smooth(x) { x=clamp(x); return x*x*(3-2*x); }
  function random(i) {
    i=Math.imul(i^i>>>16,0x7feb352d);
    i=Math.imul(i^i>>>15,0x846ca68b);
    return ((i^i>>>16)>>>0)/4294967296;
  }
  function field(seed,t) {
    const i=Math.floor(t), f=smooth(t-i);
    return random(seed+i)*(1-f)+random(seed+i+1)*f;
  }
  const at=(p,t)=>fmt(p.x+p.nx*t)+' '+fmt(p.y+p.ny*t);
  // Close each strand where it breaks, including short intermittent fibres.
  function band(row,limits) {
    const left=[],right=[],pieces=[];
    function close() {
      if (left.length>=2) pieces.push('M'+left.join(' ')+' '+right.reverse().join(' ')+'Z');
      left.length=right.length=0;
    }
    for (const p of row) {
      const [a,b] = limits(p);
      if (b-a < .07) {
        if (left.length) { left.push(at(p,a)); close(); }
        continue;
      }
      left.push(at(p,a)); right.push(at(p,b));
    }
    close();
    return pieces.join('');
  }
  function stamp(p,r,seed,dry,charge) {
    const a=-.32-random(seed)*.5, ca=Math.cos(a), sa=Math.sin(a);
    const xy=(u,v)=>fmt(p.x+r*(u*ca-v*sa))+' '+fmt(p.y+r*(u*sa+v*ca));
    const out=[];
    if (dry) {
      let ink='',dust='';
      for (let i=0;i<16;i++) {
        const v=i/11-.66;
        const x=Math.sqrt(1-v*v)*(.58+.88*random(seed+i)), y=.7+.65*random(seed-i);
        const d='M'+xy(-y,v)+'Q'+xy(.17,v-.14)+' '+xy(x,v-.06)+'L'+xy(x-.21,v+.03)+'Q'+xy(-.1,v+.02)+' '+xy(-y+.01,v+.09)+'Z';
        if(i%3===0) dust+=d; else ink+=d;
      }
      return [{d:dust,fill:'#6b6760',opacity:.58},{d:ink,fill:'#252422'}];
    }
    const start=xy(-1.29,.06);
    out.push({d:'M'+start+'C'+xy(-.91,-.8)+' '+xy(.25,-.83)+' '+xy(1.35,-.45)+'Q'+xy(1.16,-.11)+' '+xy(.74,.33)+'C'+xy(.13,.86)+' '+xy(-1.23,.79)+' '+start+'Z',fill:'#141418'});
    if (charge>.02) {
      const wet=.18+.48*charge;
      out.push({d:'M'+xy(-1.26,.06)+'Q'+xy(-.65,-.87)+' '+xy(1.28,-.45)+'C'+xy(.63,-.53+wet)+' '+xy(-.33,-.49+wet)+' '+xy(-1.26,.06)+'Z',fill:charge>.4?'#e04327':'#882124'});
    }
    out.push({d:'M'+xy(-.91,.27)+'Q'+xy(-.3,.71)+' '+xy(.71,.23)+'Q'+xy(-.49,.54)+' '+xy(-.91,.27)+'Z',fill:'#77716a',opacity:.72});
    return out;
  }
  function print(strokes,edge,amount,mode,load) {
    if(!amount || !strokes?.length) return [];
    const result=[], dry=mode==='dry', dual=mode==='dip';
    for (const stroke of strokes) {
      const rails=Nib.railSamples(stroke);
      if(!rails.length)continue;
      const first=rails[0], seed=Math.round(first.x*7)*371+Math.round(first.y*3);
      function add(list) {
        for(const layer of list) if(layer.d) {
          result.push(layer);
          if(stroke.mirror) result.push({...layer,transform:'translate(1000 0) scale(-1 1)'});
        }
      }
      if(rails.length===1) {
        const charge=load ? load(first.x-first.half,first.y) : 0;
        add(stamp(first,first.half*(1.38+1.86*amount)+edge,seed,dry,charge));
        continue;
      }
      const len=rails.at(-1).s, width=stroke.width;
      const row=rails.map((p,i)=>{
        const a=rails[Math.max(0,i-3)], b=rails[Math.min(i+3,rails.length-1)];
        const bend=smooth(4*Math.abs(a.nx*b.ny-a.ny*b.nx));
        const wet=1/(1+1.26*p.speed), tip=smooth(Math.min(p.s,len-p.s)/Math.min(len*.3,25));
        const wide=field(seed,p.s/112), grain=field(seed+128,p.s/19), tooth=field(seed+342,p.s/4.2);
        const open=clamp(p.half*2/width);
        const weight=amount*(.13+.81*wet+.25*bend+.46*wide+.12*grain);
        const w=p.half*2, base=-p.half;
        const margin=tip*(.28*edge+Math.sqrt(width)*(.16+.91*bend+.36*wet)*(.36+wide+.14*tooth))*amount;
        const reach=w*clamp(weight*(.52+.38*open+.27*bend));
        const start=base-margin, end=base+reach;
        return {...p,start,end,w,base,wide,grain,tooth,wet,tip,bend};
      });
      if (dry) {
        const shafts=[],dust=[];
        const n=Math.min(17,Math.max(6,Math.round(width/3)+3));
        for(let j=0;j<n;j++) {
          const t=(j+.25)/n, id=seed+723*j;
          const strand=band(row,p=>{
            const streak=field(id,p.s/(20+65*random(id+65)));
            const wick=field(id+117,p.s/7);
            const wet=smooth((p.wet*.68+.62*streak+.33*wick-.61+.23*p.bend)*2.8);
            const offset=p.base+(t-.24*(1-t)+.11*(p.wide-.5)+.08*(streak-.5))*p.w;
            const r=(.24+.45*edge+Math.min(2,p.w/n)*.76)*wet*amount*p.tip*(.38+random(id+7));
            return [offset,offset+r];
          });
          if(j%3===1) dust.push(strand); else shafts.push(strand);
        }
        add([{d:dust.join(''),fill:'#625c55',opacity:.64},{d:shafts.join(''),fill:'#242321',opacity:.94}]);
      } else {
        const split=p=>p.start+(p.end-p.start)*(.66+.14*p.wide-.13*p.grain);
        const gap=p=>smooth((p.grain+.38*p.tooth-.41)*2.3)*.082*(p.end-p.start);
        const black=band(row,p=>[p.start,split(p)])+band(row,p=>[split(p)+gap(p),p.end]);
        const edgeInk=band(row,p=>[p.half-p.w*amount*(.04+.18*p.bend+.18*p.grain)*p.wet,p.half+p.tip*.25*edge]);
        const glint=band(row,p=>{
          const a=p.start+.13*(p.end-p.start);
          return [a,a+(p.end-p.start)*.07*smooth(3*(p.wide+.23*p.grain-.49))];
        });
        add([{d:black+(dual?'':edgeInk),fill:'#17171a'},{d:glint,fill:'#645e57',opacity:.65}]);
      }
    }
    return result;
  }
  globalThis.Tines={print};
})();
