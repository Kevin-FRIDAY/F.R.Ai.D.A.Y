// v13.8.0 (Teil 4) Ideen-Tresor: Wochen-Essensplan. 7 Gerichte – zuerst, was den Kühlschrank-Vorrat verwertet,
// dann Abwechslung aus dem Rezeptbuch. Fehlende Zutaten kommen auf die Einkaufsliste.
import * as store from "./store.js";
import * as K from "./kuehlschrank.js";
import { heuteKey, listeText } from "./ideen-hilfe.js";

const DATEI = "essensplan";
const TAGE = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
const lade = () => store.load(DATEI, { plan: [] });

export function planen(jetzt = new Date(), { zufall = Math.random } = {}) {
  const genutzt = new Set();
  const vorschlag = K.rezepte({ limit: 7 }).map((r) => ({ name: r.name, icon: r.icon, minuten: r.minuten, fehlt: r.fehlt }));
  for (const r of vorschlag) genutzt.add(r.name);
  const rest = K.REZEPTE.filter((r) => !genutzt.has(r.name)).map((r) => ({ r, s: zufall() })).sort((a, b) => a.s - b.s).map(({ r }) => r);
  const haben = new Set(K.vorrat().map((x) => x.key));
  const BASIS = new Set(["salz", "pfeffer", "oel", "mehl", "zucker", "wasser"]);
  while (vorschlag.length < 7 && rest.length) {
    const r = rest.shift();
    vorschlag.push({ name: r.name, icon: r.icon, minuten: r.minuten, fehlt: r.zutaten.filter((z) => !haben.has(z) && !BASIS.has(z)).map(K.zutatName) });
  }
  const plan = vorschlag.slice(0, 7).map((r, i) => { const d = new Date(jetzt.getTime() + i * 864e5); return { tag: heuteKey(d), wochentag: TAGE[d.getDay()], ...r }; });
  const fehlt = [...new Set(plan.flatMap((p) => p.fehlt || []))];
  const neu = K.aufEinkaufsliste(fehlt);
  store.save(DATEI, { plan, erstellt: jetzt.toISOString() });
  return { plan, neu };
}
export function heute(jetzt = new Date(), plus = 0) {
  const k = heuteKey(new Date(jetzt.getTime() + plus * 864e5));
  return lade().plan.find((p) => p.tag === k) || null;
}
export async function quickCommand(t) {
  if (/\b(plan|planen|plane|mach)\w*\b.*\b(essen|essensplan|speiseplan|gerichte|mahlzeiten)\b|\bessensplan\b.*\b(neu|machen|erstellen)\b|\bwochen ?-?(essens|speise)plan\b/.test(t) && !/\b(zeig|was steht)\b/.test(t)) {
    const r = planen();
    return { answer: `Essensplan für 7 Tage: ${r.plan.map((p) => `${p.wochentag} ${p.name}`).join(", ")}.${r.neu.length ? ` Auf die Einkaufsliste: ${listeText(r.neu)}.` : " Alles Nötige ist schon da oder auf der Liste."}`, actions: [] };
  }
  const frage = t.match(/\bwas (?:essen|kochen|gibt es|gibts) (?:wir |ich )?(heute|morgen)\b|\b(?:zeig|was steht (?:auf|im)) (?:den |dem )?(?:essensplan|speiseplan)\b/);
  if (!frage) return null;
  if (!lade().plan.length) return null; // ohne Plan antwortet der Kühlschrank
  if (/essensplan|speiseplan/.test(t)) return { answer: `Essensplan: ${lade().plan.filter((p) => p.tag >= heuteKey()).map((p) => `${p.wochentag} ${p.name}`).join(", ") || "abgelaufen – sag „Plan das Essen für diese Woche“"}.`, actions: [] };
  const p = heute(new Date(), frage[1] === "morgen" ? 1 : 0);
  return p ? { answer: `${frage[1] === "morgen" ? "Morgen" : "Heute"} gibt es ${p.name} ${p.icon || ""}, etwa ${p.minuten} Minuten. Sag „Koch mit mir ${p.name}“, dann lese ich dir die Schritte vor.`.replace(/\s+,/, ","), actions: [] } : null;
}
