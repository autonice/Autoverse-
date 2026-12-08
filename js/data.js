/* AutoVerse – Stammdaten: Seltenheiten, Superkräfte, Namen, Ereignisse, Regeln */
(function (AV) {
  'use strict';
  const D = {};

  D.RARITIES = [
    { key: 'common',    name: 'Gewöhnlich',   color: '#9aa3b2', prob: 40, min: 1000,  max: 3000,   bonus: 0 },
    { key: 'uncommon',  name: 'Ungewöhnlich', color: '#3ecf6e', prob: 25, min: 3000,  max: 7000,   bonus: 1 },
    { key: 'rare',      name: 'Selten',       color: '#3d8bff', prob: 18, min: 7000,  max: 15000,  bonus: 2 },
    { key: 'epic',      name: 'Episch',       color: '#a35cff', prob: 10, min: 15000, max: 35000,  bonus: 3 },
    { key: 'legendary', name: 'Legendär',     color: '#f5b82e', prob: 5,  min: 35000, max: 80000,  bonus: 4 },
    { key: 'mythic',    name: 'Mythisch',     color: '#ff4d5e', prob: 2,  min: 80000, max: 200000, bonus: 5 }
  ];

  /* Superkräfte: [Name, Symbol, Basisstärke 1-5, Seltenheit, Beschreibung, Regel fürs echte Spiel]
     "S" in den Regeln = Stärke des Fahrzeugs (1–10). */
  const P = [
    ['Turbo', '🚀', 2, 'common', 'Kurzzeitiger Geschwindigkeitsschub.', 'Einmal pro Runde darf das Auto zusätzlich S Handbreit weiterfahren.'],
    ['Hupe des Schreckens', '📯', 1, 'common', 'Eine so laute Hupe, dass Gegner erschrecken.', 'Ein Gegner-Auto in einer Handspanne Abstand muss in seinem nächsten Zug 1 Handbreit zurücksetzen.'],
    ['Wasser', '💧', 2, 'common', 'Spritzt Wasserstrahlen und löscht Feuer.', 'Löscht Feuer an einem Auto oder Gebäude. Gegner in Reichweite verlieren S × 2 % Zustand.'],
    ['Schlammspritzer', '🟤', 1, 'common', 'Bewirft Gegner mit Schlamm.', 'Ein Gegner in 2 Handbreit Abstand darf in seinem nächsten Zug nur halb so weit fahren.'],
    ['Offroad', '⛰️', 2, 'common', 'Fährt über jedes Gelände.', 'Darf über Kapla-Hindernisse bis 2 Steine Höhe einfach hinwegfahren.'],
    ['Rammbock', '🐏', 2, 'common', 'Verstärkte Front zum Rammen.', 'Beim Rammen verliert der Gegner S × 3 % Zustand, das eigene Auto nur die Hälfte davon.'],
    ['Nebelwand', '🌫️', 1, 'common', 'Hüllt die Umgebung in dichten Nebel.', 'Gegner dürfen das Auto eine Runde lang nicht angreifen, wenn es mehr als 1 Handbreit entfernt ist.'],
    ['Ölspur', '🛢️', 2, 'common', 'Hinterlässt eine rutschige Ölspur.', 'Lege einen Papierstreifen als Ölspur. Wer darüber fährt, muss sein Auto um 90° drehen.'],
    ['Sprungfeder', '🦘', 2, 'common', 'Kann kurz hochspringen.', 'Einmal pro Runde über ein Hindernis oder ein anderes Auto springen.'],
    ['Wind', '🍃', 1, 'common', 'Erzeugt einen kräftigen Windstoß.', 'Schiebt ein Gegner-Auto bis zu S Fingerbreit in eine beliebige Richtung.'],
    ['Feuer', '🔥', 3, 'uncommon', 'Kann Flammen speien und Dinge entzünden.', 'Ein Gegner in einer Handspanne verliert S × 3 % Zustand. Kapla-Gebäude daneben gelten als brennend, bis sie gelöscht werden.'],
    ['Eis', '🧊', 3, 'uncommon', 'Friert Gegner und Wege ein.', 'Ein Gegner in Reichweite ist für 1 Runde eingefroren und darf nicht fahren.'],
    ['Magnetismus', '🧲', 3, 'uncommon', 'Zieht metallische Gegenstände an.', 'Zieht ein Gegner-Auto bis zu S Fingerbreit zu sich heran.'],
    ['Heilung', '💚', 3, 'uncommon', 'Repariert sich selbst oder Verbündete.', 'Einmal pro Runde: Ein eigenes oder verbündetes Auto erhält S × 2 % Zustand zurück.'],
    ['Schutzschild', '🛡️', 3, 'uncommon', 'Ein unsichtbares Kraftfeld schützt das Auto.', 'Der nächste Angriff richtet nur halben Schaden an. Danach 2 Runden Pause.'],
    ['Unterwasserfahrt', '🤿', 3, 'uncommon', 'Fährt auch unter Wasser.', 'Darf Wasserflächen (Fußboden) durchqueren, als wären es Straßen.'],
    ['Klettern', '🧗', 2, 'uncommon', 'Kann an Wänden hochfahren.', 'Darf auf Kapla-Gebäude hinauffahren und von oben angreifen (+1 Stärke).'],
    ['Tarnfarbe', '🦎', 2, 'uncommon', 'Passt die Farbe der Umgebung an.', 'Solange das Auto nicht fährt, kann es nicht als Ziel gewählt werden.'],
    ['Sandsturm', '🏜️', 3, 'uncommon', 'Wirbelt Sand auf und nimmt die Sicht.', 'Alle Gegner in 2 Handbreit verlieren ihren nächsten Angriff.'],
    ['Abschleppseil', '🪝', 2, 'uncommon', 'Zieht andere Fahrzeuge mit.', 'Darf ein anderes Auto mitziehen, beide bewegen sich zusammen.'],
    ['Blitz', '⚡', 4, 'rare', 'Schleudert elektrische Blitze.', 'Trifft ein Ziel bis 3 Handbreit entfernt: S × 4 % Schaden.'],
    ['Flug', '🪽', 4, 'rare', 'Kann kurze Strecken fliegen.', 'Darf einmal pro Runde frei über Wasser, Gebäude und Autos fliegen (max. eine Armlänge).'],
    ['Tornado', '🌪️', 4, 'rare', 'Erschafft einen kleinen Wirbelsturm.', 'Alle Autos in einer Handspanne werden umgedreht und verlieren S × 2 % Zustand.'],
    ['Laser', '🔴', 4, 'rare', 'Präziser Laserstrahl.', 'Gerade Linie ohne Hindernis: das erste getroffene Auto verliert S × 4 % Zustand.'],
    ['Erdbeben', '🌋', 4, 'rare', 'Lässt den Boden beben.', 'Ein Kapla-Gebäude in Reichweite darf umgestoßen werden. Autos daneben verlieren S × 2 % Zustand.'],
    ['Regeneration', '♻️', 3, 'rare', 'Repariert sich langsam von selbst.', 'Zu Beginn jeder Runde erhält das Auto automatisch S % Zustand zurück (Spielleiter trägt es ein).'],
    ['Energieschild', '🔰', 4, 'rare', 'Ein leuchtendes Energieschild.', 'Blockt einen kompletten Angriff. Aufladen dauert 3 Runden.'],
    ['Säure', '🧪', 3, 'rare', 'Ätzende Flüssigkeit zersetzt Panzerung.', 'Ein Gegner verliert eine Panzerungsstufe (nur für diesen Kampf) und S × 2 % Zustand.'],
    ['Echoortung', '🦇', 2, 'rare', 'Spürt versteckte Fahrzeuge auf.', 'Hebt Unsichtbarkeit und Tarnung von Gegnern in der Nähe sofort auf.'],
    ['Schallwelle', '🔊', 3, 'rare', 'Eine Druckwelle aus Schall.', 'Schiebt alle Autos in einer Handspanne 1 Handbreit weg.'],
    ['Pflanzenkraft', '🌿', 3, 'rare', 'Lässt Ranken wachsen, die Gegner festhalten.', 'Ein Gegner wird 1 Runde festgehalten. Kann Kapla-Brücken stabilisieren.'],
    ['Teleportation', '🌀', 5, 'epic', 'Verschwindet und taucht woanders auf.', 'Einmal pro Spiel: Auto an einen beliebigen Ort auf derselben Insel setzen.'],
    ['Unsichtbarkeit', '👻', 5, 'epic', 'Wird für kurze Zeit unsichtbar.', 'Für 2 Runden darf das Auto nicht angegriffen werden. Beim eigenen Angriff wird es sichtbar.'],
    ['Schattenmodus', '🌑', 4, 'epic', 'Verschmilzt mit Schatten.', 'Im Schatten eines Gebäudes ist das Auto unangreifbar und fährt doppelt so weit.'],
    ['Schwerkraft', '🪐', 5, 'epic', 'Verändert die Schwerkraft um sich herum.', 'Alle Gegner in 2 Handbreit können 1 Runde nicht fahren.'],
    ['Feuersturm', '☄️', 5, 'epic', 'Ein Ring aus Feuer.', 'Alle Gegner in einer Handspanne verlieren S × 3 % Zustand.'],
    ['Blizzard', '❄️', 5, 'epic', 'Eisiger Schneesturm.', 'Alle Gegner auf derselben Insel fahren 1 Runde nur halb so weit.'],
    ['Doppelgänger', '👯', 4, 'epic', 'Erschafft eine Kopie von sich.', 'Stelle ein zweites Spielzeugauto als Kopie auf. Der erste Angriff trifft die Kopie, danach verschwindet sie.'],
    ['Kraftfeld-Brücke', '🌉', 4, 'epic', 'Baut Brücken aus Energie.', 'Darf einmal pro Runde von einer Insel zur nächsten fahren, auch ohne echte Brücke.'],
    ['Gedankenkontrolle', '🧠', 5, 'epic', 'Steuert kurz ein fremdes Fahrzeug.', 'Einmal pro Spiel einen Gegner-Zug selbst ausführen (kein Selbstangriff).'],
    ['Vampir', '🧛', 4, 'epic', 'Entzieht Gegnern Energie.', 'Bei einem Angriff erhält das Auto den angerichteten Schaden als Zustand zurück.'],
    ['Zeitstopp', '⏱️', 6, 'legendary', 'Hält die Zeit für alle anderen an.', 'Einmal pro Spiel: zwei Züge direkt hintereinander ausführen.'],
    ['Meteor', '🌠', 6, 'legendary', 'Ruft einen Meteor vom Himmel.', 'Ziel beliebig auf der Karte: S × 5 % Schaden, Kapla-Gebäude am Einschlag fallen um.'],
    ['Phönix', '🐦‍🔥', 6, 'legendary', 'Erhebt sich aus der Asche.', 'Fällt der Zustand auf 0 %, kehrt das Auto einmal pro Spiel mit 50 % zurück.'],
    ['Tsunami-Welle', '🌊', 6, 'legendary', 'Lässt das Meer über die Küste schwappen.', 'Alle Autos am Rand einer Insel werden 1 Handbreit ins Landesinnere geschoben und verlieren S × 2 % Zustand.'],
    ['Riesenwuchs', '🦖', 5, 'legendary', 'Wird für kurze Zeit riesig.', 'Für 2 Runden zählt das Auto als doppelt so stark und kann Gebäude überfahren.'],
    ['Kristallpanzer', '💎', 5, 'legendary', 'Panzerung aus unzerstörbarem Kristall.', 'Jeder Schaden wird halbiert. Gilt dauerhaft, solange der Zustand über 50 % liegt.'],
    ['Sturmrufer', '⛈️', 6, 'legendary', 'Beschwört ein Gewitter.', 'Würfle: Bei 4–6 trifft ein Blitz jedes Gegner-Auto auf derselben Insel (S × 2 %).'],
    ['Zeitreise', '⌛', 7, 'mythic', 'Reist in der Zeit zurück.', 'Einmal pro Spiel: den letzten Zug eines beliebigen Spielers rückgängig machen.'],
    ['Schwarzes Loch', '🕳️', 7, 'mythic', 'Erschafft ein Schwarzes Loch.', 'Ein Gegner-Auto wird für 3 Runden aus dem Spiel genommen.'],
    ['Weltenbeben', '🌍', 7, 'mythic', 'Erschüttert die ganze Welt.', 'Jeder Spieler muss ein eigenes Kapla-Gebäude umbauen oder abreißen. Alle Gegner verlieren S × 2 % Zustand.'],
    ['Drachenseele', '🐉', 7, 'mythic', 'Die Kraft eines uralten Drachen.', 'Darf fliegen und Feuer speien in einem Zug (S × 4 % Schaden).'],
    ['Unverwundbarkeit', '✨', 7, 'mythic', 'Kann eine Zeit lang keinen Schaden nehmen.', 'Einmal pro Spiel: 3 Runden lang kein Schaden.'],
    ['Sonnenkraft', '☀️', 6, 'mythic', 'Speichert die Energie der Sonne.', 'Alle eigenen Autos erhalten einmal pro Spiel S × 3 % Zustand zurück.'],
    ['Geisterfahrt', '💀', 6, 'mythic', 'Fährt durch alles hindurch.', 'Darf durch Gebäude, Autos und Wasser fahren, ohne aufgehalten zu werden.'],
    ['Portalbauer', '🚪', 7, 'mythic', 'Erschafft dauerhafte Portale.', 'Lege zwei Markierungen auf die Karte. Eigene Autos dürfen zwischen ihnen springen.']
  ];
  D.POWERS = P.map((p, i) => ({
    id: 'pw' + (i + 1), name: p[0], icon: p[1], strength: p[2], rarity: p[3], desc: p[4], rules: p[5], custom: false
  }));

  /* Namensbausteine für den Fahrzeuggenerator */
  D.NAMES = {
    pre: ['Donner', 'Blitz', 'Nacht', 'Sturm', 'Feuer', 'Eis', 'Schatten', 'Stahl', 'Chrom', 'Neon', 'Turbo', 'Nebel', 'Lava', 'Frost', 'Sonnen', 'Mond', 'Sternen', 'Wüsten', 'Dschungel', 'Kristall', 'Gold', 'Silber', 'Rost', 'Titan', 'Plasma', 'Wind', 'Wolken', 'Glut', 'Asche', 'Funken', 'Nitro', 'Hyper', 'Mega', 'Ultra', 'Geister', 'Drachen', 'Wolfs', 'Tiger', 'Adler', 'Haifisch', 'Kometen', 'Polar', 'Vulkan', 'Orkan', 'Rubin', 'Saphir', 'Smaragd', 'Obsidian', 'Bronze', 'Atom', 'Quanten', 'Raketen', 'Rallye', 'Gravitations', 'Pixel', 'Laser', 'Zyklon', 'Mitternachts', 'Morgen', 'Bernstein'],
    nouns: ['falke', 'viper', 'jäger', 'blitz', 'reiter', 'pfeil', 'kralle', 'brecher', 'wolf', 'hai', 'drache', 'phantom', 'komet', 'rakete', 'stürmer', 'flitzer', 'räuber', 'titan', 'panther', 'kobra', 'bulle', 'hornisse', 'skorpion', 'greif', 'läufer', 'donner', 'schatten', 'krieger', 'ritter', 'wächter', 'rebell', 'pirat', 'nomade', 'baron', 'herzog', 'könig', 'sprinter', 'gleiter', 'zerstörer', 'kolibri', 'bison', 'puma', 'luchs', 'mustang', 'condor', 'rabe', 'eule', 'orca', 'mamba', 'hammer', 'klinge', 'funke', 'zahn', 'faust', 'flügel'],
    adj: ['Rote', 'Blaue', 'Schwarze', 'Goldene', 'Silberne', 'Wilde', 'Rasende', 'Stille', 'Wütende', 'Flinke', 'Eiserne', 'Leuchtende', 'Verrückte', 'Glühende', 'Unsichtbare', 'Fliegende', 'Brüllende', 'Mächtige', 'Kleine', 'Große', 'Uralte', 'Geheime', 'Letzte', 'Ewige', 'Grüne', 'Violette', 'Gepanzerte', 'Funkelnde', 'Donnernde'],
    single: ['Blitz', 'Komet', 'Falke', 'Drache', 'Tiger', 'Panther', 'Phantom', 'Mustang', 'Titan', 'Jaguar', 'Hai', 'Wolf', 'Greif', 'Orkan', 'Vulkan', 'Gletscher', 'Meteor', 'Zyklon', 'Hurrikan', 'Kobra', 'Skorpion', 'Raptor', 'Bison', 'Rabe', 'Condor', 'Barrakuda', 'Oktopus', 'Golem', 'Ninja', 'Samurai', 'Wikinger', 'Gladiator', 'Pirat', 'Ritter', 'Rebell', 'Nomade'],
    suffix: ['GT', 'RS', 'X', 'Turbo', 'Pro', 'Max', 'Ultra', 'Evo', 'Prime', 'Extreme', 'S', 'Sport', 'Rallye', 'Classic', 'Nova', 'Zero', 'One', 'Neo', 'Alpha', 'Omega', 'Spezial', 'Deluxe'],
    roman: ['II', 'III', 'IV', 'V', 'VII', 'IX', 'X'],
    places: ['vom Nordpol', 'von der Vulkaninsel', 'aus dem Kaplatal', 'aus Teppichland', 'aus Wüstenstadt', 'aus der Nebelbucht', 'vom Donnerberg', 'aus Sternenhafen', 'von der Eisküste', 'vom Drachenfels']
  };

  /* Naturkatastrophen / Weltereignisse */
  D.EVENTS = [
    { key: 'quake',   name: 'Erdbeben',          icon: '🌋', desc: 'Die Erde bebt! Kapla-Gebäude wackeln und Straßen bekommen Risse.', real: 'Der Spielleiter klopft dreimal auf den Boden. Jeder Spieler muss ein eigenes Kapla-Gebäude um einen Stein kürzen.' },
    { key: 'flood',   name: 'Überschwemmung',    icon: '🌧️', desc: 'Starker Regen lässt das Wasser steigen. Küstengebiete werden überflutet.', real: 'Alle Autos, die am Rand einer Insel stehen, müssen 1 Handbreit ins Landesinnere fahren.' },
    { key: 'tsunami', name: 'Tsunami',           icon: '🌊', desc: 'Eine riesige Welle trifft eine Insel mit voller Wucht.', real: 'Auf der betroffenen Insel werden alle Kapla-Gebäude am Ufer umgestoßen.' },
    { key: 'volcano', name: 'Vulkanausbruch',    icon: '🔥', desc: 'Ein Vulkan bricht aus. Lava fließt über das Land.', real: 'Lege ein rotes Tuch oder Papier als Lavastrom auf die Insel. Dort darf 2 Runden niemand fahren.' },
    { key: 'tornado', name: 'Tornado',           icon: '🌪️', desc: 'Ein Wirbelsturm zieht quer über die Karte.', real: 'Der Spielleiter dreht drei zufällige Autos auf der Karte um 180°.' },
    { key: 'storm',   name: 'Sturm',             icon: '⛈️', desc: 'Heftiger Wind und Regen. Brücken sind gesperrt.', real: 'Für 2 Runden dürfen keine Brücken befahren werden.' },
    { key: 'meteor',  name: 'Meteoritenfund',    icon: '☄️', desc: 'Ein Meteorit ist eingeschlagen. Das seltene Gestein ist viel wert!', real: 'Lege einen kleinen Gegenstand als Meteorit auf die Karte. Wer ihn zuerst erreicht, erhält den Fund.' },
    { key: 'snow',    name: 'Schneesturm',       icon: '🌨️', desc: 'Schnee bedeckt das Land. Alles wird langsam.', real: 'Alle Autos fahren 2 Runden lang nur halb so weit.' },
    { key: 'sand',    name: 'Sandsturm',         icon: '🏜️', desc: 'Ein Sandsturm nimmt die Sicht und schleift den Lack ab.', real: 'In dieser Runde sind keine Fernangriffe erlaubt.' },
    { key: 'drought', name: 'Dürre',             icon: '☀️', desc: 'Es regnet seit Wochen nicht. Die Wirtschaft leidet.', real: 'Diese Runde dürfen keine Läden geöffnet werden: kein Kauf, kein Verkauf.' },
    { key: 'rock',    name: 'Vulkangestein-Fund', icon: '🪨', desc: 'Wertvolles Vulkangestein wurde entdeckt.', real: 'Der Besitzer der betroffenen Insel darf ein Bonus-Gebäude aus 5 Kapla-Steinen bauen.' },
    { key: 'treasure', name: 'Schatzfund',       icon: '💰', desc: 'Ein vergrabener Schatz wurde gefunden!', real: 'Verstecke eine Münze auf der Karte. Wer sie findet, erhält den Schatz.' }
  ];

  D.RULE_CATEGORIES = [
    { key: 'general',  name: 'Allgemeine Spielregeln', icon: '📘' },
    { key: 'cars',     name: 'Fahrzeugregeln',         icon: '🚗' },
    { key: 'powers',   name: 'Superkräfte',            icon: '⚡' },
    { key: 'combat',   name: 'Kampfregeln',            icon: '⚔️' },
    { key: 'economy',  name: 'Wirtschaftsregeln',      icon: '💶' },
    { key: 'land',     name: 'Grundstücksregeln',      icon: '🏝️' },
    { key: 'disaster', name: 'Naturkatastrophen',      icon: '🌋' },
    { key: 'custom',   name: 'Individuelle Regeln',    icon: '✏️' }
  ];

  D.DEFAULT_RULES = [
    ['general', 'Spielablauf', 'Es wird reihum gespielt. In jedem Zug darf ein Spieler ein Auto fahren und eine Aktion ausführen (Angreifen, Kaufen, Bauen oder Handeln).'],
    ['general', 'Der Spielleiter', 'Der Spielleiter bedient das Handy, trägt Ergebnisse ein und entscheidet bei Streitfällen. Seine Entscheidung gilt.'],
    ['cars', 'Fahrstrecke', 'Ein Auto darf pro Zug höchstens eine Armlänge weit fahren. Fällt es von einer Insel ins Wasser, verliert es 10 % Zustand.'],
    ['cars', 'Zustand 0 %', 'Ein Auto mit 0 % Zustand ist kaputt und darf erst nach einer Reparatur in der Werkstatt wieder fahren.'],
    ['powers', 'Superkräfte einsetzen', 'Jedes Auto darf seine Superkraft einmal pro Zug einsetzen, sofern die Regel der Kraft nichts anderes sagt. Die Stärke (1–10) steht auf der Fahrzeugkarte.'],
    ['combat', 'Angriff', 'Angreifen darf man ein Auto in einer Handspanne Abstand. Schaden = Stärke des Angreifers × 2 % minus Panzerung × 2 %.'],
    ['economy', 'Einkommen', 'Jeder Spieler erhält zu Beginn jeder Runde 1.000 € Einkommen pro eigener Insel.'],
    ['land', 'Bauen', 'Auf eigenen Grundstücken darf man Kapla-Gebäude bauen. Auf fremden Grundstücken nur mit Erlaubnis des Besitzers.'],
    ['disaster', 'Ereignisse', 'Zu Beginn jeder dritten Runde löst der Spielleiter ein zufälliges Ereignis aus. Er entscheidet, welche Auswirkungen gelten.']
  ];

  D.AVATARS = ['🦊', '🐯', '🦁', '🐼', '🐸', '🐵', '🐙', '🦄', '🐲', '🦅', '🐺', '🐻', '🐨', '🐧', '🦈', '🐝', '🤖', '👽', '🧙', '🦸', '🥷', '👑', '⭐', '🔥'];
  D.PLAYER_COLORS = ['#ff6b6b', '#ffa94d', '#ffd43b', '#69db7c', '#38d9a9', '#4dabf7', '#748ffc', '#da77f2', '#f783ac', '#ced4da'];

  D.MARKER_ICONS = ['🏠', '🏢', '🏰', '🏭', '⛽', '🏪', '🏦', '🗼', '⛪', '🏟️', '🌲', '⛰️', '🚩', '⭐', '💎', '⚠️', '🅿️', '🏁'];

  AV.D = D;
})(window.AV);
