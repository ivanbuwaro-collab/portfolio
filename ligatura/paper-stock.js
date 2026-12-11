/* Batch neighbouring impressions on the same paper until a cut changes
   their stacking order. Only a settled pen can schedule a background job. */
(() => {
  'use strict';
  const ns='http://www.w3.org/2000/svg';
  const cache=new Map(), ids=new WeakMap();
  let nextId=0,weight=0,current=[],beds=[],pending=[],worker,busy;
  function key(stroke){
    if(!ids.has(stroke))ids.set(stroke,++nextId);
    return ids.get(stroke);
  }
  function remember(id,paths){
    if(cache.has(id))return;
    const cost=paths.reduce((s,p)=>s+p.d.length,0);
    cache.set(id,{paths,cost});
    weight+=cost;
    while(cache.size>1 && (weight>3200000 || cache.size>22)){
      const oldest=cache.keys().next().value;
      weight-=cache.get(oldest).cost;
      cache.delete(oldest);
    }
  }
  function paint(block,paths,animate=false){
    if(block.complete)return;
    const first=!block.node.childElementCount;
    SigilFinish.paintLayers(block.node,paths);
    block.complete=true;
    if(animate && first && block.node.animate && !window.matchMedia?.('(prefers-reduced-motion:reduce)').matches){
      block.node.animate([{opacity:0},{opacity:1}],{duration:280,easing:'ease-out'});
    }
  }
  function message(block){
    const runs=block.runs.map(r=>({mode:r.brush.mode,strength:r.brush.strength??1,recipe:r.brush.recipe,paths:r.paths,strokes:r.scaledStrokes}));
    return {stock:block.stock,runs};
  }
  function local(block){
    const {runs,stock}=message(block);
    const paths=PaperSizing.solve(runs,stock);
    remember(block.id,paths);paint(block,paths);
  }
  function next(){
    if(busy)return;
    while(pending.length){
      const block=pending.shift();
      if(block.complete)continue;
      if(worker===undefined){
        worker=null;
        if(typeof Worker==='function' && typeof OffscreenCanvas==='function'){
          try{
            worker = new Worker('paper-worker.js?v=22');
            worker.onmessage=({data})=>{
              const id=busy.id;
              busy=null;
              remember(id,data);
              const latest=current.find(b=>b.id===id);
              if(latest)paint(latest,data,true);
              next();
            };
            worker.onerror=e=>{
              e.preventDefault();
              worker.terminate();worker=null;busy=null;
              pending=current.filter(b=>!b.complete);
              next();
            };
          }catch {worker=null}
        }
      }
      if(worker){
        busy=block;
        worker.postMessage(message(block));
        return;
      }
      local(block);
    }
  }
  function settle(printed,stock){
    const groups=[];
    for(let i=0;i<printed.length;i++){
      const run=printed[i];
      // Older drawings omit paperSpread and retain their original margins.
      if(run.brush.paperSpread===false)continue;
      if(run.brush.mode==='water' || (stock==='full' && run.brush.recipe!=='halo'))continue;
      // Each wet stroke can be lifted or diluted independently.
      const solo=run.brush.mode==='monotype'||Number.isFinite(run.strokes[0].began)||run.brush.strength<1;
      const last=groups.at(-1);
      if(!last || last.solo || run.under || solo || last.recipe!==run.brush.recipe || last.start+last.runs.length!==i){
        groups.push({start:i,stock,runs:[],solo,recipe:run.brush.recipe});
      }
      groups.at(-1).runs.push(run);
    }
    for(const b of groups){
      const strokes=b.runs.flatMap(r=>r.strokes);
      b.strokes=strokes;
      b.id=stock+'|'+b.start+'|'+(b.recipe||'')+'|'+strokes.map(key).join('.');
    }
    if(groups.length===current.length && groups.every((b,i)=>b.id===current[i].id))return beds;
    const nodes=[];
    current=groups.map((b,i)=>{
      const old=current[i];
      if(old?.id===b.id){nodes[b.start]=old.node;return old;}
      // Keep already settled pigment on the sheet during an additional
      // stroke. A replacement, undo or paper change must start clean.
      const extend=old && old.stock===stock && old.recipe===b.recipe && old.start===b.start && old.strokes.length<b.strokes.length &&
        old.strokes.every((s,k)=>b.strokes[k]===s);
      b.node=extend?old.node:document.createElementNS(ns,'g');
      if(b.runs[0].brush.mode==='monotype' && b.runs[0].paths.some(p=>p.knockout)){
        b.node.setAttribute('mask','url(#ink-cut-'+b.start+')');
      }
      nodes[b.start]=b.node;
      if(cache.has(b.id))paint(b,cache.get(b.id).paths);
      return b;
    });
    beds=nodes;
    pending=current.filter(b=>!b.complete&&b.id!==busy?.id);
    next();
    return beds;
  }
  // Downloads are snapshots. A very early click must include the wet print
  // even when the worker hasn't sent it back yet.
  function finish(){
    for(const b of current)if(!b.complete)local(b);
    pending=[];
  }
  globalThis.PaperStock={settle,finish};
})();
