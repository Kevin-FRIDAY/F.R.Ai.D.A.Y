import test from "node:test";
import assert from "node:assert/strict";
import { imLand } from "./landname.js";
import { COUNTRIES } from "./lagezentrum.js";

const land = (name) => COUNTRIES.find((c) => c.name === name);

test("Welt-Runde sagt das Land im richtigen Fall", () => {
  assert.equal(imLand(land("Vereinigte Staaten")), "in den USA");
  assert.equal(imLand(land("Vereinigtes Königreich")), "in Großbritannien");
  assert.equal(imLand(land("Russland")), "in Russland");
  assert.equal(imLand(land("Schweiz")), "in der Schweiz");
  assert.equal(imLand(land("Türkei")), "in der Türkei");
  assert.equal(imLand(land("Niederlande")), "in den Niederlanden");
  assert.equal(imLand(land("Iran")), "im Iran");
  assert.equal(imLand(land("Kongo (Dem. Rep.)")), "in der Demokratischen Republik Kongo");
  for (const c of COUNTRIES) assert.match(imLand(c), /^(in|im) \S/);
});
