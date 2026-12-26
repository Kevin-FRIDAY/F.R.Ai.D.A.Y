import test from "node:test";
import assert from "node:assert/strict";
import * as S from "./szene3d.js";

const bild = { data: "AAAA", mediaType: "image/jpeg" };

test("Kamera → 3D: erkennt „zeig mir das Brett in 3D“ nur nach einem Kamerabild", () => {
  S.vergiss();
  assert.equal(S.meintKamerabild("Friday, zeig mir das Brett in 3D"), false); // noch kein Bild
  S.merke(bild, "Was siehst du durch die Kamera?", "Ich sehe eine Arbeitsfläche aus Edelstahl, Boss. Auf einem weißen Schneidebrett liegen ein Messer und zwei Schüsseln.");
  assert.equal(S.meintKamerabild("Friday, zeig mir das Brett in 3D"), true);
  assert.equal(S.meintKamerabild("zeig mir die Schüsseln in 3D"), true);
  assert.equal(S.meintKamerabild("zeig mir das in 3D"), true);
  assert.equal(S.meintKamerabild("bau das, was du gescannt hast, in 3D nach"), true);
  assert.equal(S.meintKamerabild("mach daraus ein 3D-Modell, was du gerade gesehen hast"), true);
  // Orte und andere Dinge bleiben bei der 3D-Welt / Werkstatt
  assert.equal(S.meintKamerabild("zeig mir Berlin in 3D"), false);
  assert.equal(S.meintKamerabild("zeig mir den Eiffelturm in 3D"), false);
  assert.equal(S.meintKamerabild("bau mir einen Ferrari in 3D"), false);
  assert.equal(S.meintKamerabild("zeig mir das Brett"), false); // ohne 3D
});

test("Kamera → 3D: Bild läuft nach 20 Minuten ab, PDFs zählen nicht", () => {
  S.vergiss();
  S.merke({ data: "x", mediaType: "application/pdf" }, "lies das", "Ein Vertrag.");
  assert.equal(S.letztes(), null);
  const t0 = Date.now() - 21 * 60 * 1000;
  S.merke(bild, "Was siehst du?", "Ein Brett.", t0);
  assert.equal(S.letztes(), null);
});

test("Kamera → 3D: quick startet die Werkstatt mit dem Bild", () => {
  S.vergiss();
  S.merke(bild, "Was siehst du?", "Ein weißes Schneidebrett mit zwei Schüsseln.");
  let aufruf = null;
  const r = S.quick({ text: "zeig mir das Brett in 3D" }, { startBuild: (w, b, o) => { aufruf = { w, b, o }; return { ok: true }; } });
  assert.deepEqual(r.actions, ["werkstatt"]);
  assert.equal(aufruf.o.bild.data, "AAAA");
  assert.match(aufruf.w, /Kamerabild.*Brett in 3D.*Schneidebrett/s);
  assert.equal(S.quick({ text: "zeig mir das Brett in 3D", image: bild }, { startBuild: () => ({ ok: true }) }), null);
  const f = S.quick({ text: "zeig mir das in 3D" }, { startBuild: () => ({ ok: false, error: "Guthaben leer" }) });
  assert.equal(f.answer, "Guthaben leer");
});

test("Kamera → 3D: „von oben / hinten / links“ dreht die Werkstatt, nur kurz nach einem Bau", () => {
  const bau = { start: Date.now() - 60000 };
  assert.deepEqual(S.ansichtBefehl("von oben", bau).actions, ["werkstatt_ansicht:oben"]);
  assert.deepEqual(S.ansichtBefehl("Friday, zeig es mir von hinten", bau).actions, ["werkstatt_ansicht:hinten"]);
  assert.deepEqual(S.ansichtBefehl("dreh es nach links", bau).actions, ["werkstatt_ansicht:links"]);
  assert.deepEqual(S.ansichtBefehl("von vorn", bau).actions, ["werkstatt_ansicht:vorne"]);
  assert.equal(S.ansichtBefehl("von oben", { start: Date.now() - 31 * 60000 }), null);
  assert.equal(S.ansichtBefehl("von oben", null), null);
  assert.equal(S.ansichtBefehl("wie ist das Wetter oben in Hamburg", bau), null);
});
