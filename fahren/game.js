/* AutoVerse Lieferfahrt – Fahren, Aufträge, Anzeige. Eigener Spielstand, greift nie auf AutoVerse-Daten zu. */
(function () {
  'use strict';
  const $ = (i) => document.getElementById(i), T3 = window.THREE, WD = window.World, { clamp } = WD;
  let AVD = null, AV = null; try { AV = window.parent !== window && window.parent.AutoVerse || null; AVD = AV && AV.Drive; } catch (e) { /* fremde Seite */ }
  if (!AVD && location.pathname.includes('/fahren/')) { location.replace('../#drive'); return; } // immer innerhalb von AutoVerse
  const SAVE = 'av-lieferfahrt-1';
  const SH = window.Shops, NET = window.Net; let saveKey = SAVE, raw = null; try { raw = JSON.parse(localStorage.getItem(SAVE)); } catch (e) { /* privat */ }
  let acctT = 0, acctLast = '';
  const store = () => { save.ts = Date.now(); try { localStorage.setItem(saveKey, JSON.stringify(save)); } catch (e) { /* privat */ } };
  const syncAcct = () => { const j = JSON.stringify(save.shops); if (!NET.online || j === acctLast) return; acctLast = j; acctT = 0; NET.saveAcct(Object.assign({}, save, { owed: null })); };
  const pref = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } };
  const euro = (n) => Math.round(n).toLocaleString('de-DE') + '\u00a0€';

  let rend;
  try { rend = new T3.WebGLRenderer({ canvas: $('c'), antialias: true, powerPreference: 'high-performance' }); }
  catch (e) { $('bstart').textContent = '3D geht hier nicht'; return; }

  /* ---------- Szene ---------- */
  const w = WD.build(WD.sampleMap()), save = SH.load(raw, 12), scene = new T3.Scene(), SKY = 0x9fd8ec;
  scene.background = new T3.Color(SKY); scene.fog = new T3.Fog(SKY, 150, 430);
  const cam = new T3.PerspectiveCamera(62, 1, 0.5, 700);
  scene.add(new T3.HemisphereLight(0xeaf6ff, 0xb99a70, 0.62));
  const sun = new T3.DirectionalLight(0xfff0cf, 0.72), SUN = new T3.Vector3(-34, 52, -22);
  sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.25;
  Object.assign(sun.shadow.camera, { left: -48, right: 48, top: 48, bottom: -48, near: 5, far: 150 });
  scene.add(sun, sun.target); rend.shadowMap.enabled = true; rend.shadowMap.type = T3.PCFShadowMap;
  const lam = (c, o) => new T3.MeshLambertMaterial(Object.assign({ color: c }, o));

  const groundCv = WD.paint(w, 3072);
  {
    const g = new T3.PlaneGeometry(w.W, w.W, w.N - 1, w.N - 1); g.rotateX(-Math.PI / 2); g.translate(w.W / 2, 0, w.W / 2);
    const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, w.H[i]); g.computeVertexNormals();
    const t = new T3.CanvasTexture(groundCv); t.anisotropy = 8;
    const m = new T3.Mesh(g, new T3.MeshLambertMaterial({ map: t })); m.receiveShadow = true; scene.add(m);
    const wc = document.createElement('canvas'); wc.width = wc.height = 128; const x = wc.getContext('2d'); x.fillStyle = '#35a9cc'; x.fillRect(0, 0, 128, 128); x.strokeStyle = 'rgba(255,255,255,.22)'; x.lineWidth = 3; x.lineCap = 'round';
    for (const [a, b] of [[12, 20], [70, 44], [30, 78], [88, 104]]) { x.beginPath(); x.moveTo(a, b); x.quadraticCurveTo(a + 9, b - 8, a + 18, b); x.quadraticCurveTo(a + 27, b + 8, a + 34, b); x.stroke(); }
    const wt = new T3.CanvasTexture(wc); wt.wrapS = wt.wrapT = T3.RepeatWrapping; wt.repeat.set(60, 60);
    const sea = new T3.Mesh(new T3.PlaneGeometry(1500, 1500), new T3.MeshBasicMaterial({ map: wt, transparent: true, opacity: 0.8 })); sea.rotation.x = -Math.PI / 2; sea.position.set(w.W / 2, 0, w.W / 2); scene.add(sea);
    const bed = new T3.Mesh(new T3.PlaneGeometry(1500, 1500), new T3.MeshBasicMaterial({ color: 0x3a96aa })); bed.rotation.x = -Math.PI / 2; bed.position.set(w.W / 2, -5.2, w.W / 2); scene.add(bed);
    scene.userData.sea = wt;
  }

  /* ---------- Gebäude ---------- */
  const BD = window.Buildings, rnd = w.rnd, solids = []; // rund {x, z, r} oder eckig {x, z, hx, hz, ry}
  /* Schilder kippen um, wenn man sie schnell genug trifft */
  const signs = [], standSign = (g) => { const u = g.userData, pv = new T3.Group(); pv.position.set(u.x, u.y, u.z); g.position.set(-u.x, -u.y, -u.z); pv.add(g); scene.add(pv); const o = { x: u.x, z: u.z, y: u.y, ax: u.x - Math.cos(u.ry) * u.hw, az: u.z + Math.sin(u.ry) * u.hw, bx: u.x + Math.cos(u.ry) * u.hw, bz: u.z - Math.sin(u.ry) * u.hw, pv, dir: new T3.Vector3(1, 0, 0), f: 0, t: 0, down: false, off: false }; signs.push(o); return o; };
  const M = new T3.Matrix4(), Q = new T3.Quaternion(), V = new T3.Vector3(), V2 = new T3.Vector3(), E = new T3.Euler(), ONE = new T3.Vector3(1, 1, 1), UP = new T3.Vector3(0, 1, 0);
  const add = (geo, col, x, y, z, ry) => { const m = new T3.Mesh(geo, lam(col)); m.position.set(x, y, z); if (ry) m.rotation.y = ry; m.castShadow = true; scene.add(m); return m; };
  for (const p of w.places) { const b = BD.Builder(p.bx, w.at(p.bx, p.bz), p.bz, Math.atan2(p.x - p.bx, p.z - p.bz)); BD.PLACE[p.kind](b); scene.add(b.done()); solids.push(...b.solids); standSign(BD.sign(p, w.at, p.name, p.menu ? '#1d5588' : '#6b4326')); }
  { const b = BD.Builder(0, 0, 0, 0); // steinerne Brückenbrüstung
    for (const rd of w.roads) rd.pts.forEach((p) => { if (!p.bridge) return; const l = Math.hypot(p.dx, p.dz), nx = p.dz / l, nz = -p.dx / l, a = Math.atan2(p.dx, p.dz); for (const s of [-1, 1]) { b.box('stone', 0xf4efe6, p.x + nx * 6.5 * s, p.y - 1.5, p.z + nz * 6.5 * s, 0.8, 2.7, 3.9, { ry: a }); b.box('stone', 0xd9d2c6, p.x + nx * 6.5 * s, p.y + 1.2, p.z + nz * 6.5 * s, 1.1, 0.25, 3.9, { ry: a }); } });
    scene.add(b.done()); }
  const inst = (n, geo, mat) => { const m = new T3.InstancedMesh(geo, mat, n); m.castShadow = true; m.frustumCulled = false; scene.add(m); return m; };
  const col = new T3.Color();

  /* Eigene Shops und freie Bauplätze */
  const shopM = [], shopAt = (i) => save.shops.find((q) => q.plot === i);
  const rival = (i) => { const o = NET.online && !shopAt(i) ? NET.plots[i] : null; return o && o.o !== NET.pid && SH.TYPES.some((t) => t.id === o.t) ? { type: o.t, name: SH.cleanName(o.n, SH.TYPES[0]), lvl: clamp(o.l | 0, 1, 3), owner: (NET.players.find((p) => p.id === o.o) || { name: 'jemand' }).name } : null; };
  const drawPlot = (i) => { const p = w.plots[i], q = shopAt(i) || rival(i); if (shopM[i]) { scene.remove(shopM[i]); shopM[i].traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material.isMeshBasicMaterial && o.material.map) { o.material.map.dispose(); o.material.dispose(); } }); } shopM[i] = q ? BD.shop(p, SH.type(q), q.name, q.lvl) : BD.plot(p); scene.add(shopM[i]);
    p.solid = p.solid || (solids.push({ x: p.bx, z: p.bz, r: 5, hx: 4.8, hz: 3.8, ry: p.ry }), solids[solids.length - 1]); p.solid.off = !q; p.sig = sigOf(i); if (p.fence) fenceOn(p, !q); };
  const sigOf = (i) => { const q = shopAt(i) || rival(i); return q ? [q.type, q.name, q.lvl].join('|') : ''; };
  w.plots.forEach((p, i) => { p.y = w.at(p.x, p.z); drawPlot(i); });
  /* Zäune um freie Bauplätze: Felder aus Latte und Pfosten, die bei Tempo auseinanderfliegen */
  const bits = [], fences = [], SC = new T3.Vector3();
  for (const p of w.plots) { const k = Math.cos(p.ry), q = Math.sin(p.ry), W = (x, z) => [p.bx + x * k + z * q, p.bz - x * q + z * k]; p.fence = [];
    for (const [x0, z0, x1, z1, last] of [[-4.8, -4, -4.8, 0], [-4.8, 0, -4.8, 4, 1], [4.8, -4, 4.8, 0], [4.8, 0, 4.8, 4, 1], [-4.8, -4, 0, -4], [4.8, -4, 0, -4, 1]]) {
      const [ax, az] = W(x0, z0), [bx, bz] = W(x1, z1), l = Math.hypot(bx - ax, bz - az), ry = Math.atan2(bx - ax, bz - az), f = { ax, az, bx, bz, x: (ax + bx) / 2, z: (az + bz) / 2, y: p.by, down: false, off: !!shopAt(w.plots.indexOf(p)), t: 0, bits: [] };
      const bit = (x, y, z, sx, sy, sz, c1) => { const o = { hp: new T3.Vector3(x, y, z), hq: new T3.Quaternion().setFromAxisAngle(UP, ry), s: new T3.Vector3(sx, sy, sz), p: new T3.Vector3(), q: new T3.Quaternion(), v: new T3.Vector3(), a: new T3.Vector3(), c: c1, i: bits.length }; bits.push(o); f.bits.push(o); };
      bit(f.x, p.by + 0.85, f.z, 0.14, 0.3, l * 0.5, 0xe3bd86); bit(ax + (bx - ax) * 0.25, p.by + 0.45, az + (bz - az) * 0.25, 0.12, 0.24, l * 0.5, 0xd9ae74); bit(ax + (bx - ax) * 0.75, p.by + 0.45, az + (bz - az) * 0.75, 0.12, 0.24, l * 0.5, 0xd9ae74); bit(ax + (bx - ax) * 0.125, p.by + 0.85, az + (bz - az) * 0.125, 0.13, 0.28, l * 0.25, 0xe3bd86); bit(ax + (bx - ax) * 0.875, p.by + 0.85, az + (bz - az) * 0.875, 0.13, 0.28, l * 0.25, 0xe3bd86); bit(ax, p.by + 0.5, az, 0.32, 1.4, 0.32, 0xc99a62); if (last) bit(bx, p.by + 0.5, bz, 0.32, 1.4, 0.32, 0xc99a62); fences.push(f); p.fence.push(f); }
    p.board = standSign(BD.plotSign(p)); }
  const bitM = new T3.InstancedMesh(new T3.BoxGeometry(1, 1, 1), lam(0xffffff), bits.length); bitM.castShadow = true; bitM.frustumCulled = false; scene.add(bitM); bits.forEach((o) => bitM.setColorAt(o.i, new T3.Color(o.c)));
  const putBit = (o, hide) => { bitM.setMatrixAt(o.i, M.compose(o.p, o.q, hide ? SC.set(0, 0, 0) : o.s)); bitM.instanceMatrix.needsUpdate = true; };
  const setFence = (f) => { f.down = false; f.t = 0; for (const o of f.bits) { o.p.copy(o.hp); o.q.copy(o.hq); o.live = false; putBit(o, f.off); } };
  const setSign = (o) => { o.f = o.t = 0; o.down = false; o.pv.quaternion.identity(); o.pv.visible = !o.off; };
  const fenceOn = (p, on) => { for (const f of p.fence) { f.off = !on; setFence(f); } p.board.off = !on; setSign(p.board); };
  w.plots.forEach((p, i) => fenceOn(p, !shopAt(i) && !rival(i)));

  /* Umfahrbare Kistenstapel an der Straße */
  const towers = [], planks = [], PER = 9;
  const nearPlace = (x, z, r) => w.places.some((p) => Math.hypot(p.x - x, p.z - z) < r || Math.hypot(p.bx - x, p.bz - z) < r) || w.plots.some((p) => Math.hypot(p.x - x, p.z - z) < 11 || Math.hypot(p.bx - x, p.bz - z) < 12);
  const side = (rd, i, off) => { const n = rd.pts.length, a = rd.pts[i], b = rd.pts[(i + 1) % n], d = Math.hypot(b.x - a.x, b.z - a.z) || 1, dx = (b.x - a.x) / d, dz = (b.z - a.z) / d; return { x: a.x + dz * off, z: a.z - dx * off, h: Math.atan2(dx, dz), y: a.y, bridge: a.bridge }; };
  for (const rd of w.roads.slice(0, 4)) for (let i = 9; i < rd.pts.length - 6; i += 19) { const s = side(rd, i, rnd() < 0.5 ? 5.6 : -5.6); if (s.bridge || nearPlace(s.x, s.z, 24)) continue; towers.push({ x: s.x, z: s.z, down: false, t: 0 }); }
  towers.forEach((t) => { for (let i = 0; i < PER; i++) planks.push({ t, i, p: new T3.Vector3(), q: new T3.Quaternion(), v: new T3.Vector3(), a: new T3.Vector3() }); });
  const plankM = inst(Math.max(1, planks.length), new T3.BoxGeometry(1.6, 1.6, 1.6), lam(0xffffff, { map: BD.crate }));
  const setTower = (t) => { t.down = false; const y = w.at(t.x, t.z); for (const k of planks) if (k.t === t) { const l = k.i >> 2, e = l < 2 ? 0.85 : 0; k.p.set(t.x + (k.i & 1 ? e : -e), y + 0.8 + l * 1.6, t.z + (k.i & 2 ? e : -e)); k.q.setFromAxisAngle(UP, (k.i * 7 % 5 - 2) * 0.05); k.live = false; putPlank(k); } };
  const putPlank = (k) => { plankM.setMatrixAt(planks.indexOf(k), M.compose(k.p, k.q, ONE)); plankM.instanceMatrix.needsUpdate = true; };
  planks.forEach((k, i) => plankM.setColorAt(i, col.setHex([0xd9a566, 0xc78f52, 0xe2b77c, 0xb98048][i % 4]))); towers.forEach(setTower);

  /* Spielzeugbäume, fallen beim Anfahren um */
  const trees = [];
  for (let k = 0; k < 2600 && trees.length < 190; k++) { const x = rnd() * w.W, z = rnd() * w.W, y = w.at(x, z); if (y < 1.9 || y > 15 || w.roadDist(x, z) < 10 || nearPlace(x, z, 15) || trees.some((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < 40)) continue; trees.push({ x, z, y, s: 0.8 + rnd() * 0.6, f: 0, ax: new T3.Vector3(1, 0, 0) }); }
  const trunk = inst(trees.length, new T3.CylinderGeometry(0.4, 0.5, 2, 7).translate(0, 1, 0), lam(0xb07a45)), crown = inst(trees.length, BD.merge([[new T3.ConeGeometry(2.5, 3.2, 9).translate(0, 3, 0), 0xc4d0c4], [new T3.ConeGeometry(2, 3, 9).translate(0, 4.7, 0), 0xe2eae2], [new T3.ConeGeometry(1.35, 2.7, 9).translate(0, 6.4, 0), 0xffffff]]), lam(0xffffff, { vertexColors: true }));
  const putTree = (t, i) => { Q.setFromAxisAngle(t.ax, t.f * 1.45); M.compose(V.set(t.x, t.y - 0.1, t.z), Q, V2.set(t.s, t.s, t.s)); trunk.setMatrixAt(i, M); crown.setMatrixAt(i, M); trunk.instanceMatrix.needsUpdate = crown.instanceMatrix.needsUpdate = true; };
  trees.forEach((t, i) => { putTree(t, i); crown.setColorAt(i, col.setHex([0x3f9b4f, 0x57ad4a, 0x2f8a56][i % 3])); });

  /* Sprungschanzen auf der rechten Spur */
  const ramps = [], RL = 11, RB = 8, RW = 2.7, RH = 2.5; // Anlauf, Rückseite, halbe Breite, Höhe
  for (const [r, f] of [[0, 0.12], [0, 0.52], [0, 0.86], [1, 0.3]]) { const rd = w.roads[r], s = side(rd, (rd.pts.length * f) | 0, -2.5); // in Fahrtrichtung rechts
    if (s.bridge || nearPlace(s.x, s.z, 18)) continue;
    const y = w.at(s.x, s.z); ramps.push({ x: s.x, z: s.z, s: Math.sin(s.h), c: Math.cos(s.h) });
    const sh = new T3.Shape(); sh.moveTo(0, -1); sh.lineTo(RL + RB, -1); sh.lineTo(RL + RB, 0); sh.lineTo(RL, RH); sh.lineTo(0, 0); sh.closePath();
    const g = new T3.ExtrudeGeometry(sh, { depth: RW * 2, bevelEnabled: false }); g.translate(0, 0, -RW); g.rotateY(-Math.PI / 2);
    const m = add(g, 0xe9b04a, s.x, y + 0.05, s.z, s.h); m.receiveShadow = true;
    for (let k = 0; k < 3; k++) { const st = new T3.Mesh(new T3.BoxGeometry(RW * 1.6, 0.06, 0.9), lam(0xd8432f)); st.position.set(0, (2.5 + k * 3) / RL * RH + 0.05, 2.5 + k * 3); st.rotation.x = -Math.atan(RH / RL); m.add(st); } }
  const onRamp = (r, x, z) => { const dx = x - r.x, dz = z - r.z, u = dx * r.s + dz * r.c, v = dx * r.c - dz * r.s; return u > 0 && u < RL + RB && Math.abs(v) < RW ? { v, y: w.at(r.x, r.z) + (u < RL ? u / RL : (RL + RB - u) / RB) * RH } : null; };
  const ground = (x, z) => { let y = w.at(x, z); for (const r of ramps) { const q = onRamp(r, x, z); if (q) y = Math.max(y, q.y); } return y; };

  const fling = (k, vx, vz, up) => { const r = 0.45 + Math.random() * 0.7; k.live = true; k.v.set(vx * r + (Math.random() - 0.5) * 9, up + Math.random() * 7, vz * r + (Math.random() - 0.5) * 9); k.a.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(18); };
  const breakFence = (f, vx, vz) => { f.down = true; f.t = 0; f.bits.forEach((o) => fling(o, vx, vz, 2)); };
  const breakTower = (t, vx, vz) => { t.down = true; t.t = 0; for (const k of planks) if (k.t === t) fling(k, vx * 1.2, vz * 1.2, 3); };
  const fellTree = (t, vx, vz) => { const sp = Math.hypot(vx, vz) || 1; t.hit = true; t.t = 0; t.ax.set(vz / sp, 0, -vx / sp); };
  const fellSign = (o, vx, vz) => { const sp = Math.hypot(vx, vz) || 1; o.down = true; o.t = 0; o.dir.set(vz / sp, 0, -vx / sp); };
  const segD = (o, x, z) => { const ex = o.bx - o.ax, ez = o.bz - o.az, t = clamp(((x - o.ax) * ex + (z - o.az) * ez) / (ex * ex + ez * ez), 0, 1); segP[0] = o.ax + ex * t; segP[1] = o.az + ez * t; return Math.hypot(x - segP[0], z - segP[1]); }, segP = [0, 0];
  /* Was ein fremdes Auto umfährt, fällt hier auch um */
  const plough = (x, z, y, vx, vz) => { if (Math.hypot(vx, vz) < 6) return; for (const t of towers) if (!t.down && (t.x - x) ** 2 + (t.z - z) ** 2 < 9) breakTower(t, vx, vz); for (const t of trees) if (!t.hit && (t.x - x) ** 2 + (t.z - z) ** 2 < 4) fellTree(t, vx, vz); for (const f of fences) if (!f.down && !f.off && y < f.y + 1.4 && (f.x - x) ** 2 + (f.z - z) ** 2 < 25 && segD(f, x, z) < 1.6) breakFence(f, vx, vz); for (const o of signs) if (!o.down && !o.off && (o.x - x) ** 2 + (o.z - z) ** 2 < 25 && segD(o, x, z) < 1.6) fellSign(o, vx, vz); };

  const n3 = new T3.Vector3(), fw = new T3.Vector3(), rt = new T3.Vector3();
  /* ---------- Auto: roter Holz-Pickup ---------- */
  const car = new T3.Group(), body = new T3.Group(); car.add(body); scene.add(car);
  const forms = {}, FORMS = { pickup: 'Pickup', klein: 'Kleinwagen', sport: 'Sportwagen', bus: 'Transporter' }, BOXAT = { pickup: [2.2, -1.5], klein: [3.45, -0.6], sport: [2.8, -0.4], bus: [3.7, -0.4] };
  const wheels = [], fronts = []; let box; const paint = new T3.MeshPhongMaterial({ color: 0xd8321f, shininess: 70, specular: 0x886655 });
  {
    const part = (g, c, x, y, z) => { const m = new T3.Mesh(g, typeof c === 'number' ? lam(c) : c); m.position.set(x, y, z); m.castShadow = true; body.add(m); return m; };
    const rounded = (pts, wd, bev) => { const s = new T3.Shape(); pts.forEach((p, i) => i ? s.lineTo(...p) : s.moveTo(...p)); s.closePath(); const g = new T3.ExtrudeGeometry(s, { depth: wd - bev * 2, bevelSize: bev, bevelThickness: bev, bevelSegments: 2 }); g.translate(0, 0, -(wd - bev * 2) / 2); g.rotateY(-Math.PI / 2); return g; };
    let into = body; const part0 = part;
    const P2 = (g, c, x, y, z) => { const m = part0(g, c, x, y, z); into.add(m); return m; };
    const glass = (z0, y0, z1, y1, wd) => { const t = Math.atan2(z0 - z1, y1 - y0), s = Math.sign(z0) || 1, m = P2(new T3.BoxGeometry(wd, Math.hypot(z1 - z0, y1 - y0) * 0.8, 0.06), 0x9fd0e2, 0, (y0 + y1) / 2 + 0.06, (z0 + z1) / 2 + 0.13 * s); m.rotation.x = -t; m.castShadow = false; };
    const FORM = {
      pickup() { P2(rounded([[-2.5, 0.65], [2.45, 0.65], [2.5, 1.25], [1.7, 1.5], [-2.5, 1.5]], 2.3, 0.14), paint, 0, 0, 0); P2(rounded([[-0.35, 1.5], [1.3, 1.5], [0.7, 2.55], [-0.2, 2.55]], 2, 0.12), paint, 0, 0, 0); P2(rounded([[-0.15, 1.72], [1.12, 1.72], [0.66, 2.42], [-0.06, 2.42]], 2.1, 0.06), 0x3c5566, 0, 0, 0); glass(1.3, 1.5, 0.7, 2.55, 1.5);
        for (const s of [-1, 1]) P2(new T3.BoxGeometry(0.18, 0.6, 2.1), 0xe2b377, s * 1.12, 1.85, -1.55); P2(new T3.BoxGeometry(2.4, 0.6, 0.18), 0xe2b377, 0, 1.85, -2.55); },
      klein() { P2(rounded([[-2.5, 0.65], [2.45, 0.65], [2.5, 1.25], [1.8, 1.55], [-2.5, 1.6]], 2.3, 0.14), paint, 0, 0, 0); P2(rounded([[-2.2, 1.6], [1.25, 1.55], [0.55, 2.7], [-1.7, 2.7]], 2, 0.14), paint, 0, 0, 0); P2(rounded([[-1.9, 1.8], [-0.7, 1.8], [-0.7, 2.55], [-1.6, 2.55]], 2.12, 0.05), 0x3c5566, 0, 0, 0); P2(rounded([[-0.45, 1.8], [0.95, 1.8], [0.45, 2.55], [-0.45, 2.55]], 2.12, 0.05), 0x3c5566, 0, 0, 0); glass(1.25, 1.55, 0.55, 2.7, 1.6); glass(-2.2, 1.6, -1.7, 2.7, 1.6); },
      sport() { P2(rounded([[-2.5, 0.55], [2.5, 0.55], [2.55, 0.95], [0.9, 1.3], [-2.4, 1.5]], 2.4, 0.14), paint, 0, 0, 0); P2(rounded([[-1.7, 1.4], [1, 1.25], [0.05, 2.02], [-0.9, 2.02]], 1.9, 0.12), paint, 0, 0, 0); P2(rounded([[-1.1, 1.55], [0.6, 1.5], [0, 1.92], [-0.8, 1.92]], 2.02, 0.05), 0x2f3d48, 0, 0, 0); glass(1, 1.25, 0.05, 2.02, 1.5); P2(new T3.BoxGeometry(0.34, 0.05, 1.5), 0xffffff, 0, 1.37, 1.55).rotation.x = 0.21; for (const s of [-0.8, 0.8]) P2(new T3.BoxGeometry(0.14, 0.5, 0.2), 0x2d2d31, s, 1.8, -2.25); P2(new T3.BoxGeometry(2.3, 0.1, 0.6), paint, 0, 2.06, -2.3); },
      bus() { P2(rounded([[-2.5, 0.65], [2.5, 0.65], [2.5, 1.6], [2.05, 2.95], [-2.5, 2.95]], 2.3, 0.16), paint, 0, 0, 0); for (const [a, b] of [[-2.2, -0.9], [-0.7, 0.6], [0.8, 1.85]]) P2(rounded([[a, 1.8], [b + (b > 1 ? 0.15 : 0), 1.8], [b, 2.65], [a, 2.65]], 2.42, 0.05), 0x3c5566, 0, 0, 0); glass(2.5, 1.6, 2.05, 2.95, 1.9); P2(new T3.BoxGeometry(2.42, 0.22, 4.7), 0xf3ead6, 0, 1.45, 0); }
    };
    for (const k in FORM) { into = forms[k] = new T3.Group(); body.add(into); FORM[k](); }
    into = body; for (const s of [-1, 1]) { P2(new T3.CylinderGeometry(0.24, 0.24, 0.12, 12).rotateX(Math.PI / 2), 0xfff3b8, s * 0.75, 1.02, 2.64); P2(new T3.BoxGeometry(0.4, 0.22, 0.1), 0x7d1208, s * 0.8, 1.15, -2.66); }
    P2(new T3.BoxGeometry(2.5, 0.25, 0.3), 0xf3ead6, 0, 0.75, 2.6); P2(new T3.BoxGeometry(2.5, 0.25, 0.3), 0xf3ead6, 0, 0.75, -2.6);
    for (const [x, z] of [[-1.15, 1.6], [1.15, 1.6], [-1.15, -1.6], [1.15, -1.6]]) { const g = new T3.Group(); g.position.set(x, 0.62, z); const t = new T3.Mesh(new T3.CylinderGeometry(0.62, 0.62, 0.5, 16).rotateZ(Math.PI / 2), lam(0x2d2d31)), h = new T3.Mesh(new T3.BoxGeometry(0.54, 0.34, 0.34), lam(0xf3ead6)); t.castShadow = true; const r = new T3.Group(); r.add(t, h); g.add(r); car.add(g); wheels.push(r); if (z > 0) fronts.push(g); }
    box = new T3.Group(); const b = new T3.Mesh(new T3.BoxGeometry(1.7, 1.3, 1.6), lam(0xf2c14b)), r1 = new T3.Mesh(new T3.BoxGeometry(1.74, 1.34, 0.32), lam(0x2f7fc4)), r2 = new T3.Mesh(new T3.BoxGeometry(0.32, 1.34, 1.64), lam(0x2f7fc4)); b.castShadow = true; box.add(b, r1, r2); box.position.set(0, 2.2, -1.5); box.visible = false; body.add(box);
  }
  /* Autos der anderen: ein zusammengefasstes Netz je Auto, dazu Paket und Namensschild */
  const setForm = (k) => { if (!forms[k]) k = 'pickup'; for (const f in forms) forms[f].visible = f === k; box.position.set(0, ...BOXAT[k]); return k; }; let myForm = setForm('pickup');
  const others = {}; let myTop = 0;
  const carParts = (root, tint, form) => { setForm(form); car.updateMatrixWorld(true); const inv = car.matrixWorld.clone().invert(), out = []; root.traverseVisible((o) => { if (!o.isMesh || (root === car && o.parent === box)) return; let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); g.applyMatrix4(inv.clone().multiply(o.matrixWorld)); out.push([g, o.material === paint ? tint : o.material.color.getHex()]); }); setForm(myForm); return BD.merge(out); };
  const boxParts = (form) => { const v = box.visible; box.visible = true; const g = carParts(box, 0, form); box.visible = v; return g; };
  const vmat = lam(0xffffff, { vertexColors: true }), hexOf = (h) => /^#[0-9a-f]{6}$/i.test(h) ? parseInt(h.slice(1), 16) : 0xd8321f;
  const nameTag = (t) => { const cn = document.createElement('canvas'); cn.width = 256; cn.height = 64; const g = cn.getContext('2d'); g.font = '600 34px Fredoka, "Arial Rounded MT Bold", sans-serif'; const wd = Math.min(250, g.measureText(t).width + 32); g.fillStyle = 'rgba(59,36,21,.78)'; g.beginPath(); g.roundRect ? g.roundRect(128 - wd / 2, 6, wd, 52, 16) : g.rect(128 - wd / 2, 6, wd, 52); g.fill(); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 128, 34, 226); const s = new T3.Sprite(new T3.SpriteMaterial({ map: new T3.CanvasTexture(cn), depthWrite: false })); s.scale.set(6.4, 1.6, 1); s.position.y = 4.6; return s; };
  const dropOther = (u) => { const o = others[u]; if (!o) return; scene.remove(o.g); o.m.geometry.dispose(); o.b.geometry.dispose(); o.tag.material.map.dispose(); o.tag.material.dispose(); delete others[u]; };
  const syncCars = () => {
    for (const u in others) if (!NET.cars[u] || JSON.stringify(NET.cars[u]) !== others[u].sig) dropOther(u);
    for (const u in NET.cars) { const v = NET.cars[u]; if (u === NET.uid || others[u] || !v) continue; const g = new T3.Group(), m = new T3.Mesh(carParts(car, hexOf(v.c), v.b), vmat), b = new T3.Mesh(boxParts(v.b), vmat); m.castShadow = b.castShadow = true; const tag = nameTag(String(v.n || '?').slice(0, 24)); g.add(m, b, tag); g.visible = false; scene.add(g); others[u] = { g, m, b, tag, sig: JSON.stringify(v), name: String(v.n || '?'), t: 0, x: 0, y: 0, z: 0, h: 0, vx: 0, vz: 0, w: 0, px: 0, pz: 0, ph: 0, py: 0, up: new T3.Vector3(0, 1, 0), has: false }; }
    $('crew').textContent = NET.online ? Object.keys(others).length + 1 + ' online' : '';
  };
  // Paket: x, z, Höhe, Richtung, vx, vz, Drehrate, Merker (1 = Luft, 2 = Ladung)
  // danach optional ein Zusammenstoß: Nummer, Anfang der Kennung des Getroffenen, Stoß x/z, Drehung
  const gotPos = (u, all) => { const o = others[u], a = all.slice(0, 8).map(Number); if (!o || a.length < 8 || !a.every(Number.isFinite)) return;
    const h = all.length >= 13 ? all.slice(8, 13) : null, mineHit = h && NET.uid && h[1] === NET.uid.slice(0, 5), now = performance.now(); if (mineHit && h[0] !== o.seen) { o.seen = h[0]; const j = [h[2], h[3], h[4]].map(Number); if (j.every(Number.isFinite)) takeHit(o, clamp(j[0], -45, 45), clamp(j[1], -45, 45), clamp(j[2], -6, 6)); o.hold = 0; }
    if (now < (o.hold || 0)) return; /* gerade gerammt: alte Meldungen von vor dem Stoß nicht mehr beachten */
    [o.x, o.z, o.y, o.h, o.vx, o.vz, o.w, o.f] = a; o.t = performance.now(); if (!o.has) { o.has = true; o.px = o.x; o.pz = o.z; o.ph = o.h; o.py = o.y; } };
  function moveOthers(dt) {
    const now = performance.now();
    for (const u in others) { const o = others[u], age = (now - o.t) / 1000; o.g.visible = o.has && age < 25; if (!o.g.visible) continue;
      const a = Math.min(age, 0.6), tx = o.x + o.vx * a, tz = o.z + o.vz * a, th = o.h + o.w * Math.min(a, 0.3), k = Math.min(1, dt * 9); // vorausrechnen, sanft annähern
      if (Math.hypot(tx - o.px, tz - o.pz) > 25) { o.px = tx; o.pz = tz; o.ph = th; }
      o.px += o.vx * dt * (age < 0.6 ? 1 : 0); o.pz += o.vz * dt * (age < 0.6 ? 1 : 0); o.px += (tx - o.px) * k; o.pz += (tz - o.pz) * k; const dh = th - o.ph; o.ph += Math.atan2(Math.sin(dh), Math.cos(dh)) * k;
      const gy = ground(o.px, o.pz), air = o.f & 1; o.py += ((air ? Math.max(gy, o.y) : o.y < -0.6 ? o.y : gy) - o.py) * Math.min(1, dt * 14);
      const e = 1.7; if (air) n3.set(0, 1, 0); else n3.set(ground(o.px - e, o.pz) - ground(o.px + e, o.pz), 2 * e, ground(o.px, o.pz - e) - ground(o.px, o.pz + e)).normalize(); o.up.lerp(n3, Math.min(1, dt * 12)).normalize();
      fw.set(Math.sin(o.ph), 0, Math.cos(o.ph)); rt.crossVectors(o.up, fw).normalize(); fw.crossVectors(rt, o.up); M.makeBasis(rt, o.up, fw); o.g.quaternion.setFromRotationMatrix(M); o.g.position.set(o.px, o.py, o.pz); plough(o.px, o.pz, o.py, o.vx, o.vz); o.b.visible = !!(o.f & 2); }
  }
  /* Wegweiser: Winkel auf der Fahrbahn, dazu der Pfeil in der Auftragskarte */
  const CN = 7, chev = inst(CN, (() => { const q = new T3.Shape(); [[0, 1.5], [1.9, -0.3], [1.9, -1.5], [0, 0.3], [-1.9, -1.5], [-1.9, -0.3]].forEach((p, i) => i ? q.lineTo(...p) : q.moveTo(...p)); q.closePath(); return new T3.ShapeGeometry(q).rotateX(Math.PI / 2); })(), new T3.MeshBasicMaterial({ color: 0xffd23c, side: T3.DoubleSide, transparent: true, opacity: 0.92, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); chev.castShadow = false;
  const guide = () => { let i = w.nearest(c.x, c.z), a = w.nodes[i], run = 0, k = 0, next = 9 - clockT * 5 % 7; // laufen langsam aufs Ziel zu
    for (let g = 0; g < 60 && k < CN; g++) { const j = fld.next[i]; if (j < 0) break; const b = w.nodes[j], d = Math.hypot(b.x - a.x, b.z - a.z) || 1; while (k < CN && run + d >= next) { const t = (next - run) / d, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, h = Math.atan2(b.x - a.x, b.z - a.z), e = 1.5; n3.set(ground(x - e, z) - ground(x + e, z), 2 * e, ground(x, z - e) - ground(x, z + e)).normalize(); fw.set(Math.sin(h), 0, Math.cos(h)); rt.crossVectors(n3, fw).normalize(); fw.crossVectors(rt, n3); M.makeBasis(rt, n3, fw); M.setPosition(x, ground(x, z) + 0.16, z); chev.setMatrixAt(k++, M); next += 7; } run += d; a = b; i = j; }
    for (; k < CN; k++) chev.setMatrixAt(k, M.makeScale(0, 0, 0)); chev.instanceMatrix.needsUpdate = true; };
  const mark = new T3.Group(); { const ring = new T3.Mesh(new T3.TorusGeometry(8, 0.45, 8, 40).rotateX(Math.PI / 2), new T3.MeshBasicMaterial({ color: 0xffdf4d })), beam = new T3.Mesh(new T3.CylinderGeometry(7.6, 7.6, 46, 28, 1, true), new T3.MeshBasicMaterial({ color: 0xffe873, transparent: true, opacity: 0.2, side: T3.DoubleSide, depthWrite: false })); beam.position.y = 22; mark.add(ring, beam); scene.add(mark); }
  // Staub
  const DN = 46, dust = inst(DN, new T3.IcosahedronGeometry(0.5, 0), new T3.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75 })), puffs = Array.from({ length: DN }, () => ({ l: 0, p: new T3.Vector3(), v: new T3.Vector3() })); dust.castShadow = false; let di = 0;
  const puff = (x, y, z, vy, c, s) => { const p = puffs[di]; dust.setColorAt(di, col.setHex(c)); dust.instanceColor.needsUpdate = true; di = (di + 1) % DN; p.l = 0.7; p.s = s || 1; p.p.set(x, y, z); p.v.set((Math.random() - 0.5) * 4, vy, (Math.random() - 0.5) * 4); };

  /* ---------- Ton ---------- */
  let ac = null, eng, engG, flt, master;
  const audio = () => { if (ac) { ac.resume && ac.resume().catch(() => {}); return; } try { ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createGain(); master.gain.value = save.mute ? 0 : 0.5; master.connect(ac.destination); eng = ac.createOscillator(); eng.type = 'sawtooth'; flt = ac.createBiquadFilter(); flt.type = 'lowpass'; engG = ac.createGain(); engG.gain.value = 0; eng.connect(flt); flt.connect(engG); engG.connect(master); eng.start(); } catch (e) { ac = null; } };
  const tone = (f, t, d, type, v) => { if (!ac) return; const o = ac.createOscillator(), g = ac.createGain(), n = ac.currentTime + (t || 0); o.type = type || 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(v || 0.25, n); g.gain.exponentialRampToValueAtTime(0.001, n + d); o.connect(g); g.connect(master); o.start(n); o.stop(n + d); };
  const clack = (v) => { for (let i = 0; i < 5; i++) tone(500 + Math.random() * 700, i * 0.035 * Math.random() * 2, 0.06, 'square', 0.07 * v); };

  /* ---------- Zustand ---------- */
  const c = { x: 0, y: 0, z: 0, h: 0, vx: 0, vz: 0, vy: 0, air: false, steer: 0, up: new T3.Vector3(0, 1, 0), wet: 0, safe: null, w: 0, ax: 0, ay: 0, sus: { y: 0, vy: 0, p: 0, vp: 0, r: 0, vr: 0 } };
  let race = false, late = false, goods = null, goto = null, near = null, tillT = 0; // goods: {shop, n}
  let mode = 'menu', time = 0, cash = 0, done = 0, target = null, from = null, carrying = false, fld = null, pay = 0, legT = 0, fps = { n: 0, t: 0 }, clockT = 0;
  const input = { gas: 0, steer: 0, brake: 0 };
  const placeCar = (x, z, h) => { Object.assign(c, { x, z, h, vx: 0, vz: 0, vy: 0, air: false, wet: 0, steer: 0, w: 0, ax: 0, ay: 0 }); c.y = ground(x, z); c.safe = { x, z, h }; };
  const START = side(w.roads[1], 14, 0); placeCar(START.x, START.z, START.h);
  const camP = new T3.Vector3(), camL = new T3.Vector3(); let camH = c.h, camB = 12;

  const pop = (t) => { const e = $('pop'); e.textContent = t; e.classList.remove('show'); void e.offsetWidth; e.classList.add('show'); };
  const roadTo = (f) => f.dist[w.nearest(c.x, c.z)];
  const pick = (exclude) => { // nächste Station: am Anfang nah, später überall
    const list = w.places.filter((p) => !exclude.includes(p)).map((p) => { const f = w.field(p.x, p.z); return { p, f, d: roadTo(f) }; }).filter((o) => o.d > 40).sort((a, b) => a.d - b.d);
    return list[(Math.random() * Math.min(list.length, 3 + done)) | 0];
  };
  const legTime = (d) => 3 + d / 23 * Math.max(0.45, 1.2 - done * 0.09);
  const label = () => goto ? (goto.menu ? 'Fahr zu: ' + goto.name : 'Fahr zum Bauplatz') : goods ? (carrying ? 'Beliefern: ' + goods.shop.name : 'Ware holen: ' + target.name) : (carrying ? 'Liefern: ' : 'Abholen: ') + target.name;
  const setTarget = (o) => { target = o.p; fld = o.f; legT = legTime(o.d); late = false; mark.position.set(target.x, w.at(target.x, target.z) + 0.3, target.z); $('jobt').textContent = label(); if (carrying && !goods) pay = Math.round((60 + o.d * 0.6) / 10) * 10 * factor; if (!race) time = Math.round(legT * 1.25) + 2; };
  const aim = (p) => { const f = w.field(p.x, p.z); setTarget({ p, f, d: roadTo(f) }); };
  /* Ein Konto: In AutoVerse gehört das Geld dem Spieler dort. Verdientes wird gesammelt und gebündelt gebucht (jede Buchung
     geht online an alle Geräte), Ausgaben sofort. save.money ist nur die Anzeige: Kontostand plus noch nicht Gebuchtes. */
  let flushT = 0, factor = 1;
  const owedSum = (st) => st.owed.job + Object.keys(st.owed.sales).reduce((a, k) => { const q = st.shops.find((x) => x.plot === +k); return a + (q ? st.owed.sales[k] * SH.sell(q) : 0); }, 0);
  const mirror = (st) => { st = st || save; if (AVD && me) { const p = AV.C.player(me.id); st.money = (p ? p.balance : 0) + owedSum(st) + (st.owed.imp ? st.owed.imp.money * factor : 0); } return st.money; };
  const book = (act, quiet) => { flushT = 0; if (!AVD) return true; const o = save.owed; if (!act && !o.job && !o.imp && !Object.keys(o.sales).length) return true;
    save.owed = { job: 0, sales: {}, imp: null }; try { AV.C.driveBook(me.id, { job: o.job, sales: o.sales, imp: o.imp || undefined, act: act || undefined }); mirror(); store(); return true; } catch (e) { save.owed = o; mirror(); if (!quiet) { if (sheetDef) sheet.note(e.message, true); else pop(e.message); } return false; } };
  const earn = (n) => { if (AVD) save.owed.job += n; else save.money += n; mirror(); store(); };
  const tillOut = (q) => { const u = q.sold, n = SH.empty(save, q); if (AVD && u) save.owed.sales[q.plot] = (save.owed.sales[q.plot] || 0) + u; mirror(); return n; };
  /* Ausgabe: erst örtlich ausführen, dann buchen; klappt die Buchung nicht, gilt der Stand davor */
  const spend = (fn, act) => { const old = JSON.stringify(save); mirror(); const res = fn(); if (!res) return res; if (book(act(res))) return res; const o = JSON.parse(old); save.shops = o.shops.map((x) => Object.assign(save.shops.find((y) => y.plot === x.plot) || {}, x)); save.money = o.money; save.owed = o.owed; return null; };
  const money = () => { $('cash').textContent = euro(race ? cash : save.money); };
  const cheer = () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.08, 0.22));
  const confetti = () => { for (let i = 0; i < 14; i++) puff(c.x, c.y + 2, c.z, 5 + Math.random() * 4, [0xffdf4d, 0xd8432f, 0x3d8fd1][i % 3], 1.1); };
  const load = (on, col1) => { carrying = on; box.visible = on; if (on) box.children[0].material.color.setHex(col1 || 0xf2c14b); };
  const nextOrder = (ex) => { goods = goto = null; load(false); setTarget(pick(ex)); };
  const reach = () => {
    const here = target;
    if (goto) { if (!goto.type) { pop(goto.menu ? 'Halte hier an' : 'Hier kannst du bauen'); tone(660, 0, 0.2); } goto = null; nextOrder([]); return; }
    if (goods) {
      if (!carrying) { const plot = goods.shop.plot, n = spend(() => SH.buyGoods(save, goods.shop), (k) => ({ k: 'goods', plot, n: k })); goods.shop = shopAt(plot); if (!n) { pop('Das Geld reicht nicht für Ware'); nextOrder([here]); return; } goods.n = n; load(true, SH.type(goods.shop).stripe); aim(w.plots[goods.shop.plot]); pop(n + ' Kisten geladen\n−' + euro(n * SH.type(goods.shop).buy)); tone(520, 0, 0.12); tone(780, 0.1, 0.2); }
      else { SH.fill(goods.shop, goods.n); pop(goods.shop.name + '\nLager gefüllt'); confetti(); cheer(); nextOrder([]); }
      money(); store(); return;
    }
    if (!carrying) { load(true); from = here; setTarget(pick([here])); if (race) { time = Math.min(45, time + legT); pop('Paket an Bord\n+' + Math.round(legT) + ' Sek.'); } else pop('Paket an Bord'); tone(520, 0, 0.12); tone(780, 0.1, 0.2); return; }
    const got = late ? Math.round(pay / 20) * 10 : pay; done++; confetti(); cheer(); load(false); setTarget(pick([here]));
    if (race) { cash += got; time = Math.min(45, time + legT); pop('+' + euro(got) + '\n+' + Math.round(legT) + ' Sek.'); } else { earn(got); pop('+' + euro(got) + (late ? '\nohne Eilbonus' : '')); }
    money();
  };
  $('pop').style.whiteSpace = 'pre-line';

  const show = (id) => ['start', 'paused', 'end', 'panel'].forEach((k) => { $(k).hidden = k !== id; });
  const startRun = (isRace) => { audio(); race = isRace; time = cash = done = 0; goods = goto = null; load(false); fps = { n: 0, t: 0 }; slow = 0; towers.forEach(setTower); fences.forEach(setFence); signs.forEach(setSign); trees.forEach((t, i) => { if (t.f) { t.f = 0; t.hit = false; putTree(t, i); } }); placeCar(START.x, START.z, START.h); camH = c.h; snapCam(); setTarget(pick([])); if (race) time = 20 + legT; money(); $('shops').hidden = race; mode = 'run'; clearTouch(); show(null); $('hud').hidden = false; pop('Los!'); pref('av-fahren-geuebt', '1'); if (AVD) setTimeout(() => { $('how').hidden = true; }, 500); };
  const endRun = () => { mode = 'end'; clearTouch(); if (engG) engG.gain.setTargetAtTime(0, ac.currentTime, 0.1); const rec = cash > save.best; save.runs++; if (rec) save.best = cash; earn(cash); book(null, true); $('eh').textContent = rec && save.runs > 1 ? 'Neuer Rekord' : 'Zeit abgelaufen'; $('em').textContent = euro(cash); $('en').textContent = done; $('eb').textContent = euro(save.best); $('ef').textContent = fps.t > 1 ? Math.round(fps.n / fps.t) + ' pro Sekunde' : 'nicht gemessen'; $('hud').hidden = true; show('end'); tone(392, 0, 0.3); tone(262, 0.25, 0.5); };
  const pause = () => { if (mode !== 'run') return; mode = 'pause'; clearTouch(); if (engG) engG.gain.setTargetAtTime(0, ac.currentTime, 0.05); $('bcrew').hidden = $('badmin').hidden = race || !AVD; $('hud').hidden = true; show('paused'); };
  $('bstart').onclick = $('bfree').onclick = () => begin(false); $('brace').onclick = $('bagain').onclick = () => begin(true);
  const toMenu = () => { mode = 'menu'; clearTouch(); if (live) book(null, true); store(); syncAcct(); $('hud').hidden = true; $('mm').textContent = euro(save.money); show('start'); if (AVD) startUi(); };
  $('how').hidden = !!AVD && save.runs + (pref('av-fahren-geuebt') ? 1 : 0) > 0;
  $('bmenu').onclick = toMenu; $('mm').textContent = euro(save.money); addEventListener('pagehide', () => { store(); syncAcct(); });
  $('bcont').onclick = () => { audio(); mode = 'run'; $('hud').hidden = false; show(null); };
  $('pause').onclick = pause; document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  const sndUi = () => { $('sndw').setAttribute('d', save.mute ? 'M17 9l5 6M22 9l-5 6' : 'M17 9a4 4 0 0 1 0 6'); $('snd').setAttribute('aria-pressed', String(!save.mute)); };
  $('snd').onclick = () => { save.mute = !save.mute; store(); if (master) master.gain.value = save.mute ? 0 : 0.5; sndUi(); }; sndUi();

  /* ---------- Shop-Fenster ---------- */
  const el = (tag, txt, cls, on) => { const e = document.createElement(tag); if (txt !== undefined && txt !== null) e.textContent = txt; if (cls) e.className = cls; if (on) e.onclick = on; return e; };
  const btn = (txt, on, dis, cls) => { const b = el('button', txt, cls || 'mid', on); b.disabled = !!dis; return b; };
  /* Fenster am Gebäude: Tresen mit Markise, dahinter die Spielwelt. def: {title, color, cash, at, fill} */
  let sheetDef = null, sheetSt = null, sheetFrom = 'run', noteT = 0; const mem = {};
  const cashTag = (d) => { const t = $('ptag'); t.hidden = !d.cash; if (d.cash) t.replaceChildren(el('small', 'Konto'), el('b', euro(live || !AVD ? mirror() : mirror(localAcct(me && me.id))))); };
  const sheet = {
    draw: (top) => { if (!sheetDef) return; if (live) mirror(); const p = $('pbody'), y = p.scrollTop; $('ptitle').textContent = sheetDef.title; $('panel').style.setProperty('--ac', sheetDef.color || '#a8541a'); p.replaceChildren(); sheetDef.fill(p, sheetSt); cashTag(sheetDef); p.scrollTop = top ? 0 : y; },
    note: (t, bad) => { const n = $('pnote'); clearTimeout(noteT); n.textContent = t; n.className = bad ? 'bad' : ''; n.hidden = false; noteT = setTimeout(() => { n.hidden = true; }, bad ? 6000 : 3500); if (!bad) tone(784, 0, 0.14); else tone(196, 0, 0.2); }
  };
  const openPanel = (def) => { if (live) book(null, true); if (mode !== 'menu' || !sheetDef) sheetFrom = mode === 'menu' ? 'menu' : 'run'; if (mode === 'run') mode = 'pause'; clearTouch(); if (engG) engG.gain.setTargetAtTime(0, ac.currentTime, 0.05); sheetDef = def; sheetSt = mem[def.title] = mem[def.title] || {}; sheetSt.tab = null; $('pnote').hidden = true; $('pclose').textContent = sheetFrom === 'menu' ? 'Fertig' : 'Weiterfahren'; sheet.draw(true); $('hud').hidden = true; show('panel'); if (def.at) shoot(def.at); };
  const closePanel = () => { sheetDef = null; store(); unshoot(); if (sheetFrom === 'menu') { show('start'); startUi(); return; } if (AVD && !refit()) return; money(); mode = 'run'; $('hud').hidden = false; show(null); };
  $('pclose').onclick = () => { audio(); closePanel(); };
  const nameField = (v, ph) => { const i = document.createElement('input'); i.id = 'sname'; i.maxLength = 18; i.value = v; i.placeholder = ph; i.autocomplete = 'off'; i.enterKeyHint = 'done'; i.setAttribute('aria-label', 'Name des Shops'); i.addEventListener('keydown', (e) => { if (e.key === 'Enter') i.blur(); }); return i; };
  const fetchGoods = (q) => { goto = null; goods = { shop: q, n: 0 }; load(false); aim(w.places.find((p) => p.kind === 'crane')); closePanel(); };
  const busy = () => goods && carrying; // Ware an Bord: erst abliefern
  const goodsBtn = (q) => { const n = SH.units(save, q), t = SH.type(q); return q.stock >= SH.cap(q) ? btn('Lager voll', null, true) : busy() ? btn('Erst Ware abliefern', null, true) : !n ? btn('Zu wenig Geld für Ware', null, true) : btn('Ware holen (' + n + ' für ' + euro(n * t.buy) + ')', () => fetchGoods(q)); };
  const shopPanel = (i) => openPanel({ get title() { return (shopAt(i) || rival(i) || { name: 'Shop bauen' }).name; }, color: '#a8541a', cash: 2, at: w.plots[i], fill: (p) => {
    const q = shopAt(i);
    const rv = rival(i); if (rv) { p.append(el('p', SH.TYPES.find((t) => t.id === rv.type).name + ', Stufe ' + rv.lvl + '. Gehört ' + rv.owner + '.')); return; }
    if (!q) {
      const nm = nameField('', 'Name, z. B. Michls Laden'); p.append(nm);
      for (const t of SH.TYPES) { const row = el('div', null, 'row'), d = el('div'); d.append(el('b', t.name), el('small', 'Ware ' + euro(t.buy) + ', verkauft für ' + euro(t.sell))); row.append(d, btn(euro(t.price), async () => { if (mirror() < t.price) return; const nam = SH.cleanName(nm.value, t); if (NET.online) { p.querySelectorAll('button').forEach((b) => { b.disabled = true; }); if (!(await NET.claim(i, { o: NET.pid, t: t.id, n: nam, l: 1 }))) { closePanel(); pop('Bauplatz nicht frei\noder keine Verbindung'); return; } } const n = spend(() => SH.build(save, i, t.id, nam), () => ({ k: 'build', plot: i, type: t.id })); if (!n) { if (NET.online) { NET.claim(i, null); delete NET.plots[i]; } p.querySelectorAll('button').forEach((b) => { b.disabled = false; }); return; } store(); syncAcct(); drawPlot(i); clearSolid(i); confetti(); cheer(); shopPanel(i); }, save.money < t.price)); p.append(row); }
      return;
    }
    const nm = nameField(q.name, SH.type(q).name); nm.onchange = () => { q.name = SH.cleanName(nm.value, SH.type(q)); nm.value = q.name; $('ptitle').textContent = q.name; drawPlot(i); store(); tell(q); };
    p.append(el('h3', SH.type(q).name + ', Stufe ' + q.lvl), nm); const dl = el('dl'); for (const [a, b] of [['Lager', q.stock + ' von ' + SH.cap(q)], ['Verkaufspreis', euro(SH.sell(q))], ['In der Kasse', euro(q.till)]]) dl.append(el('dt', a), el('dd', b)); p.append(dl, goodsBtn(q)); if (carrying && !goods) p.append(el('small', 'Achtung: Ware holen bricht dein aktuelles Paket ab.'));
    const u = SH.upCost(q); p.append(u ? btn('Ausbauen für ' + euro(u), () => { tillOut(q); if (spend(() => SH.upgrade(save, q), () => ({ k: 'up', plot: i }))) { store(); syncAcct(); tell(q); drawPlot(i); cheer(); shopPanel(i); } }, save.money < u) : btn('Voll ausgebaut', null, true), el('small', u ? 'Ausbau: größeres Lager, bessere Preise, schnellerer Verkauf.' : ''));
  } });
  const tell = (q) => { if (NET.online) NET.claim(q.plot, { o: NET.pid, t: q.type, n: q.name, l: q.lvl }); };
  const clearSolid = (i) => { const p = w.plots[i]; if (Math.hypot(c.x - p.bx, c.z - p.bz) < 7) { c.x = p.x; c.z = p.z; c.vx = c.vz = 0; c.y = ground(c.x, c.z); } };
  $('shops').onclick = () => { if (mode !== 'run') return; openPanel({ title: 'Wohin?', color: '#d8321f', cash: 2, fill: (p) => {
    if (AVD) { const g = el('div', null, 'goals'); for (const q of w.places) if (q.menu) { const bb = btn(q.name, () => { goods = null; load(false); goto = q; aim(q); closePanel(); }, busy()); bb.append(el('small', q.what)); bb.style.background = PL[q.menu].color; g.append(bb); } p.append(g); }
    p.append(el('h3', 'Meine Insel-Shops'));
    if (!save.shops.length) p.append(el('p', 'Noch keiner. Eine Bäckerei kostet ' + euro(SH.TYPES[0].price) + '. Dann holst du am Hafen Ware, bringst sie hin und leerst später im Vorbeifahren die Kasse.'));
    for (const q of save.shops) { const row = el('div', null, 'shop'); row.append(el('b', q.name), el('small', 'Lager ' + q.stock + ' von ' + SH.cap(q) + ', Kasse ' + euro(q.till)), goodsBtn(q), q.till && !busy() ? btn('Kasse leeren fahren', () => { goods = null; load(false); goto = q; aim(w.plots[q.plot]); $('jobt').textContent = 'Kasse leeren: ' + q.name; closePanel(); }) : ''); p.append(row); }
    const free = w.plots.filter((q, i) => !shopAt(i) && !rival(i)); if (free.length) p.append(btn('Zum nächsten freien Bauplatz', () => { goods = null; load(false); let b = null; for (const q of free) { const f = w.field(q.x, q.z), d = roadTo(f); if (!b || d < b.d) b = { p: q, f, d }; } goto = b.p; setTarget(b); closePanel(); }, busy()), el('small', 'Ein neues Ziel bricht den laufenden Paketauftrag ab. Insel-Shops verkaufen nur, während du fährst.')); } }); };
  $('act').onclick = () => { if (near === null || mode !== 'run') return; if (near.menu) visit(near.menu, near); else shopPanel(near); };
  const visit = (key, at) => openPanel(Object.assign({ at }, PL[key]));
  /* in die Verwaltung und später an derselben Stelle weiter */
  let away = false;
  const leaveTo = (key) => { if (!AVD) return; if (live && (mode === 'run' || mode === 'pause')) { away = true; mode = 'pause'; c.vx = c.vz = 0; clearTouch(); if (engG) engG.gain.setTargetAtTime(0, ac.currentTime, 0.05); } if (live) book(null, true); store(); syncAcct(); AVD.menu(key); };
  $('badmin').onclick = () => leaveTo('home');
  function shopTick(dt) {
    for (const q of SH.tick(save, dt)) { pop(q.name + '\nLager leer'); tone(330, 0, 0.2); }
    near = null; const sp = Math.hypot(c.vx, c.vz);
    if (AVD && sp < 7) for (const p of w.places) if (p.menu && Math.min(Math.hypot(p.x - c.x, p.z - c.z), Math.hypot(p.bx - c.x, p.bz - c.z) - 5) < 11) near = p;
    w.plots.forEach((p, i) => { const d = Math.min(Math.hypot(p.x - c.x, p.z - c.z), Math.hypot(p.bx - c.x, p.bz - c.z) - 2); if (d > 13) return; const q = shopAt(i); if (sp < 7) near = i; if (q && q.till && d < 12) { const n = tillOut(q); pop('Kasse geleert\n+' + euro(n)); cheer(); money(); store(); } });
    $('act').hidden = near === null; if (near !== null && near.menu) $('act').textContent = near.act; else if (near !== null) { const q = shopAt(near); $('act').textContent = q ? 'Shop öffnen' : rival(near) ? 'Shop ansehen' : 'Shop bauen'; }
    tillT += dt; if (tillT > 5) { tillT = 0; store(); } flushT += dt; if (flushT > 60) book(null, true);
  }

  /* ---------- Zusammen fahren: über das Online-Spiel von AutoVerse ---------- */
  const PAINTS = ['#d8321f', '#f2b632', '#3f9b4f', '#2a6fb0', '#7a4fb5', '#e87fb0', '#2b2f36', '#f3ead6'];
  const say = (t) => { $('netmsg').textContent = t || ''; };
  const redraw = () => w.plots.forEach((p, i) => { if (p.sig !== sigOf(i)) { drawPlot(i); clearSolid(i); } });
  const swap = (st) => { for (const k in save) delete save[k]; Object.assign(save, st); sndUi(); redraw(); $('mm').textContent = euro(mirror()); };
  /* Eigene Shops mit der gemeinsamen Welt abgleichen: Platz belegen, bei Belegung umziehen, sonst Geld zurück */
  async function settle(st) {
    const free = () => w.plots.findIndex((p, i) => !NET.plots[i] && !st.shops.some((s) => s.plot === i)); let note = ''; st.moves = [];
    for (const s of st.shops.slice()) { let ok = false; for (let k = 0; k < 4 && !ok; k++) { const o = NET.plots[s.plot]; if (!o || o.o === NET.pid) { ok = await NET.claim(s.plot, { o: NET.pid, t: s.type, n: s.name, l: s.lvl }); if (ok) NET.plots[s.plot] = { o: NET.pid, t: s.type, n: s.name, l: s.lvl }; else NET.plots[s.plot] = { o: '?' }; } if (!ok) { const f = free(); if (f < 0) break; st.moves.push({ k: 'move', plot: s.plot, to: f }); s.plot = f; note = s.name + ' ist umgezogen, der alte Platz war belegt.'; } }
      if (!ok) { st.moves.push({ k: 'refund', plot: s.plot }); st.shops.splice(st.shops.indexOf(s), 1); note = 'Kein Platz für ' + s.name + '. Du hast das Geld zurück.'; } }
    for (const i in NET.plots) if (NET.plots[i] && NET.plots[i].o === NET.pid && !st.shops.some((s) => s.plot === Number(i))) { await NET.claim(i, null); delete NET.plots[i]; }
    return note;
  }
  const bonus = (q) => Math.round((clamp(Number(q.strength) || 1, 1, 10) - 1) * 0.2 * 10 + clamp(Number(q.speed) || 0, 0, 20) * 1.2) / 10; // höchstens +4,2 auf 35
  const HEX = /^#[0-9a-f]{6}$/i;
  /* Lackfarbe aus dem Foto: kräftigste Farbe der Bildmitte, die sich vom Rand (Untergrund) abhebt */
  const photoColor = async (id) => {
    const key = 'av-fahren-foto-' + id, old = pref(key); if (HEX.test(old)) return old;
    const url = await AVD.photo(id); if (!url) return null; const im = new Image(); im.src = url; await im.decode();
    const n = 48, cn = document.createElement('canvas'); cn.width = cn.height = n; const g = cn.getContext('2d', { willReadFrequently: true }), s = Math.min(im.naturalWidth, im.naturalHeight); g.drawImage(im, (im.naturalWidth - s) / 2, (im.naturalHeight - s) / 2, s, s, 0, 0, n, n);
    const d = g.getImageData(0, 0, n, n).data, at = (x, y) => { const k = (y * n + x) * 4; return [d[k], d[k + 1], d[k + 2]]; }, edge = []; for (let i = 0; i < n; i += 2) edge.push(at(i, 1), at(i, n - 2), at(1, i), at(n - 2, i));
    const bins = {}; for (let y = 6; y < n - 6; y++) for (let x = 6; x < n - 6; x++) {
      const p = at(x, y), mx = Math.max(...p), mn = Math.min(...p), sat = mx ? (mx - mn) / mx : 0; let diff = 0; for (const e of edge) diff += Math.min(120, Math.hypot(p[0] - e[0], p[1] - e[1], p[2] - e[2])); diff /= edge.length * 120;
      let h = 'n' + (mx >> 6); if (sat > 0.25 && mx > 50) { const q = mx - mn, H = mx === p[0] ? ((p[1] - p[2]) / q + 6) % 6 : mx === p[1] ? (p[2] - p[0]) / q + 2 : (p[0] - p[1]) / q + 4; h = 'c' + Math.round(H * 2) % 12; }
      const wt = Math.max(0, diff - 0.25) * (0.25 + sat) * (1.3 - Math.hypot(x - n / 2, y - n / 2) / n), b = bins[h] = bins[h] || [0, 0, 0, 0]; b[0] += wt; for (let i = 0; i < 3; i++) b[i + 1] += p[i] * wt; }
    let best = null; for (const k in bins) if (!best || bins[k][0] > best[0]) best = bins[k]; if (!best || best[0] < 4) return null;
    const c3 = new T3.Color(best[1] / best[0] / 255, best[2] / best[0] / 255, best[3] / best[0] / 255), l = {}; c3.getHSL(l); if (l.s > 0.2) c3.setHSL(l.h, Math.min(0.9, l.s * 1.25), clamp(l.l, 0.34, 0.6)); // Fotos sind oft blass oder dunkel
    const out = '#' + c3.getHexString(); pref(key, out); return out;
  };
  let me = null, mine = null, live = null, alone = false, PL = null; // Profil, Auto, laufende Anmeldung
  const sigNow = (i) => [i.mode, i.code, i.mode === 'client' ? i.pid : ''].join();
  const colOf = (q) => { const v = pref('av-fahren-farbe-' + q.id); if (HEX.test(v)) return v; const f = q.photoId && pref('av-fahren-foto-' + q.photoId); if (HEX.test(f)) return f; let h = 0; for (const ch of q.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return PAINTS[h % PAINTS.length]; };
  const formOf = (q) => forms[pref('av-fahren-form-' + q.id)] ? pref('av-fahren-form-' + q.id) : 'pickup';
  const dress = () => { if (mine) { paint.color.set(colOf(mine)); myForm = setForm(formOf(mine)); } };
  const thumb = (q) => { const i = document.createElement(q.photoId ? 'img' : 'i'); i.className = 'thumb'; if (q.photoId) { i.alt = ''; AVD.photo(q.photoId).then((u) => { if (u) i.src = u; }).catch(() => {}); } else i.style.background = colOf(q); return i; };
  const tint = (q) => { if (q && q.photoId && !HEX.test(pref('av-fahren-foto-' + q.photoId))) return photoColor(q.photoId).catch((e) => { console.warn(e); return null; }); return Promise.resolve(null); };
  /* Profil und Auto bestimmen: nur Autos, die dem Profil in AutoVerse gehören */
  const choose = (info) => {
    const ids = info.players.map((p) => p.id); let pid = info.want && info.mode !== 'client' ? (info.players.find((p) => AVD.cars(p.id).some((q) => q.id === info.want)) || {}).id : null;
    if (!pid && info.pid && info.pid !== pref('av-fahren-aktiv')) { pid = info.pid; pref('av-fahren-aktiv', pid); } // in AutoVerse wurde der Spieler gewechselt
    if (!pid) pid = info.mode === 'client' ? info.pid : me && ids.includes(me.id) ? me.id : ids.includes(pref('av-fahren-profil')) ? pref('av-fahren-profil') : info.pid || ids[0];
    me = info.players.find((p) => p.id === pid) || null; const cars = me ? AVD.cars(me.id) : [], w1 = info.want && cars.find((q) => q.id === info.want); if (w1) pref('av-fahren-auto-' + me.id, w1.id);
    if (info.want) AVD.taken(); mine = cars.find((q) => me && q.id === pref('av-fahren-auto-' + me.id)) || cars[0] || null; dress();
  };
  function startUi() {
    if (!AVD) return; factor = AV.C.driveScale(); SH.scale(factor); const info = AVD.info(); choose(info); badge(info.pending); sky();
    const ok = !!mine && info.ready, fresh = !me && info.ready && info.canScan; $('bstart').hidden = $('brace').hidden = !ok; $('mycar').hidden = !mine; $('nocar').hidden = !!mine; $('newp').hidden = !fresh; $('purse').hidden = !me;
    if (mine) { $('mycar').replaceChildren(thumb(mine), el('span', mine.name), el('small', 'Garage')); const q = mine; tint(q).then((h) => { if (h && mine && mine.id === q.id) dress(); }); }
    $('nocart').textContent = fresh ? 'Wie heißt du?' : !me ? 'Der Spielleiter muss dich noch reinlassen.' : me.name + ' hat noch kein Auto. ' + (info.canScan ? 'Scann ein Spielzeugauto ein, dann kannst du damit fahren.' : 'Kauf eins im Autohaus oder lass den Spielleiter deins einscannen.');
    $('bscan').textContent = fresh ? 'Los geht’s' : !me || !info.ready ? 'Mitspieler' : info.canScan ? 'Auto einscannen' : 'Zum Autohaus';
    $('bscan').onclick = () => { if (fresh) { try { AV.C.addPlayer({ name: $('newp').value }); $('newp').value = ''; startUi(); } catch (e) { say(e.message); } } else visit(!me || !info.ready ? 'crew' : info.canScan ? 'scan' : 'dealer'); };
    if (me) { $('mm').textContent = euro(live ? mirror() : mirror(localAcct(me.id))); }
    say(!info.code ? '' : alone ? 'Du fährst allein, die anderen sehen dich nicht.' : 'Zusammen mit Spielcode ' + info.code); $('bonline').textContent = info.code && alone ? 'Wieder zusammen fahren' : 'Mitspieler'; $('bonline').onclick = () => { if (info.code && alone) { alone = false; signOff(); startUi(); } else visit('crew'); };
  }
  const localAcct = (pid) => { let o = null; try { o = JSON.parse(localStorage.getItem(pid ? 'av-fahren-' + pid : SAVE)); } catch (e) { /* neu */ } return SH.load(o, w.plots.length); };
  /* Garage, Reiter „Aussehen“ */
  const look = (p, q) => {
    const fs = el('div', null, 'forms'); for (const k in FORMS) { const b = btn(FORMS[k], () => { pref('av-fahren-form-' + q.id, k); sheet.draw(); }, false, 'fm'); b.setAttribute('aria-pressed', String(k === formOf(q))); fs.append(b); } p.append(el('div', 'Bauform', 'lab'), fs);
    const cs = el('div', null, 'paints'), f = q.photoId && pref('av-fahren-foto-' + q.photoId), cols = (HEX.test(f) ? [f] : []).concat(PAINTS); cols.slice(0, 8).forEach((h, i) => { const b = btn('', () => { pref('av-fahren-farbe-' + q.id, h); sheet.draw(); }, false, 'sw'); b.style.background = h; b.setAttribute('aria-label', i === 0 && HEX.test(f) ? 'Farbe vom Foto' : 'Farbe ' + (i + 1)); b.setAttribute('aria-pressed', String(h === colOf(q))); cs.append(b); }); p.append(el('div', HEX.test(f) ? 'Lackfarbe, links die vom Foto' : 'Lackfarbe', 'lab'), cs);
    tint(q).then((h) => { if (h && sheetDef && sheetDef.title === 'Garage' && mine && mine.id === q.id) sheet.draw(); });
  };
  const urls = {}, pic = (id, seed) => { const i = document.createElement(id ? 'img' : 'i'); i.className = 'pic'; if (!id) { i.style.background = colOf({ id: seed }); return i; } i.alt = ''; if (urls[id]) i.src = urls[id]; else AVD.photo(id).then((u) => { if (u) i.src = urls[id] = u; }).catch(() => {}); return i; };
  const runKey = (info, on) => [sigNow(info), me.id, mine.id, colOf(mine), formOf(mine), on].join();
  /* nach einem Fenster: Auto verkauft, gewechselt, verbessert oder umlackiert? */
  const refit = () => {
    if (!live) return true; const info = AVD.info(); choose(info); if (live.sig !== sigNow(info) || !me || !mine) { signOff(); toMenu(); if (me && !mine) say('Du hast gerade kein Auto mehr.'); return false; }
    if (me.id !== live.pid) { const now = me; me = { id: live.pid }; signOff(); me = now; begin(false); return false; } // anderer Fahrer: eigenes Fahrgeld, eigene Shops
    const k = runKey(info, NET.online); if (k !== live.key) { if (mine.id !== live.car) pop(mine.name); live.key = k; live.car = mine.id; NET.restyle({ name: mine.name, color: colOf(mine), form: formOf(mine) }); } myTop = bonus(mine); sky(); return true;
  };
  /* Beim ersten Mal altes Fahrgeld und Läden mitnehmen, danach gilt das Kassenbuch in AutoVerse */
  const adopt = (st) => {
    const L = AV.C.driveLedger(me.id);
    if (!L || !L.imp) { if (!st.owed.imp) { const till = st.shops.reduce((a, q) => a + q.till, 0); st.owed.imp = { money: st.ts ? Math.max(0, Math.round(st.money + till - SH.START)) : 0, shops: st.shops.map((q) => ({ plot: q.plot, type: q.type, lvl: q.lvl, stock: q.stock })) }; st.shops.forEach((q) => { q.till = q.sold = 0; }); } return; }
    st.owed.imp = null; st.shops = st.shops.filter((q) => L.shops[q.plot] && L.shops[q.plot].type === q.type);
    for (const k in L.shops) { const b = L.shops[k], t = SH.TYPES.find((x) => x.id === b.type); let q = st.shops.find((x) => x.plot === +k); if (!q && t) { q = { plot: +k, type: t.id, name: t.name, lvl: b.lvl, stock: Math.min(b.stock, SH.cap(b)), till: 0, sold: 0, t: 0 }; st.shops.push(q); } if (q) q.lvl = b.lvl; }
  };
  const signOff = () => { if (live) { book(null, true); store(); syncAcct(); } NET.leave(); for (const u in others) dropOther(u); live = null; syncCars(); };
  /* Anmelden: Fahrgeld und Shops des Profils laden, online zusätzlich in die gemeinsame Welt eintreten */
  async function begin(isRace) {
    if (!AVD) return startRun(isRace); audio(); factor = AV.C.driveScale(); SH.scale(factor);
    const info = AVD.info(); choose(info); if (!mine) return startUi();
    const on = !!info.code && !alone, key = runKey(info, on); if (live && live.key === key && NET.online === on) return startRun(isRace);
    pref('av-fahren-profil', me.id);
    signOff(); $('bstart').disabled = $('brace').disabled = true; if (on) say('Verbinde …');
    try {
      saveKey = 'av-fahren-' + me.id; let st = localAcct(me.id), note = ''; if (info.mode !== 'client' || !AV.Online.pending) adopt(st);
      if (on) { await NET.connect(info, me); const srv = await NET.loadAcct(); if (srv && (srv.ts || 0) > st.ts) { const o = st.owed; st = SH.load(srv, w.plots.length); st.owed = o; adopt(st); } note = await settle(st); NET.onPlots = redraw; NET.onCars = syncCars; NET.onPos = gotPos; NET.onEnd = () => { signOff(); toMenu(); say('Das Online-Spiel wurde beendet. Deine Insel-Shops bleiben gespeichert.'); }; NET.enter({ name: mine.name, color: colOf(mine), form: formOf(mine) }); }
      myTop = bonus(mine); live = { key, sig: sigNow(info), pid: me.id, car: mine.id }; const mv = st.moves || []; delete st.moves; swap(st); mv.forEach((a) => book(a, true)); book(null, true); store(); syncAcct(); startRun(isRace); if (note) pop(note);
    } catch (e) { console.warn(e); NET.leave(); say(e.user ? e.message : 'Verbindung fehlgeschlagen.'); $('bonline').hidden = false; $('bonline').textContent = 'Allein fahren'; $('bonline').onclick = () => { alone = true; startUi(); }; }
    $('bstart').disabled = $('brace').disabled = false;
  }
  const badge = (n) => { for (const k of ['menun', 'crewn']) { $(k).textContent = n > 9 ? '9+' : n || ''; $(k).hidden = !n; } };
  /* Wetter aus AutoVerse färbt Himmel und Sicht */
  const AIR = { rain: [0x9fb6c1, 90, 330], storm: [0x8296a3, 80, 300], snow: [0xd6e3ea, 60, 260], fog: [0xd0dadc, 28, 150], gale: [0xa9c1ca, 110, 360], heat: [0xc6e3df, 150, 430], frost: [0xc3e1f0, 130, 400], hail: [0xaebfc8, 90, 320] };
  function sky() { const k = AVD && AV.C.wx().on && AV.C.world().weather, a = AIR[k] || [SKY, 150, 430]; scene.background.setHex(a[0]); scene.fog.color.setHex(a[0]); scene.fog.near = a[1]; scene.fog.far = a[2]; }
  let chT = 0;
  const changed = () => { clearTimeout(chT); chT = setTimeout(() => { badge(AVD.info().pending); if (live) { mirror(); money(); } const a = document.activeElement; if (a && /INPUT|SELECT/.test(a.tagName) || document.querySelector('.armed')) return; if (sheetDef) { const n = $('pnote').hidden; sheet.draw(); $('pnote').hidden = n; } else if (mode === 'menu' && !$('start').hidden && !$('bstart').disabled) startUi(); sky(); }, 60); };
  window.DriveGame = {
    running: () => !!live && (away || mode === 'run' || mode === 'pause'), badge, changed,
    toast: (t, bad) => { if (sheetDef) sheet.note(t, bad); else if (mode === 'run') pop(t); else say(t); },
    insets: (t, b) => { document.documentElement.style.setProperty('--st', t + 'px'); document.documentElement.style.setProperty('--sb', b + 'px'); },
    resume: () => { // zurück aus der Verwaltung
      size(); const info = AVD.info(), okCar = live && AVD.cars(live.pid).some((q) => q.id === live.car), same = live && live.sig === sigNow(info) && (!info.want || info.want === live.car);
      if (away && okCar && same) { away = false; badge(info.pending); mode = 'run'; $('hud').hidden = false; show(null); audio(); refit(); return; }
      if (live && !(okCar && same)) { signOff(); if (mode !== 'menu') toMenu(); if (!okCar) { startUi(); say('Dein letztes Auto gehört dir nicht mehr. Wähl ein anderes.'); away = false; return; } }
      if (mode === 'menu') { away = false; startUi(); }
    }
  };
  if (AVD) {
    $('netbox').hidden = false; 
    PL = window.Places({ AV, el, btn, euro, sheet, pic, look, bonus, choose, info: AVD.info, me: () => me, mine: () => mine, cars: () => me ? AVD.cars(me.id) : [], open: (k) => visit(k, sheetDef && sheetDef.at),
      setCar: (id) => pref('av-fahren-auto-' + me.id, id), setMe: (id) => { me = AVD.info().players.find((q) => q.id === id); pref('av-fahren-profil', id); } });
    $('mycar').onclick = () => visit('cars'); $('bcrew').onclick = () => visit('crew'); $('btomenu').onclick = () => leaveTo('home'); AVD.fit();
  }

  /* ---------- Steuerung: ein Daumen (oder Tastatur) ---------- */
  let tid = null, ax = 0, ay = 0; const keys = {}, REACH = 58;
  const clearTouch = () => { tid = null; input.gas = input.steer = input.brake = 0; for (const k in keys) keys[k] = false; $('stick').hidden = true; };
  const cv = $('c'), knob = $('stick').firstElementChild;
  const move = (x, y) => {
    if (x - ax > REACH) ax = x - REACH; if (ax - x > REACH) ax = x + REACH; // Mittelpunkt läuft mit, damit Gegenlenken sofort greift
    if (ay - y > 20) ay = y + 20;
    const dx = (x - ax) / REACH, dy = (y - ay) / REACH, dead = 0.08;
    input.steer = Math.abs(dx) < dead ? 0 : Math.sign(dx) * Math.pow((Math.abs(dx) - dead) / (1 - dead), 1.25);
    input.brake = clamp((dy - 0.75) / 0.35, 0, 1); input.gas = input.brake > 0 ? 0 : 1;
    const s = $('stick'); s.hidden = false; s.style.left = ax + 'px'; s.style.top = ay + 'px'; s.classList.toggle('brake', input.brake > 0); knob.style.transform = 'translate(' + clamp(dx, -1, 1) * 44 + 'px,' + clamp(dy, -0.5, 1.2) * 44 + 'px)';
  };
  cv.addEventListener('pointerdown', (e) => { if (mode !== 'run' || tid !== null) return; if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); tid = e.pointerId; try { cv.setPointerCapture(tid); } catch (_) { /* egal */ } ax = e.clientX; ay = e.clientY; move(ax, ay); });
  cv.addEventListener('pointermove', (e) => { if (e.pointerId === tid) move(e.clientX, e.clientY); });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) cv.addEventListener(n, (e) => { if (e.pointerId === tid) clearTouch(); });
  for (const n of ['touchstart', 'touchmove']) cv.addEventListener(n, (e) => e.preventDefault(), { passive: false });
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  const KEY = { ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r' };
  const keyIn = () => { if (tid !== null) return; input.gas = keys.u && !keys.d ? 1 : 0; input.brake = keys.d ? 1 : 0; input.steer = (keys.r ? 1 : 0) - (keys.l ? 1 : 0); };
  addEventListener('keydown', (e) => { if (KEY[e.code] && mode === 'run') { keys[KEY[e.code]] = true; keyIn(); e.preventDefault(); } if (e.code === 'Escape') pause(); });
  addEventListener('keyup', (e) => { if (KEY[e.code]) { keys[KEY[e.code]] = false; keyIn(); } });

  /* ---------- Fahrphysik: vereinfachtes Reifenmodell ----------
     Reifen können nur eine begrenzte Kraft übertragen (GRIP). Wer zu schnell einlenkt, rutscht über die Vorderräder oder
     driftet, statt wie auf Schienen abzubiegen. Gewicht, Motor, Bremse und Hang wirken als Beschleunigungen in m/s². */
  let hitT = 0, slip = 0, shake = 0;
  const GRIP = { road: 25, grass: 15 }, HILL = 19;
  const crunch = (k) => { if (!ac) return; const n = (ac.sampleRate * 0.35) | 0, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2.6); const q = ac.createBufferSource(), g = ac.createGain(), l = ac.createBiquadFilter(); q.buffer = b; l.type = 'lowpass'; l.frequency.value = 900 + 2600 * k; g.gain.value = 0.25 + 0.65 * k; q.connect(l); l.connect(g); g.connect(master); q.start(); };
  const thud = (v, nx, nz, metal) => { // Aufprall: Gewicht nickt nach vorn, Kamera wackelt, Krach und Staub oder Funken
    const k = Math.min(1, v / 24), fx = Math.sin(c.h), fz = Math.cos(c.h); c.sus.vp += (nx * fx + nz * fz) * -3.4 * k; c.sus.vr += (nx * fz - nz * fx) * 3 * k; c.sus.vy -= 2 * k; shake = Math.max(shake, k); if (hitT > 0) return; hitT = 0.3; crunch(k); tone(70, 0, 0.16 + k * 0.12, 'square', 0.12 + 0.25 * k); if (v > 6) for (let i = 0; i < (metal ? 10 : 5); i++) puff(c.x - nx * 1.6, c.y + 1, c.z - nz * 1.6, metal ? 4 + Math.random() * 5 : 3, metal ? [0xffd23c, 0xff8a1f, 0xfff3c0][i % 3] : 0xe8dcc0, metal ? 0.38 : 0.6); };
  /* Das Auto ist zum Anstoßen ein Kasten aus drei Kreisen hintereinander, damit Front, Seite und Heck stimmen */
  const DISC = [1.4, 0, -1.4], CR = 1.24, INERT = 2.9;
  const turn = (jx, jz, rx, rz) => (jx * rz - jz * rx) / INERT; // Drehung durch einen Stoß am Punkt r neben der Mitte
  const daze = (J) => { if (J > 5) c.daze = Math.max(c.daze || 0, Math.min(0.9, J * 0.05)); }; // kurz schleudern, bevor die Reifen wieder greifen
  /* Stoß gegen etwas Festes am Punkt r (von der Mitte aus), n zeigt vom Hindernis weg */
  const wall = (nx, nz, pen, rx, rz, e) => {
    c.x += nx * pen; c.z += nz * pen; const vx = c.vx + c.w * rz, vz = c.vz - c.w * rx, vn = vx * nx + vz * nz; if (vn >= 0) return 0;
    const arm = nx * rz - nz * rx, J = -(1 + e) * vn / (1 + arm * arm / INERT), tx = -nz, tz = nx, vt = vx * tx + vz * tz, F = -Math.sign(vt) * Math.min(Math.abs(vt) * 0.4, J * 0.22), jx = nx * J + tx * F, jz = nz * J + tz * F;
    c.vx += jx; c.vz += jz; c.w = clamp(c.w + turn(jx, jz, rx, rz), -5, 5); if (J > 4) { daze(J); thud(J, nx, nz); } return J; };
  const discs = (fn) => { for (const d of DISC) fn(c.x + Math.sin(c.h) * d, c.z + Math.cos(c.h) * d); };
  const hitSolid = (o) => {
    if ((c.x - o.x) ** 2 + (c.z - o.z) ** 2 > (o.r * 1.45 + 4) ** 2) return;
    discs((x, z) => { let dx = x - o.x, dz = z - o.z, nx, nz, d;
      if (!o.hx) { d = Math.hypot(dx, dz) || 0.01; if (d > o.r + CR) return; nx = dx / d; nz = dz / d; d -= o.r; }
      else { const k = Math.cos(o.ry), q = Math.sin(o.ry), lx = dx * k - dz * q, lz = dx * q + dz * k, px = clamp(lx, -o.hx, o.hx), pz = clamp(lz, -o.hz, o.hz); let ex = lx - px, ez = lz - pz; d = Math.hypot(ex, ez); if (d > CR) return;
        if (d < 1e-6) { const ox = o.hx - Math.abs(lx), oz = o.hz - Math.abs(lz); if (ox < oz) { ex = Math.sign(lx) || 1; ez = 0; d = -ox; } else { ex = 0; ez = Math.sign(lz) || 1; d = -oz; } } else { ex /= d; ez /= d; } nx = ex * k + ez * q; nz = -ex * q + ez * k; }
      wall(nx, nz, CR - d, x - nx * CR - c.x, z - nz * CR - c.z, 0.2); }); };
  /* Zaun oder Schild: langsam bleibt man hängen, mit Tempo bricht es */
  const hitThin = (o, need, smash, loss) => { if (o.down || o.off || c.y > o.y + 1.4 || (c.x - o.x) ** 2 + (c.z - o.z) ** 2 > 64) return;
    discs((x, z) => { if (o.down) return; const d = segD(o, x, z); if (d > CR + 0.1) return; const nx = (x - segP[0]) / (d || 1), nz = (z - segP[1]) / (d || 1), rx = segP[0] - c.x, rz = segP[1] - c.z, vn = -((c.vx + c.w * rz) * nx + (c.vz - c.w * rx) * nz);
      if (vn > need) { smash(o, c.vx, c.vz); const J = Math.min(vn, loss); c.vx += nx * J; c.vz += nz * J; c.w += turn(nx * J, nz * J, rx, rz) * 0.5; thud(vn * 0.6, nx, nz); clack(1.2); } else wall(nx, nz, CR + 0.1 - d, rx, rz, 0.15); }); };
  /* Auto gegen Auto: Jeder rechnet sein eigenes Auto und schickt dem anderen den Stoß mit. Wer ihn schon selbst bemerkt hat, wertet ihn nicht doppelt. */
  let hitNo = (Math.random() * 1e4) | 0, hitMsg = '', hitUntil = 0;
  const takeHit = (o, jx, jz, dw) => { if (mode !== 'run' || c.wet > 0 || performance.now() - (o.hitT || -1e4) < 900) return; o.hitT = performance.now(); const J = Math.hypot(jx, jz) || 0.01; c.vx += jx; c.vz += jz; c.w = clamp(c.w + dw, -5, 5); daze(J); thud(J, jx / J, jz / J, true); crashes.push([+o.t.toFixed(0), 'gemeldet', +J.toFixed(1)]); };
  const crashes = [];
  const hitCar = (o, u) => {
    if (!o.g.visible || Math.abs(c.y - o.py) > 2.2 || (c.x - o.px) ** 2 + (c.z - o.pz) ** 2 > 36) return;
    let best = null; for (const i of DISC) for (const j of DISC) { const ax = c.x + Math.sin(c.h) * i, az = c.z + Math.cos(c.h) * i, bx = o.px + Math.sin(o.ph) * j, bz = o.pz + Math.cos(o.ph) * j, dx = ax - bx, dz = az - bz, d = Math.hypot(dx, dz); if (d < CR * 2 && (!best || d < best.d)) best = { d, nx: d > 0.01 ? dx / d : 1, nz: d > 0.01 ? dz / d : 0, x: (ax + bx) / 2, z: (az + bz) / 2 }; }
    if (!best) return; const { nx, nz } = best, still = !!(o.f & 4), pen = Math.min(CR * 2 - best.d, 0.12); c.x += nx * pen * (still ? 1 : 0.5); c.z += nz * pen * (still ? 1 : 0.5); if (!still) { o.px -= nx * pen * 0.5; o.pz -= nz * pen * 0.5; }
    const rx = best.x - c.x, rz = best.z - c.z, sx = best.x - o.px, sz = best.z - o.pz, vx = c.vx + c.w * rz - o.vx - o.w * sz, vz = c.vz - c.w * rx - o.vz + o.w * sx, vn = vx * nx + vz * nz; if (vn >= 0) return;
    const a1 = nx * rz - nz * rx, a2 = nx * sz - nz * sx, J = -1.5 * vn / (1 + a1 * a1 / INERT + (still ? 0 : 1 + a2 * a2 / INERT)), tx = -nz, tz = nx, vt = vx * tx + vz * tz, F = -Math.sign(vt) * Math.min(Math.abs(vt) * 0.25, J * 0.3), jx = nx * J + tx * F, jz = nz * J + tz * F, dw = still ? 0 : turn(-jx, -jz, sx, sz), now = performance.now();
    c.vx += jx; c.vz += jz; c.w = clamp(c.w + turn(jx, jz, rx, rz), -5, 5); if (!still) { o.vx -= jx; o.vz -= jz; o.w = clamp(o.w + dw, -5, 5); }
    o.x = o.px; o.z = o.pz; o.h = o.ph; o.t = now;
    if (J > 2.5) { daze(J); thud(J, nx, nz, true); if (now - (o.hitT || -1e4) > 900) { const q = (n) => Math.round(n * 10) / 10; hitNo = (hitNo + 1) % 1e4; hitMsg = [hitNo, u.slice(0, 5), q(-jx), q(-jz), q(dw)].join(); hitUntil = now + 700; o.hold = now + 380; crashes.push([+now.toFixed(0), 'gesehen', +J.toFixed(1)]); } o.hitT = now; } };
  function step(dt) {
    if (c.wet > 0) { c.wet -= dt; c.y -= dt * 2.5; if (c.wet <= 0) { let i = w.nearest(c.safe.x, c.safe.z), k = i; for (let g = 0; g < 4 && fld.next[k] >= 0; g++) k = fld.next[k]; const a = w.nodes[i], b = w.nodes[k]; placeCar(a.x, a.z, k === i ? c.safe.h : Math.atan2(b.x - a.x, b.z - a.z)); camH = c.h; snapCam(); } return; } // zurück auf die Straße, Blick Richtung Ziel
    const road = w.roadDist(c.x, c.z) < WD_ROAD, fx = Math.sin(c.h), fz = Math.cos(c.h);
    let f = c.vx * fx + c.vz * fz, s = c.vx * fz - c.vz * fx; // vorwärts / seitlich
    const a = Math.abs(f), top = (road ? 35 : 24) + myTop, g = (road ? GRIP.road : GRIP.grass) * (1 - 0.86 * Math.min(1, (c.daze || 0) * 2.6)), f0 = f, dz = Math.min(1, (c.daze || 0) * 2.6); c.daze = Math.max(0, (c.daze || 0) - dt);
    c.steer += (input.steer - c.steer) * Math.min(1, dt * (Math.abs(input.steer) < Math.abs(c.steer) ? 13 : 8)); // einlenken mit etwas Gewicht, zurück geht schneller
    if (!c.air) {
      let push = 0; // Längskraft
      if (input.brake) push = f > 0.5 ? -31 : f > -9 ? -11 : 0;
      else if (input.gas) push = f < -0.5 ? 26 : f < top ? 19 * Math.pow(1 - Math.min(1, a / top), 0.55) + 1.5 : 0; // unten kräftig, oben zäh
      push *= input.brake || input.gas ? input.brake || 1 : 0;
      if (!input.gas && !input.brake) push = -Math.sign(f) * Math.min(a * 6, 3.5 + a * 0.16); // Motorbremse
      if (f > top) push -= (f - top) * 1.6; if (!road) push -= Math.sign(f) * Math.min(a, 2.2 + a * 0.05); // Gras bremst
      push -= Math.sign(f) * Math.abs(c.steer) * Math.min(1, a / 20) * 12; // eingeschlagene Räder kosten Tempo, so passt die Kurve auch mit Dauergas
      const e = 1.4, gx = (ground(c.x + e, c.z) - ground(c.x - e, c.z)) / (2 * e), gz = (ground(c.x, c.z + e) - ground(c.x, c.z - e)) / (2 * e), up = clamp(gx * fx + gz * fz, -0.9, 0.9);
      if (!input.gas && !input.brake && a < 1.2) f = 0; // steht: Handbremse, damit das Auto am Hang nicht wegrollt
      else { push -= up * (up > 0 && input.gas ? HILL * 0.62 : HILL); f += push * dt; if (input.brake && f0 > 0.5 && f < 0) f = 0; }
      // Drehen: langsam durch den Radeinschlag, schnell durch die Haftung begrenzt
      const lim = 1.18 * g * (input.brake ? 0.85 : 1) / Math.max(6, a), sl = s * Math.sign(c.steer), want = -c.steer * Math.min(2.5 * Math.min(1, a / 7), lim) * Math.sign(f || 1) * (sl > 0 ? 1 - Math.min(0.55, sl / (a + 6) * 1.5) : 1);
      c.w += (want - c.w) * Math.min(1, dt * (road ? 9 : 6) * (1 - 0.8 * dz)); c.h += c.w * dt;
      const pull = clamp(s * 11, -g, g); s -= Math.abs(pull * dt) > Math.abs(s) ? s : pull * dt; // Seitenkraft der Reifen, höchstens GRIP
      if (Math.abs(s) > 3) f -= Math.sign(f) * Math.min(4, Math.abs(s) * 0.35) * dt; // quer rutschen kostet Tempo
      c.ax += ((f - f0) / dt - c.ax) * Math.min(1, dt * 14); c.ay += (c.w * f - c.ay) * Math.min(1, dt * 12);
    } else { c.w += (-c.steer * 0.9 - c.w) * Math.min(1, dt * 2); c.h += c.w * dt; c.ax *= 1 - Math.min(1, dt * 6); c.ay *= 1 - Math.min(1, dt * 6); }
    slip = Math.abs(s);
    if (!c.air) { c.vx = fx * f + fz * s; c.vz = fz * f - fx * s; } // in der Luft bleibt die Flugrichtung
    c.x += c.vx * dt; c.z += c.vz * dt;
    for (const r of ramps) { const q = onRamp(r, c.x, c.z); if (!q || q.y - c.y < 0.9) continue; const sg = Math.sign(q.v) || 1, nx = r.c * sg, nz = -r.s * sg; wall(nx, nz, RW - Math.abs(q.v), -nx * CR, -nz * CR, 0.2); } // Schanze von der Seite
    for (const o of solids) if (!o.off) hitSolid(o);
    for (const o of fences) hitThin(o, 5.5, breakFence, 3.6);
    for (const o of signs) hitThin(o, 6, fellSign, 4);
    // Brückengeländer
    const bi = w.nearest(c.x, c.z), bn = w.nodes[bi]; if (bn.bridge && !c.air) { const l = Math.hypot(bn.dx, bn.dz), nx = bn.dz / l, nz = -bn.dx / l; discs((x, z) => { const o = (x - bn.x) * nx + (z - bn.z) * nz, sg = Math.sign(o), pen = Math.abs(o) + CR - 6.1; if (pen > 0 && pen < 2.2) wall(-nx * sg, -nz * sg, pen, x + nx * sg * CR - c.x, z + nz * sg * CR - c.z, 0.12); }); }
    for (const u in others) hitCar(others[u], u);
    // Kistenstapel
    for (const t of towers) if (!t.down && (t.x - c.x) ** 2 + (t.z - c.z) ** 2 < 16 && c.y < w.at(t.x, t.z) + 5) { const d2 = Math.min(...DISC.map((d) => (c.x + Math.sin(c.h) * d - t.x) ** 2 + (c.z + Math.cos(c.h) * d - t.z) ** 2)); if (d2 > 7.6) continue; breakTower(t, c.vx, c.vz); c.vx *= 0.86; c.vz *= 0.86; c.sus.vp -= 1.6; shake = Math.max(shake, 0.35); clack(1); }
    trees.forEach((t) => { if (!t.hit && (t.x - c.x) ** 2 + (t.z - c.z) ** 2 < 9 && c.y < t.y + 4 && DISC.some((d) => (c.x + Math.sin(c.h) * d - t.x) ** 2 + (c.z + Math.cos(c.h) * d - t.z) ** 2 < (CR + 0.5) ** 2)) { const sp = Math.hypot(c.vx, c.vz); if (sp < 5) { hitSolid({ x: t.x, z: t.z, r: 0.5 * t.s }); return; } fellTree(t, c.vx, c.vz); c.vx *= 0.7; c.vz *= 0.7; thud(sp * 0.45, -c.vx / sp, -c.vz / sp); tone(180, 0, 0.1, 'square', 0.18); } });
    hitT -= dt;
    // Boden, Sprung
    const gr = ground(c.x, c.z); c.vy -= 32 * dt; const ny = c.y + c.vy * dt;
    if (ny > gr + (c.air ? 0 : 0.06)) { c.y = ny; c.air = true; }
    else { if (c.air && c.vy < -7) { c.sus.vy += c.vy * 0.24; c.sus.vp += 1.2; shake = Math.max(shake, Math.min(0.5, -c.vy * 0.02)); c.vx *= 0.95; c.vz *= 0.95; for (let i = 0; i < 6; i++) puff(c.x, gr + 0.3, c.z, 2, 0xf1e2bd); tone(110, 0, 0.09, 'triangle', 0.3); } const v = (gr - c.y) / dt; if (!c.air) c.sus.vy -= clamp(v - c.vy, -9, 9) * 0.05; c.vy = c.air ? 0 : clamp(v, -30, 14); c.y = gr; c.air = false; }
    if (c.y < -0.7) { c.wet = 0.9; for (let i = 0; i < 16; i++) puff(c.x, 0.3, c.z, 6 + Math.random() * 6, 0xe8fbff, 1.4); pop('Platsch!'); tone(240, 0, 0.3, 'sine', 0.35); }
    else if (road && !c.air && Math.abs(f) > 2 && w.roadDist(c.x, c.z) < 3.5) { const n = w.nodes[w.nearest(c.x, c.z)]; if (!c.safe || Math.hypot(n.x - c.safe.x, n.z - c.safe.z) > 12) c.safe = { x: n.x, z: n.z, h: c.h }; }
  }
  const WD_ROAD = w.ROAD + 1;

  /* ---------- Darstellung ---------- */
  /* Blick aufs Gebäude, während unten das Fenster offen ist */
  let shot = null, parkB = 0;
  const lift = () => { const W = innerWidth, H = innerHeight; if (shot && W < H) cam.setViewOffset(W, H, 0, H * 0.31, W, H); else if (shot) cam.setViewOffset(W, H, W * 0.24, 0, W, H); else if (cam.view) cam.clearViewOffset(); };
  const shoot = (p) => { const far = p.kind === 'castle' ? 62 : p.kind === 'light' || p.kind === 'tower' ? 52 : p.kind ? 40 : 30, a0 = Math.atan2(p.x - p.bx, p.z - p.bz), free = (a) => !trees.some((t) => { const u = (t.x - p.bx) * Math.sin(a) + (t.z - p.bz) * Math.cos(a), v = Math.abs((t.x - p.bx) * Math.cos(a) - (t.z - p.bz) * Math.sin(a)); return u > 8 && u < far + 3 && v < 3 + (far - u) * 0.12; }), a = a0 + ([0.35, -0.35, 0.15, -0.15, 0.55, -0.55, 0.8, -0.8].find((d) => free(a0 + d)) || 0), y = w.at(p.bx, p.bz), x = p.bx + Math.sin(a) * far, z = p.bz + Math.cos(a) * far, h = p.kind === 'castle' ? 9 : p.kind === 'light' || p.kind === 'tower' ? 8 : 4;
    shot = { t: matchMedia('(prefers-reduced-motion:reduce)').matches ? 0.99 : 0, p0: cam.position.clone(), q0: cam.quaternion.clone(), p1: new T3.Vector3(x, Math.max(y + far * 0.28, w.at(x, z) + 4), z), look: new T3.Vector3(p.bx, y + h, p.bz) };
    const f = cam.fov; cam.fov = 55; cam.position.copy(shot.p1); cam.lookAt(shot.look); shot.q1 = cam.quaternion.clone(); shot.f0 = f; lift(); };
  const glide = (dt) => { shot.t = Math.min(1, shot.t + dt / 0.7); const e = 1 - Math.pow(1 - shot.t, 3); cam.position.lerpVectors(shot.p0, shot.p1, e); cam.quaternion.copy(shot.q0).slerp(shot.q1, e); cam.fov = shot.f0 + (55 - shot.f0) * e; cam.updateProjectionMatrix(); };
  const unshoot = () => { if (!shot) return; shot = null; lift(); snapCam(); };
  const snapCam = () => { camP.set(c.x - Math.sin(camH) * 13, c.y + 7, c.z - Math.cos(camH) * 13); camL.set(c.x, c.y + 2, c.z); };
  const mini = $('mini').getContext('2d'), mbg = document.createElement('canvas'); mbg.width = mbg.height = 208; { const g = mbg.getContext('2d'); g.fillStyle = '#3aa7c9'; g.fillRect(0, 0, 208, 208); g.globalAlpha = 0.9; g.drawImage(groundCv, 0, 0, 208, 208); g.globalAlpha = 1; g.strokeStyle = '#fff'; g.lineWidth = 4; g.lineJoin = 'round'; for (const r of w.roads) { g.beginPath(); r.pts.forEach((p) => g.lineTo(p.x / w.W * 208, p.z / w.W * 208)); if (r.closed) g.closePath(); g.stroke(); } }
  function drawMini() {
    const k = 208 / w.W; mini.drawImage(mbg, 0, 0); if (!fld) return;
    mini.strokeStyle = '#d8321f'; mini.lineWidth = 6; mini.lineJoin = 'round'; mini.beginPath(); mini.moveTo(c.x * k, c.z * k); for (let i = w.nearest(c.x, c.z), g = 0; i >= 0 && g < 900; i = fld.next[i], g++) mini.lineTo(w.nodes[i].x * k, w.nodes[i].z * k); mini.stroke();
    if (!race) w.plots.forEach((p, i) => { const q = shopAt(i); mini.fillStyle = rival(i) ? '#7d6bb0' : !q ? '#fff6e3' : q.stock ? '#2f7d5b' : '#d8321f'; mini.strokeStyle = '#3b2415'; mini.lineWidth = 2; mini.fillRect(p.bx * k - 6, p.bz * k - 6, 12, 12); mini.strokeRect(p.bx * k - 6, p.bz * k - 6, 12, 12); });
    mini.fillStyle = '#ffdf4d'; mini.strokeStyle = '#3b2415'; mini.lineWidth = 3; mini.beginPath(); mini.arc(target.x * k, target.z * k, 9, 0, 7); mini.fill(); mini.stroke();
    for (const u in others) { const o = others[u]; if (!o.g.visible) continue; mini.fillStyle = NET.cars[u] && hexOf(NET.cars[u].c) ? '#' + hexOf(NET.cars[u].c).toString(16).padStart(6, '0') : '#000'; mini.strokeStyle = '#fff'; mini.lineWidth = 3; mini.beginPath(); mini.arc(o.px * k, o.pz * k, 7, 0, 7); mini.fill(); mini.stroke(); }
    mini.strokeStyle = '#3b2415'; mini.lineWidth = 3; mini.save(); mini.translate(c.x * k, c.z * k); mini.rotate(-c.h); mini.fillStyle = '#fff'; mini.beginPath(); mini.moveTo(0, 13); mini.lineTo(9, -9); mini.lineTo(-9, -9); mini.closePath(); mini.fill(); mini.stroke(); mini.restore();
  }
  function pose(dt) {
    const e = 1.7;
    if (c.air) n3.set(0, 1, 0); else n3.set(ground(c.x - e, c.z) - ground(c.x + e, c.z), 2 * e, ground(c.x, c.z - e) - ground(c.x, c.z + e)).normalize();
    c.up.lerp(n3, Math.min(1, dt * (c.air ? 2 : 14))).normalize();
    fw.set(Math.sin(c.h), 0, Math.cos(c.h)); rt.crossVectors(c.up, fw).normalize(); fw.crossVectors(rt, c.up);
    M.makeBasis(rt, c.up, fw); car.quaternion.setFromRotationMatrix(M); car.position.set(c.x, c.y, c.z);
    const f = c.vx * Math.sin(c.h) + c.vz * Math.cos(c.h); 
    // Federung: Feder und Dämpfer für Höhe, Nicken und Wanken; das Gewicht geht beim Bremsen nach vorn, in Kurven nach außen
    const S = c.sus, n = Math.max(1, Math.ceil(dt / 0.012)), h = dt / n, tp = clamp(-c.ax * 0.0042, -0.085, 0.12), tr = c.air ? 0 : clamp(c.ay * 0.0042, -0.13, 0.13), rough = !c.air && w.roadDist(c.x, c.z) > WD_ROAD ? Math.min(1, Math.abs(f) / 16) : 0;
    for (let i = 0; i < n; i++) { S.vy += (-S.y * 210 - S.vy * 15) * h; S.y = clamp(S.y + S.vy * h, -0.32, 0.22); S.vp += ((tp - S.p) * 130 - S.vp * 13) * h; S.p = clamp(S.p + S.vp * h, -0.2, 0.24); S.vr += ((tr - S.r) * 120 - S.vr * 12) * h; S.r = clamp(S.r + S.vr * h, -0.2, 0.2); }
    body.position.y = S.y + (mode === 'run' ? Math.sin(clockT * 34) * 0.01 + Math.sin(c.x * 1.9 + c.z * 1.3) * 0.05 * rough : 0); body.rotation.z = S.r + Math.sin(c.x * 1.1 - c.z * 1.7) * 0.022 * rough; body.rotation.x = S.p;
    wheels.forEach((r) => { r.rotation.x += f * dt / 0.62; }); fronts.forEach((g) => { g.rotation.y = -c.steer * 0.5; });
    return f;
  }
  function world(dt) {
    let any = false;
    planks.forEach((k, i) => { if (!k.live) return; any = true; k.v.y -= 30 * dt; k.p.addScaledVector(k.v, dt); const g = w.at(k.p.x, k.p.z) + 0.8; const al = k.a.length(); if (al > 0.01) k.q.premultiply(Q.setFromAxisAngle(V.copy(k.a).divideScalar(al), al * dt)); if (k.p.y < g) { k.p.y = g; k.v.y = Math.abs(k.v.y) * 0.35; k.v.x *= 0.6; k.v.z *= 0.6; k.a.multiplyScalar(0.5); if (k.v.lengthSq() < 1.2) { k.live = false; E.setFromQuaternion(k.q, 'YXZ'); k.q.setFromEuler(E.set(0, E.y, 0)); } } plankM.setMatrixAt(i, M.compose(k.p, k.q, ONE)); });
    if (any) plankM.instanceMatrix.needsUpdate = true;
    const gone = (o) => { o.t += dt; return o.t > 15 && Math.hypot(o.x - c.x, o.z - c.z) > 90; };
    for (const f of fences) { if (!f.down) continue; for (const o of f.bits) { if (!o.live) continue; o.v.y -= 30 * dt; o.p.addScaledVector(o.v, dt); const g = w.at(o.p.x, o.p.z) + 0.12, al = o.a.length(); if (al > 0.01) o.q.premultiply(Q.setFromAxisAngle(V.copy(o.a).divideScalar(al), al * dt)); if (o.p.y < g) { o.p.y = g; o.v.y = Math.abs(o.v.y) * 0.32; o.v.x *= 0.6; o.v.z *= 0.6; o.a.multiplyScalar(0.5); if (o.v.lengthSq() < 1) { o.live = false; E.setFromQuaternion(o.q, 'YXZ'); o.q.setFromEuler(E.set(0, E.y, 0)); } } putBit(o); } if (gone(f)) setFence(f); }
    for (const o of signs) { if (!o.down) continue; if (o.f < 1) { o.f = Math.min(1, o.f + dt * (1.5 + o.f * 7)); o.pv.quaternion.setFromAxisAngle(o.dir, o.f * 1.47); } if (gone(o)) setSign(o); }
    towers.forEach((t) => { if (t.down) { t.t += dt; if (t.t > 15 && Math.hypot(t.x - c.x, t.z - c.z) > 90) setTower(t); } });
    trees.forEach((t, i) => { if (!t.hit) return; t.t += dt; if (t.f < 1) { t.f = Math.min(1, t.f + dt * (1.2 + t.f * 6)); putTree(t, i); } else if (t.t > 15 && Math.hypot(t.x - c.x, t.z - c.z) > 90) { t.f = 0; t.hit = false; putTree(t, i); } });
    puffs.forEach((p, i) => { if (p.l > 0) { p.l -= dt; p.v.y -= 9 * dt; p.p.addScaledVector(p.v, dt); } const s = p.l > 0 ? Math.sin(Math.min(1, p.l / 0.7) * Math.PI) * p.s + 0.01 : 0.0001; dust.setMatrixAt(i, M.compose(p.p, Q.identity(), V.set(s, s, s))); }); dust.instanceMatrix.needsUpdate = true;
    scene.userData.sea.offset.set(clockT * 0.03, Math.sin(clockT * 0.4) * 0.1);
  }
  function camera(dt, f) {
    if (mode === 'menu') { const a = clockT * 0.12 + 2.5, x = c.x, z = c.z; cam.position.set(x + Math.sin(a) * 20, Math.max(w.at(x + Math.sin(a) * 20, z + Math.cos(a) * 20) + 3, c.y + 7), z + Math.cos(a) * 20); cam.lookAt(x, c.y + (cam.aspect < 1 ? 0.5 : 2), z); return; }
    const vel = Math.hypot(c.vx, c.vz), dir = f > 6 ? Math.atan2(c.vx, c.vz) : c.h; let d = dir - c.h; d = c.h + Math.atan2(Math.sin(d), Math.cos(d)) * 0.5 * Math.min(1, vel / 18) - camH; d = Math.atan2(Math.sin(d), Math.cos(d)); camH += d * Math.min(1, dt * 4.2); // im Drift schaut die Kamera halb in Fahrtrichtung
    parkB += ((mode === 'run' && near !== null && Math.abs(f) < 7 ? 1 : 0) - parkB) * Math.min(1, dt * 1.6); let back = 11.5 + Math.abs(f) * 0.07 + parkB * 8; // Kamera rückt näher, statt in Gebäuden zu stecken
    const hit = (d) => solids.some((o) => !o.off && Math.hypot(c.x - Math.sin(camH) * d - o.x, c.z - Math.cos(camH) * d - o.z) < o.r + 1.2);
    let lim = 4; while (lim < back && !hit(lim)) lim += 0.5; lim = Math.min(lim, back); camB = lim < camB ? lim : camB + (lim - camB) * Math.min(1, dt * 3); back = camB;
    const tx = c.x - Math.sin(camH) * back, tz = c.z - Math.cos(camH) * back, ty = Math.max(c.y + 6.2 + parkB * 5, ground(tx, tz) + 3.2);
    camP.x = tx; camP.z = tz; camP.y += (ty - camP.y) * Math.min(1, dt * 7); cam.position.copy(camP);
    camL.set(c.x + Math.sin(camH) * 9, 0, c.z + Math.cos(camH) * 9); const ly = c.y + 1.6; c.ly = c.ly === undefined ? ly : c.ly + (ly - c.ly) * Math.min(1, dt * 9); camL.y = c.ly; if (shake > 0.01) { shake *= Math.exp(-dt * 7); cam.position.x += Math.sin(clockT * 71) * shake * 0.45; cam.position.y += Math.sin(clockT * 83) * shake * 0.45; } cam.lookAt(camL);
    const fv = (cam.aspect < 1 ? 70 : 56) + Math.min(9, Math.abs(f) * 0.24); if (Math.abs(cam.fov - fv) > 0.05) { cam.fov += (fv - cam.fov) * Math.min(1, dt * 4); cam.updateProjectionMatrix(); }
  }
  let pr = Math.min(2, devicePixelRatio || 1);
  const size = () => { const W = innerWidth, H = innerHeight; if (!W || !H) return; // gerade ausgeblendet
    rend.setPixelRatio(pr); rend.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix(); lift(); if (sheetDef) rend.render(scene, cam); }; addEventListener('resize', size); size();

  let slow = 0, dustT = 0, hudT = 0;
  function tick(dt) {
    clockT += dt; let f = 0;
    if (mode === 'run') {
      const n = Math.max(1, Math.ceil(dt * 100)); for (let i = 0; i < n; i++) step(dt / n);
      time -= dt; if (!race) { shopTick(dt); if (time <= 0 && !late) { late = true; if (carrying && !goods) pop('Eilbonus weg'); } } f = pose(dt); world(dt);
      if (c.wet <= 0 && Math.hypot(target.x - c.x, target.z - c.z) < 9 && c.y < w.at(target.x, target.z) + 6) reach();
      dustT -= dt; if (!c.air && c.wet <= 0 && dustT <= 0 && (slip > 4.5 || (w.roadDist(c.x, c.z) > WD_ROAD && Math.abs(f) > 8))) { dustT = 0.045; puff(c.x - Math.sin(c.h) * 2, c.y + 0.3, c.z - Math.cos(c.h) * 2, 2, slip > 4.5 && w.roadDist(c.x, c.z) < WD_ROAD ? 0xf4f4f4 : 0xe6d49c, 0.8); }
      // Pfeil zeigt entlang der Straße, nicht durch den Berg
      let i = w.nearest(c.x, c.z); const td = Math.hypot(target.x - c.x, target.z - c.z), d0 = fld.dist[i]; while (fld.next[i] >= 0 && d0 - fld.dist[i] < 26) i = fld.next[i]; const q = td < 30 ? target : w.nodes[i];
      chev.visible = true; guide(); const da = Math.atan2(q.x - c.x, q.z - c.z) - camH; $('way').style.transform = 'rotate(' + -da + 'rad)';
      mark.children[0].scale.setScalar(1 + Math.sin(clockT * 5) * 0.04);
      hudT -= dt; if (hudT <= 0) { hudT = 0.1; const t = Math.max(0, Math.ceil(time)); const timed = race || (carrying && !goods); $('clock').style.visibility = timed && (race || !late) ? '' : 'hidden'; $('clock').textContent = t; $('clock').classList.toggle('low', t <= (race ? 10 : 5)); $('jobd').textContent = Math.round(Math.max(td, d0) / 5) * 5 + ' m' + (carrying && !goods ? ', bringt ' + euro(late ? Math.round(pay / 20) * 10 : pay) : goods && carrying ? ', ' + goods.n + ' Kisten' : ''); drawMini(); }
      if (engG) { const a = Math.abs(f), g = a % 13 / 13; eng.frequency.setTargetAtTime(48 + g * 42 + a * 1.3, ac.currentTime, 0.05); flt.frequency.setTargetAtTime(260 + a * 16, ac.currentTime, 0.08); engG.gain.setTargetAtTime(input.gas ? 0.13 : 0.06, ac.currentTime, 0.08); }
      if (race && time <= 0) endRun();
    } else if (mode === 'menu') { pose(dt); world(dt); chev.visible = false; }
    mark.visible = mode !== 'menu' && !shot;
    if (NET.online) { moveOthers(dt); acctT += dt; if (acctT > 15) syncAcct();
      const v = Math.hypot(c.vx, c.vz) > 0.4, q = (n) => Math.round(n * 10) / 10; NET.sendPos(performance.now(), [q(c.x), q(c.z), q(c.y), Math.round(((c.h % 6.2832) + 6.2832) % 6.2832 * 100) / 100, v ? q(c.vx) : 0, v ? q(c.vz) : 0, v && mode === 'run' ? q(c.w) : 0, (c.air ? 1 : 0) + (carrying ? 2 : 0) + (mode === 'run' ? 0 : 4)], performance.now() < hitUntil ? hitMsg : '', Object.values(others).some((o) => o.g.visible && Math.hypot(o.px - c.x, o.pz - c.z) < 22)); }
    if (shot) { if (shot.t < 1) glide(dt); } else if (mode !== 'pause') camera(dt, f);
    sun.position.set(c.x + SUN.x, c.y + SUN.y, c.z + SUN.z); sun.target.position.set(c.x, c.y, c.z);
  }
  let last = 0, manual = false;
  function frame(t) {
    if (manual) return; requestAnimationFrame(frame); const raw = (t - last) / 1000; last = t; if (raw <= 0) return;
    if (mode === 'run' && raw < 0.5) { fps.n++; fps.t += raw; slow = slow * 0.97 + raw * 0.03; // zu langsam: erst Auflösung, dann Schatten reduzieren
      if (fps.n % 90 === 0 && slow > 0.024) { if (pr > 1.01) { pr = Math.max(1, pr - 0.35); size(); } else if (rend.shadowMap.enabled) { rend.shadowMap.enabled = false; sun.castShadow = false; scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; }); } } }
    const busyCam = shot && shot.t < 1; tick(Math.min(raw, 0.06)); if (mode !== 'pause' || NET.online || busyCam) rend.render(scene, cam);
  }
  $('bstart').disabled = $('brace').disabled = false; $('bstart').textContent = 'Losfahren'; if (AVD) startUi(); if (document.fonts && document.fonts.load) document.fonts.load('600 40px Fredoka').then(() => save.shops.concat(w.plots.map((p, i) => ({ plot: i }))).forEach((q) => drawPlot(q.plot))).catch(() => {}); // Schilder mit geladener Schrift neu malen
  requestAnimationFrame(frame);
  // Nur für Tests: Uhr anhalten und Einzelbilder rechnen
  window.__drive = { crashes, fences, signs, solids, visit: (k, n) => visit(k, w.places.find((q) => q.name === n)), get shot() { return shot; }, form: (k) => { myForm = setForm(k); }, others, NET, save, shopPanel, get x() { return { race, goods, goto, near, pay, late }; }, view: (x, y, z, a, b, d) => { sun.position.set(a + SUN.x, b + SUN.y, d + SUN.z); sun.target.position.set(a, b, d); cam.fov = 55; cam.updateProjectionMatrix(); cam.position.set(x, y, z); cam.lookAt(a, b, d); rend.render(scene, cam); }, w, c, input, tick, render: () => rend.render(scene, cam), stop: () => { manual = true; }, info: () => rend.info.render, get s() { return { mode, time, cash, done, target, fld, carrying, slip, ramps, towers, trees }; }, setMode: (m) => { mode = m; } };
})();
