/* AutoVerse – Weltkarten-Scanner und -Editor */
(function (AV) {
  'use strict';
  const U = AV.U, C = AV.C, D = AV.D, G = AV.Grid, P = AV.Geo, UI = AV.UI, esc = U.esc;
  const V = UI.views;

  const COL = { deep: [24, 74, 150], shallow: [52, 130, 214], sand: [226, 208, 140], land: [63, 174, 90] };
  const hexRgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

  /* ---------- Stilisierte Karte aus Raster berechnen ---------- */
  function buildTerrain(cells, w, h, landColorOf, hs, contours) {
    const K = Math.max(1, Math.min(6, Math.floor(Math.sqrt(1600000 / Math.max(1, w * h)))));
    const W = w * K, H = h * K;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d'); const img = ctx.createImageData(W, H); const px = img.data;
    const raw = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : cells[y * w + x]);
    // weich gezeichnete Küsten: Raster leicht weichzeichnen, dann bilinear mit Schwelle 0,5
    const field = new Float32Array((w + 2) * (h + 2));
    for (let y = -1; y <= h; y++) for (let x = -1; x <= w; x++) {
      field[(y + 1) * (w + 2) + x + 1] = (4 * raw(x, y) + 2 * (raw(x - 1, y) + raw(x + 1, y) + raw(x, y - 1) + raw(x, y + 1)) + raw(x - 1, y - 1) + raw(x + 1, y - 1) + raw(x - 1, y + 1) + raw(x + 1, y + 1)) / 16;
    }
    const cellAt = (x, y) => (x < -1 || y < -1 || x > w || y > h ? 0 : field[(y + 1) * (w + 2) + x + 1]);
    for (let py = 0; py < H; py++) {
      const fy = (py + 0.5) / K - 0.5, y0 = Math.floor(fy), ty = fy - y0;
      for (let pxx = 0; pxx < W; pxx++) {
        const fx = (pxx + 0.5) / K - 0.5, x0 = Math.floor(fx), tx = fx - x0;
        const a = cellAt(x0, y0), b = cellAt(x0 + 1, y0), c = cellAt(x0, y0 + 1), d = cellAt(x0 + 1, y0 + 1);
        const v = (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
        let col;
        if (v >= 0.5) {
          let bx = Math.round(fx), by = Math.round(fy);
          if (!raw(bx, by)) { let best = -1; for (const [qx, qy] of [[x0, y0], [x0 + 1, y0], [x0, y0 + 1], [x0 + 1, y0 + 1], [bx - 1, by], [bx + 1, by], [bx, by - 1], [bx, by + 1]]) { if (raw(qx, qy)) { const d = -((qx - fx) ** 2) - (qy - fy) ** 2; if (best === -1 || d > best) { best = d; bx = qx; by = qy; } } } if (best === -1) { bx = U.clamp(bx, 0, w - 1); by = U.clamp(by, 0, h - 1); } }
          col = landColorOf(bx, by);
          if (hs) {
            const hh = (x, y) => (x < 0 || y < 0 || x >= w || y >= h || !cells[y * w + x] ? hs[by * w + bx] : hs[y * w + x]);
            const shade = (hh(bx - 1, by - 1) - hh(bx + 1, by + 1)) * 0.07;
            col = shade > 0 ? mix(col, [255, 255, 255], Math.min(0.35, shade)) : mix(col, [0, 0, 0], Math.min(0.35, -shade));
            if (contours) {
              const cx = pxx - bx * K, cy = py - by * K, me = hs[by * w + bx];
              if ((cx === 0 && bx > 0 && cells[by * w + bx - 1] && hs[by * w + bx - 1] !== me) || (cy === 0 && by > 0 && cells[(by - 1) * w + bx] && hs[(by - 1) * w + bx] !== me)) col = mix(col, [40, 30, 20], 0.65);
            }
          }
          if (v < 0.58 && K > 1 && (!hs || hs[by * w + bx] === 0)) col = mix(col, COL.sand, 0.7);
          const n = ((bx * 73856093) ^ (by * 19349663)) & 7; col = mix(col, [0, 0, 0], n * 0.006);
        } else col = v > 0.18 ? mix(COL.deep, COL.shallow, Math.min(1, v * 2)) : COL.deep;
        const i = (py * W + pxx) * 4; px[i] = col[0]; px[i + 1] = col[1]; px[i + 2] = col[2]; px[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return { canvas: cv, K };
  }

  /* ================== Editor ================== */
  const TOOLS = [
    ['move', '✋', 'Bewegen'], ['select', '👆', 'Auswahl'], ['land', '🟩', 'Land'], ['water', '🟦', 'Wasser'], ['island', '🏝️', 'Insel +'], ['height', '⛰️', 'Höhe'],
    ['plot', '📐', 'Grundstück'], ['building', '🏠', 'Gebäude'], ['marker', '📍', 'Markierung'], ['road', '🛣️', 'Straße'], ['bridge', '🌉', 'Brücke'], ['erase', '🧽', 'Entfernen']
  ];
  const HTOOLS = [['mountain', '⛰️ Berg'], ['hill', '🌄 Hügel'], ['valley', '🏞️ Tal'], ['plateau', '🟫 Plateau'], ['up', '⬆️ Heben'], ['down', '⬇️ Senken'], ['smooth', '〰️ Glätten'], ['flat', '▬ Ebnen']];
  let ed = null; // Editor-Zustand
  const undoStack = [];
  let undoSave = null;

  V.world = () => {
    const m = C.state.map;
    if (undoSave !== C.state.id) { undoStack.length = 0; undoSave = C.state.id; }
    if (!m.w) {
      return {
        title: 'Weltkarte',
        html: '<div class="card center"><div style="font-size:56px">🗺️</div><h2>Noch keine Weltkarte</h2><p class="muted">Fotografiere eure Spielfläche möglichst von oben. Teppich wird zu Land, Fußboden zu Wasser.</p>' +
          '<div class="stack"><button class="btn pri block" data-go="scanmap">📸 Spielfläche fotografieren</button><button class="btn block" data-act="blank">Leere Karte zum Zeichnen</button></div></div>',
        acts: {
          blank: () => {
            const s = UI.sheet('<h2>Leere Karte</h2><p class="small muted">Alles ist Wasser. Land zeichnest du danach mit dem Finger.</p><div class="pick" data-pick="sz"><button data-val="80x60" class="on">Klein<br><span class="small muted">80 × 60</span></button><button data-val="120x90">Mittel<br><span class="small muted">120 × 90</span></button><button data-val="180x130">Groß<br><span class="small muted">180 × 130</span></button></div><button class="btn pri block" style="margin-top:14px" data-act="ok">Anlegen</button>', {
              acts: { ok: () => { const [w, h] = (UI.pickVal(s.el, 'sz') || '80x60').split('x').map(Number); s.close(); UI.run(() => C.replaceMap(w, h, new Uint8Array(w * h))); } }
            });
          }
        }
      };
    }
    const place = UI.pendingPlacement;
    const tool = (ed && ed.tool) || 'move';
    const me = UI.mapEdit && C.landItem('plot', UI.mapEdit.id) ? UI.mapEdit : (UI.mapEdit = null);
    const shape = (ed && ed.shape) || 'free';
    const SHAPES = [['free', '✏️ Frei'], ['rect', '▭ Eckig'], ['oval', '◯ Rund'], ['poly', '⬠ Punkte']];
    const editBar = me ? (me.mode === 'edit'
      ? '<div class="mapopt" style="bottom:82px">Ecken ziehen · ＋ antippen fügt Ecke ein · Ecke antippen zum Löschen</div><div class="maptools" style="justify-content:space-between"><button data-act="meCancel" style="flex:1"><span class="e">✕</span>Abbrechen</button><button data-act="meDel" data-medel style="flex:1" disabled><span class="e">🗑️</span>Ecke löschen</button><button data-act="meOk" class="on" style="flex:1.4"><span class="e">✓</span>Fertig</button></div>'
      : '<div class="mapopt" style="bottom:82px">' + (me.mode === 'split' ? '✂️ Ziehe eine Linie quer durch „' + esc(C.landItem('plot', me.id).name) + '“' : '🔗 Tippe das Nachbar-Grundstück an, das dazukommen soll') + '</div><div class="maptools"><button data-act="meCancel" style="flex:1"><span class="e">✕</span>Abbrechen</button></div>') : '';
    return {
      title: place ? 'Neues Gebiet platzieren' : 'Weltkarte', full: true,
      html: '<div class="mapwrap"><canvas></canvas>' +
        '<div class="maptop">' + (place ? '<span class="badge" style="background:rgba(18,21,40,.9)">Mit einem Finger verschieben</span>'
          : '<button class="btn sm" data-go="scanmap">📸 Foto</button><button class="btn sm" data-go="lands">📋 Gebiete</button><button class="btn sm" data-act="undo" ' + (undoStack.length ? '' : 'disabled') + '>↶</button><button class="btn sm" data-act="mapLayer" aria-label="Kartenansicht">🗂️</button><button class="btn sm" data-go="world3d" aria-label="3D-Ansicht">🧊</button>') +
        '<span class="grow"></span><button class="btn sm" data-act="zin" aria-label="Hineinzoomen">＋</button><button class="btn sm" data-act="zout" aria-label="Herauszoomen">－</button><button class="btn sm" data-act="fit" aria-label="Ganze Karte">⤢</button></div>' +
        '<div class="maptop" style="top:58px" data-legend></div>' + (UI.wxBadge && !place && !me ? UI.wxBadge() : '') +
        (me ? editBar : place ? '<div class="mapopt" style="bottom:72px;flex-wrap:wrap"><span>Größe</span><input type="range" min="0.2" max="3" step="0.05" value="' + place.scale + '" data-scale class="grow"><b data-sv>' + Math.round(place.scale * 100) + ' %</b></div>' +
          '<div class="maptools" style="justify-content:space-between"><button data-act="placeCancel" style="flex:1"><span class="e">✕</span>Abbrechen</button><button data-act="placeOk" class="on" style="flex:2"><span class="e">✓</span>Hier einfügen</button></div>'
          : '<div class="mapopt" data-shapes' + (tool === 'plot' ? '' : ' hidden') + ' style="gap:6px;padding:6px;overflow-x:auto">' + SHAPES.map(([k, l]) => '<button class="btn sm' + (shape === k ? ' pri' : '') + '" data-act="shape" data-k="' + k + '" style="flex:none">' + l + '</button>').join('') + '</div>' +
            '<div class="mapopt" data-hopt' + (tool === 'height' ? '' : ' hidden') + ' style="bottom:136px;gap:6px;padding:6px;overflow-x:auto">' + HTOOLS.map(([k, l]) => '<button class="btn sm' + (((ed && ed.hmode) || 'mountain') === k ? ' pri' : '') + '" data-act="hmode" data-k="' + k + '" style="flex:none">' + l + '</button>').join('') + '</div>' +
            '<div class="mapopt" data-polybar hidden style="bottom:136px;gap:6px;padding:6px"><span class="grow small" data-polyinfo></span><button class="btn sm" data-act="polyBack">↶ Ecke</button><button class="btn sm" data-act="polyCancel">✕</button><button class="btn sm pri" data-act="polyOk">✓ Fertig</button></div>' +
            '<div class="mapopt" data-opt' + (['land', 'water', 'island', 'height'].includes(tool) ? '' : ' hidden') + '><span>Pinsel</span><input type="range" min="0.5" max="8" step="0.5" value="' + ((ed && ed.brush) || 2) + '" data-brush class="grow"></div>' +
            '<div class="maptools">' + TOOLS.map(([k, e, l]) => '<button data-act="tool" data-k="' + k + '" class="' + (tool === k ? 'on' : '') + '"><span class="e">' + e + '</span>' + l + '</button>').join('') + '</div>') +
        '</div>',
      mount: (el) => mountEditor(el),
      unmount: () => { if (ed) { ed.dead = true; window.removeEventListener('resize', ed.onResize); if (ed.ro) ed.ro.disconnect(); } },
      onChange: () => { if (ed) { ed.terrainKey = null; ed.draw(); const u = U.$('[data-act=undo]'); if (u) u.disabled = !undoStack.length; drawLegend(); } },
      acts: {
        tool: (t) => { ed.tool = t.dataset.k; ed.poly = null; U.$$('.maptools button').forEach((b) => b.classList.toggle('on', b === t)); const o = U.$('[data-opt]'); if (o) o.hidden = !['land', 'water', 'island', 'height'].includes(ed.tool); const ho = U.$('[data-hopt]'); if (ho) ho.hidden = ed.tool !== 'height'; if (ed.tool === 'height' && !C.hasHeights()) UI.toast('Berg, Hügel, Tal oder Plateau wählen und auf Land tippen'); const sh = U.$('[data-shapes]'); if (sh) sh.hidden = ed.tool !== 'plot'; ed.bars(); ed.draw(); },
        hmode: (t) => { ed.hmode = t.dataset.k; U.$$('[data-hopt] button').forEach((b) => b.classList.toggle('pri', b === t)); if (ed.hmode === 'flat') flatSheet(); },
        contours: (t) => { UI.mapContours = !UI.mapContours; t.classList.toggle('pri', UI.mapContours); ed.terrainKey = null; ed.draw(); },
        shape: (t) => { ed.shape = t.dataset.k; ed.poly = null; U.$$('[data-shapes] button').forEach((b) => b.classList.toggle('pri', b === t)); ed.bars(); ed.draw(); UI.toast({ free: 'Mit dem Finger die Grenze nachfahren', rect: 'Rechteck aufziehen', oval: 'Kreis oder Oval aufziehen', poly: 'Ecken nacheinander antippen' }[ed.shape]); },
        polyBack: () => { if (ed.poly) { ed.poly.pop(); if (!ed.poly.length) ed.poly = null; ed.bars(); ed.draw(); } },
        polyCancel: () => { ed.poly = null; ed.bars(); ed.draw(); },
        polyOk: () => { if (ed.poly && ed.poly.length >= 3) { const pts = ed.poly; ed.poly = null; ed.bars(); ed.createPlot(pts); } else UI.toast('Mindestens 3 Ecken antippen', { bad: true }); },
        meCancel: () => { UI.mapEdit = null; if (ed) ed.edit = null; UI.render(); },
        meDel: () => { const e = ed && ed.edit; if (!e || e.sel == null) return; if (e.pts.length <= 3) return UI.toast('Mindestens 3 Ecken nötig', { bad: true }); e.pts.splice(e.sel, 1); e.sel = null; ed.bars(); ed.draw(); },
        meOk: () => { const e = ed && ed.edit; if (!e) return; pushUndo(); const r = UI.run(() => C.setPlotShape(e.id, e.pts)); if (r) { UI.mapEdit = null; ed.edit = null; warnOverlap(r); UI.toast('Grenzen gespeichert · ' + C.areaText(r)); UI.render(); } else undoStack.pop(); },
        zin: () => ed.zoomAt(ed.cw / 2, ed.ch / 2, 1.4), zout: () => ed.zoomAt(ed.cw / 2, ed.ch / 2, 1 / 1.4), fit: () => { ed.fit(); ed.draw(); },
        undo: () => undo(),
        placeCancel: () => { UI.pendingPlacement = null; UI.render(); },
        placeOk: () => {
          const p = UI.pendingPlacement, mm = C.state.map;
          UI.run(() => {
            pushUndo();
            const r = G.merge(C.mapCells(), mm.w, mm.h, p.cells, p.w, p.h, p.x, p.y, p.scale);
            C.setMapCells(r.w, r.h, r.cells, { dx: r.dx, dy: r.dy }, p.heights ? G.mergeHeights(C.mapHeights(), mm.w, mm.h, r, p.heights, p.cells, p.w, p.h, p.x, p.y, p.scale) : null);
            if (ed) { ed.ox -= r.dx * ed.s; ed.oy -= r.dy * ed.s; }
            UI.pendingPlacement = null; UI.render(); UI.toast('Neues Gebiet eingefügt');
          });
        }
      }
    };
  };

  function flatSheet() {
    const cur = ed.flatLevel == null ? 4 : ed.flatLevel;
    const s = UI.sheet('<h2>Auf welche Höhe ebnen?</h2><div class="list">' + G.LEVELS.map((l, i) => '<button class="item" data-act="lv" data-i="' + i + '"><span class="avatar" style="background:rgb(' + l.color.join(',') + ')"></span><div class="mid"><div class="t">Stufe ' + i + ' · ' + esc(l.name) + '</div></div>' + (i === cur ? '<b>✓</b>' : '') + '</button>').join('') + '</div>', {
      acts: { lv: (b) => { ed.flatLevel = Number(b.dataset.i); s.close(); UI.toast('Über das Land streichen: Stufe ' + ed.flatLevel); } }
    });
  }
  function warnOverlap(p) {
    const ov = C.plotOverlaps(p.pts, [p.id]);
    if (ov.length) setTimeout(() => UI.toast('⚠️ Überschneidet sich mit ' + ov.map((o) => o.plot.name + ' (≈ ' + Math.round(o.area) + ' Felder)').join(', '), { bad: true, ms: 5000 }), 900);
  }
  function pushUndo() { undoStack.push(JSON.stringify(C.state.map)); if (undoStack.length > 25) undoStack.shift(); }
  function undo() {
    const snap = undoStack.pop(); if (!snap) return;
    const old = JSON.parse(snap);
    C.mutate((s) => {
      // Besitz, Preise und Namen bleiben wie aktuell gebucht – Rückgängig betrifft nur die Zeichnung
      const keep = (arr, cur) => arr.forEach((it) => { const c = cur.find((x) => x.id === it.id); if (c) { it.ownerId = c.ownerId; it.price = c.price; it.name = c.name; it.named = c.named; } });
      keep(old.islands, s.map.islands); keep(old.plots, s.map.plots);
      // Gebiete mit Besitzer, die es im alten Stand nicht gab, nicht verlieren
      s.map.plots.forEach((p) => { if (p.ownerId && !old.plots.some((x) => x.id === p.id)) old.plots.push(p); });
      s.map.islands.forEach((i) => { if (i.ownerId && !old.islands.some((x) => x.id === i.id)) old.islands.push(i); });
      s.map = old; C.invalidateMap(); C.syncIslands(s);
    }, { type: 'map' });
    UI.toast('Rückgängig gemacht');
  }

  function drawLegend() {
    const box = U.$('[data-legend]'); if (!box) return;
    const owners = new Map();
    C.allLandItems().forEach((l) => { if (l.ownerId) { const p = C.player(l.ownerId); if (p) owners.set(p.id, p); } });
    box.innerHTML = owners.size ? '<div class="legend">' + Array.from(owners.values()).map((p) => '<span><i style="background:' + esc(p.color) + '"></i>' + esc(p.name) + '</span>').join('') + '</div>' : '';
  }

  function mountEditor(el) {
    const wrap = U.$('.mapwrap', el), cv = U.$('canvas', wrap), ctx = cv.getContext('2d');
    const prev = ed;
    ed = { hmode: prev ? prev.hmode : 'mountain', flatLevel: prev ? prev.flatLevel : 4, shape: prev ? prev.shape : 'free', poly: null, edit: null, tool: prev ? prev.tool : 'move', brush: prev ? prev.brush : 2, s: prev ? prev.s : 0, ox: prev ? prev.ox : 0, oy: prev ? prev.oy : 0, terrain: null, terrainKey: null, work: null, dead: false };
    const m = () => C.state.map;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const resize = () => { const r = wrap.getBoundingClientRect(); ed.cw = r.width; ed.ch = r.height; cv.width = r.width * dpr; cv.height = r.height * dpr; };
    ed.fit = () => { const mm = m(); const s = Math.min(ed.cw / mm.w, (ed.ch - 140) / mm.h) * 0.95; ed.s = s; ed.ox = (ed.cw - mm.w * s) / 2; ed.oy = 50 + (ed.ch - 140 - mm.h * s) / 2; };
    let ready = false;
    const initView = () => {
      if (ready || !ed.cw || !ed.ch) return; ready = true;
      if (!ed.s) ed.fit();
      if (UI.mapFocus) { const f = UI.mapFocus; UI.mapFocus = null; ed.s = f.fitW ? U.clamp(Math.min(ed.cw / (f.fitW * 1.6), (ed.ch - 200) / (f.fitH * 1.6)), 2, 60) : Math.max(ed.s, 10); ed.ox = ed.cw / 2 - f.x * ed.s; ed.oy = ed.ch / 2 - f.y * ed.s; }
      initPlace();
    };
    ed.onResize = () => { resize(); initView(); ed.draw(); };
    resize();
    window.addEventListener('resize', ed.onResize);
    if (window.ResizeObserver) { ed.ro = new ResizeObserver(() => ed.onResize()); ed.ro.observe(wrap); }
    const place = UI.pendingPlacement;
    const initPlace = () => { if (place && place.x == null) { const mm = m(); place.x = Math.round((-ed.ox + ed.cw / 2) / ed.s - place.w * place.scale / 2); place.y = Math.round((-ed.oy + ed.ch / 2) / ed.s - place.h * place.scale / 2); if (!Number.isFinite(place.x)) { place.x = mm.w + 2; place.y = 0; } } };
    initView();
    if (place) { const sc = U.$('[data-scale]', el); sc.addEventListener('input', () => { place.scale = Number(sc.value); U.$('[data-sv]', el).textContent = Math.round(place.scale * 100) + ' %'; ed.ghost = null; ed.draw(); }); }
    const br = U.$('[data-brush]', el); if (br) br.addEventListener('input', () => { ed.brush = Number(br.value); });
    drawLegend();
    const me = UI.mapEdit;
    if (me && me.mode === 'edit') { const pl = C.landItem('plot', me.id); ed.edit = { id: me.id, pts: pl.pts.map((q) => q.slice()), sel: null }; }
    if (me && !UI.mapFocus) { const pl = C.landItem('plot', me.id); if (pl) { const c = C.landCenter(pl); UI.mapFocus = { x: c[0], y: c[1], fitW: pl.w, fitH: pl.h }; ready = false; initView(); } }
    UI.mapView = () => (ed && !ed.dead ? { s: ed.s, ox: ed.ox, oy: ed.oy } : null); // für Tests und Positionsangaben
    ed.bars = () => {
      const pb = U.$('[data-polybar]', el); if (pb) { pb.hidden = !ed.poly; const inf = U.$('[data-polyinfo]', el); if (inf && ed.poly) inf.textContent = ed.poly.length + ' Ecken' + (ed.poly.length >= 3 ? ' · ≈ ' + Math.round(P.area(ed.poly)) + ' Felder' : ''); }
      const d = U.$('[data-medel]', el); if (d) d.disabled = !(ed.edit && ed.edit.sel != null);
    };
    ed.createPlot = (pts) => {
      pushUndo();
      const p = UI.run(() => C.addPlotShape(pts));
      if (!p) { undoStack.pop(); ed.draw(); return; }
      UI.toast(p.name + ' · ' + C.areaText(p)); warnOverlap(p); UI.landSheet('plot', p.id);
    };

    const toWorld = (sx, sy) => [(sx - ed.ox) / ed.s, (sy - ed.oy) / ed.s];
    const landColorFn = () => {
      const { labels } = C.mapLabels(), mm = m();
      const byLabel = new Map();
      mm.islands.forEach((i) => { if (i.lost || !i.ownerId) return; const p = C.player(i.ownerId); if (!p) return; const lab = labels[i.ay * mm.w + i.ax]; if (lab >= 0) byLabel.set(lab, hexRgb(p.color)); });
      const hs = ed.hwork || C.mapHeights();
      const layer = UI.mapLayer || 'map';
      return (x, y) => { const lv = G.LEVELS[hs[y * mm.w + x]], base = layer === 'pol' ? [196, 190, 170] : lv ? lv.color : COL.land; if (ed.work || layer === 'height') return base; const t = byLabel.get(labels[y * mm.w + x]); return t ? mix(base, t, layer === 'pol' ? 0.8 : 0.45) : base; };
    };
    ed.draw = () => {
      if (ed.dead) return;
      if (ed.raf) return;
      ed.raf = requestAnimationFrame(() => { ed.raf = 0; paint(); });
    };
    function paint() {
      const mm = m();
      if (!mm.w || !mm.h) { if (!ed.dead) UI.render(); return; }
      const key = ed.work || ed.hwork ? null : mm.cells + '|' + mm.heights + '|' + !!UI.mapContours + '|' + (UI.mapLayer || 'map') + '|' + mm.w + '|' + mm.islands.map((i) => i.ownerId + i.ax + ',' + i.ay).join() + C.players().map((p) => p.color).join();
      if (ed.work || ed.hwork || !ed.terrain || ed.terrainKey !== key) {
        ed.terrain = buildTerrain(ed.work || C.mapCells(), mm.w, mm.h, landColorFn(), (UI.mapLayer === 'pol' ? null : ed.hwork || C.mapHeights()), !!UI.mapContours || UI.mapLayer === 'height');
        ed.terrainKey = key;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#0d1a33'; ctx.fillRect(0, 0, ed.cw, ed.ch);
      const s = ed.s;
      ctx.imageSmoothingEnabled = s / ed.terrain.K < 3;
      ctx.drawImage(ed.terrain.canvas, ed.ox, ed.oy, mm.w * s, mm.h * s);
      if (UI.mapLayer === 'photo' && UI.mapPhotoImg && UI.mapPhotoImg.id === mm.photoId && mm.photoWH === mm.w + 'x' + mm.h) ctx.drawImage(UI.mapPhotoImg.img, ed.ox, ed.oy, mm.w * s, mm.h * s);
      ctx.strokeStyle = 'rgba(255,255,255,.18)'; ctx.lineWidth = 1; ctx.strokeRect(ed.ox, ed.oy, mm.w * s, mm.h * s);
      // Grundstücke
      const poly = (pts) => { ctx.beginPath(); pts.forEach(([x, y], i) => { const sx = ed.ox + x * s, sy = ed.oy + y * s; if (i) ctx.lineTo(sx, sy); else ctx.moveTo(sx, sy); }); ctx.closePath(); };
      const me = UI.mapEdit;
      mm.plots.forEach((p) => {
        const o = p.ownerId ? C.player(p.ownerId) : null;
        const editing = ed.edit && ed.edit.id === p.id, focus = me && me.id === p.id;
        const pts = editing ? ed.edit.pts : p.pts;
        poly(pts);
        ctx.fillStyle = o ? o.color + '66' : 'rgba(255,255,255,.12)'; ctx.fill();
        ctx.setLineDash(focus ? [] : [6, 4]); ctx.strokeStyle = focus ? '#ffd43b' : o ? o.color : 'rgba(255,255,255,.8)'; ctx.lineWidth = focus ? 3 : 2; ctx.stroke(); ctx.setLineDash([]);
        const w = p.w * s, h = p.h * s;
        if (w > 50 && h > 16 && !editing) { const [cx, cy] = C.landCenter(p); ctx.font = '600 11px system-ui'; ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(p.name + (C.landOnSale('plot', p.id) ? ' 🏷️' : ''), ed.ox + cx * s, ed.oy + cy * s, w - 8); }
      });
      // Grenzpunkte beim Bearbeiten
      if (ed.edit) {
        const e = ed.edit;
        e.pts.forEach(([x, y], i) => {
          const q = e.pts[(i + 1) % e.pts.length], mx = ed.ox + (x + q[0]) / 2 * s, my = ed.oy + (y + q[1]) / 2 * s;
          ctx.beginPath(); ctx.arc(mx, my, 7, 0, Math.PI * 2); ctx.fillStyle = 'rgba(18,21,40,.85)'; ctx.fill(); ctx.strokeStyle = '#ffd43b'; ctx.lineWidth = 1.5; ctx.stroke();
          ctx.fillStyle = '#ffd43b'; ctx.font = '700 12px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('+', mx, my + 0.5);
        });
        e.pts.forEach(([x, y], i) => { ctx.beginPath(); ctx.arc(ed.ox + x * s, ed.oy + y * s, i === e.sel ? 11 : 9, 0, Math.PI * 2); ctx.fillStyle = i === e.sel ? '#ff6b6b' : '#ffd43b'; ctx.fill(); ctx.strokeStyle = '#121528'; ctx.lineWidth = 2; ctx.stroke(); });
      }
      // Freihand / Ecken / Rund beim Zeichnen
      const live = ed.free || ed.poly;
      if (live && live.length) {
        ctx.beginPath(); live.forEach(([x, y], i) => { const sx = ed.ox + x * s, sy = ed.oy + y * s; if (i) ctx.lineTo(sx, sy); else ctx.moveTo(sx, sy); });
        if (live.length > 2) ctx.closePath();
        ctx.fillStyle = 'rgba(255,212,59,.15)'; ctx.fill(); ctx.strokeStyle = '#ffd43b'; ctx.lineWidth = 2.5; ctx.setLineDash(ed.free ? [] : [6, 4]); ctx.stroke(); ctx.setLineDash([]);
        if (ed.poly) ed.poly.forEach(([x, y], i) => { ctx.beginPath(); ctx.arc(ed.ox + x * s, ed.oy + y * s, i === 0 ? 10 : 6, 0, Math.PI * 2); ctx.fillStyle = i === 0 ? '#ffd43b' : '#fff'; ctx.fill(); });
      }
      if (ed.cut) { ctx.beginPath(); ctx.moveTo(ed.ox + ed.cut[0][0] * s, ed.oy + ed.cut[0][1] * s); ctx.lineTo(ed.ox + ed.cut[1][0] * s, ed.oy + ed.cut[1][1] * s); ctx.strokeStyle = '#ff6b6b'; ctx.lineWidth = 3; ctx.setLineDash([10, 6]); ctx.stroke(); ctx.setLineDash([]); }
      // Straßen und Brücken
      mm.lines.concat(ed.liveLine ? [ed.liveLine] : []).forEach((l) => {
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        const path = () => { ctx.beginPath(); l.pts.forEach(([x, y], i) => { const sx = ed.ox + x * s, sy = ed.oy + y * s; if (i) ctx.lineTo(sx, sy); else ctx.moveTo(sx, sy); }); };
        if (l.type === 'bridge') {
          path(); ctx.strokeStyle = '#5b3a1e'; ctx.lineWidth = Math.max(7, s * 1.4); ctx.stroke();
          path(); ctx.strokeStyle = '#a0703f'; ctx.lineWidth = Math.max(5, s * 1.1); ctx.stroke();
          path(); ctx.setLineDash([2, Math.max(4, s * 0.5)]); ctx.strokeStyle = '#5b3a1e'; ctx.lineWidth = Math.max(5, s * 1.1); ctx.stroke(); ctx.setLineDash([]);
        } else {
          path(); ctx.strokeStyle = '#3b3f4a'; ctx.lineWidth = Math.max(6, s * 1.2); ctx.stroke();
          path(); ctx.setLineDash([Math.max(4, s), Math.max(4, s)]); ctx.strokeStyle = '#f5d76e'; ctx.lineWidth = Math.max(1, s * 0.12); ctx.stroke(); ctx.setLineDash([]);
        }
      });
      // Inselnamen
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      mm.islands.forEach((i) => {
        if (i.lost) return;
        const sx = ed.ox + (i.ax + 0.5) * s, sy = ed.oy + (i.ay + 0.5) * s;
        const o = i.ownerId ? C.player(i.ownerId) : null;
        const label = i.name + (o ? ' · ' + o.name : '') + (C.landOnSale('island', i.id) ? ' 🏷️' : '');
        ctx.font = '700 13px system-ui';
        const tw = ctx.measureText(label).width;
        ctx.fillStyle = 'rgba(10,12,25,.72)'; roundRect(ctx, sx - tw / 2 - 7, sy - 11, tw + 14, 22, 11); ctx.fill();
        if (o) { ctx.fillStyle = o.color; ctx.fillRect(sx - tw / 2 - 1, sy + 8, tw + 2, 2); }
        ctx.fillStyle = '#fff'; ctx.fillText(label, sx, sy + 1);
      });
      // Markierungen
      mm.markers.forEach((k) => {
        const sx = ed.ox + (k.x + 0.5) * s, sy = ed.oy + (k.y + 0.5) * s, fs = Math.max(16, Math.min(40, s * 2.2));
        ctx.font = fs + 'px system-ui'; ctx.fillText(k.icon || '📍', sx, sy);
        if (k.label) { ctx.font = '600 11px system-ui'; const tw = ctx.measureText(k.label).width; ctx.fillStyle = 'rgba(10,12,25,.7)'; roundRect(ctx, sx - tw / 2 - 4, sy + fs / 2, tw + 8, 16, 6); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillText(k.label, sx, sy + fs / 2 + 8); }
      });
      // Rechteck beim Zeichnen
      if (ed.rect) {
        const r = ed.rect, x = ed.ox + Math.min(r.x0, r.x1) * s, y = ed.oy + Math.min(r.y0, r.y1) * s, w = Math.abs(r.x1 - r.x0) * s, h = Math.abs(r.y1 - r.y0) * s;
        ctx.strokeStyle = '#ffd43b'; ctx.fillStyle = 'rgba(255,212,59,.15)'; ctx.setLineDash([5, 4]); ctx.lineWidth = 2;
        if (r.oval) { ctx.beginPath(); ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); } else { ctx.fillRect(x, y, w, h); ctx.strokeRect(x, y, w, h); }
        ctx.setLineDash([]);
        const a = r.oval ? Math.PI * Math.abs(r.x1 - r.x0) * Math.abs(r.y1 - r.y0) / 4 : Math.abs(r.x1 - r.x0) * Math.abs(r.y1 - r.y0);
        if (a >= 1) { ctx.font = '700 12px system-ui'; ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('≈ ' + Math.round(a) + ' Felder', x + w / 2, y + h / 2); }
      }
      // Platzierung
      const p = UI.pendingPlacement;
      if (p) {
        if (!ed.ghost) {
          const g = document.createElement('canvas'); g.width = p.w; g.height = p.h; const gx = g.getContext('2d'); const im = gx.createImageData(p.w, p.h);
          for (let i = 0; i < p.cells.length; i++) { const o = i * 4; if (p.cells[i]) { im.data[o] = 140; im.data[o + 1] = 230; im.data[o + 2] = 120; im.data[o + 3] = 210; } else { im.data[o + 3] = 40; im.data[o] = im.data[o + 1] = im.data[o + 2] = 255; } }
          gx.putImageData(im, 0, 0); ed.ghost = g;
        }
        ctx.imageSmoothingEnabled = false;
        const gx = ed.ox + p.x * s, gy = ed.oy + p.y * s, gw = p.w * p.scale * s, gh = p.h * p.scale * s;
        ctx.drawImage(ed.ghost, gx, gy, gw, gh);
        ctx.strokeStyle = '#ffd43b'; ctx.lineWidth = 2; ctx.setLineDash([8, 5]); ctx.strokeRect(gx, gy, gw, gh); ctx.setLineDash([]);
      }
    }
    function roundRect(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
    ed.zoomAt = (sx, sy, f) => { const ns = U.clamp(ed.s * f, 0.5, 80); f = ns / ed.s; ed.ox = sx - (sx - ed.ox) * f; ed.oy = sy - (sy - ed.oy) * f; ed.s = ns; ed.draw(); };

    /* ---- Zeiger (Finger/Maus) ---- */
    const pts = new Map(); let gesture = null, stroke = null, pinch = null;
    const pos = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    cv.addEventListener('pointerdown', (e) => {
      cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, pos(e));
      if (pts.size === 2) { cancelStroke(); const [a, b] = Array.from(pts.values()); pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), cx: (a[0] + b[0]) / 2, cy: (a[1] + b[1]) / 2 }; gesture = 'pinch'; return; }
      if (pts.size > 2) return;
      const [sx, sy] = pos(e), [wx, wy] = toWorld(sx, sy);
      gesture = { sx, sy, lx: sx, ly: sy, moved: false, wx, wy };
      let tool = UI.pendingPlacement ? 'place' : ed.tool;
      const me = UI.mapEdit;
      if (me) tool = 'me-' + me.mode;
      gesture.tool = tool;
      if (tool === 'me-edit') {
        const e = ed.edit; let best = -1, bd = 22;
        e.pts.forEach(([x, y], i) => { const d = Math.hypot(ed.ox + x * ed.s - sx, ed.oy + y * ed.s - sy); if (d < bd) { bd = d; best = i; } });
        if (best >= 0) gesture.vtx = best;
        else e.pts.forEach(([x, y], i) => { const q = e.pts[(i + 1) % e.pts.length]; const d = Math.hypot(ed.ox + (x + q[0]) / 2 * ed.s - sx, ed.oy + (y + q[1]) / 2 * ed.s - sy); if (d < 16 && gesture.vtx == null) { e.pts.splice(i + 1, 0, [(x + q[0]) / 2, (y + q[1]) / 2]); gesture.vtx = i + 1; gesture.inserted = true; e.sel = null; ed.bars(); ed.draw(); } });
      }
      if (tool === 'me-split') ed.cut = [[wx, wy], [wx, wy]];
      if (tool === 'height' && ['up', 'down', 'smooth', 'flat'].includes(ed.hmode)) {
        const mm = m(); ed.hwork = C.mapHeights().slice(); ed.htouch = new Uint8Array(mm.w * mm.h); ed.hlast = [wx, wy];
        G.heightBrush(ed.hwork, C.mapCells(), mm.w, mm.h, wx, wy, ed.brush, ed.hmode, ed.flatLevel, ed.hmode === 'smooth' ? null : ed.htouch); ed.draw();
      }
      if (tool === 'plot' && ed.shape === 'free') ed.free = [[wx, wy]];
      if (tool === 'plot' && (ed.shape === 'rect' || ed.shape === 'oval')) ed.rect = ed.shape === 'oval' ? { oval: true, x0: wx, y0: wy, x1: wx, y1: wy } : { x0: Math.round(wx), y0: Math.round(wy), x1: Math.round(wx), y1: Math.round(wy) };
      if (tool === 'land' || tool === 'water') { stroke = { v: tool === 'land' ? 1 : 0, last: [wx, wy] }; ed.work = C.mapCells().slice(); G.paintCircle(ed.work, m().w, m().h, wx, wy, ed.brush, stroke.v); ed.draw(); }
      if (tool === 'road' || tool === 'bridge') { ed.liveLine = { type: tool, pts: [[wx, wy]] }; }
    });
    cv.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, pos(e));
      if (gesture === 'pinch' && pts.size >= 2) {
        const [a, b] = Array.from(pts.values()); const d = Math.hypot(a[0] - b[0], a[1] - b[1]), cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2;
        ed.ox += cx - pinch.cx; ed.oy += cy - pinch.cy; ed.zoomAt(cx, cy, d / (pinch.d || d)); pinch = { d, cx, cy }; return;
      }
      if (!gesture || gesture === 'pinch') return;
      const [sx, sy] = pos(e), [wx, wy] = toWorld(sx, sy);
      if (Math.hypot(sx - gesture.sx, sy - gesture.sy) > 6) gesture.moved = true;
      const t = gesture.tool;
      if (t === 'me-edit' && gesture.vtx != null) { if (gesture.moved) { ed.edit.pts[gesture.vtx] = [Math.round(wx * 10) / 10, Math.round(wy * 10) / 10]; ed.draw(); } }
      else if (t === 'me-split') { ed.cut[1] = [wx, wy]; ed.draw(); }
      else if (t === 'height' && ed.hwork) {
        const mm = m(), [lx, ly] = ed.hlast, steps = Math.max(1, Math.ceil(Math.hypot(wx - lx, wy - ly) / Math.max(0.3, ed.brush / 2)));
        for (let k = 1; k <= steps; k++) G.heightBrush(ed.hwork, C.mapCells(), mm.w, mm.h, lx + (wx - lx) * k / steps, ly + (wy - ly) * k / steps, ed.brush, ed.hmode, ed.flatLevel, ed.hmode === 'smooth' ? null : ed.htouch);
        ed.hlast = [wx, wy]; ed.draw();
      }
      else if (t === 'plot' && ed.free) { const l = ed.free[ed.free.length - 1]; if (Math.hypot(wx - l[0], wy - l[1]) * ed.s > 4) { ed.free.push([wx, wy]); ed.draw(); } }
      else if (t === 'move' || t === 'select' || t === 'erase' || t === 'building' || t === 'marker' || t === 'island' || t === 'me-edit' || t === 'me-merge' || (t === 'height' && !ed.hwork) || (t === 'plot' && ed.shape === 'poly')) { if (gesture.moved) { ed.ox += sx - gesture.lx; ed.oy += sy - gesture.ly; ed.draw(); } }
      else if (t === 'place') { const p = UI.pendingPlacement; p.x += (sx - gesture.lx) / ed.s; p.y += (sy - gesture.ly) / ed.s; ed.draw(); }
      else if (stroke) {
        const [lx, ly] = stroke.last, steps = Math.max(1, Math.ceil(Math.hypot(wx - lx, wy - ly) / Math.max(0.3, ed.brush / 2)));
        for (let k = 1; k <= steps; k++) G.paintCircle(ed.work, m().w, m().h, lx + (wx - lx) * k / steps, ly + (wy - ly) * k / steps, ed.brush, stroke.v);
        stroke.last = [wx, wy]; ed.draw();
      } else if (ed.rect) { ed.rect.x1 = ed.rect.oval ? wx : Math.round(wx); ed.rect.y1 = ed.rect.oval ? wy : Math.round(wy); if (ed.rect.oval && e.shiftKey) { const d = Math.max(Math.abs(wx - ed.rect.x0), Math.abs(wy - ed.rect.y0)); ed.rect.x1 = ed.rect.x0 + Math.sign(wx - ed.rect.x0) * d; ed.rect.y1 = ed.rect.y0 + Math.sign(wy - ed.rect.y0) * d; } ed.draw(); }
      else if (ed.liveLine) { const l = ed.liveLine.pts[ed.liveLine.pts.length - 1]; if (Math.hypot(wx - l[0], wy - l[1]) * ed.s > 10) { ed.liveLine.pts.push([wx, wy]); ed.draw(); } }
      gesture.lx = sx; gesture.ly = sy;
    });
    const end = (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.delete(e.pointerId);
      if (gesture === 'pinch') { if (pts.size === 0) gesture = null; return; }
      if (!gesture) return;
      const g = gesture; gesture = null;
      if (e.type === 'pointercancel') { cancelStroke(); return; }
      finish(g);
    };
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
    cv.addEventListener('wheel', (e) => { e.preventDefault(); const [sx, sy] = pos(e); ed.zoomAt(sx, sy, e.deltaY < 0 ? 1.15 : 1 / 1.15); }, { passive: false });

    function cancelStroke() { ed.hwork = null; stroke = null; ed.work = null; ed.rect = null; ed.liveLine = null; ed.free = null; ed.cut = null; ed.draw(); }
    function finish(g) {
      const mm = m(), t = g.tool;
      if (stroke) {
        const cells = ed.work; stroke = null;
        pushUndo(); C.setMapCells(mm.w, mm.h, cells); ed.work = null; ed.terrainKey = null; ed.draw();
        return;
      }
      if (t === 'height') {
        if (ed.hwork) { const hs = ed.hwork; ed.hwork = null; pushUndo(); C.setHeights(hs); ed.terrainKey = null; ed.draw(); return; }
        if (g.moved) return;
        if (!C.mapCells()[Math.floor(g.wy) * m().w + Math.floor(g.wx)]) return UI.toast('Höhen gibt es nur auf Land', { bad: true });
        const hs = C.mapHeights().slice(), mm = m();
        G.stamp(hs, C.mapCells(), mm.w, mm.h, Math.floor(g.wx) + 0.5, Math.floor(g.wy) + 0.5, Math.max(2, ed.brush * 2.5), ed.hmode);
        pushUndo(); C.setHeights(hs); UI.toast({ mountain: 'Berg', hill: 'Hügel', valley: 'Tal', plateau: 'Hochplateau' }[ed.hmode] + ' gesetzt · Pinselgröße = Breite'); return;
      }
      if (t === 'me-edit') {
        const e = ed.edit;
        if (g.vtx != null && !g.moved && !g.inserted) { e.sel = e.sel === g.vtx ? null : g.vtx; }
        ed.bars(); ed.draw(); return;
      }
      if (t === 'me-split') {
        const [a, b] = ed.cut; ed.cut = null; ed.draw();
        if (Math.hypot(b[0] - a[0], b[1] - a[1]) * ed.s < 20) return UI.toast('Linie quer durch das Grundstück ziehen');
        pushUndo();
        const parts = UI.run(() => C.splitPlot(UI.mapEdit.id, a, b));
        if (!parts) { undoStack.pop(); return; }
        UI.mapEdit = null; UI.toast('Geteilt in ' + parts.length + ' Grundstücke: ' + parts.map((x) => C.landSize(x)).join(' + ') + ' Felder', { action: 'Rückgängig', onAction: () => undo() }); UI.render(); return;
      }
      if (t === 'me-merge') {
        if (g.moved) return;
        const hit = hitTest(g.sx, g.sy, g.wx, g.wy);
        if (!hit || hit.kind !== 'plot' || hit.obj.id === UI.mapEdit.id) return UI.toast('Bitte ein anderes Grundstück antippen', { bad: true });
        pushUndo();
        const r = UI.run(() => C.mergePlots(UI.mapEdit.id, hit.obj.id));
        if (!r) { undoStack.pop(); return; }
        UI.mapEdit = null; UI.toast('Zusammengeführt · ' + C.areaText(r), { action: 'Rückgängig', onAction: () => undo() }); UI.render(); return;
      }
      if (t === 'plot' && ed.free) {
        const raw = ed.free; ed.free = null;
        let len = 0; for (let i = 1; i < raw.length; i++) len += Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]);
        if (raw.length < 4 || len < 3) { ed.draw(); return UI.toast('Mit dem Finger einmal um das Grundstück herumfahren'); }
        ed.createPlot(P.simplify(P.smooth(raw, 2), 0.12)); ed.draw(); return;
      }
      if (t === 'plot' && ed.shape === 'poly') {
        if (g.moved) return;
        ed.poly = ed.poly || [];
        const first = ed.poly[0];
        if (first && ed.poly.length >= 3 && Math.hypot(ed.ox + first[0] * ed.s - g.sx, ed.oy + first[1] * ed.s - g.sy) < 18) { const pts = ed.poly; ed.poly = null; ed.bars(); ed.createPlot(pts); return; }
        ed.poly.push([Math.round(g.wx * 10) / 10, Math.round(g.wy * 10) / 10]); ed.bars(); ed.draw(); return;
      }
      if (t === 'plot' && ed.rect) {
        const r = ed.rect; ed.rect = null;
        const w = Math.abs(r.x1 - r.x0), h = Math.abs(r.y1 - r.y0);
        if (w >= 1 && h >= 1) {
          if (r.oval) ed.createPlot(P.ellipse((r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2, w / 2, h / 2, Math.round(U.clamp((w + h) * 2, 16, 48))));
          else ed.createPlot(P.rect(Math.min(r.x0, r.x1), Math.min(r.y0, r.y1), w, h));
        } else UI.toast(r.oval ? 'Zum Zeichnen einen Kreis aufziehen' : 'Zum Zeichnen mit dem Finger ein Rechteck aufziehen');
        ed.draw(); return;
      }
      if ((t === 'road' || t === 'bridge') && ed.liveLine) {
        const l = ed.liveLine; ed.liveLine = null;
        if (l.pts.length >= 2) { pushUndo(); UI.run(() => C.addLine(t, l.pts.map(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10]))); }
        else UI.toast('Zum Zeichnen mit dem Finger ziehen');
        ed.draw(); return;
      }
      if (g.moved) return;
      const wx = g.wx, wy = g.wy;
      if (t === 'island') {
        pushUndo(); const cells = C.mapCells().slice(); G.paintCircle(cells, mm.w, mm.h, wx, wy, Math.max(2.5, ed.brush * 1.6), 1);
        C.setMapCells(mm.w, mm.h, cells); const isl = C.islandAt(wx, wy); if (isl) UI.toast(isl.name + ' – mit „Auswahl“ antippen zum Benennen'); return;
      }
      if (t === 'building' || t === 'marker') { markerSheet(null, t, Math.floor(wx), Math.floor(wy)); return; }
      const hit = hitTest(g.sx, g.sy, wx, wy);
      if (t === 'erase') {
        if (!hit) return UI.toast('Hier ist nichts zum Entfernen');
        if (hit.kind === 'marker') { pushUndo(); C.deleteMarker(hit.obj.id); UI.toast('Markierung entfernt'); }
        else if (hit.kind === 'line') { pushUndo(); C.deleteLine(hit.obj.id); UI.toast((hit.obj.type === 'bridge' ? 'Brücke' : 'Straße') + ' entfernt'); }
        else if (hit.kind === 'plot') { UI.confirm({ title: hit.obj.name + ' entfernen?', ok: 'Entfernen', danger: true }).then((ok) => { if (ok) { pushUndo(); UI.run(() => C.deleteLand('plot', hit.obj.id)); } }); }
        else UI.toast('Inseln entfernst du mit dem Wasser-Pinsel');
        return;
      }
      if (t === 'select' || t === 'move') {
        if (!hit) return t === 'select' ? UI.toast('Nichts ausgewählt') : undefined;
        if (hit.kind === 'marker') markerSheet(hit.obj);
        else if (hit.kind === 'line') lineSheet(hit.obj);
        else UI.landSheet(hit.kind, hit.obj.id);
      }
    }
    function hitTest(sx, sy, wx, wy) {
      const mm = m(), s = ed.s;
      for (const k of mm.markers.slice().reverse()) { const kx = ed.ox + (k.x + 0.5) * s, ky = ed.oy + (k.y + 0.5) * s; if (Math.hypot(kx - sx, ky - sy) < Math.max(20, s * 1.3)) return { kind: 'marker', obj: k }; }
      for (const l of mm.lines.slice().reverse()) for (let i = 1; i < l.pts.length; i++) {
        const ax = ed.ox + l.pts[i - 1][0] * s, ay = ed.oy + l.pts[i - 1][1] * s, bx = ed.ox + l.pts[i][0] * s, by = ed.oy + l.pts[i][1] * s;
        const dx = bx - ax, dy = by - ay, len = dx * dx + dy * dy || 1, tt = U.clamp(((sx - ax) * dx + (sy - ay) * dy) / len, 0, 1);
        if (Math.hypot(ax + dx * tt - sx, ay + dy * tt - sy) < Math.max(12, s * 0.8)) return { kind: 'line', obj: l };
      }
      for (const p of mm.plots.slice().reverse()) if (P.contains(p.pts, wx, wy)) return { kind: 'plot', obj: p };
      const isl = C.islandAt(wx, wy); if (isl) return { kind: 'island', obj: isl };
      return null;
    }
    function markerSheet(k, type, x, y) {
      const isNew = !k; const icons = D.MARKER_ICONS;
      const cur = k || { icon: type === 'building' ? '🏠' : '📍', label: '' };
      const s = UI.sheet('<h2>' + (isNew ? (type === 'building' ? 'Gebäude markieren' : 'Markierung setzen') : 'Markierung') + '</h2><div class="emojis" data-pick="icon">' + icons.map((i) => '<button data-val="' + i + '" class="' + (i === cur.icon ? 'on' : '') + '">' + i + '</button>').join('') + '</div>' +
        '<label class="f" style="margin-top:12px"><span>Beschriftung (optional)</span><input class="in" name="label" value="' + esc(cur.label || '') + '" maxlength="30"></label>' +
        '<div class="btnrow">' + (isNew ? '' : '<button class="btn danger" data-act="del">Entfernen</button>') + '<button class="btn pri" data-act="ok">' + (isNew ? 'Setzen' : 'Speichern') + '</button></div>', {
        acts: {
          ok: () => { const data = { icon: UI.pickVal(s.el, 'icon') || cur.icon, label: U.$('[name=label]', s.el).value.trim() }; pushUndo(); if (isNew) C.addMarker(Object.assign({ type, x, y }, data)); else C.updateMarker(k.id, data); s.close(); },
          del: () => { pushUndo(); C.deleteMarker(k.id); s.close(); }
        }
      });
    }
    function lineSheet(l) {
      const s = UI.sheet('<h2>' + (l.type === 'bridge' ? '🌉 Brücke' : '🛣️ Straße') + '</h2><div class="btnrow"><button class="btn" data-act="sw">In ' + (l.type === 'bridge' ? 'Straße' : 'Brücke') + ' umwandeln</button><button class="btn danger" data-act="del">Entfernen</button></div>', {
        acts: {
          sw: () => { pushUndo(); C.mutate((st) => { const x = st.map.lines.find((y) => y.id === l.id); if (x) x.type = x.type === 'bridge' ? 'road' : 'bridge'; }, { type: 'map' }); s.close(); },
          del: () => { pushUndo(); C.deleteLine(l.id); s.close(); }
        }
      });
    }
    ed.draw();
  }

  /* ================== Scanner ================== */
  let sc = null;
  const resetScan = () => { sc = { img: null, rgba: null, iw: 0, ih: 0, land: [], water: [], hs: [], heights: null, threshold: 28, detail: 120, minSize: 8, strokes: [], mode: 'land', brush: 0.025, show: 'overlay', cells: null, gw: 0, gh: 0, islands: 0 }; };

  V.scanmap = () => {
    if (!sc) resetScan();
    if (!sc.img) return {
      title: 'Spielfläche scannen', parent: 'world',
      html: '<div class="card center"><div style="font-size:56px">🗺️</div><h2>Spielfläche fotografieren</h2>' +
        '<ul class="small muted" style="text-align:left;line-height:1.6"><li>Möglichst <b>von oben</b> und mit der ganzen Fläche im Bild.</li><li>Gleichmäßiges Licht, wenig Schatten.</li><li>Autos und Kapla-Steine stören nicht – die korrigierst du danach mit dem Pinsel.</li></ul>' +
        '<div class="stack"><button class="btn pri block" data-act="shoot" data-cam="1">📷 Kamera öffnen</button><button class="btn block" data-act="shoot">🖼️ Aus Galerie wählen</button></div></div>' +
        (C.state.map.w ? '<p class="small muted center">Es gibt schon eine Karte. Das neue Foto kannst du anschließend daneben einfügen oder die Karte ersetzen.</p>' : ''),
      acts: {
        shoot: async (t) => {
          const f = await UI.pickPhoto(!!t.dataset.cam); if (!f) return;
          await UI.runAsync(async () => {
            const img = await U.loadImage(f);
            const scale = Math.min(1, 420 / Math.max(img.naturalWidth, img.naturalHeight));
            const iw = Math.max(1, Math.round(img.naturalWidth * scale)), ih = Math.max(1, Math.round(img.naturalHeight * scale));
            const c = document.createElement('canvas'); c.width = iw; c.height = ih; const x = c.getContext('2d'); x.drawImage(img, 0, 0, iw, ih);
            resetScan(); sc.img = c; sc.rgba = x.getImageData(0, 0, iw, ih).data; sc.iw = iw; sc.ih = ih;
            const hi = document.createElement('canvas'); const hs = Math.min(1, 1100 / Math.max(img.naturalWidth, img.naturalHeight)); hi.width = Math.round(img.naturalWidth * hs); hi.height = Math.round(img.naturalHeight * hs); hi.getContext('2d').drawImage(img, 0, 0, hi.width, hi.height); sc.view = hi;
            autoDetect();
          });
          UI.render();
        }
      }
    };
    const ready = sc.land.length > 0 || sc.auto || !!sc.ai || !!sc.allLand;
    const sw = (arr, kind) => arr.map((s, i) => '<button class="swatch" style="background:rgb(' + s.rgb.join(',') + ');color:#fff;font-weight:800;font-size:12px;text-shadow:0 1px 2px #000" data-act="rmSample" data-k="' + kind + '" data-i="' + i + '" aria-label="Farbe entfernen">' + (kind === 'hs' ? s.level : '') + '</button>').join('');
    return {
      title: 'Spielfläche scannen', parent: 'world',
      html: '<div class="seg" style="margin-bottom:10px">' + [['land', '👆 Land'], ['water', '👆 Wasser'], ['bland', '🖌️ Land'], ['bwater', '🖌️ Wasser'], ['height', '⛰️ Höhe']].map(([k, l]) => '<button data-act="smode" data-k="' + k + '" class="' + (sc.mode === k ? 'on' : '') + '">' + l + '</button>').join('') + '</div>' +
        '<button class="btn sm' + (sc.allLand ? ' pri' : ' ghost') + '" data-act="sall" style="margin-bottom:10px">' + (sc.allLand ? '✅' : '⬜') + ' Alles Land (kein Wasser)</button>' +
        (sc.ai ? '<div class="card hl" style="margin-bottom:10px;padding:10px 12px"><b>🤖 KI-Erkennung</b><div class="small muted">' + (sc.ai.found.length ? sc.ai.found.slice(0, 8).map(([l, f]) => esc(l.split(/[,;]/)[0]) + ' → ' + KI_NAMES[f.cat] + ' (' + Math.round(f.share * 100) + ' %)').join(' · ') : 'Nichts erkannt.') + '</div><div class="small muted" style="margin-top:4px">Falsche Stellen mit dem 🖌️-Pinsel übermalen.</div><div class="row" style="margin-top:8px;gap:6px"><button class="btn sm" data-act="sauto">✨ Ohne KI erkennen</button></div></div>' : '') +
        (sc.auto ? '<div class="card hl" style="margin-bottom:10px;padding:10px 12px"><b>✨ Automatisch erkannt</b><div class="small muted">Bildmitte (Teppich) = Land, Rest = Wasser. Fehler mit dem 🖌️-Pinsel übermalen. 🤖 KI erkennt zusätzlich Kissen, Tisch, Sofa als Höhen (kostenlos, nur auf dem Handy, einmalig ca. 25 MB).</div><div class="row" style="margin-top:8px;gap:6px"><button class="btn sm" data-act="sauto">🔄 Neu erkennen</button><button class="btn sm pri" data-act="ski">🤖 KI-Erkennung</button>' + (sc.hs.length ? '<button class="btn sm ghost" data-act="snoh">Ohne Höhen</button>' : '') + '</div></div>' : '') +
        '<p class="small" style="margin:0 0 8px;color:#cfd3f5" data-hint></p>' +
        '<div class="scanstage"><canvas></canvas></div>' +
        '<div class="row" style="margin:10px 0"><span class="small muted">Land:</span><div class="row wrap" style="gap:6px">' + (sw(sc.land, 'land') || '<span class="small muted">–</span>') + '</div><span class="small muted" style="margin-left:8px">Wasser:</span><div class="row wrap" style="gap:6px">' + (sw(sc.water, 'water') || '<span class="small muted">–</span>') + '</div></div>' +
        (sc.hs.length || sc.mode === 'height' ? '<div class="row" style="margin:-4px 0 10px"><span class="small muted">Höhen:</span><div class="row wrap" style="gap:6px">' + (sw(sc.hs, 'hs') || '<span class="small muted">–</span>') + '</div></div>' : '') +
        '<div class="card">' +
        '<label class="f"><span>Empfindlichkeit der Farberkennung: <b data-v="threshold">' + sc.threshold + '</b></span><input type="range" min="4" max="90" value="' + sc.threshold + '" data-r="threshold"></label>' +
        '<label class="f"><span>Kleine Flecken entfernen: <b data-v="minSize">' + sc.minSize + '</b> Felder</span><input type="range" min="0" max="60" value="' + sc.minSize + '" data-r="minSize"></label>' +
        '<label class="f"><span>Detailgrad: <b data-v="detail">' + sc.detail + '</b> Felder</span><input type="range" min="50" max="220" step="10" value="' + sc.detail + '" data-r="detail"></label>' +
        '<label class="f"><span>Pinselgröße</span><input type="range" min="0.008" max="0.08" step="0.002" value="' + sc.brush + '" data-r="brush"></label>' +
        '<div class="chips"><button data-act="sshow" data-k="overlay" class="' + (sc.show === 'overlay' ? 'on' : '') + '">Überlagerung</button><button data-act="sshow" data-k="map" class="' + (sc.show === 'map' ? 'on' : '') + '">Nur Karte</button><button data-act="sshow" data-k="photo" class="' + (sc.show === 'photo' ? 'on' : '') + '">Nur Foto</button>' + (sc.strokes.length ? '<button data-act="sundo">↶ Pinsel</button>' : '') + '</div></div>' +
        '<div class="summary center" data-res style="margin-bottom:12px"></div>' +
        '<div class="btnrow"><button class="btn ghost" data-act="snew">Neues Foto</button><button class="btn pri" data-act="sok"' + (ready ? '' : ' disabled') + '>✓ Karte übernehmen</button></div>',
      mount: (el) => mountScanner(el),
      acts: {
        smode: (t) => { sc.mode = t.dataset.k; U.$$('.seg button').forEach((b) => b.classList.toggle('on', b === t)); hint(); },
        sshow: (t) => { sc.show = t.dataset.k; UI.render(true); },
        sundo: () => { sc.strokes.pop(); UI.render(true); },
        rmSample: (t) => {
          const k = t.dataset.k, i = Number(t.dataset.i);
          if (k !== 'hs') { sc[k].splice(i, 1); UI.render(true); return; }
          const cur = sc.hs[i];
          const sh = UI.sheet('<h2>Höhe dieser Farbe</h2><div class="row" style="margin-bottom:12px"><span class="swatch" style="background:rgb(' + cur.rgb.join(',') + ')"></span></div><div class="list">' + G.LEVELS.map((l, j) => '<button class="item" data-act="lv" data-i="' + j + '"><span class="avatar" style="background:rgb(' + l.color.join(',') + ')"></span><div class="mid"><div class="t">Stufe ' + j + ' · ' + esc(l.name) + '</div></div>' + (j === cur.level ? '<b>✓</b>' : '') + '</button>').join('') + '</div><button class="btn danger block" style="margin-top:10px" data-act="del">Farbe entfernen</button>', {
            acts: { lv: (b) => { cur.level = Number(b.dataset.i); cur.auto = false; sh.close(); UI.render(true); }, del: () => { sc.hs.splice(i, 1); sh.close(); UI.render(true); } }
          });
        },
        sauto: () => { if (autoDetect()) { sc.strokes = []; UI.toast('Automatisch neu erkannt'); } else UI.toast('Keine klaren Farbgruppen gefunden – bitte antippen', { bad: true }); UI.render(true); },
        snoh: () => { sc.hs = []; UI.render(true); },
        sall: () => { sc.allLand = !sc.allLand; if (sc.allLand) sc.mode = 'bwater'; UI.toast(sc.allLand ? 'Ganze Fläche ist Land. Wasser bei Bedarf mit 🖌️ Wasser malen.' : 'Wasser wird wieder erkannt'); UI.render(true); },
        ski: async (b) => {
          b.disabled = true;
          try { await runKi(); UI.toast('KI fertig (' + Math.round(sc.ai.ms / 100) / 10 + ' s)'); }
          catch (e) { console.warn(e); UI.toast('KI konnte nicht geladen werden. Internet nötig – die normale Erkennung bleibt aktiv.', { bad: true, ms: 6000 }); }
          UI.render(true);
        },
        snew: () => { resetScan(); UI.render(); },
        sok: () => accept()
      }
    };
  };
  /* ---- Optionale KI-Erkennung: kleines Segmentierungsmodell, läuft nur im Browser des Handys ----
     Wird erst beim Antippen geladen (einmalig ca. 25 MB, danach aus dem Browser-Speicher). Das Foto verlässt das Gerät nicht. */
  const KI_LIB = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1';
  const KI_MODEL = 'Xenova/segformer-b0-finetuned-ade-512-512';
  // Kategorie: 0 Wasser, 1 Land, 2 Hügel, 3 Plateau, 4 Gebirge
  const KI_CLASSES = [[4, ['sofa', 'couch', 'bed', 'armchair', 'ottoman']], [3, ['table', 'box', 'desk', 'bench', 'chest', 'book', 'stool', 'shelf', 'counter']], [2, ['cushion', 'pillow', 'blanket', 'cover', 'towel', 'quilt']], [1, ['rug', 'carpet', 'mat']]];
  const KI_NAMES = ['Wasser', 'Land', 'Hügel', 'Plateau', 'Gebirge'], KI_LEVEL = [0, 0, 3, 4, 6];
  const kiCat = (label) => { const l = String(label || '').toLowerCase(); for (const [c, words] of KI_CLASSES) if (words.some((w) => l.includes(w))) return c; return 0; };
  let kiPipe = null;
  AV.kiSegment = AV.kiSegment || (async (canvas, progress) => {
    if (!kiPipe) {
      const T = await import(KI_LIB);
      T.env.allowLocalModels = false;
      kiPipe = await T.pipeline('image-segmentation', KI_MODEL, { progress_callback: (e) => { if (e && e.status === 'progress' && e.total) progress(Math.round(e.loaded / e.total * 100), e.file); } });
    }
    return kiPipe(canvas);
  });
  async function runKi() {
    const t0 = Date.now();
    UI.toast('KI wird geladen … (beim ersten Mal ca. 25 MB)', { ms: 120000 });
    let last = 0;
    const segs = await AV.kiSegment(sc.img, (pct, file) => { if (Date.now() - last > 400) { last = Date.now(); UI.toast('KI wird geladen: ' + pct + ' %' + (file ? ' (' + String(file).split('/').pop() + ')' : ''), { ms: 120000 }); } });
    const W = sc.iw, H = sc.ih, map = new Uint8Array(W * H), found = new Map();
    const labs = [];
    for (const sg of segs || []) {
      const m = sg.mask, c = kiCat(sg.label); if (!m || labs.length >= 250) continue;
      labs.push({ label: sg.label, cat: c }); const li = labs.length;
      let n = 0;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const mx = Math.min(m.width - 1, Math.floor(x * m.width / W)), my = Math.min(m.height - 1, Math.floor(y * m.height / H));
        if (m.data[(my * m.width + mx) * (m.channels || 1)] > 127) { map[y * W + x] = li; n++; }
      }
      if (n) found.set(sg.label, { cat: c, share: n / (W * H), li });
    }
    const fl = Array.from(found.entries()).sort((a, b) => b[1].share - a[1].share);
    sc.ai = { map, labs, w: W, h: H, found: fl, base: fl.length ? fl[0][1].li : 0, ms: Date.now() - t0 };
    sc.auto = false; sc.land = []; sc.water = []; sc.strokes = []; sc.mode = 'bland';
  }
  function kiGrid(gw, gh) {
    const a = sc.ai, cells = new Uint8Array(gw * gh), hs = new Uint8Array(gw * gh);
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
      const x0 = Math.floor(x * a.w / gw), x1 = Math.max(x0 + 1, Math.floor((x + 1) * a.w / gw)), y0 = Math.floor(y * a.h / gh), y1 = Math.max(y0 + 1, Math.floor((y + 1) * a.h / gh));
      const cnt = [0, 0, 0, 0, 0]; for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) { const li = a.map[yy * a.w + xx]; cnt[!li || (sc.allLand && li === a.base) ? 0 : a.labs[li - 1].cat]++; }
      const landN = cnt[1] + cnt[2] + cnt[3] + cnt[4], tot = landN + cnt[0];
      if (sc.allLand) {
        // Ganze Fläche = Land: die größte erkannte Fläche (z. B. Tisch oder Boden) ist Grund (Stufe 0), andere Dinge werden Höhen
        cells[y * gw + x] = 1; let best = -1;
        for (let c = 2; c <= 4; c++) if (best < 0 || cnt[c] > cnt[best]) best = c;
        hs[y * gw + x] = best > 0 && cnt[best] * 3 >= tot ? KI_LEVEL[best] : 0;
      } else if (landN * 2 >= tot) { cells[y * gw + x] = 1; let best = 1; for (let c = 2; c <= 4; c++) if (cnt[c] > cnt[best]) best = c; hs[y * gw + x] = cnt[best] * 3 >= landN ? KI_LEVEL[best] : 0; }
    }
    if (sc.allLand) return { cells, hs };
    G.cleanup(cells, gw, gh, sc.minSize);
    for (let i = 0; i < hs.length; i++) if (!cells[i]) hs[i] = 0;
    return { cells, hs };
  }

  /* Automatik: Farbgruppen bilden, Wasser/Land und Höhen vorschlagen */
  function autoDetect() {
    sc.land = []; sc.water = []; sc.auto = true; sc.ai = null; sc.mode = 'bland';
    return true;
  }
  function hint() {
    const h = U.$('[data-hint]'); if (!h) return;
    h.textContent = { land: 'Tippe auf den Teppich (Land). Bei gemustertem Teppich mehrere Stellen antippen.', water: 'Tippe auf den Fußboden (Wasser).', bland: 'Mit dem Finger über Stellen malen, die Land sein sollen.', bwater: 'Mit dem Finger über Stellen malen, die Wasser sein sollen.', height: 'Optional: Tippe auf eine Farbe (z. B. braune Decke = Berg) und wähle ihre Höhenstufe.' }[sc.mode];
  }
  function mountScanner(el) {
    hint();
    const stage = U.$('.scanstage', el), cv = U.$('canvas', stage), ctx = cv.getContext('2d');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = stage.clientWidth, maxH = window.innerHeight * 0.55;
    let dw = W, dh = W * sc.ih / sc.iw; if (dh > maxH) { dh = maxH; dw = dh * sc.iw / sc.ih; }
    cv.style.width = dw + 'px'; cv.style.height = dh + 'px'; cv.style.margin = '0 auto'; cv.width = dw * dpr; cv.height = dh * dpr;
    let overlay = null;
    const classify = () => {
      const t0 = performance.now();
      const aspect = sc.iw / sc.ih;
      sc.gw = aspect >= 1 ? sc.detail : Math.max(10, Math.round(sc.detail * aspect));
      sc.gh = aspect >= 1 ? Math.max(10, Math.round(sc.detail / aspect)) : sc.detail;
      if (!sc.land.length && !sc.auto && !sc.ai && !sc.allLand) { sc.cells = null; sc.islands = 0; }
      else {
        const kg = sc.ai ? kiGrid(sc.gw, sc.gh) : null;
        sc.cells = (sc.allLand && !kg) ? ((c) => { G.applyStrokes(c, sc.gw, sc.gh, sc.strokes); return c; })(new Uint8Array(sc.gw * sc.gh).fill(1)) : kg ? ((c) => { G.applyStrokes(c, sc.gw, sc.gh, sc.strokes); return c; })(kg.cells) : sc.auto ? ((c) => { G.applyStrokes(c, sc.gw, sc.gh, sc.strokes); return c; })(G.autoMap(sc.rgba, sc.iw, sc.ih, sc.gw, sc.gh, sc.minSize)) : G.classify(sc.rgba, sc.iw, sc.ih, { landSamples: sc.land.map((s) => s.lab), waterSamples: sc.water.map((s) => s.lab), threshold: sc.threshold, gridW: sc.gw, gridH: sc.gh, minSize: sc.minSize, strokes: sc.strokes });
        sc.islands = G.label(sc.cells, sc.gw, sc.gh).comps.filter((c) => c.size >= G.MIN_ISLAND).length;
        sc.heights = sc.hs.length ? G.heightsFromPhoto(sc.rgba, sc.iw, sc.ih, sc.gw, sc.gh, sc.cells, sc.hs, sc.threshold) : kg ? kg.hs.map((v, i) => (sc.cells[i] ? v : 0)) : null;
      }
      overlay = null;
      const res = U.$('[data-res]');
      if (res) res.innerHTML = sc.cells ? '<b>' + sc.islands + '</b> Insel' + (sc.islands === 1 ? '' : 'n') + ' erkannt · Raster ' + sc.gw + ' × ' + sc.gh + (sc.water.length || sc.auto ? '' : '<br><span class="small muted">Tipp: Wasserfarbe antippen verbessert die Trennung.</span>') : 'Tippe zuerst auf eine Land-Fläche (Teppich).';
      draw();
      return performance.now() - t0;
    };
    const draw = () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, dw, dh);
      if (sc.show !== 'map') ctx.drawImage(sc.view, 0, 0, dw, dh);
      if (sc.cells && sc.show !== 'photo') {
        if (!overlay) {
          overlay = document.createElement('canvas'); overlay.width = sc.gw; overlay.height = sc.gh;
          const o = overlay.getContext('2d'), im = o.createImageData(sc.gw, sc.gh);
          const a = sc.show === 'map' ? 255 : 120;
          for (let i = 0; i < sc.cells.length; i++) { const p = i * 4; if (sc.cells[i]) { const lc = sc.heights ? G.LEVELS[sc.heights[i]].color : [63, 200, 90]; im.data[p] = lc[0]; im.data[p + 1] = lc[1]; im.data[p + 2] = lc[2]; im.data[p + 3] = a; } else { im.data[p] = 40; im.data[p + 1] = 110; im.data[p + 2] = 220; im.data[p + 3] = sc.show === 'map' ? 255 : 90; } }
          o.putImageData(im, 0, 0);
        }
        ctx.imageSmoothingEnabled = false; ctx.drawImage(overlay, 0, 0, dw, dh);
      }
      if (live) { ctx.strokeStyle = live.v ? 'rgba(120,255,140,.9)' : 'rgba(120,180,255,.9)'; ctx.lineWidth = sc.brush * dw * 2; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath(); live.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x * dw, y * dh) : ctx.moveTo(x * dw, y * dh))); ctx.stroke(); }
    };
    const recompute = U.debounce(classify, 90);
    U.$$('[data-r]', el).forEach((r) => r.addEventListener('input', () => {
      const k = r.dataset.r; sc[k] = Number(r.value);
      const v = U.$('[data-v="' + k + '"]', el); if (v) v.textContent = r.value;
      if (k !== 'brush') recompute();
    }));
    let live = null;
    const npos = (e) => { const r = cv.getBoundingClientRect(); return [U.clamp((e.clientX - r.left) / r.width, 0, 1), U.clamp((e.clientY - r.top) / r.height, 0, 1)]; };
    cv.addEventListener('pointerdown', (e) => {
      const [nx, ny] = npos(e);
      if (sc.mode === 'land' || sc.mode === 'water' || sc.mode === 'height') {
        const x0 = Math.round(nx * (sc.iw - 1)), y0 = Math.round(ny * (sc.ih - 1)); let r = 0, g = 0, b = 0, n = 0;
        for (let y = Math.max(0, y0 - 2); y <= Math.min(sc.ih - 1, y0 + 2); y++) for (let x = Math.max(0, x0 - 2); x <= Math.min(sc.iw - 1, x0 + 2); x++) { const p = (y * sc.iw + x) * 4; r += sc.rgba[p]; g += sc.rgba[p + 1]; b += sc.rgba[p + 2]; n++; }
        const rgb = [Math.round(r / n), Math.round(g / n), Math.round(b / n)];
        if (sc.mode === 'height') {
          const sh = UI.sheet('<h2>Welche Höhe hat diese Farbe?</h2><div class="row" style="margin-bottom:12px"><span class="swatch" style="background:rgb(' + rgb.join(',') + ')"></span><span class="small muted">angetippte Farbe</span></div><div class="list">' + G.LEVELS.map((l, i) => '<button class="item" data-act="lv" data-i="' + i + '"><span class="avatar" style="background:rgb(' + l.color.join(',') + ')"></span><div class="mid"><div class="t">Stufe ' + i + ' · ' + esc(l.name) + '</div></div></button>').join('') + '</div>', {
            acts: { lv: (b) => { sh.close(); sc.hs.push({ rgb, lab: G.toLab(rgb[0], rgb[1], rgb[2]), level: Number(b.dataset.i) }); UI.render(true); } }
          });
          return;
        }
        if (sc.auto || sc.ai) { sc.auto = false; sc.ai = null; sc.strokes = []; UI.toast('Manuelle Erkennung: Farben antippen'); }
        sc[sc.mode].push({ rgb, lab: G.toLab(rgb[0], rgb[1], rgb[2]) });
        if (sc.mode === 'land' && sc.land.length === 1 && !sc.water.length) UI.toast('Gut! Jetzt „👆 Wasser“ wählen und den Boden antippen.');
        UI.render(true); return;
      }
      cv.setPointerCapture(e.pointerId);
      live = { v: sc.mode === 'bland' ? 1 : 0, r: sc.brush, pts: [[nx, ny]] }; draw();
    });
    cv.addEventListener('pointermove', (e) => { if (!live) return; live.pts.push(npos(e)); draw(); });
    const up = () => { if (!live) return; sc.strokes.push(live); live = null; classify(); const b = U.$('[data-act=sundo]'); if (!b) UI.render(true); };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', () => { live = null; draw(); });
    classify();
  }
  /* Originalfoto der Karte speichern (für die Ansicht „Originalfoto“), komprimiert */
  async function mapPhoto() {
    try { const c = sc.view || sc.img; if (!c || !c.toBlob) return null; const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.72)); return blob ? await C.savePhoto(blob) : null; } catch (e) { console.warn(e); return null; }
  }
  async function accept() {
    if (!sc.cells) return;
    const cells = sc.cells.slice(), w = sc.gw, h = sc.gh, heights = sc.heights ? sc.heights.slice() : null;
    if (!C.state.map.w) {
      const ph = await mapPhoto();
      if (UI.run(() => C.replaceMap(w, h, cells, heights))) { if (ph) C.mutate((st) => { st.map.photoId = ph; st.map.photoWH = w + 'x' + h; }); resetScan(); UI.go('world'); UI.toast('Weltkarte erstellt'); }
      return;
    }
    const s = UI.sheet('<h2>Karte übernehmen</h2><p class="muted small">Es gibt bereits eine Weltkarte.</p><div class="stack"><button class="btn pri block" data-act="add">➕ Als neues Gebiet hinzufügen</button><p class="small muted" style="margin:4px 2px 10px">Du verschiebst und skalierst das neue Gebiet danach auf der Karte. Vorhandenes Land bleibt erhalten.</p><button class="btn danger block" data-act="rep">Bestehende Karte ersetzen</button></div>', {
      acts: {
        add: () => { s.close(); UI.pendingPlacement = { cells, heights, w, h, scale: 1, x: null, y: null }; resetScan(); UI.go('world'); },
        rep: async () => {
          s.close();
          if (!(await UI.confirm({ title: 'Karte ersetzen?', text: 'Inseln, Grundstücke, Straßen und Markierungen der alten Karte werden entfernt. Vorher wird ein Sicherungspunkt erstellt.', ok: 'Ersetzen', danger: true, requireText: 'ERSETZEN' }))) return;
          await C.flush(); await C.snapshot('Vor Ersetzen der Weltkarte');
          const ph = await mapPhoto();
          if (UI.run(() => C.replaceMap(w, h, cells, heights))) { if (ph) C.mutate((st) => { st.map.photoId = ph; st.map.photoWH = w + 'x' + h; }); undoStack.length = 0; resetScan(); UI.go('world'); UI.toast('Weltkarte ersetzt'); }
        }
      }
    });
  }
})(window.AV);
