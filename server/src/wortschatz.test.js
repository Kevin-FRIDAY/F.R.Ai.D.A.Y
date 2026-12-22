// Tests für Fridays Wortschatz und Redefluss (v9.6.0).
import { test } from "node:test";
import assert from "node:assert/strict";
import { sag, smalltalkPlus, redeflussText, SAETZE } from "./wortschatz.js";

test("sag() setzt Namen ein und wiederholt sich nicht direkt", () => {
  let vorher = sag("offen", { app: "Safari" });
  assert.match(vorher, /Safari/);
  for (let i = 0; i < 40; i++) { const x = sag("offen", { app: "Safari" }); assert.notEqual(x, vorher); vorher = x; }
  for (const [art, liste] of Object.entries(SAETZE)) assert.ok(liste.length >= 3, art);
});

test("Smalltalk ohne Claude: Abschied, wieder da, bist du da", () => {
  assert.match(smalltalkPlus("tschüss", { n: "Kevin" }), /Kevin|brillant/);
  assert.ok(smalltalkPlus("ich bin wieder da"));
  assert.ok(smalltalkPlus("bist du da"));
  assert.ok(smalltalkPlus("guten morgen"));
  assert.equal(smalltalkPlus("morgen"), null);
  assert.equal(smalltalkPlus("wie wird das wetter"), null);
});

test("Redefluss-Regeln für Claude", () => {
  const t = redeflussText("Boss");
  for (const w of ["Wortschatz", "übrigens", "zum Beispiel", "höchstens einmal"]) assert.ok(t.includes(w), w);
});
