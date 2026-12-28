/* AstroLift homepage: the four strips, the flight path, the climbing line, lift-off. */
(function () {
  'use strict';

  var A = window.ASTRO;
  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

  /* ------------------------------------------------------------------ */
  /* The four strips                                                     */
  /* The open strip takes half the width, the rest share the other half.  */
  /* Widths ease toward their goal from wherever they are, so a fast      */
  /* mouse can never make them jump. The total never changes while one    */
  /* is open, so an edge can never slide past a pointer that is inside.   */
  /* ------------------------------------------------------------------ */

  var box = document.querySelector('.strips');
  var items = [].slice.call(box.querySelectorAll('.strip'));
  var grow = items.map(function () { return 1; });
  var open = -1, engine = null, own = 0, last = 0;
  var mouse = window.matchMedia('(hover: hover) and (min-width: 768px)');

  function findOpen() {
    var hit = -1;
    items.forEach(function (el, i) { if (el.matches(':hover')) hit = i; });
    if (hit < 0) items.forEach(function (el, i) { if (el.querySelector(':focus-visible')) hit = i; });
    return hit;
  }

  function moveStrips(dt) {
    open = findOpen();
    var k = A.calm.matches ? 1 : 1 - Math.exp(-dt * 7.5), busy = false;
    items.forEach(function (el, i) {
      var goal = open === i ? 3 : 1;
      var next = grow[i] + (goal - grow[i]) * k;
      if (Math.abs(goal - next) < 0.002) next = goal;
      if (next !== grow[i]) { grow[i] = next; el.style.flexGrow = next.toFixed(4); busy = true; }
    });
    return busy;
  }

  /* Without the live scenes, run a small loop only while something moves */
  function run(now) {
    var dt = last ? Math.min((now - last) / 1000, 0.05) : 0.016;
    last = now;
    if (engine && engine.running) { own = 0; last = 0; return; }
    if (moveStrips(dt) || open >= 0) own = requestAnimationFrame(run); else { own = 0; last = 0; }
  }
  function wake() { if (!own && !(engine && engine.running) && box.classList.contains('is-driven')) own = requestAnimationFrame(run); }

  function setDriven() {
    var on = mouse.matches && !A.calm.matches;
    box.classList.toggle('is-driven', on);
    if (!on) items.forEach(function (el, i) { el.style.flexGrow = ''; grow[i] = 1; });
  }
  setDriven();
  mouse.addEventListener('change', setDriven);
  A.calm.addEventListener('change', setDriven);
  ['pointerover', 'pointerleave', 'focusin', 'focusout'].forEach(function (e) { box.addEventListener(e, wake); });

  /* The strips rise once. Then their covers go, so turning a tablet or resizing never replays it */
  var covers = [].slice.call(box.querySelectorAll('.rise'));
  function uncover() { covers.forEach(function (el) { el.remove(); }); }
  if (getComputedStyle(covers[0]).display === 'none') uncover();
  else covers[covers.length - 1].addEventListener('animationend', uncover);

  /* The pointer leans the open drawing slightly, like looking through a window */
  var lean = [0, 0];
  box.addEventListener('pointermove', function (e) {
    if (e.pointerType !== 'mouse') return;
    var r = box.getBoundingClientRect();
    lean[0] = (e.clientX - r.left) / r.width * 2 - 1;
    lean[1] = (e.clientY - r.top) / r.height * 2 - 1;
  });

  /* ------------------------------------------------------------------ */
  /* Flight path: where you are on the page                              */
  /* ------------------------------------------------------------------ */

  var path = document.querySelector('.path');
  var stops = [].slice.call(path.querySelectorAll('a'));
  var parts = stops.map(function (a) { return document.getElementById(a.hash.slice(1)); });

  function flightPath(y, view) {
    var top = 90, max = document.documentElement.scrollHeight - view;
    var marks = parts.map(function (p, i) { return i ? Math.min(p.getBoundingClientRect().top + y - top, max - 4) : 0; });
    var i = 0;
    while (i < marks.length - 1 && y >= marks[i + 1] - 2) i++;
    var from = marks[i], to = i < marks.length - 1 ? marks[i + 1] : max;
    var at = 0.1 + 0.2 * i + (to > from ? clamp((y - from) / (to - from)) * (i < marks.length - 1 ? 0.2 : 0.1) : 0);
    path.style.setProperty('--p', at.toFixed(4));
    stops.forEach(function (a, n) {
      a.classList.toggle('is-past', n <= i);
      if (n === i) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
    });
  }

  /* ------------------------------------------------------------------ */
  /* The line in "How it works" draws itself as you scroll               */
  /* ------------------------------------------------------------------ */

  var climb = document.querySelector('.climb');
  var steps = [].slice.call(climb.querySelectorAll('li'));
  var reach = [0.02, 0.385, 0.755];      // where along the line each step sits

  function climbLine(view) {
    var r = climb.getBoundingClientRect();
    if (window.innerWidth >= 900) {
      var t = A.calm.matches ? 1 : clamp((view * 0.86 - r.top) / (r.height + view * 0.12));
      climb.style.setProperty('--t', t.toFixed(4));
      steps.forEach(function (li, i) { li.classList.toggle('is-on', t >= reach[i]); });
    } else {
      steps.forEach(function (li) {
        var b = li.getBoundingClientRect(), t = A.calm.matches ? 1 : clamp((view * 0.66 - b.top) / b.height);
        li.style.setProperty('--t', t.toFixed(4));
        li.classList.toggle('is-on', A.calm.matches || b.top < view * 0.7);
      });
    }
  }

  /* ------------------------------------------------------------------ */
  /* Scroll                                                              */
  /* ------------------------------------------------------------------ */

  var join = document.querySelector('.join__scene'), lift = 0, queued = false;
  var beside = window.matchMedia('(min-width: 900px)');   // rocket next to the text, free to leave through the top

  function measure() {
    queued = false;
    var y = window.scrollY, view = window.innerHeight, r = join.getBoundingClientRect();
    if (window.innerWidth >= 1024) flightPath(y, view);
    climbLine(view);
    lift = clamp((view - r.top) / (view * 0.55 + r.height * 0.6));
  }
  function queue() { if (!queued) { queued = true; requestAnimationFrame(measure); } }
  window.addEventListener('scroll', queue, { passive: true });
  window.addEventListener('resize', queue);
  measure();

  /* ------------------------------------------------------------------ */
  /* Live scenes: strips first, lift-off when it comes into view          */
  /* ------------------------------------------------------------------ */

  A.scenes().then(function (e) {
    var S = window.ASTRO_SCENES, made = [];

    /* Build one drawing at a time, with a pause between, so the page stays responsive */
    function build(list) {
      return list.reduce(function (wait, job) {
        return wait.then(function () {
          return new Promise(function (next) { setTimeout(function () { made.push(new S.Drawing(job[0], job[1])); next(); }, 30); });
        });
      }, Promise.resolve());
    }

    return build(items.map(function (el) { return [el.dataset.kind]; })).then(function () {
      engine = e;
      var stage = e.add(box, items.map(function (el, i) {
        return {
          el: el,
          drawing: made[i],
          lean: lean,
          active: function () { return open === i ? 1 : 0; },
          dim: function () { return open < 0 || open === i ? 1 : 0.55; }
        };
      }));
      stage.before = function (dt) { if (box.classList.contains('is-driven')) moveStrips(dt); else open = findOpen(); };
      e.onStop = function () { engine = null; };
      return build([['rocket', { shift: [0.06, 0.13] }]]);
    }).then(function () {
      var rocket = made[4];
      rocket.eye.set(14, 3.2, 47);
      rocket.target.set(0.4, 8.2, 0);
      var pad = e.add(join, [{
        el: join, drawing: rocket, warm: false,
        active: function () { return 1; },
        before: function (d, dt) {
          var goal = 0.6 + Math.pow(lift, 1.5) * (beside.matches ? 10.5 : 1.7);
          d.model.lift += (goal - d.model.lift) * (1 - Math.exp(-dt * 3.2));
        }
      }]);
      /* The still shows a later moment than the first live frame, so it goes before anyone sees both */
      pad.seen = true;
      join.classList.add('is-live');
    });
  }).catch(function () {});
})();
