/* Pigment that gathers under a resting nib. The meniscus and the dried tide
   follow the same paper edge; changing hold time grows the same drop. */
(() => {
  'use strict';
  const turn = 2 * Math.PI;
  const colors = ['#0b121e','#10394b','#08737c','#12aaa8','#9dfcdb','#641e3c','#b83943','#ec6838','#ffca7b','#fff3cb'];
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const coord = n => Math.round(n * 10) / 10;
  const pair = p => `${coord(p[0])},${coord(p[1])}`;
  const middle = (a, b) => [a[0] + (b[0] - a[0]) / 2, a[1] + (b[1] - a[1]) / 2];
  const bump = (a, center, width) => Math.exp((Math.cos(a - center) - 1) / (width * width));

  function seed(x, y, stream) {
    let h = Math.imul(Math.round(x * 3), 0x9e3779b1) ^ Math.imul(Math.round(y * 3), 0x85ebca77) ^ Math.imul(stream, 0x27d4eb2d);
    h = Math.imul(h ^ h >>> 16, 0x7feb352d);
    return ((h ^ h >>> 15) >>> 0) / 4294967296;
  }

  // Midpoint quadratic splines keep microscopic curves smooth in a large export.
  function loop(points) {
    const last = points[points.length - 1];
    let d = 'M' + pair(middle(last, points[0])) + 'Q';
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      d += pair(p) + ' ' + pair(middle(p, points[(i + 1) % points.length])) + ' ';
    }
    return d + 'Z';
  }

  // Both ends of the partially dry meniscus narrow to nothing. Its thickness
  // changes around the arc, unlike the outline of an ordinary coloured dot.
  function tide(at, start, span, inset, thickness, phase) {
    const outer = [], inner = [];
    const count = Math.max(6, Math.ceil(span * 5.4));
    for (let i = 0; i <= count; i++) {
      const t = i / count, a = start + span * t;
      const rounded = Math.sin(Math.PI * t);
      const lip = inset + .015 * Math.sin(3 * a + phase);
      const width = Math.pow(rounded, .72) * thickness * (.79 + .21 * Math.cos(2.4 * a + phase));
      outer.push(at(a, 1 - lip));
      inner.push(at(a, 1 - lip - width));
    }
    return loop(outer.concat(inner.reverse()));
  }

  function bead(radius,x,y) {
    const r=coord(radius), d=coord(2*radius);
    return 'M'+pair([x+r,y])+'a'+r+','+r+' 0 1 1 '+(-d)+',0a'+r+','+r+' 0 1 1 '+d+',0Z';
  }

  function deposit(pool, edge, amount, tones) {
    const {x, y, angle, strength} = pool;
    const hold = clamp(strength, 0, 1);
    const start = pool.index === 0;
    const growth = hold ** .63;
    const radius = start ? (11 + edge) * (1 - growth) + (32 + 2.4 * edge) * growth
      : (3.4 + (28 + 2.4 * edge) * growth) * Math.min(hold * 24, 1);
    if (radius < .025) return;
    const a0 = angle % turn, c = Math.cos(a0), s = Math.sin(a0);
    const phase = turn * seed(x, y, 11), phase2 = turn * seed(x, y, 37);
    const side = seed(x, y, 19) < .5 ? -1 : 1;
    const shoulder = side * (.5 + .55 * seed(x, y, 23));
    const light = side * (1.65 + .55 * seed(x, y, 17));
    const grit = amount * (.57 + .58 * hold);
    const fibre = shoulder + side * (.4 + .45 * seed(x, y, 29));
    function at(a, inset = 1) {
      const ca = Math.cos(a), sa = Math.sin(a);
      // A low lobe along the grain and a smaller notch on the other side.
      // Short ripples stay subordinate to those two large changes of curvature.
      const rough = .17 * bump(a, shoulder, .50) - .14 * bump(a, shoulder + 1.48, .27)
        + .105 * bump(a, fibre, .115) - .068 * bump(a, fibre + .29 * side, .105)
        + .035 * Math.sin(3 * a + phase) + .025 * Math.sin(5 * a + phase2)
        + .016 * Math.sin(9 * a + phase) + .012 * Math.cos(15 * a + phase2);
      const r = radius * inset * (.96 + .09 * ca + grit * rough);
      const u = 1.09 * r * ca + radius * .1 * hold;
      const v = .85 * r * sa + grit * radius * .045 * ca * ca * side;
      return [x + c * u - s * v, y + s * u + c * v];
    }
    const rim = Array.from({length: 36}, (_, i) => at(turn * i / 36));
    let body = loop(rim);
    if (grit > .38 && radius > 4) {
      // Opposite winding leaves a fine grain of paper within the dark dry bank.
      const slit = light + Math.PI + .20 * Math.sin(phase2);
      const span = .20 + .37 * grit;
      const outer = [], inner = [];
      for (let i = 0; i <= 8; i++) {
        const t = i / 8, a = slit + t * span;
        const dry = .83 - .065 * Math.sin(Math.PI * t);
        outer.push(at(a, dry));
        inner.push(at(a, dry - .07 * grit * Math.sin(Math.PI * t)));
      }
      body += loop(inner.concat(outer.reverse()));
    }
    // A few fragments of the drying film cling to the bank and collect
    // just outside it. Their polar coordinates remain fixed while it grows.
    if (amount && radius > 4) {
      const count = Math.floor(11 * grit);
      for (let i=0; i<count; i++) {
        const a = light + (seed(x,y,73+i) < .5 ? 2.9 : -.6) + 1.54*(seed(x,y,105+i)-.5);
        const q = .65*radius**.32*(.27+seed(x,y,131+i)**2);
        const [px,py] = at(a,1 + (.12+.48*seed(x,y,202+i)) * grit);
        body += bead(q,px,py);
        if (q>1) tones[8].push(bead(q*.32,px-.3*q,py-.3*q));
      }
    }
    tones[0].push(body);
    if (!amount) return;
    tones[1].push(tide(at, light - 1.56, 3.91, .04, .63, phase));
    tones[2].push(tide(at, light - 1.54, 3.47, .082, .42, phase));
    tones[3].push(tide(at, light - 1.35, 2.64, .12, .24, phase));
    tones[4].push(tide(at, light - .98, 1.57, .16, .09, phase));
    tones[5].push(tide(at, light + 1.44, 3.48, .051, .62, phase2));
    tones[6].push(tide(at, light + 1.71, 2.97, .084, .45, phase2));
    tones[7].push(tide(at, light + 1.9, 2.41, .11, .29, phase2));
    tones[8].push(tide(at, light + 2.27, 1.8, .142, .15, phase2));
    tones[9].push(tide(at, light + 2.48, 1.04, .17, .071, phase2));
    if (radius > 5) {
      for(let i=0;i<11;i++) {
        const a = light+(i%2 ? 3 : -.21)+1.74*(seed(x,y,333+i)-.5);
        const bright = seed(x,y,450+i)>.41;
        const layer = bright ? (i%2 ? 9 : 4) : 1;
        const inset = .08 + .32*seed(x,y,469+i);
        const span = .045 + .19*seed(x,y,504+i);
        const r=1-inset, width=.023+.021*seed(x,y,700+i);
        tones[layer].push('M'+pair(at(a,r))+'Q'+pair(at(a+span*.5,r+width))+' '+pair(at(a+span,r))
          +'Q'+pair(at(a+span*.5,r-width))+' '+pair(at(a,r))+'Z');
      }
    }
  }

  // A hold updates one deposit; mirrors and replay may recreate the other pool
  // objects, so key their immutable contours by geometry rather than identity.
  const cached = new Map();
  function layers(pools, edge, amount) {
    if (!Array.isArray(pools) || !pools.length) return [];
    if (!Number.isFinite(edge) || !Number.isFinite(amount)) return [];
    const strength = clamp(amount, 0, 1), width = clamp(edge, 0, 6);
    const tones = colors.map(() => []);
    for (const pool of pools) {
      if (!pool || ![pool.x, pool.y, pool.angle, pool.strength].every(Number.isFinite)) continue;
      if (pool.strength <= 0 && !pool.tap) continue;
      const key = [pool.x, pool.y, pool.angle, pool.strength, pool.index === 0, width, strength].join(',');
      let contours = cached.get(key);
      if (!contours) {
        const separated = colors.map(() => []);
        deposit(pool, width, strength, separated);
        contours = separated.map(paths => paths.join(''));
        if (cached.size >= 160) cached.delete(cached.keys().next().value);
        cached.set(key, contours);
      }
      contours.forEach((d, i) => { if (d) tones[i].push(d); });
    }
    const opacity = Number(Math.sqrt(strength).toFixed(3));
    return tones.flatMap((paths, i) => {
      if (!paths.length) return [];
      const layer = {d:paths.join(''), fill:colors[i]};
      if (i) layer.opacity = opacity;
      return [layer];
    });
  }
  globalThis.InkPools = {layers};
})();
