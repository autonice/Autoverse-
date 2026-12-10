/* AutoVerse V3 Phase 1 – Business & Banking: Unternehmen, Grundstücksmiete, Kredite der Weltbank.
   Alles Geld fließt über C.commit (kein neues Geld). Unternehmen sind Konten wie Spieler (C.acct). */
(function (AV) {
  'use strict';
  const U = AV.U, C = AV.C;
  const fail = (m) => { throw new C.GameError(m); };
  const int = C.intAmount;
  const hist = (x, text) => x.history.unshift({ ts: Date.now(), round: C.state.round, text });
  C.roundHooks = C.roundHooks || [];
  Object.assign(C.TX_TYPES, { company: 'Unternehmen', rent: 'Miete', loan: 'Kredit', loanpay: 'Kreditrate' });

  /* =================== Unternehmen =================== */
  C.COMPANY_TYPES = [
    { key: 'build', logo: '🏗️', name: 'Bauunternehmen' }, { key: 'garage', logo: '🔧', name: 'Autowerkstatt' },
    { key: 'transport', logo: '🚚', name: 'Transportunternehmen' }, { key: 'estate', logo: '🏘️', name: 'Immobilienunternehmen' },
    { key: 'research', logo: '🔬', name: 'Forschungszentrum' }, { key: 'cars', logo: '🚗', name: 'Autohandel' },
    { key: 'security', logo: '🛡️', name: 'Sicherheitsunternehmen' }, { key: 'custom', logo: '🏢', name: 'Eigenes Unternehmen' }
  ];
  C.companyType = (k) => C.COMPANY_TYPES.find((t) => t.key === k) || C.COMPANY_TYPES[C.COMPANY_TYPES.length - 1];
  C.companiesOf = (pid) => C.companies().filter((c) => c.ownerId === pid);
  /* Gehört das Konto (Spieler oder Firma) dem Spieler P? */
  C.controls = (P, id) => !!id && (id === P || (C.company(id) && C.company(id).ownerId === P));

  const cleanName = (name, id) => {
    name = String(name || '').trim(); if (!name) fail('Bitte einen Namen für das Unternehmen eingeben.');
    if (name.length > 40) fail('Der Name ist zu lang (höchstens 40 Zeichen).');
    if (C.companies().some((c) => c.id !== id && c.name.toLowerCase() === name.toLowerCase())) fail('Es gibt schon ein Unternehmen mit diesem Namen.');
    return name;
  };
  C.createCompany = (d, key) => C.mutate((s) => {
    const owner = C.player(d.ownerId); if (!owner || owner.deleted) fail('Bitte den Inhaber wählen.');
    const t = C.companyType(d.type);
    const co = { id: U.uid('co'), name: cleanName(d.name), type: t.key, logo: String(d.logo || t.logo).slice(0, 4), desc: String(d.desc || '').trim().slice(0, 300),
      ownerId: owner.id, color: owner.color, avatar: String(d.logo || t.logo).slice(0, 4), balance: 0, photoId: d.photoId || null, created: Date.now(), round: s.round, closed: false, history: [] };
    s.companies.push(co);
    hist(co, 'Gegründet von ' + owner.name);
    const cap = d.capital === '' || d.capital == null ? 0 : int(d.capital, 'Startkapital', true);
    if (cap > 0) C.commit({ type: 'company', key, title: 'Startkapital für ' + co.name, money: [{ from: owner.id, to: co.id, amount: cap }], meta: { companyId: co.id } });
    return co;
  });
  C.updateCompany = (id, patch) => C.mutate(() => {
    const co = C.company(id); if (!co || co.closed) fail('Unternehmen nicht gefunden.');
    if (patch.name != null) co.name = cleanName(patch.name, id);
    if (patch.type != null) co.type = C.companyType(patch.type).key;
    if (patch.logo != null) co.logo = co.avatar = String(patch.logo || C.companyType(co.type).logo).slice(0, 4);
    if (patch.desc != null) co.desc = String(patch.desc).trim().slice(0, 300);
    if (patch.photoId !== undefined) co.photoId = patch.photoId;
  });
  /* Geld zwischen Inhaber und Geschäftskonto verschieben: dir 'in' = einzahlen, 'out' = entnehmen */
  C.companyMove = (id, dir, amount, key) => C.mutate(() => {
    const co = C.company(id); if (!co || co.closed) fail('Unternehmen nicht gefunden.');
    const a = int(amount);
    const money = dir === 'out' ? [{ from: co.id, to: co.ownerId, amount: a }] : [{ from: co.ownerId, to: co.id, amount: a }];
    return C.commit({ type: 'company', key, title: dir === 'out' ? 'Entnahme aus ' + co.name : 'Einlage in ' + co.name, money, meta: { companyId: co.id } });
  });
  const closeCo = (s, co, why) => {
    if (co.balance > 0) C.commit({ type: 'company', title: 'Auflösung ' + co.name + ': Restgeld an ' + (why ? 'die Weltbank' : C.playerName(co.ownerId)), money: [{ from: co.id, to: why ? null : co.ownerId, amount: co.balance }], meta: { companyId: co.id } });
    s.products = s.products.filter((p) => p.sellerId !== co.id);
    s.contracts.forEach((k) => { if (k.employerId === co.id && (k.status === 'active' || k.status === 'open')) { k.status = k.status === 'open' ? 'cancelled' : 'ended'; k.history.unshift({ ts: Date.now(), text: 'Beendet, weil ' + co.name + ' aufgelöst wurde' }); } });
    s.rents.forEach((r) => { if (r.tenantId === co.id && (r.status === 'active' || r.status === 'open')) { r.status = 'ended'; hist(r, 'Beendet, weil ' + co.name + ' aufgelöst wurde'); } });
    co.closed = true; co.closedAt = Date.now(); hist(co, why || 'Aufgelöst');
  };
  C.closeCompany = (id) => C.mutate((s) => {
    const co = C.company(id); if (!co || co.closed) fail('Unternehmen nicht gefunden.');
    const open = s.loans.filter((l) => l.borrowerId === id && (l.status === 'active' || l.status === 'requested'));
    if (open.length) fail('Das Unternehmen hat noch einen offenen Kredit. Erst zurückzahlen oder den Antrag zurückziehen.');
    closeCo(s, co, null);
  });
  C.beforePlayerDelete = (s, pid) => {
    C.companiesOf(pid).forEach((co) => {
      s.loans.forEach((l) => { if (l.borrowerId === co.id && l.status === 'requested') { l.status = 'declined'; hist(l, 'Antrag verfallen'); } });
      closeCo(s, co, 'Aufgelöst, weil der Inhaber gelöscht wurde');
    });
    s.rents.forEach((r) => { if ((r.tenantId === pid || r.landlordId === pid) && (r.status === 'active' || r.status === 'open')) { r.status = 'ended'; hist(r, 'Beendet, weil ' + C.playerName(pid) + ' gelöscht wurde'); } });
    s.loans.forEach((l) => { if (l.borrowerId === pid && l.status === 'requested') { l.status = 'declined'; hist(l, 'Antrag verfallen'); } });
  };
  /* Einnahmen/Ausgaben und Mitarbeiter eines Unternehmens (aus echten Buchungen) */
  C.companyStats = (id) => {
    const co = C.company(id), out = { income: 0, expense: 0, owner: 0, employees: [] };
    for (const t of C.state.tx) {
      if (t.reversedBy || t.type === 'reversal') continue;
      for (const m of t.money) {
        const own = co && (m.from === co.ownerId || m.to === co.ownerId);
        if (m.to === id) { if (own) out.owner += m.amount; else out.income += m.amount; }
        if (m.from === id) { if (own) out.owner -= m.amount; else out.expense += m.amount; }
      }
    }
    out.employees = C.state.contracts.filter((k) => k.employerId === id && k.status === 'active');
    return out;
  };

  /* =================== Grundstücke vermieten =================== */
  C.RENT_TYPES = { round: 'Miete pro Spielrunde', once: 'Einmalige Miete' };
  C.rent = (id) => C.state.rents.find((r) => r.id === id);
  C.rentOf = (plotId) => C.state.rents.find((r) => r.plotId === plotId && r.status === 'active') || null;
  C.rentOffers = (plotId) => C.state.rents.filter((r) => r.status === 'open' && (!plotId || r.plotId === plotId));
  C.rentPendingSum = (r) => r.pending.reduce((a, p) => a + p.amount, 0);

  /* Angebot erstellen. Mit tenantId nur für diesen Mieter; direct=true (Spielleiter) schließt den Vertrag sofort. */
  C.offerRent = (d, key) => C.mutate((s) => {
    const plot = C.landItem('plot', d.plotId); if (!plot) fail('Grundstück nicht gefunden.');
    if (!plot.ownerId) fail('Nur Grundstücke mit Besitzer können vermietet werden.');
    if (C.rentOf(plot.id)) fail(plot.name + ' ist schon vermietet.');
    if (!C.RENT_TYPES[d.payType]) fail('Bitte die Zahlungsart wählen.');
    const price = int(d.price, 'Mietpreis');
    const rounds = d.payType === 'round' && d.rounds !== '' && d.rounds != null ? U.clamp(Math.round(Number(d.rounds) || 1), 1, 999) : null;
    const tenantId = d.tenantId || null;
    if (tenantId) { const t = C.acct(tenantId); if (!t || t.deleted || t.closed) fail('Mieter nicht gefunden.'); if (C.controls(plot.ownerId, tenantId)) fail('Man kann nicht an sich selbst vermieten.'); }
    s.rents.filter((r) => r.status === 'open' && r.plotId === plot.id).forEach((r) => { r.status = 'cancelled'; hist(r, 'Durch neues Angebot ersetzt'); });
    const r = { id: U.uid('rt'), plotId: plot.id, plotName: plot.name, landlordId: plot.ownerId, tenantId, price, payType: d.payType, rounds, roundsPaid: 0,
      note: String(d.note || '').trim().slice(0, 200), status: 'open', created: Date.now(), startRound: null, pending: [], payments: [], history: [] };
    s.rents.unshift(r);
    hist(r, 'Angeboten' + (tenantId ? ' an ' + C.playerName(tenantId) : ' (für alle)') + ': ' + U.money(price) + (d.payType === 'round' ? ' pro Runde' : ' einmalig'));
    if (d.direct && tenantId) startRent(s, r, tenantId, key);
    return r;
  });
  const payRent = (s, r, reason, key) => {
    if (s.usedKeys.includes(key) || r.payments.some((p) => p.key === key) || r.pending.some((p) => p.key === key)) return { dup: true };
    const t = C.acct(r.tenantId);
    if (!t || t.deleted || t.closed || t.balance < r.price) { r.pending.push({ id: U.uid('op'), amount: r.price, reason, key, created: Date.now() }); hist(r, 'Offene Miete: ' + reason + ' (' + U.money(r.price) + ')'); return { pending: true }; }
    const tx = C.commit({ type: 'rent', key, title: 'Miete: ' + r.plotName, note: reason, money: [{ from: r.tenantId, to: r.landlordId, amount: r.price }], meta: { rentId: r.id } });
    r.payments.unshift({ ts: Date.now(), amount: r.price, reason, key, txId: tx.id });
    return { paid: true, tx };
  };
  const startRent = (s, r, tenantId, key) => {
    if (C.controls(r.landlordId, tenantId)) fail('Man kann nicht von sich selbst mieten.');
    if (C.rentOf(r.plotId)) fail(r.plotName + ' ist schon vermietet.');
    const plot = C.landItem('plot', r.plotId); if (!plot || plot.ownerId !== r.landlordId) fail('Das Grundstück gehört nicht mehr dem Vermieter.');
    if (r.payType === 'once') { const t = C.acct(tenantId); if (!t || t.balance < r.price) fail(C.playerName(tenantId) + ' hat nicht genug Guthaben für die Miete (' + U.money(r.price) + ').'); }
    r.tenantId = tenantId; r.status = 'active'; r.startRound = s.round;
    hist(r, 'Mietvertrag mit ' + C.playerName(tenantId) + ' geschlossen');
    if (r.payType === 'once') { payRent(s, r, 'Einmalige Miete', key || r.id + '-once'); r.roundsPaid = 1; }
  };
  C.acceptRent = (id, tenantId, key) => C.mutate((s) => {
    const r = C.rent(id); if (!r || r.status !== 'open') fail('Dieses Mietangebot gibt es nicht mehr.');
    if (!tenantId) fail('Bitte den Mieter wählen.');
    if (r.tenantId && r.tenantId !== tenantId) fail('Dieses Angebot gilt nur für ' + C.playerName(r.tenantId) + '.');
    const t = C.acct(tenantId); if (!t || t.deleted || t.closed) fail('Mieter nicht gefunden.');
    startRent(s, r, tenantId, key);
    return r;
  });
  C.payRentPending = (id, pendingId) => C.mutate((s) => {
    const r = C.rent(id); if (!r) fail('Mietvertrag nicht gefunden.');
    const op = r.pending.find((p) => p.id === pendingId); if (!op) fail('Diese Zahlung ist nicht mehr offen.');
    const t = C.acct(r.tenantId);
    if (!t || t.balance < op.amount) fail(C.playerName(r.tenantId) + ' hat noch nicht genug Guthaben (' + U.money(t ? t.balance : 0) + ' von ' + U.money(op.amount) + ').');
    const tx = C.commit({ type: 'rent', key: op.key, title: 'Miete: ' + r.plotName, note: op.reason + ' (nachgezahlt)', money: [{ from: r.tenantId, to: r.landlordId, amount: op.amount }], meta: { rentId: r.id } });
    r.pending = r.pending.filter((p) => p !== op);
    r.payments.unshift({ ts: Date.now(), amount: op.amount, reason: op.reason + ' (nachgezahlt)', key: op.key, txId: tx.id });
    hist(r, 'Offene Miete beglichen: ' + U.money(op.amount));
  });
  C.extendRent = (id, add) => C.mutate(() => {
    const r = C.rent(id); if (!r || r.status !== 'active') fail('Der Mietvertrag ist nicht aktiv.');
    if (r.payType !== 'round' || !r.rounds) fail('Dieser Vertrag läuft ohnehin unbegrenzt.');
    const n = U.clamp(Math.round(Number(add) || 0), 1, 999);
    r.rounds += n; hist(r, 'Verlängert um ' + n + ' Runden (jetzt ' + r.rounds + ')');
  });
  C.endRent = (id) => C.mutate(() => {
    const r = C.rent(id); if (!r) fail('Mietvertrag nicht gefunden.');
    if (r.status !== 'active' && r.status !== 'open') fail('Bereits beendet.');
    r.status = r.status === 'open' ? 'cancelled' : 'ended'; hist(r, r.status === 'cancelled' ? 'Angebot zurückgezogen' : 'Mietvertrag beendet');
  });
  /* Verkauf des Grundstücks: Mietvertrag geht auf den neuen Besitzer über (Kauf bricht nicht Miete), offene Angebote verfallen */
  C.afterLandMove = (s, kind, id, from, to) => {
    if (kind !== 'plot') return;
    s.rents.forEach((r) => {
      if (r.plotId !== id) return;
      if (r.status === 'open') { r.status = 'cancelled'; hist(r, 'Angebot verfallen (Grundstück hat den Besitzer gewechselt)'); }
      else if (r.status === 'active') {
        if (!to || C.controls(to, r.tenantId)) { r.status = 'ended'; hist(r, 'Beendet: Grundstück ging an ' + C.playerName(to)); }
        else { r.landlordId = to; hist(r, 'Neuer Vermieter: ' + C.playerName(to)); }
      }
    });
  };
  C.roundHooks.push((s, round, out) => {
    out.rent = { paid: 0, sum: 0, pending: 0 };
    s.rents.filter((r) => r.status === 'active' && r.payType === 'round').forEach((r) => {
      const x = payRent(s, r, 'Miete Runde ' + round, r.id + '-r' + round);
      if (x.paid) { out.rent.paid++; out.rent.sum += r.price; }
      if (x.pending) out.rent.pending++;
      if (!x.dup) r.roundsPaid++;
      if (r.rounds && r.roundsPaid >= r.rounds) { r.status = 'ended'; hist(r, 'Mietdauer abgelaufen (' + r.rounds + ' Runden)'); }
    });
  });

  /* =================== Kredite der Weltbank =================== */
  C.loan = (id) => C.state.loans.find((l) => l.id === id);
  C.loanRest = (l) => l.total - l.paid;
  C.loansOf = (id) => C.state.loans.filter((l) => l.borrowerId === id);
  C.openDebt = (id) => C.state.loans.filter((l) => l.borrowerId === id && (l.status === 'active' || l.status === 'requested')).reduce((a, l) => a + (l.status === 'active' ? C.loanRest(l) : l.total), 0);
  /* Feste Zinsen: Gesamt = Betrag + Zinsen; Rate = Gesamt / Laufzeit (aufgerundet) */
  C.loanPlan = (amount, rounds, rate) => {
    const r = rate == null ? Number(C.state.settings.loanRate) || 0 : rate;
    const interest = Math.round(amount * r / 100), total = amount + interest;
    return { amount, rounds, rate: r, interest, total, installment: Math.ceil(total / rounds) };
  };
  C.requestLoan = (d) => C.mutate((s) => {
    const st = s.settings; if (!st.loansOn) fail('Kredite sind in den Einstellungen ausgeschaltet.');
    const b = C.acct(d.borrowerId); if (!b || b.deleted || b.closed) fail('Bitte wählen, wer den Kredit bekommt.');
    const amount = int(d.amount, 'Kreditbetrag');
    const rounds = U.clamp(Math.round(Number(d.rounds) || st.loanRounds || 5), 1, 100);
    const plan = C.loanPlan(amount, rounds);
    const max = Number(st.loanMax) || 0;
    if (C.openDebt(b.id) + plan.total > max) fail('Kreditlimit überschritten: höchstens ' + U.money(max) + ' offene Schulden pro Konto (inkl. Zinsen). Offen: ' + U.money(C.openDebt(b.id)) + '.');
    const l = Object.assign({ id: U.uid('ln'), borrowerId: b.id, note: String(d.note || '').trim().slice(0, 200), paid: 0, due: 0, status: 'requested', created: Date.now(), round: s.round, lastRound: null, history: [], payments: [] }, plan);
    s.loans.unshift(l);
    hist(l, 'Beantragt: ' + U.money(amount) + ' über ' + rounds + ' Runden, ' + plan.rate + ' % Zinsen');
    return l;
  });
  C.approveLoan = (id, key) => C.mutate((s) => {
    const l = C.loan(id); if (!l || l.status !== 'requested') fail('Dieser Antrag ist nicht mehr offen.');
    if (s.bank.balance < l.amount) fail('Die Weltbank hat nicht genug Geld (' + U.money(s.bank.balance) + ' vorhanden, ' + U.money(l.amount) + ' nötig).');
    const tx = C.commit({ type: 'loan', key: key || l.id + '-pay', title: 'Kredit an ' + C.playerName(l.borrowerId), money: [{ from: null, to: l.borrowerId, amount: l.amount }], meta: { loanId: l.id } });
    l.status = 'active'; l.startRound = s.round; l.txId = tx.id; hist(l, 'Genehmigt und ausgezahlt');
    return l;
  });
  C.declineLoan = (id, why) => C.mutate(() => {
    const l = C.loan(id); if (!l || l.status !== 'requested') fail('Dieser Antrag ist nicht mehr offen.');
    l.status = 'declined'; hist(l, why || 'Abgelehnt');
  });
  /* Zurückzahlen: beliebiger Betrag bis zur Restschuld (Rate, Sondertilgung oder alles) */
  C.repayLoan = (id, amount, key) => C.mutate((s) => {
    const l = C.loan(id); if (!l || l.status !== 'active') fail('Dieser Kredit ist nicht aktiv.');
    const a = amount === 'all' ? C.loanRest(l) : int(amount, 'Betrag');
    if (a > C.loanRest(l)) fail('Es sind nur noch ' + U.money(C.loanRest(l)) + ' offen.');
    const tx = C.commit({ type: 'loanpay', key, title: 'Kreditrückzahlung ' + C.playerName(l.borrowerId), money: [{ from: l.borrowerId, to: null, amount: a }], meta: { loanId: l.id } });
    book(l, a, tx, 'Rückzahlung');
    return tx;
  });
  const book = (l, a, tx, reason) => {
    l.paid += a; l.due = Math.max(0, l.due - a);
    l.payments.unshift({ ts: Date.now(), round: C.state.round, amount: a, reason, txId: tx.id });
    hist(l, reason + ': ' + U.money(a) + ' (offen ' + U.money(C.loanRest(l)) + ')');
    if (C.loanRest(l) <= 0) { l.status = 'paid'; l.due = 0; hist(l, 'Vollständig zurückgezahlt'); }
  };
  /* Storno von Kreditbuchungen hält den Kredit stimmig */
  C.beforeReverse = (s, tx) => {
    const l = tx.meta && tx.meta.loanId && C.loan(tx.meta.loanId); if (!l) return;
    if (tx.type === 'loan' && l.paid > 0) fail('Der Kredit wurde schon teilweise zurückgezahlt. Erst die Rückzahlungen stornieren.');
  };
  C.afterReverse = (s, tx) => {
    const l = tx.meta && tx.meta.loanId && C.loan(tx.meta.loanId); if (!l) return;
    if (tx.type === 'loan') { l.status = 'cancelled'; hist(l, 'Auszahlung storniert – Kredit aufgehoben'); return; }
    if (tx.type === 'loanpay') {
      const p = l.payments.find((x) => x.txId === tx.id), a = tx.money.reduce((x, m) => x + m.amount, 0);
      l.paid -= a; if (p) { p.reversed = true; if (/^Rate/.test(p.reason)) l.due += a; }
      if (l.status === 'paid') l.status = 'active';
      hist(l, 'Rückzahlung storniert: ' + U.money(a) + ' (offen ' + U.money(C.loanRest(l)) + ')');
    }
  };
  /* Rundenwechsel: neue Rate wird fällig; mit genug Guthaben wird alles Fällige abgebucht, sonst bleibt es offen */
  C.roundHooks.push((s, round, out) => {
    out.loans = { paid: 0, sum: 0, late: 0 };
    s.loans.filter((l) => l.status === 'active' && l.lastRound !== round && l.startRound <= round).forEach((l) => {
      l.lastRound = round;
      l.due = Math.min(C.loanRest(l), l.due + l.installment);
      const b = C.acct(l.borrowerId);
      if (l.due > 0 && b && !b.deleted && !b.closed && b.balance >= l.due) {
        const a = l.due;
        const tx = C.commit({ type: 'loanpay', key: l.id + '-r' + round, title: 'Kreditrate ' + C.playerName(l.borrowerId), note: 'Runde ' + round, money: [{ from: l.borrowerId, to: null, amount: a }], meta: { loanId: l.id } });
        book(l, a, tx, 'Rate Runde ' + round); out.loans.paid++; out.loans.sum += a;
      } else if (l.due > 0) { out.loans.late++; hist(l, 'Rate Runde ' + round + ' nicht gedeckt – offen: ' + U.money(l.due)); }
    });
  });
})(window.AV);
