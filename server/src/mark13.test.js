import test from "node:test";
import assert from "node:assert/strict";
import { mark13Status, mark13Routen } from "./mark13.js";

test("MARK XIII status exposes a stable project contract", () => {
  const status = mark13Status();
  assert.equal(status.projekt, "FRIDAY MARK XIII – ULTIMATE INTELLIGENCE");
  assert.equal(status.produktivFreigegeben, false);
  assert.ok(Number.isFinite(Date.parse(status.stand)));
  assert.ok(Array.isArray(status.module) && status.module.length > 0);
  assert.ok(Array.isArray(status.phasen) && status.phasen.length > 0);
});

test("dangerous capabilities remain disabled by default", () => {
  const { sicherheit } = mark13Status();
  assert.equal(sicherheit.biometrischeIdentifizierung, false);
  assert.equal(sicherheit.unbekanntePersonenIdentifizieren, false);
  assert.equal(sicherheit.tradingEchtgeldAutomatik, false);
  assert.equal(sicherheit.kritischeAktionenOhneFreigabe, false);
});

test("status route is registered and returns the status payload", () => {
  let route;
  const app = { get(path, handler) { route = { path, handler }; } };
  mark13Routen(app);
  assert.equal(route.path, "/api/mark13/status");
  let payload;
  route.handler({}, { json(value) { payload = value; } });
  assert.equal(payload.projekt, "FRIDAY MARK XIII – ULTIMATE INTELLIGENCE");
  assert.equal(payload.produktivFreigegeben, false);
});
