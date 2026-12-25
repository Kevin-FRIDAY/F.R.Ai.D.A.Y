// v13.8.0 (Teil 4) Ideen-Tresor: Reise-Planer. „Ich fliege am 3. März nach Mallorca“ → Countdown, Packliste passend
// zum Wetter am Ziel (Open-Meteo, sobald die Reise in Vorhersage-Reichweite ist) und der Hinweis auf die Reisewarnungen.
import * as store from "./store.js";
import { holeJson, datumAus, heuteKey, tageZwischen, datumSchoen, listeText } from "./ideen-hilfe.js";

const DATEI = "reisen";
const lade = () => store.load(DATEI, []);
const BASIS = ["Ausweis oder Reisepass", "Handy und Ladekabel", "Geldbeutel und Karte", "Medikamente", "Zahnbürste und Kulturbeutel", "Unterwäsche und Socken", "Schlafsachen"];
const gross = (s) => s.split(" ").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");

export function packliste(wetter, { tage = 7, flug = false, ausland = true } = {}) {
  const l = [...BASIS];
  if (ausland) l.push("Krankenversicherungskarte (EHIC)", "Reiseadapter, wenn nötig");
  if (flug) l.push("Bordkarte", "Flüssigkeiten in den 1-Liter-Beutel");
  if (tage > 4) l.push("Waschmittel-Tüte für unterwegs");
  if (wetter) {
    if (wetter.max >= 25) l.push("Sonnencreme", "Sonnenbrille", "Badesachen", "Kopfbedeckung");
    if (wetter.min <= 5) l.push("Warme Jacke", "Mütze und Handschuhe");
    if (wetter.regen >= 40) l.push("Regenjacke oder Schirm");
  }
  return l;
}
async function ziel(name) {
  try {
    const g = await holeJson(`https://geocoding-api.open-meteo.com/v1/search?count=1&language=de&name=${encodeURIComponent(name)}`, { ms: 8000 });
    const p = g?.results?.[0];
    return p ? { name: p.name, land: p.country || "", lat: p.latitude, lon: p.longitude, landCode: p.country_code || "" } : { name: gross(name) };
  } catch { return { name: gross(name) }; }
}
async function wetterAm(z, tag) {
  if (!z.lat) return null;
  const rest = tageZwischen(heuteKey(), tag);
  if (rest < 0 || rest > 15) return null;
  try {
    const j = await holeJson(`https://api.open-meteo.com/v1/forecast?latitude=${z.lat}&longitude=${z.lon}&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&start_date=${tag}&end_date=${tag}&timezone=auto`, { ms: 8000 });
    return { max: j.daily.temperature_2m_max[0], min: j.daily.temperature_2m_min[0], regen: j.daily.precipitation_probability_max[0] };
  } catch { return null; }
}
export async function anlegen(zielName, tag, { flug = false, bis = null } = {}) {
  const z = await ziel(zielName);
  const r = { ziel: z.name || gross(zielName), land: z.land, landCode: z.landCode, lat: z.lat, lon: z.lon, tag, bis, flug };
  const l = lade().filter((x) => !(x.ziel === r.ziel && x.tag === tag));
  l.push(r); store.save(DATEI, l);
  return r;
}
export async function satz(r, jetzt = new Date()) {
  const rest = tageZwischen(heuteKey(jetzt), r.tag);
  const w = await wetterAm(r, r.tag);
  const dauer = r.bis ? Math.max(1, tageZwischen(r.tag, r.bis)) : 7;
  const p = packliste(w, { tage: dauer, flug: r.flug, ausland: Boolean(r.landCode && r.landCode !== "DE") });
  const wann = rest === 0 ? "heute" : rest === 1 ? "morgen" : `in ${rest} Tagen`;
  return `${r.ziel}${r.land ? ` (${r.land})` : ""} am ${datumSchoen(r.tag)}, also ${wann}.${w ? ` Vorhersage dort: ${Math.round(w.min)} bis ${Math.round(w.max)} Grad, Regenrisiko ${w.regen} Prozent.` : " Das Wetter dort sage ich dir, sobald es in der Vorhersage ist (2 Wochen vorher)."} Packliste: ${listeText(p)}.${r.landCode && r.landCode !== "DE" ? " Schau vorher noch beim Auswärtigen Amt nach Reisewarnungen." : ""}`;
}
export const naechste = (jetzt = new Date()) => lade().filter((r) => r.tag >= heuteKey(jetzt)).sort((a, b) => a.tag.localeCompare(b.tag))[0] || null;
export async function quickCommand(t) {
  const neu = t.match(/\b(?:ich|wir)\s+(fliege|fliegen|fahre|fahren|reise|reisen)\s+(.+?)\s+nach\s+([a-zäöüß][\wäöüß .-]{1,40}?)\s*$/) || t.match(/\b(?:ich|wir)\s+(fliege|fliegen|fahre|fahren|reise|reisen)\s+nach\s+([a-zäöüß][\wäöüß .-]{1,40}?)\s+(am .+|vom .+|im .+|in \d+ .+)$/);
  if (neu) {
    const [zielText, wannText] = /^nach/.test(t.slice(t.indexOf(neu[1]) + neu[1].length).trim()) ? [neu[2], neu[3]] : [neu[3], neu[2]];
    const d = datumAus(wannText);
    if (d) {
      const bis = (wannText.match(/\bbis\s+(.+)$/) || [])[1];
      const r = await anlegen(zielText.trim(), d.tag, { flug: /flieg/.test(neu[1]), bis: bis ? datumAus(bis)?.tag || null : null });
      return { answer: `Reise gemerkt. ${await satz(r)}`, actions: [] };
    }
  }
  if (/\b(packliste|wie lange noch bis|wann (geht|ist) (meine|die|unsere) reise|meine reise|unser urlaub|mein urlaub|countdown)\b/.test(t) && /\b(reise|urlaub|packliste|bis|countdown)\b/.test(t)) {
    const r = naechste();
    if (!r) return /packliste/.test(t) ? { answer: `Allgemeine Packliste: ${listeText(BASIS)}. Sag mir, wohin es geht, dann passe ich sie ans Wetter an.`, actions: [] } : null;
    return { answer: await satz(r), actions: [] };
  }
  return null;
}
