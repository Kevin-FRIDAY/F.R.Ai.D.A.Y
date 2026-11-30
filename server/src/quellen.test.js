import test from "node:test";
import assert from "node:assert/strict";
import { buendeln, entdoppeln } from "./quellen.js";

test("source-level publication dates keep the newest item per publisher", () => {
  const items = [
    { title: "Großes Erdbeben erschüttert Japan", source: "Reuters", link: "https://reuters.com/a", date: "2026-11-29T08:00:00.000Z" },
    { title: "Großes Erdbeben erschüttert Japan", source: "Reuters", link: "https://reuters.com/b", date: "2026-11-30T09:00:00.000Z" },
    { title: "Starkes Erdbeben erschüttert Japan", source: "AP News", link: "https://apnews.com/a", date: "2026-11-30T10:00:00.000Z" },
  ];
  const [story] = buendeln(items);
  assert.equal(story.datum, "2026-11-30T10:00:00.000Z");
  assert.deepEqual(story.quellenDetails.map((x) => [x.name, x.date]), [
    ["Reuters", "2026-11-30T09:00:00.000Z"],
    ["AP News", "2026-11-30T10:00:00.000Z"],
  ]);
});

test("deduplicated feed payload retains source dates for freshness accounting", () => {
  const [story] = entdoppeln([
    { title: "Großes Erdbeben erschüttert Japan", source: "Reuters", date: "2026-11-30T09:00:00.000Z" },
    { title: "Starkes Erdbeben erschüttert Japan", source: "AP News", date: "2026-11-30T10:00:00.000Z" },
  ]);
  assert.equal(story.date, "2026-11-30T10:00:00.000Z");
  assert.equal(story.quellenDetails.length, 2);
  assert.equal(story.quellen, 2);
});
