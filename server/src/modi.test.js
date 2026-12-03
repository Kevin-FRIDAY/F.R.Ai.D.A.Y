import { test } from "node:test";
import assert from "node:assert/strict";
import { quickCommand, erkenne } from "./modi.js";

test("Modus per Sprache", () => {
  const faelle = {
    "Friday, Architekt-Modus": "architekt", "Architektmodus": "architekt", "wechsel in den Überwachungsmodus": "ueberwachung",
    "Wechsle in den Architektur-Modus": "architekt", "Modus Architektur": "architekt",
    "Planungs-Modus": "planung", "Friday Bau-Modus an": "bau", "aktiviere den Handelsmodus": "handel", "Modus Kreativ": "kreativ",
    "Welt-Modus": "welt", "zuhause modus": "zuhause", "Wissensmodus": "wissen", "Kommando-Modus": "kommando", "Systemmodus": "system",
    "Unterwegs-Modus": "unterwegs", "Gesundheitsmodus": "gesundheit", "Friday, Überwachungs Modus": "ueberwachung",
  };
  for (const [t, id] of Object.entries(faelle)) assert.deepEqual(quickCommand(t)?.actions, [`modus:${id}`], t);
});

test("Liste und aus", () => {
  assert.deepEqual(quickCommand("zeig mir die Modi")?.actions, ["modi"]);
  assert.deepEqual(quickCommand("Friday, welche Modi gibt es?")?.actions, ["modi"]);
  assert.deepEqual(quickCommand("Modus aus")?.actions, ["modus:aus"]);
});

test("andere Modi bleiben bei ihren Modulen", () => {
  for (const t of ["Notfallmodus", "Gäste-Modus an", "Sparmodus", "Lernmodus", "Friday, Notfall!", "welcher Modus ist an?", "Gästemodus aus",
    "bau mir ein Haus", "zeig mir das Weltgeschehen", "Vollbildmodus", "Kochmodus", "Testmodus", "Lehrermodus", "Schattenmodus"]) {
    assert.equal(erkenne(t), null, t);
  }
});
