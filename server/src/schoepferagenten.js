// Schöpfer-Agenten + Vorschlags-Zentrale (v2.4.0)
//
//  🎨 Design-Atelier     Entwirft laufend neue Farb-Designs (Farbharmonien, Kontrast nach WCAG geprüft).
//                        Vorschau per Knopf, „Übernehmen“ stellt das Design sofort ein (Einstellungen → Design → Atelier).
//  🧩 Modul-Schmiede     Entwirft neue Sprach-Module (JSON, keine Programme) aus einem Ideen-Vorrat. Jeder Entwurf läuft
//                        durch die Sandbox-Tests der Skill Factory. „Übernehmen“ schaltet ihn als Modul ein.
//  🩺 Friday-Doktor      Prüft Herzschlag-Aufgaben, Fehler im Logbuch, Daten-Dateien, Sicherung und Speicherplatz.
//                        Schlägt sichere Reparaturen vor (neu versuchen, nachstellen, Datei aus alter Fassung zurückholen).
//  💡 Spar-Berater       Findet Fragen, die oft an Claude gehen, aber immer gleich beantwortet werden, und schlägt dafür
//                        ein Modul mit fester Antwort vor (spart Guthaben).
//
// WICHTIG: Kein Agent ändert selbst Code, pusht oder schaltet etwas ein. Alles landet als Vorschlag in der
// Vorschlags-Zentrale (Werkzeug-Menü → „Vorschläge“). Erst Kevins Knopf übernimmt. Was echte Programmierarbeit
// bräuchte, wird ehrlich als Bau-Auftrag gemerkt (Ideen-Tresor + Text zum Kopieren für Claude).
// Alle vier laufen ohne Claude (0 €), über den Herzschlag, und sind einzeln abschaltbar.
import fs from "node:fs";
import { DATA_DIR } from "./config.js";
import * as store from "./store.js";
import { eintragen } from "./logbuch.js";

const NAME = "schoepfer";
const leer = () => ({ atelier: { laeufe: 0 }, schmiede: { laeufe: 0 }, doktor: { laeufe: 0 }, sparer: { laeufe: 0 }, vorschlaege: [] });
function lade() {
  const d = { ...leer(), ...store.load(NAME, {}) };
  if (!Array.isArray(d.vorschlaege)) d.vorschlaege = [];
  for (const k of ["atelier", "schmiede", "doktor", "sparer"]) d[k] = { laeufe: 0, ...(d[k] || {}) };
  return d;
}
function sichere(d) {
  // Offene Vorschläge behalten, Erledigtes nur begrenzt aufheben.
  const offen = d.vorschlaege.filter((v) => v.status === "neu");
  const rest = d.vorschlaege.filter((v) => v.status !== "neu").slice(-150);
  d.vorschlaege = [...offen.slice(-120), ...rest].sort((a, b) => String(a.at).localeCompare(String(b.at)));
  store.save(NAME, d);
}
const neueId = () => Math.random().toString(36).slice(2, 10);
const kurz = (s, n) => String(s || "").replace(/\s+/g, " ").trim().slice(0, n);
const jetzt = () => new Date().toISOString();
const zufall = (l) => l[Math.floor(Math.random() * l.length)];

export const AGENT_NAMEN = { atelier: "Design-Atelier", schmiede: "Modul-Schmiede", doktor: "Friday-Doktor", sparer: "Spar-Berater", scout: "Werkstatt-Scout", gewohnheiten: "Gewohnheiten" };

// =====================================================================================
// 🎨 Design-Atelier – Farben, Kontrast, Namen (reine Mathematik, kein Claude)
// =====================================================================================
function hslRgb(h, s, l) {
  h = ((h % 360) + 360) % 360; s /= 100; l /= 100;
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)];
}
const hex = ([r, g, b]) => `#${[r, g, b].map((x) => x.toString(16).padStart(2, "0")).join("")}`;
const vonHex = (h) => { const n = parseInt(String(h).slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
function luminanz([r, g, b]) {
  const c = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * c(r) + 0.7152 * c(g) + 0.0722 * c(b);
}
/** Kontrastverhältnis nach WCAG (1 … 21). */
export function kontrast(a, b) {
  const x = luminanz(typeof a === "string" ? vonHex(a) : a), y = luminanz(typeof b === "string" ? vonHex(b) : b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
const FARBWORT = [[12, "Rubin"], [32, "Kupfer"], [48, "Bernstein"], [64, "Gold"], [88, "Limette"], [148, "Smaragd"], [172, "Jade"], [192, "Türkis"], [212, "Arktis"], [238, "Kobalt"], [262, "Indigo"], [288, "Amethyst"], [318, "Magenta"], [342, "Orchidee"], [361, "Karmin"]];
const STIMMUNG = ["Nacht", "Sturm", "Nebel", "Puls", "Horizont", "Reaktor", "Orbit", "Frost", "Glut", "Signal", "Aurora", "Tiefsee", "Nova", "Prisma"];
export const HARMONIEN = { analog: { name: "Analog", versatz: 32 }, komplementaer: { name: "Komplementär", versatz: 180 }, triade: { name: "Triade", versatz: 120 }, split: { name: "Split-Komplementär", versatz: 150 } };
// Farbtöne der eingebauten Designs (Neon-Orange, Royal Purple, Platinum) – das Atelier soll Neues bringen.
const EINGEBAUT_HUE = [28, 275, 212];
const hueAbstand = (a, b) => { const d = Math.abs(a - b) % 360; return Math.min(d, 360 - d); };

/** Ein neues Design entwerfen. vorhandene = Farbtöne, die es schon gibt (werden gemieden). */
export function designEntwerfen({ vorhandene = [], hue = null, harmonie = null } = {}) {
  let h = hue;
  for (let i = 0; h === null && i < 40; i++) {
    const k = Math.floor(Math.random() * 360);
    if ([...EINGEBAUT_HUE, ...vorhandene].every((x) => hueAbstand(x, k) >= 16)) h = k;
  }
  if (h === null) h = Math.floor(Math.random() * 360);
  const hm = HARMONIEN[harmonie] ? harmonie : zufall(Object.keys(HARMONIEN));
  const h2 = (h + HARMONIEN[hm].versatz) % 360;
  const bgHue = hm === "analog" ? h : (h + HARMONIEN[hm].versatz / 3) % 360;
  const bg = hslRgb(bgHue, 48, 3.6);
  // Akzent so lange aufhellen, bis er auf dem Hintergrund gut lesbar ist (WCAG AA ≥ 4,5).
  let l = 58, akzent = hslRgb(h, 92, l);
  while (kontrast(akzent, bg) < 4.5 && l < 80) { l += 2; akzent = hslRgb(h, 92, l); }
  let l2 = 60, akzent2 = hslRgb(h2, 88, l2);
  while (kontrast(akzent2, bg) < 4.5 && l2 < 80) { l2 += 2; akzent2 = hslRgb(h2, 88, l2); }
  const text = hslRgb(h, 70, 95);
  let lm = 68, muted = hslRgb(h, 24, lm);
  while (kontrast(muted, bg) < 4.5 && lm < 85) { lm += 2; muted = hslRgb(h, 24, lm); }
  const farbwort = FARBWORT.find(([g]) => h < g)[1];
  const name = `${farbwort}-${zufall(STIMMUNG)}`;
  const k = { text: Math.round(kontrast(text, bg) * 10) / 10, akzent: Math.round(kontrast(akzent, bg) * 10) / 10, muted: Math.round(kontrast(muted, bg) * 10) / 10 };
  return {
    name, hue: h, harmonie: hm,
    akzent: hex(akzent), akzent2: hex(akzent2), bg: hex(bg),
    glas: hslRgb(bgHue, 55, 9), tief: hslRgb(bgHue, 60, 4),
    text: hex(text), muted: hex(muted),
    kontrast: k, lesbar: k.text >= 7 && k.akzent >= 4.5 && k.muted >= 4.5,
  };
}

export async function atelierLauf({ anzahl = 3 } = {}) {
  const d = lade();
  const offen = d.vorschlaege.filter((v) => v.agent === "atelier" && v.status !== "verworfen");
  const vorhandene = offen.map((v) => v.daten?.hue).filter((x) => Number.isFinite(x));
  const neu = [];
  for (let i = 0; i < anzahl; i++) {
    const ds = designEntwerfen({ vorhandene: [...vorhandene, ...neu.map((x) => x.daten.hue)] });
    if (!ds.lesbar) continue;
    neu.push({
      id: neueId(), agent: "atelier", art: "design", status: "neu", at: jetzt(),
      titel: `Design „${ds.name}“`,
      text: `Farbharmonie: ${HARMONIEN[ds.harmonie].name}. Kontrast Text ${String(ds.kontrast.text).replace(".", ",")}:1, Akzent ${String(ds.kontrast.akzent).replace(".", ",")}:1 (gut lesbar).`,
      uebernehmen: { art: "design", knopf: "Design übernehmen" },
      daten: ds,
    });
  }
  // Nicht endlos sammeln: höchstens 12 offene Designs, die ältesten fallen raus.
  d.vorschlaege.push(...neu);
  const offeneDesigns = d.vorschlaege.filter((v) => v.agent === "atelier" && v.status === "neu");
  for (const alt of offeneDesigns.slice(0, Math.max(0, offeneDesigns.length - 12))) alt.status = "abgelaufen";
  d.atelier.laeufe++; d.atelier.letzter = jetzt();
  sichere(d);
  return { titel: `${neu.length} ${neu.length === 1 ? "neues Design" : "neue Designs"}`, text: neu.length ? `Das Design-Atelier hat ${neu.length === 1 ? "ein neues Design" : `${neu.length} neue Designs`} entworfen: ${neu.map((x) => x.daten.name).join(", ")}. Du findest sie unter Vorschläge.` : "Diesmal war kein Entwurf gut genug lesbar.", punkte: neu.map((x) => `${x.daten.name}: Akzent ${x.daten.akzent}, ${HARMONIEN[x.daten.harmonie].name}`), quelle: "Design-Atelier (Farbharmonien, WCAG-Kontrast)" };
}

// =====================================================================================
// 🧩 Modul-Schmiede – Modul-Entwürfe aus einem Ideen-Vorrat, getestet in der Skill-Factory-Sandbox
// =====================================================================================
// Vorlagen wie in entwicklung.js: antwort (feste Antwort), zufall (eine von mehreren, mit | getrennt), platzhalter (* → {1}).
// Nur Recht „befehle“ – kein Claude, keine Mitteilungen.
export const MODUL_IDEEN = [
  { id: "zungenbrecher", vorlage: "zufall", name: "Zungenbrecher", beschreibung: "Friday sagt einen Zungenbrecher.", saetze: "sag einen zungenbrecher, zungenbrecher, gib mir einen zungenbrecher", antwort: "Fischers Fritz fischt frische Fische, frische Fische fischt Fischers Fritz.|Blaukraut bleibt Blaukraut und Brautkleid bleibt Brautkleid.|Zwischen zwei Zwetschgenzweigen sitzen zwei zwitschernde Schwalben.|Der Cottbuser Postkutscher putzt den Cottbuser Postkutschkasten.", beispiele: "sag einen zungenbrecher" },
  { id: "orakel", vorlage: "zufall", name: "Ja-Nein-Orakel", beschreibung: "Für schnelle Entscheidungen: Friday sagt ja oder nein.", saetze: "ja oder nein, orakel, frag das orakel", antwort: "Ja.|Nein.|Auf jeden Fall.|Lieber nicht.|Frag mich morgen nochmal.|Die Zeichen stehen gut.", beispiele: "ja oder nein" },
  { id: "kompliment", vorlage: "zufall", name: "Kompliment", beschreibung: "Friday macht dir ein Kompliment.", saetze: "mach mir ein kompliment, sag was nettes, lob mich", antwort: "Du hast heute schon mehr geschafft, als du denkst, {name}.|Mit dir zu arbeiten macht Spaß, {name}.|Deine Ideen bringen mich jeden Tag weiter.|Du bleibst dran, auch wenn es schwer wird. Respekt.", beispiele: "mach mir ein kompliment" },
  { id: "schnick-schnack", vorlage: "zufall", name: "Schere, Stein, Papier", beschreibung: "Spiel Schere, Stein, Papier gegen Friday.", saetze: "schere stein papier, spiel schere stein papier, schnick schnack schnuck", antwort: "Schere!|Stein!|Papier!", beispiele: "schere stein papier" },
  { id: "glueckskeks", vorlage: "zufall", name: "Glückskeks", beschreibung: "Ein Spruch wie aus dem Glückskeks.", saetze: "glückskeks, gib mir einen glückskeks, mein glückskeks", antwort: "Eine kleine Tat heute ist mehr wert als ein großer Plan für morgen.|Wer neugierig bleibt, wird nie alt.|Dein nächster Versuch ist der, der klappt.|Glück ist, wenn Vorbereitung auf Gelegenheit trifft.", beispiele: "gib mir einen glückskeks" },
  { id: "sportuebung", vorlage: "zufall", name: "Sport-Übung", beschreibung: "Eine kurze Übung für zwischendurch.", saetze: "gib mir eine übung, sportübung, kurze sportübung", antwort: "20 Kniebeugen. Los geht's!|30 Sekunden Unterarmstütz.|15 Liegestütze – auf den Knien zählt auch.|Eine Minute Hampelmann.|20 Ausfallschritte, abwechselnd links und rechts.", beispiele: "gib mir eine übung" },
  { id: "raetsel", vorlage: "zufall", name: "Rätsel", beschreibung: "Ein kurzes Rätsel mit Auflösung.", saetze: "erzähl mir ein rätsel, gib mir ein rätsel, rätsel", antwort: "Was hat Zähne, kann aber nicht beißen? … Ein Kamm.|Was wird nasser, je mehr es trocknet? … Ein Handtuch.|Was gehört dir, wird aber von anderen öfter benutzt? … Dein Name.|Was hat Hände, aber kann nicht klatschen? … Eine Uhr.", beispiele: "gib mir ein rätsel" },
  { id: "wahrheit-pflicht", vorlage: "zufall", name: "Wahrheit oder Pflicht", beschreibung: "Fragen und Aufgaben für Spieleabende.", saetze: "wahrheit oder pflicht, spiel wahrheit oder pflicht", antwort: "Wahrheit: Was war dein peinlichster Moment?|Pflicht: Sing den Refrain deines Lieblingslieds.|Wahrheit: Welche App öffnest du am häufigsten?|Pflicht: Mach zehn Sekunden lang ein Roboter-Gesicht.", beispiele: "wahrheit oder pflicht" },
  { id: "gespraechsfrage", vorlage: "zufall", name: "Gesprächs-Frage", beschreibung: "Eine gute Frage für Gespräche am Tisch.", saetze: "gib mir eine gesprächsfrage, gesprächsfrage, frage für den abend", antwort: "Was war dein schönster Urlaub und warum?|Wenn du ein Jahr frei hättest, was würdest du tun?|Welches Essen erinnert dich an deine Kindheit?|Was hast du zuletzt zum ersten Mal gemacht?", beispiele: "gib mir eine gesprächsfrage" },
  { id: "motto", vorlage: "zufall", name: "Motto der Woche", beschreibung: "Ein Motto für die Woche.", saetze: "motto der woche, gib mir ein motto, wochenmotto", antwort: "Erst machen, dann perfekt machen.|Weniger, aber besser.|Jeden Tag ein Prozent besser.|Fokus schlägt Fleiß.", beispiele: "motto der woche" },
  { id: "dankbarkeit", vorlage: "zufall", name: "Dankbarkeits-Frage", beschreibung: "Eine kurze Frage zum Innehalten am Abend.", saetze: "dankbarkeitsfrage, wofür bin ich dankbar, dankbarkeit", antwort: "Was hat dich heute zum Lächeln gebracht?|Wer hat dir diese Woche geholfen?|Was ist dir heute gut gelungen?|Worauf freust du dich morgen?", beispiele: "dankbarkeitsfrage" },
  { id: "zufallsfarbe", vorlage: "zufall", name: "Zufallsfarbe", beschreibung: "Friday nennt eine Farbe – z. B. für Deko oder Outfit.", saetze: "nenn mir eine farbe, zufallsfarbe, welche farbe heute", antwort: "Mitternachtsblau.|Smaragdgrün.|Bernstein-Orange.|Royal-Violett.|Silbergrau.|Korallenrot.", beispiele: "nenn mir eine farbe" },
  { id: "entscheider", vorlage: "platzhalter", name: "Entscheider", beschreibung: "„Entscheide zwischen Pizza und Pasta“ – Friday wählt.", saetze: "entscheide zwischen * und *", antwort: "Ich nehme {1}. Und falls es sich falsch anfühlt: dann {2}.", beispiele: "entscheide zwischen pizza und pasta" },
  { id: "wer-zahlt", vorlage: "zufall", name: "Wer zahlt?", beschreibung: "Spaß-Entscheidung, wer heute bezahlt.", saetze: "wer zahlt heute, wer bezahlt", antwort: "Heute zahlt die Person links von dir.|Wer zuletzt gelacht hat.|Der mit dem kleinsten Kaffee.|Diesmal teilt ihr fair.", beispiele: "wer zahlt heute" },
  { id: "abendfrage", vorlage: "antwort", name: "Tagesrückblick", beschreibung: "Drei Fragen für den Tagesrückblick.", saetze: "tagesrückblick, wie war mein tag", antwort: "Drei kurze Fragen: Was lief heute gut? Was nimmst du mit? Und was machst du morgen anders?", beispiele: "tagesrückblick" },
  { id: "fokus", vorlage: "antwort", name: "Fokus-Start", beschreibung: "Kurze Anleitung, um konzentriert loszulegen.", saetze: "fokus start, hilf mir mich zu konzentrieren", antwort: "Handy weg, ein Fenster offen, ein Ziel für die nächsten 25 Minuten. Sag mir danach, ob du es geschafft hast.", beispiele: "hilf mir mich zu konzentrieren" },
];

async function belegteSaetze() {
  const belegt = new Set();
  const norm = (s) => String(s || "").toLowerCase().replace(/[.!?,;:]/g, " ").replace(/\s+/g, " ").trim();
  try {
    const M = await import("./modulsystem.js");
    for (const m of [...M.installierte(), ...M.katalog()]) for (const b of m.befehle || []) for (const s of b.saetze || []) belegt.add(norm(s));
  } catch { /* egal */ }
  return { belegt, norm };
}

export async function schmiedeLauf({ anzahl = 2 } = {}) {
  const E = await import("./entwicklung.js");
  const d = lade();
  const schon = new Set(d.vorschlaege.filter((v) => v.agent === "schmiede").map((v) => v.daten?.idee));
  const { belegt, norm } = await belegteSaetze();
  const frei = MODUL_IDEEN.filter((i) => !schon.has(i.id) && !i.saetze.split(",").some((s) => belegt.has(norm(s))));
  const neu = [];
  for (const idee of frei.sort(() => Math.random() - 0.5).slice(0, anzahl)) {
    const r = await E.entwerfen({ vorlage: idee.vorlage, felder: { id: `ms-${idee.id}`, name: idee.name, beschreibung: idee.beschreibung, saetze: idee.saetze, antwort: idee.antwort, beispiele: idee.beispiele } });
    if (r.error || !r.entwurf) continue;
    const e = r.entwurf;
    const tests = e.test?.tests || [];
    neu.push({
      id: neueId(), agent: "schmiede", art: "modul", status: e.test?.ok ? "neu" : "durchgefallen", at: jetzt(),
      titel: `Modul „${idee.name}“`,
      text: `${idee.beschreibung} Sag: „${idee.saetze.split(",")[0].trim()}“. Sandbox-Test: ${tests.filter((t) => t.ok).length}/${tests.length} bestanden.`,
      uebernehmen: { art: "modul", knopf: "Modul einschalten" },
      daten: { idee: idee.id, entwurfId: e.id, satz: idee.saetze.split(",")[0].trim(), beispiel: idee.beispiele, probe: tests.find((t) => t.name.startsWith("Beispiel"))?.text || "", tests: tests.map((t) => ({ name: t.name, ok: t.ok })) },
    });
  }
  d.vorschlaege.push(...neu);
  d.schmiede.laeufe++; d.schmiede.letzter = jetzt();
  sichere(d);
  const gut = neu.filter((x) => x.status === "neu");
  return { titel: `${gut.length} ${gut.length === 1 ? "neuer Modul-Entwurf" : "neue Modul-Entwürfe"}`, text: gut.length ? `Die Modul-Schmiede hat ${gut.length === 1 ? "einen neuen Modul-Entwurf" : `${gut.length} neue Modul-Entwürfe`} gebaut und getestet: ${gut.map((x) => x.titel.replace(/^Modul /, "")).join(", ")}. Einschalten kannst du sie unter Vorschläge.` : frei.length ? "Diesmal hat kein Entwurf alle Tests bestanden." : "Alle Modul-Ideen aus dem Vorrat sind schon entworfen. Neue kommen mit dem nächsten Update.", punkte: neu.map((x) => `${x.titel}: ${x.status === "neu" ? "alle Tests grün" : "Test nicht bestanden"}`), quelle: "Modul-Schmiede (Skill-Factory-Sandbox)" };
}

// =====================================================================================
// 🩺 Friday-Doktor – Gesundheits-Check mit sicheren Reparatur-Vorschlägen
// =====================================================================================
export async function doktorLauf() {
  const befunde = [];
  const add = (b) => befunde.push(b);
  // 1) Herzschlag-Aufgaben, deren letzter Lauf fehlschlug
  try {
    const hz = (await import("./herzschlag.js")).uebersicht();
    for (const a of hz.aufgaben) {
      if (!a.an || !a.letzte || a.letzte.ok !== false || a.laeuft) continue;
      add({ schluessel: `hz:${a.id}`, schwere: "mittel", titel: `Hintergrund-Aufgabe „${a.name}“ ist fehlgeschlagen`, text: `Letzter Lauf: ${kurz(a.letzte.text, 160) || "ohne Meldung"}.`, aktion: { art: "neu-versuchen", ziel: a.id, knopf: "Jetzt neu versuchen" } });
    }
  } catch { /* egal */ }
  // 2) Wiederkehrende Fehler im Logbuch (letzte 3 Tage, mindestens 3×)
  try {
    const E = await import("./entwicklung.js");
    for (const g of E.fehlerGruppen({ tage: 3 }).filter((x) => x.anzahl >= 3).slice(0, 5)) {
      add({ schluessel: `fehler:${g.schluessel}`, schwere: g.anzahl >= 10 ? "hoch" : "mittel", titel: `${g.anzahl}× Fehler: ${kurz(g.titel, 80)}`, text: g.vorschlag?.text || "", aktion: g.nachstellbar ? { art: "nachstellen", ziel: g.schluessel, knopf: "Fehler nachstellen" } : null });
    }
    // 3) Beschädigte Daten-Dateien
    const r = await E.recoveryPruefen();
    for (const k of r.kaputt) {
      add({ schluessel: `datei:${k.datei}`, schwere: "hoch", titel: `Daten-Datei beschädigt: ${k.datei}`, text: k.letzte ? "Es gibt eine ältere, lesbare Fassung. Die kaputte Datei wird vorher aufgehoben." : "Keine ältere Fassung da – bitte eine Sicherung zurückholen (System → Sicherung).", aktion: k.letzte ? { art: "zurueckholen", ziel: k.datei, knopf: "Ältere Fassung zurückholen" } : null });
    }
    // 4) Sicherung zu alt
    const t = Date.parse(r.sicherung?.zeit || "");
    if (!r.sicherung) add({ schluessel: "sicherung:keine", schwere: "mittel", titel: "Es gibt noch keine Sicherung", text: "Friday sichert sich täglich selbst. Wenn hier nichts steht, läuft die tägliche Sicherung nicht.", aktion: null });
    else if (Number.isFinite(t) && Date.now() - t > 3 * 864e5) add({ schluessel: "sicherung:alt", schwere: "mittel", titel: "Letzte Sicherung ist älter als 3 Tage", text: `Stand: ${new Date(t).toLocaleDateString("de-DE")}. Normal ist täglich.`, aktion: null });
  } catch { /* egal */ }
  // 5) Speicherplatz
  try {
    const s = fs.statfsSync(DATA_DIR);
    const frei = (s.bavail * s.bsize) / 1e9;
    if (frei < 5) add({ schluessel: "platz", schwere: frei < 2 ? "hoch" : "mittel", titel: `Nur noch ${frei.toFixed(1).replace(".", ",")} GB frei auf dem Mac`, text: "Wenn der Platz ausgeht, können Sicherungen und Updates fehlschlagen. Alte Videos oder Downloads aufräumen hilft.", aktion: null });
  } catch { /* egal */ }

  // Befunde mit den gespeicherten Vorschlägen abgleichen
  const d = lade();
  const offen = d.vorschlaege.filter((v) => v.agent === "doktor" && v.status === "neu");
  const gesehen = new Set();
  let neuZahl = 0;
  for (const b of befunde) {
    gesehen.add(b.schluessel);
    const da = d.vorschlaege.find((v) => v.agent === "doktor" && v.daten?.schluessel === b.schluessel && (v.status === "neu" || ((v.status === "verworfen" || v.status === "erledigt") && Date.now() - Date.parse(v.erledigt || v.at) < 7 * 864e5)));
    if (da) { if (da.status === "neu") { da.titel = b.titel; da.text = b.text; da.daten = { ...da.daten, ...b, zuletzt: jetzt() }; } continue; }
    neuZahl++;
    d.vorschlaege.push({ id: neueId(), agent: "doktor", art: "befund", status: "neu", at: jetzt(), titel: b.titel, text: b.text, schwere: b.schwere,
      uebernehmen: b.aktion ? { art: "aktion", knopf: b.aktion.knopf } : { art: "info", knopf: "Gelesen, erledige ich" }, daten: { ...b, zuletzt: jetzt() } });
  }
  // Was nicht mehr auftritt, ist von selbst gesund geworden.
  let geheilt = 0;
  for (const v of offen) if (!gesehen.has(v.daten?.schluessel)) { v.status = "behoben"; v.erledigt = jetzt(); geheilt++; }
  d.doktor.laeufe++; d.doktor.letzter = jetzt(); d.doktor.befunde = befunde.length;
  sichere(d);
  return { titel: befunde.length ? `${befunde.length} ${befunde.length === 1 ? "Befund" : "Befunde"}` : "Alles gesund", text: befunde.length ? `Der Friday-Doktor hat ${befunde.length === 1 ? "einen Befund" : `${befunde.length} Befunde`}${neuZahl ? ` (${neuZahl} neu)` : ""}. ${befunde.slice(0, 2).map((b) => b.titel).join(". ")}.${geheilt ? ` ${geheilt} alte Befunde sind von selbst verschwunden.` : ""}` : `Der Friday-Doktor hat alles geprüft: Hintergrund-Aufgaben, Logbuch, Daten, Sicherung und Speicherplatz sind in Ordnung.${geheilt ? ` ${geheilt} alte Befunde sind verschwunden.` : ""}`, punkte: befunde.map((b) => b.titel), quelle: "Friday-Doktor (Herzschlag, Logbuch, Datenprüfung)" };
}

// =====================================================================================
// 💡 Spar-Berater – oft gestellte Claude-Fragen mit gleicher Antwort → Modul mit fester Antwort
// =====================================================================================
// Zeitabhängiges oder Persönliches bekommt nie eine feste Antwort.
const ZEITWORT = /\b(heute|morgen|gestern|jetzt|gerade|aktuell|neueste?n?|letzte[nrs]?|diese[nrs]? woche|wetter|uhr|spät|datum|kurs|preis|kostet|news|nachricht|meldung|termin|kalender|erinner|einkauf|liste|mail|nachrichten|wo bin|wie weit|route|verkehr|stau|spiel|tabelle|ergebnis|bitcoin|aktie|gold|bild|foto|📷)\b/i;
const normFrage = (s) => String(s || "").toLowerCase().replace(/^(hey |hallo |ok |okay )?(friday|freitag)[ ,]*/, "").replace(/[„“”"!?.,;:]/g, " ").replace(/\s+/g, " ").trim();
const woerter = (s) => new Set(normFrage(s).split(" ").filter((w) => w.length > 3));
function aehnlich(a, b) { const x = woerter(a), y = woerter(b); if (!x.size || !y.size) return a === b; let g = 0; for (const w of x) if (y.has(w)) g++; return g / Math.max(x.size, y.size) >= 0.6; }

export function sparKandidaten({ tage = 30, min = 3 } = {}) {
  const seit = new Date(Date.now() - tage * 864e5).toISOString();
  let l = [];
  try { l = store.leseArchiv().filter((e) => (e.typ || "gespraech") === "gespraech" && e.at >= seit && e.weg === "claude" && e.frage && e.antwort); } catch { return []; }
  const gruppen = new Map();
  for (const e of l) {
    const k = normFrage(e.frage);
    if (k.length < 6 || k.length > 90 || ZEITWORT.test(k)) continue;
    const g = gruppen.get(k) || { frage: k, original: e.frage, antworten: [], anzahl: 0 };
    g.anzahl++; g.antworten.push(String(e.antwort)); g.zuletzt = e.at;
    gruppen.set(k, g);
  }
  return [...gruppen.values()]
    .filter((g) => g.anzahl >= min && g.antworten.slice(-3).every((a, i, arr) => aehnlich(a, arr[arr.length - 1])))
    .sort((a, b) => b.anzahl - a.anzahl).slice(0, 8)
    .map((g) => ({ frage: g.frage, original: kurz(g.original, 120), anzahl: g.anzahl, antwort: kurz(g.antworten[g.antworten.length - 1], 500) }));
}

export async function sparerLauf() {
  const E = await import("./entwicklung.js");
  const d = lade();
  const schon = new Set(d.vorschlaege.filter((v) => v.agent === "sparer").map((v) => v.daten?.frage));
  const kandidaten = sparKandidaten().filter((k) => !schon.has(k.frage)).slice(0, 3);
  const neu = [];
  for (const k of kandidaten) {
    const r = await E.entwerfen({ vorlage: "antwort", felder: { id: `spar-${k.frage}`, name: `Feste Antwort: ${kurz(k.original, 40)}`, beschreibung: `Vom Spar-Berater: wurde ${k.anzahl}× an Claude gestellt, die Antwort war immer gleich.`, saetze: k.frage.replace(/,/g, " "), antwort: k.antwort, beispiele: k.frage } });
    if (r.error || !r.entwurf) continue;
    neu.push({ id: neueId(), agent: "sparer", art: "modul", status: r.entwurf.test?.ok ? "neu" : "durchgefallen", at: jetzt(),
      titel: `Spar-Tipp: „${kurz(k.original, 60)}“`,
      text: `${k.anzahl}× in 30 Tagen an Claude gestellt, Antwort immer gleich. Als Modul antwortet Friday sofort und kostenlos: „${kurz(k.antwort, 140)}“`,
      uebernehmen: { art: "modul", knopf: "Feste Antwort einschalten" },
      daten: { frage: k.frage, anzahl: k.anzahl, entwurfId: r.entwurf.id, antwort: k.antwort } });
  }
  d.vorschlaege.push(...neu);
  d.sparer.laeufe++; d.sparer.letzter = jetzt();
  sichere(d);
  const gut = neu.filter((x) => x.status === "neu");
  return { titel: gut.length ? `${gut.length} ${gut.length === 1 ? "Spar-Tipp" : "Spar-Tipps"}` : "Keine Spar-Tipps", text: gut.length ? `Der Spar-Berater hat ${gut.length === 1 ? "eine Frage gefunden, die oft an Claude geht und immer gleich beantwortet wird" : `${gut.length} Fragen gefunden, die oft an Claude gehen und immer gleich beantwortet werden`}. Als feste Antwort sparst du Guthaben.` : "Der Spar-Berater hat nichts gefunden, was sich als feste Antwort lohnt. Zeitabhängige Fragen (Wetter, Termine, Kurse) bleiben bei Claude.", punkte: neu.map((x) => x.titel), quelle: "Spar-Berater (Gesprächs-Archiv)" };
}

// =====================================================================================
// Vorschlags-Zentrale: alle Vorschläge an einem Ort, Übernehmen per Knopf
// =====================================================================================
async function scoutListe() {
  try {
    const W = await import("./wissensagenten.js");
    return W.scoutVorschlaege({ limit: 60 }).filter((v) => v.status !== "verworfen").map((v) => ({
      id: `scout:${v.id}`, agent: "scout", art: "werkstatt", status: v.status === "gemerkt" ? "gemerkt" : "neu", at: v.gefunden || v.at || "",
      titel: v.titel, text: `${v.text || ""}${v.lizenz ? ` · Lizenz: ${v.lizenz}` : ""}`.trim(), link: v.link, quelle: v.quelle,
      uebernehmen: { art: "auftrag", knopf: "Als Bau-Auftrag merken" }, daten: { thema: v.thema || "" },
    }));
  } catch { return []; }
}

export async function vorschlaege({ status = "offen" } = {}) {
  const d = lade();
  let gw = [];
  try { gw = (await import("./gewohnheits-vorschlaege.js")).alsAgentenVorschlaege(); } catch { /* egal */ } // v10.0.0
  const alle = [...d.vorschlaege, ...(await scoutListe()), ...gw];
  const liste = status === "alle" ? alle : status === "offen" ? alle.filter((v) => v.status === "neu") : alle.filter((v) => v.status === status);
  liste.sort((a, b) => String(b.at).localeCompare(String(a.at)));
  const zaehle = (ag) => alle.filter((v) => v.agent === ag && v.status === "neu").length;
  return {
    vorschlaege: liste.slice(0, 150),
    zahlen: { offen: alle.filter((v) => v.status === "neu").length, uebernommen: alle.filter((v) => v.status === "uebernommen" || v.status === "gemerkt").length, je: Object.fromEntries(Object.keys(AGENT_NAMEN).map((k) => [k, zaehle(k)])) },
    namen: AGENT_NAMEN,
  };
}

/** Bau-Auftrag ehrlich merken: Ideen-Tresor + fertiger Text zum Kopieren für Claude. Nichts wird automatisch gebaut. */
async function auftragMerken(v) {
  const { bauAuftrag } = await import("./friday-ausbau.js");
  const text = v.agent === "scout"
    ? [`Bitte prüfe für Fridays 3D-Werkstatt (Repo Kevin-FRIDAY/F.R.Ai.D.A.Y) diesen Fund und baue ihn ein, wenn er passt: „${v.titel}“.`, v.text, v.link ? `Quelle: ${v.link}` : "", "Nur mit freier Lizenz, im Stil der Werkstatt, per Pull Request mit Screenshots für Mac und iPhone."].filter(Boolean).join("\n")
    : bauAuftrag({ titel: v.titel, pitch: v.text });
  const I = await import("./ideenschmiede.js");
  const idee = I.speichern({ titel: kurz(v.titel, 110), text: `${text}\n\n(Vorschlag von: ${AGENT_NAMEN[v.agent] || v.agent})`, bereich: "friday" });
  return { idee, auftrag: text };
}

export async function uebernehmen(id) {
  if (String(id).startsWith("gewohnheit:")) return (await import("./gewohnheits-vorschlaege.js")).annehmen(id.slice(11));
  if (String(id).startsWith("scout:")) {
    const vid = id.slice(6);
    const v = (await scoutListe()).find((x) => x.id === id);
    if (!v) return { error: "Diesen Vorschlag gibt es nicht mehr." };
    const W = await import("./wissensagenten.js");
    const m = await auftragMerken(v);
    W.scoutMarkieren(vid, "gemerkt");
    eintragen({ bereich: "system", titel: `Vorschlag als Bau-Auftrag gemerkt: ${kurz(v.titel, 80)}`, details: "Werkstatt-Scout", quelle: "dashboard" });
    return { ok: true, art: "auftrag", text: "Als Bau-Auftrag im Ideen-Tresor gemerkt. Den Text kannst du kopieren und Claude geben – eingebaut wird es per Update.", auftrag: m.auftrag };
  }
  const d = lade();
  const v = d.vorschlaege.find((x) => x.id === id);
  if (!v) return { error: "Diesen Vorschlag gibt es nicht mehr." };
  if (v.status !== "neu") return { error: "Dieser Vorschlag ist schon erledigt." };
  let antwort;
  const u = v.uebernehmen?.art;
  if (u === "design") {
    antwort = { ok: true, art: "design", design: { id: v.id, ...v.daten }, text: `Design „${v.daten.name}“ ist jetzt aktiv. Du findest es unter Einstellungen → Design → Atelier.` };
  } else if (u === "modul") {
    const r = await (await import("./entwicklung.js")).aktivieren(v.daten.entwurfId);
    if (r.error) return { error: r.error };
    antwort = { ok: true, art: "modul", text: `Eingeschaltet. Sag jetzt „${v.daten.satz || v.daten.frage}“.` };
  } else if (u === "aktion") {
    const a = v.daten?.aktion || {};
    if (a.art === "neu-versuchen") {
      const r = await (await import("./herzschlag.js")).jetzt(a.ziel);
      if (r?.error) return { error: r.error };
      const l = r.aufgaben.find((x) => x.id === a.ziel)?.letzte;
      antwort = { ok: true, art: "aktion", text: l?.ok ? "Neu versucht – diesmal hat es geklappt." : `Neu versucht – es klappt noch nicht: ${kurz(l?.text, 140)}` , geklappt: Boolean(l?.ok) };
    } else if (a.art === "nachstellen") {
      const r = await (await import("./entwicklung.js")).nachstellen(a.ziel);
      if (r.error) return { error: r.error };
      antwort = { ok: true, art: "aktion", text: `${r.text} ${r.wieder ? r.vorschlag?.text || "" : ""}`.trim(), geklappt: !r.wieder };
    } else if (a.art === "zurueckholen") {
      const r = await (await import("./entwicklung.js")).wiederherstellen(a.ziel);
      if (r.error) return { error: r.error };
      antwort = { ok: true, art: "aktion", text: "Die ältere Fassung ist zurück. Die kaputte Datei wurde vorher aufgehoben.", geklappt: true };
    } else return { error: "Für diesen Befund gibt es keine sichere Reparatur." };
    if (!antwort.geklappt) { v.daten.versuche = (v.daten.versuche || 0) + 1; sichere(d); return antwort; }
  } else if (u === "info") {
    v.status = "erledigt"; v.erledigt = jetzt(); sichere(d);
    return { ok: true, art: "info", text: "Alles klar, ich blende den Hinweis aus. Taucht das Problem wieder auf, meldet sich der Doktor erneut." };
  } else {
    const m = await auftragMerken(v);
    antwort = { ok: true, art: "auftrag", text: "Als Bau-Auftrag im Ideen-Tresor gemerkt. Das braucht Programmierarbeit – den Text kannst du kopieren und Claude geben.", auftrag: m.auftrag };
  }
  v.status = "uebernommen"; v.erledigt = jetzt();
  // Ein neu übernommenes Design ersetzt das vorige Atelier-Design.
  if (u === "design") for (const x of d.vorschlaege) if (x !== v && x.agent === "atelier" && x.aktiv) x.aktiv = false;
  if (u === "design") v.aktiv = true;
  sichere(d);
  eintragen({ bereich: "system", titel: `Vorschlag übernommen: ${kurz(v.titel, 80)}`, details: AGENT_NAMEN[v.agent], quelle: "dashboard" });
  return antwort;
}

export async function verwerfen(id) {
  if (String(id).startsWith("gewohnheit:")) return (await import("./gewohnheits-vorschlaege.js")).ablehnen(id.slice(11));
  if (String(id).startsWith("scout:")) {
    const r = (await import("./wissensagenten.js")).scoutMarkieren(id.slice(6), "verworfen");
    return r.error ? r : { ok: true };
  }
  const d = lade();
  const v = d.vorschlaege.find((x) => x.id === id);
  if (!v) return { error: "Diesen Vorschlag gibt es nicht mehr." };
  v.status = "verworfen"; v.erledigt = jetzt();
  if (v.daten?.entwurfId) { try { (await import("./entwicklung.js")).entwurfWeg(v.daten.entwurfId); } catch { /* egal */ } }
  sichere(d);
  return { ok: true };
}

// =====================================================================================
// Zeitplan (Herzschlag), Übersicht, Routen
// =====================================================================================
export const PLAN = {
  atelier: { hz: "design-atelier", name: "Design-Atelier", text: "Entwirft neue Farb-Designs (Farbharmonie + Kontrast-Prüfung). Nur Vorschläge – übernommen wird per Knopf. Ohne Claude, 0 €.", minuten: 1440, lauf: atelierLauf },
  schmiede: { hz: "modul-schmiede", name: "Modul-Schmiede", text: "Baut neue Sprach-Module als Entwurf und testet sie in der Sandbox. Eingeschaltet wird nur per Knopf. Ohne Claude, 0 €.", minuten: 1440, lauf: schmiedeLauf },
  doktor: { hz: "friday-doktor", name: "Friday-Doktor", text: "Prüft Hintergrund-Aufgaben, Fehler, Daten, Sicherung und Speicherplatz und schlägt sichere Reparaturen vor. Ohne Claude, 0 €.", minuten: 360, lauf: doktorLauf },
  sparer: { hz: "spar-berater", name: "Spar-Berater", text: "Sucht Fragen, die oft an Claude gehen und immer gleich beantwortet werden, und schlägt feste Antworten vor (spart Guthaben). Ohne Claude, 0 €.", minuten: 1440, lauf: sparerLauf },
};
export const INTERVALLE = [60, 120, 240, 360, 720, 1440];

export async function uebersicht() {
  const d = lade();
  let hz = [];
  try { hz = (await import("./herzschlag.js")).uebersicht().aufgaben; } catch { /* egal */ }
  const plan = (id) => { const a = hz.find((x) => x.id === PLAN[id].hz); return a ? { an: a.an, minuten: a.minuten, letzte: a.letzte, laeuft: a.laeuft } : { an: false, minuten: PLAN[id].minuten, letzte: null }; };
  const offen = (ag) => d.vorschlaege.filter((v) => v.agent === ag && v.status === "neu");
  const out = { kosten: "0 € – ohne Claude", intervalle: INTERVALLE };
  for (const id of Object.keys(PLAN)) out[id] = { ...plan(id), name: PLAN[id].name, laeufe: d[id].laeufe, letzter: d[id].letzter || null, offen: offen(id).length, vorschlaege: offen(id).slice(-8).reverse() };
  return out;
}

export async function einstellen(id, { an, minuten } = {}) {
  if (!PLAN[id]) return { error: "Diesen Agenten gibt es nicht." };
  const r = (await import("./herzschlag.js")).einstellen(PLAN[id].hz, { an, minuten: minuten !== undefined ? Number(minuten) : undefined });
  if (r?.error) return r;
  return uebersicht();
}

export function schoepferRouten(app, asyncRoute) {
  app.get("/api/schoepfer", asyncRoute(async (req, res) => res.json(await uebersicht())));
  app.post("/api/schoepfer/:id/einstellen", asyncRoute(async (req, res) => {
    const b = req.body || {};
    const r = await einstellen(String(req.params.id), { an: typeof b.an === "boolean" ? b.an : undefined, minuten: b.minuten });
    res.status(r?.error ? 400 : 200).json(r);
  }));
  app.get("/api/vorschlaege", asyncRoute(async (req, res) => res.json(await vorschlaege({ status: String(req.query.status || "offen") }))));
  app.post("/api/vorschlaege/:id/uebernehmen", asyncRoute(async (req, res) => { const r = await uebernehmen(String(req.params.id)); res.status(r.error ? 400 : 200).json(r); }));
  app.post("/api/vorschlaege/:id/verwerfen", asyncRoute(async (req, res) => { const r = await verwerfen(String(req.params.id)); res.status(r.error ? 400 : 200).json(r); }));
}

/** Beim Start: alle vier beim Herzschlag anmelden. Sie laufen als echter Agenten-Einsatz (Büro, Logbuch, Kontrolle). */
export async function schoepferStart() {
  try {
    const hz = await import("./herzschlag.js");
    const { einsetzen } = await import("./agenten-einsatz.js");
    for (const [id, p] of Object.entries(PLAN)) {
      hz.aufgabeRegistrieren(p.hz, { name: p.name, text: p.text, art: "intervall", minuten: p.minuten, standardAn: true, lauf: async () => {
        const b = await einsetzen(id, "", { name: p.name, kanal: "herzschlag" });
        if (!b.ok) throw new Error(b.text);
        return { text: kurz(b.text, 180) };
      } });
    }
  } catch (err) { console.error("Schöpfer-Agenten:", err.message); }
}

// ---------- Sprachbefehle (ohne Claude) ----------
// „Welche Vorschläge haben die Agenten?“ · „Zeig mir die Vorschläge“ · „Hat das Design-Atelier was Neues?“
export async function quickCommand(text) {
  const t = String(text || "").toLowerCase().replace(/[„“”"!?.,;:-]/g, " ").replace(/\s+/g, " ").trim()
    .replace(/^(?:hey |hallo |ok |okay )?(?:friday|freitag)\s*/, "");
  if (!t || t.length > 80) return null;
  if (/^(?:zeig mir |öffne |zeig )?(?:die |alle )?(?:agenten ?)?vorschläge(?: der agenten)?$|^(?:welche|was für) vorschläge (?:haben|hat) (?:die |deine )?agenten$|^(?:gibt es |hast du )?neue vorschläge$/.test(t)) {
    const v = await vorschlaege();
    const z = v.zahlen;
    if (!z.offen) return { answer: "Gerade gibt es keine offenen Vorschläge. Die Agenten arbeiten im Hintergrund weiter.", actions: ["vorschlaege"] };
    const VON = { atelier: "vom Design-Atelier", schmiede: "von der Modul-Schmiede", doktor: "vom Friday-Doktor", sparer: "vom Spar-Berater", scout: "vom Werkstatt-Scout" };
    const teile = Object.entries(z.je).filter(([, n]) => n).map(([k, n]) => `${n} ${VON[k] || k}`);
    return { answer: `Es gibt ${z.offen} offene Vorschläge: ${teile.join(", ")}. Ich öffne die Vorschläge.`, actions: ["vorschlaege"] };
  }
  if (/^(?:hat (?:das )?design ?atelier|gibt es) (?:was |etwas )?neue[sn]? (?:designs?)?$|^(?:zeig mir )?(?:die )?neuen designs$/.test(t)) {
    const v = (await vorschlaege()).vorschlaege.filter((x) => x.agent === "atelier");
    return { answer: v.length ? `Das Design-Atelier hat ${v.length} neue Designs: ${v.slice(0, 3).map((x) => x.daten.name).join(", ")}. Ich zeige sie dir.` : "Das Design-Atelier hat gerade keine neuen Designs. Es entwirft einmal am Tag neue.", actions: ["vorschlaege:atelier"] };
  }
  return null;
}
