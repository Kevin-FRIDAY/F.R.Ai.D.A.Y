// v12.3.0: Funde aus dem Ideen-Tresor – Bibliothek, Scout-Lizenzfilter, automatisches Abhaken.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "friday-tresor-"));
process.env.FRIDAY_DATA_DIR = tmp;
process.env.FRIDAY_MODELLE_DIR = path.join(tmp, "modelle");

const { freieModellLizenz } = await import("./wissensagenten.js");
const { bibliothekIds } = await import("./modelle.js");
const { listeWerkstattQuellen } = await import("./werkstatt-quellen.js");
const { tresorAbgleich } = await import("./friday-ausbau.js");

test("Scout lässt nur wirklich freie Modell-Lizenzen durch", () => {
  for (const l of ["CC Attribution", "CC Attribution-ShareAlike", "CC0 Public Domain"]) assert.equal(freieModellLizenz(l), true, l);
  for (const l of ["CC Attribution-NonCommercial", "CC Attribution-NonCommercial-ShareAlike", "CC Attribution-NoDerivs", "CC BY-NC 4.0", "Standard", ""]) assert.equal(freieModellLizenz(l), false, l);
});

test("15 neue Tresor-Modelle stehen in der Bibliothek, ohne Doppelte", () => {
  const ids = bibliothekIds();
  assert.equal(new Set(ids).size, ids.length);
  for (const uid of ["505241c829c540a4921533000736904e", "494788a17a7e4c6d9ea62b43e2730607", "bed59d60b4c24c528737e3a505e124c5"]) assert.ok(ids.includes(`sf-${uid}`), uid);
  assert.ok(ids.length >= 48);
});

test("Schwere und private Modelle sind als nurMac markiert", async () => {
  const { status } = await import("./modelle.js");
  const b = status().bibliothek;
  const mac = b.filter((m) => m.nurMac);
  assert.equal(mac.length, 27);
  assert.ok(mac.some((m) => m.id === "sf-2b509d1bce104224b147c81757f6f43a")); // Corvette, 1 Mio. Flächen
  assert.ok(!b.find((m) => m.id === "sf-505241c829c540a4921533000736904e").nurMac); // Mercedes läuft auch am iPhone
});

test("GitHub-Funde stehen im Werkstatt-Quellen-Katalog, GPL nur als Link", () => {
  const q = listeWerkstattQuellen();
  assert.equal(new Set(q.map((x) => x.id)).size, q.length);
  assert.ok(q.some((x) => x.url === "https://github.com/build123d/build123d"));
  assert.match(q.find((x) => x.id === "billiards").status, /Nur Link/);
});

test("Eingebaute Scout-Funde werden im Tresor abgehakt, der Rest bleibt", () => {
  const ideen = [
    { id: "a", status: "idee", bereich: "friday", titel: "Tree House", text: "Quelle: https://sketchfab.com/3d-models/none-494788a17a7e4c6d9ea62b43e2730607\n(Vorschlag von: Werkstatt-Scout)" },
    { id: "b", status: "idee", bereich: "friday", titel: "build123d/build123d", text: "Quelle: https://github.com/build123d/build123d\n" },
    { id: "c", status: "idee", bereich: "friday", titel: "Three.js r188 ist erschienen", text: "Quelle: https://github.com/mrdoob/three.js/releases/tag/r188" },
    { id: "d", status: "idee", bereich: "privat", titel: "Tree House", text: "Quelle: https://sketchfab.com/3d-models/none-494788a17a7e4c6d9ea62b43e2730607" },
  ];
  fs.writeFileSync(path.join(tmp, "ideen.json"), JSON.stringify(ideen));
  assert.equal(tresorAbgleich(), 2);
  const d = JSON.parse(fs.readFileSync(path.join(tmp, "ideen.json"), "utf8"));
  assert.deepEqual(d.map((x) => x.status), ["erledigt", "erledigt", "idee", "idee"]);
});
