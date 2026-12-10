(() => {
  'use strict';
  const element = id => document.getElementById(id);
  const paper = element('paper');
  const surface = element('drawSurface');
  const drawing = element('drawing');
  const widthInput = element('width');
  const edgeInput = element('edge');
  const grainInput = element('grain');
  const samples = [...window.specimens,...window.paperStudies,window.dipStudy,window.foldStudy,window.foldSpeedStudy,window.inkStudy,window.reefStudy,window.textureStudy,window.windStudy,window.flatStudy,window.plumeStudy,window.magnetStudy,...Object.values(window.materialStudies)];
  const isMagnetStudy = sample => sample===window.magnetStudy || sample===window.plumeStudy;
  const exampleButtons = [...document.querySelectorAll('#examples [data-sample]')];
  let inkStyle = 'metal';
  const takesInkStyle = m => m === 'coral' || m === 'blow';
  function sampleState(index) {
    const sample = samples[index];
    if (sample.medium) {
      const brush=currentBrush(sample.medium);
      const strokes=sample.strokes.map(s=>s.brush ? s : {...s,brush});
      return {sample:index,strokes};
    }
    // The practice swatch uses the last flat-brush settings. Copy them to
    // the stroke so switching to a surface effect freezes the deposit.
    if (sample === window.flatStudy) {
      const {width,edge,amount}=tools.flat;
      return {sample:index,strokes:sample.strokes.map(s=>({...s,brush:{...s.brush,width,edge,amount}}))};
    }
    if (isMagnetStudy(sample)) {
      const {width,edge,amount}=tools.magnet;
      return {sample:index,strokes:sample.strokes.map(s=>({...s,brush:{...s.brush,width:Math.round(width*s.brush.width/129),edge,amount}}))};
    }
    const natural = (sample === window.reefStudy || sample === window.windStudy) && inkStyle === 'natural';
    const strokes = natural ? sample.strokes.map(s => takesInkStyle(s.brush?.mode)
      ? {...s,brush:{...s.brush,inkStyle}} : s) : sample.strokes;
    return {sample:index,strokes};
  }
  const storageKey = 'ligatura.sketch.v1';
  const baseWidth = 24;
  const minDistance = 0.65;
  const materials = {flat:'flatMode', ink:'inkMode', washi:'washiMode', dry:'dryMode', sheen:'sheenMode', chrome:'chromeMode', dip:'dipMode', fold:'foldMode',
    viscous:'viscousMode', monotype:'monotypeMode', coral:'coralMode', blow:'blowMode', water:'waterMode', agate:'agateMode', frost:'frostMode', magnet:'magnetMode', scrape:'scrapeMode'};
  const tools = {
    magnet: {name:'Магнитная стружка', width:129, amount:.88, edge:2.4, range:[22,202],
      size:'Высота пучков', detail:'Толщина стружки', label:'Густота',
      hint:'Медленно веди линию для высоких пучков. Ускорься, чтобы вытянуть тонкий хвост.'},
    flat: {name:'Плотная тушь', width:222, amount:.93, edge:2.9, range:[32,380],
      size:'Ширина кисти', detail:'Следы ворса', label:'Густота туши',
      hint:'Веди кисть медленно, чтобы край был ровным. Резко оторви её на ходу, и на конце останутся следы отдельных волосков.'},
    viscous: {name:'Тягучая тушь', width:55, amount:.76, edge:2.2, label:'Тягучесть',
      hint:'Проведи две дуги рядом или нарисуй узкую петлю. Между краями потянутся нити.'},
    monotype: {name:'Монотипия', width:86, amount:.84, edge:2.2, label:'Ветвление',
      hint:'Медленно проведи широкую дугу. Когда отпустишь перо, в туши проступят прожилки.'},
    coral: {name:'Коралл', width:112, amount:.86, edge:2.2, label:'Густота узора',
      hint:'Медленно проведи широкую дугу и отпусти перо. За секунду в туши вырастет узор.'},
    blow: {name:'Выдувание', width:66, amount:.83, edge:3.2, label:'Ветвление',
      hint:'Плавно веди струю по дуге. Поверни, чтобы она раздвоилась, или резко дёрни, чтобы разбить её на капли.'},
    water: {name:'Вода', width:151, amount:.92, edge:2.4, label:'Размыв', range:[35,245],
      size:'Диаметр капли', detail:'Неровность края',
      hint:'Коснись туши. Вода вытеснит пигмент к краям пятна. Потяни в сторону, чтобы вытянуть размыв.'},
    agate: {name:'Агат', width:156, amount:.92, edge:2.2, label:'Контраст', range:[42,245],
      size:'Ширина среза', detail:'Шаг колец',
      hint:'Веди вдоль широкого штриха. На изгибах кольца соединятся. Касание оставит маленький срез.'},
    frost: {name:'Иней', width:155, amount:.80, edge:2.2, label:'Ветвление', range:[35,240],
      size:'Размах кристаллов', detail:'Толщина ветвей',
      hint:'Потяни от края штриха на чистую бумагу. Чем дальше ведёшь, тем выше кристаллы.'},
    scrape: {name:'Соскоб', width:64, amount:.82, edge:2.2, label:'Длина следа',
      hint:'Коснись туши для насечки. Проведи поперёк штриха и вытяни тушь на чистую бумагу.'}
  };
  const nibNames = {ink:'Тушь',dry:'Сухое перо',sheen:'Отлив',chrome:'Хром',dip:'Двойные чернила',fold:'Складное перо',washi:'Впитывающая бумага'};
  const nibHints = {
    chrome:'Замедлись на повороте, чтобы изогнуть блик. Задержи перо на месте, и хром соберётся в каплю.',
    sheen:'Веди перо медленно, чтобы проступила медь. Задержи его на месте, чтобы собрать каплю.',
    ink:'Медленно проведи линию вниз, затем резко вытяни её вверх. Между краями останется тонкий просвет.',
    dry:'Ускорься на выходе из петли, чтобы перо оставило сухие штрихи.',
    washi:'Задержи перо на секунду и отпусти, чтобы тушь расплылась. Быстрый взмах оставит сухое остриё.',
    fold:'Проведи дугу медленно. Чтобы брызнула тушь, резко вытяни хвост и отпусти перо на ходу.',
    get dip() {
      return continuousDip ? 'Тушь и киноварь идут рядом по всей длине каждого штриха.' :
        'Киноварь постепенно заканчивается. Нажми «Макнуть перо», чтобы вернуть красный край.';
    }
  };
  let sampleInk = {mode:'fold',width:24,edge:2.2,amount:.73,grain:.72};
  function validBrush(b) {
    return b && typeof b.mode === 'string' && Object.hasOwn(materials,b.mode) &&
      [b.width,b.edge,b.amount,b.grain].every(Number.isFinite);
  }
  const dwellDelay = 340;
  const dwellGrowth = 1000;
  const finish = window.SigilFinish;
  const {editsInk,isTexture} = finish;
  const isSurfaceTool = m => m === 'magnet' || m === 'blow' || isTexture(m);
  const styleStudy = i => samples[i] === window.reefStudy || samples[i] === window.windStudy || samples[i]?.medium==='coral';
  const ns = 'http://www.w3.org/2000/svg';
  const defs = document.createElementNS(ns,'defs');
  defs.innerHTML = finish.defs + FlatInk.defs;
  paper.prepend(defs);
  const liveInk = document.createElementNS(ns,'g');
  liveInk.id = 'liveInk';
  liveInk.setAttribute('pointer-events','none');
  liveInk.style.display = 'none';
  drawing.after(liveInk);
  let doc = sampleState(1);
  let mirror = false;
  let mode = 'ink';
  let spread = .77;
  let dipAmount = .78;
  let continuousDip = true;
  let splatter = .73;
  let width = Number(widthInput.value);
  let standardWidth = width;
  let foldWidth;
  let edge = Number(edgeInput.value);
  let grain = Number(grainInput.value) / 100;
  // A polished reflection and a thirsty nib do not share a finish dial.
  const finishes = {chrome:.72,sheen:.72,dry:.72};
  let active = null;
  let replayFrame = 0;
  let growthFrame = 0;
  let growth = null;
  const growthTime = 1050;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let renderFrame = 0;
  let saveTimer = 0;
  let messageTimer = 0;
  const scaled = new WeakMap();
  let paintedRuns = [];
  let dipRemaining = 1;
  let dwellTimer = 0;
  let dwellFrame = 0;
  const undoStack = [], redoStack = [];

  let pulling=false, previewMetal=null;
  const lamp=MagneticLight.create({apply:relight, save:scheduleSave, announce, reduced:reducedMotion, busy:()=>!!active});
  function relight(){
    const {angle,style}=lamp.state;
    for (const r of paintedRuns) if(r.magnetic) InkMagnet.illuminate(r.probe || r.magnetic,angle,style,r.group);
    if(previewMetal) InkMagnet.illuminate(previewMetal,angle,style,element('nibPath'));
  }
  function restore() {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      if (!saved) return;
      lamp.restore(saved.light);
      if (saved.inkStyle === 'natural') inkStyle = 'natural';
      if (Number.isInteger(saved.sample) && samples[saved.sample]) doc = sampleState(saved.sample);
      else if (Array.isArray(saved.strokes) && saved.strokes.every(s => Array.isArray(s.points) && Number.isFinite(s.width) && s.points.length && s.points.every(p => Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.t)))) doc = {sample:null, strokes:saved.strokes};
      if (Number.isFinite(saved.width)) widthInput.value = saved.width;
      if (Number.isFinite(saved.edge)) edgeInput.value = saved.edge;
      if (Number.isFinite(saved.grain)) grainInput.value = Math.round(saved.grain * 100);
      width = Number(widthInput.value);
      standardWidth = width;
      if (Number.isFinite(saved.foldWidth)) foldWidth = Math.max(4,Math.min(144,saved.foldWidth));
      edge = Number(edgeInput.value);
      grain = Number(grainInput.value) / 100;
      for (const key of Object.keys(finishes)) {
        const value=saved.finishes?.[key];
        if(Number.isFinite(value)) finishes[key]=Math.min(1,Math.max(0,value));
        else if (saved.mode===key && key!=='chrome') finishes[key]=grain;
      }
      mirror = saved.mirror === true;
      mode = Object.hasOwn(materials,saved.mode) ? saved.mode : 'ink';
      if (Number.isFinite(saved.spread)) spread = Math.max(0,Math.min(1,saved.spread));
      continuousDip = saved.continuousDip !== false;
      if (Number.isFinite(saved.dipAmount)) dipAmount = Math.max(0,Math.min(1,saved.dipAmount));
      if (Number.isFinite(saved.splatter)) splatter = Math.max(0,Math.min(1,saved.splatter));
      for (const [key,tool] of Object.entries(tools)) {
        const savedTool = saved.tools?.[key];
        if (!savedTool) continue;
        const [lo,hi] = tool.range ?? [4,144];
        if (Number.isFinite(savedTool.width)) tool.width = Math.max(lo,Math.min(hi,savedTool.width));
        if (Number.isFinite(savedTool.amount)) tool.amount = Math.max(0,Math.min(1,savedTool.amount));
        if (Number.isFinite(savedTool.edge)) tool.edge = Math.max(.6,Math.min(5,savedTool.edge));
      }
      if (samples[doc.sample]?.medium || samples[doc.sample]===window.flatStudy || isMagnetStudy(samples[doc.sample])) doc=sampleState(doc.sample);
      if (validBrush(saved.sampleInk) && !editsInk(saved.sampleInk.mode)) sampleInk = saved.sampleInk;
      if (saved.dipReady && doc.sample === null) doc.dipReady = true;
      if (doc.sample === null) {
        // Older drafts had one brush for the entire sheet. Freeze that appearance
        // before a study link or the next tool selection changes the controls.
        const legacyBrush = currentBrush();
        if (legacyBrush.mode==='dip') Object.assign(legacyBrush,{continuous:false,amount:dipAmount});
        doc.strokes = doc.strokes.map(stroke => {
          if (validBrush(stroke.brush)) return stroke;
          return {...stroke,brush:legacyBrush};
        });
      }
    } catch { /* The studio also works with browser storage disabled. */ }
  }
  function lastDrawingIndex() {
    for (let i=undoStack.length-1; i>=0; i--) {
      const sheet=undoStack[i];
      if (sheet.sample===null) return sheet.strokes.length ? i : -1;
    }
    return -1;
  }
  function persist() {
    clearTimeout(saveTimer);
    saveTimer = 0;
    try {
      const settings = {};
      for (const [key,{width,amount,edge}] of Object.entries(tools)) settings[key] = {width,amount,edge};
      // A contact can outlive the save timer and still be cancelled. Only
      // persist a committed sheet, even when the first touch hides a sample.
      const settled = active?.before ?? doc;
      const draft = settled.sample===null ? settled : undoStack[lastDrawingIndex()] ?? settled;
      localStorage.setItem(storageKey, JSON.stringify({tools:settings,finishes,light:lamp.settings(),inkStyle,sampleInk,sample:draft.sample, strokes:draft.sample === null ? draft.strokes : undefined, dipReady:draft.dipReady, width:standardWidth, foldWidth, edge, grain, spread, dipAmount, continuousDip, splatter, mirror, mode}));
    } catch { announce('Браузер не смог сохранить черновик. Рисунок можно скачать.'); }
  }
  function scheduleSave() { clearTimeout(saveTimer); saveTimer = setTimeout(persist, 220); }
  function announce(message) {
    const status = element('status');
    clearTimeout(messageTimer);
    status.textContent = message;
    status.classList.toggle('visible', !!message);
    if (message) messageTimer = setTimeout(() => { status.classList.remove('visible'); status.textContent = ''; }, 2500);
  }
  function remember() {
    undoStack.push(doc);
    if (undoStack.length > 100) {
      // Browsing a long series of samples must not evict the drawing.
      undoStack.splice(lastDrawingIndex()===0 ? 1 : 0, 1);
    }
    redoStack.length = 0;
  }
  function scaleStroke(stroke, brushWidth) {
    if (brushWidth === baseWidth) return stroke;
    const scaledWidth = stroke.width * brushWidth / baseWidth;
    let copy = scaled.get(stroke);
    if (!copy || copy.width !== scaledWidth || copy.dropRadius !== stroke.dropRadius || copy.pools !== stroke.pools || copy.liftTime !== stroke.liftTime) {
      copy = {...stroke, width:scaledWidth};
      scaled.set(stroke, copy);
    }
    return copy;
  }
  function poolLayers(strokes, {mode,edge,amount}) {
    if (mode !== 'sheen') return [];
    const pools = [], reflected = [];
    for (const stroke of strokes) {
      if (!Array.isArray(stroke.pools)) continue;
      for (const pool of stroke.pools) {
        if (!pool || !(pool.index < stroke.points.length)) continue;
        pools.push(pool);
        if (stroke.mirror && Math.abs(500 - pool.x) > .25) reflected.push(pool);
      }
    }
    const paths = InkPools.layers(pools,edge,amount);
    if (reflected.length) {
      for (const path of InkPools.layers(reflected,edge,amount)) {
        paths.push({...path, transform:'translate(1000 0) scale(-1 1)'});
      }
    }
    return paths;
  }
  function materialAmount(mode) {
    if (mode === 'fold') return splatter;
    if (mode === 'dip') return continuousDip ? 1 : dipAmount;
    return mode === 'washi' ? spread : finishes[mode] ?? grain;
  }
  function currentBrush(m=mode) {
    if (tools[m]) {
      const {width,amount,edge} = tools[m];
      if(m==='magnet')return {mode:m,width,amount,edge,grain,filings:2};
      return {mode:m,width,amount,edge,grain,inkStyle:takesInkStyle(m) ? inkStyle : undefined};
    }
    const brush={mode:m,width:m==='fold' ? foldWidth ?? standardWidth : standardWidth,
      edge,amount:materialAmount(m),grain};
    if (m==='dip') brush.continuous=continuousDip;
    return brush;
  }
  function sameBrush(a,b) {
    return a === b || (a.mode === b.mode && a.width === b.width && a.edge === b.edge &&
      !!a.continuous === !!b.continuous && a.amount === b.amount && a.grain === b.grain && (a.inkStyle ?? 'metal') === (b.inkStyle ?? 'metal'));
  }
  function materialField(strokes,{mode,amount,inkStyle,continuous},openLast=false,remaining) {
    if (mode === 'fold' || mode === 'chrome' || mode === 'sheen' || tools[mode]) return {strokes,openLast,inkStyle};
    if (mode === 'dip') return DipLoad.from(strokes,amount,remaining,continuous);
    if (mode === 'washi' && amount>0) return InkWater.from(strokes,openLast);
    return {strokes,openLast};
  }
  function usesLiveOverlay(mode) { return mode === 'washi' || mode === 'dip' || mode === 'fold' || mode === 'ink' || mode === 'dry'; }
  function materialOutline(strokes,mode) {
    return mode === 'fold' || mode === 'chrome' || mode === 'sheen' || tools[mode] ? '' : Nib.path(strokes);
  }
  function brushRuns(strokes) {
    const previewBrush = editsInk(mode) ? sampleInk : currentBrush();
    const runs = [];
    for (const stroke of strokes) {
      const brush = stroke.brush ?? previewBrush;
      const previous = runs[runs.length-1];
      // Neighbouring strokes of one brush still weld where their outlines meet.
      if (previous && !stroke.testStrip && !previous.strokes[0].testStrip && !editsInk(brush.mode) && brush.mode !== 'magnet' && brush.mode !== 'flat' && brush.mode !== 'monotype' && brush.mode !== 'coral' && sameBrush(previous.brush,brush)) previous.strokes.push(stroke);
      else runs.push({brush,strokes:[stroke]});
    }
    return runs;
  }
  function paintRun(run, previous, openLast, initialInk, printed) {
    const {strokes,brush} = run;
    const progress = growth?.stroke === strokes[0] ? growth.progress : 1;
    const freshDrop = brush.mode === 'blow' && !!strokes[0].dropRadius;
    const freshMark = freshDrop || (isTexture(brush.mode) && strokes[0].reservoir);
    const dependsOnPaper = (editsInk(brush.mode) && !freshMark) || brush.mode === 'viscous';
    const source = dependsOnPaper ? printed.at(-1) : undefined;
    if (previous && sameBrush(brush,previous.brush) && openLast === previous.openLast &&
        progress === previous.progress && source === previous.source && initialInk === previous.initialInk && strokes.length === previous.strokes.length &&
        strokes.every((s,i) => s === previous.strokes[i] && s !== active?.stroke)) return previous;

    const scaledStrokes = strokes.map(s => scaleStroke(s,brush.width));
    const geometry = materialOutline(scaledStrokes,brush.mode);
    const field = materialField(scaledStrokes,brush,openLast,initialInk);
    if (brush.mode === 'coral' || isTexture(brush.mode)) {
      const tap = openLast && strokes[0].points.length===1 && !reducedMotion.matches;
      field.progress = tap ? .15 : progress;
      if (brush.mode === 'frost' && openLast && !reducedMotion.matches) {
        const pts=strokes[0].points;
        // A curve returning to the origin must not shrink a developed crystal.
        let length=0;
        for(let i=1;i<pts.length && length<60;i++)
          length+=Math.hypot(pts[i].x-pts[i-1].x,pts[i].y-pts[i-1].y);
        field.progress=Math.min(1,.15+length/68);
      }
    }
    if (editsInk(brush.mode)) field.contact = freshMark ? () => 0 : InkScraper.contact(printed);
    if (brush.mode === 'viscous') field.prior = printed.flatMap(r => r.scaledStrokes);
    let paths, magnetic;
    if (brush.mode === 'magnet') {
      const tap=openLast && strokes[0].points.length===1 && !reducedMotion.matches;
      magnetic=InkMagnet.build(scaledStrokes[0],brush.edge,brush.amount,{open:openLast,progress:tap ? .14 : progress});
      InkMagnet.illuminate(magnetic,lamp.state.angle,lamp.state.style);
      paths=magnetic.paths;
    } else {
      paths=finish.layers(geometry,brush.mode,brush.edge,brush.amount,field,brush.grain)
        .concat(poolLayers(strokes,brush));
    }
    const group = previous?.brush.mode === brush.mode ? previous.group : document.createElementNS(ns,'g');
    // A fresh drop is a separate print and needs no mask on earlier strokes.
    const under = finish.paintPrint(group,paths,freshMark ? 'drop' : brush.mode,'ink-cut-'+printed.length);
    return {...run,group,under,paths,magnetic,scaledStrokes,source,openLast,progress,initialInk,remaining:field?.remaining};
  }
  function compose(runs) {
    // A cut affects only marks made before that gesture. Later ink goes on top.
    let stack = [];
    for (const run of runs) {
      if (run.under) {
        run.under.replaceChildren(...stack);
        stack = [];
      }
      stack.push(run.group);
    }
    drawing.replaceChildren(...stack);
  }
  function render(strokes = doc.strokes, openLast=false) {
    liveInk.style.display = 'none';
    const runs = brushRuns(strokes);
    const printed = [];
    let remaining;
    for (let i=0; i<runs.length; i++) {
      // A continuously fed stroke neither spends nor replenishes the manual pen.
      const dipping = runs[i].brush.mode === 'dip' && !runs[i].brush.continuous;
      const run = paintRun(runs[i],paintedRuns[i],openLast && i === runs.length-1,
        dipping ? remaining : undefined,printed);
      printed.push(run);
      if (dipping) remaining = run.remaining;
    }
    if (printed.length !== paintedRuns.length || printed.some((r,i) => r.group !== paintedRuns[i].group || r.under !== paintedRuns[i].under)) compose(printed);
    paintedRuns = printed;
    dipRemaining = remaining ?? 1;
    if (mode === 'dip') showInkLevel(freshDip() ? 1 : dipRemaining);
  }
  // Keep the high-frequency preview outside the printable SVG. A finished
  // stroke, all saved geometry and any material under a cut stay in vector form.
  const filings=element('filings');
  let liveContext=null;
  function beginPreview(){
    if(typeof Path2D!=='function' || !filings.getContext)return null;
    if(!liveContext)liveContext=filings.getContext('2d');
    if(!liveContext)return null;
    if(filings.hidden){
      const resolution=Math.min(1400, Math.round(1000/active.matrix.scale * (window.devicePixelRatio||1)));
      if(filings.width!==resolution || filings.height!==resolution)filings.width=filings.height=resolution;
      liveContext.setTransform(resolution/1000,0,0,resolution/1000,0,0);
      filings.hidden=false;
    }
    liveContext.clearRect(0,0,1000,1000);
    return liveContext;
  }
  // The hand magnet temporarily deflects nearby tufts. The stored print,
  // its collision mask and the undo stack stay untouched.
  function probeField(point) {
    let top=paintedRuns.length-1;
    while(top>=0 && paintedRuns[top].magnetic)top--;
    let ctx=null;
    for(const [i,r] of paintedRuns.entries()){
      if(!r.magnetic)continue;
      const s=r.scaledStrokes[0], {edge,amount}=r.brush;
      const reach=2.2*s.width+110;
      const near=point && s.points.some(p=>Math.abs(p.y-point.y)<reach &&
        (Math.abs(p.x-point.x)<reach || s.mirror && Math.abs(1000-p.x-point.x)<reach));
      const field=near && s.mirror && Math.abs(1000-point.x-s.points[0].x)<Math.abs(point.x-s.points[0].x)?
        {...point,x:1000-point.x}:point;
      // Preserve paint order. The overlay can only contain the topmost runs.
      if(near && i>top && !ctx)ctx=beginPreview();
      if(ctx){
        r.group.setAttribute('display','none');
        InkMagnet.preview(ctx,s,edge,amount,{field:near ? field : null},lamp.state);
        continue;
      }
      r.group.removeAttribute('display');
      if(!near&&!r.probe)continue;
      r.probe=near ? InkMagnet.build(s,edge,amount,{field}) : null;
      const model=r.probe||r.magnetic;
      InkMagnet.illuminate(model,lamp.state.angle,lamp.state.style);
      finish.paintLayers(r.group,model.paths);
    }
    if(!ctx)filings.hidden=true;
  }
  function renderSoon() {
    if (renderFrame) return;
    renderFrame = requestAnimationFrame(() => {
      renderFrame = 0;
      if (active?.probe) {probeField(active.point);return;}
      if (active?.stroke?.brush.mode==='magnet') {
        const ctx=beginPreview();
        if(ctx){
          const {stroke}=active, {width,edge,amount}=stroke.brush;
          const progress=stroke.points.length===1 && !reducedMotion.matches ? .14 : 1;
          InkMagnet.preview(ctx,scaleStroke(stroke,width),edge,amount,{open:true,progress},lamp.state);
          return;
        }
      }
      if (active && usesLiveOverlay(active.stroke.brush.mode)) {
        // Only the moving nib needs painting. The welded print is rebuilt on lift.
        render();
        const brush = active.stroke.brush;
        const stroke = [scaleStroke(active.stroke,brush.width)];
        const path = materialOutline(stroke,brush.mode);
        if (brush.mode === 'dip') {
          const field = materialField(stroke,brush,true,dipRemaining);
          finish.paint(liveInk,path,'dip',brush.edge,brush.amount,field,brush.grain);
          showInkLevel(field.remaining);
        } else if (brush.mode !== 'washi') {
          finish.paint(liveInk,path,brush.mode,brush.edge,brush.amount,materialField(stroke,brush,true),brush.grain);
        } else finish.paint(liveInk,path,'ink',brush.edge,brush.grain,{strokes:stroke,openLast:true});
        liveInk.style.display = '';
      } else {
        render(active ? [...doc.strokes, active.stroke] : doc.strokes, !!active);
      }
    });
  }
  function grows(stroke) {
    const brush = stroke.brush ?? (editsInk(mode) ? sampleInk : currentBrush());
    if (reducedMotion.matches) return false;
    return (brush.mode === 'coral' && brush.amount > 0) ||
      ((isTexture(brush.mode) || brush.mode==='magnet') && stroke.points.length === 1);
  }
  function bloom(stroke,elapsed) {
    // Each frame advances the same simulation. Fast and slow devices end on the same paths.
    const start = stroke.points.length===1 ? .15 : 0;
    const progress = start+(1-start)*Math.floor(elapsed*25/growthTime)/25;
    return progress < 1 ? {stroke,progress:Math.max(0,progress)} : null;
  }
  function startGrowth(stroke) {
    const start = performance.now();
    growth = bloom(stroke,0);
    function advance(now) {
      const next = bloom(stroke,now-start);
      if (next?.progress !== growth.progress) {
        growth = next;
        render();
      }
      growthFrame = next ? requestAnimationFrame(advance) : 0;
    }
    growthFrame = requestAnimationFrame(advance);
  }
  function stopReplay() {
    if (!replayFrame && !growthFrame) return;
    cancelAnimationFrame(growthFrame);
    growthFrame = 0;
    growth = null;
    cancelAnimationFrame(replayFrame);
    replayFrame = 0;
    replayButton.classList.remove('playing');
    replayButton.querySelector('span').textContent = 'Ход пера';
    replayButton.title = 'Показать, как нарисован знак';
    replayButton.setAttribute('aria-pressed','false');
    render();
  }
  function freshDip() {
    return doc.sample !== null || doc.dipReady === true || !doc.strokes.some(s=>s.brush?.mode === 'dip' && !s.brush.continuous && typeof s.dip === 'boolean');
  }
  function showInkLevel(level) {
    if (continuousDip) return;
    const percent = dipAmount > 0 ? Math.round(level*100) : 0;
    const button = element('dipNib');
    button.style.setProperty('--dip-level',percent+'%');
    button.title = 'Остаток киновари в пере — '+percent+'%. Макнуть перо — D (В).';
  }
  function syncInkwell() {
    element('dipField').hidden = mode !== 'dip';
    if (mode !== 'dip') return;
    const feed = element('continuousDip');
    feed.setAttribute('aria-pressed',String(continuousDip));
    feed.disabled = !!active;
    const button = element('dipNib');
    button.hidden = continuousDip;
    if (continuousDip) return;
    const armed = dipAmount > 0 && !active && freshDip();
    button.setAttribute('aria-pressed',String(armed));
    button.disabled = !!active || armed || dipAmount === 0;
    element('dipLabel').textContent = dipAmount === 0 ? 'Без киновари' : armed ? 'Перо заправлено' : 'Макнуть перо';
    if (!active) showInkLevel(armed ? 1 : dipRemaining);
  }
  const replayButton = element('replay');
  const gestureButton = element('showGesture');
  const guide = element('blowGuide');

  function revealPaper() {
    const desk = paper.closest('.desk');
    const bounds = desk.getBoundingClientRect();
    if (bounds.top < 0 || bounds.top > innerHeight*.5) desk.scrollIntoView({block:'start'});
  }
  function showGesture(show) {
    const visible = show && mode === 'blow' && !active;
    gestureButton.setAttribute('aria-pressed',String(visible));
    gestureButton.textContent = visible ? 'Скрыть жест' : 'Показать жест';
    guide.setAttribute('display',visible ? 'inline' : 'none');
    if (!visible) return;
    // Pick a real patch near the middle, then aim into open space. The guide
    // is a sibling of the ink so it never reaches hit testing, history or export.
    const read = InkScraper.contact(paintedRuns);
    const reef = samples[doc.sample] === window.reefStudy;
    const target = reef ? {x:602,y:310} : {x:438,y:531};
    let start = InkBlow.pickup([target],22,read);
    if (!start && doc.strokes.length) {
      let best = Infinity;
      for (let y=25;y<980;y+=5) for (let x=25;x<980;x+=5) {
        const d=(x-target.x)**2+(y-target.y)**2;
        if (d<best && read(x,y)>.5) { best=d; start={x,y}; }
      }
    }
    element('guideDot').style.display = start ? 'none' : '';
    const {x,y}=start || {x:340,y:570};
    let degrees=0, best=Infinity;
    for (let i=0;i<16;i++) {
      const angle = (i-1)*Math.PI/8;
      let score=i*.04;
      for (let d=45;d<=315;d+=9) {
        const a=x+Math.cos(angle)*d, b=y+Math.sin(angle)*d;
        score+=a<32||a>968||b<32||b>968 ? 30 : read(a,b);
      }
      if (score<best) { best=score; degrees=(i-1)*22.5; }
    }
    guide.setAttribute('transform','translate('+x+' '+y+') rotate('+degrees+')');
  }
  function sync() {
    if (!active && !doc.strokes.length && mode === 'scrape') {
      mode = sampleInk.mode;
      updateControls();
      announce('На чистом листе снова можно рисовать пером.');
    }
    if (mode !== 'blow' || active) showGesture(false);
    gestureButton.hidden = mode !== 'blow';
    element('inkStyleField').hidden = !takesInkStyle(mode) && !styleStudy(doc.sample);
    const study = studyForMode();
    element('tryTexture').textContent = samples[doc.sample] === study ? 'Оживить' : 'На образце';
    element('tryTexture').title=(samples[doc.sample]===study ? 'Показать ход пера' : 'Открыть образец')+' · '+(tools[mode]?.name ?? nibNames[mode]);
    element('naturalStyle').setAttribute('aria-pressed',String(inkStyle === 'natural'));
    element('metalStyle').setAttribute('aria-pressed',String(inkStyle === 'metal'));
    syncInkwell();
    const hasArt = !!doc.strokes.length || !!active;
    const name = doc.sample === null ? (hasArt ? 'Свой знак' : 'Чистый лист') : samples[doc.sample].name;
    element('sampleName').textContent = name;
    element('sampleName').title = name;
    const canReturn = doc.sample!==null && lastDrawingIndex()>=0;
    element('sampleTag').hidden = doc.sample===null || canReturn;
    element('returnDrawing').hidden = !canReturn;
    let paperHint = hasArt ? 'На повороте замедлись, затем быстро вытяни кончик.' : 'Нарисуй петлю мышью, пальцем или пером.';
    if (doc.sample !== null) paperHint = 'Проведи по листу пальцем или мышью.';
    if (samples[doc.sample] === window.inkStudy) {
      paperHint = 'Включи «Ход пера», чтобы увидеть монотипию, тягучую тушь и соскоб по очереди.';
    }
    if (mode === 'fold' && samples[doc.sample] === globalThis.foldSpeedStudy) {
      paperHint = 'Нажим одинаковый. Включи «Ход пера», чтобы увидеть, где рука ускорилась.';
    }
    if (samples[doc.sample] === window.reefStudy) {
      paperHint = 'Включи «Ход пера», чтобы увидеть, как растёт узор и разлетаются струйки туши.';
    }
    if (mode === 'blow') {
      paperHint = samples[doc.sample]===window.windStudy ? 'Слева направо — плавная дуга, поворот и рывок. Нажми «Ход пера», чтобы увидеть разницу.' :
        'Коснись листа для капли, задержи палец для крупной. Потяни по дуге или резко смени направление.';
    } else if (isTexture(mode)) {
      paperHint = tools[mode].hint;
      if (!hasArt) paperHint = {water:'Коснись листа. На чистой бумаге капля появится вместе с тушью.',
        agate:'Проведи плавную дугу. На чистой бумаге «Агат» сам оставит слой туши.',
        frost:'Коснись листа, чтобы вырастить снежинку. Потяни, чтобы вытянуть один из лучей.'}[mode];
    } else if (mode === 'flat') {
      paperHint = samples[doc.sample]===window.flatStudy ?
        'Попробуй «Воду» на этом мазке или проведи кистью по листу, чтобы начать свой рисунок.' :
        'Сделай мазок. Попробуй «Воду» в середине, а «Иней» на краю.';
    } else if (mode === 'coral' && doc.sample === null) {
      paperHint = 'Чем медленнее ведёшь перо, тем больше места для узора.';
    } else if (mode === 'scrape') {
      paperHint = hasArt ? 'Можно соскоблить тушь прямо с рисунка. Отмена вернёт её на место.' : 'Сначала нарисуй штрих другой кистью или выбери образец.';
    } else if (doc.sample === null && tools[mode]) {
      paperHint = mode === 'viscous' ? 'Чем ближе штрихи, тем легче их соединить.' : 'На широких участках лучше всего видны прожилки.';
    }
    if (samples[doc.sample]?.medium===mode && tools[mode]) paperHint = tools[mode].hint;
    if (nibHints[mode] && (doc.sample === null || samples[doc.sample]?.medium === mode)) paperHint = nibHints[mode];
    if (mirror && !editsInk(mode)) paperHint = 'Рисуй с одной стороны от оси — штрих появится и с другой.';
    const hasMetal=active?.stroke?.brush.mode==='magnet'||doc.strokes.some(s=>s.brush?.mode==='magnet');
    if(!hasMetal)pulling=false;
    lamp.show(hasMetal,mode==='magnet');
    paper.closest('.desk').classList.toggle('has-metal',hasMetal || mode==='magnet' || !!active?.before?.strokes.some(s=>s.brush?.mode==='magnet'));
    surface.classList.toggle('pulling',pulling);
    element('magnetPull').setAttribute('aria-pressed',String(pulling));
    if(pulling)paperHint='Проведи рядом со стружкой. Отпусти, и пучки вернутся на место. Нажми «Магнит» ещё раз для рисования.';
    else if(mode==='magnet' && isMagnetStudy(samples[doc.sample]))
      paperHint='Включи «Магнит» и проведи над гребнем, чтобы притянуть стружку.';
    else if(mode==='magnet')paperHint=hasMetal?
      'Двигай свет ползунком. Нажми «Магнит» и веди по листу, чтобы притянуть стружку.':
      'Коснись листа, чтобы собрать пучок, или проведи плавную линию. Под рисунком появится ползунок света.';
    if (doc.sample!==null && !pulling) {
      if (editsInk(mode)) paperHint = 'Попробуй прямо на образце. ' + paperHint;
      else if (samples[doc.sample]!==window.flatStudy) paperHint += ' Первый штрих заменит образец.';
    }
    element('paperHint').textContent = paperHint;
    element('undo').disabled = !undoStack.length;
    element('redo').disabled = !redoStack.length;
    for (const id of ['clear','export','replay']) element(id).disabled = !hasArt;
    element('mirror').setAttribute('aria-pressed',String(mirror));
    element('mirrorGuide').style.display = mirror ? '' : 'none';
    element('mirrorGuide').style.visibility = mirror ? 'visible' : 'hidden';
    for (const button of exampleButtons) {
      const selected = doc.sample === Number(button.dataset.sample);
      button.classList.toggle('active',selected);
      button.setAttribute('aria-pressed',String(selected));
    }
  }
  function changeDocument(next) {
    if (active) return;
    stopReplay(); pulling=false; remember(); doc = next;
    render(); sync(); showGesture(mode === 'blow' && samples[doc.sample]!==window.windStudy); scheduleSave();
  }
  function history(from, to, count=1) {
    if (active || !from.length) return;
    stopReplay(); showGesture(false); pulling=false;
    while (count-- > 0 && from.length) { to.push(doc); doc = from.pop(); }
    if (styleStudy(doc.sample)) doc = sampleState(doc.sample);
    render(); sync(); scheduleSave();
  }
  const undo = () => history(undoStack, redoStack);
  const redo = () => history(redoStack, undoStack);

  function previewStroke() {
    if (mode === 'flat') {
      return PenGesture(width*.177,[22,63,.78,.58],[
        [102,4,155,85,270,29,.53,2.62]
      ]);
    }
    if (mode === 'coral') {
      return PenGesture(width*.245,[13,68,.04,.41],[
        [71,38,96,23,152,47,1,.33],
        [203,64,230,63,288,24,.045,1.6]
      ]);
    }
    if (mode === 'monotype') {
      return PenGesture(width*.56,[21,63,.18,.38],[
        [44,63,59,30,91,32,.91,.35],[118,33,143,64,169,58,.78,.42],
        [214,58,245,40,277,37,.10,2.4]
      ]);
    }
    if (mode === 'fold') {
      return PenGesture(width*.78,[21,63,.18,.38],[
        [44,63,59,25,91,28,.91,.35],
        [118,29,143,69,169,63,.78,.42],
        [194,61,214,44,235,37,.10,2.4]
      ]);
    }
    const points = [];
    for (let i=0; i<=80; i++) {
      const u = i/80;
      points.push({x:20+260*u, y:49-19*Math.sin(u*2*Math.PI-.24)-9*u, p:.14+.86*Math.sin(u*Math.PI)**.8, t:i*6});
    }
    return {points, width:width*.76, mirror:false};
  }
  function updateControls() {
    const absorbent = mode === 'washi';
    const dipped = mode === 'dip';
    const folded = mode === 'fold';
    const usingInk = absorbent || mode === 'ink';
    const tool = tools[mode];
    const scraper = mode === 'scrape';
    const brush = currentBrush();
    width = brush.width;
    widthInput.min = String(tool?.range?.[0] ?? 4);
    widthInput.max = String(tool?.range?.[1] ?? (folded || tool ? 144 : 72));
    element('settings').dataset.surface = String(mode === 'flat' || isSurfaceTool(mode));
    widthInput.value = String(width);
    edgeInput.value = String(brush.edge);
    element('brushHeading').textContent = tool?.name ?? nibNames[mode];
    element('widthLabel').textContent = tool?.size ?? (scraper ? 'Ширина скребка' : mode === 'blow' ? 'Ширина струи' : 'Ширина пера');
    element('edgeLabel').textContent = tool?.detail ?? (scraper ? 'Шаг зубцов' : mode === 'blow' ? 'Толщина струек' : mode==='chrome' ? 'Толщина канта' : tool || folded ? 'Кромка пера' : 'Толщина контура');
    grainInput.value = String(Math.round(brush.amount*100));
    for (const input of [widthInput, edgeInput, grainInput]) input.style.setProperty('--fill', `${(input.value-input.min)/(input.max-input.min)*100}%`);
    element('widthValue').textContent = String(width);
    element('edgeValue').textContent = brush.edge.toLocaleString('ru-RU',{maximumFractionDigits:1});
    element('grainValue').textContent = grainInput.value + '%';
    element('grainField').hidden = dipped && continuousDip;
    element('grainLabel').textContent = tool?.label ?? (folded ? 'Разлёт брызг' : dipped ? 'Запас киновари' : absorbent ? 'Растекание' : mode === 'chrome' ? 'Полировка' : mode === 'sheen' ? 'Сила отлива' : mode === 'dry' ? 'Сухость' : 'Фактура');
    element('paperField').hidden = !usingInk;
    element('smoothPaper').setAttribute('aria-pressed',String(mode === 'ink'));
    element('absorbentPaper').setAttribute('aria-pressed',String(absorbent));
    const hint = element('materialHint');
    hint.textContent = tool?.hint ?? nibHints[mode];
    if (isTexture(mode)) hint.textContent = 'На чистой бумаге инструмент сам добавит тушь.';
    hint.hidden = !hint.textContent;
    syncInkwell();
    element('nibPreview').parentElement.dataset.material = mode;
    const preview = [previewStroke()];
    if (mode === 'viscous') {
      preview[0] = PenGesture(width*.49,[15,52,.09,.55],[[66,-2,133,49,250,12,.5,.5]]);
      preview.push(PenGesture(width*.54,[65,85,.13,.49],[[132,50,223,84,285,32,.27,.44]]));
    }
    const previewPath = element('nibPath');
    previewMetal=null;
    let previewEdge = brush.edge*.81;
    if (dipped || mode==='coral' || mode==='monotype') {
      // Show a full pen gesture at thumbnail scale.
      const zoom = dipped ? 2.7 : 2;
      const stroke = preview[0];
      stroke.width *= zoom;
      stroke.points = stroke.points.map(p=>({x:p.x*zoom,y:p.y*zoom,p:p.p,t:p.t*zoom}));
      previewPath.setAttribute('transform',`scale(${1/zoom})`);
      previewEdge *= zoom;
    } else previewPath.removeAttribute('transform');
    let paths;
    if (mode==='magnet') {
      const tip={...window.magnetStudy.strokes[0],width};
      previewMetal=InkMagnet.build(tip,brush.edge,brush.amount);
      InkMagnet.illuminate(previewMetal,lamp.state.angle,lamp.state.style);
      previewPath.setAttribute('transform','translate(0 -103) scale(.3)');
      finish.paintLayers(previewPath,previewMetal.paths);
    } else if (isTexture(mode)) {
      const frost = mode==='frost';
      const gesture = mode==='water' ? [[131,47]] : frost ? [[114,80],[147,19]] : [[81,60],[129,42],[211,38]];
      const tip={points:gesture.map(([x,y],i)=>({x:x*2,y:y*2,t:i*120,p:null})),
        width:width*.81,mirror:false,reservoir:true};
      previewPath.setAttribute('transform','scale(.5)');
      paths=InkFacets.layers(tip,mode,brush.edge,brush.amount,()=>0);
      finish.paintPrint(previewPath,paths,'drop','effect-preview');
    } else if (mode === 'blow') {
      const base = InkBlow.dropLayers(52,51,17,inkStyle);
      const contact = InkScraper.contact([{brush:{mode:'fold'},paths:base}],300);
      const drag = PenGesture(width*.48,[52,51,.5,.8],[[95,48,172,47,249,45,.72,2.6]]);
      paths = InkBlow.puff(drag,previewEdge,brush.amount,contact,inkStyle);
      const under = finish.paintPrint(previewPath,paths,mode,'blow-preview');
      finish.paintLayers(under,base);
    } else if (scraper) {
      const swatch = PenGesture(50,[17,64,.05,.5],[[103,1,156,27,183,36,1,.3],[218,45,265,58,287,32,.04,1]]);
      const base = FoldBody.layers([swatch],2.2);
      const contact = InkScraper.contact([{brush:{mode:'fold'},paths:base}],300);
      const drag = PenGesture(width*.61,[172,7,.5,.64],[[166,24,138,64,113,90,.77,2.4]]);
      paths = InkScraper.layers(drag,brush.edge,brush.amount,contact);
      const under = finish.paintPrint(previewPath,paths,mode,'scrape-preview');
      finish.paintLayers(under,base);
    } else {
      paths = finish.layers(materialOutline(preview,mode),mode,previewEdge,brush.amount,materialField(preview,brush),grain);
      finish.paintPrint(previewPath,paths,mode,'nib-preview-cut');
    }
    for (const [key,id] of Object.entries(materials)) element(id).setAttribute('aria-pressed',String(mode === key));
  }
  function setInkStyle(style) {
    if (active || style === inkStyle) return;
    stopReplay();
    inkStyle = style;
    // Only the demonstration is restyled. Real marks carry their own ink.
    if (styleStudy(doc.sample)) doc = sampleState(doc.sample);
    if (['natural','metal','reef'].includes(linkedMode())) {
      const url = new URL(window.location.href);
      if (studyHash.test(url.hash)) url.hash = style;
      if (url.searchParams.has('ink')) url.searchParams.set('ink',style);
      window.history.replaceState(null,'',url);
    }
    updateControls(); render(); sync(); scheduleSave();
    if (mode === 'blow' && samples[doc.sample]!==window.windStudy) showGesture(true);
  }
  function setMode(next,preview=true) {
    if (active) return;
    if (next === 'scrape' && !doc.strokes.length) {
      doc=sampleState(samples.indexOf(window.materialStudies.scrape));
    }
    if (mode === next && next !== 'blow') {
      if(pulling){pulling=false;sync()}
      if(preview && innerWidth<731) revealPaper();
      return;
    }
    pulling=false;
    stopReplay();
    if (editsInk(next) && !editsInk(mode)) sampleInk = currentBrush();
    mode = next;
    if (preview && doc.sample!==null) {
      const shown=samples[doc.sample];
      // A plain specimen follows the nib. Surface tools can still work on
      // a chosen base (e.g. the flat brush) without replacing it first.
      const demo=!!shown.medium || doc.sample===1 || shown===window.textureStudy;
      const fixed=shown.strokes.some(s=>s.brush);
      if (demo || (!editsInk(mode) && (fixed || mode==='magnet' || mode==='flat'))) {
        doc=sampleState(samples.indexOf(studyForMode()));
      }
    }
    const linked = linkedMode();
    if (linked && mode !== linked) {
      const query = (window.location.search || '').slice(1).split('&').filter(part => part && !studyQuery.test(part)).join('&');
      const hash = studyHash.test(window.location.hash) ? '' : window.location.hash;
      window.history.replaceState(null,'',window.location.pathname+(query ? '?'+query : '')+(hash || ''));
    }
    updateControls(); sync();
    if (mode === 'blow') {
      render(); showGesture(samples[doc.sample]!==window.windStudy); revealPaper();
    } else if (mode==='magnet'){
      render(); revealPaper();
      if(isMagnetStudy(samples[doc.sample]))lamp.intro();
    } else if (isTexture(mode) || mode === 'flat') {
      render(); revealPaper();
    } else {
      renderSoon();
      if(preview && innerWidth<731) revealPaper();
    }
    scheduleSave();
  }
  function sliderChange() {
    if(active){updateControls();return;}
    stopReplay();
    if (tools[mode]) {
      const tool = tools[mode];
      tool.width = Number(widthInput.value);
      tool.edge = Number(edgeInput.value);
      tool.amount = Number(grainInput.value)/100;
      if (samples[doc.sample]?.medium===mode || (mode==='flat' && samples[doc.sample]===window.flatStudy) ||
          (mode==='magnet' && isMagnetStudy(samples[doc.sample]))) doc=sampleState(doc.sample);
      updateControls(); renderSoon(); scheduleSave();
      return;
    }
    width = Number(widthInput.value);
    if (mode === 'fold') foldWidth = width;
    else standardWidth = width;
    edge = Number(edgeInput.value);
    if (mode === 'washi') spread = Number(grainInput.value)/100;
    else if (mode === 'dip') {
      if (!continuousDip) dipAmount = Number(grainInput.value)/100;
    } else if (mode === 'fold') splatter = Number(grainInput.value)/100;
    else if (Object.hasOwn(finishes,mode)) finishes[mode]=Number(grainInput.value)/100;
    else grain = Number(grainInput.value)/100;
    if (samples[doc.sample]?.medium===mode) doc=sampleState(doc.sample);
    updateControls();
    renderSoon();
    scheduleSave();
  }
  function pointerPoint(e, matrix) {
    const x = (e.clientX-matrix.left)*matrix.scale;
    const y = (e.clientY-matrix.top)*matrix.scale;
    const p = e.pointerType === 'pen' && e.pressure > 0 ? Math.min(1,e.pressure) : null;
    return {x:Math.round(x*10)/10, y:Math.round(y*10)/10, p, t:e.timeStamp};
  }
  function clearDwell() {
    clearTimeout(dwellTimer);
    cancelAnimationFrame(dwellFrame);
    dwellTimer = dwellFrame = 0;
  }
  function updateDeposit(now) {
    const dwell = active?.dwell;
    if (!dwell) return;
    const strength = Math.min(1, Math.round((now - dwell.start - dwellDelay) / dwellGrowth * 48) / 48);
    if (strength <= 0 || dwell.pool?.strength === strength) return;
    if (active.stroke.brush.mode==='blow') {
      if (!active.stroke.dropRadius || active.stroke.points.length!==1) return;
      active.stroke.dropRadius=dropSize(active.stroke)*(1+strength*.72);
      dwell.pool={strength};
      renderSoon();
      return;
    }
    if (!dwell.pool) {
      const {x,y,index,angle} = dwell;
      dwell.pool = {x,y,index,angle,strength};
      (active.stroke.pools ??= []).push(dwell.pool);
    } else {
      dwell.pool.strength = strength;
    }
    renderSoon();
  }
  function growDeposit(now) {
    dwellFrame = 0;
    if (!active?.dwell) return;
    updateDeposit(now);
    if (active.dwell.pool?.strength !== 1) dwellFrame = requestAnimationFrame(growDeposit);
  }
  function trackDwell(point, now) {
    if (mode !== 'sheen' && mode !== 'chrome' && mode !== 'blow') return;
    if (mode==='blow' && active.stroke.points.length>1) { clearDwell(); return; }
    if (mode==='blow' && !active.stroke.dropRadius) return;
    const previous = active.dwell;
    if (previous && Math.hypot(point.x-previous.x,point.y-previous.y) < active.dwellRadius) return;
    if (previous) updateDeposit(now);
    clearDwell();
    const angle = previous ? Math.atan2(point.y-previous.y,point.x-previous.x) : -Math.PI / 3;
    active.dwell = {x:point.x, y:point.y, index:active.stroke.points.length-1, angle, start:now};
    dwellTimer = setTimeout(() => { dwellFrame = requestAnimationFrame(growDeposit); }, dwellDelay);
  }
  function startStroke(e) {
    const finger = e.pointerType === 'touch';
    if ((!finger && (e.isPrimary === false || e.button !== 0)) ||
        (finger && active && (e.isPrimary === false || active.touchId != null))) return;
    // If the browser swallowed the previous release, a fresh primary
    // contact of the same kind can still start drawing.
    if (active && active.kind === e.pointerType) interruptStroke();
    if (active) return;
    // Client coordinates and CSS bounds share a viewport, even when
    // Chrome's address bar or the page zoom changes the visible area.
    const rect = surface.getBoundingClientRect();
    const side = Math.min(rect.width,rect.height);
    if (!(side>0)) return;
    const matrix = {scale:1000/side,left:rect.left+(rect.width-side)/2,top:rect.top+(rect.height-side)/2};
    const point = pointerPoint(e,matrix);
    if (!Number.isFinite(point.x+point.y) || point.x<0 || point.x>1000 || point.y<0 || point.y>1000) return;
    stopReplay(); closeExport();
    if(pulling){
      // Flush a pending frame if the next gesture follows an immediate undo.
      render();
      active={id:e.pointerId,kind:e.pointerType,probe:true,point,matrix};
      if(!finger)try{surface.setPointerCapture(e.pointerId)}catch{}
      renderSoon();e.preventDefault();return;
    }
    const before = doc;
    const stroke = {width:baseWidth, brush:currentBrush(), mirror, points:[point]};
    if (finger) stroke.finger = true;
    if (isTexture(mode)) {
      const read = InkScraper.contact(paintedRuns);
      const radius = Math.min(32,Math.max(3,Math.round((finger ? 8 : 2)*matrix.scale)));
      const hit = InkBlow.pickup([point],radius,mode === 'frost' ? (x,y)=>read(x,y)>.12 : read);
      if (hit) stroke.points[0]=hit;
      else stroke.reservoir=true;
    }
    if (mode === 'blow') {
      stroke.flow=3;
      const radius = Math.max(2+stroke.brush.width*.21,(finger ? 13 : 5)*matrix.scale);
      const hit = InkBlow.pickup([point], Math.min(65, Math.round(radius)), InkScraper.contact(paintedRuns));
      if (hit) stroke.points[0]=hit;
      else stroke.dropRadius=dropSize(stroke);
    }
    if (doc.sample !== null) {
      const base = editsInk(mode) ? doc.strokes.map(s => s.brush ? s : {...s,brush:sampleInk}) : [];
      doc = {sample:null,strokes:base};
    }
    active = {id:e.pointerId, kind:e.pointerType, before, matrix, stroke, origin:point};
    if (mode === 'magnet') render();
    if (mode === 'dip' && !continuousDip) active.stroke.dip = freshDip();
    active.dwellRadius = Math.max(2, matrix.scale * 2.5);
    trackDwell(point,performance.now());
    // The window listeners below also finish a gesture without capture.
    if (!finger) {
      try { surface.setPointerCapture(e.pointerId); } catch { /* pointer already released */ }
    }
    paper.classList.add('drawing');
    sync(); renderSoon(); e.preventDefault();
  }
  function dropSize(stroke) {
    return Math.max(7,Math.min(55,stroke.brush.width*.43));
  }
  function addPoints(e) {
    const sequence = e.getCoalescedEvents?.() || [];
    for (const item of sequence.length ? [...sequence, e] : [e]) {
      const p = pointerPoint(item,active.matrix);
      if (!Number.isFinite(p.x+p.y)) continue;
      const points = active.stroke.points;
      if (points.length === 1) {
        // Ignore contact jitter only until a deliberate stroke begins.
        const m = active.stroke.brush.mode;
        const slop = active.stroke.finger || isTexture(m) ? active.matrix.scale*2.5 : 0;
        if (Math.hypot(p.x-active.origin.x,p.y-active.origin.y)<Math.max(slop,isSurfaceTool(m) ? 4 : 0)) continue;
      }
      const last = points[points.length-1];
      if (Math.hypot(p.x-last.x,p.y-last.y) >= minDistance) {
        points.push(p);
        trackDwell(p,performance.now());
      }
    }
  }
  function moveStroke(e) {
    if (active?.id !== e.pointerId) return;
    if(active.probe)active.point=pointerPoint(e,active.matrix);
    else addPoints(e);
    renderSoon();
  }
  function interruptStroke() {
    if (active) finishStroke({pointerId:active.id},true);
  }
  function finishStroke(e, interrupted = false) {
    if (active?.id !== e.pointerId) return;
    if(active.probe) {
      active=null;
      cancelAnimationFrame(renderFrame);renderFrame=0;probeField(null);
      try{if(surface.hasPointerCapture(e.pointerId))surface.releasePointerCapture(e.pointerId)}catch{}
      return;
    }
    filings.hidden=true;
    if (!interrupted) addPoints(e);
    // A cancellation may report (0,0). Keep only real samples, and ignore
    // interrupted taps so an accidental touch doesn't replace a specimen.
    const points = active.stroke.points;
    let cancelled = interrupted && points.length === 1;
    active.stroke.liftTime = interrupted ? points.at(-1).t : e.timeStamp;
    updateDeposit(performance.now());
    clearDwell();
    const {stroke,before} = active;
    active = null;
    paper.classList.remove('drawing');
    try {
      if (!stroke.finger && surface.hasPointerCapture(e.pointerId)) surface.releasePointerCapture(e.pointerId);
    } catch { /* The browser may already have reclaimed this pointer. */ }
    if (stroke.brush.mode === 'blow' && points.length === 1) {
      const hold = Math.min(1,Math.max(0,(stroke.liftTime-points[0].t-dwellDelay)/dwellGrowth));
      stroke.dropRadius=dropSize(stroke)*(1+hold*.72);
    }
    if (!cancelled && editsInk(stroke.brush.mode)) {
      render([...doc.strokes,stroke]);
      if (!paintedRuns.at(-1).paths.length) {
        cancelled = true;
        announce(isTexture(stroke.brush.mode) ? 'Коснись более плотной части штриха.' : stroke.brush.mode === 'blow' ? 'Потяни каплю чуть дальше.' : 'Захвати край штриха и протяни тушь по листу.');
      }
    }
    if (cancelled) doc = before;
    else {
      const strokes = [...doc.strokes, stroke];
      const dipReady = (mode !== 'dip' || stroke.brush.continuous) && doc.dipReady;
      doc = before; remember(); doc = {sample:null, strokes, dipReady};
      if (grows(stroke)) startGrowth(stroke);
      scheduleSave();
    }
    renderSoon(); sync();
    if (!cancelled && stroke.brush.mode==='magnet' && !before.strokes.some(s=>s.brush?.mode==='magnet'))lamp.intro();
  }
  function replay() {
    if (active || !doc.strokes.length) return;
    if (replayFrame) { stopReplay(); return; }
    stopReplay();
    showGesture(false);
    cancelAnimationFrame(renderFrame);
    renderFrame = 0;
    const strokes = doc.strokes;
    const counts = strokes.map(s => s.points.length);
    const total = counts.reduce((a,b)=>a+b,0);
    // Respect the timing within each gesture,
    // with a short lift between strokes even if the drawing took several sittings.
    const timing = [];
    const blooms = new Map();
    let writtenTime = 0;
    for (const stroke of strokes) {
      const points = stroke.points;
      if (timing.length) writtenTime += 140;
      for (let i=0; i<points.length; i++) {
        if (i) writtenTime += Math.max(.25, Math.min(850,points[i].t-points[i-1].t));
        timing.push(writtenTime);
      }
      if (grows(stroke)) {
        blooms.set(timing.length,{stroke,start:writtenTime});
        writtenTime += growthTime;
      }
    }
    const duration = Math.max(850, Math.min(blooms.size ? 7300 : 5400, writtenTime || total*6));
    const start = performance.now();
    let previous = -1;
    let timedCount = 0;
    replayButton.classList.add('playing');
    replayButton.querySelector('span').textContent = 'Стоп';
    replayButton.title = 'Остановить показ';
    replayButton.setAttribute('aria-pressed','true');
    function step(now) {
      const progress = Math.min(1,(now-start)/duration);
      replayButton.style.setProperty('--progress',progress);
      let count = Math.floor(total*progress);
      if (timing.length) {
        while (timedCount<total && timing[timedCount]<=progress*writtenTime) timedCount++;
        count = timedCount;
      }
      const lift = blooms.get(count);
      const next = lift ? bloom(lift.stroke,progress*writtenTime-lift.start) : null;
      if (count >= total && (!next || progress === 1)) { stopReplay(); return; }
      if (count !== previous || next?.progress !== growth?.progress) {
        growth = next;
        previous = count;
        const visible = [];
        let openLast = false;
        for (const stroke of strokes) {
          if (count <= 0) break;
          if (count < stroke.points.length) {
            visible.push({...stroke, points:stroke.points.slice(0,count)});
            openLast = true;
            break;
          }
          visible.push(stroke); count -= stroke.points.length;
        }
        render(visible,openLast);
      }
      replayFrame = requestAnimationFrame(step);
    }
    replayFrame = requestAnimationFrame(step);
  }

  const exportButton = element('export');
  const menu = element('exportMenu');
  function closeExport() { menu.hidden = true; exportButton.setAttribute('aria-expanded','false'); }
  function exportFile(format) {
    if (active || !doc.strokes.length) return;
    lamp.stop(); stopReplay(); render(); closeExport(); scheduleSave();
    const size = 3000;
    const modes = new Set(paintedRuns.map(run => run.brush.mode));
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 1000 1000"><defs>${modes.has('chrome') ? finish.defs : ''}${modes.has('flat') ? FlatInk.defs : ''}</defs>${drawing.innerHTML}</svg>`;
    const blob = new Blob([svg], {type:'image/svg+xml;charset=utf-8'});
    const baseName = ['ligatura','flourish','thorn','ya','sprig','initial','swift','two-strokes','claw','reef','textures','wind','ink-sweep','field','crest'][doc.sample] || 'my-sigil';
    const onlyMode = modes.size === 1 && paintedRuns[0].brush.mode;
    const name = baseName + (onlyMode && onlyMode !== 'ink' ? '-' + onlyMode : '');
    function download(file) {
      const url = URL.createObjectURL(file);
      const link = document.createElement('a'); link.href = url; link.download = `${name}.${format}`;
      document.body.append(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      announce(format === 'svg' ? 'Готово — знак в SVG.' : 'Готово — прозрачный PNG, 3000 × 3000.');
    }
    if (format==='svg') { download(blob); return; }
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
      const failed = () => announce('Не удалось подготовить PNG. Попробуй сохранить SVG.');
      try {
        const ctx = canvas.getContext('2d');
        if (!ctx) return failed();
        ctx.drawImage(img, 0, 0, size, size);
        canvas.toBlob(file => file ? download(file) : failed(), 'image/png');
      } catch { failed(); } finally { URL.revokeObjectURL(url); }
    };
    img.onerror = () => { URL.revokeObjectURL(url); announce('Не удалось подготовить PNG.'); };
    img.src=url;
  }
  restore();
  const studyNames = [...Object.keys(materials),'mix','textures','wind','reef','natural','metal'].join('|');
  const studyQuery = new RegExp('^ink=('+studyNames+')$');
  const studyHash = new RegExp('^#('+studyNames+')$');
  function linkedMode() {
    const hash = studyHash.exec(window.location.hash);
    const query = (window.location.search || '').slice(1).split('&').find(part => studyQuery.test(part));
    return hash?.[1] || (query && query.slice(4));
  }
  function openStudy() {
    const requested = linkedMode();
    if (!requested || active) return;
    // Keep an existing hand drawing and the last specimen selected in this material.
    pulling=false;
    if (window.materialStudies[requested] || requested==='magnet' || requested==='flat') {
      mode=requested;
      if(doc.sample!==null || !doc.strokes.length)doc=sampleState(samples.indexOf(studyForMode()));
      return;
    }
    if (requested==='textures' || requested==='wind') {
      const wind=requested==='wind';
      if(doc.sample!==null || !doc.strokes.length) doc=sampleState(samples.indexOf(wind?window.windStudy:window.textureStudy));
      mode=wind?'blow':'water';
      return;
    }
    if (['reef','blow','natural','metal'].includes(requested)) {
      const comparison = requested === 'natural' || requested === 'metal';
      if (comparison) inkStyle = requested;
      if (doc.sample !== null || (comparison && !doc.strokes.length)) doc = sampleState(samples.indexOf(window.reefStudy));
      mode = requested === 'reef' ? 'coral' : 'blow';
      return;
    }
    if (requested === 'mix') {
      if (doc.sample !== null) doc = sampleState(8);
      mode = 'viscous';
      return;
    }
  }
  openStudy();
  window.addEventListener('hashchange',() => {
    if (!linkedMode() || active) return;
    stopReplay(); openStudy(); updateControls(); render(); sync(); showGesture(mode === 'blow' && samples[doc.sample]!==window.windStudy);
  });
  closeExport();
  function studyForMode() {
    return window.materialStudies[mode] ?? (mode==='magnet' ? window.magnetStudy : mode==='flat' ? window.flatStudy : window.windStudy);
  }
  function tryStudy(i) {
    if (active) return;
    const sample=samples[i];
    if (sample.medium && sample.medium!==mode) setMode(sample.medium,false);
    if (isMagnetStudy(sample) && mode!=='magnet') setMode('magnet',false);
    if (sample===window.flatStudy && mode!=='flat' && !editsInk(mode)) setMode('flat',false);
    if (sample===window.windStudy && mode!=='blow') setMode('blow',false);
    if (sample===window.textureStudy && !isTexture(mode)) setMode('water',false);
    if (doc.sample !== i) changeDocument(sampleState(i)); else replay();
    if (sample===window.windStudy || sample===window.textureStudy) showGesture(false);
    if (isMagnetStudy(sample))lamp.intro();
    revealPaper();
  }
  element('tryTexture').addEventListener('click',()=>{
    tryStudy(samples.indexOf(studyForMode()));
  });
  for (const button of exampleButtons) {
    const i = Number(button.dataset.sample);
    button.querySelector('[data-sample-name]').textContent = samples[i].name;
    const path = button.querySelector('svg path');
    const gestures = samples[i].strokes.filter(s => !editsInk(s.brush?.mode) || samples[i]===window.windStudy);
    const icon=samples[i]===window.magnetStudy ?
      'M50 548Q160 604 320 574L403 443L420 501L466 453L460 514L491 474L496 540L607 523L570 461L634 496L620 433L679 500Q810 467 945 472Q815 468 687 514L412 576Q218 604 50 548Z' :
      samples[i]===window.flatStudy ?
      FlatInk.layers(scaleStroke(gestures[0],gestures[0].brush.width),1,.95,true)[0].d :
      Nib.path(gestures.map(s => s.brush ? scaleStroke(s,s.brush.width) : s));
    path.setAttribute('d',icon);
    path.setAttribute('stroke-width','6.7');
    if (i >= 6) path.setAttribute('fill','currentColor');
    button.addEventListener('click',() => tryStudy(i));
  }
  // Some Android devices deliver Pointer Events followed by Touch Events.
  // Adopt the original stroke on touchstart and consume just one stream.
  // An active touch keeps its original HTML target outside the sheet, too.
  function touchSample(e,touch) {
    return {pointerType:'touch',pointerId:'touch-'+touch.identifier,
      clientX:touch.clientX,clientY:touch.clientY,timeStamp:e.timeStamp,
      preventDefault() { if (e.cancelable) e.preventDefault(); }};
  }
  function onTouchStart(e) {
    if (e.cancelable) e.preventDefault();
    if (!e.changedTouches.length || (active && active.kind !== 'touch')) return;
    if (active?.touchId != null) {
      if (e.touches.length>1 && Array.from(e.touches).some(t=>t.identifier===active.touchId)) return;
      interruptStroke();
    }
    const touch = e.changedTouches[0];
    const sample = touchSample(e,touch);
    if (!active) startStroke(sample);
    if (!active) return;
    active.touchId = touch.identifier;
    active.id = sample.pointerId;
  }
  function onTouch(e) {
    if (active?.touchId == null) return;
    const id = active.touchId;
    const touch = Array.from(e.changedTouches).find(t=>t.identifier===id);
    if (!touch) {
      if (e.type !== 'touchmove' && !Array.from(e.touches).some(t=>t.identifier===id)) interruptStroke();
      return;
    }
    if (e.cancelable) e.preventDefault();
    const sample = touchSample(e,touch);
    if (e.type === 'touchmove') moveStroke(sample);
    else finishStroke(sample,e.type === 'touchcancel');
  }
  surface.addEventListener('touchstart',onTouchStart,{passive:false});
  for (const name of ['touchmove','touchend','touchcancel']) {
    surface.addEventListener(name,onTouch,{passive:false});
  }
  element('magnetPull').addEventListener('click',()=>{
    if(active)return;
    stopReplay();pulling=!pulling;sync();
  });
  surface.addEventListener('pointerdown',startStroke);
  window.addEventListener('pointermove',moveStroke,true);
  window.addEventListener('pointerup',e => finishStroke(e),true);
  window.addEventListener('pointercancel',e => finishStroke(e,true),true);
  // Losing capture is not a release. Let the window finish the gesture
  // on up/cancel, or recover on blur and on the next primary contact.
  window.addEventListener('blur',interruptStroke);
  document.addEventListener('visibilitychange',() => { if (document.hidden) interruptStroke(); });
  gestureButton.addEventListener('click',() => {
    stopReplay();
    showGesture(gestureButton.getAttribute('aria-pressed') !== 'true');
    revealPaper();
  });
  surface.addEventListener('contextmenu',e=>e.preventDefault());
  [widthInput,edgeInput,grainInput].forEach(input=>input.addEventListener('input',sliderChange));
  element('mirror').addEventListener('click',() => { if (active) return; mirror = !mirror; sync(); scheduleSave(); });
  for (const [key,id] of Object.entries(materials)) element(id).addEventListener('click',()=>setMode(key));
  element('naturalStyle').addEventListener('click',()=>setInkStyle('natural'));
  element('metalStyle').addEventListener('click',()=>setInkStyle('metal'));
  element('smoothPaper').addEventListener('click',()=>setMode('ink'));
  element('absorbentPaper').addEventListener('click',()=>setMode('washi'));
  element('continuousDip').addEventListener('click',()=>{
    if (mode!=='dip' || active) return;
    stopReplay();
    continuousDip=!continuousDip;
    if (samples[doc.sample]?.medium==='dip') doc=sampleState(doc.sample);
    updateControls(); render(); sync(); scheduleSave();
  });
  function refillNib() {
    if (mode !== 'dip' || continuousDip || active || freshDip() || dipAmount === 0) return;
    doc = {...doc,dipReady:true};
    syncInkwell(); scheduleSave();
  }
  element('dipNib').addEventListener('click',refillNib);
  const guideDialog = element('guide');
  element('help').addEventListener('click',()=>{
    if (active) return;
    stopReplay(); lamp.stop(); closeExport();
    guideDialog.showModal();
  });
  element('chooseBrush').addEventListener('click',()=>{
    const panel=element('toolbox');
    panel.focus({preventScroll:true});
    panel.scrollIntoView({block:'start'});
  });
  element('returnDrawing').addEventListener('click',()=>{
    if (active || doc.sample===null) return;
    const index=lastDrawingIndex();
    if (index<0) return;
    history(undoStack,redoStack,undoStack.length-index);
    revealPaper();
  });
  element('clear').addEventListener('click',()=>changeDocument({sample:null,strokes:[]}));
  element('undo').addEventListener('click',undo);
  element('redo').addEventListener('click',redo);
  element('replay').addEventListener('click',replay);
  exportButton.addEventListener('click',()=>{
    const open = menu.hidden;
    if(open)lamp.stop();
    menu.hidden = !open; exportButton.setAttribute('aria-expanded',String(open));
    if (open) element('saveSvg').focus();
  });
  document.addEventListener('pointerdown', e => { if (!menu.hidden && !menu.contains(e.target) && !exportButton.contains(e.target)) closeExport(); });
  document.addEventListener('focusin', e => { if (!menu.hidden && !menu.contains(e.target) && e.target!==exportButton) closeExport(); });
  element('saveSvg').addEventListener('click',()=>exportFile('svg'));
  element('savePng').addEventListener('click',()=>exportFile('png'));
  document.addEventListener('keydown', e => {
    if (guideDialog.open) return;
    if (e.key==='Escape') { if(pulling){interruptStroke();pulling=false;sync()} lamp.stop(); if (!menu.hidden) {closeExport(); exportButton.focus();} stopReplay(); return; }
    if (e.code==='KeyD' && mode==='dip' && !continuousDip && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat && !e.isComposing) {
      refillNib(); return;
    }
    if (e.ctrlKey || e.metaKey) {
      const key = e.key.toLowerCase();
      if (key==='z' || e.code==='KeyZ') {e.preventDefault(); if(e.shiftKey) redo(); else undo();}
      if (key==='y' || e.code==='KeyY') {e.preventDefault(); redo();}
    }
  });
  window.addEventListener('pagehide', () => { interruptStroke(); if (saveTimer) persist(); });
  updateControls(); render(); sync(); showGesture(mode === 'blow' && samples[doc.sample]!==window.windStudy);
  if(mode==='magnet' && isMagnetStudy(samples[doc.sample]))lamp.intro();
})();
