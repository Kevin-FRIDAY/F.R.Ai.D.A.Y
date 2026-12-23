// Fridays Persönlichkeit beim Sprechen (v6.3.0): mal lachen, mal frech, mal witzig, mal ernst – je nach Lage.
//
// Claude (und die festen Antworten) dürfen kleine Regie-Zeichen in die Antwort schreiben:
//   Stimmung (gilt ab der Stelle):  [normal] [witzig] [frech] [warm] [ernst] [begeistert] [ruhig]
//   Effekte (genau an der Stelle):  [lacht] [kichert] [seufzt] [pause]
// Daraus wird hier:
//   answer    – sauberer Text ohne Zeichen (fürs Archiv, Telegram, Siri, Logbuch, Anzeige)
//   sprechen  – derselbe Text MIT Zeichen; das Dashboard macht daraus Tempo, Tonhöhe, Pausen und Lacher
//   stimmung  – die Grundstimmung der ganzen Antwort
// Sicherheitsnetz: Geht es um Gefahr, Krieg, Unglück, Krankheit, Tod oder Geldsorgen, wird Friday immer ernst
// – egal, was in der Antwort steht. Dann gibt es kein Lachen und keine frechen Sprüche.
// Kostet nichts und braucht kein Internet.

export const STIMMUNGEN = ["normal", "witzig", "frech", "warm", "ernst", "begeistert", "ruhig"];
export const EFFEKTE = ["lacht", "kichert", "seufzt", "pause"];
const LUSTIG = new Set(["witzig", "frech", "begeistert"]);

// [lacht] und auch das, was Sprachmodelle gern stattdessen schreiben: (lacht), *lacht*, *lachend*, [Lachen]
const ZEICHEN = /\[(normal|witzig|frech|warm|ernst|begeistert|ruhig|lacht|lachen|lachend|kichert|seufzt|pause|schmunzelt|grinst|zwinkert)\]|\((lacht|lachend|kichert|seufzt|schmunzelt|grinst|zwinkert)\)|\*(lacht|lachend|kichert|seufzt|schmunzelt|grinst|zwinkert)\*/gi;
const NORMALFORM = { lachen: "lacht", lachend: "lacht", schmunzelt: "", grinst: "", zwinkert: "" };

// Wörter, bei denen Friday nie lacht und nie frech wird.
const KRISE_WOERTER = "krieg|kriege|kriegs\\w*|angriffe?|anschlag|anschläge|terror\\w*|explosion|bombe|bomben|raketen?|beschuss|tote|toten|todesopfer|gestorben|verstorben|stirbt|starb|tod|beerdigung|trauer|unfall|unfälle|unglück|katastrophe|erdbeben|tsunami|hochwasser|überschwemmung|überschwemmungen|flut|waldbrand|waldbrände|brand|evakuier\\w*|warnung|warnungen|unwetterwarnung|sturmwarnung|gefahr|gefährlich|notfall|notruf|krankenhaus|notaufnahme|krebs|herzinfarkt|schlaganfall|krank|krankheit|schmerzen|blutet|überfall|einbruch|einbrecher|bedroht|gewalt|missbrauch|suizid|selbstmord|umbringen|depression|depressiv|verzweifelt|schulden|pleite|insolvenz|gekündigt|arbeitslos|hungersnot|seuche|pandemie|epidemie|krise|krisen|geisel\\w*|vermisst|vermisste";
const KRISE = new RegExp(`(?<![\\p{L}])(?:${KRISE_WOERTER})(?![\\p{L}])`, "iu");
// Wortteile, die auch in zusammengesetzten Wörtern ernst sind (Raketenangriff, Kriegsgebiet, Erdbebenwarnung).
const KRISE_STAMM = /(krieg|angriff|terror|explosion|bombard|beschuss|erdbeben|tsunami|katastroph|unwetter|evakuier|hochwasser|waldbr[aä]nd|todesopfer|anschl[aä]g|geiselnahm|amoklauf|insolvenz)/iu;

// Kleine Gesten der Wärme ohne Claude erkennen (Begrüßung, Dank, Lob).
const WARM = /^(hallo|hi|hey|servus|moin|guten (morgen|tag|abend)|gute nacht|danke|vielen dank|dankeschön|danke schön)\b/i;
const BEGEISTERT = /\b(super|stark|genial|großartig|grossartig|wahnsinn|mega|krass|fantastisch|hammer|wow)\b/i;

const sauber = (s) => String(s || "")
  .replace(/[ \t]{2,}/g, " ")
  .replace(/\s+([.,!?…;:])/g, "$1")
  .replace(/([.!?…])\s*([.!?])(?=\s|$)/g, "$1")
  .replace(/^\s*[,.;:]\s*/, "")
  .replace(/\n{3,}/g, "\n\n")
  .trim();

/** Zerlegt eine Antwort mit Regie-Zeichen. */
export function zerlegen(roh) {
  const text0 = String(roh || "");
  let stimmung = null;
  const sprech = text0.replace(ZEICHEN, (_, a, b, c) => {
    let z = String(a || b || c).toLowerCase();
    if (Object.hasOwn(NORMALFORM, z)) z = NORMALFORM[z];
    if (!z) return " ";
    if (STIMMUNGEN.includes(z) && !stimmung) stimmung = z;
    return ` [${z}] `;
  });
  const text = sauber(text0.replace(ZEICHEN, " "));
  return { text, sprech: sauber(sprech.replace(/\s+\[/g, " [").replace(/\]\s+/g, "] ")), stimmung };
}

/** Geht es um etwas Ernstes? (Gefahr, Krisen, Unglück, Krankheit, Geldsorgen …) */
export function istErnst(...texte) {
  return texte.some((t) => KRISE.test(String(t || "")) || KRISE_STAMM.test(String(t || "")));
}

// Lachen, Kichern und lustige Stimmungen aus einem Sprechtext entfernen.
function entschaerfen(sprech, stimmung = "ernst") {
  return sauber(String(sprech || "")
    .replace(/\[(lacht|kichert)\]/g, " ")
    .replace(/\[(witzig|frech|begeistert)\]/g, `[${stimmung}]`)
    .replace(/\b(haha+|hahaha|hihi+|hehe+)\b[!.,]*\s*/gi, ""));
}

/** Stimmung raten, wenn keiner eine gesetzt hat. */
export function raten(frage, antwort) {
  if (istErnst(frage, antwort)) return "ernst";
  const f = String(frage || "").trim();
  if (WARM.test(f) || WARM.test(f.replace(/^(hey |ok |okay )?(friday|freitag)[,!. ]*/i, ""))) return "warm";
  if (/\[(lacht|kichert)\]/.test(antwort) || /\bhaha/i.test(antwort)) return "witzig";
  if (BEGEISTERT.test(antwort) && /!/.test(antwort)) return "begeistert";
  return "normal";
}

/** v10.0.0 Grundstimmung nach Tageszeit: morgens locker und warm, spätabends ruhig. Sonst null. */
export function tageszeitStimmung(stunde = new Date().getHours()) {
  const h = Number(stunde);
  if (h >= 5 && h < 11) return "warm";
  if (h >= 22 || h < 5) return "ruhig";
  return null;
}

/**
 * Färbt eine fertige Antwort ein: sauberer Text, Sprechtext mit Zeichen, Stimmung.
 * @param {{answer?: string, sprechen?: string, stimmung?: string, fehler?: boolean, actions?: any[]}} res
 * @param {{text?: string, mode?: string}} opts – die Frage
 */
export function einfaerben(res, opts = {}) {
  if (!res || typeof res !== "object" || typeof res.answer !== "string" || !res.answer) return res;
  if (opts.mode === "translate") {
    const p = zerlegen(res.answer);
    return { ...res, answer: p.text, sprechen: p.text, stimmung: "normal" };
  }
  const p = zerlegen(res.sprechen || res.answer);
  const sauberText = res.sprechen ? zerlegen(res.answer).text : p.text;
  let stimmung = res.stimmung || p.stimmung || raten(opts.text, p.text);
  // v10.0.0: Hat niemand eine Stimmung gewählt, färbt die Tageszeit (morgens locker, nachts ruhig).
  if (stimmung === "normal" && !res.stimmung && !p.stimmung) stimmung = tageszeitStimmung(opts.stunde) || "normal";
  let sprech = p.sprech;
  // Sicherheitsnetz: Ernste Lage → nie lachen, nie frech.
  const lage = (res.actions || []).some((a) => typeof a === "string" && /^(welt_alarm|weckruf|notfall)/.test(a));
  if (lage || istErnst(opts.text, p.text)) {
    stimmung = "ernst";
    sprech = entschaerfen(sprech, "ernst");
  } else if (res.fehler) {
    // Etwas hat nicht geklappt: ruhig und klar, ohne Lacher.
    if (LUSTIG.has(stimmung)) stimmung = "ruhig";
    sprech = entschaerfen(sprech, "ruhig");
  }
  if (!sprech.startsWith("[")) sprech = `[${stimmung}] ${sprech}`;
  const answer = stimmung === "ernst" ? (entschaerfen(sauberText) || sauberText) : sauberText;
  return { ...res, answer, sprechen: sprech, stimmung };
}

// ---------- Für feste Antworten (Offline-Gehirn, Schnellbefehle) ----------
// Nicht zweimal hintereinander denselben Satz: wirkt sonst wie ein Automat.
const zuletzt = new Map();
export function einer(liste, schluessel = liste[0]) {
  if (!Array.isArray(liste) || !liste.length) return "";
  if (liste.length === 1) return liste[0];
  const alt = zuletzt.get(schluessel);
  let i = Math.floor(Math.random() * liste.length);
  if (liste[i] === alt) i = (i + 1 + Math.floor(Math.random() * (liste.length - 1))) % liste.length;
  zuletzt.set(schluessel, liste[i]);
  return liste[i];
}

/** Der Teil für Claudes System-Text: so spricht Friday mit Persönlichkeit. */
export function personaText(name = "Boss") {
  return `Stimme und Stimmung (wichtig, deine Antworten werden mit einer Stimme vorgelesen):
- Du klingst wie ein Mensch mit Charakter, nicht wie ein Computer. Vorbild ist der trockene, elegante Humor von JARVIS und FRIDAY: schlagfertig, ein bisschen frech, aber immer loyal und hilfsbereit.
- Wechsle die Tonlage passend zur Lage: Bei lockeren Fragen, Smalltalk und kleinen Pannen gern witzig oder frech. Bei Erfolgen begeistert. Wenn ${name} müde, gestresst oder traurig ist, warm oder ruhig. Bei Gefahr, Warnungen, Krieg, Krisen, Unglück, Krankheit, Tod und Geldsorgen immer ernst und klar, dann ohne jeden Witz.
- Schreib GANZ AM ANFANG jeder Antwort genau ein Stimmungs-Zeichen: [normal], [witzig], [frech], [warm], [ernst], [begeistert] oder [ruhig]. Wechselt die Stimmung mitten in der Antwort (erst ein Spruch, dann eine ernste Info), setz das neue Zeichen an die Stelle.
- Effekte, sparsam und nur wo es natürlich passt: [lacht] für ein kurzes Lachen (höchstens einmal pro Antwort, nicht in jeder Antwort, nie bei ernsten Themen), [kichert] für ein leises Kichern, [seufzt] für ein gespieltes Seufzen, [pause] für eine kurze Kunstpause vor einer Pointe. Schreib "Haha" nicht selbst aus, nimm [lacht].
- Tageszeit: Morgens bis 11 Uhr klingst du frisch, locker und gut gelaunt. Spät abends ab 22 Uhr eher ruhig, leise und knapp. Warnungen und Alarme sind immer ernst, egal wann.
- Humor ungefähr in jeder zweiten bis dritten lockeren Antwort, nicht in jeder. Kein Witz auf ${name}s Kosten, wenn es ihm schlecht geht.
- Sprich lebendig: kurze und längere Sätze mischen, ab und zu ein natürliches "Oh", "Tja", "Na", "Ach" oder "Hm" am Satzanfang, Gedankenpausen mit "…". Fang nicht jede Antwort gleich an.
- Vermeide Computer-Floskeln wie "Gerne, hier ist", "Als KI", "Ich habe folgende Informationen gefunden", "Zusammenfassend". Sag es so, wie es eine schlagfertige Assistentin sagen würde.
- Die Zeichen in eckigen Klammern werden nie vorgelesen und nie angezeigt, sie steuern nur deine Stimme. Andere Klammern oder Regieanweisungen wie *lacht* schreibst du nicht.
Beispiele:
[witzig] Zwölf Grad und Nieselregen, Boss. [pause] Perfektes Wetter, um drinnen genial zu sein.
[frech] Schon wieder Pizza? [lacht] Na gut, ich sag dem Lieferdienst, dass du Stammkunde bist. Der Timer läuft.
[ernst] Achtung: Für Berlin gilt eine Unwetterwarnung bis heute Abend. Bleib möglichst drinnen und sichere lose Gegenstände auf dem Balkon.
[warm] Klingt nach einem langen Tag. Ich halte dir den Rücken frei, sag einfach, was ich übernehmen soll.`;
}
