import test from "node:test";
import assert from "node:assert/strict";
import { parseHaus } from "./haus.js";

test("Wohnkomplexe mit bis zu 40 Etagen werden übernommen", () => {
  const plan = parseHaus("Baue einen Wohnkomplex mit 40 Etagen");
  assert.equal(plan.typ, "mfh");
  assert.equal(plan.etagen, 40);
  assert.equal(plan.notes.length, 0);
});

test("Mehr als 40 Etagen werden transparent auf 40 begrenzt", () => {
  const plan = parseHaus("Baue ein Hochhaus mit 60 Etagen");
  assert.equal(plan.etagen, 40);
  assert.ok(plan.notes.some((note) => note.includes("40 Etagen")));
});
