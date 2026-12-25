// v13.7.0 (Teil 3) Ideen-Tresor: Vorrats-Nachkauf. „Waschmittel gekauft“ → Friday lernt den Abstand zwischen zwei Käufen
// und setzt das Ding rechtzeitig auf die Einkaufsliste („Kaffee ist alle“ setzt es sofort drauf).
import * as store from "./store.js";
import { heuteKey, tageZwischen, listeText, datumSchoen } from "./ideen-hilfe.js";

const DATEI = "nachkauf";
const lade = () => store.load(DATEI, {});
const speichere = (d) => store.save(DATEI, d);
const sauber = (s) => String(s || "").trim().replace(/^(das|den|die|neues?n?|neuen|frische[ns]?)\s+/i, "").replace(/\s+/g, " ").slice(0, 40);
const key = (s) => sauber(s).toLowerCase();
const gross = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export function gekauft(was, jetzt = new Date()) {
  const d = lade(), k = key(was);
  const e = d[k] || { name: gross(sauber(was)), kaeufe: [] };
  if (e.kaeufe.at(-1) !== heuteKey(jetzt)) e.kaeufe.push(heuteKey(jetzt));
  e.kaeufe = e.kaeufe.slice(-12); e.gesetzt = null;
  d[k] = e; speichere(d);
  const a = abstand(e);
  return a ? `${e.name} gemerkt. Du kaufst es etwa alle ${a} Tage, ich setze es rechtzeitig auf die Einkaufsliste.` : `${e.name} gemerkt. Beim nächsten Kauf weiß ich, wie lange es reicht.`;
}
export function abstand(e) {
  if (!e?.kaeufe || e.kaeufe.length < 2) return null;
  const ab = e.kaeufe.slice(1).map((t, i) => tageZwischen(e.kaeufe[i], t)).filter((x) => x > 0);
  if (!ab.length) return null;
  return Math.round(ab.reduce((a, b) => a + b, 0) / ab.length);
}
export function faellig(jetzt = new Date(), vorlauf = 2) {
  const h = heuteKey(jetzt);
  return Object.values(lade()).map((e) => ({ e, a: abstand(e) })).filter(({ e, a }) => a && !e.gesetzt && tageZwischen(e.kaeufe.at(-1), h) >= a - vorlauf).map(({ e, a }) => ({ ...e, abstand: a }));
}
async function aufListe(name) {
  const liste = store.getShopping();
  if (liste.some((x) => !x.done && x.text.toLowerCase() === name.toLowerCase())) return false;
  store.addShopping(name);
  return true;
}
export async function quickCommand(t, roh = t) {
  const g = String(roh).match(/^\s*(?:friday,?\s*)?([a-zäöüß][\wäöüß -]{1,30}?)\s+(?:gekauft|nachgekauft|besorgt)\s*[.!]?\s*$/i);
  if (g && !/^(ich|wir|hab|habe|du)\b/i.test(g[1])) {
    const offen = store.getShopping().find((x) => !x.done && x.text.toLowerCase() === key(g[1]));
    if (offen) store.toggleShopping(offen.id);
    return { answer: gekauft(g[1]) + (offen ? " Von der Einkaufsliste abgehakt." : ""), actions: [] };
  }
  const alle = String(roh).match(/^\s*(?:friday,?\s*)?(?:der |die |das )?([a-zäöüß][\wäöüß -]{1,30}?)\s+(?:ist|sind)\s+(alle|leer|aufgebraucht)\s*[.!]?\s*$/i);
  if (alle && (alle[2].toLowerCase() !== "leer" || lade()[key(alle[1])])) {
    const n = gross(sauber(alle[1]));
    const neu = await aufListe(n);
    const d = lade(); if (d[key(n)]) { d[key(n)].gesetzt = heuteKey(); speichere(d); }
    return { answer: neu ? `${n} steht auf der Einkaufsliste.` : `${n} steht schon auf der Einkaufsliste.`, actions: [] };
  }
  const w = t.match(/\bwann (?:muss|sollte) ich (?:wieder |neues? |neuen )?(.+?) (?:nach)?kaufen\b/);
  if (w) {
    const e = lade()[key(w[1])];
    const a = abstand(e);
    if (!a) return { answer: e ? `Bei ${e.name} kenne ich erst einen Kauf. Sag beim nächsten Mal „${e.name} gekauft“.` : `Sag beim Kaufen „${gross(sauber(w[1]))} gekauft“, dann lerne ich, wie lange es reicht.`, actions: [] };
    const naechst = new Date(`${e.kaeufe.at(-1)}T12:00:00Z`); naechst.setUTCDate(naechst.getUTCDate() + a);
    return { answer: `${e.name} reicht meist ${a} Tage, also bis etwa ${datumSchoen(naechst.toISOString().slice(0, 10))}.`, actions: [] };
  }
  return null;
}
/** Herzschlag täglich 08:00: was bald leer wird, auf die Einkaufsliste. */
export async function morgens(jetzt = new Date()) {
  const f = faellig(jetzt);
  const d = lade(), gesetzt = [];
  for (const e of f) { if (await aufListe(e.name)) gesetzt.push(e.name); d[key(e.name)].gesetzt = heuteKey(jetzt); }
  if (f.length) speichere(d);
  return { ok: true, text: gesetzt.length ? `Auf die Einkaufsliste: ${listeText(gesetzt)}` : "nichts fällig" };
}
