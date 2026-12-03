import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// Offline-Tests für die 3D-Engine: Katalog, Programmauswahl und Projektlebenszyklus.
// Werkstatt- und Datenordner liegen im Temp-Verzeichnis, damit der Test nichts im echten Friday anfasst.
process.env.FRIDAY_WERKSTATT_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "friday-werkstatt-test-"));
process.env.FRIDAY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "friday-data-test-"));

const { erkenneArt, analysiere, aufgabenListe, erstelleProjekt, listeProjekte, holeProjekt, PROGRAMME, BEREICHE } =
  await import("./engine3d.js");

test("Katalog: 70 Programme, 12 Bereiche, keine doppelten IDs", () => {
  assert.equal(PROGRAMME.length, 70);
  assert.equal(BEREICHE.length, 12);
  const ids = PROGRAMME.map((p) => p.id);
  assert.equal(new Set(ids).size, 70);
  for (const p of PROGRAMME) {
    assert.ok(p.name && p.url && p.lizenz && p.kosten && p.mac && p.friday && p.kann, p.id);
    assert.ok(BEREICHE.includes(p.bereich), p.id);
  }
});

test("Projektart aus Sprache erkennen", () => {
  assert.equal(erkenneArt("Baue ein Flugzeug mit Tragflächen").id, "flugzeug");
  assert.equal(erkenneArt("Konstruiere einen Roboter-Greifer").id, "roboter");
  assert.equal(erkenneArt("Entwirf ein Haus mit Dach").id, "gebaeude");
  assert.equal(erkenneArt("Bau eine Turbine").id, "turbine");
  assert.equal(erkenneArt("Mach etwas Schönes").id, "erfindung");
});

test("Programmauswahl: Aufgabe wird vor die Projektart-Programme gestellt", () => {
  const r = analysiere("Konstruiere ein Flugzeug und prüfe die Festigkeit");
  assert.equal(r.art.id, "flugzeug");
  assert.ok(Array.isArray(r.vorschlag) && r.vorschlag.length > 0);
  assert.equal(r.vorschlag[0].id, "calculix");
  assert.equal(r.vorschlag[0].grund, "Festigkeit/Belastung");
  for (const v of r.vorschlag) {
    assert.ok(v.name && v.status && v.text, v.id);   // echter Verfuegbarkeits-Status, keine erfundenen Live-Daten
    assert.equal(v.nutzbar, false);                  // im Test ist kein Programm installiert
  }
  assert.match(r.satz, /einsatzbereit/);
});

test("Aufgabenliste: 7 Aufgaben mit Programznamen", () => {
  const liste = aufgabenListe();
  assert.equal(liste.length, 7);
  assert.deepEqual(liste.map((a) => a.id), ["bauen", "fem", "netz", "openscad", "slicen", "blender", "freecad"]);
  for (const a of liste) assert.ok(a.name, a.id);
});

test("Projekt anlegen: Ordnerstruktur, Protokoll, Version, Auffindbarkeit", () => {
  const plan = { titel: "Lagerschale", schritte: [{ status: "roh", sagen: "Schale", teile: [{ name: "Schale", form: "box" }] }] };
  const r = erstelleProjekt({ name: "Lagerschale", beschreibung: "Testprojekt", plan });
  assert.equal(r.ok, true);
  const pr = r.projekt;
  assert.equal(pr.teile, 1);
  assert.ok(pr.versionen.length >= 1);
  assert.ok(pr.protokoll.some((e) => e.ok));
  const dir = path.join(process.env.FRIDAY_WERKSTATT_DIR, "Projekte", pr.id);
  for (const d of ["modell", "teile", "zeichnungen", "export", "simulation", "versionen"]) {
    assert.ok(fs.statSync(path.join(dir, d)).isDirectory(), d);
  }
  assert.ok(fs.existsSync(path.join(dir, "plan.json")));
  assert.ok(fs.existsSync(path.join(dir, "projekt.json")));
  assert.equal(holeProjekt(pr.id).name, "Lagerschale");
  assert.equal(holeProjekt(pr.id).art, "Individuelle Erfindungen und Sonderkonstruktionen");
  assert.ok(listeProjekte().some((k) => k.id === pr.id));
  assert.equal(holeProjekt("gibt-es-nicht"), null);
});

test("Projekt anlegen lehnt fehlerhafte Baupläne ab", () => {
  assert.match(erstelleProjekt({}).error, /Kein Bauplan/);
  assert.match(erstelleProjekt({ plan: { schritte: [{ status: "x" }] } }).error, /keine Bauteile/);
  const gross = { plan: { schritte: [{ teile: Array.from({ length: 1201 }, (_, i) => ({ nr: i })) }] } };
  assert.match(erstelleProjekt(gross).error, /1200/);
});
