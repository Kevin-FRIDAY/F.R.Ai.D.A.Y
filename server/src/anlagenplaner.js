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
import { landRaster } from "./planer/landraster.js";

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

// ---------------------------------------------------------------- Solar-Suchlauf (v15.8.0)
// Kevin: „das gleiche wie beim Windpark auch mit Solarpanelen“ – „Friday, lass uns einen Solarpark bauen“ →
// „Okay Boss …, ich schaue mal, wo noch was frei ist“: Globus fliegt in mehrere sonnige Gegenden, je Gegend werden
// 10.000 Felder à 1 ha aus OpenStreetMap + Gelände geprüft und das echte Sonnenjahr gerechnet, dann Vergleich nach
// Strompreis und Planung in der günstigsten Gegend (Ablauf des Solarpark-Planers).
export const SOLAR_GEBIETE = [
  { id: "lausitz", name: "Lausitz", wo: "in der Lausitz in Brandenburg", staat: "Deutschland", landId: "276", lat: 51.75, lon: 14.0 },
  { id: "altmark", name: "Altmark", wo: "in der Altmark in Sachsen-Anhalt", staat: "Deutschland", landId: "276", lat: 52.6, lon: 11.6, nurDeutschland: true },
  { id: "niederbayern", name: "Niederbayern", wo: "in Niederbayern", staat: "Deutschland", landId: "276", lat: 48.85, lon: 12.6 },
  { id: "andalusien", name: "Andalusien", wo: "in Andalusien in Spanien", staat: "Spanien", landId: "724", lat: 37.45, lon: -5.55 },
  { id: "kalifornien", name: "Kalifornien", wo: "in Kalifornien in den USA", staat: "USA", landId: "840", lat: 34.75, lon: -118.35 },
];
export function solarGebieteAusSatz(text) {
  const t = norm(text), ids = [];
  if (/\b(lausitz|brandenburg)\b/.test(t)) ids.push("lausitz");
  if (/\b(altmark|sachsen anhalt)\b/.test(t)) ids.push("altmark");
  if (/\b(bayern|niederbayern)\b/.test(t)) ids.push("niederbayern");
  if (/\b(spanien|andalusien)\b/.test(t)) ids.push("andalusien");
  if (/\b(usa|amerika|vereinigten staaten|kalifornien)\b/.test(t)) ids.push("kalifornien");
  if (ids.length) return ids;
  if (/\bdeutschland\b/.test(t)) return ["lausitz", "altmark", "niederbayern"];
  return SOLAR_GEBIETE.filter((g) => !g.nurDeutschland).map((g) => g.id);
}
// Suchgebiet je Gegend: 30 × 30 km in Feldern à 300 m (9 ha); geplant wird danach im 10-km-Raster (1 ha) um die Mitte
const SUCH = { halbM: 15000, zelle: 300, k: 2 };
const gebietInfo = (G, halbM = SUCH.halbM) => {
  const dLa = halbM / 110574, dLo = halbM / (111320 * Math.cos(G.lat * Math.PI / 180)), z = SUCH.k * SUCH.zelle;
  return { id: G.id, name: G.name, wo: G.wo, staat: G.staat, landId: G.landId, typ: "land", art: "solar", mitte: [G.lat, G.lon], zoom: 40,
    raster: { la0: G.lat - dLa, la1: G.lat + dLa, lo0: G.lon - dLo, lo1: G.lon + dLo, dLat: (2 * dLa) / ((2 * halbM) / z), dLon: (2 * dLo) / ((2 * halbM) / z) } };
};
const GRUND = { 0: "parks", 1: "frei", 2: "wohn", 3: "wald", 4: "wasser", 5: "schutz", 6: "parks", 7: "hang" };

/** Eine Gegend prüfen: Felder, Sonne, Strompreis (ohne Netzanschluss) – für den Vergleich. */
export async function pruefeSolarGebiet(G, mwp = 50) {
  const info = gebietInfo(G);
  const [sj, R] = await Promise.all([solarpark.sonnenjahr(G.lat, G.lon), landRaster(G.lat, G.lon, { halbM: SUCH.halbM, zelle: SUCH.zelle })]);
  const ghi = sj.stunden.reduce((q, x) => q + x.ghi, 0) / 1000;
  const aus = solarpark.auslegen(sj, G.lat, G.lon), b = aus.best;
  const { n, klasse, abstWohn, neigung, richtung } = R;
  const zaehl = { felder: n * n, frei: 0, wohn: 0, wald: 0, wasser: 0, schutz: 0, hang: 0, parks: 0 };
  const grund = new Array(n * n);
  for (let i = 0; i < n * n; i++) {
    let g = GRUND[klasse[i]] || "parks";
    if (g === "frei" && abstWohn[i] < 150) g = "wohn";
    else if (g === "frei" && neigung[i] * Math.cos((richtung[i] - 180) * Math.PI / 180) < -5) g = "hang";
    grund[i] = g; zaehl[g]++;
  }
  // Für den Globus: 600-m-Felder (je 2 × 2 Rasterfelder), Mehrheit darin
  const zellen = [], k = SUCH.k, haJeFeld = (SUCH.zelle * SUCH.zelle) / 1e4;
  for (let cy = 0; cy < n / k; cy++) for (let cx = 0; cx < n / k; cx++) {
    const c = {};
    for (let y = 0; y < k; y++) for (let x = 0; x < k; x++) { const g = grund[(cy * k + y) * n + cx * k + x]; c[g] = (c[g] || 0) + 1; }
    const g = (c.frei || 0) >= Math.ceil((k * k) / 2) ? "frei" : Object.entries(c).filter(([a]) => a !== "frei").sort((a, z) => z[1] - a[1])[0]?.[0] || "frei";
    const [mx, my] = R.zellMitte((cy * k) * n + cx * k), h = ((k - 1) * SUCH.zelle) / 2;
    const [lat, lon] = R.L.zurueck([mx + h, my - h]);
    zellen.push([Number(lat.toFixed(4)), Number(lon.toFixed(4)), g]);
  }
  const brauche = Math.ceil(mwp * b.haJeMWp);
  const solar = R.kraftwerke.filter((x) => x.quelle === "solar");
  const L = info.raster, umriss = [[L.la0, L.lo0], [L.la0, L.lo1], [L.la1, L.lo1], [L.la1, L.lo0]];
  const ha = { felder: zaehl.felder * haJeFeld }; for (const key of Object.keys(zaehl)) ha[key] = zaehl[key] * haJeFeld;
  return { region: info, frei: ha.frei >= brauche, zaehl: ha, zellen, raster: info.raster, ghi, ct: b.ct, kwhKwp: b.kwhKwp, brauche, bestand: solar.length, osm: R.osm, poly: umriss, sonneQuelle: sj.quelle };
}

function solarSatz(e) {
  const z = e.zaehl, W = `${e.region.wo[0].toUpperCase()}${e.region.wo.slice(1)}`;
  const steht = e.bestand ? `stehen schon ${de(e.bestand)} Solarparks` : "steht noch kaum ein Solarpark";
  const sonne = `Die Sonne bringt ${de(e.ghi)} Kilowattstunden pro Quadratmeter im Jahr.`;
  if (!e.frei) return `${W} ${steht}. ${sonne} Von ${de(z.felder)} Hektar ist aber nicht genug am Stück frei.`;
  return `${W} ${steht}. ${sonne} Von ${de(z.felder)} Hektar sind ${de(z.frei)} frei, nur der Park selbst käme dort auf etwa ${de(e.ct, 1)} Cent pro Kilowattstunde.`;
}

const suchlaeufe = new Map();
export function holeSolarSuche(id) {
  const j = suchlaeufe.get(String(id));
  return j ? { id: j.id, status: j.status, meldungen: j.meldungen, plan: j.planId, fehler: j.fehler, gebiete: j.gebiete } : null;
}
/** Startet den Solar-Suchlauf und kommt sofort zurück (Meldungen über GET /api/anlagenplaner/suche/:id). */
export function starteSolarSuche(text, { mwp = null } = {}) {
  const ids = solarGebieteAusSatz(text), gebiete = ids.map((i) => SOLAR_GEBIETE.find((g) => g.id === i));
  const wunsch = mwp || 50;
  const id = Math.random().toString(36).slice(2, 10);
  const job = { id, status: "sucht", meldungen: [], planId: null, fehler: null, gebiete: gebiete.map((g) => gebietInfo(g)) };
  suchlaeufe.set(id, job);
  if (suchlaeufe.size > 6) suchlaeufe.delete(suchlaeufe.keys().next().value);
  const melde = (art, text, daten = null) => job.meldungen.push({ nr: job.meldungen.length + 1, art, text, ...(daten ? { daten } : {}) });
  (async () => {
    const erg = [];
    for (const G of gebiete) {
      melde("gebiet_start", "", { region: gebietInfo(G) });
      let e;
      try { e = await pruefeSolarGebiet(G, wunsch); } catch (err) { e = { region: gebietInfo(G), frei: false, fehler: String(err?.message || err), zaehl: { felder: 0 }, zellen: [] }; }
      erg.push(e);
      melde("gebiet", e.fehler ? `${G.wo[0].toUpperCase()}${G.wo.slice(1)} komme ich gerade nicht an die Daten.` : solarSatz(e), {
        region: e.region, frei: e.frei, poly: e.poly || null, ct: e.ct ?? null, zaehl: e.zaehl, zellen: e.zellen, raster: e.raster || null, sonne: e.ghi ?? null, bestand: e.bestand ?? 0,
      });
    }
    const frei = erg.filter((e) => e.frei).sort((a, b) => a.ct - b.ct);
    if (!frei.length) { job.status = "fertig"; job.fehler = "nichts frei"; melde("vergleich", "Leider ist in keiner der Gegenden genug Platz am Stück frei, Boss."); return; }
    const best = frei[0], nennen = frei.map((e) => `${e.region.wo} für ${de(e.ct, 1)} Cent`);
    melde("vergleich", frei.length === 1 ? `Frei ist nur noch etwas ${best.region.wo}. Da baue ich.`
      : `Noch frei wäre etwas ${nennen.slice(0, -1).join(", ")} oder ${nennen[nennen.length - 1]}. Am günstigsten ist es ${best.region.wo}, da baue ich.`,
    { gewaehlt: best.region.id, regionen: frei.map((e) => ({ region: e.region, ct: e.ct, poly: e.poly })) });
    try {
      const G = SOLAR_GEBIETE.find((g) => g.id === best.region.id);
      const plan = await solarpark.planen({ ort: { name: G.name, lat: G.lat, lon: G.lon, quelle: "suche" }, mwp: wunsch });
      // v16.6.0 (Kevin: „Kosten und Energie werden doppelt gesagt“): Bestand und Sonne hat Friday im Suchlauf
      // schon je Gegend erzählt – im Plan nur noch kurz überleiten, statt alles zu wiederholen.
      for (const st of plan.schritte) {
        if (st.art === "bestand") st.satz = `Jetzt plane ich den Park ${best.region.wo}.`;
        else if (st.art === "sonne") st.satz = "Dafür nehme ich das echte Wetterjahr von dort.";
      }
      plan.suchlauf = { gewaehlt: best.region, regionen: frei.map((e) => ({ name: e.region.name, ct: e.ct, ghi: e.ghi })) };
      const a = ansageAus(plan.schritte);
      plan.schritte = a.schritte; plan.ansage = a.text;
      merkePlan(plan);
      job.planId = plan.id;
      melde("plan", a.text, { plan: plan.id, art: "solar" });
      job.status = "fertig";
    } catch (err) {
      job.status = "fertig"; job.fehler = String(err?.message || err);
      melde("vergleich", `Beim Planen ${best.region.wo} hakt es gerade (${job.fehler}).`);
    }
  })().catch((err) => { job.status = "fertig"; job.fehler = String(err?.message || err); });
  return job;
}
const de = (n, d = 0) => Number(n).toLocaleString("de-DE", { minimumFractionDigits: d, maximumFractionDigits: d });

/** Schnellbefehl ohne Claude. */
export async function quickCommand(text, { karte = null } = {}) {
  const t = norm(text);
  if (R_HILFE.test(t)) return { answer: `Ich plane mit echten Daten: ${PLANER.map((p) => p.name).join(", ")} und den Windpark. Sag zum Beispiel: Friday, bau mir in Brandenburg einen Solarpark.`, actions: [] };
  const e = erkenne(text);
  if (!e) return null;
  // v15.8.0: Solarpark ohne genauen Ort (oder in einer der Such-Gegenden) → erst schauen, wo noch was frei ist
  if (e.planer.id === "solarpark" && !karte && !/\b(hier|da|dort|bei mir|in der n(ä|ae)he)\b/.test(t)) {
    let ort = null, genannt = false;
    try { ort = await ortAusSatz(text, { karte: null, tipp: null, heim: null, finden: async () => null, ersatz: e.planer.ersatz }); } catch (err) { genannt = !!err?.ortFehlt; }
    const gegendGenannt = /\b(lausitz|brandenburg|altmark|sachsen anhalt|bayern|niederbayern|spanien|andalusien|usa|amerika|kalifornien)\b/.test(t);
    if (gegendGenannt || (!genannt && (!ort || ort.deutschland || ort.quelle === "ersatz"))) {
      const job = starteSolarSuche(text, { mwp: e.mwp });
      const eins = job.gebiete.length === 1 ? ` ${job.gebiete[0].wo[0].toUpperCase()}${job.gebiete[0].wo.slice(1)} schaue ich mal, wo noch was frei ist.` : " Ich schaue mal, wo noch was frei ist.";
      return { answer: `Okay Boss, klingt gut, lass mich mal machen.${eins}`, actions: ["weltgeschehen", `anlage-suche:${job.id}`] };
    }
  }
  try {
    const plan = await planen(e.planer.id, text, { karte });
    return { answer: plan.ansage, actions: ["weltgeschehen", `anlage:${plan.id}`] };
  } catch (err) {
    return { answer: `Den ${e.planer.name} kann ich gerade nicht planen: ${err.message}`, actions: [] };
  }
}

export function anlagenRouten(app) {
  app.get("/api/anlagenplaner/suche/:id", (req, res) => {
    const j = holeSolarSuche(req.params.id);
    if (!j) return res.status(404).json({ error: "Suchlauf nicht gefunden." });
    res.json(j);
  });
  app.get("/api/anlagenplaner/:id", (req, res) => {
    const p = holePlan(req.params.id);
    if (!p) return res.status(404).json({ error: "Plan nicht gefunden." });
    res.json(p);
  });
}
