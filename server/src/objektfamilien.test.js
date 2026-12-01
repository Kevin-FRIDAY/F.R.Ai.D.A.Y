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

test("Wortteile und Alltagsfragen lösen keinen Bau aus", () => {
 for (const satz of ["Ich habe nachgedacht, was machen wir heute?","Ich hab's mir gedacht","Wie wird das Wetter in Dachau?","Spiel Musik mit Klavierflügel","Wie geht es den Obdachlosen?"]) {
  assert.equal(planKonstruktion(satz), null, satz);
 }
});
test("Sprachbefehle brauchen ein Bau-Verb", () => {
 for (const satz of ["Was kostet eine Photovoltaikanlage?","Wo ist mein Akkuschrauber?","Ist das Dach dicht?","Wann geht mein Flugplan los, Turbine?"]) {
  assert.equal(planKonstruktion(satz, { streng: true }), null, satz);
 }
 assert.match(planKonstruktion("Friday, bau mir ein Satteldach", { streng: true }).titel, /Satteldach/);
 assert.match(planKonstruktion("Konstruiere einen Akkuschrauber", { streng: true }).titel, /Bohrschrauber/);
 assert.match(planKonstruktion("Baue mir eine Turbine", { streng: true }).titel, /turbine/i);
});

test("v1.207: Satteldach steht als A (Sparren steigen zum First an, nicht als V)", () => {
 const p=planKonstruktion("Baue ein Satteldach mit 10 m Breite");
 const teile=p.schritte.flatMap(x=>x.teile);
 const links=teile.find(x=>x.name==="Dachsparren 1 links"), rechts=teile.find(x=>x.name==="Dachsparren 1 rechts");
 // three.js: lokale z-Achse nach Drehung um x = (0, -sin θ, cos θ). Zum First (z→0) muss y steigen.
 const steigt=(t,s)=>{const th=t.drehung[0]*Math.PI/180; return -Math.sin(th)*(-s) > 0;};
 assert.ok(steigt(links,-1)); assert.ok(steigt(rechts,1));
 assert.ok(teile.some(x=>x.name.startsWith("Ziegelreihe")) && teile.some(x=>x.name.startsWith("Firstziegel")));
});
test("v1.207: Tragfläche hat echtes Profil, Klappen und Querruder", () => {
 const p=planKonstruktion("Konstruiere eine Tragfläche mit 12 m Spannweite");
 const teile=p.schritte.flatMap(x=>x.teile);
 const haut=teile.find(x=>x.name==="Beplankung links");
 assert.equal(haut.form,"profil"); assert.ok(haut.punkte2d.length>30);
 for (const n of ["Landeklappe links","Querruder rechts","Winglet links","Positionslicht rechts"]) assert.ok(teile.some(x=>x.name===n), n);
 assert.ok(p.kennzahlen.some(x=>x.wert==="NACA 2412"));
});
test("v1.207: Werkstoff-Farben sind nur bekannte Namen", () => {
 const bekannt=new Set(["cyan","weiss","rot","orange","gelb","gruen","blau","lila","grau","schwarz","glas","chrom","braun","hellorange","alu","titan","kupfer","gummi","solar","ziegel","holz"]);
 for (const s of ["Baue mir eine Turbine","Konstruiere eine Tragfläche","Baue ein Solarmodul","Baue ein Satteldach","Konstruiere einen Akkuschrauber"]) {
  for (const t of planKonstruktion(s).schritte.flatMap(x=>x.teile)) assert.ok(bekannt.has(t.farbe), `${s}: ${t.name} ${t.farbe}`);
 }
});


test("Motorrad erhält Rahmen, Räder, Kette, Motor und Verkleidung", () => {
 const p=planKonstruktion("Baue ein Motorrad mit 1,42 m Radstand");
 const names=p.schritte.flatMap(x=>x.teile).map(x=>x.name);
 for(const n of ["Motorblock","Vorderrad Reifen","Hinterrad Reifen","Antriebskette oben","Kraftstofftank","Scheinwerfer"]) assert.ok(names.includes(n),n);
});
test("Zug hat Lokomotive, Drehgestelle und einzelne Personenwagen", () => {
 const p=planKonstruktion("Baue einen Zug mit 4 Wagen");
 const names=p.schritte.flatMap(x=>x.teile).map(x=>x.name);
 assert.ok(p.kennzahlen.some(x=>x.label==="Personenwagen"&&x.wert==="4"));
 assert.ok(names.includes("Lokomotiv-Stirnform"));
 assert.ok(names.includes("Personenwagen 4"));
 assert.ok(names.some(x=>x.startsWith("Wagenrad")));
});
test("Humanoider Roboter enthält Gelenke, Glieder und Sensoren", () => {
 const p=planKonstruktion("Konstruiere einen humanoiden Roboter mit 1,8 m Höhe");
 const names=p.schritte.flatMap(x=>x.teile).map(x=>x.name);
 for(const n of ["Kopf","Schultergelenk links","Ellbogengelenk rechts","Kniegelenk links","Optischer Sensor L"]) assert.ok(names.includes(n),n);
});
test("Traggelenk wird als benannte Einzelbaugruppe modelliert", () => {
 const p=planKonstruktion("Baue ein Traggelenk mit 55 mm Durchmesser");
 const names=p.schritte.flatMap(x=>x.teile).map(x=>x.name);
 for(const n of ["Kugelzapfen","Pfannenkörper","Staubschutzmanschette","Sicherungsmutter"]) assert.ok(names.includes(n),n);
});
test("Reihenmotor hat Zylinder, Kolben, Pleuel und Kurbelwelle", () => {
 const p=planKonstruktion("Baue einen 4 Zylinder Reihenmotor");
 const names=p.schritte.flatMap(x=>x.teile).map(x=>x.name);
 for(const n of ["Motorblock","Zylinderlaufbuchse 4","Kolben 4","Pleuel 4","Kurbelwelle"]) assert.ok(names.includes(n),n);
});

test("Zug und Roboter nur bei echten Bauaufträgen, nicht in Alltagssätzen", () => {
 for (const s of ["plane eine Route mit dem Zug nach Hamburg","erstelle eine Erinnerung für den Zug um 8","plane meine Fahrt mit dem Zug nach Berlin","erstelle eine Aufgabe: Roboter-Staubsauger reinigen","erstelle eine Erinnerung für das Android-Update","plane eine Fahrt mit der Eisenbahn"])
  assert.equal(planKonstruktion(s, { streng: true }), null, s);
 for (const [s, typ] of [["baue mir einen Zug","Zug"],["erstelle einen Zug mit 3 Wagen","Zug"],["bau eine Lokomotive","Zug"],["baue mir einen Roboter","Roboter"],["konstruiere einen humanoiden Roboter","Roboter"],["entwirf einen Android","Roboter"]])
  assert.match(planKonstruktion(s, { streng: true })?.titel || "", new RegExp(typ, "i"), s);
});
