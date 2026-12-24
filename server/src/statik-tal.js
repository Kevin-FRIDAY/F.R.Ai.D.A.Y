// Statik für Talbrücken (Balken und Bogen): jeder Pfeiler einzeln mit Wind, Knicken und Pfählen,
// dazu der Überbau (Spannbeton-Hohlkasten). Was nicht hält, wird verstärkt und neu gerechnet.
import { BETON, SPANNSTAHL, GAMMA, r1, r2, nachweis, bemesseBisEsHaelt, windDruck, windAufTurm, pfahlgruppe, druckglied, hohlkastenSpannung, knappster } from "./ingenieur.js";

const de = (v, d = 0) => Number(v).toLocaleString("de-DE", { maximumFractionDigits: d, minimumFractionDigits: d });

/**
 * Ein Pfeiler: H (m), Überbau-Breite B, Lasten je Meter (gDeck, q in kN/m), Einzellast P (kN), Feldlänge,
 * Bauhöhe bh, Windzone, Baugrund. aufBogen = steht auf dem Bogen (keine Pfähle).
 */
export function pfeilerBemessen({ H, B, gDeck, q, P, feld, bh, zone = 2, boden, aufBogen = false, hoeheUeberGrund = H }) {
  const start = { a: r1(2.4 + H / 45), bq: r1(Math.min(B * 0.6, 5.5 + H / 25)), t: r2(Math.max(0.4, 0.35 + H / 300)), pfahlL: boden.pfahlL, pfahlD: 1.5 };
  function rechne(z) {
    const A = z.a * z.bq - (z.a - 2 * z.t) * (z.bq - 2 * z.t);
    const V = A * H + z.a * z.bq * 2; // hohl + voller Kopf
    const Gk = (V * 25 + gDeck * feld) / 1000; // MN
    const Qk = (q * feld + P) / 1000;
    const Nd = GAMMA.G * Gk + GAMMA.Q * Qk;
    // Wind quer zur Brücke: auf Überbau (+ 2 m Verkehrsband) und auf den Pfeiler selbst
    const qpOben = windDruck(hoeheUeberGrund + bh / 2, zone);
    const Fdeck = 1.3 * qpOben * (bh + 2) * feld; // kN
    const wP = windAufTurm(z.a, H, zone, 2.0);
    const Mk = (Fdeck * H + wP.M) / 1000; // MNm
    const Md = GAMMA.Q * Mk;
    const dg = druckglied(Nd, { a: z.bq, b: z.a, t: z.t, H, beton: BETON.C50, bewehrung: 0.01 });
    const sp = hohlkastenSpannung(Nd, Md, { a: z.bq, b: z.a, t: z.t });
    const nachweise = [
      { ...dg.nachweis, name: "Druck und Knicken" },
      nachweis("Randspannung bei Sturm", sp.max, BETON.C50.fcd, "N/mm²"),
    ];
    let pg = null;
    if (!aufBogen) {
      pg = pfahlgruppe(Nd * 1.05, Md, boden, { d: z.pfahlD, L: z.pfahlL }); // + Pfahlkopfplatte
      nachweise.push(pg ? pg.nachweis : nachweis("Höchstbelasteter Pfahl", 2, 1, "MN"));
    }
    return { A, V, Gk, Qk, Nd, Md, Fdeck, dg, sp, pg, nachweise };
  }
  function verstaerke(z, n) {
    if (n.name.includes("Pfahl")) {
      if (z.pfahlL < 40) { z.pfahlL += 5; return `Pfähle auf ${z.pfahlL} m verlängert`; }
      if (z.pfahlD < 2) { z.pfahlD = r2(z.pfahlD + 0.25); return `Pfähle Ø ${de(z.pfahlD, 2)} m`; }
      return null;
    }
    if (z.t < 0.9) { z.t = r2(z.t + 0.05); return `Wände auf ${de(z.t * 100)} cm`; }
    if (z.a < 12) { z.a = r1(z.a + 0.3); z.bq = r1(Math.min(B * 0.85, z.bq + 0.3)); return `Querschnitt auf ${de(z.a, 1)} × ${de(z.bq, 1)} m`; }
    return null;
  }
  const erst = rechne(start);
  const e = bemesseBisEsHaelt(start, rechne, verstaerke);
  const z = e.zustand;
  const p = {
    H: r1(H), aufBogen, a: z.a, bq: z.bq, t: z.t, beton: Math.round(e.V), Gk: r1(e.Gk), Qk: r1(e.Qk), Nd: r1(e.Nd), Md: r1(e.Md), wind: r1(e.Fdeck / 9.81),
    knick: e.dg.knick, schlankheit: e.dg.lambda, nachweise: e.nachweise, haelt: e.haelt,
    verstaerkt: erst.nachweise.some((n) => !n.ok) ? { vorher: knappster(erst.nachweise), text: [z.t > start.t ? `Wände ${de(start.t * 100)} → ${de(z.t * 100)} cm` : "", z.a > start.a ? `Querschnitt ${de(start.a, 1)} × ${de(start.bq, 1)} → ${de(z.a, 1)} × ${de(z.bq, 1)} m` : "", z.pfahlL > start.pfahlL ? `Pfähle ${start.pfahlL} → ${z.pfahlL} m` : "", z.pfahlD > start.pfahlD ? `Pfähle Ø ${de(z.pfahlD, 2)} m` : ""].filter(Boolean).join(", ") } : null,
  };
  if (e.pg) p.pfaehle = { anzahl: e.pg.anzahl, raster: e.pg.raster, d: e.pg.d, laenge: e.pg.laenge, abstand: e.pg.abstand, platte: { ...e.pg.platte, dicke: H > 60 ? 3 : 2.5 }, ausnutzung: e.pg.ausnutzung, jePfahl: e.pg.jePfahl };
  return p;
}

/**
 * Überbau als Spannbeton-Hohlkasten (Durchlaufträger): Feldmoment, Spannstahl, Druck in der Fahrbahnplatte.
 * Bauhöhe wächst, bis die Platte höchstens zu ~100 % ausgelastet ist.
 */
export function ueberbauBemessen({ feld, B, gDeck, q, P, bhStart }) {
  const start = { bh: bhStart };
  function rechne(z) {
    const gEigen = gDeck + (z.bh - bhStart) * B * 0.12 * 25; // höherer Kasten = etwas mehr Beton
    const Md = ((GAMMA.G * gEigen + GAMMA.Q * q) * feld ** 2) / 10 / 1000 + (GAMMA.Q * P * feld) / 5 / 1000; // MNm
    const hebel = 0.8 * z.bh;
    const platte = B * 0.25; // m² Druckzone (Fahrbahnplatte)
    const sigma = Md / hebel / platte;
    const Ap = (Md / hebel) / SPANNSTAHL.fpd; // m²
    return { Md, sigma, Ap, gEigen, nachweise: [nachweis("Überbau: Druck in der Fahrbahnplatte", sigma, BETON.C50.fcd, "N/mm²")] };
  }
  const e = bemesseBisEsHaelt(start, rechne, (z) => (z.bh < 12 ? ((z.bh = r1(z.bh + 0.2)), `Bauhöhe ${de(z.bh, 1)} m`) : null));
  return { bh: e.zustand.bh, Md: r1(e.Md), sigma: r1(e.sigma), spannstahl: r1(e.Ap * 1e4), nachweise: e.nachweise, haelt: e.haelt, vorher: bhStart };
}

/** Alle Nachweise einer Brücke (Pfeiler + Überbau) für das Statik-Fenster und die Ansage. */
export function brueckenNachweise(pfeiler, ueberbau, extra = []) {
  const alle = [...extra, ...ueberbau.nachweise];
  for (const p of pfeiler) for (const n of p.nachweise) alle.push({ ...n, name: `${p.name}: ${n.name}` });
  const kn = knappster(alle);
  const verst = pfeiler.filter((p) => p.verstaerkt);
  return {
    alle, haelt: alle.every((n) => n.ok), knappster: kn,
    gruppe: { titel: "Nachweise", zeilen: [
      ...extra.map((n) => ({ label: n.name, wert: `${n.ausnutzung} % ${n.ok ? "✓" : "✗"}` })),
      { label: "Überbau (Fahrbahnplatte)", wert: `${ueberbau.nachweise[0].ausnutzung} % ${ueberbau.haelt ? "✓" : "✗"} – ${de(ueberbau.Md)} MNm im Feld, Spannstahl ${de(ueberbau.spannstahl)} cm²` },
      ...pfeiler.map((p) => ({ label: `${p.name} (${de(p.H, 1)} m)`, wert: `${Math.max(...p.nachweise.map((n) => n.ausnutzung))} % ${p.haelt ? "✓" : "✗"} – Knicken ${Math.round((1 - p.knick) * 100)} % Abzug, Sturm ${de(p.wind)} t quer` })),
      { label: "Ergebnis", wert: alle.every((n) => n.ok) ? `alle ${alle.length} Nachweise erfüllt, am knappsten ${kn.name} mit ${kn.ausnutzung} %` : `${kn.name} hält nicht (${kn.ausnutzung} %)` },
    ] },
    verstaerktGruppe: verst.length || ueberbau.bh > ueberbau.vorher ? { titel: "Verstärkt", zeilen: [
      ...(ueberbau.bh > ueberbau.vorher ? [{ label: "Überbau", wert: `Bauhöhe ${de(ueberbau.vorher, 1)} → ${de(ueberbau.bh, 1)} m` }] : []),
      ...verst.map((p) => ({ label: `${p.name} (erst ${p.verstaerkt.vorher.ausnutzung} %)`, wert: p.verstaerkt.text })),
    ] } : null,
    satz: verst.length ? `${verst.length === 1 ? `Pfeiler ${verst[0].name} hielt` : `${verst.length} Pfeiler hielten`} beim ersten Rechnen nicht, ${verst.length === 1 ? "den habe ich" : "die habe ich"} verstärkt.` : "",
  };
}
