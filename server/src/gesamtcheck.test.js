// v13.3.0 Gesamt-Check: kleine Fehler aus Fridays Logbuch am Mac (24./25.12.2026)
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
process.env.FRIDAY_DATA_DIR ||= fs.mkdtempSync(path.join(os.tmpdir(), "friday-gesamtcheck-"));
const { istOffline } = await import("./herzschlag.js");
const { weitWeg } = await import("./geobau.js");

test("Herzschlag: kein Internet ist kein Fehler (Wissens-Wachstum zählte 15× als Fehler)", () => {
  assert.equal(istOffline(new Error("Wikipedia ist gerade nicht erreichbar (Internet?)")), true);
  assert.equal(istOffline(Object.assign(new Error("fetch failed"), { cause: { code: "ENOTFOUND" } })), true);
  assert.equal(istOffline(new Error("Datei kaputt")), false);
});

test("Geo-Bau: Marker weit weg von zu Hause wird angesagt (alter Google-Maps-Tab in Schottland)", async () => {
  const heim = async () => ({ lat: 52.55, lon: 13.63 });
  assert.match(await weitWeg({ lat: 56.576, lon: -4.48 }, heim), /1\.250 Kilometer.*Vereinigtes Königreich/);
  assert.equal(await weitWeg({ lat: 52.52, lon: 13.4 }, heim), "");
  assert.equal(await weitWeg({ lat: 56.5, lon: -4.4 }, async () => null), "");
});

test("update.sh räumt Programm-Dateien weg, die es nicht mehr gibt (eve-*.js)", () => {
  const sh = fs.readFileSync(new URL("../../update.sh", import.meta.url), "utf8");
  assert.match(sh, /server\/src\/\*\.js/);
  assert.match(sh, /\[ -e "\$NEW\/server\/src\/\$\(basename "\$f"\)" \] \|\| rm -f "\$f"/);
});
