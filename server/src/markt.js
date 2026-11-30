// Fridays Markt-Radar: lokale Kronos-Prognosen. Kontostände und echter Handel laufen ausschließlich über Revolut X.
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { DATA_DIR, ROOT } from "./config.js";

const PYTHON = path.resolve(ROOT, "..", ".venv", "bin", "python");
const SCRIPT = path.join(ROOT, "tools", "markt.py");
const KRONOS = path.resolve(ROOT, "..", "kronos");
export const MAERKTE = { gold: "Gold", bitcoin: "Bitcoin", ethereum: "Ethereum" };
const FRESH_MS = 30 * 60 * 1000;

const CACHE_FILE = path.join(DATA_DIR, "markt-cache.json");
const cache = {};   // asset -> { at, data }  (auch auf der Platte, damit nach Neustart sofort etwas da ist)
const state = {};   // asset -> { status, seit, error }
let queue = Promise.resolve();
try { Object.assign(cache, JSON.parse(fs.readFileSync(CACHE_FILE, "utf8"))); } catch { /* noch nichts gerechnet */ }
function persistCache() {
  try { fs.mkdirSync(DATA_DIR, { recursive: true }); fs.writeFileSync(CACHE_FILE, JSON.stringify(cache)); } catch { /* egal */ }
}
const isBusyState = (s) => Boolean(s) && ["rechnet", "wartet"].includes(s.status);
export function marktBusy() {
  return Object.values(state).some(isBusyState);
}

export function marktReady() {
  return fs.existsSync(PYTHON) && fs.existsSync(SCRIPT) && fs.existsSync(path.join(KRONOS, "model"));
}

export function signalOf(d) {
  const higher = Number(d?.hoeher), count = Number(d?.anzahl);
  if (!Number.isFinite(higher) || !Number.isFinite(count) || count <= 0 || higher < 0 || higher > count) return "abwarten";
  const share = higher / count;
  return share >= 0.7 ? "kaufen" : share <= 0.3 ? "verkaufen" : "abwarten";
}

function runForecast(asset) {
  return new Promise((resolve) => {
    const proc = spawn(PYTHON, [SCRIPT, asset, "100", "24"], { env: { ...process.env, FRIDAY_KRONOS_DIR: KRONOS } });
    let out = "", err = "", done = false;
    const finish = (r) => { if (!done) { done = true; clearTimeout(timer); resolve(r); } };
    // Hängt der Download oder die Rechnung, nach 10 Minuten abbrechen.
    const timer = setTimeout(() => { proc.kill("SIGKILL"); finish({ error: "Die Rechnung hat zu lange gedauert." }); }, 10 * 60 * 1000);
    proc.on("error", (e) => finish({ error: `Kronos ließ sich nicht starten (${e.code || e.message}).` }));
    proc.stdout.on("data", (c) => { out += c.toString(); });
    proc.stderr.on("data", (c) => { err = (err + c.toString()).slice(-1500); });
    proc.on("close", (code) => {
      const line = out.trim().split("\n").pop() || "";
      try {
        const data = JSON.parse(line);
        if (data.error) return finish({ error: data.error });
        if (code !== 0) return finish({ error: `Abbruch (Code ${code})` });
        finish({ data });
      } catch {
        finish({ error: (err.trim().split("\n").pop() || `Abbruch (Code ${code})`).slice(0, 300) });
      }
    });
  });
}

// Neue Rechnung anstoßen (immer nur eine gleichzeitig, der Rest wartet in der Schlange).
function startRefresh(asset) {
  if (isBusyState(state[asset])) return;
  state[asset] = { status: "wartet", seit: Date.now() };
  queue = queue.then(async () => {
    state[asset] = { status: "rechnet", seit: Date.now() };
    const r = await runForecast(asset);
    if (r.data) {
      cache[asset] = { at: Date.now(), data: r.data };
      state[asset] = { status: "fertig" };
      persistCache();
    } else state[asset] = { status: "fehler", error: r.error };
  }).catch((e) => { state[asset] = { status: "fehler", error: String(e?.message || e).slice(0, 200) }; }); // Warteschlange nie blockieren
}

// Liefert sofort die letzte Prognose (auch wenn sie älter ist) und rechnet bei Bedarf im Hintergrund neu.
export function getForecast(asset, { force = false } = {}) {
  if (!MAERKTE[asset]) return { status: "fehler", error: "Unbekannter Markt" };
  if (!marktReady()) return { status: "fehler", error: "Kronos ist auf diesem Mac nicht installiert." };
  const c = cache[asset];
  const veraltet = !c || Date.now() - c.at >= FRESH_MS;
  if (force || veraltet) startRefresh(asset);
  const s = state[asset] || { status: "fertig" };
  const laeuft = isBusyState(s);
  if (c) return { status: "fertig", at: c.at, data: c.data, signal: signalOf(c.data), veraltet, aktualisiert: laeuft, error: s.status === "fehler" ? s.error : undefined };
  return { status: s.status, seit: s.seit, error: s.error };
}

// Für das Vorladen: nur rechnen, wenn die Prognose älter als maxAlterMs ist.
export function warmForecast(asset, maxAlterMs) {
  if (!marktReady() || marktBusy()) return false;
  const c = cache[asset];
  if (c && Date.now() - c.at < maxAlterMs) return false;
  startRefresh(asset);
  return true;
}
