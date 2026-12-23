// Nacht-Check mit Morgenbericht (v10.0.0, Erweiterungspaket Punkt 3 und 4).
// Baut auf dem auf, was nachts schon läuft (nichts doppelt):
//   03:45 Funktionsprüfung (funktionstest.js) · 04:40 Speicher-Pflege (speicher.js) · Update mit Gesundheits-Check
//   und automatischem Zurückspringen (update.sh → data/update-rollback.json)
// Neu um 05:15:
//   • Was bei der Funktionsprüfung gescheitert ist, prüft Friday ein zweites Mal. Klappt es dann, war es nur eine
//     kurze Störung (z. B. Netz weg) und gilt als "wieder in Ordnung".
//   • System-Arzt untersucht Friday (Befund), Speicherplatz wird geprüft (Warnung unter 10 GB, ernst unter 5 GB).
//   • Ein Update, das in der Nacht zurückgerollt wurde, kommt mit in den Bericht.
// Um 07:00 kommt der Morgenbericht aufs Handy – aber nur, wenn es etwas zu sagen gibt (repariert, Problem, Speicher).
// "Friday, was hast du heute Nacht gemacht?" liest ihn jederzeit vor. Ohne Claude, ohne Kosten.
import fs from "node:fs";
import path from "node:path";
import * as store from "./store.js";
import { DATA_DIR } from "./config.js";
import { eintragen } from "./logbuch.js";
import { lesbar } from "./speicher.js";
import { sauber, tagStr } from "./wunsch-hilfe.js";

const NAME = "nachtcheck";
const GB = 1024 ** 3;
export const WARN_GB = 10;
export const ERNST_GB = 5;
const lade = () => ({ berichte: [], gemeldet: "", ...store.load(NAME, {}) });

/** Speicherplatz bewerten (reine Funktion, für Tests). */
export function speicherStufe(freiBytes) {
  if (freiBytes == null || !Number.isFinite(freiBytes)) return null;
  if (freiBytes < ERNST_GB * GB) return { stufe: "ernst", text: `Achtung: Auf dem Mac sind nur noch ${lesbar(freiBytes)} frei. Bitte bald Platz schaffen, sonst können Sicherungen und Updates scheitern.` };
  if (freiBytes < WARN_GB * GB) return { stufe: "warnung", text: `Der Speicher wird knapp: noch ${lesbar(freiBytes)} frei.` };
  return { stufe: "gut", text: `${lesbar(freiBytes)} frei.` };
}

/** Rollback der letzten 24 Stunden? (update.sh schreibt data/update-rollback.json) */
export function rollbackLesen(jetzt = Date.now(), dir = DATA_DIR) {
  try {
    const r = JSON.parse(fs.readFileSync(path.join(dir, "update-rollback.json"), "utf8"));
    if (!r?.zeit || jetzt - Date.parse(r.zeit) > 24 * 3600 * 1000) return null;
    return r;
  } catch { return null; }
}

/** Den Bericht als gesprochenen Text bauen (reine Funktion, für Tests). */
export function berichtText(b) {
  const s = [];
  if (b.repariert.length) s.push(`Heute Nacht war ${b.repariert.length === 1 ? `${b.repariert[0]} kurz gestört` : `bei ${b.repariert.join(", ")} kurz etwas gestört`}, beim zweiten Versuch lief wieder alles.`);
  if (b.aufgeraeumt) s.push(`Aufgeräumt: ${b.aufgeraeumt}.`);
  if (b.rollback) s.push(`Das Update auf Version ${b.rollback.ziel} hat nicht sauber gestartet, darum bin ich automatisch auf ${b.rollback.von} zurück. Es läuft alles mit der alten Version.`);
  if (b.probleme.length) s.push(`Noch nicht in Ordnung: ${b.probleme.slice(0, 3).join(" ")}`);
  if (b.speicher && b.speicher.stufe !== "gut") s.push(b.speicher.text);
  if (!s.length) s.push(`Ruhige Nacht. ${b.tests ? `${b.tests.bestanden} Prüfungen bestanden, ` : ""}alles in Ordnung${b.speicher ? `, ${b.speicher.text}` : "."}`);
  return s.join(" ").replace(/\.\./g, ".");
}

/** Gibt es etwas, das Boss morgens wissen sollte? */
export const istWichtig = (b) => Boolean(b.repariert.length || b.probleme.length || b.rollback || (b.speicher && b.speicher.stufe !== "gut"));

/** Der eigentliche Nacht-Check. */
export async function pruefen({ wie = "automatisch" } = {}) {
  const b = { zeit: new Date().toISOString(), tag: tagStr(), wie, repariert: [], probleme: [], aufgeraeumt: "", rollback: null, speicher: null, tests: null, note: null };
  // 1) Zweiter Versuch für gescheiterte Funktionsprüfungen
  try {
    const FT = await import("./funktionstest.js");
    const l = FT.stand().letzte;
    const frisch = l && Date.now() - Date.parse(l.zeit) < 12 * 3600 * 1000;
    const gescheitert = frisch ? l.ergebnisse.filter((e) => e.status === "fehler") : [];
    if (gescheitert.length) {
      const neu = await FT.pruefen({ wie: "Nacht-Check (zweiter Versuch)", nur: gescheitert.map((e) => e.id) });
      for (const e of neu.ergebnisse || []) {
        if (e.status === "bestanden") b.repariert.push(e.name);
        else if (e.status === "fehler") b.probleme.push(`${e.name}: ${String(e.text || "").slice(0, 120)}.`);
      }
    }
    const jetzt = FT.stand().letzte;
    if (jetzt) b.tests = { bestanden: jetzt.bestanden, fehler: jetzt.fehler };
  } catch (err) { b.probleme.push(`Funktionsprüfung nicht möglich: ${err.message}.`); }
  // 2) Speicher-Pflege von heute Nacht (läuft um 04:40 über den Herzschlag)
  try {
    const HZ = await import("./herzschlag.js");
    const sp = HZ.uebersicht().aufgaben.find((a) => a.id === "speicher-pflege")?.letzte;
    if (sp?.ok && Date.now() - Date.parse(sp.zeit) < 12 * 3600 * 1000 && sp.text && sp.text !== "Nichts zu tun") b.aufgeraeumt = sp.text;
  } catch { /* egal */ }
  // 3) Speicherplatz
  try {
    const st = fs.statfsSync(process.env.HOME || "/");
    b.speicher = speicherStufe(st.bavail * st.bsize);
  } catch { /* egal */ }
  // 4) Zurückgerolltes Update
  b.rollback = rollbackLesen();
  // 5) System-Arzt
  try {
    const A = await import("./systemarzt.js");
    const befund = await A.untersuchen();
    b.note = befund.note;
    for (const x of befund.befunde || []) {
      if (x.stufe !== "problem") continue;
      if (/Funktionstests|Speicherplatz/.test(x.bereich || x.titel || "")) continue; // steht schon oben
      b.probleme.push(`${x.bereich || x.titel}: ${x.text}`);
    }
  } catch { /* egal */ }
  b.text = berichtText(b);
  b.wichtig = istWichtig(b);
  const d = lade();
  d.berichte = [...d.berichte.filter((x) => x.tag !== b.tag || x.wie !== wie), b].slice(-30);
  store.save(NAME, d);
  eintragen({ bereich: "system", quelle: "nachtcheck", ok: !b.probleme.length, titel: `Nacht-Check: ${b.repariert.length} wieder in Ordnung, ${b.probleme.length} Probleme`, details: b.text.slice(0, 800) });
  return b;
}

export const letzter = () => lade().berichte.at(-1) || null;
export const verlauf = () => lade().berichte.slice().reverse();

/** Morgenbericht senden (nur wenn wichtig, einmal pro Tag). */
export async function morgens(melde) {
  const b = letzter();
  if (!b || b.tag !== tagStr()) return { text: "Kein Bericht von heute Nacht." };
  const d = lade();
  if (d.gemeldet === b.tag) return { text: "Schon gemeldet." };
  d.gemeldet = b.tag;
  store.save(NAME, d);
  if (!b.wichtig) return { text: "Ruhige Nacht – keine Mitteilung." };
  await melde("🌅 Nacht-Check", b.text);
  return { text: "Morgenbericht verschickt." };
}

const FRAGE = /^(?:was (?:hast|hattest) du (?:heute |letzte |diese )?nacht (?:gemacht|repariert|erledigt)|was war (?:heute |letzte )?nacht(?: los)?|nacht-?(?:check|bericht)|wie war (?:die|deine) nacht|morgen-?bericht|zeig (?:mir )?den nacht-?(?:check|bericht))$/;
export function quickCommand(text) {
  const { k } = sauber(text);
  if (!FRAGE.test(k)) return null;
  const b = letzter();
  if (!b) return { answer: "Einen Nacht-Check gab es noch nicht. Ab heute prüfe ich jede Nacht um Viertel nach fünf alles durch und melde mich morgens, wenn etwas war.", actions: ["cockpit:arzt"] };
  const wann = b.tag === tagStr() ? "Heute Nacht" : "Beim letzten Nacht-Check";
  return { answer: `${wann}: ${b.text}`, actions: ["cockpit:arzt"] };
}

export function nachtRouten(app, asyncRoute) {
  app.get("/api/nachtcheck", (_req, res) => res.json({ letzter: letzter(), verlauf: verlauf().slice(0, 14) }));
  app.post("/api/nachtcheck/jetzt", asyncRoute(async (_req, res) => res.json(await pruefen({ wie: "von Hand" }))));
}

export async function nachtStart() {
  const hz = await import("./herzschlag.js");
  hz.aufgabeRegistrieren("nacht-check", {
    name: "Nacht-Check", text: "Prüft nachts Gescheitertes ein zweites Mal, schaut auf Speicher, Updates und den Befund des System-Arztes.",
    art: "taeglich", zeit: "05:15", standardAn: true,
    lauf: async () => { const b = await pruefen(); return { text: `${b.repariert.length} wieder ok, ${b.probleme.length} Probleme` }; },
  });
  hz.aufgabeRegistrieren("morgenbericht", {
    name: "Morgenbericht", text: "Schickt um 7 Uhr den Nacht-Check aufs Handy – nur wenn etwas repariert wurde, ein Problem da ist oder der Speicher knapp wird.",
    art: "taeglich", zeit: "07:00", standardAn: true,
    lauf: async () => { const { notifyAll } = await import("./notify.js"); return morgens((t, m) => notifyAll(t, m)); },
  });
}
