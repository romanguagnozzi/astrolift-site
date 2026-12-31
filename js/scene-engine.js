/*
  AstroLift line drawings: the renderer.

  One WebGL canvas draws every scene on a page. It moves to whichever section is
  on screen, and stops completely when nothing is visible or the tab is hidden.

  How a frame is made:
    1. solids are drawn into a depth texture, so we know what is in front, and the
       parts covered in peach are marked in the same pass
    2. the peach is laid down flat, in a lit and a shaded tone
    3. every line becomes a soft-edged strip, dimmed where a solid hides it: pale on
       the dark background, dark where it crosses the peach
*/
(function (root) {
  'use strict';

  var T = root.THREE;
  var LINES = [0.749, 0.855, 0.831];   // #BFDAD4, pale mint wire
  var WARM = [1, 1, 1];                // lines of the scene being pointed at
  var LIT = [1, 0.796, 0.604];         // #FFCB9A, peach
  var SHADE = [0.824, 0.624, 0.463];   // #D29F76, tan
  var INK = [0.173, 0.208, 0.192];     // #2C3531
  /* At rest nothing is covered: the wings are bare wire on the dark teal behind them */
  var BARE = [0.071, 0.227, 0.227];    // #123A3A
  var BARE_SHADE = [0.059, 0.196, 0.196]; // #0F3232
  var SOLID = 1, LINE = 2, FILL = 3;

  var VERT = [
    'attribute vec3 iA, iB;',
    'attribute vec4 iPen, iPath, iFlow;',
    'uniform vec4 uView;',
    'uniform vec2 uCanvas;',
    'uniform float uPx, uNear, uFar, uFront, uBack;',
    'uniform sampler2D uDepth;',
    'varying vec2 vP, vVis;',
    'varying vec4 vAB, vPath, vPen, vFlow;',
    'float solidAt(vec2 p) {',
    '  p = clamp(p, uView.xy + 1.0, uView.xy + uView.zw - 1.0);',
    '  float d = texture2D(uDepth, p / uCanvas).x;',
    '  return uNear * uFar / (uFar - d * (uFar - uNear));',
    '}',
    'float seen(vec2 p, float z) {',
    '  float e = (iPen.x > 0.65 ? 2.6 : 1.6) * uPx;',
    '  float d = max(solidAt(p), max(max(solidAt(p + vec2(e, 0.0)), solidAt(p - vec2(e, 0.0))), max(solidAt(p + vec2(0.0, e)), solidAt(p - vec2(0.0, e)))));',
    '  return 1.0 - smoothstep(0.05, 0.11, z - d);',
    '}',
    'void main() {',
    '  vec4 a = modelViewMatrix * vec4(iA, 1.0), b = modelViewMatrix * vec4(iB, 1.0);',
    '  float lim = -uNear * 1.02;',
    '  if (a.z > lim && b.z > lim) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }',
    '  if (a.z > lim) a = mix(b, a, (lim - b.z) / (a.z - b.z));',
    '  if (b.z > lim) b = mix(a, b, (lim - a.z) / (b.z - a.z));',
    '  vec4 ca = projectionMatrix * a, cb = projectionMatrix * b;',
    '  vec2 pa = (ca.xy / ca.w * 0.5 + 0.5) * uView.zw + uView.xy;',
    '  vec2 pb = (cb.xy / cb.w * 0.5 + 0.5) * uView.zw + uView.xy;',
    '  vec2 d = pb - pa; float L = length(d);',
    '  vec2 u = L > 0.0001 ? d / L : vec2(1.0, 0.0), n = vec2(-u.y, u.x);',
    '  float pad = (iPen.x + 1.0 + iPen.z * 9.0) * uPx;',
    '  vec2 p = mix(pa, pb, position.x) + u * (position.x * 2.0 - 1.0) * pad + n * position.y * pad;',
    '  float za = -a.z, zb = -b.z;',
    '  vVis = vec2(mix(iPen.w, 1.0, seen(pa, za)), mix(iPen.w, 1.0, seen(pb, zb)));',
    '  vec2 near = 1.0 - 0.62 * smoothstep(uFront, uBack, vec2(za, zb));',
    '  vVis *= near;',
    '  vP = p; vAB = vec4(pa, pb); vPath = iPath; vPen = iPen; vFlow = iFlow;',
    '  gl_Position = vec4((p - uView.xy) / uView.zw * 2.0 - 1.0, 0.0, 1.0);',
    '}'
  ].join('\n');

  var FRAG = [
    'precision highp float;',
    'uniform vec3 uColor;',
    'uniform float uPx, uTime, uGain, uOpacity, uLight, uPass, uFoot;',
    'uniform vec3 uLit, uShade, uInk;',
    'uniform vec4 uView;',
    'uniform vec2 uCanvas;',
    'uniform sampler2D uCover;',
    'varying vec2 vP, vVis;',
    'varying vec4 vAB, vPath, vPen, vFlow;',
    'float peach(vec2 o) { return texture2D(uCover, (gl_FragCoord.xy + o * uPx) / uCanvas).x; }',
    'void main() {',
    '  vec2 cover = texture2D(uCover, gl_FragCoord.xy / uCanvas).xy;',
    '  if (uPass > 0.5) { if (cover.x < 0.5) discard; }',
    '  else if (max(max(peach(vec2(1.3, 0.0)), peach(vec2(-1.3, 0.0))), max(peach(vec2(0.0, 1.3)), peach(vec2(0.0, -1.3)))) > 0.5) discard;',
    '  vec2 ab = vAB.zw - vAB.xy;',
    '  float s = clamp(dot(vP - vAB.xy, ab) / max(dot(ab, ab), 0.0001), 0.0, 1.0);',
    '  float d = distance(vP, vAB.xy + ab * s) / uPx;',
    '  float core = 1.0 - smoothstep(vPen.x - 0.45, vPen.x + 0.65, d);',
    '  float halo = vPen.z * (0.34 * exp(-d * d * 0.16) + 0.10 * exp(-d * d * 0.035));',
    '  float x = fract(mix(vPath.x, vPath.y, s) * vFlow.x - uTime * vFlow.y + vFlow.z);',
    '  float move = mix(vFlow.w, 1.0, pow(x, 5.0));',
    '  float i = max(core, halo) * vPen.y * mix(vVis.x, vVis.y, s) * mix(vPath.z, vPath.w, s) * move;',
    '  i = clamp(i * uGain * uLight, 0.0, 1.0) * uOpacity * mix(1.0, smoothstep(0.02, 0.30, (gl_FragCoord.y - uView.y) / uView.w), uFoot);',
    '  if (uPass < 0.5) { gl_FragColor = vec4(uColor * i, i); return; }',
    '  float k = uOpacity, j = clamp(core * vPen.y * 1.15 * mix(vVis.x, vVis.y, s) * mix(vPath.z, vPath.w, s) * move * uGain, 0.0, 1.0);',
    '  gl_FragColor = vec4(mix(mix(uShade, uLit, step(0.5, cover.y)), uInk, j) * k, k);',
    '}'
  ].join('\n');

  /* Marks what is covered in peach, and whether it faces the light */
  var MARK_VERT = [
    'varying vec3 vN, vV;',
    'void main() {',
    '  vec4 p = modelViewMatrix * vec4(position, 1.0);',
    '  vN = normalMatrix * normal; vV = -p.xyz;',
    '  gl_Position = projectionMatrix * p;',
    '}'
  ].join('\n');
  var MARK_FRAG = [
    'varying vec3 vN, vV;',
    'uniform vec3 uSun;',
    'void main() {',
    '  vec3 n = normalize(vN);',
    '  if (dot(n, vV) < 0.0) n = -n;',
    '  gl_FragColor = vec4(1.0, step(0.0, dot(n, uSun)), 0.0, 1.0);',
    '}'
  ].join('\n');
  var FILL_FRAG = [
    'uniform vec3 uLit, uShade;',
    'uniform vec2 uCanvas;',
    'uniform float uOpacity;',
    'uniform sampler2D uCover;',
    'void main() {',
    '  vec2 cover = texture2D(uCover, gl_FragCoord.xy / uCanvas).xy;',
    '  float k = step(0.5, cover.x) * uOpacity;',
    '  gl_FragColor = vec4(mix(uShade, uLit, step(0.5, cover.y)) * k, k);',
    '}'
  ].join('\n');

  /* The light, in the scene's own directions. Shared with the export script */
  var SUN = [0.30, 0.86, 0.42];

  /* Two triangles, stretched over each line by the vertex shader */
  function lineGeometry(count) {
    var g = new T.InstancedBufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.instanceCount = count;
    return g;
  }

  function attach(g, data) {
    g.setAttribute('iA', new T.InstancedBufferAttribute(data.a, 3));
    g.setAttribute('iB', new T.InstancedBufferAttribute(data.b, 3));
    g.setAttribute('iPen', new T.InstancedBufferAttribute(data.pen, 4));
    g.setAttribute('iPath', new T.InstancedBufferAttribute(data.path, 4));
    g.setAttribute('iFlow', new T.InstancedBufferAttribute(data.flow, 4));
  }

  /* Cut polylines into short pieces, so hidden parts can fade piece by piece */
  function cut(lines, maxLength) {
    var a = [], b = [], pen = [], path = [], flow = [];
    lines.forEach(function (line) {
      var total = 0, i, k, lens = [];
      for (i = 1; i < line.pts.length; i++) {
        var p = line.pts[i - 1], q = line.pts[i];
        lens.push(Math.sqrt(Math.pow(q[0] - p[0], 2) + Math.pow(q[1] - p[1], 2) + Math.pow(q[2] - p[2], 2)));
        total += lens[i - 1];
      }
      var run = 0, f = line.flow, fade = line.fade || function () { return 1; };
      for (i = 1; i < line.pts.length; i++) {
        var from = line.pts[i - 1], to = line.pts[i], n = Math.max(1, Math.min(60, Math.ceil(lens[i - 1] / maxLength)));
        for (k = 0; k < n; k++) {
          var u0 = k / n, u1 = (k + 1) / n, d0 = run + lens[i - 1] * u0, d1 = run + lens[i - 1] * u1;
          a.push(from[0] + (to[0] - from[0]) * u0, from[1] + (to[1] - from[1]) * u0, from[2] + (to[2] - from[2]) * u0);
          b.push(from[0] + (to[0] - from[0]) * u1, from[1] + (to[1] - from[1]) * u1, from[2] + (to[2] - from[2]) * u1);
          pen.push(line.pen[0], line.pen[1], line.pen[2], line.pen[3]);
          path.push(d0, d1, fade(d0 / total), fade(d1 / total));
          if (f) flow.push(1 / f.gap, f.speed, f.phase || 0, f.base || 0); else flow.push(0, 0, 0, 1);
        }
        run += lens[i - 1];
      }
    });
    return { a: new Float32Array(a), b: new Float32Array(b), pen: new Float32Array(pen), path: new Float32Array(path), flow: new Float32Array(flow), count: a.length / 3 };
  }

  /* The outline of a smooth solid changes with the view: find where it turns away */
  function Outline(surface, material) {
    var max = surface.most || 900, i, k = surface.pen || [0.8, 1, 1, 0.05];
    var data = { a: new Float32Array(max * 3), b: new Float32Array(max * 3), pen: new Float32Array(max * 4), path: new Float32Array(max * 4), flow: new Float32Array(max * 4) };
    for (i = 0; i < max; i++) { data.pen.set(k, i * 4); data.path.set([0, 0, 1, 1], i * 4); data.flow.set([0, 0, 0, 1], i * 4); }
    this.surface = surface;
    this.max = max;
    this.sign = new Float32Array(surface.pos.length / 3);
    this.geometry = lineGeometry(0);
    attach(this.geometry, data);
    this.geometry.attributes.iA.setUsage(T.DynamicDrawUsage);
    this.geometry.attributes.iB.setUsage(T.DynamicDrawUsage);
    this.mesh = new T.Mesh(this.geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.layers.set(LINE);
    this.last = [1e9, 0, 0];
  }

  /* Shared with the script that exports the still drawings */
  function outlineSegments(surface, eye, sign, emit) {
    var p = surface.pos, n = surface.nor, idx = surface.idx, i, v;
    for (v = 0, i = 0; v < sign.length; v++, i += 3) {
      sign[v] = n[i] * (eye[0] - p[i]) + n[i + 1] * (eye[1] - p[i + 1]) + n[i + 2] * (eye[2] - p[i + 2]);
    }
    for (i = 0; i < idx.length; i += 3) {
      var a = idx[i], b = idx[i + 1], c = idx[i + 2], sa = sign[a] > 0, sb = sign[b] > 0, sc = sign[c] > 0;
      if (sa === sb && sb === sc) continue;
      var lone = sa === sb ? c : sa === sc ? b : a, q = lone === a ? b : a, r = lone === c ? b : c;
      var t1 = sign[lone] / (sign[lone] - sign[q]), t2 = sign[lone] / (sign[lone] - sign[r]);
      var L = lone * 3, Q = q * 3, R = r * 3;
      emit(p[L] + (p[Q] - p[L]) * t1, p[L + 1] + (p[Q + 1] - p[L + 1]) * t1, p[L + 2] + (p[Q + 2] - p[L + 2]) * t1,
        p[L] + (p[R] - p[L]) * t2, p[L + 1] + (p[R + 1] - p[L + 1]) * t2, p[L + 2] + (p[R + 2] - p[L + 2]) * t2);
    }
  }

  Outline.prototype.refresh = function (eye) {
    var l = this.last;
    if (Math.abs(eye[0] - l[0]) + Math.abs(eye[1] - l[1]) + Math.abs(eye[2] - l[2]) < 0.004) return;
    this.last = eye;
    var g = this.geometry, A = g.attributes.iA.array, B = g.attributes.iB.array, n = 0, max = this.max;
    outlineSegments(this.surface, eye, this.sign, function (x0, y0, z0, x1, y1, z1) {
      if (n >= max) return;
      var o = n * 3;
      A[o] = x0; A[o + 1] = y0; A[o + 2] = z0;
      B[o] = x1; B[o + 1] = y1; B[o + 2] = z1;
      n++;
    });
    g.instanceCount = n;
    g.attributes.iA.needsUpdate = true;
    g.attributes.iB.needsUpdate = true;
  };

  /* ------------------------------------------------------------------ */
  /* Drawing: one model, ready to render                                 */
  /* ------------------------------------------------------------------ */

  function Drawing(name, options) {
    options = options || {};
    var model = root.ASTRO_MODELS[name](options), self = this;
    this.model = model;
    this.scene = new T.Scene();
    this.scene.add(model.root);
    var c = model.camera;
    this.camera = new T.PerspectiveCamera(c.fov, 1, 1, 420);
    this.eye = new T.Vector3(c.eye[0], c.eye[1], c.eye[2]);
    this.target = new T.Vector3(c.target[0], c.target[1], c.target[2]);
    this.shift = options.shift || [0, 0];
    this.zoom = options.zoom || 1;
    var reach = this.eye.distanceTo(this.target);
    this.shared = {
      uView: { value: new T.Vector4() }, uCanvas: { value: new T.Vector2() }, uPx: { value: 1 },
      uNear: { value: 1 }, uFar: { value: 420 }, uFront: { value: reach * 0.8 }, uBack: { value: reach * 1.9 },
      uDepth: { value: null }, uColor: { value: new T.Vector3(LINES[0], LINES[1], LINES[2]) },
      uCover: { value: null }, uPass: { value: 0 }, uSun: { value: new T.Vector3() },
      uLit: { value: new T.Vector3(LIT[0], LIT[1], LIT[2]) }, uShade: { value: new T.Vector3(SHADE[0], SHADE[1], SHADE[2]) }, uInk: { value: new T.Vector3(INK[0], INK[1], INK[2]) },
      uTime: { value: 0 }, uOpacity: { value: 0 }, uLight: { value: 1 },
      uFoot: { value: options.foot ? 1 : 0 }      // 1: the lines fade out towards the bottom, where words follow
    };
    this.outlines = [];
    this.inks = [];
    var hide = new T.MeshBasicMaterial({ side: T.DoubleSide, color: 0x000000 });
    var mark = new T.ShaderMaterial({ uniforms: { uSun: this.shared.uSun }, vertexShader: MARK_VERT, fragmentShader: MARK_FRAG, side: T.DoubleSide });
    var sheet = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
      uniforms: { uLit: this.shared.uLit, uShade: this.shared.uShade, uCanvas: this.shared.uCanvas, uOpacity: this.shared.uOpacity, uCover: this.shared.uCover },
      vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: FILL_FRAG, depthTest: false, depthWrite: false, blending: T.NoBlending
    }));
    sheet.frustumCulled = false;
    sheet.layers.set(FILL);
    this.scene.add(sheet);
    model.parts.forEach(function (part) {
      var uniforms = { uGain: part.gain };
      Object.keys(self.shared).forEach(function (k) { uniforms[k] = self.shared[k]; });
      var ink = new T.ShaderMaterial({
        uniforms: uniforms, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthTest: false, depthWrite: false,
        blending: T.CustomBlending, blendEquation: T.MaxEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor
      });
      self.inks.push(ink);
      if (part.lines.length) {
        var data = cut(part.lines, model.detail), g = lineGeometry(data.count);
        attach(g, data);
        var mesh = new T.Mesh(g, ink);
        mesh.frustumCulled = false;
        mesh.layers.set(LINE);
        part.node.add(mesh);
      }
      part.surfaces.forEach(function (surface) {
        var s = new T.BufferGeometry();
        s.setAttribute('position', new T.BufferAttribute(surface.pos, 3));
        if (surface.painted) s.setAttribute('normal', new T.BufferAttribute(surface.nor, 3));
        s.setIndex(new T.BufferAttribute(surface.idx, 1));
        var solid = new T.Mesh(s, surface.painted ? mark : hide);
        solid.layers.set(SOLID);
        solid.frustumCulled = false;
        part.node.add(solid);
        if (surface.smooth && surface.nor) {
          var o = new Outline(surface, ink);
          o.part = part;
          part.node.add(o.mesh);
          self.outlines.push(o);
        }
      });
    });
    this.pointer = [0, 0];
    this.active = 0;
    this.inverse = new T.Matrix4();
    this.local = new T.Vector3();
  }

  Drawing.prototype.pose = function (time, aspect) {
    this.model.update(time, this.active);
    var cam = this.camera, px = this.pointer[0], py = this.pointer[1];
    /* The pointer leans the view a little, like looking through a window */
    cam.position.copy(this.eye).sub(this.target);
    var r = cam.position.length(), yaw = Math.atan2(cam.position.x, cam.position.z) - px * 0.07, pitch = Math.asin(cam.position.y / r) + py * 0.05;
    cam.position.set(Math.sin(yaw) * Math.cos(pitch) * r, Math.sin(pitch) * r, Math.cos(yaw) * Math.cos(pitch) * r).add(this.target);
    cam.lookAt(this.target);
    cam.aspect = aspect;
    cam.zoom = this.zoom;
    cam.updateProjectionMatrix();
    cam.projectionMatrix.elements[8] = -this.shift[0];
    cam.projectionMatrix.elements[9] = -this.shift[1];
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    cam.updateMatrixWorld();
    this.scene.updateMatrixWorld();
    this.shared.uSun.value.set(SUN[0], SUN[1], SUN[2]).transformDirection(cam.matrixWorldInverse);
    for (var i = 0; i < this.outlines.length; i++) {
      var o = this.outlines[i];
      this.local.copy(cam.position).applyMatrix4(this.inverse.copy(o.part.node.matrixWorld).invert());
      o.refresh([this.local.x, this.local.y, this.local.z]);
    }
  };

  /* 0: pale lines on the background, brightest wins. 1: dark lines on peach, darkest wins */
  Drawing.prototype.pass = function (n) {
    this.shared.uPass.value = n;
    var bare = this.covered;
    this.inks.forEach(function (m) { m.blendEquation = n && bare < 0.4 ? T.MaxEquation : n ? T.MinEquation : T.MaxEquation; });
  };

  /* ------------------------------------------------------------------ */
  /* Engine: the one canvas, its clock and its stages                    */
  /* ------------------------------------------------------------------ */

  function Engine(options) {
    options = options || {};
    var canvas = document.createElement('canvas');
    canvas.className = 'scene-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    this.canvas = canvas;
    this.renderer = new T.WebGLRenderer({ canvas: canvas, alpha: true, antialias: false, depth: false, stencil: false, premultipliedAlpha: true });
    this.renderer.autoClear = false;
    this.renderer.setPixelRatio(1);
    this.renderer.setClearColor(0x000000, 0);
    this.stages = [];
    this.stage = null;
    this.time = options.time || 0;
    this.ratio = Math.min(root.devicePixelRatio || 1, 2);
    this.total = 0;
    this.frames = 0;
    this.running = false;
    this.onStop = options.onStop || function () {};
    var self = this;
    this.tick = function (now) { self.frame(now); };
    this.watch = root.IntersectionObserver ? new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { e.target.sceneStage.visible = e.isIntersecting; });
      self.choose();
    }, { rootMargin: '0px' }) : null;
    document.addEventListener('visibilitychange', function () { self.choose(); });
    canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); self.fail(); });
  }

  /*
    Add a section that shows one or more drawings.
    views: [{ el, drawing, active(), dim(), before(view) }]
  */
  Engine.prototype.add = function (box, views) {
    var stage = { box: box, views: views, visible: !this.watch, shown: 0 };
    views.forEach(function (v) { v.dimmed = 1; });
    box.sceneStage = stage;
    this.stages.push(stage);
    if (this.watch) this.watch.observe(box); else this.choose();
    return stage;
  };

  /* Show the first visible stage, or stop */
  Engine.prototype.choose = function () {
    if (this.dead) return;
    var next = null, i;
    for (i = 0; i < this.stages.length; i++) if (this.stages[i].visible) { next = this.stages[i]; break; }
    if (document.hidden) next = null;
    if (next && next !== this.stage) {
      this.stage = next;
      next.shown = next.seen ? 1 : 0;      // fade in the first time only
      next.box.appendChild(this.canvas);
      this.width = 0;
    }
    if (next && !this.running) {
      this.running = true;
      this.last = 0;
      root.requestAnimationFrame(this.tick);
    }
    if (!next) this.running = false;
  };

  Engine.prototype.fail = function () {
    this.dead = true;
    this.running = false;
    this.stages.forEach(function (s) { s.box.classList.remove('is-live'); });
    if (this.canvas.parentNode) this.canvas.parentNode.removeChild(this.canvas);
    this.onStop();
  };

  Engine.prototype.resize = function (w, h) {
    this.width = w;
    this.height = h;
    this.renderer.setSize(w, h, false);
    if (this.depth) { this.depth.dispose(); }
    var tex = new T.DepthTexture(w, h, T.UnsignedIntType);
    tex.minFilter = tex.magFilter = T.NearestFilter;
    this.depth = new T.WebGLRenderTarget(w, h, { depthTexture: tex, minFilter: T.NearestFilter, magFilter: T.NearestFilter });
    this.depth.scissorTest = true;
  };

  Engine.prototype.frame = function (now) {
    if (!this.running || this.dead) return;
    root.requestAnimationFrame(this.tick);
    var gap = this.last ? now - this.last : 16.7;
    this.last = now;
    this.pace(gap);
    this.step(Math.min(gap / 1000, 0.05));
  };

  /* Slow machine: draw fewer pixels, and if that is not enough go back to the still drawings */
  Engine.prototype.pace = function (gap) {
    this.frames++;
    if (this.frames < 3) return;                    // the first frames include setup
    this.total += Math.min(gap, 400);
    var seen = this.frames - 2;
    if (seen === 8 && this.total / seen > 110) { this.fail(); return; }
    if (seen < 45) return;
    var mean = this.total / seen;
    this.frames = 2;
    this.total = 0;
    if (mean > 26 && this.ratio > 1) this.ratio = Math.max(1, this.ratio - 0.5);
    else if (mean > 55) this.fail();
  };

  Engine.prototype.step = function (dt) {
    var stage = this.stage, r = this.ratio, self = this;
    if (stage.before) stage.before(dt);
    var box = stage.box.getBoundingClientRect();
    var w = Math.max(2, Math.round(box.width * r)), h = Math.max(2, Math.round(box.height * r));
    if (w !== this.width || h !== this.height) this.resize(w, h);
    this.time += dt;
    stage.shown = Math.min(1, stage.shown + dt / 0.7);
    var ease = 1 - Math.exp(-dt * 7), list = [];
    stage.views.forEach(function (v) {
      var b = v.el.getBoundingClientRect();
      var x = Math.round((b.left - box.left) * r), y = Math.round((box.bottom - b.bottom) * r), vw = Math.round(b.width * r), vh = Math.round(b.height * r);
      if (vw < 4 || vh < 4) return;
      var d = v.drawing, goal = v.active ? v.active() : 0;
      d.active += (goal - d.active) * ease;
      v.dimmed += ((v.dim ? v.dim() : 1) - v.dimmed) * ease;
      if (v.lean) { d.pointer[0] += (v.lean[0] - d.pointer[0]) * ease * 0.6; d.pointer[1] += (v.lean[1] - d.pointer[1]) * ease * 0.6; }
      if (v.before) v.before(d, dt);
      var s = d.shared, k = v.warm === false ? 0 : Math.min(1, d.active);
      s.uView.value.set(x, y, vw, vh);
      s.uCanvas.value.set(w, h);
      s.uPx.value = r;
      s.uTime.value = self.time;
      s.uOpacity.value = stage.shown * stage.shown * (3 - 2 * stage.shown);
      s.uLight.value = v.dimmed * (1 + k * 0.12);
      s.uColor.value.set(LINES[0] + (WARM[0] - LINES[0]) * k, LINES[1] + (WARM[1] - LINES[1]) * k, LINES[2] + (WARM[2] - LINES[2]) * k);
      /* the drawing being pointed at gets its peach covering */
      d.covered = k;
      blend(s.uLit.value, BARE, LIT, k); blend(s.uShade.value, BARE_SHADE, SHADE, k); blend(s.uInk.value, LINES, INK, k);
      s.uDepth.value = self.depth.depthTexture;
      d.pose(self.time, vw / vh);
      list.push([d, x, y, vw, vh]);
    });
    var gl = this.renderer;
    list.forEach(function (q) {
      self.depth.viewport.set(q[1], q[2], q[3], q[4]);
      self.depth.scissor.set(q[1], q[2], q[3], q[4]);
      gl.setRenderTarget(self.depth);
      gl.clear(true, true, false);
      q[0].shared.uDepth.value = q[0].shared.uCover.value = null;
      q[0].camera.layers.set(SOLID);
      gl.render(q[0].scene, q[0].camera);
      q[0].shared.uDepth.value = self.depth.depthTexture;
      q[0].shared.uCover.value = self.depth.texture;
    });
    gl.setRenderTarget(null);
    gl.setScissorTest(false);
    gl.setViewport(0, 0, w, h);
    gl.clear(true, false, false);
    gl.setScissorTest(true);
    list.forEach(function (q) {
      gl.setViewport(q[1], q[2], q[3], q[4]);
      gl.setScissor(q[1], q[2], q[3], q[4]);
      q[0].camera.layers.set(FILL);
      gl.render(q[0].scene, q[0].camera);
      q[0].camera.layers.set(LINE);
      q[0].pass(0);
      gl.render(q[0].scene, q[0].camera);
      q[0].pass(1);
      gl.render(q[0].scene, q[0].camera);
    });
    /* Only now can the still drawing underneath go */
    if (stage.shown >= 1 && !stage.seen) { stage.seen = true; stage.box.classList.add('is-live'); }
  };

  function blend(to, a, b, k) { to.set(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k); }

  root.ASTRO_SCENES = {
    Engine: Engine,
    Drawing: Drawing,
    SUN: SUN,
    outlineSegments: outlineSegments
  };
})(typeof window !== 'undefined' ? window : globalThis);
