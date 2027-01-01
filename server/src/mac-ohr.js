// Mac-Ohr ohne Browser (v18.3.0).
// Kevin: „Friday soll direkt über den Mac hören, auch wenn Safari zu ist.“ Bisher hörte Friday nur im Browser
// (app.js Weckwort-Ohr, whisper-ohr.js). Jetzt hört der Server selbst über das Mac-Mikrofon mit:
//   ffmpeg (avfoundation, das ffmpeg aus Fridays Profi-Werkzeugen) → 16 kHz-Ton → Sätze an der Lautstärke
//   herausschneiden (wie whisper-ohr.js) → Whisper (hoeren.js) → steht „Friday“ darin, Befehl ausführen
//   → Antwort mit der Mac-Stimme (`say`) vorlesen. Was man sehen muss, geht wie bei der Apple Watch an ein
//   offenes Friday am Mac; ist keins offen, öffnet Friday sich am Mac im Browser (uhr.weitergeben).
// Regeln (Kevin):
//  • Weckwort „Friday“ bleibt Pflicht. Nach einer Antwort zählt ein Nachsatz ohne „Friday“ nur kurz
//    (Einstellung „Nachhören“, Standard 10 s), nur mit Kevins eigener Stimme (wenn gespeichert) und
//    höchstens zweimal hintereinander (wie v18.1.1 im Dashboard).
//  • Friday redet nie von allein: Sie spricht nur als Antwort auf einen Satz mit „Friday“ (bzw. Nachsatz).
//  • Kein Doppel-Hören: Hört ein offenes Friday am Mac schon selbst zu (vorne oder Hintergrund-Ohr), meldet es
//    das alle paar Sekunden (POST /api/mac-ohr/puls) – dann ist das Mac-Ohr aus und gibt das Mikrofon frei.
//    Kam derselbe Befehl gerade über das Dashboard (z. B. iPhone daneben), führt das Mac-Ohr ihn nicht doppelt aus.
//  • Schalter: Einstellungen → Stimme & Hören → „Mac-Ohr ohne Browser“ (friday_mac_ohr, Standard an).
import fs from "node:fs";
import { spawn, execFile } from "node:child_process";
import * as hoeren from "./hoeren.js";
import { getUiSettings } from "./einstellungen.js";
import { eintragen } from "./logbuch.js";
import * as lauschmodus from "./lauschmodus.js";

export const RATE = 16000;
const BLOCK = 1365; // ~85 ms, so groß wie ein Block im Browser-Ohr (4096 bei 48 kHz)
const PULS_MS = 15000; // so lange gilt die Meldung „Dashboard hört selbst“
const ECHO_MS = 700; // nach Fridays Stimme kurz nicht auswerten
const JA_MS = 9000; // nach „Friday“ allein: nächster Satz ist der Befehl
const DOPPEL_MS = 8000;

// Profile wie dashboard/hoeren.js (Mikrofon-Empfindlichkeit friday_mikro 1–5)
const PROFILE = [null,
  { min: 0.016, faktor: 2.2, pauseMs: 1100 },
  { min: 0.012, faktor: 1.8, pauseMs: 1200 },
  { min: 0.008, faktor: 1.55, pauseMs: 1400 },
  { min: 0.005, faktor: 1.4, pauseMs: 1600 },
  { min: 0.003, faktor: 1.25, pauseMs: 1900 },
];

const ui = () => { try { return getUiSettings().werte || {}; } catch { return {}; } };
export function eingeschaltet(w = ui()) { return !["0", "aus", "false"].includes(String(w.friday_mac_ohr ?? "1")); }
export function mikroStufe(w = ui()) { const n = Math.round(Number(w.friday_mikro)); return n >= 1 && n <= 5 ? n : 4; }
const profil = () => PROFILE[mikroStufe()];
function nachhoerMs(w = ui()) { const n = Number(w.friday_gespraech_dauer ?? 10); return Number.isFinite(n) && n >= 0 ? Math.min(60, n) * 1000 : 10000; }

// ---------- Weckwort (gleiche Regeln wie app.js wakeWort/WAKE) ----------
const WAKE_GENAU = /(?<!black\s)\b(?:friday)\b[,.!?]?\s*/i;
const WAKE_WORT_NORMAL = /(?<!black\s)\b(?:friday|fraidei|freiday|frei day)\b[,.!?]?\s*/i;
const WAKE_AEHNLICH = /(?<!black\s)\b(?:friday|fraidei|freiday|frei day|fraiday|fraidey|freidey|freidei|freidai|fridey|fridei|fridai|frydai|frydei|fryday|fry day|frei dei|frai day|frai dei|freyday|frajdej|fridays)\b[,.!?]?\s*/i;
const NAH = "(?:frida|frieda|freda|freddy|freddie|fredi|fraidi|freidi|fritag)";
const WAKE_NAH_START = new RegExp(`^\\s*(?:(?:hey|hi|hallo|ok|okay|na)[,]?\\s+)?${NAH}\\b[,.!?]?\\s*`, "i");
const WAKE_NAH_UEBERALL = new RegExp(`(?<!black\\s)\\b${NAH}\\b[,.!?]?\\s*`, "i");
const WAKE_START = /^\s*(?:(?:hey|hi|hallo|ok|okay|na)[,]?\s+)?freitag\b[,.!?]?\s*/i;
/** → { index, ende } oder null */
export function weckwort(text, stufe = mikroStufe()) {
  const s = String(text || "");
  let m;
  if (stufe <= 1) m = s.match(WAKE_GENAU);
  else if (stufe === 2) m = s.match(WAKE_WORT_NORMAL);
  else m = s.match(WAKE_AEHNLICH) || (stufe >= 5 ? s.match(WAKE_NAH_UEBERALL) : null);
  m = m || s.match(WAKE_START) || (stufe >= 4 ? s.match(WAKE_NAH_START) : null);
  return m ? { index: m.index, ende: m.index + m[0].length } : null;
}
const NUR_STOPP = /^(?:stopp?|halt|ruhe|sei (?:still|ruhig)|hör auf|aufhören|schluss|psst)\b[\s.!]*$/i;
const ENDE = /^\s*(?:(?:ok(?:ay)?|nein|gut|alles klar),?\s*)?(?:danke(?:schön| dir| sehr)?|vielen dank|stopp?|tschüss|das war'?s|das wars|das reicht|fertig|passt( schon)?|nein danke)\b[\s.!,]*$/i;
/** Krümel, Einzellaute, Whisper-Erfindungen → kein Nachsatz. */
export function nurGeraeusch(text) {
  const t = String(text || "").trim();
  if (!/\p{L}{2,}/u.test(t)) return true;
  const w = t.split(/\s+/).filter((x) => /\p{L}/u.test(x));
  if (w.length < 2) return true;
  return /^(ähm?|hm+|mhm|äh|oh|ah|ja|nein|ok(ay)?)[\s.!?]*$/i.test(t);
}
const norm = (t) => String(t || "").toLowerCase().replace(/[^a-zäöüß0-9]+/g, " ").trim();
/** Text fürs Vorlesen: Regie-Zeichen, Markdown, Links, Emojis weg. */
export function fuerStimme(t) {
  return String(t || "")
    .replace(/\[(normal|witzig|frech|warm|ernst|begeistert|ruhig|lacht|kichert|seufzt|pause)\]/gi, " ")
    .replace(/\[(.*?)\]\((.*?)\)/g, "$1").replace(/https?:\/\/\S+/g, "")
    .replace(/[*_#`>|~]/g, "").replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, "")
    .replace(/\s+/g, " ").trim().slice(0, 1500);
}

// ---------- austauschbare Teile (für Tests) ----------
let ffmpegPfad;
async function findeFfmpeg() {
  if (ffmpegPfad !== undefined) return ffmpegPfad;
  const kandidaten = [process.env.FRIDAY_FFMPEG, "/opt/homebrew/bin/ffmpeg", "/usr/local/bin/ffmpeg"].filter(Boolean);
  for (const k of kandidaten) if (fs.existsSync(k)) return (ffmpegPfad = k);
  // Das ffmpeg aus Fridays Profi-Werkzeugen (imageio-ffmpeg, hat avfoundation)
  ffmpegPfad = await new Promise((ok) => execFile(hoeren.PYTHON, ["-I", "-c", "import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())"], { timeout: 30000 }, (e, out) => {
    const p = String(out || "").trim();
    ok(!e && p && fs.existsSync(p) ? p : null);
  }));
  return ffmpegPfad;
}
let teile = {
  /** startet die Aufnahme: liefert ChildProcess mit stdout = s16le 16 kHz mono */
  aufnahme: async (geraet) => {
    const ff = await findeFfmpeg();
    if (!ff) throw new Error("ffmpeg fehlt (kommt mit „extras-installieren.sh“).");
    return spawn(ff, ["-hide_banner", "-loglevel", "error", "-nostdin", "-f", "avfoundation", "-i", geraet, "-ac", "1", "-ar", String(RATE), "-f", "s16le", "-"], { stdio: ["ignore", "pipe", "pipe"] });
  },
  bereit: () => hoeren.pruefeBereit().then((b) => b.ok),
  transkribiere: (wav) => hoeren.transkribiere(wav, "audio/wav"),
  ask: async (o) => (await import("./brain.js")).ask(o),
  probe: async (f32) => {
    const sh = await import("./stimm-haushalt.js");
    try { return { ...sh.probeAnlegen(Buffer.from(f32.buffer, f32.byteOffset, f32.byteLength)), besitzerDa: Boolean(sh.status().besitzer) }; } catch { return null; }
  },
  weitergeben: async (o) => {
    const uhr = await import("./uhr.js");
    return uhr.zeigtWas(o.res) ? uhr.weitergeben(o) : { zugestellt: [], macGeoeffnet: false };
  },
  hatMac: async () => {
    const uhr = await import("./uhr.js");
    const { isAgentOnline } = await import("./agent-hub.js");
    return uhr.verbundeneGeraete().includes("mac") || isAgentOnline();
  },
  sagen: (text, stimme) => {
    const args = stimme ? ["-v", stimme, text] : [text];
    return spawn("say", args, { stdio: "ignore" });
  },
  jetzt: () => Date.now(),
};
export function _setzeTeile(t) { teile = { ...teile, ...t }; }

// ---------- Zustand ----------
const z = {
  proc: null, startet: false, geraet: ":default", fehler: "", hinweis: "", seit: 0,
  neustartBis: 0, neustarts: 0, nullBis: 0, nurNullSeit: 0,
  puffer: Buffer.alloc(0), vorlauf: [], satz: null, grund: 0.006,
  unterwegs: 0, busy: false, sprechProc: null, sprichtBis: 0,
  befehlBis: 0, folgeBis: 0, nachfragen: 0,
  puls: { zeit: 0, hoert: false, stumm: false },
  webBefehle: [], letzter: null, verlauf: [],
};
const log = (eintrag) => { z.verlauf.unshift({ at: new Date(teile.jetzt()).toISOString(), ...eintrag }); z.verlauf.length = Math.min(z.verlauf.length, 15); };

/** Hört ein offenes Friday am Mac gerade selbst zu (oder ist dort Zuhören ausgeschaltet)? */
function dashboardUebernimmt() {
  return teile.jetzt() - z.puls.zeit < PULS_MS && (z.puls.hoert || z.puls.stumm);
}
export function puls({ hoert = false, stumm = false } = {}) {
  z.puls = { zeit: teile.jetzt(), hoert: Boolean(hoert), stumm: Boolean(stumm) };
  takt();
  return status();
}
/** /api/chat meldet jeden Dashboard-Befehl, damit das Mac-Ohr ihn nicht doppelt ausführt. */
export function webBefehl(text) {
  const t = norm(text);
  if (!t) return;
  z.webBefehle.push({ t, zeit: teile.jetzt() });
  while (z.webBefehle.length > 10) z.webBefehle.shift();
}
function schonVomDashboard(text) {
  const t = norm(text);
  const jetzt = teile.jetzt();
  return z.webBefehle.some((w) => jetzt - w.zeit < DOPPEL_MS && (w.t === t || (t.length > 6 && (w.t.includes(t) || t.includes(w.t)))));
}

// ---------- Aufnahme an / aus ----------
let bereitGeprueft = { ok: null, at: 0 };
async function whisperBereit() {
  if (teile.jetzt() - bereitGeprueft.at < 5 * 60000 && bereitGeprueft.ok !== null) return bereitGeprueft.ok;
  const ok = await teile.bereit().catch(() => false);
  bereitGeprueft = { ok, at: teile.jetzt() };
  return ok;
}
export function gewollt() {
  return (process.platform === "darwin" || process.env.FRIDAY_MAC_OHR_TEST === "1") && eingeschaltet() && !dashboardUebernimmt();
}
let taktLaeuft = false;
export async function takt() {
  if (taktLaeuft) return;
  taktLaeuft = true;
  try {
    if (!gewollt()) {
      if (z.proc) { stoppeAufnahme(); z.hinweis = !eingeschaltet() ? "ausgeschaltet" : "Friday im Browser hört selbst"; }
      else z.hinweis = !eingeschaltet() ? "ausgeschaltet" : dashboardUebernimmt() ? "Friday im Browser hört selbst" : "nur auf dem Mac";
      return;
    }
    if (z.proc || z.startet || teile.jetzt() < z.neustartBis) return;
    if (!(await whisperBereit())) { z.hinweis = "Whisper ist nicht bereit (extras-installieren.sh)"; return; }
    await starteAufnahme();
  } finally { taktLaeuft = false; }
}

async function starteAufnahme() {
  z.startet = true;
  const start = teile.jetzt();
  try {
    const p = await teile.aufnahme(z.geraet);
    z.proc = p; z.seit = start; z.fehler = ""; z.hinweis = "hört auf „Friday“";
    z.puffer = Buffer.alloc(0); z.vorlauf = []; z.satz = null; z.nurNullSeit = 0;
    let stderr = "", daten = false;
    // Am Mac getestet: Ohne Mikrofon-Erlaubnis bleibt ffmpeg im Hintergrund-Dienst einfach hängen (wartet auf
    // „Erlauben“, liefert nichts, reagiert nicht auf Beenden). Darum: nach 8 s Hinweis, nach 3 Min. hart beenden
    // und erst 10 Min. später neu versuchen – sonst stapeln sich hängende Aufnahmen.
    const wach1 = setTimeout(() => { if (z.proc === p && !daten) z.fehler = ERLAUBNIS; }, 8000);
    const wach2 = setTimeout(() => {
      if (z.proc !== p || daten) return;
      z.proc = null; beende(p);
      z.fehler = ERLAUBNIS; z.neustartBis = teile.jetzt() + 10 * 60000;
      eintragen({ bereich: "system", titel: "Mac-Ohr: keine Mikrofon-Erlaubnis", details: ERLAUBNIS, quelle: "mac-ohr" });
    }, 180000);
    wach1.unref?.(); wach2.unref?.();
    p.on("exit", () => { clearTimeout(wach1); clearTimeout(wach2); });
    p.stdout.on("data", (c) => {
      if (!daten) { daten = true; if (z.fehler === ERLAUBNIS) z.fehler = ""; }
      try { futter(c); } catch (e) { console.error("Mac-Ohr:", e.message); }
    });
    p.stderr?.on("data", (c) => { stderr = (stderr + String(c)).slice(-500); });
    p.on("error", (e) => { z.fehler = e.message; });
    p.on("exit", (code) => {
      if (z.proc !== p) return; // absichtlich gestoppt
      z.proc = null;
      const kurz = teile.jetzt() - start < 4000;
      if (kurz && z.geraet === ":default") { z.geraet = ":0"; z.neustartBis = 0; return; } // ältere ffmpeg kennen „default“ nicht
      z.neustarts++;
      const fehlerText = stderr.trim().split("\n").at(-1) || `ffmpeg beendet (${code ?? "?"})`;
      z.fehler = /not authori|permission|denied|failed to create|could not|i\/o error/i.test(fehlerText)
        ? "Der Mac lässt Friday nicht ans Mikrofon. Systemeinstellungen → Datenschutz & Sicherheit → Mikrofon: „node“ bzw. „ffmpeg“ erlauben, dann Friday neu starten."
        : fehlerText.slice(0, 200);
      z.neustartBis = teile.jetzt() + Math.min(120000, 5000 * 2 ** Math.min(4, z.neustarts - 1));
      eintragen({ bereich: "system", titel: "Mac-Ohr: Aufnahme beendet", details: z.fehler, quelle: "mac-ohr" });
    });
    if (z.neustarts === 0) eintragen({ bereich: "system", titel: "Mac-Ohr hört auf „Friday“ (ohne Browser)", quelle: "mac-ohr" });
  } catch (e) {
    z.fehler = e.message;
    z.neustartBis = teile.jetzt() + 60000;
  } finally { z.startet = false; }
}
const ERLAUBNIS = "Der Mac wartet auf deine Erlaubnis fürs Mikrofon. Tipp am Mac im Fenster „… möchte auf das Mikrofon zugreifen“ auf „Erlauben“. Kommt keins: Systemeinstellungen → Datenschutz & Sicherheit → Mikrofon → „node“ einschalten und Friday neu starten.";
function beende(p) {
  try { p.kill("SIGTERM"); } catch { /* egal */ }
  const t = setTimeout(() => { try { if (p.exitCode == null && p.signalCode == null) p.kill("SIGKILL"); } catch { /* egal */ } }, 1500);
  t.unref?.();
}
export function stoppeAufnahme() {
  const p = z.proc;
  z.proc = null; z.satz = null; z.vorlauf = [];
  if (p) beende(p);
}

// ---------- Ton → Sätze (wie whisper-ohr.js) ----------
function futter(chunk) {
  z.puffer = z.puffer.length ? Buffer.concat([z.puffer, chunk]) : chunk;
  const bytes = BLOCK * 2;
  while (z.puffer.length >= bytes) {
    const b = new Float32Array(BLOCK);
    for (let i = 0; i < BLOCK; i++) b[i] = z.puffer.readInt16LE(i * 2) / 32768;
    z.puffer = z.puffer.subarray(bytes);
    block(b);
  }
}
export function _futter(chunk) { futter(chunk); }

function block(b) {
  const jetzt = teile.jetzt();
  let q = 0, nullen = true;
  for (let i = 0; i < b.length; i++) { q += b[i] * b[i]; if (b[i] !== 0) nullen = false; }
  // Nur exakte Nullen über 10 s = der Mac gibt Friday das Mikrofon nicht (Datenschutz-Erlaubnis fehlt).
  if (nullen) { z.nurNullSeit ||= jetzt; if (jetzt - z.nurNullSeit > 10000 && !z.fehler) z.fehler = "Das Mikrofon liefert nur Stille. Vermutlich fehlt die Erlaubnis: Systemeinstellungen → Datenschutz & Sicherheit → Mikrofon."; }
  else { z.nurNullSeit = 0; if (z.fehler.startsWith("Das Mikrofon liefert nur Stille")) z.fehler = ""; }
  // Während Friday spricht oder denkt: nichts auswerten (sonst hört sie sich selbst).
  if (jetzt < z.sprichtBis || z.sprechProc || z.busy) { z.satz = null; z.vorlauf = []; return; }
  const rms = Math.sqrt(q / b.length);
  const pr = profil();
  const schwelle = Math.max(pr.min * 1.6, z.grund * Math.max(1.8, pr.faktor + 0.4));
  if (!z.satz) {
    z.grund = z.grund * 0.97 + Math.min(rms, 0.05) * 0.03;
    z.vorlauf.push(b);
    while (z.vorlauf.length > 7) z.vorlauf.shift();
    if (rms > schwelle) {
      z.satz = { teile: z.vorlauf.slice(), start: jetzt, letzteStimme: jetzt, stimmBloecke: 1 };
      if (jetzt < z.folgeBis) z.folgeBis = Math.max(z.folgeBis, jetzt + 6000); // Nachsatz fängt an: Fenster offen halten
    }
    return;
  }
  z.satz.teile.push(b);
  if (rms > schwelle) { z.satz.letzteStimme = jetzt; z.satz.stimmBloecke++; }
  const dauer = jetzt - z.satz.start;
  if (jetzt - z.satz.letzteStimme > Math.max(900, pr.pauseMs - 300) || dauer > 9000) {
    const fertig = z.satz; z.satz = null; z.vorlauf = [];
    if (fertig.stimmBloecke >= 4 && dauer >= 500) satzFertig(fertig.teile);
  }
}

export function wav(bloecke) {
  const n = bloecke.reduce((s, t) => s + t.length, 0);
  const buf = Buffer.alloc(44 + n * 2);
  buf.write("RIFF", 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write("WAVE", 8); buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(RATE, 24); buf.writeUInt32LE(RATE * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write("data", 36); buf.writeUInt32LE(n * 2, 40);
  let max = 0; for (const t of bloecke) for (let i = 0; i < t.length; i++) max = Math.max(max, Math.abs(t[i]));
  const g = max > 0 ? Math.min(6, 0.8 / max) : 1; // leise Stimme anheben
  let o = 44;
  for (const t of bloecke) for (let i = 0; i < t.length; i++) { const s = Math.max(-1, Math.min(1, t[i] * g)); buf.writeInt16LE(Math.round(s < 0 ? s * 0x8000 : s * 0x7fff), o); o += 2; }
  return buf;
}
const zusammen = (bloecke) => { const n = bloecke.reduce((s, t) => s + t.length, 0); const f = new Float32Array(n); let o = 0; for (const t of bloecke) { f.set(t, o); o += t.length; } return f; };

async function satzFertig(bloecke) {
  if (z.unterwegs >= 2) return; // nicht stauen (laute Umgebung)
  z.unterwegs++;
  try {
    const r = await teile.transkribiere(wav(bloecke));
    if (r?.error) { z.fehler = `Whisper: ${String(r.error).slice(0, 120)}`; return; }
    const text = String(r?.text || "").trim();
    if (text) await verstanden(text, zusammen(bloecke));
  } catch (e) { console.error("Mac-Ohr:", e.message); } finally { z.unterwegs--; }
}

// ---------- Satz → Befehl ----------
export async function verstanden(text, ton = null) {
  const jetzt = teile.jetzt();
  // v18.9.0 Lauschmodus: nur zuhören – nichts sagen, nichts ins Logbuch; nur „beende Lauschmodus“ zählt (stumm).
  if (lauschmodus.aktiv()) {
    z.letzter = { text: "(Lauschmodus)", zeit: jetzt, weckwort: false };
    z.befehlBis = 0; z.folgeBis = 0;
    if (lauschmodus.istStopp(text)) { lauschmodus.sperre(text); return { lausch: "beendet" }; }
    return { ignoriert: "lauschmodus" };
  }
  const m = weckwort(text);
  z.letzter = { text: text.slice(0, 120), zeit: jetzt, weckwort: Boolean(m) };
  if (!m) {
    if (jetzt < z.befehlBis && /\p{L}{2,}/u.test(text)) { z.befehlBis = 0; return ausfuehren(text.replace(/[.!?]+$/, "").trim(), { ton }); }
    if (jetzt < z.folgeBis && (ENDE.test(text.trim()) || !nurGeraeusch(text))) return ausfuehren(text.replace(/[.!?]+$/, "").trim(), { ton, nachfrage: true });
    return { ignoriert: "ohne Friday" };
  }
  z.nachfragen = 0;
  const befehl = text.slice(m.ende).replace(/^[\s,.!?]+/, "").replace(/[.!?]+$/, "").trim();
  if (befehl.length < 2) {
    await sprich(["Ja, Boss?", "Ja?", "Ich höre."][Math.floor(Math.random() * 3)]);
    z.befehlBis = teile.jetzt() + JA_MS;
    return { ja: true };
  }
  return ausfuehren(befehl, { ton });
}

async function ausfuehren(befehl, { ton = null, nachfrage = false } = {}) {
  if (NUR_STOPP.test(befehl)) { stummSchalten(); z.folgeBis = 0; return { stopp: true }; }
  if (nachfrage && ENDE.test(befehl)) { z.folgeBis = 0; await sprich(["Gern, Boss.", "Jederzeit, Boss.", "Alles klar, Boss."][Math.floor(Math.random() * 3)]); return { ende: true }; }
  if (z.busy) { log({ text: befehl, ergebnis: "übersprungen (Friday denkt noch)" }); return { ignoriert: "beschäftigt" }; }
  z.busy = true;
  try {
    // Stimmprobe: wer hat das gesagt? (für Nachsätze Pflicht: nur Kevins Stimme)
    const p = ton ? await teile.probe(ton).catch(() => null) : null;
    if (nachfrage) {
      z.nachfragen++;
      const fremd = p?.besitzerDa && !(p.art === "bekannt" && p.rolle === "besitzer");
      if (fremd || z.nachfragen > 2) {
        log({ text: befehl, ergebnis: fremd ? "Nachsatz ignoriert: nicht Kevins Stimme" : "Nachsatz ignoriert: schon zwei ohne „Friday“" });
        z.folgeBis = 0;
        return { ignoriert: fremd ? "fremde Stimme" : "zu viele Nachsätze" };
      }
    }
    // Kam derselbe Befehl gerade übers Dashboard (iPhone daneben)? Kurz warten, dann nicht doppelt.
    await new Promise((r) => setTimeout(r, Number(process.env.FRIDAY_MAC_OHR_WARTE ?? 1200)));
    if (schonVomDashboard(befehl)) { log({ text: befehl, ergebnis: "schon vom Dashboard erledigt" }); return { ignoriert: "doppelt" }; }
    const mitBildschirm = await teile.hatMac().catch(() => false);
    const res = await teile.ask({ text: befehl, channel: mitBildschirm ? "uhr" : "siri", ...(p?.probe ? { sprecher: p.probe } : {}) });
    const weg = await teile.weitergeben({ frage: befehl, res, ziel: "mac", quelle: "mac-ohr" }).catch(() => ({ zugestellt: [] }));
    let ansage = fuerStimme(res?.sprechen || res?.answer || "");
    if (!ansage && (weg.zugestellt?.length || weg.macGeoeffnet)) ansage = "Schau auf den Mac.";
    log({ text: befehl, ergebnis: ansage.slice(0, 120) || "(ohne Antwort)", gezeigt: Boolean(weg.zugestellt?.length || weg.macGeoeffnet) });
    eintragen({ bereich: "sprache", titel: `Mac-Ohr: „${befehl.slice(0, 80)}“`, details: ansage.slice(0, 200), quelle: "mac-ohr" });
    z.busy = false;
    if (ansage) await sprich(ansage);
    const dauer = nachhoerMs();
    z.folgeBis = dauer ? teile.jetzt() + dauer : 0;
    if (!nachfrage) z.nachfragen = 0;
    return { ok: true, antwort: ansage };
  } finally { z.busy = false; }
}

// ---------- Sprechen (Mac-Stimme) ----------
function stimme() {
  const w = ui();
  return String(w.friday_mac_ohr_stimme || process.env.FRIDAY_MAC_OHR_STIMME || "Anna").replace(/[^\p{L}\p{N} ()._-]/gu, "").slice(0, 40);
}
export function stummSchalten() {
  const p = z.sprechProc;
  z.sprechProc = null;
  if (p) { try { p.kill("SIGTERM"); } catch { /* egal */ } }
  z.sprichtBis = teile.jetzt() + ECHO_MS;
}
function sprich(text) {
  return new Promise((ok) => {
    let p;
    const fertig = () => { if (z.sprechProc === p) z.sprechProc = null; z.sprichtBis = teile.jetzt() + ECHO_MS; ok(); };
    try { p = teile.sagen(text, stimme()); } catch { return fertig(); }
    z.sprechProc = p;
    z.satz = null; z.vorlauf = [];
    let versucht = false;
    p.on("exit", (code) => {
      // Stimme fehlt am Mac: einmal mit der Standardstimme
      if (code && !versucht && z.sprechProc === p) {
        versucht = true;
        try { const p2 = teile.sagen(text, null); z.sprechProc = p2; p = p2; p2.on("exit", fertig); p2.on("error", fertig); return; } catch { /* weiter */ }
      }
      fertig();
    });
    p.on("error", fertig);
  });
}

// ---------- Stand + Schnittstellen ----------
export function status() {
  return {
    an: eingeschaltet(),
    mac: process.platform === "darwin",
    hoert: Boolean(z.proc) && !z.fehler,
    laeuft: Boolean(z.proc),
    pausiert: dashboardUebernimmt() ? "Friday im Browser hört selbst" : null,
    hinweis: z.hinweis,
    fehler: z.fehler || null,
    geraet: z.geraet,
    letzter: z.letzter,
    verlauf: z.verlauf.slice(0, 10),
  };
}
export function _zustand() { return z; }
export function _reset() {
  stoppeAufnahme();
  Object.assign(z, { fehler: "", hinweis: "", neustartBis: 0, neustarts: 0, nurNullSeit: 0, puffer: Buffer.alloc(0), grund: 0.006, unterwegs: 0, busy: false, sprechProc: null, sprichtBis: 0, befehlBis: 0, folgeBis: 0, nachfragen: 0, puls: { zeit: 0, hoert: false, stumm: false }, webBefehle: [], letzter: null, verlauf: [], geraet: ":default" });
  bereitGeprueft = { ok: null, at: 0 };
}

let zeitgeber = null;
export function macOhrRouten(app) {
  app.get("/api/mac-ohr", (req, res) => res.json(status()));
  app.post("/api/mac-ohr/puls", (req, res) => res.json(puls({ hoert: req.body?.hoert === true, stumm: req.body?.stumm === true })));
  if (!zeitgeber && process.env.FRIDAY_MAC_OHR_AUS !== "1") {
    zeitgeber = setInterval(() => { takt().catch(() => {}); }, 3000);
    zeitgeber.unref?.();
    setTimeout(() => { takt().catch(() => {}); }, 8000).unref?.(); // nach dem Start kurz warten (Whisper-Prüfung)
  }
}
