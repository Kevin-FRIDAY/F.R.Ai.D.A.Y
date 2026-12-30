// Sprachbefehl für das Fenster "Traden" (früher "Markt-Radar", v1.202.0):
// "öffne Traden", "zeig mir das Trading", "öffne den Markt", "öffne das Handelsbudget". Ohne Claude.
export function quickCommand(text) {
  const t = String(text || "").toLowerCase().replace(/[„“”"'!?.,:;-]/g, " ").replace(/\s+/g, " ").trim()
    .replace(/^(?:hey |hallo |hi |ok |okay )?(?:friday|freitag|fraiday)(?: |$)/, "").trim()
    .replace(/^(?:bitte |kannst du (?:mir )?(?:bitte )?|könntest du (?:mir )?(?:bitte )?)/, "").trim();
  const auf = "(?:öffne|oeffne|zeig|zeige|starte|mach)(?: mir)?(?: mal)? (?:das |den |die |mein |meinen |dein )?";
  const ende = "(?: auf| bitte)?$";
  if (new RegExp(`^${auf}(?:handels ?budget|budget fürs traden|trading budget)${ende}`).test(t) || /^(?:handels ?budget)$/.test(t)) {
    return { answer: "Hier ist dein Handelsbudget, Boss.", actions: ["handelsbudget"] };
  }
  if (new RegExp(`^${auf}(?:traden|trading|trading markt|trading bot|handels markt|krypto markt|markt|markt radar|marktradar|markt ansicht|krypto handel)${ende}`).test(t) || /^(?:traden|trading)$/.test(t)) {
    return { answer: "Hier ist Traden, Boss.", actions: ["traden"] };
  }
  return null;
}

// v6.4.0: Friday erzählt, was sie am Markt sieht, rechnet und als Nächstes tut – ohne Claude.
// "Friday, wie läuft das Traden?", "was machst du beim Traden?", "erzähl mir vom Markt-Scan", "Handelsbericht".
// "wie steht der Markt heute" bleibt bei der allgemeinen Markt-Abfrage (Aktien, Gold …).
export function istBericht(text) {
  const t = String(text || "").toLowerCase().replace(/[„“”"'!?.,:;-]/g, " ").replace(/\s+/g, " ").trim()
    .replace(/^(?:hey |hallo |hi |ok |okay )?(?:friday|freitag|fraiday)(?: |$)/, "").trim();
  const sache = "(?:traden|trading|handel|handeln|trading ?bot|handels ?bot|bot|markt ?scan|krypto ?markt|kryptomarkt|krypto)";
  return new RegExp(`^(?:wie läuft|wie laeuft|wie geht'?s|wie steht)(?: es)?(?: beim| mit dem| mit der| der| das| dem| die)? ${sache}`).test(t)
    || new RegExp(`^was (?:machst|tust|rechnest|siehst|planst) du (?:gerade |grade )?(?:beim|mit dem|im|am|auf dem) ${sache}`).test(t)
    || new RegExp(`^was macht (?:der|dein|mein|das) ${sache}`).test(t)
    || new RegExp(`^(?:erzähl|erzähle|erklär|erkläre|sag)(?: mir)?(?: mal)?(?: was)? (?:vom|von|über|ueber)(?: dem| das| den| die| deinem| deine)? ${sache}`).test(t)
    || /^(?:handels ?bericht|trading ?bericht|markt ?bericht krypto|krypto ?bericht|traden bericht|markt ?scan bericht|lagebericht traden)$/.test(t);
}
/** v17.10.0 Markt-Show: Was das Dashboard beim Vorlesen zeigt (Satz für Satz, siehe dashboard/marktshow.js). */
export function marktShow(lage, naechstes = "") {
  if (!lage?.saetze?.length) return null;
  return {
    saetze: [...lage.saetze, ...(naechstes ? [{ t: `Als Nächstes: ${naechstes}`, szene: null }] : [])],
    maerkte: lage.maerkte || [], stimmung: lage.stimmung || null, positionen: lage.positionen || [], gruende: (lage.gruende || []).slice(0, 3),
    kandidaten: lage.kandidaten || [], an: Boolean(lage.an), budget: lage.budget || 0, zeit: lage.zeit || Date.now(),
  };
}

// v17.10.0: Ist das Traden-Fenster offen, reicht „zeig mir was zum Markt“, „was ist am Markt los?“, „erzähl mir was“.
export function istBerichtImTraden(text) {
  const t = String(text || "").toLowerCase().replace(/[„“”"'!?.,:;-]/g, " ").replace(/\s+/g, " ").trim()
    .replace(/^(?:hey |hallo |hi |ok |okay )?(?:friday|freitag|fraiday)(?: |$)/, "").trim();
  if (!t || /\b(?:öffne|oeffne|schließ|schliess|schließe|mach zu|budget|kauf|kaufe|verkauf|verkaufe|stopp|stop|pause|starte|an |aus$)\b/.test(t)) return false;
  if (istBericht(t)) return true;
  const thema = /\b(?:markt|märkte|maerkte|marktlage|lage|traden|trading|krypto|kurse|stimmung|bot)\b/;
  const frage = /^(?:zeig|zeige|erzähl|erzähle|erzaehl|erklär|erkläre|sag|gib|was|wie|wo)\b/;
  return (thema.test(t) && frage.test(t)) || /^(?:erzähl|erzähle|erzaehl|sag) (?:mir )?(?:mal )?(?:was|etwas)$/.test(t) || /^was (?:ist|gibt'?s|gibt es) neues$/.test(t);
}

let letzteShow = null;
/** Die Show zur letzten Bericht-Antwort (einmal abholen, höchstens 30 s alt). */
export function nimmShow() {
  const s = letzteShow;
  letzteShow = null;
  return s && Date.now() - s.am < 30000 ? s.show : null;
}

export async function berichtCommand(text, holeBericht, { tradenOffen = false } = {}) {
  if (!istBericht(text) && !(tradenOffen && istBerichtImTraden(text))) return null;
  try {
    const lage = await holeBericht();
    const naechstes = (lage?.naechstes || [])[0];
    const show = marktShow(lage, naechstes);
    if (show) letzteShow = { am: Date.now(), show };
    return { answer: `${lage?.text || "Ich habe gerade kein Lagebild."}${naechstes ? ` Als Nächstes: ${naechstes}` : ""}`, actions: ["traden", ...(show ? ["marktshow"] : [])], marktshow: show };
  } catch {
    return { answer: "Ich komme gerade nicht an die Kurse von Revolut X. Ich scanne weiter und versuche es jede Minute neu.", actions: ["traden"] };
  }
}
