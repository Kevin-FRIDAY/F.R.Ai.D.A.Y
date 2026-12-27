// F.R.Ai.D.A.Y Einzelnes Windrad (v13.0.0) – zweiter Teil aus Kevins Windpark-Video: „Bau mir mal so ein einzelnes Windrad.“
// Kevin: „nicht nur kopieren – Friday soll wirklich rechnen: Tiefe, Wind, Strom, Simulationen, Belastbarkeit, Schrauben, Motor,
// Blätter und Gehäuse.“ Darum wird die Anlage hier für den echten Standort AUSGELEGT, nicht aus festen Werten zusammengesetzt:
//   Standort   → Wassertiefe und Windjahr vom zuletzt geplanten Park (windpark.js), Wellen vom Meeres-Wetterdienst
//                (Open-Meteo Marine, Wellenhöhe 2024); 50-Jahres-Wind und -Welle per Gumbel aus den Monats-Höchstwerten
//   Fundament  → Monopile: alle Durchmesser 7–11,5 m × Wandstärken; Welle mit Morison-Formel (Airy-Welle), Rotorschub,
//                Sturm auf stehende Anlage; Prüfung Spannung (S355, dickenabhängig), Beulen (D/t), Einbindetiefe (Broms, Sand),
//                Eigenfrequenz der ganzen Anlage (Rayleigh) zwischen 1P und 3P → leichteste passende Variante
//   Turm       → 4 Sektionen, Wandstärke je Sektion aus Biegemoment; Flanschschrauben M64/M72/M80, Anzahl aus Zugkraft je
//                Schraube (mit Abstützfaktor) und Platz auf dem Flansch → leichteste Lösung
//   Generator  → Direktantrieb: Drehmoment aus Leistung und Drehzahl, Luftspalt-Schub 50 kPa, Durchmesser × Länge → leichteste
//                Bauform bis 11 m (Transport); Magnete aus Polteilung
//   Blätter    → Holm aus Glasfaser oder Carbon, Gurtdicke so, dass die Blattspitze im Sturm den Turm nicht trifft
//   Dauertest  → Blattwurzel-Bolzen: Eigengewicht wechselt je Umdrehung, Wöhlerlinie EN 1993-1-9 (Kerbfall 50), Miner;
//                erst die Standard-Bolzen, dann die leichteste Variante, die 25 Jahre hält
//   Gehäuse    → Gondelverkleidung (GFK): Sturmdruck, Rippenabstand × Laminatdicke → leichteste
// Rechnet ohne Claude. Alles, was angezeigt wird, steht mit Rechenweg im Ergebnis.
import { letzterPlan, holePlan, ANLAGE } from "./windpark.js";
import { ANLAGE_LAND } from "./windsuche.js";
// v15.8.0: Nach dem Windpark baut Friday eine Anlage aus genau diesem Park vor (Kevin: „zeig, wie sie wenigstens ein
// Windrad baut“). An Land: 7-MW-Anlage auf einem Betonfundament (Flachgründung) statt Monopile, keine Wellen.

const UA = { "User-Agent": "F.R.Ai.D.A.Y/1.0 (privater Assistent)" };
let holen = (...a) => fetch(...a);
/** Nur für Tests. */
export function _setzeFetch(f) { holen = f || ((...a) => fetch(...a)); }

const norm = (t) => String(t || "").toLowerCase().replace(/[„“"!?.,:;()]/g, " ").replace(/-/g, " ").replace(/\s+/g, " ").trim();
const de = (n, d = 0) => Number(n).toLocaleString("de-DE", { minimumFractionDigits: d, maximumFractionDigits: d });

export function erkenne(text) {
  const t = norm(text);
  if (!/\b(windrad|windräder|windraeder|windkraftanlage|windturbine|windenergieanlage)\b/.test(t)) return false;
  if (/\bwind ?parks?\b/.test(t)) return false;
  return /\b(bau|baue|bauen|zeig|zeige|konstruier\w*|entwirf|mach|mache|erstell\w*|leg|lege)\b/.test(t);
}

const g = 9.81, RHO_W = 1025, RHO_L = 1.225, E_STAHL = 210e9, STAHL = 7850;
// Streckgrenze S355 nach Blechdicke (EN 10025-2)
const fyStahl = (t) => (t <= 0.016 ? 355 : t <= 0.04 ? 345 : t <= 0.063 ? 335 : t <= 0.08 ? 325 : t <= 0.1 ? 315 : 295) * 1e6;

// Gumbel (Momentenmethode) aus Höchstwerten je Monat → Wert mit `jahre` Wiederkehr
// Nur die 6 stärksten Monate (Sturmsaison) zählen, jeder steht für ein Halbjahr → Wiederkehr in Halbjahren
function gumbel(monate, jahre) {
  const maxima = monate.slice().sort((a, b) => b - a).slice(0, 6);
  const n = maxima.length, m = maxima.reduce((s, x) => s + x, 0) / n;
  const sd = Math.sqrt(maxima.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, n - 1));
  const beta = (sd * Math.sqrt(6)) / Math.PI, u = m - 0.5772 * beta;
  const T = jahre * 2;
  return u - beta * Math.log(-Math.log(1 - 1 / T));
}

// Wellen am Standort (Open-Meteo Marine, Jahr 2024): Höchstwerte je Monat
async function wellenJahr(lat, lon) {
  try {
    const u = `https://marine-api.open-meteo.com/v1/marine?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}&start_date=2024-01-01&end_date=2024-12-31&hourly=wave_height,wave_period`;
    const r = await holen(u, { headers: UA, signal: AbortSignal.timeout(15000) });
    const j = await r.json();
    const h = j?.hourly?.wave_height, p = j?.hourly?.wave_period;
    if (Array.isArray(h) && h.filter(Number.isFinite).length > 7000) {
      const pro = Math.floor(h.length / 12), max = [];
      let tBeiMax = 0, hMax = 0;
      for (let i = 0; i < 12; i++) {
        let x = 0;
        for (let k = i * pro; k < (i + 1) * pro; k++) if (Number.isFinite(h[k]) && h[k] > x) { x = h[k]; if (x > hMax) { hMax = x; tBeiMax = p?.[k] || 0; } }
        max.push(x);
      }
      return { max, tBeiMax, quelle: "Open-Meteo Marine, Wellenjahr 2024 am Standort" };
    }
  } catch { /* ohne Netz */ }
  // Ersatz: Monats-Höchstwerte eines typischen Jahres in der zentralen Deutschen Bucht (Messpfahl FINO1, gerundet)
  return { max: [6.8, 6.1, 5.2, 4.0, 3.2, 2.9, 3.0, 3.4, 4.6, 5.6, 6.4, 7.2], tBeiMax: 11.5, quelle: "typische Monats-Höchstwerte der Deutschen Bucht (Ersatz)" };
}

// Airy-Welle: Wellenzahl aus der Dispersion ω² = g·k·tanh(k·h)
function wellenzahl(T, h) { const w = (2 * Math.PI) / T; let k = (w * w) / g; for (let i = 0; i < 40; i++) k = (w * w) / (g * Math.tanh(k * h)); return k; }
// Morison: größte Kraft und Moment am Meeresboden für Pfahl D in Tiefe h, Welle H, Periode T
function morison(D, h, H, T) {
  const k = wellenzahl(T, h), w = (2 * Math.PI) / T, Cd = 1.0, Cm = 2.0;
  let best = { F: 0, M: 0 };
  for (let ph = 0; ph < 36; ph++) {
    const th = (ph / 36) * Math.PI * 2;
    let F = 0, M = 0;
    const n = 40, dz = h / n;
    for (let i = 0; i < n; i++) {
      const z = -h + (i + 0.5) * dz, f = Math.cosh(k * (z + h)) / Math.sinh(k * h);
      const u = (H / 2) * w * f * Math.cos(th), a = -(H / 2) * w * w * f * Math.sin(th);
      const q = 0.5 * RHO_W * Cd * D * u * Math.abs(u) + RHO_W * Cm * (Math.PI * D * D / 4) * a;
      F += q * dz; M += q * dz * (z + h);
    }
    if (Math.abs(M) > Math.abs(best.M)) best = { F: Math.abs(F), M: Math.abs(M) };
  }
  return best;
}

// Rayleigh-Eigenfrequenz eines eingespannten Kragarms (Abschnitte von unten nach oben: {l, EI, m pro m}) mit Kopfmasse
function eigenfrequenz(teile, kopf) {
  const pkt = []; let z = 0;
  for (const t of teile) { const n = Math.max(2, Math.round(t.l / 2)); for (let i = 0; i < n; i++) { pkt.push({ z: z + (i + 0.5) * t.l / n, dz: t.l / n, EI: t.EI, m: t.m * t.l / n }); } z += t.l; }
  const L = z; pkt.push({ z: L, dz: 0, EI: pkt[pkt.length - 1].EI, m: kopf });
  // Durchbiegung unter seitlichem Eigengewicht (m·g) – Momente, Krümmung, zweimal integrieren
  const n = pkt.length, M = new Float64Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let j = i; j < n; j++) s += pkt[j].m * g * (pkt[j].z - pkt[i].z); M[i] = s; }
  let phi = 0, y = 0; const Y = new Float64Array(n);
  for (let i = 0; i < n; i++) { const dz = pkt[i].dz || 0.01; phi += (M[i] / pkt[i].EI) * dz; y += phi * dz; Y[i] = y; }
  let a = 0, b = 0;
  for (let i = 0; i < n; i++) { a += pkt[i].m * g * Y[i]; b += pkt[i].m * Y[i] * Y[i]; }
  return Math.sqrt(a / b) / (2 * Math.PI);
}

export async function rechne(park = letzterPlan()) {
  const land = !!park?.land;
  const A = land ? ANLAGE_LAND : ANLAGE;
  const W = land ? 0 : Math.round(park?.mittelTiefe || 38);
  const lat = park?.wind?.mitte?.[0] ?? 54.9, lon = park?.wind?.mitte?.[1] ?? 6.1;
  const varianten = { fundament: 0, turm: 0, schrauben: 0, generator: 0, blaetter: 0, bolzen: 0, gehaeuse: 0 };

  // ---------------- Standort: 50-Jahres-Wind und -Welle
  const monatsWind = park?.wind?.monatsMax?.length === 12 ? park.wind.monatsMax : [27.5, 26.0, 24.0, 20.5, 18.5, 17.0, 18.0, 19.5, 22.5, 25.0, 27.0, 28.5];
  const vMittelJahr = park?.wind?.mittel || 10.4;
  const v50Stunde = gumbel(monatsWind, 50);
  const vRef = Math.max(40, Math.round(v50Stunde * 1.05 * 10) / 10); // 10-Minuten-Mittel (Stundenmittel × 1,05)
  const vBoee = Math.round(vRef * 1.4 * 10) / 10; // 3-Sekunden-Böe
  const wellen = land ? { max: Array(12).fill(0), tBeiMax: 0, quelle: "an Land keine Wellen" } : await wellenJahr(lat, lon);
  const hs50 = Math.round(gumbel(wellen.max, 50) * 10) / 10;
  const hMax = land ? 0 : Math.min(0.78 * W, 1.86 * hs50); // Einzelwelle, begrenzt durch Brechen (0,78 · Tiefe)
  const tWelle = land ? 0 : Math.max(wellen.tBeiMax || 0, 4.2 * Math.sqrt(hs50));

  // ---------------- Lasten aus der Luft (Rotor, Gondel)
  const flaecheRotor = Math.PI * (A.rotor / 2) ** 2;
  const schubNenn = 0.5 * RHO_L * flaecheRotor * A.nenn ** 2 * 0.8; // Ct ≈ 0,8 bei Nennwind
  const schubExtrem = schubNenn * 1.5;                              // Böe im Betrieb (extreme Turbulenz)
  const qSturm = 0.5 * RHO_L * vBoee ** 2;
  const fRotorSturm = qSturm * (3 * A.blatt * 1.6 * 1.0 + 20 * 9 * 1.2); // Blätter in Fahnenstellung + Gondel
  const kopfMasse = land ? 480e3 : 1017e3;                               // Rotor + Gondel (7-MW- bzw. 15-MW-Klasse)
  const nabeUeberGrund = W + A.nabe;
  const tpOben = land ? 1 : 25;                                          // an Land: Turm steht auf dem Fundamentsockel
  const turmLaenge = A.nabe - tpOben - 4;
  const drehzahl = land ? 9.5 : 7.56, drehMin = land ? 5.5 : 4.6;        // U/min (Nenn / kleinste)

  // ---------------- Fundament: Monopile – alle Varianten durchrechnen
  const f1P = (drehzahl / 60) * 1.1, f3P = ((3 * drehMin) / 60) * 0.9; // erlaubtes Fenster (weich-steif)
  let bestF = null; const verworfen = { spannung: 0, beulen: 0, frequenz: 0, kippen: 0, boden: 0 };
  for (let D = 7; !land && D <= 11.5001; D += 0.5) {
    const welle = morison(D, W, hMax, tWelle);
    const welleBetrieb = morison(D, W, hs50 * 0.6, tWelle * 0.85); // Betrieb bei kleinerer Welle
    for (let t = Math.ceil(D / 160 * 200) / 200; t <= D / 55; t += 0.005) {
      varianten.fundament++;
      const dT = Math.min(D, 10), tT = t * 0.75, dTop = 6.5;
      // Turmwind im Sturm (Mittel aus unten/oben)
      const fTurm = qSturm * 0.6 * ((dT + dTop) / 2) * turmLaenge;
      const Msturm = 1.35 * (fRotorSturm * nabeUeberGrund + fTurm * (W + tpOben + turmLaenge / 2)) + 1.35 * welle.M;
      const Mbetrieb = 1.35 * (schubExtrem * nabeUeberGrund) + 1.35 * welleBetrieb.M;
      const M = Math.max(Msturm, Mbetrieb), H = Math.max(1.35 * (fRotorSturm + fTurm) + 1.35 * welle.F, 1.35 * schubExtrem + 1.35 * welleBetrieb.F);
      const Wel = (Math.PI * D * D * t) / 4, Aq = Math.PI * D * t;
      const N = (kopfMasse + 900e3 + Aq * STAHL * (W + 60)) * g;
      const sigma = M / Wel + N / Aq;
      if (D / t > 120) { verworfen.beulen++; continue; }
      if (sigma > fyStahl(t) / 1.1) { verworfen.spannung++; continue; }
      // Einbindetiefe: Broms (starrer Pfahl in dichtem Sand, φ = 35°), Sicherheit 1,5, und mindestens 4,5 · D wegen Steifigkeit
      const Kp = Math.tan((45 + 35 / 2) * Math.PI / 180) ** 2, gam = 10e3, e = M / H;
      let Lb = 5; while (Lb < 90 && (0.5 * gam * D * Lb ** 3 * Kp) / (e + Lb) < 1.5 * H) Lb += 0.5;
      const L = Math.ceil(Math.max(Lb, 4.5 * D));
      // Eigenfrequenz: Einspannung im Boden 1,8 · T unter Grund (Matlock–Reese, n_h = 16 MN/m³)
      const I = (Math.PI * D ** 3 * t) / 8, Tbod = (E_STAHL * I / 16e6) ** 0.2;
      const mWasser = RHO_W * Math.PI * D * D / 4 * 2; // mitbewegtes Wasser außen + innen
      const teile = [
        { l: 1.8 * Tbod, EI: E_STAHL * I, m: Aq * STAHL },
        { l: W, EI: E_STAHL * I, m: Aq * STAHL + mWasser },
        { l: tpOben, EI: E_STAHL * I, m: Aq * STAHL * 1.15 },
        ...[0, 1, 2, 3].map((i) => { const d = dT - (dT - dTop) * ((i + 0.5) / 4), tt = tT * (1 - 0.15 * i); return { l: turmLaenge / 4, EI: E_STAHL * Math.PI * d ** 3 * tt / 8, m: Math.PI * d * tt * STAHL * 1.08 }; }),
      ];
      const f0 = eigenfrequenz(teile, kopfMasse);
      if (f0 < f1P || f0 > f3P) { verworfen.frequenz++; continue; }
      const masse = Aq * STAHL * (L + W + 5) / 1000;
      if (!bestF || masse < bestF.pfahlMasse) bestF = { D, wand: t, einbinde: L, Lbroms: Lb, Lsteif: 4.5 * D, pfahlLaenge: L + W + 5, pfahlMasse: masse, tpOben, H, M, e, sigma: sigma / 1e6, fy: fyStahl(t) / 1.1e6, f0, welle, dT, tT };
    }
  }
  // ---------------- An Land: Flachgründung (rundes Stahlbetonfundament) – Durchmesser × Dicke durchrechnen
  if (land) {
    const dT = 7.5, dTop = 4.5, BETON = 25, BODEN = 19, sigZul = 400; // kN/m³, kPa (Geschiebemergel, steif)
    const mTurm = Math.PI * ((dT + dTop) / 2) * 0.035 * turmLaenge * STAHL * 1.08; // Turm grob (35 mm Mittel)
    const fTurm = qSturm * 0.6 * ((dT + dTop) / 2) * turmLaenge;
    const Mk = fRotorSturm * (A.nabe + 3) + fTurm * (turmLaenge / 2 + 4);   // charakteristisch am Fundamentboden
    const Mb = schubExtrem * (A.nabe + 3);
    const M = 1.35 * Math.max(Mk, Mb), H = 1.35 * Math.max(fRotorSturm + fTurm, schubExtrem);
    for (let D = 16; D <= 36.0001; D += 0.5) for (let h = 2.4; h <= 4.2001; h += 0.2) {
      varianten.fundament++;
      const R = D / 2, Ab = Math.PI * R * R;
      const beton = Ab * h * 0.62 + Math.PI * 3.2 * 3.2 * 1.2;           // Teller mit schräger Oberseite + Sockel
      const G = beton * BETON + Ab * 0.6 * BODEN * 0.7;                   // Fundament + Erdauflast (kN)
      const N = (G * 1000 + (kopfMasse + mTurm) * g);                     // N
      const e = M / N;
      if (e > 0.59 * R) { verworfen.kippen++; continue; }               // klaffende Fuge höchstens bis zur Mitte
      const x = Math.min(0.999, e / R), Aeff = 2 * R * R * (Math.acos(x) - x * Math.sqrt(1 - x * x));
      const sigma = N / Aeff / 1000;                                      // kPa
      if (sigma > sigZul) { verworfen.boden++; continue; }
      if (!bestF || beton < bestF.beton) bestF = { art: "flach", D, hoehe: Math.round(h * 10) / 10, beton, stahl: beton * 0.11, e, eMax: 0.59 * R, sigma, sigZul, einbinde: Math.round((h + 0.6) * 10) / 10, tpOben, H, M, dT, tT: 0.04, wand: 0, pfahlLaenge: 0, pfahlMasse: 0 };
    }
    if (!bestF) throw new Error("Für diesen Boden passt kein Flachfundament – hier bräuchte es Pfähle.");
  }
  if (!bestF) throw new Error("Für diese Tiefe passt kein Monopile – hier bräuchte es ein Jacket-Fundament.");
  const F = bestF;

  // ---------------- Turm: 4 Sektionen, Wandstärke je Sektion, Flanschschrauben
  const dUnten = F.dT, dOben = land ? 4.5 : 6.5, sektion = turmLaenge / 4;
  // Zulässige Zusatzkraft je vorgespannter Schraube: 70 % der Vorspannkraft (0,7 · fub · As), Klasse 10.9
  const SCHRAUBEN = [{ name: "M64", d: 0.064, Ft: 0.49 * 1000e6 * 2676e-6, m: 26 }, { name: "M72", d: 0.072, Ft: 0.49 * 1000e6 * 3460e-6, m: 36 }, { name: "M80", d: 0.08, Ft: 0.49 * 1000e6 * 4344e-6, m: 48 }];
  const flansche = [], sektionen = [];
  let turmMasse = 0;
  for (let i = 0; i < 4; i++) {
    const z = tpOben + i * sektion, d = dUnten - (dUnten - dOben) * (i / 4), dMitte = dUnten - (dUnten - dOben) * ((i + 0.5) / 4);
    const hebelRotor = A.nabe - z, restTurm = turmLaenge - i * sektion;
    const Mz = 1.35 * Math.max(fRotorSturm * hebelRotor + qSturm * 0.6 * ((d + dOben) / 2) * restTurm * restTurm / 2, schubExtrem * hebelRotor);
    // Wandstärke: kleinste in 2-mm-Schritten, die Spannung und D/t ≤ 160 erfüllt
    let t = 0.02;
    while (t < 0.12 && ((Mz / (Math.PI * d * d * t / 4)) > fyStahl(t) / 1.1 || d / t > 160)) { t += 0.002; varianten.turm++; }
    varianten.turm++;
    const mSek = Math.PI * dMitte * t * sektion * STAHL * 1.08 / 1000;
    turmMasse += mSek;
    sektionen.push({ von: z, d, t, masse: mSek });
    // Flansch: Schraubenkraft = 4·M/(n·Dk) − G/n, Abstützfaktor 1,3; Platz: Abstand ≥ 3,7 · d auf dem Lochkreis
    const Dk = d - 0.25, G = (kopfMasse + (turmMasse * 0 + 0)) * g;
    let bestS = null;
    for (const s of SCHRAUBEN) for (const [art, reihen, extra] of [["L-Flansch", 1, 1], ["T-Flansch", 2, 1.35]]) {
      varianten.schrauben++;
      const n = Math.ceil(((4 * Mz) / Dk * 1.3 - G) / s.Ft);
      const platz = Math.floor((Math.PI * Dk) / (3 * s.d)) * reihen;
      if (n > platz) continue;
      const nn = Math.ceil(n / 4) * 4;
      const masse = nn * s.m * extra; // T-Flansch: zweiter Ring kostet Stahl
      if (!bestS || masse < bestS.masse) bestS = { ...s, n: nn, platz, art, masse };
    }
    if (!bestS) bestS = { ...SCHRAUBEN[2], n: Math.floor((Math.PI * Dk) / (3 * 0.08) / 4) * 8, platz: 0, art: "T-Flansch" };
    flansche.push({ hoehe: z, d, schrauben: bestS.n, groesse: bestS.name, art: bestS.art, kraft: Mz });
  }
  const schraubenTurm = flansche.reduce((s, f) => s + f.schrauben, 0);
  if (land) {
    // Eigenfrequenz Turm auf dem Fundament (Bodenfeder: Abminderung 8 %), Rayleigh
    const teile = sektionen.map((x, i) => { const d = dUnten - (dUnten - dOben) * ((i + 0.5) / 4); return { l: sektion, EI: E_STAHL * Math.PI * d ** 3 * x.t / 8, m: Math.PI * d * x.t * STAHL * 1.08 }; });
    F.f0 = eigenfrequenz(teile, kopfMasse) * 0.92;
    F.fOk = F.f0 >= f1P && F.f0 <= f3P;
  }

  // ---------------- Generator: Direktantrieb
  const wRot = (drehzahl * 2 * Math.PI) / 60;
  const moment = (A.mw * 1e6) / (0.96 * wRot); // Nm
  const schub = 50e3; // Luftspalt-Schubspannung (Pa), üblich bei Permanentmagnet-Direktantrieben
  let bestG = null;
  for (let D = 7; D <= 11.0001; D += 0.25) for (let L = 0.8; L <= 3.0001; L += 0.1) {
    varianten.generator++;
    const kann = 2 * Math.PI * (D / 2) ** 2 * L * schub;
    if (kann < moment) continue;
    const masse = 2000 * Math.PI * D * L + 100 * D ** 3; // aktive Teile (Kupfer, Blech, Magnete) + Tragstruktur, kg
    if (!bestG || masse < bestG.masse) bestG = { durchmesser: D, laenge: L, masse, kann };
  }
  const pole = Math.round((Math.PI * bestG.durchmesser) / 0.15 / 2) * 2; // Polteilung ≈ 15 cm
  const frequenz = (pole / 2) * drehzahl / 60;

  // ---------------- Blätter: Holm-Werkstoff und Gurtdicke aus Spitzen-Abstand zum Turm
  const abstandSpitze = 11 * Math.sin(6 * Math.PI / 180) * 0 + A.blatt * Math.sin((6 + 4) * Math.PI / 180) + 7; // Neigung 6° + Konus 4° + Gondelüberhang
  const lastBlatt = schubExtrem / 3;
  let bestB = null;
  for (const [werk, E, rho] of [["Glasfaser", 42e9, 1950], ["Carbon", 120e9, 1550]]) for (let tg = 0.02; tg <= 0.16; tg += 0.005) {
    varianten.blaetter++;
    const b = 1.2, h = 1.6; // Gurtbreite, Profilhöhe im mittleren Bereich
    const EI = 2 * E * b * tg * (h / 2) ** 2;
    const durchbiegung = (lastBlatt * A.blatt ** 3) / (8 * EI) * 1.35; // verteilte Last, Sicherheit 1,35
    if (durchbiegung > abstandSpitze / 1.1) continue;
    const masse = (2 * b * tg * A.blatt * 0.8 * rho + 42000) / 1000; // Gurte + Schale/Steg/Wurzel (t)
    if (!bestB || masse < bestB.masse) bestB = { werk, gurt: tg, durchbiegung, masse, abstandSpitze };
  }
  const blattMasse = Math.round(bestB.masse);

  // ---------------- Dauertest: Bolzen an der Blattwurzel
  const jahre = 25, umdrehungenJahr = drehzahl * 0.86 * 60 * 8760 * 0.95 * 0.88; // mittlere Drehzahl, Verfügbarkeit, Laufzeit
  const umdrehungen = umdrehungenJahr * jahre;
  const dMkante = 2 * blattMasse * 1000 * g * (A.blatt * 0.25); // Eigengewicht kippt je Umdrehung von + nach − (Schwerpunkt bei 25 %)
  const dMschlag = 0.35 * (schubNenn / 3) * (A.blatt * 0.7);       // Schlagrichtung: Windscherung, Turmvorstau, Schräganströmung je Umdrehung
  const dM = Math.hypot(dMkante, dMschlag);
  const wurzel = 5.2, lastanteil = 0.135, kat = 50, gMf = 1.35, dsigD = 0.737 * kat;
  // Wöhlerlinie bei wechselnden Lasten (EN 1993-1-9): Neigung 3 bis 5 Mio., dann Neigung 5 bis zur Abschneidegrenze bei 100 Mio.
  const dsigL = 0.549 * dsigD;
  const wechsel = (s) => { const x = s * gMf; return x >= dsigD ? 2e6 * (kat / x) ** 3 : x >= dsigL ? 5e6 * (dsigD / x) ** 5 : Infinity; };
  const BOLZEN = [{ name: "M36", d: 0.036, As: 817e-6 }, { name: "M42", d: 0.042, As: 1121e-6 }, { name: "M48", d: 0.048, As: 1473e-6 }];
  const bolzenRechnung = (b, reihen) => {
    const n = Math.floor((Math.PI * wurzel) / (3 * b.d) / 4) * 4 * reihen; // Abstand 3 · d je Reihe
    const dF = (4 * dM) / (n * wurzel);
    const dsig = (dF * lastanteil) / b.As / 1e6;
    const N = wechsel(dsig);
    return { ...b, reihen, n, dsig, N, jahre: N / umdrehungenJahr, masse: n * b.d * b.d * 2200 };
  };
  // Standard aus dem Katalog: eine Reihe M48 mit 128 Bolzen
  const standard = { ...bolzenRechnung(BOLZEN[2], 1), n: 128 };
  standard.dsig = ((4 * dM) / (128 * wurzel) * lastanteil) / BOLZEN[2].As / 1e6; standard.N = wechsel(standard.dsig); standard.jahre = standard.N / umdrehungenJahr;
  let bestBo = null;
  for (const b of BOLZEN) for (const reihen of [1, 2, 3]) {
    varianten.bolzen++;
    const x = bolzenRechnung(b, reihen);
    if (x.jahre < jahre) continue;
    if (!bestBo || x.masse < bestBo.masse) bestBo = x;
  }

  // ---------------- Gondel-Gehäuse (GFK-Verkleidung)
  const druck = qSturm * 1.5; // Sog an Kanten, cp ≈ 1,5
  const flaecheGondel = 2 * (20 * 9 + 20 * 10 + 9 * 10);
  let bestH = null;
  for (let rip = 0.8; rip <= 3.0001; rip += 0.2) {
    varianten.gehaeuse++;
    const sZul = 120e6 / 2.7; // GFK-Laminat, Alterung und Sicherheit
    const t = rip * Math.sqrt((0.5 * druck) / sZul); // Plattenbiegung, eingespannter langer Streifen
    const masse = (flaecheGondel * t * 1800 + (flaecheGondel / rip) * 9) / 1000; // Laminat + Rippen (9 kg/m)
    if (!bestH || masse < bestH.masse) bestH = { rippen: rip, dicke: t, masse, druck };
  }

  // ---------------- 50-Jahres-Sturm, Turmfuß
  const MturmFuss = 1.35 * (fRotorSturm * (A.nabe - tpOben) + qSturm * 0.6 * ((dUnten + dOben) / 2) * turmLaenge ** 2 / 2);
  const tFuss = sektionen[0].t, sigmaSturm = MturmFuss / (Math.PI * dUnten ** 2 * tFuss / 4) / 1e6, fy = fyStahl(tFuss) / 1.1e6;

  // ---------------- Park
  const anzahl = park?.anzahl || 133;
  const haushalte = park?.haushalte || anzahl * A.mw * 8760 * 0.46 * 1000 / 3500;
  const gesamt = Object.values(varianten).reduce((s, x) => s + x, 0);

  return {
    anlage: A, wasser: W, land, varianten, gesamt,
    standort: { lat, lon, vMittelJahr, v50Stunde, vRef, vBoee, hs50, hMax, tWelle, quelleWind: park?.wind?.quelle || "Windatlas Deutsche Bucht (Ersatz)", quelleWelle: wellen.quelle },
    park: park ? { id: park.id, gebiet: park.gebiet, anzahl, haushalte, twh: park.ertrag.twh, region: park.region?.name || null } : { anzahl, haushalte },
    fundament: { ...F, verworfen, f1P, f3P },
    turm: { laenge: turmLaenge, sektion, dUnten, dOben, flansche, sektionen, schrauben: schraubenTurm, masse: turmMasse },
    generator: { drehzahl, pole, frequenz, durchmesser: bestG.durchmesser, laenge: bestG.laenge, masse: bestG.masse / 1000, moment, schub },
    blaetter: { laenge: A.blatt, masse: blattMasse, bolzen: standard.n, werk: bestB.werk, gurt: bestB.gurt, durchbiegung: bestB.durchbiegung, abstandSpitze: bestB.abstandSpitze },
    sturm: { vMittel: vRef, vBoee, kmh: Math.round(vBoee * 3.6), moment: MturmFuss, sigma: sigmaSturm, fy, auslastung: sigmaSturm / fy },
    dauer: { jahre, umdrehungen, dsig: standard.dsig, nBruch: standard.N, jahreBruch: standard.jahre, kat, gMf, dsigD, dsigL, bolzen: standard.n, dM, dMkante, dMschlag },
    verstaerkt: { bolzen: bestBo.n, groesse: bestBo.name, reihen: bestBo.reihen, dsig: bestBo.dsig, dauerfest: !Number.isFinite(bestBo.N), jahre: Number.isFinite(bestBo.N) ? bestBo.jahre : null },
    gehaeuse: bestH,
  };
}

const zahl = (n, eins, viele) => (n === 1 ? eins : `${de(n)} ${viele}`);
export function ansage(r) {
  const f = r.fundament, s = r.standort, v = r.verstaerkt, d = r.dauer;
  const frequenz = f.fOk === false ? `Der hohe Turm schwingt mit ${de(f.f0, 2)} Hertz, die Regelung fährt zügig an dieser Drehzahl vorbei.` : `Die ganze Anlage schwingt mit ${de(f.f0, 2)} Hertz, genau zwischen Rotor- und Blattfrequenz.`;
  const haushalte = r.park.haushalte >= 1e6 ? `${de(r.park.haushalte / 1e6, 1)} Millionen Haushalte` : `${de(Math.round(r.park.haushalte / 100) * 100)} Haushalte`;
  const S = r.land ? [
    ["fundament", `Jetzt baue ich eine Anlage auf. Ich lege sie für den Standort aus: Sturm ${de(s.vRef)} Meter pro Sekunde, dafür rechne ich ${de(r.gesamt)} Varianten durch. Zuerst das Fundament: ${de(f.D, 1)} Meter Durchmesser, ${de(f.hoehe, 1)} Meter dick, ${de(f.beton)} Kubikmeter Beton und ${de(f.stahl)} Tonnen Stahl. So breit, dass der Sturm es nicht kippt.`],
    ["turm", `Darauf ${de(r.turm.laenge)} Meter Turm in 4 Teilen, zusammengehalten von ${de(r.turm.schrauben)} Schrauben. ${frequenz}`],
    ["generator", `Oben der Generator: Kupferwicklungen innen, außen drehen sich ${r.generator.pole} Magnete auf ${de(r.generator.durchmesser, 1)} Metern Durchmesser.`],
    ["blaetter", `Kein Getriebe. Drei Blätter mit Gurten aus ${r.blaetter.werk}, jedes ${de(r.blaetter.laenge, 1)} Meter lang und ${r.blaetter.masse} Tonnen schwer.`],
    ["sturm", `Jetzt der Test, ein 50-Jahres-Sturm: ${r.sturm.kmh} Sachen hält er, der Turm ist zu ${de(r.sturm.auslastung * 100)} Prozent ausgelastet.`],
    ["dauer", `Und 25 Jahre Dauerbetrieb, das sind ${de(d.umdrehungen / 1e6)} Millionen Umdrehungen: ${d.jahreBruch < 25 ? `Da reißen die ${d.bolzen} Bolzen an der Blattwurzel nach ${d.jahreBruch < 2 ? "gut einem Jahr" : `${de(d.jahreBruch, 1)} Jahren`}.` : `Die ${d.bolzen} Bolzen an der Blattwurzel halten das aus.`}`],
    ["verstaerkt", d.jahreBruch < 25
      ? `Also ${v.reihen > 1 ? `${zahl(v.reihen, "eine Reihe", "Reihen")}` : "andere Bolzen"}: ${v.bolzen} Bolzen ${v.groesse} je Blatt, ${v.dauerfest ? "jetzt halten sie dauerhaft" : `jetzt halten sie ${de(v.jahre)} Jahre`}.`
      : `Leichter geht es mit ${v.bolzen} Bolzen ${v.groesse} in ${zahl(v.reihen, "einer Reihe", "Reihen")}, die halten ${v.dauerfest ? "dauerhaft" : `${de(v.jahre)} Jahre`}.`],
    ["park", `Davon ${r.park.anzahl} Anlagen: Strom für ${haushalte}.`],
  ] : [
    ["fundament", `Ich lege das Windrad für den Standort aus: ${s.hs50 ? `50-Jahres-Welle ${de(s.hs50, 1)} Meter, ` : ""}Sturm ${de(s.vRef)} Meter pro Sekunde. Dafür rechne ich ${de(r.gesamt)} Varianten durch. Das Fundament: ein Stahlrohr mit ${de(f.D, 1)} Metern Durchmesser und ${de(f.wand * 1000)} Millimeter Wand. ${f.einbinde} Meter muss es in den Boden, sonst drückt es der Sturm schief.`],
    ["turm", `Darauf ${de(r.turm.laenge)} Meter Turm in 4 Teilen, zusammengehalten von ${de(r.turm.schrauben)} Schrauben. Die ganze Anlage schwingt mit ${de(f.f0, 2)} Hertz, genau zwischen Rotor- und Blattfrequenz.`],
    ["generator", `Oben der Generator: Kupferwicklungen innen, außen drehen sich ${r.generator.pole} Magnete auf ${de(r.generator.durchmesser, 1)} Metern Durchmesser.`],
    ["blaetter", `Kein Getriebe. Drei Blätter aus Glasfaser mit Gurten aus ${r.blaetter.werk}, jedes ${de(r.blaetter.laenge, 1)} Meter lang und ${r.blaetter.masse} Tonnen schwer.`],
    ["sturm", `Jetzt der Test, ein 50-Jahres-Sturm: ${r.sturm.kmh} Sachen hält er, der Turm ist zu ${de(r.sturm.auslastung * 100)} Prozent ausgelastet.`],
    ["dauer", `Aber 25 Jahre Dauerbetrieb, das sind ${de(d.umdrehungen / 1e6)} Millionen Umdrehungen: ${d.jahreBruch < 25 ? `Da reißen die ${d.bolzen} Bolzen an der Blattwurzel nach ${d.jahreBruch < 2 ? "gut einem Jahr" : `${de(d.jahreBruch, 1)} Jahren`}.` : `Die ${d.bolzen} Bolzen an der Blattwurzel halten das aus.`}`],
    ["verstaerkt", d.jahreBruch < 25
      ? `Also ${v.reihen > 1 ? `${zahl(v.reihen, "eine Reihe", "Reihen")}` : "andere Bolzen"}: ${v.bolzen} Bolzen ${v.groesse} je Blatt, ${v.dauerfest ? "jetzt halten sie dauerhaft" : `jetzt halten sie ${de(v.jahre)} Jahre`}.`
      : `Leichter geht es mit ${v.bolzen} Bolzen ${v.groesse} in ${zahl(v.reihen, "einer Reihe", "Reihen")}, die halten ${v.dauerfest ? "dauerhaft" : `${de(v.jahre)} Jahre`}.`],
    ["park", `Davon ${r.park.anzahl} Anlagen: Strom für ${haushalte}.`],
  ];
  return { text: S.map((x) => x[1]).join(" "), schritte: S.map(([art, satz]) => ({ art, start: satz.slice(0, 22) })) };
}

const ergebnisse = new Map();
export function holeWindrad(id) { return ergebnisse.get(String(id)) || null; }

/** v15.8.0: Eine Anlage aus einem fertigen Windpark-Plan aufbauen (nach der Windpark-Ansage). */
export async function fuerPark(planId) {
  const park = holePlan(planId);
  if (!park) return null;
  const r = await rechne(park);
  const a = ansage(r);
  r.id = Math.random().toString(36).slice(2, 10);
  r.schritte = a.schritte;
  ergebnisse.set(r.id, r);
  if (ergebnisse.size > 10) ergebnisse.delete(ergebnisse.keys().next().value);
  return { id: r.id, text: a.text };
}

export async function quickCommand(text) {
  if (!erkenne(text)) return null;
  let r;
  try { r = await rechne(); } catch (e) { return { answer: `Das Windrad kann ich so nicht auslegen: ${e.message}`, actions: [] }; }
  const a = ansage(r);
  r.id = Math.random().toString(36).slice(2, 10);
  r.schritte = a.schritte;
  ergebnisse.set(r.id, r);
  if (ergebnisse.size > 10) ergebnisse.delete(ergebnisse.keys().next().value);
  return { answer: a.text, actions: [`windrad:${r.id}`] };
}
