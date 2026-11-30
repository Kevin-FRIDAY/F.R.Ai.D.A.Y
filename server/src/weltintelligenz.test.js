import test from "node:test";
import assert from "node:assert/strict";
import { nachrichtenAktualitaet } from "./weltintelligenz.js";

test("World Intelligence counts fresh, recent and old headlines separately", () => {
  const jetzt = Date.parse("2026-11-30T12:00:00.000Z");
  const items = [
    { date: "2026-11-30T11:00:00.000Z" },
    { date: "2026-11-29T10:00:00.000Z" },
    { date: "2026-11-27T11:00:00.000Z" },
    { date: null },
    { date: "not-a-date" },
    { date: "2026-12-01T12:00:00.000Z" },
  ];
  assert.deepEqual(nachrichtenAktualitaet(items, jetzt), {
    gesamt: 6, letzte24h: 1, bis72h: 1, aelter72h: 1,
    ohneDatum: 1, ungueltig: 1, zukuenftig: 1, anteilLetzte24h: 17,
  });
});

test("World Intelligence freshness handles empty and non-array input", () => {
  assert.deepEqual(nachrichtenAktualitaet([], 0), {
    gesamt: 0, letzte24h: 0, bis72h: 0, aelter72h: 0,
    ohneDatum: 0, ungueltig: 0, zukuenftig: 0, anteilLetzte24h: 0,
  });
  assert.equal(nachrichtenAktualitaet(null, 0).gesamt, 0);
});

test("World Intelligence does not classify slightly future timestamps as invalid within clock tolerance", () => {
  const jetzt = Date.parse("2026-11-30T12:00:00.000Z");
  const r = nachrichtenAktualitaet([{ date: "2026-11-30T12:03:00.000Z" }], jetzt);
  assert.equal(r.zukuenftig, 0);
  assert.equal(r.letzte24h, 1);
});
