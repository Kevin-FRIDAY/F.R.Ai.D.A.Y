import { test } from "node:test";
import assert from "node:assert/strict";
import { quickCommand, erkenne, vergiss } from "./modi.js";
import { abschnitt, lokalFilter, bebenImLand, sprechText } from "./tiefenlage.js";
import { findeLand } from "./laenderinfo.js";

const aktionen = async (t, kanal = "test") => { vergiss(); return (await quickCommand(t, kanal))?.actions; };

test("Modus per Sprache", async () => {
  const faelle = {
    "Friday, Architekt-Modus": "architekt", "Architektmodus": "architekt", "wechsel in den Überwachungsmodus": "ueberwachung",
    "Wechsle in den Architektur-Modus": "architekt", "Modus Architektur": "architekt",
    "Planungs-Modus": "planung", "Friday Bau-Modus an": "bau", "aktiviere den Handelsmodus": "handel", "Modus Kreativ": "kreativ",
    "Welt-Modus": "welt", "zuhause modus": "zuhause", "Wissensmodus": "wissen", "Kommando-Modus": "kommando", "Systemmodus": "system",
    "Unterwegs-Modus": "unterwegs", "Gesundheitsmodus": "gesundheit", "Friday, Überwachungs Modus": "ueberwachung",
    // v3.3.0
    "Friday starte Architektur Modus": "architekt", "Friday, starte den Architektur-Modus": "architekt", "Architekturmodus starten": "architekt",
    "Friday, starte die Überwachung": "ueberwachung", "Überwachung starten": "ueberwachung", "Friday Überwachungsmodus": "ueberwachung",
    "starte den Überwachungsmodus": "ueberwachung", "Friday, Überwachung an": "ueberwachung", "starte Welt-Modus": "welt",
  };
  for (const [t, id] of Object.entries(faelle)) assert.equal((await aktionen(t))?.[0], `modus:${id}`, t);
});

test("Ansagen: Architektur fragt, Überwachung öffnet die Überwachung", async () => {
  vergiss();
  const a = await quickCommand("Friday, starte Architektur-Modus", "t1");
  assert.match(a.answer, /bauen/);
  assert.deepEqual(a.actions, ["modus:architekt", "zuhoeren"]);
  const u = await quickCommand("Friday, starte die Überwachung", "t2");
  assert.match(u.answer, /ich sehe alles.*versteckt sich niemand/i);
  assert.deepEqual(u.actions, ["modus:ueberwachung", "ueberwachung_zentrale", "welt_reiter:lage", "zuhoeren"]);
});

test("Liste und aus", async () => {
  assert.deepEqual(await aktionen("zeig mir die Modi"), ["modi"]);
  assert.deepEqual(await aktionen("Friday, welche Modi gibt es?"), ["modi"]);
  assert.deepEqual(await aktionen("Modus aus"), ["modus:aus"]);
});

test("andere Modi bleiben bei ihren Modulen", () => {
  for (const t of ["Notfallmodus", "Gäste-Modus an", "Sparmodus", "Lernmodus", "Friday, Notfall!", "welcher Modus ist an?", "Gästemodus aus",
    "bau mir ein Haus", "zeig mir das Weltgeschehen", "Vollbildmodus", "Kochmodus", "Testmodus", "Lehrermodus", "Schattenmodus",
    "starte die Wache", "öffne die Kamera-Wache"]) {
    assert.equal(erkenne(t), null, t);
  }
});

test("Folgebefehle: Bau-Antwort wird zu „bau mir …“, fremde Sätze bleiben frei", async () => {
  vergiss();
  await quickCommand("starte Architektur-Modus", "b");
  assert.deepEqual(await quickCommand("ein Einfamilienhaus", "b"), { weiter: "bau mir ein einfamilienhaus" });
  assert.equal(await quickCommand("ein Einfamilienhaus", "b"), null, "nur einmal direkt nach der Frage");
  await quickCommand("starte Architektur-Modus", "b");
  assert.equal(await quickCommand("wie spät ist es", "b"), null);
  await quickCommand("Bau-Modus", "b");
  assert.deepEqual(await quickCommand("bau mir einen Sportwagen", "b"), { weiter: "bau mir einen sportwagen" });
});

test("Überwachung: Stadt zeigen, Nein beendet, normale Befehle bleiben frei", async () => {
  vergiss();
  await quickCommand("starte die Überwachung", "u");
  const h = await quickCommand("Hamburg", "u");
  assert.deepEqual(h.actions, ["ueberwachung_zentrale", "ueberwachung_suche:Hamburg"]);
  assert.equal(await quickCommand("Friday, Wetter", "u"), null, "nach dem ersten Ort nur noch Länder oder „zeig mir …“");
  assert.ok((await quickCommand("zeig mir Berlin", "u")).actions.includes("ueberwachung_suche:Berlin"));
  assert.ok(/Boss|schaue/.test((await quickCommand("nein danke", "u")).answer));
  assert.equal(await quickCommand("zeig mir Berlin", "u"), null);
  await quickCommand("starte die Überwachung", "u");
  assert.equal(await quickCommand("wie ist das Wetter morgen", "u"), null);
});

test("Tiefen-Lage: AA-Abschnitt, Lokalpresse ohne große Medien, Beben im Land", () => {
  const html = '<h2><strong>Aktuelles</strong></h2><p>Erster Satz hier. Zweiter Satz da. Dritter.</p><h2><strong>Kriminalität</strong></h2><p>Taschendiebe.</p>';
  assert.equal(abschnitt(html, "Aktuelles"), "Erster Satz hier. Zweiter Satz da.");
  assert.equal(abschnitt(html, "Kriminalität", 1), "Taschendiebe.");
  assert.equal(abschnitt(html, "Gibtsnicht"), "");
  const l = lokalFilter([{ domain: "www.cnn.com", title: "Something everyone already read today" }, { domain: "ouraynews.com", language: "English", title: "Local officials met fire , flood crisis head - on - Ouray County Plaindealer" }]);
  assert.equal(l.length, 1);
  assert.equal(l[0].titel, "Local officials met fire, flood crisis head-on");
  const us = findeLand("usa");
  assert.equal(bebenImLand(us, [{ ort: "5 km N of Ridgecrest, CA" }, { ort: "Honshu, Japan" }]).length, 1);
  assert.equal(bebenImLand(findeLand("japan"), [{ ort: "Honshu, Japan" }]).length, 1);
  const s = sprechText({ aa: { stufe: "warnung", aktuelles: "Vor Reisen in die Ukraine wird gewarnt." }, lokal: [], beben: [], katastrophen: [] });
  assert.equal(s, "Das Auswärtige Amt warnt vor Reisen dorthin.");
});

test("Welt-Zentrale (v3.7.0): Lagezentrum und Überwachung im selben Fenster, Reiter per Sprache", async () => {
  vergiss();
  const { quickCommand: weltQuick } = await import("./weltgespraech.js");
  for (const s of ["Friday, öffne das Lagezentrum", "zeig mir das Lage Zentrum", "Lagezentrum", "öffne die Welt-Zentrale"]) {
    const w = await weltQuick(s, "wz");
    assert.ok(w?.actions.includes("weltgeschehen"), s);
  }
  const u = await quickCommand("Friday, starte Überwachung", "wz");
  assert.ok(u.actions.includes("ueberwachung_zentrale") && u.actions.includes("welt_reiter:lage"));
  assert.deepEqual((await quickCommand("öffne das Kontrollzentrum", "wz")).actions, ["ueberwachung_zentrale", "welt_reiter:kontroll"]);
  assert.deepEqual((await quickCommand("zeig mir die Geo-Karte", "wz")).actions, ["ueberwachung_zentrale", "welt_reiter:geo"]);
  assert.equal(await quickCommand("wie ist das Wetter", "wz2"), null);
  vergiss();
});
