/* AutoVerse Lieferfahrt – Verbindung zum bestehenden AutoVerse-Online-Spiel (Firebase, kostenloser Tarif).
   Beigetreten wird in AutoVerse selbst. Diese Seite liegt auf derselben Adresse und übernimmt von dort Spielcode, Profil und Garage.
   Sie schreibt nur unter games/{code}/drive und games/{code}/driveacct, nie in den AutoVerse-Spielstand. */
(function () {
  'use strict';
  // gleiche Projektdaten wie in ../js/online.js (öffentlich, geschützt durch die Regeln)
  const CFG = { apiKey: 'AIzaSyA9738ufRqhXSqyphCwv-CKatSFct_jotU', authDomain: 'autoverse-auto.firebaseapp.com', databaseURL: 'https://autoverse-auto-default-rtdb.europe-west1.firebasedatabase.app', projectId: 'autoverse-auto', storageBucket: 'autoverse-auto.firebasestorage.app', messagingSenderId: '3813410907', appId: '1:3813410907:web:c4a1b986015f8e8dcf977e' };
  const get = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const err = (m) => Object.assign(new Error(m), { user: true });
  const N = window.Net = { online: false, connected: false, uid: null, code: null, pid: null, name: '', color: '#d8321f', host: false, players: [], garage: [], cars: {}, plots: {}, onPlots: null, onCars: null, onPos: null, onEnd: null };
  let F = null, db = null, unsubs = [], announce = null;
  N.available = () => location.pathname.includes('/fahren/') || !!get('av-emu');
  N.session = () => { try { const s = JSON.parse(get('av-online') || 'null'); return s && /^\d{6}$/.test(s.code) ? s : null; } catch (e) { return null; } };
  const timeout = (p, m) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(err(m)), 15000))]);
  const friendly = (e) => e && e.user ? e : /permission/i.test(String(e && (e.code || e.message))) ? err('Firebase lehnt den Zugriff ab. Wahrscheinlich fehlen noch die neuen Regeln in der Firebase-Konsole.') : err('Keine Verbindung zum Online-Server. Ist das Internet an?');
  const r = (p) => F.ref(db, 'games/' + N.code + '/' + p);
  async function init() {
    if (db) return;
    if (!window.AVFirebase) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = '../js/vendor/firebase.js'; s.onload = ok; s.onerror = () => no(err('Online-Modul konnte nicht geladen werden.')); document.head.append(s); });
    F = window.AVFirebase; const app = F.initializeApp(CFG), auth = F.getAuth(app), d = F.getDatabase(app), emu = get('av-emu');
    if (emu) { F.connectAuthEmulator(auth, 'http://' + emu + ':9099', { disableWarnings: true }); F.connectDatabaseEmulator(d, emu, 9000); }
    N.uid = (await timeout(F.signInAnonymously(auth), 'Keine Verbindung zum Online-Server. Ist das Internet an?')).user.uid; db = d;
  }
  /* Spielstand des Spielleiters nur lesen. Existiert die Datenbank nicht, darf sie hier nicht leer angelegt werden. */
  const hostSave = (id) => new Promise((ok, no) => { const q = indexedDB.open('autoverse'); q.onupgradeneeded = () => q.transaction.abort(); q.onerror = () => no(err('Der AutoVerse-Spielstand ist auf diesem Gerät nicht zu finden.')); q.onsuccess = () => { const d = q.result, g = d.transaction('saves').objectStore('saves').get(id); g.onsuccess = () => { d.close(); g.result ? ok(g.result.data) : no(err('Der AutoVerse-Spielstand ist auf diesem Gerät nicht zu finden.')); }; g.onerror = () => { d.close(); no(g.error); }; }; });
  let state = null;
  N.connect = async () => {
    const s = N.session(); if (!s) throw err('Tritt zuerst in AutoVerse einem Online-Spiel bei.');
    try {
      await init(); N.code = s.code;
      const meta = (await timeout(F.get(r('meta')), 'Firebase antwortet nicht. Ist das Internet an?')).val();
      if (!meta) throw err('Dieses Online-Spiel gibt es nicht mehr.');
      N.host = meta.hostUid === N.uid;
      if (!N.host) {
        const g = (await F.get(r('devices/' + N.uid + '/grant'))).val(); if (!g || !g.ok) throw err('Der Spielleiter muss dich erst in AutoVerse freigeben.');
        N.pid = g.playerId; const v = (await F.get(r('pstate/' + N.uid))).val(); if (!v || !v.json) throw err('Der Spielleiter muss AutoVerse einmal öffnen, damit deine Garage ankommt.'); state = JSON.parse(v.json);
      } else state = await hostSave(s.saveId);
      N.players = (state.players || []).filter((p) => !p.deleted).map((p) => ({ id: p.id, name: String(p.name || '?'), color: /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : '#d8321f' }));
      if (!N.players.length) throw err('In diesem Spiel gibt es noch keine Spieler.');
      if (N.host) N.pid = N.players.some((p) => p.id === state.activePlayerId) ? state.activePlayerId : N.players[0].id;
      N.choose(N.pid);
      N.plots = (await F.get(r('drive/plots'))).val() || {}; // schlägt fehl, wenn die neuen Regeln fehlen
    } catch (e) { console.warn(e); throw friendly(e); }
  };
  N.choose = (pid) => { const p = N.players.find((q) => q.id === pid); if (!p) throw err('Dein Profil gibt es nicht mehr.'); N.pid = pid; N.name = p.name; N.color = p.color; N.garage = (state.cars || []).filter((c) => c.ownerId === pid).map((c) => ({ id: String(c.id), name: String(c.name || 'Auto'), rarity: c.rarity, strength: Number(c.strength) || 1, speed: Number(c.speed) || 0 })); };
  N.loadAcct = async () => { try { const v = (await F.get(r('driveacct/' + N.pid))).val(); return v && v.json ? JSON.parse(v.json) : null; } catch (e) { throw friendly(e); } };
  /* erst schreiben, dann gilt der Platz: die Regeln lassen je Bauplatz nur einen Besitzer zu */
  N.claim = async (i, o) => { try { await timeout(F.set(r('drive/plots/' + i), o), 'zu langsam'); return true; } catch (e) { return false; } };
  N.enter = (car) => { // sichtbar werden und mithören
    N.online = true; const me = { p: N.pid, n: N.name.slice(0, 24), c: car.color, a: car.name.slice(0, 30) };
    const car0 = r('drive/cars/' + N.uid), pos0 = r('drive/pos/' + N.uid);
    announce = () => { F.onDisconnect(car0).remove(); F.onDisconnect(pos0).remove(); F.set(car0, me).catch(console.warn); last = null; };
    const on = (q, fn) => unsubs.push(F.onValue(q, (s) => fn(s.val() || {}), (e) => { console.warn(e); if (N.online) { N.leave(); N.onEnd && N.onEnd(); } }));
    unsubs.push(F.onValue(F.ref(db, '.info/connected'), (s) => { N.connected = !!s.val(); if (N.connected) announce(); }));
    on(r('drive/plots'), (v) => { N.plots = v; N.onPlots && N.onPlots(); });
    on(r('drive/cars'), (v) => { N.cars = v; N.onCars && N.onCars(); });
    // Positionen einzeln je Auto abonnieren: nur Änderungen fremder Autos werden geladen
    const seen = {}; unsubs.push(F.onValue(r('drive/cars'), (s) => { const v = s.val() || {}; for (const u in v) if (u !== N.uid && !seen[u]) { seen[u] = F.onValue(r('drive/pos/' + u), (q) => { const t = q.val(); if (typeof t === 'string' && N.onPos) N.onPos(u, t.split(',').map(Number)); }, console.warn); } for (const u in seen) if (!v[u]) { seen[u](); delete seen[u]; } }, console.warn));
    unsubs.push(() => { for (const u in seen) seen[u](); });
    unsubs.push(F.onValue(r('meta/hostUid'), (s) => { if (!s.exists() && N.online && N.connected) { N.leave(); N.onEnd && N.onEnd(); } }, () => {}));
  };
  N.leave = () => { if (!N.online) return; N.online = false; unsubs.forEach((u) => u()); unsubs = []; for (const k of ['cars', 'pos']) { const q = r('drive/' + k + '/' + N.uid); F.onDisconnect(q).cancel(); F.set(q, null).catch(() => {}); } N.cars = {}; };
  /* Position: höchstens 5-mal je Sekunde (bei vielen Autos 3-mal), im Stand nur alle 10 s ein Lebenszeichen */
  let last = null, lastT = 0;
  N.sendPos = (now, a) => { if (!N.online || !N.connected) return; const gap = Object.keys(N.cars).length > 4 ? 330 : 200, t = a.join(); if (now - lastT < (t === last ? 10000 : gap)) return; last = t; lastT = now; F.set(r('drive/pos/' + N.uid), t).catch(() => {}); };
  N.saveAcct = (o) => { if (N.online && N.connected) F.set(r('driveacct/' + N.pid), { json: JSON.stringify(o), ts: Date.now() }).catch(console.warn); };
})();
