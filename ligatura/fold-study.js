/* Pen gestures for the folded nib. */
(() => {
  'use strict';
  const strokes = [
    // Far wing, its secondaries, and the narrow outer vane.
    PenGesture(93,[206,192,.025,.74],[
      [288,174,401,180,478,212,.72,.54],
      [557,236,617,303,631,370,1,.32],
      [637,405,622,440,592,470,.045,.84]
    ]),
    PenGesture(49,[293,226,.04,.65],[
      [377,220,465,258,531,300,.67,.59],
      [593,338,615,381,601,431,.08,.7]
    ]),
    PenGesture(27,[344,187,.03,.65],[
      [420,167,536,203,586,258,.8,.62],
      [631,302,636,337,627,376,.03,.62]
    ]),
    // The near wing loads slowly at the shoulder, then flicks out at its tip.
    PenGesture(91,[657,342,.035,.77],[
      [655,386,668,456,648,516,.96,.38],
      [632,586,595,660,545,717,.82,.46],
      [507,769,440,805,388,850,.012,2.85]
    ]),
    PenGesture(37,[640,397,.04,.7],[
      [662,465,655,553,618,632,.62,.58],
      [597,671,572,704,551,719,.04,.83]
    ]),
    PenGesture(51,[624,460,.18,.65],[
      [623,535,599,603,557,654,.61,.53],
      [530,684,517,714,485,732,.035,.68]
    ]),
    // Fork and breast, followed by two short strokes for the crown and bill.
    PenGesture(48,[577,453,.09,.63],[
      [546,480,531,501,506,522,.91,.46],
      [473,550,438,568,409,595,.012,.92]
    ]),
    PenGesture(136,[720,286,.18,.6],[
      [703,298,690,312,680,331,.79,.53],
      [658,363,635,396,599,437,1,.4],
      [580,458,550,486,534,512,.56,.58],
      [511,549,485,611,464,655,.012,.94]
    ]),
    PenGesture(59,[660,357,.03,.62],[
      [664,326,676,288,695,279,.66,.47],
      [702,273,711,271,721,277,.83,.4],
      [728,278,738,268,742,264,.025,.78]
    ]),
    PenGesture(74,[742,264,.04,.62],[
      [736,271,729,279,727,282,.71,.46],
      [722,289,713,288,710,292,.78,.46],
      [709,295,710,299,708,303,.68,.46],
      [699,318,688,334,673,346,.035,.76]
    ])
  ];
  // These two impressions share a pressure curve. Only the release timing changes.
  const slow = PenGesture(65, [128,363,.14,.30], [
    [200,279,256,261,313,320,.74,.30],
    [356,364,396,432,465,421,.91,.30],
    [535,410,626,322,757,294,.05,.30]
  ]);
  const distances = slow.points.map((point, i, points) => i === 0 ? 0 :
    Math.hypot(point.x - points[i-1].x, point.y - points[i-1].y));
  const length = distances.reduce((sum, distance) => sum + distance, 0);
  let travelled = 0;
  let elapsed = 0;
  const fast = {...slow, points:slow.points.map((point, i) => {
    travelled += distances[i];
    const u = Math.max(0, Math.min(1, (travelled / length - .57) / .24));
    const speed = .30 + 2.30 * u * u * (3 - 2*u);
    elapsed += distances[i] / speed;
    return {...point, y:point.y + 294, t:elapsed};
  })};
  slow.liftTime = slow.points.at(-1).t + 3;
  fast.liftTime = fast.points.at(-1).t + 3;

  globalThis.foldStudy = {name:'Стриж',strokes};
  globalThis.foldSpeedStudy = {name:'Два росчерка', strokes:[slow, fast]};
})();
