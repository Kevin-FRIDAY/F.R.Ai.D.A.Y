// v13.9.0 Ideen-Tresor Teil 5a: Gratis-Spiele, Film-Tipps, Licht nach der Sonne, Wochenbericht, Stimmgerät/Metronom.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
process.env.FRIDAY_DATA_DIR ||= fs.mkdtempSync(path.join(os.tmpdir(), "ideen5-"));
const H = await import("./ideen-hilfe.js");
const IB = await import("./ideen-bau.js");
const G = await import("./gratisspiele.js");
const FT = await import("./filmtipps.js");
const S = await import("./sonnenlicht.js");
const W = await import("./wochenbericht.js");
const frag = async (s) => (await IB.quickCommand(s)) || { answer: null, actions: [] };
H.setzeOrt({ lat: 52.52, lon: 13.4, name: "Berlin" });

test("Gratis-Spiele: Epic-Antwort auswerten", () => {
  const jetzt = new Date("2026-12-25T12:00:00Z");
  const j = { data: { Catalog: { searchStore: { elements: [
    { title: "Spiel A", promotions: { promotionalOffers: [{ promotionalOffers: [{ startDate: "2026-12-24T16:00:00Z", endDate: "2026-12-31T16:00:00Z", discountSetting: { discountPercentage: 0 } }] }], upcomingPromotionalOffers: [] } },
    { title: "Spiel B", promotions: { promotionalOffers: [], upcomingPromotionalOffers: [{ promotionalOffers: [{ startDate: "2026-12-31T16:00:00Z", endDate: "2027-01-07T16:00:00Z", discountSetting: { discountPercentage: 0 } }] }] } },
    { title: "Rabatt C", promotions: { promotionalOffers: [{ promotionalOffers: [{ startDate: "2026-12-20T16:00:00Z", endDate: "2026-12-31T16:00:00Z", discountSetting: { discountPercentage: 50 } }] }] } },
  ] } } } };
  const e = G.epicAuswerten(j, jetzt);
  assert.deepEqual(e.jetzt.map((x) => x.titel), ["Spiel A"]);
  assert.deepEqual(e.bald.map((x) => x.titel), ["Spiel B"]);
  assert.match(G.satz(e, [{ titel: "Hades", preis: 4.99, statt: 24.99, prozent: 80 }]), /Gerade gratis bei Epic: Spiel A.*Spiel B.*Hades für 4,99 Dollar/);
});

test("Film-Tipps: ohne Schlüssel Hinweis, mit Schlüssel Liste mit Anbieter, Geschmack merken", async () => {
  assert.match((await frag("Was soll ich heute schauen?")).answer, /TMDB-Schlüssel.*Verbindungen/);
  assert.match((await frag("Ich mag Science-Fiction Filme")).answer, /science-fiction/);
  const V = await import("./verbindungen.js");
  V.set("tmdb", { key: "x".repeat(32) });
  H.setzeFetch(async (url) => {
    if (/discover\/movie/.test(url)) { assert.match(url, /with_genres=878/); return { results: [{ id: 1, title: "Dune: Part Two", vote_average: 8.2, release_date: "2024-02-27" }] }; }
    if (/watch\/providers/.test(url)) return { results: { DE: { flatrate: [{ provider_name: "Netflix" }] } } };
    return {};
  });
  assert.match((await frag("Was soll ich heute schauen?")).answer, /Dune: Part Two \(2024\), 8,2 von 10, läuft bei Netflix/);
  H.setzeFetch(null);
  const st = await FT.status();
  assert.equal(st.eingerichtet, true);
});

test("Sonnenstand: Mittag hoch, Nacht negativ, Licht warm/kühl", () => {
  const mittag = S.sonnenhoehe(52.52, 13.4, new Date("2026-06-21T11:10:00Z"));
  assert.ok(mittag > 55 && mittag < 65, `Mittag ${mittag}`);
  assert.ok(S.sonnenhoehe(52.52, 13.4, new Date("2026-06-21T23:00:00Z")) < 0);
  const z = S.sonnenzeiten(52.52, 13.4, new Date(2026, 11, 21, 12));
  assert.ok(z.auf && z.unter && z.unter > z.auf);
  assert.ok(S.lichtFuer(-10).ct > S.lichtFuer(40).ct && S.lichtFuer(-10).bri < S.lichtFuer(40).bri);
});

test("Wochenbericht und Stimmgerät per Sprache", async () => {
  assert.match((await frag("Wie war meine Woche?")).answer, /Deine Woche/);
  const m = await frag("Metronom 120");
  assert.deepEqual(m.actions, ["metronom:120"]);
  assert.deepEqual((await frag("Metronom aus")).actions, ["metronom:0"]);
  const s = await frag("Stimm meine Gitarre");
  assert.deepEqual(s.actions, ["stimmgeraet:gitarre"]);
  assert.match(s.answer, /E A D G H E/);
  assert.match((await frag("Licht nach der Sonne an")).answer, /Philips Hue/);
});
