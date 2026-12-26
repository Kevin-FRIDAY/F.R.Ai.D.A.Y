// v15.7.0 Standort-Prüfung vor dem Bauen im Lagezentrum: seltene Art / weicher Boden / Schutzgebiet → Friday geht
// 100–300 m weiter. Nachgebaute Antworten von GBIF, SoilGrids und Overpass (Testumgebung ohne Internet).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
process.env.FRIDAY_DATA_DIR ||= fs.mkdtempSync(path.join(os.tmpdir(), "friday-standort-"));
const { pruefeStandort, kandidaten, abstandZurAchse, richtungWort, bodenBewerten, verschiebe } = await import("./standortpruefung.js");

// Brücke über die Spree, A Südufer, B Nordufer (Achse Nord–Süd → Ausweichen nach Osten/Westen am Ufer entlang).
const A = { lat: 52.5000, lon: 13.4000 }, B = { lat: 52.5010, lon: 13.4000 };
const echtesFetch = globalThis.fetch;
let szene = {};
globalThis.fetch = async (url, opt = {}) => {
  const u = new URL(String(url));
  const json = (d) => new Response(JSON.stringify(d), { status: 200, headers: { "content-type": "application/json" } });
  if (szene.aus) return new Response("weg", { status: 503 });
  if (u.host === "api.gbif.org") {
    assert.deepEqual(u.searchParams.getAll("iucnRedListCategory"), ["CR", "EN", "VU"]);
    return json({ results: szene.arten || [] });
  }
  if (u.host === "rest.isric.org") {
    const lon = Number(u.searchParams.get("lon"));
    const weich = szene.weich?.(lon);
    const L = (name, d, v) => ({ name, unit_measure: { d_factor: d }, depths: [{ label: "15-30cm", values: { mean: v } }] });
    return json({ properties: { layers: [L("bdod", 100, weich ? 80 : 145), L("soc", 10, weich ? 1500 : 120), L("clay", 10, 150)] } });
  }
  if (u.host.includes("overpass")) {
    const q = decodeURIComponent(String(opt.body).replace(/^data=/, ""));
    const lon = Number(q.match(/is_in\([\d.]+,([\d.]+)\)/)?.[1]);
    return json({ elements: szene.schutz?.(lon) ? [{ type: "area", tags: { leisure: "nature_reserve", name: "Spreeaue" } }] : [] });
  }
  return new Response("?", { status: 404 });
};
test.after(() => { globalThis.fetch = echtesFetch; });

test("Geometrie: Abstand zur Achse, Richtung, Kandidaten quer zur Brücke", () => {
  assert.ok(Math.abs(abstandZurAchse(verschiebe(A, 50, 50), [A, B]) - 50) < 1);
  assert.equal(richtungWort(0, 100), "Norden");
  assert.equal(richtungWort(100, 0), "Osten");
  const k = kandidaten([A, B]);
  assert.equal(k.length, 7);
  assert.equal(k[0].meter, 0);
  assert.equal(Math.round(Math.abs(k[1].ost)), 100); // quer zur Nord–Süd-Achse = Osten/Westen
  assert.equal(Math.round(k[1].nord), 0);
  assert.equal(kandidaten([A]).length, 13);
});

test("Boden-Bewertung: Torf und weicher Ton sind zu weich, Sand trägt", () => {
  assert.equal(bodenBewerten({ dichte: 0.8, kohlenstoff: 150, ton: 10 }).weich, true);
  assert.equal(bodenBewerten({ dichte: 1.2, kohlenstoff: 20, ton: 50 }).weich, true);
  assert.equal(bodenBewerten({ dichte: 1.5, kohlenstoff: 10, ton: 12 }).weich, false);
  assert.equal(bodenBewerten({}), null);
});

test("Alles gut → Friday baut an der Stelle", async () => {
  szene = {};
  const r = await pruefeStandort({ punkte: [A, B] });
  assert.equal(r.ok, true);
  assert.equal(r.verschoben, null);
  assert.equal(r.ansage, "");
});

test("Seltene Fischart an der Achse → 100 m weiter am Ufer", async () => {
  szene = { arten: [{ decimalLatitude: 52.5005, decimalLongitude: 13.4002, species: "Anguilla anguilla", vernacularName: "Europäischer Aal", class: "Actinopterygii", kingdom: "Animalia", iucnRedListCategory: "CR", year: 2023 }] };
  const r = await pruefeStandort({ punkte: [A, B] });
  assert.equal(r.ok, true);
  assert.equal(r.verschoben.meter, 100);
  assert.match(r.ansage, /^Boss, an der Stelle kann ich nicht bauen, weil dort eine seltene Fischart lebt: Europäischer Aal \(Anguilla anguilla\), auf der Roten Liste als vom Aussterben bedroht\. Ich gehe 100 Meter weiter nach (Westen|Osten), da ist es besser\.$/);
  // Fund liegt östlich (lon 13.4002) → nach Westen ausweichen, weil Osten in 100 m noch zu nah ist? 100 m Ost = 13.40147, Fund 13.4002 → 82 m weg → frei.
  assert.equal(r.verschoben.punkte.length, 2);
  assert.ok(abstandZurAchse({ lat: 52.5005, lon: 13.4002 }, r.verschoben.punkte) > 80);
});

test("Boden zu weich (Torf am Ufer) → weiter, bis der Boden trägt", async () => {
  szene = { weich: (lon) => lon < 13.4025 }; // erst ab ~170 m östlich fester Boden
  const r = await pruefeStandort({ punkte: [A, B] });
  assert.equal(r.verschoben.meter, 200);
  assert.equal(r.verschoben.richtung, "Osten");
  assert.match(r.ansage, /weil der Boden dort ist Torf oder Schlamm, viel zu weich für Fundamente\. Ich gehe 200 Meter weiter nach Osten/);
});

test("Naturschutzgebiet an der Stelle → raus aus dem Gebiet", async () => {
  szene = { schutz: (lon) => lon > 13.3995 && lon < 13.4005 };
  const r = await pruefeStandort({ punkte: [A, B] });
  assert.equal(r.verschoben.meter, 100);
  assert.match(r.ansage, /im Naturschutzgebiet „Spreeaue“ liegt/);
});

test("Nirgends besser → ehrliche Warnung, Bau bleibt an der Stelle", async () => {
  szene = { weich: () => true };
  const r = await pruefeStandort({ punkte: [A, B] });
  assert.equal(r.ok, false);
  assert.equal(r.verschoben, null);
  assert.match(r.ansage, /keine bessere Stelle/);
});

test("Dienste weg → kein Blockieren", async () => {
  szene = { aus: true };
  const r = await pruefeStandort({ punkte: [A] });
  assert.equal(r.ok, true);
  assert.equal(r.verschoben, null);
});
