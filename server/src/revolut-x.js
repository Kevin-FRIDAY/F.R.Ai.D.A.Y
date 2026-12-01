// Revolut X account overview and two-step, user-confirmed spot orders.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { DATA_DIR } from "./config.js";

const DIR = path.join(DATA_DIR, "revolut-x");
const F_CONFIG = path.join(DIR, "zugang.json");
const F_KEY = path.join(DIR, "private.pem");
const API = "https://revx.revolut.com";
// MARK XIII: Live-Orders bleiben bis zur separaten Risiko- und Sicherheitsabnahme gesperrt.
const LIVE_TRADING_ENABLED = false;
const SUBACCOUNTS_PATH = "/api/1.0/sub-accounts";
const SUBACCOUNTS_QUERY = "convert_to=EUR";
const orderEntwuerfe = new Map();

function readJson(file, fallback = null) {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return fallback; }
}

function writePrivate(file, value) {
  fs.mkdirSync(DIR, { recursive: true, mode: 0o700 });
  const tmp = file + ".tmp";
  fs.writeFileSync(tmp, value, { mode: 0o600 });
  fs.chmodSync(tmp, 0o600);
  fs.renameSync(tmp, file);
}

function credentials() {
  const config = readJson(F_CONFIG);
  if (!config?.apiKey) return null;
  try {
    const privateKey = fs.readFileSync(F_KEY, "utf8");
    return privateKey ? { apiKey: config.apiKey, privateKey } : null;
  } catch { return null; }
}

export function revxStatus() {
  return { eingerichtet: Boolean(credentials()) };
}

export function revxZugangSpeichern({ apiKey, privateKey } = {}) {
  const token = String(apiKey || "").trim();
  const pem = String(privateKey || "").trim();
  if (!/^[A-Za-z0-9]{64}$/.test(token)) {
    return { ok: false, error: "Der Revolut-X-API-Schlüssel muss 64 Zeichen lang sein." };
  }
  try {
    const key = crypto.createPrivateKey(pem);
    if (key.asymmetricKeyType !== "ed25519") throw new Error("wrong key type");
  } catch {
    return { ok: false, error: "Der private Schlüssel ist ungültig. Bitte die vollständige Ed25519-private.pem-Datei auswählen." };
  }
  writePrivate(F_CONFIG, JSON.stringify({ apiKey: token, gespeichert: new Date().toISOString() }));
  writePrivate(F_KEY, pem.endsWith("\n") ? pem : pem + "\n");
  return { ok: true };
}

export function revxZugangLoeschen() {
  for (const file of [F_CONFIG, F_KEY]) {
    try { fs.unlinkSync(file); } catch { /* already absent */ }
  }
}

export async function revxKonten() {
  const auth = credentials();
  if (!auth) return { eingerichtet: false, konten: [] };

  const timestamp = Date.now().toString();
  const message = timestamp + "GET" + SUBACCOUNTS_PATH + SUBACCOUNTS_QUERY;
  const signature = crypto.sign(null, Buffer.from(message), auth.privateKey).toString("base64");
  let response;
  try {
    response = await fetch(API + SUBACCOUNTS_PATH + "?" + SUBACCOUNTS_QUERY, {
      method: "GET",
      headers: {
        "X-Revx-API-Key": auth.apiKey,
        "X-Revx-Timestamp": timestamp,
        "X-Revx-Signature": signature,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    const error = new Error("Revolut X ist gerade nicht erreichbar.");
    error.status = 502;
    throw error;
  }

  const text = await response.text().catch(() => "");
  let data = {};
  try { data = text ? JSON.parse(text) : {}; } catch { /* handled below */ }
  if (!response.ok) {
    const error = new Error(response.status === 401
      ? "Revolut X hat API-Schlüssel oder Signaturschlüssel abgelehnt."
      : response.status === 403
        ? "Der API-Schlüssel hat keine Leseberechtigung für Kontostände."
        : response.status === 429
          ? "Revolut X begrenzt gerade die Abrufe. Bitte später erneut versuchen."
          : "Revolut X meldet Fehler " + response.status + ".");
    // Upstream 401 is not a Friday-session 401; returning it would clear the dashboard login token.
    error.status = response.status === 401 ? 502 : response.status;
    throw error;
  }

  const konten = Array.isArray(data?.data?.sub_accounts) ? data.data.sub_accounts : [];
  return {
    eingerichtet: true,
    waehrung: String(data?.metadata?.convert_to || "EUR"),
    abgerufen: data?.metadata?.timestamp || Date.now(),
    konten: konten.map((konto) => ({
      name: String(konto.name || "Revolut X"),
      betrag: String(konto.total_balance?.amount ?? "0"),
      waehrung: String(konto.total_balance?.currency || data?.metadata?.convert_to || "EUR"),
      aktualisiert: konto.updated_date || null,
    })),
  };
}

function signierteAnfrage(auth, method, pathname, body) {
  const timestamp = Date.now().toString();
  const raw = body ? JSON.stringify(body) : "";
  const signature = crypto.sign(null, Buffer.from(timestamp + method + pathname + raw), auth.privateKey).toString("base64");
  return fetch(API + pathname, {
    method,
    headers: { "X-Revx-API-Key": auth.apiKey, "X-Revx-Timestamp": timestamp, "X-Revx-Signature": signature, Accept: "application/json", "Content-Type": "application/json" },
    ...(raw ? { body: raw } : {}),
    signal: AbortSignal.timeout(15000),
  });
}

export function revxAuftragVorbereiten(input = {}) {
  if (!LIVE_TRADING_ENABLED) return { ok: false, status: 423, error: "Echtgeldhandel ist in MARK XIII derzeit gesperrt. Nutze Marktanalyse oder Papierhandel." };
  const symbol = String(input.symbol || "").trim().toUpperCase();
  const seite = String(input.seite || "").trim().toLowerCase();
  const menge = String(input.menge || "").trim();
  const preis = String(input.preis || "").trim();
  if (!/^[A-Z0-9]{2,12}-[A-Z0-9]{2,12}$/.test(symbol)) return { ok: false, error: "Bitte ein Handelspaar wie BTC-USD eingeben." };
  if (!["buy", "sell"].includes(seite)) return { ok: false, error: "Bitte Kauf oder Verkauf auswählen." };
  if (!/^\d{1,18}(\.\d{1,12})?$/.test(menge) || Number(menge) <= 0) return { ok: false, error: "Die Menge muss eine positive Zahl sein." };
  if (!/^\d{1,18}(\.\d{1,12})?$/.test(preis) || Number(preis) <= 0) return { ok: false, error: "Der Limitpreis muss eine positive Zahl sein." };
  const id = crypto.randomUUID();
  const payload = { client_order_id: id, symbol, side: seite, order_configuration: { limit: { base_size: menge, price: preis } } };
  orderEntwuerfe.set(id, { payload, ablauf: Date.now() + 120000 });
  for (const [key, value] of orderEntwuerfe) if (value.ablauf < Date.now()) orderEntwuerfe.delete(key);
  return { ok: true, bestaetigungsId: id, laeuftAb: Date.now() + 120000, auftrag: { symbol, seite, menge, limitpreis: preis } };
}

export async function revxAuftragBestaetigen(id) {
  if (!LIVE_TRADING_ENABLED) return { ok: false, status: 423, error: "Echtgeldhandel ist in MARK XIII derzeit gesperrt." };
  const entwurf = orderEntwuerfe.get(String(id || ""));
  orderEntwuerfe.delete(String(id || "")); // Einmalig, auch bei unklarem Netzwerkresultat niemals automatisch erneut senden.
  if (!entwurf || entwurf.ablauf < Date.now()) return { ok: false, status: 410, error: "Der Auftrag ist abgelaufen. Bitte neu vorbereiten." };
  const auth = credentials();
  if (!auth) return { ok: false, status: 400, error: "Revolut X ist nicht eingerichtet." };
  let response;
  try { response = await signierteAnfrage(auth, "POST", "/api/1.0/orders", entwurf.payload); }
  catch { return { ok: false, status: 502, error: "Verbindung unterbrochen. Bitte in Revolut X prüfen, ob der Auftrag eingegangen ist; nicht sofort erneut senden." }; }
  const text = await response.text().catch(() => "");
  let data = {};
  try { data = text ? JSON.parse(text) : {}; } catch { /* Fehlertext */ }
  if (!response.ok) return { ok: false, status: response.status === 401 ? 502 : response.status, error: response.status === 403 ? "Revolut X verweigert den Auftrag. Prüfe die Spot-Transaktionsfreigabe." : `Revolut X hat den Auftrag abgelehnt (Fehler ${response.status}).` };
  return { ok: true, order: data?.data || data };
}

export function revolutXRouten(app, asyncRoute) {
  app.get("/api/revolut-x/status", (_req, res) => res.json(revxStatus()));
  app.get("/api/revolut-x/konten", asyncRoute(async (_req, res) => {
    try { res.json(await revxKonten()); }
    catch (error) { res.status(error.status || 502).json({ error: error.message }); }
  }));
  app.post("/api/revolut-x/zugang", asyncRoute(async (req, res) => {
    const saved = revxZugangSpeichern(req.body || {});
    if (!saved.ok) return res.status(400).json(saved);
    try { res.json({ ok: true, ...(await revxKonten()) }); }
    catch (error) { res.status(error.status || 502).json({ ok: false, gespeichert: true, error: error.message }); }
  }));
  app.delete("/api/revolut-x/zugang", (_req, res) => {
    revxZugangLoeschen();
    res.json({ ok: true });
  });
  app.post("/api/revolut-x/auftrag/vorbereiten", (req, res) => {
    const r = revxAuftragVorbereiten(req.body || {});
    res.status(r.ok ? 200 : r.status || 400).json(r);
  });
  app.post("/api/revolut-x/auftrag/bestaetigen", asyncRoute(async (req, res) => {
    const r = await revxAuftragBestaetigen(req.body?.bestaetigungsId);
    res.status(r.ok ? 200 : r.status || 502).json(r);
  }));
}
