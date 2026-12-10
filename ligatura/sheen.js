/* Two dyes separate on a flexible nib. Thin film follows the wet lip and
   concentrated copper settles where a turn or a slow hand feeds the nib. */
(() => {
  'use strict';
  const clamp = (x,lo,hi) => Math.max(lo,Math.min(hi,x));
  const colors=['#0b121e','#102f45','#086773','#10aba6','#93ffdc',
                '#521e39','#9a2245','#de5132','#ffa759','#fff5ca',
                '#0b121e','#0b121e','#f6bf6a'];
  function smooth(lo,hi,value) {
    const t=clamp((value-lo)/(hi-lo),0,1);
    return t*t*(3-2*t);
  }
  const rounded=n=>Math.round(n*10)/10;
  // Keep the vector export light without making the hand-drawn tide lines angular.
  function polyline(points) {
    if(points.length<3) return points.map(p=>rounded(p[0])+' '+rounded(p[1])).join(' ');
    const keep=new Uint8Array(points.length), end=points.length-1;
    keep[0]=keep[end]=1;
    const pending=[[0,end]];
    while(pending.length) {
      const [a,b]=pending.pop(), start=points[a], stop=points[b];
      const dx=stop[0]-start[0], dy=stop[1]-start[1], length2=dx*dx+dy*dy;
      let distance=.0225,index=-1;
      for(let j=a+1;j<b;j++) {
        const x=points[j][0]-start[0], y=points[j][1]-start[1];
        const t=length2 ? clamp((x*dx+y*dy)/length2,0,1) : 0;
        const dd=(x-t*dx)**2+(y-t*dy)**2;
        if(dd>distance) {distance=dd;index=j;}
      }
      if(index!==-1) {keep[index]=1;pending.push([a,index],[index,b]);}
    }
    const output=[];
    for(let i=0;i<points.length;i++) if(keep[i]) output.push(rounded(points[i][0])+' '+rounded(points[i][1]));
    return output.join(' ');
  }
  // A ribbon can disappear and reform. Join each island at its own tapered
  // ends, without drawing chords across gaps or doubling the stroke tip.
  function strip(samples,band) {
    const paths=[];
    let first=[],back=[];
    function vertex(p,off) { return [p.x+p.nx*off,p.y+p.ny*off]; }
    function close() {
      if(first.length>1) paths.push('M'+polyline(first)+' '+polyline(back.reverse())+'Z');
      first=[]; back=[];
    }
    for(let i=0;i<samples.length;i++) {
      const p=samples[i], [lo,hi]=p.bands[band];
      if(hi-lo<.1) {
        if(first.length) { first.push(vertex(p,(lo+hi)/2)); close(); }
      } else {
        if(!first.length && i) {
          const prev=samples[i-1], ends=prev.bands[band];
          first.push(vertex(prev,(ends[0]+ends[1])/2));
        }
        first.push(vertex(p,lo)); back.push(vertex(p,hi));
      }
    }
    close();
    return paths.join('');
  }

  function hash(i) {
    let n=Math.imul(i ^ (i>>>16),0x7feb352d);
    n=Math.imul(n ^ (n>>>15),0x846ca68b);
    return ((n ^ (n>>>16))>>>0)/4294967296;
  }
  function grain(x) {
    const i=Math.floor(x);
    return hash(i)+(hash(i+1)-hash(i))*smooth(0,1,x-i);
  }

  // Small angular glints gather into streaks of dry pigment, with a little
  // fallout on the paper near a broken bank. Sample by arc length, not frame.
  function particles(samples,phase,amount) {
    let shade='',spark='',spray='';
    const seed=Math.round(phase*10383);
    const length=samples.at(-1).s;
    for(let i=1,s=1.7;s<length;i++,s+=2.7) {
      const p=samples[Math.round(s*(samples.length-1)/length)];
      const [left,right]=p.bands[0], w=right-left;
      if(w<3)continue;
      const random=n=>hash(seed+n+613*i);
      const hot=random(0)<p.copper;
      const [a,b]=p.bands[hot?5:1];
      const flank=hot?-1:1;
      const oval=(off,r,l)=>{
        const x=p.x+p.nx*off,y=p.y+p.ny*off;
        const at=(u,v)=>rounded(x+p.nx*u+p.ny*v)+' '+rounded(y+p.ny*u-p.nx*v);
        return 'M'+at(-r,0)+'Q'+at(-r*.5,l)+' '+at(r,l*.61)+'L'+at(r*.72,-l*.73)+' '+at(0,-l)+'Z';
      };
      if(random(1)<(b-a)/w*1.35*amount) {
        const mid=a+(b-a)*random(2);
        const r=(.26+.84*random(3)**3)*Math.min(1.4,w/19);
        const chip=oval(mid,r,r*(1+random(4)*2.7));
        if(random(5)<.48) shade+=chip;
        else spark+=chip;
      }
      if(random(6)<amount*.24*p.swell) {
        const bank=hot?left:right;
        const gap=w*(.08+.89*random(7)**3);
        const r=.42+Math.min(1.8,w*.064)*random(8)**2;
        spray+=oval(bank+flank*gap,r,r*(1+random(9)*.86));
        if(r>1.17) spark+=oval(bank+flank*gap-r*.42,r*.28,r*.73);
      }
    }
    return [[shade,'#09121c',.81],[spray,'#0e1924',1],[spark,'#ffe7b0',.97]]
      .flatMap(([d,fill,opacity])=>d?[{d,fill,opacity}]:[]);
  }

  function ribbons(stroke,rails,edge,amount) {
    const points=Nib.sampleStroke(stroke.points), end=rails.length-1, length=rails[end].s;
    const phase=rails[0].x*.031+rails[0].y*.017;
    const scale=clamp((Number(stroke.width)||24)/24,.26,3);
    const samples=rails.map(({x,y,nx,ny,half,s},i)=>{
      const j=Math.max(0,i-4),k=Math.min(end,i+4);
      const a=rails[j],b=rails[k],dt=points[k].t-points[j].t;
      const speed=dt>0 ? (b.s-a.s)/dt : 1;
      const wet=1/(1+.87*speed);
      const bend=a.nx*b.ny-a.ny*b.nx;
      const turn=smooth(.015,.38,Math.abs(bend));
      // Distances are measured from pen-down, never as a fraction of total
      // length. Accelerating at the tip can't move a flash up a finished stem.
      const drift=Math.sin(phase+s*.0095+.7*ny);
      const flash=Math.sin(s*.023+phase+1.7*drift+.6*nx);
      const veins=grain(s/31+phase*377)-.5;
      const fine=(grain(s/12+phase*921)-.5)*1.82+1.35*veins;
      const tooth=(grain(s/4.5+phase*3137)-.5)*.82;
      const film=.52*flash+.31*(nx*.86-ny*.51)+.17*drift+.22*turn+.19*veins;
      const copper=smooth(-.38,.56,film+.75*(wet-.47))*(.3+.95*wet);
      const sea=smooth(-.46,.44,-film+.17*drift+.13)*(1-.66*copper);
      const bright=smooth(.28,.77,film+.42*(wet-.46)+.06*fine);
      const shine=smooth(.23,.78,-film+.17*drift+.06*fine);
      const tip=Math.sin(Math.min(1,Math.min(s,length-s)/Math.min(18,length*.31))*Math.PI/2);
      const shoulder=(.86+.27*wet+.16*turn)*half;
      const cap=1-.67*smooth(.18,1.4,1-a.nx*b.nx-a.ny*b.ny);
      const r=(shoulder+tip*(edge*.45+Math.sqrt(scale)*(1.1+wet*1.7)))*cap;
      const tide=amount*(.78+.27*wet);
      const swell=smooth(.22,.73,Math.abs(film)+.47*(wet-.46)+.23*veins)*cap;
      const torn=swell*(.67+.53*veins+.22*tooth);
      const seam=smooth(-.1,.86,drift+.24*veins);
      const left=-r*(1+tide*(.28*copper+.22*bright+.056*fine+.36*torn*copper));
      const right=r*(1+tide*(.36*sea+.22*shine-.042*fine+.38*torn*sea));
      const width=right-left;
      const bands=[[left,right]];
      if(amount) {
        // A pool of turquoise curls in from one bank. Copper skims the
        // opposite edge, crossing the midline only on its brightest folds.
        const lip=right-width*(.071+.026*drift+.044*veins+.016*tooth+.12*shine*seam);
        const depth=width*sea*(.41+.19*shine+.08*fine+.027*tooth);
        const gleam=lip-depth*(.27+.11*drift+.09*fine+.038*tooth);
        const hot=left+width*(.078+.036*drift+.018*flash+.034*tooth+.22*bright*(1-seam));
        const span=width*copper*(.44+.16*bright+.06*fine+.039*tooth);
        const peak=hot+span*(.23+.081*drift+.08*fine+.047*tooth);
        const warm=copper>sea;
        // The two banks can trade places. Ease their lifted filaments back
        // into the dark rim first so a change of bank never cuts across ink.
        const side=smooth(-.3,.3,film)*2-1;
        const lift=smooth(.31,.93,Math.abs(film)+.29*(wet-.47)+.08*veins)*cap;
        const whisker=side*r*(1+tide*(lift*1.37-.07+.12*veins+.032*fine));
        const size=r*tide*lift*(.12+.08*veins+.085*tooth);
        const crack=warm?peak+span*(.36+.22*veins):gleam-depth*(.38+.24*veins);
        const rad=(warm?span:depth)*(.026+.053*tooth)*swell*smooth(.23,.42,Math.abs(film));
        const pearl=smooth(-.19,.42,.28*fine+.63*tooth+.17);
        bands.push([lip-depth,lip],
          [lip-depth*.72,lip-depth*.055],
          [gleam-depth*(.11+.17*shine),gleam+depth*.085],
          [gleam-depth*.11*shine*pearl,gleam+depth*.064*shine*pearl],
          [hot,hot+span],[hot+.045*span,hot+.77*span],
          [peak-.083*span,peak+span*(.16+.19*bright)],
          [peak-.043*span,peak+span*(.025+.13*bright)],
          [peak-.056*span*bright*pearl,peak+.12*span*bright*pearl],
          [crack-rad,crack+rad],[whisker-size,whisker+size],
          [whisker-size*.48*pearl,whisker+size*.18*pearl]);
      }
      return {x,y,nx,ny,s,bands,copper,swell};
    });
    const intensity=Number(Math.sqrt(amount).toFixed(3));
    // Lay the split filament behind the nib before colouring the wet surface.
    const order=amount ? [11,12,0,1,2,3,4,5,6,7,8,9,10] : [0];
    const paths=order.flatMap(i=>{
      const d=strip(samples,i);
      return d ? [{d,fill:colors[i],opacity:i ? intensity : 1}] : [];
    });
    return amount ? paths.concat(particles(samples,phase,amount)) : paths;
  }

  const cache=new WeakMap();
  function layers(d,edge,amount,field) {
    edge=clamp(Number(edge)||2.2,.1,15); amount=clamp(Number(amount)||0,0,1);
    if(!field?.strokes) return d ? [{d,fill:colors[0],'fill-rule':'evenodd',stroke:colors[0],'stroke-width':edge}] : [];
    const output=[];
    for(const stroke of field.strokes) {
      const rails=Nib.railSamples(stroke);
      if(!rails.length) continue;
      let paths;
      const tap=rails.length===1 || rails.at(-1).s<3;
      if(tap) {
        const {x,y}=rails[0];
        if(stroke.pools?.some(p=>p?.index===0 && p.strength>0)) continue;
        paths=InkPools.layers([{x,y,angle:-Math.PI/3,index:0,strength:0,tap:true}],edge,amount);
      } else {
        const item=cache.get(rails);
        if(item && item.edge===edge && item.amount===amount) paths=item.paths;
        else {
          paths=ribbons(stroke,rails,edge,amount);
          cache.set(rails,{edge,amount,paths});
        }
      }
      output.push(...paths);
      if(stroke.mirror && (!tap || Math.abs(rails[0].x-500)>.25)) {
        for(const path of paths) output.push({...path,transform:'translate(1000 0) scale(-1 1)'});
      }
    }
    return output;
  }
  globalThis.SheenInk={layers,defs:''};
})();
