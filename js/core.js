/* AutoVerse – Spiellogik und Datenhaltung (ohne DOM-Rendering) */
(function (AV) {
  'use strict';
  const U = AV.U, D = AV.D, DB = AV.DB, G = AV.Grid;
  const C = {};
  const SCHEMA = 5;

  class GameError extends Error {}
  C.GameError = GameError;
  const fail = (msg) => { throw new GameError(msg); };

  C.state = null;       // aktiver Spielstand (Daten)
  const listeners = new Set();
  C.on = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
  const emit = (info) => listeners.forEach((fn) => { try { fn(info); } catch (e) { console.error(e); } });

  /* ---------- Standardwerte ---------- */
  C.defaultSettings = () => ({
    startCapital: 50000,
    rarities: U.clone(D.RARITIES),
    repairPct: 0.5,          // Reparaturkosten je 1 % Schaden in % des Fahrzeugwerts
    upgradeCost: { armor: 2000, speed: 2000, power: 3000, ability: 5000 },
    upgradeValuePct: 50,     // so viel % der Upgrade-Kosten steigt der Fahrzeugwert
    maxLevel: { armor: 5, speed: 5, abilities: 3 },
    landPricePerCell: 100,
    eventsEnabled: true,
    eventToggles: Object.fromEntries(D.EVENTS.map((e) => [e.key, true])),
    eventScale: 100,         // Stärke der vorgeschlagenen Auswirkungen in %
    inflation: true,         // Autopreise steigen mit dem Geld im Spiel
    cellCm: null,            // Maßstab: 1 Feld = x cm (leer = nur Felder anzeigen)
    dealerSlots: 5,          // Autos, die der Händler gleichzeitig anbietet
    startCars: 2,            // Startautos pro Spieler (Einrichtungsassistent)
    baseSalaryOn: true,      // Grundgehalt der Weltbank pro Spielrunde
    baseSalary: 1000,
    buybackPct: 60,          // Händler kauft Gebrauchtwagen für x % des Werts (mal Zustand)
    loansOn: true,           // V3: Kredite der Weltbank
    loanRate: 10,            // Zinsen in % auf den Kreditbetrag (fest, einmalig)
    loanMax: 50000,          // höchstens so viel offene Kredite pro Konto
    loanRounds: 5            // vorgeschlagene Laufzeit in Runden
  });
  C.emptyMap = () => ({ w: 0, h: 0, cells: '', heights: '', islands: [], plots: [], markers: [], lines: [], islandSeq: 0 });

  C.newGameData = (name) => ({
    schema: SCHEMA,
    id: U.uid('s'),
    name: name || 'Neues Spiel',
    created: Date.now(),
    updated: Date.now(),
    settings: C.defaultSettings(),
    players: [], cars: [], powers: U.clone(D.POWERS),
    listings: [], auctions: [], tx: [], events: [], usedKeys: [],
    products: [], sales: [], contracts: [], dealer: { offer: [] }, round: 1, setupDone: false,
    bank: { balance: 0, supply: 0, salaryRound: 0 }, offers: [], companies: [], rents: [], loans: [],
    rules: D.DEFAULT_RULES.map(([cat, title, text]) => ({ id: U.uid('r'), cat, title, text })),
    map: C.emptyMap()
  });

  /* Fehlende Felder ergänzen (ältere oder importierte Spielstände) */
  C.normalize = (d) => {
    if (!d || typeof d !== 'object') fail('Ungültiger Spielstand.');
    const def = C.newGameData(d.name);
    const oldSchema = d.schema || 1;
    for (const k of ['players', 'cars', 'powers', 'listings', 'auctions', 'tx', 'events', 'rules', 'usedKeys', 'products', 'sales', 'contracts', 'offers', 'companies', 'rents', 'loans']) if (!Array.isArray(d[k])) d[k] = def[k];
    if (!d.dealer || !Array.isArray(d.dealer.offer)) d.dealer = { offer: [] };
    if (!(d.round >= 1)) d.round = 1;
    d.settings = Object.assign(C.defaultSettings(), d.settings || {});
    d.settings.eventToggles = Object.assign(C.defaultSettings().eventToggles, d.settings.eventToggles || {});
    d.settings.upgradeCost = Object.assign(C.defaultSettings().upgradeCost, d.settings.upgradeCost || {});
    d.settings.maxLevel = Object.assign(C.defaultSettings().maxLevel, d.settings.maxLevel || {});
    if (!Array.isArray(d.settings.rarities) || d.settings.rarities.length !== 6) d.settings.rarities = U.clone(D.RARITIES);
    d.map = Object.assign(C.emptyMap(), d.map || {});
    for (const k of ['islands', 'plots', 'markers', 'lines']) if (!Array.isArray(d.map[k])) d.map[k] = [];
    d.cars.forEach((c) => { c.abilities = c.abilities || []; c.log = c.log || []; c.armor = c.armor || 0; c.speed = c.speed || 0; if (c.condition == null) c.condition = 100; });
    if (oldSchema < 2) {
      // V1 -> V2: Laden-Angebote werden Shop-Produkte, Gebiete "zu verkaufen" ebenso. Nichts wird gelöscht.
      d.setupDone = true;
      d.listings.forEach((l) => {
        const car = d.cars.find((c) => c.id === l.carId); if (!car || car.ownerId !== l.sellerId) return;
        d.products.push({ id: U.uid('pr'), sellerId: l.sellerId, kind: 'car', ref: { carId: car.id }, name: car.name, photoId: car.photoId || null, price: l.price, qty: 1, desc: '', category: 'Autos', discount: 0, active: true, created: l.created || Date.now() });
      });
      d.listings = [];
      [['island', d.map.islands], ['plot', d.map.plots]].forEach(([kind, arr]) => arr.forEach((it) => {
        if (it.forSale && it.ownerId) d.products.push({ id: U.uid('pr'), sellerId: it.ownerId, kind: 'land', ref: { kind, id: it.id }, name: it.name, photoId: null, price: it.price != null ? it.price : 0, qty: 1, desc: '', category: kind === 'island' ? 'Inseln' : 'Grundstücke', discount: 0, active: true, created: Date.now(), autoPrice: it.price == null });
        delete it.forSale;
      }));
    }
    // V2 Phase 2: Grundstücke sind Polygone (Rechtecke werden 4-Eck-Polygone, Fläche bleibt gleich)
    d.map.plots.forEach((p) => { if (!Array.isArray(p.pts) || p.pts.length < 3) p.pts = AV.Geo.rect(p.x || 0, p.y || 0, p.w || 1, p.h || 1); syncBox(p); });
    // V2.1: Weltbank mit eigenem Konto. Bisher war die Bank unendlich: Startkapital und „Geld hinzugefügt“ entstanden neu,
    // alles andere, was an die Bank ging, wird jetzt ihre Anfangsreserve (nie negativ). Spielerkonten bleiben unverändert.
    if (!d.bank || typeof d.bank.balance !== 'number') {
      const MINT = ['start', 'deposit'], byId = new Map(d.tx.map((t) => [t.id, t]));
      let res = 0;
      for (const t of d.tx) {
        const orig = t.type === 'reversal' && t.reversalOf ? byId.get(t.reversalOf) : null;
        if (MINT.includes(t.type) || (orig && MINT.includes(orig.type))) continue;
        for (const m of t.money || []) { if (m.to == null && m.from) res += m.amount; if (m.from == null && m.to && t.type !== 'event') res -= m.amount; }
      }
      const players = d.players.filter((x) => !x.deleted).reduce((a, x) => a + (x.balance || 0), 0);
      d.bank = { balance: Math.max(0, res), supply: 0, salaryRound: d.round || 1, migrated: Date.now() };
      d.bank.supply = players + d.bank.balance;
    }
    if (!(d.bank.salaryRound >= 0)) d.bank.salaryRound = 0;
    d.schema = SCHEMA;
    d.id = d.id || U.uid('s');
    d.created = d.created || Date.now();
    d.updated = d.updated || Date.now();
    return d;
  };

  /* ---------- Speichern ---------- */
  let saveChain = Promise.resolve();
  let lastSnapshot = 0;
  C.saveStatus = 'ok';
  C.persist = () => {
    const s = C.state; if (!s) return Promise.resolve();
    const record = { id: s.id, name: s.name, created: s.created, updated: s.updated, deleted: false, data: U.clone(s) };
    saveChain = saveChain.then(() => DB.put('saves', record)).then(() => { C.saveStatus = 'ok'; })
      .catch((e) => { console.error(e); C.saveStatus = 'error'; emit({ type: 'saveError', error: e }); });
    if (Date.now() - lastSnapshot > 10 * 60 * 1000) { lastSnapshot = Date.now(); C.snapshot('Automatisch'); }
    return saveChain;
  };
  C.flush = () => saveChain;

  /* Jede Änderung läuft hierüber: bei Fehlern wird der alte Zustand wiederhergestellt */
  C.mutate = (fn, info) => {
    const s = C.state; if (!s) fail('Kein Spielstand geladen.');
    const backup = U.clone(s);
    let result;
    try { result = fn(s); }
    catch (e) { C.state = backup; throw e; }
    s.updated = Date.now();
    C.persist();
    emit(info || { type: 'change' });
    return result;
  };

  /* Online-Mitspieler: Spielstand vom Spielleiter übernehmen (nicht lokal speichern) */
  C.setRemoteState = (d) => { C.state = d; emit({ type: 'remote' }); };
  C.emitChange = (info) => emit(info || { type: 'change' });

  /* ---------- Spielstände ---------- */
  C.listSaves = async () => {
    const all = await DB.getAll('saves');
    return all.map((r) => ({ id: r.id, name: r.name, created: r.created, updated: r.updated, deleted: !!r.deleted,
      players: (r.data.players || []).filter((p) => !p.deleted).length, cars: (r.data.cars || []).length }))
      .sort((a, b) => b.updated - a.updated);
  };
  C.loadSave = async (id) => {
    const r = await DB.get('saves', id);
    if (!r || r.deleted) fail('Spielstand nicht gefunden.');
    await C.flush();
    C.state = C.normalize(r.data);
    await DB.setMeta('activeSave', id);
    lastSnapshot = 0;
    emit({ type: 'load' });
    return C.state;
  };
  C.createSave = async (name) => {
    await C.flush();
    C.state = C.newGameData(name);
    await DB.put('saves', { id: C.state.id, name: C.state.name, created: C.state.created, updated: C.state.updated, deleted: false, data: U.clone(C.state) });
    await DB.setMeta('activeSave', C.state.id);
    emit({ type: 'load' });
    return C.state;
  };
  C.boot = async () => {
    try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch (e) { /* egal */ }
    const id = await DB.getMeta('activeSave');
    if (id) { try { await C.loadSave(id); return; } catch (e) { console.warn(e); } }
    const saves = (await C.listSaves()).filter((s) => !s.deleted);
    if (saves.length) await C.loadSave(saves[0].id); else await C.createSave('Mein erstes Spiel');
  };
  C.renameSave = (name) => { name = String(name || '').trim(); if (!name) fail('Bitte einen Namen eingeben.'); C.mutate((s) => { s.name = name; }); };
  C.duplicateSave = async (id) => {
    const r = await DB.get('saves', id); if (!r) fail('Spielstand nicht gefunden.');
    const data = U.clone(r.data); data.id = U.uid('s'); data.name = r.name + ' (Kopie)'; data.created = data.updated = Date.now();
    await DB.put('saves', { id: data.id, name: data.name, created: data.created, updated: data.updated, deleted: false, data });
    return data.id;
  };
  C.trashSave = async (id) => {
    const r = await DB.get('saves', id); if (!r) return;
    await C.snapshot('Vor dem Löschen', r.data);
    r.deleted = true; r.deletedAt = Date.now(); await DB.put('saves', r);
    if (C.state && C.state.id === id) {
      C.state = null;
      const rest = (await C.listSaves()).filter((s) => !s.deleted);
      if (rest.length) await C.loadSave(rest[0].id); else await C.createSave('Neues Spiel');
    }
  };
  C.restoreSave = async (id) => { const r = await DB.get('saves', id); if (!r) return; r.deleted = false; await DB.put('saves', r); };
  C.purgeSave = async (id) => {
    const r = await DB.get('saves', id); if (!r || !r.deleted) fail('Nur Spielstände im Papierkorb können endgültig gelöscht werden.');
    await DB.del('saves', id);
    await DB.deleteBySave('snapshots', id);
    await C.gcPhotos();
  };

  /* Fotos, die von keinem Spielstand und keinem Sicherungspunkt mehr benutzt werden, entfernen */
  const photoIdsOf = (d) => {
    const ids = [];
    (d.cars || []).forEach((c) => c.photoId && ids.push(c.photoId));
    (d.players || []).forEach((p) => p.photoId && ids.push(p.photoId));
    return ids;
  };
  C.gcPhotos = async () => {
    const used = new Set();
    (await DB.getAll('saves')).forEach((r) => photoIdsOf(r.data).forEach((i) => used.add(i)));
    (await DB.getAll('snapshots')).forEach((r) => photoIdsOf(r.data).forEach((i) => used.add(i)));
    const photos = await DB.getAll('photos');
    for (const p of photos) if (!used.has(p.id)) await DB.del('photos', p.id);
  };

  /* ---------- Sicherungspunkte ---------- */
  const MAX_SNAPSHOTS = 15;
  C.snapshot = async (reason, data) => {
    data = data || C.state; if (!data) return;
    const snap = { id: U.uid('snap'), saveId: data.id, ts: Date.now(), reason: reason || 'Manuell', data: U.clone(data) };
    await DB.put('snapshots', snap);
    const all = (await DB.getAllBy('snapshots', 'saveId', data.id)).sort((a, b) => b.ts - a.ts);
    for (const old of all.slice(MAX_SNAPSHOTS)) await DB.del('snapshots', old.id);
    return snap.id;
  };
  C.listSnapshots = async (saveId) => (await DB.getAllBy('snapshots', 'saveId', saveId || C.state.id))
    .sort((a, b) => b.ts - a.ts)
    .map((s) => ({ id: s.id, ts: s.ts, reason: s.reason, players: (s.data.players || []).filter((p) => !p.deleted).length, cars: (s.data.cars || []).length, tx: (s.data.tx || []).length }));
  C.restoreSnapshot = async (snapId) => {
    const snap = await DB.get('snapshots', snapId); if (!snap) fail('Sicherungspunkt nicht gefunden.');
    await C.snapshot('Vor Wiederherstellung');
    const data = C.normalize(U.clone(snap.data));
    data.id = C.state.id; data.updated = Date.now();
    C.state = data;
    await C.persist();
    emit({ type: 'load' });
  };

  /* ---------- Fotos ---------- */
  const urlCache = new Map();
  C.savePhoto = async (blob) => {
    const id = U.uid('ph');
    await DB.put('photos', { id, saveId: C.state ? C.state.id : null, blob });
    return id;
  };
  C.photoURL = async (id) => {
    if (!id) return null;
    if (urlCache.has(id)) return urlCache.get(id);
    const r = await DB.get('photos', id);
    if (!r) return null;
    const url = URL.createObjectURL(r.blob);
    urlCache.set(id, url);
    return url;
  };

  /* ---------- Export / Import ---------- */
  C.exportSave = async (id) => {
    const r = id ? await DB.get('saves', id) : { data: C.state };
    if (!r) fail('Spielstand nicht gefunden.');
    const photos = {};
    for (const pid of photoIdsOf(r.data)) {
      const p = await DB.get('photos', pid);
      if (p) photos[pid] = await U.blobToDataURL(p.blob);
    }
    const payload = { format: 'autoverse-backup', version: 1, exported: Date.now(), save: r.data, photos };
    return new Blob([JSON.stringify(payload)], { type: 'application/json' });
  };
  C.importSave = async (text) => {
    let payload;
    try { payload = JSON.parse(text); } catch (e) { fail('Die Datei ist kein gültiges AutoVerse-Backup.'); }
    if (!payload || payload.format !== 'autoverse-backup' || !payload.save) fail('Die Datei ist kein AutoVerse-Backup.');
    const data = C.normalize(U.clone(payload.save));
    for (const [pid, url] of Object.entries(payload.photos || {})) {
      const exists = await DB.get('photos', pid);
      if (!exists) await DB.put('photos', { id: pid, saveId: null, blob: U.dataURLToBlob(url) });
    }
    // Schutz vor Überschreiben: Import wird immer als neuer Spielstand angelegt
    data.id = U.uid('s');
    data.name = (data.name || 'Spiel') + ' (Import)';
    data.updated = Date.now();
    await DB.put('saves', { id: data.id, name: data.name, created: data.created, updated: data.updated, deleted: false, data });
    return data.id;
  };

  /* ---------- Hilfen ---------- */
  C.player = (id) => C.state.players.find((p) => p.id === id);
  C.players = () => C.state.players.filter((p) => !p.deleted);
  C.car = (id) => C.state.cars.find((c) => c.id === id);
  C.power = (id) => C.state.powers.find((p) => p.id === id);
  C.rarity = (key) => C.state.settings.rarities.find((r) => r.key === key) || C.state.settings.rarities[0];
  C.rarityIndex = (key) => Math.max(0, C.state.settings.rarities.findIndex((r) => r.key === key));
  C.ownerName = (id) => (id ? C.playerName(id) : 'Autohändler');
  /* V3: Unternehmen haben ein eigenes Konto. acct = Spieler oder Unternehmen. */
  C.company = (id) => (C.state.companies || []).find((c) => c.id === id);
  C.companies = () => (C.state.companies || []).filter((c) => !c.closed);
  C.acct = (id) => C.player(id) || C.company(id);
  C.isCompany = (id) => !!C.company(id);
  C.playerName = (id) => { if (!id) return 'Weltbank'; const p = C.player(id); if (p) return p.name + (p.deleted ? ' (gelöscht)' : ''); const c = C.company(id); return c ? (c.logo || '🏢') + ' ' + c.name + (c.closed ? ' (aufgelöst)' : '') : 'Unbekannt'; };

  const intAmount = (v, label, allowZero) => {
    const n = typeof v === 'number' ? v : U.parseAmount(v);
    if (!Number.isFinite(n) || Math.round(n) !== n) fail((label || 'Betrag') + ' ist ungültig.');
    if (n < 0) fail((label || 'Betrag') + ' darf nicht negativ sein.');
    if (!allowZero && n === 0) fail((label || 'Betrag') + ' muss größer als 0 sein.');
    if (n > 1e12) fail((label || 'Betrag') + ' ist zu groß.');
    return n;
  };
  C.intAmount = intAmount;

  /* ---------- Buchungen (Kern) ----------
     spec = {type, title, note, key, money:[{from,to,amount}], cars:[{carId,from,to}], lands:[{kind,id,from,to}], allowLocked:[carId], meta}
     from/to = Spieler-ID oder null (= Bank). Alles wird erst geprüft, dann gemeinsam ausgeführt. */
  C.commit = (spec) => {
    const s = C.state;
    if (spec.key && s.usedKeys.includes(spec.key)) fail('Diese Buchung wurde bereits ausgeführt (Doppelbuchung verhindert).');
    const money = (spec.money || []).filter((m) => m.amount > 0);
    const cars = spec.cars || [], lands = spec.lands || [];
    if (!money.length && !cars.length && !lands.length && !(spec.mint > 0) && !(spec.burn > 0)) fail('Es gibt nichts zu buchen.');
    const net = {};
    const mint = spec.mint > 0 ? intAmount(spec.mint) : 0, burn = spec.burn > 0 ? intAmount(spec.burn) : 0;
    let bankDelta = mint - burn;
    const checkPlayer = (id) => { if (id == null) return; const p = C.acct(id); if (!p || p.deleted || p.closed) fail(C.isCompany(id) ? 'Das Unternehmen gibt es nicht mehr.' : 'Spieler existiert nicht.'); };
    for (const m of money) {
      intAmount(m.amount);
      checkPlayer(m.from); checkPlayer(m.to);
      if (m.from === m.to) fail('Absender und Empfänger sind identisch.');
      if (m.from) net[m.from] = (net[m.from] || 0) - m.amount; else bankDelta -= m.amount;
      if (m.to) net[m.to] = (net[m.to] || 0) + m.amount; else bankDelta += m.amount;
    }
    if (s.bank.balance + bankDelta < 0) fail('Die Weltbank hat nicht genug Geld (' + U.money(s.bank.balance) + ' vorhanden, ' + U.money(-bankDelta) + ' benötigt).');
    for (const [pid, delta] of Object.entries(net)) {
      const p = C.acct(pid);
      if (p.balance + delta < 0) fail(p.name + ' hat nicht genug Guthaben (' + U.money(p.balance) + ' vorhanden, ' + U.money(-delta) + ' benötigt).');
    }
    const seenCars = new Set();
    for (const c of cars) {
      const car = C.car(c.carId); if (!car) fail('Fahrzeug nicht gefunden.');
      if (seenCars.has(c.carId)) fail('Ein Fahrzeug ist doppelt im Handel enthalten.');
      seenCars.add(c.carId);
      if ((car.ownerId || null) !== (c.from || null)) fail(car.name + ' gehört nicht (mehr) ' + C.playerName(c.from) + '.');
      checkPlayer(c.to);
      const lock = C.carLock(car.id);
      if (lock && !(spec.allowLocked || []).includes(car.id)) fail(car.name + ' ist gerade ' + (lock.type === 'auction' ? 'in einer Auktion' : 'im Laden angeboten') + '.');
    }
    for (const l of lands) {
      const item = C.landItem(l.kind, l.id); if (!item) fail('Gebiet nicht gefunden.');
      if ((item.ownerId || null) !== (l.from || null)) fail(item.name + ' gehört nicht (mehr) ' + C.playerName(l.from) + '.');
      checkPlayer(l.to);
    }
    // Ausführen
    s.bank.balance += bankDelta; s.bank.supply += mint - burn;
    for (const m of money) {
      if (m.from) C.acct(m.from).balance -= m.amount;
      if (m.to) C.acct(m.to).balance += m.amount;
    }
    for (const c of cars) {
      const car = C.car(c.carId); car.ownerId = c.to || null;
      s.products = s.products.filter((p) => !(p.kind === 'car' && p.ref.carId === car.id));
      s.dealer.offer = s.dealer.offer.filter((id) => id !== car.id);
      car.log.unshift({ ts: Date.now(), text: 'Besitzer: ' + C.playerName(c.from) + ' → ' + C.playerName(c.to) });
    }
    for (const l of lands) { const item = C.landItem(l.kind, l.id); item.ownerId = l.to || null; s.products = s.products.filter((p) => !(p.kind === 'land' && p.ref.id === l.id)); if (C.afterLandMove) C.afterLandMove(s, l.kind, l.id, l.from || null, l.to || null); }
    const tx = {
      id: U.uid('t'), ts: Date.now(), type: spec.type || 'transfer', title: spec.title || '', note: spec.note || '',
      money: money.map((m) => ({ from: m.from || null, to: m.to || null, amount: m.amount })),
      cars: cars.map((c) => ({ carId: c.carId, name: C.car(c.carId).name, from: c.from || null, to: c.to || null })),
      lands: lands.map((l) => ({ kind: l.kind, id: l.id, name: C.landItem(l.kind, l.id).name, from: l.from || null, to: l.to || null })),
      meta: spec.meta || null, reversalOf: spec.reversalOf || null, reversedBy: null,
      round: s.round, mint: mint || undefined, burn: burn || undefined
    };
    s.tx.unshift(tx);
    if (spec.key) { s.usedKeys.push(spec.key); if (s.usedKeys.length > 500) s.usedKeys.splice(0, s.usedKeys.length - 500); }
    return tx;
  };
  C.book = (spec) => C.mutate(() => C.commit(spec));

  C.TX_TYPES = {
    transfer: 'Überweisung', deposit: 'Einzahlung', withdraw: 'Abbuchung', purchase: 'Ladenkauf', trade: 'Handel',
    auction: 'Auktion', workshop: 'Werkstatt', land: 'Grundstück', owner: 'Besitzerwechsel', event: 'Ereignis',
    reversal: 'Storno', start: 'Startkapital', bankbuy: 'Kauf von der Weltbank', basesalary: 'Grundgehalt', bankpay: 'Auszahlung Weltbank', mint: 'Neues Geld', buyback: 'Ankauf Händler', leave: 'Spieler gelöscht'
  };

  /* Storno: macht alle Teile einer Buchung nachvollziehbar rückgängig */
  C.canReverse = (tx) => !tx.reversedBy && !tx.reversalOf && tx.type !== 'reversal';
  C.reverse = (txId, key) => C.mutate((s) => {
    const tx = s.tx.find((t) => t.id === txId); if (!tx) fail('Buchung nicht gefunden.');
    if (!C.canReverse(tx)) fail('Diese Buchung kann nicht storniert werden.');
    if (C.beforeReverse) C.beforeReverse(s, tx);
    const r = C.commit({
      type: 'reversal', key, reversalOf: tx.id, mint: tx.burn || 0, burn: tx.mint || 0,
      title: 'Storno: ' + (tx.title || C.TX_TYPES[tx.type] || ''),
      money: tx.money.map((m) => ({ from: m.to, to: m.from, amount: m.amount })),
      cars: tx.cars.map((c) => ({ carId: c.carId, from: c.to, to: c.from })),
      lands: tx.lands.map((l) => ({ kind: l.kind, id: l.id, from: l.to, to: l.from }))
    });
    tx.reversedBy = r.id;
    if (C.afterReverse) C.afterReverse(s, tx);
    if (tx.meta && tx.meta.auctionId) { const a = s.auctions.find((x) => x.id === tx.meta.auctionId); if (a) a.note = 'Ergebnis storniert'; }
    if (tx.meta && tx.meta.workshop) { const car = C.car(tx.meta.workshop.carId); if (car) car.log.unshift({ ts: Date.now(), text: 'Werkstatt-Zahlung storniert (Werte bleiben)' }); }
    return r;
  });

  /* ---------- Spieler ---------- */
  C.addPlayer = ({ name, avatar, color, startCapital, photoId }) => C.mutate((s) => {
    name = String(name || '').trim(); if (!name) fail('Bitte einen Namen eingeben.');
    if (C.players().some((p) => p.name.toLowerCase() === name.toLowerCase())) fail('Es gibt schon einen Spieler mit diesem Namen.');
    const cap = intAmount(startCapital == null || startCapital === '' ? s.settings.startCapital : startCapital, 'Startkapital', true);
    const p = { id: U.uid('p'), name, avatar: avatar || U.pick(D.AVATARS), color: color || D.PLAYER_COLORS[s.players.length % D.PLAYER_COLORS.length], photoId: photoId || null, balance: 0, startCapital: cap, created: Date.now(), deleted: false };
    s.players.push(p);
    if (cap > 0) C.commit({ type: 'start', title: 'Startkapital', mint: cap, money: [{ from: null, to: p.id, amount: cap }] });
    return p;
  });
  C.updatePlayer = (id, patch) => C.mutate(() => {
    const p = C.player(id); if (!p) fail('Spieler nicht gefunden.');
    if (patch.name != null) {
      const name = String(patch.name).trim(); if (!name) fail('Bitte einen Namen eingeben.');
      if (C.players().some((o) => o.id !== id && o.name.toLowerCase() === name.toLowerCase())) fail('Es gibt schon einen Spieler mit diesem Namen.');
      p.name = name;
    }
    ['avatar', 'color', 'photoId'].forEach((k) => { if (patch[k] !== undefined) p[k] = patch[k]; });
  });
  /* Löschen: Autos und Gebiete werden besitzerlos, Angebote und Auktionen beendet. Verlauf bleibt lesbar. */
  C.deletePlayer = (id) => C.mutate((s) => {
    const p = C.player(id); if (!p) fail('Spieler nicht gefunden.');
    if (C.beforePlayerDelete) C.beforePlayerDelete(s, id);
    if (p.balance > 0) C.commit({ type: 'leave', title: 'Restguthaben von ' + p.name + ' an die Weltbank', money: [{ from: p.id, to: null, amount: p.balance }] });
    s.products = s.products.filter((l) => l.sellerId !== id);
    s.contracts.forEach((k) => { if ((k.employerId === id || k.employeeId === id) && (k.status === 'active' || k.status === 'open')) { k.status = 'ended'; k.history.unshift({ ts: Date.now(), text: 'Beendet, weil ' + p.name + ' gelöscht wurde' }); } });
    s.auctions.forEach((a) => { if (a.status === 'open' && a.sellerId === id) { a.status = 'cancelled'; a.endedAt = Date.now(); } });
    s.auctions.forEach((a) => { if (a.status === 'open') a.bids = a.bids.filter((b) => b.playerId !== id); });
    s.cars.forEach((c) => { if (c.ownerId === id) c.ownerId = null; });
    C.allLandItems().forEach((l) => { if (l.ownerId === id) l.ownerId = null; });
    p.deleted = true; p.balance = 0;
  });

  C.wealth = (pid) => {
    const p = C.player(pid); if (!p) return { balance: 0, cars: 0, land: 0, total: 0 };
    const cars = C.state.cars.filter((c) => c.ownerId === pid).reduce((sum, c) => sum + (c.price || 0), 0);
    const land = C.allLandItems().filter((l) => l.ownerId === pid).reduce((sum, l) => sum + C.landValue(l), 0);
    return { balance: p.balance, cars, land, total: p.balance + cars + land };
  };

  /* Geld */
  C.transfer = (from, to, amount, note, key) => {
    amount = intAmount(amount);
    if (!from || !to) fail('Bitte Absender und Empfänger wählen.');
    return C.book({ type: 'transfer', key, title: 'Überweisung', note, money: [{ from, to, amount }] });
  };
  /* Geld hinzufügen: normal aus der Reserve der Weltbank. Nur mit mint=true entsteht neues Geld (wird gekennzeichnet). */
  C.deposit = (pid, amount, note, key, mint) => { const a = intAmount(amount); return C.book({ type: mint ? 'mint' : 'bankpay', key, title: mint ? 'Neues Geld (Finanzspritze)' : 'Auszahlung der Weltbank', note, mint: mint ? a : 0, money: [{ from: null, to: pid, amount: a }] }); };
  C.withdraw = (pid, amount, note, key) => C.book({ type: 'withdraw', key, title: 'Geld abgezogen (an Weltbank)', note, money: [{ from: pid, to: null, amount: intAmount(amount) }] });

  /* ---------- Fahrzeuge ---------- */
  C.generateName = () => {
    const N = D.NAMES;
    const existing = new Set(C.state ? C.state.cars.map((c) => c.name) : []);
    const num = () => U.pick([7, 9, 12, 21, 33, 42, 77, 99, 100, 300, 500, 800, 1000, 2000, 3000, 5000, 9000]);
    for (let tries = 0; tries < 40; tries++) {
      const compound = U.pick(N.pre) + U.pick(N.nouns);
      const r = U.randInt(1, 8);
      let name;
      if (r <= 2) name = compound;
      else if (r === 3) name = compound + ' ' + U.pick(N.suffix);
      else if (r === 4) name = 'Der ' + U.pick(N.adj) + ' ' + U.pick(N.single);
      else if (r === 5) name = U.pick(N.single) + ' ' + U.pick(N.roman);
      else if (r === 6) name = U.pick(N.single) + ' ' + U.pick(N.suffix) + ' ' + num();
      else if (r === 7) name = compound + ' ' + U.pick(N.places);
      else name = U.pick(N.pre) + '-' + U.pick(N.single) + ' ' + U.pick(N.suffix);
      if (!existing.has(name)) return name;
    }
    return U.pick(N.single) + ' ' + U.randInt(100, 9999);
  };
  C.generateCode = () => {
    const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    for (;;) {
      let code = 'AV-'; for (let i = 0; i < 4; i++) code += A[Math.floor(U.rand() * A.length)];
      if (!C.state || !C.car(code)) return code;
    }
  };
  C.rollRarity = () => U.weighted(C.state.settings.rarities, (r) => Number(r.prob) || 0).key;
  C.rollPower = (rarityKey, exclude) => {
    const ri = C.rarityIndex(rarityKey);
    exclude = exclude || [];
    let cand = C.state.powers.filter((p) => C.rarityIndex(p.rarity) <= ri && !exclude.includes(p.id));
    if (!cand.length) cand = C.state.powers.filter((p) => !exclude.includes(p.id));
    if (!cand.length) return null;
    return U.weighted(cand, (p) => { const d = ri - C.rarityIndex(p.rarity); return d === 0 ? 4 : d === 1 ? 2 : 1; }).id;
  };
  C.calcStrength = (rarityKey, powerId) => {
    const pw = C.power(powerId); const base = pw ? Number(pw.strength) || 1 : 1;
    return U.clamp(Math.round(base + (C.rarity(rarityKey).bonus || 0) + U.randInt(0, 1)), 1, 10);
  };
  /* Preisfaktor: Geld aller Spieler im Verhältnis zu ihrem Startkapital. Nie unter 1, höchstens 20. */
  C.inflation = () => {
    const ps = C.players();
    const total = ps.reduce((a, p) => a + p.balance, 0);
    const ref = ps.reduce((a, p) => a + (p.startCapital || 0), 0);
    const on = C.state.settings.inflation !== false;
    const factor = on && ref > 0 ? Math.round(U.clamp(total / ref, 1, 20) * 100) / 100 : 1;
    return { total, ref, factor, on };
  };
  C.calcPrice = (rarityKey, strength) => {
    const r = C.rarity(rarityKey);
    const min = Number(r.min) || 0, max = Math.max(min, Number(r.max) || 0);
    const base = U.randInt(min, max) * (0.85 + strength * 0.03) * C.inflation().factor;
    return Math.max(50, Math.round(base / 50) * 50);
  };
  C.rollCar = () => {
    const rarity = C.rollRarity();
    const powerId = C.rollPower(rarity);
    const strength = C.calcStrength(rarity, powerId);
    return { code: C.generateCode(), name: C.generateName(), rarity, powerId, strength, price: C.calcPrice(rarity, strength), condition: 100 };
  };
  C.addCar = (draft, opts) => C.mutate((s) => {
    opts = opts || {};
    const name = String(draft.name || '').trim(); if (!name) fail('Bitte einen Fahrzeugnamen eingeben.');
    let code = draft.code || C.generateCode(); if (C.car(code)) code = C.generateCode();
    const car = {
      id: code, name, photoId: draft.photoId || null, ownerId: null, rarity: draft.rarity, powerId: draft.powerId,
      strength: U.clamp(Math.round(draft.strength || 1), 1, 10), price: intAmount(draft.price, 'Preis', true),
      condition: 100, armor: 0, speed: 0, abilities: [], notes: draft.notes || '', created: Date.now(),
      log: [{ ts: Date.now(), text: 'Fahrzeug registriert' }]
    };
    s.cars.unshift(car);
    if (draft.ownerId) {
      if (opts.buyFromBank && car.price > 0) C.commit({ type: 'bankbuy', key: opts.key, title: 'Kauf von der Bank: ' + car.name, money: [{ from: draft.ownerId, to: null, amount: car.price }], cars: [{ carId: car.id, from: null, to: draft.ownerId }] });
      else C.commit({ type: 'owner', key: opts.key, title: 'Neues Fahrzeug: ' + car.name, cars: [{ carId: car.id, from: null, to: draft.ownerId }] });
    }
    return car;
  });
  C.updateCar = (id, patch) => C.mutate(() => {
    const car = C.car(id); if (!car) fail('Fahrzeug nicht gefunden.');
    if (patch.name != null) { const n = String(patch.name).trim(); if (!n) fail('Bitte einen Fahrzeugnamen eingeben.'); car.name = n; }
    if (patch.rarity != null) car.rarity = patch.rarity;
    if (patch.powerId != null) { if (!C.power(patch.powerId)) fail('Superkraft nicht gefunden.'); car.powerId = patch.powerId; }
    if (patch.strength != null) car.strength = U.clamp(Math.round(Number(patch.strength) || 1), 1, 10);
    if (patch.price != null) car.price = intAmount(patch.price, 'Preis', true);
    if (patch.condition != null) car.condition = U.clamp(Math.round(Number(patch.condition) || 0), 0, 100);
    if (patch.armor != null) car.armor = U.clamp(Math.round(Number(patch.armor) || 0), 0, 20);
    if (patch.speed != null) car.speed = U.clamp(Math.round(Number(patch.speed) || 0), 0, 20);
    if (patch.notes != null) car.notes = String(patch.notes);
    if (patch.photoId !== undefined) car.photoId = patch.photoId;
    car.log.unshift({ ts: Date.now(), text: 'Daten bearbeitet' });
  });
  /* Direkter Besitzerwechsel durch den Spielleiter (ohne Geld) */
  C.setCarOwner = (id, ownerId, key) => C.book({ type: 'owner', key, title: 'Besitzerwechsel', cars: [{ carId: id, from: (C.car(id) || {}).ownerId || null, to: ownerId || null }] });
  /* Alle Fahrzeugwerte einmalig mit einem Faktor multiplizieren (Spielleiter) */
  /* Bestehende Autos auf den aktuellen Faktor bringen. Bereits angewendete Faktoren werden nicht doppelt gerechnet. */
  C.revalueStep = () => Math.round(C.inflation().factor / (C.state.settings.appliedFactor || 1) * 100) / 100;
  C.revalueCars = () => C.mutate((s) => {
    const factor = C.revalueStep(); if (!(factor > 1)) fail('Die Autos sind schon auf dem aktuellen Preisniveau.');
    s.settings.appliedFactor = C.inflation().factor;
    s.cars.forEach((c) => { c.price = Math.max(50, Math.round(c.price * factor / 50) * 50); c.log.unshift({ ts: Date.now(), text: 'Wert angepasst (×' + String(factor).replace('.', ',') + ')' }); });
  });
  C.deleteCar = (id) => C.mutate((s) => {
    if (C.carLock(id)) fail('Das Fahrzeug ist im Laden oder in einer Auktion. Bitte zuerst dort entfernen.');
    s.cars = s.cars.filter((c) => c.id !== id);
    s.dealer.offer = s.dealer.offer.filter((x) => x !== id);
  });
  C.carLock = (carId) => {
    const s = C.state;
    const l = s.products.find((x) => x.kind === 'car' && x.ref.carId === carId && x.active); if (l) return { type: 'listing', id: l.id };
    const a = s.auctions.find((x) => x.carId === carId && x.status === 'open'); if (a) return { type: 'auction', id: a.id };
    return null;
  };

  /* Werkstatt */
  C.damageCar = (id, pct) => C.mutate(() => {
    const car = C.car(id); if (!car) fail('Fahrzeug nicht gefunden.');
    pct = Math.round(Number(pct)); if (!(pct > 0)) fail('Schaden muss größer als 0 sein.');
    const before = car.condition; car.condition = U.clamp(car.condition - pct, 0, 100);
    car.log.unshift({ ts: Date.now(), text: 'Schaden: ' + before + ' % → ' + car.condition + ' %' });
  });
  C.repairCost = (car, pct) => Math.ceil((car.price || 0) * (C.state.settings.repairPct / 100) * pct / 50) * 50;
  C.repairCar = (id, pct, free, key) => C.mutate(() => {
    const car = C.car(id); if (!car) fail('Fahrzeug nicht gefunden.');
    pct = Math.min(Math.round(Number(pct)), 100 - car.condition); if (!(pct > 0)) fail('Das Fahrzeug ist bereits vollständig repariert.');
    const cost = C.repairCost(car, pct);
    if (!free && cost > 0) {
      if (!car.ownerId) fail('Fahrzeug ohne Besitzer: bitte „Kostenlos“ wählen.');
      C.commit({ type: 'workshop', key, title: 'Reparatur ' + car.name + ' (+' + pct + ' %)', money: [{ from: car.ownerId, to: null, amount: cost }], meta: { workshop: { carId: car.id } } });
    }
    const before = car.condition; car.condition += pct;
    car.log.unshift({ ts: Date.now(), text: 'Reparatur: ' + before + ' % → ' + car.condition + ' %' + (free ? ' (kostenlos)' : ' für ' + U.money(cost)) });
  });
  C.upgradeInfo = (car, kind) => {
    const st = C.state.settings;
    const level = kind === 'armor' ? car.armor : kind === 'speed' ? car.speed : kind === 'power' ? car.strength : car.abilities.length;
    const max = kind === 'power' ? 10 : kind === 'ability' ? st.maxLevel.abilities : st.maxLevel[kind];
    const cost = (Number(st.upgradeCost[kind]) || 0) * (kind === 'power' ? Math.max(1, level - 0) : level + 1);
    return { level, max, cost, maxed: level >= max };
  };
  C.UPGRADE_NAMES = { armor: 'Panzerung', speed: 'Geschwindigkeit', power: 'Superkraft verstärken', ability: 'Zusatzfähigkeit freischalten' };
  C.upgradeCar = (id, kind, free, key) => C.mutate(() => {
    const car = C.car(id); if (!car) fail('Fahrzeug nicht gefunden.');
    const info = C.upgradeInfo(car, kind);
    if (info.maxed) fail('Maximale Stufe erreicht.');
    let newAbility = null;
    if (kind === 'ability') {
      newAbility = C.rollPower(car.rarity, [car.powerId].concat(car.abilities));
      if (!newAbility) fail('Keine weitere Superkraft verfügbar.');
    }
    if (!free && info.cost > 0) {
      if (!car.ownerId) fail('Fahrzeug ohne Besitzer: bitte „Kostenlos“ wählen.');
      C.commit({ type: 'workshop', key, title: C.UPGRADE_NAMES[kind] + ': ' + car.name, money: [{ from: car.ownerId, to: null, amount: info.cost }], meta: { workshop: { carId: car.id } } });
    }
    if (kind === 'armor') car.armor++;
    else if (kind === 'speed') car.speed++;
    else if (kind === 'power') car.strength++;
    else car.abilities.push(newAbility);
    car.price += Math.round(info.cost * (C.state.settings.upgradeValuePct / 100) / 50) * 50;
    car.log.unshift({ ts: Date.now(), text: C.UPGRADE_NAMES[kind] + (newAbility ? ': ' + C.power(newAbility).name : ' → Stufe ' + (info.level + 1)) + (free ? ' (kostenlos)' : ' für ' + U.money(info.cost)) });
    return newAbility;
  });
  C.removeAbility = (id, powerId) => C.mutate(() => { const car = C.car(id); car.abilities = car.abilities.filter((a) => a !== powerId); });

  /* ---------- Superkräfte ---------- */
  C.savePower = (pw) => C.mutate((s) => {
    const name = String(pw.name || '').trim(); if (!name) fail('Bitte einen Namen eingeben.');
    const data = { name, icon: (pw.icon || '⭐').trim() || '⭐', desc: String(pw.desc || ''), rules: String(pw.rules || ''), strength: U.clamp(Math.round(Number(pw.strength) || 1), 1, 10), rarity: pw.rarity || 'common' };
    if (pw.id) { const ex = C.power(pw.id); if (!ex) fail('Superkraft nicht gefunden.'); Object.assign(ex, data); return ex; }
    const n = Object.assign({ id: U.uid('pw'), custom: true }, data); s.powers.push(n); return n;
  });
  C.deletePower = (id) => C.mutate((s) => {
    const used = s.cars.filter((c) => c.powerId === id || c.abilities.includes(id) || (c.secret && c.secret.pid === id)).length;
    if (used) fail('Diese Superkraft wird von ' + used + ' Fahrzeug(en) benutzt und kann nicht gelöscht werden.');
    if (s.powers.length <= 1) fail('Mindestens eine Superkraft muss bleiben.');
    s.powers = s.powers.filter((p) => p.id !== id);
  });

  /* ---------- Handel ---------- */
  C.trade = ({ a, b, aCars, bCars, aMoney, bMoney, note, key }) => {
    if (!a || !b) fail('Bitte beide Handelspartner wählen.');
    if (a === b) fail('Ein Spieler kann nicht mit sich selbst handeln.');
    aCars = aCars || []; bCars = bCars || [];
    const am = aMoney ? intAmount(aMoney, 'Geldbetrag', true) : 0, bm = bMoney ? intAmount(bMoney, 'Geldbetrag', true) : 0;
    if (!aCars.length && !bCars.length && !am && !bm) fail('Der Handel ist leer.');
    if (!aCars.length && !bCars.length) fail('Für reine Geldgeschäfte bitte „Überweisen“ verwenden.');
    return C.book({ type: 'trade', key, note, title: 'Handel ' + C.playerName(a) + ' ⇄ ' + C.playerName(b),
      money: [{ from: a, to: b, amount: am }, { from: b, to: a, amount: bm }],
      cars: aCars.map((id) => ({ carId: id, from: a, to: b })).concat(bCars.map((id) => ({ carId: id, from: b, to: a }))) });
  };

  /* Handelsangebot (Online-Spiel): Spieler A schlägt vor, Spieler B muss zustimmen. Gebucht wird erst beim Annehmen. */
  C.offer = (id) => C.state.offers.find((o) => o.id === id);
  C.proposeTrade = ({ a, b, aCars, bCars, aMoney, bMoney, note }) => C.mutate((s) => {
    if (!a || !b) fail('Bitte beide Handelspartner wählen.');
    if (a === b) fail('Ein Spieler kann nicht mit sich selbst handeln.');
    aCars = aCars || []; bCars = bCars || [];
    const am = aMoney ? intAmount(aMoney, 'Geldbetrag', true) : 0, bm = bMoney ? intAmount(bMoney, 'Geldbetrag', true) : 0;
    if (!aCars.length && !bCars.length) fail('Für reine Geldgeschäfte bitte „Überweisen“ verwenden.');
    aCars.forEach((id) => { const c = C.car(id); if (!c || c.ownerId !== a) fail('Ein Auto gehört nicht (mehr) ' + C.playerName(a) + '.'); });
    bCars.forEach((id) => { const c = C.car(id); if (!c || c.ownerId !== b) fail('Ein Auto gehört nicht (mehr) ' + C.playerName(b) + '.'); });
    if (am && C.player(a).balance < am) fail(C.playerName(a) + ' hat nicht genug Guthaben.');
    const o = { id: U.uid('o'), a, b, aCars, bCars, aMoney: am, bMoney: bm, note: note || '', ts: Date.now(), status: 'open' };
    s.offers.unshift(o); if (s.offers.length > 100) s.offers.length = 100;
    return Object.assign({ isOffer: true }, o);
  });
  C.acceptTrade = (id, key) => C.mutate(() => {
    const o = C.offer(id); if (!o || o.status !== 'open') fail('Dieses Angebot ist nicht mehr offen.');
    const tx = C.trade({ a: o.a, b: o.b, aCars: o.aCars, bCars: o.bCars, aMoney: o.aMoney, bMoney: o.bMoney, note: o.note, key: key || 'offer-' + o.id });
    o.status = 'done'; o.txId = tx.id;
    return tx;
  });
  C.declineTrade = (id) => C.mutate(() => { const o = C.offer(id); if (!o || o.status !== 'open') fail('Dieses Angebot ist nicht mehr offen.'); o.status = 'declined'; });

  /* ---------- Auktionen ---------- */
  C.auction = (id) => C.state.auctions.find((a) => a.id === id);
  C.highestBid = (a) => a.bids.reduce((best, b) => (!best || b.amount > best.amount ? b : best), null);
  C.createAuction = (carId, startPrice, minPrice) => C.mutate((s) => {
    const car = C.car(carId); if (!car) fail('Fahrzeug nicht gefunden.');
    if (!car.ownerId) fail('Nur Fahrzeuge mit Besitzer können versteigert werden.');
    if (C.carLock(carId)) fail('Das Fahrzeug wird bereits verkauft oder versteigert.');
    const sp = intAmount(startPrice, 'Startpreis', true);
    const mp = minPrice === '' || minPrice == null ? 0 : intAmount(minPrice, 'Mindestpreis', true);
    const a = { id: U.uid('a'), carId, sellerId: car.ownerId, startPrice: sp, minPrice: mp, bids: [], status: 'open', created: Date.now(), endedAt: null, winnerId: null, finalPrice: null, txId: null };
    s.auctions.unshift(a); return a;
  });
  C.placeBid = (auctionId, playerId, amount) => C.mutate(() => {
    const a = C.auction(auctionId); if (!a || a.status !== 'open') fail('Die Auktion ist nicht mehr offen.');
    const p = C.player(playerId); if (!p || p.deleted) fail('Bitte einen Bieter wählen.');
    if (playerId === a.sellerId) fail('Der Verkäufer darf nicht mitbieten.');
    amount = intAmount(amount, 'Gebot');
    const hi = C.highestBid(a);
    if (hi && amount <= hi.amount) fail('Das Gebot muss höher sein als ' + U.money(hi.amount) + '.');
    if (!hi && amount < a.startPrice) fail('Das Gebot muss mindestens den Startpreis von ' + U.money(a.startPrice) + ' erreichen.');
    if (p.balance < amount) fail(p.name + ' hat nur ' + U.money(p.balance) + ' und kann nicht so viel bieten.');
    a.bids.push({ playerId, amount, ts: Date.now() });
  });
  C.removeLastBid = (auctionId) => C.mutate(() => { const a = C.auction(auctionId); if (a && a.status === 'open') a.bids.pop(); });
  /* Gewinner bestimmen: höchstes Gebot, dessen Bieter noch zahlen kann und das den Mindestpreis erreicht */
  C.auctionOutcome = (a) => {
    const sorted = a.bids.slice().sort((x, y) => y.amount - x.amount);
    const skipped = [];
    for (const b of sorted) {
      const p = C.player(b.playerId);
      if (!p || p.deleted || p.balance < b.amount) { skipped.push(b); continue; }
      if (b.amount < a.minPrice) return { winner: null, reason: 'Mindestpreis von ' + U.money(a.minPrice) + ' nicht erreicht.', skipped };
      return { winner: b, skipped };
    }
    return { winner: null, reason: a.bids.length ? 'Kein Bieter kann sein Gebot bezahlen.' : 'Es gab keine Gebote.', skipped };
  };
  C.endAuction = (auctionId, key) => C.mutate(() => {
    const a = C.auction(auctionId); if (!a || a.status !== 'open') fail('Die Auktion ist nicht mehr offen.');
    const out = C.auctionOutcome(a);
    a.endedAt = Date.now();
    if (!out.winner) { a.status = 'unsold'; a.note = out.reason; return out; }
    const car = C.car(a.carId);
    const tx = C.commit({ type: 'auction', key, title: 'Auktion: ' + car.name, allowLocked: [car.id], meta: { auctionId: a.id },
      money: [{ from: out.winner.playerId, to: a.sellerId, amount: out.winner.amount }], cars: [{ carId: car.id, from: a.sellerId, to: out.winner.playerId }] });
    a.status = 'sold'; a.winnerId = out.winner.playerId; a.finalPrice = out.winner.amount; a.txId = tx.id;
    return out;
  });
  C.cancelAuction = (auctionId) => C.mutate(() => { const a = C.auction(auctionId); if (!a || a.status !== 'open') fail('Die Auktion ist nicht mehr offen.'); a.status = 'cancelled'; a.endedAt = Date.now(); });

  /* ---------- Weltkarte, Inseln, Grundstücke ---------- */
  let mapCache = null;
  C.mapCells = () => {
    const m = C.state.map;
    if (!mapCache || mapCache.src !== m.cells || mapCache.w !== m.w || mapCache.h !== m.h) {
      mapCache = { src: m.cells, w: m.w, h: m.h, cells: G.decode(m.cells, m.w * m.h), lab: null };
    }
    return mapCache.cells;
  };
  C.mapLabels = () => { C.mapCells(); if (!mapCache.lab) mapCache.lab = G.label(mapCache.cells, C.state.map.w, C.state.map.h); return mapCache.lab; };
  C.invalidateMap = () => { mapCache = null; hCache = null; };
  let hCache = null;
  C.mapHeights = () => {
    const m = C.state.map;
    if (!hCache || hCache.src !== m.heights || hCache.n !== m.w * m.h) hCache = { src: m.heights, n: m.w * m.h, hs: G.decode(m.heights, m.w * m.h) };
    return hCache.hs;
  };
  C.hasHeights = () => { const hs = C.mapHeights(); for (let i = 0; i < hs.length; i++) if (hs[i]) return true; return false; };
  C.setHeights = (hs) => C.mutate((s) => { const cells = C.mapCells(); const out = hs.slice(); for (let i = 0; i < out.length; i++) if (!cells[i]) out[i] = 0; s.map.heights = G.encode(out); hCache = null; }, { type: 'map' });

  /* Inseln mit den erkannten Landflächen abgleichen (Namen und Besitzer bleiben erhalten) */
  C.syncIslands = (s) => {
    s = s || C.state; const m = s.map;
    const cells = G.decode(m.cells, m.w * m.h);
    const { labels, comps } = G.label(cells, m.w, m.h);
    const taken = new Map();
    for (const isl of m.islands) {
      const inside = isl.ax >= 0 && isl.ay >= 0 && isl.ax < m.w && isl.ay < m.h;
      const lab = inside ? labels[isl.ay * m.w + isl.ax] : -1;
      if (lab >= 0 && comps[lab].size >= G.MIN_ISLAND && !taken.has(lab)) { taken.set(lab, isl); isl.lost = false; isl.cells = comps[lab].size; }
      else { isl.lost = true; isl.cells = 0; }
    }
    // Verlorene Inseln ohne Besitzer und ohne eigenen Namen still entfernen, sonst behalten
    for (const isl of m.islands.filter((i) => i.lost)) {
      const lab = (isl.ax >= 0 && isl.ay >= 0 && isl.ax < m.w && isl.ay < m.h) ? labels[isl.ay * m.w + isl.ax] : -1;
      if (lab >= 0 && !taken.has(lab) && comps[lab].size >= G.MIN_ISLAND) { taken.set(lab, isl); isl.lost = false; isl.cells = comps[lab].size; }
    }
    m.islands = m.islands.filter((i) => !i.lost || i.ownerId || i.named);
    for (const c of comps) {
      if (c.size < G.MIN_ISLAND || taken.has(c.id)) continue;
      const [ax, ay] = G.innerPoint(labels, m.w, c);
      m.islandSeq = (m.islandSeq || 0) + 1;
      m.islands.push({ id: U.uid('i'), name: 'Insel ' + m.islandSeq, ax, ay, ownerId: null, price: null, named: false, lost: false, cells: c.size });
    }
  };
  C.islandAt = (x, y) => {
    const m = C.state.map; x = Math.floor(x); y = Math.floor(y);
    if (x < 0 || y < 0 || x >= m.w || y >= m.h) return null;
    const { labels } = C.mapLabels(); const lab = labels[y * m.w + x]; if (lab < 0) return null;
    return m.islands.find((i) => !i.lost && labels[i.ay * m.w + i.ax] === lab) || null;
  };
  C.setMapCells = (w, h, cells, shift, heights) => C.mutate((s) => {
    const m = s.map;
    const oldH = m.heights ? G.decode(m.heights, m.w * m.h) : null;
    m.heights = G.encode(heights || G.relayoutHeights(oldH, m.w, m.h, cells, w, h, shift ? shift.dx : 0, shift ? shift.dy : 0)); hCache = null;
    if (shift && (shift.dx || shift.dy)) {
      m.islands.forEach((i) => { i.ax += shift.dx; i.ay += shift.dy; });
      m.plots.forEach((p) => { p.pts = p.pts.map(([x, y]) => [x + shift.dx, y + shift.dy]); syncBox(p); });
      m.markers.forEach((k) => { k.x += shift.dx; k.y += shift.dy; });
      m.lines.forEach((l) => { l.pts = l.pts.map(([x, y]) => [x + shift.dx, y + shift.dy]); });
    }
    m.w = w; m.h = h; m.cells = G.encode(cells);
    C.invalidateMap();
    C.syncIslands(s);
  }, { type: 'map' });
  C.replaceMap = (w, h, cells, heights) => C.mutate((s) => {
    s.map = Object.assign(C.emptyMap(), { w, h, cells: G.encode(cells), heights: heights ? G.encode(G.relayoutHeights(heights, w, h, cells, w, h, 0, 0)) : '' }); hCache = null;
    C.invalidateMap(); C.syncIslands(s);
  }, { type: 'map' });

  C.landItem = (kind, id) => (kind === 'island' ? C.state.map.islands : C.state.map.plots).find((x) => x.id === id);
  C.allLandItems = () => C.state.map.islands.concat(C.state.map.plots);
  C.landSize = (item) => (item.w != null ? (item.pts ? Math.max(1, Math.round(AV.Geo.area(item.pts))) : item.w * item.h) : item.cells || 0);
  C.landArea = (item) => (item.w != null && item.pts ? AV.Geo.area(item.pts) : C.landSize(item));
  /* Fläche als Text, optional mit echtem Maßstab (Einstellungen: 1 Feld = x cm) */
  C.areaText = (item) => {
    const a = C.landArea(item), cm = Number(C.state.settings.cellCm) || 0;
    let t = (Math.round(a * 10) / 10).toLocaleString('de-DE') + ' Felder';
    if (cm > 0) { const cm2 = a * cm * cm; t += ' · ≈ ' + (cm2 >= 10000 ? (Math.round(cm2 / 100) / 100).toLocaleString('de-DE') + ' m²' : Math.round(cm2).toLocaleString('de-DE') + ' cm²'); }
    return t;
  };
  C.landCenter = (item) => (item.w != null ? (item.pts ? AV.Geo.centroid(item.pts) : [item.x + item.w / 2, item.y + item.h / 2]) : [item.ax + 0.5, item.ay + 0.5]);
  C.landValue = (item) => (item.price != null && item.price !== '' ? Number(item.price) : C.landSize(item) * (C.state.settings.landPricePerCell || 0));
  C.landKind = (item) => (item.w != null ? 'plot' : 'island');
  C.updateLand = (kind, id, patch) => C.mutate(() => {
    const it = C.landItem(kind, id); if (!it) fail('Gebiet nicht gefunden.');
    if (patch.name != null) { const n = String(patch.name).trim(); if (!n) fail('Bitte einen Namen eingeben.'); it.name = n; it.named = true; }
    if (patch.price !== undefined) it.price = patch.price === '' || patch.price == null ? null : intAmount(patch.price, 'Preis', true);
    if (patch.color !== undefined) it.color = patch.color;
  }, { type: 'map' });
  C.buyLand = (kind, id, buyerId, key) => C.mutate(() => {
    const it = C.landItem(kind, id); if (!it) fail('Gebiet nicht gefunden.');
    if (!buyerId) fail('Bitte einen Käufer wählen.');
    if (it.ownerId === buyerId) fail('Das Gebiet gehört bereits diesem Spieler.');
    if (it.ownerId) fail('Dieses Gebiet gehört ' + C.playerName(it.ownerId) + '. Kaufen geht nur über dessen Shop.');
    const price = C.landValue(it);
    return C.commit({ type: 'land', key, title: (kind === 'island' ? 'Inselkauf: ' : 'Grundstückskauf: ') + it.name,
      money: [{ from: buyerId, to: it.ownerId || null, amount: price }], lands: [{ kind, id, from: it.ownerId || null, to: buyerId }] });
  }, { type: 'map' });
  C.setLandOwner = (kind, id, ownerId, key) => C.mutate(() => {
    const it = C.landItem(kind, id); if (!it) fail('Gebiet nicht gefunden.');
    if ((it.ownerId || null) === (ownerId || null)) fail('Keine Änderung.');
    return C.commit({ type: 'owner', key, title: 'Besitzerwechsel: ' + it.name, lands: [{ kind, id, from: it.ownerId || null, to: ownerId || null }] });
  }, { type: 'map' });
  C.addPlot = (x, y, w, h) => {
    const m = C.state.map;
    const x0 = U.clamp(Math.floor(Math.min(x, x + w)), 0, m.w), y0 = U.clamp(Math.floor(Math.min(y, y + h)), 0, m.h);
    const x1 = U.clamp(Math.ceil(Math.max(x, x + w)), 0, m.w), y1 = U.clamp(Math.ceil(Math.max(y, y + h)), 0, m.h);
    if (x1 - x0 < 1 || y1 - y0 < 1) fail('Das Grundstück ist zu klein.');
    return C.addPlotShape(AV.Geo.rect(x0, y0, x1 - x0, y1 - y0));
  };
  function syncBox(p) { const b = AV.Geo.bbox(p.pts); p.x = b.x; p.y = b.y; p.w = b.w; p.h = b.h; }
  const cleanShape = (pts, m) => {
    const Geo = AV.Geo;
    let p = Geo.dedupe(pts.map(([x, y]) => [Number(x), Number(y)]).filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y)), 0.05);
    if (p.length < 3) fail('Das Grundstück braucht mindestens 3 Eckpunkte.');
    p = Geo.clean(p);
    p = Geo.round(Geo.clampTo(p, m.w, m.h));
    if (p.length < 3 || Geo.area(p) < 1) fail('Das Grundstück ist zu klein (mindestens 1 Feld) oder liegt außerhalb der Karte.');
    return p;
  };
  C.addPlotShape = (pts) => C.mutate((s) => {
    const m = s.map;
    const shape = cleanShape(pts, m);
    m.plotSeq = (m.plotSeq || 0) + 1;
    const p = { id: U.uid('g'), name: 'Grundstück ' + m.plotSeq, pts: shape, ownerId: null, price: null };
    syncBox(p); m.plots.push(p); return p;
  }, { type: 'map' });
  C.setPlotShape = (id, pts) => C.mutate((s) => {
    const p = s.map.plots.find((x) => x.id === id); if (!p) fail('Grundstück nicht gefunden.');
    p.pts = cleanShape(pts, s.map); syncBox(p); return p;
  }, { type: 'map' });
  /* Überschneidungen mit anderen Grundstücken (nur Warnung, kein Verbot) */
  C.plotOverlaps = (pts, exceptIds) => C.state.map.plots.filter((p) => !(exceptIds || []).includes(p.id)).map((p) => ({ plot: p, area: AV.Geo.overlap(pts, p.pts) })).filter((o) => o.area >= 0.5);
  const dropLandProducts = (s, id) => { s.products = s.products.filter((x) => !(x.kind === 'land' && x.ref && x.ref.kind === 'plot' && x.ref.id === id)); };
  C.splitPlot = (id, a, b) => C.mutate((s) => {
    const m = s.map, p = m.plots.find((x) => x.id === id); if (!p) fail('Grundstück nicht gefunden.');
    const parts = AV.Geo.split(p.pts, a, b).filter((q) => q.length >= 3 && AV.Geo.area(q) >= 1);
    if (parts.length < 2) fail('Die Linie muss ganz durch das Grundstück gehen (beide Teile mindestens 1 Feld).');
    parts.sort((x, y) => AV.Geo.area(y) - AV.Geo.area(x));
    const total = parts.reduce((acc, q) => acc + AV.Geo.area(q), 0), price = p.price;
    dropLandProducts(s, id);
    const made = [];
    parts.forEach((q, i) => {
      const share = price != null ? Math.round(price * AV.Geo.area(q) / total) : null;
      if (i === 0) { p.pts = AV.Geo.round(q); p.price = share; syncBox(p); made.push(p); return; }
      const n = { id: U.uid('g'), name: p.name + ' (Teil ' + (i + 1) + ')', pts: AV.Geo.round(q), ownerId: p.ownerId, price: share, named: p.named };
      syncBox(n); m.plots.push(n); made.push(n);
    });
    return made;
  }, { type: 'map' });
  C.mergePlots = (idA, idB) => C.mutate((s) => {
    const m = s.map, a = m.plots.find((x) => x.id === idA), b = m.plots.find((x) => x.id === idB);
    if (!a || !b || a === b) fail('Bitte zwei verschiedene Grundstücke wählen.');
    if ((a.ownerId || null) !== (b.ownerId || null)) fail('Zusammenführen geht nur bei Grundstücken mit demselben Besitzer.');
    const u = AV.Geo.union(a.pts, b.pts);
    if (!u) fail('Die Grundstücke berühren sich nicht.');
    a.pts = cleanShape(u, m); syncBox(a);
    a.price = a.price != null && b.price != null ? a.price + b.price : null;
    dropLandProducts(s, idA); dropLandProducts(s, idB);
    m.plots = m.plots.filter((x) => x.id !== idB);
    return a;
  }, { type: 'map' });
  C.deleteLand = (kind, id) => C.mutate((s) => {
    if (kind === 'plot') { s.map.plots = s.map.plots.filter((p) => p.id !== id); dropLandProducts(s, id); }
    else {
      const isl = C.landItem('island', id); if (!isl) return;
      if (!isl.lost) fail('Die Insel ist noch auf der Karte. Entferne zuerst das Land im Editor.');
      s.map.islands = s.map.islands.filter((p) => p.id !== id);
    }
  }, { type: 'map' });
  C.addMarker = (mk) => C.mutate((s) => { const k = Object.assign({ id: U.uid('k') }, mk); s.map.markers.push(k); return k; }, { type: 'map' });
  C.updateMarker = (id, patch) => C.mutate((s) => { const k = s.map.markers.find((x) => x.id === id); if (k) Object.assign(k, patch); }, { type: 'map' });
  C.deleteMarker = (id) => C.mutate((s) => { s.map.markers = s.map.markers.filter((x) => x.id !== id); }, { type: 'map' });
  C.addLine = (type, pts) => C.mutate((s) => { if (pts.length < 2) fail('Linie zu kurz.'); const l = { id: U.uid('ln'), type, pts }; s.map.lines.push(l); return l; }, { type: 'map' });
  C.deleteLine = (id) => C.mutate((s) => { s.map.lines = s.map.lines.filter((x) => x.id !== id); }, { type: 'map' });
  C.renameMapObject = () => {};

  /* ---------- Ereignisse ---------- */
  C.rollEvent = (key) => {
    const s = C.state, st = s.settings;
    const pool = D.EVENTS.filter((e) => st.eventToggles[e.key] !== false);
    const ev = key ? D.EVENTS.find((e) => e.key === key) : (pool.length ? U.pick(pool) : null);
    if (!ev) fail('Alle Ereignisse sind in den Einstellungen deaktiviert.');
    const k = (st.eventScale || 100) / 100;
    const scale = (v) => Math.max(50, Math.round(v * k / 50) * 50);
    const players = C.players(), cars = s.cars.filter((c) => c.ownerId), islands = s.map.islands.filter((i) => !i.lost);
    const effects = [];
    const add = (e) => effects.push(Object.assign({ id: U.uid('e'), selected: true }, e));
    const someCars = (n, min, max) => U.shuffle(cars).slice(0, n).forEach((c) => add({ kind: 'carDamage', carId: c.id, pct: U.randInt(min, max) }));
    const someIsland = () => (islands.length ? U.pick(islands) : null);
    const isl = someIsland();
    switch (ev.key) {
      case 'quake': someCars(U.randInt(2, 3), 10, 25); if (isl) add({ kind: 'landValue', islandId: isl.id, pct: -10 }); break;
      case 'flood': if (isl) { add({ kind: 'landValue', islandId: isl.id, pct: -10 }); if (isl.ownerId) add({ kind: 'money', playerId: isl.ownerId, amount: -scale(U.randInt(1000, 4000)) }); } someCars(2, 5, 15); break;
      case 'tsunami': if (isl) { add({ kind: 'landValue', islandId: isl.id, pct: -20 }); if (isl.ownerId) add({ kind: 'money', playerId: isl.ownerId, amount: -scale(U.randInt(2000, 6000)) }); } someCars(3, 15, 30); break;
      case 'volcano': if (isl) add({ kind: 'landValue', islandId: isl.id, pct: -15 }); someCars(U.randInt(1, 2), 20, 40); break;
      case 'tornado': someCars(3, 10, 20); break;
      case 'storm': someCars(U.randInt(1, 3), 5, 15); players.forEach((p) => add({ kind: 'money', playerId: p.id, amount: -scale(500), selected: false })); break;
      case 'meteor': if (players.length) add({ kind: 'money', playerId: U.pick(players).id, amount: scale(U.randInt(5000, 20000)) }); if (isl) add({ kind: 'landValue', islandId: isl.id, pct: 15 }); break;
      case 'snow': cars.forEach((c) => add({ kind: 'carDamage', carId: c.id, pct: 5 })); break;
      case 'sand': someCars(2, 5, 15); break;
      case 'drought': players.forEach((p) => add({ kind: 'money', playerId: p.id, amount: -scale(U.randInt(1000, 3000)) })); break;
      case 'rock': if (isl) { add({ kind: 'landValue', islandId: isl.id, pct: 20 }); if (isl.ownerId) add({ kind: 'money', playerId: isl.ownerId, amount: scale(U.randInt(3000, 8000)) }); } break;
      case 'treasure': if (players.length) add({ kind: 'money', playerId: U.pick(players).id, amount: scale(U.randInt(2000, 15000)) }); break;
    }
    add({ kind: 'real', text: ev.real });
    return { id: U.uid('ev'), key: ev.key, ts: Date.now(), islandId: isl ? isl.id : null, effects };
  };
  C.describeEffect = (e) => {
    if (e.kind === 'carDamage') { const c = C.car(e.carId); return (c ? c.name : 'Fahrzeug') + ' verliert ' + e.pct + ' % Zustand'; }
    if (e.kind === 'money') return C.playerName(e.playerId) + (e.amount >= 0 ? ' erhält ' + U.money(e.amount) : ' verliert ' + U.money(-e.amount));
    if (e.kind === 'landValue') { const i = C.landItem('island', e.islandId); return (i ? i.name : 'Insel') + ': Wert ' + (e.pct >= 0 ? '+' : '') + e.pct + ' %'; }
    return e.text;
  };
  C.applyEvent = (proposal, key) => C.mutate((s) => {
    if (key && s.usedKeys.includes(key)) fail('Dieses Ereignis wurde bereits übernommen.');
    const ev = D.EVENTS.find((e) => e.key === proposal.key);
    const applied = [];
    const money = [];
    for (const e of proposal.effects.filter((x) => x.selected)) {
      if (e.kind === 'carDamage') {
        const c = C.car(e.carId); if (!c) continue;
        const before = c.condition; c.condition = U.clamp(c.condition - e.pct, 0, 100);
        c.log.unshift({ ts: Date.now(), text: ev.name + ': ' + before + ' % → ' + c.condition + ' %' });
        applied.push(C.describeEffect(e));
      } else if (e.kind === 'money') {
        const p = C.player(e.playerId); if (!p || p.deleted) continue;
        if (e.amount >= 0) {
          // Auszahlungen kommen aus der Weltbank, höchstens so viel, wie sie hat
          const avail = s.bank.balance + money.reduce((a, m) => a + (m.to == null ? m.amount : 0) - (m.from == null ? m.amount : 0), 0);
          const amt = Math.max(0, Math.min(e.amount, avail));
          if (amt > 0) money.push({ from: null, to: p.id, amount: amt });
          applied.push(p.name + ' erhält ' + U.money(amt) + (amt < e.amount ? ' (Weltbank hatte nicht mehr)' : ''));
          continue;
        } else {
          const amt = Math.min(-e.amount, Math.max(0, p.balance + money.filter((m) => m.to === p.id).reduce((a, m) => a + m.amount, 0) - money.filter((m) => m.from === p.id).reduce((a, m) => a + m.amount, 0)));
          if (amt > 0) money.push({ from: p.id, to: null, amount: amt });
          applied.push(p.name + ' verliert ' + U.money(amt) + (amt < -e.amount ? ' (mehr Guthaben war nicht da)' : ''));
          continue;
        }
        applied.push(C.describeEffect(e));
      } else if (e.kind === 'landValue') {
        const i = C.landItem('island', e.islandId); if (!i) continue;
        const v = C.landValue(i); i.price = Math.max(0, Math.round(v * (1 + e.pct / 100) / 50) * 50);
        applied.push(C.describeEffect(e) + ' (neu ' + U.money(i.price) + ')');
      } else applied.push(e.text);
    }
    if (money.length) C.commit({ type: 'event', title: 'Ereignis: ' + ev.name, money });
    s.events.unshift({ id: proposal.id, key: ev.key, ts: Date.now(), applied, islandId: proposal.islandId });
    if (s.events.length > 200) s.events.length = 200;
    if (key) s.usedKeys.push(key);
  });

  /* ---------- Regeln ---------- */
  C.saveRule = (r) => C.mutate((s) => {
    const title = String(r.title || '').trim(); if (!title) fail('Bitte einen Titel eingeben.');
    if (r.id) { const ex = s.rules.find((x) => x.id === r.id); if (!ex) fail('Regel nicht gefunden.'); Object.assign(ex, { title, text: String(r.text || ''), cat: r.cat }); return ex; }
    const n = { id: U.uid('r'), cat: r.cat || 'custom', title, text: String(r.text || '') }; s.rules.push(n); return n;
  });
  C.deleteRule = (id) => C.mutate((s) => { s.rules = s.rules.filter((r) => r.id !== id); });

  /* ---------- Einstellungen ---------- */
  C.updateSettings = (fn) => C.mutate((s) => { fn(s.settings); });

  C.stats = () => {
    const s = C.state, ps = C.players();
    return {
      players: ps.length, cars: s.cars.length, money: ps.reduce((a, p) => a + p.balance, 0), bank: s.bank.balance,
      islands: s.map.islands.filter((i) => !i.lost).length, plots: s.map.plots.length,
      auctions: s.auctions.filter((a) => a.status === 'open').length
    };
  };

  AV.C = C;
})(window.AV);
