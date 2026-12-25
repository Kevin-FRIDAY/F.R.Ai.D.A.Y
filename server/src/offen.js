// v13.5.0 Ideen-Tresor: „Was hat jetzt offen?“ – Öffnungszeiten aus OpenStreetMap (Overpass, kostenlos) in deiner Nähe.
import { holeJson, meinOrt, abstand, km, minutenText, name } from "./ideen-hilfe.js";
import { config } from "./config.js";

export const ARTEN = [
  { id: "apotheke", re: /apotheke/, tag: '["amenity"="pharmacy"]', wort: "Apotheke", mehr: "Apotheken" },
  { id: "baecker", re: /b(ä|ae)cker|b(ä|ae)ckerei|br(ö|oe)tchen/, tag: '["shop"="bakery"]', wort: "Bäcker", mehr: "Bäcker" },
  { id: "supermarkt", re: /supermarkt|einkaufen|lebensmittel|edeka|rewe|aldi|lidl|netto|penny|kaufland/, tag: '["shop"="supermarket"]', wort: "Supermarkt", mehr: "Supermärkte" },
  { id: "tankstelle", re: /tankstelle|tanken/, tag: '["amenity"="fuel"]', wort: "Tankstelle", mehr: "Tankstellen" },
  { id: "drogerie", re: /drogerie|dm\b|rossmann|müller|mueller/, tag: '["shop"="chemist"]', wort: "Drogerie", mehr: "Drogerien" },
  { id: "kiosk", re: /kiosk|sp(ä|ae)ti/, tag: '["shop"="kiosk"]', wort: "Kiosk", mehr: "Kioske" },
];
const TAGE = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

/** Ortszeit (Wochentag, Minuten seit Mitternacht) in Friday-Zeitzone. */
export function ortszeit(d = new Date()) {
  const f = new Intl.DateTimeFormat("en-GB", { timeZone: config.timezone || "Europe/Berlin", weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(d);
  const g = (t) => f.find((x) => x.type === t)?.value;
  return { tag: TAGE.indexOf(g("weekday").slice(0, 2)), min: (Number(g("hour")) % 24) * 60 + Number(g("minute")) };
}
function tageAus(sel) {
  const s = new Set();
  for (const teil of sel.split(",")) {
    const [a, b] = teil.trim().split("-").map((x) => TAGE.indexOf(x.trim().slice(0, 2)));
    if (a < 0) continue;
    if (b === undefined || b < 0) { s.add(a); continue; }
    for (let i = a; ; i = (i + 1) % 7) { s.add(i); if (i === b) break; }
  }
  return s;
}
/** Häufige opening_hours-Schreibweisen: „24/7“, „Mo-Fr 08:00-20:00; Sa 08:00-14:00“, „Mo-Sa 07:00-12:00,14:00-18:00“, „Su off“. */
export function zeitplan(oh = "") {
  const text = String(oh).trim();
  if (!text) return null;
  if (/^24\/7$/.test(text)) return { immer: true };
  const plan = Array.from({ length: 7 }, () => []);
  for (const regel of text.split(";")) {
    const r = regel.trim().replace(/\bPH\b[^;]*/g, "").trim();
    if (!r) continue;
    const m = r.match(/^((?:Mo|Tu|We|Th|Fr|Sa|Su)(?:[-,]\s*(?:Mo|Tu|We|Th|Fr|Sa|Su))*)?\s*(.*)$/);
    if (!m) continue;
    const tage = m[1] ? tageAus(m[1]) : new Set([0, 1, 2, 3, 4, 5, 6]);
    const rest = m[2].trim();
    if (/^(off|closed)$/i.test(rest)) { for (const t of tage) plan[t] = []; continue; }
    const spannen = [...rest.matchAll(/(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})/g)].map((x) => [Number(x[1]) * 60 + Number(x[2]), Number(x[3]) * 60 + Number(x[4])]);
    if (!spannen.length) continue;
    for (const t of tage) plan[t] = spannen;
  }
  return { plan };
}
/** Ist jetzt offen? → { offen, schliesstIn (Min.), oeffnetIn (Min.) } oder null, wenn unbekannt. */
export function istOffen(oh, jetzt = new Date()) {
  const z = zeitplan(oh);
  if (!z) return null;
  if (z.immer) return { offen: true, immer: true };
  const { tag, min } = ortszeit(jetzt);
  const heute = z.plan[tag] || [], gestern = z.plan[(tag + 6) % 7] || [];
  for (const [a, b] of gestern) if (b < a && min < b) return { offen: true, schliesstIn: b - min };
  for (const [a, b] of heute) {
    const ende = b <= a ? b + 1440 : b;
    if (min >= a && min < ende) return { offen: true, schliesstIn: ende - min };
  }
  for (let d = 0; d < 7; d++) {
    const spannen = z.plan[(tag + d) % 7] || [];
    const kandidat = spannen.map(([a]) => a + d * 1440 - min).filter((x) => x > 0).sort((x, y) => x - y)[0];
    if (kandidat !== undefined) return { offen: false, oeffnetIn: kandidat };
  }
  return { offen: false };
}

export async function suchen(art, { radius = 3000, jetzt = new Date() } = {}) {
  const o = await meinOrt();
  const q = `[out:json][timeout:20];(node${art.tag}(around:${radius},${o.lat},${o.lon});way${art.tag}(around:${radius},${o.lat},${o.lon}););out center 60;`;
  const j = await holeJson(`https://overpass-api.de/api/interpreter?data=${encodeURIComponent(q)}`, { ms: 25000 });
  return (j?.elements || []).map((e) => {
    const lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon;
    return { name: e.tags?.name || e.tags?.brand || art.wort, oh: e.tags?.opening_hours || "", m: abstand(o, { lat, lon }), lat, lon, status: istOffen(e.tags?.opening_hours, jetzt) };
  }).sort((a, b) => a.m - b.m);
}
export function antwortSatz(art, orte) {
  if (!orte.length) return `In deiner Nähe finde ich auf der Karte keine ${art.mehr}.`;
  const offen = orte.filter((x) => x.status?.offen).slice(0, 3);
  if (!offen.length) {
    const bald = orte.filter((x) => x.status && !x.status.offen && x.status.oeffnetIn).sort((a, b) => a.status.oeffnetIn - b.status.oeffnetIn)[0];
    const unbekannt = orte.filter((x) => !x.status).length;
    return `Gerade hat keine ${art.wort} in der Nähe offen, ${name()}.${bald ? ` Als Nächstes öffnet ${bald.name} (${km(bald.m)}) in ${minutenText(bald.status.oeffnetIn)}.` : ""}${unbekannt ? ` Bei ${unbekannt} kenne ich die Öffnungszeiten nicht.` : ""}`;
  }
  const teile = offen.map((x) => `${x.name}, ${km(x.m)}${x.status.immer ? ", rund um die Uhr" : x.status.schliesstIn <= 60 ? `, schließt in ${minutenText(x.status.schliesstIn)}` : ""}`);
  return `Jetzt offen: ${teile.join("; ")}.`;
}

export const R_OFFEN = /\b(hat (noch |jetzt |gerade |heute )?(offen|auf|ge(ö|oe)ffnet)|haben (noch |jetzt )?(offen|auf)|ist (noch |jetzt )?(offen|ge(ö|oe)ffnet)|(ö|oe)ffnungszeit\w*|wo kann ich (jetzt |noch )?(einkaufen|tanken))\b/i;
export async function quickCommand(t) {
  if (!R_OFFEN.test(t)) return null;
  const art = ARTEN.find((a) => a.re.test(t));
  if (!art) return null; // „hat die Werkstatt offen?“ u. ä. → nicht unser Thema
  try {
    const orte = await suchen(art);
    return { answer: antwortSatz(art, orte), actions: [] };
  } catch (e) {
    return { answer: `Die Öffnungszeiten aus OpenStreetMap erreiche ich gerade nicht (${e.message}).`, actions: [] };
  }
}
