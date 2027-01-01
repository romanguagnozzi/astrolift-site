/* AstroLift: the line that climbs along three boxes, on the homepage and the sponsors page. It fills as the page moves */
(function () {
  'use strict';

  var calm = window.ASTRO.calm, climb = document.querySelector('.climb');
  if (!climb) return;
  var steps = [].slice.call(climb.querySelectorAll('li')), stairs = climb.querySelector('svg');
  var track = stairs.querySelector('.track'), drawn = stairs.querySelector('.drawn'), tip = document.createElementNS('http://www.w3.org/2000/svg', 'circle'), long = 0, queued = false;
  tip.setAttribute('r', '3.5');
  stairs.appendChild(tip);

  /* It comes in from the left edge of the page, climbs the three boxes and leaves on the right */
  function stair() {
    var c = climb.getBoundingClientRect(), b = steps.map(function (li) { return li.getBoundingClientRect(); }), d = 'M' + (-c.left);
    b.forEach(function (r, i) { d += (i ? 'H' + (r.left - c.left + 0.5) + 'V' : ' ') + (r.top - c.top + 0.5); });
    d += 'H' + (window.innerWidth - c.left);
    track.setAttribute('d', d);
    drawn.setAttribute('d', d);
    long = drawn.getTotalLength();
  }
  function fill() {
    queued = false;
    if (window.innerWidth < 900) return;
    var view = window.innerHeight, r = climb.getBoundingClientRect(), t = calm.matches ? 1 : Math.min(1, Math.max(0, (view * 0.80 - r.top) / (r.height + view * 0.06))), at = drawn.getPointAtLength(long * t);
    drawn.style.strokeDasharray = (long * t).toFixed(1) + ' ' + (long + 10).toFixed(1);
    tip.setAttribute('cx', at.x);
    tip.setAttribute('cy', at.y);
    tip.style.opacity = t > 0 && t < 1 ? 1 : 0;
  }
  function queue() { if (!queued) { queued = true; requestAnimationFrame(fill); } }
  window.addEventListener('scroll', queue, { passive: true });
  window.addEventListener('resize', function () { stair(); queue(); });
  window.addEventListener('load', function () { stair(); queue(); });
  calm.addEventListener('change', queue);
  stair();
  fill();
})();
