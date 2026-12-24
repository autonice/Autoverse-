/* AutoVerse – Start */
(function (AV) {
  'use strict';
  const start = async () => {
    try {
      if (!window.indexedDB) throw new Error('Dieser Browser unterstützt keine lokale Datenbank (IndexedDB).');
      await AV.C.boot();
      AV.UI.init();
      AV.Drive.autostart();
    } catch (e) {
      console.error(e);
      document.querySelector('main').innerHTML = '<div class="empty" style="margin-top:20vh"><div class="ic">⚠️</div><b>AutoVerse konnte nicht starten.</b><br>' + AV.U.esc(e.message || e) +
        '<br><br><span class="small">Tipp: Im privaten Modus mancher Browser ist der Speicher gesperrt.</span></div>';
    }
  };
  start();
  // Beim Verlassen oder Wegwischen ausstehende Speichervorgänge abschließen
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') AV.C.flush(); });
  // Offline-Cache (optional – ohne HTTPS oder in eingeschränkten Umgebungen wird er einfach übersprungen)
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
  window.AutoVerse = AV;
})(window.AV);
