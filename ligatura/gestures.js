/* Working examples. The same timed gesture can be compared across nibs.
   A surface tool needs real ink in the right place, just like on the sheet. */
(() => {
  'use strict';
  const pen=PenGesture;
  const studies={};
  function add(medium,name,strokes) { studies[medium]={medium,name,strokes}; }
  function dot(x,y,w=24) { return pen(w,[x,y,.73,.28],[]); }
  function gesture(m) {
    const k=m==='coral' ? 18 : m==='monotype' ? 23 : 44;
    const loop=pen(k,[97,477,.025,1.84],[
      [274,405,449,135,653,180,.7,.51],
      [880,235,661,569,403,595,.94,.32],
      [232,612,363,363,667,448,.48,.97],
      [772,479,845,486,904,365,.02,2.68]
    ]);
    const arc=pen(k*.83,[787,312,.035,1.35],[
      [680,397,627,644,480,740,.93,.39],
      [367,811,249,825,150,745,.04,2.9]
    ]);
    const spot=dot(253,239,k*.96);
    if(m==='chrome'||m==='sheen') {
      spot.pools=[{x:253,y:239,index:0,strength:.48,angle:-.63}];
      spot.liftTime=820;
    }
    if(m==='washi')spot.liftTime=620;
    return [loop,arc,spot];
  }
  for (const m of ['ink','dry','washi','sheen','chrome','monotype','coral'])
    add(m,'Петля',gesture(m));
  add('fold',foldStudy.name,foldStudy.strokes);
  add('dip',dipStudy.name,dipStudy.strokes);
  add('viscous','Натяжение',[
    pen(36,[835,159,.02,1.32],[
      [617,171,313,341,249,561,.94,.36],
      [183,797,542,852,792,543,.04,1.19]]),
    pen(28,[140,487,.04,1.42],[
      [296,302,693,235,660,458,.89,.44],
      [641,606,363,800,232,865,.025,1.87]]),
    dot(515,516,21)
  ]);
  function bed(width=111) {
    const s=pen(24,[93,567,.025,1.47],[
      [268,430,442,434,543,497,1,.33],
      [691,588,731,700,914,420,.025,1.43]]);
    s.brush={mode:'fold',width,amount:.05,edge:2.3,grain:.72};
    return s;
  }
  function stony(x,y,w) { const s=dot(x,y,w);s.reservoir=true;return s; }
  add('scrape','Насечки',[bed(144),
    pen(33,[481,354,.32,.4],[[483,505,342,628,156,729,.8,2.85]]),
    pen(21,[624,643,.3,.68],[[656,514,685,461,755,265,.72,2.37]])]);
  add('water','Размыв',[bed(144),dot(448,461,32),
    pen(20,[628,552,.45,.54],[[674,585,706,615,717,664,.3,.77]]),
    stony(633,286,18),stony(714,246,7)]);
  add('agate','Срез',[bed(144),
    pen(30,[308,461,.67,.74],[[367,442,450,449,492,473,.7,.4],
      [543,498,621,551,651,558,.4,.64]]),stony(700,324,17)]);
  add('frost','Кристаллы',[bed(34),
    pen(27,[419,457,.65,.52],[[429,428,474,360,502,273,.2,1.32]]),
    pen(20,[696,594,.63,.39],[[715,562,770,477,776,425,.35,.91]]),
    pen(14,[543,497,.71,.7],[[537,514,492,556,469,633,.35,.62]]),
    stony(235,695,14)]);
  globalThis.materialStudies=studies;
})();
