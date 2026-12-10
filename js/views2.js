/* AutoVerse V2 – Seiten: Markt (Händler, Shops), Warenkorb, Arbeit, Einrichtungsassistent */
(function (AV) {
  'use strict';
  const U = AV.U, C = AV.C, D = AV.D, UI = AV.UI, esc = U.esc;
  const V = UI.views, A = UI.acts;
  UI.cart = UI.cart || { items: [] };

  const priceTag = (p) => {
    const unit = C.unitPrice(p), base = C.basePrice(p);
    if (unit === 0) return '<b class="pos">kostenlos</b>';
    return (p.discount ? '<s class="muted small">' + U.money(base) + '</s> ' : '') + '<b>' + U.money(unit) + '</b>';
  };
  const productIcon = (p) => (p.kind === 'car' ? '🚗' : p.kind === 'land' ? '🏝️' : ({ 'Kapla-Steine': '🧱', Baumaterial: '🪵', 'Gebäude': '🏠', 'Brücken': '🌉', Dienstleistungen: '🛠️', 'Gegenstände': '📦' }[p.category] || '🛍️'));
  const productPhoto = (p) => p.photoId || (p.kind === 'car' && C.car(p.ref.carId) ? C.car(p.ref.carId).photoId : null);
  UI.productCard = (p, own) => {
    const ph = productPhoto(p), stock = C.inStock(p);
    return '<button class="carcard" data-act="product" data-id="' + esc(p.id) + '">' +
      '<div class="ph">' + (ph ? '<img data-photo="' + esc(ph) + '" alt="">' : productIcon(p)) +
      '<span class="rb"><span class="badge">' + esc(p.category) + '</span></span>' +
      (p.discount ? '<span class="pw" style="width:auto;padding:0 8px;font-size:12px;font-weight:800;background:#ff5d73">−' + p.discount + ' %</span>' : '') +
      (stock === 0 ? '<span class="lock badge">ausverkauft</span>' : !p.active ? '<span class="lock badge">pausiert</span>' : '') + '</div>' +
      '<div class="b"><div class="n">' + esc(p.name) + '</div><div class="m"><span>' + (stock === Infinity ? '∞' : stock + ' Stk.') + '</span>' + priceTag(p) + '</div></div></button>';
  };
  const cartCount = () => UI.cart.items.reduce((a, i) => a + i.qty, 0);
  const cartClean = () => { UI.cart.items = UI.cart.items.filter((i) => { const p = C.product(i.productId); return p && p.active && C.inStock(p) > 0; }); };

  /* =================== Markt =================== */
  V.market = () => {
    const tab = UI.marketTab = ['dealer', 'shops', 'trade', 'auctions'].includes(UI.marketTab) ? UI.marketTab : 'dealer';
    const old = UI.views._marketV1(); // Handel & Auktionen aus V1 weiterverwenden
    let body = '';
    if (tab === 'dealer') body = dealerBody();
    if (tab === 'shops') body = shopsBody();
    if (tab === 'trade' || tab === 'auctions') body = old.body;
    cartClean();
    const n = cartCount();
    return {
      title: 'Markt',
      html: '<div class="seg">' + [['dealer', '🏪 Händler'], ['shops', '🛍️ Shops'], ['trade', '🤝 Handel'], ['auctions', '🔨 Auktion']].map(([k, l]) => '<button data-act="mtab" data-k="' + k + '" class="' + (tab === k ? 'on' : '') + '">' + l + '</button>').join('') + '</div>' + body +
        (n ? '<button class="fab" style="width:auto;padding:0 18px;font-size:16px;font-weight:800" data-act="cart">🛒 ' + n + ' · Kasse</button>' : ''),
      acts: Object.assign({}, old.acts, { mtab: (t) => { UI.marketTab = t.dataset.k; UI.render(); } }, marketActs),
      mount: (el) => { if (old.mount) old.mount(el); const q = U.$('[data-sq]', el); if (q) q.addEventListener('input', U.debounce(() => { UI.shopQ = q.value; UI.render(true); const n2 = U.$('[data-sq]'); n2.focus(); n2.setSelectionRange(n2.value.length, n2.value.length); }, 250)); }
    };
  };

  function dealerBody() {
    const s = C.state; const offer = C.dealerOffer(); const stock = C.dealerStock();
    const slots = s.settings.dealerSlots;
    if (offer.length < Math.min(slots, stock.length)) setTimeout(() => C.dealerFill(), 0);
    return '<div class="card hl"><div class="row"><div class="grow"><b>Neutraler Autohändler</b><div class="small muted">Gehört keinem Spieler · Einnahmen gehen an die Weltbank<br>Bestand: ' + stock.length + ' Autos · im Angebot: ' + offer.length + ' / ' + slots + '</div></div>' +
      '<button class="btn sm" data-act="dRefresh"' + (stock.length > offer.length || offer.length ? '' : ' disabled') + '>🔄 Neu</button></div></div>' +
      (offer.length ? '<div class="cars">' + offer.map((c) => UI.carCard(c).replace('data-go="car-' + esc(c.id) + '"', 'data-act="dBuy" data-id="' + esc(c.id) + '"')).join('') + '</div>'
        : UI.empty('🏪', stock.length ? 'Angebot wird aufgefüllt …' : 'Der Händler hat keine Autos. Neu gescannte Autos kannst du direkt dem Händler geben.', '<button class="btn pri" data-go="scan">📸 Auto scannen</button>')) +
      (stock.length ? '<details class="card" style="margin-top:14px"><summary style="cursor:pointer;font-weight:700">Gesamter Bestand (' + stock.length + ')</summary><div class="list" style="margin-top:10px">' + stock.map((c) => '<button class="item" data-go="car-' + esc(c.id) + '">' + UI.carRow(c, '<div class="r">' + U.money(c.price) + (s.dealer.offer.includes(c.id) ? '<div class="small pos">im Angebot</div>' : '') + '</div>') + '</button>').join('') + '</div></details>' : '');
  }

  function shopsBody() {
    const ap = UI.activePlayer(), s = C.state, q = (UI.shopQ || '').toLowerCase(), cat = UI.shopCat || '';
    if (!C.players().length) return UI.empty('👥', 'Lege zuerst Spieler an.', '<button class="btn pri" data-act="addPlayer">Spieler anlegen</button>');
    const match = (p) => (!q || p.name.toLowerCase().includes(q) || (p.desc || '').toLowerCase().includes(q)) && (!cat || p.category === cat);
    const cats = Array.from(new Set(s.products.map((p) => p.category)));
    let html = '<div class="btnrow" style="margin-bottom:12px"><button class="btn pri" data-act="newProduct">＋ Angebot erstellen</button><button class="btn" data-act="salesLog">📜 Verkäufe</button></div>' +
      '<input class="in" type="search" placeholder="🔍 In allen Shops suchen" data-sq value="' + esc(UI.shopQ || '') + '">' +
      (cats.length > 1 ? '<div class="chips" style="margin:10px 0"><button data-act="scat" data-k="" class="' + (!cat ? 'on' : '') + '">Alle</button>' + cats.map((c) => '<button data-act="scat" data-k="' + esc(c) + '" class="' + (cat === c ? 'on' : '') + '">' + esc(c) + '</button>').join('') + '</div>' : '<div style="height:10px"></div>');
    const order = C.players().slice().sort((a, b) => (ap && a.id === ap.id ? -1 : ap && b.id === ap.id ? 1 : 0));
    let any = false;
    order.forEach((p) => {
      const ps = s.products.filter((x) => x.sellerId === p.id && match(x) && (x.active || (ap && ap.id === p.id)));
      const mine = ap && ap.id === p.id;
      if (!ps.length && !mine) return; any = any || ps.length > 0;
      html += '<div class="sec" style="margin-top:14px"><h2 class="row" style="gap:8px">' + UI.avatar(p, 'sm') + esc(mine ? 'Mein Shop · ' + p.name : 'Shop von ' + p.name) + '</h2></div>' +
        (ps.length ? '<div class="cars">' + ps.map((x) => UI.productCard(x, mine)).join('') + '</div>' : '<div class="empty small">Noch keine Angebote. Tippe auf „Angebot erstellen“.</div>');
    });
    if (!any && !ap) html += UI.empty('🛍️', 'Noch keine Angebote in den Shops.');
    return html;
  }

  const marketActs = {
    dRefresh: () => UI.run(() => C.dealerRefresh(), 'Angebot neu gemischt'),
    dBuy: (t) => {
      const c = C.car(t.dataset.id); if (!c) return; const pw = C.power(c.powerId), key = U.uid('k'), ap = UI.activePlayer();
      const s = UI.sheet('<h2>Beim Händler kaufen</h2><div class="list" style="margin-bottom:12px"><button class="item" data-act="open">' + UI.carRow(c, '<span class="muted">›</span>') + '</button></div>' +
        '<p class="small muted">' + esc(pw ? pw.icon + ' ' + pw.name : '') + ' · Stärke ' + c.strength + ' · Zustand ' + c.condition + ' %</p>' +
        '<label class="f"><span>Käufer</span></label>' + UI.playerChips('buyer', ap ? ap.id : null, { balance: true }) +
        '<div class="summary" style="margin-top:14px"><div class="line"><span>Preis</span><b>' + U.money(c.price) + '</b></div><div class="line small muted"><span>Geld geht an</span><span>die Bank (neutral)</span></div></div><div class="err"></div>' +
        '<button class="btn pri block" style="margin-top:12px" data-act="ok">Kauf bestätigen</button>', {
        acts: {
          open: () => { s.close(); UI.go('car', c.id); },
          ok: (b) => UI.once(b, () => UI.tryForm(s.el, () => { const tx = C.dealerBuy(c.id, UI.pickVal(s.el, 'buyer'), key); s.close(); UI.toast(c.name + ' gekauft', { action: 'Rückgängig', onAction: () => UI.run(() => C.reverse(tx.id), 'Kauf storniert') }); }))
        }
      });
    },
    scat: (t) => { UI.shopCat = t.dataset.k; UI.render(true); },
    newProduct: () => UI.productSheet(null),
    product: (t) => {
      const p = C.product(t.dataset.id); if (!p) return;
      const ap = UI.activePlayer();
      if (ap && ap.id === p.sellerId) UI.productSheet(p); else UI.buySheet(p);
    },
    cart: () => UI.cartSheet(),
    salesLog: () => {
      const sales = C.state.sales;
      UI.sheet('<h2>Verkaufsverlauf</h2>' + (sales.length ? '<div class="list">' + sales.slice(0, 150).map((x) => '<div class="item"><div class="mid"><div class="t">' + x.qty + '× ' + esc(x.name) + '</div><div class="s">' + esc(C.playerName(x.sellerId)) + ' → ' + esc(C.playerName(x.buyerId)) + ' · ' + esc(U.ago(x.ts)) + '</div></div><div class="r">' + (x.total ? U.money(x.total) : '<span class="pos">gratis</span>') + '</div></div>').join('') + '</div>' : UI.empty('📜', 'Noch nichts verkauft.')) + '<button class="btn ghost block" style="margin-top:12px" data-act="close">Schließen</button>');
    }
  };
  Object.assign(A, { product: marketActs.product, newProduct: (t) => UI.productSheet(null, t && t.dataset.pid ? { sellerId: t.dataset.pid } : null), cart: marketActs.cart });

  /* Angebot erstellen / bearbeiten – in wenigen Sekunden */
  UI.productSheet = (p, preset) => {
    const ap = UI.activePlayer();
    const isNew = !p;
    const d = p ? U.clone(p) : Object.assign({ sellerId: ap ? ap.id : null, kind: 'item', ref: null, name: '', price: '', qty: 1, desc: '', category: '', discount: 0, photoId: null, active: true }, preset || {});
    let photoId = d.photoId;
    const kindName = { item: 'Gegenstand / Dienstleistung', car: 'Registriertes Auto', land: 'Insel / Grundstück' };
    const refOptions = () => {
      if (!d.sellerId) return '';
      if (d.kind === 'car') { const cars = C.state.cars.filter((c) => c.ownerId === d.sellerId && (!C.carLock(c.id) || (p && C.carLock(c.id).id === p.id))); return '<label class="f"><span>Welches Auto?</span><select class="in" name="ref">' + (cars.length ? cars.map((c) => '<option value="' + esc(c.id) + '"' + (d.ref && d.ref.carId === c.id ? ' selected' : '') + '>' + esc(c.name + ' · Wert ' + U.money(c.price)) + '</option>').join('') : '<option value="">– keine freien Autos –</option>') + '</select></label>'; }
      if (d.kind === 'land') { const ls = C.allLandItems().filter((l) => l.ownerId === d.sellerId && (!C.landOnSale(C.landKind(l), l.id) || (p && C.landOnSale(C.landKind(l), l.id).id === p.id))); return '<label class="f"><span>Welches Gebiet?</span><select class="in" name="ref">' + (ls.length ? ls.map((l) => { const k = C.landKind(l); return '<option value="' + k + ':' + esc(l.id) + '"' + (d.ref && d.ref.id === l.id ? ' selected' : '') + '>' + esc((k === 'island' ? '🏝️ ' : '📐 ') + l.name + ' · Wert ' + U.money(C.landValue(l))) + '</option>'; }).join('') : '<option value="">– keine eigenen Gebiete –</option>') + '</select></label>'; }
      return '';
    };
    const s = UI.sheet('<h2>' + (isNew ? 'Neues Angebot' : 'Angebot bearbeiten') + '</h2><div data-f></div>', {
      acts: {
        cam: async (t) => { const f = await UI.pickPhoto(!!t.dataset.cam); if (!f) return; const r = await U.compressImage(f, 700, 0.7); photoId = await C.savePhoto(r.blob); read(); draw(); },
        nophoto: () => { photoId = null; read(); draw(); },
        free: () => { U.$('[name=price]', s.el).value = '0'; },
        save: (b) => UI.once(b, () => UI.tryForm(s.el, () => {
          read();
          if (d.kind !== 'item' && !d.ref) throw new C.GameError('Bitte auswählen, was verkauft wird.');
          const r = C.saveProduct(Object.assign({}, d, { id: p ? p.id : undefined, photoId }));
          s.close(); UI.toast(isNew ? '„' + r.name + '“ ist im Shop' : 'Gespeichert');
        })),
        pause: () => { UI.run(() => C.saveProduct(Object.assign({}, p, { active: !p.active }))); s.close(); },
        del: async () => { s.close(); if (await UI.confirm({ title: '„' + p.name + '“ löschen?', text: 'Das Angebot verschwindet aus dem Shop. Bisherige Verkäufe bleiben im Verlauf.', ok: 'Löschen', danger: true })) UI.run(() => C.deleteProduct(p.id), 'Angebot gelöscht'); }
      },
      onPick: (n, v) => { read(); if (n === 'seller') { d.sellerId = v; d.ref = null; } if (n === 'kind') { d.kind = v; d.ref = null; } draw(); }
    });
    function read() {
      const g = (n) => { const e = U.$('[name=' + n + ']', s.el); return e ? e.value : undefined; };
      if (g('name') !== undefined) {
        d.name = g('name'); d.price = g('price'); d.qty = g('qty'); d.desc = g('desc'); d.category = g('category'); d.discount = g('discount');
        const auto = U.$('[name=auto]', s.el); d.autoPrice = !!(auto && auto.checked);
        const ref = g('ref');
        if (ref !== undefined && ref !== '') d.ref = d.kind === 'car' ? { carId: ref } : { kind: ref.split(':')[0], id: ref.slice(ref.indexOf(':') + 1) };
      }
    }
    function draw() {
      const box = U.$('[data-f]', s.el);
      const ref = d.kind === 'car' && d.ref ? C.car(d.ref.carId) : null;
      box.innerHTML =
        (isNew ? '<label class="f"><span>Verkäufer</span></label>' + UI.playerChips('seller', d.sellerId, { companies: 'act' }) + '<div style="height:12px"></div>' : '') +
        (isNew ? '<div class="chips" data-pick="kind" style="margin-bottom:12px">' + Object.entries(kindName).map(([k, l]) => '<button type="button" data-val="' + k + '" class="' + (d.kind === k ? 'on' : '') + '">' + esc(l) + '</button>').join('') + '</div>' : '') +
        refOptions() +
        (d.kind === 'item' ? '<div class="row" style="margin-bottom:12px">' + (photoId ? '<img data-photo="' + esc(photoId) + '" style="width:64px;height:64px;border-radius:12px;object-fit:cover">' : '<span class="avatar" style="width:64px;height:64px;border-radius:12px">📦</span>') +
          '<button type="button" class="btn sm" data-act="cam" data-cam="1">📷</button><button type="button" class="btn sm" data-act="cam">🖼️</button>' + (photoId ? '<button type="button" class="btn sm ghost" data-act="nophoto">✕</button>' : '') + '</div>' : '') +
        '<label class="f"><span>Produktname</span><input class="in" name="name" maxlength="40" value="' + esc(d.name || (ref ? ref.name : '')) + '" placeholder="z. B. 10 Kapla-Steine" autocomplete="off"></label>' +
        '<div class="grid2"><label class="f"><span>Preis (€)</span><input class="in" name="price" inputmode="numeric" value="' + esc(d.price === '' || d.price == null ? (ref ? U.num(ref.price) : '') : U.num(d.price)) + '" placeholder="0"></label>' +
        (d.kind === 'item' ? '<label class="f"><span>Menge (leer = ∞)</span><input class="in" name="qty" inputmode="numeric" value="' + (d.qty == null ? '' : esc(d.qty)) + '"></label>' : '<input type="hidden" name="qty" value="1">') + '</div>' +
        '<div class="chips" style="margin:-4px 0 12px"><button type="button" data-act="free">Kostenlos</button></div>' +
        (d.kind === 'land' ? '<label class="switch"><span>Preis automatisch nach Fläche</span><input type="checkbox" name="auto"' + (d.autoPrice ? ' checked' : '') + '></label>' : '') +
        '<details' + (d.desc || d.discount > 0 || (d.category && d.category !== 'Sonstiges') ? ' open' : '') + '><summary class="small muted" style="cursor:pointer;margin-bottom:10px">Mehr: Kategorie, Rabatt, Beschreibung</summary>' +
        '<label class="f"><span>Kategorie (frei wählbar)</span><input class="in" name="category" list="cats" value="' + esc(d.category || (d.kind === 'car' ? 'Autos' : d.kind === 'land' ? 'Grundstücke' : '')) + '" placeholder="Sonstiges"><datalist id="cats">' + C.categories().map((c) => '<option value="' + esc(c) + '">').join('') + '</datalist></label>' +
        '<label class="f"><span>Rabatt in %</span><input class="in" name="discount" type="number" min="0" max="100" value="' + (Number(d.discount) || 0) + '"></label>' +
        '<label class="f"><span>Beschreibung (optional)</span><textarea class="in" name="desc" maxlength="300">' + esc(d.desc || '') + '</textarea></label></details>' +
        '<div class="err"></div><button class="btn pri block" data-act="save">' + (isNew ? 'Veröffentlichen' : 'Speichern') + '</button>' +
        (p ? '<div class="btnrow" style="margin-top:10px"><button class="btn" data-act="pause">' + (p.active ? '⏸️ Pausieren' : '▶️ Aktivieren') + '</button><button class="btn danger" data-act="del">Löschen</button></div>' : '');
      UI.bindPicks(box, (n, v) => { read(); if (n === 'seller') { d.sellerId = v; d.ref = null; } if (n === 'kind') { d.kind = v; d.ref = null; if (v !== 'item') d.qty = 1; } draw(); });
      UI.hydrate(box);
      const sel = U.$('[name=ref]', box);
      if (sel) sel.addEventListener('change', () => { read(); const c = d.kind === 'car' && d.ref ? C.car(d.ref.carId) : null; if (c) { U.$('[name=name]', box).value = c.name; U.$('[name=price]', box).value = U.num(c.price); } if (d.kind === 'land' && d.ref) { const l = C.landItem(d.ref.kind, d.ref.id); if (l) { U.$('[name=name]', box).value = l.name; U.$('[name=price]', box).value = U.num(C.landValue(l)); } } });
      if (sel && !d.ref && sel.value) sel.dispatchEvent(new Event('change'));
    }
    draw();
  };

  /* Kaufen: Menge wählen, sofort kaufen oder in den Warenkorb */
  UI.buySheet = (p) => {
    const ap = UI.activePlayer(), key = U.uid('k');
    const max = Math.min(99, C.inStock(p)); let qty = 1;
    const seller = C.player(p.sellerId);
    const ph = productPhoto(p);
    const s = UI.sheet('<h2>' + esc(p.name) + '</h2>' +
      (ph ? '<img data-photo="' + esc(ph) + '" style="width:100%;max-height:220px;object-fit:cover;border-radius:16px;margin-bottom:12px">' : '') +
      '<p class="small muted">' + esc(p.category) + ' · Shop von ' + esc(seller ? seller.name : '?') + ' · ' + (C.inStock(p) === Infinity ? 'unbegrenzt verfügbar' : C.inStock(p) + ' verfügbar') + '</p>' +
      (p.desc ? '<p style="white-space:pre-wrap">' + esc(p.desc) + '</p>' : '') +
      (p.kind === 'car' ? '<button class="btn sm ghost" data-act="carinfo">🚗 Fahrzeugdetails ansehen</button>' : '') +
      (max > 0 && p.active ? (p.kind === 'item' ? '<div class="row" style="margin:14px 0"><span class="grow">Menge</span><button class="btn sm" data-act="minus">−</button><b data-q style="min-width:34px;text-align:center;font-size:20px">1</b><button class="btn sm" data-act="plus">＋</button></div>' : '') +
        '<label class="f" style="margin-top:12px"><span>Käufer</span></label>' + UI.playerChips('buyer', ap && ap.id !== p.sellerId ? ap.id : null, { exclude: [p.sellerId], balance: true, companies: p.kind === 'item' ? 'act' : false }) +
        '<div class="summary" style="margin-top:14px" data-sum></div><div class="err"></div>' +
        '<div class="btnrow" style="margin-top:12px"><button class="btn" data-act="tocart">🛒 In den Warenkorb</button><button class="btn pri" data-act="buy">Sofort kaufen</button></div>'
        : '<div class="empty">Dieses Angebot ist gerade nicht verfügbar.</div>'), {
      acts: {
        carinfo: () => { s.close(); UI.go('car', p.ref.carId); },
        minus: () => { qty = Math.max(1, qty - 1); sum(); }, plus: () => { qty = Math.min(max, qty + 1); sum(); },
        tocart: () => {
          const ex = UI.cart.items.find((i) => i.productId === p.id);
          if (ex) ex.qty = Math.min(max, ex.qty + qty); else UI.cart.items.push({ productId: p.id, qty });
          s.close(); UI.toast('Im Warenkorb (' + cartCount() + ')', { action: 'Zur Kasse', onAction: () => UI.cartSheet() }); UI.render(true);
        },
        buy: (b) => UI.once(b, () => UI.tryForm(s.el, () => {
          const r = C.checkout(UI.pickVal(s.el, 'buyer'), [{ productId: p.id, qty }], key);
          s.close(); UI.toast('Gekauft' + (r.total ? ' für ' + U.money(r.total) : ''), r.tx ? { action: 'Rückgängig', onAction: () => UI.run(() => C.reverse(r.tx.id), 'Kauf storniert') } : {});
        }))
      },
      mount: () => sum()
    });
    function sum() { const q = U.$('[data-q]', s.el); if (q) q.textContent = qty; const box = U.$('[data-sum]', s.el); if (box) box.innerHTML = '<div class="line"><span>' + qty + ' × ' + (C.unitPrice(p) ? U.money(C.unitPrice(p)) : 'kostenlos') + (p.discount ? ' <span class="small pos">(−' + p.discount + ' %)</span>' : '') + '</span><b>' + U.money(C.unitPrice(p) * qty) + '</b></div>'; }
  };

  UI.cartSheet = () => {
    cartClean();
    const ap = UI.activePlayer(), key = U.uid('k');
    const s = UI.sheet('<h2>🛒 Warenkorb</h2><div data-c></div>', {
      acts: {
        rm: (t) => { UI.cart.items = UI.cart.items.filter((i) => i.productId !== t.dataset.id); draw(); UI.render(true); },
        clear: () => { UI.cart.items = []; s.close(); UI.render(true); },
        pay: (b) => UI.once(b, () => UI.tryForm(s.el, () => {
          const r = C.checkout(UI.pickVal(s.el, 'buyer'), UI.cart.items.map((i) => ({ productId: i.productId, qty: i.qty })), key);
          UI.cart.items = []; s.close(); UI.toast('Einkauf abgeschlossen' + (r.total ? ': ' + U.money(r.total) : ''), r.tx ? { action: 'Rückgängig', onAction: () => UI.run(() => C.reverse(r.tx.id), 'Einkauf storniert') } : {});
        }))
      }
    });
    function draw() {
      const items = UI.cart.items.map((i) => ({ i, p: C.product(i.productId) })).filter((x) => x.p);
      const total = items.reduce((a, x) => a + C.unitPrice(x.p) * x.i.qty, 0);
      U.$('[data-c]', s.el).innerHTML = items.length ?
        '<div class="list">' + items.map((x) => '<div class="item"><div class="mid"><div class="t">' + x.i.qty + '× ' + esc(x.p.name) + '</div><div class="s">Shop von ' + esc(C.playerName(x.p.sellerId)) + '</div></div><div class="r">' + U.money(C.unitPrice(x.p) * x.i.qty) + '</div><button class="btn sm ghost" data-act="rm" data-id="' + esc(x.p.id) + '" aria-label="Entfernen">✕</button></div>').join('') + '</div>' +
        '<div class="summary" style="margin:12px 0"><div class="line"><span>Summe</span><b style="font-size:20px">' + U.money(total) + '</b></div></div>' +
        '<label class="f"><span>Wer bezahlt?</span></label>' + UI.playerChips('buyer', ap ? ap.id : null, { balance: true, companies: 'act' }) +
        '<div class="err"></div><button class="btn pri block" style="margin-top:12px" data-act="pay">Alles kaufen</button><button class="btn ghost block" style="margin-top:8px" data-act="clear">Warenkorb leeren</button>'
        : UI.empty('🛒', 'Der Warenkorb ist leer.');
      UI.bindPicks(U.$('[data-c]', s.el));
    }
    draw();
  };

  /* Alte Laden-Aktionen auf den Universal Shop umleiten */
  A.newListing = (t, e, carId) => {
    const car = carId ? C.car(carId) : null;
    UI.productSheet(null, car ? { sellerId: car.ownerId, kind: 'car', ref: { carId }, name: car.name, price: car.price, category: 'Autos' } : { sellerId: t && t.dataset.pid });
  };
  A.editListing = (t) => { const p = C.product(t.dataset.id); if (p) UI.productSheet(p); };

  /* =================== Arbeit =================== */
  const STATUS = { open: 'offen', active: 'aktiv', done: 'erledigt', ended: 'beendet', cancelled: 'zurückgezogen' };
  UI.contractRow = (k) => {
    const pend = k.pending.reduce((a, p) => a + p.amount, 0);
    return '<button class="item" data-act="contract" data-id="' + esc(k.id) + '"><span class="avatar">' + (k.status === 'open' ? '📢' : k.status === 'active' ? '🧑‍🔧' : '✅') + '</span><div class="mid"><div class="t">' + esc(k.title) + ' <span class="tag">' + STATUS[k.status] + '</span></div>' +
      '<div class="s">' + esc(C.playerName(k.employerId)) + (k.employeeId ? ' → ' + esc(C.playerName(k.employeeId)) : ' sucht jemanden') + ' · ' + esc(C.PAY_TYPES[k.payType]) + (k.payType === 'round' && k.rounds ? ' (' + k.roundsPaid + '/' + k.rounds + ')' : '') + (pend ? ' · <span class="neg">offen ' + U.money(pend) + '</span>' : '') + '</div></div><div class="r">' + U.money(k.salary) + '</div></button>';
  };
  V.work = () => {
    const s = C.state, ks = s.contracts;
    const open = ks.filter((k) => k.status === 'open'), active = ks.filter((k) => k.status === 'active'), past = ks.filter((k) => ['done', 'ended', 'cancelled'].includes(k.status));
    const pend = ks.filter((k) => k.pending.length);
    const due = active.filter((k) => k.payType === 'round');
    return {
      title: 'Arbeit', parent: 'home',
      html: '<div class="card hl"><div class="row"><div class="grow"><div class="small muted">Aktuelle Spielrunde</div><div class="big-money">Runde ' + s.round + '</div><div class="small muted">' + due.length + ' Rundengehalt/-gehälter fällig bei der nächsten Runde (' + U.money(due.reduce((a, k) => a + k.salary, 0)) + ')</div></div></div>' +
        '<button class="btn pri block" style="margin-top:12px" data-act="nextRound">⏭️ Nächste Spielrunde</button></div>' +
        '<div class="btnrow"><button class="btn" data-act="newContract">📝 Arbeitsvertrag</button><button class="btn" data-act="newContract" data-job="1">📢 Auftrag ausschreiben</button></div>' +
        (pend.length ? '<div class="sec"><h2>⚠️ Offene Zahlungen</h2></div><div class="list">' + pend.map(UI.contractRow).join('') + '</div>' : '') +
        '<div class="sec"><h2>Offene Aufträge</h2></div>' + (open.length ? '<div class="list">' + open.map(UI.contractRow).join('') + '</div>' : UI.empty('📢', 'Keine offenen Aufträge.')) +
        '<div class="sec"><h2>Aktive Verträge</h2></div>' + (active.length ? '<div class="list">' + active.map(UI.contractRow).join('') + '</div>' : UI.empty('🧑‍🔧', 'Keine aktiven Verträge.')) +
        (past.length ? '<details class="card" style="margin-top:16px"><summary style="cursor:pointer;font-weight:700">Abgeschlossen (' + past.length + ')</summary><div class="list" style="margin-top:10px">' + past.slice(0, 60).map(UI.contractRow).join('') + '</div></details>' : '')
    };
  };
  A.nextRound = async () => {
    const s = C.state, due = s.contracts.filter((k) => k.status === 'active' && k.payType === 'round');
    const ok = await UI.confirm({ title: 'Runde ' + s.round + ' beenden?', html: '<p class="muted">Danach beginnt Runde ' + (s.round + 1) + '.</p>' + (due.length ? '<div class="summary">' + due.map((k) => '<div class="line"><span>' + esc(C.playerName(k.employerId)) + ' → ' + esc(C.playerName(k.employeeId)) + '<br><span class="small muted">' + esc(k.title) + '</span></span><b>' + U.money(k.salary) + '</b></div>').join('') + '</div><p class="small muted">Reicht das Guthaben nicht, bleibt das Gehalt als offene Zahlung stehen.</p>' : '<p class="small muted">Es sind keine Rundengehälter fällig.</p>') + (s.settings.baseSalaryOn ? (() => { const need = C.players().reduce((a, p) => a + C.salaryOf(p), 0); return '<p class="small">🏦 Grundgehalt aus der Weltbank: <b>' + U.money(need) + '</b> (Reserve ' + U.money(s.bank.balance) + ')' + (need > s.bank.balance ? ' <span class="neg">· reicht nicht, wird gleichmäßig gekürzt</span>' : '') + '</p>'; })() : '<p class="small muted">Grundgehalt ist ausgeschaltet.</p>') + (UI.roundExtra ? UI.roundExtra() : ''), ok: 'Nächste Runde' });
    if (!ok) return;
    const r = UI.run(() => C.nextRound());
    if (r) UI.toast('Runde ' + (r.round + 1) + ' · ' + r.paid + ' Gehälter gezahlt' + (r.pending ? ', ' + r.pending + ' offen' : '') + (r.base && r.base.paid ? ' · Grundgehalt ' + U.money(r.base.sum) + (r.base.short ? ' (gekürzt)' : '') : r.base && !r.base.off ? ' · kein Grundgehalt (Weltbank leer)' : '') + (UI.roundExtraToast ? UI.roundExtraToast(r) : ''), { ms: 5000 });
  };
  A.newContract = (t) => UI.contractSheet(null, t && t.dataset.job ? { job: true } : { employerId: t && t.dataset.employer, employeeId: t && t.dataset.employee });
  A.contract = (t) => UI.contractDetail(t.dataset.id);

  UI.contractSheet = (k, opts) => {
    opts = opts || {}; const ap = UI.activePlayer();
    const job = k ? !k.employeeId && k.status === 'open' : !!opts.job;
    const d = k ? U.clone(k) : { employerId: opts.employerId || (ap ? ap.id : null), employeeId: opts.employeeId || null, title: '', desc: '', salary: '', payType: job ? 'task' : 'round', rounds: '' };
    const s = UI.sheet('<h2>' + (k ? 'Vertrag ändern' : job ? 'Auftrag ausschreiben' : 'Neuer Arbeitsvertrag') + '</h2>' +
      (k ? '' : '<label class="f"><span>Arbeitgeber (zahlt)</span></label>' + UI.playerChips('employer', d.employerId, { companies: 'act' }) + '<div style="height:12px"></div>' +
        (job ? '' : '<label class="f"><span>Mitarbeiter (bekommt Geld)</span></label>' + UI.playerChips('employee', d.employeeId) + '<div style="height:12px"></div>')) +
      '<label class="f"><span>Tätigkeit</span><input class="in" name="title" list="jobs" value="' + esc(d.title) + '" maxlength="50" placeholder="z. B. Brücke bauen"><datalist id="jobs">' + C.JOB_EXAMPLES.map((j) => '<option value="' + esc(j) + '">').join('') + '</datalist></label>' +
      '<label class="f"><span>Aufgabenbeschreibung (optional)</span><textarea class="in" name="desc" maxlength="300">' + esc(d.desc || '') + '</textarea></label>' +
      UI.amountField('salary', d.salary, 'Gehalt / Bezahlung', [100, 500, 1000, 5000]) +
      '<label class="f"><span>Zahlungsart</span><select class="in" name="payType">' + Object.entries(C.PAY_TYPES).map(([v, l]) => '<option value="' + v + '"' + (d.payType === v ? ' selected' : '') + '>' + esc(l) + '</option>').join('') + '</select></label>' +
      '<label class="f" data-rounds><span>Vertragsdauer in Runden (leer = unbegrenzt)</span><input class="in" name="rounds" type="number" min="1" value="' + (d.rounds || '') + '"></label>' +
      '<p class="small muted">Bonuszahlungen sind bei jedem aktiven Vertrag jederzeit möglich.</p><div class="err"></div>' +
      '<button class="btn pri block" data-act="ok">' + (k ? 'Änderung speichern' : job ? 'Auftrag veröffentlichen' : 'Vertrag bestätigen') + '</button>', {
      mount: (el) => { const pt = U.$('[name=payType]', el), r = U.$('[data-rounds]', el); const f = () => { r.hidden = pt.value !== 'round'; }; pt.addEventListener('change', f); f(); },
      acts: {
        ok: (b) => UI.once(b, () => UI.tryForm(s.el, () => {
          const g = (n) => U.$('[name=' + n + ']', s.el).value;
          const data = { id: k ? k.id : undefined, employerId: k ? k.employerId : UI.pickVal(s.el, 'employer'), employeeId: k ? k.employeeId : (job ? null : UI.pickVal(s.el, 'employee')), title: g('title'), desc: g('desc'), salary: g('salary'), payType: g('payType'), rounds: g('payType') === 'round' ? g('rounds') : '' };
          if (!data.employerId) throw new C.GameError('Bitte den Arbeitgeber wählen.');
          if (!job && !data.employeeId) throw new C.GameError('Bitte den Mitarbeiter wählen.');
          C.saveContract(data); s.close(); UI.toast(k ? 'Vertrag geändert' : job ? 'Auftrag veröffentlicht' : 'Vertrag geschlossen');
        }))
      }
    });
  };
  UI.contractDetail = (id) => {
    const s = UI.sheet('<div data-k></div>', {
      acts: {
        pay: (b) => UI.once(b, () => UI.tryForm(s.el, () => { const r = C.payContract(id, b.dataset.k, null, U.uid('k')); UI.toast(r.pending ? 'Zu wenig Guthaben – als offene Zahlung gespeichert' : 'Bezahlt', r.pending ? { bad: true } : {}); draw(); return false; })),
        bonus: (b) => UI.once(b, () => UI.tryForm(s.el, () => { const r = C.payContract(id, 'bonus', U.$('[name=bonus]', s.el).value, U.uid('k')); UI.toast(r.pending ? 'Bonus als offene Zahlung gespeichert' : 'Bonus gezahlt'); draw(); return false; })),
        pend: (b) => UI.once(b, () => UI.tryForm(s.el, () => { C.payPending(id, b.dataset.id); UI.toast('Nachgezahlt'); draw(); return false; })),
        accept: (b) => UI.once(b, () => UI.tryForm(s.el, () => { C.acceptJob(id, UI.pickVal(s.el, 'taker')); UI.toast('Auftrag angenommen'); draw(); return false; })),
        edit: () => { s.close(); UI.contractSheet(C.contract(id)); },
        end: async () => { const k = C.contract(id); if (await UI.confirm({ title: k.status === 'open' ? 'Auftrag zurückziehen?' : 'Vertrag beenden?', text: 'Offene Zahlungen bleiben bestehen und können weiter beglichen werden.', ok: 'Beenden', danger: true })) { UI.run(() => C.endContract(id)); draw(); } }
      }
    });
    function draw() {
      const k = C.contract(id); if (!k) { s.close(); return; }
      const act = k.status === 'active';
      U.$('[data-k]', s.el).innerHTML = '<h2>' + esc(k.title) + ' <span class="tag">' + STATUS[k.status] + '</span></h2>' +
        '<div class="summary"><div class="line"><span>Arbeitgeber</span><b>' + esc(C.playerName(k.employerId)) + '</b></div><div class="line"><span>Mitarbeiter</span><b>' + esc(k.employeeId ? C.playerName(k.employeeId) : '– noch offen –') + '</b></div>' +
        '<div class="line"><span>Bezahlung</span><b>' + U.money(k.salary) + '</b></div><div class="line"><span>Zahlungsart</span><b>' + esc(C.PAY_TYPES[k.payType]) + '</b></div>' +
        (k.payType === 'round' ? '<div class="line"><span>Runden bezahlt</span><b>' + k.roundsPaid + (k.rounds ? ' / ' + k.rounds : '') + '</b></div>' : '') + '</div>' +
        (k.desc ? '<p style="white-space:pre-wrap">' + esc(k.desc) + '</p>' : '') + '<div class="err"></div>' +
        (k.status === 'open' ? '<div class="card" style="margin-top:12px"><b>Auftrag annehmen</b><label class="f" style="margin-top:8px"><span>Wer übernimmt?</span></label>' + UI.playerChips('taker', null, { exclude: [k.employerId] }) + '<button class="btn pri block" style="margin-top:10px" data-act="accept">Annehmen</button></div>' : '') +
        (act ? '<div class="stack" style="margin-top:12px">' +
          (k.payType === 'task' ? '<button class="btn pri block" data-act="pay" data-k="task">✅ Erledigt – ' + U.money(k.salary) + ' auszahlen</button>' : '') +
          (k.payType === 'once' ? '<button class="btn pri block" data-act="pay" data-k="once">💶 ' + U.money(k.salary) + ' einmalig auszahlen</button>' : '') +
          (k.payType === 'manual' ? '<button class="btn pri block" data-act="pay" data-k="manual">💶 Gehalt auszahlen (' + U.money(k.salary) + ')</button>' : '') +
          (k.payType === 'round' ? '<p class="small muted">Wird automatisch bei „Nächste Spielrunde“ gezahlt.</p>' : '') +
          '<div class="row"><input class="in amount" name="bonus" inputmode="numeric" placeholder="Bonus €" style="font-size:18px"><button class="btn" data-act="bonus">🎁 Bonus</button></div></div>' : '') +
        (k.pending.length ? '<div class="sec"><h2>Offene Zahlungen</h2></div><div class="list">' + k.pending.map((p) => '<div class="item"><div class="mid"><div class="t">' + esc(p.reason) + '</div><div class="s">seit ' + esc(U.ago(p.created)) + '</div></div><b>' + U.money(p.amount) + '</b><button class="btn sm pri" data-act="pend" data-id="' + esc(p.id) + '">Zahlen</button></div>').join('') + '</div>' : '') +
        (k.payments.length ? '<div class="sec"><h2>Zahlungen</h2></div><div class="list">' + k.payments.map((p) => '<div class="item"><div class="mid"><div class="t">' + esc(p.reason) + '</div><div class="s">' + esc(U.dateLong(p.ts)) + '</div></div><b class="pos">' + U.money(p.amount) + '</b></div>').join('') + '</div>' : '') +
        '<div class="sec"><h2>Verlauf</h2></div><div class="list">' + k.history.map((h) => '<div class="item"><div class="mid"><div class="small">' + esc(h.text) + '</div><div class="s">' + esc(U.dateLong(h.ts)) + '</div></div></div>').join('') + '</div>' +
        (act || k.status === 'open' ? '<div class="btnrow" style="margin-top:14px"><button class="btn" data-act="edit">✏️ Ändern</button><button class="btn danger" data-act="end">' + (k.status === 'open' ? 'Zurückziehen' : 'Beenden') + '</button></div>' : '');
      UI.bindPicks(s.el); UI.bindAmounts(s.el);
    }
    draw();
  };

  /* Profil-Bereich "Arbeit und Mitarbeiter" */
  UI.playerWork = (pid) => {
    const ks = C.state.contracts;
    const asEmp = ks.filter((k) => k.employerId === pid), asWorker = ks.filter((k) => k.employeeId === pid);
    const pend = C.pendingTotal(pid);
    const earned = asWorker.reduce((a, k) => a + k.payments.reduce((b, p) => b + p.amount, 0), 0);
    const paid = asEmp.reduce((a, k) => a + k.payments.reduce((b, p) => b + p.amount, 0), 0);
    const sec = (title, list, empty) => '<div class="sec"><h2>' + title + '</h2></div>' + (list.length ? '<div class="list">' + list.map(UI.contractRow).join('') + '</div>' : '<div class="empty small">' + empty + '</div>');
    return '<div class="grid3"><div class="stat"><div class="v small">' + U.money(earned) + '</div><div class="l">verdient</div></div><div class="stat"><div class="v small">' + U.money(paid) + '</div><div class="l">gezahlt</div></div><div class="stat"><div class="v small ' + (pend ? 'neg' : '') + '">' + U.money(pend) + '</div><div class="l">schuldet noch</div></div></div>' +
      '<div class="btnrow" style="margin-top:12px"><button class="btn" data-act="newContract" data-employer="' + esc(pid) + '">📝 Jemanden einstellen</button><button class="btn" data-go="work">Alle Aufträge</button></div>' +
      sec('Eigene Mitarbeiter', asEmp.filter((k) => k.status === 'active'), 'Keine.') +
      sec('Eigene Arbeitgeber', asWorker.filter((k) => k.status === 'active'), 'Keine.') +
      sec('Eigene offene Aufträge', asEmp.filter((k) => k.status === 'open'), 'Keine.') +
      sec('Abgeschlossen', asEmp.concat(asWorker).filter((k) => ['done', 'ended', 'cancelled'].includes(k.status)), 'Noch nichts.');
  };

  /* =================== Einrichtungsassistent =================== */
  V.setup = () => {
    const s = C.state;
    if (C.players().length) return { title: 'Einrichtung', parent: 'home', html: UI.empty('✅', 'Dieser Spielstand ist bereits eingerichtet. Der Assistent ist für neue Spielstände gedacht und verteilt bestehende Spiele nie neu.', '<button class="btn pri" data-go="home">Zur Zentrale</button>') };
    const d = UI.setupDraft = UI.setupDraft && UI.setupDraft.saveId === s.id ? UI.setupDraft : { saveId: s.id, n: 2, names: [], capital: 10000, bankStart: 100000, startCars: s.settings.startCars || 2, slots: s.settings.dealerSlots || 5, plan: null };
    while (d.names.length < d.n) d.names.push('');
    const pool = C.dealerStock();
    const need = d.n * d.startCars;
    if (!d.plan || d.planKey !== pool.length + ':' + d.n + ':' + d.startCars) { d.plan = C.planDistribution(d.names.map((_, i) => i), d.startCars, pool); d.planKey = pool.length + ':' + d.n + ':' + d.startCars; }
    const sums = d.plan ? d.plan.groups.map((g) => g.reduce((a, c) => a + c.price, 0)) : [];
    return {
      title: 'Neues Spiel einrichten', parent: 'home',
      html: '<div class="card"><h3>1 · Spieler</h3><div class="row" style="margin:10px 0"><span class="grow">Anzahl</span><button class="btn sm" data-act="sn" data-d="-1">−</button><b style="min-width:30px;text-align:center;font-size:20px">' + d.n + '</b><button class="btn sm" data-act="sn" data-d="1">＋</button></div>' +
        d.names.slice(0, d.n).map((nm, i) => '<input class="in" data-name="' + i + '" placeholder="Name Spieler ' + (i + 1) + '" value="' + esc(nm) + '" maxlength="30" style="margin-bottom:8px">').join('') + '</div>' +
        '<div class="card"><h3>2 · Geld und Autos</h3><div class="grid3" style="margin-top:10px"><label class="f"><span>Startkapital</span><input class="in" data-v="capital" inputmode="numeric" value="' + U.num(d.capital) + '"></label><label class="f"><span>Startautos</span><input class="in" data-v="startCars" type="number" min="0" max="10" value="' + d.startCars + '"></label><label class="f"><span>Händler zeigt</span><input class="in" data-v="slots" type="number" min="0" max="30" value="' + d.slots + '"></label></div><label class="f"><span>🏦 Startgeld der Weltbank (für Grundgehalt und Ankäufe)</span><input class="in" data-v="bankStart" inputmode="numeric" value="' + U.num(d.bankStart) + '"></label></div>' +
        '<div class="card"><h3>3 · Echte Autos erfassen</h3><p class="small muted">Im Spielstand sind <b>' + pool.length + '</b> Autos. Für ' + d.n + ' × ' + d.startCars + ' Startautos braucht es ' + need + '.' + (pool.length < need ? ' <span class="neg">Es fehlen ' + (need - pool.length) + '.</span>' : ' Der Rest (' + (pool.length - need) + ') geht an den Händler.') + '</p>' +
        '<div class="stack"><button class="btn block" data-act="batch">🖼️ Mehrere Fotos auf einmal wählen</button><button class="btn block" data-act="batch" data-cam="1">📷 Ein Auto fotografieren</button><button class="btn ghost block" data-act="copyCars">Autos aus anderem Spielstand übernehmen</button></div></div>' +
        '<div class="card"><h3>4 · Faire Verteilung</h3>' + (d.startCars && pool.length ? d.plan.groups.map((g, i) => '<div class="row" style="padding:8px 0;border-bottom:1px solid rgba(255,255,255,.05)"><b style="width:90px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(d.names[i] || 'Spieler ' + (i + 1)) + '</b><span class="grow small muted">' + (g.map((c) => esc(c.name)).join(', ') || '–') + '</span><b>' + U.money(sums[i]) + '</b></div>').join('') +
          '<p class="small muted">Unterschied zwischen höchstem und niedrigstem Wert: <b>' + U.money(d.plan.spread) + '</b></p><button class="btn block" data-act="reroll">🎲 Neu verteilen</button>' : '<p class="small muted">Keine Startautos – alle Autos gehen an den Händler.</p>') + '</div>' +
        '<div class="err"></div><button class="btn pri block" style="min-height:58px;font-size:18px" data-act="start">🚀 Spiel starten</button>' +
        '<button class="btn ghost block" style="margin-top:10px" data-act="skip">Assistent überspringen</button>',
      mount: (el) => {
        U.$$('[data-name]', el).forEach((i) => i.addEventListener('input', () => { d.names[Number(i.dataset.name)] = i.value; }));
        U.$$('[data-v]', el).forEach((i) => i.addEventListener('change', () => {
          const k = i.dataset.v, v = k === 'capital' || k === 'bankStart' ? U.parseAmount(i.value) : Math.round(Number(i.value));
          if (!Number.isFinite(v) || v < 0) return UI.toast('Ungültiger Wert', { bad: true });
          d[k] = v; if (k === 'startCars') d.plan = null; UI.render(true);
        }));
      },
      acts: {
        sn: (t) => { d.n = U.clamp(d.n + Number(t.dataset.d), 1, 12); d.plan = null; UI.render(true); },
        reroll: () => { d.plan = null; d.planKey = null; UI.render(true); },
        batch: async (t) => {
          const files = await pickFiles(!t.dataset.cam, !!t.dataset.cam);
          if (!files.length) return;
          let n = 0;
          for (const f of files) {
            UI.toast('Auto ' + (n + 1) + ' von ' + files.length + ' wird erfasst …', { ms: 60000 });
            try { const r = await U.compressImage(f, 900, 0.72); const photoId = await C.savePhoto(r.blob); C.addCar(Object.assign(C.rollCar(), { photoId })); n++; } catch (e) { console.error(e); }
          }
          d.plan = null; UI.toast(n + ' Auto(s) erfasst'); UI.render(true);
        },
        copyCars: async () => {
          const saves = (await C.listSaves()).filter((x) => !x.deleted && x.id !== C.state.id && x.cars > 0);
          if (!saves.length) return UI.toast('Kein anderer Spielstand mit Autos gefunden.', { bad: true });
          const sh = UI.sheet('<h2>Autos übernehmen</h2><p class="small muted">Die Autos werden kopiert (mit Foto, Superkraft und Wert). Im anderen Spielstand ändert sich nichts.</p>' + saves.map((x) => '<button class="item" data-act="pick" data-id="' + esc(x.id) + '"><div class="mid"><div class="t">' + esc(x.name) + '</div><div class="s">' + x.cars + ' Autos</div></div></button>').join(''), {
            acts: { pick: (b) => { sh.close(); UI.runAsync(async () => { const n = await C.copyCarsFrom(b.dataset.id); d.plan = null; UI.toast(n + ' Autos übernommen'); UI.render(true); }); } }
          });
        },
        start: (b) => UI.once(b, () => UI.tryForm(U.$('main'), () => {
          const names = d.names.slice(0, d.n);
          C.runSetup({ players: names, startCapital: d.capital, bankStart: d.bankStart, startCars: d.startCars, dealerSlots: d.slots, plan: d.startCars ? d.plan : null });
          UI.setupDraft = null; UI.toast('Viel Spaß!'); UI.go('home');
        })),
        skip: () => { C.mutate((st) => { st.setupDone = true; }); UI.go('home'); }
      }
    };
  };
  /* =================== Weltbank =================== */
  V.bank = () => {
    const s = C.state, st = s.settings, mc = C.moneyCheck(), rd = C.bankRound(), ps = C.players();
    const btx = s.tx.filter((t) => t.mint || t.burn || t.money.some((m) => m.from == null || m.to == null));
    const tab = UI.bankTab || 'over';
    const typeRows = Object.entries(rd.byType).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).map(([k, v]) => '<div class="line"><span>' + esc(C.TX_TYPES[k] || k) + '</span><b class="' + (v >= 0 ? 'pos' : 'neg') + '">' + (v >= 0 ? '+' : '−') + U.money(Math.abs(v)) + '</b></div>').join('');
    let body = '';
    if (tab === 'over') body =
      '<div class="sec"><h2>Geldkreislauf</h2></div><div class="card"><div class="summary">' +
      '<div class="line"><span>Gesamtes Spielgeld</span><b>' + U.money(mc.total) + '</b></div>' +
      '<div class="line"><span>Geld aller Spieler</span><b>' + U.money(mc.players) + '</b></div>' +
      (mc.companies ? '<div class="line"><span>Geld der Unternehmen</span><b>' + U.money(mc.companies) + '</b></div>' : '') +
      '<div class="line"><span>Reserve der Weltbank</span><b>' + U.money(mc.bank) + '</b></div></div>' +
      '<p class="small ' + (mc.ok ? 'pos' : 'neg') + '" style="margin-bottom:0" data-check>' + (mc.ok ? '✓ Kreislauf stimmt: kein Geld verschwunden, kein Geld unbemerkt entstanden.' : '⚠️ Abweichung ' + U.money(Math.abs(mc.total - mc.supply)) + ' zur erzeugten Geldmenge (' + U.money(mc.supply) + ').') + '</p></div>' +
      (() => { const act = s.loans.filter((l) => l.status === 'active'), req = s.loans.filter((l) => l.status === 'requested'); return '<div class="sec"><h2>Kredite</h2><button class="btn sm ghost" data-act="bizGo" data-k="loan">Öffnen</button></div><div class="card"><div class="summary"><div class="line"><span>Laufende Kredite</span><b>' + act.length + '</b></div><div class="line"><span>Ausstehende Rückzahlungen</span><b>' + U.money(act.reduce((a, l) => a + C.loanRest(l), 0)) + '</b></div>' + (req.length ? '<div class="line"><span>Offene Anträge</span><b class="neg">' + req.length + '</b></div>' : '') + '</div></div>'; })() +
      '<div class="sec"><h2>Geld pro Spieler</h2></div><div class="list">' + ps.map((p) => '<button class="item" data-go="player-' + esc(p.id) + '">' + UI.avatar(p) + '<div class="mid"><div class="t">' + esc(p.name) + '</div><div class="s">' + (mc.total ? Math.round(p.balance / mc.total * 100) : 0) + ' % des Spielgelds</div></div><div class="r">' + U.money(p.balance) + '</div></button>').join('') + '</div>' +
      '<div class="sec"><h2>Runde ' + s.round + ': Weltbank</h2></div><div class="card"><div class="summary"><div class="line"><span>Einnahmen</span><b class="pos">+' + U.money(rd.in) + '</b></div><div class="line"><span>Ausgaben</span><b class="neg">−' + U.money(rd.out) + '</b></div>' + (rd.mint ? '<div class="line"><span>🆕 Neues Geld</span><b>' + U.money(rd.mint) + '</b></div>' : '') + '</div>' + (typeRows ? '<div class="summary" style="margin-top:8px">' + typeRows + '</div>' : '<p class="small muted" style="margin-bottom:0">In dieser Runde noch keine Bewegungen.</p>') + '</div>';
    if (tab === 'salary') body =
      '<div class="card" style="margin-top:12px"><label class="switch"><span>Grundgehalt pro Spielrunde</span><input type="checkbox" data-bs' + (st.baseSalaryOn ? ' checked' : '') + '></label>' +
      '<label class="f"><span>Standard-Grundgehalt pro Spieler (€)</span><input class="in" data-bsv inputmode="numeric" value="' + U.num(st.baseSalary) + '"></label>' +
      '<p class="small muted" style="margin-bottom:0">Wird bei „Nächste Spielrunde“ aus der Weltbank gezahlt, pro Runde nur einmal. Reicht die Reserve nicht, wird gleichmäßig gekürzt.</p></div>' +
      '<div class="sec"><h2>Pro Spieler (leer = Standard)</h2></div><div class="list">' + ps.map((p) => '<div class="item">' + UI.avatar(p) + '<div class="mid"><div class="t">' + esc(p.name) + '</div><div class="s">bekommt ' + U.money(C.salaryOf(p)) + '</div></div><input class="in" style="width:110px" data-ps="' + esc(p.id) + '" inputmode="numeric" placeholder="' + U.num(st.baseSalary) + '" value="' + (p.baseSalary != null ? U.num(p.baseSalary) : '') + '"></div>').join('') + '</div>';
    if (tab === 'tx') body = '<div class="sec"><h2>Buchungen der Weltbank</h2></div>' + (btx.length ? '<div class="list">' + btx.slice(0, 150).map((t) => UI.txLine(t)).join('') + '</div><p class="small muted">Antippen zeigt Details. Falsche Buchungen dort stornieren.</p>' : UI.empty('🏦', 'Noch keine Buchungen.'));
    return {
      title: 'Weltbank', parent: 'home',
      html: '<div class="card hl"><div class="small muted">Reserve der Weltbank</div><div class="big-money" data-bank>' + U.money(s.bank.balance) + '</div><div class="small muted">Gehört keinem Spieler. Zahlungen an Händler, Werkstatt und neutrales Land fließen hierher.</div>' +
        '<div class="btnrow" style="margin-top:12px"><button class="btn" data-act="bpay">💶 Auszahlen</button><button class="btn" data-act="bpayall">👥 An alle</button></div>' +
        '<button class="btn ghost block" style="margin-top:8px" data-act="bmint">🆕 Finanzspritze (neues Geld)</button></div>' +
        '<div class="seg">' + [['over', 'Übersicht'], ['salary', 'Grundgehalt'], ['tx', 'Verlauf']].map(([k, l]) => '<button data-act="btab" data-k="' + k + '" class="' + (tab === k ? 'on' : '') + '">' + l + '</button>').join('') + '</div>' + body,
      mount: (el) => {
        const bs = U.$('[data-bs]', el); if (bs) bs.addEventListener('change', () => { C.updateSettings((x) => { x.baseSalaryOn = bs.checked; }); });
        const bsv = U.$('[data-bsv]', el); if (bsv) bsv.addEventListener('change', () => { const v = U.parseAmount(bsv.value); if (!Number.isFinite(v) || v < 0) return UI.toast('Ungültiger Wert', { bad: true }); C.updateSettings((x) => { x.baseSalary = Math.round(v); }); UI.toast('Gespeichert'); });
        U.$$('[data-ps]', el).forEach((i) => i.addEventListener('change', () => { const t = i.value.trim(); if (UI.run(() => C.setPlayerSalary(i.dataset.ps, t === '' ? null : U.parseAmount(t)))) UI.toast('Gespeichert'); }));
      },
      acts: {
        btab: (t) => { UI.bankTab = t.dataset.k; UI.render(true); },
        bpay: () => {
          if (!ps.length) return UI.toast('Keine Spieler.', { bad: true });
          const key = U.uid('k');
          const sh = UI.sheet('<h2>Aus der Weltbank auszahlen</h2><p class="small muted">Reserve: ' + U.money(C.state.bank.balance) + '</p>' + UI.playerChips('to', null) + UI.amountField('amount', null, 'Betrag') + '<label class="f"><span>Grund (optional)</span><input class="in" name="note" maxlength="80"></label><div class="err"></div><button class="btn pri block" data-act="ok">Auszahlen</button>', {
            acts: { ok: (b) => UI.once(b, () => UI.tryForm(sh.el, () => { const to = UI.pickVal(sh.el, 'to'); if (!to) throw new C.GameError('Bitte Empfänger wählen.'); C.deposit(to, U.$('[name=amount]', sh.el).value, U.$('[name=note]', sh.el).value.trim(), key, false); sh.close(); UI.toast('Ausgezahlt'); })) }
          });
        },
        bpayall: () => {
          if (!ps.length) return UI.toast('Keine Spieler.', { bad: true });
          const key = U.uid('k');
          const sh = UI.sheet('<h2>An alle verteilen</h2><p class="small muted">Der Betrag wird gleichmäßig auf ' + ps.length + ' Spieler aufgeteilt. Reserve: ' + U.money(C.state.bank.balance) + '</p>' + UI.amountField('amount', null, 'Gesamtbetrag') + '<div class="err"></div><button class="btn pri block" data-act="ok">Verteilen</button>', {
            acts: { ok: (b) => UI.once(b, () => UI.tryForm(sh.el, () => { C.bankPayAll(U.parseAmount(U.$('[name=amount]', sh.el).value), '', key); sh.close(); UI.toast('Verteilt'); })) }
          });
        },
        bmint: () => {
          const key = U.uid('k');
          const sh = UI.sheet('<h2>🆕 Finanzspritze</h2><p class="small">Erzeugt <b>neues Spielgeld</b> in der Weltbank. Dadurch wächst die gesamte Geldmenge. Die Buchung wird im Verlauf als „neues Geld“ markiert und kann storniert werden.</p>' + UI.amountField('amount', null, 'Betrag') + '<label class="f"><span>Grund (optional)</span><input class="in" name="note" maxlength="80"></label><label class="switch"><span>Ja, neues Geld erzeugen</span><input type="checkbox" name="sure"></label><div class="err"></div><button class="btn pri block" data-act="ok">Geld erzeugen</button>', {
            acts: { ok: (b) => UI.once(b, () => UI.tryForm(sh.el, () => { if (!U.$('[name=sure]', sh.el).checked) throw new C.GameError('Bitte zuerst bestätigen, dass neues Geld entstehen soll.'); C.bankMint(U.$('[name=amount]', sh.el).value, U.$('[name=note]', sh.el).value.trim(), key); sh.close(); UI.toast('Neues Geld in der Weltbank'); })) }
          });
        }
      }
    };
  };
  const pickFiles = (multiple, camera) => new Promise((resolve) => {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'; if (multiple) inp.multiple = true; if (camera) inp.setAttribute('capture', 'environment');
    inp.style.display = 'none'; document.body.append(inp);
    inp.addEventListener('change', () => { const f = Array.from(inp.files || []); inp.remove(); resolve(f); });
    inp.click();
  });
})(window.AV);
