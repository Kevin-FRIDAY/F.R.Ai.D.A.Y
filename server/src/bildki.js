// v13.10.0 (Teil 6) Ideen-Tresor: Bilder malen auf dem Mac – lokal, ohne Internet und ohne Kosten.
// Spricht die A1111-kompatible Schnittstelle an, die Draw Things („HTTP-Server“ in den Einstellungen) und
// Stable-Diffusion-WebUI/Forge anbieten. Bilder landen in ~/Friday-Archiv/Bilder.
import fs from "node:fs";
import path from "node:path";
import { ARCHIV_DIR } from "./archiv.js";
import { verbindung } from "./ideen-verbindung.js";
import { holeJson, heuteKey } from "./ideen-hilfe.js";

const basis = (x) => String(x.url || "http://127.0.0.1:7860").replace(/\/+$/, "");
export const R_MAL = /^(?:mal|male|zeichne|zeichnen|erstell|erstelle|generier|generiere|mach)(?: mir)?(?: bitte)?(?: ein(?:en)?)?(?: bild| foto| gemälde| zeichnung)?(?: von| mit)?\s+(.{3,300})$/;
export function prompt(text) {
  return String(text).replace(/^(ein(en|e)?|das|die|der)\s+/i, "").replace(/\s*(bitte|auf dem mac|lokal)\s*$/i, "").trim();
}
let laeuft = false;
export async function malen(beschreibung, x = v.werte()) {
  if (laeuft) return { ok: false, error: "Ich male gerade noch ein Bild." };
  laeuft = true;
  try {
    const j = await holeJson(`${basis(x)}/sdapi/v1/txt2img`, { ms: 240000, method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ prompt: beschreibung, negative_prompt: "blurry, low quality, text, watermark", steps: Number(x.schritte) || 20, width: 768, height: 768, cfg_scale: 6 }) });
    const b64 = j?.images?.[0];
    if (!b64) return { ok: false, error: "Die Bild-KI hat kein Bild geliefert." };
    const ordner = path.join(ARCHIV_DIR, "Bilder", String(new Date().getFullYear()));
    fs.mkdirSync(ordner, { recursive: true });
    const name = `${heuteKey()} ${beschreibung.replace(/[^\wäöüß -]/gi, "").slice(0, 50).trim() || "Bild"} ${Date.now().toString(36)}.png`;
    fs.writeFileSync(path.join(ordner, name), Buffer.from(b64, "base64"));
    return { ok: true, datei: path.join("Bilder", String(new Date().getFullYear()), name) };
  } finally { laeuft = false; }
}
export async function quickCommand(t, roh = t) {
  const m = String(roh).replace(/^\s*(hey |hallo )?friday[,!]?\s*/i, "").match(new RegExp(R_MAL.source, "i"));
  if (!m || !/^(mal|male|zeichne)\b/i.test(roh.replace(/^\s*(hey |hallo )?friday[,!]?\s*/i, "")) && !/\bbild\b/i.test(roh)) return null;
  if (/\b(video|film|spiel|haus|brücke|bruecke|webseite|karte|plan|liste|termin|foto von mir)\b/i.test(m[1])) return null; // andere Werkstätten
  if (!v.bereit()) return null; // ohne Bild-KI am Mac: andere Wege (z. B. Higgsfield/Claude) entscheiden lassen
  const p = prompt(m[1]);
  const r = await malen(p).catch((e) => ({ ok: false, error: /fetch failed|ECONNREFUSED/.test(e.message) ? "Die Bild-KI am Mac ist nicht gestartet. Öffne Draw Things und schalte dort den HTTP-Server an." : e.message }));
  return { answer: r.ok ? `Fertig gemalt: „${p}“. Das Bild liegt im Archiv unter Bilder.` : r.error, actions: r.ok ? ["archiv"] : [] };
}
const v = verbindung({
  id: "bildki", name: "Bild-KI am Mac", emoji: "🎨", kurz: "„Friday, mal mir …“ – Bilder lokal mit Draw Things oder Stable Diffusion, ohne Kosten.",
  hinweis: "Draw Things (App Store, kostenlos) öffnen → Einstellungen → „API-Server“ / „HTTP-Server“ einschalten (Port 7860). Hier die Adresse eintragen. Englische Beschreibungen werden meist besser.",
  felder: [{ name: "url", label: "Adresse", platzhalter: "http://127.0.0.1:7860" }, { name: "schritte", label: "Schritte (Qualität)", platzhalter: "20", pflicht: false }],
  pruefe: async (x) => {
    try { await holeJson(`${basis(x)}/sdapi/v1/options`, { ms: 6000 }); return { ok: true, text: "Bild-KI ist verbunden. Sag „Friday, mal mir …“." }; }
    catch { try { await holeJson(`${basis(x)}/`, { ms: 6000, text: true }); return { ok: true, text: "Bild-KI antwortet. Sag „Friday, mal mir …“." }; } catch (e) { return { ok: false, error: `Unter ${basis(x)} antwortet keine Bild-KI (${e.message}). Ist der HTTP-Server in Draw Things an?` }; } }
  },
  textEin: (x) => `Verbunden · ${basis(x)}`,
});
export const { info, status, einrichten, einstellen, vergessen, command } = v;
