/* AutoVerse V3 Phase 1 – Seiten: Business (Unternehmen, Miete, Kredite) */
(function (AV) {
  'use strict';
  const U = AV.U, C = AV.C, UI = AV.UI, esc = U.esc;
  const V = UI.views, A = UI.acts;
  const isClient = () => !!(AV.Online && AV.Online.mode === 'client');
  const me = () => (isClient() ? AV.Online.playerId : null);
  /* Darf dieses Gerät für das Konto handeln? Spielleiter-Gerät: immer; Mitspieler: nur eigene */
  const may = (id) => !isClient() || C.controls(me(), id);
  const err = (m) => { throw new C.GameError(m); };
  const line = (l, r, cls) => '<div class="line"><span>' + l + '</span><b' + (cls ? ' class="' + cls + '"' : '') + '>' + r + '</b></div>';
  const statusTag = { requested: '⏳ beantragt', active: '✅ läuft', paid: '🏁 abbezahlt', declined: '✖ abgelehnt', cancelled: '✖ aufgehoben', open: '📣 Angebot', ended: '🏁 beendet' };
  const histList = (h) => (h && h.length ? '<details class="card"><summary style="cursor:pointer;font-weight:700">Verlauf (' + h.length + ')</summary><div class="small" style="margin-top:8px">' + h.slice(0, 40).map((x) => '<div style="margin:4px 0">' + (x.round ? '<span class="muted">R' + x.round + '</span> ' : '') + esc(x.text) + ' <span class="muted">· ' + esc(U.ago(x.ts)) + '</span></div>').join('') + '</div></details>' : '');

  /* =================== Übersicht =================== */
  V.business = () => {
    const s = C.state, tab = UI.bizTab = ['co', 'rent', 'loan'].includes(UI.bizTab) ? UI.bizTab : 'co';
    let body = '';
    if (tab === 'co') {
      const cos = C.companies(), mine = isClient() ? cos.filter((c) => c.ownerId === me()) : [];
      const row = (c) => { const st = C.companyStats(c.id); return '<button class="item" data-go="company-' + esc(c.id) + '">' + UI.avatar(c) + '<div class="mid"><div class="t">' + esc(c.name) + '</div><div class="s">' + esc(C.companyType(c.type).name) + ' · ' + esc(C.playerName(c.ownerId)) + ' · ' + st.employees.length + ' Mitarbeiter</div></div><div class="r">' + (c.hidden ? '' : U.money(c.balance)) + '</div></button>'; };
      body = '<button class="btn pri block" data-act="coNew" style="margin-bottom:12px">🏢 Unternehmen gründen</button>' +
        (isClient() && mine.length ? '<div class="sec"><h2>Meine Unternehmen</h2></div><div class="list">' + mine.map(row).join('') + '</div><div class="sec"><h2>Alle Unternehmen</h2></div>' : '') +
        (cos.length ? '<div class="list">' + cos.filter((c) => !mine.includes(c)).map(row).join('') + '</div>' : UI.empty('🏢', 'Noch keine Unternehmen. Ein Unternehmen hat ein eigenes Geschäftskonto, eigene Shop-Angebote und Mitarbeiter.')) +
        '<p class="small muted">Unternehmen erzeugen kein Geld. Einnahmen kommen nur aus echten Verkäufen und Zahlungen im Spiel.</p>';
    }
    if (tab === 'rent') {
      const rs = s.rents.filter((r) => r.status === 'active' || r.status === 'open'), past = s.rents.filter((r) => r.status !== 'active' && r.status !== 'open');
      body = '<button class="btn pri block" data-act="rentPick" style="margin-bottom:12px">📐 Grundstück vermieten</button>' +
        (rs.length ? '<div class="list">' + rs.map(UI.rentRow).join('') + '</div>' : UI.empty('🔑', 'Keine Mietverträge oder Mietangebote. Vermieten geht auch direkt beim Grundstück auf der Weltkarte.')) +
        (past.length ? '<details class="card" style="margin-top:16px"><summary style="cursor:pointer;font-weight:700">Beendet (' + past.length + ')</summary><div class="list" style="margin-top:10px">' + past.slice(0, 50).map(UI.rentRow).join('') + '</div></details>' : '') +
        '<p class="small muted">Der Besitzer bleibt gleich, der Mieter bekommt nur das Nutzungsrecht. Rundenmiete wird bei „Nächste Runde“ fällig; fehlt Geld, bleibt sie als offene Zahlung stehen.</p>';
    }
    if (tab === 'loan') {
      const st = s.settings, req = s.loans.filter((l) => l.status === 'requested'), act = s.loans.filter((l) => l.status === 'active'), past = s.loans.filter((l) => !['requested', 'active'].includes(l.status));
      body = (st.loansOn ? '<button class="btn pri block" data-act="loanNew" style="margin-bottom:12px">🏦 Kredit beantragen</button>' : '<div class="card small muted">Kredite sind ausgeschaltet.</div>') +
        (req.length ? '<div class="sec"><h2>Anträge</h2></div><div class="list">' + req.map(UI.loanRow).join('') + '</div>' : '') +
        '<div class="sec"><h2>Laufende Kredite</h2></div>' + (act.length ? '<div class="list">' + act.map(UI.loanRow).join('') + '</div>' : UI.empty('💳', 'Keine laufenden Kredite.')) +
        (past.length ? '<details class="card" style="margin-top:16px"><summary style="cursor:pointer;font-weight:700">Erledigt (' + past.length + ')</summary><div class="list" style="margin-top:10px">' + past.slice(0, 50).map(UI.loanRow).join('') + '</div></details>' : '') +
        (isClient() ? '' : '<div class="card" style="margin-top:16px" data-loanset><h3>⚙️ Kredit-Regeln</h3><label class="switch"><span>Kredite erlauben</span><input type="checkbox" data-ls="loansOn"' + (st.loansOn ? ' checked' : '') + '></label>' +
          '<div class="grid2"><label class="f"><span>Zinsen (%)</span><input class="in" data-ls="loanRate" inputmode="numeric" value="' + st.loanRate + '"></label><label class="f"><span>Laufzeit (Runden)</span><input class="in" data-ls="loanRounds" inputmode="numeric" value="' + st.loanRounds + '"></label></div>' +
          '<label class="f"><span>Kreditlimit pro Konto (offene Schuld inkl. Zinsen)</span><input class="in" data-ls="loanMax" inputmode="numeric" value="' + U.num(st.loanMax) + '"></label>' +
          '<p class="small muted" style="margin-bottom:0">Feste Zinsen auf den Kreditbetrag, gleichmäßig auf die Raten verteilt. Neue Werte gelten für neue Anträge. Ausgezahlt wird nur aus der Reserve der Weltbank (' + U.money(s.bank.balance) + ').</p></div>');
    }
    return {
      title: 'Business', parent: 'more',
      html: '<div class="seg">' + [['co', '🏢 Firmen'], ['rent', '🔑 Miete'], ['loan', '💳 Kredite']].map(([k, l]) => '<button data-act="bizTab" data-k="' + k + '" class="' + (tab === k ? 'on' : '') + '">' + l + '</button>').join('') + '</div>' + body,
      mount: (el) => {
        U.$$('[data-ls]', el).forEach((i) => i.addEventListener('change', () => {
          const k = i.dataset.ls;
          if (k === 'loansOn') { C.updateSettings((x) => { x.loansOn = i.checked; }); UI.render(true); return; }
          const v = U.parseAmount(i.value);
          const lim = { loanRate: [0, 100], loanRounds: [1, 100], loanMax: [0, 1e9] }[k];
          if (!Number.isFinite(v) || v < lim[0] || v > lim[1]) { UI.toast('Ungültiger Wert', { bad: true }); return; }
          C.updateSettings((x) => { x[k] = Math.round(v); }); UI.toast('Gespeichert');
        }));
      },
      acts: {
        bizTab: (t) => { UI.bizTab = t.dataset.k; UI.render(true); },
        coNew: () => UI.companySheet(null),
        loanNew: () => UI.loanRequestSheet(null),
        rentPick: () => {
          const plots = C.state.map.plots.filter((p) => p.ownerId && may(p.ownerId) && !C.rentOf(p.id));
          if (!plots.length) return UI.toast(isClient() ? 'Du hast kein freies Grundstück zum Vermieten.' : 'Kein Grundstück mit Besitzer, das noch frei ist.', { bad: true });
          const sh = UI.sheet('<h2>Welches Grundstück?</h2><div class="list">' + plots.map((p) => '<button class="item" data-act="p" data-id="' + esc(p.id) + '"><span class="avatar">📐</span><div class="mid"><div class="t">' + esc(p.name) + '</div><div class="s">' + esc(C.playerName(p.ownerId)) + ' · ' + esc(C.areaText(p)) + '</div></div></button>').join('') + '</div>', {
            acts: { p: (b) => { sh.close(); UI.rentForm(b.dataset.id); } }
          });
        }
      }
    };
  };
  A.bizGo = (t) => { UI.bizTab = t.dataset.k; UI.go('business'); };

  /* =================== Unternehmen =================== */
  V.company = (id) => {
    const co = C.company(id);
    if (!co) return { title: 'Unternehmen', parent: 'business', html: UI.empty('🏢', 'Unternehmen nicht gefunden.') };
    const own = may(co.id) && !co.closed, st = C.companyStats(co.id), s = C.state;
    const prods = s.products.filter((p) => p.sellerId === co.id), txs = s.tx.filter((t) => t.money.some((m) => m.from === co.id || m.to === co.id)).slice(0, 40);
    const loans = C.loansOf(co.id).filter((l) => l.status === 'active' || l.status === 'requested');
    return {
      title: co.name, parent: 'business',
      html: '<div class="card hl dash"><div class="row">' + UI.avatar(co, 'lg') + '<div class="grow"><div class="lbl">' + esc(C.companyType(co.type).name) + (co.closed ? ' · aufgelöst' : '') + '</div><div class="dash-name">' + esc(co.name) + '</div><div class="small muted">Inhaber: ' + esc(C.playerName(co.ownerId)) + ' · gegründet in Runde ' + (co.round || '?') + '</div></div></div>' +
        (co.hidden ? '' : '<div class="dash-money" style="cursor:default"><div class="lbl">Geschäftskonto</div><div class="big-money" data-cobal>' + U.money(co.balance) + '</div></div>') +
        (co.desc ? '<p class="small" style="margin:8px 0 0">' + esc(co.desc) + '</p>' : '') +
        (own ? '<div class="btnrow" style="margin-top:12px"><button class="btn" data-act="coMove" data-dir="in">⬆️ Einlegen</button><button class="btn" data-act="coMove" data-dir="out">⬇️ Entnehmen</button></div>' +
          '<div class="btnrow" style="margin-top:8px"><button class="btn" data-act="coPay">💸 Überweisen</button><button class="btn" data-act="coLoan">🏦 Kredit</button></div>' : '') + '</div>' +
        (co.hidden ? '' : '<div class="sec"><h2>Finanzen</h2></div><div class="card"><div class="summary">' + line('Einnahmen', '+' + U.money(st.income), 'pos') + line('Ausgaben', '−' + U.money(st.expense), 'neg') + line('Einlagen des Inhabers (netto)', (st.owner >= 0 ? '' : '−') + U.money(Math.abs(st.owner))) +
          (loans.length ? line('Offene Kredite', U.money(loans.reduce((a, l) => a + (l.status === 'active' ? C.loanRest(l) : 0), 0)), 'neg') : '') + '</div></div>') +
        '<div class="sec"><h2>Mitarbeiter</h2>' + (own ? '<button class="btn sm ghost" data-act="coHire">+ Einstellen</button>' : '') + '</div>' +
        (st.employees.length ? '<div class="list">' + st.employees.map(UI.contractRow).join('') + '</div>' : UI.empty('🧑‍🔧', 'Noch keine Mitarbeiter. Mitarbeiter sind echte Mitspieler mit Arbeitsvertrag.')) +
        '<div class="sec"><h2>Shop-Angebote</h2>' + (own ? '<button class="btn sm ghost" data-act="coProduct">+ Angebot</button>' : '') + '</div>' +
        (prods.length ? '<div class="cars">' + prods.map((p) => UI.productCard(p, own)).join('') + '</div>' : UI.empty('🛍️', 'Noch keine Angebote. Unternehmen verkaufen Waren und Dienstleistungen.')) +
        (loans.length ? '<div class="sec"><h2>Kredite</h2></div><div class="list">' + loans.map(UI.loanRow).join('') + '</div>' : '') +
        (co.hidden ? '' : '<div class="sec"><h2>Buchungen</h2></div>' + (txs.length ? '<div class="list">' + txs.map((t) => UI.txLine(t, co.id)).join('') + '</div>' : UI.empty('💶', 'Noch keine Buchungen.'))) +
        histList(co.history) +
        (own ? '<div class="btnrow" style="margin-top:12px"><button class="btn ghost" data-act="coEdit">✏️ Bearbeiten</button><button class="btn danger" data-act="coClose">Auflösen</button></div>' : ''),
      acts: {
        coMove: (t) => UI.companyMoveSheet(co.id, t.dataset.dir),
        coPay: () => A.transfer(null, null, co.id),
        coLoan: () => UI.loanRequestSheet(co.id),
        coHire: () => UI.contractSheet(null, { employerId: co.id }),
        coProduct: () => UI.productSheet(null, { sellerId: co.id, kind: 'item' }),
        coEdit: () => UI.companySheet(co),
        coClose: async () => {
          const c = C.company(id);
          if (await UI.confirm({ title: c.name + ' auflösen?', html: '<p>Das Restgeld (' + U.money(c.balance) + ') geht an ' + esc(C.playerName(c.ownerId)) + '. Shop-Angebote verschwinden, Arbeitsverträge und Mietverträge des Unternehmens enden. Der Verlauf bleibt erhalten.</p>', ok: 'Auflösen', danger: true })) {
            if (UI.run(() => C.closeCompany(id), c.name + ' aufgelöst')) UI.go('business');
          }
        }
      }
    };
  };
  UI.companySheet = (co) => {
    const ap = UI.activePlayer(), isNew = !co, key = U.uid('k');
    const d = co ? U.clone(co) : { ownerId: isClient() ? me() : ap ? ap.id : null, name: '', type: 'build', logo: '', desc: '' };
    const s = UI.sheet('<h2>' + (isNew ? '🏢 Unternehmen gründen' : 'Unternehmen bearbeiten') + '</h2>' +
      (isNew && !isClient() ? '<label class="f"><span>Inhaber</span></label>' + UI.playerChips('owner', d.ownerId) + '<div style="height:12px"></div>' : '') +
      '<label class="f"><span>Name</span><input class="in" name="name" maxlength="40" value="' + esc(d.name) + '" placeholder="z. B. Kapla Bau GmbH" autocomplete="off"></label>' +
      '<label class="f"><span>Art</span></label><div class="chips" data-pick="type" style="margin-bottom:12px">' + C.COMPANY_TYPES.map((t) => '<button type="button" data-val="' + t.key + '" class="' + (d.type === t.key ? 'on' : '') + '">' + t.logo + ' ' + esc(t.name) + '</button>').join('') + '</div>' +
      '<label class="f"><span>Logo (ein Emoji, leer = passend zur Art)</span><input class="in" name="logo" maxlength="4" value="' + esc(co ? co.logo : '') + '" placeholder="' + C.companyType(d.type).logo + '"></label>' +
      '<label class="f"><span>Beschreibung (optional)</span><textarea class="in" name="desc" maxlength="300">' + esc(d.desc || '') + '</textarea></label>' +
      (isNew ? UI.amountField('capital', null, 'Startkapital vom Inhaber (optional)', [500, 1000, 5000]) : '') +
      '<div class="err"></div><button class="btn pri block" data-act="ok">' + (isNew ? 'Gründen' : 'Speichern') + '</button>', {
      acts: {
        ok: (b) => UI.once(b, () => UI.tryForm(s.el, () => {
          const g = (n) => { const e = U.$('[name=' + n + ']', s.el); return e ? e.value : ''; };
          const type = UI.pickVal(s.el, 'type') || d.type;
          if (isNew) {
            const owner = isClient() ? me() : UI.pickVal(s.el, 'owner'); if (!owner) err('Bitte den Inhaber wählen.');
            const r = C.createCompany({ ownerId: owner, name: g('name'), type, logo: g('logo').trim(), desc: g('desc'), capital: g('capital') }, key);
            s.close(); UI.toast((r && r.name ? r.name : 'Unternehmen') + ' gegründet'); if (r && r.id && !isClient()) UI.go('company', r.id); else UI.render(true);
          } else {
            C.updateCompany(co.id, { name: g('name'), type, logo: g('logo').trim(), desc: g('desc') }); s.close(); UI.toast('Gespeichert');
          }
        }))
      }
    });
  };
  UI.companyMoveSheet = (id, dir) => {
    const co = C.company(id), key = U.uid('k'), out = dir === 'out';
    const s = UI.sheet('<h2>' + (out ? '⬇️ Geld entnehmen' : '⬆️ Geld einlegen') + '</h2><p class="small muted">' + (out ? 'Vom Geschäftskonto (' + U.money(co.balance) + ') auf das Konto von ' : 'Vom Konto von ') + esc(C.playerName(co.ownerId)) + (out ? '' : ' (' + U.money((C.player(co.ownerId) || {}).balance || 0) + ') auf das Geschäftskonto') + '.</p>' +
      UI.amountField('amount', null, 'Betrag') + '<div class="err"></div><button class="btn pri block" data-act="ok">' + (out ? 'Entnehmen' : 'Einlegen') + '</button>', {
      acts: { ok: (b) => UI.once(b, () => UI.tryForm(s.el, () => { const tx = C.companyMove(id, out ? 'out' : 'in', U.$('[name=amount]', s.el).value, key); s.close(); UI.toast(out ? 'Entnommen' : 'Eingelegt', tx && tx.id && !isClient() ? { action: 'Rückgängig', onAction: () => UI.run(() => C.reverse(tx.id), 'Storniert') } : {}); })) }
    });
  };

  /* =================== Miete =================== */
  UI.rentRow = (r) => {
    const pend = C.rentPendingSum(r);
    return '<button class="item" data-act="rentOpen" data-id="' + esc(r.id) + '"><span class="avatar">' + (r.status === 'open' ? '📣' : '🔑') + '</span><div class="mid"><div class="t">' + esc(r.plotName) + ' <span class="tag">' + statusTag[r.status] + '</span></div>' +
      '<div class="s">' + esc(C.playerName(r.landlordId)) + ' → ' + esc(r.tenantId ? C.playerName(r.tenantId) : 'für alle') + ' · ' + (r.payType === 'round' ? 'pro Runde' + (r.rounds ? ' (' + r.roundsPaid + '/' + r.rounds + ')' : '') : 'einmalig') + (pend ? ' · <span class="neg">offen ' + U.money(pend) + '</span>' : '') + '</div></div><div class="r">' + U.money(r.price) + '</div></button>';
  };
  A.rentOpen = (t) => UI.rentSheet(t.dataset.id);
  /* Block im Grundstücks-Fenster (auch beim Antippen auf der Karte): Besitzer und Mieter getrennt */
  UI.rentBlock = (plot) => {
    const r = C.rentOf(plot.id), offers = C.rentOffers(plot.id);
    let h = '<div class="card" style="margin-top:12px"><b>🔑 Vermietung</b><div class="summary" style="margin-top:8px">' + line('Besitzer', esc(C.playerName(plot.ownerId))) + line('Mieter', r ? esc(C.playerName(r.tenantId)) : '<span class="muted">nicht vermietet</span>') +
      (r ? line('Miete', U.money(r.price) + (r.payType === 'round' ? ' / Runde' : ' einmalig')) : '') + '</div>';
    if (r) h += '<button class="btn block" style="margin-top:10px" data-act="rentOpen" data-id="' + esc(r.id) + '">Mietvertrag ansehen</button>';
    offers.forEach((o) => { h += '<button class="btn block" style="margin-top:10px" data-act="rentOpen" data-id="' + esc(o.id) + '">📣 Mietangebot: ' + U.money(o.price) + (o.payType === 'round' ? ' / Runde' : ' einmalig') + (o.tenantId ? ' für ' + esc(C.playerName(o.tenantId)) : '') + '</button>'; });
    if (!r && plot.ownerId && may(plot.ownerId)) h += '<button class="btn block" style="margin-top:10px" data-act="rentNew">' + (offers.length ? 'Neues Mietangebot' : 'Vermieten') + '</button>';
    return h + '</div>';
  };
  UI.rentForm = (plotId) => {
    const plot = C.landItem('plot', plotId); if (!plot) return;
    const key = U.uid('k');
    const s = UI.sheet('<h2>📐 ' + esc(plot.name) + ' vermieten</h2><p class="small muted">Vermieter: ' + esc(C.playerName(plot.ownerId)) + '. Das Grundstück bleibt im Besitz des Vermieters.</p>' +
      UI.amountField('price', null, 'Mietpreis', [100, 500, 1000]) +
      '<label class="f"><span>Zahlung</span><select class="in" name="payType">' + Object.entries(C.RENT_TYPES).map(([v, l]) => '<option value="' + v + '">' + esc(l) + '</option>').join('') + '</select></label>' +
      '<label class="f" data-rounds><span>Mietdauer in Runden (leer = unbegrenzt)</span><input class="in" name="rounds" type="number" min="1"></label>' +
      '<label class="f"><span>Mieter (optional – leer = Angebot für alle)</span></label>' + UI.playerChips('tenant', null, { exclude: [plot.ownerId].concat(C.companiesOf(plot.ownerId).map((c) => c.id)), companies: true, bank: 'Für alle' }) +
      (isClient() ? '<p class="small muted">Der Mieter muss das Angebot auf seinem Handy annehmen.</p>' : '<label class="switch" style="margin-top:10px"><span>Vertrag sofort abschließen (Mieter ist einverstanden)</span><input type="checkbox" name="direct" checked></label>') +
      '<label class="f" style="margin-top:10px"><span>Notiz (optional)</span><input class="in" name="note" maxlength="200"></label><div class="err"></div><button class="btn pri block" data-act="ok">Anbieten</button>', {
      mount: (el) => { const pt = U.$('[name=payType]', el), r = U.$('[data-rounds]', el); const f = () => { r.hidden = pt.value !== 'round'; }; pt.addEventListener('change', f); f(); },
      acts: {
        ok: (b) => UI.once(b, () => UI.tryForm(s.el, () => {
          const g = (n) => U.$('[name=' + n + ']', s.el);
          const tenantId = UI.pickVal(s.el, 'tenant') || null, direct = !isClient() && !!tenantId && g('direct').checked;
          C.offerRent({ plotId, price: g('price').value, payType: g('payType').value, rounds: g('rounds').value, tenantId, direct, note: g('note').value }, key);
          s.close(); UI.toast(direct ? 'Mietvertrag geschlossen' : 'Mietangebot veröffentlicht');
        }))
      }
    });
  };
  UI.rentSheet = (id) => {
    const s = UI.sheet('<div data-b></div>', {
      acts: {
        accept: (b) => UI.once(b, () => UI.tryForm(s.el, () => { const t = isClient() ? me() : UI.pickVal(s.el, 'taker'); if (!t) err('Bitte den Mieter wählen.'); C.acceptRent(id, t, U.uid('k')); UI.toast('Mietvertrag geschlossen'); draw(); return false; })),
        pend: (b) => UI.once(b, () => UI.tryForm(s.el, () => { C.payRentPending(id, b.dataset.pid); UI.toast('Miete nachgezahlt'); draw(); return false; })),
        extend: (b) => UI.once(b, () => UI.tryForm(s.el, () => { C.extendRent(id, U.$('[name=ext]', s.el).value); UI.toast('Verlängert'); draw(); return false; })),
        end: async () => { const r = C.rent(id); if (await UI.confirm({ title: r.status === 'open' ? 'Angebot zurückziehen?' : 'Mietvertrag beenden?', text: 'Offene Mietzahlungen bleiben bestehen und können weiter beglichen werden.', ok: 'Beenden', danger: true })) { UI.run(() => C.endRent(id)); draw(); } },
        plot: () => { const r = C.rent(id); s.close(); UI.landSheet('plot', r.plotId); }
      }
    });
    function draw() {
      const r = C.rent(id); if (!r) { s.close(); return; }
      const landlord = may(r.landlordId), tenant = r.tenantId && may(r.tenantId);
      const takers = r.tenantId ? null : UI.playerChips('taker', null, { exclude: [r.landlordId].concat(C.companiesOf(r.landlordId).map((c) => c.id)), companies: 'act', balance: true });
      U.$('[data-b]', s.el).innerHTML = '<h2>🔑 ' + esc(r.plotName) + ' <span class="tag">' + statusTag[r.status] + '</span></h2>' +
        '<div class="summary">' + line('Besitzer / Vermieter', esc(C.playerName(r.landlordId))) + line('Mieter', esc(r.tenantId ? C.playerName(r.tenantId) : 'noch offen (für alle)')) + line('Miete', U.money(r.price) + (r.payType === 'round' ? ' pro Runde' : ' einmalig')) +
        (r.payType === 'round' ? line('Dauer', r.rounds ? r.roundsPaid + ' von ' + r.rounds + ' Runden bezahlt' : 'unbegrenzt (' + r.roundsPaid + ' Runden bezahlt)') : '') + (r.note ? line('Notiz', esc(r.note)) : '') + '</div>' +
        (r.pending.length ? '<div class="card" style="margin-top:12px"><b class="neg">Offene Miete</b>' + r.pending.map((p) => '<div class="row" style="margin-top:8px"><span class="grow small">' + esc(p.reason) + '</span><b>' + U.money(p.amount) + '</b>' + (tenant ? '<button class="btn sm" data-act="pend" data-pid="' + esc(p.id) + '">Zahlen</button>' : '') + '</div>').join('') + '</div>' : '') +
        '<div class="err"></div>' +
        (r.status === 'open' && !landlord && (!r.tenantId || tenant) ? '<div class="card" style="margin-top:12px"><b>Angebot annehmen</b>' + (isClient() || r.tenantId ? '' : '<label class="f" style="margin-top:8px"><span>Wer mietet?</span></label>' + takers) + '<button class="btn pri block" style="margin-top:10px" data-act="accept">Mieten' + (r.payType === 'once' ? ' und ' + U.money(r.price) + ' zahlen' : '') + '</button></div>' : '') +
        (r.status === 'open' && landlord && !isClient() && !r.tenantId ? '<div class="card" style="margin-top:12px"><b>Mieter eintragen</b><label class="f" style="margin-top:8px"><span>Wer mietet?</span></label>' + takers + '<button class="btn pri block" style="margin-top:10px" data-act="accept">Vertrag abschließen</button></div>' : '') +
        (r.status === 'open' && landlord && !isClient() && r.tenantId ? '<button class="btn pri block" style="margin-top:12px" data-act="accept">Für ' + esc(C.playerName(r.tenantId)) + ' abschließen</button>' : '') +
        (r.status === 'active' && landlord && r.payType === 'round' && r.rounds ? '<div class="row" style="margin-top:12px"><input class="in grow" name="ext" type="number" min="1" value="3" style="max-width:90px"><button class="btn grow" data-act="extend">⏩ Um Runden verlängern</button></div>' : '') +
        '<div class="btnrow" style="margin-top:12px"><button class="btn ghost" data-act="plot">📐 Grundstück</button>' + ((r.status === 'active' && (landlord || tenant)) || (r.status === 'open' && landlord) ? '<button class="btn danger" data-act="end">' + (r.status === 'open' ? 'Zurückziehen' : 'Beenden') + '</button>' : '') + '</div>' +
        histList(r.history);
      UI.bindPicks(s.el); UI.hydrate(s.el);
    }
    draw();
  };

  /* =================== Kredite =================== */
  UI.loanRow = (l) => '<button class="item" data-act="loanOpen" data-id="' + esc(l.id) + '"><span class="avatar">💳</span><div class="mid"><div class="t">' + esc(C.playerName(l.borrowerId)) + ' <span class="tag">' + statusTag[l.status] + '</span></div>' +
    '<div class="s">' + U.money(l.amount) + ' · ' + l.rate + ' % · ' + l.rounds + ' Runden' + (l.status === 'active' ? ' · Rest ' + U.money(C.loanRest(l)) + (l.due ? ' · <span class="neg">fällig ' + U.money(l.due) + '</span>' : '') : '') + '</div></div><div class="r">' + U.money(l.status === 'active' ? C.loanRest(l) : l.total) + '</div></button>';
  A.loanOpen = (t) => UI.loanSheet(t.dataset.id);
  UI.loanRequestSheet = (borrower) => {
    const st = C.state.settings; if (!st.loansOn) return UI.toast('Kredite sind ausgeschaltet.', { bad: true });
    const ap = UI.activePlayer(), def = borrower || (isClient() ? me() : ap ? ap.id : null);
    const s = UI.sheet('<h2>🏦 Kredit beantragen</h2>' + (borrower ? '<p class="small muted">Für ' + esc(C.playerName(borrower)) + '</p>' : '<label class="f"><span>Kreditnehmer</span></label>' + UI.playerChips('who', def, { companies: 'act', exclude: isClient() ? C.players().filter((p) => p.id !== me()).map((p) => p.id) : [] }) + '<div style="height:12px"></div>') +
      UI.amountField('amount', null, 'Kreditbetrag', [1000, 5000, 10000]) +
      '<label class="f"><span>Laufzeit in Runden</span><input class="in" name="rounds" type="number" min="1" max="100" value="' + st.loanRounds + '"></label>' +
      '<label class="f"><span>Zweck (optional)</span><input class="in" name="note" maxlength="200"></label>' +
      '<div class="summary small" data-plan></div>' +
      (isClient() ? '<p class="small muted">Der Spielleiter muss den Kredit genehmigen.</p>' : '<label class="switch"><span>Sofort genehmigen und auszahlen</span><input type="checkbox" name="now" checked></label>') +
      '<div class="err"></div><button class="btn pri block" data-act="ok">Beantragen</button>', {
      mount: (el) => {
        const upd = () => {
          const a = U.parseAmount(U.$('[name=amount]', el).value), n = Math.max(1, Math.round(Number(U.$('[name=rounds]', el).value) || 1));
          U.$('[data-plan]', el).innerHTML = Number.isFinite(a) && a > 0 ? (() => { const p = C.loanPlan(Math.round(a), n); return line('Zinsen (' + p.rate + ' %)', U.money(p.interest)) + line('Zurückzuzahlen', U.money(p.total)) + line('Rate pro Runde', U.money(p.installment)) + line('Limit pro Konto', U.money(st.loanMax)); })() : '<span class="muted">Betrag eingeben, dann siehst du Zinsen und Rate.</span>';
        };
        el.addEventListener('input', upd); upd();
      },
      acts: {
        ok: (b) => UI.once(b, () => UI.tryForm(s.el, () => {
          const who = borrower || UI.pickVal(s.el, 'who'); if (!who) err('Bitte den Kreditnehmer wählen.');
          const l = C.requestLoan({ borrowerId: who, amount: U.$('[name=amount]', s.el).value, rounds: U.$('[name=rounds]', s.el).value, note: U.$('[name=note]', s.el).value });
          if (!isClient() && U.$('[name=now]', s.el).checked) { C.approveLoan(l.id, U.uid('k')); s.close(); UI.toast('Kredit ausgezahlt: ' + U.money(l.amount)); return; }
          s.close(); UI.toast(isClient() ? 'Antrag gesendet. Der Spielleiter muss zustimmen.' : 'Antrag gespeichert');
        }))
      }
    });
  };
  UI.loanSheet = (id) => {
    const s = UI.sheet('<div data-b></div>', {
      acts: {
        approve: (b) => UI.once(b, () => UI.tryForm(s.el, () => { C.approveLoan(id, U.uid('k')); UI.toast('Genehmigt und ausgezahlt'); draw(); return false; })),
        decline: async () => { const l = C.loan(id); const mine = isClient() || false; if (await UI.confirm({ title: mine ? 'Antrag zurückziehen?' : 'Antrag ablehnen?', ok: mine ? 'Zurückziehen' : 'Ablehnen', danger: true })) { UI.run(() => C.declineLoan(id, mine ? 'Vom Antragsteller zurückgezogen' : 'Abgelehnt')); draw(); } },
        due: (b) => UI.once(b, () => UI.tryForm(s.el, () => { C.repayLoan(id, C.loan(id).due, U.uid('k')); UI.toast('Rate bezahlt'); draw(); return false; })),
        part: (b) => UI.once(b, () => UI.tryForm(s.el, () => { C.repayLoan(id, U.$('[name=rp]', s.el).value, U.uid('k')); UI.toast('Zurückgezahlt'); draw(); return false; })),
        all: async (b) => { const l = C.loan(id); if (!(await UI.confirm({ title: 'Alles zurückzahlen?', text: U.money(C.loanRest(l)) + ' gehen an die Weltbank. Die vereinbarten Zinsen bleiben (feste Zinsen).', ok: 'Zurückzahlen' }))) return; if (UI.run(() => C.repayLoan(id, 'all', U.uid('k')), 'Kredit vollständig zurückgezahlt')) draw(); }
      }
    });
    function draw() {
      const l = C.loan(id); if (!l) { s.close(); return; }
      const mine = may(l.borrowerId), b = C.acct(l.borrowerId);
      U.$('[data-b]', s.el).innerHTML = '<h2>💳 Kredit <span class="tag">' + statusTag[l.status] + '</span></h2>' +
        '<div class="summary">' + line('Kreditnehmer', esc(C.playerName(l.borrowerId))) + line('Kreditbetrag', U.money(l.amount)) + line('Zinsen', l.rate + ' % = ' + U.money(l.interest)) + line('Gesamt zurückzuzahlen', U.money(l.total)) + line('Laufzeit / Rate', l.rounds + ' Runden · ' + U.money(l.installment)) +
        line('Bisher zurückgezahlt', U.money(l.paid)) + line('Restschuld', U.money(C.loanRest(l)), C.loanRest(l) > 0 && l.status === 'active' ? 'neg' : '') + (l.due ? line('Fällig (offene Rate)', U.money(l.due), 'neg') : '') + (l.note ? line('Zweck', esc(l.note)) : '') + '</div>' +
        '<div class="err"></div>' +
        (l.status === 'requested' && !isClient() ? '<p class="small muted">Reserve der Weltbank: ' + U.money(C.state.bank.balance) + '</p><div class="btnrow"><button class="btn pri" data-act="approve">✅ Genehmigen & auszahlen</button><button class="btn danger" data-act="decline">Ablehnen</button></div>' : '') +
        (l.status === 'requested' && isClient() && mine ? '<p class="small muted">Wartet auf den Spielleiter.</p><button class="btn ghost block" data-act="decline">Antrag zurückziehen</button>' : '') +
        (l.status === 'active' && mine ? '<div class="card" style="margin-top:12px"><b>Zurückzahlen</b>' + (b && !b.hidden ? '<div class="small muted">Guthaben: ' + U.money(b.balance) + '</div>' : '') +
          (l.due ? '<button class="btn pri block" style="margin-top:10px" data-act="due">Fällige Rate zahlen (' + U.money(l.due) + ')</button>' : '<p class="small muted">Die nächste Rate wird automatisch beim Rundenwechsel abgebucht.</p>') +
          '<div class="row" style="margin-top:10px"><input class="in amount grow" name="rp" inputmode="numeric" placeholder="Sondertilgung €"><button class="btn" data-act="part">Zahlen</button></div>' +
          '<button class="btn block" style="margin-top:10px" data-act="all">Alles zurückzahlen (' + U.money(C.loanRest(l)) + ')</button></div>' : '') +
        (l.payments.length ? '<div class="sec"><h2>Rückzahlungen</h2></div><div class="list">' + l.payments.slice(0, 40).map((p) => '<div class="item"><div class="mid"><div class="t">' + esc(p.reason) + (p.reversed ? ' <span class="tag">storniert</span>' : '') + '</div><div class="s">Runde ' + (p.round || '?') + ' · ' + esc(U.ago(p.ts)) + '</div></div><div class="r">' + U.money(p.amount) + '</div></div>').join('') + '</div>' : '') +
        histList(l.history);
      UI.bindAmounts(s.el);
    }
    draw();
  };

  /* Rundenwechsel: Vorschau von Miete und Kreditraten */
  UI.roundExtra = () => {
    const s = C.state, rents = s.rents.filter((r) => r.status === 'active' && r.payType === 'round'), loans = s.loans.filter((l) => l.status === 'active');
    if (!rents.length && !loans.length) return '';
    return '<div class="summary" style="margin-top:8px">' + rents.map((r) => line('🔑 Miete ' + esc(r.plotName) + '<br><span class="small muted">' + esc(C.playerName(r.tenantId)) + ' → ' + esc(C.playerName(r.landlordId)) + '</span>', U.money(r.price))).join('') +
      loans.map((l) => line('💳 Kreditrate ' + esc(C.playerName(l.borrowerId)), U.money(Math.min(C.loanRest(l), l.due + l.installment)))).join('') + '</div><p class="small muted">Fehlt Geld, bleibt die Zahlung offen.</p>';
  };
  UI.roundExtraToast = (r) => (r.secrets && r.secrets.length ? ' · ✨ ' + r.secrets.length + ' geheime Superkraft entdeckt!' : '') +
    (r.rent && (r.rent.paid || r.rent.pending) ? ' · Miete ' + r.rent.paid + (r.rent.pending ? ' (' + r.rent.pending + ' offen)' : '') : '') +
    (r.loans && (r.loans.paid || r.loans.late) ? ' · Kreditraten ' + r.loans.paid + (r.loans.late ? ' (' + r.loans.late + ' offen)' : '') : '');
})(window.AV);
