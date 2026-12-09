/* AutoVerse V2 – Geometrie für frei geformte Grundstücke (ohne DOM, testbar)
   Ein Polygon ist eine Liste von Punkten [[x, y], ...] in Kartenzellen (Kommazahlen erlaubt). */
(function (AV) {
  'use strict';
  const P = {};
  const r1 = (v) => Math.round(v * 100) / 100;

  P.area = (pts) => { let a = 0; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) a += (pts[j][0] + pts[i][0]) * (pts[j][1] - pts[i][1]); return Math.abs(a) / 2; };
  P.bbox = (pts) => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of pts) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  };
  P.centroid = (pts) => {
    let a = 0, cx = 0, cy = 0;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const f = pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1]; a += f; cx += (pts[j][0] + pts[i][0]) * f; cy += (pts[j][1] + pts[i][1]) * f; }
    if (Math.abs(a) < 1e-9) { const b = P.bbox(pts); return [b.x + b.w / 2, b.y + b.h / 2]; }
    const c = [cx / (3 * a), cy / (3 * a)];
    return P.contains(pts, c[0], c[1]) ? c : P.innerPoint(pts);
  };
  /* Ein Punkt, der sicher im Polygon liegt (für Beschriftung bei U-Formen) */
  P.innerPoint = (pts) => {
    const b = P.bbox(pts); let best = null, bd = -1;
    for (let i = 1; i < 8; i++) for (let k = 1; k < 8; k++) {
      const x = b.x + b.w * i / 8, y = b.y + b.h * k / 8;
      if (!P.contains(pts, x, y)) continue;
      const d = P.edgeDist(pts, x, y); if (d > bd) { bd = d; best = [x, y]; }
    }
    return best || pts[0];
  };
  P.edgeDist = (pts, x, y) => {
    let m = Infinity;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) m = Math.min(m, segDist(x, y, pts[j], pts[i]));
    return m;
  };
  function segDist(x, y, a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l));
    return Math.hypot(a[0] + dx * t - x, a[1] + dy * t - y);
  }
  P.segDist = segDist;
  P.contains = (pts, x, y) => {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i], [xj, yj] = pts[j];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  };
  P.rect = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
  P.ellipse = (cx, cy, rx, ry, n) => { n = n || 36; const out = []; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; out.push([r1(cx + Math.cos(a) * rx), r1(cy + Math.sin(a) * ry)]); } return out; };

  /* Ramer-Douglas-Peucker für offene Linie */
  function rdp(pts, eps) {
    if (pts.length < 3) return pts.slice();
    let idx = 0, dm = 0; const a = pts[0], b = pts[pts.length - 1];
    for (let i = 1; i < pts.length - 1; i++) { const d = segDist(pts[i][0], pts[i][1], a, b); if (d > dm) { dm = d; idx = i; } }
    if (dm <= eps) return [a, b];
    return rdp(pts.slice(0, idx + 1), eps).slice(0, -1).concat(rdp(pts.slice(idx), eps));
  }
  /* Vereinfachen eines geschlossenen Polygons */
  P.simplify = (pts, eps) => {
    if (pts.length <= 4) return pts.slice();
    // am weitesten entfernten Punkt vom Start als zweiten Anker nehmen
    let far = 0, fd = -1; for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[0][0], pts[i][1] - pts[0][1]); if (d > fd) { fd = d; far = i; } }
    const a = rdp(pts.slice(0, far + 1), eps), b = rdp(pts.slice(far).concat([pts[0]]), eps);
    const out = a.slice(0, -1).concat(b.slice(0, -1));
    return out.length >= 3 ? out : pts.slice();
  };
  /* Chaikin-Glättung (geschlossen) */
  P.smooth = (pts, it) => {
    let p = pts;
    for (let k = 0; k < (it || 1); k++) {
      const o = [];
      for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; o.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]); }
      p = o;
    }
    return p;
  };
  P.round = (pts) => pts.map(([x, y]) => [r1(x), r1(y)]);
  /* Gleiche/zu nahe Punkte entfernen */
  P.dedupe = (pts, d) => {
    const out = [];
    for (const q of pts) { const l = out[out.length - 1]; if (!l || Math.hypot(q[0] - l[0], q[1] - l[1]) > (d || 1e-6)) out.push(q); }
    while (out.length > 2 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) <= (d || 1e-6)) out.pop();
    return out;
  };
  function segCross(a, b, c, d) {
    const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
    const d1 = o(c, d, a), d2 = o(c, d, b), d3 = o(a, b, c), d4 = o(a, b, d);
    return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
  }
  P.selfIntersects = (pts) => {
    const n = pts.length;
    for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      if (segCross(pts[i], pts[(i + 1) % n], pts[j], pts[(j + 1) % n])) return true;
    }
    return false;
  };

  /* ---- Raster-Hilfen: Vereinigen, Aufräumen, Überschneidung ---- */
  const RES = 4; // Unterzellen pro Kartenzelle
  function rasterize(polys, box, res) {
    const W = Math.max(1, Math.ceil(box.w * res)), H = Math.max(1, Math.ceil(box.h * res));
    const g = new Uint8Array(W * H);
    for (const pts of polys) {
      // Scanline: pro Zeile Schnittpunkte mit Kanten
      for (let y = 0; y < H; y++) {
        const wy = box.y + (y + 0.5) / res, xs = [];
        for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
          const [xi, yi] = pts[i], [xj, yj] = pts[j];
          if ((yi > wy) !== (yj > wy)) xs.push((xj - xi) * (wy - yi) / (yj - yi) + xi);
        }
        xs.sort((a, b) => a - b);
        for (let k = 0; k + 1 < xs.length; k += 2) {
          const a = Math.max(0, Math.ceil((xs[k] - box.x) * res - 0.5)), b = Math.min(W - 1, Math.floor((xs[k + 1] - box.x) * res - 0.5));
          for (let x = a; x <= b; x++) g[y * W + x] = 1;
        }
      }
    }
    return { g, W, H };
  }
  function components(g, W, H) {
    const lab = new Int32Array(W * H).fill(-1); const sizes = []; const st = [];
    for (let i = 0; i < W * H; i++) {
      if (!g[i] || lab[i] >= 0) continue;
      const id = sizes.length; let n = 0; st.push(i); lab[i] = id;
      while (st.length) { const c = st.pop(); n++; const x = c % W, y = (c / W) | 0; for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) { if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const k = ny * W + nx; if (g[k] && lab[k] < 0) { lab[k] = id; st.push(k); } } }
      sizes.push(n);
    }
    return { lab, sizes };
  }
  /* Außenrand einer Fläche als Polygon (Pixelkanten verketten) */
  function trace(g, W, H) {
    const at = (x, y) => x >= 0 && y >= 0 && x < W && y < H && g[y * W + x];
    const next = new Map(); const key = (x, y) => x + ',' + y;
    const add = (ax, ay, bx, by) => { const k = key(ax, ay); if (!next.has(k)) next.set(k, []); next.get(k).push([bx, by]); };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (!g[y * W + x]) continue;
      if (!at(x, y - 1)) add(x, y, x + 1, y);
      if (!at(x + 1, y)) add(x + 1, y, x + 1, y + 1);
      if (!at(x, y + 1)) add(x + 1, y + 1, x, y + 1);
      if (!at(x - 1, y)) add(x, y + 1, x, y);
    }
    const loops = []; const used = new Set();
    for (const [k, outs] of next) {
      outs.forEach((o, oi) => {
        const id = k + '>' + oi; if (used.has(id)) return;
        const loop = []; let [cx, cy] = k.split(',').map(Number); let cur = id, nxt = o, guard = 0;
        while (guard++ < 1e6) {
          used.add(cur); loop.push([cx, cy]);
          const [nx, ny] = nxt; const nk = key(nx, ny); const cand = next.get(nk) || [];
          let pick = 0;
          if (cand.length > 1) { const dx = nx - cx, dy = ny - cy; pick = cand.findIndex(([qx, qy]) => (qx - nx) === -dy && (qy - ny) === dx); if (pick < 0) pick = cand.findIndex((_, i) => !used.has(nk + '>' + i)); if (pick < 0) pick = 0; }
          cx = nx; cy = ny; cur = nk + '>' + pick; if (used.has(cur)) break; nxt = cand[pick]; if (!nxt) break;
        }
        loops.push(loop);
      });
    }
    let best = null, ba = -1; for (const l of loops) { const a = P.area(l); if (a > ba) { ba = a; best = l; } }
    // kollineare Punkte entfernen
    const out = [];
    for (let i = 0; i < best.length; i++) { const a = best[(i - 1 + best.length) % best.length], b = best[i], c = best[(i + 1) % best.length]; if ((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) !== 0) out.push(b); }
    return out;
  }
  function fromRaster(g, W, H, box, res) {
    const loop = trace(g, W, H);
    const pts = loop.map(([x, y]) => [box.x + x / res, box.y + y / res]);
    return P.round(P.simplify(pts, 0.3));
  }
  const padBox = (b) => ({ x: Math.floor(b.x) - 1, y: Math.floor(b.y) - 1, w: Math.ceil(b.w) + 3, h: Math.ceil(b.h) + 3 });

  /* Vereinigung zweier Polygone. Ergebnis null, wenn sie sich nicht berühren. */
  P.union = (a, b) => {
    const ba = P.bbox(a), bb = P.bbox(b);
    const box = padBox({ x: Math.min(ba.x, bb.x), y: Math.min(ba.y, bb.y), w: Math.max(ba.x + ba.w, bb.x + bb.w) - Math.min(ba.x, bb.x), h: Math.max(ba.y + ba.h, bb.y + bb.h) - Math.min(ba.y, bb.y) });
    const { g, W, H } = rasterize([a, b], box, RES);
    const { sizes } = components(g, W, H);
    if (sizes.length !== 1) return null;
    return fromRaster(g, W, H, box, RES);
  };
  /* Sich selbst kreuzende Freihandlinie in eine saubere Fläche verwandeln */
  P.clean = (pts) => {
    if (!P.selfIntersects(pts)) return pts;
    const box = padBox(P.bbox(pts));
    const { g, W, H } = rasterize([pts], box, RES);
    const { lab, sizes } = components(g, W, H);
    if (!sizes.length) return pts;
    const big = sizes.indexOf(Math.max.apply(null, sizes));
    for (let i = 0; i < g.length; i++) g[i] = lab[i] === big ? 1 : 0;
    return fromRaster(g, W, H, box, RES);
  };
  /* Ungefähre Überschneidungsfläche zweier Polygone (in Zellen) */
  P.overlap = (a, b) => {
    const ba = P.bbox(a), bb = P.bbox(b);
    const x0 = Math.max(ba.x, bb.x), y0 = Math.max(ba.y, bb.y), x1 = Math.min(ba.x + ba.w, bb.x + bb.w), y1 = Math.min(ba.y + ba.h, bb.y + bb.h);
    if (x1 <= x0 || y1 <= y0) return 0;
    const box = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    const A = rasterize([a], box, RES), B = rasterize([b], box, RES);
    let n = 0; for (let i = 0; i < A.g.length; i++) if (A.g[i] && B.g[i]) n++;
    return n / (RES * RES);
  };

  /* Teilen entlang einer Geraden durch a und b (Sutherland-Hodgman je Seite) */
  function clipHalf(pts, a, b, sign) {
    const side = (p) => sign * ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]));
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length], sp = side(p), sq = side(q);
      if (sp >= 0) out.push(p);
      if ((sp >= 0) !== (sq >= 0)) { const t = sp / (sp - sq); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
    }
    return out;
  }
  /* Ergebnis: Liste von Teilflächen (bei U-Formen evtl. mehr als 2) */
  P.split = (pts, a, b) => {
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1e-6) return [pts];
    const parts = [];
    for (const sgn of [1, -1]) {
      const half = P.dedupe(clipHalf(pts, a, b, sgn));
      if (half.length < 3 || P.area(half) < 0.25) continue;
      // Bei konkaven Formen können mehrere getrennte Stücke entstehen -> über Raster trennen
      const box = padBox(P.bbox(half));
      const { g, W, H } = rasterize([half], box, RES);
      const { lab, sizes } = components(g, W, H);
      if (sizes.length <= 1) { parts.push(P.round(half)); continue; }
      sizes.forEach((sz, id) => {
        if (sz / (RES * RES) < 0.25) return;
        const gg = new Uint8Array(g.length); for (let i = 0; i < g.length; i++) gg[i] = lab[i] === id ? 1 : 0;
        parts.push(fromRaster(gg, W, H, box, RES));
      });
    }
    return parts;
  };
  /* Polygon auf die Karte beschränken */
  P.clampTo = (pts, w, h) => {
    let p = pts;
    p = clipHalf(p, [0, 0], [1, 0], 1); // y >= 0
    p = clipHalf(p, [0, h], [0, 0], 1); // x >= 0
    p = clipHalf(p, [0, h], [1, h], -1); // y <= h
    p = clipHalf(p, [w, 0], [w, 1], 1); // x <= w
    return P.dedupe(p);
  };

  AV.Geo = P;
})(window.AV);
