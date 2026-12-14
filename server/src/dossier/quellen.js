// Orts-Dossier (v4.10.0): Quellen-Adapter. Jeder Adapter holt NUR öffentliche Daten und gibt jede Angabe mit
// Quelle + Abrufzeit (+ Datenstand, wenn die Quelle einen nennt) zurück. Nichts wird geschätzt oder ergänzt.
import { hole, overpass } from "./netz.js";
import { WD_FELDER, PERSONEN_EIGENSCHAFTEN, VERBOTEN_WD, TABU_TAGS } from "./typen.js";
import { linienLaenge, flaeche, punktInFlaeche, abstand, kurs } from "./geo.js";

export const QUELLEN_INFO = {
  nominatim: { name: "OpenStreetMap Nominatim", url: "https://nominatim.openstreetmap.org", lizenz: "ODbL 1.0 · © OpenStreetMap-Mitwirkende" },
  osm: { name: "OpenStreetMap (Overpass API)", url: "https://www.openstreetmap.org/copyright", lizenz: "ODbL 1.0 · © OpenStreetMap-Mitwirkende" },
  wikidata: { name: "Wikidata", url: "https://www.wikidata.org", lizenz: "CC0 1.0" },
  wikipedia: { name: "Wikipedia", url: "https://de.wikipedia.org", lizenz: "CC BY-SA 4.0" },
  ourairports: { name: "OurAirports", url: "https://ourairports.com/data/", lizenz: "Gemeinfrei (Public Domain)" },
  commons: { name: "Wikimedia Commons", url: "https://commons.wikimedia.org", lizenz: "je Bild angegeben" },
  usgs: { name: "USGS Earthquake Hazards", url: "https://earthquake.usgs.gov", lizenz: "Gemeinfrei (US-Regierung)" },
  openmeteo: { name: "Open-Meteo", url: "https://open-meteo.com", lizenz: "CC BY 4.0" },
  friday: { name: "Friday (eigene Berechnung auf dem Mac)", url: "", lizenz: "aus den genannten Quellen berechnet" },
};

const angabe = (feld, label, wert, quelle, zeit, extra = {}) => ({ feld, label, wert: String(wert), quelle, zeit, ...extra });
const ft2m = (ft) => Math.round(Number(ft) * 0.3048 * 10) / 10;
const DAY = 24 * 3600e3;

// ---------------------------------------------------------------- Nominatim
const NOM = "https://nominatim.openstreetmap.org";
export async function nominatimSuche(text, { limit = 6 } = {}) {
  const url = `${NOM}/search?format=jsonv2&limit=${limit}&extratags=1&namedetails=1&addressdetails=1&accept-language=de&q=${encodeURIComponent(text)}`;
  const r = await hole(url, { maxAlterMs: 7 * DAY });
  return { treffer: Array.isArray(r.daten) ? r.daten : [], zeit: r.zeit };
}
// v6.7.0: Photon (komoot, ebenfalls OpenStreetMap-Daten) verzeiht Tipp- und Hörfehler besser als Nominatim.
// Ergebnis im Nominatim-Format, damit der Rest (Details, Fläche, Typ) gleich bleibt.
export async function photonSuche(text, { limit = 5 } = {}) {
  const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(text)}&limit=${limit}&lang=de`;
  const r = await hole(url, { maxAlterMs: 7 * DAY, timeout: 10000 });
  const typ = { N: "node", W: "way", R: "relation" };
  const treffer = (r.daten?.features || []).filter((f) => Array.isArray(f?.geometry?.coordinates)).map((f) => {
    const p = f.properties || {};
    return {
      lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], name: p.name || text,
      osm_type: typ[p.osm_type] || null, osm_id: p.osm_id || null, category: p.osm_key || "", type: p.osm_value || "",
      importance: ["city", "town", "country", "state"].includes(p.osm_value) ? 0.6 : ["village", "suburb", "county"].includes(p.osm_value) ? 0.4 : 0.2,
      extratags: {}, namedetails: { name: p.name }, address: { country: p.country, state: p.state, city: p.city }, quelle: "photon",
    };
  });
  return { treffer, zeit: r.zeit };
}
export async function nominatimDetails(osmTyp, osmId) {
  const k = { node: "N", way: "W", relation: "R" }[osmTyp] || String(osmTyp).charAt(0).toUpperCase();
  const url = `${NOM}/lookup?format=jsonv2&osm_ids=${k}${Number(osmId)}&extratags=1&namedetails=1&addressdetails=1&polygon_geojson=1&polygon_threshold=0.0003&accept-language=de`;
  const r = await hole(url, { maxAlterMs: 7 * DAY, timeout: 20000 });
  return { treffer: (Array.isArray(r.daten) && r.daten[0]) || null, zeit: r.zeit };
}
export async function nominatimRueckwaerts(lat, lon) {
  const url = `${NOM}/reverse?format=jsonv2&zoom=14&addressdetails=1&accept-language=de&lat=${lat}&lon=${lon}`;
  const r = await hole(url, { maxAlterMs: 30 * DAY });
  return { treffer: r.daten || null, zeit: r.zeit };
}

// ---------------------------------------------------------------- Wikidata
const WD = "https://www.wikidata.org";
export async function wikidataSuche(text, { sprache = "de", limit = 6 } = {}) {
  const url = `${WD}/w/api.php?action=wbsearchentities&format=json&type=item&uselang=de&language=${sprache}&limit=${limit}&search=${encodeURIComponent(text)}`;
  const r = await hole(url, { maxAlterMs: 7 * DAY });
  return { treffer: r.daten?.search || [], zeit: r.zeit };
}
export async function wikidataEntitaet(qid) {
  if (!/^Q\d+$/.test(String(qid))) throw new Error("Ungültige Wikidata-ID");
  const r = await hole(`${WD}/wiki/Special:EntityData/${qid}.json`, { maxAlterMs: DAY, timeout: 20000 });
  const e = r.daten?.entities?.[qid] || Object.values(r.daten?.entities || {})[0];
  if (!e) throw new Error("Wikidata-Eintrag fehlt");
  return { e, zeit: r.zeit };
}
export async function wikidataLabels(ids = []) {
  const out = {};
  const liste = [...new Set(ids.filter((x) => /^Q\d+$/.test(x)))];
  for (let i = 0; i < liste.length; i += 50) {
    const teil = liste.slice(i, i + 50);
    try {
      const r = await hole(`${WD}/w/api.php?action=wbgetentities&format=json&props=labels&languages=de|en&ids=${teil.join("|")}`, { maxAlterMs: 30 * DAY });
      for (const [id, e] of Object.entries(r.daten?.entities || {})) out[id] = e.labels?.de?.value || e.labels?.en?.value || id;
    } catch { /* Label fehlt → ID zeigen */ }
  }
  return out;
}

const EINHEIT = { Q11573: "m", Q828224: "km", Q174728: "cm", Q3710: "ft", Q25343: "m²", Q712226: "km²", Q35852: "ha", Q81292: "acre", Q6982035: "MW", Q25236: "W", Q2489298: "kW", Q3332095: "GW", Q11570: "kg", Q191118: "t", Q794261: "m³/s", Q4916: "€", Q4917: "US$", Q25250: "V", Q11574: "s", Q7727: "min", Q25235: "h", Q1092296: "Jahre", Q180154: "km/h" };
const MONATE = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
export function wdZeitText(v) {
  const m = String(v?.time || "").match(/^([+-])(\d+)-(\d\d)-(\d\d)/);
  if (!m) return "";
  const jahr = Number(m[2]) * (m[1] === "-" ? -1 : 1), p = v.precision;
  const j = jahr < 0 ? `${-jahr} v. Chr.` : String(jahr);
  if (p >= 11 && m[3] !== "00" && m[4] !== "00") return `${Number(m[4])}. ${MONATE[Number(m[3]) - 1]} ${j}`;
  if (p === 10 && m[3] !== "00") return `${MONATE[Number(m[3]) - 1]} ${j}`;
  if (p === 8) return `${Math.floor(jahr / 10) * 10}er-Jahre`;
  if (p === 7) return `${Math.floor(jahr / 100) + 1}. Jahrhundert`;
  return j;
}
const wdZeitIso = (v) => { const m = String(v?.time || "").match(/^\+(\d{4})-(\d\d)-(\d\d)/); return m ? `${m[1]}-${m[2] === "00" ? "01" : m[2]}-${m[3] === "00" ? "01" : m[3]}` : null; };

function besteAussagen(liste = [], neuester = false) {
  const gueltig = liste.filter((s) => s.rank !== "deprecated" && s.mainsnak?.snaktype === "value");
  const bevorzugt = gueltig.filter((s) => s.rank === "preferred");
  let l = bevorzugt.length ? bevorzugt : gueltig;
  if (neuester) {
    const t = (s) => Date.parse(wdZeitIso(s.qualifiers?.P585?.[0]?.datavalue?.value) || "") || 0;
    l = [...gueltig].sort((a, b) => t(b) - t(a)).slice(0, 1);
  }
  return l;
}

/**
 * Wikidata-Eintrag → Angaben. Personen-Eigenschaften werden übersprungen, Personen-Einträge abgelehnt.
 */
export async function wikidataAngaben(qid) {
  const { e, zeit } = await wikidataEntitaet(qid);
  const klassen = (e.claims?.P31 || []).map((s) => s.mainsnak?.datavalue?.value?.id).filter(Boolean);
  const verboten = klassen.find((k) => VERBOTEN_WD[k]);
  if (verboten) { const err = new Error(`Zu ${VERBOTEN_WD[verboten]} erstelle ich keine Dossiers.`); err.verboten = true; throw err; }
  const stand = e.modified || null;
  const ids = new Set();
  const roh = [];
  for (const [p, def] of Object.entries(WD_FELDER)) {
    if (def.typ === "aus" || PERSONEN_EIGENSCHAFTEN.has(p)) continue;
    const aus = besteAussagen(e.claims?.[p], def.neuester);
    if (!aus.length) continue;
    for (const s of def.mehrere ? aus.slice(0, 6) : aus.slice(0, 1)) {
      const v = s.mainsnak.datavalue?.value;
      const q585 = s.qualifiers?.P585?.[0]?.datavalue?.value;
      if (def.typ === "item" && v?.id) ids.add(v.id);
      if (def.typ === "menge" && v?.unit && v.unit !== "1") ids.add(v.unit.split("/").pop());
      roh.push({ p, def, v, zeitpunkt: q585 ? wdZeitText(q585) : null });
    }
  }
  const labels = await wikidataLabels([...ids]);
  const angaben = [];
  const gruppiert = new Map();
  for (const r of roh) {
    let wert = "", num = null, einheit = "";
    if (r.def.typ === "item") wert = labels[r.v.id] || r.v.id;
    else if (r.def.typ === "zeit") wert = wdZeitText(r.v);
    else if (r.def.typ === "text") wert = String(r.v);
    else if (r.def.typ === "menge") {
      num = Number(r.v.amount);
      const uid = r.v.unit && r.v.unit !== "1" ? r.v.unit.split("/").pop() : "";
      einheit = EINHEIT[uid] || (uid ? labels[uid] || "" : "");
      wert = `${num.toLocaleString("de-DE", { maximumFractionDigits: 2 })}${einheit ? " " + einheit : ""}`;
      // Fuß in Meter umrechnen (Original in Klammern), damit alles in einer Einheit vergleichbar ist
      if (einheit === "ft") { wert = `${Math.round(num * 0.3048).toLocaleString("de-DE")} m (${wert})`; num = num * 0.3048; einheit = "m"; }
    }
    if (!wert) continue;
    const key = r.def.feld;
    if (r.def.mehrere && gruppiert.has(key)) { gruppiert.get(key).wert += `, ${wert}`; continue; }
    const a = angabe(key, r.def.label, wert, "wikidata", zeit, { stand: r.zeitpunkt ? `Stand ${r.zeitpunkt}` : stand ? `Eintrag geändert ${stand.slice(0, 10)}` : null, roh: num, einheit, link: `${WD}/wiki/${qid}#${r.p}` });
    angaben.push(a);
    if (r.def.mehrere) gruppiert.set(key, a);
  }
  const koord = e.claims?.P625?.[0]?.mainsnak?.datavalue?.value;
  const bild = e.claims?.P18?.[0]?.mainsnak?.datavalue?.value || null;
  const osmRel = e.claims?.P402?.[0]?.mainsnak?.datavalue?.value || null;
  const dewiki = e.sitelinks?.dewiki?.title || null, enwiki = e.sitelinks?.enwiki?.title || null;
  return {
    qid, zeit, stand, klassen, angaben, bild, osmRelation: osmRel, wiki: dewiki ? { sprache: "de", titel: dewiki } : enwiki ? { sprache: "en", titel: enwiki } : null,
    label: e.labels?.de?.value || e.labels?.en?.value || qid, beschreibung: e.descriptions?.de?.value || e.descriptions?.en?.value || "",
    koordinaten: koord ? { lat: koord.latitude, lon: koord.longitude } : null,
  };
}

// ---------------------------------------------------------------- Wikipedia
export async function wikipediaKurz(titel, sprache = "de") {
  const url = `https://${sprache}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(String(titel).replace(/ /g, "_"))}`;
  const r = await hole(url, { maxAlterMs: DAY });
  const d = r.daten || {};
  if (d.type === "disambiguation" || !d.extract) return null;
  return { titel: d.title, text: d.extract, link: d.content_urls?.desktop?.page || `https://${sprache}.wikipedia.org/wiki/${encodeURIComponent(titel)}`, stand: d.timestamp || null, zeit: r.zeit, sprache, bild: d.thumbnail?.source || null };
}

// ---------------------------------------------------------------- Wikimedia Commons (Foto mit Lizenz)
export async function commonsBild(datei) {
  const url = `https://commons.wikimedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=url|extmetadata|size&iiurlwidth=1024&titles=${encodeURIComponent("File:" + datei)}`;
  const r = await hole(url, { maxAlterMs: 30 * DAY });
  const seite = Object.values(r.daten?.query?.pages || {})[0];
  const ii = seite?.imageinfo?.[0];
  if (!ii) return null;
  const md = ii.extmetadata || {};
  const ohneHtml = (s) => String(s || "").replace(/<[^>]+>/g, "").trim();
  return {
    art: "foto", titel: ohneHtml(md.ObjectName?.value) || datei, url: ii.thumburl || ii.url, original: ii.descriptionurl,
    lizenz: ohneHtml(md.LicenseShortName?.value) || "siehe Commons", urheber: ohneHtml(md.Artist?.value).slice(0, 120) || "siehe Commons",
    datum: ohneHtml(md.DateTimeOriginal?.value).slice(0, 40) || ohneHtml(md.DateTime?.value).slice(0, 10) || null,
    quelle: "commons", zeit: r.zeit, breite: ii.width, hoehe: ii.height,
  };
}

// ---------------------------------------------------------------- OurAirports (lokal auf dem Mac)
const OA = "https://davidmegginson.github.io/ourairports-data";
let oaCache = null; // { zeit, airports: Map, liste, runways: Map(ident -> []) }
export function csvZeilen(text) {
  const zeilen = [];
  let feld = "", zeile = [], inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) {
      if (c === '"') { if (text[i + 1] === '"') { feld += '"'; i++; } else inQ = false; }
      else feld += c;
    } else if (c === '"') inQ = true;
    else if (c === ",") { zeile.push(feld); feld = ""; }
    else if (c === "\n") { zeile.push(feld); zeilen.push(zeile); zeile = []; feld = ""; }
    else if (c !== "\r") feld += c;
  }
  if (feld || zeile.length) { zeile.push(feld); zeilen.push(zeile); }
  const kopf = zeilen.shift() || [];
  return zeilen.filter((z) => z.length > 1).map((z) => Object.fromEntries(kopf.map((k, i) => [k, z[i] ?? ""])));
}
async function ourairportsLaden() {
  if (oaCache && Date.now() - oaCache.geladen < 6 * 3600e3) return oaCache;
  const [a, r] = await Promise.all([
    hole(`${OA}/airports.csv`, { art: "text", maxAlterMs: 30 * DAY, timeout: 60000 }),
    hole(`${OA}/runways.csv`, { art: "text", maxAlterMs: 30 * DAY, timeout: 60000 }),
  ]);
  const liste = csvZeilen(a.daten).filter((x) => x.type !== "closed");
  const bahnen = new Map();
  for (const b of csvZeilen(r.daten)) { if (!bahnen.has(b.airport_ident)) bahnen.set(b.airport_ident, []); bahnen.get(b.airport_ident).push(b); }
  oaCache = { geladen: Date.now(), zeit: a.zeit, liste, bahnen };
  return oaCache;
}
/** Flughafen nach IATA/ICAO oder nächstgelegen (≤ 6 km) suchen. */
export async function ourairportsFinde({ code = "", lat = null, lon = null } = {}) {
  const oa = await ourairportsLaden();
  const c = String(code || "").toUpperCase().trim();
  let ap = null;
  if (c) ap = oa.liste.find((x) => x.iata_code === c) || oa.liste.find((x) => x.icao_code === c || x.ident === c || x.gps_code === c);
  if (!ap && Number.isFinite(lat) && Number.isFinite(lon)) {
    let best = null, bd = 6000;
    const rang = { large_airport: 0, medium_airport: 1, small_airport: 2, heliport: 3, seaplane_base: 3 };
    for (const x of oa.liste) {
      const la = Number(x.latitude_deg), lo = Number(x.longitude_deg);
      if (Math.abs(la - lat) > 0.08 || Math.abs(lo - lon) > 0.12) continue;
      const d = abstand({ lat, lon }, { lat: la, lon: lo }) + (rang[x.type] ?? 4) * 1500;
      if (d < bd) { bd = d; best = x; }
    }
    ap = best;
  }
  if (!ap) return null;
  const bahnen = (oa.bahnen.get(ap.ident) || []).filter((b) => b.closed !== "1").map((b) => ({
    bezeichnung: [b.le_ident, b.he_ident].filter(Boolean).join("/"), laengeM: b.length_ft ? ft2m(b.length_ft) : null, breiteM: b.width_ft ? ft2m(b.width_ft) : null,
    belag: belagText(b.surface), belagRoh: b.surface, beleuchtet: b.lighted === "1",
    enden: [[b.le_latitude_deg, b.le_longitude_deg], [b.he_latitude_deg, b.he_longitude_deg]].every(([x, y]) => x && y) ? [[Number(b.le_longitude_deg), Number(b.le_latitude_deg)], [Number(b.he_longitude_deg), Number(b.he_latitude_deg)]] : null,
    kurs: b.le_heading_degT ? Math.round(Number(b.le_heading_degT)) : null,
  }));
  return { flughafen: ap, bahnen, zeit: oa.zeit };
}
const BELAG = { asp: "Asphalt", asph: "Asphalt", con: "Beton", conc: "Beton", concrete: "Beton", grs: "Gras", grass: "Gras", grv: "Schotter", gravel: "Schotter", dirt: "Erde", turf: "Rasen", pem: "teilweise befestigt", bit: "Bitumen", wat: "Wasser", water: "Wasser", snow: "Schnee", ice: "Eis", sand: "Sand", cop: "Verbundbelag", paved: "befestigt", unpaved: "unbefestigt" };
export function belagText(s) {
  const k = String(s || "").toLowerCase().split(/[-/ ]/)[0];
  return BELAG[k] || (s ? String(s) : "");
}

// ---------------------------------------------------------------- OpenStreetMap / Overpass
const selektor = (filter) => {
  const m = String(filter).match(/^(nwr|node|way|relation)((?:\[[^\]]+\])+)$/);
  if (!m) return null;
  const teile = [...m[2].matchAll(/\[([^\]=]+)(?:=([^\]]+))?\]/g)].map((x) => [x[1], x[2] ?? null]);
  return { typ: m[1], teile };
};
const sicherFilter = (f) => /^(nwr|node|way|relation)(\[[a-z:_]+(=[a-z0-9_:;.-]+)?\])+$/i.test(f);
const sauberTags = (tags = {}) => Object.fromEntries(Object.entries(tags).filter(([k]) => !TABU_TAGS.test(k.split(":")[0]) && !/^(phone|email|contact|fax|addr:|operator:phone|check_date|fixme|note|source)/.test(k)));

/** Bereich für Overpass: Rechteck (s,w,n,o) oder Umkreis. */
function bereich(m, obj) {
  if (m.umkreis || !obj.bbox) return `(around:${Math.min(5000, m.umkreis || obj.umkreis || 300)},${obj.lat},${obj.lon})`;
  const [w, s, e, n] = obj.bbox;
  return `(${s},${w},${n},${e})`;
}

/**
 * Objekt-Tags + Merkmale des Profils in EINER Overpass-Anfrage. Trennmarken (make) ordnen die Antworten zu.
 * obj: { osmTyp, osmId, lat, lon, bbox:[w,s,e,n], geometrie (GeoJSON), name, umkreis }
 */
export async function osmMerkmale(profil, obj) {
  const merkmale = (profil.merkmale || []).filter((m) => sicherFilter(m.filter));
  const teile = [];
  if (obj.osmTyp && obj.osmId) teile.push(`make t m="_selbst";out;${obj.osmTyp}(id:${Number(obj.osmId)});out tags;`);
  for (const m of merkmale) {
    let f = m.filter;
    if (m.gleicherName && obj.name) f += `["name"="${String(obj.name).replace(/["\\]/g, "")}"]`;
    const out = m.geometrie ? "tags geom 120" : m.zaehlen ? "ids center 4000" : "tags center 60";
    teile.push(`make t m="${m.id}";out;${f}${bereich(m, obj)};out ${out};`);
  }
  if (!teile.length) return { selbst: {}, merkmale: {}, zeit: null };
  const r = await overpass(teile.join(""));
  const ergebnis = {}, selbst = {};
  let aktuell = null;
  for (const el of r.daten.elements || []) {
    if (el.type === "t" || (el.tags && el.tags.m && Object.keys(el.tags).length === 1 && !el.lat && !el.center && !el.geometry)) { aktuell = el.tags?.m; continue; }
    if (aktuell === "_selbst") { Object.assign(selbst, sauberTags(el.tags)); continue; }
    const m = merkmale.find((x) => x.id === aktuell);
    if (!m) continue;
    const pt = el.center ? [el.center.lon, el.center.lat] : el.lat != null ? [el.lon, el.lat] : el.geometry?.[0] ? [el.geometry[0].lon, el.geometry[0].lat] : null;
    // Zählen nur innerhalb der Objekt-Fläche (Rechteck-Ecken gehören sonst mit dazu)
    if (!m.umkreis && pt && !punktInFlaeche(pt, obj.geometrie)) continue;
    const e = ergebnis[m.id] || (ergebnis[m.id] = { id: m.id, name: m.name, anzahl: 0, elemente: [] });
    e.anzahl++;
    if (m.zaehlen && !m.geometrie) continue;
    const t = sauberTags(el.tags);
    const linie = el.geometry ? el.geometry.map((g) => [g.lon, g.lat]) : null;
    const istFlaeche = linie && linie.length > 3 && linie[0][0] === linie.at(-1)[0] && linie[0][1] === linie.at(-1)[1];
    if (e.elemente.length < 60) e.elemente.push({
      osm: `${el.type}/${el.id}`, tags: t,
      laengeM: linie && !istFlaeche ? Math.round(linienLaenge(linie)) : null,
      flaecheM2: istFlaeche ? Math.round(flaeche({ type: "Polygon", coordinates: [linie] })) : null,
      kurs: linie && !istFlaeche && linie.length > 1 ? Math.round(kurs({ lon: linie[0][0], lat: linie[0][1] }, { lon: linie.at(-1)[0], lat: linie.at(-1)[1] })) : null,
      geometrie: linie ? { type: istFlaeche ? "Polygon" : "LineString", coordinates: istFlaeche ? [linie] : linie } : pt ? { type: "Point", coordinates: pt } : null,
    });
  }
  for (const m of merkmale) if (!ergebnis[m.id]) ergebnis[m.id] = { id: m.id, name: m.name, anzahl: 0, elemente: [] };
  return { selbst, merkmale: ergebnis, zeit: r.zeit, server: r.server };
}
export { selektor };

// ---------------------------------------------------------------- Umfeld: öffentliche Ereignisse + Wetter
export async function umfeld(lat, lon) {
  const aus = { beben: [], wetter: null, zeit: new Date().toISOString(), fehler: [] };
  await Promise.all([
    (async () => {
      try {
        const r = await hole(`https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&latitude=${lat}&longitude=${lon}&maxradiuskm=300&minmagnitude=2.5&orderby=time&limit=5&starttime=${new Date(Date.now() - 30 * DAY).toISOString().slice(0, 10)}`, { maxAlterMs: 3600e3 });
        aus.beben = (r.daten?.features || []).map((f) => ({ staerke: f.properties.mag, ort: f.properties.place, zeit: new Date(f.properties.time).toISOString(), link: f.properties.url, abstandKm: Math.round(abstand({ lat, lon }, { lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0] }) / 1000) }));
        aus.bebenZeit = r.zeit;
      } catch (e) { aus.fehler.push(`USGS: ${e.message}`); }
    })(),
    (async () => {
      try {
        const r = await hole(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,wind_speed_10m,weather_code,cloud_cover&timezone=auto`, { maxAlterMs: 1800e3 });
        const c = r.daten?.current;
        if (c) aus.wetter = { temperatur: c.temperature_2m, wind: c.wind_speed_10m, wolken: c.cloud_cover, code: c.weather_code, zeit: c.time, abgerufen: r.zeit };
      } catch (e) { aus.fehler.push(`Open-Meteo: ${e.message}`); }
    })(),
  ]);
  return aus;
}
