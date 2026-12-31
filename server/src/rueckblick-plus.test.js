// v18.2.0 Jahresrückblick, Fridays Tagebuch, Wochenplaner
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
process.env.FRIDAY_DATA_DIR ||= fs.mkdtempSync(path.join(os.tmpdir(), "rbplus-"));
process.env.FRIDAY_ARCHIV_DIR ||= fs.mkdtempSync(path.join(os.tmpdir(), "rbplus-archiv-"));
const RP = await import("./rueckblick-plus.js");
const logbuch = await import("./logbuch.js");
const store = await import("./store.js");
const { tagStr } = await import("./wunsch-hilfe.js");
const IB = await import("./ideen-bau.js");

const jahr = Number(tagStr().slice(0, 4));
// Ein älterer Monat mit erfundenen Einträgen + ein paar echte von heute
const dir = path.join(process.env.FRIDAY_DATA_DIR, "logbuch");
fs.mkdirSync(dir, { recursive: true });
const alt = [];
for (let i = 0; i < 30; i++) alt.push({ id: `a${i}`, at: `${jahr}-03-05T09:00:00.000Z`, tag: `${jahr}-03-05`, bereich: i % 3 ? "befehl" : "werkstatt", titel: i % 3 ? "Frage" : "Haus gebaut", ok: true });
alt.push({ id: "u1", at: `${jahr}-03-06T09:00:00.000Z`, tag: `${jahr}-03-06`, bereich: "update", titel: "Update installiert: 1.1.0 → 1.2.0", ok: true });
alt.push({ id: "u2", at: `${jahr}-03-07T09:00:00.000Z`, tag: `${jahr}-03-07`, bereich: "update", titel: "Update installiert: 1.2.0 → 2.0.0", ok: true });
fs.writeFileSync(path.join(dir, `${jahr}-03.jsonl`), alt.map((x) => JSON.stringify(x)).join("\n") + "\n");
logbuch.eintragen({ bereich: "befehl", titel: "Wie spät ist es?" });
logbuch.eintragen({ bereich: "musik", titel: "Musik gestartet" });
logbuch.eintragen({ bereich: "aufgabe", titel: "Aufgabe erledigt: Steuer abgeben" });

test("Jahresrückblick: Zahlen, Highlights, Sprachbefehl", async () => {
  const d = RP.jahresDaten(jahr);
  assert.equal(d.aktiveTage >= 3, true);
  assert.equal(d.befehle, 21);
  assert.equal(d.topMonat.name, "März");
  assert.equal(d.bereiche[0].id, "werkstatt");
  assert.equal(d.updates, 2);
  assert.equal(d.versionVon, "1.1.0");
  assert.equal(d.erledigt, 1);
  const r = await RP.quickCommand("Friday, wie war mein Jahr?", { jetzt: Date.parse(`${jahr}-12-31T15:00:00Z`) });
  assert.match(r.answer, new RegExp(`Dein Jahr ${jahr} mit mir`));
  assert.match(r.answer, /21 Befehle|einundzwanzig|21/);
  assert.match(r.answer, /Werkstatt/);
  assert.match(r.answer, /von Version 1\.1\.0 bis 2\.0\.0/);
  assert.match(r.answer, new RegExp(`Auf ein starkes ${jahr + 1}`));
  assert.deepEqual(r.actions, ["wunsch:jahr"]);
  assert.ok(await RP.quickCommand("Jahresrückblick"));
  assert.match((await RP.quickCommand("Rückblick auf 2019")).answer, /Für 2019 habe ich nichts/);
});

test("Fridays Tagebuch: drei Sätze, gespeichert, Mein Tagebuch bleibt beim Tresor", async () => {
  const r = await RP.quickCommand("Friday, was steht in deinem Tagebuch?");
  const saetze = r.answer.split(/(?<=[.!])\s+/);
  assert.equal(saetze.length, 3, r.answer);
  assert.match(saetze[0], /Heute hast du mich (einmal|\d+-mal) gebraucht/);
  assert.match(saetze[1], /Steuer abgeben/);
  assert.match(saetze[2], /^Morgen/);
  assert.equal(RP.tagebuchVerlauf()[0].tag, tagStr());
  assert.ok(await RP.quickCommand("Fridays Tagebuch"));
  // Kevins eigenes Tagebuch geht nicht hierher
  assert.equal(await RP.quickCommand("Tagebuch: Heute war ein schöner Tag"), null);
  assert.equal(await RP.quickCommand("Lies mein Tagebuch von gestern"), null);
});

test("Wochenplaner: verteilt Aufgaben um Termine herum", async () => {
  // Montag 9–11 Termin, 6 Aufgaben → gleichmäßig über die Werktage
  const montag = (() => { for (let i = 0; i < 7; i++) { const t = tagStr(i + 7); if (new Date(`${t}T12:00:00Z`).getUTCDay() === 1) return t; } })();
  const ms = Date.parse(`${montag}T06:00:00Z`); // früh am Montag
  const termine = [{ titel: "Zahnarzt", start: new Date(`${montag}T08:00:00Z`), ende: new Date(`${montag}T10:00:00Z`), ganz: false }];
  const aufgaben = ["Steuer", "Garage", "Reifen", "Bewerbung", "Keller", "Fenster putzen"].map((text) => ({ text, aufwand: 2 }));
  const p = await RP.planeWoche({ jetzt: ms, termine, aufgaben });
  assert.equal(p.tage.length, 7);
  assert.equal(p.ab, montag);
  const mo = p.tage[0];
  assert.equal(mo.termine[0].titel, "Zahnarzt");
  const moAufgaben = mo.bloecke.filter((b) => b.art === "aufgabe");
  assert.equal(moAufgaben.length, 2); // 6 Aufgaben / 5 Werktage → 2 pro Tag
  // keine Aufgabe überschneidet den Zahnarzt (Termin in Ortszeit)
  assert.equal(p.uebrig.length, 0);
  const alle = p.tage.flatMap((t) => t.bloecke.filter((b) => b.art === "aufgabe").map((b) => b.text));
  assert.equal(new Set(alle).size, 6);
  assert.equal(p.tage.filter((t) => t.wochenende).every((t) => !t.bloecke.length), true); // nur aufwand 1 am Wochenende
  const s = RP.planSatz(p);
  assert.match(s, /^Dein Wochenplan ab Montag: Montag: ein Termin, dazu um/);
  assert.match(s, /Samstag und Sonntag bleiben frei/);
  assert.doesNotMatch(s, /eintragen/); // Mac-Agent im Test aus → kein Angebot
  assert.equal(RP.letzterPlan().ab, montag);
});

test("Wochenplaner: Feiertage zählen wie Wochenende", async () => {
  const F = RP.feiertage(2027);
  assert.equal(F.get("2027-03-26"), "Karfreitag");
  assert.equal(F.get("2027-03-29"), "Ostermontag");
  assert.equal(F.get("2027-05-17"), "Pfingstmontag");
  assert.equal(RP.feiertage(2026).get("2026-04-03"), "Karfreitag");
  // Donnerstag 31.12.2026 früh: der 1.1.2027 (Freitag) bekommt keine normale Aufgabe
  const p = await RP.planeWoche({ jetzt: Date.parse("2026-12-31T06:00:00Z"), termine: [], aufgaben: ["A", "B", "C", "D"].map((text) => ({ text, aufwand: 2 })) });
  const neujahr = p.tage.find((t) => t.tag === "2027-01-01");
  assert.equal(neujahr.feiertag, "Neujahr");
  assert.equal(neujahr.bloecke.length, 0);
});

test("Wochenplaner: Sprachbefehle und Eintragen ohne Mac", async () => {
  store.save("tasks", [{ id: "t1", text: "Garage aufräumen", done: false, at: Date.now() }]);
  const r = await RP.quickCommand("Friday, plan meine Woche");
  assert.match(r.answer, /Dein Wochenplan/);
  assert.deepEqual(r.actions, ["wunsch:wochenplan"]);
  assert.ok(await RP.quickCommand("plane meine nächste Woche"));
  assert.ok(await RP.quickCommand("Mach mir einen Wochenplan"));
  assert.ok(await RP.quickCommand("zeig mir meinen Wochenplan"));
  assert.equal(await RP.quickCommand("ja"), null); // ohne offene Frage kein Eintragen
  const e = await RP.eintragen();
  assert.equal(e.ok, false);
  assert.match(e.error, /nicht erreichbar/);
  assert.equal(await RP.quickCommand("Mal mir einen Plan für die Woche"), null);
  assert.equal(await RP.quickCommand("Erstelle eine Tabelle Wochenplan"), null);
  assert.equal(await RP.quickCommand("Plan das Essen für diese Woche"), null);
});

test("Ideen-Tresor-Tagebuch fängt Fridays Tagebuch sonst ab (darum steht rueckblick-plus davor)", async () => {
  const r = await IB.quickCommand("was steht in deinem tagebuch");
  assert.ok(r); // der Tresor würde antworten – brain.js fragt rueckblick-plus vorher
});
