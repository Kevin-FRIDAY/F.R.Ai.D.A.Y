// v13.5.0 Ideen-Tresor: Müllabfuhr-Kalender. Kevin gibt einmal den Kalender-Link (ICS) seiner Stadt an,
// Friday merkt sich die Abfuhrtage und erinnert am Vorabend („Morgen kommt die Gelbe Tonne“).
import * as store from "./store.js";
import { holeJson } from "./ideen-hilfe.js";
import { config } from "./config.js";

const DATEI = "muell";
const lade = () => store.load(DATEI, { url: "", termine: [], geholt: null });

/** Einfacher ICS-Leser: nur DTSTART (Datum) und SUMMARY je VEVENT. Zeilenumbrüche nach RFC 5545 werden zusammengefügt. */
export function leseIcs(text = "") {
  const zeilen = String(text).replace(/\r?\n[ \t]/g, "").split(/\r?\n/);
  const out = [];
  let ev = null;
  for (const z of zeilen) {
    if (/^BEGIN:VEVENT/i.test(z)) ev = {};
    else if (/^END:VEVENT/i.test(z)) { if (ev?.tag && ev.art) out.push(ev); ev = null; }
    else if (ev) {
      const m = z.match(/^DTSTART[^:]*:(\d{4})(\d{2})(\d{2})/i);
      if (m) ev.tag = `${m[1]}-${m[2]}-${m[3]}`;
      const s = z.match(/^SUMMARY[^:]*:(.*)$/i);
      if (s) ev.art = s[1].replace(/\\,/g, ",").replace(/\\n/g, " ").trim().slice(0, 80);
    }
  }
  return out.sort((a, b) => a.tag.localeCompare(b.tag));
}
const tagKey = (d) => new Date(d).toLocaleDateString("sv-SE", { timeZone: config.timezone || "Europe/Berlin" });
export function plus(tage, ab = new Date()) { return tagKey(new Date(ab.getTime() + tage * 864e5)); }

export async function einrichten(url) {
  const u = String(url || "").trim().replace(/^webcal:\/\//i, "https://");
  if (!/^https?:\/\/\S+$/i.test(u)) return { ok: false, error: "Das ist kein Link. Ich brauche den Kalender-Link (ICS) deiner Abfallwirtschaft." };
  const text = await holeJson(u, { text: true, ms: 15000 });
  const termine = leseIcs(text);
  if (!termine.length) return { ok: false, error: "In dem Kalender stehen keine Abfuhrtermine." };
  store.save(DATEI, { url: u, termine: termine.slice(0, 800), geholt: new Date().toISOString() });
  const arten = [...new Set(termine.map((t) => t.art))];
  return { ok: true, text: `Müllkalender gespeichert: ${termine.length} Termine (${arten.slice(0, 5).join(", ")}). Ich erinnere dich am Vorabend.` };
}
export function setzeTermine(termine) { store.save(DATEI, { ...lade(), termine }); }

export function amTag(key) { return lade().termine.filter((t) => t.tag === key).map((t) => t.art); }
export function naechste(art = "", ab = new Date()) {
  const heute = tagKey(ab);
  const a = String(art).toLowerCase();
  return lade().termine.find((t) => t.tag >= heute && (!a || t.art.toLowerCase().includes(a))) || null;
}
const datumText = (key) => new Date(`${key}T12:00:00`).toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" });
const liste = (a) => (a.length > 1 ? `${a.slice(0, -1).join(", ")} und ${a.at(-1)}` : a[0]);

export function antwort(t, jetzt = new Date()) {
  const d = lade();
  if (!d.termine.length) return "Ich kenne deinen Müllkalender noch nicht. Sag „Müllkalender:“ und dann den Kalender-Link (ICS) deiner Stadt oder Abfallwirtschaft. Den findest du meist auf deren Webseite unter „Abfuhrkalender exportieren“.";
  const morgen = /\bmorgen\b/.test(t), heute = /\bheute\b/.test(t);
  if (morgen || heute) {
    const a = amTag(plus(morgen ? 1 : 0, jetzt));
    return a.length ? `${morgen ? "Morgen" : "Heute"} kommt ${liste(a)}.` : `${morgen ? "Morgen" : "Heute"} wird kein Müll abgeholt.`;
  }
  const art = (t.match(/\b(gelbe?n? (tonne|sack)|bio(tonne|müll|muell)?|papier(tonne)?|restm(ü|ue)ll|altpapier|glas|sperrm(ü|ue)ll|schadstoff\w*)\b/) || [])[0];
  const suche = art ? art.replace(/n? (tonne|sack)/, "").replace(/tonne|müll|muell/g, "").trim() : "";
  const n = naechste(suche, jetzt);
  if (!n) return art ? `Für ${art} finde ich keinen kommenden Termin.` : "Im Müllkalender steht kein kommender Termin mehr. Sag „Müllkalender aktualisieren“.";
  return `${n.art} kommt am ${datumText(n.tag)}.`;
}

export const R_MUELL = /\b(m(ü|ue)ll\w*|tonne|abfall\w*|gelbe?n? sack|sperrm(ü|ue)ll|altpapier)\b/i;
export async function quickCommand(t, roh = t) {
  if (!R_MUELL.test(t)) return null;
  const link = String(roh).match(/(?:https?|webcal):\/\/\S+/i);
  if (link || /m(ü|ue)llkalender:/i.test(roh)) {
    try { const r = await einrichten(link?.[0]); return { answer: r.ok ? r.text : r.error, actions: [] }; }
    catch (e) { return { answer: `Den Müllkalender konnte ich nicht laden (${e.message}).`, actions: [] }; }
  }
  if (/aktualisier/.test(t) && lade().url) {
    try { const r = await einrichten(lade().url); return { answer: r.ok ? r.text : r.error, actions: [] }; }
    catch (e) { return { answer: `Aktualisieren hat nicht geklappt (${e.message}).`, actions: [] }; }
  }
  if (!/\b(welche|wann|kommt|abgeholt|abholung|abfuhr|raus|rausstellen|heute|morgen|n(ä|ae)chste)\b/.test(t)) return null;
  return { answer: antwort(t), actions: [] };
}

/** Herzschlag 18:00: am Vorabend erinnern. */
export async function vorabend() {
  const a = amTag(plus(1));
  if (!a.length) return { ok: true, text: "morgen keine Abfuhr" };
  await import("./notify.js").then((n) => n.notifyAll("🗑️ Müll rausstellen", `Morgen kommt ${liste(a)}.`)).catch(() => {});
  return { ok: true, text: `Erinnert: ${a.join(", ")}` };
}
