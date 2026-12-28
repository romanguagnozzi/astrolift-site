/* AstroLift: shared by every page. Top bar, phone menu, scene loader. */
(function () {
  'use strict';

  var doc = document.documentElement;
  var top = document.querySelector('.top');

  /* Top bar turns solid once the page moves */
  function onScroll() { top.classList.toggle('is-solid', window.scrollY > 8); }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* Phone menu */
  var button = document.querySelector('.menu-btn'), menu = document.getElementById('menu');
  var rest = [document.getElementById('main'), document.querySelector('.foot'), document.querySelector('.notice'), document.querySelector('.path')];

  function setMenu(open) {
    menu.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
    button.textContent = open ? 'Close' : 'Menu';
    doc.style.overflow = open ? 'hidden' : '';
    top.classList.toggle('is-solid', open || window.scrollY > 8);
    rest.forEach(function (el) { if (el) el.inert = open; });
  }
  button.addEventListener('click', function () { setMenu(menu.hidden); });
  menu.addEventListener('click', function (e) { if (e.target.closest('a')) setMenu(false); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !menu.hidden) { setMenu(false); button.focus(); }
  });
  window.matchMedia('(min-width: 900px)').addEventListener('change', function (e) { if (e.matches && !menu.hidden) setMenu(false); });

  /* ------------------------------------------------------------------ */
  /* Moving scenes                                                       */
  /* The still drawings are always in the page. The moving version loads  */
  /* only on larger screens that can run it, and only when it is allowed. */
  /* ------------------------------------------------------------------ */

  var calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  var wide = window.matchMedia('(min-width: 768px)');
  var base = (document.currentScript && document.currentScript.src || '').replace(/site\.js.*$/, '') || 'js/';
  var loading = null;

  function load(src) {
    return new Promise(function (done, fail) {
      var s = document.createElement('script');
      s.src = base + src;
      s.onload = done;
      s.onerror = fail;
      document.head.appendChild(s);
    });
  }

  function saveData() { var c = navigator.connection; return !!(c && c.saveData); }

  /* False on computers without a working graphics chip: they keep the still drawings */
  function canDraw() {
    try {
      var gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: !window.ASTRO_FORCE_GL });
      if (!gl) return false;
      var free = gl.getExtension('WEBGL_lose_context');
      if (free) free.loseContext();
      return true;
    } catch (e) { return false; }
  }

  /* Resolves with the scene engine, or never if this visitor gets the still drawings */
  function scenes() {
    if (!loading) {
      if (calm.matches || !wide.matches || saveData() || !canDraw()) return Promise.reject(new Error('still drawings'));
      loading = new Promise(function (go) {
        if (document.readyState === 'complete') go(); else window.addEventListener('load', go);
      }).then(function () { return load('vendor/three.min.js'); })
        .then(function () { return load('scene-models.js'); })
        .then(function () { return load('scene-engine.js'); })
        .then(function () { return (window.ASTRO.engine = new window.ASTRO_SCENES.Engine()); });
    }
    return loading;
  }

  /* Any element with data-scene becomes a live scene: data-scene="dbf" data-wide */
  var spots = [].slice.call(document.querySelectorAll('[data-scene]'));
  if (spots.length) {
    scenes().then(function (engine) {
      engine.time = 1;      // the moment shown in the still drawings, so the change cannot be seen
      spots.forEach(function (el) {
        var drawing = new window.ASTRO_SCENES.Drawing(el.dataset.scene, {
          wide: el.hasAttribute('data-wide'),
          shift: (el.dataset.shift || '0,0').split(',').map(Number),
          zoom: Number(el.dataset.zoom || 1)
        });
        engine.add(el, [{ el: el, drawing: drawing }]);
      });
    }).catch(function () {});
  }

  window.ASTRO = { scenes: scenes, calm: calm, wide: wide };
})();
