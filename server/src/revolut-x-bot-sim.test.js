// v5.8.0: Bot-Durchlauf mit Probe-Börse. ALLE Netzaufrufe sind hier nachgebaut (fetch wird ersetzt);
// unbekannte Adressen werfen einen Fehler. Es wird nie ein echter Auftrag gesendet.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "friday-revx-sim-"));
process.env.FRIDAY_DATA_DIR = dir;
process.env.FRIDAY_LIVE_TRADING_ENABLED = "true";
fs.mkdirSync(path.join(dir, "revolut-x"), { recursive: true });
const { privateKey } = crypto.generateKeyPairSync("ed25519");
fs.writeFileSync(path.join(dir, "revolut-x", "private.pem"), privateKey.export({ type: "pkcs8", format: "pem" }));
fs.writeFileSync(path.join(dir, "revolut-x", "zugang.json"), JSON.stringify({ apiKey: "probe" }));

const now = Date.now();
const preise = { "AAA-EUR": 100, "BBB-EUR": 50, "CCC-EUR": 10 };
// Vorgeschichte: AAA steigt sauber (+1,2 % in der letzten Stunde), BBB seitwärts, CCC fällt.
const verlauf = (start, schritt) => Array.from({ length: 48 }, (_, i) => ({ at: now - (48 - i) * 5 * 60000, mid: start * (1 + schritt * (i - 47)) * (1 + 0.0003 * Math.sin(i)) }));
fs.writeFileSync(path.join(dir, "revolut-x", "autohandel.json"), JSON.stringify({
  an: false, budget: 100, verlustLimit: 30, einsatz: 100, positions: [], trades: [], letzteBeobachtung: now,
  beobachtungen: { "AAA-EUR": verlauf(100, 0.001), "BBB-EUR": verlauf(50, 0), "CCC-EUR": verlauf(10, -0.001) },
}));

const auftraege = [];
let aaaBestand = 0; // wächst mit Käufen (Abgleich darf nichts Fremdes finden)
let euroBestand = 12; // v10.8.0: weniger echtes EUR als Friday rechnet
globalThis.fetch = async (url, opt = {}) => {
  const u = new URL(String(url));
  const json = (data, status = 200) => ({ ok: status < 400, status, text: async () => JSON.stringify(data), json: async () => data });
  if (u.host !== "revx.revolut.com") throw Error("Test: unerwartete Adresse " + u.host);
  if (u.pathname === "/api/1.0/public/tickers") return json({ data: Object.entries(preise).map(([s, p]) => ({ symbol: s.replace("-", "/"), bid: p * 0.9995, ask: p * 1.0005, mid: p, last_price: p, price_change_24h: p * 0.03, quote_volume_24h: 5e6, region: "EEA" })) });
  if (u.pathname.startsWith("/api/1.0/public/candles/")) return json({ data: [] });
  if (u.pathname === "/api/1.0/balances") return json([{ currency: "AAA", available: String(aaaBestand) }, { currency: "EUR", available: String(euroBestand) }]);
  if (u.pathname === "/api/1.0/configuration/pairs") return json({ "AAA/EUR": { base_step: "0.00000001", quote_step: "0.01" } });
  if (u.pathname === "/api/1.0/orders" && opt.method === "POST") {
    const b = JSON.parse(opt.body); auftraege.push(b);
    const p = preise[b.symbol], m = b.order_configuration.market || b.order_configuration.limit;
    const menge = Number(m.base_size);
    if (b.symbol === "AAA-EUR") aaaBestand += b.side === "buy" ? menge : -menge;
    return json({ data: { venue_order_id: "v" + auftraege.length, client_order_id: b.client_order_id, status: "filled", filled_quantity: String(menge), average_fill_price: String(b.side === "buy" ? p * 1.0005 : p * 0.9995) } });
  }
  throw Error("Test: unerwarteter Pfad " + u.pathname);
};

const bot = await import("./revolut-x-bot.js");
const warte = async (bed) => { for (let i = 0; i < 100; i++) { if (bed()) return; await new Promise((r) => setTimeout(r, 30)); } };

test("Bot kauft nur den sauberen Anstieg, mit Einsatz nach Risiko und Stopp/Ziel", async () => {
  const r = bot.revxBotStart();
  assert.equal(r.ok, true);
  await warte(() => bot.revxBotStatus().positions.length > 0);
  const s = bot.revxBotStatus();
  assert.equal(s.positions.length, 1);
  assert.equal(s.positions[0].symbol, "AAA-EUR");
  const einsatz = s.positions[0].einsatz;
  assert.ok(einsatz > 2 && einsatz <= 25.01, `Einsatz ${einsatz} € liegt zwischen Mindestauftrag und 25 % des Budgets`);
  assert.ok(einsatz <= 11.01, `Einsatz ${einsatz} € bleibt unter dem echten Revolut-X-Guthaben (12 € minus 1 € Reserve)`);
  assert.ok(s.positions[0].stopKurs < s.positions[0].einstieg && s.positions[0].zielKurs > s.positions[0].einstieg);
  assert.equal(auftraege.length, 1);
  assert.equal(auftraege[0].side, "buy");
  // v9.4.0: Kauf als Limit-IOC knapp über dem Briefkurs, nicht als Market (Revolut X brach Market-Käufe ab).
  const lim = auftraege[0].order_configuration.limit;
  assert.ok(lim && !auftraege[0].order_configuration.market);
  assert.equal(lim.time_in_force, "ioc");
  assert.ok(Number(lim.price) >= 100 * 1.0005 && Number(lim.price) <= 100 * 1.0005 * 1.0016 + 0.01);
  assert.ok(Number(lim.base_size) * Number(lim.price) <= 25.01, "Limit-Auftrag kostet höchstens den geplanten Betrag");
  assert.ok(s.trades[0].gebuehr > 0);
  bot.revxBotStop();
});

test("Bot verkauft beim Stop-Loss, bucht Ergebnis netto und sperrt das Paar", async () => {
  const pos = bot.revxBotStatus().positions[0];
  preise["AAA-EUR"] = pos.stopKurs * 0.99; // Kurs fällt unter den Stopp
  bot.revxBotStart();
  await warte(() => bot.revxBotStatus().positions.length === 0);
  const s = bot.revxBotStatus();
  const verkauf = s.trades.find((t) => t.art === "Verkauf");
  assert.ok(verkauf, "Verkauf wurde gebucht");
  assert.equal(verkauf.grund, "Stop-Loss");
  assert.ok(verkauf.pnlNetto < verkauf.pnl, "Gebühren sind abgezogen");
  assert.ok(verkauf.pnlNetto > -100 * 0.015 * 1.6, "Verlust bleibt nahe am geplanten Risiko (1,5 % vom Budget)");
  assert.equal(s.kennzahlen.verkaeufe, 1);
  assert.equal(s.kennzahlen.trefferquote, 0);
  assert.equal(auftraege.filter((a) => a.side === "buy").length, 1, "kein sofortiger Neukauf (Abkühlzeit)");
  bot.revxBotStop();
});

test("Budget bis 100.000 €, Risiko/Anteil nur in den erlaubten Grenzen einstellbar", () => {
  assert.equal(bot.revxBotEinstellen({ budget: 5000, verlustLimit: 500, risikoProzent: "3", maxAnteilProzent: "40" }).ok, true);
  const s = bot.revxBotStatus();
  assert.equal(s.budget, 5000); assert.equal(s.risiko, 0.03); assert.equal(s.maxAnteil, 0.4);
  assert.equal(bot.revxBotEinstellen({ budget: 200000, verlustLimit: 10 }).ok, false);
  assert.equal(bot.revxBotEinstellen({ budget: 100, verlustLimit: 10, risikoProzent: "10" }).ok, false);
  assert.equal(bot.revxBotEinstellen({ budget: 100, verlustLimit: 10, maxAnteilProzent: "80" }).ok, false);
  assert.equal(bot.pruefeRisikogrenzen({ budget: 5000, verlustLimit: 500, einsatz: 4000, investiert: 1000 }).ok, true);
});

test("v5.10.0: Bot merkt sich jeden Verkauf zum Lernen; Lernen abschaltbar und zurücksetzbar", () => {
  const s = bot.revxBotStatus();
  assert.equal(s.lernen.an, true);
  assert.equal(s.lernen.trades, 1, "der Stop-Loss-Verkauf ist im Lern-Verlauf");
  assert.equal(s.lernen.mindestTrades.gesamt, 5);
  assert.ok(s.lernen.phase.startsWith("sammelt"));
  assert.equal(bot.revxLernenSchalten(false).status.lernen.an, false);
  assert.equal(bot.revxLernenSchalten(true).status.lernen.an, true);
  const r = bot.revxLernenZuruecksetzen().status.lernen;
  assert.deepEqual(r.global, { stopFaktor: 1, zielFaktor: 1, schwelleExtra: 0 });
  assert.equal(r.trades, 1, "Verlauf bleibt beim Zurücksetzen");
  const datei = JSON.parse(fs.readFileSync(path.join(dir, "revolut-x", "autohandel.json"), "utf8"));
  assert.equal(datei.lernen.verlauf.length, 1);
  assert.equal(datei.lernen.verlauf[0].grund, "Stop-Loss");
  assert.ok(datei.lernen.verlauf[0].hochProzent != null && datei.lernen.verlauf[0].stopAbstand > 0);
});

test("Kauf-Limit: Preis aufgerundet auf Schrittweite, Menge abgerundet, nie teurer als der Betrag", () => {
  const a = bot.kaufAuftrag(25, 7.298, { base_step: "0.000001", quote_step: "0.001" });
  assert.equal(a.price, "7.309");
  assert.equal(a.time_in_force, "ioc");
  assert.ok(Number(a.base_size) * Number(a.price) <= 25);
  assert.ok(Number(a.base_size) * Number(a.price) > 24.99);
  const b = bot.kaufAuftrag(20, 0.0484, { base_step: "0.0001", quote_step: "0.0001" });
  assert.equal(b.price, "0.0485");
  assert.ok(Number(b.base_size) * Number(b.price) <= 20);
});

test("Freies Euro-Guthaben wird aus dem Revolut-X-Bestand gelesen", () => {
  assert.equal(bot.euroAusBestand([{ currency: "EUR", available: "18.34" }, { currency: "BTC", available: "1" }]), 18.34);
  assert.equal(bot.euroAusBestand([{ currency: "BTC", available: "1" }]), 0, "kein EUR-Eintrag = 0 € frei");
  assert.equal(bot.euroAusBestand(null), null, "unlesbar = eigene Rechnung");
});

test("Abgleich: Münze auf dem Konto ohne Position wird übernommen, Reste und Münzen ohne EUR-Paar nicht", () => {
  const kurse = [{ symbol: "HYPE-EUR", bid: 64.85 }, { symbol: "DOGE-EUR", bid: 0.0468 }, { symbol: "AAA-EUR", bid: 100 }];
  const bestand = [
    { currency: "HYPE", available: "0.3368" }, { currency: "DOGE", available: "52.5" }, { currency: "VET", available: "71" },
    { currency: "AAA", available: "1" }, { currency: "EUR", available: "18.34" },
  ];
  const plan = bot.planeAbgleich({ bestand, kurse, positionen: [{ symbol: "AAA-EUR" }], einsatz: 49.45, now: 1 });
  assert.deepEqual(plan.neu.map((p) => p.symbol), ["HYPE-EUR"], "nur HYPE (≥ 5 €, EUR-Paar, nicht schon geführt)");
  assert.deepEqual(plan.reste.map((p) => p.symbol), ["DOGE-EUR"], "DOGE-Rest (2,46 €) wird verkauft, VET ohne EUR-Paar nicht");
  const h = plan.neu[0];
  assert.equal(h.menge, 0.3368);
  assert.equal(h.einstieg, 64.85);
  assert.ok(h.uebernommen && h.stopAbstand > 0 && h.zielAbstand > 0);
  assert.equal(plan.euro, 18.34);
  assert.equal(plan.euroFalsch, true);
  const ok = bot.planeAbgleich({ bestand: [{ currency: "EUR", available: "49.40" }], kurse, positionen: [], einsatz: 49.45 });
  assert.equal(ok.neu.length, 0);
  assert.equal(ok.euroFalsch, false);
});
