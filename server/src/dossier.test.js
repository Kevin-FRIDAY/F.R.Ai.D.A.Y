// Orts-Dossier (v4.10.0): Erkennung, Rechnen, Quellen-Adapter, Bericht, Export und ein ganzes Dossier –
// alles mit nachgebautem Netz (kein Internet nötig). Eigener Daten-Ordner.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
process.env.FRIDAY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "dossier-"));

const N = await import("./dossier/netz.js");
const T = await import("./dossier/typen.js");
const G = await import("./dossier/geo.js");
const Q = await import("./dossier/quellen.js");
const A = await import("./dossier/analyse.js");
const B = await import("./dossier/bilder.js");
const X = await import("./dossier/export.js");
const D = await import("./dossier.js");

// ---------------------------------------------------------------- nachgebautes Netz
const antwort = (body, { status = 200 } = {}) => ({ ok: status < 400, status, headers: { get: () => null }, text: async () => (typeof body === "string" ? body : JSON.stringify(body)), arrayBuffer: async () => Buffer.from(typeof body === "string" ? body : JSON.stringify(body)) });
const AIRPORTS = 'id,ident,type,name,latitude_deg,longitude_deg,elevation_ft,continent,iso_country,iso_region,municipality,scheduled_service,gps_code,iata_code,local_code,home_link\n1,EDDB,large_airport,"Berlin Brandenburg Airport",52.351389,13.493889,157,EU,DE,DE-BR,Berlin,yes,EDDB,BER,,https://ber.berlin-airport.de/\n2,EDXX,closed,"Alt-Flugplatz",52.4,13.5,100,EU,DE,DE-BR,X,no,,,,\n';
const RUNWAYS = "id,airport_ref,airport_ident,length_ft,width_ft,surface,lighted,closed,le_ident,le_latitude_deg,le_longitude_deg,le_elevation_ft,le_heading_degT,le_displaced_threshold_ft,he_ident,he_latitude_deg,he_longitude_deg\n" +
  "10,1,EDDB,11811,148,ASP,1,0,06L,52.3620,13.4750,,69,,24R,52.3740,13.5250\n11,1,EDDB,13123,197,CON,1,0,06R,52.3400,13.4700,,69,,24L,52.3530,13.5250\n";
const POLY = { type: "Polygon", coordinates: [[[13.46, 52.33], [13.54, 52.33], [13.54, 52.38], [13.46, 52.38], [13.46, 52.33]]] };
const NOM = { osm_type: "way", osm_id: 4711, lat: "52.3658", lon: "13.4889", category: "aeroway", type: "aerodrome", importance: 0.6, name: "Flughafen Berlin Brandenburg",
  extratags: { iata: "BER", icao: "EDDB", wikidata: "Q160556" }, namedetails: {}, boundingbox: ["52.33", "52.38", "13.46", "13.54"], address: { country: "Deutschland", village: "Schönefeld", state: "Brandenburg", postcode: "12529" }, display_name: "Flughafen Berlin Brandenburg, Schönefeld" };
const WD_BER = { entities: { Q160556: { modified: "2026-10-19T10:00:00Z", labels: { de: { value: "Flughafen Berlin Brandenburg" } }, descriptions: { de: { value: "Verkehrsflughafen" } },
  sitelinks: { dewiki: { title: "Flughafen Berlin Brandenburg" } },
  claims: {
    P31: [{ rank: "normal", mainsnak: { snaktype: "value", datavalue: { value: { id: "Q1248784" } } } }],
    P2044: [{ rank: "normal", mainsnak: { snaktype: "value", datavalue: { value: { amount: "+156", unit: "http://www.wikidata.org/entity/Q3710" } } } }],
    P238: [{ rank: "normal", mainsnak: { snaktype: "value", datavalue: { value: "BER" } } }],
    P17: [{ rank: "normal", mainsnak: { snaktype: "value", datavalue: { value: { id: "Q183" } } } }, { rank: "normal", mainsnak: { snaktype: "value", datavalue: { value: { id: "Q40" } } } }],
    P84: [{ rank: "normal", mainsnak: { snaktype: "value", datavalue: { value: { id: "Q999" } } } }],
    P3872: [
      { rank: "normal", mainsnak: { snaktype: "value", datavalue: { value: { amount: "+20000000", unit: "1" } } }, qualifiers: { P585: [{ datavalue: { value: { time: "+2022-00-00T00:00:00Z", precision: 9 } } }] } },
      { rank: "normal", mainsnak: { snaktype: "value", datavalue: { value: { amount: "+25465872", unit: "1" } } }, qualifiers: { P585: [{ datavalue: { value: { time: "+2024-00-00T00:00:00Z", precision: 9 } } }] } },
    ],
    P625: [{ mainsnak: { snaktype: "value", datavalue: { value: { latitude: 52.3622, longitude: 13.5007 } } } }],
    P18: [{ mainsnak: { snaktype: "value", datavalue: { value: "BER Terminal.jpg" } } }],
  } } } };
const OVERPASS_JSON = { elements: [
  { type: "t", id: 1, tags: { m: "_selbst" } }, { type: "way", id: 4711, tags: { aeroway: "aerodrome", ele: "47", operator: "FBB", "surveillance:type": "camera", phone: "+49 30 0" } },
  { type: "t", id: 2, tags: { m: "bahnen" } },
  { type: "way", id: 1, tags: { aeroway: "runway", ref: "06L/24R", surface: "asphalt" }, geometry: [{ lat: 52.3620, lon: 13.4750 }, { lat: 52.3740, lon: 13.5250 }] },
  { type: "way", id: 2, tags: { aeroway: "runway", ref: "06R/24L" }, geometry: [{ lat: 52.3400, lon: 13.4700 }, { lat: 52.3530, lon: 13.5250 }] },
  { type: "t", id: 3, tags: { m: "terminals" } },
  { type: "way", id: 3, tags: { aeroway: "terminal", name: "Terminal 1" }, geometry: [{ lat: 52.364, lon: 13.508 }, { lat: 52.364, lon: 13.512 }, { lat: 52.366, lon: 13.512 }, { lat: 52.366, lon: 13.508 }, { lat: 52.364, lon: 13.508 }] },
  { type: "way", id: 9, tags: { aeroway: "terminal", name: "Draußen" }, geometry: [{ lat: 52.9, lon: 13.9 }, { lat: 52.9, lon: 13.91 }, { lat: 52.91, lon: 13.91 }, { lat: 52.9, lon: 13.9 }] },
  { type: "t", id: 4, tags: { m: "gates" } }, { type: "node", id: 5, lat: 52.365, lon: 13.51, tags: {} }, { type: "node", id: 6, lat: 52.366, lon: 13.51, tags: {} },
] };
const aufrufe = [];
let overpassErsterKaputt = true;
async function netz(url, opt = {}) {
  aufrufe.push(url);
  const u = String(url);
  if (u.includes("ourairports-data/airports.csv")) return antwort(AIRPORTS);
  if (u.includes("ourairports-data/runways.csv")) return antwort(RUNWAYS);
  if (u.includes("nominatim.openstreetmap.org/search")) return antwort(/Flughafen|BER|Berlin/i.test(decodeURIComponent(u)) ? [NOM] : []);
  if (u.includes("nominatim.openstreetmap.org/lookup")) return antwort([{ ...NOM, geojson: POLY }]);
  if (u.includes("Special:EntityData/Q160556")) return antwort(WD_BER);
  if (u.includes("Special:EntityData/Q42")) return antwort({ entities: { Q42: { labels: { de: { value: "Eine Person" } }, claims: { P31: [{ rank: "normal", mainsnak: { snaktype: "value", datavalue: { value: { id: "Q5" } } } }] } } } });
  if (u.includes("wbgetentities")) return antwort({ entities: { Q1248784: { labels: { de: { value: "Verkehrsflughafen" } } }, Q3710: { labels: { de: { value: "Fuß" } } }, Q183: { labels: { de: { value: "Deutschland" } } }, Q40: { labels: { de: { value: "Österreich" } } } } });
  if (u.includes("wbsearchentities")) return antwort({ search: [] });
  if (u.includes("wikipedia.org/api/rest_v1/page/summary")) return antwort({ title: "Flughafen Berlin Brandenburg", extract: "Der Flughafen Berlin Brandenburg ist ein Verkehrsflughafen.", timestamp: "2026-11-29T18:57:00Z" });
  if (u.includes("commons.wikimedia.org")) return antwort({ query: { pages: { 1: { imageinfo: [{ url: "https://upload.wikimedia.org/x.jpg", thumburl: "https://upload.wikimedia.org/x-1024.jpg", descriptionurl: "https://commons.wikimedia.org/wiki/File:X.jpg", width: 1024, height: 768, extmetadata: { LicenseShortName: { value: "CC BY-SA 4.0" }, Artist: { value: "<a>Jemand</a>" } } }] } } } });
  if (u.includes("earthquake.usgs.gov")) return antwort({ features: [] });
  if (u.includes("api.open-meteo.com")) return antwort({ current: { temperature_2m: 3.2, wind_speed_10m: 12, cloud_cover: 80, weather_code: 3, time: "2026-12-04T03:00" } });
  if (u.includes("overpass")) {
    assert.match(decodeURIComponent(String(opt.body)), /make t m="bahnen"/);
    if (overpassErsterKaputt) { overpassErsterKaputt = false; return antwort("<html>rate limited</html>"); }
    return antwort(OVERPASS_JSON);
  }
  return antwort({ error: "unbekannt" }, { status: 404 });
}
N.setzeFetch(netz);

// ---------------------------------------------------------------- Sprache verstehen
test("zerlege: Typ-Wort, Name, Code und buchstabierte Codes", () => {
  const a = D.zerlege("Friday, zeig mir den Flughafen BER");
  assert.equal(a.profil.id, "flughafen"); assert.equal(a.name, "BER"); assert.equal(a.code, "BER");
  assert.equal(D.zerlege("zeig mir den Flughafen B E R").code, "BER");
  const b = D.zerlege("Köhlbrandbrücke");
  assert.equal(b.profil.id, "bruecke"); assert.equal(b.endung, true);
  assert.equal(D.zerlege("Hauptbahnhof Köln").profil.id, "bahnhof");
});

test("erkenneWunsch: Dossier-Wünsche ja, Friday-eigene Befehle nein", () => {
  for (const ja of ["Friday, zeig mir den Flughafen BER", "erstelle ein Dossier über den Hamburger Hafen", "analysiere Bodensee", "zeig mir den Kölner Dom", "Flughafen BER"]) assert.ok(D.erkenneWunsch(ja), ja);
  for (const nein of ["zeig mir den Weg zum Flughafen", "öffne die Bibliothek", "zeig mir Berlin", "zeig mir das Wetter in Berlin", "Kölner Dom", "öffne die Werkstatt", "zeig mir den Flughafen"]) assert.equal(D.erkenneWunsch(nein), null, nein);
});

test("erkenneTyp: Wikidata vor OSM, Militär wird eingeschränkt", () => {
  assert.equal(T.erkenneTyp({ wdKlassen: ["Q1248784"] }).id, "flughafen");
  assert.equal(T.erkenneTyp({ osmKlasse: "railway", osmTyp: "station" }).id, "bahnhof");
  assert.equal(T.erkenneTyp({ osmKlasse: "highway", osmTyp: "primary", tags: { bridge: "yes" } }).id, "bruecke");
  const m = T.erkenneTyp({ osmKlasse: "landuse", osmTyp: "military" });
  assert.equal(m.eingeschraenkt, true);
  assert.equal(T.erkenneTyp({ osmKlasse: "aeroway", osmTyp: "aerodrome", tags: { military: "airfield" } }).eingeschraenkt, true);
  assert.equal(T.erkenneTyp({ osmKlasse: "foo", osmTyp: "bar" }).id, "allgemein");
  // Nominatim nennt Seen inzwischen „water/lake“ (Bodensee), Buchten „natural/bay“ – beides Landschaft
  assert.equal(T.erkenneTyp({ osmKlasse: "water", osmTyp: "lake" }).id, "landschaft");
});

// ---------------------------------------------------------------- Rechnen
test("geo: Abstand, Linie, Fläche, Punkt-in-Fläche, Ausschnitt", () => {
  const d = G.abstand({ lat: 52.5, lon: 13.4 }, { lat: 48.14, lon: 11.58 });
  assert.ok(d > 500e3 && d < 510e3, `Berlin–München ${d}`);
  assert.ok(Math.abs(G.linienLaenge([[0, 0], [0, 1]]) - 111195) < 200);
  const qkm = G.flaeche({ type: "Polygon", coordinates: [[[0, 0], [0.01, 0], [0.01, 0.01], [0, 0.01], [0, 0]]] });
  assert.ok(Math.abs(qkm - 1.236e6) < 0.02e6, `1×1 km-ish ${qkm}`);
  assert.equal(G.punktInFlaeche([13.5, 52.35], POLY), true);
  assert.equal(G.punktInFlaeche([13.9, 52.9], POLY), false);
  const aus = G.bildAusschnitt(null, 52.36, 13.49);
  assert.ok(aus[2] > aus[0] && aus[3] > aus[1]);
  assert.equal(G.flaecheText(15e6), "15 km²");
});

// ---------------------------------------------------------------- Quellen-Adapter
test("csvZeilen: Anführungszeichen und Kommas im Feld", () => {
  const z = Q.csvZeilen('a,b\n"x, y","sagt ""hi"""\n');
  assert.deepEqual(z, [{ a: "x, y", b: 'sagt "hi"' }]);
});

test("OurAirports: Bahnen in Metern, Belag deutsch, geschlossene Plätze ignoriert", async () => {
  const r = await Q.ourairportsFinde({ code: "BER" });
  assert.equal(r.flughafen.ident, "EDDB");
  assert.equal(r.bahnen.length, 2);
  assert.equal(r.bahnen[0].bezeichnung, "06L/24R");
  assert.equal(Math.round(r.bahnen[0].laengeM), 3600);
  assert.equal(r.bahnen[1].belag, "Beton");
  assert.equal(await Q.ourairportsFinde({ code: "EDXX" }), null);
  const nah = await Q.ourairportsFinde({ lat: 52.36, lon: 13.5 });
  assert.equal(nah.flughafen.iata_code, "BER");
});

test("Wikidata: Fuß → Meter, neueste Fahrgastzahl, keine Personen-Eigenschaften", async () => {
  const w = await Q.wikidataAngaben("Q160556");
  const h = w.angaben.find((a) => a.feld === "hoehe");
  assert.equal(h.wert, "48 m (156 ft)");
  assert.equal(h.einheit, "m");
  const f = w.angaben.find((a) => a.feld === "fahrgaeste");
  assert.equal(f.roh, 25465872); assert.match(f.stand, /2024/);
  assert.ok(!w.angaben.some((a) => /Q999/.test(a.wert)), "P84 (Architekt = Person) wird nie gelesen");
  assert.ok(w.angaben.every((a) => a.quelle === "wikidata" && a.zeit));
  assert.equal(w.angaben.find((a) => a.feld === "land").wert, "Deutschland, Österreich", "mehrere Länder (z. B. Bodensee) alle nennen");
});

test("Wikidata: Personen-Einträge werden abgelehnt", async () => {
  await assert.rejects(Q.wikidataAngaben("Q42"), (e) => e.verboten === true);
  await assert.rejects(Q.wikidataEntitaet("Q1; drop"), /Ungültige/);
});

test("Overpass: Ersatzserver bei HTML-Fehlerseite, Trennmarken ordnen zu, Sicherheits-Tags entfernt, nur innerhalb der Fläche", async () => {
  overpassErsterKaputt = true;
  const profil = T.PROFILE[0];
  const r = await Q.osmMerkmale(profil, { osmTyp: "way", osmId: 4711, lat: 52.36, lon: 13.49, bbox: [13.46, 52.33, 13.54, 52.38], geometrie: POLY, name: "BER" });
  assert.equal(r.server, N.OVERPASS[1], "zweiter Server, weil der erste HTML lieferte");
  assert.equal(r.selbst.ele, "47");
  assert.ok(!("surveillance:type" in r.selbst) && !("phone" in r.selbst), "Überwachungs-/Kontakt-Tags fliegen raus");
  assert.equal(r.merkmale.bahnen.anzahl, 2);
  assert.ok(r.merkmale.bahnen.elemente[0].laengeM > 3000);
  assert.equal(r.merkmale.terminals.anzahl, 1, "Terminal außerhalb des Umrisses zählt nicht");
  assert.equal(r.merkmale.gates.anzahl, 2);
  assert.equal(r.merkmale.hubschrauber.anzahl, 0);
});

// ---------------------------------------------------------------- Bilder
test("Bilder: Katalog mit Jahren und Lizenzen, Adressen nur für bekannte IDs", () => {
  const bbox = [13.4, 52.3, 13.6, 52.4];
  const k = B.bildKatalog(bbox, { heute: new Date("2026-12-04") });
  assert.ok(k.some((b) => b.id === "eox-2016") && k.some((b) => b.id === "eox-2025"));
  assert.ok(k.some((b) => b.id.startsWith("landsat-")));
  assert.ok(k.every((b) => b.lizenz && b.datum && b.aufloesungM > 0));
  assert.match(B.bildAdresse("eox-2020", bbox), /^https:\/\/tiles\.maps\.eox\.at\/.*layers=s2cloudless-2020&/);
  assert.match(B.bildAdresse("modis-2024-07-15", bbox), /gibs\.earthdata\.nasa\.gov/);
  for (const boese of ["eox-2020&x=1", "eox-1999", "../etc", "modis-2024-7-1", "modis-1990-01-01", "esri-2024", "http://evil"]) assert.throws(() => B.bildAdresse(boese, bbox), Error, boese);
  assert.throws(() => B.bildAdresse("eox-2020", [1, 2, "x", 4]), /Ausschnitt/);
});

// ---------------------------------------------------------------- ganzes Dossier
let dossier;
test("erstelle: komplettes Flughafen-Dossier mit Quellen, Tabellen, Abgleich und Bericht", async () => {
  overpassErsterKaputt = false;
  const schritte = [];
  dossier = await D.erstelle("Flughafen BER", { fortschritt: (s) => schritte.push(s.length) });
  assert.ok(schritte.length > 3, "Fortschritt wird gemeldet");
  assert.equal(dossier.typ.id, "flughafen");
  const bt = dossier.tabellen.find((t) => t.id === "bahnen");
  assert.equal(bt.zeilen.length, 2);
  assert.equal(bt.zeilen[0].laenge, "3.600 m");
  assert.notEqual(bt.zeilen[0].osmLaenge, "–", "aus der Karte nachgemessen");
  assert.ok(dossier.angaben.find((a) => a.feld === "bahnen_anzahl" && a.wert === "2"));
  const iata = dossier.angaben.filter((a) => a.feld === "iata");
  assert.equal(iata.length, 1, "doppelte Codes werden zusammengefasst");
  assert.ok(iata[0].bestaetigt?.length >= 1);
  assert.ok(dossier.angaben.every((a) => a.quelle && a.zeit), "jede Angabe hat Quelle und Zeitstempel");
  assert.ok(dossier.angaben.find((a) => a.feld === "flaeche" && a.quelle === "friday"));
  assert.ok(dossier.quellen.find((q) => q.id === "osm" && q.status === "ok"));
  assert.ok(dossier.vergleiche.some((v) => v.thema.startsWith("Höhe") && v.stufe === "gruen"), JSON.stringify(dossier.vergleiche.map((v) => [v.thema, v.stufe])));
  assert.ok(dossier.qualitaet.wert > 40 && dossier.qualitaet.wert <= 100 && dossier.qualitaet.erklaerung);
  assert.ok(dossier.analyse.length >= 3 && dossier.analyse.every((a) => a.saetze.every((s) => s.quellen.length)), "jeder Satz im Bericht hat Quellen");
  assert.ok(dossier.bilder.some((b) => b.id === "foto-commons" && b.lizenz === "CC BY-SA 4.0"));
  assert.match(dossier.sprechtext, /Flughafen/);
  assert.ok(!JSON.stringify(dossier).includes("surveillance"));
  assert.ok(D.liste().some((x) => x.id === dossier.id), "gespeichert");
});

test("fehlende Angaben werden gekennzeichnet, nicht geschätzt", () => {
  const f = A.fehlendeAngaben(["iata", "terminals", "fahrgaeste"], [{ feld: "iata", wert: "BER" }], [], ["osm"]);
  assert.deepEqual(f.map((x) => x.feld).sort(), ["fahrgaeste", "terminals"]);
});

test("Aktualisieren merkt sich Änderungen; Bildvergleich landet im Bericht", async () => {
  const neu = await D.erstelle(dossier.anfrage, { vorher: dossier });
  assert.equal(neu.id, dossier.id);
  assert.equal(neu.verlauf.length, 1);
  const mitVgl = D.bildvergleichMerken(neu.id, { a: "eox-2016", b: "eox-2025", anteil: 12.34, schwelle: 55, art: "bebaut" });
  assert.equal(mitVgl.bildvergleiche.at(-1).anteil, 12.3);
  assert.ok(JSON.stringify(mitVgl.analyse).includes("neu bebaut"));
  assert.throws(() => D.bildvergleichMerken(neu.id, { a: "http://x", b: "eox-2025", anteil: 5 }), /Ungültiger/);
  assert.throws(() => D.bildvergleichMerken(neu.id, { a: "eox-2016", b: "eox-2025", anteil: 500 }), /Ungültiger/);
});

test("Export: Markdown, HTML (escaped), GeoJSON, JSON-Kopie", () => {
  const d = D.lade(dossier.id);
  const md = X.alsMarkdown(d);
  assert.match(md, /^# /); assert.match(md, /Quellen/);
  const html = X.alsHtml({ ...d, name: "<script>x</script>" });
  assert.ok(!html.includes("<script>x</script>"));
  const gj = X.alsGeoJson(d);
  assert.equal(gj.type, "FeatureCollection"); assert.ok(gj.features.length >= 2);
  const o = X.oeffentlich(d);
  assert.notEqual(o, d); assert.deepEqual(o, d);
});

test("Sprachbefehl: Schnellbefehl startet Dossier und zeigt den Ort im Globus (v5.9.0)", async () => {
  const r = await D.quickCommand("Friday, zeig mir den Flughafen BER", { warteMs: 5000 });
  assert.ok(r.actions.includes("weltgeschehen"));
  assert.ok(r.actions.some((x) => x.startsWith("fokus:ort:")));
  assert.match(r.answer, /^Okay Boss/);
  assert.equal(await D.quickCommand("wie spät ist es"), null);
});

test("Personen-Wunsch über Wikidata endet mit Ablehnung, nicht mit Dossier", async () => {
  N.setzeFetch(async (url, opt) => {
    const u = String(url);
    if (u.includes("nominatim")) return antwort([]);
    if (u.includes("wbsearchentities")) return antwort({ search: [{ id: "Q42" }] });
    return netz(url, opt);
  });
  try { await assert.rejects(D.erstelle("Dossier über Eine Person"), (e) => e.verboten === true); }
  finally { N.setzeFetch(netz); }
});

test.after(() => { N.setzeFetch(null); });

test("v9.5.0: Dossier von heute wird sofort wiederverwendet (kein neues Suchen)", async () => {
  const D = await import("./dossier.js");
  const w = D.zerlege("Area 51");
  const jetzt = new Date().toISOString();
  D.speichere({ id: "test-area-51", version: 1, name: "Area 51", anfrage: w.anfrage, typ: { id: "allgemein" }, erstellt: jetzt, aktualisiert: jetzt, ort: { lat: 37.235, lon: -115.8111 }, sprechtext: "Testplatz in Nevada." });
  const j = D.starteJob("Area 51", { sprechen: true });
  assert.equal(j.status, "fertig");
  assert.equal(j.dossierId, "test-area-51");
  assert.equal((await j.promise).name, "Area 51");
  D.loesche("test-area-51");
});

test("v11.9.3: „zeige mir IKEA Lichtenberg im Lage Zentrum“", () => {
  assert.equal(D.zerlege("zeige mir IKEA Lichtenberg im Lage Zentrum").anfrage, "IKEA Lichtenberg");
  assert.equal(D.zerlege("Suche den Alexanderplatz").anfrage, "Alexanderplatz");
});

test("v11.9.4: „Zeige mir IKEA Berlin Lichtenberg“ ist ein Ort", () => {
  assert.equal(D.erkenneWunsch("Zeige mir IKEA Berlin Lichtenberg")?.anfrage, "IKEA Berlin Lichtenberg");
  assert.equal(D.erkenneWunsch("zeig mir ikea lichtenberg")?.anfrage, "ikea lichtenberg");
  assert.equal(D.erkenneWunsch("zeig mir IKEA Lichtenberg im Lage Zentrum")?.anfrage, "IKEA Lichtenberg");
  assert.equal(D.erkenneWunsch("zeig mir die Öffnungszeiten von IKEA Lichtenberg"), null);
  assert.equal(D.erkenneWunsch("zeig mir Aldi"), null);
});
