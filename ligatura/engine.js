/* Ligatura · pointed pen and vector ink. Units are in the 1000 × 1000 artboard. */
(() => {
  'use strict';

  const clipping = globalThis.polygonClipping;
  const railCache = new WeakMap();
  const strokeCache = new WeakMap();
  const combinedCache = new WeakMap();
  const serializedCache = new WeakMap();
  const step = 3.2;
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const mix = (a, b, t) => a + (b - a) * t;
  const magnitude = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
  const round = n => Math.round(n * 1000) / 1000;
  function nibOpening(dx,dy) {
    const down = clamp((1 + dx * 0.34 + dy * 0.94043) / 2, 0, 1);
    return 0.022 + 0.978 * Math.pow(down, 1.27);
  }

  // Separate spatial sampling from event rate. A 240 Hz pen and a 60 Hz
  // mouse should give the same curve when they travel along the same path.
  function sampleStroke(input) {
    const raw = [];
    let length = 0;
    for (const point of input) {
      if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) continue;
      const previous = raw[raw.length - 1];
      const distance = previous ? magnitude(previous, point) : 0;
      if (previous && distance < 0.06) continue;
      length += distance;
      const pressure = Number.isFinite(point.p) ? clamp(point.p, 0, 1) : null;
      const time = Number.isFinite(point.t) ? point.t : previous ? previous.t + distance : 0;
      raw.push({x: point.x, y: point.y, p: pressure, t: time, s: length});
    }
    if (raw.length < 2) return raw;
    const count = Math.max(2, Math.ceil(length / step));
    const sampled = [];
    let segment = 1;
    for (let i = 0; i <= count; i++) {
      const s = length * i / count;
      while (segment < raw.length - 1 && raw[segment].s < s) segment++;
      const a = raw[segment - 1], b = raw[segment];
      const t = (s - a.s) / (b.s - a.s);
      const pressure = a.p !== null && b.p !== null ? mix(a.p, b.p, t) : (a.p ?? b.p);
      sampled.push({x: mix(a.x,b.x,t), y: mix(a.y,b.y,t), p: pressure, t: mix(a.t,b.t,t), s});
    }
    // A compact binomial kernel rounds sampling corners while leaving the exact tips intact.
    const weights = [1, 4, 6, 4, 1];
    return sampled.map((point, i) => {
      if (i === 0 || i === count) return point;
      let x = 0, y = 0;
      for (let j = 0; j < weights.length; j++) {
        const neighbor = sampled[clamp(i + j - 2, 0, count)];
        x += neighbor.x * weights[j];
        y += neighbor.y * weights[j];
      }
      return {...point, x: x / 16, y: y / 16};
    });
  }

  function simplify(points, tolerance) {
    if (points.length < 3) return points;
    const last = points.length - 1;
    const keep = new Uint8Array(points.length);
    keep[0] = keep[last] = 1;
    const work = [[0,last]];
    while (work.length) {
      const [a,b] = work.pop();
      const [x,y] = points[a];
      const dx = points[b][0] - x, dy = points[b][1] - y;
      const chord = dx * dx + dy * dy;
      let farthest = -1, maxError = tolerance * tolerance;
      for (let i = a + 1; i < b; i++) {
        const px = points[i][0] - x, py = points[i][1] - y;
        const t = chord ? clamp((px*dx + py*dy) / chord, 0, 1) : 0;
        const ex = px - t*dx, ey = py - t*dy;
        const error = ex*ex + ey*ey;
        if (error > maxError) { maxError = error; farthest = i; }
      }
      if (farthest !== -1) {
        keep[farthest] = 1;
        work.push([a, farthest], [farthest, b]);
      }
    }
    return points.filter((_,i) => keep[i]);
  }

  function dot(point, r) {
    return Array.from({length: 16}, (_, i) => {
      const a = Math.PI * 2 * i / 16;
      return [round(point.x + Math.cos(a)*r), round(point.y + Math.sin(a)*r)];
    });
  }

  function traceRails(stroke) {
    const points = sampleStroke(stroke.points);
    if (!points.length) return [];
    const width = clamp(Number(stroke.width) || 18, 0.5, 180);
    const last = points.length - 1;
    const length = points[last].s;
    if (length < 0.7) {
      const {x,y,p} = points[0];
      return [{x, y, nx:-1, ny:0, half:Math.max(0.65, width * (0.055 + (p ?? 0.45) * 0.13)), s:0}];
    }
    const effectiveWidth = Math.min(width, width * 0.14 + length * 0.55);
    const rails = [];
    const tipIn = Math.min(length * 0.27, 8 + width * 1.45);
    const tipOut = Math.min(length * 0.34, 13 + width * 2.4);
    let load;
    for (let i = 0; i <= last; i++) {
      const point = points[i];
      const before = points[Math.max(0, i-2)], after = points[Math.min(last, i+2)];
      let dx = after.x - before.x, dy = after.y - before.y;
      let norm = Math.hypot(dx, dy);
      if (norm < 0.00001 && i > 0) {
        dx = point.x - points[i-1].x; dy = point.y - points[i-1].y;
        norm = Math.hypot(dx, dy);
      }
      dx /= norm || 1; dy /= norm || 1;
      const dt = after.t - before.t;
      const speed = dt > 0 ? (after.s - before.s) / dt : 1;
      const target = point.p === null
        ? 0.62 + 0.50 / (1 + 0.65 * speed)
        : 0.16 + 1.03 * Math.pow(point.p, 0.75);
      load = load === undefined ? target : mix(load, target, 0.38);

      // A flexible pointed nib opens on a downstroke and closes on the returning arc.
      const opening = nibOpening(dx,dy);
      const entry = Math.sin(Math.min(1, point.s / tipIn) * Math.PI / 2);
      const exit = Math.sin(Math.min(1, (length - point.s) / tipOut) * Math.PI / 2);
      // A finger has no reliable force sensor. Keep even a vertical
      // upstroke legible on a small sheet, while preserving both tips.
      const floor = stroke.finger ? Math.min(1.38,effectiveWidth*.36) : 0;
      const half = Math.max(floor,effectiveWidth * 0.5 * opening * load) * entry * exit;
      rails.push({x:point.x, y:point.y, nx:-dy, ny:dx, half, s:point.s, speed});
    }
    return rails;
  }

  function railSamples(stroke) {
    const points = stroke.points, last = points[points.length-1];
    const saved = railCache.get(stroke);
    if (saved && saved.points === points && saved.count === points.length && saved.width === stroke.width &&
      saved.x === last?.x && saved.y === last?.y && saved.p === last?.p && saved.t === last?.t) return saved.rails;
    const rails = traceRails(stroke);
    railCache.set(stroke,{points,count:points.length,width:stroke.width,x:last?.x,y:last?.y,p:last?.p,t:last?.t,rails});
    return rails;
  }

  function railOutline(rails) {
    if (!rails.length) return [];
    if (rails.length === 1) return dot(rails[0], rails[0].half);
    const left = [], right = [];
    for (const {x,y,nx,ny,half} of rails) {
      left.push([round(x + nx*half), round(y + ny*half)]);
      right.push([round(x - nx*half), round(y - ny*half)]);
    }
    // A fixed tolerance used to erase both sides of thin straight upstrokes.
    let widest = 0;
    for (const p of rails) widest = Math.max(widest,p.half);
    const tolerance = Math.min(.085,widest*.25);
    const ring = simplify(left,tolerance).concat(simplify(right,tolerance).reverse().slice(1,-1));
    return ring.length >= 3 ? ring : left.concat(right.reverse().slice(1,-1));
  }
  function outline(stroke) { return railOutline(railSamples(stroke)); }

  function reflected(ring) {
    return ring.map(([x, y]) => [round(1000 - x), y]);
  }

  function inkOf(stroke) {
    const rails = railSamples(stroke);
    const cached = strokeCache.get(stroke);
    if (cached && cached.rails === rails && cached.mirror === stroke.mirror) return cached.ink;

    const ring = railOutline(rails);
    if (ring.length < 3) return null;
    const faces = [[ring]];
    if (stroke.mirror) faces.push([reflected(ring)]);
    // The clipping library resolves self-crossing shells with the nonzero rule.
    // Normalize single strokes too: the two loops of a handwritten eight must weld.
    const ink = clipping.union(faces);
    if (!ink.length) return null;
    strokeCache.set(stroke, {rails, mirror:stroke.mirror, ink});
    return ink;
  }

  function merge(prefix, stroke) {
    if (!prefix) return stroke;
    if (!stroke) return prefix;
    let previous = combinedCache.get(stroke);
    if (!previous) { previous = new WeakMap(); combinedCache.set(stroke, previous); }
    let ink = previous.get(prefix);
    if (!ink) {
      ink = clipping.union(prefix, stroke);
      previous.set(prefix, ink);
    }
    return ink;
  }

  function path(strokes) {
    let ink = null;
    for (const stroke of strokes) {
      if (stroke?.points?.length) ink = merge(ink, inkOf(stroke));
    }
    if (!ink) return '';
    let d = serializedCache.get(ink);
    if (d !== undefined) return d;
    const paths = [];
    for (const polygon of ink) {
      for (const ring of polygon) {
        const vertices = ring.slice(0, -1).map(([x,y]) => round(x)+','+round(y));
        if (vertices.length >= 3) paths.push('M' + vertices.join('L') + 'Z');
      }
    }
    d = paths.join('');
    serializedCache.set(ink, d);
    return d;
  }

  globalThis.Nib = { path, outline, sampleStroke, nibOpening, railSamples };
})();
