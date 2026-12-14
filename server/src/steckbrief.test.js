// v6.8.0 Welt-Steckbrief: alles auf dem Globus anklickbar (Seen, Berge, Firmen …) – mit nachgebauten Antworten der Quellen.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import fs from "node:fs";

process.env.FRIDAY_DATA_DIR ||= fs.mkdtempSync(path.join(os.tmpdir(), "steckbrief-"));
const N = await import("./dossier/netz.js");
const S = await import("./steckbrief.js");

const menge = (amount, unit) => ({ mainsnak: { snaktype: "value", datavalue: { value: { amount: String(amount), unit: unit ? `http://www.wikidata.org/entity/${unit}` : "1" } } }, rank: "normal" });
const item = (id) => ({ mainsnak: { snaktype: "value", datavalue: { value: { id } } }, rank: "normal" });
const zeit = (time, precision = 9) => ({ mainsnak: { snaktype: "value", datavalue: { value: { time, precision } } }, rank: "normal" });
const mitStand = (s, time) => ({ ...s, qualifiers: { P585: [{ datavalue: { value: { time, precision: 9 } } }] } });

const ENT = {
  Q4127: { labels: { de: { value: "Bodensee" } }, descriptions: { de: { value: "See im Alpenvorland" } }, sitelinks: { dewiki: { title: "Bodensee" } },
    claims: { P31: [item("Q23397")], P17: [item("Q183"), item("Q40")], P2046: [menge("+536", "Q712226")], P4511: [menge("+251", "Q11573")], P2234: [menge("+48", "Q4243638")], P2044: [menge("+395", "Q11573")], P625: [{ mainsnak: { snaktype: "value", datavalue: { value: { latitude: 47.6, longitude: 9.4 } } } }] } },
  Q3375: { labels: { de: { value: "Zugspitze" } }, descriptions: { de: { value: "höchster Berg Deutschlands" } }, sitelinks: { dewiki: { title: "Zugspitze" } },
    claims: { P31: [item("Q8502")], P2044: [menge("+2962", "Q11573")], P4552: [item("Q1286")], P793: [{ mainsnak: { snaktype: "value", datavalue: { value: { id: "Q1194369" } } }, qualifiers: { P585: [{ datavalue: { value: { time: "+1820-08-27T00:00:00Z", precision: 11 } } }] } }] } },
  Q81230: { labels: { de: { value: "Siemens" } }, descriptions: { de: { value: "deutscher Technologiekonzern" } }, sitelinks: { dewiki: { title: "Siemens" } },
    claims: { P31: [item("Q891723")], P452: [item("Q11016")], P1128: [mitStand(menge("+300000"), "+2019-00-00T00:00:00Z"), mitStand(menge("+320000"), "+2023-00-00T00:00:00Z")],
      P2139: [mitStand(menge("+77800000000", "Q4916"), "+2023-00-00T00:00:00Z")], P571: [zeit("+1847-10-01T00:00:00Z", 10)], P112: [item("Q57188")], P159: [item("Q1726")] } },
  Q42: { labels: { de: { value: "Jemand" } }, claims: { P31: [item("Q5")] } },
  Q97: { labels: { de: { value: "Atlantischer Ozean" } }, descriptions: { de: { value: "Ozean" } }, claims: { P31: [item("Q9430")], P2046: [menge("+106460000", "Q712226")], P4511: [menge("+8486", "Q11573")] } },
};
const LABELS = { Q23397: "See", Q183: "Deutschland", Q40: "Österreich", Q1286: "Wettersteingebirge", Q11016: "Technologie", Q1726: "München", Q891723: "Aktiengesellschaft", Q8502: "Berg", Q9430: "Ozean", Q57188: "Werner von Siemens" };
const WIKI = {
  Bodensee: "Der Bodensee ist ein See im Alpenvorland. Er liegt an Deutschland, Österreich und der Schweiz und ist mit 536 km² der drittgrößte See Mitteleuropas.\nDas Becken des Bodensees entstand in mehreren Eiszeiten durch den Rheingletscher, seine heutige Form erhielt er vor etwa 15.000 Jahren.",
  Zugspitze: "Die Zugspitze ist mit 2962 m der höchste Berg Deutschlands.",
  Siemens: "Die Siemens AG ist ein börsennotierter Technologiekonzern mit Sitz in München. Siemens ist in den Bereichen Industrie, Infrastruktur und Mobilität tätig.",
};

let aufrufe = [];
function fakeFetch(url) {
  aufrufe.push(url);
  const ok = (daten) => Promise.resolve({ ok: true, headers: { get: () => null }, text: async () => JSON.stringify(daten), arrayBuffer: async () => new ArrayBuffer(0) });
  let m;
  if ((m = url.match(/Special:EntityData\/(Q\d+)\.json/))) return ENT[m[1]] ? ok({ entities: { [m[1]]: ENT[m[1]] } }) : Promise.resolve({ ok: false, status: 404, headers: { get: () => null } });
  if (url.includes("wbgetentities")) {
    const ids = decodeURIComponent(url.match(/ids=([^&]+)/)[1]).split("|");
    return ok({ entities: Object.fromEntries(ids.map((id) => [id, { labels: LABELS[id] ? { de: { value: LABELS[id] } } : {} }])) });
  }
  if (url.includes("wbsearchentities")) {
    const q = decodeURIComponent(url.match(/search=([^&]+)/)[1]).toLowerCase();
    const map = { bodensee: "Q4127", zugspitze: "Q3375", siemens: "Q81230" };
    return ok({ search: map[q] ? [{ id: "Q99999", description: "Wikimedia-Begriffsklärungsseite" }, { id: map[q] }] : [] });
  }
  if (url.includes("wikipedia.org/w/api.php")) {
    const t = decodeURIComponent(url.match(/titles=([^&]+)/)[1]);
    return ok({ query: { pages: [WIKI[t] ? { title: t, extract: WIKI[t], fullurl: `https://de.wikipedia.org/wiki/${t}`, thumbnail: { source: `https://upload/${t}.jpg` } } : { missing: true }] } });
  }
  if (url.includes("nominatim") && url.includes("/reverse")) {
    const lat = Number(url.match(/lat=([-\d.]+)/)[1]);
    if (Math.abs(lat - 47.6) < 0.2) return ok({ name: "Bodensee", category: "natural", type: "water", lat: "47.6", lon: "9.4", boundingbox: ["47.4", "47.9", "8.9", "9.8"], osm_type: "relation", osm_id: 1, extratags: { wikidata: "Q4127" } });
    if (Math.abs(lat - 48.0) < 0.01) return ok({ name: "Bäckerei Huber", category: "shop", type: "bakery", lat: "48.0", lon: "11.0", boundingbox: ["47.9999", "48.0001", "10.9999", "11.0001"], osm_type: "node", osm_id: 7, extratags: { opening_hours: "Mo-Fr", "brand:wikidata": "Q81230", brand: "Siemens" }, address: { village: "Irgendwo", country: "Deutschland" } });
    return ok({ error: "Unable to geocode" });
  }
  if (url.includes("query.wikidata.org")) {
    const q = decodeURIComponent(url.split("query=")[1]);
    const zeilen = q.includes("VALUES ?k")
      ? [{ item: { value: "http://www.wikidata.org/entity/Q4127" }, itemLabel: { value: "Bodensee" }, dist: { value: "3.2" }, links: { value: "120" }, loc: { value: "Point(9.4 47.6)" } }]
      : [{ item: { value: "http://www.wikidata.org/entity/Q3375" }, itemLabel: { value: "Zugspitze" }, dist: { value: "1.2" }, links: { value: "90" }, loc: { value: "Point(10.98 47.42)" } },
         { item: { value: "http://www.wikidata.org/entity/Q4127" }, itemLabel: { value: "Bodensee" }, dist: { value: "8" }, links: { value: "120" }, loc: { value: "Point(9.4 47.6)" } }];
    return ok({ results: { bindings: zeilen } });
  }
  return Promise.resolve({ ok: false, status: 404, headers: { get: () => null } });
}

beforeEach(() => { N.setzeFetch(fakeFetch); S._leeren(); aufrufe = []; });

test("See-Steckbrief: Größe, Tiefe, Volumen und Alter wörtlich aus Wikipedia", async () => {
  const sb = await S.steckbriefZu("Q4127");
  assert.equal(sb.name, "Bodensee");
  assert.equal(sb.art.id, "see");
  const f = Object.fromEntries(sb.fakten.map((x) => [x.feld, x.wert]));
  assert.equal(f.flaeche, "536 km²");
  assert.equal(f.tiefe, "251 m");
  assert.equal(f.volumen, "48 km³");
  assert.match(f.alter, /vor etwa 15\.000 Jahren/, "Alter steht wörtlich in der Quelle");
  assert.deepEqual(sb.fakten.slice(0, 3).map((x) => x.feld), ["flaeche", "tiefe", "volumen"], "beim See zuerst Größe und Tiefe");
  assert.equal(f.land, "Deutschland, Österreich");
  assert.match(sb.sprechtext, /Bodensee.*536 Quadratkilometer.*251 Meter/);
  assert.equal(sb.bild, "https://upload/Bodensee.jpg");
});

test("Berg: Höhe, Gebirge, Erstbesteigung; Alter ehrlich ‚keine Angabe‘", async () => {
  const sb = await S.steckbriefZu("Q3375");
  const f = Object.fromEntries(sb.fakten.map((x) => [x.feld, x]));
  assert.equal(sb.art.id, "berg");
  assert.equal(f.hoehe.wert, "2.962 m");
  assert.equal(f.gebirge.wert, "Wettersteingebirge");
  assert.equal(f.erstbesteigung.wert, "27. August 1820");
  assert.ok(f.alter.leer, "kein Alter in den Quellen → nichts erfinden");
});

test("Firma: neueste Mitarbeiterzahl, Umsatz in Mrd., keine Personen (Gründer)", async () => {
  const sb = await S.steckbriefZu("Q81230");
  const f = Object.fromEntries(sb.fakten.map((x) => [x.feld, x]));
  assert.equal(sb.art.id, "firma");
  assert.equal(f.mitarbeiter.wert, "320.000");
  assert.equal(f.mitarbeiter.stand, "2023");
  assert.equal(f.umsatz.wert, "77,8 Mrd. €");
  assert.equal(f.branche.wert, "Technologie");
  assert.ok(!sb.fakten.some((x) => /Werner/.test(x.wert)), "Gründer (Person) wird nie gelesen");
  assert.deepEqual(sb.fakten.slice(0, 2).map((x) => x.feld), ["mitarbeiter", "umsatz"]);
});

test("Personen werden abgelehnt", async () => {
  await assert.rejects(S.steckbriefZu("Q42"), /keine Steckbriefe/);
});

test("Antippen: See an der Stelle, In der Nähe ohne doppelten Eintrag, Blick gemerkt", async () => {
  const r = await S.steckbriefAn(47.61, 9.35, { zoom: 10 });
  assert.equal(r.haupt.id, "Q4127");
  assert.deepEqual(r.nah.map((x) => x.id), ["Q3375"]);
  assert.ok(aufrufe.some((u) => u.includes("layer=natural,poi,manmade")));
  assert.equal(S.letzterBlick().zoom, 10);
});

test("Antippen: Laden ohne Wikidata → nur Kartenangaben + Marke als Firma verlinkt", async () => {
  const r = await S.steckbriefAn(48.0, 11.0, { zoom: 17 });
  assert.equal(r.haupt.name, "Bäckerei Huber");
  assert.equal(r.haupt.nurKarte, true);
  assert.equal(r.haupt.art.id, "firma");
  assert.deepEqual(r.haupt.marke, { id: "Q81230", name: "Siemens" });
});

test("Antippen aufs offene Meer (Globus) → Ozean-Steckbrief", async () => {
  const r = await S.steckbriefAn(30, -40, { zoom: 3, meer: true });
  assert.equal(r.haupt.name, "Atlantischer Ozean");
  assert.equal(r.haupt.art.id, "meer");
  assert.equal(S.meerAn(55, 18).name, "Ostsee");
  assert.equal(S.meerAn(0, -120).name, "Pazifischer Ozean");
  assert.equal(S.meerAn(-20, 70).name, "Indischer Ozean");
});

test("Sprache: „Was ist das für ein See?“ nutzt die angetippte Stelle", async () => {
  assert.match((await S.quickCommand("Friday, was ist das für ein See?")).answer, /Tipp erst/);
  S.merkeBlick({ lat: 47.55, lon: 9.5, zoom: 9 });
  const r = await S.quickCommand("Friday, was ist das für ein See?");
  assert.deepEqual(r.actions, ["steckbrief:Q4127"]);
  assert.match(r.answer, /Bodensee/);
});

test("Sprache: Fragen nach Tiefe, Höhe, Firma", async () => {
  const tief = await S.quickCommand("Wie tief ist der Bodensee?");
  assert.equal(tief.answer, "Bodensee ist an der tiefsten Stelle 251 Meter tief.");
  const hoch = await S.quickCommand("wie hoch ist die Zugspitze");
  assert.equal(hoch.answer, "Zugspitze ist 2.962 Meter hoch.");
  const ma = await S.quickCommand("Wie viele Mitarbeiter hat Siemens?");
  assert.match(ma.answer, /320\.000 Mitarbeiter, Stand 2023/);
  const was = await S.quickCommand("Was macht die Firma Siemens?");
  assert.match(was.answer, /Technologiekonzern/);
  const sb = await S.quickCommand("Steckbrief Zugspitze");
  assert.deepEqual(sb.actions, ["steckbrief:Q3375"]);
});

test("Sprache: lässt andere Befehle in Ruhe", async () => {
  assert.equal(await S.quickCommand("Wie alt ist mein Sohn?"), null);
  assert.equal(await S.quickCommand("Steckbrief Japan"), null, "Länder macht das Länder-Fenster");
  assert.equal(await S.quickCommand("was ist das"), null, "ohne angetippte Stelle → vielleicht Kamera");
  assert.equal(await S.quickCommand("wie spät ist es"), null);
  assert.equal(await S.quickCommand("wie hoch ist der Strompreis"), null);
});
