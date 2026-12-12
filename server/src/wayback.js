// Satellitenbilder mit echtem Aufnahmedatum (v5.9.0) – für die Überwachung im Globus.
// Quelle: Esri World Imagery Wayback (öffentliches Archiv aller Bildstände seit 2014). Zu jedem Bildstand gibt es einen
// Metadaten-Dienst, der für einen Punkt sagt, WANN das Bild dort aufgenommen wurde (SRC_DATE), wie fein es ist (SRC_RES)
// und von wem (NICE_DESC). So kann Friday ehrlich sagen: „Das neueste freie Bild ist vom 26.02.2025, zum Vergleich die
// Aufnahme vom 31.08.2023“ – statt etwas zu erfinden. Die Bilder selbst zeigt das Dashboard als Kartenkacheln
// (Anzeige mit Quellenangabe, wie es Esri erlaubt), nichts wird heruntergeladen oder gespeichert.
// Öffentliche Satellitenbilder sind NIE live: zwischen Aufnahme und Archiv liegen meist Monate bis Jahre.
const KONFIG_URL = "https://s3-us-west-2.amazonaws.com/config.maptiles.arcgis.com/waybackconfig.json";
const KONFIG_MS = 24 * 3600e3;
const PUNKT_MS = 6 * 3600e3;
let fetchFn = (...a) => globalThis.fetch(...a);
let konfig = null; // { zeit, staende: [{ id, datum, titel, kachel, meta }] } – neuester zuerst
const punktCache = new Map();

/** Nur für Tests: eigenes fetch einsetzen und Zwischenspeicher leeren. */
export function setzeFetch(fn) { fetchFn = fn || ((...a) => globalThis.fetch(...a)); konfig = null; punktCache.clear(); }

async function holeJson(url, ms = 12000) {
  const r = await fetchFn(url, { signal: AbortSignal.timeout(ms), headers: { "User-Agent": "F.R.Ai.D.A.Y/5.9 (privater Assistent; nur oeffentliche Daten)" } });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

/** Alle Bildstände (neuester zuerst). */
export async function bildstaende() {
  if (konfig && Date.now() - konfig.zeit < KONFIG_MS) return konfig.staende;
  const j = await holeJson(KONFIG_URL);
  const staende = Object.entries(j || {}).map(([id, v]) => {
    const datum = String(v?.itemTitle || "").match(/(\d{4}-\d{2}-\d{2})/)?.[1];
    return datum && v.itemURL && v.metadataLayerUrl ? {
      id: Number(id), datum, titel: v.itemTitle,
      kachel: String(v.itemURL).replace("{level}", "{z}").replace("{row}", "{y}").replace("{col}", "{x}"),
      meta: v.metadataLayerUrl,
    } : null;
  }).filter(Boolean).sort((a, b) => b.datum.localeCompare(a.datum));
  if (!staende.length) throw new Error("Wayback-Liste leer");
  konfig = { zeit: Date.now(), staende };
  return staende;
}

const isoAus = (src) => (/^\d{8}$/.test(String(src || "")) ? `${src.slice(0, 4)}-${src.slice(4, 6)}-${src.slice(6, 8)}` : null);

/** Aufnahme-Angaben eines Bildstands an einem Punkt (null, wenn dort nichts verzeichnet ist). */
export async function aufnahmeAm(stand, lat, lon) {
  const d = 0.006;
  const u = `${stand.meta}/identify?geometry=${lon},${lat}&geometryType=esriGeometryPoint&sr=4326&layers=visible&tolerance=0` +
    `&mapExtent=${lon - d},${lat - d * 0.7},${lon + d},${lat + d * 0.7}&imageDisplay=1200,800,96&returnGeometry=false&f=json`;
  const j = await holeJson(u, 10000);
  const a = (j?.results || [])[0]?.attributes;
  const datum = isoAus(a?.SRC_DATE);
  if (!a || !datum) return null;
  const res = Number(a.SRC_RES);
  return { datum, aufloesungM: Number.isFinite(res) && res > 0 ? Math.round(res * 100) / 100 : null, anbieter: a.NICE_DESC || a.SRC_DESC || "", quelle: a.NICE_NAME || "" };
}

// Welche Bildstände Friday prüft: die neuesten dicht, ältere in größer werdenden Sprüngen (höchstens ~14 Abfragen).
const STICHPROBE = [0, 1, 2, 3, 5, 7, 10, 14, 19, 25, 33, 45, 60, 80];

/**
 * Bilder an einem Ort: neuestes Bild + ältere Aufnahmen mit anderem Aufnahmedatum.
 * @param {number} lat @param {number} lon
 * @param {{tage?: number}} wunsch – „wie sah es vor 3 Wochen aus“ → tage 21 (sucht die passendste ältere Aufnahme)
 */
export async function bilderAmOrt(lat, lon, { tage = null } = {}) {
  lat = Number(lat); lon = Number(lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 85 || Math.abs(lon) > 180) throw Object.assign(new Error("Ungültiger Ort"), { status: 400 });
  const key = `${lat.toFixed(4)},${lon.toFixed(4)}`;
  let liste = punktCache.get(key);
  if (!liste || Date.now() - liste.zeit > PUNKT_MS) {
    const staende = await bildstaende();
    const auswahl = [...new Set(STICHPROBE.filter((i) => i < staende.length))].map((i) => staende[i]);
    const roh = await Promise.all(auswahl.map(async (s) => {
      try { const a = await aufnahmeAm(s, lat, lon); return a ? { ...a, stand: s.id, standDatum: s.datum, kachel: s.kachel } : null; } catch { return null; }
    }));
    // Pro Aufnahmedatum nur der neueste Bildstand, der sie enthält.
    const gesehen = new Set();
    const bilder = [];
    for (const b of roh) { if (!b || gesehen.has(b.datum)) continue; gesehen.add(b.datum); bilder.push(b); }
    bilder.sort((a, b) => b.datum.localeCompare(a.datum));
    liste = { zeit: Date.now(), bilder };
    punktCache.set(key, liste);
  }
  const bilder = liste.bilder;
  const neu = bilder[0] || null;
  let vergleich = null;
  if (neu && bilder.length > 1) {
    if (Number(tage) > 0) {
      const ziel = Date.now() - Number(tage) * 86400e3;
      // passendste ältere Aufnahme zum Wunschtag (älter als das neueste Bild)
      vergleich = bilder.slice(1).reduce((best, b) => (!best || Math.abs(Date.parse(b.datum) - ziel) < Math.abs(Date.parse(best.datum) - ziel) ? b : best), null);
    } else vergleich = bilder[1];
  }
  return { neu, vergleich, alle: bilder, quelle: "Esri World Imagery Wayback", hinweis: "Öffentliche Satellitenbilder sind nicht live. Das Datum ist der Aufnahmetag laut Esri-Metadaten." };
}

const MONATE = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
/** „2025-02-26“ → „26. Februar 2025“ */
export function datumSprech(iso) {
  const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${Number(m[3])}. ${MONATE[Number(m[2]) - 1]} ${m[1]}` : String(iso || "");
}
/** Wie alt eine Aufnahme ist, in Worten („vor 3 Wochen“, „vor 2 Jahren“). */
export function alterSprech(iso, jetzt = Date.now()) {
  const t = (jetzt - Date.parse(iso)) / 86400e3;
  if (!Number.isFinite(t)) return "";
  if (t < 14) return `vor ${Math.max(1, Math.round(t))} ${Math.round(t) === 1 ? "Tag" : "Tagen"}`;
  if (t < 60) return `vor ${Math.round(t / 7)} Wochen`;
  if (t < 365) return `vor ${Math.round(t / 30.4)} Monaten`;
  const j = Math.round(t / 365);
  return j === 1 ? "vor einem Jahr" : `vor ${j} Jahren`;
}

/** Ehrlicher Satz über die Bilder (für Friday zum Vorlesen). */
export function bilderSatz(b, { tage = null } = {}) {
  if (!b?.neu) return "Ein frei verfügbares Satellitenbild mit Aufnahmedatum finde ich hier gerade nicht.";
  let s = `Das neueste frei verfügbare Satellitenbild ist vom ${datumSprech(b.neu.datum)}, also ${alterSprech(b.neu.datum)}.`;
  if (b.vergleich) {
    s += ` Zum Vergleich zeige ich dir die Aufnahme vom ${datumSprech(b.vergleich.datum)}.`;
    if (Number(tage) > 0 && Math.abs(Date.parse(b.vergleich.datum) - (Date.now() - tage * 86400e3)) > 45 * 86400e3) {
      s += " Aus der gewünschten Zeit gibt es kein öffentliches Bild, das ist das nächstliegende.";
    }
  } else s += " Ein älteres Bild mit anderem Aufnahmetag gibt es im öffentlichen Archiv hier nicht.";
  return s;
}

export function waybackRouten(app, asyncRoute) {
  app.get("/api/wayback", asyncRoute(async (req, res) => {
    try { const tage = Number(req.query.tage) || null; const b = await bilderAmOrt(req.query.lat, req.query.lon, { tage }); res.json({ ...b, satz: bilderSatz(b, { tage }) }); }
    catch (e) { res.status(e.status || 502).json({ error: e.status ? e.message : `Satellitenbild-Archiv gerade nicht erreichbar (${e.message})` }); }
  }));
}
