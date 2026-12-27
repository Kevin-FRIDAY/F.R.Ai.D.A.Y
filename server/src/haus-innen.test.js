// v6.0.0: Haus-Werkstatt mit Innenausbau – Türen, Fenster, Böden, Möbel, echte Materialien.
import { test } from "node:test";
import assert from "node:assert/strict";
import { planHouse } from "./haus.js";

const planVon = (w) => { const r = planHouse(w); return r.plan || r; };
const teile = (plan) => plan.schritte.flatMap((s) => s.teile);

test("Wohnung 120 m²: jede Box hat gültige Maße und Rohbau/Räume/Möbel ein echtes Material", () => {
  const plan = planVon("bau mir eine Wohnung mit 120 m2");
  const alle = teile(plan);
  for (const t of alle.filter((x) => x.form === "box")) assert.ok(t.groesse.every((g) => Number.isFinite(g) && g > 0), JSON.stringify(t));
  const ohne = alle.filter((t) => t.form !== "text" && ["struktur", "raeume", "moebel"].includes(t.ebene) && !t.mat);
  assert.equal(ohne.length, 0);
});

test("Wohnung: Fenster mit Glas und Rahmen, Böden je Raum, Decken nur innen", () => {
  const alle = teile(planVon("bau mir eine Wohnung mit 120 m2"));
  assert.ok(alle.filter((t) => t.mat === "fensterglas").length >= 6);
  assert.ok(alle.filter((t) => t.mat === "rahmen").length >= 24);
  assert.ok(alle.some((t) => t.mat === "parkett") && alle.some((t) => t.mat === "fliesen"));
  const decken = alle.filter((t) => t.mat === "decke");
  assert.ok(decken.length >= 6 && decken.every((t) => t.nurInnen));
});

test("Wohnung: Innentüren (offenes Türblatt) – mindestens eine je Raum außer Wohnen/Flur", () => {
  const plan = planVon("bau mir eine Wohnung mit 120 m2");
  const raeume = plan.haus.etagen.find((e) => e.nr === 0).raeume;
  const blaetter = teile(plan).filter((t) => t.mat === "lack" && t.ebene === "raeume" && t.detail && t.groesse[1] > 1.9);
  assert.ok(blaetter.length >= raeume.length - 3, `${blaetter.length} Türblätter für ${raeume.length} Räume`);
});

test("Möbel: Sofa, Bett, Küche und Bad sind detailliert (viele Teile, Stoff/Holz/Keramik)", () => {
  const alle = teile(planVon("bau mir eine Wohnung mit 120 m2"));
  const mats = new Set(alle.map((t) => t.mat));
  for (const m of ["stoff", "bettwaesche", "kissen", "holz_hell", "arbeitsplatte", "keramik", "spiegel", "licht"]) assert.ok(mats.has(m), m);
  assert.ok(alle.filter((t) => t.ebene === "moebel").length > 80);
});

test("Einfamilienhaus hat eine Haustür, Mehrfamilienhaus Wohnungstüren", () => {
  const efh = teile(planVon("bau mir ein Einfamilienhaus"));
  assert.ok(efh.some((t) => t.mat === "holz_dunkel" && t.ebene === "raeume" && t.groesse[1] > 2));
  const mfh = teile(planVon("bau mir ein Mehrfamilienhaus mit 3 Etagen"));
  const whgTueren = mfh.filter((t) => t.mat === "lack" && t.groesse[1] > 2.1 && (t.groesse[0] === 0.06 || t.groesse[2] === 0.06));
  assert.ok(whgTueren.length >= 4, `${whgTueren.length} Wohnungstüren`);
});

// v16.9.0: Architekten-Grundriss – Wände mit Lücken, Fenster, Türen mit Aufschlag, Möbel, lichte Maße.
test("Grundriss-Daten: Wände, Fenster, Türen, Möbel und lichte Maße je Raum", () => {
  const plan = planVon("bau mir eine Wohnung mit 115 m2");
  const e = plan.haus.etagen.find((x) => x.nr === 0);
  assert.ok(e.plan.waende.some((w) => w.art === "aussen") && e.plan.waende.some((w) => w.art === "innen"));
  assert.ok(e.plan.fenster.length >= 6);
  const tueren = e.plan.tueren.filter((t) => t.art === "tuer");
  assert.ok(tueren.length >= 6 && tueren.every((t) => Math.abs(t.auf) === 1 && t.t1 - t.t0 >= 0.7));
  assert.ok(e.plan.moebel.length >= 10);
  for (const r of e.raeume) {
    assert.equal(r.masse.length, 2);
    assert.ok(Math.abs(r.masse[0] * r.masse[1] - r.flaeche) < 0.1, `${r.name}: ${r.masse} ≠ ${r.flaeche}`);
  }
});

test("Gäste-WC und Abstellraum sind keine Schläuche mehr (teilen sich eine Spalte)", () => {
  const e = planVon("bau mir eine Wohnung mit 115 m2").haus.etagen.find((x) => x.nr === 0);
  for (const name of ["Gäste-WC", "Abstellraum"]) {
    const r = e.raeume.find((x) => x.name === name);
    assert.ok(r, name);
    assert.ok(Math.max(...r.masse) / Math.min(...r.masse) < 1.8, `${name} ${r.masse}`);
  }
});
