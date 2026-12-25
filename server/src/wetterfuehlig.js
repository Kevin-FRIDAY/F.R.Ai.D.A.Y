// v13.5.0 Ideen-Tresor: Wetterfühligkeit – große Luftdruck- oder Temperatursprünge von heute auf morgen.
// Kein Arzt-Ersatz: Friday sagt nur, dass das Wetter stark umschlägt, und gibt einfache Tipps.
import { holeJson, meinOrt, name } from "./ideen-hilfe.js";

/** Reine Rechnung. druck/temp = Stundenwerte ab heute 0 Uhr (mind. 48). */
export function bewerte(druck = [], temp = []) {
  const schnitt = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
  const p1 = druck.slice(0, 24).map(Number), p2 = druck.slice(24, 48).map(Number);
  const t1 = temp.slice(0, 24).map(Number), t2 = temp.slice(24, 48).map(Number);
  const dDruck = schnitt(p2) - schnitt(p1);
  const dTemp = Math.max(...t2) - Math.max(...t1);
  // größter Druckfall/-anstieg innerhalb von 12 Stunden morgen
  let sprung = 0;
  for (let i = 24; i + 12 < Math.min(druck.length, 48 + 12); i++) sprung = Math.max(sprung, Math.abs(druck[i + 12] - druck[i]));
  const punkte = (Math.abs(dDruck) >= 8 ? 2 : Math.abs(dDruck) >= 5 ? 1 : 0) + (Math.abs(dTemp) >= 8 ? 2 : Math.abs(dTemp) >= 5 ? 1 : 0) + (sprung >= 6 ? 1 : 0);
  const stufe = punkte >= 3 ? "hoch" : punkte >= 1 ? "mittel" : "niedrig";
  return { dDruck: Math.round(dDruck * 10) / 10, dTemp: Math.round(dTemp * 10) / 10, sprung: Math.round(sprung * 10) / 10, stufe };
}
export function satz(b) {
  const teile = [];
  if (Math.abs(b.dDruck) >= 5) teile.push(`der Luftdruck ${b.dDruck < 0 ? "fällt" : "steigt"} um etwa ${Math.abs(b.dDruck).toFixed(0)} Hektopascal`);
  if (Math.abs(b.dTemp) >= 5) teile.push(`es wird ${Math.abs(b.dTemp).toFixed(0)} Grad ${b.dTemp < 0 ? "kälter" : "wärmer"}`);
  if (b.stufe === "niedrig") return "Morgen bleibt das Wetter ruhig, kein großer Umschwung. Eher kein Kopfschmerz-Wetter.";
  const tipp = "Trink genug, schlaf ausreichend und plane morgen lieber nichts zu Anstrengendes.";
  return `${b.stufe === "hoch" ? `Achtung, ${name()}: Morgen schlägt das Wetter stark um` : "Morgen ändert sich das Wetter spürbar"}${teile.length ? ` – ${teile.join(" und ")}` : ""}. Wetterfühlige merken das oft. ${tipp}`;
}
export async function wetterfuehlig() {
  const o = await meinOrt();
  const j = await holeJson(`https://api.open-meteo.com/v1/forecast?latitude=${o.lat}&longitude=${o.lon}&hourly=pressure_msl,temperature_2m&forecast_days=3&timezone=auto`);
  const b = bewerte(j?.hourly?.pressure_msl || [], j?.hourly?.temperature_2m || []);
  return { ...b, ort: o.name, satz: satz(b) };
}
export const R_FUEHLIG = /\b(wetterf(ü|ue)hlig\w*|kopfschmerz[- ]?(tag|wetter)|migr(ä|ae)ne[- ]?wetter|wird morgen ein kopfschmerz|luftdruck (morgen|f(ä|ae)llt|steigt)|wetterumschwung|kreislauf[- ]?wetter)\b/i;
export async function quickCommand(t) {
  if (!R_FUEHLIG.test(t)) return null;
  try { return { answer: (await wetterfuehlig()).satz, actions: [] }; }
  catch (e) { return { answer: `Die Wetterdaten erreiche ich gerade nicht (${e.message}).`, actions: [] }; }
}
