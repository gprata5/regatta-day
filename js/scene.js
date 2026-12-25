/* Canvas drawing: river, banks, boats and crews. Knows nothing about the rules. */
(function () {
  'use strict';
  const SKIN = ['#f6d3b8', '#e8b48f', '#cf9468', '#a86c43', '#7d4b2c', '#53301d'];
  const HAIR = ['#1d1613', '#4a2c1a', '#8a5a2b', '#d9a441', '#b5432a', '#d8d4cf'];
  const mod = (a, n) => ((a % n) + n) % n;
  const hash = n => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
  const ease = t => t * t * (3 - 2 * t);

  /* Side view, moving right. Bow at x=0, stern to the left. u = pixels per metre. */
  function crewBoat(g, o) {
    const { x, y, u, len, seats, phase, color, trim = color, trim2 = trim, looks, shell = '#fff' } = o;
    const L = len * u, n = seats, H = u * 1.0;                    // H: seated height unit
    const gap = (len * 0.62 * u) / n, first = x - L * 0.17;       // bow seat position
    // drive for the first 40% of the cycle, recovery after it; k: 0 = catch, 1 = finish
    const p = mod(phase, 1), driving = p < 0.4;
    const k = driving ? ease(p / 0.4) : 1 - ease((p - 0.4) / 0.6);
    const reach = u * 2.5;
    const oar = (sx, near) => {
      const hx = sx - H * 0.75 + k * H * 0.9, hy = y - H * 0.78;
      const bx = sx + reach * (0.62 - 1.25 * k);
      const by = y + (near ? 1 : -1) * u * (near ? 0.95 : 0.85) - (driving ? 0 : u * 0.28);
      g.strokeStyle = near ? '#f3efe6' : '#cfd9d8'; g.lineWidth = Math.max(1, u * 0.09);
      g.beginPath(); g.moveTo(hx, hy); g.lineTo(bx, by); g.stroke();
      const a = Math.atan2(by - hy, bx - hx);
      g.save(); g.translate(bx, by); g.rotate(a); g.fillStyle = color;
      g.beginPath(); g.roundRect(-u * 0.1, -u * 0.19, u * 0.62, u * 0.38, u * 0.08); g.fill();
      if (trim !== color) { g.fillStyle = trim; g.fillRect(-u * 0.1, -u * 0.19, u * 0.62, u * 0.11); g.fillStyle = trim2; g.fillRect(-u * 0.1, u * 0.08, u * 0.62, u * 0.11); }
      g.restore();
      if (driving && k > 0.08 && k < 0.9) {
        g.fillStyle = 'rgba(255,255,255,.75)';
        g.beginPath(); g.ellipse(bx + u * 0.3, by + u * 0.12, u * 0.55, u * 0.12, 0, 0, 7); g.fill();
      }
    };
    const at = i => first - i * gap;                              // i = 0 is bow seat
    // shadow on the water
    g.fillStyle = 'rgba(3,40,48,.28)';
    g.beginPath(); g.ellipse(x - L / 2, y + u * 0.32, L / 2, u * 0.26, 0, 0, 7); g.fill();
    for (let i = 0; i < n; i++) if (i % 2) oar(at(i), false);     // even seats: stroke side, the far side
    // hull
    g.fillStyle = shell;
    g.beginPath(); g.moveTo(x, y - u * 0.12);
    g.quadraticCurveTo(x - L * 0.12, y - u * 0.4, x - L * 0.5, y - u * 0.4);
    g.quadraticCurveTo(x - L * 0.9, y - u * 0.4, x - L, y - u * 0.1);
    g.quadraticCurveTo(x - L * 0.85, y + u * 0.24, x - L * 0.5, y + u * 0.24);
    g.quadraticCurveTo(x - L * 0.12, y + u * 0.24, x, y - u * 0.12); g.fill();
    g.save(); g.clip(); g.fillStyle = color === '#ffffff' ? trim : color; g.fillRect(x - L, y + u * 0.02, L, u * 0.4);
    g.fillStyle = 'rgba(3,40,48,.2)'; g.fillRect(x - L, y + u * 0.14, L, u * 0.2); g.restore();
    // cox, facing forward
    const head = (hx, hy, lk, r, dir) => {
      g.fillStyle = SKIN[lk.skin]; g.beginPath(); g.arc(hx, hy, r, 0, 7); g.fill();
      g.fillStyle = HAIR[lk.hair]; g.beginPath(); g.arc(hx - dir * r * 0.18, hy - r * 0.18, r, Math.PI * (dir > 0 ? 0.8 : 1), Math.PI * (dir > 0 ? 2 : 2.2)); g.fill();
      if (lk.cut === 2) { g.beginPath(); g.arc(hx - dir * r * 1.15, hy - r * 0.1, r * 0.45, 0, 7); g.fill(); }
    };
    const cx = at(n) + gap * 0.05, cl = looks[n] || looks[0];
    g.fillStyle = '#23343a'; g.beginPath(); g.roundRect(cx - H * 0.22, y - H * 0.95, H * 0.46, H * 0.75, H * 0.16); g.fill();
    head(cx + H * 0.03, y - H * 1.15, cl, H * 0.23, 1);
    // rowers, facing the stern
    for (let i = n - 1; i >= 0; i--) {
      const lk = looks[n - 1 - i] || looks[0], sx = at(i);        // looks[] runs stroke to bow
      const hipX = sx - H * 0.3 + k * H * 0.55, hipY = y - H * 0.42;
      const lean = -0.42 + k * 0.78, tl = H * 0.72;
      const shX = hipX + Math.sin(lean) * tl, shY = hipY - Math.cos(lean) * tl;
      const footX = sx - H * 0.95, kneeX = (footX + hipX) / 2, kneeY = hipY - (1 - k) * H * 0.55 - H * 0.04;
      const hx = sx - H * 0.75 + k * H * 0.9, hy = y - H * 0.78;
      g.lineCap = g.lineJoin = 'round';
      g.strokeStyle = SKIN[lk.skin]; g.lineWidth = H * 0.18;
      g.beginPath(); g.moveTo(hipX, hipY); g.lineTo(kneeX, kneeY); g.lineTo(footX, y - H * 0.3); g.stroke();
      g.strokeStyle = color; g.lineWidth = H * 0.32;
      g.beginPath(); g.moveTo(hipX, hipY); g.lineTo(shX, shY); g.stroke();
      if (trim !== color) {                                       // hoop on the kit
        g.lineCap = 'butt'; g.strokeStyle = trim; g.beginPath();
        g.moveTo(hipX + (shX - hipX) * 0.5, hipY + (shY - hipY) * 0.5); g.lineTo(hipX + (shX - hipX) * 0.8, hipY + (shY - hipY) * 0.8); g.stroke(); g.lineCap = 'round';
      }
      g.strokeStyle = SKIN[lk.skin]; g.lineWidth = H * 0.14;
      g.beginPath(); g.moveTo(shX, shY + H * 0.05); g.lineTo(hx, hy); g.stroke();
      head(shX + Math.sin(lean) * H * 0.32, shY - H * 0.34, lk, H * 0.23, -1);
      g.lineCap = 'butt';
    }
    for (let i = 0; i < n; i++) if (!(i % 2)) oar(at(i), true);   // odd seats: bow side, the near side
  }

  const SKIES = {
    calm: ['#f79b78', '#ffe0c2', '#0f7a86', '#0a5561'],
    head: ['#6f9fb5', '#e3e7dc', '#1c7480', '#0b4c58'],
    tail: ['#4fb3d1', '#fdf0cf', '#0e8791', '#0a5d69'],
    chop: ['#7d8fa3', '#e9cdbd', '#256d7a', '#0c4450']
  };

  /* `scroll` is the distance travelled in pixels. It is added up frame by frame, never worked out as
     cam * u: that would drag the banks backwards whenever the camera zooms out. */
  function backdrop(g, w, h, hz, scroll, cond, t, houses = true) {
    const c = SKIES[cond] || SKIES.calm;
    let gr = g.createLinearGradient(0, 0, 0, hz); gr.addColorStop(0, c[0]); gr.addColorStop(1, c[1]);
    g.fillStyle = gr; g.fillRect(0, 0, w, hz + 1);
    const sun = Math.min(w, h) * 0.085;
    g.fillStyle = 'rgba(255,246,222,.35)'; g.beginPath(); g.arc(w * 0.72, hz * 0.52, sun * 1.6, 0, 7); g.fill();
    g.fillStyle = '#fff6de'; g.beginPath(); g.arc(w * 0.72, hz * 0.52, sun, 0, 7); g.fill();
    // hills
    [[0.05, 0.36, 'rgba(120,120,150,.45)', 520], [0.1, 0.24, 'rgba(58,110,112,.75)', 380]].forEach(([par, ht, col, wl], j) => {
      g.fillStyle = col; g.beginPath(); g.moveTo(0, hz);
      for (let x = 0; x <= w + 12; x += 12) {
        const q = (x + scroll * par) / wl;
        g.lineTo(x, hz - hz * ht * (0.55 + 0.3 * Math.sin(q * 6.28 + j) + 0.15 * Math.sin(q * 14.3 + j * 2)));
      }
      g.lineTo(w, hz); g.fill();
    });
    // trees and crowd on the bank
    const par = 0.35, off = scroll * par, sp = Math.max(26, hz * 0.2), i0 = Math.floor(off / sp) - 2;
    for (let i = i0; i < i0 + w / sp + 5; i++) {
      const s = hash(i), x = i * sp - off + s * sp * 0.6, r = hz * (0.08 + s * 0.07);
      g.fillStyle = s > 0.5 ? '#1f5b4c' : '#2a6d55';
      g.fillRect(x - r * 0.09, hz - r * 1.2, r * 0.18, r * 1.2);
      g.beginPath();
      if (hash(i + 9) > 0.7) g.ellipse(x, hz - r * 1.9, r * 0.42, r * 1.7, 0, 0, 7);
      else { g.arc(x, hz - r * 1.5, r, 0, 7); g.arc(x + r * 0.7, hz - r * 1.05, r * 0.72, 0, 7); g.arc(x - r * 0.7, hz - r * 1.05, r * 0.7, 0, 7); }
      g.fill();
      g.fillStyle = 'rgba(255,214,170,.18)'; g.beginPath(); g.arc(x + r * 0.35, hz - r * 1.75, r * 0.45, 0, 7); g.fill();
    }
    // boathouses
    const bs = Math.max(w * 0.8, 520), b0 = Math.floor(off / bs) - 1;
    if (houses) for (let i = b0; i < b0 + w / bs + 3; i++) {
      const x = i * bs - off + hash(i + 3) * bs * 0.4, a = hz * 0.3, bw = a * 1.7;
      g.fillStyle = '#f7f1e6'; g.fillRect(x, hz - a * 0.62, bw, a * 0.62);
      g.fillStyle = '#c8402f'; g.beginPath(); g.moveTo(x - a * 0.1, hz - a * 0.6); g.lineTo(x + bw / 2, hz - a * 1.05); g.lineTo(x + bw + a * 0.1, hz - a * 0.6); g.fill();
      g.fillStyle = '#23505a'; for (let d = 0; d < 3; d++) g.fillRect(x + bw * (0.08 + d * 0.31), hz - a * 0.4, bw * 0.22, a * 0.4);
    }
    // bank
    g.fillStyle = '#4b8a4f'; g.fillRect(0, hz - hz * 0.035, w, hz * 0.05);
    g.fillStyle = '#2f6547'; g.fillRect(0, hz + hz * 0.01, w, hz * 0.02);
    const cs = 9, c0 = Math.floor((scroll * 0.6) / cs);
    for (let i = c0; i < c0 + w / cs + 2; i++) {
      if (hash(Math.floor(i / 14)) < 0.45 || hash(i + 5) < 0.3) continue;
      const x = i * cs - scroll * 0.6, up = Math.abs(Math.sin(t * 3 + i)) * 1.5;
      g.fillStyle = ['#ff4d3d', '#ffffff', '#ffd23f', '#123f49', '#f29ab0'][Math.floor(hash(i + 1) * 5)];
      g.fillRect(x, hz - 9 - up, 5, 9);
      g.fillStyle = SKIN[Math.floor(hash(i + 2) * 6)]; g.beginPath(); g.arc(x + 2.5, hz - 11 - up, 2.6, 0, 7); g.fill();
    }
    // water
    gr = g.createLinearGradient(0, hz, 0, h); gr.addColorStop(0, c[1]); gr.addColorStop(0.09, c[2]); gr.addColorStop(1, c[3]);
    g.fillStyle = gr; g.fillRect(0, hz + hz * 0.03, w, h);
    const rough = cond === 'chop' ? 2.2 : cond === 'calm' ? 0.7 : 1.3;
    for (let i = 0; i < 90; i++) {
      const d = hash(i + 50), y = hz + hz * 0.05 + (h - hz) * d * d, s = 0.5 + d;
      const x = mod(hash(i) * w * 2 - scroll * s * 0.9 - t * 9, w + 120) - 60;
      g.strokeStyle = i % 3 ? 'rgba(255,255,255,.17)' : 'rgba(255,214,180,.3)'; g.lineWidth = 1 + d * 1.6;
      const l = 12 + 40 * d; g.beginPath(); g.moveTo(x, y);
      g.quadraticCurveTo(x + l / 2, y - rough * 3 * Math.abs(Math.sin(t * 1.4 + i)), x + l, y); g.stroke();
    }
  }

  /* s: {cam, u, cond, t, boats:[{x, phase, color, looks, name, me}], len, seats, dist, floor} */
  function draw(g, w, h, s) {
    if (s.file) return drawFile(g, w, h, s);
    const hz = h * (s.horizon || 0.3), bottom = h - (s.floor || 0);
    backdrop(g, w, h, hz, s.scroll ?? s.cam * s.u, s.cond, s.t);
    const n = s.boats.length, top = hz + (bottom - hz) * 0.12, lane = (bottom - top) / n;
    const sc = i => (0.8 + 0.4 * (i / Math.max(1, n - 1))) * s.u;
    const X = (m, i) => w / 2 + (m - s.cam) * sc(i);
    if (s.dist) {
      // lane buoys, then marker lines every 500 m
      for (let i = 0; i <= n; i++) {
        const y = top + lane * i, u = sc(Math.min(i, n - 1)), span = w / u;
        for (let m = Math.ceil((s.cam - span / 2) / 10) * 10; m < s.cam + span / 2 + 10; m += 10) {
          if (m < 0 || m > s.dist) continue;
          const x = w / 2 + (m - s.cam) * u, r = Math.max(1.8, u * 0.16);
          g.fillStyle = m < 100 || m > s.dist - 250 ? '#ff4d3d' : '#fff'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
        }
      }
      for (let m = 0; m <= s.dist; m += 500) {
        const xa = X(m, 0), xb = X(m, n - 1);
        if (Math.max(xa, xb) < -200 || Math.min(xa, xb) > w + 200) continue;
        const end = m === s.dist;
        g.strokeStyle = end ? '#ff4d3d' : 'rgba(255,255,255,.4)'; g.lineWidth = end ? 5 : 2;
        g.beginPath(); g.moveTo(xa, top - lane * 0.2); g.lineTo(xb, bottom); g.stroke();
        const bw = end ? 84 : 66, by = hz - 40;
        g.fillStyle = '#23343a'; g.fillRect(xa - 2, by, 4, 44);
        g.fillStyle = end ? '#ff4d3d' : '#fff'; g.fillRect(xa - bw / 2, by - 12, bw, 26);
        g.fillStyle = end ? '#fff' : '#07313a'; g.font = '700 15px Figtree, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(end ? 'Finish' : m === 0 ? 'Start' : m + ' m', xa, by + 1.5);
      }
    }
    s.boats.forEach((b, i) => {
      const y = top + lane * (i + 0.62), u = sc(i);
      const k = mod(b.phase, 1), surge = s.still ? 0 : Math.sin(k * 6.283) * 0.18;
      const bob = Math.sin(s.t * 2 + i * 1.7) * (s.cond === 'chop' ? 2.2 : 0.8);
      const x = X(b.x + surge, i), L = s.len * u;
      if (x < -20 || x - L > w + 20) {
        if (!s.dist) return;
        const right = x > w / 2, d = Math.round(Math.abs(b.x - s.ref)), txt = right ? b.name + '  +' + d + ' m' : b.name + '  −' + d + ' m';
        g.font = '600 13px Figtree, sans-serif'; const tw = g.measureText(txt).width + 16, tx = right ? w - tw - 6 : 6;
        g.fillStyle = b.color; g.fillRect(tx - (right ? -tw : 6), y - 12, 6, 24);
        g.fillStyle = 'rgba(4,42,50,.8)'; g.fillRect(tx, y - 12, tw, 24);
        g.fillStyle = '#fff'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(txt, tx + 8, y + 1);
        return;
      }
      if (b.me && s.dist) { g.fillStyle = 'rgba(255,255,255,.13)'; g.fillRect(0, top + lane * i, w, lane); }
      g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x - L, y + bob + u * 0.1); g.lineTo(x - L * 1.35, y + bob + u * 0.35); g.moveTo(x - L, y + bob); g.lineTo(x - L * 1.3, y + bob - u * 0.15); g.stroke();
      crewBoat(g, { x, y: y + bob, u, len: s.len, seats: s.seats, phase: b.phase, color: b.color, trim: b.trim, trim2: b.trim2, looks: b.looks, shell: b.me ? '#fff' : '#e9e4da' });
      if (b.name) {
        g.font = (b.me ? '700' : '600') + ' 13px Figtree, sans-serif';
        const tw = g.measureText(b.name).width + 12, nx = x + 8;
        g.fillStyle = b.me ? '#fff' : 'rgba(4,42,50,.72)'; g.fillRect(nx, y + bob - 11, tw, 20);
        g.fillStyle = b.me ? '#07313a' : '#fff'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(b.name, nx + 6, y + bob);
      }
    });
  }

  function tag(g, x, y, text, me, center) {
    g.font = (me ? '700' : '600') + ' 13px Figtree, sans-serif';
    const tw = g.measureText(text).width + 12, nx = center ? x - tw / 2 : x;
    g.fillStyle = me ? '#fff' : 'rgba(4,42,50,.78)'; g.fillRect(nx, y - 10, tw, 20);
    g.fillStyle = me ? '#07313a' : '#fff'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(text, nx + 6, y + 1);
  }
  /* 0 to 1 and back: how far into a stretch of river m is, easing over `soft` metres at each end. */
  const within = (m, a, b, soft) => ease(Math.max(0, Math.min(1, (m - a) / soft, (b - m) / soft)));
  function willow(g, x, y, r) {
    g.fillStyle = '#5a4632'; g.fillRect(x - r * 0.07, y - r * 1.2, r * 0.14, r * 1.2);
    g.fillStyle = '#6d9a4a'; g.beginPath(); g.moveTo(x - r * 0.9, y - r * 0.15);
    g.quadraticCurveTo(x - r * 1.05, y - r * 1.9, x, y - r * 2); g.quadraticCurveTo(x + r * 1.05, y - r * 1.9, x + r * 0.9, y - r * 0.15);
    for (let i = 4; i >= -4; i--) g.lineTo(x + r * 0.22 * i, y - r * (i % 2 ? 0.55 : 0.2));
    g.fill();
    g.fillStyle = 'rgba(255,240,190,.22)'; g.beginPath(); g.ellipse(x + r * 0.3, y - r * 1.4, r * 0.35, r * 0.45, 0, 0, 7); g.fill();
  }
  const folk = (g, x, y, i, t) => {
    const up = Math.abs(Math.sin(t * 4 + i * 1.3)) * 2;
    g.fillStyle = ['#ff4d3d', '#fff', '#ffd23f', '#123f49', '#f29ab0'][Math.floor(hash(i + 1) * 5)]; g.fillRect(x, y - 9 - up, 5, 9);
    g.fillStyle = SKIN[Math.floor(hash(i + 2) * 6)]; g.beginPath(); g.arc(x + 2.5, y - 11 - up, 2.6, 0, 7); g.fill();
  };
  /* Everything on the banks that belongs to a place, drawn behind the boats. */
  function landmarks(g, w, s, hz, mid, wet, X) {
    const mark = id => s.marks.find(m => m.id === id), M = x => s.cam + (x - w / 2) / s.u, seen = m => X(m.to) > -80 && X(m.at) < w + 80;
    const far = hz + hz * 0.03, green = mark('green'), gut = mark('gut'), isle = mark('island');
    if (seen(green)) {                                            // a raised, mown bank with willows
      const top = m => far - hz * 0.13 * within(m, green.at, green.to, 45);
      const slope = (k, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(0, far + 3); for (let x = 0; x <= w + 8; x += 8) { const y = top(M(x)); g.lineTo(x, y + (far - y) * k); } g.lineTo(w, far + 3); g.fill(); };
      slope(0, '#7dbb4e'); slope(0.45, '#6bab45'); slope(0.8, '#4f8f3f');
      for (let m = green.at + 28, i = 0; m < green.to - 20; m += 21, i++) {
        const x = X(m + hash(i + 40) * 8); if (x < -90 || x > w + 90) continue;
        if (i % 2) for (let k = 0; k < 4; k++) folk(g, x + k * 9, top(m) + hz * 0.05, i * 5 + k, s.t); else willow(g, x, top(m) + hz * 0.05, hz * 0.16);
      }
    }
    if (seen(gut)) {                                              // the banks close in, first one side and then the other
      const a = m => within(m, gut.at, gut.at + 170, 60), b = m => within(m, gut.at + 100, gut.to, 60);
      const edge = m => far + a(m) * (mid - hz) * 0.36;
      for (const [d, col] of [[5, 'rgba(3,40,48,.3)'], [0, '#3f7a45']]) { g.fillStyle = col; g.beginPath(); g.moveTo(0, far - 4); for (let x = 0; x <= w + 8; x += 8) g.lineTo(x, edge(M(x)) + (a(M(x)) > 0.02 ? d : 0)); g.lineTo(w, far - 4); g.fill(); }
      for (let m = gut.at + 30, i = 0; m < gut.at + 150; m += 19, i++) { const x = X(m); if (x > -90 && x < w + 90) willow(g, x, edge(m) - 5, hz * (0.15 + hash(i + 70) * 0.05)); }
      g.fillStyle = '#4b8a4f'; g.beginPath(); g.moveTo(0, wet + 2); for (let x = 0; x <= w + 8; x += 8) g.lineTo(x, wet + 2 - b(M(x)) * (wet - mid) * 0.42); g.lineTo(w, wet + 2); g.fill();
      for (let m = gut.at + 125, i = 0; m < gut.to - 20; m += 5, i++) {
        const x = X(m), y = wet + 4 - b(m) * (wet - mid) * 0.42; if (x < -10 || x > w + 10) continue;
        g.strokeStyle = i % 2 ? '#35713f' : '#8fa04a'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 3, y - 9 - hash(i) * 8); g.moveTo(x + 4, y); g.lineTo(x + 5, y - 7 - hash(i + 3) * 8); g.stroke();
      }
    }
    if (seen(isle)) {                                             // college boathouses, side by side, balconies full
      const n = 14, step = (isle.to - isle.at) / n, H = hz * 0.34;
      g.fillStyle = '#b9b0a0'; g.fillRect(X(isle.at) - 14, far - 7, X(isle.to) - X(isle.at) + 28, 13);
      for (let i = 0; i < n; i++) {
        const x = X(isle.at + i * step), bw = step * s.u * 0.9, k = s.flags[(i * 11 + 3) % s.flags.length], y = far - 7, brick = i % 3 === 1;
        if (x > w + 40 || x + bw < -40) continue;
        g.fillStyle = brick ? '#a9563f' : i % 3 ? '#f3ede0' : '#dcd3c2'; g.fillRect(x, y - H * 0.8, bw, H * 0.8);
        if (i % 2) { g.fillStyle = '#5b4a45'; g.beginPath(); g.moveTo(x - 5, y - H * 0.78); g.lineTo(x + bw * 0.5, y - H * 1.12); g.lineTo(x + bw + 5, y - H * 0.78); g.fill(); }
        else { g.fillStyle = '#6d6259'; g.fillRect(x - 4, y - H * 0.86, bw + 8, H * 0.08); }
        const doors = Math.max(2, Math.round(bw / 52)), dw = bw / doors;
        for (let d = 0; d < doors; d++) {
          g.fillStyle = k.color === '#ffffff' ? k.trim : k.color; g.fillRect(x + dw * (d + 0.14), y - H * 0.32, dw * 0.72, H * 0.32);
          g.fillStyle = '#31505a'; g.fillRect(x + dw * (d + 0.24), y - H * 0.7, dw * 0.52, H * 0.2);
        }
        for (let p = 0, c = Math.floor(bw / 11); p < c; p++) if (hash(i * 40 + p) > 0.25) folk(g, x + 4 + p * 11, y - H * 0.38, i * 40 + p, s.t);
        g.fillStyle = '#fff'; g.fillRect(x - 3, y - H * 0.42, bw + 6, 2); g.fillRect(x - 3, y - H * 0.36, bw + 6, 3);
        for (let q = x; q <= x + bw; q += 9) g.fillRect(q, y - H * 0.42, 1.2, H * 0.06);
        const fx = x + bw * 0.5, fy = y - H * (i % 2 ? 1.1 : 0.86), fl = Math.sin(s.t * 5 + i) * 2;
        g.fillStyle = '#e9e4da'; g.fillRect(fx - 1, fy - 24, 2, 24);
        [k.trim, k.color, k.trim2].forEach((c, q) => { g.fillStyle = c; g.beginPath(); g.moveTo(fx + 1, fy - 24 + q * 5); g.lineTo(fx + 22, fy - 24 + q * 5 + fl); g.lineTo(fx + 22, fy - 19 + q * 5 + fl); g.lineTo(fx + 1, fy - 19 + q * 5); g.fill(); });
      }
    }
  }
  /* Donnington Bridge passes over the boats and the towpath. */
  function bridge(g, w, s, hz, bottom, X, under) {
    const m = s.marks.find(k => k.id === 'bridge'), x = X(m.at), bw = (m.to - m.at) * s.u, top = hz - hz * 0.12;
    if (x > w + 60 || x + bw < -60) return;
    if (under) { g.fillStyle = 'rgba(3,40,48,.38)'; g.fillRect(x + bw * 0.25, hz, bw, bottom - hz); return; }
    g.fillStyle = '#b8b1a4'; g.fillRect(x - 5, top - 4, bw + 10, bottom - top + 4);
    g.fillStyle = '#e8e2d5'; g.fillRect(x, top - 4, bw, bottom - top + 4);
    g.fillStyle = '#59636a'; g.fillRect(x + bw * 0.2, top - 4, bw * 0.6, bottom - top + 4);
    g.fillStyle = '#fff'; for (let y = top + 6; y < bottom; y += 26) g.fillRect(x + bw * 0.5 - 1, y, 2, 13);
    g.fillStyle = '#7e8a8f'; for (let y = top; y < bottom; y += 12) { g.fillRect(x - 5, y, 5, 3); g.fillRect(x + bw, y, 5, 3); }
    const by = top + (bottom - top) * (0.3 + 0.12 * Math.sin(s.t * 0.7)), vw = bw * 0.26, vh = vw * 2.3;   // a bus on its way over
    g.fillStyle = '#c62828'; g.beginPath(); g.roundRect(x + bw * 0.22, by, vw, vh, 4); g.fill();
    g.fillStyle = '#d9eef2'; g.fillRect(x + bw * 0.22 + 3, by + vh - 9, vw - 6, 6); g.fillStyle = '#fff'; g.fillRect(x + bw * 0.22 + 4, by + 5, vw - 8, vh - 20);
  }
  /* Name boards: each stays in view for as long as its stretch does. */
  function boards(g, w, s, hz, X) {
    for (const m of s.marks) {
      const a = X(m.at), b = X(m.to); if (b < 0 || a > w) continue;
      g.font = '700 14px Figtree, sans-serif'; const tw = g.measureText(m.name).width + 18, half = tw / 2;
      const lo = a + half, hi = b - half, x = hi < lo ? (a + b) / 2 : Math.max(lo, Math.min(hi, w / 2)), y = hz - hz * 0.42;
      g.fillStyle = '#fff'; g.fillRect(x - half, y - 13, tw, 26);
      g.fillStyle = '#07313a'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(m.name, x, y + 1);
    }
  }

  /* Bumps: everyone in single file, with a towpath along the near bank. */
  function drawFile(g, w, h, s) {
    const hz = h * 0.34, bottom = h - s.floor, u = s.u, path = Math.min(64, (bottom - hz) * 0.2), wet = bottom - path;
    backdrop(g, w, h, hz, s.scroll, s.cond, s.t, false);
    const X = m => w / 2 + (m - s.cam) * u, mid = hz + (wet - hz) * 0.62;
    landmarks(g, w, s, hz, mid, wet, X); bridge(g, w, s, hz, wet, X, true);
    // finish post
    const fx = X(s.end);
    if (fx > -60 && fx < w + 60) {
      g.strokeStyle = '#ff4d3d'; g.lineWidth = 5; g.beginPath(); g.moveTo(fx, hz + 6); g.lineTo(fx, wet); g.stroke();
      g.fillStyle = '#ff4d3d'; g.fillRect(fx - 42, hz - 52, 84, 26); g.fillRect(fx - 2, hz - 30, 4, 36);
      g.fillStyle = '#fff'; g.font = '700 15px Figtree, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('Finish', fx, hz - 38);
    }
    s.boats.forEach((b, i) => {
      const x = X(b.x), L = s.len * u;
      if (x < -20 || x - L > w + 20) return;
      // crews that have bumped out pull over to the far side
      const y = mid + (i % 2 ? 1 : -1) * u * 0.55 - b.aside * (mid - hz) * 0.5, bob = Math.sin(s.t * 2 + i * 1.7) * (s.cond === 'chop' ? 2 : 0.7);
      g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x - L, y + bob + u * 0.1); g.lineTo(x - L * 1.2, y + bob + u * 0.4); g.moveTo(x - L, y + bob); g.lineTo(x - L * 1.18, y + bob - u * 0.15); g.stroke();
      crewBoat(g, { x, y: y + bob, u, len: s.len, seats: s.seats, phase: b.phase, color: b.color, trim: b.trim, trim2: b.trim2, looks: b.looks, shell: b.me ? '#fff' : '#e9e4da' });
      const cx = x - L / 2;
      if (cx > 0 && cx < w) tag(g, Math.max(50, Math.min(w - 50, cx)), y - u * 2.1 - 14, b.name, b.me, true);
    });
    // near bank and towpath, with a coach on a bike keeping pace
    g.fillStyle = '#4b8a4f'; g.fillRect(0, wet, w, path);
    g.fillStyle = '#c9b48d'; g.fillRect(0, wet + path * 0.3, w, path * 0.5);
    for (let i = 0, off = s.scroll * 1.15, n0 = Math.floor(off / 46); i < w / 46 + 2; i++) {
      const x = (n0 + i) * 46 - off + hash(n0 + i) * 30; g.fillStyle = '#35713f';
      g.beginPath(); g.moveTo(x, wet + 5); g.lineTo(x + 3, wet - 8 - hash(n0 + i + 2) * 8); g.lineTo(x + 6, wet + 5); g.fill();
    }
    const me = s.boats.find(b => b.me);
    if (me) {
      const x = X(me.x - s.len * 0.45), y = wet + path * 0.62, a = s.cam * 0.9;
      g.strokeStyle = '#15181b'; g.lineWidth = 2;
      for (const q of [-11, 11]) { g.beginPath(); g.arc(x + q, y - 8, 8, 0, 7); g.moveTo(x + q, y - 8); g.lineTo(x + q + 8 * Math.cos(a), y - 8 + 8 * Math.sin(a)); g.stroke(); }
      g.beginPath(); g.moveTo(x - 11, y - 8); g.lineTo(x - 3, y - 20); g.lineTo(x + 8, y - 20); g.lineTo(x, y - 8); g.lineTo(x - 11, y - 8); g.moveTo(x + 11, y - 8); g.lineTo(x + 7, y - 24); g.stroke();
      g.strokeStyle = me.color; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - 4, y - 24); g.lineTo(x + 1, y - 37); g.stroke();
      g.strokeStyle = SKIN[1]; g.lineWidth = 3; g.beginPath(); g.moveTo(x + 1, y - 35); g.lineTo(x + 8, y - 25); g.stroke(); g.lineCap = 'butt';
      g.fillStyle = SKIN[1]; g.beginPath(); g.arc(x + 3, y - 44, 5, 0, 7); g.fill();
    }
    bridge(g, w, s, hz, bottom, X, false); boards(g, w, s, hz, X);
    for (const e of s.edges) {                                    // the crews you care about, when out of shot
      const x = X(e.x) - s.len * u / 2, right = x >= w;
      if (!right && x > 0) continue;
      g.font = '600 13px Figtree, sans-serif'; const tw = g.measureText(e.text).width + 12;
      tag(g, right ? w - tw - 6 : 6, mid + (right ? -1 : 1) * 24, e.text, false);
    }
  }

  /* Portrait as an SVG string. */
  function face(p, color, trim = color) {
    const s = SKIN[p.skin], h = HAIR[p.hair];
    const back = p.cut === 1 ? `<path d="M12 21q0-13 12-13t12 13v13H12z" fill="${h}"/>` : p.cut === 2 ? `<circle cx="24" cy="7" r="5" fill="${h}"/>` : p.cut === 4 ? `<path d="M34 15q10 4 6 17-5 1-6-6z" fill="${h}"/>` : '';
    const top = p.cut === 3 || p.cox
      ? `<path d="M13.500 19q0-11 10.500-11t10.500 11z" fill="${color}"/><path d="M12 18.500h29q0 3-4 3H12z" fill="#07313a" opacity=".85"/>`
      : p.cut === 5 ? `<g fill="${h}"><circle cx="16" cy="15" r="5"/><circle cx="22" cy="11" r="5.500"/><circle cx="29" cy="12" r="5.500"/><circle cx="33" cy="17" r="4"/></g>`
        : `<path d="M13 21q-1-13 11-13t11 13q-3-6-9-7-8 1-13 7z" fill="${h}"/>`;
    return `<svg viewBox="0 0 48 48" aria-hidden="true"><rect width="48" height="48" fill="#bfe3e4"/>${back}<path d="M5 48q1-13 13-14h12q12 1 13 14z" fill="${s}"/><path d="M13 48q-1-8 2-13l5-1q4 4 8 0l5 1q3 5 2 13z" fill="${p.cox ? '#23343a' : color}"/>${trim !== color && !p.cox ? `<path d="M14.500 41h19v4h-19z" fill="${trim}"/>` : ''}<path d="M20 28h8v6q-4 4-8 0z" fill="${s}"/><path d="M20 30q5 3 8 0v3q-4 2-8 0z" fill="#07313a" opacity=".18"/><ellipse cx="24" cy="21" rx="9.500" ry="11" fill="${s}"/>${top}<circle cx="20.500" cy="23" r="1.200" fill="#1d1613"/><circle cx="27.500" cy="23" r="1.200" fill="#1d1613"/><path d="M21 28q3 2.200 6 0" stroke="#1d1613" stroke-width="1.200" fill="none" stroke-linecap="round"/></svg>`;
  }
  window.Scene = { draw, face };
})();
