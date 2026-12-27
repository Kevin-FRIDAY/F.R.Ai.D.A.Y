// v14.1.0: Bauen zwischen zwei angetippten Punkten (Brücke über die Schlucht, Seilbahn auf den Berg) – ohne Netz.
import { test } from "node:test";
import assert from "node:assert/strict";
import { setzeFetch } from "./dossier/netz.js";
import * as G from "./geobau.js";
G.setzeStandortPruefung(false);

// Künstliches Gelände: Schlucht in Nord-Süd-Richtung bei lon 0 (Kanten 2.100 m, Grund 700 m) und ein Berg im Osten
const KX = 111320 * Math.cos(36 * Math.PI / 180);
function hoehe(lat, lon) {
  const x = (lon - 0) * KX; // Meter östlich der Schluchtmitte
  if (lon > 0.05) return 1000 + Math.max(0, (lon - 0.05) * KX) * 0.35; // Bergflanke im Osten (35 % Steigung)
  const a = Math.abs(x);
  if (a > 700) return 2100;
  if (a < 150) return 700;
  return 700 + ((a - 150) / 550) * 1400;
}
function fakeFetch(url) {
  const u = new URL(url);
  if (u.hostname === "api.open-meteo.com") {
    const la = u.searchParams.get("latitude").split(",").map(Number), lo = u.searchParams.get("longitude").split(",").map(Number);
    return Promise.resolve(new Response(JSON.stringify({ elevation: la.map((v, i) => hoehe(v, lo[i])) }), { status: 200 }));
  }
  return Promise.resolve(new Response("{}", { status: 200 }));
}
async function fertig(id) {
  for (let i = 0; i < 200; i++) { const j = G.holeJob(id); if (j.status !== "laeuft") return j; await new Promise((r) => setTimeout(r, 10)); }
  throw new Error("Job hängt");
}
const idAus = (r) => Number(r.actions.find((a) => a.startsWith("geobau:")).slice(7));

test("erkennt Seilbahn, Gondel und „drüber“", () => {
  assert.equal(G.erkenne("Friday, spann mir hier eine Brücke drüber").art, "bruecke");
  assert.equal(G.erkenne("bau mir eine Gondel dazwischen").art, "seilbahn");
  assert.equal(G.erkenne("spann hier so einen Gondelzug drüber").art, "seilbahn");
  assert.equal(G.erkenne("bau mir eine Pendelbahn zwischen den Punkten").typ, "pendel");
  const beide = G.erkenne("spann mir hier drüber eine Brücke oder so einen Gondelzug");
  assert.equal(beide.art, "bruecke"); assert.equal(beide.oderSeilbahn, true);
  assert.equal(G.erkenne("bau mir eine Seilbahn"), null); // ohne Karte und ohne Ort: Werkstatt
});

test("Punkte werden geprüft", () => {
  assert.deepEqual(G.gueltigePunkte([{ lat: 1, lon: 2 }, { lat: "x" }, { lat: 99, lon: 0 }]).length, 1);
  assert.deepEqual(G.gueltigePunkte(null), []);
});

test("Profil A→B: Fahrbahn auf der niedrigeren Kante, Ende am höheren Hang", () => {
  const prof = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => ({ x: -400 + i * 100, z: [100, 60, 20, 0, 0, 30, 90, 130, 160][i] }));
  const t = G.talZwischen({ profil: prof, richtung: 90 });
  assert.equal(t.deckZ, 100);
  assert.ok(t.laenge < 800 && t.laenge > 550, `Länge ${t.laenge}`);
  assert.equal(t.tiefe, 100);
});

test("Stützen nur da, wo das Gelände dem Seil zu nah kommt", () => {
  const flach = Array.from({ length: 51 }, (_, i) => ({ x: i * 40, z: i * 40 * 0.3 }));
  assert.equal(G.stuetzenSetzen(flach).filter((p) => !p.station).length > 0, true); // gerader Hang: Seil hängt durch → Stützen
  const schlucht = Array.from({ length: 51 }, (_, i) => ({ x: i * 40, z: i === 0 || i === 50 ? 500 : 0 }));
  assert.equal(G.stuetzenSetzen(schlucht).filter((p) => !p.station).length, 0);
});

test("Brücke zwischen zwei Kanten der Schlucht → Hängebrücke mit Ankerpunkten", async () => {
  setzeFetch(fakeFetch);
  try {
    const A = { lat: 36, lon: -2000 / KX }, B = { lat: 36.001, lon: 1900 / KX * 0 + 0.0089 };
    const r = await G.quickCommand("Friday, spann mir hier eine Brücke drüber", { karte: { lat: 36, lon: 0, punkte: [A, B] } });
    assert.match(r.answer, /Punkte A und B/);
    const j = await fertig(idAus(r));
    assert.equal(j.status, "fertig", j.fehler);
    const e = j.ergebnis;
    assert.equal(e.werte.typ, "haengebruecke");
    assert.equal(e.karte.anker.length, 2);
    assert.ok(e.werte.spannweite > 1100 && e.werte.spannweite < 1700, `Spannweite ${e.werte.spannweite}`);
    // Fahrbahn liegt auf Kantenhöhe (2.100 m), Nullpunkt ist der Schluchtgrund in der Mitte (700 m)
    assert.ok(Math.abs(e.werte.deck - 1400) < 5, `Deck ${e.werte.deck}`);
    assert.ok(e.plan.schritte.length >= 3);
  } finally { setzeFetch(null); }
});

test("Kleines Tal zwischen den Punkten → Talbrücke", async () => {
  setzeFetch((url) => {
    const u = new URL(url);
    if (u.hostname !== "api.open-meteo.com") return Promise.resolve(new Response("{}", { status: 200 }));
    const lo = u.searchParams.get("longitude").split(",").map(Number);
    return Promise.resolve(new Response(JSON.stringify({ elevation: lo.map((v) => 300 - Math.max(0, 60 - Math.abs(v * KX) * 0.25)) }), { status: 200 }));
  });
  try {
    const A = { lat: 50, lon: -200 / KX }, B = { lat: 50, lon: 200 / KX };
    const r = await G.quickCommand("bau mir hier eine Brücke drüber", { karte: { lat: 50, lon: 0, punkte: [A, B] } });
    const j = await fertig(idAus(r));
    assert.equal(j.status, "fertig", j.fehler);
    assert.match(j.ergebnis.werte.typName, /Talbrücke|Bogen/);
    assert.ok(j.ergebnis.karte.anker);
  } finally { setzeFetch(null); }
});

test("Seilbahn vom Tal auf den Berg", async () => {
  setzeFetch(fakeFetch);
  try {
    const A = { lat: 36, lon: 0.06 }, B = { lat: 36.004, lon: 0.085 };
    const r = await G.quickCommand("bau mir eine Gondel dazwischen", { karte: { lat: 36, lon: 0.07, punkte: [B, A] } });
    const j = await fertig(idAus(r));
    assert.equal(j.status, "fertig", j.fehler);
    const e = j.ergebnis;
    assert.equal(e.art, "seilbahn");
    assert.ok(e.werte.hoehe > 500, `Höhe ${e.werte.hoehe}`);
    assert.equal(e.karte.seillinie.length, 2);
    assert.ok(e.plan.schritte.find((s) => s.status === "Kabinen").teile.length > 0);
    // Talstation liegt bei x < 0 (Achse zeigt bergauf), Anker unten < oben
    assert.ok(e.karte.anker[0].y < e.karte.anker[1].y);
    for (const s of e.plan.schritte) for (const t of s.teile) for (const v of t.pos || t.punkte?.flat() || []) assert.ok(Number.isFinite(v), `${t.name} hat ungültige Werte`);
  } finally { setzeFetch(null); }
});

test("Zu weit für eine Brücke → ehrliche Antwort, mit „oder Gondel“ die Seilbahn", async () => {
  setzeFetch((url) => {
    const u = new URL(url);
    if (u.hostname !== "api.open-meteo.com") return Promise.resolve(new Response("{}", { status: 200 }));
    const lo = u.searchParams.get("longitude").split(",").map(Number);
    return Promise.resolve(new Response(JSON.stringify({ elevation: lo.map((v) => (Math.abs(v * KX) < 1600 ? 500 : 2000)) }), { status: 200 }));
  });
  try {
    const A = { lat: 36, lon: -0.02 }, B = { lat: 36, lon: 0.02 };
    const r = await G.quickCommand("spann mir hier eine Brücke drüber", { karte: { lat: 36, lon: 0, punkte: [A, B] } });
    const j = await fertig(idAus(r));
    assert.equal(j.status, "fehler"); assert.match(j.fehler, /Seilbahn/);
    const r2 = await G.quickCommand("spann mir hier drüber eine Brücke oder so einen Gondelzug", { karte: { lat: 36, lon: 0, punkte: [A, B] } });
    const j2 = await fertig(idAus(r2));
    assert.equal(j2.status, "fertig", j2.fehler); assert.equal(j2.ergebnis.art, "seilbahn");
  } finally { setzeFetch(null); }
});
