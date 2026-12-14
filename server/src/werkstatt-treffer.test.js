// v6.7.0: Werkstatt-Treffer (ICE 4 ≠ Eis), Typ-Vorlagen mit echten Maßen, Wohnung statt Haus, Räder, Orts-Erkennung.
import { test } from "node:test";
import assert from "node:assert/strict";
import { kennungenPassen, artPasst, hatRaeder } from "./modelle.js";
import { typVorlage, baueTyp } from "./bauvorlagen.js";
import { planHouse } from "./haus.js";
import { raederErgaenzen } from "./werkstatt.js";
import { _intern } from "./globus-fokus.js";

test("Modellsuche: „ICE 4“ passt nicht zu „Ice Cream“, aber zu einem echten ICE", () => {
  assert.equal(kennungenPassen("ice 4", "Ice Cream"), false);
  assert.equal(artPasst("zug", "Ice Cream", ["food", "icecream"], ["food-drink"]), false);
  assert.equal(kennungenPassen("ice 4", "DB ICE4 Baureihe 412"), true);
  assert.equal(artPasst("zug", "DB ICE 4", ["train"], ["cars-vehicles"]), true);
  assert.equal(kennungenPassen("boeing 747 400", "Boeing 747-400 Lufthansa"), true);
  assert.equal(kennungenPassen("audi a4", "Audi A6 Avant"), false);
});

test("Typ-Vorlage: Boeing 747-400 ist ein Jumbo mit 4 Triebwerken, Oberdeck und echten Maßen", () => {
  const p = baueTyp(typVorlage("Boeing 747-400"));
  const kz = Object.fromEntries(p.kennzahlen.map((k) => [k.label, k.wert]));
  assert.equal(kz["Länge"], "70,6 m");
  assert.equal(kz["Spannweite"], "64,4 m");
  assert.equal(kz["Triebwerke"], "4");
  const teile = p.schritte.flatMap((s) => s.teile);
  assert.ok(teile.some((t) => /Oberdeck/.test(t.name)));
  assert.equal(teile.filter((t) => /^Triebwerk/.test(t.name)).length, 4);
  assert.ok(!/Mittelstrecke/.test(p.steckbrief.typ));
});

test("Typ-Vorlage: ICE 4 ohne Triebkopf, echte Zuglänge 346 m", () => {
  const p = baueTyp(typVorlage("bau mir einen ICE 4"));
  assert.ok(p.kennzahlen.some((k) => /Zuglänge/.test(k.label) && k.wert === "346 m"));
  assert.ok(p.schritte.flatMap((s) => s.teile).some((t) => /Endwagen/.test(t.name)));
  assert.equal(typVorlage("Bus 412"), null);
});

test("Wohnung: kein Dach, keine Solaranlage, keine Wärmepumpe – dafür Treppenhaus und Nachbarwohnung", () => {
  const p = planHouse("bau mir eine Wohnung");
  assert.ok(!p.schritte.some((s) => s.status === "Dach"));
  assert.ok(!p.kennzahlen.some((k) => /Photovoltaik|Baukosten/.test(k.label)));
  const texte = p.schritte.flatMap((s) => s.teile).filter((t) => t.form === "text").map((t) => t.text || t.t || "").join(" ");
  assert.ok(!/Wärmepumpe|PV |Satteldach|Flachdach/.test(texte), texte);
  assert.ok(/Treppenhaus/.test(texte) && /Nachbarwohnung/.test(texte));
  // Ein Haus bleibt ein Haus
  assert.ok(planHouse("bau mir ein Einfamilienhaus").schritte.some((s) => s.status === "Dach"));
});

test("Räder: fehlen sie im Entwurf eines Autos, ergänzt Friday vier Räder", () => {
  const job = { wunsch: "bau mir einen Audi A4", plan: { titel: "Audi A4", schritte: [{ teile: [{ name: "Karosserie", form: "profil", punkte2d: [[2.4, 0.3], [2.4, 0.8], [-2.35, 1.4], [-2.35, 0.3]], breite: 1.84, pos: [0, 0, 0] }] }] } };
  assert.equal(raederErgaenzen(job), true);
  assert.equal(job.plan.schritte.at(-1).teile.filter((t) => /^Rad /.test(t.name)).length, 4);
  const mit = { wunsch: "Audi A4", plan: { schritte: [{ teile: [{ name: "Rad vorne links", form: "zylinder" }] }] } };
  assert.equal(raederErgaenzen(mit), false);
});

test("GLB-Prüfung: sprechende Namen ohne Rad → keine Räder; nichtssagende Namen → nicht wegwerfen", () => {
  const glb = (namen) => {
    const json = Buffer.from(JSON.stringify({ asset: { version: "2.0" }, nodes: namen.map((name) => ({ name })) }).padEnd(4 * Math.ceil(JSON.stringify({ asset: { version: "2.0" }, nodes: namen.map((name) => ({ name })) }).length / 4)));
    const kopf = Buffer.alloc(20);
    kopf.write("glTF", 0); kopf.writeUInt32LE(2, 4); kopf.writeUInt32LE(20 + json.length, 8); kopf.writeUInt32LE(json.length, 12); kopf.write("JSON", 16);
    return Buffer.concat([kopf, json]);
  };
  assert.equal(hatRaeder(glb(["Body", "Glass", "Paint", "Interior", "Lights", "Grille", "Mirror"])), false);
  assert.equal(hatRaeder(glb(["Body", "Glass", "Wheel_FL", "Interior", "Lights", "Grille"])), true);
  assert.equal(hatRaeder(glb(["Object_1", "Object_2", "Object_3"])), true);
});

test("Überwachung: Befehle und Bau-Wünsche sind keine Orte mehr", () => {
  for (const t of ["bau mir einen ice 4", "näher ran", "wie spät ist es", "danke friday", "boeing 747"]) assert.equal(_intern.ortAus(t), null, t);
  assert.equal(_intern.ortAus("zeig mir hamburg"), "hamburg");
  assert.equal(_intern.ortAus("weißes haus"), "weißes haus");
});
