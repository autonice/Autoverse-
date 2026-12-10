/* AutoVerse V2 – drehbare 3D-Ansicht der Weltkarte (WebGL, ohne Bibliotheken) */
(function (AV) {
  'use strict';
  const U = AV.U, C = AV.C, G = AV.Grid, P = AV.Geo, UI = AV.UI;
  const V = UI.views;
  let view = null;
  const cam = { yaw: 0.6, pitch: 0.75, dist: 0, ex: 1.5 };

  V.world3d = () => {
    const m = C.state.map;
    if (!m.w) return { title: '3D-Ansicht', parent: 'world', html: UI.empty('🗺️', 'Noch keine Weltkarte.', '<button class="btn pri" data-go="world">Zur Weltkarte</button>') };
    return {
      title: '3D-Ansicht', parent: 'world', full: true,
      html: '<div class="mapwrap"><canvas data-3d></canvas>' +
        '<div class="maptop"><button class="btn sm" data-go="world">🗺️ Karte</button><span class="grow"></span><button class="btn sm" data-act="rot" data-d="-1" aria-label="Links drehen">⟲</button><button class="btn sm" data-act="rot" data-d="1" aria-label="Rechts drehen">⟳</button><button class="btn sm" data-act="top" aria-label="Von oben">⬇️</button><button class="btn sm" data-act="reset" aria-label="Zurücksetzen">⤢</button></div>' +
        '<div class="mapopt" style="bottom:8px"><span>Höhe</span><input type="range" min="0.5" max="4" step="0.25" value="' + cam.ex + '" data-ex class="grow"><span class="small muted">Ziehen = drehen · 2 Finger = zoomen</span></div>' +
        '<div class="empty" data-no3d hidden style="position:absolute;left:16px;right:16px;top:40%">Dieses Gerät unterstützt keine 3D-Grafik (WebGL).</div></div>',
      mount: (el) => mount(el),
      unmount: () => { if (view) { view.dead = true; if (view.ro) view.ro.disconnect(); view = null; } },
      onChange: () => { if (view) { view.build(); view.draw(); } },
      acts: {
        rot: (t) => { cam.yaw += Number(t.dataset.d) * Math.PI / 4; view && view.draw(); },
        top: () => { cam.pitch = 1.45; view && view.draw(); },
        reset: () => { cam.yaw = 0.6; cam.pitch = 0.75; cam.dist = 0; view && view.draw(); }
      }
    };
  };

  /* ---- kleine Matrix-Helfer (Spalten-Hauptordnung wie WebGL) ---- */
  const persp = (fov, asp, n, f) => { const t = 1 / Math.tan(fov / 2), nf = 1 / (n - f); return [t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) * nf, -1, 0, 0, 2 * f * n * nf, 0]; };
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const lookAt = (e, c, up) => { const z = norm(sub(e, c)), x = norm(cross(up, z)), y = cross(z, x); return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e), -dot(y, e), -dot(z, e), 1]; };
  const mul = (a, b) => { const o = new Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k]; o[i * 4 + j] = s; } return o; };

  const VS = 'attribute vec3 p;attribute vec3 c;attribute vec3 n;uniform mat4 m;varying vec3 vp;varying vec3 vc;varying vec3 vn;void main(){vp=p;vc=c;vn=n;gl_Position=m*vec4(p,1.0);}';
  const FS = 'precision mediump float;varying vec3 vp;varying vec3 vc;varying vec3 vn;uniform vec3 L;uniform vec3 E;uniform float W;uniform vec3 F;uniform vec2 FD;' +
    'void main(){vec3 V=normalize(E-vp);float d=length(E-vp);float f=clamp((d-FD.x)/FD.y,0.0,0.55);' +
    'if(W>0.5){vec3 n=normalize(vec3(sin(vp.x*0.31+vp.z*0.17)*0.025+sin(vp.x*0.11-vp.z*0.43)*0.02,1.0,cos(vp.z*0.37-vp.x*0.23)*0.025+cos(vp.z*0.13+vp.x*0.41)*0.02));float fr=pow(1.0-max(dot(V,n),0.0),3.0);' +
    'vec3 col=mix(vec3(0.09,0.40,0.66),vec3(0.5,0.72,0.95),fr*0.7);float sp=pow(max(dot(reflect(-L,n),V),0.0),70.0);col+=vec3(1.0,0.97,0.9)*sp*0.7;' +
    'gl_FragColor=vec4(mix(col,F,f),0.42+fr*0.4);}' +
    'else{vec3 n=normalize(vn);float df=max(dot(n,L),0.0);vec3 hemi=mix(vec3(0.16,0.14,0.20),vec3(0.50,0.58,0.80),n.y*0.5+0.5);' +
    'vec3 col=vc*(hemi*0.5+vec3(1.0,0.95,0.85)*df*0.95);float rim=pow(1.0-max(dot(n,V),0.0),4.0)*0.12;col+=rim;gl_FragColor=vec4(mix(col,F,f),1.0);}}';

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
  AV.buildMesh = (ex) => {
    const m = C.state.map, cells = C.mapCells(), hs = C.mapHeights();
    const step = Math.max(1, Math.ceil(Math.max(m.w, m.h) / 150));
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
    // Meeresboden fällt von der Küste langsam ab -> heller Flachwasser-Saum statt harter Kante
    const dist = new Int16Array(gw * gh).fill(-1), q = [];
    for (let k = 0; k < gw * gh; k++) if (raw[k] > 0) { dist[k] = 0; q.push(k); }
    const maxD = Math.max(2, Math.round(7 / step));
    for (let qi = 0; qi < q.length; qi++) { const k = q[qi], d = dist[k]; if (d >= maxD) continue; const i = k % gw, j = (k / gw) | 0; for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = i + di, y = j + dj; if (x < 0 || y < 0 || x >= gw || y >= gh) continue; const n = y * gw + x; if (dist[n] < 0) { dist[n] = d + 1; q.push(n); } } }
    for (let k = 0; k < gw * gh; k++) if (raw[k] <= 0 && dist[k] > 0) raw[k] = Math.max(SEA, -0.1 + (SEA + 0.1) * Math.pow(dist[k] / maxD, 1.3));
    const passes = Math.max(1, Math.round(2 / Math.sqrt(step)));
    const H = blur(raw, gw, gh, passes), Lb = blur(lvl, gw, gh, passes);
    const LV = G.LEVELS.map((l) => l.color.map((v) => v / 255));
    const sand = [0.86, 0.79, 0.56], bed = [0.10, 0.27, 0.33];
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
    return { pos, col, nor, idx: idx.subarray(0, t), w: W, h: Hh, maxH, gw, gh, step, water };
  };
  function noise(x, y) { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); }
  function hex(h) { const n = parseInt(String(h).slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; }
  function mixc(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }

  function mount(el) {
    const wrap = U.$('.mapwrap', el), cv = U.$('canvas', wrap);
    const gl = cv.getContext('webgl', { antialias: true }) || cv.getContext('experimental-webgl');
    if (!gl) { U.$('[data-no3d]', el).hidden = false; return; }
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog); gl.useProgram(prog);
    const loc = { p: gl.getAttribLocation(prog, 'p'), c: gl.getAttribLocation(prog, 'c'), n: gl.getAttribLocation(prog, 'n'), m: gl.getUniformLocation(prog, 'm'), L: gl.getUniformLocation(prog, 'L'), E: gl.getUniformLocation(prog, 'E'), W: gl.getUniformLocation(prog, 'W'), F: gl.getUniformLocation(prog, 'F'), FD: gl.getUniformLocation(prog, 'FD') };
    const mk = () => ({ p: gl.createBuffer(), c: gl.createBuffer(), n: gl.createBuffer(), i: gl.createBuffer(), count: 0 });
    const buf = mk(), wbuf = mk();
    view = { dead: false, mesh: null };
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    let cw = 1, ch = 1;
    const resize = () => { const r = wrap.getBoundingClientRect(); cw = Math.max(1, r.width); ch = Math.max(1, r.height); cv.width = cw * dpr; cv.height = ch * dpr; view.draw(); };
    view.build = () => {
      const me = AV.buildMesh(cam.ex); view.mesh = me;
      const up = (b, g) => { [['p', g.pos], ['c', g.col], ['n', g.nor]].forEach(([k, d]) => { gl.bindBuffer(gl.ARRAY_BUFFER, b[k]); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); }); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b.i); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, g.idx, gl.STATIC_DRAW); b.count = g.idx.length; };
      up(buf, me); up(wbuf, me.water);
    };
    const bind = (b) => { [['p', loc.p], ['c', loc.c], ['n', loc.n]].forEach(([k, l]) => { gl.bindBuffer(gl.ARRAY_BUFFER, b[k]); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 3, gl.FLOAT, false, 0, 0); }); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b.i); };
    let raf = 0;
    view.draw = () => { if (raf || view.dead) return; raf = requestAnimationFrame(() => { raf = 0; paint(); }); };
    function paint() {
      if (!view || view.dead || !view.mesh) return;
      const me = view.mesh, span = Math.max(me.w, me.h, 10);
      if (!cam.dist) cam.dist = span * 1.7;
      cam.pitch = U.clamp(cam.pitch, 0.15, 1.5); cam.dist = U.clamp(cam.dist, span * 0.2, span * 4);
      const c = [me.w / 2, 0, me.h / 2];
      const eye = [c[0] + cam.dist * Math.cos(cam.pitch) * Math.sin(cam.yaw), c[1] + cam.dist * Math.sin(cam.pitch), c[2] + cam.dist * Math.cos(cam.pitch) * Math.cos(cam.yaw)];
      const mvp = mul(persp(0.8, cw / ch, span * 0.02, span * 10), lookAt(eye, c, [0, 1, 0]));
      gl.viewport(0, 0, cv.width, cv.height);
      const fog = [0.05, 0.07, 0.14];
      gl.clearColor(fog[0], fog[1], fog[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST);
      gl.uniformMatrix4fv(loc.m, false, new Float32Array(mvp)); gl.uniform3fv(loc.L, new Float32Array(norm([-0.55, 0.6, 0.45])));
      gl.uniform3fv(loc.E, new Float32Array(eye)); gl.uniform3fv(loc.F, new Float32Array(fog)); gl.uniform2fv(loc.FD, new Float32Array([cam.dist * 0.9, span * 2.2]));
      gl.disable(gl.BLEND); gl.depthMask(true); gl.uniform1f(loc.W, 0); bind(buf); gl.drawElements(gl.TRIANGLES, buf.count, gl.UNSIGNED_SHORT, 0);
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.uniform1f(loc.W, 1); bind(wbuf); gl.drawElements(gl.TRIANGLES, wbuf.count, gl.UNSIGNED_SHORT, 0); gl.depthMask(true);
    }
    view.build();
    resize();
    if (window.ResizeObserver) { view.ro = new ResizeObserver(resize); view.ro.observe(wrap); }
    const ex = U.$('[data-ex]', el); ex.addEventListener('input', () => { cam.ex = Number(ex.value); view.build(); view.draw(); });
    const pts = new Map(); let last = null, pinch = 0;
    cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); last = [e.clientX, e.clientY]; if (pts.size === 2) { const [a, b] = Array.from(pts.values()); pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); } });
    cv.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size >= 2) { const [a, b] = Array.from(pts.values()); const d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) cam.dist *= pinch / d; pinch = d; view.draw(); return; }
      cam.yaw -= (e.clientX - last[0]) * 0.008; cam.pitch += (e.clientY - last[1]) * 0.006; last = [e.clientX, e.clientY]; view.draw();
    });
    const up = (e) => { pts.delete(e.pointerId); pinch = 0; const r = Array.from(pts.values())[0]; if (r) last = r; };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', (e) => { e.preventDefault(); cam.dist *= e.deltaY < 0 ? 0.9 : 1.1; view.draw(); }, { passive: false });
    view.cam = cam;
    UI.view3d = view; // für Tests
  }
})(window.AV);
