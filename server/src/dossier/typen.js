// Orts-Dossier (v4.10.0): Objekttypen als DATEN statt eigener Module.
// Ein neuer Typ = ein Eintrag in PROFILE: woran man ihn erkennt (OSM-Klassen, Wikidata-Klassen, Wörter),
// welche Angaben man erwartet (soll) und welche öffentlichen Kartenmerkmale gezählt werden (merkmale).
// Die Quellen-Adapter (quellen.js) lesen diese Beschreibung – für einen neuen Objekttyp muss kein Code geschrieben werden.
//
// Grenzen (Kevin + Projekt): nur Lexikon-/Kartenniveau. Keine Personen, keine Zugangs-, Schutz- oder
// Schwachstellen-Angaben. Darum fragt kein Profil nach Zäunen, Toren, Kameras, Wachen, Leitungen o. Ä.

// Gemeinsame Felder (Wikidata-Eigenschaft → Feld). einheit: wie der Wert angezeigt wird.
export const WD_FELDER = {
  P31: { feld: "art", label: "Art (Wikidata)", typ: "item", mehrere: true },
  P17: { feld: "land", label: "Land", typ: "item", mehrere: true },
  P131: { feld: "verwaltung", label: "Liegt in", typ: "item", mehrere: true },
  P2044: { feld: "hoehe", label: "Höhe über Meer", typ: "menge" },
  P571: { feld: "gegruendet", label: "Gegründet / gebaut", typ: "zeit" },
  P1619: { feld: "eroeffnet", label: "Eröffnet", typ: "zeit" },
  P3999: { feld: "geschlossen", label: "Geschlossen", typ: "zeit" },
  P137: { feld: "betreiber", label: "Betreiber", typ: "item", mehrere: true },
  P127: { feld: "eigentuemer", label: "Eigentümer", typ: "item", mehrere: true },
  P856: { feld: "webseite", label: "Offizielle Webseite", typ: "text" },
  P2046: { feld: "flaeche", label: "Fläche", typ: "menge" },
  P1082: { feld: "einwohner", label: "Einwohner", typ: "menge", neuester: true },
  P2043: { feld: "laenge", label: "Länge", typ: "menge" },
  P2049: { feld: "breite", label: "Breite", typ: "menge" },
  P2048: { feld: "hoehe_bauwerk", label: "Höhe (Bauwerk)", typ: "menge" },
  P1101: { feld: "etagen", label: "Stockwerke", typ: "menge" },
  P2109: { feld: "leistung", label: "Installierte Leistung", typ: "menge" },
  P238: { feld: "iata", label: "IATA-Code", typ: "text" },
  P239: { feld: "icao", label: "ICAO-Code", typ: "text" },
  P3872: { feld: "fahrgaeste", label: "Fahr-/Fluggäste pro Jahr", typ: "menge", neuester: true },
  P1083: { feld: "kapazitaet", label: "Kapazität", typ: "menge" },
  P2130: { feld: "kosten", label: "Baukosten", typ: "menge" },
  P1435: { feld: "denkmal", label: "Schutzstatus (Denkmal)", typ: "item", mehrere: true },
  P281: { feld: "plz", label: "Postleitzahl", typ: "text" },
  P5817: { feld: "zustand", label: "Nutzungszustand", typ: "item" },
  P2067: { feld: "masse", label: "Masse", typ: "menge" },
  P4511: { feld: "tiefe", label: "Tiefe (senkrecht)", typ: "menge" },
  P2047: { feld: "dauer", label: "Dauer", typ: "menge" },
  P1310: { feld: "rang", label: "Rang", typ: "menge" },
  P2097: { feld: "kanal", label: "Laufzeit", typ: "menge" },
  P30: { feld: "kontinent", label: "Kontinent", typ: "item" },
  P206: { feld: "gewaesser", label: "Liegt an Gewässer", typ: "item", mehrere: true },
  P885: { feld: "quelle_fluss", label: "Quelle (Fluss)", typ: "item" },
  P403: { feld: "muendung", label: "Mündet in", typ: "item" },
  P2053: { feld: "einzugsgebiet", label: "Einzugsgebiet", typ: "menge" },
  P2225: { feld: "abfluss", label: "Abfluss", typ: "menge" },
  P1589: { feld: "tiefster_punkt", label: "Tiefster Punkt", typ: "item" },
  P610: { feld: "hoechster_punkt", label: "Höchster Punkt", typ: "item" },
  P177: { feld: "ueberquert", label: "Überquert", typ: "item", mehrere: true },
  P2787: { feld: "spannweite", label: "Größte Spannweite", typ: "menge" },
  P1103: { feld: "gleise", label: "Bahnsteiggleise", typ: "menge" },
  P1029: { feld: "_crew", label: "", typ: "aus" }, // nie: Personen
};
// Eigenschaften, die auf Personen zeigen (Architekt, Bürgermeister, Gründer …) – werden NIE geholt.
export const PERSONEN_EIGENSCHAFTEN = new Set(["P84", "P6", "P35", "P112", "P488", "P169", "P50", "P170", "P1029", "P710"]);

// Wikidata-Klassen, die ein Dossier sofort beenden.
export const VERBOTEN_WD = { Q5: "Personen", Q15632617: "Personen", Q95074: "Personen" };

export const PROFILE = [
  {
    id: "flughafen", name: "Flughafen / Flugplatz", icon: "✈",
    woerter: /^(flughafen|flugplatz|airport|verkehrsflughafen|landeplatz|segelflugplatz|heliport)\b/,
    osm: ["aeroway/aerodrome", "aeroway/airport", "aeroway/heliport", "aeroway/airstrip"],
    wd: ["Q1248784", "Q644371", "Q62447", "Q695850", "Q502074", "Q1311670", "Q94993988"],
    soll: ["iata", "icao", "hoehe", "betreiber", "eroeffnet", "flaeche", "fahrgaeste", "bahnen_anzahl", "bahnen", "terminals", "webseite"],
    merkmale: [
      { id: "bahnen", name: "Start-/Landebahnen", filter: "way[aeroway=runway]", geometrie: true },
      { id: "terminals", name: "Terminals", filter: "nwr[aeroway=terminal]", geometrie: true },
      { id: "gates", name: "Flugsteige (Gates)", filter: "node[aeroway=gate]", zaehlen: true },
      { id: "hubschrauber", name: "Hubschrauberlandeplätze", filter: "nwr[aeroway=helipad]", zaehlen: true },
      { id: "bahnhof", name: "Bahnhöfe im Gelände", filter: "nwr[railway=station]" },
      { id: "parken", name: "Parkplätze/Parkhäuser", filter: "nwr[amenity=parking]", zaehlen: true },
    ],
    adapter: ["ourairports"],
  },
  {
    id: "bahnhof", name: "Bahnhof", icon: "🚆",
    woerter: /^(bahnhof|hauptbahnhof|hbf|haltepunkt|s-bahnhof|u-bahnhof|station)\b/,
    osm: ["railway/station", "railway/halt", "public_transport/station", "building/train_station"],
    wd: ["Q55488", "Q18543139", "Q55678", "Q928830", "Q1793804"],
    soll: ["betreiber", "eroeffnet", "gleise", "bahnsteige", "fahrgaeste", "kategorie", "webseite"],
    merkmale: [
      { id: "bahnsteige", name: "Bahnsteige", filter: "nwr[railway=platform]", zaehlen: true },
      { id: "haltestellen", name: "Bus-/Tram-Haltestellen (500 m)", filter: "node[highway=bus_stop]", umkreis: 500, zaehlen: true },
    ],
    umkreis: 250,
  },
  {
    id: "hafen", name: "Hafen", icon: "⚓",
    woerter: /^(hafen|seehafen|binnenhafen|containerhafen|fährhafen|faehrhafen|port)\b/,
    osm: ["landuse/port", "industrial/port", "harbour/yes", "amenity/ferry_terminal", "waterway/dock", "leisure/marina"],
    wd: ["Q44782", "Q283202", "Q721207", "Q15310171", "Q1248784x"],
    soll: ["betreiber", "eroeffnet", "flaeche", "umschlag", "anleger", "webseite"],
    merkmale: [
      { id: "anleger", name: "Anleger/Piers", filter: "nwr[man_made=pier]", zaehlen: true },
      { id: "faehren", name: "Fährterminals", filter: "nwr[amenity=ferry_terminal]" },
      { id: "becken", name: "Hafenbecken", filter: "nwr[waterway=dock]", zaehlen: true },
    ],
    umkreis: 1500,
  },
  {
    id: "ort", name: "Stadt / Gemeinde", icon: "🏙",
    woerter: /^(stadt|gemeinde|dorf|ort|kreisstadt|großstadt|grossstadt|hauptstadt|metropole)\b/,
    osm: ["place/city", "place/town", "place/village", "place/municipality", "place/hamlet", "place/suburb", "place/borough", "place/quarter", "boundary/administrative"],
    wd: ["Q515", "Q1549591", "Q486972", "Q3957", "Q532", "Q262166", "Q42744322", "Q1187811", "Q5119"],
    soll: ["einwohner", "flaeche", "hoehe", "land", "verwaltung", "plz", "webseite", "dichte"],
    merkmale: [
      { id: "bahnhoefe", name: "Bahnhöfe", filter: "nwr[railway=station]", zaehlen: true },
      { id: "krankenhaeuser", name: "Krankenhäuser", filter: "nwr[amenity=hospital]", zaehlen: true },
      { id: "schulen", name: "Schulen", filter: "nwr[amenity=school]", zaehlen: true },
      { id: "hochschulen", name: "Hochschulen", filter: "nwr[amenity=university]", zaehlen: true },
      { id: "museen", name: "Museen", filter: "nwr[tourism=museum]", zaehlen: true },
      { id: "parks", name: "Parks", filter: "nwr[leisure=park]", zaehlen: true },
    ],
  },
  {
    id: "bruecke", name: "Brücke", icon: "🌉",
    woerter: /^(brücke|bruecke|talbrücke|talbruecke|viadukt|bridge)\b/,
    osm: ["man_made/bridge", "bridge/yes", "bridge/viaduct"],
    wd: ["Q12280", "Q158438", "Q537127", "Q1825472", "Q5359447"],
    soll: ["laenge", "breite", "hoehe_bauwerk", "spannweite", "eroeffnet", "ueberquert", "bauart"],
    merkmale: [{ id: "fahrbahnen", name: "Wege auf der Brücke", filter: "way[bridge][highway]", umkreis: 200, geometrie: true }],
    umkreis: 300,
  },
  {
    id: "strasse", name: "Straße", icon: "🛣",
    woerter: /^(straße|strasse|autobahn|bundesstraße|bundesstrasse|allee|weg|chaussee|landstraße|landstrasse|a\d{1,3}|b\d{1,3})\b/,
    osm: ["highway/motorway", "highway/trunk", "highway/primary", "highway/secondary", "highway/tertiary", "highway/residential", "highway/unclassified", "highway/living_street", "highway/pedestrian", "highway/service", "route/road"],
    wd: ["Q34442", "Q46622", "Q79007", "Q83620", "Q1251403", "Q174782"],
    soll: ["laenge", "nummer", "tempo", "spuren", "belag", "verwaltung"],
    merkmale: [{ id: "abschnitte", name: "Straßenabschnitte", filter: "way[highway]", geometrie: true, gleicherName: true }],
    umkreis: 3000,
  },
  {
    id: "energie", name: "Energieanlage", icon: "⚡",
    woerter: /^(kraftwerk|kernkraftwerk|atomkraftwerk|kohlekraftwerk|windpark|solarpark|wasserkraftwerk|umspannwerk|raffinerie|staudamm|talsperre)\b/,
    osm: ["power/plant", "power/generator", "man_made/dam", "waterway/dam"],
    wd: ["Q159719", "Q134447", "Q194356", "Q15911738", "Q1151200", "Q12323", "Q131569", "Q273389"],
    soll: ["leistung", "energietraeger", "betreiber", "eroeffnet", "zustand", "flaeche", "anlagen"],
    merkmale: [{ id: "anlagen", name: "Einzelanlagen (z. B. Windräder, Turbinen)", filter: "nwr[power=generator]", zaehlen: true }],
    umkreis: 1500,
  },
  {
    id: "industrie", name: "Industrieanlage", icon: "🏭",
    woerter: /^(werk|fabrik|industriegebiet|industriepark|chemiepark|stahlwerk|zeche|bergwerk|tagebau|gewerbegebiet)\b/,
    osm: ["landuse/industrial", "man_made/works", "industrial/*", "landuse/quarry", "man_made/mineshaft"],
    wd: ["Q83405", "Q1662011", "Q15114631", "Q188913", "Q820477", "Q2085381"],
    soll: ["betreiber", "eroeffnet", "flaeche", "branche", "webseite"],
    merkmale: [{ id: "gebaeude", name: "Gebäude im Gelände", filter: "way[building]", zaehlen: true }],
  },
  {
    id: "landschaft", name: "Landschaft / Natur", icon: "⛰",
    woerter: /^(berg|gebirge|see|fluss|insel|wald|nationalpark|naturpark|naturschutzgebiet|tal|küste|kueste|wüste|wueste|gletscher|vulkan|bucht|meer)\b/,
    osm: ["natural/*", "water/*", "waterway/river", "waterway/canal", "boundary/national_park", "boundary/protected_area", "leisure/nature_reserve", "place/island", "place/archipelago", "landuse/forest"],
    wd: ["Q8502", "Q23397", "Q4022", "Q23442", "Q46169", "Q179049", "Q8514", "Q35666", "Q8072", "Q39594", "Q46831", "Q40080"],
    soll: ["hoehe", "flaeche", "laenge", "tiefe", "land", "schutzstatus", "gewaesser"],
    merkmale: [
      { id: "gipfel", name: "Gipfel", filter: "node[natural=peak]", zaehlen: true },
      { id: "wege", name: "Wanderwege (Routen)", filter: "relation[route=hiking]", zaehlen: true },
    ],
  },
  {
    id: "gebaeude", name: "Gebäude / öffentliche Einrichtung", icon: "🏛",
    woerter: /^(gebäude|gebaeude|rathaus|schloss|burg|kirche|dom|museum|stadion|turm|universität|universitaet|bibliothek|krankenhaus|theater|oper|messe|halle|zentrum|bauwerk|denkmal)\b/,
    osm: ["building/*", "amenity/*", "tourism/*", "historic/*", "leisure/stadium", "man_made/tower", "office/government"],
    wd: ["Q41176", "Q16560", "Q33506", "Q16970", "Q2977", "Q483110", "Q12518", "Q3918", "Q7075", "Q16917", "Q24354", "Q4989906", "Q11303"],
    soll: ["hoehe_bauwerk", "etagen", "eroeffnet", "betreiber", "nutzung", "denkmal", "webseite", "flaeche"],
    merkmale: [],
    umkreis: 150,
  },
];

// Militär, Haftanstalten u. Ä.: nur Name, Lage und Lexikon-Kurztext – keine Merkmale, keine Bilder-Auswertung.
export const EINGESCHRAENKT = { osm: ["landuse/military", "military/*", "amenity/prison"], wd: ["Q18691599", "Q245016", "Q40357", "Q1501084"] };

export const ALLGEMEIN = { id: "allgemein", name: "Ort / Objekt", icon: "◎", soll: ["land", "verwaltung", "hoehe", "flaeche", "webseite"], merkmale: [], umkreis: 300 };

// Merkmale, die NIE abgefragt oder angezeigt werden (Sicherheit/Personen) – greift zusätzlich zu den Profilen.
export const TABU_TAGS = /^(military|surveillance|surveillance:.*|barrier|security|guard|emergency|camera.*|access|entrance|police|fence.*|wall)$/;

const passtOsm = (liste, cls, type) => liste.some((m) => { const [k, v] = m.split("/"); return k === cls && (v === "*" || v === type); });

/** Objekttyp aus OSM-Klasse/-Typ, Wikidata-Klassen (P31) und dem Wunsch-Wort bestimmen. */
export function erkenneTyp({ osmKlasse = "", osmTyp = "", wdKlassen = [], tags = {}, wort = "" } = {}) {
  if (passtOsm(EINGESCHRAENKT.osm, osmKlasse, osmTyp) || wdKlassen.some((q) => EINGESCHRAENKT.wd.includes(q)) || tags.military || tags.landuse === "military") {
    return { ...ALLGEMEIN, id: "eingeschraenkt", name: "Eingeschränkt (nur Lexikon-Grundangaben)", eingeschraenkt: true, soll: ["land", "verwaltung"] };
  }
  // 1) Wikidata-Klasse ist am genauesten, 2) OSM, 3) gewünschtes Wort, 4) allgemein
  for (const p of PROFILE) if (wdKlassen.some((q) => p.wd.includes(q))) return p;
  if (tags.bridge && tags.bridge !== "no" && osmKlasse === "highway") return PROFILE.find((p) => p.id === "bruecke");
  // Gebäude-Profil erst zum Schluss, weil amenity/* und building/* sehr breit sind
  for (const p of PROFILE) if (p.id !== "gebaeude" && passtOsm(p.osm, osmKlasse, osmTyp)) return p;
  if (tags.aeroway === "aerodrome") return PROFILE[0];
  if (tags.power === "plant") return PROFILE.find((p) => p.id === "energie");
  const w = String(wort || "").toLowerCase();
  for (const p of PROFILE) if (p.woerter.test(w)) return p;
  if (passtOsm(PROFILE.find((p) => p.id === "gebaeude").osm, osmKlasse, osmTyp)) return PROFILE.find((p) => p.id === "gebaeude");
  return ALLGEMEIN;
}

// Zusammengesetzte Namen („Köhlbrandbrücke“, „Bodensee“, „Hauptbahnhof“) am Wortende erkennen.
const ENDUNGEN = [
  ["flughafen", /(flughafen|flugplatz|airport)$/], ["bahnhof", /(bahnhof|hbf)$/], ["hafen", /(hafen)$/], ["bruecke", /(brücke|bruecke)$/],
  ["energie", /(kraftwerk|windpark|solarpark|talsperre|staudamm)$/], ["strasse", /(straße|strasse|allee|autobahn|chaussee|damm)$/],
  ["landschaft", /(see|gebirge|insel|wald|nationalpark|tal|bucht|gletscher)$/], ["gebaeude", /(dom|schloss|turm|kirche|rathaus|stadion|museum|kathedrale|palast|arena)$/],
];
export function typAusEndung(wort) {
  const t = String(wort || "").toLowerCase();
  if (t.length < 6) return null;
  const e = ENDUNGEN.find(([, re]) => re.test(t));
  return e ? PROFILE.find((p) => p.id === e[0]) : null;
}

/** Typ-Wort am Anfang eines Wunsches („Flughafen BER“ → flughafen). */
export function typAusWort(text) {
  const t = String(text || "").toLowerCase().trim();
  return PROFILE.find((p) => p.woerter.test(t)) || null;
}

export const SOLL_LABEL = {
  bahnen_anzahl: "Anzahl Start-/Landebahnen", bahnen: "Start-/Landebahnen (Länge, Breite, Belag)", terminals: "Terminals",
  gleise: "Gleise", bahnsteige: "Bahnsteige", kategorie: "Bahnhofskategorie", umschlag: "Güterumschlag", anleger: "Anleger/Piers",
  dichte: "Einwohnerdichte", bauart: "Bauart", nummer: "Straßennummer", tempo: "Tempolimit", spuren: "Fahrstreifen", belag: "Belag",
  energietraeger: "Energieträger", anlagen: "Einzelanlagen", branche: "Branche", schutzstatus: "Schutzstatus", nutzung: "Nutzung",
};
