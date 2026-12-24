/* AutoVerse – Oberfläche für das Online-Spiel */
(function (AV) {
  'use strict';
  const C = AV.C, U = AV.U, UI = AV.UI, O = AV.Online, V = UI.views, esc = U.esc;

  /* Mitspieler-Geräte sind fest auf ihr Profil eingestellt */
  const origActive = UI.activePlayer;
  UI.activePlayer = () => { if (O.mode === 'client' && O.approved) { const p = C.player(O.playerId); return p && !p.deleted ? p : null; } return origActive(); };
  const origSwitch = UI.acts.switchPlayer;
  UI.acts.switchPlayer = (...a) => { if (O.mode === 'client') return UI.toast('Dieses Gerät gehört zu ' + (UI.activePlayer() ? UI.activePlayer().name : 'deinem Profil') + '. Profil wechseln geht nur beim Spielleiter.'); return origSwitch(...a); };

  /* Verbindungsanzeige oben */
  const origTop = UI.renderTop;
  UI.renderTop = (out) => { origTop(out); pill(); syncBody(); };
  const pill = () => {
    const h = U.$('header.top'); if (!h) return;
    let el = U.$('.netpill', h); const st = O.status();
    if (!st) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement('button'); el.className = 'netpill'; el.dataset.go = 'online'; h.append(el); }
    el.className = 'netpill ' + st.cls; el.textContent = (st.cls === 'ok' ? '🟢 ' : st.cls === 'warn' ? '🟡 ' : '🔴 ') + st.text + (O.pending ? ' · ⏳' : '');
  };
  let lastC = false;
  UI.onlineChanged = () => { pill(); syncBody(); const c = isC(); if (c !== lastC) { lastC = c; UI.render(true); return; } if (UI.cur && UI.cur.name === 'online') UI.render(true); };

  const devName = () => { const ua = navigator.userAgent; return /iPad/.test(ua) ? 'iPad' : /iPhone/.test(ua) ? 'iPhone' : /Android/.test(ua) ? 'Android' : 'Computer'; };

  const driveLink = '<button class="btn pri block" style="margin-top:12px" data-act="drive">🚗 Zusammen fahren</button>';
  V.online = (code) => {
    const st = O.status();
    if (O.mode === 'host') {
      const devs = Object.entries(O.devices || {});
      const pend = devs.filter(([, d]) => !(d.grant && d.grant.ok)), ok = devs.filter(([, d]) => d.grant && d.grant.ok);
      const link = location.origin + location.pathname + '?join=' + O.code;
      return {
        title: 'Online-Spiel', parent: 'more',
        html: '<div class="card hl center"><div class="small muted">Spielcode</div><div class="big-money" style="letter-spacing:6px;font-size:40px" data-code>' + esc(O.code) + '</div>' +
          '<div class="small ' + (st.cls === 'ok' ? 'pos' : 'neg') + '">' + esc(st.text) + '</div>' +
          '<div class="btnrow" style="margin-top:12px"><button class="btn" data-act="share">🔗 Link teilen</button></div>' + driveLink +
          '<p class="small muted" style="margin-bottom:0">Mitspieler öffnen AutoVerse, tippen auf „Mit Code beitreten“ und wählen ihr Profil. Du gibst sie hier frei.</p></div>' +
          '<div class="sec"><h2>Wartet auf Freigabe</h2></div>' + (pend.length ? '<div class="list">' + pend.map(([id, d]) => { const h = d.hello || {}; const p = C.player(h.playerId); return '<div class="item"><span class="avatar">📱</span><div class="mid"><div class="t">' + esc(h.name || 'Gerät') + '</div><div class="s">möchte spielen als <b>' + esc(p ? p.name : '?') + '</b></div></div><button class="btn sm pri" data-act="ok" data-d="' + esc(id) + '" data-p="' + esc(h.playerId || '') + '">Freigeben</button><button class="btn sm ghost" data-act="kick" data-d="' + esc(id) + '">✕</button></div>'; }).join('') + '</div>' : UI.empty('📱', 'Niemand wartet.')) +
          '<div class="sec"><h2>Verbundene Geräte</h2></div>' + (ok.length ? '<div class="list">' + ok.map(([id, d]) => { const p = C.player(d.grant.playerId); return '<div class="item">' + UI.avatar(p) + '<div class="mid"><div class="t">' + esc(p ? p.name : '?') + '</div><div class="s">' + esc((d.hello && d.hello.name) || 'Gerät') + '</div></div><button class="btn sm ghost" data-act="kick" data-d="' + esc(id) + '">Trennen</button></div>'; }).join('') + '</div>' : UI.empty('🔌', 'Noch keine Mitspieler verbunden.')) +
          '<div class="card small muted" style="margin-top:14px">Nur dieses Gerät ändert den Spielstand. Anfragen der Mitspieler werden hier geprüft und genau einmal gebucht. Spieler ohne eigenes Handy spielen weiter hier mit („Spieler wechseln“ oben).</div>' +
          '<button class="btn danger block" style="margin-top:14px" data-act="end">Sitzung beenden</button>',
        acts: {
          ok: (t) => { const p = C.player(t.dataset.p); if (!p) return UI.toast('Profil gibt es nicht mehr.', { bad: true }); UI.runAsync(() => O.approve(t.dataset.d, p.id), 'Freigegeben: ' + p.name); },
          kick: (t) => UI.runAsync(() => O.kick(t.dataset.d), 'Getrennt'),
          share: async () => { try { if (navigator.share) await navigator.share({ title: 'AutoVerse', text: 'Spielcode ' + O.code, url: link }); else { await navigator.clipboard.writeText(link); UI.toast('Link kopiert'); } } catch (e) { /* abgebrochen */ } },
          end: async () => { if (await UI.confirm({ title: 'Online-Sitzung beenden?', text: 'Alle Mitspieler werden getrennt. Der Spielstand bleibt auf diesem Gerät erhalten.', ok: 'Beenden', danger: true })) UI.runAsync(() => O.endHost()); }
        }
      };
    }
    if (O.mode === 'client') {
      const p = C.player(O.playerId);
      return {
        title: 'Online-Spiel', parent: 'more',
        html: '<div class="card hl center"><div class="small muted">Verbunden mit Spiel</div><div class="big-money" style="letter-spacing:6px">' + esc(O.code) + '</div><div class="small ' + (st.cls === 'ok' ? 'pos' : 'neg') + '">' + esc(st.text) + '</div>' + (O.approved ? driveLink : '') + '</div>' +
          (O.approved ? '<div class="card"><div class="row">' + UI.avatar(p) + '<div class="grow"><div class="small muted">Du spielst als</div><b>' + esc(p ? p.name : '?') + '</b></div></div><p class="small muted" style="margin-bottom:0">Deine Aktionen gehen an den Spielleiter und werden dort gebucht. Ohne Verbindung sind Geld-Aktionen gesperrt.</p></div>'
            : '<div class="card center"><div style="font-size:40px">⏳</div><b>Warte auf Freigabe</b><p class="small muted">Der Spielleiter muss dich auf seinem Gerät unter „Online-Spiel“ freigeben.</p></div>') +
          '<button class="btn ghost block" style="margin-top:14px" data-act="leave">Online-Spiel verlassen</button><p class="small muted center">Deine eigenen Spielstände auf diesem Gerät bleiben unverändert.</p>',
        acts: { leave: async () => { if (await UI.confirm({ title: 'Online-Spiel verlassen?', text: 'Du kannst später mit dem Code wieder beitreten.', ok: 'Verlassen' })) O.leave(); } }
      };
    }
    return {
      title: 'Online-Spiel', parent: 'more',
      html: '<div class="card"><h3>🌐 Mit mehreren Handys spielen</h3><p class="small muted">Ein Gerät ist Spielleiter und verwaltet die Spielwelt. Die anderen treten mit einem 6-stelligen Code bei und spielen mit ihrem eigenen Profil. Dafür braucht es Internet. Ohne Online-Sitzung bleibt alles offline auf diesem Gerät.</p>' +
        '<button class="btn pri block" data-act="host">👑 Diese Spielwelt online stellen</button></div>' +
        '<div class="card"><h3>🔑 Einem Spiel beitreten</h3><label class="f"><span>Spielcode</span><input class="in" name="code" inputmode="numeric" maxlength="6" placeholder="123456" value="' + esc(code || '') + '" style="font-size:24px;letter-spacing:4px;text-align:center"></label><div class="err"></div><button class="btn block" data-act="look">Weiter</button></div>' +
        (O.error ? '<p class="small neg">' + esc(O.error) + '</p>' : ''),
      acts: {
        host: async (b) => {
          if (!(await UI.confirm({ title: 'Spielwelt online stellen?', html: '<p class="small">Der Spielstand <b>' + esc(C.state.name) + '</b> wird an den kostenlosen Online-Speicher (Google Firebase) geschickt, damit die Mitspieler ihn sehen. Fotos der Autos werden mitgeschickt. Beim Beenden wird alles wieder gelöscht.</p>', ok: 'Online stellen' }))) return;
          b.disabled = true; UI.toast('Verbinde …', { ms: 15000 });
          const code = await UI.runAsync(() => O.host());
          b.disabled = false; if (code) { UI.toast('Spielcode ' + code); UI.render(true); }
        },
        look: async (b) => {
          const code = U.$('[name=code]').value; b.disabled = true;
          const meta = await UI.runAsync(() => O.lookup(code)); b.disabled = false;
          if (!meta) return;
          const ps = meta.players || [];
          const sh = UI.sheet('<h2>' + esc(meta.name || 'Spiel') + '</h2><p class="small muted">Wer bist du?</p><div class="pick" data-pick="me">' + ps.map((p) => '<button type="button" data-val="' + esc(p.id) + '"><span class="avatar sm" style="--pc:' + esc(p.color) + '">' + esc(p.avatar) + '</span><span>' + esc(p.name) + '</span></button>').join('') + '</div><div class="err"></div><button class="btn pri block" data-act="join">Beitreten</button>', {
            acts: { join: (bb) => { const pid = UI.pickVal(sh.el, 'me'); if (!pid) { U.$('.err', sh.el).textContent = 'Bitte dein Profil wählen.'; return; } bb.disabled = true; UI.runAsync(async () => { await O.join(code, pid, devName()); sh.close(); UI.go('online'); UI.render(true); }).then(() => { bb.disabled = false; }); } }
          });
        }
      }
    };
  };


  /* =================== Handelsangebote (Online) =================== */
  const offerSide = (ids, money) => (ids.map((id) => { const c = C.car(id); return '🚗 ' + esc(c ? c.name : 'Auto'); }).concat(money ? ['💶 ' + U.money(money)] : [])).join(', ') || 'nichts';
  UI.offersBlock = () => {
    const me = O.mode === 'client' ? O.playerId : null;
    const open = (C.state.offers || []).filter((o) => o.status === 'open' && (!me || o.a === me || o.b === me));
    if (!open.length) return '';
    return '<div class="sec"><h2>Offene Handelsangebote</h2></div><div class="list" style="margin-bottom:14px">' + open.map((o) => {
      const canAnswer = !me || o.b === me, mine = me && o.a === me;
      return '<div class="item" style="flex-wrap:wrap"><span class="avatar">🤝</span><div class="mid"><div class="t">' + esc(C.playerName(o.a)) + ' → ' + esc(C.playerName(o.b)) + '</div>' +
        '<div class="s" style="white-space:normal">' + esc(C.playerName(o.a)) + ' gibt: ' + offerSide(o.aCars, o.aMoney) + '<br>' + esc(C.playerName(o.b)) + ' gibt: ' + offerSide(o.bCars, o.bMoney) + (o.note ? '<br>„' + esc(o.note) + '“' : '') + '</div></div>' +
        '<div class="btnrow" style="width:100%;margin-top:8px">' + (canAnswer ? '<button class="btn sm pri" data-act="offAcc" data-id="' + esc(o.id) + '">Annehmen</button><button class="btn sm ghost" data-act="offDec" data-id="' + esc(o.id) + '">Ablehnen</button>' : '') +
        (mine ? '<span class="small muted grow">Wartet auf ' + esc(C.playerName(o.b)) + '</span><button class="btn sm ghost" data-act="offDec" data-id="' + esc(o.id) + '">Zurückziehen</button>' : '') + '</div></div>';
    }).join('') + '</div>';
  };
  UI.acts.offAcc = async (t) => {
    const o = C.offer(t.dataset.id); if (!o) return;
    if (!(await UI.confirm({ title: 'Handel annehmen?', html: '<div class="summary"><b>' + esc(C.playerName(o.a)) + ' gibt:</b> ' + offerSide(o.aCars, o.aMoney) + '</div><div class="center" style="margin:6px">⇅</div><div class="summary"><b>' + esc(C.playerName(o.b)) + ' gibt:</b> ' + offerSide(o.bCars, o.bMoney) + '</div>', ok: 'Annehmen' }))) return;
    UI.run(() => C.acceptTrade(o.id, 'offer-' + o.id), O.mode === 'client' ? 'Angenommen – wird gebucht' : 'Handel abgeschlossen');
  };
  UI.acts.offDec = (t) => UI.run(() => C.declineTrade(t.dataset.id), 'Angebot beendet');

  /* =================== Mitspieler-Ansicht =================== */
  const isC = () => O.mode === 'client' && O.approved;
  const me = () => C.player(O.playerId);
  const blocked = () => ({ title: 'Nur Spielleiter', html: UI.empty('🔒', 'Das macht der Spielleiter auf seinem Gerät.', '<button class="btn pri" data-go="home">Zu meinem Konto</button>') });
  ['players', 'bank', 'settings', 'saves', 'setup', 'events', 'scan', 'scanmap', 'powers', 'lands'].forEach((k) => {
    const orig = V[k]; if (!orig) return;
    V[k] = (...a) => (isC() ? blocked() : orig(...a));
  });
  const origPlayer = V.player;
  V.player = (id) => (isC() && id !== O.playerId ? blocked() : origPlayer(id));

  const origHome = V.home;
  V.home = (...a) => {
    if (!isC()) return origHome(...a);
    const p = me(); if (!p) return { title: 'AutoVerse', html: UI.empty('⏳', 'Lade Spielstand …') };
    const cars = C.state.cars.filter((c) => c.ownerId === p.id);
    const lands = C.allLandItems().filter((l) => l.ownerId === p.id);
    const txs = C.state.tx.slice(0, 6);
    const st = C.state.settings;
    const q = [['transfer', '💸', 'Überweisen'], ['dealer', '🏪', 'Autohändler'], ['shops', '🛍️', 'Shops'], ['trade', '🤝', 'Handel'], ['auctions', '🔨', 'Auktionen'], ['work', '💼', 'Arbeit'], ['business', '🏢', 'Business'], ['me', '👤', 'Mein Profil']];
    return {
      title: 'AutoVerse',
      html: '<div class="card hl dash"><div class="row">' + UI.avatar(p, 'lg') + '<div class="grow"><div class="lbl">Mein Konto</div><div class="dash-name">' + esc(p.name) + '</div></div></div>' +
        '<div class="dash-money" style="cursor:default"><div class="lbl">Kontostand</div><div class="big-money" data-mybal>' + U.money(p.balance) + '</div></div>' +
        '<button class="btn pri block" data-act="transfer" data-from="' + esc(p.id) + '">💸 Überweisen</button>' +
        '<div class="dash-chips" style="margin-top:10px"><button class="dchip" data-go="cars">🚗 <b>' + cars.length + '</b><span>Meine Autos</span></button><button class="dchip" data-go="player-' + esc(p.id) + '">🏝️ <b>' + lands.length + '</b><span>Mein Land</span></button><div class="dchip" style="cursor:default">⏱️ <b>' + C.state.round + '</b><span>Runde</span></div></div>' +
        (st.baseSalaryOn ? '<p class="small muted" style="margin:10px 0 0">Grundgehalt: ' + U.money(C.salaryOf(p)) + ' pro Runde</p>' : '') + '</div>' +
        UI.offersBlock() +
        '<div class="sec"><h2>Schnellzugriff</h2></div><div class="quick">' + q.map(([k, e, l]) => '<button data-act="cquick" data-k="' + k + '"><span class="e">' + e + '</span>' + l + '</button>').join('') + '</div>' +
        '<div class="sec"><h2>Meine Autos</h2>' + (cars.length > 4 ? '<button class="btn sm ghost" data-go="cars">Alle ' + cars.length + '</button>' : '') + '</div>' +
        (cars.length ? '<div class="cars">' + cars.slice(0, 4).map(UI.carCard).join('') + '</div>' : UI.empty('🚗', 'Du hast noch kein Auto. Schau beim Autohändler vorbei!')) +
        '<div class="sec"><h2>Meine letzten Buchungen</h2></div>' + (txs.length ? '<div class="list">' + txs.map((t) => UI.txLine(t, p.id)).join('') + '</div>' : UI.empty('💶', 'Noch keine Buchungen.')),
      acts: {
        cquick: (t) => {
          const k = t.dataset.k;
          if (k === 'transfer') return UI.acts.transfer(null, null, p.id);
          if (k === 'me') return UI.go('player', p.id);
          if (['dealer', 'shops', 'trade', 'auctions'].includes(k)) { UI.marketTab = k; return UI.go('market'); }
          UI.go(k);
        }
      }
    };
  };
  const origCars = V.cars;
  V.cars = (...a) => {
    if (!isC()) return origCars(...a);
    const cars = C.state.cars.filter((c) => c.ownerId === O.playerId);
    return { title: 'Meine Autos', html: cars.length ? '<div class="cars">' + cars.map(UI.carCard).join('') + '</div>' : UI.empty('🚗', 'Du hast noch kein Auto.', '<button class="btn pri" data-act="toDealer">🏪 Zum Autohändler</button>'), acts: { toDealer: () => { UI.marketTab = 'dealer'; UI.go('market'); } } };
  };
  const origMore = V.more;
  V.more = (...a) => {
    if (!isC()) return origMore(...a);
    return { title: 'Mehr', html: '<div class="list">' + [['online', '🌐', 'Online-Spiel', 'Verbindung, Spiel verlassen'], ['player-' + O.playerId, '👤', 'Mein Profil', 'Autos, Besitz, Shop, Verlauf'], ['work', '💼', 'Arbeit & Verträge', 'Jobs und Gehälter'], ['business', '🏢', 'Business', 'Meine Firmen, Miete, Kredite'], ['rules', '📖', 'Regelbuch', 'Spielregeln lesen']]
      .map(([k, e, t, s]) => '<button class="item" data-go="' + k + '"><span class="avatar">' + e + '</span><div class="mid"><div class="t">' + t + '</div><div class="s">' + esc(s) + '</div></div><span class="muted">›</span></button>').join('') + '</div>' +
      '<p class="center small muted">Du spielst als ' + esc((me() || {}).name || '?') + ' im Online-Spiel ' + esc(O.code) + '.</p>' };
  };
  const syncBody = () => document.body.classList.toggle('client', isC());

  /* Start: laufende Sitzung fortsetzen, Einladungslink ?join=123456 */
  const startOnline = () => {
    if (!C.state || !U.$('nav.bottom a')) return setTimeout(startOnline, 200);
    const m = /[?&]join=(\d{6})/.exec(location.search);
    if (m && O.mode === 'off' && !localStorage.getItem('av-online')) { history.replaceState(null, '', location.pathname + '#online-' + m[1]); UI.render(); }
    O.resume();
  };
  if (document.readyState === 'complete') setTimeout(startOnline, 0); else window.addEventListener('load', () => setTimeout(startOnline, 0));
})(window.AV);
