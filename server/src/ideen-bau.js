// v13.5.0: Ideen aus dem Ideen-Tresor, die jetzt eingebaut sind. Jede Idee ist eine eigene Datei
// (so erkennt der Bauplan sie als „gebaut“), hier laufen nur die Sprachbefehle und Hintergrund-Aufgaben zusammen.
import { normalize } from "./offline.js";
import * as regenradar from "./regenradar.js";
import * as wetterfuehlig from "./wetterfuehlig.js";
import * as muell from "./muell.js";
import * as offen from "./offen.js";
import * as losfahren from "./losfahren.js";
import * as tagebuch from "./tagebuch.js";
import * as medikamente from "./medikamente.js";
import * as notfall from "./notfall.js";
import * as zeitkapsel from "./zeitkapsel.js";
import * as ausweise from "./ausweise.js";
import * as vertraege from "./vertraege.js";
import * as zaehler from "./zaehler.js";
import * as steuermappe from "./steuermappe.js";
import * as nachkauf from "./nachkauf.js";
import * as pflanzen from "./pflanzen.js";
import * as putzplan from "./putzplan.js";
import * as fokus from "./fokus.js";
import * as leseliste from "./leseliste.js";
import * as spieleabend from "./spieleabend.js";
import * as kochmodus from "./kochmodus.js";
import * as essensplan from "./essensplan.js";
import * as reise from "./reise.js";
import * as ausfluege from "./ausfluege.js";
import * as gratisspiele from "./gratisspiele.js";
import * as filmtipps from "./filmtipps.js";
import * as sonnenlicht from "./sonnenlicht.js";
import * as wochenbericht from "./wochenbericht.js";
import * as stimmgeraet from "./stimmgeraet.js";
import * as shelly from "./shelly.js";
import * as mqtt from "./mqtt.js";
import * as paperless from "./paperless.js";
import * as bildki from "./bildki.js";
import * as briefscanner from "./briefscanner.js";

// Reihenfolge: ausdrückliche Anfänge („Tagebuch: …“, „Zeitkapsel …“) zuerst, damit z. B. „Tagebuch: heute Müll rausgebracht“ nicht beim Müll landet.
export const MODULE = [tagebuch, zeitkapsel, notfall, steuermappe, kochmodus, spieleabend, putzplan, fokus, leseliste, essensplan, reise, ausfluege, losfahren, medikamente, ausweise, vertraege, zaehler, pflanzen, nachkauf, regenradar, wetterfuehlig, muell, offen, gratisspiele, filmtipps, sonnenlicht, wochenbericht, stimmgeraet, briefscanner, paperless, bildki, shelly, mqtt];

export async function quickCommand(text) {
  const t = normalize(String(text || "")).replace(/[?!.]+$/g, "");
  if (!t || t.length > 220) return null;
  for (const m of MODULE) {
    const r = await m.quickCommand(t, text);
    if (r) return { answer: r.answer, actions: r.actions || [] };
  }
  return null;
}

/** Foto mit „Scan den Brief“ → Brief-Scanner (braucht Claude zum Lesen). */
export async function bildBefehl(text, image) {
  const t = normalize(String(text || ""));
  if (!image?.data || !briefscanner.R_BRIEF.test(t)) return null;
  const r = await briefscanner.scannen(image);
  return { answer: r.ok ? r.text : r.error, actions: [], claude: true };
}

export async function ideenStart() {
  try { mqtt.starten(); } catch { /* kein Broker – egal */ }
  try {
    const hz = await import("./herzschlag.js");
    hz.aufgabeRegistrieren("muell-vorabend", { name: "Müll am Vorabend", text: "Schaut um 18 Uhr in den Müllkalender und erinnert, wenn morgen eine Tonne abgeholt wird.", art: "taeglich", zeit: "18:00", standardAn: true, lauf: () => muell.vorabend() });
    hz.aufgabeRegistrieren("wetterfuehlig", { name: "Wetterfühligkeit", text: "Schaut abends, ob morgen Luftdruck oder Temperatur stark umschlagen, und schickt dann einen Hinweis.", art: "taeglich", zeit: "19:30", standardAn: false, lauf: async () => {
      const w = await wetterfuehlig.wetterfuehlig();
      if (w.stufe === "hoch") await import("./notify.js").then((n) => n.notifyAll("🌡️ Wetterumschwung morgen", w.satz)).catch(() => {});
      return { ok: true, text: `Stufe ${w.stufe}` };
    } });
    hz.aufgabeRegistrieren("losfahren", { name: "Losfahr-Erinnerung", text: "Schaut alle 5 Minuten auf den nächsten Termin mit Ort und meldet 10 Minuten vor der Losfahrzeit.", art: "intervall", minuten: 5, standardAn: true, lauf: () => losfahren.waechter() });
    hz.aufgabeRegistrieren("medikamente", { name: "Medikamenten-Wecker", text: "Erinnert alle 5 Minuten geprüft an fällige Medikamente, bis du „genommen“ sagst (nur einmal je Einnahme).", art: "intervall", minuten: 5, standardAn: true, lauf: () => medikamente.waechter() });
    hz.aufgabeRegistrieren("zeitkapsel", { name: "Zeitkapseln", text: "Meldet morgens, wenn sich heute eine Zeitkapsel öffnet.", art: "taeglich", zeit: "09:00", standardAn: true, lauf: () => zeitkapsel.morgens() });
    hz.aufgabeRegistrieren("ausweise", { name: "Ausweis-Wächter", text: "Erinnert ein halbes Jahr und einen Monat bevor ein Ausweis, Pass oder Führerschein abläuft.", art: "taeglich", zeit: "10:00", standardAn: true, lauf: () => ausweise.waechter() });
    hz.aufgabeRegistrieren("vertraege", { name: "Kündigungs-Wecker", text: "Erinnert 4 Wochen vor dem letzten Kündigungstag eines Vertrags.", art: "taeglich", zeit: "10:05", standardAn: true, lauf: () => vertraege.waechter() });
    hz.aufgabeRegistrieren("nachkauf", { name: "Vorrats-Nachkauf", text: "Setzt morgens auf die Einkaufsliste, was nach deinem Kauf-Rhythmus bald leer ist.", art: "taeglich", zeit: "08:00", standardAn: true, lauf: () => nachkauf.morgens() });
    hz.aufgabeRegistrieren("pflanzen", { name: "Gießplan", text: "Meldet morgens, welche Pflanzen heute dran sind (draußen zählt Regen mit).", art: "taeglich", zeit: "08:30", standardAn: true, lauf: () => pflanzen.morgens() });
    hz.aufgabeRegistrieren("sonnenlicht", { name: "Licht nach der Sonne", text: "Passt alle 15 Minuten Farbe und Helligkeit der Hue-Lampen an den Sonnenstand an (nur wenn eingeschaltet).", art: "intervall", minuten: 15, standardAn: true, lauf: () => sonnenlicht.anpassen() });
    hz.aufgabeRegistrieren("gratisspiele", { name: "Gratis-Spiele", text: "Donnerstags um 17 Uhr: welche Spiele es bei Epic gerade kostenlos gibt.", art: "taeglich", zeit: "17:00", standardAn: true, lauf: () => gratisspiele.donnerstag() });
    hz.aufgabeRegistrieren("wochenbericht", { name: "Wochenbericht", text: "Sonntags um 18 Uhr ein Rückblick auf die Woche als Mitteilung.", art: "taeglich", zeit: "18:05", standardAn: true, lauf: () => wochenbericht.sonntag() });
  } catch { /* Herzschlag nicht da – egal */ }
}
