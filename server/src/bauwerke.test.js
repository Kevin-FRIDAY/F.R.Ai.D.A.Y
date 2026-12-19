// v7.3.0 Bauwerke: Brücken und Metallpresse baut die 3D-Werkstatt selbst (ohne Claude).
import { test } from "node:test";
import assert from "node:assert/strict";
import { planBauwerk, erkenneBauwerk, masseAusText } from "./bauwerke.js";
import { planKonstruktion } from "./konstruktion.js";
import { quickCommand as zentralen } from "./zentralen.js";

const teile = (p) => p.schritte.flatMap((s) => s.teile);

test("Jede Brückenart und die Presse ergeben einen sauberen Bauplan", () => {
  const faelle = { "baue eine Hängebrücke": "haengebruecke", "baue eine Schrägseilbrücke": "schraegseilbruecke", "bau mir eine Bogenbrücke über den Main": "bogenbruecke",
    "baue eine Fachwerkbrücke für die Eisenbahn": "fachwerkbruecke", "baue eine Talbrücke": "talbruecke", "konstruiere eine hydraulische Metallpresse": "metallpresse", "bau mir eine Brücke": "haengebruecke" };
  for (const [satz, art] of Object.entries(faelle)) {
    const p = planBauwerk(satz);
    assert.equal(p?.vorlage, art, satz);
    const t = teile(p);
    assert.ok(t.length > 40 && t.length <= 1200, `${satz}: ${t.length} Teile`);
    assert.ok(!JSON.stringify(t).match(/NaN|null|Infinity/), `${satz}: ungültige Zahl`);
    assert.ok(t.every((x) => ["box", "zylinder", "kugel", "profil", "rohr"].includes(x.form)), satz);
    assert.equal(p.massiv, true);
  }
});

test("Maße aus dem Satz", () => {
  assert.deepEqual(masseAusText("Hängebrücke mit 400 m Spannweite, 30 m breit"), { spannweite: 400, breite: 30 });
  assert.equal(masseAusText("Presse mit 2500 kN").kraftKN, 2500);
  assert.equal(masseAusText("Presse mit 800 Tonnen").kraftKN, 8000);
  const p = planBauwerk("baue eine Bogenbrücke 200 m lang");
  assert.equal(p.kennzahlen.find((k) => k.label === "Spannweite").wert, "200 m");
});

test("Keine Fehlgriffe", () => {
  assert.equal(erkenneBauwerk("bau mir ein Auto"), null);
  assert.equal(erkenneBauwerk("Gabelbrücke am Motorrad"), null);
  assert.equal(planKonstruktion("was ist die Golden Gate Brücke", { streng: true }), null); // ohne Bau-Verb kein Bau
  assert.ok(planKonstruktion("Friday, baue eine Hängebrücke über das Tal", { streng: true }));
});

test("Ingenieur-Werkstatt öffnet jetzt die eine Werkstatt", () => {
  assert.deepEqual(zentralen("öffne die Ingenieur-Werkstatt", "web").actions, ["werkstatt_reiter:bau3d"]);
  assert.equal(zentralen("baue eine Hängebrücke", "web"), null); // baut die 3D-Werkstatt selbst
});
