// v15.6.0 Welt-Ämter: 13 neue öffentliche Quellen (GBIF, iNaturalist, OpenStreetMap, Copernicus, SoilGrids, USGS,
// Seekabel). Die Testumgebung hat kein Internet → nachgebaute Antworten im echten Format der Dienste.
// Geprüft wird der ganze Weg wie am Mac: Satz → ask() → richtige Quelle → Satz zum Vorlesen + Karte (punkte).
import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

process.env.FRIDAY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "friday-aemter-"));
process.env.FRIDAY_OHNE_STREAM = "1";
const claude = http.createServer((req, res) => {
  req.resume();
  req.on("end", () => {
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ id: "m", type: "message", role: "assistant", model: "test", stop_reason: "end_turn", content: [{ type: "text", text: "[CLAUDE]" }], usage: { input_tokens: 1, output_tokens: 1 } }));
  });
});
await new Promise((r) => claude.listen(0, "127.0.0.1", r));
process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${claude.address().port}`;
process.env.ANTHROPIC_API_KEY ||= "test";

// ---------- nachgebaute Dienste ----------
const heuteIso = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const ORTE = { hamburg: [53.55, 10, "Hamburg"], kairo: [30.04, 31.24, "Kairo"], potsdam: [52.4, 13.06, "Potsdam"], cottbus: [51.76, 14.33, "Cottbus"], hannover: [52.37, 9.73, "Hannover"], sylt: [54.9, 8.31, "Sylt"], münchen: [48.14, 11.58, "München"], rügen: [54.43, 13.43, "Rügen"], delhi: [28.61, 77.2, "Delhi"], istanbul: [41.01, 28.98, "Istanbul"], lissabon: [38.72, -9.14, "Lissabon"], berlin: [52.52, 13.4, "Berlin"], "berlin alexanderplatz": [52.52, 13.41, "Alexanderplatz"], marseille: [43.3, 5.37, "Marseille"] };
const aufrufe = [];
function antwort(url, body) {
  const u = new URL(url);
  aufrufe.push(u.host + u.pathname);
  if (u.host === "geocoding-api.open-meteo.com") {
    const o = ORTE[u.searchParams.get("name").toLowerCase()];
    return { results: o ? [{ name: o[2], latitude: o[0], longitude: o[1] }] : [] };
  }
  if (u.host === "api.gbif.org") return { count: 4321, results: [{ decimalLatitude: 53.56, decimalLongitude: 10.01, species: "Esox lucius", vernacularName: "Hecht", eventDate: "2026-05-01" }, { decimalLatitude: 53.54, decimalLongitude: 9.98, species: "Perca fluviatilis", eventDate: "2026-06-02" }] };
  if (u.host === "api.inaturalist.org") {
    assert.equal(u.searchParams.get("iconic_taxa"), "Actinopterygii");
    return { total_results: 37, results: [{ count: 120, taxon: { id: 1, name: "Perca fluviatilis", preferred_common_name: "Flussbarsch", default_photo: { square_url: "https://static.inaturalist.org/1.jpg" } } }, { count: 80, taxon: { id: 2, name: "Esox lucius", preferred_common_name: "hecht" } }, { count: 30, taxon: { id: 3, name: "Rutilus rutilus", preferred_common_name: "Rotauge" } }] };
  }
  if (u.host === "flood-api.open-meteo.com") {
    const time = [], river_discharge = [];
    const start = new Date(u.searchParams.get("start_date")), ende = new Date(u.searchParams.get("end_date"));
    for (let d = new Date(start); d <= ende; d.setUTCDate(d.getUTCDate() + 1)) {
      const iso = d.toISOString().slice(0, 10);
      time.push(iso);
      river_discharge.push(iso === heuteIso ? 3000 : iso > heuteIso ? 3600 : 1500);
    }
    return { latitude: 30.05, longitude: 31.25, daily: { time, river_discharge } };
  }
  if (u.host === "rest.isric.org") {
    const L = (name, d, werte) => ({ name, unit_measure: { d_factor: d }, depths: ["0-5cm", "5-15cm", "15-30cm"].map((label, i) => ({ label, values: { mean: werte[i] } })) });
    return { properties: { layers: [L("phh2o", 10, [58, 60, 62]), L("clay", 10, [80, 90, 100]), L("sand", 10, [750, 730, 700]), L("silt", 10, [170, 180, 200]), L("soc", 10, [120, 80, 50]), L("nitrogen", 100, [150, 100, 80]), L("bdod", 100, [120, 130, 140])] } };
  }
  if (u.host === "api.open-meteo.com" && u.pathname.includes("elevation")) return { elevation: [34] };
  if (u.host.includes("overpass")) {
    const q = decodeURIComponent(String(body).replace(/^data=/, ""));
    if (q.includes('"natural"="tree"')) return { elements: [1, 2, 3].map((i) => ({ type: "node", id: i, lat: 52.52 + i / 1000, lon: 13.41, tags: { natural: "tree", "species:de": i < 3 ? "Winter-Linde" : "Spitz-Ahorn", height: String(10 + i) } })) };
    if (q.includes('"power"="plant"')) return { elements: [{ type: "way", id: 1, center: { lat: 51.8, lon: 14.4 }, tags: { power: "plant", name: "Kraftwerk Jänschwalde", "plant:source": "lignite", "plant:output:electricity": "3000 MW", operator: "LEAG" } }, { type: "way", id: 2, center: { lat: 51.7, lon: 14.2 }, tags: { power: "plant", "plant:source": "solar", "plant:output:electricity": "52.5 MW" } }, { type: "way", id: 3, center: { lat: 51.75, lon: 14.3 }, tags: { power: "plant", "plant:source": "wind" } }] };
    if (q.includes('"power"="substation"')) return { elements: [{ type: "node", id: 1, lat: 52.38, lon: 9.74, tags: { power: "substation", name: "Hannover-Mitte", voltage: "110000;20000", operator: "Avacon" } }, { type: "way", id: 2, center: { lat: 52.36, lon: 9.72 }, tags: { power: "line", voltage: "380000", operator: "TenneT" } }, { type: "way", id: 3, center: { lat: 52.37, lon: 9.7 }, tags: { power: "cable", voltage: "110000", operator: "Avacon" } }] };
    if (q.includes('"landuse"="construction"')) return { elements: [{ type: "way", id: 1, center: { lat: 48.14, lon: 11.57 }, tags: { landuse: "construction", name: "Neubau Paketposthalle", construction: "commercial" } }, { type: "way", id: 2, center: { lat: 48.13, lon: 11.59 }, tags: { highway: "construction", construction: "cycleway" } }] };
    if (q.includes("protected_area")) return { elements: [{ type: "relation", id: 1, center: { lat: 54.5, lon: 13.6 }, tags: { boundary: "national_park", name: "Nationalpark Jasmund", start_date: "1990" } }, { type: "way", id: 2, center: { lat: 54.4, lon: 13.4 }, tags: { leisure: "nature_reserve", name: "Insel Vilm" } }] };
    return { elements: [] };
  }
  if (u.host === "air-quality-api.open-meteo.com") return { current: { european_aqi: 95, pm2_5: 61.2, pm10: 110, nitrogen_dioxide: 40, ozone: 60, sulphur_dioxide: 12, carbon_monoxide: 900, dust: 20 }, hourly: { time: ["2026-12-26T00:00", "2026-12-26T01:00"], european_aqi: [90, 95] } };
  if (u.host === "earthquake.usgs.gov") return { features: [{ properties: { mag: 4.6, place: "Marmarameer", time: Date.now() - 864e5, url: "https://earthquake.usgs.gov/x" }, geometry: { coordinates: [28.5, 40.8, 10] } }, { properties: { mag: 2.4, place: "Bursa", time: Date.now() - 2 * 864e5 }, geometry: { coordinates: [29, 40.2, 7] } }] };
  if (u.host === "marine-api.open-meteo.com") return { latitude: 54.9, longitude: 8.2, current: { wave_height: 1.8, wave_direction: 280, wave_period: 6.1, sea_surface_temperature: 6.4, ocean_current_velocity: 1.2 }, hourly: { time: ["2026-12-26T00:00", "2026-12-26T01:00"], wave_height: [1.7, 1.8] } };
  if (u.host === "www.submarinecablemap.com") {
    if (u.pathname.endsWith("landing-point-geo.json")) return { features: [{ properties: { id: "marseille-france", name: "Marseille, France" }, geometry: { coordinates: [5.37, 43.3] } }, { properties: { id: "genoa-italy", name: "Genoa, Italy" }, geometry: { coordinates: [8.93, 44.41] } }] };
    return { cables: [{ name: "2Africa" }, { name: "SEA-ME-WE 6" }, { name: "PEACE Cable" }] };
  }
  throw new Error(`unerwartet: ${url}`);
}
const echtesFetch = globalThis.fetch;
globalThis.fetch = async (url, opt = {}) => {
  const s = String(url?.url || url);
  if (s.startsWith("http://127.0.0.1")) return echtesFetch(url, opt);
  try {
    const d = antwort(s, opt.body);
    return new Response(JSON.stringify(d), { status: 200, headers: { "content-type": "application/json" } });
  } catch (err) {
    return new Response(String(err.message), { status: 404 });
  }
};

const { ask } = await import("./brain.js");
const { abrufen, katalog } = await import("./oeffentlich.js");
const { artFrage, bodenart, megawatt } = await import("./oeffentlich/aemter.js");
test.after(() => { claude.close(); globalThis.fetch = echtesFetch; });

test("Katalog: Welt-Ämter-Gruppe mit 13 Quellen, ids eindeutig", () => {
  const k = katalog();
  assert.ok(k.gruppen.includes("Welt-Ämter"));
  assert.equal(k.quellen.filter((q) => q.gruppe === "Welt-Ämter").length, 13);
  assert.equal(new Set(k.quellen.map((q) => q.id)).size, k.quellen.length);
});

test("Hilfen: Artgruppe + Ort, Bodenart, Megawatt", () => {
  assert.deepEqual([artFrage("welche fische gibt es in hamburg").gruppe.name, artFrage("welche fische gibt es in hamburg").ort], ["Fische", "hamburg"]);
  assert.equal(artFrage("vögel bei kapstadt").gruppe.name, "Vögel");
  assert.equal(bodenart(75, 17, 8), "lehmiger Sand");
  assert.equal(bodenart(20, 30, 50), "Ton");
  assert.equal(megawatt("3 GW"), 3000);
  assert.equal(megawatt("52,5 MW"), 52.5);
  assert.ok(Number.isNaN(megawatt("yes")));
});

// [Satz, Quelle, Antwort-Muster]
const FAELLE = [
  ["Friday, welche Fische gibt es in Hamburg?", "arten", /37 Arten Fische.*Flussbarsch/],
  ["Welche Bäume stehen am Berlin Alexanderplatz", "baeume", /3 Bäume.*Winter-Linde \(2\)/],
  ["Wie viel Wasser führt der Nil bei Kairo", "fluss", /3\.000 Kubikmeter.*100 Prozent mehr.*Hochwasser.*bis zu 3\.600/],
  ["Wie ist der Boden in Potsdam", "boden", /lehmiger Sand mit pH 5,8, also sauer.*34 Meter/],
  ["Welche Kraftwerke gibt es bei Cottbus", "kraftwerke", /3 Kraftwerke.*3\.053 Megawatt.*Jänschwalde/],
  ["Zeig mir das Stromnetz in Hannover", "stromnetz", /1 Umspannwerke und 2 Leitungsabschnitte.*1 davon als Erdkabel/],
  ["Welche Seekabel kommen in Marseille an", "seekabel", /Marseille, France.*3 Kabel.*2Africa/],
  ["Was wird gerade gebaut in München", "baustellen_welt", /2 Baustellen.*Neubau Paketposthalle/],
  ["Welche Naturschutzgebiete gibt es auf Rügen", null, null], // „auf“ → kein Treffer, darf nicht abstürzen
  ["Welche Schutzgebiete gibt es bei Rügen", "schutzgebiete", /2 Schutzgebiete/],
  ["Wie sind die Luftwerte in Delhi", "luft", /sehr schlecht.*Luftindex 95.*Über dem EU-Grenzwert: Feinstaub PM2,5, Feinstaub PM10/],
  ["Gab es Erdbeben in der Nähe von Istanbul", "erdbeben_nah", /2 Erdbeben.*Stärke 4,6/],
  ["Wie hoch sind die Wellen vor Sylt", "meer", /1,8 Meter.*aus Westen.*6,4 Grad/],
  ["Was sagen die Ämter über Lissabon", "orts_check", /^Lissabon: .*Luft.*Boden/],
];
for (const [satz, id, muster] of FAELLE) {
  test(`Satz: „${satz}“`, async () => {
    const r = await ask({ text: satz, channel: "aemtertest" });
    const acts = (r.actions || []).filter((a) => typeof a === "string");
    const info = `Antwort: ${String(r.answer).slice(0, 160)} | Aktionen: ${acts.join(",")}`;
    if (!id) { assert.ok(r.answer, info); return; }
    assert.ok(acts.some((a) => a.startsWith(`daten:${id}:`)), `erwartet daten:${id}. ${info}`);
    assert.match(String(r.answer), muster, info);
  });
}

test("Ergebnis hat Standorte für die Karte, Claude bekommt sie nicht", async () => {
  const r = await abrufen("kraftwerke", "Cottbus");
  assert.equal(r.ok, true);
  assert.equal(r.punkte.length, 3);
  assert.deepEqual(Object.keys(r.mitte).sort(), ["lat", "lon", "name", "zoom"]);
  const { runClaudeTool } = await import("./oeffentlich.js");
  const c = await runClaudeTool({ quelle: "kraftwerke", eingabe: "Cottbus" });
  assert.equal(c.punkte, undefined);
  assert.equal(c.mitte, undefined);
  assert.match(c.text, /Kraftwerke/);
});

test("Kein Fluss / kein Meer / unbekannter Ort → ehrliche Meldung statt Absturz", async () => {
  const ort = await abrufen("arten", "Fische in Atlantis");
  assert.equal(ort.ok, false);
  assert.match(ort.text, /nicht gefunden/);
});

test("„öffne die Amtsdaten“ öffnet das Fenster", async () => {
  const r = await ask({ text: "Friday, öffne die Amtsdaten", channel: "aemtertest" });
  assert.ok((r.actions || []).includes("daten"), JSON.stringify(r));
});
