// v12.9.0 Bogen-Talbrücke wie in Kevins Video „Jarvis hat Bauingenieure ersetzt“ (Lennetal):
// Friday plant über einem tiefen Tal eine Stahlbeton-Bogenbrücke wie ein Ingenieurbüro –
//   Geländeschnitt aus dem Höhenmodell (Talbreite, Höhe, Kämpfer in m NN, Hangneigung),
//   Bogen mit Lasten nach Eurocode (Eigengewicht, LM1 mit 30 t je Achse), Bogenschub H, Kämpferkraft N, Ausnutzung des Betons,
//   Gründung mit Bohrpfählen (im Fels verrohrt gebohrt, Rammen geht dort nicht), Bewehrungskorb, Pfahlkopfplatte, hohle Pfeiler, Lager,
//   jeder Pfeiler einzeln bemessen (keiner ist gleich hoch), Temperatur-Längenänderung, Hohlkasten im Taktschiebeverfahren,
//   Beton- und Stahlmengen, Kosten, Bauzeit – und eine Planmappe mit fünf Plan-Blättern (SVG).
// Reine Rechen- und Zeichenfunktionen, ohne Netz. geobau.js holt das Gelände und ruft das hier auf.
import { box, profil, fmt, r3 } from "./bauwerke.js";

const de = (v, d = 0) => fmt(v, d);
const pct = (x, y) => Math.round((x / y) * 100);
const r1 = (v) => Math.round(v * 10) / 10;
const r2 = (v) => Math.round(v * 100) / 100;
const FCD = (0.85 * 50) / 1.5; // C50/60, N/mm² = MN/m²
const ALPHA_T = 1e-5; // Beton, 1/K

/** Geländehöhe (absolut, m NN) an der Stelle x der Talachse. */
export function hoeheBei(tal, x) {
  const p = tal.profil;
  if (x <= p[0].x) return p[0].z;
  for (let i = 1; i < p.length; i++) if (p[i].x >= x) { const t = (x - p[i - 1].x) / Math.max(1e-6, p[i].x - p[i - 1].x); return p[i - 1].z + t * (p[i].z - p[i - 1].z); }
  return p[p.length - 1].z;
}

/** Schnittpunkt Gelände = zz links und rechts vom tiefsten Punkt (x in m, wie im Profil). */
function querung(tal, zz) {
  const p = tal.profil;
  let iMin = 0;
  p.forEach((q, i) => { if (q.z < p[iMin].z) iMin = i; });
  let xl = null, xr = null;
  for (let i = iMin; i > 0; i--) if (p[i - 1].z >= zz) { const t = (zz - p[i].z) / Math.max(0.01, p[i - 1].z - p[i].z); xl = p[i].x + t * (p[i - 1].x - p[i].x); break; }
  for (let i = iMin; i < p.length - 1; i++) if (p[i + 1].z >= zz) { const t = (zz - p[i].z) / Math.max(0.01, p[i + 1].z - p[i].z); xr = p[i].x + t * (p[i + 1].x - p[i].x); break; }
  return xl == null || xr == null ? null : { xl, xr, xTief: p[iMin].x };
}

/**
 * Passt ein Bogen ins Tal? Kämpfer so tief wie möglich in den Hängen, Scheitel knapp unter dem Überbau,
 * Stich/Spannweite zwischen 1/7 und 1/3,3 (übliche Betonbögen: Wilde Gera, Hetzdorf, Lennetal-Entwürfe ~1/4).
 * @returns {{xl,xr,l,f,zk,zs,xm}|null}
 */
export function bogenSuchen(tal, bauhoehe = 4) {
  const tiefe = tal.deckZ - tal.zmin;
  if (tiefe < 50) return null;
  const zs = tal.deckZ - bauhoehe - 1.5; // Bogenscheitel (Oberkante Bogen-Mitte)
  const ergebnis = (q, zk, f) => ({ xl: r2(q.xl), xr: r2(q.xr), l: r1(q.xr - q.xl), f: r1(f), zk: r1(zk), zs: r1(zk + f), xm: r2((q.xl + q.xr) / 2) });
  const rand = (q) => q.xl < tal.profil[0].x + 20 || q.xr > tal.profil[tal.profil.length - 1].x - 20;
  let kandidat = null; // steiles Tal: Bogen höchstens 450 m (Weltspitze für Betonbögen), Scheitel dann etwas unter dem Überbau
  for (let zk = tal.zmin + 3; zk < zs - 25; zk += 2) {
    const q = querung(tal, zk);
    if (!q || rand(q)) continue;
    const l = q.xr - q.xl, f = zs - zk;
    if (l < 80) continue;
    if (l > 450) return kandidat;
    if (f / l > 0.27) { kandidat = ergebnis(q, zk, 0.27 * l); continue; } // noch zu steil → Kämpfer höher setzen
    if (f / l < 0.14 || f < 25) return kandidat; // flacher als 1/7: kein guter Bogen
    return ergebnis(q, zk, f);
  }
  return kandidat;
}

/** Bogenachse (absolute Höhe, m NN) an der Stelle x – Parabel, wie die Stützlinie unter gleichmäßiger Last. */
export function bogenHoehe(bg, x) { const u = (x - bg.xm) / (bg.l / 2); return bg.zk + bg.f * (1 - u * u); }

const GRUNDRISS = [[2, 2], [2, 3], [3, 3], [3, 4], [4, 4], [4, 5], [5, 5], [5, 6], [6, 6]];

/** Baugrund aus der Lage geschätzt: Mittelgebirge mit tiefem Kerbtal = Festgestein. */
export function baugrund(tal) {
  const steil = Math.max(...[tal.profil[0], tal.profil[tal.profil.length - 1]].map((p) => Math.abs(p.z - tal.zmin) / Math.max(1, Math.abs(p.x - (tal.xTief ?? 0)))));
  const fels = tal.zmin > 100 && (tal.deckZ - tal.zmin >= 40 || steil > 0.2);
  return fels
    ? { fels: true, name: "Fels (Grauwacke und Tonschiefer, typisch fürs Mittelgebirge)", verfahren: "Bohrpfähle, verrohrt gebohrt – Rammen geht im Fels nicht", qb: 4000, qs: 150, pfahlL: 20, sohle: 3.0 }
    : { fels: false, name: "Lockergestein (Sand, Kies, Lehm)", verfahren: "Bohrpfähle, verrohrt gebohrt (Rammen wäre möglich, aber laut und erschütternd)", qb: 2500, qs: 90, pfahlL: 25, sohle: 0.6 };
}

/** Ein Bohrpfahl Ø d, Länge L: Spitzendruck + Mantelreibung, Teilsicherheit 1,4 (EN 1997-1). → MN */
function pfahlTraglast(boden, d = 1.5, L = boden.pfahlL) {
  const spitze = boden.qb * Math.PI * d * d / 4, mantel = boden.qs * Math.PI * d * L;
  return { spitze: spitze / 1000, mantel: mantel / 1000, Rd: (spitze + mantel) / 1.4 / 1000 };
}

/**
 * Bemessung der ganzen Bogen-Talbrücke (alle Werte, die Plan-Blätter, Statik und Ansage brauchen).
 * b = Grundwerte aus geobau.bemesseTal (Breite, Nutzung, Fahrstreifen …), bg = bogenSuchen().
 */
export function bemesseBogen(tal, b, bg) {
  const B = b.breite, L = tal.dl + tal.dr, x0 = -tal.dl, x1 = tal.dr;
  const fuss = b.nutzung === "fuss", bahn = b.nutzung === "bahn";
  // Überbau: Spannbeton-Hohlkasten, Bauhöhe ~ Feld/16
  const nf = Math.max(4, Math.round(L / 42)), feld = L / nf;
  const bh = Math.max(2.8, r1(feld / 16));
  const unterkante = tal.deckZ - bh;
  // Lasten je Meter Brücke (kN/m)
  const gDeck = B * 0.62 * 25 + B * (fuss ? 1.2 : 2.4); // Beton + Belag/Kappen/Geländer
  const fb = b.fahrstreifen ? b.fahrstreifen * 3.5 + 2 * 1.8 : 0;
  const tandem = fuss ? [] : bahn ? [] : [300, 200, 100].slice(0, Math.min(3, b.fahrstreifen || 2)); // kN je Achse
  const P = 2 * tandem.reduce((s, a) => s + a, 0) + (bahn ? 4 * 250 * (b.gleise || 2) : 0); // kN (Doppelachsen / LM71-Einzellasten)
  const q = fuss ? 5 * B : bahn ? 80 * (b.gleise || 2) : 9 * 3 + 2.5 * Math.max(0, fb - 3) + 5 * 2 * 2.5;
  // Pfeiler einzeln: jeder steht auf dem Gelände oder auf dem Bogen
  const boden = baugrund(tal);
  const pr = pfahlTraglast(boden);
  const pfeiler = [];
  for (let i = 1; i < nf; i++) {
    const x = x0 + i * feld, gel = hoeheBei(tal, x);
    const aufBogen = x > bg.xl + 2 && x < bg.xr - 2 && bogenHoehe(bg, x) > gel + 1;
    const fuss0 = aufBogen ? bogenHoehe(bg, x) + 0.5 : gel; // Bogenoberkante bzw. Gelände
    const H = unterkante - fuss0;
    if (aufBogen && H < 6) continue; // im Scheitel liegt der Überbau direkt auf dem Bogen
    const a = r1(2.4 + H / 45), bq = r1(Math.min(B * 0.6, 5.5 + H / 25)), t = r2(Math.max(0.4, 0.35 + H / 300));
    const A = a * bq - (a - 2 * t) * (bq - 2 * t);
    const V = A * H + a * bq * 2; // hohl + voller Kopf
    const Gk = V * 25 / 1000 + (gDeck * feld) / 1000; // MN
    const Qk = (q * feld + P) / 1000;
    const Nd = 1.35 * Gk + 1.5 * Qk;
    const p = { nr: pfeiler.length + 1, x: r2(x), H: r1(H), aufBogen, fussZ: r1(fuss0), a, bq, t, beton: Math.round(V), Gk: r1(Gk), Qk: r1(Qk), Nd: r1(Nd) };
    if (!aufBogen) {
      // Wind, Bremsen, Schiefstellung als Zuschlag auf die Pfahlkräfte (Momente aus der Pfeilerhöhe)
      const Nmax = Nd * (1.25 + Math.min(0.6, H / 250));
      const n = Math.ceil(Nmax / pr.Rd);
      const [c, r] = GRUNDRISS.find(([c2, r2_]) => c2 * r2_ >= n) || GRUNDRISS[GRUNDRISS.length - 1];
      const s = 4.5; // 3 × Ø 1,5 m
      const pl = { laenge: r1((c - 1) * s + 3.5), breite: r1((r - 1) * s + 3.5), dicke: H > 60 ? 3 : 2.5 };
      p.pfaehle = { anzahl: c * r, raster: [c, r], d: 1.5, laenge: boden.pfahlL, abstand: s, platte: pl, ausnutzung: pct(Nmax / (c * r), pr.Rd), jePfahl: r1(Nmax / (c * r)) };
    }
    pfeiler.push(p);
  }
  pfeiler.forEach((p, i) => { p.name = `P${String(i + 1).padStart(2, "0")}`; });
  const gPfBogen = pfeiler.filter((p) => p.aufBogen).reduce((s, p) => s + p.beton * 25, 0) / bg.l; // kN/m auf dem Bogen verteilt
  // Bogen: Hohlkasten-Querschnitt so lange verstärken, bis der Beton höchstens zu ~65 % ausgelastet ist
  let bA = Math.max(7, r1(B * 0.55)), dA = Math.max(3, r1(bg.l / 75)), t = 0.45, A = 0, g = 0, H = 0, V = 0, N = 0, Hk = 0, Nk = 0, sig = 0;
  const s = bg.l * (1 + (8 / 3) * (bg.f / bg.l) ** 2); // Bogenlänge
  for (let k = 0; k < 400; k++) {
    A = bA * dA - (bA - 2 * t) * (dA - 2 * t);
    const gA = (A * 25 * s) / bg.l;
    g = gDeck + gPfBogen + gA;
    Hk = ((g + q) * bg.l ** 2) / (8 * bg.f) + (P * bg.l) / (4 * bg.f);
    const Vk = ((g + q) * bg.l) / 2 + P / 2;
    Nk = Math.hypot(Hk, Vk);
    H = ((1.35 * g + 1.5 * q) * bg.l ** 2) / (8 * bg.f) + (1.5 * P * bg.l) / (4 * bg.f);
    V = ((1.35 * g + 1.5 * q) * bg.l) / 2 + 1.5 * P / 2;
    N = Math.hypot(H, V); // kN
    sig = N / 1000 / A;
    if (sig / FCD <= 0.7) break;
    if (t < 1.4) t = r2(t + 0.05); else { dA = r1(dA + 0.4); bA = r1(bA + 0.4); t = 0.6; }
  }
  const bogenBeton = A * s;
  const winkel = Math.atan2(V, H) * 180 / Math.PI;
  const kaempfer = { flaeche: Math.ceil((N / 1000) / boden.sohle), winkel: r1(winkel) };
  kaempfer.breite = r1(bA + 6); kaempfer.laenge = r1(Math.max(8, kaempfer.flaeche / kaempfer.breite)); kaempfer.dicke = r1(Math.max(5, dA * 1.6));
  kaempfer.beton = Math.round(kaempfer.breite * kaempfer.laenge * kaempfer.dicke);
  if (!boden.fels) { kaempfer.pfaehle = Math.ceil((N / 1000) * 1.1 / pr.Rd); }
  // Temperatur: Fixpunkt im Bogenscheitel, beide Enden wandern
  const dTsommer = 30, dTwinter = 35;
  const temp = { sommer: r1(ALPHA_T * dTsommer * L * 100), winter: r1(ALPHA_T * dTwinter * L * 100), dTsommer, dTwinter };
  temp.jeEnde = r1(Math.max(temp.sommer, temp.winter) * Math.max(Math.abs(x0 - bg.xm), Math.abs(x1 - bg.xm)) / L);
  // Bauverfahren: Bogen im Freivorbau mit Hilfspylonen, Überbau im Taktschiebeverfahren
  const takt = Math.round(Math.min(30, Math.max(20, feld / 2)));
  const takte = Math.ceil((L + 8) / takt);
  const maxPf = Math.max(0, ...pfeiler.map((p) => p.H));
  // Mengen
  const betonPfeiler = pfeiler.reduce((s2, p) => s2 + p.beton, 0);
  const betonGruend = pfeiler.reduce((s2, p) => s2 + (p.pfaehle ? p.pfaehle.platte.laenge * p.pfaehle.platte.breite * p.pfaehle.platte.dicke + p.pfaehle.anzahl * Math.PI * 0.5625 * p.pfaehle.laenge : p.a * p.bq * 1.5), 0) + 2 * kaempfer.beton;
  const betonUeberbau = L * B * 0.62;
  const widerlager = 2 * (B + 6) * (bh + 6) * 10;
  const beton = Math.round(bogenBeton + betonPfeiler + betonGruend + betonUeberbau + widerlager);
  const stahl = Math.round((bogenBeton + betonPfeiler + betonGruend + widerlager) * 0.14 + betonUeberbau * 0.2 + L * B * 0.035);
  const gesamt = Math.round(beton * 2.5 + L * B * (fuss ? 0.12 : 0.36));
  const kosten = Math.round((L * B * 6500) / 1e5) / 10; // Mio. €, Kennwert große Bogen-Talbrücken (BASt, gerundet)
  const bauzeit = Math.round(Math.min(72, 24 + L / 30));
  return {
    L: r1(L), x0, x1, B, nf, feld: r1(feld), bh, unterkante: r1(unterkante), gDeck: Math.round(gDeck), q: Math.round(q), P, tandem,
    bogen: { ...bg, s: Math.round(s), bA, dA, t, A: r2(A), g: Math.round(g), Hk: r1(Hk / 1000), Nk: r1(Nk / 1000), H: r1(H / 1000), V: r1(V / 1000), N: r1(N / 1000), sigma: r1(sig), fcd: r1(FCD), ausnutzung: pct(sig, FCD), beton: Math.round(bogenBeton), tonnen: Math.round(bogenBeton * 2.5), stich: `1/${de(bg.l / bg.f, 1)}` },
    pfeiler, maxPfeiler: r1(maxPf), boden, pfahl: { d: 1.5, laenge: boden.pfahlL, Rd: r1(pr.Rd), spitze: r1(pr.spitze), mantel: r1(pr.mantel), stäbe: 24, stabD: 28, wendel: "Ø 12 mm alle 15 cm" },
    kaempfer, temp, bau: { takt, takte, wochen: takte, geruest: maxPf > 40 ? "zu hoch für ein Lehrgerüst" : "Lehrgerüst möglich" },
    mengen: { beton, stahl, gesamt, kosten, bauzeit, betonBogen: Math.round(bogenBeton), betonPfeiler: Math.round(betonPfeiler), betonGruend: Math.round(betonGruend), betonUeberbau: Math.round(betonUeberbau) },
  };
}

// ---------- 3D-Teile (x = Brückenachse, y = oben relativ zu deinem Punkt z0, z = quer) ----------
function bogenStueck(name, bg, z0, xa, xe, dA, bA) {
  const n = Math.max(6, Math.round((xe - xa) / 8)), oben = [], unten = [];
  for (let i = 0; i <= n; i++) { const x = xa + ((xe - xa) * i) / n, y = bogenHoehe(bg, x) - z0; oben.push([x, y + dA / 2]); unten.push([x, y - dA / 2]); }
  return profil(name, [...oben, ...unten.reverse()], 0, bA, "grau", "beton");
}

/** Bauschritte der Bogen-Talbrücke wie im Video: Gründung → Kämpfer → Bogen von beiden Seiten → Pfeiler → Überbau in Takten. */
export function teileBogen(tal, w, { fahrbahn, B } = {}) {
  const z0 = tal.z0, bg = w.bogen, D = tal.deckZ - z0, h = w.bh, steps = [];
  const pf = [], gr = [];
  for (const p of w.pfeiler) {
    const yF = p.fussZ - z0, yO = w.unterkante - z0;
    pf.push(box(`Pfeiler ${p.name}`, [p.x, (yF + yO) / 2, 0], [p.a, Math.max(1, yO - yF), p.bq], "grau", "beton"));
    pf.push(box(`Lager ${p.name}`, [p.x, yO + 0.1, 0], [1.2, 0.2, Math.min(p.bq, 4)], "grau", "stahl_grau"));
    if (p.pfaehle) {
      const pl = p.pfaehle.platte;
      gr.push(box(`Pfahlkopfplatte ${p.name}`, [p.x, yF - pl.dicke / 2 - 0.5, 0], [pl.laenge, pl.dicke, pl.breite], "grau", "beton", { unterirdisch: true }));
      const [c, r] = p.pfaehle.raster, s = p.pfaehle.abstand;
      for (let i = 0; i < c; i++) for (let j = 0; j < r; j++) gr.push(box(`Bohrpfahl ${p.name}`, [p.x + (i - (c - 1) / 2) * s, yF - pl.dicke - 0.5 - p.pfaehle.laenge / 2, (j - (r - 1) / 2) * s], [1.5, p.pfaehle.laenge, 1.5], "grau", "beton", { unterirdisch: true }));
    }
  }
  const k = w.kaempfer;
  const kae = [bg.xl, bg.xr].map((x, i) => box(`Kämpferfundament ${i ? "Ost" : "West"}`, [x + (i ? 1 : -1) * k.laenge * 0.3, bg.zk - z0 - k.dicke * 0.35, 0], [k.laenge, k.dicke, k.breite], "grau", "beton", { drehung: [0, 0, (i ? -1 : 1) * Math.min(45, k.winkel * 0.6)] }));
  steps.push({ status: "Gründung", sagen: `Plan steht. Ich baue unten erst die Gründung: ${w.boden.fels ? "Im Fels geht Rammen nicht, also bohre ich" : "Ich bohre"} unter dem höchsten Pfeiler ${w.pfeiler.filter((p) => p.pfaehle).sort((a, b) => b.H - a.H)[0]?.pfaehle.anzahl || 9} Pfähle, ${de(w.boden.pfahlL)} Meter tief, Stahlkorb rein, Beton von unten.`, teile: [...gr, ...kae] });
  const luecke = Math.min(8, bg.l * 0.03);
  steps.push({ status: "Bogen West", sagen: `Der Bogen wächst im Freivorbau von beiden Hängen, ${de(bg.l)} Meter weit und ${de(bg.f)} Meter hoch.`, teile: [bogenStueck("Bogen West", bg, z0, bg.xl, bg.xm - luecke, w.bogen.dA, w.bogen.bA)] });
  steps.push({ status: "Bogen Ost", sagen: "Jetzt die andere Seite.", teile: [bogenStueck("Bogen Ost", bg, z0, bg.xm + luecke, bg.xr, w.bogen.dA, w.bogen.bA)] });
  steps.push({ status: "Bogenschluss", sagen: `Bogenschluss. Er drückt mit ${de(w.bogen.N)} Meganewton in den ${w.boden.fels ? "Fels" : "Boden"}.`, teile: [bogenStueck("Bogenscheitel", bg, z0, bg.xm - luecke - 1, bg.xm + luecke + 1, w.bogen.dA, w.bogen.bA)] });
  steps.push({ status: "Pfeiler", sagen: `${w.pfeiler.length} Pfeiler, hohl, oben Lager. Keiner ist gleich, der höchste hat ${de(w.maxPfeiler)} Meter.`, teile: pf });
  // Widerlager an beiden Hängen
  steps.push({ status: "Widerlager", sagen: "An beiden Hängen ein Widerlager.", teile: [w.x0 - 5, w.x1 + 5].map((x, i) => box(`Widerlager ${i ? "Ost" : "West"}`, [x, D - h - 3 + (h + 5) / 2 - 1, 0], [10, h + 5, B + 4], "grau", "beton")) });
  // Überbau im Taktschiebeverfahren: von West her Stück für Stück rübergeschoben
  const Lg = w.x1 - w.x0 + 8, xa = w.x0 - 4, nT = 4;
  for (let i = 0; i < nT; i++) {
    const a = xa + (Lg * i) / nT, e = xa + (Lg * (i + 1)) / nT, xm = (a + e) / 2;
    const teile = [box(`Hohlkasten Takt ${i + 1}`, [xm, D - h / 2 - 0.3, 0], [e - a, h - 0.6, B * 0.55], "grau", "beton"), ...[-1, 1].map((sz) => box(`Kragarm Takt ${i + 1}`, [xm, D - 0.55, sz * B * 0.36], [e - a, 0.5, B * 0.3], "grau", "beton"))];
    steps.push({ status: `Überbau Takt ${i + 1}`, sagen: i === 0 ? `Für ein Gerüst ist das Tal zu tief, also schiebe ich den Hohlkasten rüber: ${w.bau.takte} Takte à ${de(w.bau.takt)} Meter.` : i === nT - 1 ? "Angekommen am anderen Hang." : "", teile });
  }
  if (fahrbahn) steps.push({ status: "Fahrbahn", sagen: "Fahrbahn, Kappen und Geländer drauf.", teile: fahrbahn });
  return steps;
}

// ---------- Statik-Gruppen fürs Fenster ----------
export function statikBogen(w) {
  const g = w.bogen, z = (label, wert) => ({ label, wert });
  const pmax = w.pfeiler.reduce((a, p) => (p.H > (a?.H || 0) ? p : a), null);
  const mitPf = w.pfeiler.filter((p) => p.pfaehle);
  return [
    { titel: "Bogen", zeilen: [
      z("Spannweite / Stich", `${de(g.l, 1)} m / ${de(g.f, 1)} m (${g.stich})`), z("Kämpfer", `links ${de(g.zk, 1)} m NN, rechts ${de(g.zk, 1)} m NN`),
      z("Querschnitt", `Hohlkasten ${de(g.bA, 1)} × ${de(g.dA, 1)} m, Wände ${de(g.t * 100)} cm, C50/60`),
      z("Eigengewicht auf dem Bogen", `${de(g.g)} kN/m (Überbau ${de(w.gDeck)} kN/m)`), z("Verkehr", w.tandem.length ? `LM1: ${de(w.q)} kN/m + Doppelachsen ${w.tandem.map((a) => `2 × ${a}`).join(" / ")} kN (${de(w.tandem[0] / 10)} t je Achse)` : `${de(w.q)} kN/m`),
      z("Bogenschub H", `${de(g.H)} MN (im Betrieb ${de(g.Hk)} MN)`), z("Kämpferkraft N", `${de(g.N)} MN in den ${w.boden.fels ? "Fels" : "Boden"}, ${de(w.kaempfer.winkel)}° geneigt`),
      z("Druck im Beton", `${de(g.sigma, 1)} N/mm² – C50/60 hält ${de(g.fcd, 1)} N/mm² (${g.ausnutzung} %)`), z("Bogenbeton", `${de(g.beton)} m³ = ${de(g.tonnen)} t`),
    ] },
    { titel: "Pfeiler einzeln", zeilen: w.pfeiler.map((p) => z(`${p.name}${p.aufBogen ? " (auf dem Bogen)" : ""}`, `${de(p.H, 1)} m hoch, hohl ${de(p.a, 1)} × ${de(p.bq, 1)} m, Wand ${de(p.t * 100)} cm, ${de(p.Nd, 1)} MN${p.pfaehle ? `, ${p.pfaehle.anzahl} Pfähle` : ""}`)) },
    { titel: "Gründung", zeilen: [
      z("Baugrund", w.boden.name), z("Verfahren", w.boden.verfahren),
      z("Bohrpfahl", `Ø ${de(w.pfahl.d, 1)} m, ${de(w.pfahl.laenge)} m tief, Korb ${w.pfahl.stäbe} × Ø ${w.pfahl.stabD} mm, Wendel ${w.pfahl.wendel}`),
      z("Tragkraft je Pfahl", `${de(w.pfahl.Rd, 1)} MN (Spitze ${de(w.pfahl.spitze, 1)} + Mantel ${de(w.pfahl.mantel, 1)} MN, Sicherheit 1,4)`),
      ...(pmax?.pfaehle ? [z(`Höchster Pfeiler ${pmax.name}`, `${pmax.pfaehle.anzahl} Pfähle (${pmax.pfaehle.raster.join(" × ")}), Platte ${de(pmax.pfaehle.platte.laenge, 1)} × ${de(pmax.pfaehle.platte.breite, 1)} × ${de(pmax.pfaehle.platte.dicke, 1)} m, ${pmax.pfaehle.ausnutzung} % ausgelastet`)] : []),
      z("Pfähle gesamt", `${mitPf.reduce((s, p) => s + p.pfaehle.anzahl, 0)} Stück unter ${mitPf.length} Pfeilern`),
      z("Kämpferfundamente", `${de(w.kaempfer.breite, 1)} × ${de(w.kaempfer.laenge, 1)} m, ${de(w.kaempfer.dicke, 1)} m dick, je ${de(w.kaempfer.beton)} m³${w.kaempfer.pfaehle ? `, ${w.kaempfer.pfaehle} Pfähle` : " direkt auf dem Fels"}`),
    ] },
    { titel: "Temperatur, Lager und Bau", zeilen: [
      z("Sommer +30 K", `die Brücke wird ${de(w.temp.sommer)} cm länger`), z("Winter −35 K", `${de(w.temp.winter)} cm kürzer`),
      z("Lager", "fest im Bogenscheitel, auf allen Pfeilern Gleitlager – die Lager lassen sie gleiten"), z("Fahrbahnübergänge", `Lamellenübergang, ±${de(w.temp.jeEnde)} cm je Ende`),
      z("Überbau", `Spannbeton-Hohlkasten, ${de(w.bh, 1)} m hoch, ${w.nf} Felder à ${de(w.feld, 1)} m`), z("Bauverfahren", `Bogen im Freivorbau mit Hilfspylonen, Überbau im Taktschiebeverfahren (${w.bau.takte} Takte à ${w.bau.takt} m, ${w.bau.geruest})`),
      z("Beton", `${de(w.mengen.beton)} m³`), z("Stahl", `${de(w.mengen.stahl)} t Beton- und Spannstahl`), z("Kosten / Bauzeit", `ca. ${de(w.mengen.kosten, 1)} Mio. € / ca. ${w.mengen.bauzeit} Monate`),
    ] },
  ];
}

// ---------- Planmappe: fünf Plan-Blätter (weißes Papier wie im Ingenieurbüro) ----------
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const T = "#1f2b36", GRAU = "#6b7884", ROT = "#d23b2f", BLAU = "#2266cc", GRUEN = "#1f9d55";
const ln = (x1, y1, x2, y2, f = T, w = 1.4, extra = "") => `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${f}" stroke-width="${w}" ${extra}/>`;
const tx = (x, y, t, g = 12, a = "middle", f = T, extra = "") => `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" fill="${f}" font-size="${g}" text-anchor="${a}" ${extra}>${esc(t)}</text>`;
const pl = (pts, fill, stroke = T, w = 1.2, extra = "") => `<polyline points="${pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ")}" fill="${fill}" stroke="${stroke}" stroke-width="${w}" ${extra}/>`;
const pg = (pts, fill, stroke = T, w = 1.2, extra = "") => `<polygon points="${pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ")}" fill="${fill}" stroke="${stroke}" stroke-width="${w}" ${extra}/>`;
const masz = (x1, y1, x2, y2, t, dy = -5, g = 11) => `${ln(x1, y1, x2, y2, T, 0.9, 'marker-start="url(#m)" marker-end="url(#m)"')}${tx((x1 + x2) / 2, (y1 + y2) / 2 + dy, t, g)}`;
const pfeil = (x1, y1, x2, y2, f = ROT, w = 2.4) => ln(x1, y1, x2, y2, f, w, `marker-end="url(#p${f === ROT ? "r" : "b"})"`);
const kasten = (x, y, w, h, titel) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fff" stroke="${T}" stroke-width="1"/>${titel ? tx(x + 8, y + 15, titel, 11, "start", T, 'font-weight="700"') : ""}`;

function blatt(nr, n, titel, meta, inhalt) {
  const W = 1400, H = 900;
  const kopf = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" font-family="Helvetica,Arial,sans-serif">`
    + `<defs><marker id="m" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 2L10 5L0 8" fill="none" stroke="${T}" stroke-width="1.4"/></marker>`
    + `<marker id="pr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10z" fill="${ROT}"/></marker>`
    + `<marker id="pb" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10z" fill="${BLAU}"/></marker>`
    + `<pattern id="erde" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="9" stroke="#8c7b66" stroke-width="1"/></pattern>`
    + `<pattern id="fels" width="14" height="10" patternUnits="userSpaceOnUse"><path d="M0 10L7 0L14 10" fill="none" stroke="#9a8f80" stroke-width="0.8"/></pattern>`
    + `<pattern id="beton" width="6" height="6" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="0.7" fill="#9aa3ab"/><circle cx="5" cy="4.5" r="0.5" fill="#9aa3ab"/></pattern></defs>`
    + `<rect width="${W}" height="${H}" fill="#f8f8f4"/><rect x="14" y="14" width="${W - 28}" height="${H - 28}" fill="none" stroke="${T}" stroke-width="1.6"/>`
    + tx(30, 46, titel, 20, "start", T, 'font-weight="700"') + tx(30, 66, meta.untertitel || "", 12, "start", GRAU);
  const sf = `<g>${kasten(W - 430, H - 118, 416, 104, "")}`
    + ln(W - 430, H - 86, W - 14, H - 86, T, 1) + ln(W - 430, H - 52, W - 14, H - 52, T, 1) + ln(W - 220, H - 86, W - 220, H - 14, T, 1)
    + tx(W - 422, H - 96, `FRIDAY · Ingenieurbau · ${meta.projekt}`, 12, "start", T, 'font-weight="700"')
    + tx(W - 422, H - 64, `Ort: ${meta.ort || "–"}`, 10.5, "start") + tx(W - 212, H - 64, `Blatt ${nr} von ${n}`, 10.5, "start")
    + tx(W - 422, H - 30, `Gelände: ${meta.quelle}`, 9.5, "start", GRAU) + tx(W - 212, H - 30, `${meta.datum} · Lasten DIN EN 1991-2`, 9.5, "start", GRAU) + "</g>";
  return kopf + inhalt + sf + "</svg>";
}

/** Blatt 1 – Geländeschnitt / Längsschnitt mit Stationierung, Talbreite, Höhe, Kämpfern und Hangneigungen. */
function blattGelaende(tal, w, meta) {
  const bg = w.bogen, X0 = 70, X1 = 1330, zO = tal.deckZ + 25, zU = tal.zmin - 30;
  const sx = (X1 - X0) / (w.L + 120), sy = Math.min(sx * 2, 560 / (zO - zU)), ueber = sy / sx;
  const X = (x) => X0 + (x - w.x0 + 60) * sx, Y = (z) => 120 + (zO - z) * sy;
  const p = tal.profil;
  let s = "";
  s += pg([[X(p[0].x), Y(zU)], ...p.map((q) => [X(q.x), Y(q.z)]), [X(p[p.length - 1].x), Y(zU)]], `url(#${w.boden.fels ? "fels" : "erde"})`, "none");
  s += pl(p.map((q) => [X(q.x), Y(q.z)]), "none", "#5b4a36", 2.2);
  if (meta.fluss) { const xt = tal.xTief ?? 0; s += pg([[X(xt - 12), Y(tal.zmin + 0.5)], [X(xt + 12), Y(tal.zmin + 0.5)], [X(xt + 8), Y(tal.zmin - 2)], [X(xt - 8), Y(tal.zmin - 2)]], "#7fb2e8", BLAU, 1) + tx(X(xt), Y(tal.zmin) + 22, meta.fluss, 12, "middle", BLAU, 'font-style="italic"'); }
  // Fahrbahn
  s += ln(X(w.x0 - 5), Y(tal.deckZ), X(w.x1 + 5), Y(tal.deckZ), ROT, 2.6);
  s += tx(X(w.x0) + 4, Y(tal.deckZ) - 8, `Gradiente ${de(tal.deckZ, 1)} m NN`, 11, "start", ROT);
  // Bogen gestrichelt (Planung)
  let d = ""; for (let i = 0; i <= 50; i++) { const x = bg.xl + (bg.l * i) / 50; d += `${i ? "L" : "M"}${X(x).toFixed(1)} ${Y(bogenHoehe(bg, x)).toFixed(1)}`; }
  s += `<path d="${d}" fill="none" stroke="${BLAU}" stroke-width="1.6" stroke-dasharray="7 5"/>`;
  // Stationierung
  for (let st = 0; st <= w.L + 0.1; st += 100) { const x = w.x0 + st; s += ln(X(x), Y(zU) + 6, X(x), Y(zU) + 14, T, 1) + tx(X(x), Y(zU) + 28, `${Math.floor(st / 1000)}+${String(Math.round(st % 1000)).padStart(3, "0")}`, 10.5); }
  s += ln(X(w.x0), Y(zU) + 10, X(w.x1), Y(zU) + 10, T, 1);
  // Maße
  s += masz(X(w.x0), Y(zO) + 10, X(w.x1), Y(zO) + 10, `Talbreite von Hang zu Hang ${de(w.L, 1)} m`, -6, 13);
  const xt = tal.xTief ?? 0;
  s += masz(X(xt) + 40, Y(tal.deckZ), X(xt) + 40, Y(tal.zmin), "", 0) + tx(X(xt) + 48, (Y(tal.deckZ) + Y(tal.zmin)) / 2, `Höhe ${de(tal.deckZ - tal.zmin, 1)} m`, 13, "start", T, 'font-weight="700"');
  for (const [x, seite] of [[bg.xl, -1], [bg.xr, 1]]) {
    s += `<circle cx="${X(x).toFixed(1)}" cy="${Y(bg.zk).toFixed(1)}" r="5" fill="${BLAU}"/>`;
    s += tx(X(x) + seite * 10, Y(bg.zk) + 20, `Kämpfer ${seite < 0 ? "links" : "rechts"} ${de(bg.zk, 1)} m NN`, 11, seite < 0 ? "end" : "start", BLAU);
  }
  // Hangneigungen zwischen Widerlager und Kämpfer
  for (const [xa, xb, seite] of [[w.x0, bg.xl, -1], [bg.xr, w.x1, 1]]) {
    const dz = Math.abs(hoeheBei(tal, xb) - hoeheBei(tal, xa)), dx = Math.abs(xb - xa), n = dx / Math.max(1, dz);
    const xm = (xa + xb) / 2;
    s += tx(X(xm) + seite * 6, Y(hoeheBei(tal, xm)) - 12, `Hang 1 : ${de(n, 1)}`, 11.5, "middle", "#5b4a36", 'font-weight="700"');
  }
  s += tx(X(w.x0) - 4, Y(hoeheBei(tal, w.x0)) + 16, `Widerlager West ${de(hoeheBei(tal, w.x0), 1)} m NN`, 10.5, "start", GRAU);
  s += tx(X(w.x1) + 4, Y(hoeheBei(tal, w.x1)) + 16, `Widerlager Ost ${de(hoeheBei(tal, w.x1), 1)} m NN`, 10.5, "end", GRAU);
  s += tx(X0, 860, `Höhen ${de(ueber, 1)}-fach überhöht · Talsohle ${de(tal.zmin, 1)} m NN · Achse Richtung ${meta.achse}`, 11, "start", GRAU);
  return blatt(1, 5, "GELÄNDESCHNITT · LÄNGSSCHNITT IN DER BRÜCKENACHSE", { ...meta, untertitel: `Jeder Punkt vom Tal mit seiner Höhe – ${meta.quelle}` }, s);
}

/** Blatt 2 – Bogen mit Lasten: Eigengewicht, Verkehr LM1, Doppelachsen, H, V, N an den Kämpfern, Ausnutzung. */
function blattBogen(tal, w, meta) {
  const bg = w.bogen, X0 = 110, X1 = 900;
  const sx = (X1 - X0) / (bg.l * 1.25), xm = bg.xm, zTop = tal.deckZ + 10;
  const X = (x) => (X0 + X1) / 2 + (x - xm) * sx, Y = (z) => 230 + (zTop - z) * sx;
  let s = "";
  // Gelände dünn
  s += pl(tal.profil.filter((q) => Math.abs(q.x - xm) < bg.l * 0.62).map((q) => [X(q.x), Y(q.z)]), "none", "#8c7b66", 1.4);
  // Bogen (Ober- und Unterkante)
  for (const o of [bg.dA / 2, -bg.dA / 2]) { let d = ""; for (let i = 0; i <= 60; i++) { const x = bg.xl + (bg.l * i) / 60; d += `${i ? "L" : "M"}${X(x).toFixed(1)} ${Y(bogenHoehe(bg, x) + o).toFixed(1)}`; } s += `<path d="${d}" fill="none" stroke="${T}" stroke-width="1.8"/>`; }
  // Überbau + Pfeiler auf dem Bogen
  const xa = xm - bg.l * 0.62, xe = xm + bg.l * 0.62;
  s += ln(X(xa), Y(tal.deckZ), X(xe), Y(tal.deckZ), T, 3) + ln(X(xa), Y(w.unterkante), X(xe), Y(w.unterkante), T, 1.2);
  for (const p of w.pfeiler) if (p.x > xa && p.x < xe) s += ln(X(p.x), Y(w.unterkante), X(p.x), Y(p.fussZ), GRAU, 2);
  // Lasten oben: Eigengewicht g (gleichmäßig), Verkehr q, Doppelachsen
  const yl = Y(tal.deckZ) - 70;
  s += `<rect x="${X(xa).toFixed(1)}" y="${(yl - 18).toFixed(1)}" width="${(X(xe) - X(xa)).toFixed(1)}" height="18" fill="#f2d7d4" stroke="${ROT}" stroke-width="1"/>`;
  for (let x = xa; x <= xe; x += (xe - xa) / 24) s += pfeil(X(x), yl, X(x), Y(tal.deckZ) - 4, ROT, 1.2);
  s += tx(X(xa), yl - 26, `Eigengewicht g = ${de(w.gDeck)} kN/m (mit Bogen ${de(bg.g)} kN/m)`, 12, "start", ROT, 'font-weight="700"');
  s += tx(X(xe), yl - 26, `Verkehr LM1 q = ${de(w.q)} kN/m`, 12, "end", ROT, 'font-weight="700"');
  if (w.P) { s += pfeil(X(xm - 3), yl - 60, X(xm - 3), Y(tal.deckZ) - 4, ROT, 3.2) + pfeil(X(xm + 3), yl - 60, X(xm + 3), Y(tal.deckZ) - 4, ROT, 3.2) + tx(X(xm) + 14, yl - 64, w.tandem.length ? `Doppelachse 2 × ${w.tandem[0]} kN = ${w.tandem[0] / 10} t je Achse` : `Einzellasten ${de(w.P)} kN`, 11.5, "start", ROT); }
  // Kämpferkräfte
  for (const [x, sg] of [[bg.xl, -1], [bg.xr, 1]]) {
    const cx = X(x), cy = Y(bg.zk), L = 95, ang = Math.atan2(bg.V, bg.H);
    s += pfeil(cx, cy, cx + sg * L * Math.cos(ang), cy + L * Math.sin(ang), ROT, 3);
    s += pfeil(cx, cy, cx + sg * L, cy, BLAU, 1.6) + tx(cx + sg * (L + 6), cy + 4, `H = ${de(bg.H)} MN`, 11.5, sg < 0 ? "end" : "start", BLAU);
    s += tx(cx + sg * L * Math.cos(ang) + sg * 6, cy + L * Math.sin(ang) + 16, `N = ${de(bg.N)} MN`, 13, sg < 0 ? "end" : "start", ROT, 'font-weight="700"');
  }
  s += masz(X(bg.xl), Y(bg.zk) + 150, X(bg.xr), Y(bg.zk) + 150, `Bogen ${de(bg.l, 1)} m · Stich ${de(bg.f, 1)} m (${bg.stich})`, -6, 13);
  // Rechenkasten
  const kx = 1030, ky = 110;
  s += kasten(kx, ky, 340, 400, "NACHWEIS BOGEN (Kämpfer)");
  const zeilen = [
    ["Lasten", "1,35 G + 1,5 Q"], ["g + q", `${de(bg.g)} + ${de(w.q)} kN/m`], ["Doppelachsen", w.P ? `${de(w.P)} kN` : "–"],
    ["H = w·l²/(8f) + P·l/(4f)", `${de(bg.H)} MN`], ["V = w·l/2 + P/2", `${de(bg.V)} MN`], ["N = √(H² + V²)", `${de(bg.N)} MN`],
    ["Querschnitt", `${de(bg.bA, 1)} × ${de(bg.dA, 1)} m, t = ${de(bg.t * 100)} cm`], ["Fläche A", `${de(bg.A, 2)} m²`],
    ["σ = N / A", `${de(bg.sigma, 1)} N/mm²`], ["f_cd C50/60", `${de(bg.fcd, 1)} N/mm²`], ["Ausnutzung", `${bg.ausnutzung} %`], ["Bogenbeton", `${de(bg.tonnen)} t`],
  ];
  zeilen.forEach(([a, b], i) => { s += tx(kx + 10, ky + 40 + i * 26, a, 11.5, "start", GRAU) + tx(kx + 330, ky + 40 + i * 26, b, 12, "end", T, 'font-weight="700"'); });
  // Ausnutzungsbalken
  const by = ky + 360;
  s += `<rect x="${kx + 10}" y="${by}" width="320" height="16" fill="#e8ecef" stroke="${T}" stroke-width="0.8"/><rect x="${kx + 10}" y="${by}" width="${(3.2 * Math.min(100, bg.ausnutzung)).toFixed(1)}" height="16" fill="${bg.ausnutzung <= 80 ? GRUEN : ROT}"/>`;
  s += tx(kx + 170, by + 32, `${de(bg.tonnen)} t Beton – zu ${bg.ausnutzung} % ausgelastet, hält`, 11.5, "middle", bg.ausnutzung <= 100 ? GRUEN : ROT, 'font-weight="700"');
  return blatt(2, 5, "BOGEN · LASTEN UND KRÄFTE", { ...meta, untertitel: "Lastmodell 1 nach DIN EN 1991-2, Beton C50/60, Bogen als Stützlinie (Parabel)" }, s);
}

/** Blatt 3 – Gründung des höchsten Pfeilers: Grundriss Pfahlkopfplatte + Schnitt A-A mit Bewehrungskorb, hohlem Pfeiler, Lager. */
function blattGruendung(tal, w, meta) {
  const p = w.pfeiler.filter((x) => x.pfaehle).sort((a, b) => b.H - a.H)[0];
  let s = "";
  if (!p) return blatt(3, 5, "GRÜNDUNG", meta, tx(700, 450, "Alle Pfeiler stehen auf dem Bogen.", 18));
  const g = p.pfaehle, [c, r] = g.raster;
  // Grundriss
  const k = Math.min(380 / g.platte.laenge, 380 / g.platte.breite), gx = 90, gy = 150;
  const w0 = g.platte.laenge * k, h0 = g.platte.breite * k;
  s += tx(gx, gy - 34, `GRUNDRISS PFAHLKOPFPLATTE ${p.name}`, 13, "start", T, 'font-weight="700"');
  s += `<rect x="${gx}" y="${gy}" width="${w0.toFixed(1)}" height="${h0.toFixed(1)}" fill="#fff" stroke="${BLAU}" stroke-width="2"/>`;
  for (let i = 0; i < c; i++) for (let j = 0; j < r; j++) {
    const cx = gx + w0 / 2 + (i - (c - 1) / 2) * g.abstand * k, cy = gy + h0 / 2 + (j - (r - 1) / 2) * g.abstand * k;
    s += `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${(g.d / 2 * k).toFixed(1)}" fill="url(#beton)" stroke="${T}" stroke-width="1.6"/>`;
  }
  // Pfeilerumriss (hohl) im Grundriss
  const pa = p.a * k, pb = p.bq * k, pt = p.t * k;
  s += `<rect x="${(gx + w0 / 2 - pa / 2).toFixed(1)}" y="${(gy + h0 / 2 - pb / 2).toFixed(1)}" width="${pa.toFixed(1)}" height="${pb.toFixed(1)}" fill="none" stroke="${ROT}" stroke-width="1.4" stroke-dasharray="6 3"/>`;
  s += `<rect x="${(gx + w0 / 2 - pa / 2 + pt).toFixed(1)}" y="${(gy + h0 / 2 - pb / 2 + pt).toFixed(1)}" width="${(pa - 2 * pt).toFixed(1)}" height="${(pb - 2 * pt).toFixed(1)}" fill="none" stroke="${ROT}" stroke-width="1" stroke-dasharray="6 3"/>`;
  s += masz(gx, gy + h0 + 24, gx + w0, gy + h0 + 24, `${de(g.platte.laenge, 2)} m`, -6);
  s += masz(gx + w0 + 24, gy, gx + w0 + 24, gy + h0, "", 0) + tx(gx + w0 + 32, gy + h0 / 2, `${de(g.platte.breite, 2)} m`, 11, "start");
  const ax = gx + w0 / 2 - (c - 1) / 2 * g.abstand * k;
  s += masz(ax, gy - 6, ax + g.abstand * k, gy - 6, `${de(g.abstand, 2)} m`, -5);
  s += tx(gx, gy + h0 + 56, `${g.anzahl} Bohrpfähle Ø ${de(g.d, 2)} m (${c} × ${r}), verrohrt gebohrt`, 12, "start");
  s += ln(gx - 10, gy + h0 / 2, gx + w0 + 10, gy + h0 / 2, ROT, 1, 'stroke-dasharray="14 4 3 4"') + tx(gx - 14, gy + h0 / 2 + 4, "A", 13, "end", ROT, 'font-weight="700"') + tx(gx + w0 + 14, gy + h0 / 2 + 4, "A", 13, "start", ROT, 'font-weight="700"');
  // Schnitt A-A
  const sx0 = 640, sTop = 120, ks = Math.min(640 / (g.platte.laenge + 6), 600 / (g.laenge + g.platte.dicke + 14));
  const SX = (x) => sx0 + 330 + x * ks, SY = (y) => sTop + 120 + (-y) * ks; // y = 0 Oberkante Gelände
  s += tx(sx0, sTop - 0, `SCHNITT A-A · ${p.name} (${de(p.H, 1)} m hoch)`, 13, "start", T, 'font-weight="700"');
  s += `<rect x="${(sx0).toFixed(1)}" y="${SY(0).toFixed(1)}" width="680" height="${(SY(-g.laenge - g.platte.dicke - 6) - SY(0)).toFixed(1)}" fill="url(#${w.boden.fels ? "fels" : "erde"})" opacity="0.7"/>`;
  s += ln(sx0, SY(0), sx0 + 680, SY(0), "#5b4a36", 2);
  const yP = -0.5, yPu = yP - g.platte.dicke;
  s += `<rect x="${SX(-g.platte.laenge / 2).toFixed(1)}" y="${SY(yP).toFixed(1)}" width="${(g.platte.laenge * ks).toFixed(1)}" height="${(g.platte.dicke * ks).toFixed(1)}" fill="url(#beton)" stroke="${T}" stroke-width="1.6"/>`;
  for (let i = 0; i < c; i++) {
    const x = (i - (c - 1) / 2) * g.abstand;
    s += `<rect x="${SX(x - g.d / 2).toFixed(1)}" y="${SY(yPu).toFixed(1)}" width="${(g.d * ks).toFixed(1)}" height="${(g.laenge * ks).toFixed(1)}" fill="url(#beton)" stroke="${T}" stroke-width="1.4"/>`;
    for (const o of [-0.38, -0.13, 0.13, 0.38]) s += ln(SX(x + o * g.d * 1.6), SY(yP - 0.3), SX(x + o * g.d * 1.6), SY(yPu - g.laenge + 0.4), ROT, 0.8);
    for (let yy = yPu - 1; yy > yPu - g.laenge + 0.5; yy -= 1.5) s += ln(SX(x - g.d * 0.42), SY(yy), SX(x + g.d * 0.42), SY(yy - 0.3), ROT, 0.5);
  }
  // hohler Pfeiler oben (abgeschnitten) + Lager
  const ph = Math.max(4, Math.min(26, p.H, (SY(0) - sTop - 30) / ks));
  s += pg([[SX(-p.a / 2), SY(yP)], [SX(-p.a / 2), SY(ph)], [SX(p.a / 2), SY(ph)], [SX(p.a / 2), SY(yP)]], "url(#beton)", T, 1.6);
  s += `<rect x="${SX(-p.a / 2 + p.t).toFixed(1)}" y="${SY(ph - 1).toFixed(1)}" width="${((p.a - 2 * p.t) * ks).toFixed(1)}" height="${((ph - 1 - yP - 1) * ks).toFixed(1)}" fill="#f8f8f4" stroke="${T}" stroke-width="1"/>`;
  s += ln(SX(-p.a / 2 - 1), SY(ph + 0.8), SX(p.a / 2 + 1), SY(ph - 0.8), GRAU, 1, 'stroke-dasharray="4 3"') + tx(SX(p.a / 2) + 8, SY(ph) + 4, `… Pfeiler hohl, ${de(p.H, 1)} m, oben Lager`, 11, "start", GRAU);
  s += masz(SX(-g.platte.laenge / 2) - 30, SY(yPu), SX(-g.platte.laenge / 2) - 30, SY(yPu - g.laenge), "", 0) + tx(SX(-g.platte.laenge / 2) - 38, SY(yPu - g.laenge / 2), `${de(g.laenge)} m`, 12, "end", T, 'font-weight="700"');
  s += masz(SX(-g.platte.laenge / 2), SY(yPu - g.laenge) + 44, SX(g.platte.laenge / 2), SY(yPu - g.laenge) + 44, `Platte ${de(g.platte.laenge, 2)} m × ${de(g.platte.dicke, 1)} m`, -6);
  // Nachweis
  const kx = 90, ky = 640;
  s += kasten(kx, ky, 470, 200, "NACHWEIS BOHRPFÄHLE");
  [["Baugrund", w.boden.name], ["Verfahren", w.boden.verfahren.replace(/ –.*/, "")], ["Last im Pfeilerfuß", `${de(p.Nd, 1)} MN (+ Wind, Bremsen)`], ["Tragkraft je Pfahl", `${de(w.pfahl.Rd, 1)} MN (Spitze + Mantel, γ = 1,4)`], ["Kraft je Pfahl", `${de(g.jePfahl, 1)} MN → ${g.ausnutzung} % ausgelastet`], ["Bewehrungskorb", `${w.pfahl.stäbe} × Ø ${w.pfahl.stabD} mm, Wendel ${w.pfahl.wendel}`]]
    .forEach(([a, b], i) => { s += tx(kx + 10, ky + 42 + i * 26, a, 11.5, "start", GRAU) + tx(kx + 460, ky + 42 + i * 26, b, 11.5, "end", T, 'font-weight="700"'); });
  return blatt(3, 5, "GRÜNDUNG · BOHRPFÄHLE, PFAHLKOPFPLATTE, PFEILERFUSS", { ...meta, untertitel: `${w.boden.verfahren} · Stahlkorb rein, Beton von unten (Kontraktorverfahren)` }, s);
}

/** Blatt 4 – Pfeiler einzeln: Ansicht aller Pfeiler mit Höhen + Tabelle. */
function blattPfeiler(tal, w, meta) {
  const X0 = 60, X1 = 1340, sx = (X1 - X0) / (w.L + 40), zO = tal.deckZ + 8, zU = Math.min(...w.pfeiler.map((p) => p.fussZ)) - 8;
  const sy = Math.min(sx * 1.6, 330 / (zO - zU));
  const X = (x) => X0 + (x - w.x0 + 20) * sx, Y = (z) => 110 + (zO - z) * sy;
  let s = ln(X(w.x0), Y(tal.deckZ), X(w.x1), Y(tal.deckZ), T, 3) + ln(X(w.x0), Y(w.unterkante), X(w.x1), Y(w.unterkante), T, 1);
  s += `<clipPath id="oben"><rect x="0" y="0" width="1400" height="470"/></clipPath><g clip-path="url(#oben)">` + pl(tal.profil.map((q) => [X(q.x), Y(q.z)]), "none", "#8c7b66", 1.2) + "</g>";
  let d = ""; for (let i = 0; i <= 50; i++) { const x = w.bogen.xl + (w.bogen.l * i) / 50; d += `${i ? "L" : "M"}${X(x).toFixed(1)} ${Y(bogenHoehe(w.bogen, x)).toFixed(1)}`; }
  s += `<path d="${d}" fill="none" stroke="${GRAU}" stroke-width="5" opacity="0.6"/>`;
  const maxH = w.maxPfeiler;
  for (const p of w.pfeiler) {
    const bw = Math.max(4, p.a * sx);
    s += `<rect x="${(X(p.x) - bw / 2).toFixed(1)}" y="${Y(w.unterkante).toFixed(1)}" width="${bw.toFixed(1)}" height="${(Y(p.fussZ) - Y(w.unterkante)).toFixed(1)}" fill="${p.H === maxH ? "#f2d7d4" : "#e3e6e9"}" stroke="${p.H === maxH ? ROT : T}" stroke-width="1.2"/>`;
    s += tx(X(p.x), Y(w.unterkante) - 22, p.name, 10.5, "middle", T, 'font-weight="700"') + tx(X(p.x), Y(w.unterkante) - 9, `${de(p.H, 1)} m`, 10, "middle", p.H === maxH ? ROT : BLAU);
  }
  // Tabelle: je Spalte höchstens 13 Pfeiler, bei mehreren Spalten nur die wichtigsten Werte
  const ty = 500, proZeile = 20, jeSp = 13, spalten = Math.ceil(w.pfeiler.length / jeSp);
  const alle = [["Pfeiler", 70, (p) => p.name], ["steht auf", 100, (p) => (p.aufBogen ? "Bogen" : "Gelände")], ["Höhe", 80, (p) => `${de(p.H, 1)} m`], ["Querschnitt (hohl)", 150, (p) => `${de(p.a, 1)} × ${de(p.bq, 1)} m`], ["Wand", 70, (p) => `${de(p.t * 100)} cm`], ["Beton", 90, (p) => `${de(p.beton)} m³`], ["Last N_Ed", 100, (p) => `${de(p.Nd, 1)} MN`], ["Pfähle", 120, (p) => (p.pfaehle ? `${p.pfaehle.anzahl} × Ø 1,5 m` : "Sockel")]];
  const cols = spalten > 1 ? alle.filter(([n]) => !/Wand|Beton/.test(n)) : alle;
  const breit = (1280 - (spalten - 1) * 24) / spalten, sum = cols.reduce((a, c) => a + c[1], 0), f = Math.min(1.25, breit / sum), g = spalten > 2 ? 9.5 : 10.5;
  for (let sp = 0; sp < spalten; sp++) {
    const x0 = 60 + sp * (breit + 24);
    let x = x0;
    for (const [n, wd] of cols) { s += tx(x + 3, ty, n, g, "start", GRAU, 'font-weight="700"'); x += wd * f; }
    s += ln(x0, ty + 6, x0 + sum * f, ty + 6, T, 1);
    w.pfeiler.slice(sp * jeSp, (sp + 1) * jeSp).forEach((p, i) => {
      const y = ty + 24 + i * proZeile;
      let xx = x0; cols.forEach(([, wd, fn]) => { s += tx(xx + 3, y, fn(p), g, "start", p.H === maxH ? ROT : T); xx += wd * f; });
    });
  }
  return blatt(4, 5, "PFEILER EINZELN BEMESSEN", { ...meta, untertitel: `${w.pfeiler.length} Pfeiler, keiner ist gleich – der höchste hat ${de(maxH, 1)} m` }, s);
}

/** Blatt 5 – Überbau (Hohlkasten), Taktschiebeverfahren, Temperatur, Mengen. */
function blattUeberbau(tal, w, meta) {
  let s = "";
  // Hohlkasten-Querschnitt
  const B = w.B, h = w.bh, k = Math.min(560 / B, 200 / h), cx = 360, cy = 170;
  const X = (z) => cx + z * k, Y = (y) => cy - y * k;
  const bo = B / 2, bu = B * 0.22, kr = B * 0.27;
  s += tx(70, 120, `REGELQUERSCHNITT HOHLKASTEN · ${de(B, 2)} m breit, ${de(h, 2)} m hoch`, 13, "start", T, 'font-weight="700"');
  s += pg([[X(-bo), Y(0)], [X(bo), Y(0)], [X(bo), Y(-0.45)], [X(bo - kr + 0.6), Y(-0.6)], [X(bu), Y(-h)], [X(-bu), Y(-h)], [X(-bo + kr - 0.6), Y(-0.6)], [X(-bo), Y(-0.45)]], "url(#beton)", T, 1.6);
  s += pg([[X(-bo + kr + 0.3), Y(-0.75)], [X(bo - kr - 0.3), Y(-0.75)], [X(bu - 0.45), Y(-h + 0.45)], [X(-bu + 0.45), Y(-h + 0.45)]], "#f8f8f4", T, 1.2);
  for (let i = -3; i <= 3; i++) s += `<circle cx="${X(i * bu / 4).toFixed(1)}" cy="${Y(-h + 0.25).toFixed(1)}" r="2.6" fill="${ROT}"/>`;
  s += tx(X(0), Y(-h) + 18, "Spannglieder im Bodenblech", 10, "middle", ROT);
  s += masz(X(-bo), Y(0) - 16, X(bo), Y(0) - 16, `${de(B, 2)} m`, -5);
  s += masz(X(bo) + 22, Y(0), X(bo) + 22, Y(-h), "", 0) + tx(X(bo) + 30, Y(-h / 2), `${de(h, 2)} m`, 11, "start");
  // Taktschieben
  const ty = 420, x0 = 70, x1 = 1330, sx = (x1 - x0 - 200) / w.L;
  s += tx(x0, ty - 34, `TAKTSCHIEBEVERFAHREN · ${w.bau.takte} Takte à ${w.bau.takt} m – ${w.bau.geruest}`, 13, "start", T, 'font-weight="700"');
  s += `<rect x="${x0}" y="${ty}" width="150" height="34" fill="#e3e6e9" stroke="${T}"/>` + tx(x0 + 75, ty + 22, "Taktkeller", 11);
  const vor = w.L * 0.55;
  s += `<rect x="${x0 + 150}" y="${ty}" width="${(vor * sx).toFixed(1)}" height="20" fill="url(#beton)" stroke="${T}" stroke-width="1.4"/>`;
  s += pg([[x0 + 150 + vor * sx, ty + 3], [x0 + 150 + vor * sx + w.feld * 0.6 * sx, ty + 8], [x0 + 150 + vor * sx + w.feld * 0.6 * sx, ty + 12], [x0 + 150 + vor * sx, ty + 17]], "#c9d6e3", BLAU, 1.2);
  s += tx(x0 + 150 + vor * sx + w.feld * 0.3 * sx, ty - 6, "Vorbauschnabel (Stahl)", 10, "middle", BLAU);
  s += pfeil(x0 + 160, ty + 46, x0 + 300, ty + 46, BLAU, 2) + tx(x0 + 310, ty + 50, "schieben", 11, "start", BLAU);
  for (let i = 0; i < w.pfeiler.length; i++) { const px = x0 + 150 + (w.pfeiler[i].x - w.x0) * sx; if (px < x1 - 40) s += ln(px, ty + 20, px, ty + 90, GRAU, 2); }
  s += ln(x0 + 150, ty + 90, x1 - 50, ty + 90, "#8c7b66", 1);
  // Temperatur + Mengen
  const ky = 560;
  s += kasten(70, ky, 560, 270, "TEMPERATUR UND LAGER");
  [["Sommer (+30 K)", `+${de(w.temp.sommer)} cm länger`], ["Winter (−35 K)", `−${de(w.temp.winter)} cm kürzer`], ["Rechnung", `ΔL = α · ΔT · L = 10⁻⁵ · 30 · ${de(w.L)} m`], ["Festpunkt", "Bogenscheitel"], ["Pfeiler", "Gleitlager – die Lager lassen sie gleiten"], ["Fahrbahnübergänge", `Lamellen, ±${de(w.temp.jeEnde)} cm je Ende`], ["Verkehr", w.tandem.length ? `gerechnet mit ${w.tandem[0] / 10} Tonnen pro Achse` : "Menschengedränge 5 kN/m²"]]
    .forEach(([a, b], i) => { s += tx(80, ky + 44 + i * 30, a, 12, "start", GRAU) + tx(620, ky + 44 + i * 30, b, 12.5, "end", T, 'font-weight="700"'); });
  s += kasten(650, ky, 300, 270, "MENGEN");
  [["Beton gesamt", `${de(w.mengen.beton)} m³`], ["davon Bogen", `${de(w.mengen.betonBogen)} m³`], ["davon Pfeiler", `${de(w.mengen.betonPfeiler)} m³`], ["davon Gründung", `${de(w.mengen.betonGruend)} m³`], ["Stahl", `${de(w.mengen.stahl)} t`], ["Gewicht", `${de(w.mengen.gesamt)} t`], ["Kosten", `ca. ${de(w.mengen.kosten, 1)} Mio. €`], ["Bauzeit", `ca. ${w.mengen.bauzeit} Monate`]]
    .forEach(([a, b], i) => { s += tx(660, ky + 42 + i * 27, a, 12, "start", GRAU) + tx(940, ky + 42 + i * 27, b, 12.5, "end", T, 'font-weight="700"'); });
  return blatt(5, 5, "ÜBERBAU · BAUVERFAHREN · TEMPERATUR · MENGEN", { ...meta, untertitel: "Spannbeton-Hohlkasten, Durchlaufträger über alle Pfeiler" }, s);
}

/** Alle fünf Blätter. meta = { projekt, ort, quelle, datum, fluss, achse } */
export function planmappe(tal, w, meta) {
  const m = { quelle: "Copernicus-Höhenmodell", datum: new Date().toLocaleDateString("de-DE"), ...meta };
  return [
    { titel: "Geländeschnitt", svg: blattGelaende(tal, w, m) },
    { titel: "Bogen und Lasten", svg: blattBogen(tal, w, m) },
    { titel: "Gründung", svg: blattGruendung(tal, w, m) },
    { titel: "Pfeiler einzeln", svg: blattPfeiler(tal, w, m) },
    { titel: "Überbau und Mengen", svg: blattUeberbau(tal, w, m) },
  ];
}

/** Ansage wie im Video: zu jedem Plan-Blatt ein Satz, dann Bau, am Ende die Zahlen und die Frage nach dem Straßenbauamt. */
export function ansageBogen(tal, w, { fluss = "", ort = "", sekunden = 0 } = {}) {
  const g = w.bogen, pmax = w.pfeiler.reduce((a, p) => (p.H > (a?.H || 0) ? p : a), null);
  const mitPf = w.pfeiler.filter((p) => p.pfaehle).sort((a, b) => b.H - a.H)[0];
  const plan = [
    { blatt: 0, sagen: `Ich plane bei ${ort ? `${ort} ` : "deinem Punkt "}eine Brücke. Das Geländemodell habe ich: jeder Punkt vom Tal mit seiner Höhe${fluss ? `, unten ${fluss}` : ""}. Von Hang zu Hang ${de(w.L)} Meter, die Fahrbahn wäre ${de(tal.deckZ - tal.zmin)} Meter hoch.` },
    { blatt: 1, sagen: `Pfeiler bis ganz unten lasse ich in der Mitte lieber weg, ich spanne einen Bogen: ${de(g.l)} Meter weit, ${de(g.f)} Meter Stich. Gerechnet mit ${w.tandem.length ? `${w.tandem[0] / 10} Tonnen pro Achse` : "voller Last"}. Der Bogen drückt mit ${de(g.N)} Meganewton in den ${w.boden.fels ? "Fels" : "Boden"}, ${de(g.tonnen)} Tonnen Beton, zu ${g.ausnutzung} Prozent ausgelastet. Hält.` },
    { blatt: 2, sagen: `${w.boden.fels ? "Rammen geht im Fels nicht, also bohre ich" : "Ich bohre"} ${mitPf ? mitPf.pfaehle.anzahl : 9} Pfähle ${de(w.boden.pfahlL)} Meter tief, Stahlkorb rein, Beton von unten. Platte drauf, Pfeiler hohl, oben Lager.` },
    { blatt: 3, sagen: `Keiner der ${w.pfeiler.length} Pfeiler ist gleich, der höchste hat ${de(pmax?.H || 0)} Meter. Jeden rechne ich einzeln.` },
    { blatt: 4, sagen: `Im Sommer wird die Brücke ${de(w.temp.sommer)} Zentimeter länger, die Lager lassen sie gleiten. Den Hohlkasten schiebe ich in ${w.bau.takte} Takten rüber.` },
  ];
  const ende = `Fertig. Das ganze Werk: ${de(w.mengen.beton)} Kubikmeter Beton, dazu ${de(w.mengen.stahl)} Tonnen Stahl, ca. ${de(w.mengen.kosten, 1)} Millionen Euro. Ein Ingenieurbüro sitzt an so etwas Jahre. Ich habe ${sekunden && sekunden < 120 ? `${de(sekunden)} Sekunden` : "keine zwei Minuten"} gebraucht. Soll ich die Planmappe fürs Straßenbauamt fertig machen, Chef?`;
  return { start: plan[0].sagen, plan, ende };
}

export { r3 };
