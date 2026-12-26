import test from "node:test";
import assert from "node:assert/strict";
import { erkenne, planen, ansage, _setzeFetch, FLAECHEN } from "./windpark.js";

test("erkennt Windpark-Wünsche", () => {
  assert.ok(erkenne("Friday, bau mir in Deutschland einen Windpark"));
  assert.ok(erkenne("plane einen Offshore-Windpark in der Nordsee"));
  assert.equal(erkenne("bau mir ein einzelnes Windrad"), null);
  assert.equal(erkenne("wie ist das Wetter"), null);
});

test("plant ohne Netz mit Ersatzwerten", async () => {
  _setzeFetch(async () => { throw new Error("offline"); });
  const p = await planen("N-10.1");
  _setzeFetch(null);
  assert.equal(p.anzahl, 133);
  assert.equal(p.anlagen.length, 133);
  assert.ok(p.suche.gerechnet > 11000);
  assert.ok(p.vermessung.anzahl > 50);
  assert.ok(p.bohrungen.length >= 20);
  assert.ok(p.kosten.gesamt > 3000 && p.kosten.gesamt < 9000, `Kosten ${p.kosten.gesamt}`);
  assert.ok(p.kosten.ct > 4 && p.kosten.ct < 12, `ct ${p.kosten.ct}`);
  assert.ok(p.ertrag.nachlauf > 0 && p.ertrag.nachlauf < 0.2);
  // Anlagen liegen alle in der Fläche und halten Abstand
  for (let i = 0; i < p.anlagen.length; i++) for (let j = i + 1; j < p.anlagen.length; j++) {
    const a = p.anlagen[i], b = p.anlagen[j];
    const d = Math.hypot((a.lat - b.lat) * 110574, (a.lon - b.lon) * 111320 * Math.cos(a.lat * Math.PI / 180));
    assert.ok(d > 700, `zu dicht: ${d}`);
  }
  const a = ansage(p);
  assert.equal(a.schritte.length, 8);
  for (const s of a.schritte) assert.ok(a.text.includes(s.start));
  assert.ok(FLAECHEN.some((f) => f.id === p.gebiet && f.stand === "frei"));
});

test("sucht ohne Netz selbst eine freie Fläche in der Nordsee", async () => {
  _setzeFetch(async () => { throw new Error("offline"); });
  const p = await planen("suche", 2000);
  _setzeFetch(null);
  assert.ok(p.freisuche, "Suche gelaufen");
  assert.ok(p.freisuche.zaehl.felder > 2000);
  assert.ok(p.freisuche.zaehl.parks > 0 && p.freisuche.zaehl.schifffahrt > 0 && p.freisuche.zaehl.schutz > 0);
  assert.equal(p.anzahl, 133);
  assert.ok(p.flaeche.km2 >= 200);
  const a = ansage(p);
  assert.ok(a.text.includes("Felder geteilt"));
});

// v15.6.0: „Friday, lass uns einen Windpark bauen“ – erst schauen, wo noch was frei ist, dann bauen
import { quickCommand, holeSuche, holePlan } from "./windpark.js";
import { regionenAusSatz, REGIONEN } from "./windsuche.js";

test("v15.6.0: Gebiete aus dem Satz", () => {
  assert.deepEqual(regionenAusSatz("lass uns einen windpark bauen"), REGIONEN.map((r) => r.id));
  assert.deepEqual(regionenAusSatz("bau einen windpark in der ostsee"), ["ostsee"]);
  assert.deepEqual(regionenAusSatz("windpark in deutschland"), ["nordsee", "ostsee", "land"]);
  assert.deepEqual(regionenAusSatz("offshore windpark in deutschland"), ["nordsee", "ostsee"]);
  assert.deepEqual(regionenAusSatz("windpark in den usa"), ["usa"]);
  assert.deepEqual(regionenAusSatz("windpark an land"), ["land"]);
});

async function suchlauf(satz) {
  const r = await quickCommand(satz);
  assert.match(r.answer, /^Okay Boss, klingt gut, lass mich mal machen\./);
  assert.ok(r.answer.includes("wo noch was frei ist"));
  assert.equal(r.actions[0], "weltgeschehen");
  assert.match(r.actions[1], /^windpark-suche:/);
  const id = r.actions[1].split(":")[1];
  let j;
  for (let i = 0; i < 600; i++) { j = holeSuche(id); if (j.status === "fertig") break; await new Promise((x) => setTimeout(x, 50)); }
  assert.equal(j.status, "fertig");
  return j;
}

test("v15.6.0: Suchlauf über alle Gebiete ohne Netz – vergleicht und plant im günstigsten", async () => {
  _setzeFetch(async () => { throw new Error("offline"); });
  try {
    const j = await suchlauf("Friday, lass uns einen Windpark bauen");
    assert.equal(j.fehler, null);
    const gebiete = j.meldungen.filter((m) => m.art === "gebiet");
    assert.equal(gebiete.length, 4);
    for (const g of gebiete) { assert.ok(g.text.length > 30); assert.ok(g.daten.zellen.length > 500, g.daten.region.id); assert.ok(g.daten.raster); }
    assert.ok(gebiete.some((g) => g.text.startsWith("In der Ostsee")));
    assert.ok(gebiete.some((g) => g.text.startsWith("Vor der US-Ostküste")));
    const v = j.meldungen.find((m) => m.art === "vergleich");
    assert.match(v.text, /Noch frei wäre etwas .* oder .*Am günstigsten ist es/);
    const p = holePlan(j.plan);
    assert.ok(p, "Plan da");
    assert.equal(p.region.id, v.daten.gewaehlt);
    const m = j.meldungen.find((x) => x.art === "plan");
    for (const s of p.schritte) assert.ok(m.text.includes(s.start), s.art);
    assert.ok(m.text.includes("Keine berührt eine andere"));
    // Keine Anlage berührt eine andere: Abstand mindestens 3 Rotordurchmesser
    assert.ok(p.suche.minAbstand >= 3 * p.anlage.rotor - 1, `minAbstand ${p.suche.minAbstand}`);
  } finally { _setzeFetch(null); }
});

test("v15.6.0: Ostsee mit Wassertiefe, an Land mit Geländehöhe", async () => {
  _setzeFetch(async () => { throw new Error("offline"); });
  try {
    const see = holePlan((await suchlauf("bau mir einen Windpark in der Ostsee")).plan);
    assert.equal(see.region.id, "ostsee");
    assert.equal(see.land, false);
    assert.ok(see.anlagen.every((a) => a.tiefe >= 10));
    assert.ok(see.kosten.ct > 4 && see.kosten.ct < 14, `ct ${see.kosten.ct}`);
    const land = holePlan((await suchlauf("lass uns einen Windpark an Land bauen")).plan);
    assert.equal(land.region.id, "land");
    assert.equal(land.land, true);
    assert.equal(land.anlage.mw, 7);
    assert.ok(land.anlagen.every((a) => typeof a.hoehe === "number" && a.tiefe === undefined));
    assert.equal(land.vermessung.art, "drohne");
    assert.equal(land.bohrTiefe, 40);
    assert.ok(land.kosten.ct > 3 && land.kosten.ct < 12, `ct ${land.kosten.ct}`);
    assert.ok(land.suche.minAbstand >= 3 * land.anlage.rotor - 1);
  } finally { _setzeFetch(null); }
});

test("v15.6.0: genannte FEP-Fläche plant weiter direkt", async () => {
  _setzeFetch(async () => { throw new Error("offline"); });
  try {
    const r = await quickCommand("bau mir einen Windpark auf der Fläche N 10 1");
    assert.match(r.actions[1], /^windpark:/);
  } finally { _setzeFetch(null); }
});
