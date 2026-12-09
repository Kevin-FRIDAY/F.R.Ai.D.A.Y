// v5.4.0: Speicher-Pflege – Sprachbefehle und der neue CSV-Leser.
import test from "node:test";
import assert from "node:assert/strict";
import { quickCommand } from "./speicher.js";
import { csv } from "./lageplus.js";

test("Sprachbefehle für Aufräumen und Speicher-Bericht werden erkannt", () => {
  for (const s of ["Friday, räum auf", "räum bitte auf", "Friday räum dich auf", "Speicher aufräumen", "mach Platz", "gib Speicher frei", "optimiere deinen Speicher", "mach dich schneller", "Leistung hochfahren",
    "Friday, wie viel Speicher brauchst du?", "wieviel Arbeitsspeicher verbrauchst du gerade", "Speicherverbrauch", "wie groß bist du"]) {
    const r = quickCommand(s);
    assert.ok(r && typeof r.then === "function", `nicht erkannt: ${s}`);
    r.catch(() => {});
  }
  for (const s of ["räum das Zimmer auf", "wie viel Speicher hat das iPhone", "speichere dass ich Milch brauche", "Friday", ""]) {
    assert.equal(quickCommand(s), null, `fälschlich erkannt: ${s}`);
  }
});

test("CSV-Leser: Anführungszeichen, Kommas, Zeilenumbrüche, nur gewünschte Spalten", () => {
  const t = 'a,b,c\r\n1,"x, ""y""",3\r\n4,,6\n\n7,8,\n"q\nz",9,10';
  assert.deepEqual(csv(t), [{ a: "1", b: 'x, "y"', c: "3" }, { a: "4", b: "", c: "6" }, { a: "7", b: "8", c: "" }, { a: "q\nz", b: "9", c: "10" }]);
  assert.deepEqual(csv(t, ["c"]), [{ c: "3" }, { c: "6" }, { c: "" }, { c: "10" }]);
});
