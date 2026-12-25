const test = require('node:test'), assert = require('node:assert/strict');
const S = require('../js/sim.js');
const seat8 = n => S.BOATS[8].seats.find(s => s.n === n);
const mk = o => ({ id: 'x', power: 70, endurance: 70, technique: 70, rhythm: 70, kg: 78, side: 'B', tired: 0, ...o });
const cox = { kg: 52, steering: 75, calls: 75 };
const all = (n, o) => Array.from({ length: n }, () => mk(o));

test('a squad can fill every seat on the right side', () => {
  for (const boat of [4, 8]) for (let seed = 1; seed <= 200; seed++) {
    const g = S.newRegatta({ boat, level: 'club', seed }), half = boat / 2;
    assert.equal(new Set(g.squad.map(p => p.name)).size, g.squad.length);
    for (const side of 'PS') assert.ok(g.squad.filter(p => p.side !== (side === 'P' ? 'S' : 'P')).length >= half);
    assert.ok(g.squad.filter(p => p.side !== 'B').length <= g.squad.length);
  }
});
test('seats reward the right stats', () => {
  const engine = mk({ power: 90, rhythm: 55 }), pacer = mk({ power: 55, rhythm: 90 });
  assert.ok(S.fit(engine, seat8(5)) > S.fit(pacer, seat8(5)));
  assert.ok(S.fit(pacer, seat8(8)) > S.fit(engine, seat8(8)));
});
test('wrong side, tiredness and imbalance all cost', () => {
  assert.ok(S.fit(mk({ side: 'S' }), seat8(8)) < S.fit(mk({ side: 'P' }), seat8(8)));
  assert.ok(S.fit(mk({ tired: 40 }), seat8(8)) < S.fit(mk(), seat8(8)));
  const even = S.rate(8, all(8), cox), skew = S.rate(8, S.BOATS[8].seats.map(s => mk({ power: s.side === 'P' ? 85 : 55 })), cox);
  assert.equal(even.balance, 100); assert.ok(skew.balance < 40 && skew.drag > even.drag && skew.lean > 0);
});
test('better crews, sensible pacing and clean catches are faster', () => {
  const c = S.CONDS.calm, good = S.rate(8, all(8, { power: 80, rhythm: 80 }), cox), weak = S.rate(8, all(8), cox);
  assert.ok(S.predict(8, good, c) < S.predict(8, weak, c));
  const row = (rate, q) => { const b = S.makeBoat(8, weak, { rate, q }); while (!b.done) S.step(b, 0.2, c); return b.time; };
  assert.ok(row(42, 0) > row(36, 0), 'flat out blows up'); assert.ok(row(28, 0) > row(36, 0), 'paddling is slow');
  assert.ok(row(35, S.Q.perfect) < row(35, S.Q.miss));
});
test('power tens are limited', () => {
  const b = S.makeBoat(8, S.rate(8, all(8), cox));
  assert.ok(S.callTen(b)); assert.ok(!S.callTen(b)); b.tenLeft = 0; assert.ok(S.callTen(b)); b.tenLeft = 0; assert.ok(!S.callTen(b));
});
test('progression: 17 rivals, then six-boat semis and final with no duplicates', () => {
  for (let seed = 1; seed <= 6; seed++) {
    const g = S.newRegatta({ boat: 8, level: 'club', seed }), r = S.rng(seed);
    assert.equal(new Set(g.races.flat()).size, 17);
    for (const sizes of [[5, 6], [5], []]) {
      const a = S.advance(g, ['you', ...g.races[0]], r);
      assert.deepEqual(a.races.map(x => x.length), sizes);
      assert.equal(new Set(a.races.flat()).size, a.races.flat().length);
      g.round++; g.races = a.races; if (g.round > 2) break;
    }
  }
  const g = S.newRegatta({ boat: 4, level: 'club', seed: 3 });
  assert.equal(S.advance(g, [...g.races[0], 'you'], S.rng(1)).inIt, false);
});
test('clock rounds cleanly', () => { assert.equal(S.clock(359.96), '6:00.0'); assert.equal(S.clock(341.42), '5:41.4'); });
