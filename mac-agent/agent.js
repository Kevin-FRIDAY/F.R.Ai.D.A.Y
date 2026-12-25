// F.R.Ai.D.A.Y Mac-Agent: Fridays "Hände" auf dem Mac.
// Führt nur die fest eingebauten Aktionen aus, niemals beliebige Befehle.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFile, spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";
import WebSocket from "ws";
import { macheSteuerung } from "./steuerung.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const envFile = path.join(here, ".env");
const fileEnv = fs.existsSync(envFile) ? parseEnv(fs.readFileSync(envFile, "utf8")) : {};
const env = (name, fallback) => (fileEnv[name] ?? process.env[name] ?? "").trim() || fallback;

const SERVER_URL = env("SERVER_URL", "ws://127.0.0.1:3000/agent");
const AGENT_TOKEN = env("AGENT_TOKEN", "");
const MUSIC_APP = env("MUSIC_APP", "Music");
const SAY_VOICE = env("SAY_VOICE", "Anna");

if (!AGENT_TOKEN) {
  console.error("AGENT_TOKEN fehlt in mac-agent/.env");
  process.exit(1);
}

function run(cmd, args, timeout = 15000) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { timeout, maxBuffer: 20 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) {
        // Verständliche Fehlermeldung statt des ganzen AppleScript-Textes.
        let text = stderr?.trim();
        if (!text && err.killed) text = `Zeitüberschreitung nach ${Math.round(timeout / 1000)} s (fragt der Mac vielleicht nach einer Erlaubnis? Systemeinstellungen → Datenschutz & Sicherheit → Automation)`;
        if (!text) text = `${cmd} ist fehlgeschlagen (Code ${err.code ?? "?"})`;
        reject(new Error(text.replace(/\s+/g, " ").slice(0, 300)));
      }
      else resolve(stdout.trim());
    });
  });
}

// AppleScript mit Argumenten: Texte werden als argv übergeben, nie in den Code eingesetzt.
function osa(script, ...args) {
  return run("osascript", ["-e", `on run argv\n${script}\nend run`, ...args.map(String)]);
}

const blenderLaeufe = new Map(); // v8.4.0: Schlüssel vom Server → Blender-Ordner (für blender_stand)
const LEISE_AKTIONEN = new Set(["system_info", "blender_stand"]);

// ---------- Dateisuche (v1.176.0) ----------
// Merkt sich, was find_file gefunden hat. Öffnen/Holen geht NUR für diese Pfade.
const gefunden = new Set();
const HOME = os.homedir();
function dateiSichtbar(p) {
  if (!p || !p.startsWith("/")) return false;
  // Versteckte Ordner, Programm-Interna und Caches nicht anzeigen.
  if (/\/\.[^/]/.test(p) || p.includes("/node_modules/")) return false;
  if (p.startsWith(`${HOME}/Library/`) && !p.startsWith(`${HOME}/Library/Mobile Documents/`) && !p.startsWith(`${HOME}/Library/CloudStorage/`)) return false;
  if (/^\/(System|private|Library|usr|bin|sbin|opt)\//.test(p)) return false;
  return true;
}
function gefundenerPfad(value) {
  const p = path.resolve(String(value || ""));
  if (!gefunden.has(p)) throw new Error("Diese Datei kam nicht aus der Suche. Bitte zuerst suchen.");
  if (!fs.existsSync(p)) throw new Error("Die Datei gibt es nicht mehr");
  return p;
}

const clampVolume = (v) => Math.max(0, Math.min(100, Math.round(Number(v) || 0)));

// ---------- Apple Kalender & Erinnerungen ----------
// Der Server schickt die Wünsche als JSON im Feld "value". Texte gehen als argv an AppleScript, nie in den Code.
// Zeiten kommen als Sekunden ab heute 0:00 Uhr (Ortszeit des Macs) zurück, so gibt es keine Probleme mit Datumsformaten.
const RS = String.fromCharCode(30), US = String.fromCharCode(31);
const jsonVal = (v) => { try { return JSON.parse(v || "{}") || {}; } catch { return {}; } };
// "Tage:Sekunden" (siehe AS_SEK) oder einfache Zahl → Sekunden
const sekZahl = (x) => { const m = String(x ?? "").trim().match(/^(-?\d+):(-?\d+)$/); return m ? Number(m[1]) * 86400 + Number(m[2]) : Number(String(x ?? "").replace(",", ".")); };
const zahl = (v, min, max, std) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : std; };
const zeilen = (out) => String(out || "").split(RS).filter((z) => z.length).map((z) => z.split(US));

// Liefert ein AppleScript-Datum aus Jahr/Monat/Tag/Stunde/Minute (argv-Positionen ab "start").
const AS_DATUM = `
on machDatum(y, mo, dd, h, mi)
  set d to current date
  set day of d to 1
  set year of d to y
  set month of d to mo
  set day of d to dd
  set time of d to (h * 3600 + mi * 60)
  return d
end machDatum`;

// AppleScript-Ganzzahlen reichen nur bis 2^29 (~17 Jahre in Sekunden). Darüber käme "-1,003968E+9" heraus
// (deutsches Komma, gerundet). Darum Tage und Rest getrennt: "Tage:Sekunden".
const AS_SEK = `
on sek(x)
  set tg to x div 86400
  set r to (x - tg * 86400) as integer
  return (tg as integer as text) & ":" & (r as text)
end sek`;

const KALENDER_TERMINE = `${AS_SEK}
on run argv
  set vonTag to (item 1 of argv) as integer
  set anzTage to (item 2 of argv) as integer
  set nurKal to item 3 of argv
  set basis to current date
  set time of basis to 0
  set d1 to basis + vonTag * days
  set d2 to d1 + anzTage * days
  set RS to character id 30
  set US to character id 31
  set out to ""
  tell application "Calendar"
    repeat with c in calendars
      set cn to name of c
      if nurKal is "" or nurKal is cn then
        try
          set ns to summary of every event of c
          set ss to start date of every event of c
          set es to end date of every event of c
          set ads to allday event of every event of c
          set rcs to recurrence of every event of c
          repeat with i from 1 to count of ns
            set s to item i of ss
            set rc to item i of rcs
            if rc is missing value then set rc to ""
            if s < d2 and ((item i of es) > d1 or rc is not "") then
              set n to item i of ns
              if n is missing value then set n to ""
              set out to out & n & US & my sek(s - basis) & US & my sek((item i of es) - basis) & US & ((item i of ads) as text) & US & cn & US & rc & RS
            end if
          end repeat
        end try
      end if
    end repeat
  end tell
  return out
end run`;

const KALENDER_NEU = `${AS_DATUM}
on run argv
  set t to item 1 of argv
  set d to machDatum((item 2 of argv) as integer, (item 3 of argv) as integer, (item 4 of argv) as integer, (item 5 of argv) as integer, (item 6 of argv) as integer)
  set dauer to (item 7 of argv) as integer
  set ganz to ((item 8 of argv) is "1")
  set kn to item 9 of argv
  set ort to item 10 of argv
  tell application "Calendar"
    set k to missing value
    if kn is not "" then
      try
        set k to first calendar whose name is kn
      end try
    end if
    if k is missing value then
      repeat with c in calendars
        try
          if writable of c then
            set k to c
            exit repeat
          end if
        end try
      end repeat
    end if
    if k is missing value then error "Kein beschreibbarer Kalender gefunden."
    if ganz then
      set e2 to d + 1 * days
    else
      set e2 to d + dauer * minutes
    end if
    set ev to make new event at end of events of k with properties {summary:t, start date:d, end date:e2, allday event:ganz}
    if ort is not "" then set location of ev to ort
    return name of k
  end tell
end run`;

const KALENDER_NAMEN = `
on run argv
  set RS to character id 30
  set out to ""
  tell application "Calendar"
    repeat with c in calendars
      set w to false
      try
        set w to writable of c
      end try
      if w then set out to out & (name of c) & RS
    end repeat
  end tell
  return out
end run`;

const ERINNERUNGEN_LISTE = `${AS_SEK}
on run argv
  set basis to current date
  set time of basis to 0
  set RS to character id 30
  set US to character id 31
  set out to ""
  tell application "Reminders"
    repeat with l in lists
      set ln to name of l
      try
        set ns to name of (every reminder of l whose completed is false)
        set ds to due date of (every reminder of l whose completed is false)
        repeat with i from 1 to count of ns
          set dd to item i of ds
          if dd is missing value then
            set dt to ""
          else
            set dt to my sek(dd - basis)
          end if
          set out to out & (item i of ns) & US & dt & US & ln & RS
        end repeat
      end try
    end repeat
  end tell
  return out
end run`;

const ERINNERUNGEN_NEU = `${AS_DATUM}
on run argv
  set t to item 1 of argv
  set mitZeit to ((item 2 of argv) is "1")
  set ln to item 8 of argv
  tell application "Reminders"
    set l to missing value
    if ln is not "" then
      try
        set l to first list whose name is ln
      end try
    end if
    if l is missing value then
      try
        set l to default list
      on error
        set l to first list
      end try
    end if
    if mitZeit then
      set d to my machDatum((item 3 of argv) as integer, (item 4 of argv) as integer, (item 5 of argv) as integer, (item 6 of argv) as integer, (item 7 of argv) as integer)
      make new reminder at end of reminders of l with properties {name:t, due date:d}
    else
      make new reminder at end of reminders of l with properties {name:t}
    end if
    return name of l
  end tell
end run`;

const ERINNERUNG_ERLEDIGT = `
on run argv
  set t to item 1 of argv
  tell application "Reminders"
    set r to first reminder whose name is t and completed is false
    set completed of r to true
  end tell
  return "ok"
end run`;

// ---------- Nachrichten (iMessage/SMS) & FaceTime ----------
// Empfänger und Text kommen als argv, nie in den Code. Erst iMessage, sonst SMS übers iPhone (SMS-Weiterleitung).
const NACHRICHT_SENDEN = `
on run argv
  set ziel to item 1 of argv
  set txt to item 2 of argv
  tell application "Messages"
    try
      set svc to 1st account whose service type = iMessage
      send txt to participant ziel of svc
      return "iMessage"
    on error e1
      try
        set svc to 1st account whose service type = SMS
        send txt to participant ziel of svc
        return "SMS"
      on error
        error e1
      end try
    end try
  end tell
end run`;
const zielOk = (s) => /^\+\d{5,16}$/.test(s) || /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,24}$/i.test(s);

// Läuft Kalender/Erinnerungen/Nachrichten gerade nicht, meldet macOS "-600 Das Programm läuft nicht".
// Dann das Programm unsichtbar im Hintergrund starten und es einmal neu versuchen.
const laeuftNicht = (err) => /\(-600\)|läuft nicht|isn.t running|not running/i.test(String(err?.message || ""));
async function appStarten(name) {
  try { await run("open", ["-gj", "-a", name], 8000); } catch { return; }
  for (let i = 0; i < 20; i++) {
    try { await run("pgrep", ["-x", name], 2000); await new Promise((r) => setTimeout(r, 600)); return; } catch { /* noch nicht da */ }
    await new Promise((r) => setTimeout(r, 300));
  }
}
async function osaFile(script, args, timeout) {
  const los = () => run("osascript", ["-e", script, ...args.map(String)], timeout);
  try {
    return await los();
  } catch (err) {
    const app = script.match(/tell application "([^"]+)"/)?.[1];
    if (!app || !laeuftNicht(err)) throw err;
    await appStarten(app);
    return los();
  }
}
const zeitArgs = (z) => (z = z || {}, [zahl(z.y, 2000, 2100, 2026), zahl(z.m, 1, 12, 1), zahl(z.d, 1, 31, 1), zahl(z.h, 0, 23, 9), zahl(z.mi, 0, 59, 0)]);


// ---------- v3.0.0: Kalender schnell über EventKit (JavaScript for Automation) ----------
// v9.3.0: wie run(), mit zusätzlichen Umgebungsvariablen (FreeCAD bekommt seine Pfade so).
function runEnv(cmd, args, timeout, env) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { timeout, maxBuffer: 40 * 1024 * 1024, env: { ...process.env, ...env } }, (err, stdout, stderr) => {
      if (err && !String(stdout).includes("FRIDAY_JSON")) reject(new Error(String(stderr || err.message).replace(/\s+/g, " ").slice(-300)));
      else resolve(String(stdout).trim());
    });
  });
}
// Nur Ordner direkt unter ~/Friday-Archiv/Blender (dort legt blender_bau jeden Bau ab).
function archivOrdner(value) {
  const wurzel = fs.realpathSync(path.join(HOME, "Friday-Archiv", "Blender"));
  let ordner;
  try { ordner = fs.realpathSync(String(value || "")); } catch { throw new Error("Archiv-Ordner nicht gefunden."); }
  if (path.dirname(ordner) !== wurzel) throw new Error("Ungültiger Archiv-Ordner.");
  return ordner;
}
const godotApp = () => ["/Applications/Godot.app", path.join(HOME, "Applications", "Godot.app")].find((a) => fs.existsSync(path.join(a, "Contents", "MacOS", "Godot"))) || null;

// Liefert dieselbe Form wie das AppleScript (Sekunden ab heute 0:00), Wiederholungen sind schon aufgelöst.
// Gibt null zurück, wenn macOS keinen vollen Lese-Zugriff erlaubt → dann AppleScript.
const KALENDER_EVENTKIT = `
ObjC.import("EventKit");
function run(argv) {
  var von = parseInt(argv[0], 10) || 0, tage = parseInt(argv[1], 10) || 1, nurKal = argv[2] || "";
  var st = $.EKEventStore.authorizationStatusForEntityType(0);
  if (Number(st) !== 3) return JSON.stringify({ ok: false, status: Number(st) });
  var store = $.EKEventStore.alloc.init;
  var b = new Date(); b.setHours(0, 0, 0, 0);
  var basis = b.getTime() / 1000;
  var d1 = $.NSDate.dateWithTimeIntervalSince1970(basis + von * 86400);
  var d2 = $.NSDate.dateWithTimeIntervalSince1970(basis + (von + tage) * 86400 + 3600);
  var evs = store.eventsMatchingPredicate(store.predicateForEventsWithStartDateEndDateCalendars(d1, d2, $()));
  var out = [];
  for (var i = 0; i < evs.count; i++) {
    var e = evs.objectAtIndex(i);
    var kal = ObjC.unwrap(e.calendar.title) || "";
    if (nurKal && kal !== nurKal) continue;
    out.push({ titel: ObjC.unwrap(e.title) || "", s: Math.round(e.startDate.timeIntervalSince1970 - basis), e: Math.round(e.endDate.timeIntervalSince1970 - basis), ganz: !!e.allDay, kal: kal, rrule: "", ort: ObjC.unwrap(e.location) || "" });
  }
  return JSON.stringify({ ok: true, termine: out });
}`;
// v13.4.0: Alle Kalender mit ihrem Konto (z. B. "Google", "iCloud"), damit Friday sieht, ob ein Google-Kalender da ist.
// EKSourceType: 0 lokal, 1 Exchange, 2 CalDAV (Google/iCloud …), 3 MobileMe/iCloud, 4 abonniert, 5 Geburtstage.
const KALENDER_KONTEN = `
ObjC.import("EventKit");
function run() {
  var st = $.EKEventStore.authorizationStatusForEntityType(0);
  if (Number(st) !== 3) return JSON.stringify({ ok: false, status: Number(st) });
  var store = $.EKEventStore.alloc.init;
  var ks = store.calendarsForEntityType(0), out = [];
  for (var i = 0; i < ks.count; i++) {
    var c = ks.objectAtIndex(i), q = c.source;
    out.push({ name: ObjC.unwrap(c.title) || "", konto: q ? (ObjC.unwrap(q.title) || "") : "", typ: q ? Number(q.sourceType) : -1, schreibbar: !!c.allowsContentModifications });
  }
  return JSON.stringify({ ok: true, kalender: out });
}`;
let eventkitAus = 0;
async function kalenderSchnell(v) {
  if (Date.now() < eventkitAus) return null;
  const out = await run("osascript", ["-l", "JavaScript", "-e", KALENDER_EVENTKIT, String(zahl(v.von, -400, 400, 0)), String(zahl(v.tage, 1, 62, 1)), String(v.kalender || "").slice(0, 80)], 15000);
  const j = JSON.parse(out);
  if (!j.ok) { eventkitAus = Date.now() + 30 * 60_000; return null; } // kein Zugriff: eine halbe Stunde nicht erneut versuchen
  return j.termine;
}

// ---------- v1.134.0: Apple Notizen, Kontakte, Musik (Idee aus OpenJarvis) ----------
// Wie beim Kalender: Texte gehen als argv an AppleScript, nie in den Code. Zeiten als Sekunden ab heute 0:00.
const NOTIZEN_LISTE = `${AS_SEK}
on run argv
  set RS to character id 30
  set US to character id 31
  set basis to current date
  set time of basis to 0
  set out to ""
  tell application "Notes"
    set ns to name of every note
    set ids to id of every note
    set ds to modification date of every note
    repeat with i from 1 to count of ns
      set out to out & (item i of ns) & US & (item i of ids) & US & my sek((item i of ds) - basis) & RS
    end repeat
  end tell
  return out
end run`;

const NOTIZEN_SUCHEN = `${AS_SEK}
on run argv
  set q to item 1 of argv
  set RS to character id 30
  set US to character id 31
  set basis to current date
  set time of basis to 0
  set out to ""
  set n to 0
  tell application "Notes"
    try
      set treffer to (every note whose plaintext contains q)
    on error
      set treffer to (every note whose name contains q)
    end try
    repeat with nt in treffer
      set n to n + 1
      if n > 15 then exit repeat
      set t to plaintext of nt
      if (length of t) > 1500 then set t to text 1 thru 1500 of t
      set out to out & (name of nt) & US & (id of nt) & US & my sek((modification date of nt) - basis) & US & t & RS
    end repeat
  end tell
  return out
end run`;

const NOTIZ_LESEN = `
on run argv
  set nid to item 1 of argv
  tell application "Notes"
    set nt to note id nid
    set t to plaintext of nt
    if (length of t) > 20000 then set t to text 1 thru 20000 of t
    return (name of nt) & (character id 31) & t
  end tell
end run`;

const NOTIZ_NEU = `
on run argv
  set b to item 1 of argv
  set fn to item 2 of argv
  tell application "Notes"
    set ziel to missing value
    if fn is not "" then
      try
        set ziel to folder fn
      end try
    end if
    if ziel is missing value then set ziel to default folder of default account
    set nt to make new note at ziel with properties {body:b}
    return (name of ziel)
  end tell
end run`;

const KONTAKTE_SUCHEN = `
on run argv
  set q to item 1 of argv
  set RS to character id 30
  set US to character id 31
  set GS to character id 29
  set out to ""
  set n to 0
  tell application "Contacts"
    try
      set treffer to (every person whose name contains q or nickname contains q or organization contains q)
    on error
      set treffer to (every person whose name contains q)
    end try
    repeat with p in treffer
      set n to n + 1
      if n > 12 then exit repeat
      set tel to ""
      repeat with x in phones of p
        set tel to tel & (label of x as text) & ": " & (value of x) & GS
      end repeat
      set em to ""
      repeat with x in emails of p
        set em to em & (value of x) & GS
      end repeat
      set gb to ""
      try
        set d to birth date of p
        if d is not missing value then set gb to ((year of d) as text) & "-" & ((month of d as integer) as text) & "-" & ((day of d) as text)
      end try
      set org to ""
      try
        set org to organization of p
        if org is missing value then set org to ""
      end try
      set nn to ""
      try
        set nn to nickname of p
        if nn is missing value then set nn to ""
      end try
      set out to out & (name of p) & US & tel & US & em & US & gb & US & org & US & nn & RS
    end repeat
  end tell
  return out
end run`;

const KONTAKTE_GEBURTSTAGE = `
on run argv
  set RS to character id 30
  set US to character id 31
  set out to ""
  tell application "Contacts"
    set ps to (every person whose birth date is not missing value)
    repeat with p in ps
      set d to birth date of p
      set out to out & (name of p) & US & ((year of d) as text) & "-" & ((month of d as integer) as text) & "-" & ((day of d) as text) & RS
    end repeat
  end tell
  return out
end run`;

const MUSIK_STATUS = `
on run argv
  set US to character id 31
  if not (application "Music" is running) then return "stopped"
  tell application "Music"
    set zustand to player state as text
    if zustand is "stopped" then return zustand
    set t to current track
    return zustand & US & (name of t) & US & (artist of t) & US & (album of t) & US & ((shuffle enabled) as text)
  end tell
end run`;

const MUSIK_PLAYLISTS = `
on run argv
  set RS to character id 30
  set out to ""
  tell application "Music"
    repeat with p in (every user playlist)
      set out to out & (name of p) & RS
    end repeat
  end tell
  return out
end run`;

const MUSIK_PLAYLIST_SPIELEN = `
on run argv
  set q to item 1 of argv
  tell application "Music"
    set ps to (every user playlist whose name is q)
    if (count of ps) is 0 then set ps to (every user playlist whose name contains q)
    if (count of ps) is 0 then error "Keine Playlist mit diesem Namen"
    set p to item 1 of ps
    play p
    return name of p
  end tell
end run`;

const MUSIK_SUCHEN_SPIELEN = `
on run argv
  set q to item 1 of argv
  set RS to character id 30
  set US to character id 31
  tell application "Music"
    set ts to search playlist "Library" for q
    if (count of ts) is 0 then error "Nichts in deiner Musik gefunden"
    play item 1 of ts
    set out to ""
    set n to 0
    repeat with t in ts
      set n to n + 1
      if n > 8 then exit repeat
      set out to out & (name of t) & US & (artist of t) & RS
    end repeat
    return out
  end tell
end run`;

const MUSIK_ZUFALL = `
on run argv
  tell application "Music"
    set shuffle enabled to ((item 1 of argv) is "1")
    return (shuffle enabled) as text
  end tell
end run`;

// ---------- v1.139.0: App-Zentrale (Fotos, Kurzbefehle, Google Drive, OneDrive) ----------
const FOTOS_INFO = `
on run argv
  set RS to (ASCII character 30)
  tell application "Photos"
    set n to count of media items
    set out to (n as text) & RS
    set i to 0
    repeat with a in albums
      set i to i + 1
      if i > 40 then exit repeat
      set out to out & (name of a) & RS
    end repeat
  end tell
  return out
end run`;
// Google Drive und OneDrive legen ihre Ordner auf dem Mac unter ~/Library/CloudStorage ab (ältere Versionen direkt im Home-Ordner).
function cloudWurzeln(dienst) {
  const home = os.homedir();
  const cs = path.join(home, "Library", "CloudStorage");
  const muster = dienst === "onedrive" ? /^OneDrive/i : /^GoogleDrive/i;
  const alt = dienst === "onedrive" ? ["OneDrive"] : ["Google Drive", "My Drive"];
  const liste = [];
  try { for (const n of fs.readdirSync(cs)) if (muster.test(n)) liste.push(path.join(cs, n)); } catch { /* Ordner fehlt */ }
  for (const n of alt) { const p = path.join(home, n); try { if (fs.statSync(p).isDirectory()) liste.push(p); } catch { /* fehlt */ } }
  return liste;
}
function neuesteDateien(wurzel, max = 15) {
  const dateien = [];
  let geprueft = 0;
  const gehe = (dir, tiefe) => {
    if (tiefe > 3 || geprueft > 3000) return;
    let eintraege = [];
    try { eintraege = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of eintraege) {
      if (e.name.startsWith(".") || ++geprueft > 3000) continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) gehe(p, tiefe + 1);
      else if (e.isFile()) { try { const st = fs.statSync(p); dateien.push({ name: e.name, ordner: path.relative(wurzel, dir) || "", groesse: st.size, geaendert: st.mtimeMs }); } catch { /* weg */ } }
    }
  };
  gehe(wurzel, 0);
  return dateien.sort((a, b) => b.geaendert - a.geaendert).slice(0, max);
}
async function kurzbefehlNamen() {
  const out = await run("shortcuts", ["list"], 20000);
  return out.split("\n").map((z) => z.trim()).filter(Boolean);
}

const htmlEsc = (s) => String(s || "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// ---------- Friday 3D-Engine (v2.6.0) ----------
// Erkennen installierter 3D-Programme, Aufgaben als überwachte Hintergrund-Jobs, Installation nur aus fester Liste.
const WERKSTATT = path.resolve(process.env.FRIDAY_WERKSTATT_DIR || path.join(HOME, "Friday-Werkstatt"));
const CAD_PY = path.join(HOME, "miniforge3", "envs", "friday-cad", "bin", "python");
const BREW = ["/opt/homebrew/bin/brew", "/usr/local/bin/brew"].find((p) => fs.existsSync(p));
const CONDA = path.join(HOME, "miniforge3", "bin", "conda");
const E3D_INSTALL = {
  cask: new Set(["blender", "freecad", "openscad@snapshot", "prusaslicer", "ultimaker-cura", "meshlab", "godot", "solvespace", "ltspice", "kicad", "paraview", "cloudcompare"]),
  conda: { rechenkern: ["calculix", "gmsh", "python-gmsh", "trimesh", "pymeshlab"] },
};
const e3dJobs = new Map();
let e3dSeq = 0;
function e3dProjekt(id) {
  if (!/^[a-z0-9-]{3,60}$/.test(String(id || ""))) throw new Error("Ungültiges Projekt.");
  const p = path.join(WERKSTATT, "Projekte", String(id));
  if (!fs.existsSync(path.join(p, "plan.json"))) throw new Error("Projekt nicht gefunden.");
  return p;
}
function e3dStart(cmd, args, { env = {}, cwd, json = true, timeout = 30 * 60000 } = {}) {
  const id = `e3d-${Date.now().toString(36)}-${++e3dSeq}`;
  const job = { id, status: "laeuft", start: Date.now(), ausgabe: "", ergebnis: null };
  e3dJobs.set(id, job);
  const kind = spawn(cmd, args, { cwd, env: { ...process.env, ...env, PATH: `/opt/homebrew/bin:/usr/local/bin:${process.env.PATH || ""}` } });
  const timer = setTimeout(() => { try { kind.kill("SIGKILL"); } catch { /* weg */ } }, timeout);
  const lies = (d) => { job.ausgabe = (job.ausgabe + d.toString()).slice(-200000); };
  kind.stdout.on("data", lies); kind.stderr.on("data", lies);
  kind.on("error", (e) => { job.status = "fehler"; job.error = e.message; clearTimeout(timer); });
  kind.on("close", (code) => {
    clearTimeout(timer);
    job.dauer_s = Math.round((Date.now() - job.start) / 100) / 10;
    if (json) {
      const zeilen = job.ausgabe.split("\n").map((z) => z.replace(/^.*FRIDAY_JSON/, "")).filter((z) => z.trim().startsWith("{"));
      try { job.ergebnis = JSON.parse(zeilen[zeilen.length - 1]); } catch { job.ergebnis = null; }
    }
    job.status = code === 0 && (!json || job.ergebnis?.ok) ? "fertig" : "fehler";
    if (job.status === "fehler") job.error = job.ergebnis?.error || job.error || job.ausgabe.trim().split("\n").slice(-3).join(" ").slice(0, 400) || `Code ${code}`;
    // Fertige Jobs nach einer Stunde vergessen.
    setTimeout(() => e3dJobs.delete(id), 3600000);
  });
  return id;
}
function e3dApps(wurzeln, tiefe = 4) {
  const apps = [];
  const geh = (dir, t) => {
    if (t < 0 || apps.length > 3000) return;
    let eintraege = [];
    try { eintraege = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of eintraege) {
      if (!e.isDirectory()) continue;
      const p = path.join(dir, e.name);
      if (e.name.endsWith(".app")) apps.push({ name: e.name, pfad: p });
      else if (!e.name.startsWith(".")) geh(p, t - 1);
    }
  };
  for (const w of wurzeln) geh(w, tiefe);
  return apps;
}
async function e3dVersion(app) {
  for (const key of ["CFBundleShortVersionString", "CFBundleVersion"]) {
    try { const v = await run("/usr/bin/plutil", ["-extract", key, "raw", path.join(app, "Contents", "Info.plist")], 5000); if (v) return v.slice(0, 40); } catch { /* nächster */ }
  }
  return null;
}

const actions = {
  async open_app({ value }) {
    await run("open", ["-a", value]);
    return `${value} geöffnet`;
  },
  async quit_app({ value }) {
    await osa('tell application (item 1 of argv) to quit', value);
    return `${value} beendet`;
  },
  async open_url({ value }) {
    if (!/^https?:\/\//i.test(value)) throw new Error("Nur http- und https-Links erlaubt");
    await run("open", [value]);
    return "Link geöffnet";
  },
  // v6.10.0 Beamer: Friday-Beamer-Seite von selbst auf dem zweiten Bildschirm (Beamer) im Vollbild öffnen.
  // Nur die eigene Friday-Seite auf diesem Mac (127.0.0.1/localhost). Chrome bevorzugt (eigenes Profil,
  // Kiosk-Vollbild genau auf dem Beamer), sonst Safari-Fenster auf den Beamer schieben.
  async beamer_oeffnen({ value }) {
    if (!/^http:\/\/(127\.0\.0\.1|localhost):\d{2,5}\/beamer\.html(#c=[a-f0-9]{16,64})?$/.test(value)) throw new Error("Nur die Friday-Beamer-Seite");
    const JXA = `ObjC.import("AppKit"); const s = $.NSScreen.screens; const h = s.objectAtIndex(0).frame.size.height; const o = [];
      for (let i = 0; i < s.count; i++) { const f = s.objectAtIndex(i).frame; o.push({ x: f.origin.x, y: h - (f.origin.y + f.size.height), w: f.size.width, h: f.size.height }); }
      JSON.stringify(o);`;
    let schirme = [];
    try { schirme = JSON.parse(await run("osascript", ["-l", "JavaScript", "-e", JXA], 8000)); } catch { /* unten */ }
    if (schirme.length < 2) return { geoeffnet: false, grund: "kein_zweiter_bildschirm", bildschirme: schirme.length };
    const b = schirme.slice(1).sort((a, c) => c.w * c.h - a.w * a.h)[0]; // erster Nicht-Haupt-Bildschirm (größter)
    const chrome = ["/Applications/Google Chrome.app", path.join(HOME, "Applications/Google Chrome.app")].find((a) => fs.existsSync(a));
    if (chrome) {
      const profil = path.join(HOME, "Library/Application Support/Friday-Beamer-Chrome");
      // Altes Beamer-Fenster schließen, damit nicht zwei übereinander liegen.
      try { await run("pkill", ["-f", "Friday-Beamer-Chrome"], 4000); await new Promise((r) => setTimeout(r, 800)); } catch { /* lief nicht */ }
      await run("open", ["-na", chrome, "--args", `--user-data-dir=${profil}`, "--no-first-run", "--no-default-browser-check",
        `--window-position=${Math.round(b.x)},${Math.round(b.y)}`, `--window-size=${Math.round(b.w)},${Math.round(b.h)}`,
        "--kiosk", "--autoplay-policy=no-user-gesture-required", `--app=${value}`], 15000);
      return { geoeffnet: true, browser: "Chrome", bildschirm: `${Math.round(b.w)}×${Math.round(b.h)}` };
    }
    await osa(`tell application "Safari"
  activate
  make new document with properties {URL:(item 1 of argv)}
  delay 1
  set bounds of front window to {(item 2 of argv) as integer, (item 3 of argv) as integer, (item 4 of argv) as integer, (item 5 of argv) as integer}
end tell
try
  delay 0.5
  tell application "System Events" to keystroke "f" using {control down, command down}
end try`, value, Math.round(b.x), Math.round(b.y), Math.round(b.x + b.w), Math.round(b.y + b.h));
    return { geoeffnet: true, browser: "Safari", bildschirm: `${Math.round(b.w)}×${Math.round(b.h)}` };
  },
  async volume_set({ value }) {
    await osa("set volume output volume (item 1 of argv as integer)", clampVolume(value));
    return `Lautstärke ${clampVolume(value)} %`;
  },
  async volume_up() {
    await osa("set volume output volume ((output volume of (get volume settings)) + 10)");
    return "Lauter";
  },
  async volume_down() {
    await osa("set volume output volume ((output volume of (get volume settings)) - 10)");
    return "Leiser";
  },
  async mute() {
    await osa("set volume output muted (not (output muted of (get volume settings)))");
    return "Ton umgeschaltet";
  },
  async music_play_pause() {
    await osa("tell application (item 1 of argv) to playpause", MUSIC_APP);
    return "Musik umgeschaltet";
  },
  async music_next() {
    await osa("tell application (item 1 of argv) to next track", MUSIC_APP);
    return "Nächster Titel";
  },
  async music_previous() {
    await osa("tell application (item 1 of argv) to previous track", MUSIC_APP);
    return "Vorheriger Titel";
  },
  async say({ value }) {
    await run("say", ["-v", SAY_VOICE, String(value).slice(0, 1000)], 60000);
    return "Gesagt";
  },
  async notify({ value }) {
    await osa('display notification (item 1 of argv) with title "F.R.Ai.D.A.Y"', String(value).slice(0, 300));
    return "Mitteilung gezeigt";
  },
  async lock_screen() {
    await osa('tell application "System Events" to keystroke "q" using {control down, command down}');
    return "Mac gesperrt";
  },
  async sleep_display() {
    await run("pmset", ["displaysleepnow"]);
    return "Bildschirm aus";
  },
  async battery() {
    return await run("pmset", ["-g", "batt"]);
  },
  async system_info() {
    const info = {};
    try {
      const b = await run("pmset", ["-g", "batt"]);
      info.akku = Number(b.match(/(\d+)%/)?.[1] ?? null);
      info.akku_laedt = /AC Power|charging/i.test(b) && !/discharging/i.test(b);
    } catch { /* egal */ }
    try {
      const cores = os.cpus().length || 1;
      info.cpu_prozent = Math.min(100, Math.round((os.loadavg()[0] / cores) * 100));
      info.kerne = cores;
    } catch { /* egal */ }
    try {
      const pm = await run("top", ["-l", "1", "-n", "0"]);
      const m = pm.match(/PhysMem:\s*([\d.]+)([MG])\s*used.*?([\d.]+)([MG])\s*unused/i);
      const toGb = (n, u) => (u.toUpperCase() === "G" ? +n : +n / 1024);
      const totalGb = os.totalmem() / 1e9;
      const used = m ? toGb(m[1], m[2]) : (os.totalmem() - os.freemem()) / 1e9;
      info.ram_benutzt_gb = Math.round(used * 10) / 10;
      info.ram_gesamt_gb = Math.round(totalGb * 10) / 10;
      info.ram_prozent = Math.round((used / totalGb) * 100);
    } catch { /* egal */ }
    try {
      const d = await run("df", ["-k", "/"]);
      const parts = d.split("\n")[1].split(/\s+/);
      const totalGb = +parts[1] / 1048576, usedGb = +parts[2] / 1048576;
      info.disk_benutzt_gb = Math.round(usedGb);
      info.disk_gesamt_gb = Math.round(totalGb);
      info.disk_prozent = Math.round((usedGb / totalGb) * 100);
    } catch { /* egal */ }
    try {
      const ifs = os.networkInterfaces();
      let ip = "";
      for (const arr of Object.values(ifs)) for (const a of arr) if (a.family === "IPv4" && !a.internal) ip = a.address;
      let ssid = "";
      try { const w = await run("/System/Library/PrivateFrameworks/Apple80211.framework/Versions/Current/Resources/airport", ["-I"]); ssid = w.match(/ SSID: (.+)/)?.[1]?.trim() || ""; } catch { /* egal */ }
      info.netzwerk = ssid || (ip ? "Verbunden" : "Getrennt");
      info.ip = ip;
    } catch { /* egal */ }
    try {
      const t = await run("pmset", ["-g", "therm"]);
      const limit = Number(t.match(/CPU_Speed_Limit\s*=\s*(\d+)/)?.[1] ?? 100);
      info.temp = limit >= 100 ? "normal" : limit >= 60 ? "erhöht" : "heiß";
    } catch { info.temp = "normal"; }
    // Aktive Programme (nach CPU)
    try {
      const ps = await run("ps", ["-arcwwwxo", "comm,%cpu"]);
      const seen = new Set(); const apps = [];
      for (const line of ps.split("\n").slice(1)) {
        const m = line.trim().match(/^(.+?)\s+([\d.]+)$/);
        if (!m) continue;
        let name = m[1].trim(); const cpu = Math.round(+m[2]);
        if (/^(kernel_task|WindowServer|launchd|ps|top|loginwindow|coreaudiod|hidd)$/i.test(name)) continue;
        name = name.replace(/\.app$/i, "");
        if (seen.has(name)) continue; seen.add(name);
        apps.push({ name, cpu });
        if (apps.length >= 5) break;
      }
      info.prozesse = apps;
    } catch { /* egal */ }
    return info;
  },
  async dark_mode_toggle() {
    await osa('tell application "System Events" to tell appearance preferences to set dark mode to not dark mode');
    return "Design umgeschaltet";
  },
  async find_file({ value }) {
    const q = String(value).trim().slice(0, 200);
    if (!q) return "Nichts gefunden";
    let out = await run("mdfind", ["-name", q], 25000);
    let files = out.split("\n").filter(dateiSichtbar);
    // v1.176.0: Mehrere Wörter ("Sushi for you Lohnabrechnungen") → jedes Wort muss im Namen vorkommen, egal in welcher Reihenfolge.
    const woerter = q.split(/\s+/).filter((w) => w.length > 1).slice(0, 6);
    if (!files.length && woerter.length > 1) {
      const abfrage = woerter.map((w) => `kMDItemFSName == "*${w.replace(/["\\*]/g, "")}*"cd`).join(" && ");
      out = await run("mdfind", [abfrage], 25000);
      files = out.split("\n").filter(dateiSichtbar);
    }
    files = files.slice(0, 15);
    for (const f of files) gefunden.add(f);
    while (gefunden.size > 300) gefunden.delete(gefunden.values().next().value);
    return files.length ? files.join("\n") : "Nichts gefunden";
  },
  // v1.176.0: Gefundene Datei öffnen / im Finder zeigen / ans Dashboard schicken.
  // Nur Dateien, die find_file vorher selbst gefunden hat – nie beliebige Pfade.
  async datei_oeffnen({ value }) {
    const p = gefundenerPfad(value);
    await run("open", [p], 15000);
    return "Geöffnet";
  },
  async datei_zeigen({ value }) {
    const p = gefundenerPfad(value);
    await run("open", ["-R", p], 15000);
    return "Im Finder gezeigt";
  },
  async datei_holen({ value }) {
    const p = gefundenerPfad(value);
    const st = fs.statSync(p);
    if (!st.isFile()) throw new Error("Das ist ein Ordner, keine Datei");
    if (st.size > 10 * 1024 * 1024) throw new Error("Die Datei ist zu groß für die Übertragung (über 10 MB)");
    return { daten: fs.readFileSync(p).toString("base64"), groesse: st.size };
  },
  async kalender_termine({ value }) {
    const v = jsonVal(value);
    // v3.0.0: Erst der schnelle Weg über EventKit (unter 1 s). Nur wenn macOS dafür keinen vollen
    // Kalender-Zugriff gibt, der langsame Weg über die Kalender-App (kann 30–60 s dauern).
    const schnell = await kalenderSchnell(v).catch(() => null);
    if (schnell) return { termine: schnell, weg: "eventkit" };
    const out = await osaFile(KALENDER_TERMINE, [zahl(v.von, -400, 400, 0), zahl(v.tage, 1, 62, 1), String(v.kalender || "").slice(0, 80)], 110000);
    return { termine: zeilen(out).map(([titel, s, e, ganz, kal, rrule]) => ({ titel, s: sekZahl(s), e: sekZahl(e), ganz: ganz === "true", kal, rrule: rrule || "" })) };
  },
  async kalender_neu({ value }) {
    const v = jsonVal(value);
    const titel = String(v.titel || "").trim().slice(0, 200);
    if (!titel) throw new Error("Termin ohne Titel");
    const kal = await osaFile(KALENDER_NEU, [titel, ...zeitArgs(v.zeit), zahl(v.dauer, 5, 1440, 60), v.ganztag ? "1" : "0", String(v.kalender || "").slice(0, 80), String(v.ort || "").slice(0, 120)], 30000);
    return { kalender: kal };
  },
  async kalender_namen() {
    const out = await osaFile(KALENDER_NAMEN, [], 20000);
    return { kalender: zeilen(out).map((z) => z[0]) };
  },
  async kalender_konten() {
    const out = await run("osascript", ["-l", "JavaScript", "-e", KALENDER_KONTEN], 15000).catch(() => "");
    const j = (() => { try { return JSON.parse(out); } catch { return null; } })();
    if (j?.ok) return { kalender: j.kalender, weg: "eventkit" };
    // Ohne vollen Kalender-Zugriff: nur die Namen (Konto unbekannt)
    const namen = await osaFile(KALENDER_NAMEN, [], 20000);
    return { kalender: zeilen(namen).map((z) => ({ name: z[0], konto: "", typ: -1, schreibbar: true })), weg: "applescript" };
  },
  async erinnerungen_liste() {
    const out = await osaFile(ERINNERUNGEN_LISTE, [], 45000);
    return { erinnerungen: zeilen(out).map(([titel, faellig, liste]) => ({ titel, faellig: faellig === "" || faellig == null ? null : sekZahl(faellig), liste })) };
  },
  async erinnerungen_neu({ value }) {
    const v = jsonVal(value);
    const titel = String(v.titel || "").trim().slice(0, 200);
    if (!titel) throw new Error("Erinnerung ohne Text");
    const liste = await osaFile(ERINNERUNGEN_NEU, [titel, v.zeit ? "1" : "0", ...zeitArgs(v.zeit), String(v.liste || "").slice(0, 80)], 30000);
    return { liste };
  },
  async erinnerungen_erledigt({ value }) {
    const titel = String(jsonVal(value).titel || "").slice(0, 200);
    if (!titel) throw new Error("Welche Erinnerung?");
    await osaFile(ERINNERUNG_ERLEDIGT, [titel], 30000);
    return "Erledigt";
  },
  async nachricht_senden({ value }) {
    const v = jsonVal(value);
    const an = String(v.an || "").trim();
    const text = String(v.text || "").trim().slice(0, 2000);
    if (!zielOk(an)) throw new Error("Ungültige Nummer");
    if (!text) throw new Error("Leere Nachricht");
    const weg = await osaFile(NACHRICHT_SENDEN, [an, text], 25000);
    return { weg: weg || "iMessage" };
  },
  async anruf_starten({ value }) {
    const an = String(jsonVal(value).an || "").trim();
    if (!zielOk(an)) throw new Error("Ungültige Nummer");
    await run("open", [`facetime-audio://${encodeURIComponent(an).replace(/%2B/g, "+").replace(/%40/g, "@")}`]);
    return "Anruf gestartet";
  },
  // v1.134.0: Apple Notizen
  async notizen_liste({ value }) {
    const v = jsonVal(value);
    const out = await osaFile(NOTIZEN_LISTE, [], 60000);
    const alle = zeilen(out).map(([name, id, s]) => ({ name, id, s: sekZahl(s) }));
    alle.sort((a, b) => b.s - a.s);
    return { notizen: alle.slice(0, zahl(v.anzahl, 1, 200, 30)), gesamt: alle.length };
  },
  async notizen_suchen({ value }) {
    const q = String(jsonVal(value).text || "").trim().slice(0, 100);
    if (!q) throw new Error("Wonach soll ich suchen?");
    const out = await osaFile(NOTIZEN_SUCHEN, [q], 60000);
    return { notizen: zeilen(out).map(([name, id, s, text]) => ({ name, id, s: sekZahl(s), text })) };
  },
  async notiz_lesen({ value }) {
    const id = String(jsonVal(value).id || "");
    if (!/^x-coredata:\/\//.test(id)) throw new Error("Ungültige Notiz");
    const out = await osaFile(NOTIZ_LESEN, [id], 30000);
    const [name, ...rest] = out.split(US);
    return { name, text: rest.join(US) };
  },
  async notiz_neu({ value }) {
    const v = jsonVal(value);
    const titel = String(v.titel || "").trim().slice(0, 200);
    const text = String(v.text || "").trim().slice(0, 20000);
    if (!titel && !text) throw new Error("Leere Notiz");
    const body = `<div><h1>${htmlEsc(titel || text.split("\n")[0].slice(0, 60))}</h1></div>${text.split("\n").map((z) => `<div>${htmlEsc(z) || "<br>"}</div>`).join("")}`;
    const ordner = await osaFile(NOTIZ_NEU, [body, String(v.ordner || "").slice(0, 80)], 30000);
    return { ordner };
  },
  // v1.134.0: Apple Kontakte
  async kontakte_suchen({ value }) {
    const q = String(jsonVal(value).name || "").trim().slice(0, 80);
    if (!q) throw new Error("Wen soll ich suchen?");
    const GS = String.fromCharCode(29);
    const out = await osaFile(KONTAKTE_SUCHEN, [q], 45000);
    return { kontakte: zeilen(out).map(([name, tel, em, gb, org, spitz]) => ({ name, telefon: String(tel || "").split(GS).filter(Boolean), email: String(em || "").split(GS).filter(Boolean), geburtstag: gb || "", firma: org || "", spitzname: spitz || "" })) };
  },
  async kontakte_geburtstage() {
    const out = await osaFile(KONTAKTE_GEBURTSTAGE, [], 60000);
    return { geburtstage: zeilen(out).map(([name, gb]) => ({ name, geburtstag: gb })) };
  },
  // v1.134.0: Apple Musik (Music-App)
  async musik_status() {
    const out = await osaFile(MUSIK_STATUS, [], 15000);
    const [zustand, titel, kuenstler, album, zufall] = out.split(US);
    return { zustand, titel: titel || "", kuenstler: kuenstler || "", album: album || "", zufall: zufall === "true" };
  },
  async musik_playlists() {
    const out = await osaFile(MUSIK_PLAYLISTS, [], 30000);
    return { playlists: out.split(RS).filter(Boolean) };
  },
  async musik_playlist({ value }) {
    const q = String(jsonVal(value).name || "").trim().slice(0, 100);
    if (!q) throw new Error("Welche Playlist?");
    return { playlist: await osaFile(MUSIK_PLAYLIST_SPIELEN, [q], 30000) };
  },
  async musik_suchen({ value }) {
    const q = String(jsonVal(value).text || "").trim().slice(0, 100);
    if (!q) throw new Error("Was soll ich spielen?");
    const out = await osaFile(MUSIK_SUCHEN_SPIELEN, [q], 45000);
    return { titel: zeilen(out).map(([name, kuenstler]) => ({ name, kuenstler })) };
  },
  async fotos_info() {
    const teile = String(await osaFile(FOTOS_INFO, [], 90000)).split(RS).filter((x) => x.length);
    return { anzahl: Number(teile[0]) || 0, alben: teile.slice(1) };
  },
  async kurzbefehle_liste() {
    const namen = await kurzbefehlNamen();
    return { kurzbefehle: namen.slice(0, 300), gesamt: namen.length };
  },
  async kurzbefehl_ausfuehren({ value }) {
    const name = String(jsonVal(value).name || "").trim();
    if (!name) throw new Error("Welcher Kurzbefehl?");
    // Nur Kurzbefehle, die es wirklich gibt (kein beliebiger Text an die Kommandozeile).
    if (!(await kurzbefehlNamen()).includes(name)) throw new Error(`Den Kurzbefehl „${name}“ gibt es auf dem Mac nicht.`);
    const out = await run("shortcuts", ["run", name], 120000);
    return { name, ausgabe: String(out || "").slice(0, 2000) };
  },
  async cloud_ordner({ value }) {
    const dienst = jsonVal(value).dienst === "onedrive" ? "onedrive" : "gdrive";
    const wurzeln = cloudWurzeln(dienst);
    if (!wurzeln.length) return { gefunden: false, ordner: [], dateien: [] };
    return { gefunden: true, ordner: wurzeln.map((w) => path.basename(w)), dateien: neuesteDateien(wurzeln[0]) };
  },
  async cloud_oeffnen({ value }) {
    const dienst = jsonVal(value).dienst === "onedrive" ? "onedrive" : "gdrive";
    const w = cloudWurzeln(dienst)[0];
    if (!w) throw new Error(dienst === "onedrive" ? "OneDrive ist auf diesem Mac nicht eingerichtet." : "Google Drive ist auf diesem Mac nicht eingerichtet.");
    await run("open", [w]);
    return { geoeffnet: path.basename(w) };
  },
  async musik_zufall({ value }) {
    const an = jsonVal(value).an !== false;
    return { zufall: (await osaFile(MUSIK_ZUFALL, [an ? "1" : "0"], 15000)) === "true" };
  },
  // Friday CAD: ausschließlich validierte JSON-Baupläne an den lokalen CadQuery/OCCT-Kern.
  async cad_export({ value }) {
    let plan;
    try { plan = JSON.parse(String(value || "")); } catch { throw new Error("Ungültiger CAD-Bauplan."); }
    if (!plan || !Array.isArray(plan.schritte)) throw new Error("Der Bauplan enthält keine CAD-Bauabschnitte.");
    const count = plan.schritte.reduce((n, s) => n + (Array.isArray(s.teile) ? s.teile.length : 0), 0);
    if (!count || count > 1200) throw new Error("Der CAD-Bauplan muss 1 bis 1200 Bauteile enthalten.");
    const python = path.join(HOME, "miniforge3", "envs", "friday-cad", "bin", "python");
    if (!fs.existsSync(python)) throw new Error("CadQuery fehlt. Einmal mac-agent/cad/install.command ausführen.");
    const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "friday-cad-"));
    const input = path.join(dir, "plan.json");
    try {
      await fs.promises.writeFile(input, JSON.stringify(plan), { mode: 0o600 });
      const script = path.join(here, "cad", "worker.py");
      const out = await run(python, [script, input], 180000);
      const result = JSON.parse(out);
      if (!result.ok) throw new Error(result.error || "CAD-Export fehlgeschlagen.");
      return result;
    } finally {
      await fs.promises.rm(dir, { recursive: true, force: true });
    }
  },
  // v7.3.0 Friday baut mit Blender: Werkstatt-Bauplan → Blender-Szene mit Materialien, Licht, Kamera →
  // Bild (JPG) + GLB + .blend in ~/Friday-Archiv/Blender/<Datum>-<Titel>/. Nur JSON-Daten, kein Code aus dem Plan.
  async blender_bau({ value }) {
    let plan;
    try { plan = JSON.parse(String(value || "")); } catch { throw new Error("Ungültiger Bauplan."); }
    if (!plan || !Array.isArray(plan.schritte)) throw new Error("Der Bauplan enthält keine Bauabschnitte.");
    // v8.4.0: statt Bauteilen ein echtes 3D-Modell aus Fridays Bibliothek (nur Dateien unter ~/Friday-Modelle)
    let glb = null;
    if (plan.glb) {
      const wurzel = path.join(HOME, "Friday-Modelle");
      try { glb = fs.realpathSync(String(plan.glb)); } catch { throw new Error("Das 3D-Modell liegt nicht mehr in der Bibliothek."); }
      if (!fs.existsSync(wurzel) || !glb.startsWith(fs.realpathSync(wurzel) + path.sep) || !/\.glb$/i.test(glb)) throw new Error("Ungültige Modell-Datei.");
    }
    const count = plan.schritte.reduce((n, s) => n + (Array.isArray(s.teile) ? s.teile.length : 0), 0);
    if (!glb && (!count || count > 3000)) throw new Error("Der Bauplan muss 1 bis 3000 Bauteile enthalten.");
    const app = ["/Applications/Blender.app", path.join(HOME, "Applications", "Blender.app")].find((a) => fs.existsSync(path.join(a, "Contents", "MacOS", "Blender")));
    if (!app) throw new Error("Blender ist nicht installiert (Werkstatt → 3D-Engine → Blender installieren).");
    const stempel = new Date().toISOString().slice(0, 16).replace(/[T:]/g, "-");
    const slug = String(plan.titel || "bau").toLowerCase().replace(/[^a-z0-9äöüß]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "bau";
    const ziel = path.join(HOME, "Friday-Archiv", "Blender", `${stempel}-${slug}`);
    await fs.promises.mkdir(ziel, { recursive: true });
    const schluessel = String(plan.schluessel || "").replace(/[^a-z0-9-]/gi, "").slice(0, 40);
    if (schluessel) { blenderLaeufe.set(schluessel, ziel); while (blenderLaeufe.size > 20) blenderLaeufe.delete(blenderLaeufe.keys().next().value); }
    const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "friday-blender-"));
    const input = path.join(dir, "plan.json");
    try {
      const kennzahlen = (Array.isArray(plan.kennzahlen) ? plan.kennzahlen : []).slice(0, 10).map((k) => ({ label: String(k?.label || "").slice(0, 30), wert: String(k?.wert || "").slice(0, 40) }));
      await fs.promises.writeFile(input, JSON.stringify({ titel: plan.titel, bauwerk: Boolean(plan.bauwerk), kennzahlen, schritte: glb ? [] : plan.schritte, ...(glb ? { glb, laenge: Number(plan.laenge) || 0 } : {}) }), { mode: 0o600 });
      // Blaupause + ein Bild pro Bauschritt + Endbild: bis zu 15 Minuten bei großen Bauten
      const out = await run(path.join(app, "Contents", "MacOS", "Blender"), ["-b", "--factory-startup", "--python", path.join(here, "cad", "blender_bau.py"), "--", input, ziel], 900000);
      const zeile = out.split("\n").reverse().find((z) => z.includes("FRIDAY_JSON"));
      if (!zeile) throw new Error("Blender hat kein Ergebnis gemeldet.");
      const erg = JSON.parse(zeile.slice(zeile.indexOf("FRIDAY_JSON") + 11));
      if (!erg.ok) throw new Error(erg.error || "Blender-Bau fehlgeschlagen.");
      const bild = erg.bild && fs.existsSync(erg.bild) ? (await fs.promises.readFile(erg.bild)).toString("base64") : null;
      return { programm: erg.programm, engine: erg.engine, teile: erg.teile, dauer_s: erg.dauer_s, ordner: ziel, dateien: (erg.dateien || []).map((d) => ({ name: path.basename(d.pfad), format: d.format })), fehler: erg.fehler || [], bild_b64: bild, bilder: (erg.bilder || []).length };
    } finally {
      await fs.promises.rm(dir, { recursive: true, force: true });
    }
  },
  // v8.4.0: Was hat Blender schon gezeichnet? Liefert die Bilder ab Nummer "ab" (Blaupause, Schritte, Endbild),
  // höchstens 3 pro Abfrage, damit eine Nachricht klein bleibt. value = {"schluessel": "...", "ab": 0}
  async blender_stand({ value }) {
    let anfrage;
    try { anfrage = JSON.parse(String(value || "{}")); } catch { throw new Error("Ungültige Anfrage."); }
    const ziel = blenderLaeufe.get(String(anfrage.schluessel || ""));
    if (!ziel) return { bilder: [], fertig: false, unbekannt: true };
    let stand;
    try { stand = JSON.parse(await fs.promises.readFile(path.join(ziel, "stand.json"), "utf8")); } catch { return { bilder: [], fertig: false }; }
    const ab = Math.max(0, Number(anfrage.ab) || 0);
    const bilder = [];
    for (const b of (stand.bilder || []).filter((x) => x.nr >= ab).slice(0, 3)) {
      const datei = path.resolve(ziel, String(b.datei || ""));
      if (!datei.startsWith(ziel + path.sep) || !fs.existsSync(datei)) continue;
      bilder.push({ nr: b.nr, art: b.art, titel: String(b.titel || "").slice(0, 120), teile: b.teile || null, b64: (await fs.promises.readFile(datei)).toString("base64") });
    }
    const gesamt = (stand.bilder || []).length;
    return { bilder, gesamt, fertig: Boolean(stand.fertig) && ab + bilder.length >= gesamt };
  },
  // v8.4.0 Bauvideo: Blender animiert den fertigen Bau (Teil für Teil, Kran, Funken, Untertitel) → MP4.
  // value = Ordner aus blender_bau; nur Ordner unter ~/Friday-Archiv/Blender sind erlaubt.
  async blender_video({ value }) {
    const wurzel = fs.realpathSync(path.join(HOME, "Friday-Archiv", "Blender"));
    let ordner;
    try { ordner = fs.realpathSync(String(value || "")); } catch { throw new Error("Blender-Ordner nicht gefunden."); }
    if (path.dirname(ordner) !== wurzel) throw new Error("Ungültiger Blender-Ordner.");
    const blend = fs.readdirSync(ordner).find((d) => d.endsWith(".blend"));
    if (!blend) throw new Error("In dem Ordner liegt keine Blender-Datei.");
    const app = ["/Applications/Blender.app", path.join(HOME, "Applications", "Blender.app")].find((a) => fs.existsSync(path.join(a, "Contents", "MacOS", "Blender")));
    if (!app) throw new Error("Blender ist nicht installiert.");
    const video = path.join(ordner, blend.replace(/\.blend$/, "-bau.mp4"));
    const out = await run(path.join(app, "Contents", "MacOS", "Blender"), ["-b", path.join(ordner, blend), "--python", path.join(here, "cad", "blender_video.py"), "--", video], 900000);
    const zeile = out.split("\n").reverse().find((z) => z.includes("FRIDAY_JSON"));
    if (!zeile) throw new Error("Blender hat kein Video gemeldet.");
    const erg = JSON.parse(zeile.slice(zeile.indexOf("FRIDAY_JSON") + 11));
    if (!erg.ok) throw new Error(erg.error || "Bauvideo fehlgeschlagen.");
    const groesse = fs.statSync(video).size;
    // Der Draht zum Server trägt höchstens 15 MB; größere Videos bleiben nur im Archiv.
    const video_b64 = groesse < 9 * 1024 * 1024 ? (await fs.promises.readFile(video)).toString("base64") : null;
    return { datei: path.basename(video), sekunden: erg.sekunden, teile: erg.teile, dauer_s: erg.dauer_s, mb: Math.round(groesse / 104857.6) / 10, video_b64 };
  },
  // v9.3.0 FreeCAD baut den Bauplan als echtes CAD (FCStd, STEP, Maßzeichnung) in den Blender-Archivordner.
  async freecad_bau({ value }) {
    let d;
    try { d = JSON.parse(String(value || "")); } catch { throw new Error("Ungültiger Bauplan."); }
    const ordner = archivOrdner(d.ordner);
    if (!Array.isArray(d.schritte)) throw new Error("Der Bauplan enthält keine Bauabschnitte.");
    const count = d.schritte.reduce((n, s) => n + (Array.isArray(s?.teile) ? s.teile.length : 0), 0);
    if (!count || count > 3000) throw new Error("Der Bauplan muss 1 bis 3000 Bauteile enthalten.");
    const app = ["/Applications/FreeCAD.app", path.join(HOME, "Applications", "FreeCAD.app")].find((a) => fs.existsSync(path.join(a, "Contents", "Resources", "bin", "freecadcmd")));
    if (!app) throw new Error("FreeCAD ist nicht installiert (Werkstatt → 3D-Engine → FreeCAD installieren).");
    const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "friday-freecad-"));
    const input = path.join(dir, "plan.json");
    try {
      await fs.promises.writeFile(input, JSON.stringify({ titel: d.titel, schritte: d.schritte }), { mode: 0o600 });
      const out = await runEnv(path.join(app, "Contents", "Resources", "bin", "freecadcmd"), [path.join(here, "cad", "freecad_bau.py")], 540000, { FRIDAY_PLAN: input, FRIDAY_ZIEL: path.join(ordner, "freecad") });
      const zeile = out.split("\n").reverse().find((z) => z.includes("FRIDAY_JSON"));
      if (!zeile) throw new Error("FreeCAD hat kein Ergebnis gemeldet.");
      const erg = JSON.parse(zeile.slice(zeile.indexOf("FRIDAY_JSON") + 11));
      if (!erg.ok) throw new Error(erg.error || "FreeCAD-Bau fehlgeschlagen.");
      let svg = null;
      if (erg.zeichnung && fs.existsSync(erg.zeichnung) && fs.statSync(erg.zeichnung).size < 8 * 1024 * 1024) svg = await fs.promises.readFile(erg.zeichnung, "utf8");
      return { programm: erg.programm, teile: erg.teile, abmessungen_m: erg.abmessungen_m, dauer_s: erg.dauer_s, fehler: erg.fehler || [], dateien: (erg.dateien || []).map((x) => ({ name: path.basename(x.pfad), format: x.format })), svg };
    } finally {
      await fs.promises.rm(dir, { recursive: true, force: true });
    }
  },
  // v9.3.0 Godot: begehbare Welt aus Blenders GLB (Projektordner <ordner>/godot, Vorlage mac-agent/godot).
  async godot_welt({ value }) {
    const d = jsonVal(value);
    const ordner = archivOrdner(d.ordner);
    if (!godotApp()) return { fehlt: true, error: "Godot ist nicht installiert." };
    const glb = fs.readdirSync(ordner).find((n) => n.endsWith(".glb"));
    if (!glb) throw new Error("Blender hat kein GLB gespeichert.");
    const ziel = path.join(ordner, "godot");
    await fs.promises.mkdir(ziel, { recursive: true });
    for (const n of ["project.godot", "welt.tscn", "welt.gd"]) await fs.promises.copyFile(path.join(here, "godot", n), path.join(ziel, n));
    await fs.promises.copyFile(path.join(ordner, glb), path.join(ziel, "bau.glb"));
    await fs.promises.writeFile(path.join(ziel, "bau.json"), JSON.stringify({ titel: String(d.titel || "Friday-Bau").slice(0, 80) }));
    let programm = "Godot";
    try { programm = `Godot ${(await run(path.join(godotApp(), "Contents", "MacOS", "Godot"), ["--version"], 15000)).split("\n").pop().split(".").slice(0, 3).join(".")}`; } catch { /* egal */ }
    return { programm, projekt: ziel };
  },
  async engine3d_scan({ value }) {
    const { muster = [] } = jsonVal(value);
    const apps = e3dApps(["/Applications", path.join(HOME, "Applications"), "/Users/Shared/Epic Games"]);
    const funde = [];
    for (const m of Array.isArray(muster) ? muster.slice(0, 100) : []) {
      const res = (m.app || []).slice(0, 4).map((r) => { try { return new RegExp(String(r), "i"); } catch { return null; } }).filter(Boolean);
      const treffer = apps.find((a) => res.some((r) => r.test(a.name)));
      if (treffer) { funde.push({ id: String(m.id), pfad: treffer.pfad, version: await e3dVersion(treffer.pfad) }); continue; }
      for (const c of (m.cli || []).slice(0, 3)) {
        if (!/^[a-z0-9._-]+$/i.test(c)) continue;
        const p = ["/opt/homebrew/bin", "/usr/local/bin"].map((d) => path.join(d, c)).find((x) => fs.existsSync(x));
        if (p) { funde.push({ id: String(m.id), pfad: p, version: null }); break; }
      }
    }
    let pakete = {};
    if (fs.existsSync(CAD_PY)) {
      try { pakete = JSON.parse((await run(CAD_PY, [path.join(here, "cad", "engine.py"), "pakete"], 60000)).split("\n").pop()).pakete || {}; } catch { /* ohne Python-Pakete */ }
    }
    let macos = null; try { macos = await run("sw_vers", ["-productVersion"], 5000); } catch { /* egal */ }
    return { funde, pakete, macos };
  },
  async engine3d_start({ value }) {
    const { aufgabe, projekt, opt = {} } = jsonVal(value);
    const dir = e3dProjekt(projekt);
    if (!fs.existsSync(CAD_PY)) throw new Error("Fridays CAD-Kern fehlt. Einmal mac-agent/cad/install.command ausführen.");
    const o = {};
    if (aufgabe === "fem") { o.teil = Number(opt.teil) || 1; o.kraft_n = Number(opt.kraft_n) || 1000; }
    if (aufgabe === "slicen") { o.max_mm = Number(opt.max_mm) || 180; o.fuellung = Number(opt.fuellung) || 15; }
    const appBin = (name) => {
      const app = String(opt.programm || "");
      if (!app.endsWith(".app") || !fs.existsSync(app) || !(app.startsWith("/Applications/") || app.startsWith(path.join(HOME, "Applications") + "/"))) throw new Error(`${name} ist nicht installiert.`);
      return app;
    };
    const engine = path.join(here, "cad", "engine.py");
    if (["bauen", "fem", "netz"].includes(aufgabe)) return { job: e3dStart(CAD_PY, [engine, aufgabe, dir, JSON.stringify(o)], { cwd: path.join(here, "cad") }) };
    if (aufgabe === "openscad" || aufgabe === "slicen") {
      const app = appBin(aufgabe === "openscad" ? "OpenSCAD" : "PrusaSlicer");
      const macos = path.join(app, "Contents", "MacOS");
      const bin = fs.readdirSync(macos).map((n) => path.join(macos, n)).find((p) => /openscad|prusaslicer/i.test(path.basename(p)));
      if (!bin) throw new Error("Programmdatei nicht gefunden.");
      return { job: e3dStart(CAD_PY, [engine, aufgabe, dir, JSON.stringify({ ...o, programm: bin })], { cwd: path.join(here, "cad") }) };
    }
    if (aufgabe === "blender") {
      const app = appBin("Blender");
      const glb = fs.readdirSync(path.join(dir, "modell")).find((n) => n.endsWith(".glb"));
      if (!glb) throw new Error("Erst das CAD-Modell rechnen (GLB fehlt).");
      return { job: e3dStart(path.join(app, "Contents", "MacOS", "Blender"), ["-b", "--factory-startup", "--python", path.join(here, "cad", "engine_blender.py"), "--", path.join(dir, "modell", glb), path.join(dir, "export", "blender")]) };
    }
    if (aufgabe === "freecad") {
      const app = appBin("FreeCAD");
      const step = fs.readdirSync(path.join(dir, "modell")).find((n) => n.endsWith(".step"));
      if (!step) throw new Error("Erst das CAD-Modell rechnen (STEP fehlt).");
      return { job: e3dStart(path.join(app, "Contents", "Resources", "bin", "freecadcmd"), [path.join(here, "cad", "engine_freecad.py")], { env: { FRIDAY_STEP: path.join(dir, "modell", step), FRIDAY_ZIEL: path.join(dir, "export", "freecad") } }) };
    }
    throw new Error("Unbekannte Aufgabe.");
  },
  async engine3d_job({ value }) {
    const job = e3dJobs.get(String(jsonVal(value).job || ""));
    if (!job) throw new Error("Unbekannter Job (Mac-Agent neu gestartet?).");
    return { status: job.status, ergebnis: job.ergebnis, error: job.error || null, dauer_s: job.dauer_s ?? Math.round((Date.now() - job.start) / 1000), ausgabe: job.status === "laeuft" ? job.ausgabe.slice(-600) : job.ausgabe.slice(-1500) };
  },
  async engine3d_install({ value }) {
    const { art, paket } = jsonVal(value);
    if (art === "cask") {
      if (!E3D_INSTALL.cask.has(paket)) throw new Error("Dieses Paket steht nicht auf Fridays Liste.");
      if (!BREW) throw new Error("Homebrew fehlt auf dem Mac (brew.sh).");
      return { job: e3dStart(BREW, ["install", "--cask", paket], { json: false, env: { HOMEBREW_NO_AUTO_UPDATE: "1", HOMEBREW_NO_INSTALL_CLEANUP: "1" } }) };
    }
    if (art === "conda") {
      const pakete = E3D_INSTALL.conda[paket];
      if (!pakete) throw new Error("Dieses Paket steht nicht auf Fridays Liste.");
      if (!fs.existsSync(CONDA) || !fs.existsSync(CAD_PY)) throw new Error("Fridays CAD-Kern fehlt. Einmal mac-agent/cad/install.command ausführen.");
      return { job: e3dStart(CONDA, ["install", "-y", "-n", "friday-cad", "-c", "conda-forge", ...pakete], { json: false }) };
    }
    throw new Error("Unbekannte Installationsart.");
  },
  async engine3d_oeffnen({ value }) {
    const { projekt, datei, app } = jsonVal(value);
    const dir = e3dProjekt(projekt);
    const ziel = datei ? path.resolve(dir, String(datei)) : dir;
    if (ziel !== dir && !ziel.startsWith(dir + path.sep)) throw new Error("Datei liegt nicht im Projekt.");
    if (!fs.existsSync(ziel)) throw new Error("Datei nicht gefunden.");
    if (app) {
      const a = String(app);
      if (!a.endsWith(".app") || !fs.existsSync(a)) throw new Error("Programm nicht gefunden.");
      await run("open", ["-a", a, ziel]);
    } else await run("open", [ziel]);
    return { geoeffnet: path.relative(dir, ziel) || "." };
  },
};

// v9.6.0: Friday steuert den ganzen Mac (Apps, Browser, Fenster, Tasten, Tippen, Fotos, Notizen, Klicks …).
Object.assign(actions, macheSteuerung({ run, osa }));

let retryDelay = 2000;

function connect() {
  const ws = new WebSocket(SERVER_URL, { headers: { "x-agent-token": AGENT_TOKEN } });

  ws.on("open", () => {
    retryDelay = 2000;
    console.log(`Verbunden mit ${SERVER_URL}`);
    ws.send(JSON.stringify({ type: "hello", name: os.hostname() }));
  });

  ws.on("message", async (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }
    if (msg.type !== "command") return;
    const handler = Object.hasOwn(actions, msg.action) ? actions[msg.action] : null;
    let reply;
    if (!handler) reply = { ok: false, error: "Unbekannte Aktion" };
    else {
      try {
        const result = await handler({ value: String(msg.params?.value ?? "") });
        reply = typeof result === "object" ? { ok: true, ...result } : { ok: true, result };
      } catch (err) {
        reply = { ok: false, error: err.message };
      }
    }
    // Routine-Abfragen (alle paar Sekunden) nur bei Fehlern ins Protokoll, sonst wird es riesig.
    if (!reply.ok || !LEISE_AKTIONEN.has(msg.action)) console.log(`${msg.action}: ${reply.ok ? "ok" : reply.error}`);
    ws.send(JSON.stringify({ type: "result", id: msg.id, ...reply }));
  });

  ws.on("close", () => {
    console.log(`Getrennt. Neuer Versuch in ${retryDelay / 1000} s`);
    setTimeout(connect, retryDelay);
    retryDelay = Math.min(retryDelay * 2, 60000);
  });

  ws.on("error", (err) => console.error("Verbindungsfehler:", err.message));
}

connect();
