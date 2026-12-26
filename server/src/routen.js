// Routen & Verbindungen (v1.103.0): "Friday, wie lange brauche ich nach Hamburg?"
// Rechnet Fahrzeit mit Auto, Fahrrad und zu Fuß und sucht Bahn- und Bus-Verbindungen mit Abfahrtszeiten.
// Läuft komplett OHNE Claude und ohne Schlüssel, klappt also auch bei leerem Guthaben:
// - Adressen finden: Photon (komoot) und Nominatim (OpenStreetMap)
// - Auto/Fahrrad/zu Fuß: OSRM-Server von FOSSGIS (routing.openstreetmap.de), Ersatz: router.project-osrm.org
// - Bahn & Bus: Transitous (api.transitous.org, freie Fahrplandaten inkl. Deutschland/DELFI, mit Echtzeit wo vorhanden)
import { config } from "./config.js";
import * as store from "./store.js";
import { findeTag, findeUhrzeit, ortszeit, teile, U } from "./datum.js";
import * as google from "./googlemaps.js";
import * as standortSpeicher from "./standort.js";
import { laden as profilLaden } from "./profil.js";
import * as plus from "./routen-plus.js";
import * as gorte from "./google-orte.js";

const UA = "F.R.Ai.D.A.Y-Assistent/14.2 (privater Sprachassistent)";

async function holeJson(url, ms = 12000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    const r = await fetch(url, { headers: { "User-Agent": UA, "Accept-Language": "de" }, signal: ctrl.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } finally {
    clearTimeout(t);
  }
}

// ---------- Gespeicherte Orte (Zuhause, Arbeit) ----------
const ORTE_DATEI = "routen";
export function getOrte() {
  const d = store.load(ORTE_DATEI, {});
  return { heim: d.heim || null, arbeit: d.arbeit || null };
}

// Adresse aus "Mein Profil" (v1.147.0), falls im Routen-Fenster noch kein Zuhause steht
export function profilAdresse() {
  try {
    const p = profilLaden() || {};
    const ort = [p.plz, p.ort].filter(Boolean).join(" ");
    return p.strasse && ort ? `${p.strasse}, ${ort}` : "";
  } catch { return ""; }
}
/** Zuhause: aus dem Routen-Fenster, sonst einmalig aus dem Profil übernehmen. */
export async function heimOrt() {
  const o = getOrte();
  if (o.heim) return o.heim;
  const adr = profilAdresse();
  if (!adr) return null;
  try { return await setzeOrt("heim", adr); } catch { return null; }
}
export async function setzeOrt(art, text) {
  if (!["heim", "arbeit"].includes(art)) throw new Error("Unbekannter Ort");
  const d = store.load(ORTE_DATEI, {});
  const roh = String(text || "").trim().slice(0, 160);
  if (!roh) { d[art] = null; store.save(ORTE_DATEI, d); return null; }
  const o = await finde(roh);
  if (!o) throw new Error(`„${roh}“ habe ich auf der Karte nicht gefunden.`);
  d[art] = { text: roh, name: o.name, label: o.label, lat: o.lat, lon: o.lon };
  store.save(ORTE_DATEI, d);
  return d[art];
}

// ---------- Adressen finden ----------
const geoCache = new Map();
function photonLabel(p) {
  const strasse = [p.street, p.housenumber].filter(Boolean).join(" ");
  const ort = [p.postcode, p.city || p.town || p.village || p.county].filter(Boolean).join(" ");
  const teile_ = [p.name && p.name !== p.street ? p.name : "", strasse, ort, p.countrycode && p.countrycode !== "DE" ? p.country : ""];
  return [...new Set(teile_.filter(Boolean))].join(", ");
}

/** Text → { name, label, lat, lon }. bias = {lat, lon} bevorzugt Treffer in der Nähe (z. B. "Bahnhof"). */
export async function finde(text, bias = null) {
  const q = String(text || "").trim();
  if (!q) return null;
  const koord = q.match(/^(-?\d{1,2}(?:\.\d+)?)\s*[,; ]\s*(-?\d{1,3}(?:\.\d+)?)$/);
  if (koord) return { name: "Standort", label: `${(+koord[1]).toFixed(4)}, ${(+koord[2]).toFixed(4)}`, lat: +koord[1], lon: +koord[2] };
  const key = `${q.toLowerCase()}|${bias ? `${bias.lat.toFixed(2)},${bias.lon.toFixed(2)}` : ""}`;
  const hit = geoCache.get(key);
  if (hit && Date.now() - hit.at < 24 * 3600 * 1000) return hit.ort;
  let ort = null, netzFehler = 0;
  try {
    const b = bias ? `&lat=${bias.lat}&lon=${bias.lon}&location_bias_scale=0.4` : "";
    const j = await holeJson(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=1&lang=de${b}`, 8000);
    const f = j.features?.[0];
    if (f) {
      const p = f.properties || {};
      ort = { name: p.name || p.street || q, label: photonLabel(p) || q, lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0] };
    }
  } catch { netzFehler++; }
  if (!ort) {
    try {
      const v = bias ? `&viewbox=${bias.lon - 0.6},${bias.lat + 0.4},${bias.lon + 0.6},${bias.lat - 0.4}` : "";
      const j = await holeJson(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=jsonv2&limit=1&accept-language=de${v}`, 8000);
      const n = j[0];
      if (n) ort = { name: n.name || q, label: String(n.display_name || q).split(", ").slice(0, 4).join(", "), lat: +n.lat, lon: +n.lon };
    } catch { netzFehler++; }
  }
  if (!ort && netzFehler === 2) throw new Error("Der Kartendienst ist gerade nicht erreichbar. Hat der Mac Internet?");
  if (ort) geoCache.set(key, { at: Date.now(), ort });
  return ort;
}

// ---------- Hilfen ----------
// "frankfurt am main" → "Frankfurt am Main" (nur für Ansagen)
const KLEIN = new Set(["am", "an", "der", "die", "das", "im", "in", "bei", "ob", "und", "von", "vor", "zum", "zur", "auf"]);
export const schoen = (s) => String(s || "").split(" ").map((w, i) => (i && KLEIN.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(" ");

export function luftlinie(a, b) {
  const R = 6371000, r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

// Google-Polyline mit wählbarer Genauigkeit (Transitous: 6 Stellen) → [[lat, lon], …]
export function polylineDecode(str, precision = 6) {
  const f = 10 ** precision, out = [];
  let i = 0, lat = 0, lon = 0;
  while (i < str.length) {
    for (const k of [0, 1]) {
      let shift = 0, result = 0, b;
      do { b = str.charCodeAt(i++) - 63; result |= (b & 0x1f) << shift; shift += 5; } while (b >= 0x20 && i < str.length);
      const d = result & 1 ? ~(result >> 1) : result >> 1;
      if (k === 0) lat += d; else lon += d;
    }
    out.push([lat / f, lon / f]);
  }
  return out;
}

// Linie ausdünnen, damit das Dashboard nicht tausende Punkte bekommt
function duenn(punkte, max = 400) {
  if (punkte.length <= max) return punkte.map(([a, b]) => [+a.toFixed(5), +b.toFixed(5)]);
  const step = punkte.length / max, out = [];
  for (let i = 0; i < max; i++) out.push(punkte[Math.floor(i * step)]);
  out.push(punkte[punkte.length - 1]);
  return out.map(([a, b]) => [+a.toFixed(5), +b.toFixed(5)]);
}

export function dauerText(sek) {
  const min = Math.max(1, Math.round(sek / 60));
  if (min < 60) return `${min} ${min === 1 ? "Minute" : "Minuten"}`;
  const h = Math.floor(min / 60), m = min % 60;
  const hs = h === 1 ? "1 Stunde" : `${h} Stunden`;
  if (h >= 10) return m >= 30 ? `${h + 1} Stunden` : hs;
  return m ? `${hs} ${m}` : hs;
}
export function kmText(m) {
  if (m < 1000) return `${Math.round(m / 10) * 10} Meter`;
  const km = m / 1000;
  return `${km < 10 ? km.toLocaleString("de-DE", { maximumFractionDigits: 1 }) : Math.round(km).toLocaleString("de-DE")} Kilometer`;
}
const uhr = (iso) => {
  const p = teile(new Date(iso).getTime());
  return `${p.h}:${String(p.mi).padStart(2, "0")}`;
};

// ---------- Straße: Auto, Fahrrad, zu Fuß ----------
const PROFILE = {
  auto: ["https://routing.openstreetmap.de/routed-car/route/v1/driving", "https://router.project-osrm.org/route/v1/driving"],
  rad: ["https://routing.openstreetmap.de/routed-bike/route/v1/driving"],
  fuss: ["https://routing.openstreetmap.de/routed-foot/route/v1/driving"],
};
async function strasse(art, von, nach, zeit, vermeiden = null) {
  let googleFehler = "";
  if (google.googleBereit()) {
    try {
      const g = await google.route(art, von, nach, { zeit, vermeiden });
      if (!g.fehler) {
        if (art === "auto") {
          const ab = plus.autobahnenAusText(g.ueber, ...(g.schritte || []).map((x) => x.text));
          return { ...g, autobahnen: ab, autobahnAnteil: vermeiden?.autobahn ? 0 : null, ...(vermeiden ? { vermeiden } : {}) };
        }
        return g;
      }
      googleFehler = g.fehler;
    } catch (err) { googleFehler = err.message; }
  }
  // Ohne Google: Wünsche wie "ohne Autobahn" kann nur Valhalla, OSRM nicht
  const osm = art === "auto" && vermeiden ? await plus.autoValhalla(von, nach, vermeiden) : await strasseOsm(art, von, nach);
  return googleFehler ? { ...osm, googleFehler } : osm;
}
async function strasseOsm(art, von, nach) {
  const voll = art === "auto"; // volle Linie fürs Auto: damit Staumeldungen genau auf der Strecke gefunden werden
  for (const basis of PROFILE[art]) {
    try {
      const j = await holeJson(`${basis}/${von.lon},${von.lat};${nach.lon},${nach.lat}?overview=${voll ? "full" : "simplified"}&geometries=geojson&steps=true&alternatives=false`, 14000);
      const r = j.routes?.[0];
      if (j.code === "Ok" && r) {
        const punkte = (r.geometry?.coordinates || []).map(([lo, la]) => [la, lo]);
        const steps = (r.legs || []).flatMap((l) => l.steps || []);
        let schritte = plus.osrmSchritte(steps);
        if (art === "fuss") schritte = schritte.map((x) => ({ ...x, text: x.text.replace(/^Losfahren/, "Losgehen") }));
        if (art === "rad") schritte = schritte.map((x) => ({ ...x, text: x.text.replace(/^Losfahren/, "Losradeln") }));
        const out = { art, dauer: Math.round(r.duration), distanz: Math.round(r.distance), linie: duenn(punkte, voll ? 600 : 400), schritte, quelle: "OpenStreetMap" };
        if (art === "auto") {
          const ab = plus.autobahnenAusOsrm(steps, r.distance);
          Object.assign(out, ab, { ueber: plus.ueberText(ab.autobahnen), _voll: punkte });
        }
        if (art === "rad") out.schieben = Math.round(steps.filter((x) => x.mode === "pushing bike").reduce((a, x) => a + (x.distance || 0), 0));
        return out;
      }
    } catch { /* nächster Server */ }
  }
  return { art, fehler: "nicht erreichbar" };
}

// ---------- Auto: Autobahn-Infos, Vergleich ohne Autobahn ----------
const ohneIntern = (r) => { if (!r) return r; const { _voll, ...x } = r; return x; };
async function autoPlanen(von, nach, zeit, luft, vermeiden) {
  const v = vermeiden && (vermeiden.autobahn || vermeiden.maut || vermeiden.faehre) ? vermeiden : null;
  let auto, alternativen = [];
  if (v) {
    const [mit, normal] = await Promise.all([strasse("auto", von, nach, zeit, v), strasse("auto", von, nach, zeit)]);
    if (mit.dauer) {
      auto = mit;
      if (normal.dauer) alternativen.push({ ...normal, name: "Schnellste Strecke", kurz: "schnellste" });
    } else {
      auto = { ...normal, vermeidenFehler: v.autobahn ? "Eine Strecke ohne Autobahn konnte ich gerade nicht berechnen." : "Diesen Wunsch konnte ich gerade nicht berechnen." };
    }
  } else {
    const vergleich = luft >= 3000 && luft <= 250000;
    const [normal, ohne] = await Promise.all([strasse("auto", von, nach, zeit), vergleich ? plus.autoValhalla(von, nach, { autobahn: true }) : Promise.resolve(null)]);
    auto = normal;
    const hatAutobahn = (normal.autobahnen || []).length > 0;
    if (ohne?.dauer && hatAutobahn && normal.dauer) alternativen.push({ ...ohne, name: "Ohne Autobahn", kurz: "ohne_autobahn" });
  }
  // Staus, Sperrungen, Baustellen der Autobahn GmbH genau auf dieser Strecke
  if (auto?.dauer && (auto.autobahnen || []).length) {
    try {
      const m = await plus.meldungenAufStrecke(auto.autobahnen, auto._voll || auto.linie || []);
      auto.meldungen = m.meldungen;
      auto.meldungVerz = m.verzoegerung;
    } catch { auto.meldungen = []; }
  }
  return { auto: ohneIntern(auto), alternativen: alternativen.map(ohneIntern) };
}

// ---------- Fahrrad: Typ, ruhige Wege, Höhenmeter, Wetter ----------
const OSRM_RAD_TEMPO = 15; // so schnell rechnet der OSRM-Fahrradserver ungefähr
async function radPlanen(von, nach, zeit, radWunsch = {}) {
  const opt = { ...plus.radStandard(), ...Object.fromEntries(Object.entries(radWunsch || {}).filter(([, x]) => x !== undefined && x !== "")) };
  let rad = await plus.radValhalla(von, nach, opt);
  if (!rad.dauer) {
    const ersatz = await strasse("rad", von, nach, zeit);
    if (ersatz.dauer) {
      const t = plus.RADTYPEN[opt.typ] || plus.RADTYPEN.trekking;
      rad = { ...ersatz, radTyp: opt.typ, radName: t.name, ruhig: opt.ruhig, flach: opt.flach };
      if (ersatz.quelle === "OpenStreetMap") rad.dauer = Math.round((ersatz.dauer * OSRM_RAD_TEMPO) / t.tempo);
    } else rad = ersatz;
  }
  if (rad.dauer && rad.dauer < 8 * 3600) {
    try { rad.wetter = await plus.radWetter(von, nach, zeit ? new Date(zeit).getTime() : Date.now(), rad.dauer); } catch { /* ohne Wetter */ }
  }
  return rad;
}

// ---------- Bahn & Bus (Transitous) ----------
const MODUS = {
  WALK: ["zu Fuß", "🚶"], BIKE: ["Fahrrad", "🚲"], CAR: ["Auto", "🚗"],
  BUS: ["Bus", "🚌"], COACH: ["Fernbus", "🚌"], TRAM: ["Tram", "🚋"], SUBWAY: ["U-Bahn", "🚇"],
  SUBURBAN: ["S-Bahn", "🚆"], REGIONAL_RAIL: ["Regionalbahn", "🚆"], REGIONAL_FAST_RAIL: ["Regionalexpress", "🚆"],
  RAIL: ["Zug", "🚆"], LONG_DISTANCE: ["Fernzug", "🚄"], HIGHSPEED_RAIL: ["ICE", "🚄"], NIGHT_RAIL: ["Nachtzug", "🚆"],
  FERRY: ["Fähre", "⛴️"], AIRPLANE: ["Flug", "✈️"], ODM: ["Rufbus", "🚐"], FUNICULAR: ["Bergbahn", "🚠"], AERIAL_LIFT: ["Seilbahn", "🚠"],
  OTHER: ["Verkehrsmittel", "🚏"], TRANSIT: ["ÖPNV", "🚏"],
};
const verspaetung = (ist, plan) => (ist && plan ? Math.round((new Date(ist) - new Date(plan)) / 60000) : 0);
const haltName = (s) => (s === "START" ? "Start" : s === "END" ? "Ziel" : s);

function abschnitt(l) {
  const [modusName, icon] = MODUS[l.mode] || MODUS.OTHER;
  const fuss = l.mode === "WALK";
  let punkte = [];
  try { if (l.legGeometry?.points) punkte = duenn(polylineDecode(l.legGeometry.points, l.legGeometry.precision ?? 6), 150); } catch { /* ohne Linie */ }
  return {
    modus: l.mode, modusName, icon, fuss,
    linie: fuss ? "" : (l.displayName || l.tripShortName || l.routeShortName || modusName),
    richtung: l.headsign || "",
    betreiber: l.agencyName || "",
    farbe: /^[0-9a-f]{6}$/i.test(l.routeColor || "") && !/^0{6}$/.test(l.routeColor) ? `#${l.routeColor}` : "",
    von: haltName(l.from?.name), nach: haltName(l.to?.name),
    ab: l.startTime, an: l.endTime,
    abPlan: l.scheduledStartTime, anPlan: l.scheduledEndTime,
    verspaetungAb: verspaetung(l.startTime, l.scheduledStartTime),
    verspaetungAn: verspaetung(l.endTime, l.scheduledEndTime),
    gleisAb: l.from?.track || "", gleisAn: l.to?.track || "",
    echtzeit: Boolean(l.realTime),
    ausfall: Boolean(l.cancelled),
    reservierung: l.reservation === "COMPULSORY",
    dauer: l.duration, distanz: l.distance ? Math.round(l.distance) : null,
    halte: (l.intermediateStops || []).length,
    punkte,
  };
}

async function oepnv(von, nach, zeit, ankunft = false) {
  const p = new URLSearchParams({ fromPlace: `${von.lat},${von.lon}`, toPlace: `${nach.lat},${nach.lon}`, numItineraries: "5" });
  if (zeit) p.set("time", new Date(zeit).toISOString());
  if (ankunft) p.set("arriveBy", "true");
  try {
    const j = await holeJson(`https://api.transitous.org/api/v5/plan?${p}`, 20000);
    const its = (j.itineraries || []).map((it) => {
      const legs = (it.legs || []).map(abschnitt);
      const fahrt = legs.filter((l) => !l.fuss);
      const erste = fahrt[0];
      return {
        ab: it.startTime, an: it.endTime, dauer: it.duration, umstiege: it.transfers ?? Math.max(0, fahrt.length - 1),
        erste: erste ? { linie: erste.linie, modusName: erste.modusName, von: erste.von, ab: erste.ab, gleis: erste.gleisAb, verspaetung: erste.verspaetungAb } : null,
        ausfall: legs.some((l) => l.ausfall),
        nurFuss: fahrt.length === 0,
        abschnitte: legs,
      };
    }).filter((it) => !it.nurFuss);
    return { art: "oepnv", verbindungen: its, quelle: "Transitous" };
  } catch (err) {
    return { art: "oepnv", verbindungen: [], fehler: err.name === "AbortError" ? "Zeitüberschreitung" : "nicht erreichbar" };
  }
}

// ---------- Planen ----------
const ergebnisse = new Map(); // id -> Ergebnis (für das Fenster)
let zaehler = 0;
export const holeErgebnis = (id) => ergebnisse.get(String(id)) || null;
export const letzteRouteId = () => [...ergebnisse.keys()].pop() || "";

// Gespeicherter Standort (vom iPhone, Mac oder Kurzbefehl), wenn das Gerät gerade keinen mitschickt
function gemerkterStandort() {
  const l = standortSpeicher.letzter();
  if (!l) return null;
  return { lat: l.lat, lon: l.lon, alterMin: l.alterMin, ort: l.ort };
}
function standortOrt(s) {
  const alt = Number(s.alterMin) || 0;
  return {
    name: "Dein Standort", label: s.ort ? `Standort: ${s.ort}` : "Aktueller Standort", lat: s.lat, lon: s.lon, art: "standort",
    ...(alt >= 15 ? { standortAlter: alt } : {}),
  };
}

async function startOrt({ vonText, standort }) {
  const orte = getOrte();
  const heim = orte.heim || (await heimOrt());
  if (vonText) {
    const t = vonText.toLowerCase();
    if (/^(zu ?hause|daheim|home|heim)$/.test(t) && heim) return { ...heim, art: "heim", name: "Zuhause" };
    if (/^(der |meiner )?arbeit$/.test(t) && orte.arbeit) return { ...orte.arbeit, art: "arbeit", name: "Arbeit" };
    const hier = standort || gemerkterStandort();
    if (/^(hier|meinem standort|mein standort|standort|📍 mein standort)$/.test(t)) {
      if (hier) return standortOrt(hier);
      throw new Error("Deinen Standort kenne ich gerade nicht. Erlaube ihn im Routen-Fenster oder richte den Kurzbefehl „Friday Standort“ ein.");
    }
    const g = await googleOrt(vonText, hier || heim);
    if (g) return g;
    const o = await finde(vonText, hier || heim);
    if (o) return { ...o, art: "adresse" };
    throw new Error(`Den Startort „${schoen(vonText)}“ habe ich nicht gefunden.`);
  }
  if (standort && Number.isFinite(standort.lat) && Number.isFinite(standort.lon)) return standortOrt(standort);
  const gemerkt = gemerkterStandort();
  if (gemerkt) return standortOrt(gemerkt);
  if (heim) return { ...heim, art: "heim", name: "Zuhause" };
  const stadt = await finde(config.city);
  if (stadt) return { ...stadt, art: "stadt", name: config.city, hinweis: "Startort ist deine Heimatstadt. Trag im Routen-Fenster deine Adresse ein, dann rechne ich genau ab Haustür." };
  throw new Error("Ich weiß nicht, wo du losfährst. Trag im Routen-Fenster deine Adresse ein.");
}

async function zielOrt(nachText, start) {
  const orte = getOrte();
  const t = nachText.toLowerCase();
  if (/^(hause|zu ?hause|daheim|heim)$/.test(t)) {
    const heim = orte.heim || (await heimOrt());
    if (heim) return { ...heim, art: "heim", name: "Zuhause" };
    throw new Error("Deine Heimadresse kenne ich noch nicht. Trag sie im Routen-Fenster oder in deinem Profil ein.");
  }
  if (/^(der |meiner |die )?arbeit$/.test(t)) {
    if (orte.arbeit) return { ...orte.arbeit, art: "arbeit", name: "Arbeit" };
    throw new Error("Deine Arbeitsadresse kenne ich noch nicht. Trag sie im Routen-Fenster unter Orte ein.");
  }
  const g = await googleOrt(nachText, start);
  if (g) return g;
  const o = await finde(nachText, start);
  if (!o) throw new Error(`„${schoen(nachText)}“ habe ich auf der Karte nicht gefunden.`);
  return { ...o, art: "adresse" };
}

// v15.5.0: Orte, die Boss in Google Maps gespeichert oder markiert hat (Import über Google Takeout)
async function googleOrt(text, bias) {
  const g = gorte.finde(text);
  if (!g) return null;
  let { lat, lon } = g;
  if (lat == null) {
    const o = await finde(g.adresse || g.name, bias).catch(() => null);
    if (!o) return null;
    ({ lat, lon } = o);
    gorte.merkeKoord(g.id, lat, lon);
  }
  return { name: g.name, label: g.adresse || g.name, lat, lon, art: "google", liste: g.liste };
}

/**
 * Plant alles auf einmal.
 * @param {{nach:string, von?:string, standort?:{lat,lon}, zeit?:string|Date, ankunft?:boolean, modus?:string}} w
 */
export async function plane(w) {
  if (!w?.nach) throw new Error("Wohin soll es gehen?");
  const von = await startOrt({ vonText: w.von, standort: w.standort });
  const nach = await zielOrt(w.nach, von);
  const luft = luftlinie(von, nach);
  if (nach.art === "heim" && von.art === "standort" && luft < 150) throw new Error("Du bist schon zu Hause, Boss.");
  if (luft < 30) throw new Error("Start und Ziel sind fast derselbe Ort.");
  const zeit = w.zeit ? new Date(w.zeit) : null;
  const jobs = [
    autoPlanen(von, nach, zeit, luft, w.vermeiden),
    luft <= 300000 ? radPlanen(von, nach, zeit, w.rad) : Promise.resolve({ art: "rad", zuWeit: true }),
    luft <= 40000 ? strasse("fuss", von, nach, zeit) : Promise.resolve({ art: "fuss", zuWeit: true }),
    luft >= 400 ? oepnv(von, nach, zeit, w.ankunft) : Promise.resolve({ art: "oepnv", verbindungen: [], zuNah: true }),
  ];
  const [autoTeil, rad, fuss, bahn] = await Promise.all(jobs);
  const { auto, alternativen } = autoTeil;
  const id = String(++zaehler);
  const e = {
    id, erstellt: new Date().toISOString(),
    von: { name: von.name, label: von.label, lat: von.lat, lon: von.lon, art: von.art, ...(von.standortAlter ? { standortAlter: von.standortAlter } : {}) },
    nach: { name: nach.name, label: nach.label, lat: nach.lat, lon: nach.lon, art: nach.art },
    hinweis: von.hinweis || "",
    zeit: zeit ? zeit.toISOString() : null, ankunft: Boolean(w.ankunft),
    modus: w.modus || "",
    luftlinie: Math.round(luft),
    auto, rad, fuss, oepnv: bahn,
    autoAlternativen: alternativen,
    vermeiden: { autobahn: Boolean(w.vermeiden?.autobahn), maut: Boolean(w.vermeiden?.maut), faehre: Boolean(w.vermeiden?.faehre) },
    radStandard: plus.radStandard(),
    google: google.googleBereit(),
    googleKarte: google.karteAn(),
  };
  e.sprechText = sprechText(e);
  ergebnisse.set(id, e);
  if (ergebnisse.size > 30) ergebnisse.delete(ergebnisse.keys().next().value);
  return e;
}

// ---------- Vorlesen ----------
// Haltestellen so, wie man sie spricht: "S+U Alexanderplatz Bhf (Berlin)" → "Alexanderplatz Bahnhof"
export function haltSprech(n) {
  return String(n || "").replace(/\s*\([^)]*\)/g, "").replace(/^(S\+U|S|U)\s+(?=\S)/, "")
    .replace(/\bHbf\b/g, "Hauptbahnhof").replace(/\bBhf\b/g, "Bahnhof").replace(/\bStr\b\.?/g, "Straße").trim();
}
function inMinuten(iso) {
  const min = Math.round((new Date(iso) - Date.now()) / 60000);
  if (min <= 0) return " – jetzt gleich";
  if (min === 1) return ", in einer Minute";
  return min < 60 ? `, in ${min} Minuten` : "";
}

function verbindungSatz(v, mitAlternative) {
  const fahrt = v.abschnitte.filter((a) => !a.fuss);
  const linien = [...new Set(fahrt.map((a) => a.linie))].slice(0, 3);
  const umst = v.umstiege === 0 ? "ohne Umsteigen" : v.umstiege === 1 ? "einmal umsteigen" : `${v.umstiege}-mal umsteigen`;
  const erste = v.erste;
  const hinweg = v.abschnitte[0]?.fuss ? v.abschnitte[0] : null;
  let s = "";
  if (hinweg && hinweg.dauer >= 180) s += `Losgehen um ${uhr(v.ab)} Uhr${inMinuten(v.ab)}. `;
  s += `Abfahrt um ${uhr(erste?.ab || v.ab)} Uhr${hinweg && hinweg.dauer >= 180 ? "" : inMinuten(erste?.ab || v.ab)}`;
  if (erste?.von && erste.von !== "Start") s += ` ab ${haltSprech(erste.von)}`;
  const gleis = String(erste?.gleis || "").replace(/\s*\([^)]*\)/g, "").trim();
  if (gleis) s += `, ${/^\d/.test(gleis) ? "Gleis " : ""}${gleis}`;
  s += ` mit ${linien.join(", dann ")}. Ankunft ${uhr(v.an)} Uhr, ${umst}, Dauer ${dauerText(v.dauer)}.`;
  if (erste?.verspaetung >= 3) s += ` Achtung, ${erste.verspaetung} Minuten Verspätung.`;
  if (v.ausfall) s += " Achtung, ein Teil fällt aus.";
  if (mitAlternative) s += ` Danach geht's um ${uhr(mitAlternative.erste?.ab || mitAlternative.ab)} Uhr.`;
  return s;
}

function radWie(r, gross_ = false) {
  const t = plus.RADTYPEN[r?.radTyp];
  const w = t && r.radTyp !== "trekking" ? t.wie : "mit dem Fahrrad";
  return gross_ ? w.charAt(0).toUpperCase() + w.slice(1) : w;
}
function hoehenText(r) {
  const h = r?.hoehe?.hoch;
  return h >= 60 ? `, ${h} Höhenmeter bergauf` : "";
}
const minDiff = (a, b) => Math.round((a - b) / 60);
/** 12 → "12 Minuten", 145 → "2 Stunden 25" */
const diffText = (min) => (min < 60 ? `${min} ${min === 1 ? "Minute" : "Minuten"}` : dauerText(min * 60));
/** Sätze fürs Auto: Dauer, Autobahnen, Staus der Autobahn GmbH, Vergleich ohne Autobahn */
function autoSaetze(e, ziel, ausfuehrlich) {
  const a = e.auto, out = [];
  const stau = a.verkehr ? Math.round((a.dauer - (a.dauerOhneStau || a.dauer)) / 60) : 0;
  const v = a.vermeiden || {};
  const wunsch = [v.autobahn ? "ohne Autobahn" : "", v.maut ? "ohne Maut" : "", v.faehre ? "ohne Fähre" : ""].filter(Boolean).join(" und ");
  const ueber = a.ueber ? `, über ${a.ueber}` : "";
  // Ohne Live-Verkehr: gemeldete Staus der Autobahn GmbH auf die Fahrzeit rechnen
  const plusMeldung = !a.verkehr && a.meldungVerz >= 3 ? a.meldungVerz * 60 : 0;
  const dauer = a.dauer + plusMeldung;
  out.push(`${ziel} brauchst du mit dem Auto${wunsch ? ` ${wunsch}` : ""} ${a.verkehr ? "gerade" : "etwa"} ${dauerText(dauer)} für ${kmText(a.distanz)}${ueber}.${stau >= 3 ? ` Davon sind ${stau} Minuten Verkehr.` : a.verkehr ? " Der Verkehr ist frei." : ""}${plusMeldung ? " Die gemeldeten Staus sind schon eingerechnet." : ""}`);
  if (a.vermeidenFehler) out.push(a.vermeidenFehler);
  if (Array.isArray(a.meldungen) && (a.autobahnen || []).length) {
    const satz = plus.meldungSatz(a.meldungen, a.meldungVerz);
    const wichtig = a.meldungen.some((x) => x.art !== "baustelle");
    if (wichtig || ausfuehrlich) out.push(satz);
  }
  const alt = (e.autoAlternativen || [])[0];
  if (alt?.dauer) {
    const d = minDiff(alt.dauer, a.dauer);
    if (alt.kurz === "schnellste" && d <= -3) out.push(`Mit Autobahn wärst du etwa ${diffText(-d)} schneller.`);
    else if (alt.kurz === "ohne_autobahn") {
      if (d <= 0) out.push(`Ohne Autobahn bist du sogar gleich schnell oder schneller, nämlich ${dauerText(alt.dauer)}.`);
      else if (d <= 10 || ausfuehrlich) out.push(`Ohne Autobahn wären es ${dauerText(alt.dauer)}, also ${diffText(d)} länger.`);
    }
  }
  if (a.maut && !v.maut) out.push("Achtung, auf der Strecke ist Maut fällig.");
  return out;
}

export function sprechText(e) {
  const ziel = e.nach.art === "heim" ? "Nach Hause" : `Nach ${haltSprech(e.nach.name)}`;
  const teile_ = [];
  const s = (r) => r && !r.fehler && !r.zuWeit && r.dauer;
  const vs = (e.oepnv.verbindungen || []).filter((v) => !v.ausfall);
  const v0 = vs[0] || e.oepnv.verbindungen?.[0];
  const m = e.modus;
  if (m === "oepnv") {
    if (v0) teile_.push(`${ziel} mit Bahn und Bus: ${verbindungSatz(v0, vs[1])}`);
    else teile_.push(`${ziel} habe ich gerade keine Bahn- oder Busverbindung gefunden.`);
    if (s(e.auto)) teile_.push(`Mit dem Auto wären es etwa ${dauerText(e.auto.dauer)}.`);
  } else if (m === "rad") {
    const r = e.rad, wie = radWie(r);
    if (s(r)) {
      teile_.push(`${ziel} brauchst du ${wie} etwa ${dauerText(r.dauer)}, das sind ${kmText(r.distanz)}${hoehenText(r)}.`);
      if (r.ruhig || r.flach) teile_.push(`Ich habe ${[r.ruhig ? "ruhige Wege mit wenig Autoverkehr" : "", r.flach ? "eine möglichst flache Strecke" : ""].filter(Boolean).join(" und ")} gewählt.`);
      if (r.hoehe?.steil >= 6) teile_.push(`Das steilste Stück hat ${String(r.hoehe.steil).replace(".", ",")} Prozent, nach etwa ${kmText(r.hoehe.steilNachKm * 1000)}.`);
      const wx = plus.wetterSatz(r.wetter, uhr);
      if (wx) teile_.push(wx);
    } else if (r?.zuWeit) teile_.push(`${ziel} ist es ${wie} zu weit, Luftlinie ${kmText(e.luftlinie)}.`);
    else teile_.push(`Die Strecke ${wie} konnte ich gerade nicht berechnen.`);
    if (s(e.auto)) teile_.push(`Mit dem Auto etwa ${dauerText(e.auto.dauer)}.`);
  } else if (m === "fuss") {
    const r = e.fuss;
    if (s(r)) teile_.push(`${ziel} brauchst du zu Fuß etwa ${dauerText(r.dauer)}, das sind ${kmText(r.distanz)}.`);
    else if (r?.zuWeit) teile_.push(`${ziel} ist es zu Fuß zu weit, Luftlinie ${kmText(e.luftlinie)}.`);
    else teile_.push("Die Strecke zu Fuß konnte ich gerade nicht berechnen.");
    if (s(e.auto)) teile_.push(`Mit dem Auto etwa ${dauerText(e.auto.dauer)}.`);
  } else {
    const nurAuto = m === "auto";
    if (s(e.auto)) teile_.push(...autoSaetze(e, ziel, nurAuto));
    else teile_.push(`${ziel} sind es Luftlinie ${kmText(e.luftlinie)}.`);
    if (v0) teile_.push(`Mit Bahn und Bus: ${verbindungSatz(v0)}`);
    if (!nurAuto && s(e.rad) && e.rad.dauer < 3 * 3600) teile_.push(`${radWie(e.rad, true)} ${dauerText(e.rad.dauer)}${hoehenText(e.rad)}.`);
    if (!nurAuto && s(e.fuss) && e.fuss.dauer < 90 * 60) teile_.push(`Zu Fuß ${dauerText(e.fuss.dauer)}.`);
  }
  if (e.hinweis) teile_.push("Ich rechne ab deiner Heimatstadt, die genaue Adresse kannst du im Routen-Fenster eintragen.");
  if (e.von.standortAlter) teile_.push(`Ich rechne ab deinem letzten Standort von ${standortSpeicher.alterText(e.von.standortAlter)}.`);
  return teile_.join(" ").replace(/\s+/g, " ").trim();
}

// ---------- Sprache verstehen ----------
function vorbereiten(text) {
  let t = String(text || "").toLowerCase()
    .replace(/[„“”"!?¿¡;]/g, " ")
    .replace(/(\D)[.,:](\D|$)/g, "$1 $2")
    .replace(/\s+/g, " ")
    .trim();
  t = t.replace(/^(hey |hallo |hi |ok |okay )?(friday|freitag|fraiday)( |$)/, "").trim();
  t = t.replace(/^(bitte |sag mal |sag mir |kannst du (mir )?(bitte )?(sagen |ausrechnen |berechnen |zeigen )?|zeig mir |rechne (mir )?(mal )?(aus )?)/, "").trim();
  return t;
}

const MODUS_WORT = [
  ["oepnv", /\b(mit )?(den |der |dem |die )?(öffis|oeffis|öffentlichen( verkehrsmitteln)?|oeffentlichen|öpnv|oepnv|bahn|zug|s-bahn|s bahn|u-bahn|u bahn|ubahn|sbahn|bus|tram|straßenbahn|strassenbahn|regionalbahn|ice|fernbus|nahverkehr)\b/],
  ["rad", /\b(mit )?(dem |meinem |einem )?(fahrrad|rad|bike|e-bike|ebike|e bike|pedelec|rennrad|mountainbike|mtb|trekkingrad|stadtrad|citybike|lastenrad)\b|\bradeln\b|\bradfahren\b|\bmit dem (velo|drahtesel)\b/],
  ["fuss", /\b(zu fuß|zu fuss|zufuß|laufen|gehen|spazieren|fußweg|fussweg)\b/],
  ["auto", /\b(mit )?(dem |meinem )?(auto|wagen|pkw|karre)\b|\bfahren mit dem auto\b/],
];

/** Erkennt einen Routen-Wunsch. → { nach, von?, modus?, zeit?, ankunft? } oder null */
export function erkenneRoute(text) {
  const t0 = vorbereiten(text);
  if (!t0 || t0.length > 140) return null;
  const AUSLOESER = U(/^(wie lange (brauche|brauch|bräuchte|braucht|fahre|fahr|dauert|geht)|wie lang (brauche|brauch|dauert)|wie komme ich|wie komm ich|wie kommen wir|wie weit ist es|wie weit ist|wie weit (bis|nach|zu|zum|zur)|wie viele kilometer|wieviele kilometer|wie viel kilometer|wann (fährt|faehrt|geht|kommt) (der|die|das|mein|meine)? ?(nächste|naechste)?|nächste (verbindung|bahn|zug|bus|s-bahn|u-bahn)|naechste (verbindung|bahn|zug|bus)|(eine |die |den )?(route|weg|strecke|verbindung|verbindungen|zugverbindung|zugverbindungen|busverbindung|bahnverbindung|fahrzeit|fahrtzeit|anfahrt|fahrplan)( berechnen| planen)? (nach|zu|zum|zur|bis|von|ins|in die|in den|an)|(berechne|plane|plan|such|suche|finde|zeig)( mir)? (die |eine |den )?([\p{L}-]+ ){0,3}(route|weg|verbindung|verbindungen|strecke|zugverbindung|fahrzeit|radroute|fahrradroute|radtour|fahrradtour|radstrecke|autoroute)|navigier(e)?( mich)? (nach|zu|zum|zur)|bring mich (nach|zu|zum|zur)|(fahrradroute|radroute|radtour|fahrradtour|radweg|autoroute|fahrradstrecke|radstrecke)( planen| berechnen)? (nach|zu|zum|zur|bis)|(mit dem |dem )?(fahrrad|rad|e-bike|ebike|rennrad|mountainbike|auto) (nach|zum|zur)|(wie ist der |gibt es |gibts |habe ich )?(verkehr|stau|staus|baustellen)( auf (dem|meinem) weg| unterwegs)? (nach|zu|zum|zur|bis))/);
  if (!AUSLOESER.test(t0)) return null;

  // v14.2.0: Wünsche ("ohne Autobahn", "mit dem E-Bike", "ruhige Strecke", "flach") erkennen und aus dem Satz nehmen
  const wunsch = plus.wuensche(t0);
  let t = plus.wunschWeg(t0);
  let modus = "";
  for (const [m, re] of MODUS_WORT) if (U(re).test(t0)) { modus = m; break; }
  if (!modus && (wunsch.ohneAutobahn || wunsch.ohneMaut || wunsch.ohneFaehre || /^(wie ist der |gibt es |gibts |habe ich )?(verkehr|stau|staus|baustellen)\b/.test(t0))) modus = "auto";
  if (!modus && (wunsch.radTyp || wunsch.flach || wunsch.ruhig)) modus = "rad";
  if (!modus && /\b(fahrrad|rad)(route|tour|strecke|weg)\b/.test(t0)) modus = "rad";
  if (!modus && /\bautoroute\b/.test(t0)) modus = "auto";

  // Zeit: "morgen um 8", "um 17 uhr", "heute abend"; "ankunft um 9" / "bis 9 uhr da sein" = ankommen
  let zeit = null, ankunft = false;
  const tag = findeTag(t), u = findeUhrzeit(t);
  if (u || tag) {
    const tg = tag?.tag || (() => { const h = teile(); return { y: h.y, m: h.m, d: h.d }; })();
    const h = u ? u.h : 8, mi = u ? u.mi : 0;
    let z = ortszeit(tg.y, tg.m, tg.d, h, mi);
    if (!tag && u && z.getTime() < Date.now() - 5 * 60000) z = new Date(z.getTime() + 86400000); // "um 7" ist schon vorbei → morgen
    if (tag?.plus > 0 || u) zeit = z;
    ankunft = U(/\b(ankunft|ankommen|da sein|dort sein|ankomme|spätestens|spaetestens)\b/).test(t);
    if (u) t = t.replace(u.match, " ");
    if (tag) t = t.replace(tag.match, " ");
  }

  // Füllwörter und Verkehrsmittel aus dem Satz nehmen
  const putzen = (s) => {
    let x = " " + s + " ";
    for (const [, re] of MODUS_WORT) x = x.replace(new RegExp(U(re).source, "gu"), " ");
    x = x.replace(U(/\b(am besten|am schnellsten|eigentlich|ungefähr|ungefaehr|ca|etwa|denn|noch|mal|bitte|jetzt|gerade|sofort|heute|von hier( aus)?|von zu ?hause( aus)?|aus|da sein|dort sein|ankommen|ankunft|spätestens|spaetestens|abends|morgens|früh|frueh|fahren|gehen|kommen|laufen|brauche|brauch|bräuchte|dauert|es|ich|wir|man|lange|mit|hin|dahin|dorthin|hin und zurück|in etwa|unterwegs)\b/g), " ");
    return x.replace(/\s+/g, " ").trim();
  };

  // Verkehrsmittel und Nebensätze ("wenn ich … ankommen will") vor dem Zerlegen entfernen,
  // sonst wird aus "zu Fuß zum Alexanderplatz" das Ziel "Fuß zum Alexanderplatz".
  for (const [, re] of MODUS_WORT) t = t.replace(new RegExp(U(re).source, "gu"), " ");
  t = t.replace(U(/\b(wenn|damit|weil|sodass|so dass|und dann|und zwar)\b.*$/), " ").replace(/\s+/g, " ").trim();

  // "von A nach B"
  let von = "", nach = "";
  const vn = t.match(U(/\bvon (.+?) (?:nach|zu|zum|zur|bis|ins|in die|in den|an den|an die) (.+)$/));
  const nv = t.match(U(/\b(?:nach|zu|zum|zur|bis|ins|in die|in den) (.+?) von (.+)$/));
  if (vn) { von = vn[1]; nach = vn[2]; } else if (nv) { nach = nv[1]; von = nv[2]; } else {
    const m = t.match(U(/\b(?:nach|zum|zur|zu|bis zum|bis zur|bis nach|bis|ins|in die|in den|an den|an die|an das)\s+(.+)$/));
    if (m) nach = m[1];
  }
  // Artikel vorne, "hause" bleibt
  nach = putzen(nach).replace(U(/^(dem|der|den|die|das|nach|zu)\s+/), "").replace(U(/\s+(nach|zu|zum|zur|an|hin)$/), "").trim();
  von = putzen(von).replace(U(/^(dem|der|den|die|das)\s+/), "").trim();
  if (/^(meiner |der )?arbeit$/.test(nach)) nach = "arbeit";
  if (!nach || nach.length < 2 || nach.length > 80) return null;
  if (U(/^(der timer|weihnachten|ostern|silvester|zum wochenende|wochenende|feierabend|zum urlaub)$/).test(nach)) return null;
  const vermeiden = wunsch.ohneAutobahn || wunsch.ohneMaut || wunsch.ohneFaehre ? { autobahn: Boolean(wunsch.ohneAutobahn), maut: Boolean(wunsch.ohneMaut), faehre: Boolean(wunsch.ohneFaehre) } : null;
  const rad = wunsch.radTyp || wunsch.ruhig || wunsch.flach ? { ...(wunsch.radTyp ? { typ: wunsch.radTyp } : {}), ...(wunsch.ruhig ? { ruhig: true } : {}), ...(wunsch.flach ? { flach: true } : {}) } : null;
  return { nach, ...(von ? { von } : {}), ...(modus ? { modus } : {}), ...(zeit ? { zeit: zeit.toISOString() } : {}), ...(ankunft ? { ankunft } : {}), ...(vermeiden ? { vermeiden } : {}), ...(rad ? { rad } : {}) };
}

const OEFFNEN = U(/^(öffne|oeffne|zeig|zeige|starte|start)( mir)?( das| den| die)? (routen|routenplaner|routen-werkzeug|routenwerkzeug|routen werkzeug|navigation|navi|verbindungen|fahrplan|fahrplanauskunft)( fenster| werkzeug)?$/);

/** Schnellbefehl für brain.js */
export async function quickCommand(text, opts = {}) {
  const t = vorbereiten(text);
  if (OEFFNEN.test(t)) return { answer: "Routen und Verbindungen sind offen. Wohin soll's gehen?", actions: ["routen"] };
  const w = erkenneRoute(text);
  if (!w) return null;
  try {
    const e = await plane({ ...w, standort: opts.standort });
    return { answer: e.sprechText, actions: ["routen", `route:${e.id}`] };
  } catch (err) {
    return { answer: err.message, actions: ["routen", `route_ziel:${encodeURIComponent(schoen(w.nach))}`] };
  }
}

// Für Claude (Werkzeug "route_planen")
export async function routeFuerClaude(input = {}) {
  const vermeiden = input.ohne_autobahn || input.ohne_maut || input.ohne_faehre ? { autobahn: Boolean(input.ohne_autobahn), maut: Boolean(input.ohne_maut), faehre: Boolean(input.ohne_faehre) } : null;
  const rad = input.rad_typ || input.ruhige_wege || input.flach ? { ...(plus.RADTYPEN[input.rad_typ] ? { typ: input.rad_typ } : {}), ...(input.ruhige_wege ? { ruhig: true } : {}), ...(input.flach ? { flach: true } : {}) } : null;
  const e = await plane({ nach: input.nach, von: input.von, modus: input.modus, zeit: input.zeit, ankunft: input.ankunft, vermeiden, rad });
  const kurz = (r) => (r?.dauer ? { dauer: dauerText(r.dauer), strecke: kmText(r.distanz), ...(r.verkehr ? { mit_live_verkehr: true, davon_stau_minuten: Math.max(0, Math.round((r.dauer - (r.dauerOhneStau || r.dauer)) / 60)) } : {}), ...(r.ueber ? { ueber: r.ueber } : {}) } : r?.zuWeit ? "zu weit" : "nicht verfügbar");
  return {
    von: e.von.label, nach: e.nach.label,
    ...(e.von.standortAlter ? { hinweis_start: `Start ist Boss' letzter bekannter Standort von ${standortSpeicher.alterText(e.von.standortAlter)}` } : {}),
    auto: kurz(e.auto), fahrrad: kurz(e.rad), zu_fuss: kurz(e.fuss),
    ...(e.auto?.autobahnen?.length ? { autobahnen: e.auto.autobahnen.map((a) => a.km ? `${a.ref} (${a.km} km)` : a.ref) } : {}),
    ...(Array.isArray(e.auto?.meldungen) ? { autobahn_meldungen: e.auto.meldungen.filter((m) => m.art !== "baustelle").slice(0, 6).map((m) => `${m.stauArt || m.art} ${m.strasse} ${m.abschnitt}${m.verz ? ` +${m.verz} min` : ""}`.trim()), baustellen_auf_strecke: e.auto.meldungen.filter((m) => m.art === "baustelle").length } : {}),
    ...(e.autoAlternativen?.[0]?.dauer ? { alternative: `${e.autoAlternativen[0].name}: ${dauerText(e.autoAlternativen[0].dauer)}, ${kmText(e.autoAlternativen[0].distanz)}` } : {}),
    ...(e.rad?.dauer ? { fahrrad_details: { typ: e.rad.radName || "Fahrrad", hoehenmeter_bergauf: e.rad.hoehe?.hoch ?? null, steilstes_stueck_prozent: e.rad.hoehe?.steil ?? null, wetter: e.rad.wetter ? plus.wetterSatz(e.rad.wetter, uhr) : null } } : {}),
    bahn_und_bus: (e.oepnv.verbindungen || []).slice(0, 3).map((v) => ({
      ab: uhr(v.ab), an: uhr(v.an), dauer: dauerText(v.dauer), umstiege: v.umstiege,
      linien: v.abschnitte.filter((a) => !a.fuss).map((a) => `${a.linie}${a.richtung ? ` → ${a.richtung}` : ""} (${a.von} ${uhr(a.ab)}${a.gleisAb ? `, Gleis ${a.gleisAb}` : ""})`),
    })),
    hinweis: "Das Dashboard zeigt die Route jetzt im Fenster Routen & Verbindungen.",
    _route_id: e.id,
  };
}
