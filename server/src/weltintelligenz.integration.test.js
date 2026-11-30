import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";

test("World news feed records successful source metadata and first-load failures end to end", async () => {
  const server = http.createServer((req, res) => {
    if (new URL(req.url, "http://localhost").searchParams.get("q")?.includes("Ausfallland")) {
      res.writeHead(503, { "content-type": "text/plain" });
      return res.end("temporary feed outage");
    }
    res.writeHead(200, { "content-type": "application/rss+xml" });
    res.end(`<rss><channel>
      <item><title>Testland meldet ein wichtiges Ereignis - Reuters</title><source>Reuters</source><link>https://reuters.com/testland</link><pubDate>Mon, 30 Nov 2026 10:00:00 GMT</pubDate></item>
      <item><title>Testland meldet ein wichtiges Ereignis - AP News</title><source>AP News</source><link>https://apnews.com/testland</link><pubDate>Mon, 30 Nov 2026 10:15:00 GMT</pubDate></item>
    </channel></rss>`);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const previous = process.env.FRIDAY_TEST_NEWS;
  process.env.FRIDAY_TEST_NEWS = `http://127.0.0.1:${server.address().port}`;
  try {
    const lz = await import("./lagezentrum.js?world-feed-e2e");
    const ok = await lz.getCountryNews({ id: "ZZ-TEST", name: "Testland" });
    assert.equal(ok.stale, false);
    assert.equal(ok.roh, 2);
    assert.equal(ok.items[0].quellenDetails.length, 2);
    assert.equal(ok.items[0].date, "2026-11-30T10:15:00.000Z");

    await assert.rejects(lz.getCountryNews({ id: "ZZ-FAIL", name: "Ausfallland" }), /503/);
    const snapshot = lz.newsSnapshot();
    const loaded = snapshot.find(([id]) => id === "ZZ-TEST");
    const failed = snapshot.find(([id]) => id === "ZZ-FAIL");
    assert.equal(loaded[2].geladen, ok.geladen);
    assert.equal(loaded[2].roh, 2);
    assert.match(failed[2].fehler, /503/);
    assert.equal(failed[2].geladen, null);

    const { feedStatusErmitteln } = await import("./weltintelligenz.js");
    const status = feedStatusErmitteln(snapshot, 3);
    assert.equal(status.geladen, 1);
    assert.equal(status.ohneDaten, 2);
    assert.equal(status.fehler, 1);
    assert.equal(status.roh, 2);
  } finally {
    if (previous === undefined) delete process.env.FRIDAY_TEST_NEWS;
    else process.env.FRIDAY_TEST_NEWS = previous;
    await new Promise((resolve) => server.close(resolve));
  }
});
