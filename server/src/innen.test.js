import { test } from "node:test";
import assert from "node:assert/strict";
import { planHouse } from "./haus.js";
import { innenAntwort, rundgang } from "./innen.js";

test("ohne Haus: Friday erklärt, statt stumm zu bleiben", () => {
  const r = innenAntwort("Friday, zeig mir die Wohnung von innen", null, {});
  assert.match(r.answer, /bau mir eine Wohnung/);
  assert.equal(innenAntwort("wie spät ist es", null, {}), null);
});

test("Rundgang durch eine Wohnung: rein, Raum wählen, weiter, raus", () => {
  const bau = { id: 3, plan: planHouse("bau mir eine Wohnung mit 80 qm") };
  const liste = rundgang(bau.plan.haus);
  assert.ok(liste.length >= 5);
  let st = {};
  let r = innenAntwort("zeig mir die Wohnung von innen", bau, st); st = r.stand;
  assert.match(r.actions[0], /^werkstatt_innen:/);
  assert.match(r.answer, /ich gehe mit dir rein/);
  r = innenAntwort("zeig mir die Küche", bau, st); st = r.stand;
  const ziel = JSON.parse(r.actions[0].slice(16));
  assert.equal(bau.plan.haus.etagen.find((e) => e.nr === ziel.etage).raeume[ziel.raum].typ, "kueche");
  r = innenAntwort("nächster Raum", bau, st); st = r.stand;
  assert.notEqual(JSON.parse(r.actions[0].slice(16)).raum, ziel.raum);
  assert.equal(innenAntwort("wie viele Zimmer hat die Wohnung", bau, st), null);
  r = innenAntwort("von außen", bau, st);
  assert.deepEqual(r.actions, ["werkstatt_aussen"]);
});

test("Mehrfamilienhaus: Rundgang nur durch die erste Wohnung", () => {
  const plan = planHouse("bau mir ein Mehrfamilienhaus mit 3 Etagen");
  const liste = rundgang(plan.haus);
  assert.equal(new Set(liste.map((r) => r.whg)).size, 1);
});
