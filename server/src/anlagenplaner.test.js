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
