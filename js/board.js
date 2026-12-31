/*
  AstroLift launch board.

  A plain table with real words in it: you can select them, search engines read them and
  screen readers get a normal table. When the words change they turn over once, like the
  flaps of a departure board (see .turn in css/site.css).

    var board = new AstroBoard(element);
    board.show(entries);            // turns from whatever it shows now
*/
(function () {
  'use strict';

  var KEYS = ['comp', 'team', 'school', 'needs', 'status'];
  var calm = window.matchMedia('(prefers-reduced-motion: reduce)');

  function make(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }

  function Board(el) {
    var self = this;
    this.el = el;
    this.area = el.querySelector('.board__rows');
    this.rows = [];
    [].forEach.call(el.querySelectorAll('.row'), function (row) { self.addRow(row); });
  }

  Board.prototype.addRow = function (el) {
    this.rows.push({ el: el, cells: KEYS.map(function (k) { return el.querySelector('.cell--' + k); }), text: ['', '', '', '', ''] });
    /* The whole row is a target, and its words can still be selected */
    el.addEventListener('click', function (e) {
      var link = el.querySelector('.row__link');
      if (!link || e.target.closest('a') || String(window.getSelection())) return;
      link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: e.ctrlKey, metaKey: e.metaKey, shiftKey: e.shiftKey }));
    });
  };

  /* More teams than rows: the board gets taller */
  Board.prototype.grow = function (n) {
    while (this.rows.length < n) {
      var copy = this.rows[0].el.cloneNode(true);
      [].forEach.call(copy.querySelectorAll('.cell'), function (c) { c.textContent = ''; });
      this.area.appendChild(copy);
      this.addRow(copy);
    }
  };

  function fill(cell, c, e) {
    cell.textContent = '';
    if (!e) return;
    if (c === 1) {
      var a = make('a', 'row__link', e.team);
      a.href = e.href;
      if (e.hint) a.appendChild(make('span', 'vh', ' ' + e.hint));
      cell.appendChild(a);
    } else if (c === 3) {
      var need = make('span', '', e.needs);
      if (e.more) need.appendChild(make('small', '', ' and ' + e.more + ' more'));
      cell.appendChild(need);
    } else if (c === 4) {
      var go = make('span', 'state state--go', e.open ? 'Join' : 'View');
      go.setAttribute('aria-hidden', 'true');
      cell.appendChild(make('span', 'state', e.status));
      cell.appendChild(go);
    } else cell.appendChild(make('span', '', c ? e.school : e.comp));
  }

  /* Show a new list. Only the words that change turn over. An empty row goes away */
  Board.prototype.show = function (entries, instantly) {
    this.grow(entries.length);
    var still = calm.matches || instantly || document.hidden;
    this.rows.forEach(function (row, r) {
      var e = entries[r] || null, text = e ? [e.comp, e.team + e.href, e.school, e.needs + (e.more || ''), e.status] : ['', '', '', '', ''];
      row.el.hidden = !e;
      row.el.classList.toggle('is-open', !!(e && e.open));
      if (e) row.el.removeAttribute('aria-hidden'); else row.el.setAttribute('aria-hidden', 'true');
      row.cells.forEach(function (cell, c) {
        if (text[c] === row.text[c]) return;
        fill(cell, c, e);
        if (!e || still) return;
        cell.style.setProperty('--d', (r * 0.045 + c * 0.05).toFixed(3) + 's');
        [].forEach.call(cell.children, function (w) {
          if (w.classList.contains('state--go')) return;
          w.classList.add('turn');
          w.addEventListener('animationend', function () { w.classList.remove('turn'); }, { once: true });
        });
      });
      row.text = text;
    });
  };

  /* ------------------------------------------------------------------ */
  /* From data/teams.js to board rows                                    */
  /* ------------------------------------------------------------------ */

  var DATA = window.ASTROLIFT_DATA, WAITLIST = document.documentElement.getAttribute('data-waitlist');

  Board.fromTeam = function (t) {
    var n = t.needs || [], team = t.boardTeam || t.team, school = t.boardSchool || t.school;
    return {
      comp: DATA.competitions[t.competition].name, team: team, school: school,
      needs: n.length ? n[0].item : 'Nothing listed yet', more: n.length > 1 ? n.length - 1 : 0,
      status: t.status || 'Live', href: t.page || 'teams.html', open: false,
      hint: t.sample ? '(sample page)' : team !== t.team || school !== t.school ? '(' + t.team + ', ' + t.school + ')' : ''
    };
  };
  Board.openSpot = function (id) {
    return { comp: DATA.competitions[id].name, team: 'Your team here', school: 'Your university', needs: 'What you need', more: 0, status: 'Open', href: WAITLIST, open: true, hint: '(join the waitlist)' };
  };

  window.AstroBoard = Board;

  /* The homepage board: real teams first, then a sample for each competition still missing, then open spots */
  function preview(size) {
    var ids = Object.keys(DATA.competitions), real = DATA.teams.filter(function (t) { return !t.sample; }).slice(0, size - 1);
    var rows = real.map(Board.fromTeam), samples = 0, i;
    ids.forEach(function (id) {
      if (rows.length >= size - 1 || real.some(function (t) { return t.competition === id; })) return;
      var sample = DATA.teams.filter(function (t) { return t.sample && t.competition === id; })[0];
      if (sample) { rows.push(Board.fromTeam(sample)); samples++; }
    });
    for (i = 0; rows.length < size; i++) rows.push(Board.openSpot(ids[i % ids.length]));
    var note = document.querySelector('[data-samples]');
    if (note && !samples) note.hidden = true;
    else if (note && real.length) note.textContent = 'Rows marked Sample are examples';
    return rows;
  }

  /* Any board marked data-preview fills itself, and its words turn over when it comes into view */
  [].slice.call(document.querySelectorAll('.board[data-preview]')).forEach(function (el) {
    var board = new Board(el), rows = preview(board.rows.length);
    if (calm.matches || !window.IntersectionObserver) { board.show(rows, true); return; }
    board.show(rows, true);
    el.classList.add('is-waiting');
    var o = new IntersectionObserver(function (e) {
      if (!e[0].isIntersecting) return;
      o.disconnect();
      el.classList.remove('is-waiting');
      board.rows.forEach(function (row) { row.text = ['', '', '', '', '']; });
      board.show(rows);
    }, { threshold: 0.2 });
    o.observe(el);
  });
})();
