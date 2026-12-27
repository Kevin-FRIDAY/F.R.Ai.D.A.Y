// F.R.Ai.D.A.Y Solarpark-Planer – nach dem Muster des Windpark-Planers: „Friday, bau mir in Brandenburg einen Solarpark.“
// Ablauf (jeder Schritt wird angesagt und im Dashboard mit Karte und Rechenweg gezeigt):
//   1. Bestand: Solarparks in der Gegend (OpenStreetMap, live)
//   2. Sonne: echtes Wetterjahr 2024 (Open-Meteo/ERA5: Globalstrahlung, Direkt-/Diffusanteil, Temperatur)
//   3. Flächensuche: 10.000 Felder à 1 ha prüfen (Acker/Wiese, Abstand zu Wohnhäusern, Wald/Wasser/Schutzgebiete, Neigung,
//      Hangrichtung, EEG-Randstreifen an Autobahn/Bahn, Weg zum Umspannwerk) → beste zusammenhängende Fläche
//   4. Auslegung: Tausende Varianten (Ausrichtung, Neigung, Reihenabstand, Modultyp, Wechselrichter-Verhältnis) mit dem
//      ganzen Wetterjahr Stunde für Stunde, Reihenverschattung, Temperatur → günstigster Strompreis
//   5. Gestell: Wind- und Schneelast nach Eurocode am Standort, Pfosten-Profile × Abstände × Rammtiefe, Sturm-/Schneetest
//   6. Netz: Strings, Wechselrichter, Trafostationen, Kabel, Anschluss ans Umspannwerk
//   7. Kosten und Strompreis, Ertrag, Haushalte, CO₂
import {
  RAD, de, norm, klemm, zufall, saat, abstandM, huelle, kabelnetz, wetterJahr, sonnenstand, windzone, schneelast,
  strompreisCt, HAUSHALT_KWH, CO2_G_KWH, karte, hole,
} from "./kern.js";
import { landRaster, wachsen } from "./landraster.js";

export const MODULE = [
  { id: "perc", name: "Mono-PERC 450 W", sprech: "PERC-Module", wp: 450, flaeche: 2.08, gamma: -0.0035, bifazial: 0, preis: 0.095, voc: 49.5 },
  { id: "topcon", name: "TOPCon bifazial 580 W", sprech: "bifaziale TOPCon-Module", wp: 580, flaeche: 2.58, gamma: -0.0029, bifazial: 0.8, preis: 0.105, voc: 52.0 },
  { id: "hjt", name: "Heterojunction bifazial 620 W", sprech: "bifaziale Heterojunction-Module", wp: 620, flaeche: 2.69, gamma: -0.0024, bifazial: 0.9, preis: 0.125, voc: 51.0 },
];
// Gestell-Pfosten (kaltgewalzt, S350GD): Widerstandsmoment W (cm³), Gewicht (kg/m), Breite (m)
export const PROFILE = [
  { name: "C 100×50×2,5", W: 11.6, kg: 4.2, b: 0.10 },
  { name: "C 120×60×3,0", W: 19.8, kg: 5.9, b: 0.12 },
  { name: "Sigma 125×2,5", W: 22.5, kg: 5.6, b: 0.125 },
  { name: "Sigma 150×3,0", W: 33.8, kg: 7.5, b: 0.15 },
  { name: "Sigma 175×3,0", W: 43.0, kg: 8.4, b: 0.175 },
  { name: "IPE 140", W: 77.3, kg: 12.9, b: 0.14 },
];
// Regionen für „in Deutschland“: Friday nimmt die mit der meisten Sonne (echtes Jahr 2024)
const REGIONEN = [
  ["Lausitz (Brandenburg)", 51.75, 14.0], ["Altmark (Sachsen-Anhalt)", 52.6, 11.6], ["Börde bei Magdeburg", 52.05, 11.35],
  ["Niederbayern bei Straubing", 48.85, 12.6], ["Oberschwaben", 48.1, 9.6], ["Vorpommern", 53.9, 13.4], ["Rheinhessen", 49.85, 8.2], ["Nordsachsen", 51.45, 12.6],
];

export function erkenne(text) {
  const t = norm(text);
  if (!/\b(solar ?parks?|solarfeld|photovoltaik ?(park|anlage|freifl(ä|ae)che)|pv ?(park|anlage|freifl(ä|ae)che)|freifl(ä|ae)chen ?(anlage|solar|pv)|sonnenkraftwerk|solarkraftwerk)\b/.test(t)) return null;
  if (!/\b(bau|baue|bauen|plan|plane|planen|errichte|stell|stelle|leg|lege|mach|mache|zeig|zeige|wo|such|suche|find|finde|entwirf)\b/.test(t)) return null;
  if (/\b(dach|balkon|carport)\b/.test(t)) return null; // Dachanlage ist etwas anderes
  const mw = t.match(/(\d+(?:[.,]\d+)?)\s*(mw|megawatt)/);
  return { ok: true, mwp: mw ? klemm(parseFloat(mw[1].replace(",", ".")), 1, 300) : null };
}

// ---------------------------------------------------------------- Wetterjahr
export async function sonnenjahr(lat, lon) {
  try {
    const h = await wetterJahr(lat, lon, ["shortwave_radiation", "direct_normal_irradiance", "diffuse_radiation", "temperature_2m"]);
    const t0 = Date.parse(h.time[0] + ":00Z");
    const st = [];
    for (let i = 0; i < h.time.length; i++) st.push({ ms: t0 + i * 3600e3 - 1800e3, ghi: +h.shortwave_radiation[i] || 0, dni: +h.direct_normal_irradiance[i] || 0, dhi: +h.diffuse_radiation[i] || 0, t: Number.isFinite(+h.temperature_2m[i]) ? +h.temperature_2m[i] : 10 });
    return { stunden: st, quelle: "Open-Meteo (ERA5), Wetterjahr 2024, Stundenwerte" };
  } catch { /* kein Netz → Ersatzjahr */ }
  // Ersatz: klarer Himmel (Haurwitz) × Bewölkung, aufgeteilt nach Erbs; Jahressumme passend zur Breite (DWD-Mittel)
  const ziel = 1240 - (lat - 47.5) * 33, rnd = zufall(saat(`${lat.toFixed(1)}${lon.toFixed(1)}`)), st = [];
  const t0 = Date.UTC(2024, 0, 1);
  let summe = 0;
  for (let d = 0; d < 366; d++) {
    const wolke = 0.25 + 0.75 * rnd() ** 0.8;
    for (let h = 0; h < 24; h++) {
      const ms = t0 + (d * 24 + h) * 3600e3 + 1800e3, s = sonnenstand(lat, lon, ms);
      const cz = Math.sin(s.hoehe * RAD), ghi = cz > 0.02 ? 1098 * cz * Math.exp(-0.057 / cz) * wolke : 0;
      st.push({ ms, ghi, cz, t: 10 - 9 * Math.cos(((d - 20) / 366) * 2 * Math.PI) + 4 * Math.sin(((h - 9) / 24) * 2 * Math.PI) });
      summe += ghi;
    }
  }
  const f = (ziel * 1000) / summe;
  for (const s of st) {
    s.ghi *= f;
    const kt = s.cz > 0.02 ? s.ghi / (1361 * s.cz) : 0;
    const dAnteil = kt <= 0.22 ? 1 - 0.09 * kt : kt <= 0.8 ? 0.9511 - 0.1604 * kt + 4.388 * kt ** 2 - 16.638 * kt ** 3 + 12.336 * kt ** 4 : 0.165;
    s.dhi = s.ghi * dAnteil; s.dni = s.cz > 0.05 ? (s.ghi - s.dhi) / s.cz : 0;
  }
  return { stunden: st, quelle: `Ersatz-Wetterjahr (klarer Himmel × Bewölkung, ${Math.round(ziel)} kWh/m² wie DWD-Mittel)` };
}

/** Für „in Deutschland“: Jahressumme der Globalstrahlung aller Regionen in einem Abruf (Open-Meteo, Tageswerte 2024). */
async function besteRegion() {
  const la = REGIONEN.map((r) => r[1]).join(","), lo = REGIONEN.map((r) => r[2]).join(",");
  try {
    const r = await hole(`https://archive-api.open-meteo.com/v1/archive?latitude=${la}&longitude=${lo}&start_date=2024-01-01&end_date=2024-12-31&daily=shortwave_radiation_sum&timezone=UTC`, { timeout: 15000, maxAlterMs: 90 * 864e5 });
    const liste = Array.isArray(r.daten) ? r.daten : [r.daten];
    const werte = liste.map((d, i) => ({ name: REGIONEN[i][0], lat: REGIONEN[i][1], lon: REGIONEN[i][2], kwh: (d?.daily?.shortwave_radiation_sum || []).reduce((s, x) => s + (+x || 0), 0) / 3.6 }));
    if (werte.every((w) => w.kwh > 600)) return { regionen: werte.sort((a, b) => b.kwh - a.kwh), quelle: "Open-Meteo 2024" };
  } catch { /* Ersatz */ }
  const werte = REGIONEN.map(([name, lat, lon]) => ({ name, lat, lon, kwh: 1240 - (lat - 47.5) * 33 })).sort((a, b) => b.kwh - a.kwh);
  return { regionen: werte, quelle: "DWD-Mittel nach Breitengrad" };
}

// ---------------------------------------------------------------- Ertrag einer Variante (ganzes Jahr, Stunde für Stunde)
const ALBEDO = 0.2;
const VERLUSTE = { schmutz: 0.02, mismatch: 0.01, dcKabel: 0.01, wr: 0.017, ac: 0.012 };
const SYS = (1 - VERLUSTE.schmutz) * (1 - VERLUSTE.mismatch) * (1 - VERLUSTE.dcKabel) * (1 - VERLUSTE.wr) * (1 - VERLUSTE.ac);
const TISCH_L = 2 * 2.384 + 0.02; // zwei Module hochkant, Schräglänge in m

/** Strahlung auf die Modulfläche je Stunde (Direkt × Verschattung später, Diffus isotrop, Boden) für eine Ausrichtung. */
function ebeneStrahlung(sj, lat, lon, azimut, neigung) {
  const b = neigung * RAD, cb = Math.cos(b), sb = Math.sin(b), n = sj.stunden.length;
  const dir = new Float32Array(n), dif = new Float32Array(n), prof = new Float32Array(n), ghi = new Float32Array(n), temp = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const s = sj.stunden[i];
    if (s.ghi < 1) { prof[i] = -1; continue; }
    const p = sonnenstand(lat, lon, s.ms), h = p.hoehe * RAD;
    if (h <= 0) { dif[i] = s.dhi * (1 + cb) / 2; prof[i] = -1; ghi[i] = s.ghi; temp[i] = s.t; continue; }
    const ga = (p.azimut - azimut) * RAD;
    const cosTheta = Math.sin(h) * cb + Math.cos(h) * sb * Math.cos(ga);
    dir[i] = Math.max(0, s.dni * cosTheta);
    dif[i] = s.dhi * (1 + cb) / 2 + s.ghi * ALBEDO * (1 - cb) / 2;
    prof[i] = Math.cos(ga) > 0.01 ? Math.atan(Math.tan(h) / Math.cos(ga)) : Math.PI / 2; // Profilwinkel quer zur Reihe
    ghi[i] = s.ghi; temp[i] = s.t;
  }
  return { dir, dif, prof, ghi, temp, b };
}
/** kWh je kWp für eine Variante; Reihenverschattung nach Profilwinkel, Teilverschattung ×1,5 (Bypass-Dioden). */
function ertragJeKwp(E, gcr, modul, dcAc, ewDoppel = false) {
  const n = E.dir.length, sb = Math.sin(E.b), cb = Math.cos(E.b), p = TISCH_L / gcr;
  let summe = 0, schattenVerlust = 0, clipVerlust = 0, roh = 0;
  const grenze = 1000 / dcAc; // W je kWp, die der Wechselrichter abgeben kann
  for (let i = 0; i < n; i++) {
    const d = E.dir[i], f0 = E.dif[i];
    if (!d && !f0) continue;
    let fs = 0;
    if (E.prof[i] > 0) fs = klemm(1 - (p * Math.sin(E.prof[i])) / (TISCH_L * Math.sin(E.prof[i] + E.b)), 0, 1);
    const verschattet = Math.min(1, fs * 1.5);
    const himmel = 1 - gcr * (1 - cb) * 0.5; // Nachbarreihe verdeckt einen Teil des Himmels
    const rueck = modul.bifazial ? modul.bifazial * E.ghi[i] * ALBEDO * (1 - gcr) * 0.35 : 0;
    const poa = d * (1 - verschattet) + f0 * himmel + rueck;
    const ohne = d + f0 + rueck;
    const tz = E.temp[i] + (poa / 800) * 25;
    let w = poa * (1 + modul.gamma * (tz - 25)) * SYS;
    roh += ohne * (1 + modul.gamma * (tz - 25)) * SYS;
    if (w > grenze) { clipVerlust += w - grenze; w = grenze; }
    summe += w;
    schattenVerlust += d * verschattet;
  }
  const kwh = (summe / 1000) * (ewDoppel ? 0.5 : 1);
  return { kwh, schatten: roh > 0 ? 1 - summe / roh : 0, clip: summe > 0 ? clipVerlust / (summe + clipVerlust) : 0, schattenKwh: schattenVerlust / 1000 };
}

// Kosten je Variante (€/Wp bzw. €/ha) – Richtwerte deutscher Freiflächenanlagen 2025
function variantenKosten(v, modul) {
  const gestellJeWp = 0.055 + 0.0012 * Math.max(0, v.neigung - 15) + (v.ew ? 0.006 : 0);
  return { modul: modul.preis, gestell: gestellJeWp, wr: 0.045 / v.dcAc, bos: 0.12, flaecheHa: 0 };
}
function flaecheJeMWp(modul, gcr, neigung) {
  const modulM2 = 1e6 / modul.wp * modul.flaeche, grund = (modulM2 * Math.cos(neigung * RAD)) / (gcr * Math.cos(neigung * RAD)); // Reihenteilung auf dem Boden
  return (grund * 1.12) / 1e4; // + Wege, Zaunabstand, Trafostationen → ha je MWp
}

export function auslegen(sj, lat, lon) {
  const ergebnisse = [], ebenen = new Map();
  let gerechnet = 0;
  const neigungen = [10, 15, 20, 25, 30, 35], azimute = [150, 160, 170, 180, 190, 200, 210], gcrs = [0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 0.65], verh = [1.0, 1.1, 1.2, 1.3, 1.4];
  const varianten = [];
  for (const az of azimute) for (const ne of neigungen) varianten.push({ az, ne, ew: false });
  for (const ne of [10, 15, 20]) varianten.push({ az: 90, ne, ew: true });
  const zins = 0.055, jahre = 30;
  for (const o of varianten) {
    const key = `${o.az}|${o.ne}`;
    const E = ebenen.get(key) || ebeneStrahlung(sj, lat, lon, o.az, o.ne);
    ebenen.set(key, E);
    const E2 = o.ew ? ebeneStrahlung(sj, lat, lon, 270, o.ne) : null;
    for (const gcr of gcrs) for (const m of MODULE) for (const dcAc of verh) {
      gerechnet++;
      const gcrEff = o.ew ? Math.min(0.95, gcr * 1.6) : gcr; // Ost-West steht Rücken an Rücken, viel dichter
      let e = ertragJeKwp(E, gcrEff, m, dcAc, o.ew);
      if (o.ew) { const e2 = ertragJeKwp(E2, gcrEff, m, dcAc, true); e = { kwh: e.kwh + e2.kwh, schatten: (e.schatten + e2.schatten) / 2, clip: (e.clip + e2.clip) / 2 }; }
      const v = { azimut: o.az, neigung: o.ne, ew: o.ew, gcr: gcrEff, modul: m.id, dcAc };
      const k = variantenKosten(v, m), haJeMWp = flaecheJeMWp(m, gcrEff, o.ne);
      const investJeWp = k.modul + k.gestell + k.wr + k.bos + haJeMWp * 0.004; // Zaun/Wege/Erdarbeiten je ha ≈ 4 Ct/Wp je ha/MWp
      const betriebJeKwp = 11 + haJeMWp * 1.6; // Wartung 11 €/kWp + Pacht 1.600 €/ha
      const ct = strompreisCt({ investMio: investJeWp * 1e-3, betriebMio: betriebJeKwp * 1e-6, mwhJahr: e.kwh / 1000, zins, jahre, abbau: 0.004 });
      ergebnisse.push({ ...v, kwhKwp: e.kwh, schatten: e.schatten, clip: e.clip, haJeMWp, investJeWp, ct });
    }
  }
  ergebnisse.sort((a, b) => a.ct - b.ct);
  return { gerechnet, best: ergebnisse[0], top: ergebnisse.slice(0, 5), schlechteste: ergebnisse[ergebnisse.length - 1], zins, jahre };
}

// ---------------------------------------------------------------- Gestell: Wind, Schnee, Pfosten
export function gestellAuslegen({ lat, lon, hoeheM, neigung, tischBreite = 28.5 }) {
  const wz = windzone(lat, lon), sk = schneelast(hoeheM);
  const qb = (1.25 * wz.vb0 ** 2) / 2 / 1000; // kN/m²
  const qp = 1.7 * qb; // Mischprofil Binnenland, z ≤ 7 m (DIN EN 1991-1-4/NA, Anh. NA.B)
  const cf = 1.25 + (neigung / 30) * 0.35; // Kraftbeiwert freistehendes Pultdach, voll versperrt
  const L = TISCH_L, hNabe = 0.8 + (L * Math.sin(neigung * RAD)) / 2 + 0.3; // Hebelarm über Boden bis Lastmitte
  const snow = 0.8 * sk * Math.cos(neigung * RAD); // μ1 = 0,8
  const gEigen = 0.13; // kN/m² Module + Pfetten
  const phi = 32.5 * RAD, Kp = Math.tan(Math.PI / 4 + phi / 2) ** 2, gamma = 18, tau = 15; // mitteldichter Sand
  const fy = 350e3; // kN/m²
  const varianten = [];
  for (const pr of PROFILE) for (const s of [2.5, 3.0, 3.5, 4.0, 4.5, 5.0]) {
    const A = s * L; // Lasteinzugsfläche je Pfostenpaar → zwei Pfosten (vorne/hinten), Wind verteilt
    // Windkraft senkrecht zur Modulfläche, je Pfosten die Hälfte; waagerecht wirkt der Neigungsanteil + 10 % Schräganströmung
    const Fw = qp * cf * A, Fh = 1.5 * (Fw / 2) * (Math.sin(neigung * RAD) + 0.1);
    const M = Fh * hNabe; // Kragarm: eingespannt im Boden
    const sigma = M / (pr.W * 1e-6) / fy;
    const druck = (1.35 * gEigen + 1.5 * snow) * A / 2 + 1.5 * Fw * 0.5 * 0.5;
    const zug = Math.max(0, 1.5 * Fw * 0.5 * Math.cos(neigung * RAD) * 0.6 - 0.9 * gEigen * A / 2);
    // Rammtiefe: Broms (kurzer Pfahl, nichtbindiger Boden, 3·Kp) mit Sicherheit 1,4, Auszug über Mantelreibung
    let t = 1.0;
    for (; t <= 3.5; t += 0.1) {
      const Hu = (1.5 * gamma * pr.b * t ** 3 * Kp) / (hNabe + t), Zu = tau * 2 * (pr.b + 0.05) * 2 * t;
      if (Hu >= 1.4 * Fh && Zu >= 1.4 * zug) break;
    }
    const pfostenJeTisch = 2 * (Math.floor(tischBreite / s) + 1);
    const kgJeTisch = pfostenJeTisch * pr.kg * (hNabe + 0.6 + t);
    varianten.push({ profil: pr.name, abstand: s, rammtiefe: Math.round(t * 10) / 10, ausnutzung: sigma, druck, zug, Fh, M, pfostenJeTisch, kgJeTisch });
  }
  const ok = varianten.filter((v) => v.ausnutzung <= 1 && v.rammtiefe <= 3.4).sort((a, b) => a.kgJeTisch - b.kgJeTisch);
  const best = ok[0] || varianten.sort((a, b) => a.ausnutzung - b.ausnutzung)[0];
  // Belastungstest wie im Video: erst die leichteste Bauart (weitester Abstand, schwächstes Profil), die bricht, dann die gewählte
  const leicht = varianten.filter((v) => v.abstand === 5.0).sort((a, b) => a.kgJeTisch - b.kgJeTisch)[0];
  return { windzone: wz.zone, vb0: wz.vb0, qp, cf, sk, schnee: snow, varianten: varianten.length, best, leicht, kp: Kp };
}

// ---------------------------------------------------------------- Plan
export async function planen({ ort, mwp = null }) {
  const wunsch = mwp || 50;
  // Gegend: „in Deutschland“ → Region mit der meisten Sonne
  let region = null, gegend = ort;
  if (ort.deutschland) { region = await besteRegion(); gegend = { name: region.regionen[0].name, lat: region.regionen[0].lat, lon: region.regionen[0].lon }; }
  const [sj, R] = await Promise.all([sonnenjahr(gegend.lat, gegend.lon), landRaster(gegend.lat, gegend.lon, { halbM: 5000, zelle: 100 })]);
  const ghi = sj.stunden.reduce((s, x) => s + x.ghi, 0) / 1000;
  const aus = auslegen(sj, gegend.lat, gegend.lon), b = aus.best, modul = MODULE.find((m) => m.id === b.modul);

  // Flächensuche: Wert je Feld
  const { n, klasse, abstWohn, abstTrasse, neigung, richtung, umspann } = R;
  const zellen = n * n, zielHa = Math.ceil(wunsch * b.haJeMWp);
  const naechstesUW = (la, lo, minKV = 0) => umspann.filter((u) => u.kv >= minKV || (!u.kv && minKV <= 20)).map((u) => ({ ...u, d: abstandM([la, lo], [u.lat, u.lon]) })).sort((x, y) => x.d - y.d)[0] || null;
  const wert = new Float32Array(zellen);
  let geeignet = 0;
  const gruende = { wohn: 0, wald: 0, wasser: 0, schutz: 0, belegt: 0, steil: 0, nord: 0, abstand: 0 };
  for (let i = 0; i < zellen; i++) {
    const k = klasse[i];
    if (k !== 1) { wert[i] = -1e9; if (k === 2) gruende.wohn++; else if (k === 3) gruende.wald++; else if (k === 4) gruende.wasser++; else if (k === 5) gruende.schutz++; else if (k === 7) gruende.steil++; else if (k) gruende.belegt++; continue; }
    if (abstWohn[i] < 150) { wert[i] = -1e9; gruende.abstand++; continue; }
    const nordHang = neigung[i] * Math.cos((richtung[i] - 180) * RAD);
    if (nordHang < -5) { wert[i] = -1e9; gruende.nord++; continue; }
    geeignet++;
    wert[i] = 1 + 0.02 * nordHang - 0.01 * neigung[i] + (abstTrasse[i] <= 500 ? 0.25 : 0);
  }
  // Weg zum Umspannwerk: grob je Feld (nur Felder mit Wert), damit nahe Flächen gewinnen
  const uwLagen = umspann.map((u) => R.L.hin([u.lat, u.lon]));
  for (let i = 0; i < zellen; i++) if (wert[i] > -1e8 && uwLagen.length) {
    const [x, y] = R.zellMitte(i); let d = Infinity; for (const [ux, uy] of uwLagen) d = Math.min(d, Math.hypot(ux - x, uy - y));
    wert[i] -= Math.min(0.6, d / 1000 * 0.03);
  }
  // Startfelder: die besten, mindestens 800 m auseinander → je eine Fläche wachsen lassen und vergleichen
  const reihen = Array.from({ length: zellen }, (_, i) => i).filter((i) => wert[i] > -1e8).sort((a, c) => wert[c] - wert[a]);
  const starts = [];
  for (const i of reihen) { if (starts.length >= 30) break; const [x, y] = R.zellMitte(i); if (starts.every((j) => { const [a, c] = R.zellMitte(j); return Math.hypot(a - x, c - y) > 800; })) starts.push(i); }
  if (!starts.length) throw new Error(`In der Gegend um ${gegend.name} ist keine freie Fläche ohne Wald, Wasser, Schutzgebiet und Wohnhäuser.`);
  let beste = null;
  for (const s of starts) {
    const felder = wachsen(R, s, zielHa, wert);
    const mittel = felder.reduce((q, i) => q + wert[i], 0) / felder.length;
    const g = felder.length / zielHa;
    const punkte = mittel * Math.min(1, g) ** 2;
    if (!beste || punkte > beste.punkte) beste = { felder, mittel, punkte, start: s };
  }
  const felder = beste.felder;
  const ha = felder.length * (R.zelle * R.zelle) / 1e4;
  const mwpPark = Math.min(wunsch, ha / b.haJeMWp);
  const lagen = felder.map((i) => R.L.zurueck(R.zellMitte(i)));
  const mitte = [lagen.reduce((s, p) => s + p[0], 0) / lagen.length, lagen.reduce((s, p) => s + p[1], 0) / lagen.length];
  const hoeheMitte = felder.reduce((s, i) => s + R.hoehe[i], 0) / felder.length;
  const neigMittel = felder.reduce((s, i) => s + neigung[i], 0) / felder.length;
  const eeg = felder.filter((i) => abstTrasse[i] <= 500).length / felder.length;
  const umriss = huelle(felder.flatMap((i) => { const [x, y] = R.zellMitte(i), h = R.zelle / 2; return [[x - h, y - h], [x + h, y - h], [x + h, y + h], [x - h, y + h]]; })).map((p) => R.L.zurueck(p));

  // Gestell
  const gs = gestellAuslegen({ lat: mitte[0], lon: mitte[1], hoeheM: hoeheMitte, neigung: b.neigung });
  const module = Math.round((mwpPark * 1e6) / modul.wp);
  const moduleJeTisch = 50, tische = Math.ceil(module / moduleJeTisch), pfosten = tische * gs.best.pfostenJeTisch;
  const stahlT = (tische * gs.best.kgJeTisch * 2.1) / 1000; // Pfosten + Riegel/Pfetten/Streben (Faktor 2,1)

  // Elektrik: Strings, Wechselrichter, Trafostationen
  const proString = Math.floor(1500 / (modul.voc * 1.12)); // 1.500 V bei −20 °C (Voc +12 %)
  const strings = Math.ceil(module / proString);
  const acMW = mwpPark / b.dcAc, wrKVA = 350, wr = Math.ceil((acMW * 1000) / wrKVA);
  const stationen = Math.max(1, Math.ceil(acMW / 3.5));
  // Stationen: Felder in Streifen teilen (entlang der längeren Seite), je Streifen eine Station in der Mitte
  const xs = felder.map((i) => R.zellMitte(i));
  const breitX = Math.max(...xs.map((p) => p[0])) - Math.min(...xs.map((p) => p[0])), breitY = Math.max(...xs.map((p) => p[1])) - Math.min(...xs.map((p) => p[1]));
  const achse = breitX >= breitY ? 0 : 1;
  const sortiert = [...xs].sort((p, q) => p[achse] - q[achse]);
  const st = [];
  for (let k = 0; k < stationen; k++) { const teil = sortiert.slice(Math.floor(k * sortiert.length / stationen), Math.floor((k + 1) * sortiert.length / stationen)); if (teil.length) st.push([teil.reduce((s, p) => s + p[0], 0) / teil.length, teil.reduce((s, p) => s + p[1], 0) / teil.length]); }
  // Netzanschluss: > 20 MW eigenes Umspannwerk (110/20 kV) und Leitung zum nächsten 110-kV-Umspannwerk
  const hv = mwpPark / b.dcAc > 20;
  const uw = naechstesUW(mitte[0], mitte[1], hv ? 110 : 0);
  const uwLokal = uw ? R.L.hin([uw.lat, uw.lon]) : null;
  const uebergabe = uwLokal ? xs.reduce((m, p) => (Math.hypot(p[0] - uwLokal[0], p[1] - uwLokal[1]) < Math.hypot(m[0] - uwLokal[0], m[1] - uwLokal[1]) ? p : m), xs[0]) : xs[0];
  const netz = kabelnetz([uebergabe, ...st]);
  const leitungKm = uw ? (uw.d / 1000) * 1.3 : 3; // Trasse 30 % länger als Luftlinie
  const mskabel = hv ? 1 : Math.ceil(acMW / 9); // 20-kV-Kabel tragen je ~9 MW
  const dcKm = (strings * 2 * 120) / 1000; // je String hin und zurück ~120 m zum Wechselrichter
  const zaunKm = umriss.reduce((s, p, i) => s + abstandM(p, umriss[(i + 1) % umriss.length]), 0) / 1000 * 1.15;

  // Kosten (Mio. €)
  const kWp = mwpPark * 1000;
  const kosten = {
    module: (module * modul.wp * modul.preis) / 1e6,
    gestell: stahlT * 1650 / 1e6 + pfosten * 28 / 1e6,
    wechselrichter: (acMW * 1000 * 45) / 1e6,
    kabel: (dcKm * 1000 * 2.4 + (netz.laenge / 1000) * 1000 * 85 * mskabel) / 1e6,
    trafostationen: stationen * 0.21,
    netzanschluss: hv ? 6.5 + leitungKm * 1.2 : leitungKm * 0.32 * mskabel,
    bau: (kWp * 62) / 1e6 + zaunKm * 1000 * 38 / 1e6,
    planung: 0,
  };
  kosten.planung = Object.values(kosten).reduce((s, x) => s + x, 0) * 0.06;
  const invest = Object.values(kosten).reduce((s, x) => s + x, 0);
  const mwhJahr = (b.kwhKwp * kWp) / 1000;
  const betrieb = (kWp * 11 + ha * 1600) / 1e6;
  const ct = strompreisCt({ investMio: invest, betriebMio: betrieb, mwhJahr, zins: aus.zins, jahre: aus.jahre, abbau: 0.004 });
  const haushalte = (mwhJahr * 1000) / HAUSHALT_KWH, co2 = (mwhJahr * CO2_G_KWH) / 1e3; // t

  // Bestand in der Gegend
  const solar = R.kraftwerke.filter((k) => k.quelle === "solar");
  const solarMW = solar.reduce((s, k) => s + (k.mw || 0), 0);

  const plan = {
    typ: "solarpark", titel: "Solarpark", ort: { ...ort }, gegend: { name: gegend.name, lat: gegend.lat, lon: gegend.lon }, region,
    raster: { n, zelle: R.zelle, halbM: R.halbM, mitte: R.mitte, klasse: Array.from(klasse, (k, i) => (wert[i] > -1e8 ? 1 : k === 1 ? 8 : k)).join(""), osm: R.osm, gelaende: R.gelaende },
    felder, umriss, mitte, ha, mwp: mwpPark, wunschMwp: wunsch, eeg, hoehe: hoeheMitte, neigMittel,
    suche: { felder: zellen, geeignet, gruende, kandidaten: starts.length },
    sonne: { ghi, quelle: sj.quelle },
    auslegung: { gerechnet: aus.gerechnet, best: b, top: aus.top, schlechteste: aus.schlechteste, modul },
    gestell: gs, module, tische, pfosten, stahlT, strings, proString, wr, acMW, stationen: st.map((p) => R.L.zurueck(p)),
    uebergabe: R.L.zurueck(uebergabe), uw, hv, leitungKm, mskabel, kabelKanten: netz.kanten, dcKm, zaunKm,
    bestand: { anzahl: solar.length, mw: solarMW, liste: solar.slice(0, 200).map((k) => ({ lat: k.lat, lon: k.lon, mw: k.mw })) },
    umspannwerke: umspann.slice(0, 80),
    kosten: { teile: kosten, gesamt: invest, jeKwp: (invest * 1e6) / kWp, betrieb, ct, zins: aus.zins, jahre: aus.jahre },
    ertrag: { mwh: mwhJahr, kwhKwp: b.kwhKwp, haushalte, co2 },
    layout: { pitch: TISCH_L / b.gcr, tisch: TISCH_L * Math.cos(b.neigung * RAD), azimut: b.azimut, ew: b.ew },
  };
  plan.schritte = schritte(plan);
  return plan;
}

const pz = (x, d = 0) => `${de(x * 100, d)} %`;
function schritte(p) {
  const b = p.auslegung.best, m = p.auslegung.modul, g = p.gestell, k = p.kosten, t = k.teile;
  const ortName = p.region ? `${p.gegend.name}` : p.gegend.name;
  const gr = p.suche.gruende;
  const testLeicht = g.leicht, testBest = g.best;
  return [
    { art: "bestand", ansicht: "globus", satz: p.bestand.anzahl ? `Okay Boss. Rund um ${ortName} stehen schon ${de(p.bestand.anzahl)} Solarparks${p.bestand.mw ? ` mit zusammen ${de(p.bestand.mw)} Megawatt` : ""}.` : `Okay Boss. Rund um ${ortName} steht laut OpenStreetMap noch kein Solarpark.`,
      karte: karte("Solarparks in der Gegend", de(p.bestand.anzahl), { zeilen: [["Leistung bekannt", p.bestand.mw ? `${de(p.bestand.mw)} MW` : "–"], ["Umkreis", "25 km"], ["Umspannwerke", de(p.umspannwerke.length)]], quelle: "OpenStreetMap (power=plant, plant:source=solar), gerade abgefragt" }) },
    { art: "sonne", ansicht: "globus", satz: `Die Sonne liefert dort ${de(p.sonne.ghi)} Kilowattstunden pro Quadratmeter im Jahr${p.region ? `, das ist die sonnigste von ${p.region.regionen.length} geprüften Gegenden` : ""}.`,
      karte: karte("Sonne im Jahr", `${de(p.sonne.ghi)} kWh/m²`, { zeilen: (p.region ? p.region.regionen.slice(0, 4).map((r) => [r.name, `${de(r.kwh)} kWh/m²`]) : [["Ort", p.gegend.name], ["Höhe", `${de(p.hoehe)} m`]]), quelle: p.sonne.quelle, seite: "rechts" }) },
    { art: "suche", ansicht: "nah", ausschnitt: "gebiet", satz: `Ich prüfe ${de(p.suche.felder)} Felder à einen Hektar: Wohnhäuser, Wald, Wasser, Schutzgebiete, Hangneigung und den Weg zum Umspannwerk.`,
      karte: karte("Flächensuche", `${de(p.suche.felder)} Felder`, { zeilen: [["geeignet", de(p.suche.geeignet)], ["Wohngebiet / zu nah dran", `${de(gr.wohn)} / ${de(gr.abstand)}`], ["Wald", de(gr.wald)], ["Wasser, Feuchtgebiet", de(gr.wasser)], ["Schutzgebiet", de(gr.schutz)], ["zu steil / Nordhang", `${de(gr.steil)} / ${de(gr.nord)}`]], quelle: `${p.raster.osm ? "OpenStreetMap-Flächen" : "ohne OSM (nur Gelände)"} · Höhen: AWS Terrain Tiles · 150 m Abstand zu Wohngebieten` }) },
    { art: "flaeche", ansicht: "nah", satz: `Am besten ist eine Fläche mit ${de(p.ha)} Hektar${p.eeg > 0.3 ? `, ${pz(p.eeg)} davon im EEG-Streifen an Autobahn oder Bahn` : ""}${p.uw ? `, ${de(p.uw.d / 1000, 1)} Kilometer bis zum Umspannwerk` : ""}.`,
      karte: karte("Beste Fläche", `${de(p.ha)} ha`, { zeilen: [["verglichene Flächen", de(p.suche.kandidaten)], ["Höhe / Neigung", `${de(p.hoehe)} m / ${de(p.neigMittel, 1)}°`], ["im EEG-Randstreifen (500 m)", pz(p.eeg)], ["Umspannwerk", p.uw ? `${de(p.uw.d / 1000, 1)} km${p.uw.kv ? ` · ${de(p.uw.kv)} kV` : ""}` : "nicht in OSM"]], quelle: "Wert je Feld: Hangrichtung, Neigung, EEG-Streifen, Netzweg · Fläche wächst vom besten Feld aus" }) },
    { art: "auslegung", ansicht: "nah", satz: `Ich rechne ${de(p.auslegung.gerechnet)} Varianten Stunde für Stunde durch. Am günstigsten: ${b.ew ? "Ost-West" : `nach ${b.azimut === 180 ? "Süden" : `${b.azimut} Grad`}`}, ${b.neigung} Grad Neigung, ${m.sprech}.`,
      karte: karte("Auslegung", `${de(p.auslegung.gerechnet)} Varianten`, { zeilen: [["Ausrichtung / Neigung", `${b.ew ? "Ost-West" : `${b.azimut}°`} / ${b.neigung}°`], ["Modul", m.name], ["Reihenabstand", `${de(p.layout.pitch, 1)} m (Belegung ${pz(b.gcr)})`], ["DC/AC-Verhältnis", de(b.dcAc, 1)], ["Ertrag", `${de(b.kwhKwp)} kWh/kWp`], ["Reihenschatten / Abregelung", `${pz(b.schatten, 1)} / ${pz(b.clip, 1)}`]], seite: "rechts",
        rechnung: [`Strahlung auf Modul = Direkt × cos θ × (1 − Schatten) + Diffus × (1 + cos β)/2 + Boden 20 %`, `Zelltemperatur = Luft + Strahlung/800 × 25 K, ${de(m.gamma * 100, 2)} %/K`, `bester Preis ${de(b.ct, 2)} ct · schlechteste Variante ${de(p.auslegung.schlechteste.ct, 2)} ct`], quelle: "8.784 Stunden des Wetterjahrs je Variante" }) },
    { art: "gestell", ansicht: "nah", satz: `Jetzt der Belastungstest: Bei Windzone ${g.windzone} und ${de(g.sk, 2)} Kilonewton Schnee bricht der leichteste Pfosten mit ${pz(testLeicht.ausnutzung)} Auslastung. Ich nehme ${testBest.profil.replace(/×.*$/, "")}-Pfosten, alle ${de(testBest.abstand, 1)} Meter, ${de(testBest.rammtiefe, 1)} Meter tief gerammt.`,
      karte: karte("Gestell und Belastung", testBest.profil, { zeilen: [["Wind (Zone " + g.windzone + ")", `vb ${de(g.vb0, 1)} m/s · qp ${de(g.qp, 2)} kN/m²`], ["Schnee", `${de(g.sk, 2)} kN/m² Boden`], ["Pfostenabstand / Rammtiefe", `${de(testBest.abstand, 1)} m / ${de(testBest.rammtiefe, 1)} m`], ["Pfosten / Stahl", `${de(p.pfosten)} / ${de(p.stahlT)} t`], ["geprüfte Bauarten", de(g.varianten)]],
        test: [{ name: `Sturm + Schnee · ${testLeicht.profil}, ${de(testLeicht.abstand, 1)} m`, wert: testLeicht.ausnutzung, ok: testLeicht.ausnutzung <= 1 }, { name: `Sturm + Schnee · ${testBest.profil}, ${de(testBest.abstand, 1)} m`, wert: testBest.ausnutzung, ok: testBest.ausnutzung <= 1 }],
        rechnung: [`Moment = 1,5 × Wind × Hebel ${de(testBest.M, 1)} kNm → Spannung / 350 N/mm² = ${pz(testBest.ausnutzung)}`, `Rammtiefe nach Broms (Sand, φ 32,5°): Widerstand ≥ 1,4 × Last`], quelle: "DIN EN 1991-1-4/NA (Wind), 1991-1-3/NA (Schnee), S350GD" }) },
    { art: "netz", ansicht: "nah", satz: `${de(p.module)} Module in ${de(p.strings)} Strängen gehen auf ${de(p.wr)} Wechselrichter und ${p.stationen.length} Trafostationen${p.hv ? `, dazu ein eigenes Umspannwerk und ${de(p.leitungKm, 1)} Kilometer Kabel zum Netz` : `, ${de(p.leitungKm, 1)} Kilometer Kabel zum Netz`}.`,
      karte: karte("Technik", `${de(p.mwp, 1)} MWp`, { zeilen: [["Module", de(p.module)], ["Tische / Strings", `${de(p.tische)} / ${de(p.strings)} à ${p.proString}`], ["Wechselrichter", `${de(p.wr)} × 350 kVA`], ["Trafostationen", `${p.stationen.length} × 3,5 MVA`], ["Kabel DC / Netz", `${de(p.dcKm)} km / ${de(p.leitungKm, 1)} km`], ["Zaun", `${de(p.zaunKm, 1)} km`]], seite: "rechts", quelle: `String: 1.500 V ÷ (${de(m.voc, 1)} V × 1,12 bei −20 °C)` }) },
    { art: "kosten", ansicht: "nah", satz: `Alles zusammen, mit Netzanschluss, Kabeln und Bau, kostet ${de(k.gesamt, 1)} Millionen Euro, ${de(k.jeKwp)} Euro pro Kilowatt. Damit kommt der Strom auf ${de(k.ct, 1)} Cent pro Kilowattstunde.`,
      karte: karte("Kosten", `${de(k.gesamt, 1)} Mio €`, { balken: [["Module", t.module], ["Gestell", t.gestell], ["Wechselrichter", t.wechselrichter], ["Kabel", t.kabel], ["Trafostationen", t.trafostationen], ["Netzanschluss", t.netzanschluss], ["Bau, Zaun", t.bau], ["Planung", t.planung]].map(([a, v]) => [a, v, v / k.gesamt, `${de(v, 1)} Mio €`]),
        zeilen: [["je kW", `${de(k.jeKwp)} €`], ["Betrieb + Pacht", `${de(k.betrieb, 2)} Mio €/J.`], ["Strompreis", `${de(k.ct, 1)} ct/kWh`]], rechnung: [`(Invest × Annuität ${de(k.zins * 100, 1)} %/${k.jahre} J. + Betrieb) ÷ Ertrag (−0,4 %/J.)`], quelle: "Richtpreise Freifläche Deutschland 2025" }) },
    { art: "ertrag", ansicht: "nah", satz: `Der Park liefert ${de(p.ertrag.mwh / 1000, 1)} Gigawattstunden im Jahr, Strom für ${de(Math.round(p.ertrag.haushalte / 100) * 100)} Haushalte, und spart ${de(Math.round(p.ertrag.co2 / 100) * 100)} Tonnen CO₂.`,
      karte: karte("Strom im Jahr", `${de(p.ertrag.mwh / 1000, 1)} GWh`, { zeilen: [["Haushalte", de(Math.round(p.ertrag.haushalte))], ["CO₂ gespart", `${de(p.ertrag.co2)} t`], ["kWh je kWp", de(p.ertrag.kwhKwp)]], seite: "rechts", quelle: "3.500 kWh je Haushalt · 380 g CO₂/kWh Strommix" }) },
  ];
}
