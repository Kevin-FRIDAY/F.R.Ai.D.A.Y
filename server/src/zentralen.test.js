import test from "node:test";
import assert from "node:assert/strict";
import { quickCommand } from "./zentralen.js";

const akt = (t, ch) => quickCommand(t, ch)?.actions?.[0] ?? null;

test("Kamera-Zentrale: Sätze landen auf dem richtigen Reiter", () => {
  assert.equal(akt("Friday, öffne die Kamera-Zentrale"), "kamerazentrale");
  assert.equal(akt("Kamerazentrale"), "kamerazentrale");
  assert.equal(akt("Friday, öffne die Kamera"), "kamera_reiter:kamera");
  assert.equal(akt("mach die Kamera an"), "kamera_reiter:kamera");
  assert.equal(akt("Friday, öffne Friday Vision"), "kamera_reiter:vision");
  assert.equal(akt("starte Vision"), "kamera_reiter:vision");
});

test("Werkstatt-Zentrale: Sätze landen auf dem richtigen Reiter", () => {
  assert.equal(akt("Friday, öffne die Werkstatt-Zentrale"), "werkstattzentrale");
  assert.equal(akt("öffne die Werkstatt"), "werkstatt_reiter:bau3d");
  assert.equal(akt("zeig mir die 3D-Werkstatt"), "werkstatt_reiter:bau3d");
  assert.equal(akt("öffne das Auto-Studio"), "werkstatt_reiter:auto");
  assert.equal(akt("öffne die Haus-Werkstatt"), "werkstatt_reiter:haus");
  assert.equal(akt("öffne die 3D-Engine"), "werkstatt_reiter:engine");
  assert.equal(akt("öffne die 3D-Bibliothek"), "werkstatt_reiter:bib");
  assert.equal(akt("öffne die Webseiten-Werkstatt"), "werkstatt_reiter:web");
  assert.equal(akt("öffne das Video-Studio"), "werkstatt_reiter:video");
  assert.equal(akt("zeig mir das Schnitt-Team"), "werkstatt_reiter:video");
});

test("Andere Befehle bleiben bei ihren Modulen", () => {
  for (const t of ["öffne die Kamera-Wache", "Wache an", "bau mir ein Einfamilienhaus", "Bau-Modus", "Werkstatt-Modus",
    "öffne die Spiele-Werkstatt", "was siehst du", "zeig mir meine Fotos", "öffne das Archiv", "Kamera aus", "öffne die Bibliothek"]) {
    assert.equal(quickCommand(t), null, t);
  }
});

test("Telegram/Siri: kein Fenster, also kein Treffer", () => {
  assert.equal(quickCommand("öffne die Kamera-Zentrale", "telegram"), null);
});

test("v13.3.0: Werkstatt schließen auch mit „Okay danke …“ und „… ist noch offen, schließt …“", () => {
  for (const s of ["Okay danke Werkstatt schließen", "die Werkstatt ist noch offen schließt die Werkstatt", "schließt die Werkstatt"]) {
    const r = quickCommand(s, "web");
    assert.ok(r && r.actions.includes("werkstatt_zu"), s);
  }
});
