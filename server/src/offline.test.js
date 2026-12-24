import test from "node:test";
import assert from "node:assert/strict";

test("v11.9.3: Füllwort vor einem Befehl", async () => {
  const { normalize } = await import("./offline.js");
  assert.equal(normalize("Okay zeig mir das IKEA in 3-D"), "das ikea in 3-d");
  assert.equal(normalize("Okay, jetzt bau mir eine Brücke"), "bau mir eine brücke");
  assert.equal(normalize("zeige mir Berlin"), "berlin");
  assert.equal(normalize("okay"), "okay");
  assert.equal(normalize("ok danke"), "ok danke");
});
