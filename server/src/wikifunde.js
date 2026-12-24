// F.R.Ai.D.A.Y Wikipedia-Funde (v10.9.0): Kevins Wunsch „Friday hat gesagt, sie hat was aus Wikipedia geholt –
// das soll sie mir zeigen“. Jedes Nachschlagen bei Wikipedia (Claude-Werkzeug „lookup“ und Offline-Gehirn)
// wird hier gemerkt: Titel, Zusammenfassung, Bild, Link, Frage und Zeit. Das Dashboard öffnet danach das
// Fenster „Wikipedia-Fund“ (dashboard/wikifund.js). Per Sprache: „zeig mir, was du aus Wikipedia geholt hast“.
// Speicher: data/wiki-funde.json (die letzten 50 Funde), wird bei Updates nicht überschrieben.
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "./config.js";

const MAX = 50;
const DATEI = () => path.join(DATA_DIR, "wiki-funde.json");

function ladeAlle() {
  try {
    const d = JSON.parse(fs.readFileSync(DATEI(), "utf8"));
    return Array.isArray(d) ? d : [];
  } catch { return []; }
}

function speichere(liste) {
  try {
    fs.mkdirSync(path.dirname(DATEI()), { recursive: true });
    const tmp = `${DATEI()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(liste.slice(0, MAX), null, 1));
    fs.renameSync(tmp, DATEI());
  } catch (e) { console.error("Wikipedia-Funde speichern:", e.message); }
}

const sicher = (u) => (/^https:\/\//i.test(String(u || "")) ? String(u).slice(0, 600) : "");
// Wikimedia-Vorschaubilder sind nur 320 px breit – fürs große Bild im Fenster dieselbe Datei in 800 px.
const gross = (u) => (/upload\.wikimedia\.org\/.+\/\d+px-/.test(u) ? u.replace(/\/\d+px-([^/]+)$/, "/800px-$1") : u);

/** Merkt einen Fund aus getWiki() ({titel, zusammenfassung, link, bild}). Gibt die id zurück (oder null). */
export function merke(fund, { frage = "", quelle = "claude" } = {}) {
  if (!fund || fund.error || !fund.titel || !fund.zusammenfassung) return null;
  const liste = ladeAlle();
  const jetzt = new Date().toISOString();
  // Gleicher Artikel kurz hintereinander: nur nach oben holen, nicht doppelt speichern.
  const alt = liste.findIndex((f) => f.titel === fund.titel);
  if (alt >= 0) {
    const [f] = liste.splice(alt, 1);
    Object.assign(f, { zeit: jetzt, frage: String(frage || f.frage || "").slice(0, 200), zusammenfassung: String(fund.zusammenfassung).slice(0, 4000), bild: sicher(fund.bild) || f.bild, bildGross: gross(sicher(fund.bild)) || f.bildGross, link: sicher(fund.link) || f.link });
    liste.unshift(f);
    speichere(liste);
    return f.id;
  }
  const id = `w${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  liste.unshift({
    id, zeit: jetzt, quelle,
    frage: String(frage || "").slice(0, 200),
    titel: String(fund.titel).slice(0, 200),
    zusammenfassung: String(fund.zusammenfassung).slice(0, 4000),
    bild: sicher(fund.bild),
    bildGross: gross(sicher(fund.bild)),
    link: sicher(fund.link),
  });
  speichere(liste);
  return id;
}

export function liste() { return ladeAlle(); }
export function hole(id) { return ladeAlle().find((f) => f.id === id) || null; }
export function letzter() { return ladeAlle()[0] || null; }

const ZEIG = /^(?:friday,? )?(?:zeig|zeige|öffne|oeffne)(?: mir| uns)?(?: mal| bitte)?(?: noch mal| nochmal)? (?:(?:was|das,? was) du (?:da |gerade |eben |vorhin )?(?:aus|von|bei|in|auf) (?:der )?wikipedia (?:geholt|gefunden|gelesen|nachgeschlagen|herausgefunden|rausgeholt)(?: hast)?|(?:den |deinen |die |deine )?(?:letzten? |neuesten? )?wikipedia[- ]?(?:fund|funde|artikel|eintrag|ergebnis|ergebnisse|seite)|(?:die |deine )?(?:letzten? )?(?:funde|ergebnisse) (?:aus|von) wikipedia|(?:das |den artikel )?(?:aus|von) wikipedia)[.!?]?$/;
const FRAG = /^(?:friday,? )?(?:was|welche[ns]?(?: artikel| infos?)?) hast du (?:da |gerade |eben |vorhin )?(?:aus|von|bei|in) (?:der )?wikipedia (?:geholt|gefunden|gelesen|nachgeschlagen|rausgeholt)[.!?]?$/;
const ALLE = /\b(?:alle|liste|übersicht|uebersicht|verlauf)\b/;

/** Sprachbefehl ohne Claude: öffnet den letzten Fund (oder die Liste). */
export function quickCommand(text) {
  const t = String(text || "").toLowerCase().replace(/\s+/g, " ").trim();
  if (!t.includes("wikipedia")) return null;
  if (!ZEIG.test(t) && !FRAG.test(t)) return null;
  const f = letzter();
  if (!f) return { answer: "Ich habe bisher noch nichts bei Wikipedia nachgeschlagen, Boss. Frag mich etwas, dann zeige ich dir den Fund.", actions: ["wikifunde"] };
  if (ALLE.test(t)) return { answer: `Hier sind meine letzten Wikipedia-Funde, Boss. Der neueste ist ${f.titel}.`, actions: ["wikifunde"] };
  // Mehrere Funde aus derselben Antwort (innerhalb von 3 Minuten): alle zeigen, jeder als eigenes Fenster,
  // in der Reihenfolge, in der Friday sie nennt (älteste zuerst).
  const t0 = Date.parse(f.zeit) || Date.now();
  const gruppe = ladeAlle().filter((x) => t0 - (Date.parse(x.zeit) || 0) <= 3 * 60000).slice(0, 6).reverse();
  const ersterSatz = (x) => (x.zusammenfassung.match(/[^.!?]+[.!?]+/) || [x.zusammenfassung])[0].trim();
  if (gruppe.length > 1) {
    return {
      answer: `Ich habe ${gruppe.length} Sachen bei Wikipedia geholt. ${gruppe.map((x, i) => `${i === 0 ? "Erstens" : i === gruppe.length - 1 ? "Und zuletzt" : "Dann"} ${x.titel}: ${ersterSatz(x)}`).join(" ")}`,
      actions: gruppe.map((x) => `wikifund:${x.id}`),
    };
  }
  return { answer: `Das habe ich bei Wikipedia geholt: ${f.titel}. ${ersterSatz(f)}`, actions: [`wikifund:${f.id}`] };
}

export function wikifundeRouten(app) {
  app.get("/api/wikifunde", (req, res) => res.json({ liste: ladeAlle() }));
  app.get("/api/wikifunde/:id", (req, res) => {
    const f = req.params.id === "neuester" ? letzter() : hole(req.params.id);
    if (!f) return res.status(404).json({ error: "Fund nicht gefunden" });
    res.json(f);
  });
}
