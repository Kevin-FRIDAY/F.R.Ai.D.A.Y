// v13.8.0 (Teil 4) Ideen-Tresor: Kochmodus mit Rezeptbuch. „Koch mit mir Lasagne“ → Friday liest Schritt für Schritt vor
// („weiter“, „nochmal“, „zurück“) und stellt von selbst einen Timer, wenn im Schritt Minuten stehen.
// Rezepte: die aus dem Kühlschrank-Modul plus eigene („Rezept speichern Lasagne: Schritt eins. Schritt zwei.“).
import * as store from "./store.js";
import { REZEPTE } from "./kuehlschrank.js";

const DATEI = "kochbuch";
const lade = () => store.load(DATEI, { rezepte: [], sitzung: null });
const speichere = (d) => store.save(DATEI, d);
const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
const SITZUNG_MS = 90 * 60_000;
const ZW = { eine: 1, einer: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, fuenf: 5, sechs: 6, acht: 8, zehn: 10, zwölf: 12, zwoelf: 12, fünfzehn: 15, fuenfzehn: 15, zwanzig: 20, dreißig: 30, dreissig: 30, vierzig: 40, fünfundzwanzig: 25 };

export const alleRezepte = () => [...lade().rezepte, ...REZEPTE.map((r) => ({ name: r.name, schritte: r.schritte }))];
export function finde(name) {
  const n = norm(name);
  if (!n) return null;
  const l = alleRezepte();
  return l.find((r) => norm(r.name) === n) || l.find((r) => norm(r.name).includes(n) || n.includes(norm(r.name))) || l.find((r) => n.split(" ").some((w) => w.length > 3 && norm(r.name).includes(w))) || null;
}
export function speichern(name, text) {
  const schritte = String(text).split(/(?<=[.!])\s+|\n+/).map((x) => x.trim()).filter((x) => x.length > 2).slice(0, 40);
  if (!schritte.length) return "Wie geht das Rezept? Sag die Schritte nach dem Doppelpunkt, jeweils mit Punkt getrennt.";
  const d = lade();
  d.rezepte = d.rezepte.filter((r) => norm(r.name) !== norm(name));
  d.rezepte.push({ name: name.trim().slice(0, 60), schritte });
  speichere(d);
  return `Rezept „${name.trim()}“ mit ${schritte.length} Schritten gespeichert. Sag „Koch mit mir ${name.trim()}“.`;
}
export function minutenIn(schritt) {
  const m = norm(schritt).match(/\b(\d{1,3}|[a-z]+)(?:\s*(?:bis|-)\s*(\d{1,3}))?\s*(minuten|min)\b/);
  if (!m) return null;
  const a = /^\d+$/.test(m[1]) ? Number(m[1]) : ZW[m[1]];
  const b = m[2] ? Number(m[2]) : null;
  return a ? Math.max(a, b || 0) : null;
}
function sag(d, extra = "") {
  const s = d.sitzung, r = finde(s.rezept);
  if (!r) return "Das Rezept finde ich nicht mehr.";
  const schritt = r.schritte[s.schritt];
  const min = minutenIn(schritt);
  let timer = "";
  if (min && !s.timer?.includes(s.schritt)) {
    store.addReminder(`Timer: ${r.name}, Schritt ${s.schritt + 1} (${min} Minuten) ist um`, new Date(Date.now() + min * 60_000).toISOString());
    s.timer = [...(s.timer || []), s.schritt];
    timer = ` Ich stelle einen Timer auf ${min} Minuten.`;
  }
  s.zuletzt = Date.now(); speichere(d);
  const letzter = s.schritt === r.schritte.length - 1;
  return `${extra}Schritt ${s.schritt + 1} von ${r.schritte.length}: ${schritt}${timer}${letzter ? " Das war der letzte Schritt. Guten Appetit!" : ""}`;
}
export const aktiv = (d = lade()) => Boolean(d.sitzung && Date.now() - d.sitzung.zuletzt < SITZUNG_MS);
export async function quickCommand(t, roh = t) {
  const sp = String(roh).match(/rezept\s+speichern\s*:?\s*([^:]{2,60}):\s*(.+)$/is);
  if (sp) return { answer: speichern(sp[1], sp[2]), actions: [] };
  const start = t.match(/^(?:koch|kochen|back|backen)(?:e)? (?:mit mir|wir)\s+(?:heute\s+)?(?:eine?n?\s+|das\s+|die\s+|den\s+)?(.+)$/) || t.match(/^(?:lass uns|wir kochen)\s+(?:eine?n?\s+)?(.+?)\s+(?:kochen|backen)$/);
  if (start) {
    const r = finde(start[1]);
    if (!r) { const n = start[1].charAt(0).toUpperCase() + start[1].slice(1); return { answer: `„${n}“ kenne ich noch nicht. Sag „Rezept speichern ${n}: …“ mit den Schritten, oder frag den Kühlschrank, was du kochen kannst.`, actions: [] }; }
    const d = lade();
    d.sitzung = { rezept: r.name, schritt: 0, zuletzt: Date.now(), timer: [] };
    return { answer: sag(d, `${r.name}, ${r.schritte.length} Schritte. Sag „weiter“, „nochmal“ oder „zurück“. `), actions: [] };
  }
  if (/\b(welche|meine)\s+rezepte\b|\brezeptbuch\b/.test(t)) {
    const eigene = lade().rezepte;
    return { answer: `Ich kenne ${alleRezepte().length} Rezepte${eigene.length ? `, davon ${eigene.length} von dir: ${eigene.slice(0, 6).map((r) => r.name).join(", ")}` : ""}. Sag „Koch mit mir …“.`, actions: [] };
  }
  const d = lade();
  if (!aktiv(d)) return null;
  const r = finde(d.sitzung.rezept);
  if (/^(weiter|n(ä|ae)chster schritt|und weiter|und jetzt|fertig|erledigt|ok weiter|okay weiter|was kommt jetzt)$/.test(t)) {
    if (d.sitzung.schritt >= r.schritte.length - 1) { d.sitzung = null; speichere(d); return { answer: "Das war alles. Guten Appetit!", actions: [] }; }
    d.sitzung.schritt++;
    return { answer: sag(d), actions: [] };
  }
  if (/^(nochmal|noch mal|wiederhole?|wie bitte|was war das)$/.test(t)) return { answer: sag(d), actions: [] };
  if (/^(zur(ü|ue)ck|schritt zur(ü|ue)ck|einen zur(ü|ue)ck)$/.test(t)) { d.sitzung.schritt = Math.max(0, d.sitzung.schritt - 1); return { answer: sag(d), actions: [] }; }
  if (/^(kochmodus|kochen) (beenden|aus|stopp)$|^(stopp|abbrechen) kochen$/.test(t)) { d.sitzung = null; speichere(d); return { answer: "Kochmodus beendet.", actions: [] }; }
  return null;
}
