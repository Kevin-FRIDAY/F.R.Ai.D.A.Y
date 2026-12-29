// v17.3.0 Echte KI-3D-Autos fürs Auto-Studio.
// Kevin sah einen Audi A6, den eine KI (Tripo H3.5 über Higgsfield) gebaut hatte: „Ja das sieht viel besser aus, alles soll so aussehen.“
// Higgsfields Schnittstelle für Programme kann (Stand 12/2026) nur Bilder und Videos, keine 3D-Modelle. Darum bestellt
// Friday direkt bei Tripo – dieselbe KI, die den A6 gebaut hat. Kosten: 40 Tripo-Credits pro Auto (≈ 0,40 €), nur EINMAL,
// danach liegt das Modell in data/auto-ki/<id>.glb und Friday zeigt es immer wieder kostenlos.
// Ohne Kevins Ja wird nie etwas bestellt: Das Dashboard fragt mit Preis nach, erst dann kommt POST /api/autos/ki/:id.
// Schlüssel: Fenster Verbindungen → 🚗 Tripo (data/verbindungen.json "tripo") oder .env TRIPO_API_KEY.
// API (developers.tripo3d.com, v3): POST /v3/generation/text-to-model {prompt, model, …} → {data:{task_id}};
// GET /v3/tasks/<id> → data.status queued/running/success/failed/cancelled, fertig: data.output.model_url (GLB, 7 Tage abrufbar).
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { DATA_DIR } from "./config.js";
import * as V from "./verbindungen.js";

const API = () => String(process.env.TRIPO_API_URL || "https://openapi.tripo3d.com/v3").replace(/\/+$/, "");
const d = () => V.get("tripo");
const ausEnv = () => String(process.env.TRIPO_API_KEY || "").trim().replace(/^Bearer\s+/i, "");
export const tripoSchluessel = () => d().key || ausEnv() || "";
export const tripoBereit = () => Boolean(tripoSchluessel());

const ORDNER = () => path.join(DATA_DIR, "auto-ki");
// Modelle, die schon mit Friday mitkommen (z. B. der Audi A6 aus Kevins Test) – liegen im Repo.
const MITGELIEFERT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "modelle-ki");
const ID = /^[a-z0-9][a-z0-9-]{1,59}$/;
const MODELL = "v3.5-20261108";
export const CREDITS = 40; // H3.5 mit Standard-Textur (PBR)
export const PREIS_TEXT = "etwa 40 Cent";
const MAX_BYTES = 80 * 1024 * 1024;
const MAX_WARTEN_MS = 15 * 60 * 1000;
let warteMs = 8000;
const auftraege = new Map(); // id → { status, text, start, task_id }

export function _setWarte(ms) { warteMs = ms; }
export function _reset() { auftraege.clear(); }

const kopf = (k) => ({ Authorization: `Bearer ${k}` });

/** Pfad der fertigen GLB-Datei (eigene Bestellung geht vor mitgeliefert) oder null. */
export function modellDatei(id) {
  if (!ID.test(String(id || ""))) return null;
  for (const dir of [ORDNER(), MITGELIEFERT]) {
    const p = path.join(dir, `${id}.glb`);
    try { if (fs.statSync(p).size > 1000) return p; } catch { /* nicht da */ }
  }
  return null;
}

export function kiStatus(id) {
  if (!ID.test(String(id || ""))) return { ok: false, error: "Unbekanntes Auto." };
  const a = auftraege.get(id);
  const da = Boolean(modellDatei(id));
  return {
    ok: true, da, bereit: tripoBereit(), credits: CREDITS, preis: PREIS_TEXT,
    auftrag: a ? { status: a.status, text: a.text, start: a.start, ende: a.ende || null } : null,
  };
}

/** Bauauftrag für die KI: echter Name + Hinweise, damit sie kein Spielzeug baut. */
export function prompt(name, { farbe } = {}) {
  const n = String(name || "").replace(/[^\p{L}\p{N} .+\-/&]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 120);
  return `Highly realistic ${n}, current generation production car, ${farbe ? `${String(farbe).slice(0, 30)} ` : "silver metallic "}paint, accurate real-world proportions and body lines, correct headlights, grille, tail lights, door handles, mirrors and original alloy wheels, tinted glass, clean panel gaps, studio car model, no background, no people`;
}

function fehlerText(status, data) {
  const msg = String(data?.message || data?.error_message || data?.error || "");
  if (status === 0) return "Tripo ist gerade nicht erreichbar. Hat der Mac Internet?";
  if (status === 401 || status === 403) return "Tripo kennt diesen Schlüssel nicht. Kopier ihn nochmal: developers.tripo3d.com → Console → API Keys.";
  if (status === 402 || /credit|balance|insufficient/i.test(msg)) return "Bei Tripo ist nicht genug Guthaben. Lade im Tripo-Konto ein paar Credits auf (ein Auto braucht 40).";
  if (status === 429) return "Tripo meldet: zu viele Aufträge auf einmal. Versuch es gleich nochmal.";
  return `Tripo meldet Fehler ${status}${msg ? `: ${msg.slice(0, 140)}` : ""}.`;
}

/**
 * Bestellt ein KI-Modell (kostet Guthaben – nur nach Kevins Ja aufrufen).
 * @param {string} id  Modell-id aus der Auto-Datenbank (z. B. "audi-a6-etron")
 * @param {{name:string, farbe?:string}} info
 */
export async function bestellen(id, { name, farbe } = {}, { holeJson = V.holeJson, laden = fetch } = {}) {
  if (!ID.test(String(id || ""))) return { ok: false, error: "Unbekanntes Auto." };
  if (modellDatei(id)) return { ok: true, da: true, text: "Das KI-Modell ist schon da." };
  const laeuft = auftraege.get(id);
  if (laeuft && !laeuft.ende) return { ok: true, laeuft: true, text: laeuft.text };
  const k = tripoSchluessel();
  if (!k) return { ok: false, grund: "kein-schluessel", error: "Tripo ist noch nicht verbunden. Trag den Schlüssel im Fenster Verbindungen → 🚗 Tripo ein." };
  if (!String(name || "").trim()) return { ok: false, error: "Der Name des Autos fehlt." };
  const r = await holeJson(`${API()}/generation/text-to-model`, {
    method: "POST",
    headers: { ...kopf(k), "Idempotency-Key": crypto.randomUUID() },
    body: { prompt: prompt(name, { farbe }), negative_prompt: "toy, cartoon, low poly, deformed, melted, blobby, broken wheels", model: MODELL, texture: true, pbr: true, texture_quality: "standard", face_limit: 300000 },
    timeout: 30000,
  });
  const taskId = r.data?.data?.task_id || r.data?.task_id;
  if (!r.ok || !taskId || (r.data?.code != null && r.data.code !== 0)) return { ok: false, error: r.ok && r.data?.code === 0 ? "Tripo hat keinen Auftrag zurückgegeben." : fehlerText(r.status, r.data) };
  const a = { task_id: String(taskId), status: "wartet", text: "Tripo hat den Auftrag angenommen …", start: Date.now() };
  auftraege.set(id, a);
  verfolge(id, a, { holeJson, laden });
  return { ok: true, laeuft: true, text: "Die KI baut dein Auto. Das dauert meist drei bis sechs Minuten." };
}

const ende = (a, status, text) => { a.status = status; a.text = text; a.ende = Date.now(); };

async function verfolge(id, a, { holeJson, laden }) {
  while (Date.now() - a.start < MAX_WARTEN_MS) {
    await new Promise((r) => setTimeout(r, warteMs));
    const k = tripoSchluessel();
    if (!k) return ende(a, "fehler", "Der Tripo-Schlüssel wurde entfernt.");
    const r = await holeJson(`${API()}/tasks/${encodeURIComponent(a.task_id)}`, { headers: kopf(k), timeout: 15000 });
    if (!r.ok) { if (r.status === 401 || r.status === 403) return ende(a, "fehler", fehlerText(r.status, r.data)); continue; }
    const t = r.data?.data || {};
    const st = String(t.status || "");
    if (st === "queued") { a.status = "wartet"; a.text = "Steht bei Tripo in der Warteschlange …"; continue; }
    if (st === "running") { a.status = "laeuft"; a.text = `Die KI baut das Auto${Number.isFinite(+t.progress) ? ` (${Math.round(+t.progress)} %)` : ""} …`; continue; }
    if (st === "success") {
      const url = t.output?.pbr_model || t.output?.model_url || t.output?.model;
      if (!url) return ende(a, "fehler", "Tripo ist fertig, hat aber kein Modell mitgeschickt.");
      return speichere(id, a, url, laden);
    }
    if (st === "failed" || st === "cancelled" || st === "banned" || st === "expired") return ende(a, "fehler", `Tripo konnte das Auto nicht bauen${t.error_message ? `: ${String(t.error_message).slice(0, 140)}` : "."}`);
  }
  ende(a, "fehler", "Tripo braucht ungewöhnlich lange. Versuch es später nochmal – bezahlt wird nur ein fertiges Modell.");
}

async function speichere(id, a, url, laden) {
  a.status = "laedt"; a.text = "Fertig, ich lade das Modell auf den Mac …";
  try {
    if (!/^https:\/\//i.test(url)) throw new Error("unsichere Adresse");
    const res = await laden(url, { signal: AbortSignal.timeout(180000) });
    if (!res.ok) throw new Error(`Download ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 1000 || buf.length > MAX_BYTES) throw new Error("Dateigröße passt nicht");
    if (buf.toString("ascii", 0, 4) !== "glTF") throw new Error("keine GLB-Datei");
    fs.mkdirSync(ORDNER(), { recursive: true });
    const ziel = path.join(ORDNER(), `${id}.glb`);
    fs.writeFileSync(`${ziel}.tmp`, buf);
    fs.renameSync(`${ziel}.tmp`, ziel);
    ende(a, "fertig", "Das KI-Modell ist fertig.");
    try { const { eintragen } = await import("./logbuch.js"); eintragen({ bereich: "werkstatt", titel: `KI-3D-Auto gebaut: ${id}`, quelle: "tripo" }); } catch { /* egal */ }
  } catch (err) {
    ende(a, "fehler", `Das Modell ist bei Tripo fertig, aber das Herunterladen hat nicht geklappt (${err.message}).`);
  }
}

// ---------- Fenster "Verbindungen" ----------
export const info = { id: "tripo", name: "Tripo KI-3D-Autos", emoji: "🚗", kurz: "Echt aussehende 3D-Autos fürs Auto-Studio, gebaut von einer KI. Ein Auto kostet einmal etwa 40 Cent, danach ist es gespeichert." };

export async function pruefen(k) {
  const r = await V.holeJson(`${API()}/account/balance`, { headers: kopf(k), timeout: 12000 });
  if (!r.ok || (r.data?.code != null && r.data.code !== 0)) return { ok: false, error: fehlerText(r.status, r.data) };
  const b = Number(r.data?.data?.balance);
  return { ok: true, guthaben: Number.isFinite(b) ? b : null };
}

export async function status() {
  const ein = tripoBereit();
  const env = !d().key && Boolean(ausEnv());
  let anzahl = 0;
  try { anzahl = fs.readdirSync(ORDNER()).filter((f) => f.endsWith(".glb")).length; } catch { /* leer */ }
  return {
    ...info,
    eingerichtet: ein,
    ...(env ? { quelle: "env" } : {}),
    text: ein
      ? `Verbunden${env ? " (aus der .env)" : ""} · ${anzahl} KI-Auto${anzahl === 1 ? "" : "s"} gespeichert · Im Auto-Studio auf „✨ Echt bauen lassen“ tippen.`
      : "Nicht eingerichtet. Mit einem Tripo-Schlüssel baut eine KI echt aussehende 3D-Autos.",
    hinweis: ein
      ? "Jedes Auto kostet einmal 40 Tripo-Credits (etwa 40 Cent). Friday fragt vorher immer nach."
      : "Schlüssel holen: developers.tripo3d.com öffnen → anmelden → Console → API Keys → neuen Schlüssel erstellen → hier einfügen. Guthaben lädst du dort unter Billing auf (ein Auto = 40 Credits).",
    felder: ein ? [] : [{ name: "key", label: "Tripo-API-Schlüssel", typ: "password", platzhalter: "tsk_…" }],
    auswahl: [],
    aktionen: ein ? [{ action: "test", text: "🧪 Schlüssel und Guthaben prüfen" }] : [],
  };
}

export async function einrichten({ key } = {}) {
  const k = String(key || "").trim().replace(/^Bearer\s+/i, "");
  if (!V.schluesselOk(k, 16, 400) || /\s/.test(k)) return { ok: false, error: "Das sieht nicht wie ein Tripo-Schlüssel aus. Kopier ihn in developers.tripo3d.com → Console → API Keys." };
  const p = await pruefen(k);
  if (!p.ok) return p;
  V.set("tripo", { key: k });
  return { ok: true, text: `Tripo ist verbunden${p.guthaben != null ? ` (Guthaben: ${Math.floor(p.guthaben)} Credits)` : ""}. Im Auto-Studio kannst du jetzt Autos echt bauen lassen.` };
}

export function vergessen() { V.clear("tripo"); return { ok: true }; }

export async function command({ action } = {}) {
  if (action !== "test") return { ok: false, error: "Unbekannte Aktion." };
  const k = tripoSchluessel();
  if (!k) return { ok: false, error: "Es ist noch kein Tripo-Schlüssel eingetragen." };
  const p = await pruefen(k);
  if (!p.ok) return p;
  const n = p.guthaben != null ? Math.floor(p.guthaben / CREDITS) : null;
  return { ok: true, sprechen: true, text: `Tripo antwortet.${p.guthaben != null ? ` Guthaben: ${Math.floor(p.guthaben)} Credits, das reicht für ${n} Auto${n === 1 ? "" : "s"}.` : ""}` };
}

export async function einstellen() { return { ok: false, error: "Hier gibt es nichts einzustellen." }; }
