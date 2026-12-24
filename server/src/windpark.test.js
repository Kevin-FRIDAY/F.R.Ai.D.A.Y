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
