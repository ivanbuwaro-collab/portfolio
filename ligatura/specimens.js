/* The source curves are original pen gestures, in the same model space as live strokes. */
(() => {
  function gesture(width, start, curves, mirror = false) {
    const [x, y, p] = start;
    const points = [{ x, y, p, t: 0 }];
    let t = 0;
    for (const [ax, ay, bx, by, ex, ey, endPressure, midPressure] of curves) {
      const from = points[points.length - 1];
      const length = Math.hypot(ax - from.x, ay - from.y) + Math.hypot(bx - ax, by - ay) + Math.hypot(ex - bx, ey - by);
      const count = Math.max(4, Math.ceil(length / 6));
      const pressureControl = midPressure === undefined ? (from.p + endPressure) / 2 : midPressure;
      for (let i = 1; i <= count; i++) {
        const u = i / count, v = 1 - u;
        const x = v ** 3 * from.x + 3 * v * v * u * ax + 3 * v * u * u * bx + u ** 3 * ex;
        const y = v ** 3 * from.y + 3 * v * v * u * ay + 3 * v * u * u * by + u ** 3 * ey;
        const p = v * v * from.p + 2 * v * u * pressureControl + u * u * endPressure;
        const previous = points[points.length - 1];
        t += Math.max(1, Math.hypot(x - previous.x, y - previous.y) * 1.65);
        points.push({ x, y, p, t });
      }
    }
    return { points, width, mirror };
  }

  const ligature = [
    // The top loop rolls over onto the descending ribbon and opens into a low bowl.
    gesture(43, [190, 596, .02], [
      [268, 545, 357, 361, 459, 265, .53],
      [555, 174, 692, 99, 730, 152, .95, .9],
      [782, 222, 582, 387, 440, 451, .58, .98],
      [324, 503, 229, 544, 248, 631, .88, .61],
      [276, 756, 459, 705, 563, 601, .48, 1],
      [636, 528, 684, 416, 774, 345, .02, .13]
    ]),
    // A long diagonal spine, pulled to a dry needle low on the left.
    gesture(54, [644, 177, .025], [
      [638, 253, 521, 375, 456, 476, .93, .76],
      [388, 582, 399, 687, 326, 780, .52, .98],
      [296, 816, 265, 842, 220, 870, .015, .18]
    ]),
    // Two turns of the high shoulder. The second cuts across the first.
    gesture(40, [858, 275, .02], [
      [768, 284, 671, 350, 600, 442, .85, .5],
      [548, 510, 542, 573, 589, 567, .81, .94],
      [643, 561, 698, 484, 734, 443, .06, .36],
      [705, 500, 699, 564, 731, 583, .72, .9],
      [768, 603, 822, 543, 875, 476, .015, .33]
    ]),
    // A hairline swash, continuous with the counters at the waist.
    gesture(25, [91, 474, .015], [
      [123, 463, 179, 396, 209, 364, .17, .46],
      [195, 384, 179, 409, 174, 427, .68, .68],
      [213, 389, 259, 372, 313, 411, .48, .68],
      [384, 464, 438, 517, 521, 496, .73, .86],
      [590, 478, 660, 413, 711, 399, .08, .42]
    ]),
    // Small serif at the upper join and a lower returning cut.
    gesture(26, [532, 246, .02], [
      [580, 246, 638, 202, 674, 146, .025, 1]
    ]),
    gesture(28, [287, 692, .09], [
      [323, 696, 332, 674, 341, 647, .90],
      [351, 612, 370, 574, 413, 554, .08, .62]
    ]),
    gesture(17, [257, 802, .015], [
      [326, 740, 330, 670, 397, 630, .7, .55],
      [427, 612, 455, 607, 470, 578, .015, .42]
    ]),
    gesture(21, [759, 358, .015], [
      [727, 409, 683, 413, 637, 454, .67, .6],
      [608, 481, 604, 504, 590, 525, .025, .24]
    ])
  ];

  // A more open monogram, with a lightly held pen and a fine vertical descender.
  const flourish = [
    gesture(19, [366, 663, .035], [
      [317, 759, 260, 695, 273, 557, .34, .6],
      [282, 428, 342, 241, 422, 233, .84, .44],
      [509, 221, 516, 392, 466, 472, .63, .95],
      [459, 483, 465, 504, 454, 519, .78, .87],
      [448, 528, 438, 541, 436, 550, .12, .74]
    ]),
    gesture(22, [399, 349, .015], [
      [381, 310, 397, 242, 419, 253, .66],
      [451, 273, 432, 410, 426, 449, .77, .98],
      [422, 468, 433, 478, 428, 495, .78, .88],
      [426, 503, 436, 509, 436, 523, .77, .88],
      [440, 615, 467, 757, 510, 878, .015, .49]
    ]),
    gesture(23, [427, 474, .44], [
      [436, 480, 452, 476, 461, 465, .76],
      [518, 437, 621, 360, 660, 278, .87, .92],
      [711, 171, 628, 112, 534, 158, .015, .35]
    ]),
    gesture(19, [476, 274, .015], [
      [529, 210, 624, 224, 632, 314, .84, .81],
      [639, 408, 560, 556, 483, 583, .73, .97],
      [440, 599, 410, 588, 395, 563, .015, .5]
    ]),
    gesture(18, [429, 505, .27], [
      [444, 488, 455, 482, 476, 495, .72],
      [523, 488, 570, 529, 549, 591, .66, .91],
      [519, 681, 389, 739, 355, 654, .025, .86]
    ]),
    // Two relaxed pen flicks break the symmetry of the small knuckle.
    gesture(14, [432, 425, .18], [
      [431, 446, 419, 442, 411, 449, .93],
      [403, 456, 400, 467, 393, 476, .015, .65]
    ]),
    gesture(13, [403, 533, .04], [
      [401, 549, 406, 555, 416, 549, .86],
      [426, 541, 431, 544, 439, 559, .28, .93]
    ])
  ];

  // Mirrored gestures form a moth mask. Lift at the wing tips to preserve the sharp points.
  const thorn = [
    gesture(52, [543, 551, .015], [
      [539, 477, 570, 405, 649, 364, .88, .6],
      [740, 317, 800, 292, 848, 166, .015, .35]
    ], true),
    gesture(52, [848, 166, .015], [
      [827, 278, 818, 369, 744, 433, .92, 1],
      [692, 479, 591, 494, 555, 555, .8, .97],
      [536, 588, 528, 631, 519, 669, .015, .43]
    ], true),
    // The lower wing turns back on itself in an acute swallowtail.
    gesture(44, [547, 645, .025], [
      [545, 578, 614, 524, 686, 512, .77, .57],
      [753, 501, 806, 477, 863, 421, .015, .48]
    ], true),
    gesture(44, [863, 421, .015], [
      [808, 492, 754, 559, 739, 624, .91, .99],
      [735, 643, 735, 652, 736, 670, .015, .07]
    ], true),
    gesture(33, [736, 670, .015], [
      [711, 625, 669, 622, 611, 668, .95, .84],
      [572, 699, 554, 758, 534, 809, .015, .63]
    ], true),
    // The top antenna curves in and widens into a narrow spine.
    gesture(41, [624, 138, .015], [
      [576, 153, 540, 224, 559, 298, .92, .75],
      [582, 384, 515, 417, 501, 465, .76, .9],
      [507, 514, 559, 591, 539, 663, .87, .96],
      [523, 734, 507, 792, 500, 873, .015, .62]
    ], true),
    // Spindle-shaped counter at each eye, cut by a single downstroke.
    gesture(36, [538, 528, .05], [
      [554, 473, 608, 428, 676, 406, .02, .72]
    ], true),
    gesture(37, [676, 406, .015], [
      [633, 449, 607, 486, 576, 513, .92, .96],
      [559, 528, 543, 541, 532, 566, .015, .51]
    ], true),
    gesture(17, [774, 315, .015], [
      [747, 366, 712, 379, 676, 406, .73, .88],
      [664, 415, 652, 426, 644, 437, .02, .33]
    ], true),
    // A broad curved incision links the lower vein with the swallowtail.
    gesture(37, [738, 552, .015], [
      [699, 561, 647, 593, 628, 622, .92, .95],
      [609, 651, 605, 687, 579, 711, .025, .59]
    ], true),
    gesture(22, [536, 247, .01], [
      [548, 292, 522, 320, 525, 347, .88, .75],
      [528, 376, 550, 384, 531, 424, .015, .46]
    ], true)
  ];

  window.specimens = [
    { name: 'Лигатура', strokes: ligature },
    { name: 'Росчерк', strokes: flourish },
    { name: 'Шип', strokes: thorn }
  ];
})();
