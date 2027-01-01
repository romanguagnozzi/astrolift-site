/*
  AstroLift sponsors page: the list of needs, and the airplane that comes together.

  The list is the launch board turned round: one row per need instead of one per team. It
  reads the same data/teams.js, so it fills itself as teams join.
*/
(function () {
  'use strict';

  var calm = window.ASTRO.calm, DATA = window.ASTROLIFT_DATA;
  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function smooth(v) { v = clamp(v); return v * v * (3 - 2 * v); }

  /* ------------------------------------------------------------------ */
  /* What teams need                                                     */
  /* ------------------------------------------------------------------ */

  var el = document.getElementById('wants'), board = new window.AstroBoard(el), size = board.rows.length, all = document.getElementById('wants-all');
  var pick = document.querySelector('.wants__pick'), buttons = [].slice.call(pick.querySelectorAll('button')), type = '';
  var NAMES = { funding: 'Funding', materials: 'Materials', parts: 'Parts', travel: 'Travel' };

  /* Real teams first, then the samples. One need from each team in turn, so the list is not all one team */
  function needs() {
    var teams = DATA.teams.filter(function (t) { return !t.sample; }).concat(DATA.teams.filter(function (t) { return t.sample; })), rows = [], i, more = true;
    for (i = 0; more; i++) {
      more = false;
      teams.forEach(function (t, k) {
        var n = (t.needs || [])[type ? i : (i + k) % t.needs.length];
        if (i >= (t.needs || []).length || !n) return;
        more = true;
        if (!type || n.type === type) rows.push({ comp: NAMES[n.type], team: n.item, school: t.team, needs: DATA.competitions[t.competition].name, more: 0, status: t.status || 'Live', href: t.page || 'teams.html', open: false, hint: t.sample ? '(sample page)' : '(' + t.team + ')' });
      });
    }
    return rows.slice(0, size);
  }
  function show(instantly) { board.show(needs(), instantly); }

  var note = document.querySelector('[data-samples]'), real = DATA.teams.some(function (t) { return !t.sample; });
  if (!DATA.teams.some(function (t) { return t.sample; })) note.hidden = true;
  else if (real) note.textContent = 'Rows marked Sample are examples';

  pick.hidden = false;
  buttons.forEach(function (b) {
    b.addEventListener('click', function () {
      type = b.dataset.type;
      buttons.forEach(function (o) { o.setAttribute('aria-pressed', String(o === b)); });
      all.href = 'teams.html' + (type ? '?need=' + type : '');
      show();
    });
  });
  show(true);
  if (!calm.matches && window.IntersectionObserver) {
    el.classList.add('is-waiting');
    var o = new IntersectionObserver(function (e) {
      if (!e[0].isIntersecting) return;
      o.disconnect();
      el.classList.remove('is-waiting');
      board.rows.forEach(function (row) { row.text = ['', '', '', '', '']; });
      show();
    }, { threshold: 0.15 });
    o.observe(el);
  }

  /* ------------------------------------------------------------------ */
  /* The airplane. On a computer the section stays on the screen while    */
  /* its pieces come together. On a phone they do so as it passes         */
  /* ------------------------------------------------------------------ */

  var buys = document.querySelector('.buys'), stay = buys.querySelector('.buys__in'), kit = buys.querySelector('.kit'), inner = kit.querySelector('.kit__in'), whole = kit.querySelector('.kit__whole');
  var tips = [].slice.call(kit.querySelectorAll('.tip')), wide = window.matchMedia('(min-width: 900px)');
  var parts = [].slice.call(kit.querySelectorAll('[data-home]')).map(function (img, i) {
    var d = img.dataset.home.split(',').map(Number);
    return { el: img, x: d[0], y: d[1], wait: d[2], phase: i * 1.9, loose: d[0] || d[1] ? 1 : 0 };
  });
  var unit = 1, now = 0, clock = 0, last = 0, seen = false, running = false;

  function goal() {
    var view = window.innerHeight, r = (wide.matches ? buys : kit).getBoundingClientRect();
    if (wide.matches) return clamp(-r.top / Math.max(1, r.height - stay.offsetHeight) / 0.86);
    return clamp((view * 0.62 - (r.top + r.height / 2)) / (view * 0.30));
  }
  function draw() {
    parts.forEach(function (p) {
      var t = smooth((now - p.wait) / 0.5), sway = p.loose * (1 - t) * 4;
      p.el.style.transform = 'translate(' + ((p.x * t + Math.sin(clock * 0.5 + p.phase) * sway) * unit).toFixed(2) + 'px,' + ((p.y * t + Math.cos(clock * 0.43 + p.phase) * sway) * unit).toFixed(2) + 'px)';
    });
    var done = smooth((now - 0.94) / 0.06);
    whole.style.opacity = done.toFixed(3);
    /* the finished airplane is smaller than its pieces, so it comes closer and down to the middle */
    var t = smooth(now);
    inner.style.transform = 'translate(' + (-10 * t * unit).toFixed(2) + 'px,' + (72 * t * unit).toFixed(2) + 'px) scale(' + (1 + 0.12 * t).toFixed(4) + ')';
    tips.forEach(function (n) { n.style.opacity = clamp(1 - now * 7).toFixed(3); });
  }
  function frame(time) {
    if (!running) return;
    var dt = Math.min((last ? time - last : 16) / 1000, 0.05);
    last = time;
    clock += dt;
    now += (goal() - now) * (1 - Math.exp(-dt * 7));
    draw();
    requestAnimationFrame(frame);
  }
  function go() {
    var on = seen && !document.hidden && !calm.matches;
    if (on && !running) { running = true; last = 0; requestAnimationFrame(frame); }
    if (!on) running = false;
    if (calm.matches) { parts.map(function (p) { return p.el; }).concat(tips, whole, inner).forEach(function (e) { e.style.transform = e.style.opacity = ''; }); }
  }
  function measure() { unit = inner.offsetWidth / 1100; }
  measure();
  window.addEventListener('resize', measure);
  document.addEventListener('visibilitychange', go);
  calm.addEventListener('change', go);
  if (window.IntersectionObserver) new IntersectionObserver(function (e) { seen = e[0].isIntersecting; if (seen) { measure(); } go(); }).observe(kit);
  else { seen = true; go(); }
})();
