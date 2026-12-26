// v12.5.0 Zeitraffer-Video vom Bau auf der Karte: Sprachbefehl + Speichern am Mac.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

process.env.FRIDAY_VIDEO_FERTIG = fs.mkdtempSync(path.join(os.tmpdir(), "friday-zeitraffer-"));
const geobau = await import("./geobau.js");
geobau.setzeStandortPruefung(false);

test("Sprachbefehl Zeitraffer nur nach einem fertigen Bau", async () => {
  assert.equal(await geobau.quickCommand("Mach ein Zeitraffer-Video vom Bau"), null); // noch kein Bau
  geobau._testJob({ art: "bruecke", ergebnis: { art: "bruecke", titel: "Fußbrücke Retsee" } });
  for (const s of ["Mach ein Zeitraffer-Video vom Bau", "Friday, mach mir ein Video davon", "Zeig mir die Brücke im Zeitraffer", "mach einen Zeitraffer"]) {
    const r = await geobau.quickCommand(s);
    assert.deepEqual(r?.actions, ["geobau_video"], s);
  }
  assert.equal(await geobau.quickCommand("Mach mir ein Video über Katzen"), null);
});

test("„mach ein Video“ allein greift nicht bei altem Bau", async () => {
  geobau._testJob({ art: "hochhaus", start: Date.now() - 2 * 3600e3, ergebnis: { art: "hochhaus", titel: "Hochhaus" } });
  assert.equal(await geobau.quickCommand("mach ein Video"), null);
  assert.deepEqual((await geobau.quickCommand("mach ein Video vom Bau"))?.actions, ["geobau_video"]);
});

test("Video speichern: Name aus Titel, nur MP4/WebM", () => {
  const id = geobau._testJob({ art: "bruecke", ergebnis: { art: "bruecke", titel: "Brücke über die Spree / Berlin" } });
  const r = geobau.videoSpeichern(id, Buffer.alloc(5000, 1), "video/mp4");
  assert.ok(r.ok);
  assert.match(r.name, /^Zeitraffer Brücke über die Spree Berlin \d{4}-\d\d-\d\d \d\d-\d\d\.mp4$/);
  assert.ok(fs.existsSync(r.datei));
  assert.ok(r.datei.startsWith(process.env.FRIDAY_VIDEO_FERTIG));
  assert.ok(geobau.videoSpeichern(id, Buffer.alloc(5000), "text/html").error);
  assert.ok(geobau.videoSpeichern(id, Buffer.alloc(10), "video/webm").error);
  assert.ok(geobau.videoSpeichern(99999, Buffer.alloc(5000), "video/webm").error);
});
