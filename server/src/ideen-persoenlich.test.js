// v13.5.0 Ideen-Tresor Teil 2: Tagebuch, Medikamente, Notfall-Mappe, Zeitkapsel, Ausweise.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
process.env.FRIDAY_DATA_DIR ||= fs.mkdtempSync(path.join(os.tmpdir(), "ideen2-"));
const IB = await import("./ideen-bau.js");
const T = await import("./tagebuch.js");
const M = await import("./medikamente.js");
const Z = await import("./zeitkapsel.js");
const A = await import("./ausweise.js");
const frag = async (s) => (await IB.quickCommand(s))?.answer || null;

test("Tagebuch: schreiben (auch mit Müll im Text), Stimmung, vorlesen", async () => {
  assert.match(await frag("Tagebuch: Heute war ein schöner Tag, Müll rausgebracht und viel gelacht"), /Steht im Tagebuch.*gut/);
  assert.equal(T.stimmung("total müde und genervt"), -2);
  assert.match(await frag("Lies mein Tagebuch von heute"), /schöner Tag/);
  assert.match(await frag("Wie war meine Stimmung diese Woche"), /1 Einträge|Einträge/);
});

test("Medikamente: anlegen, genommen, Vorrat, offen", async () => {
  assert.match(await frag("Neues Medikament Ibuprofen um 8 und 20 Uhr, 10 Stück"), /Ibuprofen ist eingetragen: 08 Uhr und 20 Uhr.*Vorrat 10/);
  assert.match(await frag("Ibuprofen genommen"), /abgehakt.*Noch 9 Stück/);
  assert.match(await frag("Hab ich Ibuprofen genommen"), /Ja, Ibuprofen/);
  assert.match(await frag("Vorrat Ibuprofen 4"), /4 Stück/);
  const o = M.offen(new Date(2026, 11, 25, 21, 0));
  assert.ok(Array.isArray(o));
});

test("Notfall-Mappe: eintragen, vorlesen, Blutgruppe; „Notfall“ allein bleibt frei", async () => {
  assert.match(await frag("Notfall-Mappe: Blutgruppe A positiv"), /Blutgruppe/);
  assert.match(await frag("Notfall-Mappe: Allergie gegen Penizillin"), /Allergien/);
  assert.match(await frag("Lies meine Notfall-Mappe vor"), /112.*Blutgruppe: Blutgruppe A positiv.*Allergien: Allergie gegen Penizillin/);
  assert.match(await frag("Was ist meine Blutgruppe"), /A positiv/);
  assert.equal(await frag("Notfall"), null);
});

test("Zeitkapsel: verschließen, nicht vorher öffnen, am Tag öffnen", () => {
  const jetzt = new Date(2026, 11, 25, 12);
  const r = Z.verschliessen("Zeitkapsel für den 1. Januar: Frohes neues Jahr, Kevin!", jetzt);
  assert.match(r.text, /1\. Januar 2027/);
  assert.match(Z.oeffnen(jetzt), /Noch ist keine Zeitkapsel dran/);
  assert.match(Z.oeffnen(new Date(2027, 0, 1, 10)), /Frohes neues Jahr, Kevin!/);
  assert.equal(Z.verschliessen("Zeitkapsel bald", jetzt).ok, false);
});

test("Ausweise: speichern, abfragen, Wächter erinnert einmal", async () => {
  const jetzt = new Date(2026, 11, 25, 12);
  const r = A.speichern("mein reisepass läuft am 12.03.2027 ab", jetzt);
  assert.match(r.text, /Reisepass gilt bis 12\. März 2027, also nur noch 77 Tage/);
  A.speichern("carlas personalausweis gilt bis 01.08.2031", jetzt);
  assert.match(A.abfrage("wann läuft mein reisepass ab", jetzt), /Dein Reisepass gilt bis 12\. März 2027 \(noch 77 Tage\)/);
  assert.match(A.abfrage("wann laufen meine ausweise ab", jetzt), /Carlas Personalausweis/);
  assert.match((await A.waechter(jetzt)).text, /1 Erinnerung/);
  assert.match((await A.waechter(jetzt)).text, /nichts fällig/);
  assert.match(await frag("Wann läuft mein Reisepass ab?"), /Reisepass/);
});
