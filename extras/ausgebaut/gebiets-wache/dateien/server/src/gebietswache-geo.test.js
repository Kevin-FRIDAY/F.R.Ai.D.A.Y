import test from "node:test";
import assert from "node:assert/strict";
import { validateGeoJSON, distanceMeters, pointInGeometry, compareEvents } from "./gebietswache-geo.js";

test("validiert eine GeoJSON-FeatureCollection", () => {
  const result = validateGeoJSON({ type: "FeatureCollection", features: [{
    type: "Feature", properties: {}, geometry: { type: "Point", coordinates: [13.4, 52.5] }
  }] });
  assert.equal(result.ok, true);
  assert.equal(result.featureCount, 1);
});

test("weist ungültige Koordinaten und nicht unterstützte Geometrien zurück", () => {
  assert.equal(validateGeoJSON({ type: "Feature", geometry: { type: "Point", coordinates: [300, 91] } }).ok, false);
  assert.equal(validateGeoJSON({ type: "Feature", geometry: { type: "GeometryCollection", geometries: [] } }).ok, false);
});

test("berechnet die Distanz in Metern", () => {
  const distance = distanceMeters([13.405, 52.52], [13.406, 52.52]);
  assert.ok(distance > 60 && distance < 80);
});

test("erkennt Punkte im Polygon und respektiert Innenringe", () => {
  const geometry = { type: "Polygon", coordinates: [
    [[0,0],[10,0],[10,10],[0,10],[0,0]],
    [[4,4],[6,4],[6,6],[4,6],[4,4]]
  ] };
  assert.equal(pointInGeometry([2, 2], geometry), true);
  assert.equal(pointInGeometry([5, 5], geometry), false);
});

test("vergleicht Ereignisse und meldet neu, geändert und entfernt", () => {
  const result = compareEvents(
    [{ id: "a", title: "Alt" }, { id: "b", title: "Bleibt" }],
    [{ id: "a", title: "Neu" }, { id: "c", title: "Zusatz" }]
  );
  assert.equal(result.changed.length, 1);
  assert.equal(result.added.length, 1);
  assert.equal(result.removed.length, 1);
});
