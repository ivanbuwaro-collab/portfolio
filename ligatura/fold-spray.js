/* A folded nib releases small packets of ink when a wet turn snaps forward.
   All distances are in sheet coordinates; all times are pointer-event milliseconds. */
(() => {
  'use strict';
  const step = 6;
  const cache = new WeakMap();
  const limit = (x,lo=0,hi=1) => Math.min(hi,Math.max(lo,x));
  const mix = (a,b,t) => a+(b-a)*t;
  function smooth(a,b,x) {
    const t = limit((x-a)/(b-a));
    return t*t*(3-2*t);
  }
  function seedGenerator(x,y,s,terminal) {
    let n = Math.imul(Math.round(x*4),73856093) ^ Math.imul(Math.round(y*4),19349663) ^
      Math.imul(Math.round(s/step),83492791) ^ (terminal ? 0x7d33c921 : 0x25733621);
    return () => {
      n=(n+0x6d2b79f5)|0;
      let z=Math.imul(n ^ n>>>15,1|n);
      z^=z+Math.imul(z ^ z>>>7,61|z);
      return ((z ^ z>>>14)>>>0)/4294967296;
    };
  }

  // Anchor samples to the beginning. Adding another pointer event must never move
  // a drop already deposited in the middle of a stroke.
  function stations(raw) {
    const points=[];
    let previous, distance=0, next=step;
    for(const input of raw) {
      if(!Number.isFinite(input.x) || !Number.isFinite(input.y))continue;
      const span=previous ? Math.hypot(input.x-previous.x,input.y-previous.y) : 0;
      const t=Number.isFinite(input.t) ? Math.max(input.t,previous?.t ?? input.t) : (previous?.t ?? 0)+span*1.65;
      const p=Number.isFinite(input.p) ? limit(input.p) : .59;
      const point={x:input.x,y:input.y,t,p,s:distance+span};
      if(!previous)points.push(point);
      if(span>.001) {
        while(next<=point.s) {
          const u=(next-distance)/span;
          points.push({x:mix(previous.x,point.x,u),y:mix(previous.y,point.y,u),
            t:mix(previous.t,t,u),p:mix(previous.p,p,u),s:next});
          next+=step;
        }
      }
      distance=point.s; previous=point;
    }
    if(previous && distance-points.at(-1).s>.001)points.push(previous);
    return points;
  }
  function velocity(a,b) {
    const elapsed=b.t-a.t;
    return elapsed>0 ? Math.min(5,(b.s-a.s)/Math.max(3,elapsed)) : 0;
  }
  function tangent(a,b) {
    const dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy);
    return {x:dx/(length||1), y:dy/(length||1)};
  }
  function burst(points,i,speed,previousSpeed,terminal) {
    const p=points[i], a=points[Math.max(0,i-3)], b=points[Math.max(0,i-8)];
    const tip=tangent(a,p), incoming=tangent(b,a);
    const turn=incoming.x*tip.y-incoming.y*tip.x;
    const power=limit(.76*smooth(1.12,2.95,speed)+.24*smooth(.25,1.9,speed-previousSpeed));
    return {x:p.x,y:p.y,s:p.s,dx:tip.x,dy:tip.y,turn,power,terminal,load:Math.max(p.p,a.p,b.p)};
  }
  function diagnose(stroke) {
    const points=stations(stroke.points);
    const last=points.length-1, events=[];
    if(last<4 || points[last].s<28)return {events};
    let previousS=-Infinity;
    for(let i=8;i+4<last && points[last].s-points[i].s>127;i++) {
      if(points[i].s-previousS<178)continue;
      const prev=velocity(points[i-8],points[i-3]), now=velocity(points[i-1],points[i+3]);
      if(now<1.53 || prev>1.38 || now-prev<.64)continue;
      const ahead=tangent(points[i],points[i+3]), behind=tangent(points[i-8],points[i-2]);
      const turn=behind.x*ahead.y-behind.y*ahead.x;
      // A sharp bend slings liquid outside the corner. A stronger, straight
      // acceleration can also overcome the meniscus.
      if(Math.abs(turn)<.17 && now-prev<1.17)continue;
      const event=burst(points,i+2,now,prev,false);
      event.turn=turn;
      events.push(event);
      previousS=event.s;
    }
    const p=points[last], a=points[Math.max(0,last-5)];
    const speed=velocity(a,p);
    const liftTime=Number.isFinite(stroke.liftTime) ? stroke.liftTime : stroke.points.at(-1)?.t;
    const hold=Number.isFinite(liftTime) ? Math.max(0,liftTime-p.t) : 0;
    const lastDirection=tangent(a,p);
    const directness=Math.hypot(p.x-a.x,p.y-a.y)/(p.s-a.s || 1);
    // A held point, jitter, and a slow finish have no release impulse.
    let release;
    if(speed>1.18 && hold<105 && directness>.70 && p.s-previousS>115 &&
        (lastDirection.x || lastDirection.y)) {
      const earlier=velocity(points[Math.max(0,last-13)],a);
      release=burst(points,last,speed,earlier,true);
      release.power*=1-smooth(24,105,hold);
      if(release.power<.014)release=undefined;
    }
    return {events,release};
  }
  function packet(seed,width,event,spread,paths) {
    const random=seedGenerator(seed.x,seed.y,event.s,event.terminal);
    const {x,y,power,terminal}=event;
    const sizeFactor=limit(Math.sqrt(width/24),.54,1.64);
    const handed=Math.abs(event.turn)>.055 ? -Math.sign(event.turn) : random()<.5 ? -1 : 1;
    const deflection=handed*(terminal ? .035+.12*Math.abs(event.turn) : .32+.33*Math.abs(event.turn));
    const angle=Math.atan2(event.dy,event.dx)+deflection+(random()-.5)*.09;
    const ux=Math.cos(angle),uy=Math.sin(angle);
    const origin=terminal ? 0 : width*(.10+.16*event.load)*handed;
    const ox=x-uy*origin,oy=y+ux*origin;
    const length=(23+99*power)*(.19+.99*spread**.80)*(.90+.13*sizeFactor)*(.90+.22*random());
    const size=sizeFactor*(.48+.92*power)*(.25+1.04*Math.sqrt(spread))*smooth(0,.075,spread)*(.96+.20*event.load);
    const fan=(.12+.19*power)*(.83+.40*random());
    const center=.29+.26*random(), far=.72+.32*random();
    const nearSide=handed*(.25+.45*random()), farSide=-handed*(.18+.46*random());

    function place(along,side,radius,aspect,rotation,opacity,visibility=1) {
      const lateral=side*fan*length;
      const cx=ox+ux*along*length-uy*lateral,cy=oy+uy*along*length+ux*lateral;
      const a=angle+rotation, dx=Math.cos(a),dy=Math.sin(a);
      const r=radius*size*visibility, h=r*aspect;
      const bend=(random()-.5)*.29, skew=(random()-.5)*.25;
      function xy(al,ac) {
        const bow=aspect>2.8 ? handed*r*.62*(1-Math.min(1,Math.abs(al)/h)**2) : 0;
        const xx=cx+dx*al-dy*(ac+bow), yy=cy+dy*al+dx*(ac+bow);
        return Math.round(xx*100)/100+' '+Math.round(yy*100)/100;
      }
      // A high-speed deposit leaves a pinched tail and a round, heavier nose.
      // Four related cubic curves vary from a compact bead to a short dash.
      const stretch=smooth(1.05,2.4,aspect);
      const tail=-h*(.97+stretch*(.21+.28*random())), tip=h*(.88+.20*random());
      const landing=radius>1.8 && aspect<2.1;
      const impact=landing ? .18+.27*random() : 0;
      const rimChance=random();
      if(r<.055)return;
      function outline(m,offset) {
        const at=(al,ac)=>xy(al*m,ac*m+offset);
        return 'M'+at(tail,r*bend)+'C'+at(tail*(1.02-.47*stretch),r*(-.60+.30*stretch))+' '+at(-h*.33,-r*(1.04+skew))+' '+at(h*.22,-r)+
          'C'+at(h*.58,-r*(1.0+impact*.49))+' '+at(tip,-r*(.58-impact*.32))+' '+at(tip,r*skew)+
          'C'+at(tip,r*.66)+' '+at(h*.61,r*(1.05-impact*.32))+' '+at(h*.39,r*(.95+impact*.18))+
          'Q'+at(h*.29,r*(1+impact))+' '+at(h*.05,r*(.99+impact*.14))+
          'C'+at(-h*.30,r*.92)+' '+at(tail*(1.03-.34*stretch),r*(.52-.26*stretch+bend))+' '+at(tail,r*bend)+'Z';
      }
      const d=outline(1,0);
      if(r>2.65 && opacity===0 && rimChance<.36) {
        paths[1].push(d);
        paths[2].push(d+outline(.82,-r*.045));
      } else paths[opacity].push(d);
    }
    const cohesion=.46*spread+.54*power;
    place(.16+.075*random(),(random()-.5)*.57,.82+.56*random(),4.3+2.6*random(),handed*(.07+.13*random()),0);
    place(center,nearSide,2.45+1.15*random(),1.28+.76*random(),(random()-.5)*.42,0);
    place(far,farSide,1.27+1.09*random(),1.0+.45*random(),(random()-.5)*.43,0,smooth(.12,.33,cohesion));
    place(center+.045+.08*random(),nearSide+(random()-.5)*.85,.54+.50*random(),1.08+.68*random(),(random()-.5)*.58,0,smooth(.27,.44,cohesion));
    place(.22+.13*random(),-handed*(.42+.69*random()),.70+.64*random(),1.35+1.14*random(),handed*(.18+.36*random()),0,smooth(.43,.64,cohesion));
    for(let i=0;i<4;i++) {
      const along=i%2 ? center+(random()-.5)*.23 : far+(random()-.5)*.35;
      place(along,(random()-.5)*1.9,.26+.61*random(),1.0+.65*random(),(random()-.5)*.90,i%3===0 ? 1 : 0,limit(1.45+3*cohesion-i));
    }
  }
  function forStroke(stroke,amount,open) {
    const points=stroke.points, tail=points.at(-1);
    let saved=cache.get(stroke);
    if(!saved || saved.points!==points || saved.count!==points.length || saved.endX!==tail?.x ||
       saved.endY!==tail?.y || saved.time!==tail?.t || saved.pressure!==tail?.p || saved.lift!==stroke.liftTime) {
      saved={...diagnose(stroke),points,count:points.length,endX:tail?.x,endY:tail?.y,
        time:tail?.t,pressure:tail?.p,lift:stroke.liftTime};
      cache.set(stroke,saved);
    }
    if(saved.amount===amount && saved.open===open && saved.width===stroke.width && saved.mirror===stroke.mirror)return saved.layers;
    const paths=[[],[],[]], width=limit(Number(stroke.width)||24,1,180);
    const events=(!open && saved.release) ? [...saved.events,saved.release] : saved.events;
    for(const event of events)packet(points[0],width,event,amount,paths);
    const layers=[];
    for(let i=0;i<paths.length;i++) {
      if(!paths[i].length)continue;
      const path={d:paths[i].join(''),fill:'#19191b'};
      if(i===1)path.opacity=.69;
      if(i===2)path['fill-rule']='evenodd';
      layers.push(path);
      if(stroke.mirror)layers.push({...path,transform:'translate(1000 0) scale(-1 1)'});
    }
    Object.assign(saved,{layers,amount,open,width:stroke.width,mirror:stroke.mirror});
    return layers;
  }
  function layers(strokes,amount=.73,options={}) {
    amount=limit(Number(amount)||0);
    if(!amount)return [];
    return strokes.flatMap((stroke,i)=>forStroke(stroke,amount,!!options.openLast && i===strokes.length-1));
  }
  globalThis.FoldSpray={layers};
})();
