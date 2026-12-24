import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

process.env.FRIDAY_DATA_DIR ||= fs.mkdtempSync(path.join(os.tmpdir(), "orte-"));
const { erkenneBasen, quickCommand, orteFuerClaude, _setzeFetch } = await import("./orteliste.js");

const antwort = (o) => ({ ok: true, json: async () => o });
function mock(map) {
  return async (url) => {
    const titel = decodeURIComponent(url.split("/summary/")[1] || "").replace(/_/g, " ");
    const d = map[titel];
    return d ? antwort({ title: titel, extract: d.text || `${titel} ist ein Ort.`, coordinates: d.coordinates, content_urls: { desktop: { page: `https://de.wikipedia.org/wiki/${titel}` } }, thumbnail: { source: "https://upload.wikimedia.org/x/320px-a.jpg" } }) : { ok: false, json: async () => ({}) };
  };
}

test("erkennt Kevins Satz und Varianten", () => {
  assert.equal(erkenneBasen("habe friday gesagt zeigm mir die grösste usa militär bases"), null); // kein Befehl am Anfang
  assert.equal(erkenneBasen("zeigm mir die grösste usa militär bases"), "welt");
  assert.equal(erkenneBasen("Friday, zeig mir die größten US-Militärbasen"), "welt");
  assert.equal(erkenneBasen("Wo sind die größten amerikanischen Stützpunkte im Ausland?"), "ausland");
  assert.equal(erkenneBasen("zeig mir die US-Militärbasen in Deutschland"), "deutschland");
  assert.equal(erkenneBasen("welche sind die größten Militärbasen in den USA"), "usa");
  assert.equal(erkenneBasen("zeig mir die Schiffe"), null);
  assert.equal(erkenneBasen("zeig mir die Datenbasen"), null);
  assert.equal(erkenneBasen("zeig mir den Flughafen BER"), null);
});

test("Schnellbefehl: Markierungen + ein Info-Fenster je Ort, ohne Bilder", async () => {
  _setzeFetch(mock({ "Fort Bragg (North Carolina)": { coordinates: { lat: 35.14, lon: -79.0 } }, "Naval Station Norfolk": { coordinates: { lat: 36.95, lon: -76.3 } } }));
  const r = await quickCommand("Friday, zeig mir die größten US-Militärbasen");
  const orte = r.actions.find((a) => a.startsWith("orte:"));
  assert.ok(orte);
  const punkte = orte.slice(5).split(";");
  assert.equal(punkte.length, 8);
  assert.equal(punkte[0].split("|")[0], "35.14"); // Koordinate aus Wikipedia
  assert.equal(punkte[2].split("|")[0], "31.135"); // Ersatz-Koordinate, wenn Wikipedia nichts hat
  assert.equal(r.actions.filter((a) => a.startsWith("wikifund:")).length, 8);
  assert.match(r.answer, /Fort Bragg.*Naval Station Norfolk.*Ramstein Air Base/);
  assert.match(r.answer, /keine Live-Daten/);
  const funde = JSON.parse(fs.readFileSync(path.join(process.env.FRIDAY_DATA_DIR, "wiki-funde.json"), "utf8"));
  const bragg = funde.find((f) => f.titel === "Fort Bragg");
  assert.equal(bragg.bild, "");
  assert.match(bragg.zusammenfassung, /North Carolina/);
});

test("Wikipedia weg: trotzdem Globus mit Kurzinfo", async () => {
  _setzeFetch(async () => { throw new Error("offline"); });
  const r = await quickCommand("zeig mir die US-Militärbasen in Deutschland");
  assert.equal(r.actions.find((a) => a.startsWith("orte:")).slice(5).split(";").length, 5);
  assert.match(r.answer, /Grafenwöhr/);
});

test("Claude-Werkzeug: löst Namen über Wikipedia auf, lässt Orte ohne Koordinaten weg", async () => {
  _setzeFetch(mock({ "Hafen Rotterdam": { coordinates: { lat: 51.95, lon: 4.14 } }, "Hafen Shanghai": { coordinates: { lat: 31.23, lon: 121.47 } }, "Erfunden": {} }));
  const r = await orteFuerClaude({ orte: [{ name: "Hafen Shanghai" }, { name: "Hafen Rotterdam", wo: "Niederlande" }, { name: "Erfunden" }] });
  assert.equal(r.orte.length, 2);
  assert.equal(r.fehlen, 1);
  assert.ok(r.aktionen[0].startsWith("orte:31.23|121.47|Hafen%20Shanghai|"));
  const funde = JSON.parse(fs.readFileSync(path.join(process.env.FRIDAY_DATA_DIR, "wiki-funde.json"), "utf8"));
  assert.ok(funde.find((f) => f.titel === "Hafen Rotterdam").bild); // kein Militär → Bild erlaubt
  _setzeFetch();
});
