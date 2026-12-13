// v5.8.0: Tests der Handelsstrategie – nur Rechnung und Probe-Kurse, keine Netzaufrufe, keine Aufträge.
import test from "node:test";
import assert from "node:assert/strict";
import { volatilitaet, risikoProfil, bewerteEinstieg, positionsGroesse, neuePosition, uebernehmePosition, pruefeAusstieg, stopKurs, kennzahlen, simuliere, abkuehlzeit, MIN_AUFTRAG_EUR } from "./handel-strategie.js";

const MIN = 60000, H = 3600000;
function reihe(start, schritte, f) { return Array.from({ length: schritte }, (_, i) => ({ at: start + i * 5 * MIN, mid: f(i) })); }
function zufall(seed) { let x = seed; return () => { x = (x * 1664525 + 1013904223) % 4294967296; return x / 4294967296; }; }

test("Volatilität: ruhiger Verlauf klein, wilder Verlauf groß, zu wenig Punkte = null", () => {
  const now = 10 * H;
  const ruhig = reihe(now - 4 * H + 5 * MIN, 48, (i) => 100 * (1 + 0.0005 * Math.sin(i)));
  const wild = reihe(now - 4 * H + 5 * MIN, 48, (i) => 100 * (1 + 0.02 * Math.sin(i * 1.7)));
  assert.ok(volatilitaet(ruhig, now) < 0.005);
  assert.ok(volatilitaet(wild, now) > 0.03);
  assert.equal(volatilitaet(ruhig.slice(-3), now), null);
});

test("Risikoprofil: Stopp wächst mit Schwankung, Ziel liegt über dem Stopp, Grenzen halten", () => {
  const ruhig = risikoProfil(0.002, 0.001), wild = risikoProfil(0.02, 0.001), extrem = risikoProfil(0.5, 0);
  assert.equal(ruhig.stopAbstand, 0.015);
  assert.ok(wild.stopAbstand > ruhig.stopAbstand);
  assert.equal(extrem.stopAbstand, 0.06);
  assert.ok(wild.zielAbstand >= wild.stopAbstand * 1.4);
  assert.ok(ruhig.kosten > 0.0018 && ruhig.kosten < 0.005); // 2 × (0,09 % + 0,05 %) + Spread
  assert.deepEqual([risikoProfil(null).stopAbstand, risikoProfil(null).zielAbstand], [0.03, 0.03]);
});

test("Einsatz nach Risiko: wilder Coin = kleiner Einsatz, nie über 25 % und nie über freies Geld", () => {
  const ruhig = positionsGroesse({ budget: 100, frei: 100, stopAbstand: 0.015, kosten: 0.003 });
  const wild = positionsGroesse({ budget: 100, frei: 100, stopAbstand: 0.06, kosten: 0.003 });
  assert.equal(ruhig, 25);            // Risiko-Rechnung ergäbe 83 €, Deckel 25 %
  assert.ok(wild < ruhig && wild > 20); // 1,5 € / 6,3 % ≈ 23,80 €
  assert.equal(positionsGroesse({ budget: 100, frei: 6, stopAbstand: 0.02 }), 5);
  assert.equal(positionsGroesse({ budget: 100, frei: 2, stopAbstand: 0.02 }), 0); // unter Mindestauftrag nach Reserve
  assert.equal(positionsGroesse({ budget: 20, frei: 20, stopAbstand: 0.06, kosten: 0.003 }) >= MIN_AUFTRAG_EUR, true);
  assert.equal(positionsGroesse({ budget: NaN, frei: 20 }), 0);
});

test("Einstieg: sauberer Anstieg ja, Rakete/Minus-Tag/Spread/Umsatz nein", () => {
  const now = 10 * H;
  const steigend = reihe(now - 4 * H + 5 * MIN, 48, (i) => 100 * (1 + 0.0004 * i + 0.0003 * Math.sin(i)));
  const q = (mid, extra = {}) => ({ symbol: "X-EUR", mid, bid: mid * 0.9995, ask: mid * 1.0005, day: 3, quoteVolume24h: 1e6, ...extra });
  const jetzt = steigend.at(-1).mid;
  assert.equal(bewerteEinstieg({ q: q(jetzt), hist: steigend, now }).eligible, true);
  assert.match(bewerteEinstieg({ q: q(jetzt, { day: 25 }), hist: steigend, now }).grundNein, /zu stark/);
  assert.match(bewerteEinstieg({ q: q(jetzt, { day: -1 }), hist: steigend, now }).grundNein, /Minus/);
  assert.match(bewerteEinstieg({ q: q(jetzt, { bid: jetzt * 0.99, ask: jetzt * 1.01 }), hist: steigend, now }).grundNein, /Spread/);
  assert.match(bewerteEinstieg({ q: q(jetzt, { quoteVolume24h: 100 }), hist: steigend, now }).grundNein, /Umsatz/);
  assert.match(bewerteEinstieg({ q: q(jetzt * 1.08), hist: steigend, now }).grundNein, /steil/);
  assert.match(bewerteEinstieg({ q: q(jetzt), hist: [], now }).grundNein, /Kursverlauf/);
});

test("Ausstieg: Stop-Loss, Gewinnziel, Gewinn sichern, Zeitlimit, Trendabbruch", () => {
  const now = 100 * H;
  const pos = neuePosition({ symbol: "X-EUR", menge: 1, einstieg: 100, einsatz: 100, now, profil: { stopAbstand: 0.03, zielAbstand: 0.045, kosten: 0.003 } });
  assert.equal(pruefeAusstieg({ pos, bid: 96.9, now }).grund, "Stop-Loss");
  assert.equal(pruefeAusstieg({ pos, bid: 99, now }).verkaufen, false);
  assert.equal(pruefeAusstieg({ pos, bid: 104.6, now }).grund, "Gewinnziel");
  // Kurs war bei +4 % → Stopp liegt über Einstieg (nachgezogen); Rückfall auf +0,2 % sichert den Gewinn
  const hoch = pruefeAusstieg({ pos, bid: 104, now }).pos;
  assert.ok(stopKurs(hoch) > 100);
  assert.equal(pruefeAusstieg({ pos: hoch, bid: 100.2, now }).grund, "Gewinn gesichert");
  assert.equal(pruefeAusstieg({ pos, bid: 100.1, now: now + 25 * H }).grund, "Zeitlimit");
  assert.equal(pruefeAusstieg({ pos, bid: 102, now: now + 25 * H }).verkaufen, false); // gut im Plus → kein Zeitlimit
  assert.equal(pruefeAusstieg({ pos, bid: 98.5, change1h: -0.02, now }).grund, "Trendabbruch");
});

test("Alte Positionen werden beim Update nicht sofort mit Verlust verkauft", () => {
  const alt = { symbol: "ETH-EUR", menge: 0.01, einstieg: 3000, einsatz: 30, seit: Date.now() };
  const neu = uebernehmePosition(alt, 2850); // schon −5 %
  assert.equal(pruefeAusstieg({ pos: neu, bid: 2850 }).verkaufen, false);
  assert.equal(pruefeAusstieg({ pos: neu, bid: 2760 }).grund, "Stop-Loss"); // erst 3 % unter dem heutigen Kurs
});

test("Kennzahlen: Trefferquote, Profit-Faktor, größter Rückgang, Gebühren", () => {
  const t = (zeit, pnlNetto, grund = "Gewinnziel") => ({ art: "Verkauf", zeit, pnl: pnlNetto + 0.1, pnlNetto, gebuehr: 0.05, grund });
  const k = kennzahlen([t("2026-01-01T01", 2), t("2026-01-01T02", -1, "Stop-Loss"), t("2026-01-01T03", -2, "Stop-Loss"), t("2026-01-01T04", 3), { art: "Kauf", zeit: "2026-01-01T00", gebuehr: 0.05 }]);
  assert.equal(k.verkaeufe, 4);
  assert.equal(k.trefferquote, 0.5);
  assert.equal(k.profitFaktor, 5 / 3);
  assert.equal(k.maxRueckgang, 3);
  assert.equal(k.ergebnisNetto, 2);
  assert.ok(Math.abs(k.gebuehren - 0.25) < 1e-9);
  assert.equal(k.gruende["Stop-Loss"], 2);
  assert.equal(kennzahlen([]).trefferquote, null);
  assert.equal(abkuehlzeit(1) < abkuehlzeit(-1), true);
});

function probeMarkt(seed, n = 864, drift = 0) {
  const r = zufall(seed); let p = 100; const start = Date.UTC(2026, 0, 1);
  return Array.from({ length: n }, (_, i) => { p *= 1 + drift + (r() - 0.5) * 0.008 + (i % 150 < 30 ? 0.001 : 0); return { at: start + i * 5 * MIN, close: p }; });
}

test("Strategie-Test rechnet mit Gebühren, hält 7 Positionen und Tageslimit ein", () => {
  const reihen = {}; for (let s = 1; s <= 9; s++) reihen[`C${s}-EUR`] = probeMarkt(s * 7);
  for (const variante of ["neu", "alt"]) {
    const r = simuliere(reihen, { variante, budget: 100, verlustLimit: 50 });
    assert.equal(r.ok, true);
    assert.ok(Number.isFinite(r.endwert) && r.endwert > 0);
    assert.ok(r.offen <= 7);
    assert.ok(r.gebuehren > 0 || r.kaeufe === 0);
    assert.ok(r.kaeufe + r.verkaeufe <= 10 * 4); // max. 10 Trades pro Tag (Testzeitraum ≤ 4 Kalendertage)
  }
  assert.equal(simuliere({}, {}).ok, false);
});

test("Strategie-Test schaut nicht in die Zukunft (gleiche Entscheidungen mit abgeschnittenen Daten)", () => {
  const voll = {}; for (let s = 1; s <= 5; s++) voll[`C${s}-EUR`] = probeMarkt(s * 13);
  const kurz = Object.fromEntries(Object.entries(voll).map(([k, v]) => [k, v.slice(0, 600)]));
  // Nach Zeitpunkt 600 ändern wir die Zukunft komplett – die Trades davor müssen gleich bleiben.
  const anders = Object.fromEntries(Object.entries(voll).map(([k, v]) => [k, v.map((c, i) => (i >= 600 ? { ...c, close: c.close * (i % 2 ? 1.3 : 0.7) } : c))]));
  const grenze = voll["C1-EUR"][599].at;
  for (const variante of ["neu", "alt"]) {
    const a = simuliere(kurz, { variante }), b = simuliere(anders, { variante });
    assert.ok(a.kaeufe > 0, "Probe-Markt soll Käufe auslösen");
    const vor = (r) => JSON.stringify(r.trades.filter((t) => t.at <= grenze));
    assert.equal(vor(a), vor(b));
  }
});

test("Verlustgrenze stoppt den Strategie-Test bei dauerndem Fall", () => {
  const reihen = {}; for (let s = 1; s <= 4; s++) reihen[`F${s}-EUR`] = probeMarkt(s, 864, -0.0012);
  const r = simuliere(reihen, { variante: "alt", budget: 100, verlustLimit: 5 });
  assert.equal(r.ok, true);
  assert.ok(r.endwert > 85, "Verlust bleibt nahe an der Grenze");
});

test("Größere Einsätze: Risiko und Höchstanteil einstellbar, aber in festen Grenzen", () => {
  const basis = { budget: 10000, frei: 10000, stopAbstand: 0.03, kosten: 0.003 };
  assert.equal(positionsGroesse(basis), 2500);                                       // 1,5 % Risiko → 4545 €, Deckel 25 %
  assert.equal(positionsGroesse({ ...basis, risiko: 0.05, maxAnteil: 0.5 }), 5000);  // mehr Einsatz erlaubt
  assert.equal(positionsGroesse({ ...basis, risiko: 0.005, maxAnteil: 0.5 }), 1515.15); // wenig Risiko → kleiner Einsatz
  assert.equal(positionsGroesse({ ...basis, risiko: 0.5, maxAnteil: 0.99 }), 5000);  // zu hohe Werte werden auf 5 % / 50 % begrenzt
});

test("v6.5.0: ganzes Sortiment – kleinere Münzen ab 10.000 € Umsatz, Spread-Grenze bleibt", async () => {
  const { bewerteEinstieg, MIN_VOLUME_EUR, ANTEIL_AM_UMSATZ } = await import("./handel-strategie.js");
  assert.equal(MIN_VOLUME_EUR, 10000); assert.equal(ANTEIL_AM_UMSATZ, 0.005);
  const now = 1e12, hist = Array.from({ length: 40 }, (_, i) => ({ at: now - (40 - i) * 5 * 60000, mid: 1 + i * 0.0004 }));
  const q = (vol, spread) => ({ symbol: "KLEIN-EUR", mid: 1.016, bid: 1.016 * (1 - spread / 2), ask: 1.016 * (1 + spread / 2), day: 2, quoteVolume24h: vol });
  assert.notEqual(bewerteEinstieg({ q: q(15000, 0.001), hist, now }).grundNein, "zu wenig Umsatz");
  assert.equal(bewerteEinstieg({ q: q(5000, 0.001), hist, now }).grundNein, "zu wenig Umsatz");
  assert.equal(bewerteEinstieg({ q: q(15000, 0.01), hist, now }).grundNein, "Spread zu groß");
});
