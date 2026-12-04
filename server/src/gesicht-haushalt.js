// Haushalts-Erkennung (v4.0.0): Friday erkennt NUR die Personen, die sich selbst angelernt haben
// (gedacht für Kevin und seine Frau, höchstens 2 Personen). Ähnlich wie Apple HomeKit.
//
// Regeln (fest im Code, nicht per API änderbar):
//   · Anlernen nur mit ausdrücklicher Zustimmung der Person selbst (Häkchen beim Einrichten).
//   · Gespeichert werden nur Zahlen-Merkmale (128 Werte pro Foto), keine Bilder. Verschlüsselt (AES-256-GCM),
//     Datei nur für den Mac-Benutzer lesbar (0600), bleibt auf dem Mac. Die Merkmale verlassen den Server nie.
//   · Fremde Gesichter: werden nur mit den angelernten Personen verglichen und heißen dann
//     „unbekannte Person“. Nichts davon wird gespeichert, protokolliert oder wiedererkannt.
//   · Jede Person lässt sich jederzeit vollständig löschen.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { DATA_DIR, config } from "./config.js";

export const MAX_PERSONEN = 2;
export const MERKMALE = 128;
export const MIN_PROBEN = 3, MAX_PROBEN = 8;
// Abstand im Merkmalsraum: unter 0,5 = dieselbe Person (strenger als der Standard 0,6 → weniger Verwechslungen).
export const SCHWELLE = 0.5;

const datei = () => path.join(process.env.FRIDAY_DATA_DIR ? path.resolve(process.env.FRIDAY_DATA_DIR) : DATA_DIR, "gesicht-haushalt.bin");

function schluessel() {
  const geheim = String(process.env.FRIDAY_GESICHT_SCHLUESSEL || config?.sessionSecret || process.env.SESSION_SECRET || "");
  if (geheim.length < 32) throw Object.assign(new Error("SESSION_SECRET fehlt – ohne ihn speichert Friday keine Gesichtsmerkmale."), { status: 503 });
  return crypto.createHash("sha256").update("friday-gesicht-haushalt:" + geheim).digest();
}

function verschluesseln(obj) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", schluessel(), iv);
  const daten = Buffer.concat([c.update(JSON.stringify(obj), "utf8"), c.final()]);
  return Buffer.concat([Buffer.from("FGH1"), iv, c.getAuthTag(), daten]);
}
function entschluesseln(buf) {
  if (buf.subarray(0, 4).toString() !== "FGH1") throw new Error("Unbekanntes Format");
  const d = crypto.createDecipheriv("aes-256-gcm", schluessel(), buf.subarray(4, 16));
  d.setAuthTag(buf.subarray(16, 32));
  return JSON.parse(Buffer.concat([d.update(buf.subarray(32)), d.final()]).toString("utf8"));
}

let zustand = null;
function lesen() {
  if (zustand) return zustand;
  try { zustand = entschluesseln(fs.readFileSync(datei())); }
  catch { zustand = { personen: [] }; }
  if (!Array.isArray(zustand.personen)) zustand.personen = [];
  return zustand;
}
function speichern() {
  const f = datei();
  fs.mkdirSync(path.dirname(f), { recursive: true, mode: 0o700 });
  if (!zustand.personen.length) { try { fs.unlinkSync(f); } catch { /* schon weg */ } return; }
  const tmp = f + ".tmp";
  fs.writeFileSync(tmp, verschluesseln(zustand), { mode: 0o600 });
  fs.renameSync(tmp, f);
}

const fehler = (text, status = 400) => Object.assign(new Error(text), { status });
const gueltigerVektor = (v) => Array.isArray(v) && v.length === MERKMALE && v.every((x) => typeof x === "number" && Number.isFinite(x) && Math.abs(x) < 10);
const abstand = (a, b) => { let s = 0; for (let i = 0; i < MERKMALE; i++) { const d = a[i] - b[i]; s += d * d; } return Math.sqrt(s); };
const nameOk = (n) => String(n || "").trim().replace(/\s+/g, " ").slice(0, 30);

/** Übersicht ohne Merkmale (geht ans Dashboard). */
export function status() {
  const d = lesen();
  return {
    personen: d.personen.map((p) => ({ id: p.id, name: p.name, proben: p.proben.length, seit: p.seit, zustimmung: p.zustimmung?.am || null })),
    max: MAX_PERSONEN, frei: Math.max(0, MAX_PERSONEN - d.personen.length),
    regeln: "Nur angelernte Haushaltsmitglieder mit Zustimmung. Fremde heißen „unbekannte Person“ und werden nicht gespeichert. Alles bleibt verschlüsselt auf dem Mac.",
  };
}

/** Person anlernen (neu) oder nachschärfen (gleicher Name). */
export function anlernen({ name, proben, zustimmung } = {}) {
  if (zustimmung !== true) throw fehler("Ohne Zustimmung der Person lernt Friday kein Gesicht an.");
  const n = nameOk(name);
  if (!n) throw fehler("Bitte einen Namen eintragen.");
  if (!Array.isArray(proben) || proben.length < MIN_PROBEN || proben.length > MAX_PROBEN || !proben.every(gueltigerVektor)) {
    throw fehler(`Es braucht ${MIN_PROBEN} bis ${MAX_PROBEN} gültige Gesichts-Aufnahmen.`);
  }
  const d = lesen();
  let p = d.personen.find((x) => x.name.toLowerCase() === n.toLowerCase());
  const m = mittel(proben);
  // Nachschärfen nur mit dem eigenen Gesicht: Niemand kann sich unter einem fremden Namen dazuschreiben.
  if (p && erkenneIntern(m)?.id !== p.id) throw fehler(`Dieses Gesicht passt nicht zu „${p.name}“. Nur ${p.name} selbst kann nachschärfen.`, 409);
  if (!p) {
    if (d.personen.length >= MAX_PERSONEN) throw fehler(`Es sind schon ${MAX_PERSONEN} Personen angelernt. Erst eine löschen.`, 409);
    // Schutz: Ein Gesicht, das schon zu einer anderen angelernten Person passt, wird nicht als zweite Person gespeichert.
    const schon = erkenneIntern(m);
    if (schon) throw fehler(`Dieses Gesicht ist schon als „${schon.name}“ angelernt.`, 409);
    p = { id: "p-" + crypto.randomBytes(6).toString("hex"), name: n, seit: new Date().toISOString(), proben: [] };
    d.personen.push(p);
  }
  p.zustimmung = { am: new Date().toISOString(), text: "Person hat beim Einrichten selbst zugestimmt (lokale Speicherung, löschbar)." };
  p.proben = [...p.proben, ...proben.map((v) => v.map((x) => Math.round(x * 1e5) / 1e5))].slice(-MAX_PROBEN);
  speichern();
  return status();
}

function mittel(proben) {
  const m = new Array(MERKMALE).fill(0);
  for (const v of proben) for (let i = 0; i < MERKMALE; i++) m[i] += v[i] / proben.length;
  return m;
}

function erkenneIntern(v) {
  let best = null;
  for (const p of lesen().personen) {
    const a = Math.min(...p.proben.map((x) => abstand(x, v)));
    if (a < SCHWELLE && (!best || a < best.abstand)) best = { id: p.id, name: p.name, abstand: a };
  }
  return best;
}

/** Vergleicht ein Gesicht mit den angelernten Personen. Speichert NICHTS. */
export function erkennen(merkmal) {
  if (!gueltigerVektor(merkmal)) throw fehler("Ungültige Gesichtsmerkmale.");
  const t = erkenneIntern(merkmal);
  if (!t) return { erkannt: false, name: "unbekannte Person" };
  return { erkannt: true, id: t.id, name: t.name, sicherheit: Math.round((1 - t.abstand / SCHWELLE) * 100) };
}

export function loeschen(id) {
  const d = lesen();
  const vorher = d.personen.length;
  d.personen = id === "alle" ? [] : d.personen.filter((p) => p.id !== id);
  if (d.personen.length === vorher) throw fehler("Person nicht gefunden.", 404);
  speichern();
  return status();
}

export function gesichtHaushaltRouten(app) {
  const r = (fn) => (req, res) => { try { res.json({ ok: true, ...fn(req) }); } catch (e) { res.status(e.status || 500).json({ ok: false, error: e.message }); } };
  app.get("/api/gesicht/haushalt", r(() => status()));
  app.post("/api/gesicht/anlernen", r((req) => anlernen(req.body || {})));
  app.post("/api/gesicht/erkennen", r((req) => {
    const liste = Array.isArray(req.body?.gesichter) ? req.body.gesichter.slice(0, 6) : [req.body?.merkmal];
    return { treffer: liste.map((m) => erkennen(m)) };
  }));
  app.delete("/api/gesicht/person/:id", r((req) => loeschen(String(req.params.id))));
}

export function _resetFuerTests() { zustand = null; }
