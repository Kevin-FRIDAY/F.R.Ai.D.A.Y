// v13.7.0 (Teil 3) Ideen-Tresor: Zählerstände. „Stromzähler 41.250“ → Friday merkt sich Stand und Datum,
// rechnet den Verbrauch pro Tag und hochgerechnet aufs Jahr und warnt, wenn es deutlich mehr wird als der Abschlag deckt.
import * as store from "./store.js";
import { heuteKey, datumSchoen, tageZwischen } from "./ideen-hilfe.js";

const DATEI = "zaehler";
export const ARTEN = { strom: { wort: "Strom", einheit: "Kilowattstunden", preis: 0.36 }, gas: { wort: "Gas", einheit: "Kubikmeter", preis: 1.25 }, wasser: { wort: "Wasser", einheit: "Kubikmeter", preis: 4.5 } };
const lade = () => store.load(DATEI, { staende: [], abschlag: {} });
const speichere = (d) => store.save(DATEI, d);
const zahl = (s) => Number(String(s).replace(/\.(?=\d{3}\b)/g, "").replace(",", "."));
const rund = (x) => Math.round(x).toLocaleString("de-DE");

export function eintragen(art, wert, jetzt = new Date()) {
  const d = lade();
  const alt = d.staende.filter((x) => x.art === art).at(-1);
  if (alt && wert < alt.wert) return { ok: false, error: `Der Stand ist kleiner als der letzte (${rund(alt.wert)} am ${datumSchoen(alt.tag)}). Stimmt die Zahl?` };
  d.staende = d.staende.filter((x) => !(x.art === art && x.tag === heuteKey(jetzt)));
  d.staende.push({ art, wert, tag: heuteKey(jetzt) });
  speichere(d);
  return { ok: true, text: `${ARTEN[art].wort}zähler ${rund(wert)} gespeichert.${verbrauchSatz(art, jetzt, true)}` };
}
export function verbrauch(art) {
  const l = lade().staende.filter((x) => x.art === art);
  if (l.length < 2) return null;
  const a = l[0], b = l.at(-1);
  const tage = tageZwischen(a.tag, b.tag);
  if (tage < 1) return null;
  const proTag = (b.wert - a.wert) / tage;
  const letzte = l.length >= 3 ? (b.wert - l.at(-2).wert) / Math.max(1, tageZwischen(l.at(-2).tag, b.tag)) : null;
  return { proTag, jahr: proTag * 365, tage, letzte };
}
function verbrauchSatz(art, jetzt, kurz = false) {
  const v = verbrauch(art);
  if (!v) return kurz ? " Ab dem zweiten Stand rechne ich den Verbrauch aus." : `Für ${ARTEN[art].wort} brauche ich mindestens zwei Stände.`;
  const a = ARTEN[art];
  const kosten = v.jahr * a.preis;
  const ab = lade().abschlag[art];
  let s = ` Du verbrauchst etwa ${v.proTag.toFixed(1).replace(".", ",")} ${a.einheit} pro Tag, aufs Jahr gerechnet rund ${rund(v.jahr)} ${a.einheit} (ca. ${rund(kosten)} €).`;
  if (ab) {
    const diff = kosten - ab * 12;
    s += diff > 50 ? ` Achtung: Das sind etwa ${rund(diff)} € mehr als deine Abschläge (${ab} € im Monat). Da könnte eine Nachzahlung kommen.` : diff < -50 ? ` Deine Abschläge sind etwa ${rund(-diff)} € zu hoch, da gibt es eher Geld zurück.` : " Das passt gut zu deinen Abschlägen.";
  }
  if (v.letzte && v.letzte > v.proTag * 1.3) s += " Zuletzt war es deutlich mehr als im Schnitt.";
  return s;
}
export async function quickCommand(t) {
  const m = t.match(/\b(strom|gas|wasser)(?:z(ä|ae)hler(?:stand)?|stand)?\s*(?:ist|steht auf|bei|:)?\s*(\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:,\d+)?)\b/);
  if (m && /z(ä|ae)hler|stand/.test(t)) return { answer: (() => { const r = eintragen(m[1], zahl(m[3])); return r.ok ? r.text : r.error; })(), actions: [] };
  const ab = t.match(/\babschlag\s+(?:f(ü|ue)r\s+)?(strom|gas|wasser)\s*(?:ist|betr(ä|ae)gt|:)?\s*(\d+(?:,\d+)?)\s*(?:€|euro)?/);
  if (ab) { const d = lade(); d.abschlag[ab[2]] = zahl(ab[4]); speichere(d); return { answer: `Abschlag für ${ARTEN[ab[2]].wort}: ${ab[4]} € im Monat gemerkt.`, actions: [] }; }
  const f = t.match(/\b(?:wie (?:hoch|viel) ist (?:mein|der)|mein)\s*(strom|gas|wasser)(?:verbrauch)\b|\b(strom|gas|wasser)verbrauch\b|\bnachzahlung\b/);
  if (f) {
    const art = f[1] || f[2] || "strom";
    if (!lade().staende.some((x) => x.art === art)) return { answer: `Ich habe noch keinen ${ARTEN[art].wort}zählerstand. Sag zum Beispiel „${ARTEN[art].wort}zähler 41.250“.`, actions: [] };
    return { answer: verbrauchSatz(art, new Date()).trim(), actions: [] };
  }
  return null;
}
