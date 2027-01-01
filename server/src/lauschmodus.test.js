import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const temp = fs.mkdtempSync(path.join(os.tmpdir(), "friday-lausch-"));
process.env.FRIDAY_DATA_DIR = path.join(temp, "data");
process.env.FRIDAY_ARCHIV_DIR = path.join(temp, "archiv");
const l = await import("./lauschmodus.js");
const { archivUebersicht, dateiPfad } = await import("./archiv.js");

let jetzt = new Date(2027, 0, 1, 12, 0, 0).getTime();
let antworten = [];
l._setzeTeile({ jetzt: () => jetzt, transkribiere: async () => antworten.shift() || { text: "" } });
const WAV = Buffer.alloc(4000, 1);
const warte = (ms = 30) => new Promise((r) => setTimeout(r, ms));

test("Befehle: starten/beenden erkennen, normales Gespräch nicht", () => {
  for (const t of ["Friday, starte Lauschmodus", "starte den Lausch-Modus", "Lauschmodus an", "aktiviere Lauschmodus"]) assert.equal(l.istStart(t), true, t);
  for (const t of ["Friday, beende Lauschmodus.", "Lauschmodus aus", "stopp den Lauschmodus bitte", "Okay. Friday, beende den Lauschmodus"]) assert.equal(l.istStopp(t), true, t);
  for (const t of ["Wir stoppen das Projekt", "Das Gehalt beenden wir hier", "starte den Computer"]) { assert.equal(l.istStart(t), false, t); assert.equal(l.istStopp(t), false, t); }
});

test("Ohne laufenden Lauschmodus: Start übers Mac-Ohr verweist aufs Dashboard, Rest geht weiter", () => {
  assert.equal(l.aktiv(), false);
  assert.match(l.quickCommand("Friday, starte Lauschmodus").answer, /Friday-Fenster/);
  assert.equal(l.quickCommand("wie wird das Wetter"), null);
  assert.equal(l.sperre("wie wird das Wetter"), null);
});

test("Aufnahme: Ton anhängen, Sätze mitschreiben, Befehl nicht ins Protokoll, Beenden", async () => {
  const s = l.starten({ geraet: "iPhone" });
  assert.equal(s.ok, true);
  assert.equal(l.aktiv(), true);
  assert.equal(l.starten().schon, true, "zweiter Start nimmt dieselbe Sitzung");
  assert.equal(l.tonAnhaengen("falsch", Buffer.from("x")).ok, false);
  assert.equal(l.tonAnhaengen(s.id, Buffer.from("TEIL1"), "audio/mp4").ok, true);
  assert.equal(l.tonAnhaengen(s.id, Buffer.from("TEIL2"), "audio/mp4").ok, true);

  // Während der Aufnahme: alles still geschluckt (auch „Friday, wie spät ist es“)
  const still = l.sperre("Friday, wie spät ist es?");
  assert.deepEqual([still.answer, still.lausch], ["", true]);
  assert.match(l.sperre("läuft der Lauschmodus").answer, /läuft seit 12:00/);

  antworten = [{ text: "Ich möchte über mein Gehalt sprechen." }, { text: "Wir können 5 Prozent anbieten." }, { error: "Whisper weg" }, { text: "Friday, beende Lauschmodus." }];
  assert.equal((await l.satzAufschreiben(s.id, WAV, 1500)).text, "Ich möchte über mein Gehalt sprechen.");
  jetzt += 65_000;
  assert.equal((await l.satzAufschreiben(s.id, WAV, 64_000)).marke, "01:04");
  assert.equal((await l.satzAufschreiben(s.id, WAV, 70_000)).ok, false, "Fehler → aufheben zum Nachtragen");
  const stopp = await l.satzAufschreiben(s.id, WAV, 80_000);
  assert.equal(stopp.stopp, true);
  assert.equal(l.stand().saetze, 2);

  antworten = [{ text: "Einverstanden." }]; // nachgetragener Satz
  const r = l.beenden();
  assert.equal(r.ok, true);
  assert.equal(l.aktiv(), false);
  assert.match(r.zusammenfassung, /2 Sätze/);
  await warte(100);
  const prot = fs.readFileSync(path.join(r.ordner, "protokoll.md"), "utf8");
  assert.match(prot, /\*\*\[00:01\]\*\* Ich möchte über mein Gehalt sprechen\./);
  assert.match(prot, /\*\*\[01:10\]\*\* Einverstanden\./, "fehlgeschlagener Satz nachgetragen");
  assert.doesNotMatch(prot, /beende Lauschmodus/);
  assert.match(prot, /§ 201 StGB/);
  assert.equal(fs.readFileSync(path.join(r.ordner, "aufnahme.m4a"), "utf8"), "TEIL1TEIL2");
  const info = JSON.parse(fs.readFileSync(path.join(r.ordner, "info.json"), "utf8"));
  assert.equal(info.saetze, 3);
  assert.equal(info.ton, "aufnahme.m4a");
  assert.equal(fs.existsSync(path.join(r.ordner, "nachtragen")), false);

  // Archiv zeigt das Gespräch, Dateien sicher abrufbar
  const alle = archivUebersicht().jahre.flatMap((j) => j.monate.flatMap((m) => m.eintraege)).filter((e) => e.typ === "gespraech");
  assert.equal(alle.length, 1);
  const rel = decodeURIComponent(alle[0].protokoll.replace(/^gespraech\//, ""));
  assert.ok(dateiPfad("gespraech", rel)?.voll.endsWith("protokoll.md"));
  assert.ok(dateiPfad("gespraech", decodeURIComponent(alle[0].ton.replace(/^gespraech\//, ""))).mime.startsWith("audio/"));
  assert.equal(dateiPfad("gespraech", "../../etc/passwd"), null);
  assert.equal(dateiPfad("gespraech", rel.replace("protokoll.md", "info.json")), null);
  // nach dem Ende: Sätze/Ton zu dieser Sitzung werden abgelehnt
  assert.equal((await l.satzAufschreiben(s.id, WAV, 1)).beendet, true);
});

test("„Nicht aufnehmen“: Aufnahme wird komplett verworfen", () => {
  const s = l.starten();
  l.tonAnhaengen(s.id, Buffer.from("x"), "audio/webm");
  const ordner = path.join(l.GESPRAECH_DIR, fs.readdirSync(l.GESPRAECH_DIR)[0]);
  const r = l.beenden({ verwerfen: true });
  assert.equal(r.verworfen, true);
  const uebrig = archivUebersicht().jahre.flatMap((j) => j.monate.flatMap((m) => m.eintraege)).filter((e) => e.typ === "gespraech");
  assert.equal(uebrig.length, 1, "nur das alte Gespräch bleibt");
  assert.ok(fs.existsSync(ordner));
});

test("Gerät meldet sich nicht mehr → nach 3 Min. automatisch abgeschlossen", () => {
  jetzt += 60_000;
  const s = l.starten();
  assert.equal(l.aktiv(), true);
  jetzt += 2 * 60_000;
  l.tonAnhaengen(s.id, Buffer.from("y"));
  jetzt += 2 * 60_000;
  assert.equal(l.aktiv(), true);
  jetzt += 2 * 60_000;
  assert.equal(l.aktiv(), false);
});
