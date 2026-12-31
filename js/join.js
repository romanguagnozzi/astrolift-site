/* AstroLift: the waitlist form on join.html */
(function () {
  'use strict';

  var form = document.getElementById('join-form');
  var page = document.getElementById('join-top'), bar = document.querySelector('.top');
  var send = form.querySelector('.btn'), fail = document.getElementById('join-fail'), done = document.getElementById('join-done');
  var parts = [].slice.call(form.querySelectorAll('[data-for]'));
  var kinds = [].slice.call(form.querySelectorAll('input[name="kind"]'));
  var busy = false;

  /* Yellow for students, blue for companies, like the rest of the site */
  function show() {
    var on = kinds.filter(function (k) { return k.checked; })[0], kind = on ? on.value : '';
    var blue = kind === 'company';
    page.classList.toggle('g-blue', blue); page.classList.toggle('g-yellow', !blue);
    bar.classList.toggle('top--blue', blue); bar.classList.toggle('top--yellow', !blue);
    parts.forEach(function (p) {
      var mine = p.dataset.for === kind || (p.dataset.for === 'any' && !!kind);
      p.hidden = !mine;
      p.disabled = !mine;
    });
  }

  function box(name) { return form.querySelector('[data-q="' + name + '"]'); }
  function clear(q) {
    var e = q.querySelector('.q__error');
    if (!e) return;
    e.hidden = true;
    [].forEach.call(q.querySelectorAll('[aria-invalid]'), function (i) { i.removeAttribute('aria-invalid'); });
  }
  function mark(name) {
    var q = box(name), e = q && q.querySelector('.q__error');
    if (!e) return null;
    e.hidden = false;
    var first = q.querySelector('input, select, textarea');
    first.setAttribute('aria-invalid', 'true');
    return first;
  }

  function answers() {
    var out = { website: form.elements.website.value, consent: form.elements.consent.checked };
    [].forEach.call(form.querySelectorAll('[data-q]'), function (q) {
      if (q.closest('[hidden]') || q.dataset.q === 'consent') return;
      var f = [].slice.call(q.querySelectorAll('input, select, textarea'));
      if (f[0].type === 'checkbox') out[q.dataset.q] = f.filter(function (i) { return i.checked; }).map(function (i) { return i.value; });
      else if (f[0].type === 'radio') out[q.dataset.q] = (f.filter(function (i) { return i.checked; })[0] || {}).value || '';
      else out[q.dataset.q] = f[0].value.trim();
    });
    return out;
  }

  function missing(a) {
    return [].slice.call(form.querySelectorAll('[data-q][data-need]')).filter(function (q) { return !q.closest('[hidden]'); }).map(function (q) { return q.dataset.q; }).filter(function (n) {
      var v = a[n];
      if (n === 'email') return !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
      return Array.isArray(v) ? !v.length : !v;
    });
  }

  function point(names) {
    var first = names.map(mark).filter(Boolean)[0];
    if (first) first.focus();
  }

  form.addEventListener('change', function (e) {
    if (e.target.name === 'kind') show();
    var q = e.target.closest('[data-q]');
    if (q) clear(q);
  });
  form.addEventListener('input', function (e) { var q = e.target.closest('[data-q]'); if (q) clear(q); });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (busy) return;
    fail.hidden = true;
    [].forEach.call(form.querySelectorAll('[data-q]'), clear);
    var a = answers(), gaps = missing(a);
    if (gaps.length) { point(gaps); return; }

    busy = true;
    send.textContent = 'Sending';
    send.setAttribute('aria-disabled', 'true');
    fetch('/api/join', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(a) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (b) { return { r: r, b: b }; }); })
      .then(function (x) {
        if (x.r.ok && x.b.ok) {
          form.hidden = true;
          done.hidden = false;
          document.getElementById('join-email').textContent = a.email;
          done.querySelector('h2').focus();
          window.scrollTo(0, 0);
        } else if (x.b.wrong && x.b.wrong.length) point(x.b.wrong);
        else throw new Error('not saved');
      })
      .catch(function () { fail.hidden = false; fail.focus(); })
      .then(function () {
        busy = false;
        send.textContent = 'Join the waitlist';
        send.removeAttribute('aria-disabled');
      });
  });

  /* join.html?as=team, ?as=company or ?as=student starts on the right questions */
  var as = new URLSearchParams(location.search).get('as');
  kinds.forEach(function (k) { if (k.value === as) k.checked = true; });
  show();
})();
