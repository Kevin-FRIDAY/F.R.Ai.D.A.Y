import { planObjektfamilie } from "./objektfamilien.js";
import { planBauwerk } from "./bauwerke.js";
import { ausbauWerkstatt } from "./geobau.js";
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
    fazit:`Fertig, Chef: Die Axialturbine steht, ${count} Einzelteile.`,
    konstruktion:{typ:"turbine",parameter:{durchmesser:D,laenge:L,verdichterstufen:4,turbinenstufen:2},einzelteile:count,einheiten:"m"}
  };
}

// v15.9.0 – Kevin: „Windkraftpark mit drei Windkraftanlagen“ endete mit „Der Bauplan war leer.“ (Claude schickte
// keine Bauteile, und es gab keine Vorlage). Jetzt baut Friday Windkraftanlagen und Windparks selbst:
// Fundament (an Land) oder Monopile (offshore), konischer Stahlturm, Gondel, Nabe, drei Rotorblätter, Parkverkabelung.
const ZAHLWORT = { ein: 1, eine: 1, einen: 1, einer: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, fuenf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, zwölf: 12, zwoelf: 12 };
const WIND_WORT = /(?<![a-zäöüß])(windkraft\w*|windr(?:a|ä|ae)d\w*|windpark\w*|windturbine\w*|windenergie\w*|windfarm\w*|offshore-?park)(?![a-zäöüß])/;
function anzahlWindraeder(t) {
  const m = t.match(/(\d{1,2}|ein|eine|einen|einer|zwei|drei|vier|fünf|fuenf|sechs|sieben|acht|neun|zehn|elf|zwölf|zwoelf)\s+(?:[a-zäöüß-]+\s+)?(windkraftanlage\w*|windr(?:a|ä|ae)d\w*|anlage\w*|turbine\w*|windturbine\w*|windenergieanlage\w*)/);
  if (m) return Math.max(1, Math.min(12, /^\d/.test(m[1]) ? Number(m[1]) : ZAHLWORT[m[1]]));
  return /windpark|windkraftpark|windenergiepark|windfarm|offshore-?park/.test(t) ? 3 : 1;
}
const masz = (t, wort, def, min, max) => {
  const m = t.match(new RegExp("(\\d+(?:[.,]\\d+)?)\\s*m(?:eter)?\\s*(?:" + wort + ")")) || t.match(new RegExp("(?:" + wort + ")\\D{0,12}(\\d+(?:[.,]\\d+)?)\\s*m(?![a-zäöüß])"));
  return Math.max(min, Math.min(max, m ? Number(m[1].replace(",", ".")) : def));
};
function windpark(text) {
  const t = text.toLowerCase();
  const n = anzahlWindraeder(t);
  const offshore = /offshore|nordsee|ostsee|auf see|im meer|auf dem meer/.test(t);
  const D = masz(t, "rotor\\w*|durchmesser", offshore ? 200 : 150, 40, 260);
  const R = D / 2;
  // Nabenhöhe: Standard 0,8·D + 35 m; Blattspitze muss mindestens 30 m über Grund/Wasser bleiben.
  let H = masz(t, "naben\\w*|turm\\w*|höhe|hoehe", offshore ? Math.round(R + 35) : Math.round(0.8 * D + 35), 40, 220);
  const angehoben = H - R < 30;
  if (angehoben) H = Math.ceil(R + 30);
  const dU = Math.max(3, Math.min(offshore ? 9 : 6.5, H / 26)), dO = Math.max(2.2, dU * 0.55);
  const abstand = Math.round(3 * D); // Querabstand in der Reihe ≈ 3 Rotordurchmesser (übliche Untergrenze quer zum Wind)
  const zs = Array.from({ length: n }, (_, i) => round((i - (n - 1) / 2) * abstand));
  const gL = Math.max(10, D * 0.1), gB = gL * 0.36, gH = gB * 1.05; // Gondel
  const hubX = gL * 0.62, nR = Math.max(2, D * 0.022);
  const fund = [], turm = [], gondel = [], rotor = [], netz = [];
  zs.forEach((z, i) => {
    const nr = n > 1 ? ` ${i + 1}` : "";
    if (offshore) {
      fund.push(cyl(`Monopile${nr}`, [0, -12, z], dU / 2, 34, "grau", { achse: "y" }));
      fund.push(cyl(`Übergangsstück${nr}`, [0, 9, z], dU / 2 + 0.3, 8, "gelb", { achse: "y" }));
      fund.push(box(`Arbeitsplattform${nr}`, [0, 13.2, z], [dU + 6, 0.5, dU + 6], "gelb"));
      fund.push(box(`Bootsanleger${nr}`, [dU / 2 + 1.2, 3, z], [0.6, 14, 2.4], "gelb"));
    } else {
      fund.push(cyl(`Fundament${nr}`, [0, -1.5, z], Math.max(10, D * 0.09), 3, "grau", { achse: "y", radius2: Math.max(10, D * 0.09) - 1 }));
      fund.push(cyl(`Fundamentsockel${nr}`, [0, 0.6, z], dU / 2 + 1.2, 1.2, "grau", { achse: "y" }));
      fund.push(box(`Kranstellfläche${nr}`, [D * 0.32, -0.05, z], [D * 0.28, 0.1, 22], "grau"));
    }
    const y0 = offshore ? 13.5 : 1.2;
    const seg = 3, hs = (H - y0) / seg;
    for (let k = 0; k < seg; k++) {
      const r1 = dU / 2 - (dU - dO) / 2 * (k / seg), r2 = dU / 2 - (dU - dO) / 2 * ((k + 1) / seg);
      turm.push(cyl(`Turmsegment ${k + 1}${nr}`, [0, y0 + hs * (k + 0.5), z], r1, hs, "weiss", { achse: "y", radius2: r2 }));
      if (k > 0) turm.push(cyl(`Flansch ${k}${nr}`, [0, y0 + hs * k, z], r1 + 0.08, 0.25, "grau", { achse: "y" }));
    }
    turm.push(box(`Turmtür${nr}`, [dU / 2 - 0.1, y0 + 1.6, z], [0.3, 2.3, 1.1], "grau"));
    gondel.push(box(`Maschinenhaus${nr}`, [-gL * 0.12, H + gH * 0.42, z], [gL, gH, gB], "weiss"));
    gondel.push(cyl(`Azimutlager${nr}`, [0, H + 0.2, z], dO / 2 + 0.25, 0.6, "chrom", { achse: "y" }));
    gondel.push(cyl(`Generator${nr}`, [gL * 0.34, H + gH * 0.42, z], gB * 0.46, gL * 0.18, "grau", { achse: "x" }));
    gondel.push(box(`Kühler${nr}`, [-gL * 0.6, H + gH * 0.95, z], [gL * 0.12, gH * 0.25, gB * 0.7], "grau"));
    gondel.push(cyl(`Windmesser${nr}`, [-gL * 0.5, H + gH + 1.2, z], 0.12, 2.2, "chrom", { achse: "y" }));
    gondel.push(kugelTeil(`Flugbefeuerung${nr}`, [-gL * 0.4, H + gH + 0.3, z], 0.5, "rot"));
    const hy = H + gH * 0.42;
    rotor.push(cyl(`Nabe${nr}`, [hubX, hy, z], nR, gL * 0.16, "weiss", { achse: "x" }));
    rotor.push(cyl(`Spinner${nr}`, [hubX + gL * 0.16, hy, z], nR, nR * 1.3, "weiss", { achse: "x", radius2: 0.2, drehung: [0, 0, -90] }));
    for (let b = 0; b < 3; b++) {
      const a = b * 120 + i * 17; // jede Anlage steht etwas anders, wie im echten Park
      const rad = a * Math.PI / 180;
      const tief = Math.max(2.2, D * 0.032); // größte Blatttiefe
      const stuecke = [[nR, R * 0.35, tief, tief * 0.45], [R * 0.35, R * 0.75, tief * 0.7, tief * 0.3], [R * 0.75, R, tief * 0.38, tief * 0.18]];
      stuecke.forEach(([ri, ra, c, d], j) => {
        const rm = (ri + ra) / 2;
        rotor.push(box(`Rotorblatt ${b + 1}${j ? ` (${["", "Mitte", "Spitze"][j]})` : ""}${nr}`, [hubX + 0.4, hy + Math.cos(rad) * rm, z + Math.sin(rad) * rm], [d, ra - ri, c], j === 2 ? "rot" : "weiss", { drehung: [round(a), 0, 0] }));
      });
    }
    if (i > 0) netz.push(pipe(`Parkkabel ${i}–${i + 1}`, [[0, offshore ? -2 : -0.6, zs[i - 1]], [0, offshore ? -2 : -0.6, z]], 0.6, "kupfer"));
  });
  const uwZ = zs[zs.length - 1] + abstand * 0.6;
  if (offshore) {
    netz.push(box("Umspannplattform", [0, 22, uwZ], [30, 14, 24], "gelb"));
    netz.push(cyl("Plattform-Jacket", [0, 3, uwZ], 8, 24, "grau", { achse: "y", radius2: 6 }));
  } else {
    netz.push(box("Umspannwerk", [0, 3, uwZ], [24, 6, 16], "grau"));
    netz.push(box("Transformator", [0, 7.5, uwZ], [6, 3, 5], "gruen"));
  }
  netz.push(pipe("Anschlusskabel zum Umspannwerk", [[0, offshore ? -2 : -0.6, zs[zs.length - 1]], [0, offshore ? -2 : -0.6, uwZ]], 0.8, "kupfer"));

  // Rechenweg: Leistung P = ½·ρ·A·cp·v³ bei Nennwind 11,5 m/s, cp 0,45; Ertrag über Kapazitätsfaktor.
  const A = Math.PI * R * R, vN = 11.5, cp = 0.45;
  const P = Math.min(offshore ? 22 : 8, 0.5 * 1.225 * A * cp * vN ** 3 / 1e6);
  const Pr = Math.round(P * 10) / 10, kf = offshore ? 0.45 : 0.3;
  const ertrag = P * n * 8760 * kf; // MWh/Jahr
  const de = (v, d = 0) => Number(v).toLocaleString("de-DE", { maximumFractionDigits: d });
  const steps = [
    { status: offshore ? "Gründung" : "Fundamente", sagen: offshore ? `Zuerst ${n > 1 ? `${n} Monopiles` : "der Monopile"}: Stahlrohre mit ${de(dU, 1)} Metern Durchmesser, tief in den Meeresboden gerammt, darauf das gelbe Übergangsstück.` : `Zuerst ${n > 1 ? `die ${n} Fundamente` : "das Fundament"}: runde Stahlbetonplatten mit ${de(Math.max(20, D * 0.18))} Metern Durchmesser, daneben die Kranstellflächen.`, teile: fund },
    { status: "Türme", sagen: `Dann die Stahltürme aus drei Segmenten, unten ${de(dU, 1)} und oben ${de(dO, 1)} Meter dick, Nabenhöhe ${de(H)} Meter.`, teile: turm },
    { status: "Gondeln", sagen: `Oben sitzt das Maschinenhaus mit Generator, Kühler, Windmesser und roter Flugbefeuerung, ${de(gL)} Meter lang.`, teile: gondel },
    { status: "Rotoren", sagen: `Jetzt die Rotoren: drei Blätter mit ${de(D)} Metern Durchmesser, die Spitzen rot markiert. Die überstrichene Fläche ist ${de(A)} Quadratmeter groß.`, teile: rotor },
    { status: "Netzanschluss", sagen: n > 1 ? `Zum Schluss die Parkverkabelung ${offshore ? "zur Umspannplattform" : "zum Umspannwerk"}. Die Anlagen stehen ${de(abstand)} Meter auseinander, das sind drei Rotordurchmesser.` : `Zum Schluss das Kabel ${offshore ? "zur Umspannplattform" : "zum Umspannwerk"}.`, teile: netz },
  ];
  const count = steps.reduce((s, x) => s + x.teile.length, 0);
  const titel = n > 1 ? `${offshore ? "Offshore-" : ""}Windpark mit ${n} Windkraftanlagen` : `${offshore ? "Offshore-" : ""}Windkraftanlage`;
  return {
    titel,
    einleitung: `Sehr gern, Chef. Ich baue ${n > 1 ? `einen ${offshore ? "Offshore-" : ""}Windpark mit ${n} Anlagen` : `eine ${offshore ? "Offshore-" : ""}Windkraftanlage`}, ${de(D)} Meter Rotor, ${de(H)} Meter Nabenhöhe.`,
    steckbrief: { typ: `Energie · ${offshore ? "Offshore" : "Onshore"}-Windkraft, Dreiblatt-Rotor`, baujahr: "–", preis: "–", kurz: `Fridays eigenes Modell mit typischen Maßen heutiger Anlagen. Leistung gerechnet mit P = ½·ρ·A·cp·v³ (ρ 1,225 kg/m³, cp 0,45, Nennwind 11,5 m/s).${angehoben ? " Nabenhöhe angehoben, damit die Blattspitze 30 m Abstand zum Boden hält." : ""}` },
    kennzahlen: [
      { label: "Anlagen", wert: String(n) },
      { label: "Rotordurchmesser", wert: `${de(D)} m` },
      { label: "Nabenhöhe", wert: `${de(H)} m` },
      { label: "Gesamthöhe", wert: `${de(H + R)} m` },
      { label: "Nennleistung je Anlage", wert: `${de(Pr, 1)} MW` },
      ...(n > 1 ? [{ label: "Parkleistung", wert: `${de(Pr * n, 1)} MW` }] : []),
      { label: "Jahresertrag", wert: `ca. ${de(ertrag / 1000, 1)} GWh (Auslastung ${de(kf * 100)} %)` },
      { label: "Haushalte", wert: `ca. ${de(Math.round(ertrag * 1000 / 3500 / 100) * 100)} (3.500 kWh/Jahr)` },
      ...(n > 1 ? [{ label: "Anlagenabstand", wert: `${de(abstand)} m (3 × Rotor)` }] : []),
      { label: "Einzelteile", wert: String(count) },
    ],
    schritte: steps,
    fazit: `Fertig, Chef: ${titel}, ${count} Einzelteile, zusammen etwa ${de(Pr * n, 1)} Megawatt.`,
    konstruktion: { typ: "windpark", parameter: { anlagen: n, rotordurchmesser: D, nabenhoehe: H, offshore }, einzelteile: count, einheiten: "m" },
  };
}
const kugelTeil = (name, pos, radius, farbe) => part(name, "kugel", pos, farbe, { radius: round(radius) });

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
  if (WIND_WORT.test(text.toLowerCase())) return windpark(text); // v15.9.0 Windkraftanlagen/Windparks
  const bauwerk=planBauwerk(text); // v7.3.0 Brücken + Metallpresse
  if (bauwerk) return ausbauWerkstatt(bauwerk); // v10.5.0 echter Fahrbahn-Ausbau wie auf der Karte
  const familie=planObjektfamilie(text);
  if (familie) return familie;
  const t=text.toLowerCase();
  if (/(?<![a-zäöüß])(turbine|turbinen|gasturbine|dampfturbine|axialturbine)(?![a-zäöüß])/.test(t) && istBauAuftrag(t)) return turbine(text);
  return null;
}
