// Live-Werte für die System-Zentrale: Prozessor, Arbeitsspeicher, Speicherplatz, Fridays eigener Verbrauch.
// Alles lokal vom Mac gelesen (Node "os"/"fs"), kostet nichts und braucht kein Internet.
import os from "node:os";
import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { DATA_DIR } from "./config.js";

const GB = 1024 ** 3;
const MB = 1024 ** 2;
const rund = (v, s = 1) => Math.round(v * 10 ** s) / 10 ** s;

// CPU-Auslastung = Unterschied zwischen zwei Messungen der Prozessor-Zeiten.
function cpuZeiten() {
  let idle = 0, total = 0;
  for (const c of os.cpus()) {
    for (const [k, v] of Object.entries(c.times)) { total += v; if (k === "idle") idle += v; }
  }
  return { idle, total };
}
let letzte = cpuZeiten();
let letzteProzent = 0;
const verlauf = []; // { t, cpu, ram } – die letzten 60 Messungen (alle ~5 s)

function messen() {
  const jetzt = cpuZeiten();
  const dT = jetzt.total - letzte.total;
  const dI = jetzt.idle - letzte.idle;
  if (dT > 0) letzteProzent = Math.max(0, Math.min(100, Math.round((1 - dI / dT) * 100)));
  letzte = jetzt;
  const ram = Math.round((1 - os.freemem() / os.totalmem()) * 100);
  verlauf.push({ t: Date.now(), cpu: letzteProzent, ram });
  while (verlauf.length > 60) verlauf.shift();
}
messen();
setInterval(messen, 5000).unref();

function speicherplatz() {
  try {
    const s = fs.statfsSync(os.homedir());
    const gesamt = s.blocks * s.bsize;
    const frei = s.bavail * s.bsize;
    return { gesamtGB: rund(gesamt / GB), freiGB: rund(frei / GB), prozent: Math.round((1 - frei / gesamt) * 100) };
  } catch {
    return null;
  }
}

// Größe von Fridays Datenordner (Gedächtnis, Archiv, Einstellungen). Höchstens 2 Ebenen tief, damit es schnell bleibt.
function ordnerGroesse(dir, tiefe = 0) {
  let summe = 0;
  try {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isFile()) summe += fs.statSync(p).size;
      else if (e.isDirectory() && tiefe < 2) summe += ordnerGroesse(p, tiefe + 1);
    }
  } catch { /* fehlt */ }
  return summe;
}
let datenCache = { t: 0, mb: 0 };
function datenMB() {
  if (Date.now() - datenCache.t > 60000) datenCache = { t: Date.now(), mb: rund(ordnerGroesse(DATA_DIR) / MB) };
  return datenCache.mb;
}

// v5.5.0: Grafikchip (GPU) und Netzwerk-Tempo für die Kommandozentrale. Nur messen, solange jemand
// hinschaut (Abruf von /api/system/live in den letzten 5 s), damit im Leerlauf nichts läuft.
// macOS: ioreg „Device Utilization %“ (ohne Admin-Rechte) und netstat -ibn (Byte-Zähler je Schnittstelle).
// Linux: /proc/net/dev. GPU gibt es nur am Mac, sonst null.
const extra = { gpu: null, netz: null, t: 0, laeuft: false, vorher: null };
const lauf = (cmd, args) => new Promise((ok) => {
  execFile(cmd, args, { timeout: 3000, maxBuffer: 2 * MB }, (err, out) => ok(err ? "" : String(out)));
});
/** Summe empfangener/gesendeter Bytes aller echten Schnittstellen (ohne lo0/Loopback). */
export function netzBytes(text, plattform = process.platform) {
  let rx = 0, tx = 0, gefunden = false;
  if (plattform === "darwin") {
    for (const zeile of text.split("\n")) {
      if (!zeile.includes("<Link#")) continue; // eine Zeile pro Schnittstelle
      const t = zeile.trim().split(/\s+/);
      const name = t[0].replace(/\*$/, "");
      if (/^(lo|gif|stf|anpi|utun|awdl|llw|bridge)\d/.test(name)) continue; // Loopback, Tunnel (Tailscale zählt sonst doppelt), AirDrop
      const ib = Number(t[t.length - 5]), ob = Number(t[t.length - 2]);
      if (Number.isFinite(ib) && Number.isFinite(ob)) { rx += ib; tx += ob; gefunden = true; }
    }
  } else {
    for (const zeile of text.split("\n").slice(2)) {
      const [name, rest] = zeile.split(":");
      if (!rest || name.trim() === "lo") continue;
      const t = rest.trim().split(/\s+/).map(Number);
      if (Number.isFinite(t[0]) && Number.isFinite(t[8])) { rx += t[0]; tx += t[8]; gefunden = true; }
    }
  }
  return gefunden ? { rx, tx } : null;
}
/** GPU-Auslastung aus ioreg (Apple-Chips und Intel-Macs mit Grafikchip). */
export function gpuProzent(text) {
  const werte = [...String(text).matchAll(/"Device Utilization %"\s*=\s*(\d+)/g)].map((m) => Number(m[1]));
  return werte.length ? Math.max(0, Math.min(100, Math.max(...werte))) : null;
}
async function extraMessen() {
  if (extra.laeuft) return;
  extra.laeuft = true;
  try {
    const mac = process.platform === "darwin";
    const [netzText, gpuText] = await Promise.all([
      mac ? lauf("/usr/sbin/netstat", ["-ibn"]) : fs.promises.readFile("/proc/net/dev", "utf8").catch(() => ""),
      mac ? lauf("/usr/sbin/ioreg", ["-r", "-d", "1", "-w", "0", "-c", "IOAccelerator"]) : Promise.resolve(""),
    ]);
    extra.gpu = gpuProzent(gpuText);
    const b = netzBytes(netzText);
    const jetzt = Date.now();
    if (b && extra.vorher && jetzt > extra.vorher.t) {
      const s = (jetzt - extra.vorher.t) / 1000;
      // KB/s; negative Werte (Zähler übergelaufen/Schnittstelle neu) → 0
      extra.netz = { rein: Math.max(0, Math.round((b.rx - extra.vorher.rx) / 1024 / s)), raus: Math.max(0, Math.round((b.tx - extra.vorher.tx) / 1024 / s)) };
    }
    if (b) extra.vorher = { ...b, t: jetzt };
  } catch { /* Messung ist nur Beiwerk */ }
  extra.laeuft = false;
}

export function systemLive() {
  if (Date.now() - extra.t > 4000) { extra.t = Date.now(); extraMessen(); }
  const mem = process.memoryUsage();
  const ramGesamt = os.totalmem(), ramFrei = os.freemem();
  const plattform = { darwin: "macOS", linux: "Linux", win32: "Windows" }[process.platform] || process.platform;
  return {
    zeit: Date.now(),
    cpu: {
      prozent: letzteProzent,
      kerne: os.cpus().length,
      modell: (os.cpus()[0]?.model || "").replace(/\s+/g, " ").trim(),
      last: os.loadavg().map((v) => rund(v, 2)),
    },
    ram: { gesamtGB: rund(ramGesamt / GB), belegtGB: rund((ramGesamt - ramFrei) / GB), prozent: Math.round((1 - ramFrei / ramGesamt) * 100) },
    platte: speicherplatz(),
    friday: { ramMB: Math.round(mem.rss / MB), heapMB: Math.round(mem.heapUsed / MB), laufzeit: Math.round(process.uptime()), node: process.version, datenMB: datenMB() },
    rechner: { plattform, version: os.release(), laufzeit: Math.round(os.uptime()), arch: process.arch },
    verlauf: verlauf.map((v) => ({ cpu: v.cpu, ram: v.ram })),
    gpu: extra.gpu == null ? null : { prozent: extra.gpu },
    netz: extra.netz, // { rein, raus } in KB/s, ab dem 2. Abruf

  };
}
