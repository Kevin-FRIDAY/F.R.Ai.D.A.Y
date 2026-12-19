// v7.0.0: Apple Watch – Ziel aus dem Satz und kurze Ansage für die Uhr.
import test from "node:test";
import assert from "node:assert/strict";
import { zielAusText, uhrAnsage, zeigtWas } from "./uhr.js";

test("Ziel aus dem Satz", () => {
  assert.deepEqual(zielAusText("zeig mir das Weltgeschehen am Mac"), { ziel: "mac", text: "zeig mir das Weltgeschehen" });
  assert.deepEqual(zielAusText("Zeig mir die Route aufs Handy"), { ziel: "iphone", text: "Zeig mir die Route" });
  assert.deepEqual(zielAusText("öffne auf dem iPhone die Satelliten"), { ziel: "iphone", text: "öffne die Satelliten" });
  assert.deepEqual(zielAusText("wie spät ist es"), { ziel: "alle", text: "wie spät ist es" });
  assert.equal(zielAusText("erzähl was über Macbeth").ziel, "alle");
});

test("Kurze Ansage", () => {
  assert.equal(uhrAnsage("Es ist 12 Uhr."), "Es ist 12 Uhr.");
  const lang = "Erster Satz. Zweiter Satz. Dritter Satz mit viel mehr Inhalt. Vierter Satz.";
  assert.equal(uhrAnsage(lang, { bildschirm: true, geraete: ["iphone"] }), "Erster Satz. Zweiter Satz. Den Rest zeige ich dir am Handy.");
  assert.match(uhrAnsage(lang), /^Erster Satz\. Zweiter Satz\. Mehr sage ich dir/);
  assert.equal(uhrAnsage("Das Weltgeschehen ist offen.", { zeigt: true, bildschirm: true, ziel: "mac" }), "Das Weltgeschehen ist offen. Schau auf den Mac.");
  assert.equal(uhrAnsage("", { zeigt: true, bildschirm: true, geraete: ["mac", "iphone"] }), "Erledigt, Boss. Schau aufs Handy oder auf den Mac.");
  assert.equal(uhrAnsage("", {}), "Erledigt, Boss.");
  assert.equal(uhrAnsage("Welches Land?", { zeigt: true }), "Welches Land? Öffne Friday am Handy, dann zeige ich es dir dort.");
});

test("Was zeigt etwas auf dem Bildschirm", () => {
  assert.equal(zeigtWas({ actions: ["offline"] }), false);
  assert.equal(zeigtWas({ actions: ["weltgeschehen", "zuhoeren"] }), true);
  assert.equal(zeigtWas({}), false);
});

test("v7.5.0 Gespräch beenden", async () => {
  const { istEnde } = await import("./uhr.js");
  for (const t of ["Danke", "danke dir", "Stopp", "Das war's", "Nein danke", "ok danke Friday", "Tschüss."]) assert.equal(istEnde(t), true, t);
  for (const t of ["Danke für die Info, und wie wird das Wetter?", "stopp den Timer in 5 Minuten", "Japan"]) assert.equal(istEnde(t), false, t);
});

test("v7.5.0 Leise-Modus", async () => {
  const { leiseAusText, leiseAusLage } = await import("./uhr.js");
  assert.deepEqual(leiseAusText("leise, wie spät ist es"), { leise: true, grund: "gewünscht", text: "wie spät ist es" });
  assert.equal(leiseAusText("wie spät ist es, aber leise").text, "wie spät ist es");
  assert.equal(leiseAusText("wie spät ist es, aber leise").leise, true);
  assert.equal(leiseAusText("laut, was gibt es Neues").laut, true);
  assert.equal(leiseAusText("mach die Musik leiser").leise, false);
  assert.equal(leiseAusLage({ termin: { titel: "Arzt" } }), "Termin");
  assert.equal(leiseAusLage({ schlaeft: true }), "Schlafmodus");
  assert.equal(leiseAusLage({ modus: "Abend" }), "");
});

test("v7.5.0 Gesundheit ohne Claude", async () => {
  const { gesundheitAntwort } = await import("./uhr.js");
  const h = { schritte: 8432, schlaf_stunden: 7.5, ruhepuls: 58, received: new Date().toISOString() };
  assert.equal(gesundheitAntwort("wie viele Schritte habe ich heute", h), "Du hast 8.432 Schritte gemacht, Boss.");
  assert.equal(gesundheitAntwort("wie habe ich geschlafen", h), "Du hast 7 Stunden und 30 Minuten geschlafen, Boss.");
  assert.match(gesundheitAntwort("wie war mein Tag", h), /^Dein Tag: 8\.432 Schritte, 7 Stunden und 30 Minuten geschlafen, Ruhepuls 58\.$/);
  assert.match(gesundheitAntwort("wie viele Schritte", null), /noch keine Gesundheitswerte/);
  assert.equal(gesundheitAntwort("wie wird das Wetter", h), null);
});
