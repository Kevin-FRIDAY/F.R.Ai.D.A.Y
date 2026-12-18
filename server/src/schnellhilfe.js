// Schnellhilfe (v3.0.0, Komplett-Check): Beispielsätze aus den Modi, die bisher ohne Claude nicht
// funktionierten oder im Lexikon landeten ("Mach eine Sicherung" → Time-Machine-Fakt).
// Alles hier läuft ohne Claude-Guthaben.
//   • Welt-Alarm / Katastrophen melden     → Lagezentrum spielt das Briefing ab (Telegram/Siri: Text)
//   • Mach eine Sicherung                   → Sicherung anlegen
//   • Gibt es ein Update?                   → Version auf GitHub prüfen
//   • Zeig mir das Agenten-Team             → Fenster öffnen
//   • Zeig mir den Heimweg / nächste Bahn   → Route nach Hause
//   • Tschüss, Das war's                    → kurze Verabschiedung statt Lexikon
//   • Was steht heute an? (Mac aus)         → Fridays eigene Erinnerungen
import { U } from "./datum.js";
import { config } from "./config.js";

const boss = () => config.userName || "Boss";

function vorbereiten(text) {
  return String(text || "").toLowerCase()
    .replace(/['’´`]/g, "")
    .replace(/[„“”"!?¿¡;.,]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(hey |hallo |hi |ok |okay )?(friday|freitag|fraiday)( |$)/, "")
    .trim();
}

const ALARM = U(/^((zeig|zeige|starte?|öffne|oeffne|spiel|mach)( mir)? )?(den |das )?welt-? ?alarm( an| ab| starten)?$|\bkatastrophen?[- ]?(melden|melder|meldung(en)?|alarm|lage|briefing|zeigen)\b|^(melde|zeig|zeige|nenn)( mir)? (die )?(aktuellen |größten |groessten )?(natur)?katastrophen$|^(gibt es|gibts|sind)( gerade| aktuell| heute| irgendwo)? (große |grosse )?(natur)?katastrophen( auf der welt| weltweit)?$|^(welche|aktuelle|größte|groesste|die größten|die groessten) (natur)?katastrophen( gibt es)?( gerade| aktuell| weltweit)?$/);
const SICHERUNG = U(/^((mach|mache|erstell|erstelle|leg|lege|starte?)( mir)?( jetzt| bitte)? (eine |ein |ne |die )?(neue )?(sicherung|backup|datensicherung)( an| jetzt)?|(jetzt )?sichern|friday sichern|sicher(e)? (dich|friday|alles))$/);
const UPDATE = U(/^((gibt es|gibts|ist)( ein| eine)?( neues| neue)? (update|updates|neue version|aktualisierung)( für friday| da)?|bist du (aktuell|auf dem neuesten stand)|ist friday (aktuell|auf dem neuesten stand)|welche version (hast du|läuft|laeuft)|such(e)? nach updates?)$/);
const AGENTEN = U(/^((zeig|zeige|öffne|oeffne)( mir)? )?(das |dein |mein |fridays )?(agenten-?team|agententeam|agenten team|helfer-?team|team der agenten)$/);
const HEIMWEG = U(/^((zeig|zeige)( mir)? )?(den |meinen )?(heimweg|weg nach hause)$|^(wie komme ich|wie komm ich) (heim|nach hause)$|^(wann (fährt|faehrt|kommt|geht)) (die|der|mein|meine) (nächste|naechste) (bahn|zug|bus|s-bahn|u-bahn|tram|straßenbahn|strassenbahn)( nach hause| heim)?$/);
const TSCHUESS = U(/^(tschüss|tschuess|tschüs|tschau|ciao|bye|bis später|bis spaeter|bis dann|bis gleich|bis morgen|das wars|das war s|das war es|das wär s|das waer s|das wär's|ende|fertig|nichts weiter|sonst nichts)( friday| boss)?$/);
const HEUTE_AN = U(/^was (steht|liegt) (heute |morgen )?(an|so an)( heute| morgen)?$|^was (hab|habe) ich heute( noch)? vor$/);

/**
 * @param {string} text
 * @param {string} [channel] "web" (Dashboard) oder z. B. "telegram"/"siri"
 * @returns {Promise<{answer:string, actions:string[]}|null>}
 */
export async function quickCommand(text, channel = "web") {
  const t = vorbereiten(text);
  if (!t || t.length > 120) return null;

  // Welt-Alarm: im Dashboard spielt das Lagezentrum das Briefing selbst ab und spricht dazu.
  if (ALARM.test(t)) {
    if (channel === "web" || channel === "uhr") return { answer: "", actions: ["welt_alarm"] };
    try {
      const { getAlarm } = await import("./lagezentrum.js");
      const d = await getAlarm();
      if (!d.ereignisse.length) return { answer: `Entwarnung, ${boss()}: Gerade gibt es keine große Katastrophe.`, actions: ["welt_alarm"] };
      const zeile = (e) => `${e.titel.charAt(0)}${e.titel.slice(1).toLowerCase()} in ${String(e.laender || e.name || "unbekannt").split(",").slice(0, 2).join(" und ")}`;
      const kopf = d.ruhig ? `Keine große Katastrophe gerade, ${boss()}. Die stärksten laufenden Ereignisse: ` : `${d.ereignisse.length === 1 ? "Eine große Lage" : `${d.ereignisse.length} große Lagen`}: `;
      return { answer: `${kopf}${d.ereignisse.map(zeile).join("; ")}. Quelle: ${d.quelle}.`, actions: ["welt_alarm"] };
    } catch {
      return { answer: `Ich komme gerade nicht an die Katastrophen-Daten, ${boss()}. Versuch es gleich nochmal.`, actions: [] };
    }
  }

  if (SICHERUNG.test(t)) {
    const { createBackup } = await import("./backup.js");
    const p = createBackup("manuell", { programm: true });
    const r = await Promise.race([p.then((b) => ({ b }), (err) => ({ err })), new Promise((res) => setTimeout(() => res(null), 45000))]);
    if (!r) return { answer: `Die Sicherung läuft, ${boss()}. Das dauert diesmal etwas länger, du findest sie gleich unter Sicherungen.`, actions: ["sicherung"] };
    if (r.err) return { answer: `Die Sicherung hat nicht geklappt: ${r.err.message}`, actions: [] };
    return { answer: `Sicherung ist angelegt, ${boss()}${r.b?.name ? `: ${r.b.name}` : ""}.`, actions: ["sicherung"] };
  }

  if (UPDATE.test(t)) {
    const { checkForUpdate } = await import("./updater.js");
    const u = await checkForUpdate().catch((err) => ({ error: err.message }));
    if (u.error) return { answer: `Ich laufe mit Version ${u.installed || "?"}. Ob es etwas Neues gibt, kann ich gerade nicht prüfen: ${u.error}`, actions: [] };
    if (u.available) return { answer: `Ja, Version ${u.latest} ist da, ich habe ${u.installed}. Das automatische Update holt sie bald, oder tippe in den Einstellungen unter Immer aktuell auf Jetzt installieren.`, actions: [] };
    return { answer: `Ich bin auf dem neuesten Stand, ${boss()}: Version ${u.installed}.`, actions: [] };
  }

  if (AGENTEN.test(t)) return { answer: `Hier ist das Agenten-Team, ${boss()}.`, actions: ["oeffne:agents-open"] };

  if (HEIMWEG.test(t)) {
    const { quickCommand: routenQuick } = await import("./routen.js");
    const bahn = t.match(U(/\b(bahn|zug|bus|s-bahn|u-bahn|tram|straßenbahn|strassenbahn)\b/));
    const satz = bahn ? `wann fährt die nächste ${bahn[1]} nach hause` : "wie komme ich nach hause";
    return (await routenQuick(satz)) || { answer: "Dein Zuhause kenne ich noch nicht. Trag es im Routen-Fenster oder in Mein Profil ein.", actions: ["routen"] };
  }

  if (TSCHUESS.test(t)) return { answer: `Bis später, ${boss()}. Ich bin da, wenn du mich brauchst.`, actions: ["gespraech_ende"] };

  // "Was steht heute an?" ohne Mac (Kalender) → Fridays eigene Erinnerungen und Aufgaben
  if (HEUTE_AN.test(t)) {
    const { offlineAnswer } = await import("./offline.js");
    const [er, au] = await Promise.all([offlineAnswer("welche erinnerungen habe ich").catch(() => null), offlineAnswer("was steht auf meiner aufgabenliste").catch(() => null)]);
    const teile = [er?.answer, au?.answer].filter(Boolean);
    return { answer: `Den Mac-Kalender erreiche ich gerade nicht. ${teile.join(" ") || "Bei mir stehen keine Erinnerungen und keine offenen Aufgaben."}`, actions: ["offline"] };
  }
  return null;
}
