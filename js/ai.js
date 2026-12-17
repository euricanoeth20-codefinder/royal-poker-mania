/* Royal Poker Mania — bot opponents. Monte-Carlo equity + simple personality model. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./engine.js'));
  else root.PokerAI = factory(root.PokerEngine);
})(typeof self !== 'undefined' ? self : this, function (Engine) {
  'use strict';
  const evaluate = Engine.evaluate;

  // Win probability (ties shared) against `opps` random hands.
  function equity(hole, board, opps, sims) {
    const known = {};
    for (const c of hole) known[c] = 1;
    for (const c of board) known[c] = 1;
    const deck = [];
    for (let c = 0; c < 52; c++) if (!known[c]) deck.push(c);
    const need = 5 - board.length;
    const k = need + 2 * opps;
    const n = deck.length;
    let win = 0;
    for (let s = 0; s < sims; s++) {
      for (let i = 0; i < k; i++) {
        const j = i + Math.floor(Math.random() * (n - i));
        const t = deck[i]; deck[i] = deck[j]; deck[j] = t;
      }
      const b = board.concat(deck.slice(0, need));
      const mine = evaluate(hole.concat(b));
      let lost = false, tied = 0;
      for (let o = 0; o < opps; o++) {
        const sc = evaluate([deck[need + 2 * o], deck[need + 2 * o + 1]].concat(b));
        if (sc > mine) { lost = true; break; }
        if (sc === mine) tied++;
      }
      if (!lost) win += 1 / (tied + 1);
    }
    return win / sims;
  }

  function decide(game, idx) {
    const p = game.players[idx];
    const L = game.legal(idx);
    const st = p.style || { tight: 0.5, aggr: 0.5, bluff: 0.2 };
    const live = game.players.filter((q) => !q.folded && !q.out).length;
    const opps = Math.max(1, live - 1);
    const eq = equity(p.hole, game.board, opps, 260) + (Math.random() - 0.5) * 0.06;
    const f = 1 / (opps + 1);
    const pot = game.pot();
    const potOdds = L.toCall / (pot + L.toCall);
    const strongTh = 0.20 + 0.95 * f - 0.05 * (st.aggr - 0.5) + 0.03 * (st.tight - 0.5);
    const canRaiseMore = game.raiseCount < 3;
    const bb = game.bb, sb = game.sb;

    function raiseTo(frac) {
      let to;
      if (game.phase === 'preflop' && game.currentBet <= bb) {
        to = Math.round(bb * (2.5 + Math.random() * 1.5));
      } else {
        to = game.currentBet + Math.max(game.minRaise, Math.round(frac * (pot + L.toCall)));
      }
      to = Math.round(to / sb) * sb;
      return { type: 'raise', amount: Math.max(L.minTo, Math.min(to, L.maxTo)) };
    }

    if (L.toCall === 0) {
      if (L.canRaise && canRaiseMore && eq > strongTh && Math.random() < 0.55 + st.aggr * 0.4) return raiseTo(0.5 + Math.random() * 0.5);
      if (L.canRaise && canRaiseMore && game.phase !== 'preflop' && eq > f * 0.6 && Math.random() < st.bluff * 0.18) return raiseTo(0.5);
      return { type: 'check' };
    }

    const margin = 0.03 + st.tight * 0.05 + (L.toCall > pot * 0.6 ? 0.05 : 0);
    if (eq > strongTh + 0.12 && L.canRaise && canRaiseMore && Math.random() < 0.3 + st.aggr * 0.5) return raiseTo(0.7 + Math.random() * 0.6);
    if (eq > potOdds + margin) return { type: 'call' };
    if (L.canRaise && canRaiseMore && L.toCall <= pot * 0.5 && eq > f * 0.6 && Math.random() < st.bluff * 0.05) return raiseTo(0.75);
    if (L.toCall <= bb && eq > potOdds * 0.7 && Math.random() < 0.25 * (1 - st.tight)) return { type: 'call' };
    return { type: 'fold' };
  }

  return { decide, equity };
});
