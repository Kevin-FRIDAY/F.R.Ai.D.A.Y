// v13.7.0 (Teil 3) Ideen-Tresor: Familien-Putzplan. Aufgaben reihum auf die Familien-Profile verteilt (jede Woche eins weiter),
// abhaken per Sprache. „Putzplan: Bad, Küche, Staubsaugen, Müll“ · „Wer ist diese Woche mit Bad dran?“ · „Bad erledigt“
import * as store from "./store.js";
import { listeText } from "./ideen-hilfe.js";

const DATEI = "putzplan";
const lade = () => store.load(DATEI, { aufgaben: [], erledigt: {} });
const speichere = (d) => store.save(DATEI, d);
const gross = (s) => s.charAt(0).toUpperCase() + s.slice(1);
let personenFn = null;
export function setzePersonen(fn) { personenFn = fn; }
async function personen() {
  if (personenFn) return personenFn();
  try { const F = await import("./familie.js"); return F.stand().profile.map((p) => p.name); } catch { return ["Kevin"]; }
}
export function woche(d = new Date()) {
  const x = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const tag = x.getUTCDay() || 7;
  x.setUTCDate(x.getUTCDate() + 4 - tag);
  const j1 = new Date(Date.UTC(x.getUTCFullYear(), 0, 1));
  return { jahr: x.getUTCFullYear(), nr: Math.ceil(((x - j1) / 864e5 + 1) / 7) };
}
const wKey = (w) => `${w.jahr}-${w.nr}`;
export function verteilung(aufgaben, leute, w) {
  const n = Math.max(1, leute.length);
  const basis = w.jahr * 53 + w.nr;
  return aufgaben.map((a, i) => ({ aufgabe: a, wer: leute[(basis + i) % n] || "du" }));
}
export async function quickCommand(t, roh = t, jetzt = new Date()) {
  const d = lade();
  const set = String(roh).match(/putzplan\s*:\s*(.+)$/i);
  if (set) {
    d.aufgaben = set[1].split(/,|\bund\b/).map((x) => gross(x.trim())).filter((x) => x.length > 1).slice(0, 20);
    speichere(d);
    const v = verteilung(d.aufgaben, await personen(), woche(jetzt));
    return { answer: `Putzplan steht: ${d.aufgaben.length} Aufgaben, jede Woche rückt jeder eins weiter. Diese Woche: ${listeText(v.map((x) => `${x.aufgabe}: ${x.wer}`))}.`, actions: [] };
  }
  const hatAufgabe = d.aufgaben.find((a) => t.includes(a.toLowerCase()));
  const w = woche(jetzt);
  if (hatAufgabe && /\b(erledigt|geputzt|gemacht|fertig|gesaugt)\b/.test(t)) {
    d.erledigt[wKey(w)] = [...new Set([...(d.erledigt[wKey(w)] || []), hatAufgabe])];
    for (const k of Object.keys(d.erledigt)) if (Object.keys(d.erledigt).length > 12) delete d.erledigt[k];
    speichere(d);
    const offen = d.aufgaben.filter((a) => !d.erledigt[wKey(w)].includes(a));
    return { answer: `${hatAufgabe} ist für diese Woche erledigt.${offen.length ? ` Noch offen: ${listeText(offen)}.` : " Alles geschafft!"}`, actions: [] };
  }
  if (!/\bputz\w*|\bhaushalt\w*\b/.test(t) && !(hatAufgabe && /\bwer ist\b.*\bdran\b/.test(t))) return null;
  if (!d.aufgaben.length) return { answer: "Es gibt noch keinen Putzplan. Sag zum Beispiel „Putzplan: Bad, Küche, Staubsaugen, Müll“. Verteilt wird auf die Familien-Profile.", actions: [] };
  const v = verteilung(d.aufgaben, await personen(), /n(ä|ae)chste woche/.test(t) ? woche(new Date(jetzt.getTime() + 7 * 864e5)) : w);
  const fertig = d.erledigt[wKey(w)] || [];
  if (hatAufgabe) { const x = v.find((y) => y.aufgabe === hatAufgabe); return { answer: `${x.aufgabe}: ${x.wer} ist dran${fertig.includes(x.aufgabe) ? " (schon erledigt)" : ""}.`, actions: [] }; }
  return { answer: `${/n(ä|ae)chste woche/.test(t) ? "Nächste Woche" : "Diese Woche"}: ${listeText(v.map((x) => `${x.aufgabe}: ${x.wer}${fertig.includes(x.aufgabe) ? " ✓" : ""}`))}.`, actions: [] };
}
