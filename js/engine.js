/* Royal Poker Mania — Texas Hold'em engine (play-money). Pure logic, no DOM. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PokerEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Cards are integers 0..51: rank = id % 13 + 2 (2..14), suit = floor(id / 13)
  const SUITS = ['♠', '♥', '♦', '♣'];
  const RANK_LABELS = { 2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9', 10: '10', 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
  const RANK_SINGULAR = { 2: 'Two', 3: 'Three', 4: 'Four', 5: 'Five', 6: 'Six', 7: 'Seven', 8: 'Eight', 9: 'Nine', 10: 'Ten', 11: 'Jack', 12: 'Queen', 13: 'King', 14: 'Ace' };
  const RANK_PLURAL = { 2: 'Twos', 3: 'Threes', 4: 'Fours', 5: 'Fives', 6: 'Sixes', 7: 'Sevens', 8: 'Eights', 9: 'Nines', 10: 'Tens', 11: 'Jacks', 12: 'Queens', 13: 'Kings', 14: 'Aces' };

  const rankOf = (c) => (c % 13) + 2;
  const suitOf = (c) => (c / 13) | 0;
  const rankLabel = (c) => RANK_LABELS[rankOf(c)];
  const suitChar = (c) => SUITS[suitOf(c)];
  const isRed = (c) => suitOf(c) === 1 || suitOf(c) === 2;

  function randInt(n) {
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      const a = new Uint32Array(1);
      const lim = Math.floor(0x100000000 / n) * n;
      let x;
      do { crypto.getRandomValues(a); x = a[0]; } while (x >= lim);
      return x % n;
    }
    return Math.floor(Math.random() * n);
  }

  function shuffledDeck() {
    const d = Array.from({ length: 52 }, (_, i) => i);
    for (let i = 51; i > 0; i--) {
      const j = randInt(i + 1);
      const t = d[i]; d[i] = d[j]; d[j] = t;
    }
    return d;
  }

  // ---------- Hand evaluation (best 5 of up to 7 cards) ----------
  // Score = category * 16^5 + five 4-bit tiebreak ranks. Higher is better.
  function straightHigh(mask) {
    if (mask & (1 << 14)) mask |= 2; // ace plays low (bit 1)
    for (let hi = 14; hi >= 5; hi--) {
      const need = 31 << (hi - 4);
      if ((mask & need) === need) return hi;
    }
    return 0;
  }

  function pack(cat, arr) {
    let v = cat;
    for (let i = 0; i < 5; i++) v = v * 16 + (arr[i] || 0);
    return v;
  }

  function evaluate(cards) {
    const rc = new Array(15).fill(0);
    const sc = [0, 0, 0, 0];
    const sm = [0, 0, 0, 0];
    let mask = 0;
    for (let i = 0; i < cards.length; i++) {
      const c = cards[i];
      const r = (c % 13) + 2, s = (c / 13) | 0;
      rc[r]++; sc[s]++; sm[s] |= 1 << r; mask |= 1 << r;
    }
    let fs = -1;
    for (let s = 0; s < 4; s++) if (sc[s] >= 5) fs = s;
    if (fs >= 0) {
      const sh = straightHigh(sm[fs]);
      if (sh) return pack(8, [sh]);
    }
    const quads = [], trips = [], pairs = [], singles = [];
    for (let r = 14; r >= 2; r--) {
      if (rc[r] === 4) quads.push(r);
      else if (rc[r] === 3) trips.push(r);
      else if (rc[r] === 2) pairs.push(r);
      else if (rc[r] === 1) singles.push(r);
    }
    const others = (...ex) => {
      const out = [];
      for (let r = 14; r >= 2; r--) if (rc[r] > 0 && ex.indexOf(r) < 0) out.push(r);
      return out;
    };
    if (quads.length) return pack(7, [quads[0], others(quads[0])[0]]);
    if (trips.length && (trips.length > 1 || pairs.length)) {
      const t = trips[0];
      const p = trips.length > 1 ? Math.max(trips[1], pairs[0] || 0) : pairs[0];
      return pack(6, [t, p]);
    }
    if (fs >= 0) {
      const ranks = [];
      for (let r = 14; r >= 2 && ranks.length < 5; r--) if (sm[fs] & (1 << r)) ranks.push(r);
      return pack(5, ranks);
    }
    const sh = straightHigh(mask);
    if (sh) return pack(4, [sh]);
    if (trips.length) return pack(3, [trips[0]].concat(others(trips[0]).slice(0, 2)));
    if (pairs.length >= 2) return pack(2, [pairs[0], pairs[1], others(pairs[0], pairs[1])[0]]);
    if (pairs.length === 1) return pack(1, [pairs[0]].concat(others(pairs[0]).slice(0, 3)));
    return pack(0, singles.slice(0, 5));
  }

  const CAT_NAMES = ['High card', 'Pair', 'Two pair', 'Three of a kind', 'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush'];

  function unpack(score) {
    const d = [];
    for (let k = 0; k < 5; k++) d.push(Math.floor(score / Math.pow(16, 4 - k)) % 16);
    return { cat: Math.floor(score / Math.pow(16, 5)), d: d };
  }

  function describe(score) {
    const u = unpack(score), d = u.d;
    switch (u.cat) {
      case 0: return RANK_SINGULAR[d[0]] + ' high';
      case 1: return 'Pair of ' + RANK_PLURAL[d[0]];
      case 2: return 'Two pair, ' + RANK_PLURAL[d[0]] + ' and ' + RANK_PLURAL[d[1]];
      case 3: return 'Three ' + RANK_PLURAL[d[0]];
      case 4: return 'Straight, ' + RANK_SINGULAR[d[0]] + ' high';
      case 5: return 'Flush, ' + RANK_SINGULAR[d[0]] + ' high';
      case 6: return 'Full house, ' + RANK_PLURAL[d[0]] + ' over ' + RANK_PLURAL[d[1]];
      case 7: return 'Four ' + RANK_PLURAL[d[0]];
      default: return d[0] === 14 ? 'Royal flush' : 'Straight flush, ' + RANK_SINGULAR[d[0]] + ' high';
    }
  }

  // ---------- Game ----------
  class Game {
    constructor(opts) {
      this.sb = opts.sb || 10;
      this.bb = opts.bb || 20;
      this.players = opts.players.map((p, i) => ({
        id: i, name: p.name, human: !!p.human, style: p.style || null,
        stack: p.stack, hole: [], bet: 0, total: 0,
        folded: false, allIn: false, acted: false, out: p.stack <= 0,
      }));
      this.dealer = opts.dealer !== undefined ? opts.dealer : -1;
      this.board = [];
      this.phase = 'idle';
      this.toAct = -1;
      this.pendingRun = false;
      this.handNo = 0;
      this.currentBet = 0;
      this.minRaise = this.bb;
      this.raiseCount = 0;
      this.result = null;
      this.listeners = [];
    }

    on(fn) { this.listeners.push(fn); }
    emit(type, data) { for (const fn of this.listeners) fn(type, data || {}); }

    pot() { return this.players.reduce((s, p) => s + p.total, 0); }
    totalChips() { return this.players.reduce((s, p) => s + p.stack, 0) + this.pot(); }

    nextIdx(from, pred) {
      const n = this.players.length;
      for (let i = 1; i <= n; i++) {
        const idx = (((from + i) % n) + n) % n;
        if (pred(this.players[idx])) return idx;
      }
      return -1;
    }

    static canAct(p) { return !p.folded && !p.out && !p.allIn; }

    startHand() {
      const alive = this.players.filter((p) => p.stack > 0);
      if (alive.length < 2) return false;
      this.handNo++;
      for (const p of this.players) {
        p.hole = []; p.bet = 0; p.total = 0; p.acted = false; p.allIn = false;
        p.out = p.stack <= 0; p.folded = p.out;
      }
      this.board = [];
      this.result = null;
      this.pendingRun = false;
      this.deck = shuffledDeck();
      const inHand = (p) => !p.out;
      this.dealer = this.nextIdx(this.dealer, inHand);
      const heads = alive.length === 2;
      const sbIdx = heads ? this.dealer : this.nextIdx(this.dealer, inHand);
      const bbIdx = this.nextIdx(sbIdx, inHand);
      this.sbIdx = sbIdx; this.bbIdx = bbIdx;
      for (let r = 0; r < 2; r++) {
        for (let i = 1; i <= this.players.length; i++) {
          const p = this.players[(this.dealer + i) % this.players.length];
          if (!p.out) p.hole.push(this.deck.pop());
        }
      }
      this.postBlind(sbIdx, this.sb);
      this.postBlind(bbIdx, this.bb);
      this.currentBet = this.bb;
      this.minRaise = this.bb;
      this.raiseCount = 0;
      this.phase = 'preflop';
      this.emit('hand-start', { dealer: this.dealer, sb: sbIdx, bb: bbIdx });
      this.toAct = this.nextIdx(bbIdx, Game.canAct);
      if (this.toAct < 0 || this.roundComplete()) {
        this.toAct = -1;
        this.pendingRun = true;
      }
      return true;
    }

    postBlind(i, amt) {
      const p = this.players[i];
      const pay = Math.min(amt, p.stack);
      p.stack -= pay; p.bet += pay; p.total += pay;
      if (p.stack === 0) p.allIn = true;
    }

    roundComplete() {
      const live = this.players.filter((p) => !p.folded && !p.out);
      if (live.length <= 1) return true;
      const act = live.filter((p) => !p.allIn);
      if (act.every((p) => p.acted && p.bet === this.currentBet)) return true;
      if (act.length <= 1 && (act.length === 0 || act[0].bet >= this.currentBet)) return true;
      return false;
    }

    legal(i) {
      if (i === undefined) i = this.toAct;
      const p = this.players[i];
      const toCall = Math.max(0, this.currentBet - p.bet);
      const maxTo = p.bet + p.stack;
      return {
        toCall: toCall,
        callAmt: Math.min(toCall, p.stack),
        canCheck: toCall === 0,
        canRaise: p.stack > toCall,
        minTo: Math.min(maxTo, this.currentBet + this.minRaise),
        maxTo: maxTo,
        pot: this.pot(),
      };
    }

    act(type, amount) {
      if (this.toAct < 0 || this.phase === 'showdown') return false;
      const i = this.toAct;
      const p = this.players[i];
      const L = this.legal(i);
      let evt;
      if (type === 'raise' && (!L.canRaise || amount === undefined || amount <= this.currentBet)) {
        type = L.toCall > 0 ? 'call' : 'check';
      }
      if (type === 'check' && L.toCall > 0) type = 'call';
      if (type === 'fold') {
        p.folded = true;
        evt = { i: i, type: 'fold' };
      } else if (type === 'check') {
        evt = { i: i, type: 'check' };
      } else if (type === 'call') {
        const pay = L.callAmt;
        p.stack -= pay; p.bet += pay; p.total += pay;
        if (p.stack === 0) p.allIn = true;
        evt = { i: i, type: 'call', amount: pay, allIn: p.allIn };
      } else if (type === 'raise') {
        let to = Math.min(Math.floor(amount), L.maxTo);
        if (to < L.minTo) to = L.minTo;
        const pay = to - p.bet;
        const wasBet = this.currentBet === 0;
        p.stack -= pay; p.bet = to; p.total += pay;
        if (p.stack === 0) p.allIn = true;
        const size = to - this.currentBet;
        if (size >= this.minRaise) this.minRaise = size;
        this.currentBet = to;
        this.raiseCount++;
        for (const q of this.players) if (q !== p && Game.canAct(q)) q.acted = false;
        evt = { i: i, type: wasBet ? 'bet' : 'raise', amount: to, allIn: p.allIn };
      } else {
        return false;
      }
      p.acted = true;
      this.emit('action', evt);
      this.advance();
      return true;
    }

    advance() {
      const live = this.players.filter((p) => !p.folded && !p.out);
      if (live.length === 1) { this.settle(false); return; }
      if (this.roundComplete()) { this.nextStreet(); return; }
      const needs = (p) => Game.canAct(p) && (!p.acted || p.bet < this.currentBet);
      const nxt = this.nextIdx(this.toAct, needs);
      if (nxt < 0) { this.nextStreet(); return; }
      this.toAct = nxt;
    }

    nextStreet() {
      const order = ['preflop', 'flop', 'turn', 'river'];
      const idx = order.indexOf(this.phase);
      if (idx === 3) { this.settle(true); return; }
      for (const p of this.players) { p.bet = 0; p.acted = false; }
      this.currentBet = 0;
      this.minRaise = this.bb;
      this.raiseCount = 0;
      this.phase = order[idx + 1];
      this.deck.pop(); // burn
      const n = this.phase === 'flop' ? 3 : 1;
      for (let k = 0; k < n; k++) this.board.push(this.deck.pop());
      this.emit('street', { phase: this.phase });
      const actors = this.players.filter(Game.canAct);
      if (actors.length <= 1) {
        this.toAct = -1;
        this.pendingRun = true;
        return;
      }
      this.pendingRun = false;
      this.toAct = this.nextIdx(this.dealer, Game.canAct);
    }

    // Called by the UI (with delays) while all remaining players are all-in.
    continueRun() {
      if (this.phase === 'showdown' || this.toAct !== -1) return;
      this.pendingRun = false;
      this.nextStreet();
    }

    buildPots() {
      const ps = this.players;
      const levels = Array.from(new Set(ps.filter((p) => p.total > 0).map((p) => p.total))).sort((a, b) => a - b);
      const pots = [];
      let prev = 0;
      for (const lv of levels) {
        let amt = 0;
        for (const p of ps) amt += Math.min(p.total, lv) - Math.min(p.total, prev);
        let elig = ps.filter((p) => !p.folded && !p.out && p.total >= lv).map((p) => p.id);
        prev = lv;
        if (amt <= 0) continue;
        if (!elig.length) {
          if (pots.length) { pots[pots.length - 1].amount += amt; continue; }
          elig = ps.filter((p) => !p.folded && !p.out).map((p) => p.id);
        }
        const last = pots[pots.length - 1];
        if (last && last.eligible.join() === elig.join()) last.amount += amt;
        else pots.push({ amount: amt, eligible: elig });
      }
      return pots;
    }

    settle(showdown) {
      const ps = this.players;
      const live = ps.filter((p) => !p.folded && !p.out);
      const scores = {};
      if (showdown) {
        for (const p of live) scores[p.id] = evaluate(p.hole.concat(this.board));
      }
      const pots = this.buildPots();
      const won = {};
      const potResults = [];
      for (const pot of pots) {
        let winners;
        if (pot.eligible.length === 1 || !showdown) {
          winners = [pot.eligible[0]];
        } else {
          let best = -1;
          for (const id of pot.eligible) if (scores[id] > best) best = scores[id];
          winners = pot.eligible.filter((id) => scores[id] === best);
        }
        const share = Math.floor(pot.amount / winners.length);
        let rem = pot.amount - share * winners.length;
        const ordered = winners.slice().sort((a, b) => {
          const n = ps.length;
          return ((a - this.dealer - 1 + n) % n) - ((b - this.dealer - 1 + n) % n);
        });
        for (const id of ordered) {
          let amt = share;
          if (rem > 0) { amt++; rem--; }
          ps[id].stack += amt;
          won[id] = (won[id] || 0) + amt;
        }
        potResults.push({ amount: pot.amount, winners: winners, uncalled: pot.eligible.length === 1 });
      }
      const hands = {};
      for (const id in scores) hands[id] = { score: scores[id], name: describe(scores[id]) };
      const paid = this.pot();
      for (const p of ps) { p.total = 0; p.bet = 0; } // pot has been paid out
      this.phase = 'showdown';
      this.toAct = -1;
      this.pendingRun = false;
      this.result = { showdown: !!showdown, pots: potResults, won: won, hands: hands, paid: paid };
      this.emit('hand-end', this.result);
    }
  }

  return { Game, evaluate, describe, unpack, shuffledDeck, rankOf, suitOf, rankLabel, suitChar, isRed, CAT_NAMES, SUITS };
});
