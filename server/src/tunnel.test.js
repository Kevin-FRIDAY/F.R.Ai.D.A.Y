// Tests für den Tunnelbau (v16.2.0): Verstehen, Meerengen, Gradiente, Planung mit nachgebauten Höhen-/Tiefendaten.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

process.env.FRIDAY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "friday-tunnel-test-"));
const T = await import("./tunnel.js");
const G = await import("./geobau.js");
G.setzeStandortPruefung(false);

// Nachgebautes Gelände: Ufer 5 m, dazwischen Meer bis „tiefe“ m – oder ein Berg bis 1200 m.
function gelaende(tiefe, berg = false) {
  return async (url) => {
    const u = new URL(String(url));
    const f = (i, n) => i / (n - 1);
    if (u.host === "api.opentopodata.org") {
      const locs = u.searchParams.get("locations").split("|");
      return new Response(JSON.stringify({ results: locs.map((_, i) => { const x = f(i, locs.length); return { elevation: berg ? 400 + 800 * Math.sin(Math.PI * x) : x < 0.08 || x > 0.92 ? 5 : -tiefe * Math.sin((Math.PI * (x - 0.08)) / 0.84) }; }) }));
    }
    if (u.host === "api.open-meteo.com") {
      const n = u.searchParams.get("latitude").split(",").length;
      return new Response(JSON.stringify({ elevation: Array.from({ length: n }, (_, i) => { const x = f(i, n); return berg ? 400 + 800 * Math.sin(Math.PI * x) : x < 0.08 || x > 0.92 ? 5 : 0; }) }));
    }
    return new Response("nein", { status: 404 });
  };
}
const altFetch = globalThis.fetch;

test("erkennt Tunnel-Wünsche", () => {
  const a = T.erkenneTunnel("Friday, verbinde Deutschland und Dänemark mit einem Tunnel");
  assert.equal(a.art, "tunnel"); assert.equal(a.von, "deutschland"); assert.equal(a.nach, "dänemark");
  const b = T.erkenneTunnel("bau einen Tunnel unter Wasser von Spanien nach Marokko für Autos");
  assert.equal(b.von, "spanien"); assert.equal(b.nach, "marokko"); assert.equal(b.nutzung, "strasse"); assert.equal(b.ziel, "wasser");
  const c = T.erkenneTunnel("bau hier einen Tunnel durch den Berg");
  assert.equal(c.ziel, "erde"); assert.equal(c.hier, true);
  assert.equal(T.erkenneTunnel("ich habe einen Tunnelblick"), null);
  assert.equal(T.erkenneTunnel("bau eine Brücke über den Tunnel"), null);
  assert.equal(T.erkenneTunnel("wie spät ist es"), null);
});

test("findet die passende Meerenge zwischen zwei Ländern", () => {
  assert.match(T.meerenge("deutschland", "dänemark").name, /Fehmarn/);
  assert.match(T.meerenge("england", "frankreich").name, /Ärmelkanal|Kanal/);
  assert.match(T.meerenge("marokko", "spanien").name, /Gibraltar/);
  assert.equal(T.meerenge("deutschland", "japan"), null);
});

test("Gradiente hält die Steigung ein", () => {
  const s = Array.from({ length: 51 }, (_, i) => i * 400);
  const u = s.map((x) => -40 * Math.sin((Math.PI * x) / 20000));
  const z = T.gradiente(s, u, 0.0125);
  for (let i = 1; i < s.length; i++) assert.ok(Math.abs(z[i] - z[i - 1]) / 400 <= 0.0125 + 1e-6, `Steigung bei ${i}`);
  for (let i = 0; i < s.length; i++) assert.ok(z[i] <= u[i] + 1e-6, "Röhre bleibt unter der Obergrenze");
});

test("Fehmarnbelt 30 m tief → Absenktunnel mit Elementen und Auftriebsnachweis", async () => {
  globalThis.fetch = gelaende(30);
  try {
    const r = await T.planeTunnel(T.erkenneTunnel("verbinde Deutschland und Dänemark mit einem Tunnel"));
    assert.equal(r.art, "tunnel");
    assert.equal(r.werte.bauweise, "absenk");
    assert.match(r.sprechen, /Absenktunnel/);
    assert.match(r.sprechen, /Puttgarden/);
    assert.ok(r.karte.linie.length > 50);
    assert.ok(r.karte.linie.every((p) => p.every(Number.isFinite)));
    assert.equal(r.karte.portale.length, 2);
    assert.match(r.skizze, /^<svg/);
    assert.ok(r.statik.length >= 2);
    // v16.5.0 Bauteile und Innenausbau fürs Bau-Fenster
    assert.equal(r.bau.art, "element");
    assert.deepEqual(r.bau.kammern.map((k) => k.typ), ["strasse", "strasse", "galerie", "bahn", "bahn"]);
    assert.ok(r.bau.innen.licht > 0 && r.bau.innen.notAbstand === 110);
    assert.deepEqual(r.schritte.map((x) => x.art), ["strecke", "vermessung", "fabrik", "bauweise", "bauteile", "ausbau", "innen", "sicherheit", "fertig"]);
    for (const x of r.schritte) assert.ok(r.sprechen.includes(x.start), x.art);
    // v17.9.0 Bau im Globus: je Schritt ein ganzer Satz
    assert.deepEqual(r.saetze.map((x) => x.art), r.schritte.map((x) => x.art));
    assert.equal(r.saetze.map((x) => x.satz).join(" "), r.sprechen);
  } finally { globalThis.fetch = altFetch; }
});

test("Gibraltar 300 m tief → Bohrtunnel (TBM), Tübbinge halten den Druck", async () => {
  globalThis.fetch = gelaende(300);
  try {
    const r = await T.planeTunnel(T.erkenneTunnel("bau einen Tunnel von Spanien nach Marokko"));
    assert.match(r.werte.bauweise, /^schild/);
    assert.match(r.sprechen, /Tunnelbohrmaschinen/);
    const ausl = r.statik.flatMap((g) => g.zeilen).find((z) => /Ausnutzung/.test(z.label));
    assert.ok(ausl && parseInt(ausl.wert, 10) <= 95, `Auslastung ${ausl?.wert}`);
    assert.equal(r.bau.art, "ring");
    assert.equal(r.bau.ring.steine, 7);
    assert.ok(r.bau.tbm.durchmesser > r.bau.ring.d);
    assert.match(r.sprechen, /Schlussstein/);
  } finally { globalThis.fetch = altFetch; }
});

test("Tunnel durch den Berg mit zwei Punkten → Felstunnel", async () => {
  globalThis.fetch = gelaende(0, true);
  try {
    const w = { ...T.erkenneTunnel("bau hier einen Tunnel durch den Berg"), punkte: [{ lat: 46.6, lon: 8.6 }, { lat: 46.45, lon: 8.62 }] };
    const r = await T.planeTunnel(w);
    assert.equal(r.werte.bauweise, "fels");
    assert.match(r.sprechen, /Berg/);
    assert.ok(r.kennzahlen.some((k) => k.label === "Überdeckung max."));
  } finally { globalThis.fetch = altFetch; }
});

test("Lagezentrum: Sprachbefehl startet den Tunnelbau", async () => {
  globalThis.fetch = gelaende(30);
  try {
    const r = await G.quickCommand("Friday, verbinde Deutschland und Dänemark mit einem Tunnel");
    assert.ok(r.actions.includes("welt3d"));
    const id = r.actions.find((a) => a.startsWith("geobau:")).split(":")[1];
    let job;
    for (let i = 0; i < 100; i++) { job = G.holeJob(id); if (job.status !== "laeuft") break; await new Promise((ok) => setTimeout(ok, 50)); }
    assert.equal(job.status, "fertig", job.fehler || "");
    assert.equal(job.ergebnis.art, "tunnel");
    const ohne = await G.quickCommand("bau mir einen Tunnel");
    assert.match(ohne.answer, /zwei Punkte/);
  } finally { globalThis.fetch = altFetch; }
});

test("v17.8.2: Deutschland–Schweden und weitere Meerengen gehen übers Meer, nicht von Landesmitte zu Landesmitte", () => {
  for (const [a, b] of [["deutschland", "schweden"], ["norwegen", "dänemark"], ["finnland", "schweden"], ["albanien", "italien"], ["ägypten", "saudi-arabien"]]) {
    const m = T.meerenge(a, b);
    assert.ok(m, `${a}–${b} fehlt`);
    assert.ok(T.abstand(m.A, m.B) < 160000, `${a}–${b} zu weit`);
  }
});
