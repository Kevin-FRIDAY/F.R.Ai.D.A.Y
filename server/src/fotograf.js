// Foto per Sprache (v11.2.0): „Friday, mach ein Foto von mir und meiner Frau“ → Kamera auf, Countdown, Klick, Archiv.
// Das Foto selbst macht das Dashboard (dashboard/fotograf.js) mit der Kamera des Geräts (Mac-Webcam oder iPhone).
// Hier nur: Satz erkennen (ohne Claude) und die Aktion „foto:<sekunden>:<kamera>:<anlass>“ ans Dashboard geben.
// Dieselbe Erkennung steckt auch im Dashboard, damit es ohne Umweg über den Server sofort losgeht.

const ZAHLEN = { eins: 1, einer: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, fuenf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, fünfzehn: 15, fuenfzehn: 15, zwanzig: 20, dreißig: 30, dreissig: 30 };

const norm = (t) => String(t || "").toLowerCase()
  .replace(/['’´`]/g, "")
  .replace(/[„“”"!?¿¡;.,:]/g, " ")
  .replace(/\s+/g, " ")
  .trim()
  .replace(/^(hey |hallo |hi |ok |okay )?(friday|freitag|fraiday)( |$)/, "")
  .trim();

const FOTO_WORT = "(?:foto|fotos|photo|selfie|selfies|gruppenfoto|weihnachtsfoto|familienfoto|paerchenfoto|pärchenfoto|erinnerungsfoto|beweisfoto|portrait|porträt|portraet)";
const MACHEN = "(?:mach|mache|machst|macht|schieß|schiess|schieße|schiesse|knips|knipse|knipst|nimm|nehm|aufnehmen|nimmst)";
// „Mach ein Foto (von uns)“, „kannst du ein Selfie von mir machen“, „ein Foto bitte“, „Weihnachtsfoto machen“
const RE_FOTO = new RegExp(`(?:^|\\s)${MACHEN}(?=\\s|$).{0,60}\\b${FOTO_WORT}\\b|\\b${FOTO_WORT}\\b.{0,60}\\b(?:machen|machst|macht|mache|schießen|schiessen|knipsen|knipst|aufnehmen)(?=\\s|$)`);
// „Fotografier uns“, „kannst du uns fotografieren“
const RE_FOTOGRAFIEREN = /\bfotografier(?:e|st|en)?\b/;
// „Mach ein Bild von uns / von mir / von meiner Frau“ – „Bild“ nur mit Person, sonst ist ein Suchbild gemeint.
const RE_BILD = new RegExp(`(?:^|\\s)${MACHEN}(?=\\s|$).{0,40}\\bbild\\b.{0,20}\\bvon (?:uns|mir|meiner|meinem|meinen|dem hier|das hier)\\b`);
const RE_SELBSTAUSLOESER = /\bselbstauslöser\b|\bselbstausloeser\b/;
// Nicht gemeint: Bildschirmfoto, Fotos zeigen/suchen, Archiv, Foto-Studio (Auto), Bilder erzeugen.
const NICHT = /\b(?:bildschirm\w*|screenshot\w*|archiv\w*|album|alben|fotostudio|foto-studio|studio|zeig\w*|such\w*|finde?|generier\w*|erstell\w*|zeichne\w*|male?\s+mir|lösch\w*|loesch\w*|teile?|schick\w*|sende?|telegram|wikipedia|internet|google)\b/;
// „Nochmal“, während das Foto-Fenster offen ist (nur das Dashboard weiß das, hier für Tests).
const RE_NOCHMAL = /^(?:noch ?mal|nochmal bitte|noch eins|noch eines|noch ein foto|noch ein bild|wiederholen|nochmal machen)$/;

/**
 * Erkennt „mach ein Foto …“. Gibt { sekunden, kamera, anlass } oder null zurück.
 * kamera: "vorne" (Selfie, Standard) oder "hinten" (Rückkamera am Handy).
 */
export function erkenne(text) {
  const t = norm(text);
  if (!t || t.length > 160) return null;
  if (NICHT.test(t)) return null;
  if (!(RE_FOTO.test(t) || RE_FOTOGRAFIEREN.test(t) || RE_BILD.test(t) || RE_SELBSTAUSLOESER.test(t))) return null;
  const mehrere = /\b(?:uns|wir|beide|beiden|zusammen|frau|mann|freundin|freund|familie|kinder|kind|gruppenfoto|familienfoto|pärchenfoto|paerchenfoto|alle)\b/.test(t);
  let sekunden = mehrere ? 5 : 3;
  const s = t.match(/\bin (\d{1,2}|[a-zäöüß]+) sekunden?\b/) || t.match(/\b(\d{1,2}|[a-zäöüß]+) sekunden? (?:countdown|selbstauslöser|vorlauf|warten)\b/);
  if (s) {
    const n = /^\d+$/.test(s[1]) ? Number(s[1]) : ZAHLEN[s[1]];
    if (Number.isFinite(n)) sekunden = n;
  }
  if (/\b(?:sofort|ohne countdown|ohne zählen|ohne zaehlen|direkt)\b/.test(t)) sekunden = 0;
  sekunden = Math.max(0, Math.min(30, Math.round(sekunden)));
  const kamera = /\b(?:rückkamera|rueckkamera|hintere kamera|hinteren kamera|kamera hinten|von dem|von der|von das|das hier|dem hier|davon)\b/.test(t)
    && !/\b(?:uns|mir|mich)\b/.test(t) ? "hinten" : "vorne";
  let anlass = "";
  if (/weihnacht|heiligabend|heilig abend|christkind/.test(t)) anlass = "weihnachten";
  else if (/silvester|neujahr|neues jahr/.test(t)) anlass = "silvester";
  else if (/ostern|oster/.test(t)) anlass = "ostern";
  else if (/geburtstag/.test(t)) anlass = "geburtstag";
  return { sekunden, kamera, anlass, mehrere };
}

export const istNochmal = (text) => RE_NOCHMAL.test(norm(text));

export const aktion = (f) => `foto:${f.sekunden}:${f.kamera}:${f.anlass || ""}`;

/** Schnellbefehl ohne Claude (das Dashboard fängt den Satz meist schon selbst ab, das hier ist der Weg über Uhr/Server). */
export function quickCommand(text, channel = "web") {
  const f = erkenne(text);
  if (!f) return null;
  if (channel === "telegram" || channel === "siri" || channel === "briefing") {
    return { answer: "Fotos mache ich mit der Kamera im Dashboard, am Mac oder am iPhone. Sag es mir dort, dann zähle ich runter und das Foto landet im Archiv.", actions: [] };
  }
  if (channel === "uhr") return { answer: "Okay, schau auf dein Handy oder den Mac, ich zähle runter.", actions: [aktion(f)] };
  return { answer: f.mehrere ? "Okay! Rückt zusammen und lächelt." : "Okay, bitte lächeln!", actions: [aktion(f)] };
}

// Für Claude: falls ein Satz durchrutscht, kann Claude das Foto selbst auslösen.
export const WERKZEUG = {
  name: "foto_machen",
  description: "Macht mit der Kamera des Geräts (Mac-Webcam oder iPhone, Friday Vision) ein echtes Foto: Countdown auf dem Bildschirm, Auslöser, Speichern im Archiv (~/Friday-Archiv/Fotos). Für „mach ein Foto von mir und meiner Frau“, „mach ein Selfie“, „fotografier uns“. Du HAST eine Kamera und kannst fotografieren – sag nie, dass du das nicht kannst.",
  input_schema: {
    type: "object",
    properties: {
      sekunden: { type: "integer", description: "Countdown in Sekunden (0–30). Standard 5 bei mehreren Personen, sonst 3." },
      kamera: { type: "string", enum: ["vorne", "hinten"], description: "vorne = Selfie-Kamera (Standard), hinten = Rückkamera am Handy" },
      anlass: { type: "string", enum: ["", "weihnachten", "silvester", "ostern", "geburtstag"], description: "Schriftzug auf dem Foto, nur wenn Boss den Anlass nennt" },
    },
  },
};

export function fuerClaude(input = {}) {
  const sek = Number.isFinite(Number(input.sekunden)) ? Math.max(0, Math.min(30, Math.round(Number(input.sekunden)))) : 5;
  const kamera = input.kamera === "hinten" ? "hinten" : "vorne";
  const anlass = ["weihnachten", "silvester", "ostern", "geburtstag"].includes(input.anlass) ? input.anlass : "";
  return { ok: true, aktion: aktion({ sekunden: sek, kamera, anlass }), hinweis: "Das Dashboard öffnet jetzt die Kamera, zählt runter, macht das Foto und speichert es im Archiv. Antworte nur ganz kurz (z. B. „Bitte lächeln!“), das Zählen übernimmt das Dashboard." };
}
