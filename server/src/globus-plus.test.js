// v8.10.0 Globus Plus: Zeitraffer, Entfernung, Ländervergleich, Ansicht, Bildschirmschoner (ohne Netz, Abrufe ersetzt).
import { test } from "node:test";
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import fs from "node:fs";

process.env.FRIDAY_DATA_DIR ||= fs.mkdtempSync(path.join(os.tmpdir(), "gplus-"));
const G = await import("./globus-plus.js");

const jetzt = Date.now();
const iso = (h) => new Date(jetzt - h * 3600e3).toISOString();
const antwort = (body, ok = true) => Promise.resolve({ ok, status: ok ? 200 : 500, json: async () => body, text: async () => body });
const ORTE = { berlin: [52.52, 13.41, "Deutschland"], tokio: [35.69, 139.69, "Japan"], potsdam: [52.4, 13.06, "Deutschland"], hamburg: [53.55, 9.99, "Deutschland"], tokyo: [35.69, 139.69, "Japan"], "washington d.c.": [38.9, -77.04, "USA"], washington: [38.9, -77.04, "USA"] };
const WB = { "DE:SP.POP.TOTL": 83.3e6, "JP:SP.POP.TOTL": 124.5e6, "DE:AG.SRF.TOTL.K2": 357590, "JP:AG.SRF.TOTL.K2": 377975 };
function netz(url) {
  if (url.includes("geocoding-api.open-meteo.com")) {
    const n = decodeURIComponent(url.match(/name=([^&]+)/)[1]).toLowerCase();
    const o = ORTE[n];
    return antwort(o ? { results: [{ name: n.replace(/(^|\s)\S/g, (c) => c.toUpperCase()), latitude: o[0], longitude: o[1], country: o[2] }] } : {});
  }
  if (url.includes("api.open-meteo.com")) {
    const tokio = url.includes("latitude=35.");
    return antwort({ utc_offset_seconds: tokio ? 9 * 3600 : 3600, current: { temperature_2m: tokio ? 6.4 : 2.1, weather_code: tokio ? 0 : 3 } });
  }
  if (url.includes("api.worldbank.org")) {
    const [, cc, ind] = url.match(/country\/(\w+)\/indicator\/([\w.]+)/);
    const v = WB[`${cc}:${ind}`];
    return antwort([{}, v ? [{ value: v, date: "2024" }] : []]);
  }
  if (url.includes("earthquake.usgs.gov")) {
    return antwort({ features: [
      { geometry: { coordinates: [142, 38] }, properties: { time: jetzt - 20 * 3600e3, mag: 6.1, place: "vor Honshu, Japan" } },
      { geometry: { coordinates: [-70, -20] }, properties: { time: jetzt - 90 * 3600e3, mag: 4.2, place: "Chile" } },
      { geometry: { coordinates: [10, 45] }, properties: { time: jetzt - 12 * 864e5, mag: 5, place: "zu alt" } },
    ] });
  }
  if (url.includes("eonet.gsfc.nasa.gov")) {
    return antwort({ events: [{ id: "EONET_1", title: "Taifun Mara", geometry: [
      { type: "Point", date: iso(70), coordinates: [130, 15] }, { type: "Point", date: iso(40), coordinates: [128, 18] }, { type: "Point", date: iso(10), coordinates: [126, 21] },
    ] }] });
  }
  if (url.includes("firms.modaps")) {
    const d = new Date(jetzt - 30 * 3600e3);
    const tag = d.toISOString().slice(0, 10), zeit = d.toISOString().slice(11, 13) + "00";
    return Promise.resolve({ ok: true, status: 200, text: async () => `latitude,longitude,brightness,scan,track,acq_date,acq_time,satellite,confidence,version,bright_t31,frp,daynight\n-12.1,-55.2,330,1,1,${tag},${zeit},T,80,6.1,300,40,D\n-12.2,-55.1,330,1,1,${tag},${zeit},T,90,6.1,300,25,D\n40,20,330,1,1,${tag},${zeit},T,10,6.1,300,25,D\n` });
  }
  return antwort({}, false);
}
G.setzeFetch(netz);

test("Entfernung: Berlin → Tokio mit Luftlinie, Flugzeit und Linie für den Globus", async () => {
  const r = await G.quickCommand("Friday, wie weit ist es von Berlin nach Tokio?");
  assert.match(r.answer, /Luftlinie rund 8\.9\d\d Kilometer/);
  assert.match(r.answer, /grob geschätzt 11 Stunden/);
  const a = r.actions.find((x) => x.startsWith("globus_linie:")).split(":")[1].split("|");
  assert.equal(a[2], "Berlin"); assert.equal(a[5], "Tokio");
  assert.ok(Math.abs(Number(a[6]) - 8920) < 60);
  assert.ok(r.actions.includes("weltgeschehen"));
});

test("Entfernung: „Luftlinie Berlin nach Tokio“ ohne „von“", async () => {
  const r = await G.quickCommand("Luftlinie Berlin nach Tokio");
  assert.match(r.answer, /Luftlinie rund 8\.9\d\d Kilometer/);
  assert.ok(r.actions.some((x) => x.startsWith("globus_linie:")));
});
test("Entfernung: kurze Strecke ohne Luftlinie bleibt bei den Routen, mit Luftlinie nicht", async () => {
  assert.equal(await G.quickCommand("wie weit ist es von Berlin nach Potsdam"), null, "Fahrstrecke → routen.js");
  const r = await G.quickCommand("Luftlinie von Berlin nach Potsdam");
  assert.match(r.answer, /rund 2\d Kilometer/);
  assert.doesNotMatch(r.answer, /Flugzeug/, "für 25 km keine Flugzeit");
  assert.equal(await G.quickCommand("wie weit ist es nach Hamburg"), null, "ohne Startort → Route ab Zuhause");
});
test("Entfernung: Ländernamen gehen auch, unbekannter Ort wird ehrlich gemeldet", async () => {
  const r = await G.quickCommand("wie lange fliegt man von Deutschland nach Japan");
  assert.match(r.answer, /Von Deutschland nach Japan/);
  const f = await G.quickCommand("Flugzeit von Berlin nach Xyzabc");
  assert.match(f.answer, /finde ich auf der Karte nicht/);
});
test("Vergleich: Deutschland mit Japan – Weltbank-Zahlen, Uhrzeit, Wetter", async () => {
  const r = await G.quickCommand("Vergleich Deutschland mit Japan");
  assert.ok(r.actions.includes("globus_vergleich:276|392"));
  assert.match(r.answer, /Japan hat mit rund 125 Millionen Menschen etwa 1,5-mal so viele Einwohner wie Deutschland/);
  assert.match(r.answer, /Von der Fläche her sind beide etwa gleich groß/);
  assert.match(r.answer, /In Tok(io|yo) ist es jetzt \d\d:\d\d Uhr, 8 Stunden später als in Berlin/);
  assert.match(r.answer, /6 Grad/);
  assert.equal(await G.quickCommand("vergleiche Apple mit Google"), null, "keine Länder → andere Befehle");
  const d = await G.quickCommand("vergleich Japan und Japan");
  assert.match(d.answer, /zweimal Japan/);
});
test("Zeitraffer: Erdbeben der letzten 7 Tage, ohne zu alte", async () => {
  const r = await G.quickCommand("Zeig mir die Erdbeben der letzten 7 Tage im Zeitraffer");
  assert.match(r.answer, /2 Erdbeben der letzten Woche im Zeitraffer/);
  assert.match(r.answer, /stärkste hatte 6,1, vor Honshu/);
  assert.ok(r.actions.includes("zeitraffer:erdbeben|7"));
  const d = await G.zeitrafferDaten("erdbeben", 7);
  assert.equal(d.punkte.length, 2);
  assert.ok(d.punkte[0].zeit < d.punkte[1].zeit, "zeitlich sortiert");
});
test("Zeitraffer: Stürme mit Sturmbahn, Brände zusammengefasst, Tage aus dem Satz", async () => {
  const s = await G.quickCommand("spiel mir die Stürme der letzten zwei Wochen im Zeitraffer ab");
  assert.ok(s.actions.includes("zeitraffer:stuerme|14"));
  assert.match(s.answer, /Taifun Mara/);
  const f = await G.zeitrafferDaten("feuer", 3);
  assert.equal(f.punkte.length, 1, "zwei Brandherde dicht beieinander = ein Brandgebiet, unsicherer fällt raus");
  assert.match(f.punkte[0].titel, /2 Brandherde/);
  assert.equal(G.zrTage("im letzten monat"), 30);
  assert.equal(G.zrTage("der letzten 3 tage"), 3);
  assert.equal((await G.quickCommand("Zeitraffer beenden")).actions[0], "zeitraffer:aus");
  assert.match((await G.quickCommand("zeig mir einen Zeitraffer")).answer, /Erdbeben, Brände, Stürme und Vulkane/);
});
test("Ansicht und Bildschirmschoner per Sprache", async () => {
  assert.deepEqual((await G.quickCommand("Stadtlichter aus")).actions, ["weltgeschehen", "globus_ansicht:nacht:0"]);
  assert.deepEqual((await G.quickCommand("Friday, mach die Wolken an")).actions, ["weltgeschehen", "globus_ansicht:wolken:1"]);
  assert.deepEqual((await G.quickCommand("Sternenhimmel ausblenden")).actions, ["weltgeschehen", "globus_ansicht:sterne:0"]);
  assert.equal(await G.quickCommand("wird es morgen Wolken geben"), null, "Wetterfrage bleibt beim Wetter");
  assert.deepEqual((await G.quickCommand("starte den Bildschirmschoner")).actions, ["schoner:start"]);
  assert.deepEqual((await G.quickCommand("Bildschirmschoner aus")).actions, ["schoner:aus"]);
  assert.deepEqual((await G.quickCommand("Bildschirmschoner nach 10 Minuten")).actions, ["schoner:min:10"]);
});
test("Flugzeit-Rechnung", () => {
  assert.equal(G.dauerText(45), "45 Minuten");
  assert.equal(G.dauerText(90), "eine Stunde und 30 Minuten");
  assert.equal(G.dauerText(178), "3 Stunden");
  assert.ok(Math.abs(G.kmZwischen({ lat: 52.52, lon: 13.41 }, { lat: 40.71, lon: -74.01 }) - 6385) < 20);
});
