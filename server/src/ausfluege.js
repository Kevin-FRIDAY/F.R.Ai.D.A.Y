// v13.8.0 (Teil 4) Ideen-Tresor: Ausflugs-Ideen fürs Wochenende. Wetter am Tag (Open-Meteo) plus Ziele aus OpenStreetMap
// in 30 km Umkreis (Seen, Burgen, Aussichtspunkte, Parks, Zoos, Museen, Schwimmbäder) mit grober Fahrzeit.
import { holeJson, meinOrt, abstand, listeText } from "./ideen-hilfe.js";

const DRAUSSEN = [["natural", "water", "See"], ["historic", "castle", "Burg"], ["tourism", "viewpoint", "Aussichtspunkt"], ["leisure", "park", "Park"], ["tourism", "zoo", "Zoo"], ["leisure", "playground", "Spielplatz"], ["tourism", "theme_park", "Freizeitpark"]];
const DRINNEN = [["tourism", "museum", "Museum"], ["leisure", "water_park", "Spaßbad"], ["leisure", "sports_centre", "Sporthalle"], ["amenity", "cinema", "Kino"], ["tourism", "aquarium", "Aquarium"]];
const TAGE = { sonntag: 0, montag: 1, dienstag: 2, mittwoch: 3, donnerstag: 4, freitag: 5, samstag: 6 };

export function tagAus(t, jetzt = new Date()) {
  if (/\bmorgen\b/.test(t)) return 1;
  if (/\bheute\b/.test(t)) return 0;
  const w = Object.keys(TAGE).find((k) => t.includes(k));
  const ziel = w !== undefined ? TAGE[w] : /wochenende/.test(t) ? 6 : null;
  if (ziel == null) return 0;
  return (ziel - jetzt.getDay() + 7) % 7;
}
export function fahrzeit(m) { const min = Math.round(((m * 1.35) / 1000 / 55) * 60) + 5; return min < 60 ? `${min} Min.` : `${Math.floor(min / 60)} Std. ${min % 60} Min.`; }
export function auswahl(orte, max = 5) {
  const out = [], arten = new Set();
  const kandidaten = orte.filter((x) => x.name && x.m > 800).sort((a, b) => a.m - b.m);
  for (const o of kandidaten) { if (arten.has(o.art) || out.some((x) => x.name === o.name)) continue; out.push(o); arten.add(o.art); if (out.length >= max) return out; }
  for (const o of kandidaten) { if (out.length >= max) break; if (!out.includes(o) && !out.some((x) => x.name === o.name)) out.push(o); } // auffüllen
  return out;
}
export async function ideen(plus = 0, jetzt = new Date()) {
  const o = await meinOrt();
  const d = new Date(jetzt.getTime() + plus * 864e5).toISOString().slice(0, 10);
  let w = null;
  try {
    const j = await holeJson(`https://api.open-meteo.com/v1/forecast?latitude=${o.lat}&longitude=${o.lon}&daily=temperature_2m_max,precipitation_probability_max,weather_code&start_date=${d}&end_date=${d}&timezone=auto`, { ms: 8000 });
    w = { max: j.daily.temperature_2m_max[0], regen: j.daily.precipitation_probability_max[0] };
  } catch { /* ohne Wetter weiter */ }
  const drinnen = w && (w.regen >= 60 || w.max < 3);
  const arten = drinnen ? DRINNEN : DRAUSSEN;
  const teile = arten.map(([k, v]) => `nwr["${k}"="${v}"]["name"](around:30000,${o.lat},${o.lon});`).join("");
  const j = await holeJson(`https://overpass-api.de/api/interpreter?data=${encodeURIComponent(`[out:json][timeout:25];(${teile});out center 120;`)}`, { ms: 30000 });
  const orte = (j?.elements || []).map((e) => {
    const lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon;
    const art = arten.find(([k, v]) => e.tags?.[k] === v)?.[2] || "Ziel";
    return { name: e.tags?.name, art, m: abstand(o, { lat, lon }), lat, lon };
  });
  return { wetter: w, drinnen, ziele: auswahl(orte) };
}
export function satz(r, tagText) {
  const w = r.wetter ? `${tagText} ${Math.round(r.wetter.max)} Grad, Regenrisiko ${r.wetter.regen} Prozent – ${r.drinnen ? "eher ein Tag für drinnen" : "gutes Ausflugswetter"}. ` : "";
  if (!r.ziele.length) return `${w}In der Nähe finde ich auf der Karte gerade keine passenden Ziele.`;
  return `${w}Ideen: ${listeText(r.ziele.map((z) => `${z.name} (${z.art}, ${fahrzeit(z.m)})`))}.`;
}
export const R_AUSFLUG = /\b(ausflug\w*|was (k(ö|oe)nnen|koennen|sollen|k(ö|oe)nnten) wir (am|heute|morgen|diese[mn]?|n(ä|ae)chste[mn]?)? ?(\w+ )?(machen|unternehmen)|wohin (am|zum) wochenende|was unternehmen wir)\b/;
export async function quickCommand(t) {
  if (!R_AUSFLUG.test(t)) return null;
  const plus = tagAus(t);
  const tagText = plus === 0 ? "Heute" : plus === 1 ? "Morgen" : `Am ${Object.keys(TAGE).find((k) => TAGE[k] === new Date(Date.now() + plus * 864e5).getDay()).replace(/^./, (c) => c.toUpperCase())}`;
  try { return { answer: satz(await ideen(plus), tagText), actions: [] }; }
  catch (e) { return { answer: `Ausflugsziele aus OpenStreetMap erreiche ich gerade nicht (${e.message}).`, actions: [] }; }
}
