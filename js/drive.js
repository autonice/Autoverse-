/* AutoVerse – Fahrspiel. Läuft als Vollbild über AutoVerse (gleiche Seite bleibt offen): der Spielleiter bleibt online,
   und die Fahrt geht nach einem Ausflug in die Verwaltung an derselben Stelle weiter. Die Gebäude im Fahrspiel
   (fahren/places.js) buchen über dieselben Funktionen in AV.C wie die Seiten hier. */
(function (AV) {
  'use strict';
  const C = AV.C, U = AV.U, UI = AV.UI, O = AV.Online, V = UI.views;
  const hash0 = location.hash; // vor dem Start der Oberfläche merken
  let box = null, frame = null, shown = false, told = false, want = null;
  const game = () => { try { return frame && frame.contentWindow && frame.contentWindow.DriveGame; } catch (e) { return null; } };
  /* Vollbild: iOS rechnet als Web-App den Bereich hinter der Statusleiste nicht mit, dadurch bliebe unten ein Streifen frei */
  const fit = () => {
    if (!box) return; const app = navigator.standalone || matchMedia('(display-mode: standalone)').matches, up = innerHeight >= innerWidth, full = up ? Math.max(screen.width, screen.height) : Math.min(screen.width, screen.height), gap = full - innerHeight;
    box.style.height = app && gap > 0 && gap < 80 ? full + 'px' : '';
    const q = document.createElement('div'); q.style.cssText = 'position:fixed;visibility:hidden;padding:env(safe-area-inset-top,0px) 0 env(safe-area-inset-bottom,0px)'; document.body.append(q); const st = getComputedStyle(q), g = game(); if (g && g.insets) g.insets(parseFloat(st.paddingTop) || 0, parseFloat(st.paddingBottom) || 0); q.remove();
  };
  addEventListener('resize', fit);
  const D = AV.Drive = {
    /* Was das Fahrspiel wissen muss. Mitspieler bekommen nur ihr eigenes Profil. */
    info: () => {
      const client = O.mode === 'client', ap = UI.activePlayer(), all = client ? (ap ? [ap] : []) : C.players();
      return { mode: O.mode, ready: !client || O.approved, code: O.mode === 'off' ? null : O.code, pid: ap ? ap.id : null, pending: D.pending(), want: want, canScan: !client,
        players: all.map((p) => ({ id: p.id, name: p.name, color: p.color })), names: (C.state.players || []).map((p) => ({ id: p.id, name: p.name })) };
    },
    cars: (pid) => C.state.cars.filter((c) => c.ownerId === pid).map((c) => ({ id: c.id, name: c.name, strength: c.strength, speed: c.speed, photoId: c.photoId || null })),
    photo: (id) => C.photoURL(id),
    pending: () => {
      const dev = O.mode === 'host' ? Object.values(O.devices || {}).filter((d) => d.hello && !(d.grant && d.grant.ok)).length : 0;
      const ap = UI.activePlayer(); return dev + (O.mode !== 'off' && ap ? (C.state.offers || []).filter((o) => o.status === 'open' && o.b === ap.id).length : 0);
    },
    taken: () => { want = null; }, fit,
    open: (carId) => {
      want = carId || null; if (!C.state) return; UI.closeSheets();
      if (!box) { box = document.createElement('div'); box.id = 'drivebox'; frame = document.createElement('iframe'); frame.title = 'Fahrspiel'; frame.allow = 'autoplay'; frame.src = 'fahren/'; box.append(frame); document.body.append(box); }
      box.hidden = false; shown = true; document.documentElement.classList.add('driving'); fit(); const g = game(); if (g) g.resume(); frame.focus();
    },
    /* aus dem Auto in die Verwaltung */
    menu: (key) => {
      if (box) box.hidden = true; shown = false; document.documentElement.classList.remove('driving');
      UI.go(key || 'home');
      pill(); if (!told) { told = true; UI.toast('Du bist in der Verwaltung. Oben auf 🚗 tippen, dann fährst du weiter.', { ms: 5000 }); }
    }
  };
  /* Rückweg: Knopf in der Kopfzeile, während einer Fahrt zusätzlich „Weiterfahren“ */
  const pill = () => { let b = U.$('#driveback'); if (!b) { b = document.createElement('button'); b.id = 'driveback'; b.dataset.act = 'drive'; b.textContent = '🚗 Weiterfahren'; document.body.append(b); } const g = game(); b.hidden = !box || shown || !(g && g.running()) || !!(UI.cur && UI.cur.full); };
  const top0 = UI.renderTop;
  UI.renderTop = (out) => { top0(out); const h = U.$('header.top'), b = document.createElement('button'); b.className = 'iconbtn drivebtn'; b.dataset.act = 'drive'; b.setAttribute('aria-label', 'Fahren'); b.textContent = '🚗'; h.insertBefore(b, U.$('.chip-player', h)); pill(); };
  UI.acts.drive = (t) => D.open(t && t.dataset.car);
  const home0 = V.home;
  V.home = (...a) => { const o = home0(...a); if (o && o.html && C.players().length) o.html = '<button class="btn pri block" style="margin-bottom:14px;min-height:56px;font-size:18px" data-act="drive">🚗 Losfahren</button>' + o.html; return o; };
  const car0 = V.car;
  V.car = (id) => { const o = car0(id), c = C.car(id), ok = c && c.ownerId && (O.mode !== 'client' || c.ownerId === O.playerId); if (ok && o.html) o.html = o.html.replace('<div class="grid2">', '<button class="btn pri block" style="margin:12px 0" data-act="drive" data-car="' + U.esc(id) + '">🚗 Mit diesem Auto fahren</button><div class="grid2">'); return o; };
  V.drive = () => { history.replaceState(null, '', '#home'); setTimeout(() => D.open(), 0); return V.home(); };
  /* Neues aus dem Spielstand und Meldungen erreichen auch das Fahrspiel */
  const tell = () => { const g = shown && game(); if (g && g.changed) g.changed(); }, net0 = UI.onlineChanged, toast0 = UI.toast;
  UI.onlineChanged = () => { net0(); tell(); }; C.on(tell);
  UI.toast = (t, o) => { const g = shown && game(); if (g && g.toast) g.toast(String(t), !!(o && o.bad)); else return toast0(t, o); };
  /* Beim Öffnen direkt ins Fahrspiel. Neu laden und Links in die Verwaltung bleiben, wo sie sind. */
  D.autostart = () => { const n = performance.getEntriesByType && performance.getEntriesByType('navigation')[0]; if (/^#?(home)?$/.test(hash0) && !/[?&]join=/.test(location.search) && !(n && n.type !== 'navigate') && (C.players().length || localStorage.getItem('av-online'))) D.open(); };
})(window.AV);
