// Orts-Dossier (v4.10.0) – Kevins Wunsch: „Friday, zeig mir den Flughafen BER“ → Friday erkennt Objekt und Typ,
// fragt selbstständig die passenden öffentlichen Quellen ab, rechnet, vergleicht und zeigt ein Dossier
// (Karte, Angaben, Technik, Bilder, Bildvergleich, Bericht, Quellen, Datenqualität). Seit v5.9.0 ohne eigenen Reiter:
// die Überwachung im Globus (globus-fokus.js) nutzt das Dossier für Beschreibung und Angaben.
//
// Aufbau (universell): dossier/typen.js beschreibt Objekttypen als Daten, dossier/quellen.js holt die Daten,
// dossier/bilder.js die Satellitenbilder, dossier/analyse.js wertet aus, dossier/export.js exportiert.
// Ein neuer Objekttyp = ein Eintrag in typen.js – kein neues Modul.
//
// Grenzen: nur öffentliche Daten auf Lexikon-/Kartenniveau, keine Personen, keine Sicherheits-/Schwachstellen-Auswertung,
// fehlende Angaben werden gekennzeichnet und nie geschätzt. Alles wird auf dem Mac verarbeitet und gespeichert.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { DATA_DIR } from "./config.js";
import { PROFILE, ALLGEMEIN, erkenneTyp, typAusWort, typAusEndung } from "./dossier/typen.js";
import * as Q from "./dossier/quellen.js";
import { istTestModus } from "./dossier/netz.js";
import { bildKatalog, holeBild, bildAdresse, BILD_QUELLEN } from "./dossier/bilder.js";
import { fehlendeAngaben, vergleiche, qualitaet, bericht, sprechtext, aenderungen } from "./dossier/analyse.js";
import { alsMarkdown, alsHtml, alsGeoJson } from "./dossier/export.js";
import { flaeche, umfang, flaecheText, laengeText, abstand, bildAusschnitt, bboxUm, zahl } from "./dossier/geo.js";

export const ORDNER = path.join(DATA_DIR, "dossiers");
const MAX_FLAECHE_FUER_ZAEHLUNG = 25000 * 1e6; // größer als ~25.000 km² → keine Overpass-Zählung (zu schwer)

// ---------------------------------------------------------------- Speicher
const pfad = (id) => path.join(ORDNER, `${String(id).replace(/[^a-z0-9-]/g, "")}.json`);
export function lade(id) { try { return JSON.parse(fs.readFileSync(pfad(id), "utf8")); } catch { return null; } }
export function speichere(d) {
  fs.mkdirSync(ORDNER, { recursive: true });
  const p = pfad(d.id);
  fs.writeFileSync(p + ".tmp", JSON.stringify(d));
  fs.renameSync(p + ".tmp", p);
  return d;
}
export function liste() {
  let dateien = [];
  try { dateien = fs.readdirSync(ORDNER).filter((f) => f.endsWith(".json")); } catch { return []; }
  return dateien.map((f) => lade(f.replace(/\.json$/, ""))).filter(Boolean)
    .map((d) => ({ id: d.id, name: d.name, typ: d.typ, aktualisiert: d.aktualisiert, erstellt: d.erstellt, qualitaet: d.qualitaet?.wert ?? null, stufe: d.qualitaet?.stufe, auto: d.auto, ort: { lat: d.ort.lat, lon: d.ort.lon } }))
    .sort((a, b) => String(b.aktualisiert).localeCompare(String(a.aktualisiert)));
}
export function loesche(id) { try { fs.unlinkSync(pfad(id)); return true; } catch { return false; } }
const slug = (s) => String(s || "ort").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "ort";

// ---------------------------------------------------------------- Wunsch verstehen
const VORSPANN = /^(?:(?:friday|hey friday|ok friday)[,!.]?\s+)?(?:bitte\s+)?(?:(?:zeige|zeig)(?:\s+mir)?|öffne|oeffne|suche|such|finde|analysiere|recherchiere|untersuche|prüfe|pruefe|was weißt du über|was weisst du ueber|was ist|wo ist|wo liegt|infos?\s+(?:über|ueber|zu)|informationen\s+(?:über|ueber|zu)|(?:erstell|erstelle|mach|mache|bau|baue)(?:\s+mir)?\s+(?:ein|das)\s+dossier\s+(?:über|ueber|zu|von|für|fuer)|dossier\s+(?:über|ueber|zu|von|für|fuer)?|steckbrief\s+(?:von|zu|für|fuer))?\s*(?:mal\s+)?(?:alles\s+(?:über|ueber|zu)\s+)?(?:den|die|das|dem|der)?\s*/i;
export function zerlege(text) {
  const roh = String(text || "").trim().replace(/[?!.]+$/, "");
  // v11.9.3: „zeige mir IKEA Lichtenberg im Lage Zentrum“ – Fenster-Angabe am Ende gehört nicht zum Ort
  const ohne = roh.replace(VORSPANN, "").replace(/\s+(?:im|in dem|auf dem|auf der|in der)\s+(?:lage\s*-?\s*zentrum|weltgeschehen|globus|karte|weltkarte)$/i, "").replace(/\s+(bitte|an|mal)$/i, "").trim();
  // „B E R“ → „BER“ (Sprache buchstabiert Codes)
  const kompakt = ohne.replace(/\b([A-Za-z])\s(?=[A-Za-z]\b)/g, "$1");
  const woerter = kompakt.split(/\s+/);
  let profil = null, typWort = "";
  for (const w of woerter) { const p = typAusWort(w.replace(/[^\p{L}\d-]/gu, "")); if (p) { profil = p; typWort = w; break; } }
  let endung = false;
  if (!profil) for (const w of woerter) { const p = typAusEndung(w.replace(/[^\p{L}\d-]/gu, "")); if (p) { profil = p; endung = true; break; } }
  const name = profil && !endung && woerter.length > 1 ? woerter.filter((w) => w !== typWort).join(" ") : kompakt;
  const codeM = kompakt.match(/\b([A-Z]{3,4})\b/) || (profil?.id === "flughafen" && /^[a-z]{3,4}$/i.test(name) ? [null, name.toUpperCase()] : null);
  return { anfrage: kompakt, name: name.trim(), profil, typWort, endung, code: codeM ? codeM[1] : null };
}

// ---------------------------------------------------------------- Objekt finden
function bboxAus(nom) {
  const b = (nom?.boundingbox || []).map(Number);
  return b.length === 4 && b.every(Number.isFinite) ? [b[2], b[0], b[3], b[1]] : null; // [w,s,e,n]
}
function punktzahl(t, w, oa) {
  let p = (Number(t.importance) || 0) * 10;
  const typ = erkenneTyp({ osmKlasse: t.category || t.class, osmTyp: t.type, tags: t.extratags || {} });
  if (w.profil && typ.id === w.profil.id) p += 30;
  if (w.code && (t.extratags?.iata === w.code || t.extratags?.icao === w.code)) p += 60;
  if (oa && abstand({ lat: Number(t.lat), lon: Number(t.lon) }, { lat: Number(oa.flughafen.latitude_deg), lon: Number(oa.flughafen.longitude_deg) }) < 5000) p += 25;
  if (t.extratags?.wikidata) p += 3;
  return p;
}

export async function findeObjekt(w, notiz = () => {}) {
  let oa = null;
  if (w.code && (!w.profil || w.profil.id === "flughafen")) {
    notiz("ourairports", "läuft", `Flughafen-Code ${w.code} nachschlagen`);
    try { oa = await Q.ourairportsFinde({ code: w.code }); notiz("ourairports", oa ? "ok" : "leer"); } catch (e) { notiz("ourairports", "fehler", e.message); }
  }
  const versuche = [...new Set([oa?.flughafen?.name, w.anfrage, w.profil ? w.name : null].filter((x) => x && x.length >= 2))];
  let beste = null, bestP = -1, nomZeit = null, netzFehler = 0, antworten = 0, letzterFehler = "";
  notiz("nominatim", "läuft", "Ort in OpenStreetMap suchen");
  // v6.7.0 – Kevin: „Friday sagt oft, OpenStreetMap habe die Stadt nicht gefunden.“ Ursache: ein Netzfehler
  // (Nominatim drosselt, 429/503, Zeitüberschreitung) wurde wie „nicht gefunden“ behandelt. Jetzt: einmal
  // nachfassen, dann Photon (gleiche OSM-Daten, verzeiht Hörfehler), und ein echter Ausfall wird ehrlich gemeldet.
  const sucheMit = async (fn, v) => {
    for (let versuch = 0; versuch < 2; versuch++) {
      try { const r = await fn(v); antworten += 1; return r; } catch (e) {
        netzFehler += 1; letzterFehler = e.message;
        if (versuch === 0 && (!e.status || e.status === 429 || e.status >= 500)) { await new Promise((ok) => setTimeout(ok, istTestModus() ? 0 : 1500)); continue; }
        return null;
      }
    }
    return null;
  };
  for (const v of versuche) {
    const r = await sucheMit(Q.nominatimSuche, v);
    if (!r) { notiz("nominatim", "fehler", letzterFehler); continue; }
    nomZeit = r.zeit;
    for (const t of r.treffer) { const p = punktzahl(t, w, oa); if (p > bestP) { bestP = p; beste = t; } }
    if (beste && (bestP >= 30 || !w.profil)) break;
  }
  if (!beste && !oa) {
    const r = await sucheMit(Q.photonSuche, w.anfrage);
    for (const t of r?.treffer || []) { const p = punktzahl(t, w, oa); if (p > bestP) { bestP = p; beste = t; } }
  }
  let qid = beste?.extratags?.wikidata || null;
  if (!beste && !oa) {
    // Letzter Versuch: Wikidata-Suche (findet auch Namen, die OSM anders schreibt)
    try {
      const r = await Q.wikidataSuche(w.name || w.anfrage);
      for (const t of r.treffer.slice(0, 5)) {
        try {
          const e = await Q.wikidataAngaben(t.id);
          if (e.koordinaten) { qid = t.id; return { quelle: "wikidata", lat: e.koordinaten.lat, lon: e.koordinaten.lon, name: e.label, qid, wd: e, nominatim: null, oa: null, nomZeit }; }
        } catch (err) { if (err.verboten) throw err; }
      }
    } catch (e) { if (e.verboten) throw e; netzFehler += 1; }
    notiz("nominatim", "leer");
    if (!antworten && netzFehler) throw Object.assign(new Error(`OpenStreetMap antwortet gerade nicht (${letzterFehler || "keine Verbindung"}). Das liegt nicht an dir, ich versuche es gleich noch einmal.`), { status: 503 });
    return null;
  }
  if (beste) {
    notiz("nominatim", "ok");
    return { quelle: "nominatim", lat: Number(beste.lat), lon: Number(beste.lon), name: beste.namedetails?.["name:de"] || beste.name || w.anfrage, qid, nominatim: beste, oa, nomZeit };
  }
  const f = oa.flughafen;
  return { quelle: "ourairports", lat: Number(f.latitude_deg), lon: Number(f.longitude_deg), name: f.name, qid: null, nominatim: null, oa, nomZeit };
}

// ---------------------------------------------------------------- OSM-Tags → Angaben
const OSM_FELDER = [
  ["ele", "hoehe", "Höhe über Meer", (v) => `${v.replace(/\s*m$/, "")} m`, (v) => parseFloat(v)],
  ["operator", "betreiber", "Betreiber"], ["iata", "iata", "IATA-Code"], ["icao", "icao", "ICAO-Code"],
  ["opening_date", "eroeffnet", "Eröffnet"], ["start_date", "gegruendet", "Gebaut / in Betrieb seit"], ["website", "webseite", "Offizielle Webseite"],
  ["population", "einwohner", "Einwohner", (v) => zahl(Number(v)), (v) => Number(v)], ["maxspeed", "tempo", "Tempolimit", (v) => (/^\d+$/.test(v) ? `${v} km/h` : v)],
  ["lanes", "spuren", "Fahrstreifen"], ["surface", "belag", "Belag", (v) => Q.belagText(v) || v], ["ref", "nummer", "Nummer / Kennung"],
  ["height", "hoehe_bauwerk", "Höhe (Bauwerk)", (v) => `${v.replace(/\s*m$/, "")} m`, (v) => parseFloat(v)], ["building:levels", "etagen", "Stockwerke"],
  ["plant:output:electricity", "leistung", "Installierte Leistung"], ["plant:source", "energietraeger", "Energieträger"], ["generator:source", "energietraeger", "Energieträger"],
  ["railway:station_category", "kategorie", "Bahnhofskategorie"], ["bridge:structure", "bauart", "Bauart", (v) => ({ suspension: "Hängebrücke", "cable-stayed": "Schrägseilbrücke", beam: "Balkenbrücke", arch: "Bogenbrücke", truss: "Fachwerkbrücke", viaduct: "Viadukt", simple_suspension: "einfache Hängebrücke", floating: "Pontonbrücke" }[v] || v)], ["heritage", "denkmal", "Denkmalschutz (Stufe)"],
  ["industrial", "branche", "Branche"], ["protect_class", "schutzstatus", "Schutzklasse"], ["width", "breite", "Breite", (v) => `${v.replace(/\s*m$/, "")} m`, (v) => parseFloat(v)],
  ["length", "laenge", "Länge", (v) => `${v.replace(/\s*m$/, "")} m`, (v) => parseFloat(v)], ["depth", "tiefe", "Tiefe", (v) => `${v.replace(/\s*m$/, "")} m`, (v) => parseFloat(v)],
  ["building", "nutzung", "Gebäudeart", (v) => (v === "yes" ? "" : v)], ["amenity", "nutzung", "Einrichtung"], ["seamark:harbour:category", "kategorie", "Hafenart"],
];
function osmAngaben(tags, zeit, quelle) {
  const out = [];
  for (const [k, feld, label, fmt, num] of OSM_FELDER) {
    const v = tags?.[k];
    if (!v || out.some((a) => a.feld === feld)) continue;
    const wert = fmt ? fmt(String(v)) : String(v);
    if (!wert) continue;
    const roh = num ? num(String(v)) : null;
    out.push({ feld, label, wert, quelle, zeit, stand: k === "population" && tags["population:date"] ? `Stand ${tags["population:date"]}` : null, roh: Number.isFinite(roh) ? roh : null, einheit: num && k !== "population" ? "m" : "" });
  }
  return out;
}

// ---------------------------------------------------------------- Tabellen je Typ
const normRef = (s) => String(s || "").toUpperCase().replace(/\s/g, "").split("/").sort().join("/");
function bahnenTabelle(oa, osm) {
  const osmB = osm?.merkmale?.bahnen?.elemente || [];
  const zeilen = [];
  const benutzt = new Set();
  for (const b of oa?.bahnen || []) {
    let o = osmB.find((x) => normRef(x.tags.ref) === normRef(b.bezeichnung));
    if (!o && b.enden) o = osmB.filter((x) => !benutzt.has(x.osm) && x.geometrie?.type === "LineString").sort((x, y) => abstand({ lon: x.geometrie.coordinates[0][0], lat: x.geometrie.coordinates[0][1] }, { lon: b.enden[0][0], lat: b.enden[0][1] }) - abstand({ lon: y.geometrie.coordinates[0][0], lat: y.geometrie.coordinates[0][1] }, { lon: b.enden[0][0], lat: b.enden[0][1] }))[0];
    if (o) benutzt.add(o.osm);
    zeilen.push({
      bezeichnung: b.bezeichnung || o?.tags?.ref || "–", laengeM: b.laengeM, breiteM: b.breiteM, belag: b.belag || Q.belagText(o?.tags?.surface), beleuchtet: b.beleuchtet ? "ja" : "–",
      osmLaengeM: o?.laengeM ?? null, laenge: b.laengeM ? laengeText(b.laengeM) : "–", breite: b.breiteM ? `${zahl(b.breiteM)} m` : o?.tags?.width ? `${o.tags.width} m` : "–",
      osmLaenge: o?.laengeM ? laengeText(o.laengeM) : "–", kurs: b.kurs != null ? `${b.kurs}°` : o?.kurs != null ? `${o.kurs}°` : "–",
      _geo: o?.geometrie || (b.enden ? { type: "LineString", coordinates: b.enden } : null),
    });
  }
  for (const o of osmB) {
    if (benutzt.has(o.osm)) continue;
    zeilen.push({ bezeichnung: o.tags.ref || "ohne Kennung", laengeM: null, breiteM: o.tags.width ? parseFloat(o.tags.width) : null, belag: Q.belagText(o.tags.surface), beleuchtet: "–", osmLaengeM: o.laengeM, laenge: "–", breite: o.tags.width ? `${o.tags.width} m` : "–", osmLaenge: laengeText(o.laengeM), kurs: o.kurs != null ? `${o.kurs}°` : "–", _geo: o.geometrie });
  }
  return {
    id: "bahnen", titel: "Start- und Landebahnen", quellen: [oa ? "ourairports" : null, osmB.length ? "osm" : null].filter(Boolean),
    anzahlOa: oa ? oa.bahnen.length : null, anzahlOsm: osm?.merkmale?.bahnen ? osmB.length : null,
    spalten: [{ id: "bezeichnung", titel: "Bahn" }, { id: "laenge", titel: "Länge (gemeldet)" }, { id: "breite", titel: "Breite" }, { id: "belag", titel: "Belag" }, { id: "kurs", titel: "Richtung" }, { id: "beleuchtet", titel: "Befeuert" }, { id: "osmLaenge", titel: "Länge (Karte gemessen)" }],
    zeilen,
  };
}
function merkmalTabellen(profil, osm) {
  const out = [];
  for (const m of profil.merkmale || []) {
    const e = osm?.merkmale?.[m.id];
    if (!e || m.zaehlen || m.id === "bahnen" || !e.elemente.length) continue;
    const zeilen = e.elemente.map((x) => ({
      name: x.tags.name || x.tags.ref || x.tags["name:de"] || "ohne Namen", art: x.tags.building || x.tags.aeroway || x.tags.railway || x.tags.highway || x.tags.power || "",
      groesse: x.flaecheM2 ? flaecheText(x.flaecheM2) : x.laengeM ? laengeText(x.laengeM) : "–", _geo: x.geometrie,
    }));
    out.push({ id: m.id, titel: m.name, quellen: ["osm"], spalten: [{ id: "name", titel: "Name" }, { id: "art", titel: "Art" }, { id: "groesse", titel: "Größe (aus Karte)" }], zeilen });
  }
  return out;
}

// ---------------------------------------------------------------- Dossier bauen
/**
 * Baut ein Dossier. fortschritt(schritte) bekommt laufend den Stand der Quellen.
 * @returns {Promise<object>} gespeichertes Dossier
 */
export async function erstelle(anfrage, { fortschritt = () => {}, vorher = null } = {}) {
  const jetzt = () => new Date().toISOString();
  const schritte = new Map();
  const notiz = (id, status, text) => {
    const s = schritte.get(id) || { id, name: Q.QUELLEN_INFO[id]?.name || id };
    Object.assign(s, { status, ...(text ? { text } : {}) });
    schritte.set(id, s);
    try { fortschritt([...schritte.values()]); } catch { /* Anzeige egal */ }
  };
  const w = typeof anfrage === "string" ? zerlege(anfrage) : anfrage;
  if (!w.anfrage) throw Object.assign(new Error("Welchen Ort oder welches Objekt soll ich untersuchen?"), { status: 400 });

  const fund = vorher?.ort ? { quelle: vorher.ort.quelle, lat: vorher.ort.lat, lon: vorher.ort.lon, name: vorher.name, qid: vorher.ort.wikidata, nominatim: vorher.ort.osm ? { osm_type: vorher.ort.osm.typ, osm_id: vorher.ort.osm.id, extratags: {} } : null, oa: null }
    : await findeObjekt(w, notiz);
  if (!fund) throw Object.assign(new Error(`„${w.anfrage}“ finde ich auf keiner Karte.`), { status: 404 });

  const quellen = [];
  const quelleEintrag = (id, status, extra = {}) => { const i = quellen.findIndex((x) => x.id === id); const e = { id, ...Q.QUELLEN_INFO[id], status, zeit: extra.zeit || jetzt(), ...extra }; if (i >= 0) quellen[i] = e; else quellen.push(e); };
  const angaben = [];
  const punkte = [];

  // 1) OSM-Grunddaten mit Fläche
  let nom = fund.nominatim, geometrie = null, bbox = null, osmRef = null;
  if (nom?.osm_type && nom?.osm_id) {
    notiz("nominatim", "läuft", "Umriss und Adresse laden");
    try {
      const det = await Q.nominatimDetails(nom.osm_type, nom.osm_id);
      if (det.treffer) nom = { ...nom, ...det.treffer, extratags: { ...(nom.extratags || {}), ...(det.treffer.extratags || {}) } };
      quelleEintrag("nominatim", "ok", { zeit: det.zeit });
      notiz("nominatim", "ok");
    } catch (e) { quelleEintrag("nominatim", nom ? "ok" : "fehler", { hinweis: `Umriss nicht geladen: ${e.message}` }); notiz("nominatim", "fehler", e.message); }
    geometrie = nom.geojson && ["Polygon", "MultiPolygon", "LineString", "MultiLineString"].includes(nom.geojson.type) ? nom.geojson : null;
    bbox = bboxAus(nom);
    osmRef = { typ: nom.osm_type, id: nom.osm_id, link: `https://www.openstreetmap.org/${nom.osm_type}/${nom.osm_id}` };
    punkte.push({ quelle: "nominatim", lat: Number(nom.lat), lon: Number(nom.lon) });
  }
  const lat = Number(nom?.lat ?? fund.lat), lon = Number(nom?.lon ?? fund.lon);

  // 2) Wikidata
  let wd = fund.wd || null;
  const qid = fund.qid || nom?.extratags?.wikidata || null;
  if (!wd && qid) {
    notiz("wikidata", "läuft", "Lexikon-Daten (Wikidata) laden");
    try { wd = await Q.wikidataAngaben(qid); notiz("wikidata", "ok"); }
    catch (e) { if (e.verboten) throw Object.assign(e, { status: 403 }); notiz("wikidata", "fehler", e.message); quelleEintrag("wikidata", "fehler", { hinweis: e.message }); }
  }
  if (wd) {
    angaben.push(...wd.angaben);
    quelleEintrag("wikidata", "ok", { zeit: wd.zeit, stand: wd.stand ? wd.stand.slice(0, 10) : null, url: `https://www.wikidata.org/wiki/${wd.qid}` });
    if (wd.koordinaten) punkte.push({ quelle: "wikidata", ...wd.koordinaten });
  } else if (!quellen.some((x) => x.id === "wikidata")) quelleEintrag("wikidata", "leer", { hinweis: "kein Wikidata-Eintrag verknüpft" });

  // 3) Typ bestimmen (Wikidata-Klasse > OSM-Klasse > Wunsch-Wort)
  const tags = nom?.extratags || {};
  let profil = erkenneTyp({ osmKlasse: nom?.category || nom?.class || "", osmTyp: nom?.type || "", wdKlassen: wd?.klassen || [], tags, wort: w.typWort });
  if (profil.id === "allgemein" && fund.oa) profil = PROFILE[0];
  notiz("typ", "ok", `${profil.name}`);

  // 4) Parallel: Wikipedia, OSM-Merkmale, OurAirports, Commons-Foto, Umfeld
  const flaecheM2 = geometrie ? flaeche(geometrie) : 0;
  const zuGross = flaecheM2 > MAX_FLAECHE_FUER_ZAEHLUNG || (bbox && (bbox[2] - bbox[0]) * (bbox[3] - bbox[1]) > 4);
  const objekt = { osmTyp: osmRef?.typ, osmId: osmRef?.id, lat, lon, bbox: bbox || bboxUm(lat, lon, profil.umkreis || 300), geometrie, name: nom?.name || fund.name, umkreis: profil.umkreis };
  const [wiki, osm, oa, foto, uf] = await Promise.all([
    (async () => {
      const t = wd?.wiki || (tags.wikipedia ? { sprache: tags.wikipedia.split(":")[0], titel: tags.wikipedia.split(":").slice(1).join(":") } : null);
      if (!t) { quelleEintrag("wikipedia", "leer", { hinweis: "kein Artikel verknüpft" }); return null; }
      notiz("wikipedia", "läuft", "Lexikon-Artikel lesen");
      try { const r = await Q.wikipediaKurz(t.titel, t.sprache); quelleEintrag("wikipedia", r ? "ok" : "leer", { zeit: r?.zeit, stand: r?.stand ? r.stand.slice(0, 10) : null, url: r?.link }); notiz("wikipedia", r ? "ok" : "leer"); return r; }
      catch (e) { quelleEintrag("wikipedia", "fehler", { hinweis: e.message }); notiz("wikipedia", "fehler", e.message); return null; }
    })(),
    (async () => {
      if (profil.eingeschraenkt || !(profil.merkmale?.length || osmRef)) { quelleEintrag("osm", "leer", { hinweis: profil.eingeschraenkt ? "bei diesem Objekt bewusst nicht abgefragt" : "keine Merkmale für diesen Typ" }); return null; }
      if (zuGross) { quelleEintrag("osm", "leer", { hinweis: "Gebiet zu groß für eine Zählung über Overpass" }); return null; }
      notiz("osm", "läuft", "Kartenmerkmale zählen (Overpass)");
      try { const r = await Q.osmMerkmale(profil, objekt); quelleEintrag("osm", "ok", { zeit: r.zeit, hinweis: r.server ? `Server: ${new URL(r.server).hostname}` : null }); notiz("osm", "ok"); return r; }
      catch (e) { quelleEintrag("osm", "fehler", { hinweis: `Overpass gerade nicht erreichbar (${e.message})` }); notiz("osm", "fehler", e.message); return null; }
    })(),
    (async () => {
      if (profil.id !== "flughafen") return null;
      if (fund.oa) { quelleEintrag("ourairports", "ok", { zeit: fund.oa.zeit, stand: fund.oa.zeit.slice(0, 10) }); return fund.oa; }
      notiz("ourairports", "läuft", "Flughafen-Datenbank (lokal) durchsuchen");
      try {
        const code = tags.iata || tags.icao || wd?.angaben.find((a) => a.feld === "icao")?.wert || null;
        const r = await Q.ourairportsFinde({ code, lat, lon });
        quelleEintrag("ourairports", r ? "ok" : "leer", { zeit: r?.zeit, stand: r?.zeit?.slice(0, 10) }); notiz("ourairports", r ? "ok" : "leer"); return r;
      } catch (e) { quelleEintrag("ourairports", "fehler", { hinweis: e.message }); notiz("ourairports", "fehler", e.message); return null; }
    })(),
    (async () => {
      if (!wd?.bild) return null;
      try { const r = await Q.commonsBild(wd.bild); quelleEintrag("commons", r ? "ok" : "leer", { zeit: r?.zeit }); return r; }
      catch (e) { quelleEintrag("commons", "fehler", { hinweis: e.message }); return null; }
    })(),
    (async () => {
      notiz("umfeld", "läuft", "Öffentliche Ereignisse und Wetter");
      try {
        const r = await Q.umfeld(lat, lon);
        quelleEintrag("usgs", r.fehler.some((x) => x.startsWith("USGS")) ? "fehler" : "ok", { zeit: r.bebenZeit || r.zeit });
        quelleEintrag("openmeteo", r.wetter ? "ok" : "fehler", { zeit: r.wetter?.abgerufen || r.zeit, stand: r.wetter?.zeit || null });
        notiz("umfeld", "ok"); return r;
      } catch (e) { notiz("umfeld", "fehler", e.message); return null; }
    })(),
  ]);

  // 5) Angaben aus OSM, OurAirports und eigenen Rechnungen
  const zeitNom = quellen.find((x) => x.id === "nominatim")?.zeit || jetzt();
  for (const a of osmAngaben({ ...tags, ...(osm?.selbst || {}) }, osm?.zeit || zeitNom, osm?.selbst && Object.keys(osm.selbst).length ? "osm" : "nominatim")) {
    // Wikidata hat Vorrang beim Anzeigen; Zahlen bleiben trotzdem für den Abgleich drin
    if (angaben.some((x) => x.feld === a.feld && x.quelle === "wikidata") && !Number.isFinite(a.roh)) continue;
    angaben.push(a);
  }
  if (oa) {
    const f = oa.flughafen;
    const add = (feld, label, wert, extra = {}) => wert && angaben.push({ feld, label, wert: String(wert), quelle: "ourairports", zeit: oa.zeit, stand: `Datei vom ${oa.zeit.slice(0, 10)}`, ...extra });
    add("iata", "IATA-Code", f.iata_code); add("icao", "ICAO-Code", f.icao_code || f.ident);
    if (f.elevation_ft) add("hoehe", "Höhe über Meer", `${zahl(Number(f.elevation_ft) * 0.3048)} m (${zahl(Number(f.elevation_ft))} ft)`, { roh: Number(f.elevation_ft) * 0.3048, einheit: "m" });
    add("flughafenart", "Flughafen-Klasse", { large_airport: "großer Flughafen", medium_airport: "mittlerer Flughafen", small_airport: "kleiner Flugplatz", heliport: "Hubschrauberlandeplatz", seaplane_base: "Wasserflugplatz" }[f.type] || f.type);
    add("linienverkehr", "Linienflüge", f.scheduled_service === "yes" ? "ja" : "nein");
    if (!angaben.some((a) => a.feld === "webseite")) add("webseite", "Offizielle Webseite", f.home_link);
    punkte.push({ quelle: "ourairports", lat: Number(f.latitude_deg), lon: Number(f.longitude_deg) });
  }
  if (flaecheM2 > 0) angaben.push({ feld: "flaeche", label: "Fläche (aus Kartenumriss berechnet)", wert: flaecheText(flaecheM2), quelle: "friday", basis: ["nominatim"], zeit: zeitNom, roh: flaecheM2, einheit: "m²", stand: "Umriss aus OpenStreetMap" });
  const umf = geometrie ? umfang(geometrie) : 0;
  if (umf > 0) angaben.push({ feld: geometrie.type.includes("Line") ? "laenge" : "umfang", label: geometrie.type.includes("Line") ? "Länge (aus Kartenlinie gemessen)" : "Umfang (aus Kartenumriss)", wert: laengeText(umf), quelle: "friday", basis: ["nominatim"], zeit: zeitNom, roh: umf, einheit: "m" });
  const ew = angaben.find((a) => a.feld === "einwohner" && Number.isFinite(a.roh));
  const fl = angaben.find((a) => a.feld === "flaeche" && a.quelle === "wikidata" && Number.isFinite(a.roh)) || angaben.find((a) => a.feld === "flaeche" && Number.isFinite(a.roh));
  if (ew && fl) {
    const km2 = fl.einheit === "km²" ? fl.roh : fl.einheit === "ha" ? fl.roh / 100 : fl.roh / 1e6;
    if (km2 > 0) angaben.push({ feld: "dichte", label: "Einwohnerdichte (berechnet)", wert: `${zahl(ew.roh / km2)} Einwohner je km²`, quelle: "friday", basis: [ew.quelle, fl.quelle], zeit: jetzt(), roh: ew.roh / km2 });
  }
  for (const m of Object.values(osm?.merkmale || {})) {
    if (m.id === "anlagen" && m.anzahl) angaben.push({ feld: "anlagen", label: "Einzelanlagen (in OSM)", wert: zahl(m.anzahl), quelle: "osm", zeit: osm.zeit, roh: m.anzahl });
    if (m.id === "bahnsteige" && m.anzahl) angaben.push({ feld: "bahnsteige", label: "Bahnsteige (in OSM)", wert: zahl(m.anzahl), quelle: "osm", zeit: osm.zeit, roh: m.anzahl });
    if (m.id === "anleger" && m.anzahl) angaben.push({ feld: "anleger", label: "Anleger/Piers (in OSM)", wert: zahl(m.anzahl), quelle: "osm", zeit: osm.zeit, roh: m.anzahl });
    if (m.id === "abschnitte" && m.elemente.length) {
      const sum = m.elemente.reduce((s, e) => s + (e.laengeM || 0), 0);
      if (sum) angaben.push({ feld: "laenge", label: "Länge im Umkreis (Summe der Kartenabschnitte)", wert: laengeText(sum), quelle: "friday", basis: ["osm"], zeit: osm.zeit, roh: sum, einheit: "m" });
      const t0 = m.elemente[0].tags;
      for (const a of osmAngaben(t0, osm.zeit, "osm")) if (!angaben.some((x) => x.feld === a.feld)) angaben.push(a);
    }
    if (m.id === "fahrbahnen" && m.elemente.length) {
      const l = Math.max(...m.elemente.map((e) => e.laengeM || 0));
      if (l) angaben.push({ feld: "laenge", label: "Länge (längster Brückenabschnitt in der Karte)", wert: laengeText(l), quelle: "friday", basis: ["osm"], zeit: osm.zeit, roh: l, einheit: "m" });
    }
  }
  // Ort/Land aus Nominatim nur, wenn Wikidata nichts sagt
  const adr = nom?.address || {};
  if (!angaben.some((a) => a.feld === "land") && adr.country) angaben.push({ feld: "land", label: "Land", wert: adr.country, quelle: "nominatim", zeit: zeitNom });
  const gem = adr.city || adr.town || adr.village || adr.municipality || adr.county;
  if (!angaben.some((a) => a.feld === "verwaltung") && gem) angaben.push({ feld: "verwaltung", label: "Liegt in", wert: [gem, adr.state].filter(Boolean).join(", "), quelle: "nominatim", zeit: zeitNom });
  if (adr.postcode && !angaben.some((a) => a.feld === "plz")) angaben.push({ feld: "plz", label: "Postleitzahl", wert: adr.postcode, quelle: "nominatim", zeit: zeitNom });

  // Gleiche Angabe aus mehreren Quellen → eine Zeile mit allen Quellen (zählt als bestätigt)
  const norm = (x) => String(x).toLowerCase().replace(/[^a-z0-9äöüß]/g, "");
  for (let i = 0; i < angaben.length; i++) {
    const a = angaben[i];
    for (let j = angaben.length - 1; j > i; j--) {
      const b = angaben[j];
      if (b.feld === a.feld && b.quelle !== a.quelle && norm(b.wert) === norm(a.wert)) { a.bestaetigt = [...new Set([...(a.bestaetigt || []), b.quelle])]; angaben.splice(j, 1); }
    }
  }

  // 6) Tabellen
  const tabellen = [];
  if (profil.id === "flughafen") {
    const bt = bahnenTabelle(oa, osm);
    tabellen.push(bt);
    const n = bt.anzahlOa ?? bt.anzahlOsm;
    if (Number.isFinite(n)) angaben.push({ feld: "bahnen_anzahl", label: "Anzahl Start-/Landebahnen", wert: String(n), quelle: bt.anzahlOa != null ? "ourairports" : "osm", zeit: oa?.zeit || osm?.zeit, roh: n });
  }
  tabellen.push(...merkmalTabellen(profil, osm));

  // 7) Bilder
  const ausschnitt = bildAusschnitt(bbox, lat, lon);
  const bilder = profil.eingeschraenkt ? [] : bildKatalog(ausschnitt);
  if (foto) bilder.push({ id: "foto-commons", ...foto, name: "Foto (Wikimedia Commons)", nennung: foto.urheber });

  const name = wd?.label && (!nom?.name || /^Q\d+$/.test(nom.name)) ? wd.label : nom?.namedetails?.["name:de"] || nom?.name || fund.name || w.anfrage;
  const geprueft = quellen.filter((x) => !["usgs", "openmeteo", "commons"].includes(x.id)).map((x) => x.id);
  const d = {
    id: vorher?.id || `${slug(name)}-${crypto.createHash("sha1").update(`${osmRef?.typ || ""}${osmRef?.id || qid || `${lat.toFixed(3)},${lon.toFixed(3)}`}`).digest("hex").slice(0, 6)}`,
    version: 1, name, anfrage: w.anfrage, typ: { id: profil.id, name: profil.name, icon: profil.icon },
    erstellt: vorher?.erstellt || jetzt(), aktualisiert: jetzt(), eingeschraenkt: Boolean(profil.eingeschraenkt),
    ort: { lat, lon, bbox: objekt.bbox, ausschnitt, quelle: nom ? "nominatim" : fund.quelle, osm: osmRef, wikidata: wd?.qid || qid || null, beschreibung: wd?.beschreibung || "", adresse: nom?.display_name || "" },
    geometrie: geometrie && JSON.stringify(geometrie).length < 400000 ? geometrie : null,
    kurztext: wiki ? { text: wiki.text, link: wiki.link, stand: wiki.stand, zeit: wiki.zeit, quelle: "wikipedia" } : null,
    angaben, tabellen, punkte,
    merkmale: Object.fromEntries(Object.entries(osm?.merkmale || {}).map(([k, v]) => [k, { id: v.id, name: v.name, anzahl: v.anzahl }])),
    bilder, umfeld: uf, quellen, soll: profil.soll,
    bildvergleiche: vorher?.bildvergleiche || [], auto: vorher?.auto || { an: false, stunden: 24 }, verlauf: vorher?.verlauf || [],
  };
  d.quellen.push({ id: "friday", ...Q.QUELLEN_INFO.friday, status: "ok", zeit: jetzt() });
  d.fehlend = fehlendeAngaben(profil.soll, angaben, tabellen, geprueft);
  d.vergleiche = vergleiche(d);
  d.qualitaet = qualitaet(d);
  d.analyse = bericht(d);
  d.sprechtext = sprechtext(d);
  if (vorher) {
    const ae = aenderungen(vorher, d);
    d.verlauf = [{ zeit: d.aktualisiert, anzahl: ae.length, aenderungen: ae.slice(0, 40) }, ...(vorher.verlauf || [])].slice(0, 20);
  }
  notiz("bericht", "ok", "Bericht erstellt");
  return speichere(d);
}

/** Nach einem Bildvergleich im Dashboard: Ergebnis festhalten und Bericht neu schreiben. */
export function bildvergleichMerken(id, { a, b, anteil, schwelle, art } = {}) {
  const d = lade(id);
  if (!d) return null;
  const ids = new Set((d.bilder || []).map((x) => x.id));
  const ok = (x) => ids.has(x) || /^(modis|hls)-\d{4}-\d\d-\d\d$/.test(x);
  if (!ok(a) || !ok(b) || !(Number(anteil) >= 0 && Number(anteil) <= 100)) throw Object.assign(new Error("Ungültiger Bildvergleich"), { status: 400 });
  d.bildvergleiche = [...(d.bildvergleiche || []), { a, b, anteil: Math.round(Number(anteil) * 10) / 10, schwelle: Number(schwelle) || 55, art: art === "bebaut" ? "bebaut" : "alle", zeit: new Date().toISOString(), methode: "Blockvergleich 6×6 (Farbe angeglichen) im Dashboard" }].slice(-20);
  d.analyse = bericht(d);
  return speichere(d);
}

// ---------------------------------------------------------------- Aufträge (Dashboard zeigt den Fortschritt live)
const jobs = new Map();
export function starteJob(anfrage, { vorherId = null, sprechen = false } = {}) {
  const id = crypto.randomBytes(6).toString("hex");
  const vorher = vorherId ? lade(vorherId) : null;
  const job = { id, anfrage: String(vorher?.anfrage || anfrage || "").slice(0, 200), status: "läuft", schritte: [], start: Date.now(), sprechen, gesprochen: false, dossierId: null, fehler: null };
  jobs.set(id, job);
  for (const [k, j] of jobs) if (Date.now() - j.start > 3600e3) jobs.delete(k);
  // v9.5.0 (Kevin: „nicht 2–3 Minuten suchen“): Gibt es zum selben Ort schon ein Dossier von heute, sofort das nehmen.
  const frisch = vorher ? null : frischesDossier(anfrage);
  if (frisch) {
    Object.assign(job, { status: "fertig", dossierId: frisch.id, sprechtext: frisch.sprechtext, name: frisch.name, schritte: [{ id: "speicher", name: "Aus Fridays Speicher", status: "ok", text: "heute schon geladen" }] });
    job.promise = Promise.resolve(frisch);
    return job;
  }
  job.promise = erstelle(vorher ? vorher.anfrage : anfrage, { vorher, fortschritt: (s) => { job.schritte = s; } })
    .then((d) => { job.status = "fertig"; job.dossierId = d.id; job.sprechtext = d.sprechtext; job.name = d.name; return d; })
    .catch((e) => { job.status = "fehler"; job.fehler = e.message || String(e); job.code = e.status || 500; return null; });
  return job;
}
const FRISCH_MS = 24 * 3600e3;
function frischesDossier(anfrage) {
  let w;
  try { w = zerlege(String(anfrage || "")); } catch { return null; }
  const k = String(w?.anfrage || "").toLowerCase().trim();
  if (!k) return null;
  for (const e of liste()) {
    if (Date.now() - Date.parse(e.aktualisiert || 0) > FRISCH_MS) break; // Liste ist nach Datum sortiert
    const d = lade(e.id);
    if (d && String(d.anfrage || "").toLowerCase().trim() === k) return d;
  }
  return null;
}
export const holeJob = (id) => jobs.get(String(id)) || null;
const jobOeffentlich = (j) => j && ({ id: j.id, anfrage: j.anfrage, status: j.status, schritte: j.schritte, dossierId: j.dossierId, fehler: j.fehler, sprechtext: j.sprechtext, sprechen: j.sprechen && !j.gesprochen, name: j.name, sekunden: Math.round((Date.now() - j.start) / 1000) });

// ---------------------------------------------------------------- Automatisch aktualisieren
let wacheTimer = null;
export function starteDossierWache({ intervallMs = 15 * 60e3 } = {}) {
  if (wacheTimer) return;
  const lauf = async () => {
    for (const k of liste()) {
      if (!k.auto?.an) continue;
      const faellig = Date.parse(k.aktualisiert) + Math.max(1, Number(k.auto.stunden) || 24) * 3600e3;
      if (Date.now() < faellig) continue;
      const j = starteJob(null, { vorherId: k.id });
      await j.promise; // nacheinander, um die öffentlichen Dienste zu schonen
    }
  };
  wacheTimer = setInterval(() => { lauf().catch((e) => console.error("Dossier-Wache:", e.message)); }, intervallMs);
  wacheTimer.unref?.();
}

// ---------------------------------------------------------------- Sprache
const EIGENES = /\b(werkstatt|lagezentrum|überwachung|ueberwachung|einstellungen|menü|menue|archiv|fenster|modus|kamera|logbuch|datenbank|lexikon|organizer|playlist|spiel|wecker|timer|route|weg|fahrt|verbindung|navigation|wetter|zentrale|karte|globus|weltgeschehen|nachrichten)\b/;
/** Erkennt Dossier-Wünsche. Gibt { anfrage } oder null. */
const R_KETTE = /\b(ikea|aldi|lidl|rewe|edeka|kaufland|netto|penny|real|globus|metro|media ?markt|saturn|bauhaus|obi|hornbach|toom|hagebau|decathlon|primark|h&m|zara|mcdonald'?s|burger king|kfc|starbucks|dm|rossmann|m(?:ö|oe)bel ?kraft|xxxlutz|h(?:ö|oe)ffner|poco|roller|porta|tesla|costco|walmart|target|apple store|einkaufszentrum|shopping ?center|mall|baumarkt|supermarkt|m(?:ö|oe)belhaus)\b/;
export function erkenneWunsch(text) {
  const t = String(text || "").trim().replace(/^(friday|hey friday|ok friday)[,!.]?\s+/i, "");
  if (!t || t.length > 120) return null;
  const klein = t.toLowerCase();
  // 1) Ausdrücklich: „Dossier über …“, „erstelle ein Dossier zu …“, „analysiere den Ort …“, „recherchiere …“
  const ausdruecklich = /\bdossier\b|^(analysiere|recherchiere|untersuche)\b|^steckbrief (von|zu|für|fuer)\b/.test(klein);
  const w = zerlege(t);
  if (!w.anfrage || w.anfrage.length < 2) return null;
  if (EIGENES.test(w.anfrage.toLowerCase()) && !/\bdossier\b/.test(klein)) return null;
  if (ausdruecklich) return { anfrage: w.anfrage, wunsch: w };
  // v11.9.4: „zeig mir IKEA Berlin Lichtenberg“ – bekannte Ketten/Märkte mit Ort dahinter sind Orte auf der Karte
  const mitVerb0 = /^(bitte\s+)?(zeig|zeige|öffne|oeffne|such|suche|finde|wo ist|wo liegt|wo finde ich)\b/.test(klein);
  if (mitVerb0 && R_KETTE.test(klein) && w.anfrage.split(/\s+/).length >= 2 && !/(ffnungszeit|angebot|prospekt|preis|katalog|aktie|kurs)/.test(klein)) return { anfrage: w.anfrage, wunsch: w };
  // 2) „zeig mir den Flughafen BER“, „wo ist der Hamburger Hafen“, „Flughafen BER“ – nur mit Typ-Wort UND Namen
  if (!w.profil || !w.name || (!w.endung && w.name.toLowerCase() === w.typWort.toLowerCase())) return null;
  const mitVerb = /^(bitte\s+)?(zeig|zeige|öffne|oeffne|such|suche|finde|was weißt du|was weisst du|was ist|wo ist|wo liegt|infos?|informationen)\b/.test(klein);
  const nackt = t.split(/\s+/).length <= 5 && w.anfrage.toLowerCase().startsWith(w.typWort.toLowerCase()) || /^(der|die|das|den)\s/.test(klein) && t.split(/\s+/).length <= 5;
  if (w.endung) return mitVerb ? { anfrage: w.anfrage, wunsch: w } : null;
  if (mitVerb || nackt) return { anfrage: w.anfrage, wunsch: w };
  return null;
}

/** Schnellbefehl ohne Claude: startet das Dossier, wartet kurz und antwortet mit dem Ergebnis (oder dem Zwischenstand). */
export async function quickCommand(text, { warteMs = 9000 } = {}) {
  const e = erkenneWunsch(text);
  if (!e) return null;
  const job = starteJob(e.anfrage, { sprechen: true });
  const fertig = await Promise.race([job.promise, new Promise((r) => setTimeout(() => r(undefined), warteMs))]);
  // v5.9.0: kein eigener Reiter mehr – der Ort erscheint im EINEN Globus (dashboard/globus-fokus.js).
  const actions = ["weltgeschehen", `fokus:ort:${job.id}`];
  if (fertig) { job.gesprochen = true; return { answer: `Okay Boss. ${job.sprechtext}`, actions }; }
  if (job.status === "fehler") return { answer: job.fehler, actions: job.code === 403 ? [] : actions };
  return { answer: `Okay Boss, ich stelle das Dossier zu ${e.anfrage} zusammen. Karten, Lexikon und Satellitenbilder laufen schon ein, ich sage Bescheid, wenn der Bericht steht.`, actions };
}

// ---------------------------------------------------------------- Schnittstellen
export function dossierRouten(app, asyncRoute) {
  app.get("/api/dossier", (req, res) => res.json({ dossiers: liste(), typen: [...PROFILE, ALLGEMEIN].map((p) => ({ id: p.id, name: p.name, icon: p.icon, soll: p.soll })), bildquellen: Object.entries(BILD_QUELLEN).map(([id, q]) => ({ id, name: q.name, aufloesungM: q.aufloesungM, art: q.art })) }));
  app.post("/api/dossier", (req, res) => {
    const anfrage = String(req.body?.anfrage || "").trim().slice(0, 200);
    if (!anfrage) return res.status(400).json({ error: "Bitte einen Ort oder ein Objekt nennen." });
    res.json(jobOeffentlich(starteJob(anfrage, { sprechen: Boolean(req.body?.sprechen) })));
  });
  app.get("/api/dossier/job/:id", (req, res) => {
    const j = holeJob(req.params.id);
    if (!j) return res.status(404).json({ error: "Auftrag nicht gefunden" });
    const out = jobOeffentlich(j);
    if (j.status === "fertig" && req.query.gesprochen === "1") j.gesprochen = true;
    res.json(out);
  });
  app.get("/api/dossier/:id", (req, res) => { const d = lade(req.params.id); return d ? res.json(d) : res.status(404).json({ error: "Dossier nicht gefunden" }); });
  app.delete("/api/dossier/:id", (req, res) => res.json({ ok: loesche(req.params.id) }));
  app.post("/api/dossier/:id/aktualisieren", (req, res) => {
    if (!lade(req.params.id)) return res.status(404).json({ error: "Dossier nicht gefunden" });
    res.json(jobOeffentlich(starteJob(null, { vorherId: req.params.id })));
  });
  app.post("/api/dossier/:id/auto", (req, res) => {
    const d = lade(req.params.id);
    if (!d) return res.status(404).json({ error: "Dossier nicht gefunden" });
    d.auto = { an: Boolean(req.body?.an), stunden: Math.min(24 * 30, Math.max(1, Number(req.body?.stunden) || 24)) };
    speichere(d);
    res.json({ ok: true, auto: d.auto });
  });
  app.post("/api/dossier/:id/bildvergleich", (req, res) => {
    try { const d = bildvergleichMerken(req.params.id, req.body || {}); return d ? res.json({ ok: true, analyse: d.analyse, bildvergleiche: d.bildvergleiche }) : res.status(404).json({ error: "Dossier nicht gefunden" }); }
    catch (e) { res.status(e.status || 400).json({ error: e.message }); }
  });
  app.get("/api/dossier/:id/bild/:bild", asyncRoute(async (req, res) => {
    const d = lade(req.params.id);
    if (!d) return res.status(404).json({ error: "Dossier nicht gefunden" });
    if (d.eingeschraenkt) return res.status(403).json({ error: "Bei diesem Objekt zeigt Friday keine Bilder." });
    try {
      bildAdresse(req.params.bild, d.ort.ausschnitt); // prüft ID + Ausschnitt
      const b = await holeBild(req.params.bild, d.ort.ausschnitt);
      res.setHeader("Content-Type", "image/jpeg");
      res.setHeader("Cache-Control", "private, max-age=86400");
      res.setHeader("X-Abgerufen", b.zeit);
      res.end(b.daten);
    } catch (e) { res.status(e.status || 502).json({ error: e.message }); }
  }));
  app.get("/api/dossier/:id/export", (req, res) => {
    const d = lade(req.params.id);
    if (!d) return res.status(404).json({ error: "Dossier nicht gefunden" });
    const f = String(req.query.format || "md");
    const datei = `dossier-${d.id}`;
    if (f === "html") { res.setHeader("Content-Disposition", `attachment; filename="${datei}.html"`); return res.type("text/html").send(alsHtml(d)); }
    if (f === "geojson") { res.setHeader("Content-Disposition", `attachment; filename="${datei}.geojson"`); return res.type("application/geo+json").send(JSON.stringify(alsGeoJson(d), null, 1)); }
    if (f === "json") { res.setHeader("Content-Disposition", `attachment; filename="${datei}.json"`); return res.type("application/json").send(JSON.stringify(d, null, 1)); }
    res.setHeader("Content-Disposition", `attachment; filename="${datei}.md"`);
    res.type("text/markdown").send(alsMarkdown(d));
  });
}
