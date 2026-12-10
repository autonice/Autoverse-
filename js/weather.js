/* AutoVerse V3 Phase 3 – Wetter und Jahreszeiten. Die Seite schlägt Auswirkungen nur vor, der Spielleiter entscheidet. */
(function (AV) {
  'use strict';
  const U = AV.U, C = AV.C;
  const fail = (m) => { throw new C.GameError(m); };
  C.roundHooks = C.roundHooks || [];

  C.SEASONS = [{ key: 'spring', name: 'Frühling', icon: '🌸' }, { key: 'summer', name: 'Sommer', icon: '☀️' }, { key: 'autumn', name: 'Herbst', icon: '🍂' }, { key: 'winter', name: 'Winter', icon: '❄️' }];
  C.WEATHER = {
    sun: { name: 'Sonnenschein', icon: '☀️', fx: ['Keine besonderen Auswirkungen – perfektes Fahrwetter.'] },
    rain: { name: 'Regen', icon: '🌧️', fx: ['Straßen sind rutschig: Autos fahren 1 Handbreit weniger weit.', 'Wasser-Superkräfte +1 Stärke.'] },
    storm: { name: 'Gewitter', icon: '⛈️', fx: ['Blitzeinschlag: Ein zufälliges Kapla-Gebäude verliert einen Stein.', 'Elektro-Superkräfte +1 Stärke.'] },
    snow: { name: 'Schneefall', icon: '🌨️', fx: ['Straßen sind schwer befahrbar: Autos fahren nur halb so weit.', 'Eis-Superkräfte +1 Stärke.'] },
    fog: { name: 'Nebel', icon: '🌫️', fx: ['Schlechte Sicht: Superkräfte mit Reichweite wirken nur halb so weit.'] },
    gale: { name: 'Sturm', icon: '🌪️', fx: ['Gebäude können beschädigt werden: Jeder Spieler kürzt sein höchstes Kapla-Gebäude um 1 Stein.', 'Flug-Superkräfte −1 Stärke.'] },
    heat: { name: 'Hitze', icon: '🥵', fx: ['Feuer-Superkräfte +1 Stärke.', 'Autos, die mehr als 3 Handbreit fahren, verlieren 5 % Zustand.'] },
    frost: { name: 'Frost', icon: '🥶', fx: ['Wasserflächen sind zugefroren: Autos dürfen über Wasser fahren.', 'Feuer-Superkräfte −1 Stärke.'] },
    hail: { name: 'Hagel', icon: '🧊', fx: ['Alle Autos, die nicht in einer Garage stehen, verlieren 5 % Zustand.'] }
  };
  /* Gewichte je Jahreszeit (ungefähre Häufigkeit in %) */
  C.WEATHER_ODDS = {
    spring: { sun: 35, rain: 30, storm: 8, fog: 12, gale: 8, hail: 5, frost: 2 },
    summer: { sun: 45, heat: 20, storm: 15, rain: 12, gale: 5, hail: 3 },
    autumn: { rain: 30, fog: 20, sun: 20, gale: 15, storm: 8, hail: 4, frost: 3 },
    winter: { snow: 35, frost: 25, fog: 15, sun: 15, gale: 7, hail: 3 }
  };
  C.defaultWx = () => ({ on: true, autoWeather: true, autoSeason: true, seasonLength: 4, effectsOn: true, off: {}, fx: {} });
  C.wx = () => { const w = Object.assign(C.defaultWx(), C.state.settings.wx || {}); w.off = w.off || {}; w.fx = w.fx || {}; return w; };
  C.updateWx = (fn) => C.updateSettings((st) => { st.wx = Object.assign(C.defaultWx(), st.wx || {}); fn(st.wx); });

  const ensure = (s) => {
    if (!s.world || !C.WEATHER[s.world.weather]) s.world = Object.assign({ season: 'spring', seasonRound: s.round || 1, weather: 'sun', locked: false, history: [] }, s.world && typeof s.world === 'object' ? s.world : {});
    if (!C.WEATHER[s.world.weather]) s.world.weather = 'sun';
    if (!C.SEASONS.some((x) => x.key === s.world.season)) s.world.season = 'spring';
    s.world.history = Array.isArray(s.world.history) ? s.world.history : [];
    return s.world;
  };
  C.world = () => ensure(C.state);
  C.season = (k) => C.SEASONS.find((x) => x.key === (k || C.world().season));
  C.weatherOf = (k) => C.WEATHER[k || C.world().weather];
  /* Vorgeschlagene Auswirkungen (abschaltbar, Text pro Wetter änderbar) */
  C.weatherEffects = (k) => {
    const w = C.wx(); k = k || C.world().weather;
    if (!w.on || !w.effectsOn || w.off[k]) return [];
    return (w.fx[k] != null ? String(w.fx[k]).split('\n') : C.WEATHER[k].fx).map((x) => x.trim()).filter(Boolean);
  };
  const record = (s, what, manual) => {
    const wo = ensure(s);
    wo.history.unshift({ ts: Date.now(), round: s.round, season: wo.season, weather: wo.weather, what, manual: !!manual });
    if (wo.history.length > 200) wo.history.length = 200;
  };
  C.rollWeatherKey = (season) => {
    const w = C.wx(), odds = Object.entries(C.WEATHER_ODDS[season] || C.WEATHER_ODDS.spring).filter(([k]) => !w.off[k]);
    if (!odds.length) return 'sun';
    return U.weighted(odds, ([, p]) => p)[0];
  };
  C.setWeather = (k) => C.mutate((s) => { if (!C.WEATHER[k]) fail('Unbekanntes Wetter.'); const wo = ensure(s); wo.weather = k; record(s, 'weather', true); return wo; }, { type: 'world' });
  C.setSeason = (k) => C.mutate((s) => { if (!C.SEASONS.some((x) => x.key === k)) fail('Unbekannte Jahreszeit.'); const wo = ensure(s); wo.season = k; wo.seasonRound = s.round; record(s, 'season', true); return wo; }, { type: 'world' });
  C.rollWeather = () => C.mutate((s) => { const wo = ensure(s); wo.weather = C.rollWeatherKey(wo.season); record(s, 'weather', true); return wo; }, { type: 'world' });
  C.lockWeather = (v) => C.mutate((s) => { ensure(s).locked = !!v; }, { type: 'world' });

  /* Rundenwechsel: Jahreszeit weiter nach x Runden, dann neues Wetter (falls nicht festgehalten) */
  C.roundHooks.push((s, round, out) => {
    const w = C.wx(); out.world = null; if (!w.on) return;
    const wo = ensure(s), next = round + 1, before = { season: wo.season, weather: wo.weather };
    if (w.autoSeason && next - (wo.seasonRound || 1) >= Math.max(1, w.seasonLength)) {
      const i = C.SEASONS.findIndex((x) => x.key === wo.season);
      wo.season = C.SEASONS[(i + 1) % 4].key; wo.seasonRound = next;
    }
    if (w.autoWeather && !wo.locked) wo.weather = C.rollWeatherKey(wo.season);
    const changed = before.season !== wo.season || before.weather !== wo.weather;
    if (changed) { s.round = next; record(s, before.season !== wo.season ? 'season' : 'weather', false); s.round = round; }
    out.world = { seasonChanged: before.season !== wo.season, season: wo.season, weather: wo.weather };
  });
})(window.AV);
