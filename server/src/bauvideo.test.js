// v13.4.0 (Friday 10x, Stufe 4): Bauvideo landet im Video-Studio und lässt sich per Sprache abspielen
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
process.env.FRIDAY_DATA_DIR ||= fs.mkdtempSync(path.join(os.tmpdir(), "friday-bauvideo-"));
const fertig = fs.mkdtempSync(path.join(os.tmpdir(), "friday-video-fertig-"));
process.env.FRIDAY_VIDEO_FERTIG = fertig;
const { bauvideoKopieren, bauvideoBefehl } = await import("./werkstatt.js");

test("Bauvideo wird nach ~/Friday-Video/Fertig kopiert", () => {
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), "friday-blender-"));
  fs.writeFileSync(path.join(ordner, "bauvideo.mp4"), "MP4");
  const ziel = bauvideoKopieren({ id: 1, plan: { titel: "Hängebrücke über den Retsee" } }, ordner, { datei: "bauvideo.mp4" });
  assert.ok(ziel.startsWith(fertig) && /Bauvideo Hängebrücke über den Retsee/.test(ziel));
  assert.equal(fs.readFileSync(ziel, "utf8"), "MP4");
  assert.equal(bauvideoKopieren({ id: 2, plan: {} }, ordner, { datei: "fehlt.mp4" }), "");
});

test("Sprache: Bauvideo zeigen, Zeitraffer vom Karten-Bau bleibt beim Geo-Bau", () => {
  assert.match(bauvideoBefehl("zeig mir das bauvideo").answer, /kein fertiges Bauvideo/);
  assert.equal(bauvideoBefehl("mach ein zeitraffer video vom bau", { mitKarte: true }), null);
  assert.equal(bauvideoBefehl("mach ein video"), null); // ohne Bau-Bezug: Video-Studio
  assert.equal(bauvideoBefehl("zeig mir die brücke"), null);
});
