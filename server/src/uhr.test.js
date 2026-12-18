// v6.10.0: Apple Watch – Ziel aus dem Satz und kurze Ansage für die Uhr.
import test from "node:test";
import assert from "node:assert/strict";
import { zielAusText, uhrAnsage, zeigtWas } from "./uhr.js";

test("Ziel aus dem Satz", () => {
  assert.deepEqual(zielAusText("zeig mir das Weltgeschehen am Mac"), { ziel: "mac", text: "zeig mir das Weltgeschehen" });
  assert.deepEqual(zielAusText("Zeig mir die Route aufs Handy"), { ziel: "iphone", text: "Zeig mir die Route" });
  assert.deepEqual(zielAusText("öffne auf dem iPhone die Satelliten"), { ziel: "iphone", text: "öffne die Satelliten" });
  assert.deepEqual(zielAusText("wie spät ist es"), { ziel: "alle", text: "wie spät ist es" });
  assert.equal(zielAusText("erzähl was über Macbeth").ziel, "alle");
});

test("Kurze Ansage", () => {
  assert.equal(uhrAnsage("Es ist 12 Uhr."), "Es ist 12 Uhr.");
  const lang = "Erster Satz. Zweiter Satz. Dritter Satz mit viel mehr Inhalt. Vierter Satz.";
  assert.equal(uhrAnsage(lang, { bildschirm: true, geraete: ["iphone"] }), "Erster Satz. Zweiter Satz. Den Rest zeige ich dir am Handy.");
  assert.match(uhrAnsage(lang), /^Erster Satz\. Zweiter Satz\. Mehr sage ich dir/);
  assert.equal(uhrAnsage("Das Weltgeschehen ist offen.", { zeigt: true, bildschirm: true, ziel: "mac" }), "Das Weltgeschehen ist offen. Schau auf den Mac.");
  assert.equal(uhrAnsage("", { zeigt: true, bildschirm: true, geraete: ["mac", "iphone"] }), "Erledigt, Boss. Schau aufs Handy oder auf den Mac.");
  assert.equal(uhrAnsage("", {}), "Erledigt, Boss.");
  assert.equal(uhrAnsage("Welches Land?", { zeigt: true }), "Welches Land? Öffne Friday am Handy, dann zeige ich es dir dort.");
});

test("Was zeigt etwas auf dem Bildschirm", () => {
  assert.equal(zeigtWas({ actions: ["offline"] }), false);
  assert.equal(zeigtWas({ actions: ["weltgeschehen", "zuhoeren"] }), true);
  assert.equal(zeigtWas({}), false);
});
