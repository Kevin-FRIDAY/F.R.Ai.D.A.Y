import test from "node:test";
import assert from "node:assert/strict";
import { parseRss } from "./lagezentrum.js";

test("RSS parser preserves valid dates and tolerates invalid or missing dates", () => {
  const xml = `<rss><channel>
    <item><title>Valid headline - Example News</title><source>Example News</source><link>https://example.org/valid</link><pubDate>Sat, 28 Nov 2026 10:00:00 GMT</pubDate></item>
    <item><title>Invalid date headline</title><link>https://example.org/invalid</link><pubDate>not-a-date</pubDate></item>
    <item><title>No date headline</title><link>https://example.org/no-date</link></item>
  </channel></rss>`;
  const items = parseRss(xml);
  assert.equal(items.length, 3);
  assert.deepEqual(items.map((item) => item.title), [
    "Valid headline", "Invalid date headline", "No date headline"
  ]);
  assert.equal(items[0].date, "2026-11-28T10:00:00.000Z");
  assert.equal(items[1].date, null);
  assert.equal(items[2].date, null);
  assert.equal(items[0].link, "https://example.org/valid");
});

test("RSS parser safely handles an empty feed", () => {
  assert.deepEqual(parseRss("<rss><channel></channel></rss>"), []);
});
