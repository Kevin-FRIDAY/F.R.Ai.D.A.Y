import test from "node:test";
import assert from "node:assert/strict";
import { evaluateWatch, buildWatchAlerts, createWatchStore } from "./gebietswache-kern.js";

const watch = {
  id: "watch-1", name: "Testgebiet", enabled: true, notificationsEnabled: true,
  geometry: { type: "Polygon", coordinates: [[[0,0],[10,0],[10,10],[0,10],[0,0]]] }
};

test("Gebiets-Wache findet nur öffentliche Ereignisse innerhalb des Gebiets", () => {
  const result = evaluateWatch(watch, [
    { id: "inside", title: "Innen", category: "earthquake", point: [2, 2] },
    { id: "outside", title: "Außen", category: "earthquake", point: [20, 20] },
    { id: "no-location", title: "Ohne Ort", category: "earthquake" }
  ]);
  assert.deepEqual(result.newMatches.map(item => item.id), ["inside"]);
});

test("bekannte Ereignisse erzeugen keine neuen Treffer; Kategorien filtern", () => {
  const filtered = { ...watch, categories: ["weather"] };
  const result = evaluateWatch(filtered, [
    { id: "a", category: "earthquake", point: [2, 2] },
    { id: "b", category: "weather", point: [2, 2] }
  ], ["b"]);
  assert.equal(result.matched.length, 1);
  assert.equal(result.newMatches.length, 0);
});

test("deaktivierte Watch überspringt Prüfung und Alarme", () => {
  const disabled = { ...watch, enabled: false };
  const result = evaluateWatch(disabled, [{ id: "a", point: [2,2] }]);
  assert.equal(result.skipped, true);
  assert.deepEqual(buildWatchAlerts(disabled, result), []);
});

test("Alarm wird nur bei explizitem Opt-in erzeugt und hat stabile ID", () => {
  const result = evaluateWatch(watch, [
    { id: "event-9", title: "Meldung", category: "weather", source: "EONET", point: [5, 5] }
  ]);
  const alerts = buildWatchAlerts(watch, result, { now: "2026-12-03T22:00:00.000Z" });
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].id, "watch:watch-1:event:event-9");
  assert.deepEqual(buildWatchAlerts({ ...watch, notificationsEnabled: false }, result), []);
});

test("Watch-Store speichert, aktualisiert und entfernt lokal über Adapter", async () => {
  const memory = new Map();
  const adapter = { get: async key => memory.get(key), set: async (key, value) => memory.set(key, value) };
  const store = createWatchStore(adapter);
  await store.save(watch);
  await store.save({ ...watch, name: "Aktualisiert" });
  assert.equal((await store.list()).length, 1);
  assert.equal((await store.list())[0].name, "Aktualisiert");
  assert.equal(await store.remove("watch-1"), 0);
});
