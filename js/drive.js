/* AutoVerse – Fahrspiel. Läuft als Vollbild über AutoVerse (gleiche Seite bleibt offen): der Spielleiter bleibt online,
   die Menüs sind sofort da und die Fahrt geht danach an derselben Stelle weiter. Das Fahrspiel liest hier nur. */
(function (AV) {
  'use strict';
  const C = AV.C, U = AV.U, UI = AV.UI, O = AV.Online, V = UI.views;
  let box = null, frame = null, shown = false, told = false, want = null;
  const game = () => { try { return frame && frame.contentWindow && frame.contentWindow.DriveGame; } catch (e) { return null; } };
  const TAB = { dealer: 'dealer', shops: 'shops', auctions: 'auctions' };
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
    open: (carId) => {
      want = carId || null; if (!C.state) return; UI.closeSheets();
      if (!box) { box = document.createElement('div'); box.id = 'drivebox'; frame = document.createElement('iframe'); frame.title = 'Fahrspiel'; frame.allow = 'autoplay'; frame.src = 'fahren/'; box.append(frame); document.body.append(box); }
      box.hidden = false; shown = true; document.documentElement.classList.add('driving'); const g = game(); if (g) g.resume(); frame.focus();
    },
    /* aus dem Auto in ein Menü */
    menu: (key) => {
      if (box) box.hidden = true; shown = false; document.documentElement.classList.remove('driving');
      if (TAB[key]) { UI.marketTab = TAB[key]; UI.go('market'); } else UI.go(key || 'home');
      pill(); if (!told) { told = true; UI.toast('In den AutoVerse-Menüs gilt euer AutoVerse-Geld, nicht das Fahrgeld.', { ms: 5000 }); }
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
  const net0 = UI.onlineChanged;
  UI.onlineChanged = () => { net0(); const g = game(); if (g && g.badge) g.badge(D.pending()); };
  C.on(() => { const g = game(); if (g && g.badge) g.badge(D.pending()); });
})(window.AV);
