import test from "node:test";
import assert from "node:assert/strict";
import { planKonstruktion } from "./konstruktion.js";

test("Tragfläche accepts span and chord dimensions", () => {
 const p=planKonstruktion("Konstruiere eine Tragfläche mit 24 m Spannweite und 4 m Flügeltiefe");
 assert.match(p.titel,/Tragfläche/); assert.ok(p.kennzahlen.some(x=>x.wert==="24 m")); assert.ok(p.schritte.flatMap(x=>x.teile).some(x=>x.name.toLowerCase().includes("rippe")));
});
test("PV module has individually named solar cells and fasteners", () => {
 const p=planKonstruktion("Baue ein Solarmodul mit 1,2 m Breite und 1,8 m Höhe");
 assert.ok(p.kennzahlen.some(x=>x.label==="Zellen" && x.wert==="60"));
 assert.ok(p.schritte.flatMap(x=>x.teile).some(x=>x.name==="Solarzelle R1 C1"));
 assert.ok(p.schritte.flatMap(x=>x.teile).some(x=>x.name==="Rahmenschraube 4"));
});
test("Cordless screwdriver includes motor, gearbox, battery and named screws", () => {
 const p=planKonstruktion("Erstelle einen Akkuschrauber");
 const names=p.schritte.flatMap(x=>x.teile).map(x=>x.name);
 for (const n of ["Motor-Gehäuse","Getriebegehäuse","Akku-Pack","Gehäuseschraube 6"]) assert.ok(names.includes(n));
});
test("Unmatched prompts are not falsely classified", () => assert.equal(planKonstruktion("Erkläre mir Quantenphysik"),null));

test("Gable roof exposes measured roof parts and fasteners", () => {
 const p=planKonstruktion("Baue ein Satteldach mit 10 m Breite und 14 m Länge");
 assert.match(p.titel,/Satteldach/);
 assert.ok(p.kennzahlen.some(x=>x.label==="Breite" && x.wert==="10 m"));
 const names=p.schritte.flatMap(x=>x.teile).map(x=>x.name);
 assert.ok(names.includes("Firstbalken"));
 assert.ok(names.some(x=>x.startsWith("Dachsparren")));
 assert.ok(names.includes("Dachbefestigung 12"));
});
