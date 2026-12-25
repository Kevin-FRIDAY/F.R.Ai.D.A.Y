// v13.9.0 (Teil 5) Ideen-Tresor: Friday-Wochenbericht. Rückblick auf die Woche aus Fridays eigenen Daten:
// Termine, erledigte Aufgaben, Gewohnheiten, Fokus, Tagebuch-Stimmung, Bücher, und was nächste Woche wichtig wird.
// Sonntags um 18 Uhr als Mitteilung aufs iPhone.
import * as store from "./store.js";
import { heuteKey, tageZwischen, listeText } from "./ideen-hilfe.js";

const sicher = async (fn) => { try { return await fn(); } catch { return null; } };
export async function bericht(jetzt = new Date()) {
  const h = heuteKey(jetzt);
  const inWoche = (k) => { const x = tageZwischen(String(k).slice(0, 10), h); return x >= 0 && x < 7; };
  const teile = [];
  const kal = await sicher(async () => { const K = await import("./kalender.js"); const r = await K.termine(-6, 7, { warten: 8000 }); return r.ok ? r.termine : null; });
  if (kal) teile.push(`${kal.length} Termine`);
  const aufgaben = store.getTasks().filter((x) => x.done && x.at && inWoche(new Date(x.doneAt || x.at).toISOString()));
  if (aufgaben.length) teile.push(`${aufgaben.length} erledigte Aufgaben`);
  const fokus = await sicher(async () => (await import("./fokus.js")).statistik(jetzt));
  if (fokus?.runden) teile.push(`${fokus.runden} Fokus-Runden (${Math.round(fokus.minuten / 6) / 10} Stunden)`);
  const gw = await sicher(async () => (await import("./gewohnheiten.js")).stand().liste);
  const gwText = gw?.length ? gw.map((g) => `${g.name} ${g.woche.filter(Boolean).length} von 7`).slice(0, 4) : [];
  const tb = await sicher(async () => (await import("./tagebuch.js")).kurve(7, jetzt));
  const buecher = store.load("leseliste", []).filter((b) => b.gelesen && inWoche(b.gelesen));
  const naechste = [];
  const kalN = await sicher(async () => { const K = await import("./kalender.js"); const r = await K.termine(1, 7, { warten: 8000 }); return r.ok ? r.termine : null; });
  if (kalN?.length) naechste.push(`${kalN.length} Termine, zuerst ${kalN[0].titel}`);
  const vertr = await sicher(async () => (await import("./vertraege.js")).bald(jetzt, 10));
  if (vertr?.length) naechste.push(`Kündigung ${vertr[0].name} bis ${vertr[0].letzter.split("-").reverse().join(".")}`);
  const reise = await sicher(async () => (await import("./reise.js")).naechste(jetzt));
  if (reise && tageZwischen(h, reise.tag) <= 14) naechste.push(`Reise nach ${reise.ziel} in ${tageZwischen(h, reise.tag)} Tagen`);
  const satz = [
    `Deine Woche: ${teile.length ? listeText(teile) : "Ich habe diese Woche wenig von dir mitbekommen"}.`,
    gwText.length ? `Gewohnheiten: ${listeText(gwText)}.` : "",
    tb ? `Stimmung laut Tagebuch: ${tb.wort}.` : "",
    buecher.length ? `Gelesen: ${listeText(buecher.map((b) => `„${b.titel}“`))}.` : "",
    naechste.length ? `Nächste Woche: ${listeText(naechste)}.` : "Für nächste Woche steht noch nichts Besonderes an.",
  ].filter(Boolean).join(" ");
  return { satz, teile, naechste };
}
export async function quickCommand(t) {
  if (!/\b(wie war (meine|die) woche|wochen ?-?(r(ü|ue)ckblick|bericht|bilanz)|meine woche (zusammengefasst|im r(ü|ue)ckblick)|was habe ich diese woche (geschafft|gemacht))\b/.test(t)) return null;
  return { answer: (await bericht()).satz, actions: [] };
}
export async function sonntag(jetzt = new Date()) {
  if (jetzt.getDay() !== 0) return { ok: true, text: "nur sonntags" };
  const b = await bericht(jetzt);
  await import("./notify.js").then((n) => n.notifyAll("📅 Dein Wochenbericht", b.satz)).catch(() => {});
  return { ok: true, text: "Wochenbericht geschickt" };
}
