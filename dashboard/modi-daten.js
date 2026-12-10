// F.R.Ai.D.A.Y Modi (v2.8.0, Kevins Wunsch „verschiedene Bereiche: Architekt-Modus, Überwachungs-Modus,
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
//   "osiris"         Osiris Live öffnen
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

  // [Name, kurzer Hinweis, Öffner]
  const MODI = [
    {
      id: "architekt", name: "Architekt", farbe: "#b57bff",
      kurz: "Häuser, Wohnungen & Räume entwerfen",
      text: "Grundrisse, Etagen, Leitungen, Rundgang von innen – Friday entwirft Gebäude als 3D-Hologramm.",
      sag: ["Friday, bau mir ein Einfamilienhaus", "Bau mir eine Wohnung mit 80 Quadratmetern", "Zeig mir die Wohnung von innen", "Nächster Raum"],
      f: [
        ["Einfamilienhaus entwerfen", "Sofort, ohne Guthaben", "bau:bau mir ein Einfamilienhaus"],
        ["Mehrfamilienhaus entwerfen", "Etagen, Wohnungen, Leitungen", "bau:Mehrfamilienhaus mit 4 Etagen und 8 Wohnungen"],
        ["Wohnung entwerfen", "Grundriss mit m² und Möbeln", "bau:bau mir eine Wohnung mit 80 Quadratmetern"],
        ["Werkstatt (3D)", "Hologramm, Etagen, Schnitt, Rundgang", "#werkstatt-open"],
        ["3D-Engine (CAD)", "Bauplan für FreeCAD, Blender & Co.", "fn:FridayEngine3d.open"],
        ["Bibliothek & Quellen", "Vorlagen und echte Modelle", "#werkstatt-open>#werkstatt-quellen-open"],
      ],
      bald: ["Grundstück & Lageplan", "Material- und Kostenliste als PDF", "Bauantrags-Mappe"],
    },
    {
      id: "ueberwachung", titel: "Überwachungs-Modus", name: "Überwachung", farbe: "#ff5fa2",
      kurz: "Eigenes Zuhause, Welt-Lage & System im Blick",
      text: "Deine eigenen Kameras, öffentliche Warnungen und Fridays eigener Zustand. Keine fremden Personen, keine fremden Kameras.",
      grenze: "Nur deine eigenen Kameras und öffentliche Quellen – Friday beobachtet keine fremden Personen.",
      sag: ["Friday, starte Überwachung", "Öffne die Kamera-Zentrale", "Gebietswache für Japan", "Was gibt es Neues in meinen Gebieten?", "Läuft alles?"],
      f: [
        ["Kamera-Zentrale", "Kamera, Vision, Kamera-Wache und Fotos in einem Fenster", "fn:FridayKamera.zeige|\"kamera\""],
        ["Kamera-Wache (Zuhause)", "Eigene Kameras bewachen", "#wache-open"],
        ["Friday Vision", "Friday sieht mit", "#vision-open"],
        ["Kamera", "Live-Kamera", "#camera-live-btn"],
        ["Dauer-Wächter", "Dauerhaft beobachten (Preise, Seiten …)", "#dwaechter-open"],
        ["Unwetter-Warnungen", "Amtliche Warnungen vom DWD", "wl:unwetter"],
        ["Welt-Alarm", "Größte Katastrophen weltweit", "#lage-btn>#lage-alarm-btn"],
        ["Überwachung", "Welt-Zentrale: Überwachung, Kontrollzentrum, Geo-Karte (öffentlich)", "fn:FridayWelt.zeige|\"lage\""],
        ["Lagezentrum", "Derselbe Bereich, Reiter Globus", "fn:FridayWelt.zeige|\"welt\""],
        ["Gebiets-Wache", "Eigene Gebiete: Beben, Brände, Stürme melden", "fn:FridayWelt.zeige|\"wache\""],
        ["Sicherheit", "Anmeldungen, Datenlecks, Schutz", "ck:sicherheit"],
        ["System-Check", "Läuft alles?", "#syscheck-btn"],
      ],
      bald: ["Tür- und Fenster-Sensoren (Home Assistant)", "Rauchmelder-Alarm aufs iPhone"],
    },
    {
      id: "planung", titel: "Planungs-Modus", name: "Planung", farbe: "#4f8dff",
      kurz: "Tag, Termine, Aufgaben & Projekte",
      text: "Alles, was ansteht: Briefing, Kalender, Aufgaben, Einkauf, Projekte und Entscheidungen.",
      sag: ["Friday, was steht heute an?", "Setz Milch auf die Einkaufsliste", "Erinner mich morgen um 8 an den Arzt", "Wie war mein Tag?"],
      f: [
        ["Mein Tag", "Plan für heute", "ck:meintag"],
        ["Briefing", "Dein Tag in Kürze", "#briefing-btn"],
        ["Aufgaben & Einkauf", "Organizer", "#organizer-btn"],
        ["Kalender & Erinnerungen", "Apple-Apps", "#apple-open"],
        ["Projekte", "Projekte & Notizen", "ck:projekte"],
        ["Missionen", "Große Ziele in Schritten", "ck:missionen"],
        ["Advocatus Diaboli", "Entscheidungen prüfen", "#gegen-open"],
        ["Geburtstage", "Mit Geschenk-Ideen", "wl:geburtstage"],
        ["Tagesbericht", "Deine Aktivität", "#aktiv-btn"],
        ["Abend-Rückblick", "Wie war dein Tag?", "wl:rueckblick"],
      ],
      bald: ["Wochenplan auf einen Blick", "Termin-Vorschläge mit Fahrzeit"],
    },
    {
      id: "bau", name: "Bau", farbe: "#ffb347",
      kurz: "Maschinen, Fahrzeuge & Prototypen konstruieren",
      text: "Friday baut Autos, Flugzeuge, Schiffe und Maschinen als 3D-Modell, zerlegt sie und rechnet nach.",
      sag: ["Friday, bau mir einen Sportwagen", "Öffne die Werkstatt-Zentrale", "Zeig mir die BMW-M-Modelle", "Zerleg den Motor", "Explosionsansicht vom Triebwerk"],
      f: [
        ["Werkstatt-Zentrale", "3D, Haus, Autos, Engine, Webseiten, Spiele, Video in einem Fenster", "fn:FridayWerkstattZentrale.zeige|\"bau3d\""],
        ["Werkstatt (3D)", "3D-Modelle bauen", "#werkstatt-open"],
        ["Auto-Studio", "Modellreihen wie BMW M, AMG, RS", "bau:BMW M Modellreihe"],
        ["Sportwagen bauen", "Vorlage, ohne Guthaben", "bau:bau mir einen Sportwagen"],
        ["Flugzeug bauen", "Vorlage, ohne Guthaben", "bau:bau mir ein Flugzeug"],
        ["Zerlege-Labor", "Explosionsansicht, Innenleben", "fn:FridayZerlege.open"],
        ["3D-Engine (CAD)", "Bauplan für CAD-Programme", "fn:FridayEngine3d.open"],
      ],
      bald: ["Stückliste mit Einkaufsliste", "3D-Druck direkt starten"],
    },
    {
      id: "welt", name: "Welt", farbe: "#2ee6d0",
      kurz: "Weltgeschehen, Globus & Live-Daten",
      text: "Globus mit Ländern, Nachrichten, Satelliten, Schiffen und Flugzeugen – nur öffentliche Quellen.",
      sag: ["Friday, zeig mir das Weltgeschehen", "Was passiert in der Welt?", "Zeig mir die ISS", "Erzähl mir was über Japan"],
      f: [
        ["Lagezentrum", "Welt-Zentrale: Globus, Länder, Nachrichten", "#lage-btn"],
        ["Überwachung", "Derselbe Bereich, Reiter Überwachung", "fn:FridayWelt.zeige|\"lage\""],
        ["Kontrollzentrum", "Reiter in der Welt-Zentrale", "fn:FridayWelt.zeige|\"kontroll\""],
        ["Geo-Karte", "Reiter in der Welt-Zentrale", "fn:FridayWelt.zeige|\"geo\""],
        ["Welt-Runde", "Friday fliegt die Brennpunkte ab", "fn:FridayWelttour.start"],
        ["Satelliten", "Live über dem Globus", "#lage-btn>#sat-filter-btn"],
        ["Schiffe", "Live auf den Meeren", "#lage-btn>#ship-filter-btn"],
        ["Flugzeuge", "Live am Himmel", "#lage-btn>#plane-filter-btn"],
        ["Osiris Live", "Großes Lagezentrum im Tab", "osiris"],
        ["Öffentliche Daten", "Offene Datenquellen", "#oeffentlich-open"],
        ["Live-Sport", "Spiele & Ergebnisse live", "#sport-open"],
        ["Nachrichtenquellen", "Eigene Feeds (z. B. Heise)", "wl:feeds"],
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
        ["Traden", "Kurse & Markt-Radar", "#markt-open"],
        ["Handelsbudget", "Budget & Not-Stopp", "#handelsbudget-open"],
        ["Markt-Radar Plus", "Analyse, Prognose, Markt-Wache", "fn:FridayMarktPlus.open|\"\""],
        ["Meine Konten", "Banken & Konten (nur lesen)", "#konten-open"],
        ["Firma", "Einnahmen, Kunden, Angebote", "ck:firma"],
      ],
      bald: ["Steuer-Mappe fürs Jahr"],
    },
    {
      id: "kreativ", name: "Kreativ", farbe: "#a978ff",
      kurz: "Webseiten, Videos, Spiele & Ideen",
      text: "Friday baut Webseiten, schneidet Videos, programmiert Spiele und sammelt Ideen.",
      sag: ["Friday, bau mir eine Webseite für ein Café", "Erstell mir ein 20-Sekunden-Video über …", "Bau mir ein Spiel", "Spiel Regen-Geräusche"],
      f: [
        ["Webseiten-Werkstatt", "Webseiten erstellen", "#webseiten-open"],
        ["Schnitt-Team", "Videos schneiden", "#schnitt-open"],
        ["Spiele-Werkstatt", "Friday programmiert Spiele", "#spiele-open"],
        ["Ideen-Schmiede", "Ideen sammeln & prüfen", "#ideen-open"],
        ["Großauftrag", "Film, Webseite, Auto … der Reihe nach", "#grossauftrag-open"],
        ["Stimmungs-Sound", "Klangraum & Szenen", "#klang-open"],
        ["Mediathek", "Eigene Filme (Jellyfin/Plex)", "wl:mediathek"],
      ],
      bald: ["Bilder mit KI malen", "Musik komponieren"],
    },
    {
      id: "zuhause", name: "Zuhause", farbe: "#38c6ff",
      kurz: "Licht, Fernseher, Küche & Familie",
      text: "Alexa, Fernseher, Smart Home, Kühlschrank, Pakete und die Familien-Pinnwand.",
      sag: ["Friday, Alexa Licht an", "Mach Netflix an", "Was ist im Kühlschrank?", "Wo ist mein Paket?"],
      f: [
        ["Zuhause-Steuerung", "Räume, Szenen, Energie", "ck:zuhause"],
        ["Alexa", "Licht & Echo-Geräte", "#alexa-open"],
        ["Fernseher", "Samsung-TV-Fernbedienung", "#tv-open"],
        ["Kühlschrank", "Vorrat & Rezepte", "#kuehl-open"],
        ["Kaufberater", "Lohnt sich das?", "#kauf-open"],
        ["Familien-Pinnwand", "Listen für alle", "wl:familie"],
        ["Pakete", "Paket-Verfolgung", "wl:pakete"],
        ["Fritz!Box", "Ist das Internet langsam?", "wl:fritzbox"],
        ["App-Zentrale", "Alle Apps", "#apps-open"],
        ["Mails", "Postfach", "#mail-btn"],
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
        ["Fridays Datenbank", "Alle Gespräche & Notizen", "nav:wissen"],
        ["Lexikon", "Nachschlagen ohne Internet-Suche", "fn:FridayWissen.oeffne|[\"\",\"lexikon\"]"],
        ["Dokumenten-Wissen", "Wissen aus Dokumenten", "#dokwissen-open"],
        ["Archiv", "Fotos & Werke", "#archiv-open"],
        ["Carlas Lernecke", "Lernen mit Friday", "#lernen-open"],
        ["Forschung", "Neue Studien & Themen", "ck:forschung"],
        ["Wissensnetz", "Wie hängt was zusammen?", "ck:wissensnetz"],
      ],
      bald: ["Vokabel-Trainer"],
    },
    {
      id: "kommando", name: "Kommando", farbe: "#ff8a2a",
      kurz: "Fridays Gehirn, Agenten & Zentrale",
      text: "Hier steuerst du Friday selbst: Gehirn, Agenten-Team, Freigaben und Regeln.",
      sag: ["Friday, öffne das Cockpit", "Zeig mir das Agenten-Team", "Öffne den Kontrollraum", "Was weißt du über mich?"],
      f: [
        ["Gehirn-Cockpit", "Alles zu Fridays Denken", "#cockpit-open"],
        ["Modul-Zentrale", "Module & Agenten steuern", "#zentrale-open"],
        ["Tool-Ökosystem", "Wie alles zusammenhängt", "#oekosystem-open"],
        ["Agenten-Team", "3D-Büro mit allen Helfern", "#agents-open"],
        ["Agenten-Vorschläge", "Ideen der Agenten annehmen", "#vorschlaege-open"],
        ["Fridays Gehirn", "Gedächtnis & Denken", "#gehirn-open"],
        ["Kontrollraum", "Regeln, Seele, Kosten", "#kern-open"],
        ["Freigabe-Glocke", "Freigaben bestätigen", "#glocke-open"],
        ["Friday anrufen", "Freihändig sprechen", "#call-btn"],
        ["Mein Profil", "Was Friday über dich weiß", "#profil-open"],
        ["Kennenlernen", "Friday stellt Fragen", "#kennen-open"],
        ["Meine Wunschliste", "Deine ⭐-Ideen", "fn:FridayWunsch.open"],
        ["Neues Gespräch", "Neu anfangen", "#new-chat-btn"],
      ],
      bald: [],
    },
    {
      id: "system", name: "System", farbe: "#c9d4e4",
      kurz: "Mac, Sicherungen, Verbindungen & Updates",
      text: "Wie es Friday und dem Mac geht, Einstellungen, Sicherungen und Updates.",
      sag: ["Friday, läuft alles?", "Mach eine Sicherung", "Gibt es ein Update?"],
      f: [
        ["System-Zentrale", "Mac & Friday live", "nav:system"],
        ["System-Check", "Läuft alles?", "#syscheck-btn"],
        ["Systemarzt", "Fehler finden & heilen", "ck:arzt"],
        ["Mac-Zwilling", "Speicher, Apps, Trend", "ck:zwilling"],
        ["Einstellungen", "Aussehen, Stimme, Profil", "nav:einstellungen"],
        ["Verbindungen", "Verbundene Dienste", "#dienste-open"],
        ["Sicherungen", "Sichern & zurückholen", "#backups-btn"],
        ["Logbuch", "Was Friday getan hat", "#logbuch-open"],
        ["Energie", "Guthaben & Kosten", "#hb-energie"],
        ["Bildschirm", "Friday schaut auf den Bildschirm", "#look-btn"],
        ["Kern (Zweitgerät)", "Kern auf zweitem Gerät", "url:/core.html"],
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
      if (o === "osiris") { window.openOsiris?.(); return true; }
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
  const heimat = new Map(); // ziel → modus-id
  const pop = document.getElementById("menu-pop");
  const vorhanden = new Set(pop ? [...pop.querySelectorAll(".menu-row")].map((r) => r.dataset.target || r.getAttribute("href")) : []);
  let n = 0;
  for (const m of MODI) {
    m.f = m.f.map(([name, hint, o]) => {
      let ziel = o.startsWith("#") && !o.includes(">") ? o.slice(1) : o.startsWith("url:") ? o.slice(4) : null;
      if (!ziel) {
        ziel = `modus-x-${++n}`;
        const t = document.createElement("button");
        t.id = ziel; t.className = "hidden"; t.type = "button"; t.tabIndex = -1; t.setAttribute("aria-hidden", "true");
        t.addEventListener("click", () => oeffne(o));
        document.body.appendChild(t);
      }
      if (!heimat.has(ziel)) heimat.set(ziel, m.id);
      return { name, hint, o, ziel };
    });
  }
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
        r.innerHTML = `<svg viewBox="0 0 24 24" class="mi">${m.svg}</svg>`;
        r.append(e.name);
        pop.appendChild(r);
        vorhanden.add(e.ziel);
      }
    }
  }

  window.FridayModiDaten = { MODI, heimat, oeffne, finde: (id) => MODI.find((m) => m.id === id) };
})();
