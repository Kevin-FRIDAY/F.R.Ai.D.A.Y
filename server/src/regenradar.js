// v13.5.0 Ideen-Tresor: „Regnet es gleich?“ – Viertelstunden-Vorhersage für die nächsten 2 Stunden (Open-Meteo, kostenlos).
import { holeJson, meinOrt, minutenText, uhr, name } from "./ideen-hilfe.js";

const SCHWELLE = 0.1; // mm je Viertelstunde: darunter zählt es als trocken

/** Reine Rechnung: zeiten = ISO-Zeiten, mm = Niederschlag je 15 Min. jetzt = Date. */
export function regenSatz(zeiten = [], mm = [], jetzt = new Date()) {
  const slots = zeiten.map((z, i) => ({ t: new Date(z), mm: Number(mm[i]) || 0 })).filter((s) => s.t.getTime() + 15 * 60_000 > jetzt.getTime()).slice(0, 8);
  if (!slots.length) return "Für die nächsten zwei Stunden habe ich gerade keine Regen-Vorhersage.";
  const nass = (s) => s.mm >= SCHWELLE;
  const inMin = (s) => Math.max(0, Math.round((s.t.getTime() - jetzt.getTime()) / 60_000));
  const summe = slots.reduce((a, s) => a + s.mm, 0);
  const staerke = (x) => (x >= 2 ? "kräftiger Regen" : x >= 0.5 ? "Regen" : "leichter Regen");
  if (nass(slots[0])) {
    const ende = slots.find((s) => !nass(s));
    const max = Math.max(...slots.filter(nass).map((s) => s.mm));
    if (!ende) return `Es regnet gerade (${staerke(max)}) und hört in den nächsten zwei Stunden nicht auf. Nimm einen Schirm mit, ${name()}.`;
    return `Es regnet gerade (${staerke(max)}). In etwa ${minutenText(inMin(ende))}, gegen ${uhr(ende.t)}, wird es trocken.`;
  }
  const start = slots.find(nass);
  if (!start) return "In den nächsten zwei Stunden bleibt es trocken.";
  const danach = slots.slice(slots.indexOf(start));
  const stopp = danach.find((s) => !nass(s));
  const max = Math.max(...danach.filter(nass).map((s) => s.mm));
  const m = inMin(start);
  return `${m <= 15 ? "Gleich" : `In etwa ${minutenText(m)}, gegen ${uhr(start.t)},`} kommt ${staerke(max)}${stopp ? ` und hört gegen ${uhr(stopp.t)} wieder auf` : ""}. Zusammen etwa ${summe.toFixed(1).replace(".", ",")} Millimeter.`;
}

export async function regenradar() {
  const o = await meinOrt();
  const j = await holeJson(`https://api.open-meteo.com/v1/forecast?latitude=${o.lat}&longitude=${o.lon}&minutely_15=precipitation&forecast_minutely_15=12&past_minutely_15=1&timezone=auto&timeformat=unixtime`);
  const zeiten = (j?.minutely_15?.time || []).map((s) => new Date(Number(s) * 1000).toISOString());
  return { ort: o.name, satz: regenSatz(zeiten, j?.minutely_15?.precipitation || []) };
}

export const R_REGEN = /\b(regnet es gleich|regnet es bald|gleich regen|regen gleich|kommt (gleich )?regen|regenradar|wann h(ö|oe)rt (der regen|es) auf( zu regnen)?|wann kommt der regen|regen in den n(ä|ae)chsten|h(ö|oe)rt der regen bald auf|bleibt es trocken)\b/i;
export async function quickCommand(t) {
  if (!R_REGEN.test(t)) return null;
  try {
    const r = await regenradar();
    return { answer: r.satz, actions: [] };
  } catch (e) {
    return { answer: `Die Regen-Vorhersage erreiche ich gerade nicht (${e.message}).`, actions: [] };
  }
}
