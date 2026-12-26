// Routen Plus (v14.2.0): Autobahn und Fahrrad besser.
// Auto:  welche Autobahnen (A 10, A 24 …) mit Kilometern und Anteil, Abbiege-Hinweise auf Deutsch auch ohne Google,
//        Staus/Sperrungen/Baustellen der Autobahn GmbH GENAU auf der eigenen Strecke (richtige Fahrtrichtung),
//        Strecke ohne Autobahn / ohne Maut / ohne Fähre (Valhalla) und Vergleich "ohne Autobahn x Minuten länger".
// Rad:   Fahrrad-Typ (Stadtrad, Trekking, Rennrad, Mountainbike, E-Bike), ruhige Wege, flache Strecke,
//        Höhenmeter mit Höhenprofil, steilstes Stück, Wetter unterwegs (Regen, Gegen-/Rückenwind, Glätte).
// Alles kostenlos und ohne Schlüssel:
// - Valhalla von FOSSGIS (valhalla1.openstreetmap.de) – Rad-Routen mit Höhen, Auto ohne Autobahn, deutsche Hinweise
// - Autobahn GmbH des Bundes (verkehr.autobahn.de) – Staus, Sperrungen, Baustellen
// - Open-Meteo (api.open-meteo.com) – Regen, Wind, Temperatur unterwegs
import * as store from "./store.js";
import { U } from "./datum.js";

const UA = "F.R.Ai.D.A.Y-Assistent/14.2 (privater Sprachassistent)";
const VALHALLA = () => String(process.env.VALHALLA_URL || "https://valhalla1.openstreetmap.de/route");
const AUTOBAHN = () => String(process.env.AUTOBAHN_URL || "https://verkehr.autobahn.de/o/autobahn");
const WETTER = () => String(process.env.OPENMETEO_URL || "https://api.open-meteo.com/v1/forecast");

async function hole(url, { ms = 12000, body } = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    const r = await fetch(url, {
      method: body ? "POST" : "GET",
      headers: { "User-Agent": UA, "Accept-Language": "de", ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: ctrl.signal,
    });
    const text = await r.text();
    let j = null;
    try { j = JSON.parse(text); } catch { /* kein JSON */ }
    if (!r.ok) { const e = new Error(j?.error || `HTTP ${r.status}`); e.status = r.status; throw e; }
    return j;
  } finally { clearTimeout(t); }
}

const speicher = new Map();
async function gemerkt(k, ms, fn) {
  const e = speicher.get(k);
  if (e && Date.now() - e.at < ms) return e.wert;
  const wert = await fn();
  speicher.set(k, { at: Date.now(), wert });
  if (speicher.size > 200) speicher.delete(speicher.keys().next().value);
  return wert;
}

// ---------- Geometrie ----------
const R = 6371000, RAD = Math.PI / 180;
function meter(a, b) {
  const x = (b[1] - a[1]) * RAD * Math.cos(((a[0] + b[0]) / 2) * RAD), y = (b[0] - a[0]) * RAD;
  return Math.sqrt(x * x + y * y) * R;
}
/** Kürzester Abstand Punkt → Linie (Meter) und an welcher Stelle der Linie (Index, Bruchteil). */
export function abstandZurLinie(p, linie) {
  let best = { m: Infinity, i: -1 };
  const cos = Math.cos(p[0] * RAD);
  const xy = (q) => [(q[1] - p[1]) * RAD * cos * R, (q[0] - p[0]) * RAD * R];
  for (let i = 0; i < linie.length - 1; i++) {
    const [ax, ay] = xy(linie[i]), [bx, by] = xy(linie[i + 1]);
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0;
    const m = Math.hypot(ax + t * dx, ay + t * dy);
    if (m < best.m) best = { m, i: i + t };
  }
  if (linie.length === 1) best = { m: meter(p, linie[0]), i: 0 };
  return best;
}
/** Himmelsrichtung von a nach b in Grad (0 = Nord, 90 = Ost). */
export function richtung(a, b) {
  const f1 = a.lat * RAD, f2 = b.lat * RAD, dl = (b.lon - a.lon) * RAD;
  const y = Math.sin(dl) * Math.cos(f2), x = Math.cos(f1) * Math.sin(f2) - Math.sin(f1) * Math.cos(f2) * Math.cos(dl);
  return (Math.atan2(y, x) / RAD + 360) % 360;
}
export function decode6(str) {
  const out = [];
  let i = 0, lat = 0, lon = 0;
  while (i < str.length) {
    for (const k of [0, 1]) {
      let shift = 0, result = 0, b;
      do { b = str.charCodeAt(i++) - 63; result |= (b & 0x1f) << shift; shift += 5; } while (b >= 0x20 && i < str.length);
      const d = result & 1 ? ~(result >> 1) : result >> 1;
      if (k === 0) lat += d; else lon += d;
    }
    out.push([lat / 1e6, lon / 1e6]);
  }
  return out;
}
export function duenn(punkte, max = 600) {
  const r = (p) => [+p[0].toFixed(5), +p[1].toFixed(5)];
  if (punkte.length <= max) return punkte.map(r);
  const step = punkte.length / max, out = [];
  for (let i = 0; i < max; i++) out.push(punkte[Math.floor(i * step)]);
  out.push(punkte[punkte.length - 1]);
  return out.map(r);
}

// ---------- Autobahnen auf der Strecke ----------
const istAutobahn = (ref) => /^A\s?\d{1,3}$/i.test(ref);
export const abNorm = (ref) => `A ${String(ref).replace(/\D/g, "")}`;
/** "A 114, A 10 und A 24" */
export function liste(namen) {
  const n = namen.filter(Boolean);
  return n.length <= 1 ? (n[0] || "") : `${n.slice(0, -1).join(", ")} und ${n[n.length - 1]}`;
}

/** Aus OSRM-Schritten: Autobahnen in Fahrreihenfolge mit Kilometern + Anteil an der Strecke. */
export function autobahnenAusOsrm(steps = [], gesamt = 0) {
  const map = new Map();
  for (const s of steps) {
    const refs = String(s.ref || "").split(";").map((x) => x.trim()).filter(istAutobahn).map(abNorm);
    if (!refs.length) continue;
    const ref = refs[0];
    map.set(ref, (map.get(ref) || 0) + (s.distance || 0));
  }
  const autobahnen = [...map].map(([ref, m]) => ({ ref, km: Math.round(m / 100) / 10 })).filter((a) => a.km >= 0.5);
  const summe = autobahnen.reduce((s, a) => s + a.km * 1000, 0);
  return { autobahnen, autobahnAnteil: gesamt > 0 ? Math.min(1, +(summe / gesamt).toFixed(2)) : null };
}
/** Aus Google-Texten ("über A24" in description, Schritt-Hinweisen): nur Namen, ohne Kilometer. */
export function autobahnenAusText(...texte) {
  const seen = [];
  for (const t of texte) for (const m of String(t || "").matchAll(/\bA\s?(\d{1,3})\b/g)) { const r = `A ${m[1]}`; if (!seen.includes(r)) seen.push(r); }
  return seen.slice(0, 8).map((ref) => ({ ref, km: null }));
}
export function ueberText(autobahnen = []) {
  const wichtig = autobahnen.filter((a) => a.km == null || a.km >= 2).slice(0, 4).map((a) => a.ref);
  return liste(wichtig);
}

// ---------- OSRM-Schritte auf Deutsch ----------
const RICHTUNG = { left: "links", right: "rechts", "slight left": "leicht links", "slight right": "leicht rechts", "sharp left": "scharf links", "sharp right": "scharf rechts", straight: "geradeaus", uturn: "wenden" };
const PFEIL = { left: "↰", right: "↱", "slight left": "↖", "slight right": "↗", "sharp left": "↰", "sharp right": "↱", straight: "↑", uturn: "↶" };
const gross = (s) => s.charAt(0).toUpperCase() + s.slice(1);
function wohin(s) {
  const name = String(s.name || "").trim();
  const ref = String(s.ref || "").split(";").map((x) => x.trim()).filter(Boolean).slice(0, 2).join(", ");
  if (name && ref && !name.includes(ref)) return `${name} (${ref})`;
  return name || ref;
}
const ziel = (s) => {
  const d = String(s.destinations || "").replace(/^[A-Z]\s?\d+(?:\s*[,;]\s*[A-Z]\s?\d+)*\s*:\s*/, "").split(/\s*,\s*/).slice(0, 2).join(", ");
  return d ? ` Richtung ${d}` : "";
};
/** OSRM-Schritt → { text, icon, distanz, lat, lon } oder null (unwichtig) */
export function osrmSchritt(s) {
  const m = s.maneuver || {}, mod = m.modifier || "straight", w = wohin(s);
  const auf = w ? ` auf ${w}` : "";
  const ri = RICHTUNG[mod] || "geradeaus";
  let text = "";
  switch (m.type) {
    case "depart": text = `Losfahren${auf}`; break;
    case "arrive": case "notification": case "exit roundabout": case "exit rotary": return null;
    case "merge": text = `Auffahren${auf}${ziel(s)}`; break;
    case "on ramp": text = `Auffahrt ${ri === "geradeaus" ? "" : `${ri} `}nehmen${auf}${ziel(s)}`.replace(/\s+/g, " "); break;
    case "off ramp": text = `Ausfahrt${s.exits ? ` ${String(s.exits).split(";")[0]}` : ""} nehmen${ziel(s) || auf}`; break;
    case "fork": text = `An der Gabelung ${ri === "geradeaus" ? "geradeaus" : ri} halten${ziel(s) || auf}`; break;
    case "roundabout": case "rotary": case "roundabout turn":
      text = `Im Kreisverkehr ${m.exit ? `die ${m.exit}. Ausfahrt` : "die Ausfahrt"} nehmen${auf}`; break;
    case "new name": if (!w) return null; text = `Weiter${auf}`; break;
    case "continue": text = `${ri === "geradeaus" ? "Weiter geradeaus" : `${gross(ri)} halten`}${auf}`; break;
    case "end of road": case "turn": default:
      text = ri === "geradeaus" ? `Geradeaus weiter${auf}` : ri === "wenden" ? `Wenden${auf}` : `${gross(ri)} abbiegen${auf}`;
  }
  const icon = m.type === "roundabout" || m.type === "rotary" ? "⟳" : m.type === "depart" ? "●" : m.type === "merge" ? "⤨" : PFEIL[mod] || "•";
  const loc = m.location || [];
  return { text: text.slice(0, 200), icon, distanz: Math.round(s.distance || 0), ...(loc.length === 2 ? { lat: +loc[1].toFixed(5), lon: +loc[0].toFixed(5) } : {}) };
}
export function osrmSchritte(steps = []) {
  const out = [];
  for (const s of steps) {
    const x = osrmSchritt(s);
    if (!x) { if (out.length) out[out.length - 1].distanz += Math.round(s.distance || 0); continue; }
    out.push(x);
  }
  return out.slice(0, 150);
}

// ---------- Valhalla (Rad-Typen, Höhen, Auto ohne Autobahn) ----------
const V_ICON = { 1: "●", 2: "●", 3: "●", 7: "↑", 8: "↑", 9: "↗", 10: "↱", 11: "↱", 12: "↷", 13: "↶", 14: "↰", 15: "↰", 16: "↖", 17: "↑", 18: "↗", 19: "↖", 20: "↗", 21: "↖", 22: "↑", 23: "↗", 24: "↖", 25: "⤨", 26: "⟳", 27: "⟳", 28: "⛴", 29: "⛴" };
function valhallaSchritte(leg, punkte) {
  const out = [];
  for (const m of leg.maneuvers || []) {
    if ([4, 5, 6].includes(m.type)) continue; // Ziel erreicht – zeigt das Fenster selbst
    const text = String(m.instruction || "").replace(/\s+/g, " ").replace(/\.$/, "").trim();
    if (!text) continue;
    const p = punkte[m.begin_shape_index];
    out.push({ text: text.slice(0, 200), icon: V_ICON[m.type] || "•", distanz: Math.round((m.length || 0) * 1000), ...(p ? { lat: +p[0].toFixed(5), lon: +p[1].toFixed(5) } : {}) });
  }
  return out.slice(0, 150);
}

async function valhalla(body) {
  return hole(VALHALLA(), { ms: 15000, body: { ...body, directions_options: { language: "de-DE", units: "kilometers" } } });
}

/** Auto mit Wünschen { autobahn: false, maut: false, faehre: false } über Valhalla. */
export async function autoValhalla(von, nach, vermeiden = {}) {
  const auto = { use_highways: vermeiden.autobahn ? 0 : 1, use_tolls: vermeiden.maut ? 0 : 0.5, use_ferry: vermeiden.faehre ? 0 : 0.5 };
  try {
    const j = await valhalla({ locations: [{ lat: von.lat, lon: von.lon }, { lat: nach.lat, lon: nach.lon }], costing: "auto", costing_options: { auto } });
    const leg = j?.trip?.legs?.[0];
    if (!leg) return { art: "auto", fehler: "keine Route" };
    const punkte = decode6(leg.shape || "");
    const schritte = valhallaSchritte(leg, punkte);
    const sum = j.trip.summary || {};
    const ab = autobahnenAusText(...(leg.maneuvers || []).flatMap((m) => [...(m.street_names || []), ...(m.begin_street_names || [])]));
    return {
      art: "auto", dauer: Math.round(sum.time || 0), distanz: Math.round((sum.length || 0) * 1000),
      linie: duenn(punkte), _voll: punkte, schritte,
      autobahnen: ab, autobahnAnteil: sum.has_highway ? null : 0,
      ueber: ueberText(ab), maut: Boolean(sum.has_toll), faehre: Boolean(sum.has_ferry),
      vermeiden: { autobahn: Boolean(vermeiden.autobahn), maut: Boolean(vermeiden.maut), faehre: Boolean(vermeiden.faehre) },
      quelle: "OpenStreetMap (Valhalla)",
    };
  } catch (err) {
    return { art: "auto", fehler: err.name === "AbortError" ? "Zeitüberschreitung" : "nicht erreichbar" };
  }
}

export const RADTYPEN = {
  stadt: { name: "Stadtrad", wie: "mit dem Stadtrad", typ: "City", tempo: 16, huegel: 0.3, belag: 0.4 },
  trekking: { name: "Trekkingrad", wie: "mit dem Fahrrad", typ: "Hybrid", tempo: 18, huegel: 0.4, belag: 0.3 },
  rennrad: { name: "Rennrad", wie: "mit dem Rennrad", typ: "Road", tempo: 26, huegel: 0.5, belag: 0.9 },
  mtb: { name: "Mountainbike", wie: "mit dem Mountainbike", typ: "Mountain", tempo: 16, huegel: 0.7, belag: 0 },
  ebike: { name: "E-Bike", wie: "mit dem E-Bike", typ: "Hybrid", tempo: 23, huegel: 1, belag: 0.3 },
};
const RAD_DATEI = "routen";
export function radStandard() {
  const d = store.load(RAD_DATEI, {}).rad || {};
  return { typ: RADTYPEN[d.typ] ? d.typ : "trekking", ruhig: Boolean(d.ruhig), flach: Boolean(d.flach) };
}
export function radMerken(o = {}) {
  const d = store.load(RAD_DATEI, {});
  const alt = radStandard();
  d.rad = { typ: RADTYPEN[o.typ] ? o.typ : alt.typ, ruhig: o.ruhig ?? alt.ruhig, flach: o.flach ?? alt.flach };
  store.save(RAD_DATEI, d);
  return d.rad;
}

/** Höhenwerte (Abstand `schritt` Meter) → Anstieg, Abfall, steilstes Stück, kleines Profil fürs Fenster. */
export function hoehen(werte = [], schritt = 30) {
  const e = werte.map(Number).filter(Number.isFinite);
  if (e.length < 2) return null;
  // Glätten (gleitender Mittelwert über ~150 m), sonst zählt Messrauschen als Höhenmeter
  const k = Math.max(1, Math.round(100 / schritt));
  const g = e.map((_, i) => { let s = 0, n = 0; for (let j = Math.max(0, i - k); j <= Math.min(e.length - 1, i + k); j++) { s += e[j]; n++; } return s / n; });
  // Mit Schwelle zählen (erst ab 4 m Unterschied), sonst machen Brücken und Messfehler aus flachem Land Hügel
  let hoch = 0, runter = 0, ref = g[0];
  for (let i = 1; i < g.length; i++) {
    const d = g[i] - ref;
    if (d >= 4) { hoch += d; ref = g[i]; } else if (d <= -4) { runter -= d; ref = g[i]; }
  }
  const fenster = Math.max(1, Math.round(200 / schritt));
  let steil = 0, steilBei = 0;
  for (let i = 0; i + fenster < g.length; i++) {
    const p = ((g[i + fenster] - g[i]) / (fenster * schritt)) * 100;
    if (p > steil) { steil = p; steilBei = i; }
  }
  const max = 120, step = Math.max(1, e.length / max), profil = [];
  for (let i = 0; i < e.length; i += step) profil.push(Math.round(g[Math.floor(i)]));
  profil.push(Math.round(g[g.length - 1]));
  return {
    hoch: Math.round(hoch), runter: Math.round(runter),
    min: Math.round(Math.min(...e)), max: Math.round(Math.max(...e)),
    steil: Math.round(steil * 10) / 10, steilNachKm: Math.round((steilBei * schritt) / 100) / 10,
    profil, schritt,
  };
}

/** Fahrrad über Valhalla: Typ, ruhige Wege, flach, mit Höhen. */
export async function radValhalla(von, nach, opt = {}) {
  const t = RADTYPEN[opt.typ] || RADTYPEN.trekking;
  const luft = meter([von.lat, von.lon], [nach.lat, nach.lon]);
  const intervall = Math.max(30, Math.ceil((luft * 1.3) / 300 / 10) * 10);
  const bicycle = {
    bicycle_type: t.typ, cycling_speed: t.tempo,
    use_roads: opt.ruhig ? 0.05 : 0.3,
    use_hills: opt.flach ? 0.05 : t.huegel,
    avoid_bad_surfaces: t.belag,
  };
  try {
    const j = await valhalla({ locations: [{ lat: von.lat, lon: von.lon }, { lat: nach.lat, lon: nach.lon }], costing: "bicycle", costing_options: { bicycle }, elevation_interval: intervall });
    const leg = j?.trip?.legs?.[0];
    if (!leg) return { art: "rad", fehler: "keine Route" };
    const punkte = decode6(leg.shape || "");
    const sum = j.trip.summary || {};
    return {
      art: "rad", dauer: Math.round(sum.time || 0), distanz: Math.round((sum.length || 0) * 1000),
      linie: duenn(punkte), schritte: valhallaSchritte(leg, punkte),
      hoehe: hoehen(leg.elevation || [], leg.elevation_interval || intervall),
      radTyp: opt.typ && RADTYPEN[opt.typ] ? opt.typ : "trekking", radName: t.name, ruhig: Boolean(opt.ruhig), flach: Boolean(opt.flach),
      faehre: Boolean(sum.has_ferry),
      quelle: "OpenStreetMap (Valhalla)",
    };
  } catch (err) {
    return { art: "rad", fehler: err.name === "AbortError" ? "Zeitüberschreitung" : "nicht erreichbar" };
  }
}

// ---------- Wetter unterwegs (Rad) ----------
const WINDNAME = ["Nord", "Nordost", "Ost", "Südost", "Süd", "Südwest", "West", "Nordwest"];
/** Regen, Wind (gegen/rücken/seitlich) und Kälte für die Fahrzeit. */
export async function radWetter(von, nach, startMs, dauerSek) {
  const mitte = { lat: (von.lat + nach.lat) / 2, lon: (von.lon + nach.lon) / 2 };
  const ab = startMs || Date.now();
  if (ab - Date.now() > 6 * 864e5) return null; // weiter als 6 Tage: keine verlässliche Vorhersage
  const url = `${WETTER()}?latitude=${mitte.lat.toFixed(3)}&longitude=${mitte.lon.toFixed(3)}&hourly=precipitation_probability,precipitation,wind_speed_10m,wind_direction_10m,wind_gusts_10m,temperature_2m&timezone=UTC&forecast_days=7`;
  const j = await gemerkt(`wx:${mitte.lat.toFixed(2)},${mitte.lon.toFixed(2)}`, 20 * 60000, () => hole(url, { ms: 8000 }));
  const h = j?.hourly;
  if (!h?.time?.length) return null;
  const bis = ab + Math.max(1800, dauerSek || 0) * 1000;
  const idx = [];
  h.time.forEach((t, i) => { const ms = Date.parse(`${t}Z`); if (ms + 3600e3 > ab && ms <= bis) idx.push(i); });
  if (!idx.length) return null;
  const werte = (k) => idx.map((i) => Number(h[k]?.[i])).filter(Number.isFinite);
  const max = (a) => (a.length ? Math.max(...a) : 0), mittel = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
  const regenProz = Math.round(max(werte("precipitation_probability")));
  const regenMm = Math.round(werte("precipitation").reduce((s, x) => s + x, 0) * 10) / 10;
  const wind = Math.round(mittel(werte("wind_speed_10m")));
  const boeen = Math.round(max(werte("wind_gusts_10m")));
  const temp = Math.round(Math.min(...werte("temperature_2m")));
  // Windrichtung als Vektor mitteln (sonst wird aus 350° und 10° Süden)
  const dirs = werte("wind_direction_10m");
  const wx = mittel(dirs.map((d) => Math.sin(d * RAD))), wy = mittel(dirs.map((d) => Math.cos(d * RAD)));
  const windVon = (Math.atan2(wx, wy) / RAD + 360) % 360;
  const fahrt = richtung(von, nach);
  const diff = Math.abs(((windVon - fahrt + 540) % 360) - 180); // 0 = Wind kommt genau von vorn
  const windArt = wind < 8 ? "schwach" : diff <= 55 ? "gegen" : diff >= 125 ? "ruecken" : "seite";
  const erstesRegen = idx.find((i) => Number(h.precipitation_probability?.[i]) >= 50 && Number(h.precipitation?.[i]) >= 0.2);
  return {
    regenProz, regenMm, wind, boeen, temp, windArt,
    windRichtung: WINDNAME[Math.round(windVon / 45) % 8],
    regenAb: erstesRegen != null ? new Date(Date.parse(`${h.time[erstesRegen]}Z`)).toISOString() : null,
    glatt: temp <= 1 && regenMm > 0,
  };
}
export function wetterSatz(w, uhrFn) {
  if (!w) return "";
  const teile = [];
  if (w.regenProz >= 50 && w.regenMm >= 0.3) {
    const ab = w.regenAb && Date.parse(w.regenAb) > Date.now() + 20 * 60000 ? ` ab ${uhrFn(w.regenAb)} Uhr` : "";
    teile.push(`Achtung, unterwegs Regen${ab}, ${w.regenProz} Prozent`);
  } else if (w.regenProz >= 30) teile.push(`vielleicht ein paar Tropfen`);
  else teile.push("trocken");
  if (w.windArt === "gegen" && w.wind >= 15) teile.push(`${w.wind >= 25 ? "kräftiger " : ""}Gegenwind mit ${w.wind} km/h`);
  else if (w.windArt === "ruecken" && w.wind >= 12) teile.push(`Rückenwind mit ${w.wind} km/h`);
  else if (w.windArt === "seite" && w.wind >= 25) teile.push(`starker Seitenwind mit ${w.wind} km/h`);
  if (w.boeen >= 50) teile.push(`Böen bis ${w.boeen} km/h`);
  if (w.glatt) teile.push("Glättegefahr");
  else if (w.temp <= 3) teile.push(`kalt, ${w.temp} Grad`);
  const s = teile.join(", ");
  return `Wetter unterwegs: ${s}.`;
}

// ---------- Staus, Sperrungen und Baustellen auf der Strecke ----------
const MELDE_ART = {
  warning: { art: "stau", icon: "🚗", max: 700 },
  closure: { art: "sperrung", icon: "⛔", max: 500 },
  roadworks: { art: "baustelle", icon: "🚧", max: 350 },
};
const STAU_ART = { STATIONARY_TRAFFIC: "Stau", QUEUING_TRAFFIC: "stockender Verkehr", SLOW_TRAFFIC: "zähfließender Verkehr", HEAVY_TRAFFIC: "dichter Verkehr" };
const inDeutschland = (p) => p[0] > 47.2 && p[0] < 55.1 && p[1] > 5.8 && p[1] < 15.1;

/** Meldung → Punkte [start, ende] in Fahrtrichtung der Meldung */
function meldePunkte(x) {
  const e = String(x.extent || "").split(",").map(Number);
  if (e.length === 4 && e.every(Number.isFinite)) return [[e[0], e[1]], [e[2], e[3]]];
  const lat = Number(x.coordinate?.lat), lon = Number(x.coordinate?.long);
  return Number.isFinite(lat) && Number.isFinite(lon) ? [[lat, lon]] : [];
}
function abschnittText(titel) {
  const t = String(titel || "").split("|").slice(1).join("|").trim();
  const m = t.match(/^(.+?)\s+-\s+(.+)$/);
  return m ? `zwischen ${m[1].trim()} und ${m[2].trim()}` : t ? `bei ${t}` : "";
}

/**
 * Sucht Autobahn-Meldungen, die genau auf der Strecke liegen (in Fahrtrichtung).
 * @param {{ref:string}[]} autobahnen  @param {[number,number][]} linie volle Linie [lat, lon]
 */
export async function meldungenAufStrecke(autobahnen = [], linie = []) {
  if (!linie.length || !autobahnen.length) return { meldungen: [], verzoegerung: 0 };
  if (!linie.some(inDeutschland)) return { meldungen: [], verzoegerung: 0 };
  const refs = autobahnen.slice(0, 8).map((a) => `A${String(a.ref).replace(/\D/g, "")}`);
  const jobs = [];
  for (const ref of refs) for (const typ of Object.keys(MELDE_ART)) {
    jobs.push(gemerkt(`ab:${ref}:${typ}`, 5 * 60000, () => hole(`${AUTOBAHN()}/${ref}/services/${typ}`, { ms: 8000 }))
      .then((j) => (Array.isArray(j?.[typ]) ? j[typ] : []).map((x) => ({ x, typ, ref })))
      .catch(() => []));
  }
  const alle = (await Promise.all(jobs)).flat();
  const gesehen = new Set(), meldungen = [];
  for (const { x, typ, ref } of alle) {
    if (x.future === true || x.future === "true") continue;
    const id = x.identifier || `${typ}:${x.title}:${x.point}`;
    if (gesehen.has(id)) continue;
    const pts = meldePunkte(x);
    if (!pts.length) continue;
    const a = abstandZurLinie(pts[0], linie);
    if (a.m > MELDE_ART[typ].max) continue;
    if (pts[1]) { // Fahrtrichtung: Ende der Meldung muss in unserer Fahrtrichtung hinter dem Anfang liegen
      const b = abstandZurLinie(pts[1], linie);
      if (b.m <= MELDE_ART[typ].max * 1.5 && b.i < a.i - 0.3) continue;
    }
    gesehen.add(id);
    const verz = Number(x.delayTimeValue);
    const beschr = (Array.isArray(x.description) ? x.description : [x.description]).map((s) => String(s || "").trim()).filter(Boolean);
    const laenge = beschr.join(" ").match(/Länge:\s*([\d.,]+)\s*km/i)?.[1];
    const tempo = beschr.join(" ").match(/Max\.\s*(\d+)\s*km\/h/i)?.[1];
    const stauArt = STAU_ART[x.abnormalTrafficType] || (typ === "warning" ? "Verkehrsmeldung" : "");
    meldungen.push({
      art: MELDE_ART[typ].art, icon: MELDE_ART[typ].icon, strasse: abNorm(ref),
      titel: String(x.title || ref).replace(/\s*\|\s*/, ": ").slice(0, 140),
      richtung: String(x.subtitle || "").trim().slice(0, 100),
      text: beschr.filter((s) => !/^(Zeitraum|Beginn|Ende|\(Ende)/.test(s)).slice(0, 2).join(" · ").slice(0, 240),
      abschnitt: abschnittText(x.title),
      stauArt,
      verz: Number.isFinite(verz) && verz > 0 ? Math.round(verz) : 0,
      gesperrt: x.isBlocked === true || x.isBlocked === "true",
      ...(laenge ? { laengeKm: Number(laenge.replace(",", ".")) } : {}),
      ...(tempo ? { tempo: Number(tempo) } : {}),
      lat: +pts[0][0].toFixed(5), lon: +pts[0][1].toFixed(5),
      _i: a.i,
    });
  }
  meldungen.sort((p, q) => p._i - q._i);
  const total = linie.length > 1 ? linie.length - 1 : 1;
  const out = meldungen.map(({ _i, ...m }) => ({ ...m, anteil: +(_i / total).toFixed(3) }));
  const staus = out.filter((m) => m.art === "stau");
  const baustellen = out.filter((m) => m.art === "baustelle").slice(0, 20);
  const rest = out.filter((m) => m.art === "sperrung");
  return {
    meldungen: [...staus, ...rest, ...baustellen].sort((p, q) => p.anteil - q.anteil),
    verzoegerung: staus.reduce((s, m) => s + m.verz, 0),
  };
}

/** Kurzer Satz über die Meldungen für die Sprachausgabe */
export function meldungSatz(m = [], verz = 0) {
  const staus = m.filter((x) => x.art === "stau"), sperr = m.filter((x) => x.art === "sperrung"), bau = m.filter((x) => x.art === "baustelle");
  if (!staus.length && !sperr.length) {
    return bau.length ? `Keine Staus gemeldet, aber ${bau.length === 1 ? "eine Baustelle" : `${bau.length} Baustellen`} auf deinem Weg.` : "Auf der Autobahn ist nichts gemeldet.";
  }
  const top = [...staus].sort((a, b) => b.verz - a.verz).slice(0, 2).map((x) => `${x.stauArt === "Verkehrsmeldung" ? "Meldung" : x.stauArt} auf der ${x.strasse}${x.abschnitt ? ` ${x.abschnitt}` : ""}${x.verz ? `, plus ${x.verz} Minuten` : ""}`);
  const sp = sperr.slice(0, 1).map((x) => `Sperrung auf der ${x.strasse}${x.abschnitt ? ` ${x.abschnitt}` : ""}`);
  let s = `Auf deiner Strecke: ${[...top, ...sp].join(". ")}.`;
  if (staus.length > 2) s += ` Insgesamt ${staus.length} Staumeldungen${verz ? `, zusammen etwa ${verz} Minuten` : ""}.`;
  return s;
}

// ---------- Sprache: Wünsche erkennen ----------
export const WUNSCH = {
  ohneAutobahn: /\b(ohne|keine|nicht (über|ueber) (die )?|meide|meiden|vermeide|vermeiden|umfahre|umfahren)\s?(die |der )?autobahn(en)?\b|\b(über|ueber) (die )?(land|landstraße|landstrasse|landstraßen|bundesstraße|dörfer|doerfer)\b|\blandstraße\b|\blandstrasse\b/,
  ohneMaut: /\b(ohne|keine|meide|vermeide)\s?(die )?maut\b|\bmautfrei\b/,
  ohneFaehre: /\b(ohne|keine|meide|vermeide)\s?(die )?(fähre|faehre|fähren|faehren)\b/,
  ruhig: /\b(ruhige[nrs]?|wenig verkehr|abseits( der straßen| der strassen)?|(über|ueber) radwege|auf radwegen|sicherer?e?n? (weg|strecke|route)|schöne[nr]? (weg|strecke|route)|landschaftlich)\b/,
  flach: /\b(flach(e|en|er)?|ohne berge|ohne steigung(en)?|wenig steigung(en)?|keine berge|ohne hügel|ohne huegel)\b/,
};
const RAD_WORT = [
  ["ebike", /\b(e-bike|ebike|e bike|pedelec|elektrorad|elektro-rad|e-rad)\b/],
  ["rennrad", /\b(rennrad|rennrädern|roadbike|road bike)\b/],
  ["mtb", /\b(mountainbike|mountain bike|mtb)\b/],
  ["stadt", /\b(stadtrad|citybike|city bike|hollandrad|leihrad)\b/],
  ["trekking", /\b(trekkingrad|trekking rad|tourenrad)\b/],
];
export function radTypAusText(t) {
  for (const [typ, re] of RAD_WORT) if (U(re).test(t)) return typ;
  return "";
}
export function wuensche(t) {
  const w = {};
  if (U(WUNSCH.ohneAutobahn).test(t)) w.ohneAutobahn = true;
  if (U(WUNSCH.ohneMaut).test(t)) w.ohneMaut = true;
  if (U(WUNSCH.ohneFaehre).test(t)) w.ohneFaehre = true;
  const typ = radTypAusText(t);
  if (typ) w.radTyp = typ;
  if (U(WUNSCH.ruhig).test(t)) w.ruhig = true;
  if (U(WUNSCH.flach).test(t)) w.flach = true;
  return w;
}
/** Wunsch-Wörter aus dem Text nehmen, damit sie nicht im Ziel landen */
export function wunschWeg(t) {
  let x = t;
  for (const re of [...Object.values(WUNSCH), ...RAD_WORT.map(([, r]) => r)]) x = x.replace(new RegExp(U(re).source, "gu"), " ");
  return x.replace(/\s+/g, " ").trim();
}
