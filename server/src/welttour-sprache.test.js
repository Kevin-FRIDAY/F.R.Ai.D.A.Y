// v5.2.0: Lagezentrum nur per Sprache – Start, Pause, Weiter, Zoomen, Schließen.
import test from "node:test";
import assert from "node:assert/strict";
import { quickCommand } from "./welttour.js";

const a = (t, ch = "test") => quickCommand(t, ch)?.actions || null;

test("Welt-Runde starten", () => {
  assert.deepEqual(a("Friday, starte Weltrunde", "s1"), ["weltgeschehen", "welttour"]);
  assert.deepEqual(a("zeig mir, was in der Welt passiert", "s2"), ["weltgeschehen", "welttour"]);
});

test("Pause und weiter nur während der Runde", () => {
  assert.equal(a("Pause", "p0"), null);
  a("starte Weltrunde", "p1");
  assert.deepEqual(a("Pause", "p1"), ["welttour_pause"]);
  assert.deepEqual(a("mach weiter", "p1"), ["welttour_fortsetzen"]);
  assert.deepEqual(a("weiter", "p1"), ["welttour_weiter"]);
});

test("Schließen ohne Knopf", () => {
  for (const t of ["Friday, schließen", "schließ das Lagezentrum", "Globus zu", "zurück zum Start", "mach zu"]) {
    assert.deepEqual(a(t), ["welttour_stopp", "schliessen"], t);
  }
  // v5.3.2: weitere Varianten
  for (const t of ["Friday, schließ den Globus", "Friday, schließt den Globus", "schließ bitte den Globus", "mach den Globus zu",
    "mach das Lagezentrum aus", "kannst du den Globus schließen", "Globus aus", "mach den Globus weg", "schließ die Weltkarte"]) {
    assert.deepEqual(a(t), ["welttour_stopp", "schliessen"], t);
  }
  assert.equal(a("mach die Musik aus"), null);
  assert.equal(a("beende den Timer"), null);
  assert.equal(a("schließ die Tür"), null);
  assert.equal(a("mach das Licht aus"), null);
  assert.deepEqual(a("beende die Weltrunde"), ["welttour_stopp"]);
});

test("Zoomen per Sprache", () => {
  assert.deepEqual(a("zoom rein"), ["globus_zoom:rein"]);
  assert.deepEqual(a("weiter weg"), ["globus_zoom:raus"]);
  assert.deepEqual(a("zeig mir die ganze Welt"), ["globus_zoom:welt"]);
});
