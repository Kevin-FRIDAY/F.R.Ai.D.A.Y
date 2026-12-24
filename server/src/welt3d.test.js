// Tests für die 3D-Welt (v7.2.0): Sprachbefehle, Cesium-Schlüssel im Fenster Verbindungen – ohne echtes Internet.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

process.env.FRIDAY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "friday-welt3d-test-"));
delete process.env.CESIUM_ION_TOKEN;
let netz = async () => { throw new Error("kein Netz im Test"); };
globalThis.fetch = (...a) => netz(...a);

const V = await import("./verbindungen.js");
const C = await import("./cesium.js");
const { quickCommand } = await import("./welt3d.js");

const TOKEN = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJqdGkiOiJ0ZXN0LXRva2VuLWZyaWRheSIsImlkIjoxMjM0NX0.abcDEF123_-xyz";
const finden = async (q) => (/nirgendwo/.test(q) ? null : { name: q.replace(/^./, (c) => c.toUpperCase()), lat: 52.52, lon: 13.4, radius: 9000 });

test("ohne Schlüssel: 3D-Globus öffnen gibt Hinweis, Orte bleiben beim Beamer", async () => {
  V.clear("cesium");
  const r = await quickCommand("öffne den 3D-Globus", { finden });
  assert.match(r.answer, /Cesium-Schlüssel/);
  assert.deepEqual(r.actions, ["verbindungen"]);
  assert.equal(await quickCommand("Friday, zeig mir Berlin in 3D", { finden }), null);
});

test("Schlüssel eintragen: Form prüfen, echt bei Cesium testen, speichern", async () => {
  assert.equal((await C.einrichten({ token: "abc" })).ok, false);
  netz = async () => new Response(JSON.stringify({ code: "InvalidCredentials" }), { status: 401 });
  const schlecht = await C.einrichten({ token: TOKEN });
  assert.equal(schlecht.ok, false);
  assert.match(schlecht.error, /kennt diesen Schlüssel nicht/);
  let gefragt = "";
  netz = async (url) => { gefragt = String(url); return new Response(JSON.stringify({ type: "TERRAIN", url: "https://x" }), { status: 200 }); };
  const gut = await C.einrichten({ token: ` ${TOKEN} ` });
  assert.equal(gut.ok, true);
  assert.match(gefragt, /\/v1\/assets\/1\/endpoint\?access_token=/);
  assert.equal(C.cesiumToken(), TOKEN);
  const st = await C.status();
  assert.equal(st.eingerichtet, true);
  assert.equal(st.felder.length, 0, "Schlüssel wird nie zurückgeschickt");
  assert.ok(!JSON.stringify(st).includes(TOKEN));
  assert.equal(C.fuersDashboard().token, TOKEN);
  netz = async () => { throw new Error("kein Netz im Test"); };
});

test("Gebäude-Wahl wird gespeichert", async () => {
  assert.equal(C.gebaeudeWahl(), "osm");
  await C.einstellen({ name: "gebaeude", wert: "google" });
  assert.equal(C.gebaeudeWahl(), "google");
  await C.einstellen({ name: "gebaeude", wert: "osm" });
  assert.equal(C.gebaeudeWahl(), "osm");
});

test("Orte in 3D", async () => {
  const faelle = [
    ["Friday, zeig mir Berlin in 3D", "berlin"],
    ["zeig mir den Eiffelturm in 3D", "eiffelturm"],
    ["Friday flieg nach Rom in 3D", "rom"],
    ["New York in 3-D", "new york"],
    ["zeig mir die Zugspitze in drei D", "die zugspitze"],
    ["Friday, zeig mir Tokio als 3D", "tokio"],
  ];
  for (const [satz, erwartet] of faelle) {
    let gesucht = null;
    const r = await quickCommand(satz, { finden: async (q) => { gesucht = q; return finden(q); } });
    assert.ok(r, satz);
    assert.equal(gesucht, erwartet, satz);
    assert.equal(r.actions[0], "welt3d");
    assert.match(r.actions[1], /^welt3d_ort:52\.520000\|13\.400000\|9000\|/);
  }
});

test("zeig mir das in 3D = zuletzt gezeigter Ort", async () => {
  let gesucht = null;
  const r = await quickCommand("zeig mir das in 3D", { finden: async (q) => { gesucht = q; return finden(q); }, letzterOrt: () => "Japan" });
  assert.equal(gesucht, "Japan");
  assert.match(r.actions[1], /\|Japan$/);
  assert.equal(await quickCommand("zeig mir das in 3D", { finden, letzterOrt: () => null }), null, "Modell-Kontext bleibt beim Beamer");
});

test("mein Zuhause ohne Adresse", async () => {
  const r = await quickCommand("zeig mir mein Zuhause in 3D", { finden });
  assert.match(r.answer, /Adresse/);
});

test("unbekannter Ort ehrlich", async () => {
  const r = await quickCommand("zeig mir nirgendwo in 3D", { finden });
  assert.match(r.answer, /finde ich auf der Karte nicht/);
});

test("öffnen, schließen, Gebäude", async () => {
  for (const s of ["öffne den 3D-Globus", "Friday, 3D-Welt", "starte die 3D Karte", "Cesium"]) {
    assert.deepEqual((await quickCommand(s, { finden }))?.actions, ["welt3d"], s);
  }
  for (const s of ["3D-Welt aus", "schließ den 3D-Globus", "3D aus", "beende die 3D Ansicht"]) {
    assert.deepEqual((await quickCommand(s, { finden }))?.actions, ["welt3d_aus"], s);
  }
  assert.deepEqual((await quickCommand("Gebäude als Hologramm", { finden })).actions, ["welt3d_gebaeude:holo"]);
  assert.deepEqual((await quickCommand("Gebäude fotorealistisch", { finden })).actions, ["welt3d_gebaeude:google"]);
  assert.deepEqual((await quickCommand("Gebäude aus", { finden })).actions, ["welt3d_gebaeude:aus"]);
  assert.deepEqual((await quickCommand("mach die Gebäude echt", { finden })).actions, ["welt3d_gebaeude:echt"]);
});

test("nicht abfangen: Werkstatt und Alltägliches", async () => {
  for (const s of [
    "zeig mir einen Ferrari in 3D", "bau mir ein Haus in 3D", "zeig mir das Modell in 3D", "zeig mir Berlin",
    "wie spät ist es", "öffne die Werkstatt", "zeig mir Berlin an der Wand", "bau mir ein Gebäude mit drei Etagen und Garten und Pool bitte",
    "3D-Werkstatt", "welche 3D-Programme gibt es", "zeig mir das Gebäude als Hologramm", "zeig mir die Wohnung in 3D", "zeig mir das Haus in 3D",
  ]) {
    assert.equal(await quickCommand(s, { finden }), null, s);
  }
});

test("v11.9.2: „zeig mir das IKEA in Berlin-Lichtenberg“, dann „zeig mir das in 3D“", async () => {
  // Schlüssel ist aus dem Test davor gespeichert
  const nurOhneArtikel = async (q) => (/^ikea/.test(q) ? { name: "IKEA Berlin-Lichtenberg", lat: 52.52, lon: 13.5, radius: 400 } : null);
  const verlauf = () => [
    { role: "user", content: "Zeig mir das Ikea in Berlin-Lichtenberg" },
    { role: "assistant", content: "Hier ist IKEA Berlin-Lichtenberg." },
  ];
  // Friday hat vorher an der Wand etwas anderes gezeigt – der letzte Satz zählt.
  const r = await quickCommand("Zeig mir das in 3D", { finden: nurOhneArtikel, verlauf, letzterOrt: () => "Paris" });
  assert.match(r.answer, /IKEA Berlin-Lichtenberg in 3D/);
  assert.match(r.actions[1], /^welt3d_ort:52\.52/);
  // Ohne Verlauf bleibt es beim zuletzt gezeigten Ort
  const p = await quickCommand("zeig mir das in 3D", { finden, letzterOrt: () => "Paris" });
  assert.match(p.answer, /Paris in 3D/);
  // Direkt mit Artikel
  const d = await quickCommand("zeig mir das Ikea in Berlin-Lichtenberg in 3D", { finden: nurOhneArtikel });
  assert.match(d.answer, /IKEA Berlin-Lichtenberg in 3D/);
  // 3D-Welt schon offen: „zeig mir …“ reicht
  const o = await quickCommand("zeig mir das Ikea in Berlin-Lichtenberg", { finden: nurOhneArtikel, karteOffen: true });
  assert.match(o.answer, /IKEA Berlin-Lichtenberg in 3D/);
  assert.equal(await quickCommand("zeig mir das Ikea in Berlin-Lichtenberg", { finden: nurOhneArtikel }), null);
  assert.equal(await quickCommand("zeig mir einen Ferrari", { finden, karteOffen: true }), null);
});

test("v11.9.2: offene 3D-Welt fängt keine anderen Wünsche ab", async () => {
  for (const s of ["zeig mir das Wetter in Berlin", "zeig mir meine Termine", "zeig mir Bilder von Hunden", "zeig mir den Kurs von Apple"]) {
    assert.equal(await quickCommand(s, { finden, karteOffen: true }), null, s);
  }
  const w = await quickCommand("Friday, wo ist der Alexanderplatz?", { finden, karteOffen: true });
  assert.match(w.answer, /in 3D/);
});

test("v11.9.3: „Okay zeig mir das IKEA in 3-D“ nach „Zeige mir in Berlin Lichtenberg das IKEA“", async () => {
  const gefragt = [];
  const f = async (q) => { gefragt.push(q); return /berlin lichtenberg ikea/.test(q) ? { name: "IKEA Lichtenberg", lat: 52.53, lon: 13.5, radius: 400 } : null; };
  const verlauf = () => [{ role: "user", content: "Zeige mir in Berlin Lichtenberg das IKEA" }, { role: "assistant", content: "Dossier IKEA steht." }];
  const r = await quickCommand("Okay zeig mir das IKEA in 3-D", { finden: f, verlauf });
  assert.match(r.answer, /IKEA Lichtenberg in 3D/);
  assert.equal(gefragt[0], "berlin lichtenberg ikea");
});
