import test from "node:test";
import assert from "node:assert/strict";
import { priorisiere } from "./taktik.js";

test("Tactical Intelligence priorisiert wichtige heutige Hinweise vor normalen Morgen-Hinweisen", () => {
  const r = priorisiere([
    { wann: "morgen", wichtig: false, text: "Morgen Routine." },
    { wann: "heute", wichtig: true, text: "Heute Frostwarnung." },
  ], { modus: "Feierabend" });
  assert.equal(r.punkte[0].titel, "Heute Frostwarnung.");
  assert.equal(r.punkte[0].stufe, "jetzt");
  assert.equal(r.jetzt, 1);
  assert.equal(r.punkte[1].stufe, "beobachten");
});

test("Tactical Intelligence kennzeichnet Hinweise ohne Dringlichkeit als Beobachtung", () => {
  const r = priorisiere([{ wann: "bald", wichtig: false, text: "Bei Gelegenheit prüfen." }], {});
  assert.equal(r.punkte[0].stufe, "beobachten");
  assert.equal(r.automatischAusgefuehrt, false);
});

test("Tactical Intelligence liefert bei fehlenden Quellen keinen erfundenen Handlungsbedarf", () => {
  const r = priorisiere([], {});
  assert.equal(r.anzahl, 0);
  assert.match(r.empfehlung, /kein Handlungsbedarf/);
  assert.deepEqual(r.punkte, []);
});
