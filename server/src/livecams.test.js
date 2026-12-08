// Live-Kameras auf dem Globus (v5.3.0): Daten, Auswahl, Suche, Signatur, Netz-Schutz, Wiedergabeliste, Durchreicher, Sprache.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PassThrough } from "node:stream";
import http from "node:http";
import express from "express";

process.env.SESSION_SECRET ||= "x".repeat(48);
const lc = await import("./livecams.js");

function feature(i, extra = {}) {
  const p = {
    name: `Kamera ${i}`, display_name: `California - Ort ${i}, USA`, country_code: "US", url: `https://wzmedia.dot.ca.gov/D${i}/cam${i}.stream/playlist.m3u8`,
    url_type: "hls", status: "active", coordinates_quality: "exact", quality_tier: i % 2 ? "standard" : "low", resolution: "640x480",
    attribution: "Caltrans", scene_type: "traffic", ...extra,
  };
  return { type: "Feature", geometry: { type: "Point", coordinates: [-120 + i * 0.01, 35 + i * 0.01] }, properties: p };
}

function datensatz() {
  const f = [];
  for (let i = 0; i < 200; i++) f.push(feature(i));
  for (let i = 0; i < 20; i++) f.push(feature(1000 + i, { country_code: "NO", display_name: `Oslo E18 ${i}, Norway`, url: `https://kamera.vegvesen.no/public/${i}/manifest.m3u8`, attribution: "Statens vegvesen" }));
  for (let i = 0; i < 5; i++) f.push(feature(2000 + i, { country_code: "ID", display_name: `Denpasar Simpang ${i}, Indonesia`, url: `https://atcs.denpasarkota.go.id/${i}.m3u8` }));
  f.push(feature(3000, { display_name: "Seattle I-5 at Mercer, Washington, USA", url: "https://61e0c5d388c2e.streamlock.net/live/seattle1.stream/playlist.m3u8" }));
  // unbrauchbar: http, mjpeg, inaktiv, ungenau, private Adresse, doppelt
  f.push(feature(4000, { url: "http://unsicher.example/cam.m3u8" }));
  f.push(feature(4001, { url_type: "mjpeg" }));
  f.push(feature(4002, { status: "offline" }));
  f.push(feature(4003, { coordinates_quality: "approx" }));
  f.push(feature(4004, { url: "https://192.168.1.10/cam.m3u8" }));
  f.push(feature(5, {}));
  return { type: "FeatureCollection", features: f };
}

const daten = lc.normalisiere(datensatz());
lc._setzeDaten(daten);

test("normalisiert nur nutzbare Kameras", () => {
  assert.equal(daten.length, 226);
  assert.ok(daten.every((k) => k.url.startsWith("https://") && (k.typ === "hls" || k.typ === "mp4")));
  assert.ok(!daten.some((k) => k.url.includes("192.168")));
  assert.equal(new Set(daten.map((k) => k.id)).size, daten.length);
});

test("Auswahl ist ausgewogen: kleine Länder bekommen ihren Mindestanteil", () => {
  const a = lc.waehleAus(daten, 60);
  const pro = (l) => a.filter((k) => k.land === l).length;
  assert.ok(pro("NO") >= lc.MIN_PRO_LAND);
  assert.equal(pro("ID"), 5); // weniger als das Minimum vorhanden → alle
  assert.ok(pro("US") <= 60);
  assert.equal(new Set(a.map((k) => k.id)).size, a.length);
});

test("Suche nach Land, deutschem Namen und Stadt", () => {
  assert.equal(lc.suche("Norwegen").length, 20);
  assert.ok(lc.suche("Kalifornien").length > 0);
  assert.equal(lc.suche("Seattle")[0].ort, "Seattle I-5 at Mercer, Washington, USA");
  assert.ok(lc.suche("Bali").every((k) => k.land === "ID"));
  assert.equal(lc.suche("Timbuktu").length, 0);
});

test("Signierte Adresse: echt, verändert, abgelaufen", () => {
  const url = "https://wzmedia.dot.ca.gov/D1/cam1.stream/playlist.m3u8";
  const q = Object.fromEntries(new URL("http://x" + lc.signiere(url)).searchParams);
  assert.equal(lc.pruefeSignatur(q).url, url);
  const fremd = Buffer.from("https://boese.example/").toString("base64url");
  assert.equal(lc.pruefeSignatur({ ...q, u: fremd }).code, 403);
  assert.equal(lc.pruefeSignatur({ ...q, s: q.s.slice(0, -2) + "AA" }).code, 403);
  const alt = Object.fromEntries(new URL("http://x" + lc.signiere(url, Date.now() - 1000)).searchParams);
  assert.equal(lc.pruefeSignatur(alt).code, 410);
});

test("Adress-Prüfung blockt http, Zugangsdaten, Heimnetz, Tailscale", () => {
  assert.equal(lc.pruefeAdresse("https://video.dot.state.mn.us/a.m3u8").ok, true);
  for (const u of ["http://video.dot.state.mn.us/a", "https://user:pw@x.example/a", "https://localhost/a", "https://127.0.0.1/a",
    "https://10.0.0.5/a", "https://[::1]/a", "https://mac.tailb0e1a5.ts.net/a", "https://drucker.local/a", "file:///etc/passwd"]) {
    assert.equal(lc.pruefeAdresse(u).ok, false, u);
  }
  for (const ip of ["10.1.2.3", "172.20.0.1", "192.168.0.1", "100.100.46.113", "169.254.169.254", "127.0.0.1", "0.0.0.0", "::1", "fd00::1", "fe80::1", "::ffff:192.168.1.1"]) {
    assert.equal(lc.istPrivateAdresse(ip), true, ip);
  }
  for (const ip of ["8.8.8.8", "151.101.1.1", "2606:4700::1111"]) assert.equal(lc.istPrivateAdresse(ip), false, ip);
});

test("DNS-Prüfung beim Verbinden lehnt private Ziele ab", async () => {
  const err = await new Promise((r) => lc.sichererLookup("localhost", {}, (e) => r(e)));
  assert.match(String(err?.message), /privat/);
});

test("Wiedergabeliste: alle Adressen signiert, http-Teile entfernt", () => {
  const bis = Date.now() + 60000;
  const text = [
    "#EXTM3U", "#EXT-X-VERSION:3", '#EXT-X-KEY:METHOD=AES-128,URI="key.bin"', "#EXTINF:2.0,", "seg1.ts",
    "#EXTINF:2.0,", "https://cdn.example.com/seg2.ts", "#EXTINF:2.0,", "http://unsicher.example/seg3.ts", "#EXTINF:2.0,", "https://10.0.0.1/seg4.ts",
  ].join("\n");
  const aus = lc.schreibeM3u8Um(text, "https://wzmedia.dot.ca.gov/D1/cam.stream/playlist.m3u8", bis).split("\n");
  assert.match(aus[2], /URI="\/livecam\/stream\?u=/);
  assert.match(aus[4], /^\/livecam\/stream\?u=/);
  const q4 = Object.fromEntries(new URL("http://x" + aus[4]).searchParams);
  assert.equal(lc.pruefeSignatur(q4).url, "https://wzmedia.dot.ca.gov/D1/cam.stream/seg1.ts");
  assert.match(aus[6], /^\/livecam\/stream\?u=/);
  assert.equal(aus[8], "");
  assert.equal(aus[10], "");
});

function antwort(status, headers, body) {
  const s = new PassThrough();
  s.statusCode = status; s.headers = headers;
  setImmediate(() => s.end(body));
  return s;
}

test("Weiterleitungen werden einzeln geprüft", async () => {
  const fake = async (url) => url.includes("start") ? antwort(302, { location: "https://169.254.169.254/latest/meta-data" }, "") : antwort(200, {}, "ok");
  await assert.rejects(lc.sichererAbruf("https://cdn.example.com/start.m3u8", { abruf: fake }), /privat/);
  let n = 0;
  const kreis = async () => { n++; return antwort(301, { location: "https://cdn.example.com/x" + n }, ""); };
  await assert.rejects(lc.sichererAbruf("https://cdn.example.com/a", { abruf: kreis }), /Weiterleitungen/);
  assert.equal(n, 4);
});

test("Durchreicher: Liste umschreiben, Segmente durchreichen, Webseiten ablehnen", async () => {
  lc._setzeAbruf(async (url) => {
    if (url.endsWith(".m3u8")) return antwort(200, { "content-type": "application/vnd.apple.mpegurl" }, "#EXTM3U\n#EXTINF:2,\nseg.ts\n");
    if (url.endsWith(".ts")) return antwort(200, { "content-type": "video/mp2t" }, Buffer.from("TSDATA"));
    return antwort(200, { "content-type": "text/html" }, "<script>alert(1)</script>");
  });
  const app = express();
  lc.livecamsRouten(app, (fn) => (req, res) => Promise.resolve(fn(req, res)));
  const server = http.createServer(app).listen(0);
  const basis = `http://127.0.0.1:${server.address().port}`;
  try {
    const liste = await fetch(basis + lc.signiere("https://wzmedia.dot.ca.gov/D1/cam.stream/playlist.m3u8"));
    assert.equal(liste.status, 200);
    const text = await liste.text();
    const seg = text.split("\n").find((z) => z.startsWith("/livecam/"));
    assert.ok(seg);
    const s = await fetch(basis + seg);
    assert.equal(s.status, 200);
    assert.equal(await s.text(), "TSDATA");
    assert.equal((await fetch(basis + lc.signiere("https://wzmedia.dot.ca.gov/seite"))).status, 415);
    assert.equal((await fetch(basis + "/livecam/stream?u=aGFsbG8&b=9999999999&s=falsch")).status, 403);
    const l = await (await fetch(basis + "/api/livecams")).json();
    assert.ok(l.punkte.length > 0 && l.gesamt === daten.length);
    const k = await (await fetch(basis + "/api/livecams/kamera/" + l.punkte[0][0])).json();
    assert.match(k.kamera.stream, /^\/livecam\/stream\?/);
    assert.ok(!("url" in k.kamera));
  } finally {
    server.close();
    lc._setzeAbruf(null);
  }
});

test("Sprache: zeigen, Ort, nächste, Runde, wie viele, aus", async () => {
  lc._kontextLeeren();
  const a = await lc.quickCommand("Friday, zeig mir die Live-Kameras", "t");
  assert.deepEqual(a.actions, ["weltgeschehen", "livecams"]);
  const s = await lc.quickCommand("zeig mir eine Live-Kamera in Seattle", "t");
  assert.ok(s.actions.some((x) => x.startsWith("livecam:")));
  assert.match(s.answer, /Seattle/);
  const n = await lc.quickCommand("Live-Kamera in Norwegen", "t");
  const id1 = n.actions.find((x) => x.startsWith("livecam:"));
  const w = await lc.quickCommand("nächste Kamera", "t");
  const id2 = w.actions.find((x) => x.startsWith("livecam:"));
  assert.ok(id1 && id2 && id1 !== id2);
  assert.ok((await lc.quickCommand("starte eine Live-Kamera-Runde", "t")).actions.includes("livecam_runde"));
  assert.match((await lc.quickCommand("wie viele Live-Kameras gibt es", "t")).answer, /226/);
  assert.match((await lc.quickCommand("Live-Kamera in Timbuktu", "t")).answer, /keine/);
  assert.deepEqual((await lc.quickCommand("Live-Kameras aus", "t")).actions, ["livecams_aus"]);
  assert.equal(await lc.quickCommand("nächste Kamera", "t"), null); // nach „aus“ kein Kontext mehr
});

test("Sprache: fremde Befehle bleiben bei ihren Modulen", async () => {
  for (const t of ["öffne die Live-Kamera", "öffne die Kamera-Zentrale", "zeig mir die Kameras", "starte die Kamera-Wache",
    "zeig mir, was in der Welt passiert", "nächste Kamera", "Kamera aus", "zeig mir die Schiffe"]) {
    lc._kontextLeeren();
    assert.equal(await lc.quickCommand(t, "fremd"), null, t);
  }
});
