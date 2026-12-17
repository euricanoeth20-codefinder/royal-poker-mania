'use strict';
const assert = require('assert');
const E = require('../js/engine.js');
const AI = require('../js/ai.js');

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok  ' + name); }
  catch (e) { console.error('FAIL  ' + name + '\n' + (e.stack || e)); process.exitCode = 1; }
}

// ---- helpers ----
const R = { '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8, '9': 9, T: 10, J: 11, Q: 12, K: 13, A: 14 };
const S = { s: 0, h: 1, d: 2, c: 3 };
const card = (str) => S[str[1]] * 13 + (R[str[0]] - 2);
const hand = (str) => str.split(' ').map(card);
const ev = (str) => E.evaluate(hand(str));

// Independent, deliberately naive 5-card evaluator used to cross-check the fast one.
function brute5(cs) {
  const ranks = cs.map((c) => (c % 13) + 2).sort((a, b) => b - a);
  const flush = cs.every((c) => ((c / 13) | 0) === ((cs[0] / 13) | 0));
  const uniq = Array.from(new Set(ranks));
  let straightHigh = 0;
  if (uniq.length === 5) {
    if (ranks[0] - ranks[4] === 4) straightHigh = ranks[0];
    else if (ranks.join() === '14,5,4,3,2') straightHigh = 5;
  }
  const counts = {};
  ranks.forEach((r) => { counts[r] = (counts[r] || 0) + 1; });
  const groups = Object.keys(counts).map((r) => [counts[r], +r]).sort((a, b) => b[0] - a[0] || b[1] - a[1]);
  const shape = groups.map((g) => g[0]).join('');
  const tb = groups.map((g) => g[1]);
  if (straightHigh && flush) return [8, straightHigh];
  if (shape === '41') return [7].concat(tb);
  if (shape === '32') return [6].concat(tb);
  if (flush) return [5].concat(ranks);
  if (straightHigh) return [4, straightHigh];
  if (shape === '311') return [3].concat(tb);
  if (shape === '221') return [2].concat(tb);
  if (shape === '2111') return [1].concat(tb);
  return [0].concat(ranks);
}
const cmpArr = (a, b) => {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] || 0) - (b[i] || 0);
    if (d) return d < 0 ? -1 : 1;
  }
  return 0;
};
function bruteBest(cs7) {
  let best = null;
  for (let a = 0; a < 7; a++) for (let b = a + 1; b < 7; b++) {
    const five = cs7.filter((_, i) => i !== a && i !== b);
    const v = brute5(five);
    if (!best || cmpArr(v, best) > 0) best = v;
  }
  return best;
}

console.log('Hand evaluation');

test('hand categories rank in the right order', () => {
  const ladder = [
    '2s 3h 5d 8c Js 9h Kd', 'As Ah 3d 8c Js 9h Kd', 'As Ah 3d 3c Js 9h Kd', 'As Ah Ad 3c Js 9h Kd',
    '5s 4h 3d 2c As 9h Kd', '9s 8h 7d 6c 5s 2h Kd', 'As Ks 9s 6s 2s 3h 4d', 'As Ah Ad 3c 3s 9h Kd',
    'As Ah Ad Ac 3s 9h Kd', '5s 4s 3s 2s As 9h Kd', 'Ts Js Qs Ks As 9h 2d',
  ];
  for (let i = 1; i < ladder.length; i++) assert(ev(ladder[i]) > ev(ladder[i - 1]), 'broken at ' + ladder[i]);
});

test('tiebreakers and edge cases', () => {
  assert(ev('6s 5h 4d 3c 2s 9h Kd') > ev('5s 4h 3d 2c As 9h Kd'), '6-high straight beats wheel');
  assert(ev('As Ah Kd Kc 9s 2h 3d') > ev('As Ah Qd Qc 9s 2h 3d'), 'AAKK > AAQQ');
  assert(ev('As Ah Kd 7c 5s 2h 3d') > ev('As Ah Qd 7c 5s 2h 3d'), 'kicker decides a pair');
  assert(ev('As Ah 3d 3c 9s 9h Kd') > ev('As Ah 9d 9c 3s 3h Qd'), 'three pair: kicker from the 3rd pair or single');
  assert.strictEqual(ev('As Ah Kd Kc Qs 2h 3d'), ev('Ac Ad Ks Kh Qd 7h 4c'), 'equal hands tie exactly');
  assert(ev('Ts Js Qs Ks As 9h 2d') > ev('9s Ts Js Qs Ks 3h 2d'), 'royal beats king-high straight flush');
  assert(ev('9s 9h 9d 4c 4s 2h Kd') > ev('8s 8h 8d Ac Ks 2h Kd'), 'higher trips in a boat win');
});

test('descriptions read naturally', () => {
  assert.strictEqual(E.describe(ev('As Ah Ad 3c 3s 9h Kd')), 'Full house, Aces over Threes');
  assert.strictEqual(E.describe(ev('Ts Js Qs Ks As 9h 2d')), 'Royal flush');
  assert.strictEqual(E.describe(ev('5s 4h 3d 2c As 9h Kd')), 'Straight, Five high');
  assert.strictEqual(E.describe(ev('2s 3h 5d 8c Js 9h Kd')), 'King high');
});

test('fast evaluator agrees with brute force on 40,000 random 7-card hands', () => {
  const rnd = () => E.shuffledDeck().slice(0, 7);
  for (let i = 0; i < 20000; i++) {
    const a = rnd(), b = rnd();
    const fast = Math.sign(E.evaluate(a) - E.evaluate(b));
    const slow = cmpArr(bruteBest(a), bruteBest(b));
    if (fast !== slow) assert.fail('mismatch ' + JSON.stringify(a) + ' vs ' + JSON.stringify(b) + ' fast=' + fast + ' slow=' + slow);
  }
});

console.log('Game flow');

function mkGame(stacks, sb, bb) {
  return new E.Game({
    sb: sb || 10, bb: bb || 20, dealer: -1,
    players: stacks.map((s, i) => ({ name: 'P' + i, stack: s, human: i === 0 })),
  });
}
// Replace the dealt hole cards and upcoming board (call right after startHand).
function rig(g, holes, board) {
  holes.forEach((h, i) => { g.players[i].hole = hand(h); });
  const fill = hand('2c 3c 4c 5c'); // burn cards, never evaluated
  const [f1, f2, f3, t, r] = hand(board);
  g.deck = [r, fill[3], t, fill[2], f3, f2, f1, fill[0]];
}
function allInEveryone(g) {
  let guard = 0;
  while (g.toAct >= 0 && guard++ < 100) {
    const L = g.legal();
    if (L.canRaise) g.act('raise', L.maxTo); else g.act('call');
  }
  while (g.phase !== 'showdown' && guard++ < 200) g.continueRun();
}

test('three-way all-in builds correct main and side pots', () => {
  const g = mkGame([100, 300, 500]);
  const total = g.totalChips();
  g.startHand();
  rig(g, ['As Ah', 'Ks Kh', 'Qs Qh'], '2d 7c 9d Jc 4d');
  allInEveryone(g);
  assert.strictEqual(g.phase, 'showdown');
  assert.deepStrictEqual(g.players.map((p) => p.stack), [300, 400, 200]);
  assert.strictEqual(g.totalChips(), total);
  assert.strictEqual(g.result.pots.length, 3); // main, side, uncalled
});

test('three-way split when the board plays, uncalled chips returned', () => {
  const g = mkGame([105, 105, 1000]);
  g.startHand();
  rig(g, ['2s 3d', '2h 3c', '7s 8d'], 'Ah Kd Qc Jc Td'); // broadway straight on board
  allInEveryone(g);
  assert.deepStrictEqual(g.players.map((p) => p.stack), [105, 105, 1000]);
});

test('odd chip in a split pot goes to the first winner left of the button', () => {
  const g = mkGame([1000, 1000, 1000]);
  g.startHand();
  g.board = hand('Ah Kd Qc Jc Td'); // broadway on board, everyone ties
  g.players[0].hole = hand('2s 3d'); g.players[1].hole = hand('2h 3c'); g.players[2].hole = hand('4s 5d');
  for (const p of g.players) { p.stack = 1000; p.bet = 0; p.allIn = false; }
  g.players[0].total = 100; g.players[1].total = 100; g.players[2].total = 1; // 201 chips, p2 folded
  g.players[2].folded = true;
  g.phase = 'river';
  g.settle(true);
  const gain = g.players.map((p) => p.stack - 1000);
  const firstLeftOfButton = [0, 1].sort((a, b) => ((a - g.dealer - 1 + 3) % 3) - ((b - g.dealer - 1 + 3) % 3))[0];
  assert.strictEqual(gain[firstLeftOfButton], 101);
  assert.strictEqual(gain[1 - firstLeftOfButton], 100);
  assert.strictEqual(gain[2], 0);
});

test('fold-out awards pot without showdown, blinds posted correctly', () => {
  const g = mkGame([1000, 1000, 1000]);
  g.startHand();
  assert.strictEqual(g.pot(), 30);
  const first = g.toAct;
  g.act('fold');
  const second = g.toAct;
  assert.notStrictEqual(first, second);
  g.act('fold');
  assert.strictEqual(g.phase, 'showdown');
  assert.strictEqual(g.result.showdown, false);
  assert.strictEqual(g.totalChips(), 3000);
  assert.strictEqual(g.players[g.bbIdx].stack, 1010);
});

test('heads-up: dealer posts the small blind and acts first preflop, second after the flop', () => {
  const g = mkGame([1000, 1000]);
  g.startHand();
  assert.strictEqual(g.sbIdx, g.dealer);
  assert.strictEqual(g.toAct, g.dealer);
  g.act('call'); g.act('check');
  assert.strictEqual(g.phase, 'flop');
  assert.strictEqual(g.toAct, g.bbIdx);
});

test('betting round closes only after a raise is answered', () => {
  const g = mkGame([1000, 1000, 1000]);
  g.startHand();
  g.act('call');           // UTG/button calls
  g.act('call');           // SB completes
  assert.strictEqual(g.phase, 'preflop'); // BB still has the option
  g.act('raise', 80);      // BB raises
  assert.strictEqual(g.phase, 'preflop');
  g.act('call'); g.act('call');
  assert.strictEqual(g.phase, 'flop');
  assert.strictEqual(g.pot(), 240);
});

test('a raise below the minimum is clamped up to the minimum', () => {
  const g = mkGame([1000, 1000, 1000]);
  g.startHand();
  g.act('raise', 21); // below min-raise -> clamped to 40
  assert.strictEqual(g.currentBet, 40);
  assert.strictEqual(g.minRaise, 20);
});

test('busted players sit out the next hand', () => {
  const g = mkGame([0, 500, 500]);
  g.startHand();
  assert(g.players[0].out && g.players[0].folded);
  assert.strictEqual(g.players[0].hole.length, 0);
  assert.strictEqual(g.pot(), 30);
});

console.log('Fuzz');

test('chips are conserved over 1,500 random games (random legal actions, uneven stacks)', () => {
  for (let n = 0; n < 1500; n++) {
    const count = 2 + Math.floor(Math.random() * 5);
    const stacks = Array.from({ length: count }, () => 20 + Math.floor(Math.random() * 3000));
    const g = mkGame(stacks, 10, 20);
    const total = g.totalChips();
    for (let h = 0; h < 40; h++) {
      if (!g.startHand()) break;
      let guard = 0;
      while (g.phase !== 'showdown') {
        if (guard++ > 400) assert.fail('hand did not terminate');
        if (g.toAct === -1) { g.continueRun(); continue; }
        const L = g.legal();
        const roll = Math.random();
        if (roll < 0.15 && L.toCall > 0) g.act('fold');
        else if (roll < 0.6 || !L.canRaise) g.act(L.toCall ? 'call' : 'check');
        else g.act('raise', Math.random() < 0.15 ? L.maxTo : L.minTo + Math.floor(Math.random() * (L.maxTo - L.minTo + 1)));
        assert.strictEqual(g.totalChips(), total, 'chips changed mid-hand');
        g.players.forEach((p) => assert(p.stack >= 0, 'negative stack'));
      }
      assert.strictEqual(g.totalChips(), total);
      assert.strictEqual(g.players.reduce((s, p) => s + p.stack, 0), total, 'pot not fully paid out');
    }
  }
});

test('AI bots play 25 full games without errors or lost chips', () => {
  for (let n = 0; n < 25; n++) {
    const styles = [{ tight: 0.8, aggr: 0.3, bluff: 0.1 }, { tight: 0.4, aggr: 0.85, bluff: 0.5 }, { tight: 0.2, aggr: 0.5, bluff: 0.3 }, { tight: 0.5, aggr: 0.55, bluff: 0.25 }];
    const g = new E.Game({ sb: 10, bb: 20, players: styles.map((s, i) => ({ name: 'B' + i, stack: 1500, style: s })) });
    const total = g.totalChips();
    for (let h = 0; h < 20; h++) {
      if (!g.startHand()) break;
      let guard = 0;
      while (g.phase !== 'showdown') {
        if (guard++ > 300) assert.fail('hand did not terminate');
        if (g.toAct === -1) { g.continueRun(); continue; }
        const a = AI.decide(g, g.toAct);
        assert(['fold', 'check', 'call', 'raise'].includes(a.type));
        g.act(a.type, a.amount);
      }
      assert.strictEqual(g.totalChips(), total);
    }
  }
});

test('AI equity sanity: aces beat 7-2 offsuit heads-up', () => {
  const aa = AI.equity(hand('As Ah'), [], 1, 3000);
  const junk = AI.equity(hand('7s 2d'), [], 1, 3000);
  assert(aa > 0.8 && aa < 0.9, 'AA equity ' + aa);
  assert(junk < 0.4, '72o equity ' + junk);
});

console.log('\n' + passed + ' tests passed' + (process.exitCode ? ' (with failures above)' : ''));
