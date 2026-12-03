// Geräte-Diagnose (v3.3.3): Diagnose-Schritte vom iPhone/Browser (Mikrofon an/aus, Weckwort gehört, Fehler)
// landen in data/diag-geraete.jsonl. So lässt sich später sehen, warum Friday auf dem Handy nicht reagiert hat.
// Die Datei bleibt klein (höchstens ~3000 Zeilen, danach werden die ältesten verworfen).
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "./config.js";

const DATEI = path.join(DATA_DIR, "diag-geraete.jsonl");
const MAX = 3000;
let zeilen = null;

function laden() {
  if (zeilen) return zeilen;
  try { zeilen = fs.readFileSync(DATEI, "utf8").split("\n").filter(Boolean); } catch { zeilen = []; }
  return zeilen;
}

export function speichern(body, ua = "") {
  const liste = Array.isArray(body.schritte) ? body.schritte.slice(0, 100) : [];
  if (!liste.length) return;
  const geraet = String(body.geraet || "").slice(0, 20);
  const app = body.app === true;
  const ios = (String(ua).match(/OS (\d+[_\d]*) like Mac OS X/) || [])[1]?.replace(/_/g, ".") || "";
  const z = laden();
  const neu = liste.map((s) => JSON.stringify({
    t: new Date(Number(s?.t) || Date.now()).toISOString(), geraet, app, ios,
    stufe: String(s?.stufe || "info").slice(0, 10), text: String(s?.text || "").slice(0, 200),
  }));
  z.push(...neu);
  try {
    if (z.length > MAX) { zeilen = z.slice(-MAX); fs.writeFileSync(DATEI, zeilen.join("\n") + "\n"); }
    else fs.appendFileSync(DATEI, neu.join("\n") + "\n");
  } catch { /* Diagnose darf nie stören */ }
}

export function lesen(n = 300) {
  return laden().slice(-Math.max(1, Math.min(n, MAX))).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
}
