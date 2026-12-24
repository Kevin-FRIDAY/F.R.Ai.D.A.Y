import test from "node:test";
import assert from "node:assert/strict";
import { erkenne, quickCommand, istNochmal, fuerClaude } from "./fotograf.js";

test("Kevins Satz wird ein Foto mit Countdown und Weihnachts-Schriftzug", () => {
  const f = erkenne("Friday, mach ein Foto von mir und meiner Frau zu Weihnachten");
  assert.deepEqual(f, { sekunden: 5, kamera: "vorne", anlass: "weihnachten", mehrere: true });
});

test("viele Arten zu fragen", () => {
  for (const s of ["mach ein Foto", "mach mal ein Selfie", "kannst du ein Foto von uns machen", "fotografier uns", "Friday, mach bitte ein Bild von uns",
    "schieß ein Foto", "knips mal ein Foto von mir", "Weihnachtsfoto machen", "Selbstauslöser bitte", "mach ein Gruppenfoto", "kannst du mich fotografieren", "ich will dass du ein foto machst von mir und meiner frau", "sie soll ein foto machen von mir und meiner frau"]) {
    assert.ok(erkenne(s), s);
  }
});

test("nicht gemeint: Bildschirmfoto, Fotos zeigen, Bilder suchen, Archiv, Auto-Studio", () => {
  for (const s of ["mach ein Bildschirmfoto", "mach einen Screenshot", "zeig mir Fotos von Paris", "such Bilder von Katzen", "öffne das Fotoarchiv",
    "mach ein Bild von einem Auto", "öffne das Foto-Studio", "zeig mir meine Fotos", "erstelle ein Bild von einem Drachen", "wie wird das Wetter"]) {
    assert.equal(erkenne(s), null, s);
  }
});

test("Countdown-Länge, sofort und Rückkamera", () => {
  assert.equal(erkenne("mach in 10 Sekunden ein Foto").sekunden, 10);
  assert.equal(erkenne("mach in zehn Sekunden ein Foto von uns").sekunden, 10);
  assert.equal(erkenne("mach sofort ein Foto").sekunden, 0);
  assert.equal(erkenne("mach ein Foto").sekunden, 3);
  assert.equal(erkenne("mach ein Foto mit der Rückkamera").kamera, "hinten");
  assert.equal(erkenne("mach ein Foto von uns mit der Rückkamera").kamera, "vorne");
});

test("Schnellbefehl: Dashboard bekommt Aktion, Telegram einen Hinweis", () => {
  assert.deepEqual(quickCommand("mach ein Foto von uns", "web"), { answer: "Okay! Rückt zusammen und lächelt.", actions: ["foto:5:vorne:"] });
  const tg = quickCommand("mach ein Foto", "telegram");
  assert.equal(tg.actions.length, 0);
  assert.match(tg.answer, /Dashboard/);
  assert.equal(quickCommand("wie spät ist es", "web"), null);
});

test("nochmal und Claude-Werkzeug", () => {
  assert.ok(istNochmal("Friday, nochmal"));
  assert.ok(istNochmal("noch eins"));
  assert.ok(!istNochmal("nochmal das Wetter"));
  assert.equal(fuerClaude({ sekunden: 99, kamera: "hinten", anlass: "weihnachten" }).aktion, "foto:30:hinten:weihnachten");
});
