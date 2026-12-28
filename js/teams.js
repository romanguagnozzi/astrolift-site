/* AstroLift teams page: search, filters, board and cards. All choices live in the address. */
(function () {
  'use strict';

  var DATA = window.ASTROLIFT_DATA, IDS = Object.keys(DATA.competitions), NEEDS = ['funding', 'materials', 'parts', 'travel'];
  var WAITLIST = document.documentElement.getAttribute('data-waitlist');
  var page = document.querySelector('.teams'), boardEl = page.querySelector('.board'), cards = page.querySelector('.cards');
  var search = document.getElementById('search'), count = document.getElementById('count'), clear = document.getElementById('clear'), none = page.querySelectorAll('.js-none');
  var small = window.matchMedia('(max-width: 767px)');
  var board = new window.AstroBoard(boardEl), slots = board.rows.length;
  var state = read();

  function read() {
    var q = new URLSearchParams(location.search), c = q.get('competition'), v = q.get('view');
    return {
      competition: IDS.indexOf(c) >= 0 ? c : '',
      need: (q.get('need') || '').split(',').filter(function (n) { return NEEDS.indexOf(n) >= 0; }),
      q: (q.get('q') || '').slice(0, 60),
      view: v === 'board' || v === 'cards' ? v : ''
    };
  }
  function view() { return state.view || (small.matches ? 'cards' : 'board'); }

  /* push: a new step for the back button. Typing only updates the current one */
  function save(push) {
    var q = new URLSearchParams();
    if (state.competition) q.set('competition', state.competition);
    if (state.need.length) q.set('need', state.need.join(','));
    if (state.q) q.set('q', state.q);
    if (state.view) q.set('view', state.view);
    var s = q.toString().replace(/%2C/g, ','), url = location.pathname + (s ? '?' + s : '');
    try { history[push ? 'pushState' : 'replaceState'](null, '', url); } catch (e) { /* opened straight from a folder */ }
  }

  function matches(t) {
    if (state.competition && t.competition !== state.competition) return false;
    if (state.need.length && !(t.needs || []).some(function (n) { return state.need.indexOf(n.type) >= 0; })) return false;
    if (state.q) {
      var c = DATA.competitions[t.competition];
      var text = [t.team, t.school, c.name, c.long].concat((t.needs || []).map(function (n) { return n.item + ' ' + n.type; })).join(' ').toLowerCase();
      if (!state.q.toLowerCase().split(/\s+/).every(function (w) { return text.indexOf(w) >= 0; })) return false;
    }
    return true;
  }

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }

  function card(t, id) {
    var c = DATA.competitions[id], open = !t, box = el('li', 'card' + (open ? ' card--open' : ''));
    var pic = el('div', 'card__pic'), img = el('img');
    img.src = 'media/scenes/' + c.art + '-wide.svg';
    img.alt = '';
    img.width = 640; img.height = 320;
    img.loading = 'lazy';
    pic.appendChild(img);
    if (t && t.sample) pic.appendChild(el('span', 'tag tag--sample', 'Sample'));
    box.appendChild(pic);
    var body = el('div', 'card__body');
    body.appendChild(el('span', 'tag card__tag', c.name));
    body.appendChild(el('h2', 'card__name', t ? t.team : 'Your team here'));
    body.appendChild(el('p', '', t ? t.school : 'Your university'));
    var list = el('ul');
    (t ? t.needs.slice(0, 3) : [{ item: 'What you need', type: 'first' }, { item: 'What you need', type: 'second' }, { item: 'What you need', type: 'third' }]).forEach(function (n) {
      var li = el('li', '', n.item);
      li.appendChild(el('span', '', n.type));
      list.appendChild(li);
    });
    body.appendChild(list);
    var a = el('a', 'btn btn--small ' + (open ? 'btn--go' : 'btn--line'), open ? 'Join the waitlist' : t.sample ? 'See the sample page' : 'See the team page');
    a.href = open ? WAITLIST : t.page || 'teams.html';
    a.appendChild(el('span', 'vh', open ? ' to put your ' + c.name + ' team here' : ', ' + t.team));
    body.appendChild(a);
    box.appendChild(body);
    return box;
  }

  function draw(instantly) {
    var found = DATA.teams.filter(matches), filtered = state.need.length || state.q;
    var pool = state.competition ? [state.competition] : IDS, i;

    /* Board: matches first, then open spots until the board is full */
    var rows = found.map(window.AstroBoard.fromTeam), total = state.competition ? Math.ceil(slots / 2) : slots;
    if (!filtered) for (i = 0; rows.length < total; i++) rows.push(window.AstroBoard.openSpot(pool[i % pool.length]));

    /* Cards: the same teams, then one row of open spots */
    cards.textContent = '';
    found.forEach(function (t) { cards.appendChild(card(t, t.competition)); });
    if (!filtered) for (i = 0; i < (pool.length === 1 ? 3 : 4); i++) cards.appendChild(card(null, pool[i % pool.length]));

    var isBoard = view() === 'board';
    boardEl.hidden = !isBoard;
    cards.hidden = isBoard;
    if (isBoard) board.show(rows, instantly);
    [].forEach.call(none, function (n) { n.hidden = found.length > 0 || !filtered; });

    var samples = found.filter(function (t) { return t.sample; }).length, real = found.length - samples, words = [];
    if (real) words.push(real + (real === 1 ? ' team' : ' teams'));
    if (samples) words.push(samples + ' sample ' + (samples === 1 ? 'team' : 'teams'));
    if (!found.length && !filtered) count.textContent = 'No ' + (state.competition ? DATA.competitions[state.competition].name + ' ' : '') + 'teams yet. Every spot is open.';
    else count.textContent = !found.length ? 'No teams match.' : words.join(' and ') + (filtered ? (found.length === 1 ? ' matches.' : ' match.') : rows.length > found.length ? ' shown. Every other spot is open.' : ' shown.');

    page.querySelectorAll('[data-competition]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.competition === state.competition)); });
    page.querySelectorAll('[data-need]').forEach(function (b) { b.setAttribute('aria-pressed', String(state.need.indexOf(b.dataset.need) >= 0)); });
    page.querySelectorAll('[data-view]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.view === view())); });
    if (search.value !== state.q) search.value = state.q;
    clear.hidden = !(state.competition || filtered);
  }

  page.addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    if ('competition' in b.dataset) state.competition = b.dataset.competition;
    else if (b.dataset.need) {
      var i = state.need.indexOf(b.dataset.need);
      if (i >= 0) state.need.splice(i, 1); else state.need = NEEDS.filter(function (n) { return n === b.dataset.need || state.need.indexOf(n) >= 0; });
    } else if (b.dataset.view) state.view = b.dataset.view;
    else if (b.classList.contains('js-clear')) { state.competition = ''; state.need = []; state.q = ''; if (b === clear || !b.offsetParent) search.focus(); }
    else return;
    save(true);
    draw();
    if (b.classList.contains('js-clear')) search.focus({ preventScroll: true });
  });

  var typing = 0;
  search.addEventListener('input', function () {
    clearTimeout(typing);
    typing = setTimeout(function () { state.q = search.value.trim().slice(0, 60); save(false); draw(); }, 180);
  });
  page.querySelector('form').addEventListener('submit', function (e) { e.preventDefault(); });
  window.addEventListener('popstate', function () { state = read(); draw(); });
  small.addEventListener('change', function () { if (!state.view) draw(true); });

  if (view() === 'cards') { draw(true); } else {
    boardEl.hidden = false;
    cards.hidden = true;
    window.AstroBoard.ready().then(function () { draw(); });
  }
})();
