import { test } from "node:test";
import assert from "node:assert/strict";
import { werteAusKurzbefehl, werteAusAutoExport, empfangAuswerten, zusammenfassen } from "./gesundheit-empfang.js";

test("Kurzbefehl: fertige Zahlen, deutsches Komma, Tausenderpunkt", () => {
  assert.deepEqual(werteAusKurzbefehl({ steps: "8.432", sleepHours: "7,5", restingHeartRate: 58 }), { schritte: 8432, schlaf_stunden: 7.5, ruhepuls: 58 });
});

test("Kurzbefehl: rohe Proben-Listen werden zusammengezählt bzw. gemittelt", () => {
  const w = werteAusKurzbefehl({ steps: "120\n340\n1.002\n55", heartRate: "60\n80\n70", flights: ["2", "3"] });
  assert.equal(w.schritte, 1517);
  assert.equal(w.herzfrequenz, 70);
  assert.equal(w.stockwerke, 5);
});

test("Schlaf in Sekunden, Minuten oder Stunden", () => {
  assert.equal(zusammenfassen("schlaf_stunden", "3600\n7200\n14400"), 7);
  assert.equal(zusammenfassen("schlaf_stunden", "90 min\n300 min"), 6.5);
  assert.equal(zusammenfassen("schlaf_stunden", "7,25"), 7.3);
});

test("Einheiten und Unsinn", () => {
  assert.equal(zusammenfassen("distanz_km", "5400 m"), 5.4);
  assert.equal(zusammenfassen("sauerstoff", "0,97"), 97);
  assert.equal(zusammenfassen("ruhepuls", "999"), undefined);
  assert.equal(zusammenfassen("schritte", ""), undefined);
});

test("Unbekannte Felder werden ignoriert, leerer Körper → nichts", () => {
  assert.deepEqual(werteAusKurzbefehl({ foo: 3, quelle: "uhr" }), {});
  const r = empfangAuswerten({});
  assert.equal(r.quelle, "Kurzbefehl");
  assert.deepEqual(r.tage[0].werte, {});
});

test("Kurzbefehl mit Tag", () => {
  const r = empfangAuswerten({ tag: "2027-01-01", steps: 4000 });
  assert.equal(r.tage[0].tag, "2027-01-01");
});

test("Health Auto Export: mehrere Tage und Metriken", () => {
  const body = { data: { metrics: [
    { name: "step_count", units: "count", data: [{ date: "2027-01-01 10:00:00 +0100", qty: 3000 }, { date: "2027-01-01 18:00:00 +0100", qty: 2500 }, { date: "2027-01-02 09:00:00 +0100", qty: 800 }] },
    { name: "sleep_analysis", units: "hr", data: [{ date: "2027-01-02 07:00:00 +0100", totalSleep: 7.2 }] },
    { name: "heart_rate", units: "count/min", data: [{ date: "2027-01-02 08:00:00 +0100", Min: 50, Avg: 64, Max: 110 }] },
    { name: "walking_running_distance", units: "km", data: [{ date: "2027-01-01 12:00:00 +0100", qty: 4.2 }] },
  ] } };
  const t = werteAusAutoExport(body);
  assert.equal(t["2027-01-01"].schritte, 5500);
  assert.equal(t["2027-01-01"].distanz_km, 4.2);
  assert.equal(t["2027-01-02"].schritte, 800);
  assert.equal(t["2027-01-02"].schlaf_stunden, 7.2);
  assert.equal(t["2027-01-02"].herzfrequenz, 64);
  assert.equal(empfangAuswerten(body).quelle, "Health Auto Export");
});
