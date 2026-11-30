// Taktische Lage: aus belegten Friday-Daten einen nachvollziehbaren Handlungsplan bilden.
// Rein beratend: führt niemals selbst Aktionen aus und erfindet keine fehlenden Daten.
import { vorausschau } from "./vorausschau.js";
import { lageErkennen } from "./kontext.js";

const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

/** Reine, deterministische Priorisierung für Tests und UI. */
export function priorisiere(punkte = [], lage = {}) {
  const jetzt = Date.now();
  const liste = (Array.isArray(punkte) ? punkte : []).map((p, i) => {
    const wichtig = p.wichtig === true;
    const wann = String(p.wann || "").toLowerCase();
    let dringlichkeit = wann === "heute" ? 30 : wann === "morgen" ? 20 : 10;
    if (wichtig) dringlichkeit += 45;
    if (/termin|frost|regen|serie|speicher|geburtstag/i.test(String(p.text || ""))) dringlichkeit += 5;
    if (lage.modus === "Nacht" && wann === "heute") dringlichkeit -= 15;
    const score = clamp(dringlichkeit, 0, 100);
    const stufe = wichtig && wann === "heute" ? "jetzt" : score >= 45 ? "bald" : "beobachten";
    const grund = [wichtig ? "als wichtig erkannt" : "Hinweis", wann === "heute" ? "betrifft heute" : wann === "morgen" ? "betrifft morgen" : "ohne feste Frist"];
    return {
      id: `hinweis-${i + 1}`,
      titel: String(p.text || "Hinweis").slice(0, 300),
      icon: String(p.icon || "•").slice(0, 8),
      wann: wann || "bald",
      wichtig,
      score,
      stufe,
      begruendung: grund.join(" · "),
      quelle: "Fridays Vorausschau",
      aktion: wichtig ? "Prüfen und bei Bedarf selbst erledigen." : "Bei Gelegenheit prüfen.",
    };
  });
  liste.sort((a, b) => b.score - a.score || a.titel.localeCompare(b.titel, "de"));
  const jetztTun = liste.filter((x) => x.stufe === "jetzt").length;
  return {
    punkte: liste.slice(0, 8),
    anzahl: liste.length,
    jetzt: jetztTun,
    modus: lage.modus || "Unbekannt",
    empfehlung: jetztTun
      ? `${jetztTun} wichtige(r) Punkt(e) sollten geprüft werden.`
      : liste.length
        ? "Keine akute Maßnahme erkannt. Die Hinweise im Blick behalten."
        : "Aus den aktuell verfügbaren Daten ergibt sich kein Handlungsbedarf.",
    zeit: new Date(jetzt).toISOString(),
    automatischAusgefuehrt: false,
  };
}

/** Kombiniert nur vorhandene Vorausschau- und Kontextdaten; keine autonomen Aktionen. */
export async function taktischeLage() {
  const [v, lage] = await Promise.all([
    vorausschau().catch(() => ({ punkte: [] })),
    lageErkennen().catch(() => ({})),
  ]);
  return priorisiere(v?.punkte || [], lage || {});
}

export function taktikRouten(app, asyncRoute) {
  app.get("/api/taktik", asyncRoute(async (_req, res) => res.json(await taktischeLage())));
}
