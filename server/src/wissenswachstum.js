// Wissens-Wachstum (v5.7.0): Friday lernt jeden Tag automatisch dazu – in allen Bereichen.
//
// Kevins Wunsch: „Friday soll ihr Wissen jeden Tag um 1 Prozent erweitern, automatisch, in allen Bereichen
// (Gesundheit, Finanzen, Technik, Ernährung …)“.
//
// So funktioniert es:
//  • Tagesziel = 1 % von Fridays gesamtem Lexikon-Wissen (eingebaut + schon gelernt), gerundet, 20–300 Einträge.
//    Weil das Wissen wächst, wächst auch das Tagesziel mit (wie Zinseszins).
//  • Das Ziel wird gleichmäßig auf die eingeschalteten Bereiche verteilt (20 Bereiche, siehe BEREICHE).
//  • Quelle ist die deutsche Wikipedia (freie, öffentliche Schnittstelle). Zuerst ausgezeichnete Artikel
//    („exzellent“/„lesenswert“) zum Thema, danach normale Artikel. Jeder Eintrag bekommt Quelle, Link, Lizenz und Bereich.
//  • Bei Gesundheit, Finanzen, Recht und Psychologie hängt Friday beim Vorlesen einen kurzen Hinweis an:
//    Allgemeinwissen, kein Ersatz für Arzt, Beratung oder Anwalt.
//  • Läuft stündlich über den Herzschlag, bis das Tagesziel erreicht ist. Danach bis Mitternacht keine Anfragen mehr.
//  • Kosten: 0 € – kein Claude-Aufruf, kein Guthaben.
//
// Gespeichert wird in data/lexikon-gelernt.json (dieselbe Datei wie der Lexikon-Sammler, wird bei Updates nie
// überschrieben). Fortschritt/Verlauf in data/wissenswachstum.json.
import * as store from "./store.js";
import { kernSaetze, gelerntLaden, gelerntSpeichern, holeJson, MAX_GELERNT } from "./wissensagenten.js";

const WIKI = "https://de.wikipedia.org";
const LIZENZ = "CC BY-SA 4.0";
const DATEI = "wissenswachstum";
const HZ_ID = "wissens-wachstum";
const PRO_LAUF = 30; // höchstens so viele neue Einträge pro Lauf (Herzschlag blockiert sonst zu lange)
const PAUSE_MS = 250; // höflicher Abstand zwischen zwei Wikipedia-Anfragen

const H_GESUND = "Das ist Allgemeinwissen aus der Wikipedia und ersetzt keinen Arzt.";
const H_GELD = "Das ist Allgemeinwissen aus der Wikipedia, keine Anlage- oder Finanzberatung.";
const H_RECHT = "Das ist Allgemeinwissen aus der Wikipedia, keine Rechtsberatung.";

// Bereiche mit Suchthemen. Die Themen rotieren, damit jeder Lauf etwas anderes findet.
export const BEREICHE = [
  { id: "gesundheit", name: "Gesundheit", icon: "🩺", hinweis: H_GESUND, themen: ["Krankheit", "Immunsystem", "Schlaf", "Herz-Kreislauf-System", "Impfung", "Vitamin", "Stoffwechsel", "Allergie", "Zahnmedizin", "Infektionskrankheit", "Erste Hilfe", "Haut", "Prävention Medizin", "Organ Anatomie", "Blutdruck"] },
  { id: "ernaehrung", name: "Ernährung", icon: "🥗", hinweis: H_GESUND, themen: ["Ernährung", "Lebensmittel", "Nährstoff", "Mineralstoff", "Obst", "Gemüse", "Getreide", "Protein Ernährung", "Ballaststoff", "Gewürz", "Lebensmittelzusatzstoff", "Hülsenfrüchte", "Milchprodukt", "Fettsäure"] },
  { id: "finanzen", name: "Finanzen", icon: "💶", hinweis: H_GELD, themen: ["Geldanlage", "Aktie", "Inflation", "Zins", "Steuer Deutschland", "Versicherung", "Altersvorsorge", "Kredit", "Börse", "Investmentfonds", "Kryptowährung", "Anleihe", "Zentralbank", "Rente Deutschland", "Girokonto"] },
  { id: "wirtschaft", name: "Wirtschaft & Beruf", icon: "🏭", themen: ["Unternehmen", "Marketing", "Existenzgründung", "Logistik", "Globalisierung", "Beruf Ausbildung", "Management", "Handel", "Volkswirtschaftslehre", "Selbstständigkeit"] },
  { id: "technik", name: "Technik", icon: "⚙️", themen: ["Elektronik", "Verbrennungsmotor", "Werkstoff", "Robotik", "Maschinenbau", "Akkumulator", "Halbleiter", "3D-Druck", "Elektrotechnik", "Sensor", "Getriebe", "Solarzelle"] },
  { id: "computer", name: "Computer & KI", icon: "💻", themen: ["Künstliche Intelligenz", "Programmiersprache", "Internet", "Informationssicherheit", "Betriebssystem", "Maschinelles Lernen", "Netzwerkprotokoll", "Datenbank", "Algorithmus", "Smartphone", "Verschlüsselung", "Cloud Computing"] },
  { id: "wissenschaft", name: "Wissenschaft", icon: "🔬", themen: ["Physik", "Chemie", "Biologie", "Quantenmechanik", "Evolution", "Zelle Biologie", "Genetik", "Mathematik", "Chemisches Element", "Thermodynamik", "Relativitätstheorie", "Mikroorganismus"] },
  { id: "weltraum", name: "Weltraum", icon: "🚀", themen: ["Planet", "Stern", "Galaxie", "Raumfahrt", "Schwarzes Loch", "Mond", "Exoplanet", "Raumsonde", "Teleskop", "Komet", "Sonnensystem"] },
  { id: "natur", name: "Natur & Tiere", icon: "🌿", themen: ["Säugetiere", "Vögel", "Insekten", "Ökosystem", "Pflanzen", "Wald", "Meer", "Fische", "Reptilien", "Pilze", "Baum"] },
  { id: "umwelt", name: "Klima & Umwelt", icon: "🌍", themen: ["Klimawandel", "Erneuerbare Energie", "Recycling", "Umweltschutz", "Wetter", "Treibhausgas", "Artenschutz", "Wasserkreislauf", "Luftverschmutzung", "Nachhaltigkeit"] },
  { id: "geschichte", name: "Geschichte", icon: "🏛️", themen: ["Antike", "Mittelalter", "Weltkrieg", "Revolution", "Römisches Reich", "Industrialisierung", "Kalter Krieg", "Archäologie", "Deutsche Geschichte", "Entdeckungsreise"] },
  { id: "geografie", name: "Länder & Erde", icon: "🗺️", themen: ["Gebirge", "Fluss", "Insel", "Hauptstadt", "Wüste", "See", "Vulkan", "Kontinent", "Nationalpark", "Region"] },
  { id: "recht", name: "Politik & Recht", icon: "⚖️", hinweis: H_RECHT, themen: ["Grundgesetz", "Demokratie", "Europäische Union", "Verbraucherschutz", "Mietrecht", "Wahl", "Vereinte Nationen", "Arbeitsrecht", "Bundestag", "Datenschutz"] },
  { id: "psychologie", name: "Psychologie", icon: "🧠", hinweis: "Das ist Allgemeinwissen aus der Wikipedia und ersetzt keine Fachleute.", themen: ["Psychologie", "Gedächtnis", "Emotion", "Motivation", "Gewohnheit", "Lernen", "Kommunikation", "Stress", "Wahrnehmung", "Persönlichkeit"] },
  { id: "sport", name: "Sport & Fitness", icon: "🏋️", themen: ["Krafttraining", "Ausdauertraining", "Sportart", "Olympische Spiele", "Fußball", "Laufsport", "Kampfsport", "Radsport", "Schwimmen", "Wintersport"] },
  { id: "kultur", name: "Kunst & Kultur", icon: "🎭", themen: ["Malerei", "Literatur", "Architektur", "Film", "Theater", "Museum", "Bildhauerei", "Fotografie", "Roman", "Baustil"] },
  { id: "musik", name: "Musik", icon: "🎵", themen: ["Musikinstrument", "Musikgenre", "Komponist", "Oper", "Musiktheorie", "Popmusik", "Orchester", "Jazz"] },
  { id: "sprache", name: "Sprache & Bildung", icon: "🗣️", themen: ["Sprache", "Grammatik", "Schrift", "Dialekt", "Bildungssystem", "Philosophie", "Rhetorik", "Wissenschaftstheorie"] },
  { id: "alltag", name: "Haushalt & Alltag", icon: "🏠", themen: ["Haushalt", "Reinigungsmittel", "Heimwerken", "Gartenbau", "Energiesparen", "Werkzeug", "Textil", "Kochgeschirr"] },
  { id: "mobilitaet", name: "Auto & Verkehr", icon: "🚗", themen: ["Automobil", "Elektroauto", "Eisenbahn", "Luftfahrt", "Schiff", "Fahrrad", "Straßenverkehr", "Motorrad"] },
];
const BEREICH = Object.fromEntries(BEREICHE.map((b) => [b.id, b]));

// Unbrauchbar fürs Lexikon: Listen, Begriffsklärungen, Jahres-/Tagesartikel, Spezialseiten.
const UNPASSEND = /^(liste |listen |hauptseite|spezial:|datei:|wikipedia:|portal:|kategorie:|\d{1,4}$|\d{1,2}\. (januar|februar|märz|april|mai|juni|juli|august|september|oktober|november|dezember)$)|\(begriffsklärung\)|^\d{4} in /i;

const tagLokal = (d = new Date()) => d.toLocaleDateString("sv-SE"); // JJJJ-MM-TT in Mac-Zeit
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
const kurz = (s, n) => { const t = String(s || "").replace(/\s+/g, " ").trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };
const neueId = () => Math.random().toString(36).slice(2, 6);

function lade() {
  const d = store.load(DATEI, null) || {};
  return {
    aus: Array.isArray(d.aus) ? d.aus.filter((x) => BEREICH[x]) : [],
    pos: d.pos && typeof d.pos === "object" ? d.pos : {},
    tage: Array.isArray(d.tage) ? d.tage : [],
    versucht: Array.isArray(d.versucht) ? d.versucht : [],
    letzter: d.letzter || null,
  };
}
const sichere = (d) => store.save(DATEI, { ...d, tage: d.tage.slice(-120), versucht: d.versucht.slice(-30000) });

async function wissensbank() { return import("./wissensbank.js"); }

/** Gesamtzahl von Fridays Lexikon-Wissen (eingebaut + gelernt). */
async function wissenGesamt() {
  try { return (await wissensbank()).statistik().gesamt || 0; } catch { return 0; }
}

/** Tageseintrag holen oder anlegen. Das Ziel wird morgens einmal festgelegt (1 % vom Stand am Tagesanfang). */
async function heuteEintrag(d) {
  const tag = tagLokal();
  let t = d.tage.find((x) => x.tag === tag);
  if (!t) {
    const start = await wissenGesamt();
    const ziel = Math.max(20, Math.min(300, Math.ceil(start * 0.01)));
    t = { tag, start, ziel, neu: 0, bereiche: {} };
    d.tage.push(t);
  }
  return t;
}

const aktiveBereiche = (d) => BEREICHE.filter((b) => !d.aus.includes(b.id));
const zielProBereich = (t, d) => Math.max(1, Math.ceil(t.ziel / Math.max(1, aktiveBereiche(d).length)));

/** Nächste Suche für einen Bereich: Themen rotieren; abwechselnd ausgezeichnete und normale Artikel, Seite für Seite. */
function naechsteSuche(d, b) {
  const i = Number(d.pos[b.id]) || 0;
  d.pos[b.id] = i + 1;
  const thema = b.themen[i % b.themen.length];
  const stufe = Math.floor(i / b.themen.length);
  const gut = stufe % 2 === 0;
  const offset = Math.floor(stufe / 2) * 10;
  return { thema, gut, offset };
}

async function wikiSuche({ thema, gut, offset }) {
  const q = gut ? `${thema} incategory:Wikipedia:Exzellent|Wikipedia:Lesenswert` : thema;
  const s = await holeJson(`${WIKI}/w/api.php?action=query&list=search&format=json&utf8=1&srnamespace=0&srlimit=10&sroffset=${offset}&srsearch=${encodeURIComponent(q)}`, { ms: 10000 });
  return (s?.query?.search || []).map((x) => x.title).filter(Boolean);
}

async function wikiZusammenfassung(titel) {
  const s = await holeJson(`${WIKI}/api/rest_v1/page/summary/${encodeURIComponent(String(titel).replace(/ /g, "_"))}`, { ms: 10000 });
  if (!s || s.type === "disambiguation" || !s.extract) return null;
  if (/begriffsklärung/i.test(s.description || "")) return null;
  const text = kernSaetze(s.extract);
  if (text.length < 60) return null;
  return { titel: s.title || titel, text, beschreibung: kurz(s.description || "", 90), link: s.content_urls?.desktop?.page || `${WIKI}/wiki/${encodeURIComponent(String(titel).replace(/ /g, "_"))}` };
}

let laeuft = false;

/**
 * Ein Lern-Lauf: füllt die Bereiche auf, die heute am weitesten hinter ihrem Ziel sind.
 * Gibt { text, neu, heute } zurück. Wirft nur, wenn Wikipedia gar nicht erreichbar ist.
 */
export async function lernLauf({ maxNeu = PRO_LAUF } = {}) {
  if (laeuft) return { text: "Ich lerne gerade schon.", neu: 0, laeuft: true };
  laeuft = true;
  try {
    const wb = await wissensbank();
    const d = lade();
    const t = await heuteEintrag(d);
    const proBereich = zielProBereich(t, d);
    const g = gelerntLaden();
    const vorhanden = new Set(g.eintraege.map((e) => String(e.titel).toLowerCase()));
    const versucht = new Set(d.versucht.map((x) => String(x).toLowerCase()));
    const neu = [];
    let fehler = 0, anfragen = 0;
    // Bereiche, die heute noch Bedarf haben – am wenigsten gelernte zuerst
    const offen = () => aktiveBereiche(d).filter((b) => (t.bereiche[b.id] || 0) < proBereich).sort((a, b) => (t.bereiche[a.id] || 0) - (t.bereiche[b.id] || 0));
    let runde = 0;
    while (neu.length < maxNeu && offen().length && runde < 4) {
      runde++;
      for (const b of offen()) {
        if (neu.length >= maxNeu) break;
        let titel = [];
        try { titel = await wikiSuche(naechsteSuche(d, b)); anfragen++; } catch { fehler++; if (fehler >= 4 && !anfragen) throw new Error("Wikipedia ist gerade nicht erreichbar (Internet?)"); continue; }
        await warte(PAUSE_MS);
        let gefunden = 0;
        for (const ti of titel) {
          if (gefunden >= 2 || (t.bereiche[b.id] || 0) >= proBereich || neu.length >= maxNeu) break;
          const key = ti.toLowerCase();
          if (versucht.has(key) || vorhanden.has(key) || UNPASSEND.test(ti)) continue;
          versucht.add(key);
          if (wb.finde(ti)) continue; // schon im eingebauten Lexikon
          try {
            const z = await wikiZusammenfassung(ti);
            await warte(PAUSE_MS);
            if (!z || vorhanden.has(z.titel.toLowerCase())) continue;
            vorhanden.add(z.titel.toLowerCase());
            neu.push({
              id: `w${Date.now().toString(36)}${neueId()}`, titel: z.titel, text: z.text, beschreibung: z.beschreibung, link: z.link,
              quelle: "Wikipedia", lizenz: LIZENZ, herkunft: `Wissens-Wachstum · ${b.name}`, bereich: b.id,
              ...(b.hinweis ? { hinweis: b.hinweis } : {}), gelernt: new Date().toISOString(),
            });
            t.bereiche[b.id] = (t.bereiche[b.id] || 0) + 1;
            gefunden++;
          } catch { fehler++; }
        }
      }
    }
    if (!anfragen && fehler) throw new Error("Wikipedia ist gerade nicht erreichbar (Internet?)");
    t.neu += neu.length;
    d.versucht = [...versucht];
    d.letzter = { at: new Date().toISOString(), neu: neu.length };
    if (neu.length) {
      g.eintraege = [...neu, ...g.eintraege].slice(0, MAX_GELERNT);
      g.stand = new Date().toISOString();
      gelerntSpeichern(g);
      wb.laden(true);
    }
    sichere(d);
    const prozent = t.start ? (t.neu / t.start) * 100 : 0;
    const text = neu.length
      ? `${neu.length} neue Einträge gelernt (${[...new Set(neu.map((e) => BEREICH[e.bereich].name))].slice(0, 4).join(", ")}). Heute ${t.neu} von ${t.ziel} (${prozent.toLocaleString("de-DE", { maximumFractionDigits: 2 })} %).`
      : t.neu >= t.ziel ? `Tagesziel schon erreicht: ${t.neu} von ${t.ziel}.` : `Diesmal nichts Neues gefunden. Heute ${t.neu} von ${t.ziel}.`;
    return { text, neu: neu.length, heute: t.neu, ziel: t.ziel, eintraege: neu };
  } finally {
    laeuft = false;
  }
}

function serie(tage) {
  // Tage in Folge mit erreichtem Ziel (heute zählt mit, wenn schon erreicht; sonst ab gestern)
  const map = new Map(tage.map((t) => [t.tag, t]));
  let n = 0;
  const d = new Date();
  const heute = map.get(tagLokal(d));
  if (!(heute && heute.neu >= heute.ziel)) d.setDate(d.getDate() - 1);
  for (;;) {
    const t = map.get(tagLokal(d));
    if (!t || t.neu < t.ziel) break;
    n++; d.setDate(d.getDate() - 1);
  }
  return n;
}

/** Alles für das Fenster „Wissens-Wachstum“. */
export async function uebersicht() {
  const d = lade();
  const t = await heuteEintrag(d);
  sichere(d);
  const proBereich = zielProBereich(t, d);
  const g = gelerntLaden().eintraege;
  const gesamt = await wissenGesamt();
  let plan = { an: true, minuten: 60, letzte: null };
  try { const a = (await import("./herzschlag.js")).uebersicht().aufgaben.find((x) => x.id === HZ_ID); if (a) plan = { an: a.an, minuten: a.minuten, letzte: a.letzte }; } catch { /* egal */ }
  const proB = {};
  for (const e of g) if (e.bereich) (proB[e.bereich] ||= []).push(e);
  const ersterTag = d.tage[0]?.tag || t.tag;
  const startWert = d.tage[0]?.start || t.start;
  return {
    an: plan.an, minuten: plan.minuten, letzte: plan.letzte, laeuft, letzter: d.letzter,
    kosten: "0 € – ohne Claude, nur Wikipedia",
    gesamt, gelernt: g.length, wachstumGelernt: g.filter((e) => e.bereich).length,
    seit: ersterTag, seitStart: startWert, seitProzent: startWert ? ((gesamt - startWert) / startWert) * 100 : 0,
    heute: { ...t, prozent: t.start ? (t.neu / t.start) * 100 : 0, zielProBereich: proBereich },
    serie: serie(d.tage),
    tage: d.tage.slice(-30).map(({ tag, ziel, neu, start }) => ({ tag, ziel, neu, prozent: start ? (neu / start) * 100 : 0 })),
    bereiche: BEREICHE.map((b) => ({
      id: b.id, name: b.name, icon: b.icon, an: !d.aus.includes(b.id), hinweis: !!b.hinweis,
      heute: t.bereiche[b.id] || 0, ziel: proBereich, gesamt: (proB[b.id] || []).length,
      zuletzt: (proB[b.id] || []).slice(0, 4).map((e) => ({ titel: e.titel, beschreibung: e.beschreibung, link: e.link })),
    })),
    neueste: g.filter((e) => e.bereich).slice(0, 12).map((e) => ({ titel: e.titel, text: e.text, link: e.link, bereich: e.bereich, icon: BEREICH[e.bereich]?.icon || "🌱", gelernt: e.gelernt })),
  };
}

export async function einstellen({ an, bereich, bereichAn } = {}) {
  if (typeof an === "boolean") {
    const r = (await import("./herzschlag.js")).einstellen(HZ_ID, { an });
    if (r?.error) return r;
  }
  if (bereich) {
    if (!BEREICH[bereich]) return { error: "Diesen Bereich gibt es nicht." };
    const d = lade();
    const aus = new Set(d.aus);
    if (bereichAn === false) aus.add(bereich); else aus.delete(bereich);
    if (aus.size >= BEREICHE.length) return { error: "Mindestens ein Bereich muss an bleiben." };
    d.aus = [...aus];
    sichere(d);
  }
  return uebersicht();
}

export function wachstumRouten(app, asyncRoute) {
  app.get("/api/wachstum", asyncRoute(async (req, res) => res.json(await uebersicht())));
  app.post("/api/wachstum/lernen", asyncRoute(async (req, res) => {
    try { const r = await lernLauf(); res.json({ ok: true, ...r, eintraege: undefined }); }
    catch (err) { res.status(502).json({ error: err.message }); }
  }));
  app.post("/api/wachstum/einstellen", asyncRoute(async (req, res) => {
    const b = req.body || {};
    const r = await einstellen({ an: typeof b.an === "boolean" ? b.an : undefined, bereich: b.bereich ? String(b.bereich) : "", bereichAn: typeof b.bereichAn === "boolean" ? b.bereichAn : undefined });
    res.status(r?.error ? 400 : 200).json(r);
  }));
}

export async function wachstumStart() {
  try {
    const hz = await import("./herzschlag.js");
    hz.aufgabeRegistrieren(HZ_ID, {
      name: "Wissens-Wachstum", art: "intervall", minuten: 60, standardAn: true,
      text: "Friday lernt jeden Tag 1 % dazu – in 20 Bereichen von Gesundheit bis Technik, aus der Wikipedia mit Quelle. Kostenlos, ohne Claude.",
      lauf: async () => {
        const d = lade();
        const t = await heuteEintrag(d);
        if (t.neu >= t.ziel) { sichere(d); return { text: `Tagesziel erreicht (${t.neu}/${t.ziel}).` }; }
        const r = await lernLauf();
        return { text: kurz(r.text, 180) };
      },
    });
  } catch (err) { console.error("Wissens-Wachstum:", err.message); }
}

// ---------- Sprachbefehle (ohne Claude) ----------
const zahl = (n, d = 2) => Number(n || 0).toLocaleString("de-DE", { maximumFractionDigits: d });

function bereichAusText(t) {
  for (const b of BEREICHE) {
    const namen = [b.id, b.name.toLowerCase(), ...b.name.toLowerCase().split(/ & /)];
    if (b.id === "mobilitaet") namen.push("auto", "autos", "verkehr");
    if (b.id === "computer") namen.push("ki", "computer", "künstliche intelligenz");
    if (b.id === "finanzen") namen.push("geld", "finanzen");
    if (b.id === "ernaehrung") namen.push("ernährung", "essen");
    if (b.id === "geografie") namen.push("geografie", "geographie", "erdkunde");
    if (b.id === "recht") namen.push("politik", "recht");
    if (namen.some((n) => n && new RegExp(`(^| )${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`).test(t))) return b;
  }
  return null;
}

export function quickCommand(text) {
  const t = String(text || "").toLowerCase().replace(/[„“”"!?.,;:]/g, " ").replace(/\s+/g, " ").trim()
    .replace(/^(?:hey |hallo |ok |okay )?(?:friday|freitag)\s*/, "");
  if (!t || t.length > 90) return null;

  // „Lern jetzt“ / „Lerne was Neues“
  if (/^(?:lern|lerne)(?: jetzt| mal| sofort)?(?: weiter| (?:etwas|was) neues| dazu)?$|^erweitere dein wissen$/.test(t)) {
    if (laeuft) return { answer: "Ich lerne gerade schon. Schau ins Fenster Wissens-Wachstum.", actions: ["oeffne:wachstum-open"] };
    const heute = lade().tage.find((x) => x.tag === tagLokal());
    if (heute && heute.neu >= heute.ziel) return { answer: `Mein Tagesziel habe ich heute schon erreicht: ${heute.neu} neue Einträge, also 1 Prozent mehr Wissen. Morgen lerne ich automatisch weiter.`, actions: ["oeffne:wachstum-open"] };
    lernLauf().catch(() => {});
    return { answer: "Alles klar, ich lerne jetzt in allen Bereichen dazu. Den Fortschritt siehst du im Fenster Wissens-Wachstum.", actions: ["oeffne:wachstum-open"] };
  }

  // „Was hast du über Gesundheit gelernt?“
  const m = t.match(/^was (?:hast du|weißt du|weisst du)(?: heute| zuletzt| schon| neues| neu)* (?:über|ueber|zu|zum thema|im bereich) (.+?)(?: gelernt| dazugelernt| neues)?$/);
  if (m) {
    const b = bereichAusText(m[1].trim());
    if (b) {
      const l = gelerntLaden().eintraege.filter((e) => e.bereich === b.id);
      if (!l.length) return { answer: `Im Bereich ${b.name} habe ich noch nichts Neues gelernt. Das kommt mit dem nächsten Lern-Lauf.`, actions: ["oeffne:wachstum-open"] };
      const heute = l.filter((e) => tagLokal(new Date(e.gelernt)) === tagLokal());
      const zeig = (heute.length ? heute : l).slice(0, 4).map((e) => e.titel);
      return { answer: `${heute.length ? `Heute habe ich im Bereich ${b.name} ${heute.length === 1 ? "einen neuen Eintrag" : `${heute.length} neue Einträge`} gelernt` : `Zuletzt im Bereich ${b.name} gelernt`}: ${zeig.join(", ")}. Insgesamt ${l.length.toLocaleString("de-DE")} Einträge in diesem Bereich.${b.hinweis ? ` ${b.hinweis}` : ""}`, actions: ["oeffne:wachstum-open"] };
    }
  }

  // „Wie viel hast du heute gelernt?“ / „Lernfortschritt“ / „Wie schlau bist du geworden?“
  if (/^(?:zeig(?: mir)?|öffne|oeffne)?(?: (?:den|das|deinen|dein))? ?(?:lernfortschritt|lern fortschritt|wissens ?wachstum|wissenswachstum)(?: an)?$|^wie (?:viel|weit) hast du (?:heute )?(?:schon )?(?:gelernt|dazugelernt)$|^wie (?:schlau|klug) bist du (?:geworden|jetzt)$|^wie wächst dein wissen$|^wie viel weißt du(?: jetzt)?$/.test(t)) {
    const d = lade();
    const tag = d.tage.find((x) => x.tag === tagLokal());
    const gesamt = gelerntLaden().eintraege.filter((e) => e.bereich).length;
    const s = serie(d.tage);
    const answer = tag
      ? `Heute habe ich ${tag.neu} von ${tag.ziel} neuen Einträgen gelernt, das sind ${zahl(tag.start ? (tag.neu / tag.start) * 100 : 0)} Prozent mehr Wissen.${tag.neu >= tag.ziel ? " Tagesziel erreicht." : " Ich lerne über den Tag weiter."} Insgesamt habe ich ${gesamt.toLocaleString("de-DE")} Einträge in 20 Bereichen dazugelernt${s > 1 ? `, ${s} Tage in Folge mit erreichtem Ziel` : ""}.`
      : "Heute habe ich noch nicht angefangen. Ich lerne jede Stunde automatisch ein Stück, bis ich 1 Prozent dazugelernt habe.";
    return { answer, actions: ["oeffne:wachstum-open"] };
  }
  return null;
}
