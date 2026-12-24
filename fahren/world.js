/* AutoVerse Lieferfahrt – Welt.
   Die Karte hat dasselbe Format wie in AutoVerse: Raster aus Zellen (0 Wasser / 1 Land) und Höhenstufen 0–7.
   Später kann hier statt sampleMap() eine echte Karte eingesetzt werden. */
(function () {
  'use strict';
  const S = 7;            // Spieleinheiten je Kartenfeld
  const LEVEL = 3.1;      // Höhe je Stufe
  const ROAD = 5.2;       // halbe Straßenbreite
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  function rng(s) { return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  function sampleMap() {
    const w = 64, h = 64, cells = new Uint8Array(w * h), heights = new Uint8Array(w * h);
    const blobs = [[32, 31, 20], [16, 23, 11], [46, 19, 12], [46, 45, 12.5], [19, 43, 11.5], [32, 13, 9], [33, 50, 8], [58, 9, 5.5]];
    const hills = [[34, 21, 7.6, 7], [17, 46, 3.4, 4], [45, 42, 3, 3.5], [25, 31, 2.2, 3]];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let d = -99; const wob = Math.sin(x * 0.7 + y * 0.3) * 0.7 + Math.sin(y * 0.9 - x * 0.2) * 0.6;
      for (const b of blobs) d = Math.max(d, b[2] - Math.hypot(x - b[0], y - b[1]));
      if (d + wob > 0 && x > 1 && y > 1 && x < w - 2 && y < h - 2) {
        cells[y * w + x] = 1; let l = 0;
        for (const q of hills) l += q[2] * Math.exp(-((x - q[0]) ** 2 + (y - q[1]) ** 2) / (2 * q[3] * q[3]));
        heights[y * w + x] = clamp(Math.round(l), 0, 7);
      }
    }
    return {
      w, h, cells, heights,
      roads: [
        { closed: true, pts: [[12, 23], [12.5, 33], [16, 40], [24, 47], [33, 51], [43, 50], [51, 44], [52, 34], [53, 25], [51, 15], [43, 10.5], [33, 8.5], [23, 12], [15, 15]] },
        { pts: [[16, 40], [24, 38], [33, 37], [43, 36], [52, 34]] },
        { pts: [[33, 37], [31, 44], [33, 51]] },
        { pts: [[33, 37], [39, 32], [43, 26], [40, 20], [34, 20.5], [28, 24], [24, 19], [23, 12]] },
        { pts: [[51, 15], [55, 12], [58, 9]] }
      ],
      places: [
        { name: 'Hafen', at: [12, 23], off: [-2, 1.2], kind: 'crane' },
        { name: 'Bank', at: [43, 36], off: [0.4, 2.4], kind: 'bank', menu: 'bank', act: 'Bank öffnen', what: 'Geld und Kredite' },
        { name: 'Autohaus', at: [43, 10.5], off: [-0.2, 2.5], kind: 'dealer', menu: 'dealer', act: 'Zum Autohändler', what: 'Autos kaufen' },
        { name: 'Marktplatz', at: [33, 37], off: [-1.6, -2.4], kind: 'market', menu: 'shops', act: 'Markt öffnen', what: 'Kaufen und tauschen' },
        { name: 'Bergstation', at: [34, 20.5], off: [0.3, 2.3], kind: 'tower', menu: 'world', act: 'Weltkarte öffnen', what: 'Karte und Land' },
        { name: 'Burg', at: [16, 40], off: [-2.6, 2], kind: 'castle', menu: 'auctions', act: 'Zu den Auktionen', what: 'Auktionen' },
        { name: 'Leuchtturm', at: [57.5, 9.4], off: [1.6, -1.4], kind: 'light', menu: 'weather', act: 'Wetter öffnen', what: 'Wetter' },
        { name: 'Garage', at: [51, 44], off: [2, 1.4], kind: 'garage', menu: 'cars', act: 'Garage öffnen', what: 'Deine Autos' },
        { name: 'Strandbude', at: [33, 51], off: [0.4, 2.1], kind: 'beach' }
      ]
    };
  }

  function catmull(pts, closed, step) {
    const out = [], n = pts.length, P = (i) => closed ? pts[(i + n) % n] : pts[clamp(i, 0, n - 1)];
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2), k = Math.max(2, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) * S / step));
      for (let j = 0; j < k; j++) {
        const t = j / k, f = (q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t);
        out.push({ x: f(0) * S, z: f(1) * S });
      }
    }
    if (!closed) out.push({ x: pts[n - 1][0] * S, z: pts[n - 1][1] * S });
    return out;
  }

  function build(map) {
    const W = map.w * S, N = 161, D = W / (N - 1), rnd = rng(7);
    /* Höhenfeld */
    let H = new Float32Array(N * N);
    const cellH = (x, y) => { x = clamp(x, 0, map.w - 1); y = clamp(y, 0, map.h - 1); const k = y * map.w + x; return map.cells[k] ? 1.7 + map.heights[k] * LEVEL : -5; };
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = i * D / S - 0.5, y = j * D / S - 0.5, a = Math.floor(x), b = Math.floor(y), u = x - a, v = y - b;
      H[j * N + i] = (cellH(a, b) * (1 - u) + cellH(a + 1, b) * u) * (1 - v) + (cellH(a, b + 1) * (1 - u) + cellH(a + 1, b + 1) * u) * v;
    }
    for (let p = 0; p < 4; p++) {
      const T = new Float32Array(N * N);
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        let s = 0, n = 0;
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const x = i + di, y = j + dj; if (x < 0 || y < 0 || x >= N || y >= N) continue; s += H[y * N + x]; n++; }
        T[j * N + i] = s / n;
      }
      H = T;
    }
    const at = (x, z) => {
      const gx = clamp(x / D, 0, N - 1.001), gz = clamp(z / D, 0, N - 1.001), i = gx | 0, j = gz | 0, u = gx - i, v = gz - j, k = j * N + i;
      return (H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + N] * (1 - u) + H[k + N + 1] * u) * v;
    };
    /* ebene Bauflächen für die Stationen */
    const pad = (x, z, r, y, mask) => { for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const d = Math.hypot(i * D - x, j * D - z); if (d < r + 9) { const k = j * N + i; H[k] += (y - H[k]) * (1 - smooth(r, r + 9, d)) * (mask ? mask(k) : 1); } } };
    for (const p of map.places) { const x = (p.at[0] + p.off[0]) * S, z = (p.at[1] + p.off[1]) * S; pad(x, z, p.kind === 'castle' ? 13 : 10, Math.max(1.9, at(x, z))); }
    /* Straßen: Höhenprofil glätten und Gelände daran anpassen */
    const roads = map.roads.map((r) => {
      const pts = catmull(r.pts, r.closed, 3.5), n = pts.length;
      pts.forEach((p) => { p.bridge = at(p.x, p.z) < 0.6; p.y = Math.max(at(p.x, p.z), 1.7); });
      for (let k = 0; k < 14; k++) { const y = pts.map((p) => p.y); pts.forEach((p, i) => { const a = r.closed ? (i + n - 1) % n : Math.max(0, i - 1), b = r.closed ? (i + 1) % n : Math.min(n - 1, i + 1); p.y = (y[a] + y[i] * 2 + y[b]) / 4; }); }
      pts.forEach((p, i) => { const a = pts[r.closed ? (i + n - 1) % n : Math.max(0, i - 1)], b = pts[r.closed ? (i + 1) % n : Math.min(n - 1, i + 1)]; p.dx = b.x - a.x; p.dz = b.z - a.z; });
      return { pts, closed: !!r.closed };
    });
    const all = roads.flatMap((r) => r.pts);
    const roadD = new Float32Array(N * N), base = H.slice();
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = i * D, z = j * D; let best = 1e9, sw = 0, sy = 0;
      for (const p of all) { const d2 = (p.x - x) ** 2 + (p.z - z) ** 2; if (d2 < best) best = d2; if (d2 < 500) { const w = Math.exp(-d2 / 28); sw += w; sy += w * p.y; } }
      const d = roadD[j * N + i] = Math.sqrt(best);
      if (sw > 1e-9) H[j * N + i] += (sy / sw - H[j * N + i]) * (1 - smooth(ROAD + 2, ROAD + 11, d));
    }
    const roadDist = (x, z) => roadD[clamp(Math.round(z / D), 0, N - 1) * N + clamp(Math.round(x / D), 0, N - 1)];
    const baseAt = (x, z) => base[clamp(Math.round(z / D), 0, N - 1) * N + clamp(Math.round(x / D), 0, N - 1)];

    /* Straßennetz für Wegweiser und faire Zeiten */
    const nodes = []; const key = [];
    roads.forEach((r) => { const s = nodes.length; r.pts.forEach((p) => { nodes.push(p); key.push([]); }); const n = r.pts.length;
      const link = (a, b) => { const l = Math.hypot(nodes[a].x - nodes[b].x, nodes[a].z - nodes[b].z); key[a].push([b, l]); key[b].push([a, l]); };
      for (let i = 0; i < n - 1; i++) link(s + i, s + i + 1); if (r.closed) link(s + n - 1, s);
      if (!r.closed) for (const e of [s, s + n - 1]) { let b = -1, bd = 36; for (let i = 0; i < nodes.length; i++) { if (i >= s && Math.abs(i - e) < 8) continue; const d = (nodes[i].x - nodes[e].x) ** 2 + (nodes[i].z - nodes[e].z) ** 2; if (d < bd) { bd = d; b = i; } } if (b >= 0) link(e, b); } });
    const nearest = (x, z) => { let b = 0, bd = 1e9; for (let i = 0; i < nodes.length; i++) { const d = (nodes[i].x - x) ** 2 + (nodes[i].z - z) ** 2; if (d < bd) { bd = d; b = i; } } return b; };
    const field = (x, z) => { // Entfernung jedes Straßenpunkts zum Ziel
      const dist = new Float32Array(nodes.length).fill(1e9), next = new Int32Array(nodes.length).fill(-1), open = new Set([nearest(x, z)]); dist[[...open][0]] = 0;
      while (open.size) { let u = -1; for (const o of open) if (u < 0 || dist[o] < dist[u]) u = o; open.delete(u); for (const [v, l] of key[u]) if (dist[u] + l < dist[v]) { dist[v] = dist[u] + l; next[v] = u; open.add(v); } }
      return { dist, next };
    };
    const places = map.places.map((p) => { const n = nodes[nearest(p.at[0] * S, p.at[1] * S)]; return { name: p.name, kind: p.kind, menu: p.menu, act: p.act, what: p.what, x: n.x, z: n.z, bx: n.x + p.off[0] * S, bz: n.z + p.off[1] * S }; });
    /* Bauplätze für eigene Shops: ebene Stellen direkt an der Straße, möglichst weit auseinander */
    const cand = [];
    roads.slice(0, 4).forEach((r) => r.pts.forEach((p, i) => { if (i % 3 || i < 6 || i > r.pts.length - 6) return; const l = Math.hypot(p.dx, p.dz) || 1; for (const s of [-1, 1]) {
      const bx = p.x + p.dz / l * 14 * s, bz = p.z - p.dx / l * 14 * s, y = baseAt(bx, bz); if (p.bridge || y < 1.6 || Math.abs(y - p.y) > 2.2 || roadDist(bx, bz) < 12.2) continue;
      if (places.some((q) => Math.hypot(q.bx - bx, q.bz - bz) < 27 || Math.hypot(q.x - bx, q.z - bz) < 24)) continue;
      cand.push({ x: p.x, z: p.z, bx, bz, by: p.y, ry: Math.atan2(p.x - bx, p.z - bz) }); } }));
    const plots = [];
    while (plots.length < 12 && cand.length) { let b = null, bs = -1; for (const q of cand) { let d = 1e9; for (const o of plots) d = Math.min(d, Math.hypot(o.bx - q.bx, o.bz - q.bz)); if (!plots.length) d = 1000 - Math.hypot(q.x - 30 * S, q.z - 38 * S); if (d > bs) { bs = d; b = q; } } if (plots.length && bs < 32) break; b.id = plots.length; plots.push(b); }
    plots.forEach((p) => pad(p.bx, p.bz, 7.5, p.by, (k) => smooth(ROAD + 1, ROAD + 4, roadD[k])));
    return { plots, map, W, N, D, H, at, roads, nodes, nearest, field, roadDist, baseAt, places, rnd, ROAD };
  }

  /* Bodenbild: Farben der Höhenstufen, Strand, Fels, Straßen, Holzbrücken */
  function paint(w, size) {
    const q = 512, c0 = document.createElement('canvas'); c0.width = c0.height = q;
    const g0 = c0.getContext('2d'), im = g0.createImageData(q, q), L = [[126, 192, 82], [111, 178, 74], [140, 178, 78], [178, 176, 88], [190, 158, 92], [168, 136, 100], [172, 164, 156], [244, 246, 250]];
    const sand = [240, 214, 150], bed = [58, 150, 170], rock = [150, 126, 104];
    for (let j = 0; j < q; j++) for (let i = 0; i < q; i++) {
      const x = i / q * w.W, z = j / q * w.W, h = w.at(x, z), sl = Math.hypot(w.at(x + 2, z) - w.at(x - 2, z), w.at(x, z + 2) - w.at(x, z - 2)) / 4;
      let c;
      if (h < 0) c = mix(bed, sand, smooth(-3, 0, h));
      else {
        const l = clamp((h - 1.7) / LEVEL, 0, 6.99), a = l | 0; c = mix(L[a], L[a + 1], l - a);
        c = mix(sand, c, smooth(0.9, 1.6, h)); if (l < 6) c = mix(c, rock, smooth(0.42, 0.8, sl));
        const n = Math.sin(x * 0.09 + Math.sin(z * 0.07) * 2) * Math.sin(z * 0.08 + Math.sin(x * 0.05) * 2); c = mix(c, [255, 246, 170], 0.07 + n * 0.07);
      }
      const k = (j * q + i) * 4; im.data[k] = c[0]; im.data[k + 1] = c[1]; im.data[k + 2] = c[2]; im.data[k + 3] = 255;
    }
    g0.putImageData(im, 0, 0);
    const cv = document.createElement('canvas'); cv.width = cv.height = size; const g = cv.getContext('2d'), s = size / w.W;
    g.imageSmoothingQuality = 'high'; g.drawImage(c0, 0, 0, size, size);
    // Teppichfasern
    const t = document.createElement('canvas'); t.width = t.height = 128; const tg = t.getContext('2d'), r = w.rnd;
    for (let i = 0; i < 1500; i++) { tg.fillStyle = r() < 0.5 ? 'rgba(255,255,220,.13)' : 'rgba(40,60,10,.12)'; tg.fillRect(r() * 128, r() * 128, 1.5, 2 + r() * 3); }
    g.fillStyle = g.createPattern(t, 'repeat'); g.fillRect(0, 0, size, size);
    const path = (rd) => { g.beginPath(); rd.pts.forEach((p, i) => i ? g.lineTo(p.x * s, p.z * s) : g.moveTo(p.x * s, p.z * s)); if (rd.closed) g.closePath(); g.stroke(); };
    g.lineJoin = g.lineCap = 'round';
    const pass = (col, wd) => { g.strokeStyle = col; g.lineWidth = wd * s; w.roads.forEach(path); };
    pass('#e9d9b0', 13.2); pass('#ffffff', 10.6); pass('#5c6068', 9.6);
    g.setLineDash([3.2 * s, 3.4 * s]); g.lineCap = 'butt'; pass('#ffe9a8', 0.5); g.setLineDash([]);
    w.roads.forEach((rd) => rd.pts.forEach((p, i) => { // Brücken mit Steinplatten
      if (!p.bridge) return; const b = rd.pts[Math.min(i + 1, rd.pts.length - 1)], a = rd.pts[Math.max(i - 1, 0)], an = Math.atan2(b.z - a.z, b.x - a.x);
      g.save(); g.translate(p.x * s, p.z * s); g.rotate(an);
      for (let k = 0; k < 3; k++) { g.fillStyle = ['#b9b2a5', '#c6bfb1', '#ada698'][(i + k) % 3]; g.fillRect((-1.9 + k * 1.3) * s, -6.6 * s, 1.18 * s, 13.2 * s); }
      g.restore();
    }));
    return cv;
  }
  window.World = { sampleMap, build, paint, rng, clamp, smooth, S };
})();
