// Face Intelligence: datensparsame, lokale Steuerung.
// Die API speichert ausschließlich Einstellungen. Keine Bilder, Gesichtsvorlagen,
// Namen oder biometrischen Merkmale werden hier verarbeitet oder gespeichert.
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "./config.js";
import * as haushalt from "./gesicht-haushalt.js";

// v4.0.0: "recognition" = Haushalts-Erkennung (gesicht-haushalt.js). Erst möglich, wenn sich
// mindestens eine Person selbst mit Zustimmung angelernt hat. Fremde bleiben „unbekannte Person“.
const angelernt = () => { try { return haushalt.status().personen.length; } catch { return 0; } };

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
  const n = angelernt();
  const d = lesen();
  return { ...d, mode: d.mode === "recognition" && !n ? "detection" : d.mode,
    recognitionAvailable: n > 0, recognitionLocked: n === 0, haushaltPersonen: n,
    availableModes: n ? ["detection", "security", "recognition"] : ["detection", "security"],
    note: "Kamera-Erkennung muss in Eve auf echter Hardware separat geprüft werden." };
}
export function faceIntelligenceEinstellungen(neu = {}) {
  const d = lesen();
  if (neu.mode !== undefined) {
    if (!MODI.has(neu.mode)) throw Object.assign(new Error("Unbekannter Modus."), { status: 400 });
    if (neu.mode === "recognition" && !angelernt()) {
      throw Object.assign(new Error("Erst eine Person aus dem Haushalt mit Zustimmung anlernen (Vision → Haushalts-Erkennung)."), { status: 423 });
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
