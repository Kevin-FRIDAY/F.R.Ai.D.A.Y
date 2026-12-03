import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const temp = fs.mkdtempSync(path.join(os.tmpdir(), "friday-gesicht-"));
process.env.FRIDAY_DATA_DIR = temp;
process.env.FRIDAY_GESICHT_SCHLUESSEL = "t".repeat(40);
const h = await import("./gesicht-haushalt.js");
const fi = await import("./face-intelligence.js");

// Zufälliges "Gesicht" und leicht verrauschte Aufnahmen davon
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) - 0.5;
const gesicht = () => Array.from({ length: 128 }, () => rnd() * 0.2);
const proben = (g, n = 4) => Array.from({ length: n }, () => g.map((x) => x + rnd() * 0.01));
const kevin = gesicht(), frau = gesicht(), fremd = gesicht();

test("ohne Zustimmung wird nichts angelernt, Recognition bleibt gesperrt", () => {
  assert.throws(() => h.anlernen({ name: "Kevin", proben: proben(kevin) }), /Zustimmung/);
  assert.throws(() => fi.faceIntelligenceEinstellungen({ mode: "recognition" }), (e) => e.status === 423);
  assert.equal(h.status().personen.length, 0);
});
test("ungültige Aufnahmen werden abgelehnt", () => {
  assert.throws(() => h.anlernen({ name: "Kevin", zustimmung: true, proben: [kevin] }), /Aufnahmen/);
  assert.throws(() => h.anlernen({ name: "Kevin", zustimmung: true, proben: [[1, 2], [3], [4]] }), /Aufnahmen/);
});
test("Haushalt anlernen, erkennen, Fremde bleiben unbekannt", () => {
  h.anlernen({ name: "Kevin", zustimmung: true, proben: proben(kevin) });
  h.anlernen({ name: "Carla", zustimmung: true, proben: proben(frau) });
  assert.equal(h.erkennen(kevin.map((x) => x + 0.001)).name, "Kevin");
  assert.equal(h.erkennen(frau).name, "Carla");
  const u = h.erkennen(fremd);
  assert.equal(u.erkannt, false); assert.equal(u.name, "unbekannte Person"); assert.equal(u.id, undefined);
});
test("fremdes Gesicht kann sich nicht unter einem angelernten Namen dazuschreiben", () => {
  assert.throws(() => h.anlernen({ name: "kevin", zustimmung: true, proben: proben(fremd) }), /passt nicht/);
  assert.equal(h.anlernen({ name: "Kevin", zustimmung: true, proben: proben(kevin, 3) }).personen.find((p) => p.name === "Kevin").proben, 7);
  assert.equal(h.erkennen(fremd).erkannt, false);
});
test("höchstens 2 Personen, gleiches Gesicht nicht doppelt", () => {
  assert.throws(() => h.anlernen({ name: "Gast", zustimmung: true, proben: proben(fremd) }), (e) => e.status === 409);
  h.loeschen(h.status().personen.find((p) => p.name === "Carla").id);
  assert.throws(() => h.anlernen({ name: "Zweitname", zustimmung: true, proben: proben(kevin) }), /schon als „Kevin“/);
});
test("Datei verschlüsselt, 0600, keine Merkmale im Status, Erkennen speichert nichts", () => {
  const f = path.join(temp, "gesicht-haushalt.bin");
  const vorher = fs.readFileSync(f);
  assert.equal(fs.statSync(f).mode & 0o777, 0o600);
  assert.ok(!vorher.toString("latin1").includes("Kevin"));
  for (let i = 0; i < 5; i++) h.erkennen(gesicht());
  assert.deepEqual(fs.readFileSync(f), vorher);
  assert.equal(JSON.stringify(h.status()).includes("proben\":["), false);
  h._resetFuerTests();
  assert.equal(h.erkennen(kevin).name, "Kevin"); // nach Neustart lesbar
});
test("Recognition-Modus geht nur mit angelernter Person, alles löschbar", () => {
  assert.equal(fi.faceIntelligenceEinstellungen({ enabled: true, mode: "recognition" }).mode, "recognition");
  h.loeschen("alle");
  assert.equal(fs.existsSync(path.join(temp, "gesicht-haushalt.bin")), false);
  assert.equal(fi.faceIntelligenceStatus().recognitionLocked, true);
  assert.equal(fi.faceIntelligenceStatus().mode, "detection");
});
