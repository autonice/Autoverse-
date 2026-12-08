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

  AV.Grid = G;
})(window.AV);
