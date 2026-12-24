// F.R.Ai.D.A.Y Anlagen-Planer: ein Ablauf für alles, was Friday an echter Stelle plant und durchrechnet
// (Muster: Windpark-Planer). Jeder Planer liefert Schritte mit Ansage-Satz, Karte (Zahlen + Rechenweg + Belastungstest)
// und Ansicht; dashboard/anlagenplaner.js zeigt sie passend zur Stimme.
//   Solarpark       – „bau mir in Brandenburg einen Solarpark“, „plane einen 100-MW-Solarpark in Deutschland“
//   Ladepark        – „bau mir in Berlin Ladestationen für E-Autos“, „plane hier einen Schnellladepark“
//   Batteriespeicher – „bau mir einen Batteriespeicher bei Magdeburg“
// Neue Planer: Datei in planer/ mit erkenne(text) + planen({ ort, … }) → plan mit schritte[], hier in PLANER eintragen.
import { ortAusSatz, ansageAus, merkePlan, holePlan, norm } from "./planer/kern.js";
import * as solarpark from "./planer/solarpark.js";
import * as ladepark from "./planer/ladepark.js";
import * as speicher from "./planer/speicher.js";
import { ortFinden } from "./welt3d.js";
import { heimOrt } from "./routen.js";
import { letzterTipp } from "./steckbrief.js";

export const PLANER = [
  { id: "solarpark", name: "Solarpark", modul: solarpark, ersatz: { name: "Deutschland", lat: 51.2, lon: 10.4 } },
  { id: "ladepark", name: "Ladepark für E-Autos", modul: ladepark, ersatz: { name: "Berlin", lat: 52.52, lon: 13.405 }, ortNoetig: true },
  { id: "speicher", name: "Batteriespeicher", modul: speicher, ersatz: { name: "Magdeburg", lat: 52.13, lon: 11.62 }, ortNoetig: true },
];

export function erkenne(text) {
  for (const p of PLANER) { const e = p.modul.erkenne(text); if (e) return { planer: p, ...e }; }
  return null;
}

const R_HILFE = /^(?:friday )?(?:was|welche (?:anlagen|maschinen|kraftwerke)) (?:kannst du|kann friday) (?:alles )?(?:planen|bauen|berechnen)$/;

/** Plan rechnen (auch für Tests ohne Netz). */
export async function planen(planerId, text, { karte = null } = {}) {
  const p = PLANER.find((x) => x.id === planerId);
  if (!p) throw new Error("Unbekannter Planer");
  const e = p.modul.erkenne(text) || {};
  let heim = null; try { heim = await heimOrt(); } catch { /* kein Zuhause hinterlegt */ }
  // Ladepark und Speicher brauchen einen Ort; „in Deutschland“ nimmt dort Kevins Gegend oder den Ersatz
  const tipp = letzterTipp();
  let ort = await ortAusSatz(text, { karte, tipp, heim: p.id === "solarpark" ? null : heim, finden: ortFinden, ersatz: p.ersatz });
  if (ort.deutschland && p.ortNoetig) ort = heim && Number.isFinite(+heim.lat) ? { name: heim.name || "bei dir", lat: +heim.lat, lon: +heim.lon, quelle: "heim" } : { ...p.ersatz, quelle: "ersatz" };
  const plan = await p.modul.planen({ ort, ...e });
  const a = ansageAus(plan.schritte);
  plan.schritte = a.schritte;
  plan.ansage = a.text;
  merkePlan(plan);
  return plan;
}

/** Schnellbefehl ohne Claude. */
export async function quickCommand(text, { karte = null } = {}) {
  const t = norm(text);
  if (R_HILFE.test(t)) return { answer: `Ich plane mit echten Daten: ${PLANER.map((p) => p.name).join(", ")} und den Windpark. Sag zum Beispiel: Friday, bau mir in Brandenburg einen Solarpark.`, actions: [] };
  const e = erkenne(text);
  if (!e) return null;
  try {
    const plan = await planen(e.planer.id, text, { karte });
    return { answer: plan.ansage, actions: ["weltgeschehen", `anlage:${plan.id}`] };
  } catch (err) {
    return { answer: `Den ${e.planer.name} kann ich gerade nicht planen: ${err.message}`, actions: [] };
  }
}

export function anlagenRouten(app) {
  app.get("/api/anlagenplaner/:id", (req, res) => {
    const p = holePlan(req.params.id);
    if (!p) return res.status(404).json({ error: "Plan nicht gefunden." });
    res.json(p);
  });
}
