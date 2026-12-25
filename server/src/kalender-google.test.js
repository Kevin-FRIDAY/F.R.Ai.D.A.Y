import { test } from "node:test";
import assert from "node:assert/strict";
import { kontenAuswerten, googleSatz, GOOGLE_SCHRITTE } from "./kalender.js";

test("Google-Kalender wird am Konto erkannt", () => {
  const liste = [
    { name: "Privat", konto: "iCloud", typ: 2 },
    { name: "kevin@gmail.com", konto: "Google", typ: 2 },
    { name: "Feiertage", konto: "Google", typ: 2 },
  ];
  const k = kontenAuswerten(liste);
  assert.equal(k.google.length, 2);
  assert.equal(k.icloud.length, 1);
  assert.match(googleSatz(liste), /Google-Kalender ist da/);
});

test("Ohne Google: Schritte zum Einschalten", () => {
  const s = googleSatz([{ name: "Privat", konto: "iCloud", typ: 2 }]);
  assert.match(s, /noch nicht dabei/);
  assert.match(s, /Internetaccounts/);
  assert.ok(GOOGLE_SCHRITTE.length >= 5);
});

test("Konto unbekannt (nur AppleScript): ehrlicher Hinweis", () => {
  assert.match(googleSatz([{ name: "Privat", konto: "" }]), /nicht erkennen/);
  assert.match(googleSatz([]), /gar keinen Kalender/);
});
