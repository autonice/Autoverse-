/* AutoVerse Lieferfahrt – Verbindung zum bestehenden AutoVerse-Online-Spiel (Firebase, kostenloser Tarif).
   Beigetreten wird in AutoVerse selbst, das im Hintergrund weiterläuft und Spielcode, Profil und Garage liefert.
   Sie schreibt nur unter games/{code}/drive und games/{code}/driveacct, nie in den AutoVerse-Spielstand. */
(function () {
  'use strict';
  // gleiche Projektdaten wie in ../js/online.js (öffentlich, geschützt durch die Regeln)
  const CFG = { apiKey: 'AIzaSyA9738ufRqhXSqyphCwv-CKatSFct_jotU', authDomain: 'autoverse-auto.firebaseapp.com', databaseURL: 'https://autoverse-auto-default-rtdb.europe-west1.firebasedatabase.app', projectId: 'autoverse-auto', storageBucket: 'autoverse-auto.firebasestorage.app', messagingSenderId: '3813410907', appId: '1:3813410907:web:c4a1b986015f8e8dcf977e' };
  const get = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const err = (m) => Object.assign(new Error(m), { user: true });
  const N = window.Net = { online: false, connected: false, uid: null, code: null, pid: null, name: '', host: false, players: [], cars: {}, plots: {}, onPlots: null, onCars: null, onPos: null, onEnd: null };
  let F = null, db = null, unsubs = [], announce = null;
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
  /* Spielcode, Profil und Garage kommen direkt aus dem laufenden AutoVerse (js/drive.js) */
  N.connect = async (info, me) => {
    try {
      await init(); N.code = info.code; N.host = info.mode === 'host'; N.players = info.names; N.pid = me.id; N.name = me.name;
      N.plots = (await timeout(F.get(r('drive/plots')), 'Firebase antwortet nicht. Ist das Internet an?')).val() || {}; // schlägt fehl, wenn die Regeln fehlen
    } catch (e) { console.warn(e); throw friendly(e); }
  };
  N.loadAcct = async () => { try { const v = (await F.get(r('driveacct/' + N.pid))).val(); return v && v.json ? JSON.parse(v.json) : null; } catch (e) { throw friendly(e); } };
  /* erst schreiben, dann gilt der Platz: die Regeln lassen je Bauplatz nur einen Besitzer zu */
  N.claim = async (i, o) => { try { await timeout(F.set(r('drive/plots/' + i), o), 'zu langsam'); return true; } catch (e) { return false; } };
  let me = null;
  /* Auto unterwegs gewechselt oder umlackiert */
  N.restyle = (car) => { if (!N.online) return; Object.assign(me, { c: car.color, a: car.name.slice(0, 30), b: car.form }); if (N.connected) F.set(r('drive/cars/' + N.uid), me).catch(console.warn); };
  N.enter = (car) => { // sichtbar werden und mithören
    N.online = true; me = { p: N.pid, n: N.name.slice(0, 24), c: car.color, a: car.name.slice(0, 30), b: car.form };
    const car0 = r('drive/cars/' + N.uid), pos0 = r('drive/pos/' + N.uid);
    announce = () => { F.onDisconnect(car0).remove(); F.onDisconnect(pos0).remove(); F.set(car0, me).catch(console.warn); last = null; };
    const on = (q, fn) => unsubs.push(F.onValue(q, (s) => fn(s.val() || {}), (e) => { console.warn(e); if (N.online) { N.leave(); N.onEnd && N.onEnd(); } }));
    unsubs.push(F.onValue(F.ref(db, '.info/connected'), (s) => { N.connected = !!s.val(); if (N.connected) announce(); }));
    on(r('drive/plots'), (v) => { N.plots = v; N.onPlots && N.onPlots(); });
    on(r('drive/cars'), (v) => { N.cars = v; N.onCars && N.onCars(); });
    // Positionen einzeln je Auto abonnieren: nur Änderungen fremder Autos werden geladen
    const seen = {}; unsubs.push(F.onValue(r('drive/cars'), (s) => { const v = s.val() || {}; for (const u in v) if (u !== N.uid && !seen[u]) { seen[u] = F.onValue(r('drive/pos/' + u), (q) => { const t = q.val(); if (typeof t === 'string' && N.onPos) N.onPos(u, t.split(',')); }, console.warn); } for (const u in seen) if (!v[u]) { seen[u](); delete seen[u]; } }, console.warn));
    unsubs.push(() => { for (const u in seen) seen[u](); });
    unsubs.push(F.onValue(r('meta/hostUid'), (s) => { if (!s.exists() && N.online && N.connected) { N.leave(); N.onEnd && N.onEnd(); } }, () => {}));
  };
  N.leave = () => { if (!N.online) return; N.online = false; unsubs.forEach((u) => u()); unsubs = []; for (const k of ['cars', 'pos']) { const q = r('drive/' + k + '/' + N.uid); F.onDisconnect(q).cancel(); F.set(q, null).catch(() => {}); } N.cars = {}; };
  /* Position: höchstens 5-mal je Sekunde (bei vielen Autos 3-mal, dicht beieinander 10-mal, ein Zusammenstoß sofort), im Stand nur alle 10 s ein Lebenszeichen */
  let last = null, lastT = 0, lastX = '';
  N.sendPos = (now, a, extra, close) => { if (!N.online || !N.connected) return; const gap = close ? 100 : Object.keys(N.cars).length > 4 ? 330 : 200, t = a.join(), x = extra || ''; if (x === lastX || !x) { if (now - lastT < (t === last && x === lastX ? 10000 : gap)) return; } last = t; lastX = x; lastT = now; F.set(r('drive/pos/' + N.uid), x ? t + ',' + x : t).catch(() => {}); };
  N.saveAcct = (o) => { if (N.online && N.connected) F.set(r('driveacct/' + N.pid), { json: JSON.stringify(o), ts: Date.now() }).catch(console.warn); };
})();
