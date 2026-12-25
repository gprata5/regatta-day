/* Screens, input and the race loop. Rules live in sim.js, drawing in scene.js. */
{
  const S = window.Sim, { draw, face } = window.Scene;
  const $ = id => document.getElementById(id), app = $('app');
  const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const ord = n => n + (['th', 'st', 'nd', 'rd'][n] || 'th');
  const KEY = 'regatta-v1', COLORS = [['Red', '#e0382a'], ['Navy', '#173a8a'], ['Green', '#1d8a4e'], ['Purple', '#7b2d8b'], ['Pink', '#e96a9a'], ['Black', '#1c2226']];
  const calm = matchMedia('(prefers-reduced-motion:reduce)');
  const fresh = () => ({ v: 1, screen: 'title', set: { mode: 'regatta', sq: 'w', college: 0, div: 1, boat: 8, level: 'club', club: 'Riverside', color: COLORS[0][1], auto: false, mute: false, roster: { w: [], m: [], c: [] } }, reg: null, draft: null, seats: [], cox: null, sort: 'fit', result: null });
  let st = fresh(), active = 0, race = null, heroRaf = 0;

  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch { /* private mode: play on without saving */ } };
  const boat = () => S.BOATS[st.reg.boat];
  const byId = id => st.reg.squad.find(p => p.id === id) || st.reg.coxes.find(p => p.id === id);
  const isBumps = () => st.reg?.kind === 'bumps';
  const condKey = () => st.reg.conds[isBumps() ? Math.min(st.reg.day, S.DAYS - 1) : st.reg.round];
  const cond = () => S.CONDS[condKey()];
  /* The player's name and colours: their college in the bumps, their own club in a regatta. */
  const kit = () => (isBumps() ? S.COLLEGES[st.reg.college] : { name: st.set.club, color: st.set.color, trim: st.set.color, trim2: st.set.color });
  const crewOf = id => (id === 'you' ? kit() : st.reg.rivals[id]);
  const blade = k => `<i class="bl" style="background:linear-gradient(${k.trim} 25%,${k.color} 25% 75%,${k.trim2} 75%)"></i>`;
  const full = () => boat().seats.every((_, i) => st.seats[i]) && st.cox;
  const crewNow = () => S.rate(st.reg.boat, st.seats.map(byId), byId(st.cox));

  function show(screen, keepScroll) {
    st.screen = screen; save(); cancelAnimationFrame(heroRaf);
    ({ title, crew, names, result })[screen]();
    if (!keepScroll) scrollTo(0, 0);
  }

  /* ---------- title ---------- */
  function title() {
    const o = st.set, colleges = S.COLLEGES.map((c, i) => [i, c.name]).sort((a, b) => a[1].localeCompare(b[1])), radio = (name, list) => list.map(([v, l]) => `<label><input type="radio" name="${name}" id="${name}-${v}" value="${v}" ${String(o[name]) === String(v) ? 'checked' : ''}><span>${l}</span></label>`).join('');
    app.innerHTML = `<div id="title"><div><canvas id="hero" role="img" aria-label="Rowing eights on a river at dawn"></canvas><h1>Regatta day</h1></div>
    <form id="setup" class="band"><div class="opts mode">${radio('mode', [['regatta', 'Regatta'], ['bumps', 'Oxford bumps']])}</div><p id="blurb"></p>
    <div class="fields">
      <div data-m="bumps"><label class="t" for="college">College</label><div class="pickc"><span id="cblade"></span><select id="college">${colleges.map(([i, n]) => `<option value="${i}" ${+o.college === i ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></div></div>
      <fieldset><legend>Crew</legend><div class="opts">${radio('sq', [['w', 'Women'], ['m', 'Men']])}</div></fieldset>
      <fieldset data-m="bumps"><legend>Start in</legend><div class="opts">${radio('div', [[0, 'Division I'], [1, 'II'], [2, 'III']])}</div></fieldset>
      <fieldset data-m="regatta"><legend>Boat</legend><div class="opts">${radio('boat', [[8, 'Eight'], [4, 'Coxed four']])}</div></fieldset>
      <fieldset><legend>Level</legend><div class="opts">${radio('level', Object.entries(S.LEVELS).map(([k, l]) => [k, l.name]))}</div><p class="note" id="lnote"></p></fieldset>
      <div data-m="regatta"><label class="t" for="club">Club name</label><input id="club" maxlength="18" autocomplete="off" value="${esc(o.club)}"></div>
      <fieldset data-m="regatta"><legend>Club colour</legend><div class="opts sw">${COLORS.map(([n, c]) => `<label style="--c:${c}"><input type="radio" name="color" value="${c}" id="col-${n}" aria-label="${n}" ${o.color === c ? 'checked' : ''}><span></span></label>`).join('')}</div></fieldset>
    </div>
    <div class="acts"><button class="go" id="new"></button>${st.reg ? `<button type="button" id="resume">Back to ${isBumps() ? esc(kit().name) + ' in the bumps' : 'your regatta'}</button>` : ''}</div></form></div>`;
    const f = $('setup'), read = () => {
      o.mode = f.mode.value; o.sq = f.sq.value; o.college = +$('college').value; o.div = +f.div.value; o.boat = +f.boat.value; o.level = f.level.value; o.color = f.color.value; o.club = $('club').value.trim() || 'Riverside';
      $('lnote').textContent = S.LEVELS[o.level].note; save();
      const b = o.mode === 'bumps';
      f.querySelectorAll('[data-m]').forEach(e => { e.hidden = e.dataset.m !== o.mode; });
      $('new').textContent = b ? 'Start Summer Eights' : 'New regatta'; $('cblade').innerHTML = blade(S.COLLEGES[o.college]);
      $('blurb').textContent = b ? 'Four days on the Isis. Crews start in single file, a length and a half apart. Catch the boat ahead before the one behind catches you, and you swap places tomorrow. Bump every day to win blades.'
        : 'Pick your rowers, put each one in the right seat, then race 2,000 metres. Get through the heat and the semi-final to row for the medals.';
    };
    f.addEventListener('input', read); read();
    f.addEventListener('submit', e => {
      e.preventDefault(); read();
      const seed = Math.floor(Math.random() * 1e9);
      if (o.mode === 'bumps') { st.reg = S.newBumps({ level: o.level, college: o.college, div: o.div, sq: o.sq, seed }); S.nextBumpRace(st.reg, S.rng(seed + 1)); }
      else st.reg = S.newRegatta({ boat: o.boat, level: o.level, sq: o.sq, seed });
      useRoster();
      st.seats = boat().seats.map(() => null); st.cox = null; st.result = null; active = 0; show('crew');
    });
    if ($('resume')) $('resume').onclick = () => show(st.result ? 'result' : 'crew');
    const cv = $('hero'), t0 = performance.now(), looks = i => Array.from({ length: 9 }, (_, k) => ({ skin: (k * 5 + i) % 6, hair: (k * 7 + i * 2) % 6, cut: (k + i) % 6 }));
    const lk = [0, 1, 2].map(looks);
    const frame = now => {
      if (!cv.isConnected) return;
      const [g, w, h] = fitCanvas(cv), t = calm.matches ? 2 : (now - t0) / 1000, u = Math.max(9, Math.min(w / 36, h / 13)), n = o.mode === 'bumps' ? 8 : o.boat, k = o.mode === 'bumps' ? S.COLLEGES[o.college] : { color: o.color };
      draw(g, w, h, {
        cam: t * 5, u, cond: 'calm', t, len: S.BOATS[n].len, seats: n, horizon: 0.55, boats: [
          { x: t * 5 + 1 + Math.sin(t * 0.3) * 2, phase: t * 0.55 + 0.1, color: '#f4b400', looks: lk[0] },
          { x: t * 5 + 9, phase: t * 0.55, color: k.color, trim: k.trim, trim2: k.trim2, looks: lk[1], me: true }]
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
  const SIDE = { P: 'Stroke side', S: 'Bow side', B: 'Both sides' };
  const bar = v => `<span class="track"><i style="width:${v}%"></i></span>`;
  const statRow = (l, v) => `<span class="st">${l}${bar(v)}<b>${v}</b></span>`;

  function crew() {
    const reg = st.reg, seats = boat().seats, bumps = isBumps(), rd = bumps ? null : S.ROUNDS[reg.round], c = cond(), k = kit(), col = k.color;
    const isCox = active === seats.length, seat = seats[active];
    const slot = i => {
      const cx = i === seats.length, s = seats[i], p = byId(cx ? st.cox : st.seats[i]), wrong = p && !cx && !S.sideOk(p, s);
      return `<button class="seat ${cx ? 'C' : s.side}" data-seat="${i}" aria-pressed="${i === active}" style="--c:${col};--t:${k.trim};--u:${k.trim2}">
        ${p ? face(p, col, k.trim) : '<span class="hole"></span>'}<span class="nm">${cx ? 'Cox' : s.n + (/^(Stroke|Bow)$/.test(s.name) ? ' ' + s.name : '')}</span>
        <span class="who">${p ? esc(p.name.split(' ')[0]) : 'Empty'}</span><b class="ft ${wrong ? 'bad' : ''}">${p ? (wrong ? 'Wrong side' : (cx ? S.coxFit(p) : S.fit(p, s))) : ''}</b></button>`;
    };
    const list = isCox ? [...reg.coxes].sort((a, b) => S.coxFit(b) - S.coxFit(a))
      : [...reg.squad].sort((a, b) => st.sort === 'fit' ? S.fit(b, seat) - S.fit(a, seat) : b[st.sort] - a[st.sort]);
    const card = p => {
      const i = isCox ? (p.id === st.cox ? active : -1) : st.seats.indexOf(p.id), wrong = !isCox && !S.sideOk(p, seat);
      return `<button class="rower ${i >= 0 ? 'in' : ''}" data-id="${p.id}" ${matchMedia('(pointer:fine)').matches ? 'draggable="true"' : ''}>${face(p, col, k.trim)}
        <span><h3>${esc(p.name)}</h3><small>${isCox ? 'Cox' : p.type}, ${p.kg} kg</small><small>${isCox ? (i >= 0 ? 'In the boat' : 'Ashore') : (wrong ? `<em>${SIDE[p.side]} only</em>` : SIDE[p.side]) + (i >= 0 ? ', in seat ' + seats[i].n : '')}</small></span>
        <span class="fit"><b>${isCox ? S.coxFit(p) : S.fit(p, seat)}</b>fit</span>
        <span class="bs">${isCox ? statRow('Steering', p.steering) + statRow('Calls', p.calls)
        : statRow('Power', p.power) + statRow('Technique', p.technique) + statRow('Endurance', p.endurance) + statRow('Rhythm', p.rhythm)}</span>
        ${p.tired ? `<small style="grid-column:1/-1">${p.tired > 24 ? '<em>Tired</em>' : 'A little tired'}: rowing ${Math.round((1 - S.form(p)) * 100)}% below their best</small>` : ''}</button>`;
    };
    const ok = full(), cr = ok && crewNow(), left = seats.filter((_, i) => !st.seats[i]).length + (st.cox ? 0 : 1);
    const me = ok && S.predict(reg.boat, cr, c);
    let head, note;
    if (bumps) {
      const ids = S.divCrews(reg.order, reg.div), at = ids.indexOf('you'), a = ids[at - 1], z = ids[at + 1], est = id => S.clock(S.predict(8, reg.rivals[id], c));
      head = [`${S.DAY[reg.day]}: pick your crew`, `${esc(k.name)} start ${ord(at + 1)} in Division ${'I'.repeat(reg.div + 1)}${at === S.DIV ? ', as the sandwich boat' : ''}.`];
      note = `over 2,000 m today. ${a ? `Ahead, ${esc(a)}: ${est(a)}.` : 'You are top of the division, so there is nobody to chase.'} ${z ? `Behind, ${esc(z)}: ${est(z)}.` : 'Nobody starts behind you.'}`;
    }
    const field = bumps ? [] : reg.races[0].map(i => S.predict(reg.boat, reg.rivals[i], c)).sort((a, b) => a - b);
    const meter = (l, v) => `<div class="meter">${l}${bar(v)}<b>${Math.round(v)}</b></div>`;
    app.innerHTML = `<header class="band head"><div><h1>${bumps ? head[0] : rd.name + ': pick your crew'}</h1><p>${bumps ? head[1] : rd.through ? `The first ${rd.through} of 6 crews go through.` : 'Six crews, three medals.'} <b>${c.name}.</b> ${c.tip}</p></div>
      <div class="acts"><button id="names">Use your own names</button><button id="home">Main menu</button></div></header>
    <section class="band rivers"><h2>Your boat</h2>
      <div id="hull" style="--n:${seats.length + 1}">${[seats.length, ...seats.keys()].map(slot).join('')}</div>
      <div class="sum"><p class="pred">${bumps ? `<b>${ok ? S.clock(me) : left + ' to fill'}</b> ${ok ? 'expected time' : 'Complete the crew to see your expected time'} ${note}` : ok ? `<b>${S.clock(me)}</b> expected time today. The rest of the field: ${S.clock(field[0])} to ${S.clock(field[4])}.` : `<b>${left} to fill</b> Complete the crew to see your expected time. The rest of the field: ${S.clock(field[0])} to ${S.clock(field[4])}.`}</p>
      <div>${ok ? `<div class="meters">${meter('Power', cr.P) + meter('Timing', cr.T) + meter('Endurance', cr.E) + meter('Balance', cr.balance)}</div>` : '<p>Seats run from the stern, where the cox sits, to the bow. Stroke side rows the even seats and bow side the odd ones, so most rowers only suit half the boat.</p>'}</div></div>
      ${ok ? `<ul id="tips">${tips(cr, c).map(t => `<li>${t}</li>`).join('')}</ul>` : ''}</section>
    <section class="band squad" id="pick"><div class="bar"><div><h2>${isCox ? 'Choose a cox' : `Seat ${seat.n}${/^\d|One|Two|Three|Four|Five|Six|Seven/.test(seat.name) ? '' : ', ' + seat.name.toLowerCase()}`}</h2>
        <p>${isCox ? 'Steering keeps the boat straight. Calls make each push for ten stronger.' : `${S.ROLE[seat.role].label}, ${SIDE[seat.side].toLowerCase()}. Wants: ${S.ROLE[seat.role].wants.toLowerCase()}.`}</p></div>
      <div class="acts">${(isCox ? st.cox : st.seats[active]) ? '<button id="drop">Empty this seat</button>' : ''}<button id="quick">Quick fill</button>
      ${isCox ? '' : `<label>Sort by <select id="sort">${[['fit', 'Fit for this seat'], ['power', 'Power'], ['endurance', 'Endurance'], ['technique', 'Technique'], ['rhythm', 'Rhythm']].map(([v, l]) => `<option value="${v}" ${st.sort === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>`}</div></div>
      <div id="cards">${list.map(card).join('')}</div></section>
    <footer id="foot" class="band"><span>${ok ? 'Crew ready' : `<b>${isCox ? 'Choose a cox' : `Choosing seat ${seat.n}, ${SIDE[seat.side].toLowerCase()}`}</b><br>${left} to fill`}</span><button class="go" id="torace" ${ok ? '' : 'disabled'}>${bumps ? 'Row to the start' : 'Go to the start'}</button></footer>`;

    const again = focus => { const y = scrollY; show('crew', true); scrollTo(0, y); focus && document.querySelector(focus)?.focus({ preventScroll: true }); };
    const put = (id, i) => {
      const cx = i === seats.length;
      if (cx !== !!byId(id).cox) return;
      if (cx) st.cox = id;
      else { const from = st.seats.indexOf(id); if (from >= 0) st.seats[from] = st.seats[i]; st.seats[i] = id; }
      const next = [...seats.keys(), seats.length].find(k => !(k === seats.length ? st.cox : st.seats[k]));
      active = next ?? i; again(`[data-seat="${active}"]`);
      if (innerWidth <= 760) $(next === undefined ? 'hull' : 'pick').scrollIntoView();   // back to the best fits, or the finished boat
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
    $('names').onclick = () => { st.draft = null; show('names'); };
    $('quick').onclick = () => { st.seats = S.quickFill(reg.boat, reg.squad); st.cox = [...reg.coxes].sort((a, b) => S.coxFit(b) - S.coxFit(a))[0].id; again('#quick'); };
    if ($('drop')) $('drop').onclick = () => { if (isCox) st.cox = null; else st.seats[active] = null; again(`[data-seat="${active}"]`); };
    if ($('sort')) $('sort').onchange = e => { st.sort = e.target.value; again('#sort'); };
    $('torace').onclick = startRace;
  }

  function tips(cr, c) {
    const out = [], seats = boat().seats, rs = st.seats.map(byId);
    const wrong = seats.filter((s, i) => !S.sideOk(rs[i], s)).map(s => s.n);
    if (wrong.length) out.push(`Seat${wrong.length > 1 ? 's' : ''} ${wrong.join(', ')}: rowing on the wrong side costs 14% of every stat.`);
    if (cr.balance < 85) out.push(`${cr.lean > 0 ? 'Stroke side' : 'Bow side'} is stronger, so the boat pulls off line. Even up the power.`);
    if (rs[0].rhythm < 80) out.push(`Everyone follows the stroke seat. ${esc(rs[0].name)}'s rhythm is only ${rs[0].rhythm}.`);
    const heavy = seats.map((s, i) => s.role === 'bow' && S.heavy(rs[i]) > 2 ? rs[i] : 0).filter(Boolean);
    if (heavy.length) out.push(`${heavy.map(r => esc(r.name)).join(' and ')} ${heavy.length > 1 ? 'are' : 'is'} heavy for the bow.`);
    if (cr.E < 70) out.push('Endurance is low. Expect to row at a lower rate or fade late.');
    if (rs.some(r => r.tired > 24)) out.push('Tired legs in the boat. Someone fresh could be faster.');
    return out.length ? out.slice(0, 3) : [`This crew suits the day. ${c.wp > 0.6 ? 'Let the power do the work.' : 'Row it clean.'}`];
  }

  /* ---------- your own names ---------- */
  const useRoster = () => {
    const { reg } = st, ros = st.set.roster;
    reg.squad = S.applyRoster(reg.squad, ros[reg.sq || 'm']); reg.coxes = S.applyRoster(reg.coxes, ros.c);
  };
  function names() {
    const reg = st.reg, k = kit(), sq = reg.sq || 'm', people = [...reg.squad, ...reg.coxes];
    const row = (p, i) => `<label class="nm-row" for="name-${p.id}">${face(p, k.color, k.trim)}<span><small>${p.cox ? `Cox, steering ${p.steering}, calls ${p.calls}` : `${p.type}, ${SIDE[p.side].toLowerCase()}`}</small>
      <input id="name-${p.id}" data-i="${i}" maxlength="${S.NAME_MAX}" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="next" placeholder="${esc(S.invented(p))}" value="${esc(st.draft?.[i] ?? (p.born ? p.name : ''))}"></span></label>`;
    app.innerHTML = `<form id="roster"><header class="band head"><div><h1>Name your crew</h1><p>Type a name for anyone you like. Leave a box empty to keep the invented name. To fill several at once, paste a list with one name on each line.</p></div></header>
    <section class="band squad"><h2>Rowers</h2><div class="nm-grid">${reg.squad.map(row).join('')}</div><h2>Coxes</h2><div class="nm-grid">${reg.coxes.map((p, i) => row(p, i + reg.squad.length)).join('')}</div>
      <p class="note">Names are kept in this browser and used again when you start a new regatta or bumps week.</p></section>
    <footer id="foot" class="band"><button type="button" id="clear">Clear all</button><span class="acts"><button type="button" id="back">Cancel</button><button class="go">Save names</button></span></footer></form>`;
    const boxes = [...app.querySelectorAll('[data-i]')], keep = () => { st.draft = boxes.map(b => b.value); save(); };
    const leaveNames = () => { st.draft = null; show('crew'); };
    boxes.forEach((b, i) => {
      b.oninput = keep;
      b.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); (boxes[i + 1] || app.querySelector('.go')).focus(); } };
      b.onpaste = e => {
        const list = (e.clipboardData?.getData('text') || '').split(/[\r\n\t]+/).map(S.cleanName).filter(Boolean);
        if (list.length < 2) return;
        e.preventDefault(); list.slice(0, boxes.length - i).forEach((n, j) => { boxes[i + j].value = n; }); keep();
      };
    });
    $('clear').onclick = () => { boxes.forEach(b => { b.value = ''; }); keep(); };
    $('back').onclick = leaveNames;
    $('roster').onsubmit = e => {
      e.preventDefault();
      const now = people.map((p, i) => S.rename(p, boxes[i].value)), n = reg.squad.length, ros = st.set.roster;
      ros[sq] = S.mergeRoster(ros[sq], reg.squad, now.slice(0, n)); ros.c = S.mergeRoster(ros.c, reg.coxes, now.slice(n));
      reg.squad = now.slice(0, n); reg.coxes = now.slice(n); leaveNames();
    };
  }

  /* ---------- sound ---------- */
  let ac = null, out = null, hiss = null;
  /* A silent, looping track. While a media element is playing, iPhones treat the page as a media player, so the
     ring/silent switch no longer mutes the sounds below. The audioSession request alone isn't honoured everywhere. */
  let quiet = null;
  function silentTrack() {
    const n = 8000, v = new DataView(new ArrayBuffer(44 + n)), put = (at, t) => [...t].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
    put(0, 'RIFF'); v.setUint32(4, 36 + n, true); put(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); put(36, 'data'); v.setUint32(40, n, true);
    for (let i = 0; i < n; i++) v.setUint8(44 + i, 128);           // 8-bit silence, one second
    let bin = ''; for (let i = 0; i < v.byteLength; i++) bin += String.fromCharCode(v.getUint8(i));
    const a = new Audio('data:audio/wav;base64,' + btoa(bin));
    a.loop = true; a.preload = 'auto'; a.setAttribute('playsinline', ''); a.setAttribute('x-webkit-airplay', 'deny');
    return a;
  }
  /* Only during a race with the sound on, so it doesn't hold up your music the rest of the time. */
  function holdSound(on) {
    try {
      if (on) { quiet = quiet || silentTrack(); if (quiet.paused) quiet.play()?.catch?.(() => {}); } else if (quiet) quiet.pause();
    } catch { /* no media playback available */ }
  }
  /* Phones only let sound start from a tap or key press, and can stop it again after a call or a
     screen lock, so this runs on every one. */
  function wake() {
    // iPhones silence web audio with the ring/silent switch unless the page says it is playing media.
    try { if (navigator.audioSession) navigator.audioSession.type = st.set.mute ? 'auto' : 'playback'; } catch { /* not supported */ }
    holdSound(!st.set.mute && !!race);
    if (st.set.mute) return;
    try {
      if (!ac || ac.state === 'closed') {
        ac = new (window.AudioContext || window.webkitAudioContext)();
        out = ac.createDynamicsCompressor(); out.connect(ac.destination);
        hiss = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
        const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      if (ac.state !== 'running') ac.resume()?.catch?.(() => {});
    } catch { ac = null; /* no audio available */ }
  }
  for (const e of ['click', 'touchend', 'keydown']) addEventListener(e, wake, true);
  function play(source, len, vol) {
    const g = ac.createGain(), t = ac.currentTime + 0.005;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    source.connect(g); g.connect(out); return t;
  }
  function beep(freq, len, vol, type = 'triangle', to = freq) {
    if (st.set.mute || !ac || ac.state !== 'running') return;
    const o = ac.createOscillator(), t = play(o, len, Math.min(0.9, vol * 4));
    o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(to, t + len); o.start(t); o.stop(t + len + 0.02);
  }
  /* Filtered noise: blades going in, and the starting gun. */
  function splash(freq, len, vol) {
    if (st.set.mute || !ac || ac.state !== 'running') return;
    const n = ac.createBufferSource(), f = ac.createBiquadFilter(); n.buffer = hiss;
    f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 0.7; n.connect(f);
    const t = play(f, len, vol); n.start(t, Math.random() * 0.5); n.stop(t + len + 0.02);
  }
  const chime = () => { beep(520, 0.14, 0.1); setTimeout(() => beep(780, 0.2, 0.1), 130); };

  /* ---------- race ---------- */
  function startRace() {
    if (!full()) return;
    if (isBumps()) return startBumps();
    const reg = st.reg, r = S.rng((Math.random() * 1e9) | 0), c = cond();
    const me = S.makeBoat(reg.boat, crewNow(), myBoat());
    const them = reg.races[0].map(i => S.rivalBoat(reg.boat, Object.assign({}, reg.rivals[i]), r));
    if (reg.boat === 4) them.forEach(b => { b.looks = b.looks.slice(0, 5); });
    const boats = S.shuffle(them, r); boats.splice(2 + Math.floor(r() * 2), 0, me);
    enter({ boats, me, c, r }, `<h2>${S.ROUNDS[reg.round].name}, lane ${boats.indexOf(me) + 1}</h2><p>${c.name}. ${c.tip}</p>`);
  }
  const myBoat = () => { const k = kit(); return { id: 'you', me: true, name: k.name, color: k.color, trim: k.trim, trim2: k.trim2, looks: [...st.seats, st.cox].map(byId) }; };
  function startBumps() {
    const reg = st.reg, r = S.rng((Math.random() * 1e9) | 0), ids = S.divCrews(reg.order, reg.div), at = ids.indexOf('you'), c = cond();
    const me = S.makeBoat(8, crewNow(), myBoat()), boats = S.bumpBoats(reg, ids, me, r);
    boats.forEach(b => { b.aside = 0; });
    enter({ boats, me, c, r, bumps: true, at, start: ids }, `<h2>${S.DAY[reg.day]}, Division ${'I'.repeat(reg.div + 1)}</h2>
      <p>${at ? `You are chasing <b>${esc(ids[at - 1])}</b>.` : 'You are top of the division: hold them off.'} ${ids[at + 1] ? `<b>${esc(ids[at + 1])}</b> ${/ II$/.test(ids[at + 1]) ? 'is' : 'are'} chasing you.` : ''} Touch the boat ahead to bump it, and both crews stop. Nobody bumped? Row over to the finish. ${c.name}.</p>`);
  }
  function enter(props, intro) {
    race = Object.assign({ phase: 'intro', wait: 0, judged: 0, tally: { perfect: 0, good: 0, ok: 0, miss: 0 }, run: 0, last: 0, t: 0, said: '', until: 0, marks: {}, ranks: [], dt: 0, meX: props.me.x, after: 0, back: 'intro' }, props);
    const { boats } = race;
    app.hidden = true; $('race').hidden = false; document.body.style.overflow = 'hidden'; $('call').textContent = '';
    card(`${intro}
      <ul><li><b>Catch:</b> press Space, or tap the dial or the water, as the red marker reaches the top. Clean catches make the boat run. Early, late or missed ones slow it.</li>
      <li><b>Rate:</b> up and down arrows, or + and −. A higher rate is faster and burns energy quicker.</li>
      <li><b>Push for ten:</b> press P for ten hard strokes. You have two.</li></ul>
      <label><input type="checkbox" id="auto" ${st.set.auto ? 'checked' : ''}> Let the crew time the catch (steady, never perfect)</label>
      <label><input type="checkbox" id="noise" ${st.set.mute ? '' : 'checked'}> Sound on, even if your phone is on silent</label>
      <div class="acts"><button class="go" id="begin">Start the race</button><button id="ashore">Back to the crew</button></div>`);
    $('noise').onchange = () => { st.set.mute = !$('noise').checked; save(); wake(); hud(); if (!st.set.mute) setTimeout(chime, 60); };
    $('begin').onclick = () => { st.set.auto = $('auto').checked; save(); wake(); $('veil').hidden = true; race.phase = 'set'; race.wait = 0; say('Attention'); beep(330, 0.25, 0.08); document.activeElement?.blur(); };
    $('ashore').onclick = leave;
    $('begin').focus();
    $('strip').innerHTML = boats.map(b => `<i class="${b.me ? 'me' : ''}" style="background:${b.color}"></i>`).join('') + (race.bumps ? S.MARKS.map(m => `<s style="left:${m.at / S.COURSE * 100}%;width:${(m.to - m.at) / S.COURSE * 100}%"></s>`).join('') : '');
    hud(); requestAnimationFrame(loop);
  }
  function card(html) { $('card').innerHTML = html; $('veil').hidden = false; }
  function leave() { race = null; holdSound(false); app.hidden = false; $('race').hidden = true; document.body.style.overflow = ''; show('crew'); }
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
    beep(...{ perfect: [520, 0.12, 0.09, 'triangle', 780], good: [420, 0.1, 0.07], ok: [330, 0.1, 0.07], miss: [260, 0.2, 0.08, 'square', 170] }[kind]);
  }
  function tap() {
    if (!race || race.phase !== 'go' || st.set.auto || race.me.done) return;
    const m = race.me, n = Math.round(m.cyc);
    if (n < 1 || n <= race.judged) return;
    const err = (m.cyc - n) * 60 / m.rate, w = windows(), a = Math.abs(err);
    judge(a <= w.perfect ? 'perfect' : a <= w.good ? 'good' : a <= w.ok ? 'ok' : 'miss', n, err);
  }
  function setRate(d) { if (race && race.phase === 'go' && !race.me.done) { race.me.rate = S.clamp(Math.round(race.me.rate) + d, S.MIN_RATE, S.MAX_RATE); } }
  function ten() { if (race && race.phase === 'go' && S.callTen(race.me)) { say('Push for ten… now!', 3); beep(300, 0.35, 0.1, 'sawtooth', 600); } }

  const ranked = () => [...race.boats].sort((a, b) => (a.done && b.done ? a.time - b.time : b.x - a.x));

  function loop(now) {
    if (!race) return;
    const dt = Math.min(0.05, race.last ? (now - race.last) / 1000 : 0); race.last = now; race.dt = dt;
    const { me, c } = race;
    if (race.phase !== 'pause') race.t += dt;
    if (race.phase === 'set') {
      race.wait += dt;
      if (race.wait > 1.8) { race.phase = 'go'; if (race.bumps) { say('There’s the gun. Go!', 1.6); splash(900, 0.7, 0.95); beep(220, 0.35, 0.2, 'square', 60); } else { say('Go!', 1.4); beep(440, 0.7, 0.12, 'square'); } }
    } else if (race.phase === 'go' && race.bumps) {
      if (bumpFrame(dt)) return endBumps();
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
    if (race.phase === 'go' && me.newStroke && !me.done) splash(1700, 0.22, 0.35);   // blades in
    if (race.said && race.t > race.until) { race.said = ''; $('call').textContent = ''; }
    hud(); paint(); requestAnimationFrame(loop);
  }

  /* One frame of a bumps race. True once the player's race is over and the moment has sunk in. */
  function bumpFrame(dt) {
    const { me, boats, at, c, marks } = race, was = me.done, sim = dt * S.SCALE;
    if (!was && st.set.auto && me.newStroke) { me.q = S.Q.auto; $('judge').textContent = 'Steady'; beep(300, 0.08, 0.05); }
    const made = S.bumpTick(boats, sim, c, race.r, me);
    boats.forEach(b => { if (b.out) b.aside = Math.min(1, b.aside + dt * (b.id === 'you' || b.hit === 'you' || b.hitBy === 'you' ? 0 : 0.5)); });
    if (me.done) {
      if (!was) {
        say(me.hit ? (at - race.start.indexOf(me.hit) > 1 ? `Over-bump! You’ve caught ${me.hit}!` : `Bump! You’ve caught ${me.hit}!`) : me.hitBy ? `Bumped by ${me.hitBy}.` : 'Rowed over. Easy there.', 9);
        beep(me.hitBy ? 330 : 660, 0.7, 0.13, 'square', me.hitBy ? 180 : 880);
      }
      race.after += dt; return race.after > 3;
    }
    if (!st.set.auto && me.cyc > race.judged + 1 + 0.4) judge('miss', race.judged + 1);
    const once = (k, when, text, n = 0) => { if (when && !marks[k]) { marks[k] = 1; say(text); for (let i = 0; i < n; i++) setTimeout(() => race && beep(2100, 0.16, 0.05), i * 230); } };
    for (const [a, b] of made) if (a !== me && b !== me) {
      const i = race.start.indexOf(a.id), j = race.start.indexOf(b.id);
      if (j === at - 1) once('gone', true, `${b.name} have bumped out ahead. Clear water.`);
      else if (i === at + 1) once('safe', true, `${a.name} have been bumped. Nobody close behind.`);
    }
    const a = S.ahead(boats, at), z = S.behind(boats, at), ga = a ? S.clear(a, me) : 9, gz = z ? S.clear(me, z) : 9, id = a && a.id, idz = z && z.id;
    // whistles from the bank: one at a length, two at half, three at a quarter
    once('w3' + id, ga < 0.25, 'Three whistles! You’re almost on them!', 3);
    once('w2' + id, ga < 0.5 && ga >= 0.25, 'Two whistles. Half a length!', 2);
    once('w1' + id, ga < 1 && ga >= 0.5, 'One whistle. A length to go.', 1);
    once('z2' + idz, gz < 0.3, `${z && z.name} are right on us. Push!`);
    once('z1' + idz, gz < 0.8 && gz >= 0.3, `${z && z.name} are closing.`);
    once('settle', me.x - me.from > 150, 'Lengthen. Find the rhythm.');
    // landmarks, unless the cox has something more urgent to say
    if (!race.said) for (const m of S.MARKS) once(m.id, me.x > m.at - 12 && me.x < Math.max(m.to, m.at + 60), m.call);
    once('home', me.end - me.x < 250, 'Last 250. Empty the tank!');
    if (!race.said && me.x - me.from > 300 && me.end - me.x > 500 && me.rate > S.lastingRate(me, c) + 3) once('hot', true, 'Too hot. This rate won’t last.');
    return false;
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
    const { me, boats, c } = race;
    if (race.bumps) {
      const a = S.ahead(boats, race.at), z = S.behind(boats, race.at), len = v => Math.max(0, v).toFixed(1);
      $('place').textContent = a ? len(S.clear(a, me)) : 'Head';
      $('gap').innerHTML = (a ? `lengths to ${esc(a.name)}` : 'Nobody ahead') + (z ? `<br>${esc(z.name)} ${len(S.clear(me, z))} behind` : '<br>Nobody behind');
      if (me.done) { $('place').textContent = me.hit ? 'Bump!' : '–'; $('gap').textContent = me.hit ? esc(me.hit) + ' caught' : me.hitBy ? 'Bumped by ' + me.hitBy : 'Rowed over'; }
    }
    const order = ranked(), pos = order.indexOf(me), other = order[pos ? 0 : 1];
    const d = Math.round(Math.abs(other.x - me.x));
    if (!race.bumps) $('place').textContent = me.x > 5 ? ord(pos + 1) : '–';
    if (!race.bumps) $('gap').textContent = me.x < 5 ? 'On the start' : me.done ? 'Finished' : pos ? (d ? `${d} m off the lead` : 'Level with the lead') : d ? `Leading by ${d} m` : 'Just in front';
    $('dist').textContent = Math.max(0, Math.round(me.end - me.x)) + ' m to go';
    $('time').textContent = S.clock(me.done ? me.time : me.t);
    $('sound').textContent = st.set.mute ? 'Sound off' : 'Sound on';
    $('strip').querySelectorAll('i').forEach((e, i) => { e.style.left = Math.min(100, boats[i].x / me.end * 100) + '%'; e.style.opacity = boats[i].out ? 0.25 : 1; });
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
  /* Ease a camera value towards its target at the same speed on any screen. */
  const glide = (from, to, secs) => (from === undefined ? to : from + (to - from) * (1 - Math.exp(-race.dt / secs)));
  /* Move the camera on. It may lag or lead the boat, but never runs backwards. */
  function track(cam, u) {
    if (race.cam === undefined) { race.cam = cam; race.scroll = cam * u; }
    const go = Math.max(cam - race.cam, race.me.done ? 0 : (race.me.x - race.meX) * 0.4);
    race.cam += go; race.scroll += Math.max(0, go) * u; race.meX = race.me.x;
    return { cam: race.cam, scroll: race.scroll };
  }
  function paintBumps() {
    const [g, w, h] = fitCanvas($('water')), { me, boats, at } = race, L = S.LEN;
    let a = S.ahead(boats, at), z = S.behind(boats, at);
    if (me.done) { a = boats.find(b => b.id === me.hit) || null; z = boats.find(b => b.id === me.hitBy) || null; }
    // frame the player, and as much of the chase as will fit
    // too wide to show both neighbours: keep the nearer one
    const least = Math.max(5.2, w / (L * 6)), ga = a ? a.x - me.x : 1e9, gz = z ? me.x - z.x : 1e9;
    if (!me.done && a && z && ga + gz + L > w * 0.93 / least) { if (gz < ga - 2) a = null; else z = null; }
    const floor = $('deck').offsetHeight, max = Math.min(26, (h - floor) / 16), hi = me.x + (a ? Math.min(a.x - me.x, L * 2.7) : 8), lo = me.x - L - (z ? Math.min(Math.max(0, me.x - z.x), L * 2.7) : 4);
    const want = S.clamp(w * 0.93 / (hi - lo), least, max), u = race.u = glide(race.u, want, 0.8), span = w / u;
    const c = S.clamp((hi + lo) / 2 - me.x, 3 - span / 2, span / 2 - L - 3), off = race.off = glide(race.off, c, 1.2);
    const len = v => Math.max(0, v).toFixed(1);
    draw(g, w, h, {
      file: true, ...track(me.x + off, u), u, cond: condKey(), t: race.t, len: L, seats: 8, floor, end: S.COURSE, marks: S.MARKS, flags: S.COLLEGES,
      boats: boats.map(x => ({ x: x.x, phase: x.cyc, color: x.color, trim: x.trim, trim2: x.trim2, looks: x.looks, name: x.name, me: x.me, aside: x.aside })),
      edges: me.done ? [] : [[S.ahead(boats, at), 1], [S.behind(boats, at), 0]].filter(e => e[0]).map(([b, up]) => ({ x: b.x, text: `${b.name} ${up ? '+' + len(S.clear(b, me)) : '−' + len(S.clear(me, b))}` }))
    });
  }
  function paint() {
    if (race.bumps) return paintBumps();
    const [g, w, h] = fitCanvas($('water')), b = S.BOATS[st.reg.boat], me = race.me;
    const floor = $('deck').offsetHeight, near = Math.max(8, Math.min(24, w / (b.len * 2.5), (h - floor) / 24));
    // ease the camera out so the closest two rivals stay in shot
    const gaps = race.boats.filter(x => x !== me).map(x => Math.abs(x.x - me.x)).sort((a, z) => a - z);
    const want = S.clamp(w * 0.44 / (b.len * 0.8 + gaps[1]) / 1.1, near * 0.55, near), u = race.u = glide(race.u, want, 1.2);
    draw(g, w, h, {
      ...track(me.x - b.len * 0.3, u), ref: me.x, u, cond: condKey(), t: race.t, len: b.len, seats: b.seats.length, dist: S.DIST, floor, horizon: 0.32,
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
    race = null; setTimeout(() => race || holdSound(false), 600); app.hidden = false; $('race').hidden = true; document.body.style.overflow = ''; active = 0; show('result');
  }

  function endBumps() {
    const { me, boats, c, r, tally } = race, reg = st.reg, left = me.energy, day = reg.day, n = tally.perfect + tally.good + tally.ok + tally.miss;
    const key = condKey();
    S.finishBumps(boats, c, r, me);
    const x = S.advanceBumps(reg, boats, r);
    reg.squad = S.tire(reg.squad, st.seats, left);
    if (reg.day !== day) reg.squad.forEach(p => { p.tired = Math.max(0, p.tired - 10); });   // a night's sleep
    st.result = { ...x, left, clean: n ? (tally.perfect + tally.good) / n : null, tensLeft: me.tens, key };
    race = null; setTimeout(() => race || holdSound(false), 600); app.hidden = false; $('race').hidden = true; document.body.style.overflow = ''; active = 0; show('result');
  }

  /* The traditional bumps chart: one line per crew, day by day. */
  function chart(reg) {
    const days = [...reg.orders]; if (st.result.again) days.push(reg.order);   // mid-day: still to row as sandwich boat
    const at = days.map(o => o.indexOf('you')), n = S.DIVS * S.DIV;
    const lo = Math.max(0, Math.min(...at) - 4), hi = Math.min(n - 1, Math.max(...at) + 4), row = 30, small = innerWidth < 620, x0 = small ? 34 : 196, dx = small ? 38 : 57, W = small ? 356 : 620, H = (hi - lo + 1) * row + 34;
    const y = p => 34 + (p - lo + 0.5) * row, end = x0 + dx * (days.length - 1), ids = [...new Set(days.flatMap(o => o.slice(lo, hi + 1)))].sort((a, b) => (a === 'you') - (b === 'you'));
    const label = (id, p, x, anchor) => { const k = crewOf(id); return `<text x="${x}" y="${y(p) + 5}" text-anchor="${anchor}" ${id === 'you' ? 'font-weight="800"' : ''}>${anchor === 'end' ? `${small ? '' : esc(k.name)} ${p + 1}` : `${p + 1} ${esc(k.name)}`}</text>`; };
    const last = days.length - 1, in_ = p => p >= lo && p <= hi;
    return `<div class="scroll"><svg id="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Bumps chart: ${esc(kit().name)} went ${at.map(p => ord(p + 1)).join(', ')}"><defs><clipPath id="cl"><rect x="${x0 - 2}" y="34" width="${dx * 4 + 4}" height="${H - 34}"/></clipPath></defs>
      ${[0, 1, 2, 3].slice(0, days.length - 1).map(d => `<text x="${x0 + dx * (d + 0.5)}" y="18" text-anchor="middle" fill="#4a6a70">${S.DAY[d].slice(0, 3)}</text>`).join('')}
      ${[1, 2].map(d => d * S.DIV).filter(p => p > lo && p <= hi).map(p => `<path d="M8 ${y(p) - row / 2}H${W - 8}" stroke="#e0382a" stroke-width="2"/><text x="${W - 8}" y="${y(p) - row / 2 - 4}" text-anchor="end" fill="#b3261a" font-size="13">Division ${'I'.repeat(p / S.DIV)}</text>`).join('')}
      <g clip-path="url(#cl)" fill="none" stroke-linejoin="round" stroke-linecap="round">${ids.map(id => { const pts = days.map((o, d) => `${x0 + dx * d} ${y(o.indexOf(id))}`).join('L'), k = crewOf(id); return id === 'you' ? `<path d="M${pts}" stroke="#07313a" stroke-width="11"/><path d="M${pts}" stroke="${k.color}" stroke-width="8"/><path d="M${pts}" stroke="${k.trim}" stroke-width="2.500"/>` : `<path d="M${pts}" stroke="#9db9bd" stroke-width="3"/>`; }).join('')}</g>
      ${days[0].map((id, p) => (in_(p) ? label(id, p, x0 - 14, 'end') : '')).join('')}${days[last].map((id, p) => (in_(p) ? label(id, p, end + 14, 'start') : '')).join('')}</svg></div>`;
  }

  function bumpsResult() {
    const x = st.result, reg = st.reg, k = kit(), name = esc(k.name), over = reg.day >= S.DAYS, w = over ? S.award(reg) : null;
    const what = { bump: `${name} bump ${esc(x.who)}`, over: `Over-bump! ${name} catch ${esc(x.who)}`, bumped: `Bumped by ${esc(x.who)}`, rowover: 'Rowed over' }[x.what];
    const h = !over ? what : w.head ? `${name} are Head of the River` : w.blades ? `${name} win blades` : w.spoons ? `${name} take home spoons` : what;
    const now = reg.order.indexOf('you'), moved = reg.orders[0].indexOf('you') - now, div = 'I'.repeat(Math.floor(now / S.DIV) + 1);
    const sub = x.again ? 'You are at the head of your division, so you row again today as the sandwich boat, at the foot of the division above.'
      : over ? `${w.head && w.blades ? 'With blades as well: a bump every day. ' : w.blades ? 'A bump on every day of Eights. ' : w.spoons ? 'Bumped every day. There is always next year. ' : ''}${moved > 0 ? `Up ${moved} for the week` : moved < 0 ? `Down ${-moved} for the week` : 'Level for the week'}, finishing ${ord(now % S.DIV + 1)} in Division ${div}.`
        : `Tomorrow you start ${ord(now % S.DIV + 1)} in Division ${div}.`;
    const notes = [];
    if (x.clean !== null) notes.push(`<b>${Math.round(x.clean * 100)}% clean or good catches.</b> ${x.clean > 0.85 ? 'The boat ran beautifully.' : x.clean > 0.6 ? 'Solid, with speed still to find.' : 'Lowering the rate gives you longer between catches.'}`);
    if (x.what === 'rowover') notes.push(x.left > 0.12 ? `<b>${Math.round(x.left * 100)}% energy left at the finish.</b> You could have rated higher.` : `<b>${Math.round(x.left * 100)}% energy left at the finish.</b> Nothing wasted.`);
    else if (x.what === 'bumped') notes.push('<b>Held off for as long as you could.</b> Save a push for when the crew behind gets inside a length.');
    else notes.push(`<b>${Math.round(x.left * 100)}% energy saved by finishing early.</b> A quick bump keeps legs fresh for tomorrow.`);
    if (x.tensLeft && x.what !== 'bump' && x.what !== 'over') notes.push(`<b>${x.tensLeft} ${x.tensLeft > 1 ? 'pushes' : 'push'} for ten unused.</b> Call one when you hear the whistles.`);
    if (!over) notes.push('<b>Check for tired legs.</b> Crews get a night to recover, but not fully. You can change the crew before you race again.');
    const days = Array.from({ length: S.DAYS }, (_, d) => reg.log.filter(l => l.day === d).map(l => ({ bump: 'Bump', over: 'Over-bump', bumped: 'Bumped', rowover: 'Row over' }[l.what])).join(', ') || '–');
    app.innerHTML = `<header class="band head"><div><h1>${h}</h1><p>${sub}</p></div><div class="acts">${over ? '<button class="go" id="year">Row again next year</button><button id="menu">Main menu</button>' : `<button class="go" id="next">${x.again ? 'Row as sandwich boat' : 'On to ' + S.DAY[reg.day]}</button>`}</div></header>
    <section class="band table"><div class="two"><div><h2>Bumps chart</h2>${chart(reg)}</div>
      <div><h2>Your week</h2><div class="splits">${days.map((t, d) => `<p><b>${S.DAY[d].slice(0, 3)}</b>${t}</p>`).join('')}</div><ul>${notes.map(t => `<li>${t}</li>`).join('')}</ul></div></div></section>`;
    if ($('next')) $('next').onclick = () => { st.result = null; show('crew'); };
    if ($('menu')) $('menu').onclick = () => { st.reg = st.result = null; show('title'); };
    if ($('year')) $('year').onclick = () => {
      const seed = Math.floor(Math.random() * 1e9);
      st.reg = S.newBumps({ level: reg.level, college: reg.college, sq: reg.sq, seed, keep: reg.order, year: reg.year + 1 }); S.nextBumpRace(st.reg, S.rng(seed + 1)); useRoster();
      st.seats = boat().seats.map(() => null); st.cox = null; st.result = null; active = 0; show('crew');
    };
  }

  /* ---------- result ---------- */
  function result() {
    if (isBumps()) return bumpsResult();
    const x = st.result, rd = S.ROUNDS[x.round], fin = x.round === 2, medal = fin && ['Gold', 'Silver', 'Bronze'][x.pos - 1], club = esc(st.set.club);
    const lead = x.table[0].time, behind = x.pos > 1 ? x.table[x.pos - 1].time - lead : 0;
    const h = medal ? `${medal} for ${club}` : fin ? `${ord(x.pos)} in the final` : x.inIt ? `${ord(x.pos)}, and through to the ${S.ROUNDS[x.round + 1].name.toLowerCase()}` : `${ord(x.pos)}, and out of the regatta`;
    const notes = [];
    if (x.clean !== null) notes.push(`<b>${Math.round(x.clean * 100)}% clean or good catches.</b> ${x.clean > 0.85 ? 'The boat ran beautifully.' : x.clean > 0.6 ? 'Solid, with time still to find.' : 'Lowering the rate gives you longer between catches.'}`);
    notes.push(x.left > 0.12 ? `<b>${Math.round(x.left * 100)}% energy left at the line.</b> ${x.inIt && x.pos <= 2 ? 'Good saving: fresher legs for the next round.' : 'You could have rated higher.'}` : x.left < 0.01 ? '<b>The tank ran dry before the line.</b> A crew with no energy left loses speed fast.' : `<b>${Math.round(x.left * 100)}% energy left at the line.</b> Judged about right.`);
    if (x.tensLeft) notes.push(`<b>${x.tensLeft} ${x.tensLeft > 1 ? 'pushes' : 'push'} for ten unused.</b> Call them when you want to make a move.`);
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
  $('sound').onclick = () => { st.set.mute = !st.set.mute; save(); wake(); hud(); if (!st.set.mute) setTimeout(chime, 60); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(true); holdSound(false); } });

  function start(kept) {
    try { kept = kept?.v === 1 ? kept : JSON.parse(localStorage.getItem(KEY)); } catch { kept = null; }
    if (kept?.v === 1) { const f = fresh(); st = Object.assign(f, kept, { set: Object.assign(f.set, kept.set) }); }
    show(st.reg ? st.screen : 'title');
  }
  const hot = window.claude?.hot;
  hot?.snapshot?.(() => st);
  if (hot?.ready) hot.ready(start); else start(hot?.data);
}
