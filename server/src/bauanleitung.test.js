import test from "node:test";
import assert from "node:assert/strict";
import { erkenne, schrittFuer, quickCommand } from "./bauanleitung.js";
import { merkePlan } from "./planer/kern.js";
import { _testJob } from "./geobau.js";
import { holeBauteil } from "./bauteil.js";
import { quickCommand as wpQuick, holeSuche, _setzeFetch as wpFetch } from "./windpark.js";
import { _setzeFetch as wrFetch, holeWindrad } from "./windrad.js";

test("erkennt die Nachfrage nach dem Aufbau – und nur die", () => {
  assert.equal(erkenne("Friday, zeig mir mal, wie du so eine Windturbine gebaut hast").was, "wind");
  assert.equal(erkenne("zeig mir wie du das Windrad aufgebaut hast").was, "wind");
  assert.equal(erkenne("wie hast du die Solarpanels gebaut").was, "solar");
  assert.equal(erkenne("zeig mal, wie so ein Solarmodul aufgebaut wird").was, "solar");
  const b = erkenne("zeig mal, wie so ein Brückenteil aufgebaut wird");
  assert.equal(b.was, "teil"); assert.equal(b.teil, null);
  assert.equal(erkenne("zeig mir wie so ein Pfeiler gebaut wird").teil, "pfeiler");
  assert.equal(erkenne("zeig mir mal, wie du so ein Ding gebaut hast").was, "egal");
  // Bauaufträge, das Ganze, Bauvideo und Fremdes gehen NICHT hierher
  assert.equal(erkenne("Friday, bau mir in Deutschland einen Windpark"), null);
  assert.equal(erkenne("bau mir einen Solarpark in Brandenburg"), null);
  assert.equal(erkenne("bau mir ein einzelnes Windrad"), null);
  assert.equal(erkenne("zeig mir das Bauvideo, wie du die Brücke gebaut hast"), null);
  assert.equal(erkenne("zeig mir, wie du die Brücke gebaut hast"), null);
  assert.equal(erkenne("wie ist das Wetter"), null);
  assert.equal(erkenne("zeig mir wie man ein Auto baut"), null);
});

test("wählt den passenden Bauschritt", () => {
  const sch = [
    { status: "Gelände", teile: [{ name: "Boden" }] },
    { status: "Pfeiler", sagen: "Zwei Pfeiler aus Stahlbeton.", teile: [{ name: "Pfeiler West" }, { name: "Pfeiler Ost" }] },
    { status: "Überbau", sagen: "Hohlkasten.", teile: Array.from({ length: 8 }, (_, i) => ({ name: `Segment ${i}` })) },
    { status: "Fundament", teile: [{ name: "Pfahl", unterirdisch: true }] },
  ];
  assert.equal(schrittFuer(sch, "pfeiler").i, 1);
  assert.equal(schrittFuer(sch, null).i, 2); // die meisten Teile
  assert.equal(schrittFuer(sch, "gruend|fundament|pfahl|pfaehl").i, 2); // nur unterirdisch → Ersatz
});

test("zeigt den Aufbau zum zuletzt Gebauten (Windpark, Solarpark, Brücke)", async () => {
  // ohne irgendeinen Bau: Windrad-Frage bleibt beim alten Weg, Solar sagt ehrlich Bescheid
  assert.equal(await quickCommand("zeig mir wie du die windturbine gebaut hast"), null);
  assert.match((await quickCommand("zeig mir wie du das solarpanel gebaut hast")).answer, /noch keinen Solarpark/);

  wpFetch(async () => { throw new Error("offline"); }); wrFetch(async () => { throw new Error("offline"); });
  try {
    const r = await wpQuick("bau einen Windpark an Land");
    const id = r.actions[1].split(":")[1];
    let j; for (let i = 0; i < 600; i++) { j = holeSuche(id); if (j.status === "fertig") break; await new Promise((x) => setTimeout(x, 50)); }
    assert.ok(j.plan);
    const w = await quickCommand("Friday, zeig mir mal, wie du so eine Windturbine gebaut hast");
    const a = w.actions.find((x) => x.startsWith("windrad:"));
    assert.ok(a && holeWindrad(a.slice(8)), "Windrad aus dem Park");
    assert.equal(holeWindrad(a.slice(8)).land, true);
    assert.match(w.answer, /Jetzt baue ich eine Anlage auf/);
    // „so ein Ding“ → zuletzt gebaut = Windpark
    assert.ok((await quickCommand("zeig mir wie du so ein Ding gebaut hast")).actions[0].startsWith("windrad:"));
  } finally { wpFetch(null); wrFetch(null); }

  await new Promise((x) => setTimeout(x, 5));
  const sp = merkePlan({ typ: "solarpark", schritte: [] });
  assert.deepEqual((await quickCommand("wie hast du die solarmodule aufgebaut")).actions, [`solartisch:${sp.id}`]);
  assert.deepEqual((await quickCommand("zeig mir wie du so eine Anlage gebaut hast")).actions, [`solartisch:${sp.id}`]);

  await new Promise((x) => setTimeout(x, 5));
  _testJob({ ergebnis: { art: "bruecke", schritte: [
    { status: "Pfeiler", sagen: "Zwei Pfeiler aus Stahlbeton.", teile: [
      { name: "Pfeiler", form: "box", pos: [-20, 6, 0], groesse: [3, 12, 5], farbe: "grau", mat: "beton" },
      { name: "Pfeiler", form: "box", pos: [20, 6, 0], groesse: [3, 12, 5], farbe: "grau", mat: "beton" }] },
    { status: "Fahrbahn", sagen: "Die Platte.", teile: [{ name: "Fahrbahnplatte", form: "box", pos: [0, 12.2, 0], groesse: [60, 0.4, 10], farbe: "grau", mat: "beton" }] },
  ] } });
  const t = await quickCommand("zeig mal, wie so ein Brückenteil aufgebaut wird");
  assert.match(t.actions[0], /^bauteil:/);
  assert.match(t.answer, /Pfeiler im Detail/);
  assert.equal(holeBauteil(t.actions[0].slice(8)).titel, "Pfeiler");
  const f = await quickCommand("zeig mir wie die Fahrbahn gebaut wird");
  assert.match(holeBauteil(f.actions[0].slice(8)).titel, /Überbau-Abschnitt|Fahrbahnplatte/);
  assert.match((await quickCommand("zeig mir wie du so ein Ding gebaut hast")).actions[0], /^bauteil:/);
});

// v17.5.0 Detail (Kevin: „nicht einfach 2 Klötze hinstellen“): echte Talbrücke aus geobau → Pfeiler mit ganzer Bauabfolge
import * as G from "./geobau.js";
import { plane } from "./bauteil.js";
test("Bauteil im Detail: Pfeiler mit Gründung, Bewehrung, Schalung, Takten; Überbau mit Spannen und echtem Ausbau", () => {
  const profile = [0, 22.5, 45, 67.5, 90, 112.5, 135, 157.5].map((achse) => {
    const d = Array.from({ length: 49 }, (_, i) => (i - 24) * 25);
    const ost = Math.abs(Math.sin(achse * Math.PI / 180));
    return { achse, d, z: d.map((x) => 100 + Math.min(80, Math.abs(x * ost) * 0.35)) };
  });
  const t = G.talAuswerten(profile), b = G.bemesseTal(t, { nutzung: "strasse" }), plan = G.planTal(t, b);
  const pf = plane(plan.schritte.find((s) => s.status === "Pfeiler"));
  assert.deepEqual(pf.phasen.map((p) => p.art), ["pfaehle", "platte", "bewehrung", "schalung", "betonieren", "ausschalen", "kopf", "lager", "fertig"]);
  assert.ok(pf.stuecke.filter((s) => s.mat === "bewehrung").length > 300, "viele Bewehrungsstäbe, kein Klotz");
  assert.ok(pf.stuecke.filter((s) => s.mat === "beton_frisch").length >= 10, "in Takten betoniert");
  assert.ok(pf.stuecke.some((s) => s.mat === "schalung") && pf.stuecke.some((s) => s.mat === "gelb"), "Schalung und Bühne");
  assert.match(pf.ansage, /Bohrpfähle.*Pfahlkopfplatte.*Längsstäbe.*Kletterschalung.*Takten/s);
  for (const ph of pf.phasen) assert.ok(ph.satz && ph.karte?.length, ph.art);
  const ub = plane(plan.schritte.find((s) => /Fahrbahn/.test(s.status)));
  assert.equal(ub.titel, "Überbau-Abschnitt");
  assert.equal(ub.mass.a, 20, "auf 20 m zugeschnitten");
  assert.ok(ub.phasen.some((p) => p.art === "spannen") && ub.phasen.some((p) => p.art === "ausbau"));
  assert.ok(ub.stuecke.some((s) => s.mat === "asphalt_rot") && ub.stuecke.some((s) => s.mat === "abdichtung"), "echter Ausbau aus dem Plan");
  assert.ok(ub.mass.tiefe < 2, "keine Pfeiler unter dem Abschnitt");
});

// v17.8.2 Live-Test: Öresund-Brücke → „zeig mir, wie so ein Brückenteil aufgebaut wird“ sagte „kein Teil“,
// weil Meeresbrücken ihre Bauschritte unter ergebnis.plan ablegen.
import { bemesseMeerBruecke, teileMeerBruecke } from "./meerbruecke.js";
test("Brückenteil auch bei einer Meeresbrücke (Schritte unter ergebnis.plan)", async () => {
  const A = { lat: 55.61, lon: 12.65 }, B = { lat: 55.56, lon: 12.9 };
  const prof = Array.from({ length: 100 }, (_, i) => {
    const s = (i / 99) * 7200, meer = s > 300 && s < 6900;
    return { lat: A.lat + (B.lat - A.lat) * (i / 99), lon: A.lon + (B.lon - A.lon) * (i / 99), s, z: meer ? -(5 + 10 * Math.sin(((s - 300) / 6600) * Math.PI)) : 3, meer };
  });
  const schritte = teileMeerBruecke(bemesseMeerBruecke(prof));
  G._testJob({ ergebnis: { art: "bruecke", titel: "Öresund-Brücke", plan: { schritte } } });
  const t = await quickCommand("zeig mir, wie so ein Brückenteil aufgebaut wird");
  assert.match(t.actions[0] || "", /^bauteil:/, t.answer);
});
