/* AutoVerse V3 Phase 2 – Oberfläche: Level, Erfahrungspunkte, Superkräfte, geheime Kräfte */
(function (AV) {
  'use strict';
  const U = AV.U, C = AV.C, UI = AV.UI, esc = U.esc;
  const V = UI.views, A = UI.acts;
  const isClient = () => !!(AV.Online && AV.Online.mode === 'client');
  const gm = (html) => (isClient() ? '' : html);

  UI.levelBadge = (c) => (C.evo().xpOn ? '<span class="badge lvb">Lv ' + C.carLevel(c) + '</span>' : '');
  UI.levelCard = (c) => {
    const e = C.evo(); if (!e.xpOn) return '';
    const li = C.levelInfo(c), open = C.openRewards(c);
    return '<div class="card lvcard"><div class="row"><div class="lvnum">' + li.level + '</div><div class="grow"><b>Level ' + li.level + (li.max ? ' (Maximum)' : '') + '</b><div class="small muted">' + li.xp + ' XP' + (li.max ? '' : ' · noch ' + (li.need - li.into) + ' XP bis Level ' + (li.level + 1)) + '</div>' +
      '<div class="xpbar"><i style="width:' + li.pct + '%"></i></div>' + (li.next ? '<div class="small muted">Nächste Belohnung: Level ' + li.next.level + ' · ' + esc(C.REWARD_KINDS[li.next.kind]) + '</div>' : '') + '</div></div>' +
      open.map((r) => '<button class="btn pri block" style="margin-top:10px" data-act="evoReward" data-id="' + esc(c.id) + '" data-rid="' + esc(r.id) + '"' + (isClient() ? ' disabled' : '') + '>🎁 Belohnung Level ' + r.level + ': ' + esc(C.REWARD_KINDS[r.kind]) + (isClient() ? ' (Spielleiter löst ein)' : ' – einlösen') + '</button>').join('') +
      gm('<button class="btn block" style="margin-top:10px" data-act="evoXp" data-id="' + esc(c.id) + '">⭐ Erfahrungspunkte vergeben</button>') +
      ((c.xpLog || []).length ? '<details style="margin-top:10px"><summary class="small muted" style="cursor:pointer">Entwicklungsgeschichte (' + c.xpLog.length + ')</summary><div class="small" style="margin-top:6px">' + c.xpLog.slice(0, 40).map((x) => '<div style="margin:3px 0"><b class="' + (x.xp > 0 ? 'pos' : 'neg') + '">' + (x.xp > 0 ? '+' : '') + x.xp + ' XP</b> ' + esc(x.reason || '') + ' <span class="muted">· R' + x.round + ' · Lv ' + x.level + '</span></div>').join('') + '</div></details>' : '') + '</div>';
  };
  /* Alle Fähigkeiten als Liste: Zusatzkräfte mit Stärke, Abklingzeit, aktiv; geheime Kraft als Schloss */
  UI.powersBlock = (c) => {
    const ps = C.carPowers(c).filter((x) => !x.main);
    const row = (x) => { const p = C.power(x.pid) || { icon: '❔', name: '?' }; return '<button class="power pwrow' + (x.active ? '' : ' off') + (x.secret ? ' secret' : '') + '" data-act="evoPower" data-id="' + esc(c.id) + '" data-pid="' + esc(x.pid) + '"><div class="pi" style="width:36px;height:36px;font-size:19px">' + esc(p.icon) + '</div><div class="grow" style="text-align:left"><b>' + (x.secret ? '✨ ' : '') + esc(p.name) + (x.active ? '' : ' <span class="tag">aus</span>') + '</b><div class="stars small">' + UI.stars(x.strength) + '</div><div class="small muted">' + esc((p.rules || '').replace(/\bS\b/g, String(x.strength))) + (x.cooldown ? ' · ⏱️ ' + x.cooldown + ' Runden Abklingzeit' : '') + '</div></div></button>'; };
    return '<div class="divider"></div><div class="row" style="margin-bottom:6px"><span class="small muted grow">Weitere Superkräfte (' + ps.length + ')</span>' + gm('<button class="btn sm ghost" data-act="evoAdd" data-id="' + esc(c.id) + '">+ Kraft</button>' + (C.carPowers(c).filter((x) => !x.secret).length >= 2 ? '<button class="btn sm ghost" data-act="evoCombine" data-id="' + esc(c.id) + '">🔀</button>' : '')) + '</div>' +
      ps.map(row).join('') +
      (c.secret ? '' : '<div class="power pwrow locked"><div class="pi" style="width:36px;height:36px;font-size:19px">🔒</div><div class="grow"><b>Geheime Superkraft ???</b><div class="small muted">Noch nicht entdeckt. Wird durch Level, besondere Leistungen oder Zufall freigeschaltet.</div></div>' + gm('<button class="btn sm" data-act="evoSecret" data-id="' + esc(c.id) + '">Freischalten</button>') + '</div>');
  };

  /* ---------- Aktionen ---------- */
  A.evoXp = (t) => {
    const id = t.dataset.id, e = C.evo();
    const s = UI.sheet('<h2>⭐ Erfahrungspunkte</h2><p class="small muted">Für besondere Leistungen im echten Spiel. Negative Zahl = Korrektur.</p>' +
      '<label class="f"><span>XP</span><input class="in" name="xp" inputmode="numeric" placeholder="z. B. 25"></label><div class="chips" style="margin:-4px 0 14px">' + e.xpPresets.map((v) => '<button type="button" data-act="pre" data-v="' + v + '">+' + v + '</button>').join('') + '</div>' +
      '<label class="f"><span>Wofür? (optional)</span><input class="in" name="why" maxlength="80" list="xpwhy"><datalist id="xpwhy">' + ['Rennen gewonnen', 'Gebäude gerettet', 'Mutiger Sprung', 'Auftrag erledigt', 'Kampf gewonnen'].map((x) => '<option value="' + x + '">').join('') + '</datalist></label>' +
      '<div class="err"></div><button class="btn pri block" data-act="ok">Vergeben</button>', {
      acts: {
        pre: (b) => { const i = U.$('[name=xp]', s.el); i.value = String((Number(i.value) || 0) + Number(b.dataset.v)); },
        ok: (b) => UI.once(b, () => UI.tryForm(s.el, () => {
          const r = C.giveXp(id, U.$('[name=xp]', s.el).value, U.$('[name=why]', s.el).value); s.close();
          if (r.after > r.before) { UI.levelUp(C.car(id), r.after); if (r.rewards.length) UI.toast('🎁 ' + r.rewards.length + ' neue Belohnung' + (r.rewards.length > 1 ? 'en' : '') + ' zum Einlösen', { ms: 5000 }); }
          else UI.toast('XP gespeichert');
        }))
      }
    });
  };
  const powerOptions = (c, excl) => C.state.powers.filter((p) => !p.secret && !excl.includes(p.id)).map((p) => '<option value="' + esc(p.id) + '">' + esc(p.icon + ' ' + p.name + ' (' + C.rarity(p.rarity).name + ')') + '</option>').join('');
  const owned = (c) => C.carPowers(c).map((x) => x.pid);
  A.evoReward = (t) => {
    const id = t.dataset.id, c = C.car(id), rw = (c.rewards || []).find((r) => r.id === t.dataset.rid); if (!rw) return;
    let body = '';
    if (rw.kind === 'power') body = '<label class="f"><span>Welche Superkraft?</span><select class="in" name="ch"><option value="random">🎲 Zufällig (passend zur Seltenheit)</option>' + powerOptions(c, owned(c)) + '</select></label>';
    if (rw.kind === 'upgrade') body = '<div class="chips" data-pick="ch"><button type="button" data-val="armor" class="on">🛡️ Panzerung +1</button><button type="button" data-val="speed">💨 Tempo +1</button></div>';
    if (rw.kind === 'boost') body = '<label class="f"><span>Welche Superkraft verstärken?</span><select class="in" name="ch">' + C.carPowers(c).filter((x) => x.strength < 10).map((x) => '<option value="' + esc(x.pid) + '">' + esc(C.power(x.pid).icon + ' ' + C.power(x.pid).name + ' (Stärke ' + x.strength + ')') + '</option>').join('') + '</select></label>';
    if (rw.kind === 'secret') body = '<p>Eine geheime Superkraft wird jetzt enthüllt …</p>';
    const s = UI.sheet('<h2>🎁 Belohnung Level ' + rw.level + '</h2><p class="small muted">' + esc(C.REWARD_KINDS[rw.kind]) + '</p>' + body + '<div class="err"></div><button class="btn pri block" data-act="ok">Einlösen</button>', {
      acts: { ok: (b) => UI.once(b, () => UI.tryForm(s.el, () => {
        const sel = U.$('[name=ch]', s.el), ch = sel ? sel.value : UI.pickVal(s.el, 'ch');
        const r = C.claimReward(id, rw.id, ch); s.close();
        if (r.secret) UI.secretReveal(r.secret); else UI.toast('✅ ' + r.text, { ms: 4000 });
      })) }
    });
  };
  A.evoAdd = (t) => {
    const id = t.dataset.id, c = C.car(id);
    const s = UI.sheet('<h2>⚡ Superkraft hinzufügen</h2><label class="f"><span>Superkraft</span><select class="in" name="pw">' + powerOptions(c, owned(c)) + '</select></label>' +
      '<p class="small muted">Eigene Superkräfte legst du unter Mehr → Superkräfte an.</p><div class="err"></div><div class="btnrow"><button class="btn" data-act="rnd">🎲 Zufällig</button><button class="btn pri" data-act="ok">Hinzufügen</button></div>', {
      acts: {
        rnd: (b) => UI.once(b, () => UI.tryForm(s.el, () => { const p = C.addCarPower(id, 'random'); s.close(); UI.toast('🎲 ' + C.power(p).icon + ' ' + C.power(p).name, { ms: 4000 }); })),
        ok: (b) => UI.once(b, () => UI.tryForm(s.el, () => { C.addCarPower(id, U.$('[name=pw]', s.el).value); s.close(); UI.toast('Hinzugefügt'); }))
      }
    });
  };
  A.evoCombine = (t) => {
    const id = t.dataset.id, c = C.car(id), ps = C.carPowers(c).filter((x) => !x.secret);
    const opt = ps.map((x) => '<option value="' + esc(x.pid) + '">' + esc(C.power(x.pid).icon + ' ' + C.power(x.pid).name + (x.main ? ' (Hauptkraft)' : '')) + '</option>').join('');
    const s = UI.sheet('<h2>🔀 Superkräfte kombinieren</h2><p class="small muted">Zwei Kräfte verschmelzen zu einer neuen. Sie ist eine Stufe stärker als die stärkere der beiden und gilt danach als eigene Superkraft.</p>' +
      '<label class="f"><span>Erste Kraft</span><select class="in" name="a">' + opt + '</select></label><label class="f"><span>Zweite Kraft</span><select class="in" name="b">' + opt + '</select></label><div class="err"></div><button class="btn pri block" data-act="ok">Kombinieren</button>', {
      mount: (el) => { const b = U.$('[name=b]', el); if (b.options.length > 1) b.selectedIndex = 1; },
      acts: { ok: (b) => UI.once(b, () => UI.tryForm(s.el, () => { const np = C.combinePowers(id, U.$('[name=a]', s.el).value, U.$('[name=b]', s.el).value); s.close(); UI.toast('🔀 ' + np.icon + ' ' + np.name, { ms: 4000 }); })) }
    });
  };
  A.evoSecret = async (t) => {
    const id = t.dataset.id;
    if (!(await UI.confirm({ title: 'Geheime Superkraft freischalten?', text: 'Zum Beispiel nach einer besonderen Leistung im echten Spiel. Eine zufällige geheime Kraft wird enthüllt' + (C.evo().secretValuePct ? ' und der Fahrzeugwert steigt um ' + C.evo().secretValuePct + ' %' : '') + '.', ok: 'Enthüllen' }))) return;
    const pid = UI.run(() => C.unlockSecret(id, 'Spielleiter'));
    if (pid) UI.secretReveal(pid);
  };
  A.evoPower = (t) => {
    const id = t.dataset.id, pid = t.dataset.pid;
    const s = UI.sheet('<div data-b></div>', {
      acts: {
        save: (b) => UI.once(b, () => UI.tryForm(s.el, () => { C.setPowerMeta(id, pid, { strength: U.$('[name=st]', s.el).value, cooldown: U.$('[name=cd]', s.el).value, active: U.$('[name=on]', s.el).checked }); s.close(); UI.toast('Gespeichert'); })),
        up: (b) => UI.once(b, () => UI.tryForm(s.el, () => { C.improvePower(id, pid); s.close(); UI.toast('💪 Verbessert'); })),
        swap: (b) => UI.once(b, () => UI.tryForm(s.el, () => { C.swapPower(id, pid, U.$('[name=sw]', s.el).value); s.close(); UI.toast('Ausgetauscht'); })),
        del: async () => { s.close(); if (await UI.confirm({ title: 'Superkraft entfernen?', text: 'Nur von diesem Auto. Die Superkraft selbst bleibt in der Liste.', ok: 'Entfernen', danger: true })) UI.run(() => C.removeAbility(id, pid), 'Entfernt'); }
      }
    });
    const c = C.car(id), x = C.carPowers(c).find((q) => q.pid === pid), p = C.power(pid); if (!x || !p) { s.close(); return; }
    U.$('[data-b]', s.el).innerHTML = '<h2>' + esc(p.icon + ' ' + p.name) + (x.secret ? ' <span class="tag">geheim</span>' : '') + '</h2><p class="small muted">' + esc(p.desc || '') + '</p><p class="small">📜 ' + esc((p.rules || '').replace(/\bS\b/g, String(x.strength))) + '</p>' +
      (isClient() ? '<div class="summary">' + '<div class="line"><span>Stärke</span><b>' + x.strength + '</b></div><div class="line"><span>Abklingzeit</span><b>' + x.cooldown + ' Runden</b></div><div class="line"><span>Aktiv</span><b>' + (x.active ? 'ja' : 'nein') + '</b></div></div>' :
        '<div class="grid2"><label class="f"><span>Stärke (1–10)</span><input class="in" name="st" type="number" min="1" max="10" value="' + x.strength + '"></label><label class="f"><span>Abklingzeit (Runden)</span><input class="in" name="cd" type="number" min="0" max="99" value="' + x.cooldown + '"></label></div>' +
        '<label class="switch"><span>Aktiv (deaktivierte Kräfte gelten im Spiel nicht)</span><input type="checkbox" name="on"' + (x.active ? ' checked' : '') + '></label><div class="err"></div>' +
        '<div class="btnrow" style="margin-top:10px"><button class="btn pri" data-act="save">Speichern</button><button class="btn" data-act="up"' + (x.strength >= 10 ? ' disabled' : '') + '>💪 +1</button></div>' +
        (x.secret ? '' : '<div class="row" style="margin-top:12px"><select class="in grow" name="sw">' + powerOptions(c, owned(c)) + '</select><button class="btn" data-act="swap">🔁 Austauschen</button></div>' +
          (x.main ? '' : '<button class="btn danger block" style="margin-top:12px" data-act="del">Von diesem Auto entfernen</button>')));
  };

  /* ---------- Animationen ---------- */
  const overlay = (html, cls) => {
    const o = document.createElement('div'); o.className = 'reveal ' + (cls || ''); o.innerHTML = html; document.body.append(o);
    const close = () => { o.classList.add('out'); setTimeout(() => o.remove(), 400); };
    o.addEventListener('click', close); setTimeout(close, 4200);
    return o;
  };
  UI.secretReveal = (pid) => {
    const p = C.power(pid) || { icon: '✨', name: 'Geheime Kraft' };
    overlay('<div class="rays"></div><div class="rv-in"><div class="rv-lock">🔓</div><div class="rv-icon">' + esc(p.icon) + '</div><div class="lbl">Geheime Superkraft entdeckt!</div><div class="rv-name">' + esc(p.name) + '</div><div class="small muted">' + esc(p.desc || '') + '</div></div>', 'secret');
  };
  UI.levelUp = (car, lv) => overlay('<div class="rv-in"><div class="rv-icon">⭐</div><div class="lbl">' + esc(car.name) + '</div><div class="rv-name">Level ' + lv + '!</div></div>', 'lvup');

  /* ---------- Einstellungen ---------- */
  UI.evoSettings = () => {
    const e = C.evo();
    return '<div class="card" data-evoset><h3>⭐ Fahrzeugentwicklung</h3><label class="switch"><span>Level & Erfahrungspunkte</span><input type="checkbox" data-ev="xpOn"' + (e.xpOn ? ' checked' : '') + '></label>' +
      '<div class="grid2"><label class="f"><span>XP pro Level</span><input class="in" data-ev="xpPerLevel" inputmode="numeric" value="' + e.xpPerLevel + '"></label><label class="f"><span>Höchstes Level</span><input class="in" data-ev="maxCarLevel" inputmode="numeric" value="' + e.maxCarLevel + '"></label></div>' +
      '<label class="f"><span>XP-Schnellknöpfe (mit Komma getrennt)</span><input class="in" data-ev="xpPresets" value="' + esc(e.xpPresets.join(', ')) + '"></label>' +
      '<div class="small muted" style="margin-bottom:6px">Belohnungen pro Level</div>' + e.levelRewards.slice().sort((a, b) => a.level - b.level).map((r, i) => '<div class="row" style="margin-bottom:6px"><input class="in" style="width:80px" type="number" min="2" max="999" data-rl="' + i + '" value="' + r.level + '"><select class="in grow" data-rk="' + i + '">' + Object.entries(C.REWARD_KINDS).map(([k, l]) => '<option value="' + k + '"' + (r.kind === k ? ' selected' : '') + '>' + esc(l) + '</option>').join('') + '</select><button class="btn sm ghost" data-act="evRwDel" data-i="' + i + '">✕</button></div>').join('') +
      '<button class="btn sm" data-act="evRwAdd">+ Belohnung</button>' +
      '<div class="grid2" style="margin-top:12px"><label class="f"><span>Zufallsfund pro Runde (% je Auto, 0 = aus)</span><input class="in" data-ev="secretChanceRound" inputmode="decimal" value="' + e.secretChanceRound + '"></label><label class="f"><span>Wertsteigerung durch geheime Kraft (%)</span><input class="in" data-ev="secretValuePct" inputmode="numeric" value="' + e.secretValuePct + '"></label></div>' +
      '<p class="small muted" style="margin-bottom:0">Die Seite schlägt nur vor. Was im echten Spiel gilt, entscheidest du.</p></div>';
  };
  const sorted = (e) => e.levelRewards.slice().sort((a, b) => a.level - b.level);
  A.evRwAdd = () => { C.updateEvo((e) => { const max = e.levelRewards.reduce((a, r) => Math.max(a, r.level), 0); e.levelRewards.push({ level: max + 5, kind: 'power' }); }); UI.render(true); };
  A.evRwDel = (t) => { C.updateEvo((e) => { const l = sorted(e); l.splice(Number(t.dataset.i), 1); e.levelRewards = l; }); UI.render(true); };
  const origSettings = V.settings;
  V.settings = (...a) => {
    const o = origSettings(...a), m = o.mount;
    o.html = o.html.replace('<div class="card"><h3>🌋 Naturkatastrophen</h3>', UI.evoSettings() + '<div class="card"><h3>🌋 Naturkatastrophen</h3>');
    o.mount = (el) => {
      if (m) m(el);
      U.$$('[data-ev]', el).forEach((i) => i.addEventListener('change', () => {
        const k = i.dataset.ev;
        if (k === 'xpOn') { C.updateEvo((e) => { e.xpOn = i.checked; }); return; }
        if (k === 'xpPresets') { const v = i.value.split(/[,; ]+/).map(Number).filter((n) => n > 0 && n < 100000).slice(0, 6); if (!v.length) return UI.toast('Ungültiger Wert', { bad: true }); C.updateEvo((e) => { e.xpPresets = v; }); return UI.toast('Gespeichert'); }
        const v = parseFloat(String(i.value).replace(',', '.'));
        const lim = { xpPerLevel: [1, 100000], maxCarLevel: [1, 999], secretChanceRound: [0, 100], secretValuePct: [0, 1000] }[k];
        if (!Number.isFinite(v) || v < lim[0] || v > lim[1]) return UI.toast('Ungültiger Wert', { bad: true });
        C.updateEvo((e) => { e[k] = k === 'secretChanceRound' ? v : Math.round(v); }); UI.toast('Gespeichert');
      }));
      U.$$('[data-rl],[data-rk]', el).forEach((i) => i.addEventListener('change', () => {
        C.updateEvo((e) => { const l = sorted(e), r = l[Number(i.dataset.rl != null ? i.dataset.rl : i.dataset.rk)]; if (i.dataset.rl != null) r.level = U.clamp(Math.round(Number(i.value) || 2), 2, 999); else r.kind = i.value; e.levelRewards = l; });
        UI.toast('Gespeichert');
      }));
    };
    return o;
  };
})(window.AV);
