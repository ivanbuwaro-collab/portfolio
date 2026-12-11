(() => {
  'use strict';
  const element = id => document.getElementById(id);
  const paper = element('paper');
  const surface = element('drawSurface');
  const drawing = element('drawing');
  const widthInput = element('width');
  const edgeInput = element('edge');
  const grainInput = element('grain');
  const concentration=element('strength');
  const clockBase=Date.now()-performance.now();
  const nowMs=()=>Math.round(clockBase+performance.now());
  let savedSheet=null;

  const storageKey='ligatura.paper.v1';
  const baseWidth=24, minDistance=.65;
  const finish = window.SigilFinish;
  const {editsInk}=finish;
  // One record per tool. Settings are copied to the stroke on contact.
  const tools = {
    fold:{name:'Складное перо', width:32, edge:2.2, amount:.73, range:[4,144],
      labels:['Ширина пера','Кромка пера','Брызги'],
      hint:'Медленно проведи дугу. Резко оторви перо на ходу, чтобы брызнула тушь.'},
    washi:{name:'Разбавленная тушь',width:28, edge:2.2, amount:.77, range:[4,72],
      labels:['Ширина пера','Толщина кромки','Растекание'],
      hint:'Задержи перо на секунду и отпусти. Посмотри, как тушь расходится по волокнам.'},
    ink:{name:'Тушь',width:22,edge:2.2,amount:.72,range:[4,72],
      labels:['Ширина штриха','Толщина тонкой линии','Фактура края'],
      hint:'Проведи сплошную линию. Задержи руку на повороте, чтобы собрать каплю.'},
    flat:{name:'Плотная тушь',width:222,edge:2.9,amount:.93,range:[32,380],
      labels:['Ширина кисти','Следы ворса','Наполнение кисти'],
      hint:'Сделай широкий мазок и резко оторви кисть. На конце останутся следы ворса.'},
    dry:{name:'Сухое перо',width:28,edge:2.2,amount:.72,range:[4,72],
      labels:['Ширина пера','Толщина кромки','Сухость'],
      hint:'Ускорься на выходе из петли, чтобы оставить сухой, прерывистый след.'},
    viscous:{name:'Тягучая тушь',width:55,edge:2.2,amount:.76,range:[4,144],
      labels:['Ширина штриха','Толщина кромки','Тягучесть'],
      hint:'Нарисуй узкую петлю или две дуги рядом. Между ними потянутся нити.'},
    blow:{name:'Выдувание',width:66,edge:3.2,amount:.83,range:[4,144],
      labels:['Ширина струи','Толщина струек','Ветвление'],
      hint:'Коснись бумаги, чтобы оставить каплю. Потяни от капли или от края мазка в сторону.'},
    scrape:{name:'Соскоб',width:64,edge:2.2,amount:.82,range:[4,144],
      labels:['Ширина скребка','Шаг зубцов','Длина следа'],
      hint:'Проведи поперёк чёрного мазка и вытяни тушь на чистую бумагу.'},
    monotype:{name:'Монотипия',width:86,edge:2.2,amount:.84,range:[4,144],
      labels:['Ширина мазка','Толщина кромки','Ветвление'],
      hint:'Проведи широкую дугу и отпусти перо. Внутри мазка проступят прожилки.'}
  };
  const isTool = m => typeof m==='string' && Object.hasOwn(tools,m);
  // Saved strokes retain their original ink. New marks use the brush's own edge.
  const freshInk = {recipe:'crisp', paperSpread:false};
  const currentBrush = (m=mode) => {
    const {width,edge,amount}=tools[m];
    return {mode:m,width,edge,amount,strength:tools[m].strength??1,grain:.72,inkStyle:'natural',...freshInk};
  };
  const samples={...window.materialStudies,flat:window.flatStudy,blow:window.windStudy};
  function sampleState(m) {
    const brush=currentBrush(m);
    const strokes=samples[m].strokes.map(s=>{
      if(m==='blow')return {...s,brush,dropRadius:brush.width*.43};
      if(m==='flat')return {...s,brush};
      return {...s,brush:s.brush ? {...s.brush,...freshInk} : brush};
    });
    return {sample:m,strokes};
  }
  const dwellDelay=340, dwellGrowth=1000;
  const ns = 'http://www.w3.org/2000/svg';
  const defs = document.createElementNS(ns,'defs');
  defs.innerHTML = finish.defs + FlatInk.defs;
  paper.prepend(defs);
  const liveInk = document.createElementNS(ns,'g');
  liveInk.id = 'liveInk';
  liveInk.setAttribute('pointer-events','none');
  liveInk.style.display = 'none';
  drawing.after(liveInk);

  // Like the sheet itself, sizing is independent of tool and undo history.
  const stocks={full:'Полная проклейка',half:'Частичная проклейка',raw:'Без проклейки'};
  let stock='full', mountedBeds,mountedStock;
  let mode='fold', mirror=false, doc=sampleState(mode);
  let active=null, replayFrame=0;
  let renderFrame = 0;
  let saveTimer = 0;
  let messageTimer = 0;
  const scaled = new WeakMap();

  let paintedRuns=[], dwellTimer=0, dwellFrame=0;
  const undoStack=[],redoStack=[];
  function restore(){
    try {
      const saved=JSON.parse(localStorage.getItem(storageKey));
      if(!saved)return;
      for(const [key,t] of Object.entries(tools)) {
        const b=saved.tools?.[key];
        if(!b)continue;
        const [lo,hi]=t.range;
        if(Number.isFinite(b.width))t.width=Math.min(hi,Math.max(lo,b.width));
        if(Number.isFinite(b.edge))t.edge=Math.min(5,Math.max(.6,b.edge));
        if(Number.isFinite(b.strength))t.strength=Math.min(1,Math.max(.01,b.strength));
        if(Number.isFinite(b.amount))t.amount=Math.min(1,Math.max(0,b.amount));
      }
      mode=isTool(saved.mode)?saved.mode:'fold';
      mirror=saved.mirror===true;
      if(typeof saved.stock==='string' && Object.hasOwn(stocks,saved.stock))stock=saved.stock;
      if(isTool(saved.sample))doc=sampleState(saved.sample);
      else if(Array.isArray(saved.strokes)&&saved.strokes.every(s=>(isTool(s?.brush?.mode)||s?.brush?.mode==='water')&&
        [s.width,s.brush.width,s.brush.amount,s.brush.edge].every(Number.isFinite)&&Array.isArray(s.points)&&
        s.points.length&&s.points.every(p=>[p.x,p.y,p.t].every(Number.isFinite))))doc={sample:null,strokes:saved.strokes,dryBefore:Math.max(0,Math.min(saved.strokes.length,saved.dryBefore||0))};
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
    if(savedSheet)return; // A linked study must never replace an existing drawing.
    try {
      const settings = {};
      for (const [key,{width,amount,edge,strength}] of Object.entries(tools)) settings[key] = {width,amount,edge,strength};
      // A contact can outlive the save timer and still be cancelled. Only
      // persist a committed sheet, even when the first touch hides a sample.
      const settled = active?.before ?? doc;
      const draft = settled.sample===null ? settled : undoStack[lastDrawingIndex()] ?? settled;

      localStorage.setItem(storageKey,JSON.stringify({tools:settings,mirror,mode,stock,dryBefore:draft.dryBefore||0,sample:draft.sample,
        strokes:draft.sample===null?draft.strokes:undefined}));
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

  function sameBrush(a,b) {
    return a===b || (a.mode===b.mode && a.width===b.width && a.edge===b.edge &&
      a.amount===b.amount && a.strength===b.strength && a.recipe===b.recipe &&
      (a.paperSpread??true)===(b.paperSpread??true));
  }
  function materialField(strokes,{mode,amount,inkStyle},openLast=false) {
    if(mode==='washi'&&amount>0)return InkWater.from(strokes,openLast);
    return {strokes,openLast,inkStyle};
  }
  const usesLiveOverlay = m => ['washi','fold','ink','dry'].includes(m);
  const materialOutline = (strokes,m) => ['ink','washi','dry'].includes(m) ? Nib.path(strokes) : '';
  function brushRuns(strokes) {
    const runs=[];
    for (const stroke of strokes) {
      const brush=stroke.brush, prev=runs.at(-1);
      if(prev && !Number.isFinite(stroke.began) && !Number.isFinite(prev.strokes.at(-1).began) && ['washi','dry','viscous','fold'].includes(brush.mode) && sameBrush(prev.brush,brush))
        prev.strokes.push(stroke);
      else runs.push({brush,strokes:[stroke]});
    }
    return runs;
  }
  function paintRun(run, previous, openLast, printed) {
    const {strokes,brush} = run;
    const freshMark = brush.mode === 'blow' && !!strokes[0].dropRadius;
    const dependsOnPaper = (editsInk(brush.mode) && !freshMark) || brush.mode === 'viscous';
    const source = dependsOnPaper ? printed.at(-1) : undefined;
    if (previous && sameBrush(brush,previous.brush) && openLast === previous.openLast &&
        source === previous.source && strokes.length === previous.strokes.length &&
        strokes.every((s,i) => s === previous.strokes[i] && s !== active?.stroke)) return previous;

    const scaledStrokes = strokes.map(s => scaleStroke(s,brush.width));
    const geometry = materialOutline(scaledStrokes,brush.mode);
    const field = materialField(scaledStrokes,brush,openLast);
    if (editsInk(brush.mode)) field.contact = freshMark ? () => 0 : InkScraper.contact(printed);
    if (brush.mode === 'viscous') field.prior = printed.filter(r=>r.brush.mode!=='water').flatMap(r => r.scaledStrokes);

    const paths=brush.mode==='water'?[]:finish.layers(geometry,brush.mode,brush.edge,brush.amount,field,brush.grain);
    const group = previous?.brush.mode === brush.mode ? previous.group : document.createElementNS(ns,'g');
    // A fresh drop is a separate print and needs no mask on earlier strokes.
    const under = finish.paintPrint(group,paths,freshMark ? 'drop' : brush.mode,'ink-cut-'+printed.length);

    return {...run,group,under,pigment:under?group.children[2]:null,paths,scaledStrokes,source,openLast};
  }
  function render(strokes = doc.strokes, openLast=false) {
    liveInk.style.display = 'none';
    const runs=brushRuns(strokes),printed=[];
    let count=0;
    for(const [i,record] of runs.entries()){
      let run=paintRun(record,paintedRuns[i],openLast && i===runs.length-1,printed);
      count+=run.strokes.length;
      // Replace the record if the stock changes so contact caches are invalidated.
      if(run.stock!==stock || !run.flow){
        run={...run,stock,endIndex:count-1,flow:InkFlow.react(printed,run,stock)};
      }
      printed.push(run);
    }
    // Settled prints retain their own wet margins, including during replay.
    const beds = active ?
      (active.before.sample!==null && !editsInk(mode) ? null : mountedBeds)
      : PaperStock.settle(openLast?printed.slice(0,-1):printed,stock);
    if(beds!==mountedBeds || stock!==mountedStock || printed.length!==paintedRuns.length ||
       printed.some((r,i)=>r.group!==paintedRuns[i].group || r.under!==paintedRuns[i].under ||
         r.flow!==paintedRuns[i].flow || r.brush.strength!==paintedRuns[i].brush.strength ||
         (r.pigment!==paintedRuns[i].pigment && (!r.openLast || r.brush.strength<1)))){
      drawing.replaceChildren(...InkFlow.combine(printed,beds,stock));
      mountedBeds=beds;mountedStock=stock;
    }
    paintedRuns=printed;
  }
  function renderSoon() {
    if (renderFrame) return;
    renderFrame = requestAnimationFrame(() => {
      renderFrame = 0;
      if (active && usesLiveOverlay(active.stroke.brush.mode)) {
        // Only the moving nib needs painting. The welded print is rebuilt on lift.
        render();
        const brush = active.stroke.brush;
        const stroke = [scaleStroke(active.stroke,brush.width)];
        const path = materialOutline(stroke,brush.mode);

        liveInk.setAttribute('opacity',InkFlow.tone(brush));
        if (brush.mode==='washi') {
          finish.paint(liveInk,path,'outline',brush.edge,brush.grain,{strokes:stroke,openLast:true});
        } else finish.paint(liveInk,path,brush.mode,brush.edge,brush.amount,materialField(stroke,brush,true),brush.grain);
        liveInk.style.display = '';
      } else {
        render(active ? [...doc.strokes, active.stroke] : doc.strokes, !!active);
      }
    });
  }

  function stopReplay() {
    if (!replayFrame) return;
    cancelAnimationFrame(replayFrame);
    replayFrame = 0;
    replayButton.classList.remove('playing');
    replayButton.querySelector('span').textContent = 'Ход пера';
    replayButton.title = 'Показать, как сделан рисунок';
    replayButton.setAttribute('aria-pressed','false');
    render();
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

    const target={x:438,y:531};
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

  function updateInkControls(){
    const value=Math.round((tools[mode].strength??1)*100);
    concentration.value=value;
    element('strengthValue').textContent=value+'%';
    concentration.style.setProperty('--fill',((value-1)/99*100)+'%');
  }
  function updateControls() {
    updateInkControls();
    const t=tools[mode];
    for(const k of Object.keys(stocks))element(k+'Paper').setAttribute('aria-pressed',String(k===stock));
    element('stockSize').textContent=stocks[stock];
    paper.setAttribute('data-stock',stock);
    for(const m of Object.keys(tools)) element(m+'Mode').setAttribute('aria-pressed',String(mode===m));
    [widthInput.min,widthInput.max]=t.range;
    widthInput.value=t.width;
    edgeInput.value=t.edge;
    grainInput.value=Math.round(t.amount*100);
    for(const [i,input] of [widthInput,edgeInput,grainInput].entries()){
      element(input.id+'Label').textContent=t.labels[i];
      element(input.id+'Value').textContent=Number(input.value).toLocaleString('ru-RU')+(i===2?'%':'');
      input.style.setProperty('--fill',((input.value-input.min)/(input.max-input.min)*100)+'%');
    }
    element('brushHeading').textContent=t.name;
  }
  function sync(){
    const hasArt=!!doc.strokes.length || !!active;
    const demo=doc.sample!==null;
    const canReturn=!!savedSheet || (demo && lastDrawingIndex()>=0);
    const t=tools[mode];
    element('sampleName').textContent=demo?samples[doc.sample].name:(savedSheet?'Проба':hasArt?'Свой рисунок':'Чистый лист');
    element('sampleTag').hidden=!demo||canReturn;
    element('returnDrawing').hidden=!canReturn;
    element('tryTexture').textContent=demo?'Чистый лист':'На образце';
    element('tryTexture').title=demo?'Начать с чистого листа':'Попробовать на образце';
    if(mode!=='blow'||active)showGesture(false);
    gestureButton.hidden=mode!=='blow';
    let paperHint=t.hint;
    if (demo) paperHint=editsInk(mode)? 'Попробуй прямо на образце. '+paperHint : 'Первый штрих заменит образец. '+paperHint;
    if (!demo && !hasArt && mode==='scrape') paperHint='Соскобу нужна тушь. Нажми «На образце» или сначала сделай мазок другой кистью.';
    if (mirror && !editsInk(mode)) paperHint='Рисуй с одной стороны от оси. Штрих появится и с другой.';
    if(savedSheet&&!demo)paperHint+=' Пробу можно скачать. «К рисунку» вернёт сохранённый черновик.';
    element('paperHint').textContent = paperHint;
    element('undo').disabled = !undoStack.length;
    element('redo').disabled = !redoStack.length;
    for (const id of ['clear','replay']) element(id).disabled = !hasArt;
    element('export').disabled=!doc.strokes.some(s=>s.brush.mode!=='water');
    element('mirror').setAttribute('aria-pressed',String(mirror));
    element('mirrorGuide').style.display = mirror ? '' : 'none';
    element('mirrorGuide').style.visibility = mirror ? 'visible' : 'hidden';

  }
  function refresh(guide=false){
    updateControls(); render(); sync(); showGesture(guide && mode==='blow' && doc.sample===null);
  }
  function changeDocument(next) {
    if(active)return;
    stopReplay(); remember(); doc=next;
    if(!doc.strokes.length && mode==='scrape')mode='fold';
    refresh(); scheduleSave();
  }
  function history(from,to,count=1) {
    if(active||!from.length)return;
    stopReplay(); showGesture(false);
    while(count-->0 && from.length){to.push(doc);doc=from.pop();}
    if(doc.sample!==null)mode=doc.sample;
    if(!doc.strokes.length && mode==='scrape')mode='fold';
    refresh(); scheduleSave();
  }
  function undo(){
    history(undoStack,redoStack);
  }
  function redo(){
    history(redoStack,undoStack);
  }


  function setMode(next) {
    if(active || !isTool(next))return;
    stopReplay();
    mode=next;
    if(doc.sample!==null)doc=sampleState(mode);
    else if(mode==='scrape'&&!doc.strokes.length){
      remember();
      doc=sampleState(mode);
      announce('Соскобу нужна тушь. Попробуй на образце.');
    }
    refresh(true); scheduleSave();
    if(innerWidth<=760)revealPaper();
  }
  function sliderChange(){
    if(active){updateControls();return;}
    stopReplay();
    Object.assign(tools[mode],{width:Number(widthInput.value),edge:Number(edgeInput.value),amount:Number(grainInput.value)/100});
    if(doc.sample!==null){doc=sampleState(mode);renderSoon();}
    updateControls(); scheduleSave();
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

    if(mode!=='ink' && mode!=='blow')return;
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

    if(editsInk(mode))render();
    const before = doc;
    const brush=currentBrush();
    // Seal previous impressions for this gesture. Saved water washes retain
    // their original per-stroke boundary and timestamps when replayed.
    const keepSample=doc.sample!==null && editsInk(mode);
    const priorCount=doc.sample===null || keepSample ? doc.strokes.length : 0;
    const stroke = {width:baseWidth,brush,mirror,points:[point],began:nowMs(),dryBefore:priorCount};
    if (finger) stroke.finger = true;
    if (brush.mode === 'blow') {
      stroke.flow=3;
      const radius = Math.max(2+stroke.brush.width*.21,(finger ? 13 : 5)*matrix.scale);
      const hit = InkBlow.pickup([point], Math.min(65, Math.round(radius)), InkScraper.contact(paintedRuns));
      if (hit) stroke.points[0]=hit;
      else stroke.dropRadius=dropSize(stroke);
    }
    if (doc.sample !== null) {

      doc={sample:null,strokes:keepSample ? doc.strokes : []};
    }
    active = {id:e.pointerId, kind:e.pointerType, before, matrix, stroke, origin:point};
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
        const slop = active.stroke.finger ? active.matrix.scale*2.5 : 0;
        if (Math.hypot(p.x-active.origin.x,p.y-active.origin.y)<Math.max(slop,m==='blow' ? 4 : 0)) continue;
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

    addPoints(e);
    renderSoon();
  }
  function interruptStroke() {
    if (active) finishStroke({pointerId:active.id},true);
  }
  function finishStroke(e, interrupted = false) {
    if (active?.id !== e.pointerId) return;
    if (!interrupted) addPoints(e);
    // A cancellation may report (0,0). Keep only real samples, and ignore
    // interrupted taps so an accidental touch doesn't replace a specimen.
    const points = active.stroke.points;
    let cancelled = interrupted && points.length === 1;
    active.stroke.liftTime = interrupted ? points.at(-1).t : e.timeStamp;
    updateDeposit(performance.now());
    clearDwell();
    const {stroke,before} = active;
    stroke.ended=nowMs();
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

        announce(stroke.brush.mode==='blow'?'Потяни каплю чуть дальше.':'Проведи по краю мазка и вытяни тушь в сторону.');
      }
    }
    if (cancelled) doc = before;
    else {
      const strokes = [...doc.strokes, stroke];

      doc=before; remember(); doc={sample:null,strokes,dryBefore:stroke.dryBefore};
      scheduleSave();
    }
    renderSoon(); sync();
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
    let previousLift;
    let writtenTime = 0;
    for (const stroke of strokes) {
      const points = stroke.points;
      if (timing.length) writtenTime += Number.isFinite(stroke.began-previousLift)?
        Math.max(45,Math.min(1100,stroke.began-previousLift)):140;
      previousLift=stroke.ended;
      for (let i=0; i<points.length; i++) {
        if (i) writtenTime += Math.max(.25, Math.min(850,points[i].t-points[i-1].t));
        timing.push(writtenTime);
      }
    }
    const duration = Math.max(850, Math.min(5400, writtenTime || total*6));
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

      if(count>=total){stopReplay();return;}
      if(count!==previous){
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
    if (active || !doc.strokes.some(s=>s.brush.mode!=='water')) return;
    stopReplay(); render(); closeExport(); scheduleSave();
    PaperStock.finish();
    const size = 3000;
    const modes = new Set(paintedRuns.map(run => run.brush.mode));
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 1000 1000"><defs>${modes.has('flat') ? FlatInk.defs : ''}</defs>${drawing.innerHTML}</svg>`;
    const blob = new Blob([svg], {type:'image/svg+xml;charset=utf-8'});

    const baseName=doc.sample ? 'ligatura-study' : 'ligatura';
    const onlyMode = modes.size === 1 && paintedRuns[0].brush.mode;
    const name = baseName + (onlyMode && onlyMode !== 'ink' ? '-' + onlyMode : '');
    function download(file) {
      const url = URL.createObjectURL(file);
      const link = document.createElement('a'); link.href = url; link.download = `${name}.${format}`;
      document.body.append(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      announce(format === 'svg' ? 'Готово — рисунок в SVG.' : 'Готово — прозрачный PNG, 3000 × 3000.');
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

  const query = new URLSearchParams(location.search);
  // Existing water-study links now open the same broad ink specimen.
  const flatStudyLink=query.get('water')==='1';
  const inkStudy=query.get('study')==='ink';
  const requested=flatStudyLink?'flat':inkStudy?'washi':query.get('ink')||location.hash.slice(1);
  // Opening a brush link is a one-off action. A reload must restore an
  // intentionally blank sheet or a later choice made by the artist.
  if(isTool(requested) && window.history?.replaceState){
    if(flatStudyLink)query.delete('water');
    if(inkStudy)query.delete('study');
    if(isTool(query.get('ink')))query.delete('ink');
    const hash=isTool(location.hash.slice(1)) ? '' : location.hash;
    try { window.history.replaceState(window.history.state,'',location.pathname+(query.toString()?'?'+query:'')+hash); }
    catch { /* Restricted webviews can still display the requested example. */ }
  }
  if(flatStudyLink || inkStudy){
    if(doc.sample===null && doc.strokes.length)savedSheet={doc,stock,mode,mirror};
    mode=requested;stock='raw';mirror=false;
    doc=sampleState(mode);
    // Use a full brush for the linked swatch without changing brush preferences.
    if(flatStudyLink)doc.strokes=doc.strokes.map(s=>({...s,brush:{...s.brush,width:222,edge:2.9,amount:.93,strength:1}}));
  }else if(isTool(requested) && (doc.sample!==null || !doc.strokes.length)){
    mode=requested;
    doc=sampleState(mode);
    scheduleSave();
  }
  closeExport();
  element('tryTexture').addEventListener('click',()=>{
    if(active)return;
    changeDocument(doc.sample!==null?{sample:null,strokes:[]}:sampleState(mode));
    revealPaper();
  });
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

  for(const key of Object.keys(tools))element(key+'Mode').addEventListener('click',()=>setMode(key));
  for(const k of Object.keys(stocks))element(k+'Paper').addEventListener('click',()=>{
    if(active||stock===k)return;
    stopReplay();closeExport();
    stock=k;
    updateControls();render();scheduleSave();
  });
  concentration.addEventListener('input',()=>{
    if(active){updateInkControls();return;}
    stopReplay();
    tools[mode].strength=Number(concentration.value)/100;
    if(doc.sample!==null){doc=sampleState(mode);renderSoon();}
    updateInkControls();scheduleSave();
  });
  const guideDialog = element('guide');
  element('help').addEventListener('click',()=>{
    if (active) return;
    stopReplay(); closeExport();
    guideDialog.showModal();
  });
  element('chooseBrush').addEventListener('click',()=>{
    const panel=element('toolbox');
    panel.focus({preventScroll:true});
    panel.scrollIntoView({block:'start'});
  });
  element('returnDrawing').addEventListener('click',()=>{
    if(active)return;
    if(savedSheet){
      stopReplay();
      ({doc,stock,mode,mirror}=savedSheet);
      savedSheet=null;
      undoStack.length=redoStack.length=0;
      refresh();revealPaper();return;
    }
    if(doc.sample===null)return;
    const index=lastDrawingIndex();
    if (index<0) return;
    history(undoStack,redoStack,undoStack.length-index);
    revealPaper();
  });
  element('clear').addEventListener('click',()=>{
    if(active)return;
    changeDocument({sample:null,strokes:[]});
  });
  element('undo').addEventListener('click',undo);
  element('redo').addEventListener('click',redo);
  element('replay').addEventListener('click',replay);
  exportButton.addEventListener('click',()=>{
    const open = menu.hidden;

    menu.hidden = !open; exportButton.setAttribute('aria-expanded',String(open));
    if (open) element('saveSvg').focus();
  });
  document.addEventListener('pointerdown', e => { if (!menu.hidden && !menu.contains(e.target) && !exportButton.contains(e.target)) closeExport(); });
  document.addEventListener('focusin', e => { if (!menu.hidden && !menu.contains(e.target) && e.target!==exportButton) closeExport(); });
  element('saveSvg').addEventListener('click',()=>exportFile('svg'));
  element('savePng').addEventListener('click',()=>exportFile('png'));
  document.addEventListener('keydown', e => {
    if (guideDialog.open) return;

    if(e.key==='Escape'){if(!menu.hidden){closeExport();exportButton.focus();}stopReplay();return;}
    if (e.ctrlKey || e.metaKey) {
      const key = e.key.toLowerCase();
      if (key==='z' || e.code==='KeyZ') {e.preventDefault(); if(e.shiftKey) redo(); else undo();}
      if (key==='y' || e.code==='KeyY') {e.preventDefault(); redo();}
    }
  });
  window.addEventListener('pagehide', () => { interruptStroke(); if (saveTimer) persist(); });

  refresh();
})();
