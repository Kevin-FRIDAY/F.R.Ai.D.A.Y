import test from "node:test";
import assert from "node:assert/strict";
import { erkenneMeerBruecke, bemesseMeerBruecke, teileMeerBruecke, planeMeerBruecke } from "./meerbruecke.js";
import { quickCommand } from "./geobau.js";

// Fehmarnbelt grob: 1,2 km Land, 18 km Meer bis 30 m tief, 1,2 km Land
function profilFehmarn(A, B, n) {
  const L = 20400;
  return Array.from({ length: n }, (_, i) => {
    const s = (i / (n - 1)) * L, meer = s > 1200 && s < 19200;
    const z = meer ? -(8 + 22 * Math.sin(((s - 1200) / 18000) * Math.PI)) : 4;
    return { lat: A.lat + (B.lat - A.lat) * (i / (n - 1)), lon: A.lon + (B.lon - A.lon) * (i / (n - 1)), s, z, meer };
  });
}

test("erkennt Länder per Brücke verbinden", () => {
  const w = erkenneMeerBruecke("Verbinde Deutschland und Dänemark mit einer Brücke");
  assert.equal(w.art, "bruecke"); assert.equal(w.meer, true); assert.equal(w.von, "deutschland"); assert.equal(w.nach, "dänemark"); assert.equal(w.bekannt, true);
  assert.equal(erkenneMeerBruecke("Zerbinde Deutschland und Dänemark mit einer Brücke")?.nach, "dänemark"); // Hörfehler aus Kevins Verlauf
  assert.equal(erkenneMeerBruecke("Friday, bau eine Brücke von England nach Frankreich")?.nach, "frankreich");
  assert.equal(erkenneMeerBruecke("Verbinde Deutschland und Dänemark mit einem Tunnel"), null);
  assert.equal(erkenneMeerBruecke("bau mir hier eine Brücke"), null);
  assert.equal(erkenneMeerBruecke("bau eine Brücke zwischen den beiden Punkten"), null);
  assert.equal(erkenneMeerBruecke("Verbinde Schweden und Finnland mit einer Eisenbahnbrücke")?.nutzung, "bahn");
});

test("Fehmarnbelt: Hauptfeld, Pfeiler, Höhen passen", () => {
  const A = { lat: 54.49, lon: 11.22 }, B = { lat: 54.66, lon: 11.36 };
  const b = bemesseMeerBruecke(profilFehmarn(A, B, 140));
  assert.equal(b.hauptfeld, 724);
  assert.ok(b.frei >= 64, `Durchfahrt ${b.frei}`);
  assert.ok(b.laenge > 18000 && b.laenge < 20400);
  assert.ok(b.pfeilerMeer > 60 && b.pfeilerMeer < 110, `Pfeiler im Meer ${b.pfeilerMeer}`);
  const steps = teileMeerBruecke(b);
  const n = steps.reduce((s, x) => s + x.teile.length, 0);
  assert.ok(n > 500 && n < 3000, `Teile ${n}`);
  for (const s of steps) for (const t of s.teile) {
    const zahlen = [...(t.pos || []), ...(t.groesse || []), ...(t.punkte || []).flat()];
    assert.ok(zahlen.every(Number.isFinite), `${s.status}: ${t.name} hat keine gültigen Zahlen`);
  }
  // Fahrbahn an den Enden auf Küstenhöhe, nicht 65 m in der Luft
  const vl = steps.find((s) => s.status === "Vorlandbrücken").teile.filter((t) => /^Fahrbahnplatte/.test(t.name));
  const yMin = Math.min(...vl.map((t) => t.pos[1]));
  assert.ok(yMin < 15, `Rampe endet zu hoch: ${yMin}`);
});

test("zu tief oder zu weit → ehrliche Antwort mit Tunnel-Tipp", () => {
  const tief = (A, B, n) => profilFehmarn(A, B, n).map((p) => (p.meer ? { ...p, z: -400 } : p));
  assert.throws(() => bemesseMeerBruecke(tief({ lat: 0, lon: 0 }, { lat: 0.1, lon: 0.1 }, 80)), /Tunnel/);
});

test("planeMeerBruecke liefert Ergebnis für die 3D-Karte", async () => {
  const e = await planeMeerBruecke({ von: "deutschland", nach: "dänemark", nutzung: "strasse" }, { profil: async (A, B, n) => ({ profil: profilFehmarn(A, B, n), geschaetzt: false, quellen: ["Test"] }) });
  assert.equal(e.art, "bruecke"); assert.equal(e.karte.meer, true);
  assert.ok(e.plan.schritte.length >= 6);
  assert.match(e.titel, /Fehmarnbelt/);
  assert.match(e.skizze, /^<svg/);
  assert.ok(e.ansage.start.length > 40 && e.ansage.ende.length > 40);
  assert.equal(e.werte._intern, undefined);
});

test("Schnellbefehl startet den Bau ohne Claude", async () => {
  const r = await quickCommand("Verbinde Deutschland und Dänemark mit einer Brücke", { macOrt: async () => null });
  assert.ok(r, "kein Schnellbefehl");
  assert.ok(r.actions.some((a) => /^geobau:\d+$/.test(a)));
  assert.match(r.answer, /Brücke/);
});
