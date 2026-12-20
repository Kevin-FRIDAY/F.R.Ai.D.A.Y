// Kurs-Fenster (v7.8.0): Sprachbefehle + Daten mit Probe-Server statt Yahoo/Google News.
import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";

const PREISE = { "GC=F": 2650, "SI=F": 31, "PL=F": 980, "EURUSD=X": 1.05, "DX-Y.NYB": 104, "BTC-USD": 98000, "HG=F": 4.2, "TIO=F": 104, "RHM.DE": 650 };
let anfragen = [];
const server = http.createServer((req, res) => {
  anfragen.push(req.url);
  const u = new URL(req.url, "http://x");
  if (u.pathname.startsWith("/v8/finance/chart/")) {
    const sym = decodeURIComponent(u.pathname.split("/").pop());
    const p = PREISE[sym];
    if (!p) { res.writeHead(404); return res.end("{}"); }
    const n = 40, ts = [], c = [];
    for (let i = 0; i < n; i++) { ts.push(1766000000 + i * 3600); c.push(p * (0.97 + i * 0.001)); }
    res.writeHead(200, { "content-type": "application/json" });
    return res.end(JSON.stringify({ chart: { result: [{ meta: { regularMarketPrice: p, chartPreviousClose: p * 0.99, currency: sym.endsWith(".DE") ? "EUR" : "USD", shortName: sym === "RHM.DE" ? "Rheinmetall AG" : sym }, timestamp: ts, indicators: { quote: [{ close: c, open: c, high: c, low: c, volume: c.map(() => 1) }] } }] } }));
  }
  if (u.pathname === "/v1/finance/search") {
    const q = u.searchParams.get("q");
    const quotes = q.includes("lufthansa") ? [] : q === "palantir" ? [{ symbol: "PLTR", shortname: "Palantir Technologies Inc.", quoteType: "EQUITY" }] : q === "paris" ? [{ symbol: "PAR.X", shortname: "Some Fund", quoteType: "MUTUALFUND" }] : q.includes("rheinmetall") ? [{ symbol: "RHM.DE", shortname: "Rheinmetall AG", quoteType: "EQUITY" }] : [];
    res.writeHead(200, { "content-type": "application/json" });
    return res.end(JSON.stringify({ quotes }));
  }
  if (u.pathname === "/rss/search") {
    res.writeHead(200, { "content-type": "application/rss+xml" });
    return res.end(`<rss><channel><item><title>Goldpreis steigt - Testquelle</title><link>https://example.org/a</link><source>Testquelle</source><pubDate>Sat, 20 Dec 2026 10:00:00 GMT</pubDate></item><item><title>Böser Link</title><link>javascript:alert(1)</link></item></channel></rss>`);
  }
  res.writeHead(404); res.end();
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const basis = `http://127.0.0.1:${server.address().port}`;
process.env.FRIDAY_MARKT_YAHOO = basis;
process.env.FRIDAY_MARKT_BINANCE = basis;
process.env.FRIDAY_MARKT_FRANKFURTER = basis;
process.env.FRIDAY_KURS_NEWS = basis;
const { quickCommand, spaetQuick, kursfenster, ohneKurs } = await import("./kursfenster.js");
test.after(() => server.close());

test("öffnet Gold auf viele Arten", async () => {
  for (const satz of ["Friday, zeig mir Gold", "zeige mir gold", "Gold", "ja Gold", "Gold bitte", "öffne den Goldkurs", "Goldpreis", "gold verlauf", "ich will Gold sehen", "zeig mir den Preis von Gold", "zeig mir mal den Gold-Chart"]) {
    const r = await quickCommand(satz);
    assert.ok(r, `nicht erkannt: ${satz}`);
    assert.deepEqual(r.actions, ["kurs:GC=F"], satz);
    assert.match(r.answer, /Gold.*2\.650 Dollar je Unze/, satz);
  }
});

test("andere Rohstoffe: Kupfer, Eisen", async () => {
  assert.deepEqual((await quickCommand("zeig mir Kupfer")).actions, ["kurs:HG=F"]);
  assert.deepEqual((await quickCommand("Friday zeige mir eisen")).actions, ["kurs:TIO=F"]);
  assert.deepEqual((await quickCommand("Eisenpreis")).actions, ["kurs:TIO=F"]);
});

test("Rubin, Diamant, Lithium: ehrlich, keine erfundenen Zahlen, kein Fenster", async () => {
  for (const satz of ["zeig mir Rubin", "Rubin", "zeig mir den Preis von Diamanten", "Lithiumpreis", "zeig mir saphire"]) {
    const r = await quickCommand(satz);
    assert.ok(r, satz);
    assert.deepEqual(r.actions, [], satz);
    assert.match(r.answer, /kein|keine/, satz);
    assert.doesNotMatch(r.answer, /\d+[.,]\d+ (?:Euro|Dollar)/, satz);
  }
  assert.ok(ohneKurs("rubin"));
  assert.equal(ohneKurs("gold"), null);
});

test("Aktien nur mit Kurs-Wort, unbekannte per Yahoo-Suche", async () => {
  assert.equal(await quickCommand("öffne Netflix"), null);
  assert.equal(await quickCommand("mach Netflix an"), null);
  assert.equal(await quickCommand("Apple"), null);
  assert.deepEqual((await quickCommand("zeig mir Google")).actions, ["kurs:GOOGL"]);
  assert.deepEqual((await quickCommand("zeige mir Solana")).actions, ["kurs:SOL-USD"]);
  assert.deepEqual((await quickCommand("Solana")).actions, ["kurs:SOL-USD"]);
  assert.deepEqual((await quickCommand("zeig mir die Apple Aktie")).actions, ["kurs:AAPL"]);
  const rh = await quickCommand("zeig mir den Rheinmetall Kurs");
  assert.deepEqual(rh.actions, ["kurs:RHM.DE"]);
  const lh = await quickCommand("Lufthansa Kurs");
  assert.deepEqual(lh.actions, []);
  assert.match(lh.answer, /keinen aktuellen Kurs/);
});

test("lässt fremde Befehle in Ruhe", async () => {
  for (const satz of ["zeig mir das Weltgeschehen", "zeig mir USA", "öffne Traden", "zeig mir den Verlauf", "zeig mir die Preise", "öffne das Logbuch Fenster", "zeig mir den Kurs", "wie läuft das Traden", "zeig mir Paris", "mach das Licht an", "zeig mir mein Depot Kurs"]) {
    assert.equal(await quickCommand(satz), null, satz);
  }
});

test("Fenster-Daten: Euro je Gramm, Dazu gehört, Schlagzeilen nur mit https", async () => {
  const d = await kursfenster("GC=F");
  assert.equal(d.ok, true);
  assert.equal(d.name, "Gold");
  assert.ok(Math.abs(d.inEuro.unze - 2650 / 1.05) < 0.01);
  assert.ok(Math.abs(d.inEuro.gramm - 2650 / 1.05 / 31.1034768) < 0.01);
  assert.deepEqual(d.dazu.map((x) => x.symbol).slice(0, 3), ["SI=F", "PL=F", "EURUSD=X"]);
  assert.equal(d.dazu[0].jetzt, 31);
  assert.equal(d.news.length, 1);
  assert.equal(d.news[0].titel, "Goldpreis steigt");
  assert.ok(d.wissen.length >= 3);
  const r = await kursfenster("Rubin");
  assert.equal(r.ok, false);
  assert.equal(r.ohneKurs, true);
  const n = await kursfenster("Gold");
  assert.equal(n.symbol, "GC=F");
});

test("OpenAI & Co.: nicht an der Börse, ehrlich", async () => {
  for (const satz of ["zeig mir OpenAI", "OpenAI Aktie", "zeig mir SpaceX"]) {
    const r = await quickCommand(satz);
    assert.ok(r, satz); assert.deepEqual(r.actions, []); assert.match(r.answer, /nicht an der Börse/);
  }
});

test("späte Runde: unbekannte Firma ohne Kurs-Wort per Yahoo, Orte nicht", async () => {
  assert.deepEqual((await spaetQuick("zeig mir Palantir")).actions, ["kurs:PLTR"]);
  assert.equal(await spaetQuick("zeig mir Paris"), null);
  assert.equal(await spaetQuick("zeig mir mein Depot"), null);
  assert.match((await spaetQuick("zeig mir openai")).answer, /nicht an der Börse/);
});
