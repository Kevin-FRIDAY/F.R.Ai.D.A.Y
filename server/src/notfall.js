// v13.5.0 (Teil 2) Ideen-Tresor: Notfall-Mappe. Wichtige Nummern, Allergien, Medikamente, Blutgruppe und Ansprechpartner.
// „Lies meine Notfall-Mappe vor“ liest alles sofort vor. (Ein einzelnes „Notfall“ bleibt der Notfall-Modus: alles stoppt.)
import * as store from "./store.js";
import { listeText } from "./ideen-hilfe.js";

const DATEI = "notfallmappe";
const lade = () => store.load(DATEI, []);
export const ARTEN = [
  { id: "blutgruppe", re: /blutgruppe/, wort: "Blutgruppe" },
  { id: "allergie", re: /allergi|unvertr(ä|ae)glich/, wort: "Allergien" },
  { id: "medikament", re: /medikament|tablette|nehme ich/, wort: "Medikamente" },
  { id: "krankheit", re: /krankheit|diagnose|diabetes|asthma|epilepsie|herz/, wort: "Erkrankungen" },
  { id: "kontakt", re: /kontakt|anrufen|nummer|telefon|ansprechpartner|angeh(ö|oe)rige|frau|mann|mutter|vater|bruder|schwester/, wort: "Im Notfall anrufen" },
  { id: "arzt", re: /hausarzt|(ä|ae)rztin|\barzt\b/, wort: "Ärzte" },
  { id: "sonstiges", re: /./, wort: "Sonstiges" },
];
export function eintragen(text) {
  const inhalt = String(text || "").trim().slice(0, 300);
  if (inhalt.length < 3) return { ok: false, error: "Was soll in die Notfall-Mappe? Zum Beispiel „Notfall-Mappe: Allergie gegen Penizillin“." };
  const art = ARTEN.find((a) => a.re.test(inhalt.toLowerCase()));
  const l = lade();
  l.push({ art: art.id, text: inhalt, zeit: new Date().toISOString() });
  store.save(DATEI, l.slice(-200));
  return { ok: true, text: `In der Notfall-Mappe unter „${art.wort}“ gespeichert.` };
}
export function vorlesen(nur = "") {
  const l = lade();
  if (!l.length) return "Deine Notfall-Mappe ist noch leer. Sag zum Beispiel „Notfall-Mappe: Blutgruppe A positiv“ oder „Notfall-Mappe: Im Notfall Carla anrufen, 0170 1234567“.";
  const teile = ARTEN.filter((a) => !nur || a.id === nur).map((a) => { const x = l.filter((e) => e.art === a.id); return x.length ? `${a.wort}: ${x.map((e) => e.text).join("; ")}` : ""; }).filter(Boolean);
  if (!teile.length) return "Dazu steht nichts in deiner Notfall-Mappe.";
  return `${nur ? "" : "Notfall-Mappe. Bei Lebensgefahr sofort 112 anrufen. "}${teile.join(". ")}.`;
}
export async function quickCommand(t, roh = t) {
  const neu = String(roh).match(/notfall-?\s?mappe\s*[:,-]\s*(.+)$/is) || String(roh).match(/^(?:friday,?\s*)?(?:schreib|trag|nimm)\s+(?:in (?:die |meine )?notfall-?\s?mappe\s*(?:ein|auf)?\s*[:,-]?\s*)(.+)$/is);
  if (neu && !/^(vor|vorlesen|zeigen|lesen)\b/i.test(neu[1].trim())) { const r = eintragen(neu[1]); return { answer: r.ok ? r.text : r.error, actions: [] }; }
  if (/\bnotfall ?-?mappe\b|\bnotfall ?daten\b|\bnotfall ?infos?\b/.test(t)) return { answer: vorlesen(), actions: [] };
  if (/\b(was ist|wie ist|welche ist|was war) meine blutgruppe\b|\bmeine blutgruppe\b/.test(t)) return { answer: vorlesen("blutgruppe"), actions: [] };
  if (/\b(welche|meine) allergien?\b|\bwogegen bin ich allergisch\b/.test(t)) return { answer: vorlesen("allergie"), actions: [] };
  if (/\bwen soll (man|ich) im notfall anrufen\b|\bnotfallkontakt\w*\b/.test(t)) return { answer: vorlesen("kontakt"), actions: [] };
  return null;
}
export const zahl = () => lade().length;
export { listeText };
