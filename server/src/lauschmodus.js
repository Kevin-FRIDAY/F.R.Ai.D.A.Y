// Lauschmodus (v18.8.0). Kevin: „Friday, starte Lauschmodus“ → Friday hört nur zu, nimmt das Gespräch als Ton auf
// und schreibt gleichzeitig ein Protokoll (wer wann was gesagt hat, mit Zeitmarke). „Friday, beende Lauschmodus“ → Schluss.
// Alles landet im Archiv: ~/Friday-Archiv/Gespraeche/<Jahr>/<MM-Monat>/gespraech-<Datum_Uhrzeit>/
//   aufnahme.webm|m4a  – der Ton (vom Dashboard in Stücken geschickt, hintereinander = eine Datei)
//   protokoll.md       – das Text-Protokoll (Whisper auf dem Mac)
//   info.json          – Beginn, Ende, Dauer, Wörter
// Wichtig (§ 201 StGB): Gespräche nur mit Zustimmung ALLER Beteiligten aufnehmen. Darum gibt es keine versteckte
// Aufnahme: Das Dashboard zeigt die ganze Zeit ein rotes „Aufnahme läuft“-Band und beim Start die Erinnerung,
// dass alle zustimmen müssen (auf Kevins Wunsch stumm, nur als Meldung).
// Solange der Lauschmodus läuft, antwortet Friday auf nichts außer „beende Lauschmodus“ (auch nicht übers Mac-Ohr).
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { execFile } from "node:child_process";
import * as hoeren from "./hoeren.js";
import * as logbuch from "./logbuch.js";

// Wie archiv.js (nicht importiert, sonst Kreis-Import: archiv.js zeigt die Gespräche an).
const ARCHIV_DIR = process.env.FRIDAY_ARCHIV_DIR || path.join(os.homedir(), "Friday-Archiv");
const MONATE = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
export const GESPRAECH_DIR = path.join(ARCHIV_DIR, "Gespraeche");
const MAX_STUECK = 8 * 1024 * 1024;      // ein Ton-Stück (alle paar Sekunden) – großzügig
const MAX_TEIL = 4 * 1024 * 1024;        // ein Satz als WAV (max ~2 Min. bei 16 kHz)
const VERWAIST_MS = Number(process.env.FRIDAY_LAUSCH_VERWAIST_MS || 3 * 60 * 1000); // Gerät meldet sich nicht mehr → abschließen
const ENDUNG = { "audio/webm": "webm", "audio/ogg": "ogg", "audio/mp4": "m4a", "audio/aac": "aac", "audio/mpeg": "mp3", "audio/wav": "wav", "video/webm": "webm", "video/mp4": "m4a" };

const zwei = (n) => String(n).padStart(2, "0");
const stempel = (d) => `${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}_${zwei(d.getHours())}-${zwei(d.getMinutes())}-${zwei(d.getSeconds())}`;
const uhr = (d) => `${zwei(d.getHours())}:${zwei(d.getMinutes())}`;
const marke = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); const h = Math.floor(s / 3600); return `${h ? `${h}:` : ""}${zwei(Math.floor((s % 3600) / 60))}:${zwei(s % 60)}`; };
const dauerText = (ms) => { const m = Math.round(ms / 60000); if (m < 1) return `${Math.max(1, Math.round(ms / 1000))} Sekunden`; if (m < 60) return m === 1 ? "1 Minute" : `${m} Minuten`; const h = Math.floor(m / 60); return `${h} Std. ${m % 60} Min.`; };

// Der Ton kommt in Stücken an. Hintereinander spielt er, aber ohne Gesamtlänge (Spulen geht nicht).
// Mit ffmpeg aus Fridays Profi-Werkzeugen (.venv, imageio-ffmpeg) einmal neu verpacken – ohne Qualitätsverlust.
const ausfuehren = (cmd, args, ms) => new Promise((ok) => execFile(cmd, args, { timeout: ms }, (err, out) => ok(err ? null : String(out || "").trim())));
async function tonReparieren(datei) {
  if (!fs.existsSync(hoeren.PYTHON)) return false;
  const ffmpeg = await ausfuehren(hoeren.PYTHON, ["-I", "-c", "import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())"], 30000);
  if (!ffmpeg) return false;
  const ext = path.extname(datei);
  const neu = datei.slice(0, -ext.length) + ".neu" + ext;
  const r = await ausfuehren(ffmpeg, ["-y", "-loglevel", "error", "-i", datei, "-c", "copy", ...(ext === ".m4a" ? ["-movflags", "+faststart"] : []), neu], 5 * 60 * 1000);
  if (r === null || !fs.existsSync(neu) || fs.statSync(neu).size < 1000) { fs.rmSync(neu, { force: true }); return false; }
  fs.renameSync(neu, datei);
  return true;
}

// Teile, die der Test austauscht
let teile = { transkribiere: (buf, mime) => hoeren.transkribiere(buf, mime), jetzt: () => Date.now(), tonReparieren };
export function _setzeTeile(t) { teile = { ...teile, ...t }; }

let sitzung = null; // { id, start, ordner, rel, zeilen: [], audio: {datei, bytes}, letzteMeldung, wartend: Set, fehlend: [] }
export const aktiv = () => { pruefeVerwaist(); return Boolean(sitzung); };

// ---------- Sprachbefehle ----------
const norm = (t) => String(t || "").toLowerCase().replace(/[„“”"'!?.,:;()–-]/g, " ").replace(/\s+/g, " ").trim()
  .replace(/^(?:hey |hallo |ok |okay )?(?:friday|freitag|fraiday)(?: |$)/, "").trim()
  .replace(/^(?:bitte |kannst du (?:bitte )?|könntest du (?:bitte )?)/, "").trim();
const LAUSCH = "(?:lausch ?modus|lauschmodus|lauschen|lausch ?funktion|laus ?modus)";
const START = new RegExp(`^(?:(?:starte?|aktiviere?|beginne?|mach|schalte?)(?: (?:den|mal|jetzt))* ${LAUSCH}(?: an| ein| bitte)?|${LAUSCH} (?:an|ein|starten|start|aktivieren)(?: bitte)?|${LAUSCH}|(?:geh|gehe|wechsel|wechsle) in den ${LAUSCH})$`);
// Ende: das Wort „Lauschmodus“ muss drin sein, damit ein „stopp“ im Gespräch nicht versehentlich beendet.
const STOPP = new RegExp(`(?:(?:beende|beenden|stopp|stoppe|stop|halt|schalte?|mach|deaktiviere?)(?: (?:den|mal|jetzt|bitte))* ${LAUSCH}(?: aus| ab| bitte)?|${LAUSCH} (?:aus|beenden|stoppen|stopp|stop|ende|fertig|ausschalten))`);
const FRAGE = new RegExp(`^(?:(?:läuft|ist) (?:der )?${LAUSCH}(?: (?:an|aktiv|noch))?|nimmst du (?:gerade |noch )?(?:auf|was auf))$`);
export const istStart = (t) => START.test(norm(t));
export const istStopp = (t) => STOPP.test(norm(t));

/** Für brain.ask: solange der Lauschmodus läuft, nur Ende/Frage beantworten, alles andere still schlucken. */
export function sperre(text) {
  if (!aktiv()) return null;
  const k = norm(text);
  if (STOPP.test(k)) {
    const r = beenden({ quelle: "sprache" });
    return { answer: r.ok ? `Lauschmodus beendet. ${r.zusammenfassung}` : "Lauschmodus beendet.", actions: ["lausch_stopp"], still: true };
  }
  if (FRAGE.test(k)) return { answer: `Ja, der Lauschmodus läuft seit ${uhr(new Date(sitzung.start))} Uhr. Zum Beenden sag: Friday, beende Lauschmodus.`, actions: ["lausch"], still: true };
  return { answer: "", actions: [], still: true, lausch: true };
}

/** Sprachbefehle ohne Claude, wenn der Lauschmodus NICHT läuft (z. B. übers Mac-Ohr oder die Uhr). */
export function quickCommand(text) {
  if (aktiv()) return sperre(text);
  const k = norm(text);
  if (START.test(k)) return { answer: "Den Lauschmodus starte ich im Friday-Fenster auf dem Mac oder iPhone, denn dort nimmt das Mikrofon auf. Sag dort: Friday, starte Lauschmodus.", actions: ["lausch_start"] };
  if (STOPP.test(k)) return { answer: "Der Lauschmodus läuft gerade nicht.", actions: [] };
  if (FRAGE.test(k)) return { answer: "Nein, der Lauschmodus ist aus. Ich nehme nichts auf.", actions: [] };
  return null;
}

// ---------- Sitzung ----------
function kopf(s) {
  const d = new Date(s.start);
  return `# Gesprächs-Protokoll\n\n- **Beginn:** ${d.toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}, ${uhr(d)} Uhr\n- **Aufgenommen mit:** Friday Lauschmodus (${s.geraet || "Dashboard"})\n- **Hinweis:** Aufnahme nur mit Zustimmung aller Gesprächspartner (§ 201 StGB).\n\n## Mitschrift\n\n`;
}
function protokollSchreiben(s, fuss = "") {
  const zeilen = [...s.zeilen].sort((a, b) => a.ms - b.ms).map((z) => `**[${marke(z.ms)}]** ${z.text}`).join("\n\n");
  fs.writeFileSync(path.join(s.ordner, "protokoll.md"), kopf(s) + (zeilen || "_(noch nichts verstanden)_") + "\n" + fuss);
}

export function starten({ geraet } = {}) {
  pruefeVerwaist();
  if (sitzung) return { ok: true, schon: true, ...stand() };
  const jetzt = teile.jetzt();
  const d = new Date(jetzt);
  const rel = path.join(String(d.getFullYear()), `${zwei(d.getMonth() + 1)}-${MONATE[d.getMonth()]}`, `gespraech-${stempel(d)}`);
  const ordner = path.join(GESPRAECH_DIR, rel);
  fs.mkdirSync(ordner, { recursive: true });
  sitzung = { id: crypto.randomBytes(6).toString("hex"), start: jetzt, ordner, rel, geraet: String(geraet || "").slice(0, 40), zeilen: [], audio: null, letzteMeldung: jetzt, wartend: new Set(), fehlend: [] };
  protokollSchreiben(sitzung);
  logbuch.eintragen({ bereich: "sicherheit", titel: "🎙 Lauschmodus gestartet (Aufnahme + Protokoll)", quelle: sitzung.geraet || "dashboard" });
  return { ok: true, ...stand() };
}

const passt = (id) => sitzung && id && id === sitzung.id;

/** Ein Ton-Stück der Gesamtaufnahme anhängen (MediaRecorder-Stücke ergeben hintereinander eine gültige Datei). */
export function tonAnhaengen(id, buf, mime = "audio/webm") {
  if (!passt(id)) return { ok: false, error: "Kein Lauschmodus aktiv.", beendet: true };
  if (!buf?.length) return { ok: true };
  if (buf.length > MAX_STUECK) return { ok: false, error: "Ton-Stück zu groß." };
  sitzung.letzteMeldung = teile.jetzt();
  if (!sitzung.audio) sitzung.audio = { datei: `aufnahme.${ENDUNG[String(mime).split(";")[0].trim()] || "webm"}`, bytes: 0 };
  fs.appendFileSync(path.join(sitzung.ordner, sitzung.audio.datei), buf);
  sitzung.audio.bytes += buf.length;
  return { ok: true, bytes: sitzung.audio.bytes };
}

/** Ein Satz (WAV, 16 kHz) fürs Protokoll. ms = Zeit seit Beginn der Aufnahme. */
export async function satzAufschreiben(id, buf, ms = 0) {
  if (!passt(id)) return { ok: false, error: "Kein Lauschmodus aktiv.", beendet: true };
  if (!buf?.length || buf.length > MAX_TEIL) return { ok: false, error: "Kein passender Satz." };
  const s = sitzung;
  s.letzteMeldung = teile.jetzt();
  const nr = Symbol("satz");
  s.wartend.add(nr);
  let r;
  try { r = await teile.transkribiere(buf, "audio/wav"); } catch (e) { r = { error: e.message }; } finally { s.wartend.delete(nr); }
  const zeit = Math.max(0, Number(ms) || 0);
  if (r?.error) {
    // Nicht verloren geben: Satz aufheben, beim Beenden noch einmal versuchen.
    const name = `satz-${String(Math.round(zeit)).padStart(9, "0")}.wav`;
    try { fs.mkdirSync(path.join(s.ordner, "nachtragen"), { recursive: true }); fs.writeFileSync(path.join(s.ordner, "nachtragen", name), buf); s.fehlend.push({ name, ms: zeit }); } catch { /* egal */ }
    return { ok: false, error: r.error };
  }
  const text = String(r?.text || "").trim();
  if (!text) return { ok: true, text: "" };
  if (STOPP.test(norm(text))) return { ok: true, text, stopp: true }; // der Befehl selbst gehört nicht ins Protokoll
  if (sitzung === s) { s.zeilen.push({ ms: zeit, text }); protokollSchreiben(s); }
  return { ok: true, text, marke: marke(zeit) };
}

/** Beenden: Protokoll abschließen, Info schreiben. Fehlende Sätze werden im Hintergrund nachgetragen. */
export function beenden({ quelle = "dashboard", verwerfen = false } = {}) {
  if (!sitzung) return { ok: false, error: "Der Lauschmodus läuft nicht." };
  const s = sitzung;
  sitzung = null;
  s.ende = teile.jetzt();
  if (verwerfen) {
    // „Nicht aufnehmen“ gleich nach dem Start: die angefangene Aufnahme ganz wegwerfen (nur dieser eine Ordner).
    const voll = path.resolve(s.ordner);
    if (voll.startsWith(path.resolve(GESPRAECH_DIR) + path.sep) && /gespraech-[\d_-]+$/.test(voll)) fs.rmSync(voll, { recursive: true, force: true });
    logbuch.eintragen({ bereich: "sicherheit", titel: "🎙 Lauschmodus abgebrochen (nichts gespeichert)", quelle });
    return { ok: true, id: s.id, verworfen: true, zusammenfassung: "Abgebrochen, nichts gespeichert." };
  }
  const dauer = s.ende - s.start;
  const woerter = () => s.zeilen.reduce((n, z) => n + z.text.split(/\s+/).filter(Boolean).length, 0);
  const abschliessen = () => {
    let offenN = 0; try { offenN = fs.readdirSync(path.join(s.ordner, "nachtragen")).length; } catch { /* keine */ }
    const offenText = offenN ? `- **Hinweis:** ${offenN === 1 ? "Ein Satz konnte" : `${offenN} Sätze konnten`} nicht mitgeschrieben werden (Whisper war nicht bereit). Der Ton ist vollständig.\n` : "";
    const fuss = `\n---\n\n${offenText}- **Ende:** ${uhr(new Date(s.ende))} Uhr · **Dauer:** ${dauerText(dauer)} · **Wörter:** ${woerter()}${s.audio ? ` · **Ton:** ${s.audio.datei}` : " · **Ton:** keiner angekommen"}\n`;
    protokollSchreiben(s, fuss);
    fs.writeFileSync(path.join(s.ordner, "info.json"), JSON.stringify({ beginn: new Date(s.start).toISOString(), ende: new Date(s.ende).toISOString(), dauer_ms: dauer, woerter: woerter(), saetze: s.zeilen.length, ton: s.audio?.datei || null, geraet: s.geraet, quelle }, null, 2));
  };
  abschliessen();
  // Sätze, die Whisper gerade noch schreibt oder die fehlschlugen, später ergänzen.
  (async () => {
    for (let i = 0; i < 40 && s.wartend.size; i++) await new Promise((r) => setTimeout(r, 500));
    for (const f of s.fehlend.splice(0)) {
      try {
        const p = path.join(s.ordner, "nachtragen", f.name);
        const r = await teile.transkribiere(fs.readFileSync(p), "audio/wav");
        if (!r?.error) { if (r.text && !STOPP.test(norm(r.text))) s.zeilen.push({ ms: f.ms, text: r.text }); fs.rmSync(p, { force: true }); }
      } catch { /* bleibt liegen */ }
    }
    try { fs.rmdirSync(path.join(s.ordner, "nachtragen")); } catch { /* nicht leer oder nicht da */ }
    if (s.audio) { try { await teile.tonReparieren(path.join(s.ordner, s.audio.datei)); } catch { /* Ton bleibt, wie er ist */ } }
    abschliessen();
  })().catch(() => {});
  logbuch.eintragen({ bereich: "sicherheit", titel: `🎙 Lauschmodus beendet (${dauerText(dauer)}, ${s.zeilen.length} Sätze)`, quelle });
  const zusammenfassung = `${dauerText(dauer)} aufgenommen, ${s.zeilen.length === 1 ? "ein Satz" : `${s.zeilen.length} Sätze`} im Protokoll. Alles liegt im Archiv unter Gespräche.`;
  return { ok: true, id: s.id, ordner: s.ordner, rel: s.rel, dauer_ms: dauer, saetze: s.zeilen.length, ton: s.audio?.datei || null, zusammenfassung };
}

function pruefeVerwaist() {
  if (sitzung && teile.jetzt() - sitzung.letzteMeldung > VERWAIST_MS) beenden({ quelle: "automatisch (Gerät meldete sich nicht mehr)" });
}
setInterval(pruefeVerwaist, 30 * 1000).unref?.();

export function stand() {
  pruefeVerwaist();
  if (!sitzung) return { aktiv: false };
  return { aktiv: true, id: sitzung.id, seit: new Date(sitzung.start).toISOString(), saetze: sitzung.zeilen.length, letzte: sitzung.zeilen.slice(-3).map((z) => ({ marke: marke(z.ms), text: z.text })), ton_bytes: sitzung.audio?.bytes || 0 };
}

// ---------- Fürs Archiv ----------
function lesen(rel) {
  const ordner = path.join(GESPRAECH_DIR, rel);
  let info = {};
  try { info = JSON.parse(fs.readFileSync(path.join(ordner, "info.json"), "utf8")); } catch { /* läuft noch oder alt */ }
  let ton = info.ton || null;
  if (!ton) { try { ton = fs.readdirSync(ordner).find((f) => /^aufnahme\./.test(f)) || null; } catch { /* egal */ } }
  return { ordner, info, ton };
}
export function gespraecheFuersArchiv() {
  const out = [];
  let jahre = [];
  try { jahre = fs.readdirSync(GESPRAECH_DIR).filter((j) => /^\d{4}$/.test(j)); } catch { return out; }
  for (const j of jahre) {
    let monate = []; try { monate = fs.readdirSync(path.join(GESPRAECH_DIR, j)).filter((m) => /^\d\d-/.test(m)); } catch { continue; }
    for (const m of monate) {
      let ordner = []; try { ordner = fs.readdirSync(path.join(GESPRAECH_DIR, j, m)).filter((o) => /^gespraech-/.test(o)); } catch { continue; }
      for (const o of ordner) {
        const rel = [j, m, o].join("/");
        if (sitzung && sitzung.rel.split(path.sep).join("/") === rel) continue; // läuft noch
        const { info, ton } = lesen(rel);
        const z = o.match(/(\d{4})-(\d\d)-(\d\d)_(\d\d)-(\d\d)-(\d\d)/);
        const zeit = info.beginn || (z ? new Date(+z[1], z[2] - 1, +z[3], +z[4], +z[5], +z[6]).toISOString() : null);
        if (!zeit) continue;
        const enc = rel.split("/").map(encodeURIComponent).join("/");
        out.push({ typ: "gespraech", id: `gespraech:${rel}`, titel: `Gespräch ${uhr(new Date(zeit))} Uhr`, zeit, dauer_ms: info.dauer_ms ?? null, saetze: info.saetze ?? null,
          protokoll: `gespraech/${enc}/protokoll.md`, ton: ton ? `gespraech/${enc}/${encodeURIComponent(ton)}` : null });
      }
    }
  }
  return out;
}
/** Datei eines Gesprächs sicher auflösen: <Jahr>/<MM-Monat>/gespraech-…/(protokoll.md|aufnahme.*) */
export function gespraechDatei(rel) {
  const teileRel = String(rel || "").split("/");
  if (teileRel.length !== 4 || !/^\d{4}$/.test(teileRel[0]) || !/^\d\d-[\p{L}]+$/u.test(teileRel[1]) || !/^gespraech-[\d_-]+$/.test(teileRel[2]) || !/^(?:protokoll\.md|aufnahme\.(?:webm|ogg|m4a|aac|mp3|wav))$/.test(teileRel[3])) return null;
  const voll = path.resolve(GESPRAECH_DIR, ...teileRel);
  if (!voll.startsWith(path.resolve(GESPRAECH_DIR) + path.sep) || !fs.existsSync(voll)) return null;
  const ext = path.extname(voll).slice(1);
  const mime = { md: "text/markdown; charset=utf-8", webm: "audio/webm", ogg: "audio/ogg", m4a: "audio/mp4", aac: "audio/aac", mp3: "audio/mpeg", wav: "audio/wav" }[ext];
  return { voll, mime };
}

// ---------- Routen ----------
async function roh(req, max) {
  const stuecke = []; let n = 0;
  await new Promise((ok, nein) => {
    req.on("data", (c) => { n += c.length; if (n > max) { req.destroy(); nein(new Error("Zu groß.")); } else stuecke.push(c); });
    req.on("end", ok); req.on("error", nein);
  });
  return Buffer.concat(stuecke);
}
export function lauschRouten(app, asyncRoute) {
  app.get("/api/lausch", (_req, res) => res.json(stand()));
  app.post("/api/lausch/start", (req, res) => res.json(starten({ geraet: req.body?.geraet })));
  app.post("/api/lausch/stopp", (req, res) => {
    if (req.body?.id && !passt(String(req.body.id))) return res.json({ ok: true, schon: true });
    res.json(beenden({ quelle: "dashboard", verwerfen: req.body?.verwerfen === true }));
  });
  app.post("/api/lausch/ton", asyncRoute(async (req, res) => {
    const buf = await roh(req, MAX_STUECK + 1);
    res.json(tonAnhaengen(String(req.query.id || ""), buf, req.headers["content-type"] || "audio/webm"));
  }));
  app.post("/api/lausch/satz", asyncRoute(async (req, res) => {
    const buf = await roh(req, MAX_TEIL + 1);
    res.json(await satzAufschreiben(String(req.query.id || ""), buf, Number(req.query.ms) || 0));
  }));
}
