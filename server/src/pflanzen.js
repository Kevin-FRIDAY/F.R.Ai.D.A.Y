// v13.7.0 (Teil 3) Ideen-Tresor: Pflanzen-Gießplan. „Neue Pflanze Monstera alle 7 Tage gießen“, „Monstera gegossen“,
// „Welche Pflanzen muss ich heute gießen?“. Draußen-Pflanzen (Balkon/Garten) zählen Regen von gestern als gegossen.
import * as store from "./store.js";
import { heuteKey, tageZwischen, listeText, holeJson, meinOrt } from "./ideen-hilfe.js";

const DATEI = "pflanzen";
const lade = () => store.load(DATEI, []);
const speichere = (l) => store.save(DATEI, l);
const gross = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const norm = (s) => String(s || "").toLowerCase().trim();

export function anlegen(name, tage, draussen = false, jetzt = new Date()) {
  const n = gross(String(name).trim().slice(0, 40));
  const l = lade().filter((p) => norm(p.name) !== norm(n));
  l.push({ name: n, tage, draussen, zuletzt: heuteKey(jetzt) });
  speichere(l);
  return `${n} ist im Gießplan: alle ${tage} Tage${draussen ? ", draußen (Regen zählt mit)" : ""}. Ich zähle ab heute.`;
}
export function gegossen(t, jetzt = new Date()) {
  const l = lade();
  const alle = /\balle\b/.test(t);
  const treffer = alle ? l : l.filter((p) => t.includes(norm(p.name)));
  if (!treffer.length) return l.length ? `Welche Pflanze? Ich kenne ${listeText(l.map((p) => p.name))}.` : "Du hast noch keine Pflanzen im Gießplan. Sag zum Beispiel „Neue Pflanze Monstera alle 7 Tage gießen“.";
  for (const p of treffer) p.zuletzt = heuteKey(jetzt);
  speichere(l);
  return `${listeText(treffer.map((p) => p.name))} abgehakt.`;
}
export function heuteDran(jetzt = new Date(), regenGestern = 0) {
  const h = heuteKey(jetzt);
  return lade().filter((p) => !(p.draussen && regenGestern >= 3)).filter((p) => tageZwischen(p.zuletzt, h) >= p.tage);
}
async function regenGestern() {
  try {
    const o = await meinOrt();
    const j = await holeJson(`https://api.open-meteo.com/v1/forecast?latitude=${o.lat}&longitude=${o.lon}&daily=precipitation_sum&past_days=1&forecast_days=1&timezone=auto`);
    return Number(j?.daily?.precipitation_sum?.[0]) || 0;
  } catch { return 0; }
}
export async function quickCommand(t) {
  if (!/\b(pflanze\w*|gie(ß|ss)\w*|gegossen|blumen|gie(ß|ss)plan)\b/.test(t)) return null;
  const neu = t.match(/\b(?:neue pflanze|pflanze)\s*:?\s+([a-zäöüß][\wäöüß -]{1,30}?)\s+(?:alle|jeden)\s+(\d+|zwei|drei|vier|f(ü|ue)nf|sieben|zehn|vierzehn)?\s*(tag|tage|tagen|woche|wochen)\b/);
  if (neu) {
    const z = { zwei: 2, drei: 3, vier: 4, fünf: 5, fuenf: 5, sieben: 7, zehn: 10, vierzehn: 14 }[neu[2]] || Number(neu[2]) || 1;
    const tage = /woche/.test(neu[4]) ? z * 7 : z;
    return { answer: anlegen(neu[1], tage, /\b(balkon|garten|drau(ß|ss)en|terrasse)\b/.test(t)), actions: [] };
  }
  if (/\bgegossen\b/.test(t)) return { answer: gegossen(t), actions: [] };
  if (/\b(welche|muss ich|was muss)\b.*\bgie(ß|ss)en\b|\bgie(ß|ss)plan\b/.test(t)) {
    if (!lade().length) return { answer: "Du hast noch keine Pflanzen im Gießplan. Sag zum Beispiel „Neue Pflanze Monstera alle 7 Tage gießen“.", actions: [] };
    const regen = lade().some((p) => p.draussen) ? await regenGestern() : 0;
    const d = heuteDran(new Date(), regen);
    return { answer: d.length ? `Heute gießen: ${listeText(d.map((p) => p.name))}.${regen >= 3 ? " Die draußen hat gestern der Regen gegossen." : ""}` : `Heute muss keine Pflanze gegossen werden.${regen >= 3 ? " Draußen hat es gestern genug geregnet." : ""}`, actions: [] };
  }
  return null;
}
export async function morgens(jetzt = new Date()) {
  if (!lade().length) return { ok: true, text: "keine Pflanzen" };
  const regen = lade().some((p) => p.draussen) ? await regenGestern() : 0;
  const d = heuteDran(jetzt, regen);
  if (d.length) await import("./notify.js").then((n) => n.notifyAll("🪴 Gießen", `Heute gießen: ${listeText(d.map((p) => p.name))}.`)).catch(() => {});
  return { ok: true, text: d.length ? `${d.length} Pflanze(n) gemeldet` : "nichts zu gießen" };
}
