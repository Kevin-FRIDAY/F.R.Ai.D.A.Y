import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const temp = fs.mkdtempSync(path.join(os.tmpdir(), "friday-face-"));
process.env.FRIDAY_DATA_DIR = temp;
const mod = await import("./face-intelligence.js");

test("Face Intelligence startet deaktiviert und lokal", () => {
  const s = mod.faceIntelligenceStatus();
  assert.equal(s.enabled, false);
  assert.equal(s.localOnly, true);
  assert.equal(s.storeImages, false);
  assert.equal(s.storeBiometrics, false);
  assert.equal(s.recognitionLocked, true);
});
test("Detection und Security können lokal aktiviert werden", () => {
  let s = mod.faceIntelligenceEinstellungen({ enabled: true, mode: "security" });
  assert.equal(s.enabled, true);
  assert.equal(s.mode, "security");
  s = mod.faceIntelligenceEinstellungen({ mode: "detection" });
  assert.equal(s.mode, "detection");
});
test("biometrische Identifizierung bleibt gesperrt", () => {
  assert.throws(() => mod.faceIntelligenceEinstellungen({ mode: "recognition" }), (e) => e.status === 423);
  assert.throws(() => mod.faceIntelligenceEinstellungen({ enabled: "yes" }), (e) => e.status === 400);
});
test("Datenschutz-Festwerte lassen sich nicht überschreiben", () => {
  const s = mod.faceIntelligenceEinstellungen({ mode: "detection", storeImages: true, storeBiometrics: true, localOnly: false });
  assert.equal(s.localOnly, true);
  assert.equal(s.storeImages, false);
  assert.equal(s.storeBiometrics, false);
});
test("Einstellungen werden mit restriktiven Dateirechten gespeichert", () => {
  const f = path.join(temp, "face-intelligence.json");
  assert.equal(fs.existsSync(f), true);
  assert.equal(fs.statSync(f).mode & 0o777, 0o600);
});
