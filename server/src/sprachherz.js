// Fridays Sprach-Herz (v11.10.0, „Friday 10x“ Stufe 1: Verstehen).
// Sitzt vor ALLEN Schnellbefehlen und vor Claude. Es macht drei Dinge, alles ohne Claude und in < 1 ms:
//  1. reparieren(): Fehler der Spracherkennung und Füllwörter glätten, bevor die Regeln sie sehen
//     („Startüberwachung“ → „starte Überwachung“, „Zeige mir … im Lage Zentrum“ → „zeig mir … im Lagezentrum“,
//      „Okay, …“, „Guten Morgen Friday, …“, „Baume eine Brücke“, „Moment da bitte eine Brücke“, „3-D“ → „3D“ …).
//  2. absicht(): jeden Satz nach Absicht (zeigen, bauen, abreißen, öffnen, schließen …), Ziel, Ort und Ansicht
//     (in 3D, im Lagezentrum, an der Wand) zerlegen.
//  3. Zusammenhang: merkt sich pro Kanal, worüber zuletzt gesprochen wurde. „das / es / da / dort“ meinen das Letzte
//     („zeig mir das in 3D“, „die IKEA in 3D“ → die IKEA aus Lichtenberg von eben), abgeschnittene Sätze werden mit
//     dem nächsten Satz ergänzt („zeige mir die Wohnung von“ … „innen“), und nur wenn wirklich etwas fehlt, fragt Friday nach.
// Wichtig: Das Sprach-Herz schreibt Sätze nur um, es führt nichts selbst aus. Ausgeführt wird weiter von den Modulen.

const FRISCH_MS = 10 * 60 * 1000; // so lange gilt „das / dort“ als das Letzte
const ERGAENZEN_MS = 90 * 1000; // so lange wartet ein abgeschnittener Satz auf sein Ende
const zustand = new Map(); // kanal → { ziel, ort, ansicht, absicht, zeit, offen }

const WB = "(?:(?<![\\p{L}\\p{N}])(?=[\\p{L}\\p{N}])|(?<=[\\p{L}\\p{N}])(?![\\p{L}\\p{N}]))";
// \b kennt in JavaScript keine Umlaute („reiß das“, „über“) – darum Wortgrenzen mit Unicode-Buchstaben.
function U(re) { return new RegExp(re.source.replaceAll("\\b", WB), re.flags.includes("u") ? re.flags : re.flags + "u"); }
const klein = (s) => String(s || "").toLowerCase();

// Verben, mit denen ein Befehl anfängt (für Füllwörter davor und Satz-Ende-Erkennung).
const VERB = "(?:zeig|zeige|zeigt|bau|baue|baut|reiß|reiss|reiße|flieg|fliege|öffne|oeffne|öffnet|mach|mache|such|suche|wo|wie|was|wann|wer|bring|starte?|stopp|beende|schließ|schließe|schliess|spiel|spiele|erzähl|erzaehl|erzähle|sag|sage|gib|hol|ruf|schreib|stell|kannst|könntest|bitte|führ|fuehr|check|prüf|pruef|lies|übersetz|uebersetz|erstell|erstelle)";

// ---------------------------------------------------------------------------------------------
// 1. Reparieren
// ---------------------------------------------------------------------------------------------

// Begrüßung/Füllwort vorne, wenn danach ein Befehl kommt. Mehrfach hintereinander möglich („So und jetzt, okay, zeig …“).
const KOPF = U(new RegExp(`^(?:(?:guten (?:morgen|tag|abend)|hallo|hey|hi|servus|moin|okay|ok|o\\.k\\.|alles klar|alles gut|also|so|na|gut|super|danke(?: reicht| schön| dir)?|und|und jetzt|jetzt|jetze|dann|nun|mal|friday|freitag|fraiday)[,.!]?\\s+)+(?=${VERB}\\b)`, "i"));

// Einzelne Erkennungsfehler, die im Archiv immer wieder vorkommen. [Muster, Ersatz]
const KORREKTUREN = [
  // Überwachung
  [U(/\b(?:startüberwachung|start überwachung|staat überwachung|stadt überwachung|statt überwachung)(?:s?\s?modus| mod)?\b/gi), "starte Überwachung"],
  [U(/\b(?:schließüberwachung|schließ überwachung|schließt (?:den |die )?überwachung(?:s?\s?modus)?|schließe (?:den |die )?überwachung(?:s?\s?modus)?)\b/gi), "Überwachung beenden"],
  [U(/\bstarte (?:den |die )?überwachung(?:s)? ?modus\b/gi), "starte Überwachung"],
  // Verben, die die Erkennung verbiegt
  [U(/^(zeigt|zeit|zeih|zeich|zeigen sie)( mir| im| mal)\b/i), "zeig mir"],
  [U(/^zeige mal\b/i), "zeig mir"],
  [U(/^zeige\b/i), "zeig"],
  [U(/^schließt\b/i), "schließ"],
  [U(/^tag mir\b/i), "sag mir"],
  [U(/^(?:für|führe?) (?:einen? |ein )?(system ?check)(?: aus| durch)?\b/i), "führ einen Systemcheck aus"],
  [U(/^spät ist es\b/i), "wie spät ist es"],
  [U(/^(?:spät|spaet) ist's\b/i), "wie spät ist es"],
  // Bauen: „Baume eine Brücke“, „baute eine Brücke“, „Bauen wir momentan Mehrfamilienhaus“, „Moment da bitte eine Brücke“
  [U(/\b(?:baume|baute|bau(?:e)? mal)\b(?=\s+(?:mir\s+)?(?:eine?n?|da|dort|hier|an|auf|noch|halbe?n?)\b)/gi), "bau"],
  [U(/\bbauen wir(?: jetzt| mal| noch| momentan| nun)*(?: eine?n?)?\s+/gi), "bau ein "],
  [U(/^bauen\b(?=\s+(?:mir\s+)?(?:eine?n?|da|dort|hier|noch|halbe?n?)\b)/i), "bau"],
  [U(/\bmoment(?:a?bete|abitte)?\b,?\s*(da|dort|hier)?\s*(?:bitte\s*)?(eine?n?)\s+(?=brücke|bruecke|hochhaus|haus|turm|mehrfamilienhaus|einfamilienhaus|steg|tunnel)/gi), (m, wo, art) => `bau mir ${wo ? wo + " " : ""}${art} `],
  [U(/\bmomentan (?=mehrfamilienhaus|einfamilienhaus|hochhaus|brücke)/gi), "ein "],
  [U(/\b(mehrfamilienhaus|einfamilienhaus|hochhaus|haus)(?: sind| ist) mit\b/gi), "$1 mit"],
  // Orte und Dinge, die die Erkennung zerlegt
  [U(/\blage[ -]zentrum\b/gi), "Lagezentrum"],
  [U(/\b(?:oft|auf) im lagezentrum\b/gi), "im Lagezentrum"],
  [U(/\barea (?:fifty[ -]?one|fünfzig ?eins|einundfünfzig|fifty|51)\b/gi), "Area 51"],
  [U(/\b(?:as|a s|ei es) iss\b/gi), "ISS"],
  [U(/\b(?:3|drei)[ -]?d\b/gi), "3D"],
  [U(/\bwelt ?geschehen\b/gi), "Weltgeschehen"],
  [U(/\bgoogle ?maps?\b/gi), "Google Maps"],
  // v14.0.0: Wörter aus Markt, Werkstatt und Welt, die die Erkennung oft zerlegt oder verhört
  [U(/\bmarkt ?radar\b/gi), "Markt-Radar"],
  [U(/\bwerk ?statt\b/gi), "Werkstatt"],
  [U(/\b(?:revolution|revolt|revolut) ?(?:x|ex|iks)\b/gi), "Revolut X"],
  [U(/\bbit ?(?:coin|corn|cohen|koin)s?\b/gi), "Bitcoin"],
  [U(/\b(?:ätherium|aetherium|etherium|ethereum|ether rium)\b/gi), "Ethereum"],
  [U(/\b(?:solaner|solarna|so lana)\b/gi), "Solana"],
  [U(/\b(?:gold ?preis|goldpreise)\b/gi), "Goldpreis"],
  [U(/\bspiel ?geld\b/gi), "Spielgeld"],
  [U(/\b(?:welt ?runde|weltrunde|welt runden)\b/gi), "Weltrunde"],
  [U(/\b(?:welt ?lage|weltlager)\b/gi), "Weltlage"],
  [U(/\b(?:blender|blend er|blända)\b/gi), "Blender"],
  [U(/\b(?:bau ?plan|baupläne|bau pläne)\b/gi), (m) => (/pl[äa]ne/i.test(m) ? "Baupläne" : "Bauplan")],
  [U(/\b(?:brief ?ing|brie fing|briefink)\b/gi), "Briefing"],
];

/** Gleiche Sätze/Wortgruppen hintereinander nur einmal („Wann ist die? Wann ist die?“, „erzähl mir erzähl mir …“). */
function doppelteWeg(t) {
  // ganze Sätze
  const saetze = t.split(/(?<=[.!?])\s+/);
  const ohne = saetze.filter((s, i) => i === 0 || klein(s).replace(/[^a-zäöüß0-9 ]/g, "").trim() !== klein(saetze[i - 1]).replace(/[^a-zäöüß0-9 ]/g, "").trim());
  let r = ohne.join(" ");
  // Wortgruppen von 1–4 Wörtern direkt wiederholt („erzähl mir erzähl mir“)
  r = r.replace(U(/\b((?:\S+\s+){0,3}\S+)\s+\1\b/gi), "$1");
  return r;
}

/**
 * Glättet einen gesprochenen Satz. Gibt { text, geaendert } zurück; der Sinn bleibt gleich.
 * Lange Texte (Morgenbriefing-Vorlage, Diktate) und Bild-Fragen bleiben unverändert.
 */
export function reparieren(eingabe) {
  const roh = String(eingabe || "").replace(/\s+/g, " ").trim();
  if (!roh || roh.length > 220 || roh.startsWith("📷")) return { text: roh, geaendert: false };
  let t = roh.replace(/(^|[\s,])(ähm+|äh+m?|öhm+|ehm+|hmm+|aehm)(?=[\s,.!?]|$)[,]?/gi, "$1").replace(/\s{2,}/g, " ").trim();
  t = doppelteWeg(t);
  // Satzteile vorne, die nur Begleitung sind („Das ist offen und ich habe einen Punkt markiert.“) bleiben – geobau braucht
  // „Punkt markiert“. Nur Füllwörter vor dem Befehl fallen weg.
  for (let i = 0; i < 3; i++) {
    const n = t.replace(KOPF, "");
    if (n === t) break;
    t = n;
  }
  for (const [muster, ersatz] of KORREKTUREN) t = t.replace(muster, ersatz);
  t = t.replace(KOPF, "").replace(KOPF, ""); // nach den Korrekturen kann ein Verb erst sichtbar sein („So und jetzt bauen wir …“)
  // Auch nach Komma/Punkt/„und“ kann ein neuer Befehl mit kaputtem Verb anfangen („…, zeige mir“).
  // „starte Überwachung zeige mir Infos zu Area 51“ – zwei Befehle ohne „und“ dazwischen.
  t = t.replace(U(/^(starte Überwachung|schließ den Globus|öffne (?:das |die |den )?[\wäöüß-]+) (?=(?:zeig|zeige|bau|baue|öffne|starte|schließ)\b)/i), "$1 und ");
  t = t.replace(U(/([,.;]\s+|\bund\s+)zeige\b/gi), "$1zeig").replace(U(/([,.;]\s+|\bund\s+)schließt\b/gi), "$1schließ");
  // „zeig mir in Berlin Lichtenberg das IKEA“ → „zeig mir das IKEA in Berlin Lichtenberg“
  t = t.replace(/^zeig mir in ([A-ZÄÖÜ][\wäöüß-]*(?: [A-ZÄÖÜ][\wäöüß-]*){0,3}) (das|die|den|der) (\S+(?: \S+)?)((?: im Lagezentrum| in 3D| auf dem Globus| auf der Karte)?)$/i, "zeig mir $2 $3 in $1$4");
  // „zeig mir im Lagezentrum Area 51“ → „zeig mir Area 51 im Lagezentrum“
  t = t.replace(/^zeig mir (im Lagezentrum|auf dem Globus|in 3D|auf der Karte) (.{2,60})$/i, "zeig mir $2 $1");
  t = t.replace(/\s{2,}/g, " ").replace(/^[,.\s]+/, "").trim();
  if (!t) return { text: roh, geaendert: false };
  return { text: t, geaendert: t !== roh };
}

// ---------------------------------------------------------------------------------------------
// 2. Absicht, Ziel, Ort, Ansicht
// ---------------------------------------------------------------------------------------------
const ABSICHTEN = [
  ["abreissen", U(/^(?:reiß|reiss|reiße|reisse|reißt|abreißen|abreissen)\b|\b(?:weg ?reißen|abreißen|wegreißen)\b|\breiß\w* .{1,40} (?:weg|ab)\b/)],
  ["bauen", U(/^(?:bau|baue|errichte|konstruier\w*|erstell\w* mir (?:eine?n? )?(?:brücke|haus|hochhaus))\b/)],
  ["schliessen", U(/^(?:schließ|schließe|schliess|schliesse|beende|mach .{1,25} (?:zu|aus))\b|\b(?:schließen|beenden)$/)],
  ["starten", U(/^(?:starte?|aktivier\w*|schalt\w* .{1,25} an)\b/)],
  ["oeffnen", U(/^(?:öffne|oeffne|öffnet|mach .{1,25} auf)\b/)],
  ["zeigen", U(/^(?:zeig|zeige|flieg|fliege|bring mich|geh|zoom|wo ist|wo liegt)\b/)],
  ["erzaehlen", U(/^(?:erzähl|erzaehl|erzähle|sag mir|gib mir infos?|infos?|was ist|was weißt du)\b/)],
  ["frage", U(/^(?:wie|was|wann|wo|wer|warum|wieso|welche\w*)\b|\?$/)],
];
const ANSICHTEN = [
  ["3d", U(/\b(?:in|als|im) 3d(?:[ -](?:ansicht|globus|welt|modus))?\b/i)],
  ["lagezentrum", U(/\b(?:im|ins|in das|auf dem|auf den) (?:lagezentrum|weltgeschehen|globus)\b/i)],
  ["karte", U(/\b(?:auf der|in der|auf die) (?:karte|weltkarte|satellitenkarte)\b/i)],
  ["wand", U(/\b(?:an der|an die|auf der|auf die) (?:wand|leinwand)\b|\b(?:auf dem|auf den) (?:beamer|projektor)\b/i)],
  ["innen", U(/\bvon innen\b/i)],
];
const BEZUG = [
  ["pin", U(/\b(?:marker|markierung|markiert\w*|punkt gesetzt|pin|stecknadel|wo ich (?:den|einen) (?:marker|punkt))\b/i)],
  ["dort", U(/\b(?:dort|da|dahin|dorthin|an der stelle|an dieser stelle)\b/i)],
  ["hier", U(/\bhier\b/i)],
];
const PRONOMEN = /^(?:das|es|ihn|sie|ihm|dies|dieses|diesen|diese|den da|das da|die da|dort|da|dahin|dorthin)$/i;

const ZIEL_WEG = U(/\b(?:in|als|im) 3d(?:[ -](?:ansicht|globus|welt|modus))?\b|\b(?:im|ins|in das|auf dem|auf den) (?:lagezentrum|weltgeschehen|globus)\b|\b(?:auf der|in der|auf die) (?:karte|weltkarte|satellitenkarte)\b|\b(?:an der|an die|auf der|auf die) (?:wand|leinwand)\b|\b(?:auf dem|auf den) (?:beamer|projektor)\b|\bvon innen\b|\b(?:bitte|mal|jetzt|nochmal|noch mal)\b/gi);

/** Zerlegt einen (reparierten) Satz: { absicht, ziel, ort, ansicht, bezug }. Ziel/Ort sind Text, wie gesagt. */
export function absicht(text) {
  const t = String(text || "").replace(/[?!.]+$/, "").trim();
  const k = klein(t);
  const a = ABSICHTEN.find(([, r]) => r.test(k))?.[0] || null;
  const ansicht = ANSICHTEN.find(([, r]) => r.test(k))?.[0] || null;
  const bezug = BEZUG.find(([, r]) => r.test(k))?.[0] || null;
  let ziel = null;
  let ort = null;
  if (a === "zeigen" || a === "oeffnen" || a === "erzaehlen") {
    let rest = t
      .replace(/^(?:zeig|zeige|flieg|fliege|bring mich|geh|zoom|öffne|oeffne|öffnet|erzähl|erzaehl|erzähle|sag|gib)(?: mir| uns| mich)?(?: mal)?(?: bitte)?\s*/i, "")
      .replace(/^(?:wo ist|wo liegt|was ist|was weißt du über|infos? (?:zu|über)|was über|etwas über|was zu|etwas zu|mehr über)\s*/i, "")
      .replace(/^(?:nach|zu|zum|zur|in|über|ueber)\s+/i, "")
      .replace(ZIEL_WEG, " ").replace(/\s+/g, " ").trim();
    const mo = rest.match(/^(.+?)\s+(?:in|bei|aus)\s+([A-ZÄÖÜ][\wäöüß-]*(?:[ -][A-ZÄÖÜ][\wäöüß-]*){0,3})$/);
    if (mo) { rest = mo[1]; ort = mo[2]; }
    rest = rest.replace(/^(?:den|die|das|dem|der|des)\s+/i, "").trim();
    ziel = rest || null;
  } else if (a === "bauen") {
    const m = t.match(U(/\b(?:eine?n?|ein)\s+([\wäöüß-]+(?:\s+mit\s+\S+\s+\S+)?)/i));
    ziel = m ? m[1] : null;
  } else if (a === "abreissen") {
    const m = t.match(U(/(?:reiß|reiss|reiße|reisse|reißt)\w*\s+(?:es\s+|mir\s+)?(?:das|die|den|der)?\s*(.+?)\s+(?:da\s+|dort\s+|hier\s+)?(?:weg|ab)\b/i));
    ziel = m ? m[1].trim() : null;
  }
  return { absicht: a, ziel, ort, ansicht, bezug };
}

// ---------------------------------------------------------------------------------------------
// 3. Zusammenhang
// ---------------------------------------------------------------------------------------------
const frisch = (z, ms = FRISCH_MS) => z && Date.now() - z.zeit < ms;
const MISSLUNGEN = /(finde ich (?:auf (?:der|keiner) karte )?nicht|finde ich auf keiner|nicht gefunden|antwortet gerade nicht|verstehe ich (?:leider )?nicht|weiß ich nicht|keine ahnung|bin mir nicht sicher|offline)/i;

/** Nach jeder Antwort: worüber wurde gesprochen? (nur, wenn es geklappt hat) */
export function merke(kanal, frage, res) {
  if (!frage) return;
  const z = zustand.get(kanal) || {};
  const a = absicht(frage);
  const ok = res && !res.fehler && !MISSLUNGEN.test(String(res.answer || ""));
  const neu = { ...z, zeit: Date.now() };
  if (ok && a.ziel && !PRONOMEN.test(a.ziel) && a.ziel.split(/\s+/).length <= 8) {
    neu.ziel = a.ziel;
    neu.ort = a.ort || (z.ziel && a.ziel && klein(z.ziel).includes(klein(a.ziel)) ? z.ort : null);
    neu.absicht = a.absicht;
    neu.ansicht = a.ansicht;
    neu.zielZeit = Date.now();
  }
  zustand.set(kanal, neu);
}

export const kontext = (kanal) => zustand.get(kanal) || null;
export function vergiss(kanal) { zustand.delete(kanal); }

/** Voller Name des letzten Ziels mit Ort („IKEA Berlin Lichtenberg“). */
function vollZiel(z) {
  if (!z?.ziel || !frisch({ zeit: z.zielZeit })) return null;
  return z.ort ? `${z.ziel} ${z.ort}` : z.ziel;
}

// Abgeschnittene Sätze: endet auf ein Wort, nach dem noch etwas kommen muss.
const OFFENES_ENDE = U(/\b(?:von|vom|zum|zur|im|in|am|mit|für|fuer|über|ueber|bei|ein|eine|einen|einem|einer|und|oder)$/i);
const NUR_VERB = /^(?:zeig|zeige|zeig mir|zeige mir|zeig mal|öffne|oeffne|mach mal|bau mir|bau|such|such mir|erzähl mir|sag mir|gib mir|starte|flieg zu|flieg nach)$/i;
const BAUBAR = /^(?:(?:eine?n?|noch eine?n?)\s+)?(brücke|bruecke|hochhaus|haus|turm|mehrfamilienhaus|einfamilienhaus|steg|fußgängerbrücke|talbrücke)(?:\s+mit\s+.+)?$/i;
const PIN_GESETZT = U(/\b(?:marker|punkt|pin|stecknadel)\b.{0,25}\b(?:gesetzt|markiert|gemacht|drin)\b|\bmarkiert\b|\bmarkierung gesetzt\b/i);
const BAU_VERB = U(/\b(?:bau|baue|bauen|errichte|reiß|reiss|abreißen)\b/i);

/**
 * Vor dem Ausführen: Satz mit dem Zusammenhang vervollständigen.
 * Gibt { text } (umgeschrieben), { antwort } (kurze Rückfrage, weil wirklich etwas fehlt) oder null zurück.
 */
export function aufloesen(text, kanal) {
  const t = String(text || "").trim();
  if (!t) return null;
  const k = klein(t).replace(/[?!.]+$/, "").trim();
  const z = zustand.get(kanal);
  const offen = z?.offen && frisch(z.offen, ERGAENZEN_MS) ? z.offen : null;

  // a) Antwort auf eine offene Rückfrage des Sprach-Herzens
  if (offen) {
    const kurz = k.split(/\s+/).length <= 7;
    if (offen.art === "ergaenzen" && kurz && !U(new RegExp(`^${VERB}\\b`, "i")).test(k)) {
      zustand.set(kanal, { ...z, offen: null });
      return { text: `${offen.anfang} ${t}`.replace(/\s+/g, " "), art: "ergaenzt" };
    }
    if (offen.art === "pin_bauen" && BAUBAR.test(k)) {
      zustand.set(kanal, { ...z, offen: null });
      const m = k.match(BAUBAR);
      return { text: `Ich habe in Google Maps einen Punkt gesetzt, bau mir dort ${/^(eine?n?|noch)/.test(k) ? t : `eine ${m[1]}`}`, art: "pin_bauen" };
    }
    zustand.set(kanal, { ...z, offen: null });
  }

  // b) Nur „Friday“ (oder „Friday?“) – Friday ist da, ohne Claude und ohne Kartensuche.
  if (/^(?:hey |hallo |ok |okay )?(?:friday|freitag|fraiday)$/.test(k)) return { antwort: "Ja, Boss?", art: "weckwort" };

  // c) Punkt/Marker in Google Maps gesetzt, aber (noch) nichts gesagt, was gebaut werden soll.
  if (PIN_GESETZT.test(k) && !BAU_VERB.test(k) && k.split(/\s+/).length <= 16) {
    zustand.set(kanal, { ...(z || {}), zeit: Date.now(), offen: { art: "pin_bauen", zeit: Date.now() } });
    return { antwort: "Alles klar, ich nehme deinen Punkt aus Google Maps. Was soll ich dort bauen? Zum Beispiel eine Brücke oder ein Hochhaus.", art: "pin_frage" };
  }

  // d) Abgeschnittener Satz („Zeige mir“, „zeig mir die Wohnung von“, „Ich habe auf Google Maps ein“) – kurz nachfragen
  //    und den nächsten Satz anhängen, statt Claude oder die Kartensuche raten zu lassen.
  if (k.length <= 60 && (NUR_VERB.test(k) || (OFFENES_ENDE.test(k) && k.split(/\s+/).length >= 2 && U(new RegExp(`^(?:${VERB}|ich|hey)\\b`, "i")).test(k)))) {
    const anfang = t.replace(/[?!.,]+$/, "");
    zustand.set(kanal, { ...(z || {}), zeit: Date.now(), offen: { art: "ergaenzen", anfang, zeit: Date.now() } });
    const was = /^(?:zeig|zeige)/i.test(k) ? "Was soll ich dir zeigen?" : /^(?:bau)/i.test(k) ? "Was soll ich bauen?" : /^(?:öffne|oeffne)/i.test(k) ? "Was soll ich öffnen?" : "Wie geht der Satz weiter?";
    // Abgeschnitten mitten im Satz → sagen, was angekommen ist, damit Kevin nur den Rest sagen muss.
    return { antwort: NUR_VERB.test(k) ? `Ich höre. ${was}` : `Ich habe nur „${anfang}“ gehört. Wie geht der Satz weiter?`, art: "nachfrage" };
  }

  const ziel = vollZiel(z);
  if (!ziel) return null;
  const schoen = (a) => a.trim().replace("3d", "3D").replace("lagezentrum", "Lagezentrum").replace("globus", "Globus").replace("karte", "Karte").replace("wand", "Wand").replace("beamer", "Beamer");
  // e) „zeig mir das in 3D“, „zeig es mir auf dem Globus“, „das an der Wand“ → das Letzte
  let m = k.match(/^(?:zeig|flieg)(?: mir)? (?:das|es|ihn|sie|dies|dieses|den da|das da|die da)(?: mir)?( (?:in 3d|als 3d|im lagezentrum|auf dem globus|auf der karte|an der wand|auf dem beamer))$/)
    || k.match(/^(?:und )?(?:das|es) (?:jetzt )?(in 3d|im lagezentrum|auf dem globus|an der wand)$/);
  if (m) return { text: `zeig mir ${ziel} ${schoen(m[1])}`, art: "bezug" };
  // f) „zeig mir das IKEA in 3D“ (eben: „IKEA in Berlin Lichtenberg“) → mit Ort von eben
  m = k.match(/^zeig mir (?:das |die |den |der )?(.+?) (in 3d|im lagezentrum|auf dem globus|auf der karte|an der wand)$/);
  if (m && z.ort && klein(z.ziel) === m[1].trim() && !klein(m[1]).includes(klein(z.ort))) return { text: `zeig mir ${z.ziel} ${z.ort} ${schoen(m[2])}`, art: "bezug" };
  // „zeig mir die IKEA in 3D“ (eben: „IKEA Lichtenberg“) → der volle Name von eben
  if (m && !z.ort && klein(z.ziel).startsWith(m[1].trim() + " ") && m[1].trim().length >= 3) return { text: `zeig mir ${z.ziel} ${schoen(m[2])}`, art: "bezug" };
  // g) „flieg dahin“, „bring mich da hin“, „zeig mir das nochmal“
  if (/^(?:flieg|bring mich|geh|zoom)(?: mal)? (?:da ?hin|dort ?hin|hin)$/.test(k) || /^zeig (?:mir )?(?:das|es) (?:nochmal|noch mal|noch einmal)$/.test(k)) {
    return { text: `zeig mir ${ziel}`, art: "bezug" };
  }
  return null;
}

/** Für Tests. */
export function _zuruecksetzen() { zustand.clear(); }
