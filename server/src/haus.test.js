import test from "node:test";
import assert from "node:assert/strict";
import { parseHaus, grundrissNachFlaeche, planHouse, isHausBefehl, isHausWunsch, HINWEIS, EBENEN } from "./haus.js";

test("Wohnkomplexe mit bis zu 12 Etagen werden übernommen", () => {
  const plan = parseHaus("Baue einen Wohnkomplex mit 12 Etagen");
  assert.equal(plan.typ, "mfh");
  assert.equal(plan.etagen, 12);
  assert.equal(plan.notes.length, 0);
});

test("Mehr als 12 Etagen werden transparent auf 12 begrenzt (iPhone bleibt flüssig)", () => {
  const plan = parseHaus("Baue ein Hochhaus mit 40 Etagen");
  assert.equal(plan.etagen, 12);
  assert.ok(plan.notes.some((note) => note.includes("12 Etagen")));
});

test("Einfamilienhaus: zwei Etagen, mit Keller", () => {
  const p = parseHaus("Friday, baue ein Einfamilienhaus mit 140 m²");
  assert.equal(p.typ, "efh");
  assert.equal(p.etagen, 2);
  assert.equal(p.keller, true);
  assert.equal(p.flaeche, 140);
});

test("Bungalow und 'ohne Keller' werden verstanden", () => {
  const p = parseHaus("Ein Bungalow mit 50 qm ohne Keller");
  assert.equal(p.typ, "efh");
  assert.equal(p.etagen, 1);
  assert.equal(p.keller, false);
  assert.equal(p.flaeche, 50);
});

test("Mehrfamilienhaus: Etagen und Wohnungen lesen und verteilen", () => {
  const p = parseHaus("Mehrfamilienhaus mit 3 Etagen und 6 Wohnungen");
  assert.equal(p.typ, "mfh");
  assert.equal(p.etagen, 3);
  assert.equal(p.whgProEtage, 2);

  const q = parseHaus("Wohnblock mit 8 Wohnungen");
  assert.equal(q.etagen, 4);
  assert.equal(q.whgProEtage, 2);
});

test("Einzelne Etagenwohnung: eine Wohnung auf einer Ebene mit Treppenhaus", () => {
  const p = parseHaus("Etagenwohnung mit 90 m²");
  assert.equal(p.typ, "mfh");
  assert.equal(p.einzel, true);
  assert.equal(p.etagen, 1);
  assert.equal(p.whgProEtage, 1);
  assert.equal(p.flaeche, 90);
});

test("Flächen über 500 m² werden ehrlich begrenzt", () => {
  const p = parseHaus("Einfamilienhaus mit 900 m²");
  assert.equal(p.flaeche, 500);
  assert.ok(p.notes.some((n) => n.includes("500")));
});

test("Grundriss nach Fläche: gültige Räume mit sinnvollen Rechtecken", () => {
  const g = grundrissNachFlaeche(120);
  assert.ok(g.W > 2 && g.D > 2);
  assert.ok(Array.isArray(g.etagen) && g.etagen.length === 1);
  for (const ebene of g.etagen) {
    assert.ok(ebene.length >= 3);
    for (const raum of ebene) {
      assert.ok(raum.name && raum.typ, "Raum ohne Namen/Typ");
      const [x0, z0, x1, z1] = raum.r;
      assert.ok(x1 > x0 && z1 > z0, `Raum ${raum.name} hat kein gültiges Rechteck`);
    }
  }
  assert.ok(Array.isArray(g.schacht) && g.schacht.length === 2);
});

test("Hausbefehl erkennen – Krankenhaus und Baumhaus zählen nicht", () => {
  assert.equal(isHausBefehl("Friday, bau mir ein Einfamilienhaus"), true);
  assert.equal(isHausBefehl("Zeichne ein Wohnhaus mit 120 m²"), true);
  assert.equal(isHausBefehl("Bau ein Krankenhaus"), false);
  assert.equal(isHausWunsch("Wie groß ist der Baumhaus-Plan?"), false);
});

test("planHouse Einfamilienhaus: vollständiger Bauplan mit Kosten und Hinweis", () => {
  const plan = planHouse("Baue ein Einfamilienhaus mit 140 m²");
  assert.ok(plan.schritte.length >= 4);
  const teile = plan.schritte.reduce((n, s) => n + s.teile.length, 0);
  assert.ok(teile > 100);
  assert.equal(plan.haus.typ, "efh");
  assert.equal(plan.haus.hinweis, HINWEIS);
  assert.equal(plan.haus.ebenen.length, EBENEN.length);
  assert.deepEqual(Object.keys(plan.haus.leitungen_m).sort(), ["abwasser", "heizung", "kaltwasser", "strom", "warmwasser"]);
  assert.ok(plan.haus.kosten.summe > 0);
  assert.ok(plan.haus.kosten.posten.length >= 8);
  assert.ok(plan.haus.kosten.spanne[0] < plan.haus.kosten.summe && plan.haus.kosten.summe < plan.haus.kosten.spanne[1]);
  assert.ok(plan.haus.kosten.proM2 > 0);
  assert.doesNotMatch(plan.fazit, /Entwurf|Bauplan/); // v7.10.0: Friday sagt nicht mehr, dass es nur ein Entwurf ist
  assert.match(plan.haus.kosten.hinweis, /Ersetzt kein Angebot/);
});

test("planHouse Mehrfamilienhaus: Etagen sortiert, Aufzugskosten beim Kern", () => {
  const plan = planHouse("Mehrfamilienhaus mit 2 Etagen und 4 Wohnungen");
  assert.equal(plan.haus.typ, "mfh");
  assert.equal(plan.haus.dach, 2);
  const nrs = plan.haus.etagen.map((e) => e.nr);
  assert.deepEqual(nrs, [...nrs].sort((a, b) => a - b));
  assert.ok(plan.haus.kosten.posten.some((p) => p.bereich.includes("Aufzug")));
});
