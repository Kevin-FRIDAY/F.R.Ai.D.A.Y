// v13.5.0 (Teil 2) Ideen-Tresor: Sprach-Tagebuch. „Tagebuch: Heute war …“ – Friday schreibt mit, nach Datum sortiert,
// mit einer einfachen Stimmungs-Zahl (−2 bis +2) aus den Worten. Bleibt nur auf dem Mac (data/tagebuch.json).
import * as store from "./store.js";
import { datumAus, heuteKey, datumSchoen, tageZwischen } from "./ideen-hilfe.js";

const DATEI = "tagebuch";
const lade = () => store.load(DATEI, []);
const GUT = /\b(schön|schoen|super|toll|glücklich|gluecklich|gut|klasse|genial|entspannt|gelacht|gefreut|freude|stolz|geschafft|lecker|wunderbar|perfekt|spaß|spass)\b/gi;
const SCHLECHT = /\b(schlecht|müde|muede|traurig|stress\w*|anstrengend|genervt|ärger\w*|aerger\w*|krank|kopfschmerz\w*|wütend|wuetend|streit|mies|doof|blöd|bloed|angst|einsam|kaputt)\b/gi;
export function stimmung(text) {
  const g = (String(text).match(GUT) || []).length, s = (String(text).match(SCHLECHT) || []).length;
  const n = /\bnicht (so )?(gut|schön|schoen|toll)\b/i.test(text) ? -1 : 0;
  return Math.max(-2, Math.min(2, g - s + n));
}
const GESICHT = { "-2": "sehr schlecht", "-1": "eher schlecht", 0: "gemischt", 1: "gut", 2: "sehr gut" };

export function schreiben(text, jetzt = new Date()) {
  const inhalt = String(text || "").trim().slice(0, 4000);
  if (inhalt.length < 3) return { ok: false, error: "Was soll ins Tagebuch?" };
  const l = lade();
  const e = { tag: heuteKey(jetzt), zeit: jetzt.toISOString(), text: inhalt, stimmung: stimmung(inhalt) };
  l.push(e);
  store.save(DATEI, l.slice(-5000));
  return { ok: true, eintrag: e };
}
export function amTag(tag) { return lade().filter((e) => e.tag === tag); }
export function kurve(tage = 7, jetzt = new Date()) {
  const h = heuteKey(jetzt);
  const l = lade().filter((e) => { const d = tageZwischen(e.tag, h); return d >= 0 && d < tage; });
  if (!l.length) return null;
  const schnitt = l.reduce((a, e) => a + e.stimmung, 0) / l.length;
  return { eintraege: l.length, schnitt: Math.round(schnitt * 10) / 10, wort: GESICHT[Math.round(schnitt)] };
}

export async function quickCommand(t, roh = t) {
  const neu = String(roh).match(/^\s*(?:hey |hallo )?(?:friday[,!]?\s*)?(?:tagebuch|ins tagebuch|schreib (?:mir )?ins tagebuch|tagebucheintrag)\s*[:,-]?\s+(.+)$/is);
  if (neu && (/^\s*(?:\S+\s+){0,4}?\S*tagebuch(?:eintrag)?\s*:/i.test(roh) || !/^(von|vom|gestern|heute|lesen|vorlesen)\b/i.test(neu[1]))) {
    const r = schreiben(neu[1]);
    return { answer: r.ok ? `Steht im Tagebuch. Stimmung: ${GESICHT[r.eintrag.stimmung]}.` : r.error, actions: [] };
  }
  if (!/\btagebuch\b|\bmeine stimmung\b|\bstimmungs ?kurve\b/.test(t)) return null;
  if (/\b(stimmung|kurve|wie gings? mir|wie ging es mir)\b/.test(t)) {
    const tage = /\bmonat\b/.test(t) ? 30 : 7;
    const k = kurve(tage);
    return { answer: k ? `In den letzten ${tage} Tagen ${k.eintraege} Einträge, deine Stimmung war im Schnitt ${k.wort}.` : "Im Tagebuch steht für diese Zeit noch nichts.", actions: [] };
  }
  if (/\b(lies|vorlesen|was habe ich|was hab ich|was steht|zeig)\b/.test(t)) {
    const d = /\bgestern\b/.test(t) ? heuteKey(new Date(Date.now() - 864e5)) : datumAus(t, { zukunft: false })?.tag || heuteKey();
    const l = amTag(d);
    if (!l.length) return { answer: `Am ${datumSchoen(d)} steht nichts im Tagebuch.`, actions: [] };
    return { answer: `Am ${datumSchoen(d)} hast du geschrieben: ${l.map((e) => e.text).join(" … ")}`, actions: [] };
  }
  const n = lade().length;
  return { answer: n ? `Dein Tagebuch hat ${n} Einträge. Sag „Tagebuch:“ und erzähl, wie dein Tag war.` : "Sag einfach „Tagebuch:“ und erzähl, wie dein Tag war. Ich schreibe mit.", actions: [] };
}
