import test from "node:test";
import assert from "node:assert/strict";
import { berechneMaximalenEinsatz, pruefeRisikogrenzen } from "./revolut-x-bot.js";
import { pruefePapierauftrag, signalOf } from "./markt.js";

test("Positionsgröße hält Gebührenreserve und Positionslimit ein", () => {
  assert.equal(berechneMaximalenEinsatz(10, 20), 8);
  assert.equal(berechneMaximalenEinsatz(100, 20), 8);
  assert.equal(berechneMaximalenEinsatz(1, 20), 0);
  assert.equal(berechneMaximalenEinsatz(-5, 20), 0);
  assert.equal(berechneMaximalenEinsatz(100, Number.NaN), 0);
});

test("Risikoprüfung akzeptiert nur gültige Budget- und Positionswerte", () => {
  assert.equal(pruefeRisikogrenzen({ budget: 100, verlustLimit: 10, einsatz: 80, investiert: 20, offenePositionen: 2, tradesHeute: 3 }).ok, true);
  assert.equal(pruefeRisikogrenzen({ budget: 100, verlustLimit: 10, einsatz: 90, investiert: 20 }).ok, false);
  assert.equal(pruefeRisikogrenzen({ budget: 100, verlustLimit: 101, einsatz: 90 }).ok, false);
  assert.equal(pruefeRisikogrenzen({ budget: 100, verlustLimit: 10, einsatz: -1 }).ok, false);
  assert.equal(pruefeRisikogrenzen({ budget: 100, verlustLimit: 10, einsatz: 90, offenePositionen: 5 }).ok, false);
  assert.equal(pruefeRisikogrenzen({ budget: 100, verlustLimit: 10, einsatz: 90, tradesHeute: 10 }).ok, false);
  assert.equal(pruefeRisikogrenzen({ budget: 100, verlustLimit: 10, einsatz: Infinity }).ok, false);
});

test("Paper-Trading-Signale haben klare Schwellen", () => {
  assert.equal(signalOf({ hoeher: 70, anzahl: 100 }), "kaufen");
  assert.equal(signalOf({ hoeher: 30, anzahl: 100 }), "verkaufen");
  assert.equal(signalOf({ hoeher: 50, anzahl: 100 }), "abwarten");
});

test("Paper-Aufträge weisen ungültige Kurse und Bestände zurück", () => {
  assert.equal(pruefePapierauftrag({ asset: "bitcoin", richtung: "kaufen", preis: 50000, cash: 10000 }).betrag, 1000);
  assert.equal(pruefePapierauftrag({ asset: "gold", richtung: "kaufen", preis: 0, cash: 10000 }).ok, false);
  assert.equal(pruefePapierauftrag({ asset: "bitcoin", richtung: "kaufen", preis: 50000, cash: 0 }).ok, false);
  assert.equal(pruefePapierauftrag({ asset: "bitcoin", richtung: "verkaufen", preis: 50000, bestand: 0 }).ok, false);
  assert.equal(pruefePapierauftrag({ asset: "bitcoin", richtung: "verkaufen", preis: 50000, bestand: 0.1 }).menge, 0.1);
  assert.equal(pruefePapierauftrag({ asset: "bitcoin", richtung: "short", preis: 50000 }).ok, false);
  assert.equal(pruefePapierauftrag({ asset: "unknown", richtung: "kaufen", preis: 1, cash: 10 }).ok, false);
});

test("Ungültige Prognosewerte erzeugen kein Kauf- oder Verkaufssignal", () => {
  assert.equal(signalOf({ hoeher: 1, anzahl: 0 }), "abwarten");
  assert.equal(signalOf({ hoeher: 101, anzahl: 100 }), "abwarten");
  assert.equal(signalOf({ hoeher: NaN, anzahl: 100 }), "abwarten");
});
