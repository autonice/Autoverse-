/* AutoVerse – Seiten */
(function (AV) {
  'use strict';
  const U = AV.U, C = AV.C, D = AV.D, UI = AV.UI, esc = U.esc;
  const V = UI.views, A = UI.acts;

  /* =================== Zentrale =================== */
  V.home = () => {
    const st = C.stats(), s = C.state;
    const open = s.auctions.filter((a) => a.status === 'open');
    const q = [['scan', '📸', 'Auto scannen'], ['transfer', '💸', 'Überweisen'], ['dealer', '🏪', 'Autohändler'], ['shops', '🛍️', 'Shops'],
      ['work', '💼', 'Arbeit'], ['trade', '🤝', 'Handel'], ['auctions', '🔨', 'Auktionen'], ['bank', '🏦', 'Weltbank'], ['business', '🏢', 'Business']];
    const pend = s.contracts.reduce((a, k) => a + k.pending.length, 0), act = s.contracts.filter((k) => k.status === 'active' && k.payType === 'round').length;
    return {
      title: 'AutoVerse',
      html:
        '<div class="card hl dash"><div class="row"><div class="grow"><div class="lbl">Spielstand</div><div class="dash-name">' + esc(s.name) + '</div></div><button class="btn sm ghost" data-go="saves">Wechseln</button></div>' +
        '<button class="dash-money" data-go="bank"><div class="lbl">Geld aller Spieler</div><div class="big-money">' + U.money(st.money) + '</div></button>' +
        '<div class="dash-chips"><button class="dchip gold" data-go="bank">🏦 <b>' + U.money(st.bank) + '</b><span>Weltbank</span></button>' +
        '<button class="dchip" data-go="players">👥 <b>' + st.players + '</b><span>Spieler</span></button>' +
        '<button class="dchip" data-go="cars">🚗 <b>' + st.cars + '</b><span>Autos</span></button>' +
        '<button class="dchip" data-act="quick" data-k="auctions">🔨 <b>' + st.auctions + '</b><span>Auktionen</span></button></div></div>' +
        (!s.setupDone && !st.players ? '<div class="card hl"><b>Neues Spiel einrichten</b><p class="muted small">Der Assistent legt Spieler an, verteilt Startgeld und Startautos fair und gibt den Rest dem Autohändler.</p><button class="btn pri block" data-go="setup">🎲 Einrichtung starten</button></div>' : '') +
        '<div class="card round"><div class="row"><div class="grow"><div class="lbl">Spielrunde</div><b class="round-n">Runde ' + s.round + '</b><div class="small muted">' + act + ' Rundengehälter' + (pend ? ' · <span class="neg">' + pend + ' offene Zahlungen</span>' : '') + '</div></div><button class="btn pri" data-act="nextRound">▶ Nächste Runde</button></div></div>' +
        '<div class="sec"><h2>Schnellzugriff</h2></div>' +
        '<div class="quick">' + q.map(([k, e, l]) => '<button data-act="quick" data-k="' + k + '"><span class="e">' + e + '</span>' + l + '</button>').join('') + '</div>' +
        (st.players || !s.setupDone ? '' : '<div class="card" style="margin-top:14px"><b>Los geht’s!</b><p class="muted small">Lege zuerst die Spieler an. Danach kannst du Autos scannen und die Weltkarte fotografieren.</p><button class="btn pri block" data-act="addPlayer">Ersten Spieler anlegen</button></div>') +
        '<div class="sec"><h2>Aktuelle Auktionen</h2><button class="btn sm ghost" data-act="quick" data-k="auctions">Alle</button></div>' +
        (open.length ? '<div class="list">' + open.slice(0, 4).map((a) => { const c = C.car(a.carId), hi = C.highestBid(a); return '<button class="item" data-go="auction-' + esc(a.id) + '">' + UI.carRow(c, '<div class="r">' + (hi ? U.money(hi.amount) : '<span class="muted small">keine Gebote</span>') + '</div>') + '</button>'; }).join('') + '</div>' : UI.empty('🔨', 'Keine laufenden Auktionen.')) +
        '<div class="sec"><h2>Letzte Transaktionen</h2></div>' +
        (s.tx.length ? '<div class="list">' + s.tx.slice(0, 5).map((t) => UI.txLine(t)).join('') + '</div>' : UI.empty('💶', 'Noch keine Buchungen.')) +
        '<div class="sec"><h2>Weltereignisse</h2><button class="btn sm ghost" data-go="events">Öffnen</button></div>' +
        (!s.settings.eventsEnabled ? UI.empty('💤', 'Naturkatastrophen sind deaktiviert.') :
          s.events.length ? '<div class="list">' + s.events.slice(0, 3).map((e) => { const d = D.EVENTS.find((x) => x.key === e.key) || {}; return '<div class="item"><span class="avatar">' + (d.icon || '❔') + '</span><div class="mid"><div class="t">' + esc(d.name) + '</div><div class="s">' + esc(U.ago(e.ts)) + ' · ' + esc(e.applied.slice(0, 2).join(' · ')) + '</div></div></div>'; }).join('') + '</div>' : UI.empty('🌤️', 'Noch keine Ereignisse. Alles ruhig.'))
    };
  };
  A.quick = (t) => {
    const k = t.dataset.k;
    if (k === 'transfer') { const ap = UI.activePlayer(); if (C.players().length < 2) return UI.toast('Dafür braucht es mindestens 2 Spieler.', { bad: true }); return A.transfer(null, null, ap ? ap.id : null); }
    if (['market', 'dealer', 'shops', 'trade', 'auctions'].includes(k)) { UI.marketTab = k === 'market' ? 'dealer' : k; return UI.go('market'); }
    UI.go(k);
  };

  /* =================== Spieler =================== */
  V.players = () => {
    const ps = C.players();
    return {
      title: 'Spieler',
      html: (ps.length ? '<div class="list">' + ps.map((p) => { const w = C.wealth(p.id); return '<button class="item" data-go="player-' + esc(p.id) + '">' + UI.avatar(p) + '<div class="mid"><div class="t">' + esc(p.name) + (UI.activePlayer() && UI.activePlayer().id === p.id ? ' <span class="tag">aktiv</span>' : '') + '</div><div class="s">' + C.state.cars.filter((c) => c.ownerId === p.id).length + ' Autos · Vermögen ' + U.money(w.total) + '</div></div><div class="r">' + U.money(p.balance) + '</div></button>'; }).join('') + '</div>'
        : UI.empty('👥', 'Noch keine Spieler.')) +
        '<button class="btn pri block" style="margin-top:14px" data-act="addPlayer">＋ Spieler hinzufügen</button>'
    };
  };
  const playerForm = (p) => {
    const st = C.state.settings;
    const usedAv = C.players().map((x) => x.avatar), usedCol = C.players().map((x) => x.color);
    const defAv = D.AVATARS.find((a) => !usedAv.includes(a)) || D.AVATARS[0];
    const defCol = D.PLAYER_COLORS.find((c) => !usedCol.includes(c)) || D.PLAYER_COLORS[0];
    return '<label class="f"><span>Name</span><input class="in" name="name" maxlength="30" value="' + esc(p ? p.name : '') + '" autocomplete="off"></label>' +
      '<label class="f"><span>Avatar</span></label><div class="emojis" data-pick="avatar">' + D.AVATARS.map((a) => '<button type="button" data-val="' + a + '" class="' + ((p ? p.avatar : defAv) === a ? 'on' : '') + '">' + a + '</button>').join('') + '</div>' +
      '<div class="row" style="margin:10px 0 14px"><button type="button" class="btn sm" data-act="photo">📷 Profilfoto</button><button type="button" class="btn sm ghost" data-act="nophoto"' + (p && p.photoId ? '' : ' hidden') + '>Foto entfernen</button><span class="small muted" data-ph>' + (p && p.photoId ? 'Foto gesetzt' : '') + '</span></div>' +
      '<label class="f"><span>Farbe (für Besitz auf der Karte)</span></label><div class="colors" data-pick="color" style="margin-bottom:14px">' + D.PLAYER_COLORS.map((c) => '<button type="button" data-val="' + c + '" style="background:' + c + '" class="' + ((p ? p.color : defCol) === c ? 'on' : '') + '" aria-label="Farbe"></button>').join('') + '</div>' +
      (p ? '' : UI.amountField('cap', st.startCapital, 'Startkapital', [10000, 50000, 100000]));
  };
  A.addPlayer = () => {
    let photoId;
    const s = UI.sheet('<h2>Neuer Spieler</h2>' + playerForm(null) + '<div class="err"></div><button class="btn pri block" data-act="save">Spieler anlegen</button>', {
      acts: {
        photo: async () => { const f = await UI.pickPhoto(false); if (!f) return; const r = await U.compressImage(f, 400, 0.75); photoId = await C.savePhoto(r.blob); U.$('[data-ph]', s.el).textContent = 'Foto gesetzt ✓'; },
        save: (b) => UI.once(b, () => UI.tryForm(s.el, () => {
          const p = C.addPlayer({ name: U.$('[name=name]', s.el).value, avatar: UI.pickVal(s.el, 'avatar'), color: UI.pickVal(s.el, 'color'), startCapital: U.$('[name=cap]', s.el).value, photoId });
          if (!UI.activePlayer()) UI.setActive(p.id);
          s.close(); UI.toast(p.name + ' wurde angelegt');
        }))
      }
    });
    setTimeout(() => U.$('[name=name]', s.el).focus(), 300);
  };

  V.player = (id) => {
    const p = C.player(id);
    if (!p || p.deleted) return { title: 'Spieler', html: UI.empty('❔', 'Spieler nicht gefunden.') };
    const w = C.wealth(id), tab = UI.playerTab || 'cars';
    const cars = C.state.cars.filter((c) => c.ownerId === id);
    const lands = C.allLandItems().filter((l) => l.ownerId === id);
    const prods = C.state.products.filter((x) => x.sellerId === id);
    const sales = C.state.sales.filter((x) => x.sellerId === id || x.buyerId === id);
    const txs = C.state.tx.filter((t) => t.money.some((m) => m.from === id || m.to === id) || t.cars.some((c) => c.from === id || c.to === id) || t.lands.some((l) => l.from === id || l.to === id));
    const isActive = UI.activePlayer() && UI.activePlayer().id === id;
    let body = '';
    if (tab === 'cars') body = cars.length ? '<div class="cars">' + cars.map(UI.carCard).join('') + '</div>' : UI.empty('🚗', 'Noch keine Autos.', '<button class="btn sm pri" data-go="scan">Auto scannen</button>');
    if (tab === 'land') body = lands.length ? '<div class="list">' + lands.map((l) => { const k = C.landKind(l); return '<button class="item" data-act="land" data-kind="' + k + '" data-id="' + esc(l.id) + '"><span class="avatar">' + (k === 'island' ? '🏝️' : '📐') + '</span><div class="mid"><div class="t">' + esc(l.name) + '</div><div class="s">' + (k === 'island' ? 'Insel' : 'Grundstück') + ' · ' + C.landSize(l) + ' Felder' + (C.landOnSale(k, l.id) ? ' · im Shop' : '') + '</div></div><div class="r">' + U.money(C.landValue(l)) + '</div></button>'; }).join('') + '</div>' : UI.empty('🏝️', 'Keine Inseln oder Grundstücke.');
    if (tab === 'shop') body = (prods.length ? '<div class="cars">' + prods.map((x) => UI.productCard(x, true)).join('') + '</div>' : UI.empty('🏷️', 'Der Shop ist leer.')) + '<button class="btn block" style="margin-top:12px" data-act="newProduct" data-pid="' + esc(id) + '">＋ Angebot erstellen</button>' +
      '<div class="sec"><h2>Verkäufe & Käufe</h2></div>' + (sales.length ? '<div class="list">' + sales.slice(0, 50).map((x) => '<div class="item"><span class="avatar">' + (x.sellerId === id ? '💰' : '🛒') + '</span><div class="mid"><div class="t">' + x.qty + '× ' + esc(x.name) + '</div><div class="s">' + (x.sellerId === id ? 'an ' + esc(C.playerName(x.buyerId)) : 'von ' + esc(C.playerName(x.sellerId))) + ' · ' + esc(U.ago(x.ts)) + '</div></div><div class="r ' + (x.sellerId === id ? 'pos' : 'neg') + '">' + (x.sellerId === id ? '+' : '−') + U.money(x.total) + '</div></div>').join('') + '</div>' : '<div class="empty small">Noch keine Verkäufe.</div>');
    if (tab === 'work') body = UI.playerWork(id);
    if (tab === 'tx') body = txs.length ? '<div class="list">' + txs.slice(0, 100).map((t) => UI.txLine(t, id)).join('') + '</div>' : UI.empty('💶', 'Keine Buchungen.');
    return {
      title: p.name, parent: 'players',
      html:
        '<div class="card hl"><div class="row">' + UI.avatar(p, 'lg') + '<div class="grow"><div class="small muted">Kontostand</div><div class="big-money">' + U.money(p.balance) + '</div></div></div>' +
        '<div class="btnrow" style="margin-top:14px"><button class="btn pri" data-act="transfer" data-from="' + esc(id) + '">💸 Überweisen</button></div>' +
        '<div class="btnrow" style="margin-top:10px"><button class="btn" data-act="deposit" data-id="' + esc(id) + '">＋ Geld</button><button class="btn" data-act="withdraw" data-id="' + esc(id) + '">− Geld</button></div></div>' +
        '<div class="grid3"><div class="stat"><div class="v small">' + U.money(w.cars) + '</div><div class="l">Autos</div></div><div class="stat"><div class="v small">' + U.money(w.land) + '</div><div class="l">Land</div></div><div class="stat"><div class="v small">' + U.money(w.total) + '</div><div class="l">Gesamtvermögen</div></div></div>' +
        '<div class="row" style="margin:12px 0"><span class="small muted grow">Startkapital: ' + U.money(p.startCapital) + '</span>' + (isActive ? '<span class="badge">✓ aktiver Spieler</span>' : '<button class="btn sm" data-act="makeActive" data-id="' + esc(id) + '">Als aktiv setzen</button>') + '</div>' +
        '<div class="seg">' + [['cars', 'Autos ' + cars.length], ['land', 'Besitz ' + lands.length], ['shop', 'Shop ' + prods.length], ['work', 'Arbeit'], ['tx', 'Verlauf']].map(([k, l]) => '<button data-act="ptab" data-k="' + k + '" class="' + (tab === k ? 'on' : '') + '">' + l + '</button>').join('') + '</div>' + body +
        '<div class="btnrow" style="margin-top:22px"><button class="btn ghost" data-act="editPlayer" data-id="' + esc(id) + '">✏️ Bearbeiten</button><button class="btn danger" data-act="delPlayer" data-id="' + esc(id) + '">Löschen</button></div>',
      acts: {
        ptab: (t) => { UI.playerTab = t.dataset.k; UI.render(true); },
        makeActive: (t) => { UI.setActive(t.dataset.id); UI.toast('Aktiver Spieler gesetzt'); }
      }
    };
  };
  A.editPlayer = (t) => {
    const p = C.player(t.dataset.id); let photoId = p.photoId;
    const s = UI.sheet('<h2>Profil bearbeiten</h2>' + playerForm(p) + '<div class="err"></div><button class="btn pri block" data-act="save">Speichern</button>', {
      acts: {
        photo: async () => { const f = await UI.pickPhoto(false); if (!f) return; const r = await U.compressImage(f, 400, 0.75); photoId = await C.savePhoto(r.blob); U.$('[data-ph]', s.el).textContent = 'Neues Foto ✓'; U.$('[data-act=nophoto]', s.el).hidden = false; },
        nophoto: () => { photoId = null; U.$('[data-ph]', s.el).textContent = 'Foto entfernt'; },
        save: (b) => UI.once(b, () => UI.tryForm(s.el, () => { C.updatePlayer(p.id, { name: U.$('[name=name]', s.el).value, avatar: UI.pickVal(s.el, 'avatar'), color: UI.pickVal(s.el, 'color'), photoId }); s.close(); UI.toast('Gespeichert'); }))
      }
    });
  };
  A.delPlayer = async (t) => {
    const p = C.player(t.dataset.id);
    const ok = await UI.confirm({ title: p.name + ' löschen?', html: '<p class="muted">Autos und Gebiete werden besitzerlos, Shop-Angebote, Arbeitsverträge und eigene Auktionen werden beendet, das Guthaben verfällt. Der Verlauf bleibt erhalten. Vorher wird ein Sicherungspunkt erstellt.</p>', ok: 'Endgültig löschen', danger: true, requireText: p.name });
    if (!ok) return;
    await C.snapshot('Vor Löschen von ' + p.name);
    if (UI.run(() => C.deletePlayer(p.id), p.name + ' gelöscht')) UI.go('players');
  };

  /* Überweisen */
  A.transfer = (t, e, presetFrom) => {
    const from = (t && t.dataset.from) || presetFrom || null;
    const key = U.uid('k');
    const s = UI.sheet('<h2>Überweisen</h2>' +
      (from ? '' : '<label class="f"><span>Von</span></label>' + UI.playerChips('from', null, { balance: true, companies: 'act' }) + '<div style="height:12px"></div>') +
      UI.amountField('amount', null, 'Betrag') +
      '<label class="f"><span>An</span></label>' + UI.playerChips('to', null, { exclude: from ? [from] : [], companies: true }) +
      '<label class="f" style="margin-top:12px"><span>Verwendungszweck (optional)</span><input class="in" name="note" maxlength="80" autocomplete="off"></label>' +
      '<div class="summary small" data-sum></div><div class="err"></div>' +
      '<button class="btn pri block" data-act="ok" style="margin-top:10px">Überweisung bestätigen</button>', {
      acts: {
        ok: (b) => UI.once(b, () => UI.tryForm(s.el, () => {
          const f = from || UI.pickVal(s.el, 'from'), to = UI.pickVal(s.el, 'to');
          if (!f) C.GameError && (() => { throw new C.GameError('Bitte den Absender wählen.'); })();
          if (!to) throw new C.GameError('Bitte einen Empfänger wählen.');
          const tx = C.transfer(f, to, U.$('[name=amount]', s.el).value, U.$('[name=note]', s.el).value.trim(), key);
          s.close();
          UI.toast(U.money(tx.money[0].amount) + ' an ' + C.playerName(to) + ' überwiesen', { action: 'Rückgängig', onAction: () => UI.run(() => C.reverse(tx.id), 'Überweisung storniert') });
        }))
      },
      onPick: () => sum(),
      mount: (el) => { U.$('[name=amount]', el).addEventListener('input', sum); sum(); }
    });
    function sum() {
      const f = from || UI.pickVal(s.el, 'from'), to = UI.pickVal(s.el, 'to'), a = U.parseAmount(U.$('[name=amount]', s.el).value);
      const fp = f && C.player(f);
      let txt = fp ? 'Guthaben ' + esc(fp.name) + ': <b>' + U.money(fp.balance) + '</b>' : 'Absender wählen';
      if (fp && Number.isFinite(a) && a > 0) txt += a > fp.balance ? ' · <span class="neg">reicht nicht</span>' : ' · danach ' + U.money(fp.balance - a);
      if (to) txt += '<br>Empfänger: <b>' + esc(C.playerName(to)) + '</b>';
      U.$('[data-sum]', s.el).innerHTML = txt;
    }
  };
  const moneySheet = (pid, kind) => {
    const p = C.player(pid), key = U.uid('k');
    const s = UI.sheet('<h2>' + (kind === 'deposit' ? 'Geld hinzufügen' : 'Geld abziehen') + '</h2><p class="muted small">' + esc(p.name) + ' · aktuell ' + U.money(p.balance) + '</p>' +
      UI.amountField('amount', null, 'Betrag') +
      (kind === 'deposit' ? '<p class="small muted" style="margin:0 0 8px">Kommt aus der Weltbank (Reserve: <b>' + U.money(C.state.bank.balance) + '</b>).</p><label class="switch"><span>Stattdessen neues Geld erzeugen (Finanzspritze)</span><input type="checkbox" name="mint"></label>' : '<p class="small muted" style="margin:0 0 8px">Das Geld geht an die Weltbank, es wird nicht gelöscht.</p>') +
      '<label class="f"><span>Grund (optional)</span><input class="in" name="note" maxlength="80" autocomplete="off"></label><div class="err"></div>' +
      '<button class="btn pri block" data-act="ok">' + (kind === 'deposit' ? 'Hinzufügen' : 'Abziehen') + '</button>', {
      acts: {
        ok: async (b) => {
          const mint = kind === 'deposit' && U.$('[name=mint]', s.el).checked;
          if (mint && !(await UI.confirm({ title: 'Neues Geld erzeugen?', text: 'Dadurch kommt zusätzliches Geld ins Spiel. Die Buchung wird im Verlauf als „Neues Geld“ markiert.', ok: 'Ja, erzeugen' }))) return;
          UI.once(b, () => UI.tryForm(s.el, () => {
          const tx = kind === 'deposit' ? C.deposit(pid, U.$('[name=amount]', s.el).value, U.$('[name=note]', s.el).value.trim(), key, mint) : C.withdraw(pid, U.$('[name=amount]', s.el).value, U.$('[name=note]', s.el).value.trim(), key);
          s.close(); UI.toast((kind === 'deposit' ? '+' : '−') + U.money(tx.money[0].amount), { action: 'Rückgängig', onAction: () => UI.run(() => C.reverse(tx.id), 'Storniert') });
        }));
        }
      }
    });
  };
  A.deposit = (t) => moneySheet(t.dataset.id, 'deposit');
  A.withdraw = (t) => moneySheet(t.dataset.id, 'withdraw');

  A.txDetail = (t) => {
    const tx = C.state.tx.find((x) => x.id === t.dataset.id); if (!tx) return;
    const rev = tx.reversedBy && C.state.tx.find((x) => x.id === tx.reversedBy);
    const s = UI.sheet('<h2>' + esc(tx.title || C.TX_TYPES[tx.type]) + '</h2>' +
      '<div class="summary">' +
      '<div class="line"><span class="muted">Art</span><b>' + esc(C.TX_TYPES[tx.type] || tx.type) + '</b></div>' +
      '<div class="line"><span class="muted">Zeit</span><b>' + U.dateLong(tx.ts) + '</b></div>' +
      (tx.note ? '<div class="line"><span class="muted">Zweck</span><b>' + esc(tx.note) + '</b></div>' : '') +
      tx.money.map((m) => '<div class="line"><span>💶 ' + esc(C.playerName(m.from)) + ' → ' + esc(C.playerName(m.to)) + '</span><b>' + U.money(m.amount) + '</b></div>').join('') +
      tx.cars.map((c) => '<div class="line"><span>🚗 ' + esc(c.name) + '</span><b>' + esc(C.playerName(c.from)) + ' → ' + esc(C.playerName(c.to)) + '</b></div>').join('') +
      tx.lands.map((l) => '<div class="line"><span>🏝️ ' + esc(l.name) + '</span><b>' + esc(C.playerName(l.from)) + ' → ' + esc(C.playerName(l.to)) + '</b></div>').join('') +
      (tx.reversalOf ? '<div class="line"><span class="muted">Storniert eine frühere Buchung</span></div>' : '') +
      (rev ? '<div class="line"><span class="muted">Storniert am</span><b>' + U.dateLong(rev.ts) + '</b></div>' : '') +
      '</div><div class="err"></div>' +
      (C.canReverse(tx) ? '<p class="small muted">Stornieren bucht alles nachvollziehbar zurück (Geld, Autos, Gebiete). Die Originalbuchung bleibt im Verlauf sichtbar.</p><button class="btn danger block" data-act="rev">Buchung stornieren</button>' : '') +
      '<button class="btn ghost block" style="margin-top:10px" data-act="close">Schließen</button>', {
      acts: { rev: (b) => UI.once(b, () => UI.tryForm(s.el, () => { C.reverse(tx.id, 'rev-' + tx.id); s.close(); UI.toast('Buchung storniert'); })) }
    });
  };

  /* =================== Garage =================== */
  V.cars = () => {
    const f = UI.carFilter || { q: '', owner: '', rarity: '' };
    let cars = C.state.cars.slice();
    if (f.q) { const q = f.q.toLowerCase(); cars = cars.filter((c) => c.name.toLowerCase().includes(q) || c.id.toLowerCase().includes(q) || ((C.power(c.powerId) || {}).name || '').toLowerCase().includes(q)); }
    if (f.owner) cars = cars.filter((c) => (f.owner === 'none' ? !c.ownerId : c.ownerId === f.owner));
    if (f.rarity) cars = cars.filter((c) => c.rarity === f.rarity);
    return {
      title: 'Garage',
      html: '<input class="in" type="search" placeholder="🔍 Name, ID oder Superkraft suchen" data-q value="' + esc(f.q) + '">' +
        '<div class="row" style="margin:10px 0 14px"><select class="in" data-f="owner"><option value="">Alle Besitzer</option><option value="none"' + (f.owner === 'none' ? ' selected' : '') + '>Ohne Besitzer</option>' + C.players().map((p) => '<option value="' + esc(p.id) + '"' + (f.owner === p.id ? ' selected' : '') + '>' + esc(p.name) + '</option>').join('') + '</select>' +
        '<select class="in" data-f="rarity"><option value="">Alle Seltenheiten</option>' + C.state.settings.rarities.map((r) => '<option value="' + r.key + '"' + (f.rarity === r.key ? ' selected' : '') + '>' + esc(r.name) + '</option>').join('') + '</select></div>' +
        (cars.length ? '<div class="cars">' + cars.map(UI.carCard).join('') + '</div>' : UI.empty('🚗', C.state.cars.length ? 'Keine Treffer.' : 'Noch keine Autos registriert.', '<button class="btn pri" data-go="scan">📸 Erstes Auto scannen</button>')) +
        '<button class="fab" data-go="scan" aria-label="Auto scannen">📸</button>',
      mount: (el) => {
        const q = U.$('[data-q]', el);
        q.addEventListener('input', U.debounce(() => { UI.carFilter = Object.assign({}, f, { q: q.value }); UI.render(true); setTimeout(() => { const n = U.$('[data-q]'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 0); }, 250));
        U.$$('[data-f]', el).forEach((s) => s.addEventListener('change', () => { UI.carFilter = Object.assign({}, f, { [s.dataset.f]: s.value }); UI.render(true); }));
      }
    };
  };

  /* Fahrzeugscanner */
  let scan = null; // {blob, url, draft}
  V.scan = () => {
    const ap = UI.activePlayer();
    if (!scan || !scan.draft) {
      return {
        title: 'Auto scannen', parent: 'cars',
        html: '<div class="card center"><div style="font-size:56px">📸</div><h2>Spielzeugauto fotografieren</h2><p class="muted">Das Foto dient nur zum Wiedererkennen. Name, Superkraft, Seltenheit und Preis werden zufällig erzeugt.</p>' +
          '<div class="stack"><button class="btn pri block" data-act="shoot" data-cam="1">📷 Kamera öffnen</button><button class="btn block" data-act="shoot">🖼️ Aus Galerie wählen</button><button class="btn ghost block" data-act="nophoto">Ohne Foto erzeugen</button></div></div>',
        acts: {
          shoot: async (t) => {
            const f = await UI.pickPhoto(!!t.dataset.cam); if (!f) return;
            UI.toast('Foto wird komprimiert …');
            const r = await UI.runAsync(() => U.compressImage(f, 900, 0.72)); if (!r) return;
            scan = { blob: r.blob, url: URL.createObjectURL(r.blob), draft: Object.assign(C.rollCar(), { ownerId: ap ? ap.id : null }), size: r.blob.size };
            UI.render();
          },
          nophoto: () => { scan = { draft: Object.assign(C.rollCar(), { ownerId: ap ? ap.id : null }) }; UI.render(); }
        }
      };
    }
    const d = scan.draft, pw = C.power(d.powerId), r = C.rarity(d.rarity);
    return {
      title: 'Neues Fahrzeug', parent: 'cars',
      html: '<div class="hero" style="--rc:' + r.color + '">' + (scan.url ? '<img src="' + scan.url + '" alt="">' : '🚗') + '<div class="over"><div class="row">' + UI.rarityBadge(d.rarity) + '<span class="badge">' + esc(d.code) + '</span><span class="badge">100 %</span></div><h2 style="margin-top:6px">' + esc(d.name) + '</h2></div></div>' +
        (scan.size ? '<p class="small muted center">Foto komprimiert auf ' + Math.round(scan.size / 1024) + ' KB</p>' : '') +
        '<div class="card"><div class="power"><div class="pi">' + esc(pw ? pw.icon : '❔') + '</div><div class="grow"><b>' + esc(pw ? pw.name : '–') + '</b> <span class="stars">' + UI.stars(d.strength) + '</span><div class="small muted">' + esc(pw ? pw.desc : '') + '</div><div class="small" style="margin-top:6px">📜 ' + esc(pw ? pw.rules : '') + '</div></div></div>' +
        '<div class="divider"></div><div class="row"><span class="grow muted">Fahrzeugpreis' + (C.inflation().factor > 1 ? '<br><span class="small">inkl. Preisfaktor ×' + String(C.inflation().factor).replace('.', ',') + '</span>' : '') + '</span><b style="font-size:20px">' + U.money(d.price) + '</b></div></div>' +
        '<div class="chips" style="margin-bottom:14px"><button data-act="reroll" data-k="all">🎲 Alles neu</button><button data-act="reroll" data-k="name">🎲 Name</button><button data-act="reroll" data-k="power">🎲 Superkraft</button><button data-act="reroll" data-k="rarity">🎲 Seltenheit</button></div>' +
        '<div class="card"><label class="f"><span>Name (änderbar)</span><input class="in" name="cname" value="' + esc(d.name) + '" maxlength="40"></label>' +
        '<label class="f"><span>Besitzer</span></label>' + UI.playerChips('owner', d.ownerId, { bank: '🏪 Händler' }) +
        '<label class="switch" style="margin-top:8px"><span>Besitzer kauft das Auto von der Bank<br><span class="small muted">Preis wird vom Konto abgezogen</span></span><input type="checkbox" name="buy"' + (d.buy ? ' checked' : '') + '></label>' +
        '<div class="err"></div><button class="btn pri block" data-act="saveCar">✓ Fahrzeug speichern</button><button class="btn ghost block" style="margin-top:10px" data-act="discard">Verwerfen</button></div>',
      mount: (el) => {
        UI.bindPicks(el, (n, v) => { if (n === 'owner') d.ownerId = v || null; });
        U.$('[name=cname]', el).addEventListener('input', (e) => { d.name = e.target.value; });
        U.$('[name=buy]', el).addEventListener('change', (e) => { d.buy = e.target.checked; });
      },
      acts: {
        reroll: (t) => {
          const k = t.dataset.k;
          if (k === 'all') { const n = C.rollCar(); Object.assign(d, n, { code: d.code }); }
          if (k === 'name') d.name = C.generateName();
          if (k === 'power') { d.powerId = C.rollPower(d.rarity); d.strength = C.calcStrength(d.rarity, d.powerId); d.price = C.calcPrice(d.rarity, d.strength); }
          if (k === 'rarity') { d.rarity = C.rollRarity(); d.powerId = C.rollPower(d.rarity); d.strength = C.calcStrength(d.rarity, d.powerId); d.price = C.calcPrice(d.rarity, d.strength); }
          UI.render(true);
        },
        saveCar: (b) => UI.once(b, () => {
          const el = U.$('main');
          (async () => {
            try {
              const photoId = scan.blob ? await C.savePhoto(scan.blob) : null;
              const car = C.addCar(Object.assign({}, d, { photoId }), { buyFromBank: d.buy && !!d.ownerId, key: 'scan-' + d.code });
              if (scan.url) URL.revokeObjectURL(scan.url);
              scan = null; UI.toast(car.name + ' gespeichert'); UI.go('car', car.id);
            } catch (e) { UI.formErr(el, e.message); b.disabled = false; delete b.dataset.busy; }
          })();
          return true;
        }),
        discard: () => { if (scan && scan.url) URL.revokeObjectURL(scan.url); scan = null; UI.render(); }
      }
    };
  };

  /* Fahrzeugdetails */
  V.car = (id) => {
    const c = C.car(id);
    if (!c) return { title: 'Fahrzeug', html: UI.empty('❔', 'Fahrzeug nicht gefunden.') };
    const pw = C.power(c.powerId), r = C.rarity(c.rarity), lock = C.carLock(id);
    const owner = c.ownerId ? C.player(c.ownerId) : null;
    return {
      title: c.name, parent: 'cars',
      html: '<div class="hero" style="--rc:' + r.color + '">' + (c.photoId ? '<img data-photo="' + esc(c.photoId) + '" alt="">' : '🚗') + '<div class="over"><div class="row wrap">' + UI.rarityBadge(c.rarity) + '<span class="badge">' + esc(c.id) + '</span>' + (lock ? '<span class="badge">' + (lock.type === 'auction' ? '🔨 in Auktion' : '🏷️ im Laden') + '</span>' : '') + '</div><h2 style="margin-top:6px">' + esc(c.name) + '</h2></div></div>' +
        '<div class="kv"><div><b style="color:' + UI.condColor(c.condition) + '">' + c.condition + ' %</b><span>Zustand</span></div><div><b>' + c.strength + '</b><span>Stärke</span></div><div><b>' + c.armor + '</b><span>Panzerung</span></div><div><b>' + c.speed + '</b><span>Tempo</span></div></div>' +
        '<div class="card" style="margin-top:12px"><div class="row"><span class="grow muted">Besitzer</span>' + (owner ? '<button class="btn sm ghost" data-go="player-' + esc(owner.id) + '">' + UI.avatar(owner, 'sm') + ' ' + esc(owner.name) + '</button>' : '<b>🏪 Autohändler</b>') + '</div><div class="divider"></div><div class="row"><span class="grow muted">Fahrzeugwert</span><b style="font-size:20px">' + U.money(c.price) + '</b></div></div>' +
        '<div class="card"><div class="power"><div class="pi">' + esc(pw ? pw.icon : '❔') + '</div><div class="grow"><b>' + esc(pw ? pw.name : 'Unbekannt') + '</b><div class="stars">' + UI.stars(c.strength) + '</div><div class="small muted">' + esc(pw ? pw.desc : '') + '</div><div class="small" style="margin-top:6px">📜 ' + esc(pw ? pw.rules.replace(/\bS\b/g, String(c.strength)) : '') + '</div></div></div>' +
        (c.abilities.length ? '<div class="divider"></div><div class="small muted" style="margin-bottom:6px">Zusatzfähigkeiten</div>' + c.abilities.map((a) => { const x = C.power(a); return x ? '<div class="power" style="margin-bottom:8px"><div class="pi" style="width:36px;height:36px;font-size:19px">' + esc(x.icon) + '</div><div><b>' + esc(x.name) + '</b><div class="small muted">' + esc(x.rules.replace(/\bS\b/g, String(c.strength))) + '</div></div></div>' : ''; }).join('') : '') + '</div>' +
        (c.notes ? '<div class="card small"><b>Notizen</b><p style="margin:4px 0 0;white-space:pre-wrap">' + esc(c.notes) + '</p></div>' : '') +
        '<div class="grid2"><button class="btn" data-act="workshop">🔧 Werkstatt</button><button class="btn" data-act="editCar">✏️ Bearbeiten</button>' +
        (lock ? (lock.type === 'auction' ? '<button class="btn" data-go="auction-' + esc(lock.id) + '">🔨 Zur Auktion</button>' : '<button class="btn" data-act="editListing" data-id="' + esc(lock.id) + '">🏷️ Angebot</button>')
          : '<button class="btn" data-act="sellCar"' + (c.ownerId ? '' : ' disabled') + '>🏷️ Im Shop anbieten</button><button class="btn" data-act="auctionCar"' + (c.ownerId ? '' : ' disabled') + '>🔨 Versteigern</button>') +
        '<button class="btn" data-act="tradeCar"' + (c.ownerId && !lock ? '' : ' disabled') + '>🤝 Handeln</button><button class="btn" data-act="ownerCar"' + (lock ? ' disabled' : '') + '>👤 Besitzer ändern</button></div>' +
        (c.ownerId && !lock ? '<button class="btn block" style="margin-top:10px" data-act="sellDealer">🏪 An Händler verkaufen · ' + U.money(C.buybackPrice(c)) + '</button>' : '') +
        '<div class="sec"><h2>Verlauf</h2></div><div class="list">' + c.log.slice(0, 30).map((l) => '<div class="item"><div class="mid"><div class="small">' + esc(l.text) + '</div><div class="s">' + esc(U.dateLong(l.ts)) + '</div></div></div>').join('') + '</div>' +
        '<button class="btn danger block" style="margin-top:18px" data-act="delCar">Fahrzeug löschen</button>',
      acts: {
        sellDealer: async (b) => {
          const car = C.car(id), price = C.buybackPrice(car), bank = C.state.bank.balance;
          if (bank < price) return UI.toast('Die Weltbank hat nur ' + U.money(bank) + '. Ankauf nicht möglich.', { bad: true, ms: 5000 });
          const ok = await UI.confirm({ title: car.name + ' an den Händler verkaufen?', html: '<div class="summary"><div class="line"><span>Fahrzeugwert</span><b>' + U.money(car.price) + '</b></div><div class="line"><span>Zustand</span><b>' + car.condition + ' %</b></div><div class="line"><span>Ankaufsfaktor</span><b>' + C.state.settings.buybackPct + ' %</b></div><div class="line"><span>' + esc(C.playerName(car.ownerId)) + ' erhält</span><b class="pos">' + U.money(price) + '</b></div></div><p class="small muted">Das Geld kommt aus der Weltbank. Das Auto geht an den Händler und kann wieder angeboten werden. Seltenheit, Superkraft und Verbesserungen stecken im Fahrzeugwert.</p>', ok: 'Verkaufen' });
          if (!ok) return;
          const tx = UI.run(() => C.sellToDealer(id, U.uid('k')));
          if (tx) UI.toast('Verkauft für ' + U.money(price), { action: 'Rückgängig', onAction: () => UI.run(() => C.reverse(tx.id), 'Storniert') });
        },
        workshop: () => workshopSheet(id),
        editCar: () => editCarSheet(id),
        sellCar: () => A.newListing(null, null, id),
        auctionCar: () => A.newAuction(null, null, id),
        tradeCar: () => { UI.tradeDraft = { a: c.ownerId, b: null, aCars: [id], bCars: [], aMoney: '', bMoney: '', note: '' }; UI.marketTab = 'trade'; UI.go('market'); },
        ownerCar: () => {
          const key = U.uid('k');
          const s = UI.sheet('<h2>Besitzer ändern</h2><p class="small muted">Direkte Übergabe durch den Spielleiter, ohne Geld. Für Verkäufe bitte Shop, Handel oder Auktion nutzen.</p>' + UI.playerChips('o', c.ownerId, { bank: '🏪 Händler' }) + '<div class="err"></div><button class="btn pri block" style="margin-top:14px" data-act="ok">Übernehmen</button>', {
            acts: { ok: (b) => UI.once(b, () => UI.tryForm(s.el, () => { const o = UI.pickVal(s.el, 'o'); if ((o || null) === (c.ownerId || null)) throw new C.GameError('Keine Änderung.'); C.setCarOwner(id, o, key); s.close(); UI.toast('Besitzer geändert'); })) }
          });
        },
        delCar: async () => {
          const ok = await UI.confirm({ title: c.name + ' löschen?', text: 'Das Fahrzeug wird aus dem Spiel entfernt. Der Buchungsverlauf bleibt erhalten.', ok: 'Löschen', danger: true });
          if (ok && UI.run(() => C.deleteCar(id), 'Fahrzeug gelöscht')) UI.go('cars');
        }
      }
    };
  };
  function editCarSheet(id) {
    const c = C.car(id); let photoId = c.photoId;
    const s = UI.sheet('<h2>Fahrzeug bearbeiten</h2>' +
      '<label class="f"><span>Name</span><input class="in" name="name" value="' + esc(c.name) + '" maxlength="40"></label>' +
      '<label class="f"><span>Seltenheit</span><select class="in" name="rarity">' + C.state.settings.rarities.map((r) => '<option value="' + r.key + '"' + (r.key === c.rarity ? ' selected' : '') + '>' + esc(r.name) + '</option>').join('') + '</select></label>' +
      '<label class="f"><span>Superkraft</span><select class="in" name="power">' + C.state.powers.map((p) => '<option value="' + esc(p.id) + '"' + (p.id === c.powerId ? ' selected' : '') + '>' + esc(p.icon + ' ' + p.name) + '</option>').join('') + '</select></label>' +
      '<div class="grid2"><label class="f"><span>Stärke (1–10)</span><input class="in" name="strength" type="number" min="1" max="10" value="' + c.strength + '"></label><label class="f"><span>Zustand (%)</span><input class="in" name="condition" type="number" min="0" max="100" value="' + c.condition + '"></label>' +
      '<label class="f"><span>Panzerung</span><input class="in" name="armor" type="number" min="0" max="20" value="' + c.armor + '"></label><label class="f"><span>Tempo</span><input class="in" name="speed" type="number" min="0" max="20" value="' + c.speed + '"></label></div>' +
      UI.amountField('price', c.price, 'Fahrzeugwert', false) +
      '<label class="f"><span>Notizen</span><textarea class="in" name="notes">' + esc(c.notes) + '</textarea></label>' +
      '<div class="row" style="margin-bottom:14px"><button class="btn sm" data-act="photo">📷 Foto ersetzen</button><span class="small muted" data-ph></span></div>' +
      '<div class="err"></div><button class="btn pri block" data-act="save">Speichern</button>', {
      acts: {
        photo: async () => { const f = await UI.pickPhoto(false); if (!f) return; const r = await U.compressImage(f, 900, 0.72); photoId = await C.savePhoto(r.blob); U.$('[data-ph]', s.el).textContent = 'Neues Foto ✓'; },
        save: (b) => UI.once(b, () => UI.tryForm(s.el, () => {
          const g = (n) => U.$('[name=' + n + ']', s.el).value;
          C.updateCar(id, { name: g('name'), rarity: g('rarity'), powerId: g('power'), strength: g('strength'), condition: g('condition'), armor: g('armor'), speed: g('speed'), price: g('price'), notes: g('notes'), photoId });
          s.close(); UI.toast('Gespeichert');
        }))
      }
    });
  }
  function workshopSheet(id) {
    const s = UI.sheet('<h2>🔧 Werkstatt</h2><div data-w></div>', {
      acts: {
        dmg: () => { const v = Number(U.$('[name=dmg]', s.el).value); if (UI.run(() => C.damageCar(id, v), 'Schaden eingetragen')) draw(); },
        rep: (b) => { const v = Number(U.$('[name=rep]', s.el).value), free = U.$('[name=free]', s.el).checked; if (UI.run(() => C.repairCar(id, v, free, U.uid('k')), 'Repariert')) draw(); },
        up: (b) => { const free = U.$('[name=free]', s.el).checked; const r = UI.run(() => C.upgradeCar(id, b.dataset.k, free, U.uid('k'))); if (r) { UI.toast(typeof r === 'string' ? 'Neue Fähigkeit: ' + C.power(r).name : 'Verbessert!'); draw(); } }
      }
    });
    function draw() {
      const c = C.car(id), missing = 100 - c.condition;
      const owner = c.ownerId ? C.player(c.ownerId) : null;
      U.$('[data-w]', s.el).innerHTML =
        '<div class="row" style="margin-bottom:6px"><b class="grow">' + esc(c.name) + '</b><span>Zustand <b style="color:' + UI.condColor(c.condition) + '">' + c.condition + ' %</b></span></div>' +
        '<div class="cond" style="height:8px;margin-bottom:12px"><i style="width:' + c.condition + '%;background:' + UI.condColor(c.condition) + '"></i></div>' +
        '<p class="small muted">Zahlt: ' + (owner ? esc(owner.name) + ' (' + U.money(owner.balance) + ')' : 'niemand – nur kostenlos möglich') + '</p>' +
        '<label class="switch"><span>Kostenlos (Spielleiter-Entscheidung)</span><input type="checkbox" name="free"' + (owner ? '' : ' checked') + '></label>' +
        '<div class="card"><b>Schaden hinzufügen</b><div class="row"><input type="range" name="dmg" min="1" max="100" value="10" class="grow"><b data-o="dmg" style="width:52px;text-align:right">10 %</b></div><button class="btn danger block" data-act="dmg"' + (c.condition <= 0 ? ' disabled' : '') + '>Schaden eintragen</button></div>' +
        '<div class="card"><b>Reparieren</b>' + (missing > 0 ? '<div class="row"><input type="range" name="rep" min="1" max="' + missing + '" value="' + missing + '" class="grow"><b data-o="rep" style="width:52px;text-align:right">+' + missing + ' %</b></div><p class="small muted" data-cost>Kosten: ' + U.money(C.repairCost(c, missing)) + '</p><button class="btn pri block" data-act="rep">Reparieren</button>' : '<p class="small muted">Das Fahrzeug ist in perfektem Zustand.</p>') + '</div>' +
        '<div class="card"><b>Verbesserungen</b>' + ['armor', 'speed', 'power', 'ability'].map((k) => {
          const info = C.upgradeInfo(c, k);
          return '<div class="row" style="padding:8px 0;border-bottom:1px solid rgba(255,255,255,.05)"><div class="grow"><div style="font-weight:650">' + esc(C.UPGRADE_NAMES[k]) + '</div><div class="small muted">Stufe ' + info.level + ' / ' + info.max + (info.maxed ? '' : ' · ' + U.money(info.cost)) + '</div></div><button class="btn sm pri" data-act="up" data-k="' + k + '"' + (info.maxed ? ' disabled' : '') + '>' + (info.maxed ? 'Max.' : 'Kaufen') + '</button></div>';
        }).join('') + '<p class="small muted">Verbesserungen erhöhen den Fahrzeugwert um ' + C.state.settings.upgradeValuePct + ' % der Kosten. Zusatzfähigkeiten werden zufällig gezogen.</p></div>';
      const dmg = U.$('[name=dmg]', s.el); dmg.addEventListener('input', () => { U.$('[data-o=dmg]', s.el).textContent = dmg.value + ' %'; });
      const rep = U.$('[name=rep]', s.el);
      if (rep) rep.addEventListener('input', () => { U.$('[data-o=rep]', s.el).textContent = '+' + rep.value + ' %'; U.$('[data-cost]', s.el).textContent = 'Kosten: ' + U.money(C.repairCost(C.car(id), Number(rep.value))); });
    }
    draw();
  }

  /* =================== Markt: Handel, Auktionen (Händler & Shops in views2.js) =================== */
  V._marketV1 = () => {
    const tab = UI.marketTab;
    return { body: tab === 'trade' ? tradeBody() : tab === 'auctions' ? auctionsBody() : '', acts: tradeActs, mount: (el) => { if (tab === 'trade') tradeMount(el); } };
  };

  /* Handel */
  function tradeBody() {
    const ps = C.players();
    if (ps.length < 2) return UI.empty('🤝', 'Für einen Handel braucht es mindestens 2 Spieler.');
    const d = UI.tradeDraft = UI.tradeDraft || { a: (UI.activePlayer() || {}).id || null, b: null, aCars: [], bCars: [], aMoney: '', bMoney: '', note: '' };
    const isClient = AV.Online && AV.Online.mode === 'client';
    if (isClient && UI.activePlayer() && d.a !== UI.activePlayer().id) { d.a = UI.activePlayer().id; d.aCars = []; if (d.b === d.a) d.b = null; }
    const side = (who) => {
      const pid = d[who], other = d[who === 'a' ? 'b' : 'a'];
      const cars = pid ? C.state.cars.filter((c) => c.ownerId === pid) : [];
      const sel = d[who + 'Cars'];
      return '<div class="card"><div class="small muted" style="margin-bottom:8px">' + (who === 'a' ? 'Spieler 1 gibt' : 'Spieler 2 gibt') + '</div>' +
        '<div class="chips" style="margin-bottom:12px">' + ps.map((p) => '<button data-act="tpick" data-w="' + who + '" data-id="' + esc(p.id) + '" class="' + (pid === p.id ? 'on' : '') + '"' + (other === p.id || (isClient && who === 'a' && p.id !== d.a) ? ' disabled' : '') + '>' + esc(p.avatar + ' ' + p.name) + '</button>').join('') + '</div>' +
        (pid ? (cars.length ? '<div class="small muted" style="margin-bottom:6px">Autos antippen zum Auswählen</div><div class="chips" style="margin-bottom:12px">' + cars.map((c) => { const lock = C.carLock(c.id); return '<button data-act="tcar" data-w="' + who + '" data-id="' + esc(c.id) + '" class="' + (sel.includes(c.id) ? 'on' : '') + '"' + (lock ? ' disabled title="gesperrt"' : '') + '>' + esc((C.power(c.powerId) || {}).icon || '🚗') + ' ' + esc(c.name) + (lock ? ' 🔒' : '') + '</button>'; }).join('') + '</div>' : '<p class="small muted">Keine Autos.</p>') +
          '<label class="f" style="margin:0"><span>+ Geld (optional)' + (C.player(pid).hidden ? '' : ' · Guthaben ' + U.money(C.player(pid).balance)) + '</span><input class="in" data-tm="' + who + '" inputmode="numeric" placeholder="0 €" value="' + esc(d[who + 'Money']) + '"></label>' : '') + '</div>';
    };
    return UI.offersBlock() + '<p class="small muted" style="margin-top:0">' + (isClient ? 'Dein Angebot geht an den anderen Spieler. Gebucht wird erst, wenn er oder sie zustimmt. ' : '') + 'Auto gegen Geld, Auto gegen Auto, mehrere Autos oder kostenlose Übergabe. Änderungen passieren erst nach Bestätigung.</p>' +
      side('a') + '<div class="center" style="font-size:26px;margin:-4px 0 8px">⇅</div>' + side('b') +
      '<label class="f"><span>Notiz (optional)</span><input class="in" data-tnote maxlength="80" value="' + esc(d.note) + '"></label>' +
      '<div class="btnrow"><button class="btn ghost" data-act="treset">Zurücksetzen</button><button class="btn pri" data-act="tsum">Zusammenfassung</button></div>';
  }
  const tradeActs = {
    tpick: (t) => { const d = UI.tradeDraft, w = t.dataset.w; if (d[w] !== t.dataset.id) { d[w] = t.dataset.id; d[w + 'Cars'] = []; d[w + 'Money'] = ''; } UI.render(true); },
    tcar: (t) => { const d = UI.tradeDraft, arr = d[t.dataset.w + 'Cars'], i = arr.indexOf(t.dataset.id); if (i >= 0) arr.splice(i, 1); else arr.push(t.dataset.id); UI.render(true); },
    treset: () => { UI.tradeDraft = null; UI.render(); },
    tsum: () => {
      const d = UI.tradeDraft;
      if (!d.a || !d.b) return UI.toast('Bitte beide Spieler wählen.', { bad: true });
      const am = d.aMoney ? U.parseAmount(d.aMoney) : 0, bm = d.bMoney ? U.parseAmount(d.bMoney) : 0;
      if (!Number.isFinite(am) || !Number.isFinite(bm) || am < 0 || bm < 0) return UI.toast('Geldbetrag ist ungültig.', { bad: true });
      const key = U.uid('k');
      const list = (cars, money) => (cars.map((id) => '<div class="line"><span>🚗 ' + esc(C.car(id).name) + '</span><span class="muted">' + U.money(C.car(id).price) + '</span></div>').join('') + (money ? '<div class="line"><span>💶 Geld</span><b>' + U.money(money) + '</b></div>' : '')) || '<div class="line muted">nichts</div>';
      const s = UI.sheet('<h2>Handel prüfen</h2>' +
        '<div class="summary"><b>' + esc(C.playerName(d.a)) + ' gibt:</b>' + list(d.aCars, am) + '</div><div class="center" style="margin:6px">⇅</div>' +
        '<div class="summary"><b>' + esc(C.playerName(d.b)) + ' gibt:</b>' + list(d.bCars, bm) + '</div>' +
        (!d.aCars.length && !d.bCars.length ? '' : (!am && !bm && (!d.aCars.length || !d.bCars.length) ? '<p class="small muted">Das ist eine kostenlose Übergabe.</p>' : '')) +
        '<div class="err"></div><button class="btn pri block" style="margin-top:12px" data-act="ok">Handel bestätigen</button><button class="btn ghost block" style="margin-top:8px" data-act="close">Zurück</button>', {
        acts: { ok: (b) => UI.once(b, () => UI.tryForm(s.el, () => { const tx = C.trade({ a: d.a, b: d.b, aCars: d.aCars, bCars: d.bCars, aMoney: am, bMoney: bm, note: d.note, key }); UI.tradeDraft = null; s.close(); if (tx && tx.isOffer) { UI.toast('Angebot an ' + C.playerName(tx.b) + ' gesendet. ' + C.playerName(tx.b) + ' muss noch zustimmen.', { ms: 5000 }); return; } UI.toast('Handel abgeschlossen', { action: 'Rückgängig', onAction: () => UI.run(() => C.reverse(tx.id), 'Handel storniert') }); })) }
      });
    }
  };
  function tradeMount(el) {
    U.$$('[data-tm]', el).forEach((i) => i.addEventListener('input', () => { UI.tradeDraft[i.dataset.tm + 'Money'] = i.value; }));
    U.$$('[data-tm]', el).forEach((i) => i.addEventListener('blur', () => { const v = U.parseAmount(i.value); if (Number.isFinite(v) && v >= 0) { i.value = v ? U.num(v) : ''; UI.tradeDraft[i.dataset.tm + 'Money'] = i.value; } }));
    const n = U.$('[data-tnote]', el); if (n) n.addEventListener('input', () => { UI.tradeDraft.note = n.value; });
  }

  /* Auktionen */
  function auctionsBody() {
    const s = C.state, open = s.auctions.filter((a) => a.status === 'open'), done = s.auctions.filter((a) => a.status !== 'open');
    const row = (a) => { const c = C.car(a.carId), hi = C.highestBid(a); const st = { open: hi ? U.money(hi.amount) : 'keine Gebote', sold: 'verkauft ' + U.money(a.finalPrice), unsold: 'nicht verkauft', cancelled: 'abgebrochen' }[a.status]; return '<button class="item" data-go="auction-' + esc(a.id) + '">' + (c ? UI.carRow(c, '<div class="r small">' + esc(st) + '</div>') : '<div class="mid">Fahrzeug gelöscht</div>') + '</button>'; };
    return '<button class="btn pri block" data-act="newAuction">＋ Neue Auktion</button>' +
      '<div class="sec"><h2>Laufend</h2></div>' + (open.length ? '<div class="list">' + open.map(row).join('') + '</div>' : UI.empty('🔨', 'Keine laufenden Auktionen.')) +
      (done.length ? '<div class="sec"><h2>Beendet</h2></div><div class="list">' + done.slice(0, 30).map(row).join('') + '</div>' : '');
  }
  A.newAuction = (t, e, carId) => {
    const ap = UI.activePlayer();
    let cars = C.state.cars.filter((c) => c.ownerId && !C.carLock(c.id) && (!carId || c.id === carId));
    if (!cars.length) return UI.toast('Keine freien Autos mit Besitzer.', { bad: true });
    if (!carId && ap) cars.sort((x, y) => (y.ownerId === ap.id) - (x.ownerId === ap.id));
    const s = UI.sheet('<h2>Neue Auktion</h2><label class="f"><span>Fahrzeug</span><select class="in" name="car">' + cars.map((c) => '<option value="' + esc(c.id) + '">' + esc(c.name + ' – ' + C.playerName(c.ownerId)) + '</option>').join('') + '</select></label>' +
      UI.amountField('start', Math.round(cars[0].price / 2 / 50) * 50, 'Startpreis', [500, 1000, 5000]) + UI.amountField('min', null, 'Mindestpreis (optional)', false) +
      '<p class="small muted">Wird der Mindestpreis nicht erreicht, bleibt das Auto beim Verkäufer.</p><div class="err"></div><button class="btn pri block" data-act="ok">Auktion starten</button>', {
      acts: { ok: (b) => UI.once(b, () => UI.tryForm(s.el, () => { const a = C.createAuction(U.$('[name=car]', s.el).value, U.$('[name=start]', s.el).value, U.$('[name=min]', s.el).value.trim()); s.close(); UI.go('auction', a.id); })) }
    });
  };
  V.auction = (id) => {
    const a = C.auction(id);
    if (!a) return { title: 'Auktion', html: UI.empty('❔', 'Auktion nicht gefunden.') };
    const c = C.car(a.carId), hi = C.highestBid(a), seller = C.player(a.sellerId);
    const open = a.status === 'open';
    const ap = UI.activePlayer();
    const bidders = C.players().filter((p) => p.id !== a.sellerId);
    const statusTxt = { sold: '✅ Verkauft an ' + C.playerName(a.winnerId) + ' für ' + U.money(a.finalPrice), unsold: '❌ Nicht verkauft' + (a.note ? ': ' + a.note : ''), cancelled: '⛔ Abgebrochen' }[a.status];
    return {
      title: 'Auktion', parent: 'market',
      html: (c ? '<div class="list" style="margin-bottom:12px"><button class="item" data-go="car-' + esc(c.id) + '">' + UI.carRow(c, '<div class="r small muted">Wert<br>' + U.money(c.price) + '</div>') + '</button></div>' : '') +
        '<div class="card hl center"><div class="small muted">' + (open ? 'Höchstgebot' : 'Ergebnis') + '</div><div class="big-money">' + (hi ? U.money(hi.amount) : '–') + '</div>' +
        (hi ? '<div class="row" style="justify-content:center;margin-top:6px">' + UI.avatar(C.player(hi.playerId), 'sm') + '<b>' + esc(C.playerName(hi.playerId)) + '</b></div>' : '<div class="muted small">Noch keine Gebote</div>') +
        '<div class="small muted" style="margin-top:10px">Verkäufer: ' + esc(seller ? seller.name : C.playerName(a.sellerId)) + ' · Start ' + U.money(a.startPrice) + (a.minPrice ? ' · Mindestpreis ' + U.money(a.minPrice) + (hi && hi.amount >= a.minPrice ? ' ✓' : ' (noch nicht erreicht)') : '') + '</div>' +
        (statusTxt ? '<div style="margin-top:10px;font-weight:700">' + esc(statusTxt) + '</div>' : '') + (a.note && a.status === 'sold' ? '<div class="small muted">' + esc(a.note) + '</div>' : '') + '</div>' +
        (open ? '<div class="card"><b>Gebot abgeben</b><label class="f" style="margin-top:10px"><span>Bieter</span></label>' + (bidders.length ? UI.playerChips('bidder', ap && ap.id !== a.sellerId ? ap.id : null, { exclude: [a.sellerId], balance: true }) : '<p class="muted small">Keine Bieter vorhanden.</p>') +
          '<div style="height:12px"></div>' + UI.amountField('bid', hi ? hi.amount + 500 : a.startPrice, 'Gebot', false) +
          '<div class="chips" style="margin:-4px 0 14px">' + [100, 500, 1000, 5000].map((v) => '<button data-act="bump" data-v="' + v + '">+' + U.num(v) + '</button>').join('') + '</div>' +
          '<div class="err"></div><button class="btn pri block" data-act="bid">🔨 Gebot abgeben</button></div>' : '') +
        '<div class="sec"><h2>Gebote (' + a.bids.length + ')</h2>' + (open && a.bids.length ? '<button class="btn sm ghost" data-act="undoBid">Letztes löschen</button>' : '') + '</div>' +
        (a.bids.length ? '<div class="list">' + a.bids.slice().reverse().map((b) => { const p = C.player(b.playerId); return '<div class="item">' + UI.avatar(p, 'sm') + '<div class="mid"><div class="t">' + esc(C.playerName(b.playerId)) + '</div><div class="s">' + esc(U.ago(b.ts)) + (p && p.balance < b.amount ? ' · ⚠️ Guthaben reicht nicht mehr' : '') + '</div></div><div class="r">' + U.money(b.amount) + '</div></div>'; }).join('') + '</div>' : UI.empty('🙋', 'Noch keine Gebote.')) +
        (open ? '<div class="btnrow" style="margin-top:18px"><button class="btn danger" data-act="cancelA">Abbrechen</button><button class="btn pri" data-act="endA">Auktion beenden</button></div>' : '') +
        (a.txId ? '<button class="btn ghost block" style="margin-top:12px" data-act="txDetail" data-id="' + esc(a.txId) + '">Buchung ansehen</button>' : ''),
      mount: (el) => { UI.bindPicks(el); UI.bindAmounts(el); },
      acts: {
        bump: (t) => { const inp = U.$('[name=bid]'); const base = hi ? hi.amount : a.startPrice; const cur = U.parseAmount(inp.value); inp.value = U.num(Math.max(Number.isFinite(cur) ? cur : 0, base) + Number(t.dataset.v)); },
        bid: (b) => UI.once(b, () => UI.tryForm(U.$('main'), () => { const pid = UI.pickVal(U.$('main'), 'bidder'); if (!pid) throw new C.GameError('Bitte einen Bieter wählen.'); C.placeBid(id, pid, U.$('[name=bid]').value); UI.toast('Gebot von ' + C.playerName(pid) + ' angenommen'); })),
        undoBid: () => UI.run(() => C.removeLastBid(id), 'Letztes Gebot gelöscht'),
        endA: async () => {
          const out = C.auctionOutcome(a);
          const html = out.winner ? '<div class="summary"><div class="line"><span>Gewinner</span><b>' + esc(C.playerName(out.winner.playerId)) + '</b></div><div class="line"><span>Preis</span><b>' + U.money(out.winner.amount) + '</b></div><div class="line"><span>Geld geht an</span><b>' + esc(C.playerName(a.sellerId)) + '</b></div></div>' + (out.skipped.length ? '<p class="small muted">Übersprungen (Guthaben reicht nicht): ' + esc(out.skipped.map((b) => C.playerName(b.playerId) + ' ' + U.money(b.amount)).join(', ')) + '</p>' : '')
            : '<p class="muted">' + esc(out.reason) + ' Das Auto bleibt beim Verkäufer.</p>';
          if (await UI.confirm({ title: 'Auktion beenden?', html, ok: 'Beenden' })) UI.run(() => C.endAuction(id, 'end-' + id), 'Auktion beendet');
        },
        cancelA: async () => { if (await UI.confirm({ title: 'Auktion abbrechen?', text: 'Alle Gebote verfallen, das Auto bleibt beim Verkäufer.', ok: 'Abbrechen', danger: true })) UI.run(() => C.cancelAuction(id), 'Auktion abgebrochen'); }
      }
    };
  };

  /* =================== Inseln & Grundstücke =================== */
  V.lands = () => {
    const tab = UI.landTab || 'islands', m = C.state.map;
    const row = (l, k) => { const o = l.ownerId ? C.player(l.ownerId) : null; return '<button class="item" data-act="land" data-kind="' + k + '" data-id="' + esc(l.id) + '"><span class="avatar" style="--pc:' + (o ? o.color : 'transparent') + '">' + (k === 'island' ? '🏝️' : '📐') + '</span><div class="mid"><div class="t">' + esc(l.name) + (l.lost ? ' <span class="tag">nicht auf Karte</span>' : '') + (C.landOnSale(k, l.id) ? ' <span class="tag">im Shop</span>' : '') + '</div><div class="s">' + C.landSize(l) + ' Felder · ' + esc(o ? o.name : 'Bank') + (k === 'plot' && C.rentOf && C.rentOf(l.id) ? ' · 🔑 vermietet an ' + esc(C.playerName(C.rentOf(l.id).tenantId)) : '') + '</div></div><div class="r">' + U.money(C.landValue(l)) + '</div></button>'; };
    let body = '';
    if (tab === 'islands') body = m.islands.length ? '<div class="list">' + m.islands.map((l) => row(l, 'island')).join('') + '</div>' : UI.empty('🏝️', 'Noch keine Inseln. Fotografiere die Spielfläche oder zeichne Land im Editor.', '<button class="btn pri" data-go="world">Zur Weltkarte</button>');
    if (tab === 'plots') body = m.plots.length ? '<div class="list">' + m.plots.map((l) => row(l, 'plot')).join('') + '</div>' : UI.empty('📐', 'Noch keine Grundstücke. Zeichne sie im Editor mit dem Werkzeug „Grundstück“ ein.', '<button class="btn pri" data-go="world">Zur Weltkarte</button>');
    if (tab === 'owners') body = C.players().map((p) => { const items = C.allLandItems().filter((l) => l.ownerId === p.id); const val = items.reduce((s, l) => s + C.landValue(l), 0); return '<div class="card"><div class="row">' + UI.avatar(p) + '<div class="grow"><b>' + esc(p.name) + '</b><div class="small muted">' + items.length + ' Gebiete · ' + U.money(val) + '</div></div></div>' + (items.length ? '<div class="small" style="margin-top:8px">' + items.map((l) => esc(l.name)).join(', ') + '</div>' : '') + '</div>'; }).join('') || UI.empty('👥', 'Keine Spieler.');
    return {
      title: 'Inseln & Grundstücke', parent: 'world',
      html: '<div class="seg">' + [['islands', 'Inseln ' + m.islands.length], ['plots', 'Grundstücke ' + m.plots.length], ['owners', 'Besitz']].map(([k, l]) => '<button data-act="ltab" data-k="' + k + '" class="' + (tab === k ? 'on' : '') + '">' + l + '</button>').join('') + '</div>' +
        '<p class="small muted">Standardwert: ' + U.money(C.state.settings.landPricePerCell) + ' pro Feld (in den Einstellungen änderbar). Eigener Preis überschreibt ihn.</p>' + body,
      acts: { ltab: (t) => { UI.landTab = t.dataset.k; UI.render(); } }
    };
  };
  A.land = (t) => UI.landSheet(t.dataset.kind, t.dataset.id);
  UI.landSheet = (kind, id) => {
    const it = C.landItem(kind, id); if (!it) return;
    const ap = UI.activePlayer();
    const s = UI.sheet('<h2>' + (kind === 'island' ? '🏝️ ' : '📐 ') + esc(it.name) + '</h2><div data-b></div>', {
      acts: {
        save: (b) => UI.once(b, () => UI.tryForm(s.el, () => { C.updateLand(kind, id, { name: U.$('[name=name]', s.el).value, price: U.$('[name=price]', s.el).value.trim() === '' ? '' : U.$('[name=price]', s.el).value }); UI.toast('Gespeichert'); draw(); return false; })),
        sale: () => { const pr = C.landOnSale(kind, id); s.close(); if (pr) UI.productSheet(pr); else { const cur = C.landItem(kind, id); UI.productSheet(null, { sellerId: cur.ownerId, kind: 'land', ref: { kind, id }, name: cur.name, category: 'Grundstücke', price: '', autoPrice: true }); } },
        shopBuy: () => { const pr = C.landOnSale(kind, id); s.close(); if (pr) UI.buySheet(pr); },
        buy: (b) => UI.once(b, () => UI.tryForm(s.el, () => { const buyer = UI.pickVal(s.el, 'buyer'); const tx = C.buyLand(kind, id, buyer, U.uid('k')); UI.toast(it.name + ' gekauft', { action: 'Rückgängig', onAction: () => UI.run(() => C.reverse(tx.id), 'Kauf storniert') }); draw(); return false; })),
        owner: (b) => UI.once(b, () => UI.tryForm(s.el, () => { C.setLandOwner(kind, id, UI.pickVal(s.el, 'owner'), U.uid('k')); UI.toast('Besitzer geändert'); draw(); return false; })),
        rentNew: () => { s.close(); UI.rentForm(id); },
        rentOpen: (b) => { s.close(); UI.rentSheet(b.dataset.id); },
        show: () => { s.close(); const c = C.landCenter(C.landItem(kind, id)); UI.mapFocus = { x: c[0], y: c[1] }; UI.go('world'); },
        shapeEdit: (b) => { s.close(); UI.mapEdit = { mode: b.dataset.mode, id }; UI.mapFocus = null; if (location.hash === '#world') UI.render(); else UI.go('world'); },
        del: async () => { s.close(); if (await UI.confirm({ title: it.name + ' löschen?', text: kind === 'plot' ? 'Das Grundstück wird von der Karte entfernt.' : 'Der Inseleintrag wird entfernt.', ok: 'Löschen', danger: true })) UI.run(() => C.deleteLand(kind, id), 'Gelöscht'); }
      }
    });
    function draw() {
      const cur = C.landItem(kind, id); if (!cur) { s.close(); return; }
      const owner = cur.ownerId ? C.player(cur.ownerId) : null;
      const canBuy = !owner, onSale = C.landOnSale(kind, id);
      U.$('[data-b]', s.el).innerHTML =
        '<div class="summary"><div class="line"><span>Besitzer</span><b>' + esc(owner ? owner.name : 'Bank (frei)') + '</b></div><div class="line"><span>Fläche</span><b>' + esc(C.areaText(cur)) + '</b></div><div class="line"><span>Wert / Preis</span><b>' + U.money(C.landValue(cur)) + '</b></div>' +
        (kind === 'plot' ? '<div class="line"><span>Liegt auf</span><b>' + esc((C.islandAt.apply(null, C.landCenter(cur)) || { name: 'Wasser' }).name) + '</b></div>' : '') + '</div>' +
        (kind === 'plot' ? '<div class="grid3" style="margin-top:10px"><button class="btn sm" data-act="shapeEdit" data-mode="edit">✏️ Grenzen</button><button class="btn sm" data-act="shapeEdit" data-mode="split">✂️ Teilen</button><button class="btn sm" data-act="shapeEdit" data-mode="merge">🔗 Verbinden</button></div>' : '') +
        (kind === 'plot' && UI.rentBlock ? UI.rentBlock(cur) : '') +
        (cur.lost ? '<p class="small" style="color:var(--warn)">Diese Insel ist auf der Karte nicht mehr vorhanden (Land entfernt). Besitz und Name bleiben gespeichert.</p>' : '') +
        '<div class="err"></div>' +
        (canBuy && C.players().length ? '<div class="card" style="margin-top:12px"><b>' + (owner ? 'Von ' + esc(owner.name) + ' kaufen' : 'Von der Bank kaufen') + '</b><label class="f" style="margin-top:8px"><span>Käufer</span></label>' + UI.playerChips('buyer', ap && (!owner || ap.id !== owner.id) ? ap.id : null, { exclude: owner ? [owner.id] : [], balance: true }) + '<button class="btn pri block" style="margin-top:12px" data-act="buy">Für ' + U.money(C.landValue(cur)) + ' kaufen</button></div>' : '') +
        (owner && onSale && (!ap || ap.id !== owner.id) ? '<button class="btn pri block" style="margin-top:10px" data-act="shopBuy">🛒 Im Shop von ' + esc(owner.name) + ' kaufen (' + U.money(C.unitPrice(onSale)) + ')</button>' : '') +
        (owner ? '<button class="btn block" style="margin-top:10px" data-act="sale">' + (onSale ? '🏷️ Shop-Angebot bearbeiten' : '🏷️ Im Shop anbieten') + '</button>' : '') +
        '<div class="card" style="margin-top:12px"><label class="f"><span>Name</span><input class="in" name="name" value="' + esc(cur.name) + '" maxlength="40"></label>' +
        '<label class="f"><span>Eigener Preis (leer = automatisch nach Fläche ' + U.money(C.landSize(cur) * C.state.settings.landPricePerCell) + ')</span><input class="in" name="price" inputmode="numeric" value="' + (cur.price != null ? esc(U.num(cur.price)) : '') + '"></label><button class="btn block" data-act="save">Speichern</button></div>' +
        '<details class="card"><summary style="cursor:pointer;font-weight:700">Besitzer direkt ändern (Spielleiter)</summary><p class="small muted">Ohne Geld. Wird im Verlauf protokolliert.</p>' + UI.playerChips('owner', cur.ownerId, { bank: 'Niemand' }) + '<button class="btn block" style="margin-top:10px" data-act="owner">Übernehmen</button></details>' +
        '<div class="btnrow"><button class="btn ghost" data-act="show">🗺️ Auf Karte zeigen</button>' + (kind === 'plot' || cur.lost ? '<button class="btn danger" data-act="del">Löschen</button>' : '') + '</div>';
      UI.bindPicks(s.el);
    }
    draw();
  };

  /* =================== Ereignisse =================== */
  V.events = () => {
    const s = C.state, st = s.settings, p = UI.eventProposal;
    if (!st.eventsEnabled) return {
      title: 'Naturkatastrophen', parent: 'more',
      html: UI.empty('💤', 'Naturkatastrophen sind deaktiviert.', '<button class="btn pri" data-act="evOn">Aktivieren</button>'),
      acts: { evOn: () => C.updateSettings((x) => { x.eventsEnabled = true; }) }
    };
    let prop = '';
    if (p) {
      const ev = D.EVENTS.find((e) => e.key === p.key);
      prop = '<div class="card hl"><div class="ev"><div class="ei">' + ev.icon + '</div><div class="grow"><h2>' + esc(ev.name) + '</h2><p class="small" style="margin:4px 0 0">' + esc(ev.desc) + '</p></div></div>' +
        '<div class="small muted" style="margin:14px 0 4px">Vorgeschlagene Auswirkungen – du entscheidest:</div>' +
        p.effects.map((e) => '<label class="effect"><input type="checkbox" data-eff="' + e.id + '"' + (e.selected ? ' checked' : '') + '><span>' + (e.kind === 'real' ? '🎲 <b>Im echten Spiel:</b> ' : e.kind === 'money' ? '💶 ' : e.kind === 'carDamage' ? '🚗 ' : '🏝️ ') + esc(C.describeEffect(e)) + '</span></label>').join('') +
        (p.effects.length <= 1 ? '<p class="small muted">Es gibt noch keine Autos, Spieler oder Inseln, die betroffen sein könnten.</p>' : '') +
        '<div class="btnrow" style="margin-top:14px"><button class="btn ghost" data-act="evDrop">Verwerfen</button><button class="btn" data-act="evRe">🎲 Neu</button><button class="btn pri" data-act="evApply">Übernehmen</button></div></div>';
    }
    return {
      title: 'Naturkatastrophen', parent: 'more',
      html: prop + (p ? '' : '<button class="btn pri block" style="min-height:64px;font-size:18px" data-act="evRoll">🎲 Zufälliges Ereignis auslösen</button>') +
        '<div class="sec"><h2>Gezielt auslösen</h2></div><div class="quick">' + D.EVENTS.map((e) => '<button data-act="evRoll" data-k="' + e.key + '"' + (st.eventToggles[e.key] === false ? ' style="opacity:.4"' : '') + '><span class="e">' + e.icon + '</span>' + esc(e.name) + '</button>').join('') + '</div>' +
        '<p class="small muted">Ausgegraute Ereignisse kommen beim Zufall nicht vor (Einstellungen). Gezielt lassen sie sich trotzdem auslösen.</p>' +
        '<div class="sec"><h2>Verlauf</h2></div>' + (s.events.length ? '<div class="list">' + s.events.slice(0, 40).map((e) => { const d = D.EVENTS.find((x) => x.key === e.key) || {}; return '<div class="item"><span class="avatar">' + (d.icon || '❔') + '</span><div class="mid"><div class="t">' + esc(d.name) + '</div><div class="s" style="white-space:normal">' + esc(U.dateLong(e.ts)) + ' · ' + esc(e.applied.join(' · ') || 'keine Auswirkungen übernommen') + '</div></div></div>'; }).join('') + '</div>' : UI.empty('🌤️', 'Noch keine Ereignisse.')),
      mount: (el) => U.$$('[data-eff]', el).forEach((cb) => cb.addEventListener('change', () => { const e = p.effects.find((x) => x.id === cb.dataset.eff); if (e) e.selected = cb.checked; })),
      acts: {
        evRoll: (t) => { UI.run(() => { UI.eventProposal = Object.assign(C.rollEvent(t.dataset.k), { applyKey: U.uid('k') }); }); UI.render(); },
        evRe: () => { UI.run(() => { UI.eventProposal = Object.assign(C.rollEvent(p.key), { applyKey: U.uid('k') }); }); UI.render(true); },
        evDrop: () => { UI.eventProposal = null; UI.render(); },
        evApply: (b) => UI.once(b, () => UI.run(() => { C.applyEvent(p, p.applyKey); UI.eventProposal = null; UI.toast('Ereignis übernommen'); }))
      }
    };
  };

  /* =================== Regelbuch =================== */
  V.rules = () => {
    const q = (UI.ruleQ || '').toLowerCase();
    const rules = C.state.rules.filter((r) => !q || r.title.toLowerCase().includes(q) || r.text.toLowerCase().includes(q));
    return {
      title: 'Regelbuch', parent: 'more',
      html: '<input class="in" type="search" placeholder="🔍 Regeln durchsuchen" data-rq value="' + esc(UI.ruleQ || '') + '" style="margin-bottom:12px">' +
        D.RULE_CATEGORIES.map((c) => { const rs = rules.filter((r) => r.cat === c.key); if (q && !rs.length) return ''; return '<details class="rulecat"' + (q || rs.length ? ' open' : '') + '><summary><span style="font-size:22px">' + c.icon + '</span><span class="grow">' + esc(c.name) + '</span><span class="badge">' + rs.length + '</span></summary>' + rs.map((r) => '<div class="rule"><div class="row"><b class="grow">' + esc(r.title) + '</b><button class="btn sm ghost" data-act="editRule" data-id="' + esc(r.id) + '">✏️</button></div><p>' + esc(r.text) + '</p></div>').join('') + '<div class="rule"><button class="btn sm" data-act="editRule" data-cat="' + c.key + '">＋ Regel hinzufügen</button></div></details>'; }).join(''),
      mount: (el) => { const i = U.$('[data-rq]', el); i.addEventListener('input', U.debounce(() => { UI.ruleQ = i.value; UI.render(true); const n = U.$('[data-rq]'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 300)); }
    };
  };
  A.editRule = (t) => {
    const r = t.dataset.id ? C.state.rules.find((x) => x.id === t.dataset.id) : { cat: t.dataset.cat || 'custom', title: '', text: '' };
    const s = UI.sheet('<h2>' + (r.id ? 'Regel bearbeiten' : 'Neue Regel') + '</h2><label class="f"><span>Kategorie</span><select class="in" name="cat">' + D.RULE_CATEGORIES.map((c) => '<option value="' + c.key + '"' + (c.key === r.cat ? ' selected' : '') + '>' + esc(c.name) + '</option>').join('') + '</select></label>' +
      '<label class="f"><span>Titel</span><input class="in" name="title" value="' + esc(r.title) + '" maxlength="60"></label><label class="f"><span>Regeltext</span><textarea class="in" name="text" style="min-height:160px">' + esc(r.text) + '</textarea></label><div class="err"></div>' +
      '<div class="btnrow">' + (r.id ? '<button class="btn danger" data-act="del">Löschen</button>' : '') + '<button class="btn pri" data-act="ok">Speichern</button></div>', {
      acts: {
        ok: (b) => UI.once(b, () => UI.tryForm(s.el, () => { C.saveRule({ id: r.id, cat: U.$('[name=cat]', s.el).value, title: U.$('[name=title]', s.el).value, text: U.$('[name=text]', s.el).value }); s.close(); UI.toast('Regel gespeichert'); })),
        del: async () => { s.close(); if (await UI.confirm({ title: 'Regel „' + r.title + '“ löschen?', ok: 'Löschen', danger: true })) UI.run(() => C.deleteRule(r.id), 'Regel gelöscht'); }
      }
    });
  };

  /* =================== Superkräfte =================== */
  V.powers = () => {
    const f = UI.powerFilter || '';
    const list = C.state.powers.filter((p) => !f || p.rarity === f).sort((a, b) => C.rarityIndex(a.rarity) - C.rarityIndex(b.rarity) || a.name.localeCompare(b.name));
    return {
      title: 'Superkräfte', parent: 'more',
      html: '<div class="chips" style="margin-bottom:12px"><button data-act="pf" data-k="" class="' + (!f ? 'on' : '') + '">Alle ' + C.state.powers.length + '</button>' + C.state.settings.rarities.map((r) => '<button data-act="pf" data-k="' + r.key + '" class="' + (f === r.key ? 'on' : '') + '"><span class="dot" style="background:' + r.color + '"></span>' + esc(r.name) + '</button>').join('') + '</div>' +
        '<button class="btn pri block" data-act="editPower" style="margin-bottom:12px">＋ Eigene Superkraft</button>' +
        '<div class="list">' + list.map((p) => '<button class="item" data-act="editPower" data-id="' + esc(p.id) + '"><span class="avatar" style="border-radius:12px;--pc:' + C.rarity(p.rarity).color + '">' + esc(p.icon) + '</span><div class="mid"><div class="t">' + esc(p.name) + (p.custom ? ' <span class="tag">eigene</span>' : '') + '</div><div class="s">' + esc(C.rarity(p.rarity).name) + ' · Grundstärke ' + p.strength + ' · ' + esc(p.desc) + '</div></div></button>').join('') + '</div>',
      acts: { pf: (t) => { UI.powerFilter = t.dataset.k; UI.render(true); } }
    };
  };
  A.editPower = (t) => {
    const p = t.dataset.id ? C.power(t.dataset.id) : { name: '', icon: '⭐', desc: '', rules: '', strength: 3, rarity: 'common' };
    const used = p.id ? C.state.cars.filter((c) => c.powerId === p.id || c.abilities.includes(p.id)).length : 0;
    const s = UI.sheet('<h2>' + (p.id ? 'Superkraft bearbeiten' : 'Neue Superkraft') + '</h2>' +
      '<div class="row"><label class="f" style="width:80px"><span>Symbol</span><input class="in" name="icon" value="' + esc(p.icon) + '" maxlength="4" style="text-align:center;font-size:24px"></label><label class="f grow"><span>Name</span><input class="in" name="name" value="' + esc(p.name) + '" maxlength="30"></label></div>' +
      '<label class="f"><span>Beschreibung</span><input class="in" name="desc" value="' + esc(p.desc) + '" maxlength="120"></label>' +
      '<label class="f"><span>Regel im echten Spiel („S“ = Stärke des Autos)</span><textarea class="in" name="rules">' + esc(p.rules) + '</textarea></label>' +
      '<label class="f"><span>Grundstärke: <b data-sv>' + p.strength + '</b> (Seltenheit des Autos addiert einen Bonus)</span><input type="range" name="strength" min="1" max="10" value="' + p.strength + '"></label>' +
      '<label class="f"><span>Seltenheit</span><select class="in" name="rarity">' + C.state.settings.rarities.map((r) => '<option value="' + r.key + '"' + (r.key === p.rarity ? ' selected' : '') + '>' + esc(r.name) + '</option>').join('') + '</select></label>' +
      (used ? '<p class="small muted">Wird von ' + used + ' Fahrzeug(en) benutzt.</p>' : '') + '<div class="err"></div>' +
      '<div class="btnrow">' + (p.id ? '<button class="btn danger" data-act="del">Löschen</button>' : '') + '<button class="btn pri" data-act="ok">Speichern</button></div>', {
      mount: (el) => { const r = U.$('[name=strength]', el); r.addEventListener('input', () => { U.$('[data-sv]', el).textContent = r.value; }); },
      acts: {
        ok: (b) => UI.once(b, () => UI.tryForm(s.el, () => { const g = (n) => U.$('[name=' + n + ']', s.el).value; C.savePower({ id: p.id, name: g('name'), icon: g('icon'), desc: g('desc'), rules: g('rules'), strength: g('strength'), rarity: g('rarity') }); s.close(); UI.toast('Superkraft gespeichert'); })),
        del: async (b) => { if (await UI.confirm({ title: p.name + ' löschen?', ok: 'Löschen', danger: true })) { if (UI.run(() => C.deletePower(p.id), 'Gelöscht')) s.close(); } }
      }
    });
  };

  /* =================== Spielstände =================== */
  V.saves = () => ({
    title: 'Spielstände', parent: 'more', html: '<div data-saves>' + UI.empty('⏳', 'Lade …') + '</div>',
    mount: async (el) => {
      const saves = await C.listSaves(), snaps = await C.listSnapshots();
      const box = U.$('[data-saves]', el); if (!box) return;
      const cur = C.state;
      const active = saves.filter((x) => !x.deleted), trash = saves.filter((x) => x.deleted);
      box.innerHTML =
        '<div class="card hl"><div class="small muted">Aktiver Spielstand</div><h2>' + esc(cur.name) + '</h2><div class="small muted">' + C.players().length + ' Spieler · ' + cur.cars.length + ' Autos · zuletzt gespeichert ' + esc(U.ago(cur.updated)) + '</div>' +
        '<div class="grid2" style="margin-top:12px"><button class="btn" data-act="renameSave">✏️ Umbenennen</button><button class="btn" data-act="exportSave" data-id="' + esc(cur.id) + '">💾 Backup</button></div></div>' +
        '<div class="grid2"><button class="btn pri" data-act="newSave">＋ Neues Spiel</button><button class="btn" data-act="importSave">📂 Backup laden</button></div>' +
        '<div class="sec"><h2>Alle Spielstände</h2></div><div class="list">' + active.map((x) => '<div class="item"><div class="mid"><div class="t">' + esc(x.name) + (x.id === cur.id ? ' <span class="tag">aktiv</span>' : '') + '</div><div class="s">' + x.players + ' Spieler · ' + x.cars + ' Autos · ' + esc(U.dateLong(x.updated)) + '</div></div>' +
          '<div class="row">' + (x.id === cur.id ? '' : '<button class="btn sm pri" data-act="loadSave" data-id="' + esc(x.id) + '">Laden</button>') + '<button class="btn sm" data-act="saveMenu" data-id="' + esc(x.id) + '" aria-label="Mehr">⋯</button></div></div>').join('') + '</div>' +
        '<div class="sec"><h2>Wiederherstellungspunkte</h2><button class="btn sm" data-act="snapNow">＋ Jetzt sichern</button></div>' +
        '<p class="small muted" style="margin-top:-4px">Automatisch alle 10 Minuten während des Spielens sowie vor Löschen, Import und Wiederherstellen. Die letzten 15 bleiben erhalten.</p>' +
        (snaps.length ? '<div class="list">' + snaps.map((x) => '<div class="item"><div class="mid"><div class="t">' + esc(x.reason) + '</div><div class="s">' + esc(U.dateLong(x.ts)) + ' · ' + x.players + ' Spieler · ' + x.cars + ' Autos · ' + x.tx + ' Buchungen</div></div><button class="btn sm" data-act="restoreSnap" data-id="' + esc(x.id) + '">Wiederherstellen</button></div>').join('') + '</div>' : UI.empty('🕒', 'Noch keine Sicherungspunkte.')) +
        (trash.length ? '<div class="sec"><h2>Papierkorb</h2></div><div class="list">' + trash.map((x) => '<div class="item"><div class="mid"><div class="t">' + esc(x.name) + '</div><div class="s">' + x.players + ' Spieler · ' + x.cars + ' Autos</div></div><button class="btn sm" data-act="untrash" data-id="' + esc(x.id) + '">Zurückholen</button><button class="btn sm danger" data-act="purge" data-id="' + esc(x.id) + '" data-name="' + esc(x.name) + '">✕</button></div>').join('') + '</div>' : '') +
        '<div class="card small muted" style="margin-top:16px">💡 Alles wird automatisch auf diesem Gerät gespeichert. Ein Backup (inkl. Fotos) als Datei schützt zusätzlich, falls der Browser-Speicher gelöscht wird oder das Handy verloren geht.</div>';
    },
    acts: {
      renameSave: () => {
        const s = UI.sheet('<h2>Spielstand umbenennen</h2><label class="f"><span>Name</span><input class="in" name="n" value="' + esc(C.state.name) + '" maxlength="40"></label><div class="err"></div><button class="btn pri block" data-act="ok">Speichern</button>', {
          acts: { ok: (b) => UI.once(b, () => UI.tryForm(s.el, () => { C.renameSave(U.$('[name=n]', s.el).value); s.close(); })) }
        });
      },
      newSave: () => {
        const s = UI.sheet('<h2>Neues Spiel</h2><p class="small muted">Der aktuelle Spielstand bleibt unverändert gespeichert.</p><label class="f"><span>Name</span><input class="in" name="n" placeholder="z. B. Sommerturnier" maxlength="40"></label><div class="err"></div><button class="btn pri block" data-act="ok">Anlegen und wechseln</button>', {
          acts: { ok: (b) => UI.once(b, () => { const n = U.$('[name=n]', s.el).value.trim() || 'Neues Spiel'; UI.runAsync(async () => { await C.createSave(n); s.close(); UI.go('setup'); }, 'Neues Spiel angelegt'); return true; }) }
        });
      },
      loadSave: (t) => UI.runAsync(async () => { await C.loadSave(t.dataset.id); UI.go('home'); }, 'Spielstand geladen'),
      exportSave: (t) => UI.runAsync(async () => {
        const blob = await C.exportSave(t.dataset.id === C.state.id ? null : t.dataset.id);
        const name = (t.dataset.id === C.state.id ? C.state.name : 'spielstand').replace(/[^\w\-äöüÄÖÜß ]+/g, '').trim().replace(/\s+/g, '_') || 'autoverse';
        const d = new Date();
        await UI.download(blob, 'AutoVerse_' + name + '_' + d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') + '.json');
      }, 'Backup erstellt'),
      importSave: async () => {
        const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json';
        inp.addEventListener('change', async () => {
          const f = inp.files[0]; if (!f) return;
          const ok = await UI.confirm({ title: 'Backup importieren?', text: '„' + f.name + '“ wird als NEUER Spielstand angelegt. Bestehende Spielstände werden nicht überschrieben.', ok: 'Importieren' });
          if (!ok) return;
          UI.runAsync(async () => { const id = await C.importSave(await f.text()); await C.loadSave(id); UI.go('home'); }, 'Backup importiert');
        });
        inp.click();
      },
      saveMenu: (t) => {
        const id = t.dataset.id;
        const s = UI.sheet('<h2>Spielstand</h2><div class="stack"><button class="btn block" data-act="dup">📄 Duplizieren</button><button class="btn block" data-act="exp">💾 Backup herunterladen</button><button class="btn danger block" data-act="trash">🗑️ In den Papierkorb</button></div>', {
          acts: {
            dup: () => { s.close(); UI.runAsync(async () => { await C.duplicateSave(id); UI.render(); }, 'Kopie erstellt'); },
            exp: () => { s.close(); UI.cur.acts.exportSave({ dataset: { id } }); },
            trash: async () => { s.close(); if (await UI.confirm({ title: 'In den Papierkorb?', text: 'Der Spielstand kann aus dem Papierkorb wiederhergestellt werden.', ok: 'Verschieben', danger: true })) UI.runAsync(async () => { await C.trashSave(id); UI.render(); }, 'Im Papierkorb'); }
          }
        });
      },
      snapNow: () => UI.runAsync(async () => { await C.flush(); await C.snapshot('Manuell'); UI.render(); }, 'Sicherungspunkt erstellt'),
      restoreSnap: async (t) => { if (await UI.confirm({ title: 'Wiederherstellen?', text: 'Der aktuelle Stand wird vorher automatisch gesichert und kann danach ebenfalls wiederhergestellt werden.', ok: 'Wiederherstellen' })) UI.runAsync(async () => { await C.restoreSnapshot(t.dataset.id); UI.render(); }, 'Wiederhergestellt'); },
      untrash: (t) => UI.runAsync(async () => { await C.restoreSave(t.dataset.id); UI.render(); }, 'Zurückgeholt'),
      purge: async (t) => { if (await UI.confirm({ title: 'Endgültig löschen?', text: 'Das kann nicht rückgängig gemacht werden. Fotos, die nur dieser Spielstand nutzt, werden ebenfalls gelöscht.', ok: 'Endgültig löschen', danger: true, requireText: 'LÖSCHEN' })) UI.runAsync(async () => { await C.purgeSave(t.dataset.id); UI.render(); }, 'Gelöscht'); }
    }
  });

  /* =================== Einstellungen =================== */
  V.settings = () => {
    const st = C.state.settings;
    const sum = st.rarities.reduce((a, r) => a + (Number(r.prob) || 0), 0);
    return {
      title: 'Einstellungen', parent: 'more',
      html:
        '<div class="card"><h3>💶 Geld</h3><label class="f" style="margin-top:10px"><span>Standard-Startkapital für neue Spieler</span><input class="in" data-s="startCapital" inputmode="numeric" value="' + U.num(st.startCapital) + '"></label><p class="small muted">Grundgehalt und Weltbank: unter Mehr → 🏦 Weltbank.</p></div>' +
        '<div class="card"><h3>🏪 Gebrauchtwagen-Ankauf</h3><label class="f" style="margin-top:10px"><span>Händler zahlt … % vom Fahrzeugwert (mal Zustand)</span><input class="in" data-s="buybackPct" inputmode="numeric" value="' + st.buybackPct + '"></label></div>' +
        '<div class="card"><h3>💎 Seltenheiten</h3><p class="small muted">Wahrscheinlichkeit in % und Preisbereich in €. Die Summe muss nicht genau 100 sein – es wird anteilig gerechnet.</p>' +
        '<table class="rt"><tr><th>Stufe</th><th>%</th><th>Min €</th><th>Max €</th></tr>' + st.rarities.map((r, i) => '<tr><td><span class="dot" style="background:' + r.color + '"></span> ' + esc(r.name) + '</td><td><input data-r="' + i + '" data-f="prob" inputmode="decimal" value="' + r.prob + '"></td><td><input data-r="' + i + '" data-f="min" inputmode="numeric" value="' + U.num(r.min) + '"></td><td><input data-r="' + i + '" data-f="max" inputmode="numeric" value="' + U.num(r.max) + '"></td></tr>').join('') + '</table>' +
        '<p class="small" style="margin-bottom:0">Summe: <b class="' + (Math.abs(sum - 100) < 0.01 ? 'pos' : '') + '">' + sum + ' %</b></p></div>' +
        '<div class="card"><h3>📈 Preisfaktor</h3><label class="switch"><span>Autopreise steigen mit dem Geld im Spiel</span><input type="checkbox" data-b="inflation"' + (st.inflation !== false ? ' checked' : '') + '></label>' +
        (() => { const inf = C.inflation(); return '<p class="small muted">Geld im Spiel: ' + U.money(inf.total) + ' · Startkapital aller Spieler: ' + U.money(inf.ref) + '<br>Aktueller Faktor: <b>×' + String(inf.factor).replace('.', ',') + '</b>. Gilt für neu gescannte Autos. Der Faktor sinkt nie unter 1.</p>' +
          (C.revalueStep() > 1 && C.state.cars.length ? '<button class="btn block" data-act="revalue">Vorhandene ' + C.state.cars.length + ' Autos ×' + String(C.revalueStep()).replace('.', ',') + ' aufwerten</button>' : '<p class="small muted">Vorhandene Autos sind auf dem aktuellen Preisniveau.</p>'); })() + '</div>' +
        '<div class="card"><h3>🔧 Werkstatt</h3><label class="f" style="margin-top:10px"><span>Reparaturkosten je 1 % Schaden (in % des Fahrzeugwerts)</span><input class="in" data-s="repairPct" inputmode="decimal" value="' + String(st.repairPct).replace('.', ',') + '"></label>' +
        '<div class="grid2">' + ['armor', 'speed', 'power', 'ability'].map((k) => '<label class="f"><span>' + esc(C.UPGRADE_NAMES[k]) + ' (Basis €)</span><input class="in" data-u="' + k + '" inputmode="numeric" value="' + U.num(st.upgradeCost[k]) + '"></label>').join('') + '</div>' +
        '<p class="small muted">Kosten steigen mit jeder Stufe (Basis × Stufe).</p><label class="f"><span>Wertsteigerung durch Verbesserungen (% der Kosten)</span><input class="in" data-s="upgradeValuePct" inputmode="numeric" value="' + st.upgradeValuePct + '"></label></div>' +
        '<div class="card"><h3>🏝️ Grundstücke</h3><label class="f" style="margin-top:10px"><span>Standardpreis pro Kartenfeld (€)</span><input class="in" data-s="landPricePerCell" inputmode="numeric" value="' + U.num(st.landPricePerCell) + '"></label>' +
          '<label class="f"><span>Maßstab: 1 Kartenfeld = … cm in echt (leer = nur Felder)</span><input class="in" data-cm inputmode="decimal" value="' + (st.cellCm ? String(st.cellCm).replace('.', ',') : '') + '" placeholder="z. B. 5"></label></div>' +
        '<div class="card"><h3>🌋 Naturkatastrophen</h3><label class="switch"><span>Ereignisse aktiv</span><input type="checkbox" data-b="eventsEnabled"' + (st.eventsEnabled ? ' checked' : '') + '></label>' +
        '<label class="f"><span>Stärke der Geld-Auswirkungen: <b data-esv>' + st.eventScale + ' %</b></span><input type="range" min="0" max="300" step="10" data-s="eventScale" value="' + st.eventScale + '"></label>' +
        '<div class="small muted" style="margin-bottom:6px">Beim Zufall erlaubt:</div><div class="chips">' + D.EVENTS.map((e) => '<button data-act="evToggle" data-k="' + e.key + '" class="' + (st.eventToggles[e.key] !== false ? 'on' : '') + '">' + e.icon + ' ' + esc(e.name) + '</button>').join('') + '</div></div>' +
        '<div class="card"><h3>📱 Anzeige & Speicher</h3>' + (UI.canFullscreen() ? '<button class="btn block" style="margin:10px 0" data-act="fullscreen">⛶ Vollbild umschalten</button>' : '<p class="small muted">Vollbild: Füge AutoVerse zum Home-Bildschirm hinzu – dann startet es ohne Browserleiste.</p>') + '<p class="small muted" data-storage>Speicherbedarf wird ermittelt …</p></div>' +
        '<button class="btn danger block" data-act="resetSettings">Einstellungen auf Standard zurücksetzen</button>',
      mount: (el) => {
        const num = (v, dec) => { const n = dec ? parseFloat(String(v).replace(',', '.')) : U.parseAmount(v); return Number.isFinite(n) && n >= 0 ? n : null; };
        U.$$('[data-s]', el).forEach((inp) => inp.addEventListener('change', () => {
          const k = inp.dataset.s, v = num(inp.value, k === 'repairPct');
          if (v == null) { UI.toast('Ungültiger Wert', { bad: true }); return; }
          C.updateSettings((st2) => { st2[k] = v; }); UI.toast('Gespeichert');
        }));
        const cm = U.$('[data-cm]', el); cm.addEventListener('change', () => { const t = cm.value.trim(); const v = t === '' ? null : parseFloat(t.replace(',', '.')); if (v !== null && !(v > 0 && v < 1000)) return UI.toast('Ungültiger Wert', { bad: true }); C.updateSettings((st2) => { st2.cellCm = v; }); UI.toast('Gespeichert'); });
        const es = U.$('[data-s=eventScale]', el); es.addEventListener('input', () => { U.$('[data-esv]', el).textContent = es.value + ' %'; });
        U.$$('[data-r]', el).forEach((inp) => inp.addEventListener('change', () => {
          const i = Number(inp.dataset.r), f = inp.dataset.f, v = num(inp.value, f === 'prob');
          if (v == null) { UI.toast('Ungültiger Wert', { bad: true }); return; }
          C.updateSettings((st2) => { st2.rarities[i][f] = v; if (st2.rarities[i].max < st2.rarities[i].min) st2.rarities[i].max = st2.rarities[i].min; }); UI.toast('Gespeichert');
        }));
        U.$$('[data-u]', el).forEach((inp) => inp.addEventListener('change', () => { const v = num(inp.value); if (v == null) return UI.toast('Ungültiger Wert', { bad: true }); C.updateSettings((st2) => { st2.upgradeCost[inp.dataset.u] = v; }); UI.toast('Gespeichert'); }));
        U.$$('[data-b]', el).forEach((inp) => inp.addEventListener('change', () => { C.updateSettings((st2) => { st2[inp.dataset.b] = inp.checked; }); }));
        if (navigator.storage && navigator.storage.estimate) navigator.storage.estimate().then((e) => { const n = U.$('[data-storage]'); if (n) n.textContent = 'Belegter Speicher: ' + (e.usage / 1048576).toFixed(1) + ' MB' + (e.quota ? ' von ca. ' + Math.round(e.quota / 1048576) + ' MB verfügbar' : ''); });
        else U.$('[data-storage]', el).textContent = '';
      },
      acts: {
        revalue: async () => { const f = C.revalueStep(); if (await UI.confirm({ title: 'Alle Autos aufwerten?', text: 'Jeder Fahrzeugwert wird mit ×' + String(f).replace('.', ',') + ' multipliziert. Das ist einmalig, wird im Verlauf jedes Autos vermerkt und lässt sich über einen Wiederherstellungspunkt zurückholen.', ok: 'Aufwerten' })) { await C.flush(); await C.snapshot('Vor Aufwertung der Autos'); UI.run(() => C.revalueCars(), 'Autos aufgewertet'); } },
        evToggle: (t) => C.updateSettings((st2) => { st2.eventToggles[t.dataset.k] = st2.eventToggles[t.dataset.k] === false; }),
        resetSettings: async () => { if (await UI.confirm({ title: 'Einstellungen zurücksetzen?', text: 'Preise, Wahrscheinlichkeiten und Kosten werden auf Standard gesetzt. Spieler, Autos und Superkräfte bleiben unverändert.', ok: 'Zurücksetzen', danger: true })) C.updateSettings((st2) => { Object.assign(st2, C.defaultSettings()); }); }
      }
    };
  };

  /* =================== Mehr =================== */
  V.more = () => ({
    title: 'Mehr',
    html: '<div class="list">' + [['online', '🌐', 'Online-Spiel', 'Mit mehreren Handys spielen (Spielcode)'], ['bank', '🏦', 'Weltbank', 'Reserve, Grundgehalt, Geldkreislauf'], ['business', '🏢', 'Business', 'Unternehmen, Grundstücke vermieten, Kredite'], ['work', '💼', 'Arbeit & Verträge', 'Jobs, Gehälter, Spielrunden'], ['setup', '🎲', 'Einrichtungsassistent', 'Spieler, Startgeld und Startautos fair verteilen'], ['events', '🌋', 'Naturkatastrophen', 'Zufällige Weltereignisse'], ['rules', '📖', 'Regelbuch', C.state.rules.length + ' Regeln'], ['powers', '⚡', 'Superkräfte', C.state.powers.length + ' Kräfte'], ['lands', '🏝️', 'Inseln & Grundstücke', 'Besitz und Preise'], ['saves', '💾', 'Spielstände & Backup', 'Export, Import, Wiederherstellung'], ['settings', '⚙️', 'Einstellungen', 'Preise, Wahrscheinlichkeiten, Kosten']]
      .map(([k, e, t, s]) => '<button class="item" data-go="' + k + '"><span class="avatar">' + e + '</span><div class="mid"><div class="t">' + t + '</div><div class="s">' + esc(s) + '</div></div><span class="muted">›</span></button>').join('') + '</div>' +
      (UI.canFullscreen() ? '<button class="btn block" style="margin-top:12px" data-act="fullscreen">⛶ Vollbild umschalten</button>' : '') +
      '<div class="card small muted" style="margin-top:16px"><b>Zum Home-Bildschirm hinzufügen</b><br>iPhone (Safari): Teilen-Symbol → „Zum Home-Bildschirm“.<br>Android (Chrome): Menü ⋮ → „App installieren“ bzw. „Zum Startbildschirm hinzufügen“.<br></div>' +
      '<p class="center small muted">AutoVerse V3 · Phase 1: Business &amp; Banking · alle Daten bleiben auf diesem Gerät</p>'
  });
})(window.AV);
