// v7.3.0 Ingenieur-Werkstatt: Sprachbefehle ohne Claude.
import { test } from "node:test";
import assert from "node:assert/strict";
import { quickCommand } from "./zentralen.js";

test("Bauaufträge für Brücken und Pressen gehen in die Ingenieur-Werkstatt", () => {
  for (const satz of ["Friday, baue eine Hängebrücke über das Tal", "bau mir eine Bogenbrücke über den Main", "baue eine Fachwerkbrücke", "konstruiere eine hydraulische Metallpresse mit 2500 kN"]) {
    const r = quickCommand(satz, "web");
    assert.ok(r, satz);
    assert.match(r.actions[0], /^ingenieur_auftrag:/, satz);
    assert.ok(!/friday/i.test(r.actions[0]), "Weckwort wird abgeschnitten");
  }
});

test("Öffnen über den Reiter, andere Werkstatt-Befehle bleiben gleich", () => {
  assert.deepEqual(quickCommand("öffne die Ingenieur-Werkstatt", "web").actions, ["werkstatt_reiter:ingenieur"]);
  assert.deepEqual(quickCommand("öffne die Werkstatt", "web").actions, ["werkstatt_reiter:bau3d"]);
  assert.equal(quickCommand("bau mir ein Auto", "web"), null);
  assert.equal(quickCommand("was ist die Golden Gate Brücke", "web"), null);
  assert.equal(quickCommand("Hast du Metallpressen gesehen?", "web"), null);
});

test("Ohne Fenster (Telegram) kein Werkstatt-Auftrag", () => {
  assert.equal(quickCommand("baue eine Brücke", "telegram"), null);
});
