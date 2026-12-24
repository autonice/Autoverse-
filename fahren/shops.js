/* AutoVerse Lieferfahrt – eigene Shops (reine Spiellogik, ohne Anzeige).
   Kreislauf: Shop bauen, Ware am Hafen holen, Shop verkauft nach und nach, Kasse beim Vorbeifahren leeren. */
(function () {
  'use strict';
  const TYPES = [
    { id: 'bakery', name: 'Bäckerei', price: 600, buy: 6, sell: 26, every: 5, color: 0xb5622a, stripe: 0xffb469, wall: 'plaster', tint: 0xf8e3b8 },
    { id: 'toy', name: 'Spielzeugladen', price: 1800, buy: 20, sell: 72, every: 6, color: 0x2a6fb0, stripe: 0x6fb6ff, wall: 'plaster', tint: 0xf4d0c0 },
    { id: 'parts', name: 'Autoteile', price: 4500, buy: 48, sell: 165, every: 7, color: 0xb3271c, stripe: 0xff6a55, wall: 'brick', tint: 0xffffff }
  ];
  const MAXL = 3, CAP = [12, 24, 36], FACT = [1, 1.2, 1.45], START = 300;
  /* Preise mit einem Faktor an das Geld im Spiel anpassen (immer von den Grundpreisen aus) */
  const BASE = TYPES.map((t) => [t.price, t.buy, t.sell]), scale = (f) => TYPES.forEach((t, i) => { [t.price, t.buy, t.sell] = BASE[i].map((n) => Math.round(n * f)); });
  const type = (s) => TYPES.find((t) => t.id === s.type);
  const cap = (s) => CAP[s.lvl - 1], sell = (s) => Math.round(type(s).sell * FACT[s.lvl - 1]);
  const every = (s) => type(s).every / [1, 1.35, 1.8][s.lvl - 1];
  const upCost = (s) => s.lvl >= MAXL ? 0 : type(s).price * s.lvl;
  const refund = (s) => { let n = 0; for (let l = 1; l <= s.lvl; l++) n += type(s).price * Math.max(1, l - 1); return n; }; // alles, was in den Shop gesteckt wurde
  const cleanName = (n, t) => String(n || '').replace(/\s+/g, ' ').trim().slice(0, 18) || t.name;
  /* gespeicherten Stand prüfen, damit ein kaputter Eintrag nie das Spiel blockiert */
  function load(raw, plots) {
    const o = raw && typeof raw === 'object' ? raw : {}, num = (v, d, a, b) => Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d;
    const st = { best: num(o.best, 0, 0, 1e9), runs: num(o.runs, 0, 0, 1e9), mute: !!o.mute, ts: num(o.ts, 0, 0, 1e15), shops: [] };
    st.money = num(o.money, Math.max(START, st.best), 0, 1e12); // erster Start nach der Probe: Bestwert wird Startgeld
    for (const s of Array.isArray(o.shops) ? o.shops : []) { const t = s && TYPES.find((q) => q.id === s.type); if (!t || !(s.plot >= 0 && s.plot < plots && s.plot % 1 === 0) || st.shops.some((q) => q.plot === s.plot)) continue; const n = { plot: s.plot, type: t.id, name: cleanName(s.name, t), lvl: num(s.lvl, 1, 1, MAXL) | 0, till: num(s.till, 0, 0, 1e9), sold: num(s.sold, 0, 0, 1e6) | 0, t: 0 }; n.stock = num(s.stock, 0, 0, cap(n)) | 0; st.shops.push(n); }
    const w = o.owed || {}; st.owed = { job: num(w.job, 0, 0, 1e7) | 0, sales: {}, imp: w.imp || null }; for (const k in w.sales || {}) st.owed.sales[k] = num(w.sales[k], 0, 0, 1e5) | 0; // verdient, aber noch nicht gebucht
    return st;
  }
  const build = (st, plot, id, name) => { const t = TYPES.find((q) => q.id === id); if (!t || st.money < t.price || st.shops.some((s) => s.plot === plot)) return null; st.money -= t.price; const s = { plot, type: id, name: cleanName(name, t), lvl: 1, stock: 0, till: 0, sold: 0, t: 0 }; st.shops.push(s); return s; };
  const upgrade = (st, s) => { const c = upCost(s); if (!c || st.money < c) return false; st.money -= c; s.lvl++; return true; };
  /* Ware einkaufen: so viel wie ins Lager passt und bezahlbar ist */
  const units = (st, s) => Math.max(0, Math.min(cap(s) - s.stock, Math.floor(st.money / type(s).buy)));
  const buyGoods = (st, s) => { const n = units(st, s); st.money -= n * type(s).buy; return n; };
  const fill = (s, n) => { s.stock = Math.min(cap(s), s.stock + n); s.t = 0; };
  const empty = (st, s) => { const n = s.till; s.till = s.sold = 0; st.money += n; return n; };
  /* Verkauf; meldet Shops, deren Lager gerade leer wurde */
  function tick(st, dt) { const out = []; for (const s of st.shops) { if (!s.stock) continue; s.t += dt; while (s.t >= every(s) && s.stock) { s.t -= every(s); s.stock--; s.sold++; s.till += sell(s); if (!s.stock) out.push(s); } } return out; }
  const api = { TYPES, START, scale, MAXL, type, cap, sell, every, upCost, refund, load, build, upgrade, units, buyGoods, fill, empty, tick, cleanName };
  if (typeof module !== 'undefined') module.exports = api; else window.Shops = api;
})();
