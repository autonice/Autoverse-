/* AutoVerse Lieferfahrt – was man in den Gebäuden tun kann. Eigene Ansichten im Look des Fahrspiels.
   Gebucht wird über dieselben geprüften Funktionen wie in der Verwaltung (AutoVerse.C), online also beim Spielleiter.
   Bezahlt wird vom Konto des Spielers, demselben wie beim Fahren. */
(function () {
  'use strict';
  window.Places = (g) => {
    const { AV, el, btn, euro, sheet } = g, C = AV.C, U = AV.U, O = AV.Online;
    const me = () => g.me().id, acct = () => C.player(me()), bal = () => (acct() || { balance: 0 }).balance, host = () => O.mode !== 'client';
    const amt = (v) => { const n = U.parseAmount(v); return n > 0 ? n : 0; }, key = () => U.uid('fahr-');
    const mates = () => C.players().filter((p) => p.id !== me()), myCars = () => C.state.cars.filter((c) => c.ownerId === me()), freeCars = () => myCars().filter((c) => !C.carLock(c.id));

    /* ---------- Bausteine ---------- */
    const act = (fn, ok) => { try { const r = fn(); sheet.draw(); if (ok) sheet.note(typeof ok === 'function' ? ok(r) : ok); return true; } catch (e) { if (!(e instanceof C.GameError)) console.error(e); sheet.draw(); sheet.note(e.message || String(e), true); return false; } };
    /* zweimal tippen statt Rückfrage-Fenster */
    const sure = (label, ask, fn, dis, cls) => { let t = 0; const b = btn(label, () => { if (t) { if (Date.now() - t > 350) fn(); return; } t = Date.now(); b.textContent = ask; b.classList.add('armed'); setTimeout(() => { t = 0; b.textContent = label; b.classList.remove('armed'); }, 4000); }, dis, cls); return b; };
    const tabs = (p, s, list) => { if (!list.some((t) => t[0] === s.tab)) s.tab = list[0][0]; const r = el('div', null, 'tabs'); r.setAttribute('role', 'tablist'); for (const [k, n, c] of list) { const b = btn(n, () => { s.tab = k; sheet.draw(true); }, false, 'tab'); b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(s.tab === k)); if (c) b.append(el('b', c, 'num')); r.append(b); } p.append(r); return s.tab; };
    const chips = (p, label, list, val, set) => { const r = el('div', null, 'chips'); r.setAttribute('role', 'group'); r.setAttribute('aria-label', label); for (const [k, n] of list) { const b = btn(n, () => { set(k); sheet.draw(); }, false, 'chip'); b.setAttribute('aria-pressed', String(k === val)); r.append(b); } p.append(el('div', label, 'lab'), r); };
    const field = (p, s, k, label, o) => { const w = el('label', null, 'fld'), i = document.createElement('input'); i.name = k; i.value = s[k] || ''; i.placeholder = (o && o.ph) || ''; i.maxLength = (o && o.max) || 12; i.autocomplete = 'off'; i.enterKeyHint = 'done'; if (!o || !o.text) i.inputMode = 'numeric'; i.oninput = () => { s[k] = i.value; if (o && o.on) o.on(); }; i.onkeydown = (e) => { if (e.key === 'Enter') i.blur(); }; w.append(el('span', label), i); p.append(w); return i; };
    const pickOf = (p, s, k, label, list, none) => { const w = el('label', null, 'fld'), i = document.createElement('select'); i.name = k; if (none) { const o = el('option', none); o.value = ''; i.append(o); } for (const [v, n] of list) { const o = el('option', n); o.value = v; i.append(o); } if (!list.some((x) => x[0] === s[k])) s[k] = none ? '' : (list[0] || [''])[0]; i.value = s[k]; i.onchange = () => { s[k] = i.value; sheet.draw(); }; w.append(el('span', label), i); p.append(w); };
    const photo = (id, col) => g.pic(id, col);
    const carLine = (c) => { const pw = C.power(c.powerId), r = C.rarity(c.rarity), s = el('small'), d = el('i', null, 'dot'); d.style.background = r.color; s.append(d, r.name + (pw ? ', ' + pw.name : '')); return s; };
    const item = (p, pic, title, lines, ...right) => { const r = el('div', null, 'item'), m = el('div', null, 'imid'), a = el('div', null, 'iact'); m.append(el('b', title), ...lines.map((l) => typeof l === 'string' ? el('small', l) : l)); a.append(...right.filter(Boolean)); if (pic) r.append(pic); else r.classList.add('nopic'); r.append(m, a); p.append(r); return r; };
    const none = (p, t) => p.append(el('p', t, 'empty'));
    const val = (c) => 'Stärke ' + c.strength + ', Tempo ' + (c.speed || 0) + ', Zustand ' + c.condition + ' %';

    /* ---------- Bank ---------- */
    const bank = (p, s) => {
      const on = C.state.settings.loansOn, asks = host() ? C.state.loans.filter((l) => l.status === 'requested') : [], tab = tabs(p, s, [['send', 'Überweisen'], ['loan', 'Kredit', asks.length || ''], ['log', 'Buchungen']]);
      if (tab === 'send') {
        const m = mates(); if (!m.length) return none(p, 'Es gibt noch keinen anderen Spieler, dem du Geld schicken kannst.');
        if (!m.some((q) => q.id === s.to)) s.to = m[0].id;
        chips(p, 'An wen?', m.map((q) => [q.id, q.name]), s.to, (v) => { s.to = v; });
        const go = btn('', () => { const a = amt(s.amt), to = s.to; act(() => { C.transfer(me(), to, a, '', key()); s.amt = ''; }, euro(a) + ' an ' + C.playerName(to) + (host() ? ' überwiesen.' : ' geschickt.')); }, false, 'go sm'), upd = () => { const a = amt(s.amt); go.disabled = !a || a > bal(); go.textContent = !a ? 'Betrag eingeben' : a > bal() ? 'So viel hast du nicht' : euro(a) + ' an ' + C.playerName(s.to); };
        const i = field(p, s, 'amt', 'Wie viel?', { ph: 'z. B. 500', on: upd }); const q = el('div', null, 'chips'); for (const n of [100, 500, 1000, 5000]) q.append(btn(euro(n), () => { s.amt = String(n); i.value = s.amt; upd(); }, n > bal(), 'chip')); p.append(q, go); upd();
      } else if (tab === 'loan') {
        for (const l of asks) item(p, null, C.playerName(l.borrowerId) + ' möchte ' + euro(l.amount), ['Zahlt ' + euro(l.total) + ' in ' + l.rounds + ' Runden zurück'], btn('Erlauben', () => act(() => C.approveLoan(l.id), 'Kredit ausgezahlt.')), btn('Ablehnen', () => act(() => C.declineLoan(l.id), 'Abgelehnt.'), false, 'mid soft'));
        const mine = C.loansOf(me()).filter((l) => l.status === 'active' || (l.status === 'requested' && !host()));
        for (const l of mine) { if (l.status === 'requested') { item(p, null, euro(l.amount) + ' beantragt', ['Der Spielleiter muss noch zustimmen.']); continue; }
          const rest = C.loanRest(l), rate = Math.min(rest, l.installment); item(p, null, 'Noch ' + euro(rest) + ' offen', [euro(l.installment) + ' je Runde'], rate < rest ? btn(euro(rate) + ' zahlen', () => act(() => C.repayLoan(l.id, rate, key()), 'Rate bezahlt.'), rate > bal()) : null, sure('Alles zahlen', euro(rest) + '?', () => act(() => C.repayLoan(l.id, 'all', key()), 'Kredit abbezahlt.'), rest > bal(), 'mid soft')); }
        if (!on) { if (!mine.length) none(p, 'Kredite sind in diesem Spiel ausgeschaltet.'); return; }
        const R = C.state.settings.loanRounds || 5, room = Math.max(0, (Number(C.state.settings.loanMax) || 0) - C.openDebt(me())), info = el('p', '', 'hint');
        const go = btn('', () => { const a = amt(s.loan); act(() => { if (host() && C.state.bank.balance < a) throw new C.GameError('So viel Geld hat die Bank gerade nicht.'); const l = C.requestLoan({ borrowerId: me(), amount: a, rounds: R }); if (host()) C.approveLoan(l.id); s.loan = ''; }, host() ? euro(a) + ' sind auf deinem Konto.' : 'Antrag geschickt. Der Spielleiter muss zustimmen.'); }, false, 'go sm');
        const upd = () => { const a = amt(s.loan), l = C.loanPlan(a || 0, R); go.disabled = !a || l.total > room; go.textContent = host() ? 'Kredit aufnehmen' : 'Kredit beantragen'; info.textContent = !a ? 'Mit Zinsen darfst du noch bis ' + euro(room) + ' aufnehmen.' : l.total > room ? 'Zu viel. Mit Zinsen sind höchstens ' + euro(room) + ' erlaubt.' : 'Du zahlst ' + euro(l.total) + ' zurück, ' + euro(l.installment) + ' je Runde.'; };
        p.append(el('h3', 'Geld leihen')); field(p, s, 'loan', 'Wie viel?', { ph: 'z. B. 1000', on: upd }); p.append(info, go); upd();
      } else {
        const rows = C.state.tx.map((t) => ({ t, n: t.money.reduce((a, m) => a + (m.to === me() ? m.amount : 0) - (m.from === me() ? m.amount : 0), 0) })).filter((r) => r.n).slice(0, 12); if (!rows.length) return none(p, 'Noch keine Buchungen.');
        for (const { t, n } of rows) item(p, null, t.title, [U.ago(t.ts)], el('b', (n > 0 ? '+' : '−') + euro(Math.abs(n)), n > 0 ? 'plus' : 'minus'));
      }
    };

    /* ---------- Autohaus ---------- */
    const dealer = (p, s) => {
      if (tabs(p, s, [['buy', 'Kaufen'], ['sell', 'Verkaufen']]) === 'buy') {
        const list = (C.state.dealer.offer || []).map(C.car).filter((c) => c && !c.ownerId);
        for (const c of list) item(p, photo(c.photoId, c.id), c.name, [carLine(c), val(c)], sure(euro(c.price), 'Kaufen?', () => act(() => C.dealerBuy(c.id, me(), key()), c.name + ' gehört jetzt dir.'), c.price > bal()));
        if (!list.length) none(p, 'Der Hof ist gerade leer. Hier stehen Autos, die niemandem gehören, zum Beispiel wenn jemand eins verkauft.');
        if (host() && !list.length && C.dealerStock().length) p.append(btn('Autos auf den Hof stellen', () => act(() => C.dealerFill(), 'Der Hof ist wieder voll.')));
      } else {
        const list = myCars(); if (!list.length) return none(p, 'Du hast kein Auto zum Verkaufen.');
        for (const c of list) { const v = C.buybackPrice(c), lock = C.carLock(c.id); item(p, photo(c.photoId, c.id), c.name, [carLine(c), lock ? 'Steht gerade ' + (lock.type === 'auction' ? 'in der Burg zur Auktion' : 'auf dem Markt') : val(c)], sure(euro(v), 'Verkaufen?', () => act(() => C.sellToDealer(c.id, key()), c.name + ' verkauft, +' + euro(v) + '.'), !!lock || v <= 0)); }
      }
    };

    /* ---------- Marktplatz ---------- */
    const market = (p, s) => {
      const inc = C.state.offers.filter((o) => o.status === 'open' && o.b === me()), out = C.state.offers.filter((o) => o.status === 'open' && o.a === me()), pic = (q) => photo(q.photoId || (q.kind === 'car' && C.car(q.ref.carId) || {}).photoId, q.kind === 'car' ? q.ref.carId : q.id);
      const tab = tabs(p, s, [['buy', 'Kaufen'], ['sell', 'Anbieten'], ['swap', 'Tauschen', inc.length || '']]);
      if (tab === 'buy') {
        const list = C.state.products.filter((q) => q.active && q.sellerId !== me() && C.inStock(q) > 0); if (!list.length) return none(p, 'Gerade bietet niemand etwas an.');
        for (const q of list) { const u = C.unitPrice(q), c = q.kind === 'car' && C.car(q.ref.carId); item(p, pic(q), q.name, ['Von ' + C.playerName(q.sellerId), c ? val(c) : q.desc || (q.qty != null ? 'Noch ' + q.qty + ' Stück' : q.category)], sure(euro(u), 'Kaufen?', () => act(() => C.checkout(me(), [{ productId: q.id, qty: 1 }], key()), q.name + ' gekauft.'), u > bal())); }
      } else if (tab === 'sell') {
        const mine = C.state.products.filter((q) => q.sellerId === me() && q.active);
        for (const q of mine) item(p, pic(q), q.name, [C.inStock(q) > 0 ? euro(C.unitPrice(q)) : 'Ausverkauft'], btn('Wegnehmen', () => act(() => C.deleteProduct(q.id), q.name + ' ist nicht mehr im Angebot.'), false, 'mid soft'));
        p.append(el('h3', 'Neues Angebot')); const cars = freeCars(); pickOf(p, s, 'what', 'Was?', cars.map((c) => [c.id, c.name]).concat([['-', 'Etwas anderes']])); const other = s.what === '-';
        const go = btn('', () => { const a = amt(s.price), c = C.car(s.what), n = other ? s.item.trim() : c.name; act(() => { C.saveProduct(other ? { sellerId: me(), kind: 'item', name: n, price: a, qty: 1, category: 'Gegenstände' } : { sellerId: me(), kind: 'car', ref: { carId: c.id }, name: n, price: a, category: 'Autos' }); s.price = s.item = ''; }, n + ' ist jetzt im Angebot.'); }, false, 'go sm'), upd = () => { const a = amt(s.price), no = other && !(s.item || '').trim(); go.disabled = !a || no; go.textContent = no ? 'Namen eingeben' : !a ? 'Preis eingeben' : 'Für ' + euro(a) + ' anbieten'; };
        if (other) field(p, s, 'item', 'Name', { text: true, ph: 'z. B. 20 Kapla-Steine', max: 40, on: upd }); field(p, s, 'price', 'Preis', { ph: 'z. B. 800', on: upd }); p.append(go); upd();
      } else {
        const side = (cars, money) => cars.map((id) => (C.car(id) || { name: 'Auto' }).name).concat(money ? [euro(money)] : []).join(' und ') || 'nichts';
        for (const o of inc) item(p, null, C.playerName(o.a) + ' möchte tauschen', ['Du bekommst: ' + side(o.aCars, o.aMoney), 'Du gibst: ' + side(o.bCars, o.bMoney)], sure('Annehmen', 'Sicher?', () => act(() => C.acceptTrade(o.id), 'Getauscht.')), btn('Ablehnen', () => act(() => C.declineTrade(o.id), 'Abgelehnt.'), false, 'mid soft'));
        for (const o of out) item(p, null, 'Wartet auf ' + C.playerName(o.b), ['Du gibst: ' + side(o.aCars, o.aMoney), 'Du bekommst: ' + side(o.bCars, o.bMoney)], btn('Zurückziehen', () => act(() => C.declineTrade(o.id), 'Zurückgezogen.'), false, 'mid soft'));
        const m = mates(); if (!m.length) return none(p, 'Zum Tauschen brauchst du einen zweiten Spieler.');
        if (!m.some((q) => q.id === s.with)) s.with = m[0].id;
        p.append(el('h3', 'Neuer Tausch')); chips(p, 'Mit wem?', m.map((q) => [q.id, q.name]), s.with, (v) => { s.with = v; s.get = ''; });
        const theirs = C.state.cars.filter((c) => c.ownerId === s.with && !C.carLock(c.id)), off = O.mode === 'off', go = off ? sure('Jetzt tauschen', 'Sind beide einverstanden?', () => send(), false, 'go sm') : btn('Vorschlag schicken', () => send(), false, 'go sm');
        const send = () => { const d = { a: me(), b: s.with, aCars: s.give ? [s.give] : [], bCars: s.get ? [s.get] : [], aMoney: amt(s.gm), bMoney: amt(s.tm) }; act(() => { if (off) C.trade(Object.assign({ key: key() }, d)); else C.proposeTrade(d); s.give = s.get = s.gm = s.tm = ''; }, off ? 'Getauscht.' : 'Vorschlag geschickt.'); };
        const two = el('div', null, 'two'), a = el('div'), b = el('div'), upd = () => { go.disabled = !s.give && !s.get; }; two.append(a, b); pickOf(a, s, 'give', 'Du gibst', freeCars().map((c) => [c.id, c.name]), 'Kein Auto'); field(a, s, 'gm', 'und Geld', { ph: '0' }); pickOf(b, s, 'get', 'Du bekommst', theirs.map((c) => [c.id, c.name]), 'Kein Auto'); field(b, s, 'tm', 'und Geld', { ph: '0' }); p.append(two, go); upd();
      }
    };

    /* ---------- Burg: Auktionen ---------- */
    const castle = (p, s) => {
      const open = C.state.auctions.filter((a) => a.status === 'open' && C.car(a.carId));
      if (tabs(p, s, [['bid', 'Mitbieten', open.length || ''], ['new', 'Versteigern']]) === 'bid') {
        if (!open.length) return none(p, 'Gerade läuft keine Auktion. Du kannst selbst ein Auto versteigern.');
        for (const a of open) {
          const c = C.car(a.carId), hi = C.highestBid(a), own = a.sellerId === me(), top = hi && hi.playerId === me(), step = !hi || hi.amount < 1000 ? 50 : hi.amount < 10000 ? 200 : 1000, nx = hi ? hi.amount + step : Math.max(1, a.startPrice), k = 'bid' + a.id;
          const bid = (n) => act(() => { C.placeBid(a.id, me(), n); s[k] = ''; }, 'Du bietest ' + euro(n) + '.'), big = el('div', null, 'lot');
          item(big, photo(c.photoId, c.id), c.name, [carLine(c), val(c), own ? 'Deine Auktion' : 'Von ' + C.playerName(a.sellerId)]);
          big.append(el('p', hi ? (top ? 'Du führst mit ' : C.playerName(hi.playerId) + ' führt mit ') + euro(hi.amount) : 'Noch kein Gebot, Start bei ' + euro(a.startPrice), 'lead'));
          const r = el('div', null, 'btns');
          if (own) r.append(sure('Zuschlag geben', hi ? 'Für ' + euro(hi.amount) + '?' : 'Ohne Gebot beenden?', () => act(() => C.endAuction(a.id, key()), (o) => o && o.winner ? 'Verkauft an ' + C.playerName(o.winner.playerId) + ' für ' + euro(o.winner.amount) + '.' : 'Nicht verkauft.')), sure('Abbrechen', 'Wirklich abbrechen?', () => act(() => C.cancelAuction(a.id), 'Auktion abgebrochen.'), false, 'mid soft'));
          else if (!top) { r.append(btn(euro(nx) + ' bieten', () => bid(nx), nx > bal()), btn(euro(nx + step * 4) + ' bieten', () => bid(nx + step * 4), nx + step * 4 > bal(), 'mid soft')); }
          big.append(r); p.append(big);
        }
      } else {
        const cars = freeCars(); if (!cars.length) return none(p, 'Du hast kein freies Auto zum Versteigern.');
        pickOf(p, s, 'lot', 'Welches Auto?', cars.map((c) => [c.id, c.name])); const c = C.car(s.lot); item(p, photo(c.photoId, c.id), c.name, [carLine(c), 'Wert ' + euro(c.price)]);
        const go = btn('', () => { const a = amt(s.start); if (act(() => { C.createAuction(s.lot, a, ''); s.start = ''; s.tab = 'bid'; }, 'Die Auktion läuft. Du gibst am Ende selbst den Zuschlag.')) return; }, false, 'go sm'), upd = () => { const a = amt(s.start); go.disabled = !a; go.textContent = a ? 'Ab ' + euro(a) + ' versteigern' : 'Startpreis eingeben'; };
        field(p, s, 'start', 'Startpreis', { ph: 'z. B. 500', on: upd }); p.append(go); upd();
      }
    };

    /* ---------- Garage ---------- */
    const garage = (p, s) => {
      const info = g.info(); g.choose(info);
      if (info.players.length > 1) chips(p, 'Wer fährt?', info.players.map((q) => [q.id, q.name]), g.me() && me(), (v) => g.setMe(v));
      const mine = g.mine(); if (!g.me()) return none(p, 'Noch kein Spieler.');
      const tab = tabs(p, s, mine ? [['cars', 'Autos'], ['look', 'Aussehen'], ['shop', 'Werkstatt']] : [['cars', 'Autos']]);
      if (tab === 'cars') {
        const list = el('div', null, 'cars'); for (const q of g.cars()) { const b = btn(null, () => { g.setCar(q.id); sheet.draw(); }, false, 'pickc'), c = C.car(q.id); b.setAttribute('aria-pressed', String(!!mine && q.id === mine.id)); const t = el('span', q.name); t.append(carLine(c)); b.append(photo(q.photoId, q.id), t, el('small', '+' + g.bonus(q).toFixed(1).replace('.', ',') + ' Tempo')); list.append(b); }
        if (mine) p.append(list); else none(p, info.canScan ? 'Noch kein Auto. Scann dein erstes Spielzeugauto ein.' : 'Noch kein Auto. Kauf eins im Autohaus oder lass den Spielleiter deins einscannen.');
        if (info.canScan) p.append(btn('Auto einscannen', () => g.open('scan'), false, 'go sm'));
      } else if (tab === 'look') g.look(p, mine);
      else {
        const c = C.car(mine.id); item(p, photo(c.photoId, c.id), c.name, [carLine(c), val(c)]);
        const miss = 100 - c.condition, cost = C.repairCost(c, miss);
        item(p, null, 'Reparieren', [miss ? 'Zustand ' + c.condition + ' %' : 'Alles heil'], miss ? sure(euro(cost), 'Reparieren?', () => act(() => C.repairCar(c.id, miss, false, key()), c.name + ' ist wieder wie neu.'), cost > bal()) : null);
        for (const [k, n, t] of [['speed', 'Motor', 'Fährt schneller'], ['power', 'Superkraft', 'Mehr Stärke, etwas schneller'], ['armor', 'Panzerung', 'Für Kämpfe am Tisch']]) { const u = C.upgradeInfo(c, k); item(p, null, n + ', Stufe ' + u.level, [t], u.maxed ? el('small', 'Voll') : sure(euro(u.cost), 'Ausbauen?', () => act(() => C.upgradeCar(c.id, k, false, key()), n + ' ist jetzt Stufe ' + (u.level + 1) + '.'), u.cost > bal())); }
      }
    };

    /* ---------- Auto einscannen ---------- */
    const scan = (p, s) => {
      const d = s.draft;
      if (!d) {
        p.append(el('p', 'Fotografier dein Spielzeugauto von der Seite. Name, Superkraft und Seltenheit werden ausgelost, die Lackfarbe kommt vom Foto.'));
        for (const cam of [true, false]) { const l = el('label', cam ? 'Foto machen' : 'Aus Fotos wählen', cam ? 'go sm file' : 'mid soft file'), i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; if (cam) i.setAttribute('capture', 'environment'); i.className = 'vh';
          i.onchange = async () => { const f = i.files && i.files[0]; if (!f) return; l.firstChild.textContent = 'Einen Moment …'; try { const r = await U.compressImage(f, 900, 0.72); if (s.url) URL.revokeObjectURL(s.url); s.blob = r.blob; s.url = URL.createObjectURL(r.blob); s.draft = C.rollCar(); s.name = s.draft.name; sheet.draw(true); } catch (e) { console.warn(e); sheet.draw(); sheet.note('Das Foto ließ sich nicht öffnen.', true); } }; l.append(i); p.append(l); }
        return;
      }
      const im = document.createElement('img'), pw = C.power(d.powerId), r = C.rarity(d.rarity), tag = el('div', null, 'rar'); im.src = s.url; im.alt = 'Dein Auto'; im.className = 'shot'; tag.append(el('b', r.name), el('span', pw ? pw.name + ': ' + pw.desc : '')); tag.style.borderColor = r.color; p.append(im, tag); field(p, s, 'name', 'Name', { text: true, max: 40 });
      const go = btn('In die Garage', async () => { go.disabled = true; try { const id = s.photoId || (s.photoId = await C.savePhoto(s.blob)), n = (s.name || '').trim() || d.name, c = C.addCar(Object.assign({}, d, { name: n, photoId: id, ownerId: me() }), { key: 'scan-' + d.code }); URL.revokeObjectURL(s.url); for (const k in s) delete s[k]; g.setCar(c.id); g.open('cars'); sheet.note(c.name + ' steht in deiner Garage.'); } catch (e) { console.warn(e); sheet.draw(); sheet.note(e.message || String(e), true); } }, false, 'go sm'); p.append(el('small', 'Stärke ' + d.strength + ', Wert ' + euro(d.price)), go, btn('Anderes Foto', () => { URL.revokeObjectURL(s.url); for (const k in s) delete s[k]; sheet.draw(true); }, false, 'mid soft'));
    };

    /* ---------- Bergstation: Land ---------- */
    const station = (p) => {
      const m = C.state.map, list = m.plots.map((l) => ['plot', l]).concat(m.islands.map((l) => ['island', l]));
      if (!m.w || !m.h) { none(p, 'Ihr habt noch keine eigene Karte. Die fotografiert oder zeichnet der Spielleiter in der Verwaltung.'); return; }
      const cv = document.createElement('canvas'), k = Math.max(1, Math.floor(640 / Math.max(m.w, m.h))), x = cv.getContext('2d'), cells = C.mapCells(), hs = C.mapHeights(), LV = ['#8fce72', '#a5d47a', '#c5d983', '#e0d38a', '#d9b877', '#c49a68', '#b8a596', '#f4f1ea']; cv.width = m.w * k; cv.height = m.h * k; cv.className = 'map'; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Eure Karte');
      x.fillStyle = '#3aa7c9'; x.fillRect(0, 0, cv.width, cv.height); for (let i = 0; i < cells.length; i++) if (cells[i]) { x.fillStyle = LV[hs[i] || 0] || LV[7]; x.fillRect(i % m.w * k, (i / m.w | 0) * k, k, k); }
      list.forEach(([kind, l], i) => { const own = l.ownerId === me(); if (kind === 'plot') { const pts = l.pts || [[l.x, l.y], [l.x + l.w, l.y], [l.x + l.w, l.y + l.h], [l.x, l.y + l.h]]; x.beginPath(); pts.forEach((q) => x.lineTo(q[0] * k, q[1] * k)); x.closePath(); x.fillStyle = own ? 'rgba(255,207,74,.6)' : l.ownerId ? 'rgba(125,107,176,.5)' : 'rgba(255,255,255,.35)'; x.fill(); x.strokeStyle = '#3b2415'; x.lineWidth = 3; x.stroke(); } });
      list.forEach(([, l], i) => { const [a, b] = C.landCenter(l); x.fillStyle = l.ownerId === me() ? '#ffcf4a' : '#fff6e3'; x.strokeStyle = '#3b2415'; x.lineWidth = 3; x.beginPath(); x.arc(a * k, b * k, 17, 0, 7); x.fill(); x.stroke(); x.fillStyle = '#3b2415'; x.font = '700 20px Fredoka, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(i + 1, a * k, b * k + 1); });
      p.append(cv); if (!list.length) return none(p, 'Auf eurer Karte ist noch kein Land eingeteilt.');
      list.forEach(([kind, l], i) => { const v = C.landValue(l), sale = l.ownerId && l.ownerId !== me() && C.landOnSale(kind, l.id), u = sale ? C.unitPrice(sale) : v;
        item(p, null, (i + 1) + '. ' + l.name, [C.areaText(l), l.ownerId === me() ? 'Gehört dir' : l.ownerId ? 'Gehört ' + C.playerName(l.ownerId) : 'Frei'], l.ownerId === me() || (l.ownerId && !sale) ? null : sure(euro(u), 'Kaufen?', () => act(() => sale ? C.checkout(me(), [{ productId: sale.id, qty: 1 }], key()) : C.buyLand(kind, l.id, me(), key()), l.name + ' gehört jetzt dir.'), u > bal())); });
    };

    /* ---------- Leuchtturm: Wetter ---------- */
    const light = (p) => {
      if (!C.wx().on) return none(p, 'Das Wetter ist in diesem Spiel ausgeschaltet.');
      const wo = C.world(); p.append(el('div', C.weatherOf().name, 'wx'), el('p', 'Es ist ' + C.season().name + '. So sieht es gerade auch auf der Insel aus.'));
      const fx = C.weatherEffects(); if (fx.length) { p.append(el('h3', 'Am Tisch gilt')); const u = el('ul', null, 'fx'); fx.forEach((t) => u.append(el('li', t))); p.append(u); }
      if (host()) { chips(p, 'Wetter ändern', Object.keys(C.WEATHER).map((k) => [k, C.WEATHER[k].name]), wo.weather, (k) => act(() => C.setWeather(k))); chips(p, 'Jahreszeit', C.SEASONS.map((q) => [q.key, q.name]), wo.season, (k) => act(() => C.setSeason(k))); } else p.append(el('p', 'Ändern kann das Wetter nur der Spielleiter.', 'hint'));
    };

    /* ---------- Mitspieler: Spielcode und Freigaben ---------- */
    const wait = async (b, fn) => { const t = b.textContent; b.disabled = true; b.textContent = 'Verbinde …'; try { const r = await fn(); sheet.draw(); return r; } catch (e) { console.warn(e); b.disabled = false; b.textContent = t; sheet.note(e.message || String(e), true); } };
    const crew = (p, s) => {
      if (O.mode === 'off') {
        if (tabs(p, s, [['join', 'Mitspielen'], ['host', 'Spiel starten']]) === 'host') { p.append(el('p', 'Dein Handy wird Spielleiter. Die anderen geben den Spielcode ein und du lässt sie rein.')); const b = btn('Spielcode holen', () => wait(b, () => O.host()), !C.players().length, 'go sm'); p.append(b); return; }
        if (!s.meta) { const i = field(p, s, 'code', 'Spielcode', { ph: '6 Ziffern', max: 7 }); i.classList.add('code'); const b = btn('Spiel suchen', () => wait(b, async () => { s.meta = await O.lookup(s.code); }), false, 'go sm'); p.append(b); return; }
        const ps = s.meta.players || []; if (!ps.some((q) => q.id === s.who)) s.who = (ps[0] || {}).id; chips(p, 'Wer bist du?', ps.map((q) => [q.id, q.name]), s.who, (v) => { s.who = v; }); const b = btn('Mitspielen', () => wait(b, async () => { await O.join(s.code, s.who, /iPad/.test(navigator.userAgent) ? 'iPad' : /iPhone/.test(navigator.userAgent) ? 'iPhone' : 'Handy'); s.meta = null; }), !s.who, 'go sm'); p.append(b, btn('Anderer Code', () => { s.meta = null; sheet.draw(); }, false, 'mid soft')); return;
      }
      p.append(el('div', 'Spielcode', 'lab'), el('div', O.code, 'code big')); const st = O.status(); if (st && st.cls !== 'ok') p.append(el('p', st.text, 'hint'));
      if (O.mode === 'client') { p.append(el('p', O.approved ? 'Du spielst als ' + C.playerName(O.playerId) + '.' : 'Der Spielleiter muss dich noch reinlassen.'), sure('Spiel verlassen', 'Wirklich verlassen?', () => O.leave(), false, 'mid soft')); return; }
      const ds = Object.entries(O.devices || {}).filter(([, d]) => d.hello); if (!ds.length) none(p, 'Noch niemand dabei. Gib den Code an deine Mitspieler weiter.');
      for (const [id, d] of ds) { const ok = d.grant && d.grant.ok, q = C.player(ok ? d.grant.playerId : d.hello.playerId); if (!q) continue; item(p, null, q.name, [d.hello.name || 'Handy', ok ? 'Ist dabei' : 'Möchte mitspielen'], ok ? null : btn('Reinlassen', () => O.approve(id, q.id).then(() => sheet.note(q.name + ' ist dabei.')).catch((e) => sheet.note(e.message || String(e), true))), sure(ok ? 'Trennen' : 'Ablehnen', 'Sicher?', () => O.kick(id).catch((e) => sheet.note(e.message || String(e), true)), false, 'mid soft')); }
      p.append(sure('Online-Spiel beenden', 'Für alle beenden?', () => O.endHost(), false, 'mid soft'));
    };

    return {
      bank: { title: 'Bank', color: '#1f5f8b', cash: 1, fill: bank }, dealer: { title: 'Autohaus', color: '#b3341f', cash: 1, fill: dealer }, shops: { title: 'Marktplatz', color: '#2f7340', cash: 1, fill: market }, auctions: { title: 'Auktion in der Burg', color: '#7a4a24', cash: 1, fill: castle },
      cars: { title: 'Garage', color: '#5b4a8a', cash: 1, fill: garage }, scan: { title: 'Auto einscannen', color: '#5b4a8a', fill: scan }, world: { title: 'Bergstation', color: '#23696d', cash: 1, fill: station }, weather: { title: 'Leuchtturm', color: '#a63a4a', fill: light }, crew: { title: 'Mitspieler', color: '#1f5f8b', fill: crew }
    };
  };
})();
