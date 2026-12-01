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
  if (new RegExp(`^${auf}(?:traden|trading|markt|markt radar|marktradar|markt ansicht|krypto handel)${ende}`).test(t) || /^(?:traden|trading)$/.test(t)) {
    return { answer: "Hier ist Traden, Boss.", actions: ["traden"] };
  }
  return null;
}
