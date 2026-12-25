// v13.5.0 (Teil 2) Ideen-Tresor: Ausweis-Wächter. Ablaufdaten von Personalausweis, Reisepass, Führerschein,
// Gesundheitskarte … merken und ein halbes Jahr sowie einen Monat vorher erinnern.
import * as store from "./store.js";
import { datumAus, heuteKey, datumSchoen, tageZwischen, listeText } from "./ideen-hilfe.js";

const DATEI = "ausweise";
const lade = () => store.load(DATEI, []);
export const ARTEN = [
  { id: "kinderreisepass", re: /kinder ?reisepass/, wort: "Kinderreisepass" },
  { id: "reisepass", re: /reisepass|\bpass\b/, wort: "Reisepass" },
  { id: "personalausweis", re: /personalausweis|perso\b|\bausweis\b/, wort: "Personalausweis" },
  { id: "fuehrerschein", re: /f(ü|ue)hrerschein/, wort: "Führerschein" },
  { id: "gesundheitskarte", re: /gesundheitskarte|krankenkassenkarte|versichertenkarte/, wort: "Gesundheitskarte" },
  { id: "aufenthaltstitel", re: /aufenthalts(titel|erlaubnis)/, wort: "Aufenthaltstitel" },
  { id: "bahncard", re: /bahncard/, wort: "BahnCard" },
  { id: "tuev", re: /t(ü|ue)v|hauptuntersuchung/, wort: "TÜV" },
];
const besitzer = (t) => (t.match(/\b([a-zäöüß]{3,})s (?:kinder ?reisepass|reisepass|pass|personalausweis|ausweis|f(ü|ue)hrerschein|gesundheitskarte)\b/) || [])[1] || "";
const gross = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const titel = (a) => `${a.besitzer ? `${gross(a.besitzer)}s ` : "Dein "}${a.wort}`;

export function speichern(t, jetzt = new Date()) {
  const art = ARTEN.find((a) => a.re.test(t));
  if (!art) return null;
  const d = datumAus(t, { jetzt, zukunft: false });
  if (!d) return { ok: false, error: `Bis wann gilt ${art.wort}? Sag zum Beispiel „Mein ${art.wort} läuft am 12.03.2029 ab“.` };
  const b = besitzer(t);
  const l = lade().filter((x) => !(x.id === art.id && x.besitzer === b));
  l.push({ id: art.id, wort: art.wort, besitzer: b, bis: d.tag, gemeldet: [] });
  store.save(DATEI, l);
  const rest = tageZwischen(heuteKey(jetzt), d.tag);
  return { ok: true, text: `Gemerkt: ${titel({ wort: art.wort, besitzer: b })} gilt bis ${datumSchoen(d.tag)}${rest < 0 ? " – der ist schon abgelaufen!" : rest < 183 ? `, also nur noch ${rest} Tage. Kümmere dich bald um einen neuen.` : "."} Ich erinnere dich ein halbes Jahr vorher.` };
}
export function abfrage(t, jetzt = new Date()) {
  const l = lade();
  if (!l.length) return "Ich kenne noch keine Ausweise von dir. Sag zum Beispiel „Mein Reisepass läuft am 12.03.2029 ab“.";
  const art = ARTEN.find((a) => a.re.test(t));
  const auswahl = art ? l.filter((x) => x.id === art.id) : l;
  if (!auswahl.length) return `Für ${art.wort} habe ich kein Ablaufdatum. Sag „Mein ${art.wort} läuft am … ab“.`;
  const h = heuteKey(jetzt);
  return auswahl.sort((a, b) => a.bis.localeCompare(b.bis)).map((x) => { const r = tageZwischen(h, x.bis); return `${titel(x)} ${r < 0 ? `ist seit ${datumSchoen(x.bis)} abgelaufen` : `gilt bis ${datumSchoen(x.bis)}${r < 183 ? ` (noch ${r} Tage)` : ""}`}`; }).join(". ") + ".";
}
export async function quickCommand(t) {
  if (!ARTEN.some((a) => a.re.test(t))) return null;
  if (/\b(l(ä|ae)uft|laufen|gilt|g(ü|ue)ltig)\b.*\b(ab|bis)\b/.test(t) && datumAus(t, { zukunft: false })) {
    const r = speichern(t);
    if (r) return { answer: r.ok ? r.text : r.error, actions: [] };
  }
  if (/\b(wann|bis wann|wie lange|abgelaufen|l(ä|ae)uft .* ab|g(ü|ue)ltig|ausweise)\b/.test(t)) return { answer: abfrage(t), actions: [] };
  return null;
}
/** Herzschlag täglich 10:00: 183 und 30 Tage vorher (und am Ablauftag) je einmal erinnern. */
export async function waechter(jetzt = new Date()) {
  const l = lade(), h = heuteKey(jetzt), meldungen = [];
  for (const x of l) {
    const r = tageZwischen(h, x.bis);
    for (const grenze of [183, 30, 0]) if (r <= grenze && !(x.gemeldet || []).includes(grenze)) { x.gemeldet = [...(x.gemeldet || []), grenze]; meldungen.push(`${titel(x)} ${r <= 0 ? "ist abgelaufen" : `läuft in ${r} Tagen ab (${datumSchoen(x.bis)})`}`); break; }
  }
  if (meldungen.length) { store.save(DATEI, l); await import("./notify.js").then((n) => n.notifyAll("🪪 Ausweis läuft ab", `${listeText(meldungen)}. Termin beim Bürgeramt rechtzeitig machen.`)).catch(() => {}); }
  return { ok: true, text: meldungen.length ? `${meldungen.length} Erinnerung(en)` : "nichts fällig" };
}
