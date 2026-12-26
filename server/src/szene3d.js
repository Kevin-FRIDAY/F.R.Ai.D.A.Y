// v15.1.0 Kamera → 3D (Kevin: „alles, was sie scannt oder sieht, soll sie mir auch in 3D zeigen –
// ‚Friday, zeig mir das Brett in 3D‘, und ich kann es drehen, von oben, hinten, links, rechts“).
// Friday merkt sich das letzte Kamerabild (Fridays Auge, Vision oder ein geschicktes Foto) samt ihrer Antwort.
// Kommt danach „zeig mir das in 3D“ / „bau das Brett in 3D nach“, baut die 3D-Werkstatt aus genau diesem
// Bild ein drehbares Modell (Claude schätzt Maße, Formen und Farben aus dem Foto).
// Nur eigene Fotos, nur Dinge – Personen werden nicht nachgebaut.

const GUELTIG_MS = 20 * 60 * 1000; // so lange gilt „das“ als das zuletzt gesehene Bild
let letzte = null; // { bild, frage, antwort, zeit }

/** Ein Foto kam an Friday (mit Frage und ihrer Antwort): fürs „zeig mir das in 3D“ merken. */
export function merke(bild, frage, antwort, jetzt = Date.now()) {
  if (!bild?.data || !/^image\//.test(bild.mediaType || "")) return;
  letzte = { bild: { data: bild.data, mediaType: bild.mediaType }, frage: String(frage || "").slice(0, 300), antwort: String(antwort || "").slice(0, 1500), zeit: jetzt };
}
export function letztes(jetzt = Date.now()) {
  return letzte && jetzt - letzte.zeit < GUELTIG_MS ? letzte : null;
}
export function vergiss() { letzte = null; }

const DREI_D = /\b(?:in\s+)?(?:3\s*-?\s*d|drei\s*-?\s*d|dreidimensional\w*|als\s+(?:3\s*-?\s*d-?\s*)?(?:modell|hologramm))\b/i;
const VERB = /\b(?:zeig|zeige|bau|baue|mach|mache|stell|stelle|dreh|drehe|modellier\w*|bastel\w*|erstell\w*|nachbau\w*)\b/i;
const BEZUG = /\b(?:gescannt\w*|gesehen\w*|fotografiert\w*|aufgenommen\w*|kamera|kamerabild|foto|bild|scan)\b/i;
const NUR_DAS = /\b(?:das|dies|dieses|es|den|die|dem)\s+(?:(?:da|hier|eben|gerade|jetzt|mal|bitte|mir|auch|noch)\s+)*(?:in|als|nach|bitte|dreidimensional)\b/i;
const FUELL = new Set(["friday", "zeig", "zeige", "bitte", "einmal", "noch", "auch", "jetzt", "gerade", "eben", "kannst", "machen", "nachbauen", "modell", "hologramm", "dreidimensional", "drehen", "bauen", "dieses", "diese", "diesen", "einen", "einem", "einer", "eine", "davon"]);

function stamm(w) { return w.toLowerCase().replace(/(?:en|er|es|e|n|s)$/, ""); }

/** Meint der Satz das zuletzt gesehene Kamerabild? Gibt true/false zurück. */
export function meintKamerabild(text, eintrag = letztes()) {
  const t = String(text || "").trim();
  if (!t || !eintrag || t.length > 200 || !DREI_D.test(t) || !VERB.test(t)) return false;
  if (BEZUG.test(t)) return true;
  if (NUR_DAS.test(t)) return true; // „zeig mir das in 3D“
  // „zeig mir das Brett in 3D“: ein Hauptwort aus dem Satz kommt in Fridays Antwort zum Bild vor (Brett → Schneidebrett).
  const antwort = `${eintrag.antwort} ${eintrag.frage}`.toLowerCase();
  const woerter = (t.match(/[a-zäöüß]{4,}/gi) || []).filter((w) => !FUELL.has(w.toLowerCase()) && /^[A-ZÄÖÜ]/.test(w));
  return woerter.some((w) => { const s = stamm(w); return s.length >= 4 && antwort.includes(s); });
}

/** Wunschtext für die Werkstatt: was Kevin will + was Friday auf dem Bild gesehen hat. */
export function wunschText(text, eintrag) {
  return `Bau das, was auf diesem Kamerabild zu sehen ist, als 3D-Modell nach. Kevins Wunsch: „${String(text).trim().slice(0, 200)}“.`
    + (eintrag?.antwort ? ` Friday hat auf dem Bild gesehen: ${eintrag.antwort.slice(0, 600)}` : "");
}

// „von oben“, „zeig es mir von hinten“, „dreh es nach links“ – nur kurz nach einem Bau in der Werkstatt.
const ANSICHT = /^(?:(?:hey|ok|okay)\s+)?(?:friday[,\s]+)?(?:bitte\s+)?(?:(?:zeig|zeige|dreh|drehe|schau|schaue|guck)\s+(?:(?:es|das|ihn|sie|mir|uns|mal|bitte|dir|das\s+modell|das\s+brett)\s+)*)?(?:(?:von|nach|ansicht\s+von)\s+)?(oben|hinten|vorne|vorn|links|rechts|unten|schräg|schraeg)(?:\s+(?:bitte|an|ansehen|zeigen))?[\s.!?]*$/i;
export function ansichtBefehl(text, letzterBau, jetzt = Date.now()) {
  const m = String(text || "").trim().match(ANSICHT);
  if (!m || !letzterBau?.start || jetzt - letzterBau.start > 30 * 60 * 1000) return null;
  const n = m[1].toLowerCase().replace("vorn", "vorne").replace("vornee", "vorne").replace("schräg", "schraeg");
  const satz = { oben: "Von oben, Chef.", hinten: "Von hinten.", vorne: "Von vorne.", links: "Von links.", rechts: "Von rechts.", unten: "Von unten.", schraeg: "Schräg von oben." }[n];
  return { answer: satz, actions: [`werkstatt_ansicht:${n}`] };
}

/** Schnellbefehl in brain.js ask(): startet den Bau und öffnet die Werkstatt. */
export function quick(opts, { startBuild, letzterBau = null }) {
  if (!opts || opts.image || opts.mode === "translate") return null;
  const blick = ansichtBefehl(opts.text, letzterBau);
  if (blick) return blick;
  const eintrag = letztes();
  if (!meintKamerabild(opts.text, eintrag)) return null;
  const r = startBuild(wunschText(opts.text, eintrag), null, { bild: eintrag.bild });
  if (!r?.ok) return { answer: r?.error || "Das konnte ich gerade nicht in 3D bauen.", actions: [] };
  return { answer: "Ich baue dir das in 3D nach, Chef. Du kannst es gleich mit dem Finger drehen.", actions: ["werkstatt"] };
}
