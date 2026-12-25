/* Screens, input and the race loop. Rules live in sim.js, drawing in scene.js. */
{
  const S = window.Sim, { draw, face } = window.Scene;
  const $ = id => document.getElementById(id), app = $('app');
  const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const ord = n => n + (['th', 'st', 'nd', 'rd'][n] || 'th');
  const KEY = 'regatta-v1', COLORS = [['Red', '#e0382a'], ['Navy', '#173a8a'], ['Green', '#1d8a4e'], ['Purple', '#7b2d8b'], ['Pink', '#e96a9a'], ['Black', '#1c2226']];
  const calm = matchMedia('(prefers-reduced-motion:reduce)');
  const fresh = () => ({ v: 1, screen: 'title', set: { boat: 8, level: 'club', club: 'Riverside', color: COLORS[0][1], auto: false, mute: false }, reg: null, seats: [], cox: null, sort: 'fit', result: null });
  let st = fresh(), active = 0, race = null, heroRaf = 0;

  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch { /* private mode: play on without saving */ } };
  const boat = () => S.BOATS[st.reg.boat];
  const byId = id => st.reg.squad.find(p => p.id === id) || st.reg.coxes.find(p => p.id === id);
  const cond = () => S.CONDS[st.reg.conds[st.reg.round]];
  const full = () => boat().seats.every((_, i) => st.seats[i]) && st.cox;
  const crewNow = () => S.rate(st.reg.boat, st.seats.map(byId), byId(st.cox));

  function show(screen, keepScroll) {
    st.screen = screen; save(); cancelAnimationFrame(heroRaf);
    ({ title, crew, result })[screen]();
    if (!keepScroll) scrollTo(0, 0);
  }

  /* ---------- title ---------- */
  function title() {
    const o = st.set, radio = (name, list) => list.map(([v, l]) => `<label><input type="radio" name="${name}" id="${name}-${v}" value="${v}" ${String(o[name]) === String(v) ? 'checked' : ''}><span>${l}</span></label>`).join('');
    app.innerHTML = `<div id="title"><div><canvas id="hero" role="img" aria-label="Rowing eights on a river at dawn"></canvas><h1>Regatta day</h1></div>
    <form id="setup" class="band"><p>Pick your rowers, put each one in the right seat, then race 2,000 metres. Get through the heat and the semi-final to row for the medals.</p>
    <div class="fields">
      <fieldset><legend>Boat</legend><div class="opts">${radio('boat', [[8, 'Eight'], [4, 'Coxed four']])}</div></fieldset>
      <fieldset><legend>Level</legend><div class="opts">${radio('level', Object.entries(S.LEVELS).map(([k, l]) => [k, l.name]))}</div><p class="note" id="lnote"></p></fieldset>
      <div><label class="t" for="club">Club name</label><input id="club" maxlength="18" autocomplete="off" value="${esc(o.club)}"></div>
      <fieldset><legend>Club colour</legend><div class="opts sw">${COLORS.map(([n, c]) => `<label style="--c:${c}"><input type="radio" name="color" value="${c}" id="col-${n}" aria-label="${n}" ${o.color === c ? 'checked' : ''}><span></span></label>`).join('')}</div></fieldset>
    </div>
    <div class="acts"><button class="go">New regatta</button>${st.reg ? '<button type="button" id="resume">Back to your regatta</button>' : ''}</div></form></div>`;
    const f = $('setup'), read = () => {
      o.boat = +f.boat.value; o.level = f.level.value; o.color = f.color.value; o.club = $('club').value.trim() || 'Riverside';
      $('lnote').textContent = S.LEVELS[o.level].note; save();
    };
    f.addEventListener('input', read); read();
    f.addEventListener('submit', e => {
      e.preventDefault(); read();
      st.reg = S.newRegatta({ boat: o.boat, level: o.level, seed: Math.floor(Math.random() * 1e9) });
      st.seats = boat().seats.map(() => null); st.cox = null; st.result = null; active = 0; show('crew');
    });
    if ($('resume')) $('resume').onclick = () => show(st.result ? 'result' : 'crew');
    const cv = $('hero'), t0 = performance.now(), looks = i => Array.from({ length: 9 }, (_, k) => ({ skin: (k * 5 + i) % 6, hair: (k * 7 + i * 2) % 6, cut: (k + i) % 6 }));
    const lk = [0, 1, 2].map(looks);
    const frame = now => {
      if (!cv.isConnected) return;
      const [g, w, h] = fitCanvas(cv), t = calm.matches ? 2 : (now - t0) / 1000, u = Math.max(9, Math.min(w / 36, h / 13)), n = o.boat;
      draw(g, w, h, {
        cam: t * 5, u, cond: 'calm', t, len: S.BOATS[n].len, seats: n, horizon: 0.55, boats: [
          { x: t * 5 + 1 + Math.sin(t * 0.3) * 2, phase: t * 0.55 + 0.1, color: '#f4b400', looks: lk[0] },
          { x: t * 5 + 9, phase: t * 0.55, color: o.color, looks: lk[1], me: true }]
      });
      if (!calm.matches) heroRaf = requestAnimationFrame(frame);
    };
    heroRaf = requestAnimationFrame(frame);
    if (calm.matches) f.addEventListener('input', () => { heroRaf = requestAnimationFrame(frame); });
  }

  function fitCanvas(cv) {
    const w = cv.clientWidth, h = cv.clientHeight, d = Math.min(2, devicePixelRatio || 1);
    if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); }
    const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); return [g, w, h];
  }

  /* ---------- crew room ---------- */
  const SIDE = { P: 'Port', S: 'Starboard', B: 'Both sides' };
  const bar = v => `<span class="track"><i style="width:${v}%"></i></span>`;
  const statRow = (l, v) => `<span class="st">${l}${bar(v)}<b>${v}</b></span>`;

  function crew() {
    const reg = st.reg, seats = boat().seats, rd = S.ROUNDS[reg.round], c = cond(), col = st.set.color;
    const isCox = active === seats.length, seat = seats[active];
    const slot = i => {
      const cx = i === seats.length, s = seats[i], p = byId(cx ? st.cox : st.seats[i]), wrong = p && !cx && !S.sideOk(p, s);
      return `<button class="seat ${cx ? 'C' : s.side}" data-seat="${i}" aria-pressed="${i === active}" style="--c:${col}">
        ${p ? face(p, col) : '<span class="hole"></span>'}<span class="nm">${cx ? 'Cox' : s.n + (/^(Stroke|Bow)$/.test(s.name) ? ' ' + s.name : '')}</span>
        <span class="who">${p ? esc(p.name.split(' ')[0]) : 'Empty'}</span><b class="ft ${wrong ? 'bad' : ''}">${p ? (wrong ? 'Wrong side' : (cx ? S.coxFit(p) : S.fit(p, s))) : ''}</b></button>`;
    };
    const list = isCox ? [...reg.coxes].sort((a, b) => S.coxFit(b) - S.coxFit(a))
      : [...reg.squad].sort((a, b) => st.sort === 'fit' ? S.fit(b, seat) - S.fit(a, seat) : b[st.sort] - a[st.sort]);
    const card = p => {
      const i = isCox ? (p.id === st.cox ? active : -1) : st.seats.indexOf(p.id), wrong = !isCox && !S.sideOk(p, seat);
      return `<button class="rower ${i >= 0 ? 'in' : ''}" data-id="${p.id}" draggable="true">${face(p, col)}
        <span><h3>${esc(p.name)}</h3><small>${isCox ? 'Cox' : p.type}, ${p.kg} kg</small><small>${isCox ? (i >= 0 ? 'In the boat' : 'Ashore') : (wrong ? `<em>${SIDE[p.side]} only</em>` : SIDE[p.side]) + (i >= 0 ? ', in seat ' + seats[i].n : '')}</small></span>
        <span class="fit"><b>${isCox ? S.coxFit(p) : S.fit(p, seat)}</b>fit</span>
        <span class="bs">${isCox ? statRow('Steering', p.steering) + statRow('Calls', p.calls)
        : statRow('Power', p.power) + statRow('Technique', p.technique) + statRow('Endurance', p.endurance) + statRow('Rhythm', p.rhythm)}</span>
        ${p.tired ? `<small style="grid-column:1/-1">${p.tired > 24 ? '<em>Tired</em>' : 'A little tired'}: rowing ${Math.round((1 - S.form(p)) * 100)}% below their best</small>` : ''}</button>`;
    };
    const ok = full(), cr = ok && crewNow(), left = seats.filter((_, i) => !st.seats[i]).length + (st.cox ? 0 : 1);
    const me = ok && S.predict(reg.boat, cr, c);
    const field = reg.races[0].map(i => S.predict(reg.boat, reg.rivals[i], c)).sort((a, b) => a - b);
    const meter = (l, v) => `<div class="meter">${l}${bar(v)}<b>${Math.round(v)}</b></div>`;
    app.innerHTML = `<header class="band head"><div><h1>${rd.name}: pick your crew</h1><p>${rd.through ? `The first ${rd.through} of 6 crews go through.` : 'Six crews, three medals.'} <b>${c.name}.</b> ${c.tip}</p></div>
      <div class="acts"><button id="home">Main menu</button></div></header>
    <section class="band rivers"><h2>Your boat</h2>
      <div id="hull" style="--n:${seats.length + 1}">${[seats.length, ...seats.keys()].map(slot).join('')}</div>
      <div class="sum"><p class="pred">${ok ? `<b>${S.clock(me)}</b> expected time today. The rest of the field: ${S.clock(field[0])} to ${S.clock(field[4])}.` : `<b>${left} to fill</b> Complete the crew to see your expected time. The rest of the field: ${S.clock(field[0])} to ${S.clock(field[4])}.`}</p>
      <div>${ok ? `<div class="meters">${meter('Power', cr.P) + meter('Timing', cr.T) + meter('Endurance', cr.E) + meter('Balance', cr.balance)}</div>` : '<p>Seats run from the stern, where the cox sits, to the bow. Port oars go one side and starboard oars the other, so most rowers only suit half the seats.</p>'}</div></div>
      ${ok ? `<ul id="tips">${tips(cr, c).map(t => `<li>${t}</li>`).join('')}</ul>` : ''}</section>
    <section class="band squad" id="pick"><div class="bar"><div><h2>${isCox ? 'Choose a cox' : `Seat ${seat.n}${/^\d|One|Two|Three|Four|Five|Six|Seven/.test(seat.name) ? '' : ', ' + seat.name.toLowerCase()}`}</h2>
        <p>${isCox ? 'Steering keeps the boat straight. Calls make power tens stronger.' : `${S.ROLE[seat.role].label}, ${SIDE[seat.side].toLowerCase()} side. Wants: ${S.ROLE[seat.role].wants.toLowerCase()}.`}</p></div>
      <div class="acts">${(isCox ? st.cox : st.seats[active]) ? '<button id="drop">Empty this seat</button>' : ''}<button id="quick">Quick fill</button>
      ${isCox ? '' : `<label>Sort by <select id="sort">${[['fit', 'Fit for this seat'], ['power', 'Power'], ['endurance', 'Endurance'], ['technique', 'Technique'], ['rhythm', 'Rhythm']].map(([v, l]) => `<option value="${v}" ${st.sort === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>`}</div></div>
      <div id="cards">${list.map(card).join('')}</div></section>
    <footer id="foot" class="band"><span>${ok ? 'Crew ready' : left + (left === 1 ? ' seat' : ' seats') + ' to fill'}</span><button class="go" id="torace" ${ok ? '' : 'disabled'}>Go to the start</button></footer>`;

    const again = focus => { const y = scrollY; show('crew', true); scrollTo(0, y); focus && document.querySelector(focus)?.focus({ preventScroll: true }); };
    const put = (id, i) => {
      const cx = i === seats.length;
      if (cx !== !!byId(id).cox) return;
      if (cx) st.cox = id;
      else { const from = st.seats.indexOf(id); if (from >= 0) st.seats[from] = st.seats[i]; st.seats[i] = id; }
      const next = [...seats.keys(), seats.length].find(k => !(k === seats.length ? st.cox : st.seats[k]));
      active = next ?? i; again(`[data-seat="${active}"]`);
    };
    app.querySelectorAll('.seat').forEach(b => {
      b.onclick = () => {
        active = +b.dataset.seat; again(`[data-seat="${active}"]`);
        if (innerWidth <= 760) $('pick').scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth' });
      };
      b.ondragover = e => { e.preventDefault(); b.classList.add('over'); };
      b.ondragleave = () => b.classList.remove('over');
      b.ondrop = e => { e.preventDefault(); const id = e.dataTransfer.getData('text/plain'); if (byId(id)) put(id, +b.dataset.seat); };
    });
    app.querySelectorAll('.rower').forEach(b => {
      b.onclick = () => put(b.dataset.id, active);
      b.ondragstart = e => e.dataTransfer.setData('text/plain', b.dataset.id);
    });
    $('home').onclick = () => show('title');
    $('quick').onclick = () => { st.seats = S.quickFill(reg.boat, reg.squad); st.cox = [...reg.coxes].sort((a, b) => S.coxFit(b) - S.coxFit(a))[0].id; again('#quick'); };
    if ($('drop')) $('drop').onclick = () => { if (isCox) st.cox = null; else st.seats[active] = null; again(`[data-seat="${active}"]`); };
    if ($('sort')) $('sort').onchange = e => { st.sort = e.target.value; again('#sort'); };
    $('torace').onclick = startRace;
  }

  function tips(cr, c) {
    const out = [], seats = boat().seats, rs = st.seats.map(byId);
    const wrong = seats.filter((s, i) => !S.sideOk(rs[i], s)).map(s => s.n);
    if (wrong.length) out.push(`Seat${wrong.length > 1 ? 's' : ''} ${wrong.join(', ')}: rowing on the wrong side costs 14% of every stat.`);
    if (cr.balance < 85) out.push(`The ${cr.lean > 0 ? 'port' : 'starboard'} side is stronger, so the boat pulls off line. Even up the power.`);
    if (rs[0].rhythm < 80) out.push(`Everyone follows the stroke seat. ${esc(rs[0].name)}'s rhythm is only ${rs[0].rhythm}.`);
    const heavy = seats.map((s, i) => s.role === 'bow' && rs[i].kg > 82 ? rs[i] : 0).filter(Boolean);
    if (heavy.length) out.push(`${heavy.map(r => esc(r.name)).join(' and ')} ${heavy.length > 1 ? 'are' : 'is'} heavy for the bow.`);
    if (cr.E < 70) out.push('Endurance is low. Expect to row at a lower rate or fade late.');
    if (rs.some(r => r.tired > 24)) out.push('Tired legs in the boat. Someone fresh could be faster.');
    return out.length ? out.slice(0, 3) : [`This crew suits the day. ${c.wp > 0.6 ? 'Let the power do the work.' : 'Row it clean.'}`];
  }

  /* ---------- sound ---------- */
  let ac = null;
  function beep(freq, len, vol, type = 'sine', to = freq) {
    if (st.set.mute) return;
    try {
      ac = ac || new AudioContext(); if (ac.state === 'suspended') ac.resume();
      const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
      o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
      o.connect(g).connect(ac.destination); o.start(); o.stop(t + len);
    } catch { /* no audio available */ }
  }

  /* ---------- race ---------- */
  function startRace() {
    if (!full()) return;
    const reg = st.reg, r = S.rng((Math.random() * 1e9) | 0), c = cond();
    const me = S.makeBoat(reg.boat, crewNow(), { id: 'you', me: true, name: st.set.club, color: st.set.color, looks: [...st.seats, st.cox].map(byId) });
    const them = reg.races[0].map(i => S.rivalBoat(reg.boat, Object.assign({}, reg.rivals[i]), r));
    if (reg.boat === 4) them.forEach(b => { b.looks = b.looks.slice(0, 5); });
    const boats = S.shuffle(them, r); boats.splice(2 + Math.floor(r() * 2), 0, me);
    race = { boats, me, c, r, phase: 'intro', wait: 0, judged: 0, tally: { perfect: 0, good: 0, ok: 0, miss: 0 }, run: 0, last: 0, t: 0, said: '', until: 0, marks: {}, ranks: [], after: 0, back: 'intro' };
    app.hidden = true; $('race').hidden = false; document.body.style.overflow = 'hidden';
    card(`<h2>${S.ROUNDS[reg.round].name}, lane ${boats.indexOf(me) + 1}</h2><p>${c.name}. ${c.tip}</p>
      <ul><li><b>Catch:</b> press Space, or tap the dial or the water, as the red marker reaches the top. Clean catches make the boat run. Early, late or missed ones slow it.</li>
      <li><b>Stroke rate:</b> up and down arrows, or + and −. Higher is faster and burns energy quicker.</li>
      <li><b>Power ten:</b> press P for ten hard strokes. You have two.</li></ul>
      <label><input type="checkbox" id="auto" ${st.set.auto ? 'checked' : ''}> Let the crew time the catch (steady, never perfect)</label>
      <div class="acts"><button class="go" id="begin">Start the race</button><button id="ashore">Back to the crew</button></div>`);
    $('begin').onclick = () => { st.set.auto = $('auto').checked; save(); $('veil').hidden = true; race.phase = 'set'; race.wait = 0; say('Attention'); beep(330, 0.25, 0.08); document.activeElement?.blur(); };
    $('ashore').onclick = leave;
    $('begin').focus();
    $('strip').innerHTML = boats.map(b => `<i class="${b.me ? 'me' : ''}" style="background:${b.color}"></i>`).join('');
    hud(); requestAnimationFrame(loop);
  }
  function card(html) { $('card').innerHTML = html; $('veil').hidden = false; }
  function leave() { race = null; app.hidden = false; $('race').hidden = true; document.body.style.overflow = ''; show('crew'); }
  function say(t, secs = 2.2) { if (race.said !== t) { race.said = t; $('call').textContent = t; } race.until = race.t + secs; }

  function pause(on) {
    if (!race) return;
    if (on && (race.phase === 'go' || race.phase === 'set')) {
      race.back = race.phase; race.phase = 'pause';
      card('<h2>Paused</h2><div class="acts"><button class="go" id="on">Carry on</button><button id="quit">Leave the race</button></div><p>If you leave, you can change your crew and row this race again.</p>');
      $('on').onclick = () => pause(false); $('quit').onclick = leave; $('on').focus();
    } else if (!on && race.phase === 'pause') { race.phase = race.back; $('veil').hidden = true; document.activeElement?.blur(); }
  }

  const windows = () => { const k = (0.8 + race.me.T / 250) * race.c.win; return { perfect: 0.085 * k, good: 0.17 * k, ok: 0.28 * k }; };
  const WORDS = { perfect: 'Clean', good: 'Good', ok: 'Scrappy', miss: 'Missed' };

  function judge(kind, n, err = 0) {
    const m = race.me; race.judged = n; race.tally[kind]++; m.q = S.Q[kind];
    race.run = kind === 'perfect' ? race.run + 1 : 0;
    $('judge').textContent = race.run > 2 ? 'Clean ×' + race.run : kind === 'ok' || (kind === 'miss' && err) ? (err < 0 ? 'Early' : 'Late') : WORDS[kind];
    beep(...{ perfect: [520, 0.12, 0.09, 'sine', 780], good: [420, 0.1, 0.07], ok: [230, 0.1, 0.06, 'triangle'], miss: [130, 0.18, 0.08, 'triangle', 80] }[kind]);
  }
  function tap() {
    if (!race || race.phase !== 'go' || st.set.auto || race.me.done) return;
    const m = race.me, n = Math.round(m.cyc);
    if (n < 1 || n <= race.judged) return;
    const err = (m.cyc - n) * 60 / m.rate, w = windows(), a = Math.abs(err);
    judge(a <= w.perfect ? 'perfect' : a <= w.good ? 'good' : a <= w.ok ? 'ok' : 'miss', n, err);
  }
  function setRate(d) { if (race && race.phase === 'go' && !race.me.done) { race.me.rate = S.clamp(Math.round(race.me.rate) + d, S.MIN_RATE, S.MAX_RATE); } }
  function ten() { if (race && race.phase === 'go' && S.callTen(race.me)) { say('Power ten, in one… now!', 3); beep(300, 0.35, 0.1, 'sawtooth', 600); } }

  const ranked = () => [...race.boats].sort((a, b) => (a.done && b.done ? a.time - b.time : b.x - a.x));

  function loop(now) {
    if (!race) return;
    const dt = Math.min(0.05, race.last ? (now - race.last) / 1000 : 0); race.last = now;
    const { me, c } = race;
    if (race.phase !== 'pause') race.t += dt;
    if (race.phase === 'set') {
      race.wait += dt;
      if (race.wait > 1.8) { race.phase = 'go'; say('Go!', 1.4); beep(440, 0.7, 0.12, 'square'); }
    } else if (race.phase === 'go') {
      for (const b of race.boats) { S.step(b, dt * S.SCALE, c); if (b !== me) S.drive(b, c, race.r); }
      if (!me.done) {
        if (st.set.auto) { if (me.newStroke) { me.q = S.Q.auto; $('judge').textContent = 'Steady'; beep(300, 0.08, 0.05); } }
        else if (me.cyc > race.judged + 1 + 0.4) judge('miss', race.judged + 1);
        const half = Math.floor(me.x / 500);
        if (half > race.ranks.length) race.ranks.push(ranked().indexOf(me) + 1);
        coxCalls();
      } else {
        if (race.ranks.length < 4) { race.ranks.push(ranked().indexOf(me) + 1); say(`Finished ${ord(race.ranks[3])}`, 9); beep(660, 0.6, 0.12, 'square'); }
        race.after += dt;
        if (race.after > 2.6) return end();
      }
    }
    if (race.said && race.t > race.until) { race.said = ''; $('call').textContent = ''; }
    hud(); paint(); requestAnimationFrame(loop);
  }

  function coxCalls() {
    const { me, marks } = race, once = (k, when, text) => { if (when && !marks[k]) { marks[k] = 1; say(text); } };
    const rank = ranked().indexOf(me) + 1;
    once('settle', me.x > 170, 'Lengthen. Find the rhythm.');
    once('half', me.x > 1000, `Halfway, ${ord(rank)}.`);
    once('last', me.x > 1500, me.energy > 0.3 ? 'Last 500. Take the rate up!' : 'Last 500. Hold it together!');
    once('home', me.x > 1800, 'Last 200. Empty the tank!');
    once('empty', me.energy < 0.02 && me.x < 1950, 'Legs are gone. Keep it tidy.');
    if (!race.said && me.x > 400 && me.x < 1400 && me.rate > S.lastingRate(me, race.c) + 2.5) once('hot' + Math.floor(me.x / 400), true, 'Too hot. This rate won’t last.');
  }

  function arc(half) {                                             // half-width in turns, centred on the top
    const a = Math.min(0.49, half) * Math.PI * 2, x = 48 * Math.sin(a), y = 60 - 48 * Math.cos(a);
    return `M${60 - x} ${y}A48 48 0 ${a > Math.PI / 2 ? 1 : 0} 1 ${60 + x} ${y}`;
  }
  function hud() {
    const { me, boats, c } = race, order = ranked(), pos = order.indexOf(me), other = order[pos ? 0 : 1];
    $('place').textContent = me.x > 5 ? ord(pos + 1) : '–';
    const d = Math.round(Math.abs(other.x - me.x));
    $('gap').textContent = me.x < 5 ? 'On the start' : me.done ? 'Finished' : pos ? (d ? `${d} m off the lead` : 'Level with the lead') : d ? `Leading by ${d} m` : 'Just in front';
    $('dist').textContent = Math.max(0, Math.round(S.DIST - me.x)) + ' m to go';
    $('time').textContent = S.clock(me.done ? me.time : me.t);
    $('sound').textContent = st.set.mute ? 'Sound off' : 'Sound on';
    [...$('strip').children].forEach((e, i) => { e.style.left = Math.min(100, boats[i].x / S.DIST * 100) + '%'; });
    $('rate').textContent = Math.round(me.rate);
    $('fuel').style.width = me.energy * 100 + '%'; $('fuel').classList.toggle('low', me.energy < 0.2);
    const lr = S.lastingRate(me, c);
    $('lasts').textContent = me.done ? 'Easy there' : me.energy < 0.01 ? 'Out of energy' : lr < S.MIN_RATE ? 'Energy won’t last at any rate' : `Energy lasts to the line at ${Math.min(S.MAX_RATE, Math.floor(lr))}`;
    $('tens').textContent = me.tenLeft ? me.tenLeft + ' to go' : me.tens ? me.tens + ' left' : 'None left';
    $('ten').disabled = !me.tens || me.tenLeft > 0 || me.done;
    const w = windows(), f = me.rate / 60;
    $('okay').setAttribute('d', arc(w.good * f)); $('sweet').setAttribute('d', arc(w.perfect * f));
    $('hand').setAttribute('transform', `rotate(${(me.cyc % 1) * 360} 60 60)`);
  }
  function paint() {
    const [g, w, h] = fitCanvas($('water')), b = S.BOATS[st.reg.boat], me = race.me;
    const floor = $('deck').offsetHeight, near = Math.max(8, Math.min(24, w / (b.len * 2.5), (h - floor) / 24));
    // ease the camera out so the closest two rivals stay in shot
    const gaps = race.boats.filter(x => x !== me).map(x => Math.abs(x.x - me.x)).sort((a, z) => a - z);
    const want = S.clamp(w * 0.44 / (b.len * 0.8 + gaps[1]) / 1.1, near * 0.55, near), u = race.u = (race.u || near) + (want - (race.u || near)) * 0.03;
    draw(g, w, h, {
      cam: me.x - b.len * 0.3, ref: me.x, u, cond: st.reg.conds[st.reg.round], t: race.t, len: b.len, seats: b.seats.length, dist: S.DIST, floor, horizon: 0.32,
      still: race.phase !== 'go', boats: race.boats.map(x => ({ x: x.x, phase: x.cyc, color: x.color, looks: x.looks, name: x.name, me: x.me }))
    });
  }

  function end() {
    const { me, boats, c, r, tally, ranks } = race, reg = st.reg, left = me.energy;
    const order = S.finish(boats, c, r, me), adv = S.advance(reg, order.map(b => b.id), r), n = tally.perfect + tally.good + tally.ok + tally.miss;
    st.result = {
      round: reg.round, pos: order.indexOf(me) + 1, ranks, left, clean: n ? (tally.perfect + tally.good) / n : null, tensLeft: me.tens,
      table: order.map(b => ({ name: b.name, color: b.color, time: b.time, me: !!b.me, style: b.me ? '' : S.STYLES[b.style].name })),
      others: adv.others.map(o => o.map(x => ({ name: reg.rivals[x.id].name, time: x.time }))), inIt: adv.inIt
    };
    if (adv.inIt) { reg.squad = S.tire(reg.squad, st.seats, left); reg.round++; reg.races = adv.races; }
    race = null; app.hidden = false; $('race').hidden = true; document.body.style.overflow = ''; active = 0; show('result');
  }

  /* ---------- result ---------- */
  function result() {
    const x = st.result, rd = S.ROUNDS[x.round], fin = x.round === 2, medal = fin && ['Gold', 'Silver', 'Bronze'][x.pos - 1], club = esc(st.set.club);
    const lead = x.table[0].time, behind = x.pos > 1 ? x.table[x.pos - 1].time - lead : 0;
    const h = medal ? `${medal} for ${club}` : fin ? `${ord(x.pos)} in the final` : x.inIt ? `${ord(x.pos)}, and through to the ${S.ROUNDS[x.round + 1].name.toLowerCase()}` : `${ord(x.pos)}, and out of the regatta`;
    const notes = [];
    if (x.clean !== null) notes.push(`<b>${Math.round(x.clean * 100)}% clean or good catches.</b> ${x.clean > 0.85 ? 'The boat ran beautifully.' : x.clean > 0.6 ? 'Solid, with time still to find.' : 'Lowering the rate gives you longer between catches.'}`);
    notes.push(x.left > 0.12 ? `<b>${Math.round(x.left * 100)}% energy left at the line.</b> ${x.inIt && x.pos <= 2 ? 'Good saving: fresher legs for the next round.' : 'You could have rated higher.'}` : x.left < 0.01 ? '<b>The tank ran dry before the line.</b> A crew with no energy left loses speed fast.' : `<b>${Math.round(x.left * 100)}% energy left at the line.</b> Judged about right.`);
    if (x.tensLeft) notes.push(`<b>${x.tensLeft} power ten${x.tensLeft > 1 ? 's' : ''} unused.</b> Call them when you want to make a move.`);
    if (x.inIt) notes.push('<b>Legs carry over.</b> Rowers who raced are tired, and those who sat out are fresh. Check the crew before the next round.');
    const c = [['#c3ccd0', 2, 120, 90], ['#f2c230', 1, 200, 130], ['#c98549', 3, 280, 64]];
    app.innerHTML = `<header class="band head"><div><h1>${h}</h1><p>${x.pos > 1 ? `${behind.toFixed(1)} seconds behind ${esc(x.table[0].name)}.` : `Won by ${(x.table[1].time - lead).toFixed(1)} seconds from ${esc(x.table[1].name)}.`}</p></div>
      <div class="acts">${x.inIt ? `<button class="go" id="next">Pick the crew for the ${S.ROUNDS[x.round + 1].name.toLowerCase()}</button>` : '<button class="go" id="again">New regatta</button>'}</div></header>
    ${fin ? `<div id="podium"><svg viewBox="0 0 400 200" role="img" aria-label="Podium: ${x.table.slice(0, 3).map(t => esc(t.name)).join(', ')}">${c.map(([m, p, px, ht]) => { const t = x.table[p - 1]; return `<rect x="${px - 39}" y="${200 - ht}" width="78" height="${ht}" fill="${t.me ? '#fff' : '#d7eeee'}"/><text x="${px}" y="${200 - ht + 18}" text-anchor="middle" font-size="10" font-weight="700" fill="#07313a">${esc(t.name)}</text><path d="M${px - 9} ${200 - ht - 48}l9 18 9-18z" fill="${t.color}" stroke="#fff"/><circle cx="${px}" cy="${200 - ht - 18}" r="14" fill="${m}"/><text x="${px}" y="${200 - ht - 13}" text-anchor="middle" font-size="14" font-weight="800" fill="#07313a">${p}</text>`; }).join('')}</svg></div>` : ''}
    <section class="band table"><div class="two"><div><h2>${rd.name} result</h2>${x.table.map((t, i) => `<div class="res ${t.me ? 'me' : ''} ${i + 1 === rd.through ? 'cut' : ''}"><b>${i + 1}</b><i style="background:${t.color}"></i><span>${esc(t.name)}</span><span>${S.clock(t.time)}</span><span>${i ? '+' + (t.time - lead).toFixed(1) : ''}</span></div>`).join('')}
      ${rd.through ? `<p class="note">Crews above the red line go through.</p>` : ''}</div>
      <div><h2>Your race</h2><div class="splits">${x.ranks.map((p, i) => `<p><b>${ord(p)}</b>${i === 3 ? 'finish' : (i + 1) * 500 + '\u00a0m'}</p>`).join('')}</div><ul>${notes.map(t => `<li>${t}</li>`).join('')}</ul></div></div></section>
    ${x.others.length ? `<section class="band rivers others"><h2>Also through</h2>${x.others.map(o => `<p>${o.slice(0, rd.through).map(t => `${esc(t.name)} ${S.clock(t.time)}`).join(', ')}</p>`).join('')}</section>` : ''}`;
    if ($('next')) $('next').onclick = () => { st.result = null; show('crew'); };
    if ($('again')) $('again').onclick = () => { st.reg = st.result = null; show('title'); };
  }

  /* ---------- wiring ---------- */
  addEventListener('keydown', e => {
    if (!race || $('race').hidden) return;
    if (e.key === 'Escape') { pause(race.phase !== 'pause'); return; }
    if (race.phase !== 'go') return;
    const on = document.activeElement, aux = on && (on.id === 'pause' || on.id === 'sound');
    if (e.code === 'Space' && !aux) { e.preventDefault(); if (!e.repeat) tap(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setRate(1); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setRate(-1); }
    else if (e.key === 'p' || e.key === 'P') ten();
  });
  // Space is the catch, so a focused button must not also click on key-up.
  addEventListener('keyup', e => { if (e.code === 'Space' && race?.phase === 'go' && !['pause', 'sound'].includes(document.activeElement?.id)) e.preventDefault(); });
  $('dial').addEventListener('pointerdown', e => { e.preventDefault(); tap(); });
  $('water').addEventListener('pointerdown', tap);
  $('up').onclick = () => setRate(1); $('down').onclick = () => setRate(-1); $('ten').onclick = ten;
  $('pause').onclick = () => pause(true);
  $('sound').onclick = () => { st.set.mute = !st.set.mute; save(); hud(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });

  function start(kept) {
    try { kept = kept?.v === 1 ? kept : JSON.parse(localStorage.getItem(KEY)); } catch { kept = null; }
    if (kept?.v === 1) st = Object.assign(fresh(), kept);
    show(st.reg ? st.screen : 'title');
  }
  const hot = window.claude?.hot;
  hot?.snapshot?.(() => st);
  if (hot?.ready) hot.ready(start); else start(hot?.data);
}
