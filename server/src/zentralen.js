// Kamera-Zentrale und Werkstatt-Zentrale (v3.10.0) – Sprachbefehle ohne Claude.
// Das Dashboard (dashboard/zentralen.js) öffnet das gemeinsame Fenster auf dem passenden Reiter.
//   „öffne die Kamera-Zentrale“            → kamerazentrale (letzter Reiter)
//   „öffne die Kamera“, „Kamera an“         → kamera_reiter:kamera
//   „öffne Friday Vision“                   → kamera_reiter:vision
//   „öffne die Werkstatt-Zentrale“          → werkstattzentrale (letzter Reiter)
//   „öffne die Werkstatt“, „3D-Werkstatt“   → werkstatt_reiter:bau3d
//   „öffne das Auto-Studio“                 → werkstatt_reiter:auto
//   „öffne die Haus-Werkstatt“              → werkstatt_reiter:haus
//   „öffne die 3D-Engine“                   → werkstatt_reiter:engine
//   „öffne die 3D-Bibliothek“               → werkstatt_reiter:bib
//   „öffne die Ingenieur-Werkstatt“         → werkstatt_reiter:bau3d (v7.3.0: Brücken baut die 3D-Werkstatt selbst)
//   „öffne die Webseiten-Werkstatt“         → werkstatt_reiter:web
//   „öffne das Video-Studio / Schnitt-Team“ → werkstatt_reiter:video
// Kamera-Wache, Spiele-Werkstatt und „zeig mir meine Fotos“ haben schon eigene Befehle; ihre Fenster
// bekommen die Zentralen-Leiste im Dashboard von selbst.

const norm = (t) => String(t || "").toLowerCase()
  .replace(/['’´`]/g, "")
  .replace(/[„“”"!?¿¡;.,]/g, " ")
  .replace(/\s+/g, " ")
  .trim()
  .replace(/^(hey |hallo |hi |ok |okay )?(friday|freitag|fraiday)( |$)/, "")
  .trim();

const VORNE = "^(bitte )?((öffne|oeffne|zeig|zeige|starte?|mach|geh (in|ins|zur|zum)|wechsel(e)? (in|ins|zur|zum))( mir)?( mal)?( bitte)? (die |das |den |mir die |mir das |meine |mein )?)?";
const HINTEN = "( öffnen| oeffnen| zeigen| starten| an| auf| bitte)*$";
const satz = (kern) => new RegExp(`${VORNE}(${kern})${HINTEN}`);

const BEFEHLE = [
  { re: satz("kamera[- ]?zentrale"), aktion: "kamerazentrale", sag: ["Kamera-Zentrale ist offen, Boss.", "Hier sind alle Kameras, Boss."] },
  { re: satz("kamera|live[- ]?kamera|fridays auge"), aktion: "kamera_reiter:kamera", sag: ["Kamera läuft, Boss.", "Kamera ist an."] },
  { re: satz("(friday )?vision"), aktion: "kamera_reiter:vision", sag: ["Friday Vision ist an, Boss.", "Ich schaue mit, Boss."] },
  { re: satz("werkstatt[- ]?zentrale"), aktion: "werkstattzentrale", sag: ["Werkstatt-Zentrale ist offen, Boss.", "Alle Werkstätten bereit, Boss."] },
  { re: satz("werkstatt|3d[- ]?werkstatt|3 d werkstatt"), aktion: "werkstatt_reiter:bau3d", sag: ["Werkstatt ist offen, Boss. Was bauen wir?", "Werkstatt ist warm, Boss."] },
  { re: satz("auto[- ]?studio"), aktion: "werkstatt_reiter:auto", sag: ["Auto-Studio, bitte sehr.", "Das Auto-Studio ist offen, Boss."] },
  { re: satz("haus[- ]?werkstatt"), aktion: "werkstatt_reiter:haus", sag: ["Haus-Werkstatt ist offen, Boss.", "Ich hole das Haus auf den Tisch."] },
  { re: satz("3d[- ]?engine|3 d engine"), aktion: "werkstatt_reiter:engine", sag: ["Die 3D-Engine ist offen, Boss."] },
  { re: satz("(3d|3 d|werkstatt|modell)[- ]?bibliothek"), aktion: "werkstatt_reiter:bib", sag: ["Hier ist die Bibliothek mit echten 3D-Modellen."] },
  { re: satz("ingenieur[- ]?werkstatt|konstruktions[- ]?werkstatt|br(ü|ue)cken[- ]?werkstatt"), aktion: "werkstatt_reiter:bau3d", sag: ["Werkstatt ist offen, Boss. Sag mir, welche Brücke ich bauen soll.", "Bitte sehr. Hängebrücke, Bogenbrücke oder Metallpresse?"] },
  { re: satz("webseiten[- ]?werkstatt"), aktion: "werkstatt_reiter:web", sag: ["Webseiten-Werkstatt ist offen, Boss."] },
  { re: satz("video[- ]?studio|schnitt[- ]?team"), aktion: "werkstatt_reiter:video", sag: ["Das Video-Studio ist offen, Boss."] },
];

const pick = (l) => l[Math.floor(Math.random() * l.length)];

/**
 * @param {string} text
 * @param {string} [channel] nur im Dashboard sinnvoll – Telegram/Siri haben kein Fenster.
 * @returns {{answer:string, actions:string[]}|null}
 */
export function quickCommand(text, channel = "web") {
  const t = norm(text);
  if (!t) return null;
  if (t.length > 70) return null;
  const b = BEFEHLE.find((x) => x.re.test(t));
  if (!b) return null;
  if (channel !== "web" && channel !== "uhr") return null; // Telegram, Siri & Co. haben kein Fenster
  return { answer: pick(b.sag), actions: [b.aktion] };
}
