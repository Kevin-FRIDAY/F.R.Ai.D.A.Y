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

// Reihenfolge: ausdrückliche Anfänge („Tagebuch: …“, „Zeitkapsel …“) zuerst, damit z. B. „Tagebuch: heute Müll rausgebracht“ nicht beim Müll landet.
export const MODULE = [tagebuch, zeitkapsel, notfall, losfahren, medikamente, ausweise, regenradar, wetterfuehlig, muell, offen];

export async function quickCommand(text) {
  const t = normalize(String(text || "")).replace(/[?!.]+$/g, "");
  if (!t || t.length > 220) return null;
  for (const m of MODULE) {
    const r = await m.quickCommand(t, text);
    if (r) return { answer: r.answer, actions: r.actions || [] };
  }
  return null;
}

export async function ideenStart() {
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
  } catch { /* Herzschlag nicht da – egal */ }
}
