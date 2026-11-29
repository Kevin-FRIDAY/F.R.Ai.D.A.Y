// Friday – Integrationsstatus.
// Diese Datei bildet vorhandene Grundlagen ab. Ein vorhandenes Modul gilt NICHT automatisch
// als vollständig produktionsbereit; Status "grundlage" bedeutet: Code ist vorhanden, Tests/Integration offen.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { IST_EVE } from "./config.js";
import { katalog, istFrei } from "./eve.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const exists = (p) => fs.existsSync(path.join(ROOT, p));

const MODULES = [
  { id: "face-detection", name: "Face Intelligence / Gesichtserkennung ohne Identifizierung", files: ["server/src/wache.js", "dashboard/wache.js"], status: "grundlage", note: "Kamera-Freigaben sind pro Gerät standardmäßig aus und einzeln widerrufbar. Ein Installer für lokale MediaPipe-/EfficientDet-Assets ist vorhanden; Installation und Offline-Prüfung auf dem Zielgerät stehen noch aus. Keine biometrische Identifizierung." },
  { id: "camera-manager", name: "Kamera-Manager", files: ["server/src/wache.js", "dashboard/wache.js"], status: "grundlage", note: "Vorhandene Kamera-Wache und eigene Kameraquellen; RTSP/ONVIF/Continuity Camera müssen je Gerät geprüft werden." },
  { id: "multi-ai", name: "Multi-KI und lokaler Rückfall", files: ["server/src/ki-schwarm.js", "server/src/ollama.js", "server/src/ki-client.js"], status: "grundlage", note: "KI-Schwarm und Ollama sind vorhanden; kostenlose/offline Fallback-Abdeckung separat testen." },
  { id: "world-intelligence", name: "World Intelligence / öffentliche Quellen", files: ["server/src/lagezentrum.js", "server/src/weltintelligenz.js", "server/src/forschung.js"], status: "grundlage", note: "Öffentliche Datenmodule vorhanden; Quellenzeitstempel, Cache und Ausfall-Fallbacks gezielt härten." },
  { id: "agents-missions", name: "Agenten und Mission Control", files: ["server/src/agentenleitung.js", "server/src/missionen.js", "server/src/grossauftrag.js"], status: "grundlage", note: "Agentenleitung und Auftragszerlegung vorhanden; Freigabegrenzen und Wiederanlauf testen." },
  { id: "device-control", name: "Universal Device Control", files: ["server/src/apple.js", "server/src/homeassistant.js", "server/src/hue.js", "server/src/fernseher.js"], status: "grundlage", note: "Mehrere Geräteintegrationen vorhanden; iPhone-/Mac-Abhängigkeit bleibt teilweise bestehen." },
  { id: "diagnostics", name: "Systemdiagnose und Sicherheit", files: ["server/src/systemarzt.js", "server/src/syscheck.js", "server/src/sicherheit.js"], status: "grundlage", note: "Diagnose- und Sicherheitsmodule vorhanden; Alarmierung und Recovery-Abdeckung erweitern." },
  { id: "trading", name: "Trading / Revolut X", files: ["server/src/revolut-x.js", "server/src/revolut-x-bot.js", "server/src/marktplus.js"], status: "grundlage", note: "Marktanalyse, Revolut-X-Anbindung und Bot-Code vorhanden. Echtgeld-Automatik bleibt bis zu separater Risiko-/Order-Prüfung deaktiviert." },
  { id: "command-center", name: "Gehirn-Cockpit und Steuerzentrale", files: ["server/src/cockpit.js", "dashboard/cockpit.js", "dashboard/index.html"], status: "grundlage", note: "Cockpit und Steuerzentrale vorhanden; einheitliche Friday-Ansicht und Live-Kennzahlen fehlen noch." },
  { id: "event-quality", name: "Ereignisbus, Tests und Qualität", files: ["server/src/ereignisbus.js", "server/src/testlabor.js", "server/src/funktionstest.js"], status: "grundlage", note: "Ereignisbus und Testlabor vorhanden; neue Module müssen zusätzliche Integrationstests erhalten." }
];

const PHASES = [
  { id: 1, name: "Bestand und Sicherheitsbasis", status: "aktiv" },
  { id: 2, name: "Gemeinsame Modul- und Ereignisschnittstellen", status: "geplant" },
  { id: 3, name: "Face-/Kamera-Offline-Prüfung und Einwilligungsverwaltung", status: "geplant" },
  { id: 4, name: "World Intelligence: Cache, Quellenzeitstempel, Fallbacks", status: "geplant" },
  { id: 5, name: "Mission Control, Sensoren und Geräteintegration", status: "geplant" },
  { id: 6, name: "Trading: Paper-Tests, Risiko-Gates, Freigabehandel", status: "gesperrt" },
  { id: 7, name: "Friday Command Center und Gesamt-Testlabor", status: "geplant" }
];

export function mark13Status() {
  const module = MODULES.map((m) => ({
    id: m.id,
    name: m.name,
    status: m.files.every(exists) ? m.status : "fehlt",
    vorhanden: m.files.filter(exists),
    fehlend: m.files.filter((p) => !exists(p)),
    hinweis: m.note
  }));
  return {
    projekt: "Friday",
    build: "Integrationsgrundlage",
    produktivFreigegeben: false,
    modus: IST_EVE ? "eve" : "friday",
    stand: new Date().toISOString(),
    funktionsFreigaben: katalog().map((f) => {
      const inFriday = !IST_EVE && istFrei(f.id);
      return {
        id: f.id,
        name: f.name,
        version: f.version || null,
        status: IST_EVE ? "test-offen" : inFriday ? "freigegeben" : "gesperrt",
        inEve: true,
        inFriday,
      };
    }),
    sicherheit: {
      biometrischeIdentifizierung: false,
      unbekanntePersonenIdentifizieren: false,
      tradingEchtgeldAutomatik: false,
      kritischeAktionenOhneFreigabe: false
    },
    module: module,
    phasen: PHASES
  };
}

export function mark13Routen(app) {
  app.get("/api/friday/status", (_req, res) => res.json(mark13Status()));
  // Legacy-Route bleibt für ältere Eve-Builds kompatibel.
  app.get("/api/mark13/status", (_req, res) => res.json(mark13Status()));
}
