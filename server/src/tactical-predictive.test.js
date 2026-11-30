import test from "node:test";
import assert from "node:assert/strict";
import { matrixRechnen, simSparen, zufall } from "./entscheiden.js";
import { muster, vorhersageAus } from "./kontext.js";

test("Tactical Intelligence: Entscheidungs-Matrix bewertet Optionen nachvollziehbar", () => {
  const r = matrixRechnen({
    optionen: ["Option A", "Option B", "Option C"],
    kriterien: [{ name: "Kosten", gewicht: 5 }, { name: "Nutzen", gewicht: 4 }],
    werte: {
      "Option A": { Kosten: 9, Nutzen: 5 },
      "Option B": { Kosten: 5, Nutzen: 9 },
      "Option C": { Kosten: 3, Nutzen: 4 },
    },
  });
  assert.equal(r.sieger, "Option A");
  assert.equal(r.rangliste.length, 3);
  assert.ok(r.rangliste.every((x) => x.punkte >= 0 && x.punkte <= 100));
  assert.equal(r.robust, false);
  assert.ok(r.kipp.length > 0);
});

test("Tactical Intelligence: ungültige Entscheidungsgrundlage wird abgelehnt", () => {
  assert.match(matrixRechnen({ optionen: ["Nur eine Option"], kriterien: ["Preis"] }).error, /mindestens 2/);
  assert.match(matrixRechnen({ optionen: ["A", "B"], kriterien: [] }).error, /mindestens ein Kriterium/);
});

test("Predictive Intelligence: Nullrendite ergibt exakt die Einzahlungen", () => {
  const r = simSparen({ monatlich: 125, jahre: 4, start: 300, rendite: 0, schwankung: 0 });
  assert.equal(r.eingezahlt, 6300);
  assert.equal(r.p10, 6300);
  assert.equal(r.p50, 6300);
  assert.equal(r.p90, 6300);
  assert.equal(r.verlustRisiko, 0);
});

test("Predictive Intelligence: Monte-Carlo-Ergebnis ist bei gleichem Seed reproduzierbar", () => {
  const a = simSparen({ monatlich: 80, jahre: 8, start: 500, rendite: 4, schwankung: 12 }, zufall(1234));
  const b = simSparen({ monatlich: 80, jahre: 8, start: 500, rendite: 4, schwankung: 12 }, zufall(1234));
  assert.deepEqual(
    { p10: a.p10, p50: a.p50, p90: a.p90, verlustRisiko: a.verlustRisiko },
    { p10: b.p10, p50: b.p50, p90: b.p90, verlustRisiko: b.verlustRisiko },
  );
  assert.ok(a.p10 <= a.p50 && a.p50 <= a.p90);
});

test("Predictive Intelligence: Befehlsmuster werden aus früheren Fragen erkannt", () => {
  assert.equal(muster("Friday, wie ist das Wetter in Berlin?"), "wetter berlin");
  const fragen = [
    { at: "2026-11-16T10:05:00+01:00", frage: "Wie ist das Wetter in Berlin?" },
    { at: "2026-11-23T10:12:00+01:00", frage: "Friday, wie ist das Wetter in Berlin?" },
    { at: "2026-11-30T10:00:00+01:00", frage: "Wie ist das Wetter in Berlin?" },
  ];
  const v = vorhersageAus(fragen.slice(0, 2), Date.parse("2026-11-30T10:00:00+01:00"), fragen[1].frage);
  assert.ok(v.length > 0);
  assert.equal(v[0].muster, "wetter berlin");
  assert.ok(v[0].sicherheit >= 0 && v[0].sicherheit <= 100);
});
