// Tragwerk eines Hochhauses: Decken, Stützen, Betonkern, Wind, Kippen, Schwanken, Pfähle.
// Friday rechnet jedes Bauteil und verstärkt es so lange, bis alle Nachweise halten.
import { BETON, GAMMA, r1, r2, nachweis, bemesseBisEsHaelt, knappster, nachweisGruppe, windzone, windAufTurm, baugrundSchaetzen, pfahlgruppe, druckglied, hohlkastenSpannung, kragarmVerformung, eigenfrequenz } from "./ingenieur.js";

const de = (v, d = 0) => Number(v).toLocaleString("de-DE", { maximumFractionDigits: d, minimumFractionDigits: d });
const NUTZLAST = { wohnen: { q: 1.5, tw: 0.8, name: "Wohnen (Kat. A)" }, hotel: { q: 1.5, tw: 0.8, name: "Hotel (Kat. A)" }, buero: { q: 3.0, tw: 1.2, name: "Büro (Kat. B)" } };

/**
 * h: Grundwerte aus geobau.bemesseHochhaus (etagen, geschosshoehe, dach, hoehe, fuss, nutzung).
 * → { kern, stuetzen, decke, wind, gruendung, nachweise, verstaerkt, statik (Gruppen fürs Fenster), ansage }
 */
export function statikHochhaus(h, { breitengrad = 52.5, hoeheNN = 50, boden = null } = {}) {
  const [ta, tb] = h.fuss, N = h.etagen, Hd = h.dach, Hg = h.hoehe;
  const A = ta * tb, U = 2 * (ta + tb);
  const nl = NUTZLAST[h.nutzung] || NUTZLAST.wohnen;
  const zone = windzone(breitengrad, hoeheNN);
  const bg = boden || baugrundSchaetzen({ hoeheNN, kueste: breitengrad > 53.4 && hoeheNN < 10 });
  const aN = Math.min(1, (2 + (N - 2) * GAMMA.psiNutz) / N); // Abminderung Nutzlast über viele Geschosse (EN 1991-1-1, 6.3.1.2)

  const start = {
    kernA: r1(ta * 0.36), kernB: r1(tb * 0.4), kernT: r2(Math.max(0.3, Math.min(0.6, Hg / 400))), kernBeton: BETON.C50,
    stuetze: 0.35, stuetzeBeton: BETON.C50, outrigger: 0, platteUeber: 1.5, pfahlD: Hg > 120 ? 1.5 : 1.2, pfahlL: Math.round(Math.min(60, Math.max(bg.pfahlL, Hg * 0.22))),
  };
  const raster = 7.5;
  const nA = Math.ceil(ta / raster) + 1, nB = Math.ceil(tb / raster) + 1;
  const nStuetzen = 2 * (nA + nB) - 4;

  // Vorbemessung wie im Büro: Stützen nach Faustformel (A = Nd / 0,6·fcd), danach wird nachgewiesen
  {
    const Aa = A - start.kernA * start.kernB, anteil = (0.6 * Aa) / nStuetzen;
    const nd = (N * (GAMMA.G * (0.25 * 25 + 1.5 + 1.0 * U * h.geschosshoehe / Aa) + GAMMA.Q * (nl.q + nl.tw) * aN) * anteil) / 1000;
    start.stuetze = Math.max(0.3, Math.ceil(Math.sqrt(nd / (0.6 * BETON.C50.fcd)) * 20) / 20);
  }

  function rechne(z) {
    // Decke: Flachdecke, Spannweite Fassade → Kern bzw. Stützraster
    const spann = Math.max(raster, (ta - z.kernA) / 2, (tb - z.kernB) / 2);
    const d = r2(Math.max(0.24, Math.min(0.4, spann / 30)));
    const g = d * 25 + 1.5; // Decke + Estrich/Ausbau, kN/m²
    const q = nl.q + nl.tw;
    const kern = { a: z.kernA, b: z.kernB, t: z.kernT };
    const Akern = kern.a * kern.b - (kern.a - 2 * kern.t) * (kern.b - 2 * kern.t);
    const Aaussen = A - kern.a * kern.b;
    // Lasten je Geschoss (kN)
    const gFassade = 1.0 * U * h.geschosshoehe;
    const gStuetzen = nStuetzen * z.stuetze ** 2 * h.geschosshoehe * 25;
    const gKern = Akern * h.geschosshoehe * 25;
    const G1 = g * A + gFassade + gStuetzen + gKern, Q1 = q * A;
    const G = G1 * N, Q = Q1 * N; // Summe über alle Geschosse (kN)
    // Lastanteile: Stützen tragen 60 % der Fläche außerhalb des Kerns, der Kern den Rest
    const anteilSt = (0.6 * Aaussen) / nStuetzen;
    const NgSt = N * (anteilSt * g + (gFassade / nStuetzen) + z.stuetze ** 2 * h.geschosshoehe * 25) / 1000; // MN
    const NqSt = N * anteilSt * q * aN / 1000;
    // Outrigger: steife Geschosse koppeln Kern und Außenstützen – Kern trägt weniger Moment, Stützen bekommen Zusatzkraft
    const kernAnteil = 1 / (1 + 0.6 * z.outrigger), steifFaktor = 1 + 0.9 * z.outrigger;
    const MwMax = Math.max(windAufTurm(ta, Hg, zone).M, windAufTurm(tb, Hg, zone).M) / 1000;
    const dNout = z.outrigger ? (GAMMA.Q * MwMax * (1 - kernAnteil)) / (Math.min(ta, tb) * Math.max(nA, nB)) : 0;
    const NdSt = GAMMA.G * NgSt + GAMMA.Q * NqSt + dNout;
    const st = druckglied(NdSt, { a: z.stuetze, b: z.stuetze, H: h.geschosshoehe, beton: z.stuetzeBeton, bewehrung: 0.03, eingespannt: false });
    const NgKern = (N * ((kern.a * kern.b + 0.4 * Aaussen) * g + gKern)) / 1000;
    const NqKern = (N * (kern.a * kern.b + 0.4 * Aaussen) * q * aN) / 1000;
    // Wind in beiden Richtungen, maßgebend ist die schwächere Kernachse
    const richt = [
      { b: ta, tiefe: tb, kern: { a: kern.b, b: kern.a, t: kern.t }, name: "auf die lange Seite" },
      { b: tb, tiefe: ta, kern: { a: kern.a, b: kern.b, t: kern.t }, name: "auf die schmale Seite" },
    ].map((r) => {
      const w = windAufTurm(r.b, Hg, zone);
      const sp = hohlkastenSpannung(0, 1, r.kern);
      const Mw = w.M / 1000; // MNm
      const sigMax = (GAMMA.G * NgKern + GAMMA.Q * GAMMA.psiNutz * NqKern) / sp.A + (GAMMA.Q * Mw * kernAnteil) / sp.W;
      const sigMin = (GAMMA.Ginf * NgKern) / sp.A - (GAMMA.Q * Mw * kernAnteil) / sp.W;
      const EI = 0.5 * z.kernBeton.ecm * sp.I * steifFaktor; // gerissen: halbe Steifigkeit
      const u = kragarmVerformung(w.w, Hg, EI);
      const Mstab = GAMMA.Gequ * (G / 1000) * (r.tiefe / 2 + z.platteUeber);
      return { ...r, w, Mw, sigMax, sigMin, u, Mstab, EI };
    });
    const mR = richt.reduce((a, r) => (r.u > a.u ? r : a));
    const kippR = richt.reduce((a, r) => (GAMMA.Qequ * r.Mw / r.Mstab > GAMMA.Qequ * a.Mw / a.Mstab ? r : a));
    const sigR = richt.reduce((a, r) => (r.sigMax > a.sigMax ? r : a));
    const zugR = richt.reduce((a, r) => (r.sigMin < a.sigMin ? r : a));
    // Gründung: alles bis in die Pfähle, Bodenplatte zählt mit
    const platte = { a: r1(ta + 2 * z.platteUeber), b: r1(tb + 2 * z.platteUeber), d: r2(Math.min(4, 1.2 + N / 40)) };
    const Gplatte = platte.a * platte.b * platte.d * 25;
    const Nd = (GAMMA.G * (G + Gplatte) + GAMMA.Q * Q * aN) / 1000;
    const Md = GAMMA.Q * Math.max(...richt.map((r) => r.Mw)); // MNm
    const pg = pfahlgruppe(Nd, Md, bg, { d: z.pfahlD, L: z.pfahlL, minA: Math.max(ta, tb) });
    const ndPfahl = pg ? pg.nachweis : nachweis("Höchstbelasteter Pfahl", 2, 1, "MN");
    const nachweise = [
      { ...st.nachweis, name: "Stützen unten", erklaerung: `${de(z.stuetze * 100)} × ${de(z.stuetze * 100)} cm` },
      nachweis("Kern: Druck im Beton", sigR.sigMax, z.kernBeton.fcd, "N/mm²", `Wind ${sigR.name}`),
      nachweis("Kern: Zug auf der Windseite", Math.max(0, -zugR.sigMin), 2.5, "N/mm²", "die Bewehrung nimmt bis 2,5 N/mm² auf"),
      nachweis("Schwanken oben (H/500)", mR.u, Hg / 500, "m", `Wind ${mR.name}`),
      nachweis("Kippen", GAMMA.Qequ * kippR.Mw, kippR.Mstab, "MNm", "Wind gegen Eigengewicht"),
      ndPfahl,
    ];
    return { d, g, q, G, Q, Gplatte, platte, Akern, NdSt, st, NgKern, NqKern, richt, mR, kippR, sigR, zugR, Nd, Md, pg, nachweise };
  }

  function verstaerke(z, n) {
    if (n.name.startsWith("Stütze")) {
      if (z.stuetze < 1.2) { z.stuetze = r2(z.stuetze + 0.05); return `Stützen auf ${de(z.stuetze * 100)} cm verstärkt`; }
      if (z.stuetzeBeton !== BETON.C80) { z.stuetzeBeton = BETON.C80; return "Stützen aus hochfestem Beton C80/95"; }
      if (z.stuetze < 2) { z.stuetze = r2(z.stuetze + 0.05); return `Stützen auf ${de(z.stuetze * 100)} cm aus C80/95`; }
      return null;
    }
    if (n.name.startsWith("Kern") || n.name.startsWith("Schwanken")) {
      if (z.kernT < 0.8) { z.kernT = r2(z.kernT + 0.05); return `Kernwände auf ${de(z.kernT * 100)} cm verstärkt`; }
      if (z.kernA < ta * 0.6 || z.kernB < tb * 0.6) { z.kernA = r1(Math.min(ta * 0.6, z.kernA * 1.06)); z.kernB = r1(Math.min(tb * 0.6, z.kernB * 1.06)); return `Kern vergrößert auf ${de(z.kernA, 1)} × ${de(z.kernB, 1)} m`; }
      if (z.kernBeton === BETON.C50) { z.kernBeton = BETON.C80; return "Kern aus hochfestem Beton C80/95"; }
      if (z.outrigger < 4) { z.outrigger += 1; return `${z.outrigger} Outrigger-Geschoss${z.outrigger > 1 ? "e" : ""} koppeln Kern und Außenstützen`; }
      if (z.kernT < 1.6) { z.kernT = r2(z.kernT + 0.05); return `Kernwände auf ${de(z.kernT * 100)} cm verstärkt`; }
      return null;
    }
    if (n.name === "Kippen") { if (z.platteUeber < 15) { z.platteUeber = r1(z.platteUeber + 1); return `Bodenplatte ${de(z.platteUeber, 1)} m über den Turm hinaus verbreitert`; } return null; }
    if (n.name.includes("Pfahl")) {
      if (z.pfahlL < 60) { z.pfahlL += 5; return `Pfähle auf ${z.pfahlL} m verlängert`; }
      if (z.pfahlD < 2) { z.pfahlD = r2(z.pfahlD + 0.3); return `Pfähle dicker: Ø ${de(z.pfahlD, 1)} m`; }
      return null;
    }
    return null;
  }

  const erst = rechne(start);
  const startKopie = { ...start };
  const ergebnis = bemesseBisEsHaelt(start, rechne, verstaerke);
  const z = ergebnis.zustand, r = ergebnis;
  const gewicht = Math.round((r.G + r.Gplatte + (r.pg ? r.pg.anzahl * Math.PI * (r.pg.d / 2) ** 2 * r.pg.laenge * 25 : 0)) / 9.81);
  const f1 = eigenfrequenz(Hg);
  const tilger = Hg > 150 ? Math.round(gewicht * 0.0015) : 0;
  const kn = knappster(r.nachweise);
  // Was hat Friday gegenüber der Vorbemessung verstärkt? (Endstand je Bauteil)
  const s0 = startKopie, aend = [];
  if (z.kernT > s0.kernT) aend.push(`Kernwände von ${de(s0.kernT * 100)} auf ${de(z.kernT * 100)} cm`);
  if (z.kernA > s0.kernA) aend.push(`Kern von ${de(s0.kernA, 1)} × ${de(s0.kernB, 1)} auf ${de(z.kernA, 1)} × ${de(z.kernB, 1)} m`);
  if (z.kernBeton !== s0.kernBeton) aend.push(`Kern aus ${z.kernBeton.name}`);
  if (z.outrigger) aend.push(`${z.outrigger} Outrigger-Geschoss${z.outrigger > 1 ? "e" : ""}`);
  if (z.stuetze > s0.stuetze) aend.push(`Stützen von ${de(s0.stuetze * 100)} auf ${de(z.stuetze * 100)} cm`);
  if (z.stuetzeBeton !== s0.stuetzeBeton) aend.push(`Stützen aus ${z.stuetzeBeton.name}`);
  if (z.platteUeber > s0.platteUeber) aend.push(`Bodenplatte ${de(z.platteUeber, 1)} m über den Turm hinaus`);
  if (z.pfahlL > s0.pfahlL) aend.push(`Pfähle von ${s0.pfahlL} auf ${z.pfahlL} m`);
  if (z.pfahlD > s0.pfahlD) aend.push(`Pfähle Ø ${de(z.pfahlD, 1)} m`);
  const durchgefallen = erst.nachweise.filter((n) => !n.ok);
  const zeile = (label, wert) => ({ label, wert });
  const statik = [
    { titel: "Lasten", zeilen: [
      zeile("Decken", `Flachdecke ${de(r.d * 100)} cm, ${de(r.g, 1)} kN/m² Eigengewicht mit Ausbau`),
      zeile("Nutzlast", `${nl.name}: ${de(nl.q, 1)} + ${de(nl.tw, 1)} kN/m² Trennwände, über ${N} Etagen auf ${Math.round(aN * 100)} % abgemindert`),
      zeile("Gewicht ohne Nutzlast", `${de(gewicht)} t`), zeile("Wind", `Windzone ${zone} (${r.mR.w.vb} m/s), oben ${de(r.mR.w.qpOben, 2)} kN/m² Böendruck`),
      zeile("Windkraft", `${de(Math.max(...r.richt.map((x) => x.w.F)) / 9.81)} t seitlich, ${de(Math.max(...r.richt.map((x) => x.Mw)))} MNm am Fuß`),
    ] },
    { titel: "Tragwerk", zeilen: [
      zeile("Betonkern", `${de(z.kernA, 1)} × ${de(z.kernB, 1)} m, Wände ${de(z.kernT * 100)} cm, ${z.kernBeton.name} – trägt den Wind`),
      ...(z.outrigger ? [zeile("Outrigger", `${z.outrigger} Technikgeschoss${z.outrigger > 1 ? "e" : ""} mit Stahlfachwerk koppeln Kern und Außenstützen`)] : []),
      zeile("Stützen", `${nStuetzen} Stück im ${raster}-m-Raster, unten ${de(z.stuetze * 100)} × ${de(z.stuetze * 100)} cm, ${z.stuetzeBeton.name}, je ${de(r.NdSt, 1)} MN`),
      zeile("Bodenplatte", `${de(r.platte.a, 1)} × ${de(r.platte.b, 1)} m, ${de(r.platte.d, 1)} m dick`),
      ...(r.pg ? [zeile("Pfähle", `${r.pg.anzahl} Bohrpfähle Ø ${de(r.pg.d, 1)} m, ${r.pg.laenge} m tief, je bis ${de(r.pg.jePfahl, 1)} MN (trägt ${de(r.pg.Rd, 1)} MN)`)] : []),
      zeile("Baugrund", `${bg.name} – geschätzt, vor dem Bau bohren`),
    ] },
    { titel: "Schwingung", zeilen: [
      zeile("Auslenkung oben bei Sturm", `${de(r.mR.u * 100)} cm (erlaubt ${de(Hg / 5)} cm)`),
      zeile("Eigenfrequenz", `${de(f1, 2)} Hz – schwingt alle ${de(1 / f1, 1)} Sekunden einmal hin und her`),
      ...(tilger ? [zeile("Schwingungstilger", `Pendel oben mit ca. ${de(tilger)} t gegen Schaukeln`)] : []),
    ] },
    nachweisGruppe(r.nachweise, "Nachweise"),
    ...(aend.length ? [{ titel: "Verstärkt", zeilen: [
      ...durchgefallen.map((n) => zeile(`${n.name} (Vorbemessung)`, `${n.ausnutzung} % – hielt nicht`)),
      ...aend.map((a, i) => zeile(i ? "" : "Darum verstärkt", a)),
    ] }] : []),
  ];
  const ansage = [
    `Ich rechne das Tragwerk: ${N} Decken, ${nStuetzen} Stützen und ein Betonkern für den Wind.`,
    ...(durchgefallen.length && aend.length ? [`Beim ersten Durchrechnen hielt nicht alles: ${durchgefallen.map((n) => `${n.name} lag bei ${n.ausnutzung} Prozent`).join(", ")}. Also verstärkt: ${aend.join(", ")}.`] : []),
    `Bei Sturm schwankt die Spitze ${de(r.mR.u * 100)} Zentimeter. ${ergebnis.haelt ? `Alle ${r.nachweise.length} Nachweise halten, am knappsten ist ${kn.name} mit ${kn.ausnutzung} Prozent.` : `${kn.name} ist mit ${kn.ausnutzung} Prozent zu hoch – so würde ich das nicht bauen.`}`,
  ].join(" ");
  return {
    zone, boden: bg, decke: r.d, kern: { a: z.kernA, b: z.kernB, t: z.kernT, beton: z.kernBeton.name }, outrigger: z.outrigger, stuetzen: { anzahl: nStuetzen, raster, s: z.stuetze, beton: z.stuetzeBeton.name, nA, nB },
    platte: r.platte, pfaehle: r.pg, gewicht, wind: Math.round(Math.max(...r.richt.map((x) => x.w.F)) / 9.81), auslenkung: r1(r.mR.u * 100), eigenfrequenz: r2(f1), tilger,
    nachweise: r.nachweise, verstaerkt: aend, durchgefallen, haelt: ergebnis.haelt, erstDurchlauf: erst.nachweise, statik, ansage,
  };
}
