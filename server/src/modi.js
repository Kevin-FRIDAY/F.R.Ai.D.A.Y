// Modi (v2.8.0): „Friday, Architekt-Modus“, „wechsel in den Überwachungsmodus“, „zeig mir die Modi“, „Modus aus“.
// Ohne Claude. Das Dashboard öffnet den Modus (Aktion modus:<id>) – die Einteilung selbst steht in dashboard/modi-daten.js.

export const MODI = [
  { id: "architekt", name: "Architekt", worte: "architekt(en)?|architektur", satz: "Hier entwirfst du Häuser und Wohnungen. Sag zum Beispiel: Bau mir ein Einfamilienhaus." },
  { id: "ueberwachung", name: "Überwachungs", worte: "überwachung(s)?|ueberwachung(s)?|wach|wache|sicherheit(s)?", satz: "Deine eigenen Kameras, Warnungen und der System-Check auf einen Blick." },
  { id: "planung", name: "Planungs", worte: "planung(s)?|plan", satz: "Dein Tag, Termine, Aufgaben und Projekte." },
  { id: "bau", name: "Bau", worte: "bau|konstruktion(s)?|werkstatt", satz: "Hier baue ich Autos, Flugzeuge und Maschinen in 3D." },
  { id: "welt", name: "Welt", worte: "welt|lage", satz: "Globus, Nachrichten, Satelliten, Schiffe und Flugzeuge." },
  { id: "handel", name: "Handels", worte: "handel(s)?|trading|börsen|boersen|markt", satz: "Märkte und Spielgeld-Depot. Echtes Geld bewege ich nie." },
  { id: "kreativ", name: "Kreativ", worte: "kreativ|medien|kreativität(s)?", satz: "Webseiten, Videos, Spiele und Ideen." },
  { id: "zuhause", name: "Zuhause", worte: "zuhause|haus|heim|smart.?home", satz: "Licht, Fernseher, Kühlschrank und Familie." },
  { id: "unterwegs", name: "Unterwegs", worte: "unterwegs|reise", satz: "Routen mit Auto, Bahn, Rad und zu Fuß." },
  { id: "wissen", name: "Wissens", worte: "wissen(s)?|lexikon", satz: "Datenbank, Dokumente, Archiv und die Lernecke." },
  { id: "kommando", name: "Kommando", worte: "kommando|agenten|steuer|zentrale|chef", satz: "Mein Gehirn, das Agenten-Team und der Kontrollraum." },
  { id: "system", name: "System", worte: "system|technik|wartung(s)?", satz: "Mac, Sicherungen, Verbindungen und Updates." },
  { id: "gesundheit", name: "Gesundheits", worte: "gesundheit(s)?|fitness|sport", leer: true, satz: "Dieser Bereich ist noch leer – hier kommen bald Gesundheits-Funktionen hin." },
];

const norm = (t) => String(t || "").toLowerCase().replace(/[„“"!?.]/g, " ").replace(/\s+/g, " ").trim();
const ANREDE = /^(hey |ok |okay )?(friday|freitag)[,]? /;

/** Erkennt nur echte Modus-Befehle – „Notfallmodus“, „Gäste-Modus“, „Sparmodus“ & Co. bleiben bei ihren Modulen. */
export function erkenne(text) {
  const t = norm(text).replace(ANREDE, "");
  if (!t || t.length > 90) return null;
  if (/^(zeig( mir)?|öffne|oeffne|welche|alle|liste)( mir)?( die| alle)? modi\b|^modi( übersicht| uebersicht)?$|^modus.?(übersicht|uebersicht|auswahl|wahl)$|^welche modi (gibt es|hast du)/.test(t)) return { art: "liste" };
  if (/^(modus (aus|beenden|verlassen)|beende? (den )?modus|verlasse? (den )?modus|kein modus|normaler modus|normal.?modus)$/.test(t)) return { art: "aus" };
  for (const m of MODI) {
    const w = m.worte;
    // „Architekt-Modus“, „Architektmodus“, „Architekten Modus“, „in den Architekt-Modus“, „Modus Architekt“, „Architekt-Bereich“
    const re = new RegExp(`^(bitte )?((wechsel(e)?|wechsle|geh|schalt(e)?|spring) (bitte )?(in|zum|auf) (den )?|(aktiviere?|starte?|öffne|oeffne|zeig( mir)?) (den |mir den )?)?(${w})[- ]?(modus|bereich)( an| ein| starten| aktivieren| öffnen)?( bitte)?$|^modus (${w})$`);
    if (re.test(t)) return { art: "modus", modus: m };
  }
  return null;
}

export function quickCommand(text) {
  const e = erkenne(text);
  if (!e) return null;
  if (e.art === "liste") {
    return { answer: `Ich habe ${MODI.length} Modi: ${MODI.map((m) => m.name.replace(/s$/, "")).join(", ")}. Welchen willst du?`, actions: ["modi"] };
  }
  if (e.art === "aus") return { answer: "Modus beendet, Boss.", actions: ["modus:aus"] };
  const m = e.modus;
  return { answer: m.leer ? `${m.name}-Modus. ${m.satz}` : `${m.name}-Modus ist an, Boss. ${m.satz}`, actions: [`modus:${m.id}`] };
}
