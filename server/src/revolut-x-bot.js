// Budget-capped Revolut X spot bot. Disabled by default; starts only after explicit dashboard action.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { DATA_DIR, envWert } from "./config.js";
// v5.8.0: Strategie (Einsatz nach Risiko, Stop-Loss, Gewinn sichern, Gewinnziel, Zeitlimit, Gebühren) in eigenem Modul.
import { ANTEIL_AM_UMSATZ, bewerteEinstieg, positionsGroesse, neuePosition, uebernehmePosition, pruefeAusstieg, stopKurs, abkuehlzeit, kennzahlen, simuliere, GEBUEHR, MAX_ANTEIL, MIN_VOLUME_EUR, RISIKO_PRO_TRADE, ZEITLIMIT_MS, RISIKO_GRENZEN, ANTEIL_GRENZEN, MAX_BUDGET_EUR } from "./handel-strategie.js";
// v5.10.0: Friday lernt aus jedem abgeschlossenen Trade (kleine Schritte, feste Leitplanken, abschaltbar).
import { normalisiere as lernNormalisiere, lerneAusTrade, lernDatensatz, anpassungFuer, zuruecksetzen as lernZuruecksetzen, lernUebersicht, ausAltenTrades, FELD_NAMEN, wertText } from "./handel-lernen.js";
import { eintragen as logbuchEintrag } from "./logbuch.js";
// v6.4.0: Dauer-Scan mit Lagebild – Friday erklärt, was sie sieht, rechnet und als Nächstes tut.
import { lagebild, findeEreignisse } from "./markt-lage.js";

// Real-money orders are fail-closed. Enable only after separate security review and explicit server-side configuration.
// v1.203.0: Der Schalter steht in server/.env. Früher wurde nur process.env gelesen, die .env-Datei aber nie
// in process.env übernommen, darum blieb der Handel trotz Freigabe gesperrt.
const LIVE_TRADING_ENABLED = envWert("FRIDAY_LIVE_TRADING_ENABLED") === "true";

const FILE = path.join(DATA_DIR, "revolut-x", "autohandel.json");
const API = "https://revx.revolut.com";
const MAX_OPEN_POSITIONS = 7; // v1.202.0: auf Kevins Wunsch 7 statt 5 gleichzeitige Positionen
const MAX_POSITION_SHARE = MAX_ANTEIL; // v5.8.0: 25 % statt 40 % je Position → mehr Streuung, Einsatz zusätzlich nach Risiko
const FEE_RESERVE_EUR = 1;
const TRADE_INTERVAL_MS = 60000;
// v6.4.0: Kevin will, dass Friday den Markt PERMANENT scannt – auch wenn der Autohandel aus ist. Früher alle 5 Min., jetzt jede Minute
// (nur öffentliche Kurse, keine Aufträge). Der Kursverlauf für die Regeln wird weiterhin nur alle 4 Min. gespeichert.
const SCAN_INTERVAL_MS = 60000;
const DEFAULT = { an: false, budget: 20, verlustLimit: 10, risiko: RISIKO_PRO_TRADE, maxAnteil: MAX_ANTEIL, startKapital: 0, einsatz: 0, positions: [], position: null, pending: null, beobachtungen: {}, trades: [], letzteAktion: 0, meldung: "Ausgeschaltet" };
let state = load();
let timer = null;
let observationTimer = null;
let tickLaeuft = false;
let observeLaeuft = false;
let quoteRequest = null;
let historyHydrationRunning = false;
const historyHydratedAt = new Map();

function load() {
  try {
    const raw = JSON.parse(fs.readFileSync(FILE, "utf8"));
    const loaded = { ...DEFAULT, ...raw };
    loaded.positions = Array.isArray(raw.positions) ? raw.positions : (raw.position ? [raw.position] : []);
    delete loaded.position;
    // v5.10.0: Lern-Zustand; beim ersten Start mit den bisherigen Verkäufen als Startwissen (ändert noch nichts).
    if (!raw.lernen) loaded.lernen = { ...lernNormalisiere({}), verlauf: ausAltenTrades(loaded.trades || []) };
    loaded.lernen = lernNormalisiere(loaded.lernen);
    return loaded;
  } catch { return { ...DEFAULT, lernen: lernNormalisiere({}) }; }
}
function save() {
  fs.mkdirSync(path.dirname(FILE), { recursive: true, mode: 0o700 });
  const tmp = FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2), { mode: 0o600 });
  fs.chmodSync(tmp, 0o600); fs.renameSync(tmp, FILE);
}
function auth() {
  const c = JSON.parse(fs.readFileSync(path.join(path.dirname(FILE), "zugang.json"), "utf8"));
  const privateKey = fs.readFileSync(path.join(path.dirname(FILE), "private.pem"), "utf8");
  return c?.apiKey && privateKey ? { apiKey: c.apiKey, privateKey } : null;
}
// v2.5.1: Revolut X signiert Pfad und Abfrage OHNE das "?" dazwischen (timestamp + method + path + query + body).
// Vorher wurde "pfad?abfrage" signiert, darum lehnte Revolut X jede Abfrage mit Parametern ab (401),
// z. B. die Auftrags-Historie, mit der Friday einen Auftrag nachprüft.
export function signaturText(ts, method, route, raw = "") {
  const i = route.indexOf("?");
  return ts + method + (i < 0 ? route : route.slice(0, i) + route.slice(i + 1)) + raw;
}
// v2.5.1: Revolut X hat den Auftrag sicher NICHT ausgeführt (z. B. Market-IOC wegen Preisschutz abgebrochen).
export function sicherNichtAusgefuehrt(o) {
  const status = String(o?.status || "").toLowerCase();
  return ["rejected", "cancelled", "canceled", "expired"].includes(status) && !(Number(o?.filled_quantity) > 0);
}
function grundText(o) {
  const r = String(o?.reject_reason || "");
  if (r.includes("slippage")) return "Preisschutz von Revolut X (Kurs wäre zu stark abgewichen)";
  return r ? `Revolut X: ${r}` : `Status ${o?.status}`;
}
const SPERRE_NACH_ABBRUCH_MS = 60 * 60000;
// v3.3.7: Kevin will, dass der Bot "eigentlich nie pausiert". Vorübergehende Störungen (Netz weg, Zeitüberschreitung,
// Revolut X überlastet, Kurs fehlt) überspringen nur die Runde; Friday versucht es mit wachsender Wartezeit erneut
// (1, 2, 4, 8, max. 15 Min.). Pausiert wird nur noch, wenn Weitermachen echtes Geld gefährden könnte:
// unklarer Auftrag (sonst Doppelkauf möglich), Verlustgrenze, fehlender Zugang oder gesperrter Echtgeldhandel.
// v3.5.0: Kevins Wunsch: Gewinne nicht wieder einsetzen, sondern als Guthaben zur Seite legen.
// Beim Verkauf fließt nur der Einsatz (bzw. bei Verlust der Rest) zurück ins Handelsgeld; der Gewinn geht ins Guthaben.
// Reine Buchhaltung in Friday: Das Geld bleibt auf Kevins Revolut-X-Konto, Auszahlen macht Kevin selbst.
export function verbucheVerkauf(einsatz, erloes, basis) {
  const e = Number(erloes) || 0, b = Number(basis) || 0;
  const gewinn = Math.max(0, e - b);
  return { einsatz: Number(einsatz || 0) + e - gewinn, guthabenPlus: gewinn };
}
function bucheVerkauf(qty, exit, pos) {
  const r = verbucheVerkauf(state.einsatz, qty * exit, qty * Number(pos.einstieg || 0));
  state.einsatz = r.einsatz;
  if (r.guthabenPlus > 0) state.guthaben = Number(state.guthaben || 0) + r.guthabenPlus;
}
export function mussPausieren(error, pendingOffen) {
  if (pendingOffen) return true;
  if (error?.pausieren) return true;
  const text = String(error?.message || error || "");
  return /Echtgeldhandel ist .*gesperrt|Revolut-X-Zugang fehlt|Signature verification|Unauthenticated/i.test(text) || error?.status === 401 || error?.status === 403;
}
export function wartezeitNachStoerung(anzahl) {
  return Math.min(15 * 60000, 60000 * 2 ** Math.max(0, Number(anzahl || 1) - 1));
}
async function signed(method, route, body) {
  const a = auth(); if (!a) throw Error("Revolut-X-Zugang fehlt.");
  const ts = Date.now().toString(), raw = body ? JSON.stringify(body) : "";
  const sig = crypto.sign(null, Buffer.from(signaturText(ts, method, route, raw)), a.privateKey).toString("base64");
  const r = await fetch(API + route, { method, headers: { "X-Revx-API-Key": a.apiKey, "X-Revx-Timestamp": ts, "X-Revx-Signature": sig, Accept: "application/json", "Content-Type": "application/json" }, ...(raw ? { body: raw } : {}), signal: AbortSignal.timeout(12000) });
  const text = await r.text(); let data = {}; try { data = text ? JSON.parse(text) : {}; } catch { /* safe generic error below */ }
  if (!r.ok) {
    // v1.204.0: Grund von Revolut X mitgeben (ohne Schlüssel), damit Kevin und das Log wissen, was falsch war.
    const grund = String(data?.message || data?.error?.message || data?.error || text || "").replace(/\s+/g, " ").slice(0, 160);
    const error = Error(`Revolut X antwortet mit Fehler ${r.status} bei ${method} ${route.split("?")[0]}${grund ? `: ${grund}` : "."}`);
    error.status = r.status;
    console.log("Revolut X Fehler", r.status, method, route.split("?")[0], grund);
    throw error;
  }
  return data?.data ?? data;
}
async function quotes() {
  if (quoteRequest) return quoteRequest;
  quoteRequest = (async () => {
  // Revolut X returns all active pairs when symbols is omitted. Friday trades EUR pairs only,
  // matching the user's EUR-denominated budget and avoiding implicit FX conversion.
  const url = API + "/api/1.0/public/tickers?region=EEA";
  const r = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw Error("Kursdaten sind gerade nicht verfügbar.");
  const d = await r.json();
  return (d?.data || []).map((x) => {
    const symbol = String(x.symbol || "").replaceAll("/", "-"), [base, quote] = symbol.split("-");
    const last = Number(x.last_price), change = Number(x.price_change_24h), previous = last - change;
    const day = previous > 0 ? change / previous * 100 : 0;
    return { symbol, base, quote, bid: Number(x.bid), ask: Number(x.ask), mid: Number(x.mid), day, change24h: day, quoteVolume24h: Number(x.quote_volume_24h || 0), region: x.region || "EEA" };
  }).filter((x) => x.quote === "EUR" && x.region === "EEA" && x.mid > 0 && x.bid > 0 && x.ask > 0);
  })();
  try { return await quoteRequest; }
  finally { quoteRequest = null; }
}
function startWert() {
  const kurse = state.kurse || [];
  return Number(state.einsatz || 0) + state.positions.reduce((sum, p) => {
    const q = kurse.find((x) => x.symbol === p.symbol);
    return sum + Number(p.menge || 0) * Number(q?.bid || q?.mid || p.einstieg || 0);
  }, 0);
}
function invested() { return state.positions.reduce((sum, p) => sum + Number(p.einsatz || 0), 0); }
function portfolioValue(qs) {
  return Number(state.einsatz || 0) + state.positions.reduce((sum, p) => {
    const q = qs.find((x) => x.symbol === p.symbol);
    return sum + Number(p.menge || 0) * Number(q?.bid || q?.mid || p.einstieg || 0);
  }, 0);
}
// v5.8.0: Verkaufs-Eintrag mit geschätzten Gebühren (0,09 % je Auftrag) und Ergebnis netto.
function verkaufEintrag(symbol, qty, exit, pos, grund, result) {
  const betrag = qty * exit, basis = qty * Number(pos.einstieg || 0), pnl = betrag - basis;
  const gebuehr = betrag * GEBUEHR, kaufAnteil = Number(pos.gebuehrKauf ?? Number(pos.einsatz || 0) * GEBUEHR) * (Number(pos.menge) ? Math.min(1, qty / Number(pos.menge)) : 1);
  return { art: "Verkauf", symbol, menge: qty, preis: exit, betrag, basis, grund, pnl, gebuehr, pnlNetto: pnl - gebuehr - kaufAnteil, haltedauerMin: Math.round((Date.now() - Number(pos.seit || Date.now())) / 60000), status: result?.status || result?.state || "ausgeführt" };
}
function logTrade(t) { state.trades.push({ zeit: new Date().toISOString(), ...t }); state.trades = state.trades.slice(-100); }
async function orderDetails(venueOrderId, clientOrderId, symbol, createdAt) {
  let latest = null;
  const waits = [0, 500, 1000, 2000, 4000];
  for (const wait of waits) {
    if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
    if (!venueOrderId) break;
    try {
      latest = await signed("GET", `/api/1.0/orders/${encodeURIComponent(venueOrderId)}`);
      if (Number(latest?.filled_quantity) > 0 || ["rejected", "cancelled", "expired"].includes(String(latest?.status || "").toLowerCase())) return latest;
    } catch (error) {
      if (error.status !== 404) throw error;
    }
  }
  const since = Math.max(0, Number(createdAt || Date.now()) - 5 * 60000);
  const query = `symbols=${encodeURIComponent(symbol)}&start_date=${since}&end_date=${Date.now()}&limit=1000`;
  const history = await signed("GET", `/api/1.0/orders/historical?${query}`);
  const rows = Array.isArray(history) ? history : (Array.isArray(history?.orders) ? history.orders : []);
  const match = rows.find((row) => row.client_order_id === clientOrderId);
  if (match) return match;
  throw Error("Auftrag ist bei Revolut X noch nicht sicher bestätigt. Friday bleibt pausiert; bitte Auftrag in Revolut X prüfen. Kein Neuversuch.");
}
async function order(side, q, price, position = null) {
  if (!LIVE_TRADING_ENABLED) throw Error("Echtgeldhandel ist aus Sicherheitsgründen gesperrt. Friday kann den Markt beobachten, aber keine echten Aufträge senden.");
  const clientOrderId = crypto.randomUUID();
  const sellSize = side === "sell" ? await verkaufsMenge(q.symbol, position.menge) : null;
  // v9.4.0: Käufe als Limit-Auftrag „sofort oder gar nicht“ (IOC) knapp über dem Briefkurs statt als Market-Auftrag.
  // Revolut X hat Market-Käufe fast immer mit „cancelled_ioc_slippage_protection“ abgebrochen (1.276-mal), darum kaufte
  // Friday seit dem 19.12. nichts mehr. Verkäufe bleiben Market (die liefen immer durch).
  const config = side === "buy" ? { limit: kaufAuftrag(price, q.ask, await paarRegeln(q.symbol)) } : { market: { base_size: sellSize } };
  if (side === "buy" && !(Number(config.limit.base_size) > 0)) throw Object.assign(Error(`Kauf ${q.symbol}: Betrag zu klein für die Schrittweite des Paares.`), { nichtAusgefuehrt: true });
  const body = { client_order_id: clientOrderId, symbol: q.symbol, side, order_configuration: config };
  state.pending = { clientOrderId, symbol: q.symbol, side, seit: Date.now() }; save();
  let result;
  try { result = await signed("POST", "/api/1.0/orders", body); }
  catch (e) {
    // v1.204.0: 4xx = Revolut X hat den Auftrag abgelehnt, er existiert nicht. Keine Prüf-Sperre nötig,
    // Position bleibt, Bot pausiert mit Grund. Bei Netzfehlern/5xx bleibt die Sperre (Ausgang unklar).
    if (e.status >= 400 && e.status < 500) { state.pending = null; save(); }
    throw e;
  }
  if (!result?.venue_order_id && !result?.client_order_id) throw Error("Revolut-X-Antwort unklar; Bot pausiert, bitte Aufträge in Revolut X prüfen.");
  if (!Number(result.filled_quantity)) result = await orderDetails(result.venue_order_id, clientOrderId, q.symbol, state.pending.seit);
  if (sicherNichtAusgefuehrt(result)) {
    // v2.5.1: Revolut X bestätigt selbst, dass nichts gekauft/verkauft wurde. Kein unklarer Auftrag,
    // also keine Prüf-Sperre. Das Paar wird eine Stunde gesperrt, damit Friday es nicht jede Minute neu versucht.
    state.pending = null;
    state.sperren = { ...(state.sperren || {}), [q.symbol]: Date.now() + SPERRE_NACH_ABBRUCH_MS };
    save();
    console.log("Revolut X: Auftrag nicht ausgeführt", q.symbol, side, result.status, result.reject_reason || "");
    const error = Error(`${side === "buy" ? "Kauf" : "Verkauf"} ${q.symbol} nicht ausgeführt: ${grundText(result)}. Es wurde nichts ${side === "buy" ? "gekauft" : "verkauft"}.`);
    error.nichtAusgefuehrt = true;
    throw error;
  }
  if (!Number(result.filled_quantity || result.quantity)) { const e = Error("Ausführung nicht bestätigt; Bot pausiert. Bitte Auftrag in Revolut X prüfen."); e.pausieren = true; throw e; }
  state.pending = null; save();
  return result;
}
// v1.204.0: Verkaufsmenge an echten Bestand und Schrittweite des Paares anpassen.
// Revolut X lehnt (422) ab, wenn mehr verkauft wird als verfügbar ist oder die Menge zu viele Nachkommastellen hat.
const ohneNullen = (t) => (t.includes(".") ? t.replace(/\.?0+$/, "") : t);
export function rundeMenge(menge, schritt) {
  const m = Number(menge), st = Number(schritt);
  if (!(m > 0)) return "0";
  if (!(st > 0)) return ohneNullen((Math.floor(m * 1e8) / 1e8).toFixed(8));
  const stellen = Math.max(0, Math.min(12, Math.ceil(-Math.log10(st) - 1e-9)));
  const n = Math.floor(m / st + 1e-9) * st;
  return ohneNullen(n.toFixed(stellen)) || "0";
}
// v9.4.0: Kauf-Limit = Briefkurs + KAUF_SPIELRAUM, aufgerundet auf die Preis-Schrittweite; Menge = Betrag / Limit,
// abgerundet auf die Mengen-Schrittweite. So kostet der Kauf nie mehr als der geplante Betrag.
export const KAUF_SPIELRAUM = 0.0015;
export function kaufAuftrag(betrag, ask, regeln = {}) {
  const a = Number(ask), qs = Number(regeln.quote_step || 0);
  let preis = a * (1 + KAUF_SPIELRAUM);
  let preisText;
  if (qs > 0) {
    const stellen = Math.max(0, Math.min(12, Math.ceil(-Math.log10(qs) - 1e-9)));
    preis = Math.ceil(preis / qs - 1e-9) * qs;
    preisText = ohneNullen(preis.toFixed(stellen));
  } else preisText = ohneNullen(preis.toPrecision(8));
  const menge = rundeMenge(Number(betrag) / Number(preisText), regeln.base_step);
  return { base_size: menge, price: preisText, time_in_force: "ioc", execution_instructions: [] };
}
let paarCache = { at: 0, daten: null };
async function paarRegeln(symbol) {
  const [base, quote] = symbol.split("-");
  try {
    if (!paarCache.daten || Date.now() - paarCache.at > 6 * 3600e3) paarCache = { at: Date.now(), daten: await signed("GET", "/api/1.0/configuration/pairs") };
    return paarCache.daten?.[`${base}/${quote}`] || paarCache.daten?.[symbol] || {};
  } catch { return {}; }
}
// v10.8.0: freies EUR bei Revolut X (null = nicht lesbar, dann gilt die eigene Rechnung wie bisher).
export function euroAusBestand(bal) {
  const row = (Array.isArray(bal) ? bal : []).find((b) => String(b.currency).toUpperCase() === "EUR");
  const v = Number(row?.available);
  return row && Number.isFinite(v) ? v : (Array.isArray(bal) ? 0 : null);
}
async function freiesEuroGuthaben() {
  try { return euroAusBestand(await signed("GET", "/api/1.0/balances")); } catch { return null; }
}
const euroText = (frei) => `Revolut X hat nur ${frei.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} € frei – zu wenig für einen Kauf. Friday kauft erst wieder, wenn mehr Euro im Revolut-X-Konto sind.`;
async function verkaufsMenge(symbol, menge) {
  const [base, quote] = symbol.split("-");
  let verfuegbar = Number(menge), schritt = 0;
  try {
    const bal = await signed("GET", "/api/1.0/balances");
    const row = (Array.isArray(bal) ? bal : []).find((b) => String(b.currency).toUpperCase() === base);
    if (row && Number.isFinite(Number(row.available))) verfuegbar = Math.min(verfuegbar, Number(row.available));
  } catch { /* Bestand nicht lesbar: gespeicherte Menge verwenden */ }
  try {
    const pairs = await signed("GET", "/api/1.0/configuration/pairs");
    const p = pairs?.[`${base}/${quote}`] || pairs?.[symbol];
    schritt = Number(p?.base_step || p?.base_increment || 0);
  } catch { /* Regeln nicht lesbar: auf 8 Nachkommastellen abrunden */ }
  const size = rundeMenge(verfuegbar, schritt);
  if (!(Number(size) > 0)) throw Error(`Kein verkaufbarer ${base}-Bestand bei Revolut X gefunden; bitte in der App prüfen.`);
  return size;
}
export function pruefeRisikogrenzen({ budget, verlustLimit, einsatz, investiert = 0, offenePositionen = 0, tradesHeute: anzahlTradesHeute = 0 } = {}) {
  const values = [budget, verlustLimit, einsatz, investiert, offenePositionen, anzahlTradesHeute].map(Number);
  if (!values.every(Number.isFinite)) return { ok: false, error: "Risikoprüfung abgebrochen: ungültige Zahlenwerte." };
  const [b, limit, cash, used, positions, dailyTrades] = values;
  if (b < 5 || b > MAX_BUDGET_EUR || limit < 1 || limit > b) return { ok: false, error: "Risikoprüfung abgebrochen: Budget oder Verlustgrenze außerhalb der erlaubten Grenzen." };
  if (cash < 0 || used < 0 || cash + used > b + 0.01) return { ok: false, error: "Risikoprüfung abgebrochen: Budgetüberschreitung oder negativer Kassenbestand." };
  if (!Number.isInteger(positions) || positions < 0 || positions >= MAX_OPEN_POSITIONS) return { ok: false, error: "Risikoprüfung abgebrochen: maximale Zahl offener Positionen erreicht." };
  if (!Number.isInteger(dailyTrades) || dailyTrades < 0 || dailyTrades >= 10) return { ok: false, error: "Risikoprüfung abgebrochen: Tageslimit von 10 Trades erreicht." };
  return { ok: true };
}

export function berechneMaximalenEinsatz(einsatz, budget, anteil = MAX_POSITION_SHARE) {
  const cash = Number(einsatz), cap = Number(budget), a = Number(anteil) > 0 ? Number(anteil) : MAX_POSITION_SHARE;
  if (!Number.isFinite(cash) || !Number.isFinite(cap) || cash <= FEE_RESERVE_EUR || cap <= 0) return 0;
  return Math.max(0, Math.floor(Math.min(cash - FEE_RESERVE_EUR, cap * a) * 100) / 100);
}
// v5.10.0: Grund-Schwelle 0,3 % plus das, was Friday insgesamt gelernt hat (je Münze kann noch etwas dazukommen).
function eintrittsschwelle() {
  return 0.003 + anpassungFuer(state.lernen, "").schwelleExtra;
}
function tradesHeute() {
  const today = new Date().toISOString().slice(0, 10);
  return state.trades.filter((t) => String(t.zeit || "").slice(0, 10) === today).length;
}
function geschlosseneVerkaeufe(symbol) {
  return state.trades.filter((t) => t.art === "Verkauf" && Number.isFinite(t.pnl) && (!symbol || t.symbol === symbol));
}
// v5.8.0: Ergebnis nach (geschätzten) Gebühren, falls vorhanden.
const netto = (t) => (Number.isFinite(Number(t.pnlNetto)) ? Number(t.pnlNetto) : Number(t.pnl));
// v5.10.0: Nach jedem Verkauf lernen. Jede Änderung mit Grund ins Logbuch (Bereich Traden) und ins Server-Log.
function lerneVerkauf(eintrag, pos) {
  try {
    const r = lerneAusTrade(state.lernen, lernDatensatz({ ...eintrag, zeit: new Date().toISOString() }, pos));
    state.lernen = r.zustand;
    for (const a of r.aenderungen) {
      const wo = a.bereich === "alle" ? "alle Münzen" : a.bereich;
      const text = `${FELD_NAMEN[a.feld] || a.feld} (${wo}): ${wertText(a.feld, a.von)} → ${wertText(a.feld, a.nach)}`;
      console.log("Revolut X Bot lernt:", text, "–", a.grund);
      logbuchEintrag({ bereich: "markt", titel: `Trading-Bot hat gelernt: ${text}`, details: `${a.grund} Auslöser: ${a.ausTrade}.`, quelle: "revolut-x-bot" });
    }
  } catch (e) { console.log("Revolut X Bot: Lernen übersprungen", String(e?.message || e).slice(0, 120)); }
}
function analysiere(qs, now = Date.now()) {
  // v5.8.0: gleiche Regeln wie im Strategie-Test (handel-strategie.js). Rangfolge nach Schwung je Schwankung.
  return qs.map((q) => {
    const hist = state.beobachtungen[q.symbol] || [];
    const anpassung = anpassungFuer(state.lernen, q.symbol, now);
    const b = bewerteEinstieg({ q, hist, now, schwelle: 0.003, anpassung });
    return { ...q, ...b, threshold: b.schwelle, abkuehlFaktor: anpassung.abkuehlFaktor };
  }).sort((a, b) => Number(b.eligible) - Number(a.eligible) || Number(b.rang ?? -Infinity) - Number(a.rang ?? -Infinity) || b.quoteVolume24h - a.quoteVolume24h);
}
function recordObservations(qs, now) {
  if (now - Number(state.letzteBeobachtung || 0) < 4 * 60000) return false;
  const active = new Set(qs.map((q) => q.symbol));
  for (const q of qs) {
    const h = state.beobachtungen[q.symbol] || [];
    h.push({ at: now, mid: q.mid });
    state.beobachtungen[q.symbol] = h.filter((x) => x.at > now - 4 * 3600000).slice(-50);
  }
  for (const symbol of Object.keys(state.beobachtungen)) {
    state.beobachtungen[symbol] = state.beobachtungen[symbol].filter((x) => x.at > now - 4 * 3600000);
    if (!state.beobachtungen[symbol].length && !active.has(symbol)) delete state.beobachtungen[symbol];
  }
  state.letzteBeobachtung = now;
  state.analysen = analysiere(qs, now);
  return true;
}
async function observeMarket() {
  if (observeLaeuft || tickLaeuft) return;
  observeLaeuft = true;
  try {
    const qs = await quotes(), now = Date.now();
    if (qs.length) {
      state.kurse = qs.map((q) => ({ ...q, zeit: now }));
      recordObservations(qs, now);
      state.analysen = analysiere(qs, now);
      state.scanZeit = now;
      nachScan(qs.length, now);
      save();
      hydrateHistory(qs);
    }
  } catch { /* Public market outages do not place orders or change trading state. */ }
  finally { observeLaeuft = false; }
}
// v6.4.0: Zähler für den Dauer-Scan und Ereignisse (neuer Kaufkandidat, starke Bewegung). Höchstens ein Scan pro 50 Sek.
// gezählt, weil Beobachtung und Handelsrunde beide jede Minute laufen können.
function nachScan(anzahlMaerkte, now = Date.now()) {
  const sc = state.scan || {};
  if (now - Number(sc.letzte || 0) < 50000) return;
  const tag = new Date(now).toISOString().slice(0, 10);
  state.scan = { seit: sc.seit || now, anzahl: Number(sc.anzahl || 0) + 1, heute: sc.tag === tag ? Number(sc.heute || 0) + 1 : 1, tag, letzte: now, maerkte: anzahlMaerkte, taktSek: SCAN_INTERVAL_MS / 1000 };
  try {
    const r = findeEreignisse(state.analysen || [], state.scanMerker || {}, now);
    state.scanMerker = r.merker;
    if (r.ereignisse.length) {
      state.ereignisse = [...(state.ereignisse || []), ...r.ereignisse].slice(-60);
      for (const e of r.ereignisse) if (e.art === "hoch" || e.art === "runter") logbuchEintrag({ bereich: "markt", titel: `Markt-Scan: ${e.text}`, details: "Friday beobachtet nur, das ist keine Kaufentscheidung.", quelle: "markt-scan" });
    }
  } catch (e) { console.log("Markt-Scan: Ereignisse übersprungen", String(e?.message || e).slice(0, 120)); }
}
// v6.4.0: Kursverlauf der letzten 4 Std. für die Grafik (sonst war sie beim Öffnen leer und baute sich erst langsam auf).
function verlaeufe() {
  const pos = state.positions.map((p) => p.symbol);
  const kand = (state.analysen || []).filter((a) => a.eligible).slice(0, 4).map((a) => a.symbol);
  const top = [...(state.kurse || [])].sort((a, b) => Number(b.quoteVolume24h || 0) - Number(a.quoteVolume24h || 0)).slice(0, 4).map((k) => k.symbol);
  const out = {};
  for (const sym of [...new Set([...pos, ...kand, ...top])].slice(0, 10)) {
    const h = state.beobachtungen[sym] || [];
    if (h.length) out[sym] = h.map((x) => ({ at: x.at, mid: x.mid }));
  }
  return out;
}
function marktLage() {
  return lagebild({ kurse: state.kurse || [], analysen: state.analysen || [], positions: state.positions.map(mitGrenzen), an: state.an, pending: state.pending,
    budget: state.budget, einsatz: state.einsatz, trades: state.trades, lernen: lernUebersicht(state.lernen), eintrittsschwelle: eintrittsschwelle(),
    scan: state.scan || {}, ereignisse: state.ereignisse || [] });
}
// v6.4.0: Fridays Markt-Bericht zum Vorlesen ("Friday, wie läuft der Markt?"). Holt bei Bedarf frische Kurse.
export async function revxMarktBericht() {
  // höchstens 4 Sek. auf frische Kurse warten, damit Friday nicht lange stumm bleibt
  if (!state.scanZeit || Date.now() - state.scanZeit > 3 * 60000) await Promise.race([observeMarket(), new Promise((r) => setTimeout(r, 4000))]);
  return marktLage();
}
function scheduleObservation() {
  if (observationTimer) return;
  observationTimer = setInterval(observeMarket, SCAN_INTERVAL_MS);
  observationTimer.unref?.();
  observeMarket();
}
async function hydrateHistory(qs) {
  if (historyHydrationRunning) return;
  historyHydrationRunning = true;
  try {
    // v6.5.0: Kursverlauf für ALLE EUR-Paare laden (vorher nur die mit viel Umsatz) – sonst blieben kleine Münzen
    // stundenlang bei "noch zu wenig Kursverlauf" und Friday kaufte immer dieselben großen.
    const symbols = [...qs].sort((a, b) => b.quoteVolume24h - a.quoteVolume24h);
    for (const q of symbols) {
      if (historyHydratedAt.get(q.symbol) > Date.now() - 30 * 60000) continue;
      historyHydratedAt.set(q.symbol, Date.now());
      try {
        const until = Date.now(), since = until - 4 * 3600000;
        const url = `${API}/api/1.0/public/candles/${encodeURIComponent(q.symbol)}?interval=5&since=${since}&until=${until}&region=EEA`;
        const r = await fetch(url, { signal: AbortSignal.timeout(10000) });
        if (r.ok) {
          const data = await r.json();
          const rows = (data?.data || []).map((c) => ({ at: Number(c.start), mid: Number(c.close) })).filter((x) => x.at > 0 && x.mid > 0);
          if (rows.length) {
            const current = state.beobachtungen[q.symbol] || [];
            const unique = new Map([...rows, ...current].map((x) => [x.at, x]));
            state.beobachtungen[q.symbol] = [...unique.values()].filter((x) => x.at > until - 4 * 3600000).sort((a, b) => a.at - b.at).slice(-50);
          }
        }
      } catch { /* Keep local observations if a historical request is unavailable. */ }
      save();
      await new Promise((resolve) => setTimeout(resolve, 1100));
    }
  } finally { historyHydrationRunning = false; }
}
// v10.8.0: Abgleich mit dem echten Revolut-X-Konto (alle 30 Min.). Kevin hatte HYPE für ~22 € auf dem Konto,
// das Friday nicht mehr als Position kannte – ohne Stopp und Ziel. Münzen ab BESTAND_MIN_EUR Wert mit EUR-Paar,
// die Friday nicht führt, übernimmt sie jetzt als Position (Stopp/Ziel ab heutigem Kurs, Kevins Wahl 24.12.).
// Stimmt Fridays freies Geld nicht mit dem Konto, wird es korrigiert und die Verlustgrenze zählt ab dem echten Stand.
export const BESTAND_MIN_EUR = 5;
// Kleine Reste (0,50 € bis 5 €) mit EUR-Paar verkauft Friday sofort (Kevin 24.12.: „die soll sie auch nehmen und verkaufen“).
// Darunter (oder ohne EUR-Paar, z. B. ZKJ/VET/MEW nur gegen USD) lässt Revolut X keinen sinnvollen Verkauf zu.
export const REST_MIN_EUR = 0.5;
const ABGLEICH_MS = 30 * 60000;
export function planeAbgleich({ bestand, kurse, positionen, analysen = [], einsatz, now = Date.now() }) {
  const gefuehrt = new Set((positionen || []).map((p) => p.symbol));
  const neu = [], reste = [];
  for (const row of Array.isArray(bestand) ? bestand : []) {
    const c = String(row.currency || "").toUpperCase();
    if (!c || c === "EUR") continue;
    const symbol = `${c}-EUR`, q = (kurse || []).find((k) => k.symbol === symbol);
    const menge = Number(row.available), bid = Number(q?.bid);
    if (!q || !(menge > 0) || !(bid > 0) || gefuehrt.has(symbol)) continue;
    const wert = menge * bid;
    if (wert < BESTAND_MIN_EUR) { if (wert >= REST_MIN_EUR) reste.push({ symbol, menge, wert, einstieg: bid }); continue; }
    const profil = analysen.find((a) => a.symbol === symbol);
    neu.push({ ...neuePosition({ symbol, menge, einstieg: bid, einsatz: wert, now, profil }), uebernommen: true });
  }
  const euro = euroAusBestand(bestand);
  const euroFalsch = euro != null && Math.abs(Number(einsatz || 0) - euro) > 0.5;
  return { neu, reste, euro, euroFalsch };
}
async function bestandAbgleichen(qs, now) {
  if (now - Number(state.letzterAbgleich || 0) < ABGLEICH_MS) return;
  let bestand;
  try { bestand = await signed("GET", "/api/1.0/balances"); } catch { return; }
  state.letzterAbgleich = now;
  const plan = planeAbgleich({ bestand, kurse: qs, positionen: state.positions, analysen: state.analysen, einsatz: state.einsatz, now });
  if (!plan.neu.length && !plan.reste.length && !plan.euroFalsch) return;
  const vorher = Number(state.einsatz || 0);
  let erloes = 0;
  const verkauft = [];
  for (const rest of plan.reste) {
    const q = qs.find((k) => k.symbol === rest.symbol);
    try {
      const result = await order("sell", q, q.bid, rest);
      const qty = Number(result.filled_quantity || result.quantity || rest.menge);
      const exit = Number(result.average_fill_price || result.price || q.bid);
      erloes += qty * exit * (1 - GEBUEHR);
      logTrade(verkaufEintrag(rest.symbol, qty, exit, { ...rest, seit: now }, "Rest vom Konto verkauft", result));
      verkauft.push(rest.symbol.replace("-EUR", ""));
      logbuchEintrag({ bereich: "markt", titel: `Trading-Bot verkauft Rest ${rest.symbol.replace("-EUR", "")}`, details: `${qty} Stück für etwa ${(qty * exit).toFixed(2)} €.`, quelle: "revolut-x-bot" });
    } catch (e) {
      if (state.pending) throw e; // Ausgang unklar: Sicherheits-Sperre wie bei jedem Auftrag
      console.log("Revolut X Bot Abgleich: Rest nicht verkauft", rest.symbol, String(e.message || e).slice(0, 160));
    }
  }
  for (const pos of plan.neu) {
    state.positions.push(pos);
    logbuchEintrag({ bereich: "markt", titel: `Trading-Bot übernimmt ${pos.symbol.replace("-EUR", "")} vom Konto`, details: `${pos.menge} Stück, etwa ${pos.einsatz.toFixed(2)} € – Stopp und Ziel ab heutigem Kurs.`, quelle: "revolut-x-bot" });
  }
  if (plan.euro != null) state.einsatz = plan.euro + erloes;
  state.startKapital = portfolioValue(qs);
  const teile = [];
  if (verkauft.length) teile.push(`Reste ${verkauft.join(", ")} verkauft`);
  if (plan.neu.length) teile.push(`${plan.neu.map((p) => p.symbol.replace("-EUR", "")).join(", ")} vom Konto übernommen`);
  if (plan.euroFalsch) teile.push(`freies Geld von ${vorher.toFixed(2)} € auf echte ${plan.euro.toFixed(2)} € korrigiert`);
  state.meldung = `Abgleich mit Revolut X: ${teile.join(", ")}. Die Verlustgrenze zählt jetzt ab ${state.startKapital.toFixed(2)} €.`;
  console.log("Revolut X Bot Abgleich:", state.meldung);
  save();
}
async function tick() {
  if (!state.an || tickLaeuft) return;
  if (Number(state.naechsterVersuch || 0) > Date.now()) return; // v3.3.7: Wartezeit nach kurzer Störung
  tickLaeuft = true;
  try {
    const qs = await quotes();
    if (qs.length < 1) throw Error("Keine aktiven EUR-Kryptopaare gefunden.");
    const now = Date.now();
    state.kurse = qs.map((q) => ({ ...q, change24h: q.day, zeit: now }));
    recordObservations(qs, now);
    state.analysen = analysiere(qs, now);
    state.scanZeit = now; nachScan(qs.length, now);
    await bestandAbgleichen(qs, now);
    const stopAt = Math.max(0, state.startKapital - state.verlustLimit);
    if (state.positions.length && portfolioValue(qs) <= stopAt) {
      state.meldung = "Verlustgrenze erreicht; offene Positionen werden geschlossen …"; save();
      for (const pos of [...state.positions]) {
        const q = qs.find((x) => x.symbol === pos.symbol);
        if (!q) throw Error(`Kurs für ${pos.symbol} fehlt; neuer Versuch gleich.`);
        const result = await order("sell", q, q.bid, pos);
        const qty = Number(result.filled_quantity || result.quantity || pos.menge);
        const exit = Number(result.average_fill_price || result.price || q.bid);
        bucheVerkauf(qty, exit, pos); state.positions = state.positions.filter((p) => p.symbol !== pos.symbol);
        const eintragLimit = verkaufEintrag(q.symbol, qty, exit, pos, "Verlustlimit", result);
        logTrade(eintragLimit); lerneVerkauf(eintragLimit, pos);
      }
      state.an = false; state.letzteAktion = now; state.meldung = "Verlustgrenze erreicht; Positionen verkauft und Autohandel gestoppt."; save(); return;
    }

    for (const alt of [...state.positions]) {
      const q = qs.find((x) => x.symbol === alt.symbol);
      if (!q) continue; // v3.3.7: Kurs fehlt gerade; Position bleibt, nächste Runde neu prüfen
      // v5.8.0: Stop-Loss, Gewinn sichern (Nachzieh-Stopp), Gewinnziel, Trendabbruch, Zeitlimit – alles am Verkaufskurs (bid).
      const hist = state.beobachtungen[q.symbol] || [], old = hist.filter((x) => x.at <= now - 55 * 60000).at(-1);
      const change1h = old ? q.mid / old.mid - 1 : null;
      const pruefung = pruefeAusstieg({ pos: uebernehmePosition(alt, q.bid), bid: q.bid, change1h, now });
      const pos = pruefung.pos;
      state.positions = state.positions.map((p) => (p.symbol === pos.symbol ? pos : p)); // Höchstkurs/Stopp merken
      if (pruefung.verkaufen) {
        state.meldung = `Verkauf ${q.symbol} wird verarbeitet (${pruefung.grund}) …`; save();
        let result;
        try { result = await order("sell", q, q.bid, pos); }
        catch (e) { if (!e.nichtAusgefuehrt && mussPausieren(e, state.pending)) throw e; state.meldung = `Verkauf ${q.symbol} gerade nicht möglich: ${String(e.message || e).slice(0, 120)} Neuer Versuch in der nächsten Runde.`; save(); continue; } // Position bleibt, nächster Versuch im nächsten Durchlauf
        const qty = Number(result.filled_quantity || result.quantity || pos.menge);
        const exit = Number(result.average_fill_price || result.price || q.bid);
        bucheVerkauf(qty, exit, pos); state.positions = state.positions.filter((p) => p.symbol !== pos.symbol);
        state.letzteAktion = now;
        const eintrag = verkaufEintrag(q.symbol, qty, exit, pos, pruefung.grund, result);
        logTrade(eintrag);
        lerneVerkauf(eintrag, pos); // v5.10.0: aus diesem Trade lernen
        // v5.8.0: Abkühlzeit – dasselbe Paar nicht sofort wieder kaufen (30 Min. nach Gewinn, 3 Std. nach Verlust)
        state.sperren = { ...(state.sperren || {}), [q.symbol]: now + abkuehlzeit(eintrag.pnlNetto, anpassungFuer(state.lernen, q.symbol, now).abkuehlFaktor) };
      }
    }

    const held = new Set(state.positions.map((p) => p.symbol));
    const sperren = Object.fromEntries(Object.entries(state.sperren || {}).filter(([, bis]) => bis > now));
    state.sperren = sperren;
    const candidates = analysiere(qs, now).filter((q) => q.eligible && !held.has(q.symbol) && !sperren[q.symbol]);
    let abbruch = "";
    let bought = 0;
    // v10.8.0: Echtes freies Euro-Guthaben bei Revolut X lesen. Friday rechnete mit 49 € „frei“, Revolut X hatte
    // aber nur 18,34 € – jeder Kauf über 25 € kam als 422 „Insufficient balance“ zurück. Jetzt nie mehr als wirklich da ist.
    let euroFrei = candidates.length ? await freiesEuroGuthaben() : null;
    while (candidates.length && state.positions.length < MAX_OPEN_POSITIONS && state.einsatz > FEE_RESERVE_EUR && tradesHeute() < 10) {
      const q = candidates.shift();
      const risk = pruefeRisikogrenzen({
        budget: state.budget, verlustLimit: state.verlustLimit, einsatz: state.einsatz,
        investiert: invested(), offenePositionen: state.positions.length, tradesHeute: tradesHeute(),
      });
      if (!risk.ok) { state.meldung = risk.error; break; }
      // v5.8.0: Einsatz nach Risiko (max. 1,5 % des Budgets Verlust, wenn der Stopp greift), höchstens 25 % des Budgets.
      const spendRoh = Math.min(berechneMaximalenEinsatz(state.einsatz, state.budget, anteil()), positionsGroesse({ budget: state.budget, frei: state.einsatz, stopAbstand: q.stopAbstand, kosten: q.kosten, reserve: FEE_RESERVE_EUR, risiko: risiko(), maxAnteil: anteil(), gewicht: q.gewicht }));
      // v6.5.0: Bei kleinen Münzen nie mehr als 0,5 % des Tagesumsatzes auf einmal kaufen (sonst schiebt Friday den Kurs selbst).
      const umsatzGrenze = Math.floor(Number(q.quoteVolume24h || 0) * ANTEIL_AM_UMSATZ * 100) / 100;
      let spend = umsatzGrenze >= 2 ? Math.min(spendRoh, umsatzGrenze) : 0;
      if (euroFrei != null) {
        const echt = Math.floor((euroFrei - FEE_RESERVE_EUR) * 100) / 100;
        if (echt < 2) { state.meldung = euroText(euroFrei); break; }
        spend = Math.min(spend, echt);
      }
      if (!(spend > 0)) { if (spendRoh > 0) continue; break; }
      state.meldung = `Kauf ${q.symbol} wird verarbeitet …`; save();
      let result;
      try { result = await order("buy", q, spend); }
      catch (e) { if (!e.nichtAusgefuehrt) throw e; abbruch = e.message; break; } // nichts gekauft; nächster Versuch im nächsten Durchlauf
      const qty = Number(result.filled_quantity || result.quantity || 0);
      const fill = Number(result.average_fill_price || result.price || q.ask);
      if (!(qty > 0)) { const e = Error("Füllung nicht bestätigt; Bot pausiert, bitte Revolut X prüfen."); e.pausieren = true; throw e; }
      const cost = qty * fill;
      if (euroFrei != null) euroFrei = Math.max(0, euroFrei - cost * (1 + GEBUEHR));
      state.einsatz = Math.max(0, state.einsatz - cost);
      state.positions.push(neuePosition({ symbol: q.symbol, menge: qty, einstieg: fill, einsatz: cost, now, profil: q }));
      held.add(q.symbol); state.letzteAktion = now; bought++;
      logTrade({ art: "Kauf", symbol: q.symbol, menge: qty, preis: fill, betrag: cost, grund: `Signal aus ${qs.length} Märkten; Score ${q.score.toFixed(4)}, 1 Std. ${(q.change1h * 100).toFixed(2)} %, 24 Std. ${q.day.toFixed(2)} %, Spread ${(q.spread * 100).toFixed(2)} % · Stopp −${(q.stopAbstand * 100).toFixed(1)} %, Ziel +${(q.zielAbstand * 100).toFixed(1)} %`, gebuehr: cost * GEBUEHR, trend1h: q.change1h, trend3h: q.change3h, trend24h: q.day, score: q.score, threshold: q.threshold, status: result.status || result.state || "ausgeführt" });
    }
    state.stoerungen = 0; state.naechsterVersuch = 0;
    state.meldung = abbruch && !bought ? `${abbruch} Erneuter Versuch für dieses Paar frühestens in 60 Min.` : bought ? `${bought} ${bought === 1 ? "Kauf" : "Käufe"} nach Marktsignal ausgeführt; ${state.positions.length} Position${state.positions.length === 1 ? "" : "en"} offen.` : candidates.length ? "Freies Budget wird für weitere passende Signale zurückgehalten." : `Analysiert ${qs.length} EUR-Märkte; derzeit kein neues ausreichend starkes Signal.`;
    save();
  } catch (e) {
    const text = String(e?.message || e).slice(0, 160);
    if (mussPausieren(e, state.pending)) {
      state.an = false; state.fortsetzenNachPruefung = !!state.pending; state.meldung = `Pausiert: ${text}`;
    } else {
      state.stoerungen = Number(state.stoerungen || 0) + 1;
      const warte = wartezeitNachStoerung(state.stoerungen);
      state.naechsterVersuch = Date.now() + warte;
      state.meldung = `Läuft weiter. Kurze Störung (${text}); neuer Versuch in ${Math.round(warte / 60000)} Min.`;
      console.log("Revolut X Bot: Störung, läuft weiter", state.stoerungen, text);
    }
    save();
  }
  finally { tickLaeuft = false; }
}
function schedule() { if (timer) clearInterval(timer); timer = setInterval(tick, TRADE_INTERVAL_MS); timer.unref?.(); }
export function revxBotStatus() {
  const exits = geschlosseneVerkaeufe().slice(-10);
  return {
    an: state.an, budget: state.budget, verlustLimit: state.verlustLimit, startKapital: state.startKapital,
    einsatz: state.einsatz, guthaben: Number(state.guthaben || 0), ausgezahlt: Number(state.ausgezahlt || 0), positions: state.positions.map(mitGrenzen), position: state.positions[0] ? mitGrenzen(state.positions[0]) : null, pending: state.pending, kurse: state.kurse || [],
    analysen: state.analysen || [], anzahlMaerkte: (state.kurse || []).length, scanZeit: state.scanZeit || null,
    lernen: lernUebersicht(state.lernen), eintrittsschwelle: eintrittsschwelle(),
    treffer: exits.length ? exits.filter((t) => t.pnl > 0).length / exits.length : null,
    meldung: state.meldung, trades: state.trades.slice(-100).reverse(),
    // v5.8.0: Kennzahlen (nach geschätzten Gebühren) und die Regeln der Strategie für das Fenster
    kennzahlen: kennzahlen(state.trades),
    risiko: risiko(), maxAnteil: anteil(), maxBudget: MAX_BUDGET_EUR, risikoGrenzen: RISIKO_GRENZEN, anteilGrenzen: ANTEIL_GRENZEN,
    strategie: { risikoProTrade: risiko(), maxAnteil: anteil(), gebuehr: GEBUEHR, zeitlimitStd: ZEITLIMIT_MS / 3600000, maxPositionen: MAX_OPEN_POSITIONS },
    strategieTest: state.strategieTest || null,
    // v6.4.0: Dauer-Scan, Lagebild und Erklärungen für die Übersicht
    lage: marktLage(), verlaeufe: verlaeufe(),
    // v6.5.0: Wie viel vom Revolut-X-Sortiment Friday prüft
    sortiment: { maerkte: (state.kurse || []).length, mitVerlauf: (state.kurse || []).filter((k) => (state.beobachtungen[k.symbol] || []).length >= 8).length,
      genugUmsatz: (state.kurse || []).filter((k) => Number(k.quoteVolume24h || 0) >= MIN_VOLUME_EUR).length, gekauftePaare: [...new Set(state.trades.filter((t) => t.art === "Kauf").map((t) => t.symbol))].length }
  };
}
// v5.8.0: Stopp- und Zielkurs für die Anzeige (ältere Positionen bekommen Grenzen ab dem heutigen Kurs).
const risiko = () => Math.min(RISIKO_GRENZEN[1], Math.max(RISIKO_GRENZEN[0], Number(state.risiko) || RISIKO_PRO_TRADE));
const anteil = () => Math.min(ANTEIL_GRENZEN[1], Math.max(ANTEIL_GRENZEN[0], Number(state.maxAnteil) || MAX_ANTEIL));
function mitGrenzen(p) {
  const q = (state.kurse || []).find((x) => x.symbol === p.symbol);
  const pos = uebernehmePosition(p, Number(q?.bid || p.einstieg));
  return { ...p, stopKurs: stopKurs(pos), zielKurs: Number(pos.einstieg) * (1 + Number(pos.zielAbstand)), stopAbstand: pos.stopAbstand, zielAbstand: pos.zielAbstand };
}
// v5.8.0: Strategie-Test mit echten öffentlichen Revolut-X-Kursen (5-Min.-Kerzen, letzte 3 Tage, die liquidesten Paare).
// Nur LESEN, keine Aufträge, kein Zugang nötig. Vergleicht neue und alte Regeln ohne Blick in die Zukunft.
let testLaeuft = null;
async function kerzen(symbol, since, until) {
  const url = `${API}/api/1.0/public/candles/${encodeURIComponent(symbol)}?interval=5&since=${since}&until=${until}&region=EEA`;
  const r = await fetch(url, { signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw Error(`Kerzen ${symbol}: Fehler ${r.status}`);
  const data = await r.json();
  return (data?.data || []).map((c) => ({ at: Number(c.start), close: Number(c.close) })).filter((x) => x.at > 0 && x.close > 0);
}
export async function revxStrategieTest({ maerkte = 8, tage = 3 } = {}) {
  if (testLaeuft) return testLaeuft;
  testLaeuft = (async () => {
    const qs = (await quotes()).filter((q) => q.quoteVolume24h >= MIN_VOLUME_EUR && (q.ask - q.bid) / q.mid < 0.003)
      .sort((a, b) => b.quoteVolume24h - a.quoteVolume24h).slice(0, maerkte);
    const ende = Math.floor(Date.now() / 300000) * 300000, reihen = {};
    let spreads = [];
    for (const q of qs) {
      try {
        const alle = new Map();
        for (let t = tage; t > 0; t--) {
          for (const c of await kerzen(q.symbol, ende - t * 86400000, ende - (t - 1) * 86400000)) alle.set(c.at, c);
          await new Promise((r) => setTimeout(r, 400));
        }
        reihen[q.symbol] = [...alle.values()].sort((a, b) => a.at - b.at);
        spreads.push((q.ask - q.bid) / q.mid);
      } catch (e) { console.log("Strategie-Test:", String(e.message || e).slice(0, 120)); }
    }
    // gleiche Zeitachse für alle Paare (nur Zeitpunkte, die überall vorhanden sind)
    const syms = Object.keys(reihen);
    if (!syms.length) return { ok: false, error: "Keine Kursdaten von Revolut X bekommen." };
    const gemeinsam = syms.map((s) => new Set(reihen[s].map((c) => c.at))).reduce((a, b) => new Set([...a].filter((x) => b.has(x))));
    for (const s of syms) reihen[s] = reihen[s].filter((c) => gemeinsam.has(c.at));
    const spread = Math.max(0.0005, spreads.reduce((a, b) => a + b, 0) / Math.max(1, spreads.length));
    const opts = { budget: state.budget || 100, verlustLimit: state.verlustLimit || 50, spread, maxPositionen: MAX_OPEN_POSITIONS, risiko: risiko(), maxAnteil: anteil() };
    const neu = simuliere(reihen, { ...opts, variante: "neu" }), alt = simuliere(reihen, { ...opts, variante: "alt" });
    const lernend = simuliere(reihen, { ...opts, variante: "neu", lernen: true }); // v5.10.0: dieselbe Strategie, lernt nach jedem Verkauf
    if (!neu.ok) return neu;
    const ergebnis = { ok: true, zeit: Date.now(), maerkte: syms, spread, neu, alt, lernend,
      hinweis: "Rückblick auf vergangene Kurse mit Gebühren und Spread. Kein Versprechen für die Zukunft, keine Anlageberatung." };
    state.strategieTest = ergebnis; save();
    return ergebnis;
  })();
  try { return await testLaeuft; } finally { testLaeuft = null; }
}
// v5.8.0: Kevin will auch große Summen einsetzen. Budget bis MAX_BUDGET_EUR, Risiko pro Kauf und Anteil je Position einstellbar.
export function revxBotEinstellen({ budget, verlustLimit, risikoProzent, maxAnteilProzent } = {}) {
  const b = Number(budget), l = Number(verlustLimit);
  if (!Number.isFinite(b) || b < 5 || b > MAX_BUDGET_EUR) return { ok: false, error: `Budget muss zwischen 5 € und ${MAX_BUDGET_EUR.toLocaleString("de-DE")} € liegen.` };
  if (!Number.isFinite(l) || l < 1 || l > b) return { ok: false, error: "Die Verlustgrenze muss zwischen 1 € und dem Budget liegen." };
  let r = state.risiko ?? RISIKO_PRO_TRADE, a = state.maxAnteil ?? MAX_ANTEIL;
  if (risikoProzent !== undefined && risikoProzent !== "") {
    r = Number(String(risikoProzent).replace(",", ".")) / 100;
    if (!Number.isFinite(r) || r < RISIKO_GRENZEN[0] - 1e-9 || r > RISIKO_GRENZEN[1] + 1e-9) return { ok: false, error: "Risiko pro Kauf muss zwischen 0,5 % und 5 % liegen." };
  }
  if (maxAnteilProzent !== undefined && maxAnteilProzent !== "") {
    a = Number(String(maxAnteilProzent).replace(",", ".")) / 100;
    if (!Number.isFinite(a) || a < ANTEIL_GRENZEN[0] - 1e-9 || a > ANTEIL_GRENZEN[1] + 1e-9) return { ok: false, error: "Höchstanteil je Position muss zwischen 10 % und 50 % liegen." };
  }
  state.budget = b; state.verlustLimit = l; state.risiko = r; state.maxAnteil = a;
  if (invested() > b - FEE_RESERVE_EUR) { state.an = false; state.meldung = "Budget liegt unter dem bereits eingesetzten Betrag; Bot pausiert, offene Positionen bleiben bestehen."; }
  else {
    state.einsatz = Math.max(0, b - invested());
    // v1.203.0: alte Warnung nicht stehen lassen, wenn das neue Budget passt.
    if (/^Budget liegt unter/.test(state.meldung || "")) state.meldung = state.an ? "Budget angepasst; Handel läuft weiter." : "Budget gespeichert. Autohandel ist pausiert.";
  }
  save();
  return { ok: true, status: revxBotStatus() };
}
export function revxBotStart() {
  if (!LIVE_TRADING_ENABLED) return { ok: false, error: "Echtgeldhandel ist gesperrt. Erst Sicherheitsprüfung und separate Freigabe abschließen." };
  if (state.pending) { state.an = false; state.meldung = "Ein Auftrag muss erst in Revolut X geprüft werden; kein automatischer Neuversuch."; save(); return { ok: false, error: state.meldung }; }
  try { auth(); } catch { return { ok: false, error: "Bitte zuerst Revolut X verbinden." }; }
  state.einsatz = Math.max(0, state.budget - invested());
  // v1.203.0: Startwert = freies Geld + heutiger Wert der offenen Positionen (nicht das Budget).
  // Sonst würde der Verluststopp sofort alles verkaufen, wenn alte Positionen leicht im Minus liegen.
  state.startKapital = startWert();
  state.stoerungen = 0; state.naechsterVersuch = 0; state.fortsetzenNachPruefung = false;
  state.an = true; state.meldung = `Läuft; Friday prüft alle liquiden EUR-Kryptopaare und kann bis zu ${MAX_OPEN_POSITIONS} passende Positionen parallel aufbauen.`; save(); scheduleObservation(); schedule(); tick();
  return { ok: true, status: revxBotStatus() };
}
// v1.202.0: Kevin bestätigt, dass er den unklaren Auftrag in Revolut X selbst geprüft hat.
// Löscht nur die Sperre; der Handel bleibt aus und muss danach bewusst neu gestartet werden.
export function revxBotPendingGeprueft() {
  if (!state.pending) return { ok: true, status: revxBotStatus() };
  console.log("Revolut X: unklarer Auftrag von Kevin als geprüft markiert", state.pending.symbol, state.pending.side);
  const fortsetzen = !!state.fortsetzenNachPruefung;
  state.pending = null; state.an = false; state.fortsetzenNachPruefung = false;
  state.meldung = "Auftrag als geprüft markiert. Handel ist pausiert; starte ihn im Handelsbudget neu, wenn alles stimmt.";
  save();
  // v3.3.7: Lief der Bot vor dem unklaren Auftrag, geht es nach Kevins Prüfung automatisch weiter.
  if (fortsetzen) { const r = revxBotStart(); if (r.ok) state.meldung = "Auftrag geprüft; Handel läuft wieder."; save(); }
  return { ok: true, status: revxBotStatus() };
}
// v3.5.0: Kevin trägt ein, dass er Guthaben in Revolut X selbst ausgezahlt hat. Friday bewegt dabei kein Geld.
export function revxGuthabenAusgezahlt(betrag) {
  const g = Number(state.guthaben || 0), a = Number(betrag);
  if (!Number.isFinite(a) || a <= 0) return { ok: false, error: "Bitte einen Betrag über 0 € eingeben." };
  if (a > g + 0.005) return { ok: false, error: `Im Guthaben liegen nur ${g.toFixed(2).replace(".", ",")} €.` };
  state.guthaben = Math.max(0, g - a); state.ausgezahlt = Number(state.ausgezahlt || 0) + a;
  console.log("Revolut X: Guthaben als ausgezahlt eingetragen", a.toFixed(2));
  save();
  return { ok: true, status: revxBotStatus() };
}
// v5.10.0: Lernen an/aus und Gelerntes zurücksetzen (Kevin im Handels-Fenster).
export function revxLernenSchalten(an) {
  state.lernen = { ...lernNormalisiere(state.lernen), an: !!an };
  logbuchEintrag({ bereich: "markt", titel: `Trading-Bot: Lernen ${an ? "eingeschaltet" : "ausgeschaltet"}`, details: an ? "Friday passt die Regeln nach jedem Verkauf in kleinen Schritten an." : "Friday handelt mit den festen Grundregeln; Gelerntes bleibt gespeichert, wird aber nicht benutzt.", quelle: "revolut-x-bot" });
  save(); return { ok: true, status: revxBotStatus() };
}
export function revxLernenZuruecksetzen() {
  state.lernen = lernZuruecksetzen(state.lernen);
  logbuchEintrag({ bereich: "markt", titel: "Trading-Bot: Gelerntes zurückgesetzt", details: "Alle gelernten Anpassungen gelöscht, wieder die festen Grundregeln. Der Trade-Verlauf bleibt.", quelle: "revolut-x-bot" });
  save(); return { ok: true, status: revxBotStatus() };
}
export function revxBotStop() { state.an = false; if (timer) clearInterval(timer); timer = null; state.meldung = "Gestoppt. Offene Positionen bleiben bestehen; Friday verkauft sie nicht automatisch beim Stoppen."; save(); return revxBotStatus(); }
export function revxBotStartBeiNeustart() { scheduleObservation(); if (!LIVE_TRADING_ENABLED && state.an) { state.an = false; state.meldung = "Autohandel beim Start aus Sicherheitsgründen pausiert; Echtgeldhandel ist gesperrt."; save(); } if (state.pending) { if (state.an) state.fortsetzenNachPruefung = true; state.an = false; state.meldung = "Neustart mit unklarem Auftrag; bitte Revolut X prüfen."; save(); } else if (state.an) schedule(); }
export function revolutXBotRouten(app) {
  app.get("/api/revolut-x/bot", async (_req, res) => {
    try {
      const qs = await quotes();
      const now = Date.now();
      state.kurse = qs.map((q) => ({ ...q, zeit: now }));
      state.analysen = analysiere(qs, now);
    } catch { /* Status, Positionen und Verlauf bleiben auch bei Kursausfall sichtbar. */ }
    res.json(revxBotStatus());
  });
  app.post("/api/revolut-x/bot/einstellen", (req, res) => { const r = revxBotEinstellen(req.body || {}); res.status(r.ok ? 200 : 400).json(r); });
  app.post("/api/revolut-x/bot/start", (_req, res) => { const r = revxBotStart(); res.status(r.ok ? 200 : 400).json(r); });
  app.post("/api/revolut-x/bot/stop", (_req, res) => res.json(revxBotStop()));
  app.post("/api/revolut-x/bot/guthaben-ausgezahlt", (req, res) => { const r = revxGuthabenAusgezahlt(req.body?.betrag); res.status(r.ok ? 200 : 400).json(r); });
  app.post("/api/revolut-x/bot/strategie-test", async (_req, res) => {
    try { const r = await revxStrategieTest(); res.status(r.ok ? 200 : 502).json(r); }
    catch (e) { res.status(502).json({ ok: false, error: `Strategie-Test nicht möglich: ${String(e.message || e).slice(0, 140)}` }); }
  });
  app.post("/api/revolut-x/bot/lernen", (req, res) => res.json(revxLernenSchalten(req.body?.an !== false)));
  app.post("/api/revolut-x/bot/lernen-zuruecksetzen", (_req, res) => res.json(revxLernenZuruecksetzen()));
  app.post("/api/revolut-x/bot/pending-geprueft", (_req, res) => res.json(revxBotPendingGeprueft()));
}
