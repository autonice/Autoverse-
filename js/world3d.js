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

  const VS = 'attribute vec3 p;attribute vec3 c;attribute vec3 n;uniform mat4 m;uniform vec3 L;varying vec3 v;void main(){gl_Position=m*vec4(p,1.0);float d=max(dot(normalize(n),L),0.0);v=c*(0.38+0.7*d);}';
  const FS = 'precision mediump float;varying vec3 v;void main(){gl_FragColor=vec4(v,1.0);}';

  /* Gitter aus der Karte bauen (für Tests ohne WebGL nutzbar) */
  AV.buildMesh = (ex) => {
    const m = C.state.map, cells = C.mapCells(), hs = C.mapHeights();
    const step = Math.max(1, Math.ceil(Math.max(m.w, m.h) / 150));
    const gw = Math.ceil(m.w / step), gh = Math.ceil(m.h / step);
    const H = new Float32Array(gw * gh), col = new Float32Array(gw * gh * 3);
    const { labels } = C.mapLabels();
    const islandCol = new Map();
    m.islands.forEach((i) => { if (i.lost || !i.ownerId) return; const p = C.player(i.ownerId); if (!p) return; const lab = labels[i.ay * m.w + i.ax]; if (lab >= 0) islandCol.set(lab, hex(p.color)); });
    const plots = m.plots.map((p) => ({ p, o: p.ownerId && C.player(p.ownerId) ? hex(C.player(p.ownerId).color) : [1, 1, 1] }));
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
      const x = Math.min(m.w - 1, i * step), y = Math.min(m.h - 1, j * step), ci = y * m.w + x, k = j * gw + i;
      let c;
      if (cells[ci]) {
        const lv = hs[ci]; H[k] = (0.35 + lv * 0.6) * ex;
        c = G.LEVELS[lv].color.map((v) => v / 255);
        const t = islandCol.get(labels[ci]); if (t) c = mixc(c, t, 0.35);
        for (const q of plots) if (x + 0.5 >= q.p.x && x + 0.5 <= q.p.x + q.p.w && y + 0.5 >= q.p.y && y + 0.5 <= q.p.y + q.p.h && P.contains(q.p.pts, x + 0.5, y + 0.5)) { c = mixc(c, q.o, 0.45); break; }
      } else { H[k] = 0; c = [0.16, 0.42, 0.78]; }
      col[k * 3] = c[0]; col[k * 3 + 1] = c[1]; col[k * 3 + 2] = c[2];
    }
    const pos = new Float32Array(gw * gh * 3), nor = new Float32Array(gw * gh * 3);
    const at = (i, j) => H[U.clamp(j, 0, gh - 1) * gw + U.clamp(i, 0, gw - 1)];
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
      const k = j * gw + i; pos[k * 3] = i * step; pos[k * 3 + 1] = H[k]; pos[k * 3 + 2] = j * step;
      const nn = norm([-(at(i + 1, j) - at(i - 1, j)) / (2 * step), 1, -(at(i, j + 1) - at(i, j - 1)) / (2 * step)]);
      nor[k * 3] = nn[0]; nor[k * 3 + 1] = nn[1]; nor[k * 3 + 2] = nn[2];
    }
    const idx = new Uint16Array(Math.max(0, (gw - 1) * (gh - 1) * 6)); let t = 0;
    for (let j = 0; j < gh - 1; j++) for (let i = 0; i < gw - 1; i++) { const a = j * gw + i, b = a + 1, c2 = a + gw, d = c2 + 1; idx[t++] = a; idx[t++] = c2; idx[t++] = b; idx[t++] = b; idx[t++] = c2; idx[t++] = d; }
    let maxH = 0; for (let i = 0; i < H.length; i++) if (H[i] > maxH) maxH = H[i];
    return { pos, col, nor, idx, w: (gw - 1) * step, h: (gh - 1) * step, maxH, gw, gh, step };
  };
  function hex(h) { const n = parseInt(String(h).slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; }
  function mixc(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }

  function mount(el) {
    const wrap = U.$('.mapwrap', el), cv = U.$('canvas', wrap);
    const gl = cv.getContext('webgl', { antialias: true }) || cv.getContext('experimental-webgl');
    if (!gl) { U.$('[data-no3d]', el).hidden = false; return; }
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog); gl.useProgram(prog);
    const loc = { p: gl.getAttribLocation(prog, 'p'), c: gl.getAttribLocation(prog, 'c'), n: gl.getAttribLocation(prog, 'n'), m: gl.getUniformLocation(prog, 'm'), L: gl.getUniformLocation(prog, 'L') };
    const buf = { p: gl.createBuffer(), c: gl.createBuffer(), n: gl.createBuffer(), i: gl.createBuffer() };
    view = { dead: false, mesh: null };
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    let cw = 1, ch = 1;
    const resize = () => { const r = wrap.getBoundingClientRect(); cw = Math.max(1, r.width); ch = Math.max(1, r.height); cv.width = cw * dpr; cv.height = ch * dpr; view.draw(); };
    view.build = () => {
      const me = AV.buildMesh(cam.ex); view.mesh = me;
      const put = (b, data, l, size) => { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, 0, 0); };
      put(buf.p, me.pos, loc.p, 3); put(buf.c, me.col, loc.c, 3); put(buf.n, me.nor, loc.n, 3);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buf.i); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, me.idx, gl.STATIC_DRAW);
    };
    let raf = 0;
    view.draw = () => { if (raf || view.dead) return; raf = requestAnimationFrame(() => { raf = 0; paint(); }); };
    function paint() {
      if (!view || view.dead || !view.mesh) return;
      const me = view.mesh, span = Math.max(me.w, me.h, 10);
      if (!cam.dist) cam.dist = span * 1.7;
      cam.pitch = U.clamp(cam.pitch, 0.15, 1.5); cam.dist = U.clamp(cam.dist, span * 0.2, span * 4);
      const c = [me.w / 2, me.maxH * 0.25, me.h / 2];
      const eye = [c[0] + cam.dist * Math.cos(cam.pitch) * Math.sin(cam.yaw), c[1] + cam.dist * Math.sin(cam.pitch), c[2] + cam.dist * Math.cos(cam.pitch) * Math.cos(cam.yaw)];
      const mvp = mul(persp(0.8, cw / ch, span * 0.02, span * 10), lookAt(eye, c, [0, 1, 0]));
      gl.viewport(0, 0, cv.width, cv.height);
      gl.clearColor(0.05, 0.07, 0.14, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST);
      gl.uniformMatrix4fv(loc.m, false, new Float32Array(mvp)); gl.uniform3fv(loc.L, new Float32Array(norm([-0.5, 0.8, -0.3])));
      gl.drawElements(gl.TRIANGLES, me.idx.length, gl.UNSIGNED_SHORT, 0);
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
