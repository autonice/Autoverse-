/* AutoVerse Lieferfahrt – Gebäude. Stein, Ziegel, Fachwerk; Texturen werden beim Start gezeichnet.
   Alles gleichen Materials wird zu einem Netz zusammengefasst, damit das Handy wenig Zeichenaufrufe hat. */
(function () {
  'use strict';
  const T = window.THREE, rnd = window.World.rng(21);
  const tex = (s, fn) => { const c = document.createElement('canvas'); c.width = c.height = s; fn(c.getContext('2d'), s); const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; return t; };
  const grey = (v, a) => 'rgba(' + v + ',' + v + ',' + v + ',' + (a === undefined ? 1 : a) + ')';
  const grain = (g, s, n, a) => { for (let i = 0; i < n; i++) { g.fillStyle = grey(rnd() < 0.5 ? 0 : 255, a); g.fillRect(rnd() * s, rnd() * s, 1 + rnd() * 3, 1 + rnd() * 2); } };
  // Mauerwerk: Reihen mit versetzten Fugen, Lichtkante oben, Schatten unten
  const masonry = (rows, minW, maxW, mortar, tone) => (g, s) => {
    g.fillStyle = mortar; g.fillRect(0, 0, s, s); const h = s / rows;
    for (let r = 0; r < rows; r++) { let x = 0; const off = r % 2 ? minW * s * 0.5 : 0;
      while (x < s - 1) { let wd = (minW + rnd() * (maxW - minW)) * s; if (s - x - wd < minW * s * 0.6) wd = s - x; const c = tone();
        for (const ox of [0, -s]) { const X = x + off + ox, m = s / 170; g.fillStyle = 'rgb(' + c.join() + ')'; g.fillRect(X + m, r * h + m, wd - 2 * m, h - 2 * m); g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(X + m, r * h + m, wd - 2 * m, m * 1.4); g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(X + m, (r + 1) * h - m * 2.4, wd - 2 * m, m * 1.4); } x += wd; } }
    grain(g, s, 1400, 0.06);
  };
  const stone = tex(512, masonry(10, 0.12, 0.24, '#8b8579', () => { const v = 168 + rnd() * 52, w = rnd() * 14; return [v | 0, (v - w * 0.4) | 0, (v - 8 - w) | 0]; }));
  const brick = tex(512, masonry(20, 0.125, 0.125, '#cfc4b4', () => { const v = rnd() * 44; return [158 + v | 0, 78 + v * 0.7 | 0, 58 + v * 0.6 | 0]; }));
  const tiles = tex(256, (g, s) => { g.fillStyle = '#777'; g.fillRect(0, 0, s, s); const n = 8, h = s / n, wd = s / 8; for (let r = 0; r < n; r++) for (let i = -1; i < 9; i++) { const x = i * wd + (r % 2 ? wd / 2 : 0), v = 205 + rnd() * 50 | 0; g.fillStyle = grey(v); g.beginPath(); g.moveTo(x + 1, r * h); g.lineTo(x + wd - 1, r * h); g.lineTo(x + wd - 1, r * h + h * 0.6); g.quadraticCurveTo(x + wd / 2, r * h + h * 1.15, x + 1, r * h + h * 0.6); g.fill(); const q = g.createLinearGradient(0, r * h, 0, r * h + h); q.addColorStop(0, 'rgba(0,0,0,.38)'); q.addColorStop(0.35, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(x, r * h, wd, h); } });
  const plaster = tex(256, (g, s) => { g.fillStyle = '#f4f1ea'; g.fillRect(0, 0, s, s); grain(g, s, 2600, 0.03); });
  const wood = tex(256, (g, s) => { for (let i = 0; i < 6; i++) { const v = 200 + rnd() * 50 | 0, y = i * s / 6; g.fillStyle = grey(v); g.fillRect(0, y, s, s / 6); for (let k = 0; k < 9; k++) { g.fillStyle = 'rgba(40,20,0,.12)'; g.fillRect(0, y + rnd() * s / 6, s, 1); } g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(0, y, s, 2); } });
  const win = tex(128, (g, s) => { g.fillStyle = '#efe7d6'; g.fillRect(0, 0, s, s); const q = g.createLinearGradient(0, 0, s, s); q.addColorStop(0, '#a9d0e2'); q.addColorStop(0.5, '#4d7387'); q.addColorStop(1, '#2d4a5b'); g.fillStyle = q; g.fillRect(12, 12, s - 24, s - 24); g.fillStyle = '#efe7d6'; g.fillRect(s / 2 - 4, 12, 8, s - 24); g.fillRect(12, s * 0.42, s - 24, 7); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(12, 12, s - 24, 5); });
  const stripe = tex(64, (g, s) => { g.fillStyle = '#fff'; g.fillRect(0, 0, s, s); g.fillStyle = '#777'; g.fillRect(0, 0, s / 2, s); });
  const crate = tex(128, (g, s) => { g.drawImage(wood.image, 0, 0, s, s); g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(0, 0, s, 16); g.fillRect(0, s - 16, s, 16); g.fillRect(0, 0, 16, s); g.fillRect(s - 16, 0, 16, s); g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 16; g.beginPath(); g.moveTo(8, 8); g.lineTo(s - 8, s - 8); g.stroke(); g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 2; g.strokeRect(16, 16, s - 32, s - 32); g.strokeRect(1, 1, s - 2, s - 2); });
  const L = (map) => new T.MeshLambertMaterial({ map, vertexColors: true });
  const MAT = { stone: L(stone), brick: L(brick), tiles: L(tiles), plaster: L(plaster), wood: L(wood), win: L(win), stripe: L(stripe), plain: new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }), glow: new T.MeshBasicMaterial({ vertexColors: true }) };
  const SIZE = { stone: 7, brick: 5.5, tiles: 3.6, plaster: 5, wood: 3, stripe: 1.6 };

  const A = new T.Vector3(), N = new T.Vector3(), H = new T.Vector3(), Bi = new T.Vector3(), UP = new T.Vector3(0, 1, 0), col = new T.Color();
  /* Texturmaßstab in echten Einheiten: ebene Flächen über die Normale, Rundes über Umfang und Höhe */
  function scaleUV(g, s, round) {
    const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      if (round) { uv.setXY(i, uv.getX(i) * Math.max(1, Math.round(round[0] / s)), uv.getY(i) * round[1] / s); continue; }
      A.fromBufferAttribute(p, i); N.fromBufferAttribute(n, i);
      if (Math.abs(N.y) > 0.96) uv.setXY(i, A.x / s, A.z / s); else { H.crossVectors(UP, N).normalize(); Bi.crossVectors(N, H); uv.setXY(i, A.dot(H) / s, A.dot(Bi) / s); }
    }
  }
  function Builder(x, y, z, ry) {
    const base = new T.Matrix4().makeRotationY(ry || 0).setPosition(x, y, z), lists = {}, tmp = new T.Matrix4(), R = new T.Matrix4(), E = new T.Euler();
    const b = {
      solids: [],
      solid(lx, lz, r) { const v = new T.Vector3(lx, 0, lz).applyMatrix4(base); b.solids.push({ x: v.x, z: v.z, r }); }, // rund
      wall(lx, lz, hx, hz, a) { const v = new T.Vector3(lx, 0, lz).applyMatrix4(base); b.solids.push({ x: v.x, z: v.z, r: Math.max(hx, hz), hx, hz, ry: (ry || 0) + (a || 0) }); }, // eckig, halbe Maße
      geo(mat, g, c, px, py, pz, o) {
        o = o || {}; if (g.index) g = g.toNonIndexed(); if (SIZE[mat] && !o.uv) scaleUV(g, SIZE[mat], o.round);
        tmp.makeTranslation(px, py, pz).multiply(R.makeRotationFromEuler(E.set(o.rx || 0, o.ry || 0, o.rz || 0))); g.applyMatrix4(tmp).applyMatrix4(base); (lists[mat] = lists[mat] || []).push([g, c === undefined ? 0xffffff : c]); return b;
      },
      box(mat, c, px, py, pz, sx, sy, sz, o) { return b.geo(mat, new T.BoxGeometry(sx, sy, sz), c, px, py + sy / 2, pz, o); }, // py = Unterkante
      cyl(mat, c, px, py, pz, r1, r2, h, seg) { return b.geo(mat, new T.CylinderGeometry(r1, r2, h, seg || 16), c, px, py + h / 2, pz, { round: [Math.PI * (r1 + r2), h] }); },
      cone(mat, c, px, py, pz, r, h, seg, ry2) { return b.geo(mat, new T.ConeGeometry(r, h, seg || 16), c, px, py + h / 2, pz, { round: [Math.PI * 1.3 * r, Math.hypot(r, h)], ry: ry2 }); },
      gable(mat, c, px, py, pz, hw, hd, h, o) { const s = new T.Shape(); s.moveTo(-hw, 0); s.lineTo(hw, 0); s.lineTo(0, h); s.closePath(); return b.geo(mat, new T.ExtrudeGeometry(s, { depth: hd * 2, bevelEnabled: false }).translate(0, 0, -hd), c, px, py, pz, o); },
      window(px, py, pz, wd, h, o) { b.geo('win', new T.BoxGeometry(wd, h, 0.2), 0xffffff, px, py + h / 2, pz, o); return b; },
      arch(mat, c, px, py, pz, wd, h, d, o) { const s = new T.Shape(), r = wd / 2; s.moveTo(-r, 0); s.lineTo(r, 0); s.lineTo(r, h - r); s.absarc(0, h - r, r, 0, Math.PI, false); s.closePath(); return b.geo(mat, new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 8 }), c, px, py, pz, o); },
      done() {
        const grp = new T.Group();
        for (const m in lists) { let n = 0; for (const [g] of lists[m]) n += g.attributes.position.count; const P = new Float32Array(n * 3), NN = new Float32Array(n * 3), U = new Float32Array(n * 2), C = new Float32Array(n * 3); let k = 0;
          for (const [g, c] of lists[m]) { P.set(g.attributes.position.array, k * 3); NN.set(g.attributes.normal.array, k * 3); U.set(g.attributes.uv.array, k * 2); col.setHex(c); for (let i = 0; i < g.attributes.position.count; i++) C.set([col.r, col.g, col.b], (k + i) * 3); k += g.attributes.position.count; }
          const q = new T.BufferGeometry(); q.setAttribute('position', new T.BufferAttribute(P, 3)); q.setAttribute('normal', new T.BufferAttribute(NN, 3)); q.setAttribute('uv', new T.BufferAttribute(U, 2)); q.setAttribute('color', new T.BufferAttribute(C, 3));
          const mesh = new T.Mesh(q, MAT[m]); mesh.castShadow = mesh.receiveShadow = m !== 'glow'; grp.add(mesh); }
        return grp;
      }
    };
    return b;
  }

  /* ---------- Bausteine ---------- */
  const RED = 0xb4452f, SLATE = 0x5d6b7a, BROWN = 0x6b4326, DARK = 0x33281f;
  const merlons = (b, x0, z0, x1, z1, y, w) => { const l = Math.hypot(x1 - x0, z1 - z0), n = Math.max(2, Math.round(l / 1.9)), a = Math.atan2(-(z1 - z0), x1 - x0); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; b.box('stone', 0xf4efe6, x0 + (x1 - x0) * t, y, z0 + (z1 - z0) * t, 1.05, 1.15, w, { ry: a }); } };
  const flag = (b, x, y, z, c) => { b.cyl('plain', 0x4a3a2c, x, y, z, 0.09, 0.09, 3.2, 6); const s = new T.Shape(); s.moveTo(0, 0); s.lineTo(2.3, 0.6); s.lineTo(0, 1.3); s.closePath(); b.geo('plain', new T.ShapeGeometry(s), c, x, y + 1.8, z, { ry: 0.5 }); };
  const roundTower = (b, x, y, z, r, h, roof) => {
    b.cyl('stone', 0xffffff, x, y - 2, z, r, r * 1.12, h + 2, 16); b.cyl('stone', 0xe6e0d6, x, y + h, z, r * 1.2, r * 1.02, 0.9, 16);
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; b.box('stone', 0xf4efe6, x + Math.sin(a) * r * 1.08, y + h + 0.9, z + Math.cos(a) * r * 1.08, r * 0.42, 1, 0.5, { ry: a }); }
    for (const [a, q] of [[0.4, 0.35], [2.4, 0.6], [4.4, 0.5], [-0.4, 0.7]]) b.box('plain', 0x2a2623, x + Math.sin(a) * r * 1.02, y + h * q, z + Math.cos(a) * r * 1.02, 0.28, 1.5, 0.25, { ry: a });
    if (roof) { b.cyl('stone', 0xe6e0d6, x, y + h + 0.9, z, r * 0.8, r * 0.8, 1.2, 14); b.cone('tiles', roof, x, y + h + 1.9, z, r * 1.15, r * 1.9, 16); flag(b, x, y + h + 1.6 + r * 1.9, z, 0xd22f25); }
  };
  // Fachwerkhaus, Front zeigt nach +z
  const timber = (b, x, z, hw, hd, c, roof, ry) => {
    const s = Math.sin(ry || 0), k = Math.cos(ry || 0), at = (lx, lz) => [x + lx * k + lz * s, z - lx * s + lz * k], o = (r) => ({ ry: (ry || 0) + (r || 0) });
    b.box('stone', 0xffffff, x, -1.5, z, hw * 2 + 0.3, 2.3, hd * 2 + 0.3, o()); b.box('plaster', c, x, 0.8, z, hw * 2, 5.4, hd * 2, o());
    const bar = (lx, y, lz, sx, sy, sz) => { const [px, pz] = at(lx, lz); b.box('plain', BROWN, px, y, pz, sx, sy, sz, o()); };
    for (const f of [-1, 1]) { for (const yy of [0.8, 3.3, 5.9]) { bar(0, yy, f * hd, hw * 2 + 0.2, 0.32, 0.24); bar(f * hw, yy, 0, 0.24, 0.32, hd * 2 + 0.2); } for (let i = -2; i <= 2; i++) bar(i / 2 * hw, 0.8, f * hd, 0.3, 5.4, 0.22); for (const i of [-1, 0, 1]) bar(f * hw, 0.8, i * hd, 0.22, 5.4, 0.3); }
    for (const i of [-1.5, -0.5, 0.5, 1.5]) { const [px, pz] = at(i / 2 * hw, hd + 0.02); b.window(px, 3.95, pz, hw * 0.34, 1.45, o()); if (Math.abs(i) > 1) b.window(px, 1.35, pz, hw * 0.34, 1.45, o()); }
    { const [px, pz] = at(0, hd - 0.05); b.arch('wood', 0x8a5a33, px, 0.3, pz, 1.7, 2.7, 0.25, o()); }
    b.gable('plaster', c, x, 6.2, z, hw, hd - 0.05, hw * 0.9, o());
    const sl = Math.hypot(hw + 0.8, (hw + 0.8) * 0.9), an = Math.atan(0.9); for (const f of [-1, 1]) { const lx = f * (hw + 0.8) / 2, [px, pz] = at(lx, 0); b.geo('tiles', new T.BoxGeometry(sl + 0.1, 0.3, hd * 2 + 1.4), roof, px, 6.2 + hw * 0.9 - (hw + 0.8) * 0.45 + 0.15, pz, { ry: ry || 0, rz: -f * an, uv: false }); }
    { const [px, pz] = at(hw * 0.5, -hd * 0.4); b.box('brick', 0xffffff, px, 6.2 + hw * 0.3, pz, 0.9, hw * 0.75 + 0.6, 0.9, o()); }
  };
  const pitched = (b, x, y, z, hw, hd, h, roof, wall, wc) => { b.gable(wall, wc, x, y, z, hw, hd - 0.02, h); const sl = Math.hypot(hw + 0.7, h * (hw + 0.7) / hw), an = Math.atan2(h, hw); for (const f of [-1, 1]) b.geo('tiles', new T.BoxGeometry(sl, 0.3, hd * 2 + 1.2), roof, x + f * (hw + 0.7) / 2, y + h - h * (hw + 0.7) / hw / 2 + 0.16, z, { rz: -f * an }); };
  const awning = (b, x, y, z, wd, d, c) => b.geo('stripe', new T.BoxGeometry(wd, 0.14, d), c, x, y, z, { rx: 0.4 });
  const stall = (b, x, z, c, goods) => { for (const i of [-1, 1]) for (const j of [-1, 1]) b.cyl('plain', 0x7a5433, x + i * 1.7, 0, z + j * 1.1, 0.1, 0.1, j > 0 ? 2.7 : 3.2, 6); b.box('wood', 0xc08a55, x, 0, z, 3.4, 1.1, 1.8); awning(b, x, 3, z, 4.2, 3.2, c); for (let i = 0; i < 6; i++) b.geo('plain', new T.IcosahedronGeometry(0.3, 0), goods[i % goods.length], x - 1.3 + i * 0.52, 1.3, z + (i % 2 ? 0.4 : -0.2)); };
  const parasol = (b, x, z, c) => { b.cyl('plain', 0xeeeeee, x, 0, z, 0.08, 0.08, 3, 6); b.cone('stripe', c, x, 2.7, z, 1.9, 0.8, 10); };

  /* ---------- Stationen (Front +z zeigt zur Straße) ---------- */
  const PLACE = {
    castle(b) {
      const X = 9, Z = 8, H0 = 7;
      for (const [x0, z0, x1, z1] of [[-X, -Z, X, -Z], [-X, -Z, -X, Z], [X, -Z, X, Z], [-X, Z, -2.6, Z], [2.6, Z, X, Z]]) { const l = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(-(z1 - z0), x1 - x0); b.box('stone', 0xffffff, (x0 + x1) / 2, -2, (z0 + z1) / 2, l, H0 + 2, 1.5, { ry: a }); merlons(b, x0, z0, x1, z1, H0, 1.5); }
      for (const i of [-1, 1]) for (const j of [-1, 1]) roundTower(b, i * X, 0, j * Z, 2.5, i * j > 0 ? 12.5 : 11, RED);
      b.box('stone', 0xf2ece2, 0, -2, Z, 6.4, 11.6, 3); merlons(b, -3.2, Z + 1.3, 3.2, Z + 1.3, 9.6, 0.6); merlons(b, -3.2, Z - 1.3, 3.2, Z - 1.3, 9.6, 0.6);
      b.arch('plain', 0x1f1a17, 0, 0, Z + 1.35, 3.9, 5.1, 0.2); b.arch('wood', 0x7d4f2b, 0, 0, Z + 1.45, 3.3, 4.7, 0.2); for (const y of [1, 2.6]) b.box('plain', DARK, 0, y, Z + 1.7, 3.2, 0.25, 0.1); b.window(0, 6.4, Z + 1.5, 1.3, 1.8);
      b.box('stone', 0xffffff, 0, -2, -2.4, 8, 18, 7); b.box('stone', 0xe6e0d6, 0, 16, -2.4, 9, 0.9, 8); for (const j of [-6.2, 1.4]) merlons(b, -4.5, j, 4.5, j, 16.9, 0.6); for (const i of [-4.2, 4.2]) merlons(b, i, -6.4, i, 1.6, 16.9, 0.6);
      pitched(b, 0, 16.9, -2.4, 3.3, 2.6, 3.8, SLATE, 'stone', 0xffffff); for (const x of [-2, 2]) for (const y of [8.6, 12.4]) b.window(x, y, 1.12, 1.2, 1.9); flag(b, 0, 20.5, -2.4, 0xf2c14b); b.wall(0, 0, 9.7, 8.8); for (const i of [-1, 1]) for (const j of [-1, 1]) b.solid(i * X, j * Z, 2.7); b.wall(0, Z + 0.3, 3.3, 1.7);
    },
    market(b) {
      timber(b, -7, -3.4, 3.4, 3.4, 0xf6e6c4, RED, 0); timber(b, 1, -4.4, 3.2, 3.2, 0xdfe8ee, 0x7a4636, 0); timber(b, 8.6, -2.6, 3, 3.2, 0xf1c9a4, RED, -0.25);
      stall(b, -5, 3.6, 0xff6a55, [0xd8321f, 0xf2b632, 0x5fa83e]); stall(b, 6.4, 3.8, 0x6fb6ff, [0xf08a24, 0x5fa83e, 0xf5e08a]);
      b.cyl('stone', 0xffffff, 0.6, -0.8, 3.2, 1.9, 2, 1.6, 14); b.cyl('plain', 0x55b6d6, 0.6, 0.75, 3.2, 1.6, 1.6, 0.1, 14); b.cyl('stone', 0xffffff, 0.6, 0, 3.2, 0.3, 0.4, 2.6, 8); b.cyl('stone', 0xffffff, 0.6, 2.4, 3.2, 0.9, 0.4, 0.4, 10);
      b.wall(-7, -3.4, 3.5, 3.5); b.wall(1, -4.4, 3.3, 3.3); b.wall(8.6, -2.6, 3.1, 3.3, -0.25); b.wall(-5, 3.6, 1.8, 1.2); b.wall(6.4, 3.8, 1.8, 1.2); b.solid(0.6, 3.2, 2);
    },
    tower(b) {
      b.box('stone', 0xffffff, -2.6, -2, 0, 7.6, 5.4, 7); b.box('wood', 0x9a6a40, -2.6, 3.4, 0, 8, 2.6, 7.4); pitched(b, -2.6, 6, 0, 4, 3.8, 3, SLATE, 'wood', 0x9a6a40); for (const x of [-4.7, -0.6]) { b.window(x, 0.9, 3.55, 1.4, 1.5); b.window(x, 4, 3.75, 1.3, 1.3); } b.arch('wood', 0x6d4526, -2.65, 0, 3.45, 1.6, 2.6, 0.25); b.box('wood', 0xb07a45, -2.6, 3.2, 4.5, 8, 0.2, 1.6);
      roundTower(b, 4.4, 0, -0.5, 2.4, 12, SLATE); b.window(4.4, 7.5, 2.05, 1.1, 1.5); b.wall(-2.6, 0.4, 4, 4.3); b.solid(4.4, -0.5, 2.6);
    },
    light(b) {
      b.cyl('stone', 0xffffff, 0, -2, 0, 3.7, 4, 3.6, 18); [0xffffff, 0xd0402e, 0xffffff, 0xd0402e, 0xffffff].forEach((c, i) => b.cyl('plaster', c, 0, 1.6 + i * 3.4, 0, 2.7 - i * 0.24, 2.94 - i * 0.24, 3.4, 20));
      b.cyl('plain', 0x3a3f45, 0, 18.6, 0, 2.6, 2.2, 0.5, 18); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; b.cyl('plain', 0x3a3f45, Math.sin(a) * 2.45, 19, Math.cos(a) * 2.45, 0.05, 0.05, 1.1, 5); } b.geo('plain', new T.TorusGeometry(2.45, 0.06, 5, 24), 0x3a3f45, 0, 20.1, 0, { rx: Math.PI / 2 });
      b.cyl('glow', 0xfff0a0, 0, 19.1, 0, 1.2, 1.2, 2.3, 10); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; b.box('plain', 0x3a3f45, Math.sin(a) * 1.3, 19, Math.cos(a) * 1.3, 0.14, 2.5, 0.14); } b.cone('tiles', RED, 0, 21.4, 0, 1.9, 1.9, 16);
      for (const y of [5, 9.5, 14]) b.window(0, y, 2.72 - y * 0.055, 0.9, 1.4); b.arch('wood', 0x5a3a22, 0, 1.6, 2.7, 1.5, 2.4, 0.4);
      b.box('plaster', 0xffffff, 6.4, -1.5, -0.5, 5, 5, 4.6); pitched(b, 6.4, 3.5, -0.5, 2.5, 2.4, 2.2, RED, 'plaster', 0xffffff); b.window(5.3, 1, 1.85, 1.1, 1.3); b.window(7.5, 1, 1.85, 1.1, 1.3); b.solid(0, 0, 3.9); b.wall(6.4, -0.5, 2.5, 2.3);
    },
    crane(b) {
      b.box('brick', 0xffffff, -5.5, -2, -1.5, 10, 8.4, 7.5); pitched(b, -5.5, 6.4, -1.5, 5, 3.8, 3, SLATE, 'brick', 0xffffff); b.box('plain', 0x47606e, -5.5, 0, 2.3, 4, 4.2, 0.2); for (let i = 1; i < 7; i++) b.box('plain', 0x35495a, -5.5, i * 0.6, 2.42, 4, 0.08, 0.05); for (const x of [-9, -2]) { b.window(x, 3.4, 2.3, 1.6, 1.7); b.window(x, 0.9, 2.3, 1.6, 1.7); }
      const Y = 0xe3a71c; for (const i of [-1, 1]) for (const j of [-1, 1]) b.box('plain', Y, 5.5 + i * 1.6, -1, -1 + j * 1.6, 0.35, 14, 0.35); for (let k = 0; k < 6; k++) for (const j of [-1, 1]) { b.geo('plain', new T.BoxGeometry(0.16, 3.7, 0.16), Y, 5.5, 1.4 + k * 2.1, -1 + j * 1.6, { rz: k % 2 ? 0.95 : -0.95 }); b.geo('plain', new T.BoxGeometry(0.16, 3.7, 0.16), Y, 5.5 + j * 1.6, 1.4 + k * 2.1, -1, { rx: k % 2 ? 0.95 : -0.95 }); }
      b.box('plain', Y, 5.5, 13, 2, 1.2, 1, 17); b.box('plain', 0xeeeeee, 5.5, 11, -1, 2.6, 2, 2.6); b.window(5.5, 11.4, 0.35, 1.9, 1.3); b.box('plain', 0x6a6a6a, 5.5, 12.4, -6, 2.6, 1.8, 2.2); b.box('plain', 0x222222, 5.5, 7, 8, 0.1, 6, 0.1); b.box('plain', 0x2f6fae, 5.5, 5, 8, 4.4, 2.1, 2.1);
      [[0xb8402e, 9.6, 0, -2], [0x2f7d5b, 9.6, 2.3, -2], [0x2f6fae, 9.6, 0, 0.9]].forEach(([c, x, y, z]) => { b.box('plain', c, x, y, z, 2.3, 2.3, 5.4 - (z > 0 ? 2.4 : 0)); }); b.wall(-5.5, -1.5, 5, 3.8); b.wall(5.5, -1, 1.9, 1.9); b.wall(9.6, -0.6, 1.2, 4.1);
    },
    bank(b) {
      for (let i = 0; i < 3; i++) b.box('stone', 0xffffff, 0, -1.6 + i * 0.4, 0.6 - i * 0.5, 15 - i, 2, 12 - i); b.box('stone', 0xf6f1e6, 0, 1.2, -1.6, 12, 6.4, 7);
      for (let i = 0; i < 6; i++) { const x = -5.5 + i * 2.2; b.cyl('plaster', 0xffffff, x, 1.2, 3.6, 0.5, 0.58, 5.8, 14); b.box('plaster', 0xe9e2d2, x, 6.8, 3.6, 1.4, 0.45, 1.4); b.box('plaster', 0xe9e2d2, x, 1.1, 3.6, 1.4, 0.35, 1.4); }
      b.box('plaster', 0xf3ecdc, 0, 7.2, 1, 13.4, 1.1, 7.4); b.gable('plaster', 0xf3ecdc, 0, 8.3, 1, 6.7, 3.7, 2.6); for (const f of [-1, 1]) b.geo('tiles', new T.BoxGeometry(7.6, 0.3, 8), SLATE, f * 3.5, 9.75, 1, { rz: -f * 0.37 });
      b.geo('plain', new T.CylinderGeometry(0.95, 0.95, 0.25, 20), 0xe0ab2c, 0, 9.3, 4.75, { rx: Math.PI / 2 }); b.arch('wood', 0x6d4526, 0, 1.2, 1.9, 2.2, 3.9, 0.25); for (const x of [-3.7, 3.7]) b.window(x, 2.8, 1.95, 1.5, 2.6); b.wall(0, 0.6, 7.5, 6);
    },
    dealer(b) {
      b.box('plain', 0xcfd3d6, 0, -1.8, 0.5, 17, 2, 12); b.box('plaster', 0xffffff, 0, 0.2, -3, 14, 5, 5); b.box('plain', 0xf4f4f2, 0, 5.2, -1, 15.4, 0.8, 9.8); b.box('plain', 0xc7372a, 0, 5.35, 3.95, 15.5, 0.5, 0.1);
      for (let i = 0; i < 4; i++) b.box('win', 0xffffff, -5.25 + i * 3.5, 0.2, 2.6, 3.4, 5, 0.2); for (const x of [-7, 7]) { b.box('win', 0xffffff, x, 0.2, 1, 3.4, 5, 0.2, { ry: Math.PI / 2 }); b.cyl('plain', 0xdddddd, x, 0.2, 3.3, 0.2, 0.2, 5, 8); }
      for (const [x, c] of [[-5, 0x2a6fb0], [0, 0xf2b632], [5, 0x3f9b4f]]) { b.box('plain', c, x, 0.75, 4.9, 1.8, 0.7, 3.6); b.box('plain', 0x33434e, x, 1.45, 4.7, 1.6, 0.65, 1.9); b.box('plain', c, x, 2.1, 4.7, 1.55, 0.12, 1.7); for (const i of [-1, 1]) for (const j of [-1, 1]) b.geo('plain', new T.CylinderGeometry(0.42, 0.42, 0.3, 10), 0x29292c, x + i * 0.85, 0.65, 4.9 + j * 1.1, { rz: Math.PI / 2 }); }
      b.wall(0, 0.5, 8.5, 6);
    },
    garage(b) {
      b.box('brick', 0xffffff, 0, -2, -1, 13, 7.6, 8); b.box('plain', 0xe9e4da, 0, 5.6, -1, 13.6, 0.7, 8.6); for (const x of [-3.7, 1]) { b.box('plain', 0xd9dde0, x, 0, 3.05, 3.9, 4, 0.2); for (let i = 1; i < 8; i++) b.box('plain', 0xa8b0b6, x, i * 0.5, 3.16, 3.9, 0.07, 0.05); } b.box('wood', 0x3d6d8e, 4.9, 0, 3.05, 1.5, 2.9, 0.2); b.box('plain', 0xc7372a, -1.3, 4.5, 3.2, 9, 1.4, 0.3); b.box('plain', 0xffffff, -1.3, 5, 3.4, 6.5, 0.35, 0.05);
      for (const [x, z, n] of [[7.6, 2, 4], [7.8, 0.4, 3], [-7.6, 2.4, 3]]) for (let i = 0; i < n; i++) b.geo('plain', new T.TorusGeometry(0.62, 0.28, 7, 14), 0x29292c, x, 0.3 + i * 0.55, z, { rx: Math.PI / 2 }); b.cyl('plain', 0x4d8a4a, -8.2, 0, 0.6, 0.6, 0.6, 1.6, 12); b.wall(0, -1, 6.6, 4.2); b.wall(7.7, 1.2, 0.9, 1.7); b.wall(-7.8, 1.5, 0.9, 1.7);
    },
    beach(b) {
      b.box('wood', 0xe9dcc0, 0, -1.4, -1, 8, 1.8, 7); b.box('wood', 0x5fb0b7, 0, 0.4, -1.6, 6.6, 3.8, 4.4); b.box('plain', 0x2f3e44, 0, 1.6, 0.62, 4.6, 1.8, 0.1); b.box('wood', 0xf3ead6, 0, 1.4, 1, 5, 0.25, 0.9); awning(b, 0, 3.9, 1.6, 7, 2.4, 0xff6a55); pitched(b, 0, 4.2, -1.6, 3.3, 2.4, 1.7, 0xc9a15c, 'wood', 0x5fb0b7);
      parasol(b, -6.6, 1.8, 0xffcf40); parasol(b, 6.8, 1.4, 0x5fb4ff); for (const x of [-6.6, 6.8]) { b.box('wood', 0xf3ead6, x - 0.9, 0, 2.2, 0.8, 0.45, 2.2); b.box('wood', 0xf3ead6, x + 0.9, 0, 2.2, 0.8, 0.45, 2.2); } b.wall(0, -1, 4, 3.5); for (const x of [-6.6, 6.7]) b.wall(x, 2.1, 1.3, 1.2);
    }
  };

  /* ---------- Shops ---------- */
  const signTex = (name, bg) => { const c = document.createElement('canvas'); c.width = 512; c.height = 96; const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, 512, 96); g.strokeStyle = '#fff'; g.lineWidth = 6; g.strokeRect(6, 6, 500, 84); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; let s = 58; do { g.font = '600 ' + s + 'px Fredoka, "Arial Rounded MT Bold", sans-serif'; s -= 4; } while (g.measureText(name).width > 470 && s > 20); g.fillText(name, 256, 51); return new T.CanvasTexture(c); };
  const hexc = (n) => '#' + n.toString(16).padStart(6, '0');
  function shop(p, type, name, lvl) { // p: {bx, by, bz, ry}
    const b = Builder(p.bx, p.by, p.bz, p.ry), H1 = 3.9, up = lvl > 1 ? 3 : 0;
    b.box('stone', 0xffffff, 0, -2, 0, 9.4, 2.3, 7.4); b.box(type.wall, type.tint, 0, 0.3, 0, 9, H1 + up, 7);
    b.box('win', 0xffffff, -2.2, 0.8, 3.52, 3.4, 2.3, 0.14); b.box('win', 0xffffff, 2.4, 0.8, 3.52, 3, 2.3, 0.14); b.box('wood', type.color, 0.25, 0.3, 3.55, 1.3, 2.7, 0.16); awning(b, 0, 3.35, 4.3, 9.2, 1.9, type.stripe);
    for (const f of [-1, 1]) b.window(f * 4.52, 1.2, 0, 1.6, 1.8, { ry: Math.PI / 2 });
    if (up) { b.box('plain', 0xf3ead6, 0, H1 + 1.15, 0, 9.3, 0.25, 7.3); for (const x of [-3, 0, 3]) b.window(x, H1 + 1.75, 3.52, 1.4, 1.4); }
    const top = 0.3 + H1 + up; if (lvl > 2) { b.gable(type.wall, type.tint, 0, top, 0, 4.5, 3.4, 3); }
    if (lvl > 2) { pitched(b, 0, top, 0, 4.5, 3.5, 3, type.color, type.wall, type.tint); b.window(0, top + 0.5, 3.5, 1.4, 1.4); flag(b, 0, top + 2.8, 0, type.color); } else { b.box('plain', 0xf3ead6, 0, top, 0, 9.5, 0.5, 7.5); b.box('plain', 0x8d8f90, 2.6, top + 0.5, -1.4, 1.6, 1, 1.6); }
    for (const x of [-4.1, 4.1]) { b.cyl('plain', 0xb5623c, x, 0, 4.7, 0.5, 0.36, 0.8, 9); b.geo('plain', new T.IcosahedronGeometry(0.75, 1), 0x4a9a4a, x, 1.3, 4.7); }
    if (type.id === 'toy') { b.geo('plain', new T.IcosahedronGeometry(1, 2), 0xf2b632, -3, top + 1.4, 2); b.box('plain', 0x3d8fd1, -1, top + 0.5, 2.2, 1.3, 1.3, 1.3); } else if (type.id === 'parts') b.geo('plain', new T.TorusGeometry(1, 0.42, 9, 20), 0x29292c, -2.8, top + 1.8, 2.4); else { b.geo('plain', new T.TorusGeometry(0.9, 0.36, 8, 16, 4.6), 0xc98a45, -2.8, top + 1.6, 2.4, { rz: 1 }); }
    const g = b.done(), m = new T.Mesh(new T.PlaneGeometry(7.4, 1.35), new T.MeshBasicMaterial({ map: signTex(name, hexc(type.color)), side: T.DoubleSide })); const v = new T.Vector3(0, up ? 4.42 : 4.3, up ? 3.68 : 3.86).applyMatrix4(new T.Matrix4().makeRotationY(p.ry)); m.position.set(p.bx + v.x, p.by + v.y, p.bz + v.z); m.rotation.y = p.ry; g.add(m); return g;
  }
  function plot(p) {
    const b = Builder(p.bx, p.by, p.bz, p.ry); b.box('plain', 0xcdb487, 0, -0.42, 0, 9.6, 0.5, 8); return b.done(); } // Zaun und Schild stehen einzeln, damit man sie umfahren kann
  function plotSign(p) {
    const k = Math.cos(p.ry), q = Math.sin(p.ry), x = p.bx + q * 3, z = p.bz + k * 3, b = Builder(x, p.by, z, p.ry); for (const f of [-1.9, 1.9]) b.box('wood', 0x7a5433, f, 0, 0, 0.25, 3, 0.25);
    const g = b.done(), m = new T.Mesh(new T.PlaneGeometry(5.6, 1.5), new T.MeshBasicMaterial({ map: signTex('Bauplatz frei', '#2f7d5b'), side: T.DoubleSide })); m.position.set(x + q * 0.2, p.by + 2.8, z + k * 0.2); m.rotation.y = p.ry; g.add(m); g.userData = { x, y: p.by, z, ry: p.ry, hw: 2.1 }; return g;
  }
  /* Schild an der Straße, damit man die Gebäude erkennt */
  function sign(p, y, text, color) {
    const ry = Math.atan2(p.x - p.bx, p.z - p.bz), d = Math.hypot(p.x - p.bx, p.z - p.bz) - 8.2, s = Math.sin(ry), k = Math.cos(ry), lx = 9.5, x = p.bx + s * d + k * lx, z = p.bz + k * d - s * lx, b = Builder(x, y(x, z), z, ry);
    for (const f of [-2.6, 2.6]) b.box('wood', 0x8a6340, f, -1, 0, 0.35, 5.4, 0.35); const g = b.done(), m = new T.Mesh(new T.PlaneGeometry(6.8, 1.55), new T.MeshBasicMaterial({ map: signTex(text, color), side: T.DoubleSide })); m.position.set(x + s * 0.25, y(x, z) + 3.6, z + k * 0.25); m.rotation.y = ry; g.add(m); g.userData = { x, y: y(x, z), z, ry, hw: 2.9 }; return g;
  }
  window.Buildings = { Builder, PLACE, shop, plot, plotSign, sign, crate, merge: (parts) => { const b = Builder(0, 0, 0, 0); parts.forEach((q) => b.geo('plain', q[0], q[1], 0, 0, 0)); return b.done().children[0].geometry; } };
})();
