// F.R.Ai.D.A.Y Bereiche des Werkzeug-Menüs (früher „Modi“, v2.8.0 – seit v9.7.0 ohne Modus-Fenster, Anordnung unverändert; Kevins Wunsch „verschiedene Bereiche: Architekt-Modus, Überwachungs-Modus,
// Planungs-Modus, Bau-Modus und so weiter – alles, was wir haben, in die richtigen Bereiche“).
//
// Hier steht nur die Einteilung: welcher Modus welche Funktionen hat. Es wird nichts gelöscht –
// jede Funktion öffnet sich weiter genau wie vorher (gleicher Knopf, gleiches Fenster).
// Modi ohne Funktionen bleiben sichtbar, aber leer („kommt bald“).
//
// Läuft VOR menue-plus.js: legt für Funktionen, die bisher nicht im Werkzeug-Menü standen,
// unsichtbare Auslöser + Menü-Zeilen an, damit das Werkzeug-Menü nach Modi geordnet werden kann.
//
// Öffner-Schreibweise (o):
//   "#id"            Knopf mit dieser id anklicken (wie das Werkzeug-Menü)
//   "#a>#b"          erst #a, kurz danach #b (z. B. Weltgeschehen → Welt-Alarm)
//   "nav:wissen"     Seitenleisten-Eintrag
//   "ck:<reiter>"    Gehirn-Cockpit auf diesem Reiter
//   "wl:<reiter>"    Meine Wunschliste auf diesem Reiter
//   "bau:<wunsch>"   Werkstatt öffnen und diese Vorlage bauen (ohne Claude-Guthaben)
//   "fn:<Objekt.methode>[|json]"  Funktion im Dashboard aufrufen
//   "url:<pfad>"     Seite in neuem Tab (z. B. Kern fürs Zweitgerät)
(() => {
  "use strict";

  const I = {
    architekt: '<path d="M12 3L4 21"/><path d="M12 3l8 18"/><path d="M7.2 14.5h9.6"/><circle cx="12" cy="3.4" r="1.3"/><path d="M3 21h18"/>',
    bau: '<path d="M5 21V6"/><path d="M5 6h13l-3-3H8z"/><path d="M18 6v5"/><path d="M16 11h4v3h-4z"/><path d="M5 10l4-4M5 14l4-4"/><path d="M2.5 21h8"/>',
    ueberwachung: '<path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z"/><path d="M7.5 12s1.8-3 4.5-3 4.5 3 4.5 3-1.8 3-4.5 3-4.5-3-4.5-3z"/><circle cx="12" cy="12" r="1.1" fill="currentColor"/>',
    planung: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/><path d="M9 15.5l2 2 4-4"/>',
    welt: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/>',
    handel: '<path d="M4 19h16"/><path d="M5 15l4-5 3 3 4-6 3 3"/><path d="M16 7h3v3"/>',
    kreativ: '<path d="M11 3l1.9 4.9L18 9.5l-5.1 1.7L11 16l-1.9-4.8L4 9.5l5.1-1.6z"/><path d="M18 14.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>',
    zuhause: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/><path d="M10 20v-5h4v5"/>',
    unterwegs: '<circle cx="6" cy="18" r="2.2"/><circle cx="18" cy="6" r="2.2"/><path d="M8 18h6.5a3.5 3.5 0 0 0 0-7h-5a3.5 3.5 0 0 1 0-7H16"/>',
    wissen: '<path d="M5 4h11a2 2 0 0 1 2 2v14H7a2 2 0 0 0-2 2z"/><path d="M5 20a2 2 0 0 1 2-2h11"/><path d="M9 8h5M9 11h4"/>',
    kommando: '<circle cx="12" cy="12" r="2.6"/><circle cx="12" cy="12" r="6.2" stroke-dasharray="3 2.2"/><circle cx="12" cy="12" r="9.5"/><circle cx="12" cy="2.5" r="1.3" fill="currentColor"/><circle cx="20.2" cy="16.8" r="1.3" fill="currentColor"/><circle cx="3.8" cy="16.8" r="1.3" fill="currentColor"/>',
    system: '<rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M9 2v2M15 2v2M9 20v2M15 20v2M2 9h2M2 15h2M20 9h2M20 15h2"/>',
    gesundheit: '<path d="M12 20s-7.5-4.6-7.5-10.2A4.2 4.2 0 0 1 12 7.3a4.2 4.2 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z"/><path d="M4.8 12.5h3.4l1.6-2.6 2.2 5 1.6-2.4h5.6"/>',
  };

  // v7.1.0: Symbole für die Sammel-Kacheln (sonst das Modus-Symbol)
  const SYM = {
    kamera: '<rect x="3" y="7" width="18" height="13" rx="2"/><circle cx="12" cy="13.5" r="3.2"/><path d="M8 7l1.5-3h5L16 7"/>',
    glocke: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
    liste: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2"/>',
    ziel: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/>',
    daten: '<path d="M4 7c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3z"/><path d="M4 7v5c0 1.7 3.6 3 8 3s8-1.3 8-3V7"/><path d="M4 12v5c0 1.7 3.6 3 8 3s8-1.3 8-3v-5"/>',
    bank: '<path d="M3 10l9-6 9 6"/><path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8"/><path d="M3 21h18"/>',
    idee: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2V16h5.2v-.2c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/>',
    familie: '<circle cx="8" cy="8" r="3"/><circle cx="17" cy="9" r="2.4"/><path d="M2.5 20c0-3.3 2.5-6 5.5-6s5.5 2.7 5.5 6"/><path d="M14 20c0-2.6 1.4-4.8 3-4.8s3.5 2.2 3.5 4.8"/>',
    apps: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><path d="M17.5 14v7M14 17.5h7"/>',
    archiv: '<rect x="3" y="4" width="18" height="5" rx="1.2"/><path d="M5 9v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9"/><path d="M10 13h4"/>',
    gehirn: '<path d="M9 4a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 6 1V5a3 3 0 0 0-3-1z"/><path d="M15 4a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-6 1"/><path d="M12 9h2M12 14h3"/>',
    person: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8"/>',
    regler: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
    sicherung: '<path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
    erde3d: '<circle cx="12" cy="12" r="9"/><path d="M3.6 9h16.8M3.6 15h16.8"/><path d="M12 3c2.6 2.8 3.6 6 3.6 9s-1 6.2-3.6 9c-2.6-2.8-3.6-6-3.6-9s1-6.2 3.6-9z"/><path d="M8 17.5v-3h2v3M14 17.5v-5h2v5"/>',
    bildschirm: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M9 20h6M12 16v4"/>',
  };

  // [Name, kurzer Hinweis, Öffner, Teile?, Symbol?]
  // v7.1.0 (Kevins Wunsch „alles was zusammengehört zusammenpacken, alles mit Kamera in EINS und nicht 10 verschiedene“):
  // Pro Thema nur noch EINE Kachel. Eine Kachel mit Teilen ist ein Sammel-Fach:
  //   • Öffner "sammel" → kleines Fenster mit allen Teilen zur Auswahl (wie ein Ordner auf dem iPhone)
  //   • sonst öffnet die Kachel direkt ihre Zentrale (z. B. Kamera-Zentrale) – die Teile stehen dann nur
  //     im Modus-Fenster und in der Suche, damit nichts verloren geht.
  // Alte Einzelkacheln: extras/ausgebaut/werkzeug-kacheln/. Keine Funktion wurde entfernt.
  const MODI = [
    {
      id: "architekt", name: "Architekt", farbe: "#b57bff",
      kurz: "Häuser, Wohnungen & Räume entwerfen",
      text: "Grundrisse, Etagen, Leitungen, Rundgang von innen – Friday entwirft Gebäude als 3D-Hologramm.",
      sag: ["Friday, bau mir ein Einfamilienhaus", "Bau mir eine Wohnung mit 80 Quadratmetern", "Zeig mir die Wohnung von innen", "Nächster Raum"],
      f: [
        ["Entwerfen", "Haus, Mehrfamilienhaus, Wohnung, CAD & Vorlagen", "sammel", [
          ["Einfamilienhaus entwerfen", "Sofort, ohne Guthaben", "bau:bau mir ein Einfamilienhaus"],
          ["Mehrfamilienhaus entwerfen", "Etagen, Wohnungen, Leitungen", "bau:Mehrfamilienhaus mit 4 Etagen und 8 Wohnungen"],
          ["Wohnung entwerfen", "Grundriss mit m² und Möbeln", "bau:bau mir eine Wohnung mit 80 Quadratmetern"],
          ["3D-Engine (CAD)", "Bauplan für FreeCAD, Blender & Co.", "fn:FridayEngine3d.open"],
          ["Bibliothek & Quellen", "Vorlagen und echte Modelle", "#werkstatt-open>#werkstatt-quellen-open"],
        ], "architekt"],
      ],
      bald: ["Grundstück & Lageplan", "Material- und Kostenliste als PDF", "Bauantrags-Mappe"],
    },
    {
      id: "ueberwachung", titel: "Überwachungs-Modus", name: "Überwachung", farbe: "#ff5fa2",
      kurz: "Eigenes Zuhause, Welt-Lage & System im Blick",
      text: "Deine eigenen Kameras, öffentliche Warnungen und Fridays eigener Zustand. Keine fremden Personen, keine fremden Kameras.",
      grenze: "Nur deine eigenen Kameras und öffentliche Quellen – Friday beobachtet keine fremden Personen.",
      sag: ["Friday, starte Überwachung", "Öffne die Kamera-Zentrale", "Zeig mir das Pentagon", "Zeig mir offizielle Dokumente", "Läuft alles?"],
      f: [
        ["Kamera", "Kamera, Friday Vision, Kamera-Wache & Fotos – alles in einem", "fn:FridayKamera.zeige|\"kamera\"", [
          ["Kamera", "Live-Kamera", "fn:FridayKamera.zeige|\"kamera\"", "camera-live-btn"],
          ["Friday Vision", "Friday sieht mit", "fn:FridayKamera.zeige|\"vision\"", "vision-open"],
          ["Kamera-Wache (Zuhause)", "Eigene Kameras bewachen", "fn:FridayKamera.zeige|\"wache\"", "wache-open"],
          ["Fotos", "Fotos aus Vision und Kamera", "fn:FridayKamera.zeige|\"fotos\""],
        ], "kamera"],
        ["Wächter & Warnungen", "Dauer-Wächter, Unwetter, Welt-Alarm", "sammel", [
          ["Dauer-Wächter", "Dauerhaft beobachten (Preise, Seiten …)", "#dwaechter-open"],
          ["Unwetter-Warnungen", "Amtliche Warnungen vom DWD", "wl:unwetter"],
          ["Welt-Alarm", "Größte Katastrophen weltweit", "#lage-btn>#lage-alarm-btn"],
        ], "glocke"],
        ["Orte & Dokumente", "Überwachung im Globus, offizielle Dokumente", "sammel", [
          ["Überwachung im Globus", "Orte wie Pentagon oder Eiffelturm: Satellitenbild, Vergleich, Beschreibung", "fn:FridayFokus.ueberwachung"],
          ["Offizielle Dokumente", "Gesetze und Urkunden als Seiten, Stelle farbig markiert", "fn:FridayFokus.dokumente"],
        ], "ueberwachung"],
      ],
      bald: ["Tür- und Fenster-Sensoren (Home Assistant)", "Rauchmelder-Alarm aufs iPhone"],
    },
    {
      id: "planung", titel: "Planungs-Modus", name: "Planung", farbe: "#4f8dff",
      kurz: "Tag, Termine, Aufgaben & Projekte",
      text: "Alles, was ansteht: Briefing, Kalender, Aufgaben, Einkauf, Projekte und Entscheidungen.",
      sag: ["Friday, was steht heute an?", "Setz Milch auf die Einkaufsliste", "Erinner mich morgen um 8 an den Arzt", "Wie war mein Tag?"],
      f: [
        ["Mein Tag", "Plan, Briefing, Tagesbericht, Rückblick", "sammel", [
          ["Mein Tag", "Plan für heute", "ck:meintag"],
          ["Briefing", "Dein Tag in Kürze", "#briefing-btn"],
          ["Tagesbericht", "Deine Aktivität", "#aktiv-btn"],
          ["Abend- & Wochenrückblick", "Wie war dein Tag, wie war deine Woche?", "wl:rueckblick"],
        ], "planung"],
        ["Aufgaben & Termine", "Aufgaben, Einkauf, Kalender, Geburtstage", "sammel", [
          ["Aufgaben & Einkauf", "Organizer", "#organizer-btn"],
          ["Kalender & Erinnerungen", "Apple-Apps", "#apple-open"],
          ["Geburtstage", "Mit Geschenk-Ideen", "wl:geburtstage"],
        ], "liste"],
        ["Projekte & Ziele", "Projekte, Missionen, Entscheidungen prüfen", "sammel", [
          ["Projekte", "Projekte & Notizen", "ck:projekte"],
          ["Missionen", "Große Ziele in Schritten", "ck:missionen"],
          ["Advocatus Diaboli", "Entscheidungen prüfen", "#gegen-open"],
        ], "ziel"],
      ],
      bald: ["Wochenplan auf einen Blick", "Termin-Vorschläge mit Fahrzeit"],
    },
    {
      id: "bau", name: "Bau", farbe: "#ffb347",
      kurz: "Maschinen, Fahrzeuge & Prototypen konstruieren",
      text: "Friday baut Autos, Flugzeuge, Schiffe und Maschinen als 3D-Modell, zerlegt sie und rechnet nach.",
      // v6.2.0: Auto-Studio, Sportwagen, Flugzeug, Zerlege-Labor und 3D-Engine sind keine eigenen Kacheln mehr (Kevins Wunsch) –
      // alles läuft per Sprache in der Werkstatt-Zentrale. Alte Kacheln: extras/ausgebaut/bau-kacheln/.
      sag: ["Friday, bau mir eine Wohnung mit 80 Quadratmetern", "Bau mir einen Sportwagen", "Zeig mir die BMW-M-Modelle", "Bau mir ein Flugzeug", "Bau mir eine Turbine", "Zerleg das", "Explosionsansicht vom Triebwerk", "Öffne die 3D-Engine"],
      f: [
        ["Werkstatt-Zentrale", "3D-Werkstatt, Autos, Flugzeuge, Zerlegen, Turbine & CAD – alles per Sprache", "fn:FridayWerkstattZentrale.zeige|\"bau3d\"", [
          ["3D-Werkstatt", "Hologramme bauen", "fn:FridayWerkstattZentrale.zeige|\"bau3d\"", "werkstatt-open"],
          ["Auto-Studio", "Autos im Studio, Modellreihen", "fn:FridayWerkstattZentrale.zeige|\"auto\""],
          ["Zerlegen", "Modelle in Teile zerlegen", "fn:FridayWerkstattZentrale.zeige|\"zerlegen\""],
          ["3D-Engine", "Projekte und Rechen-Programme", "fn:FridayWerkstattZentrale.zeige|\"engine\""],
          ["Brücken & Pressen", "Hängebrücke, Bogenbrücke, Talbrücke, Metallpresse", "fn:FridayWerkstatt.bau|\"baue eine Hängebrücke\""],
        ], "bau"],
      ],
      bald: ["Stückliste mit Einkaufsliste", "3D-Druck direkt starten"],
    },
    {
      id: "welt", name: "Welt", farbe: "#2ee6d0",
      kurz: "Weltgeschehen, Globus & Live-Daten",
      text: "Globus mit Ländern, Nachrichten, Satelliten, Schiffen und Flugzeugen – nur öffentliche Quellen.",
      // v6.1.0: Welt-Runde, Satelliten & ISS, Schiffe und Flugzeuge sind keine eigenen Kacheln mehr (Kevins Wunsch) –
      // sie laufen nur noch per Sprache im Weltgeschehen. Alte Kacheln: extras/ausgebaut/welt-kacheln/.
      sag: ["Friday, zeig mir was in der Welt passiert", "Zeig mir die ISS", "Zeig mir die Schiffe", "Zeig mir die Flugzeuge", "Zeig mir die Erdbeben", "Zeig mir Berlin in 3D"],
      f: [
        ["Weltgeschehen", "Globus per Sprache: Welt-Runde, ISS, Schiffe, Flugzeuge", "#lage-btn"],
        // v7.2.0: echte 3D-Erde mit Kevins Cesium-Schlüssel (Gelände, 3D-Gebäude aus OpenStreetMap, Satellitenbild).
        ["3D-Welt", "Echte 3D-Erde: Berge, 3D-Gebäude, Satellit (Cesium)", "fn:FridayWelt3d.open", null, "erde3d"],
        ["Daten, Sport & Nachrichten", "Öffentliche Daten, Live-Sport, eigene Feeds", "sammel", [
          ["Öffentliche Daten", "Offene Datenquellen", "#oeffentlich-open"],
          ["Live-Sport", "Spiele & Ergebnisse live", "#sport-open"],
          ["Nachrichtenquellen", "Eigene Feeds (z. B. Heise)", "wl:feeds"],
        ], "daten"],
      ],
      bald: ["Wetter-Radar über dem Globus"],
    },
    {
      id: "handel", titel: "Handels-Modus", name: "Handel", farbe: "#45e38b",
      kurz: "Märkte, Handels-Bot & Konten",
      text: "Kurse, Prognosen und der Revolut-X-Bot mit echtem Geld – nur innerhalb deines Budgets. Konten nur lesen.",
      grenze: "Friday handelt nur im eingestellten Budget mit Verlustgrenze. Keine Anlageberatung, Verluste sind möglich.",
      sag: ["Friday, analysiere den DAX", "Prognose für Gold", "Wie ist mein Kontostand?", "Öffne die Markt-Wache"],
      f: [
        ["Traden", "Kurse, Markt-Radar Plus, Handelsbudget", "sammel", [
          ["Traden", "Kurse & Markt-Radar", "#markt-open"],
          ["Markt-Radar Plus", "Analyse, Prognose, Markt-Wache", "fn:FridayMarktPlus.open|\"\""],
          ["Handelsbudget", "Budget & Not-Stopp", "#handelsbudget-open"],
        ], "handel"],
        ["Konten & Firma", "Banken (nur lesen), Einnahmen, Kunden", "sammel", [
          ["Meine Konten", "Banken & Konten (nur lesen)", "#konten-open"],
          ["Firma", "Einnahmen, Kunden, Angebote", "ck:firma"],
        ], "bank"],
      ],
      bald: ["Steuer-Mappe fürs Jahr"],
    },
    {
      id: "kreativ", name: "Kreativ", farbe: "#a978ff",
      kurz: "Webseiten, Videos, Spiele & Ideen",
      text: "Friday baut Webseiten, schneidet Videos, programmiert Spiele und sammelt Ideen.",
      sag: ["Friday, bau mir eine Webseite für ein Café", "Erstell mir ein 20-Sekunden-Video über …", "Bau mir ein Spiel", "Spiel Regen-Geräusche"],
      f: [
        ["Erschaffen", "Webseiten, Videos, Spiele, Großauftrag", "sammel", [
          ["Webseiten-Werkstatt", "Webseiten erstellen", "#webseiten-open"],
          ["Schnitt-Team", "Videos schneiden", "#schnitt-open"],
          ["Spiele-Werkstatt", "Friday programmiert Spiele", "#spiele-open"],
          ["Großauftrag", "Film, Webseite, Auto … der Reihe nach", "#grossauftrag-open"],
        ], "kreativ"],
        ["Ideen, Klang & Filme", "Ideen-Schmiede, Stimmungs-Sound, Mediathek", "sammel", [
          ["Ideen-Schmiede", "Ideen sammeln & prüfen", "#ideen-open"],
          ["Stimmungs-Sound", "Klangraum & Szenen", "#klang-open"],
          ["Mediathek", "Eigene Filme (Jellyfin/Plex)", "wl:mediathek"],
        ], "idee"],
      ],
      bald: ["Bilder mit KI malen", "Musik komponieren"],
    },
    {
      id: "zuhause", name: "Zuhause", farbe: "#38c6ff",
      kurz: "Licht, Fernseher, Küche & Familie",
      text: "Alexa, Fernseher, Smart Home, Kühlschrank, Pakete und die Familien-Pinnwand.",
      sag: ["Friday, Alexa Licht an", "Mach Netflix an", "Was ist im Kühlschrank?", "Wo ist mein Paket?"],
      f: [
        ["Geräte steuern", "Smart Home, Alexa, Fernseher, Beamer, Fritz!Box", "sammel", [
          ["Zuhause-Steuerung", "Räume, Szenen, Energie", "ck:zuhause"],
          ["Alexa", "Licht & Echo-Geräte", "#alexa-open"],
          ["Fernseher", "Samsung-TV-Fernbedienung", "#tv-open"],
          ["Beamer", "Bild an die Wand werfen", "#beamer-open"],
          ["Fritz!Box", "Ist das Internet langsam?", "wl:fritzbox"],
        ], "zuhause"],
        ["Küche & Familie", "Kühlschrank, Kaufberater, Pinnwand, Pakete", "sammel", [
          ["Kühlschrank", "Vorrat & Rezepte", "#kuehl-open"],
          ["Kaufberater", "Lohnt sich das?", "#kauf-open"],
          ["Familien-Pinnwand", "Listen für alle", "wl:familie"],
          ["Pakete", "Paket-Verfolgung", "wl:pakete"],
        ], "familie"],
        ["Apps & Mails", "App-Zentrale und Postfach", "sammel", [
          ["App-Zentrale", "Alle Apps", "#apps-open"],
          ["Mails", "Postfach", "#mail-btn"],
        ], "apps"],
      ],
      bald: ["Heizung nach Wetter regeln"],
    },
    {
      id: "unterwegs", name: "Unterwegs", farbe: "#ffc44d",
      kurz: "Routen, Bahn & Fahrten",
      text: "Auto, Rad, zu Fuß, Bahn und Bus – Friday rechnet die Wege aus.",
      sag: ["Friday, wie komme ich nach Hamburg?", "Wann fährt die nächste Bahn?", "Zeig mir den Heimweg"],
      f: [
        ["Routen & Verbindungen", "Auto, Bahn, Rad, zu Fuß", "#routen-open"],
      ],
      bald: ["Tanken & Laden in der Nähe", "Urlaubs-Packliste", "CarPlay-Ansicht"],
    },
    {
      id: "wissen", titel: "Wissens-Modus", name: "Wissen", farbe: "#ffcf7a",
      kurz: "Datenbank, Dokumente, Archiv & Lernen",
      text: "Alles, was Friday weiß und gespeichert hat – und die Lernecke.",
      sag: ["Friday, öffne das Archiv", "Was steht in meinem Mietvertrag?", "Was weißt du über Ameisen?", "Lern mit mir"],
      f: [
        ["Fridays Wissen", "Datenbank, Lexikon, Dokumente, Forschung, Wissensnetz", "sammel", [
          ["Fridays Datenbank", "Alle Gespräche & Notizen", "fn:FridayWissen.oeffne"],
          ["Lexikon", "Nachschlagen ohne Internet-Suche", "fn:FridayWissen.oeffne|[\"\",\"lexikon\"]"],
          ["Dokumenten-Wissen", "Wissen aus Dokumenten", "#dokwissen-open"],
          ["Forschung", "Neue Studien & Themen", "ck:forschung"],
          ["Wissensnetz", "Wie hängt was zusammen?", "ck:wissensnetz"],
          ["Wissens-Wachstum", "Friday lernt täglich 1 %", "#wachstum-open"],
        ], "wissen"],
        ["Archiv & Lernen", "Fotos & Werke, Carlas Lernecke", "sammel", [
          ["Archiv", "Fotos & Werke", "#archiv-open"],
          ["Carlas Lernecke", "Lernen mit Friday", "#lernen-open"],
        ], "archiv"],
      ],
      bald: ["Vokabel-Trainer"],
    },
    {
      id: "kommando", name: "Kommando", farbe: "#ff8a2a",
      kurz: "Fridays Gehirn, Agenten & Zentrale",
      text: "Hier steuerst du Friday selbst: Gehirn, Agenten-Team, Freigaben und Regeln.",
      sag: ["Friday, öffne das Cockpit", "Zeig mir das Agenten-Team", "Öffne den Kontrollraum", "Was weißt du über mich?"],
      f: [
        ["Fridays Gehirn", "Cockpit, Gehirn, Kontrollraum, Ökosystem", "sammel", [
          ["Gehirn-Cockpit", "Alles zu Fridays Denken", "#cockpit-open"],
          ["Fridays Gehirn", "Gedächtnis & Denken", "#gehirn-open"],
          ["Kontrollraum", "Regeln, Seele, Kosten", "#kern-open"],
          ["Tool-Ökosystem", "Wie alles zusammenhängt", "#oekosystem-open"],
        ], "gehirn"],
        ["Agenten & Module", "Agenten-Team, Vorschläge, Module, Freigaben", "sammel", [
          ["Agenten-Team", "3D-Büro mit allen Helfern", "#agents-open"],
          ["Agenten-Vorschläge", "Ideen der Agenten annehmen", "#vorschlaege-open"],
          ["Modul-Zentrale", "Module & Agenten steuern", "#zentrale-open"],
          ["Erweiterungszentrum", "Erweiterungen hinzufügen", "#erweiterung-open"],
          ["Freigabe-Glocke", "Freigaben bestätigen", "#glocke-open"],
        ], "kommando"],
        ["Du & Friday", "Was Friday über dich weiß, Profile, Kennenlernen, Anrufen", "sammel", [
          ["Was Friday über mich weiß", "Ansehen, löschen, Privatmodus", "fn:FridayUeberMich.oeffne"],
          ["Mein Profil", "Name, Stadt, Vorlieben", "#profil-open"],
          ["Familien-Profile", "Wer spricht gerade, eigene Anrede", "wl:familie"],
          ["Kennenlernen", "Friday stellt Fragen", "#kennen-open"],
          ["Stimm-Erkennung", "Friday erkennt, wer spricht", "#stimmen-open"],
          ["Meine Wunschliste", "Deine ⭐-Ideen", "fn:FridayWunsch.open"],
          ["Friday anrufen", "Freihändig sprechen", "#call-btn"],
          ["Neues Gespräch", "Neu anfangen", "#new-chat-btn"],
        ], "person"],
      ],
      bald: [],
    },
    {
      id: "system", name: "System", farbe: "#c9d4e4",
      kurz: "Mac, Sicherungen, Verbindungen & Updates",
      text: "Wie es Friday und dem Mac geht, Einstellungen, Sicherungen und Updates.",
      sag: ["Friday, läuft alles?", "Mach eine Sicherung", "Gibt es ein Update?"],
      f: [
        ["System & Sicherheit", "System-Zentrale, Check, Systemarzt, Mac, Sicherheit", "sammel", [
          ["Friday-System", "System, Gehirn & Datenbank in einem", "nav:system"],
          ["System-Check", "Läuft alles?", "#syscheck-btn"],
          ["Systemarzt & Nacht-Check", "Fehler finden & heilen, was nachts repariert wurde", "ck:arzt"],
          ["Mac-Zwilling", "Speicher, Apps, Trend", "ck:zwilling"],
          ["Sicherheit", "Anmeldungen, Datenlecks, Schutz", "ck:sicherheit"],
        ], "system"],
        ["Einstellungen", "Einstellungen, Verbindungen, Energie", "sammel", [
          ["Einstellungen", "Aussehen, Stimme, Profil", "nav:einstellungen"],
          ["Verbindungen", "Verbundene Dienste", "#dienste-open"],
          ["Energie", "Guthaben & Kosten", "#hb-energie"],
        ], "regler"],
        ["Sicherungen & Logbuch", "Sichern, zurückholen, was Friday getan hat", "sammel", [
          ["Sicherungen", "Sichern & zurückholen", "#backups-btn"],
          ["Logbuch", "Was Friday getan hat", "#logbuch-open"],
        ], "sicherung"],
        ["Bildschirm & Zweitgerät", "Friday schaut auf den Bildschirm, Kern", "sammel", [
          ["Bildschirm", "Friday schaut auf den Bildschirm", "#look-btn"],
          ["Kern (Zweitgerät)", "Kern auf zweitem Gerät", "url:/core.html"],
        ], "bildschirm"],
      ],
      bald: [],
    },
    {
      id: "gesundheit", titel: "Gesundheits-Modus", name: "Gesundheit", farbe: "#ff6b8a",
      kurz: "Schlaf, Bewegung & Wohlbefinden",
      text: "Dieser Bereich ist noch leer – hier kommen Gesundheits-Funktionen hin.",
      sag: [],
      f: [],
      bald: ["Schlaf & Schritte aus Apple Health", "Medikamenten-Erinnerung", "Trainings-Plan", "Wasser-Erinnerung"],
    },
  ];
  for (const m of MODI) { m.svg = I[m.id] || I.kommando; m.titel = m.titel || `${m.name}-Modus`; }
  // ---------- Öffnen ----------
  const klick = (id) => { const el = document.getElementById(id); if (el) { el.click(); return true; } return false; };
  function pfad(p) { return p.split(".").reduce((o, k) => (o ? o[k] : undefined), window); }
  function oeffne(o) {
    try {
      if (o.startsWith("sammel:")) { // v7.1.0: Sammel-Fach (modi.js zeigt die Teile zur Auswahl)
        const [, mid, i] = o.split(":");
        const m = MODI.find((x) => x.id === mid);
        const e = m?.f[Number(i)];
        if (!e || !window.FridayModi?.sammel) return false;
        window.FridayModi.sammel(m, e);
        return true;
      }
      if (o.startsWith("#")) {
        const [a, b] = o.slice(1).split(">#");
        if (!klick(a)) return false;
        if (b) setTimeout(() => klick(b), 450);
        return true;
      }
      if (o.startsWith("nav:")) { const el = document.querySelector(`.nav-item[data-nav="${o.slice(4)}"]`); el?.click(); return Boolean(el); }
      if (o.startsWith("ck:")) { window.FridayCockpit?.open({ tab: o.slice(3) }); return true; }
      if (o.startsWith("wl:")) { window.FridayWunsch?.open({ reiter: o.slice(3) }); return true; }
      if (o.startsWith("bau:")) {
        const W = window.FridayWerkstatt;
        if (W?.bau) W.bau(o.slice(4)); else W?.open();
        return true;
      }
      if (o.startsWith("url:")) { const w = window.open(o.slice(4), "_blank", "noopener"); if (!w) location.href = o.slice(4); return true; }
      if (o.startsWith("fn:")) {
        const [name, roh] = o.slice(3).split("|");
        const teile = name.split(".");
        const obj = pfad(teile.slice(0, -1).join("."));
        const fn = obj?.[teile.at(-1)];
        if (typeof fn !== "function") return false;
        let args = [];
        if (roh) { const v = JSON.parse(roh); args = Array.isArray(v) ? v : [v]; }
        fn.apply(obj, args);
        return true;
      }
    } catch (err) { console.warn("Modus-Öffner", o, err); }
    return false;
  }

  // Für das Werkzeug-Menü: jede Funktion hat genau einen „Heimat“-Modus (den ersten, in dem sie steht).
  // Knopf-Ziele (#id) zeigen direkt auf den vorhandenen Knopf; alles andere bekommt einen unsichtbaren Auslöser.
  // v7.1.0: „abgedeckt“ = alte Einzelkacheln, die jetzt in einem Sammel-Fach oder einer Zentrale stecken.
  // menue-plus.js nimmt sie aus dem Menü (der Knopf dahinter bleibt, Sprache und Zentralen öffnen ihn weiter).
  const heimat = new Map(); // ziel → modus-id
  const abgedeckt = new Set();
  const zielVon = (o) => (o.startsWith("#") && !o.includes(">") ? o.slice(1) : o.startsWith("url:") ? o.slice(4) : null);
  const pop = document.getElementById("menu-pop");
  const vorhanden = new Set(pop ? [...pop.querySelectorAll(".menu-row")].map((r) => r.dataset.target || r.getAttribute("href") || r.id) : []);
  let n = 0;
  for (const m of MODI) {
    m.f = m.f.map(([name, hint, o, teileRoh, icon], i) => {
      const teile = (teileRoh || []).map(([tn, th, to, alias]) => {
        for (const z of [zielVon(to), alias]) if (z) abgedeckt.add(z);
        return { name: tn, hint: th, o: to };
      });
      if (o === "sammel") o = `sammel:${m.id}:${i}`;
      let ziel = zielVon(o);
      if (!ziel) {
        ziel = `modus-x-${++n}`;
        const t = document.createElement("button");
        t.id = ziel; t.className = "hidden"; t.type = "button"; t.tabIndex = -1; t.setAttribute("aria-hidden", "true");
        t.addEventListener("click", () => oeffne(o));
        document.body.appendChild(t);
      }
      if (!heimat.has(ziel)) heimat.set(ziel, m.id);
      return { name, hint, o, ziel, teile, icon, sammel: o.startsWith("sammel:") };
    });
  }
  // Kachel-Ziele selbst sind nie „abgedeckt“
  for (const m of MODI) for (const e of m.f) abgedeckt.delete(e.ziel);
  // Fehlende Menü-Zeilen anlegen (damit alles im Menü findbar ist)
  if (pop) {
    for (const m of MODI) {
      for (const e of m.f) {
        if (heimat.get(e.ziel) !== m.id || vorhanden.has(e.ziel)) continue;
        if (e.o.startsWith("#") && !document.getElementById(e.ziel)) continue; // Knopf gibt es (noch) nicht
        const r = document.createElement("button");
        r.className = "menu-row menu-neu";
        r.dataset.target = e.ziel;
        r.dataset.hint = e.hint;
        r.innerHTML = `<svg viewBox="0 0 24 24" class="mi">${(e.icon && SYM[e.icon]) || I[e.icon] || m.svg}</svg>`;
        r.append(e.name);
        pop.appendChild(r);
        vorhanden.add(e.ziel);
      }
    }
  }

  window.FridayModiDaten = { MODI, heimat, abgedeckt, oeffne, SYM, finde: (id) => MODI.find((m) => m.id === id) };
})();
