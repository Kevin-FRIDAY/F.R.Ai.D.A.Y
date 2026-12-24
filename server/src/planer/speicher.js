// F.R.Ai.D.A.Y Batteriespeicher-Planer (Großspeicher am Umspannwerk) – nach dem Muster des Windpark-Planers.
// „Friday, bau mir einen Batteriespeicher in Sachsen-Anhalt.“
// Ablauf:
//   1. Bestand: Umspannwerke und vorhandene Batteriespeicher in der Gegend (OpenStreetMap)
//   2. Strompreise: echte Day-Ahead-Preise 2024 Stunde für Stunde (Energy-Charts, Fraunhofer ISE)
//   3. Standort: Hochspannungs-Umspannwerke prüfen, freie Fläche direkt daneben (Acker/Wiese, Abstand zu Wohnhäusern)
//   4. Simulation: Varianten (Leistung × Speicherdauer × Zellchemie × Zyklen am Tag), jeder Tag des Jahres mit den
//      echten Preisen: billig laden, teuer verkaufen, Wirkungsgrad und Alterung → Kapitalwert
//   5. Technik + Belastungstest: Container, Wechselrichter, Trafo, Kühlung an einem 38-°C-Tag
//   6. Kosten, Erlös, Kapitalwert
import { RAD, de, norm, klemm, zufall, saat, abstandM, huelle, hole, karte, annuitaet } from "./kern.js";
import { landRaster, wachsen } from "./landraster.js";

export function erkenne(text) {
  const t = norm(text);
  if (!/\b(batterie ?speicher|gro(ß|ss) ?speicher|strom ?speicher ?(park|anlage)?|batterie ?parks?|speicher ?kraftwerk|akku ?park|bess)\b/.test(t)) return null;
  if (!/\b(bau|baue|bauen|plan|plane|planen|errichte|stell|stelle|leg|lege|mach|mache|wo|such|suche|find|finde|entwirf)\b/.test(t)) return null;
  if (/\b(zu ?hause|keller|haus ?speicher|f(ü|ue)r mein haus|balkon)\b/.test(t)) return null;
  return { ok: true };
}

export const ZELLEN = {
  lfp: { name: "LFP (Lithium-Eisenphosphat)", sprech: "Lithium-Eisenphosphat", eurKwh: 165, zyklen: 7000, jahre: 20, abbau: 0.018, wirkung: 0.88, container: 5.0 },
  nmc: { name: "NMC (Nickel-Mangan-Kobalt)", sprech: "Nickel-Mangan-Kobalt", eurKwh: 195, zyklen: 4500, jahre: 15, abbau: 0.025, wirkung: 0.90, container: 4.0 },
};
const KUEHLUNG = [30, 45, 60, 80, 100, 120]; // kW Kälteleistung je Container (Flüssigkühlung)
const HV_TRAFO = [20, 31.5, 40, 63, 80, 100, 125]; // MVA

// ---------------------------------------------------------------- Preise
async function preise() {
  try {
    const r = await hole("https://api.energy-charts.info/price?bzn=DE-LU&start=2024-01-01&end=2024-12-31", { timeout: 20000, maxAlterMs: 90 * 864e5 });
    const u = r.daten?.unix_seconds, p = r.daten?.price;
    if (Array.isArray(u) && Array.isArray(p) && u.length > 8000) {
      const std = new Map();
      for (let i = 0; i < u.length; i++) { if (!Number.isFinite(p[i])) continue; const h = Math.floor(u[i] / 3600); const a = std.get(h) || [0, 0]; a[0] += p[i]; a[1]++; std.set(h, a); }
      const reihe = [...std.entries()].sort((a, b) => a[0] - b[0]).map(([h, [s, n]]) => ({ ms: h * 3600e3, p: s / n }));
      if (reihe.length > 8000) return { stunden: reihe, quelle: "Energy-Charts (Fraunhofer ISE), Day-Ahead DE-LU 2024" };
    }
  } catch { /* Ersatz */ }
  // Ersatz: Tagesgang 2024 (Mittagsdelle durch Solar, Abendspitze), Jahreszeit, Wetterzufall – Mittel ≈ 78 €/MWh
  const rnd = zufall(2024), st = [], t0 = Date.UTC(2024, 0, 1);
  for (let d = 0; d < 366; d++) {
    const sommer = Math.sin(((d - 80) / 366) * 2 * Math.PI), wind = rnd();
    for (let h = 0; h < 24; h++) {
      const solar = Math.max(0, Math.cos(((h - 13) / 12) * Math.PI)) * (0.5 + 0.5 * sommer);
      const abend = h >= 17 && h <= 21 ? 55 * Math.sin(((h - 16) / 6) * Math.PI) : 0, morgen = h >= 6 && h <= 9 ? 25 : 0;
      const p = 82 + abend + morgen - 105 * solar - 40 * wind + 18 * (rnd() - 0.5) + (d < 60 || d > 300 ? 18 : 0) - (h < 5 ? 12 : 0);
      st.push({ ms: t0 + (d * 24 + h) * 3600e3, p });
    }
  }
  return { stunden: st, quelle: "Ersatz-Preisjahr nach dem Tagesgang 2024 (Energy-Charts gerade nicht erreichbar)" };
}

/** Ein Tag: in den billigsten Stunden laden, in den teuersten (danach) verkaufen. Liefert Gewinn in € je MW Leistung. */
function tagHandel(pr, dauer, eta, zyklen, verschleiss) {
  const block = (von, bis) => {
    let best = { g: 0 };
    const n = Math.ceil(dauer);
    for (let s = von + n; s <= bis - n; s++) {
      const vor = pr.slice(von, s).map((p, i) => [p, von + i]).sort((a, b) => a[0] - b[0]).slice(0, n);
      const nach = pr.slice(s, bis).map((p, i) => [p, s + i]).sort((a, b) => b[0] - a[0]).slice(0, n);
      if (vor.length < n || nach.length < n) continue;
      const anteil = (i) => (i < n - 1 || dauer === n ? 1 : dauer - (n - 1)); // halbe Stunde bei 1,5 h usw.
      const kauf = vor.reduce((q, [p], i) => q + p * anteil(i), 0) / Math.sqrt(eta), verkauf = nach.reduce((q, [p], i) => q + p * anteil(i), 0) * Math.sqrt(eta);
      const g = verkauf - kauf;
      // Nur handeln, wenn die Preisspanne den Zellverschleiß übersteigt (die Alterung selbst steckt in der Lebensdauer)
      if (g > verschleiss * dauer && g > best.g) best = { g, laden: vor.map((x) => x[1]), entladen: nach.map((x) => x[1]) };
    }
    return best;
  };
  if (zyklen === 1) return [block(0, 24)].filter((b) => b.g > 0);
  return [block(0, 13), block(10, 24)].filter((b) => b.g > 0);
}

function simuliere(pr, { mw, dauer, zelle, zyklen }) {
  const z = ZELLEN[zelle];
  const verschleiss = (z.eurKwh * 1000 * 0.75) / z.zyklen; // € je MWh Durchsatz (Zellen ≈ 75 % des Systempreises)
  let gewinn = 0, mwh = 0, tageAktiv = 0, volleZyklen = 0;
  const beispiel = [];
  for (let d = 0; d + 24 <= pr.length; d += 24) {
    const tag = pr.slice(d, d + 24).map((x) => x.p);
    const b = tagHandel(tag, dauer, z.wirkung, zyklen, verschleiss);
    if (b.length) tageAktiv++;
    for (const x of b) { gewinn += x.g * mw; mwh += mw * dauer * Math.sqrt(z.wirkung); volleZyklen++; }
    if (d / 24 === 172) beispiel.push({ tag, handel: b }); // 21. Juni
  }
  return { erloesJahr: gewinn, mwhJahr: mwh, tageAktiv, zyklenJahr: volleZyklen, beispiel: beispiel[0] || null };
}

/** Investition in Mio. € (Richtpreise Großspeicher Deutschland 2025). */
export function kostenVon(mw, mwh, zelle, kabelM) {
  const z = ZELLEN[zelle];
  const container = Math.ceil(mwh / z.container), trafo = HV_TRAFO.find((s) => s >= mw * 1.1) || HV_TRAFO[HV_TRAFO.length - 1], trafos = Math.ceil((mw * 1.1) / trafo);
  const k = {
    batterien: (mwh * 1000 * z.eurKwh) / 1e6,
    wechselrichter: (mw * 1000 * 65) / 1e6,
    trafo: trafos * (0.6 + trafo * 0.022),
    netzanschluss: (mw * 1000 * 40) / 1e6 + (kabelM * 1100) / 1e6,
    bau: 0.6 + container * 0.015,
  };
  k.planung = Object.values(k).reduce((s, x) => s + x, 0) * 0.04;
  k.gesamt = Object.values(k).reduce((s, x) => s + x, 0);
  return k;
}

// ---------------------------------------------------------------- Plan
export async function planen({ ort }) {
  const halbM = 6000;
  const [pj, R0] = await Promise.all([preise(), landRaster(ort.lat, ort.lon, { halbM, zelle: 100, weitM: 30000 })]);
  // Umspannwerke: Hochspannung bevorzugt, möglichst im Raster (dort kennen wir die Fläche)
  const alle = R0.umspann.map((u) => ({ ...u, d: abstandM([ort.lat, ort.lon], [u.lat, u.lon]) }));
  const hv = alle.filter((u) => u.kv >= 110).sort((a, b) => a.d - b.d);
  const kandidaten = (hv.length ? hv : alle.sort((a, b) => a.d - b.d)).slice(0, 10);
  let R = R0, uw = null;
  const bewerte = (Rr, u) => {
    const [ux, uy] = Rr.L.hin([u.lat, u.lon]); let frei = 0, besterI = -1, bd = Infinity;
    for (let i = 0; i < Rr.n * Rr.n; i++) {
      if (Rr.klasse[i] !== 1 || Rr.abstWohn[i] < 200) continue;
      const [x, y] = Rr.zellMitte(i), d = Math.hypot(x - ux, y - uy);
      if (d < 800) frei++;
      if (d < bd) { bd = d; besterI = i; }
    }
    return { frei, start: besterI, abstand: bd };
  };
  const bewertet = [];
  for (const u of kandidaten) {
    const innen = Math.abs(R0.L.hin([u.lat, u.lon])[0]) < halbM - 600 && Math.abs(R0.L.hin([u.lat, u.lon])[1]) < halbM - 600;
    if (!innen) continue;
    const b = bewerte(R0, u);
    bewertet.push({ ...u, ...b, punkte: b.frei * (u.kv >= 380 ? 1.4 : u.kv >= 220 ? 1.2 : 1) - b.abstand / 50 - u.d / 2000 });
  }
  bewertet.sort((a, b) => b.punkte - a.punkte);
  if (bewertet.length && bewertet[0].start >= 0) uw = bewertet[0];
  else if (kandidaten.length) {
    // nächstes Hochspannungs-Umspannwerk liegt außerhalb → dort ein eigenes, kleines Raster
    const u = kandidaten[0];
    R = await landRaster(u.lat, u.lon, { halbM: 2000, zelle: 100, weitM: 5000 });
    const b = bewerte(R, u);
    uw = { ...u, ...b };
  }
  if (!uw) {
    // ohne bekanntes Umspannwerk: Mitte des Gebiets, Anschluss angenommen
    uw = { lat: ort.lat, lon: ort.lon, kv: 110, name: "", d: 0, frei: 0, start: -1, abstand: 0, angenommen: true };
    const b = bewerte(R, uw); Object.assign(uw, b);
  }
  if (uw.start < 0) throw new Error(`Neben dem Umspannwerk bei ${ort.name} ist keine freie Fläche.`);
  const maxMW = uw.kv >= 380 ? 300 : uw.kv >= 220 ? 200 : uw.kv >= 110 ? 100 : 10;

  // Simulation
  const pr = pj.stunden;
  const varianten = [];
  for (const mw of [10, 25, 50, 100, 200, 300].filter((m) => m <= maxMW)) for (const dauer of [1, 1.5, 2, 3, 4]) for (const zelle of Object.keys(ZELLEN)) for (const zyklen of [1, 2]) {
    const z = ZELLEN[zelle], mwh = mw * dauer;
    const s = simuliere(pr, { mw, dauer, zelle, zyklen });
    const capex = kostenVon(mw, mwh, zelle, 300).gesamt;
    const betrieb = (mw * 1000 * 8 + mwh * 1000 * 2.5) / 1e6;
    const lebens = Math.min(z.jahre, Math.floor(z.zyklen / Math.max(1, s.zyklenJahr)));
    const zins = 0.07;
    let kw = -capex;
    for (let j = 1; j <= lebens; j++) kw += ((s.erloesJahr / 1e6) * (1 - z.abbau) ** (j - 1) - betrieb) / (1 + zins) ** j;
    varianten.push({ mw, dauer, mwh, zelle, zyklen, ...s, capex, betrieb, lebens, kapitalwert: kw, rendite: kw / capex });
  }
  varianten.sort((a, b) => b.kapitalwert - a.kapitalwert);
  const w = varianten[0], z = ZELLEN[w.zelle];

  // Technik
  const container = Math.ceil(w.mwh / z.container), pcs = Math.ceil(w.mw / 4.2);
  const trafo = HV_TRAFO.find((s) => s >= w.mw * 1.1) || HV_TRAFO[HV_TRAFO.length - 1];
  const trafos = Math.ceil((w.mw * 1.1) / trafo);
  const leistungJeContainer = (w.mw * 1000) / container; // kW
  const waerme = leistungJeContainer * 0.025 + 3; // Zellverluste beim vollen Entladen (≈ 2,5 %) + Sonne/Elektronik
  const hitze = 0.82; // Kälteleistung bei 38 °C Außenluft
  const kErst = KUEHLUNG.find((k) => k >= waerme) || KUEHLUNG[KUEHLUNG.length - 1];
  const kWahl = KUEHLUNG.find((k) => k * hitze >= waerme * 1.1) || KUEHLUNG[KUEHLUNG.length - 1];
  // Fläche: Container 6,06 × 2,44 m mit 3 m Brandabstand seitlich, 6 m Gassen; Wechselrichter 30 m²; 30 % Wege/Zaun
  const m2 = (container * (6.06 + 3) * (2.44 + 6) + pcs * 30 + 2500) * 1.3;
  const felder = wachsen(R, uw.start, Math.max(1, Math.ceil(m2 / (R.zelle * R.zelle))), Float32Array.from({ length: R.n * R.n }, (_, i) => (R.klasse[i] === 1 && R.abstWohn[i] >= 200 ? 1 : -1e9)));
  const lagen = felder.map((i) => R.L.zurueck(R.zellMitte(i)));
  const mitte = [lagen.reduce((s, p) => s + p[0], 0) / lagen.length, lagen.reduce((s, p) => s + p[1], 0) / lagen.length];
  const umriss = huelle(felder.flatMap((i) => { const [x, y] = R.zellMitte(i), h = R.zelle / 2; return [[x - h, y - h], [x + h, y - h], [x + h, y + h], [x - h, y + h]]; })).map((p) => R.L.zurueck(p));
  const abstWohn = Math.min(...felder.map((i) => R.abstWohn[i]));
  const kabelM = Math.max(80, uw.abstand) * 1.2;
  const { gesamt: invest, ...kosten } = kostenVon(w.mw, w.mwh, w.zelle, kabelM);
  const pMittel = pr.reduce((s, x) => s + x.p, 0) / pr.length;
  const negativ = pr.filter((x) => x.p < 0).length;
  const spitze = Math.max(...pr.map((x) => x.p));
  const tiefst = Math.min(...pr.map((x) => x.p));
  const speicher = R0.kraftwerke.filter((k) => k.quelle === "battery");

  const plan = {
    typ: "speicher", titel: "Batteriespeicher", ort: { ...ort }, gegend: { name: ort.name, lat: ort.lat, lon: ort.lon },
    raster: { n: R.n, zelle: R.zelle, halbM: R.halbM, mitte: R.mitte, klasse: Array.from(R.klasse, (k, i) => (k === 1 && R.abstWohn[i] >= 200 ? 1 : k === 1 ? 8 : k)).join(""), osm: R.osm },
    felder, umriss, mitte, ha: (felder.length * R.zelle * R.zelle) / 1e4, m2,
    bestand: { umspann: alle.length, hv: hv.length, speicher: speicher.length, speicherMW: speicher.reduce((s, k) => s + (k.mw || 0), 0), liste: speicher.map((k) => ({ lat: k.lat, lon: k.lon, mw: k.mw })) },
    preise: { quelle: pj.quelle, mittel: pMittel, negativ, spitze, tiefst, beispiel: w.beispiel },
    suche: { umspannwerke: kandidaten.length, bewertet: bewertet.length, top: bewertet.slice(0, 4).map((b) => ({ name: b.name, kv: b.kv, frei: b.frei, d: b.d })) },
    uw: { lat: uw.lat, lon: uw.lon, kv: uw.kv, name: uw.name, abstand: uw.abstand, angenommen: Boolean(uw.angenommen) }, umspannwerke: alle.slice(0, 60), kabelM, abstWohn,
    sim: { varianten: varianten.length, wahl: w, zweite: varianten[1], schlechteste: varianten[varianten.length - 1], maxMW },
    technik: { container, pcs, trafo, trafos, leistungJeContainer, waerme, hitze, kErst, kWahl, zelle: z },
    kosten: { teile: kosten, gesamt: invest },
    ertrag: { mwhJahr: w.mwhJahr, haushalteAbend: (w.mwh * 1000) / 4, erloes: w.erloesJahr },
  };
  plan.schritte = schritte(plan);
  return plan;
}

const pz = (x, d = 0) => `${de(x * 100, d)} %`;
function schritte(p) {
  const w = p.sim.wahl, t = p.technik, k = p.kosten, tk = k.teile, z = t.zelle;
  const uwName = p.uw.name ? `Umspannwerk ${p.uw.name}` : "Umspannwerk";
  return [
    { art: "bestand", ansicht: "globus", satz: p.bestand.umspann ? `Okay Boss. Rund um ${p.gegend.name} gibt es ${de(p.bestand.umspann)} Umspannwerke, ${de(p.bestand.hv)} davon mit Hochspannung${p.bestand.speicher ? `, und schon ${p.bestand.speicher} Batteriespeicher` : ""}.` : `Okay Boss. Rund um ${p.gegend.name} sind gerade keine Umspannwerke abrufbar, ich nehme einen 110-Kilovolt-Anschluss in der Mitte an.`,
      karte: karte("Netz in der Gegend", `${de(p.bestand.umspann)} Umspannwerke`, { zeilen: [["ab 110 kV", de(p.bestand.hv)], ["Batteriespeicher", p.bestand.speicher ? `${p.bestand.speicher}${p.bestand.speicherMW ? ` · ${de(p.bestand.speicherMW)} MW` : ""}` : "keine"], ["Umkreis", "30 km"]], quelle: "OpenStreetMap (power=substation, plant:source=battery)" }) },
    { art: "preise", ansicht: "globus", satz: `Der Strom kostete 2024 im Schnitt ${de(p.preise.mittel / 10, 1)} Cent, ${de(p.preise.negativ)} Stunden lang war er sogar negativ, in der Spitze ${de(p.preise.spitze / 10)} Cent. Genau davon lebt ein Speicher.`,
      karte: karte("Strompreise 2024", `${de(p.preise.mittel, 0)} €/MWh`, { zeilen: [["negative Stunden", de(p.preise.negativ)], ["Tiefst / Spitze", `${de(p.preise.tiefst)} / ${de(p.preise.spitze)} €/MWh`]], profil: p.preise.beispiel ? { titel: "21. Juni 2024", werte: p.preise.beispiel.tag, laden: p.preise.beispiel.handel.flatMap((h) => h.laden), entladen: p.preise.beispiel.handel.flatMap((h) => h.entladen) } : null, seite: "rechts", quelle: p.preise.quelle }) },
    { art: "suche", ansicht: "nah", ausschnitt: "gebiet", satz: p.uw.angenommen ? `Ich prüfe die freien Felder im Umkreis: Acker und Wiese, mindestens 200 Meter bis zu den Häusern.` : `Ich prüfe ${p.suche.umspannwerke} Umspannwerke und die freien Felder direkt daneben. Am besten passt das ${uwName} mit ${de(p.uw.kv)} Kilovolt.`,
      karte: karte("Standort", `${de(p.uw.kv)} kV`, { zeilen: [["geprüfte Umspannwerke", de(p.suche.umspannwerke)], ...p.suche.top.slice(0, 3).map((x, i) => [`${i + 1}. ${x.name || "Umspannwerk"} (${de(x.kv)} kV)`, `${de(x.frei)} freie ha`]), ["Abstand zu Wohnhäusern", p.abstWohn > 5000 ? "keine im Umkreis" : `${de(p.abstWohn)} m`]], quelle: "freie Felder: Acker/Wiese, 200 m bis Wohngebiet, im Umkreis 800 m" }) },
    { art: "simulation", ansicht: "nah", satz: `Ich spiele ${de(p.sim.varianten)} Varianten mit jedem Tag des Jahres durch. Am meisten bringt ${de(w.mw)} Megawatt mit ${de(w.mwh)} Megawattstunden, ${z.sprech}, ${w.zyklen === 2 ? "zweimal" : "einmal"} am Tag laden.`,
      karte: karte("Simulation", `${de(p.sim.varianten)} Varianten`, { zeilen: [["Leistung / Inhalt", `${de(w.mw)} MW / ${de(w.mwh)} MWh`], ["Zellen", z.name], ["Zyklen im Jahr", de(w.zyklenJahr)], ["Erlös im Jahr", `${de(w.erloesJahr / 1e6, 1)} Mio €`], ["Kapitalwert", `${de(w.kapitalwert, 1)} Mio €`], ["Lebensdauer", `${w.lebens} Jahre`]], seite: "rechts",
        rechnung: [`je Tag: billigste ${w.dauer} h laden, teuerste ${w.dauer} h danach verkaufen, Wirkungsgrad ${pz(z.wirkung)}`, `Verschleiß ${de((z.eurKwh * 750) / z.zyklen, 1)} €/MWh, Alterung ${de(z.abbau * 100, 1)} %/Jahr, Zins 7 %`, `schlechteste Variante: Kapitalwert ${de(p.sim.schlechteste.kapitalwert, 1)} Mio €`], quelle: "nur Stromhandel am Day-Ahead-Markt gerechnet" }) },
    { art: "technik", ansicht: "nah", satz: `Das sind ${t.container} Container und ${t.pcs} Wechselrichter. Hitzetest bei 38 Grad: ${t.kErst === t.kWahl ? `${t.kWahl} Kilowatt Kühlung pro Container reichen.` : `Mit ${t.kErst} Kilowatt Kühlung wird es zu warm, ich nehme ${t.kWahl} Kilowatt pro Container.`}`,
      karte: karte("Technik und Hitzetest", `${t.container} Container`, { zeilen: [["Container", `${t.container} × ${de(z.container, 1)} MWh`], ["Wechselrichter", `${t.pcs} × 4,2 MVA`], ["Trafo", `${t.trafos} × ${de(t.trafo, 1)} MVA`], ["Wärme je Container", `${de(t.waerme, 1)} kW`], ["Fläche", `${de(p.m2 / 1e4, 2)} ha`], ["Kabel zum Umspannwerk", `${de(p.kabelM)} m`]], seite: "rechts",
        test: [{ name: `Kühlung ${t.kErst} kW bei 38 °C`, wert: p.technik.waerme * 1.1 / (t.kErst * t.hitze), ok: t.kErst === t.kWahl }, ...(t.kErst === t.kWahl ? [] : [{ name: `Kühlung ${t.kWahl} kW bei 38 °C`, wert: p.technik.waerme * 1.1 / (t.kWahl * t.hitze), ok: true }])],
        rechnung: [`Wärme = ${de(t.leistungJeContainer)} kW × 2,5 % Zellverluste + 3 kW Sonne/Elektronik`, "Kälteanlage liefert bei 38 °C nur 82 %, dazu 10 % Reserve", "Brandabstand 3 m zwischen Containern, 6 m Gassen"] }) },
    { art: "kosten", ansicht: "nah", satz: `Das kostet ${de(k.gesamt, 1)} Millionen Euro. Er verdient ${de(w.erloesJahr / 1e6, 1)} Millionen im Jahr, nach ${w.lebens} Jahren bleibt ein Kapitalwert von ${de(w.kapitalwert, 1)} Millionen.`,
      karte: karte("Kosten", `${de(k.gesamt, 1)} Mio €`, { balken: [["Batterien", tk.batterien], ["Wechselrichter", tk.wechselrichter], ["Trafo", tk.trafo], ["Netzanschluss", tk.netzanschluss], ["Bau", tk.bau], ["Planung", tk.planung]].map(([a, v]) => [a, v, v / k.gesamt, `${de(v, 1)} Mio €`]),
        zeilen: [["je kWh", `${de((k.gesamt * 1e6) / (w.mwh * 1000))} €`], ["Erlös im Jahr", `${de(w.erloesJahr / 1e6, 2)} Mio €`], ["Kapitalwert", `${de(w.kapitalwert, 1)} Mio €`]], quelle: "Richtpreise Großspeicher 2025" }) },
    { art: "ertrag", ansicht: "nah", satz: `Der Speicher verschiebt ${de(w.mwhJahr / 1000, 1)} Gigawattstunden im Jahr vom Mittag in den Abend. Eine volle Ladung reicht für ${de(Math.round(p.ertrag.haushalteAbend / 1000) * 1000)} Haushalte einen Abend lang.`,
      karte: karte("Strom verschoben", `${de(w.mwhJahr / 1000, 1)} GWh/Jahr`, { zeilen: [["eine Ladung", `${de(w.mwh)} MWh`], ["Haushalte je Abend (4 kWh)", de(Math.round(p.ertrag.haushalteAbend))], ["Tage mit Handel", de(w.tageAktiv)]], seite: "rechts" }) },
  ];
}
