// v13.10.0 (Teil 6) Ideen-Tresor: Brief-Scanner mit Fristen. Brief fotografieren (Foto-Knopf ◉) und dazu sagen
// „Scan den Brief“: Friday liest Absender, Betreff, Frist und Betrag, legt den Brief ins Archiv (Dokumente/Briefe)
// und erinnert 3 Tage vor der Frist. Die Antwort an die Behörde schreibt und schickt Kevin selbst.
import fs from "node:fs";
import path from "node:path";
import * as store from "./store.js";
import { ARCHIV_DIR } from "./archiv.js";
import { heuteKey, datumSchoen, tageZwischen, listeText } from "./ideen-hilfe.js";

const DATEI = "briefe";
const lade = () => store.load(DATEI, []);
export const R_BRIEF = /\b(scan|scann|scanne|lies|lese|erfass|erfasse|speicher|leg)\w*\b.*\b(brief|post|bescheid|schreiben|rechnung|mahnung|steuerbescheid|vertrag)\b|\bbrief ?-?scanner\b/;
const SYSTEM = `Du liest einen fotografierten Brief (deutsch). Antworte NUR mit JSON, ohne Text davor oder danach:
{"absender":"…","betreff":"…","datum":"JJJJ-MM-TT oder null","frist":"JJJJ-MM-TT oder null","betrag":Zahl oder null,"art":"rechnung|mahnung|bescheid|vertrag|info|werbung|sonstiges","zusammenfassung":"1–2 einfache Sätze","zutun":"was der Empfänger tun muss, oder leer"}
Frist = Datum, bis wann gezahlt, widersprochen oder geantwortet werden muss. Rechne „innerhalb von 14 Tagen“ vom Briefdatum aus. Erfinde nichts.`;

export function lesenJson(text) {
  const m = String(text || "").match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    const j = JSON.parse(m[0]);
    const iso = (s) => (/^\d{4}-\d{2}-\d{2}$/.test(String(s || "")) ? s : null);
    return { absender: String(j.absender || "Unbekannt").slice(0, 80), betreff: String(j.betreff || "Brief").slice(0, 120), datum: iso(j.datum), frist: iso(j.frist), betrag: Number.isFinite(Number(j.betrag)) && j.betrag !== null ? Number(j.betrag) : null, art: String(j.art || "sonstiges").slice(0, 20), zusammenfassung: String(j.zusammenfassung || "").slice(0, 400), zutun: String(j.zutun || "").slice(0, 200) };
  } catch { return null; }
}
export function ablegen(brief, image, jetzt = new Date()) {
  const jahr = String((brief.datum || heuteKey(jetzt)).slice(0, 4));
  const ordner = path.join(ARCHIV_DIR, "Dokumente", "Briefe", jahr);
  let datei = "";
  try {
    fs.mkdirSync(ordner, { recursive: true });
    const endung = /png/.test(image?.mediaType || "") ? "png" : "jpg";
    datei = path.join(ordner, `${brief.datum || heuteKey(jetzt)} ${brief.absender.replace(/[\\/:*?"<>|]/g, "-").slice(0, 40)} ${Date.now().toString(36)}.${endung}`);
    if (image?.data) fs.writeFileSync(datei, Buffer.from(image.data, "base64"));
  } catch { datei = ""; }
  const l = lade();
  const e = { id: Date.now().toString(36), ...brief, datei: datei ? path.relative(ARCHIV_DIR, datei) : "", erfasst: jetzt.toISOString(), erledigt: false };
  l.push(e); store.save(DATEI, l.slice(-1000));
  if (brief.frist && brief.frist > heuteKey(jetzt)) {
    const vorher = new Date(`${brief.frist}T09:00:00`); vorher.setDate(vorher.getDate() - 3);
    if (vorher > jetzt) store.addReminder(`Frist in 3 Tagen: ${brief.betreff} (${brief.absender})`, vorher.toISOString());
    store.addReminder(`Heute Frist: ${brief.betreff} (${brief.absender})`, new Date(`${brief.frist}T08:00:00`).toISOString());
  }
  return e;
}
export function satz(b, jetzt = new Date()) {
  const betrag = b.betrag != null ? ` Betrag: ${b.betrag.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Euro.` : "";
  const frist = b.frist ? ` Frist: ${datumSchoen(b.frist)}, also in ${tageZwischen(heuteKey(jetzt), b.frist)} Tagen. Ich erinnere dich 3 Tage vorher.` : "";
  return `Brief von ${b.absender}: ${b.betreff}. ${b.zusammenfassung}${betrag}${frist}${b.zutun ? ` Zu tun: ${b.zutun}` : ""} Der Brief liegt im Archiv unter Dokumente.`.replace(/\.\./g, ".");
}
let denkeFn = null;
export function setzeDenker(fn) { denkeFn = fn; }
export async function scannen(image, jetzt = new Date()) {
  if (!image?.data || /pdf/.test(image.mediaType || "")) return { ok: false, error: "Für den Brief-Scanner brauche ich ein Foto vom Brief." };
  const denke = denkeFn || (await import("./denker.js")).denke;
  const r = await denke({ stufe: "leicht", quelle: "briefscanner", maxTokens: 1200, image, system: SYSTEM, text: "Lies diesen Brief." });
  if (!r.ok) return { ok: false, error: r.error || "Den Brief konnte ich nicht lesen." };
  const b = lesenJson(r.text);
  if (!b) return { ok: false, error: "Den Brief konnte ich nicht sicher lesen. Mach das Foto bitte gerade von oben und mit gutem Licht." };
  const e = ablegen(b, image, jetzt);
  return { ok: true, brief: e, text: satz(e, jetzt) };
}
export function fristen(jetzt = new Date()) {
  return lade().filter((b) => b.frist && !b.erledigt && b.frist >= heuteKey(jetzt)).sort((a, b) => a.frist.localeCompare(b.frist));
}
export async function quickCommand(t) {
  if (/\b(welche|meine|offene|n(ä|ae)chste)\b.*\bfristen?\b|\bfristen (von|aus) (briefen|der post)\b/.test(t)) {
    const f = fristen();
    return { answer: f.length ? `Offene Fristen: ${listeText(f.slice(0, 5).map((b) => `${b.betreff} (${b.absender}) bis ${datumSchoen(b.frist)}`))}.` : "Aus deinen gescannten Briefen ist gerade keine Frist offen.", actions: [] };
  }
  const erl = t.match(/\b(?:brief|frist)\s+(?:von|vom)\s+(.+?)\s+(?:ist\s+)?erledigt\b/);
  if (erl) {
    const l = lade(); const b = l.filter((x) => !x.erledigt && x.absender.toLowerCase().includes(erl[1].trim())).at(-1);
    if (!b) return { answer: `Einen offenen Brief von ${erl[1]} finde ich nicht.`, actions: [] };
    b.erledigt = true; store.save(DATEI, l);
    store.updateReminders(store.getReminders().filter((r) => !String(r.text).includes(`(${b.absender})`)));
    return { answer: `Erledigt: ${b.betreff} von ${b.absender}. Die Erinnerungen dazu sind weg.`, actions: [] };
  }
  if (R_BRIEF.test(t)) return { answer: "Mach ein Foto vom Brief mit dem Foto-Knopf ◉ und sag dazu „Scan den Brief“. Dann lese ich Frist und Betrag und lege ihn ab.", actions: [] };
  return null;
}
