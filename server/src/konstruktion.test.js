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

test("v15.9.0: Windkraftpark wird lokal gebaut statt leerem Bauplan", () => {
  const p = planKonstruktion("Windkraftpark mit drei Windkraftanlagen");
  assert.match(p.titel, /Windpark mit 3 Windkraftanlagen/);
  const teile = p.schritte.flatMap((s) => s.teile);
  assert.equal(teile.filter((t) => /^Maschinenhaus/.test(t.name)).length, 3);
  assert.equal(teile.filter((t) => /^Rotorblatt \d \(Spitze\)/.test(t.name)).length, 9);
  assert.ok(p.kennzahlen.some((k) => k.label === "Parkleistung"));
  assert.equal(planKonstruktion("Baue 5 Windräder offshore in der Nordsee").konstruktion.parameter.anlagen, 5);
  assert.match(planKonstruktion("bau mir eine Windkraftanlage").titel, /^Windkraftanlage$/);
  assert.equal(planKonstruktion("Erkläre mir den Wind"), null);
  // Blattspitze bleibt mindestens 30 m über dem Boden
  const k = planKonstruktion("Baue eine Windkraftanlage mit 200 m Rotordurchmesser und 60 m Nabenhöhe").konstruktion.parameter;
  assert.ok(k.nabenhoehe - k.rotordurchmesser / 2 >= 30);
});
