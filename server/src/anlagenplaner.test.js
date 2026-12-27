import test from "node:test";
import assert from "node:assert/strict";
import { setzeFetch } from "./dossier/netz.js";
import { erkenne, planen } from "./anlagenplaner.js";
import { gestellAuslegen } from "./planer/solarpark.js";
import { kabelWahl } from "./planer/ladepark.js";
import { schneelast, windzone } from "./planer/kern.js";

const KARTE = { lat: 51.34, lon: 12.37 };

test("erkennt Solarpark, Ladepark und Batteriespeicher", () => {
  assert.equal(erkenne("Friday, bau mir in Brandenburg einen Solarpark").planer.id, "solarpark");
  assert.equal(erkenne("plane einen 100 MW Solarpark in Deutschland").mwp, 100);
  assert.equal(erkenne("bau mir in Leipzig Ladestationen für E-Autos").planer.id, "ladepark");
  assert.equal(erkenne("bau mir einen Batteriespeicher bei Magdeburg").planer.id, "speicher");
  assert.equal(erkenne("wo ist die nächste Ladesäule"), null);
  assert.equal(erkenne("bau mir eine Solaranlage aufs Dach"), null);
  assert.equal(erkenne("wie viel speicher brauchst du"), null);
  assert.equal(erkenne("Friday, bau mir in Deutschland einen Windpark"), null);
});

test("Normen-Werte stimmen", () => {
  assert.ok(Math.abs(schneelast(100) - 0.85) < 1e-9); // Mindestwert Zone 2
  assert.ok(schneelast(800) > 1.5);
  assert.ok(windzone(54.3, 8.8).vb0 >= windzone(48.1, 11.6).vb0); // Küste windiger als München
  const k = kabelWahl(150, 60);
  assert.ok(k.spannungsfall <= 2, `Spannungsfall ${k.spannungsfall}`);
});

test("Gestell: das leichteste Profil hält, das kleinste nicht", () => {
  const g = gestellAuslegen({ lat: 52.4, lon: 13.5, hoeheM: 50, neigung: 20 });
  assert.ok(g.best.ausnutzung <= 1, "gewähltes Profil hält");
  assert.ok(g.leicht.ausnutzung > 1, "zu leichtes Profil versagt");
});

for (const [id, satz] of [
  ["solarpark", "bau mir hier einen Solarpark"],
  ["ladepark", "bau mir hier Ladestationen für E-Autos"],
  ["speicher", "bau mir hier einen Batteriespeicher"],
]) {
  test(`plant ${id} ohne Netz mit Ersatzdaten`, async () => {
    setzeFetch(async () => { throw new Error("offline"); });
    try {
      const p = await planen(id, satz, { karte: KARTE });
      assert.ok(p.id && p.schritte.length >= 7);
      for (const s of p.schritte) {
        assert.ok(s.karte && s.karte.zahl, `Karte fehlt in ${s.art || s.id}`);
        assert.ok(p.ansage.includes(s.start), "Schritt folgt der Stimme");
      }
      assert.ok(p.kosten && p.ertrag);
      assert.doesNotMatch(p.ansage, /nur (ein )?entwurf/i);
    } finally { setzeFetch(null); }
  });
}

// v15.8.0: „Friday, lass uns einen Solarpark bauen“ – erst schauen, wo noch was frei ist (wie beim Windpark)
import { quickCommand as apQuick, holeSolarSuche, solarGebieteAusSatz } from "./anlagenplaner.js";
import { holePlan as apPlan } from "./planer/kern.js";

test("v15.8.0: Solar-Gegenden aus dem Satz", () => {
  assert.deepEqual(solarGebieteAusSatz("lass uns einen solarpark bauen"), ["lausitz", "niederbayern", "andalusien", "kalifornien"]);
  assert.deepEqual(solarGebieteAusSatz("bau einen solarpark in deutschland"), ["lausitz", "altmark", "niederbayern"]);
  assert.deepEqual(solarGebieteAusSatz("bau einen solarpark in spanien"), ["andalusien"]);
});

test("v15.8.0: Solar-Suchlauf ohne Netz – vergleicht die Gegenden und plant in der günstigsten", async () => {
  setzeFetch(async () => { throw new Error("offline"); });
  try {
    const r = await apQuick("Friday, lass uns einen Solarpark bauen");
    assert.match(r.answer, /^Okay Boss, klingt gut, lass mich mal machen\. Ich schaue mal, wo noch was frei ist\.$/);
    assert.match(r.actions[1], /^anlage-suche:/);
    const id = r.actions[1].split(":")[1];
    let j;
    for (let i = 0; i < 1200; i++) { j = holeSolarSuche(id); if (j.status === "fertig") break; await new Promise((x) => setTimeout(x, 100)); }
    assert.equal(j.status, "fertig");
    assert.equal(j.fehler, null);
    const gebiete = j.meldungen.filter((m) => m.art === "gebiet");
    assert.equal(gebiete.length, 4);
    for (const g of gebiete) { assert.match(g.text, /Kilowattstunden pro Quadratmeter/); assert.equal(g.daten.zellen.length, 2500); }
    const v = j.meldungen.find((m) => m.art === "vergleich");
    assert.match(v.text, /Am günstigsten ist es .*, da baue ich\./);
    const p = apPlan(j.plan);
    assert.equal(p.typ, "solarpark");
    assert.ok(!p.ansage.startsWith("Okay Boss"));
    assert.ok(p.schritte.length >= 8);
  } finally { setzeFetch(null); }
});

test("v15.8.0: Solarpark mit genanntem Ort plant weiter direkt", async () => {
  setzeFetch(async () => { throw new Error("offline"); });
  try {
    const r = await apQuick("bau mir einen Solarpark in Köln");
    assert.ok(!String(r.actions?.[1] || "").startsWith("anlage-suche:"));
  } finally { setzeFetch(null); }
});
