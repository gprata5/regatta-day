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
test('rower weights suit the squad', () => {
  for (const sq of 'wm') {
    const kg = Array.from({ length: 100 }, (_, seed) => S.newRegatta({ boat: 8, level: 'club', sq, seed }).squad.map(p => p.kg)).flat();
    const mean = kg.reduce((a, b) => a + b) / kg.length;
    if (sq === 'w') { assert.ok(Math.min(...kg) >= 50 && Math.max(...kg) <= 75); assert.ok(mean > 60 && mean < 68); } else assert.ok(Math.min(...kg) >= 66 && mean > 76 && mean < 86);
  }
});
const fake = names => names.map((id, i) => ({ id, x: (names.length - 1 - i) * S.LEN * 2.5, from: 0 }));
test('a bump swaps places, and an over-bump swaps the outer pair', () => {
  const b = fake(['a', 'b', 'c', 'd']); b[2].hit = 'b'; assert.deepEqual(S.bumpOrder(b), ['a', 'c', 'b', 'd']);
  b[3].hit = 'a'; assert.deepEqual(S.bumpOrder(b), ['d', 'c', 'b', 'a']);
});
test('contact ends the race for both crews', () => {
  const g = S.newBumps({ level: 'club', college: 0, seed: 4 }), r = S.rng(1), bs = S.bumpBoats(g, g.order.filter(n => n !== 'you').slice(0, 3), null, r);
  assert.ok(Math.abs(S.clear(bs[0], bs[1]) - 1.5) < 1e-9);
  bs[1].x = bs[0].x - S.LEN + 0.1; const made = S.bumpTick(bs, 0.05, S.CONDS.calm, r);
  assert.equal(made.length, 1); assert.ok(bs[0].done && bs[1].done && !bs[2].done); assert.equal(S.ahead(bs, 2), null);
});
test('every college can row a full week, and the order stays whole', () => {
  S.COLLEGES.forEach((_, college) => {
    const g = S.newBumps({ level: 'club', college, div: college % 3, seed: college + 9 }), r = S.rng(college); S.nextBumpRace(g, r);
    assert.ok(!Object.keys(g.rivals).includes(S.COLLEGES[college].name)); let races = 0;
    while (g.day < 4) {
      const me = S.makeBoat(8, S.rate(8, S.quickFill(8, g.squad).map(i => g.squad.find(p => p.id === i)), g.coxes[0]), { q: 0.01 });
      const bs = S.bumpBoats(g, S.divCrews(g.order, g.div), me, r); me.rate = 36; S.finishBumps(bs, S.CONDS.calm, r, me);
      const x = S.advanceBumps(g, bs, r); races++;
      if (x.what === 'bump') assert.equal(x.from - x.to, 1); if (x.what === 'rowover') assert.equal(x.from, x.to);
      assert.equal(new Set(g.order).size, 36); assert.equal(g.order.length, 36);
    }
    assert.ok(races >= 4 && races <= 8); assert.equal(g.orders.length, 5);
  });
});
test('head of a lower division rows again as sandwich boat', () => {
  const g = S.newBumps({ level: 'club', college: 3, seed: 5 }), r = S.rng(2); g.order = [...g.order.filter(n => n !== 'you')]; g.order.splice(12, 0, 'you');
  g.div = 1; const bs = S.bumpBoats(g, S.divCrews(g.order, 1), S.makeBoat(8, S.rate(8, all(8), cox)), r);
  const x = S.advanceBumps(g, bs, r); assert.ok(x.again); assert.equal(g.div, 0); assert.equal(g.day, 0);
  const ids = S.divCrews(g.order, 0); assert.equal(ids.length, 13); assert.equal(ids[12], 'you');
});
test('blades and spoons', () => {
  const mk = (what, at) => ({ log: at.slice(1).map((_, day) => ({ day, what })), orders: at.map(p => { const o = Array(9).fill('x'); o[p] = 'you'; return o; }) });
  assert.deepEqual(S.award(mk('bump', [4, 3, 2, 1, 0])), { head: true, blades: true, spoons: false });
  assert.deepEqual(S.award(mk('bumped', [1, 2, 3, 4, 5])), { head: false, blades: false, spoons: true });
});
test('own names: rename, restore, carry over by type, and keep the ones a small squad could not use', () => {
  const g = S.newRegatta({ boat: 8, level: 'club', sq: 'w', seed: 1 }), p = g.squad[0], r = S.rename(p, '  Jo   Bloggs ');
  assert.equal(r.name, 'Jo Bloggs'); assert.equal(r.born, p.name); assert.deepEqual(S.rename(r, ''), p); assert.equal(S.rename(r, 'Al').born, p.name);
  const ros = g.squad.map((q, i) => ({ name: 'Own ' + i, type: q.type }));
  const big = S.applyRoster(S.newRegatta({ boat: 8, level: 'club', sq: 'w', seed: 2 }).squad, ros);
  big.forEach(q => assert.equal(ros.find(e => e.name === q.name).type, q.type));
  const four = S.applyRoster(S.newRegatta({ boat: 4, level: 'club', sq: 'w', seed: 3 }).squad, ros);
  assert.ok(four.every(q => q.born)); const kept = S.mergeRoster(ros, four, four);
  assert.deepEqual(kept.map(e => e.name).sort(), ros.map(e => e.name).sort());
  assert.equal(S.mergeRoster(ros, four, four.map((q, i) => (i ? q : S.rename(q, '')))).length, 13);
});
test('landmarks run in order, between the top starting place and the finish', () => {
  const top = 12 * S.LEN * 2.5; let last = top;
  for (const m of S.MARKS) { assert.ok(m.at > last && m.to > m.at, m.name); last = m.to; }
  assert.ok(last < S.COURSE);
});
