// Orts-Dossier: Geometrie-Rechnungen lokal auf dem Mac (keine Fremd-Dienste).
const R = 6371008.8; // mittlerer Erdradius in m
const rad = (g) => (g * Math.PI) / 180;

/** Entfernung zweier Punkte {lat,lon} in Metern (Haversine). */
export function abstand(a, b) {
  const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Länge einer Linie [[lon,lat],…] in Metern. */
export function linienLaenge(koords = []) {
  let s = 0;
  for (let i = 1; i < koords.length; i++) s += abstand({ lon: koords[i - 1][0], lat: koords[i - 1][1] }, { lon: koords[i][0], lat: koords[i][1] });
  return s;
}

/** Fläche eines Rings [[lon,lat],…] in m² (sphärische Näherung, gut für Objekte bis Landesgröße). */
export function ringFlaeche(ring = []) {
  if (ring.length < 3) return 0;
  let s = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i], [x2, y2] = ring[(i + 1) % ring.length];
    s += rad(x2 - x1) * (2 + Math.sin(rad(y1)) + Math.sin(rad(y2)));
  }
  return Math.abs((s * R * R) / 2);
}

/** Fläche einer GeoJSON-Geometrie (Polygon/MultiPolygon, Löcher abgezogen) in m². Andere Typen → 0. */
export function flaeche(geo) {
  if (!geo) return 0;
  const poly = (p) => (p.length ? ringFlaeche(p[0]) - p.slice(1).reduce((s, r) => s + ringFlaeche(r), 0) : 0);
  if (geo.type === "Polygon") return Math.max(0, poly(geo.coordinates));
  if (geo.type === "MultiPolygon") return geo.coordinates.reduce((s, p) => s + Math.max(0, poly(p)), 0);
  return 0;
}

/** Umfang/Länge einer GeoJSON-Geometrie in m. */
export function umfang(geo) {
  if (!geo) return 0;
  if (geo.type === "LineString") return linienLaenge(geo.coordinates);
  if (geo.type === "MultiLineString") return geo.coordinates.reduce((s, l) => s + linienLaenge(l), 0);
  if (geo.type === "Polygon") return linienLaenge(geo.coordinates[0] || []);
  if (geo.type === "MultiPolygon") return geo.coordinates.reduce((s, p) => s + linienLaenge(p[0] || []), 0);
  return 0;
}

function imRing(pt, ring) {
  let innen = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) innen = !innen;
  }
  return innen;
}
/** Liegt der Punkt [lon,lat] in der Fläche? Ohne Fläche (Punkt/Linie) → true (nicht filterbar). */
export function punktInFlaeche(pt, geo) {
  if (!geo || !["Polygon", "MultiPolygon"].includes(geo.type)) return true;
  const polys = geo.type === "Polygon" ? [geo.coordinates] : geo.coordinates;
  return polys.some((p) => p.length && imRing(pt, p[0]) && !p.slice(1).some((h) => imRing(pt, h)));
}

/** Rechteck um einen Punkt mit Halbbreite in Metern → [west, süd, ost, nord]. */
export function bboxUm(lat, lon, halbM) {
  const dLat = halbM / 111320, dLon = halbM / (111320 * Math.max(0.15, Math.cos(rad(lat))));
  return [lon - dLon, lat - dLat, lon + dLon, lat + dLat];
}

/** Ausschnitt fürs Satellitenbild: etwas größer als das Objekt, mindestens 1,2 km, höchstens 120 km. */
export function bildAusschnitt(bbox, lat, lon) {
  let [w, s, e, n] = bbox && bbox.length === 4 ? bbox : bboxUm(lat, lon, 800);
  const breiteM = abstand({ lat: (s + n) / 2, lon: w }, { lat: (s + n) / 2, lon: e });
  const hoeheM = abstand({ lat: s, lon: w }, { lat: n, lon: w });
  const halb = Math.min(60000, Math.max(600, Math.max(breiteM, hoeheM) * 0.6));
  return bboxUm((s + n) / 2, (w + e) / 2, halb);
}

/** Kompasskurs (0–360°) von a nach b. */
export function kurs(a, b) {
  const y = Math.sin(rad(b.lon - a.lon)) * Math.cos(rad(b.lat));
  const x = Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) - Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(rad(b.lon - a.lon));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

export const zahl = (n, stellen = 0) => Number(n).toLocaleString("de-DE", { maximumFractionDigits: stellen, minimumFractionDigits: 0 });
export function flaecheText(m2) {
  if (!Number.isFinite(m2) || m2 <= 0) return "";
  return m2 >= 1e6 ? `${zahl(m2 / 1e6, m2 >= 1e8 ? 0 : 2)} km²` : m2 >= 1e4 ? `${zahl(m2 / 1e4, 1)} ha` : `${zahl(m2)} m²`;
}
export function laengeText(m) {
  if (!Number.isFinite(m) || m <= 0) return "";
  return m >= 10000 ? `${zahl(m / 1000, 1)} km` : `${zahl(m)} m`;
}
