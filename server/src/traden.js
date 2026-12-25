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
export async function berichtCommand(text, holeBericht) {
  if (!istBericht(text)) return null;
  try {
    const lage = await holeBericht();
    const naechstes = (lage?.naechstes || [])[0];
    return { answer: `${lage?.text || "Ich habe gerade kein Lagebild."}${naechstes ? ` Als Nächstes: ${naechstes}` : ""}`, actions: ["traden"] };
  } catch {
    return { answer: "Ich komme gerade nicht an die Kurse von Revolut X. Ich scanne weiter und versuche es jede Minute neu.", actions: ["traden"] };
  }
}
