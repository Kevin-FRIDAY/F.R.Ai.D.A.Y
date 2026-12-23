// Tests für Fridays Persönlichkeit (v6.3.0): Regie-Zeichen, Stimmungen, Sicherheitsnetz bei ernsten Themen.
import { test } from "node:test";
import assert from "node:assert/strict";
import { zerlegen, einfaerben, istErnst, raten, einer, personaText } from "./persoenlichkeit.js";

test("Zeichen werden aus dem Text entfernt, bleiben aber im Sprechtext", () => {
  const p = zerlegen("[frech] Schon wieder Pizza? [lacht] Na gut. *grinst* Der Timer läuft.");
  assert.equal(p.text, "Schon wieder Pizza? Na gut. Der Timer läuft.");
  assert.equal(p.stimmung, "frech");
  assert.match(p.sprech, /^\[frech\] Schon wieder Pizza\? \[lacht\] Na gut\./);
  assert.doesNotMatch(p.sprech, /grinst/);
});

test("(lacht) und *lacht* werden zu [lacht]", () => {
  assert.match(zerlegen("Ha (lacht) gut").sprech, /\[lacht\]/);
  assert.match(zerlegen("Ha *lachend* gut").sprech, /\[lacht\]/);
  assert.equal(zerlegen("Ha (lacht) gut").text, "Ha gut");
});

test("Ernste Lage: kein Lachen, keine Frechheit – auch wenn Claude es so geschrieben hat", () => {
  const r = einfaerben({ answer: "[witzig] Haha, also: [lacht] Raketenangriffe auf Kiew.", actions: [] }, { text: "was ist in der ukraine los" });
  assert.equal(r.stimmung, "ernst");
  assert.doesNotMatch(r.sprechen, /lacht|witzig|haha/i);
  assert.doesNotMatch(r.answer, /haha/i);
  assert.equal(einfaerben({ answer: "[frech] Klar." , actions: ["welt_alarm"] }, { text: "alarm?" }).stimmung, "ernst");
});

test("Krisen-Wörter auch mit Umlaut und in zusammengesetzten Wörtern, aber nicht bei harmlosen Wörtern", () => {
  for (const t of ["Überfall in der Bank", "Erdbebenwarnung für Japan", "ich bin pleite", "Kriegsgebiet", "Unwetterwarnung"]) assert.ok(istErnst(t), t);
  for (const t of ["ich hab Hunger", "Feuerwerk an Silvester", "Brandenburg ist schön", "Fußballspiel heute"]) assert.ok(!istErnst(t), t);
});

test("Fehler: ruhig statt lustig", () => {
  const r = einfaerben({ answer: "[frech] Ups [lacht] ging nicht.", fehler: true }, { text: "licht an" });
  assert.equal(r.stimmung, "ruhig");
  assert.doesNotMatch(r.sprechen, /lacht/);
});

test("Ohne Zeichen: Stimmung wird geraten", () => {
  assert.equal(raten("hallo friday", "Guten Abend."), "warm");
  assert.equal(raten("wie spät ist es", "Es ist acht."), "normal");
  const r = einfaerben({ answer: "Es ist acht." }, { text: "wie spät", stunde: 14 });
  assert.equal(r.sprechen, "[normal] Es ist acht.");
});

test("v10.0.0 Tageszeit: morgens warm, nachts ruhig, Alarm bleibt ernst, gesetzte Stimmung bleibt", () => {
  assert.equal(einfaerben({ answer: "Es ist acht." }, { text: "wie spät", stunde: 8 }).stimmung, "warm");
  assert.equal(einfaerben({ answer: "Es ist elf." }, { text: "wie spät", stunde: 23 }).stimmung, "ruhig");
  assert.equal(einfaerben({ answer: "Es ist zwei." }, { text: "wie spät", stunde: 14 }).stimmung, "normal");
  assert.equal(einfaerben({ answer: "[frech] Klar doch." }, { text: "machst du das", stunde: 23 }).stimmung, "frech");
  assert.equal(einfaerben({ answer: "Achtung, Erdbeben in der Nähe." }, { text: "was ist los", stunde: 8 }).stimmung, "ernst");
});

test("Übersetzer bekommt nie Zeichen oder Stimmung", () => {
  const r = einfaerben({ answer: "[witzig] Hello" }, { text: "hallo", mode: "translate" });
  assert.equal(r.answer, "Hello");
  assert.equal(r.stimmung, "normal");
});

test("einer() wiederholt sich nicht direkt", () => {
  const liste = ["a", "b", "c"];
  let vorher = einer(liste, "t");
  for (let i = 0; i < 50; i++) { const x = einer(liste, "t"); assert.notEqual(x, vorher); vorher = x; }
});

test("Persona-Text erklärt die Zeichen", () => {
  const t = personaText("Boss");
  for (const z of ["[witzig]", "[frech]", "[ernst]", "[lacht]", "[pause]"]) assert.ok(t.includes(z), z);
});
