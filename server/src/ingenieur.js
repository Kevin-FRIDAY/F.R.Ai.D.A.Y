// Fridays Rechenkern für alles, was sie baut: Lasten, Querschnitte, Nachweise.
// Jeder Nachweis ist „Einwirkung Ed gegen Widerstand Rd“ mit Ausnutzung in Prozent.
// Hält etwas nicht, verstärkt Friday das Bauteil und rechnet neu, so lange bis alles hält.
// Grundlagen (vereinfacht, aber mit echten Normwerten): EN 1990 (Teilsicherheiten),
// EN 1991-1-1 (Nutzlasten), EN 1991-1-4 mit deutschem Anhang (Wind), EN 1991-2 (Verkehr),
// EN 1992-1-1 (Stahlbeton), EN 1997-1 (Pfähle).

export const r1 = (v) => Math.round(v * 10) / 10;
export const r2 = (v) => Math.round(v * 100) / 100;
export const pct = (ed, rd) => Math.round((ed / Math.max(1e-9, rd)) * 100);

/** Beton nach EN 1992-1-1: fck, fcd = 0,85·fck/1,5, Ecm (N/mm² = MN/m²). */
export const BETON = {
  C30: { name: "C30/37", fck: 30, ecm: 33000 },
  C35: { name: "C35/45", fck: 35, ecm: 34000 },
  C50: { name: "C50/60", fck: 50, ecm: 37000 },
  C60: { name: "C60/75", fck: 60, ecm: 39000 },
  C80: { name: "C80/95", fck: 80, ecm: 42000 },
};
for (const b of Object.values(BETON)) b.fcd = r2((0.85 * b.fck) / 1.5);
export const STAHL = { name: "B500B", fyk: 500, fyd: r2(500 / 1.15), es: 200000 };
export const SPANNSTAHL = { name: "St 1660/1860", fpd: r2((0.9 * 1860) / 1.15) };
export const GAMMA = { G: 1.35, Q: 1.5, Ginf: 0.9, Gequ: 0.9, Qequ: 1.5, pfahl: 1.4, psiWind: 0.6, psiNutz: 0.7 };

/** Ein Nachweis. ok = Ausnutzung ≤ 100 %. */
export function nachweis(name, ed, rd, einheit = "", erklaerung = "") {
  const a = pct(ed, rd);
  return { name, ed: r2(ed), rd: r2(rd), einheit, ausnutzung: a, ok: a <= 100, erklaerung };
}

/**
 * Bemessen mit Verstärken: rechne(z) liefert { nachweise: [...] }, verstaerke(z, nachweis) ändert den Zustand.
 * Rückgabe: letzter Stand + Liste aller Verstärkungen (für die Ansage „hielt nicht, verstärkt“).
 */
export function bemesseBisEsHaelt(start, rechne, verstaerke, { max = 300, ziel = 100 } = {}) {
  let z = { ...start }, r = rechne(z);
  const verstaerkt = [], gesperrt = new Set();
  for (let i = 0; i < max; i++) {
    const schlecht = r.nachweise.filter((n) => n.ausnutzung > ziel && !gesperrt.has(n.name)).sort((a, b) => b.ausnutzung - a.ausnutzung)[0];
    if (!schlecht) break; // alles hält – oder der Rest lässt sich nicht weiter verstärken
    const vorher = schlecht.ausnutzung;
    const text = gesperrt.has(schlecht.name) ? null : verstaerke(z, schlecht);
    if (!text) { gesperrt.add(schlecht.name); if (r.nachweise.every((n) => n.ausnutzung <= ziel || gesperrt.has(n.name))) break; continue; }
    if (!verstaerkt.some((v) => v.nachweis === schlecht.name)) verstaerkt.push({ nachweis: schlecht.name, vorher, text });
    else verstaerkt.find((v) => v.nachweis === schlecht.name).text = text;
    r = rechne(z);
  }
  return { zustand: z, ...r, verstaerkt, haelt: r.nachweise.every((n) => n.ok) };
}

/** Knappster Nachweis (für Ansage und Fenster). */
export function knappster(nachweise) {
  return nachweise.reduce((a, n) => (n.ausnutzung > (a?.ausnutzung ?? -1) ? n : a), null);
}

/** Nachweise als Gruppe fürs Statik-Fenster. */
export function nachweisGruppe(nachweise, titel = "Nachweise") {
  return { titel, zeilen: nachweise.map((n) => ({ label: n.name, wert: `${n.ausnutzung} % ${n.ok ? "✓" : "✗"} – ${fmtZahl(n.ed)} von ${fmtZahl(n.rd)} ${n.einheit}`.trim() })) };
}
function fmtZahl(v) {
  const a = Math.abs(v), d = a >= 100 ? 0 : a >= 10 ? 1 : 2;
  return Number(v).toLocaleString("de-DE", { maximumFractionDigits: d, minimumFractionDigits: 0 });
}

// ---------- Wind (EN 1991-1-4, deutscher Anhang) ----------

/** Windzone grob nach Lage: Küste/Nordsee 4, Norddeutschland 3, Mitte 2, Süden 1; Berge eine Zone höher. */
export function windzone(lat = 51, hoeheNN = 50) {
  let z = lat > 54 ? 4 : lat > 53 ? 3 : lat > 49.5 ? 2 : 1;
  if (hoeheNN > 600) z = Math.min(4, z + 1);
  return z;
}
const QB = { 1: 0.32, 2: 0.39, 3: 0.47, 4: 0.56 }; // Basis-Geschwindigkeitsdruck kN/m²
const VB = { 1: 22.5, 2: 25, 3: 27.5, 4: 30 }; // m/s

/** Böengeschwindigkeitsdruck qp(z) in kN/m², Mischprofil Binnenland (DIN EN 1991-1-4/NA, Tab. NA.B.3). */
export function windDruck(z, zone = 2) {
  const qb = QB[zone] || QB[2];
  if (z <= 7) return 1.5 * qb;
  if (z <= 50) return 1.7 * qb * (z / 10) ** 0.37;
  return 2.1 * qb * (z / 10) ** 0.24;
}

/** Windkraft auf einen Körper der Breite b, Höhe H (Druck + Sog, cf). → { F kN, M kNm am Fuß, w kN/m Mittel } */
export function windAufTurm(b, H, zone = 2, cf = 1.3, dz = 2) {
  let F = 0, M = 0;
  for (let z = 0; z < H; z += dz) {
    const h = Math.min(dz, H - z), zm = z + h / 2, f = cf * windDruck(zm, zone) * b * h;
    F += f; M += f * zm;
  }
  return { F, M, w: F / H, qpOben: windDruck(H, zone), vb: VB[zone] || 25 };
}

// ---------- Baugrund und Pfähle (EN 1997-1) ----------

/**
 * Baugrund aus der Lage geschätzt (ohne Bohrung): Mittelgebirge/steile Hänge = Fels,
 * Flussaue/Küste = weicher Boden, sonst Sand/Kies.
 */
export function baugrundSchaetzen({ hoeheNN = 50, steil = 0, tiefe = 0, amWasser = false, kueste = false } = {}) {
  if (hoeheNN > 100 && (tiefe >= 40 || steil > 0.2)) return { art: "fels", fels: true, name: "Fels (Grauwacke und Tonschiefer, typisch fürs Mittelgebirge)", verfahren: "Bohrpfähle, verrohrt gebohrt – Rammen geht im Fels nicht", qb: 4000, qs: 150, pfahlL: 20, sohle: 3.0, steife: 300 };
  if (kueste || (amWasser && hoeheNN < 15)) return { art: "weich", fels: false, name: "Weicher Boden (Klei, Torf, darunter Sand)", verfahren: "Bohrpfähle durch die weiche Schicht bis in den tragfähigen Sand", qb: 2000, qs: 60, pfahlL: 30, sohle: 0.25, steife: 15 };
  return { art: "locker", fels: false, name: "Lockergestein (Sand, Kies, Lehm)", verfahren: "Bohrpfähle, verrohrt gebohrt (Rammen wäre möglich, aber laut und erschütternd)", qb: 2500, qs: 90, pfahlL: 25, sohle: 0.6, steife: 60 };
}

/** Ein Bohrpfahl Ø d, Länge L: Spitzendruck + Mantelreibung, Teilsicherheit 1,4. → MN */
export function pfahlTraglast(boden, d = 1.5, L = boden.pfahlL) {
  const spitze = (boden.qb * Math.PI * d * d) / 4, mantel = boden.qs * Math.PI * d * L;
  return { d, L, spitze: spitze / 1000, mantel: mantel / 1000, Rd: (spitze + mantel) / GAMMA.pfahl / 1000 };
}

export const GRUNDRISS = [[2, 2], [2, 3], [3, 3], [3, 4], [4, 4], [4, 5], [5, 5], [5, 6], [6, 6], [6, 7], [7, 7], [7, 8], [8, 8], [8, 9], [9, 9], [9, 10], [10, 10], [10, 12], [12, 12], [12, 14], [14, 14], [14, 16], [16, 16], [16, 18], [18, 18], [18, 20], [20, 20]];

/**
 * Pfahlgruppe unter Nd (MN) und Moment Md (MNm, um die schwache Achse):
 * Pfahlkraft = N/n + M·x/Σx², Abstand 3·d. Wächst, bis der höchstbelastete Pfahl hält.
 */
export function pfahlgruppe(Nd, Md, boden, { d = 1.5, L = boden.pfahlL, minA = 0, minB = 0 } = {}) {
  const pf = pfahlTraglast(boden, d, L), s = 3 * d;
  for (const [c, r] of GRUNDRISS) {
    const la = (c - 1) * s, lb = (r - 1) * s;
    if (la + d + 1 < minA * 0.6 && c * r < 200) continue; // Gruppe soll das Bauwerk tragen, nicht nur punktuell
    let sx2 = 0, xmax = lb / 2;
    for (let j = 0; j < r; j++) { const x = -lb / 2 + j * s; sx2 += c * x * x; }
    const n = c * r, Fmax = Nd / n + (sx2 > 0 ? (Md * xmax) / sx2 : Md), Fmin = Nd / n - (sx2 > 0 ? (Md * xmax) / sx2 : Md);
    if (Fmax <= pf.Rd || (c === 20 && r === 20)) {
      return { anzahl: n, raster: [c, r], d, laenge: L, abstand: s, platte: { laenge: r1(la + 2 * d), breite: r1(lb + 2 * d), dicke: r1(Math.max(1.5, d * 1.6)) }, jePfahl: r2(Fmax), zug: Fmin < 0 ? r2(-Fmin) : 0, Rd: r2(pf.Rd), ausnutzung: pct(Fmax, pf.Rd), nachweis: nachweis("Höchstbelasteter Pfahl", Fmax, pf.Rd, "MN") };
    }
  }
  return null;
}

// ---------- Stahlbeton-Bauteile ----------

/** Druckglied (Stütze/Pfeiler) mit Knicken, Modellstützenverfahren vereinfacht. a × b Vollquerschnitt oder hohl (t). */
export function druckglied(Nd, { a, b, t = 0, H, beton = BETON.C50, bewehrung = 0.02, eingespannt = true }) {
  const A = t ? a * b - (a - 2 * t) * (b - 2 * t) : a * b;
  const I = t ? (b * a ** 3 - (b - 2 * t) * (a - 2 * t) ** 3) / 12 : (b * a ** 3) / 12;
  const i = Math.sqrt(I / A), l0 = (eingespannt ? 2 : 1) * H, lambda = l0 / i;
  const knick = lambda <= 25 ? 1 : 1 / (1 + ((lambda - 25) / 75) ** 2);
  const Nrd = (beton.fcd * A * (1 - bewehrung) + STAHL.fyd * A * bewehrung) * knick; // MN
  return { A, I, lambda: r1(lambda), knick: r2(knick), Nrd, nachweis: nachweis(`Druck${knick < 0.98 ? " und Knicken" : ""}`, Nd, Nrd, "MN") };
}

/** Hohlkasten (Kern, Pfeiler) unter N und M: Randspannungen. → σmax, σmin in MN/m² */
export function hohlkastenSpannung(N, M, { a, b, t }) {
  const A = a * b - (a - 2 * t) * (b - 2 * t);
  const I = (b * a ** 3 - (b - 2 * t) * (a - 2 * t) ** 3) / 12;
  const W = I / (a / 2);
  return { A, I, W, max: N / A + M / W, min: N / A - M / W };
}

/** Kragarm-Verformung unter Gleichlast w (kN/m), Länge H, Biegesteifigkeit EI (MN·m²) → m. */
export function kragarmVerformung(w, H, EI) {
  return ((w / 1000) * H ** 4) / (8 * EI);
}

/** Eigenfrequenz eines Hochhauses (EN 1991-1-4, F.2): n1 = 46 / h. */
export const eigenfrequenz = (H) => 46 / H;

/** Längenänderung durch Temperatur (Beton/Stahl α = 1e-5/K) → cm */
export const temperaturDehnung = (L, dT) => r1(1e-5 * dT * L * 100);
