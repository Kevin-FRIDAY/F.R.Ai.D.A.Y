// Lokale, parametrische Konzeptmodelle weiterer Objektfamilien.
// Maße in Metern; bewusst als sichtbare Baugruppenmodelle, nicht als Fertigungsfreigabe.
// v1.207.0: deutlich detaillierter (echtes Flügelprofil, Ziegel/Sparren in Dachneigung,
// Solarzellen mit Busbars, Akkuschrauber mit Gehäusekontur) und mit Werkstoff-Farben
// (alu, titan, kupfer, gummi, solar, ziegel, holz), die die Werkstatt als echte Materialien zeigt.
const r3 = (n) => Math.round(n * 1000) / 1000;
const r4 = (n) => Math.round(n * 10000) / 10000;
const deg = (rad) => r3(rad * 180 / Math.PI);
const part = (name, form, pos, farbe, extra = {}) => ({ name, form, pos: pos.map(r4), farbe, ...extra });
const box = (name, pos, groesse, farbe = "grau", extra = {}) => part(name, "box", pos, farbe, { groesse: groesse.map(r4), ...extra });
const cyl = (name, pos, radius, hoehe, farbe = "chrom", achse = "y", extra = {}) => part(name, "zylinder", pos, farbe, { radius: r4(radius), hoehe: r4(hoehe), achse, ...extra });
const kugel = (name, pos, radius, farbe) => part(name, "kugel", pos, farbe, { radius: r4(radius) });
const pipe = (name, punkte, dicke, farbe = "chrom") => part(name, "rohr", [0, 0, 0], farbe, { punkte: punkte.map((p) => p.map(r4)), dicke: r4(dicke) });
// Seitenkontur [x, y], in z um "breite" ausgezogen (Lage nur über pos.z).
const profil = (name, punkte2d, z, breite, farbe, extra = {}) => part(name, "profil", [0, 0, z], farbe, { punkte2d: punkte2d.map(([x, y]) => [r4(x), r4(y)]), breite: r4(breite), ...extra });
// Draufsicht-Umriss [x, z], in y um "dicke" ausgezogen.
const flaeche = (name, punkte2d, pos, dicke, farbe, extra = {}) => part(name, "flaeche", pos, farbe, { punkte2d: punkte2d.map(([x, z]) => [r4(x), r4(z)]), dicke: r4(dicke), ...extra });

function read(text, re, fallback, min, max) { const m = text.toLowerCase().match(re); const raw = m ? (m[1] || m[2]) : null; const n = raw ? Number(raw.replace(",", ".")) : fallback; return Math.max(min, Math.min(max, Number.isFinite(n) ? n : fallback)); }

// Alle Maße eines Teils skalieren (für parametrische Gesamtlänge).
function skaliere(p, k) {
  const q = { ...p, pos: p.pos.map((v) => r4(v * k)) };
  for (const key of ["radius", "radius2", "hoehe", "breite", "dicke", "rundung"]) if (Number.isFinite(q[key])) q[key] = r4(q[key] * k);
  if (q.groesse) q.groesse = q.groesse.map((v) => r4(v * k));
  if (q.punkte2d) q.punkte2d = q.punkte2d.map((pt) => pt.map((v) => r4(v * k)));
  if (q.punkte) q.punkte = q.punkte.map((pt) => pt.map((v) => r4(v * k)));
  return q;
}

function result(titel, typ, schritte, kennzahlen, hinweis, einleitung) {
  const n = schritte.reduce((a, s) => a + s.teile.length, 0);
  return {
    titel,
    einleitung: einleitung || "Ich baue das Modell Schritt für Schritt aus einzeln benannten Bauteilen.",
    steckbrief: { typ, baujahr: "–", preis: "–", kurz: "Lokales parametrisches Konzeptmodell; keine geprüfte Fertigungskonstruktion." },
    kennzahlen: [...kennzahlen, { label: "Einzelteile", wert: String(n) }],
    schritte: schritte.filter((s) => s.teile.length),
    fazit: `Fertig, Chef: ${n} einzeln benannte Bauteile.`, // v7.10.0: ohne „nicht nachgewiesen“ – Kevin weiß, dass es ein Modell ist
    hinweis,
    konstruktion: { typ: "objektfamilie", einzelteile: n, einheiten: "m" }
  };
}

// ---------- Tragfläche: echtes NACA-2412-Profil ----------
const NACA = { m: 0.02, p: 0.4, t: 0.12 };
const dicke = (x) => 5 * NACA.t * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1015 * x ** 4);
const woelbung = (x) => (x < NACA.p ? NACA.m / NACA.p ** 2 * (2 * NACA.p * x - x * x) : NACA.m / (1 - NACA.p) ** 2 * (1 - 2 * NACA.p + 2 * NACA.p * x - x * x));
// Geschlossene Profilkontur zwischen Sehnenanteil von..bis (0 = Nase, 1 = Hinterkante).
function profilKontur(c, x0, von = 0, bis = 1, k = 1, n = 18) {
  const xs = Array.from({ length: n + 1 }, (_, i) => von + (bis - von) * (1 - Math.cos(Math.PI * i / n)) / 2);
  const oben = xs.map((x) => [x0 + x * c, (woelbung(x) + dicke(x) * k) * c]);
  const unten = xs.map((x) => [x0 + x * c, (woelbung(x) - dicke(x) * k) * c]).reverse();
  return von <= 0 ? [...oben, ...unten.slice(0, -1)] : [...oben, ...unten];
}

function wing(t) {
  const span = read(t, /(?:spannweite|breite)\s*(?:von\s*)?(\d+(?:[.,]\d+)?)|(\d+(?:[.,]\d+)?)\s*m?\s*(?:spannweite|breite)/, 18, 2, 80);
  const chord = read(t, /(?:flügeltiefe|fluegeltiefe|tiefe)\s*(?:von\s*)?(\d+(?:[.,]\d+)?)|(\d+(?:[.,]\d+)?)\s*m?\s*(?:flügeltiefe|fluegeltiefe)/, 3.2, 0.5, 12);
  const half = span / 2, c = chord, x0 = -c * 0.35;
  const seite = (s) => (s < 0 ? "links" : "rechts");
  const struktur = [], haut = [], ruder = [], systeme = [];

  struktur.push(box("Rumpfanschluss-Mittelkasten", [x0 + c * 0.45, woelbung(0.45) * c, 0], [c * 0.5, dicke(0.45) * c * 1.6, 0.36], "titan"));
  for (const s of [-1, 1]) {
    const zm = s * half / 2;
    // Holme im Profil: vorn bei 25 %, hinten bei 70 % der Flügeltiefe
    struktur.push(box(`Vorderholm ${seite(s)}`, [x0 + 0.25 * c, woelbung(0.25) * c, zm], [0.05, dicke(0.25) * c * 1.75, half], "titan"));
    struktur.push(box(`Hinterholm ${seite(s)}`, [x0 + 0.7 * c, woelbung(0.7) * c, zm], [0.04, dicke(0.7) * c * 1.7, half], "titan"));
    struktur.push(box(`Wurzelbeschlag ${seite(s)}`, [x0 + 0.25 * c, woelbung(0.25) * c, s * 0.24], [0.14, dicke(0.25) * c * 1.9, 0.1], "chrom"));
    const rippen = Math.max(6, Math.min(16, Math.round(half / 0.9)));
    for (let i = 0; i < rippen; i++) {
      const z = s * (0.2 + i * (half - 0.25) / (rippen - 1));
      struktur.push(profil(`Tragflächenrippe ${s < 0 ? "L" : "R"} ${i + 1}`, profilKontur(c * 0.985, x0 + c * 0.005, 0, 0.74, 0.93), z, 0.025, "alu"));
    }
    // Beplankung bis 74 % Tiefe; links Aluminium, rechts durchsichtig, damit Holme und Rippen sichtbar bleiben
    haut.push(profil(`Beplankung ${seite(s)}${s > 0 ? " (transparent)" : ""}`, profilKontur(c, x0, 0, 0.74), zm, half, s < 0 ? "alu" : "glas"));
    haut.push(profil(`Randbogen ${seite(s)}`, profilKontur(c, x0, 0, 0.98, 0.9), s * (half + 0.03), 0.06, "alu"));
    // Steuerflächen in der Hinterkante, dazwischen feste Hinterkantenstücke
    const abschnitte = [
      ["Hinterkante innen", 0.0, 0.08, "alu"], ["Landeklappe", 0.09, 0.5, "orange"], ["Hinterkante Mitte", 0.51, 0.55, "alu"],
      ["Querruder", 0.56, 0.93, "orange"], ["Hinterkante außen", 0.94, 1.0, "alu"]
    ];
    for (const [name, a, b, farbe] of abschnitte) {
      ruder.push(profil(`${name} ${seite(s)}`, profilKontur(c, x0, 0.755, 1, 0.98, 10), s * half * (a + b) / 2, half * (b - a), farbe));
    }
    for (let i = 0; i < 3; i++) {
      const z = s * half * (0.15 + i * 0.15);
      ruder.push(cyl(`Klappenschienen-Verkleidung ${seite(s)} ${i + 1}`, [x0 + 0.82 * c, (woelbung(0.8) - dicke(0.8)) * c - 0.05, z], 0.045, c * 0.42, "alu", "x", { radius2: 0.012 }));
    }
    for (let i = 0; i < 2; i++) ruder.push(cyl(`Querruder-Stellzylinder ${seite(s)} ${i + 1}`, [x0 + 0.72 * c, woelbung(0.72) * c, s * half * (0.65 + i * 0.18)], 0.025, c * 0.12, "chrom", "x"));
    // Systeme
    systeme.push(box(`Integraltank ${seite(s)}`, [x0 + 0.475 * c, woelbung(0.475) * c, s * half * 0.32], [0.43 * c, dicke(0.47) * c * 1.4, half * 0.5], "gelb"));
    systeme.push(cyl(`Tankdeckel ${seite(s)}`, [x0 + 0.45 * c, (woelbung(0.45) + dicke(0.45)) * c + 0.005, s * half * 0.45], 0.05, 0.012, "chrom"));
    const wl = c * 0.5;
    systeme.push(flaeche(`Winglet ${seite(s)}`, [[0, 0], [0.62 * c, 0], [0.6 * c, wl], [0.36 * c, wl]], [x0 + 0.18 * c, woelbung(0.5) * c, s * (half + 0.06)], 0.05, "orange", { drehung: [-90, 0, 0] }));
    systeme.push(kugel(`Positionslicht ${seite(s)}`, [x0 + 0.06 * c, woelbung(0.05) * c, s * (half + 0.07)], 0.045, s < 0 ? "rot" : "gruen"));
    systeme.push(pipe(`Hydraulikleitung ${seite(s)}`, [[x0 + 0.68 * c, woelbung(0.68) * c, s * 0.3], [x0 + 0.68 * c, woelbung(0.68) * c, s * half * 0.9]], 0.025, "kupfer"));
    systeme.push(pipe(`Kabelkanal ${seite(s)}`, [[x0 + 0.3 * c, woelbung(0.3) * c - 0.02, s * 0.3], [x0 + 0.3 * c, woelbung(0.3) * c - 0.02, s * (half - 0.1)]], 0.03, "gelb"));
  }
  const schritte = [
    { status: "Holme & Rippen", sagen: "Zuerst entsteht das Tragwerk: Mittelkasten, Vorder- und Hinterholm und die Rippen im echten NACA-2412-Profil.", teile: struktur },
    { status: "Beplankung", sagen: "Jetzt kommt die Beplankung. Die rechte Seite lasse ich durchsichtig, damit du Holme und Rippen weiter siehst.", teile: haut },
    { status: "Steuerflächen", sagen: "In der Hinterkante sitzen Landeklappen und Querruder, mit Klappenschienen und Stellzylindern.", teile: ruder },
    { status: "Tank & Systeme", sagen: "Zum Schluss Integraltanks, Leitungen, Winglets und die Positionslichter, rot links und grün rechts.", teile: systeme }
  ];
  return result("Tragfläche – parametrisches Konzeptmodell", "Luftfahrt · Tragfläche", schritte,
    [{ label: "Spannweite", wert: `${r3(span)} m` }, { label: "Flügeltiefe (Referenz)", wert: `${r3(chord)} m` }, { label: "Profil", wert: "NACA 2412" }, { label: "Profildicke", wert: `${r3(chord * 0.12)} m (12 %)` }],
    "Profil, Holme, Rippen und Ruder sind schematisch; Aerodynamik und Strukturfestigkeit sind nicht nachgewiesen.",
    "Ich baue eine Tragfläche mit echtem NACA-2412-Profil: Holme, Rippen, Beplankung, Klappen, Querruder und Tanks.");
}

// ---------- Solarmodul: 60 Zellen mit Busbars, Glas, Rahmen, Anschlussdose ----------
function solar(t) {
  const w = read(t, /breite\s*(?:von\s*)?(\d+(?:[.,]\d+)?)|(\d+(?:[.,]\d+)?)\s*m?\s*breite/, 1.15, 0.4, 3);
  const h = read(t, /(?:höhe|hoehe|länge|laenge)\s*(?:von\s*)?(\d+(?:[.,]\d+)?)|(\d+(?:[.,]\d+)?)\s*m?\s*(?:höhe|hoehe|länge|laenge)/, 1.75, 0.6, 4);
  const cols = 6, rows = 10, rand = 0.035, iw = w - 2 * rand - 0.02, ih = h - 2 * rand - 0.02, cw = iw / cols, ch = ih / rows;
  const rahmen = [], zellen = [], glas = [], rueck = [];
  rahmen.push(box("Modulrahmen links", [-w / 2 + rand / 2, -0.0025, 0], [rand, 0.035, h], "alu"));
  rahmen.push(box("Modulrahmen rechts", [w / 2 - rand / 2, -0.0025, 0], [rand, 0.035, h], "alu"));
  rahmen.push(box("Modulrahmen oben", [0, -0.0025, -h / 2 + rand / 2], [w - 2 * rand, 0.035, rand], "alu"));
  rahmen.push(box("Modulrahmen unten", [0, -0.0025, h / 2 - rand / 2], [w - 2 * rand, 0.035, rand], "alu"));
  for (const [x, z, n] of [[-1, -1, 1], [1, -1, 2], [-1, 1, 3], [1, 1, 4]]) {
    rahmen.push(box(`Eckverbinder ${n}`, [x * (w / 2 - rand / 2), -0.016, z * (h / 2 - rand / 2)], [rand * 0.9, 0.006, rand * 0.9], "chrom"));
    rahmen.push(cyl(`Rahmenschraube ${n}`, [x * (w / 2 - rand / 2), 0.0175, z * (h / 2 - rand * 1.6)], 0.004, 0.004, "chrom"));
  }
  rahmen.push(box("Rückseitenfolie", [0, -0.001, 0], [w - 2 * rand, 0.002, h - 2 * rand], "weiss"));
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    zellen.push(box(`Solarzelle R${y + 1} C${x + 1}`, [-iw / 2 + (x + 0.5) * cw, 0.003, -ih / 2 + (y + 0.5) * ch], [cw - 0.004, 0.002, ch - 0.004], "solar"));
  }
  for (let x = 0; x < cols; x++) for (let b = 0; b < 3; b++) {
    const bx = -iw / 2 + (x + 0.5) * cw + (b - 1) * cw * 0.3;
    zellen.push(box(`Busbar C${x + 1}-${b + 1}`, [bx, 0.0045, 0], [0.0018, 0.0006, ih - 0.01], "chrom"));
  }
  for (const z of [-1, 1]) zellen.push(box(`Zellstring-Querverbinder ${z < 0 ? "oben" : "unten"}`, [0, 0.0045, z * (ih / 2 + 0.006)], [iw - 0.01, 0.0008, 0.006], "chrom"));
  glas.push(box("Solarglas (gehärtet, 3,2 mm)", [0, 0.0065, 0], [w - 2 * rand + 0.006, 0.0032, h - 2 * rand + 0.006], "glas"));
  for (const x of [-1, 1]) glas.push(box(`Rahmenlippe ${x < 0 ? "links" : "rechts"}`, [x * (w / 2 - rand / 2 - 0.004), 0.0145, 0], [rand + 0.008, 0.005, h], "alu"));
  for (const z of [-1, 1]) glas.push(box(`Rahmenlippe ${z < 0 ? "oben" : "unten"}`, [0, 0.0145, z * (h / 2 - rand / 2 - 0.004)], [w - 2 * rand, 0.005, rand + 0.008], "alu"));
  const jy = -0.014, jz = -h / 2 + 0.16;
  rueck.push(box("Anschlussdose", [0, jy, jz], [0.12, 0.022, 0.09], "schwarz"));
  rueck.push(box("Typenschild", [0, -0.0025, h * 0.15], [0.16, 0.001, 0.1], "chrom"));
  for (const s of [-1, 1]) {
    rueck.push(pipe(`Solarkabel ${s < 0 ? "minus" : "plus"}`, [[s * 0.04, jy, jz], [s * 0.18, jy - 0.01, jz + 0.05], [s * 0.3, jy - 0.012, jz + 0.25]], 0.006, "schwarz"));
    rueck.push(cyl(`MC4-Stecker ${s < 0 ? "minus" : "plus"}`, [s * 0.3, jy - 0.012, jz + 0.29], 0.009, 0.07, s < 0 ? "blau" : "rot", "z"));
    rueck.push(box(`Montageschiene ${s < 0 ? "links" : "rechts"}`, [0, -0.06, s * h / 4], [w + 0.3, 0.04, 0.04], "alu"));
    for (const x of [-1, 1]) rueck.push(box(`Modulklemme ${s < 0 ? "oben" : "unten"} ${x < 0 ? "links" : "rechts"}`, [x * (w / 2 + 0.012), -0.002, s * h / 4], [0.022, 0.05, 0.05], "alu"));
  }
  const schritte = [
    { status: "Rahmen & Rückseite", sagen: "Zuerst der Aluminium-Rahmen mit Eckverbindern und der weißen Rückseitenfolie.", teile: rahmen },
    { status: "Zellen & Busbars", sagen: `Jetzt setze ich die ${rows * cols} Solarzellen ein, jede Spalte mit drei Busbars und Querverbindern.`, teile: zellen },
    { status: "Glas & Abdichtung", sagen: "Darüber kommt das gehärtete Solarglas, gehalten von der Rahmenlippe.", teile: glas },
    { status: "Anschluss & Montage", sagen: "Auf der Rückseite sitzen Anschlussdose, Kabel und MC4-Stecker, darunter die Montageschienen mit Klemmen.", teile: rueck }
  ];
  return result("Photovoltaikmodul – parametrisches Konzeptmodell", "Energietechnik · Solarmodul", schritte,
    [{ label: "Breite", wert: `${r3(w)} m` }, { label: "Höhe", wert: `${r3(h)} m` }, { label: "Zellen", wert: String(rows * cols) }, { label: "Busbars je Zelle", wert: "3" }],
    "Elektrische Verschaltung, Zellkennwerte und Tragwerksbefestigung sind nicht ausgelegt.");
}

// ---------- Satteldach: Sparren, Pfetten, Lattung und Ziegel in echter Dachneigung ----------
function roof(t) {
  const width = read(t, /(?:breite)\s*(?:von\s*)?(\d+(?:[.,]\d+)?)|(\d+(?:[.,]\d+)?)\s*m?\s*breite/, 10, 3, 40);
  const length = read(t, /(?:länge|laenge)\s*(?:von\s*)?(\d+(?:[.,]\d+)?)|(\d+(?:[.,]\d+)?)\s*m?\s*(?:länge|laenge)/, 12, 3, 60);
  const height = read(t, /(?:firsthöhe|firsthoehe|höhe|hoehe)\s*(?:von\s*)?(\d+(?:[.,]\d+)?)|(\d+(?:[.,]\d+)?)\s*m?\s*(?:firsthöhe|firsthoehe|höhe|hoehe)/, 2.4, 0.5, 12);
  const half = width / 2, slope = Math.atan2(height, half), side = Math.hypot(half, height), ov = 0.5, L = length;
  const ca = Math.cos(slope), sa = Math.sin(slope), SP = 0.2;
  // Punkt auf der Dachfläche (tt: 0 = Traufe, 1 = First), um n entlang der Flächennormalen nach außen versetzt.
  const P = (s, tt, n = 0) => [tt * height + n * ca, s * half * (1 - tt) + n * s * sa];
  // Drehung um x, damit die Teil-z-Achse in der Dachneigung liegt (extra: Ziegel leicht aufgestellt).
  const dreh = (s, extra = 0) => ({ drehung: [r3(s * (slope * 180 / Math.PI - extra)), 0, 0] });
  const seite = (s) => (s < 0 ? "links" : "rechts");
  const tm = 0.5 - ov / side / 2; // Mitte inkl. Dachüberstand an der Traufe
  const trag = [], sparren = [], lattung = [], deckung = [], details = [];

  trag.push(box("Firstbalken", [0, height - 0.11, 0], [L + 0.6, 0.22, 0.14], "holz"));
  for (const s of [-1, 1]) {
    trag.push(box(`Mauerlatte ${seite(s)}`, [0, -0.07, s * (half - 0.12)], [L, 0.12, 0.16], "holz"));
    const [ym, zm] = P(s, 0.5, -0.09);
    trag.push(box(`Mittelpfette ${seite(s)}`, [0, ym, zm], [L, 0.18, 0.14], "holz"));
  }
  const anzahl = Math.max(4, Math.floor(L / 0.8) + 1), dx = L / (anzahl - 1);
  let bef = 0;
  for (let i = 0; i < anzahl; i++) {
    const x = -L / 2 + i * dx;
    for (const s of [-1, 1]) {
      const [y, z] = P(s, tm, SP / 2);
      sparren.push(box(`Dachsparren ${i + 1} ${seite(s)}`, [x, y, z], [0.08, SP, side + ov], "holz", dreh(s)));
      if (bef < 12) { bef += 1; const [yb, zb] = P(s, 0.03, SP + 0.01); details.push(cyl(`Dachbefestigung ${bef}`, [x + 0.05, yb, zb], 0.012, 0.035, "chrom")); }
    }
    sparren.push(box(`Deckenbalken ${i + 1}`, [x + 0.09, 0.05, 0], [0.08, 0.2, width + 0.1], "holz"));
    if (i % 2 === 0) sparren.push(box(`Kehlbalken ${i + 1}`, [x - 0.08, height * 0.62, 0], [0.06, 0.16, half * 0.76], "holz"));
  }
  for (const s of [-1, 1]) {
    const lang = side + ov, n = Math.max(6, Math.floor(lang / 0.33));
    const [yu, zu] = P(s, tm, SP + 0.002);
    lattung.push(box(`Unterspannbahn ${seite(s)}`, [0, yu, zu], [L + 0.6, 0.004, lang], "grau", dreh(s)));
    for (const x of [-1, 1]) {
      const [yo, zo] = P(s, tm, SP / 2);
      lattung.push(box(`Ortgangbrett ${x < 0 ? "vorn" : "hinten"} ${seite(s)}`, [x * (L / 2 + 0.31), yo, zo], [0.03, SP + 0.08, lang], "weiss", dreh(s)));
    }
    for (let k = 0; k < n; k++) {
      const tt = 1 - (k + 0.5) * (lang / n) / side;
      const [yl, zl] = P(s, tt, SP + 0.02);
      lattung.push(box(`Dachlatte ${k + 1} ${seite(s)}`, [0, yl, zl], [L + 0.6, 0.03, 0.05], "holz", dreh(s)));
      const [yz, zz] = P(s, tt + 0.01, SP + 0.06);
      deckung.push(box(`Ziegelreihe ${k + 1} ${seite(s)}`, [0, yz, zz], [L + 0.6, 0.025, (lang / n) * 1.12], "ziegel", dreh(s, 4)));
    }
    const [yr, zr] = P(s, -ov / side, SP + 0.03);
    details.push(cyl(`Dachrinne ${seite(s)}`, [0, yr - 0.08, zr + s * 0.06], 0.07, L + 0.7, "kupfer", "x"));
    for (const x of [-1, 1]) details.push(cyl(`Fallrohr ${x < 0 ? "vorn" : "hinten"} ${seite(s)}`, [x * (L / 2 - 0.2), yr - 0.75, zr + s * 0.06], 0.04, 1.3, "kupfer"));
  }
  const nf = Math.max(4, Math.round((L + 0.6) / 0.4));
  for (let i = 0; i < nf; i++) deckung.push(cyl(`Firstziegel ${i + 1}`, [-(L + 0.6) / 2 + (i + 0.5) * (L + 0.6) / nf, height + SP + 0.08, 0], 0.13, (L + 0.6) / nf * 1.04, "ziegel", "x"));
  // Dachfenster links, Schornstein rechts
  const [yf, zf] = P(-1, 0.45, SP + 0.1);
  details.push(box("Dachfenster-Rahmen", [-L / 4, yf, zf], [1.0, 0.1, 1.25], "alu", dreh(-1)));
  const [yg, zg] = P(-1, 0.45, SP + 0.16);
  details.push(box("Dachfenster-Verglasung", [-L / 4, yg, zg], [0.86, 0.02, 1.1], "glas", dreh(-1)));
  const [ys, zs] = P(1, 0.7, 0);
  const sTop = height + 0.9, sBot = ys - 0.4;
  details.push(box("Schornstein", [L / 4, (sTop + sBot) / 2, zs], [0.55, sTop - sBot, 0.55], "ziegel"));
  details.push(box("Schornstein-Abdeckplatte", [L / 4, sTop + 0.04, zs], [0.7, 0.06, 0.7], "grau"));

  const schritte = [
    { status: "Tragwerk", sagen: "Zuerst Mauerlatten, Mittelpfetten und der Firstbalken – darauf liegt das ganze Dach.", teile: trag },
    { status: "Sparren & Balken", sagen: `Jetzt ${anzahl} Sparrenpaare in ${Math.round(slope * 180 / Math.PI)} Grad Neigung, mit Deckenbalken und Kehlbalken.`, teile: sparren },
    { status: "Unterspannbahn & Lattung", sagen: "Darauf kommen Unterspannbahn, Ortgangbretter und die Dachlattung.", teile: lattung },
    { status: "Eindeckung", sagen: "Jetzt die Ziegelreihen, leicht überlappend, und oben die Firstziegel.", teile: deckung },
    { status: "Entwässerung & Details", sagen: "Zum Schluss Dachrinnen, Fallrohre, Sturmklammern, ein Dachfenster und der Schornstein.", teile: details }
  ];
  return result("Satteldach – parametrisches Konzeptmodell", "Architektur · Dachkonstruktion", schritte,
    [{ label: "Breite", wert: `${r3(width)} m` }, { label: "Länge", wert: `${r3(length)} m` }, { label: "Firsthöhe", wert: `${r3(height)} m` }, { label: "Dachneigung", wert: `${Math.round(slope * 1800 / Math.PI) / 10}°` }, { label: "Sparrenpaare", wert: String(anzahl) }],
    "Querschnitte, Schnee-/Windlasten, Entwässerung und Anschlussdetails sind nicht statisch bemessen.");
}

// ---------- Akku-Bohrschrauber: Gehäusekontur, Getriebe, Drehmomentring, Bohrfutter ----------
function screwdriver(t) {
  const L = read(t, /(?:länge|laenge)\s*(?:von\s*)?(\d+(?:[.,]\d+)?)/, 0.28, 0.15, 0.6), k = L / 0.28;
  const ax = 0.15; // Höhe der Antriebsachse
  const gehaeuse = [], antrieb = [], bedienung = [], akku = [];
  gehaeuse.push(profil("Motor-Gehäuse", [[-0.075, 0.15], [-0.07, 0.176], [0.05, 0.181], [0.072, 0.172], [0.076, 0.13], [0.026, 0.116], [0.0, -0.058], [0.046, -0.074], [0.046, -0.1], [-0.076, -0.1], [-0.076, -0.073], [-0.046, -0.06], [-0.026, 0.1], [-0.07, 0.117]], 0, 0.062, "orange", { rundung: 0.012 }));
  gehaeuse.push(profil("Softgrip-Griffschale", [[0.024, 0.1], [0.012, 0.02], [-0.001, -0.052], [-0.045, -0.052], [-0.034, 0.02], [-0.026, 0.094]], 0, 0.067, "gummi", { rundung: 0.01 }));
  const sx = [-0.06, -0.01, 0.04, -0.035, -0.02, 0.02], sy = [0.16, 0.165, 0.16, 0.05, -0.085, -0.085];
  for (let i = 0; i < 6; i++) gehaeuse.push(cyl(`Gehäuseschraube ${i + 1}`, [sx[i], sy[i], 0.0325], 0.0032, 0.004, "chrom", "z"));
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) gehaeuse.push(box(`Lüftungsschlitz ${s < 0 ? "L" : "R"}${i + 1}`, [-0.058 + i * 0.009, 0.15, s * 0.0315], [0.004, 0.024, 0.002], "schwarz"));
  antrieb.push(cyl("Elektromotor (bürstenlos)", [-0.02, ax, 0], 0.022, 0.055, "kupfer", "x"));
  antrieb.push(cyl("Getriebegehäuse", [0.092, ax, 0], 0.03, 0.036, "alu", "x"));
  antrieb.push(cyl("Drehmomentring", [0.118, ax, 0], 0.033, 0.018, "schwarz", "x"));
  for (let i = 0; i < 20; i++) {
    const a = i / 20 * Math.PI * 2;
    antrieb.push(box(`Rastrippe ${i + 1}`, [0.118, ax + Math.cos(a) * 0.033, Math.sin(a) * 0.033], [0.016, 0.004, 0.003], "gummi", { drehung: [deg(a), 0, 0] }));
  }
  antrieb.push(cyl("Spannfutter", [0.146, ax, 0], 0.017, 0.038, "schwarz", "x", { radius2: 0.025 }));
  antrieb.push(cyl("Futterhülse", [0.142, ax, 0], 0.0255, 0.014, "gummi", "x"));
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * Math.PI * 2;
    antrieb.push(box(`Spannbacke ${i + 1}`, [0.168, ax + Math.cos(a) * 0.006, Math.sin(a) * 0.006], [0.012, 0.004, 0.004], "chrom", { drehung: [deg(a), 0, 0] }));
  }
  antrieb.push(cyl("Bit PH2", [0.188, ax, 0], 0.0035, 0.04, "chrom", "x"));
  antrieb.push(cyl("Bitspitze", [0.212, ax, 0], 0.0006, 0.008, "chrom", "x", { radius2: 0.0035 }));
  bedienung.push(box("Abzug (Drehzahlschalter)", [0.03, 0.098, 0], [0.012, 0.03, 0.022], "schwarz", { drehung: [0, 0, -10] }));
  bedienung.push(box("Drehrichtungsschalter", [0.008, 0.123, 0], [0.012, 0.01, 0.074], "schwarz"));
  bedienung.push(box("Gangwahlschalter", [0.03, 0.183, 0], [0.022, 0.006, 0.012], "schwarz"));
  bedienung.push(kugel("Arbeitslicht (LED)", [0.058, 0.122, 0], 0.005, "weiss"));
  bedienung.push(box("Gürtelclip", [-0.02, -0.075, 0.035], [0.012, 0.05, 0.004], "chrom"));
  akku.push(box("Akku-Pack", [-0.015, -0.128, 0], [0.118, 0.052, 0.078], "schwarz"));
  akku.push(box("Akku-Kontaktplatte", [-0.015, -0.101, 0], [0.1, 0.004, 0.06], "orange"));
  akku.push(box("Akku-Entriegelung", [0.047, -0.118, 0], [0.006, 0.014, 0.03], "orange"));
  for (let i = 0; i < 3; i++) akku.push(box(`Ladestandsanzeige ${i + 1}`, [-0.0745, -0.12, -0.012 + i * 0.012], [0.002, 0.004, 0.008], "gruen"));
  for (let i = 0; i < 5; i++) akku.push(box(`Akku-Griffrippe ${i + 1}`, [-0.05 + i * 0.018, -0.155, 0], [0.008, 0.003, 0.08], "gummi"));
  const sk = (arr) => arr.map((p) => skaliere(p, k));
  const schritte = [
    { status: "Gehäuse", sagen: "Zuerst die Gehäuseschale mit Softgrip-Griff, Schrauben und Lüftungsschlitzen.", teile: sk(gehaeuse) },
    { status: "Antrieb", sagen: "Innen sitzt der bürstenlose Motor, davor Getriebe, Drehmomentring mit Rastrippen und das Schnellspannfutter mit drei Backen.", teile: sk(antrieb) },
    { status: "Bedienung", sagen: "Dazu Abzug, Drehrichtungs- und Gangwahlschalter, das LED-Arbeitslicht und der Gürtelclip.", teile: sk(bedienung) },
    { status: "Akku", sagen: "Unten rastet der Akku-Pack ein, mit Entriegelung und Ladestandsanzeige.", teile: sk(akku) }
  ];
  return result("Akku-Bohrschrauber – Konzeptmodell", "Elektrowerkzeug · Akkuschrauber", schritte,
    [{ label: "Gesamtlänge (Zielmaß)", wert: `${r3(L)} m` }, { label: "Gehäuseschrauben", wert: "6" }, { label: "Baugruppen", wert: "Motor, Getriebe, Futter, Griff, Akku" }],
    "Motorleistung, Getriebeübersetzung, Akkuschutz und Drehmoment sind nicht spezifiziert oder geprüft.");
}

// ---------- Motorrad: Rahmen, Fahrwerk, Antrieb und sichtbare Anbauteile ----------
function motorcycle(t) {
  const L=read(t,/(?:radstand|wheelbase)\s*(?:von\s*)?(\d+(?:[.,]\d+)?)/,1.42,1.1,1.8);
  const k=L/1.42, wheelR=0.34*k, front=L/2, rear=-L/2, y=wheelR;
  const rahmen=[], fahrwerk=[], antrieb=[], aufbau=[];
  for(const z of [-0.12,0.12]) {
    rahmen.push(pipe("Hauptrahmen "+(z<0?"links":"rechts"),[[rear+0.12,y+0.08,z],[rear+0.42,y+0.62*k,z],[0.12,y+0.76*k,z],[front-0.18,y+0.72*k,z]],0.045*k,"titan"));
    rahmen.push(pipe("Unterzug "+(z<0?"links":"rechts"),[[rear+0.42,y+0.62*k,z],[0.02,y+0.28*k,z],[0.42,y+0.24*k,z]],0.035*k,"alu"));
  }
  rahmen.push(box("Schwingenlager",[rear+0.42,y+0.62*k,0],[0.2*k,0.18*k,0.32],"chrom"));
  rahmen.push(box("Motorblock",[0.02,y+0.35*k,0],[0.62*k,0.48*k,0.48],"alu"));
  rahmen.push(box("Zylinderkopf",[0.18,y+0.68*k,0],[0.34*k,0.18*k,0.42],"titan"));
  rahmen.push(box("Ölwanne",[0.0,y+0.08*k,0],[0.4*k,0.12*k,0.36],"schwarz"));
  for(let i=0;i<2;i++) {
    const x=i===0?front:rear, label=i===0?"Vorderrad":"Hinterrad";
    fahrwerk.push(cyl(label+" Reifen",[x,y,0],wheelR,0.16*k,"gummi","z"));
    fahrwerk.push(cyl(label+" Felge",[x,y,0.086*k],wheelR*0.68,0.18*k,"chrom","z"));
    fahrwerk.push(cyl(label+" Bremsscheibe",[x,y,0.13*k],wheelR*0.48,0.018*k,"alu","z"));
    for(let n=0;n<8;n++){const a=n*Math.PI/4;fahrwerk.push(pipe(label+" Speiche "+(n+1),[[x,y+Math.cos(a)*wheelR*0.12,0.09*k],[x,y+Math.cos(a)*wheelR*0.62,0.09*k]],0.009*k,"chrom"));}
  }
  fahrwerk.push(pipe("Vorderradgabel links",[[front,y, -0.1],[front-0.28*k,y+0.92*k,-0.1]],0.055*k,"chrom"));
  fahrwerk.push(pipe("Vorderradgabel rechts",[[front,y, 0.1],[front-0.28*k,y+0.92*k,0.1]],0.055*k,"chrom"));
  fahrwerk.push(pipe("Hinterradschwinge",[[rear,y,0],[rear+0.42,y+0.62*k,0]],0.07*k,"alu"));
  fahrwerk.push(pipe("Federbein",[[rear+0.08,y+0.1,0],[rear+0.35,y+0.72*k,0]],0.045*k,"orange"));
  antrieb.push(cyl("Kettenritzel vorn",[rear+0.42,y+0.62*k,0],0.13*k,0.035*k,"chrom","z"));
  antrieb.push(cyl("Kettenrad hinten",[rear,y,0],0.19*k,0.035*k,"chrom","z"));
  antrieb.push(pipe("Antriebskette oben",[[rear+0.42,y+0.75*k,0.1],[rear+0.05,y+0.77*k,0.1],[rear,y+0.19*k,0.1]],0.018*k,"chrom"));
  antrieb.push(pipe("Antriebskette unten",[[rear,y-0.19*k,0.1],[rear+0.42,y+0.49*k,0.1]],0.018*k,"chrom"));
  antrieb.push(pipe("Auspuffkrümmer",[[0.18,y+0.42*k,0.18],[0.38,y+0.2*k,0.2],[0.58,y+0.22*k,0.2],[0.76,y+0.28*k,0.2]],0.055*k,"chrom"));
  antrieb.push(cyl("Endschalldämpfer",[0.58,y+0.28*k,0.22],0.075*k,0.55*k,"titan","x"));
  aufbau.push(profil("Kraftstofftank",[[-0.12,0.72*k],[0.02,0.98*k],[0.34,1.02*k],[0.5,0.88*k],[0.42,0.72*k],[0.08,0.68*k]],0,0.46*k,"orange",{rundung:0.04*k}));
  aufbau.push(box("Fahrersitz",[rear+0.62,y+0.9*k,0],[0.72*k,0.12*k,0.34],"schwarz"));
  aufbau.push(box("Heckverkleidung",[rear+0.88,y+0.82*k,0],[0.48*k,0.2*k,0.38],"orange"));
  aufbau.push(pipe("Lenker",[[front-0.42*k,y+1.02*k,-0.34],[front-0.32*k,y+1.06*k,0.34]],0.035*k,"chrom"));
  aufbau.push(cyl("Scheinwerfer",[front-0.2*k,y+0.88*k,0],0.12*k,0.08*k,"weiss","z"));
  aufbau.push(box("Instrumentendisplay",[front-0.32*k,y+1.02*k,0],[0.12*k,0.07*k,0.2*k],"schwarz"));
  aufbau.push(box("Kennzeichenhalter",[rear+1.02,y+0.56*k,0],[0.025*k,0.18*k,0.22*k],"chrom"));
  const steps=[
    {status:"Rahmen & Motor",sagen:"Der Doppelschleifenrahmen trägt den Motorblock mit Zylinderkopf und Ölwanne.",teile:rahmen},
    {status:"Fahrwerk",sagen:"Vorn sitzen Teleskopgabel, Bremsscheibe und Speichenrad. Hinten Schwinge, Federbein und das breite Hinterrad.",teile:fahrwerk},
    {status:"Antrieb",sagen:"Kette, Ritzel, Kettenrad und Auspuffanlage bilden den sichtbaren Antriebsstrang.",teile:antrieb},
    {status:"Verkleidung",sagen:"Tank, Sitzbank, Heck, Lenker, Instrumente und Frontscheinwerfer vervollständigen das Motorrad.",teile:aufbau}
  ];
  return result("Motorrad – parametrisches Konzeptmodell","Fahrzeug · Motorrad",steps,[{label:"Radstand",wert:r3(L)+" m"},{label:"Baugruppen",wert:"Rahmen, Motor, Fahrwerk, Antrieb, Aufbau"}],"Geometrie ist ein anschauliches Konzeptmodell; Bremsen, Fahrdynamik, Festigkeit und Zulassung sind nicht geprüft.");
}

// ---------- Zug: Lokomotive mit Personenwagen und Drehgestellen ----------
function train(t) {
  const count=Math.round(read(t,/(\d+)\s*(?:wagen|waggons)/,3,1,8));
  const carL=3.4, width=2.8, height=2.45, parts=[], bogies=[], details=[];
  parts.push(box("Lokomotiv-Unterrahmen",[1.1,0.78,0],[5.8,0.34,width],"titan"));
  parts.push(profil("Lokomotiv-Stirnform",[[ -2.0,0.55],[-1.85,1.25],[-1.4,1.95],[-0.9,2.4],[2.5,2.4],[2.8,0.7]],0,width,"orange"));
  parts.push(box("Führerstand",[1.65,2.35,0],[1.7,1.45,width],"orange"));
  for(let z of [-0.72,0.72]) parts.push(box("Führerstandsfenster "+(z<0?"links":"rechts"),[2.05,2.65,z],[0.05,0.72,0.68],"glas"));
  parts.push(box("Lokomotiv-Dach",[1.1,3.18,0],[4.2,0.16,width],"titan"));
  parts.push(box("Frontkupplung",[-1.9,0.62,0],[0.42,0.18,0.22],"chrom"));
  for(let i=0;i<2;i++){
    const x=-0.8+i*3.2;
    bogies.push(box("Lok-Drehgestell "+(i+1),[x,0.62,0],[1.15,0.2,2.25],"schwarz"));
    for(let w=0;w<2;w++)for(let z of [-1,1]){
      const wx=x+(w===0?-0.38:0.38);
      bogies.push(cyl("Lok-Radsatz "+(i+1)+"-"+(w+1)+" "+(z<0?"L":"R"),[wx,0.52,z*0.98],0.43,0.18,"chrom","z"));
    }
  }
  for(let n=0;n<count;n++){
    const x=-4.5-n*(carL+0.55);
    parts.push(box("Personenwagen "+(n+1),[x,1.75,0],[carL,height,width],"weiss"));
    parts.push(box("Wagendach "+(n+1),[x,3.02,0],[carL+0.08,0.14,width+0.08],"grau"));
    for(let w=0;w<6;w++)for(let z of [-1,1]){
      const wx=x-carL/2+0.34+w*0.55;
      details.push(box("Fenster Wagen "+(n+1)+" "+(w+1)+" "+(z<0?"L":"R"),[wx,2.08,z*1.405],[0.035,0.58,0.018],"glas"));
    }
    for(let i=0;i<2;i++){
      const bx=x+(i===0?-1.15:1.15);
      bogies.push(box("Drehgestell Wagen "+(n+1)+" "+(i+1),[bx,0.62,0],[0.82,0.18,2.15],"schwarz"));
      for(let z of [-1,1]) bogies.push(cyl("Wagenrad "+(n+1)+" "+(i+1)+" "+(z<0?"L":"R"),[bx,0.5,z*0.95],0.39,0.16,"chrom","z"));
    }
    details.push(box("Wagenkupplung "+(n+1),[x-carL/2-0.26,0.7,0],[0.5,0.12,0.2],"chrom"));
  }
  for(let z of [-0.82,0.82]) details.push(cyl("Lok-Frontscheinwerfer "+(z<0?"L":"R"),[-1.75,1.0,z],0.12,0.07,"weiss","z"));
  const steps=[{status:"Lokomotive",sagen:"Zuerst entstehen Lokrahmen, Stirnpartie, Führerstand, Dach und Frontkupplung.",teile:parts.slice(0,4)},{status:"Radsätze",sagen:"Die Drehgestelle tragen die Radsätze der Lok und der Wagen.",teile:bogies},{status:"Wagen & Fenster",sagen:"Die Personenwagen erhalten Dach, Fensterreihen und Kupplungen.",teile:parts.slice(4).concat(details)}];
  return result("Zug – parametrisches Konzeptmodell","Schienenfahrzeug · Zug",steps,[{label:"Personenwagen",wert:String(count)},{label:"Gesamtlänge (ca.)",wert:r3(6+count*(carL+0.55))+" m"},{label:"Spurweite (Modell)",wert:"1,435 m"}],"Wagenabmessungen und Spurweite sind schematische Modellwerte; keine Bahnzulassung oder Fahrwerksberechnung.");
}

// ---------- Humanoider Roboter: Gelenke, Antriebe, Sensorik ----------
function robot(t) {
  const scale=read(t,/(?:höhe|hoehe)\s*(?:von\s*)?(\d+(?:[.,]\d+)?)/,1.8,0.8,3.2)/1.8;
  const frame=[],joints=[],sensors=[];
  frame.push(box("Becken",[0,0.92*scale,0],[0.48*scale,0.28*scale,0.34*scale],"titan"));
  frame.push(box("Brustkorb",[0,1.38*scale,0],[0.66*scale,0.64*scale,0.4*scale],"alu"));
  frame.push(box("Rückenmodul",[0,1.4*scale,-0.23*scale],[0.42*scale,0.42*scale,0.12*scale],"schwarz"));
  frame.push(cyl("Hals",[0,1.78*scale,0],0.09*scale,0.12*scale,"chrom"));
  frame.push(kugel("Kopf",[0,1.98*scale,0],0.22*scale,"alu"));
  for(const s of [-1,1]){
    const side=s<0?"links":"rechts",x=s*0.43*scale;
    joints.push(kugel("Schultergelenk "+side,[x,1.62*scale,0],0.12*scale,"chrom"));
    frame.push(pipe("Oberarm "+side,[[x,1.6*scale,0],[s*0.53*scale,1.24*scale,0]],0.13*scale,"titan"));
    joints.push(kugel("Ellbogengelenk "+side,[s*0.53*scale,1.22*scale,0],0.1*scale,"orange"));
    frame.push(pipe("Unterarm "+side,[[s*0.53*scale,1.2*scale,0],[s*0.55*scale,0.86*scale,0]],0.11*scale,"alu"));
    joints.push(kugel("Handgelenk "+side,[s*0.55*scale,0.83*scale,0],0.07*scale,"chrom"));
    frame.push(box("Greifhand "+side,[s*0.55*scale,0.72*scale,0],[0.17*scale,0.18*scale,0.13*scale],"schwarz"));
    joints.push(kugel("Hüftgelenk "+side,[s*0.17*scale,0.8*scale,0],0.12*scale,"chrom"));
    frame.push(pipe("Oberschenkel "+side,[[s*0.17*scale,0.78*scale,0],[s*0.19*scale,0.42*scale,0]],0.17*scale,"titan"));
    joints.push(kugel("Kniegelenk "+side,[s*0.19*scale,0.4*scale,0],0.1*scale,"orange"));
    frame.push(pipe("Unterschenkel "+side,[[s*0.19*scale,0.38*scale,0],[s*0.19*scale,0.08*scale,0]],0.13*scale,"alu"));
    frame.push(box("Fuß "+side,[s*0.19*scale,0.06*scale,0.09*scale],[0.32*scale,0.12*scale,0.46*scale],"schwarz"));
  }
  sensors.push(box("Visier",[0,2.0*scale,0.19*scale],[0.28*scale,0.09*scale,0.035*scale],"schwarz"));
  for(const s of [-1,1]) sensors.push(kugel("Optischer Sensor "+(s<0?"L":"R"),[s*0.07*scale,2.0*scale,0.215*scale],0.025*scale,"cyan"));
  sensors.push(box("Brust-Statusdisplay",[0,1.48*scale,0.21*scale],[0.22*scale,0.13*scale,0.025*scale],"orange"));
  sensors.push(box("Akku-Einschub",[0,1.08*scale,-0.2*scale],[0.3*scale,0.22*scale,0.08*scale],"schwarz"));
  return result("Humanoider Roboter – Konzeptmodell","Robotik · humanoider Roboter",[{status:"Chassis",sagen:"Der zentrale Rahmen verbindet Becken, Brustkorb, Rückenmodul und Kopf.",teile:frame},{status:"Gelenke & Glieder",sagen:"Schulter, Ellbogen, Handgelenk, Hüfte und Knie sind als einzelne Gelenkbaugruppen sichtbar.",teile:joints},{status:"Sensorik",sagen:"Visier, optische Sensoren, Statusdisplay und Akku-Einschub ergänzen den Roboter.",teile:sensors}],[{label:"Bauhöhe",wert:r3(1.8*scale)+" m"},{label:"Gelenkgruppen",wert:"10"},{label:"Sensoren",wert:"2 optische Sensoren"}],"Das Modell zeigt die Mechanik schematisch; Aktuatorauslegung, Steuerung, Stabilität und Sicherheitszertifizierung fehlen.");
}

// ---------- Traggelenk: Kugelzapfen, Pfanne, Manschette und Befestigung ----------
function ballJoint(t) {
  const d=read(t,/(?:durchmesser|ø)\s*(?:von\s*)?(\d+(?:[.,]\d+)?)/,0.055,0.025,0.12);
  const r=d/2, parts=[], rings=[];
  parts.push(kugel("Kugelzapfen", [0,0.18,0], r*0.82,"chrom"));
  parts.push(cyl("Konischer Gewindezapfen",[0,0.28,0],r*0.32,0.22,"titan","y",{radius2:r*0.48}));
  parts.push(cyl("Sicherungsmutter",[0,0.37,0],r*0.65,0.045,"chrom"));
  parts.push(box("Gelenkgehäuse",[0,0.04,0],[r*2.7,r*1.1,r*2.7],"alu"));
  parts.push(kugel("Pfannenkörper",[0,0.1,0],r*1.12,"schwarz"));
  parts.push(cyl("Staubschutzmanschette",[0,0.19,0],r*1.15,0.09,"gummi","y",{radius2:r*0.72}));
  parts.push(cyl("Manschettenschelle oben",[0,0.23,0],r*0.76,0.012,"chrom"));
  parts.push(cyl("Manschettenschelle unten",[0,0.14,0],r*1.12,0.012,"chrom"));
  for(let i=0;i<4;i++){const a=i*Math.PI/2;const x=Math.cos(a)*r*1.05,z=Math.sin(a)*r*1.05;parts.push(cyl("Gehäuseschraube "+(i+1),[x,0.045,z],r*0.13,0.045,"chrom"));}
  for(let i=0;i<32;i++){const a=i/32*Math.PI*2;rings.push(pipe("Dichtringsegment "+(i+1),[[Math.cos(a)*r*0.9,0.16,Math.sin(a)*r*0.9],[Math.cos(a+0.03)*r*0.9,0.16,Math.sin(a+0.03)*r*0.9]],0.004,"orange"));}
  return result("Traggelenk – Einzelteil-Konzept","Fahrwerk · Kugelgelenk",[{status:"Gehäuse & Pfanne",sagen:"Das Gehäuse nimmt die Kugelpfanne auf und wird über vier Schraubpunkte befestigt.",teile:parts.slice(3,5).concat(parts.slice(8))},{status:"Kugelzapfen",sagen:"Der gehärtete Kugelzapfen überträgt die Bewegung; oben sitzt der konische Gewindezapfen mit Sicherungsmutter.",teile:parts.slice(0,3)},{status:"Dichtung",sagen:"Die elastische Staubschutzmanschette schützt das Gelenk, Schellen halten sie an Ort und Stelle.",teile:parts.slice(5,8).concat(rings)}],[{label:"Kugel-Durchmesser",wert:r3(d)+" m"},{label:"Befestigung",wert:"4 Schraubpunkte"},{label:"Baugruppen",wert:"Gehäuse, Pfanne, Zapfen, Dichtung"}],"Kein Ersatzteilmaß und keine Festigkeits-/Dauerhaltbarkeitsprüfung. Vor realer Fahrzeugverwendung müssen Herstellerdaten und OE-Nummer maßgeblich sein.");
}

// ---------- Vierzylinder-Reihenmotor: Block, Kopf, Kurbeltrieb und Nebenaggregate ----------
function engine(t) {
  const cylinders=Math.round(read(t,/(\d+)\s*(?:zylinder|zylindern)/,4,2,8)),parts=[],rotating=[],systems=[];
  const blockL=cylinders*0.22, start=-blockL/2;
  parts.push(box("Motorblock",[0,0.02,0],[blockL,0.48,0.48],"alu"));
  parts.push(box("Zylinderkopf",[0,0.3,0],[blockL*0.98,0.18,0.5],"titan"));
  parts.push(box("Ölwanne",[0,-0.25,0],[blockL*0.86,0.12,0.42],"schwarz"));
  for(let i=0;i<cylinders;i++){
    const x=start+(i+0.5)*0.22;
    parts.push(cyl("Zylinderlaufbuchse "+(i+1),[x,0.08,0],0.082,0.38,"chrom"));
    parts.push(cyl("Kolben "+(i+1),[x,0.16,0],0.07,0.08,"titan"));
    parts.push(pipe("Pleuel "+(i+1),[[x,0.12,0],[x+0.035,-0.12,0]],0.035,"chrom"));
    parts.push(cyl("Zündkerze "+(i+1),[x,0.43,0.12],0.018,0.1,"chrom"));
    systems.push(cyl("Ansaugkanal "+(i+1),[x,0.42,0.29],0.035,0.22,"schwarz","z"));
    systems.push(cyl("Auspuffkanal "+(i+1),[x,0.15,-0.29],0.035,0.22,"chrom","z"));
  }
  rotating.push(cyl("Kurbelwelle",[0,-0.13,0],0.045,blockL*1.18,"chrom","x"));
  rotating.push(cyl("Schwungrad",[-blockL*0.58,-0.13,0],0.18,0.06,"titan","x"));
  rotating.push(cyl("Riemenscheibe",[blockL*0.58,-0.13,0],0.13,0.06,"chrom","x"));
  systems.push(box("Ansaugkrümmer",[0,0.55,0.27],[blockL,0.09,0.12],"schwarz"));
  systems.push(box("Abgaskrümmer",[0,0.1,-0.32],[blockL,0.09,0.12],"kupfer"));
  systems.push(box("Ventildeckel",[0,0.43,0],[blockL*0.9,0.07,0.42],"schwarz"));
  return result("Reihenmotor – parametrisches Konzeptmodell","Maschinenbau · Verbrennungsmotor",[{status:"Block & Kopf",sagen:"Motorblock, Zylinderkopf und Ölwanne bilden das Grundgehäuse.",teile:parts},{status:"Kurbeltrieb",sagen:"Kolben und Pleuel übertragen die Bewegung auf Kurbelwelle, Schwungrad und Riemenscheibe.",teile:rotating},{status:"Ansaugung & Abgas",sagen:"Ansaugkanäle, Abgaskanäle und Krümmer ergänzen die vier Zylinder.",teile:systems}],[{label:"Zylinder",wert:String(cylinders)},{label:"Bauart",wert:"Reihenmotor"},{label:"Baugruppen",wert:"Block, Kopf, Kurbeltrieb, Ansaugung, Abgas"}],"Keine Leistungs-, Verbrennungs-, Kühlungs-, Schmierungs- oder Festigkeitsberechnung; das Modell ist nicht betriebsfähig.");
}

// Wort steht als Objekt eines Bauauftrags: Artikel ("ein/eine/einen"), höchstens ein Wort dazwischen,
// und kein Bindestrich-Wort wie "Roboter-Staubsauger" oder "Android-Update".
function alsObjekt(t, woerter) {
  return new RegExp("(?<![a-zäöüß])(?:ein|eine|einen)\\s+(?:[a-zäöüß]+(?:-|\\s+))?(?:" + woerter + ")(?![a-zäöüß-])").test(t);
}

export function planObjektfamilie(wunsch) {
  const t = String(wunsch || "").toLowerCase();
  // Ganze Wörter statt Wortteile: "nachgedacht", "Dachau" oder "Klavierflügel" sind keine Bauaufträge.
  if (/(?<![a-zäöüß])(tragfläche|tragflaeche|flugzeugflügel|flugzeugfluegel|flügel|fluegel)(?![a-zäöüß])/.test(t)) return wing(t);
  if (/(?<![a-zäöüß])(solarpanel|solarmodul|photovoltaikmodul|photovoltaik|pv-modul)(?![a-zäöüß])/.test(t)) return solar(t);
  if (/(?<![a-zäöüß])(satteldach|dachkonstruktion|dach|dachstuhl)(?![a-zäöüß])/.test(t)) return roof(t);
  if (/(?<![a-zäöüß])(akkuschrauber|bohrschrauber|akku-schrauber)(?![a-zäöüß])/.test(t)) return screwdriver(t);
  if (/(?<![a-zäöüß])(motorrad|motorbike|motorcycle)(?![a-zäöüß])/.test(t)) return motorcycle(t);
  // Zug/Roboter nur als echtes Bauobjekt ("einen Zug", "einen humanoiden Roboter"), nicht "mit dem Zug" oder "Roboter-Staubsauger".
  if (alsObjekt(t, "zug|lokomotive|personenwagen|eisenbahn")) return train(t);
  if (alsObjekt(t, "roboter|android|humanoiden|humanoider")) return robot(t);
  if (/(?<![a-zäöüß])(traggelenk|kugelgelenk|fuehrungsgelenk|führungsgelenk)(?![a-zäöüß])/.test(t)) return ballJoint(t);
  if (/(?<![a-zäöüß])(reihenmotor|verbrennungsmotor|motorblock|viertaktmotor)(?![a-zäöüß])/.test(t)) return engine(t);
  return null;
}
