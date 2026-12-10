/* AutoVerse V3 Phase 2 – Fahrzeugentwicklung: Level, Erfahrungspunkte, mehrere und geheime Superkräfte.
   Nur vorbereitete Listen und Zufallsgeneratoren, keine KI. Bestehende Werte (Hauptkraft, Stärke, Preis) bleiben unverändert. */
(function (AV) {
  'use strict';
  const U = AV.U, C = AV.C;
  const fail = (m) => { throw new C.GameError(m); };
  C.roundHooks = C.roundHooks || [];

  C.REWARD_KINDS = { power: '⚡ Neue Superkraft', upgrade: '🔧 Fahrzeugverbesserung', boost: '💪 Superkraft verstärken', secret: '🔒 Geheime Superkraft' };
  C.defaultEvo = () => ({ xpOn: true, xpPerLevel: 100, maxCarLevel: 20, levelRewards: [{ level: 5, kind: 'upgrade' }, { level: 10, kind: 'power' }, { level: 15, kind: 'boost' }, { level: 20, kind: 'secret' }],
    secretChanceRound: 2, secretValuePct: 25, xpPresets: [10, 25, 50, 100] });
  /* Vorbereitete geheime Superkräfte (sehr selten, stärker als normale) */
  C.SECRET_POWERS = [
    ['Zeitsprung', '⏳', 'Das Auto springt in der Zeit zurück.', 'Einmal pro Spiel: Den letzten Zug eines Mitspielers rückgängig machen.'],
    ['Phantommodus', '👻', 'Das Auto wird unsichtbar und fährt durch Hindernisse.', 'S Runden lang darf das Auto durch Kapla-Gebäude fahren.'],
    ['Erdkern-Antrieb', '🌋', 'Energie aus dem Inneren der Erde.', 'Einmal pro Runde S Felder extra fahren.'],
    ['Sternenschild', '🌟', 'Ein Schild aus Sternenstaub.', 'Der nächste Schaden wird komplett abgewehrt.'],
    ['Magnetsturm', '🧲', 'Zieht alle Metallteile in der Nähe an.', 'Alle Autos im Umkreis von S Handbreit werden 1 Handbreit herangezogen.'],
    ['Drachenherz', '🐉', 'Ein uraltes Drachenherz schlägt im Motor.', 'Feuer-Angriffe dieses Autos zählen doppelt.'],
    ['Wurmloch', '🌀', 'Öffnet ein Tor zu einem anderen Ort.', 'Einmal pro Spiel auf eine beliebige Insel teleportieren.'],
    ['Titanpanzer', '🛡️', 'Unzerstörbarer Panzer aus Titan.', 'Schaden an diesem Auto wird halbiert (abrunden).'],
    ['Goldene Hand', '🪙', 'Alles, was das Auto berührt, wird wertvoller.', 'Beim Verkauf eines Gegenstands bekommt der Besitzer S × 100 € mehr (vom Käufer).'],
    ['Wetterkontrolle', '🌦️', 'Das Auto bestimmt das Wetter.', 'Einmal pro Spiel das Wetter der nächsten Runde wählen.']
  ];
  const evo = () => Object.assign(C.defaultEvo(), C.state.settings.evo || {});
  C.evo = evo;

  C.carLevel = (car) => { const e = evo(); return Math.min(e.maxCarLevel, 1 + Math.floor((car.xp || 0) / Math.max(1, e.xpPerLevel))); };
  C.levelInfo = (car) => {
    const e = evo(), lv = C.carLevel(car), per = Math.max(1, e.xpPerLevel), xp = car.xp || 0, max = lv >= e.maxCarLevel;
    const into = max ? per : xp - (lv - 1) * per;
    return { level: lv, xp, into, need: per, pct: max ? 100 : Math.round(into / per * 100), max, next: e.levelRewards.filter((r) => r.level > lv).sort((a, b) => a.level - b.level)[0] || null };
  };
  /* Alle Superkräfte eines Autos: Hauptkraft, Zusatzkräfte, geheime */
  C.carPowers = (car) => {
    const meta = car.pmeta || {};
    const list = [{ pid: car.powerId, main: true, strength: car.strength, cooldown: (meta[car.powerId] || {}).cooldown || 0, active: (meta[car.powerId] || {}).active !== false }];
    (car.abilities || []).forEach((pid) => { const m = meta[pid] || {}; list.push({ pid, main: false, strength: m.strength || car.strength, cooldown: m.cooldown || 0, active: m.active !== false }); });
    if (car.secret) { const m = meta[car.secret.pid] || {}; list.push({ pid: car.secret.pid, secret: true, strength: m.strength || Math.min(10, car.strength + 2), cooldown: m.cooldown || 0, active: m.active !== false }); }
    return list;
  };
  const log = (car, text) => car.log.unshift({ ts: Date.now(), text });
  const carOrFail = (id) => { const c = C.car(id); if (!c) fail('Fahrzeug nicht gefunden.'); return c; };
  const ensure = (car) => { car.xp = car.xp || 0; car.xpLog = car.xpLog || []; car.rewards = car.rewards || []; car.pmeta = car.pmeta || {}; car.abilities = car.abilities || []; return car; };

  /* Erfahrungspunkte vergeben (nur Spielleiter). Neue Level legen Belohnungen bereit. Negative Werte korrigieren Fehler. */
  C.giveXp = (id, amount, reason) => C.mutate((s) => {
    const e = evo(); if (!e.xpOn) fail('Das Erfahrungssystem ist in den Einstellungen ausgeschaltet.');
    const car = ensure(carOrFail(id));
    const n = Math.round(Number(amount)); if (!Number.isFinite(n) || n === 0 || Math.abs(n) > 100000) fail('Bitte eine Zahl für die Erfahrungspunkte eingeben.');
    const before = C.carLevel(car);
    car.xp = Math.max(0, car.xp + n);
    const after = C.carLevel(car);
    car.xpLog.unshift({ ts: Date.now(), round: s.round, xp: n, reason: String(reason || '').trim().slice(0, 80), level: after });
    if (car.xpLog.length > 200) car.xpLog.length = 200;
    const got = [];
    for (let lv = before + 1; lv <= after; lv++) {
      log(car, '⭐ Level ' + lv + ' erreicht');
      e.levelRewards.filter((r) => r.level === lv).forEach((r) => { if (!car.rewards.some((x) => x.level === lv && x.kind === r.kind)) { const rw = { id: U.uid('rw'), level: lv, kind: r.kind, done: false }; car.rewards.push(rw); got.push(rw); } });
    }
    return { before, after, rewards: got };
  });
  C.openRewards = (car) => (car.rewards || []).filter((r) => !r.done);

  const addExtra = (car, pid, strength) => {
    if (pid === car.powerId || car.abilities.includes(pid) || (car.secret && car.secret.pid === pid)) fail('Das Auto hat diese Superkraft schon.');
    if (!C.power(pid)) fail('Superkraft nicht gefunden.');
    car.abilities.push(pid); car.pmeta[pid] = Object.assign({ strength: U.clamp(Math.round(strength || car.strength), 1, 10), cooldown: 0, active: true }, car.pmeta[pid] || {});
  };
  const randomPid = (car) => C.rollPower(car.rarity, [car.powerId].concat(car.abilities, car.secret ? [car.secret.pid] : [], C.state.powers.filter((p) => p.secret).map((p) => p.id)));

  /* Belohnung einlösen. choice: power -> Kraft-ID oder 'random'; upgrade -> 'armor'|'speed'; boost -> Kraft-ID */
  C.claimReward = (id, rid, choice) => C.mutate(() => {
    const car = ensure(carOrFail(id)), rw = car.rewards.find((r) => r.id === rid && !r.done); if (!rw) fail('Diese Belohnung gibt es nicht mehr.');
    let text = '', secret = null;
    if (rw.kind === 'power') { const pid = !choice || choice === 'random' ? randomPid(car) : choice; if (!pid) fail('Keine weitere Superkraft verfügbar.'); addExtra(car, pid); text = 'Neue Superkraft: ' + C.power(pid).name; }
    else if (rw.kind === 'upgrade') { const k = choice === 'speed' ? 'speed' : 'armor'; car[k] = Math.min(20, (car[k] || 0) + 1); text = (k === 'speed' ? 'Tempo' : 'Panzerung') + ' +1'; }
    else if (rw.kind === 'boost') { const pid = choice || car.powerId; boost(car, pid); text = C.power(pid).name + ' verstärkt'; }
    else if (rw.kind === 'secret') { secret = unlock(car, 'Level ' + rw.level); text = 'Geheime Superkraft entdeckt: ' + C.power(secret).name; }
    rw.done = true; rw.ts = Date.now(); rw.text = text;
    log(car, '🎁 Belohnung Level ' + rw.level + ': ' + text);
    return { text, secret };
  });
  const boost = (car, pid) => {
    if (pid === car.powerId) { if (car.strength >= 10) fail('Die Hauptkraft hat schon Stärke 10.'); car.strength++; return; }
    const m = car.pmeta[pid]; if (!m) fail('Das Auto hat diese Superkraft nicht.');
    if ((m.strength || car.strength) >= 10) fail('Diese Superkraft hat schon Stärke 10.');
    m.strength = (m.strength || car.strength) + 1;
  };

  /* ---------- Superkräfte verwalten (Spielleiter) ---------- */
  C.addCarPower = (id, pid) => C.mutate(() => { const car = ensure(carOrFail(id)); const p = pid === 'random' ? randomPid(car) : pid; if (!p) fail('Keine weitere Superkraft verfügbar.'); addExtra(car, p); log(car, '⚡ Superkraft hinzugefügt: ' + C.power(p).name); return p; });
  C.improvePower = (id, pid) => C.mutate(() => { const car = ensure(carOrFail(id)); boost(car, pid); log(car, '💪 ' + C.power(pid).name + ' verbessert'); });
  C.setPowerMeta = (id, pid, patch) => C.mutate(() => {
    const car = ensure(carOrFail(id));
    if (pid === car.powerId) { if (patch.strength != null) car.strength = U.clamp(Math.round(Number(patch.strength) || 1), 1, 10); }
    else if (!car.abilities.includes(pid) && !(car.secret && car.secret.pid === pid)) fail('Das Auto hat diese Superkraft nicht.');
    const m = car.pmeta[pid] = car.pmeta[pid] || {};
    if (patch.strength != null && pid !== car.powerId) m.strength = U.clamp(Math.round(Number(patch.strength) || 1), 1, 10);
    if (patch.cooldown != null) m.cooldown = U.clamp(Math.round(Number(patch.cooldown) || 0), 0, 99);
    if (patch.active != null) m.active = !!patch.active;
  });
  /* Austauschen: alte Kraft (Haupt- oder Zusatzkraft) durch eine andere ersetzen */
  C.swapPower = (id, oldPid, newPid) => C.mutate(() => {
    const car = ensure(carOrFail(id)); if (!C.power(newPid)) fail('Superkraft nicht gefunden.');
    if (newPid === oldPid) fail('Das ist dieselbe Superkraft.');
    if (newPid === car.powerId || car.abilities.includes(newPid)) fail('Das Auto hat diese Superkraft schon.');
    if (oldPid === car.powerId) car.powerId = newPid;
    else { const i = car.abilities.indexOf(oldPid); if (i < 0) fail('Das Auto hat diese Superkraft nicht.'); car.abilities[i] = newPid; car.pmeta[newPid] = car.pmeta[oldPid] || {}; delete car.pmeta[oldPid]; }
    log(car, '🔁 ' + C.power(oldPid).name + ' → ' + C.power(newPid).name);
  });
  /* Kombinieren: zwei Kräfte verschmelzen zu einer neuen, eigenen Kraft (Stärke = höhere + 1) */
  C.combinePowers = (id, a, b) => C.mutate((s) => {
    const car = ensure(carOrFail(id)); if (a === b) fail('Bitte zwei verschiedene Superkräfte wählen.');
    const list = C.carPowers(car).filter((x) => !x.secret), A = list.find((x) => x.pid === a), B = list.find((x) => x.pid === b);
    if (!A || !B) fail('Das Auto hat diese Superkräfte nicht (geheime Kräfte lassen sich nicht kombinieren).');
    const pa = C.power(a), pb = C.power(b), ri = Math.max(C.rarityIndex(pa.rarity), C.rarityIndex(pb.rarity));
    const np = { id: U.uid('pw'), name: (pa.name + ' + ' + pb.name).slice(0, 40), icon: pa.icon || pb.icon, strength: Math.min(10, Math.max(A.strength, B.strength) + 1),
      rarity: C.state.settings.rarities[ri].key, desc: 'Kombination aus ' + pa.name + ' und ' + pb.name + '.', rules: (pa.rules || '') + ' UND ' + (pb.rules || ''), custom: true, combo: [a, b] };
    s.powers.push(np);
    const st = Math.min(10, Math.max(A.strength, B.strength) + 1);
    const main = A.main || B.main;
    car.abilities = car.abilities.filter((x) => x !== a && x !== b); delete car.pmeta[a]; delete car.pmeta[b];
    if (main) { car.powerId = np.id; car.strength = st; } else { car.abilities.push(np.id); car.pmeta[np.id] = { strength: st, cooldown: 0, active: true }; }
    log(car, '🔀 Kombiniert: ' + np.name);
    return np;
  });

  /* ---------- Geheime Superkräfte ---------- */
  const secretPower = (s) => {
    const used = new Set(s.cars.filter((c) => c.secret).map((c) => c.secret.pid));
    const defs = C.SECRET_POWERS.map(([name, icon, desc, rules]) => {
      let p = s.powers.find((x) => x.secret && x.name === name);
      return p || { id: null, name, icon, desc, rules, secret: true };
    });
    const free = defs.filter((d) => !d.id || !used.has(d.id));
    const pick = U.pick(free.length ? free : defs);
    if (!pick.id) { pick.id = U.uid('pw'); Object.assign(pick, { strength: 8, rarity: s.settings.rarities[s.settings.rarities.length - 1].key, custom: false }); s.powers.push(pick); }
    return pick.id;
  };
  const unlock = (car, how) => {
    if (car.secret) fail('Die geheime Superkraft ist schon entdeckt.');
    const s = C.state, pid = secretPower(s), e = evo();
    car.secret = { pid, ts: Date.now(), round: s.round, how };
    car.pmeta[pid] = { strength: Math.min(10, car.strength + 2), cooldown: 0, active: true };
    const add = Math.round(car.price * (Number(e.secretValuePct) || 0) / 100 / 50) * 50;
    if (add > 0) car.price += add;
    log(car, '✨ Geheime Superkraft entdeckt (' + how + '): ' + C.power(pid).name + (add > 0 ? ' · Wert +' + U.money(add) : ''));
    return pid;
  };
  C.unlockSecret = (id, how) => C.mutate(() => unlock(ensure(carOrFail(id)), how || 'Spielleiter'));
  /* Zufällige Entdeckung beim Rundenwechsel (Wahrscheinlichkeit pro Auto mit Besitzer, 0 = aus) */
  C.roundHooks.push((s, round, out) => {
    const e = evo(), pct = Number(e.secretChanceRound) || 0; out.secrets = [];
    if (pct <= 0) return;
    s.cars.filter((c) => c.ownerId && !c.secret).forEach((c) => { if (U.rand() * 100 < pct) { ensure(c); const pid = unlock(c, 'Zufällige Entdeckung in Runde ' + round); out.secrets.push({ carId: c.id, pid }); } });
  });

  C.updateEvo = (fn) => C.updateSettings((st) => { st.evo = Object.assign(C.defaultEvo(), st.evo || {}); fn(st.evo); });
})(window.AV);
