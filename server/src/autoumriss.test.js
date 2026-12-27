// v17.1.0: Friday vermisst echte Autos auf Fotos (Claude schaut hin) und baut danach.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "friday-umriss-"));
process.env.FRIDAY_DATA_DIR = tmp;
const { pruefeUmriss, umrissMessen, umrissLesen } = await import("./autoumriss.js");

const A6 = {"sicher":0.8,"foto":1,
"oben":[[0,0.42],[0.008,0.56],[0.018,0.64],[0.03,0.69],[0.042,0.72],[0.06,0.79],[0.08,0.86],[0.1,0.915],[0.12,0.95],[0.16,0.975],[0.25,0.99],[0.35,0.998],[0.45,1.0],[0.53,0.995],[0.58,0.98],[0.61,0.95],[0.64,0.88],[0.67,0.8],[0.7,0.72],[0.715,0.685],[0.76,0.67],[0.82,0.655],[0.88,0.635],[0.92,0.605],[0.95,0.565],[0.975,0.51],[0.99,0.44],[1,0.35]],
"unten":[[0,0.25],[0.02,0.14],[0.06,0.105],[0.3,0.095],[0.7,0.095],[0.9,0.1],[0.96,0.13],[1,0.22]],
"raeder":{"hinten_x":0.193,"vorne_x":0.79,"radius":0.253},"radlauf":0.03,
"fenster_unten":[[0.07,0.7],[0.2,0.672],[0.4,0.662],[0.6,0.66],[0.69,0.66]],
"fenster_oben":[[0.09,0.9],[0.3,0.955],[0.5,0.96],[0.6,0.93]],
"saeulen":{"heckscheibe_unten_x":0.045,"dach_hinten_x":0.12,"dach_vorne_x":0.585,"frontscheibe_unten_x":0.715,"b_saeule_x":0.45,"c_saeule_x":0.2},
"schulter_y":0.6,"sicke_y":0.3,"scheinwerfer":{"y_unten":0.53,"y_oben":0.58,"laenge_x":0.07},"rueckleuchte":{"y_unten":0.62,"y_oben":0.68,"laenge_x":0.05,"durchgehend":true},
"tuergriff_y":0.6,"tueren":4,"felge":{"speichen":10,"art":"doppel","farbe":"dunkel"},"grill":"gross","dachreling":true};
A6.front = { grill: { breite: 0.5, y_unten: 0.15, y_oben: 0.5, form: "achteck" }, scheinwerfer: { x_innen: 0.45, x_aussen: 0.92, y_unten: 0.52, y_oben: 0.57 }, einlass: null, querschnitt: { dach_breite: 0.68, schulter_breite: 0.93 } };
A6.heck = { rueckleuchte: { x_innen: 0.55, y_unten: 0.62, y_oben: 0.68, band: true } };
const bild = { data: "A".repeat(5000), mediaType: "image/jpeg" };

test("v17.1.0: Vermessung wird geprüft – Reihenfolge der Säulen, Räder, Punkte", () => {
  const u = pruefeUmriss(A6);
  assert.ok(u);
  assert.equal(u.felge.art, "doppel");
  assert.equal(u.oben[0][0], 0);
  assert.equal(pruefeUmriss({ ...A6, saeulen: { ...A6.saeulen, dach_vorne_x: 0.1 } }), null, "Säulen in falscher Reihenfolge");
  assert.equal(pruefeUmriss({ ...A6, oben: A6.oben.slice(0, 5) }), null, "zu wenige Punkte");
  assert.equal(pruefeUmriss({ ...A6, raeder: { hinten_x: 0.4, vorne_x: 0.5 } }), null, "Radstand unmöglich");
  assert.equal(pruefeUmriss({ ...A6, felge: { art: "<script>", farbe: "lila" } }).felge.art, "doppel");
  assert.equal(u.front.grill.form, "achteck");
  assert.equal(u.front.scheinwerfer.x_aussen, 0.92);
  assert.equal(u.heck.rueckleuchte.band, true);
  assert.equal(pruefeUmriss({ ...A6, front: { grill: { breite: 0.5, y_unten: 0.6, y_oben: 0.2 } } }).front, null, "Grill unten über oben fliegt raus");
  assert.equal(u.v, 3);
  assert.equal(u.front.querschnitt.dach_breite, 0.68);
  assert.equal(pruefeUmriss("kaputt"), null);
});

test("v17.1.0: umrissMessen fragt Claude mit den Fotos, merkt sich das Ergebnis und fragt nicht nochmal", async () => {
  let aufrufe = 0, bekommen = null;
  const denkeFn = async (opt) => { aufrufe++; bekommen = opt; return { ok: true, text: "Hier:\n```json\n" + JSON.stringify(A6) + "\n```" }; };
  assert.equal((await umrissMessen("audi-a6-etron", { name: "Audi A6", bilder: [] }, { denkeFn })).ok, false, "ohne Fotos nichts");
  assert.equal((await umrissMessen("../boese", { bilder: [bild] }, { denkeFn })).ok, false, "Id wird geprüft");
  const r = await umrissMessen("audi-a6-etron", { name: "Audi A6 Avant e-tron", bilder: [bild, bild, bild, bild] }, { denkeFn });
  assert.equal(r.ok, true);
  assert.equal(aufrufe, 1);
  assert.equal(bekommen.images.length, 3, "höchstens 3 Fotos");
  assert.match(bekommen.text, /Audi A6 Avant e-tron/);
  assert.equal(umrissLesen("audi-a6-etron").saeulen.frontscheibe_unten_x, 0.715);
  const nochmal = await umrissMessen("audi-a6-etron", { bilder: [bild] }, { denkeFn });
  assert.equal(nochmal.gemerkt, true);
  assert.equal(aufrufe, 1, "gemerkt – kein zweiter Claude-Aufruf");
  // alte Vermessung ohne Front/Heck (Stand 1) wird einmal neu gemacht
  fs.writeFileSync(path.join(tmp, "auto-umriss", "vw-golf.json"), JSON.stringify({ ...A6, v: undefined }));
  assert.equal(umrissLesen("vw-golf"), null);
  const schlecht = await umrissMessen("bmw-x5", { bilder: [bild] }, { denkeFn: async () => ({ ok: true, text: "weiß nicht" }) });
  assert.equal(schlecht.ok, false);
  assert.equal(umrissLesen("bmw-x5"), null);
});
