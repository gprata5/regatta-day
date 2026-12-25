/* Pure game rules: rowers, seats, crew ratings, race physics, regatta progression.
   No DOM access, so it runs in the browser (window.Sim) and in Node tests. */
(function (root) {
  'use strict';

  const DIST = 2000;          // metres
  const SCALE = 4;            // race seconds per real second
  const MIN_RATE = 28, MAX_RATE = 42;
  const TENS = 2;             // power tens per race
  const DRAIN_K = 0.10;       // how sharply effort costs rise with stroke rate

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function rng(seed) {        // mulberry32
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const gauss = r => (r() + r() + r() + r() - 2) * Math.sqrt(3); // roughly N(0,1)
  const shuffle = (list, r) => {
    const a = [...list];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };

  /* Seats, listed stern to bow. `lev` is how much each seat's rower moves the
     crew's power / timing / endurance. `rh` is how much of that seat's timing
     comes from rhythm (the rest is technique). */
  const ROLE = {
    stroke: { label: 'Stroke', wants: 'Rhythm, then endurance', lev: { p: 0.8, t: 2.6, e: 1.3 }, rh: 0.75 },
    seven: { label: 'Seven', wants: 'Rhythm and technique', lev: { p: 0.9, t: 1.6, e: 1.0 }, rh: 0.55 },
    engine: { label: 'Engine room', wants: 'Power, then endurance', lev: { p: 1.4, t: 0.5, e: 1.0 }, rh: 0.5 },
    bow: { label: 'Bow pair', wants: 'Technique, light build', lev: { p: 0.6, t: 1.4, e: 0.8 }, rh: 0.25 }
  };
  const seat = (n, role, name) => ({ n, role, name, side: n % 2 ? 'S' : 'P' });
  const BOATS = {
    8: {
      name: 'Eight', base: 5.86, len: 17.5, squad: 14, coxes: 3,
      seats: [seat(8, 'stroke', 'Stroke'), seat(7, 'seven', 'Seven'), seat(6, 'engine', 'Six'), seat(5, 'engine', 'Five'),
        seat(4, 'engine', 'Four'), seat(3, 'engine', 'Three'), seat(2, 'bow', 'Two'), seat(1, 'bow', 'Bow')]
    },
    4: {
      name: 'Coxed four', base: 5.36, len: 13, squad: 8, coxes: 2,
      seats: [seat(4, 'stroke', 'Stroke'), seat(3, 'engine', 'Three'), seat(2, 'engine', 'Two'), seat(1, 'bow', 'Bow')]
    }
  };

  const CONDS = {
    calm: { name: 'Flat calm', tip: 'No excuses. Every stat counts as normal.', speed: 1, wp: 0.55, drain: 1, win: 1 },
    head: { name: 'Headwind', tip: 'A longer, heavier race. Power and endurance matter more.', speed: 0.94, wp: 0.7, drain: 1.1, win: 1 },
    tail: { name: 'Tailwind', tip: 'Fast water. Timing matters more than muscle.', speed: 1.04, wp: 0.42, drain: 0.95, win: 0.95 },
    chop: { name: 'Choppy', tip: 'Rough water rewards technique and rhythm, and shrinks the timing zone.', speed: 0.97, wp: 0.45, drain: 1.05, win: 0.8 }
  };

  const LEVELS = {
    novice: { name: 'Novice', mean: 63, note: 'Forgiving rivals' },
    club: { name: 'Club', mean: 67, note: 'A fair fight' },
    elite: { name: 'Elite', mean: 70, note: 'You need the right boat and a clean race' }
  };

  const ROUNDS = [
    { name: 'Heat', through: 4, races: 3 },
    { name: 'Semi-final', through: 3, races: 2 },
    { name: 'Final', through: 0, races: 1 }
  ];

  const CLUBS = [
    ['Heron Island', '#f4b400'], ['Millrace', '#7b2d8b'], ['Oxbow', '#1f8f4d'], ['Ferry Lane', '#111111'],
    ['Saltmarsh', '#e98bb0'], ['Kingfisher', '#1467d2'], ['Long Reach', '#8a1c2b'], ['Weir House', '#f07f1a'],
    ['Osprey Bay', '#3d4f9f'], ['Tollbridge', '#7fbf3f'], ['Blackwater', '#2b2f38'], ['Sandbar', '#c9a26b'],
    ['Willow Bend', '#4fb0a5'], ['Harbour Light', '#ffe14d'], ['Cobble Quay', '#99a3ad'], ['Northlock', '#5b3fd1'],
    ['Eel Pie Lane', '#b5561c']
  ];
  const STYLES = {
    start: { name: 'Fast starters', off: f => (f < 0.25 ? 3 : f < 0.75 ? -0.5 : 0) },
    even: { name: 'Even pace', off: () => 0 },
    finish: { name: 'Big finish', off: f => (f < 0.7 ? -1.4 : 2) }
  };

  const NAMES = ['Ama Boateng', 'Tess Lindqvist', 'Jonah Reyes', 'Priya Nair', 'Callum Firth', 'Mei Tanaka', 'Oskar Wolff',
    'Zadie Clarke', 'Mateo Ibarra', 'Freya Holt', 'Idris Cole', 'Noor Haddad', 'Sam Okafor', 'Lena Petrov', 'Rhys Morgan',
    'Chidi Eze', 'Billie Marsh', 'Tomas Novak', 'Yara Costa', 'Ewan Baird', 'Hana Kim', 'Ravi Menon', 'Greta Voss',
    'Dara Quinn', 'Luca Ferri', 'Ingrid Dahl', 'Kofi Asante', 'Maeve Doyle'];
  const COXES = ['Pip Sato', 'Robin Adeyemi', 'Jules Carver', 'Wren Abbott', 'Kit Marlowe', 'Ash Pereira'];

  //            power end  tech rhythm kg   type
  const TYPES = [
    { k: 'Powerhouse', s: [86, 66, 56, 57], kg: 97 },
    { k: 'Metronome', s: [60, 74, 72, 88], kg: 80 },
    { k: 'Technician', s: [59, 66, 88, 69], kg: 73 },
    { k: 'Diesel', s: [71, 88, 60, 63], kg: 86 },
    { k: 'All-rounder', s: [71, 71, 70, 69], kg: 84 }
  ];

  const pick = (r, a) => a[Math.floor(r() * a.length)];
  const looks = r => ({ skin: Math.floor(r() * 6), hair: Math.floor(r() * 6), cut: Math.floor(r() * 6) });

  function makeSquad(boat, r) {
    const n = BOATS[boat].squad;
    const plan = n > 8 ? [0, 0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 4, 4] : [0, 0, 1, 1, 2, 2, 3, 4];
    const names = shuffle(NAMES, r);
    // Alternate sides within each type, so no type is stuck on one side of the boat.
    const squad = plan.map((ti, i) => {
      const t = TYPES[ti];
      const talent = gauss(r) * 3.5;
      const [power, endurance, technique, rhythm] = t.s.map(v => Math.round(clamp(v + talent + gauss(r) * 5, 40, 98)));
      return {
        id: 'r' + i, name: names[i], type: t.k, power, endurance, technique, rhythm,
        kg: Math.round(t.kg + gauss(r) * 4), side: i % 2 ? 'S' : 'P', tired: 0, ...looks(r)
      };
    });
    for (const i of shuffle(squad.map((_, i) => i), r).slice(0, n > 8 ? 3 : 2)) squad[i].side = 'B';
    return shuffle(squad, r);
  }

  function makeCoxes(boat, r) {
    const names = shuffle(COXES, r);
    return names.slice(0, BOATS[boat].coxes).map((name, i) => {
      const lean = [14, -14, 0][i];
      return {
        id: 'c' + i, name, cox: true,
        steering: Math.round(clamp(71 + lean + gauss(r) * 5, 40, 98)),
        calls: Math.round(clamp(71 - lean + gauss(r) * 5, 40, 98)),
        kg: Math.round(52 + gauss(r) * 3), ...looks(r)
      };
    });
  }

  const sideOk = (rower, s) => rower.side === 'B' || rower.side === s.side;
  const form = rower => 1 - (rower.tired || 0) * 0.0014;         // tired 50 => 7% weaker
  const factor = (rower, s) => form(rower) * (sideOk(rower, s) ? 1 : 0.86);

  /* 0-100: how well a rower suits a seat today. */
  function fit(rower, s) {
    const role = ROLE[s.role], l = role.lev, f = factor(rower, s);
    const t = rower.rhythm * role.rh + rower.technique * (1 - role.rh);
    let v = (rower.power * l.p * 0.55 + t * l.t * 0.45 + rower.endurance * l.e * 0.3) / (l.p * 0.55 + l.t * 0.45 + l.e * 0.3);
    if (s.role === 'bow') v -= Math.max(0, rower.kg - 80) * 0.35;
    return Math.round(clamp(v * f, 0, 99));
  }
  const coxFit = c => Math.round((c.steering + c.calls) / 2);

  /* Ratings for a full crew. rowers[] is in BOATS[boat].seats order. */
  function rate(boat, rowers, cox) {
    const seats = BOATS[boat].seats;
    let P = 0, T = 0, E = 0, lp = 0, lt = 0, le = 0, port = 0, star = 0, kg = 0, trim = 0;
    seats.forEach((s, i) => {
      const r = rowers[i], role = ROLE[s.role], f = factor(r, s), l = role.lev;
      const pw = r.power * f;
      P += pw * l.p; lp += l.p;
      T += (r.rhythm * role.rh + r.technique * (1 - role.rh)) * f * l.t; lt += l.t;
      E += r.endurance * f * l.e; le += l.e;
      if (s.side === 'P') port += pw; else star += pw;
      kg += r.kg;
      if (s.role === 'bow') trim += Math.max(0, r.kg - 80);
    });
    const lean = (port - star) / (port + star);                    // + pulls from port
    const balance = clamp(100 - Math.abs(lean) * 420, 0, 100);
    kg /= seats.length;
    const drag = (kg - 84) * 0.0007 + trim * 0.0002 + (cox.kg - 52) * 0.0004 + (100 - cox.steering) * 0.00022 + (100 - balance) * 0.00022;
    return { P: P / lp, T: T / lt, E: E / le, balance, lean, kg, drag, calls: cox.calls };
  }

  /* ---- race ---- */
  function makeBoat(boat, crew, extra) {
    return Object.assign({
      base: BOATS[boat].base, ...crew, x: 0, v: 0, t: 0, energy: 1, rate: 34, tens: TENS, tenLeft: 0,
      q: 0, cyc: 0, done: false, time: 0, splits: []
    }, extra);
  }
  const drainAt34 = (b, c) => (1.16 - 0.5 * b.E / 100) * c.drain;  // energy per 2000 m at rate 34
  const cost = (b, c, r) => drainAt34(b, c) * Math.exp(DRAIN_K * (r - 34));
  /* The stroke rate that would empty the tank exactly on the line. */
  function lastingRate(b, c) {
    const left = Math.max(1, DIST - b.x) / DIST;
    return 34 + Math.log(Math.max(1e-3, b.energy) / (left * drainAt34(b, c))) / DRAIN_K;
  }

  function step(b, dt, c) {                                        // dt in race seconds
    if (b.done) return;
    if (b.energy <= 0.001 && b.rate > 32) b.rate = 32;
    const S = b.P * c.wp + b.T * (1 - c.wp);
    const tired = b.energy < 0.15 ? 1 - 0.07 * (1 - b.energy / 0.15) : 1;
    const ten = b.tenLeft > 0 ? 0.025 + 0.025 * b.calls / 100 : 0;
    const target = b.base * c.speed * (1 + 0.0022 * (S - 75)) * (1 + 0.009 * (b.rate - 34) + ten + b.q) * tired * (1 - b.drag);
    b.v += (target - b.v) * (1 - Math.exp(-dt / 5));
    const dx = b.v * dt, was = b.x;
    b.x += dx;
    b.energy = Math.max(0, b.energy - (dx / DIST) * cost(b, c, b.rate) * (b.tenLeft > 0 ? 1.45 : 1));
    b.t += dt;
    for (let m = 500; m <= DIST; m += 500) {
      if (was < m && b.x >= m) b.splits.push(b.t - (b.x - m) / b.v);
    }
    const before = Math.floor(b.cyc);
    b.cyc += (dt / SCALE) * b.rate / 60;
    b.newStroke = Math.floor(b.cyc) > before;
    if (b.newStroke && b.tenLeft > 0) b.tenLeft--;
    if (b.x >= DIST) { b.done = true; b.time = b.splits[3]; }
  }

  const Q = { perfect: 0.016, good: 0.007, ok: -0.008, miss: -0.028, auto: 0.003 };

  function callTen(b) {
    if (b.tens < 1 || b.tenLeft > 0 || b.done || b.energy < 0.03) return false;
    b.tens--; b.tenLeft = 10;
    return true;
  }

  function drive(b, c, r) {                                        // rival crews' race plan
    if (b.done) return;
    const f = b.x / DIST;
    const plan = lastingRate(b, c) - (b.tens > 0 && f < 0.8 ? 0.8 : 0);
    const want = clamp(plan + STYLES[b.style].off(f), MIN_RATE, MAX_RATE);
    b.rate += clamp(want - b.rate, -0.1, 0.1);
    if (b.newStroke) {
      const k = r();
      const sharp = 0.25 + (b.T - 60) / 100;
      b.q = k < sharp ? Q.perfect : k < 0.8 ? Q.good : k < 0.95 ? Q.ok : Q.miss;
    }
    if ((b.tens === 2 && f > b.tenAt) || (b.tens === 1 && f > 0.82)) callTen(b);
  }

  const rivalBoat = (boat, rv, r) => makeBoat(boat, rv, { style: rv.style, tenAt: 0.35 + r() * 0.25 });

  function finish(boats, c, r, skip) {                             // run a race out without drawing it
    let guard = 20000;
    while (boats.some(b => !b.done) && guard--) {
      for (const b of boats) { step(b, 0.2, c); if (b !== skip) drive(b, c, r); }
    }
    return [...boats].sort((a, b) => a.time - b.time);
  }

  /* Straightforward estimate: even pace, decent timing, both power tens used. */
  function predict(boat, crew, c) {
    const b = makeBoat(boat, crew, { q: Q.good });
    let guard = 5000;
    while (!b.done && guard--) {
      b.rate = clamp(lastingRate(b, c) - 0.6 * b.tens, MIN_RATE, MAX_RATE);
      if (b.x > 700 && b.tens === 2) callTen(b);
      if (b.x > 1600 && b.tens === 1) callTen(b);
      step(b, 0.5, c);
    }
    return b.time;
  }

  function makeRivals(level, r) {
    const mean = LEVELS[level].mean;
    const styles = Object.keys(STYLES);
    return CLUBS.map(([name, color], i) => {
      const skill = mean + gauss(r) * 3.2;
      const lean = gauss(r) * 4;
      return {
        id: i, name, color, style: pick(r, styles),
        P: skill + 3 + lean, T: skill + 3 - lean, E: skill + 3 + gauss(r) * 4,
        drag: 0.006 + r() * 0.004, calls: 60 + r() * 30, balance: 90, kg: 84, looks: Array.from({ length: 9 }, () => looks(r))
      };
    });
  }

  function newRegatta({ boat, level, seed }) {
    const r = rng(seed);
    const conds = shuffle(['calm', 'head', 'tail', 'chop'], r).slice(0, 3);
    const order = shuffle(CLUBS.map((_, i) => i), r);
    return {
      boat, level, seed, round: 0, conds, squad: makeSquad(boat, r), coxes: makeCoxes(boat, r),
      rivals: makeRivals(level, r),
      // rival ids per race; the player is always in the first race of the round
      races: [order.slice(0, 5), order.slice(5, 11), order.slice(11, 17)]
    };
  }

  /* After the player's race: run the others, and draw the next round. */
  function advance(reg, placed, r) {                              // placed: ids in finishing order, 'you' is the player
    const rd = ROUNDS[reg.round], c = CONDS[reg.conds[reg.round]];
    const others = reg.races.slice(1).map(ids =>
      finish(ids.map(id => rivalBoat(reg.boat, Object.assign({ rid: id }, reg.rivals[id]), r)), c, r).map(b => ({ id: b.rid, time: b.time })));
    const all = [placed.map(id => ({ id })), ...others];
    const through = all.flatMap(o => o.slice(0, rd.through).map(b => b.id));
    const inIt = through.includes('you');
    let races = [];
    if (inIt) {
      const pool = shuffle(through.filter(i => i !== 'you'), r);
      races = reg.round === 0 ? [pool.slice(0, 5), pool.slice(5)] : [pool];
    }
    return { others, through, inIt, races };
  }

  function tire(squad, inBoat, energyLeft) {
    return squad.map(p => {
      const raced = inBoat.includes(p.id);
      const add = raced ? (12 + 26 * (1 - energyLeft)) * (1.35 - p.endurance / 100) - 4 : -30;
      return { ...p, tired: Math.round(clamp((p.tired || 0) + add, 0, 70)) };
    });
  }

  const clock = t => { const d = Math.round(t * 10); return Math.floor(d / 600) + ':' + String(Math.floor(d / 10) % 60).padStart(2, '0') + '.' + (d % 10); };

  /* Quick fill: best fit per seat, one at a time. Ignores balance and the weather. */
  function quickFill(boat, squad) {
    const left = [...squad];
    const order = BOATS[boat].seats.map((s, i) => i).sort((a, b) =>
      ['stroke', 'seven', 'bow', 'engine'].indexOf(BOATS[boat].seats[a].role) - ['stroke', 'seven', 'bow', 'engine'].indexOf(BOATS[boat].seats[b].role));
    const out = [];
    for (const i of order) {
      const s = BOATS[boat].seats[i];
      left.sort((a, b) => fit(b, s) - fit(a, s));
      out[i] = left.shift().id;
    }
    return out;
  }

  const Sim = { DIST, SCALE, MIN_RATE, MAX_RATE, TENS, ROLE, BOATS, CONDS, LEVELS, ROUNDS, STYLES, Q, clamp, rng, shuffle, fit, coxFit, sideOk, form,
    rate, makeBoat, rivalBoat, step, drive, callTen, lastingRate, finish, predict, newRegatta, advance, tire, clock, quickFill };
  if (typeof module !== 'undefined' && module.exports) module.exports = Sim; else root.Sim = Sim;
})(typeof window !== 'undefined' ? window : globalThis);
