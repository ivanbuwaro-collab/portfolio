/* Water left in the sheet before the paper draws ink away from the nib. */
(() => {
  'use strict';
  const pitch = 8;
  const cells = 128; // One sample beyond the visible paper on each side.
  const strokeCache = new WeakMap();
  const recent = [];
  const clamp = (x,lo,hi) => Math.min(hi,Math.max(lo,x));
  const mix = (a,b,t) => a+(b-a)*t;

  function stamp(map,x,y,radius,load) {
    const rim = 12;
    const reach = radius + rim;
    const x0 = Math.max(0,Math.ceil((x-reach)/pitch)+1);
    const x1 = Math.min(cells-1,Math.floor((x+reach)/pitch)+1);
    const y0 = Math.max(0,Math.ceil((y-reach)/pitch)+1);
    const y1 = Math.min(cells-1,Math.floor((y+reach)/pitch)+1);
    for (let j=y0; j<=y1; j++) {
      for (let i=x0; i<=x1; i++) {
        const distance = Math.hypot((i-1)*pitch-x,(j-1)*pitch-y);
        const fade = clamp((reach-distance)/rim,0,1);
        const water = load*fade*fade*(3-2*fade);
        const key = j*cells+i;
        if (water > (map.get(key) || 0)) map.set(key,water);
      }
    }
  }

  function waterOf(stroke,open) {
    const saved = strokeCache.get(stroke);
    if (saved && saved.count === stroke.points.length && saved.points===stroke.points &&
        saved.width===stroke.width && saved.mirror===stroke.mirror &&
        saved.open===open && saved.liftTime===stroke.liftTime) return saved;
    const points = Nib.sampleStroke(stroke.points);
    const length = points.at(-1)?.s || 0;
    const width = clamp(Number(stroke.width)||18,0.5,180);
    const map = new Map();
    function deposit(point,radius,load) {
      stamp(map,point.x,point.y,radius,load);
      if (stroke.mirror) stamp(map,1000-point.x,point.y,radius,load);
    }
    // An almost stationary finger can still generate several pointer samples.
    // Retain one reservoir for a tap or for a pause just before the lift.
    const pools=[],tracks=[];
    const end=points.at(-1);
    const tap=length<(stroke.finger?7:4);
    if(end && !open) {
      const pause=(stroke.liftTime ?? end.t)-(tap?points[0].t:end.t);
      const hold=1-Math.exp(-Math.max(0,pause-100)/460);
      if(tap || hold>.18) {
        const size=(tap ? .78 : .12)+hold*.88;
        const radius=(18+Math.sqrt(width)*3.7)*size*(.78+.4*(end.p??.55));
        deposit(end,width*.18+2,.84+hold*.14);
        pools.push({x:end.x,y:end.y,radius});
        if(stroke.mirror && Math.abs(end.x-500)>.25)pools.push({x:1000-end.x,y:end.y,radius});
      }
    }
    const rails=Nib.railSamples(stroke);
    // Even the narrowest slit deposits some water, but a fine pen
    // cannot flood the sheet quite as much as a full-size one.
    const capacity=clamp(.72+.28*Math.sqrt(width/24),.76,1.06);
    for (let i=0; length>=.7 && i<points.length; i+=2) {
      const p = points[i];
      const a = points[Math.max(0,i-2)], b = points[Math.min(points.length-1,i+2)];
      const ds = Math.hypot(b.x-a.x,b.y-a.y) || 1;
      const aperture = Nib.nibOpening((b.x-a.x)/ds,(b.y-a.y)/ds);
      const speed = (b.s-a.s)/Math.max(.5,b.t-a.t);
      const slow = 1/(1+Math.pow(speed/.94,1.88));
      const pressure = p.p ?? .70;
      const tip = Math.sin(Math.PI/2 * Math.min(1,p.s/Math.min(length*.27,10+width), (length-p.s)/Math.min(length*.34,14+1.5*width)));
      // A closed nib still feeds the paper when moving slowly. A fast
      // flourish runs dry, even at the widest opening on a downstroke.
      const load = clamp(.045+tip*(.56+.44*Math.sqrt(aperture))*(.09+.91*slow)*(.78+.37*pressure)*capacity,0,1);
      const radius = 3.8+width*.62*aperture*(.28+.86*pressure)*tip;
      deposit(p,radius,load);
      // Leave a trace of pigment between the lips on broad downstrokes.
      const rail=rails[i];
      if(rail?.half>3 && load>.16) {
        const {x,y,nx,ny,half}=rail;
        tracks.push({x,y,nx,ny,half,load});
        if(stroke.mirror)tracks.push({x:1000-x,y,nx:-nx,ny,half,load});
      }
    }
    const result = {
      count:stroke.points.length, points:stroke.points, width:stroke.width, mirror:stroke.mirror,
      liftTime:stroke.liftTime, open, pools, tracks,
      keys:Uint16Array.from(map.keys()), values:Float32Array.from(map.values())
    };
    strokeCache.set(stroke,result);
    return result;
  }

  function from(strokes,openLast=false) {
    // Partial replay frames inherit the final liftTime. Only the completed
    // stroke can tell us how long the nib actually paused before lifting.
    const parts = strokes.map((stroke,i)=>waterOf(stroke,openLast && i===strokes.length-1));
    const saved = recent.find(item => item.parts.length === parts.length && parts.every((p,i) => p === item.parts[i]));
    if (saved) return saved.read;
    const values = new Float32Array(cells*cells);
    for (const part of parts) {
      for (let i=0; i<part.keys.length; i++) {
        const key = part.keys[i];
        const drop = part.values[i];
        // Two separate passes leave a little more water in their shared junction.
        const wetter = Math.max(values[key],drop);
        values[key] = wetter + Math.min(values[key],drop)*(1-wetter)*.35;
      }
    }
    function read(x,y) {
      const u = clamp(x/pitch+1,0,cells-1.00001);
      const v = clamp(y/pitch+1,0,cells-1.00001);
      const i = Math.floor(u), j = Math.floor(v), base = j*cells+i;
      return mix(mix(values[base],values[base+1],u-i),
                 mix(values[base+cells],values[base+cells+1],u-i),v-j);
    }
    read.pools=parts.flatMap(p=>p.pools);
    read.tracks=parts.flatMap(p=>p.tracks);
    recent.unshift({parts,read});
    if (recent.length>4) recent.pop();
    return read;
  }
  globalThis.InkWater = {from};
})();
