import test from "node:test";
import assert from "node:assert/strict";
import { parseHaus } from "./haus.js";

test("Wohnkomplexe mit bis zu 12 Etagen werden übernommen", () => {
  const plan = parseHaus("Baue einen Wohnkomplex mit 12 Etagen");
  assert.equal(plan.typ, "mfh");
  assert.equal(plan.etagen, 12);
  assert.equal(plan.notes.length, 0);
});

test("Mehr als 12 Etagen werden transparent auf 12 begrenzt (iPhone bleibt flüssig)", () => {
  const plan = parseHaus("Baue ein Hochhaus mit 40 Etagen");
  assert.equal(plan.etagen, 12);
  assert.ok(plan.notes.some((note) => note.includes("12 Etagen")));
});
