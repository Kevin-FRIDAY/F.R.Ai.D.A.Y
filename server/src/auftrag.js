// Wie weit Friday mit einem Auftrag ist (für den Arbeits-Balken im Dashboard).
import { EventEmitter } from "node:events";
const stand = new Map(); // Kanal -> { schritt, prozent, text, seit, aktualisiert }

// v10.0.0 Echtzeit-Antworten: Was Claude gerade schreibt, Wort für Wort (GET /api/auftrag/live, Server-Sent Events).
const liveBus = new EventEmitter();
liveBus.setMaxListeners(50);
const liveStand = new Map(); // Kanal -> { text, at }
/** Regie-Zeichen ([witzig], [lacht] …) gehören nicht in den Live-Text. */
export const liveSauber = (t) => String(t || "").replace(/\[[a-zäöüß]{3,12}\]/gi, " ").replace(/\[[a-zäöüß]*$/i, "").replace(/\s+/g, " ").trimStart();
export function liveText(kanal, text) {
  const t = liveSauber(text).slice(-600);
  liveStand.set(kanal, { text: t, at: Date.now() });
  liveBus.emit("live", { kanal, text: t });
}
export function liveEnde(kanal) {
  if (!liveStand.has(kanal)) return;
  liveStand.delete(kanal);
  liveBus.emit("live", { kanal, text: "", ende: true });
}
export function liveRoute(app) {
  app.get("/api/auftrag/live", (req, res) => {
    const kanal = String(req.query.kanal || "web").slice(0, 30);
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders?.();
    const schreib = (e) => { if (e.kanal === kanal) { try { res.write(`data: ${JSON.stringify(e)}\n\n`); } catch { /* zu */ } } };
    liveBus.on("live", schreib);
    try { res.write(": bereit\n\n"); } catch { /* egal */ }
    const puls = setInterval(() => { try { res.write(": puls\n\n"); } catch { /* egal */ } }, 20000);
    req.on("close", () => { liveBus.off("live", schreib); clearInterval(puls); });
  });
}

const NAMEN = {
  web_search: "sucht im Netz", world_news: "liest die Weltnachrichten", lookup: "schlägt nach", orte_zeigen: "markiert die Orte auf dem Globus", get_weather: "holt das Wetter",
  remember: "merkt sich etwas", set_reminder: "stellt eine Erinnerung", add_task: "schreibt eine Aufgabe auf", mac: "arbeitet am Mac",
  open_app: "öffnet eine App", dokument_erstellen: "schreibt das Dokument", fragebogen_erstellen: "erstellt den Fragebogen", tabelle_erstellen: "baut die Excel-Tabelle", anrufe: "schickt die Nachricht",
  werkstatt: "baut in der Werkstatt", webseite_bauen: "baut die Webseite", spiel_bauen: "programmiert das Spiel", crypto: "holt Kurse", route_planen: "plant die Route", currency: "rechnet Währungen um", werkzeugkasten: "nimmt ein Werkzeug aus dem Werkzeugkasten",
  webseiten_vergleichen: "liest und vergleicht die Webseiten", webseite_lesen: "liest die Webseite", foto_machen: "macht das Foto",
};
export const werkzeugName = (n) => NAMEN[n] || `benutzt ${String(n).replace(/_/g, " ")}`;

export function setzeAuftrag(kanal, schritt, prozent, text, werkzeuge) {
  const alt = stand.get(kanal);
  const jetzt = Date.now();
  const weiter = alt && schritt !== "verstehen";
  const wz = Array.isArray(werkzeuge) ? werkzeuge.map(String).slice(0, 8) : weiter ? alt.werkzeuge || [] : [];
  stand.set(kanal, { schritt, prozent: Math.max(weiter ? alt.prozent : 0, prozent), text, seit: weiter ? alt.seit : jetzt, aktualisiert: jetzt, werkzeuge: wz });
}
// Alle Aufträge, die gerade laufen (für das 3D-Büro: welcher Agent arbeitet gerade?).
export function laufendeAuftraege(maxAlterMs = 120000) {
  const jetzt = Date.now();
  const out = [];
  for (const [kanal, a] of stand) {
    if (a.schritt === "fertig" || a.schritt === "fehler") continue;
    if (jetzt - a.aktualisiert > maxAlterMs) continue;
    out.push({ kanal, ...a });
  }
  return out;
}
export function auftragFertig(kanal, ok = true) {
  const alt = stand.get(kanal);
  if (alt) stand.set(kanal, { ...alt, schritt: ok ? "fertig" : "fehler", prozent: 100, aktualisiert: Date.now() });
}
export function auftragStand(kanal) {
  return stand.get(kanal) || null;
}
