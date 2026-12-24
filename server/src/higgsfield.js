// Higgsfield (v12.8.0): Friday erstellt echte KI-Videos über Kevins eigenen Higgsfield-Zugang.
// "Friday, mach mit Higgsfield ein Video von einem Drachen über Berlin"
//   1. Friday nennt den ungefähren Preis und fragt nach („Soll ich?“). Ohne Ja wird nichts bezahlt.
//   2. Ja → Auftrag geht an Higgsfield, Friday fragt alle paar Sekunden nach dem Stand.
//   3. Fertig → Video landet in ~/Friday-Video/Fertig (Schnitt-Studio → Alle Videos, Archiv) + Nachricht aufs iPhone.
// Schlüssel holen (v12.8.1): open.higgsfield.ai → API Keys → „Copy API key“. Das neue Higgsfield gibt EINEN Schlüssel.
// Ältere Zugänge (cloud.higgsfield.ai) hatten zwei Teile „API Key“ + „Secret“ – geht weiterhin als „id:secret“ im selben Feld.
// Kevin trägt ihn im Fenster Verbindungen ein – nie im Chat posten.
// Liegt in data/verbindungen.json unter "higgsfield" oder in der .env als HIGGSFIELD_KEY.
// API: POST https://api.higgsfield.ai/<modell> → {request_id, status_url}; GET status_url → queued/in_progress/
// completed/failed/nsfw/canceled; fertig: {video:{url}}. Kopfzeile: Authorization: Key <schlüssel> (alt: Key <id>:<secret>).
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import * as V from "./verbindungen.js";
import { VIDEO_DIRS } from "./videoteam.js";
import { normalize } from "./offline.js";

const API = () => String(process.env.HIGGSFIELD_API_URL || "https://api.higgsfield.ai").replace(/\/+$/, "");
const d = () => V.get("higgsfield");

// Modelle für Text → Video (Pfade laut open.higgsfield.ai/explore, Stand 12/2026).
// preisProSek = Listenpreis in $ (vor Rabatt, also eher zu hoch geschätzt), je Auflösung.
const MIT_TON = (a) => ({ prompt: a.prompt, duration: a.dauer, resolution: a.aufloesung, aspect_ratio: a.format, generate_audio: true });
export const MODELLE = {
  seedance25: {
    name: "Seedance 2.5 (mit Ton)",
    pfad: "bytedance/seedance-2.5/text-to-video",
    dauern: [5, 10],
    formate: true,
    aufloesungen: { "480p": 0.1177, "720p": 0.2647 },
    body: MIT_TON,
  },
  seedance20: {
    name: "Seedance 2.0 (mit Ton)",
    pfad: "bytedance/seedance-2.0/text-to-video",
    dauern: [5, 10],
    formate: true,
    aufloesungen: { "480p": 0.141, "720p": 0.141 },
    body: MIT_TON,
  },
  kling30: {
    name: "Kling 3.0 Standard (günstig)",
    pfad: "kling-video/v3.0/std/text-to-video",
    dauern: [5, 10],
    formate: true,
    aufloesungen: null,
    preisProSek: 0.084,
    body: (a) => ({ prompt: a.prompt, duration: a.dauer, aspect_ratio: a.format }),
  },
};
export const FORMATE = { "16:9": "Querformat", "9:16": "Hochformat", "1:1": "Quadrat" };
const STANDARD = { modell: "seedance25", dauer: 5, format: "16:9", aufloesung: "720p" };

// ---------- Schlüssel ----------
// Liefert den Wert für „Authorization: Key …“: neuer Einzel-Schlüssel oder alt „id:secret“.
function zugang() {
  const x = d();
  if (x.key) return x.key;
  if (x.id && x.secret) return `${x.id}:${x.secret}`;
  const e = String(process.env.HIGGSFIELD_KEY || "").trim().replace(/^Key\s+/i, "");
  return e || null;
}
export const higgsfieldBereit = () => Boolean(zugang());
const kopf = (z) => ({ Authorization: `Key ${z}`, Accept: "application/json" });

/** Eingaben aus dem Fenster: ein Schlüssel (neu) oder zwei Teile (alt). → Wert für die Kopfzeile, "" wenn leer. */
export function zerlegeSchluessel(key, secret) {
  const k = String(key || "").trim().replace(/^(?:Key|Bearer)\s+/i, "");
  const s = String(secret || "").trim();
  return s ? `${k}:${s}` : k;
}

export function wahl() {
  const x = d();
  const modell = Object.hasOwn(MODELLE, x.modell) ? x.modell : STANDARD.modell;
  const dauer = MODELLE[modell].dauern.includes(Number(x.dauer)) ? Number(x.dauer) : STANDARD.dauer;
  const format = Object.hasOwn(FORMATE, x.format) ? x.format : STANDARD.format;
  const auf = MODELLE[modell].aufloesungen;
  const aufloesung = auf ? (Object.hasOwn(auf, x.aufloesung) ? x.aufloesung : STANDARD.aufloesung) : null;
  return { modell, dauer, format, aufloesung };
}

function fehlerText(status, data) {
  const msg = String(data?.detail?.message || data?.detail || data?.message || data?.error || "").slice(0, 140);
  if (status === 0) return "Higgsfield ist gerade nicht erreichbar. Hat der Mac Internet?";
  if (status === 401) return "Higgsfield kennt diesen Schlüssel nicht. Kopier ihn nochmal: open.higgsfield.ai → API Keys → „Copy API key“.";
  if (status === 402) return "Bei Higgsfield ist nicht genug Guthaben drauf. Lade auf open.higgsfield.ai Guthaben auf (Add funds).";
  if (status === 403) return "Der Schlüssel darf das nicht. Leg auf open.higgsfield.ai einen neuen API-Schlüssel an.";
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
export function preisProSek(modell, aufloesung) {
  const m = MODELLE[modell];
  if (!m) return null;
  if (m.aufloesungen) return m.aufloesungen[aufloesung] ?? m.aufloesungen[STANDARD.aufloesung] ?? null;
  return m.preisProSek ?? null;
}
export function preis(modell, dauer, aufloesung) {
  const p = preisProSek(modell, aufloesung);
  return p ? Math.round(p * dauer * 100) / 100 : null;
}
const geld = (p) => (p < 1 ? `${Math.max(1, Math.round(p * 100))} Cent` : `${p.toFixed(2).replace(".", ",")} Dollar`);
export function preisSatz(modell, dauer, aufloesung) {
  const p = preis(modell, dauer, aufloesung);
  if (p == null) return `Den genauen Preis für ${MODELLE[modell].name} nennt Higgsfield erst in der Abrechnung (open.higgsfield.ai). Es kostet echtes Guthaben.`;
  return `Das kostet bei Higgsfield höchstens etwa ${geld(p)} von deinem Guthaben.`;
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
  offeneFrage = { prompt: p, modell: w.modell, dauer: sek, format: fmt, aufloesung: w.aufloesung, preis: preis(w.modell, sek, w.aufloesung), ts: Date.now() };
  return {
    ok: true,
    frage: { ...offeneFrage, modellName: m.name, formatName: `${FORMATE[fmt]}${w.aufloesung ? ` · ${w.aufloesung}` : ""}` },
    text: `${sek} Sekunden mit ${m.name.replace(/ \(.*\)$/, "")}, ${FORMATE[fmt]}. ${preisSatz(w.modell, sek, w.aufloesung)} Soll ich das Video erstellen?`,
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
    prompt: f.prompt, modell: f.modell, dauer: f.dauer, format: f.format, aufloesung: f.aufloesung, preis: f.preis,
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
  return beende(a, "fehler", "Higgsfield braucht ungewöhnlich lange. Schau später auf open.higgsfield.ai nach, ob das Video dort liegt.");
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
    beende(a, "fehler", `Das Video ist bei Higgsfield fertig, aber das Herunterladen hat nicht geklappt (${err.message}). Du findest es auf open.higgsfield.ai.`);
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
  const env = ein && !(d().key || (d().id && d().secret));
  const w = wahl();
  const m = MODELLE[w.modell];
  return {
    ...info,
    eingerichtet: ein,
    ...(env ? { quelle: "env" } : {}),
    text: ein
      ? `Verbunden${env ? " (aus der .env)" : ""} · ${m.name}, ${w.dauer} Sekunden, ${FORMATE[w.format]}${w.aufloesung ? `, ${w.aufloesung}` : ""} · ${preisSatz(w.modell, w.dauer, w.aufloesung)}`
      : "Nicht eingerichtet. Mit deinem Higgsfield-Schlüssel macht Friday echte KI-Videos.",
    hinweis: ein
      ? "Jedes Video kostet echtes Higgsfield-Guthaben. Friday nennt vorher den ungefähren Preis und wartet auf dein „Ja“. Fertige Videos: Schnitt-Studio → Alle Videos."
      : "Schlüssel holen: open.higgsfield.ai öffnen → anmelden → „API Keys“ → „Copy API key“ → hier einfügen. (Alte Schlüssel mit zwei Teilen als „Key:Secret“ in dasselbe Feld.) Nie im Chat posten. Anleitung 156.",
    felder: ein ? [] : [
      { name: "key", label: "Higgsfield API Key", typ: "password", platzhalter: "aus open.higgsfield.ai → API Keys → Copy API key" },
    ],
    auswahl: ein
      ? [
        { name: "modell", label: "Video-Modell", wert: w.modell, optionen: Object.entries(MODELLE).map(([k, x]) => ({ wert: k, text: `${x.name} (bis ca. ${geld(preis(k, 5, w.aufloesung))} / 5 s)` })) },
        { name: "dauer", label: "Länge", wert: String(w.dauer), optionen: m.dauern.map((s) => ({ wert: String(s), text: `${s} Sekunden` })) },
        { name: "format", label: "Format", wert: w.format, optionen: Object.entries(FORMATE).map(([k, n]) => ({ wert: k, text: `${n} (${k})` })) },
        ...(m.aufloesungen ? [{ name: "aufloesung", label: "Bildqualität", wert: w.aufloesung, optionen: Object.keys(m.aufloesungen).map((k) => ({ wert: k, text: `${k} (bis ca. ${geld(preis(w.modell, 5, k))} / 5 s)` })) }] : []),
      ]
      : [],
    aktionen: ein ? [{ action: "test", text: "🧪 Schlüssel prüfen (kostenlos)" }, { action: "videos", text: "🎬 Meine Videos" }] : [],
  };
}

/** Bereinigt Eingefügtes: Leerzeichen/Zeilenumbrüche, Anführungszeichen, „Key “/„Bearer “, „HF_API_KEY=“ davor. */
export function saeubere(roh) {
  return String(roh || "")
    .replace(/[\s\u200b\u00a0]+/g, "")
    .replace(/^["'„“”`]+|["'„“”`]+$/g, "")
    .replace(/^(?:Authorization:)?(?:Key|Bearer)(?=[A-Za-z0-9])/i, "")
    .replace(/^(?:HF_API_KEY|HF_KEY|HIGGSFIELD_KEY|HIGGSFIELD_API_KEY)=/i, "");
}

// v12.8.2: Nur noch EIN Feld. Ein zweites Passwort-Feld füllte Safari automatisch mit dem Friday-Passwort aus,
// dann lehnte Friday den Schlüssel ab. Alte Zwei-Teile-Schlüssel gehen als „id:secret“ in dasselbe Feld.
export async function einrichten({ key, id, secret } = {}) {
  const k = saeubere(key || id);
  if (/[•●*]{3,}/.test(k)) return { ok: false, error: "Da sind nur Punkte drin. Tipp auf open.higgsfield.ai auf „Copy API key“ (nicht den Text abschreiben) und füge ihn dann hier ein." };
  if (!V.schluesselOk(k, 8, 600)) {
    return { ok: false, error: "Das Feld ist leer oder zu kurz. Tipp auf open.higgsfield.ai → API Keys auf „Copy API key“ und füge den Schlüssel hier ein." };
  }
  let p = await pruefen(k);
  // Ganz alter Weg: Schlüssel + Secret getrennt (nur falls jemand noch beides schickt).
  const s2 = saeubere(secret);
  let z = k;
  if (!p.ok && s2 && !k.includes(":") && V.schluesselOk(s2, 8, 500)) {
    const p2 = await pruefen(`${k}:${s2}`);
    if (p2.ok) { p = p2; z = `${k}:${s2}`; }
  }
  if (!p.ok) return p;
  V.set("higgsfield", { key: z, id: undefined, secret: undefined });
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
  if (name === "aufloesung" && MODELLE[wahl().modell].aufloesungen && Object.hasOwn(MODELLE[wahl().modell].aufloesungen, wert)) {
    V.set("higgsfield", { aufloesung: wert });
    return { ok: true, text: `Videos kommen in ${wert}.` };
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
