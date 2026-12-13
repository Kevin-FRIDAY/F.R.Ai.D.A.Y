import test from "node:test";
import assert from "node:assert/strict";
import { quickCommand } from "./traden.js";

test("Traden: Sprachbefehle öffnen das Fenster", () => {
  for (const t of ["Friday, öffne Traden", "zeig mir das Trading", "öffne den Markt", "Friday öffne Markt-Radar", "traden"]) {
    assert.deepEqual(quickCommand(t)?.actions, ["traden"], t);
  }
  assert.deepEqual(quickCommand("öffne das Handelsbudget")?.actions, ["handelsbudget"]);
});

test("Traden: andere Befehle bleiben unberührt", () => {
  for (const t of ["analysiere den DAX", "öffne YouTube", "wie steht der Markt heute", "Prognose für Gold"]) {
    assert.equal(quickCommand(t), null, t);
  }
});

test("Traden v6.4.0: Bericht-Befehle erzählen das Lagebild", async () => {
  const { istBericht, berichtCommand } = await import("./traden.js");
  for (const t of ["Friday, wie läuft das Traden?", "was machst du beim Traden", "was macht der Bot", "erzähl mir vom Trading", "wie läuft der Handel", "Handelsbericht", "was siehst du am Kryptomarkt"]) assert.ok(istBericht(t), t);
  for (const t of ["wie steht der Markt heute", "öffne Traden", "analysiere den DAX", "wie läuft die Waschmaschine"]) assert.ok(!istBericht(t), t);
  const r = await berichtCommand("wie läuft das traden", async () => ({ text: "Ich beobachte 4 Märkte.", naechstes: ["Friday wartet."] }));
  assert.match(r.answer, /4 Märkte.*Als Nächstes: Friday wartet/);
  const f = await berichtCommand("wie läuft das traden", async () => { throw Error("offline"); });
  assert.match(f.answer, /nicht an die Kurse/);
});
