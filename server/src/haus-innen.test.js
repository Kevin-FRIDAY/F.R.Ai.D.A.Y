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
