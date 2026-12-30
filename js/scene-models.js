/*
  AstroLift line drawings: the shapes.

  Four subjects built from code, no 3D files:
    dbf      small propeller aircraft in a banked turn
    aero     wide-wing cargo aircraft on approach
    rocket   slim rocket on its pad
    cubesat  small satellite above the horizon

  This file only describes geometry and how it moves. js/scene-engine.js draws it.
  Aircraft axes: x forward, y up, z right.
*/
(function (root) {
  'use strict';

  var T = root.THREE;
  var PI = Math.PI;

  /* Pens: half width (px), brightness, glow, how much shows through solid parts */
  var PENS = {
    outline: [0.80, 1.00, 0.00, 0.05],
    edge:    [0.62, 0.84, 0.00, 0.07],
    detail:  [0.52, 0.58, 0.00, 0.05],
    faint:   [0.48, 0.30, 0.00, 0.04],
    ghost:   [0.48, 0.34, 0.00, 0.26],
    ground:  [0.48, 0.30, 0.00, 0.00],
    flow:    [0.60, 0.90, 0.10, 0.00],
    smoke:   [0.66, 0.90, 0.00, 0.00]
  };

  /* ------------------------------------------------------------------ */
  /* Small maths helpers                                                 */
  /* ------------------------------------------------------------------ */

  function lerp(a, b, t) { return a + (b - a) * t; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function smooth(a, b, v) { var t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function rad(deg) { return deg * PI / 180; }
  function span(a, b, n) { var o = []; for (var i = 0; i <= n; i++) o.push(lerp(a, b, i / n)); return o; }
  function steps(a, b, gap) { return span(a, b, Math.max(1, Math.round(Math.abs(b - a) / gap))); }
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
  function mul(a, k) { return [a[0] * k, a[1] * k, a[2] * k]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function len(a) { return Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]); }
  function unit(a) { var l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  function mix3(a, b, t) { return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; }

  /* Repeatable "random" numbers, so every visit draws the same picture */
  function seeded(seed) {
    var s = seed;
    return function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  }

  /* Smooth curve through rows of [x, a, b, c...] without overshoot */
  function curve(keys) {
    var n = keys.length, m = keys[0].length, slopes = [], i, k;
    for (i = 0; i < n; i++) slopes.push(new Array(m).fill(0));
    for (k = 1; k < m; k++) {
      var d = [];
      for (i = 0; i < n - 1; i++) d.push((keys[i + 1][k] - keys[i][k]) / (keys[i + 1][0] - keys[i][0]));
      slopes[0][k] = d[0];
      slopes[n - 1][k] = d[n - 2];
      for (i = 1; i < n - 1; i++) slopes[i][k] = d[i - 1] * d[i] <= 0 ? 0 : 2 / (1 / d[i - 1] + 1 / d[i]);
    }
    return function (x) {
      var up = keys[n - 1][0] > keys[0][0], j = 0;
      while (j < n - 2 && (up ? x > keys[j + 1][0] : x < keys[j + 1][0])) j++;
      var a = keys[j], b = keys[j + 1], h = b[0] - a[0], t = clamp((x - a[0]) / h, 0, 1), out = [x];
      var t2 = t * t, t3 = t2 * t;
      for (var q = 1; q < m; q++) {
        out.push((2 * t3 - 3 * t2 + 1) * a[q] + (t3 - 2 * t2 + t) * h * slopes[j][q] +
          (-2 * t3 + 3 * t2) * b[q] + (t3 - t2) * h * slopes[j + 1][q]);
      }
      return out;
    };
  }

  /* ------------------------------------------------------------------ */
  /* Part: a rigid piece of a model                                      */
  /* ------------------------------------------------------------------ */

  function Part(parent, options) {
    options = options || {};
    this.node = new T.Object3D();
    this.surfaces = [];          // solids: they hide lines behind them
    this.lines = [];             // drawn lines
    this.gain = { value: 1 };    // brightness of the whole part, can animate
    this.painted = false;        // true: solids added from now on are covered in yellow
    if (parent) (parent.node || parent).add(this.node);
    if (options.list) options.list.push(this);
  }

  /*
    Add a polyline. points: [[x,y,z], ...]
    options: pen, close, fade(u) 0-1 along the line, flow {gap, speed, phase, base}
  */
  Part.prototype.line = function (points, pen, options) {
    options = options || {};
    var pts = options.close ? points.concat([points[0]]) : points;
    if (pts.length > 1) this.lines.push({ pts: pts, pen: PENS[pen || 'edge'], fade: options.fade || null, flow: options.flow || null });
    return this;
  };

  /* Add a solid from a grid of points. smooth: its outline is found from the view */
  Part.prototype.surface = function (rows, options) {
    options = options || {};
    var r = rows.length, c = rows[0].length, wrap = !!options.wrap, i, j;
    var pos = new Float32Array(r * c * 3), nor = new Float32Array(r * c * 3), idx = [];
    function at(a, b) { return rows[clamp(a, 0, r - 1)][wrap ? (b + c) % c : clamp(b, 0, c - 1)]; }
    for (i = 0; i < r; i++) for (j = 0; j < c; j++) {
      var p = rows[i][j], n = cross(sub(at(i, j + 1), at(i, j - 1)), sub(at(i + 1, j), at(i - 1, j)));
      if (len(n) < 1e-9) n = cross(sub(at(i ? i - 1 : 1, j + 1), at(i ? i - 1 : 1, j - 1)), sub(at(i + 1, j), at(i - 1, j)));
      n = unit(n);
      var o = (i * c + j) * 3;
      pos[o] = p[0]; pos[o + 1] = p[1]; pos[o + 2] = p[2];
      nor[o] = n[0]; nor[o + 1] = n[1]; nor[o + 2] = n[2];
    }
    for (i = 0; i < r - 1; i++) for (j = 0; j < (wrap ? c : c - 1); j++) {
      var k = (j + 1) % c, a = i * c + j, b = i * c + k, d = (i + 1) * c + j, e = (i + 1) * c + k;
      idx.push(a, b, d, b, e, d);
    }
    this.surfaces.push({ pos: pos, nor: nor, idx: new Uint32Array(idx), smooth: options.smooth !== false, pen: PENS[options.pen || 'outline'], most: options.most || 900, painted: this.painted });
    if (options.caps) {
      this.polygon(rows[0]);
      this.polygon(rows[r - 1]);
    }
    return this;
  };

  /* Flat solid polygon */
  Part.prototype.polygon = function (points) {
    var pos = new Float32Array(points.length * 3), nor = new Float32Array(points.length * 3), idx = [];
    var n = unit(cross(sub(points[1], points[0]), sub(points[points.length - 1], points[0])));
    points.forEach(function (p, i) {
      pos.set(p, i * 3);
      nor.set(n, i * 3);
      if (i > 1) idx.push(0, i - 1, i);
    });
    this.surfaces.push({ pos: pos, nor: nor, idx: new Uint32Array(idx), smooth: false, painted: this.painted });
    return this;
  };

  /* Box from its centre and half sizes, with optional rotation function */
  Part.prototype.box = function (c, h, pen, turn) {
    var p = [], i, self = this;
    for (i = 0; i < 8; i++) {
      var v = [(i & 1 ? 1 : -1) * h[0], (i & 2 ? 1 : -1) * h[1], (i & 4 ? 1 : -1) * h[2]];
      p.push(add(c, turn ? turn(v) : v));
    }
    [[0, 1, 3, 2], [4, 5, 7, 6], [0, 1, 5, 4], [2, 3, 7, 6], [0, 2, 6, 4], [1, 3, 7, 5]].forEach(function (f) {
      self.polygon(f.map(function (q) { return p[q]; }));
      self.line(f.map(function (q) { return p[q]; }), pen, { close: true });
    });
    return this;
  };

  /* Round bar between two points */
  Part.prototype.bar = function (a, b, r, r2) {
    var d = unit(sub(b, a)), u = unit(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), v = cross(d, u), rows = [];
    [[a, r], [b, r2 === undefined ? r : r2]].forEach(function (e) {
      var row = [];
      for (var i = 0; i < 10; i++) {
        var t = i / 10 * 2 * PI;
        row.push(add(e[0], add(mul(u, Math.cos(t) * e[1]), mul(v, Math.sin(t) * e[1]))));
      }
      rows.push(row);
    });
    return this.surface(rows, { wrap: true });
  };

  function circle(c, r, n, plane) {
    var o = [];
    for (var i = 0; i < n; i++) {
      var t = i / n * 2 * PI, a = Math.cos(t) * r, b = Math.sin(t) * r;
      o.push(plane === 'x' ? [c[0], c[1] + b, c[2] + a] : plane === 'y' ? [c[0] + a, c[1], c[2] + b] : [c[0] + a, c[1] + b, c[2]]);
    }
    return o;
  }

  /* ------------------------------------------------------------------ */
  /* Builders shared by the two aircraft                                 */
  /* ------------------------------------------------------------------ */

  /* Fuselage from keys [x, centre y, half width, half height, squareness] */
  function hull(part, keys, options) {
    var f = curve(keys), n = options.around || 40;
    function ringAt(x) {
      var k = f(x), row = [];
      for (var i = 0; i < n; i++) {
        var t = i / n * 2 * PI, c = Math.cos(t), s = Math.sin(t), e = 2 / k[4];
        row.push([x,
          k[1] + k[3] * (s < 0 ? -1 : 1) * Math.pow(Math.abs(s), e),
          k[2] * (c < 0 ? -1 : 1) * Math.pow(Math.abs(c), e)]);
      }
      return row;
    }
    var rows = steps(keys[0][0], keys[keys.length - 1][0], options.step || 0.16).map(ringAt);
    part.surface(rows, { wrap: true, caps: true });
    (options.frames || []).forEach(function (x) { part.line(ringAt(x), options.framePen || 'faint', { close: true }); });
    (options.hard || []).forEach(function (x) { part.line(ringAt(x), 'edge', { close: true }); });
    (options.stringers || []).forEach(function (deg) {
      var i = Math.round(deg / 360 * n) % n;
      part.line(rows.map(function (row) { return row[i]; }), 'faint');
    });
    return { at: f, ring: ringAt };
  }

  /* Upper and lower height of a cambered wing section at x (0 nose, 1 tail) */
  function section(x, t, m) {
    var th = 5 * t * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x * x * x - 0.1036 * x * x * x * x);
    var p = 0.4, c = x < p ? m / (p * p) * (2 * p * x - x * x) : m / ((1 - p) * (1 - p)) * (1 - 2 * p + 2 * p * x - x * x);
    return [c + th, c - th];
  }

  /*
    Wing, tailplane or fin.
    keys: [s, x, y, z, chord, thickness, camber, twist in degrees], s runs from root to tip
    options: upright (fin), ribs gap, spars [..], cut [s0, s1, x] for a moving surface
  */
  function foil(part, keys, options) {
    var f = curveLinear(keys), N = 11, upright = options.upright, before = part.painted;
    part.painted = true;         // wings and tails wear the covering film
    function point(s, xc, top) {
      var k = f(s), y = section(xc, k[5], k[6])[top ? 0 : 1] * k[4], a = rad(k[7] || 0);
      var dx = -xc * k[4], dy = y;
      if (a) { var q = dx + 0.3 * k[4]; dx = q * Math.cos(a) - dy * Math.sin(a) - 0.3 * k[4]; dy = q * Math.sin(a) + dy * Math.cos(a); }
      return upright ? [k[1] + dx, k[2], k[3] + dy] : [k[1] + dx, k[2] + dy, k[3]];
    }
    function profile(s, end) {
      var o = [], i, x;
      for (i = N; i >= 0; i--) { x = (1 - Math.cos(i / N * PI)) / 2; o.push(point(s, x * end, true)); }
      for (i = 1; i <= N; i++) { x = (1 - Math.cos(i / N * PI)) / 2; o.push(point(s, x * end, false)); }
      return o;
    }
    var s0 = keys[0][0], s1 = keys[keys.length - 1][0], cut = options.cut;
    var bands = cut ? [[s0, cut[0], 1], [cut[0], cut[1], cut[2]], [cut[1], s1, 1]] : [[s0, s1, 1]];
    bands.forEach(function (b) {
      if (b[1] - b[0] < 0.01) return;
      var marks = steps(b[0], b[1], options.ribs || 0.4);
      keys.forEach(function (k) { if (k[0] > b[0] + 0.02 && k[0] < b[1] - 0.02) marks.push(k[0]); });
      marks.sort(function (a, c) { return a - c; });
      part.surface(marks.map(function (s) { return profile(s, b[2]); }), { smooth: true });
      if (b[2] < 1) {
        var rear = marks.map(function (s) { return [point(s, b[2], true), point(s, b[2], false)]; });
        for (var i = 1; i < rear.length; i++) part.polygon([rear[i - 1][0], rear[i][0], rear[i][1], rear[i - 1][1]]);
        part.line(rear.map(function (q) { return q[0]; }), 'detail');
      } else {
        part.line(marks.map(function (s) { return point(s, 1, true); }), 'edge');
      }
      steps(b[0], b[1], options.ribs || 0.4).forEach(function (s, i, all) {
        if (s === s0 || s === s1) return;
        part.line(profile(s, b[2]), i === 0 || i === all.length - 1 ? 'detail' : 'faint');
      });
    });
    (options.spars || []).forEach(function (x) {
      var row = steps(s0, s1 - 0.05, 0.3);
      part.line(row.map(function (s) { return point(s, x, true); }), 'faint');
      part.line(row.map(function (s) { return point(s, x, false); }), 'faint');
    });
    var tip = profile(s1, 1);
    part.polygon(tip);
    part.line(tip, 'edge', { close: true });
    part.painted = before;
    return { point: point, profile: profile, at: f };
  }

  function curveLinear(keys) {
    return function (s) {
      var j = 0;
      while (j < keys.length - 2 && s > keys[j + 1][0]) j++;
      var a = keys[j], b = keys[j + 1], t = clamp((s - a[0]) / (b[0] - a[0]), 0, 1);
      return a.map(function (v, i) { return lerp(v, b[i], t); });
    };
  }

  /* Hinged flap, aileron, elevator or rudder cut from a foil */
  function hinge(model, parent, wing, s0, s1, xc) {
    var part = new Part(parent, { list: model.parts });
    part.painted = true;
    var a0 = wing.point(s0, xc, true), a1 = wing.point(s1, xc, true), b0 = wing.point(s0, xc, false), b1 = wing.point(s1, xc, false);
    var o = mix3(a0, b0, 0.5), end = mix3(a1, b1, 0.5), gap = 0.03;
    var t0 = wing.point(s0 + gap, 1, true), t1 = wing.point(s1 - gap, 1, true);
    function local(p) { return sub(p, o); }
    var A0 = local(mix3(a0, a1, gap)), A1 = local(mix3(a0, a1, 1 - gap)), B0 = local(mix3(b0, b1, gap)), B1 = local(mix3(b0, b1, 1 - gap));
    var E0 = local(t0), E1 = local(t1);
    part.polygon([A0, A1, E1, E0]).polygon([B0, B1, E1, E0]).polygon([A0, E0, B0]).polygon([A1, E1, B1]);
    part.line([A0, A1, E1, E0], 'edge', { close: true }).line([B0, B1, E1, E0], 'detail', { close: true });
    steps(0, 1, 0.42 / Math.abs(s1 - s0)).forEach(function (u) {
      if (u > 0.01 && u < 0.99) part.line([mix3(A0, A1, u), mix3(E0, E1, u)], 'faint');
    });
    part.node.position.set(o[0], o[1], o[2]);
    var axis = unit(sub(end, o)), v = new T.Vector3(axis[0], axis[1], axis[2]);
    part.turn = function (deg) { part.node.quaternion.setFromAxisAngle(v, rad(deg)); };
    return part;
  }

  /* Spinning propeller with spinner. Centre at the origin, shaft along x */
  function propeller(model, parent, R, blades, spinner) {
    var part = new Part(parent, { list: model.parts });
    var i, rows = [];
    span(0, 1, 9).forEach(function (u) {
      rows.push(circle([lerp(-0.12, spinner * 2.1, u), 0, 0], spinner * Math.sqrt(1 - Math.pow(u, 2.3)) + 0.004, 24, 'x'));
    });
    part.surface(rows, { wrap: true, caps: true });
    part.line(rows[0], 'edge', { close: true }).line(rows[3], 'faint', { close: true });
    for (i = 0; i < blades; i++) {
      var turn = i / blades * 2 * PI, le = [], te = [];
      span(0.12, 1, 14).forEach(function (u) {
        var r = u * R, c = R * 0.15 * Math.sin(PI * Math.pow(clamp(u * 1.02, 0, 1), 0.72)) + R * 0.03 * (1 - u), a = Math.atan2(0.62, u * 2.6);
        [[le, 0.62], [te, -0.38]].forEach(function (e) {
          var w = c * e[1] * (u > 0.98 ? 0.35 : 1), x = w * Math.sin(a), t = w * Math.cos(a);
          e[0].push([x, r * Math.cos(turn) - t * Math.sin(turn), r * Math.sin(turn) + t * Math.cos(turn)]);
        });
      });
      part.surface([le, te], { smooth: false });
      part.line(le.concat(te.slice().reverse()), 'edge', { close: true });
      part.line(le.map(function (p, k) { return mix3(p, te[k], 0.45); }), 'faint');
    }
    /* Faint swept arcs, so it reads as turning even in a still */
    [1, 0.72].forEach(function (k, q) {
      for (var b = 0; b < blades; b++) {
        var arc = span(0, PI * 0.62, 26).map(function (t) {
          var h = b / blades * 2 * PI - t;
          return [0, Math.cos(h) * R * k, Math.sin(h) * R * k];
        });
        part.line(arc, q ? 'faint' : 'detail', { fade: function (u) { return Math.pow(1 - u, 1.4) * 0.8; } });
      }
    });
    return part;
  }

  function wheel(part, c, r, w) {
    var rows = [[-w, r * 0.62], [-w * 0.9, r * 0.86], [-w * 0.45, r * 0.985], [0, r], [w * 0.45, r * 0.985], [w * 0.9, r * 0.86], [w, r * 0.62]].map(function (k) {
      return circle([c[0], c[1], c[2] + k[0]], k[1], 28, 'z');
    });
    part.surface(rows, { wrap: true, caps: true });
    [-w * 1.01, w * 1.01].forEach(function (z) {
      part.line(circle([c[0], c[1], c[2] + z], r * 0.6, 24, 'z'), 'edge', { close: true });
      part.line(circle([c[0], c[1], c[2] + z], r * 0.16, 12, 'z'), 'detail', { close: true });
    });
  }

  function newModel(camera) {
    return { root: new T.Object3D(), parts: [], camera: camera, detail: 0.2, update: function () {} };
  }

  /* ------------------------------------------------------------------ */
  /* 01  DBF: small propeller aircraft, banking                          */
  /* ------------------------------------------------------------------ */

  function buildDbf(options) {
    var wide = options && options.wide;
    var model = newModel(wide ? { fov: 15.5, eye: [25, 9.5, 27], target: [0, -0.75, 0] } : { fov: 26, eye: [16, 13.2, 33], target: [0.15, -2.7, 0] });
    model.detail = 0.17;
    var craft = new T.Object3D();
    model.root.add(craft);
    var body = new Part(craft, { list: model.parts });

    var fuse = hull(body, [
      [3.18, 0.00, 0.31, 0.31, 2.0],
      [2.95, 0.00, 0.41, 0.42, 2.1],
      [2.40, 0.01, 0.49, 0.53, 2.4],
      [1.40, 0.02, 0.53, 0.60, 2.7],
      [0.40, 0.03, 0.51, 0.60, 2.7],
      [-0.90, 0.09, 0.40, 0.49, 2.5],
      [-2.30, 0.17, 0.24, 0.32, 2.3],
      [-3.60, 0.24, 0.12, 0.20, 2.0],
      [-4.15, 0.28, 0.05, 0.13, 2.0]
    ], {
      frames: [1.75, 1.15, 0.55, -0.05, -0.65, -1.25, -1.85, -2.45, -3.05, -3.6],
      hard: [3.18, 2.34],
      stringers: [0, 45, 135, 180, 225, 315]
    });

    /* Canopy: a long teardrop sunk into the top of the fuselage */
    var canopyKeys = curve([
      [1.95, 0.46, 0.03, 0.03], [1.62, 0.52, 0.22, 0.26], [1.05, 0.55, 0.33, 0.44], [0.35, 0.54, 0.34, 0.45], [-0.45, 0.50, 0.25, 0.33], [-1.25, 0.46, 0.09, 0.13], [-1.6, 0.44, 0.02, 0.02]
    ]);
    function canopyRing(x) {
      var k = canopyKeys(x), row = [];
      for (var i = 0; i <= 22; i++) {
        var t = lerp(-0.25, PI + 0.25, i / 22);
        row.push([x, k[1] + k[3] * Math.sin(t), k[2] * Math.cos(t)]);
      }
      return row;
    }
    body.surface(steps(1.95, -1.6, 0.14).map(canopyRing), { smooth: true });
    [1.32, 0.30, -0.62].forEach(function (x) { body.line(canopyRing(x), 'detail'); });
    /* Where the canopy meets the fuselage */
    [1, -1].forEach(function (side) {
      var seam = [];
      steps(1.93, -1.55, 0.12).forEach(function (x) {
        var k = canopyKeys(x), h = fuse.at(x), best = null;
        for (var i = 0; i <= 40; i++) {
          var t = lerp(PI / 2, -0.4, i / 40), y = k[1] + k[3] * Math.sin(t), z = k[2] * Math.cos(t);
          if (Math.pow(Math.abs(z) / h[2], h[4]) + Math.pow(Math.abs(y - h[1]) / h[3], h[4]) <= 1) { best = [x, y + 0.01, z * side * 1.01]; break; }
        }
        if (best) seam.push(best);
      });
      body.line(seam, 'edge');
    });

    /* Wings */
    var ailerons = [];
    [1, -1].forEach(function (side) {
      var wing = foil(body, [
        [0.30, 1.30, -0.27, 0.30 * side, 1.78, 0.135, 0.025, 2],
        [2.60, 1.16, -0.07, 2.60 * side, 1.44, 0.13, 0.025, 1.4],
        [4.50, 1.00, 0.10, 4.50 * side, 1.14, 0.12, 0.025, 0.5],
        [4.78, 0.90, 0.125, 4.78 * side, 0.94, 0.11, 0.02, 0.3],
        [4.94, 0.72, 0.14, 4.94 * side, 0.60, 0.09, 0.01, 0]
      ], { ribs: 0.41, spars: [0.28, 0.62], cut: [2.55, 4.42, 0.75] });
      ailerons.push(hinge(model, body, wing, 2.55, 4.42, 0.75));
      /* flap seam */
      body.line(steps(0.72, 2.5, 0.2).map(function (s) { return wing.point(s, 0.75, true); }), 'detail');
    });

    /* Tail */
    var elevators = [];
    [1, -1].forEach(function (side) {
      var tail = foil(body, [
        [0.08, -3.02, 0.30, 0.08 * side, 1.04, 0.09, 0, 0],
        [1.55, -3.24, 0.30, 1.55 * side, 0.72, 0.09, 0, 0],
        [1.74, -3.34, 0.30, 1.74 * side, 0.50, 0.08, 0, 0]
      ], { ribs: 0.36, spars: [0.3], cut: [0.24, 1.52, 0.6] });
      elevators.push(hinge(model, body, tail, 0.24, 1.52, 0.6));
    });
    var fin = foil(body, [
      [0.00, -2.55, 0.32, 0, 1.50, 0.09, 0, 0],
      [0.45, -2.98, 0.77, 0, 1.12, 0.09, 0, 0],
      [1.45, -3.42, 1.77, 0, 0.72, 0.09, 0, 0],
      [1.62, -3.55, 1.94, 0, 0.52, 0.08, 0, 0]
    ], { upright: true, ribs: 0.36, spars: [0.3], cut: [0.12, 1.42, 0.62] });
    var rudder = hinge(model, body, fin, 0.12, 1.42, 0.62);

    /* Landing gear */
    [1, -1].forEach(function (side) {
      body.bar([1.05, -0.5, 0.3 * side], [0.98, -1.12, 0.98 * side], 0.05, 0.035);
      wheel(body, [0.98, -1.2, 1.12 * side], 0.3, 0.09);
    });
    body.bar([-3.55, 0.08, 0], [-3.82, -0.22, 0], 0.03);
    wheel(body, [-3.88, -0.27, 0], 0.13, 0.04);

    var prop = propeller(model, body, 1.08, 2, 0.24);
    prop.node.position.set(3.24, 0, 0);

    /* The climbing turn it has just flown, a spiral below the aircraft */
    var trail = new Part(model.root, { list: model.parts });
    var RT = 3.7, head = rad(18), hx = Math.cos(head), hz = Math.sin(head);
    trail.line(span(0, 1, 170).map(function (u) {
      var a = u * 2 * PI * 2.15, side = RT * (1 - Math.cos(a)), back = -RT * Math.sin(a);
      return [hx * back - hz * side - 0.3 * hx, -u * 10.6 - 0.1, hz * back + hx * side - 0.3 * hz];
    }).reverse(), 'flow', { flow: { gap: 7.5, speed: 0.3, phase: 0, base: 0.34 }, fade: function (u) { return smooth(0, 0.5, u) * (1 - smooth(0.955, 0.985, u)); } });

    /* The DBF lap on the ground: two straights, two turns, one full loop */
    var field = new Part(model.root, { list: model.parts });
    var L = 13, r = 5, lap = [], i;
    span(-L, L, 24).forEach(function (x) { lap.push([x, 0, r]); });
    span(0, PI, 26).forEach(function (t) { lap.push([L + Math.sin(t) * r, 0, Math.cos(t) * r]); });
    span(L, 0, 12).forEach(function (x) { lap.push([x, 0, -r]); });
    span(0, 2 * PI, 44).forEach(function (t) { lap.push([-Math.sin(t) * 3.4, 0, -r - 3.4 + Math.cos(t) * 3.4]); });
    span(0, -L, 12).forEach(function (x) { lap.push([x, 0, -r]); });
    span(0, PI, 26).forEach(function (t) { lap.push([-L - Math.sin(t) * r, 0, -Math.cos(t) * r]); });
    field.line(lap, 'flow', { close: true, flow: { gap: 26, speed: 0.12, phase: 0, base: 0.3 } });
    for (i = -7; i <= 7; i++) {
      field.line(span(-28, 28, 40).map(function (x) { return [x, 0, i * 4]; }), 'ground', { fade: function (u) { return Math.sin(u * PI) * 0.62; } });
      field.line(span(-28, 28, 40).map(function (z) { return [i * 4, 0, z]; }), 'ground', { fade: function (u) { return Math.sin(u * PI) * 0.62; } });
    }
    field.node.position.set(-6, -12.5, -8);
    field.node.rotation.y = rad(24);

    model.update = function (t, active) {
      var bank = (wide ? 26 : 50) + active * 13 + Math.sin(t * 0.55) * 4.5, pitch = 7 + Math.sin(t * 0.42 + 1) * 2 + active * 4;
      craft.rotation.set(rad(bank), rad(-18 + Math.sin(t * 0.3) * 2), rad(pitch), 'YZX');
      craft.position.y = Math.sin(t * 0.5) * 0.16;
      var a = -Math.cos(t * 0.55) * 5 - active * 11;
      ailerons[0].turn(a); ailerons[1].turn(a);
      elevators[0].turn(-5 - active * 7); elevators[1].turn(5 + active * 7);
      rudder.turn(-4 - active * 5);
      prop.node.rotation.x = -t * (5.4 + 0) - model.spin;
    };
    model.spin = 0.7;
    return model;
  }

  /* ------------------------------------------------------------------ */
  /* 02  SAE Aero: wide-wing cargo aircraft, on approach                 */
  /* ------------------------------------------------------------------ */

  function buildAero(options) {
    var wide = options && options.wide;
    var model = newModel(wide ? { fov: 18.5, eye: [36, -1.2, 13.5], target: [0, -0.55, 0] } : { fov: 34, eye: [-22.4, 12.8, 2.2], target: [6, -2.7, -0.55] });
    model.detail = 0.22;
    var craft = new T.Object3D();
    model.root.add(craft);
    var body = new Part(craft, { list: model.parts });

    hull(body, [
      [4.05, -0.05, 0.34, 0.36, 2.2],
      [3.75, -0.05, 0.52, 0.56, 3.0],
      [2.90, -0.02, 0.76, 0.84, 4.5],
      [0.80, 0.00, 0.80, 0.90, 5.5],
      [-1.20, 0.02, 0.78, 0.88, 5.5],
      [-2.60, 0.26, 0.56, 0.62, 4.5],
      [-4.20, 0.52, 0.30, 0.35, 3.5],
      [-6.30, 0.70, 0.12, 0.19, 2.5]
    ], {
      frames: [2.3, 1.55, 0.8, 0.05, -0.7, -1.95, -2.7, -3.45, -4.2, -4.95, -5.7],
      hard: [4.05, 2.95, -1.3],
      stringers: [45, 135, 225, 315, 0, 180]
    });

    /* Cargo: steel plates stacked in the bay, seen through the skin */
    [1.7, 0.95, 0.2, -0.55].forEach(function (x) {
      [-0.42, -0.16, 0.10].forEach(function (y) { body.box([x, y, 0], [0.3, 0.1, 0.5], 'ghost'); });
    });
    /* Bay door on both sides */
    [1, -1].forEach(function (s) {
      body.line([[2.15, 0.55, 0.81 * s], [-1.0, 0.55, 0.81 * s], [-1.0, -0.6, 0.81 * s], [2.15, -0.6, 0.81 * s]], 'detail', { close: true });
    });

    var ailerons = [], flaps = [];
    [1, -1].forEach(function (side) {
      var wing = foil(body, [
        [0.00, 1.75, 1.02, 0.00, 2.25, 0.15, 0.05, 3],
        [5.20, 1.75, 1.02, 5.20 * side, 2.25, 0.15, 0.05, 3],
        [8.60, 1.45, 1.42, 8.60 * side, 1.62, 0.14, 0.05, 1.5]
      ], { ribs: 0.52, spars: [0.13, 0.3, 0.62], cut: [5.2, 8.05, 0.76] });
      ailerons.push(hinge(model, body, wing, 5.2, 8.05, 0.76));
      /* Slotted flap hung below the trailing edge */
      var flap = new Part(body, { list: model.parts });
      flap.painted = true;
      var z0 = 1.0 * side, z1 = 5.0 * side, f = [[0, 0.05], [-0.18, 0.075], [-0.62, 0.0], [-0.18, -0.05]];
      f.forEach(function (p, i) {
        var q = f[(i + 1) % 4];
        flap.polygon([[p[0], p[1], z0], [q[0], q[1], z0], [q[0], q[1], z1], [p[0], p[1], z1]]);
      });
      flap.line([[0, 0.05, z0], [0, 0.05, z1], [-0.62, 0, z1], [-0.62, 0, z0]], 'edge', { close: true });
      steps(z0, z1, 0.52).forEach(function (z) { flap.line([[0, 0.05, z], [-0.18, 0.075, z], [-0.62, 0, z]], 'faint'); });
      flap.node.position.set(-0.52, 0.93, 0);
      flaps.push(flap);
      /* End plate */
      var tip = new Part(body, { list: model.parts });
      tip.painted = true;
      var plate = [[1.62, 1.18], [1.05, 1.98], [-0.05, 2.12], [-0.42, 1.45], [-0.3, 1.02], [1.2, 1.0]].map(function (p) { return [p[0], p[1], 8.62 * side]; });
      tip.polygon(plate).line(plate, 'edge', { close: true });
      /* Struts */
      body.bar([0.95, -0.72, 0.76 * side], [0.95, 0.98, 3.7 * side], 0.055);
      body.bar([-0.05, -0.72, 0.76 * side], [0.05, 0.98, 3.7 * side], 0.045);
      body.line([[0.95, 0.13, 2.23 * side], [0.0, 0.13, 2.23 * side]], 'detail');
    });

    var elevators = [];
    [1, -1].forEach(function (side) {
      var tail = foil(body, [
        [0.06, -4.75, 0.86, 0.06 * side, 1.52, 0.1, 0, -1],
        [3.10, -4.95, 0.86, 3.10 * side, 1.18, 0.1, 0, -1]
      ], { ribs: 0.5, spars: [0.3], cut: [0.3, 3.0, 0.6] });
      elevators.push(hinge(model, body, tail, 0.3, 3.0, 0.6));
    });
    var fin = foil(body, [
      [0.0, -4.10, 0.85, 0, 2.15, 0.09, 0, 0],
      [2.25, -5.05, 3.10, 0, 1.12, 0.09, 0, 0]
    ], { upright: true, ribs: 0.45, spars: [0.3], cut: [0.25, 2.12, 0.62] });
    var rudder = hinge(model, body, fin, 0.25, 2.12, 0.62);

    /* Tricycle gear */
    [1, -1].forEach(function (side) {
      body.bar([-0.35, -0.8, 0.6 * side], [-0.5, -1.75, 1.5 * side], 0.08, 0.06);
      wheel(body, [-0.5, -1.85, 1.68 * side], 0.44, 0.14);
    });
    body.bar([2.95, -0.75, 0], [3.1, -1.8, 0], 0.07);
    wheel(body, [3.1, -1.88, 0], 0.38, 0.12);

    var prop = propeller(model, body, 1.55, 2, 0.28);
    prop.node.position.set(4.16, -0.05, 0);

    /* From the front: only the land behind it, up to the horizon */
    if (wide) {
      var land = new Part(model.root, { list: model.parts });
      for (var q = -14; q <= 14; q++) (function (zz) {
        land.line(span(0, 1, 60).map(function (u) { return [-260 + u * 268, -7.5, zz * (1.0 + (1 - u) * 1.4)]; }), 'ground', { fade: function (u) { return smooth(0, 0.35, u) * 0.75; } });
      })(q * 6.5);
      for (q = 0; q < 12; q++) (function (xx, dim) {
        land.line(span(-90, 90, 50).map(function (zz) { return [xx, -7.5, zz]; }), 'ground', { fade: function () { return dim; } });
      })(6 - Math.pow(q, 1.75) * 3.2, 0.8 * (1 - q / 14));
      land.line(span(-460, 460, 90).map(function (zz) { return [-262, -7.2, zz]; }), 'detail', { fade: function (u) { return smooth(0, 0.3, u) * (1 - smooth(0.7, 1, u)); } });
    }

    /* Runway */
    var ground = new Part(wide ? null : model.root, wide ? {} : { list: model.parts }), g = -9.2, x0 = 24, W = 4.6;
    function far(u) { return 1 - smooth(0.55, 1, u) * 0.75; }
    [-1, 1].forEach(function (s) {
      ground.line(span(0, 1, 60).map(function (u) { return [x0 + u * u * 170, g, W * s]; }), 'detail', { fade: far });
    });
    ground.line([[x0, g, -W], [x0, g, W]], 'edge');
    for (var k = 0; k < 8; k++) {
      var z = -W + 0.62 + k * 1.12 + (k > 3 ? 0.1 : 0);
      ground.line([[x0 + 1, g, z], [x0 + 6, g, z], [x0 + 6, g, z + 0.5], [x0 + 1, g, z + 0.5]], 'detail', { close: true });
    }
    for (k = 0; k < 11; k++) ground.line([[x0 + 10 + k * 9, g, 0], [x0 + 15 + k * 9, g, 0]], 'detail');
    [[27, 1.1], [27, 2.1], [41, 1.1], [41, 2.1]].forEach(function (m) {
      [-1, 1].forEach(function (s) { ground.line([[x0 + m[0], g, m[1] * s], [x0 + m[0] + 6, g, m[1] * s]], 'detail'); });
    });
    /* Ground grid */
    for (k = -9; k <= 9; k++) {
      if (Math.abs(k) < 1) continue;
      (function (zz) {
        ground.line(span(0, 1, 70).map(function (u) { return [-14 + u * u * 200, g, zz]; }), 'ground', { fade: function (u) { return smooth(0, 0.12, u) * (1 - smooth(0.3, 0.86, u)) * 0.9; } });
      })(k * 9);
    }
    for (k = 0; k < 13; k++) {
      (function (xx, dim) {
        ground.line(span(-81, 81, 50).map(function (zz) { return [xx, g, zz]; }), 'ground', { fade: function (u) { return Math.pow(Math.sin(u * PI), 1.5) * dim; } });
      })(-6 + k * 9, 0.85 * (1 - k / 13));
    }
    ground.line(span(-150, 150, 60).map(function (zz) { return [210, g + 0.4, zz]; }), 'ground', { fade: function (u) { return Math.sin(u * PI); } });

    /* Approach lights running to the threshold */
    var lights = new Part(wide ? null : model.root, wide ? {} : { list: model.parts });
    for (k = 0; k < 9; k++) {
      var xb = x0 - 3.4 - k * 3.4, half = k === 3 ? 3.4 : 1.15;
      lights.line(span(-half, half, 4).map(function (zz) { return [xb, g + 0.02, zz]; }), 'flow', { flow: { gap: 1e6, speed: 0.55, phase: 1 - k / 9, base: 0.35 } });
    }

    model.update = function (t, active) {
      craft.rotation.set(rad(Math.sin(t * 0.5) * 2.2), rad(Math.sin(t * 0.33) * 1.4), rad(2.4 + Math.sin(t * 0.4 + 0.6) * 0.8 + active * 1.6), 'YZX');
      craft.position.set(active * 0.9, Math.sin(t * 0.45) * 0.22 - active * 0.55, Math.sin(t * 0.31) * 0.15);
      var a = Math.cos(t * 0.5) * 6;
      ailerons[0].turn(a); ailerons[1].turn(a);
      flaps.forEach(function (f) { f.node.rotation.z = rad(12 + active * 24); });
      elevators[0].turn(-3 - active * 5); elevators[1].turn(3 + active * 5);
      rudder.turn(Math.cos(t * 0.33) * 4);
      prop.node.rotation.x = -t * 4.6 - 0.5;
      lights.gain.value = 0.65 + active * 0.35;
    };
    return model;
  }

  /* ------------------------------------------------------------------ */
  /* 03  Rocketry: slim rocket on its pad                                */
  /* ------------------------------------------------------------------ */

  function buildRocket(options) {
    options = options || {};
    var wide = options.wide;
    var model = newModel(wide ? { fov: 19, eye: [7, 2.5, 40], target: [0.2, 0, 0] } : { fov: 27, eye: [13.2, 4.0, 40.5], target: [0.42, 5.75, 0] });
    model.detail = 0.2;
    var R = 0.40, craft = new T.Object3D();
    model.root.add(craft);
    var body = new Part(craft, { list: model.parts });

    /* Nose is a tangent ogive */
    var top = 13.4, shoulder = 10.7, i;
    function radiusAt(y) {
      if (y <= shoulder) return R;
      var L = top - shoulder, q = (R * R + L * L) / (2 * R), x = y - shoulder;
      return Math.max(0.004, Math.sqrt(q * q - x * x) + R - q);
    }
    function ringAt(y, r) { return circle([0, y, 0], r === undefined ? radiusAt(y) : r, 36, 'y'); }
    body.surface(steps(1.15, shoulder, 0.4).map(function (y) { return ringAt(y); }), { wrap: true, caps: true });
    body.painted = true;         // nose cone
    body.surface(steps(shoulder, top, 0.13).map(function (y) { return ringAt(y); }), { wrap: true });
    body.painted = false;
    [1.15, 3.45, 6.2, 8.55, shoulder].forEach(function (y) { body.line(ringAt(y, R * 1.004), 'edge', { close: true }); });
    [3.62, 6.05, 8.4, 12.35].forEach(function (y) { body.line(ringAt(y, radiusAt(y) * 1.004), 'detail', { close: true }); });
    [4.4, 5.3, 7.1, 9.3, 11.4].forEach(function (y) { body.line(ringAt(y, radiusAt(y) * 1.004), 'faint', { close: true }); });
    for (i = 0; i < 8; i++) {
      (function (a) {
        body.line(steps(3.62, 6.05, 0.4).map(function (y) { return [Math.cos(a) * R * 1.004, y, Math.sin(a) * R * 1.004]; }), 'faint');
        body.line(steps(shoulder, top - 0.05, 0.16).map(function (y) { var r = radiusAt(y) * 1.004; return [Math.cos(a) * r, y, Math.sin(a) * r]; }), 'faint');
      })(i / 8 * 2 * PI + 0.2);
    }
    /* Payload hatch and vent holes */
    function onSkin(a, y) { return [Math.cos(a) * R * 1.01, y, Math.sin(a) * R * 1.01]; }
    var h0 = rad(36), h1 = rad(76);
    body.line(steps(h0, h1, 0.12).map(function (a) { return onSkin(a, 9.95); }).concat(steps(h1, h0, 0.12).map(function (a) { return onSkin(a, 8.95); })), 'detail', { close: true });
    [rad(60), rad(105), rad(150)].forEach(function (a) {
      body.line(span(0, 2 * PI, 10).map(function (t) { return onSkin(a + Math.cos(t) * 0.12, 7.75 + Math.sin(t) * 0.05); }), 'detail');
    });

    /* Four swept fins with bevelled edges */
    body.painted = true;
    for (i = 0; i < 4; i++) {
      (function (a) {
        var c = Math.cos(a), s = Math.sin(a), w = 0.035;
        function P(r, y, side) { return [c * r - s * w * side, y, s * r + c * w * side]; }
        var shape = [[R * 0.98, 3.2], [R + 1.02, 1.95], [R + 1.02, 1.02], [R * 0.98, 1.32]];
        [1, -1].forEach(function (side) {
          var pts = shape.map(function (q) { return P(q[0], q[1], side); });
          body.polygon(pts).line(pts, 'edge', { close: true });
          body.line([P(R, 2.95, side), P(R + 0.9, 1.86, side), P(R + 0.9, 1.12, side), P(R, 1.42, side)], 'faint');
        });
        [1, 2, 3].forEach(function (q) {
          var A = shape[q], B = shape[(q + 1) % 4];
          if (q < 3) body.polygon([P(A[0], A[1], 1), P(B[0], B[1], 1), P(B[0], B[1], -1), P(A[0], A[1], -1)]);
        });
      })(i / 4 * 2 * PI + rad(20));
    }

    body.painted = false;

    /* Nozzle */
    var bell = [[1.15, 0.2], [1.02, 0.15], [0.9, 0.19], [0.76, 0.27], [0.62, 0.32]].map(function (k) { return circle([0, k[0], 0], k[1], 28, 'y'); });
    body.surface(bell, { wrap: true });
    body.line(bell[4], 'edge', { close: true }).line(bell[2], 'faint', { close: true });

    /* Plume, hung below the nozzle and stretched with altitude */
    var plume = new Part(craft, { list: model.parts }), rnd = seeded(41);
    for (i = 0; i < 26; i++) {
      (function (a, k, ph) {
        plume.line(span(0, 1, 26).map(function (u) {
          var pinch = 0.26 + 0.10 * Math.cos(u * 6 * PI) * Math.exp(-u * 2.2) + u * 0.55 * k;
          return [Math.cos(a) * pinch * k, -u, Math.sin(a) * pinch * k];
        }), 'flow', { flow: { gap: 0.55, speed: 1.9, phase: ph, base: 0.22 }, fade: function (u) { return (1 - smooth(0.35, 1, u)) * 0.95; } });
      })(rnd() * 2 * PI, 0.35 + rnd() * 0.65, rnd());
    }
    plume.node.position.y = 0.62;

    /* Launch rail: a lattice mast beside the rocket */
    var pad = new Part(model.root, { list: model.parts });
    var mx = 1.22, m = 0.27, H = 11.4;
    var legs = [[mx - m, -m], [mx + m, -m], [mx + m, m], [mx - m, m]];
    legs.forEach(function (q) { pad.line(steps(0.34, H, 0.3).map(function (y) { return [q[0], y, q[1]]; }), 'edge'); });
    var bays = 15;
    for (i = 0; i <= bays; i++) {
      var y0 = lerp(0.34, H, i / bays), y1 = lerp(0.34, H, (i + 1) / bays);
      pad.line(legs.map(function (q) { return [q[0], y0, q[1]]; }), 'detail', { close: true });
      if (i < bays) for (var f = 0; f < 4; f++) {
        var A = legs[f], B = legs[(f + 1) % 4], up = (i + f) % 2;
        pad.line(steps(0, 1, 0.25).map(function (u) { return [lerp(A[0], B[0], u), lerp(up ? y0 : y1, up ? y1 : y0, u), lerp(A[1], B[1], u)]; }), 'faint');
      }
    }
    /* Rail and guides holding the rocket */
    pad.box([mx - m - 0.1, 5.75, 0], [0.05, 5.4, 0.05], 'detail');
    [2.6, 6.2, 9.4].forEach(function (y) {
      pad.line(circle([0, y, 0], R * 1.32, 30, 'y'), 'detail', { close: true });
      pad.line([[mx - m, y, -0.1], [R * 1.28, y, -0.1]], 'edge').line([[mx - m, y, 0.1], [R * 1.28, y, 0.1]], 'edge');
    });

    /* Pad: deck, legs, blast plate */
    pad.box([0.45, 0.22, 0], [1.75, 0.12, 1.15], 'edge');
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (q) {
      var c = [0.45 + q[0] * 1.55, 0.12, q[1] * 1.0], foot = [0.45 + q[0] * 3.3, -0.55, q[1] * 2.3];
      pad.bar(c, foot, 0.07);
      pad.box([foot[0], -0.6, foot[2]], [0.3, 0.05, 0.3], 'detail');
    });
    pad.line([[-0.55, 0.36, -0.55], [0.55, 0.36, -0.55], [0.55, 0.36, 0.55], [-0.55, 0.36, 0.55]], 'detail', { close: true });
    [[2.0, 1.6], [5.6, 0.9], [9.6, 0.55], [14.5, 0.3]].forEach(function (k) {
      pad.line(circle([0.3, -0.65, 0], k[0] * 1.35, 90, 'y'), 'ground', { close: true, fade: function () { return k[1]; } });
    });
    for (i = 0; i < 24; i++) {
      var a = i / 24 * 2 * PI, q0 = 7.6, q1 = i % 6 ? 8.4 : 13;
      pad.line(steps(q0, q1, 0.8).map(function (r) { return [0.3 + Math.cos(a) * r, -0.65, Math.sin(a) * r]; }), 'ground', { fade: function () { return 0.9; } });
    }

    /* Exhaust: round puffs that swell, roll outward and hide what is behind them */
    var rand = seeded(1234), puffs = [];
    function ball(n, m) {
      return span(-86, 86, n).map(function (la) {
        var row = [];
        for (var i = 0; i < m; i++) {
          var lo = i / m * 2 * PI, k = 1 + 0.075 * Math.sin(lo * 3 + la * 0.05) * Math.cos(rad(la)) + 0.05 * Math.sin(la * 0.09 + lo * 2);
          row.push([k * Math.cos(rad(la)) * Math.cos(lo), k * Math.sin(rad(la)), k * Math.cos(rad(la)) * Math.sin(lo)]);
        }
        return row;
      });
    }
    var sphere = ball(18, 28);
    for (i = 0; i < 54; i++) {
      var puff = new Part(model.root, { list: model.parts });
      puff.surface(sphere, { wrap: true, pen: 'smoke', most: 260 });
      puffs.push({ part: puff, angle: (i * 2.39996) % (2 * PI), reach: 1.5 + Math.pow(rand(), 0.8) * 4.4, size: 0.42 + rand() * 0.72, rise: rand() * 0.9, phase: (i * 0.618034) % 1, pace: 0.05 + rand() * 0.03 });
    }

    model.lift = 0;       // set from outside for the lift-off version

    /* In flight, climbing across a wide frame: no pad, long plume */
    if (wide) {
      model.parts = [body, plume];
      model.root.children.slice().forEach(function (c) { if (c !== craft) model.root.remove(c); });
      model.update = function (t, active) {
        craft.rotation.set(0, 0, rad(-61 + Math.sin(t * 0.4) * 0.7), 'ZYX');
        craft.position.set(-3.6, -1.7 + Math.sin(t * 0.5) * 0.08, 0);
        plume.node.scale.set(1.15, 7.5 + active * 2 + Math.sin(t * 7) * 0.1, 1.15);
      };
      return model;
    }

    model.update = function (t, active) {
      var up = model.lift, burn = clamp(active + (up > 0 ? 1 : 0), 0, 1), shake = burn * 0.012;
      craft.position.set(Math.sin(t * 61) * shake, up, Math.cos(t * 53) * shake);
      puffs.forEach(function (p) {
        var u = (t * p.pace * (1 + burn * 0.7) + p.phase) % 1, grow = Math.pow(Math.sin(u * PI), 0.7), power = lerp(0.56, 1.3, burn);
        var size = p.size * grow * power * (0.75 + 0.5 * u) + 0.001, out = lerp(0.6, p.reach, Math.pow(u, 0.75)) * lerp(0.46, 1.08, burn);
        p.part.node.scale.set(size, size * 0.92, size);
        p.part.node.rotation.y = p.angle * 3;
        p.part.node.position.set(0.15 + Math.cos(p.angle) * out, -0.62 + size * 0.72 + p.rise * u * power, Math.sin(p.angle) * out * 0.9);
        p.part.gain.value = Math.min(1, grow * 1.6) * lerp(0.9, 1.25, burn);
      });
      plume.gain.value = lerp(0.35, 1, burn);
      plume.node.scale.set(1, 0.42 + Math.min(up * 1.0, 8.5), 1);
    };
    return model;
  }

  /* Coastline of the Americas as [lon, lat, lon, lat...]. Natural Earth, public domain */
  var COAST = [[-72.6,19.9,-70,19.6,-68.3,18.6,-68.7,18.2,-71,18.3,-71.4,17.6,-72.4,18.2,-74.5,18.3,-74.4,18.7,-72.3,18.7,-72.8,19.5,-73.4,19.6,-72.6,19.9],[-79.7,22.8,-78.3,22.5,-75.7,20.7,-74.2,20.3,-77.8,19.9,-77.1,20.4,-79.3,21.6,-81.8,22.2,-82.2,22.4,-81.8,22.6,-85,21.9,-82.3,23.2,-79.7,22.8],[-123.5,48.5,-125.7,48.8,-128.1,50,-128.4,50.8,-125.8,50.3,-123.5,48.5],[-56.1,50.7,-56.8,49.8,-56.1,50.1,-55.5,49.9,-55.8,49.6,-53.5,49.2,-53.8,48.5,-53.1,48.7,-52.6,47.5,-53.1,46.7,-54.2,46.8,-54.2,47.8,-55.4,46.9,-56,46.9,-55.3,47.4,-56.3,47.6,-59.3,47.6,-58.8,48.3,-59.2,48.5,-57.4,50.7,-55.9,51.6,-55.4,51.6,-56.1,50.7],[-85.2,65.7,-85,65.2,-80.1,63.7,-82.5,63.7,-83.1,64.1,-85.5,63.1,-85.9,63.6,-87.2,63.5,-86.4,64,-85.9,65.7,-85.2,65.7],[-90.5,69.5,-90.5,68.5,-89.2,69.3,-88,68.6,-88.3,67.9,-87.3,67.2,-85.6,68.8,-85.5,69.9,-82.6,69.7,-81.3,69.2,-81.2,68.7,-82,68.1,-81.3,67.6,-81.4,67.1,-83.3,66.4,-85.8,66.6,-87.3,64.8,-88.5,64.1,-89.9,64,-90.7,63.6,-90.8,63,-91.9,62.8,-93.2,62,-94.2,60.9,-94.7,58.9,-93.2,58.8,-92.3,57.1,-90.9,57.3,-85,55.3,-82.3,55.1,-82.1,53.3,-81.4,52.2,-79.9,51.2,-79.1,51.5,-78.6,52.6,-79.1,54.1,-79.8,54.7,-78.2,55.1,-76.5,56.5,-77.3,58.1,-78.5,58.8,-77.3,59.9,-78.1,62.3,-73.8,62.4,-71.4,61.1,-69.6,61.1,-69.3,59,-67.7,58.2,-66.2,58.8,-64.6,60.3,-61.4,57,-61.8,56.3,-57.3,54.6,-56.9,53.8,-55.8,53.3,-55.7,52.1,-60,50.2,-66.4,50.2,-71.1,46.8,-68.7,48.3,-65.1,49.2,-64.2,48.7,-65.1,48.1,-64.5,46.2,-63.2,45.7,-61.5,45.9,-60.5,47,-60.5,46.3,-59.8,45.9,-65.4,43.5,-66.1,43.6,-66.2,44.5,-64.4,45.3,-67.1,45.1,-67,44.8,-70.1,43.7,-70.7,43,-70.8,42.3,-70,41.6,-73.7,40.9,-71.9,40.9,-74,40.8,-74.9,38.9,-75.5,39.5,-75.1,38.4,-75.9,37.2,-75.7,37.9,-76.4,39.1,-76.3,38.1,-77,38.2,-76.3,37.9,-75.7,35.6,-79.1,33.5,-81.3,31.4,-81.3,30,-80.1,26.9,-80.4,25.2,-81.2,25.2,-81.7,25.9,-82.9,27.9,-82.9,29.1,-84.1,30.1,-85.1,29.6,-86.4,30.4,-89.2,30.3,-89.6,30.2,-89.2,29.3,-90.2,29.1,-91.6,29.7,-93.8,29.7,-96.6,28.3,-97.4,27.4,-97.1,25.9,-97.9,22.4,-96.3,19.3,-94.4,18.1,-92,18.7,-90.8,19.3,-90.3,21,-87.1,21.5,-86.8,20.8,-87.8,18.3,-88.3,18.5,-88.4,16.5,-88.9,15.9,-85,16,-83.4,15.3,-83.2,14.3,-83.8,11.1,-82.2,9,-81.4,8.8,-79.6,9.6,-76.8,8.6,-75.7,9.4,-75.5,10.6,-74.9,11.1,-73.4,11.2,-71.8,12.4,-71.1,12.1,-71.9,11.4,-71.7,9.1,-71,9.9,-71.4,11,-70.2,11.4,-69.9,12.2,-68.2,10.6,-66.2,10.6,-64.9,10.1,-64.3,10.6,-61.9,10.7,-62.7,10.4,-62.4,9.9,-60.8,9.4,-60.7,8.6,-59.1,8,-58.5,6.8,-57.1,6,-54,5.8,-51.3,4.2,-50.5,1.9,-50,1.7,-49.9,1,-50.7,0.2,-50.4,-0.1,-48.6,-0.2,-48.6,-1.2,-47.8,-0.6,-44.9,-1.6,-44.4,-2.1,-44.6,-2.7,-43.4,-2.4,-40,-2.9,-37.2,-4.8,-35.6,-5.1,-34.7,-7.3],[-79.4,-7.9,-79.8,-7.2,-81.3,-6.1,-80.9,-5.7,-81.4,-4.7,-79.8,-2.7,-80,-2.2,-80.4,-2.7,-81,-2.2,-80.9,-1.1,-80.1,0.8,-78.9,1.4,-78.4,2.6,-77.1,3.8,-77.5,4.1,-77.5,6.7,-78.2,7.5,-78.2,8.3,-79.6,8.9,-80.5,8.1,-80,7.5,-80.9,7.2,-81.1,7.8,-83.5,8.4,-83.6,9.1,-85,10.1,-85.1,9.6,-85.7,9.9,-85.7,11.1,-87.7,12.9,-87.5,13.3,-91.2,13.9,-94.7,16.2,-96.6,15.7,-103.5,18.3,-105.5,19.9,-105.7,20.4,-105.3,21.4,-106,22.8,-109.3,25.6,-109.3,26.4,-112.2,29,-113.1,31.2,-113.9,31.6,-114.8,31.8,-114.7,30.2,-111.6,26.7,-110.7,24.3,-109.4,23.4,-110,22.8,-112.2,24.7,-112.3,26,-115.1,27.7,-114.6,27.7,-114.2,28.6,-115.5,29.6,-117.3,33,-118.5,34,-120.6,34.6,-124.4,40.3,-124.5,42.8,-123.9,45.5,-124.7,48.2,-123.1,48,-122.6,47.1,-122.8,49,-127.4,50.8,-128,51.7,-127.8,52.3,-129.1,52.8,-129.3,53.6,-132,55.5,-132.2,56.4,-133.5,57.2,-134.1,58.1,-136.6,58.2,-139.9,59.5],[-124.3,69.4,-121.5,69.8,-115.2,68.9,-113.9,68.4,-115.3,67.9,-109.9,68,-108.9,67.4,-107.8,67.9,-108.8,68.3,-108.2,68.7,-106.1,68.8,-104.3,68,-101.5,67.6,-98.4,67.8,-98.6,68.4,-97.7,68.6,-96.1,68.2,-96.1,67.3,-95.5,68.1,-94.7,68.1,-94.2,69.1,-95.3,69.7],[-101.1,69.6,-102.7,69.5,-102.1,69.1,-102.4,68.8,-106,69.2,-113.3,68.5,-113.9,69,-116.1,69.2,-117.3,70],[-67,69.2,-68.8,68.7,-64.9,67.8,-63.4,66.9,-61.9,66.9,-62.2,66.2,-63.9,65,-66.7,66.4,-68,66.3,-68.1,65.7,-65.3,64.4,-64.7,63.4,-65,62.7,-68.8,63.7,-66.2,61.9,-71,62.9,-72.2,63.4,-71.9,63.7,-74.8,64.7,-77.7,64.2,-78.6,64.6,-77.9,65.3,-74,65.5,-74.3,65.8,-73.9,66.3,-72.7,67.3,-73.3,68.1,-76.9,68.9,-76.2,69.1,-78.2,69.8],[-34.2,66.7,-39.8,65.5,-40.7,64.8,-41.2,63.5,-42.8,62.7,-42.4,61.9,-43.4,60.1,-44.8,60,-46.3,60.9,-48.3,60.9,-49.2,61.4,-51.6,63.6,-52.3,65.2,-53.7,66.1,-53.3,66.8,-54,67.2,-53,68.4,-51.5,68.7,-50.9,69.9,-53.5,69.3,-54.7,69.6]];

  /* ------------------------------------------------------------------ */
  /* 04  CubeSat: three-unit satellite above the horizon                 */
  /* ------------------------------------------------------------------ */

  function buildCubesat(options) {
    var wide = options && options.wide;
    var model = newModel(wide ? { fov: 20.5, eye: [0, 5, 43.5], target: [0, -2.1, 0] } : { fov: 30, eye: [0, 4.2, 43.5], target: [0, -3.9, 0] });
    model.detail = 0.24;
    var craft = new T.Object3D(), spin = new T.Object3D();
    model.root.add(craft);
    craft.add(spin);
    var body = new Part(spin, { list: model.parts });
    var U = 1.12, h = U, tall = U * 3;      // half width, half height

    /* Solar cell with clipped corners */
    function cell(part, map, x, y, w, ht) {
      var c = Math.min(w, ht) * 0.16;
      part.line([[x + c, y], [x + w - c, y], [x + w, y + c], [x + w, y + ht - c], [x + w - c, y + ht], [x + c, y + ht], [x, y + ht - c], [x, y + c]].map(map), 'detail', { close: true });
      part.line([[x, y + ht / 2], [x + w, y + ht / 2]].map(map), 'faint');
    }
    function panelFace(part, map) {
      for (var r = 0; r < 6; r++) for (var c = 0; c < 2; c++) {
        cell(part, map, -h * 0.84 + c * h * 0.86, -tall * 0.955 + r * tall * 0.32, h * 0.8, tall * 0.29);
      }
    }

    /* Body: rails at the corners, unit seams, cells on two faces */
    body.polygon([[-h, -tall, h], [h, -tall, h], [h, tall, h], [-h, tall, h]]).polygon([[-h, -tall, -h], [h, -tall, -h], [h, tall, -h], [-h, tall, -h]]);
    body.polygon([[h, -tall, -h], [h, -tall, h], [h, tall, h], [h, tall, -h]]).polygon([[-h, -tall, -h], [-h, -tall, h], [-h, tall, h], [-h, tall, -h]]);
    body.polygon([[-h, tall, -h], [h, tall, -h], [h, tall, h], [-h, tall, h]]).polygon([[-h, -tall, -h], [h, -tall, -h], [h, -tall, h], [-h, -tall, h]]);
    [1, -1].forEach(function (a) {
      [1, -1].forEach(function (b) {
        body.line(steps(-tall * 1.03, tall * 1.03, 0.4).map(function (y) { return [h * a, y, h * b]; }), 'outline');
        body.line(steps(-tall, tall, 0.4).map(function (y) { return [h * a * 0.88, y, h * b * 1.003]; }), 'detail');
        body.line(steps(-tall, tall, 0.4).map(function (y) { return [h * a * 1.003, y, h * b * 0.88]; }), 'detail');
      });
      body.line([[-h, tall * a, -h], [h, tall * a, -h], [h, tall * a, h], [-h, tall * a, h]], 'outline', { close: true });
      body.line([[-h, tall * a / 3, -h], [h, tall * a / 3, -h], [h, tall * a / 3, h], [-h, tall * a / 3, h]], 'edge', { close: true });
    });
    /* Front and back: cells. Left and right: bus panels with bolts and a patch antenna */
    panelFace(body, function (p) { return [p[0], p[1], h * 1.006]; });
    panelFace(body, function (p) { return [p[0], p[1], -h * 1.006]; });
    [1, -1].forEach(function (s) {
      [-2, 0, 2].forEach(function (k, n) {
        var y = k * U, x = h * 1.006 * s;
        body.line([[x, y - 0.78, -0.78], [x, y + 0.78, -0.78], [x, y + 0.78, 0.78], [x, y - 0.78, 0.78]], 'detail', { close: true });
        [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (q) { body.line(circle([x, y + q[0] * 0.68, q[1] * 0.68], 0.05, 8, 'x'), 'detail', { close: true }); });
        if (n === 1) body.line(circle([x, y, 0], 0.42, 24, 'x'), 'edge', { close: true }).line(circle([x, y, 0], 0.28, 20, 'x'), 'faint', { close: true });
        if (n === 2) body.line([[x, y - 0.4, -0.4], [x, y + 0.4, -0.4], [x, y + 0.4, 0.4], [x, y - 0.4, 0.4]], 'edge', { close: true });
      });
    });
    /* Camera at the lower end */
    [[0.62, 'edge'], [0.46, 'detail'], [0.2, 'detail']].forEach(function (k) { body.line(circle([0, -tall * 1.006, 0], k[0], 30, 'y'), k[1], { close: true }); });
    var barrel = [circle([0, -tall, 0], 0.62, 30, 'y'), circle([0, -tall - 0.42, 0], 0.62, 30, 'y')];
    body.surface(barrel, { wrap: true });
    body.line(barrel[1], 'edge', { close: true }).line(circle([0, -tall - 0.42, 0], 0.44, 26, 'y'), 'detail', { close: true });

    /* Tape antennas */
    [[1, 1], [-1, -1], [1, -1], [-1, 1]].forEach(function (q) {
      body.line(span(0, 1, 16).map(function (u) { return [q[0] * (h * 0.5 + u * 2.2), tall + 0.05 + u * 0.7 + Math.sin(u * PI) * 0.22, q[1] * (h * 0.5 + u * 2.2)]; }), 'edge');
    });

    /* Four hinged solar wings, two on each side */
    var wings = [], ARM = 0.62;
    [1, -1].forEach(function (s) {
      var inner = new Part(spin, { list: model.parts });
      inner.node.position.set(h * s, 0, -h * 0.55);
      var outer = new Part(inner, { list: model.parts });
      outer.node.position.set((ARM + 2 * h * 1.03) * s, 0, 0);
      [inner, outer].forEach(function (part, n) {
        var off = n ? 0 : ARM, x0 = (0.05 + off) * s, x1 = (off + h * 2) * s, t = 0.05;
        var map = function (z) { return function (p) { return [p[0] + (h + off) * s, p[1], z]; }; };
        if (!n) [-0.55, 0.55].forEach(function (y) { part.line([[0, y * tall, 0], [ARM * s, y * tall * 0.86, 0]], 'edge').line([[0, y * tall * 0.72, 0], [ARM * s, y * tall * 0.86, 0]], 'detail'); });
        [t, -t].forEach(function (z) {
          var f = [[x0, -tall, z], [x1, -tall, z], [x1, tall, z], [x0, tall, z]];
          part.painted = true;
          part.polygon(f);
          part.painted = false;
          part.line(steps(0, 1, 0.12).map(function (u) { return mix3(f[0], f[1], u); }), 'edge');
          part.line(steps(0, 1, 0.06).map(function (u) { return mix3(f[1], f[2], u); }), 'edge');
          part.line(steps(0, 1, 0.12).map(function (u) { return mix3(f[2], f[3], u); }), 'edge');
          part.line(steps(0, 1, 0.06).map(function (u) { return mix3(f[3], f[0], u); }), 'edge');
        });
        panelFace(part, map(t * 1.05));
        if (n) [-0.72, 0, 0.72].forEach(function (y) { part.box([0, y * tall, 0], [0.06, 0.16, 0.07], 'detail'); });
      });
      wings.push([inner, outer, s]);
    });

    /* Earth */
    var earth = new Part(model.root, { list: model.parts }), RE = 12.5, DROP = 8.6;
    var ball = [];
    span(-90, 90, 60).forEach(function (la) {
      var row = [];
      for (var i = 0; i < 90; i++) {
        var lo = i / 90 * 360;
        row.push([RE * Math.cos(rad(la)) * Math.cos(rad(lo)), RE * Math.sin(rad(la)), RE * Math.cos(rad(la)) * Math.sin(rad(lo))]);
      }
      ball.push(row);
    });
    earth.surface(ball, { wrap: true });
    function onEarth(lat, lon, k) {
      var r = RE * (k || 1.0015), a = rad(lat), b = rad(-lon);
      return [r * Math.cos(a) * Math.cos(b), r * Math.sin(a), r * Math.cos(a) * Math.sin(b)];
    }
    for (var la = -60; la <= 80; la += 10) earth.line(steps(0, 356, 4).map(function (lo) { return onEarth(la, lo); }), 'ground', { close: true });
    for (var lo = 0; lo < 360; lo += 10) (function (L) { earth.line(steps(-80, 80, 4).map(function (a) { return onEarth(a, L); }), 'ground'); })(lo);
    COAST.forEach(function (flat) {
      var pts = [];
      for (var i = 0; i < flat.length; i += 2) pts.push(onEarth(flat[i + 1], flat[i], 1.003));
      earth.line(pts, 'edge');
    });
    earth.node.position.set(0, -RE - DROP, -3.5);

    /* Thin air above the limb, and the orbit it is riding */
    var air = new Part(model.root, { list: model.parts });
    [[1.022, 'detail', 0.75], [1.05, 'faint', 0.7]].forEach(function (k) {
      air.line(span(-1, 1, 90).map(function (u) { var a = PI / 2 + u * 1.15; return [Math.cos(a) * RE * k[0], Math.sin(a) * RE * k[0] - RE - DROP, -3.5]; }), k[1], { fade: function () { return k[2]; } });
    });
    var orbit = new Part(model.root, { list: model.parts });
    orbit.line(span(-1, 1, 120).map(function (u) {
      var a = PI / 2 + u * 1.2, r = RE + DROP + 1.2;
      return [Math.cos(a) * r, Math.sin(a) * r - RE - DROP, -Math.cos(a) * r * 0.45];
    }), 'flow', { flow: { gap: 9, speed: 0.16, phase: 0.2, base: 0.26 }, fade: function (u) { return Math.sin(u * PI); } });

    /* Signal down to a ground station, switched on when the strip is open */
    var beam = new Part(model.root, { list: model.parts });
    var up = unit([0.09, 0.93, 0.36]), sideways = unit(cross(up, [0, 0, 1])), ahead = cross(sideways, up);
    var site = add([0, -RE - DROP, -3.5], mul(up, RE * 1.004));
    function ringPoint(a, k) { return add(site, add(mul(sideways, Math.cos(a) * k), mul(ahead, Math.sin(a) * k))); }
    for (var b = 0; b < 9; b++) (function (a) {
      var end = ringPoint(a, 1.1);
      beam.line(steps(0, 1, 0.05).map(function (u) { return mix3([0.5, -1.6, 0.6], end, u); }), 'flow', { flow: { gap: 1.9, speed: 0.75, phase: 0, base: 0.12 }, fade: function (u) { return smooth(0.1, 0.35, u) * 0.6; } });
    })(b / 9 * 2 * PI);
    [1.1, 0.4].forEach(function (k) { beam.line(span(0, 2 * PI, 40).map(function (a) { return ringPoint(a, k); }), 'edge'); });

    model.update = function (t, active) {
      craft.rotation.set(rad(20), 0, rad((wide ? -24 : -50) + Math.sin(t * 0.3) * 2), 'XYZ');
      craft.position.set(0, 0.15 + Math.sin(t * 0.4) * 0.14, 0);
      craft.scale.setScalar(0.86);
      spin.rotation.y = rad(-34) + Math.sin(t * 0.18) * 0.42 + active * 0.2;
      var open = 0.78 + active * 0.22;
      wings.forEach(function (w) {
        w[0].node.rotation.y = rad(lerp(90, 0, open)) * w[2];
        w[1].node.rotation.y = -rad(lerp(150, 0, open)) * w[2];
      });
      earth.node.rotation.set(rad(-33), rad(-9) + Math.sin(t * 0.035) * 0.2, 0, 'XYZ');
      beam.gain.value = active;
    };
    return model;
  }

  root.ASTRO_MODELS = {
    dbf: buildDbf,
    aero: buildAero,
    rocket: buildRocket,
    cubesat: buildCubesat,
    maths: { lerp: lerp, clamp: clamp, smooth: smooth, rad: rad }
  };
})(typeof window !== 'undefined' ? window : globalThis);
