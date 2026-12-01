import test from "node:test";
import assert from "node:assert/strict";
import { quickCommand } from "./traden.js";

test("Traden: Sprachbefehle öffnen das Fenster", () => {
  for (const t of ["Friday, öffne Traden", "zeig mir das Trading", "öffne den Markt", "Friday öffne Markt-Radar", "traden"]) {
    assert.deepEqual(quickCommand(t)?.actions, ["traden"], t);
  }
  assert.deepEqual(quickCommand("öffne das Handelsbudget")?.actions, ["handelsbudget"]);
});

test("Traden: andere Befehle bleiben unberührt", () => {
  for (const t of ["analysiere den DAX", "öffne YouTube", "wie steht der Markt heute", "Prognose für Gold"]) {
    assert.equal(quickCommand(t), null, t);
  }
});
