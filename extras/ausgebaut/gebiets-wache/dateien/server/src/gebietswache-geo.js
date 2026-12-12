// Aus Beitrag friday-beitraege #13 (Überwachung-Ausbau). Reine Geo-Hilfsfunktionen, unverändert.
// FRIDAY Überwachung – reine Geo-/Ereignis-Hilfsfunktionen.
// Keine Netzwerkzugriffe, keine Geräteerkennung, keine Personenanalyse.
const MAX_FEATURES = 5000;
const MAX_COORDINATES = 20000;
const EARTH_RADIUS_M = 6371008.8;

function finite(value) {
  return typeof value === "number" && Number.isFinite(value);
}

function validPosition(position) {
  return Array.isArray(position) && position.length >= 2 &&
    finite(position[0]) && finite(position[1]) &&
    position[0] >= -180 && position[0] <= 180 &&
    position[1] >= -90 && position[1] <= 90;
}

function countCoordinates(value, counter = { n: 0 }) {
  if (!Array.isArray(value)) return counter.n;
  if (validPosition(value)) {
    counter.n += 1;
    return counter.n;
  }
  for (const child of value) countCoordinates(child, counter);
  return counter.n;
}

export function validateGeoJSON(input) {
  let data = input;
  if (typeof input === "string") {
    try { data = JSON.parse(input); }
    catch { return { ok: false, error: "Ungültiges JSON." }; }
  }
  if (!data || typeof data !== "object") return { ok: false, error: "GeoJSON fehlt." };

  const features = data.type === "FeatureCollection" ? data.features :
    data.type === "Feature" ? [data] : null;
  if (!Array.isArray(features) || features.length > MAX_FEATURES) {
    return { ok: false, error: "Erwartet wird Feature oder FeatureCollection (maximal 5.000 Features)." };
  }

  let coordinates = 0;
  for (const feature of features) {
    if (!feature || feature.type !== "Feature" || !feature.geometry) {
      return { ok: false, error: "Jedes Element muss ein GeoJSON-Feature mit Geometrie sein." };
    }
    const { type, coordinates: coords } = feature.geometry;
    if (!["Point", "MultiPoint", "LineString", "MultiLineString", "Polygon", "MultiPolygon"].includes(type)) {
      return { ok: false, error: "Geometrietyp wird nicht unterstützt: " + String(type) };
    }
    if (!Array.isArray(coords)) return { ok: false, error: "Koordinaten fehlen." };
    coordinates += countCoordinates(coords);
    if (coordinates > MAX_COORDINATES) return { ok: false, error: "Zu viele Koordinaten (Limit 20.000)." };
    if (!hasValidCoordinateTree(coords)) return { ok: false, error: "Ungültige Koordinaten." };
  }
  return { ok: true, data, featureCount: features.length, coordinateCount: coordinates };
}

function hasValidCoordinateTree(value) {
  if (!Array.isArray(value)) return false;
  if (validPosition(value)) return true;
  return value.length > 0 && value.every(hasValidCoordinateTree);
}

export function distanceMeters(a, b) {
  if (!validPosition(a) || !validPosition(b)) throw new TypeError("Koordinaten müssen [Längengrad, Breitengrad] sein.");
  const rad = Math.PI / 180;
  const lat1 = a[1] * rad, lat2 = b[1] * rad;
  const dLat = (b[1] - a[1]) * rad, dLon = (b[0] - a[0]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

// Prüft, ob [lon, lat] innerhalb eines GeoJSON-Polygonrings liegt.
function inRing(point, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
    const crosses = ((yi > point[1]) !== (yj > point[1])) &&
      (point[0] < ((xj - xi) * (point[1] - yi)) / ((yj - yi) || Number.EPSILON) + xi);
    if (crosses) inside = !inside;
  }
  return inside;
}

function inPolygon(point, rings) {
  if (!Array.isArray(rings) || !rings.length || !inRing(point, rings[0])) return false;
  return !rings.slice(1).some(hole => inRing(point, hole));
}

export function pointInGeometry(point, geometry) {
  if (!validPosition(point) || !geometry || typeof geometry !== "object") return false;
  if (geometry.type === "Polygon") return inPolygon(point, geometry.coordinates);
  if (geometry.type === "MultiPolygon") return geometry.coordinates.some(poly => inPolygon(point, poly));
  if (geometry.type === "Point") return distanceMeters(point, geometry.coordinates) < 0.5;
  return false;
}

function stableEventId(event) {
  return String(event?.id || event?.eventId || "");
}

function comparableEvent(event) {
  return JSON.stringify({
    title: event?.title || "",
    category: event?.category || "",
    point: event?.point || null,
    status: event?.status || "",
    properties: event?.properties || {},
  });
}

// Liefert Deltas zwischen zwei Abrufen. Fehlende/ungültige Snapshots werden nicht als Löschung gewertet.
export function compareEvents(previous, current) {
  if (!Array.isArray(previous) || !Array.isArray(current)) {
    throw new TypeError("Beide Ereignisstände müssen Arrays sein.");
  }
  const oldMap = new Map(previous.filter(e => stableEventId(e)).map(e => [stableEventId(e), e]));
  const newMap = new Map(current.filter(e => stableEventId(e)).map(e => [stableEventId(e), e]));
  const added = [], changed = [], removed = [];
  for (const [id, event] of newMap) {
    if (!oldMap.has(id)) added.push({ id, event });
    else if (comparableEvent(oldMap.get(id)) !== comparableEvent(event)) {
      changed.push({ id, before: oldMap.get(id), after: event });
    }
  }
  for (const [id, event] of oldMap) if (!newMap.has(id)) removed.push({ id, event });
  return { added, changed, removed, comparedAt: new Date().toISOString() };
}
