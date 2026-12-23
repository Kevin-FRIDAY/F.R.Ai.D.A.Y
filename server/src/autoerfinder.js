// v10.2.0 Auto-Erfinder: „Friday, erfind mir ein Auto“ – Friday denkt sich ein brandneues Auto aus, das es noch nicht gibt.
// Name, Marke, Daten (Leistung, 0–100, Spitze, Reichweite, Gewicht, Preis), Design-Ideen und das 3D-Modell im Auto-Studio
// (dashboard/autostudio.js baut die Karosserie aus den Maßen und Form-Werten). Blender baut es am Mac mit Blaupause nach.
// Dazu: „bau ein Spiel dazu“ (Spiele-Werkstatt, Spieler fährt genau dieses Auto) und „dreh einen Kurzfilm dazu“
// (das Dashboard fotografiert das Auto aus 8 Blickwinkeln, das Video-Studio schneidet Film mit Musik und Titeln).
// Alles ohne Claude: Die Werte rechnet Friday selbst aus Leistung, Gewicht und Luftwiderstand, damit sie zusammenpassen.
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "./config.js";
import { erkenneFarbe } from "./bauvorlagen.js";
import { MARKEN, merkeErfindung, letztesAuto } from "./autostudio.js";
import { eintragen } from "./logbuch.js";

const DATEI = path.join(DATA_DIR, "erfindungen.json");
export const BILDER_DIR = path.join(DATA_DIR, "erfindungen-bilder");
const MAX = 40;

// ---------- Zufall (mit Startwert, damit Tests gleiche Autos bekommen) ----------
function zufall(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
const runde = (x, n = 0) => { const k = 10 ** n; return Math.round(x * k) / k; };
const klemm = (x, a, b) => Math.max(a, Math.min(b, x));
const zahlDe = (x, n = 1) => runde(x, n).toFixed(n).replace(".", ",");
const tausend = (x) => String(Math.round(x)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
const norm = (s) => String(s || "").toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/ß/g, "ss");

// ---------- Namen: aus Silben zusammengesetzt, echte Marken/Modelle ausgeschlossen ----------
const MARKE_A = ["Vel", "Aur", "Nov", "Kai", "Zen", "Ori", "Lum", "Vex", "Sol", "Astr", "Tor", "Nyx", "Ark", "Ely", "Cyr", "Hel", "Var", "Quin", "Zeph", "Mir", "Sev", "Ter", "Xan", "Ond", "Rav", "Ilu", "Kor", "Thal"];
const MARKE_B = ["ora", "ion", "exa", "ara", "yn", "eon", "ano", "ix", "enta", "aris", "orra", "eris", "ova", "avi", "unda", "esto", "ith", "ara", "ova", "yra"];
const MODELL_A = ["Hel", "Sol", "Kair", "Vant", "Zeph", "Orv", "Lyr", "Tess", "Elar", "Nov", "Str", "Aqu", "Ign", "Cal", "Pyr", "Aer", "Sil", "Vor", "Ast", "Myr", "Corv", "Lux", "Thy", "Ryv"];
const MODELL_B = ["ion", "enne", "on", "is", "ra", "ax", "ar", "aris", "ion", "ex", "ia", "ys", "eon", "ent", "ora", "yx", "ano", "etta"];
const ECHTE = new Set([
  ...MARKEN.flatMap((m) => [m.marke, m.titel]).map(norm),
  // bekannte Marken und Modellnamen, die zufällig herauskommen könnten
  "aion", "ora", "nio", "zeekr", "polestar", "lucid", "rivian", "lynk", "arcfox", "cupra", "dacia", "kia", "lexus", "nova", "zenvo", "koenigsegg", "rimac", "pagani",
  "solterra", "aurion", "corvette", "astra", "kadett", "ion", "lyriq", "novara", "aquila", "ignis", "vento", "solara", "orion", "taycan", "atlas", "helix", "zephyr", "calibra",
  "stelvio", "aria", "kona", "ioniq", "enyaq", "elroq", "aygo", "mirai", "sorento", "tesla", "cyber", "verso", "torino", "nexon", "pyros", "lumina", "corsa", "aeris", "velar",
]);
function name(rnd, a, b) {
  for (let i = 0; i < 40; i++) {
    const n = a[Math.floor(rnd() * a.length)] + b[Math.floor(rnd() * b.length)];
    if (n.length >= 4 && n.length <= 9 && !ECHTE.has(norm(n)) && !/(.)\1\1/.test(n)) return n;
  }
  return "Friday";
}

// ---------- Was wünscht sich Kevin? ----------
const ART = [
  [/\b(gelaende\w*|offroad|off-road|expedition|wueste\w*|abenteuer)\b/, "gelaende"],
  [/\b(suv-?coupe|coupe-?suv)\b/, "suvcoupe"],
  [/\bsuvs?\b|\bfamilien-?suv\b/, "suv"],
  [/\b(kombi|familienauto|familie|kinder|kofferraum|touring|avant|shooting ?brake)\b/, "kombi"],
  [/\b(kompakt\w*|klein\w*|stadtauto|stadt|city|guenstig\w*|billig\w*|einsteiger)\b/, "schraeg"],
  [/\b(limousine|luxus\w*|chauffeur|business|oberklasse)\b/, "limousine"],
  [/\b(gran ?turismo|viertuerer|4-?tuerer|sportback|reiselimousine)\b/, "sportback"],
  [/\b(hypercar|supersportwagen|supersportler|rennwagen|sportwagen|sportler|renner|flitzer|coupe|roadster|schnell\w*|rennstrecke)\b/, "coupe"],
  [/(coupe|sportwagen|sportler|roadster|keilform|hypercar)/, "coupe"], // v10.4.0: auch in Wortzusammensetzungen („Keilsportcoupé“)
];
const ANTRIEB = [
  [/\b(wasserstoff|brennstoffzelle|h2)\b/, "wasserstoff"],
  [/\b(hybrid|plug-?in)\b/, "hybrid"],
  [/\b(v ?12|zwoelfzylinder)\b/, "v12"],
  [/\b(v ?8|achtzylinder|verbrenner|benzin\w*|sauger|turbo)\b/, "v8"],
  [/\b(elektr\w*|e-?auto|strom\w*|akku|batterie)\b/, "elektro"],
];
const GESCHLECHT = { limousine: "f", suvcoupe: "n" }; // sonst männlich (der Sportwagen, der SUV …)
const ein = (k) => (GESCHLECHT[k] === "f" ? "eine" : "ein");
const relativ = (k) => (GESCHLECHT[k] === "f" ? "die" : GESCHLECHT[k] === "n" ? "das" : "den");
const KLASSE = { coupe: "Supersportwagen", sportback: "Gran Turismo", limousine: "Luxus-Limousine", kombi: "Sport-Kombi", schraeg: "Kompaktwagen", suv: "SUV", suvcoupe: "SUV-Coupé", gelaende: "Geländewagen" };
// Maße wie echte Autos der Klasse: [Länge, Höhe, Radstand, Rad, Breite] als Spannen
const MASSE = {
  coupe: [[4.45, 4.85], [1.12, 1.3], [2.6, 2.8], [0.355, 0.375], [1.94, 2.05]],
  sportback: [[4.9, 5.15], [1.36, 1.44], [2.9, 3.05], [0.36, 0.38], [1.93, 2.0]],
  limousine: [[5.05, 5.4], [1.44, 1.52], [3.0, 3.25], [0.37, 0.39], [1.92, 2.0]],
  kombi: [[4.75, 5.0], [1.42, 1.5], [2.85, 3.0], [0.36, 0.375], [1.88, 1.96]],
  schraeg: [[4.1, 4.4], [1.42, 1.52], [2.6, 2.75], [0.335, 0.35], [1.78, 1.85]],
  suv: [[4.7, 5.15], [1.65, 1.8], [2.9, 3.1], [0.39, 0.41], [1.95, 2.03]],
  suvcoupe: [[4.75, 5.05], [1.58, 1.68], [2.9, 3.05], [0.39, 0.41], [1.95, 2.03]],
  gelaende: [[4.7, 5.0], [1.85, 1.98], [2.8, 3.0], [0.4, 0.42], [1.95, 2.02]],
};
// Leistung [min, max] je Klasse und Antrieb; Luftwiderstand cW·A in m²
const LEISTUNG = { coupe: [550, 1100], sportback: [480, 1000], limousine: [400, 800], kombi: [380, 750], schraeg: [180, 420], suv: [380, 900], suvcoupe: [420, 900], gelaende: [350, 750] };
const CWA = { coupe: 0.58, sportback: 0.6, limousine: 0.62, kombi: 0.66, schraeg: 0.66, suv: 0.9, suvcoupe: 0.82, gelaende: 1.15 };
const GRUND_KG = { coupe: 1350, sportback: 1750, limousine: 1950, kombi: 1700, schraeg: 1300, suv: 2050, suvcoupe: 2000, gelaende: 2250 };

// Lacke mit Namen (Farbwort für Blender = nächstes bekanntes Wort)
const LACKE = [
  ["Polarweiß Perleffekt", "#e9ecef", "weiss"], ["Graphit matt", "#2b2d33", "grau"], ["Mitternachtsblau", "#16264f", "blau"], ["Rubinrot", "#8e0f1d", "rot"],
  ["Kupfer Metallic", "#b4532a", "orange"], ["Petrol Tiefgrün", "#0f4f4f", "gruen"], ["Flüssigsilber", "#c9ccd1", "chrom"], ["Neon-Orange", "#e5621c", "orange"],
  ["Solargelb", "#e8b21a", "gelb"], ["Nachtschwarz", "#14161b", "schwarz"], ["Eisblau", "#7fb3d5", "blau"], ["Amethyst", "#4b2a7a", "lila"], ["Racing-Grün", "#1f4d2e", "gruen"],
];
const FARBWORT_HEX = { schwarz: "#14161b", weiss: "#e9ecef", grau: "#8d939b", chrom: "#c9ccd1", rot: "#a3101f", blau: "#1d3f8c", gruen: "#2a4d3a", gelb: "#e8b21a", orange: "#e5621c", lila: "#4b2a7a", braun: "#5a3a22" };
const FARBWORT_NAME = { schwarz: "Schwarz", weiss: "Weiß", grau: "Grau", chrom: "Chrom", rot: "Rot", blau: "Blau", gruen: "Grün", gelb: "Gelb", orange: "Orange", lila: "Lila", braun: "Braun" };
const AKZENTE = ["#2ee6d0", "#ff8a1e", "#4f8dff", "#ff3fa8", "#c8ff3a", "#ffc44d", "#a978ff", "#ff4b3e"];

const DESIGN = {
  sport: ["Scherentüren, die nach oben schwenken", "aktiver Heckflügel, der sich beim Bremsen aufstellt", "Luftkanäle quer durch die Karosserie", "Diffusor mit leuchtenden Lamellen", "Felgen im Turbinen-Look", "Karosserie aus Sicht-Carbon"],
  alle: ["durchgehendes Lichtband vorne und hinten", "unsichtbare Türgriffe, die bei Annäherung herausfahren", "Kameras statt Außenspiegel", "Glasdach, das auf Knopfdruck dunkel wird", "Lack mit Solarzellen auf Dach und Haube", "Scheinwerfer mit animierter Begrüßung", "schwebend wirkendes Dach durch schwarze Säulen"],
  gross: ["gegenläufig öffnende Türen ohne B-Säule", "Lounge-Sitze hinten mit Fußstütze", "beleuchteter Kühlergrill mit Muster", "Luftfederung, die sich beim Einsteigen absenkt"],
  gelaende: ["Unterbodenschutz aus Titan", "Wattiefe bis 90 Zentimeter", "Dachträger mit eingebauten Zusatzscheinwerfern", "Reifen, die den Luftdruck während der Fahrt anpassen"],
};
const INNEN = ["Head-up-Display über die ganze Frontscheibe", "Lenkrad, das sich beim Autopiloten zurückzieht", "drehbare Vordersitze", "Sprachsteuerung mit Friday an Bord", "Armaturenbrett aus recyceltem Holz und Aluminium", "Sound-System mit 32 Lautsprechern", "Duft- und Lichtstimmungen per Sprache"];

function pick(rnd, liste) { return liste[Math.floor(rnd() * liste.length)]; }
function picks(rnd, liste, n) { const l = [...liste]; const out = []; while (l.length && out.length < n) out.push(l.splice(Math.floor(rnd() * l.length), 1)[0]); return out; }
const spanne = (rnd, [a, b]) => a + (b - a) * rnd();

/** Erkennt „erfind mir ein Auto“, „denk dir ein neues Auto aus“, „entwirf ein brandneues Auto“. */
const ERFIND_VERB = /\b(erfind\w*|ausdenk\w*|denk\w* (?:dir|du|mir|uns)? ?(?:mal )?(?:ein|einen|eine)\b.*\baus|entwirf|entwerf\w*|kreier\w*|designe mir|design mir|erschaff\w*)\b/;
const AUTO_WORT = /\b(auto|autos|wagen|fahrzeug|karre|sportwagen|supersportwagen|hypercar|rennwagen|suv|limousine|kombi|gelaendewagen|coupe|roadster|flitzer|e-?auto|elektroauto|automarke)\b/;
// v10.4.0: Nennt der Wunsch eine echte Marke? Dann zeigt die Werkstatt das echte Auto statt einer Erfindung.
const MARKEN_WORT = /\b(audi|bmw|mercedes|benz|amg|porsche|vw|volkswagen|ferrari|lamborghini|lambo|mclaren|bugatti|koenigsegg|pagani|aston martin|bentley|rolls|maserati|alfa|fiat|opel|ford|tesla|toyota|lexus|honda|nissan|mazda|subaru|mitsubishi|hyundai|kia|skoda|seat|cupra|renault|peugeot|citroen|dacia|volvo|polestar|jaguar|land rover|range rover|jeep|dodge|chevrolet|corvette|cadillac|lotus|mini|smart|byd|nio|xpeng|rimac|lucid|rivian|genesis|maybach|alpine|ds|lancia|suzuki|mg)\b/;
export function nenntEchteMarke(text) {
  const t = norm(text);
  return MARKEN_WORT.test(t) || t.split(/[^a-z0-9]+/).some((w) => w.length > 2 && ECHTE.has(w));
}

export function istErfindBefehl(text) {
  const t = norm(text);
  if (!t || t.length > 300 || !AUTO_WORT.test(t)) return false;
  if (ERFIND_VERB.test(t)) return true;
  // „bau mir ein brandneues Auto, das es noch nicht gibt“
  return /\b(bau|baue|zeig|zeige|mach)\b/.test(t) && /\b(brandneu\w*|nagelneu\w*|neu\w*) (?:\w+ )?(auto|wagen|sportwagen|suv)\b.*\b(noch nicht gibt|nicht gibt|noch keiner|eigenes|eigene marke)\b|\b(auto|wagen),? (?:das|den) es noch nicht gibt\b/.test(t);
}

/** Denkt sich ein Auto aus. text = Kevins Wunsch („einen Elektro-SUV in Blau“), seed nur für Tests. */
export function erfindeAuto(text = "", { seed } = {}) {
  const t = norm(text);
  const rnd = zufall(seed ?? (Date.now() ^ (t.length * 2654435761)));
  const artWunsch = ART.find(([re]) => re.test(t))?.[1] || null;
  const karosserie = artWunsch || pick(rnd, ["coupe", "coupe", "coupe", "sportback", "sportback", "suvcoupe", "suvcoupe", "suv", "limousine", "kombi", "schraeg", "gelaende"]);
  const antrieb = ANTRIEB.find(([re]) => re.test(t))?.[1] || pick(rnd, karosserie === "coupe" ? ["elektro", "elektro", "hybrid", "v12", "v8", "wasserstoff"] : ["elektro", "elektro", "elektro", "hybrid", "v8", "wasserstoff"]);
  const sport = karosserie === "coupe";
  const hyper = /\b(hypercar|schnellste\w*|rekord|1000|tausend|extrem)\b/.test(t);
  const sparsam = /\b(guenstig\w*|billig\w*|sparsam\w*|einsteiger)\b/.test(t);

  // Maße
  const [L0, H0, R0, r0, B0] = MASSE[karosserie];
  const laenge = runde(spanne(rnd, L0), 2), hoehe = runde(spanne(rnd, H0), 2), radstand = runde(Math.min(spanne(rnd, R0), laenge * 0.64), 2), rad = runde(spanne(rnd, r0), 3), breite = runde(spanne(rnd, B0), 2);

  // Leistung
  let [p0, p1] = LEISTUNG[karosserie];
  if (antrieb === "elektro") p1 *= 1.15;
  if (antrieb === "wasserstoff") p1 *= 0.8;
  if (hyper) { p0 = Math.max(p0, sport ? 1200 : 800); p1 = Math.max(p1, sport ? 1900 : 1100); }
  if (sparsam) p1 = p0 + (p1 - p0) * 0.25;
  const ps = Math.round(spanne(rnd, [p0, Math.max(p0 + 20, p1)]) / 5) * 5;

  // Gewicht: Grundwert nach Klasse und Länge + Antrieb (Akku schwer, Carbon leicht beim Sportwagen)
  const akku = antrieb === "elektro" ? Math.round(spanne(rnd, sport ? [80, 110] : karosserie === "schraeg" ? [60, 80] : [90, 125])) : antrieb === "hybrid" ? 25 : 0;
  const kg = Math.round((GRUND_KG[karosserie] * (laenge / ((L0[0] + L0[1]) / 2)) + akku * 5.2 + (antrieb === "wasserstoff" ? 180 : 0) + (antrieb === "v12" ? 120 : 0) + (sport ? ps * 0.06 : 0)) / 5) * 5;

  // 0–100: Leistungsgewicht, begrenzt durch die Haftung der Reifen (Allrad bei viel Leistung)
  const proPs = kg / ps;
  const elektrisch = antrieb === "elektro" || antrieb === "wasserstoff";
  const null100 = runde(Math.max(elektrisch ? 1.85 : 2.3, (elektrisch ? 0.55 : 0.9) + (elektrisch ? 0.8 : 0.85) * proPs + (karosserie === "gelaende" ? 0.4 : 0)), 1);

  // Spitze: Leistung gegen Luftwiderstand (v ~ (P / cW·A)^(1/3)), Elektroautos elektronisch begrenzt
  const cwA = CWA[karosserie] * (sport ? 0.95 : 1);
  let spitze = Math.round(31 * Math.cbrt(ps / cwA) / 5) * 5;
  if (elektrisch) spitze = Math.min(spitze, sport ? (hyper ? 420 : 350) : karosserie === "gelaende" ? 210 : 260);
  if (antrieb === "hybrid" || antrieb === "v8") spitze = Math.min(spitze, sport ? 360 : 305);
  if (karosserie === "gelaende") spitze = Math.min(spitze, 240);
  spitze = Math.min(spitze, 420);

  // Reichweite und Verbrauch
  let reichweite, verbrauch, motor;
  const motoren = antrieb === "elektro" ? (ps > 900 ? 4 : ps > 450 ? 3 : 2) : 0;
  if (antrieb === "elektro") {
    const kwh100 = 13 + cwA * 6.5 + kg / 1000 * 1.6 + (sport ? 1.5 : 0);
    reichweite = Math.round(akku / kwh100 * 100 / 10) * 10;
    verbrauch = `${zahlDe(kwh100)} kWh/100 km`;
    motor = `Elektro, ${motoren} Motoren, Akku ${akku} kWh`;
  } else if (antrieb === "wasserstoff") {
    const tank = runde(spanne(rnd, [6, 8]), 1);
    const kg100 = 0.75 + cwA * 0.35;
    reichweite = Math.round(tank / kg100 * 100 / 10) * 10;
    verbrauch = `${zahlDe(kg100, 2)} kg Wasserstoff/100 km`;
    motor = `Brennstoffzelle + Elektromotoren, ${tank} kg Wasserstoff`;
  } else {
    const l100 = (antrieb === "hybrid" ? 4.5 : 9) + ps / 140 + cwA * 2;
    reichweite = Math.round((antrieb === "v12" ? 90 : 75) / l100 * 100 / 10) * 10;
    verbrauch = `${zahlDe(l100)} l/100 km${antrieb === "hybrid" ? " (Plug-in, 90 km elektrisch)" : ""}`;
    motor = antrieb === "v12" ? (ps > 1000 ? "6.5 l V12 + 3 E-Motoren (Hybrid)" : "6.5 l V12 (Sauger)") : antrieb === "hybrid" ? `${ps > 650 ? "4.0 l V8 Biturbo" : "3.0 l V6 Turbo"} + E-Motor, Plug-in-Hybrid` : ps > 800 ? "4.0 l V8 Biturbo, Mildhybrid" : "4.0 l V8 Biturbo";
  }
  const sitze = sport ? (rnd() < 0.7 ? 2 : 4) : karosserie === "suv" && rnd() < 0.4 ? 7 : karosserie === "limousine" && rnd() < 0.3 ? 4 : 5;
  const preisBasis = { coupe: 180000, sportback: 110000, limousine: 120000, kombi: 75000, schraeg: 32000, suv: 85000, suvcoupe: 95000, gelaende: 110000 }[karosserie];
  const preis = Math.round((preisBasis + ps * (sport ? (hyper ? 2200 : 420) : 140) + (antrieb === "v12" ? 90000 : 0)) / 500) * 500;

  // Farbe: Kevins Wunsch oder ein Lack mit Namen
  const fw = erkenneFarbe(text);
  const lack = fw ? [FARBWORT_NAME[fw], FARBWORT_HEX[fw], fw] : pick(rnd, LACKE);
  const akzent = [pick(rnd, AKZENTE.filter((a) => a.toLowerCase() !== lack[1]))];

  // Name: eigener Wunsch („nenn es …“) oder erfunden
  const eigen = String(text).match(/\b(?:nenn|nenne|taufe?)\s+(?:es|ihn|sie|das auto|den wagen)\s+(?:„|"|')?([\p{L}\d][\p{L}\d -]{1,24}?)(?:“|"|')?(?:[,.!?]|\s+und\b|$)/iu)?.[1];
  const marke = name(rnd, MARKE_A, MARKE_B);
  const modellName = eigen ? eigen.trim().replace(/\b\p{Ll}/gu, (c) => c.toUpperCase()) : `${name(rnd, MODELL_A, MODELL_B)}${sport ? pick(rnd, [" GT", " R", " X", "", " Hyper"]) : pick(rnd, ["", " S", " E", " X", ""])}`.replace(/ Hyper$/, hyper ? " Hyper" : " GT");

  // Form: kleine Abweichungen von der Grundform, damit jede Erfindung anders aussieht
  const form = {
    nase: runde((sport ? 0.4 : 0.45) + (rnd() - 0.5) * 0.06, 3),
    haube: runde((sport ? 0.64 : 0.65) + (rnd() - 0.5) * 0.05, 3),
    uRe: runde({ coupe: 0.36, sportback: 0.38, limousine: 0.34, kombi: 0.075, schraeg: 0.2, suv: 0.065, suvcoupe: 0.3, gelaende: 0.03 }[karosserie] + (rnd() - 0.5) * 0.06, 3),
    uRf: runde({ coupe: 0.55, sportback: 0.6, limousine: 0.6, kombi: 0.61, schraeg: 0.6, suv: 0.63, suvcoupe: 0.62, gelaende: 0.78 }[karosserie] + (rnd() - 0.5) * 0.05, 3),
  };
  if (form.uRf - form.uRe < 0.18) form.uRe = runde(form.uRf - 0.18, 3);
  if (sport) form.boden = 0.1; // v10.2.0: Sportwagen liegen tiefer

  const besonderheiten = [...picks(rnd, [...(sport ? DESIGN.sport : []), ...DESIGN.alle, ...(["limousine", "suv", "sportback"].includes(karosserie) ? DESIGN.gross : []), ...(karosserie === "gelaende" ? DESIGN.gelaende : [])], 3), pick(rnd, INNEN)];
  const antriebWort = { elektro: "Elektroantrieb", wasserstoff: "Wasserstoff-Antrieb", hybrid: "Plug-in-Hybrid", v8: "V8-Biturbo", v12: "V12-Saugmotor" }[antrieb];
  const klasse = KLASSE[karosserie];
  const voll = `${marke} ${modellName}`;
  const slogan = pick(rnd, [`Gebaut für morgen. Gefahren heute.`, `Leise. Schnell. Unvergesslich.`, `Die Zukunft hat vier Räder.`, `Nicht folgen. Führen.`, `Weniger Lärm, mehr Gänsehaut.`, `Für alle, die nicht warten wollen.`]);
  const id = `erf-${Date.now().toString(36)}${Math.floor(rnd() * 1296).toString(36)}`;

  return {
    id, erfunden: true, marke, name: modellName, voll, klasse, slogan, karosserie, antrieb, antriebWort,
    laenge, hoehe, radstand, rad, breite, form, fluegel: sport && (hyper || rnd() < 0.45),
    farbe: lack[1], farbName: lack[0], farbWort: lack[2], akzent, bremse: akzent[0], felge: pick(rnd, ["#9aa0a8", "#c9ccd1", "#5b6068", "#b8bcc2"]),
    motor, ps, kw: Math.round(ps * 0.7355), null100, spitze: `${spitze} km/h`, spitzeZahl: spitze, reichweite, verbrauch, gewicht: kg, sitze, preis,
    besonderheiten, wunsch: String(text).slice(0, 300), erstellt: new Date().toISOString(),
    idee: `Der ${voll} ist ${ein(karosserie)} ${klasse} mit ${antriebWort}, ${ps} PS und ${reichweite} Kilometern Reichweite. Das Besondere: ${besonderheiten[0]} und ${besonderheiten[1]}.`,
  };
}

// ---------- Ansage und Werkstatt-Plan ----------
export function ansageText(a) {
  return `Ich habe ein neues Auto erfunden, Chef: den ${a.voll}. ${ein(a.karosserie).replace(/^e/, "E")} ${a.klasse} mit ${a.antriebWort}, ${a.ps} PS, von null auf hundert in ${zahlDe(a.null100)} Sekunden, Spitze ${a.spitzeZahl} km/h. Besonders: ${a.besonderheiten[0]}.`;
}
export function plan(a) {
  return {
    titel: `${a.voll} · Friday-Erfindung`,
    einleitung: ansageText(a), // die Werkstatt liest das vor (die Antwort selbst wird bei Werkstatt-Befehlen nicht gesprochen)
    steckbrief: { typ: `${a.klasse} · ${a.antriebWort}`, baujahr: "neu erfunden", preis: `ca. ${tausend(a.preis)} €`, kurz: a.slogan },
    kennzahlen: [
      { label: "Antrieb", wert: a.motor },
      { label: "Leistung", wert: `${a.ps} PS (${a.kw} kW)` },
      { label: "0–100 km/h", wert: `${zahlDe(a.null100)} s` },
      { label: "Spitze", wert: a.spitze },
      { label: "Reichweite", wert: `${a.reichweite} km` },
      { label: "Gewicht", wert: `${tausend(a.gewicht)} kg` },
      { label: "Länge", wert: `${zahlDe(a.laenge, 2)} m` },
    ],
    fazit: "Wenn du willst, baue ich ein Spiel dazu oder drehe einen Kurzfilm.",
    schritte: [],
    studio: { art: "erfindung", auto: a },
  };
}

// ---------- Speichern ----------
function lese() {
  try { const d = JSON.parse(fs.readFileSync(DATEI, "utf8")); return Array.isArray(d.autos) ? d.autos : []; } catch { return []; }
}
export function speichere(a) {
  const liste = [a, ...lese().filter((x) => x.id !== a.id)].slice(0, MAX);
  try { fs.mkdirSync(path.dirname(DATEI), { recursive: true }); fs.writeFileSync(DATEI, JSON.stringify({ autos: liste }, null, 2)); } catch (err) { console.error("Auto-Erfinder speichern:", err.message); }
  merkeErfindung(a);
  return a;
}
export function liste() { return lese(); }
export function hole(id) { return lese().find((a) => a.id === String(id || "")) || null; }
export function letzte() { return lese()[0] || null; }

/** Die Erfindung, auf die sich „dazu/damit/das Auto“ bezieht – nur, wenn sie das zuletzt gezeigte Auto ist. */
export function aktuelleErfindung(maxAlterMs = 6 * 3600e3) {
  const z = letztesAuto(maxAlterMs);
  return z?.erfunden ? hole(z.id) || z : null;
}

/** Für die Spiele-Werkstatt (spiele.js autoAuftrag). */
export function alsSpielAuto(a) {
  return { name: a.voll, ps: a.ps, null100: a.null100, spitze: a.spitze, karosserie: a.karosserie, farbe: a.farbe, akzent: a.akzent, erfunden: true, besonderheiten: a.besonderheiten };
}

/** Drehbuch für den Kurzfilm (Video-Studio, Vorgabe mit eigenen Bildern). bilder = Dateipfade in BILDER_DIR. */
export function filmVorgabe(a, bilder = []) {
  const t = (text, unter, i) => ({ text, unter, suche: a.voll, ...(bilder[i] ? { datei: bilder[i] } : {}) });
  const szenen = [
    t(a.voll.toUpperCase(), "Eine Friday-Erfindung", 0),
    t(a.klasse, a.antriebWort, 1),
    t(`${a.ps} PS`, `0–100 km/h in ${zahlDe(a.null100)} Sekunden`, 2),
    t(`Spitze ${a.spitze}`, `${a.reichweite} km Reichweite`, 3),
    t(a.besonderheiten[0].charAt(0).toUpperCase() + a.besonderheiten[0].slice(1), "", 4),
    t(a.besonderheiten[1].charAt(0).toUpperCase() + a.besonderheiten[1].slice(1), "", 5),
    t(a.besonderheiten[3] ? a.besonderheiten[3].charAt(0).toUpperCase() + a.besonderheiten[3].slice(1) : a.farbName, "Innen", 6),
    t(a.slogan, a.voll, 7),
  ];
  return {
    titel: `${a.voll} – Kurzfilm`,
    stimmung: a.karosserie === "coupe" ? "episch" : a.karosserie === "gelaende" ? "spannend" : "neon",
    szenen,
    sprecher: `Das ist der ${a.voll}. ${ein(a.karosserie).replace(/^e/, "E")} ${a.klasse}, ${relativ(a.karosserie)} es so noch nie gab. ${a.antriebWort} mit ${a.ps} PS. Von null auf hundert in ${zahlDe(a.null100)} Sekunden, Spitze ${a.spitzeZahl} Kilometer pro Stunde, ${a.reichweite} Kilometer Reichweite. ${a.besonderheiten[0]}. ${a.besonderheiten[1]}. ${a.slogan}`,
    beschreibung: a.idee,
    quelle: "Drehbuch vom Auto-Erfinder",
    hashtags: `#${a.marke.toLowerCase()} #${a.name.toLowerCase().replace(/[^a-z0-9]/g, "")} #friday #autodesign #neuesauto`,
  };
}

/** Bilder vom Dashboard (JPEG als data-URL) sicher in BILDER_DIR/<id>/ speichern. */
export function speichereBilder(id, bilder) {
  const a = hole(id);
  if (!a) return { ok: false, error: "Diese Erfindung kenne ich nicht." };
  const dir = path.join(BILDER_DIR, a.id.replace(/[^a-z0-9-]/g, ""));
  fs.mkdirSync(dir, { recursive: true });
  const pfade = [];
  (Array.isArray(bilder) ? bilder : []).slice(0, 12).forEach((b, i) => {
    const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(String(b || ""));
    if (!m) return;
    const buf = Buffer.from(m[1], "base64");
    if (buf.length < 2000 || buf.length > 4e6 || buf[0] !== 0xff || buf[1] !== 0xd8) return;
    const p = path.join(dir, `szene-${i + 1}.jpg`);
    fs.writeFileSync(p, buf);
    pfade.push(p);
  });
  return { ok: true, auto: a, pfade };
}

/** v10.3.1: Fridays 3D-Modell des Autos (GLB aus dem Dashboard) – damit Blender am Mac ein Foto davon rendert. */
export function speichereGlb(id, b64) {
  const a = hole(id);
  if (!a) return { ok: false, error: "Diese Erfindung kenne ich nicht." };
  const buf = Buffer.from(String(b64 || "").replace(/^data:[^,]*,/, ""), "base64");
  if (buf.length < 1000 || buf.length > 8e6 || buf.toString("ascii", 0, 4) !== "glTF") return { ok: false, error: "Das ist keine gültige 3D-Datei." };
  const dir = path.join(BILDER_DIR, a.id.replace(/[^a-z0-9-]/g, ""));
  fs.mkdirSync(dir, { recursive: true });
  const p = path.join(dir, "auto.glb");
  fs.writeFileSync(p, buf);
  return { ok: true, auto: a, pfad: p };
}

export function logbuch(a) {
  eintragen({ bereich: "werkstatt", titel: `Auto erfunden: ${a.voll}`, details: `${a.klasse}, ${a.antriebWort}, ${a.ps} PS, 0–100 ${zahlDe(a.null100)} s, ${a.spitze}, ${a.reichweite} km · Wunsch: ${a.wunsch}` });
}
