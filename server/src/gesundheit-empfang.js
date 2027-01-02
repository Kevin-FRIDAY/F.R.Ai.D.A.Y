// F.R.Ai.D.A.Y Gesundheits-Empfang (v18.10.0): Werte vom iPhone annehmen, egal wie der Kurzbefehl sie schickt.
//
// Apple lässt nur Apps auf dem iPhone an Health. Darum schickt das iPhone die Werte an POST /api/health:
//  1. Kurzbefehl „Friday Gesundheit“ (kostenlos, Anleitung 192). Der Kurzbefehl darf rohe Listen schicken
//     (z. B. alle Schritt-Proben des Tages untereinander) – Friday rechnet Summe/Schnitt selbst aus.
//     Das spart die fehleranfälligen „Statistik berechnen“-Schritte.
//  2. App „Health Auto Export“ (REST-API-Automation): schickt { data: { metrics: [...] } } – wird auch verstanden.
// Alles bleibt auf Kevins Mac.

import * as store from "./store.js";

/** Felder: Art bestimmt, wie eine Liste von Proben zusammengefasst wird. */
export const FELDER = {
  schritte: { art: "summe", tausender: true, namen: ["steps", "schritte", "step_count", "stepcount"] },
  aktive_kalorien: { art: "summe", tausender: true, namen: ["activeEnergy", "activeenergy", "aktive_kalorien", "kalorien", "active_energy", "active_energy_burned"] },
  training_min: { art: "summe", namen: ["exerciseMinutes", "training", "training_min", "apple_exercise_time", "exercise_time"] },
  stehstunden: { art: "summe", namen: ["standHours", "stehstunden", "apple_stand_hour", "stand_hours"] },
  distanz_km: { art: "summe", namen: ["distance", "distanz", "distanz_km", "walking_running_distance", "walkingrunningdistance"] },
  stockwerke: { art: "summe", tausender: true, namen: ["flights", "stockwerke", "flights_climbed", "flightsclimbed"] },
  schlaf_stunden: { art: "schlaf", namen: ["sleepHours", "sleep", "schlaf", "schlaf_stunden", "sleep_analysis", "sleepanalysis"] },
  ruhepuls: { art: "schnitt", namen: ["restingHeartRate", "ruhepuls", "resting_heart_rate", "restingheartrate"] },
  herzfrequenz: { art: "schnitt", namen: ["heartRate", "herzfrequenz", "puls", "heart_rate", "heartrate"] },
  hrv: { art: "schnitt", namen: ["hrv", "heartRateVariability", "heart_rate_variability", "herzfrequenzvariabilitaet"] },
  sauerstoff: { art: "schnitt", namen: ["oxygen", "bloodOxygen", "sauerstoff", "blutsauerstoff", "blood_oxygen_saturation", "oxygen_saturation"] },
  gewicht: { art: "letzter", namen: ["weight", "gewicht", "body_mass", "bodymass", "weight_body_mass"] },
};

const NAME_ZU_FELD = new Map();
for (const [feld, d] of Object.entries(FELDER)) for (const n of d.namen) NAME_ZU_FELD.set(n.toLowerCase().replace(/[\s-]/g, "_"), feld);
export const feldFuer = (name) => NAME_ZU_FELD.get(String(name || "").toLowerCase().replace(/[\s-]/g, "_")) || null;

/** Eine Zahl aus einem Stück Text: „7,5“, „1.234,5“, „8.432“ (Tausender nur bei Zählwerten). */
function zahlAusTeil(teil, tausender) {
  let s = String(teil).trim();
  if (!s) return NaN;
  if (/^\d{1,3}(\.\d{3})+$/.test(s)) return tausender ? Number(s.replace(/\./g, "")) : Number(s);
  if (/^\d{1,3}(\.\d{3})+,\d+$/.test(s)) return Number(s.replace(/\./g, "").replace(",", "."));
  if (/^\d+,\d+$/.test(s)) return Number(s.replace(",", "."));
  s = s.replace(/,(?=\d{3}\b)/g, "");
  return Number(s);
}

/** Alle Zahlen aus einem Wert (Zahl, Text mit Zeilen, Liste). Einheiten merken wir uns für km/m und min/s. */
export function zahlenAus(wert, tausender = false) {
  if (wert == null || wert === "") return { zahlen: [], einheit: "" };
  if (typeof wert === "number") return { zahlen: Number.isFinite(wert) ? [wert] : [], einheit: "" };
  if (Array.isArray(wert)) {
    const alle = wert.map((w) => zahlenAus(w, tausender));
    return { zahlen: alle.flatMap((a) => a.zahlen), einheit: alle.find((a) => a.einheit)?.einheit || "" };
  }
  if (typeof wert === "object") return zahlenAus(wert.qty ?? wert.value ?? wert.wert ?? wert.Avg ?? wert.avg, tausender);
  const text = String(wert).slice(0, 20000);
  const zahlen = [];
  for (const m of text.matchAll(/-?\d[\d.,]*/g)) {
    const n = zahlAusTeil(m[0].replace(/[.,]$/, ""), tausender);
    if (Number.isFinite(n)) zahlen.push(n);
  }
  const e = text.match(/\d\s*(km|kcal|kj|min|std|stunden|h|sek|s|m|%|bpm|ms|kg|lb)\b/i);
  return { zahlen, einheit: e ? e[1].toLowerCase() : "" };
}

const rund = (n, st = 1) => Math.round(n * 10 ** st) / 10 ** st;

/** Liste von Proben → ein Tageswert, mit Einheiten-Korrektur. */
export function zusammenfassen(feld, wert) {
  const d = FELDER[feld];
  if (!d) return undefined;
  const { zahlen, einheit } = zahlenAus(wert, d.tausender);
  const z = zahlen.filter((n) => Number.isFinite(n) && n >= 0);
  if (!z.length) return undefined;
  const summe = z.reduce((a, b) => a + b, 0);
  let n;
  if (d.art === "summe" || d.art === "schlaf") n = summe;
  else if (d.art === "letzter") n = z.at(-1);
  else n = summe / z.length;

  if (feld === "schlaf_stunden") {
    // Kurzbefehle geben die „Dauer“ je nach Einstellung in Sekunden, Minuten oder Stunden.
    if (/^(s|sek)$/.test(einheit) || n > 24 * 60) n /= 3600;
    else if (einheit === "min" || n > 24) n /= 60;
    if (n > 24) return undefined;
  }
  if (feld === "distanz_km" && (einheit === "m" || n > 300)) n /= 1000;
  if (feld === "sauerstoff" && n <= 1) n *= 100;
  if (feld === "aktive_kalorien" && einheit === "kj") n /= 4.184;
  if (feld === "gewicht" && einheit === "lb") n *= 0.4536;
  if (feld === "training_min" && /^(s|sek)$/.test(einheit)) n /= 60;
  if (feld === "training_min" && /^(h|std|stunden)$/.test(einheit)) n *= 60;
  // Unsinn abfangen (z. B. Datum statt Wert erwischt)
  const GRENZEN = { schritte: 200000, aktive_kalorien: 20000, training_min: 1440, stehstunden: 24, distanz_km: 400, stockwerke: 2000, ruhepuls: 250, herzfrequenz: 250, hrv: 400, sauerstoff: 100, gewicht: 400 };
  if (GRENZEN[feld] != null && n > GRENZEN[feld]) return undefined;
  return rund(n, feld === "schritte" || feld === "stockwerke" ? 0 : 1);
}

/** Kurzbefehl-Körper → { feld: zahl }. Unbekannte Felder werden ignoriert. */
export function werteAusKurzbefehl(body = {}) {
  const werte = {};
  for (const [name, wert] of Object.entries(body || {})) {
    const feld = feldFuer(name);
    if (!feld) continue;
    const n = zusammenfassen(feld, wert);
    if (n !== undefined) werte[feld] = n;
  }
  return werte;
}

const tagVon = (datum) => {
  const m = String(datum || "").match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : null;
};

/** „Health Auto Export“: { data: { metrics: [{ name, units, data: [{ date, qty | Avg | totalSleep … }] }] } } → { tag: werte } */
export function werteAusAutoExport(body = {}) {
  const metrics = body?.data?.metrics;
  if (!Array.isArray(metrics)) return null;
  const tage = {};
  for (const m of metrics.slice(0, 100)) {
    const feld = feldFuer(m?.name);
    if (!feld || !Array.isArray(m.data)) continue;
    const einheit = String(m.units || "").toLowerCase();
    const proTag = {};
    for (const p of m.data.slice(0, 50000)) {
      const tag = tagVon(p?.date || p?.sleepEnd || p?.endDate);
      if (!tag) continue;
      let w;
      if (feld === "schlaf_stunden") w = Number(p.totalSleep ?? p.asleep ?? p.qty);
      else if (feld === "herzfrequenz") w = Number(p.Avg ?? p.avg ?? p.qty);
      else w = Number(p.qty ?? p.value);
      if (!Number.isFinite(w)) continue;
      (proTag[tag] ||= []).push(w);
    }
    for (const [tag, liste] of Object.entries(proTag)) {
      const text = liste.join("\n") + (einheit ? ` ${einheit === "kj" ? "kJ" : einheit}` : "");
      const n = zusammenfassen(feld, feld === "schlaf_stunden" ? `${liste.reduce((a, b) => a + b, 0)} ${einheit === "min" ? "min" : "h"}` : text);
      if (n !== undefined) (tage[tag] ||= {})[feld] = n;
    }
  }
  return tage;
}

/**
 * Alles, was an POST /api/health kommt → [{ tag, werte }] (tag null = heute).
 * Ein Kurzbefehl darf auch { tag: "2027-01-01", … } schicken (z. B. gestern nachholen).
 */
export function empfangAuswerten(body = {}) {
  const auto = werteAusAutoExport(body);
  if (auto) return { quelle: "Health Auto Export", tage: Object.entries(auto).map(([tag, werte]) => ({ tag, werte })) };
  const tag = tagVon(body?.tag || body?.date || body?.datum);
  return { quelle: "Kurzbefehl", tage: [{ tag, werte: werteAusKurzbefehl(body) }] };
}

/** Empfangs-Stand fürs Dashboard („Daten angekommen vor 2 Min.“). */
export function empfangMerken({ quelle, felder, tage }) {
  const alt = store.load("gesundheit-empfang", {}) || {};
  const neu = { zuletzt: new Date().toISOString(), quelle, felder, tage, anzahl: (alt.anzahl || 0) + 1, erster: alt.erster || new Date().toISOString() };
  store.save("gesundheit-empfang", neu);
  return neu;
}
export const empfangStand = () => store.load("gesundheit-empfang", null);
