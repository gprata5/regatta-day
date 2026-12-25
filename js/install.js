/* Offline play, and the "Add to Home Screen" bar. Only on the hosted site, in a browser tab, until it is closed or installed. */
{
  const box = document.getElementById('install'), txt = document.getElementById('installText'), go = document.getElementById('installGo'), KEY = 'regatta-install-hidden';
  const app = document.getElementById('app');
  // Store the game on the phone so it works with no signal.
  if ('serviceWorker' in navigator && window.isSecureContext && window.top === window.self && location.protocol !== 'file:') {
    addEventListener('load', () => navigator.serviceWorker.register('sw.js').then(reg => {
      // Look for a new version on opening, and on coming back: a Home Screen copy can stay open for days.
      const check = () => { if (!document.hidden) reg.update().catch(() => { /* offline */ }); };
      check(); document.addEventListener('visibilitychange', check);
    }).catch(() => { /* still playable online */ }));
  }
  const hosted = location.protocol === 'https:' && window.top === window.self;
  const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let off = false, offer = null;
  try { off = localStorage.getItem(KEY) === '1'; } catch { /* storage blocked */ }
  // sit above the crew screen's own bottom bar, and leave room to scroll past
  const place = () => {
    if (box.hidden) { app.style.removeProperty('--gap'); return; }
    const foot = document.getElementById('foot');
    box.style.setProperty('--foot', (foot ? foot.offsetHeight : 0) + 'px');
    if (!app.hidden) app.style.setProperty('--gap', box.offsetHeight + (foot ? 12 : 24) + 'px');
  };
  const open = on => { box.hidden = !on; place(); };
  document.getElementById('installX').onclick = () => { open(false); try { localStorage.setItem(KEY, '1'); } catch { /* shows again next time */ } };
  go.onclick = async () => { if (!offer) return; const o = offer; offer = null; open(false); o.prompt(); };
  if (hosted && !installed && !off) {
    new MutationObserver(place).observe(app, { childList: true });
    addEventListener('resize', place);
    if (ios) { txt.innerHTML = 'Play it like an app: tap <b>Share</b>, then <b>Add to Home Screen</b>.'; open(true); }
    addEventListener('beforeinstallprompt', e => { e.preventDefault(); offer = e; txt.textContent = 'Install Regatta day on this device.'; go.hidden = false; open(true); });
    addEventListener('appinstalled', () => open(false));
  }
}
