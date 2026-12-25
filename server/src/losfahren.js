// v13.5.0 Ideen-Tresor: Losfahr-Erinnerung. Nächster Termin mit Ort im Kalender → Weg mit dem Auto (oder Bahn) rechnen
// und sagen, wann Kevin los muss. Im Hintergrund alle 5 Minuten: 10 Minuten vorher eine Mitteilung.
import { name, uhr, minutenText } from "./ideen-hilfe.js";

const PUFFER_MIN = 5; // Parkplatz suchen, Jacke anziehen …
let planer = null; // Tests: setzePlaner(async (ziel) => ({ sek, art }))
export function setzePlaner(fn) { planer = fn; }

async function wegZeit(ziel) {
  if (planer) return planer(ziel);
  const R = await import("./routen.js");
  const e = await R.plane({ nach: ziel });
  const auto = e.auto && !e.auto.fehler ? e.auto.dauer : null;
  const bahn = e.oepnv?.verbindungen?.[0]?.dauer ?? null;
  if (auto) return { sek: auto, art: "Auto" };
  if (bahn) return { sek: bahn, art: "Bahn" };
  throw new Error("Für den Weg habe ich keine Route gefunden.");
}
let termineFn = null;
export function setzeTermine(fn) { termineFn = fn; }
async function holeTermine() {
  if (termineFn) return termineFn();
  const K = await import("./kalender.js");
  const r = await K.termine(0, 2, { warten: 15000 });
  if (!r.ok) throw new Error(r.error);
  return r.termine;
}
/** Nächster Termin mit Ort, der noch nicht angefangen hat (innerhalb 24 h). */
export function naechsterMitOrt(termine = [], jetzt = new Date()) {
  return termine.filter((t) => !t.ganz && t.ort && new Date(t.start).getTime() > jetzt.getTime() && new Date(t.start).getTime() - jetzt.getTime() < 24 * 3600_000)
    .sort((a, b) => new Date(a.start) - new Date(b.start))[0] || null;
}
export function losSatz(t, weg, jetzt = new Date()) {
  const start = new Date(t.start);
  const los = new Date(start.getTime() - (weg.sek + PUFFER_MIN * 60) * 1000);
  const noch = Math.round((los.getTime() - jetzt.getTime()) / 60_000);
  const fahrt = minutenText(Math.max(1, Math.round(weg.sek / 60)));
  if (noch <= 0) return { los, noch, satz: `Du musst jetzt sofort los, ${name()}! „${t.titel}“ beginnt um ${uhr(start)}, mit dem ${weg.art} brauchst du etwa ${fahrt}.` };
  return { los, noch, satz: `Für „${t.titel}“ um ${uhr(start)} musst du um ${uhr(los)} los, also in ${minutenText(noch)}. Mit dem ${weg.art} etwa ${fahrt}, ${PUFFER_MIN} Minuten Puffer sind drin.` };
}
export async function losfahren(jetzt = new Date()) {
  const t = naechsterMitOrt(await holeTermine(), jetzt);
  if (!t) return { satz: "Heute und morgen steht kein Termin mit Ort im Kalender. Trag beim Termin einen Ort ein, dann sage ich dir, wann du los musst." };
  const weg = await wegZeit(t.ort);
  return { termin: t, ...losSatz(t, weg, jetzt) };
}

export const R_LOS = /\b(wann muss ich (los|losfahren|losgehen|aufbrechen|aus dem haus)|muss ich (schon |bald )?los|wann sollte ich los\w*|rechtzeitig los)\b/i;
export async function quickCommand(t) {
  if (!R_LOS.test(t)) return null;
  if (/\b(zur|zum|nach|zu) [a-zäöü]/.test(t)) return null; // „wann muss ich los zur Arbeit“ → Routen
  try { return { answer: (await losfahren()).satz, actions: [] }; }
  catch (e) { return { answer: `Das konnte ich nicht ausrechnen: ${e.message}`, actions: [] }; }
}

const gemeldet = new Set();
/** Herzschlag alle 5 Min.: 10 Minuten vor der Losfahrzeit eine Mitteilung (je Termin einmal). */
export async function waechter(jetzt = new Date()) {
  const t = naechsterMitOrt(await holeTermine().catch(() => []), jetzt);
  if (!t || new Date(t.start).getTime() - jetzt.getTime() > 3 * 3600_000) return { ok: true, text: "kein Termin mit Ort in den nächsten 3 Stunden" };
  const r = await losfahren(jetzt).catch(() => null);
  if (!r?.termin) return { ok: true, text: "kein Termin mit Ort" };
  const key = `${r.termin.titel}|${r.termin.start}`;
  if (r.noch <= 10 && r.noch > -15 && !gemeldet.has(key)) {
    gemeldet.add(key);
    await import("./notify.js").then((n) => n.notifyAll("🚗 Bald losfahren", r.satz)).catch(() => {});
    return { ok: true, text: "Losfahr-Mitteilung geschickt" };
  }
  return { ok: true, text: `nächster Aufbruch in ${r.noch} Min.` };
}
