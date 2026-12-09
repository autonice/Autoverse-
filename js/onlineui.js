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
  UI.renderTop = (out) => { origTop(out); pill(); };
  const pill = () => {
    const h = U.$('header.top'); if (!h) return;
    let el = U.$('.netpill', h); const st = O.status();
    if (!st) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement('button'); el.className = 'netpill'; el.dataset.go = 'online'; h.append(el); }
    el.className = 'netpill ' + st.cls; el.textContent = (st.cls === 'ok' ? '🟢 ' : st.cls === 'warn' ? '🟡 ' : '🔴 ') + st.text + (O.pending ? ' · ⏳' : '');
  };
  UI.onlineChanged = () => { pill(); if (UI.cur && UI.cur.name === 'online') UI.render(true); };

  const devName = () => { const ua = navigator.userAgent; return /iPad/.test(ua) ? 'iPad' : /iPhone/.test(ua) ? 'iPhone' : /Android/.test(ua) ? 'Android' : 'Computer'; };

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
          '<div class="btnrow" style="margin-top:12px"><button class="btn" data-act="share">🔗 Link teilen</button></div>' +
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
        html: '<div class="card hl center"><div class="small muted">Verbunden mit Spiel</div><div class="big-money" style="letter-spacing:6px">' + esc(O.code) + '</div><div class="small ' + (st.cls === 'ok' ? 'pos' : 'neg') + '">' + esc(st.text) + '</div></div>' +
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

  /* Start: laufende Sitzung fortsetzen, Einladungslink ?join=123456 */
  const startOnline = () => {
    if (!C.state || !U.$('nav.bottom a')) return setTimeout(startOnline, 200);
    const m = /[?&]join=(\d{6})/.exec(location.search);
    if (m && O.mode === 'off' && !localStorage.getItem('av-online')) { history.replaceState(null, '', location.pathname + '#online-' + m[1]); UI.render(); }
    O.resume();
  };
  if (document.readyState === 'complete') setTimeout(startOnline, 0); else window.addEventListener('load', () => setTimeout(startOnline, 0));
})(window.AV);
