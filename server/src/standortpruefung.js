// Standort-Prüfung (v16.0.0) – Kevins Wunsch: „Friday, bau eine Brücke im Wasser“ → „Boss, an der Stelle kann ich
// nicht bauen, weil da eine seltene Fischart lebt / weil der Boden zu weich ist. Ich gehe 100 Meter weiter nach
// Norden, da ist es besser.“
// Vor jedem Geo-Bau (Brücke, Seilbahn, Hochhaus) prüft Friday mit den Welt-Ämter-Daten:
//   • seltene Arten  – GBIF-Funde mit Rote-Liste-Status (vom Aussterben bedroht / stark gefährdet / gefährdet)
//   • Boden          – ISRIC SoilGrids an den Fundamenten (Torf/organisch, sehr locker, weicher Ton = zu weich)
//   • Schutzgebiet   – OpenStreetMap: liegt die Stelle in Nationalpark/Naturschutzgebiet?
// Ist die Stelle schlecht, schiebt Friday den Bau 100/200/300 m weiter (bei zwei Punkten entlang des Ufers,
// also quer zur Brückenachse) und nimmt die erste gute Stelle. Fällt ein Dienst aus, blockiert er nicht.
// Ehrlich: Das ist eine Vorprüfung aus offenen Daten, kein Gutachten und keine Genehmigung.
import { holen } from "./wunsch-hilfe.js";
import { overpass } from "./oeffentlich/aemter.js";

const ROTE_LISTE = { CR: "vom Aussterben bedroht", EN: "stark gefährdet", VU: "gefährdet" };
const GRUPPE = (f) => (f.class === "Actinopterygii" || f.class === "Elasmobranchii" || f.class === "Petromyzonti" ? "Fischart"
  : f.class === "Aves" ? "Vogelart" : f.class === "Mammalia" ? "Säugetierart" : f.class === "Amphibia" ? "Amphibienart"
    : f.class === "Reptilia" ? "Reptilienart" : f.class === "Insecta" ? "Insektenart" : f.class === "Bivalvia" || f.class === "Gastropoda" ? "Muschel- oder Schneckenart"
      : f.kingdom === "Plantae" ? "Pflanzenart" : f.kingdom === "Fungi" ? "Pilzart" : "Tierart");
export const SCHRITTE = [100, 200, 300];
const ARTEN_ABSTAND = 80; // m: so nah an der Bauachse ist ein Fund ein Grund zum Ausweichen
const GESAMT_MS = 25000;

// ---------- Geometrie (lokal in Metern) ----------
const M_PRO_GRAD = 111320;
export function verschiebe(p, ostM, nordM) {
  return { ...p, lat: p.lat + nordM / M_PRO_GRAD, lon: p.lon + ostM / (M_PRO_GRAD * Math.cos((p.lat * Math.PI) / 180)) };
}
function lokal(p, bezug) {
  return { x: (p.lon - bezug.lon) * M_PRO_GRAD * Math.cos((bezug.lat * Math.PI) / 180), y: (p.lat - bezug.lat) * M_PRO_GRAD };
}
/** Abstand eines Punkts zur Strecke A–B (oder zum Punkt A) in Metern. */
export function abstandZurAchse(p, punkte) {
  const a = lokal(punkte[0], punkte[0]), q = lokal(p, punkte[0]);
  if (punkte.length < 2) return Math.hypot(q.x - a.x, q.y - a.y);
  const b = lokal(punkte[1], punkte[0]);
  const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / l2));
  return Math.hypot(q.x - (a.x + t * dx), q.y - (a.y + t * dy));
}
const RICHTUNG = ["Norden", "Nordosten", "Osten", "Südosten", "Süden", "Südwesten", "Westen", "Nordwesten"];
export const richtungWort = (ost, nord) => RICHTUNG[Math.round((((Math.atan2(ost, nord) * 180) / Math.PI + 360) % 360) / 45) % 8];

/** Kandidaten: erst die Stelle selbst, dann 100/200/300 m zu beiden Seiten (bei 2 Punkten quer zur Achse = am Ufer entlang). */
export function kandidaten(punkte) {
  const liste = [{ meter: 0, ost: 0, nord: 0, punkte }];
  let richtungen;
  if (punkte.length >= 2) {
    const b = lokal(punkte[1], punkte[0]);
    const l = Math.hypot(b.x, b.y) || 1;
    const q = { x: -b.y / l, y: b.x / l }; // quer zur Achse
    richtungen = [q, { x: -q.x, y: -q.y }];
    if (q.y < 0) richtungen.reverse(); // „nach oben“ (Norden) zuerst
  } else {
    richtungen = [{ x: 0, y: 1 }, { x: 0, y: -1 }, { x: 1, y: 0 }, { x: -1, y: 0 }];
  }
  for (const m of SCHRITTE) for (const r of richtungen) liste.push({ meter: m, ost: r.x * m, nord: r.y * m, punkte: punkte.map((p) => verschiebe(p, r.x * m, r.y * m)) });
  return liste;
}

// ---------- Daten ----------
async function selteneArten(mitte, radiusM) {
  const jahr = new Date().getFullYear();
  const url = `https://api.gbif.org/v1/occurrence/search?geoDistance=${mitte.lat},${mitte.lon},${Math.round(radiusM)}m&iucnRedListCategory=CR&iucnRedListCategory=EN&iucnRedListCategory=VU&hasCoordinate=true&hasGeospatialIssue=false&year=1995,${jahr}&limit=300`;
  const d = await holen(url, { timeout: 15000 });
  return (d.results || []).filter((f) => Number.isFinite(f.decimalLatitude) && Number.isFinite(f.decimalLongitude) && ROTE_LISTE[f.iucnRedListCategory])
    .map((f) => ({ lat: f.decimalLatitude, lon: f.decimalLongitude, name: f.vernacularName ? `${f.vernacularName} (${f.species || f.scientificName})` : (f.species || f.scientificName || "unbekannt"), gruppe: GRUPPE(f), stufe: f.iucnRedListCategory, jahr: f.year }));
}

/** Boden an einem Punkt (15–30 cm, da sitzen Fundament-Sohlen und Pfahlköpfe). → { weich, text } oder null */
export function bodenBewerten(werte) {
  const { dichte, kohlenstoff, ton } = werte; // g/cm³, g/kg, %
  if (![dichte, kohlenstoff, ton].some(Number.isFinite)) return null;
  if (kohlenstoff >= 80) return { weich: true, text: "der Boden dort ist Torf oder Schlamm, viel zu weich für Fundamente" };
  if (Number.isFinite(dichte) && dichte < 1.0) return { weich: true, text: "der Boden dort ist zu locker und weich" };
  if (ton >= 45 && Number.isFinite(dichte) && dichte < 1.25) return { weich: true, text: "der Boden dort ist weicher, nasser Ton – der gibt unter Last nach" };
  return { weich: false, text: ton >= 35 ? "fester Ton-Lehm" : "tragfähiger Boden" };
}
function bodenLeser() {
  const cache = new Map();
  let aufrufe = 0;
  return async (p) => {
    const k = `${Math.floor(p.lat / 0.0025)},${Math.floor(p.lon / 0.0025)}`; // SoilGrids-Raster ist 250 m grob → gleiche Zelle, gleiche Antwort
    if (cache.has(k)) return cache.get(k);
    if (aufrufe >= 6) return null; // SoilGrids erlaubt nur wenige Abfragen pro Minute
    aufrufe++;
    const wert = await holen(`https://rest.isric.org/soilgrids/v2.0/properties/query?lon=${p.lon}&lat=${p.lat}&property=bdod&property=soc&property=clay&depth=15-30cm&value=mean`, { timeout: 15000 })
      .then((d) => {
        const w = (name) => { const l = (d.properties?.layers || []).find((x) => x.name === name); const v = l?.depths?.[0]?.values?.mean; return v == null ? NaN : Number(v) / (Number(l.unit_measure?.d_factor) || 1); };
        return bodenBewerten({ dichte: w("bdod"), kohlenstoff: w("soc"), ton: w("clay") });
      }).catch(() => null);
    cache.set(k, wert);
    return wert;
  };
}

const STRENG = /^(?:1a?|1b|2|4)$/; // IUCN-Klassen: Wildnis, Nationalpark, Naturschutzgebiet/Biotop
async function schutzgebietAn(p) {
  const d = await overpass(`[out:json][timeout:20];is_in(${p.lat},${p.lon})->.a;(area.a["boundary"="national_park"];area.a["leisure"="nature_reserve"];area.a["boundary"="protected_area"];);out tags 20;`, 25000);
  const g = (d.elements || []).map((e) => e.tags || {}).find((t) => t.boundary === "national_park" || t.leisure === "nature_reserve" || STRENG.test(String(t.protect_class || "")));
  return g ? { name: g.name || "", art: g.protection_title || (g.boundary === "national_park" ? "Nationalpark" : "Naturschutzgebiet") } : null;
}

// ---------- Prüfung ----------
/**
 * @param {{ punkte: {lat,lon}[], art?: string }} p – 1 Punkt (Hochhaus, Brücke an einer Stelle) oder 2 (Brücke A–B)
 * @returns {{ ok, verschoben, gruende, ansage, kurz, pruefung, punkte }}
 */
export async function pruefeStandort({ punkte, art = "bruecke" } = {}) {
  const pts = (punkte || []).filter((p) => Number.isFinite(+p?.lat) && Number.isFinite(+p?.lon)).slice(0, 2).map((p) => ({ ...p, lat: +p.lat, lon: +p.lon }));
  if (!pts.length) return null;
  const arbeit = (async () => {
    const mitte = pts.length > 1 ? { lat: (pts[0].lat + pts[1].lat) / 2, lon: (pts[0].lon + pts[1].lon) / 2 } : pts[0];
    const laenge = pts.length > 1 ? abstandZurAchse(pts[1], [pts[0]]) : 0;
    const quellen = ["GBIF (Rote-Liste-Funde)", "ISRIC SoilGrids", "OpenStreetMap"];
    const arten = await selteneArten(mitte, laenge / 2 + Math.max(...SCHRITTE) + ARTEN_ABSTAND + 50).catch(() => null);
    const boden = bodenLeser();
    const schutzCache = new Map();
    const schutz = async (c) => {
      if (!schutzCache.has(c.meter)) schutzCache.set(c.meter, schutzgebietAn(c.punkte.length > 1 ? { lat: (c.punkte[0].lat + c.punkte[1].lat) / 2, lon: (c.punkte[0].lon + c.punkte[1].lon) / 2 } : c.punkte[0]).catch(() => undefined));
      return schutzCache.get(c.meter);
    };
    const bewerte = async (c, mitSchutz, bodenPflicht = false) => {
      const gruende = [];
      const nah = (arten || []).filter((f) => abstandZurAchse(f, c.punkte) <= ARTEN_ABSTAND);
      if (nah.length) {
        const f = [...nah].sort((x, y) => "CRENVU".indexOf(x.stufe) - "CRENVU".indexOf(y.stufe))[0];
        gruende.push({ art: "arten", text: `weil dort eine seltene ${f.gruppe} lebt: ${f.name}, auf der Roten Liste als ${ROTE_LISTE[f.stufe]}`, funde: nah.length });
      }
      // Fundamente: bei einer Brücke an beiden Enden, sonst am Punkt.
      const b = [];
      for (const p of c.punkte) b.push(await boden(p));
      const weich = b.find((x) => x?.weich);
      if (weich) gruende.push({ art: "boden", text: `weil ${weich.text}` });
      else if (bodenPflicht && b.some((x) => !x)) gruende.push({ art: "unbekannt", text: "weil ich den Boden dort nicht prüfen konnte" });
      if (mitSchutz) {
        const s = await schutz(c);
        if (s) gruende.push({ art: "schutz", text: `weil die Stelle im ${s.art}${s.name ? ` „${s.name}“` : ""} liegt` });
      }
      return { ...c, gruende, boden: b };
    };

    const erste = await bewerte(kandidaten(pts)[0], true);
    if (!erste.gruende.length) {
      return { ok: true, verschoben: null, gruende: [], ansage: "", kurz: "Standort geprüft: keine seltenen Arten, Boden trägt, kein Schutzgebiet", punkte: pts, pruefung: zeilen(erste), quellen };
    }
    let gut = null;
    for (const c of kandidaten(pts).slice(1)) {
      const r = await bewerte(c, false, erste.gruende.some((g) => g.art === "boden"));
      if (r.gruende.length) continue;
      const s = await schutz(c); // Schutzgebiet nur für den Favoriten nachprüfen (spart Abfragen)
      if (s) continue;
      gut = r;
      break;
    }
    const warum = erste.gruende.map((g) => g.text).join(" und ");
    if (gut) {
      const richtung = richtungWort(gut.ost, gut.nord);
      return {
        ok: true, gruende: erste.gruende, punkte: gut.punkte,
        verschoben: { meter: gut.meter, richtung, punkte: gut.punkte, vorher: pts },
        ansage: `Boss, an der Stelle kann ich nicht bauen, ${warum}. Ich gehe ${gut.meter} Meter weiter nach ${richtung}, da ist es besser.`,
        kurz: `Standort ${gut.meter} m nach ${richtung} verlegt (${erste.gruende.map((g) => ({ arten: "seltene Art", boden: "Boden zu weich", schutz: "Schutzgebiet", unbekannt: "Boden unbekannt" })[g.art]).join(", ")})`,
        pruefung: [...zeilen(erste, "Ursprüngliche Stelle"), ...zeilen(gut, `Neue Stelle (${gut.meter} m nach ${richtung})`)], quellen,
      };
    }
    return {
      ok: false, verschoben: null, gruende: erste.gruende, punkte: pts,
      ansage: `Boss, Achtung: An der Stelle ist es schwierig, ${warum}. Im Umkreis von ${Math.max(...SCHRITTE)} Metern finde ich keine bessere Stelle. Ich zeige dir den Bau trotzdem, in echt bräuchte man dafür ein Gutachten und eine Sondergenehmigung.`,
      kurz: "Standort schwierig – keine bessere Stelle in 300 m", pruefung: zeilen(erste), quellen,
    };
  })();
  const zeit = new Promise((ok) => setTimeout(() => ok(null), GESAMT_MS).unref?.());
  return Promise.race([arbeit, zeit]).catch(() => null);
}

function zeilen(r, kopf = "Standort") {
  return [
    { label: kopf, wert: r.gruende.length ? r.gruende.map((g) => ({ arten: "seltene Art", boden: "Boden zu weich", schutz: "Schutzgebiet", unbekannt: "Boden unbekannt" })[g.art]).join(", ") : "geeignet" },
    ...r.gruende.map((g) => ({ label: "", wert: g.text.replace(/^weil /, "") })),
  ];
}
