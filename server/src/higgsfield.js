// Higgsfield (v12.8.0): Friday erstellt echte KI-Videos über Kevins eigenen Higgsfield-Zugang.
// "Friday, mach mit Higgsfield ein Video von einem Drachen über Berlin"
//   1. Friday nennt den ungefähren Preis und fragt nach („Soll ich?“). Ohne Ja wird nichts bezahlt.
//   2. Ja → Auftrag geht an Higgsfield, Friday fragt alle paar Sekunden nach dem Stand.
//   3. Fertig → Video landet in ~/Friday-Video/Fertig (Schnitt-Studio → Alle Videos, Archiv) + Nachricht aufs iPhone.
// Schlüssel holen: cloud.higgsfield.ai → API Keys → neuen Schlüssel anlegen. Higgsfield zeigt zwei Teile:
// „API Key“ (Key-ID) und „Secret“. Beide trägt Kevin im Fenster Verbindungen ein – nie im Chat posten.
// Liegt in data/verbindungen.json unter "higgsfield" oder in der .env als HIGGSFIELD_KEY="key-id:secret".
// API: POST https://api.higgsfield.ai/<modell> → {request_id, status_url}; GET status_url → queued/in_progress/
// completed/failed/nsfw/canceled; fertig: {video:{url}}. Kopfzeile: Authorization: Key <id>:<secret>.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import * as V from "./verbindungen.js";
import { VIDEO_DIRS } from "./videoteam.js";
import { normalize } from "./offline.js";

const API = () => String(process.env.HIGGSFIELD_API_URL || "https://api.higgsfield.ai").replace(/\/+$/, "");
const d = () => V.get("higgsfield");

// Modelle für Text → Video. preisProSek = Listenpreis in $ laut higgsfield.ai/higgsfield-api (Stand 12/2026), nur Schätzung.
export const MODELLE = {
  kling: {
    name: "Kling 2.5 Turbo Pro",
    pfad: "kling-video/v2.5-turbo/pro/text-to-video",
    dauern: [5, 10],
    formate: false, // Kling bestimmt das Format selbst (meist 16:9)
    preisProSek: 0.0315,
    body: (a) => ({ prompt: a.prompt, duration: a.dauer }),
  },
  seedance: {
    name: "Seedance Lite (ByteDance)",
    pfad: "bytedance/seedance/v1/lite/text-to-video",
    dauern: [5, 10],
    formate: true,
    preisProSek: null, // Higgsfield nennt keinen festen Preis → Friday sagt das ehrlich
    body: (a) => ({ prompt: a.prompt, duration: a.dauer, resolution: "720", aspect_ratio: a.format, camera_fixed: false }),
  },
};
export const FORMATE = { "16:9": "Querformat", "9:16": "Hochformat", "1:1": "Quadrat" };
const STANDARD = { modell: "kling", dauer: 5, format: "16:9" };

// ---------- Schlüssel ----------
function ausEnv() {
  const roh = String(process.env.HIGGSFIELD_KEY || "").trim();
  const [id, ...rest] = roh.split(":");
  return roh.includes(":") ? { id: id.trim(), secret: rest.join(":").trim() } : { id: "", secret: "" };
}
function zugang() {
  const x = d();
  if (x.id && x.secret) return { id: x.id, secret: x.secret };
  const e = ausEnv();
  return e.id && e.secret ? e : null;
}
export const higgsfieldBereit = () => Boolean(zugang());
const kopf = (z) => ({ Authorization: `Key ${z.id}:${z.secret}`, Accept: "application/json" });

/** Nimmt die Eingaben aus dem Fenster auseinander: zwei Felder, oder beides zusammen „id:secret“ im ersten. */
export function zerlegeSchluessel(id, secret) {
  let i = String(id || "").trim().replace(/^(?:Key|Bearer)\s+/i, "");
  let s = String(secret || "").trim();
  if (!s && i.includes(":")) {
    const [a, ...rest] = i.split(":");
    i = a.trim();
    s = rest.join(":").trim();
  }
  return { id: i, secret: s };
}

export function wahl() {
  const x = d();
  const modell = Object.hasOwn(MODELLE, x.modell) ? x.modell : STANDARD.modell;
  const dauer = MODELLE[modell].dauern.includes(Number(x.dauer)) ? Number(x.dauer) : STANDARD.dauer;
  const format = Object.hasOwn(FORMATE, x.format) ? x.format : STANDARD.format;
  return { modell, dauer, format };
}

function fehlerText(status, data) {
  const msg = String(data?.detail?.message || data?.detail || data?.message || data?.error || "").slice(0, 140);
  if (status === 0) return "Higgsfield ist gerade nicht erreichbar. Hat der Mac Internet?";
  if (status === 401) return "Higgsfield kennt diesen Schlüssel nicht. Kopier „API Key“ und „Secret“ nochmal aus cloud.higgsfield.ai → API Keys.";
  if (status === 402) return "Bei Higgsfield ist nicht genug Guthaben drauf. Lade auf cloud.higgsfield.ai Guthaben auf.";
  if (status === 403) return "Der Schlüssel darf das nicht. Leg auf cloud.higgsfield.ai einen neuen API-Schlüssel an.";
  if (status === 404 || status === 423) return "Dieses Video-Modell ist für dein Higgsfield-Konto gerade nicht freigeschaltet. Wähl im Fenster Verbindungen ein anderes Modell.";
  if (status === 422 || status === 400) return `Higgsfield hat den Auftrag abgelehnt${msg ? `: ${msg}` : "."}`;
  if (status === 429) return "Higgsfield meldet: zu viele Aufträge auf einmal. Versuch es in ein paar Minuten nochmal.";
  if (status >= 500) return "Higgsfield hat gerade eine Störung. Versuch es später nochmal.";
  return `Higgsfield meldet Fehler ${status}${msg ? `: ${msg}` : ""}.`;
}

/**
 * Prüft einen Schlüssel kostenlos: Status-Abfrage für einen Auftrag, den es nicht gibt.
 * 401/403 = Schlüssel falsch; 404/400/422 = Schlüssel ok (nur der Auftrag ist unbekannt).
 */
export async function pruefen(z) {
  const r = await V.holeJson(`${API()}/requests/00000000-0000-4000-8000-000000000000/status`, { headers: kopf(z), timeout: 12000 });
  if (r.status === 0 || r.status === 401 || r.status === 403 || r.status >= 500) return { ok: false, error: fehlerText(r.status, r.data) };
  return { ok: true };
}

// ---------- Preis ----------
export function preis(modell, dauer) {
  const m = MODELLE[modell];
  return m?.preisProSek ? Math.round(m.preisProSek * dauer * 100) / 100 : null;
}
export function preisSatz(modell, dauer) {
  const p = preis(modell, dauer);
  if (p == null) return `Den genauen Preis für ${MODELLE[modell].name} nennt Higgsfield erst in der Abrechnung (cloud.higgsfield.ai). Es kostet echtes Guthaben.`;
  const cent = Math.max(1, Math.round(p * 100));
  return `Das kostet bei Higgsfield ungefähr ${cent < 100 ? `${cent} Cent` : `${(p).toFixed(2).replace(".", ",")} Dollar`} von deinem Guthaben.`;
}

// ---------- Satz verstehen ----------
const AUSLOESER = /\b(?:higgsfield|higgs field|higgsfeld|higgs feld|higgsfild|higgisfield|higgisfeld|ki[- ]?video|ai[- ]?video|ki[- ]?film|ki[- ]?clip)s?\b/;
const MACHEN = /\b(?:mach|mache|machen|erstell|erstelle|erstellen|generier|generiere|generieren|erzeug|erzeuge|erzeugen|produzier|produziere|dreh|drehe|bau|baue|zaubere?|lass)\b/;
const ZAHLW = { fünf: 5, fuenf: 5, zehn: 10 };

/** Erkennt einen Higgsfield-Video-Wunsch. → {prompt, dauer?, format?} oder null */
export function erkenne(text) {
  const t = normalize(text);
  if (!t || t.length > 600 || !AUSLOESER.test(t)) return null;
  if (!MACHEN.test(t) && !/\bvideo\b.*\b(?:von|über|ueber|mit|wie)\b/.test(t)) return null;
  const roh = normalize(text, { gross: true });
  let dauer = null;
  const s = t.match(/\b(\d{1,2}|fünf|fuenf|zehn)[- ]?(?:sekunden|sek|s)\b/);
  if (s) dauer = /^\d+$/.test(s[1]) ? Number(s[1]) : ZAHLW[s[1]];
  let format = null;
  if (/\b(?:hochformat|hochkant|9 ?zu ?16|9:16|tiktok|reels?|shorts|story)\b/.test(t)) format = "9:16";
  else if (/\b(?:quadrat|quadratisch|1 ?zu ?1|1:1)\b/.test(t)) format = "1:1";
  else if (/\b(?:querformat|quer|16 ?zu ?9|16:9|breitbild|youtube)\b/.test(t)) format = "16:9";
  // Beschreibung = Satz ohne Auftrags-Wörter.
  let p = roh
    .replace(/\b(?:mit|über|ueber|bei|per|via|in)\s+(?:higgsfield|higgs field|higgsfeld|higgs feld|higgsfild|higgisfield|higgisfeld)\b/gi, " ")
    .replace(/\b(?:higgsfield|higgs field|higgsfeld|higgs feld|higgsfild|higgisfield|higgisfeld)[- ]?/gi, " ")
    .replace(/^(?:bitte\s+)?(?:mach|mache|erstell|erstelle|generier|generiere|erzeug|erzeuge|produzier|produziere|dreh|drehe|bau|baue|zaubere?|lass)\s+(?:mir|uns)?\s*(?:mal\s+)?(?:bitte\s+)?/i, "")
    .replace(/\b(?:ein(?:en)?|das|dem)?\s*(?:(?:\d{1,2}|fünf|fuenf|zehn)[- ]?(?:sekunden|sek|s)[- ]?)?(?:ki[- ]?|ai[- ]?)?(?:video|film|clip)s?\b/i, " ")
    .replace(/\b(?:(?:im|in|als)\s+)?(?:hochformat|querformat|quadratisch|quadrat|hochkant|breitbild|9:16|16:9|1:1)(?=\s|$)/gi, " ")
    .replace(/\b(?:mit\s+)?(?:\d{1,2}|fünf|fuenf|zehn)\s*(?:sekunden|sek)\b(?:\s+lang)?/gi, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(?:von|über|ueber|mit|wie|zu|zum|zur|:|-)\s+/i, "")
    .replace(/\s+(?:machen|erstellen|generieren|erzeugen|drehen|bauen|lassen)$/i, "")
    .trim();
  if (p.length < 3) p = "";
  return { prompt: p.slice(0, 1500), dauer, format };
}

// ---------- Aufträge ----------
const auftraege = new Map(); // id → Auftrag (nur im Speicher; fertige Videos liegen im Ordner Fertig)
let offeneFrage = null; // {prompt, modell, dauer, format, preis, ts}
const FRAGE_GUELTIG_MS = 3 * 60 * 1000;
const MAX_WARTEN_MS = 20 * 60 * 1000;
let warteMs = 5000; // Abstand der Nachfragen bei Higgsfield (Tests setzen kleiner)
export function _setWarte(ms) { warteMs = ms; }
export function _reset() { auftraege.clear(); offeneFrage = null; }

/** Merkt sich einen Video-Wunsch und liefert die Rückfrage mit Preis. */
export function frage({ prompt, dauer, format } = {}) {
  if (!higgsfieldBereit()) return { ok: false, ohneSchluessel: true, error: "Higgsfield ist noch nicht eingerichtet. Trag deinen Higgsfield-Schlüssel im Fenster Verbindungen ein." };
  const p = String(prompt || "").replace(/\s+/g, " ").trim().slice(0, 1500);
  if (p.length < 3) return { ok: false, error: "Was soll im Video passieren? Sag zum Beispiel: Mach mit Higgsfield ein Video von einem Drachen, der über Berlin fliegt." };
  const w = wahl();
  const m = MODELLE[w.modell];
  const sek = m.dauern.includes(Number(dauer)) ? Number(dauer) : Number(dauer) > 7 && m.dauern.includes(10) ? 10 : Number(dauer) ? m.dauern[0] : w.dauer;
  const fmt = m.formate ? (Object.hasOwn(FORMATE, format) ? format : w.format) : "16:9";
  offeneFrage = { prompt: p, modell: w.modell, dauer: sek, format: fmt, preis: preis(w.modell, sek), ts: Date.now() };
  return {
    ok: true,
    frage: { ...offeneFrage, modellName: m.name, formatName: m.formate ? FORMATE[fmt] : "Format wählt Kling" },
    text: `${sek} Sekunden mit ${m.name}${m.formate ? `, ${FORMATE[fmt]}` : ""}. ${preisSatz(w.modell, sek)} Soll ich das Video erstellen?`,
  };
}
export const offeneFrageDa = () => Boolean(offeneFrage && Date.now() - offeneFrage.ts < FRAGE_GUELTIG_MS);

/** Antwort auf die Rückfrage: ja → Auftrag starten, nein → verwerfen. */
export async function bestaetigen(ja) {
  if (!offeneFrageDa()) { offeneFrage = null; return { ok: false, error: "Es wartet gerade kein Video auf deine Freigabe." }; }
  const f = offeneFrage;
  offeneFrage = null;
  if (!ja) return { ok: true, abgebrochen: true, text: "Okay, kein Video. Es wurde nichts bezahlt." };
  return starte(f);
}

async function starte(f) {
  const z = zugang();
  if (!z) return { ok: false, error: "Higgsfield ist noch nicht eingerichtet." };
  const m = MODELLE[f.modell];
  const r = await V.holeJson(`${API()}/${m.pfad}`, {
    method: "POST",
    headers: { ...kopf(z), "Idempotency-Key": crypto.randomUUID() },
    body: m.body(f),
    timeout: 30000,
  });
  if (!r.ok || !r.data?.request_id) return { ok: false, error: r.ok ? "Higgsfield hat keinen Auftrag zurückgegeben." : fehlerText(r.status, r.data) };
  const id = crypto.randomUUID().slice(0, 8);
  const a = {
    id, request_id: String(r.data.request_id), status_url: r.data.status_url || `${API()}/requests/${r.data.request_id}/status`,
    prompt: f.prompt, modell: f.modell, dauer: f.dauer, format: f.format, preis: f.preis,
    status: "wartet", text: "Higgsfield hat den Auftrag angenommen und stellt ihn in die Warteschlange.", start: Date.now(),
  };
  auftraege.set(id, a);
  verfolge(a);
  return { ok: true, auftrag: oeffentlich(a), text: "Alles klar, Higgsfield macht dein Video. Das dauert meist ein bis drei Minuten. Ich sag Bescheid, wenn es fertig ist." };
}

const STATUS_TEXT = {
  queued: ["wartet", "Steht bei Higgsfield in der Warteschlange …"],
  in_progress: ["laeuft", "Higgsfield erstellt dein Video …"],
};

async function verfolge(a) {
  while (Date.now() - a.start < MAX_WARTEN_MS) {
    await new Promise((r) => setTimeout(r, warteMs));
    const z = zugang();
    if (!z) return beende(a, "fehler", "Der Higgsfield-Schlüssel wurde entfernt.");
    // Nur bei Higgsfield selbst nachfragen (status_url kommt von dort, wird aber geprüft).
    const url = String(a.status_url).startsWith(API() + "/") ? a.status_url : `${API()}/requests/${encodeURIComponent(a.request_id)}/status`;
    const r = await V.holeJson(url, { headers: kopf(z), timeout: 15000 });
    if (!r.ok) {
      if (r.status === 401 || r.status === 403) return beende(a, "fehler", fehlerText(r.status, r.data));
      continue; // Netz wackelt → beim nächsten Mal nochmal
    }
    const st = String(r.data?.status || "");
    if (STATUS_TEXT[st]) { [a.status, a.text] = STATUS_TEXT[st]; continue; }
    if (st === "completed") {
      const url2 = r.data?.video?.url || r.data?.videos?.[0]?.url;
      if (!url2) return beende(a, "fehler", "Higgsfield ist fertig, hat aber kein Video mitgeschickt.");
      return speichere(a, url2);
    }
    if (st === "nsfw") return beende(a, "fehler", "Higgsfield hat das Video wegen seiner Inhalts-Regeln abgelehnt. Probier eine andere Beschreibung.");
    if (st === "failed") return beende(a, "fehler", `Higgsfield konnte das Video nicht erstellen${r.data?.error ? `: ${String(r.data.error).slice(0, 140)}` : "."}`);
    if (st === "canceled") return beende(a, "fehler", "Der Auftrag wurde bei Higgsfield abgebrochen.");
  }
  return beende(a, "fehler", "Higgsfield braucht ungewöhnlich lange. Schau später in cloud.higgsfield.ai nach, ob das Video dort liegt.");
}

async function speichere(a, url) {
  a.status = "laedt";
  a.text = "Video ist fertig, ich lade es auf den Mac …";
  try {
    if (!/^https:\/\//i.test(url)) throw new Error("unsichere Adresse");
    const res = await fetch(url, { signal: AbortSignal.timeout(120000) });
    if (!res.ok) throw new Error(`Download ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 1000) throw new Error("Datei zu klein");
    fs.mkdirSync(VIDEO_DIRS.fertig, { recursive: true });
    const stempel = new Date().toISOString().replace(/[:T]/g, "-").slice(0, 19);
    const name = `Friday-Higgsfield-${stempel}.mp4`;
    fs.writeFileSync(path.join(VIDEO_DIRS.fertig, name), buf);
    fs.writeFileSync(path.join(VIDEO_DIRS.fertig, name.replace(/\.mp4$/, ".json")), JSON.stringify({
      titel: `Higgsfield: ${a.prompt.slice(0, 80)}`, sekunden: a.dauer, format: a.format, quelle: "higgsfield", modell: MODELLE[a.modell].name, prompt: a.prompt,
    }, null, 2));
    a.name = name;
    a.datei = `video/${encodeURIComponent(name)}`;
    beende(a, "fertig", "Dein Higgsfield-Video ist fertig.");
    try {
      const { notifyAll } = await import("./notify.js");
      await notifyAll("🎬 Higgsfield-Video fertig", a.prompt.slice(0, 140));
    } catch { /* Nachricht ist nur Zugabe */ }
    try {
      const { eintragen } = await import("./logbuch.js");
      eintragen({ bereich: "video", titel: `Higgsfield-Video erstellt: ${a.prompt.slice(0, 100)}`, quelle: "higgsfield" });
    } catch { /* egal */ }
  } catch (err) {
    beende(a, "fehler", `Das Video ist bei Higgsfield fertig, aber das Herunterladen hat nicht geklappt (${err.message}). Du findest es in cloud.higgsfield.ai.`);
  }
}

function beende(a, status, text) {
  a.status = status;
  a.text = text;
  a.ende = Date.now();
  // Nur die letzten 20 Aufträge im Speicher halten.
  if (auftraege.size > 20) for (const k of [...auftraege.keys()].slice(0, auftraege.size - 20)) auftraege.delete(k);
}

const oeffentlich = (a) => ({ id: a.id, prompt: a.prompt, modell: MODELLE[a.modell]?.name, dauer: a.dauer, format: a.format, preis: a.preis, status: a.status, text: a.text, start: a.start, ende: a.ende || null, name: a.name || null, datei: a.datei || null });
export function auftrag(id) {
  const a = auftraege.get(String(id || ""));
  return a ? oeffentlich(a) : null;
}

// ---------- Sprachbefehle ohne Claude ----------
const JA = /^(?:ja|jap|jo|jawohl|klar|genau|ok|okay|mach|mach das|mach es|machs|mach's|los|leg los|erstell es|erstelle es|ja bitte|ja mach|ja mach das|ja erstell|ja erstelle|bitte|gerne|gern|starte|start|ja los|ja gerne|ja klar)(?: (?:bitte|das|es|das video|friday))*$/;
const NEIN = /^(?:nein|nee|ne|nö|noe|lieber nicht|abbrechen|abbruch|stopp|stop|doch nicht|vergiss es|lass es|lass das|kein video|nicht)(?: (?:bitte|danke|friday))*$/;

export async function quickCommand(text) {
  const t = normalize(text);
  if (!t) return null;
  // Antwort auf die Preis-Rückfrage
  if (offeneFrageDa()) {
    if (JA.test(t)) {
      const r = await bestaetigen(true);
      return r.ok ? { answer: r.text, actions: [`higgsfield_job:${r.auftrag.id}`] } : { answer: r.error, actions: ["higgsfield"] };
    }
    if (NEIN.test(t)) {
      const r = await bestaetigen(false);
      return { answer: r.text || r.error, actions: ["higgsfield_zu"] };
    }
  }
  if (/^(?:öffne|oeffne|zeig|zeige)(?: mir)? (?:meine |die )?(?:higgsfield|ki)[- ]?videos?$/.test(t)) {
    return { answer: "Hier sind deine Videos.", actions: ["studio:videos"] };
  }
  const e = erkenne(text);
  if (!e) return null;
  const f = frage(e);
  if (!f.ok) return { answer: f.error, actions: f.ohneSchluessel ? ["verbindungen"] : [] };
  return { answer: f.text, actions: [`higgsfield_frage:${encodeURIComponent(JSON.stringify({ prompt: f.frage.prompt, modell: f.frage.modellName, dauer: f.frage.dauer, format: f.frage.formatName, preis: f.frage.preis }))}`] };
}

// ---------- Fenster "Verbindungen" ----------
export const info = { id: "higgsfield", name: "Higgsfield KI-Videos", emoji: "🎬", kurz: "Echte KI-Videos aus einem Satz. „Friday, mach mit Higgsfield ein Video von einem Drachen über Berlin.“ Kostet Higgsfield-Guthaben, Friday fragt vorher." };

export async function status() {
  const ein = higgsfieldBereit();
  const env = ein && !(d().id && d().secret);
  const w = wahl();
  const m = MODELLE[w.modell];
  return {
    ...info,
    eingerichtet: ein,
    ...(env ? { quelle: "env" } : {}),
    text: ein
      ? `Verbunden${env ? " (aus der .env)" : ""} · ${m.name}, ${w.dauer} Sekunden${m.formate ? `, ${FORMATE[w.format]}` : ""} · ${preisSatz(w.modell, w.dauer)}`
      : "Nicht eingerichtet. Mit deinem Higgsfield-Schlüssel macht Friday echte KI-Videos.",
    hinweis: ein
      ? "Jedes Video kostet echtes Higgsfield-Guthaben. Friday nennt vorher den ungefähren Preis und wartet auf dein „Ja“. Fertige Videos: Schnitt-Studio → Alle Videos."
      : "Schlüssel holen: cloud.higgsfield.ai öffnen → anmelden → „API Keys“ → neuen Schlüssel anlegen. Higgsfield zeigt „API Key“ und „Secret“ – beide hier einfügen (das Secret siehst du nur einmal). Nie im Chat posten. Anleitung 156.",
    felder: ein ? [] : [
      { name: "id", label: "API Key (Key-ID)", typ: "password", platzhalter: "aus cloud.higgsfield.ai → API Keys" },
      { name: "secret", label: "Secret", typ: "password", platzhalter: "das lange Geheimnis zum Schlüssel" },
    ],
    auswahl: ein
      ? [
        { name: "modell", label: "Video-Modell", wert: w.modell, optionen: Object.entries(MODELLE).map(([k, x]) => ({ wert: k, text: `${x.name}${x.preisProSek ? ` (ca. ${Math.round(x.preisProSek * 5 * 100)} Cent / 5 s)` : ""}` })) },
        { name: "dauer", label: "Länge", wert: String(w.dauer), optionen: m.dauern.map((s) => ({ wert: String(s), text: `${s} Sekunden` })) },
        ...(m.formate ? [{ name: "format", label: "Format", wert: w.format, optionen: Object.entries(FORMATE).map(([k, n]) => ({ wert: k, text: `${n} (${k})` })) }] : []),
      ]
      : [],
    aktionen: ein ? [{ action: "test", text: "🧪 Schlüssel prüfen (kostenlos)" }, { action: "videos", text: "🎬 Meine Videos" }] : [],
  };
}

export async function einrichten({ id, secret } = {}) {
  const z = zerlegeSchluessel(id, secret);
  if (!V.schluesselOk(z.id, 8, 300) || !V.schluesselOk(z.secret, 8, 500)) {
    return { ok: false, error: "Da fehlt etwas. Higgsfield gibt dir zwei Teile: „API Key“ und „Secret“. Füge beide ein (ohne Leerzeichen)." };
  }
  const p = await pruefen(z);
  if (!p.ok) return p;
  V.set("higgsfield", { id: z.id, secret: z.secret });
  return { ok: true, text: "Higgsfield ist verbunden. Sag „Friday, mach mit Higgsfield ein Video von …“." };
}

export async function einstellen({ name, wert } = {}) {
  if (name === "modell" && Object.hasOwn(MODELLE, wert)) {
    const dauer = MODELLE[wert].dauern.includes(wahl().dauer) ? undefined : MODELLE[wert].dauern[0];
    V.set("higgsfield", { modell: wert === STANDARD.modell ? undefined : wert, ...(dauer ? { dauer } : {}) });
    return { ok: true, text: `Videos macht jetzt ${MODELLE[wert].name}.` };
  }
  if (name === "dauer" && MODELLE[wahl().modell].dauern.includes(Number(wert))) {
    V.set("higgsfield", { dauer: Number(wert) });
    return { ok: true, text: `Videos werden ${Number(wert)} Sekunden lang.` };
  }
  if (name === "format" && Object.hasOwn(FORMATE, wert)) {
    V.set("higgsfield", { format: wert });
    return { ok: true, text: `Videos kommen im ${FORMATE[wert]}.` };
  }
  return { ok: false, error: "Unbekannte Einstellung." };
}

export function vergessen() {
  V.clear("higgsfield");
  offeneFrage = null;
  return { ok: true };
}

export async function command({ action } = {}) {
  if (action === "videos") return { ok: true, text: "Deine Videos gehen auf.", oeffnen: "studio:videos" };
  if (action !== "test") return { ok: false, error: "Unbekannte Aktion." };
  const z = zugang();
  if (!z) return { ok: false, error: "Es ist noch kein Higgsfield-Schlüssel eingetragen." };
  const p = await pruefen(z);
  if (!p.ok) return p;
  return { ok: true, sprechen: true, text: "Higgsfield antwortet. Dein Schlüssel funktioniert. Die Prüfung hat nichts gekostet." };
}
