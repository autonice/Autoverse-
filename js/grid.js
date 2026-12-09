/* AutoVerse – Raster-Funktionen für die Weltkarte (ohne DOM, testbar)
   Karte = Raster aus Zellen: 0 = Wasser, 1 = Land. */
(function (AV) {
  'use strict';
  const G = {};
  G.MIN_ISLAND = 4; // kleinere Landflecken zählen nicht als Insel

  G.encode = (u8) => {
    let s = '';
    const CH = 0x8000;
    for (let i = 0; i < u8.length; i += CH) s += String.fromCharCode.apply(null, u8.subarray(i, i + CH));
    return btoa(s);
  };
  G.decode = (str, len) => {
    const out = new Uint8Array(len);
    if (!str) return out;
    const bin = atob(str);
    for (let i = 0; i < Math.min(len, bin.length); i++) out[i] = bin.charCodeAt(i);
    return out;
  };

  /* Zusammenhängende Flächen (4er-Nachbarschaft) beschriften */
  G.label = (cells, w, h, value) => {
    value = value === undefined ? 1 : value;
    const labels = new Int32Array(w * h).fill(-1);
    const comps = [];
    const stack = new Int32Array(w * h);
    for (let i = 0; i < w * h; i++) {
      if (cells[i] !== value || labels[i] !== -1) continue;
      const id = comps.length;
      let sp = 0, size = 0, sx = 0, sy = 0, minx = w, miny = h, maxx = 0, maxy = 0, border = false;
      stack[sp++] = i; labels[i] = id;
      while (sp) {
        const p = stack[--sp];
        const x = p % w, y = (p / w) | 0;
        size++; sx += x; sy += y;
        if (x < minx) minx = x; if (x > maxx) maxx = x; if (y < miny) miny = y; if (y > maxy) maxy = y;
        if (x === 0 || y === 0 || x === w - 1 || y === h - 1) border = true;
        if (x > 0 && cells[p - 1] === value && labels[p - 1] === -1) { labels[p - 1] = id; stack[sp++] = p - 1; }
        if (x < w - 1 && cells[p + 1] === value && labels[p + 1] === -1) { labels[p + 1] = id; stack[sp++] = p + 1; }
        if (y > 0 && cells[p - w] === value && labels[p - w] === -1) { labels[p - w] = id; stack[sp++] = p - w; }
        if (y < h - 1 && cells[p + w] === value && labels[p + w] === -1) { labels[p + w] = id; stack[sp++] = p + w; }
      }
      comps.push({ id, size, cx: sx / size, cy: sy / size, minx, miny, maxx, maxy, border, first: i });
    }
    return { labels, comps };
  };

  /* Zelle innerhalb einer Fläche, die dem Schwerpunkt am nächsten liegt (für Beschriftung) */
  G.innerPoint = (labels, w, comp) => {
    const tx = Math.round(comp.cx), ty = Math.round(comp.cy);
    if (labels[ty * w + tx] === comp.id) return [tx, ty];
    let best = null, bd = Infinity;
    for (let y = comp.miny; y <= comp.maxy; y++) for (let x = comp.minx; x <= comp.maxx; x++) {
      if (labels[y * w + x] !== comp.id) continue;
      const d = (x - comp.cx) ** 2 + (y - comp.cy) ** 2;
      if (d < bd) { bd = d; best = [x, y]; }
    }
    return best || [comp.first % w, (comp.first / w) | 0];
  };

  /* Kleine Flecken entfernen und kleine Löcher füllen */
  G.cleanup = (cells, w, h, minSize) => {
    if (minSize <= 0) return cells;
    const land = G.label(cells, w, h, 1);
    for (const c of land.comps) if (c.size < minSize) for (let i = 0; i < cells.length; i++) if (land.labels[i] === c.id) cells[i] = 0;
    const water = G.label(cells, w, h, 0);
    for (const c of water.comps) if (!c.border && c.size < minSize) for (let i = 0; i < cells.length; i++) if (water.labels[i] === c.id) cells[i] = 1;
    return cells;
  };

  G.paintCircle = (cells, w, h, cx, cy, r, v) => {
    const r2 = r * r; let changed = false;
    const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(w - 1, Math.ceil(cx + r));
    const y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(h - 1, Math.ceil(cy + r));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r2) { const i = y * w + x; if (cells[i] !== v) { cells[i] = v; changed = true; } }
    }
    return changed;
  };

  /* Farben: sRGB -> Lab */
  G.toLab = (r, g, b) => {
    const f = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
    const R = f(r), Gc = f(g), B = f(b);
    let X = (R * 0.4124 + Gc * 0.3576 + B * 0.1805) / 0.95047;
    let Y = (R * 0.2126 + Gc * 0.7152 + B * 0.0722);
    let Z = (R * 0.0193 + Gc * 0.1192 + B * 0.9505) / 1.08883;
    const g3 = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
    X = g3(X); Y = g3(Y); Z = g3(Z);
    return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)];
  };
  /* Helligkeit zählt nur halb – Schatten und Licht sollen die Erkennung weniger stören */
  G.dist = (a, b) => Math.sqrt(0.25 * (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2);

  /* Klassifikation eines Fotos (RGBA-Daten) in ein Raster.
     opts: {landSamples:[lab], waterSamples:[lab], threshold, gridW, gridH, minSize, strokes} */
  G.classify = (rgba, iw, ih, opts) => {
    const { landSamples, waterSamples, threshold, gridW, gridH } = opts;
    const px = new Uint8Array(iw * ih);
    const cache = new Map();
    for (let i = 0, p = 0; i < iw * ih; i++, p += 4) {
      const key = ((rgba[p] >> 2) << 12) | ((rgba[p + 1] >> 2) << 6) | (rgba[p + 2] >> 2);
      let v = cache.get(key);
      if (v === undefined) {
        const lab = G.toLab(rgba[p], rgba[p + 1], rgba[p + 2]);
        let dl = Infinity, dw = Infinity;
        for (const s of landSamples) dl = Math.min(dl, G.dist(lab, s));
        for (const s of waterSamples) dw = Math.min(dw, G.dist(lab, s));
        v = dl <= threshold && dl <= dw ? 1 : 0;
        cache.set(key, v);
      }
      px[i] = v;
    }
    const cells = new Uint8Array(gridW * gridH);
    const counts = new Float32Array(gridW * gridH), tot = new Float32Array(gridW * gridH);
    for (let y = 0; y < ih; y++) {
      const gy = Math.min(gridH - 1, Math.floor(y * gridH / ih));
      for (let x = 0; x < iw; x++) {
        const gx = Math.min(gridW - 1, Math.floor(x * gridW / iw));
        const gi = gy * gridW + gx; tot[gi]++; counts[gi] += px[y * iw + x];
      }
    }
    for (let i = 0; i < cells.length; i++) cells[i] = tot[i] && counts[i] / tot[i] >= 0.5 ? 1 : 0;
    G.cleanup(cells, gridW, gridH, opts.minSize || 0);
    if (opts.strokes) G.applyStrokes(cells, gridW, gridH, opts.strokes);
    return cells;
  };

  /* Pinselstriche in normierten Koordinaten (0..1), damit sie bei jeder Auflösung gelten */
  G.applyStrokes = (cells, w, h, strokes) => {
    for (const s of strokes) {
      const r = Math.max(0.6, s.r * w);
      let prev = null;
      for (const [nx, ny] of s.pts) {
        const x = nx * w, y = ny * h;
        if (prev) {
          const steps = Math.ceil(Math.hypot(x - prev[0], y - prev[1]) / Math.max(0.5, r / 2));
          for (let k = 1; k <= steps; k++) G.paintCircle(cells, w, h, prev[0] + (x - prev[0]) * k / steps, prev[1] + (y - prev[1]) * k / steps, r, s.v);
        } else G.paintCircle(cells, w, h, x, y, r, s.v);
        prev = [x, y];
      }
    }
    return cells;
  };

  /* Neues Gebiet in bestehende Karte einfügen. Land wird ergänzt, vorhandenes Land bleibt erhalten.
     Gibt {w,h,cells,dx,dy} zurück; dx/dy = Verschiebung bestehender Inhalte bei Vergrößerung nach links/oben. */
  G.merge = (base, bw, bh, add, aw, ah, ox, oy, scale) => {
    const sw = Math.max(1, Math.round(aw * scale)), sh = Math.max(1, Math.round(ah * scale));
    const ix = Math.round(ox), iy = Math.round(oy);
    const minx = Math.min(0, ix), miny = Math.min(0, iy);
    const maxx = Math.max(bw, ix + sw), maxy = Math.max(bh, iy + sh);
    const nw = maxx - minx, nh = maxy - miny, dx = -minx, dy = -miny;
    if (nw * nh > 1200 * 1200) throw new Error('Die Karte würde zu groß werden. Bitte das neue Gebiet kleiner skalieren.');
    const out = new Uint8Array(nw * nh);
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) out[(y + dy) * nw + (x + dx)] = base[y * bw + x];
    for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
      const sx = Math.min(aw - 1, Math.floor(x / scale)), sy = Math.min(ah - 1, Math.floor(y / scale));
      if (add[sy * aw + sx]) out[(y + iy + dy) * nw + (x + ix + dx)] = 1;
    }
    return { w: nw, h: nh, cells: out, dx, dy };
  };

  /* ================= V2 Phase 3: Gelände (Höhenstufen 0–7 je Landfeld) ================= */
  G.LEVELS = [
    { name: 'Flachland', color: [108, 196, 106] }, { name: 'Wiese', color: [79, 168, 79] }, { name: 'Hügel', color: [156, 191, 78] }, { name: 'Hochland', color: [201, 180, 88] },
    { name: 'Bergland', color: [176, 138, 74] }, { name: 'Gebirge', color: [140, 106, 70] }, { name: 'Fels', color: [142, 142, 142] }, { name: 'Gipfel', color: [242, 244, 248] }
  ];
  G.MAXH = 7;
  /* Pinsel: up/down = eine Stufe je Strich, flat = auf Stufe setzen, smooth = an Nachbarn angleichen.
     touched (Uint8Array) verhindert, dass ein Feld in einem Strich mehrfach verändert wird. */
  G.heightBrush = (hs, cells, w, h, cx, cy, r, mode, level, touched) => {
    const src = mode === 'smooth' ? hs.slice() : null;
    for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(h - 1, Math.ceil(cy + r)); y++) for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(w - 1, Math.ceil(cx + r)); x++) {
      const i = y * w + x;
      if (!cells[i] || (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 > r * r || (touched && touched[i])) continue;
      if (mode === 'up') hs[i] = Math.min(G.MAXH, hs[i] + 1);
      else if (mode === 'down') hs[i] = Math.max(0, hs[i] - 1);
      else if (mode === 'flat') hs[i] = level;
      else if (mode === 'smooth') {
        let sum = 0, n = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h || !cells[yy * w + xx]) continue; sum += src[yy * w + xx]; n++; }
        hs[i] = Math.round(sum / n);
      }
      if (touched) touched[i] = 1;
    }
  };
  /* Fertige Formen: Berg, Hügel, Tal, Hochplateau */
  G.stamp = (hs, cells, w, h, cx, cy, r, kind) => {
    for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(h - 1, Math.ceil(cy + r)); y++) for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(w - 1, Math.ceil(cx + r)); x++) {
      const i = y * w + x; if (!cells[i]) continue;
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy) / r; if (d > 1) continue;
      const cur = hs[i];
      if (kind === 'mountain') hs[i] = Math.max(cur, Math.min(G.MAXH, Math.round(G.MAXH * (1 - d) + 0.45)));
      else if (kind === 'hill') hs[i] = Math.max(cur, Math.round(3 * (1 - d * d)));
      else if (kind === 'valley') hs[i] = Math.min(cur, Math.floor(cur * Math.max(0, (d - 0.25) / 0.75)));
      else if (kind === 'plateau') hs[i] = Math.max(cur, d < 0.75 ? 4 : Math.round(4 * (1 - d) / 0.25));
    }
  };
  /* Höhen an neue Kartengröße/Verschiebung anpassen; Wasserfelder bekommen 0 */
  G.relayoutHeights = (hs, ow, oh, cells, nw, nh, dx, dy) => {
    const out = new Uint8Array(nw * nh);
    if (hs) for (let y = 0; y < oh; y++) for (let x = 0; x < ow; x++) { const nx = x + (dx || 0), ny = y + (dy || 0); if (nx >= 0 && ny >= 0 && nx < nw && ny < nh) out[ny * nw + nx] = hs[y * ow + x]; }
    for (let i = 0; i < out.length; i++) if (!cells[i]) out[i] = 0;
    return out;
  };
  /* Höhen eines eingefügten Gebiets übernehmen (passend zu G.merge) */
  G.mergeHeights = (baseH, bw, bh, r, addH, addCells, aw, ah, ox, oy, scale) => {
    const out = G.relayoutHeights(baseH, bw, bh, r.cells, r.w, r.h, r.dx, r.dy);
    if (!addH) return out;
    const sw = Math.max(1, Math.round(aw * scale)), sh = Math.max(1, Math.round(ah * scale)), ix = Math.round(ox), iy = Math.round(oy);
    for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
      const sx = Math.min(aw - 1, Math.floor(x / scale)), sy = Math.min(ah - 1, Math.floor(y / scale));
      if (addCells[sy * aw + sx]) out[(y + iy + r.dy) * r.w + (x + ix + r.dx)] = addH[sy * aw + sx];
    }
    return out;
  };
  /* Höhenstufen aus Fotofarben: jedes Landfeld bekommt die Stufe der ähnlichsten angetippten Farbe */
  G.heightsFromPhoto = (rgba, iw, ih, gw, gh, cells, samples, threshold) => {
    const out = new Uint8Array(gw * gh);
    if (!samples.length) return out;
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
      const i = y * gw + x; if (!cells[i]) continue;
      const x0 = Math.floor(x * iw / gw), x1 = Math.max(x0 + 1, Math.floor((x + 1) * iw / gw)), y0 = Math.floor(y * ih / gh), y1 = Math.max(y0 + 1, Math.floor((y + 1) * ih / gh));
      let r = 0, g = 0, b = 0, n = 0;
      for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) { const p = (yy * iw + xx) * 4; r += rgba[p]; g += rgba[p + 1]; b += rgba[p + 2]; n++; }
      const lab = G.toLab(r / n, g / n, b / n);
      let best = null, bd = Infinity; for (const s of samples) { const d = G.dist(lab, s.lab); if (d < bd) { bd = d; best = s; } }
      out[i] = best && bd <= (threshold || 40) * 1.6 ? best.level : 0;
    }
    return out;
  };

  /* Automatische Farbgruppen (k-Means in Lab, ohne KI). Liefert Gruppen mit Anteil im Bild und am Bildrand. */
  G.autoGroups = (rgba, iw, ih, k) => {
    k = k || 6;
    const step = Math.max(1, Math.floor(Math.sqrt(iw * ih / 8000)));
    const pts = [], border = [];
    for (let y = 0; y < ih; y += step) for (let x = 0; x < iw; x += step) {
      const p = (y * iw + x) * 4; pts.push(G.toLab(rgba[p], rgba[p + 1], rgba[p + 2]));
      border.push(x < iw * 0.06 || y < ih * 0.06 || x >= iw * 0.94 || y >= ih * 0.94);
    }
    // Start: weit auseinanderliegende Farben (deterministisch)
    const cen = [pts[Math.floor(pts.length / 2)]];
    while (cen.length < k) { let best = 0, bd = -1; for (let i = 0; i < pts.length; i += 3) { let d = Infinity; for (const c of cen) d = Math.min(d, G.dist(pts[i], c)); if (d > bd) { bd = d; best = i; } } if (bd < 6) break; cen.push(pts[best]); }
    const as = new Int32Array(pts.length);
    for (let it = 0; it < 14; it++) {
      const sum = cen.map(() => [0, 0, 0, 0]);
      for (let i = 0; i < pts.length; i++) { let b = 0, bd = Infinity; for (let c = 0; c < cen.length; c++) { const d = G.dist(pts[i], cen[c]); if (d < bd) { bd = d; b = c; } } as[i] = b; const s2 = sum[b]; s2[0] += pts[i][0]; s2[1] += pts[i][1]; s2[2] += pts[i][2]; s2[3]++; }
      for (let c = 0; c < cen.length; c++) if (sum[c][3]) cen[c] = [sum[c][0] / sum[c][3], sum[c][1] / sum[c][3], sum[c][2] / sum[c][3]];
    }
    let groups = cen.map((lab, c) => ({ lab, n: 0, b: 0, spread: 0 }));
    const nb = border.filter(Boolean).length || 1;
    for (let i = 0; i < pts.length; i++) { const g = groups[as[i]]; g.n++; if (border[i]) g.b++; g.spread = Math.max(g.spread, 0); }
    // sehr ähnliche Gruppen zusammenlegen
    groups = groups.filter((g) => g.n > 0).sort((a, b) => b.n - a.n);
    const out = [];
    for (const g of groups) { const t = out.find((o) => G.dist(o.lab, g.lab) < 10); if (t) { t.n += g.n; t.b += g.b; } else out.push(Object.assign({}, g)); }
    return out.map((g) => ({ lab: g.lab, rgb: labToRgb(g.lab), share: g.n / pts.length, border: g.b / nb }));
  };
  function labToRgb([L, a, b]) {
    let y = (L + 16) / 116, x = a / 500 + y, z = y - b / 200;
    const f = (t) => (t ** 3 > 0.008856 ? t ** 3 : (t - 16 / 116) / 7.787);
    x = 0.95047 * f(x); y = f(y); z = 1.08883 * f(z);
    const g = (c) => Math.round(255 * Math.max(0, Math.min(1, c > 0.0031308 ? 1.055 * c ** (1 / 2.4) - 0.055 : 12.92 * c)));
    return [g(x * 3.2406 + y * -1.5372 + z * -0.4986), g(x * -0.9689 + y * 1.8758 + z * 0.0415), g(x * 0.0557 + y * -0.204 + z * 1.057)];
  }
  /* Vorschlag: Wasser = Gruppe, die am meisten Bildrand füllt; Land = Rest. Höhen: größte Landfarbe = Flachland,
     kleinere Farbflecken (Decken, Kissen) werden als höher vermutet. Nur ein Vorschlag zum Korrigieren. */
  G.autoSuggest = (groups) => {
    const gs = groups.filter((g) => g.share >= 0.01);
    if (gs.length < 2) return null;
    const water = gs.slice().sort((a, b) => b.border - a.border)[0];
    const land = gs.filter((g) => g !== water);
    const heights = land.length >= 2 ? land.map((g, i) => ({ lab: g.lab, rgb: g.rgb, level: i === 0 ? 0 : Math.min(G.MAXH, 1 + i * 2), auto: true })) : [];
    return { water: [{ lab: water.lab, rgb: water.rgb }], land: land.map((g) => ({ lab: g.lab, rgb: g.rgb })), heights };
  };

  /* Flächen-Erkennung für gemusterte Teppiche: pro Rasterfeld Durchschnittsfarbe + Musterstärke,
     Gruppen bilden, die Gruppe in der Bildmitte ist Land (Teppich), alles andere Wasser. */
  G.autoMap = (rgba, iw, ih, gw, gh, minSize) => {
    const n = gw * gh, F = new Float32Array(n * 4);
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
      const x0 = Math.floor(x * iw / gw), x1 = Math.max(x0 + 1, Math.floor((x + 1) * iw / gw)), y0 = Math.floor(y * ih / gh), y1 = Math.max(y0 + 1, Math.floor((y + 1) * ih / gh));
      let L = 0, A = 0, B = 0, L2 = 0, c = 0;
      for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) { const p = (yy * iw + xx) * 4; const lab = G.toLab(rgba[p], rgba[p + 1], rgba[p + 2]); L += lab[0]; A += lab[1]; B += lab[2]; L2 += lab[0] * lab[0]; c++; }
      L /= c; A /= c; B /= c; const sd = Math.sqrt(Math.max(0, L2 / c - L * L));
      const i = y * gw + x; F[i * 4] = L * 0.5; F[i * 4 + 1] = A; F[i * 4 + 2] = B; F[i * 4 + 3] = sd * 1.5;
    }
    // Nachbarn mitteln, damit Muster nicht zerfallen
    const S = new Float32Array(n * 4);
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) for (let k = 0; k < 4; k++) {
      let s = 0, c = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= gw || yy >= gh) continue; s += F[(yy * gw + xx) * 4 + k]; c++; }
      S[(y * gw + x) * 4 + k] = s / c;
    }
    const d2 = (i, c) => { let s = 0; for (let k = 0; k < 4; k++) s += (S[i * 4 + k] - c[k]) ** 2; return s; };
    const K = 5, cen = [Array.from(S.subarray(((gh >> 1) * gw + (gw >> 1)) * 4, ((gh >> 1) * gw + (gw >> 1)) * 4 + 4))];
    while (cen.length < K) { let best = 0, bd = -1; for (let i = 0; i < n; i += 2) { let d = Infinity; for (const c of cen) d = Math.min(d, d2(i, c)); if (d > bd) { bd = d; best = i; } } if (bd < 25) break; cen.push(Array.from(S.subarray(best * 4, best * 4 + 4))); }
    const as = new Int32Array(n);
    for (let it = 0; it < 12; it++) {
      const sum = cen.map(() => [0, 0, 0, 0, 0]);
      for (let i = 0; i < n; i++) { let b = 0, bd = Infinity; for (let c = 0; c < cen.length; c++) { const d = d2(i, cen[c]); if (d < bd) { bd = d; b = c; } } as[i] = b; for (let k = 0; k < 4; k++) sum[b][k] += S[i * 4 + k]; sum[b][4]++; }
      cen.forEach((c, j) => { if (sum[j][4]) for (let k = 0; k < 4; k++) c[k] = sum[j][k] / sum[j][4]; });
    }
    // Gruppe, die die Bildmitte am stärksten füllt und den Rand am wenigsten
    const score = cen.map(() => 0);
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
      const dx = (x + 0.5) / gw - 0.5, dy = (y + 0.5) / gh - 0.5, r = Math.sqrt(dx * dx + dy * dy);
      const edge = x === 0 || y === 0 || x === gw - 1 || y === gh - 1;
      score[as[y * gw + x]] += r < 0.22 ? 1 : edge ? -0.6 : 0;
    }
    const land = score.indexOf(Math.max.apply(null, score));
    const cells = new Uint8Array(n); for (let i = 0; i < n; i++) cells[i] = as[i] === land ? 1 : 0;
    // nur große zusammenhängende Flächen, Löcher füllen
    G.cleanup(cells, gw, gh, Math.max(minSize || 0, Math.round(n * 0.02)));
    const water = G.label(cells, gw, gh, 0);
    for (const c of water.comps) if (!c.border) for (let i = 0; i < n; i++) if (water.labels[i] === c.id) cells[i] = 1;
    return cells;
  };

  AV.Grid = G;
})(window.AV);
