/* Two replayable studies, built from the same events as the drawing surface. */
(() => {
  'use strict';
  function mark(mode,width,amount,start,curves=[],edge=2.2) {
    const s=PenGesture(24,start,curves);
    s.brush={mode,width,edge,amount,grain:.72};
    return s;
  }
  function sweep(y) {
    const s=mark('fold',144,.08,[64,y+99,.06,1.22],[
      [184,y+48,306,y-30,428,y-26,1,.62],
      [614,y-18,743,y+24,936,y-80,.045,1.25]]);
    s.testStrip=true;
    return s;
  }
  const water = mark('water',151,.92,[395,173,.66,.3],[],2.4);
  const agate = mark('agate',157,.98,[284,453,.4,.7],[
    [348,420,401,412,489,425,.5,.42],[567,436,597,447,671,436,.4,.9]],2.28);
  const frost = mark('frost',211,.85,[454,781,.8,.51],[[444,756,435,709,404,599,.2,.95]],2.35);
  const frost2 = mark('frost',128,.71,[683,810,.8,.5],[[694,808,704,761,738,675,.26,.93]],1.7);
  globalThis.textureStudy={name:'Фактуры',strokes:[sweep(197),water,sweep(458),agate,sweep(826),frost,frost2]};
  // A crescent, a deflection and a deliberate flick. The sheet preserves
  // the original input times, including the acceleration of the last gesture.
  function jet(i) {
    const width=96;
    const points=Array.from({length:63},(_,k)=>{
      const u=k/62;
      const f=i===2?.33*u+.67*u**4:u;
      const offset=[144*Math.sin(f*Math.PI)*(.97-.41*f),
        f<.342 ? -138*f : -47.2+205*(f-.342)+7*Math.sin((f-.342)*14),-40*Math.sin(f*Math.PI)][i];
      return {x:[129,492,854][i]+offset,y:[184,136,205][i]+615*f,p:null,t:u*[798,656,465][i]};
    });
    return {points,flow:3,mirror:false,width:24,dropRadius:width*.43,
      brush:{mode:'blow',width,edge:3.6,amount:.93,grain:.72}};
  }
  globalThis.windStudy={name:'Ветер',strokes:[jet(0),jet(1),jet(2)]};
})();

// A single loaded stroke leaves its belly and both edges free for experiments.
(() => {
  const sweep=PenGesture(24,[802,252,.57,.69],[
    [630,102,332,168,237,290,.96,.58],
    [61,514,827,374,769,606,1,.54],
    [729,766,430,890,191,742,.24,3.2]
  ]);
  sweep.brush={mode:'flat',width:222,edge:2.9,amount:.93,grain:.72};
  globalThis.flatStudy={name:'Мазок',strokes:[sweep]};
})();
