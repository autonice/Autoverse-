/* AutoVerse V2 – Wirtschaft: Universal Shop, neutraler Autohändler, faire Startverteilung, Arbeit */
(function (AV) {
  'use strict';
  const U = AV.U, C = AV.C, DB = AV.DB;
  const fail = (m) => { throw new C.GameError(m); };
  const int = C.intAmount;

  /* =================== Universal Shop =================== */
  C.CATEGORIES = ['Autos', 'Kapla-Steine', 'Baumaterial', 'Gebäude', 'Brücken', 'Grundstücke', 'Inseln', 'Gegenstände', 'Dienstleistungen', 'Sonstiges'];
  C.product = (id) => C.state.products.find((p) => p.id === id);
  C.categories = () => Array.from(new Set(C.CATEGORIES.concat(C.state.products.map((p) => p.category).filter(Boolean))));
  C.basePrice = (p) => {
    if (p.kind === 'land' && p.autoPrice) { const it = C.landItem(p.ref.kind, p.ref.id); return it ? C.landValue(it) : 0; }
    return p.price || 0;
  };
  C.unitPrice = (p) => Math.round(C.basePrice(p) * (100 - (p.discount || 0)) / 100);
  C.inStock = (p) => (p.qty == null ? Infinity : p.qty);
  C.landOnSale = (kind, id) => C.state.products.find((p) => p.active && p.kind === 'land' && p.ref.kind === kind && p.ref.id === id) || null;

  C.saveProduct = (d) => C.mutate((s) => {
    const name = String(d.name || '').trim(); if (!name) fail('Bitte einen Produktnamen eingeben.');
    const seller = C.acct(d.sellerId); if (!seller || seller.deleted || seller.closed) fail('Bitte den Verkäufer wählen.');
    const kind = d.kind || 'item';
    if (kind !== 'item' && C.isCompany(d.sellerId)) fail('Unternehmen verkaufen in dieser Version nur Waren und Dienstleistungen, keine Autos oder Gebiete.');
    const price = d.autoPrice ? 0 : int(d.price === '' || d.price == null ? 0 : d.price, 'Preis', true);
    let qty = d.qty === '' || d.qty == null ? null : int(d.qty, 'Menge', true);
    const discount = U.clamp(Math.round(Number(d.discount) || 0), 0, 100);
    if (kind === 'car') {
      const car = C.car(d.ref.carId); if (!car) fail('Fahrzeug nicht gefunden.');
      if (car.ownerId !== d.sellerId) fail(car.name + ' gehört nicht ' + seller.name + '.');
      const lock = C.carLock(car.id); if (lock && lock.id !== d.id) fail('Das Fahrzeug wird bereits verkauft oder versteigert.');
      qty = 1;
    }
    if (kind === 'land') {
      const it = C.landItem(d.ref.kind, d.ref.id); if (!it) fail('Gebiet nicht gefunden.');
      if (it.ownerId !== d.sellerId) fail(it.name + ' gehört nicht ' + seller.name + '.');
      const other = C.landOnSale(d.ref.kind, d.ref.id); if (other && other.id !== d.id) fail('Dieses Gebiet wird bereits angeboten.');
      qty = 1;
    }
    const data = { sellerId: d.sellerId, kind, ref: d.ref || null, name, price, qty, desc: String(d.desc || '').trim(), category: String(d.category || '').trim() || 'Sonstiges', discount, autoPrice: !!d.autoPrice, active: d.active !== false };
    if (d.photoId !== undefined) data.photoId = d.photoId;
    if (d.id) { const p = C.product(d.id); if (!p) fail('Angebot nicht gefunden.'); Object.assign(p, data); return p; }
    const p = Object.assign({ id: U.uid('pr'), created: Date.now(), photoId: null }, data);
    s.products.unshift(p); return p;
  });
  C.deleteProduct = (id) => C.mutate((s) => { s.products = s.products.filter((p) => p.id !== id); });

  /* Warenkorb kaufen: alles oder nichts. items = [{productId, qty}] */
  C.checkout = (buyerId, items, key) => C.mutate((s) => {
    const buyer = C.acct(buyerId); if (!buyer || buyer.deleted || buyer.closed) fail('Bitte den Käufer wählen.');
    if (!items.length) fail('Der Warenkorb ist leer.');
    const money = [], cars = [], lands = [], lines = [];
    for (const it of items) {
      const p = C.product(it.productId); if (!p || !p.active) fail('Ein Angebot gibt es nicht mehr.');
      if (p.sellerId === buyerId) fail('Man kann nicht im eigenen Shop einkaufen (' + p.name + ').');
      if (p.kind !== 'item' && C.isCompany(buyerId)) fail('Unternehmen können in dieser Version keine Autos oder Gebiete besitzen (' + p.name + ').');
      const q = int(it.qty, 'Menge'); if (q > C.inStock(p)) fail('Von „' + p.name + '“ sind nur ' + C.inStock(p) + ' Stück verfügbar.');
      const unit = C.unitPrice(p), total = unit * q;
      if (total > 0) money.push({ from: buyerId, to: p.sellerId, amount: total });
      if (p.kind === 'car') cars.push({ carId: p.ref.carId, from: p.sellerId, to: buyerId });
      if (p.kind === 'land') { const l = C.landItem(p.ref.kind, p.ref.id); lands.push({ kind: p.ref.kind, id: p.ref.id, from: l ? l.ownerId : p.sellerId, to: buyerId }); }
      lines.push({ p, q, unit, total });
    }
    let tx = null;
    if (money.length || cars.length || lands.length) {
      tx = C.commit({ type: 'purchase', key, title: lines.length === 1 ? 'Shop: ' + lines[0].q + '× ' + lines[0].p.name : 'Shop-Einkauf (' + lines.length + ' Artikel)',
        money, cars, lands, allowLocked: cars.map((c) => c.carId), meta: { shop: true } });
    } else if (key) { if (s.usedKeys.includes(key)) fail('Dieser Einkauf wurde bereits ausgeführt.'); s.usedKeys.push(key); }
    for (const l of lines) {
      if (l.p.qty != null) l.p.qty -= l.q;
      s.sales.unshift({ id: U.uid('sa'), ts: Date.now(), productId: l.p.id, name: l.p.name, sellerId: l.p.sellerId, buyerId, qty: l.q, unit: l.unit, total: l.total, txId: tx ? tx.id : null });
    }
    // Verkaufte Autos/Gebiete verschwinden automatisch (commit), leere Lagerbestände bleiben als "ausverkauft" stehen
    if (s.sales.length > 1000) s.sales.length = 1000;
    return { tx, total: lines.reduce((a, l) => a + l.total, 0) };
  });

  /* =================== Neutraler Autohändler =================== */
  C.dealerStock = () => C.state.cars.filter((c) => !c.ownerId && !C.carLock(c.id));
  C.dealerOffer = () => {
    const s = C.state;
    s.dealer.offer = s.dealer.offer.filter((id) => { const c = C.car(id); return c && !c.ownerId; });
    return s.dealer.offer.map(C.car);
  };
  /* Freie Plätze mit zufälligen Autos aus dem Bestand füllen – seltene Autos erscheinen seltener */
  const fill = (s, keep) => {
    const slots = Math.max(0, Math.round(s.settings.dealerSlots || 0));
    s.dealer.offer = (keep ? s.dealer.offer : []).filter((id) => { const c = C.car(id); return c && !c.ownerId; }).slice(0, slots);
    let pool = C.dealerStock().filter((c) => !s.dealer.offer.includes(c.id));
    while (s.dealer.offer.length < slots && pool.length) {
      const pick = U.weighted(pool, (c) => Number(C.rarity(c.rarity).prob) || 1);
      s.dealer.offer.push(pick.id); pool = pool.filter((c) => c !== pick);
    }
  };
  C.dealerFill = () => C.mutate((s) => fill(s, true), { type: 'dealer' });
  C.dealerRefresh = () => C.mutate((s) => fill(s, false), { type: 'dealer' });
  C.dealerBuy = (carId, buyerId, key) => C.mutate((s) => {
    if (!s.dealer.offer.includes(carId)) fail('Dieses Auto bietet der Händler gerade nicht an.');
    const car = C.car(carId); if (!car || car.ownerId) fail('Das Auto ist nicht mehr beim Händler.');
    if (!buyerId) fail('Bitte den Käufer wählen.');
    const tx = C.commit({ type: 'dealer', key, title: 'Autohändler: ' + car.name, money: [{ from: buyerId, to: null, amount: car.price }], cars: [{ carId, from: null, to: buyerId }] });
    fill(s, true);
    return tx;
  });
  /* Ein Auto an den Händler verkaufen (Spieler bekommt den Wert; Einstellung für Ankaufspreis) */
  C.TX_TYPES.dealer = 'Autohändler';
  C.TX_TYPES.salary = 'Lohn';

  /* =================== Faire Startverteilung =================== */
  /* Wählt aus dem Pool n*k Autos und verteilt sie so, dass die Gesamtwerte möglichst gleich sind. */
  C.planDistribution = (playerIds, k, pool) => {
    const n = playerIds.length, need = n * k;
    if (!n || !k) return { groups: playerIds.map(() => []), spread: 0 };
    const cars = pool.slice();
    const take = Math.min(need, cars.length);
    const balance = (sel) => {
      const groups = playerIds.map(() => []), sums = playerIds.map(() => 0);
      sel.slice().sort((a, b) => b.price - a.price).forEach((c) => {
        let best = -1;
        for (let i = 0; i < n; i++) if (groups[i].length < Math.ceil(sel.length / n) && (best < 0 || sums[i] < sums[best])) best = i;
        groups[best].push(c); sums[best] += c.price;
      });
      // Tauschen, solange es den Abstand verkleinert
      for (let iter = 0; iter < 60; iter++) {
        let hi = 0, lo = 0; for (let i = 0; i < n; i++) { if (sums[i] > sums[hi]) hi = i; if (sums[i] < sums[lo]) lo = i; }
        const gap = sums[hi] - sums[lo]; let bestSwap = null, bestGap = gap;
        for (const a of groups[hi]) for (const b of groups[lo]) { const d = a.price - b.price; const g = Math.abs((sums[hi] - d) - (sums[lo] + d)); if (d > 0 && g < bestGap) { bestGap = g; bestSwap = [a, b, d]; } }
        if (!bestSwap) break;
        const [a, b, d] = bestSwap;
        groups[hi][groups[hi].indexOf(a)] = b; groups[lo][groups[lo].indexOf(b)] = a; sums[hi] -= d; sums[lo] += d;
      }
      return { groups, sums, spread: Math.max(...sums) - Math.min(...sums) };
    };
    let best = null;
    for (let t = 0; t < 250; t++) {
      const sel = U.shuffle(cars).slice(0, take);
      const r = balance(sel);
      const avg = r.sums.reduce((a, b) => a + b, 0) / n || 1;
      const score = r.spread / avg;
      if (!best || score < best.score) best = Object.assign(r, { score });
    }
    return best;
  };
  /* Neuer Spielstand: Spieler anlegen, Autos fair verteilen, Rest zum Händler */
  C.runSetup = ({ players, startCapital, startCars, dealerSlots, plan, bankStart }) => C.mutate((s) => {
    if (C.players().length) fail('Dieser Spielstand hat schon Spieler. Der Assistent ist nur für neue Spielstände.');
    const names = players.map((n) => String(n || '').trim());
    if (names.length < 1) fail('Mindestens ein Spieler.');
    if (names.some((n) => !n)) fail('Bitte allen Spielern einen Namen geben.');
    if (new Set(names.map((n) => n.toLowerCase())).size !== names.length) fail('Zwei Spieler haben denselben Namen.');
    const cap = int(startCapital, 'Startkapital', true);
    s.settings.startCapital = cap;
    s.settings.startCars = Math.max(0, Math.round(Number(startCars) || 0));
    s.settings.dealerSlots = Math.max(0, Math.round(Number(dealerSlots) || 0));
    const D = AV.D; const created = [];
    names.forEach((name, i) => {
      const p = { id: U.uid('p'), name, avatar: D.AVATARS[i % D.AVATARS.length], color: D.PLAYER_COLORS[i % D.PLAYER_COLORS.length], photoId: null, balance: 0, startCapital: cap, created: Date.now(), deleted: false };
      s.players.push(p); created.push(p);
      if (cap > 0) C.commit({ type: 'start', title: 'Startkapital', mint: cap, money: [{ from: null, to: p.id, amount: cap }] });
    });
    const bs = int(bankStart || 0, 'Startgeld der Weltbank', true);
    if (bs > 0) C.commit({ type: 'mint', title: 'Startreserve der Weltbank', mint: bs });
    if (plan) plan.groups.forEach((g, i) => g.forEach((c) => {
      if (!C.car(c.id) || C.car(c.id).ownerId) return;
      C.commit({ type: 'owner', title: 'Startfahrzeug: ' + c.name, cars: [{ carId: c.id, from: null, to: created[i].id }] });
    }));
    s.setupDone = true;
    s.activePlayerId = created[0].id;
    fill(s, false);
    return created;
  });
  /* Autos aus einem anderen Spielstand übernehmen (gleiche Spielzeugautos, neue Besitzverhältnisse) */
  C.copyCarsFrom = async (saveId) => {
    const r = await DB.get('saves', saveId); if (!r) fail('Spielstand nicht gefunden.');
    const src = r.data.cars || [];
    const srcPowers = r.data.powers || [];
    return C.mutate((s) => {
      let n = 0;
      src.forEach((c) => {
        if (s.cars.some((x) => x.id === c.id)) return;
        if (!C.power(c.powerId)) { const pw = srcPowers.find((p) => p.id === c.powerId); if (pw) s.powers.push(U.clone(pw)); }
        (c.abilities || []).forEach((a) => { if (!C.power(a)) { const pw = srcPowers.find((p) => p.id === a); if (pw) s.powers.push(U.clone(pw)); } });
        const car = U.clone(c); car.ownerId = null; car.log = [{ ts: Date.now(), text: 'Aus Spielstand „' + r.name + '“ übernommen' }];
        s.cars.push(car); n++;
      });
      return n;
    });
  };

  /* =================== Arbeit & Mitarbeiter =================== */
  C.PAY_TYPES = { once: 'Einmalige Bezahlung', task: 'Bezahlung nach erledigter Aufgabe', round: 'Gehalt pro Spielrunde', manual: 'Manuelle Auszahlung' };
  C.JOB_EXAMPLES = ['Gebäude bauen', 'Straße bauen', 'Brücke bauen', 'Gegenstände transportieren', 'Grundstück bewachen', 'Shop betreuen', 'Landschaft gestalten'];
  C.contract = (id) => C.state.contracts.find((k) => k.id === id);
  const hist = (k, text) => k.history.unshift({ ts: Date.now(), text });

  C.saveContract = (d) => C.mutate((s) => {
    const title = String(d.title || '').trim(); if (!title) fail('Bitte die Tätigkeit eingeben.');
    const emp = C.acct(d.employerId); if (!emp || emp.deleted || emp.closed) fail('Bitte den Arbeitgeber wählen.');
    if (d.employeeId && C.company(d.employerId) && C.company(d.employerId).ownerId === d.employeeId) fail('Der Inhaber kann nicht sein eigener Mitarbeiter sein.');
    if (d.employeeId && d.employeeId === d.employerId) fail('Arbeitgeber und Mitarbeiter müssen verschiedene Spieler sein.');
    if (d.employeeId && (!C.player(d.employeeId) || C.player(d.employeeId).deleted)) fail('Mitarbeiter nicht gefunden.');
    const salary = int(d.salary, 'Gehalt', true);
    if (!C.PAY_TYPES[d.payType]) fail('Bitte die Zahlungsart wählen.');
    const rounds = d.rounds === '' || d.rounds == null ? null : Math.max(1, Math.round(Number(d.rounds) || 1));
    if (d.id) {
      const k = C.contract(d.id); if (!k) fail('Vertrag nicht gefunden.');
      if (k.status === 'done' || k.status === 'ended') fail('Beendete Verträge können nicht mehr geändert werden.');
      const ch = [];
      if (k.title !== title) ch.push('Tätigkeit „' + title + '“');
      if (k.salary !== salary) ch.push('Gehalt ' + U.money(k.salary) + ' → ' + U.money(salary));
      if (k.payType !== d.payType) ch.push('Zahlungsart: ' + C.PAY_TYPES[d.payType]);
      if (k.rounds !== rounds) ch.push('Dauer: ' + (rounds ? rounds + ' Runden' : 'unbegrenzt'));
      if ((k.desc || '') !== String(d.desc || '').trim()) ch.push('Beschreibung geändert');
      Object.assign(k, { title, desc: String(d.desc || '').trim(), salary, payType: d.payType, rounds });
      if (ch.length) hist(k, 'Vertragsänderung: ' + ch.join(', '));
      return k;
    }
    const k = { id: U.uid('ct'), employerId: d.employerId, employeeId: d.employeeId || null, title, desc: String(d.desc || '').trim(), salary, payType: d.payType, rounds,
      roundsPaid: 0, startRound: s.round, status: d.employeeId ? 'active' : 'open', created: Date.now(), history: [], pending: [], payments: [], paidOnce: false };
    hist(k, d.employeeId ? 'Vertrag geschlossen mit ' + C.playerName(d.employeeId) : 'Auftrag veröffentlicht');
    s.contracts.unshift(k); return k;
  });
  C.acceptJob = (id, employeeId) => C.mutate(() => {
    const k = C.contract(id); if (!k || k.status !== 'open') fail('Dieser Auftrag ist nicht mehr offen.');
    if (!employeeId) fail('Bitte wählen, wer den Auftrag annimmt.');
    if (employeeId === k.employerId || (C.company(k.employerId) && C.company(k.employerId).ownerId === employeeId)) fail('Man kann seinen eigenen Auftrag nicht annehmen.');
    k.employeeId = employeeId; k.status = 'active'; k.startRound = C.state.round;
    hist(k, 'Angenommen von ' + C.playerName(employeeId));
  });
  /* Eine Zahlung ausführen oder – bei zu wenig Guthaben – als offen speichern. key verhindert Doppelzahlungen. */
  const pay = (s, k, amount, reason, key) => {
    if (s.usedKeys.includes(key) || k.payments.some((p) => p.key === key) || k.pending.some((p) => p.key === key)) return { dup: true };
    if (amount <= 0) { k.payments.unshift({ ts: Date.now(), amount: 0, reason, key, txId: null }); s.usedKeys.push(key); return { paid: true }; }
    const emp = C.acct(k.employerId);
    if (!emp || emp.deleted || emp.closed || emp.balance < amount) { k.pending.push({ id: U.uid('op'), amount, reason, key, created: Date.now() }); hist(k, 'Offene Zahlung: ' + reason + ' (' + U.money(amount) + ')'); return { pending: true }; }
    const tx = C.commit({ type: 'salary', key, title: 'Lohn: ' + k.title, note: reason, money: [{ from: k.employerId, to: k.employeeId, amount }], meta: { contractId: k.id } });
    k.payments.unshift({ ts: Date.now(), amount, reason, key, txId: tx.id });
    return { paid: true, tx };
  };
  C.payContract = (id, kind, amount, key) => C.mutate((s) => {
    const k = C.contract(id); if (!k) fail('Vertrag nicht gefunden.');
    if (k.status !== 'active') fail('Der Vertrag ist nicht aktiv.');
    let r;
    if (kind === 'bonus') { const a = int(amount, 'Bonus'); r = pay(s, k, a, 'Bonus', key || 'bonus-' + U.uid('')); }
    else if (kind === 'manual') { r = pay(s, k, k.salary, 'Gehalt (manuell)', key || 'man-' + U.uid('')); }
    else if (kind === 'once') { if (k.paidOnce) fail('Wurde bereits bezahlt.'); r = pay(s, k, k.salary, 'Einmalige Bezahlung', k.id + '-once'); k.paidOnce = true; k.status = 'done'; hist(k, 'Abgeschlossen'); }
    else if (kind === 'task') { r = pay(s, k, k.salary, 'Aufgabe erledigt', k.id + '-task'); k.status = 'done'; hist(k, 'Als erledigt markiert'); }
    else fail('Unbekannte Zahlung.');
    if (r.dup) fail('Diese Zahlung wurde bereits ausgeführt.');
    return r;
  });
  C.payPending = (contractId, pendingId) => C.mutate((s) => {
    const k = C.contract(contractId); if (!k) fail('Vertrag nicht gefunden.');
    const op = k.pending.find((p) => p.id === pendingId); if (!op) fail('Diese Zahlung ist nicht mehr offen.');
    const emp = C.acct(k.employerId);
    if (!emp || emp.balance < op.amount) fail(C.playerName(k.employerId) + ' hat noch nicht genug Guthaben (' + U.money(emp ? emp.balance : 0) + ' von ' + U.money(op.amount) + ').');
    const tx = C.commit({ type: 'salary', key: op.key, title: 'Lohn: ' + k.title, note: op.reason + ' (nachgezahlt)', money: [{ from: k.employerId, to: k.employeeId, amount: op.amount }], meta: { contractId: k.id } });
    k.pending = k.pending.filter((p) => p !== op);
    k.payments.unshift({ ts: Date.now(), amount: op.amount, reason: op.reason + ' (nachgezahlt)', key: op.key, txId: tx.id });
    hist(k, 'Offene Zahlung beglichen: ' + U.money(op.amount));
  });
  C.endContract = (id) => C.mutate(() => {
    const k = C.contract(id); if (!k) fail('Vertrag nicht gefunden.');
    if (k.status === 'ended' || k.status === 'done') fail('Bereits beendet.');
    k.status = k.status === 'open' ? 'cancelled' : 'ended'; hist(k, k.status === 'cancelled' ? 'Auftrag zurückgezogen' : 'Vertrag beendet');
  });
  C.pendingTotal = (pid) => C.state.contracts.filter((k) => k.employerId === pid).reduce((a, k) => a + k.pending.reduce((b, p) => b + p.amount, 0), 0);

  /* Nächste Spielrunde: Rundengehälter werden fällig. Jede Runde kann pro Vertrag nur einmal zahlen. */
  C.nextRound = () => C.mutate((s) => {
    const round = s.round;
    const out = { round, paid: 0, paidSum: 0, pending: 0, pendingSum: 0, ended: 0 };
    s.contracts.filter((k) => k.status === 'active' && k.payType === 'round').forEach((k) => {
      const r = pay(s, k, k.salary, 'Gehalt Runde ' + round, k.id + '-r' + round);
      if (r.paid) { out.paid++; out.paidSum += k.salary; }
      if (r.pending) { out.pending++; out.pendingSum += k.salary; }
      if (!r.dup) k.roundsPaid++;
      if (k.rounds && k.roundsPaid >= k.rounds) { k.status = 'ended'; hist(k, 'Vertragsdauer abgelaufen (' + k.rounds + ' Runden)'); out.ended++; }
    });
    (C.roundHooks || []).forEach((h) => h(s, round, out));
    s.round = round + 1;
    out.base = payBaseSalary(s);
    return out;
  });

  /* =================== Weltbank =================== */
  C.TX_TYPES.basesalary = 'Grundgehalt';
  C.salaryOf = (p) => (p.baseSalary != null ? p.baseSalary : C.state.settings.baseSalary) || 0;
  /* Grundgehalt für die gerade begonnene Runde. Pro Runde höchstens einmal (Schlüssel + salaryRound).
     Reicht die Reserve nicht, wird das Vorhandene gleichmäßig verteilt (gleicher Anteil für alle, höchstens ihr Gehalt). */
  const payBaseSalary = (s) => {
    const out = { paid: 0, sum: 0, short: false, off: false };
    if (!s.settings.baseSalaryOn) { out.off = true; return out; }
    if (s.bank.salaryRound >= s.round) return out;
    const key = 'base-r' + s.round + '-' + s.id;
    if (s.usedKeys.includes(key)) return out;
    const ps = C.players().map((p) => ({ p, want: Math.max(0, Math.round(C.salaryOf(p))) })).filter((x) => x.want > 0);
    const need = ps.reduce((a, x) => a + x.want, 0);
    let pay = ps.map((x) => x.want);
    if (need > s.bank.balance) {
      // Gleichmäßig verteilen: alle bekommen denselben Betrag (gedeckelt auf ihr Gehalt), Rest bleibt in der Bank
      out.short = true; let left = s.bank.balance; pay = ps.map(() => 0);
      const order = ps.map((_, i) => i).sort((x, y) => ps[x].want - ps[y].want);
      order.forEach((i, n) => { const give = Math.min(ps[i].want, Math.floor(left / (order.length - n))); pay[i] = give; left -= give; });
    }
    const money = ps.map((x, i) => ({ from: null, to: x.p.id, amount: pay[i] })).filter((m) => m.amount > 0);
    s.bank.salaryRound = s.round;
    if (!money.length) { s.usedKeys.push(key); return out; }
    C.commit({ type: 'basesalary', key, title: 'Grundgehalt Runde ' + s.round + (out.short ? ' (gekürzt, Weltbank knapp)' : ''), money });
    out.paid = money.length; out.sum = money.reduce((a, m) => a + m.amount, 0);
    return out;
  };

  /* Prüfung des Geldkreislaufs: Spieler + Weltbank muss genau der erzeugten Geldmenge entsprechen */
  C.moneyCheck = () => {
    const s = C.state, players = C.players().reduce((a, p) => a + p.balance, 0), companies = C.companies().reduce((a, c) => a + c.balance, 0);
    const total = players + companies + s.bank.balance;
    return { players, companies, bank: s.bank.balance, total, supply: s.bank.supply, ok: total === s.bank.supply };
  };
  /* Einnahmen und Ausgaben der Weltbank in einer Runde */
  C.bankRound = (round) => {
    const r = round == null ? C.state.round : round, out = { in: 0, out: 0, mint: 0, byType: {} };
    for (const t of C.state.tx) {
      if (t.round !== r) continue;
      for (const m of t.money) {
        if (m.to == null && m.from) { out.in += m.amount; out.byType[t.type] = (out.byType[t.type] || 0) + m.amount; }
        if (m.from == null && m.to) { out.out += m.amount; out.byType[t.type] = (out.byType[t.type] || 0) - m.amount; }
      }
      out.mint += (t.mint || 0) - (t.burn || 0);
    }
    return out;
  };
  /* Auszahlung aus der Reserve an alle Spieler zu gleichen Teilen (Rest bleibt in der Bank) */
  C.bankPayAll = (total, note, key) => C.mutate((s) => {
    const ps = C.players(); if (!ps.length) fail('Keine Spieler.');
    const t = int(total, 'Betrag');
    const each = Math.floor(t / ps.length); if (each < 1) fail('Betrag zu klein für ' + ps.length + ' Spieler.');
    return C.commit({ type: 'bankpay', key, title: 'Weltbank verteilt an alle (je ' + U.money(each) + ')', note, money: ps.map((p) => ({ from: null, to: p.id, amount: each })) });
  });
  /* Finanzspritze: neues Geld in die Reserve der Weltbank (muss in der Oberfläche bestätigt werden) */
  C.bankMint = (amount, note, key) => C.book({ type: 'mint', key, title: 'Neues Geld für die Weltbank (Finanzspritze)', note, mint: int(amount, 'Betrag') });
  C.setPlayerSalary = (pid, v) => C.mutate(() => { const p = C.player(pid); if (!p) fail('Spieler nicht gefunden.'); p.baseSalary = v === '' || v == null ? null : int(v, 'Grundgehalt', true); });

  /* Gebrauchtwagen-Ankauf: Wert (enthält Seltenheit, Superkraft und Verbesserungen) × Zustand × Ankaufsfaktor */
  C.TX_TYPES.buyback = 'Ankauf Händler';
  C.buybackPrice = (car) => {
    const pct = U.clamp(Number(C.state.settings.buybackPct) || 0, 0, 100);
    const v = (car.price || 0) * (car.condition == null ? 100 : car.condition) / 100 * pct / 100;
    return Math.max(0, Math.floor(v / 50) * 50);
  };
  C.sellToDealer = (carId, key) => C.mutate((s) => {
    const car = C.car(carId); if (!car) fail('Fahrzeug nicht gefunden.');
    if (!car.ownerId) fail('Das Auto gehört schon dem Händler.');
    const price = C.buybackPrice(car);
    if (price <= 0) fail('Der Händler bietet für dieses Auto nichts (Ankaufspreis 0 €).');
    if (s.bank.balance < price) fail('Die Weltbank hat nicht genug Geld für den Ankauf (' + U.money(s.bank.balance) + ' vorhanden, ' + U.money(price) + ' nötig).');
    const seller = car.ownerId;
    const tx = C.commit({ type: 'buyback', key, title: 'Händler kauft ' + car.name, money: [{ from: null, to: seller, amount: price }], cars: [{ carId, from: seller, to: null }] });
    fill(s, true);
    return tx;
  });
})(window.AV);
