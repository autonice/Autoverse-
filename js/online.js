/* AutoVerse – Online-Spiel (Firebase Realtime Database, kostenloser Spark-Tarif)
   Das Gerät des Spielleiters ist maßgeblich: nur es schreibt den Spielstand. Mitspieler schicken Anfragen,
   der Spielleiter prüft Berechtigung und führt sie aus. Ohne Online-Sitzung bleibt alles wie bisher offline. */
(function (AV) {
  'use strict';
  const C = AV.C, U = AV.U, DB = AV.DB;
  const fail = (m) => { throw new C.GameError(m); };
  const CFG = {
    apiKey: 'AIzaSyA9738ufRqhXSqyphCwv-CKatSFct_jotU',
    authDomain: 'autoverse-auto.firebaseapp.com',
    databaseURL: 'https://autoverse-auto-default-rtdb.europe-west1.firebasedatabase.app',
    projectId: 'autoverse-auto',
    storageBucket: 'autoverse-auto.firebasestorage.app',
    messagingSenderId: '3813410907',
    appId: '1:3813410907:web:c4a1b986015f8e8dcf977e'
  };
  const LS = 'av-online';
  const O = AV.Online = { mode: 'off', code: null, connected: false, hostOnline: false, approved: false, playerId: null, devices: {}, players: [], uid: null, error: null };
  let F = null, db = null, uid = null, unsubs = [];
  const sess = () => { try { return JSON.parse(localStorage.getItem(LS) || 'null'); } catch (e) { return null; } };
  const setSess = (v) => { if (v) localStorage.setItem(LS, JSON.stringify(v)); else localStorage.removeItem(LS); };
  const changed = () => { if (AV.UI && AV.UI.onlineChanged) AV.UI.onlineChanged(); };

  /* ---------- Firebase laden (erst bei Bedarf, ca. 75 KB) ---------- */
  const loadLib = () => new Promise((res, rej) => {
    if (window.AVFirebase) return res();
    const s = document.createElement('script'); s.src = 'js/vendor/firebase.js';
    s.onload = res; s.onerror = () => rej(new C.GameError('Online-Modul konnte nicht geladen werden. Ist das Internet an?'));
    document.head.append(s);
  });
  const withTimeout = (p, ms, msg) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new C.GameError(msg)), ms))]);
  async function init() {
    if (db) return;
    await loadLib(); F = window.AVFirebase;
    const app = F.initializeApp(CFG);
    const auth = F.getAuth(app);
    db = F.getDatabase(app);
    const emu = localStorage.getItem('av-emu');   // nur für Tests
    if (emu) { F.connectAuthEmulator(auth, 'http://' + emu + ':9099', { disableWarnings: true }); F.connectDatabaseEmulator(db, emu, 9000); }
    let cred;
    try { cred = await withTimeout(F.signInAnonymously(auth), 15000, 'Keine Verbindung zum Online-Server. Ist das Internet an?'); }
    catch (e) { db = null; throw fbErr(e); }
    uid = O.uid = cred.user.uid;
    F.onValue(F.ref(db, '.info/connected'), (s) => { O.connected = !!s.val(); changed(); });
  }
  /* Firebase-Fehler verständlich machen (statt sie zu verschlucken) */
  const fbErr = (e) => {
    const m = String((e && (e.code || e.message)) || e);
    if (/permission/i.test(m)) return new C.GameError('Firebase lehnt den Zugriff ab. Wahrscheinlich sind die Sicherheitsregeln noch nicht veröffentlicht: Firebase-Konsole → Realtime Database → Regeln → Block einfügen → Veröffentlichen.');
    if (/admin-restricted|operation-not-allowed/i.test(m)) return new C.GameError('Anonyme Anmeldung ist in Firebase nicht aktiviert: Authentication → Anmeldemethode → Anonym einschalten.');
    if (/network|offline|unavailable/i.test(m)) return new C.GameError('Keine Verbindung zu Firebase. Ist das Internet an?');
    return e instanceof C.GameError ? e : new C.GameError('Firebase-Fehler: ' + m);
  };
  O.fbErr = fbErr;
  const r = (p) => F.ref(db, 'games/' + O.code + (p ? '/' + p : ''));
  const listen = (q, fn, kind) => { const u = (kind === 'added' ? F.onChildAdded : F.onValue)(q, fn, (e) => { console.warn(e); O.error = 'Zugriff verweigert (' + (e.code || e.message) + ')'; changed(); }); unsubs.push(u); return u; };

  /* ---------- Berechtigungen für Mitspieler: was darf Spieler P? ---------- */
  const own = (pid, P, what) => { if (!C.controls(P, pid)) fail('Das darfst du nur für dein eigenes Profil oder deine Unternehmen (' + what + ').'); };
  const host = () => fail('Das darf nur der Spielleiter.');
  const carOf = (id) => { const c = C.car(id); if (!c) fail('Fahrzeug nicht gefunden.'); return c; };
  const PERMS = {
    transfer: (P, from) => own(from, P, 'Überweisung'),
    dealerBuy: (P, carId, buyerId) => own(buyerId, P, 'Kauf'),
    sellToDealer: (P, carId) => own(carOf(carId).ownerId, P, 'Verkauf'),
    checkout: (P, buyerId) => own(buyerId, P, 'Einkauf'),
    saveProduct: (P, d) => {
      own(d && d.sellerId, P, 'Shop');
      if (d.id) { const x = C.product(d.id); if (x) own(x.sellerId, P, 'Shop'); }
      if (d.kind === 'car' && d.ref) own(carOf(d.ref.carId).ownerId, P, 'Auto');
      if (d.kind === 'land' && d.ref) { const it = C.landItem(d.ref.kind, d.ref.id); own(it && it.ownerId, P, 'Land'); }
      if (d.photoId) { const known = C.state.products.some((x) => x.photoId === d.photoId) || C.state.cars.some((x) => x.photoId === d.photoId); if (!known) fail('Fotos für Angebote kann nur der Spielleiter hinzufügen.'); }
    },
    deleteProduct: (P, id) => { const x = C.product(id); if (x) own(x.sellerId, P, 'Shop'); },
    createAuction: (P, carId) => own(carOf(carId).ownerId, P, 'Auktion'),
    placeBid: (P, aid, playerId) => own(playerId, P, 'Gebot'),
    endAuction: (P, aid) => { const a = C.auction(aid); own(a && a.sellerId, P, 'Auktion'); },
    cancelAuction: (P, aid) => { const a = C.auction(aid); own(a && a.sellerId, P, 'Auktion'); },
    saveContract: (P, d) => { own(d && d.employerId, P, 'Vertrag'); if (d.id) { const k = C.contract(d.id); if (k) own(k.employerId, P, 'Vertrag'); } },
    acceptJob: (P, id, employeeId) => own(employeeId, P, 'Auftrag'),
    payContract: (P, id) => { const k = C.contract(id); own(k && k.employerId, P, 'Gehalt'); },
    payPending: (P, id) => { const k = C.contract(id); own(k && k.employerId, P, 'Gehalt'); },
    endContract: (P, id) => { const k = C.contract(id); if (!k || (k.employerId !== P && k.employeeId !== P)) fail('Das ist nicht dein Vertrag.'); },
    buyLand: (P, kind, id, buyerId) => own(buyerId, P, 'Landkauf'),
    repairCar: (P, id, pct, free) => { own(carOf(id).ownerId, P, 'Werkstatt'); if (free) fail('Kostenlos reparieren darf nur der Spielleiter.'); },
    upgradeCar: (P, id, kind, free) => { own(carOf(id).ownerId, P, 'Werkstatt'); if (free) fail('Kostenlos verbessern darf nur der Spielleiter.'); },
    proposeTrade: (P, d) => { own(d && d.a, P, 'Handel'); },
    acceptTrade: (P, id) => { const o = C.offer(id); own(o && o.b, P, 'Handel'); },
    declineTrade: (P, id) => { const o = C.offer(id); if (!o || (o.a !== P && o.b !== P)) fail('Das ist nicht dein Handelsangebot.'); },
    // V3 Business & Banking
    createCompany: (P, d) => { if (!d || d.ownerId !== P) fail('Du kannst nur für dich selbst ein Unternehmen gründen.'); if (d.photoId) fail('Fotos fügt der Spielleiter hinzu.'); },
    updateCompany: (P, id, patch) => { const co = C.company(id); if (!co || co.ownerId !== P) fail('Das ist nicht dein Unternehmen.'); if (patch && patch.photoId !== undefined) fail('Fotos ändert der Spielleiter.'); },
    companyMove: (P, id) => { const co = C.company(id); if (!co || co.ownerId !== P) fail('Das ist nicht dein Unternehmen.'); },
    closeCompany: (P, id) => { const co = C.company(id); if (!co || co.ownerId !== P) fail('Das ist nicht dein Unternehmen.'); },
    offerRent: (P, d) => { const pl = d && C.landItem('plot', d.plotId); own(pl && pl.ownerId, P, 'Vermietung'); if (d.direct) fail('Der Mieter muss das Angebot selbst annehmen.'); },
    acceptRent: (P, id, tenantId) => own(tenantId, P, 'Miete'),
    payRentPending: (P, id) => { const r = C.rent(id); own(r && r.tenantId, P, 'Miete'); },
    extendRent: (P, id) => { const r = C.rent(id); own(r && r.landlordId, P, 'Vermietung'); },
    endRent: (P, id) => { const r = C.rent(id); if (!r || !(C.controls(P, r.landlordId) || C.controls(P, r.tenantId))) fail('Das ist nicht dein Mietvertrag.'); },
    requestLoan: (P, d) => own(d && d.borrowerId, P, 'Kredit'),
    repayLoan: (P, id) => { const l = C.loan(id); own(l && l.borrowerId, P, 'Kredit'); },
    declineLoan: (P, id) => { const l = C.loan(id); own(l && l.borrowerId, P, 'Kredit'); },
    approveLoan: () => host(),
    driveBook: (P, pid) => { if (pid !== P) fail('Du kannst nur für dich selbst buchen.'); },
    updateCar: (P, id, patch) => { own(carOf(id).ownerId, P, 'Auto'); if (Object.keys(patch || {}).some((k) => !['name', 'notes'].includes(k))) fail('Du darfst nur Name und Notizen deines Autos ändern.'); }
  };
  O.PERMS = PERMS;

  /* ---------- Mitspieler: Aktionen lokal vorprüfen, dann als Anfrage an den Spielleiter ---------- */
  let depth = 0;
  const origMutate = C.mutate, origPersist = C.persist;
  C.mutate = (fn, info) => {
    if (O.mode === 'client' && depth === 0) fail('Das darf nur der Spielleiter auf seinem Gerät.');
    return origMutate(fn, info);
  };
  C.persist = () => (O.mode === 'client' ? Promise.resolve() : origPersist());
  Object.keys(PERMS).forEach((op) => {
    const f = C[op]; if (typeof f !== 'function') return;
    C[op] = (...args) => {
      if (O.mode !== 'client' || depth > 0) return f(...args);
      if (!O.approved) fail('Warte noch auf die Freigabe durch den Spielleiter.');
      if (!O.connected) fail('Keine Internetverbindung. Geld-Aktionen sind gesperrt, bis die Verbindung wieder da ist.');
      if (!O.hostOnline) fail('Das Gerät des Spielleiters ist nicht online. Aktionen sind gesperrt.');
      PERMS[op](O.playerId, ...args);
      depth++;
      let res;
      try { res = f(...args); } finally { depth--; }
      send(op, args);
      return res;
    };
  });
  /* Handel: Mitspieler können nicht direkt buchen, sondern schicken ein Angebot */
  const directTrade = C.trade;
  C.trade = (spec) => (O.mode === 'client' && depth === 0 ? C.proposeTrade(spec) : directTrade(spec));

  /* Was ein Mitspieler sehen darf: eigenes Konto und eigene Buchungen; von anderen nur Name/Avatar.
     Autos, Markt, Auktionen und Karte sind für alle sichtbar (das echte Spiel liegt ja auch offen auf dem Tisch). */
  const filterFor = (s, P) => {
    const d = JSON.parse(JSON.stringify(s));
    const mine = new Set([P].concat((d.companies || []).filter((c) => c.ownerId === P).map((c) => c.id))), M = (id) => mine.has(id);
    const inv = (t) => t.money.some((m) => M(m.from) || M(m.to)) || t.cars.some((c) => M(c.from) || M(c.to)) || t.lands.some((l) => M(l.from) || M(l.to));
    d.players = d.players.map((p) => (p.id === P ? p : { id: p.id, name: p.name, avatar: p.avatar, color: p.color, photoId: p.photoId || null, deleted: p.deleted, balance: 0, startCapital: 0, hidden: true }));
    d.tx = d.tx.filter(inv).slice(0, 300);
    d.sales = d.sales.filter((x) => M(x.sellerId) || M(x.buyerId));
    d.contracts = d.contracts.filter((k) => M(k.employerId) || M(k.employeeId) || k.status === 'open');
    d.companies = (d.companies || []).map((c) => (M(c.id) ? c : Object.assign({}, c, { balance: 0, hidden: true, history: [] })));
    d.rents = (d.rents || []).filter((r) => M(r.landlordId) || M(r.tenantId) || (r.status === 'open' && !r.tenantId));
    d.loans = (d.loans || []).filter((l) => M(l.borrowerId));
    d.offers = (d.offers || []).filter((o) => o.a === P || o.b === P);
    d.bank = { balance: d.bank.balance, supply: 0, salaryRound: d.bank.salaryRound };
    d.drive = d.drive && d.drive[P] ? { [P]: d.drive[P] } : {};
    d.usedKeys = []; d.listings = []; d.activePlayerId = P;
    return d;
  };
  O.filterFor = filterFor;

  const send = (op, args) => {
    const rid = 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    O.pending = (O.pending || 0) + 1; changed();
    F.set(F.ref(db, 'games/' + O.code + '/req/' + uid + '/' + rid), { op, a: JSON.stringify(args), ts: Date.now() })
      .catch((e) => { O.pending--; AV.UI.toast('Senden fehlgeschlagen: ' + (e.message || e), { bad: true }); changed(); });
  };

  /* Fotos: Mitspieler holen fehlende Fotos einmalig vom Spielleiter */
  const origPhoto = C.photoURL;
  C.photoURL = async (id) => {
    const u = await origPhoto(id);
    if (u || O.mode !== 'client' || !O.approved || !id) return u;
    try {
      const s = await F.get(r('photos/' + id)); if (!s.exists()) return null;
      const blob = await (await fetch(s.val())).blob();
      await DB.put('photos', { id, saveId: null, blob });
      return origPhoto(id);
    } catch (e) { console.warn(e); return null; }
  };
  /* Während einer Online-Sitzung keine Spielstände wechseln */
  ['loadSave', 'createSave', 'importSave'].forEach((k) => { const f = C[k]; if (typeof f !== 'function') return; C[k] = (...a) => { if (O.mode !== 'off') fail('Bitte zuerst die Online-Sitzung beenden bzw. verlassen.'); return f(...a); }; });

  /* ---------- Spielleiter ---------- */
  const newCode = () => String(Math.floor(100000 + Math.random() * 900000));
  O.host = async () => {
    if (O.mode !== 'off') fail('Es läuft schon eine Online-Sitzung.');
    if (!C.players().length) fail('Lege zuerst Spieler an.');
    await init();
    let code = null;
    try {
      for (let i = 0; i < 8 && !code; i++) {
        const c = newCode(); O.code = c;
        const s = await withTimeout(F.get(r('meta')), 15000, 'Firebase antwortet nicht. Ist das Internet an?');
        if (!s.exists()) code = c;
      }
      if (!code) fail('Konnte keinen freien Spielcode finden. Bitte nochmal versuchen.');
      await F.set(r('meta'), { hostUid: uid, name: C.state.name, created: Date.now(), hostOnline: true, players: playerList() });
    } catch (e) { O.code = null; throw fbErr(e); }
    setSess({ mode: 'host', code, saveId: C.state.id });
    await hostAttach();
    return code;
  };
  const playerList = () => C.players().map((p) => ({ id: p.id, name: p.name, avatar: p.avatar || '🙂', color: p.color || '#888' }));
  let bTimer = null, rev = 0, uploaded = {};
  async function hostAttach() {
    O.mode = 'host'; O.approved = true;
    const m = await F.get(r('meta'));
    if (!m.exists() || m.val().hostUid !== uid) { setSess(null); O.mode = 'off'; fail('Diese Online-Sitzung gibt es nicht mehr.'); }
    uploaded = (m.val().photoIds) || {};
    rev = m.val().rev || 0;
    const hostFlag = F.ref(db, 'games/' + O.code + '/meta/hostOnline');
    unsubs.push(F.onValue(F.ref(db, '.info/connected'), (s) => { if (s.val()) { F.onDisconnect(hostFlag).set(false); F.set(hostFlag, true); O.hostOnline = true; changed(); } }));
    listen(r('devices'), (s) => {
      O.devices = s.val() || {};
      let fresh = false;
      Object.keys(O.devices).forEach((d) => { if (O.devices[d].grant && O.devices[d].grant.ok) { if (!watched.has(d)) fresh = true; watchReq(d); } });
      if (fresh) { clearTimeout(bTimer); bTimer = setTimeout(broadcast, 50); }
      changed();
    });
    unsubs.push(C.on(() => { clearTimeout(bTimer); bTimer = setTimeout(broadcast, 250); }));
    await broadcast();
    changed();
  }
  const watched = new Set();
  function watchReq(d) {
    if (watched.has(d)) return; watched.add(d);
    listen(r('req/' + d), (s) => handleReq(d, s.key, s.val()), 'added');
  }
  /* Eine Anfrage ausführen: Berechtigung prüfen, genau einmal buchen, Ergebnis zurückmelden */
  function handleReq(d, rid, q) {
    const dev = O.devices[d], key = 'rq:' + rid;
    let out;
    try {
      if (!dev || !dev.grant || !dev.grant.ok) fail('Gerät ist nicht freigegeben.');
      if (C.state.usedKeys.includes(key)) out = { ok: true, dup: true };
      else {
        const op = q && q.op, args = JSON.parse((q && q.a) || '[]');
        if (!PERMS[op]) fail('Unbekannte Aktion.');
        PERMS[op](dev.grant.playerId, ...args);
        C[op](...args);
        origMutate((s) => { s.usedKeys.push(key); if (s.usedKeys.length > 800) s.usedKeys.splice(0, s.usedKeys.length - 800); }, { type: 'online' });
        out = { ok: true, op };
      }
    } catch (e) { if (!(e instanceof C.GameError)) console.error(e); out = { ok: false, error: e.message || String(e) }; }
    out.ts = Date.now();
    F.update(r(), { ['res/' + d + '/' + rid]: out, ['req/' + d + '/' + rid]: null }).catch((e) => console.warn(e));
  }
  async function broadcast() {
    if (O.mode !== 'host') return;
    const s = C.state; rev++;
    const upd = { 'meta/players': playerList(), 'meta/name': s.name, 'meta/rev': rev };
    Object.keys(O.devices || {}).forEach((d) => { const g = O.devices[d].grant; if (g && g.ok && C.player(g.playerId)) upd['pstate/' + d] = { rev, json: JSON.stringify(filterFor(s, g.playerId)), ts: Date.now() }; });
    try { await F.update(r(), upd); } catch (e) { console.warn(e); O.error = 'Senden fehlgeschlagen'; changed(); return; }
    // Fotos einmalig hochladen (komprimierte JPEGs, je ca. 30–80 KB)
    const ids = new Set(); s.cars.forEach((c) => c.photoId && ids.add(c.photoId)); s.players.forEach((p) => p.photoId && ids.add(p.photoId)); s.products.forEach((p) => p.photoId && ids.add(p.photoId)); if (s.map && s.map.photoId) ids.add(s.map.photoId);
    for (const id of ids) {
      if (uploaded[id]) continue;
      const rec = await DB.get('photos', id); if (!rec) continue;
      const url = await new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = () => res(null); fr.readAsDataURL(rec.blob); });
      if (!url || url.length > 900000) continue;
      try { await F.update(r(), { ['photos/' + id]: url, ['meta/photoIds/' + id]: true }); uploaded[id] = true; } catch (e) { console.warn(e); }
    }
  }
  O.approve = (d, playerId) => F.set(r('devices/' + d + '/grant'), { ok: true, playerId, ts: Date.now() });
  O.kick = (d) => { watched.delete(d); return F.update(r(), { ['devices/' + d]: null, ['req/' + d]: null, ['res/' + d]: null, ['pstate/' + d]: null }); };
  O.endHost = async () => { try { await F.set(r(), null); } catch (e) { console.warn(e); } setSess(null); location.reload(); };

  /* ---------- Mitspieler ---------- */
  O.lookup = async (code) => {
    code = String(code || '').replace(/\D/g, '');
    if (code.length !== 6) fail('Der Spielcode hat 6 Ziffern.');
    await init(); O.code = code;
    let m;
    try { m = await withTimeout(F.get(r('meta')), 15000, 'Firebase antwortet nicht. Ist das Internet an?'); } catch (e) { O.code = null; throw fbErr(e); }
    if (!m.exists()) { O.code = null; fail('Kein Spiel mit diesem Code gefunden.'); }
    return m.val();
  };
  O.join = async (code, playerId, deviceName) => {
    const meta = await O.lookup(code);
    if (meta.hostUid === uid) fail('Dieses Gerät ist selbst der Spielleiter.');
    if (!(meta.players || []).some((p) => p.id === playerId)) fail('Bitte dein Spielerprofil wählen.');
    try { await F.set(r('devices/' + uid + '/hello'), { name: String(deviceName || 'Gerät').slice(0, 40), playerId, ts: Date.now() }); } catch (e) { throw fbErr(e); }
    setSess({ mode: 'client', code: O.code, playerId });
    await clientAttach();
  };
  let lastRev = 0, wasApproved = false;
  async function clientAttach() {
    O.mode = 'client'; O.approved = false;
    listen(r('meta'), (s) => {
      const m = s.val();
      if (!m) { if (O.mode === 'client') O.leave('Der Spielleiter hat die Sitzung beendet.'); return; }
      O.hostOnline = !!m.hostOnline; O.players = m.players || []; O.name = m.name; changed();
    });
    listen(F.ref(db, 'games/' + O.code + '/devices/' + uid + '/grant'), (s) => {
      const g = s.val();
      if (g && g.ok) {
        O.approved = true; O.playerId = g.playerId; setSess({ mode: 'client', code: O.code, playerId: g.playerId });
        if (!wasApproved) { wasApproved = true; listen(r('pstate/' + uid), onState); listen(F.ref(db, 'games/' + O.code + '/res/' + uid), onRes, 'added'); }
      } else if (wasApproved) { O.leave('Der Spielleiter hat dieses Gerät getrennt.'); return; }
      changed();
    });
  }
  function onState(s) {
    const v = s.val(); if (!v || !v.json || v.rev === lastRev) return;
    let d; try { d = JSON.parse(v.json); } catch (e) { return; }
    if (!d || !Array.isArray(d.players) || !Array.isArray(d.cars) || !Array.isArray(d.tx) || !d.bank) return;   // unvollständig: ignorieren
    lastRev = v.rev;
    try { C.setRemoteState(C.normalize(d)); } catch (e) { console.error(e); }
  }
  function onRes(s) {
    const v = s.val() || {};
    O.pending = Math.max(0, (O.pending || 0) - 1);
    if (!v.ok && !v.dup) AV.UI.toast('Spielleiter hat abgelehnt: ' + v.error, { bad: true, ms: 6000 });
    F.set(s.ref, null).catch(() => {});
    changed();
  }
  O.leave = (msg) => { setSess(null); O.mode = 'off'; unsubs.forEach((u) => { try { u(); } catch (e) { /* egal */ } }); if (msg) alertLater(msg); location.reload(); };
  const alertLater = (msg) => { try { sessionStorage.setItem('av-online-msg', msg); } catch (e) { /* egal */ } };

  /* ---------- Nach dem Neuladen fortsetzen ---------- */
  O.resume = async () => {
    try { const m = sessionStorage.getItem('av-online-msg'); if (m) { sessionStorage.removeItem('av-online-msg'); setTimeout(() => AV.UI.toast(m, { ms: 6000 }), 600); } } catch (e) { /* egal */ }
    const s = sess(); if (!s) return;
    try {
      await init(); O.code = s.code;
      if (s.mode === 'host') { if (C.state.id !== s.saveId) { setSess(null); return; } await hostAttach(); }
      else { await clientAttach(); }
    } catch (e) { console.warn(e); O.error = e.message || String(e); O.mode = s.mode; O.code = s.code; changed(); retryLater(); }
  };
  let retryT = null;
  const retryLater = () => { clearTimeout(retryT); retryT = setTimeout(() => { O.mode = 'off'; O.resume(); }, 8000); };
  O.status = () => {
    if (O.mode === 'off') return null;
    if (O.error && !db) return { cls: 'bad', text: 'Offline · ' + O.code };
    if (!O.connected) return { cls: 'bad', text: 'Verbindung weg … ' };
    if (O.mode === 'client' && !O.approved) return { cls: 'warn', text: 'Wartet auf Freigabe' };
    if (O.mode === 'client' && !O.hostOnline) return { cls: 'warn', text: 'Spielleiter offline' };
    return { cls: 'ok', text: (O.mode === 'host' ? 'Spielleiter · ' : 'Online · ') + O.code };
  };
})(window.AV);
