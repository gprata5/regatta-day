/* Pure game rules: rowers, seats, crew ratings, race physics, regatta progression.
   No DOM access, so it runs in the browser (window.Sim) and in Node tests. */
(function (root) {
  'use strict';

  const DIST = 2000;          // metres
  const SCALE = 4;            // race seconds per real second
  const MIN_RATE = 28, MAX_RATE = 42;
  const TENS = 2;             // pushes for ten per race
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

  /* Seats, listed stern to bow. Side P is stroke side (even seats), S is bow side (odd seats). `lev` is how much each seat's rower moves the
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

  /* Every name is invented: no real rowers or crew lists.
     Two squads. kg is by rower type (see TYPES), `ref` the usual crew average, pace relative to the men. */
  const SQUADS = {
    w: {
      name: 'Women', kg: [71, 62, 56, 66, 64], min: 50, max: 75, ref: 64, pace: 0.905,
      names: ['Emily Hartley', 'Charlotte Pearce', 'Sophie Bennett', 'Lucy Ashworth', 'Hannah Whitmore', 'Alice Thornton', 'Eleanor Marsh', 'Georgia Holloway', 'Katie Rowlands', 'Imogen Hale', 'Beth Cartwright', 'Harriet Lowe', 'Rosie Fielding', 'Megan Prosser', 'Isla Drummond', 'Priya Nair', 'Mei Tanaka', 'Freya Lindqvist', 'Clara Hoffmann', 'Ama Boateng']
    },
    m: {
      name: 'Men', kg: [91, 78, 72, 84, 80], min: 66, max: 100, ref: 81, pace: 1,
      names: ['Tom Ashby', 'James Holroyd', 'Will Harcourt', 'Ben Sutcliffe', 'George Penrose', 'Harry Whitlock', 'Jack Thornbury', 'Ed Fairclough', 'Charlie Beckett', 'Matt Hargreaves', 'Oliver Stanton', 'Joe Wainwright', 'Rhys Morgan', 'Callum Baird', 'Henry Colbourne', 'Arjun Mehta', 'Lukas Brandt', 'Mateo Ibarra', 'Daniel Cho', 'Kofi Asante']
    }
  };
  const heavy = p => p.kg - ((SQUADS[p.sq] || { ref: 84 }).ref - 3); // kg over what suits the bow

  const COXES = ['Pippa Lyle', 'Robin Ellery', 'Jules Carver', 'Wren Abbott', 'Alex Tan', 'Ash Pereira'];

  //            power end  tech rhythm
  const TYPES = [
    { k: 'Powerhouse', s: [86, 66, 56, 57] },
    { k: 'Metronome', s: [60, 74, 72, 88] },
    { k: 'Technician', s: [59, 66, 88, 69] },
    { k: 'Diesel', s: [71, 88, 60, 63] },
    { k: 'All-rounder', s: [71, 71, 70, 69] }
  ];

  const pick = (r, a) => a[Math.floor(r() * a.length)];
  const looks = r => ({ skin: Math.floor(r() * 6), hair: Math.floor(r() * 6), cut: Math.floor(r() * 6) });

  function makeSquad(boat, sq, r) {
    const n = BOATS[boat].squad;
    const plan = n > 8 ? [0, 0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 4, 4] : [0, 0, 1, 1, 2, 2, 3, 4];
    const names = shuffle(SQUADS[sq].names, r);
    // Alternate sides within each type, so no type is stuck on one side of the boat.
    const squad = plan.map((ti, i) => {
      const t = TYPES[ti];
      const talent = gauss(r) * 3.5;
      const [power, endurance, technique, rhythm] = t.s.map(v => Math.round(clamp(v + talent + gauss(r) * 5, 40, 98)));
      return {
        id: 'r' + i, name: names[i], type: t.k, power, endurance, technique, rhythm,
        sq, kg: Math.round(clamp(SQUADS[sq].kg[ti] + gauss(r) * 3, SQUADS[sq].min, SQUADS[sq].max)), side: i % 2 ? 'S' : 'P', tired: 0, ...looks(r)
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
    if (s.role === 'bow') v -= Math.max(0, heavy(rower)) * 0.35;
    return Math.round(clamp(v * f, 0, 99));
  }
  const coxFit = c => Math.round((c.steering + c.calls) / 2);

  /* Ratings for a full crew. rowers[] is in BOATS[boat].seats order. */
  function rate(boat, rowers, cox) {
    const seats = BOATS[boat].seats;
    let P = 0, T = 0, E = 0, lp = 0, lt = 0, le = 0, stroke = 0, bow = 0, kg = 0, trim = 0;
    seats.forEach((s, i) => {
      const r = rowers[i], role = ROLE[s.role], f = factor(r, s), l = role.lev;
      const pw = r.power * f;
      P += pw * l.p; lp += l.p;
      T += (r.rhythm * role.rh + r.technique * (1 - role.rh)) * f * l.t; lt += l.t;
      E += r.endurance * f * l.e; le += l.e;
      if (s.side === 'P') stroke += pw; else bow += pw;
      kg += r.kg;
      if (s.role === 'bow') trim += Math.max(0, heavy(r));
    });
    const lean = (stroke - bow) / (stroke + bow);                  // + means stroke side is stronger
    const balance = clamp(100 - Math.abs(lean) * 420, 0, 100);
    kg /= seats.length;
    const drag = (kg - (SQUADS[rowers[0].sq] || { ref: 84 }).ref) * 0.0007 + trim * 0.0002 + (cox.kg - 52) * 0.0004 + (100 - cox.steering) * 0.00022 + (100 - balance) * 0.00022;
    return { P: P / lp, T: T / lt, E: E / le, balance, lean, kg, drag, calls: cox.calls, sq: rowers[0].sq };
  }

  /* ---- race ---- */
  function makeBoat(boat, crew, extra) {
    return Object.assign({
      ...crew, base: BOATS[boat].base * (SQUADS[crew.sq]?.pace || 1), x: 0, from: 0, end: DIST, v: 0, t: 0, energy: 1, rate: 34, tens: TENS, tenLeft: 0,
      q: 0, cyc: 0, done: false, time: 0, splits: []
    }, extra);
  }
  const drainAt34 = (b, c) => (1.16 - 0.5 * b.E / 100) * c.drain;  // energy per 2000 m at rate 34
  const cost = (b, c, r) => drainAt34(b, c) * Math.exp(DRAIN_K * (r - 34));
  /* The stroke rate that would empty the tank exactly on the line. */
  function lastingRate(b, c) {
    const left = Math.max(1, b.end - b.x) / DIST;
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
    if (b.x >= b.end) { b.done = true; b.time = b.t - (b.x - b.end) / b.v; }
  }

  const Q = { perfect: 0.016, good: 0.007, ok: -0.008, miss: -0.028, auto: 0.003 };

  function callTen(b) {
    if (b.tens < 1 || b.tenLeft > 0 || b.done || b.energy < 0.03) return false;
    b.tens--; b.tenLeft = 10;
    return true;
  }

  function drive(b, c, r) {                                        // rival crews' race plan
    if (b.done) return;
    const f = (b.x - b.from) / (b.end - b.from);
    const plan = lastingRate(b, c) - (b.tens > 0 && f < 0.8 ? 0.8 : 0);
    const want = clamp(plan + STYLES[b.style].off(f) + (b.urge || 0), MIN_RATE, MAX_RATE);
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

  /* Straightforward estimate: even pace, decent timing, both pushes used. */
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

  function makeRivals(level, sq, r) {
    const mean = LEVELS[level].mean;
    const styles = Object.keys(STYLES);
    return CLUBS.map(([name, color], i) => {
      const skill = mean + gauss(r) * 3.2;
      const lean = gauss(r) * 4;
      return {
        id: i, name, color, sq, style: pick(r, styles),
        P: skill + 3 + lean, T: skill + 3 - lean, E: skill + 3 + gauss(r) * 4,
        drag: 0.006 + r() * 0.004, calls: 60 + r() * 30, balance: 90, kg: 84, looks: Array.from({ length: 9 }, () => looks(r))
      };
    });
  }

  function newRegatta({ boat, level, seed, sq = 'm' }) {
    const r = rng(seed);
    const conds = shuffle(['calm', 'head', 'tail', 'chop'], r).slice(0, 3);
    const order = shuffle(CLUBS.map((_, i) => i), r);
    return {
      boat, sq, level, seed, round: 0, conds, squad: makeSquad(boat, sq, r), coxes: makeCoxes(boat, r),
      rivals: makeRivals(level, sq, r),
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

  /* ---- bumps ----
     An eight-only campaign in the style of Oxford's Summer Eights: four days, three divisions of
     twelve. The lowest division races first, and the crew at its head rows again at the foot of
     the next one up, as the sandwich boat. */
  const DIVS = 3, DIV = 12, DAYS = 4, COURSE = 1950;
  const DAY = ['Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const CLEAR = 1.5;                                               // lengths of clear water at the start
  const LEN = BOATS[8].len;
  /* Landmarks on the way up the Isis, in race order. Order is real; distances are squeezed to fit the course. */
  const MARKS = [
    { id: 'bridge', name: 'Donnington Bridge', at: 610, to: 621, call: 'Under Donnington Bridge.' },
    { id: 'gut', name: 'The Gut', at: 800, to: 1060, call: 'Into the Gut. Tight line, stay long.' },
    { id: 'green', name: 'Green Banks', at: 1130, to: 1430, call: 'Out along the Green Banks. Open it up!' },
    { id: 'island', name: 'Boathouse Island', at: 1510, to: 1900, call: 'Boathouse Island! Hear that crowd!' }
  ];
  // Rowing colours: [main, trim, second trim]. The shades are ours; check a club's own kit for exact ones.
  const NAVY = '#0b2347', RED = '#e2232b', WHITE = '#ffffff', BLACK = '#15181b';
  const COLLEGES = [
    ['Balliol', NAVY, RED], ['Brasenose', BLACK, '#f2c230'], ['Christ Church', NAVY, NAVY], ['Corpus Christi', NAVY, RED],
    ['Exeter', RED, BLACK], ['Green Templeton', '#2fae58', NAVY, '#ead83f'], ['Hertford', '#9d0f22', WHITE], ['Jesus', '#168a3c', WHITE],
    ['Keble', WHITE, RED], ['Lady Margaret Hall', '#0f4c9a', '#ffd23f'], ['Linacre', '#f0bd12', BLACK], ['Lincoln', NAVY, '#2aa5ea'],
    ['Magdalen', BLACK, WHITE], ['Mansfield', RED, '#ffe92e'], ['Merton', WHITE, '#9b1b6c'], ['New College', '#64126a', '#e8c826'],
    ['Oriel', NAVY, WHITE], ['Pembroke', WHITE, '#f7a8c3'], ["Queen's", NAVY, WHITE], ["Regent's Park", RED, WHITE],
    ['Reuben', WHITE, NAVY, '#12913a'], ["St Anne's", RED, '#c4c6c8'], ["St Antony's", '#ffe92e', BLACK, RED], ["St Catherine's", '#62c6f5', '#98101f'],
    ["St Edmund Hall", '#fbd968', '#c61d30'], ["St Hilda's", NAVY, WHITE], ["St Hugh's", NAVY, WHITE, '#fcc92a'], ["St John's", NAVY, WHITE],
    ["St Peter's", WHITE, '#129c3a', '#fbe21a'], ['Somerville', RED, BLACK], ['Trinity', NAVY, WHITE], ['University', NAVY, '#f8d560'],
    ['Wadham', WHITE, '#85d3f7'], ['Wolfson', '#fbe21a', RED], ['Worcester', BLACK, '#fb7fa6']
  ].map(([name, color, trim, trim2], id) => ({ id, name, color, trim, trim2: trim2 || trim }));

  function collegeCrew(id, name, skill, sq, r) {
    const lean = gauss(r) * 4, k = COLLEGES[id];
    return {
      id: name, name, sq, color: k.color, trim: k.trim, trim2: k.trim2, style: pick(r, Object.keys(STYLES)), skill,
      P: skill + 3 + lean, T: skill + 3 - lean, E: skill + 3 + gauss(r) * 4,
      drag: 0.006 + r() * 0.004, calls: 60 + r() * 30, balance: 90, kg: 84, looks: Array.from({ length: 9 }, () => looks(r))
    };
  }

  /* `keep` is last year's finishing order, so the next year starts where it left off. */
  function newBumps({ level, college, div = 1, sq = 'w', seed, keep, year = 1 }) {
    const r = rng(seed), mine = COLLEGES[college].name;
    // 35 clubs, plus one second crew to make up the thirty-six
    const extra = COLLEGES[mine === 'Christ Church' ? 16 : 2];
    const names = COLLEGES.map(c => c.name).filter(n => n !== mine).concat(extra.name + ' II');
    let order = keep;
    if (!order) {
      order = shuffle(names.slice(0, -1), r);
      order.splice(30, 0, names[names.length - 1]);
      order.splice(div * DIV + 5 + Math.floor(r() * 3), 0, 'you');
    }
    const rivals = {};
    order.forEach((n, i) => {
      if (n === 'you') return;
      const base = COLLEGES.find(c => c.name === n.replace(/ II$/, ''));
      rivals[n] = collegeCrew(base.id, n, LEVELS[level].mean + 5 - i * 0.3 + gauss(r) * 5, sq, r);
    });
    return {
      kind: 'bumps', boat: 8, sq, level, college, seed, year, day: 0, div: DIVS - 1, order, orders: [order], log: [], conds: shuffle(Object.keys(CONDS), r),
      squad: makeSquad(8, sq, r), coxes: makeCoxes(8, r), rivals
    };
  }

  const divCrews = (order, d) => order.slice(d * DIV, d * DIV + DIV + (d < DIVS - 1 ? 1 : 0));

  function bumpBoats(reg, ids, me, r) {
    return ids.map((id, i) => {
      const from = (ids.length - 1 - i) * LEN * (1 + CLEAR);
      let b = me;
      if (id !== 'you') {
        const c = reg.rivals[id], day = gauss(r) * 3;              // form on the day
        b = rivalBoat(8, Object.assign({}, c, { P: c.P + day, T: c.T + day }), r);
      }
      return Object.assign(b, { id, x: from, from, end: COURSE, out: false });
    });
  }
  const ahead = (boats, i) => { while (--i >= 0) if (!boats[i].done) return boats[i]; return null; };
  const behind = (boats, i) => { while (++i < boats.length) if (!boats[i].done) return boats[i]; return null; };
  const clear = (front, back) => (front.x - back.x) / LEN - 1;     // clear water, in lengths

  /* One tick of a bumps race. boats[] stays in starting order. Returns the bumps made: [front, back]. */
  function bumpTick(boats, dt, c, r, skip) {
    const made = [];
    boats.forEach((b, i) => {
      if (b.out) { b.x += b.v * dt; b.v *= Math.exp(-dt / 4); return; }
      if (b.done) return;
      if (b !== skip) {
        const a = ahead(boats, i), z = behind(boats, i);
        b.urge = (a && clear(a, b) < 0.5) || (z && clear(b, z) < 0.5) ? 2.5 : 0;
        drive(b, c, r);
      }
      step(b, dt, c);
    });
    for (let i = 1; i < boats.length; i++) {
      const b = boats[i], a = b.done ? null : ahead(boats, i);
      if (a && clear(a, b) <= 0) {
        a.out = a.done = b.out = b.done = true; a.hitBy = b.id; b.hit = a.id;
        made.push([a, b]);
      }
    }
    return made;
  }
  function finishBumps(boats, c, r, skip) {
    let guard = 20000;
    while (boats.some(b => !b.done) && guard--) bumpTick(boats, 0.2, c, r, skip);
    return bumpOrder(boats);
  }
  function bumpOrder(boats) {                                      // each bumping crew swaps places with the crew it caught
    const ids = boats.map(b => b.id), out = [...ids];
    for (const b of boats) if (b.hit !== undefined) { out[ids.indexOf(b.hit)] = b.id; out[ids.indexOf(b.id)] = b.hit; }
    return out;
  }
  const splice = (order, d, ids) => [...order.slice(0, d * DIV), ...ids, ...order.slice(d * DIV + ids.length)];

  /* Row other divisions until the player is next to race. Returns that start order, or null if the day is over. */
  function nextBumpRace(reg, r) {
    while (reg.div >= 0) {
      const ids = divCrews(reg.order, reg.div);
      if (ids.includes('you')) return ids;
      reg.order = splice(reg.order, reg.div, finishBumps(bumpBoats(reg, ids, null, r), CONDS[reg.conds[reg.day]], r));
      reg.div--;
    }
    return null;
  }
  /* Record the player's race, then move on to their next one: later today as sandwich boat, or tomorrow. */
  function advanceBumps(reg, boats, r) {
    const ids = boats.map(b => b.id), me = boats[ids.indexOf('you')], from = reg.order.indexOf('you');
    const res = bumpOrder(boats);
    reg.order = splice(reg.order, reg.div, res);
    const to = reg.order.indexOf('you');
    const race = { day: reg.day, div: reg.div, from, to, what: me.hit !== undefined ? (from - to > 1 ? 'over' : 'bump') : me.hitBy !== undefined ? 'bumped' : 'rowover', who: me.hit ?? me.hitBy ?? null };
    reg.log.push(race); reg.div--;
    race.again = nextBumpRace(reg, r) !== null;
    if (!race.again) {
      reg.orders.push(reg.order); reg.day++; reg.div = DIVS - 1;
      if (reg.day < DAYS) nextBumpRace(reg, r);
    }
    return race;
  }
  /* Blades: a bump every day. Spoons: bumped every day. */
  function award(reg) {
    const days = Array.from({ length: DAYS }, (_, d) => reg.log.filter(l => l.day === d));
    const up = l => l.what === 'bump' || l.what === 'over', at = reg.orders.map(o => o.indexOf('you'));
    return {
      head: at[DAYS] === 0,
      blades: days.every((d, i) => d.some(up) && at[i + 1] < at[i]),
      spoons: days.every((d, i) => d.some(l => l.what === 'bumped') && at[i + 1] > at[i])
    };
  }

  /* ---- the player's own names ----
     A renamed person keeps their invented name in `born`, so it can be put back. */
  const NAME_MAX = 28;
  const cleanName = s => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX).trim();
  const invented = p => p.born || p.name;
  function rename(p, name) {
    const { born, ...rest } = p, old = invented(p), n = cleanName(name);
    return n && n !== old ? { ...rest, name: n, born: old } : { ...rest, name: old };
  }
  /* Saved names go to rowers of the same type first, then to whoever is left. */
  function applyRoster(people, roster) {
    const out = people.map(p => rename(p, '')), left = new Set(out.keys()), wait = [];
    const give = (i, name) => { left.delete(i); out[i] = rename(out[i], name); };
    for (const e of roster) {
      const i = [...left].find(k => out[k].type === e.type);
      if (i === undefined) wait.push(e); else give(i, e.name);
    }
    for (const e of wait) if (left.size) give([...left][0], e.name);
    return out;
  }
  /* What to remember after an edit. Saved names that weren't in this squad (a four has fewer rowers) are kept. */
  function mergeRoster(roster, before, after) {
    const here = before.filter(p => p.born).map(p => p.name);
    const unused = roster.filter(e => { const i = here.indexOf(e.name); if (i < 0) return true; here.splice(i, 1); return false; });
    return [...after.filter(p => p.born).map(p => ({ name: p.name, type: p.type })), ...unused];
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

  const Sim = { NAME_MAX, cleanName, invented, rename, applyRoster, mergeRoster, SQUADS, heavy, DIST, SCALE, MIN_RATE, MAX_RATE, TENS, ROLE, BOATS, CONDS, LEVELS, ROUNDS, STYLES, Q, clamp, rng, shuffle, fit, coxFit, sideOk, form,
    rate, makeBoat, rivalBoat, step, drive, callTen, lastingRate, finish, predict, newRegatta, advance, tire, clock, quickFill,
    COLLEGES, DIVS, DIV, DAYS, DAY, COURSE, MARKS, CLEAR, LEN, newBumps, divCrews, bumpBoats, ahead, behind, clear, bumpTick, finishBumps, bumpOrder, nextBumpRace, advanceBumps, award };
  if (typeof module !== 'undefined' && module.exports) module.exports = Sim; else root.Sim = Sim;
})(typeof window !== 'undefined' ? window : globalThis);
