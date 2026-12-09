// Speicher-Pflege (v5.4.0): „Friday, wie viel Speicher brauchst du?“ und „Friday, räum auf“.
// Alles ohne Claude. Gelöscht wird nur, was Friday selbst wieder herstellen kann oder was ausdrücklich
// Abfall ist: doppelte Dateien in Sicherungen (werden zu einer Datei zusammengelegt, jede Sicherung
// bleibt vollständig), übergroße Protokolle (das Ende bleibt erhalten), liegengebliebene Zwischendateien
// und Fotos, die seit über 30 Tagen im Archiv-Papierkorb liegen.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DATA_DIR, IST_EVE } from "./config.js";
import { backupDir } from "./backup.js";
import { ARCHIV_DIR } from "./archiv.js";
import { WEB_DIR } from "./webseiten.js";
import { eveZustand, eveSchlafen } from "./eve-prozess.js";
import { eintragen } from "./logbuch.js";

const MB = 1024 ** 2;
const GB = 1024 ** 3;
const TAG = 86400000;
const LOG_DIR = path.join(os.homedir(), "Library", "Logs", "Friday");
const VIDEO_DIR = process.env.FRIDAY_VIDEO_DIR || path.join(os.homedir(), "Friday-Video");
const LOG_GRENZE = 20 * MB; // größere Protokolle werden gekürzt …
const LOG_REST = 5 * MB; // … auf ihr letztes Stück

const pause = () => new Promise((r) => setImmediate(r));

/** Größe eines Ordners in Bytes. Fest verlinkte Dateien (gleiche Datei in mehreren Sicherungen) zählen nur einmal. */
async function ordnerGroesse(dir, gesehen = new Set()) {
  let summe = 0, n = 0;
  const stapel = [dir];
  while (stapel.length) {
    const d = stapel.pop();
    let eintraege;
    try { eintraege = await fs.promises.readdir(d, { withFileTypes: true }); } catch { continue; }
    for (const e of eintraege) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { stapel.push(p); continue; }
      if (!e.isFile()) continue;
      try {
        const s = await fs.promises.stat(p);
        const key = `${s.dev}:${s.ino}`;
        if (s.nlink > 1) { if (gesehen.has(key)) continue; gesehen.add(key); }
        summe += s.blocks ? s.blocks * 512 : s.size;
      } catch { /* weg */ }
      if (++n % 500 === 0) await pause(); // Friday bleibt dabei ansprechbar
    }
  }
  return summe;
}

export const lesbar = (b) => (b >= GB ? `${(b / GB).toFixed(1).replace(".", ",")} GB` : b >= MB ? `${Math.round(b / MB)} MB` : `${Math.max(0, Math.round(b / 1024))} KB`);

/** Überblick: Arbeitsspeicher von Friday (und Eve) und wie viel Platz Fridays Ordner belegen. */
export async function speicherBericht() {
  const eve = eveZustand();
  const ordner = [
    { id: "daten", name: "Fridays Daten (Gedächtnis, Einstellungen, Archiv-Texte)", pfad: DATA_DIR },
    { id: "sicherungen", name: "Sicherungen", pfad: backupDir() },
    { id: "archiv", name: "Archiv (Fotos, Kamera-Bilder)", pfad: ARCHIV_DIR },
    { id: "video", name: "Videos", pfad: VIDEO_DIR },
    { id: "webseiten", name: "Webseiten", pfad: WEB_DIR },
    { id: "protokolle", name: "Protokolle", pfad: LOG_DIR },
  ];
  for (const o of ordner) o.bytes = fs.existsSync(o.pfad) ? await ordnerGroesse(o.pfad) : 0;
  let frei = null;
  try { const s = fs.statfsSync(os.homedir()); frei = s.bavail * s.bsize; } catch { /* egal */ }
  return {
    ram: { friday: process.memoryUsage().rss, eveLaeuft: eve.laeuft, mac: os.totalmem(), macFrei: os.freemem() },
    ordner: ordner.map(({ id, name, pfad, bytes }) => ({ id, name, pfad, bytes, text: lesbar(bytes) })),
    gesamt: ordner.reduce((s, o) => s + o.bytes, 0),
    frei,
  };
}

// ---------- Aufräumen ----------

function gleicherInhalt(a, b, groesse) {
  if (groesse === 0) return true;
  let fa, fb;
  try {
    fa = fs.openSync(a, "r"); fb = fs.openSync(b, "r");
    const ba = Buffer.allocUnsafe(Math.min(groesse, MB)), bb = Buffer.allocUnsafe(Math.min(groesse, MB));
    for (let pos = 0; pos < groesse;) {
      const na = fs.readSync(fa, ba, 0, ba.length, pos), nb = fs.readSync(fb, bb, 0, bb.length, pos);
      if (na !== nb || na === 0) return false;
      if (ba.compare(bb, 0, nb, 0, na) !== 0) return false;
      pos += na;
    }
    return true;
  } catch { return false; } finally {
    try { fa !== undefined && fs.closeSync(fa); } catch { /* egal */ }
    try { fb !== undefined && fs.closeSync(fb); } catch { /* egal */ }
  }
}

/**
 * Sicherungen platzsparend machen: Ist eine Datei in Sicherung N genau gleich wie in Sicherung N-1,
 * wird sie zu einer festen Verknüpfung (Hardlink) auf dieselbe Datei. Jede Sicherung bleibt vollständig
 * und lässt sich genauso zurückholen oder löschen – sie belegt nur keinen doppelten Platz mehr.
 */
export async function sicherungenZusammenlegen({ maxMs = 10 * 60000 } = {}) {
  const root = backupDir();
  let namen = [];
  try { namen = fs.readdirSync(root).filter((n) => /^20\d{2}-\d{2}-\d{2}_/.test(n) && fs.statSync(path.join(root, n)).isDirectory()).sort(); } catch { return { gespart: 0, dateien: 0 }; }
  const start = Date.now();
  let gespart = 0, dateien = 0, n = 0;
  for (let i = 1; i < namen.length; i++) {
    const alt = path.join(root, namen[i - 1]), neu = path.join(root, namen[i]);
    const stapel = [""];
    while (stapel.length) {
      const rel = stapel.pop();
      let eintraege;
      try { eintraege = fs.readdirSync(path.join(neu, rel), { withFileTypes: true }); } catch { continue; }
      for (const e of eintraege) {
        const r = path.join(rel, e.name);
        if (e.isDirectory()) { stapel.push(r); continue; }
        if (!e.isFile() || e.name === "info.json") continue;
        if (++n % 200 === 0) { await pause(); if (Date.now() - start > maxMs) return { gespart, dateien, abgebrochen: true }; }
        const pn = path.join(neu, r), pa = path.join(alt, r);
        let sn, sa;
        try { sn = fs.statSync(pn); sa = fs.statSync(pa); } catch { continue; }
        if (!sa.isFile() || sn.ino === sa.ino || sn.size !== sa.size || sn.size < 4096) continue;
        if (!gleicherInhalt(pn, pa, sn.size)) continue;
        const tmp = `${pn}.verlinken-${process.pid}`;
        try {
          fs.linkSync(pa, tmp);
          fs.renameSync(tmp, pn); // ersetzt die Kopie in einem Schritt
          if (sn.nlink === 1) gespart += sn.blocks ? sn.blocks * 512 : sn.size;
          dateien++;
        } catch { try { fs.rmSync(tmp, { force: true }); } catch { /* egal */ } }
      }
    }
  }
  return { gespart, dateien };
}

/** Übergroße Protokolle auf ihr letztes Stück kürzen (das Neueste bleibt lesbar). */
function protokolleKuerzen() {
  let gespart = 0, dateien = 0;
  const kandidaten = [];
  for (const dir of [LOG_DIR, DATA_DIR, path.join(DATA_DIR, "eve-daten")]) {
    try { for (const f of fs.readdirSync(dir)) if (/\.log$/i.test(f)) kandidaten.push(path.join(dir, f)); } catch { /* fehlt */ }
  }
  for (const f of kandidaten) {
    try {
      const s = fs.statSync(f);
      if (s.size <= LOG_GRENZE) continue;
      const fd = fs.openSync(f, "r");
      const buf = Buffer.alloc(LOG_REST);
      fs.readSync(fd, buf, 0, LOG_REST, s.size - LOG_REST);
      fs.closeSync(fd);
      const ab = buf.indexOf(10) + 1; // ab der nächsten ganzen Zeile
      // Gleiche Datei behalten (der laufende Server schreibt weiter hinein), nur Inhalt ersetzen.
      fs.writeFileSync(f, Buffer.concat([Buffer.from(`… (von Friday gekürzt am ${new Date().toLocaleString("de-DE")})\n`), buf.subarray(ab)]));
      gespart += s.size - LOG_REST;
      dateien++;
    } catch { /* gesperrt oder weg */ }
  }
  return { gespart, dateien };
}

/** Liegengebliebene Zwischendateien (abgebrochene Downloads/Sicherungen) älter als 1 Tag. */
function zwischendateien() {
  let gespart = 0, dateien = 0;
  const weg = (p) => { try { const s = fs.statSync(p); if (Date.now() - s.mtimeMs < TAG) return; const b = s.isDirectory() ? 0 : s.size; fs.rmSync(p, { recursive: true, force: true }); gespart += b; dateien++; } catch { /* egal */ } };
  try { for (const f of fs.readdirSync(DATA_DIR)) if (/\.tmp$|\.tmp-\d+$/.test(f)) weg(path.join(DATA_DIR, f)); } catch { /* egal */ }
  try { for (const f of fs.readdirSync(backupDir())) if (f.startsWith(".neu-")) weg(path.join(backupDir(), f)); } catch { /* egal */ }
  return { gespart, dateien };
}

/** Archiv-Papierkorb: Fotos, die seit über 30 Tagen drin liegen, endgültig löschen. */
function papierkorbLeeren(tage = 30) {
  let gespart = 0, dateien = 0;
  const korb = path.join(ARCHIV_DIR, "Papierkorb");
  try {
    for (const f of fs.readdirSync(korb)) {
      const p = path.join(korb, f);
      const s = fs.statSync(p);
      if (!s.isFile() || Date.now() - s.mtimeMs < tage * TAG) continue;
      fs.rmSync(p, { force: true }); gespart += s.size; dateien++;
    }
  } catch { /* kein Papierkorb */ }
  return { gespart, dateien };
}

let laeuft = null;
/** Alles Aufräumen. `still`: nächtlicher Lauf ohne Papierkorb (der braucht Kevins Wort). */
export function aufraeumen({ papierkorb = true, eve = true } = {}) {
  if (IST_EVE) return Promise.resolve({ gespart: 0, teile: [] });
  if (laeuft) return laeuft;
  laeuft = (async () => {
    const teile = [];
    const sich = await sicherungenZusammenlegen();
    if (sich.gespart) teile.push({ id: "sicherungen", gespart: sich.gespart, text: "doppelte Dateien in den Sicherungen zusammengelegt" });
    const log = protokolleKuerzen();
    if (log.gespart) teile.push({ id: "protokolle", gespart: log.gespart, text: `${log.dateien === 1 ? "ein übergroßes Protokoll" : `${log.dateien} übergroße Protokolle`} gekürzt` });
    const tmp = zwischendateien();
    if (tmp.dateien) teile.push({ id: "zwischen", gespart: tmp.gespart, text: `${tmp.dateien} liegengebliebene Zwischendateien entfernt` });
    if (papierkorb) {
      const pk = papierkorbLeeren();
      if (pk.dateien) teile.push({ id: "papierkorb", gespart: pk.gespart, text: `${pk.dateien} Fotos gelöscht, die seit über 30 Tagen im Papierkorb lagen` });
    }
    let eveSchlaeft = false;
    if (eve && eveZustand().laeuft) { await eveSchlafen(); eveSchlaeft = true; teile.push({ id: "eve", gespart: 0, text: "Eve schlafen gelegt, das gibt Arbeitsspeicher frei" }); }
    const gespart = teile.reduce((s, t) => s + t.gespart, 0);
    try { eintragen({ bereich: "system", quelle: "speicher", titel: `Aufgeräumt: ${lesbar(gespart)} frei`, details: teile.map((t) => t.text).join(" · ") || "Nichts zu tun" }); } catch { /* egal */ }
    return { gespart, teile, eveSchlaeft };
  })().finally(() => { laeuft = null; });
  return laeuft;
}

// ---------- Sprachbefehle ----------
const norm = (text) => String(text || "").toLowerCase().replace(/[„“”"'!?.,:;]/g, " ").replace(/\s+/g, " ").trim()
  .replace(/^(?:hey |hallo |hi |ok |okay )?(?:friday|freitag|fraiday)(?: |$)/, "").trim()
  .replace(/^(?:bitte |kannst du (?:mir )?(?:bitte |mal )?|könntest du (?:mir )?(?:bitte |mal )?|kannst du mal )/, "").trim();

const AUFRAEUMEN = /^(?:(?:räum|raeum|räume|raeume)(?: mal)?(?: bitte)? (?:dich |deinen speicher |den speicher |deine daten |bei dir )?auf|(?:speicher|platz) (?:aufräumen|aufraeumen|freimachen|frei machen|optimieren|säubern|sauber machen)|(?:mach|schaff)(?:e)?(?: mal)? (?:speicher|platz)(?: frei)?|gib (?:speicher|platz|arbeitsspeicher) frei|optimier(?:e)? (?:deinen |den |dein |deine )?(?:speicher|arbeitsspeicher)|(?:mach|werd|werde)(?: dich)? (?:schneller|leichter|flotter)|leistung (?:erhöhen|verbessern|optimieren|hochfahren))(?: bitte)?$/u;
const BERICHT = /^(?:wie ?viel (?:speicher|speicherplatz|platz|arbeitsspeicher|ram) (?:brauchst|verbrauchst|belegst|nimmst|frisst|benutzt) du(?: gerade)?|(?:dein |zeig(?:e)?(?: mir)? (?:deinen )?)?speicher ?(?:verbrauch|bericht|übersicht|stand)|wie groß bist du|wie viel platz brauchst du)(?: bitte)?$/u;

/** Gibt ein Versprechen zurück (oder null, wenn der Satz nicht passt). */
export function quickCommand(text) {
  const t = norm(text);
  if (!t) return null;
  if (AUFRAEUMEN.test(t)) {
    return aufraeumen().then((r) => {
      const was = r.teile.map((x) => x.text);
      const satz = !was.length
        ? "Alles schon ordentlich, Boss. Es gab nichts aufzuräumen."
        : `Erledigt, Boss. Ich habe ${was.length > 1 ? `${was.slice(0, -1).join(", ")} und ${was.at(-1)}` : was[0]}.${r.gespart >= MB ? ` Zusammen ${lesbar(r.gespart)} frei.` : ""}`;
      return { answer: satz, actions: [] };
    });
  }
  if (BERICHT.test(t)) {
    return speicherBericht().then((b) => {
      const groesste = b.ordner.filter((o) => o.bytes >= MB).sort((x, y) => y.bytes - x.bytes).slice(0, 3);
      const teile = [`Ich brauche gerade ${lesbar(b.ram.friday)} Arbeitsspeicher${b.ram.eveLaeuft ? ", Eve läuft zusätzlich" : ""}.`];
      teile.push(`Auf der Festplatte belege ich ${lesbar(b.gesamt)}${groesste.length ? `, am meisten ${groesste.map((o) => `${o.name.split(" (")[0]} mit ${o.text}`).join(", ")}` : ""}.`);
      if (b.frei != null) teile.push(`Frei sind noch ${lesbar(b.frei)}.`);
      teile.push("Sag „Friday, räum auf“, dann mache ich Platz.");
      return { answer: teile.join(" "), actions: [] };
    });
  }
  return null;
}

/** Nachts einmal leise aufräumen (Sicherungen zusammenlegen, Protokolle, Zwischendateien). Der Papierkorb bleibt. */
export async function speicherStart() {
  if (IST_EVE) return;
  try {
    const hz = await import("./herzschlag.js");
    hz.aufgabeRegistrieren("speicher-pflege", {
      name: "Speicher-Pflege", text: "Legt doppelte Dateien in den Sicherungen zusammen, kürzt übergroße Protokolle und entfernt liegengebliebene Zwischendateien. Löscht nichts von dir.",
      art: "taeglich", zeit: "04:40", standardAn: true,
      lauf: async () => { const r = await aufraeumen({ papierkorb: false, eve: false }); return { ok: true, text: r.teile.length ? `${lesbar(r.gespart)} frei: ${r.teile.map((x) => x.text).join(", ")}` : "Nichts zu tun" }; },
    });
  } catch { /* Herzschlag fehlt */ }
}
