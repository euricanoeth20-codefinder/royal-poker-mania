/* Royal Poker Mania — table UI. Wires the engine + bots to the DOM. */
(function () {
  'use strict';
  var E = window.PokerEngine, AI = window.PokerAI;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var fmt = function (n) { return Math.round(n).toLocaleString('en-US'); };
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };

  var BOTS = [
    { name: 'Sipho',  style: { tight: 0.8, aggr: 0.3,  bluff: 0.1 } },   // careful
    { name: 'Thandi', style: { tight: 0.4, aggr: 0.85, bluff: 0.5 } },   // aggressive
    { name: 'Pieter', style: { tight: 0.2, aggr: 0.5,  bluff: 0.3 } },   // loose
    { name: 'Lerato', style: { tight: 0.5, aggr: 0.55, bluff: 0.25 } }   // balanced
  ];
  var STREET_NAMES = { preflop: 'Pre-flop', flop: 'Flop', turn: 'Turn', river: 'River', showdown: 'Showdown' };

  var game = null, cfg = { name: 'Player', sb: 10, bb: 20, stack: 2000 };
  var timers = [], logLines = [], raiseOpen = false, humanTurn = false;
  var seatEls = [], betEls = [];

  function later(fn, ms) { var t = setTimeout(fn, ms); timers.push(t); return t; }
  function clearTimers() { timers.forEach(clearTimeout); timers = []; }
  function store(get, val) {
    try { if (get) return JSON.parse(localStorage.getItem('rpm.v1') || '{}'); localStorage.setItem('rpm.v1', JSON.stringify(val)); } catch (e) {}
    return {};
  }

  // ---------------------------------------------------------------- setup
  document.addEventListener('splash:done', function () { openSetup(); });

  function openSetup() {
    clearTimers();
    var saved = store(true);
    $('#nameInput').value = saved.name || '';
    if (saved.blinds) $('#blindsSel').value = saved.blinds;
    if (saved.stack) $('#stackSel').value = saved.stack;
    $('#setup').hidden = false;
    setTimeout(function () { try { $('#nameInput').focus(); } catch (e) {} }, 60);
  }

  $('#setupForm').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var bl = $('#blindsSel').value.split(',').map(Number);
    cfg = { name: $('#nameInput').value.trim().slice(0, 14) || 'Player', sb: bl[0], bb: bl[1], stack: Number($('#stackSel').value) };
    store(false, { name: cfg.name, blinds: $('#blindsSel').value, stack: String(cfg.stack) });
    $('#setup').hidden = true;
    newGame();
  });

  $('#btnLeave').addEventListener('click', function () { clearTimers(); openSetup(); });

  // ---------------------------------------------------------------- game lifecycle
  function newGame() {
    clearTimers();
    logLines = [];
    var players = [{ name: cfg.name, human: true, stack: cfg.stack }];
    BOTS.forEach(function (b) { players.push({ name: b.name, style: b.style, stack: cfg.stack }); });
    game = new E.Game({ sb: cfg.sb, bb: cfg.bb, players: players });
    game.on(onEvent);
    buildTable();
    startHand();
  }

  function startHand() {
    clearTimers();
    // rivals who went bust re-buy so the table stays full
    game.players.forEach(function (p, i) {
      if (!p.human && p.stack <= 0) { p.stack = cfg.stack; addLog(p.name + ' re-buys for ' + fmt(cfg.stack)); }
    });
    $('#result').hidden = true;
    $('#controls').hidden = false;
    closeRaise();
    clearBubbles();
    // wipe last hand's cards from the DOM (keys are reset so the new deal animates in)
    seatEls.forEach(function (s) { s.hole.innerHTML = ''; s.hole.dataset.key = ''; s.hole.dataset.cnt = '0'; });
    $('#board').innerHTML = ''; $('#board').dataset.key = 'reset'; $('#board').dataset.cnt = '0';
    if (!game.startHand()) return;
    addLog('— Hand #' + game.handNo + ' —', true);
    tick();
  }

  function onEvent(type, d) {
    var p;
    if (type === 'hand-start') {
      addLog(game.players[d.sb].name + ' posts SB ' + fmt(game.sb) + ', ' + game.players[d.bb].name + ' posts BB ' + fmt(game.bb));
    } else if (type === 'action') {
      p = game.players[d.i];
      var txt = { fold: 'Fold', check: 'Check', call: d.allIn ? 'All-in ' + fmt(d.amount) : 'Call ' + fmt(d.amount), bet: d.allIn ? 'All-in ' + fmt(d.amount) : 'Bet ' + fmt(d.amount), raise: d.allIn ? 'All-in ' + fmt(d.amount) : 'Raise to ' + fmt(d.amount) }[d.type];
      bubble(d.i, txt, d.allIn ? 'allin' : d.type);
      addLog(p.name + ': ' + txt.toLowerCase());
    } else if (type === 'street') {
      clearBubbles();
      addLog('[' + STREET_NAMES[d.phase] + '] ' + game.board.map(cardText).join(' '));
    }
  }

  function cardText(c) { return E.rankLabel(c) + E.suitChar(c); }
  function addLog(t, head) { logLines.push({ t: t, head: !!head }); if (logLines.length > 400) logLines.shift(); }

  // ---------------------------------------------------------------- main loop
  function tick() {
    clearTimers();
    render();
    humanTurn = false;
    if (game.phase === 'showdown') { later(showResult, game.result.showdown ? 900 : 350); return; }
    if (game.toAct === -1) { later(function () { game.continueRun(); tick(); }, 1100); return; }
    var p = game.players[game.toAct];
    if (p.human) { humanTurn = true; renderControls(); return; }
    later(function () {
      var a = AI.decide(game, game.toAct);
      game.act(a.type, a.amount);
      tick();
    }, 650 + Math.random() * 850);
  }

  // ---------------------------------------------------------------- rendering
  function buildTable() {
    var host = $('#seats');
    host.innerHTML = '';
    seatEls = []; betEls = [];
    game.players.forEach(function (p, i) {
      var seat = document.createElement('div');
      seat.className = 'seat s' + i + (p.human ? ' me' : '');
      seat.innerHTML =
        '<div class="hole"></div>' +
        '<div class="plate"><div class="avatar">' + esc(p.name.charAt(0).toUpperCase()) + '</div>' +
        '<div class="who"><span class="nm">' + esc(p.name) + '</span><span class="st mono">0</span></div></div>';
      host.appendChild(seat);
      var bet = document.createElement('div');
      bet.className = 'bet b' + i; bet.hidden = true;
      host.appendChild(bet);
      seatEls.push({ el: seat, hole: $('.hole', seat), plate: $('.plate', seat), stack: $('.st', seat), name: $('.nm', seat) });
      betEls.push(bet);
    });
  }

  function cardHTML(c, mode) {
    if (mode === 'back') return '<div class="card back"></div>';
    var r = E.rankLabel(c), s = E.suitChar(c);
    return '<div class="card face' + (E.isRed(c) ? ' red' : '') + '" data-c="' + c + '"><b>' + r + '</b><i>' + s + '</i><em>' + s + '</em></div>';
  }
  // rebuild a card row only when its content changes; animate only the new cards
  function setCards(el, key, htmls, animClass, from) {
    if (el.dataset.key === key) return;
    var prev = Number(el.dataset.cnt || 0);
    el.innerHTML = htmls.join('');
    $$('.card', el).forEach(function (c, i) { if (i >= (from === undefined ? prev : from)) c.classList.add(animClass); });
    el.dataset.key = key; el.dataset.cnt = htmls.length;
  }

  function render() {
    var g = game, res = g.result, showAll = res && res.showdown;
    $('#potAmt').textContent = fmt(g.phase === 'showdown' ? (res ? res.paid : 0) : g.pot());
    $('#handNo').textContent = 'Hand #' + g.handNo;
    $('#street').textContent = g.phase === 'showdown' ? '' : STREET_NAMES[g.phase] || '';

    // board
    var bk = g.board.length ? g.board.join(',') : 'empty';
    var boardHTML = g.board.map(function (c) { return cardHTML(c); });
    setCards($('#board'), bk, boardHTML, 'new');

    g.players.forEach(function (p, i) {
      var s = seatEls[i];
      s.stack.textContent = fmt(p.stack);
      s.el.classList.toggle('folded', p.folded && !p.out);
      s.el.classList.toggle('out', p.out);
      s.el.classList.toggle('active', g.toAct === i && g.phase !== 'showdown');
      s.el.classList.toggle('win', !!(res && res.won[i]));
      // dealer button
      var d = $('.dbtn', s.plate);
      if (g.dealer === i && !p.out) { if (!d) { d = document.createElement('span'); d.className = 'dbtn'; d.textContent = 'D'; s.plate.appendChild(d); } }
      else if (d) d.remove();
      // hole cards
      if (p.out || !p.hole.length) { setCards(s.hole, 'none', [], 'new'); }
      else {
        var reveal = p.human || (showAll && !p.folded);
        var key = p.hole.join(',') + (reveal ? 'F' : 'B') + (p.folded && !p.human ? 'x' : '');
        var h = p.hole.map(function (c) { return cardHTML(c, reveal ? 'face' : 'back'); });
        var prevKey = s.hole.dataset.key || '';
        var flipping = prevKey && prevKey.charAt(prevKey.length - 1) !== 'F' && reveal;
        setCards(s.hole, key, h, flipping ? 'flip' : 'new', flipping ? 0 : undefined);
        s.hole.classList.toggle('shown', reveal && !p.human);
      }
      // bets
      var b = betEls[i];
      if (p.bet > 0 && g.phase !== 'showdown') { b.hidden = false; b.textContent = fmt(p.bet); } else b.hidden = true;
    });

    // label each winner's hand at showdown
    if (res && res.showdown) {
      Object.keys(res.won).map(Number).forEach(function (i) {
        var h = res.hands[i];
        if (!h) return;
        var hn = $('.handname', seatEls[i].el);
        if (!hn) { hn = document.createElement('div'); hn.className = 'handname'; seatEls[i].el.appendChild(hn); }
        hn.textContent = h.name;
      });
    } else {
      $$('.handname').forEach(function (n) { n.remove(); });
    }
  }

  function bubble(i, text, cls) {
    var seat = seatEls[i].el;
    var old = $('.bubble', seat); if (old) old.remove();
    var b = document.createElement('div');
    b.className = 'bubble ' + (cls || '');
    b.textContent = text;
    seat.appendChild(b);
    setTimeout(function () { if (b.parentNode) b.remove(); }, 2300);
  }
  function clearBubbles() { $$('.bubble').forEach(function (b) { b.remove(); }); }

  // ---------------------------------------------------------------- human controls
  var bFold = $('#bFold'), bCall = $('#bCall'), bRaise = $('#bRaise');
  var range = $('#raiseRange'), out = $('#raiseOut');

  function renderControls() {
    var g = game, L = g.legal(0);
    bFold.disabled = false;
    bCall.disabled = false;
    bCall.textContent = L.toCall === 0 ? 'Check' : (L.callAmt >= g.players[0].stack ? 'Call all-in ' + fmt(L.callAmt) : 'Call ' + fmt(L.callAmt));
    bRaise.disabled = !L.canRaise;
    bRaise.textContent = L.canRaise ? (g.currentBet === 0 ? 'Bet' : 'Raise') : 'Raise';
    bRaise.classList.toggle('armed', raiseOpen);
    if (raiseOpen) setupRaise(L);
  }
  function disableControls() { bFold.disabled = bCall.disabled = bRaise.disabled = true; closeRaise(); }

  function setupRaise(L) {
    var keep = Number(range.value);
    range.min = L.minTo; range.max = L.maxTo; range.step = 1;
    if (!(keep >= L.minTo && keep <= L.maxTo)) keep = Math.min(L.maxTo, Math.max(L.minTo, game.currentBet + Math.round((L.pot + L.toCall) * 0.5)));
    range.value = keep;
    updateRaiseOut();
  }
  function updateRaiseOut() {
    var v = Number(range.value), max = Number(range.max);
    out.textContent = fmt(v);
    bRaise.textContent = v >= max ? 'All-in ' + fmt(v) : (game.currentBet === 0 ? 'Bet ' : 'Raise to ') + fmt(v);
  }
  function closeRaise() { raiseOpen = false; $('#raisePanel').hidden = true; bRaise.classList.remove('armed'); }

  range.addEventListener('input', updateRaiseOut);
  $$('#raisePanel .presets button').forEach(function (b) {
    b.addEventListener('click', function () {
      var L = game.legal(0), p = b.dataset.p, v;
      if (p === 'min') v = L.minTo;
      else if (p === 'max') v = L.maxTo;
      else v = game.currentBet + Math.round(parseFloat(p) * (L.pot + L.toCall));
      v = Math.round(v / game.sb) * game.sb;
      range.value = Math.max(L.minTo, Math.min(L.maxTo, v));
      updateRaiseOut();
    });
  });

  function humanAct(type, amount) {
    if (!humanTurn) return;
    humanTurn = false;
    disableControls();
    game.act(type, amount);
    tick();
  }
  bFold.addEventListener('click', function () { humanAct('fold'); });
  bCall.addEventListener('click', function () { humanAct(game.legal(0).toCall ? 'call' : 'check'); });
  bRaise.addEventListener('click', function () {
    if (!humanTurn) return;
    if (!raiseOpen) { raiseOpen = true; $('#raisePanel').hidden = false; renderControls(); return; }
    humanAct('raise', Number(range.value));
  });
  document.addEventListener('keydown', function (e) {
    if (!humanTurn || e.target.tagName === 'INPUT' && e.target.type !== 'range' || e.target.tagName === 'SELECT') return;
    if (!$('#setup').hidden || !$('#logModal').hidden || !$('#helpModal').hidden) return;
    var k = e.key.toLowerCase();
    if (k === 'f') humanAct('fold');
    else if (k === 'c') humanAct(game.legal(0).toCall ? 'call' : 'check');
    else if (k === 'r') bRaise.click();
    else if (k === 'escape') { closeRaise(); renderControls(); }
  });

  // ---------------------------------------------------------------- results
  function names(ids) {
    var n = ids.map(function (i) { return i === 0 ? 'You' : game.players[i].name; });
    return n.length < 2 ? n[0] : n.slice(0, -1).join(', ') + ' and ' + n[n.length - 1];
  }

  function showResult() {
    render();
    var r = game.result, g = game;
    var ids = Object.keys(r.won).map(Number);
    var me = g.players[0];
    var iWon = !!r.won[0];
    var title, sub = '';
    var biggest = ids.slice().sort(function (a, b) { return r.won[b] - r.won[a]; });
    if (ids.length === 1) {
      var w = ids[0], amt = fmt(r.won[w]);
      title = (w === 0 ? 'You win ' : g.players[w].name + ' wins ') + amt;
      sub = r.showdown ? (r.hands[w] ? r.hands[w].name : '') : 'Everyone else folded';
    } else {
      title = (iWon ? 'You split the pot' : names(biggest) + ' split the pot');
      sub = r.showdown && r.hands[biggest[0]] ? r.hands[biggest[0]].name + (iWon ? ' · you take ' + fmt(r.won[0]) : '') : '';
    }
    $('#resultTitle').textContent = title;
    $('#resultTitle').classList.toggle('lose', !iWon);
    $('#resultSub').textContent = sub;
    addLog('→ ' + title + (sub ? ' (' + sub + ')' : ''));

    var actions = $('#resultActions');
    actions.innerHTML = '';
    var alive = g.players.filter(function (p) { return p.stack > 0; });
    var btn = document.createElement('button');
    btn.className = 'btn-enter';
    if (me.stack <= 0) {
      $('#resultTitle').textContent = 'You\'re out of chips';
      $('#resultSub').textContent = title;
      btn.innerHTML = '<span class="lbl">Re-buy ' + fmt(cfg.stack) + '</span>';
      btn.onclick = function () { me.stack = cfg.stack; addLog('You re-buy for ' + fmt(cfg.stack)); startHand(); };
    } else if (alive.length < 2) {
      $('#resultTitle').textContent = 'You cleared the table';
      btn.innerHTML = '<span class="lbl">New game</span>';
      btn.onclick = newGame;
    } else {
      btn.innerHTML = '<span class="lbl">Next hand</span>';
      btn.onclick = startHand;
    }
    actions.appendChild(btn);
    $('#controls').hidden = true;
    $('#result').hidden = false;
    try { btn.focus({ preventScroll: true }); } catch (e) {}
  }

  // ---------------------------------------------------------------- modals
  function openModal(id) { $(id).hidden = false; }
  $$('[data-close]').forEach(function (b) { b.addEventListener('click', function () { b.closest('.modal').hidden = true; }); });
  $$('.modal').forEach(function (m) { m.addEventListener('click', function (e) { if (e.target === m && m.id !== 'setup') m.hidden = true; }); });
  $('#btnHelp').addEventListener('click', function () { openModal('#helpModal'); });
  $('#btnLog').addEventListener('click', function () {
    var ol = $('#logList');
    ol.innerHTML = logLines.slice(-80).map(function (l) { return '<li class="' + (l.head ? 'hd' : '') + '">' + esc(l.t) + '</li>'; }).join('');
    openModal('#logModal');
    ol.scrollTop = ol.scrollHeight;
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') $$('.modal').forEach(function (m) { if (m.id !== 'setup') m.hidden = true; });
  });

  // handy hook for automated checks
  window.__rpm = { get game() { return game; }, newGame: newGame };
})();
