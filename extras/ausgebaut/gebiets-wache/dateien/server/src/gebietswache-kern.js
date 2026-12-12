// Aus Beitrag friday-beitraege #13 (Überwachung-Ausbau, Gebiets-Wache). Unverändert bis auf den Importpfad.
// FRIDAY Überwachung – Gebiets-Wache / Alarmzentrale-Kern.
// Adapter für Abruf und Speicherung werden von Friday injiziert.
// Dieses Modul startet selbst keine Timer und greift nicht auf Netzwerk/Geräte zu.
import { pointInGeometry } from "./gebietswache-geo.js";

function safeId(value) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function eventPoint(event) {
  if (Array.isArray(event?.point)) return event.point;
  if (event?.point && Number.isFinite(event.point.lon) && Number.isFinite(event.point.lat)) {
    return [event.point.lon, event.point.lat];
  }
  const coords = event?.geometry?.coordinates;
  if (event?.geometry?.type === "Point" && Array.isArray(coords)) return coords;
  return null;
}

export function validateWatch(watch) {
  if (!watch || typeof watch !== "object") return { ok: false, error: "Gebiet fehlt." };
  if (!safeId(watch.id)) return { ok: false, error: "Gebiets-ID fehlt." };
  if (!safeId(watch.name)) return { ok: false, error: "Gebietsname fehlt." };
  if (!watch.geometry || !["Polygon", "MultiPolygon"].includes(watch.geometry.type)) {
    return { ok: false, error: "Gebiet benötigt ein Polygon oder MultiPolygon." };
  }
  return { ok: true };
}

export function evaluateWatch(watch, events, knownEventIds = []) {
  const valid = validateWatch(watch);
  if (!valid.ok) throw new TypeError(valid.error);
  if (!Array.isArray(events) || !Array.isArray(knownEventIds)) {
    throw new TypeError("Ereignisse und bekannte IDs müssen Arrays sein.");
  }
  if (watch.enabled === false) {
    return { watchId: watch.id, matched: [], newMatches: [], skipped: true };
  }

  const known = new Set(knownEventIds.map(String));
  const categories = Array.isArray(watch.categories) && watch.categories.length
    ? new Set(watch.categories.map(String)) : null;
  const matched = events.filter(event => {
    const point = eventPoint(event);
    if (!point || (categories && !categories.has(String(event.category || "")))) return false;
    return pointInGeometry(point, watch.geometry);
  }).map(event => ({ id: safeId(String(event.id || "")), event }))
    .filter(item => item.id);

  return {
    watchId: watch.id,
    matched,
    newMatches: matched.filter(item => !known.has(item.id)),
    skipped: false,
  };
}

// Deduplizierte Alarmmeldungen. Ein Alarm wird nur erzeugt, wenn die Watch
// aktiviert und notificationsEnabled explizit true ist.
export function buildWatchAlerts(watch, evaluation, { now = new Date().toISOString() } = {}) {
  if (!watch || watch.enabled === false || watch.notificationsEnabled !== true ||
      !evaluation || evaluation.skipped) return [];
  return (evaluation.newMatches || []).map(({ id, event }) => ({
    id: `watch:${watch.id}:event:${id}`,
    watchId: watch.id,
    watchName: watch.name,
    eventId: id,
    category: event.category || "unknown",
    title: event.title || "Neues öffentliches Ereignis",
    source: event.source || "Unbekannte Quelle",
    sourceUrl: event.sourceUrl || null,
    createdAt: now,
    status: "new",
  }));
}

// Einfache, injizierbare Persistenz. Adapter müssen get(key) und set(key,value)
// bereitstellen. Keine Cloud-Synchronisierung wird vorausgesetzt.
export function createWatchStore(adapter, { key = "friday.geo.watches.v1" } = {}) {
  if (!adapter || typeof adapter.get !== "function" || typeof adapter.set !== "function") {
    throw new TypeError("Storage-Adapter benötigt get() und set().");
  }
  return {
    async list() {
      const value = await adapter.get(key);
      return Array.isArray(value) ? value : [];
    },
    async save(watch) {
      const valid = validateWatch(watch);
      if (!valid.ok) throw new TypeError(valid.error);
      const watches = await this.list();
      const index = watches.findIndex(item => item.id === watch.id);
      if (index >= 0) watches[index] = watch;
      else watches.push(watch);
      await adapter.set(key, watches);
      return watch;
    },
    async remove(id) {
      const watches = (await this.list()).filter(item => item.id !== id);
      await adapter.set(key, watches);
      return watches.length;
    },
  };
}
