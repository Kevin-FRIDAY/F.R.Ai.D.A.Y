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

test("World Intelligence summarizes loaded, stale and missing country feeds", async () => {
  const { feedStatusErmitteln } = await import("./weltintelligenz.js");
  const result = feedStatusErmitteln([
    ["DE", [], { stale: false, geladen: "2026-11-30T10:00:00.000Z", roh: 12 }],
    ["FR", [], { stale: true, geladen: "2026-11-30T09:00:00.000Z", fehler: "timeout", roh: 5 }],
  ], 4);
  assert.deepEqual(result, {
    geladen: 2, veraltet: 1, ohneDaten: 2, fehler: 1, roh: 17,
    letzterAbruf: "2026-11-30T10:00:00.000Z",
  });
});

test("World Intelligence feed status tolerates missing or malformed snapshots", async () => {
  const { feedStatusErmitteln } = await import("./weltintelligenz.js");
  assert.deepEqual(feedStatusErmitteln(null, 3), {
    geladen: 0, veraltet: 0, ohneDaten: 3, fehler: 0, roh: 0, letzterAbruf: null,
  });
  assert.equal(feedStatusErmitteln([["XX", [], { geladen: "invalid", roh: "bad" }]], 1).letzterAbruf, null);
});

test("World Intelligence reports first-time feed failures without claiming a cache load", async () => {
  const { feedStatusErmitteln } = await import("./weltintelligenz.js");
  const result = feedStatusErmitteln([
    ["DE", [], { geladen: null, fehler: "timeout", roh: 0 }],
    ["FR", [], { geladen: "2026-11-30T08:00:00.000Z", fehler: null, roh: 4 }],
  ], 3);
  assert.deepEqual(result, {
    geladen: 1, veraltet: 0, ohneDaten: 2, fehler: 1, roh: 4,
    letzterAbruf: "2026-11-30T08:00:00.000Z",
  });
});
