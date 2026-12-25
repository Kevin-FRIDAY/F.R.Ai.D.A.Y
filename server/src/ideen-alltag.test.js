// v13.5.0 Ideen-Tresor Teil 1: Regenradar, Wetterfühligkeit, Müllkalender, Öffnungszeiten, Losfahren (alles offline geprüft).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
process.env.FRIDAY_DATA_DIR ||= fs.mkdtempSync(path.join(os.tmpdir(), "ideen-"));
const H = await import("./ideen-hilfe.js");
const { regenSatz } = await import("./regenradar.js");
const WF = await import("./wetterfuehlig.js");
const M = await import("./muell.js");
const O = await import("./offen.js");
const L = await import("./losfahren.js");
const IB = await import("./ideen-bau.js");
H.setzeOrt({ lat: 52.52, lon: 13.4, name: "Berlin" });

test("Regenradar: trocken, Regen kommt, Regen hört auf", () => {
  const jetzt = new Date("2026-12-25T12:00:00Z");
  const z = Array.from({ length: 8 }, (_, i) => new Date(jetzt.getTime() + i * 15 * 60_000).toISOString());
  assert.match(regenSatz(z, [0, 0, 0, 0, 0, 0, 0, 0], jetzt), /bleibt es trocken/);
  assert.match(regenSatz(z, [0, 0, 0.6, 1, 0, 0, 0, 0], jetzt), /In etwa 30 Minuten.*kommt Regen.*hört/);
  assert.match(regenSatz(z, [0.3, 0.2, 0, 0, 0, 0, 0, 0], jetzt), /regnet gerade.*30 Minuten.*trocken/);
});

test("Wetterfühligkeit: Druckfall von 12 hPa = hoch, ruhiges Wetter = niedrig", () => {
  const druck = [...Array(24).fill(1020), ...Array.from({ length: 24 }, (_, i) => 1018 - i * 0.6), ...Array(24).fill(1004)];
  const temp = [...Array(24).fill(2), ...Array(24).fill(12), ...Array(24).fill(10)];
  const b = WF.bewerte(druck, temp);
  assert.equal(b.stufe, "hoch");
  assert.match(WF.satz(b), /Luftdruck fällt/);
  assert.equal(WF.bewerte(Array(72).fill(1015), Array(72).fill(5)).stufe, "niedrig");
});

const ICS = "BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nDTSTART;VALUE=DATE:20261228\r\nSUMMARY:Gelbe Tonne\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nDTSTART;VALUE=DATE:20261226\r\nSUMMARY:Restmüll\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nDTSTART:20270105T060000\r\nSUMMARY:Papier\r\n tonne\r\nEND:VEVENT\r\nEND:VCALENDAR";
test("Müll: ICS lesen, morgen, nächste Gelbe Tonne, Link per Sprache", async () => {
  const t = M.leseIcs(ICS);
  assert.deepEqual(t.map((x) => x.tag), ["2026-12-26", "2026-12-28", "2027-01-05"]);
  assert.equal(t[2].art, "Papiertonne");
  H.setzeFetch(async (url, { text }) => { assert.ok(url.startsWith("https://")); assert.ok(text); return ICS; });
  const r = await M.quickCommand("müllkalender webcal //x", "Müllkalender: webcal://abfall.example/kalender.ics");
  assert.match(r.answer, /3 Termine/);
  const jetzt = new Date("2026-12-25T10:00:00Z");
  assert.match(M.antwort("welche tonne kommt morgen", jetzt), /Morgen kommt Restmüll/);
  assert.match(M.antwort("wann kommt die gelbe tonne", jetzt), /Gelbe Tonne kommt am Montag, 28\. Dezember/);
  H.setzeFetch(null);
});

test("Öffnungszeiten: Parser und Antwort", () => {
  const mittwoch10 = new Date("2026-12-23T09:00:00Z"); // 10:00 Berlin, Mittwoch
  assert.equal(O.istOffen("24/7", mittwoch10).offen, true);
  const a = O.istOffen("Mo-Fr 08:00-10:30; Sa 08:00-14:00; Su off", mittwoch10);
  assert.deepEqual([a.offen, a.schliesstIn], [true, 30]);
  const b = O.istOffen("Mo-Sa 07:00-09:00,14:00-18:00", mittwoch10);
  assert.deepEqual([b.offen, b.oeffnetIn], [false, 240]);
  const sonntag = new Date("2026-12-27T09:00:00Z");
  assert.equal(O.istOffen("Mo-Sa 08:00-20:00", sonntag).offen, false);
  assert.equal(O.istOffen("", mittwoch10), null);
  const art = O.ARTEN[0];
  const s = O.antwortSatz(art, [{ name: "Linden-Apotheke", m: 420, status: { offen: true, schliesstIn: 25 } }, { name: "Stern-Apotheke", m: 900, status: { offen: false, oeffnetIn: 60 } }]);
  assert.match(s, /Linden-Apotheke, 420 Meter, schließt in 25 Minuten/);
});

test("Offen per Sprache mit Overpass-Ersatz", async () => {
  H.setzeFetch(async (url) => { assert.match(url, /overpass/); return { elements: [{ lat: 52.521, lon: 13.401, tags: { name: "Bäckerei Frisch", opening_hours: "24/7" } }] }; });
  const r = await IB.quickCommand("Welcher Bäcker hat noch offen?");
  assert.match(r.answer, /Bäckerei Frisch.*rund um die Uhr/);
  assert.equal(await IB.quickCommand("Hat die Werkstatt noch offen?"), null);
  H.setzeFetch(null);
});

test("Losfahren: Termin mit Ort → Aufbruchzeit, Wächter meldet einmal", async () => {
  const jetzt = new Date("2026-12-25T09:00:00Z");
  L.setzeTermine(async () => [
    { titel: "Ohne Ort", start: new Date("2026-12-25T09:30:00Z"), ganz: false },
    { titel: "Zahnarzt", start: new Date("2026-12-25T10:00:00Z"), ganz: false, ort: "Hauptstraße 5, Berlin" },
  ]);
  L.setzePlaner(async (ziel) => { assert.match(ziel, /Hauptstraße/); return { sek: 20 * 60, art: "Auto" }; });
  const r = await L.losfahren(jetzt);
  assert.equal(r.noch, 35);
  assert.match(r.satz, /Zahnarzt.*in 35 Minuten.*Auto etwa 20 Minuten/);
  const w = await L.waechter(new Date("2026-12-25T09:28:00Z"));
  assert.match(w.text, /Mitteilung/);
  const w2 = await L.waechter(new Date("2026-12-25T09:29:00Z"));
  assert.doesNotMatch(w2.text, /Mitteilung/);
  assert.equal(await L.quickCommand("wann muss ich los zur arbeit"), null);
});
