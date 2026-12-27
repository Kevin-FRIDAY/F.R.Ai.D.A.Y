// v16.10.0 Friday vermisst echte Autos auf Fotos und baut danach.
// Kevin: „Kannst du nicht machen, dass sie sich bei echten Autos aus dem Netz die Karosserie, Felgen, Scheiben,
// Türgriffe, Lichter und alles abguckt und dann selbst baut?“
// Das Dashboard schickt bis zu 3 verkleinerte Fotos (Wikimedia Commons, aus autofotos.js). Claude schaut sie an und
// misst die Seitenansicht ab: Dachlinie, Unterkante, Räder, Fensterlinie, Säulen, Lichter, Türgriffe, Felgen.
// Alle Werte sind relativ (0 = Heck, 1 = Front; 0 = Boden, 1 = höchster Punkt). Fridays Bauplan in
// dashboard/autostudio.js (baueAuto) formt die Karosserie dann nach diesen Linien – gebaut wird weiter von Friday selbst,
// es wird nichts aus dem Foto ausgeschnitten oder übernommen. Ergebnis wird je Modell in data/auto-umriss/ gemerkt.
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "./config.js";
import { denke, jsonAus } from "./denker.js";

const ORDNER = () => path.join(DATA_DIR, "auto-umriss");
const ID = /^[a-z0-9][a-z0-9-]{1,59}$/;
const MAX_BILDER = 3, MAX_B64 = 2_000_000;

const SYSTEM = `Du bist Fridays Karosserie-Vermesser. Du bekommst Fotos eines echten Autos und misst dessen Form ab,
damit Friday das Auto als eigenes 3D-Modell nachbauen kann. Antworte NUR mit JSON, ohne Text drumherum.`;

const AUFTRAG = (name) => `Auto: ${name}.
Such dir das Foto, auf dem das Auto am ehesten genau von der Seite zu sehen ist (bei Schrägansicht schätze die reine Seitenansicht).
Koordinaten: x von 0 = hinterstes Ende (Heckstoßfänger) bis 1 = vorderstes Ende (Frontstoßfänger), egal in welche Richtung das Auto auf dem Foto fährt.
y von 0 = Straße bis 1 = höchster Punkt des Dachs (ohne Antenne/Reling). Gib Zahlen mit 3 Nachkommastellen.
{
 "foto": <Nummer des benutzten Fotos, ab 1>,
 "sicher": <0..1 wie gut die Seitenansicht zu sehen war>,
 "oben": [[x,y], … 24 bis 40 Punkte entlang der oberen Kontur von x=0 bis x=1: Heckkante, Heckdeckel/Heckklappe, Heckscheibe, Dach, Frontscheibe, Motorhaube, Nase],
 "unten": [[x,y], … 8 bis 16 Punkte der Unterkante OHNE Radläufe: Heckschürze, Schweller, Frontschürze],
 "raeder": {"hinten_x": , "vorne_x": , "radius": <Radius des Reifens in y-Einheiten>},
 "radlauf": <Abstand Reifen-Oberkante zu Radlauf-Oberkante in y-Einheiten>,
 "fenster_unten": [[x,y], … 5 bis 10 Punkte der Unterkante der Seitenscheiben von hinten nach vorn],
 "fenster_oben": [[x,y], … 5 bis 10 Punkte der Oberkante der Seitenscheiben],
 "saeulen": {"heckscheibe_unten_x": , "dach_hinten_x": , "dach_vorne_x": , "frontscheibe_unten_x": , "b_saeule_x": , "c_saeule_x": <oder null>},
 "schulter_y": <Höhe der Schulterlinie/Lichtkante unter dem Fenster>,
 "sicke_y": <Höhe einer zweiten Sicke unten in den Türen oder null>,
 "scheinwerfer": {"y_unten": , "y_oben": , "laenge_x": <wie weit der Scheinwerfer seitlich nach hinten reicht>},
 "rueckleuchte": {"y_unten": , "y_oben": , "laenge_x": , "durchgehend": <true wenn Leuchtband über das ganze Heck>},
 "tuergriff_y": , "tueren": <2 oder 4>,
 "felge": {"speichen": <Zahl>, "art": "doppel" | "einfach" | "y" | "viel" | "geschlossen" | "rotor", "farbe": "silber" | "hell" | "dunkel" | "schwarz"},
 "grill": "gross" | "nieren" | "breit" | "schmal" | "geschlossen" | "keiner",
 "dachreling": <true/false>
}`;

const zahl = (v, lo = 0, hi = 1) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, +v)) : null);
const punkte = (arr, min, max) => {
  if (!Array.isArray(arr)) return null;
  const p = arr.map((q) => (Array.isArray(q) ? [zahl(q[0]), zahl(q[1], 0, 1.05)] : null)).filter((q) => q && q[0] != null && q[1] != null).sort((a, b) => a[0] - b[0]);
  const ohneDoppelte = p.filter((q, i) => i === 0 || q[0] - p[i - 1][0] > 1e-4);
  return ohneDoppelte.length >= min ? ohneDoppelte.slice(0, max) : null;
};

/** Claude-Antwort prüfen und auf sichere Werte bringen. null = unbrauchbar. */
export function pruefeUmriss(roh) {
  if (!roh || typeof roh !== "object") return null;
  const oben = punkte(roh.oben, 12, 60), unten = punkte(roh.unten, 3, 30);
  if (!oben || oben[0][0] > 0.08 || oben.at(-1)[0] < 0.92) return null;
  const s = roh.saeulen || {};
  const sae = { heckscheibe_unten_x: zahl(s.heckscheibe_unten_x), dach_hinten_x: zahl(s.dach_hinten_x), dach_vorne_x: zahl(s.dach_vorne_x), frontscheibe_unten_x: zahl(s.frontscheibe_unten_x), b_saeule_x: zahl(s.b_saeule_x), c_saeule_x: zahl(s.c_saeule_x) };
  const kette = [sae.heckscheibe_unten_x, sae.dach_hinten_x, sae.dach_vorne_x, sae.frontscheibe_unten_x];
  if (kette.some((v) => v == null) || !kette.every((v, i) => i === 0 || v > kette[i - 1] + 0.01)) return null;
  const r = roh.raeder || {};
  const raeder = { hinten_x: zahl(r.hinten_x), vorne_x: zahl(r.vorne_x), radius: zahl(r.radius, 0.05, 0.5) };
  if (raeder.hinten_x == null || raeder.vorne_x == null || raeder.vorne_x - raeder.hinten_x < 0.35) return null;
  const f = roh.felge || {};
  const licht = (o) => (o && typeof o === "object" ? { y_unten: zahl(o.y_unten), y_oben: zahl(o.y_oben), laenge_x: zahl(o.laenge_x, 0, 0.3), ...(o.durchgehend != null ? { durchgehend: !!o.durchgehend } : {}) } : null);
  return {
    sicher: zahl(roh.sicher) ?? 0.5, foto: Math.max(1, Math.min(MAX_BILDER, Math.round(+roh.foto || 1))),
    oben, unten, raeder, radlauf: zahl(roh.radlauf, 0, 0.15),
    fenster_unten: punkte(roh.fenster_unten, 2, 20), fenster_oben: punkte(roh.fenster_oben, 2, 20),
    saeulen: sae, schulter_y: zahl(roh.schulter_y), sicke_y: zahl(roh.sicke_y),
    scheinwerfer: licht(roh.scheinwerfer), rueckleuchte: licht(roh.rueckleuchte),
    tuergriff_y: zahl(roh.tuergriff_y), tueren: [2, 4].includes(+roh.tueren) ? +roh.tueren : 4,
    felge: { speichen: Math.max(0, Math.min(20, Math.round(+f.speichen || 5))), art: ["doppel", "einfach", "y", "viel", "geschlossen", "rotor"].includes(f.art) ? f.art : "doppel", farbe: ["silber", "hell", "dunkel", "schwarz"].includes(f.farbe) ? f.farbe : "silber" },
    grill: ["gross", "nieren", "breit", "schmal", "geschlossen", "keiner"].includes(roh.grill) ? roh.grill : null,
    dachreling: !!roh.dachreling,
  };
}

/** Gemerkte Vermessung eines Modells (oder null). */
export function umrissLesen(id) {
  if (!ID.test(String(id || ""))) return null;
  try { return JSON.parse(fs.readFileSync(path.join(ORDNER(), `${id}.json`), "utf8")); } catch { return null; }
}

const laeuft = new Map();
/**
 * Fotos vermessen lassen und das Ergebnis merken.
 * @param {string} id Modell-Id (z. B. audi-a6-etron)
 * @param {{data:string, mediaType?:string}[]} bilder base64-JPEGs (vom Dashboard verkleinert)
 */
export async function umrissMessen(id, { name = "", bilder = [] } = {}, { denkeFn = denke } = {}) {
  if (!ID.test(String(id || ""))) return { ok: false, error: "Unbekanntes Modell." };
  const alt = umrissLesen(id);
  if (alt) return { ok: true, umriss: alt, gemerkt: true };
  const liste = (Array.isArray(bilder) ? bilder : []).filter((b) => typeof b?.data === "string" && b.data.length > 1000 && b.data.length < MAX_B64 && /^[A-Za-z0-9+/=]+$/.test(b.data.slice(0, 200))).slice(0, MAX_BILDER)
    .map((b) => ({ data: b.data, mediaType: /^image\/(jpeg|png|webp)$/.test(b.mediaType || "") ? b.mediaType : "image/jpeg" }));
  if (!liste.length) return { ok: false, error: "Keine Fotos zum Vermessen." };
  if (laeuft.has(id)) return laeuft.get(id);
  const p = (async () => {
    try {
      const r = await denkeFn({ system: SYSTEM, text: AUFTRAG(String(name || id).slice(0, 80)), images: liste, stufe: "mittel", maxTokens: 4000, quelle: "auto-umriss" });
      if (!r?.ok) return { ok: false, error: r?.error || "Claude hat nicht geantwortet.", leer: !!r?.leer };
      const umriss = pruefeUmriss(jsonAus(r.text));
      if (!umriss) return { ok: false, error: "Die Vermessung war nicht brauchbar." };
      umriss.id = id; umriss.name = String(name || id).slice(0, 80); umriss.at = new Date().toISOString();
      try { fs.mkdirSync(ORDNER(), { recursive: true }); fs.writeFileSync(path.join(ORDNER(), `${id}.json`), JSON.stringify(umriss)); } catch { /* dann eben nur dieses Mal */ }
      return { ok: true, umriss };
    } finally { laeuft.delete(id); }
  })();
  laeuft.set(id, p);
  return p;
}

/** Nur für Tests. */
export function _vergessen(id) { try { fs.unlinkSync(path.join(ORDNER(), `${id}.json`)); } catch { /* nichts da */ } }
