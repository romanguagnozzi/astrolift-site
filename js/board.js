/*
  AstroLift launch board.

  The words are real text in the page: you can select them, search engines read them,
  and screen readers get a normal table. The flipping letters are drawn on a canvas on
  top, only while something is moving, and are hidden from assistive technology.

    var board = new AstroBoard(element);
    board.show(entries);            // flips from whatever it shows now
*/
(function () {
  'use strict';

  var DRUM = ' ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789+-/&.,\'\u2014';
  var KEYS = ['comp', 'team', 'school', 'needs', 'status'];
  var ROW_TIME = 600, BOARD_TIME = 1200;      // a row settles in 0.6 s, the whole board in 1.2 s
  var COLORS = { white: '#FFFFFF', sky: '#CFE0EE', orange: '#F08A5D' };
  var calm = window.matchMedia('(prefers-reduced-motion: reduce)');

  function fit(text, n) {
    var s = String(text || '').toUpperCase();
    if (s.length > n) s = s.slice(0, n - 1) + '.';
    while (s.length < n) s += ' ';
    return s;
  }

  function Board(el) {
    var self = this;
    this.el = el;
    this.area = el.querySelector('.board__rows');
    this.rows = [];
    this.canvas = document.createElement('canvas');
    this.canvas.setAttribute('aria-hidden', 'true');
    this.ctx = this.canvas.getContext('2d');
    this.live = {};
    this.glyphs = {};
    this.probe = document.createElement('i');
    this.probe.style.cssText = 'position:absolute;visibility:hidden;width:var(--tw);height:var(--th);font-size:var(--fs)';
    el.querySelector('.board__in').appendChild(this.probe);
    this.tick = function (now) { self.frame(now); };
    window.addEventListener('resize', function () { self.settle(); });

    [].forEach.call(el.querySelectorAll('.row'), function (row) { self.addRow(row); });
  }

  Board.prototype.addRow = function (el) {
    var self = this, r = this.rows.length;
    var row = { el: el, cells: KEYS.map(function (k) { return el.querySelector('.cell--' + k + ' .flaps'); }), text: ['', '', '', '', ''], entry: null };
    this.rows.push(row);

    /* Pointing at a row flips its status to what a click does */
    function hint(on) {
      if (!row.entry || calm.matches || self.covered) return;
      var word = row.entry.open ? 'JOIN' : 'VIEW', now = row.entry.status;
      self.flipCell(r, 4, on ? now : word, on ? word : now, on);
    }
    el.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') hint(true); });
    el.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') hint(false); });
    /* The whole row is a target, and its words can still be selected */
    el.addEventListener('click', function (e) {
      var link = el.querySelector('.row__link');
      if (!link || e.target.closest('a') || String(window.getSelection())) return;
      link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: e.ctrlKey, metaKey: e.metaKey, shiftKey: e.shiftKey }));
    });
    el.addEventListener('focusin', function () { hint(true); });
    el.addEventListener('focusout', function () { hint(false); });
  };

  /* More teams than rows: the board gets taller */
  Board.prototype.grow = function (n) {
    while (this.rows.length < n) {
      var copy = this.rows[0].el.cloneNode(true);
      [].forEach.call(copy.querySelectorAll('.flaps'), function (f) { f.textContent = ''; });
      this.area.appendChild(copy);
      this.addRow(copy);
    }
  };

  /* Write the words into the page */
  Board.prototype.write = function (entries) {
    this.rows.forEach(function (row, r) {
      var e = entries[r] || null, el = row.el;
      row.entry = e;
      row.text = e ? [e.comp, e.team, e.school, e.needs, e.status] : ['', '', '', '', ''];
      el.classList.toggle('is-open', !!(e && e.open));
      if (e) el.removeAttribute('aria-hidden'); else el.setAttribute('aria-hidden', 'true');
      row.cells.forEach(function (cell, c) {
        cell.textContent = '';
        if (!e) return;
        if (c === 1) {
          var a = document.createElement('a');
          a.className = 'row__link';
          a.href = e.href;
          a.textContent = row.text[1];
          if (e.hint) { var h = document.createElement('span'); h.className = 'vh'; h.textContent = ' ' + e.hint; a.appendChild(h); }
          cell.appendChild(a);
        } else if (row.text[c] === '\u2014') {
          var dash = document.createElement('span'), say = document.createElement('span');
          dash.setAttribute('aria-hidden', 'true');
          dash.textContent = '\u2014';
          say.className = 'vh';
          say.textContent = 'Nothing listed yet';
          cell.appendChild(dash);
          cell.appendChild(say);
        } else cell.textContent = row.text[c];
      });
    });
  };

  Board.prototype.measure = function () {
    var p = this.probe.getBoundingClientRect(), a = this.area.getBoundingClientRect();
    this.tw = p.width;
    this.th = p.height;
    this.fs = parseFloat(getComputedStyle(this.probe).fontSize);
    this.ratio = Math.min(window.devicePixelRatio || 1, 2);
    var w = Math.round(a.width * this.ratio), h = Math.round(a.height * this.ratio);
    if (this.canvas.width !== w || this.canvas.height !== h || this.size !== this.tw) {
      this.canvas.width = w;
      this.canvas.height = h;
      this.canvas.style.width = a.width + 'px';
      this.canvas.style.height = a.height + 'px';
      this.glyphs = {};
      this.size = this.tw;
    }
    this.origin = a;
  };

  Board.prototype.place = function (r, c) {
    var b = this.rows[r].cells[c].getBoundingClientRect();
    return { x: b.left - this.origin.left, y: b.top - this.origin.top, n: Math.round(b.width / this.tw) };
  };

  function tone(row, c) { return c < 2 ? 'white' : c === 4 && row.entry && row.entry.open ? 'orange' : 'sky'; }

  /* The run of letters between two characters, like a real drum: short, always forward */
  function run(a, b, most) {
    var from = Math.max(0, DRUM.indexOf(a)), to = Math.max(0, DRUM.indexOf(b)), out = [a], i;
    var far = (to - from + DRUM.length) % DRUM.length, n = Math.min(far, most);
    for (i = n - 1; i >= 0; i--) out.push(DRUM[(to - i + DRUM.length) % DRUM.length]);
    return out;
  }

  Board.prototype.flipCell = function (r, c, from, to, hold) {
    if (!this.live.count) this.measure();
    var p = this.place(r, c), a = fit(from, p.n), b = fit(to, p.n), now = performance.now(), color = tone(this.rows[r], c);
    for (var i = 0; i < p.n; i++) {
      var id = r + '.' + c + '.' + i, old = this.live[id];
      if (old) a = a.slice(0, i) + old.seq[Math.min(old.seq.length - 1, Math.max(0, Math.floor((now - old.start) / old.step)))] + a.slice(i + 1);
      if (a[i] === b[i] && !hold && !old) continue;
      this.live[id] = { x: p.x + i * this.tw, y: p.y, color: color, seq: run(a[i], b[i], 3), start: now + i * 14, step: 62, hold: hold };
    }
    this.start();
  };

  /* Show a new list. Letters that change flip from the old one to the new one */
  Board.prototype.show = function (entries, instantly) {
    this.grow(entries.length);
    var self = this, before = this.rows.map(function (row) { return row.text.slice(); });
    if (this.covered) before = before.map(function () { return ['', '', '', '', '']; });
    this.write(entries);
    if (calm.matches || instantly || document.hidden) { this.settle(); return; }
    this.measure();
    this.live = {};
    this.covered = false;
    var now = performance.now(), used = this.rows.length, gap = used > 1 ? Math.min(70, (BOARD_TIME - ROW_TIME) / (used - 1)) : 0;
    this.rows.forEach(function (row, r) {
      for (var c = 0; c < 5; c++) {
        var p = self.place(r, c), a = fit(before[r][c], p.n), b = fit(row.text[c], p.n), color = tone(row, c);
        for (var i = 0; i < p.n; i++) {
          if (a[i] === b[i]) continue;
          var step = 58 + Math.random() * 14, seq = run(a[i], b[i], b[i] === ' ' ? 2 : 3 + Math.floor(Math.random() * 4));
          var wait = Math.random() * Math.max(0, ROW_TIME - step * (seq.length - 1) - 10);
          self.live[r + '.' + c + '.' + i] = { x: p.x + i * self.tw, y: p.y, color: color, seq: seq, start: now + r * gap + wait, step: step, hold: false };
        }
      }
    });
    this.start();
  };

  /* Put the words in the page now, but keep the flaps blank until show() is called */
  Board.prototype.cover = function (entries) {
    this.write(entries);
    if (calm.matches) return;
    this.measure();
    this.covered = true;
    this.area.appendChild(this.canvas);
    var self = this;
    this.live = {};
    this.rows.forEach(function (row, r) {
      for (var c = 0; c < 5; c++) {
        var p = self.place(r, c), b = fit(row.text[c], p.n);
        for (var i = 0; i < p.n; i++) if (b[i] !== ' ') self.live[r + '.' + c + '.' + i] = { x: p.x + i * self.tw, y: p.y, color: 'white', seq: [' '], start: 0, step: 1, hold: true };
      }
    });
    this.frame(performance.now(), true);
  };

  Board.prototype.settle = function () {
    this.live = {};
    this.moving = false;
    if (this.covered) { var e = this.rows.map(function (r) { return r.entry; }); this.covered = false; this.cover(e.filter(Boolean)); return; }
    if (this.canvas.parentNode) this.canvas.parentNode.removeChild(this.canvas);
  };

  Board.prototype.start = function () {
    if (!this.canvas.parentNode) this.area.appendChild(this.canvas);
    if (!this.moving) { this.moving = true; requestAnimationFrame(this.tick); }
  };

  /* One letter tile, drawn once and reused */
  Board.prototype.glyph = function (ch, color) {
    var id = ch + color, g = this.glyphs[id];
    if (g) return g;
    var k = this.ratio, w = Math.max(1, Math.round(this.tw * k)), h = Math.max(2, Math.round(this.th * k)), x;
    g = document.createElement('canvas');
    g.width = w;
    g.height = h;
    x = g.getContext('2d');
    var r = Math.max(1, w * 0.1), pad = w * 0.03;
    x.fillStyle = '#091728';
    x.fillRect(0, 0, w, h);
    x.beginPath();
    x.moveTo(pad + r, 0); x.arcTo(w - pad, 0, w - pad, h, r); x.arcTo(w - pad, h, pad, h, r); x.arcTo(pad, h, pad, 0, r); x.arcTo(pad, 0, w - pad, 0, r);
    x.save();
    x.clip();
    x.fillStyle = '#1A3350'; x.fillRect(0, 0, w, h / 2);
    x.fillStyle = '#122741'; x.fillRect(0, h / 2, w, h / 2);
    x.restore();
    if (ch !== ' ') {
      var fs = this.fs * k;
      x.fillStyle = COLORS[color];
      x.font = '700 ' + fs + 'px "B612 Mono", monospace';
      x.textBaseline = 'alphabetic';
      x.fillText(ch, this.tw * k * 0.11, (h - fs * 1.215) / 2 + fs * 0.965);
    }
    this.glyphs[id] = g;
    return g;
  };

  Board.prototype.frame = function (now, once) {
    if (!this.moving && !once) return;
    var x = this.ctx, k = this.ratio, busy = false, id, W = Math.round(this.tw * k), H = Math.round(this.th * k), half = Math.round(H / 2);
    x.clearRect(0, 0, this.canvas.width, this.canvas.height);
    for (id in this.live) {
      var c = this.live[id], t = (now - c.start) / c.step, last = c.seq.length - 1, X = Math.round(c.x * k), Y = Math.round(c.y * k);
      if (t >= last) {
        if (!c.hold) { delete this.live[id]; continue; }
        this.tile(x, this.glyph(c.seq[last], c.color), X, Y, W, H);
        continue;
      }
      busy = true;
      if (t < 0) { this.tile(x, this.glyph(c.seq[0], c.color), X, Y, W, H); continue; }
      var i = Math.floor(t), p = t - i, A = this.glyph(c.seq[i], c.color), B = this.glyph(c.seq[i + 1], c.color), s;
      /* next letter waits behind the top half, old letter stays on the bottom half */
      x.drawImage(B, 0, 0, W, half, X, Y, W, half);
      x.drawImage(A, 0, half, W, H - half, X, Y + half, W, H - half);
      if (p < 0.5) {
        s = Math.cos(p * Math.PI);
        x.drawImage(A, 0, 0, W, half, X, Y + half * (1 - s), W, half * s);
        x.fillStyle = 'rgba(9,23,40,' + (0.6 * (1 - s)).toFixed(3) + ')';
        x.fillRect(X, Y + half * (1 - s), W, half * s);
      } else {
        s = -Math.cos(p * Math.PI);
        x.fillStyle = 'rgba(9,23,40,' + (0.4 * (1 - s)).toFixed(3) + ')';
        x.fillRect(X, Y + half, W, H - half);
        x.drawImage(B, 0, half, W, H - half, X, Y + half, W, (H - half) * s);
        x.fillStyle = 'rgba(9,23,40,' + (0.45 * (1 - s)).toFixed(3) + ')';
        x.fillRect(X, Y + half, W, (H - half) * s);
      }
      x.fillStyle = 'rgba(9,23,40,0.5)';
      x.fillRect(X, Y + half - Math.max(1, k) / 2, W, Math.max(1, k));
    }
    if (once) return;
    if (busy) requestAnimationFrame(this.tick);
    else {
      this.moving = false;
      if (!Object.keys(this.live).length && this.canvas.parentNode) this.canvas.parentNode.removeChild(this.canvas);
    }
  };

  Board.prototype.tile = function (x, g, X, Y, W, H) {
    x.drawImage(g, X, Y);
    x.fillStyle = 'rgba(9,23,40,0.5)';
    x.fillRect(X, Y + Math.round(H / 2) - Math.max(1, this.ratio) / 2, W, Math.max(1, this.ratio));
  };

  /* ------------------------------------------------------------------ */
  /* From data/teams.js to board rows                                    */
  /* ------------------------------------------------------------------ */

  var DATA = window.ASTROLIFT_DATA, WAITLIST = document.documentElement.getAttribute('data-waitlist');

  /* Shortens words that will not fit on the flaps, without cutting one in half */
  function shorten(text, letters) {
    if (text.length > letters) text = text.replace(/\bUniversity\b/g, 'Univ').replace(/\bInstitute\b/g, 'Inst').replace(/\bTechnology\b/g, 'Tech');
    if (text.length <= letters) return text;
    var short = text.slice(0, letters + 1).replace(/\s+\S*$/, '').replace(/(\s+(of|the|and|at|for|&))+$/i, '');
    return short.length <= letters ? short : text.slice(0, letters);
  }
  Board.fromTeam = function (t) {
    var c = DATA.competitions[t.competition], n = t.needs || [], need = n.length ? shorten(n[0].item, 16) : '\u2014', more = n.length > 1 ? ' +' + (n.length - 1) : '';
    var team = shorten(t.boardTeam || t.team, 19), school = shorten(t.boardSchool || t.school, 19);
    return {
      comp: c.name, team: team, school: school,
      needs: need.length + more.length <= 16 ? need + more : need,
      status: t.status || 'Live', href: t.page || 'teams.html', open: false,
      hint: t.sample ? '(sample page)' : team !== t.team || school !== t.school ? '(' + t.team + ', ' + t.school + ')' : ''
    };
  };
  Board.openSpot = function (id) {
    return { comp: DATA.competitions[id].name, team: 'Your team here', school: 'Your university', needs: '\u2014', status: 'Open', href: WAITLIST, open: true, hint: '(join the waitlist)' };
  };
  /* Wait for the board font, but never for long */
  Board.ready = function () {
    var font = document.fonts ? document.fonts.load('700 20px "B612 Mono"') : Promise.resolve();
    return Promise.race([font, new Promise(function (go) { setTimeout(go, 900); })]).catch(function () {});
  };

  window.AstroBoard = Board;

  /* The four teams on the homepage: real teams first, then a sample for each competition still missing */
  function preview() {
    var four = DATA.teams.filter(function (t) { return !t.sample; }).slice(0, 4), real = four.length;
    var rows = four.map(Board.fromTeam);
    Object.keys(DATA.competitions).forEach(function (id) {
      if (rows.length > 3 || four.some(function (t) { return t.competition === id; })) return;
      var sample = DATA.teams.filter(function (t) { return t.sample && t.competition === id; })[0];
      rows.push(sample ? Board.fromTeam(sample) : Board.openSpot(id));
    });
    var note = document.querySelector('[data-samples]');
    if (note && !rows.some(function (r) { return r.hint === '(sample page)'; })) note.textContent = '';
    else if (note && real) note.textContent = 'Rows marked Sample are examples until more teams join.';
    return rows;
  }

  /* Any board marked data-preview fills itself when it comes into view */
  [].slice.call(document.querySelectorAll('.board[data-preview]')).forEach(function (el) {
    var board = new Board(el), rows = preview();
    board.write(rows);
    if (calm.matches || !window.IntersectionObserver) return;
    /* Blank the flaps shortly before they come into view, then let them flip */
    function when(options, go) {
      var o = new IntersectionObserver(function (e) { if (e[0].isIntersecting) { o.disconnect(); go(); } }, options);
      o.observe(el);
    }
    when({ rootMargin: '700px 0px' }, function () {
      Board.ready().then(function () {
        board.cover(rows);
        when({ threshold: 0.45 }, function () { board.show(rows); });
      });
    });
  });
})();
