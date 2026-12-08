/* AutoVerse – Hilfsfunktionen */
window.AV = window.AV || {};
(function (AV) {
  'use strict';
  const U = {};

  U.$ = (sel, root) => (root || document).querySelector(sel);
  U.$$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  U.esc = (v) => String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  U.uid = (prefix) => (prefix || '') + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  U.rand = () => {
    if (window.crypto && crypto.getRandomValues) {
      const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] / 4294967296;
    }
    return Math.random();
  };
  U.randInt = (min, max) => Math.floor(U.rand() * (max - min + 1)) + min;
  U.pick = (arr) => arr[Math.floor(U.rand() * arr.length)];
  U.weighted = (items, weightFn) => {
    const total = items.reduce((s, it) => s + Math.max(0, weightFn(it)), 0);
    if (total <= 0) return items[0];
    let r = U.rand() * total;
    for (const it of items) { r -= Math.max(0, weightFn(it)); if (r < 0) return it; }
    return items[items.length - 1];
  };
  U.shuffle = (arr) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(U.rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  U.clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  const nf = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 });
  U.num = (n) => nf.format(Math.round(n || 0));
  U.money = (n) => nf.format(Math.round(n || 0)) + ' €';

  /* Deutsche Eingaben wie "5.000", "5000 €", "1,5k" -> ganze Euro. Gibt NaN bei Unsinn. */
  U.parseAmount = (raw) => {
    if (raw == null) return NaN;
    let s = String(raw).trim().toLowerCase().replace(/€|eur|\s/g, '');
    if (!s) return NaN;
    let mult = 1;
    if (/k$/.test(s)) { mult = 1000; s = s.slice(0, -1); }
    else if (/(mio|m)$/.test(s)) { mult = 1000000; s = s.replace(/(mio|m)$/, ''); }
    if (!/^-?[\d.,]+$/.test(s)) return NaN;
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^\-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    const v = parseFloat(s) * mult;
    if (!isFinite(v)) return NaN;
    return Math.round(v);
  };

  U.date = (ts) => new Date(ts).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  U.dateLong = (ts) => new Date(ts).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  U.ago = (ts) => {
    const s = Math.round((Date.now() - ts) / 1000);
    if (s < 60) return 'gerade eben';
    if (s < 3600) return 'vor ' + Math.floor(s / 60) + ' Min.';
    if (s < 86400) return 'vor ' + Math.floor(s / 3600) + ' Std.';
    return U.date(ts);
  };

  U.clone = (o) => (typeof structuredClone === 'function' ? structuredClone(o) : JSON.parse(JSON.stringify(o)));

  U.debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

  /* Bild laden + verkleinern + als JPEG komprimieren */
  U.loadImage = (blobOrUrl) => new Promise((resolve, reject) => {
    const img = new Image();
    const url = typeof blobOrUrl === 'string' ? blobOrUrl : URL.createObjectURL(blobOrUrl);
    img.onload = () => { resolve(img); if (typeof blobOrUrl !== 'string') setTimeout(() => URL.revokeObjectURL(url), 1000); };
    img.onerror = () => reject(new Error('Bild konnte nicht geladen werden'));
    img.src = url;
  });
  U.compressImage = async (file, maxSide, quality) => {
    maxSide = maxSide || 900; quality = quality || 0.72;
    const img = await U.loadImage(file);
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0, w, h);
    const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', quality));
    return { blob, width: w, height: h };
  };
  U.blobToDataURL = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob); });
  U.dataURLToBlob = (dataUrl) => {
    const [head, body] = dataUrl.split(',');
    const mime = (head.match(/data:([^;]+)/) || [])[1] || 'application/octet-stream';
    const bin = atob(body); const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: mime });
  };

  AV.U = U;
})(window.AV);
