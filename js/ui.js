/* AutoVerse – UI-Grundgerüst: Router, Sheets, Dialoge, Bausteine */
(function (AV) {
  'use strict';
  const U = AV.U, C = AV.C, D = AV.D, esc = U.esc;
  const UI = { views: {}, acts: {} };
  AV.UI = UI;

  /* ---------- Symbole ---------- */
  const svg = (p) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + p + '</svg>';
  UI.ICONS = {
    home: svg('<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>'),
    players: svg('<circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-6 7-6s7 2 7 6"/><path d="M17 4a4 4 0 010 8M22 21c0-3-2-5-4-6"/>'),
    cars: svg('<path d="M5 16l1.5-5A2 2 0 018.4 9.5h7.2a2 2 0 011.9 1.5L19 16"/><rect x="3" y="15" width="18" height="4" rx="1.5"/><circle cx="7.5" cy="19.5" r="1.5"/><circle cx="16.5" cy="19.5" r="1.5"/>'),
    market: svg('<path d="M3 9l2-5h14l2 5"/><path d="M4 9v11h16V9"/><path d="M3 9c0 2 2 3 3 3s3-1 3-3c0 2 1.5 3 3 3s3-1 3-3c0 2 2 3 3 3s3-1 3-3"/>'),
    world: svg('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 4 6 4 9s-1 6-4 9c-3-3-4-6-4-9s1-6 4-9z"/>'),
    more: svg('<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>'),
    back: svg('<path d="M15 5l-7 7 7 7"/>'),
    full: svg('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>')
  };

  /* ---------- Router ---------- */
  UI.parseHash = () => {
    const h = decodeURIComponent((location.hash || '').replace(/^#\/?/, '')) || 'home';
    const i = h.indexOf('-');
    return i < 0 ? { view: h, param: null } : { view: h.slice(0, i), param: h.slice(i + 1) };
  };
  UI.go = (view, param) => { const h = '#' + view + (param ? '-' + param : ''); if (location.hash === h) UI.render(); else location.hash = h; };
  UI.back = () => { if (history.length > 1 && UI.navCount > 1) history.back(); else UI.go(UI.cur && UI.cur.parent || 'home'); };
  UI.navCount = 0;

  const NAV = [['home', 'Zentrale'], ['players', 'Spieler'], ['cars', 'Garage'], ['market', 'Markt'], ['world', 'Welt'], ['more', 'Mehr']];
  const NAV_OF = { player: 'players', car: 'cars', scan: 'cars', auction: 'market', scanmap: 'world', lands: 'world', events: 'more', rules: 'more', powers: 'more', saves: 'more', settings: 'more', work: 'home', setup: 'home', world3d: 'world', weather: 'world', bank: 'home', online: 'more', business: 'more', company: 'more' };

  UI.render = (keepScroll) => {
    const { view, param } = UI.parseHash();
    const v = UI.views[view] || UI.views.home;
    if (!C.state) return;
    if (UI.cur && UI.cur.unmount && (UI.cur.name !== view || UI.cur.param !== param)) { try { UI.cur.unmount(); } catch (e) { console.error(e); } }
    const y = keepScroll ? window.scrollY : 0;
    let out;
    try { out = v(param) || {}; }
    catch (e) { console.error(e); out = { title: 'Fehler', html: '<div class="empty"><div class="ic">⚠️</div>Diese Seite konnte nicht angezeigt werden.<br><span class="small">' + esc(e.message) + '</span></div>' }; }
    UI.cur = Object.assign({ name: view, param }, out);
    const main = U.$('main');
    main.className = out.full ? 'full' : '';
    main.innerHTML = out.html || '';
    if (!keepScroll) main.style.animation = 'none', main.offsetHeight, main.style.animation = '';
    UI.renderTop(out);
    const navKey = NAV_OF[view] || view;
    U.$$('nav.bottom a').forEach((a) => a.classList.toggle('on', a.dataset.nav === navKey));
    UI.hydrate(main);
    if (out.mount) out.mount(main);
    window.scrollTo(0, y);
  };
  UI.renderTop = (out) => {
    const ap = UI.activePlayer();
    const isRoot = NAV.some(([k]) => k === UI.parseHash().view) || !location.hash;
    U.$('header.top').innerHTML =
      (isRoot ? '' : '<button class="iconbtn" data-act="back" aria-label="Zurück">' + UI.ICONS.back + '</button>') +
      '<h1>' + (out.title === 'AutoVerse' ? '<span class="logo">AutoVerse</span>' : esc(out.title || 'AutoVerse')) + '</h1>' +
      (C.players().length ? '<button class="chip-player" data-act="switchPlayer" aria-label="Aktiven Spieler wechseln">' + (ap ? UI.avatar(ap, 'sm') + '<span class="n">' + esc(ap.name) + '</span>' : '<span class="avatar sm">👤</span><span class="n">Spieler wählen</span>') + '</button>' : '');
  };

  /* ---------- aktiver Spieler (schneller Wechsel) ---------- */
  UI.activePlayer = () => { const id = C.state && C.state.activePlayerId; const p = id && C.player(id); return p && !p.deleted ? p : null; };
  UI.setActive = (id) => { C.mutate((s) => { s.activePlayerId = id; }, { type: 'active' }); };

  /* ---------- Bausteine ---------- */
  UI.avatar = (p, size) => {
    if (!p) return '<span class="avatar ' + (size || '') + '">🏦</span>';
    return '<span class="avatar ' + (size || '') + '" style="--pc:' + esc(p.color) + '">' + (p.photoId ? '<img data-photo="' + esc(p.photoId) + '" alt="">' : esc(p.avatar)) + '</span>';
  };
  UI.rarityBadge = (key) => { const r = C.rarity(key); return '<span class="badge" style="background:' + r.color + '26;color:' + r.color + '">' + esc(r.name) + '</span>'; };
  UI.condColor = (v) => (v > 66 ? 'var(--good)' : v > 33 ? 'var(--warn)' : 'var(--bad)');
  UI.carCard = (c) => {
    const pw = C.power(c.powerId), r = C.rarity(c.rarity), lock = C.carLock(c.id);
    return '<button class="carcard" data-go="car-' + esc(c.id) + '">' +
      '<div class="ph">' + (c.photoId ? '<img data-photo="' + esc(c.photoId) + '" alt="">' : '🚗') +
      '<span class="rb">' + UI.rarityBadge(c.rarity) + (UI.levelBadge ? UI.levelBadge(c) : '') + '</span>' +
      '<span class="pw" title="' + esc(pw ? pw.name : '') + '">' + esc(pw ? pw.icon : '❔') + '</span>' + ((c.abilities || []).length || c.secret ? '<span class="pwx">' + (c.abilities || []).slice(0, 3).map((a) => { const x = C.power(a); return x ? esc(x.icon) : ''; }).join('') + (c.secret ? '✨' : '') + '</span>' : '') +
      (lock ? '<span class="lock badge">' + (lock.type === 'auction' ? '🔨 Auktion' : '🏷️ Im Shop') + '</span>' : '') +
      '<span class="raritybar" style="background:' + r.color + '"></span></div>' +
      '<div class="b"><div class="n">' + esc(c.name) + '</div>' +
      '<div class="m"><span>' + esc(C.ownerName(c.ownerId)) + '</span><b>' + U.money(c.price) + '</b></div>' +
      '<div class="cond"><i style="width:' + c.condition + '%;background:' + UI.condColor(c.condition) + '"></i></div></div></button>';
  };
  UI.carRow = (c, right) => {
    const pw = C.power(c.powerId);
    return '<div class="avatar" style="border-radius:12px;--pc:' + C.rarity(c.rarity).color + '">' + (c.photoId ? '<img data-photo="' + esc(c.photoId) + '" alt="">' : esc(pw ? pw.icon : '🚗')) + '</div>' +
      '<div class="mid"><div class="t">' + esc(c.name) + '</div><div class="s">' + esc(c.id) + ' · ' + esc(C.rarity(c.rarity).name) + ' · ' + esc(pw ? pw.name : '') + '</div></div>' + (right || '');
  };
  UI.empty = (icon, text, btn) => '<div class="empty"><div class="ic">' + icon + '</div>' + text + (btn ? '<div style="margin-top:14px">' + btn + '</div>' : '') + '</div>';
  UI.stars = (n) => '★'.repeat(Math.min(10, n)) + '<span style="opacity:.25">' + '★'.repeat(Math.max(0, 10 - n)) + '</span>';

  UI.txLine = (tx, pid) => {
    let delta = 0;
    tx.money.forEach((m) => { if (pid) { if (m.to === pid) delta += m.amount; if (m.from === pid) delta -= m.amount; } });
    const total = tx.money.reduce((a, m) => a + m.amount, 0);
    const parts = [];
    if (!pid) tx.money.forEach((m) => parts.push(C.playerName(m.from) + ' → ' + C.playerName(m.to)));
    tx.cars.forEach((c) => parts.push('🚗 ' + c.name + ': ' + C.playerName(c.from) + ' → ' + C.playerName(c.to)));
    tx.lands.forEach((l) => parts.push('🏝️ ' + l.name + ': ' + C.playerName(l.from) + ' → ' + C.playerName(l.to)));
    const amount = pid ? (delta === 0 ? '' : '<span class="' + (delta > 0 ? 'pos' : 'neg') + '">' + (delta > 0 ? '+' : '−') + U.money(Math.abs(delta)) + '</span>') : (total ? U.money(total) : '');
    return '<button class="item" data-act="txDetail" data-id="' + esc(tx.id) + '">' +
      '<div class="mid"><div class="t">' + esc(tx.title || C.TX_TYPES[tx.type] || '') + (tx.reversedBy ? ' <span class="tag">storniert</span>' : '') + (tx.mint ? ' <span class="tag" style="background:#f5b94233;color:#f5b942">🆕 neues Geld ' + U.money(tx.mint) + '</span>' : '') + (tx.burn ? ' <span class="tag">🔥 Geld entfernt ' + U.money(tx.burn) + '</span>' : '') + '</div>' +
      '<div class="s">' + esc(U.ago(tx.ts)) + (tx.note ? ' · „' + esc(tx.note) + '“' : '') + (parts.length ? ' · ' + esc(parts.join(' · ')) : '') + '</div></div>' +
      '<div class="r">' + amount + '</div></button>';
  };

  UI.playerChips = (name, selected, opts) => {
    opts = opts || {};
    let list = C.players();
    // V3: Unternehmen als Konten. 'act' = nur Firmen, für die man handeln darf (online: eigene)
    if (opts.companies && C.companies) { const O = AV.Online; list = list.concat(C.companies().filter((c) => opts.companies !== 'act' || !O || O.mode !== 'client' || c.ownerId === O.playerId)); }
    list = list.filter((p) => !(opts.exclude || []).includes(p.id));
    let html = '<div class="pick" data-pick="' + esc(name) + '">';
    if (opts.bank) html += '<button type="button" data-val="" class="' + (!selected ? 'on' : '') + '"><span class="avatar sm">🏦</span>' + esc(opts.bank) + '</button>';
    list.forEach((p) => { html += '<button type="button" data-val="' + esc(p.id) + '" class="' + (selected === p.id ? 'on' : '') + '">' + UI.avatar(p, 'sm') + '<span style="max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(p.name) + '</span>' + (opts.balance ? '<span class="small muted">' + U.money(p.balance) + '</span>' : '') + '</button>'; });
    return html + '</div>';
  };
  /* Auswahl-Gitter: Klick setzt .on und data-value am Container */
  UI.bindPicks = (root, onChange) => {
    U.$$('[data-pick]', root).forEach((g) => {
      const sel = U.$('button.on', g); g.dataset.value = sel ? sel.dataset.val : '';
      g.addEventListener('click', (e) => {
        const b = e.target.closest('button[data-val]'); if (!b || b.disabled) return;
        U.$$('button', g).forEach((x) => x.classList.remove('on')); b.classList.add('on');
        g.dataset.value = b.dataset.val; if (onChange) onChange(g.dataset.pick, b.dataset.val);
      });
    });
  };
  UI.pickVal = (root, name) => { const g = U.$('[data-pick="' + name + '"]', root); return g ? g.dataset.value || null : null; };

  UI.amountField = (name, value, label, chips) =>
    '<label class="f"><span>' + esc(label || 'Betrag') + '</span><input class="in amount" name="' + esc(name) + '" inputmode="numeric" autocomplete="off" placeholder="0 €" value="' + (value ? esc(U.num(value)) : '') + '"></label>' +
    (chips === false ? '' : '<div class="chips" data-chips="' + esc(name) + '" style="margin:-4px 0 14px">' + (chips || [500, 1000, 5000, 10000, 50000]).map((v) => '<button type="button" data-add="' + v + '">+' + U.num(v) + '</button>').join('') + '<button type="button" data-add="0">Leeren</button></div>');
  UI.bindAmounts = (root) => {
    U.$$('input.amount', root).forEach((inp) => {
      inp.addEventListener('blur', () => { const v = U.parseAmount(inp.value); if (Number.isFinite(v) && v >= 0) inp.value = U.num(v); });
    });
    U.$$('[data-chips]', root).forEach((ch) => ch.addEventListener('click', (e) => {
      const b = e.target.closest('[data-add]'); if (!b) return;
      const inp = U.$('input[name="' + ch.dataset.chips + '"]', root);
      const add = Number(b.dataset.add); const cur = U.parseAmount(inp.value);
      inp.value = add === 0 ? '' : U.num((Number.isFinite(cur) ? cur : 0) + add);
      inp.dispatchEvent(new Event('input', { bubbles: true }));
    }));
  };

  /* Fotos aus IndexedDB nachladen */
  UI.hydrate = (root) => {
    U.$$('img[data-photo]', root).forEach(async (img) => {
      const url = await C.photoURL(img.dataset.photo);
      if (url) img.src = url; else img.remove();
    });
  };

  /* ---------- Sheet (Unterseite-Dialog) ---------- */
  UI.sheet = (html, opts) => {
    opts = opts || {};
    const scrim = document.createElement('div'); scrim.className = 'scrim';
    const el = document.createElement('div'); el.className = 'sheet'; el.setAttribute('role', 'dialog');
    el.innerHTML = '<div class="grab"></div>' + html;
    document.body.append(scrim, el);
    requestAnimationFrame(() => { scrim.classList.add('on'); el.classList.add('on'); });
    let closed = false;
    const close = () => {
      if (closed) return; closed = true;
      scrim.classList.remove('on'); el.classList.remove('on');
      setTimeout(() => { scrim.remove(); el.remove(); }, 260);
      UI.sheets = UI.sheets.filter((s) => s !== api);
      if (opts.onClose) opts.onClose();
    };
    const api = { el, close };
    UI.sheets.push(api);
    scrim.addEventListener('click', () => { if (!opts.modal) close(); });
    el.addEventListener('click', (e) => {
      const t = e.target.closest('[data-act]'); if (!t || !el.contains(t)) return;
      const act = t.dataset.act;
      if (act === 'close') { close(); return; }
      if (opts.acts && opts.acts[act]) { e.preventDefault(); opts.acts[act](t, e); }
    });
    UI.hydrate(el);
    UI.bindPicks(el, opts.onPick);
    UI.bindAmounts(el);
    if (opts.mount) queueMicrotask(() => { try { opts.mount(el, close); } catch (e) { console.error(e); } });
    return api;
  };
  UI.sheets = [];
  UI.closeSheets = () => UI.sheets.slice().forEach((s) => s.close());

  /* Bestätigungsdialog. requireText: Wort muss eingetippt werden (Schutz vor versehentlichem Löschen) */
  UI.confirm = (o) => new Promise((resolve) => {
    let done = false;
    const s = UI.sheet('<h2>' + esc(o.title || 'Bist du sicher?') + '</h2>' + (o.html || '<p class="muted">' + esc(o.text || '') + '</p>') +
      (o.requireText ? '<label class="f"><span>Zur Sicherheit „' + esc(o.requireText) + '“ eintippen</span><input class="in" name="req" autocomplete="off"></label>' : '') +
      '<div class="btnrow" style="margin-top:14px"><button class="btn" data-act="no">Abbrechen</button><button class="btn ' + (o.danger ? 'danger' : 'pri') + '" data-act="yes"' + (o.requireText ? ' disabled' : '') + '>' + esc(o.ok || 'OK') + '</button></div>', {
      acts: {
        yes: () => { done = true; s.close(); resolve(true); },
        no: () => { s.close(); }
      },
      onClose: () => { if (!done) resolve(false); },
      mount: (el) => {
        if (o.requireText) { const inp = U.$('[name=req]', el); inp.addEventListener('input', () => { U.$('[data-act=yes]', el).disabled = inp.value.trim().toLowerCase() !== o.requireText.toLowerCase(); }); }
      }
    });
  });

  /* ---------- Toast ---------- */
  let toastEl = null, toastTimer = null;
  UI.toast = (msg, opts) => {
    opts = opts || {};
    if (toastEl) toastEl.remove();
    const t = document.createElement('div'); t.className = 'toast' + (opts.bad ? ' bad' : ''); t.setAttribute('role', 'status');
    t.innerHTML = '<span>' + esc(msg) + '</span>' + (opts.action ? '<button>' + esc(opts.action) + '</button>' : '');
    document.body.append(t); toastEl = t;
    requestAnimationFrame(() => t.classList.add('on'));
    if (opts.action) U.$('button', t).addEventListener('click', () => { hide(); opts.onAction(); });
    const hide = () => { t.classList.remove('on'); setTimeout(() => t.remove(), 300); };
    clearTimeout(toastTimer); toastTimer = setTimeout(hide, opts.ms || (opts.action ? 6000 : 2600));
  };
  /* Aktionen sicher ausführen: Spielfehler als Meldung anzeigen */
  UI.run = (fn, okMsg) => {
    try { const r = fn(); if (okMsg) UI.toast(okMsg); return r === undefined ? true : r; }
    catch (e) { if (!(e instanceof C.GameError)) console.error(e); UI.toast(e.message || 'Fehler', { bad: true }); return false; }
  };
  UI.runAsync = async (fn, okMsg) => {
    try { const r = await fn(); if (okMsg) UI.toast(okMsg); return r === undefined ? true : r; }
    catch (e) { if (!(e instanceof C.GameError)) console.error(e); UI.toast(e.message || 'Fehler', { bad: true }); return false; }
  };
  /* Formular-Absenden mit Sperre gegen Doppelklick */
  UI.once = (btn, fn) => {
    if (btn.dataset.busy) return; btn.dataset.busy = '1'; btn.disabled = true;
    let ok = false;
    try { ok = fn(); } finally { if (!ok) { delete btn.dataset.busy; btn.disabled = false; } }
  };
  UI.formErr = (el, msg) => { const e = U.$('.err', el); if (e) e.textContent = msg || ''; };
  UI.tryForm = (el, fn) => {
    try { UI.formErr(el, ''); const r = fn(); return r === undefined ? true : r; }
    catch (e) { if (!(e instanceof C.GameError)) console.error(e); UI.formErr(el, e.message); return false; }
  };

  /* ---------- Foto aufnehmen ---------- */
  UI.pickPhoto = (camera) => new Promise((resolve) => {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
    if (camera) inp.setAttribute('capture', 'environment');
    inp.style.display = 'none'; document.body.append(inp);
    inp.addEventListener('change', () => { const f = inp.files && inp.files[0]; inp.remove(); resolve(f || null); });
    inp.click();
  });

  /* Datei herunterladen bzw. teilen */
  UI.download = async (blob, filename) => {
    try {
      if (navigator.canShare && /iPhone|iPad|Android/i.test(navigator.userAgent)) {
        const file = new File([blob], filename, { type: blob.type });
        if (navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: filename }); return true; }
      }
    } catch (e) { if (e && e.name === 'AbortError') return false; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename;
    document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
    return true;
  };

  /* ---------- Vollbild ---------- */
  UI.canFullscreen = () => !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
  UI.toggleFullscreen = () => {
    const d = document, el = d.documentElement;
    if (d.fullscreenElement || d.webkitFullscreenElement) (d.exitFullscreen || d.webkitExitFullscreen).call(d);
    else (el.requestFullscreen || el.webkitRequestFullscreen).call(el);
  };

  /* ---------- globale Aktionen ---------- */
  UI.acts.back = () => UI.back();
  UI.acts.switchPlayer = () => {
    const ap = UI.activePlayer();
    const s = UI.sheet('<h2>Aktiver Spieler</h2><p class="muted small">Der aktive Spieler wird bei Käufen, Geboten und in Shops vorausgewählt.</p>' +
      C.players().map((p) => '<button class="item" data-act="pick" data-id="' + esc(p.id) + '">' + UI.avatar(p) + '<div class="mid"><div class="t">' + esc(p.name) + '</div><div class="s">' + U.money(p.balance) + '</div></div>' + (ap && ap.id === p.id ? '<span class="badge">aktiv</span>' : '') + '</button>').join('') +
      '<div class="btnrow" style="margin-top:8px"><button class="btn" data-act="profile">Profil öffnen</button><button class="btn ghost" data-act="close">Schließen</button></div>', {
      acts: {
        pick: (t) => { UI.setActive(t.dataset.id); s.close(); UI.toast('Aktiv: ' + C.player(t.dataset.id).name); },
        profile: () => { s.close(); const a = UI.activePlayer(); UI.go(a ? 'player' : 'players', a ? a.id : null); }
      }
    });
  };
  UI.acts.fullscreen = () => UI.run(() => UI.toggleFullscreen());

  UI.init = () => {
    U.$('nav.bottom').innerHTML = NAV.map(([k, label]) => '<a href="#' + k + '" data-nav="' + k + '">' + UI.ICONS[k] + '<span>' + label + '</span></a>').join('');
    window.addEventListener('hashchange', () => { UI.navCount++; UI.closeSheets(); UI.render(); });
    document.addEventListener('click', (e) => {
      if (e.target.closest('.sheet')) return;
      const go = e.target.closest('[data-go]');
      if (go) { e.preventDefault(); const v = go.dataset.go; const i = v.indexOf('-'); UI.go(i < 0 ? v : v.slice(0, i), i < 0 ? null : v.slice(i + 1)); return; }
      const t = e.target.closest('[data-act]'); if (!t) return;
      const act = t.dataset.act;
      const fn = (UI.cur && UI.cur.acts && UI.cur.acts[act]) || UI.acts[act];
      if (fn) { e.preventDefault(); fn(t, e); }
    });
    C.on((info) => {
      if (info.type === 'saveError') { UI.toast('Speichern fehlgeschlagen! Bitte Backup erstellen.', { bad: true, ms: 6000 }); return; }
      if (UI.cur && UI.cur.onChange && info.type !== 'load') { UI.cur.onChange(info); UI.renderTop(UI.cur); return; }
      UI.render(info.type !== 'load');
    });
    UI.navCount = 1;
    UI.render();
  };
})(window.AV);
