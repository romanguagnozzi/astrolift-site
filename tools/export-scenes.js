/*
  Makes the still drawings in media/scenes from the same shapes the site animates.
  Only needed if js/scene-models.js changes:   node tools/export-scenes.js
*/
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
const box = vm.createContext({ console: console });
box.globalThis = box;
['js/vendor/three.min.js', 'js/scene-models.js', 'js/scene-engine.js'].forEach(f => vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), box, { filename: f }));
const { THREE, ASTRO_SCENES } = box;

function render(name, o) {
  const W = o.w, H = o.h, S = o.scale || 2.4, bw = Math.round(W * S), bh = Math.round(H * S);
  const d = new ASTRO_SCENES.Drawing(name, { wide: o.wide, zoom: o.zoom || 1, shift: o.shift });
  d.active = o.active || 0;
  if (o.lift) d.model.lift = o.lift;
  d.pose(o.time || 0, W / H);
  const cam = d.camera, view = cam.matrixWorldInverse, proj = cam.projectionMatrix, v = new THREE.Vector3();
  const front = d.shared.uFront.value, back = d.shared.uBack.value;
  const mv = new THREE.Matrix4();

  /* view space first, then screen */
  function toView(m, x, y, z) { v.set(x, y, z).applyMatrix4(m); return [v.x, v.y, v.z]; }
  function toScreen(p) {
    const e = proj.elements, w = -p[2];
    return [((e[0] * p[0] + e[8] * p[2]) / w * 0.5 + 0.5) * W, (0.5 - (e[5] * p[1] + e[9] * p[2]) / w * 0.5) * H, w];
  }

  /* 1. depth map of the solids */
  const depth = new Float32Array(bw * bh);          // stores 1 / distance, 0 = nothing there
  const cover = new Uint8Array(bw * bh);            // 1 = yellow in shade, 2 = yellow in light
  const sun = new THREE.Vector3(...ASTRO_SCENES.SUN).transformDirection(view).normalize();
  d.model.parts.forEach(part => {
    mv.multiplyMatrices(view, part.node.matrixWorld);
    part.surfaces.forEach(s => {
      const pts = [], light = [];
      if (s.painted) for (let i = 0; i < s.pos.length; i += 3) {
        const q = toView(mv, s.pos[i], s.pos[i + 1], s.pos[i + 2]);
        v.set(s.nor[i], s.nor[i + 1], s.nor[i + 2]).transformDirection(mv);
        light.push([v.x, v.y, v.z, -(v.x * q[0] + v.y * q[1] + v.z * q[2])]);
      }
      for (let i = 0; i < s.pos.length; i += 3) { const q = toScreen(toView(mv, s.pos[i], s.pos[i + 1], s.pos[i + 2])); pts.push([q[0] * S, q[1] * S, q[2]]); }
      for (let i = 0; i < s.idx.length; i += 3) {
        const a = pts[s.idx[i]], b = pts[s.idx[i + 1]], c = pts[s.idx[i + 2]];
        if (a[2] < 1 || b[2] < 1 || c[2] < 1) continue;
        const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
        if (Math.abs(area) < 1e-9) continue;
        const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))), x1 = Math.min(bw - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
        const y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))), y1 = Math.min(bh - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
        const ia = 1 / a[2], ib = 1 / b[2], ic = 1 / c[2];
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
          const px = x + 0.5, py = y + 0.5;
          const wa = ((b[0] - px) * (c[1] - py) - (b[1] - py) * (c[0] - px)) / area;
          const wb = ((c[0] - px) * (a[1] - py) - (c[1] - py) * (a[0] - px)) / area, wc = 1 - wa - wb;
          if (wa < 0 || wb < 0 || wc < 0) continue;
          const iz = wa * ia + wb * ib + wc * ic, k = y * bw + x;
          if (iz > depth[k]) {
            depth[k] = iz;
            if (!s.painted) { cover[k] = 0; continue; }
            const A = light[s.idx[i]], B = light[s.idx[i + 1]], C = light[s.idx[i + 2]], n = [0, 1, 2, 3].map(j => (A[j] * wa * ia + B[j] * wb * ib + C[j] * wc * ic) / iz);
            cover[k] = (n[0] * sun.x + n[1] * sun.y + n[2] * sun.z) * (n[3] < 0 ? -1 : 1) >= 0 ? 2 : 1;
          }
        }
      }
    });
  });
  const near = (x, y) => { x = Math.min(bw - 1, Math.max(0, Math.round(x - 0.5))); y = Math.min(bh - 1, Math.max(0, Math.round(y - 0.5))); return depth[y * bw + x]; };
  function hidden(p) {
    const x = p[0] * S, y = p[1] * S, e = 1.6 * S * 0.8;
    const iz = Math.min(near(x, y), near(x + e, y), near(x - e, y), near(x, y + e), near(x, y - e));
    return iz > 0 && p[2] - 1 / iz > 0.09;
  }

  const paint = (x, y) => { x = Math.round(x * S - 0.5); y = Math.round(y * S - 0.5); return x >= 0 && y >= 0 && x < bw && y < bh && cover[y * bw + x] > 0; };
  const onPaint = q => paint(q[0], q[1]) || paint(q[0] + 1, q[1]) || paint(q[0] - 1, q[1]) || paint(q[0], q[1] + 1) || paint(q[0], q[1] - 1);

  /* 2. walk every line, keep what can be seen, group by brightness and width */
  const groups = {};
  function put(run, pen, level) {
    if (run.length < 2 || level < 1) return;
    const dark = level > 100, key = (pen[0] >= 0.75 ? 'a' : pen[0] >= 0.6 ? 'b' : 'c').toUpperCase();
    const k = (dark ? key : key.toLowerCase()) + (dark ? level - 100 : level);
    (groups[k] = groups[k] || []).push(run);
  }
  function walk(view3, pen, alpha, mult) {
    let run = [], level = -1;
    const flush = () => { put(run, pen, level); run = run.length ? [run[run.length - 1]] : []; };
    for (let i = 1; i < view3.length; i++) {
      let a = view3[i - 1], b = view3[i];
      if (a[2] > -1.02 && b[2] > -1.02) { flush(); run = []; continue; }
      const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(1, Math.min(400, Math.ceil(len / 0.07)));
      for (let k = i === 1 ? 0 : 1; k <= n; k++) {
        const t = k / n, p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
        if (p[2] > -1.02) { flush(); run = []; level = -1; continue; }
        const q = toScreen(p), u = (i - 1 + t) / (view3.length - 1);
        const m = 40, out = q[0] < -m || q[0] > W + m || q[1] < -m || q[1] > H + m;
        const fog = 1 - 0.62 * Math.min(1, Math.max(0, (q[2] - front) / (back - front)));
        let bright = pen[1] * alpha(u) * mult * fog * (hidden(q) ? (pen[3] > 0.2 ? pen[3] : 0) : 1);
        const n9 = out ? 0 : Math.round(Math.min(1, bright) * 9), l = n9 && onPaint(q) ? n9 + 100 : n9;
        if (l !== level) { if (run.length) { run.push(q); } put(run, pen, level); run = [q]; level = l; } else run.push(q);
      }
    }
    put(run, pen, level);
  }
  d.model.parts.forEach(part => {
    mv.multiplyMatrices(view, part.node.matrixWorld);
    const gain = part.gain.value;
    if (gain < 0.02) return;
    part.lines.forEach(line => {
      let total = 0; const at = [0];
      for (let i = 1; i < line.pts.length; i++) { const p = line.pts[i - 1], q = line.pts[i]; total += Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); at.push(total); }
      const f = line.flow, fade = line.fade || (() => 1);
      const alpha = u => {
        const j = Math.min(line.pts.length - 2, Math.floor(u * (line.pts.length - 1))), t = u * (line.pts.length - 1) - j, s = at[j] + (at[j + 1] - at[j]) * t;
        let x = 1;
        if (f) { x = s / f.gap - (o.time || 0) * f.speed + (f.phase || 0); x -= Math.floor(x); x = (f.base || 0) + (1 - (f.base || 0)) * Math.pow(x, 5); }
        return fade(s / total) * x;
      };
      walk(line.pts.map(p => toView(mv, p[0], p[1], p[2])), line.pen, alpha, gain);
    });
    const inv = new THREE.Matrix4().copy(part.node.matrixWorld).invert(), eye = new THREE.Vector3().copy(cam.position).applyMatrix4(inv);
    part.surfaces.forEach(s => {
      if (!s.smooth || !s.nor) return;
      const segs = [];
      ASTRO_SCENES.outlineSegments(s, [eye.x, eye.y, eye.z], new Float32Array(s.pos.length / 3), (a, b, c, e, f, g) => { if (Math.hypot(a - e, b - f, c - g) > 1e-6) segs.push([[a, b, c], [e, f, g]]); });
      chain(segs).forEach(l => walk(l.map(p => toView(mv, p[0], p[1], p[2])), s.pen, () => 1, gain));
    });
  });

  /* 3. write it out */
  const f1 = n => String(Math.round(n * 10) / 10).replace(/^(-?)0\./, '$1.');
  /* The yellow: the whole covered area in the shaded tone, then the lit part on top */
  let body = '';
  [[1, '#D38A00'], [2, '#F5AE0D']].forEach(t => {
    const d = regions(cover, bw, bh, t[0]).map(loop => {
      const all = loop.map(q => [q[0] / S, q[1] / S]), m = all.length >> 1;
      const p = simplify(all.slice(0, m + 1), 0.3).concat(simplify(all.slice(m), 0.3).slice(1));
      if (p.length < 4) return '';
      let area = 0; for (let i = 1; i < p.length; i++) area += p[i - 1][0] * p[i][1] - p[i][0] * p[i - 1][1];
      return Math.abs(area) < 3 ? '' : 'M' + p.slice(0, -1).map(q => f1(q[0]) + ' ' + f1(q[1])).join('L') + 'z';
    }).join('');
    if (d) body += '<path stroke="' + t[1] + '" stroke-width=".5" fill="' + t[1] + '" fill-rule="evenodd" d="' + d + '"/>';
  });
  const width = { a: 1.6, b: 1.25, c: 1 };
  let dark = '', pale = '';
  Object.keys(groups).sort().forEach(key => {
    let str = '';
    groups[key].forEach(run => {
      const p = simplify(run.map(q => [q[0], q[1]]), 0.22);
      let L = 0; for (let i = 1; i < p.length; i++) L += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
      if (L < 0.7) return;
      let x = Math.round(p[0][0] * 10) / 10, y = Math.round(p[0][1] * 10) / 10;
      str += 'M' + f1(x) + ' ' + f1(y) + 'l';
      for (let i = 1; i < p.length; i++) {
        const nx = Math.round(p[i][0] * 10) / 10, ny = Math.round(p[i][1] * 10) / 10, dx = f1(nx - x), dy = f1(ny - y);
        str += (i > 1 && dx[0] !== '-' ? ' ' : '') + dx + (dy[0] === '-' ? '' : ' ') + dy; x = nx; y = ny;
      }
    });
    if (!str) return;
    const kind = key[0], op = (key.slice(1) / 9).toFixed(2).replace(/^0/, '');
    const one = '<path d="' + str + '" stroke-width="' + width[kind.toLowerCase()] + '" opacity="' + op + '"/>';
    if (kind < 'a') dark += one; else pale += one;
  });
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" fill="none" stroke-linecap="round" stroke-linejoin="round"><style>path{vector-effect:non-scaling-stroke}</style>' + body + '<g stroke="#CFE0EE">' + pale + '</g>' + (dark ? '<g stroke="#0E2036">' + dark + '</g>' : '') + '</svg>';
}

/* Closed outlines, in pixels, of every area where the map is at least n */
function regions(map, w, h, n) {
  const on = (x, y) => x >= 0 && y >= 0 && x < w && y < h && map[y * w + x] >= n, next = new Map(), W1 = w + 2, loops = [];
  const add = (x0, y0, x1, y1) => { const k = y0 * W1 + x0; (next.get(k) || next.set(k, []).get(k)).push([x1, y1]); };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!on(x, y)) continue;
    if (!on(x, y - 1)) add(x, y, x + 1, y);
    if (!on(x + 1, y)) add(x + 1, y, x + 1, y + 1);
    if (!on(x, y + 1)) add(x + 1, y + 1, x, y + 1);
    if (!on(x - 1, y)) add(x, y + 1, x, y);
  }
  for (const k of next.keys()) while (next.get(k).length) {
    const loop = [[k % W1, Math.floor(k / W1)]];
    let at = k;
    do { const list = next.get(at), q = list.pop(); loop.push(q); at = q[1] * W1 + q[0]; } while (at !== k && next.get(at) && next.get(at).length);
    if (loop.length > 12) loops.push(smoothLoop(loop));
  }
  return loops;
}
/* take the stair steps out of a pixel outline */
function smoothLoop(p) {
  const n = p.length - 1, out = [];
  for (let i = 0; i < n; i++) { let x = 0, y = 0; for (let j = -2; j <= 2; j++) { const q = p[(i + j + n) % n]; x += q[0]; y += q[1]; } out.push([x / 5, y / 5]); }
  out.push(out[0]);
  return out;
}

/* join loose pieces end to end */
function chain(segs) {
  const key = p => p.map(n => Math.round(n * 2e4)).join(), ends = new Map(), used = new Uint8Array(segs.length), out = [];
  segs.forEach((s, i) => s.forEach(p => { const k = key(p); (ends.get(k) || ends.set(k, []).get(k)).push(i); }));
  segs.forEach((s, i) => {
    if (used[i]) return; used[i] = 1; const line = [s[0], s[1]];
    for (const back of [0, 1]) for (;;) {
      const tip = back ? line[0] : line[line.length - 1], n = (ends.get(key(tip)) || []).find(j => !used[j]);
      if (n === undefined) break;
      used[n] = 1; const q = key(segs[n][0]) === key(tip) ? segs[n][1] : segs[n][0];
      if (back) line.unshift(q); else line.push(q);
    }
    out.push(line);
  });
  return out;
}
function simplify(p, e) {
  if (p.length < 3) return p;
  const keep = new Uint8Array(p.length), stack = [[0, p.length - 1]]; keep[0] = keep[p.length - 1] = 1;
  while (stack.length) {
    const [a, b] = stack.pop(), dx = p[b][0] - p[a][0], dy = p[b][1] - p[a][1], L = Math.hypot(dx, dy); let m = e, k = 0;
    for (let i = a + 1; i < b; i++) { const d = L < 1e-6 ? Math.hypot(p[i][0] - p[a][0], p[i][1] - p[a][1]) : Math.abs(dy * (p[i][0] - p[a][0]) - dx * (p[i][1] - p[a][1])) / L; if (d > m) { m = d; k = i; } }
    if (k) { keep[k] = 1; stack.push([a, k], [k, b]); }
  }
  return p.filter((_, i) => keep[i]);
}

const jobs = {
  'dbf-tall': ['dbf', { w: 620, h: 848 }], 'aero-tall': ['aero', { w: 620, h: 848 }], 'rocket-tall': ['rocket', { w: 620, h: 848, active: 0.12 }], 'cubesat-tall': ['cubesat', { w: 620, h: 848 }],
  'dbf-wide': ['dbf', { w: 640, h: 320, wide: true, time: 1 }], 'aero-wide': ['aero', { w: 640, h: 320, wide: true, time: 1 }], 'rocket-wide': ['rocket', { w: 640, h: 320, wide: true, time: 1 }], 'cubesat-wide': ['cubesat', { w: 640, h: 320, wide: true, time: 1 }],
  'rocket-liftoff': ['rocket', { w: 900, h: 900, lift: 7.5, active: 1, time: 4 }], 'rocket-liftoff-phone': ['rocket', { w: 780, h: 860, lift: 2.3, active: 1, time: 4 }]
};
const only = process.argv.slice(2);
fs.mkdirSync(path.join(root, 'media/scenes'), { recursive: true });
Object.keys(jobs).forEach(k => {
  if (only.length && !only.includes(k)) return;
  const svg = render(jobs[k][0], jobs[k][1]);
  fs.writeFileSync(path.join(root, 'media/scenes', k + '.svg'), svg);
  console.log(k, Math.round(svg.length / 1024) + ' KB');
});
