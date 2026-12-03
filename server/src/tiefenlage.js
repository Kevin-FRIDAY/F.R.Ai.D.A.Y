// Tiefen-Lage (v3.3.0, Kevins Wunsch: „nicht nur die Standard-Nachrichten, sondern das, was schwer zu finden ist,
// was nicht jeder sofort liest“). Für ein Land sammelt Friday Infos aus öffentlichen Quellen, die kaum jemand liest:
//   1. Auswärtiges Amt: der Abschnitt „Aktuelles“ und „Kriminalität“ aus den Reise- und Sicherheitshinweisen
//   2. Lokalpresse aus dem Land selbst (GDELT, nur Krisen-Themen: Proteste, Korruption, Katastrophen, Anschläge …)
//   3. Erdbeben der letzten 48 Stunden (USGS) und laufende Katastrophen-Meldungen (GDACS, UN/EU)
// Alles öffentlich und ohne Schlüssel. Keine Personen, keine fremden Kameras, nichts Nicht-Öffentliches.
import { getQuakes, getAlarm, queueGdelt } from "./lagezentrum.js";
import { reisewarnungFuer, stabilitaetFuer } from "./lageplus.js";

const UA = { "User-Agent": "F.R.Ai.D.A.Y/1.0 (privater Assistent)" };
const CACHE_MS = 20 * 60 * 1000;
const cache = new Map(); // Land-id -> { at, data }

// Große Medien, die jeder sowieso liest – die blendet Friday bei der Lokalpresse aus.
const GROSSE_MEDIEN = /(^|\.)(cnn|bbc|reuters|apnews|nytimes|washingtonpost|foxnews|nbcnews|cbsnews|abcnews|usatoday|theguardian|bloomberg|wsj|forbes|yahoo|msn|aol|cnbc|politico|npr|dailymail|independent|telegraph|spiegel|zeit|faz|sueddeutsche|bild|welt|tagesschau|n-tv|focus|stern|aljazeera|france24|dw|euronews|nypost|huffpost|businessinsider|newsweek|time|axios|thehill)\./i;
// Themen, die nach Krise klingen (Sport, Promis und Spiele bleiben draußen).
const THEMEN = "(theme:PROTEST OR theme:CORRUPTION OR theme:NATURAL_DISASTER OR theme:TERROR OR theme:ARMEDCONFLICT OR theme:CYBER_ATTACK OR theme:EPIDEMIC OR theme:CRISISLEX_CRISISLEXREC OR theme:SECURITY_SERVICES)";
// GDELT kennt Länder unter englischen Namen ohne Leerzeichen; ein paar heißen dort anders.
const GDELT_NAME = { "792": "turkey", "203": "czechrepublic", "384": "ivorycoast", "840": "unitedstates", "826": "unitedkingdom", "643": "russia", "410": "southkorea", "408": "northkorea", "180": "democraticrepublicofthecongo" };
const SPRACHE = { English: "Englisch", German: "Deutsch", French: "Französisch", Spanish: "Spanisch", Portuguese: "Portugiesisch", Italian: "Italienisch", Russian: "Russisch", Ukrainian: "Ukrainisch", Turkish: "Türkisch", Arabic: "Arabisch", Chinese: "Chinesisch", Japanese: "Japanisch", Korean: "Koreanisch", Polish: "Polnisch", Dutch: "Niederländisch", Hebrew: "Hebräisch", Persian: "Persisch" };
const US_STAATEN = /, (AK|AL|AR|AZ|CA|CO|CT|DE|FL|GA|HI|IA|ID|IL|IN|KS|KY|LA|MA|MD|ME|MI|MN|MO|MS|MT|NC|ND|NE|NH|NJ|NM|NV|NY|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VA|VT|WA|WI|WV|WY)$|Alaska|Hawaii|California|Puerto Rico|Nevada|Oklahoma|Texas|Montana|Idaho|Wyoming|Washington|Oregon/;

const ohneHtml = (s) => String(s || "")
  .replace(/<br\s*\/?>/gi, " ").replace(/<\/(p|li|div|h\d)>/gi, ". ").replace(/<[^>]+>/g, " ")
  .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&[a-z]+;/g, " ")
  .replace(/\s+([.,;:])/g, "$1").replace(/\.(\s*\.)+/g, ".").replace(/\s+/g, " ").trim();

/** Ersten Sätze eines Abschnitts aus dem AA-Text holen („Aktuelles“, „Kriminalität“ …). */
export function abschnitt(html, titel, saetze = 2) {
  const s = String(html || "");
  const re = new RegExp(`<h[1-4][^>]*>(?:<[^>]+>)*\\s*${titel}[^<]*(?:<\\/[^>]+>)*<\\/h[1-4]>`, "i");
  const m = s.match(re);
  if (!m) return "";
  const rest = s.slice(m.index + m[0].length);
  const ende = rest.search(/<h[1-2][^>]*>/i);
  const text = ohneHtml(ende > 0 ? rest.slice(0, ende) : rest.slice(0, 4000))
    .replace(/^(Kampfhandlungen|Terrorismus|Innenpolitische Lage)\s+/, "");
  // Satzende: Punkt (nicht nach einer Zahl wie „30.“), dann Großbuchstabe.
  const teile = text.split(/(?<=[^\d\s][.!?])\s+(?=[A-ZÄÖÜ„"])/).filter(Boolean);
  return teile.slice(0, saetze).map((x) => x.trim()).join(" ").slice(0, 600);
}

async function hol(url, ms, art = "json") {
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(ms) });
  if (!r.ok) throw new Error(`${new URL(url).host} ${r.status}`);
  return art === "text" ? r.text() : r.json();
}

async function auswaertigesAmt(country) {
  const r = await reisewarnungFuer(country).catch(() => null);
  if (!r) return null;
  let aktuelles = "", kriminalitaet = "";
  if (r.nr) {
    try {
      const d = await hol(`https://www.auswaertiges-amt.de/opendata/travelwarning/${encodeURIComponent(r.nr)}`, 12000);
      const v = Object.values(d.response || {}).find((x) => x && typeof x === "object" && x.content);
      if (v) {
        aktuelles = abschnitt(v.content, "Aktuelles", 2);
        kriminalitaet = abschnitt(v.content, "Kriminalität", 1);
      }
    } catch { /* nur die Stufe zeigen */ }
  }
  return {
    stufe: r.stufe, text: r.text, stand: r.stand, aktuelles, kriminalitaet,
    link: "https://www.auswaertiges-amt.de/de/ReiseUndSicherheit/10.2.8Reisewarnungen", quelle: "Auswärtiges Amt",
  };
}

export function lokalFilter(artikel) {
  const gesehen = new Set();
  const out = [];
  for (const a of artikel || []) {
    const dom = String(a.domain || "").toLowerCase();
    if (!dom || GROSSE_MEDIEN.test(dom) || GROSSE_MEDIEN.test("." + dom)) continue;
    const titel = String(a.title || "").replace(/\s+([,.:;!?])/g, "$1").replace(/\s+-\s+[^-]{2,50}$/, "").replace(/(\w) - (\w)/g, "$1-$2").replace(/\s+/g, " ").trim();
    if (titel.length < 20) continue;
    const key = titel.toLowerCase().slice(0, 40);
    if (gesehen.has(key)) continue;
    gesehen.add(key);
    out.push({ titel: titel.slice(0, 180), quelle: dom.replace(/^www\./, ""), url: String(a.url || ""), sprache: SPRACHE[a.language] || a.language || "", zeit: a.seendate || "" });
    if (out.length >= 8) break;
  }
  return out;
}

async function lokalpresse(country) {
  const name = GDELT_NAME[country.id] || String(country.en || country.name).toLowerCase().replace(/[^a-z]/g, "");
  const q = encodeURIComponent(`sourcecountry:${name} ${THEMEN}`);
  const url = `https://api.gdeltproject.org/api/v2/doc/doc?query=${q}&mode=artlist&format=json&maxrecords=40&sort=datedesc&timespan=3d`;
  return queueGdelt(async () => {
    const text = await hol(url, 15000, "text");
    let d; try { d = JSON.parse(text); } catch { return []; } // GDELT antwortet bei zu vielen Anfragen mit Text
    return lokalFilter(d.articles);
  });
}

export function bebenImLand(country, liste) {
  const en = String(country.en || "");
  return (liste || []).filter((q) => {
    const ort = String(q.ort || "");
    if (country.id === "840") return US_STAATEN.test(ort);
    return (en && ort.endsWith(en)) || ort.endsWith(country.name);
  }).slice(0, 5);
}

const mitFrist = (p, ms, wert) => Promise.race([Promise.resolve(p).catch(() => wert), new Promise((r) => setTimeout(() => r(wert), ms))]);

/** Alles zusammen. Wartet höchstens `frist` ms – was bis dahin fehlt, bleibt leer. */
export async function getTiefenlage(country, { frist = 9000 } = {}) {
  const c = cache.get(country.id);
  if (c && Date.now() - c.at < CACHE_MS) return c.data;
  const [aa, lokal, beben, alarm, stabil] = await Promise.all([
    mitFrist(auswaertigesAmt(country), frist, null),
    mitFrist(lokalpresse(country), frist, []),
    mitFrist(getQuakes().then((l) => bebenImLand(country, l)), frist, []),
    mitFrist(getAlarm(), frist, null),
    mitFrist(stabilitaetFuer(country), frist, null),
  ]);
  const enName = String(country.en || "");
  const katastrophen = (alarm?.ereignisse || []).filter((e) => String(e.laender || "").includes(country.name) || (enName && String(e.beschreibung || "").includes(enName)))
    .map((e) => ({ titel: e.titel, name: e.name || "", stufe: e.stufe, bericht: e.bericht }));
  const data = {
    land: { id: country.id, name: country.name, flag: country.flag || "", lat: country.lat, lon: country.lon },
    aa, lokal: lokal || [], beben: beben || [], katastrophen,
    stabilitaet: stabil ? { wert: stabil.wert, stufe: stabil.stufe } : null,
    quellen: ["Auswärtiges Amt (OpenData)", "GDELT (Lokalpresse)", "USGS", "GDACS (UN/EU)"],
    stand: new Date().toISOString(),
  };
  // Nur speichern, wenn wirklich etwas da ist (sonst beim nächsten Mal neu versuchen).
  if (aa || data.lokal.length || data.beben.length) cache.set(country.id, { at: Date.now(), data });
  return data;
}

const AA_SATZ = {
  warnung: "Das Auswärtige Amt warnt vor Reisen dorthin.",
  teilwarnung: "Für Teile des Landes gibt es eine Reisewarnung.",
  hinweis: "Das Auswärtige Amt hat einen besonderen Sicherheitshinweis.",
  teilhinweis: "Für einzelne Gegenden gibt es einen Sicherheitshinweis.",
  keine: "Keine Reisewarnung vom Auswärtigen Amt.",
};

/** Kurzer Sprechtext: das, was nicht in jeder Schlagzeile steht. */
export function sprechText(t) {
  if (!t) return "";
  const teile = [];
  if (t.aa) {
    teile.push(AA_SATZ[t.aa.stufe] || "");
    if (t.aa.aktuelles && !/^Vor Reisen .* wird gewarnt\.?$/.test(t.aa.aktuelles)) teile.push(`Aus den Hinweisen des Auswärtigen Amts, die kaum einer liest: ${t.aa.aktuelles}`);
  }
  if (t.katastrophen?.length) teile.push(`Laufende Katastrophen-Meldung: ${t.katastrophen.map((k) => `${k.titel.toLowerCase()} ${k.name}`.trim()).join(", ")}.`);
  if (t.beben?.length) {
    const b = t.beben[0];
    teile.push(t.beben.length === 1 ? `Ein Erdbeben der Stärke ${String(b.staerke).replace(".", ",")} in den letzten zwei Tagen.` : `${t.beben.length} Erdbeben in den letzten zwei Tagen, das stärkste mit ${String(b.staerke).replace(".", ",")}.`);
  }
  const lesbar = (t.lokal || []).filter((l) => l.sprache === "Deutsch" || l.sprache === "Englisch").slice(0, 2);
  if (lesbar.length) teile.push(`Aus der Lokalpresse: ${lesbar.map((l) => l.titel.replace(/[.!?]+$/, "")).join(". ")}.`);
  else if (t.lokal?.length) teile.push(`Ich habe ${t.lokal.length} Meldungen aus der Lokalpresse, die stehen rechts im Fenster.`);
  return teile.filter(Boolean).join(" ");
}
