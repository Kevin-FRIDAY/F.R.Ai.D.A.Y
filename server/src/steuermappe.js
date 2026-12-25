// v13.7.0 (Teil 3) Ideen-Tresor: Steuer-Sammelmappe. Übers Jahr Belege sammeln, nach Steuer-Kategorie sortiert,
// zum Jahresende als fertige Liste (CSV im Archiv). Keine Steuerberatung – nur Ordnung.
import fs from "node:fs";
import path from "node:path";
import * as store from "./store.js";
import { ARCHIV_DIR } from "./archiv.js";
import { heuteKey, listeText } from "./ideen-hilfe.js";

const DATEI = "steuermappe";
const lade = () => store.load(DATEI, []);
export const KATEGORIEN = [
  { id: "handwerker", re: /handwerker|reparatur|maler|elektriker|klempner|installateur|schornsteinfeger|wartung/, wort: "Handwerkerleistungen" },
  { id: "haushaltsnah", re: /putzhilfe|reinigung|gartenpflege|winterdienst|haushaltshilfe|treppenhaus/, wort: "Haushaltsnahe Dienste" },
  { id: "arbeitsmittel", re: /laptop|computer|pc|monitor|b(ü|ue)ro|schreibtisch|fachbuch|arbeitsmittel|werkzeug|software|handy/, wort: "Arbeitsmittel" },
  { id: "fahrten", re: /fahrt|kilometer|\bkm\b|pendel|dienstreise/, wort: "Fahrten" },
  { id: "spende", re: /spende|spenden/, wort: "Spenden" },
  { id: "versicherung", re: /versicherung|haftpflicht|berufsunf(ä|ae)hig/, wort: "Versicherungen" },
  { id: "gesundheit", re: /arzt|zahnarzt|brille|apotheke|medikament|physio|krankheit/, wort: "Krankheitskosten" },
  { id: "kinder", re: /kita|kinderbetreuung|tagesmutter|hort|schulgeld/, wort: "Kinderbetreuung" },
  { id: "fortbildung", re: /fortbildung|weiterbildung|kurs|seminar|studium/, wort: "Fortbildung" },
  { id: "sonstiges", re: /./, wort: "Sonstiges" },
];
const betragAus = (t) => { const m = String(t).match(/(\d{1,3}(?:\.\d{3})*(?:,\d{1,2})?|\d+(?:,\d{1,2})?)\s*(?:€|euro)/i); return m ? Number(m[1].replace(/\./g, "").replace(",", ".")) : null; };
const euro = (x) => `${x.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;

export function ablegen(text, jetzt = new Date()) {
  const was = String(text || "").replace(/\b(leg|lege|tu|pack|füg|fueg|nimm|speicher)\w*\b/gi, "").replace(/\bin (die|meine) steuer ?-?mappe\b.*$/i, "").replace(/^\s*(die|den|das|meine|mein)\s+/i, "").trim().slice(0, 120);
  if (was.length < 2) return { ok: false, error: "Was soll in die Steuermappe? Zum Beispiel „Leg die Handwerker-Rechnung über 450 Euro in die Steuermappe“." };
  const kat = KATEGORIEN.find((k) => k.re.test(was.toLowerCase()));
  const km = was.match(/(\d+)\s*(?:km|kilometer)/i);
  const l = lade();
  const e = { id: Date.now().toString(36), jahr: jetzt.getFullYear(), tag: heuteKey(jetzt), was, kategorie: kat.id, betrag: betragAus(was), km: km ? Number(km[1]) : null };
  l.push(e);
  store.save(DATEI, l.slice(-3000));
  return { ok: true, text: `In der Steuermappe ${e.jahr} unter „${kat.wort}“${e.betrag ? ` mit ${euro(e.betrag)}` : e.km ? ` mit ${e.km} km` : ""}. Heb den Beleg trotzdem auf.` };
}
export function uebersicht(jahr = new Date().getFullYear()) {
  const l = lade().filter((e) => e.jahr === jahr);
  return KATEGORIEN.map((k) => { const x = l.filter((e) => e.kategorie === k.id); return { ...k, anzahl: x.length, summe: x.reduce((a, e) => a + (e.betrag || 0), 0), km: x.reduce((a, e) => a + (e.km || 0), 0) }; }).filter((k) => k.anzahl);
}
export function exportieren(jahr = new Date().getFullYear()) {
  const l = lade().filter((e) => e.jahr === jahr);
  const zeilen = ["Datum;Kategorie;Was;Betrag (€);km", ...l.map((e) => [e.tag, KATEGORIEN.find((k) => k.id === e.kategorie)?.wort, `"${e.was.replace(/"/g, "'")}"`, e.betrag != null ? String(e.betrag).replace(".", ",") : "", e.km ?? ""].join(";"))];
  const ordner = path.join(ARCHIV_DIR, "Dokumente");
  fs.mkdirSync(ordner, { recursive: true });
  const datei = path.join(ordner, `Steuermappe ${jahr}.csv`);
  fs.writeFileSync(datei, "\ufeff" + zeilen.join("\n"));
  return { datei, anzahl: l.length };
}
export async function quickCommand(t, roh = t) {
  if (!/\bsteuer ?-?mappe\b/.test(t)) return null;
  const jahr = Number((t.match(/\b(20\d{2})\b/) || [])[1]) || new Date().getFullYear();
  if (/\b(export\w*|liste|csv|ausdrucken|fertig machen)\b/.test(t)) {
    try { const r = exportieren(jahr); return { answer: r.anzahl ? `Die Steuermappe ${jahr} mit ${r.anzahl} Belegen liegt als Tabelle im Archiv unter Dokumente.` : `In der Steuermappe ${jahr} ist noch nichts.`, actions: [] }; }
    catch (e) { return { answer: `Speichern hat nicht geklappt (${e.message}).`, actions: [] }; }
  }
  if (/\b(was ist|was steht|zeig|wie viel|wieviel|summe|stand)\b/.test(t) && !/\b(leg|lege|pack|tu|nimm)\b/.test(t)) {
    const u = uebersicht(jahr);
    if (!u.length) return { answer: `In der Steuermappe ${jahr} ist noch nichts. Sag zum Beispiel „Leg die Handwerker-Rechnung über 450 Euro in die Steuermappe“.`, actions: [] };
    return { answer: `Steuermappe ${jahr}: ${listeText(u.map((k) => `${k.wort} ${k.anzahl}×${k.summe ? `, ${euro(k.summe)}` : ""}${k.km ? `, ${k.km} km` : ""}`))}.`, actions: [] };
  }
  const r = ablegen(roh);
  return { answer: r.ok ? r.text : r.error, actions: [] };
}
