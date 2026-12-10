/* AutoVerse V3 Phase 3 – Oberfläche: Wetter & Jahreszeiten, Kartenansichten */
(function (AV) {
  'use strict';
  const U = AV.U, C = AV.C, UI = AV.UI, esc = U.esc;
  const V = UI.views, A = UI.acts;
  const isClient = () => !!(AV.Online && AV.Online.mode === 'client');
  const gm = (html) => (isClient() ? '' : html);
  const whatTxt = { weather: 'Wetter', season: 'Jahreszeit' };

  UI.wxLine = () => { const se = C.season(), we = C.weatherOf(); return se.icon + ' ' + se.name + ' · ' + we.icon + ' ' + we.name; };
  /* Kleines Abzeichen auf der Weltkarte */
  UI.wxBadge = () => (C.wx().on ? '<button class="wxbadge" data-go="weather" aria-label="Wetter">' + C.season().icon + ' ' + C.weatherOf().icon + ' <span>' + esc(C.weatherOf().name) + '</span></button>' : '');
  /* Karte auf dem Dashboard */
  UI.wxCard = () => {
    if (!C.wx().on) return '';
    const fx = C.weatherEffects(), wo = C.world();
    return '<button class="card wxcard" data-go="weather"><div class="row"><div class="wxic">' + C.weatherOf().icon + '</div><div class="grow"><div class="lbl">Wetter' + (wo.locked ? ' · 🔒 festgehalten' : '') + '</div><b>' + esc(C.weatherOf().name) + '</b><div class="small muted">' + C.season().icon + ' ' + esc(C.season().name) + (fx.length ? ' · ' + esc(fx[0]) : '') + '</div></div><span class="muted">›</span></div></button>';
  };

  V.weather = () => {
    const w = C.wx(), wo = C.world(), we = C.weatherOf(), se = C.season(), fx = C.weatherEffects();
    if (!w.on) return { title: 'Wetter', html: UI.empty('💤', 'Wetter und Jahreszeiten sind ausgeschaltet.') + gm('<button class="btn pri block" data-act="wxOn">Einschalten</button>') };
    const left = w.autoSeason ? Math.max(1, w.seasonLength - (C.state.round - (wo.seasonRound || 1))) : null;
    return {
      title: 'Wetter',
      html: '<div class="card hl wxhero"><div class="wxbig">' + we.icon + '</div><div class="grow"><div class="lbl">Aktuelles Wetter · Runde ' + C.state.round + '</div><div class="dash-name">' + esc(we.name) + '</div><div class="small muted">' + se.icon + ' ' + esc(se.name) + (left ? ' · noch ' + left + ' Runde' + (left > 1 ? 'n' : '') : '') + (wo.locked ? ' · 🔒 festgehalten' : '') + '</div></div></div>' +
        '<div class="card"><h3>Vorgeschlagene Auswirkungen</h3>' + (fx.length ? '<ul class="wxfx">' + fx.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul>' : '<p class="muted small">Keine Auswirkungen' + (w.effectsOn && !w.off[wo.weather] ? '.' : ' (ausgeschaltet).') + '</p>') +
        '<p class="small muted" style="margin-bottom:0">Nur Vorschläge – was im echten Spiel gilt, entscheidet der Spielleiter.</p></div>' +
        gm('<div class="card"><h3>Spielleiter</h3><div class="grid2" style="margin-top:10px"><button class="btn pri" data-act="wxRoll">🎲 Neu würfeln</button><button class="btn' + (wo.locked ? ' pri' : '') + '" data-act="wxLock">' + (wo.locked ? '🔓 Freigeben' : '🔒 Festhalten') + '</button></div>' +
          '<div class="small muted" style="margin:12px 0 6px">Wetter wählen</div><div class="wxgrid">' + Object.entries(C.WEATHER).map(([k, x]) => '<button class="' + (k === wo.weather ? 'on' : '') + (w.off[k] ? ' off' : '') + '" data-act="wxSet" data-k="' + k + '"><span>' + x.icon + '</span>' + esc(x.name) + '</button>').join('') + '</div>' +
          '<div class="small muted" style="margin:12px 0 6px">Jahreszeit wählen</div><div class="wxgrid four">' + C.SEASONS.map((x) => '<button class="' + (x.key === wo.season ? 'on' : '') + '" data-act="wxSeason" data-k="' + x.key + '"><span>' + x.icon + '</span>' + esc(x.name) + '</button>').join('') + '</div></div>' +
          '<div class="card"><h3>⚙️ Einstellungen</h3>' +
          '<label class="switch"><span>Wetter wechselt automatisch bei jeder Runde</span><input type="checkbox" data-wx="autoWeather"' + (w.autoWeather ? ' checked' : '') + '></label>' +
          '<label class="switch"><span>Jahreszeit wechselt automatisch</span><input type="checkbox" data-wx="autoSeason"' + (w.autoSeason ? ' checked' : '') + '></label>' +
          '<label class="f"><span>Runden pro Jahreszeit</span><input class="in" data-wx="seasonLength" inputmode="numeric" value="' + w.seasonLength + '"></label>' +
          '<label class="switch"><span>Auswirkungen vorschlagen</span><input type="checkbox" data-wx="effectsOn"' + (w.effectsOn ? ' checked' : '') + '></label>' +
          '<details><summary class="small muted" style="cursor:pointer">Wetterarten und Auswirkungen anpassen</summary><p class="small muted">Ausgeschaltetes Wetter wird nicht mehr ausgewürfelt. Eine Auswirkung pro Zeile.</p>' +
          Object.entries(C.WEATHER).map(([k, x]) => '<div class="wxedit"><label class="switch"><span>' + x.icon + ' ' + esc(x.name) + '</span><input type="checkbox" data-wxon="' + k + '"' + (w.off[k] ? '' : ' checked') + '></label><textarea class="in" rows="2" data-wxfx="' + k + '">' + esc(w.fx[k] != null ? w.fx[k] : x.fx.join('\n')) + '</textarea>' + (w.fx[k] != null ? '<button class="btn sm ghost" data-act="wxFxReset" data-k="' + k + '">Standard</button>' : '') + '</div>').join('') + '</details>' +
          '<label class="switch" style="margin-top:10px"><span>Wetter & Jahreszeiten benutzen</span><input type="checkbox" data-wx="on" checked></label></div>') +
        '<div class="sec"><h2>Verlauf</h2></div>' +
        (wo.history.length ? '<div class="list">' + wo.history.slice(0, 30).map((h) => '<div class="item"><span class="avatar">' + C.WEATHER[h.weather].icon + '</span><div class="mid"><div class="t">' + esc(C.WEATHER[h.weather].name) + ' · ' + esc(C.season(h.season).name) + '</div><div class="s">Runde ' + h.round + ' · ' + esc(whatTxt[h.what] || '') + (h.manual ? ' von Hand' : ' automatisch') + ' · ' + esc(U.ago(h.ts)) + '</div></div></div>').join('') + '</div>' : UI.empty('🌤️', 'Noch kein Wetterwechsel.')),
      mount: (el) => {
        U.$$('[data-wx]', el).forEach((i) => i.addEventListener('change', () => {
          const k = i.dataset.wx;
          if (k === 'seasonLength') { const v = Math.round(Number(i.value)); if (!(v >= 1 && v <= 99)) return UI.toast('Ungültiger Wert', { bad: true }); C.updateWx((x) => { x.seasonLength = v; }); return UI.toast('Gespeichert'); }
          C.updateWx((x) => { x[k] = i.checked; }); UI.render(true);
        }));
        U.$$('[data-wxon]', el).forEach((i) => i.addEventListener('change', () => {
          const k = i.dataset.wxon;
          if (!i.checked && Object.keys(C.WEATHER).filter((x) => x !== k && !C.wx().off[x]).length === 0) { i.checked = true; return UI.toast('Mindestens ein Wetter muss an bleiben.', { bad: true }); }
          C.updateWx((x) => { if (i.checked) delete x.off[k]; else x.off[k] = true; }); UI.render(true);
        }));
        U.$$('[data-wxfx]', el).forEach((i) => i.addEventListener('change', () => {
          const k = i.dataset.wxfx, v = i.value.slice(0, 600);
          C.updateWx((x) => { if (v.trim() === C.WEATHER[k].fx.join('\n')) delete x.fx[k]; else x.fx[k] = v; }); UI.toast('Gespeichert'); UI.render(true);
        }));
      }
    };
  };
  const after = (fn, msg) => { if (UI.run(fn)) { UI.render(true); if (msg) UI.toast(msg()); } };
  A.wxOn = () => { C.updateWx((x) => { x.on = true; }); UI.render(true); };
  A.wxRoll = () => after(() => C.rollWeather(), () => C.weatherOf().icon + ' ' + C.weatherOf().name);
  A.wxLock = () => after(() => C.lockWeather(!C.world().locked), () => (C.world().locked ? 'Wetter bleibt bei Rundenwechsel gleich' : 'Wetter wechselt wieder'));
  A.wxSet = (t) => after(() => C.setWeather(t.dataset.k), () => C.weatherOf().icon + ' ' + C.weatherOf().name);
  A.wxSeason = (t) => after(() => C.setSeason(t.dataset.k), () => C.season().icon + ' ' + C.season().name);
  A.wxFxReset = (t) => { C.updateWx((x) => { delete x.fx[t.dataset.k]; }); UI.render(true); };

  /* Dashboard (Spielleiter und Mitspieler): Wetterkarte vor dem Schnellzugriff */
  const origHome = V.home;
  V.home = (...a) => { const o = origHome(...a); if (o && o.html) o.html = o.html.replace('<div class="sec"><h2>Schnellzugriff</h2>', UI.wxCard() + '<div class="sec"><h2>Schnellzugriff</h2>'); return o; };

  /* Rundenwechsel */
  const origToast = UI.roundExtraToast;
  UI.roundExtraToast = (r) => (origToast ? origToast(r) : '') + (r.world ? ' · ' + (r.world.seasonChanged ? C.season(r.world.season).icon + ' ' + C.season(r.world.season).name + ', ' : '') + C.WEATHER[r.world.weather].icon + ' ' + C.WEATHER[r.world.weather].name : '');
  const origExtra = UI.roundExtra;
  UI.roundExtra = () => (origExtra ? origExtra() : '') + (C.wx().on ? '<p class="small muted">' + (C.wx().autoWeather && !C.world().locked ? '🎲 Neues Wetter wird ausgewürfelt.' : '🔒 Wetter bleibt: ' + esc(C.weatherOf().name) + '.') + '</p>' : '');

  /* Kartenansichten */
  const LAYERS = [['map', '🗺️', 'Karte', 'Gelände mit Besitzerfarben'], ['height', '⛰️', 'Höhenkarte', 'Nur Höhenstufen mit Höhenlinien'], ['pol', '🏳️', 'Politisch', 'Wem gehört was – kräftige Besitzerfarben'], ['photo', '📷', 'Originalfoto', 'Das Foto, aus dem die Karte erstellt wurde'], ['3d', '🧊', '3D', 'Gelände in 3D mit Wetter und Tageszeit']];
  UI.loadMapPhoto = async () => {
    const mm = C.state.map; if (!mm.photoId) return null;
    if (UI.mapPhotoImg && UI.mapPhotoImg.id === mm.photoId) return UI.mapPhotoImg;
    const url = await C.photoURL(mm.photoId); if (!url) return null;
    const img = new Image(); img.src = url;
    await new Promise((r) => { img.onload = r; img.onerror = r; });
    if (!img.naturalWidth) return null;
    return (UI.mapPhotoImg = { id: mm.photoId, img });
  };
  A.mapLayer = () => {
    const mm = C.state.map, hasPhoto = !!(mm.photoId && mm.photoWH === mm.w + 'x' + mm.h), cur = UI.mapLayer || 'map';
    const s = UI.sheet('<h2>🗂️ Kartenansicht</h2><div class="list">' + LAYERS.map(([k, e, l, d]) => {
      const dis = k === 'photo' && !hasPhoto;
      return '<button class="item' + (k === cur ? ' on' : '') + '" data-act="pick" data-k="' + k + '"' + (dis ? ' disabled' : '') + '><span class="avatar">' + e + '</span><div class="mid"><div class="t">' + l + (k === cur ? ' ✓' : '') + '</div><div class="s">' + (dis ? (mm.photoId ? 'Foto passt nicht mehr zur Karte (Gebiet hinzugefügt).' : 'Kein Foto gespeichert – erst bei neu fotografierten Karten verfügbar.') : d) + '</div></div></button>';
    }).join('') + '</div><button class="btn block' + (UI.mapContours ? ' pri' : '') + '" style="margin-top:12px" data-act="cont">〰️ Höhenlinien ' + (UI.mapContours ? 'ausblenden' : 'einblenden') + '</button>', {
      acts: {
        cont: () => { UI.mapContours = !UI.mapContours; s.close(); UI.render(true); },
        pick: async (b) => {
          const k = b.dataset.k; s.close();
          if (k === '3d') return UI.go('world3d');
          if (k === 'photo' && !(await UI.loadMapPhoto())) return UI.toast('Foto konnte nicht geladen werden.', { bad: true });
          UI.mapLayer = k; UI.render(true);
        }
      }
    });
  };
})(window.AV);
