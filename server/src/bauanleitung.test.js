import test from "node:test";
import assert from "node:assert/strict";
import { erkenne, schrittFuer, quickCommand } from "./bauanleitung.js";
import { merkePlan } from "./planer/kern.js";
import { _testJob } from "./geobau.js";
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
    { status: "Pfeiler", sagen: "Zwei Pfeiler aus Stahlbeton.", teile: [{ name: "Pfeiler West" }, { name: "Pfeiler Ost" }] },
    { status: "Fahrbahn", sagen: "Die Platte.", teile: [{ name: "Fahrbahnplatte" }] },
  ] } });
  const t = await quickCommand("zeig mal, wie so ein Brückenteil aufgebaut wird");
  assert.deepEqual(t.actions, ["geobau_teil:0"]);
  assert.match(t.answer, /Pfeiler.*Stück für Stück.*Stahlbeton/);
  assert.deepEqual((await quickCommand("zeig mir wie die Fahrbahn gebaut wird")).actions, ["geobau_teil:1"]);
  assert.deepEqual((await quickCommand("zeig mir wie du so ein Ding gebaut hast")).actions, ["geobau_teil:0"]);
});
