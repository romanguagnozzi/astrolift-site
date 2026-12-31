/*
  AstroLift homepage: the rocket, the competitions, the climbing line.

  The rocket is a stack of pictures: the rocket with a hole in it, the light that gets out,
  the flame, twenty loose plates and a patch with the hole closed. Scrolling, or pointing at
  "Join the waitlist", sends the plates home and closes the hole.
*/
(function () {
  'use strict';

  var A = window.ASTRO, calm = A.calm;
  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function smooth(v) { v = clamp(v); return v * v * (3 - 2 * v); }

  var hero = document.querySelector('.hero'), launch = hero.querySelector('.launch'), pad = document.querySelector('.pad');
  function part(name) { return launch.querySelector('.launch__' + name); }
  var rocket = part('rocket'), whole = part('whole'), light = part('light'), flame = part('flame');
  var sky = [].slice.call(document.querySelectorAll('.gas img')), notes = [].slice.call(launch.querySelectorAll('.note'));

  /* Where the hole is, in design pixels, and each plate's way there */
  var HOLE = [1040.5, 325];
  var bits = [].slice.call(launch.querySelectorAll('.bits i')).map(function (el, i) {
    var get = function (k) { return parseFloat(el.style.getPropertyValue(k)); };
    var x = get('--x') + get('--w') / 2, y = get('--y') + get('--h') / 2, a = i * 2.399;      // spread evenly round the hole
    var end = [HOLE[0] + Math.cos(a) * (12 + i * 1.9) - x, HOLE[1] + Math.sin(a) * (12 + i * 2.6) - y], far = Math.hypot(end[0], end[1]);
    return { el: el, end: end, far: far, bend: [end[1] * -0.22, end[0] * 0.10], phase: i * 1.7, depth: 0.6 + (i % 5) * 0.22, spin: (i % 2 ? 1 : -1) * (50 + (i * 37) % 80) };
  });
  var most = Math.max.apply(null, bits.map(function (b) { return b.far; }));
  bits.forEach(function (b) { b.wait = b.far / most * 0.5; });      // the nearest plate goes first

  var pointer = [0, 0], eased = [0, 0], filled = 0, wanted = false, running = false, seen = true, last = 0, clock = 0, unit = 1;

  function scrollFill() { return smooth((window.scrollY - 30) / (hero.offsetHeight * 0.30)); }
  function px(v) { return (v * unit).toFixed(2) + 'px'; }

  function draw(dt) {
    var goal = Math.max(wanted ? 1 : 0, scrollFill());
    filled += (goal - filled) * (1 - Math.exp(-dt * 3.4));
    if (Math.abs(goal - filled) < 0.0008) filled = goal;
    eased[0] += (pointer[0] - eased[0]) * (1 - Math.exp(-dt * 4));
    eased[1] += (pointer[1] - eased[1]) * (1 - Math.exp(-dt * 4));
    clock += dt;

    /* the ship leans against the pointer. It never moves up, so the flame always reaches the board */
    var sx = eased[0] * -7, sy = 5 + eased[1] * -5 + Math.sin(clock * 0.9) * 1.6, ship = 'translate(' + px(sx) + ',' + px(Math.max(0, sy)) + ')';
    rocket.style.transform = whole.style.transform = flame.style.transform = ship;
    light.style.transform = ship + ' scale(1.04)';      // a little larger, so its own edges stay off the page
    sky[0].style.transform = 'translate(' + px(eased[0] * 5) + ',' + px(eased[1] * 3) + ')';
    sky[1].style.transform = 'translate(' + px(eased[0] * 9) + ',' + px(eased[1] * 6) + ')';

    /* the flame burns unevenly, and so does its light on the board */
    var burn = 0.93 + 0.05 * Math.sin(clock * 11.3) + 0.035 * Math.sin(clock * 23.7 + 1.3) + 0.03 * Math.sin(clock * 5.1);
    flame.style.opacity = clamp(burn).toFixed(3);
    pad.style.setProperty('--glow', (0.55 + burn * 0.45).toFixed(3));

    /* plates */
    bits.forEach(function (b) {
      var t = smooth((filled - b.wait) / 0.5), d = b.depth * (1 - t), drift = 1 - t;
      var mx = b.end[0] * t + b.bend[0] * Math.sin(t * Math.PI) + (Math.sin(clock * 0.55 + b.phase) * 5 + eased[0] * -16 * d) * drift + sx * t;
      var my = b.end[1] * t + b.bend[1] * Math.sin(t * Math.PI) + (Math.cos(clock * 0.47 + b.phase * 1.3) * 6 + eased[1] * -12 * d) * drift + sy * t;
      b.el.style.transform = 'translate(' + px(mx) + ',' + px(my) + ') rotate(' + (Math.sin(clock * 0.4 + b.phase) * 5 * drift + b.spin * t).toFixed(2) + 'deg) scale(' + (1 - 0.45 * t).toFixed(3) + ')';
      b.el.style.opacity = clamp((1 - t) * 6).toFixed(3);
    });
    var shut = smooth((filled - 0.62) / 0.36);
    whole.style.opacity = shut.toFixed(3);
    light.style.opacity = (1 - 0.86 * shut).toFixed(3);
    notes.forEach(function (n) { n.style.opacity = clamp(1 - filled * 5).toFixed(3); });
  }

  /* A computer that cannot keep up gets a still picture that only moves when someone does something */
  var counted = 0, spent = 0, lazy = false;
  function frame(now) {
    if (!running) return;
    var gap = last ? now - last : 16, dt = Math.min(gap / 1000, 0.05);
    last = now;
    if (!lazy && ++counted > 10) { spent += Math.min(gap, 300); if (counted === 70) { lazy = spent / 60 > 42; counted = 0; spent = 0; } }
    draw(dt);
    if (lazy && Math.abs(Math.max(wanted ? 1 : 0, scrollFill()) - filled) < 0.001) { running = false; return; }
    requestAnimationFrame(frame);
  }
  function go() {
    var on = seen && !document.hidden && !calm.matches;
    launch.classList.toggle('is-flying', on);
    if (on && !running) { running = true; last = 0; requestAnimationFrame(frame); }
    if (!on) running = false;
    if (calm.matches) rest();
  }
  /* Reduced motion: the picture as it was drawn */
  function rest() {
    [rocket, whole, light, flame].concat(sky, notes, bits.map(function (b) { return b.el; })).forEach(function (el) { el.style.transform = el.style.opacity = ''; });
    pad.style.removeProperty('--glow');
  }
  function size() { unit = launch.offsetWidth / 1440; }
  size();
  window.addEventListener('resize', size);
  document.addEventListener('visibilitychange', go);
  calm.addEventListener('change', go);
  if (window.IntersectionObserver) new IntersectionObserver(function (e) { seen = e[0].isIntersecting; go(); }).observe(launch); else go();

  window.addEventListener('scroll', function () { if (lazy && !running) go(); }, { passive: true });
  window.addEventListener('pointermove', function (e) {
    if (e.pointerType !== 'mouse') return;
    pointer[0] = e.clientX / window.innerWidth * 2 - 1;
    pointer[1] = e.clientY / window.innerHeight * 2 - 1;
  }, { passive: true });
  [].forEach.call(document.querySelectorAll('[data-fill]'), function (b) {
    b.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') { wanted = true; go(); } });
    b.addEventListener('pointerleave', function () { wanted = false; go(); });
    b.addEventListener('focus', function () { if (b.matches(':focus-visible')) { wanted = true; go(); } });
    b.addEventListener('blur', function () { wanted = false; go(); });
  });

  /* ------------------------------------------------------------------ */
  /* Scroll: the climbing line, the airplane                             */
  /* ------------------------------------------------------------------ */

  var climb = document.querySelector('.climb'), steps = [].slice.call(climb.querySelectorAll('li')), stairs = climb.querySelector('svg');
  var track = stairs.querySelector('.track'), drawn = stairs.querySelector('.drawn'), tip = document.createElementNS('http://www.w3.org/2000/svg', 'circle'), long = 0;
  var day = document.querySelector('.day'), plane = day.querySelector('.day__plane'), queued = false;
  tip.setAttribute('r', '3.5');
  stairs.appendChild(tip);

  /* The line comes in from the left edge of the page, climbs the three boxes and leaves on the right */
  function stair() {
    var c = climb.getBoundingClientRect(), b = steps.map(function (li) { return li.getBoundingClientRect(); }), d = 'M' + (-c.left);
    b.forEach(function (r, i) { d += (i ? 'H' + (r.left - c.left + 0.5) + 'V' : ' ') + (r.top - c.top + 0.5); });
    d += 'H' + (window.innerWidth - c.left);
    track.setAttribute('d', d);
    drawn.setAttribute('d', d);
    long = drawn.getTotalLength();
  }

  function measure() {
    queued = false;
    var view = window.innerHeight, r = climb.getBoundingClientRect(), d = day.getBoundingClientRect(), wide = window.innerWidth >= 900;
    if (wide) {
      var t = calm.matches ? 1 : clamp((view * 0.80 - r.top) / (r.height + view * 0.06)), at = drawn.getPointAtLength(long * t);
      drawn.style.strokeDasharray = (long * t).toFixed(1) + ' ' + (long + 10).toFixed(1);
      tip.setAttribute('cx', at.x);
      tip.setAttribute('cy', at.y);
      tip.style.opacity = t > 0 && t < 1 ? 1 : 0;
    }
    /* comes in from the lower left along its own nose, and is level with the words when they are */
    var p = calm.matches || d.bottom < 0 || d.top > view ? 0 : (d.top + d.height / 2 - view / 2) / (view + d.height) * 2;
    plane.style.transform = 'translate(' + (p * -16).toFixed(2) + '%,' + (p * 5).toFixed(2) + '%)';
  }
  function queue() { if (!queued) { queued = true; requestAnimationFrame(measure); } }
  window.addEventListener('scroll', queue, { passive: true });
  window.addEventListener('resize', function () { stair(); queue(); });
  window.addEventListener('load', function () { stair(); queue(); });
  stair();
  measure();

  /* ------------------------------------------------------------------ */
  /* Competitions: the wire drawings turn, and get their skins when you   */
  /* point at one                                                        */
  /* ------------------------------------------------------------------ */

  var row = document.querySelector('.kinds__row'), items = [].slice.call(row.querySelectorAll('.kind')), lean = [0, 0];
  function open(el) { return el.matches(':hover') || !!el.querySelector(':focus-visible'); }
  row.addEventListener('pointermove', function (e) {
    if (e.pointerType !== 'mouse') return;
    var r = row.getBoundingClientRect();
    lean[0] = (e.clientX - r.left) / r.width * 2 - 1;
    lean[1] = (e.clientY - r.top) / r.height * 2 - 1;
  });

  A.scenes().then(function (engine) {
    var S = window.ASTRO_SCENES, made = [];
    engine.time = 1;      // the moment shown in the still drawings, so the change cannot be seen
    /* Build one drawing at a time, with a pause between, so the page stays responsive */
    return items.reduce(function (wait, el) {
      return wait.then(function () {
        return new Promise(function (next) { setTimeout(function () { made.push(new S.Drawing(el.dataset.kind, { zoom: el.dataset.kind === 'aero' ? 0.66 : 1, foot: true })); next(); }, 30); });
      });
    }, Promise.resolve()).then(function () {
      engine.add(row, items.map(function (el, i) {
        return { el: el.querySelector('.kind__art'), drawing: made[i], lean: lean, active: function () { return open(el) ? 1 : 0; } };
      }));
    });
  }).catch(function () {});
})();
