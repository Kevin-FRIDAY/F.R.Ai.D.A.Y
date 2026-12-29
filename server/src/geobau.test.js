// Tests für den Geo-Bau (v10.3.0): Verstehen, Lage-Analyse aus OpenStreetMap-Daten, Bemessung, Bauplan, Skizze.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

process.env.FRIDAY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "friday-geobau-test-"));
const netz = await import("./dossier/netz.js");
const G = await import("./geobau.js");
G.setzeStandortPruefung(false); // v16.0.0: eigene Tests in standortpruefung.test.js (hier keine echten GBIF/SoilGrids-Abrufe)

const LAT = 52.5, LON = 13.4;
const ky = 110540, kx = 111320 * Math.cos(LAT * Math.PI / 180);
const ll = (x, y) => ({ lat: LAT + y / ky, lon: LON + x / kx });

// Spree: fließt von West nach Ost, 60 m breit, Klasse IV. Kevin schaut 10 m neben die Flussmitte.
function flussDaten() {
  const linie = [-600, -300, 0, 300, 600].map((x) => ll(x, 0));
  const ufer = [ll(-600, 30), ll(600, 30), ll(600, -30), ll(-600, -30), ll(-600, 30)];
  return { elements: [
    { type: "way", id: 1, tags: { waterway: "river", name: "Spree", CEMT: "IV", boat: "yes" }, geometry: linie },
    { type: "relation", id: 2, tags: { natural: "water", water: "river" }, members: [{ type: "way", role: "outer", geometry: ufer }] },
    { type: "way", id: 3, tags: { bridge: "yes", highway: "secondary", name: "Oberbaumbrücke" }, geometry: [ll(250, -40), ll(250, 40)] },
    { type: "way", id: 4, tags: { highway: "residential", name: "Uferstraße" }, geometry: [ll(-200, 45), ll(200, 45)] },
  ] };
}
// IKEA-Parkplatz: Parkplatz 120 × 80 m um die Kartenmitte, IKEA-Haus 150 m nördlich.
function ikeaDaten() {
  const rect = (cx, cy, w, h) => [ll(cx - w / 2, cy - h / 2), ll(cx + w / 2, cy - h / 2), ll(cx + w / 2, cy + h / 2), ll(cx - w / 2, cy + h / 2), ll(cx - w / 2, cy - h / 2)];
  return { elements: [
    { type: "way", id: 10, tags: { amenity: "parking", name: "IKEA Parkplatz" }, geometry: rect(0, 0, 120, 80) },
    { type: "way", id: 11, tags: { building: "retail", shop: "furniture", name: "IKEA Berlin-Lichtenberg", height: "20" }, geometry: rect(0, 150, 160, 110) },
    { type: "way", id: 12, tags: { building: "apartments", "building:levels": "6" }, geometry: rect(160, -40, 30, 20) },
  ] };
}

let daten = flussDaten();
function fakeFetch(url, opt = {}) {
  const ok = (obj) => Promise.resolve({ ok: true, status: 200, headers: { get: () => null }, text: async () => JSON.stringify(obj), arrayBuffer: async () => Buffer.from(JSON.stringify(obj)) });
  if (/interpreter/.test(url)) return ok(daten);
  if (/open-meteo/.test(url)) { const n = new URL(url).searchParams.get("latitude").split(",").length; return ok({ elevation: [32, 35.4, 34.1].slice(0, n) }); }
  if (/photon.*reverse/.test(url)) return ok({ features: [{ properties: { street: "Mühlenstraße", district: "Friedrichshain", city: "Berlin" } }] });
  if (/pegelonline/.test(url)) return ok([{ uuid: "u1", longname: "BERLIN-MÜHLENDAMM UP", latitude: LAT + 0.01, longitude: LON, water: { longname: "SPREE-ODER-WASSERSTRASSE" }, timeseries: [{ shortname: "W", unit: "cm", currentMeasurement: { value: 312 }, characteristicValues: [{ shortname: "MW", value: 300 }, { shortname: "HSW", value: 420 }] }] }]);
  void opt;
  return Promise.reject(new Error("unbekannt " + url));
}
netz.setzeFetch(fakeFetch);

async function warte(id) {
  for (let i = 0; i < 200; i++) { const j = G.holeJob(id); if (j.status !== "laeuft") return j; await new Promise((r) => setTimeout(r, 10)); }
  throw new Error("Zeit");
}

test("verstehen: Brücke hier, mit Ort, Hochhaus, Abriss – und was NICHT abgefangen wird", () => {
  assert.equal(G.erkenne("Friday, bau mir hier eine Brücke").art, "bruecke");
  assert.equal(G.erkenne("bau mir eine Fußgängerbrücke hierhin").nutzung, "fuss");
  assert.equal(G.erkenne("plane hier eine Eisenbahnbrücke").nutzung, "bahn");
  assert.equal(G.erkenne("bau hier eine Hängebrücke").typ, "haengebruecke");
  const m = G.erkenne("bau mir eine Brücke über die Spree in Berlin");
  assert.equal(m.flussName, "spree"); assert.equal(m.ortText, "berlin");
  const h = G.erkenne("reiß das IKEA weg und bau mir hier ein Hochhaus mit 30 Etagen");
  assert.equal(h.art, "hochhaus"); assert.equal(h.etagen, 30); assert.equal(h.abriss, true); assert.equal(h.abrissName, "ikea");
  assert.equal(G.erkenne("bau hier ein Bürohochhaus, 150 Meter hoch").hoehe, 150);
  assert.equal(G.erkenne("reiß das weg", { karteOffen: true }).art, "abriss");
  assert.equal(G.erkenne("reiß das weg"), null);
  // ohne Karte/Ort: bleibt bei der Werkstatt
  assert.equal(G.erkenne("bau mir eine Brücke"), null);
  assert.equal(G.erkenne("bau mir eine Hängebrücke mit 300 m Spannweite"), null);
  assert.equal(G.erkenne("bau mir ein Haus"), null);
  assert.equal(G.erkenne("bau mir ein Motorrad mit Gabelbrücke hier"), null);
  // mit offener Karte reicht „bau mir eine Brücke“
  assert.equal(G.erkenne("bau mir eine Brücke", { karteOffen: true }).art, "bruecke");
});

// Schmaler See (Retsee): 70 m breit von West nach Ost, 600 m lang Nord–Süd, keine Hauptstraße.
function seeDaten() {
  const ring = [ll(-35, -300), ll(35, -300), ll(35, 300), ll(-35, 300), ll(-35, -300)];
  return { elements: [
    { type: "way", id: 20, tags: { natural: "water", water: "lake", name: "Retsee" }, geometry: ring },
    { type: "way", id: 21, tags: { highway: "residential", name: "Am See" }, geometry: [ll(80, -100), ll(80, 100)] },
  ] };
}

test("See: schmalste Stelle am Pin, Fußbrücke, Google-Maps-Stelle ohne 3D-Karte", async () => {
  const lage = G.brueckenLage(seeDaten(), ll(5, 20).lat, ll(5, 20).lon);
  assert.equal(lage.gewaesser.typ, "lake"); assert.equal(lage.gewaesser.name, "Retsee");
  assert.ok(Math.abs(lage.gewaesser.breite - 70) < 3, `Breite ${lage.gewaesser.breite}`);
  assert.ok(Math.abs(lage.achse - 90) < 6 || Math.abs(lage.achse - 270) < 6, `Achse ${lage.achse}`);
  assert.equal(G.schifffahrt({}, "lake").klasse, null);
  // „bau mir auf dem Punkt eine Brücke“, keine 3D-Karte, in Safari ist Google Maps mit Pin offen
  G.merkeKarte(null);
  daten = seeDaten();
  const p = ll(5, 20);
  const r = await G.quickCommand("Friday, bau mir auf dem Punkt eine Brücke", { macOrt: async () => ({ lat: p.lat, lon: p.lon, genau: true, name: "Retsee", quelle: "Google Maps (Safari)" }) });
  assert.match(r.answer, /Google Maps: Retsee/);
  // v11.9.3: Tab ohne Pin – Friday sagt ehrlich, dass sie die Kartenmitte nimmt
  const r0 = await G.quickCommand("bau mir auf dem Punkt eine Brücke", { macOrt: async () => ({ lat: p.lat, lon: p.lon, genau: false, name: "", quelle: "Google Maps (Safari)" }) });
  assert.match(r0.answer, /keinen Pin, darum nehme ich die Mitte der Karte/);
  await warte(Number(r0.actions[1].slice(7)));
  const j = await warte(Number(r.actions[1].slice(7)));
  assert.equal(j.status, "fertig", j.fehler);
  assert.equal(j.ergebnis.werte.nutzung, "fuss");
  assert.match(j.ergebnis.sprechen, /Retsee ist hier 70 Meter breit/);
  assert.match(j.ergebnis.sprechen, /Ruder-, Tret- und Paddelboote/);
  // Straßenbrücke ausdrücklich gewünscht
  const r2 = await G.quickCommand("bau hier eine Straßenbrücke", { karte: p });
  const j2 = await warte(Number(r2.actions[1].slice(7)));
  assert.equal(j2.ergebnis.werte.nutzung, "strasse");
  // Koordinaten im Satz
  const r3 = await G.quickCommand(`bau mir eine Brücke bei ${p.lat.toFixed(6)}, ${p.lon.toFixed(6)}`, { macOrt: async () => null });
  assert.match(r3.answer, /Koordinaten/);
  await warte(Number(r3.actions[1].slice(7)));
  // angetippte Stelle im Weltgeschehen (Lagezentrum)
  const r4 = await G.quickCommand("bau mir hier eine Brücke", { tipp: { lat: p.lat, lon: p.lon, t: Date.now() }, macOrt: async () => null });
  assert.match(r4.answer, /Weltgeschehen angetippt/);
  await warte(Number(r4.actions[1].slice(7)));
  // ohne Pin, ohne Ort und ohne frische Karte bleibt „bau mir eine Brücke“ bei der Werkstatt
  G.merkeKarte(null);
  assert.equal(await G.quickCommand("bau mir eine Brücke", { macOrt: async () => null, tipp: null }), null);
});

test("Schifffahrt: Klassen aus OpenStreetMap", () => {
  assert.equal(G.schifffahrt({ CEMT: "Vb" }, "river").h, 5.25);
  assert.equal(G.schifffahrt({ CEMT: "VIb" }, "river").klasse, "VIb");
  assert.equal(G.schifffahrt({}, "stream").klasse, null);
});

test("Brücke: Lage aus OSM – Breite an der Uferlinie, Achse quer zum Fluss", () => {
  const p = ll(15, 10);
  const lage = G.brueckenLage(flussDaten(), p.lat, p.lon);
  assert.equal(lage.gewaesser.name, "Spree");
  assert.ok(Math.abs(lage.gewaesser.breite - 60) < 1.5, `Breite ${lage.gewaesser.breite}`);
  assert.ok(Math.abs(lage.achse - 0) < 6 || Math.abs(lage.achse - 180) < 6, `Achse ${lage.achse}`); // Fluss O–W → Brücke N–S
  assert.ok(Math.abs(lage.mitte.lat - LAT) < 0.00005, "Brückenmitte liegt in der Flussmitte");
  assert.equal(lage.bruecken[0].name, "Oberbaumbrücke");
});

test("Brücke bemessen: Spannweite, Durchfahrt über HSW, Rampen, Traglast", () => {
  const b = G.bemesseBruecke({ breiteWasser: 60, uferHoehe: [3, 3], schiff: G.schifffahrt({ CEMT: "IV" }, "river"), pegelInfo: { name: "Test", MW: 300, HSW: 420 } });
  assert.equal(b.typ, "bogenbruecke");
  assert.ok(b.spannweite >= 70 && b.spannweite <= 80);
  assert.equal(b.durchfahrt, 5.25);
  assert.equal(b.hwReserve, 1.2);
  assert.ok(Math.abs(b.deck - (1.2 + 5.25 + 1.5)) < 0.01);
  assert.equal(b.rampen[0], Math.round((b.deck - 3) / 0.04));
  assert.ok(b.verkehr > 300 && b.lkw > 5, `Verkehr ${b.verkehr}`);
  assert.ok(b.gesamt > b.ueberbau && b.ueberbau > 500);
  assert.equal(G.waehleTyp(30, "strasse"), "balkenbruecke");
  assert.equal(G.waehleTyp(300, "strasse"), "schraegseilbruecke");
  assert.equal(G.waehleTyp(900, "strasse"), "haengebruecke");
});

test("Brücke komplett: Auftrag, Bauplan mit Gelände-Teilen, Skizze, Ansage", async () => {
  daten = flussDaten();
  const r = await G.quickCommand("Friday, bau mir hier eine Brücke", { karte: ll(15, 10) });
  assert.match(r.actions[1], /^geobau:\d+$/);
  const j = await warte(Number(r.actions[1].slice(7)));
  assert.equal(j.status, "fertig", j.fehler);
  const e = j.ergebnis;
  assert.equal(e.art, "bruecke");
  assert.equal(e.lage.pegel.name, "Berlin-Mühlendamm Up");
  assert.deepEqual(e.lage.uferHoehe, [3.4, 2.1]);
  assert.match(e.sprechen, /Spree ist hier 60 Meter breit/);
  assert.match(e.sprechen, /Klasse IV/);
  assert.doesNotMatch(e.sprechen + JSON.stringify(e.plan), /nur ein Entwurf|keine Statik/i);
  const teile = e.plan.schritte.flatMap((s) => s.teile);
  assert.ok(teile.some((t) => t.umgebung) && teile.some((t) => !t.umgebung));
  assert.ok(teile.some((t) => /Rampe/.test(t.name)));
  assert.match(e.skizze, /^<svg/); assert.match(e.skizze, /Durchfahrt/);
  // v10.4.0: Raster-Ansage, Lager und Bolzen
  assert.match(e.ansage.start, /Raster/); assert.match(e.ansage.ende, /Fahrspuren/); assert.match(e.ansage.ende, /Ankerbolzen M30/);
  const lb = e.statik.find((g) => g.titel === "Lager und Bolzen");
  assert.ok(lb && lb.werte.druckProzent > 0 && lb.werte.druckProzent <= 100, JSON.stringify(lb?.werte));
  assert.ok(lb.werte.bolzenProzent <= 100);
  assert.ok(e.plan.schritte.every((st) => typeof st.sagen === "string"));
  assert.ok(e.karte.achse >= 0 && e.karte.achse < 360);
});

test("Ohne Fluss: ehrliche Meldung", async () => {
  daten = { elements: [] };
  const r = await G.quickCommand("bau mir hier eine Brücke", { karte: ll(0, 0) });
  const j = await warte(Number(r.actions[1].slice(7)));
  assert.equal(j.status, "fehler");
  assert.match(j.fehler, /keinen Fluss/);
});

test("Hochhaus auf dem IKEA-Parkplatz, IKEA wird abgerissen", async () => {
  daten = ikeaDaten();
  const r = await G.quickCommand("Reiß das IKEA weg und bau mir hier ein Hochhaus mit 30 Etagen", { karte: ll(5, -5) });
  const j = await warte(Number(r.actions[1].slice(7)));
  assert.equal(j.status, "fertig", j.fehler);
  const e = j.ergebnis;
  assert.equal(e.art, "hochhaus");
  assert.equal(e.lage.grund.art, "parkplatz");
  assert.equal(e.karte.abriss[0].id, 11);
  assert.ok(e.karte.abriss[0].polygon.length >= 4);
  assert.equal(e.werte.etagen, 30);
  assert.ok(e.werte.hoehe > 100 && e.werte.hoehe < 115, `Höhe ${e.werte.hoehe}`);
  assert.ok(e.werte.wohnungen > 100);
  assert.ok(e.werte.schutt > 1000);
  assert.match(e.sprechen, /IKEA Berlin-Lichtenberg ist weg/);
  assert.match(e.skizze, /Abriss/);
  // Achse folgt der langen Seite des Parkplatzes (Ost–West)
  assert.ok(Math.abs(e.karte.achse - 90) < 3 || Math.abs(e.karte.achse - 270) < 3, `Achse ${e.karte.achse}`);
});

test("Nur abreißen", async () => {
  daten = ikeaDaten();
  const r = await G.quickCommand("reiß das weg", { karte: ll(0, 150) });
  const j = await warte(Number(r.actions[1].slice(7)));
  assert.equal(j.ergebnis.art, "abriss");
  assert.equal(j.ergebnis.karte.abriss[0].id, 11);
  assert.match(j.ergebnis.sprechen, /Bauschutt/);
});

test("Ohne Karte und ohne Ort: Hinweis auf die 3D-Karte; Bau-Planer öffnen", async () => {
  G.merkeKarte(null);
  const r = await G.quickCommand("bau mir hier ein Hochhaus");
  // letzter Kartenblick aus den Tests davor ist frisch → baut dort; ohne Blick gäbe es den Hinweis
  assert.ok(r.actions.includes("welt3d"));
  const p = await G.quickCommand("öffne den Bauplaner");
  assert.deepEqual(p.actions, ["welt3d", "geobau_planer"]);
});

// Tal ohne Wasser: V-Tal quer zur Ost-West-Richtung (Hänge steigen nach Ost und West), 60 m tief
test("Talbrücke: kein Wasser, aber ein Tal – Profil, Brücke, Pfeiler auf dem Hang", async () => {
  const profile = [0, 22.5, 45, 67.5, 90, 112.5, 135, 157.5].map((achse) => {
    const d = Array.from({ length: 49 }, (_, i) => (i - 24) * 25);
    const ost = Math.abs(Math.sin(achse * Math.PI / 180));
    return { achse, d, z: d.map((x) => 100 + Math.min(80, Math.abs(x * ost) * 0.35)) };
  });
  const t = G.talAuswerten(profile);
  assert.ok(t, "Tal erkannt");
  assert.ok(Math.abs(t.achse - 90) < 1 || Math.abs(t.achse - 270) < 1, `Achse ${t.achse}`);
  assert.ok(t.tiefe >= 15 && t.laenge <= 900, JSON.stringify({ tiefe: t.tiefe, laenge: t.laenge }));
  const b = G.bemesseTal(t, { nutzung: "strasse" });
  assert.equal(b.typ, "talbruecke"); assert.ok(b.felder >= 2 && b.pfeilerMax > 20);
  const plan = G.planTal(t, b);
  const teile = plan.schritte.flatMap((s) => s.teile);
  assert.ok(teile.some((p) => p.name === "Pfeiler") && teile.some((p) => p.name === "Hohlkasten") && teile.some((p) => /Geländer/.test(p.name)));
  assert.ok(plan.statik.some((g) => g.titel === "Lager und Bolzen"));
  // flaches Land: kein Tal
  const flach = profile.map((p) => ({ ...p, z: p.d.map(() => 50) }));
  assert.equal(G.talAuswerten(flach), null);
});

// v10.6.0: Bach in den Highlands, 4 m breit, keine Straße weit und breit (Kevins Foto „Allt na Gualainn“)
test("Bach ohne Straße: Vergleich der Brückenarten, kleiner Steg auf Uferhöhe, keine Autos, Flügelwände unter der Kappe", async () => {
  daten = { elements: [{ type: "way", id: 40, tags: { waterway: "stream", name: "Allt na Gualainn", width: "4" }, geometry: [-300, 0, 300].map((y) => ll(0, y)) }] };
  G.merkeKarte(null);
  const r = await G.quickCommand("bau mir hier eine Brücke", { karte: ll(1, 0) });
  const j = await warte(Number(r.actions[1].slice(7)));
  assert.equal(j.status, "fertig", j.fehler);
  const b = j.ergebnis.werte;
  assert.equal(b.nutzung, "fuss");
  assert.equal(b.typ, "rahmenbruecke"); // v11.5.1: kurz = Rahmen ohne Lager
  assert.ok(b.breite <= 4, `Breite ${b.breite}`);
  assert.ok(Math.max(...b.rampen) <= 20, `Rampen ${b.rampen}`);
  // Vergleich im Fenster und in der Ansage
  const v = j.ergebnis.statik.find((g) => g.titel === "Vergleich der Brückenarten");
  assert.ok(v && v.zeilen.length === 7 && v.zeilen[0].label.startsWith("✓"));
  assert.match(j.ergebnis.ansage.start, /7 Brückenarten verglichen/);
  assert.match(j.ergebnis.ansage.start, /am sichersten/i);
  assert.match(j.ergebnis.ansage.ende, /Warum diese Brücke/);
  const teile = j.ergebnis.plan.schritte.flatMap((s) => s.teile);
  assert.ok(!teile.some((p) => /^(Pkw|Lkw|Auto |Lichtmast|Pollerleuchte)/.test(p.name)), "keine Autos/Masten in der Wildnis");
  for (const f of teile.filter((p) => /^Flügelwand/.test(p.name))) assert.ok(f.pos[1] + f.groesse[1] / 2 <= b.deck, `Flügelwand ragt raus: ${f.pos[1] + f.groesse[1] / 2} > ${b.deck}`);
  assert.ok(j.ergebnis.karte.radius <= 120, `Kamera ${j.ergebnis.karte.radius}`);
});

test("Vergleich: große Spannweite – Balken fällt raus, Bogen/Schrägseil gewinnt", () => {
  const v = G.vergleicheBruecken({ L: 180, nutzung: "strasse", schiff: { klasse: "Vb" } });
  assert.ok(!v.arten.find((a) => a.typ === "balkenbruecke").machbar);
  assert.ok(["bogenbruecke", "schraegseilbruecke"].includes(v.beste));
  assert.ok(v.warum.some((w) => /Schiffsanprall/.test(w)));
});

test("Holzbrücke: auf Wunsch, nur für Fußgänger, Holzträger im Plan", () => {
  const w = G.erkenne("bau mir hier eine Holzbrücke");
  assert.equal(w.typ, "holzbruecke"); assert.equal(w.nutzung, "fuss");
  const b = G.bemesseBruecke({ breiteWasser: 6, uferHoehe: [2, 2], schiff: { h: 1 }, nutzung: "fuss", typWunsch: "holzbruecke" });
  assert.equal(b.typ, "holzbruecke");
  assert.ok(b.ueberbau < 60 && b.gesamt < 400, `Gewicht ${b.ueberbau} / ${b.gesamt}`);
  // Straßenbrücke aus Holz gibt es hier nicht
  assert.notEqual(G.bemesseBruecke({ breiteWasser: 6, schiff: { h: 1 }, nutzung: "strasse", typWunsch: "holzbruecke" }).typ, "holzbruecke");
});

test("„Ich habe Google offen und einen Marker gesetzt“: Google-Pin schlägt die Mitte der 3D-Karte", async () => {
  daten = flussDaten();
  const pin = ll(10, 0), mitte3d = ll(400, 400);
  let vorne = 0;
  const r = await G.quickCommand("ich habe google offen und ein marker gesetzt baue mir hier eine brücke", { karte: mitte3d, nachVorne: async () => { vorne++; return true; }, macOrt: async () => ({ lat: pin.lat, lon: pin.lon, genau: true, name: "Spree", quelle: "Google Maps (Safari)" }) });
  assert.match(r.answer, /Google Maps: Spree/);
  assert.equal(vorne, 1, "Friday-Tab wieder nach vorne");
  const j = await warte(Number(r.actions[1].slice(7)));
  assert.ok(Math.abs(j.ort.lat - pin.lat) < 1e-6 && Math.abs(j.ort.lon - pin.lon) < 1e-6);
  assert.equal(G.erkenne("bau mir eine brücke am marker").art, "bruecke");
});

test("Abwechslung: je nach Spannweite eine andere Brücke, Rahmen ohne Lager", () => {
  const typ = (breite, nutzung = "strasse", schiff = { h: 1 }) => G.bemesseBruecke({ breiteWasser: breite, uferHoehe: [3, 3], schiff, nutzung, typWunsch: G.vergleicheBruecken({ L: G.bemesseBruecke({ breiteWasser: breite, schiff, nutzung }).spannweite, nutzung, schiff }).beste }).typ;
  assert.equal(typ(8), "rahmenbruecke");
  assert.equal(typ(30), "balkenbruecke");
  assert.equal(typ(90, "strasse", { h: 5.25, klasse: "IV" }), "bogenbruecke");
  assert.equal(typ(400, "strasse", { h: 7, klasse: "Vb" }), "schraegseilbruecke");
  const b = G.bemesseBruecke({ breiteWasser: 8, uferHoehe: [3, 3], schiff: { h: 1 }, typWunsch: "rahmenbruecke" });
  const plan = G.planBruecke({ gewaesser: { breite: 8, name: "Bach" }, schiff: {}, strassen: [] }, b);
  const teile = plan.schritte.flatMap((s) => s.teile);
  assert.ok(teile.some((p) => p.name === "Rahmenriegel") && teile.some((p) => /^Rahmenwand/.test(p.name)));
  assert.ok(!teile.some((p) => /Kalottenlager|Lagersockel/.test(p.name)), "Rahmen hat keine Lager");
  assert.ok(plan.statik.some((g) => g.titel === "Rahmenecke und Gründung"));
  assert.equal(G.erkenne("bau hier eine rahmenbrücke").typ, "rahmenbruecke");
});

test("„Ich habe einen Punkt gesetzt, bau mir dort eine Brücke“: Google-Pin, Tab zurück; ohne Pin eine klare Antwort", async () => {
  daten = flussDaten();
  const pin = ll(10, 0);
  let vorne = 0;
  const r = await G.quickCommand("Friday ich habe einen Punkt gesetzt, bau mir dort eine Brücke", { karte: ll(400, 400), nachVorne: async () => { vorne++; return true; }, macOrt: async () => ({ lat: pin.lat, lon: pin.lon, genau: true, name: "", quelle: "Google Maps (Safari)" }) });
  assert.match(r.answer, /Google Maps/);
  const j = await warte(Number(r.actions[1].slice(7)));
  assert.ok(Math.abs(j.ort.lat - pin.lat) < 1e-6);
  assert.equal(vorne, 1);
  // Mac erreichbar, aber kein Marker gefunden → sagt, woran es liegt (statt „Wo genau?“)
  G.merkeKarte(null);
  const r2 = await G.quickCommand("ich habe einen punkt in google maps gesetzt bau mir dort eine brücke", { tipp: null, macOrt: async () => null, agentOnline: () => true });
  assert.match(r2.answer, /keinen Google-Maps-Tab mit einem Marker/);
  const r3 = await G.quickCommand("ich habe einen punkt gesetzt bau mir dort eine brücke", { tipp: null, macOrt: async () => null, agentOnline: () => false });
  assert.match(r3.answer, /nicht an deinen Mac/);
});

test("v11.9.4: Mehrfamilienhaus mit Zahlwort, „Reißt es IKEA da weg“", () => {
  const a = G.erkenne("So und jetze bauen wir momentan Mehrfamilienhaus sind mit zehn Etagen", { karteOffen: true });
  assert.equal(a.art, "hochhaus"); assert.equal(a.etagen, 10);
  assert.equal(G.erkenne("bau mir da ein Mehrfamilienhaus").etagen, 5);
  assert.equal(G.erkenne("bau mir ein Mehrfamilienhaus"), null); // ohne Ort und ohne Karte: Haus-Werkstatt
  assert.equal(G.erkenne("Reißt es IKEA da weg", { karteOffen: true }).abrissName, "ikea");
});

test("v11.9.4: „bau mir da ein Mehrfamilienhaus mit zehn Etagen“ in der offenen 3D-Welt", async () => {
  daten = ikeaDaten();
  const r = await G.quickCommand("bau mir da ein Mehrfamilienhaus mit zehn Etagen", { karte: ll(5, -5) });
  const j = await warte(Number(r.actions[1].slice(7)));
  assert.equal(j.status, "fertig", j.fehler);
  assert.equal(j.ergebnis.werte.etagen, 10);
  assert.match(j.ergebnis.sprechen, /Hochhaus mit 10 Etagen|Mehrfamilienhaus mit 10 Etagen/);
  const k = await G.quickCommand("bau mir da ein Mehrfamilienhaus", { karte: ll(5, -5) });
  const jk = await warte(Number(k.actions[1].slice(7)));
  assert.match(jk.ergebnis.sprechen, /Mehrfamilienhaus mit 5 Etagen/);
});

// v12.9.0 Kevins Video „Jarvis hat Bauingenieure ersetzt“: tiefes Tal mit Fluss unten (Lennetal) → Bogen-Talbrücke mit Planmappe
test("Bogen-Talbrücke über ein tiefes Tal: Bogen, Pfeiler einzeln, Gründung, Planmappe, Bauherrenmodus, Mappe speichern", async () => {
  const T = await import("./talbogen.js");
  const archiv = fs.mkdtempSync(path.join(os.tmpdir(), "friday-archiv-test-"));
  process.env.FRIDAY_ARCHIV_DIR = archiv;
  const z = (lat, lon) => { const x = (lon - LON) * kx; return 245 + 230 * Math.min(1, Math.pow(Math.abs(x + 30) / 520, 1.5)); };
  netz.setzeFetch((url, opt) => {
    if (/open-meteo/.test(url)) {
      const u = new URL(url), la = u.searchParams.get("latitude").split(",").map(Number), lo = u.searchParams.get("longitude").split(",").map(Number);
      return Promise.resolve({ ok: true, status: 200, headers: { get: () => null }, text: async () => JSON.stringify({ elevation: la.map((a, i) => z(a, lo[i])) }) });
    }
    return fakeFetch(url, opt);
  });
  daten = { elements: [{ type: "way", id: 90, tags: { waterway: "river", name: "Lenne" }, geometry: [-600, 0, 600].map((y) => ll(-30, y)) },
    { type: "way", id: 91, tags: { highway: "primary", name: "B236" }, geometry: [-600, 0, 600].map((y) => ll(-20, y)) }] };
  G.merkeKarte(null);
  try {
    const r = await G.quickCommand("Friday, plane hier eine Brücke", { karte: { lat: LAT, lon: LON - 30 / kx } });
    const id = Number(r.actions.find((a) => /^geobau:/.test(a)).slice(7));
    const j = await warte(id);
    assert.equal(j.status, "fertig", j.fehler);
    const e = j.ergebnis;
    assert.ok(e.bogenTal, "Bogen-Talbrücke");
    assert.match(e.titel, /Lenne/);
    assert.ok(e.werte.bogen.l > 150 && e.werte.bogen.l <= 450, `Bogen ${e.werte.bogen.l}`);
    assert.ok(e.werte.bogen.ausnutzung > 30 && e.werte.bogen.ausnutzung <= 75, `Ausnutzung ${e.werte.bogen.ausnutzung}`);
    assert.equal(e.blaetter.length, 5);
    for (const b of e.blaetter) assert.match(b.svg, /^<svg[\s\S]*<\/svg>$/);
    assert.ok(e.statik.some((g) => g.titel === "Pfeiler einzeln") && e.statik.some((g) => g.titel === "Gründung"));
    const pf = e.statik.find((g) => g.titel === "Pfeiler einzeln").zeilen;
    assert.ok(new Set(pf.map((z2) => z2.wert.split(" ")[0])).size > pf.length / 2, "Pfeiler sind verschieden hoch");
    assert.match(e.ansage.plan[1].sagen, /Bogen.*Meganewton.*Prozent/);
    assert.match(e.ansage.plan[2].sagen, /Rammen geht im Fels nicht/);
    assert.match(e.ansage.ende, /Straßenbauamt/);
    const teile = e.plan.schritte.flatMap((s) => s.teile);
    assert.ok(teile.some((p) => p.name === "Bogen West" && p.form === "profil") && teile.some((p) => /^Bohrpfahl/.test(p.name) && p.unterirdisch));
    assert.ok(e.plan.schritte.some((s) => /Takt/.test(s.status)));
    // Bauherrenmodus und Planmappe per Sprache
    assert.deepEqual((await G.quickCommand("Bauherrenmodus")).actions, ["geobau_bauherr"]);
    assert.deepEqual((await G.quickCommand("zeig mir die Planmappe")).actions, ["geobau_plaene"]);
    assert.deepEqual((await G.quickCommand("zeig mir die Brücke von unten")).actions, ["geobau_bauherr"]);
    // „Ja“ auf die Frage nach dem Straßenbauamt → Mappe im Archiv
    const ja = await G.quickCommand("ja");
    assert.match(ja.answer, /Planmappe mit 5 Blättern/);
    const ordner = fs.readdirSync(path.join(archiv, "Bauplaene"));
    assert.equal(ordner.length, 1);
    const dateien = fs.readdirSync(path.join(archiv, "Bauplaene", ordner[0]));
    assert.equal(dateien.filter((d) => d.endsWith(".svg")).length, 5);
    assert.ok(dateien.includes("Anschreiben Straßenbauamt.txt"));
    assert.equal(await G.quickCommand("ja"), null, "zweites Ja wird nicht mehr abgefangen");
    // Reine Rechnung: flaches Tal → kein Bogen
    assert.equal(T.bogenSuchen({ deckZ: 60, zmin: 40, profil: [{ x: -100, z: 60 }, { x: 0, z: 40 }, { x: 100, z: 60 }] }), null);
  } finally { netz.setzeFetch(fakeFetch); delete process.env.FRIDAY_ARCHIV_DIR; }
});

test("v12.9.0: „bau mir hier eine Talbrücke“ wird verstanden", () => {
  const w = G.erkenne("bau mir hier eine Talbrücke");
  assert.equal(w.art, "bruecke"); assert.equal(w.typ, "talbruecke");
});

test("v17.7.0 Feinteile an der ganzen Brücke: Fußplatten, Mast-Anker, Fallrohre, Lager-Bolzen", () => {
  const b = G.bemesseBruecke({ breiteWasser: 28, uferHoehe: [3, 3], schiff: { h: 4 }, nutzung: "strasse" });
  const plan = G.planBruecke({ gewaesser: { breite: 28, name: "Spree" }, schiff: {}, strassen: [{}] }, b);
  const teile = plan.schritte.flatMap((s) => s.teile || []);
  const n = (re) => teile.filter((p) => re.test(p.name)).length;
  assert.equal(n(/^Geländer Fußplatte$/), n(/^Geländerpfosten$/));
  assert.equal(n(/^Ankerschraube M16$/), 2 * n(/^Geländerpfosten$/));
  assert.ok(n(/^Mast-Anker M24$/) >= 8);
  assert.ok(n(/^Fallrohr DN 150$/) >= 2 && n(/^Sammelleitung DN 200/) === 2);
  assert.equal(n(/^Lager-Ankerbolzen M30$/), 4 * n(/^Kalottenlager$/));
  assert.ok(n(/^Kappe Scheinfuge/) > 5);
  for (const p of teile) if (p.pos) assert.ok(p.pos.every(Number.isFinite), p.name);
});
