/* Lifting the plate opens a branching network of paper channels in the ink. */
(() => {
  'use strict';
  const cache = new WeakMap();
  const clamp = x => Math.min(1, Math.max(0,x));
  const mix = (a,b,t) => a+(b-a)*t;
  const xy = (x,y) => Math.round(x*10)/10+' '+Math.round(y*10)/10;
  function generator(seed) {
    return () => {
      seed = (Math.imul(1664525,seed)+1013904223) >>> 0;
      return seed/4294967296;
    };
  }

  function ribbon(points,smooth=false) {
    if (points.length < 2) return '';
    const left = [], right = [];
    for (const p of points) {
      left.push([p.x+p.nx*p.lo,p.y+p.ny*p.lo]);
      right.push([p.x+p.nx*p.hi,p.y+p.ny*p.hi]);
    }
    const outline = left.concat(right.reverse());
    let path = 'M'+xy(...outline[0]);
    for (let i=1; i<outline.length; i++) {
      const [x,y] = outline[i];
      if (smooth) {
        const [a,b] = outline[(i+1)%outline.length];
        path += 'Q'+xy(x,y)+' '+xy((x+a)/2,(y+b)/2);
      } else {
        // Short tributaries need thousands of vertices. Delta-encode them
        // after rounding, so this doesn't accumulate error along the branch.
        const [a,b] = outline[i-1];
        const dx = (Math.round(10*x)-Math.round(10*a))/10;
        const dy = (Math.round(10*y)-Math.round(10*b))/10;
        path += 'l'+dx+' '+dy;
      }
    }
    return path+'Z';
  }

  // The two banks have independent tooth. A low-frequency drift moves the
  // centre of the channel, so the deposit doesn't look like a stroked path.
  function deposit(stroke,rails,edge,random) {
    const points = Nib.sampleStroke(stroke.points);
    const length = rails.at(-1).s;
    const size = Math.min(180, Number(stroke.width) || 18);
    // A dab contacts the full face of the plate. Give it a short local
    // axis, including for the tiny drag events produced by a fingertip.
    if (length < Math.min(14, size*.28)) {
      const p = points[0], end = points.at(-1);
      const angle = length > 1 ? Math.atan2(end.y-p.y,end.x-p.x) : random()*Math.PI;
      const nx = -Math.sin(angle), ny = Math.cos(angle);
      const radius = Math.max(3,size*(.28+.15*(p.p ?? .62)))+edge*.4;
      const count = Math.max(16,Math.ceil(radius*.95));
      return Array.from({length:count+1},(_,i) => {
        const t = i/count, u = 2*t-1, a = radius*u;
        const half = radius*Math.sqrt(1-u*u)*(.77+.07*Math.sin(7*t));
        const x = (p.x+end.x)*.5+a*ny, y = (p.y+end.y)*.5-a*nx;
        const lo = -half*(.91+.18*random()), hi = half*(.94+.16*random());
        return {x,y,nx,ny,half,lo,hi,s:2*radius*t,v:.19*half*Math.sin(9*t)};
      });
    }
    const width = Math.min(size,length*.88+.12*size);
    const row = [];
    let drift = 0, load = 0, offset = 0;
    for (let i=0; i<rails.length; i++) {
      const {x,y,nx,ny,s} = rails[i];
      const a = points[Math.max(0,i-2)], b = points[Math.min(i+2,points.length-1)];
      const speed = (b.s-a.s)/Math.max(1,b.t-a.t);
      const pressure = points[i].p ?? .4+.65/(1+speed*.85);
      load = mix(load,.12+.88*pressure,i ? .35 : 1);
      const taper = Math.sin(1.57*Math.min(1,s/Math.min(.32*length,width*1.15+10),
        (length-s)/Math.min(.40*length,width*1.6+12)));
      const face = .57+.43*Math.abs(nx*.85-ny*.5268);
      const half = (.56*width*load*face+.41*edge)*taper;
      const lo = -half*(1+edge*.047*(random()-.5)), hi = half*(1+edge*.047*(random()-.5));
      drift = .87*drift+(random()-.5)*.15;
      offset = Math.min(.43,Math.max(-.43,.96*offset+drift*.47));
      const v = half*(offset+.036*(random()-.5));
      row.push({x,y,nx,ny,s,lo,hi,half,v});
    }
    return row;
  }

  // Work on the unrolled strip, mapping short steps back to the sheet. This
  // lets a vein follow a curve without crossing its bank at a tight turn.
  function section(row,s) {
    const index = (row.length-1)*clamp(s/row.at(-1).s);
    const i = Math.floor(index), t = index-i;
    const a = row[i], b = row[Math.min(i+1,row.length-1)];
    return {x:mix(a.x,b.x,t), y:mix(a.y,b.y,t), nx:mix(a.nx,b.nx,t),
      ny:mix(a.ny,b.ny,t), half:mix(a.half,b.half,t), v:mix(a.v,b.v,t)};
  }

  function network(row,amount,edge,random) {
    const paths = [], trunk = [], soft = [], grain = [], dust = [], dragged = [], haze = [];
    const length = row.at(-1).s;
    const scale = Math.sqrt(edge/2.2);
    const phase = random()*8;
    // Areas of stronger suction open into pale, ragged basins connected by
    // hairlines. The shortest marks, including single presses, get one basin.
    function rupture(s) {
      const a = length < 130 ? Math.sin(Math.PI*s/length) :
        .51+.29*Math.sin(s*.045+phase)+.24*Math.sin(s*.089-phase*.58)+.12*Math.cos(s*.171);
      return clamp(a)**2.25;
    }
    function chip(x,y,dx,dy,w,h) {
      return 'M'+xy(x-dx*w,y-dy*w)+'l'+xy(dx*w*.81-dy*h,dy*w*.81+dx*h)+
        ' '+xy(dx*w*1.38+dy*h,dy*w*1.38-dx*h)+' '+xy(-dx*w*.94+dy*h*.67,-dy*w*.94-dx*h*.67)+'Z';
    }
    // The direction of the lift persists for several teeth of the plate.
    // Leave torn fans at the edges and sparse islands just beyond contact.
    for (const side of [-1,1]) {
      let pull = 0, stain = 0;
      for (const p of row) {
        const {x,y,nx,ny,s,half} = p;
        if (half < .55) continue;
        const wet = .5+.5*Math.sin(s*.052+side*phase);
        stain = .73*stain+.27*random();
        pull = .82*pull+.18*(random()-.5);
        const a = side<0 ? p.lo : p.hi;
        const lift = (.3+wet*wet)*amount*(.58+.42*scale);
        const radius = Math.min(half*.64,3+half*.28);
        const height = radius*lift*(.11+random()**3+.45*stain);
        const dx = nx*side*.61+ny*(.42+pull), dy = ny*side*.61-nx*(.42+pull);
        const tx = x+nx*a*.95, ty = y+ny*a*.95;
        const w = Math.min(3.8,half*.29)*(.26+random());
        const fan = 'M'+xy(tx-ny*w,ty+nx*w)+'l'+xy(dx*height*.73+ny*w*.5,dy*height*.73-nx*w*.5)+
          ' '+xy(dx*height*.27+ny*w*.7,dy*height*.27-nx*w*.7)+'L'+xy(tx+ny*w,ty-nx*w)+'Z';
        (random()<.76 ? dragged : haze).push(fan);
        if (random()<.66) {
          const d = height+radius*lift*random()**2*2.2;
          const r = (.18+random()**2*1.72)*amount*scale;
          dust.push(chip(tx+dx*d,ty+dy*d,dx,dy,r*(.75+random()*1.9),r));
        }
        if (random()<.28+wet*.35) {
          const d = radius*lift*(.25+random()**3*1.5);
          paths.push(chip(tx,ty,dx,dy,d,1.2*w*amount));
        }
      }
    }
    const thickness = half => (.25+.028*half)*Math.min(1,half/3)*(.4+.92*amount);
    const occupied = new Set();
    // Each growing tip claims a strip of wet ink. Neighbours stop at an
    // occupied cell, leaving little unbroken black islands between branches.
    const cell = (s,v) => Math.round(s/2)*256+Math.round(v/2);
    function shoot(s,v,angle,reach,radius,depth,side) {
      if (radius < .105 || reach < 1.8) return;
      const line = [], nodes = [];
      const steps = Math.ceil(reach/1.73);
      let heading = angle;
      for (let i=0; i<=steps; i++) {
        const p = section(row,s);
        if (i && (Math.abs(v) > p.half*.94 || side*(v-p.v)<.2)) break;
        const id = cell(s,v);
        if (i>2 && occupied.has(id) && id!==nodes.at(-1).id) break;
        occupied.add(id);
        const r = radius*(1-.91*i/steps)*(.56+.82*random());
        const cos = Math.cos(heading), sin = Math.sin(heading);
        const nx = p.nx*cos-p.ny*sin, ny = p.ny*cos+p.nx*sin;
        const x = p.x+v*p.nx, y = p.y+v*p.ny;
        line.push({x,y,nx,ny,lo:-r*(.6+.95*random()),hi:r*(.6+.95*random())});
        nodes.push({s,v,heading,id,r});
        heading = mix(heading,angle,.23)+(random()-.5)*1.09;
        s += Math.cos(heading)*reach/steps;
        v += Math.sin(heading)*reach/steps;
      }
      line.at(-1).lo = line.at(-1).hi = 0;
      paths.push(ribbon(line));
      if (depth===0) return;
      let fork = random()<.5 ? 1 : -1;
      for (let i=1+Math.floor(random()*2); i<nodes.length-1; i+=2+Math.floor(random()*3)) {
        const n = nodes[i];
        const angle = n.heading+fork*(.5+random()*.95);
        const size = Math.min(reach*.61,(nodes.length-i)*(.58+random()*.73));
        shoot(n.s,n.v,angle,size,.57*n.r+.11,depth-1,side);
        if (random()<.72) fork *= -1;
      }
    }
    let next = 0, previousSide = 1;
    for (const p of row) {
      const {x,y,nx,ny,s,v,half} = p;
      const r = thickness(half);
      const basin = rupture(s);
      const open = .82*r+half*basin*.32*amount;
      const bloom = Math.max(.22*half*basin, r*1.6);
      soft.push({...p,lo:v-open-bloom*(.18+random()*1.8),hi:v+open+bloom*(.2+random()*1.6)});
      trunk.push({...p,lo:v-open*(.43+1.06*random()),hi:v+open*(.43+1.06*random())});
      if (half<1.9) continue;
      // Dry grains gather along the lip of the impression.
      for (let i=0; i<4; i++) {
        const offset = half*(random()<.5 ? 1 : -1)*(1.02-random()**2*.55);
        const a = x+nx*offset, b = y+ny*offset;
        const w = (.26+random()**3*2.25)*amount*scale;
        grain.push(chip(a,b,ny,-nx,w*(1+random()),w));
      }
      if (s<next) continue;
      const side = random()<.74 ? -previousSide : previousSide;
      previousSide = side;
      const reach = (half-v*side)*(.63+.85*random());
      const direction = side*(.65+random()*1.32);
      shoot(s,v+side*open*.38,direction,reach,r*(.88+random()+basin*.8)+.11,amount>.52 ? 3 : 2,side);
      next = s+(3.2+half*.207)*(.29+random()*1.03)/(.33+amount);
    }
    paths.push(ribbon(trunk));
    // A little pigment remains in the ragged transition to a clean split.
    // These fine dry streaks follow the original motion of the plate.
    const scars = [ribbon(soft)];
    for (let i=1; i<row.length; i+=1+Math.floor(random()*3)) {
      const side = random()<.5 ? -1 : 1;
      const strip = [], size = .035+random()**2*.17;
      const steps = 3+Math.ceil(random()**2*17);
      let v = .34+random()*.69;
      for (let j=0;j<steps && i+j<row.length;j++) {
        const p = row[i+j];
        v = clamp(v+.09*(random()-.5));
        const r = size*amount*Math.sin(Math.PI*j/steps)*(.43+random());
        const c = side*v*p.half;
        strip.push({...p,lo:c-r*p.half,hi:c+r*p.half});
      }
      scars.push(ribbon(strip));
    }
    return [
      {d:haze.join(''),fill:'#332c28',opacity:.53},
      {d:dragged.join(''),fill:'#151517'},
      {d:dust.join(''),fill:'#242022',opacity:.9},
      {d:scars.join(''),knockout:true,opacity:.29*amount},
      {d:paths.join(''),knockout:true,opacity:clamp(amount*2.4)},
      {d:grain.join(''),knockout:true,opacity:.71}
    ].filter(p=>p.d);
  }

  function impression(stroke,rails,edge) {
    const random = generator(Math.round(rails[0].x*31)*8191+Math.round(rails[0].y*29));
    const row = deposit(stroke,rails,edge,random);
    return {row,random,body:{d:ribbon(row,true),fill:'#151517'}};
  }
  function print(stroke,edge,amount,open) {
    const rails = Nib.railSamples(stroke);
    if (!rails.length) return [];
    const saved = cache.get(stroke);
    if (saved && saved.rails===rails && saved.edge===edge && saved.amount===amount &&
        saved.open===open && saved.mirror===stroke.mirror) return saved.paths;
    const {row,random,body} = impression(stroke,rails,edge);
    const paths = [body];
    if (!open && amount>0) paths.push(...network(row,amount,edge,random));
    if (stroke.mirror) paths.push(...paths.map(p=>({...p,transform:'translate(1000 0) scale(-1 1)'})));
    cache.set(stroke,{rails,edge,amount,open,mirror:stroke.mirror,paths});
    return paths;
  }
  function layers(strokes,edge=2.2,amount=.8,{openLast=false}={}) {
    return strokes.flatMap((stroke,i)=>print(stroke,edge,amount,openLast && i===strokes.length-1));
  }
  globalThis.Monotype = {layers,impression,section};
})();
