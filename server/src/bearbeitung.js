// F.R.Ai.D.A.Y Bearbeitungsmodus (v8.5.0, Kevins Wunsch vom 20.12.2026):
// „Oben rechts ein Feld Bearbeitungsmodus. Drück ich drauf, kommt eine Liste mit allen Funktionen.
//  Ich such eine aus, alles andere wird gesperrt. Im Modus eine Chat-Anbindung direkt an dich:
//  baue mir einen Hammer, gefällt mir nicht → ich schreib's dir und es wird direkt umgesetzt.“
//
// So funktioniert es (ehrlich, ohne Zauberei):
//   1. Friday legt für die gewählte Funktion einen eigenen Arbeitsordner an
//      (~/Friday-Bearbeitung/<zweig>, ein git-Worktree von ~/Friday-Repo, frisch vom neuesten main).
//   2. Kevins Wunsch geht an Claude Code auf dem Mac („claude -p“, das gleiche Claude wie im Projekt),
//      das NUR in diesem Ordner Dateien lesen und ändern darf. Keine Befehle außer Prüfungen (node --check/--test).
//   3. Friday prüft die geänderten JavaScript-Dateien, zählt die Version hoch (nur letzte Zahl),
//      lädt den Zweig zu GitHub hoch und macht einen Pull-Request.
//   4. „Übernehmen“ (oder automatisch, wenn „Direkt live schalten“ an ist) mergt den PR in main
//      und startet das normale Update (mit Sicherung vorher und Rückfall, wenn Friday nicht startet).
//   Weitere Nachrichten im selben Modus arbeiten im selben Zweig weiter (Claude erinnert sich per --resume).
//
// Was fehlt, sagt Friday klar: kein Claude Code, kein ~/Friday-Repo oder keine GitHub-Anmeldung (gh)
// → Friday merkt den Wunsch als fertigen Auftragstext, den Kevin im Projekt-Chat an Claude geben kann.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { DATA_DIR } from "./config.js";
import { startUpdate } from "./updater.js";
import * as logbuch from "./logbuch.js";

const HOME = os.homedir();
const REPO = () => process.env.FRIDAY_BEARBEITUNG_REPO || path.join(HOME, "Friday-Repo");
const WERK = () => process.env.FRIDAY_BEARBEITUNG_WERK || path.join(HOME, "Friday-Bearbeitung");
const DATEI = () => path.join(DATA_DIR, "bearbeitung.json");
const CLAUDE_ZEIT_MS = Number(process.env.FRIDAY_BEARBEITUNG_ZEIT_MS) || 25 * 60 * 1000;
const MAX_NACHRICHTEN = 80;

// launchd startet Friday mit sehr kurzem PATH – darum die üblichen Orte selbst ergänzen.
const PFADE = [path.join(HOME, ".local", "bin"), path.join(HOME, ".claude", "local"), path.join(HOME, ".npm-global", "bin"), "/opt/homebrew/bin", "/usr/local/bin", "/usr/bin", "/bin", "/usr/sbin", "/sbin"];
function umgebung() {
  const env = { ...process.env, PATH: [...new Set([...PFADE, ...String(process.env.PATH || "").split(":").filter(Boolean)])].join(":") };
  // Wie überall bei Friday am Mac: ohne akzeptierte Xcode-Lizenz git der Command Line Tools nehmen.
  if (!env.DEVELOPER_DIR && fs.existsSync("/Library/Developer/CommandLineTools/usr/bin/git")) env.DEVELOPER_DIR = "/Library/Developer/CommandLineTools";
  env.GIT_TERMINAL_PROMPT = "0";
  return env;
}

export function findeBefehl(name, envName) {
  const fest = process.env[envName];
  if (fest) return fs.existsSync(fest) ? fest : null;
  for (const d of umgebung().PATH.split(":")) {
    const p = path.join(d, name);
    try { fs.accessSync(p, fs.constants.X_OK); return p; } catch { /* weiter */ }
  }
  return null;
}
const claudeBin = () => findeBefehl("claude", "FRIDAY_CLAUDE_BIN");
const ghBin = () => findeBefehl("gh", "FRIDAY_GH_BIN");
const gitBin = () => findeBefehl("git", "FRIDAY_GIT_BIN") || "git";

function lauf(cmd, args, { cwd, zeit = 120000, eingabe } = {}) {
  return new Promise((resolve) => {
    let out = "", err = "", fertig = false;
    let p;
    try { p = spawn(cmd, args, { cwd, env: umgebung(), stdio: ["pipe", "pipe", "pipe"] }); } catch (e) { resolve({ code: -1, out: "", err: e.message }); return; }
    const t = setTimeout(() => { if (!fertig) { try { p.kill("SIGTERM"); } catch { /* egal */ } } }, zeit);
    p.stdout.on("data", (d) => { out += d; if (out.length > 2e6) out = out.slice(-1e6); });
    p.stderr.on("data", (d) => { err += d; if (err.length > 2e5) err = err.slice(-1e5); });
    p.on("error", (e) => { err += e.message; });
    p.on("close", (code) => { fertig = true; clearTimeout(t); resolve({ code, out: out.trim(), err: err.trim() }); });
    if (eingabe != null) p.stdin.end(eingabe); else p.stdin.end();
  });
}
const git = (args, cwd, zeit) => lauf(gitBin(), args, { cwd, zeit });

// ---------- Zustand ----------
let zustand = null;
function lade() {
  if (zustand) return zustand;
  try { zustand = JSON.parse(fs.readFileSync(DATEI(), "utf8")); } catch { zustand = {}; }
  zustand.sitzung = zustand.sitzung || null;
  zustand.verlauf = Array.isArray(zustand.verlauf) ? zustand.verlauf : [];
  zustand.einstellungen = { direktLive: true, ...(zustand.einstellungen || {}) };
  // Nach einem Neustart läuft kein Claude mehr – hängende Aufträge ehrlich als abgebrochen markieren.
  const a = zustand.sitzung?.auftrag;
  if (a && (a.status === "laeuft" || a.status === "uebernimmt")) {
    const warUebernahme = a.status === "uebernimmt";
    a.status = "fehler";
    a.fehler = warUebernahme ? "Friday wurde neu gestartet, während übernommen wurde." : "Friday wurde neu gestartet, der Auftrag wurde unterbrochen. Schreib den Wunsch einfach nochmal.";
  }
  return zustand;
}
function speichere() {
  try {
    fs.mkdirSync(path.dirname(DATEI()), { recursive: true });
    const tmp = `${DATEI()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(zustand, null, 2));
    fs.renameSync(tmp, DATEI());
  } catch (e) { console.warn("Bearbeitungsmodus speichern:", e.message); }
}
export function _zuruecksetzen() { zustand = null; laufend = null; }

const jetzt = () => new Date().toISOString();
const kurz = (s, n) => { s = String(s ?? "").replace(/\s+/g, " ").trim(); return s.length > n ? `${s.slice(0, n - 1)}…` : s; };
function nachricht(rolle, text, extra = {}) {
  const s = zustand.sitzung;
  if (!s) return;
  s.nachrichten.push({ rolle, text: String(text).slice(0, 4000), at: jetzt(), ...extra });
  if (s.nachrichten.length > MAX_NACHRICHTEN) s.nachrichten.splice(0, s.nachrichten.length - MAX_NACHRICHTEN);
}
function schritt(text, prozent) {
  const a = zustand.sitzung?.auftrag;
  if (!a) return;
  a.schritt = kurz(text, 160);
  if (prozent != null) a.prozent = Math.max(a.prozent || 0, Math.min(99, Math.round(prozent)));
  a.schritte = [...(a.schritte || []), { text: a.schritt, at: jetzt() }].slice(-40);
  speichere();
}

// ---------- Was ist auf diesem Mac möglich? ----------
export async function bereitschaft() {
  const repo = REPO();
  const hatRepo = fs.existsSync(path.join(repo, ".git"));
  const c = claudeBin(), g = ghBin();
  const hinweise = [];
  if (!c) hinweise.push("Claude Code fehlt auf dem Mac. Einmal „Entwickler einrichten.command“ starten (installiert Claude Code und meldet dich an).");
  if (!hatRepo) hinweise.push(`Fridays Code-Ordner ${repo.replace(HOME, "~")} fehlt. „Entwickler einrichten.command“ legt ihn an.`);
  if (!g) hinweise.push("Die GitHub-Anmeldung (gh) fehlt. „Entwickler einrichten.command“ richtet sie ein.");
  return { claude: Boolean(c), repo: hatRepo, gh: Boolean(g), bereit: Boolean(c && hatRepo && g), hinweise };
}

// ---------- Sitzung ----------
const stempel = () => `${new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14)}${Math.random().toString(36).slice(2, 5)}`;
const slug = (s) => String(s || "funktion").toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30) || "funktion";

export function starte(funktion = {}) {
  lade();
  const name = kurz(funktion.name, 80);
  if (!name) return { error: "Welche Funktion willst du bearbeiten?" };
  if (laufend) return { error: "Claude arbeitet gerade noch am letzten Wunsch. Warte kurz oder brich ihn ab." };
  beendeIntern();
  zustand.sitzung = {
    id: `b${Date.now().toString(36)}`,
    funktion: { id: kurz(funktion.id, 80), name, modus: kurz(funktion.modus, 40), hinweis: kurz(funktion.hinweis, 200), oeffner: kurz(funktion.oeffner, 200) },
    start: jetzt(),
    zweig: `bearbeitung/${slug(name)}-${stempel()}`,
    ordner: null,
    pr: null,
    claudeSession: null,
    nachrichten: [],
    auftrag: null,
  };
  nachricht("friday", `Bearbeitungsmodus für „${name}“ ist an. Alles andere ist gesperrt. Probier die Funktion aus und schreib mir, was dir nicht gefällt – ich gebe es an Claude weiter.`);
  logbuch.eintragen({ bereich: "system", titel: `Bearbeitungsmodus: ${name}`, quelle: "bearbeitung" });
  speichere();
  return { ok: true, sitzung: zustand.sitzung };
}

function beendeIntern() {
  const s = zustand.sitzung;
  if (!s) return;
  zustand.verlauf.unshift({ id: s.id, funktion: s.funktion.name, start: s.start, ende: jetzt(), pr: s.pr, uebernommen: Boolean(s.auftrag?.status === "uebernommen"), wuensche: s.nachrichten.filter((n) => n.rolle === "kevin").length });
  zustand.verlauf = zustand.verlauf.slice(0, 30);
  zustand.sitzung = null;
}

export function beende() {
  lade();
  if (laufend) return { error: "Claude arbeitet gerade noch. Erst abbrechen oder warten." };
  const s = zustand.sitzung;
  const offenerPr = s?.pr && s.auftrag?.status !== "uebernommen" ? s.pr : null;
  beendeIntern();
  speichere();
  if (s?.ordner) entferneOrdner(s.ordner).catch(() => {});
  return { ok: true, offenerPr };
}

export function status() {
  lade();
  return { sitzung: zustand.sitzung, einstellungen: zustand.einstellungen, verlauf: zustand.verlauf.slice(0, 10), arbeitet: Boolean(laufend) };
}

export function einstellen(e = {}) {
  lade();
  if (typeof e.direktLive === "boolean") zustand.einstellungen.direktLive = e.direktLive;
  speichere();
  return { ok: true, einstellungen: zustand.einstellungen };
}

// ---------- Auftrag an Claude ----------
let laufend = null; // { proc, abgebrochen }

const REGELN = `Du arbeitest im Bearbeitungsmodus von F.R.Ai.D.A.Y (Kevins KI-Assistent, Node-Server in server/, Web-Oberfläche in dashboard/).
Kevin ist Einsteiger und hat die Funktion gerade selbst ausprobiert. Er schreibt dir Änderungswünsche direkt aus Friday heraus.
Regeln:
- Ändere NUR, was zur genannten Funktion gehört. Andere Funktionen nicht anfassen, nichts entfernen, was nicht zum Wunsch gehört.
- VERSION und dashboard/sw.js NICHT ändern (macht Friday selbst). Kein git commit, kein git push, keine Pakete installieren.
- Keine Schlüssel, Passwörter oder persönlichen Daten in Dateien schreiben.
- Prüfe geänderte JavaScript-Dateien mit „node --check <datei>“. Gibt es einen passenden Test (*.test.js), lass ihn mit „node --test <datei>“ laufen.
- Ist der Wunsch unklar oder technisch nicht machbar, ändere nichts und erkläre es kurz.
- Antworte am Ende auf Deutsch in 2 bis 4 kurzen, einfachen Sätzen ohne Fachwörter: was du geändert hast und wie Kevin es sieht.`;

function kontextText() {
  try {
    const l = logbuch.letzte({ anzahlMonate: 1, limit: 8 }).filter((e) => e.quelle !== "bearbeitung");
    if (!l.length) return "";
    return l.reverse().map((e) => `- ${e.at?.slice(11, 16) || ""} ${e.titel}${e.details ? `: ${kurz(e.details, 160)}` : ""}`).join("\n");
  } catch { return ""; }
}

function bauePrompt(s, text, kontext) {
  const f = s.funktion;
  const teile = [
    `Funktion, die Kevin bearbeitet: „${f.name}“${f.modus ? ` (Bereich ${f.modus})` : ""}.`,
    f.hinweis ? `Beschreibung: ${f.hinweis}` : "",
    f.oeffner ? `So wird sie im Dashboard geöffnet: ${f.oeffner} (Öffner aus dashboard/modi-daten.js – such darüber die zugehörigen Dateien).` : "",
    kontext ? `Was Kevin gerade in Friday gemacht hat (Logbuch, neueste zuletzt):\n${kontext}` : "",
    `Kevins Wunsch:\n${text}`,
  ];
  return teile.filter(Boolean).join("\n\n");
}

function werkzeugText(t) {
  const i = t?.input || {};
  const datei = (p) => String(p || "").split("/").slice(-2).join("/");
  switch (t?.name) {
    case "Read": return `liest ${datei(i.file_path)}`;
    case "Edit": case "MultiEdit": return `ändert ${datei(i.file_path)}`;
    case "Write": return `schreibt ${datei(i.file_path)}`;
    case "Grep": return `sucht „${kurz(i.pattern, 40)}“`;
    case "Glob": return `sucht Dateien ${kurz(i.pattern, 40)}`;
    case "Bash": return `prüft: ${kurz(i.command, 60)}`;
    case "TodoWrite": return "plant die Schritte";
    default: return t?.name ? `benutzt ${t.name}` : "arbeitet";
  }
}

function claudeLauf(s, prompt) {
  return new Promise((resolve) => {
    const args = ["-p", prompt, "--output-format", "stream-json", "--verbose", "--permission-mode", "acceptEdits",
      "--allowedTools", "Read,Edit,MultiEdit,Write,Glob,Grep,TodoWrite,Bash(node --check:*),Bash(node --test:*),Bash(git diff:*),Bash(git status:*)",
      "--disallowedTools", "WebFetch,WebSearch,Bash(git commit:*),Bash(git push:*),Bash(rm:*),Bash(curl:*)",
      "--append-system-prompt", REGELN];
    if (s.claudeSession) args.push("--resume", s.claudeSession);
    let p;
    try { p = spawn(claudeBin(), args, { cwd: s.ordner, env: umgebung(), stdio: ["ignore", "pipe", "pipe"] }); } catch (e) { resolve({ fehler: e.message }); return; }
    laufend = { proc: p, abgebrochen: false };
    let rest = "", err = "", ergebnis = null, letzterText = "", schritte = 0;
    const t = setTimeout(() => { try { p.kill("SIGTERM"); } catch { /* egal */ } }, CLAUDE_ZEIT_MS);
    p.stdout.on("data", (d) => {
      rest += d;
      let i;
      while ((i = rest.indexOf("\n")) >= 0) {
        const zeile = rest.slice(0, i).trim();
        rest = rest.slice(i + 1);
        if (!zeile) continue;
        let m; try { m = JSON.parse(zeile); } catch { continue; }
        if (m.session_id && !s.claudeSession) s.claudeSession = m.session_id;
        if (m.type === "assistant") {
          for (const b of m.message?.content || []) {
            if (b.type === "tool_use") { schritte++; schritt(`Claude ${werkzeugText(b)}`, 15 + Math.min(60, schritte * 3)); }
            else if (b.type === "text" && b.text?.trim()) letzterText = b.text.trim();
          }
        } else if (m.type === "result") {
          ergebnis = m;
          if (m.session_id) s.claudeSession = m.session_id;
        }
      }
    });
    p.stderr.on("data", (d) => { err += d; if (err.length > 20000) err = err.slice(-10000); });
    p.on("error", (e) => { err += e.message; });
    p.on("close", (code) => {
      clearTimeout(t);
      const abgebrochen = laufend?.abgebrochen;
      laufend = null;
      if (abgebrochen) return resolve({ abgebrochen: true });
      if (!ergebnis) return resolve({ fehler: kurz(err || `Claude Code hat sich ohne Ergebnis beendet (Code ${code}).`, 400) });
      if (ergebnis.is_error) return resolve({ fehler: kurz(ergebnis.result || err || "Claude meldet einen Fehler.", 400), text: letzterText });
      resolve({ text: String(ergebnis.result || letzterText || "").trim(), kosten: ergebnis.total_cost_usd });
    });
  });
}

// Version nach Kevins Regel: Bearbeitungen sind kleine Änderungen → nur die letzte Zahl.
export function naechstePatch(v) {
  const [a, b, c] = String(v || "0.0.0").trim().split(".").map((x) => parseInt(x, 10) || 0);
  return `${a}.${b}.${c + 1}`;
}

async function bereiteOrdner(s) {
  const repo = REPO();
  if (s.ordner && fs.existsSync(path.join(s.ordner, ".git"))) return null;
  schritt("Hole den neuesten Stand von GitHub", 5);
  const f = await git(["fetch", "--quiet", "origin", "main"], repo, 120000);
  if (f.code !== 0) return `GitHub ist gerade nicht erreichbar (${kurz(f.err, 160)}).`;
  fs.mkdirSync(WERK(), { recursive: true });
  const ordner = path.join(WERK(), s.zweig.replace(/[^a-zA-Z0-9-]+/g, "-"));
  await git(["worktree", "prune"], repo);
  const w = await git(["worktree", "add", "--quiet", "-B", s.zweig, ordner, "origin/main"], repo, 120000);
  if (w.code !== 0) return `Den Arbeitsordner konnte ich nicht anlegen (${kurz(w.err, 200)}).`;
  s.ordner = ordner;
  speichere();
  return null;
}

async function entferneOrdner(ordner) {
  const repo = REPO();
  await git(["worktree", "remove", "--force", ordner], repo);
  await git(["worktree", "prune"], repo);
}

async function identitaet(cwd) {
  const m = await git(["config", "user.email"], cwd);
  return m.out ? [] : ["-c", "user.name=Friday Bearbeitungsmodus", "-c", "user.email=friday@localhost"];
}

// Zweig auf den neuesten main bringen und Version/SW-Cache passend hochzählen.
async function aufMainBringen(s) {
  const o = s.ordner;
  const id = await identitaet(o);
  const f = await git(["fetch", "--quiet", "origin", "main"], o, 120000);
  if (f.code !== 0) return `GitHub ist gerade nicht erreichbar (${kurz(f.err, 160)}).`;
  const m = await git([...id, "merge", "--no-edit", "--quiet", "origin/main"], o, 120000);
  if (m.code !== 0) {
    // Konflikte nur in VERSION/sw.js sind harmlos (werden gleich neu gezählt) – alles andere ehrlich melden.
    const k = (await git(["diff", "--name-only", "--diff-filter=U"], o)).out.split("\n").filter(Boolean);
    const harmlos = k.length && k.every((d) => d === "VERSION" || d === "dashboard/sw.js");
    if (!harmlos) {
      await git(["merge", "--abort"], o);
      return `Deine Änderung passt nicht mehr zum neuesten Friday (Konflikt in ${k.join(", ") || "unbekannt"}). Verwirf sie und schreib den Wunsch nochmal.`;
    }
    await git(["checkout", "--theirs", "--", ...k], o);
    await git(["add", "--", ...k], o);
    const c = await git([...id, "commit", "--no-edit", "--quiet"], o);
    if (c.code !== 0) { await git(["merge", "--abort"], o); return `Zusammenführen ging nicht (${kurz(c.err || c.out, 200)}).`; }
  }
  const mainVersion = (await git(["show", "origin/main:VERSION"], o)).out.split("\n")[0].trim();
  const swMain = (await git(["show", "origin/main:dashboard/sw.js"], o)).out;
  const neu = naechstePatch(mainVersion);
  const vDatei = path.join(o, "VERSION");
  if (fs.readFileSync(vDatei, "utf8").trim() !== neu) fs.writeFileSync(vDatei, `${neu}\n`);
  const swDatei = path.join(o, "dashboard", "sw.js");
  const nr = Number((swMain.match(/friday-v(\d+)/) || [])[1]);
  if (nr && fs.existsSync(swDatei)) {
    const sw = fs.readFileSync(swDatei, "utf8");
    const soll = sw.replace(/friday-v\d+/, `friday-v${nr + 1}`);
    if (soll !== sw) fs.writeFileSync(swDatei, soll);
  }
  await git(["add", "VERSION", "dashboard/sw.js"], o);
  const d = await git(["diff", "--cached", "--quiet"], o);
  if (d.code !== 0) await git([...id, "commit", "--quiet", "-m", `Version ${neu} (Bearbeitungsmodus)`], o);
  s.version = neu;
  return null;
}

async function pruefeJs(o, dateien) {
  for (const d of dateien.filter((x) => /\.(c|m)?js$/.test(x))) {
    const voll = path.join(o, d);
    if (!fs.existsSync(voll)) continue;
    const r = await lauf(process.execPath, ["--check", voll], { cwd: o, zeit: 30000 });
    if (r.code !== 0) return `${d}: ${kurz(r.err.split("\n").slice(0, 4).join(" "), 300)}`;
  }
  return null;
}

async function hochladen(s, wunsch) {
  const o = s.ordner;
  const id = await identitaet(o);
  await git(["add", "-A"], o);
  const dateien = (await git(["diff", "--cached", "--name-only"], o)).out.split("\n").map((z) => z.trim()).filter(Boolean);
  if (!dateien.length) return { nichts: true };
  schritt("Prüfe die geänderten Dateien", 80);
  const kaputt = await pruefeJs(o, dateien);
  if (kaputt) { await git(["reset", "--quiet"], o); return { fehler: `Die Änderung hat einen Fehler und wird nicht hochgeladen: ${kaputt}. Schreib Claude einfach, dass es den Fehler beheben soll.` }; }
  const c = await git([...id, "commit", "--quiet", "-m", `Bearbeitungsmodus ${s.funktion.name}: ${kurz(wunsch, 60)}`, "-m", `Kevins Wunsch: ${kurz(wunsch, 600)}`], o);
  if (c.code !== 0) return { fehler: `Speichern ging nicht (${kurz(c.err || c.out, 200)}).` };
  schritt("Bringe den Stand auf das neueste Friday", 85);
  const m = await aufMainBringen(s);
  if (m) return { fehler: m };
  schritt("Lade zu GitHub hoch", 90);
  const p = await git(["push", "--quiet", "-u", "origin", `HEAD:${s.zweig}`], o, 180000);
  if (p.code !== 0) return { fehler: `Hochladen zu GitHub ging nicht (${kurz(p.err, 200)}).` };
  if (!s.pr) {
    schritt("Lege den Pull-Request an", 95);
    const body = [
      `Aus Fridays Bearbeitungsmodus (Funktion: **${s.funktion.name}**).`,
      "",
      `Kevins Wunsch: ${wunsch}`,
      "",
      "Umgesetzt von Claude Code auf Kevins Mac, geprüft mit node --check. Version nur letzte Zahl hochgezählt.",
    ].join("\n");
    const r = await lauf(ghBin(), ["pr", "create", "--base", "main", "--head", s.zweig, "--title", `v${s.version}: ${s.funktion.name} – ${kurz(wunsch, 60)}`, "--body", body], { cwd: o, zeit: 60000 });
    const url = (r.out.match(/https:\/\/github\.com\/\S+\/pull\/\d+/) || [])[0];
    if (!url) return { fehler: `Der Pull-Request ging nicht (${kurz(r.err || r.out, 200)}). Der Zweig ${s.zweig} liegt aber auf GitHub.` };
    s.pr = { url, nummer: Number(url.split("/").pop()) };
  }
  const stat = await git(["diff", "--stat", "origin/main...HEAD"], o);
  return { dateien, stat: stat.out.split("\n").slice(-1)[0] || "" };
}

export function nachrichtSenden(text, { kontext = "" } = {}) {
  lade();
  const s = zustand.sitzung;
  text = String(text || "").trim().slice(0, 3000);
  if (!s) return { error: "Der Bearbeitungsmodus ist nicht an." };
  if (!text) return { error: "Schreib, was geändert werden soll." };
  if (laufend || s.auftrag?.status === "laeuft" || s.auftrag?.status === "uebernimmt") return { error: "Claude arbeitet gerade noch am letzten Wunsch." };
  nachricht("kevin", text);
  s.auftrag = { status: "laeuft", wunsch: text, start: jetzt(), prozent: 2, schritt: "Starte", schritte: [] };
  speichere();
  arbeite(s, text, String(kontext || "").slice(0, 1500)).catch((e) => {
    if (zustand.sitzung !== s) return;
    s.auftrag.status = "fehler"; s.auftrag.fehler = kurz(e.message, 300);
    nachricht("friday", `Das hat nicht geklappt: ${s.auftrag.fehler}`, { fehler: true });
    speichere();
  });
  return { ok: true, sitzung: s };
}

async function arbeite(s, text, kontextVomDashboard) {
  const a = s.auftrag;
  const b = await bereitschaft();
  if (!b.bereit) {
    a.status = "fehler";
    a.fehler = b.hinweise.join(" ");
    a.auftragText = `${bauePrompt(s, text, kontextText())}`;
    nachricht("friday", `Direkt umsetzen geht auf diesem Mac noch nicht: ${a.fehler} Ich habe dir den Auftrag als Text vorbereitet – den kannst du im Projekt-Chat an Claude schicken.`, { fehler: true, auftragText: a.auftragText });
    speichere();
    return;
  }
  const f = await bereiteOrdner(s);
  if (f) throw new Error(f);
  schritt("Claude liest sich in die Funktion ein", 12);
  const kontext = [kontextVomDashboard, kontextText()].filter(Boolean).join("\n");
  const r = await claudeLauf(s, bauePrompt(s, text, kontext));
  if (zustand.sitzung !== s) return;
  if (r.abgebrochen) {
    a.status = "abgebrochen";
    await git(["checkout", "--", "."], s.ordner); await git(["clean", "-fd"], s.ordner);
    nachricht("friday", "Abgebrochen. Ich habe die halbfertigen Änderungen verworfen.");
    speichere();
    return;
  }
  if (r.fehler) {
    a.status = "fehler"; a.fehler = r.fehler;
    nachricht("friday", `Claude kam nicht durch: ${r.fehler}`, { fehler: true });
    speichere();
    return;
  }
  if (r.text) nachricht("claude", r.text);
  const h = await hochladen(s, text);
  if (h.nichts) {
    a.status = "fertig"; a.ende = jetzt(); a.prozent = 100; a.nichts = true;
    nachricht("friday", "Claude hat diesmal nichts geändert. Schreib genauer, was anders sein soll.");
    speichere();
    return;
  }
  if (h.fehler) {
    a.status = "fehler"; a.fehler = h.fehler;
    nachricht("friday", h.fehler, { fehler: true });
    speichere();
    return;
  }
  a.status = "fertig"; a.ende = jetzt(); a.prozent = 100; a.dateien = h.dateien; a.stat = h.stat;
  logbuch.eintragen({ bereich: "system", titel: `Bearbeitung ${s.funktion.name}: ${kurz(text, 80)}`, details: `${h.dateien.join(", ")} · ${s.pr?.url || ""}`, quelle: "bearbeitung" });
  speichere();
  if (zustand.einstellungen.direktLive) {
    nachricht("friday", `Fertig (${h.dateien.length} Datei${h.dateien.length === 1 ? "" : "en"}). Ich schalte es jetzt live – Friday lädt gleich neu.`);
    speichere();
    await uebernehmen();
  } else {
    nachricht("friday", `Fertig (${h.dateien.length} Datei${h.dateien.length === 1 ? "" : "en"}). Drück „Übernehmen“, dann ist es in Friday – oder schreib, was noch anders sein soll.`);
    speichere();
  }
}

export function abbrechen() {
  lade();
  if (!laufend) return { error: "Gerade läuft nichts." };
  laufend.abgebrochen = true;
  try { laufend.proc.kill("SIGTERM"); } catch { /* egal */ }
  return { ok: true };
}

export async function uebernehmen() {
  lade();
  const s = zustand.sitzung;
  if (!s?.pr) return { error: "Es gibt noch keine fertige Änderung zum Übernehmen." };
  if (laufend) return { error: "Claude arbeitet gerade noch." };
  if (s.auftrag?.status === "uebernimmt") return { error: "Läuft schon." };
  const vorher = s.auftrag?.status;
  s.auftrag = { ...(s.auftrag || {}), status: "uebernimmt", schritt: "Übernehme", prozent: 92 };
  speichere();
  const zurueck = (text) => { s.auftrag.status = vorher === "uebernommen" ? "fertig" : (vorher || "fertig"); nachricht("friday", text, { fehler: true }); speichere(); return { error: text }; };
  // Falls main inzwischen weiter ist: nachziehen, Version neu zählen, hochladen.
  const m = await aufMainBringen(s);
  if (m) return zurueck(m);
  const p = await git(["push", "--quiet", "origin", `HEAD:${s.zweig}`], s.ordner, 180000);
  if (p.code !== 0) return zurueck(`Hochladen ging nicht (${kurz(p.err, 200)}).`);
  schritt("Übernehme in Friday (merge)", 95);
  const r = await lauf(ghBin(), ["pr", "merge", String(s.pr.nummer), "--squash", "--delete-branch"], { cwd: REPO(), zeit: 90000 });
  if (r.code !== 0 && !/already merged|bereits/i.test(r.err)) return zurueck(`GitHub hat das Übernehmen abgelehnt (${kurz(r.err || r.out, 220)}).`);
  s.auftrag.status = "uebernommen";
  s.auftrag.prozent = 100;
  const pr = s.pr;
  logbuch.eintragen({ bereich: "system", titel: `Bearbeitung übernommen: ${s.funktion.name} (v${s.version})`, details: pr.url, quelle: "bearbeitung" });
  // Neue Wünsche danach starten einen frischen Zweig vom neuen main.
  const alterOrdner = s.ordner;
  s.zweig = `bearbeitung/${slug(s.funktion.name)}-${stempel()}`;
  s.ordner = null; s.pr = null; s.claudeSessionAlt = s.claudeSession;
  const u = process.env.FRIDAY_BEARBEITUNG_KEIN_UPDATE === "1" ? { error: "Update im Test aus." } : startUpdate();
  nachricht("friday", u.error ? `Ist auf GitHub übernommen (v${s.version}). Das Update konnte ich nicht starten: ${u.error} Drück in den Einstellungen auf „Jetzt installieren“.` : `Übernommen (v${s.version}). Das Update läuft – Friday startet gleich neu, danach siehst du die Änderung. Gefällt es dir nicht, schreib einfach weiter.`, { pr: pr.url });
  speichere();
  entferneOrdner(alterOrdner).catch(() => {});
  return { ok: true, version: s.version, update: !u.error, pr };
}

export async function verwerfen() {
  lade();
  const s = zustand.sitzung;
  if (!s) return { error: "Der Bearbeitungsmodus ist nicht an." };
  if (laufend) return { error: "Claude arbeitet gerade noch. Erst abbrechen." };
  if (s.pr) {
    await lauf(ghBin(), ["pr", "close", String(s.pr.nummer), "--delete-branch"], { cwd: REPO(), zeit: 60000 });
  }
  if (s.ordner) await entferneOrdner(s.ordner).catch(() => {});
  s.zweig = `bearbeitung/${slug(s.funktion.name)}-${stempel()}`;
  s.ordner = null; s.pr = null; s.claudeSession = null;
  s.auftrag = null;
  nachricht("friday", "Verworfen. Friday bleibt, wie es war. Du kannst neu anfangen.");
  speichere();
  return { ok: true };
}

export function bearbeitungRouten(app, asyncRoute) {
  app.get("/api/bearbeitung", asyncRoute(async (req, res) => res.json({ ...status(), bereit: await bereitschaft() })));
  app.post("/api/bearbeitung/start", (req, res) => { const r = starte(req.body?.funktion || {}); res.status(r.error ? 400 : 200).json(r); });
  app.post("/api/bearbeitung/nachricht", (req, res) => { const r = nachrichtSenden(req.body?.text, { kontext: req.body?.kontext }); res.status(r.error ? 400 : 200).json(r); });
  app.post("/api/bearbeitung/abbrechen", (req, res) => { const r = abbrechen(); res.status(r.error ? 400 : 200).json(r); });
  app.post("/api/bearbeitung/uebernehmen", asyncRoute(async (req, res) => { const r = await uebernehmen(); res.status(r.error ? 400 : 200).json(r); }));
  app.post("/api/bearbeitung/verwerfen", asyncRoute(async (req, res) => { const r = await verwerfen(); res.status(r.error ? 400 : 200).json(r); }));
  app.post("/api/bearbeitung/ende", (req, res) => { const r = beende(); res.status(r.error ? 400 : 200).json(r); });
  app.post("/api/bearbeitung/einstellungen", (req, res) => res.json(einstellen(req.body || {})));
}
