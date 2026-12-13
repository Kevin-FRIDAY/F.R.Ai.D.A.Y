import test from "node:test";
import assert from "node:assert/strict";
import { lagebild, stimmung, gruende, positionsPlan, findeEreignisse } from "./markt-lage.js";

const kurse = [
  { symbol: "BTC-EUR", mid: 90000, bid: 89990, ask: 90010, change24h: 2.1, quoteVolume24h: 9e6 },
  { symbol: "ETH-EUR", mid: 3000, bid: 2999, ask: 3001, change24h: 1.2, quoteVolume24h: 5e6 },
  { symbol: "SOL-EUR", mid: 150, bid: 149.9, ask: 150.1, change24h: -3.4, quoteVolume24h: 2e6 },
  { symbol: "ADA-EUR", mid: 0.5, bid: 0.4999, ask: 0.5001, change24h: 0.4, quoteVolume24h: 1e6 },
];
const analysen = [
  { symbol: "ETH-EUR", eligible: true, change1h: 0.008, day: 1.2, stopAbstand: 0.02, zielAbstand: 0.03, rang: 2, quoteVolume24h: 5e6 },
  { symbol: "BTC-EUR", eligible: false, grundNein: "zu wenig Schwung", change1h: 0.001, day: 2.1, rang: 1, quoteVolume24h: 9e6 },
  { symbol: "SOL-EUR", eligible: false, grundNein: "24 Std. im Minus", change1h: -0.002, day: -3.4, rang: -1, quoteVolume24h: 2e6 },
  { symbol: "ADA-EUR", eligible: false, grundNein: "zu wenig Schwung", change1h: 0.0005, day: 0.4, rang: 0.5, quoteVolume24h: 1e6 },
];

test("Stimmung zählt steigende und fallende Märkte", () => {
  const s = stimmung(kurse, analysen);
  assert.equal(s.maerkte, 4); assert.equal(s.steigend, 3); assert.equal(s.fallend, 1);
  assert.equal(s.wort, "freundlich");
});

test("Gründe werden gezählt und erklärt", () => {
  const g = gruende(analysen);
  assert.equal(g[0].grund, "zu wenig Schwung"); assert.equal(g[0].anzahl, 2); assert.ok(g[0].erklaerung.length > 10);
});

test("Positions-Plan: Abstand zu Stopp und Ziel", () => {
  const now = Date.now();
  const p = positionsPlan({ symbol: "BTC-EUR", menge: 0.001, einstieg: 89000, einsatz: 89, seit: now - 3600000, stopAbstand: 0.03, zielAbstand: 0.045, hoch: 89990, stopBasis: 89000, kosten: 0.003 }, kurse, now);
  assert.ok(p.bisZiel > 0 && p.bisStopp < 0);
  assert.ok(p.lage > 0 && p.lage < 1);
  assert.match(p.plan, /Gewinn|hält|Ziel|Stopp/);
});

test("Lagebild: Erzählung, Kandidat, nächste Schritte, ehrlicher Hinweis", () => {
  const l = lagebild({ kurse, analysen, positions: [], an: false, budget: 50, einsatz: 50, trades: [] });
  assert.match(l.text, /4 Euro-Kryptomärkte/);
  assert.match(l.text, /ETH/);
  assert.match(l.text, /keine Vorhersage/);
  assert.equal(l.kandidaten[0].symbol, "ETH-EUR");
  assert.match(l.naechstes[0], /Autohandel ist aus/);
  assert.equal(l.gewinner[0].symbol, "BTC-EUR");
  assert.equal(l.verlierer[0].symbol, "SOL-EUR");
  assert.equal(l.knapp[0].symbol, "BTC-EUR");
  const mitEth = lagebild({ kurse, analysen, positions: [{ symbol: "ETH-EUR", menge: 1, einstieg: 2900, einsatz: 2900, seit: Date.now() }], an: true, budget: 5000, einsatz: 2000 });
  assert.equal(mitEth.kandidaten.length, 0, "gehaltene Münze ist kein Kandidat");
  assert.equal(mitEth.positionen[0].symbol, "ETH-EUR");
});

test("Lagebild ohne Kurse bleibt ehrlich", () => {
  const l = lagebild({});
  assert.match(l.text, /keine Kurse/);
});

test("Ereignisse: neuer Kandidat einmal pro Stunde, starke Bewegung alle 3 Std.", () => {
  const now = 1_000_000_000_000;
  let r = findeEreignisse(analysen, {}, now);
  assert.equal(r.ereignisse.length, 0, "erster Scan meldet nichts (kein Vergleich)");
  r = findeEreignisse([{ ...analysen[1], eligible: true }], r.merker, now + 60000);
  assert.ok(r.ereignisse.some((e) => e.art === "kandidat" && e.symbol === "BTC-EUR"));
  const flatter = findeEreignisse([], r.merker, now + 120000);
  const zurueck = findeEreignisse([{ ...analysen[1], eligible: true }], flatter.merker, now + 180000);
  assert.ok(!zurueck.ereignisse.some((e) => e.art === "kandidat"), "kein zweites Mal innerhalb einer Stunde");
  const spr = [{ symbol: "XRP-EUR", change1h: 0.06, quoteVolume24h: 1e6 }];
  const a = findeEreignisse(spr, {}, now), b = findeEreignisse(spr, a.merker, now + 60000);
  assert.equal(a.ereignisse[0].art, "hoch"); assert.equal(b.ereignisse.length, 0);
});
