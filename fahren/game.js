/* AutoVerse Lieferfahrt – Fahren, Aufträge, Anzeige. Eigener Spielstand, greift nie auf AutoVerse-Daten zu. */
(function () {
  'use strict';
  const $ = (i) => document.getElementById(i), T3 = window.THREE, WD = window.World, { clamp } = WD;
  let AVD = null; try { AVD = window.parent !== window && window.parent.AutoVerse ? window.parent.AutoVerse.Drive : null; } catch (e) { /* fremde Seite */ }
  if (!AVD && location.pathname.includes('/fahren/')) { location.replace('../#drive'); return; } // immer innerhalb von AutoVerse
  const SAVE = 'av-lieferfahrt-1';
  const SH = window.Shops, NET = window.Net; let saveKey = SAVE, raw = null; try { raw = JSON.parse(localStorage.getItem(SAVE)); } catch (e) { /* privat */ }
  let acctT = 0, acctLast = '';
  const store = () => { save.ts = Date.now(); try { localStorage.setItem(saveKey, JSON.stringify(save)); } catch (e) { /* privat */ } };
  const syncAcct = () => { const j = JSON.stringify([save.money, save.shops]); if (!NET.online || j === acctLast) return; acctLast = j; acctT = 0; NET.saveAcct(save); };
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
  const BD = window.Buildings, rnd = w.rnd, solids = []; // solids: {x,z,r}
  const M = new T3.Matrix4(), Q = new T3.Quaternion(), V = new T3.Vector3(), V2 = new T3.Vector3(), E = new T3.Euler(), ONE = new T3.Vector3(1, 1, 1), UP = new T3.Vector3(0, 1, 0);
  const add = (geo, col, x, y, z, ry) => { const m = new T3.Mesh(geo, lam(col)); m.position.set(x, y, z); if (ry) m.rotation.y = ry; m.castShadow = true; scene.add(m); return m; };
  for (const p of w.places) { const b = BD.Builder(p.bx, w.at(p.bx, p.bz), p.bz, Math.atan2(p.x - p.bx, p.z - p.bz)); BD.PLACE[p.kind](b); scene.add(b.done()); solids.push(...b.solids); scene.add(BD.sign(p, w.at, p.name, p.menu ? '#1d5588' : '#6b4326')); }
  { const b = BD.Builder(0, 0, 0, 0); // steinerne Brückenbrüstung
    for (const rd of w.roads) rd.pts.forEach((p) => { if (!p.bridge) return; const l = Math.hypot(p.dx, p.dz), nx = p.dz / l, nz = -p.dx / l, a = Math.atan2(p.dx, p.dz); for (const s of [-1, 1]) { b.box('stone', 0xf4efe6, p.x + nx * 6.5 * s, p.y - 1.5, p.z + nz * 6.5 * s, 0.8, 2.7, 3.9, { ry: a }); b.box('stone', 0xd9d2c6, p.x + nx * 6.5 * s, p.y + 1.2, p.z + nz * 6.5 * s, 1.1, 0.25, 3.9, { ry: a }); } });
    scene.add(b.done()); }
  const inst = (n, geo, mat) => { const m = new T3.InstancedMesh(geo, mat, n); m.castShadow = true; m.frustumCulled = false; scene.add(m); return m; };
  const col = new T3.Color();

  /* Eigene Shops und freie Bauplätze */
  const shopM = [], shopAt = (i) => save.shops.find((q) => q.plot === i);
  const rival = (i) => { const o = NET.online && !shopAt(i) ? NET.plots[i] : null; return o && o.o !== NET.pid && SH.TYPES.some((t) => t.id === o.t) ? { type: o.t, name: SH.cleanName(o.n, SH.TYPES[0]), lvl: clamp(o.l | 0, 1, 3), owner: (NET.players.find((p) => p.id === o.o) || { name: 'jemand' }).name } : null; };
  const drawPlot = (i) => { const p = w.plots[i], q = shopAt(i) || rival(i); if (shopM[i]) { scene.remove(shopM[i]); shopM[i].traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material.isMeshBasicMaterial && o.material.map) { o.material.map.dispose(); o.material.dispose(); } }); } shopM[i] = q ? BD.shop(p, SH.type(q), q.name, q.lvl) : BD.plot(p); scene.add(shopM[i]);
    p.solid = p.solid || (solids.push({ x: p.bx, z: p.bz, r: 0, off: true }), solids[solids.length - 1]); p.solid.r = 5; p.solid.off = !q; p.sig = sigOf(i); };
  const sigOf = (i) => { const q = shopAt(i) || rival(i); return q ? [q.type, q.name, q.lvl].join('|') : ''; };
  w.plots.forEach((p, i) => { p.y = w.at(p.x, p.z); drawPlot(i); });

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
  const ramps = [], RL = 11, RW = 2.7, RH = 2.5;
  for (const [r, f] of [[0, 0.12], [0, 0.52], [0, 0.86], [1, 0.3]]) { const rd = w.roads[r], s = side(rd, (rd.pts.length * f) | 0, -2.5); // in Fahrtrichtung rechts
    if (s.bridge || nearPlace(s.x, s.z, 18)) continue;
    const y = w.at(s.x, s.z); ramps.push({ x: s.x, z: s.z, s: Math.sin(s.h), c: Math.cos(s.h) });
    const sh = new T3.Shape(); sh.moveTo(0, -1); sh.lineTo(RL, -1); sh.lineTo(RL, RH); sh.lineTo(0, 0); sh.closePath();
    const g = new T3.ExtrudeGeometry(sh, { depth: RW * 2, bevelEnabled: false }); g.translate(0, 0, -RW); g.rotateY(-Math.PI / 2);
    const m = add(g, 0xe9b04a, s.x, y + 0.05, s.z, s.h); m.receiveShadow = true;
    for (let k = 0; k < 3; k++) { const st = new T3.Mesh(new T3.BoxGeometry(RW * 1.6, 0.06, 0.9), lam(0xd8432f)); st.position.set(0, (2.5 + k * 3) / RL * RH + 0.05, 2.5 + k * 3); st.rotation.x = -Math.atan(RH / RL); m.add(st); } }
  const ground = (x, z) => { let y = w.at(x, z); for (const r of ramps) { const dx = x - r.x, dz = z - r.z, u = dx * r.s + dz * r.c, v = dx * r.c - dz * r.s; if (u > 0 && u < RL && Math.abs(v) < RW) y = Math.max(y, w.at(r.x, r.z) + u / RL * RH); } return y; };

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
  const gotPos = (u, a) => { const o = others[u]; if (!o || a.length < 8 || !a.every(Number.isFinite)) return; [o.x, o.z, o.y, o.h, o.vx, o.vz, o.w, o.f] = a; o.t = performance.now(); if (!o.has) { o.has = true; o.px = o.x; o.pz = o.z; o.ph = o.h; o.py = o.y; } };
  function moveOthers(dt) {
    const now = performance.now();
    for (const u in others) { const o = others[u], age = (now - o.t) / 1000; o.g.visible = o.has && age < 25; if (!o.g.visible) continue;
      const a = Math.min(age, 0.6), tx = o.x + o.vx * a, tz = o.z + o.vz * a, th = o.h + o.w * Math.min(a, 0.3), k = Math.min(1, dt * 9); // vorausrechnen, sanft annähern
      if (Math.hypot(tx - o.px, tz - o.pz) > 25) { o.px = tx; o.pz = tz; o.ph = th; }
      o.px += o.vx * dt * (age < 0.6 ? 1 : 0); o.pz += o.vz * dt * (age < 0.6 ? 1 : 0); o.px += (tx - o.px) * k; o.pz += (tz - o.pz) * k; const dh = th - o.ph; o.ph += Math.atan2(Math.sin(dh), Math.cos(dh)) * k;
      const gy = ground(o.px, o.pz), air = o.f & 1; o.py += ((air ? Math.max(gy, o.y) : o.y < -0.6 ? o.y : gy) - o.py) * Math.min(1, dt * 14);
      const e = 1.7; if (air) n3.set(0, 1, 0); else n3.set(ground(o.px - e, o.pz) - ground(o.px + e, o.pz), 2 * e, ground(o.px, o.pz - e) - ground(o.px, o.pz + e)).normalize(); o.up.lerp(n3, Math.min(1, dt * 12)).normalize();
      fw.set(Math.sin(o.ph), 0, Math.cos(o.ph)); rt.crossVectors(o.up, fw).normalize(); fw.crossVectors(rt, o.up); M.makeBasis(rt, o.up, fw); o.g.quaternion.setFromRotationMatrix(M); o.g.position.set(o.px, o.py, o.pz); o.b.visible = !!(o.f & 2); }
  }
  const arrow = new T3.Group(); { const s = new T3.Shape(); [[0, 1.5], [1.1, 0], [0.42, 0], [0.42, -1.1], [-0.42, -1.1], [-0.42, 0], [-1.1, 0]].forEach((p, i) => i ? s.lineTo(...p) : s.moveTo(...p)); s.closePath(); const m = new T3.Mesh(new T3.ExtrudeGeometry(s, { depth: 0.3, bevelEnabled: false }).rotateX(Math.PI / 2), new T3.MeshBasicMaterial({ color: 0xffdf4d })); m.rotation.x = -0.6; arrow.add(m); scene.add(arrow); }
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
  const c = { x: 0, y: 0, z: 0, h: 0, vx: 0, vz: 0, vy: 0, air: false, steer: 0, up: new T3.Vector3(0, 1, 0), sq: 0, wet: 0, safe: null };
  let race = false, late = false, goods = null, goto = null, near = null, tillT = 0; // goods: {shop, n}
  let mode = 'menu', time = 0, cash = 0, done = 0, target = null, from = null, carrying = false, fld = null, pay = 0, legT = 0, fps = { n: 0, t: 0 }, clockT = 0;
  const input = { gas: 0, steer: 0, brake: 0 };
  const placeCar = (x, z, h) => { Object.assign(c, { x, z, h, vx: 0, vz: 0, vy: 0, air: false, wet: 0, steer: 0 }); c.y = ground(x, z); c.safe = { x, z, h }; };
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
  const setTarget = (o) => { target = o.p; fld = o.f; legT = legTime(o.d); late = false; mark.position.set(target.x, w.at(target.x, target.z) + 0.3, target.z); $('jobt').textContent = label(); if (carrying && !goods) pay = Math.round((60 + o.d * 0.6) / 10) * 10; if (!race) time = Math.round(legT * 1.25) + 2; };
  const aim = (p) => { const f = w.field(p.x, p.z); setTarget({ p, f, d: roadTo(f) }); };
  const money = () => { $('cash').textContent = euro(race ? cash : save.money) + (race ? '' : ' Fahrgeld'); };
  const cheer = () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.08, 0.22));
  const confetti = () => { for (let i = 0; i < 14; i++) puff(c.x, c.y + 2, c.z, 5 + Math.random() * 4, [0xffdf4d, 0xd8432f, 0x3d8fd1][i % 3], 1.1); };
  const load = (on, col1) => { carrying = on; box.visible = on; if (on) box.children[0].material.color.setHex(col1 || 0xf2c14b); };
  const nextOrder = (ex) => { goods = goto = null; load(false); setTarget(pick(ex)); };
  const reach = () => {
    const here = target;
    if (goto) { if (!goto.type) { pop(goto.menu ? 'Halte hier an' : 'Hier kannst du bauen'); tone(660, 0, 0.2); } goto = null; nextOrder([]); return; }
    if (goods) {
      if (!carrying) { const cost0 = save.money, n = SH.buyGoods(save, goods.shop); if (!n) { pop('Zu wenig Fahrgeld für Ware'); nextOrder([here]); return; } goods.n = n; load(true, SH.type(goods.shop).stripe); aim(w.plots[goods.shop.plot]); pop(n + ' Kisten geladen\n−' + euro(cost0 - save.money)); tone(520, 0, 0.12); tone(780, 0.1, 0.2); }
      else { SH.fill(goods.shop, goods.n); pop(goods.shop.name + '\nLager gefüllt'); confetti(); cheer(); nextOrder([]); }
      money(); store(); return;
    }
    if (!carrying) { load(true); from = here; setTarget(pick([here])); if (race) { time = Math.min(45, time + legT); pop('Paket an Bord\n+' + Math.round(legT) + ' Sek.'); } else pop('Paket an Bord'); tone(520, 0, 0.12); tone(780, 0.1, 0.2); return; }
    const got = late ? Math.round(pay / 20) * 10 : pay; done++; confetti(); cheer(); load(false); setTarget(pick([here]));
    if (race) { cash += got; time = Math.min(45, time + legT); pop('+' + euro(got) + '\n+' + Math.round(legT) + ' Sek.'); } else { save.money += got; store(); pop('+' + euro(got) + (late ? '\nohne Eilbonus' : '')); }
    money();
  };
  $('pop').style.whiteSpace = 'pre-line';

  const show = (id) => ['start', 'paused', 'end', 'panel', 'garage'].forEach((k) => { $(k).hidden = k !== id; });
  const startRun = (isRace) => { audio(); race = isRace; time = cash = done = 0; goods = goto = null; load(false); fps = { n: 0, t: 0 }; slow = 0; towers.forEach(setTower); trees.forEach((t, i) => { if (t.f) { t.f = 0; t.hit = false; putTree(t, i); } }); placeCar(START.x, START.z, START.h); camH = c.h; snapCam(); setTarget(pick([])); if (race) time = 20 + legT; money(); $('shops').hidden = race; $('menu').hidden = race || !AVD; mode = 'run'; clearTouch(); show(null); $('hud').hidden = false; pop('Los!'); pref('av-fahren-geuebt', '1'); if (AVD) setTimeout(() => { $('how').hidden = true; }, 500); };
  const endRun = () => { mode = 'end'; clearTouch(); if (engG) engG.gain.setTargetAtTime(0, ac.currentTime, 0.1); const rec = cash > save.best; save.runs++; save.money += cash; if (rec) save.best = cash; store(); $('eh').textContent = rec && save.runs > 1 ? 'Neuer Rekord' : 'Zeit abgelaufen'; $('em').textContent = euro(cash); $('en').textContent = done; $('eb').textContent = euro(save.best); $('ef').textContent = fps.t > 1 ? Math.round(fps.n / fps.t) + ' pro Sekunde' : 'nicht gemessen'; $('hud').hidden = true; show('end'); tone(392, 0, 0.3); tone(262, 0.25, 0.5); };
  const pause = () => { if (mode !== 'run') return; mode = 'pause'; clearTouch(); if (engG) engG.gain.setTargetAtTime(0, ac.currentTime, 0.05); show('paused'); };
  $('bstart').onclick = $('bfree').onclick = () => begin(false); $('brace').onclick = $('bagain').onclick = () => begin(true);
  const toMenu = () => { mode = 'menu'; clearTouch(); store(); syncAcct(); $('hud').hidden = true; $('mm').textContent = euro(save.money) + (AVD ? ' Fahrgeld' : ''); show('start'); if (AVD) startUi(); };
  $('how').hidden = !!AVD && save.runs + (pref('av-fahren-geuebt') ? 1 : 0) > 0;
  $('bmenu').onclick = toMenu; $('mm').textContent = euro(save.money) + (AVD ? ' Fahrgeld' : ''); addEventListener('pagehide', () => { store(); syncAcct(); });
  $('bcont').onclick = () => { audio(); mode = 'run'; show(null); };
  $('pause').onclick = pause; document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  const sndUi = () => { $('sndw').setAttribute('d', save.mute ? 'M17 9l5 6M22 9l-5 6' : 'M17 9a4 4 0 0 1 0 6'); $('snd').setAttribute('aria-pressed', String(!save.mute)); };
  $('snd').onclick = () => { save.mute = !save.mute; store(); if (master) master.gain.value = save.mute ? 0 : 0.5; sndUi(); }; sndUi();

  /* ---------- Shop-Fenster ---------- */
  const el = (tag, txt, cls, on) => { const e = document.createElement(tag); if (txt !== undefined && txt !== null) e.textContent = txt; if (cls) e.className = cls; if (on) e.onclick = on; return e; };
  const btn = (txt, on, dis, cls) => { const b = el('button', txt, cls || 'mid', on); b.disabled = !!dis; return b; };
  const openPanel = (fill) => { mode = 'pause'; clearTouch(); if (engG) engG.gain.setTargetAtTime(0, ac.currentTime, 0.05); const p = $('pbody'); p.replaceChildren(); fill(p); $('hud').hidden = true; show('panel'); $('panel').scrollTop = 0; };
  const closePanel = () => { store(); money(); mode = 'run'; $('hud').hidden = false; show(null); };
  $('pclose').onclick = closePanel;
  const nameField = (v, ph) => { const i = document.createElement('input'); i.id = 'sname'; i.maxLength = 18; i.value = v; i.placeholder = ph; i.autocomplete = 'off'; i.enterKeyHint = 'done'; i.setAttribute('aria-label', 'Name des Shops'); i.addEventListener('keydown', (e) => { if (e.key === 'Enter') i.blur(); }); return i; };
  const fetchGoods = (q) => { goto = null; goods = { shop: q, n: 0 }; load(false); aim(w.places.find((p) => p.kind === 'crane')); closePanel(); };
  const busy = () => goods && carrying; // Ware an Bord: erst abliefern
  const goodsBtn = (q) => { const n = SH.units(save, q), t = SH.type(q); return q.stock >= SH.cap(q) ? btn('Lager voll', null, true) : busy() ? btn('Erst Ware abliefern', null, true) : !n ? btn('Zu wenig Fahrgeld für Ware', null, true) : btn('Ware holen (' + n + ' für ' + euro(n * t.buy) + ')', () => fetchGoods(q)); };
  const shopPanel = (i) => openPanel((p) => {
    const q = shopAt(i);
    const rv = rival(i); if (rv) { p.append(el('h2', rv.name), el('p', SH.TYPES.find((t) => t.id === rv.type).name + ', Stufe ' + rv.lvl + '. Gehört ' + rv.owner + '.')); return; }
    if (!q) {
      p.append(el('h2', 'Shop bauen'), el('p', 'Du hast ' + euro(save.money) + ' Fahrgeld.')); const nm = nameField('', 'Name, z. B. Michls Laden'); p.append(nm);
      for (const t of SH.TYPES) { const row = el('div', null, 'row'), d = el('div'); d.append(el('b', t.name), el('small', 'Ware ' + euro(t.buy) + ', verkauft für ' + euro(t.sell))); row.append(d, btn(euro(t.price), async () => { if (save.money < t.price) return; const nam = SH.cleanName(nm.value, t); if (NET.online) { p.querySelectorAll('button').forEach((b) => { b.disabled = true; }); if (!(await NET.claim(i, { o: NET.pid, t: t.id, n: nam, l: 1 }))) { closePanel(); pop('Bauplatz nicht frei\noder keine Verbindung'); return; } } const n = SH.build(save, i, t.id, nam); if (!n) return; store(); syncAcct(); drawPlot(i); clearSolid(i); confetti(); cheer(); shopPanel(i); }, save.money < t.price)); p.append(row); }
      return;
    }
    const nm = nameField(q.name, SH.type(q).name); nm.onchange = () => { q.name = SH.cleanName(nm.value, SH.type(q)); nm.value = q.name; drawPlot(i); store(); tell(q); };
    p.append(el('h2', SH.type(q).name + ', Stufe ' + q.lvl), nm); const dl = el('dl'); for (const [a, b] of [['Lager', q.stock + ' von ' + SH.cap(q)], ['Verkaufspreis', euro(SH.sell(q))], ['In der Kasse', euro(q.till)], ['Dein Fahrgeld', euro(save.money)]]) dl.append(el('dt', a), el('dd', b)); p.append(dl, goodsBtn(q)); if (carrying && !goods) p.append(el('small', 'Achtung: Ware holen bricht dein aktuelles Paket ab.'));
    const u = SH.upCost(q); p.append(u ? btn('Ausbauen für ' + euro(u), () => { if (SH.upgrade(save, q)) { store(); syncAcct(); tell(q); drawPlot(i); cheer(); shopPanel(i); } }, save.money < u) : btn('Voll ausgebaut', null, true), el('small', u ? 'Ausbau: größeres Lager, bessere Preise, schnellerer Verkauf.' : ''));
  });
  const tell = (q) => { if (NET.online) NET.claim(q.plot, { o: NET.pid, t: q.type, n: q.name, l: q.lvl }); };
  const clearSolid = (i) => { const p = w.plots[i]; if (Math.hypot(c.x - p.bx, c.z - p.bz) < 7) { c.x = p.x; c.z = p.z; c.vx = c.vz = 0; c.y = ground(c.x, c.z); } };
  $('shops').onclick = () => { if (mode !== 'run') return; openPanel((p) => {
    p.append(el('h2', 'Ziele')); if (AVD) { p.append(el('p', 'Fahr hin und halte an, dann öffnet sich das AutoVerse-Menü.')); const g = el('div', null, 'goals'); for (const q of w.places) if (q.menu) { const bb = btn(q.name, () => { goods = null; load(false); goto = q; aim(q); closePanel(); }, busy()); bb.append(el('small', q.what)); g.append(bb); } p.append(g); }
    p.append(el('h3', 'Meine Insel-Shops'));
    if (!save.shops.length) p.append(el('p', 'Noch keiner. Eine Bäckerei kostet ' + euro(SH.TYPES[0].price) + '. Dann holst du am Hafen Ware, bringst sie hin und leerst später im Vorbeifahren die Kasse.'));
    for (const q of save.shops) { const row = el('div', null, 'shop'); row.append(el('b', q.name), el('small', 'Lager ' + q.stock + ' von ' + SH.cap(q) + ', Kasse ' + euro(q.till)), goodsBtn(q), q.till && !busy() ? btn('Kasse leeren fahren', () => { goods = null; load(false); goto = q; aim(w.plots[q.plot]); $('jobt').textContent = 'Kasse leeren: ' + q.name; closePanel(); }) : ''); p.append(row); }
    const free = w.plots.filter((q, i) => !shopAt(i) && !rival(i)); if (free.length) p.append(btn('Zum nächsten freien Bauplatz', () => { goods = null; load(false); let b = null; for (const q of free) { const f = w.field(q.x, q.z), d = roadTo(f); if (!b || d < b.d) b = { p: q, f, d }; } goto = b.p; setTarget(b); closePanel(); }, busy()), el('small', 'Ein neues Ziel bricht den laufenden Paketauftrag ab. Insel-Shops verkaufen nur, während du fährst.')); }); };
  $('act').onclick = () => { if (near === null || mode !== 'run') return; if (near.menu) leaveTo(near.menu); else shopPanel(near); };
  /* in ein AutoVerse-Menü und später an derselben Stelle weiter */
  let away = false;
  const leaveTo = (key) => { if (!AVD) return; if (mode === 'run') { away = true; mode = 'pause'; c.vx = c.vz = 0; clearTouch(); if (engG) engG.gain.setTargetAtTime(0, ac.currentTime, 0.05); } store(); syncAcct(); AVD.menu(key); };
  $('menu').onclick = () => leaveTo('home');
  function shopTick(dt) {
    for (const q of SH.tick(save, dt)) { pop(q.name + '\nLager leer'); tone(330, 0, 0.2); }
    near = null; const sp = Math.hypot(c.vx, c.vz);
    if (AVD && sp < 7) for (const p of w.places) if (p.menu && Math.min(Math.hypot(p.x - c.x, p.z - c.z), Math.hypot(p.bx - c.x, p.bz - c.z) - 5) < 11) near = p;
    w.plots.forEach((p, i) => { const d = Math.min(Math.hypot(p.x - c.x, p.z - c.z), Math.hypot(p.bx - c.x, p.bz - c.z) - 2); if (d > 13) return; const q = shopAt(i); if (sp < 7) near = i; if (q && q.till && d < 12) { const n = SH.empty(save, q); pop('Kasse geleert\n+' + euro(n)); cheer(); money(); store(); } });
    $('act').hidden = near === null; if (near !== null && near.menu) $('act').textContent = near.act; else if (near !== null) { const q = shopAt(near); $('act').textContent = q ? 'Shop öffnen' : rival(near) ? 'Shop ansehen' : 'Shop bauen'; }
    tillT += dt; if (tillT > 5) { tillT = 0; store(); }
  }

  /* ---------- Zusammen fahren: über das Online-Spiel von AutoVerse ---------- */
  const PAINTS = ['#d8321f', '#f2b632', '#3f9b4f', '#2a6fb0', '#7a4fb5', '#e87fb0', '#2b2f36', '#f3ead6'];
  const say = (t) => { $('netmsg').textContent = t || ''; };
  const redraw = () => w.plots.forEach((p, i) => { if (p.sig !== sigOf(i)) { drawPlot(i); clearSolid(i); } });
  const swap = (st) => { for (const k in save) delete save[k]; Object.assign(save, st); sndUi(); redraw(); $('mm').textContent = euro(save.money); };
  /* Eigene Shops mit der gemeinsamen Welt abgleichen: Platz belegen, bei Belegung umziehen, sonst Geld zurück */
  async function settle(st) {
    const free = () => w.plots.findIndex((p, i) => !NET.plots[i] && !st.shops.some((s) => s.plot === i)); let note = '';
    for (const s of st.shops.slice()) { let ok = false; for (let k = 0; k < 4 && !ok; k++) { const o = NET.plots[s.plot]; if (!o || o.o === NET.pid) { ok = await NET.claim(s.plot, { o: NET.pid, t: s.type, n: s.name, l: s.lvl }); if (ok) NET.plots[s.plot] = { o: NET.pid, t: s.type, n: s.name, l: s.lvl }; else NET.plots[s.plot] = { o: '?' }; } if (!ok) { const f = free(); if (f < 0) break; s.plot = f; note = s.name + ' ist umgezogen, der alte Platz war belegt.'; } }
      if (!ok) { st.money += SH.refund(s) + s.till; st.shops.splice(st.shops.indexOf(s), 1); note = 'Kein Platz für ' + s.name + '. Du hast das Geld zurück.'; } }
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
  let me = null, mine = null, live = null, alone = false; // Profil, Auto, laufende Anmeldung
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
    mine = cars.find((q) => me && q.id === pref('av-fahren-auto-' + me.id)) || cars[0] || null; dress();
  };
  function startUi() {
    if (!AVD) return; const info = AVD.info(); choose(info); badge(info.pending);
    const ok = !!mine && info.ready; $('bstart').hidden = $('brace').hidden = !ok; $('mycar').hidden = !mine; $('nocar').hidden = !!mine;
    if (mine) { $('mycar').replaceChildren(thumb(mine), el('span', mine.name), el('small', 'Garage')); const q = mine; tint(q).then((h) => { if (h && mine && mine.id === q.id) dress(); }); }
    $('nocart').textContent = !me ? (info.ready ? 'Leg zuerst in AutoVerse einen Spieler an.' : 'Der Spielleiter muss dich noch freigeben.') : me.name + ' hat noch kein Auto. ' + (info.canScan ? 'Scann ein Spielzeugauto ein, dann kannst du damit fahren.' : 'Kauf eins beim Autohändler oder lass den Spielleiter deins einscannen.');
    $('bscan').textContent = !me || !info.ready ? 'Zu AutoVerse' : info.canScan ? 'Auto scannen' : 'Zum Autohändler'; $('bscan').onclick = () => leaveTo(!me ? 'players' : !info.ready ? 'online' : info.canScan ? 'scan' : 'dealer');
    if (!live) { const st = localAcct(me && me.id); $('mm').textContent = euro(st.money) + ' Fahrgeld'; }
    say(info.code ? (alone ? 'Du fährst allein, die anderen sehen dich nicht.' : 'Zusammen fahren mit Spielcode ' + info.code) : 'Zusammen fahren: Starte in AutoVerse ein Online-Spiel.'); $('bonline').hidden = !!info.code && !alone; $('bonline').textContent = info.code ? 'Wieder zusammen fahren' : 'Online-Spiel öffnen'; $('bonline').onclick = () => { if (info.code) { alone = false; signOff(); startUi(); } else leaveTo('online'); };
  }
  const localAcct = (pid) => { let o = null; try { o = JSON.parse(localStorage.getItem(pid ? 'av-fahren-' + pid : SAVE)); } catch (e) { /* neu */ } return SH.load(o, w.plots.length); };
  function garage() {
    const info = AVD.info(), p = $('gbody'); choose(info); p.replaceChildren(el('h2', 'Garage'));
    if (info.players.length > 1) { const s = document.createElement('select'); s.id = 'gwho'; s.setAttribute('aria-label', 'Wer fährt?'); for (const q of info.players) { const o = el('option', q.name); o.value = q.id; o.selected = me && q.id === me.id; s.append(o); } s.onchange = () => { signOff(); me = info.players.find((q) => q.id === s.value); pref('av-fahren-profil', me.id); garage(); }; p.append(s); }
    const cars = me ? AVD.cars(me.id) : [], list = el('div', null, 'cars'); for (const q of cars) { const b = btn(null, () => { pref('av-fahren-auto-' + me.id, q.id); garage(); }, false, 'pickc'); b.setAttribute('aria-pressed', String(!!mine && q.id === mine.id)); b.append(thumb(q), el('span', q.name), el('small', '+' + bonus(q).toFixed(1).replace('.', ',') + ' Tempo')); list.append(b); }
    p.append(cars.length ? list : el('p', 'Noch kein Auto eingescannt.'));
    if (mine) {
      const q = mine, fs = el('div', null, 'forms'); for (const k in FORMS) { const b = btn(FORMS[k], () => { pref('av-fahren-form-' + q.id, k); garage(); }, false, 'fm'); b.setAttribute('aria-pressed', String(k === formOf(q))); fs.append(b); } p.append(el('p', 'Bauform'), fs);
      const cs = el('div', null, 'paints'), f = q.photoId && pref('av-fahren-foto-' + q.photoId), cols = (HEX.test(f) ? [f] : []).concat(PAINTS); cols.slice(0, 8).forEach((h, i) => { const b = btn('', () => { pref('av-fahren-farbe-' + q.id, h); garage(); }, false, 'sw'); b.style.background = h; b.setAttribute('aria-label', i === 0 && HEX.test(f) ? 'Farbe vom Foto' : 'Farbe ' + (i + 1)); b.setAttribute('aria-pressed', String(h === colOf(q))); cs.append(b); }); p.append(el('p', HEX.test(f) ? 'Lackfarbe, links die vom Foto' : 'Lackfarbe'), cs);
      tint(q).then((h) => { if (h && !$('garage').hidden && mine && mine.id === q.id) garage(); });
    }
    show('garage');
  }
  const signOff = () => { if (live) { store(); syncAcct(); } NET.leave(); for (const u in others) dropOther(u); live = null; syncCars(); };
  /* Anmelden: Fahrgeld und Shops des Profils laden, online zusätzlich in die gemeinsame Welt eintreten */
  async function begin(isRace) {
    if (!AVD) return startRun(isRace); audio();
    const info = AVD.info(); choose(info); if (!mine) return startUi();
    const on = !!info.code && !alone, key = [sigNow(info), me.id, mine.id, colOf(mine), formOf(mine), on].join(); if (live && live.key === key && NET.online === on) return startRun(isRace);
    pref('av-fahren-profil', me.id);
    signOff(); $('bstart').disabled = $('brace').disabled = true; if (on) say('Verbinde …');
    try {
      saveKey = 'av-fahren-' + me.id; let st = localAcct(me.id), note = '';
      if (on) { await NET.connect(info, me); const srv = await NET.loadAcct(); if (srv && (srv.ts || 0) > st.ts) st = SH.load(srv, w.plots.length); note = await settle(st); NET.onPlots = redraw; NET.onCars = syncCars; NET.onPos = gotPos; NET.onEnd = () => { signOff(); toMenu(); say('Das Online-Spiel wurde beendet. Deine Insel-Shops bleiben gespeichert.'); }; NET.enter({ name: mine.name, color: colOf(mine), form: formOf(mine) }); }
      myTop = bonus(mine); live = { key, sig: sigNow(info), pid: me.id, car: mine.id }; swap(st); store(); syncAcct(); startRun(isRace); if (note) pop(note);
    } catch (e) { console.warn(e); NET.leave(); say(e.user ? e.message : 'Verbindung fehlgeschlagen.'); $('bonline').hidden = false; $('bonline').textContent = 'Allein fahren'; $('bonline').onclick = () => { alone = true; startUi(); }; }
    $('bstart').disabled = $('brace').disabled = false;
  }
  const badge = (n) => { $('menun').textContent = n > 9 ? '9+' : n || ''; $('menun').hidden = !n; };
  window.DriveGame = {
    running: () => !!live && (away || mode === 'run' || mode === 'pause'), badge,
    resume: () => { // zurück aus einem Menü
      size(); const info = AVD.info(), okCar = live && AVD.cars(live.pid).some((q) => q.id === live.car), same = live && live.sig === sigNow(info) && (!info.want || info.want === live.car);
      if (away && okCar && same) { away = false; badge(info.pending); mode = 'run'; $('hud').hidden = false; show(null); audio(); return; }
      if (live && !(okCar && same)) { signOff(); if (mode !== 'menu') toMenu(); if (!okCar) { startUi(); say('Dein letztes Auto gehört dir nicht mehr. Wähl ein anderes.'); away = false; return; } }
      if (mode === 'menu') { away = false; startUi(); if (!$('garage').hidden) garage(); }
    }
  };
  if (AVD) { $('netbox').hidden = false; $('mycar').onclick = garage; $('gdone').onclick = () => { startUi(); show('start'); }; $('btomenu').onclick = () => leaveTo('home'); }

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

  /* ---------- Fahrphysik (bewusst Arcade) ---------- */
  let hitT = 0, slip = 0;
  function step(dt) {
    if (c.wet > 0) { c.wet -= dt; c.y -= dt * 2.5; if (c.wet <= 0) { let i = w.nearest(c.safe.x, c.safe.z), k = i; for (let g = 0; g < 4 && fld.next[k] >= 0; g++) k = fld.next[k]; const a = w.nodes[i], b = w.nodes[k]; placeCar(a.x, a.z, k === i ? c.safe.h : Math.atan2(b.x - a.x, b.z - a.z)); camH = c.h; snapCam(); } return; } // zurück auf die Straße, Blick Richtung Ziel
    const road = w.roadDist(c.x, c.z) < WD_ROAD, fx = Math.sin(c.h), fz = Math.cos(c.h);
    let f = c.vx * fx + c.vz * fz, s = c.vx * fz - c.vz * fx; // vorwärts / seitlich
    c.steer += (input.steer - c.steer) * Math.min(1, dt * 11);
    const top = (road ? 35 : 25) + myTop;
    if (!c.air) {
      if (input.brake) f += (f > 0.5 ? -52 : f > -11 ? -20 : 0) * input.brake * dt;
      else if (input.gas) f += (f < 0 ? 45 : f < top ? 27 * (1 - f / (top * 1.12)) + 2 : 0) * dt;
      else f -= f * 1.5 * dt;
      if (f > top) f -= (f - top) * 1.6 * dt;
      const e = 1.4, gx = (ground(c.x + e, c.z) - ground(c.x - e, c.z)) / (2 * e), gz = (ground(c.x, c.z + e) - ground(c.x, c.z - e)) / (2 * e);
      if (!input.gas && !input.brake && Math.abs(f) < 1.2) f = 0; // steht: Handbremse, damit das Auto am Hang nicht wegrollt
      else f -= clamp(gx * fx + gz * fz, -0.9, 0.9) * 13 * dt;
      const a = Math.abs(f), rate = 2.35 * Math.min(1, a / 9) * (1 - 0.36 * Math.min(1, a / 36));
      c.h -= c.steer * rate * Math.sign(f || 1) * dt;
      const grip = (road ? 7.5 : 4.6) * (1 - 0.45 * Math.abs(c.steer) * Math.min(1, a / 30)); s -= s * Math.min(1, grip * dt);
    } else c.h -= c.steer * 0.7 * dt;
    slip = Math.abs(s);
    c.vx = fx * f + fz * s; c.vz = fz * f - fx * s;
    c.x += c.vx * dt; c.z += c.vz * dt;
    // Gebäude
    for (const o of solids) { if (o.off) continue; const dx = c.x - o.x, dz = c.z - o.z, R = o.r + 1.9, d = Math.hypot(dx, dz); if (d < R && d > 0) { const nx = dx / d, nz = dz / d, vn = c.vx * nx + c.vz * nz; c.x = o.x + nx * R; c.z = o.z + nz * R; if (vn < 0) { c.vx -= nx * vn * 1.35; c.vz -= nz * vn * 1.35; if (vn < -5 && hitT <= 0) { tone(90, 0, 0.18, 'square', 0.3); hitT = 0.4; } } } }
    // Brückengeländer halten das Auto auf der Brücke
    const bi = w.nearest(c.x, c.z), bn = w.nodes[bi]; if (bn.bridge && !c.air) { const l = Math.hypot(bn.dx, bn.dz), nx = bn.dz / l, nz = -bn.dx / l, o = (c.x - bn.x) * nx + (c.z - bn.z) * nz; if (Math.abs(o) > 4.7 && Math.abs(o) < 7.5) { const sg = Math.sign(o), vn = (c.vx * nx + c.vz * nz) * sg; c.x -= nx * (o - sg * 4.7); c.z -= nz * (o - sg * 4.7); if (vn > 0) { c.vx -= nx * vn * sg * 1.2; c.vz -= nz * vn * sg * 1.2; } } }
    // andere Autos: sanft wegschieben, jeder rechnet nur für sich
    for (const u in others) { const o = others[u]; if (!o.g.visible) continue; const dx = c.x - o.px, dz = c.z - o.pz, d = Math.hypot(dx, dz); if (d < 3.4 && d > 0.01 && Math.abs(c.y - o.py) < 2.5) { const nx = dx / d, nz = dz / d, vn = (c.vx - o.vx) * nx + (c.vz - o.vz) * nz; const ps = Math.min((3.4 - d) * 0.5, 5 * dt); c.x += nx * ps; c.z += nz * ps; if (vn < 0) { c.vx -= nx * vn * 0.75; c.vz -= nz * vn * 0.75; if (vn < -4 && hitT <= 0) { tone(130, 0, 0.14, 'square', 0.25); hitT = 0.4; } } } }
    // Türme
    for (const t of towers) if (!t.down && (t.x - c.x) ** 2 + (t.z - c.z) ** 2 < 10 && c.y < w.at(t.x, t.z) + 5) { const sp = Math.hypot(c.vx, c.vz); if (sp < 4) continue; t.down = true; t.t = 0; for (const k of planks) if (k.t === t) { k.live = true; const r = 0.5 + Math.random() * 0.75; k.v.set(c.vx * r + (Math.random() - 0.5) * 12, 3 + Math.random() * 9, c.vz * r + (Math.random() - 0.5) * 12); k.a.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(16); } c.vx *= 0.9; c.vz *= 0.9; clack(1); }
    trees.forEach((t) => { if (!t.hit && (t.x - c.x) ** 2 + (t.z - c.z) ** 2 < 4.4 && c.y < t.y + 4) { const sp = Math.hypot(c.vx, c.vz); if (sp < 3) return; t.hit = true; t.t = 0; t.ax.set(c.vz / sp, 0, -c.vx / sp); c.vx *= 0.72; c.vz *= 0.72; tone(180, 0, 0.1, 'square', 0.18); } });
    hitT -= dt;
    // Boden, Sprung
    const g = ground(c.x, c.z); c.vy -= 32 * dt; const ny = c.y + c.vy * dt;
    if (ny > g + (c.air ? 0 : 0.06)) { c.y = ny; c.air = true; }
    else { if (c.air && c.vy < -7) { c.sq = Math.min(0.35, -c.vy * 0.02); for (let i = 0; i < 6; i++) puff(c.x, g + 0.3, c.z, 2, 0xf1e2bd); tone(110, 0, 0.09, 'triangle', 0.3); } const v = (g - c.y) / dt; c.vy = c.air ? 0 : clamp(v, -30, 14); c.y = g; c.air = false; }
    if (c.y < -0.7) { c.wet = 0.9; for (let i = 0; i < 16; i++) puff(c.x, 0.3, c.z, 6 + Math.random() * 6, 0xe8fbff, 1.4); pop('Platsch!'); tone(240, 0, 0.3, 'sine', 0.35); }
    else if (road && !c.air && Math.abs(f) > 2 && w.roadDist(c.x, c.z) < 3.5) { const n = w.nodes[w.nearest(c.x, c.z)]; if (!c.safe || Math.hypot(n.x - c.safe.x, n.z - c.safe.z) > 12) c.safe = { x: n.x, z: n.z, h: c.h }; }
  }
  const WD_ROAD = w.ROAD + 1;

  /* ---------- Darstellung ---------- */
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
    const f = c.vx * Math.sin(c.h) + c.vz * Math.cos(c.h); c.sq *= Math.exp(-dt * 7);
    body.position.y = -c.sq + (mode === 'run' ? Math.sin(clockT * 34) * 0.012 : 0); body.rotation.z += ((c.air ? 0 : c.steer * Math.min(1, Math.abs(f) / 25) * 0.11) - body.rotation.z) * Math.min(1, dt * 9);
    body.rotation.x += ((input.brake && f > 3 ? 0.06 : input.gas && f < 18 ? -0.05 : 0) - body.rotation.x) * Math.min(1, dt * 8);
    wheels.forEach((r) => { r.rotation.x += f * dt / 0.62; }); fronts.forEach((g) => { g.rotation.y = -c.steer * 0.5; });
    return f;
  }
  function world(dt) {
    let any = false;
    planks.forEach((k, i) => { if (!k.live) return; any = true; k.v.y -= 30 * dt; k.p.addScaledVector(k.v, dt); const g = w.at(k.p.x, k.p.z) + 0.8; const al = k.a.length(); if (al > 0.01) k.q.premultiply(Q.setFromAxisAngle(V.copy(k.a).divideScalar(al), al * dt)); if (k.p.y < g) { k.p.y = g; k.v.y = Math.abs(k.v.y) * 0.35; k.v.x *= 0.6; k.v.z *= 0.6; k.a.multiplyScalar(0.5); if (k.v.lengthSq() < 1.2) { k.live = false; E.setFromQuaternion(k.q, 'YXZ'); k.q.setFromEuler(E.set(0, E.y, 0)); } } plankM.setMatrixAt(i, M.compose(k.p, k.q, ONE)); });
    if (any) plankM.instanceMatrix.needsUpdate = true;
    towers.forEach((t) => { if (t.down) { t.t += dt; if (t.t > 15 && Math.hypot(t.x - c.x, t.z - c.z) > 90) setTower(t); } });
    trees.forEach((t, i) => { if (!t.hit) return; t.t += dt; if (t.f < 1) { t.f = Math.min(1, t.f + dt * (1.2 + t.f * 6)); putTree(t, i); } else if (t.t > 15 && Math.hypot(t.x - c.x, t.z - c.z) > 90) { t.f = 0; t.hit = false; putTree(t, i); } });
    puffs.forEach((p, i) => { if (p.l > 0) { p.l -= dt; p.v.y -= 9 * dt; p.p.addScaledVector(p.v, dt); } const s = p.l > 0 ? Math.sin(Math.min(1, p.l / 0.7) * Math.PI) * p.s + 0.01 : 0.0001; dust.setMatrixAt(i, M.compose(p.p, Q.identity(), V.set(s, s, s))); }); dust.instanceMatrix.needsUpdate = true;
    scene.userData.sea.offset.set(clockT * 0.03, Math.sin(clockT * 0.4) * 0.1);
  }
  function camera(dt, f) {
    if (mode === 'menu') { const a = clockT * 0.12 + 2.5, x = c.x, z = c.z; cam.position.set(x + Math.sin(a) * 20, Math.max(w.at(x + Math.sin(a) * 20, z + Math.cos(a) * 20) + 3, c.y + 7), z + Math.cos(a) * 20); cam.lookAt(x, c.y + (cam.aspect < 1 ? 0.5 : 2), z); return; }
    let d = c.h - camH; d = Math.atan2(Math.sin(d), Math.cos(d)); camH += d * Math.min(1, dt * 4.2);
    let back = 11.5 + Math.abs(f) * 0.07; // Kamera rückt näher, statt in Gebäuden zu stecken
    const hit = (d) => solids.some((o) => !o.off && Math.hypot(c.x - Math.sin(camH) * d - o.x, c.z - Math.cos(camH) * d - o.z) < o.r + 1.2);
    let lim = 4; while (lim < back && !hit(lim)) lim += 0.5; lim = Math.min(lim, back); camB = lim < camB ? lim : camB + (lim - camB) * Math.min(1, dt * 3); back = camB;
    const tx = c.x - Math.sin(camH) * back, tz = c.z - Math.cos(camH) * back, ty = Math.max(c.y + 6.2, ground(tx, tz) + 3.2);
    camP.x = tx; camP.z = tz; camP.y += (ty - camP.y) * Math.min(1, dt * 7); cam.position.copy(camP);
    camL.set(c.x + Math.sin(camH) * 9, 0, c.z + Math.cos(camH) * 9); const ly = c.y + 1.6; c.ly = c.ly === undefined ? ly : c.ly + (ly - c.ly) * Math.min(1, dt * 9); camL.y = c.ly; cam.lookAt(camL);
    const fv = (cam.aspect < 1 ? 70 : 56) + Math.min(9, Math.abs(f) * 0.24); if (Math.abs(cam.fov - fv) > 0.05) { cam.fov += (fv - cam.fov) * Math.min(1, dt * 4); cam.updateProjectionMatrix(); }
  }
  let pr = Math.min(2, devicePixelRatio || 1);
  const size = () => { const W = innerWidth, H = innerHeight; if (!W || !H) return; // gerade ausgeblendet
    rend.setPixelRatio(pr); rend.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix(); }; addEventListener('resize', size); size();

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
      arrow.visible = true; arrow.position.set(c.x, c.y + 5.6 + Math.sin(clockT * 5) * 0.15, c.z); let da = Math.atan2(q.x - c.x, q.z - c.z) - arrow.rotation.y; arrow.rotation.y += Math.atan2(Math.sin(da), Math.cos(da)) * Math.min(1, dt * 9);
      mark.children[0].scale.setScalar(1 + Math.sin(clockT * 5) * 0.04);
      hudT -= dt; if (hudT <= 0) { hudT = 0.1; const t = Math.max(0, Math.ceil(time)); const timed = race || (carrying && !goods); $('clock').style.visibility = timed && (race || !late) ? '' : 'hidden'; $('clock').textContent = t; $('clock').classList.toggle('low', t <= (race ? 10 : 5)); $('jobd').textContent = Math.round(Math.max(td, d0) / 5) * 5 + ' m' + (carrying && !goods ? ', bringt ' + euro(late ? Math.round(pay / 20) * 10 : pay) : goods && carrying ? ', ' + goods.n + ' Kisten' : ''); drawMini(); }
      if (engG) { const a = Math.abs(f), g = a % 13 / 13; eng.frequency.setTargetAtTime(48 + g * 42 + a * 1.3, ac.currentTime, 0.05); flt.frequency.setTargetAtTime(260 + a * 16, ac.currentTime, 0.08); engG.gain.setTargetAtTime(input.gas ? 0.13 : 0.06, ac.currentTime, 0.08); }
      if (race && time <= 0) endRun();
    } else if (mode === 'menu') { pose(dt); world(dt); arrow.visible = false; }
    mark.visible = mode !== 'menu';
    if (NET.online) { moveOthers(dt); acctT += dt; if (acctT > 15) syncAcct();
      const v = Math.hypot(c.vx, c.vz) > 0.4, q = (n) => Math.round(n * 10) / 10; NET.sendPos(performance.now(), [q(c.x), q(c.z), q(c.y), Math.round(((c.h % 6.2832) + 6.2832) % 6.2832 * 100) / 100, v ? q(c.vx) : 0, v ? q(c.vz) : 0, v && mode === 'run' ? q(-c.steer * 1.5) : 0, (c.air ? 1 : 0) + (carrying ? 2 : 0)]); }
    if (mode !== 'pause') camera(dt, f);
    sun.position.set(c.x + SUN.x, c.y + SUN.y, c.z + SUN.z); sun.target.position.set(c.x, c.y, c.z);
  }
  let last = 0, manual = false;
  function frame(t) {
    if (manual) return; requestAnimationFrame(frame); const raw = (t - last) / 1000; last = t; if (raw <= 0) return;
    if (mode === 'run' && raw < 0.5) { fps.n++; fps.t += raw; slow = slow * 0.97 + raw * 0.03; // zu langsam: erst Auflösung, dann Schatten reduzieren
      if (fps.n % 90 === 0 && slow > 0.024) { if (pr > 1.01) { pr = Math.max(1, pr - 0.35); size(); } else if (rend.shadowMap.enabled) { rend.shadowMap.enabled = false; sun.castShadow = false; scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; }); } } }
    tick(Math.min(raw, 0.06)); if (mode !== 'pause' || NET.online) rend.render(scene, cam);
  }
  $('bstart').disabled = $('brace').disabled = false; $('bstart').textContent = 'Losfahren'; if (AVD) startUi(); if (document.fonts && document.fonts.load) document.fonts.load('600 40px Fredoka').then(() => save.shops.concat(w.plots.map((p, i) => ({ plot: i }))).forEach((q) => drawPlot(q.plot))).catch(() => {}); // Schilder mit geladener Schrift neu malen
  requestAnimationFrame(frame);
  // Nur für Tests: Uhr anhalten und Einzelbilder rechnen
  window.__drive = { form: (k) => { myForm = setForm(k); }, others, NET, save, shopPanel, get x() { return { race, goods, goto, near, pay, late }; }, view: (x, y, z, a, b, d) => { sun.position.set(a + SUN.x, b + SUN.y, d + SUN.z); sun.target.position.set(a, b, d); cam.fov = 55; cam.updateProjectionMatrix(); cam.position.set(x, y, z); cam.lookAt(a, b, d); rend.render(scene, cam); }, w, c, input, tick, render: () => rend.render(scene, cam), stop: () => { manual = true; }, info: () => rend.info.render, get s() { return { mode, time, cash, done, target, fld, carrying, slip, ramps, towers, trees }; }, setMode: (m) => { mode = m; } };
})();
