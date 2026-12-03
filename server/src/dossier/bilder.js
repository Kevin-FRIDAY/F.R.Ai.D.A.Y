// Orts-Dossier (v3.10.0): Satelliten- und Luftbilder – nur Quellen, deren Bedingungen das erlauben.
// Jedes Bild hat: Quelle, Aufnahmezeit (bzw. Jahresmosaik), Auflösung in Metern, Lizenz und Namensnennung.
// Bilder werden über den Friday-Server geholt (feste Liste, keine frei wählbaren Adressen) und auf dem Mac
// zwischengespeichert. So kann das Dashboard sie pixelgenau vergleichen (Veränderungs-Karte).
//
// Bewusst NICHT im Bild-Archiv: Esri World Imagery (Nutzungsbedingungen erlauben nur die Anzeige als Karte mit
// Quellenangabe, kein Herunterladen/Speichern) – bleibt als Live-Kartenebene. Google/Bing: keine freie Nutzung.
import { hole } from "./netz.js";
import { abstand } from "./geo.js";

const EOX_JAHRE = [2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025];
const GIBS = "https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi";
const EOX = "https://tiles.maps.eox.at/wms";

export const BILD_QUELLEN = {
  eox: {
    name: "Sentinel-2 cloudless (EOX)", url: "https://s2maps.eu", aufloesungM: 10,
    lizenz: (j) => (j === 2016 ? "CC BY 4.0" : "CC BY-NC-SA 4.0 (privat/nicht kommerziell)"),
    nennung: (j) => `Sentinel-2 cloudless – https://s2maps.eu by EOX IT Services GmbH (Contains modified Copernicus Sentinel data ${j})`,
    art: "Jahresmosaik (wolkenfrei aus vielen Aufnahmen des Jahres zusammengesetzt)",
  },
  landsat: {
    name: "NASA Landsat WELD (GIBS)", url: "https://earthdata.nasa.gov/gibs", aufloesungM: 30, lizenz: () => "NASA-Daten, frei nutzbar (Quellenangabe erbeten)",
    nennung: () => "NASA EOSDIS GIBS · Landsat Web-Enabled Landsat Data (WELD)", art: "Jahresmosaik (historisch)",
  },
  modis: {
    name: "NASA MODIS Terra (GIBS)", url: "https://earthdata.nasa.gov/gibs", aufloesungM: 250, lizenz: () => "NASA-Daten, frei nutzbar (Quellenangabe erbeten)",
    nennung: () => "NASA EOSDIS GIBS · MODIS Terra Corrected Reflectance", art: "Tagesaufnahme (Wolken möglich)",
  },
  hls: {
    name: "NASA HLS Sentinel-2 (GIBS)", url: "https://earthdata.nasa.gov/gibs", aufloesungM: 30, lizenz: () => "NASA-Daten, frei nutzbar (Quellenangabe erbeten)",
    nennung: () => "NASA EOSDIS GIBS · Harmonized Landsat Sentinel-2 (HLS S30)", art: "Tagesaufnahme (nur an Überflug-Tagen, Wolken möglich)",
  },
};

/** Bildgröße: 900 px breit, Höhe passend zum Ausschnitt (Breitengrad berücksichtigt). */
export function bildGroesse(bbox, breite = 900) {
  const [w, s, e, n] = bbox;
  const mitte = (s + n) / 2;
  const hoehe = Math.round((breite * (n - s)) / ((e - w) * Math.cos((mitte * Math.PI) / 180)));
  return { breite, hoehe: Math.max(200, Math.min(1200, hoehe || breite)) };
}

/** Wie viele Meter ein Bildpunkt im Ausschnitt abdeckt (zeigt ehrlich, ob die Quelle für das Objekt reicht). */
export function meterProPixel(bbox, breite = 900) {
  const [w, s, e, n] = bbox;
  return abstand({ lat: (s + n) / 2, lon: w }, { lat: (s + n) / 2, lon: e }) / breite;
}

function eintrag(quelle, id, extra, bbox) {
  const q = BILD_QUELLEN[quelle];
  const jahr = extra.jahr;
  const mpp = meterProPixel(bbox);
  const grob = q.aufloesungM > Math.max(mpp * 4, 60);
  return {
    id, quelle, name: q.name, art: q.art, aufloesungM: q.aufloesungM, lizenz: q.lizenz(jahr), nennung: q.nennung(jahr), link: q.url,
    hinweis: grob ? `Auflösung ${q.aufloesungM} m – für dieses Objekt sehr grob` : null, ...extra,
  };
}

/** Bild-Katalog für einen Ausschnitt [w,s,e,n]. Sortierbar nach Datum, Quelle, Auflösung. */
export function bildKatalog(bbox, { heute = new Date() } = {}) {
  const liste = [];
  for (const j of EOX_JAHRE) if (j < heute.getFullYear() || (j === heute.getFullYear() && heute.getMonth() >= 2)) liste.push(eintrag("eox", `eox-${j}`, { jahr: j, datum: `${j}`, sortDatum: `${j}-07-01` }, bbox));
  for (const j of [1985, 1990, 2000]) liste.push(eintrag("landsat", `landsat-${j}`, { jahr: j, datum: `${j}`, sortDatum: `${j}-07-01` }, bbox));
  // MODIS: ein Sommertag je Jahrzehnt + letzter Sommer (Wolken möglich, darum Auswahl im Dashboard änderbar)
  const letzter = heute.getMonth() >= 7 ? heute.getFullYear() : heute.getFullYear() - 1;
  for (const j of [2001, 2011, letzter]) liste.push(eintrag("modis", `modis-${j}-07-15`, { jahr: j, datum: `${j}-07-15`, sortDatum: `${j}-07-15` }, bbox));
  return liste.sort((a, b) => b.sortDatum.localeCompare(a.sortDatum));
}

/** Adresse eines Katalog-Bildes. Nur bekannte IDs → keine fremden Adressen über Friday abrufbar. */
export function bildAdresse(id, bbox) {
  if (!Array.isArray(bbox) || bbox.length !== 4 || bbox.some((x) => !Number.isFinite(x))) throw new Error("Ungültiger Ausschnitt");
  const { breite, hoehe } = bildGroesse(bbox);
  const [w, s, e, n] = bbox.map((x) => Number(x.toFixed(6)));
  let m;
  if ((m = String(id).match(/^eox-(\d{4})$/))) {
    const j = Number(m[1]);
    if (!EOX_JAHRE.includes(j)) throw new Error("Jahr nicht verfügbar");
    const layer = j === 2016 ? "s2cloudless" : `s2cloudless-${j}`;
    return `${EOX}?service=WMS&request=GetMap&version=1.1.1&layers=${layer}&styles=&srs=EPSG:4326&bbox=${w},${s},${e},${n}&width=${breite}&height=${hoehe}&format=image/jpeg`;
  }
  if ((m = String(id).match(/^landsat-(1985|1990|2000)$/))) {
    return `${GIBS}?SERVICE=WMS&REQUEST=GetMap&VERSION=1.1.1&LAYERS=Landsat_WELD_CorrectedReflectance_TrueColor_Global_Annual&STYLES=&SRS=EPSG:4326&BBOX=${w},${s},${e},${n}&WIDTH=${breite}&HEIGHT=${hoehe}&FORMAT=image/jpeg&TIME=${m[1]}-12-01`;
  }
  if ((m = String(id).match(/^(modis|hls)-(\d{4}-\d\d-\d\d)$/))) {
    const d = new Date(m[2] + "T00:00:00Z");
    const min = m[1] === "modis" ? Date.parse("2000-02-24") : Date.parse("2015-11-28");
    if (!Number.isFinite(d.getTime()) || d.getTime() < min || d.getTime() > Date.now()) throw new Error("Datum außerhalb des Archivs");
    const layer = m[1] === "modis" ? "MODIS_Terra_CorrectedReflectance_TrueColor" : "HLS_S30_Nadir_BRDF_Adjusted_Reflectance";
    return `${GIBS}?SERVICE=WMS&REQUEST=GetMap&VERSION=1.1.1&LAYERS=${layer}&STYLES=&SRS=EPSG:4326&BBOX=${w},${s},${e},${n}&WIDTH=${breite}&HEIGHT=${hoehe}&FORMAT=image/jpeg&TIME=${m[2]}`;
  }
  throw new Error("Unbekannte Bildquelle");
}

/** Bild holen (auf dem Mac zwischengespeichert; Jahresmosaike ändern sich nicht → 1 Jahr). */
export async function holeBild(id, bbox) {
  const url = bildAdresse(id, bbox);
  const jahres = /^(eox|landsat)-/.test(id);
  const r = await hole(url, { art: "bytes", maxAlterMs: (jahres ? 365 : 30) * 24 * 3600e3, timeout: 30000 });
  const b = r.daten;
  const jpeg = b.length > 3 && b[0] === 0xff && b[1] === 0xd8;
  // Leere Kacheln (kein Überflug, außerhalb der Abdeckung) sind winzig – ehrlich als "keine Daten" melden.
  if (!jpeg) throw Object.assign(new Error("Quelle lieferte kein Bild"), { status: 502 });
  if (b.length < 4000) throw Object.assign(new Error("Für diesen Tag/Ausschnitt hat die Quelle keine Bilddaten"), { status: 404 });
  return { daten: b, zeit: r.zeit, url };
}
