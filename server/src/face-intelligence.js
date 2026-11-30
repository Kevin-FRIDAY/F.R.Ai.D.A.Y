// Face Intelligence: datensparsame, lokale Steuerung.
// Die API speichert ausschließlich Einstellungen. Keine Bilder, Gesichtsvorlagen,
// Namen oder biometrischen Merkmale werden hier verarbeitet oder gespeichert.
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "./config.js";

const DATEI = path.join(DATA_DIR, "face-intelligence.json");
const MODI = new Set(["detection", "recognition", "security"]);
const STANDARD = Object.freeze({
  enabled: false,
  mode: "detection",
  localOnly: true,
  storeImages: false,
  storeBiometrics: false,
  recognitionAvailable: false,
  recognitionLocked: true,
});

let zustand;
function lesen() {
  if (zustand) return zustand;
  try {
    const gespeichert = JSON.parse(fs.readFileSync(DATEI, "utf8"));
    zustand = { ...STANDARD, enabled: gespeichert.enabled === true,
      mode: MODI.has(gespeichert.mode) ? gespeichert.mode : STANDARD.mode };
  } catch {
    zustand = { ...STANDARD };
  }
  return zustand;
}
function speichern() {
  fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  const tmp = DATEI + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(zustand, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, DATEI);
}
export function faceIntelligenceStatus() {
  return { ...lesen(), availableModes: ["detection", "security"],
    note: "Kamera-Erkennung muss in Eve auf echter Hardware separat geprüft werden." };
}
export function faceIntelligenceEinstellungen(neu = {}) {
  const d = lesen();
  if (neu.mode !== undefined) {
    if (!MODI.has(neu.mode)) throw Object.assign(new Error("Unbekannter Modus."), { status: 400 });
    if (neu.mode === "recognition") {
      throw Object.assign(new Error("Gesichtserkennung mit Identifizierung bleibt gesperrt, bis lokale Einwilligung, sichere Vorlagenverwaltung und Hardwaretests umgesetzt sind."), { status: 423 });
    }
    d.mode = neu.mode;
  }
  if (neu.enabled !== undefined) {
    if (typeof neu.enabled !== "boolean") throw Object.assign(new Error("enabled muss true oder false sein."), { status: 400 });
    d.enabled = neu.enabled;
  }
  // Datenschutz-Festwerte dürfen nicht über die API gelockert werden.
  d.localOnly = true;
  d.storeImages = false;
  d.storeBiometrics = false;
  d.recognitionAvailable = false;
  d.recognitionLocked = true;
  speichern();
  return faceIntelligenceStatus();
}
export function faceIntelligenceRouten(app) {
  app.get("/api/face-intelligence", (_req, res) => res.json(faceIntelligenceStatus()));
  app.patch("/api/face-intelligence", (req, res) => {
    try { res.json(faceIntelligenceEinstellungen(req.body || {})); }
    catch (err) { res.status(err.status || 400).json({ error: err.message }); }
  });
}
export function _faceIntelligenceResetForTests() { zustand = undefined; }
