(() => {
  'use strict';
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
