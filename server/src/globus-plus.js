// Globus Plus (v8.10.0) – neue Funktionen für den Weltgeschehen-Globus, alles per Sprache und ohne Claude:
//   • Zeitraffer: „Zeig mir die Erdbeben der letzten 7 Tage im Zeitraffer“ (auch Feuer, Unwetter/Stürme, Vulkane)
//   • Entfernung: „Wie weit ist es von Berlin nach Tokio?“ → Linie auf dem Globus, Kilometer, ungefähre Flugzeit
//   • Vergleich: „Vergleich Deutschland mit Japan“ → beide Länder nebeneinander (Einwohner, Fläche, Wetter, Uhrzeit)
//   • Ansicht: „Stadtlichter aus“, „Wolken an“, „Sterne aus“; Bildschirmschoner an/aus/starten
// Quellen: USGS (Erdbeben), NASA FIRMS + EONET (Feuer, Stürme, Vulkane), Weltbank (Einwohner, Fläche, Wirtschaft),
// Open-Meteo (Orte, Wetter, Uhrzeit). Alles öffentlich und ohne Schlüssel. Friday schätzt nur die Flugzeit (sagt das auch).
import { findeLand, einwohnerText } from "./laenderinfo.js";
import { COUNTRIES } from "./lagezentrum.js";

let holen = (url, opt) => fetch(url, opt);
/** Nur für Tests: Netzabrufe ersetzen. */
export function setzeFetch(f) { holen = f || ((url, opt) => fetch(url, opt)); cache.clear(); }

const UA = { "User-Agent": "Friday-Assistent/8 (privat)" };
const cache = new Map();
async function gemerkt(key, ms, fn) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ms) return hit.wert;
  const wert = await fn();
  cache.set(key, { at: Date.now(), wert });
  if (cache.size > 200) cache.delete(cache.keys().next().value);
  return wert;
}
async function json(url, frist = 15000) {
  const r = await holen(url, { headers: UA, signal: AbortSignal.timeout(frist) });
  if (!r.ok) throw new Error(`${new URL(url).hostname} antwortet mit ${r.status}`);
  return r.json();
}

const norm = (t) => String(t || "").toLowerCase().replace(/[„“"!?.,;:]/g, " ").replace(/\s+/g, " ").trim()
  .replace(/^(hey |hallo |ok |okay )?(friday|freitag) /, "").replace(/^(bitte |mal |sag mal |sag mir |kannst du mir sagen )+/, "").trim();
const z = (n, d = 0) => Number(n).toLocaleString("de-DE", { maximumFractionDigits: d });
const groß = (s) => String(s).replace(/(^|[\s-])(\p{Ll})/gu, (m, a, b) => a + b.toUpperCase());

// ====================================================================== Entfernung
const R_ERDE = 6371;
export function kmZwischen(a, b) {
  const r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 2 * R_ERDE * Math.asin(Math.min(1, Math.sqrt(h)));
}
// Grobe Flugzeit: Reisegeschwindigkeit ~830 km/h plus etwa 30 Minuten für Start, Steigflug und Landung.
export function flugzeitMin(km) { return Math.round((km / 830) * 60 + 30); }
export function dauerText(min) {
  if (min < 60) return `${min} Minuten`;
  let h = Math.floor(min / 60), m = Math.round((min % 60) / 15) * 15;
  if (m === 60) { h++; m = 0; }
  const hs = h === 1 ? "eine Stunde" : `${h} Stunden`;
  return m ? `${hs} und ${m} Minuten` : hs;
}
const kmRund = (km) => (km >= 1000 ? Math.round(km / 100) * 100 : km >= 100 ? Math.round(km / 10) * 10 : Math.round(km));

const ENTF = [
  /^wie (?:weit|viele kilometer|viel kilometer|lange fliegt man|lange fliege ich|lange dauert (?:ein|der) flug|weit fliegt man) (?:ist es |sind es |ist das |liegt |liegen )?(?:von |vom |zwischen )(.{2,40}?) (?:nach|bis|und|zum|zur|in die|in den) (.{2,40}?)(?: entfernt| weg| auseinander| luftlinie| mit dem flugzeug)?$/,
  /^(?:wie groß ist |zeig mir |zeige mir |berechne |nenn mir )?(?:die )?(?:entfernung|luftlinie|distanz|flugzeit|flugstrecke) (?:von |vom |zwischen )?(.{2,40}?) (?:nach|bis|und|zum|zur) (.{2,40}?)$/,
  /^(?:zeig mir |zeige mir )?(?:die )?(?:linie|strecke|flugroute) (?:von |vom |zwischen )(.{2,40}?) (?:nach|bis|und|zum|zur) (.{2,40}?)(?: auf dem globus)?$/,
];
const DEUTLICH = /\b(luftlinie|flug|flugzeit|flugzeug|fliegt|fliege|fliegen|flugstrecke|flugroute|globus|linie)\b/;

async function findeOrt(name) {
  const roh = String(name || "").replace(/^(?:der |die |das |den |dem )/, "").trim();
  const land = findeLand(roh);
  if (land) return { name: land.name, lat: land.lat, lon: land.lon, land: land.name, istLand: true };
  const j = await gemerkt(`geo:${roh}`, 7 * 864e5, () => json(`https://geocoding-api.open-meteo.com/v1/search?count=1&language=de&name=${encodeURIComponent(roh)}`, 9000));
  const t = j?.results?.[0];
  if (!t) return null;
  return { name: t.name, lat: t.latitude, lon: t.longitude, land: t.country || "", istLand: false };
}

async function entfernung(t) {
  let m = null;
  for (const re of ENTF) { m = t.match(re); if (m) break; }
  if (!m) return null;
  const deutlich = DEUTLICH.test(t);
  const [a, b] = await Promise.all([findeOrt(m[1]), findeOrt(m[2])]);
  if (!a || !b) {
    if (!deutlich) return null; // dann vielleicht eine Route (routen.js)
    const fehlt = !a ? m[1] : m[2];
    return { answer: `${groß(fehlt)} finde ich auf der Karte nicht. Sag den Ort bitte nochmal, gern mit Land dazu.`, actions: [] };
  }
  const km = kmZwischen(a, b);
  // Kurze Strecken ohne „Luftlinie/Flug“ sind eher eine Frage nach dem Weg mit Auto oder Bahn → routen.js.
  if (!deutlich && km < 800) return null;
  const min = flugzeitMin(km);
  const kurz = km < 250;
  const satz = [`Von ${a.name} nach ${b.name} sind es Luftlinie rund ${z(kmRund(km))} Kilometer.`];
  if (!kurz) satz.push(`Mit dem Flugzeug ohne Umsteigen dauert das grob geschätzt ${dauerText(min)}.`);
  if (km > 15000) satz.push("Das ist fast die andere Seite der Erde.");
  const enc = (s) => String(s).replace(/[|]/g, " ");
  return {
    answer: satz.join(" "),
    actions: ["weltgeschehen", `globus_linie:${a.lat.toFixed(4)}|${a.lon.toFixed(4)}|${enc(a.name)}|${b.lat.toFixed(4)}|${b.lon.toFixed(4)}|${enc(b.name)}|${Math.round(km)}|${kurz ? 0 : min}`],
  };
}

// ====================================================================== Vergleich
const VERGL = [
  /^(?:zeig mir |zeige mir )?(?:vergleich|vergleiche|vergleichen|vergleich mal|vergleiche mal)(?: mir)?(?: mal)? (?:das land |die länder )?(.{2,40}?) (?:mit|und|gegen|zu) (.{2,40}?)$/,
  /^(?:zeig mir |zeige mir )?(?:einen |den )?(?:vergleich|ländervergleich|laendervergleich) (?:von |zwischen )?(.{2,40}?) (?:mit|und|gegen|zu) (.{2,40}?)$/,
  /^(.{2,40}?) (?:gegen|vs|versus|im vergleich zu|im vergleich mit) (.{2,40}?)$/,
];
const WB = { einwohner: "SP.POP.TOTL", flaeche: "AG.SRF.TOTL.K2", bipKopf: "NY.GDP.PCAP.CD", lebenserwartung: "SP.DYN.LE00.IN" };
const WETTER = { 0: "klar", 1: "überwiegend klar", 2: "teils bewölkt", 3: "bedeckt", 45: "Nebel", 48: "Nebel", 51: "Nieselregen", 53: "Nieselregen", 55: "Nieselregen", 61: "leichter Regen", 63: "Regen", 65: "starker Regen", 66: "gefrierender Regen", 67: "gefrierender Regen", 71: "leichter Schnee", 73: "Schnee", 75: "starker Schnee", 77: "Schneegriesel", 80: "Regenschauer", 81: "Regenschauer", 82: "heftige Schauer", 85: "Schneeschauer", 86: "Schneeschauer", 95: "Gewitter", 96: "Gewitter mit Hagel", 99: "Gewitter mit Hagel" };

async function weltbank(cca2, ind) {
  try {
    const j = await gemerkt(`wb:${cca2}:${ind}`, 7 * 864e5, () => json(`https://api.worldbank.org/v2/country/${cca2}/indicator/${ind}?format=json&per_page=1&mrv=1`, 12000));
    const e = j?.[1]?.[0];
    return e && e.value != null ? { wert: Number(e.value), jahr: e.date } : null;
  } catch { return null; }
}
async function hauptstadtJetzt(land) {
  try {
    const geo = await findeOrt(land.cap ? `${land.cap}` : land.name);
    const ort = geo && !geo.istLand ? geo : { lat: land.lat, lon: land.lon, name: land.cap || land.name };
    const w = await gemerkt(`wetter:${ort.lat.toFixed(2)},${ort.lon.toFixed(2)}`, 20 * 60 * 1000, () => json(`https://api.open-meteo.com/v1/forecast?latitude=${ort.lat}&longitude=${ort.lon}&current=temperature_2m,weather_code,is_day,wind_speed_10m&timezone=auto`, 9000));
    return {
      ort: ort.name, lat: ort.lat, lon: ort.lon,
      grad: w?.current?.temperature_2m ?? null,
      wetter: WETTER[w?.current?.weather_code] || "",
      code: Number.isFinite(w?.current?.weather_code) ? w.current.weather_code : null,
      tag: w?.current?.is_day == null ? null : w.current.is_day === 1,
      wind: w?.current?.wind_speed_10m ?? null,
      utcOffsetMin: Number.isFinite(w?.utc_offset_seconds) ? Math.round(w.utc_offset_seconds / 60) : null,
    };
  } catch { return null; }
}
/** Puls fürs Länder-Infofeld im Lagezentrum (v10.10.0): Hauptstadt jetzt (Wetter, Ortszeit), Fläche, Lebenserwartung. */
export async function landPuls(land) {
  const [jetzt, flaeche, lebenserwartung] = await Promise.all([
    hauptstadtJetzt(land), land.cca2 ? weltbank(land.cca2, WB.flaeche) : null, land.cca2 ? weltbank(land.cca2, WB.lebenserwartung) : null,
  ]);
  return { jetzt, flaeche, lebenserwartung };
}
export async function landDaten(land) {
  const [einwohner, flaeche, bipKopf, lebenserwartung, jetzt] = await Promise.all([
    weltbank(land.cca2, WB.einwohner), weltbank(land.cca2, WB.flaeche), weltbank(land.cca2, WB.bipKopf), weltbank(land.cca2, WB.lebenserwartung), hauptstadtJetzt(land),
  ]);
  return {
    id: land.id, name: land.name, flagge: land.flag || "", cca2: land.cca2,
    flaggeBild: land.cca2 ? `https://flagcdn.com/w160/${land.cca2.toLowerCase()}.png` : "",
    hauptstadt: jetzt?.ort || land.cap || "", lat: land.lat, lon: land.lon,
    einwohner, flaeche, bipKopf, lebenserwartung, jetzt,
  };
}
const uhrzeit = (offMin) => {
  const d = new Date(Date.now() + offMin * 60000);
  return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
};
function verhaeltnis(a, b) {
  if (!a || !b) return "";
  const q = a / b;
  if (q > 0.9 && q < 1.1) return "etwa gleich";
  if (q >= 1.1) return q < 1.9 ? `etwa ${z(Math.round(q * 10) / 10, 1)}-mal` : `etwa ${z(Math.round(q))}-mal`;
  return "";
}
export function vergleichSatz(A, B) {
  const s = [`${A.name} gegen ${B.name}.`];
  const ea = A.einwohner?.wert, eb = B.einwohner?.wert;
  if (ea && eb) {
    const [g, k] = ea >= eb ? [A, B] : [B, A];
    const v = verhaeltnis(Math.max(ea, eb), Math.min(ea, eb));
    s.push(v === "etwa gleich"
      ? `Beide haben ungefähr gleich viele Einwohner, rund ${einwohnerText(ea)} und ${einwohnerText(eb)}.`
      : `${g.name} hat mit rund ${einwohnerText(g.einwohner.wert)} Menschen ${v} so viele Einwohner wie ${k.name} mit ${einwohnerText(k.einwohner.wert)}.`);
  }
  const fa = A.flaeche?.wert, fb = B.flaeche?.wert;
  if (fa && fb) {
    const [g, k] = fa >= fb ? [A, B] : [B, A];
    const v = verhaeltnis(Math.max(fa, fb), Math.min(fa, fb));
    s.push(v === "etwa gleich" ? "Von der Fläche her sind beide etwa gleich groß." : `${g.name} ist von der Fläche her ${v} so groß wie ${k.name}.`);
  }
  const ja = A.jetzt, jb = B.jetzt;
  if (ja?.utcOffsetMin != null && jb?.utcOffsetMin != null) {
    const diff = (jb.utcOffsetMin - ja.utcOffsetMin) / 60;
    const dt = diff === 0 ? "dieselbe Uhrzeit" : `${z(Math.abs(diff), 1)} ${Math.abs(diff) === 1 ? "Stunde" : "Stunden"} ${diff > 0 ? "später" : "früher"}`;
    s.push(diff === 0 ? `In ${ja.ort} und ${jb.ort} ist es gerade gleich spät, ${uhrzeit(jb.utcOffsetMin)} Uhr.` : `In ${jb.ort} ist es jetzt ${uhrzeit(jb.utcOffsetMin)} Uhr, ${dt} als in ${ja.ort}.`);
  }
  if (ja?.grad != null && jb?.grad != null) s.push(`Gerade hat es in ${ja.ort} ${z(Math.round(ja.grad))} Grad${ja.wetter ? ` und ist ${ja.wetter}` : ""}, in ${jb.ort} ${z(Math.round(jb.grad))} Grad${jb.wetter ? ` und ${jb.wetter}` : ""}.`.replace(/ und ist (Nebel|Gewitter|Regen|Schnee|Nieselregen|leichter Regen|starker Regen|Regenschauer|leichter Schnee|starker Schnee|Schneeschauer)/, " bei $1"));
  if (s.length === 1) s.push("Die Zahlen der Weltbank bekomme ich gerade nicht, aber ich zeige dir beide Länder auf dem Globus.");
  return s.join(" ");
}
async function vergleich(t) {
  for (const re of VERGL) {
    const m = t.match(re);
    if (!m) continue;
    const a = findeLand(m[1].replace(/^(?:das |die |den )/, "")), b = findeLand(m[2].replace(/^(?:das |die |den )/, ""));
    if (!a || !b) return null; // keine zwei Länder → andere Befehle (z. B. Aktien vergleichen)
    if (a.id === b.id) return { answer: `Das ist zweimal ${a.name}, Boss. Nenn mir bitte zwei verschiedene Länder.`, actions: [] };
    const [A, B] = await Promise.all([landDaten(a), landDaten(b)]);
    return { answer: vergleichSatz(A, B), actions: ["weltgeschehen", `globus_vergleich:${a.id}|${b.id}`] };
  }
  return null;
}

// ====================================================================== Zeitraffer
export const ZR_ARTEN = {
  erdbeben: { name: "Erdbeben", quelle: "USGS" },
  feuer: { name: "Brände", quelle: "NASA FIRMS" },
  stuerme: { name: "Stürme und Unwetter", quelle: "NASA EONET" },
  vulkane: { name: "Vulkanausbrüche", quelle: "NASA EONET" },
};
const ZR = /\b(zeitraffer|im zeitraffer|als zeitraffer|im schnelldurchlauf|abspielen|ablaufen|zeitreise)\b/;
const ZR_AUS = /^(?:zeitraffer|den zeitraffer)( beenden| aus| stopp| stoppen| weg)$|^(?:beende|stopp|stoppe|schließ|schliess|schließe)( den)? zeitraffer$/;
function zrArt(t) {
  if (/\b(erdbeben|beben)\b/.test(t)) return "erdbeben";
  if (/\b(feuer|brände|braende|brand|waldbrände|waldbraende|waldbrand)\b/.test(t)) return "feuer";
  if (/\b(vulkan|vulkane|vulkanausbr\w*)\b/.test(t)) return "vulkane";
  if (/\b(sturm|stürme|stuerme|unwetter|hurrikan\w*|taifun\w*|zyklon\w*|wirbelstürme|wirbelstuerme)\b/.test(t)) return "stuerme";
  return null;
}
const ZAHLWORT = { einem: 1, einer: 1, eine: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, fuenf: 5, sechs: 6, sieben: 7, zehn: 10, vierzehn: 14, zwanzig: 20, dreißig: 30, dreissig: 30 };
export function zrTage(t) {
  const m = t.match(/\b(?:letzten|vergangenen|seit) (\d+|[a-zäöüß]+) (tag|tage|tagen|woche|wochen|monat|monaten)\b/);
  if (m) {
    const n = /^\d+$/.test(m[1]) ? Number(m[1]) : ZAHLWORT[m[1]] || 1;
    const f = m[2].startsWith("woche") ? 7 : m[2].startsWith("monat") ? 30 : 1;
    return Math.max(1, Math.min(30, n * f));
  }
  if (/\b(letzte|vergangene|dieser|diese) woche\b/.test(t)) return 7;
  if (/\b(letzten|vergangenen|diesen) monat\b/.test(t)) return 30;
  if (/\b(heute|letzten 24 stunden)\b/.test(t)) return 1;
  return 7;
}

async function usgs(tage) {
  const feed = tage <= 7 ? "2.5_week" : "2.5_month";
  const j = await gemerkt(`usgs:${feed}`, 10 * 60 * 1000, () => json(`https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/${feed}.geojson`, 20000));
  const ab = Date.now() - tage * 864e5;
  return (j.features || [])
    .filter((f) => f.geometry?.coordinates?.length >= 2 && f.properties?.time >= ab)
    .map((f) => ({ lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], zeit: new Date(f.properties.time).toISOString(), staerke: f.properties.mag, titel: f.properties.place || "" }));
}
async function firms(tage) {
  const datei = tage <= 1 ? "24h" : "7d";
  const text = await gemerkt(`firms:${datei}`, 60 * 60 * 1000, async () => {
    const r = await holen(`https://firms.modaps.eosdis.nasa.gov/data/active_fire/modis-c6.1/csv/MODIS_C6_1_Global_${datei}.csv`, { headers: UA, signal: AbortSignal.timeout(45000) });
    if (!r.ok) throw new Error(`FIRMS antwortet mit ${r.status}`);
    return r.text();
  });
  const zeilen = text.split("\n");
  const kopf = zeilen.shift().split(",");
  const [iLa, iLo, iDa, iTi, iCo, iFr] = ["latitude", "longitude", "acq_date", "acq_time", "confidence", "frp"].map((n) => kopf.indexOf(n));
  // Viele Einzel-Brände liegen dicht beieinander: je halbes Grad und Tag zu einem Brandgebiet zusammenfassen.
  const zellen = new Map();
  const ab = Date.now() - tage * 864e5;
  for (const zl of zeilen) {
    const f = zl.split(",");
    const lat = Number(f[iLa]), lon = Number(f[iLo]), conf = Number(f[iCo]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || !(conf >= 60)) continue;
    const t = (f[iTi] || "0000").padStart(4, "0");
    const zeit = `${f[iDa]}T${t.slice(0, 2)}:${t.slice(2)}:00Z`;
    if (Date.parse(zeit) < ab) continue;
    const key = `${f[iDa]}|${Math.round(lat * 2)}|${Math.round(lon * 2)}`;
    const z0 = zellen.get(key);
    const frp = Number(f[iFr]) || 0;
    if (z0) { z0.n++; z0.frp += frp; if (zeit < z0.zeit) z0.zeit = zeit; }
    else zellen.set(key, { lat: Math.round(lat * 2) / 2, lon: Math.round(lon * 2) / 2, zeit, n: 1, frp });
  }
  return [...zellen.values()].sort((a, b) => b.frp - a.frp).slice(0, 2500)
    .map((c) => ({ lat: c.lat, lon: c.lon, zeit: c.zeit, staerke: Math.round(c.frp), titel: `${c.n} Brandherde` }));
}
const EONET_KAT = { stuerme: "severeStorms", vulkane: "volcanoes", feuer: "wildfires" };
async function eonet(art, tage) {
  const j = await gemerkt(`eonet:${art}:${tage}`, 30 * 60 * 1000, () => json(`https://eonet.gsfc.nasa.gov/api/v3/events?category=${EONET_KAT[art]}&days=${tage}&status=all&limit=400`, 20000));
  const ab = Date.now() - tage * 864e5;
  const out = [];
  for (const ev of j.events || []) {
    for (const g of ev.geometry || []) {
      if (g.type !== "Point" || !g.date || Date.parse(g.date) < ab) continue;
      const [lon, lat] = g.coordinates || [];
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      out.push({ lat, lon, zeit: new Date(g.date).toISOString(), staerke: g.magnitudeValue ?? null, titel: ev.title || "", spur: ev.id });
    }
  }
  return out;
}
export async function zeitrafferDaten(art, tage = 7) {
  if (!ZR_ARTEN[art]) throw new Error("Unbekannte Ebene");
  tage = Math.max(1, Math.min(30, Number(tage) || 7));
  let punkte;
  if (art === "erdbeben") punkte = await usgs(tage);
  else if (art === "feuer" && tage <= 7) punkte = await firms(tage).catch(() => eonet("feuer", tage));
  else punkte = await eonet(art, tage);
  punkte.sort((a, b) => (a.zeit < b.zeit ? -1 : a.zeit > b.zeit ? 1 : 0));
  return { art, name: ZR_ARTEN[art].name, quelle: ZR_ARTEN[art].quelle, tage, von: new Date(Date.now() - tage * 864e5).toISOString(), bis: new Date().toISOString(), punkte };
}
function zrSatz(d) {
  const n = d.punkte.length;
  const zeitraum = d.tage === 1 ? "der letzten 24 Stunden" : d.tage % 7 === 0 && d.tage <= 28 ? (d.tage === 7 ? "der letzten Woche" : `der letzten ${d.tage / 7} Wochen`) : `der letzten ${d.tage} Tage`;
  const imZeitraum = d.tage === 7 ? "In der letzten Woche" : d.tage === 1 ? "In den letzten 24 Stunden" : d.tage % 7 === 0 && d.tage <= 28 ? `In den letzten ${d.tage / 7} Wochen` : `In den letzten ${d.tage} Tagen`;
  if (!n) return `${imZeitraum} meldet ${d.quelle} keine ${d.name}. Da gibt es nichts abzuspielen.`;
  const teile = [`Ich spiele dir ${z(n)} ${d.art === "feuer" ? "Brandgebiete" : d.name} ${zeitraum} im Zeitraffer ab.`];
  if (d.art === "erdbeben") {
    const top = d.punkte.reduce((a, b) => ((b.staerke || 0) > (a.staerke || 0) ? b : a));
    teile.push(`Das stärkste hatte ${String(top.staerke).replace(".", ",")}${top.titel ? `, ${top.titel}` : ""}.`);
  } else if (d.art === "stuerme") {
    const namen = [...new Set(d.punkte.map((p) => p.titel).filter(Boolean))];
    if (namen.length) teile.push(`Dabei sind ${namen.length === 1 ? namen[0] : `${namen.slice(0, 3).join(", ")}${namen.length > 3 ? " und weitere" : ""}`}.`);
  }
  teile.push(`Quelle ist ${d.quelle}.`);
  return teile.join(" ");
}
async function zeitraffer(t) {
  if (ZR_AUS.test(t)) return { answer: "Zeitraffer beendet.", actions: ["zeitraffer:aus"] };
  if (!ZR.test(t)) return null;
  const art = zrArt(t);
  if (!art) return { answer: "Den Zeitraffer gibt es für Erdbeben, Brände, Stürme und Vulkane. Was soll ich abspielen?", actions: ["zuhoeren"] };
  const tage = zrTage(t);
  try {
    const d = await zeitrafferDaten(art, tage);
    return { answer: zrSatz(d), actions: d.punkte.length ? ["weltgeschehen", `zeitraffer:${art}|${d.tage}`] : [] };
  } catch (e) {
    return { answer: `Die Daten von ${ZR_ARTEN[art].quelle} bekomme ich gerade nicht (${e.message}).`, actions: [] };
  }
}

// ====================================================================== Ansicht + Bildschirmschoner
const AN = "(an|ein|einschalten|anmachen|zeigen|anzeigen|bitte an)";
const AUS = "(aus|ausschalten|ausmachen|weg|verstecken|ausblenden|bitte aus)";
const ANSICHT = [
  ["nacht", /\b(stadtlichter|nachtlichter|lichter der städte|lichter der staedte|nachtseite|tag ?und ?nacht|tag-nacht|nachtansicht)\b/, "die Nachtseite mit den Stadtlichtern"],
  ["wolken", /\b(wolken|wolkendecke|wolkenschicht)\b/, "die Wolken aus den neuesten NASA-Satellitenbildern"],
  ["sterne", /\b(sterne|sternenhimmel)\b/, "den Sternenhimmel"],
  ["relief", /\b(relief|meerestiefen?|wassertiefen?|tiefenstufen|gebirge plastisch)\b/, "das Relief und die Meerestiefen"],
];
function ansicht(t) {
  const an = new RegExp(`(^| )${AN}$`).test(t) || /^(zeig|zeige|mach|schalt|schalte|blend)( mir| uns)?( die| den| das)? .* an$/.test(t)
    // v13.3.0: „Zeig mir den Globus mit Relief“, „Zeig mir die Erde mit Wolken“
    || /^(zeig|zeige|mach|öffne|oeffne)( mir| uns)?( mal)? (den |die |das )?(globus|erde|weltkugel|weltgeschehen) mit (dem |den |der |die )?\S+( und \S+)?$/.test(t);
  const aus = new RegExp(`(^| )${AUS}$`).test(t) || /^(versteck|verstecke|blend|blende) /.test(t) && / aus$/.test(t);
  if (!an && !aus) return null;
  if (t.split(" ").length > 8) return null;
  for (const [id, re, name] of ANSICHT) {
    if (!re.test(t)) continue;
    // „Wolken“ ohne Globus-Bezug nur mit klarem Schalt-Wort (sonst sind es Wetterfragen)
    return { answer: aus ? `Okay, ich blende ${name} aus.` : `Okay, ich zeige ${name} auf dem Globus.`, actions: ["weltgeschehen", `globus_ansicht:${id}:${aus ? 0 : 1}`] };
  }
  return null;
}
const SCHONER = /\b(bildschirmschoner|bildschirm ?schoner|screensaver)\b/;
function schoner(t) {
  if (!SCHONER.test(t)) return null;
  const min = t.match(/\bnach (\d{1,2}|einer|fünf|fuenf|zehn|zwanzig|dreißig|dreissig) minuten?\b/);
  if (min) {
    const n = /^\d+$/.test(min[1]) ? Number(min[1]) : ZAHLWORT[min[1]] || 1;
    const m = Math.max(1, Math.min(60, n));
    return { answer: `Okay, der Bildschirmschoner startet ab jetzt nach ${m} ${m === 1 ? "Minute" : "Minuten"} ohne Bedienung.`, actions: [`schoner:min:${m}`] };
  }
  if (/\b(aus|ausschalten|ausmachen|deaktivier\w*|stopp\w*|beende\w*|nie)\b/.test(t)) return { answer: "Okay, der Bildschirmschoner ist aus.", actions: ["schoner:aus"] };
  if (/\b(start|starte|starten|zeig|zeige|jetzt|los)\b/.test(t)) return { answer: "Bildschirmschoner läuft. Tipp oder sag etwas, dann bin ich wieder da.", actions: ["schoner:start"] };
  if (/\b(an|ein|einschalten|anmachen|aktivier\w*)\b/.test(t)) return { answer: "Okay, der Bildschirmschoner ist an. Er startet, wenn du eine Weile nichts machst.", actions: ["schoner:an"] };
  return null;
}

// ====================================================================== Einstieg
/** Schnellbefehl ohne Claude. Gibt { answer, actions } oder null. */
export async function quickCommand(text) {
  const t = norm(text);
  if (!t || t.length > 140) return null;
  return schoner(t) || ansicht(t) || await zeitraffer(t) || await vergleich(t) || await entfernung(t);
}

/** Dashboard-Routen. */
export function globusPlusRouten(app, asyncRoute) {
  app.get("/api/globus/zeitraffer", asyncRoute(async (req, res) => {
    const art = String(req.query.art || "erdbeben");
    if (!ZR_ARTEN[art]) return res.status(400).json({ error: "Unbekannte Ebene" });
    res.json(await zeitrafferDaten(art, Number(req.query.tage) || 7));
  }));
  app.get("/api/globus/vergleich", asyncRoute(async (req, res) => {
    const a = findeLand(String(req.query.a || "")) || null;
    const b = findeLand(String(req.query.b || "")) || null;
    const nachId = (id) => (id ? findeLandNachId(String(id)) : null);
    const A = a || nachId(req.query.a), B = b || nachId(req.query.b);
    if (!A || !B) return res.status(404).json({ error: "Land nicht gefunden" });
    const [da, db] = await Promise.all([landDaten(A), landDaten(B)]);
    res.json({ a: da, b: db, satz: vergleichSatz(da, db) });
  }));
}
function findeLandNachId(id) { const k = id.padStart(3, "0"); return COUNTRIES.find((c) => c.id === k) || null; }

export const _intern = { norm, entfernung, vergleich, zeitraffer, ansicht, schoner, zrArt };
