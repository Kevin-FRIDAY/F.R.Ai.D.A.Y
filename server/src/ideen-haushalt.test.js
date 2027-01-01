// v13.7.0 Ideen-Tresor Teil 3: Verträge, Zähler, Steuermappe, Nachkauf, Pflanzen, Putzplan.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
process.env.FRIDAY_DATA_DIR ||= fs.mkdtempSync(path.join(os.tmpdir(), "ideen3-"));
process.env.FRIDAY_ARCHIV_DIR ||= fs.mkdtempSync(path.join(os.tmpdir(), "archiv3-"));
const IB = await import("./ideen-bau.js");
const V = await import("./vertraege.js");
const Z = await import("./zaehler.js");
const N = await import("./nachkauf.js");
const P = await import("./pflanzen.js");
const PP = await import("./putzplan.js");
const store = await import("./store.js");
const frag = async (s) => (await IB.quickCommand(s))?.answer || null;

test("Verträge: speichern, letzter Kündigungstag, bald kündbar, Schreiben", async () => {
  const jetzt = new Date(2026, 11, 25, 12);
  const v = V.lesen("vertrag handy telekom läuft bis 31.03.2027 kündigungsfrist 3 monate", jetzt);
  assert.deepEqual([v.name, v.bis, v.frist.zahl], ["handy telekom", "2027-03-31", 3]);
  assert.match(V.speichern(v), /spätestens am 31\. Dezember 2026/);
  assert.equal(V.minusFrist("2027-06-30", 1, "monat"), "2027-05-30");
  // Die Sprachfrage rechnet mit dem echten Heute – darum ein Vertrag relativ zu heute (sonst fällt der Test ab 2027 durch).
  const heute = new Date();
  const ende = new Date(heute.getFullYear(), heute.getMonth() + 5, 0);
  const endeTxt = `${String(ende.getDate()).padStart(2, "0")}.${String(ende.getMonth() + 1).padStart(2, "0")}.${ende.getFullYear()}`;
  V.speichern(V.lesen(`vertrag internet vodafone läuft bis ${endeTxt} kündigungsfrist 3 monate`, heute));
  assert.match(await frag("Welche Verträge kann ich bald kündigen?"), /internet vodafone bis spätestens/);
  const k = V.kuendigung("handy telekom", jetzt);
  assert.ok(fs.existsSync(k.datei));
  assert.match(k.text, /kündige ich meinen Vertrag fristgerecht zum 31\. März 2027/);
  assert.match((await V.waechter(jetzt)).text, /1 Vertrag/);
});

test("Zähler: zwei Stände → Verbrauch, Abschlag-Warnung, kein Rückwärts", () => {
  assert.match(Z.eintragen("strom", 41000, new Date(2026, 9, 1)).text, /Ab dem zweiten Stand/);
  const r = Z.eintragen("strom", 41500, new Date(2026, 11, 25));
  assert.match(r.text, /etwa 5,9 Kilowattstunden pro Tag/);
  assert.equal(Z.eintragen("strom", 40000, new Date(2026, 11, 26)).ok, false);
});

test("Zähler und Abschlag per Sprache", async () => {
  assert.match(await frag("Abschlag für Strom ist 40 Euro"), /40 € im Monat/);
  assert.match(await frag("Wie hoch ist mein Stromverbrauch"), /Achtung.*Nachzahlung|passt|zu hoch/);
});

test("Steuermappe: ablegen mit Kategorie, Übersicht, Export", async () => {
  assert.match(await frag("Leg die Handwerker-Rechnung über 450 Euro in die Steuermappe"), /Handwerkerleistungen.*450,00 €/);
  assert.match(await frag("Leg die Spende an Unicef 50 Euro in die Steuermappe"), /Spenden/);
  assert.match(await frag("Was ist in der Steuermappe"), /Handwerkerleistungen 1×, 450,00 €.*Spenden/);
  assert.match(await frag("Steuermappe exportieren"), /2 Belegen/);
});

test("Nachkauf: Rhythmus lernen, fällig → Einkaufsliste, alle → Liste", async () => {
  N.gekauft("Waschmittel", new Date(2026, 10, 1));
  assert.match(N.gekauft("Waschmittel", new Date(2026, 10, 31)), /alle 30 Tage/);
  assert.equal(N.faellig(new Date(2026, 11, 20)).length, 0);
  const r = await N.morgens(new Date(2026, 11, 29));
  assert.match(r.text, /Waschmittel/);
  assert.ok(store.getShopping().some((x) => x.text === "Waschmittel"));
  assert.match(await frag("Waschmittel gekauft"), /abgehakt/);
  assert.match(await frag("Kaffee ist alle"), /Kaffee steht auf der Einkaufsliste/);
  assert.equal(await frag("Die Werkstatt ist leer"), null);
});

test("Pflanzen: anlegen, heute dran, Regen zählt draußen", async () => {
  const jetzt = new Date(2026, 11, 25);
  P.anlegen("Monstera", 7, false, new Date(2026, 11, 15));
  P.anlegen("Tomaten", 2, true, new Date(2026, 11, 20));
  assert.deepEqual(P.heuteDran(jetzt, 0).map((p) => p.name), ["Monstera", "Tomaten"]);
  assert.deepEqual(P.heuteDran(jetzt, 5).map((p) => p.name), ["Monstera"]);
  assert.match(P.gegossen("monstera gegossen", jetzt), /Monstera abgehakt/);
  assert.match(await frag("Neue Pflanze Basilikum alle 3 Tage gießen"), /Basilikum ist im Gießplan: alle 3 Tage/);
});

test("Putzplan: verteilen, reihum, erledigt, wer ist dran", async () => {
  PP.setzePersonen(async () => ["Kevin", "Carla"]);
  const jetzt = new Date(2026, 11, 25);
  const r = await PP.quickCommand("putzplan bad, küche", "Putzplan: Bad, Küche", jetzt);
  assert.match(r.answer, /2 Aufgaben/);
  const w1 = PP.verteilung(["Bad", "Küche"], ["Kevin", "Carla"], { jahr: 2026, nr: 52 });
  const w2 = PP.verteilung(["Bad", "Küche"], ["Kevin", "Carla"], { jahr: 2026, nr: 53 });
  assert.notEqual(w1[0].wer, w2[0].wer);
  assert.match((await PP.quickCommand("wer ist diese woche mit bad dran", undefined, jetzt)).answer, /Bad: (Kevin|Carla) ist dran/);
  assert.match((await PP.quickCommand("bad erledigt", undefined, jetzt)).answer, /Bad ist für diese Woche erledigt. Noch offen: Küche/);
  assert.equal(await PP.quickCommand("wer ist dran beim kniffel", undefined, jetzt), null);
});
