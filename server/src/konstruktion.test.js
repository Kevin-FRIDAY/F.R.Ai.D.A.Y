import test from "node:test";
import assert from "node:assert/strict";
import { planKonstruktion } from "./konstruktion.js";

test("Turbinenwunsch erzeugt vollständige lokale Konstruktionsbaugruppen", () => {
  const plan = planKonstruktion("Friday, baue eine Axialturbine mit 3 m Durchmesser und 8 m Länge");
  assert.ok(plan);
  assert.equal(plan.konstruktion.typ, "turbine");
  assert.equal(plan.konstruktion.parameter.durchmesser, 3);
  assert.equal(plan.konstruktion.parameter.laenge, 8);
  assert.equal(plan.schritte.length, 7);
  assert.ok(plan.konstruktion.einzelteile >= 70);
  for (const step of plan.schritte) {
    assert.ok(step.teile.length >= 5, step.status);
    for (const part of step.teile) {
      assert.ok(["box", "zylinder", "rohr"].includes(part.form), part.name);
      assert.ok(Array.isArray(part.pos) && part.pos.length === 3, part.name);
      if (part.form === "box") assert.equal(part.groesse.length, 3);
      if (part.form === "rohr") assert.ok(part.punkte.length >= 2);
    }
  }
});

test("Nicht passende Wünsche werden nicht als Turbine fehlinterpretiert", () => {
  assert.equal(planKonstruktion("Baue mir ein Einfamilienhaus"), null);
  assert.equal(planKonstruktion("Erkläre mir, wie eine Turbine funktioniert"), null);
});

test("Turbinenparameter werden auf sinnvolle Grenzen begrenzt", () => {
  const plan = planKonstruktion("Erstelle eine Turbine 50 m Durchmesser und 100 m lang");
  assert.equal(plan.konstruktion.parameter.durchmesser, 8);
  assert.equal(plan.konstruktion.parameter.laenge, 18);
});
