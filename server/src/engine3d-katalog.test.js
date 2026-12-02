// v2.9.0: 3D-Engine mit 70 Programmen (Beitrag aus friday-beitraege). Prüft Vollständigkeit und Ehrlichkeit.
import test from "node:test";
import assert from "node:assert/strict";
import os from "node:os";
import fs from "node:fs";
import path from "node:path";

process.env.FRIDAY_WERKSTATT_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "e3d70-"));
const e3d = await import("./engine3d.js");

test("70 Programme, eindeutige ids und Nummern 1–70", () => {
  const u = e3d.uebersicht();
  assert.equal(u.programme.length, 70);
  assert.equal(new Set(u.programme.map((p) => p.id)).size, 70);
  assert.deepEqual(u.programme.map((p) => p.nr), Array.from({ length: 70 }, (_, i) => i + 1));
  assert.equal(u.zaehler.gesamt, 70);
});

test("die bisherigen 30 bleiben unverändert vorne", () => {
  const u = e3d.uebersicht();
  assert.equal(u.programme[0].id, "blender");
  assert.equal(u.programme[29].id, "librecad");
  assert.equal(u.programme.find((p) => p.id === "cadquery").aufgabe, "bauen");
});

test("12 Bereiche, jedes Programm hat einen gültigen Bereich", () => {
  const u = e3d.uebersicht();
  assert.equal(u.bereiche.length, 12);
  for (const p of u.programme) assert.ok(u.bereiche.includes(p.bereich), `${p.id}: ${p.bereich}`);
});

test("Ehrlichkeit: neue Programme rechnen nur, wenn Friday sie wirklich nutzt", () => {
  const neu = e3d.uebersicht().programme.slice(30);
  const rechnet = neu.filter((p) => p.friday === "rechnet").map((p) => p.id);
  assert.deepEqual(rechnet, ["gmsh"]);
  for (const p of neu) assert.equal(p.aufgabe, undefined, `${p.id} darf keine Aufgabe auslösen`);
});

test("nichts ist installiert ohne Erkennung, Konto-Programme bleiben aus", () => {
  const u = e3d.uebersicht();
  assert.ok(u.programme.every((p) => p.status !== "installiert"));
  for (const id of ["speckle", "materials_project", "meshy"]) assert.ok(["konto", "browser"].includes(u.programme.find((p) => p.id === id).status), id);
});

test("neue Projektarten und Programmauswahl", () => {
  assert.equal(e3d.erkenneArt("bau mir ein Segelboot mit Kiel").id, "schiff");
  assert.equal(e3d.erkenneArt("bau mir eine Turbine").id, "turbine");
  assert.equal(e3d.erkenneArt("konstruiere ein Schiff").id, "schiff");
  assert.equal(e3d.erkenneArt("ich will einen 3D-Scan von meinem Helm").id, "scan");
  const a = e3d.analysiere("Tragfläche mit NACA-Profil");
  assert.ok(a.vorschlag.some((v) => v.id === "openvsp"));
  const g = e3d.analysiere("Haus mit Heizlast berechnen");
  assert.ok(g.vorschlag.some((v) => v.id === "energyplus"));
});
