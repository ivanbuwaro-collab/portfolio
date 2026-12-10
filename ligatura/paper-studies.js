/* Pen movements for comparing paper on a letter and a botanical drawing. */
(() => {
  'use strict';

  // Each anchor records the nib pressure and travelling speed in paper units/ms.
  function gesture(width, start, curves) {
    const [x, y, p, initialSpeed] = start;
    const points = [{x, y, p, t: 0}];
    let speed = initialSpeed;
    for (const [ax, ay, bx, by, ex, ey, endPressure, endSpeed] of curves) {
      const from = points[points.length - 1];
      const hullLength = Math.hypot(ax-from.x, ay-from.y) + Math.hypot(bx-ax, by-ay) + Math.hypot(ex-bx, ey-by);
      const steps = Math.max(4, Math.ceil(hullLength/5));
      for (let i=1; i<=steps; i++) {
        const u = i/steps, v = 1-u, ease = u*u*(3-2*u);
        const x = v*v*v*from.x + 3*v*v*u*ax + 3*v*u*u*bx + u*u*u*ex;
        const y = v*v*v*from.y + 3*v*v*u*ay + 3*v*u*u*by + u*u*u*ey;
        const previous = points[points.length-1];
        const distance = Math.hypot(x-previous.x, y-previous.y);
        const currentSpeed = speed + (endSpeed-speed)*ease;
        points.push({x, y, p: from.p+(endPressure-from.p)*ease, t: previous.t+distance/currentSpeed});
      }
      speed = endSpeed;
    }
    return {points, width, mirror:false};
  }

  const letter = [
    // The compressed entry opens into a broad pen turn at the left of the bowl.
    gesture(48, [718,229,.13,1.3], [
      [664,183,561,168,486,184,.24,1.1],
      [401,199,348,257,339,317,.92,.30],
      [326,402,405,465,497,459,.82,.39],
      [558,456,610,434,646,403,.08,1.7]
    ]),
    // At the waist the left leg parts from the bowl and finishes in a loose swash.
    gesture(44, [592,438,.08,1.2], [
      [525,459,482,493,444,559,.87,.34],
      [399,635,362,706,294,742,.74,.50],
      [233,774,169,758,183,708,.22,.93],
      [190,684,213,662,250,650,.025,1.8]
    ]),
    gesture(56, [734,170,.035,1.7], [
      [719,210,679,332,650,408,.86,.4],
      [602,538,553,640,552,698,.99,.27],
      [549,765,593,774,640,737,.65,.59],
      [698,690,749,608,807,574,.015,2.1]
    ])
  ];

  const sprig = [
    // A single slightly crooked stem, drawn back from its youngest joint.
    gesture(21, [643,357,.04,1.05], [
      [613,394,585,422,554,461,.48,.61],
      [532,487,501,515,473,548,.67,.56],
      [414,609,352,689,284,737,.91,.38],
      [251,761,204,794,163,831,.055,1.3]
    ]),
    // Three blades with different curvature. The two rising leaves are pulled tip-first.
    gesture(48, [388,149,.012,1.85], [
      [405,213,436,263,434,329,.82,.38],
      [431,391,398,448,411,516,.95,.23],
      [417,551,426,574,433,592,.06,1.2]
    ]),
    gesture(64, [859,169,.01,2.1], [
      [809,226,744,244,706,278,.80,.36],
      [658,317,648,352,625,377,.96,.29],
      [606,398,590,416,576,435,.07,1.25]
    ]),
    gesture(41, [529,490,.045,1.2], [
      [569,490,618,501,658,532,.78,.42],
      [704,566,741,626,771,655,.9,.29],
      [797,681,823,695,853,705,.015,1.9]
    ]),
    // A light return outlines one side of each loaded stroke, like an open leaf vein.
    gesture(9, [432,590,.52,.62], [
      [440,554,454,506,463,456,.30,.8],
      [478,392,492,319,463,245,.13,1.3],
      [449,208,399,169,388,149,.012,1.8]
    ]),
    gesture(8, [577,434,.34,.74], [
      [617,415,675,384,701,348,.36,.78],
      [731,300,757,260,796,228,.18,1.1],
      [819,209,843,185,859,169,.01,1.8]
    ]),
    gesture(7, [851,705,.025,1.4], [
      [807,692,762,698,725,667,.26,.7],
      [685,633,656,574,618,542,.46,.74],
      [580,512,549,495,530,490,.02,1.1]
    ]),
    gesture(9, [420,583,.045,1.05], [
      [425,585,432,594,435,599,.12,.9]
    ])
  ];

  globalThis.PenGesture = gesture;
  globalThis.paperStudies = [{name:'Буква Я', strokes:letter}, {name:'Веточка', strokes:sprig}];
})();
