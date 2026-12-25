// v13.5.0 (Teil 2) Ideen-Tresor: Zeitkapsel. „Zeitkapsel für den 1. Januar: …“ – Friday hält die Nachricht verschlossen
// und gibt sie erst an dem Tag heraus (Mitteilung + „Öffne meine Zeitkapsel“).
import * as store from "./store.js";
import { datumAus, heuteKey, datumSchoen } from "./ideen-hilfe.js";

const DATEI = "zeitkapseln";
const lade = () => store.load(DATEI, []);
const speichere = (l) => store.save(DATEI, l.slice(-500));

export function verschliessen(roh, jetzt = new Date()) {
  const s = String(roh || "");
  const d = datumAus(s.toLowerCase(), { jetzt });
  if (!d) return { ok: false, error: "Für welchen Tag soll die Zeitkapsel sein? Zum Beispiel „Zeitkapsel für den 1. Januar: …“ oder „Zeitkapsel in einem Jahr: …“." };
  if (d.tag <= heuteKey(jetzt)) return { ok: false, error: "Der Tag muss in der Zukunft liegen." };
  const i = s.toLowerCase().indexOf(d.match);
  let text = s.slice(i + d.match.length).replace(/^[\s.:,-]+/, "").trim();
  if (!text) text = s.slice(0, i).replace(/^.*?zeitkapsel\s*(f(ü|ue)r( den)?)?/i, "").replace(/[\s:,-]+$/, "").trim();
  if (text.length < 2) return { ok: false, error: "Was soll in die Zeitkapsel?" };
  const l = lade();
  l.push({ id: Date.now().toString(36), tag: d.tag, text: text.slice(0, 3000), erstellt: jetzt.toISOString(), geoeffnet: null });
  speichere(l);
  return { ok: true, text: `Zeitkapsel verschlossen. Ich öffne sie am ${datumSchoen(d.tag)}.` };
}
export function faellige(jetzt = new Date()) { return lade().filter((k) => k.tag <= heuteKey(jetzt)); }
export function oeffnen(jetzt = new Date()) {
  const l = lade();
  const f = l.filter((k) => k.tag <= heuteKey(jetzt));
  if (!f.length) {
    const zu = l.filter((k) => k.tag > heuteKey(jetzt)).sort((a, b) => a.tag.localeCompare(b.tag));
    return zu.length ? `Noch ist keine Zeitkapsel dran. Die nächste öffnet sich am ${datumSchoen(zu[0].tag)}, insgesamt sind ${zu.length} verschlossen.` : "Du hast keine Zeitkapsel. Sag „Zeitkapsel für den 1. Januar: …“.";
  }
  for (const k of f) k.geoeffnet ||= jetzt.toISOString();
  speichere(l);
  return f.slice(-5).map((k) => `Zeitkapsel vom ${datumSchoen(k.erstellt.slice(0, 10))}: ${k.text}`).join(" … ");
}
export async function quickCommand(t, roh = t) {
  if (!/\bzeitkapsel\w*\b/.test(t)) return null;
  if (/\b(öffne|oeffne|lies|zeig|vorlesen|aufmachen)\b/.test(t)) return { answer: oeffnen(), actions: [] };
  if (/\bwie viele\b/.test(t)) { const zu = lade().filter((k) => k.tag > heuteKey()); return { answer: `${zu.length} Zeitkapseln sind verschlossen.`, actions: [] }; }
  const r = verschliessen(roh);
  return { answer: r.ok ? r.text : r.error, actions: [] };
}
/** Herzschlag 09:00: Zeitkapseln, die heute dran sind, melden (ohne Inhalt zu verraten). */
export async function morgens(jetzt = new Date()) {
  const neu = lade().filter((k) => k.tag === heuteKey(jetzt) && !k.geoeffnet);
  if (neu.length) await import("./notify.js").then((n) => n.notifyAll("⏳ Zeitkapsel", `Heute öffnet sich ${neu.length === 1 ? "eine Zeitkapsel" : `${neu.length} Zeitkapseln`}. Sag „Friday, öffne meine Zeitkapsel“.`)).catch(() => {});
  return { ok: true, text: neu.length ? `${neu.length} Zeitkapsel(n) gemeldet` : "keine fällig" };
}
