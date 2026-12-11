'use strict';
importScripts('engine.js','ink-water.js','washi.js?v=21','scrape.js?v=21','sizing.js?v=22');
onmessage=({data})=>{
  const {runs,stock}=data;
  postMessage(PaperSizing.solve(runs,stock));
};
