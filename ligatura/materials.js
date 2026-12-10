/* All materials share the editable nib outline and the same print geometry. */
(() => {
  'use strict';

  const defs = ChromeInk.defs;
  function attributes(edge) {
    const width = Number.isFinite(Number(edge)) ? Number(edge) : 2.2;
    return {fill:'none', stroke:'#17171a', 'stroke-width':width, filter:'none',
      'fill-rule':'evenodd','stroke-linejoin':'round','stroke-linecap':'round'};
  }
  // A new drop and the puff it feeds form one undoable gesture. Its
  // footprint also participates in the contact test during playback.
  function blownInk(stroke,edge,amount,read,inkStyle) {
    if (stroke.flow === 2 || stroke.flow === 3) return InkBlow.puff(stroke,edge,amount,read,inkStyle);
    const r=stroke.dropRadius;
    if (!r) return InkBlow.layers(stroke,edge,amount,read,inkStyle);
    const p=stroke.points[0];
    const base=InkBlow.dropLayers(p.x,p.y,r,inkStyle);
    if (stroke.mirror && Math.abs(p.x-500)>.25) {
      base.push(...InkBlow.dropLayers(1000-p.x,p.y,r,inkStyle));
    }
    function contact(x,y) {
      const dx=Math.abs(x-p.x), dy=y-p.y;
      const near=stroke.mirror ? Math.min(dx,Math.abs(1000-x-p.x)) : dx;
      return near*near+dy*dy<=r*r ? 1 : read(x,y);
    }
    return base.concat(InkBlow.layers(stroke,edge,amount,contact,inkStyle).filter(layer=>!layer.knockout));
  }
  function layers(d, mode, edge, amount, wetness, baseGrain) {
    if (isTexture(mode)) return InkFacets.layers(wetness.strokes[0],mode,edge,amount,wetness.contact,wetness.progress);
    if (mode === 'flat') return FlatInk.layers(wetness.strokes[0],edge,amount,wetness.openLast);
    if (mode === 'viscous') return Viscous.layers(wetness.strokes,edge,amount,wetness);
    if (mode === 'coral') return CoralInk.layers(wetness.strokes[0],edge,amount,wetness);
    if (mode === 'blow') return blownInk(wetness.strokes[0],edge,amount,wetness.contact,wetness.inkStyle);
    if (mode === 'monotype') return Monotype.layers(wetness.strokes,edge,amount,wetness);
    if (mode === 'scrape') return InkScraper.layers(wetness.strokes[0],edge,amount,wetness.contact);
    if (mode === 'fold') {
      const {strokes,openLast} = wetness;
      if(strokes[0].testStrip) return InkFacets.strip(strokes[0],openLast);
      return [...FoldBody.layers(strokes,edge), ...FoldSpray.layers(strokes,amount,{openLast})];
    }
    if (mode === 'dip' && amount > 0) {
      return DipInk.layers(d,edge,amount,wetness,baseGrain);
    }
    if (mode === 'washi' && amount > 0) return WashiInk.layers(d,edge,amount,wetness,baseGrain);
    if (mode === 'washi' || mode === 'dip') { mode = 'ink'; amount = baseGrain ?? .72; }
    if (mode === 'dry') return DryPen.layers(d,edge,amount).concat(Tines.print(wetness?.strokes,edge,amount,mode));
    if (mode === 'sheen') return SheenInk.layers(d,edge,amount,wetness);
    if (mode === 'chrome') return ChromeInk.layers(d,edge,amount,wetness);
    if (!amount) return [{d, ...attributes(edge)}];
    const {body, veil, flecks} = InkGrain.render(d,edge,amount);
    return [
      {d:veil, fill:'#17171a', opacity:0.34},
      {d:body, fill:'#17171a'},
      {d:flecks, fill:'#17171a', opacity:0.84},
    ].concat(Tines.print(wetness?.strokes,edge,amount,'ink'));
  }
  function paintLayers(group, paths) {
    if (paths.length !== group.childElementCount || group.firstElementChild?.localName === 'mask') {
      group.replaceChildren(...paths.map(() => document.createElementNS(group.namespaceURI,'path')));
    }
    paths.forEach((attrs,i) => {
      const path = group.children[i];
      for (const key of path.getAttributeNames()) {
        if (!(key in attrs)) path.removeAttribute(key);
      }
      for (const [key,value] of Object.entries(attrs)) {
        if (path.getAttribute(key) !== String(value)) path.setAttribute(key,value);
      }
    });
  }
  function isTexture(mode) { return mode==='water' || mode==='agate' || mode==='frost'; }
  function editsInk(mode) { return mode === 'scrape' || mode === 'blow' || isTexture(mode); }
  // A textured nib opens its own impression. A paper tool cuts into earlier ink.
  // Keep these holes transparent over older marks and on a transparent export.
  function paintPrint(group, paths, mode, id) {
    if (!paths.some(path => path.knockout) && (!editsInk(mode) || mode === 'frost')) {
      paintLayers(group,paths);
      return null;
    }
    const node = name => document.createElementNS(group.namespaceURI,name);
    const mask = node('mask');
    mask.id = id;
    mask.setAttribute('maskUnits','userSpaceOnUse');
    mask.setAttribute('x','0');
    mask.setAttribute('y','0');
    mask.setAttribute('width','1000');
    mask.setAttribute('height','1000');
    const sheet = node('rect');
    sheet.setAttribute('width','1000');
    sheet.setAttribute('height','1000');
    sheet.setAttribute('fill','white');
    const holes = node('g');
    const cuts = paths.filter(path => path.knockout).map(({knockout,...attrs}) => ({...attrs,fill:attrs.fill==='none'?'none':'black'}));
    paintLayers(holes,cuts);
    mask.append(sheet,holes);
    const pigment = node('g');
    paintLayers(pigment,paths.filter(path => !path.knockout));
    // Keep the earlier strokes mounted during the next move of a paper tool.
    const reuse = editsInk(mode) && group.childElementCount === 3 && group.firstElementChild?.id === id;
    const masked = editsInk(mode) ? (reuse ? group.children[1] : node('g')) : pigment;
    masked.setAttribute('mask','url(#'+id+')');
    if (editsInk(mode)) {
      if (reuse) {
        group.children[0].replaceWith(mask);
        group.children[2].replaceWith(pigment);
      } else group.replaceChildren(mask,masked,pigment);
      return masked;
    }
    group.replaceChildren(mask,masked);
    return null;
  }
  const surfaces = new WeakMap();
  function paint(group, d, mode, edge, amount, wetness, baseGrain) {
    const previous = surfaces.get(group);
    if (previous && previous.d === d && previous.mode === mode && previous.edge === edge && previous.amount === amount && previous.wetness === wetness && previous.baseGrain === baseGrain) return;
    paintLayers(group,layers(d,mode,edge,amount,wetness,baseGrain));
    surfaces.set(group,{d,mode,edge,amount,wetness,baseGrain});
  }
  function markupLayers(paths) {
    return paths.map(attrs => {
      // Geometry and attributes come exclusively from the pen and the material.
      const fields = Object.entries(attrs).map(([key,value]) => `${key}="${value}"`).join(' ');
      return `<path ${fields}/>`;
    }).join('');
  }
  function markup(d, mode, edge, amount, wetness, baseGrain) {
    return markupLayers(layers(d,mode,edge,amount,wetness,baseGrain));
  }
  globalThis.SigilFinish = {defs, editsInk, isTexture, layers, paint, markup, paintLayers, paintPrint, markupLayers};
})();
