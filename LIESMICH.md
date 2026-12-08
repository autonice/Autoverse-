# AutoVerse V1.0

Digitale Spielverwaltung für das echte Spiel mit Spielzeugautos, Kapla-Steinen und selbst gebauten Landschaften.
Reines HTML/CSS/JavaScript, kein Build-Schritt, keine externen Dienste, keine Kosten.

## Online stellen (damit es auf dem Handy per Link läuft)

Die Seite braucht ein normales Hosting mit **https**. Kostenlose Möglichkeiten:

**GitHub Pages**
1. Auf github.com ein neues **öffentliches** Repository anlegen (z. B. `autoverse`).
2. Alle Dateien aus diesem Ordner hochladen („Add file → Upload files“), so dass `index.html` ganz oben liegt.
3. Settings → Pages → Branch `main`, Ordner `/ (root)` → Save.
4. Nach 1–2 Minuten ist die Seite unter `https://DEINNAME.github.io/autoverse/` erreichbar.

**Netlify Drop**
1. app.netlify.com/drop öffnen (kostenloses Konto).
2. Den ganzen Ordner ins Browserfenster ziehen – fertig, Netlify zeigt den Link.

## Auf dem Handy

1. Link im Browser öffnen.
2. Empfohlen: **Zum Home-Bildschirm hinzufügen**
   - iPhone (Safari): Teilen → „Zum Home-Bildschirm“
   - Android (Chrome): Menü ⋮ → „App installieren“
3. Danach startet AutoVerse wie eine App, ohne Browserleiste, und läuft auch offline.

Wichtig fürs iPhone: Safari löscht gespeicherte Daten von Webseiten, die 7 Tage nicht benutzt wurden.
Als Home-Bildschirm-App gilt das nicht. Zusätzlich regelmäßig unter *Mehr → Spielstände → Backup* sichern.

## Lokal ausprobieren (am PC)

`index.html` direkt im Browser öffnen funktioniert für fast alles. Für den Offline-Cache braucht es https.

## Aufbau

- `js/core.js` – Spiellogik (Buchungen, Storno, Autos, Laden, Handel, Auktionen, Gebiete, Ereignisse)
- `js/grid.js` – Bildverarbeitung der Weltkarte (Farberkennung, Inseln erkennen)
- `js/data.js` – 56 Superkräfte, Namenslisten, Ereignisse, Standardregeln
- `js/views.js`, `js/mapui.js`, `js/ui.js` – Oberfläche
- `sw.js` – Offline-Cache. Nach Änderungen an Dateien die Versionsnummer `CACHE` erhöhen.
