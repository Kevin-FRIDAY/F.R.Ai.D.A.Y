// v13.8.0 (Teil 4) Ideen-Tresor: Punkte-Tafel für den Spieleabend. „Neuer Spieleabend mit Kevin, Carla und Tom“,
// „Carla plus 20“, „Wer führt?“, „Spieleabend beenden“ (Sieger kommt in die ewige Bestenliste).
import * as store from "./store.js";
import { heuteKey, listeText } from "./ideen-hilfe.js";

const DATEI = "spieleabend";
const lade = () => store.load(DATEI, { aktiv: null, bestenliste: {} });
const speichere = (d) => store.save(DATEI, d);
const gross = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const ZW = { ein: 1, eins: 1, einen: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, fuenf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, zwanzig: 20, dreißig: 30, dreissig: 30, fünfzig: 50, fuenfzig: 50, hundert: 100 };

export function starten(namen, spiel = "", jetzt = new Date()) {
  const n = [...new Set(namen.map((x) => gross(x.trim())).filter((x) => x.length > 1))].slice(0, 12);
  if (n.length < 2) return "Wer spielt mit? Sag zum Beispiel „Neuer Spieleabend mit Kevin, Carla und Tom“.";
  const d = lade();
  d.aktiv = { spiel, tag: heuteKey(jetzt), punkte: Object.fromEntries(n.map((x) => [x, 0])), seit: jetzt.toISOString() };
  speichere(d);
  return `Spieleabend${spiel ? ` (${spiel})` : ""} mit ${listeText(n)} läuft. Sag zum Beispiel „${n[0]} plus 12“.`;
}
export function stand(d = lade()) {
  if (!d.aktiv) return null;
  return Object.entries(d.aktiv.punkte).sort((a, b) => b[1] - a[1]);
}
const standSatz = (s) => s.map(([n, p]) => `${n} ${p}`).join(", ");
export function punkte(name, delta) {
  const d = lade();
  if (!d.aktiv) return null;
  const wer = Object.keys(d.aktiv.punkte).find((n) => n.toLowerCase() === name.toLowerCase());
  if (!wer) return `${gross(name)} spielt nicht mit. Dabei sind ${listeText(Object.keys(d.aktiv.punkte))}.`;
  d.aktiv.punkte[wer] += delta;
  speichere(d);
  const s = stand(d);
  return `${wer} hat jetzt ${d.aktiv.punkte[wer]}. ${s[0][0] === wer && s[0][1] !== (s[1]?.[1]) ? `${wer} führt.` : `Es führt ${s[0][0]} mit ${s[0][1]}.`}`;
}
export function beenden() {
  const d = lade();
  if (!d.aktiv) return "Es läuft gerade kein Spieleabend.";
  const s = stand(d);
  const top = s.filter(([, p]) => p === s[0][1]).map(([n]) => n);
  for (const n of top) d.bestenliste[n] = (d.bestenliste[n] || 0) + 1;
  d.aktiv = null; speichere(d);
  return `${top.length > 1 ? `Unentschieden: ${listeText(top)}` : `${top[0]} gewinnt`} mit ${s[0][1]} Punkten! Endstand: ${standSatz(s)}.`;
}
export async function quickCommand(t, roh = t) {
  const d = lade();
  if (d.aktiv && Date.now() - Date.parse(d.aktiv.seit) > 12 * 3600_000) { d.aktiv = null; speichere(d); } // alter Abend vergessen
  const neu = String(roh).match(/(?:neuer|neues|starte?(?: einen| ein)?)\s+(?:spieleabend|spiel|runde)\s*(?:([a-zäöüß]+)\s+)?mit\s+(.+?)\s*[.!]?$/i);
  if (neu && /spieleabend|spiel|runde/i.test(roh) && /,|\bund\b/.test(neu[2])) {
    const spiel = neu[1] && !/^(mit)$/i.test(neu[1]) ? gross(neu[1]) : "";
    return { answer: starten(neu[2].split(/,|\bund\b/i), spiel), actions: [] };
  }
  if (!d.aktiv) {
    if (/\bbestenliste\b/.test(t)) { const b = Object.entries(d.bestenliste).sort((a, x) => x[1] - a[1]); return { answer: b.length ? `Ewige Bestenliste: ${b.map(([n, p]) => `${n} ${p} Siege`).join(", ")}.` : "Die Bestenliste ist noch leer.", actions: [] }; }
    return null;
  }
  const p = t.match(/^([a-zäöüß]+)\s+(plus|minus|\+|-|kriegt|bekommt)\s+(\d+|[a-zäöüß]+)(?:\s+punkte?)?$/);
  if (p && (/^\d+$/.test(p[3]) || ZW[p[3]])) {
    const n = /^\d+$/.test(p[3]) ? Number(p[3]) : ZW[p[3]];
    return { answer: punkte(p[1], /minus|-/.test(p[2]) ? -n : n), actions: [] };
  }
  if (/\b(wer f(ü|ue)hrt|punktestand|zwischenstand|wie steht es|wie stehts|tabelle)\b/.test(t)) { const s = stand(d); return { answer: `Stand: ${standSatz(s)}.`, actions: [] }; }
  if (/\b(spieleabend|spiel|runde)\b.*\b(beenden|vorbei|aus|ende|fertig)\b|\bspiel ist aus\b/.test(t)) return { answer: beenden(), actions: [] };
  if (/\bbestenliste\b/.test(t)) { const b = Object.entries(d.bestenliste).sort((a, x) => x[1] - a[1]); return { answer: b.length ? `Ewige Bestenliste: ${b.map(([n, q]) => `${n} ${q} Siege`).join(", ")}.` : "Die Bestenliste ist noch leer.", actions: [] }; }
  return null;
}
