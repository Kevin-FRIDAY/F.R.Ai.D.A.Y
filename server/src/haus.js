// Fridays Haus-Generator: entwirft ein Wohnhaus (Mehrfamilien- oder Einfamilienhaus) komplett selbst –
// ohne Claude und ohne Guthaben. Liefert einen Werkstatt-Bauplan (schritte mit teilen) plus "haus"-Daten
// für Grundrisse, Etagen und Leitungsebenen (Kaltwasser, Warmwasser, Abwasser, Heizung, Strom).
//
// WICHTIG: Das ist ein schematischer Entwurf zum Anschauen – kein genehmigungsfähiger Bauplan,
// keine Statik und keine TGA-Planung (Technische Gebäudeausrüstung).

import { etageInnen, sanitaerTeil } from "./haus-innen.js";

const GH = 3.0; // Geschosshöhe (Fußboden bis Fußboden)
const DECKE = 0.25; // Deckenstärke
const LICHT = GH - DECKE; // lichte Raumhöhe 2,75 m
const AW = 0.3; // Außenwand
const IW = 0.12; // Innenwand
const MAX_ETAGEN = 12; // 12 Etagen ≈ 5.200 Bauteile – mehr ruckelt auf dem iPhone.
const MAX_WHG_PRO_ETAGE = 4;

export const HINWEIS = "Schematischer Entwurf zum Anschauen – kein genehmigungsfähiger Bauplan, keine Statik und keine Haustechnik-Planung (TGA). Für einen echten Bau brauchst du Architekt, Statiker und Fachplaner.";

export const EBENEN = [
  { id: "struktur", name: "Rohbau", farbe: "cyan" },
  { id: "raeume", name: "Räume", farbe: "weiss" },
  { id: "moebel", name: "Möbel", farbe: "grau" },
  { id: "kaltwasser", name: "Kaltwasser", farbe: "blau" },
  { id: "warmwasser", name: "Warmwasser", farbe: "rot" },
  { id: "abwasser", name: "Abwasser", farbe: "braun" },
  { id: "heizung", name: "Heizung", farbe: "orange" },
  { id: "strom", name: "Strom", farbe: "gelb" },
];

// ---------- Wunsch verstehen ----------
const ZAHLWORTE = { ein: 1, eine: 1, einem: 1, einer: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, fuenf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, zwölf: 12, zwoelf: 12, sechzehn: 16, zwanzig: 20 };
const ZAHL = "(\\d{1,2}|" + Object.keys(ZAHLWORTE).join("|") + ")";
const zahlVon = (s) => (/^\d+$/.test(s) ? Number(s) : ZAHLWORTE[s] || 0);

function norm(text) {
  return String(text || "").toLowerCase().replace(/^\s*(hey |hallo |ok |okay )?friday[,.!:]?\s*/, "").replace(/[!?.,;:"„“]/g, " ").replace(/\s+/g, " ").trim();
}

// Ist das ein Wunsch nach einem Wohnhaus? ("Krankenhaus", "Baumhaus" usw. zählen nicht.)
export function isHausWunsch(text) {
  const t = norm(text);
  return /(mehrfamilienhaus|einfamilienhaus|wohnhaus|mietshaus|wohngebäude|wohngebaeude|wohnblock|stadthaus|\bmfh\b|\befh\b|\bhaus\b|\bwohnungen\b|wohnung\b|\bapartment\b|\bappartement\b)/.test(t);
}

// Sprachbefehl "Friday, bau mir ein Mehrfamilienhaus" (ohne Claude).
export function isHausBefehl(text) {
  const t = norm(text);
  if (t.length > 200) return false;
  return /^(bitte |kannst du( mir)? |könntest du( mir)? |koenntest du( mir)? )?(bau|baue|entwirf|entwerfe|plan|plane|zeichne|konstruier|konstruiere|mach|erstell|erstelle)\b/.test(t) && isHausWunsch(t);
}

export const MIN_M2 = 10, MAX_M2 = 500;

// v2.6.2: gewünschte Fläche ("115 m²", "80 qm", "200 Quadratmeter") lesen und auf 10–500 m² begrenzen.
function wunschFlaeche(t, notes, max = MAX_M2) {
  const m = t.match(/(\d{1,4}(?:[.,]\d)?) ?(m²|m2|qm|quadratmeter|quadratmetern)\b/) || t.match(/(\d{1,4}(?:[.,]\d)?) ?m²/);
  if (!m) return 0;
  let a = Number(m[1].replace(",", "."));
  if (!(a > 0)) return 0;
  if (a < MIN_M2) { notes.push(`Kleiner als ${MIN_M2} Quadratmeter geht nicht sinnvoll, ich nehme ${MIN_M2}.`); a = MIN_M2; }
  if (a > max) { notes.push(`Ich baue bis ${max} Quadratmeter, darum nehme ich ${max}.`); a = max; }
  return a;
}

export function parseHaus(text) {
  const t = norm(text);
  const efh = /(einfamilienhaus|\befh\b|bungalow|eigenheim)/.test(t) || (/\bhaus\b/.test(t) && !/(mehrfamilien|wohnungen|mietshaus|wohnblock|\bmfh\b)/.test(t) && !new RegExp(ZAHL + " ?(etagen|stockwerke|geschosse|obergeschosse)").test(t));
  const notes = [];
  // Beim Mehrfamilienhaus gilt die Grenze pro Wohnung (siehe unten), sonst 10–500 m².
  const mfhWunsch = !efh && /(mehrfamilien|wohnungen|mietshaus|wohnblock|\bmfh\b)/.test(t);
  const m2 = wunschFlaeche(t, notes, mfhWunsch ? 200 * MAX_ETAGEN * MAX_WHG_PRO_ETAGE : MAX_M2);
  // v2.6.1: einzelne Wohnung ("Etagenwohnung 115 m²") → eine Etage mit einer Wohnung und Treppenhaus.
  const einzel = !efh && /(wohnung\b|\bapartment\b|\bappartement\b)/.test(t) && !/(wohnungen|mehrfamilien|mietshaus|wohnblock|\bmfh\b|\bhaus\b)/.test(t);
  if (einzel) return { typ: "mfh", einzel: true, etagen: 1, whgProEtage: 1, keller: false, flaeche: m2 || 80, notes };
  if (efh) {
    // Bis 60 m² oder "Bungalow": ein Geschoss, sonst zwei.
    const eins = /(bungalow|tiny ?house|eingeschossig|ein geschoss|eine etage)/.test(t) || (m2 && m2 < 60);
    return { typ: "efh", etagen: eins ? 1 : 2, whgProEtage: 1, keller: !/ohne keller/.test(t) && !(m2 && m2 < 40), flaeche: m2 || 0, notes };
  }

  let etagen = 0, proEtage = 0, gesamt = 0;
  const mE = t.match(new RegExp(ZAHL + " ?(etagen|etage|stockwerke|stockwerk|geschosse|geschoss|stöcke|stoecke|ebenen)"));
  if (mE) etagen = zahlVon(mE[1]);
  const mOG = t.match(new RegExp(ZAHL + " ?(obergeschosse|obergeschoss|og)\\b"));
  if (!etagen && mOG) etagen = zahlVon(mOG[1]) + 1;
  const mP = t.match(new RegExp(ZAHL + " ?(wohnungen|wohnung|whg|einheiten)( (pro|je) (etage|stockwerk|geschoss|stock))"));
  if (mP) proEtage = zahlVon(mP[1]);
  else {
    const mW = t.match(new RegExp(ZAHL + " ?(wohnungen|wohneinheiten|einheiten|parteien|whg)"));
    if (mW) gesamt = zahlVon(mW[1]);
  }
  if (gesamt && !proEtage) {
    if (!etagen) etagen = Math.min(MAX_ETAGEN, Math.max(1, Math.ceil(gesamt / 2)));
    proEtage = Math.ceil(gesamt / etagen);
  }
  if (!etagen) etagen = 4;
  if (!proEtage) proEtage = 2;
  if (etagen > MAX_ETAGEN) { notes.push(`Ich begrenze auf ${MAX_ETAGEN} Etagen, damit das Hologramm auch auf dem iPhone flüssig bleibt.`); etagen = MAX_ETAGEN; }
  if (proEtage > MAX_WHG_PRO_ETAGE) { notes.push(`Mehr als ${MAX_WHG_PRO_ETAGE} Wohnungen pro Etage passen nicht sinnvoll, ich nehme ${MAX_WHG_PRO_ETAGE}.`); proEtage = MAX_WHG_PRO_ETAGE; }
  etagen = Math.max(1, etagen); proEtage = Math.max(1, proEtage);
  // Fläche beim Mehrfamilienhaus: "je/pro Wohnung/à 80 m²" = pro Wohnung, sonst Gesamtfläche geteilt durch die Wohnungen.
  let whgFlaeche = 0;
  if (m2) {
    const je = /(\bje\b|\bpro\b|\bà\b|\ba\b|jeweils|jede)/.test(t);
    whgFlaeche = je ? m2 : m2 / (etagen * proEtage);
    if (whgFlaeche < 25) { notes.push("Eine Wohnung im Mehrfamilienhaus braucht mindestens 25 Quadratmeter, ich nehme 25."); whgFlaeche = 25; }
    if (whgFlaeche > 200) { notes.push("Pro Wohnung baue ich höchstens 200 Quadratmeter, ich nehme 200."); whgFlaeche = 200; }
  }
  return { typ: "mfh", etagen, whgProEtage: proEtage, keller: !/ohne keller/.test(t), whgFlaeche: Math.round(whgFlaeche), notes };
}

// ---------- kleine Helfer ----------
const r1 = (v) => Math.round(v * 100) / 100;
const fmt = (v, d = 1) => Number(v).toLocaleString("de-DE", { maximumFractionDigits: d, minimumFractionDigits: 0 });
const ZAHLTEXT = ["keine", "eine", "zwei", "drei", "vier", "fünf", "sechs", "sieben", "acht", "neun", "zehn", "elf", "zwölf"];
const zt = (n) => ZAHLTEXT[n] || String(n);
const etagenName = (i) => (i < 0 ? "Keller" : i === 0 ? "Erdgeschoss" : `${i}. Obergeschoss`);
const etagenKurz = (i) => (i < 0 ? "KG" : i === 0 ? "EG" : `${i}. OG`);
const nass = new Set(["bad", "wc", "kueche"]);

function box(pos, groesse, farbe, ebene, etage, extra = {}) {
  return { form: "box", pos: pos.map(r1), groesse: groesse.map((g) => r1(Math.max(0.01, g))), farbe, ebene, etage, ...extra };
}
function rohr(punkte, dicke, farbe, ebene, etage) {
  return { form: "rohr", punkte: punkte.map((p) => p.map(r1)), dicke, farbe, ebene, etage };
}
function text(pos, t, farbe, ebene, etage, extra = {}) {
  return { form: "text", pos: pos.map(r1), text: t, farbe, ebene, etage, ...extra };
}
function zyl(pos, radius, hoehe, farbe, ebene, etage) {
  return { form: "zylinder", pos: pos.map(r1), radius, hoehe, achse: "y", farbe, ebene, etage };
}
const len = (pts) => pts.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1], p[2] - pts[i][2]), 0);

// Rampe (Treppenlauf) als gekippte Platte von a nach b ([x, y, z]); Lauf entweder entlang x oder z.
function lauf(a, b, breite, ebene, etage) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  const center = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  if (Math.abs(dz) >= Math.abs(dx)) {
    const L = Math.hypot(dz, dy);
    const deg = (Math.atan2(dy, Math.abs(dz)) * 180) / Math.PI;
    // +Drehung um x senkt das +z-Ende.
    return box(center, [breite, 0.18, L], "cyan", ebene, etage, { drehung: [dz > 0 ? -deg : deg, 0, 0] });
  }
  const L = Math.hypot(dx, dy);
  const deg = (Math.atan2(dy, Math.abs(dx)) * 180) / Math.PI;
  // +Drehung um z hebt das +x-Ende.
  return box(center, [L, 0.18, breite], "cyan", ebene, etage, { drehung: [0, 0, dx > 0 ? deg : -deg] });
}

// ---------- Grundriss-Vorlagen (lokal: x von außen 0 → Treppenhausseite W, z von vorn 0 → hinten D) ----------
const MFH_WHG = {
  W: 10, D: 11, schacht: [6.2, 6.85],
  raeume: [
    { name: "Wohnen/Essen", typ: "wohnen", r: [0, 0, 6, 5] },
    { name: "Schlafen", typ: "schlafen", r: [6, 0, 10, 5] },
    { name: "Abstellraum", typ: "abstell", r: [0, 5, 2.4, 6.6] },
    { name: "Flur", typ: "flur", r: [2.4, 5, 10, 6.6] },
    { name: "Kinderzimmer", typ: "kind", r: [0, 6.6, 3.6, 11] },
    { name: "Bad", typ: "bad", r: [3.6, 6.6, 6.2, 11] },
    { name: "Küche", typ: "kueche", r: [6.2, 6.6, 10, 11] },
  ],
};
const MFH_KERN = 5; // Breite Treppenhaus

const EFH = {
  W: 10, D: 9, schacht: [4.4, 5.3], stromSteig: [0.3, 8.6],
  etagen: [
    [
      { name: "Wohnen", typ: "wohnen", r: [0, 0, 6.4, 5] },
      { name: "Essen", typ: "essen", r: [6.4, 0, 10, 5] },
      { name: "Hauswirtschaft", typ: "abstell", r: [0, 5, 2.6, 9] },
      { name: "Gäste-WC", typ: "wc", r: [2.6, 5, 4.4, 7.2] },
      { name: "Abstellraum", typ: "abstell", r: [2.6, 7.2, 4.4, 9] },
      { name: "Küche", typ: "kueche", r: [4.4, 5, 7.4, 7.4] },
      { name: "Garderobe", typ: "garderobe", r: [7.4, 5, 10, 7.4] },
      { name: "Flur & Treppe", typ: "flur", r: [4.4, 7.4, 10, 9] },
    ],
    [
      { name: "Eltern", typ: "schlafen", r: [0, 0, 5.4, 4.6] },
      { name: "Kind 1", typ: "kind", r: [5.4, 0, 10, 4.6] },
      { name: "Kind 2", typ: "kind", r: [0, 4.6, 4.4, 9] },
      { name: "Bad", typ: "bad", r: [4.4, 4.6, 7.4, 7.4] },
      { name: "Ankleide", typ: "abstell", r: [7.4, 4.6, 10, 7.4] },
      { name: "Flur", typ: "flur", r: [4.4, 7.4, 10, 9] },
    ],
  ],
};

// ---------- v2.6.2: Grundriss nach Fläche (10–500 m²) ----------
// Aufbau je Etage: vorne ein Streifen mit Wohn-/Schlafräumen, in der Mitte der Flur, hinten Küche, Bad,
// weitere Zimmer. Beide Streifen sind gleich tief, damit Flur, Treppe und Schacht auf allen Etagen übereinander liegen.
// Schacht hinten links (erster Raum hinten ist immer ein Nassraum), Strom-Steigleitung hinten rechts.
const kl = (v, a, b) => Math.max(a, Math.min(b, v));
function programm(A, art, diele = true) {
  const vorne = [], hinten = [];
  const R = (name, typ, a) => ({ name, typ, a });
  if (art === "eg") { // Einfamilienhaus Erdgeschoss
    vorne.push(R("Wohnen", "wohnen", A * 0.34), R("Essen", "essen", kl(A * 0.16, 6, 40)));
    hinten.push(R("Küche", "kueche", kl(A * 0.14, 5, 30)));
    if (A >= 30) hinten.push(R("Gäste-WC", "wc", kl(A * 0.04, 2, 3.5)));
    hinten.push(R("Hauswirtschaft", "abstell", kl(A * 0.07, 2.5, 15)));
    if (A >= 60) hinten.push(R("Garderobe", "garderobe", kl(A * 0.05, 3, 12)));
    if (A >= 110) vorne.push(R("Arbeitszimmer", "kind", kl(A * 0.11, 9, 25)));
    return { vorne, hinten, flur: "Flur & Treppe" };
  }
  if (art === "og") { // Einfamilienhaus Obergeschoss
    const nKind = A < 45 ? 1 : Math.min(8, 1 + Math.floor((A - 35) / 28));
    const nBad = A < 120 ? 1 : Math.min(3, 1 + Math.floor((A - 60) / 90));
    hinten.push(R("Bad", "bad", kl(A * 0.12, 4, 14)));
    for (let k = 2; k <= nBad; k++) hinten.push(R(`Bad ${k}`, "bad", kl(A * 0.07, 4, 10)));
    vorne.push(R("Eltern", "schlafen", kl(A * 0.24, 10, 40)));
    if (A >= 60) hinten.push(R("Ankleide", "abstell", kl(A * 0.06, 3, 12)));
    const kinder = Array.from({ length: nKind }, (_, k) => R(nKind === 1 ? "Kind" : `Kind ${k + 1}`, "kind", kl(A * 0.17, 8, 25)));
    verteile(kinder, vorne, hinten);
    if (nKind > 1) [...vorne, ...hinten].filter((r) => r.typ === "kind").forEach((r, k) => { r.name = `Kind ${k + 1}`; });
    return { vorne, hinten, flur: "Flur" };
  }
  // Wohnung auf einer Ebene (Etagenwohnung, Bungalow, Wohnung im Mehrfamilienhaus)
  if (A < 30) {
    vorne.push(R("Wohnen & Schlafen", "wohnen", A * 0.62));
    hinten.push(R("Bad", "bad", Math.max(2.2, A * 0.2)), R("Kochnische", "kueche", Math.max(2, A * 0.18)));
    return { vorne, hinten, flur: null };
  }
  const nZi = A < 55 ? 1 : A < 75 ? 2 : A < 100 ? 3 : Math.min(10, 3 + Math.floor((A - 100) / 45));
  const nBad = A < 130 ? 1 : Math.min(4, 1 + Math.floor((A - 80) / 110));
  hinten.push(R("Bad", "bad", kl(A * 0.07, 3.5, 14)), R("Küche", "kueche", kl(A * 0.09, 4.5, 22)));
  for (let k = 2; k <= nBad; k++) hinten.push(R(`Bad ${k}`, "bad", kl(A * 0.05, 4, 10)));
  if (A >= 80) hinten.push(R("Gäste-WC", "wc", 2.5));
  if (A >= 45) hinten.push(R("Abstellraum", "abstell", kl(A * 0.03, 1.8, 10)));
  vorne.push(R(A >= 60 ? "Wohnen/Essen" : "Wohnen", "wohnen", A * 0.28), R("Schlafen", "schlafen", kl(A * 0.14, 9, 30)));
  const zimmer = Array.from({ length: nZi - 1 }, (_, k) => R(nZi === 2 ? "Kinderzimmer" : `Zimmer ${k + 2}`, "kind", kl(A * 0.11, 8, 22)));
  verteile(zimmer, vorne, hinten);
  if (A < 70 && diele) { hinten.splice(2, 0, R("Flur", "flur", kl(A * 0.08, 3, 6))); } // kleine Wohnung: Diele statt durchgehendem Flur
  if (zimmer.length > 1) [...vorne, ...hinten].filter((r) => r.typ === "kind").forEach((r, k) => { r.name = `Zimmer ${k + 2}`; });
  return { vorne, hinten, flur: A < 70 && diele ? null : "Flur" };
}
// Zimmer immer in den Streifen mit weniger Fläche legen (damit vorne und hinten gleich tief bleiben).
function verteile(liste, vorne, hinten) {
  const sum = (l) => l.reduce((s, r) => s + r.a, 0);
  for (const r of liste) (sum(vorne) <= sum(hinten) ? vorne : hinten).push(r);
}

// Liefert eine Vorlage { W, D, schacht, stromSteig, etagen, treppe } mit lokalen Raum-Rechtecken.
export function grundrissNachFlaeche(A, { art = "whg", etagen = 1, tiefe = 0 } = {}) {
  const progs = art === "efh" && etagen >= 2 ? [programm(A / 2, "eg"), programm(A / 2, "og")] : [programm(A, "whg", !tiefe)];
  const c = progs[0].flur ? (A < 60 ? 1.25 : A > 250 ? 1.8 : 1.5) : 0;
  const netto = (W, D) => {
    const band = (D - c) / 2;
    return progs.reduce((s, pr) => {
      const n = (l) => l.reduce((a, r, i, arr) => a + Math.max(0, (W * (r.a / arr.reduce((x, y) => x + y.a, 0)) - IW) * (band - IW)), 0);
      return s + n(pr.vorne) + n(pr.hinten) + (pr.flur ? Math.max(0, (W - IW) * (c - IW)) : 0);
    }, 0);
  };
  // Mindestbreiten, damit kein Raum zum Schlauch wird (WC 1,2 m, Bad/Küche 1,8 m, Zimmer 2,4 m).
  const MINB = { wc: 1.2, abstell: 1.2, garderobe: 1.4, bad: 1.8, kueche: 1.8, flur: 1.4, stapel: 1.5 };
  // Tiefe fest (Mehrfamilienhaus) oder passend zur Fläche, Breite so lange anpassen, bis die Wohnfläche stimmt.
  const proEtage = A / progs.length;
  const D = tiefe || r1(kl(Math.sqrt(proEtage) * 0.85, 3.6, 13));
  let W = proEtage / D;
  const passe = () => { for (let k = 0; k < 6; k++) W *= A / Math.max(1, netto(W, D)); };
  passe();
  // Passt ein Streifen nicht in die Breite, fallen Nebenräume weg (Abstellraum, Garderobe, Gäste-WC).
  for (let k = 0; k < 6; k++) {
    let weg = false;
    for (const pr of progs) for (const liste of [pr.vorne, pr.hinten]) {
      if (liste.reduce((a, r) => a + (MINB[r.typ] || 2.4), 0) <= W) continue;
      const i = ["abstell", "garderobe", "wc"].map((t) => liste.findIndex((r) => r.typ === t)).find((i) => i >= 0);
      if (i !== undefined) { liste.splice(i, 1); weg = true; }
    }
    if (!weg) break;
    passe();
  }
  // v16.9.0 – präziser: Gäste-WC und Abstellraum nicht mehr als 1 m breite, 3,7 m tiefe Schläuche.
  // Liegen beide nebeneinander (hinten), teilen sie sich eine Spalte: WC vorne am Flur, Abstellraum
  // dahinter (Tür zur Küche, wie eine Speisekammer). Das ergibt realistische Maße um 1,5 × 1,8 m.
  const band0 = (D - c) / 2;
  let gestapelt = false;
  if (band0 >= 2.8) for (const pr of progs) {
    const l = pr.hinten;
    const iW = l.findIndex((r) => r.typ === "wc"), iA = l.findIndex((r) => r.typ === "abstell");
    if (iW < 0 || iA < 0) continue;
    const wc = l[iW], ab = l[iA];
    l.splice(Math.max(iW, iA), 1); l.splice(Math.min(iW, iA), 1);
    const iK = l.findIndex((r) => r.typ === "kueche");
    l.splice(iK >= 0 ? iK + 1 : l.length, 0, { name: "", typ: "stapel", a: wc.a + ab.a, teile: [wc, ab] });
    gestapelt = true;
  }
  if (gestapelt) passe();
  W = r1(W);
  const band = (D - c) / 2;
  const breiten = (liste) => {
    const sum = liste.reduce((s, r) => s + r.a, 0);
    let b = liste.map((r) => (W * r.a) / sum);
    const mins = liste.map((r) => MINB[r.typ] || 2.4);
    const minSum = mins.reduce((a, v) => a + v, 0);
    if (minSum >= W) return mins.map((m) => (m * W) / minSum);
    for (let k = 0; k < 5; k++) {
      const fest = b.map((v, i) => v < mins[i]);
      if (!fest.some(Boolean)) break;
      const rest = W - b.reduce((a, v, i) => a + (fest[i] ? mins[i] : 0), 0);
      const frei = b.reduce((a, v, i) => a + (fest[i] ? 0 : v), 0);
      b = b.map((v, i) => (fest[i] ? mins[i] : (v * rest) / frei));
    }
    return b;
  };
  const reihe = (liste, z0, z1) => {
    const bs = breiten(liste);
    let x = 0;
    return liste.map((r, i) => {
      const w = i === liste.length - 1 ? W - x : r1(bs[i]);
      let raum;
      if (r.typ === "stapel") { // vorne (am Flur) das WC, dahinter der Abstellraum
        const [a, b] = r.teile, tief = z1 - z0;
        const zm = r1(z0 + kl(tief * (a.a / (a.a + b.a)), 1.5, tief - 1.2));
        raum = [{ name: a.name, typ: a.typ, r: [r1(x), r1(z0), r1(x + w), zm] }, { name: b.name, typ: b.typ, r: [r1(x), zm, r1(x + w), r1(z1)] }];
      } else raum = [{ name: r.name, typ: r.typ, r: [r1(x), r1(z0), r1(x + w), r1(z1)] }];
      x += w;
      return raum;
    }).flat();
  };
  const plaene = progs.map((pr) => [
    ...reihe(pr.vorne, 0, band),
    ...(pr.flur ? [{ name: pr.flur, typ: "flur", r: [0, r1(band), W, r1(band + c)] }] : []),
    ...reihe(pr.hinten, band + c, D),
  ]);
  return {
    W, D,
    schacht: [0.35, r1(D - 0.3)],
    stromSteig: [r1(Math.max(0.3, W - 0.3)), r1(D - 0.4)],
    etagen: plaene,
    treppe: c ? { z: r1(band + c / 2), xa: r1(W - 0.4), xb: r1(Math.max(0.4, W - 5.2)) } : null,
  };
}

// Welche Vorlage gilt? Ohne Flächenwunsch bleiben die bewährten festen Grundrisse.
function vorlageFuer(p) {
  if (p.einzel) return grundrissNachFlaeche(p.flaeche || 80, { art: "whg" });
  if (p.typ === "efh") {
    if (p.flaeche) return grundrissNachFlaeche(p.flaeche, { art: "efh", etagen: p.etagen });
    return { W: EFH.W, D: EFH.D, schacht: EFH.schacht, stromSteig: EFH.stromSteig, etagen: EFH.etagen, treppe: { z: 8.2, xa: EFH.W - 0.4, xb: 4.8 } };
  }
  if (p.whgFlaeche) return grundrissNachFlaeche(p.whgFlaeche, { art: "whg", tiefe: MFH_WHG.D });
  return { W: MFH_WHG.W, D: MFH_WHG.D, schacht: MFH_WHG.schacht, etagen: [MFH_WHG.raeume] };
}

// ---------- Gebäude-Aufteilung ----------
// Liefert Wohnungs-Slots (Position + Spiegelung) und Treppenhäuser in Weltkoordinaten (Mitte x=0, z=0).
function layout(p, V) {
  if (p.typ === "efh" || p.einzel) {
    const B = V.W, T = V.D;
    return { B, T, slots: [{ x0: -B / 2, mirror: false, kern: null }], kerne: [] };
  }
  const { W, D } = V;
  const n = p.whgProEtage;
  const module = [];
  for (let i = 0; i < n; i += 2) module.push(Math.min(2, n - i));
  const B = module.reduce((s, k) => s + MFH_KERN + k * W, 0);
  const T = D;
  let x = -B / 2;
  const slots = [], kerne = [];
  for (const k of module) {
    const kern = { x0: x + W, x1: x + W + MFH_KERN };
    slots.push({ x0: x, mirror: false, kern });
    x += W;
    kerne.push(kern);
    x += MFH_KERN;
    if (k === 2) { slots.push({ x0: x, mirror: true, kern }); x += W; }
  }
  return { B, T, slots, kerne };
}

// Lokal → Welt für einen Wohnungs-Slot.
function trafo(slot, W, T) {
  const tx = (xl) => (slot.mirror ? slot.x0 + W - xl : slot.x0 + xl);
  const tz = (zl) => -T / 2 + zl;
  return {
    pt: (xl, zl) => [tx(xl), tz(zl)],
    rect: ([a, b, c, d]) => { const xa = tx(a), xb = tx(c); return [Math.min(xa, xb), tz(b), Math.max(xa, xb), tz(d)]; },
  };
}

// ---------- Ausbau pro Raum ----------
function nearestEdge(r, s) {
  const [x0, z0, x1, z1] = r;
  const c = [
    { e: "x0", d: Math.abs(s[0] - x0) }, { e: "x1", d: Math.abs(s[0] - x1) },
    { e: "z0", d: Math.abs(s[1] - z0) }, { e: "z1", d: Math.abs(s[1] - z1) },
  ];
  return c.sort((a, b) => a.d - b.d)[0].e;
}
// Punkt an einer Raumwand: t = Position entlang der Wand, tiefe = Abstand von der Wand nach innen.
function anWand(r, e, t, tiefe) {
  const [x0, z0, x1, z1] = r;
  if (e === "x0") return [x0 + tiefe, t];
  if (e === "x1") return [x1 - tiefe, t];
  if (e === "z0") return [t, z0 + tiefe];
  return [t, z1 - tiefe];
}
const entlangX = (e) => e === "z0" || e === "z1";

// Sanitär- und Küchen-Anschlüsse an der Wand, die dem Schacht am nächsten ist.
function anschluesse(raum, schacht) {
  const e = nearestEdge(raum.r, schacht);
  const [x0, z0, x1, z1] = raum.r;
  const a = entlangX(e) ? x0 : z0, b = entlangX(e) ? x1 : z1;
  const s = entlangX(e) ? schacht[0] : schacht[1];
  const nah = s - a < b - s ? a : b, fern = nah === a ? b : a, dir = fern > nah ? 1 : -1;
  const clamp = (v) => Math.max(a + 0.45, Math.min(b - 0.45, v));
  const L = b - a;
  const list = [];
  if (raum.typ === "kueche") {
    list.push({ was: "spuele", t: clamp(nah + dir * 1.0), kw: true, ww: true, aw: true, h: 0.9 });
    list.push({ was: "zeile", t: nah + dir * Math.min(L, 3.2) / 2 + dir * 0.1, breite: Math.min(L - 0.3, 3.2) });
    list.push({ was: "kuehl", t: fern - dir * 0.4 });
  } else if (raum.typ === "bad") {
    list.push({ was: "wc", t: clamp(nah + dir * 0.6), kw: true, aw: true, h: 0.5 });
    list.push({ was: "wt", t: clamp(nah + dir * 1.6), kw: true, ww: true, aw: true, h: 0.85 });
    if (L >= 3.6) list.push({ was: "wanne", t: fern - dir * 0.9, kw: true, ww: true, aw: true, h: 0.6 });
    else list.push({ was: "dusche", t: fern - dir * 0.5, kw: true, ww: true, aw: true, h: 1.1 });
  } else if (raum.typ === "wc") {
    list.push({ was: "wc", t: clamp(nah + dir * 0.5), kw: true, aw: true, h: 0.5 });
    list.push({ was: "wt", t: clamp(nah + dir * 1.3), kw: true, ww: true, aw: true, h: 0.85 });
  }
  return { e, list };
}

// Fußbodenheizung: Schlange im Raum, beginnt am Heizkreisverteiler.
function fbhSchlange(raum, start, y) {
  const [x0, z0, x1, z1] = raum.r, inset = 0.3, abstand = 0.5;
  const w = x1 - x0, d = z1 - z0;
  if (w < 1 || d < 1) return null;
  const pts = [];
  if (w >= d) {
    const n = Math.max(1, Math.floor((d - 2 * inset) / abstand));
    for (let k = 0; k <= n; k++) {
      const z = z0 + inset + k * ((d - 2 * inset) / n);
      const a = [x0 + inset, y, z], b = [x1 - inset, y, z];
      pts.push(...(k % 2 ? [b, a] : [a, b]));
    }
  } else {
    const n = Math.max(1, Math.floor((w - 2 * inset) / abstand));
    for (let k = 0; k <= n; k++) {
      const x = x0 + inset + k * ((w - 2 * inset) / n);
      const a = [x, y, z0 + inset], b = [x, y, z1 - inset];
      pts.push(...(k % 2 ? [b, a] : [a, b]));
    }
  }
  // Anbindung vom Heizkreisverteiler: erst entlang x, dann entlang z (keine Schrägen quer durch den Raum).
  const f = pts[0];
  return [[start[0], y, start[1]], [f[0], y, start[1]], ...pts];
}

// ---------- Haupt-Generator ----------
export function buildHouse(p) {
  const V = vorlageFuer(p);
  const { B, T, slots, kerne } = layout(p, V);
  const E = p.etagen;
  const efh = p.typ === "efh";
  const ohneKern = efh || p.einzel; // Haus/Wohnung ohne Treppenhaus mit Aufzug
  const W = V.W;
  const tiefKeller = p.keller ? -GH : 0;
  const teileKeller = [], teileDach = [], etagenTeile = Array.from({ length: E }, () => []);
  const L = { kaltwasser: [], warmwasser: [], abwasser: [], heizung: [], strom: [] };
  const laenge = { kaltwasser: 0, warmwasser: 0, abwasser: 0, heizung: 0, strom: 0 };
  const add = (ebene, teil) => { L[ebene].push(teil); if (teil.form === "rohr") laenge[ebene] += len(teil.punkte); };
  const hausEtagen = [];
  let whgNr = 0, stromkreise = 0;

  // Schacht-Punkte (Welt) je Wohnungs-Slot.
  const schachtVon = slots.map((slot) => { const tf = trafo(slot, W, T); return tf.pt(...V.schacht); });
  // Strom-Steigleitung je Slot (MFH: im Elektroschacht des Treppenhauses, EFH: Ecke Hauswirtschaft).
  const stromVon = slots.map((slot) => (ohneKern ? trafo(slot, W, T).pt(...V.stromSteig) : [slot.kern.x0 + 4.1, -T / 2 + 10.1]));
  const OFF = { kaltwasser: [-0.1, 0], warmwasser: [-0.03, 0], hvl: [0.04, 0], hrl: [0.11, 0], abwasser: [0, 0.2] };
  const riserPt = (s, k) => [s[0] + OFF[k][0], s[1] + OFF[k][1]];

  const flaeche = (r) => r1(Math.max(0, (r[2] - r[0] - IW) * (r[3] - r[1] - IW)));

  // ---- Keller ----
  if (p.keller) {
    const y0 = -GH;
    teileKeller.push(box([0, y0 - 0.15, 0], [B + 0.6, 0.3, T + 0.6], "cyan", "struktur", -1)); // Bodenplatte
    const kRaeume = [];
    slots.forEach((slot, i) => {
      if (efh) {
        const kt = r1(Math.min(4, B / 2));
        kRaeume.push({ name: "Technik", typ: "technik", r: [-B / 2, -T / 2, -B / 2 + kt, T / 2] });
        kRaeume.push({ name: "Kellerraum", typ: "keller", r: [-B / 2 + kt, -T / 2, B / 2, T / 2] });
      } else {
        kRaeume.push({ name: `Mieterkeller ${i + 1}`, typ: "keller", r: [slot.x0, -T / 2, slot.x0 + W, T / 2] });
      }
    });
    kerne.forEach((k, i) => kRaeume.push({ name: i === 0 ? "Technik & Hausanschluss" : "Treppenhaus", typ: i === 0 ? "technik" : "treppenhaus", r: [k.x0, -T / 2, k.x1, T / 2] }));
    const kPlan = { waende: [], fenster: [], tueren: [] };
    teileKeller.push(...etageInnen({ raeume: kRaeume.map((r) => ({ ...r, whg: null })), B, T, y0, etage: -1, hoehe: LICHT, AW, IW, eg: false, efh, ohneKern, keller: true, plan: kPlan }));
    kPlan.moebel = moebelUmrisse(teileKeller, y0);
    for (const raum of kRaeume) {
      const [x0, z0, x1, z1] = raum.r;
      teileKeller.push(text([(x0 + x1) / 2, y0 + 1.3, (z0 + z1) / 2], `${raum.name} · ${fmt(flaeche(raum.r))} m²`, "weiss", "raeume", -1, { nurEtage: true }));
    }
    teileKeller.push(text([0, y0 + 2.2, -T / 2 - 0.6], "Keller · Stahlbeton WU", "cyan", "struktur", -1));
    hausEtagen.push({ nr: -1, name: "Keller", kurz: "KG", y: y0, raeume: kRaeume.map((r) => ({ name: r.name, typ: r.typ, flaeche: flaeche(r.r), masse: lichteMasse(r.r), rect: r.r.map(r1) })), wohnungen: [], schaechte: schachtVon.map((s) => s.map(r1)), plan: kPlan });
  }

  // ---- Geschosse ----
  for (let i = 0; i < E; i++) {
    const y0 = i * GH;
    const out = etagenTeile[i];
    out.push(box([0, y0 - DECKE / 2, 0], [B, DECKE, T], "cyan", "struktur", i)); // Decke/Boden
    const innenRaeume = [], etagenRaeume = [], wohnungen = [];

    // Treppenhäuser (MFH)
    for (const k of kerne) {
      const kr = [k.x0, -T / 2, k.x1, T / 2];
      innenRaeume.push({ name: "Treppenhaus", typ: "treppenhaus", r: kr, whg: null });
      const zl = (v) => -T / 2 + v;
      out.push(lauf([k.x0 + 1.3, y0, zl(4.4)], [k.x0 + 1.3, y0 + GH / 2, zl(1.4)], 2.0, "struktur", i));
      out.push(lauf([k.x0 + 3.5, y0 + GH / 2, zl(1.4)], [k.x0 + 3.5, y0 + GH, zl(4.4)], 2.0, "struktur", i));
      // Einzelne Stufen statt nur zwei schräger Rampen.
      for (let st = 0; st < 9; st++) {
        const y1 = y0 + (st + 0.5) * (GH / 2 / 9);
        const z1 = zl(4.4 - (st + 0.5) * (3 / 9));
        out.push(box([k.x0 + 1.3, y1, z1], [1.85, 0.09, 0.34], "chrom", "struktur", i));
        const y2 = y0 + GH / 2 + (st + 0.5) * (GH / 2 / 9);
        const z2 = zl(1.4 + (st + 0.5) * (3 / 9));
        out.push(box([k.x0 + 3.5, y2, z2], [1.85, 0.09, 0.34], "chrom", "struktur", i));
      }
      out.push(box([(k.x0 + k.x1) / 2, y0 + GH / 2 - 0.1, zl(0.85)], [MFH_KERN - 0.4, 0.2, 1.1], "cyan", "struktur", i)); // Zwischenpodest
      // Aufzugsschacht, Führungsschienen, Fahrkorb, Tür und Bedienelemente je Haltestelle.
      out.push(box([k.x0 + 1.4, y0 + LICHT / 2, zl(8.4)], [1.8, LICHT, 1.9], "glas", "struktur", i)); // Schachtverglasung
      out.push(box([k.x0 + 1.4, y0 + 1.12, zl(8.4)], [1.25, 2.05, 1.35], "chrom", "raeume", i)); // Fahrkorb
      out.push(box([k.x0 + 1.4, y0 + 1.08, zl(7.68)], [1.08, 1.95, 0.045], "glas", "raeume", i)); // Kabinentür
      out.push(box([k.x0 + 0.82, y0 + LICHT / 2, zl(8.4)], [0.07, LICHT, 0.07], "chrom", "struktur", i)); // Führungsschiene links
      out.push(box([k.x0 + 1.98, y0 + LICHT / 2, zl(8.4)], [0.07, LICHT, 0.07], "chrom", "struktur", i)); // Führungsschiene rechts
      out.push(box([k.x0 + 1.4, y0 + 1.02, zl(7.43)], [1.35, 2.05, 0.08], "chrom", "struktur", i)); // Schachttür
      out.push(box([k.x0 + 2.28, y0 + 1.12, zl(7.35)], [0.12, 0.22, 0.06], "gelb", "raeume", i)); // Rufknopf
      out.push(box([k.x0 + 4.1, y0 + LICHT / 2, zl(10.1)], [0.8, LICHT, 0.8], "gelb", "struktur", i)); // Elektroschacht
      out.push(box([(k.x0 + k.x1) / 2, y0 + 0.01, 0], [MFH_KERN - 0.15, 0.02, T - 0.15], "grau", "raeume", i));
      out.push(text([(k.x0 + k.x1) / 2, y0 + 2.2, zl(6)], "Treppenhaus · Aufzug mit Fahrkorb", "weiss", "raeume", i, { nurEtage: true }));
      etagenRaeume.push({ name: "Treppenhaus", typ: "treppenhaus", flaeche: flaeche(kr), masse: lichteMasse(kr), rect: kr.map(r1) });
    }

    slots.forEach((slot, si) => {
      const tf = trafo(slot, W, T);
      const vorlage = V.etagen[i] || V.etagen[V.etagen.length - 1];
      const raeume = vorlage.map((v) => ({ ...v, r: tf.rect(v.r) }));
      const schacht = schachtVon[si];
      let whgName = null;
      if (!efh) { whgNr += 1; whgName = `Whg ${i + 1}.${si + 1}`; }
      let whgFlaeche = 0;
      for (const raum of raeume) {
        innenRaeume.push({ name: raum.name, typ: raum.typ, r: raum.r, whg: si });
        const [x0, z0, x1, z1] = raum.r, f = flaeche(raum.r);
        whgFlaeche += f;
        const [mw, md] = lichteMasse(raum.r); // v16.9.0: in 3D auch die Innenmaße am Raumschild
        out.push(text([(x0 + x1) / 2, y0 + 1.2, (z0 + z1) / 2], `${raum.name} ${fmt(f)} m² · ${fmt(mw, 2)} × ${fmt(md, 2)} m`, "weiss", "raeume", i, { nurEtage: true }));
        etagenRaeume.push({ name: raum.name, typ: raum.typ, flaeche: f, masse: lichteMasse(raum.r), rect: raum.r.map(r1), whg: whgName || (efh ? "Haus" : null) });

        // Sanitär-Gegenstände + Wasser/Abwasser
        if (nass.has(raum.typ)) {
          const { e, list } = anschluesse(raum, schacht);
          for (const o of list) {
            out.push(...sanitaerTeil(raum, e, o, y0, i));
            if (!o.kw && !o.ww && !o.aw) continue;
            const [fx, fz] = anWand(raum.r, e, o.t, 0.12);
            if (o.kw) { const s = riserPt(schacht, "kaltwasser"); add("kaltwasser", rohr([[s[0], y0 + 0.3, s[1]], [fx, y0 + 0.3, s[1]], [fx, y0 + 0.3, fz], [fx, y0 + o.h, fz]], 0.04, "blau", "kaltwasser", i)); }
            if (o.ww) { const s = riserPt(schacht, "warmwasser"); add("warmwasser", rohr([[s[0], y0 + 0.38, s[1] + 0.05], [fx + 0.06, y0 + 0.38, s[1] + 0.05], [fx + 0.06, y0 + 0.38, fz], [fx + 0.06, y0 + o.h, fz]], 0.04, "rot", "warmwasser", i)); }
            if (o.aw) { const s = riserPt(schacht, "abwasser"); add("abwasser", rohr([[fx - 0.06, y0 + 0.3, fz], [fx - 0.06, y0 + 0.16, fz], [fx - 0.06, y0 + 0.12, s[1]], [s[0], y0 + 0.08, s[1]]], o.was === "wc" ? 0.1 : 0.06, "braun", "abwasser", i)); }
          }
        }
      }
      if (efh && i === 0) whgName = "Haus";

      // Heizkreisverteiler im Flur (nah am Schacht) + Fußbodenheizung je Raum
      const flur = raeume.find((r) => r.typ === "flur") || raeume[0];
      const eF = nearestEdge(flur.r, schacht);
      const [hx, hz] = anWand(flur.r, eF, Math.max(entlangX(eF) ? flur.r[0] + 0.5 : flur.r[1] + 0.5, Math.min(entlangX(eF) ? flur.r[2] - 0.5 : flur.r[3] - 0.5, entlangX(eF) ? schacht[0] : schacht[1])), 0.1);
      add("heizung", wandBoxPlain([hx, y0 + 0.55, hz], eF, [0.8, 0.7, 0.12], "orange", i));
      const sV = riserPt(schacht, "hvl"), sR = riserPt(schacht, "hrl");
      add("heizung", rohr([[sV[0], y0 + 0.5, sV[1]], [hx, y0 + 0.5, sV[1]], [hx, y0 + 0.5, hz]], 0.04, "orange", "heizung", i));
      add("heizung", rohr([[sR[0], y0 + 0.44, sR[1]], [hx + 0.08, y0 + 0.44, sR[1]], [hx + 0.08, y0 + 0.44, hz]], 0.04, "hellorange", "heizung", i));
      for (const raum of raeume) {
        if (raum.typ === "abstell" && flaeche(raum.r) < 6) continue;
        const pts = fbhSchlange(raum, [hx, hz], y0 + 0.07);
        if (pts) add("heizung", rohr(pts, 0.025, "orange", "heizung", i));
      }

      // Strom: Steigleitung → Unterverteilung im Flur → Deckenauslass je Raum
      const sp = stromVon[si];
      const eU = entlangX(eF) ? eF : eF; // gleiche Wand wie der Verteiler
      const tU = entlangX(eU) ? (flur.r[0] + flur.r[2]) / 2 + 0.6 : (flur.r[1] + flur.r[3]) / 2 + 0.6;
      const [ux, uz] = anWand(flur.r, eU, tU, 0.1);
      add("strom", wandBoxPlain([ux, y0 + 1.6, uz], eU, [0.5, 0.7, 0.12], "gelb", i));
      add("strom", rohr([[sp[0], y0 + 2.6, sp[1]], [sp[0], y0 + 2.6, uz], [ux, y0 + 2.6, uz], [ux, y0 + 1.95, uz]], 0.03, "gelb", "strom", i));
      for (const raum of raeume) {
        const cx = (raum.r[0] + raum.r[2]) / 2, cz = (raum.r[1] + raum.r[3]) / 2;
        add("strom", rohr([[ux, y0 + 2.62, uz], [ux, y0 + 2.62, cz], [cx, y0 + 2.62, cz], [cx, y0 + 2.45, cz]], 0.02, "gelb", "strom", i));
        add("strom", { form: "kugel", pos: [cx, y0 + 2.42, cz].map(r1), radius: 0.06, farbe: "gelb", ebene: "strom", etage: i });
        stromkreise += 1;
      }

      if (whgName && !efh) {
        const zimmer = raeume.filter((r) => ["wohnen", "schlafen", "kind"].includes(r.typ)).length;
        const ux0 = slot.x0, ux1 = slot.x0 + W;
        out.push(text([(ux0 + ux1) / 2, y0 + 2.1, -T / 2 - 0.4], `${whgName} · ${zimmer} Zi · ${fmt(whgFlaeche)} m²`, "cyan", "raeume", i));
        wohnungen.push({ name: whgName, zimmer, flaeche: r1(whgFlaeche), rect: [ux0, -T / 2, ux1, T / 2].map(r1) });
      }
    });

    const ePlan = { waende: [], fenster: [], tueren: [] };
    out.unshift(...etageInnen({ raeume: innenRaeume, B, T, y0, etage: i, hoehe: LICHT, AW, IW, eg: i === 0, efh, ohneKern, plan: ePlan }));
    ePlan.moebel = moebelUmrisse(out, y0);
    if (efh && i <= 1 && E > 1 && V.treppe) ePlan.treppe = { von: [r1(-B / 2 + V.treppe.xa), r1(-T / 2 + V.treppe.z)], bis: [r1(-B / 2 + V.treppe.xb), r1(-T / 2 + V.treppe.z)], breite: 1.0, stufen: 16 };
    if (kerne.length) ePlan.kerne = kerne.map((k) => ({ x0: r1(k.x0), x1: r1(k.x1) }));
    hausEtagen.push({ nr: i, name: etagenName(i), kurz: etagenKurz(i), y: y0, raeume: etagenRaeume, wohnungen, schaechte: schachtVon.map((s) => s.map(r1)), plan: ePlan });
  }
  if (efh) {
    // Einfamilienhaus: gerade Treppe im Flur vom EG ins OG.
    if (E > 1 && V.treppe) etagenTeile[0].push(lauf([-B / 2 + V.treppe.xa, 0, -T / 2 + V.treppe.z], [-B / 2 + V.treppe.xb, GH, -T / 2 + V.treppe.z], 1.0, "struktur", 0));
    const eg = hausEtagen.find((e) => e.nr === 0), og = hausEtagen.find((e) => e.nr === 1);
    const fl = (e) => (e ? e.raeume.reduce((s, r) => s + r.flaeche, 0) : 0);
    const wf = fl(eg) + fl(og);
    const zimmer = [eg, og].flatMap((e) => (e ? e.raeume : [])).filter((r) => ["wohnen", "schlafen", "kind", "essen"].includes(r.typ)).length;
    if (eg) eg.wohnungen.push({ name: "Einfamilienhaus", zimmer, flaeche: r1(wf), rect: [-B / 2, -T / 2, B / 2, T / 2] });
    etagenTeile[0].push(text([0, 2.1, -T / 2 - 0.4], `Einfamilienhaus · ${zimmer} Zimmer · ${fmt(wf)} m²`, "cyan", "raeume", 0));
  }

  // ---- Dach ----
  const yD = E * GH;
  let pvKwp = 0;
  const teileUmfeld = [];
  if (p.einzel) {
    // v6.7.0 – Kevin: „Wohnung“ baute ein Haus mit Dach und Solaranlage. Eine Wohnung liegt IN einem Gebäude:
    // kein Dach, keine PV, keine Wärmepumpe im Garten. Dafür zeigt Friday das Haus drumherum nur angedeutet
    // (Treppenhaus mit Wohnungstür, Nachbarwohnung, Decke darüber und Geschoss darunter als Glas).
    umfeldWohnung(teileUmfeld, hausEtagen.find((e) => e.nr === 0)?.raeume || [], B, T);
  } else if (efh) {
    const s = T / 2 + 0.5, neig = 35, tan = Math.tan((neig * Math.PI) / 180);
    const Ls = s / Math.cos((neig * Math.PI) / 180);
    teileDach.push(box([0, yD - DECKE / 2, 0], [B, DECKE, T], "cyan", "struktur", E));
    teileDach.push(box([0, yD + (s / 2) * tan, -s / 2], [B + 0.8, 0.25, Ls], "cyan", "struktur", E, { drehung: [-neig, 0, 0] }));
    teileDach.push(box([0, yD + (s / 2) * tan, s / 2], [B + 0.8, 0.25, Ls], "cyan", "struktur", E, { drehung: [neig, 0, 0] }));
    teileDach.push(box([0, yD + (s / 2) * tan + 0.16, -s / 2 - 0.05], [B - 1.5, 0.05, Ls - 1.2], "blau", "struktur", E, { drehung: [-neig, 0, 0] }));
    pvKwp = ((B - 1.5) * (Ls - 1.2)) * 0.21;
    teileDach.push(text([0, yD + s * tan + 0.8, 0], `Satteldach 35° · PV ca. ${fmt(pvKwp, 1)} kWp`, "cyan", "struktur", E));
  } else {
    teileDach.push(box([0, yD - DECKE / 2 + 0.05, 0], [B + 0.3, 0.35, T + 0.3], "cyan", "struktur", E));
    teileDach.push(box([0, yD + 0.4, -T / 2], [B + 0.3, 0.6, 0.2], "cyan", "struktur", E), box([0, yD + 0.4, T / 2], [B + 0.3, 0.6, 0.2], "cyan", "struktur", E));
    teileDach.push(box([-B / 2, yD + 0.4, 0], [0.2, 0.6, T], "cyan", "struktur", E), box([B / 2, yD + 0.4, 0], [0.2, 0.6, T], "cyan", "struktur", E));
    const reihen = Math.max(1, Math.floor((T - 2) / 2.2));
    for (let k = 0; k < reihen; k++) {
      const z = -T / 2 + 1.4 + k * 2.2;
      teileDach.push(box([0, yD + 0.55, z], [B - 2, 0.05, 1.7], "blau", "struktur", E, { drehung: [-15, 0, 0] }));
    }
    pvKwp = reihen * (B - 2) * 1.7 * 0.21;
    for (const k of kerne) teileDach.push(box([(k.x0 + k.x1) / 2, yD + 1.4, -T / 2 + 8.4], [2.4, 2.6, 2.4], "cyan", "struktur", E)); // Aufzugsüberfahrt
    teileDach.push(text([0, yD + 2.2, -T / 2], `Flachdach mit PV ca. ${fmt(pvKwp, 0)} kWp`, "cyan", "struktur", E));
  }

  // ---- Haustechnik im Keller (oder Hauswirtschaftsraum ohne Keller) ----
  const yT = p.keller ? -GH : 0; // Fußboden Technik
  const tech = ohneKern
    ? { puffer: [-B / 2 + 0.8, -T / 2 + 1.0], ww: [-B / 2 + 2.0, -T / 2 + 1.0], zaehler: [-B / 2 + 0.25, T / 2 - 1.2], ha: [-B / 2 + 0.25, T / 2 - 2.4], wp: [-B / 2 - 1.6, 0] }
    : (() => { const k = kerne[0]; return { puffer: [k.x0 + 1.0, -T / 2 + 1.0], ww: [k.x0 + 2.2, -T / 2 + 1.0], zaehler: [k.x0 + 3.0, T / 2 - 0.3], ha: [k.x0 + 1.0, T / 2 - 0.3], wp: [k.x0 + 2.5, T / 2 + 2.2] }; })();
  if (!p.keller && ohneKern) { tech.puffer = [-B / 2 + 0.6, T / 2 - 1.0]; tech.ww = [-B / 2 + Math.min(1.6, B - 0.6), T / 2 - 1.0]; tech.zaehler = [-B / 2 + 0.25, -T / 2 + Math.min(5.6, T * 0.45)]; tech.ha = [-B / 2 + 0.25, -T / 2 + Math.min(6.4, T * 0.55)]; }
  const wohnflaeche = hausEtagen.filter((e) => e.nr >= 0).reduce((s, e) => s + e.raeume.filter((r) => r.typ !== "treppenhaus").reduce((a, r) => a + r.flaeche, 0), 0);
  const heizlast = Math.max(6, Math.round((wohnflaeche * 35) / 1000)); // ca. 35 W/m² (Neubau-Effizienzhaus, grobe Schätzung)
  const anzahlWhg = efh ? 1 : whgNr;
  const speicherL = efh ? 300 : Math.round((200 + anzahlWhg * 60) / 100) * 100;
  const pufferL = Math.max(200, Math.round((heizlast * 25) / 100) * 100);
  const yS = p.keller ? -0.35 : GH * E; // Sammelleitungen: unter der Kellerdecke (ohne Keller: hier vereinfacht ebenfalls unten)
  const yColl = p.keller ? { kaltwasser: -0.35, warmwasser: -0.45, hvl: -0.55, hrl: -0.65 } : { kaltwasser: 0.2, warmwasser: 0.25, hvl: 0.3, hrl: 0.35 };
  const sz = schachtVon[0][1];
  const xs = (k) => schachtVon.map((s) => riserPt(s, k)[0]);
  const sammel = (k, x0, farbe, ebene, d) => {
    const all = [...xs(k), x0];
    add(ebene, rohr([[Math.min(...all), yColl[k], sz + OFF[k][1]], [Math.max(...all), yColl[k], sz + OFF[k][1]]], d, farbe, ebene, -1));
  };
  // Steigleitungen pro Etage (Keller → oberstes Geschoss)
  const steig = (k, farbe, ebene, d, von = yColl[k], bis = (E - 1) * GH + 0.6) => {
    for (const s of schachtVon) {
      const [x, z] = riserPt(s, k);
      if (p.keller) add(ebene, rohr([[x, von, z], [x, 0, z]], d, farbe, ebene, -1));
      for (let i = 0; i < E; i++) add(ebene, rohr([[x, i === 0 && !p.keller ? von : i * GH, z], [x, Math.min(bis, (i + 1) * GH), z]], d, farbe, ebene, i));
    }
  };
  const tl = { kaltwasser: [], warmwasser: [], abwasser: [], heizung: [], strom: [] }; // Beschriftungen

  // Kaltwasser
  const W1 = p.einzel; // Wohnung: Wasser, Wärme und Strom kommen über die Steigleitungen des Hauses (von unten)
  add("kaltwasser", box([tech.ha[0], yT + 1.0, tech.ha[1]], [0.25, 0.5, 0.4], "blau", "kaltwasser", -1));
  add("kaltwasser", rohr([[tech.ha[0], yT + 0.6, ohneKern ? tech.ha[1] : T / 2 + 3], [tech.ha[0], yT + 0.6, tech.ha[1]], [tech.ha[0], yColl.kaltwasser, tech.ha[1]], [tech.ha[0], yColl.kaltwasser, sz]], 0.06, "blau", "kaltwasser", -1));
  if (W1) add("kaltwasser", rohr([[tech.ha[0], -GH, tech.ha[1]], [tech.ha[0], yT + 0.6, tech.ha[1]]], 0.06, "blau", "kaltwasser", -1));
  else if (ohneKern) add("kaltwasser", rohr([[-B / 2 - 3, yT + 0.6, tech.ha[1]], [tech.ha[0], yT + 0.6, tech.ha[1]]], 0.06, "blau", "kaltwasser", -1));
  sammel("kaltwasser", tech.ha[0], "blau", "kaltwasser", 0.06);
  add("kaltwasser", rohr([[tech.ha[0], yColl.kaltwasser, sz], [tech.ww[0], yColl.kaltwasser, sz], [tech.ww[0], yColl.kaltwasser, tech.ww[1]], [tech.ww[0], yT + 0.2, tech.ww[1]]], 0.05, "blau", "kaltwasser", -1));
  steig("kaltwasser", "blau", "kaltwasser", 0.05);
  tl.kaltwasser.push(text([tech.ha[0], yT + 1.6, tech.ha[1]], W1 ? "Wasserzähler der Wohnung (Steigleitung aus dem Keller)" : "Hausanschluss Wasser + Zähler", "blau", "kaltwasser", -1));
  tl.kaltwasser.push(text([schachtVon[0][0] - 0.6, (E - 1) * GH + 1.6, sz], "Steigleitung Kaltwasser", "blau", "kaltwasser", E - 1));

  // Warmwasser
  add("warmwasser", W1 ? box([tech.ww[0], yT + 1.4, tech.ww[1]], [0.5, 0.7, 0.3], "rot", "warmwasser", -1) : zyl([tech.ww[0], yT + 1.0, tech.ww[1]], 0.38, 1.9, "rot", "warmwasser", -1));
  add("warmwasser", rohr([[tech.ww[0], yT + 1.95, tech.ww[1]], [tech.ww[0], yColl.warmwasser, tech.ww[1]], [tech.ww[0], yColl.warmwasser, sz + OFF.warmwasser[1]]], 0.05, "rot", "warmwasser", -1));
  sammel("warmwasser", tech.ww[0], "rot", "warmwasser", 0.05);
  steig("warmwasser", "rot", "warmwasser", 0.05);
  tl.warmwasser.push(text([tech.ww[0], yT + 2.4, tech.ww[1]], W1 ? "Frischwasser-Modul (Warmwasser aus der Hausheizung)" : `Warmwasserspeicher ${speicherL} l`, "rot", "warmwasser", -1));
  tl.warmwasser.push(text([schachtVon[0][0] + 0.6, (E - 1) * GH + 2.0, sz], "Warmwasser + Zirkulation", "rot", "warmwasser", E - 1));

  // Heizung (Luft-Wärmepumpe → Pufferspeicher → Steigleitungen → Fußbodenheizung)
  if (W1) {
    add("heizung", box([tech.puffer[0], yT + 1.2, tech.puffer[1]], [0.6, 0.9, 0.35], "orange", "heizung", -1)); // Wohnungsstation
    add("heizung", rohr([[tech.puffer[0], -GH, tech.puffer[1]], [tech.puffer[0], yT + 0.75, tech.puffer[1]]], 0.05, "orange", "heizung", -1));
    add("heizung", rohr([[tech.puffer[0] + 0.1, -GH, tech.puffer[1]], [tech.puffer[0] + 0.1, yT + 0.75, tech.puffer[1]]], 0.05, "hellorange", "heizung", -1));
  } else {
    add("heizung", box([tech.wp[0], 0.75, tech.wp[1]], [1.3, 1.5, 0.7], "orange", "heizung", ohneKern ? 0 : -1));
    add("heizung", zyl([tech.puffer[0], yT + 1.0, tech.puffer[1]], 0.42, 1.9, "orange", "heizung", -1));
    const wpRohr = (dy, farbe) => rohr([[tech.wp[0], 0.3 + dy, tech.wp[1]], [tech.wp[0], yColl.hvl - dy, tech.wp[1]], [tech.wp[0], yColl.hvl - dy, tech.puffer[1]], [tech.puffer[0], yColl.hvl - dy, tech.puffer[1]], [tech.puffer[0], yT + 1.9, tech.puffer[1]]], 0.05, farbe, "heizung", -1);
    add("heizung", wpRohr(0, "orange"));
    add("heizung", wpRohr(0.1, "hellorange"));
  }
  add("heizung", rohr([[tech.puffer[0] + 0.1, yT + 1.9, tech.puffer[1]], [tech.puffer[0] + 0.1, yColl.hvl, tech.puffer[1]], [tech.puffer[0] + 0.1, yColl.hvl, sz + OFF.hvl[1]]], 0.05, "orange", "heizung", -1));
  add("heizung", rohr([[tech.puffer[0] - 0.1, yT + 1.9, tech.puffer[1]], [tech.puffer[0] - 0.1, yColl.hrl, tech.puffer[1]], [tech.puffer[0] - 0.1, yColl.hrl, sz + OFF.hrl[1]]], 0.05, "hellorange", "heizung", -1));
  sammel("hvl", tech.puffer[0], "orange", "heizung", 0.05);
  sammel("hrl", tech.puffer[0], "hellorange", "heizung", 0.05);
  steig("hvl", "orange", "heizung", 0.05);
  steig("hrl", "hellorange", "heizung", 0.05);
  if (W1) tl.heizung.push(text([tech.puffer[0], yT + 2.4, tech.puffer[1] + 0.6], "Wohnungsstation · Wärme kommt von der Heizzentrale des Hauses", "orange", "heizung", -1));
  else {
    tl.heizung.push(text([tech.wp[0], 2.0, tech.wp[1]], `Luft-Wärmepumpe ca. ${heizlast} kW`, "orange", "heizung", ohneKern ? 0 : -1));
    tl.heizung.push(text([tech.puffer[0], yT + 2.4, tech.puffer[1] + 0.6], `Pufferspeicher ${pufferL} l`, "orange", "heizung", -1));
  }
  tl.heizung.push(text([0, 0.6, -T / 2 - 0.8], "Fußbodenheizung 35 °C Vorlauf", "orange", "heizung", 0));

  // Abwasser (Fallleitungen → Grundleitung → Kanal), über Dach entlüftet
  const yG = (p.keller ? -GH : 0) + 0.12;
  for (const s of schachtVon) {
    const [x, z] = riserPt(s, "abwasser");
    if (p.keller) add("abwasser", rohr([[x, yG, z], [x, 0, z]], 0.11, "braun", "abwasser", -1));
    for (let i = 0; i < E; i++) add("abwasser", rohr([[x, i === 0 && !p.keller ? yG : i * GH, z], [x, (i + 1) * GH + (i === E - 1 ? (efh ? 2.6 : 0.8) : 0), z]], 0.11, "braun", "abwasser", i));
  }
  const awX = xs("abwasser");
  const awZ = sz + OFF.abwasser[1];
  add("abwasser", rohr([[Math.min(...awX), yG, awZ], [Math.max(...awX), yG, awZ]], 0.15, "braun", "abwasser", -1));
  if (W1) {
    add("abwasser", rohr([[awX[0], yG, awZ], [awX[0], -GH, awZ]], 0.11, "braun", "abwasser", -1));
    tl.abwasser.push(text([awX[0] + 0.6, -1.2, awZ], "Fallleitung nach unten in den Keller", "braun", "abwasser", -1));
  } else {
    add("abwasser", rohr([[awX[0], yG, awZ], [awX[0], yG - 0.05, T / 2 + 3.5]], 0.15, "braun", "abwasser", -1));
    tl.abwasser.push(text([awX[0], yG + 0.5, T / 2 + 3.5], "Grundleitung DN 150 → Kanal", "braun", "abwasser", -1));
    tl.abwasser.push(text([awX[0], E * GH + (efh ? 3.2 : 1.4), awZ], "Entlüftung über Dach", "braun", "abwasser", E));
  }

  // Strom (Netzanschluss → Zählerschrank → Steigleitungen → Unterverteilungen)
  add("strom", box([tech.zaehler[0], yT + 1.1, tech.zaehler[1]], ohneKern ? [0.25, 1.6, 0.8] : [1.1, 1.6, 0.25], "gelb", "strom", -1));
  add("strom", rohr([[tech.zaehler[0], yT + 0.4, ohneKern ? tech.zaehler[1] : T / 2 + 3], [tech.zaehler[0], yT + 0.4, tech.zaehler[1]]], 0.05, "gelb", "strom", -1));
  if (W1) add("strom", rohr([[tech.zaehler[0], -GH, tech.zaehler[1]], [tech.zaehler[0], yT + 0.4, tech.zaehler[1]]], 0.05, "gelb", "strom", -1));
  else if (ohneKern) add("strom", rohr([[-B / 2 - 3, yT + 0.4, tech.zaehler[1]], [tech.zaehler[0], yT + 0.4, tech.zaehler[1]]], 0.05, "gelb", "strom", -1));
  const stromRiser = [...new Map(stromVon.map((s) => [s.join(","), s])).values()];
  for (const s of stromRiser) {
    add("strom", rohr([[tech.zaehler[0], yT + 1.9, tech.zaehler[1]], [tech.zaehler[0], (p.keller ? -0.25 : 0.25), tech.zaehler[1]], [s[0], (p.keller ? -0.25 : 0.25), tech.zaehler[1]], [s[0], (p.keller ? -0.25 : 0.25), s[1]]], 0.04, "gelb", "strom", -1));
    for (let i = 0; i < E; i++) add("strom", rohr([[s[0], i === 0 ? (p.keller ? -0.25 : 0.25) : i * GH, s[1]], [s[0], i * GH + 2.6, s[1]], [s[0], (i + 1) * GH, s[1]]], 0.04, "gelb", "strom", i));
  }
  tl.strom.push(text([tech.zaehler[0], yT + 2.3, tech.zaehler[1]], W1 ? "Wohnungsverteiler · Strom vom Zähler im Keller" : `Zählerschrank · ${anzahlWhg + (ohneKern ? 0 : 1)} Zähler`, "gelb", "strom", -1));
  if (!W1) tl.strom.push(text([0, E * GH + 1.0, T / 2 + 0.4], `PV ${fmt(pvKwp, 1)} kWp → Wechselrichter`, "gelb", "strom", E));

  // ---- Kennzahlen ----
  const H = p.einzel ? GH : E * GH + (efh ? (T / 2 + 0.5) * Math.tan((35 * Math.PI) / 180) : 0.7);
  const bgf = B * T * E;
  const kosten = p.einzel ? kostenWohnung({ wohnflaeche, laenge, etagen: hausEtagen }) : schaetzeKosten({ efh, B, T, E, keller: p.keller, wohnflaeche, heizlast, pvKwp, laenge, anzahlWhg, kerne: kerne.length, etagen: hausEtagen });
  const kennzahlen = [
    { label: efh ? "Haustyp" : "Wohnungen", wert: efh ? "Einfamilienhaus" : `${anzahlWhg} (${p.whgProEtage} pro Etage)` },
    { label: "Wohnfläche", wert: `ca. ${fmt(wohnflaeche, 0)} m²` },
    { label: "Geschosse", wert: `${E}${p.keller ? " + Keller" : ""}` },
    { label: "Maße", wert: `${fmt(B)} × ${fmt(T)} × ${fmt(H)} m` },
    { label: "Heizlast (Schätzung)", wert: `ca. ${heizlast} kW` },
    { label: "Wasserleitungen", wert: `ca. ${fmt(laenge.kaltwasser + laenge.warmwasser, 0)} m` },
    { label: "Fußbodenheizung", wert: `ca. ${fmt(laenge.heizung, 0)} m Rohr` },
    { label: "Photovoltaik", wert: `ca. ${fmt(pvKwp, 1)} kWp` },
    { label: "Baukosten (grob)", wert: `ca. ${euroKurz(kosten.summe)}` },
  ];

  if (p.einzel) {
    kennzahlen.splice(0, kennzahlen.length,
      { label: "Wohnung", wert: `${hausEtagen.find((e) => e.nr === 0)?.wohnungen[0]?.zimmer || 1} Zimmer` },
      { label: "Wohnfläche", wert: `ca. ${fmt(wohnflaeche, 0)} m²` },
      { label: "Lage", wert: "Etagenwohnung im Mehrfamilienhaus" },
      { label: "Grundfläche", wert: `${fmt(B)} × ${fmt(T)} m` },
      { label: "Raumhöhe", wert: `${fmt(LICHT)} m` },
      { label: "Wasserleitungen", wert: `ca. ${fmt(laenge.kaltwasser + laenge.warmwasser, 0)} m` },
      { label: "Fußbodenheizung", wert: `ca. ${fmt(laenge.heizung, 0)} m Rohr` },
      { label: "Innenausbau (grob)", wert: `ca. ${euroKurz(kosten.summe)}` });
  }
  const wunsch = p.einzel || efh ? p.flaeche : p.whgFlaeche ? p.whgFlaeche * anzahlWhg : 0;
  if (wunsch && Math.abs(wunsch - wohnflaeche) > Math.max(3, wunsch * 0.05)) p.notes.push(`Es sind rund ${fmt(wohnflaeche, 0)} statt ${fmt(wunsch, 0)} Quadratmeter geworden.`);

  // ---- Bauabschnitte mit Ansage ----
  const zimmerZahl = hausEtagen.filter((e) => e.nr >= 0).flatMap((e) => e.raeume).filter((r) => ["wohnen", "schlafen", "kind"].includes(r.typ)).length;
  const titel = p.einzel ? `Wohnung · ${zimmerZahl} Zi · ca. ${fmt(wohnflaeche, 0)} m²` : efh ? "Einfamilienhaus" : `Mehrfamilienhaus · ${anzahlWhg} Wohnungen`;
  const schritte = [];
  const n0 = p.notes.length ? ` ${p.notes.join(" ")}` : "";
  if (p.keller) schritte.push({ status: "Keller", sagen: `Zuerst Bodenplatte und Keller aus wasserdichtem Beton. ${efh ? "Dort sitzt die Haustechnik." : `${zt(slots.length)} Mieterkeller und ein Technikraum für Wasser, Heizung und Strom.`}`, teile: teileKeller });
  for (let i = 0; i < E; i++) {
    const et = hausEtagen.find((e) => e.nr === i);
    let sagen;
    const liste = (rs) => { const n = rs.filter((r) => r.typ !== "treppenhaus").map((r) => r.name); return n.length > 1 ? `${n.slice(0, -1).join(", ")} und ${n[n.length - 1]}` : n[0] || ""; };
    const qm = fmt(et.raeume.filter((r) => r.typ !== "treppenhaus").reduce((s, r) => s + r.flaeche, 0), 0);
    if (p.einzel || (efh && p.flaeche)) sagen = `${E === 1 ? "Die Wohnebene" : etagenName(i)}: ${liste(et.raeume)}, zusammen ${qm} Quadratmeter.`;
    else if (efh) sagen = i === 0 ? `Erdgeschoss: Wohnen, Essen, Küche, Gäste-WC und Hauswirtschaft, zusammen ${fmt(et.raeume.reduce((s, r) => s + r.flaeche, 0), 0)} Quadratmeter.` : `Obergeschoss: Eltern, zwei Kinderzimmer und ein Bad, ${fmt(et.raeume.reduce((s, r) => s + r.flaeche, 0), 0)} Quadratmeter.`;
    else if (i === 0) sagen = `${etagenName(i)}: ${zt(p.whgProEtage)} ${p.whgProEtage === 1 ? "Wohnung" : "Wohnungen"} mit je ${et.wohnungen[0]?.zimmer || 3} Zimmern, Küche und Bad, je rund ${fmt(et.wohnungen[0]?.flaeche || 0, 0)} Quadratmeter. Dazu ${kerne.length === 1 ? "ein Treppenhaus" : `${zt(kerne.length)} Treppenhäuser`} mit Aufzug.`;
    else if (i === E - 1 && E > 2) sagen = `${etagenName(i)}, das oberste Geschoss, gleiche Aufteilung.`;
    else sagen = E > 4 ? `${etagenName(i)}.` : `${etagenName(i)}, gleiche Aufteilung.`;
    schritte.push({ status: p.einzel ? "Wohnung" : etagenName(i), sagen, teile: etagenTeile[i] });
  }
  if (teileUmfeld.length) schritte.push({ status: "Haus drumherum", sagen: "Die Wohnung liegt in einem Mehrfamilienhaus: draußen das Treppenhaus mit der Wohnungstür, daneben die Nachbarwohnung, darunter das nächste Geschoss. Das deute ich nur in Glas an.", teile: teileUmfeld });
  schritte.push({ status: "Dach", sagen: efh ? `Satteldach mit 35 Grad und Solarmodulen nach Süden, rund ${fmt(pvKwp, 0)} Kilowatt Peak.` : `Flachdach mit Attika und Photovoltaik, rund ${fmt(pvKwp, 0)} Kilowatt Peak.`, teile: teileDach });
  schritte.push({ status: "Wasser", sagen: `Jetzt die Wasserleitungen: Kaltwasser in Blau, Warmwasser in Rot. Vom Hausanschluss ${p.keller ? "im Keller" : ""} über den Speicher mit ${speicherL} Litern in die Steigleitungen und zu Küche und Bad.`, teile: [...L.kaltwasser, ...L.warmwasser, ...tl.kaltwasser, ...tl.warmwasser] });
  schritte.push({ status: "Abwasser", sagen: "Abwasser in Braun: Fallleitungen im Schacht, unten die Grundleitung zum Kanal, oben über Dach entlüftet.", teile: [...L.abwasser, ...tl.abwasser] });
  schritte.push({ status: "Heizung", sagen: `Heizung in Orange: Luft-Wärmepumpe mit etwa ${heizlast} Kilowatt, Pufferspeicher, dann Fußbodenheizung in jedem Raum. Rund ${fmt(laenge.heizung, 0)} Meter Heizrohr.`, teile: [...L.heizung, ...tl.heizung] });
  schritte.push({ status: "Strom", sagen: `Strom in Gelb: Zählerschrank mit ${anzahlWhg + (ohneKern ? 0 : 1)} ${anzahlWhg + (ohneKern ? 0 : 1) === 1 ? "Zähler" : "Zählern"}, Steigleitungen und eine Unterverteilung pro ${ohneKern ? "Etage" : "Wohnung"}, ${stromkreise} Deckenauslässe.`, teile: [...L.strom, ...tl.strom] });

  // v9.3.0 Bauphasen wie auf der Baustelle (Kevins Wunsch): bei einer Wohnung erst Grundriss, dann Wände und
  // Fenster, dann Räume und Türen, dann Wasser, Strom, Fußbodenheizung und zum Schluss das Treppenhaus.
  if (p.einzel && E === 1) {
    const alt = schritte.find((x) => x.status === "Wohnung");
    const teile = etagenTeile[0] || [];
    const boden = (t) => t.form === "box" && Array.isArray(t.groesse) && t.groesse[1] <= 0.35 && Math.max(t.groesse[0], t.groesse[2]) > 1.2;
    const grundriss = teile.filter((t) => t.form === "text" || (t.ebene === "struktur" && boden(t)) || (t.ebene === "raeume" && !t.detail && ["parkett", "fliesen", "estrich"].includes(t.mat)));
    const rest = teile.filter((t) => !grundriss.includes(t));
    const waende = rest.filter((t) => t.ebene === "struktur");
    const raeume = rest.filter((t) => t.ebene !== "struktur");
    const et = hausEtagen.find((e) => e.nr === 0);
    const rs = (et?.raeume || []).filter((r) => r.typ !== "treppenhaus");
    const namen = rs.map((r) => String(r.name).replace(/\s*\/\s*/g, " und ")); // „Wohnen/Essen“ → „Wohnen und Essen“ (Sprache)
    const liste = namen.length > 1 ? `${namen.slice(0, -1).join(", ")} und ${namen[namen.length - 1]}` : namen[0] || "";
    const fenster = waende.filter((t) => t.mat === "fensterglas" || t.farbe === "fensterglas").length;
    const pick = (status) => schritte.find((x) => x.status === status);
    const wasser = pick("Wasser"), abwasser = pick("Abwasser"), strom = pick("Strom"), heizung = pick("Heizung"), umfeld = pick("Haus drumherum");
    const neu = [
      { status: "Grundriss", sagen: `Zuerst kommt der Grundriss, Chef: ${zt(zimmerZahl)} Zimmer auf rund ${fmt(wohnflaeche, 0)} Quadratmetern. ${liste}.`, teile: grundriss },
      { status: "Wände und Fenster", sagen: `Jetzt ziehe ich die Wände hoch und setze die Fenster ein${fenster ? `, ${zt(fenster)} Stück` : ""}.`, teile: waende },
      { status: "Räume und Türen", sagen: "Dann kommen die Räume mit ihren Türen, dazu Küche, Bad und die Möbel.", teile: raeume },
      ...(wasser ? [{ status: "Wasser", sagen: `Jetzt die Wasserleitungen: Kaltwasser in Blau, Warmwasser in Rot, zu Küche und Bad. Das Abwasser läuft in Braun zum Schacht.`, teile: [...wasser.teile, ...(abwasser?.teile || [])] }] : []),
      ...(strom ? [{ status: "Strom", sagen: `Dann der Strom in Gelb: Unterverteilung in der Wohnung und ${zt(stromkreise)} Deckenauslässe.`, teile: strom.teile }] : []),
      ...(heizung ? [{ status: "Fußbodenheizung", sagen: `Jetzt noch die Fußbodenheizung in Orange: Heizschleifen im Estrich in jedem Raum, zusammen rund ${fmt(laenge.heizung, 0)} Meter Rohr.`, teile: heizung.teile }] : []),
      ...(umfeld ? [{ status: "Treppenhaus", sagen: "Und jetzt noch das Treppenhaus mit der Wohnungstür. Nachbarwohnung und Geschoss darunter deute ich in Glas an.", teile: umfeld.teile }] : []),
    ];
    if (alt && grundriss.length && waende.length) schritte.splice(0, schritte.length, ...neu);
  }

  // v6.0.0: echte Materialien für "Massiv" und den Rundgang (Hologramm-Farben bleiben)
  const echt = (teile, dach) => { for (const t of teile) { if (t.mat || t.form === "text") continue; if (dach) t.mat = t.farbe === "blau" ? "solar" : t.drehung ? "dach" : "fassade"; else if (t.farbe === "cyan") t.mat = t.ebene === "struktur" && t.groesse && t.groesse[1] <= 0.3 && t.groesse[0] > 3 ? "fassade" : "beton"; else if (t.farbe === "chrom" && t.ebene === "struktur") t.mat = "stein"; } };
  echt(teileKeller); etagenTeile.forEach((t) => echt(t)); echt(teileDach, true);

  const plan = {
    titel,
    einleitung: p.einzel ? `Sehr gern, Chef. Eine Wohnung mit rund ${fmt(wohnflaeche, 0)} Quadratmetern und ${zimmerZahl} ${zimmerZahl === 1 ? "Zimmer" : "Zimmern"}, mit Möbeln und allen Leitungen.${n0}` : efh ? `Sehr gern, Chef. Ein Einfamilienhaus${E === 1 ? " auf einer Ebene" : ""} mit rund ${fmt(wohnflaeche, 0)} Quadratmetern.${n0}` : `Sehr gern, Chef. Ein Mehrfamilienhaus mit ${zt(anzahlWhg)} Wohnungen auf ${zt(E)} Etagen.${n0}`,
    kennzahlen,
    schritte: schritte.filter((s) => s.teile.length),
    // v9.3.0: Friday sagt zum Schluss, was fertig ist („Fertig, hier ist deine 4-Zimmer-Wohnung mit 105 Quadratmetern“)
    fazit: p.einzel ? `Fertig, Chef. Hier ist deine ${zimmerZahl}-Zimmer-Wohnung mit ${fmt(wohnflaeche, 0)} Quadratmetern. Der Innenausbau kostet grob geschätzt rund ${euroSprache(kosten.summe)}, ohne Kaufpreis. Im Grundriss stehen alle Maße, Türen und Fenster. Sag „zeig mir die Wohnung von innen“, dann gehen wir durch die Räume.` : `Fertig, Chef. Hier ist dein ${efh ? "Einfamilienhaus" : `Mehrfamilienhaus mit ${zt(anzahlWhg)} Wohnungen`} mit rund ${fmt(wohnflaeche, 0)} Quadratmetern Wohnfläche. Es kostet grob geschätzt rund ${euroSprache(kosten.summe)}, ohne Grundstück, das sind etwa ${fmt(Math.round(kosten.proM2 / 50) * 50, 0)} Euro pro Quadratmeter. Im Grundriss stehen alle Maße, Türen und Fenster, rechts schaltest du Etagen, Leitungen und den Schnitt um.`, // v8.4.0: Kevin weiß, dass es ein Entwurf ist – Friday sagt es nicht mehr
    haus: {
      typ: p.typ,
      etagen: hausEtagen.sort((a, b) => a.nr - b.nr),
      dach: E,
      ebenen: EBENEN,
      masse: { breite: r1(B), tiefe: r1(T), hoehe: r1(H) },
      leitungen_m: Object.fromEntries(Object.entries(laenge).map(([k, v]) => [k, Math.round(v)])),
      hinweis: HINWEIS,
      kosten,
    },
  };
  return plan;
}

// v16.9.0: lichte Raummaße (innen, ohne halbe Wandstärken) für den Grundriss – passen zur Fläche.
function lichteMasse(r) {
  return [r1(Math.max(0, r[2] - r[0] - IW)), r1(Math.max(0, r[3] - r[1] - IW))];
}

// v16.9.0: Möbel von oben als Umrisse für den Grundriss. Nur Teile, die man im Plan sieht (Sofa, Bett,
// Schrank, Tisch, Küche, WC …); Kissen, Matratzen usw. liegen innerhalb und fallen weg.
const OHNE_UMRISS = new Set(["teppich", "teppich_hell", "fliesen_wand", "spiegel", "licht", "decke", "fuge", "tv", "wasser", "lampenschirm", "glaskeramik"]);
function moebelUmrisse(teile, y0) {
  const kand = [];
  for (const t of teile) {
    if (t.ebene !== "moebel" || t.drehung) continue;
    const unten = t.form === "box" ? t.pos[1] - t.groesse[1] / 2 - y0 : t.form === "zylinder" ? t.pos[1] - t.hoehe / 2 - y0 : 9;
    if (unten > 1.0 || OHNE_UMRISS.has(t.mat)) continue;
    if (t.form === "box") {
      const [w, , d] = t.groesse;
      if (Math.min(w, d) < 0.28) continue;
      kand.push({ r: [t.pos[0] - w / 2, t.pos[2] - d / 2, t.pos[0] + w / 2, t.pos[2] + d / 2], mat: t.mat });
    } else if (t.form === "zylinder" && t.radius >= 0.15) {
      kand.push({ k: [t.pos[0], t.pos[2], t.radius], mat: t.mat });
    }
  }
  const drin = (a, b) => a.r[0] >= b.r[0] - 0.01 && a.r[1] >= b.r[1] - 0.01 && a.r[2] <= b.r[2] + 0.01 && a.r[3] <= b.r[3] + 0.01;
  const raus = kand.filter((a) => a.r && kand.some((b) => b !== a && b.r && drin(a, b) && !(drin(b, a) && kand.indexOf(b) > kand.indexOf(a))));
  return kand.filter((a) => !raus.includes(a)).slice(0, 400).map((a) => (a.r ? { r: a.r.map(r1), mat: a.mat } : { k: a.k.map(r1), mat: a.mat }));
}

// Box an einer Wand (Wandrichtung e), Maße [breite entlang Wand, höhe, tiefe].
function wandBoxPlain(pos, e, [breite, hoehe, tiefe], farbe, etage) {
  const g = entlangX(e) ? [breite, hoehe, tiefe] : [tiefe, hoehe, breite];
  return box(pos, g, farbe, farbe === "gelb" ? "strom" : "heizung", etage);
}

// v6.7.0: Haus um eine einzelne Wohnung herum andeuten (Glas): Treppenhaus vor der Wohnungstür, Nachbarwohnung,
// Geschossdecke darüber, Geschoss darunter. raeume: Räume der Wohnung (Weltkoordinaten rect).
function umfeldWohnung(out, raeume, B, T) {
  const EPS = 0.05;
  const seiten = { z0: (r) => Math.abs(r[1] + T / 2) < EPS, z1: (r) => Math.abs(r[3] - T / 2) < EPS, x0: (r) => Math.abs(r[0] + B / 2) < EPS, x1: (r) => Math.abs(r[2] - B / 2) < EPS };
  let tuer = null;
  for (const typ of ["flur", "garderobe", "wohnen"]) {
    const raum = raeume.find((r) => r.typ === typ && Object.values(seiten).some((f) => f(r.rect)));
    if (!raum) continue;
    const s = ["z0", "z1", "x0", "x1"].find((k) => seiten[k](raum.rect));
    const r = raum.rect;
    const [a, b] = s[0] === "z" ? [r[0], r[2]] : [r[1], r[3]];
    const w = 1.1, t0 = Math.max(a + 0.4, Math.min(b - 0.4 - w, (a + b) / 2 - w / 2));
    tuer = { s, m: t0 + w / 2 };
    break;
  }
  if (!tuer) tuer = { s: "z0", m: 0 };
  const TT = 3.0, TB = 5.6; // Treppenhaus: Tiefe vor der Tür, Breite entlang der Wand
  const g = (pos, groesse, extra = {}) => out.push(box(pos, groesse, "glas", "struktur", 0, extra));
  // Treppenhaus vor der Wohnungstür
  const vorZ = tuer.s === "z0" ? -T / 2 - TT / 2 : tuer.s === "z1" ? T / 2 + TT / 2 : null;
  const vorX = tuer.s === "x0" ? -B / 2 - TT / 2 : tuer.s === "x1" ? B / 2 + TT / 2 : null;
  const tx = vorZ !== null ? tuer.m : vorX, tz = vorZ !== null ? vorZ : tuer.m;
  const gr = vorZ !== null ? [TB, 0.2, TT] : [TT, 0.2, TB];
  g([tx, -DECKE / 2, tz], [gr[0], DECKE, gr[2]]); // Podest
  g([tx, LICHT / 2, tz], [gr[0], LICHT, gr[2]]); // Treppenhaus-Raum (Glas)
  // Treppenläufe nach oben und unten (angedeutet)
  const lang = vorZ !== null ? [1, 0] : [0, 1];
  const off = (d) => [tx + lang[0] * d, tz + lang[1] * d];
  const [ax, az] = off(-1.6), [bx, bz] = off(1.6);
  out.push(lauf([ax, 0, az], [bx, GH / 2, bz], 1.0, "struktur", 0));
  out.push(lauf([bx, -GH / 2, bz], [ax, 0, az], 1.0, "struktur", 0));
  out.push(text([tx, LICHT + 0.4, tz], "Treppenhaus · Wohnungstür", "weiss", "raeume", 0));
  // Nachbarwohnung auf der anderen Seite (gegenüber vom Treppenhaus quer daneben)
  const nx = tuer.s[0] === "z" ? B / 2 + 4 : 0, nz = tuer.s[0] === "z" ? 0 : T / 2 + 4;
  const ng = tuer.s[0] === "z" ? [8, LICHT, T] : [B, LICHT, 8];
  g([nx, LICHT / 2, nz], ng);
  out.push(text([nx, LICHT + 0.4, nz], "Nachbarwohnung", "weiss", "raeume", 0));
  // Geschoss darunter und Decke darüber (nur Umriss in Glas)
  g([0, -GH / 2 - DECKE / 2, 0], [B, GH - DECKE, T]);
  out.push(text([0, -GH / 2, -T / 2 - 0.6], "Geschoss darunter", "weiss", "raeume", 0));
  g([0, GH + DECKE / 2, 0], [B + 0.6, DECKE, T + 0.6]);
  for (const t of out) if (t.form !== "text" && !t.mat) t.mat = t.farbe === "glas" ? "fensterglas" : "beton";
}

// v6.7.0: Kosten für eine einzelne Wohnung = Innenausbau (kein Grundstück, kein Rohbau, kein Dach).
function kostenWohnung({ wohnflaeche, laenge, etagen }) {
  const raeume = etagen.filter((e) => e.nr >= 0).flatMap((e) => e.raeume);
  const n = (typ) => raeume.filter((r) => r.typ === typ).length;
  const P = PREISE;
  const posten = [
    { bereich: "Innenausbau (Estrich, Putz, Böden, Türen, Maler)", betrag: wohnflaeche * P.ausbau },
    { bereich: "Bad, WC & Küche (Sanitär)", betrag: n("bad") * P.bad + n("wc") * P.wc + n("kueche") * P.kueche + (laenge.kaltwasser + laenge.warmwasser + laenge.abwasser) * P.leitung },
    { bereich: "Fußbodenheizung + Wohnungsstation", betrag: wohnflaeche * P.fbh + 3500 },
    { bereich: "Strom (Leitungen, Dosen, Verteiler)", betrag: wohnflaeche * P.elektro + P.zaehler },
  ];
  const bau = posten.reduce((s, x) => s + x.betrag, 0);
  posten.push({ bereich: "Planung (ca. 10 %)", betrag: bau * 0.1 });
  const summe = bau * 1.1;
  const rund = (v) => Math.round(v / 1000) * 1000;
  return {
    posten: posten.map((x) => ({ bereich: x.bereich, betrag: rund(x.betrag) })),
    summe: rund(summe), spanne: [rund(summe * 0.8), rund(summe * 1.25)], proM2: Math.round(summe / Math.max(1, wohnflaeche)),
    hinweis: "Grobe Schätzung für den Innenausbau einer Wohnung mit deutschen Durchschnittswerten (mittlere Ausstattung, Stand 2026). Ohne Kaufpreis, Rohbau des Hauses, Küchenmöbel und Einrichtung. Ersetzt kein Angebot.",
  };
}

export function planHouse(wunsch) {
  return buildHouse(parseHaus(wunsch));
}

// ---------- Grobe Kostenschätzung (Deutschland, Neubau, Stand 2026) ----------
// Typische Durchschnittswerte je Einheit, angelehnt an übliche Baukosten-Kennwerte.
// Keine Angebote: echte Preise schwanken je nach Region, Ausstattung und Firma stark.
const PREISE = {
  bodenplatte: 450, // € je m² Grundfläche (Baugrube, Fundament, Bodenplatte)
  keller: 1100, // € je m² Kellerfläche (WU-Beton, Wände, Decke)
  rohbau: 900, // € je m² Geschossfläche (Wände, Decken, Treppen)
  flachdach: 320, // € je m² Dachfläche (Abdichtung, Dämmung, Attika)
  steildach: 360, // € je m² Dachfläche (Dachstuhl, Ziegel, Dämmung)
  fassade: 290, // € je m² Außenwand (Dämmung, Putz) – Fenster extra
  fenster: 750, // € je m² Fensterfläche (3-fach verglast)
  ausbau: 650, // € je m² Wohnfläche (Estrich, Putz, Böden, Türen, Fliesen, Maler)
  bad: 16000, // € je Bad (Wanne/Dusche, WC, Waschtisch, Fliesen, Installation)
  wc: 5000, // € je Gäste-WC
  kueche: 2000, // € je Küchenanschluss (ohne Küchenmöbel)
  leitung: 60, // € je Meter Wasser- und Abwasserleitung
  hausanschluss: 9000, // € Hausanschluss Wasser/Abwasser
  waermepumpe: 1700, // € je kW Wärmepumpe inkl. Einbau
  fbh: 60, // € je m² Fußbodenheizung
  heizzentrale: 6000, // € Pufferspeicher, Warmwasserspeicher, Verteiler
  elektro: 110, // € je m² Wohnfläche (Leitungen, Dosen, Unterverteilungen)
  zaehler: 600, // € je Zählerplatz
  zaehlerschrank: 3500,
  pv: 1400, // € je kWp Photovoltaik
  aufzug: 70000, // € je Aufzug
  haltestelle: 8000, // € je Haltestelle
  nebenkosten: 0.18, // Architekt, Statik, Fachplaner, Genehmigung, Gutachten (Anteil)
};

function schaetzeKosten({ efh, B, T, E, keller, wohnflaeche, heizlast, pvKwp, laenge, anzahlWhg, kerne, etagen }) {
  const grund = B * T;
  const raeume = etagen.filter((e) => e.nr >= 0).flatMap((e) => e.raeume);
  const n = (typ) => raeume.filter((r) => r.typ === typ).length;
  const fensterFl = raeume.filter((r) => !["abstell", "garderobe", "treppenhaus"].includes(r.typ)).length * 2.2 + (efh ? 0 : kerne * E * 3.5);
  const fassadeFl = Math.max(0, 2 * (B + T) * E * GH - fensterFl);
  const dachFl = efh ? 2 * (B + 0.8) * ((T / 2 + 0.5) / Math.cos((35 * Math.PI) / 180)) : grund;
  const P = PREISE;
  const posten = [
    { bereich: "Baugrube & Bodenplatte", betrag: grund * P.bodenplatte },
    ...(keller ? [{ bereich: "Keller", betrag: grund * P.keller }] : []),
    { bereich: "Rohbau (Wände, Decken, Treppen)", betrag: grund * E * P.rohbau },
    { bereich: efh ? "Dach (Satteldach)" : "Dach (Flachdach)", betrag: dachFl * (efh ? P.steildach : P.flachdach) },
    { bereich: "Fassade & Fenster", betrag: fassadeFl * P.fassade + fensterFl * P.fenster },
    { bereich: "Innenausbau", betrag: wohnflaeche * P.ausbau },
    { bereich: "Wasser & Abwasser (Sanitär)", betrag: n("bad") * P.bad + n("wc") * P.wc + n("kueche") * P.kueche + (laenge.kaltwasser + laenge.warmwasser + laenge.abwasser) * P.leitung + P.hausanschluss },
    { bereich: "Heizung (Wärmepumpe + Fußbodenheizung)", betrag: heizlast * P.waermepumpe + wohnflaeche * P.fbh + P.heizzentrale },
    { bereich: "Strom", betrag: wohnflaeche * P.elektro + P.zaehlerschrank + (anzahlWhg + (efh ? 0 : 1)) * P.zaehler },
    { bereich: "Photovoltaik", betrag: pvKwp * P.pv },
    ...(!efh && kerne ? [{ bereich: kerne > 1 ? `Aufzüge (${kerne})` : "Aufzug", betrag: kerne * (P.aufzug + (E + (keller ? 1 : 0)) * P.haltestelle) }] : []),
  ];
  const bau = posten.reduce((s, x) => s + x.betrag, 0);
  posten.push({ bereich: "Planung & Genehmigung (ca. 18 %)", betrag: bau * P.nebenkosten });
  const summe = bau * (1 + P.nebenkosten);
  const rund = (v) => Math.round(v / 1000) * 1000;
  return {
    posten: posten.map((x) => ({ bereich: x.bereich, betrag: rund(x.betrag) })),
    summe: rund(summe),
    spanne: [rund(summe * 0.8), rund(summe * 1.25)],
    proM2: Math.round(summe / Math.max(1, wohnflaeche)),
    hinweis: "Grobe Schätzung mit deutschen Durchschnittswerten (Neubau, mittlere Ausstattung, Stand 2026). Ohne Grundstück, Erschließung, Außenanlagen, Küchenmöbel und Finanzierung. Ersetzt kein Angebot – echte Preise können deutlich abweichen.",
  };
}

function euroKurz(v) {
  return v >= 1e6 ? `${fmt(v / 1e6, 2)} Mio. €` : `${fmt(Math.round(v / 1000), 0)} Tsd. €`;
}
function euroSprache(v) {
  if (v >= 1e6) return `${fmt(Math.round(v / 1e5) / 10, 1)} Millionen Euro`;
  return `${fmt(Math.round(v / 10000) * 10, 0)} tausend Euro`;
}
