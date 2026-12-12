// v5.10.0: Tests fürs Lernen des Trading-Bots (reine Rechenregeln, kein Netz, keine Aufträge).
import test from "node:test";
import assert from "node:assert/strict";
import { leererLernZustand, lerneAusTrade, anpassungFuer, normalisiere, zuruecksetzen, lernDatensatz, lernUebersicht, statistik, LERN_GRENZEN, MIN_TRADES_GESAMT, ausAltenTrades } from "./handel-lernen.js";
import { positionsGroesse, bewerteEinstieg, risikoProfil, abkuehlzeit, simuliere } from "./handel-strategie.js";

const T0 = Date.UTC(2026, 11, 1);
const trade = (symbol, pnlNetto, grund, extra = {}) => ({ symbol, pnlNetto, rendite: pnlNetto / 10, grund, stopAbstand: 0.03, hochProzent: 0.0, zeit: "", ...extra });
const spiele = (liste, z = leererLernZustand()) => { const alle = []; liste.forEach((t, i) => { const r = lerneAusTrade(z, t, T0 + i * 3600000); z = r.zustand; alle.push(...r.aenderungen); }); return { z, alle }; };

test("Vor der Mindestanzahl an Trades ändert Friday an den allgemeinen Regeln nichts", () => {
  const { z } = spiele(Array.from({ length: MIN_TRADES_GESAMT - 1 }, (_, i) => trade(`P${i}-EUR`, -0.3, "Stop-Loss")));
  assert.deepEqual(z.global, { stopFaktor: 1, zielFaktor: 1, schwelleExtra: 0 });
  assert.equal(lernUebersicht(z).phase.startsWith("sammelt"), true);
});

test("Viele Fehlkäufe → Kauf-Schwelle steigt in kleinen Schritten, mit Grund", () => {
  const { z, alle } = spiele(Array.from({ length: 6 }, (_, i) => trade(`P${i}-EUR`, -0.3, "Stop-Loss")));
  assert.ok(z.global.schwelleExtra > 0 && z.global.schwelleExtra <= 0.001 + 1e-9, `nur kleine Schritte: ${z.global.schwelleExtra}`);
  const a = alle.find((x) => x.feld === "schwelleExtra");
  assert.ok(a && a.grund.length > 10 && a.ausTrade.includes("EUR"));
});

test("Stopp oft zu eng (erst Plus, dann Stopp) → Stopp-Faktor steigt; Einsatz sinkt dadurch, Risiko bleibt", () => {
  const { z } = spiele(Array.from({ length: 8 }, (_, i) => trade(`P${i}-EUR`, i % 2 ? -0.3 : 0.4, i % 2 ? "Stop-Loss" : "Gewinnziel", { hochProzent: 0.02 })));
  assert.ok(z.global.stopFaktor > 1);
  const anp = anpassungFuer(z, "X-EUR");
  const p0 = risikoProfil(0.008, 0.001), p1 = risikoProfil(0.008, 0.001, anp);
  assert.ok(p1.stopAbstand > p0.stopAbstand);
  const e0 = positionsGroesse({ budget: 1000, frei: 1000, stopAbstand: p0.stopAbstand, kosten: p0.kosten, risiko: 0.005 });
  const e1 = positionsGroesse({ budget: 1000, frei: 1000, stopAbstand: p1.stopAbstand, kosten: p1.kosten, risiko: 0.005 });
  assert.ok(e1 < e0, "weiterer Stopp = kleinerer Einsatz");
  assert.ok(Math.abs(e1 * (p1.stopAbstand + p1.kosten) - e0 * (p0.stopAbstand + p0.kosten)) < 0.05, "Verlust beim Stopp bleibt gleich");
});

test("Münze mit Verlusten: kleinerer Einsatz, längere Abkühlzeit, Pause – nie mehr als Kevins Einstellung", () => {
  const { z } = spiele(Array.from({ length: 6 }, () => trade("BAD-EUR", -0.4, "Stop-Loss")));
  const a = anpassungFuer(z, "BAD-EUR", T0 + 6 * 3600000);
  assert.ok(a.gewicht < 1 && a.gewicht >= 0.5);
  assert.ok(a.abkuehlFaktor > 1 && a.abkuehlFaktor <= 3);
  assert.ok(a.pauseBis > T0 + 6 * 3600000, "24 Std. Pause");
  assert.ok(abkuehlzeit(-1, a.abkuehlFaktor) > abkuehlzeit(-1));
  const q = { symbol: "BAD-EUR", mid: 100, bid: 99.99, ask: 100.01, day: 3, quoteVolume24h: 1e7 };
  assert.equal(bewerteEinstieg({ q, hist: [], now: T0 + 6 * 3600000, anpassung: a }).grundNein, "Pause (aus Verlusten gelernt)");
  // Gute Münze: Gewicht nie über 1, Einsatz nie über Kevins Grenzen
  const gut = spiele(Array.from({ length: 30 }, () => trade("TOP-EUR", 0.5, "Gewinnziel"))).z;
  const g = anpassungFuer(gut, "TOP-EUR");
  assert.equal(g.gewicht, 1);
  const ohne = positionsGroesse({ budget: 1000, frei: 1000, stopAbstand: 0.03, kosten: 0.003, risiko: 0.02, maxAnteil: 0.25 });
  for (const gewicht of [1, 1.5, 5, 0.5]) {
    const mit = positionsGroesse({ budget: 1000, frei: 1000, stopAbstand: 0.03, kosten: 0.003, risiko: 0.02, maxAnteil: 0.25, gewicht });
    assert.ok(mit <= ohne && mit <= 250, `Gewicht ${gewicht} vergrößert nie (${mit} ≤ ${ohne})`);
  }
});

test("Leitplanken: auch manipulierte Werte werden in die Grenzen gezwungen", () => {
  const z = normalisiere({ global: { stopFaktor: 9, zielFaktor: -3, schwelleExtra: 1 }, paare: { "X-EUR": { gewicht: 4, abkuehlFaktor: 99, schwelleExtra: -1 } } });
  assert.equal(z.global.stopFaktor, LERN_GRENZEN.stopFaktor[1]);
  assert.equal(z.global.zielFaktor, LERN_GRENZEN.zielFaktor[0]);
  assert.equal(z.global.schwelleExtra, LERN_GRENZEN.schwelleExtra[1]);
  assert.equal(z.paare["X-EUR"].gewicht, 1);
  assert.equal(z.paare["X-EUR"].abkuehlFaktor, 3);
  assert.equal(z.paare["X-EUR"].schwelleExtra, 0);
  // 200 Verlust-Trades hintereinander: alles bleibt in den Grenzen
  const { z: z2 } = spiele(Array.from({ length: 200 }, (_, i) => trade(`P${i % 3}-EUR`, -0.5, i % 2 ? "Stop-Loss" : "Zeitlimit", { hochProzent: 0.02 })));
  for (const [f, [lo, hi]] of Object.entries({ stopFaktor: LERN_GRENZEN.stopFaktor, zielFaktor: LERN_GRENZEN.zielFaktor, schwelleExtra: LERN_GRENZEN.schwelleExtra })) assert.ok(z2.global[f] >= lo && z2.global[f] <= hi, f);
  for (const p of Object.values(z2.paare)) { assert.ok(p.gewicht >= 0.5 && p.gewicht <= 1); assert.ok(p.abkuehlFaktor >= 1 && p.abkuehlFaktor <= 3); }
});

test("Lernen aus = feste Grundregeln; Zurücksetzen löscht Gelerntes, Verlauf bleibt", () => {
  let { z } = spiele(Array.from({ length: 8 }, () => trade("BAD-EUR", -0.4, "Stop-Loss")));
  assert.ok(anpassungFuer(z, "BAD-EUR").gewicht < 1);
  const aus = { ...z, an: false };
  assert.deepEqual(anpassungFuer(aus, "BAD-EUR"), { aktiv: false, stopFaktor: 1, zielFaktor: 1, schwelleExtra: 0, gewicht: 1, abkuehlFaktor: 1, pauseBis: 0 });
  const r = lerneAusTrade(aus, trade("BAD-EUR", -1, "Stop-Loss"));
  assert.equal(r.aenderungen.length, 0, "ausgeschaltet: nichts verstellen");
  assert.equal(r.zustand.verlauf.length, 9, "Trade wird trotzdem gemerkt");
  const leer = zuruecksetzen(z);
  assert.deepEqual(leer.global, { stopFaktor: 1, zielFaktor: 1, schwelleExtra: 0 });
  assert.deepEqual(leer.paare, {});
  assert.equal(leer.verlauf.length, 8);
  assert.equal(leer.protokoll.at(-1).feld, "reset");
});

test("Lern-Datensatz und alte Trades als Startwissen", () => {
  const d = lernDatensatz({ symbol: "A-EUR", pnl: 1, pnlNetto: 0.9, basis: 30, grund: "Gewinnziel", haltedauerMin: 40 }, { einstieg: 10, hoch: 10.3, stopAbstand: 0.02 });
  assert.equal(d.hochProzent, 0.03); assert.equal(d.rendite, 0.03); assert.equal(d.stopAbstand, 0.02);
  const alt = ausAltenTrades([{ art: "Kauf", symbol: "A-EUR" }, { art: "Verkauf", symbol: "A-EUR", pnl: -1, zeit: "2026-12-01" }]);
  assert.equal(alt.length, 1);
  assert.equal(statistik(alt).trefferquote, 0);
});

function zufall(seed) { let x = seed; return () => { x = (x * 1664525 + 1013904223) % 4294967296; return x / 4294967296; }; }
function probeMarkt(seed, n = 2016, drift = 0, art = "zufall") {
  const r = zufall(seed); let p = 100; const start = Date.UTC(2026, 0, 1);
  return Array.from({ length: n }, (_, i) => {
    const schub = art === "rueckkehr" ? (100 - p) * 0.01 : (i % 150 < 30 ? 0.001 : 0);
    p *= 1 + drift + (r() - 0.5) * 0.008 + schub / (art === "rueckkehr" ? p : 1);
    return { at: start + i * 5 * 60000, close: p };
  });
}

test("Strategie-Test mit Lernen: läuft, lernt und hält alle Grenzen ein", () => {
  const reihen = {}; for (let s = 1; s <= 8; s++) reihen[`C${s}-EUR`] = probeMarkt(s * 11);
  const r = simuliere(reihen, { variante: "neu", lernen: true, budget: 100, verlustLimit: 50 });
  assert.equal(r.ok, true); assert.equal(r.lernen, true);
  assert.ok(r.offen <= 7);
  assert.ok(r.verkaeufe > 0);
  assert.ok(Number.isFinite(r.endwert) && r.endwert > 50);
});

// Ehrliche Studie: Lernen mit vs. ohne über viele Zufallsmärkte. Kein Versprechen – nur: es soll nichts kaputt machen.
test("Synthetische Studie (Ausgabe): mit Lernen vs. ohne", () => {
  const zeilen = [];
  for (const [art, drift] of [["zufall", 0], ["trend", 0.00005], ["fall", -0.00005], ["rueckkehr", 0]]) {
    let summeOhne = 0, summeMit = 0, besser = 0, n = 0, ddOhne = 0, ddMit = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const reihen = {}; for (let s = 1; s <= 6; s++) reihen[`C${s}-EUR`] = probeMarkt(seed * 100 + s, 2016, drift, art);
      const a = simuliere(reihen, { variante: "neu", budget: 1000, verlustLimit: 300 }), b = simuliere(reihen, { variante: "neu", lernen: true, budget: 1000, verlustLimit: 300 });
      summeOhne += a.renditeProzent; summeMit += b.renditeProzent; ddOhne += a.maxRueckgangProzent; ddMit += b.maxRueckgangProzent; if (b.renditeProzent > a.renditeProzent) besser++; n++;
    }
    zeilen.push(`${art.padEnd(9)} ohne ${(summeOhne / n).toFixed(2)} %  mit ${(summeMit / n).toFixed(2)} %  besser in ${besser}/${n}  Rückgang ${(ddOhne / n).toFixed(2)} → ${(ddMit / n).toFixed(2)} %`);
  }
  console.log("STUDIE\n" + zeilen.join("\n"));
  assert.ok(zeilen.length === 4);
});
