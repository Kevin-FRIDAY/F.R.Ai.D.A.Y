import test from "node:test";
import assert from "node:assert/strict";
import { berechneMaximalenEinsatz, pruefeRisikogrenzen, rundeMenge, signaturText, sicherNichtAusgefuehrt, mussPausieren, wartezeitNachStoerung, verbucheVerkauf } from "./revolut-x-bot.js";
import { signalOf } from "./markt.js";

test("Positionsgröße hält Gebührenreserve und Positionslimit ein", () => {
  assert.equal(berechneMaximalenEinsatz(10, 20), 5); // v5.8.0: höchstens 25 % des Budgets je Position
  assert.equal(berechneMaximalenEinsatz(100, 20), 5);
  assert.equal(berechneMaximalenEinsatz(1, 20), 0);
  assert.equal(berechneMaximalenEinsatz(-5, 20), 0);
  assert.equal(berechneMaximalenEinsatz(100, Number.NaN), 0);
});

test("Risikoprüfung akzeptiert nur gültige Budget- und Positionswerte", () => {
  assert.equal(pruefeRisikogrenzen({ budget: 100, verlustLimit: 10, einsatz: 80, investiert: 20, offenePositionen: 2, tradesHeute: 3 }).ok, true);
  assert.equal(pruefeRisikogrenzen({ budget: 100, verlustLimit: 10, einsatz: 90, investiert: 20 }).ok, false);
  assert.equal(pruefeRisikogrenzen({ budget: 100, verlustLimit: 101, einsatz: 90 }).ok, false);
  assert.equal(pruefeRisikogrenzen({ budget: 100, verlustLimit: 10, einsatz: -1 }).ok, false);
  assert.equal(pruefeRisikogrenzen({ budget: 100, verlustLimit: 10, einsatz: 90, offenePositionen: 6 }).ok, true); // v1.202.0: bis zu 7 Positionen
  assert.equal(pruefeRisikogrenzen({ budget: 100, verlustLimit: 10, einsatz: 90, offenePositionen: 7 }).ok, false);
  assert.equal(pruefeRisikogrenzen({ budget: 100, verlustLimit: 10, einsatz: 90, tradesHeute: 10 }).ok, false);
  assert.equal(pruefeRisikogrenzen({ budget: 100, verlustLimit: 10, einsatz: Infinity }).ok, false);
});

test("Marktprognose-Signale haben klare Schwellen", () => {
  assert.equal(signalOf({ hoeher: 70, anzahl: 100 }), "kaufen");
  assert.equal(signalOf({ hoeher: 30, anzahl: 100 }), "verkaufen");
  assert.equal(signalOf({ hoeher: 50, anzahl: 100 }), "abwarten");
});

test("Verkaufsmenge wird auf die Schrittweite abgerundet (v1.204.0)", () => {
  assert.equal(rundeMenge(0.00597035, 0.0001), "0.0059");
  assert.equal(rundeMenge(0.00597035, 0.00000001), "0.00597035");
  assert.equal(rundeMenge(629430.7, 1), "629430");
  assert.equal(rundeMenge(0.134869999, 0), "0.13486999");
  assert.equal(rundeMenge(0, 0.01), "0");
  assert.equal(rundeMenge(100, 1), "100");
  assert.equal(rundeMenge(2.5, 0.5), "2.5");
});

test("v2.5.1: Signatur nutzt Pfad + Abfrage ohne Fragezeichen", () => {
  assert.equal(signaturText("1", "GET", "/api/1.0/orders/historical?symbols=TON-EUR&limit=5"), "1GET/api/1.0/orders/historicalsymbols=TON-EUR&limit=5");
  assert.equal(signaturText("1", "POST", "/api/1.0/orders", "{}"), "1POST/api/1.0/orders{}");
});

test("v2.5.1: abgebrochener Auftrag ohne Füllung gilt sicher als nicht ausgeführt", () => {
  assert.equal(sicherNichtAusgefuehrt({ status: "cancelled", filled_quantity: "0", reject_reason: "cancelled_ioc_slippage_protection" }), true);
  assert.equal(sicherNichtAusgefuehrt({ status: "rejected", filled_quantity: "0" }), true);
  assert.equal(sicherNichtAusgefuehrt({ status: "cancelled", filled_quantity: "0.5" }), false);
  assert.equal(sicherNichtAusgefuehrt({ status: "new", filled_quantity: "0" }), false);
  assert.equal(sicherNichtAusgefuehrt(null), false);
});

test("v3.3.7: kurze Störungen pausieren den Bot nicht", () => {
  assert.equal(mussPausieren(Error("Kursdaten sind gerade nicht verfügbar."), null), false);
  assert.equal(mussPausieren(Object.assign(Error("fetch failed"), {}), null), false);
  assert.equal(mussPausieren(Object.assign(Error("Revolut X antwortet mit Fehler 503"), { status: 503 }), null), false);
  assert.equal(mussPausieren(Object.assign(Error("Revolut X antwortet mit Fehler 422"), { status: 422 }), null), false);
});

test("v3.3.7: Geld-Sicherungen pausieren weiterhin", () => {
  assert.equal(mussPausieren(Error("fetch failed"), { symbol: "TON-EUR" }), true); // unklarer Auftrag offen
  assert.equal(mussPausieren(Object.assign(Error("x"), { pausieren: true }), null), true);
  assert.equal(mussPausieren(Error("Echtgeldhandel ist aus Sicherheitsgründen gesperrt."), null), true);
  assert.equal(mussPausieren(Object.assign(Error("Fehler 401"), { status: 401 }), null), true);
});

test("v3.3.7: Wartezeit wächst und ist auf 15 Min. begrenzt", () => {
  assert.equal(wartezeitNachStoerung(1), 60000);
  assert.equal(wartezeitNachStoerung(3), 240000);
  assert.equal(wartezeitNachStoerung(10), 900000);
});

test("v3.5.0: Gewinn geht ins Guthaben, Einsatz zurück ins Handelsgeld", () => {
  const r = verbucheVerkauf(5, 10.6, 10);
  assert.ok(Math.abs(r.einsatz - 15) < 1e-9);
  assert.ok(Math.abs(r.guthabenPlus - 0.6) < 1e-9);
});

test("v3.5.0: Verlust wird nicht aus dem Guthaben genommen", () => {
  const r = verbucheVerkauf(5, 9.5, 10);
  assert.ok(Math.abs(r.einsatz - 14.5) < 1e-9);
  assert.equal(r.guthabenPlus, 0);
});
