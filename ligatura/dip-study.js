/* A pen-drawn capital R with two separate dips at the bowl and the terminal. */
(() => {
  'use strict';
  function penStroke(dip, width, start, curves) {
    return {...PenGesture(width, start, curves), dip};
  }

  // Load the bowl just above its crest. The downstroke opens into a wide turn.
  const bowl = penStroke(true,47,[516,179,.015,1.3],[
    [566,162,618,152,662,166,.43,.78],
    [746,186,758,272,702,349,.91,.35],
    [625,452,467,501,423,468,.85,.39],
    [389,442,461,421,494,469,.035,1.6]
  ]);

  // The crossing hairline reaches the bowl where the tip is about to open.
  const entrance = penStroke(false,25,[229,357,.015,1.3],[
    [269,293,409,207,541,173,.24,1.08]
  ]);

  const stem = penStroke(false,60,[550,167,.022,1.5],[
    [487,250,481,340,442,448,.91,.42],
    [407,551,372,656,306,739,.94,.46],
    [274,781,219,818,188,802,.42,.71],
    [154,785,171,734,218,702,.025,1.48]
  ]);

  // Pull back from the sharp terminal. The coloured edge follows the foot to its bend.
  const leg = penStroke(true,43,[865,529,.035,1.34],[
    [822,552,785,622,744,657,.80,.43],
    [677,729,601,787,554,720,.74,.43],
    [526,681,554,607,538,532,.44,.74],
    [523,464,478,440,424,461,.045,1.65]
  ]);

  // The downstroke meets the finer return of the leg at the low bend.
  const knee = penStroke(false,43,[427,461,.035,1.25],[
    [478,440,523,464,538,532,.81,.50],
    [552,593,534,660,545,700,.57,.65],
    [547,709,550,716,554,720,.045,1.59]
  ]);

  const shoulder = penStroke(false,23,[183,348,.015,1.34],[
    [167,296,197,245,243,235,.41,.76],
    [304,221,341,277,396,270,.57,.60],
    [442,263,478,222,504,188,.015,1.72]
  ]);

  globalThis.dipStudy = {name:'Инициал', strokes:[bowl, entrance, stem, leg, knee, shoulder]};
})();
