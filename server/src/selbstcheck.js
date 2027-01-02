// Schwachstellen-Selbstcheck (v19.0.0).
// Prüft NUR Friday selbst und den Mac, auf dem Friday läuft – wie ein Sicherheits-Profi, der
// das eigene Haus abgeht: Türen zu? Fenster zu? Schlüssel unter der Fußmatte?
//
// Wichtig: Dieser Check greift nichts und niemanden an. Er nimmt KEIN Ziel entgegen (keine IP,
// keine Webseite, kein fremdes Gerät). Er liest nur Einstellungen des eigenen Macs aus
// (Firewall, FileVault, offene Ports …) und fragt Friday selbst über 127.0.0.1 ab.
// Ergebnis mit einfachen deutschen Tipps in server/data/selbstcheck.json.
import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import * as store from "./store.js";
import { config, ROOT } from "./config.js";
import { eintragen } from "./logbuch.js";

const NAME = "selbstcheck";
const TS = "/Applications/Tailscale.app/Contents/MacOS/Tailscale";
const IST_MAC = process.platform === "darwin";

/** Befehl auf dem eigenen Mac ausführen (nur lesend). Gibt {ok, out} zurück, nie eine Ausnahme. */
function lauf(cmd, args, { timeout = 8000, cwd } = {}) {
  return new Promise((res) => {
    try {
      execFile(cmd, args, { timeout, cwd, maxBuffer: 8 * 1024 * 1024 }, (e, out, err) => {
        res({ ok: !e || (e.code !== "ENOENT" && !e.killed && out), out: String(out || ""), err: String(err || ""), fehlt: e?.code === "ENOENT", zeitAus: Boolean(e?.killed) });
      });
    } catch { res({ ok: false, out: "", err: "", fehlt: true }); }
  });
}

// ---------- Ports ----------
/** Bekannte Ports: was ist das, wie schlimm ist es, wenn er im WLAN offen ist? */
const PORTS = {
  22: { name: "Entfernte Anmeldung (SSH)", stufe: "warnung", rat: "Wer dein Passwort errät, kann den Mac fernsteuern. Brauchst du es nicht: Systemeinstellungen → Allgemein → Teilen → „Entfernte Anmeldung“ aus." },
  445: { name: "Dateifreigabe (SMB)", stufe: "hinweis", rat: "Andere im WLAN sehen deine freigegebenen Ordner. Nicht gebraucht? Systemeinstellungen → Allgemein → Teilen → „Dateifreigabe“ aus." },
  548: { name: "Dateifreigabe (alt, AFP)", stufe: "hinweis", rat: "Alte Dateifreigabe. Systemeinstellungen → Allgemein → Teilen → „Dateifreigabe“ aus, wenn nicht gebraucht." },
  3283: { name: "Apple Remote Desktop", stufe: "warnung", rat: "Fernsteuerung des Macs. Systemeinstellungen → Allgemein → Teilen → „Entfernte Verwaltung“ aus, wenn du sie nicht nutzt." },
  5900: { name: "Bildschirmfreigabe (VNC)", stufe: "warnung", rat: "Andere können deinen Bildschirm sehen und steuern, wenn sie das Passwort haben. Systemeinstellungen → Allgemein → Teilen → „Bildschirmfreigabe“ aus." },
  5000: { name: "AirPlay-Empfänger", stufe: "info", rat: "Normal bei macOS (AirPlay auf den Mac). Harmlos. Ausschalten geht unter Systemeinstellungen → Allgemein → AirDrop & Handoff → AirPlay-Empfänger." },
  7000: { name: "AirPlay-Empfänger", stufe: "info", rat: "Normal bei macOS (AirPlay auf den Mac). Harmlos." },
  11434: { name: "Ollama (lokale KI)", stufe: "warnung", rat: "Jeder im WLAN kann dein KI-Modell benutzen. Ollama nur lokal laufen lassen: OLLAMA_HOST=127.0.0.1 setzen (oder die Ollama-App neu starten, Standard ist lokal)." },
  3306: { name: "MySQL-Datenbank", stufe: "kritisch", rat: "Eine Datenbank sollte nie im WLAN offen sein. Nur auf 127.0.0.1 laufen lassen." },
  5432: { name: "PostgreSQL-Datenbank", stufe: "kritisch", rat: "Eine Datenbank sollte nie im WLAN offen sein. Nur auf 127.0.0.1 laufen lassen." },
  6379: { name: "Redis", stufe: "kritisch", rat: "Redis hat oft kein Passwort. Nur auf 127.0.0.1 laufen lassen." },
  27017: { name: "MongoDB", stufe: "kritisch", rat: "Eine Datenbank sollte nie im WLAN offen sein. Nur auf 127.0.0.1 laufen lassen." },
  9200: { name: "Elasticsearch", stufe: "kritisch", rat: "Nur auf 127.0.0.1 laufen lassen." },
};

/** Adresse einordnen: lokal (nur der Mac), tailscale (nur deine Geräte) oder netz (ganzes WLAN). */
export function adressArt(adr = "") {
  const a = String(adr).replace(/^\[|\]$/g, "").toLowerCase();
  if (/^(127\.|::1$|localhost)/.test(a) || a === "::1" || /%lo0$/.test(a)) return "lokal";
  if (/^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(a) || a.startsWith("fd7a:115c:a1e0")) return "tailscale";
  return "netz";
}

/** `netstat -an -p tcp` (macOS) → [{adresse, port}] aller lauschenden TCP-Ports. */
export function parseNetstat(text = "") {
  const out = [];
  for (const zeile of String(text).split("\n")) {
    if (!/LISTEN/.test(zeile) || !/^tcp/.test(zeile.trim())) continue;
    const teile = zeile.trim().split(/\s+/);
    const lokal = teile[3] || "";
    const m = lokal.match(/^(.*)\.(\d+)$/);
    if (!m) continue;
    const adresse = m[1] === "*" ? "*" : m[1];
    out.push({ adresse, port: Number(m[2]) });
  }
  const gesehen = new Set();
  return out.filter((p) => { const k = `${p.adresse}|${p.port}`; if (gesehen.has(k)) return false; gesehen.add(k); return true; });
}

/** `lsof -nP -iTCP -sTCP:LISTEN` → Map port → Programmname (nur Programme des eigenen Benutzers). */
export function parseLsof(text = "") {
  const namen = new Map();
  for (const zeile of String(text).split("\n").slice(1)) {
    const t = zeile.trim().split(/\s+/);
    const name = t.find((x) => /:\d+$/.test(x));
    const port = name ? Number(name.split(":").pop()) : 0;
    if (port && t[0] && !namen.has(port)) namen.set(port, t[0].replace(/\\x20/g, " "));
  }
  return namen;
}

/** Lauschende Ports bewerten. Nur Ports, die mehr als der Mac selbst erreicht, sind interessant. */
export function bewertePorts(ports, namen = new Map(), { fridayPort = config.port, firewallAn = null } = {}) {
  const funde = [];
  const offen = ports.filter((p) => adressArt(p.adresse) !== "lokal");
  const gruppiert = new Map();
  for (const p of offen) {
    const art = adressArt(p.adresse);
    const alt = gruppiert.get(p.port);
    if (!alt || (alt.art === "tailscale" && art === "netz")) gruppiert.set(p.port, { ...p, art });
  }
  for (const p of [...gruppiert.values()].sort((a, b) => a.port - b.port)) {
    const prog = namen.get(p.port) || "";
    const wo = p.art === "tailscale" ? "nur über Tailscale (deine Geräte)" : "im ganzen WLAN";
    if (p.port === fridayPort) {
      funde.push({ port: p.port, prog: prog || "Friday", stufe: p.art === "netz" ? "kritisch" : "hinweis", name: `Friday selbst (Port ${p.port}) ${wo} erreichbar`, rat: p.art === "netz" ? "Friday sollte nur auf 127.0.0.1 lauschen, Tailscale reicht es sicher weiter. In server/.env HOST=127.0.0.1 setzen und Friday neu starten." : "Friday lauscht direkt auf der Tailscale-Adresse. Sicherer: HOST=127.0.0.1 und „tailscale serve“ (mit HTTPS) davor." });
      continue;
    }
    const bekannt = PORTS[p.port];
    let stufe = bekannt?.stufe || (/^(rapportd|ControlCe|sharingd|identitys|remoted)/.test(prog) ? "info" : "hinweis");
    if (p.art === "tailscale" && stufe !== "info") stufe = "info";
    // Mit eingeschalteter Mac-Firewall kommen fremde Programme ohne Erlaubnis nicht durch → eine Stufe milder.
    if (firewallAn && stufe === "warnung") stufe = "hinweis";
    funde.push({
      port: p.port, prog, stufe,
      name: `${bekannt?.name || (prog ? `Programm „${prog}“` : "Unbekanntes Programm")} – Port ${p.port} ${wo} offen`,
      rat: bekannt?.rat || (p.art === "tailscale" ? "Nur deine eigenen Geräte im Tailscale-Netz kommen dran. In Ordnung." : `Kennst du ${prog ? `„${prog}“` : "das Programm"}? Wenn nicht: beenden oder in Systemeinstellungen → Netzwerk → Firewall blockieren.`),
    });
  }
  return funde;
}

// ---------- Node & Abhängigkeiten ----------
const NODE_ENDE = { 18: "2025-04-30", 20: "2026-04-30", 22: "2027-04-30", 24: "2028-04-30", 26: "2029-04-30" };
/** Node-Version bewerten (Sicherheits-Updates gibt es nur bis zum Ende der Unterstützung). */
export function bewerteNode(version = process.version, heute = new Date()) {
  const major = Number(String(version).replace(/^v/, "").split(".")[0]);
  const ende = NODE_ENDE[major];
  if (!ende) return { stufe: major % 2 ? "warnung" : "hinweis", wert: version, rat: major % 2 ? "Ungerade Node-Versionen bekommen nur kurz Updates. Nimm die aktuelle LTS-Version von nodejs.org." : "Diese Node-Version kennt der Check noch nicht. Auf nodejs.org nachsehen, ob sie noch Updates bekommt." };
  const tage = Math.round((Date.parse(ende) - heute.getTime()) / 864e5);
  if (tage < 0) return { stufe: "warnung", wert: `${version} (ohne Updates seit ${ende})`, rat: "Diese Node-Version bekommt keine Sicherheits-Updates mehr. Neue LTS-Version von nodejs.org installieren (Friday läuft damit weiter)." };
  if (tage < 180) return { stufe: "hinweis", wert: `${version} (Updates bis ${ende})`, rat: `In ${tage} Tagen endet die Unterstützung. Bald die neue LTS-Version von nodejs.org installieren.` };
  return { stufe: "gut", wert: `${version} (Updates bis ${ende})`, rat: "" };
}

/** `npm audit --json` auswerten → Anzahl Lücken nach Schwere. */
export function parseAudit(text = "") {
  try {
    const j = JSON.parse(text);
    const v = j.metadata?.vulnerabilities || {};
    const pakete = Object.entries(j.vulnerabilities || {}).map(([name, x]) => ({ name, schwere: x.severity, fix: Boolean(x.fixAvailable) })).slice(0, 8);
    return { kritisch: v.critical || 0, hoch: v.high || 0, mittel: v.moderate || 0, niedrig: v.low || 0, pakete };
  } catch { return null; }
}

// ---------- Tailscale ----------
export function bewerteTailscale(serve = "", funnel = "") {
  if (/Funnel on/i.test(funnel) || /Funnel on/i.test(serve)) return { stufe: "kritisch", wert: "Funnel an", rat: "Friday ist öffentlich im ganzen Internet erreichbar. Im Terminal: tailscale funnel reset. „serve“ (nur deine Geräte) reicht." };
  if (/https:\/\//i.test(serve)) return { stufe: "gut", wert: "HTTPS über „serve“, nur deine Geräte", rat: "" };
  if (/http:\/\//i.test(serve)) return { stufe: "hinweis", wert: "ohne HTTPS", rat: "Tailscale reicht Friday ohne HTTPS weiter. Besser: tailscale serve --bg 3000 (macht automatisch HTTPS)." };
  if (/No serve config/i.test(serve)) return { stufe: "hinweis", wert: "kein „serve“", rat: "Friday ist vom iPhone aus nicht über Tailscale erreichbar. Einrichten mit: tailscale serve --bg 3000." };
  return null;
}

// ---------- Prüfungen ----------
async function pruefeMac(funde) {
  if (!IST_MAC) { funde.push({ id: "mac", bereich: "Mac", name: "Mac-Einstellungen", stufe: "unbekannt", wert: "läuft nicht auf einem Mac", rat: "" }); return { firewallAn: null }; }
  const [fw, stealth, fv, sip, gk, auto] = await Promise.all([
    lauf("/usr/libexec/ApplicationFirewall/socketfilterfw", ["--getglobalstate"]),
    lauf("/usr/libexec/ApplicationFirewall/socketfilterfw", ["--getstealthmode"]),
    lauf("/usr/bin/fdesetup", ["status"]),
    lauf("/usr/bin/csrutil", ["status"]),
    lauf("/usr/sbin/spctl", ["--status"]),
    lauf("/usr/bin/defaults", ["read", "/Library/Preferences/com.apple.loginwindow", "autoLoginUser"]),
  ]);
  const firewallAn = fw.out ? /enabled|\(State = [12]\)/i.test(fw.out) && !/disabled/i.test(fw.out) : null;
  funde.push({ id: "firewall", bereich: "Mac", name: "Mac-Firewall", stufe: firewallAn === null ? "unbekannt" : firewallAn ? "gut" : "warnung", wert: firewallAn === null ? "nicht lesbar" : firewallAn ? "an" : "aus", rat: firewallAn ? "" : "Die Firewall hält fremde Verbindungen aus dem WLAN ab. Einschalten: Systemeinstellungen → Netzwerk → Firewall." });
  if (stealth.out) {
    const an = /enabled|is on/i.test(stealth.out) && !/disabled|is off/i.test(stealth.out);
    funde.push({ id: "tarnmodus", bereich: "Mac", name: "Tarnmodus der Firewall", stufe: an ? "gut" : "info", wert: an ? "an" : "aus", rat: an ? "" : "Optional: Mit dem Tarnmodus antwortet der Mac nicht auf Suchanfragen im WLAN. Systemeinstellungen → Netzwerk → Firewall → Optionen → Tarnmodus." });
  }
  const fvAn = fv.out ? /FileVault is On/i.test(fv.out) : null;
  funde.push({ id: "filevault", bereich: "Mac", name: "FileVault (Festplatte verschlüsselt)", stufe: fvAn === null ? "unbekannt" : fvAn ? "gut" : "warnung", wert: fvAn === null ? "nicht lesbar" : fvAn ? "an" : "aus", rat: fvAn ? "" : "Wird der Mac gestohlen, kann man ohne FileVault alle Daten (auch Fridays Schlüssel) lesen. Einschalten: Systemeinstellungen → Datenschutz & Sicherheit → FileVault." });
  if (sip.out) { const an = /enabled/i.test(sip.out); funde.push({ id: "sip", bereich: "Mac", name: "Systemintegritätsschutz (SIP)", stufe: an ? "gut" : "warnung", wert: an ? "an" : "aus", rat: an ? "" : "SIP schützt macOS vor Schadprogrammen. Er ist normalerweise immer an – wieder einschalten (Wiederherstellungsmodus → Terminal → csrutil enable)." }); }
  const gkText = gk.out || gk.err;
  if (gkText) { const an = /enabled/i.test(gkText); funde.push({ id: "gatekeeper", bereich: "Mac", name: "Gatekeeper (nur geprüfte Apps)", stufe: an ? "gut" : "warnung", wert: an ? "an" : "aus", rat: an ? "" : "Ohne Gatekeeper startet jede heruntergeladene App ohne Prüfung. Im Terminal: sudo spctl --master-enable." }); }
  const autoUser = auto.out.trim();
  funde.push({ id: "autologin", bereich: "Mac", name: "Automatische Anmeldung", stufe: autoUser ? "warnung" : "gut", wert: autoUser ? `an (${autoUser})` : "aus", rat: autoUser ? "Jeder, der den Mac einschaltet, ist sofort drin – mit Zugriff auf Friday. Aus: Systemeinstellungen → Benutzer:innen & Gruppen → Automatisch anmelden als → Aus." : "" });
  const sw = await lauf("/usr/sbin/softwareupdate", ["-l"], { timeout: 45000 });
  const swText = `${sw.out}\n${sw.err}`;
  if (sw.zeitAus) funde.push({ id: "macos-update", bereich: "Mac", name: "macOS-Updates", stufe: "unbekannt", wert: "Apple antwortete nicht rechtzeitig", rat: "" });
  else if (/No new software available/i.test(swText)) funde.push({ id: "macos-update", bereich: "Mac", name: "macOS-Updates", stufe: "gut", wert: "alles aktuell", rat: "" });
  else if (/\* Label:/i.test(swText)) {
    const namen = [...swText.matchAll(/\* Label:\s*(.+)/g)].map((m) => m[1].trim()).slice(0, 3);
    funde.push({ id: "macos-update", bereich: "Mac", name: "macOS-Updates", stufe: "warnung", wert: namen.join(", "), rat: "Updates schließen Sicherheitslücken. Installieren: Systemeinstellungen → Allgemein → Softwareupdate." });
  }
  return { firewallAn };
}

async function pruefePorts(funde, firewallAn) {
  const ns = await lauf(IST_MAC ? "/usr/sbin/netstat" : "netstat", IST_MAC ? ["-an", "-p", "tcp"] : ["-an", "-t"]);
  if (!ns.out) { funde.push({ id: "ports", bereich: "Netz", name: "Offene Ports", stufe: "unbekannt", wert: "nicht lesbar", rat: "" }); return; }
  // Linux-netstat schreibt "0.0.0.0:22" statt "*.22" – auf macOS-Form bringen.
  const text = IST_MAC ? ns.out : ns.out.replace(/(\S+):(\d+)(\s+\S+\s+LISTEN)/g, (_m, a, p, r) => `${a === "0.0.0.0" || a === "::" || a === ":::" ? "*" : a}.${p}${r}`);
  const ports = parseNetstat(text);
  const lsof = await lauf(IST_MAC ? "/usr/sbin/lsof" : "lsof", ["-nP", "-iTCP", "-sTCP:LISTEN"]);
  const portFunde = bewertePorts(ports, parseLsof(lsof.out), { firewallAn });
  const ernst = portFunde.filter((f) => ["kritisch", "warnung"].includes(f.stufe));
  funde.push({ id: "ports", bereich: "Netz", name: "Offene Ports auf dem Mac", stufe: portFunde.some((f) => f.stufe === "kritisch") ? "kritisch" : ernst.length ? "warnung" : "gut", wert: `${ports.length} lauschend, ${portFunde.length} von außen erreichbar`, rat: ernst.length ? "Schau dir die Liste unten an: dort steht bei jedem Port, was er ist und wie man ihn schließt." : "", details: portFunde });
}

async function pruefeFriday(funde) {
  const host = String(config.host || "");
  const lokal = adressArt(host) === "lokal";
  funde.push({ id: "bindung", bereich: "Friday", name: "Friday lauscht nur lokal", stufe: lokal ? "gut" : adressArt(host) === "tailscale" ? "hinweis" : "kritisch", wert: host || "alle Adressen", rat: lokal ? "" : "Friday ist gerade im ganzen WLAN erreichbar. In server/.env HOST=127.0.0.1 setzen und Friday neu starten – Tailscale reicht Friday trotzdem ans iPhone weiter." });

  // Selbst-Probe: Kommt man ohne Anmeldung an geschützte Daten? (nur an Friday selbst, 127.0.0.1)
  const basis = `http://127.0.0.1:${config.port}`;
  const geschuetzt = ["/api/sicherheit", "/api/wissen/export", "/api/logbuch", "/api/archiv"];
  const offen = [];
  let erreicht = 0;
  for (const p of geschuetzt) {
    try {
      const r = await fetch(basis + p, { signal: AbortSignal.timeout(4000), redirect: "manual" });
      erreicht++;
      if (r.status < 300) offen.push(p);
      await r.arrayBuffer().catch(() => {});
    } catch { /* Server nicht erreichbar */ }
  }
  if (erreicht) funde.push({ id: "anmeldung", bereich: "Friday", name: "Geschützte Bereiche nur mit Anmeldung", stufe: offen.length ? "kritisch" : "gut", wert: offen.length ? `offen: ${offen.join(", ")}` : `${erreicht} Stichproben abgewiesen`, rat: offen.length ? "Diese Bereiche liefern Daten ohne Passwort! Friday aktualisieren oder Claude bitten, das zu prüfen." : "" });

  // Sicherheits-Kopfzeilen der Startseite
  try {
    const r = await fetch(basis + "/", { signal: AbortSignal.timeout(4000) });
    await r.arrayBuffer().catch(() => {});
    const fehlt = [["x-frame-options", "Schutz gegen Einbetten"], ["x-content-type-options", "Schutz gegen falsche Dateitypen"], ["referrer-policy", "Adress-Schutz"]].filter(([k]) => !r.headers.get(k)).map(([, n]) => n);
    const verraet = r.headers.get("x-powered-by");
    funde.push({ id: "kopfzeilen", bereich: "Friday", name: "Sicherheits-Kopfzeilen der Webseite", stufe: fehlt.length || verraet ? "hinweis" : "gut", wert: fehlt.length ? `fehlt: ${fehlt.join(", ")}` : verraet ? `verrät „${verraet}“` : "alle da", rat: fehlt.length || verraet ? "Friday aktualisieren – neuere Versionen setzen diese Schutz-Zeilen automatisch." : "" });
  } catch { /* egal */ }

  // Passwort-Bremse
  let bremse = false;
  try { bremse = /export function loginAllowed/.test(fs.readFileSync(path.join(ROOT, "src", "auth.js"), "utf8")); } catch { /* egal */ }
  funde.push({ id: "bremse", bereich: "Friday", name: "Bremse gegen Passwort-Raten", stufe: bremse ? "gut" : "warnung", wert: bremse ? "max. 5 Versuche je 15 Min." : "fehlt", rat: bremse ? "" : "Friday aktualisieren." });

  // Node-Version
  const n = bewerteNode();
  funde.push({ id: "node", bereich: "Friday", name: "Node.js (Fridays Motor) bekommt Updates", ...n });

  // Veraltete Pakete mit bekannten Lücken
  const au = await lauf("npm", ["audit", "--omit=dev", "--json"], { cwd: ROOT, timeout: 60000 });
  const a = parseAudit(au.out);
  if (!a) funde.push({ id: "pakete", bereich: "Friday", name: "Bausteine (npm-Pakete) ohne bekannte Lücken", stufe: "unbekannt", wert: au.fehlt ? "npm nicht gefunden" : au.zeitAus ? "Prüfung dauerte zu lange" : "nicht prüfbar (kein Internet?)", rat: "" });
  else {
    const stufe = a.kritisch ? "kritisch" : a.hoch ? "warnung" : a.mittel || a.niedrig ? "hinweis" : "gut";
    const summe = a.kritisch + a.hoch + a.mittel + a.niedrig;
    funde.push({ id: "pakete", bereich: "Friday", name: "Bausteine (npm-Pakete) ohne bekannte Lücken", stufe, wert: summe ? `${summe} Lücken (${a.kritisch} kritisch, ${a.hoch} hoch, ${a.mittel} mittel)` : "keine bekannten Lücken", rat: summe ? `Betroffen: ${a.pakete.map((p) => p.name).join(", ")}. Meist reicht das nächste Friday-Update. Selbst reparieren: im Terminal cd ~/Friday/server && npm audit fix.` : "" });
  }
}

async function pruefeTailscale(funde) {
  if (!fs.existsSync(TS)) { funde.push({ id: "tailscale", bereich: "Netz", name: "Tailscale (sicherer Zugang von unterwegs)", stufe: "unbekannt", wert: IST_MAC ? "App nicht gefunden" : "nur am Mac prüfbar", rat: "" }); return; }
  const [serve, funnel] = await Promise.all([lauf(TS, ["serve", "status"], { timeout: 6000 }), lauf(TS, ["funnel", "status"], { timeout: 6000 })]);
  const b = bewerteTailscale(`${serve.out}${serve.err}`, `${funnel.out}${funnel.err}`);
  funde.push({ id: "tailscale", bereich: "Netz", name: "Tailscale (sicherer Zugang von unterwegs)", ...(b || { stufe: "unbekannt", wert: "Status nicht lesbar", rat: "" }) });
}

async function pruefeSchluessel(funde) {
  try {
    const W = await import("./waechter.js");
    const r = await W.datenleckScan();
    const schluessel = (r.funde || []).filter((f) => /steht im Klartext/.test(f.was));
    const rest = (r.funde || []).filter((f) => !/steht im Klartext/.test(f.was));
    funde.push({ id: "schluessel-chat", bereich: "Schlüssel", name: "Keine Schlüssel in Gesprächen, Logbuch oder Dashboard", stufe: schluessel.some((f) => f.stufe === "hoch") ? "kritisch" : schluessel.length ? "warnung" : "gut", wert: schluessel.length ? `${schluessel.length} Funde` : `${r.geprueft} Dateien geprüft`, rat: schluessel.length ? "Ein Schlüssel stand im Klartext (z. B. weil er in einer Nachricht war). Beim Anbieter neu erstellen und den alten löschen – dann ist der alte wertlos." : "", details: schluessel.map((f) => ({ stufe: f.stufe === "hoch" ? "kritisch" : "warnung", name: `${f.was} – ${f.wo}${f.beispiel ? ` (${f.beispiel})` : ""}`, rat: f.tipp })) });
    for (const f of rest) funde.push({ id: `leck-${funde.length}`, bereich: "Schlüssel", name: f.was, stufe: f.stufe === "hoch" ? "kritisch" : f.stufe === "mittel" ? "warnung" : "hinweis", wert: f.wo || "", rat: f.tipp || "", reparieren: f.reparieren || null });
  } catch (err) { funde.push({ id: "schluessel-chat", bereich: "Schlüssel", name: "Schlüssel-Suche", stufe: "unbekannt", wert: err.message, rat: "" }); }
}

async function pruefeRepo(funde) {
  const repo = String(config.updateRepo || "");
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) return;
  try {
    const r = await fetch(`https://api.github.com/repos/${repo}`, { headers: { "User-Agent": "friday-selbstcheck", Accept: "application/vnd.github+json" }, signal: AbortSignal.timeout(8000) });
    const j = await r.json().catch(() => ({}));
    if (r.status === 200 && j.private === false) funde.push({ id: "repo", bereich: "Schlüssel", name: "Fridays Code auf GitHub ist privat", stufe: "hinweis", wert: "öffentlich", rat: "Jeder kann Fridays Code und die Mail-Adresse in den Änderungen lesen (Schlüssel stehen dort nicht). Privat stellen: erst in Friday unter Einstellungen → Immer aktuell einen GitHub-Schlüssel eintragen, dann auf github.com → Settings → Change visibility." });
    else if (r.status === 404 || j.private) funde.push({ id: "repo", bereich: "Schlüssel", name: "Fridays Code auf GitHub ist privat", stufe: "gut", wert: "privat", rat: "" });
  } catch { /* kein Internet – nicht schlimm */ }
}

const GEWICHT = { kritisch: 25, warnung: 10, hinweis: 3, info: 0, gut: 0, unbekannt: 0 };
const REIHE = { kritisch: 0, warnung: 1, hinweis: 2, unbekannt: 3, info: 4, gut: 5 };

export function punkteAus(funde) {
  const abzug = funde.reduce((s, f) => s + (GEWICHT[f.stufe] || 0), 0);
  return Math.max(0, 100 - abzug);
}

let laeuft = null;
/** Den ganzen Check laufen lassen (dauert meist 10–60 s, wegen macOS-Updates und npm). */
export function pruefen({ quelle = "dashboard" } = {}) {
  if (laeuft) return laeuft;
  laeuft = (async () => {
    const start = Date.now();
    const funde = [];
    const { firewallAn } = await pruefeMac(funde);
    await Promise.all([pruefePorts(funde, firewallAn), pruefeFriday(funde), pruefeTailscale(funde), pruefeSchluessel(funde), pruefeRepo(funde)]);
    funde.sort((a, b) => REIHE[a.stufe] - REIHE[b.stufe]);
    const ergebnis = {
      zeit: new Date().toISOString(), dauerMs: Date.now() - start, punkte: punkteAus(funde),
      zaehler: Object.fromEntries(Object.keys(REIHE).map((k) => [k, funde.filter((f) => f.stufe === k).length])),
      funde,
    };
    store.save(NAME, ergebnis);
    eintragen({ bereich: "system", titel: `Schwachstellen-Check: ${ergebnis.punkte}/100`, details: funde.filter((f) => ["kritisch", "warnung"].includes(f.stufe)).map((f) => f.name).join(" · ") || "Keine ernsten Funde.", ok: !ergebnis.zaehler.kritisch, quelle });
    return ergebnis;
  })().finally(() => { laeuft = null; });
  return laeuft;
}

export const letzter = () => store.load(NAME, null);
export const laeuftGerade = () => Boolean(laeuft);

/** Kurzer Satz zum Vorlesen. */
export function satz(e) {
  const ernst = e.funde.filter((f) => ["kritisch", "warnung"].includes(f.stufe));
  if (!ernst.length) return `Schwachstellen-Check fertig: ${e.punkte} von 100 Punkten. Keine ernsten Lücken bei mir oder auf deinem Mac gefunden.`;
  return `Schwachstellen-Check fertig: ${e.punkte} von 100 Punkten. ${ernst.length === 1 ? "Eine Sache" : `${ernst.length} Sachen`} solltest du ansehen, zuerst: ${ernst.slice(0, 2).map((f) => f.name).join(" und ")}. Die Tipps stehen im Cockpit unter Sicherheit.`;
}

/** Sprachbefehle. Bewusst nur für Friday und den eigenen Mac – es gibt kein Ziel zum Angreifen. */
export async function quickCommand(text) {
  const t = String(text || "").toLowerCase();
  const selbst = /schwachstell|sicherheitsl(ü|ue)cke|pentest|penetrationstest|decepticon|hack (dich|mich|friday|meinen mac)|(prüf|pruef|check|teste?|scan).{0,50}(auf )?(lücken|luecken|sicherheit|angreifbar|hacker)|(bin ich|ist friday|ist mein mac) (angreifbar|hackbar|sicher vor hackern)/.test(t);
  if (!selbst) return null;
  // Fremde Ziele lehnt Friday klar ab.
  if (/(hack|greif|scann?e?|pentest).{0,40}(von (meinem )?nachbar|fremd|andere[nrs]?|firma|server von|webseite von|wlan von|\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})/.test(t)) {
    return { answer: "Fremde Geräte, Webseiten oder Netze prüfe oder greife ich nicht an – das ist ohne Erlaubnis des Besitzers strafbar. Ich prüfe gern mich selbst und deinen Mac. Sag dafür: „Friday, prüf dich auf Sicherheitslücken.“" };
  }
  const e = await pruefen({ quelle: "sprache" });
  return { answer: satz(e), actions: ["cockpit:sicherheit"] };
}

export function selbstcheckRouten(app, asyncRoute) {
  app.get("/api/sicherheit/selbstcheck", (_req, res) => res.json({ ergebnis: letzter(), laeuft: laeuftGerade() }));
  app.post("/api/sicherheit/selbstcheck", asyncRoute(async (_req, res) => res.json(await pruefen({ quelle: "dashboard" }))));
}

/** Einmal pro Woche von selbst prüfen und bei kritischen Funden Bescheid geben. */
export function selbstcheckStart() {
  const WOCHE = 7 * 864e5;
  const pruefeFaellig = async () => {
    const l = letzter();
    if (l && Date.now() - Date.parse(l.zeit) < WOCHE) return;
    const e = await pruefen({ quelle: "automatisch" }).catch(() => null);
    if (e?.zaehler?.kritisch) {
      import("./notify.js").then((n) => n.notifyAll("🛡 Friday-Sicherheit", `Der wöchentliche Schwachstellen-Check hat ${e.zaehler.kritisch} ernste Lücke(n) gefunden: ${e.funde.filter((f) => f.stufe === "kritisch").map((f) => f.name).slice(0, 2).join(", ")}. Tipps im Cockpit unter Sicherheit.`)).catch(() => {});
    }
  };
  setTimeout(() => { pruefeFaellig().catch(() => {}); setInterval(() => pruefeFaellig().catch(() => {}), 6 * 3600e3).unref?.(); }, 10 * 60e3).unref?.();
}
