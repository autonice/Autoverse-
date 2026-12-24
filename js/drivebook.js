/* AutoVerse – Konto des Fahrspiels. Es gibt nur ein Geld: das Konto des Spielers.
   Lieferlohn und Ladenverkäufe zahlt die Weltbank aus ihrer Reserve, Ware und Bauten gehen an sie zurück. Reicht die
   Reserve nicht, entsteht der fehlende Teil als gekennzeichnetes neues Geld, damit Fahren sich immer lohnt.
   Online prüft und bucht das Gerät des Spielleiters: Läden, Ware und Verdienst je Zeit stehen in state.drive. */
(function (AV) {
  'use strict';
  const C = AV.C, S = window.Shops;
  const fail = (m) => { throw new C.GameError(m); };
  const RATE = 14, MAX = 3000; // höchstens verdienbar: je Sekunde / auf einmal (vor dem Preisfaktor)
  const whole = (v, max) => { const n = Math.floor(Number(v)); return n > 0 ? Math.min(n, max) : 0; };
  /* Preise im Fahrspiel passen sich dem Startkapital an: 50.000 € Startkapital = Faktor 5 */
  C.driveScale = () => Math.min(50, Math.max(1, Math.round((Number(C.state.settings.startCapital) || 0) / 10000)));
  C.driveLedger = (pid) => (C.state.drive || {})[pid] || null;
  /* d = {imp, job, sales: {plot: Stück}, act: {k, plot, …}} – alles in einer Buchung */
  C.driveBook = (pid, d, key) => {
    if (C.state && !C.state.drive && AV.Online && AV.Online.mode !== 'client') C.snapshot('Vor dem gemeinsamen Konto').catch((e) => console.warn(e));
    return C.mutate((s) => {
      const p = C.player(pid); if (!p || p.deleted) fail('Spieler existiert nicht.'); if (!d || typeof d !== 'object') fail('Unbekannte Aktion.');
      const F = C.driveScale(), now = Date.now(); S.scale(F);
      s.drive = s.drive || {}; const L = s.drive[pid] = s.drive[pid] || { shops: {}, t: now, credit: MAX * F };
      let earn = 0, title = 'Lieferungen';
      if (!L.imp) { // einmalig: altes Fahrgeld und schon gebaute Läden übernehmen
        L.imp = now; const o = d.imp; if (o) { const m = whole(o.money, 5000) * F; if (m) { earn += m; title = 'Fahrgeld übernommen'; }
          for (const q of Array.isArray(o.shops) ? o.shops.slice(0, 12) : []) { const t = S.TYPES.find((x) => x.id === q.type); if (t && q.plot >= 0 && q.plot < 40 && q.plot % 1 === 0) L.shops[q.plot] = { type: t.id, lvl: Math.min(S.MAXL, Math.max(1, q.lvl | 0)), stock: whole(q.stock, 36) }; } }
      }
      L.credit = Math.min(MAX * F, L.credit + Math.max(0, now - L.t) / 1000 * RATE * F); L.t = now;
      const job = whole(d.job, Math.floor(L.credit)); L.credit -= job; earn += job; let sold = 0;
      for (const k in d.sales || {}) { const sh = L.shops[k]; if (!sh) continue; const n = whole(d.sales[k], sh.stock); sh.stock -= n; sold += n * S.sell(sh); }
      if (sold && !job && title === 'Lieferungen') title = 'Shop-Verkäufe'; else if (sold && job) title = 'Lieferungen und Shops'; earn += sold;
      const bank = s.bank.balance; if (earn) C.commit({ type: 'drive', key: key ? key + '-e' : undefined, title, mint: Math.max(0, earn - bank), money: [{ from: null, to: pid, amount: earn }] });
      const a = d.act; if (!a) return L;
      const own = L.shops[a.plot], pay = (n, t) => C.commit({ type: 'drive', key, title: t, money: [{ from: pid, to: null, amount: n }] }), okPlot = (n) => n >= 0 && n < 40 && n % 1 === 0;
      if (a.k === 'build') { const t = S.TYPES.find((x) => x.id === a.type); if (!t || !okPlot(a.plot)) fail('Diesen Shop gibt es nicht.'); if (own) fail('Hier steht schon dein Shop.'); pay(t.price, 'Shop gebaut: ' + t.name); L.shops[a.plot] = { type: t.id, lvl: 1, stock: 0 }; return L; }
      if (!own) fail('Diesen Shop hast du nicht.'); const t = S.type(own);
      if (a.k === 'up') { const c = S.upCost(own); if (!c) fail('Der Shop ist voll ausgebaut.'); pay(c, 'Shop ausgebaut: ' + t.name); own.lvl++; }
      else if (a.k === 'goods') { const n = whole(a.n, S.cap(own)); if (!n) fail('Keine Ware gewählt.'); pay(n * t.buy, 'Ware für ' + t.name); own.stock += n; }
      else if (a.k === 'move') { if (!okPlot(a.to) || L.shops[a.to]) fail('Dieser Platz ist belegt.'); L.shops[a.to] = own; delete L.shops[a.plot]; }
      else if (a.k === 'refund') { const n = S.refund(own); delete L.shops[a.plot]; C.commit({ type: 'drive', title: 'Geld zurück: ' + t.name, mint: Math.max(0, n - s.bank.balance), money: [{ from: null, to: pid, amount: n }] }); }
      else fail('Unbekannte Aktion.');
      return L;
    }, { type: 'drive' });
  };
  C.TX_TYPES.drive = 'Fahrspiel';
})(window.AV);
