// Beamer-Modus (v6.9.0): Friday wirft Szenen an die Wand.
// Jeder Beamer, der am Mac als zweiter Bildschirm hängt (Kabel oder AirPlay), zeigt /beamer.html im Vollbild.
// Hier liegt der Zustand (welche Szene, welcher Ort, Bildanpassung), die Long-Poll-Leitung zur Beamer-Seite
// und die Sprachbefehle („Friday, zeig mir Berlin an der Wand“). Ein-/Ausschalten am Gerät kann Friday nicht.
// Gespeichert wird in data/beamer.json (Szene, Ort, Bildanpassung).
import * as store from "./store.js";

export const SZENEN = ["kern", "kopf", "globus", "modell", "ort", "uhr", "testbild", "schwarz"];
const SZENEN_NAME = { kern: "Fridays Kern", kopf: "mein Kopf", globus: "der Globus", modell: "das Modell", ort: "der Ort", uhr: "die Uhr", testbild: "das Testbild", schwarz: "Schwarz" };
const DATEI = "beamer";
const VERBUNDEN_MS = 40000;

const standardKal = () => ({ ecken: [[0, 0], [1, 0], [1, 1], [0, 1]], drehen: false, spiegeln: false, helligkeit: 100, groesse: 100 });

let speicherAn = true; // Tests schalten das Schreiben ab
let z = frisch(store.load(DATEI, null));
let zuletzt = 0; // wann die Beamer-Seite zuletzt gefragt hat
const warter = new Set();

function frisch(alt) {
  const a = alt && typeof alt === "object" ? alt : {};
  return {
    seq: 1,
    szene: SZENEN.includes(a.szene) ? a.szene : "kern",
    ort: a.ort && typeof a.ort === "object" ? a.ort : null,
    kalibrierung: pruefeKal(a.kalibrierung || {}, standardKal()),
    kalibrieren: false,
  };
}

// Als Funktion (nicht const), weil frisch() schon beim Laden der Datei läuft.
function klemme(v, lo, hi, d) { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; }

function pruefeKal(teil, basis) {
  const k = { ...basis, ecken: basis.ecken.map((e) => [...e]) };
  if (Array.isArray(teil.ecken) && teil.ecken.length === 4 && teil.ecken.every((e) => Array.isArray(e) && e.length === 2)) {
    k.ecken = teil.ecken.map((e, i) => [klemme(e[0], -0.2, 1.2, k.ecken[i][0]), klemme(e[1], -0.2, 1.2, k.ecken[i][1])]);
  }
  if (typeof teil.drehen === "boolean") k.drehen = teil.drehen;
  if (typeof teil.spiegeln === "boolean") k.spiegeln = teil.spiegeln;
  if (teil.helligkeit !== undefined) k.helligkeit = Math.round(klemme(teil.helligkeit, 30, 150, k.helligkeit));
  if (teil.groesse !== undefined) k.groesse = Math.round(klemme(teil.groesse, 50, 100, k.groesse));
  return k;
}

function merken() {
  z.seq += 1;
  if (speicherAn) {
    try { store.save(DATEI, { szene: z.szene, ort: z.ort, kalibrierung: z.kalibrierung }); } catch (err) { console.error("Beamer speichern:", err.message); }
  }
  for (const wach of [...warter]) wach();
}

export function zustand() {
  return {
    seq: z.seq, szene: z.szene, ort: z.ort, kalibrierung: z.kalibrierung, kalibrieren: z.kalibrieren,
    verbunden: zuletzt > 0 && Date.now() - zuletzt < VERBUNDEN_MS,
    zuletzt: zuletzt ? new Date(zuletzt).toISOString() : null,
  };
}

// Nur für Tests: alles auf Anfang, ohne Datei.
export function _reset() {
  speicherAn = false;
  z = frisch(null);
  zuletzt = 0;
}
export function _seiteGesehen(ms = Date.now()) { zuletzt = ms; }

// ---------------------------------------------------------------- Ort auflösen
const mitZeit = (p, ms = 8000) => Promise.race([Promise.resolve(p).catch(() => null), new Promise((r) => setTimeout(() => r(null), ms))]);

export async function ortAufloesen(text) {
  const name = String(text || "").trim().replace(/\s+/g, " ").slice(0, 80);
  if (name.length < 2) return null;
  try {
    const { findeLand, getLandInfo } = await import("./laenderinfo.js");
    const land = findeLand(name);
    if (land) {
      const d = await mitZeit(getLandInfo(land));
      const fotos = (d?.fotos || []).map((f) => (typeof f === "string" ? f : f?.bild)).filter(Boolean);
      const fakten = [];
      if (d?.hauptstadt || land.cap) fakten.push(["Hauptstadt", d?.hauptstadt || land.cap]);
      if (d?.einwohnerText) fakten.push(["Einwohner", d.einwohnerText]);
      if (d?.region) fakten.push(["Region", d.region]);
      if (d?.waehrung) fakten.push(["Währung", d.waehrung]);
      return {
        name, titel: d?.name || land.name, text: d?.wiki?.text || "", bild: d?.wiki?.bild || fotos[0] || "",
        fotos, flagge: d?.flaggeBild || "", fakten, quelle: "Wikipedia", link: d?.wiki?.link || "",
        lat: d?.lat ?? land.lat ?? null, lon: d?.lon ?? land.lon ?? null,
      };
    }
  } catch (err) { console.error("Beamer Land:", err.message); }
  try {
    const { wikipediaText } = await import("./steckbrief.js");
    const w = await mitZeit(wikipediaText(name));
    if (w) return { name, titel: w.titel || name, text: w.text || "", bild: w.bild || "", fotos: w.bild ? [w.bild] : [], flagge: "", fakten: [], quelle: "Wikipedia", link: w.link || "", lat: null, lon: null };
  } catch (err) { console.error("Beamer Wikipedia:", err.message); }
  return null;
}

/** Szene wechseln. Bei "ort" wird der Ort aufgelöst. Gibt {ok, zustand} oder {ok:false, error}. */
export async function setzeSzene(szene, ortText) {
  if (!SZENEN.includes(szene)) return { ok: false, error: "Diese Szene kenne ich nicht." };
  if (szene === "ort") {
    const name = String(ortText || "").trim().replace(/\s+/g, " ").slice(0, 60);
    if (name.length < 2) return { ok: false, error: "Welchen Ort soll ich an die Wand werfen?" };
    // Kein Internet oder nichts gefunden: trotzdem den Namen groß zeigen – und ehrlich sagen, dass Infos fehlen.
    z.ort = await ortAufloesen(name) || { name, titel: name, text: "", bild: "", fotos: [], flagge: "", fakten: [], quelle: "", link: "", lat: null, lon: null, ohneInfos: true };
  }
  z.szene = szene;
  if (szene !== "testbild") z.kalibrieren = false;
  merken();
  return { ok: true, zustand: zustand() };
}

export function setzeKalibrierung(teil = {}) {
  z.kalibrierung = teil.zuruecksetzen ? standardKal() : pruefeKal(teil, z.kalibrierung);
  merken();
  return zustand();
}

export function setzeKalibrieren(an) {
  z.kalibrieren = Boolean(an);
  if (z.kalibrieren) z.szene = "testbild";
  merken();
  return zustand();
}

// ---------------------------------------------------------------- Sprache
export function norm(text, gross = false) {
  const roh = String(text || "");
  return (gross ? roh : roh.toLowerCase())
    .replace(/^\s*(hey |hallo |ok |okay )?friday[\s,:!.]*/i, "")
    .replace(/[„“"'!?.,;:()]/g, " ")
    .replace(/-/g, " ")
    .replace(/\s+/g, " ").trim();
}

const GERAET = /\b(beamer|projektor|leinwand|wand|projektion)\b/;
const PROJ = /\bprojizier\w*\b/;

// Ziel-Wörter (Reihenfolge wichtig: spezielle zuerst)
const ZIELE = [
  ["testbild", /^(das |ein )?(test ?bild|testmuster)$/],
  ["globus", /^(den |die |das )?(globus|erde|erdkugel|welt|weltkugel|weltgeschehen|planet(en)?)$/],
  ["modell", /^(das |die |dein |deine |mein |meine |den |deinen )?(modell|3d modell|werkstatt|bauwerk|bau|hologramm|was du gebaut hast|was du (gerade )?gebaut hast|letzte(n)? (bau|modell))$/],
  ["kopf", /^(dich|dich selbst|dein(en)? (kopf|gesicht)|friday|fridays (kopf|gesicht)|dein hologramm)$/],
  ["kern", /^(den |deinen |fridays )?(kern|orb|reaktor)$/],
  ["uhr", /^(die )?(uhr|uhrzeit|zeit)$/],
  ["schwarz", /^(schwarz|nichts)$/],
];

function zielAus(roh) {
  const t = String(roh || "").replace(/^(mir|uns)\s+/, "").replace(/\s+(an|auf|in|zur|zum)$/, "").trim();
  if (!t) return null;
  for (const [szene, re] of ZIELE) if (re.test(t)) return { szene };
  const ort = t.replace(/^(der |die |das |den |dem )/, "").trim();
  if (ort.length < 2 || ort.length > 60) return null;
  return { szene: "ort", ort };
}

// Ortsnamen in der Schreibweise des Nutzers zurückgeben („New York“ statt „new york“).
function mitGross(b, text) {
  if (!b || b.szene !== "ort") return b;
  const g = norm(text, true), k = g.toLowerCase(), i = k.lastIndexOf(b.ort);
  if (i >= 0 && k.length === g.length) b.ort = g.slice(i, i + b.ort.length);
  return b;
}

/** Rein, ohne Netz. null | {szene, ort?} | {aktion} */
export function parseBeamerBefehl(text) {
  const t = norm(text);
  if (!t || t.length > 120) return null;
  // „Bild aus“ allein: genau so gesagt, schwarz schalten (kein anderes Modul nutzt den Satz).
  if (/^(das )?bild aus$/.test(t)) return { aktion: "aus" };
  const geraet = GERAET.test(t), proj = PROJ.test(t);
  if (!geraet && !proj) return null;

  // Steuerbefehle
  if (/^(öffne|oeffne|starte|zeig mir) (den |das )?(beamer|projektor)( modus| fenster)?$/.test(t) || /^(beamer|projektor) ?(modus|fenster)$/.test(t)) return { aktion: "oeffnen" };
  if (/\b(kalibrier\w*|ausricht\w*|justier\w*)\b/.test(t) || /\bbild an der (wand|leinwand) anpassen\b/.test(t) || /^(beamer|projektor) (bild )?anpassen$/.test(t)) return { aktion: "kalibrieren" };
  if (/^(beamer|projektor|bild) (um )?(drehen|dreh|umdrehen|kopfüber|180 grad)$/.test(t) || /^(dreh|drehe) (den beamer|das beamer bild|das bild an der wand)( um)?$/.test(t)) return { aktion: "drehen" };
  if (/^(beamer|projektor|bild) spiegeln$/.test(t) || /^spiegel\w* (den beamer|das beamer bild|das bild an der wand)$/.test(t)) return { aktion: "spiegeln" };
  if (/^(beamer|projektor) (aus|ausschalten|ausmachen|pause|schwarz)$/.test(t) || /^(mach |schalte? )?(den )?(beamer|projektor) (aus|schwarz)$/.test(t)
    || /^(wand|leinwand) (schwarz|aus|dunkel)$/.test(t) || /^(mach |schalte? )?(das )?bild an der (wand|leinwand) (aus|schwarz)$/.test(t)) return { aktion: "aus" };
  if (/^(beamer|projektor) (an|einschalten|anmachen)$/.test(t)) return { aktion: "oeffnen" };
  if (/^(beamer|projektor) test ?bild$/.test(t) || /^test ?bild (an die|auf die|an der|auf der|auf den|auf dem) (wand|leinwand|beamer|projektor)$/.test(t)) return { szene: "testbild" };

  // „zeig/wirf/bring X an die Wand / auf den Beamer“
  const ort = "(?:an die|an der|auf die|auf der|auf den|auf dem|über den|ueber den|mit dem|per) (?:wand|leinwand|beamer|projektor)";
  let m = t.match(new RegExp(`^(?:zeig(?:e)?|zeige mir|wirf|werf|bring(?:e)?|mach|schmeiß|schmeiss|projizier\\w*|stell(?:e)?)\\s+(.+?)\\s+${ort}(?:\\s+(?:an|auf|bitte))?$`));
  if (m) return mitGross(zielAus(m[1]), text);
  // „projiziere Paris“, „projizier den Globus“
  m = t.match(/^projizier\w*\s+(.+?)(?:\s+(?:an die|auf die) (?:wand|leinwand))?$/);
  if (m) return mitGross(zielAus(m[1]), text);
  // „Globus an die Wand“, „Uhr auf den Beamer“
  m = t.match(new RegExp(`^(.+?)\\s+${ort}$`));
  if (m && !/^(was|wie|wo|warum|kann|ist|hast)\b/.test(m[1])) return mitGross(zielAus(m[1]), text);
  return null;
}

const nimm = (arr) => arr[Math.floor(Math.random() * arr.length)];
const SEITE_FEHLT = " Öffne zuerst die Beamer-Seite auf dem Beamer, dann siehst du es an der Wand.";

/** Schnellbefehl ohne Claude. null | {answer, actions} */
export async function quickCommand(text, channel = "web") {
  const b = parseBeamerBefehl(text);
  if (!b) return null;
  const web = channel === "web";
  const actions = [];
  const hinweis = () => {
    if (zustand().verbunden) return "";
    if (web) actions.push("beamer");
    return SEITE_FEHLT;
  };

  if (b.aktion === "oeffnen") {
    if (web) actions.push("beamer");
    return { answer: web ? "Hier ist der Beamer-Modus." : "Den Beamer-Modus öffnest du in Friday auf dem Mac.", actions };
  }
  if (b.aktion === "kalibrieren") {
    setzeKalibrieren(true);
    if (web) actions.push("beamer");
    return { answer: "Ich zeige das Testbild. Zieh die vier Ecken, bis das Bild gerade an der Wand sitzt." + (zustand().verbunden ? "" : SEITE_FEHLT), actions: [...new Set(actions)] };
  }
  if (b.aktion === "drehen") {
    const k = setzeKalibrierung({ drehen: !z.kalibrierung.drehen });
    return { answer: k.kalibrierung.drehen ? "Bild um 180 Grad gedreht, passend für die Decke." : "Bild steht wieder normal.", actions };
  }
  if (b.aktion === "spiegeln") {
    const k = setzeKalibrierung({ spiegeln: !z.kalibrierung.spiegeln });
    return { answer: k.kalibrierung.spiegeln ? "Bild gespiegelt, passend für Rückprojektion." : "Spiegeln ist wieder aus.", actions };
  }
  if (b.aktion === "aus") {
    await setzeSzene("schwarz");
    return { answer: "Die Wand ist jetzt schwarz. Ganz ausschalten musst du den Beamer selbst am Gerät.", actions };
  }

  const r = await setzeSzene(b.szene, b.ort);
  if (!r.ok) return { answer: r.error, actions };
  const h = hinweis();
  if (b.szene === "ort" && z.ort?.ohneInfos) return { answer: `Zu ${z.ort.titel} habe ich gerade keine Infos oder Bilder bekommen. Ich zeige erst mal nur den Namen an der Wand.${h}`, actions };
  if (b.szene === "ort") return { answer: `${nimm(["Hier ist", "Schau an die Wand:", "An der Wand:"])} ${z.ort?.titel || b.ort}.${h}`, actions };
  if (b.szene === "schwarz") return { answer: "Die Wand ist jetzt schwarz." + h, actions };
  return { answer: `${nimm(["Erledigt,", "Okay,", "Gern,"])} ${SZENEN_NAME[b.szene]} ist jetzt an der Wand.${h}`, actions };
}

// ---------------------------------------------------------------- Routen
export function beamerRouten(app, asyncRoute) {
  app.get("/api/beamer", (req, res) => res.json(zustand()));
  app.get("/api/beamer/warte", (req, res) => {
    if (req.query.anzeige === "1") zuletzt = Date.now();
    if (Number(req.query.since) !== z.seq) return res.json(zustand());
    const fertig = () => { clearTimeout(timer); warter.delete(fertig); if (req.query.anzeige === "1") zuletzt = Date.now(); if (!res.headersSent) res.json(zustand()); };
    const timer = setTimeout(fertig, 25000);
    warter.add(fertig);
    req.on("close", () => { clearTimeout(timer); warter.delete(fertig); });
  });
  app.post("/api/beamer/szene", asyncRoute(async (req, res) => {
    const szene = String(req.body?.szene || "");
    const ort = req.body?.ort == null ? "" : String(req.body.ort).slice(0, 80);
    if (szene === "ort" && !ort.trim()) return res.status(400).json({ error: "Welcher Ort?" });
    const r = await setzeSzene(szene, ort);
    if (!r.ok) return res.status(400).json({ error: r.error });
    res.json(r.zustand);
  }));
  app.post("/api/beamer/kalibrierung", (req, res) => res.json(setzeKalibrierung(req.body || {})));
  app.post("/api/beamer/kalibrieren", (req, res) => res.json(setzeKalibrieren(req.body?.an)));
}
