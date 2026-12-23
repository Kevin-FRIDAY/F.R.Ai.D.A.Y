// v7.3.0 Bauwerke: Brücken und Metallpresse als echte 3D-Werkstatt-Baupläne (ohne Claude, sofort).
// Kevin: „Das sieht Mist aus mit den Brücken“ – darum keine Klötzchen-Seite mehr, sondern Friday baut
// die Brücke selbst in der 3D-Werkstatt: mit Fluss, Ufern, Fahrbahn, Markierungen, Geländer, Laternen,
// Seilen, Pylonen und Autos für den Maßstab – in echten Materialien (Massiv-Ansicht).
//
// Brückenarten: Hängebrücke, Schrägseilbrücke, Bogenbrücke, Fachwerkbrücke (Eisenbahn), Talbrücke (Balken).
// Dazu eine hydraulische Vier-Säulen-Metallpresse.
// Koordinaten wie überall in der Werkstatt: Meter, X = Länge, Y = oben, Z = Breite. Wasserspiegel y = 0.

const r3 = (n) => Math.round(n * 1000) / 1000;
const fmt = (v, d = 1) => Number(v).toLocaleString("de-DE", { maximumFractionDigits: d });
const deg = (rad) => r3((rad * 180) / Math.PI);

// ---------- Bauteile ----------
const mit = (mat, extra) => ({ ...(mat ? { mat } : {}), ...(extra || {}) });
const box = (name, pos, g, farbe, mat, extra) => ({ name, form: "box", pos: pos.map(r3), groesse: g.map((v) => r3(Math.max(0.01, v))), farbe, ...mit(mat, extra) });
const zyl = (name, pos, radius, hoehe, achse, farbe, mat, extra) => ({ name, form: "zylinder", pos: pos.map(r3), radius: r3(radius), hoehe: r3(hoehe), achse, farbe, ...mit(mat, extra) });
const kugel = (name, pos, radius, farbe, mat, extra) => ({ name, form: "kugel", pos: pos.map(r3), radius: r3(radius), farbe, ...mit(mat, extra) });
const rohr = (name, punkte, dicke, farbe, mat) => ({ name, form: "rohr", punkte: punkte.map((p) => p.map(r3)), dicke: r3(dicke), farbe, ...mit(mat) });
// Seitenkontur [x, y], in z um "breite" ausgezogen, Mitte bei z.
const profil = (name, pts, z, breite, farbe, mat) => ({ name, form: "profil", punkte2d: pts.map(([x, y]) => [r3(x), r3(y)]), breite: r3(breite), rundung: 0, glatt: false, pos: [0, 0, r3(z)], farbe, ...mit(mat) });
// Stab zwischen zwei Punkten in der XY-Ebene (Fachwerk, Streben), Querschnitt dicke × tiefe.
function stab(name, [x0, y0], [x1, y1], z, dicke, tiefe, farbe, mat) {
  const L = Math.hypot(x1 - x0, y1 - y0);
  return box(name, [(x0 + x1) / 2, (y0 + y1) / 2, z], [L, dicke, tiefe], farbe, mat, { drehung: [0, 0, deg(Math.atan2(y1 - y0, x1 - x0))] });
}

// ---------- Umgebung ----------
// Fluss mit zwei Ufern: Böschung aus Fels, oben Wiese. Ufer beginnen bei ±ufer und steigen bis ±oben auf Höhe h.
function flusstal({ ufer, oben, ende, h, tiefe }) {
  const t = [];
  t.push(box("Fluss", [0, -0.6, 0], [2 * ufer + 30, 1.2, tiefe], "blau", "fluss"));
  t.push(box("Flussbett", [0, -3, 0], [2 * ufer + 34, 3, tiefe], "braun", "erde"));
  for (const s of [-1, 1]) {
    const seite = s < 0 ? "links" : "rechts";
    const pts = [[ufer - 6, -4], [ufer, 0.3], [ufer + (oben - ufer) * 0.45, h * 0.62], [oben, h - 0.4], [ende, h - 0.4], [ende, -4]].map(([x, y]) => [s * x, y]);
    t.push(profil(`Uferböschung ${seite}`, s < 0 ? pts.reverse() : pts, 0, tiefe, "grau", "fels"));
    t.push(box(`Wiese ${seite}`, [s * (oben + ende) / 2, h - 0.25, 0], [ende - oben + 0.4, 0.5, tiefe], "gruen", "gras"));
  }
  return t;
}

// Tal für die Talbrücke: V-förmig mit Bach in der Mitte.
function tal({ halbe, h, tiefe, ende }) {
  const t = [];
  t.push(box("Bach", [0, 0.15, 0], [10, 0.3, tiefe], "blau", "fluss"));
  for (const s of [-1, 1]) {
    const seite = s < 0 ? "links" : "rechts";
    const pts = [[4, -2], [4, 0.2], [halbe * 0.35, h * 0.18], [halbe * 0.7, h * 0.55], [halbe, h - 0.4], [ende, h - 0.4], [ende, -2]].map(([x, y]) => [s * x, y]);
    t.push(profil(`Talhang ${seite}`, s < 0 ? pts.reverse() : pts, 0, tiefe, "gruen", "gras"));
    t.push(box(`Wiese ${seite}`, [s * (halbe + ende) / 2, h - 0.25, 0], [ende - halbe + 0.4, 0.5, tiefe], "gruen", "gras"));
  }
  t.push(box("Talgrund", [0, -1, 0], [12, 2, tiefe], "braun", "erde"));
  return t;
}

function baeume(xs, h, z0, n = 3) {
  const t = [];
  xs.forEach((x, i) => {
    for (let k = 0; k < n; k++) {
      const z = (k % 2 ? 1 : -1) * (z0 + k * 7 + (i % 3) * 3), dx = ((i * 7 + k * 5) % 9) - 4, gr = 0.8 + ((i + k) % 4) * 0.12;
      t.push(zyl("Baumstamm", [x + dx, h + 2 * gr, z], 0.28 * gr, 4 * gr, "y", "braun", "holz_dunkel"));
      t.push(kugel("Baumkrone", [x + dx, h + 5.4 * gr, z], 2.6 * gr, "gruen", "pflanze", { skala: [1, 1.25, 1] }));
    }
  });
  return t;
}

// Autos für den Maßstab (4,5 m lang).
const AUTOFARBEN = ["rot", "weiss", "blau", "schwarz", "grau", "gelb"];
function auto(x, y, z, i) {
  const f = AUTOFARBEN[i % AUTOFARBEN.length];
  const t = [
    box("Auto Karosserie", [x, y + 0.62, z], [4.5, 0.7, 1.8], f, null),
    box("Auto Fenster", [x - 0.2, y + 1.22, z], [2.3, 0.55, 1.6], "schwarz", "tv"),
  ];
  for (const dx of [-1.4, 1.4]) for (const dz of [-0.8, 0.8]) t.push(zyl("Rad", [x + dx, y + 0.34, z + dz], 0.34, 0.24, "z", "gummi", null));
  return t;
}

// Fahrbahn: Platte, Asphalt, Gehwege, Markierungen, Geländer, Laternen.
function fahrbahn({ x0, x1, y, B, platte = 1.2, plattenMat = "beton", laternen = 40, geh = 2.2, autos = 4 }) {
  const t = [], L = x1 - x0, xm = (x0 + x1) / 2, fb = B - 2 * geh;
  t.push(box("Fahrbahnplatte", [xm, y - platte / 2, 0], [L, platte, B], "grau", plattenMat));
  t.push(box("Asphalt", [xm, y + 0.06, 0], [L, 0.12, fb], "schwarz", "asphalt"));
  for (const s of [-1, 1]) {
    const seite = s < 0 ? "links" : "rechts";
    t.push(box(`Gehweg ${seite}`, [xm, y + 0.15, s * (B / 2 - geh / 2)], [L, 0.3, geh], "grau", "beton_hell"));
    t.push(box(`Randlinie ${seite}`, [xm, y + 0.125, s * (fb / 2 - 0.35)], [L, 0.012, 0.2], "weiss", "markierung"));
    // Geländer: Handlauf, Mittelholm, Pfosten alle 6 m
    const zg = s * (B / 2 - 0.08);
    t.push(rohr(`Handlauf ${seite}`, [[x0, y + 1.4, zg], [x1, y + 1.4, zg]], 0.09, "chrom", "edelstahl"));
    t.push(rohr(`Geländerholm ${seite}`, [[x0, y + 0.8, zg], [x1, y + 0.8, zg]], 0.05, "chrom", "edelstahl"));
    const n = Math.max(2, Math.round(L / 6));
    for (let i = 0; i <= n; i++) t.push(box("Geländerpfosten", [x0 + (i * L) / n, y + 0.85, zg], [0.08, 1.1, 0.08], "chrom", "edelstahl"));
    // Laternen
    const nl = Math.max(1, Math.round(L / laternen));
    for (let i = 0; i < nl; i++) {
      const x = x0 + ((i + 0.5) * L) / nl, zl = s * (B / 2 - 0.5);
      t.push(zyl("Laternenmast", [x, y + 4.3, zl], 0.09, 8, "y", "grau", "metall_schwarz", { radius2: 0.06 }));
      t.push(box("Laternenarm", [x, y + 8.2, zl - s * 0.9], [0.12, 0.1, 1.8], "grau", "metall_schwarz"));
      t.push(box("Leuchte", [x, y + 8.1, zl - s * 1.7], [0.6, 0.14, 0.32], "gelb", "licht"));
    }
  }
  // Mittellinie gestrichelt (bei langen Brücken als durchgezogene Doppellinie, sonst zu viele Teile)
  if (L / 12 <= 40) {
    const n = Math.floor(L / 12);
    for (let i = 0; i < n; i++) t.push(box("Mittellinie", [x0 + 6 + i * 12, y + 0.125, 0], [6, 0.012, 0.15], "weiss", "markierung"));
  } else for (const dz of [-0.12, 0.12]) t.push(box("Mittellinie", [xm, y + 0.125, dz], [L, 0.012, 0.12], "weiss", "markierung"));
  // Autos
  for (let i = 0; i < autos; i++) {
    const rich = i % 2 ? 1 : -1, x = x0 + L * (0.18 + (0.64 * i) / Math.max(1, autos - 1));
    t.push(...auto(x, y + 0.12, rich * fb / 4, i));
  }
  return t;
}

// Pfeiler mit Fundament (im Wasser oder auf dem Hang).
function pfeiler(name, x, yUnten, yOben, b, t, z = 0) {
  const h = yOben - yUnten;
  return [
    box(`${name} Fundament`, [x, yUnten - 1, z], [b + 3, 2.5, t + 3], "grau", "beton"),
    box(name, [x, yUnten + h / 2, z], [b, h, t], "grau", "beton"),
  ];
}

// ---------- Brücken ----------
function haengebruecke(o) {
  const L = o.spannweite || 280, B = o.breite || 24, S = L * 0.38, D = o.deck ?? Math.max(22, L * 0.1);
  const top = D + Math.max(40, L * 0.22), zc = B / 2 + 1.6, ufer = L / 2 + 25, ende = L / 2 + S + 45;
  const steps = [];
  steps.push({ status: "Fluss und Ufer", sagen: `Zuerst der Fluss und die beiden Ufer. Die Brücke spannt ${fmt(L, 0)} Meter frei über das Wasser.`, teile: [...flusstal({ ufer, oben: L / 2 + S, ende, h: D, tiefe: Math.max(140, B * 5) }), ...baeume([-(L / 2 + S + 22), L / 2 + S + 22, -(L / 2 + S + 36), L / 2 + S + 36], D, B * 1.4)] });
  // Türme
  const t = [];
  for (const sx of [-1, 1]) {
    const x = sx * L / 2, seite = sx < 0 ? "West" : "Ost";
    t.push(box(`Turmsockel ${seite}`, [x, 2, 0], [12, 8, 2 * zc + 10], "grau", "beton"));
    for (const sz of [-1, 1]) {
      const z = sz * zc;
      t.push(box(`Turmbein ${seite} unten`, [x, 6 + (D - 6) / 2, z], [5.4, D - 6 + 0.5, 6.2], "orange", "stahl_rot"));
      t.push(box(`Turmbein ${seite} Mitte`, [x, D + (top - D) * 0.35, z], [4.8, (top - D) * 0.7, 5.4], "orange", "stahl_rot"));
      t.push(box(`Turmbein ${seite} oben`, [x, D + (top - D) * 0.85, z], [4.2, (top - D) * 0.32, 4.6], "orange", "stahl_rot"));
      t.push(box(`Seilsattel ${seite}`, [x, top + 0.9, z], [5, 1.8, 3.2], "grau", "stahl_grau"));
    }
    for (const [k, y] of [[0, D - 3.5], [1, D + (top - D) * 0.42], [2, D + (top - D) * 0.72], [3, top - 1.6]]) {
      t.push(box(`Turmriegel ${seite} ${k + 1}`, [x, y, 0], [4.2, k === 3 ? 3.2 : 2.6, 2 * zc], "orange", "stahl_rot"));
    }
  }
  steps.push({ status: "Pylone", sagen: `Jetzt die beiden Türme, ${fmt(top, 0)} Meter hoch über dem Wasser, mit vier Querriegeln.`, teile: t });
  // Tragseile + Hänger
  const c = [], sag = top - (D + 3);
  const yMain = (x) => D + 3 + sag * (2 * x / L) ** 2;
  const anker = L / 2 + S + 6;
  for (const sz of [-1, 1]) {
    const z = sz * zc, seite = sz < 0 ? "Nord" : "Süd";
    const main = []; for (let i = 0; i <= 48; i++) { const x = -L / 2 + (i * L) / 48; main.push([x, yMain(x), z]); }
    c.push(rohr(`Tragseil ${seite} Hauptfeld`, main, 0.95, "chrom", "seil"));
    for (const sx of [-1, 1]) {
      const pts = []; for (let i = 0; i <= 12; i++) { const f = i / 12, x = sx * (L / 2 + f * (anker - L / 2)); pts.push([x, top - (top - D - 1.5) * (f ** 1.5) * 0.98, z]); }
      c.push(rohr(`Tragseil ${seite} Seitenfeld`, pts, 0.95, "chrom", "seil"));
    }
    const n = Math.round(L / 12);
    for (let i = 1; i < n; i++) { const x = -L / 2 + (i * L) / n; c.push(rohr("Hänger", [[x, yMain(x), z], [x, D + 0.6, z]], 0.12, "chrom", "seil")); }
  }
  for (const sx of [-1, 1]) c.push(box(`Ankerblock ${sx < 0 ? "West" : "Ost"}`, [sx * (anker + 4), D - 1, 0], [16, 12, 2 * zc + 8], "grau", "beton"));
  steps.push({ status: "Tragseile", sagen: "Die beiden Tragseile laufen über die Türme in die Ankerblöcke. Alle zwölf Meter hängt ein Hänger.", teile: c });
  // Versteifungsträger + Fahrbahn
  const x0 = -(L / 2 + S), x1 = L / 2 + S;
  const d = [
    box("Versteifungsträger", [0, D - 2.6, 0], [x1 - x0, 3.2, B - 1], "orange", "stahl_rot"),
    ...[-1, 1].map((sz) => box("Randträger", [0, D - 1.5, sz * (B / 2 + 0.3)], [x1 - x0, 3.6, 0.6], "orange", "stahl_rot")),
    ...fahrbahn({ x0, x1, y: D, B, platte: 0.4, plattenMat: "stahl_grau", laternen: 36, autos: 6 }),
  ];
  steps.push({ status: "Fahrbahn", sagen: "Zum Schluss die Fahrbahn: vier Spuren, Gehwege, Geländer und Laternen.", teile: d });
  return ergebnis("Hängebrücke", "Hängebrücke", steps, { Spannweite: L, Gesamtlänge: x1 - x0, Breite: B, Turmhöhe: top, "Durchfahrtshöhe": D - 4 },
    "Wie bei der Golden Gate Bridge tragen zwei dicke Tragseile die ganze Fahrbahn.");
}

function schraegseilbruecke(o) {
  const L = o.spannweite || 240, B = o.breite || 26, S = L * 0.42, D = o.deck ?? Math.max(18, L * 0.09);
  const hp = D + Math.max(38, L * 0.24), zc = B / 2 + 1.2, ufer = L / 2 + 22, ende = L / 2 + S + 40;
  const steps = [];
  steps.push({ status: "Fluss und Ufer", sagen: `Erst Fluss und Ufer. Das Hauptfeld ist ${fmt(L, 0)} Meter lang.`, teile: [...flusstal({ ufer, oben: L / 2 + S * 0.55, ende, h: D, tiefe: Math.max(140, B * 5) }), ...baeume([-(L / 2 + S + 20), L / 2 + S + 20], D, B * 1.3)] });
  const p = [];
  for (const sx of [-1, 1]) {
    const x = sx * L / 2, seite = sx < 0 ? "West" : "Ost";
    p.push(box(`Pylonsockel ${seite}`, [x, 2, 0], [14, 8, 2 * zc + 12], "grau", "beton"));
    // A-förmiger Pylon: zwei schräge Beine treffen sich oben
    for (const sz of [-1, 1]) {
      const zU = sz * (zc + 3), zO = sz * 1.6, h = hp - 5;
      const neig = Math.atan2(zU - zO, h);
      p.push(box(`Pylonbein ${seite}`, [x, 5 + h / 2, (zU + zO) / 2], [5, Math.hypot(h, zU - zO), 3.6], "grau", "beton_hell", { drehung: [deg(neig), 0, 0] }));
    }
    p.push(box(`Pylonkopf ${seite}`, [x, hp + 3, 0], [5, 10, 5.5], "grau", "beton_hell"));
    p.push(box(`Querriegel ${seite}`, [x, D - 2.2, 0], [5, 2.6, 2 * zc + 4], "grau", "beton_hell"));
    for (const f of [0.35, 0.7]) p.push(...pfeiler(`Hilfspfeiler ${seite}`, sx * (L / 2 + S * f), 0, D - 3.6, 3, B * 0.5));
  }
  steps.push({ status: "Pylone", sagen: `Die beiden A-Pylone ragen ${fmt(hp, 0)} Meter über das Wasser.`, teile: p });
  const s = [], n = Math.max(8, Math.round(L / 2 / 11));
  for (const sx of [-1, 1]) {
    const x = sx * L / 2;
    for (const sz of [-1, 1]) {
      for (let i = 1; i <= n; i++) {
        const yA = hp + 6 - i * ((hp - D) * 0.42) / n, zA = sz * 1.9;
        const zD = sz * (B / 2 - 0.3);
        s.push(rohr("Schrägseil", [[x - sx * 1.2, yA, zA], [x - sx * (i * (L / 2 - 8)) / n, D + 0.3, zD]], 0.18, "chrom", "seil"));
        s.push(rohr("Schrägseil", [[x + sx * 1.2, yA, zA], [x + sx * (i * (S - 6)) / n, D + 0.3, zD]], 0.18, "chrom", "seil"));
      }
    }
  }
  steps.push({ status: "Schrägseile", sagen: `${s.length} Schrägseile tragen die Fahrbahn fächerförmig direkt vom Pylon.`, teile: s });
  const x0 = -(L / 2 + S), x1 = L / 2 + S;
  steps.push({ status: "Fahrbahn", sagen: "Jetzt der Hohlkasten und die Fahrbahn mit Geländer und Laternen.", teile: [
    box("Hohlkasten", [0, D - 2.2, 0], [x1 - x0, 2.8, B * 0.62], "grau", "beton"),
    ...fahrbahn({ x0, x1, y: D, B, platte: 0.6, laternen: 40, autos: 6 }),
  ] });
  return ergebnis("Schrägseilbrücke", "Schrägseilbrücke", steps, { Hauptfeld: L, Gesamtlänge: x1 - x0, Breite: B, Pylonhöhe: hp, "Durchfahrtshöhe": D - 3.5 },
    "Die Seile laufen direkt vom Pylon zur Fahrbahn – wie bei der Rheinbrücke Leverkusen oder der Köhlbrandbrücke.");
}

function bogenbruecke(o) {
  const L = o.spannweite || 140, B = o.breite || 18, D = o.deck ?? Math.max(12, L * 0.08), f = L * 0.18, zc = B / 2 + 0.5, an = o.anlauf ?? 70;
  const steps = [];
  steps.push({ status: "Fluss und Ufer", sagen: `Fluss und Ufer. Der Bogen spannt ${fmt(L, 0)} Meter.`, teile: [...flusstal({ ufer: L / 2 - 6, oben: L / 2 + 10, ende: L / 2 + 70, h: D, tiefe: Math.max(110, B * 6) }), ...baeume([-(L / 2 + 30), L / 2 + 30, -(L / 2 + 50), L / 2 + 50], D, B * 1.2)] });
  const w = [];
  for (const sx of [-1, 1]) w.push(box(`Widerlager ${sx < 0 ? "West" : "Ost"}`, [sx * (L / 2 + 3), D / 2 - 1, 0], [10, D + 1, B + 6], "grau", "beton"));
  steps.push({ status: "Widerlager", sagen: "Auf beiden Ufern ein Widerlager aus Beton.", teile: w });
  const yB = (x) => D + 1.2 + f * (1 - (2 * x / L) ** 2);
  const a = [];
  for (const sz of [-1, 1]) {
    const pts = []; for (let i = 0; i <= 40; i++) { const x = -L / 2 + (i * L) / 40; pts.push([x, yB(x), sz * zc]); }
    a.push(rohr(`Bogen ${sz < 0 ? "Nord" : "Süd"}`, pts, Math.max(1.4, L / 90), "weiss", "stahl_weiss"));
    a.push(box(`Zugband ${sz < 0 ? "Nord" : "Süd"}`, [0, D - 0.4, sz * zc], [L + 4, 2.2, 1.2], "weiss", "stahl_weiss"));
  }
  const n = Math.round(L / 7);
  for (let i = 1; i < n; i++) { const x = -L / 2 + (i * L) / n; for (const sz of [-1, 1]) a.push(rohr("Hänger", [[x, yB(x), sz * zc], [x, D + 0.6, sz * zc]], 0.14, "chrom", "seil")); }
  // Windverband oben zwischen den Bögen
  const m = 8;
  for (let i = 0; i <= m; i++) {
    const x = -L * 0.3 + (i * L * 0.6) / m, y = yB(x);
    a.push(rohr("Windverband", [[x, y, -zc], [x, y, zc]], 0.7, "weiss", "stahl_weiss"));
    if (i < m) { const x2 = -L * 0.3 + ((i + 1) * L * 0.6) / m; a.push(rohr("Windverband diagonal", [[x, y, -zc], [x2, yB(x2), zc]], 0.4, "weiss", "stahl_weiss")); }
  }
  steps.push({ status: "Stahlbogen", sagen: `Zwei weiße Stahlbögen, ${fmt(f, 0)} Meter hoch, mit ${2 * (n - 1)} Hängern.`, teile: a });
  steps.push({ status: "Fahrbahn", sagen: "Die Fahrbahn hängt unter dem Bogen, das Zugband hält ihn zusammen.", teile: [
    box("Querträger-Rost", [0, D - 1.2, 0], [L + 4, 1.2, B], "grau", "stahl_grau"),
    ...fahrbahn({ x0: -L / 2 - an, x1: L / 2 + an, y: D, B: B - 1.2, platte: 0.5, laternen: 35, autos: 5 }),
  ] });
  return ergebnis("Bogenbrücke", "Stabbogenbrücke", steps, { Spannweite: L, Bogenhöhe: f, Breite: B, "Durchfahrtshöhe": D - 2 },
    "Der Bogen trägt, das Zugband unten nimmt den Schub auf – typisch für Flussbrücken in Deutschland.");
}

function fachwerkbruecke(o) {
  const L = o.spannweite || 96, B = o.breite || 7.5, D = o.deck ?? Math.max(9, L * 0.09), H = Math.max(9, L / 8), zc = B / 2, an = o.anlauf ?? 30;
  const n = Math.max(6, Math.round(L / 8)), p = L / n;
  const steps = [];
  steps.push({ status: "Fluss und Ufer", sagen: `Fluss und Ufer. Die Eisenbahnbrücke spannt ${fmt(L, 0)} Meter.`, teile: [...flusstal({ ufer: L / 2 - 5, oben: L / 2 + 8, ende: L / 2 + 55, h: D, tiefe: Math.max(90, B * 10) }), ...baeume([-(L / 2 + 24), L / 2 + 24, -(L / 2 + 42), L / 2 + 42], D, 10)] });
  steps.push({ status: "Widerlager", sagen: "Zwei Widerlager aus Naturstein.", teile: [-1, 1].map((sx) => box(`Widerlager ${sx < 0 ? "West" : "Ost"}`, [sx * (L / 2 + 3), D / 2 - 1, 0], [8, D, B + 5], "grau", "stein")) });
  const t = [];
  for (const sz of [-1, 1]) {
    const z = sz * zc, seite = sz < 0 ? "Nord" : "Süd";
    t.push(box(`Untergurt ${seite}`, [0, D, z], [L, 0.9, 0.7], "gruen", "stahl_gruen"));
    t.push(box(`Obergurt ${seite}`, [0, D + H, z], [L - 2 * p, 0.9, 0.8], "gruen", "stahl_gruen"));
    for (let i = 0; i <= n; i++) {
      const x = -L / 2 + i * p;
      if (i > 0 && i < n) t.push(box("Pfosten", [x, D + H / 2, z], [0.5, H, 0.6], "gruen", "stahl_gruen"));
      if (i < n) {
        const xa = x, xb = x + p;
        if (i === 0) t.push(stab("Endstrebe", [xa, D], [xb, D + H], z, 0.8, 0.8, "gruen", "stahl_gruen"));
        else if (i === n - 1) t.push(stab("Endstrebe", [xb, D], [xa, D + H], z, 0.8, 0.8, "gruen", "stahl_gruen"));
        else t.push(stab("Diagonale", i < n / 2 ? [xa, D + H] : [xa, D], i < n / 2 ? [xb, D] : [xb, D + H], z, 0.5, 0.55, "gruen", "stahl_gruen"));
      }
    }
  }
  for (let i = 1; i < n; i++) {
    const x = -L / 2 + i * p;
    t.push(box("Querträger oben", [x, D + H, 0], [0.5, 0.6, B], "gruen", "stahl_gruen"));
    if (i < n - 1) t.push(rohr("Windverband", [[x, D + H, -zc], [x + p, D + H, zc]], 0.22, "gruen", "stahl_gruen"));
  }
  steps.push({ status: "Fachwerk", sagen: `Das Fachwerk aus Stahl: ${n} Felder, ${fmt(H, 1)} Meter hoch.`, teile: t });
  const g = [box("Fahrbahntrog", [0, D - 0.1, 0], [L, 0.6, B - 0.4], "grau", "stahl_grau"), box("Schotterbett", [0, D + 0.45, 0], [L + 2 * an, 0.5, 4], "grau", "schotter")];
  const ns = Math.round((L + 2 * an) / 1.5);
  for (let i = 0; i <= ns; i++) g.push(box("Schwelle", [-(L + 2 * an) / 2 + i * 1.5, D + 0.78, 0], [0.28, 0.18, 2.6], "grau", "beton"));
  for (const dz of [-0.7175, 0.7175]) g.push(box("Schiene", [0, D + 0.95, dz], [L + 2 * an, 0.16, 0.08], "chrom", "edelstahl"));
  steps.push({ status: "Gleis", sagen: "Gleis mit Schotter, Schwellen und Schienen in Normalspur.", teile: g });
  return ergebnis("Fachwerkbrücke", "Eisenbahn-Fachwerkbrücke", steps, { Spannweite: L, Fachwerkhöhe: H, Breite: B, Felder: n },
    "Ein Ständerfachwerk mit fallenden Diagonalen – wie viele alte Eisenbahnbrücken über Rhein und Main.");
}

function talbruecke(o) {
  const feld = 52, nf = Math.max(3, Math.round((o.spannweite || 260) / feld)), L = nf * feld, B = o.breite || 28;
  const H = Math.max(35, L * 0.2), halbe = L / 2, steps = [];
  steps.push({ status: "Tal", sagen: `Ein Tal, ${fmt(H, 0)} Meter tief. Die Talbrücke wird ${fmt(L, 0)} Meter lang.`, teile: [...tal({ halbe, h: H, tiefe: Math.max(160, B * 5), ende: halbe + 60 }), ...baeume([-(halbe + 25), halbe + 25, -(halbe + 45), halbe + 45, -halbe * 0.5, halbe * 0.5], H, B * 1.2)] });
  const p = [];
  const hang = (x) => { const a = Math.abs(x) / halbe; return a < 0.35 ? H * 0.18 * (a / 0.35) : a < 0.7 ? H * (0.18 + 0.37 * (a - 0.35) / 0.35) : H * (0.55 + 0.45 * (a - 0.7) / 0.3); };
  for (let i = 1; i < nf; i++) {
    const x = -halbe + i * feld, yu = Math.max(0.3, hang(x));
    for (const sz of [-1, 1]) p.push(...pfeiler("Pfeiler", x, yu, H - 3.2, 4.2, 5.5, sz * B * 0.22));
    p.push(box("Pfeilerkopf", [x, H - 2.8, 0], [5, 1.6, B * 0.7], "grau", "beton"));
  }
  for (const sx of [-1, 1]) p.push(box(`Widerlager ${sx < 0 ? "West" : "Ost"}`, [sx * (halbe + 3), H - 3, 0], [8, 6, B + 4], "grau", "beton"));
  steps.push({ status: "Pfeiler", sagen: `${nf - 1} Doppelpfeiler, der höchste ist ${fmt(H - 3 - Math.max(0.3, hang(feld / 2)), 0)} Meter hoch.`, teile: p });
  steps.push({ status: "Überbau", sagen: "Der Spannbeton-Hohlkasten und die Fahrbahn mit sechs Spuren.", teile: [
    box("Hohlkasten", [0, H - 1.6, 0], [L, 3.2, B * 0.55], "grau", "beton"),
    ...[-1, 1].map((sz) => box("Kragarm", [0, H - 0.5, sz * B * 0.36], [L, 0.8, B * 0.3], "grau", "beton")),
    ...fahrbahn({ x0: -halbe - 60, x1: halbe + 60, y: H, B, platte: 0.4, laternen: 45, autos: 6, geh: 1.6 }),
  ] });
  return ergebnis("Talbrücke", "Spannbeton-Talbrücke", steps, { Länge: L, Feldweite: feld, Felder: nf, Breite: B, Höhe: H },
    "Eine Autobahn-Talbrücke mit Hohlkasten aus Spannbeton, wie man sie an der A7 oder A45 sieht.");
}

// ---------- Metallpresse ----------
function metallpresse(o) {
  const kn = o.kraftKN || 5000, k = Math.max(0.7, Math.min(1.8, Math.cbrt(kn / 5000)));
  const W = 2.6 * k, T = 1.8 * k, H = 4.6 * k, steps = [];
  const tischH = 1.0 * k, kopfY = H - 0.55 * k, saeulenR = 0.16 * k;
  steps.push({ status: "Fundament", sagen: "Zuerst Hallenboden und Fundament mit Schwingungsdämpfern.", teile: [
    box("Hallenboden", [0, -0.05, 0], [W + 7, 0.1, T + 6], "grau", "estrich"),
    box("Fundamentplatte", [0, 0.1, 0], [W + 0.8, 0.2, T + 0.6], "grau", "beton"),
    ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => zyl("Dämpfer", [sx * W * 0.4, 0.27, sz * T * 0.35], 0.12 * k, 0.14, "y", "gummi", null))),
    box("Sicherheitsmarkierung", [0, 0.006, T / 2 + 1.1], [W + 2, 0.012, 0.12], "gelb", "markierung_gelb"),
  ] });
  steps.push({ status: "Pressentisch", sagen: "Der Pressentisch mit T-Nuten-Platte.", teile: [
    box("Unterholm", [0, 0.34 + tischH / 2, 0], [W, tischH, T], "blau", "maschine_blau"),
    box("Aufspannplatte", [0, 0.34 + tischH + 0.06, 0], [W * 0.8, 0.12, T * 0.85], "grau", "edelstahl"),
    ...Array.from({ length: 5 }, (_, i) => box("T-Nut", [-W * 0.32 + (i * W * 0.64) / 4, 0.34 + tischH + 0.121, 0], [0.04, 0.005, T * 0.84], "schwarz", "metall_schwarz")),
  ] });
  const yS0 = 0.34 + tischH, yS1 = kopfY - 0.45 * k;
  steps.push({ status: "Säulen", sagen: "Vier verchromte Führungssäulen tragen das Kopfstück.", teile: [-1, 1].flatMap((sx) => [-1, 1].flatMap((sz) => [
    zyl("Führungssäule", [sx * W * 0.38, (yS0 + yS1 + 0.9 * k) / 2, sz * T * 0.36], saeulenR, yS1 - yS0 + 0.9 * k, "y", "chrom", "chrom"),
    zyl("Säulenmutter", [sx * W * 0.38, kopfY + 0.5 * k, sz * T * 0.36], saeulenR * 1.6, 0.18 * k, "y", "grau", "stahl_grau"),
  ])) });
  steps.push({ status: "Kopfstück & Zylinder", sagen: `Oben das Kopfstück mit dem Hydraulikzylinder für ${fmt(kn / 10, 0)} Tonnen Presskraft.`, teile: [
    box("Kopfstück", [0, kopfY, 0], [W, 0.9 * k, T], "blau", "maschine_blau"),
    zyl("Hydraulikzylinder", [0, kopfY + 0.45 * k + 0.6 * k, 0], 0.42 * k, 1.2 * k, "y", "grau", "maschine_grau"),
    zyl("Zylinderdeckel", [0, kopfY + 1.7 * k, 0], 0.48 * k, 0.12 * k, "y", "grau", "stahl_grau"),
    zyl("Kolbenstange", [0, kopfY - 0.7 * k, 0], 0.2 * k, 0.8 * k, "y", "chrom", "chrom"),
  ] });
  const yStoss = kopfY - 1.35 * k;
  steps.push({ status: "Stößel & Werkzeug", sagen: "Der Stößel gleitet an den Säulen, darunter Ober- und Unterwerkzeug.", teile: [
    box("Stößel", [0, yStoss, 0], [W * 0.86, 0.5 * k, T * 0.82], "blau", "maschine_blau"),
    ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => zyl("Führungsbuchse", [sx * W * 0.38, yStoss, sz * T * 0.36], saeulenR * 1.5, 0.56 * k, "y", "kupfer", null))),
    box("Oberwerkzeug", [0, yStoss - 0.38 * k, 0], [W * 0.5, 0.26 * k, T * 0.5], "grau", "edelstahl"),
    box("Unterwerkzeug", [0, yS0 + 0.25 * k, 0], [W * 0.5, 0.26 * k, T * 0.5], "grau", "edelstahl"),
    box("Blech", [0, yS0 + 0.4 * k, 0], [W * 0.46, 0.015, T * 0.46], "chrom", "chrom"),
  ] });
  const xa = W / 2 + 1.0;
  steps.push({ status: "Hydraulik & Steuerung", sagen: "Hydraulikaggregat mit Tank, Motor und Leitungen, dazu Bedienpult und Lichtgitter.", teile: [
    box("Öltank", [xa, 0.55, -T * 0.1], [1.0, 1.1, 1.4], "grau", "maschine_grau"),
    zyl("Elektromotor", [xa, 1.4, -T * 0.1], 0.25, 0.7, "x", "blau", "maschine_blau"),
    zyl("Pumpe", [xa - 0.45, 1.4, -T * 0.1], 0.16, 0.25, "x", "grau", "stahl_grau"),
    rohr("Druckleitung", [[xa - 0.3, 1.15, -T * 0.1 + 0.4], [xa - 0.3, kopfY + 1.4 * k, -T * 0.1 + 0.4], [0.5 * k, kopfY + 1.4 * k, 0.1]], 0.05, "rot", "hydraulik"),
    rohr("Rücklauf", [[xa - 0.3, 1.15, -T * 0.1 - 0.4], [xa - 0.3, kopfY + 1.2 * k, -T * 0.1 - 0.4], [0.45 * k, kopfY + 1.2 * k, -0.1]], 0.04, "blau", "metall_schwarz"),
    box("Bedienpult", [-W / 2 - 0.9, 1.0, T / 2 + 0.4], [0.6, 0.5, 0.4], "grau", "maschine_grau", { drehung: [0, 25, 0] }),
    zyl("Pultsäule", [-W / 2 - 0.9, 0.38, T / 2 + 0.4], 0.06, 0.75, "y", "grau", "metall_schwarz"),
    kugel("Not-Aus", [-W / 2 - 0.82, 1.3, T / 2 + 0.48], 0.05, "rot", null),
    box("Bildschirm", [-W / 2 - 0.96, 1.15, T / 2 + 0.53], [0.32, 0.22, 0.02], "schwarz", "tv", { drehung: [-20, 25, 0] }),
    ...[-1, 1].map((sx) => box("Lichtgitter", [sx * W * 0.42, yS0 + 0.8 * k, T / 2 + 0.15], [0.06, 1.4 * k, 0.06], "gelb", "maschine_gelb")),
    zyl("Signalsäule", [W / 2 - 0.2, kopfY + 0.7 * k, T / 2 - 0.2], 0.05, 0.5, "y", "gruen", "licht_gruen"),
  ] });
  return ergebnis("Hydraulische Metallpresse", "Vier-Säulen-Hydraulikpresse", steps, { Höhe: H + 1.2 * k, Breite: W, Tiefe: T, "Presskraft (t)": kn / 10 },
    "Eine Vier-Säulen-Presse wie in einer Blechumformung.", { bauwerk: false });
}

// ---------- Ergebnis ----------
function ergebnis(titel, typ, steps, masse, kurz, { einheit, bauwerk = true } = {}) { // einheit(label) optional
  const n = steps.reduce((a, s) => a + s.teile.length, 0);
  return {
    titel,
    einleitung: bauwerk ? `Sehr gern, Chef. Ich baue eine ${titel} mit Gelände drumherum, damit du die Größe siehst.` : `Sehr gern, Chef. Ich baue eine ${titel}.`,
    steckbrief: { typ, baujahr: "–", preis: "–", kurz },
    kennzahlen: [...Object.entries(masse).map(([label, w]) => ({ label, wert: `${fmt(w, w < 20 ? 1 : 0)}${einheit ? einheit(label) : /^(Felder|Presskraft)/.test(label) ? "" : " m"}` })), { label: "Bauteile", wert: String(n) }],
    schritte: steps.filter((s) => s.teile.length),
    fazit: `Fertig, Chef: ${n} Bauteile. Dreh die ${titel} mit dem Finger, tipp ein Teil an, dann siehst du, was es ist.`,
    massiv: true,
    bauwerk, // Himmel, Gelände-Kamera, kein Gitter
    konstruktion: { typ: "bauwerk", einzelteile: n, einheiten: "m" },
  };
}

// ---------- Erkennen ----------
const ARTEN = [
  ["schraegseilbruecke", /schr(ä|ae)gseil|seilverspannt|k(ö|oe)hlbrand|pylon/],
  ["haengebruecke", /h(ä|ae)nge-?br(ü|ue)cke|golden gate|seilbr(ü|ue)cke/],
  ["bogenbruecke", /bogen-?br(ü|ue)cke|stabbogen|bogen/],
  ["fachwerkbruecke", /fachwerk|eisenbahnbr(ü|ue)cke|zugbr(ü|ue)cke|stahlbr(ü|ue)cke/],
  ["talbruecke", /talbr(ü|ue)cke|viadukt|autobahnbr(ü|ue)cke|balkenbr(ü|ue)cke|betonbr(ü|ue)cke|(ü|ue)ber das tal|(ü|ue)ber ein tal/],
];
const BAU = { haengebruecke, schraegseilbruecke, bogenbruecke, fachwerkbruecke, talbruecke, metallpresse };

function zahlVor(t, re) { const m = t.match(re); return m ? Number(m[1].replace(/\./g, "").replace(",", ".")) : null; }

export function erkenneBauwerk(text) {
  const t = String(text || "").toLowerCase();
  if (/(?<![a-zäöüß])(metallpresse|hydraulikpresse|hydraulische presse|pressmaschine|blechpresse|umformpresse)(?![a-zäöüß])/.test(t)) return "metallpresse";
  // Brücke als Bauwerk – nicht Gabelbrücke (Motorrad), Ansaugbrücke (Motor), Zahnbrücke, Eselsbrücke …
  const wort = t.match(/(?<![a-zäöüß])([a-zäöüß-]*?)br(ü|ue)cken?(?![a-zäöüß])|viadukt/);
  if (!wort || /(gabel|ansaug|zahn|esels|kommando|mess|lade|hebe|waage|wäge|kabel|steck|sauerstoff)-?$/.test(wort[1] || "")) return null;
  for (const [art, re] of ARTEN) if (re.test(t)) return art;
  return "haengebruecke"; // „bau mir eine Brücke“ → die bekannteste Form
}

// Maße aus dem Satz: „300 m Spannweite“, „120 Meter lang“, „30 m breit“, „2500 kN“, „500 Tonnen“.
export function masseAusText(text) {
  const t = String(text || "").toLowerCase();
  const o = {};
  const breit = zahlVor(t, /(\d[\d.,]*)\s*(?:m|meter)\s*breit/) ?? zahlVor(t, /breite\s*(?:von\s*)?(\d[\d.,]*)\s*(?:m|meter)/);
  const spann = zahlVor(t, /(\d[\d.,]*)\s*(?:m|meter)\s*(?:spannweite|lang|länge|laenge)/) ?? zahlVor(t, /(?:spannweite|länge|laenge)\s*(?:von\s*)?(\d[\d.,]*)\s*(?:m|meter)/)
    ?? zahlVor(t.replace(/(\d[\d.,]*)\s*(?:m|meter)\s*breit/, ""), /(\d[\d.,]*)\s*(?:m|meter)\b/);
  if (spann) o.spannweite = Math.max(30, Math.min(1400, spann));
  if (breit) o.breite = Math.max(5, Math.min(60, breit));
  const kn = zahlVor(t, /(\d[\d.,]*)\s*kn\b/), tonnen = zahlVor(t, /(\d[\d.,]*)\s*(?:t|tonnen)\b/);
  if (kn) o.kraftKN = Math.max(500, Math.min(50000, kn));
  else if (tonnen) o.kraftKN = Math.max(500, Math.min(50000, tonnen * 10));
  return o;
}

// v10.1.0: Bausteine für den Geo-Bau (server/src/geobau.js – Brücke direkt an einer echten Stelle der Karte).
export { box, zyl, kugel, rohr, profil, stab, fahrbahn, pfeiler, auto, baeume, fmt, r3, ergebnis };
export const BRUECKEN = { haengebruecke, schraegseilbruecke, bogenbruecke, fachwerkbruecke };

/** Fertiger Werkstatt-Bauplan für eine Brücke oder die Metallpresse, sonst null. */
export function planBauwerk(text) {
  const art = erkenneBauwerk(text);
  if (!art) return null;
  const plan = BAU[art](masseAusText(text));
  plan.vorlage = art;
  return plan;
}
