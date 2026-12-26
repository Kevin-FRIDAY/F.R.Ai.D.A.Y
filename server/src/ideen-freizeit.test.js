// v13.8.0 Ideen-Tresor Teil 4: Fokus, Leseliste, Spieleabend, Kochmodus, Essensplan, Reise, Ausflüge.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
process.env.FRIDAY_DATA_DIR ||= fs.mkdtempSync(path.join(os.tmpdir(), "ideen4-"));
const H = await import("./ideen-hilfe.js");
const IB = await import("./ideen-bau.js");
const store = await import("./store.js");
const KM = await import("./kochmodus.js");
const AU = await import("./ausfluege.js");
const RE = await import("./reise.js");
const frag = async (s) => (await IB.quickCommand(s)) || { answer: null, actions: [] };
H.setzeOrt({ lat: 52.52, lon: 13.4, name: "Berlin" });
H.setzeFetch(async () => { throw new Error("kein Netz im Test"); });

test("Fokus: Start mit Timer + Sound, Statistik, Abbruch", async () => {
  const r = await frag("Starte eine Fokus-Runde");
  assert.match(r.answer, /25 Minuten/);
  assert.deepEqual(r.actions, ["klang:fokus"]);
  assert.ok(store.getReminders().some((x) => x.text.startsWith("Timer: Fokus-Runde")));
  assert.match((await frag("Fokus abbrechen")).answer, /abgebrochen/);
  assert.match((await frag("Starte eine Fokus-Runde 50 Minuten")).answer, /50 Minuten/);
  assert.match((await frag("Fokus-Statistik")).answer, /Fokus-Runden/);
  assert.equal((await frag("Fokus auf Japan")).answer, null);
});

test("Leseliste: merken, gelesen, Seite, Liste; keine Mail als Buch", async () => {
  assert.match((await frag("Setz Der Marsianer auf meine Leseliste")).answer, /„Der Marsianer“ steht auf deiner Leseliste/);
  assert.match((await frag("Ich lese gerade Dune, Seite 120")).answer, /Dune“ Seite 120/);
  assert.match((await frag("Was steht auf meiner Leseliste")).answer, /Gerade liest du „Dune“.*Der Marsianer/);
  assert.match((await frag("Ich habe Der Marsianer gelesen")).answer, /1\. Buch in diesem Jahr/);
  assert.equal((await frag("Hast du die Mail gelesen")).answer, null);
});

test("Spieleabend: Start, Punkte, Führung, Ende + Bestenliste", async () => {
  assert.match((await frag("Neuer Spieleabend Kniffel mit Kevin, Carla und Tom")).answer, /\(Kniffel\) mit Kevin, Carla und Tom/);
  assert.match((await frag("Carla plus 20")).answer, /Carla hat jetzt 20. Carla führt/);
  assert.match((await frag("Kevin plus zehn")).answer, /Kevin hat jetzt 10/);
  assert.match((await frag("Wer führt?")).answer, /Carla 20, Kevin 10, Tom 0/);
  assert.match((await frag("Spieleabend beenden")).answer, /Carla gewinnt mit 20/);
  assert.match((await frag("Zeig die Bestenliste")).answer, /Carla 1 Siege/);
});

test("Kochmodus: eigenes Rezept, Schritte, Timer, weiter/nochmal/zurück", async () => {
  assert.match((await frag("Rezept speichern Lasagne: Soße kochen. Schichten. 40 Minuten backen.")).answer, /3 Schritten/);
  assert.match((await frag("Koch mit mir Lasagne")).answer, /Schritt 1 von 3: Soße kochen/);
  assert.match((await frag("weiter")).answer, /Schritt 2 von 3: Schichten/);
  const s3 = (await frag("weiter")).answer;
  assert.match(s3, /40 Minuten backen.*Timer auf 40 Minuten.*letzte Schritt/);
  assert.match((await frag("zurück")).answer, /Schritt 2/);
  assert.match((await frag("nochmal")).answer, /Schritt 2/);
  assert.equal(KM.minutenIn("10 bis 12 Minuten köcheln"), 12);
  await frag("Kochmodus beenden");
  assert.equal((await frag("weiter")).answer, null);
});

test("Essensplan: 7 Tage, heute, ohne Plan nichts", async () => {
  assert.equal((await frag("Was essen wir heute")).answer, null);
  const r = await frag("Plan das Essen für diese Woche");
  assert.match(r.answer, /Essensplan für 7 Tage/);
  assert.equal(r.answer.split(",").length >= 7, true);
  assert.match((await frag("Was essen wir heute")).answer, /Heute gibt es/);
});

test("Reise: anlegen ohne Netz, Packliste, Countdown", async () => {
  const r = await frag("Ich fliege am 3. März nach Mallorca");
  assert.match(r.answer, /Reise gemerkt. Mallorca am 3\. März 2027.*Packliste: Ausweis/);
  assert.match((await frag("Wie lange noch bis zu meiner Reise")).answer, /Mallorca/);
  const p = RE.packliste({ max: 30, min: 18, regen: 10 }, { flug: true });
  assert.ok(p.includes("Sonnencreme") && p.includes("Bordkarte"));
});

test("Ausflüge: Tag erkennen, Auswahl, Fahrzeit, Overpass-Ersatz", async () => {
  const fr = new Date(2026, 11, 25); // Freitag
  assert.equal(AU.tagAus("was können wir am sonntag machen", fr), 2);
  const a = AU.auswahl([{ name: "Wannsee", art: "See", m: 20000 }, { name: "Müggelsee", art: "See", m: 15000 }, { name: "Park X", art: "Park", m: 3000 }, { name: "", art: "Park", m: 2000 }]);
  assert.deepEqual(a.map((x) => x.name), ["Park X", "Müggelsee", "Wannsee"]);
  assert.equal(AU.fahrzeit(20000), "34 Min.");
  H.setzeFetch(async (url) => (/overpass/.test(url) ? { elements: [{ lat: 52.4, lon: 13.2, tags: { natural: "water", name: "Wannsee" } }] } : { daily: { temperature_2m_max: [21], precipitation_probability_max: [10] } }));
  const r = await frag("Was können wir am Sonntag machen?");
  // Je nach Wochentag sagt Friday "Am Sonntag", "Morgen" (samstags) oder "Heute" (sonntags)
  assert.match(r.answer, /(Am Sonntag|Morgen|Heute) 21 Grad.*gutes Ausflugswetter.*Wannsee \(See/);
  H.setzeFetch(async () => { throw new Error("kein Netz im Test"); });
});
