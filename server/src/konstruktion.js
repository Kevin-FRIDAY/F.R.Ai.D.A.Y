import { planObjektfamilie } from "./objektfamilien.js";
import { planBauwerk } from "./bauwerke.js";
// Parametrische, lokale Konstruktionsvorlagen für wiederholbare Maschinenbau-Baugruppen.
// Koordinaten: Meter; Turbinenachse X; Y ist oben. Keine externen Modelle oder API-Schlüssel nötig.
const round = (n) => Math.round(n * 1000) / 1000;
const part = (name, form, pos, farbe, extra = {}) => ({ name, form, pos: pos.map(round), farbe, ...extra });
const box = (name, pos, groesse, farbe = "grau", extra = {}) => part(name, "box", pos, farbe, { groesse: groesse.map(round), ...extra });
const cyl = (name, pos, radius, hoehe, farbe = "chrom", extra = {}) => part(name, "zylinder", pos, farbe, { radius: round(radius), hoehe: round(hoehe), achse: "x", ...extra });
const pipe = (name, punkte, dicke, farbe = "chrom") => part(name, "rohr", [0,0,0], farbe, { punkte: punkte.map(p => p.map(round)), dicke: round(dicke) });
const ring = (name, x, r, farbe = "chrom", dicke = 0.045, count = 48) => {
  const pts = Array.from({length: count + 1}, (_, i) => {
    const a = i / count * Math.PI * 2;
    return [x, Math.cos(a) * r, Math.sin(a) * r];
  });
  return pipe(name, pts, dicke, farbe);
};
// v1.207.0: Schaufeln mit Anstellwinkel (pitch, Grad) – dünn und schräg wie echte Schaufeln.
const vaneSet = (name, x, inner, outer, count, color, chord, offset = 0, pitch = 0, dicke = 0.035) => {
  const out = [];
  for (let i = 0; i < count; i++) {
    const a = i / count * Math.PI * 2 + offset;
    const r = (inner + outer) / 2;
    out.push(box(`${name} ${i + 1}`, [x, Math.cos(a) * r, Math.sin(a) * r], [dicke, outer - inner, chord], color, { drehung: [round(a * 180 / Math.PI), pitch, 0] }));
  }
  return out;
};
const boltRing = (name, x, r, count = 12) => Array.from({length: count}, (_, i) => {
  const a = i / count * Math.PI * 2;
  return cyl(`${name} ${i + 1}`, [x, Math.cos(a) * r, Math.sin(a) * r], 0.035, 0.09, "chrom");
});

function turbine(text) {
  const lower = text.toLowerCase();
  const diameterMatch = lower.match(/(\d+(?:[.,]\d+)?)\s*m\s*(?:durchmesser|ø|durchm)/);
  const lengthMatch = lower.match(/(\d+(?:[.,]\d+)?)\s*m\s*(?:lang|länge|laenge)/);
  const D = Math.max(0.8, Math.min(8, diameterMatch ? Number(diameterMatch[1].replace(",", ".")) : 2.4));
  const L = Math.max(2, Math.min(18, lengthMatch ? Number(lengthMatch[1].replace(",", ".")) : 7.2));
  const R = D / 2, inner = R * 0.76;
  const steps = [];
  const add = (status, sagen, teile) => steps.push({ status, sagen, teile });
  let a = [];
  // Fundament und tragende Struktur
  a.push(box("Grundrahmen links", [-L*.12, -R-0.42, -D*.32], [L*.78, .22, .18], "grau"));
  a.push(box("Grundrahmen rechts", [-L*.12, -R-0.42, D*.32], [L*.78, .22, .18], "grau"));
  for (const x of [-L*.38, L*.12, L*.38]) a.push(box("Querträger", [x, -R-0.42, 0], [.2,.22,D*.78], "chrom"));
  for (const x of [-L*.38, L*.12, L*.38]) {
    a.push(box("Auflager links", [x, -R-.16, -D*.34], [.42,.55,.42], "chrom"));
    a.push(box("Auflager rechts", [x, -R-.16, D*.34], [.42,.55,.42], "chrom"));
    a.push(box("Fußplatte", [x, -R-.44, 0], [.62,.08,D*.92], "chrom"));
  }
  add("Fundament & Rahmen", "Zuerst entsteht der Maschinenrahmen mit sechs Auflagerpunkten. Die Abmessungen sind parametrisch und können später angepasst werden.", a);

  // Gehäuse / Einlass
  a = [];
  // Gehäuse transparent (Glas), damit Schaufeln, Welle und Brennkammer sichtbar bleiben.
  a.push(cyl("Einlasskonus", [-L*.42,0,0], R*.72, L*.18, "alu", { radius2:R }));
  a.push(cyl("Einlass-Spinner", [-L*.44,0,0], R*.2, L*.1, "titan", { radius2:0.01 }));
  a.push(cyl("Verdichtergehäuse (transparent)", [-L*.19,0,0], R, L*.34, "glas"));
  a.push(cyl("Brennkammergehäuse (transparent)", [L*.12,0,0], R, L*.26, "glas"));
  a.push(cyl("Turbinengehäuse (transparent)", [L*.34,0,0], R, L*.25, "glas", { radius2:R*.83 }));
  a.push(ring("Einlassflansch", -L*.42, R*.96, "chrom"));
  a.push(ring("Verdichter-Flansch vorn", -L*.36, R, "chrom"));
  a.push(ring("Gehäuse-Trennflansch", L*.02, R, "chrom"));
  a.push(ring("Turbinen-Flansch", L*.27, R, "chrom"));
  a.push(ring("Austrittsflansch", L*.46, R*.83, "chrom"));
  a.push(cyl("Austrittsdiffusor", [L*.45,0,0], R*.48, L*.12, "chrom", { radius2:R*.72 }));
  a.push(...boltRing("Flanschschraube vorn", -L*.42, R*.98, 12));
  a.push(...boltRing("Flanschschraube hinten", L*.27, R*.98, 12));
  add("Gehäuse & Strömungskanal", "Das mehrteilige Gehäuse führt die Luft vom Einlass durch Verdichter und Brennkammer bis zum Turbinenaustritt. Flansche und Schraubpunkte bilden die Montageebenen.", a);

  // Welle & Lager
  a = [];
  a.push(cyl("Hauptwelle", [0,0,0], R*.13, L*.94, "chrom"));
  for (const x of [-L*.34, -L*.04, L*.24, L*.43]) {
    a.push(cyl("Wellenlager", [x,0,0], R*.28, .34, "chrom"));
    a.push(ring("Lagerdeckel", x, R*.29, "orange", .035));
  }
  a.push(cyl("Kupplungsnabe", [L*.49,0,0], R*.22, .42, "chrom"));
  a.push(ring("Wellendichtring", -L*.4, R*.17, "orange", .035));
  add("Welle & Lagerung", "Die zentrale Welle verbindet die rotierenden Baugruppen. Mehrere Lagerstellen halten sie fluchtend und nehmen radiale Kräfte auf. Die genaue Lagerauslegung bleibt ein separater Ingenieurnachweis.", a);

  // Verdichterstufen
  a = [];
  for (let stage = 0; stage < 4; stage++) {
    const x = -L*.31 + stage * L*.105;
    const r = R * (0.56 + stage*.035);
    a.push(ring(`Verdichter-Statorring ${stage+1}`, x, r, "chrom", .035));
    a.push(...vaneSet(`Verdichter-Leitschaufel S${stage+1}`, x, R*.16, r*.92, 20, "blau", .12, stage*.12, -28));
    a.push(...vaneSet(`Verdichter-Rotorblatt R${stage+1}`, x + L*.045, R*.15, r*.88, 18, "titan", .16, stage*.18, 38));
    a.push(cyl(`Verdichter-Radnabe ${stage+1}`, [x+L*.045,0,0], R*.18, .16, "orange"));
  }
  add("Mehrstufiger Verdichter", "Vier Verdichterstufen aus Rotorblättern, Leitschaufeln und Naben verdichten die einströmende Luft. Die Schaufeln sind als einzelne Bauteile modelliert und sichtbar voneinander getrennt.", a);

  // Brennkammer / Einspritzung
  a = [];
  a.push(cyl("Flammrohr", [L*.105,0,0], R*.61, L*.22, "kupfer"));
  a.push(cyl("Brennkammer-Innenliner", [L*.105,0,0], R*.52, L*.2, "chrom"));
  for (let i=0;i<8;i++) {
    const angle=i*Math.PI/4;
    a.push(cyl(`Brennstoffdüse ${i+1}`, [L*.105, Math.cos(angle)*R*.73, Math.sin(angle)*R*.73], .07, .42, "gelb", { achse:"y" }));
    a.push(pipe(`Zuleitung ${i+1}`, [[L*.02,Math.cos(angle)*R*.93,Math.sin(angle)*R*.93],[L*.105,Math.cos(angle)*R*.82,Math.sin(angle)*R*.82],[L*.18,Math.cos(angle)*R*.73,Math.sin(angle)*R*.73]], .035, "orange"));
  }
  add("Brennkammer & Einspritzung", "Im mittleren Abschnitt liegen Flammrohr, Innenliner und acht Brennstoffdüsen. Die Leitungen sind als eigene Rohrgeometrien ausgeführt.", a);

  // Turbinenstufen / Abgas
  a = [];
  for (let stage=0; stage<2; stage++) {
    const x=L*.25+stage*L*.085, r=R*(.9-stage*.12);
    a.push(ring(`Turbinen-Statorring ${stage+1}`,x,r,"chrom",.04));
    a.push(...vaneSet(`Turbinen-Leitschaufel ${stage+1}`,x,R*.2,r*.92,22,"orange",.22,stage*.1,32,.04));
    a.push(...vaneSet(`Turbinen-Rotorschaufel ${stage+1}`,x+L*.04,R*.18,r*.88,24,"titan",.25,stage*.16,-42,.04));
    a.push(cyl(`Turbinen-Rad ${stage+1}`,[x+L*.04,0,0],R*.2,.2,"chrom"));
  }
  a.push(cyl("Abgasstutzen",[L*.46,0,0],R*.48,L*.14,"chrom",{radius2:R*.34}));
  a.push(ring("Abgas-Endring",L*.5,R*.34,"chrom"));
  add("Turbinenstufen & Abgas", "Zwei Turbinenstufen entnehmen der heißen Strömung Energie und treiben die Welle an. Dahinter verengt der Abgasstutzen den Austrittsquerschnitt.", a);

  // Außenbaugruppen / Zubehör
  a = [];
  for (let i=0;i<6;i++) {
    const x=-L*.3+i*L*.12;
    a.push(box(`Gehäuse-Segmentstütze ${i+1}`,[x,-R*.72,0],[.12,.34,D*.92],"grau"));
  }
  for (let i=0;i<4;i++) {
    const z=(i-1.5)*D*.18;
    a.push(box(`Inspektionsdeckel ${i+1}`,[L*.05,R*.92,z],[.5,.08,.42],"chrom"));
    a.push(cyl(`Temperatursensor ${i+1}`,[L*.34,R*.82,z],.045,.24,"gelb",{achse:"y"}));
  }
  a.push(box("Steuergeräte-Konsole",[L*.12,R+.22,0],[.8,.35,.72],"orange"));
  a.push(box("Schutzabdeckung Steuerung",[L*.12,R+.43,0],[.72,.08,.62],"grau"));
  a.push(...boltRing("Gehäusebolzen",L*.02,R*1.01,16));
  add("Anbauteile & Sensorik", "Zum Abschluss kommen Gehäuseabstützungen, Inspektionsdeckel, Sensoren und die Steuergeräte-Konsole hinzu. Die Baugruppen bleiben einzeln auswählbar.", a);

  const count=steps.reduce((n,s)=>n+s.teile.length,0);
  return {
    titel: "Axialturbine – parametrisches Konstruktionsmodell",
    einleitung: "Ich erstelle eine mehrstufige Axialturbine als Baugruppenmodell mit Rahmen, Gehäuse, Welle, Verdichter, Brennkammer und Turbinenstufen.",
    steckbrief: { typ:"Maschinenbau · Axialturbine (schematisches Konzeptmodell)", baujahr:"–", preis:"–", kurz:"Parametrisch aufgebautes Lehr- und Konzeptmodell, keine freigegebene Fertigungskonstruktion." },
    kennzahlen: [
      {label:"Gesamtlänge",wert:`${round(L)} m (Vorgabewert/Standard)`},
      {label:"Außendurchmesser",wert:`${round(D)} m (Vorgabewert/Standard)`},
      {label:"Verdichterstufen",wert:"4"},
      {label:"Turbinenstufen",wert:"2"},
      {label:"Baugruppen",wert:"7"},
      {label:"Einzelteile",wert:String(count)}
    ],
    schritte:steps,
    fazit:`Die Axialturbine ist als Konzeptmodell mit ${count} Einzelteilen aufgebaut. Für reale Fertigung fehlen noch Werkstoff-, Temperatur-, Strömungs-, Festigkeits- und Toleranznachweise.`,
    konstruktion:{typ:"turbine",parameter:{durchmesser:D,laenge:L,verdichterstufen:4,turbinenstufen:2},einzelteile:count,einheiten:"m"}
  };
}

// Ein Bauauftrag braucht ein Bau-Verb als ganzes Wort ("bau mir", "konstruiere", "entwirf" …).
// "Flugplan", "Bauhaus" oder "Modelleisenbahn" zählen nicht.
const BAU_VERB = /(?<![a-zäöüß])(bau|baue|bauen|baust|erstell|erstelle|erstellen|konstruier|konstruiere|konstruieren|entwirf|entwerfe|entwerfen|modellier|modelliere|modellieren|zeichne|zeichnen|plane|planen)(?![a-zäöüß])/;
export function istBauAuftrag(wunsch) {
  return BAU_VERB.test(String(wunsch || "").toLowerCase());
}

// streng=true (Sprachbefehle): nur mit Bau-Verb. In der Werkstatt selbst reicht das Stichwort.
export function planKonstruktion(wunsch, { streng = false } = {}) {
  const text=String(wunsch||"").trim();
  if (streng && !istBauAuftrag(text)) return null;
  const bauwerk=planBauwerk(text); // v7.3.0 Brücken + Metallpresse
  if (bauwerk) return bauwerk;
  const familie=planObjektfamilie(text);
  if (familie) return familie;
  const t=text.toLowerCase();
  if (/(?<![a-zäöüß])(turbine|turbinen|gasturbine|dampfturbine|axialturbine)(?![a-zäöüß])/.test(t) && istBauAuftrag(t)) return turbine(text);
  return null;
}
