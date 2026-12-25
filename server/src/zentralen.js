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

// v9.8.0 Werkstatt schließen + Werkzeuge per Sprache (dashboard/werkstatt-werkzeuge.js).
// Nur mit eindeutigem Bezug (Werkstatt, Teil, Modell), damit „mach das Licht rot“ bei Hue bleibt.
const ZIEL = "(?:das |den |die |dieses |diesen |diese |mal |bitte )*(?:ganze |ganzes |gebaute |gebautes )?(teil|bauteil|modell|werkst(?:ü|ue)ck|objekt|teile)";
const FARBE_WORT = { rot: "rot", rote: "rot", blau: "blau", blaue: "blau", gelb: "gelb", gruen: "gruen", grün: "gruen", orange: "orange", lila: "lila", violett: "lila", weiss: "weiss", weiß: "weiss", grau: "grau", schwarz: "schwarz", silber: "chrom", chrom: "chrom", tuerkis: "cyan", türkis: "cyan", glas: "glas" };
const WERKZEUG_BEFEHLE = [
  { re: /^((schlie(ß|ss)(e|t)?|mach|beende|verlass(e)?)( die| mal die| bitte die)? werkstatt( wieder)?( zu| aus| bitte)*|werkstatt( wieder)? (zu|schlie(ß|ss)en|beenden|aus|zumachen))$/, aktion: () => "werkstatt_zu", sag: ["Werkstatt ist zu, Boss.", "Ich räume die Werkstatt auf, Boss."] },
  { re: new RegExp(`^(dreh|drehe|rotier|rotiere)( mir)? ${ZIEL}( um (\\d{1,3}) ?(grad|°))?( nach (links|rechts))?( bitte)?$`), aktion: (m) => `werkstatt_werkzeug:drehen:${m.input.match(/(\d{1,3}) ?(grad|°)/)?.[1] || "15"}`, sag: ["Gedreht, Boss.", "Einmal gedreht."] },
  { re: new RegExp(`^(mach|skalier|skaliere)( mir)? ${ZIEL} (gr(ö|oe)(ß|ss)er|kleiner)( bitte)?$`), aktion: (m) => (/kleiner/.test(m.input) ? "werkstatt_werkzeug:kleiner" : "werkstatt_werkzeug:groesser"), sag: ["Erledigt, Boss."] },
  { re: new RegExp(`^(f(ä|ae)rb|f(ä|ae)rbe|lackier|lackiere|streich|streiche|mach)( mir)? ${ZIEL}( in)? (\\p{L}+)( an| ein)?( bitte)?$`, "u"), aktion: (m) => { const f = FARBE_WORT[m.input.split(" ").reverse().find((w) => FARBE_WORT[w]) || ""]; return f ? `werkstatt_werkzeug:farbe:${f}` : null; }, sag: ["Frisch lackiert, Boss.", "Neue Farbe ist drauf."] },
  { re: new RegExp(`^(l(ö|oe)sch|l(ö|oe)sche|entfern|entferne|nimm)( mir)? ${ZIEL}( weg| raus)?( bitte)?$`), aktion: () => "werkstatt_werkzeug:loeschen", sag: ["Teil ist weg. Mit „rückgängig“ hole ich es zurück."] },
  { re: new RegExp(`^(blend|blende|versteck|verstecke)( mir)? ${ZIEL}( aus)?( bitte)?$`), aktion: () => "werkstatt_werkzeug:ausblenden", sag: ["Ausgeblendet, Boss."] },
  { re: /^(zeig|zeige)( mir)?( wieder)? alle teile( wieder)?( an)?$/, aktion: () => "werkstatt_werkzeug:ausblenden", sag: ["Alles wieder sichtbar."] },
  { re: new RegExp(`^(kopier|kopiere|verdoppel|verdopple|dupliziere?)( mir)? ${ZIEL}( bitte)?$`), aktion: () => "werkstatt_werkzeug:kopie", sag: ["Doppelt gemoppelt, Boss."] },
  { re: new RegExp(`^(verschieb|verschiebe|beweg|bewege)( mir)? ${ZIEL}( bitte)?$`), aktion: () => "werkstatt_werkzeug:schieben", sag: ["Zieh es einfach mit dem Finger dahin, wo du es haben willst."] },
  { re: new RegExp(`^(miss|mess|messe|vermiss|vermesse)( mir)?( mal)?( ${ZIEL}| den abstand| die l(ä|ae)nge)( bitte)?$`), aktion: () => "werkstatt_werkzeug:messen", sag: ["Tipp zwei Punkte an, ich messe."] },
  { re: /^((mach (das|es) )?r(ü|ue)ckg(ä|ae)ngig( machen)?|einen schritt zur(ü|ue)ck|undo)( bitte)?$/, aktion: () => "werkstatt_werkzeug:zurueck", sag: ["Zurückgenommen, Boss."] },
  { re: new RegExp(`^((setz|setze|stell|stelle)( mir)? ${ZIEL} zur(ü|ue)ck|alle (ä|ae)nderungen (zur(ü|ue)ck|verwerfen|weg)|alles zur(ü|ue)ck( setzen)?)( bitte)?$`), aktion: () => "werkstatt_werkzeug:reset", sag: ["Alles wieder wie gebaut, Boss."] },
];
function werkzeugBefehl(t0) {
  // v13.3.0: „Okay danke Werkstatt schließen“, „die Werkstatt ist noch offen schließt die Werkstatt“
  const t = String(t0).replace(/^(?:(?:okay|ok|danke|gut|so|jetzt|und|friday|alles klar)[ ,]+)+/, "").replace(/^die werkstatt ist (?:noch |immer noch )?(?:offen|auf) /, "");
  for (const b of WERKZEUG_BEFEHLE) {
    const m = t.match(b.re);
    if (!m) continue;
    const a = b.aktion(m);
    // Werkzeuge: Das Dashboard sagt selbst, was passiert ist (nur es weiß, ob die Werkstatt offen ist).
    if (a) return { answer: a === "werkstatt_zu" ? pick(b.sag) : "", actions: [a] };
  }
  return null;
}

/**
 * @param {string} text
 * @param {string} [channel] nur im Dashboard sinnvoll – Telegram/Siri haben kein Fenster.
 * @returns {{answer:string, actions:string[]}|null}
 */
export function quickCommand(text, channel = "web") {
  const t = norm(text);
  if (!t) return null;
  if (t.length > 70) return null;
  const w = werkzeugBefehl(t);
  if (w) return channel === "web" || channel === "uhr" ? w : null;
  const b = BEFEHLE.find((x) => x.re.test(t));
  if (!b) return null;
  if (channel !== "web" && channel !== "uhr") return null; // Telegram, Siri & Co. haben kein Fenster
  return { answer: pick(b.sag), actions: [b.aktion] };
}
