/* Each tooth lifts pigment where it crosses a print and sheds it on bare paper.
   The bitmap is used for contact only. Cuts and deposits remain vector paths. */
(() => {
  'use strict';
  const clamp = n => Math.max(0,Math.min(1,n));
  const coord = n => Math.round(n*10)/10;
  const xy = (x,y) => coord(x)+' '+coord(y);
  let previous=[], lastContact, lastSheet;

  function surface(size) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    return canvas.getContext('2d',{willReadFrequently:true});
  }
  function stamp(ctx, layer) {
    // Paper tooth is a sparse surface highlight. Sampling the entire shape
    // as solid would overstate the pickup of a diluted brush.
    if (!layer.d || layer.fill==='url(#flat-tooth)') return;
    const path = new Path2D(layer.d);
    ctx.save();
    if (layer.transform) {
      ctx.translate(1000,0);
      ctx.scale(-1,1);
    }
    ctx.globalAlpha = layer.opacity ?? 1;
    if (layer.knockout) ctx.globalCompositeOperation = 'destination-out';
    if (layer.fill !== 'none') ctx.fill(path,layer['fill-rule'] || 'nonzero');
    if (layer.stroke && layer.stroke !== 'none') {
      ctx.lineWidth = layer['stroke-width'];
      ctx.lineCap = ctx.lineJoin = 'round';
      ctx.stroke(path);
    }
    ctx.restore();
  }
  function contact(runs,size=1000) {
    const source = runs.at(-1);
    if (!source) return () => 0;
    // The new operation normally appends to the ink already sampled.
    // Undo, restyling, or a changed welded stroke invalidates the prefix.
    const append = size===1000 && lastSheet && runs.length>=previous.length &&
      !runs.slice(previous.length).some(r=>r.flow?.loss?.some(c=>c.index<previous.length)) &&
      previous.every((run,i)=>runs[i]===run);
    if (append && runs.length===previous.length) return lastContact;
    const sheet=append ? lastSheet : surface(size);
    let local;
    const holes=[];
    for(const [i,r] of runs.entries()){
      for(const change of r.flow?.loss||[])(holes[change.index]??=[]).push(...change.paths);
      if(r.flow?.resist?.length)(holes[i]??=[]).push(...r.flow.resist);
    }
    for (let i=append ? previous.length : 0;i<runs.length;i++) {
      const run=runs[i],tone=Math.pow(run.brush.strength??1,.86);
      for(const rim of run.flow?.rim||[])stamp(sheet,rim);
      if(!tone)continue;
      if (tone<1 || holes[i] || run.brush.mode === 'monotype' || run.brush.mode === 'coral' || run.strokes?.[0]?.reservoir) {
        local ??= surface(size);
        local.clearRect(0,0,size,size);
        for (const path of run.paths) stamp(run.under && path.knockout?sheet:local,path);
        for(const cut of holes[i]||[])stamp(local,{...cut,knockout:true});
        sheet.globalAlpha=tone;
        sheet.drawImage(local.canvas,0,0);
        sheet.globalAlpha=1;
      } else {
        // Shadows and reflections carry no pigment.
        for (const path of run.magnetic?.contact ?? run.paths) stamp(sheet,path);
      }
    }
    const alpha = sheet.getImageData(0,0,size,size).data;
    function read(x,y) {
      if (x<0 || y<0 || x>=size || y>=size) return 0;
      return alpha[4*(Math.floor(y)*size+Math.floor(x))+3]/255;
    }
    if (size === 1000) {
      previous = runs.slice();
      lastSheet = sheet;
      lastContact = read;
    }
    return read;
  }

  function noise(x) {
    let n = Math.imul(x ^ (x>>>16),0x7feb352d);
    n = Math.imul(n ^ (n>>>15),0x846ca68b);
    return ((n ^ (n>>>16))>>>0)/4294967296;
  }
  function sweep(points) {
    const centres = Nib.sampleStroke(points);
    const rows = [];
    for (let i=0; i<centres.length; i++) {
      const start = centres[Math.max(0,i-3)], end = centres[Math.min(centres.length-1,i+3)];
      const dx = end.x-start.x, dy = end.y-start.y;
      const span = Math.hypot(dx,dy) || 1;
      const nx = -dy/span, ny = dx/span;
      const a = centres[Math.max(0,i-1)], b = centres[i];
      const steps = Math.max(1,Math.ceil(b.s-a.s));
      const speed = clamp((end.s-start.s)/Math.max(3,end.t-start.t)/2.5);
      for (let k=1; k<=steps; k++) {
        const t = k/steps;
        rows.push({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,s:a.s+(b.s-a.s)*t,
          nx,ny,speed,pressure:b.p ?? .72});
      }
    }
    return rows;
  }

  // Trace each continuous patch as a pair of ragged banks.
  function ribbon() {
    let outline = '', left = [], right = [];
    function lift() {
      if (left.length>1) outline += 'M'+left.join('L')+'L'+right.reverse().join('L')+'Z';
      left = []; right = [];
    }
    function trail(p,x,y,r) {
      if (r < .05) { lift(); return; }
      left.push(xy(x+p.nx*r,y+p.ny*r));
      right.push(xy(x-p.nx*r,y-p.ny*r));
    }
    function finish() { lift(); return outline; }
    return {trail,lift,finish};
  }

  function layers(stroke,edge,amount,read) {
    // A short press bites into the ink with the same teeth as a long drag.
    let points=stroke.points;
    if(points.length===1) {
      const p=points[0], r=Math.min(18,stroke.width*.23);
      const pressed=Math.min(1,Math.max(0,((stroke.liftTime??p.t)-p.t)/600));
      points=[{...p,x:p.x-r*.4,y:p.y+r*.3},
        {...p,x:p.x+r*(.45+pressed),y:p.y-r*(.35+.73*pressed),t:p.t+55}];
    }
    const rows = sweep(points);
    const length = rows.at(-1)?.s || 0;
    if (length<1) return [];
    const span = Math.max(4, Math.min(stroke.width,160));
    const teeth = Math.max(2,Math.round(span/(6.5+edge*1.5)));
    const pitch = span/teeth;
    const paths = [];
    for (const reflected of stroke.mirror ? [false,true] : [false]) {
      const cut = ribbon(), ink = ribbon(), lip = ribbon();
      let touched = false;
      for (let j=0;j<teeth;j++) {
        const seed = Math.round(rows[0].x*37+rows[0].y*29)+j*4171;
        const offset = (j+.5+(noise(seed)-.5)*.32)*pitch-span/2;
        const radius = pitch*(.188+edge*.023)*(.68+.61*noise(seed+2));
        const reach = .15+1.16*noise(seed+5)**1.6;
        let load = 0, drag = 0, wet = 0, carry = 0;
        for (let i=0; i<rows.length; i++) {
          const p = rows[i], ds = i ? p.s-rows[i-1].s : 0;
          const tooth = noise(seed+i*53);
          const shift = offset+radius*(.17*Math.sin(p.s*.24+j)+.27*(tooth-.5));
          const x = p.x+p.nx*shift, y = p.y+p.ny*shift;
          const r = radius*(.59+.58*p.pressure)*(.77+tooth*.43);
          const across = delta => read(reflected ? 1000-x-p.nx*delta : x+p.nx*delta,y+p.ny*delta);
          const pickup = Math.max(across(0),across(.7*r),across(-.7*r));
          if (pickup>.12) {
            touched = true;
            // Keep a short margin around a contact for thin, oblique outlines.
            if (!carry) cut.trail(p,x+1.3*p.ny,y-1.3*p.nx,r*.85);
            cut.trail(p,x,y,r);
            carry = 2;
            wet += ds*pickup;
            load = Math.min(1,load+(.085+ds*.027)*pickup);
            drag = reach*amount*(30+171*p.speed+Math.min(wet*1.5,80));
            const bank = r*1.12;
            lip.trail(p,x+p.nx*bank,y+p.ny*bank,r*(.10+.17*tooth));
            ink.lift();
          } else {
            if (carry>0) {
              cut.trail(p,x,y,r);
              carry--;
            } else cut.lift();
            lip.lift();
            if (load<=0 || !drag) { ink.lift(); continue; }
            load = Math.max(0,load-ds/drag);
            const dry = noise(seed+Math.floor(p.s/3.8)*19);
            const tip = clamp((length-p.s)/Math.max(5,drag*.29));
            const stain = load*tip*(.54+.54*tooth);
            const skip = dry > .58+stain*.73;
            ink.trail(p,x,y,skip ? 0 : r*(.61+.56*amount)*stain**.74);
          }
        }
        cut.lift(); ink.lift(); lip.lift();
      }
      const rim = lip.finish(), tail = ink.finish();
      if (!touched) continue;
      const transform = reflected ? {transform:'translate(1000 0) scale(-1 1)'} : {};
      paths.push({d:cut.finish(),knockout:true,...transform});
      if (tail) paths.push({d:tail,fill:'#19191b',...transform});
      if (rim) paths.push({d:rim,fill:'#0f0f11',opacity:.89,...transform});
    }
    return paths;
  }
  globalThis.InkScraper = {layers,contact,stamp};
})();
