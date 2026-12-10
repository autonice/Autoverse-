/* AutoVerse – drehbare 3D-Ansicht der Weltkarte (WebGL, ohne Bibliotheken).
   V3 Phase 3: Jahreszeiten, Schnee, animiertes Wasser, Wetter (Regen/Schnee/Wolken), Tag & Nacht,
   Grundstücksgrenzen, Namen, Grafikstufen mit automatischer Reduzierung. */
(function (AV) {
  'use strict';
  const U = AV.U, C = AV.C, G = AV.Grid, P = AV.Geo, UI = AV.UI;
  const V = UI.views;
  let view = null;
  const cam = { yaw: 0.6, pitch: 0.75, dist: 0, ex: 1.5, tod: 13, cycle: false };

  /* ---------- Grafikstufen (pro Gerät) ---------- */
  const GFX = { low: { cap: 90, dpr: 1, anim: false, fx: false, fps: 0, name: 'Niedrig' }, med: { cap: 150, dpr: 1.5, anim: true, fx: true, fps: 20, name: 'Mittel' }, high: { cap: 200, dpr: 2, anim: true, fx: true, fps: 40, name: 'Hoch' } };
  const ls = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* privat */ } };
  let autoDrop = null; // automatisch reduzierte Stufe (nur diese Sitzung)
  AV.gfx = () => {
    const pref = ls('av-gfx', 'auto'), eco = ls('av-eco', '0') === '1';
    let lv = pref === 'auto' ? ((navigator.hardwareConcurrency || 4) >= 6 ? 'high' : 'med') : pref;
    if (!GFX[lv]) lv = 'med';
    if (autoDrop && ['high', 'med', 'low'].indexOf(autoDrop) > ['high', 'med', 'low'].indexOf(lv)) lv = autoDrop;
    if (eco) lv = 'low';
    return Object.assign({ level: lv, pref, eco, labels: ls('av-3dlabels', '1') === '1', wfx: ls('av-3dwfx', '1') === '1' }, GFX[lv]);
  };

  V.world3d = () => {
    const m = C.state.map;
    if (!m.w) return { title: '3D-Ansicht', parent: 'world', html: UI.empty('🗺️', 'Noch keine Weltkarte.', '<button class="btn pri" data-go="world">Zur Weltkarte</button>') };
    const wo = C.world ? C.world() : null;
    return {
      title: '3D-Ansicht', parent: 'world', full: true,
      html: '<div class="mapwrap"><canvas data-3d></canvas><canvas data-fx class="fx3d"></canvas><div class="lbl3d" data-lbl></div>' +
        '<div class="maptop"><button class="btn sm" data-go="world">🗺️ Karte</button>' + (wo ? '<button class="btn sm" data-go="weather" data-wx3d>' + C.season().icon + ' ' + C.weatherOf().icon + '</button>' : '') + '<span class="grow"></span><button class="btn sm" data-act="rot" data-d="-1" aria-label="Links drehen">⟲</button><button class="btn sm" data-act="rot" data-d="1" aria-label="Rechts drehen">⟳</button><button class="btn sm" data-act="top" aria-label="Von oben">⬇️</button><button class="btn sm" data-act="reset" aria-label="Zurücksetzen">⤢</button><button class="btn sm" data-act="gfx" aria-label="Grafik">⚙️</button></div>' +
        '<div class="mapopt" style="bottom:52px"><span>🕑</span><input type="range" min="0" max="24" step="0.25" value="' + cam.tod + '" data-tod class="grow"><b data-todv style="min-width:44px">' + todTxt(cam.tod) + '</b><button class="btn sm' + (cam.cycle ? ' pri' : '') + '" data-act="cycle" aria-label="Tag-Nacht-Ablauf">▶</button></div>' +
        '<div class="mapopt" style="bottom:8px"><span>Höhe</span><input type="range" min="0.5" max="4" step="0.25" value="' + cam.ex + '" data-ex class="grow"><span class="small muted">Ziehen = drehen · 2 Finger = zoomen</span></div>' +
        '<div class="empty" data-no3d hidden style="position:absolute;left:16px;right:16px;top:40%">Dieses Gerät unterstützt keine 3D-Grafik (WebGL).</div></div>',
      mount: (el) => mount(el),
      unmount: () => { if (view) { view.dead = true; if (view.ro) view.ro.disconnect(); if (view.stop) view.stop(); view = null; } },
      onChange: () => { if (view) { view.build(); view.draw(); } },
      acts: {
        rot: (t) => { cam.yaw += Number(t.dataset.d) * Math.PI / 4; view && view.draw(); },
        top: () => { cam.pitch = 1.45; view && view.draw(); },
        reset: () => { cam.yaw = 0.6; cam.pitch = 0.75; cam.dist = 0; view && view.draw(); },
        cycle: (t) => { cam.cycle = !cam.cycle; t.classList.toggle('pri', cam.cycle); if (cam.cycle && !AV.gfx().anim) UI.toast('Tag-Nacht-Ablauf braucht Grafik „Mittel“ oder „Hoch“ (ohne Energiesparmodus).'); view && view.loop(); },
        gfx: () => UI.gfxSheet()
      }
    };
  };
  const todTxt = (t) => String(Math.floor(t)).padStart(2, '0') + ':' + String(Math.round((t % 1) * 60)).padStart(2, '0');
  UI.gfxSheet = () => {
    const g = AV.gfx();
    const s = UI.sheet('<h2>⚙️ Grafik</h2><p class="small muted">Gilt nur für dieses Gerät.</p><div class="chips" data-pick="lv">' + [['auto', 'Automatisch'], ['low', 'Niedrig'], ['med', 'Mittel'], ['high', 'Hoch']].map(([k, l]) => '<button type="button" data-val="' + k + '" class="' + (g.pref === k ? 'on' : '') + '">' + l + '</button>').join('') + '</div>' +
      '<p class="small muted">Niedrig: keine Animationen, gröberes Gelände – am flüssigsten. Mittel: animiertes Wasser und Wetter. Hoch: feinstes Gelände, alle Effekte. Wird es ruckelig, schaltet AutoVerse automatisch eine Stufe herunter.</p>' +
      '<label class="switch"><span>🔋 Energiesparmodus</span><input type="checkbox" name="eco"' + (g.eco ? ' checked' : '') + '></label>' +
      '<label class="switch"><span>🏷️ Namen in der 3D-Karte</span><input type="checkbox" name="lbl"' + (g.labels ? ' checked' : '') + '></label>' +
      '<label class="switch"><span>🌧️ Wetter-Effekte (Regen, Schnee, Wolken)</span><input type="checkbox" name="wfx"' + (g.wfx ? ' checked' : '') + '></label>' +
      '<p class="small muted" data-cur>Aktiv: ' + esc(g.name) + (autoDrop ? ' (automatisch reduziert)' : '') + '</p><button class="btn pri block" data-act="ok">Übernehmen</button>', {
      acts: { ok: () => { lsSet('av-gfx', UI.pickVal(s.el, 'lv') || 'auto'); lsSet('av-eco', U.$('[name=eco]', s.el).checked ? '1' : '0'); lsSet('av-3dlabels', U.$('[name=lbl]', s.el).checked ? '1' : '0'); lsSet('av-3dwfx', U.$('[name=wfx]', s.el).checked ? '1' : '0'); autoDrop = null; s.close(); UI.toast('Grafik: ' + AV.gfx().name); if (view) { view.build(); view.resize(); view.loop(); } } }
    });
  };
  const esc = U.esc;

  /* ---- kleine Matrix-Helfer (Spalten-Hauptordnung wie WebGL) ---- */
  const persp = (fov, asp, n, f) => { const t = 1 / Math.tan(fov / 2), nf = 1 / (n - f); return [t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) * nf, -1, 0, 0, 2 * f * n * nf, 0]; };
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const lookAt = (e, c, up) => { const z = norm(sub(e, c)), x = norm(cross(up, z)), y = cross(z, x); return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e), -dot(y, e), -dot(z, e), 1]; };
  const mul = (a, b) => { const o = new Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k]; o[i * 4 + j] = s; } return o; };

  const VS = 'attribute vec3 p;attribute vec3 c;attribute vec3 n;uniform mat4 m;varying vec3 vp;varying vec3 vc;varying vec3 vn;void main(){vp=p;vc=c;vn=n;gl_Position=m*vec4(p,1.0);}';
  /* W: 0 Gelände, 1 Wasser, 2 Linien. LC Lichtfarbe, AM Umgebungslicht, T Zeit, IC Eis */
  const FS = 'precision mediump float;varying vec3 vp;varying vec3 vc;varying vec3 vn;uniform vec3 L;uniform vec3 E;uniform float W;uniform vec3 F;uniform vec2 FD;uniform vec3 LC;uniform float AM;uniform float T;uniform float IC;' +
    'void main(){vec3 V=normalize(E-vp);float d=length(E-vp);float f=clamp((d-FD.x)/FD.y,0.0,0.7);' +
    'if(W>1.5){gl_FragColor=vec4(mix(vc*(0.35+0.65*AM+0.3),F,f*0.6),1.0);return;}' +
    'if(W>0.5){float a1=vp.x*0.31+vp.z*0.17+T*0.9,a2=vp.x*0.11-vp.z*0.43-T*0.7;vec3 n=normalize(vec3((sin(a1)*0.025+sin(a2)*0.02)*(1.0-IC),1.0,(cos(vp.z*0.37-vp.x*0.23+T*0.6)*0.025+cos(vp.z*0.13+vp.x*0.41-T*0.8)*0.02)*(1.0-IC)));float fr=pow(1.0-max(dot(V,n),0.0),3.0);' +
    'vec3 deep=mix(vec3(0.09,0.40,0.66),vec3(0.80,0.88,0.94),IC);vec3 col=mix(deep,mix(vec3(0.5,0.72,0.95),F+0.25,0.3),fr*0.7);float sp=pow(max(dot(reflect(-L,n),V),0.0),70.0);col=col*(0.45+0.55*AM)+LC*sp*0.7;' +
    'gl_FragColor=vec4(mix(col,F,f),mix(0.42+fr*0.4,0.9,IC));return;}' +
    'vec3 n=normalize(vn);float df=max(dot(n,L),0.0);vec3 hemi=mix(vec3(0.16,0.14,0.20),vec3(0.50,0.58,0.80),n.y*0.5+0.5);' +
    'vec3 col=vc*(hemi*(0.25+0.45*AM)+LC*df*0.95);float rim=pow(1.0-max(dot(n,V),0.0),4.0)*0.12*AM;col+=rim;gl_FragColor=vec4(mix(col,F,f),1.0);}';

  /* Gitter aus der Karte bauen (für Tests ohne WebGL nutzbar).
     Höhen werden weichgezeichnet: aus Stufen werden Hänge, aus Pixel-Küsten weiche Strände. Wasser ist eine eigene Fläche. */
  const SEA = -0.7, BASE = -1.8;
  const blur = (A, gw, gh, passes) => {
    let a = A, t = new Float32Array(A.length);
    for (let p = 0; p < passes; p++) {
      for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) { let s = 0, n = 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const x = i + di, y = j + dj; if (x < 0 || y < 0 || x >= gw || y >= gh) continue; const w = di && dj ? 1 : di || dj ? 2 : 4; s += a[y * gw + x] * w; n += w; } t[j * gw + i] = s / n; }
      const sw = a; a = t; t = sw === A ? new Float32Array(A.length) : sw;
    }
    return a;
  };
  const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const SNOW = [0.93, 0.95, 1.0];
  /* Jahreszeit und Wetter färben das Gelände (Schnee, Herbstlaub, Frühlingsgrün) */
  const seasonTint = (c, l, season, weather) => {
    let snowLine = season === 'summer' ? 6.5 : season === 'winter' ? 4 : 5.5;
    if (weather === 'snow') snowLine = Math.min(snowLine, 2.5);
    if (season === 'spring') c = lerp3(c, [0.50, 0.82, 0.42], l < 3 ? 0.18 : 0.06);
    if (season === 'summer') c = lerp3(c, [0.48, 0.62, 0.28], l < 3 ? 0.12 : 0.05);
    if (season === 'autumn' && l < 4.5) c = lerp3(c, [0.80, 0.50, 0.20], 0.42 * (1 - l / 5));
    if (season === 'winter') c = lerp3(c, SNOW, weather === 'snow' ? 0.82 : 0.5);
    else if (weather === 'snow') c = lerp3(c, SNOW, 0.55);
    if (weather === 'frost') c = lerp3(c, [0.85, 0.9, 0.97], 0.28);
    if (l > snowLine) c = lerp3(c, SNOW, U.clamp((l - snowLine) / 1.2, 0, 1));
    return c;
  };
  AV.buildMesh = (ex, opts) => {
    opts = opts || {};
    const m = C.state.map, cells = C.mapCells(), hs = C.mapHeights();
    const wo = C.world ? C.world() : { season: 'summer', weather: 'sun' };
    const season = opts.season || wo.season, weather = opts.weather || wo.weather;
    const step = Math.max(1, Math.ceil(Math.max(m.w, m.h) / (opts.cap || 150)));
    const gw = Math.ceil(m.w / step), gh = Math.ceil(m.h / step);
    const raw = new Float32Array(gw * gh), lvl = new Float32Array(gw * gh), tint = new Array(gw * gh);
    const { labels } = C.mapLabels();
    const islandCol = new Map();
    m.islands.forEach((i) => { if (i.lost || !i.ownerId) return; const p = C.player(i.ownerId); if (!p) return; const lab = labels[i.ay * m.w + i.ax]; if (lab >= 0) islandCol.set(lab, hex(p.color)); });
    const plots = m.plots.map((p) => ({ p, o: p.ownerId && C.player(p.ownerId) ? hex(C.player(p.ownerId).color) : [1, 1, 1] }));
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
      const x = Math.min(m.w - 1, i * step), y = Math.min(m.h - 1, j * step), ci = y * m.w + x, k = j * gw + i;
      if (cells[ci]) {
        const lv = hs[ci]; raw[k] = 0.55 + lv * 0.6 * ex; lvl[k] = lv;
        let t = islandCol.get(labels[ci]) || null;
        for (const q of plots) if (x + 0.5 >= q.p.x && x + 0.5 <= q.p.x + q.p.w && y + 0.5 >= q.p.y && y + 0.5 <= q.p.y + q.p.h && P.contains(q.p.pts, x + 0.5, y + 0.5)) { t = t ? mixc(t, q.o, 0.6) : q.o; break; }
        tint[k] = t;
      } else { raw[k] = SEA; lvl[k] = 0; }
    }
    // Meeresboden fällt von der Küste langsam ab -> heller Flachwasser-Saum, tiefes Wasser weiter draußen
    const dist = new Int16Array(gw * gh).fill(-1), q = [];
    for (let k = 0; k < gw * gh; k++) if (raw[k] > 0) { dist[k] = 0; q.push(k); }
    const maxD = Math.max(2, Math.round(7 / step));
    for (let qi = 0; qi < q.length; qi++) { const k = q[qi], d = dist[k]; if (d >= maxD) continue; const i = k % gw, j = (k / gw) | 0; for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = i + di, y = j + dj; if (x < 0 || y < 0 || x >= gw || y >= gh) continue; const n = y * gw + x; if (dist[n] < 0) { dist[n] = d + 1; q.push(n); } } }
    for (let k = 0; k < gw * gh; k++) if (raw[k] <= 0 && dist[k] > 0) raw[k] = Math.max(SEA, -0.1 + (SEA + 0.1) * Math.pow(dist[k] / maxD, 1.3));
    const passes = Math.max(1, Math.round(2 / Math.sqrt(step)));
    const H = blur(raw, gw, gh, passes), Lb = blur(lvl, gw, gh, passes);
    const LV = G.LEVELS.map((l) => l.color.map((v) => v / 255));
    const sand = season === 'winter' ? [0.86, 0.86, 0.84] : [0.86, 0.79, 0.56], bed = [0.10, 0.27, 0.33];
    const at = (i, j) => H[U.clamp(j, 0, gh - 1) * gw + U.clamp(i, 0, gw - 1)];
    // Ränder: eine „Tischplatte“ rundherum (Seitenwände) – sieht aus wie ein Diorama
    const edge = [];
    for (let i = 0; i < gw; i++) edge.push([i, 0, [0, 0, -1]]);
    for (let j = 0; j < gh; j++) edge.push([gw - 1, j, [1, 0, 0]]);
    for (let i = gw - 1; i >= 0; i--) edge.push([i, gh - 1, [0, 0, 1]]);
    for (let j = gh - 1; j >= 0; j--) edge.push([0, j, [-1, 0, 0]]);
    const nv = gw * gh + edge.length * 2;
    const pos = new Float32Array(nv * 3), col = new Float32Array(nv * 3), nor = new Float32Array(nv * 3);
    let maxH = 0;
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
      const k = j * gw + i, h = H[k];
      if (h > maxH) maxH = h;
      pos[k * 3] = i * step; pos[k * 3 + 1] = h; pos[k * 3 + 2] = j * step;
      const nn = norm([-(at(i + 1, j) - at(i - 1, j)) / (2 * step), 1, -(at(i, j + 1) - at(i, j - 1)) / (2 * step)]);
      nor[k * 3] = nn[0]; nor[k * 3 + 1] = nn[1]; nor[k * 3 + 2] = nn[2];
      let c;
      if (h < 0.05) c = lerp3(bed, sand, U.clamp((h - SEA) / (0.05 - SEA), 0, 1) ** 2);
      else {
        const l = U.clamp(Lb[k], 0, 7), a = Math.floor(l), b = Math.min(7, a + 1);
        c = lerp3(LV[a], LV[b], l - a);
        if (h < 0.4) c = lerp3(sand, c, U.clamp((h - 0.05) / 0.35, 0, 1));
        const slope = 1 - nn[1]; if (slope > 0.25 && l < 6) c = lerp3(c, [0.45, 0.40, 0.36], U.clamp((slope - 0.25) * 1.6, 0, 0.6)); // steile Hänge = Fels
        c = seasonTint(c, l, season, weather);
        if (tint[k]) c = mixc(c, tint[k], 0.3);
        const nz = 0.93 + 0.14 * noise(i * step, j * step); c = [c[0] * nz, c[1] * nz, c[2] * nz]; // leichte Gras-/Erd-Struktur
      }
      col[k * 3] = c[0]; col[k * 3 + 1] = c[1]; col[k * 3 + 2] = c[2];
    }
    const eStart = gw * gh;
    edge.forEach(([i, j, n], e) => {
      const k = j * gw + i, top = eStart + e * 2, bot = top + 1, h = Math.max(H[k], SEA);
      pos.set([i * step, h, j * step], top * 3); pos.set([i * step, BASE, j * step], bot * 3);
      nor.set(n, top * 3); nor.set(n, bot * 3);
      col.set(h < 0 ? [0.20, 0.30, 0.38] : [0.42, 0.30, 0.20], top * 3); col.set([0.16, 0.11, 0.09], bot * 3);
    });
    const tri = (gw - 1) * (gh - 1) * 6, idx = new Uint16Array(tri + (edge.length - 1) * 6); let t = 0;
    for (let j = 0; j < gh - 1; j++) for (let i = 0; i < gw - 1; i++) { const a = j * gw + i, b = a + 1, c2 = a + gw, d = c2 + 1; idx[t++] = a; idx[t++] = c2; idx[t++] = b; idx[t++] = b; idx[t++] = c2; idx[t++] = d; }
    for (let e = 0; e < edge.length - 1; e++) { if (edge[e][2] !== edge[e + 1][2]) continue; const a = eStart + e * 2, b = a + 2; idx[t++] = a; idx[t++] = a + 1; idx[t++] = b; idx[t++] = b; idx[t++] = a + 1; idx[t++] = b + 1; }
    const W = (gw - 1) * step, Hh = (gh - 1) * step;
    const water = { pos: new Float32Array([0, 0, 0, W, 0, 0, 0, 0, Hh, W, 0, Hh]), col: new Float32Array(12), nor: new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), idx: new Uint16Array([0, 2, 1, 1, 2, 3]) };
    // Grundstücksgrenzen als Linien knapp über dem Gelände, in Besitzerfarbe
    const hAt = (x, y) => { const i = U.clamp(Math.round(x / step), 0, gw - 1), j = U.clamp(Math.round(y / step), 0, gh - 1); return Math.max(0, H[j * gw + i]); };
    const lp = [], lc = [];
    plots.forEach(({ p, o }) => {
      const pts = p.pts; if (!pts || pts.length < 2) return;
      for (let i = 0; i < pts.length; i++) {
        const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % pts.length], n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / Math.max(0.75, step)));
        for (let s = 0; s < n; s++) {
          const a = s / n, b = (s + 1) / n, xa = x0 + (x1 - x0) * a, ya = y0 + (y1 - y0) * a, xb = x0 + (x1 - x0) * b, yb = y0 + (y1 - y0) * b;
          lp.push(xa, hAt(xa, ya) + 0.12, ya, xb, hAt(xb, yb) + 0.12, yb); lc.push(o[0], o[1], o[2], o[0], o[1], o[2]);
        }
      }
    });
    const nl = lp.length / 3, lines = { pos: new Float32Array(lp), col: new Float32Array(lc), nor: new Float32Array(nl * 3), idx: new Uint16Array(Array.from({ length: Math.min(nl, 65535) }, (_, i) => i)) };
    return { pos, col, nor, idx: idx.subarray(0, t), w: W, h: Hh, maxH, gw, gh, step, water, lines, hAt, season, weather };
  };
  function noise(x, y) { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); }
  function hex(h) { const n = parseInt(String(h).slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; }
  function mixc(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }

  /* Licht und Himmel aus Tageszeit und Wetter */
  AV.sky = (tod, weather) => {
    const isDay = tod >= 6 && tod <= 20, az = U.clamp((tod - 6) / 14, 0, 1) * Math.PI; // Tag 6–20 Uhr
    const el = isDay ? Math.sin((tod - 6) / 14 * Math.PI) : -Math.sin(((tod - 20 + 24) % 24) / 10 * Math.PI); // Sonnenhöhe -1..1
    const day = U.clamp(el * 1.6 + 0.4, 0, 1), dusk = U.clamp(1 - Math.abs(el) * 3.5, 0, 1) * (el > -0.3 ? 1 : 0);
    const over = { rain: 0.5, storm: 0.7, snow: 0.45, fog: 0.6, gale: 0.35, hail: 0.5 }[weather] || 0;
    const sunDir = norm([-Math.cos(az) * 0.8, Math.max(0.12, el), 0.45]);
    const moonDir = norm([0.4, 0.7, -0.3]);
    let skyC = lerp3([0.03, 0.04, 0.10], [0.36, 0.50, 0.70], day); skyC = lerp3(skyC, [0.62, 0.36, 0.38], dusk * 0.55); skyC = lerp3(skyC, [0.42 * day + 0.05, 0.45 * day + 0.05, 0.5 * day + 0.07], over);
    let lc = lerp3([0.35, 0.42, 0.65], [1.0, 0.95, 0.85], day); lc = lerp3(lc, [1.0, 0.62, 0.42], dusk * 0.6); lc = lc.map((v) => v * (1 - over * 0.45));
    const am = U.clamp(0.25 + day * 0.75, 0.2, 1) * (1 - over * 0.25);
    const fogNear = weather === 'fog' ? 0.25 : 0.9, fogFar = weather === 'fog' ? 0.8 : 2.2;
    return { L: day > 0.05 ? sunDir : moonDir, LC: lc, AM: am, F: skyC, fogNear, fogFar, night: day < 0.15 };
  };

  function mount(el) {
    const wrap = U.$('.mapwrap', el), cv = U.$('canvas[data-3d]', wrap), fxc = U.$('canvas[data-fx]', wrap), lblBox = U.$('[data-lbl]', wrap);
    const gl = cv.getContext('webgl', { antialias: true }) || cv.getContext('experimental-webgl');
    if (!gl) { U.$('[data-no3d]', el).hidden = false; return; }
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s)); return s; };
    const prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog); gl.useProgram(prog);
    const loc = { p: gl.getAttribLocation(prog, 'p'), c: gl.getAttribLocation(prog, 'c'), n: gl.getAttribLocation(prog, 'n') };
    ['m', 'L', 'E', 'W', 'F', 'FD', 'LC', 'AM', 'T', 'IC'].forEach((k) => { loc[k] = gl.getUniformLocation(prog, k); });
    const mk = () => ({ p: gl.createBuffer(), c: gl.createBuffer(), n: gl.createBuffer(), i: gl.createBuffer(), count: 0 });
    const buf = mk(), wbuf = mk(), lbuf = mk();
    view = { dead: false, mesh: null };
    let g = AV.gfx(), dpr = Math.min(g.dpr, window.devicePixelRatio || 1);
    let cw = 1, ch = 1;
    const resize = view.resize = () => { g = AV.gfx(); dpr = Math.min(g.dpr, window.devicePixelRatio || 1); const r = wrap.getBoundingClientRect(); cw = Math.max(1, r.width); ch = Math.max(1, r.height); cv.width = cw * dpr; cv.height = ch * dpr; fxc.width = Math.round(cw * Math.min(1.5, dpr)); fxc.height = Math.round(ch * Math.min(1.5, dpr)); view.draw(); };
    view.build = () => {
      g = AV.gfx();
      const me = AV.buildMesh(cam.ex, { cap: g.cap }); view.mesh = me;
      const up = (b, gg) => { [['p', gg.pos], ['c', gg.col], ['n', gg.nor]].forEach(([k, d]) => { gl.bindBuffer(gl.ARRAY_BUFFER, b[k]); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); }); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b.i); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, gg.idx, gl.STATIC_DRAW); b.count = gg.idx.length; };
      up(buf, me); up(wbuf, me.water); up(lbuf, me.lines);
      const st = C.state.map;
      view.labels = g.labels ? st.plots.map((p) => { const c = C.landCenter(p); const o = p.ownerId ? C.player(p.ownerId) : null; const r = C.rentOf ? C.rentOf(p.id) : null; return { x: c[0], y: c[1], t: p.name + (o ? ' · ' + o.name : ''), sub: r ? '🔑 ' + C.playerName(r.tenantId) : '', col: o ? o.color : '#ffffff' }; })
        .concat(st.markers.slice(0, 40).map((k) => ({ x: k.x, y: k.y, t: (k.icon || '📍') + (k.label ? ' ' + k.label : ''), col: null, mk: true }))) : [];
      lblBox.innerHTML = view.labels.map((l, i) => '<span data-i="' + i + '" class="' + (l.mk ? 'mk' : '') + '"' + (l.col ? ' style="--lc:' + esc(l.col) + '"' : '') + '>' + esc(l.t) + (l.sub ? '<small>' + esc(l.sub) + '</small>' : '') + '</span>').join('');
      view.lblEls = U.$$('span', lblBox);
    };
    const bind = (b) => { [['p', loc.p], ['c', loc.c], ['n', loc.n]].forEach(([k, l]) => { gl.bindBuffer(gl.ARRAY_BUFFER, b[k]); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 3, gl.FLOAT, false, 0, 0); }); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b.i); };
    let raf = 0;
    view.draw = () => { if (raf || view.dead) return; raf = requestAnimationFrame(() => { raf = 0; paint(performance.now()); }); };
    const t0 = performance.now();
    const times = [];
    function paint(now) {
      if (!view || view.dead || !view.mesh) return;
      const t1 = performance.now();
      const me = view.mesh, span = Math.max(me.w, me.h, 10);
      if (!cam.dist) cam.dist = span * 1.7;
      cam.pitch = U.clamp(cam.pitch, 0.15, 1.5); cam.dist = U.clamp(cam.dist, span * 0.2, span * 4);
      const c = [me.w / 2, 0, me.h / 2];
      const eye = [c[0] + cam.dist * Math.cos(cam.pitch) * Math.sin(cam.yaw), c[1] + cam.dist * Math.sin(cam.pitch), c[2] + cam.dist * Math.cos(cam.pitch) * Math.cos(cam.yaw)];
      const mvp = mul(persp(0.8, cw / ch, span * 0.02, span * 10), lookAt(eye, c, [0, 1, 0]));
      const sky = AV.sky(cam.tod, me.weather);
      const ice = me.weather === 'frost' || (me.season === 'winter' && me.weather === 'snow') ? 1 : 0;
      gl.viewport(0, 0, cv.width, cv.height);
      gl.clearColor(sky.F[0], sky.F[1], sky.F[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST);
      gl.uniformMatrix4fv(loc.m, false, new Float32Array(mvp)); gl.uniform3fv(loc.L, new Float32Array(sky.L)); gl.uniform3fv(loc.LC, new Float32Array(sky.LC)); gl.uniform1f(loc.AM, sky.AM);
      gl.uniform1f(loc.T, g.anim ? (now - t0) / 1000 : 0); gl.uniform1f(loc.IC, ice);
      gl.uniform3fv(loc.E, new Float32Array(eye)); gl.uniform3fv(loc.F, new Float32Array(sky.F)); gl.uniform2fv(loc.FD, new Float32Array([cam.dist * sky.fogNear, span * sky.fogFar]));
      gl.disable(gl.BLEND); gl.depthMask(true); gl.uniform1f(loc.W, 0); bind(buf); gl.drawElements(gl.TRIANGLES, buf.count, gl.UNSIGNED_SHORT, 0);
      if (lbuf.count) { gl.uniform1f(loc.W, 2); bind(lbuf); gl.drawElements(gl.LINES, lbuf.count, gl.UNSIGNED_SHORT, 0); }
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.uniform1f(loc.W, 1); bind(wbuf); gl.drawElements(gl.TRIANGLES, wbuf.count, gl.UNSIGNED_SHORT, 0); gl.depthMask(true);
      // Namen über den Grundstücken (HTML, damit Text scharf bleibt)
      if (view.lblEls && view.lblEls.length) view.labels.forEach((l, i) => {
        const e = view.lblEls[i]; if (!e) return;
        const y = me.hAt(l.x, l.y) + 0.6, v = [l.x, y, l.y, 1];
        const cx = mvp[0] * v[0] + mvp[4] * v[1] + mvp[8] * v[2] + mvp[12], cy = mvp[1] * v[0] + mvp[5] * v[1] + mvp[9] * v[2] + mvp[13], cww = mvp[3] * v[0] + mvp[7] * v[1] + mvp[11] * v[2] + mvp[15];
        if (cww <= 0) { e.style.display = 'none'; return; }
        const sx = (cx / cww * 0.5 + 0.5) * cw, sy = (1 - (cy / cww * 0.5 + 0.5)) * ch;
        if (sx < -50 || sy < -20 || sx > cw + 50 || sy > ch + 20) { e.style.display = 'none'; return; }
        e.style.display = ''; e.style.transform = 'translate(' + Math.round(sx) + 'px,' + Math.round(sy) + 'px) translate(-50%,-100%)';
      });
      drawFx(now, sky);
      // Automatische Reduzierung, wenn es ruckelt (nur bei laufender Animation messbar)
      if (view.animating) { times.push(performance.now() - t1); if (times.length > 40) times.shift(); if (times.length === 40 && times.reduce((a, b) => a + b, 0) / 40 > 34 && g.level !== 'low') { autoDrop = g.level === 'high' ? 'med' : 'low'; times.length = 0; UI.toast('3D ruckelt – Grafik automatisch auf „' + GFX[autoDrop].name + '“ reduziert.'); view.build(); resize(); } }
    }
    /* ---------- Wetter-Effekte (2D-Ebene über der 3D-Karte) ---------- */
    const parts = [];
    let clouds = [], fxWH = '';
    function drawFx(now, sky) {
      const x = fxc.getContext('2d'), W = fxc.width, H = fxc.height, me = view.mesh;
      if (fxWH !== W + 'x' + H) { fxWH = W + 'x' + H; parts.length = 0; clouds = []; }
      x.clearRect(0, 0, W, H);
      if (!g.fx || !g.wfx || !g.anim) return;
      const wx = me.weather, k = W / Math.max(1, cw);
      const nCloud = { sun: 2, heat: 0, rain: 6, storm: 8, snow: 6, fog: 4, gale: 6, frost: 2, hail: 6 }[wx] || 2;
      if (clouds.length !== nCloud) clouds = Array.from({ length: nCloud }, (_, i) => ({ x: Math.random() * W, y: H * (0.04 + Math.random() * 0.22), r: (60 + Math.random() * 90) * k, s: (4 + Math.random() * 8) * (wx === 'gale' ? 4 : 1) * k }));
      const dark = wx === 'storm' || wx === 'rain' || wx === 'hail' ? 0.55 : 1;
      clouds.forEach((c) => {
        c.x += c.s / 60; if (c.x - c.r * 2 > W) c.x = -c.r * 2;
        const gr = x.createRadialGradient(c.x, c.y, 0, c.x, c.y, c.r * 1.6);
        const a = sky.night ? 0.12 : 0.22;
        gr.addColorStop(0, 'rgba(' + Math.round(235 * dark) + ',' + Math.round(240 * dark) + ',' + Math.round(250 * dark) + ',' + a + ')'); gr.addColorStop(1, 'rgba(255,255,255,0)');
        x.fillStyle = gr; x.beginPath(); x.ellipse(c.x, c.y, c.r * 1.8, c.r * 0.7, 0, 0, Math.PI * 2); x.fill();
      });
      const n = ({ rain: 160, storm: 220, snow: 140, hail: 90, gale: 0 }[wx] || 0) * (g.level === 'high' ? 1 : 0.5);
      while (parts.length < n) parts.push({ x: Math.random() * W, y: Math.random() * H, v: 0.6 + Math.random() * 0.8 });
      parts.length = Math.min(parts.length, n);
      if (wx === 'snow') { x.fillStyle = 'rgba(255,255,255,.85)'; parts.forEach((p) => { p.y += 1.2 * p.v * k; p.x += Math.sin((now / 900) + p.v * 9) * 0.5 * k; if (p.y > H) { p.y = -4; p.x = Math.random() * W; } x.beginPath(); x.arc(p.x, p.y, 1.6 * p.v * k, 0, 7); x.fill(); }); }
      else if (wx === 'hail') { x.fillStyle = 'rgba(240,248,255,.9)'; parts.forEach((p) => { p.y += 9 * p.v * k; if (p.y > H) { p.y = -4; p.x = Math.random() * W; } x.fillRect(p.x, p.y, 2.4 * k, 2.4 * k); }); }
      else if (n) { x.strokeStyle = 'rgba(190,210,255,.45)'; x.lineWidth = 1 * k; x.beginPath(); parts.forEach((p) => { p.y += 14 * p.v * k; p.x -= 2 * k; if (p.y > H) { p.y = -10; p.x = Math.random() * W * 1.1; } x.moveTo(p.x, p.y); x.lineTo(p.x + 2 * k, p.y - 12 * k); }); x.stroke(); }
      if (wx === 'storm' && Math.random() < 0.006) { x.fillStyle = 'rgba(255,255,255,.55)'; x.fillRect(0, 0, W, H); }
      if (wx === 'heat') { x.fillStyle = 'rgba(255,150,60,.06)'; x.fillRect(0, 0, W, H); }
    }
    /* Animations-Schleife: nur wenn nötig, sichtbar und erlaubt; begrenzte Bildrate */
    let loopId = 0, last = 0;
    view.loop = () => {
      g = AV.gfx();
      const want = g.anim && !document.hidden && (true || cam.cycle);
      if (!want) { view.animating = false; cancelAnimationFrame(loopId); loopId = 0; view.draw(); return; }
      if (loopId) return;
      view.animating = true;
      const tick = (now) => {
        loopId = 0;
        if (!view || view.dead || document.hidden) { if (view) view.animating = false; return; }
        if (now - last >= 1000 / g.fps) {
          if (cam.cycle) { cam.tod = (cam.tod + (now - (last || now)) / 1000 * 0.4) % 24; const tr = U.$('[data-tod]', el), tv = U.$('[data-todv]', el); if (tr) tr.value = cam.tod; if (tv) tv.textContent = todTxt(cam.tod); }
          last = now; paint(now);
        }
        loopId = requestAnimationFrame(tick);
      };
      loopId = requestAnimationFrame(tick);
    };
    view.stop = () => { cancelAnimationFrame(loopId); loopId = 0; document.removeEventListener('visibilitychange', onVis); };
    const onVis = () => { if (!document.hidden && view) view.loop(); };
    document.addEventListener('visibilitychange', onVis);
    view.build();
    resize();
    view.loop();
    if (window.ResizeObserver) { view.ro = new ResizeObserver(resize); view.ro.observe(wrap); }
    const ex = U.$('[data-ex]', el); ex.addEventListener('input', () => { cam.ex = Number(ex.value); view.build(); view.draw(); });
    const tod = U.$('[data-tod]', el); tod.addEventListener('input', () => { cam.tod = Number(tod.value); U.$('[data-todv]', el).textContent = todTxt(cam.tod); view.draw(); });
    const pts = new Map(); let lastP = null, pinch = 0;
    cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); lastP = [e.clientX, e.clientY]; if (pts.size === 2) { const [a, b] = Array.from(pts.values()); pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); } });
    cv.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size >= 2) { const [a, b] = Array.from(pts.values()); const d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) cam.dist *= pinch / d; pinch = d; view.draw(); return; }
      cam.yaw -= (e.clientX - lastP[0]) * 0.008; cam.pitch += (e.clientY - lastP[1]) * 0.006; lastP = [e.clientX, e.clientY]; view.draw();
    });
    const up = (e) => { pts.delete(e.pointerId); pinch = 0; const r = Array.from(pts.values())[0]; if (r) lastP = r; };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', (e) => { e.preventDefault(); cam.dist *= e.deltaY < 0 ? 0.9 : 1.1; view.draw(); }, { passive: false });
    view.cam = cam;
    UI.view3d = view; // für Tests
  }
})(window.AV);
