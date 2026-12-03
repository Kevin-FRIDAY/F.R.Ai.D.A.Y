// Gebiets-Wache (v3.8.0): Orchestrator, Zeitleiste, Opt-in, Sprache. Läuft mit eigenem Daten-Ordner.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
process.env.FRIDAY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "gw-"));
const G = await import("./gebietswache.js");

const quelle = (liste) => [{ id: "test", name: "Test-Quelle", hole: async () => liste }];
const kaputt = [{ id: "kaputt", name: "Kaputte Quelle", hole: async () => { throw new Error("offline"); } }];
const beben = (id, lon, lat) => ({ id, source: "USGS", title: "Beben " + id, category: "earthquake", point: [lon, lat] });

test("Kreis und Rechteck werden gültige Gebiete", () => {
  const k = G.kreisPolygon(52.5, 13.4, 50);
  assert.equal(k.type, "Polygon");
  assert.deepEqual(k.coordinates[0][0], k.coordinates[0].at(-1));
  assert.equal(G.rechteckPolygon(10, 20, 5, 30), null, "Süd > Nord ist ungültig");
  assert.ok(G.rechteckPolygon(5, 20, 10, 30));
});

test("Prüfen: erste Runde füllt nur die Zeitleiste, danach Alarm nur mit doppeltem Opt-in", async () => {
  const w = G.gebietAnlegen({ name: "Japan", lat: 36, lon: 138, radiusKm: 800, benachrichtigen: true });
  const gemeldet = [];
  const melde = async (t, x) => gemeldet.push(x);
  let r = await G.pruefen({ quellen: quelle([beben("a", 139, 35), beben("fern", 0, 0)]), melde });
  assert.equal(r.neu, 1);
  assert.equal(gemeldet.length, 0, "erste Prüfung ohne Alarm-Flut");
  r = await G.pruefen({ quellen: quelle([beben("a", 139, 35), beben("b", 140, 37)]), melde });
  assert.equal(r.neu, 1, "nur das neue Beben b");
  assert.equal(gemeldet.length, 0, "allgemeiner Schalter ist noch aus");
  G.zustandUebernehmen({ preferences: { notificationsEnabled: true } });
  await G.pruefen({ quellen: quelle([beben("c", 138, 36)]), melde });
  assert.equal(gemeldet.length, 1);
  assert.match(gemeldet[0], /Japan: Beben c/);
  const z = G.zustand();
  assert.equal(z.events.length, 3);
  assert.equal(z.sourceStatus[0].status, "ok");
  assert.ok(z.watches.find((x) => x.id === w.id).lastCheckedAt);
});

test("Gestörte Quelle wird sichtbar, nicht als „nichts los“", async () => {
  await G.pruefen({ quellen: kaputt });
  const s = G.zustand().sourceStatus[0];
  assert.equal(s.status, "gestört");
  assert.match(s.message, /offline/);
});

test("Zustand aus der Oberfläche: gelesen, pausiert, löschen", () => {
  const z = G.zustand();
  const id = z.events[0].id;
  G.zustandUebernehmen({ events: z.events.map((e) => (e.id === id ? { ...e, read: true } : e)), watches: [{ id: z.watches[0].id, enabled: false }] });
  const n = G.zustand();
  assert.equal(n.events.find((e) => e.id === id).read, true);
  assert.equal(n.watches[0].enabled, false);
  assert.ok(G.gebietLoeschen(n.watches[0].id));
  assert.equal(G.zustand().events.length, 0);
});

test("Sprache: anlegen per Land/Ort, öffnen, Bericht, keine Personen", async () => {
  const finde = async (q) => (q === "hamburg" ? { lat: 53.55, lon: 9.99, name: "Hamburg" } : null);
  const a = await G.quickCommand("Friday, Gebietswache für Japan", { finde });
  assert.ok(a.actions.includes("welt_reiter:wache"));
  assert.match(a.answer, /Japan/);
  const b = await G.quickCommand("beobachte die Gegend um Hamburg", { finde });
  assert.match(b.answer, /Hamburg/);
  assert.equal(G.zustand().watches.length, 2);
  assert.deepEqual((await G.quickCommand("öffne die Gebiets-Wache")).actions, ["ueberwachung_zentrale", "welt_reiter:wache"]);
  assert.match((await G.quickCommand("was gibt es neues in meinen Gebieten")).answer, /Gebieten|Meldungen/);
  assert.match((await G.quickCommand("beobachte meine Frau", { finde })).answer, /Personen beobachte ich nicht/);
  assert.equal(await G.quickCommand("wie ist das Wetter"), null);
  assert.equal(await G.quickCommand("öffne die Kamera-Wache"), null);
  assert.equal(await G.quickCommand("behalte Bitcoin im Auge", { finde }), null, "gehört dem Dauer-Wächter");
  assert.match((await G.quickCommand("behalte die Türkei im Auge", { finde })).answer, /Türkei/);
});
