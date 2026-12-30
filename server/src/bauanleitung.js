// F.R.Ai.D.A.Y Bauanleitung auf Nachfrage (v17.5.0)
// Kevin (2026-12-29): „Wenn Friday einen Windpark oder Solarpark baut, soll sie nicht jedes Mal zeigen, wie man so eine
// Windturbine baut. Erst wenn ich sage ‚zeig mir mal, wie du so eine Windturbine gebaut hast‘.“ Und bei der Brücke:
// „Sie soll die ganze Brücke bauen. Erst wenn ich sage ‚zeig mal, wie so ein Brückenteil aufgebaut wird‘, zeigt sie das.“
//
// Darum zeigen Windpark und Solarpark nach dem Plan KEIN Windrad / KEINEN Solartisch mehr von selbst. Dieser Schnellbefehl
// (ohne Claude, in brain.js vor dem Windpark) nimmt die Nachfrage an und zeigt den Aufbau zum zuletzt Gebauten:
//   Windrad / Windturbine  → eine Anlage aus dem letzten Windpark, Teil für Teil (Aktion windrad:<id>)
//   Solarpanel / Modul     → ein Modultisch aus dem letzten Solarpark (Aktion solartisch:<planId>)
//   Brückenteil / Pfeiler  → ein Bauteil des letzten Baus auf der Karte im Detail (server/src/bauteil.js, Aktion bauteil:<id>)
//   „so ein Ding“          → das, was zuletzt gebaut wurde
import { letzterPark } from "./windpark.js";
import { fuerPark } from "./windrad.js";
import { letzterPlanVon } from "./planer/kern.js";
import { letzterJob } from "./geobau.js";
import { plane as bauteilPlanen } from "./bauteil.js";

export const norm = (s) => String(s || "").toLowerCase()
  .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
  .replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();

const R_ZEIG = /\b(zeig\w*|erklaer\w*|vorfuehr\w*|fuehr \w+ vor)\b/;
const R_WIE = /\bwie\b/;
const R_BAU = /\b(gebaut|baust|baut|bauen|aufgebaut|aufbaust|aufbaut|zusammengebaut|zusammenbaust|zusammensetzt|entsteht|gemacht|machst|montiert|montierst|hergestellt|herstellst)\b/;
const R_ANLEITUNG = /\b(bauanleitung|aufbauanleitung)\b/;

const R_WIND = /\b(windrad\w*|windraeder\w*|windturbine\w*|windkraftanlage\w*|windenergieanlage\w*|turbine\w*|rotor\w*|propeller)\b/;
const R_SOLAR = /\b(solar ?panel\w*|solar ?modul\w*|solartisch\w*|panel\w*|modul\w*|modultisch\w*|pv modul\w*|photovoltaik ?modul\w*|solarzelle\w*|tisch\w*)\b/;
// Bauteile auf der Karte (Brücke, Seilbahn, Hochhaus). Stamm → Suchwort in Status/Erklärung des Bauschritts
const TEILE = [
  [/\bpfeiler\w*/, "pfeiler"], [/\bpylon\w*/, "pylon"], [/\bseil\w*|\bkabel\w*/, "seil"], [/\bbogen\w*/, "bogen"],
  [/\bueberbau\w*|\bhohlkasten\w*|\btraeger\w*/, "ueberbau"], [/\bfahrbahn\w*/, "fahrbahn"], [/\bfundament\w*|\bgruendung\w*|\bpfaehle?\w*/, "gruend|fundament|pfahl|pfaehl"],
  [/\bstuetze\w*/, "stuetz"], [/\brampe\w*/, "rampe"], [/\bwiderlager\w*/, "widerlager"], [/\bgelaender\w*/, "gelaender"],
  [/\bstation\w*/, "station"], [/\bkabine\w*|\bgondel\w*/, "kabine|gondel"], [/\bmast\w*/, "mast|stuetz"],
  [/\betage\w*|\bgeschoss\w*|\bstockwerk\w*/, "etage|geschoss"], [/\bkern\b/, "kern"], [/\bfassade\w*/, "fassade"], [/\bdach\w*/, "dach"],
];
const R_TEIL_ALLG = /\b(brueckenteil\w*|bauteil\w*|teil|teile|teilstueck\w*|segment\w*|element\w*|stueck|abschnitt\w*)\b/;
const R_GANZ = /\b(windpark\w*|solarpark\w*|park|bruecke|hochhaus|seilbahn|tunnel)\b/; // nur das Ganze → nicht hier
const R_ALLG = /\b(ding\w*|sowas|so was|anlage\w*)\b/;
const R_SOLAR_KLAR = /\b(solar\w*|panel\w*|photovoltaik\w*|pv)\b/;

/** Erkennt die Nachfrage. Gibt { was: "wind"|"solar"|"teil"|"egal", teil } oder null. */
export function erkenne(text) {
  const t = norm(text);
  if (!t) return null;
  const frage = R_ANLEITUNG.test(t) || (R_WIE.test(t) && R_BAU.test(t) && (R_ZEIG.test(t) || /\bwie (hast|hat|wird|werden|baust|baut|machst|entsteht)\b/.test(t)));
  if (!frage) return null;
  if (/\bvideo\b|\bzeitraffer\b/.test(t)) return null; // „Bauvideo“ hat einen eigenen Befehl
  if (R_WIND.test(t)) return { was: "wind" };
  if (/\bsolar\w*\b/.test(t) && !/\bsolarpark\w*\b/.test(t)) return { was: "solar" };
  if (R_SOLAR.test(t)) return { was: "solar" };
  for (const [r, wort] of TEILE) if (r.test(t)) return { was: "teil", teil: wort };
  if (R_TEIL_ALLG.test(t)) return { was: "teil", teil: null };
  if (R_GANZ.test(t)) return null;
  if (R_ALLG.test(t) || (R_ANLEITUNG.test(t) && t.split(" ").length <= 6)) return { was: "egal" };
  return null;
}

// Zuletzt Gebautes: Windpark, Solarpark, Bau auf der Karte – mit Zeitpunkt
function letzte() {
  const wp = letzterPark(), sp = letzterPlanVon("solarpark"), lj = letzterJob();
  const geo = lj?.status === "fertig" && ["bruecke", "seilbahn", "hochhaus"].includes(lj.ergebnis?.art) ? lj : null;
  return {
    wind: wp ? { zeit: wp.erstellt || 0, plan: wp } : null,
    solar: sp ? { zeit: sp.erstellt || 0, plan: sp } : null,
    teil: geo ? { zeit: geo.start || 0, job: geo } : null,
  };
}

const ohneTeile = (s) => (s.teile || []).filter((p) => !p.umgebung && !p.unterirdisch).length;

/** Welcher Bauschritt passt zum gefragten Teil? Ohne Teilname: der Schritt mit den meisten Teilen (meist Pfeiler/Überbau). */
export function schrittFuer(schritte = [], wort = null) {
  const kand = schritte.map((s, i) => ({ s, i, n: ohneTeile(s) })).filter((x) => x.n > 0 && !/gelaende|baugrube|baustelle/.test(norm(x.s.status)));
  if (!kand.length) return null;
  if (wort) {
    const r = new RegExp(wort);
    const im = (x) => r.test(norm(x.s.status)) || (x.s.teile || []).some((p) => r.test(norm(p.name)));
    const treffer = kand.find(im) || kand.find((x) => r.test(norm(x.s.sagen)));
    if (treffer) return treffer;
  }
  return kand.slice().sort((a, b) => b.n - a.n)[0];
}

const gross = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

async function windZeigen(w) {
  const r = await fuerPark(w.plan.id);
  if (!r) return null;
  return { answer: r.text, actions: [`windrad:${r.id}`] };
}
function solarZeigen(s) {
  return { answer: "Klar, Boss. Ich zeige dir an einem Tisch aus dem Park, wie ich die Solarmodule aufbaue.", actions: [`solartisch:${s.plan.id}`] };
}
function teilZeigen(g, wort) {
  // v17.8.2 (Live-Test Öresund): Meeresbrücken legen die Bauschritte unter ergebnis.plan ab – sonst hieß es „kein Teil“.
  const schritte = g.job.ergebnis.schritte?.length ? g.job.ergebnis.schritte : g.job.ergebnis.plan?.schritte || [];
  const x = schrittFuer(schritte, wort);
  if (!x) return { answer: "Bei diesem Bau gibt es kein Teil, das ich dir einzeln zeigen kann.", actions: [] };
  const p = bauteilPlanen(x.s, { wort, werk: g.job.ergebnis.werte?.typName || "" });
  if (!p) return { answer: "Bei diesem Bau gibt es kein Teil, das ich dir einzeln zeigen kann.", actions: [] };
  // v17.5.0 (Kevin: „schön detailliert, nicht 2 Klötze“): eigenes 3D-Fenster mit der ganzen Bauabfolge, jede Phase wird vorgelesen
  return { answer: `Klar, Boss. Ich zeige dir ${artikelAkk(p.titel.split(" · ")[0])} im Detail, Schritt für Schritt.`, actions: [`bauteil:${p.id}`] };
}
const artikelAkk = (name) => {
  const n = norm(name);
  if (/(stuetze|platte|wand|kappe|rampe|station)$/.test(n)) return `die ${name}`;
  if (/(lager|widerlager|fundament|seil|segment|teil|gelaender)$/.test(n) && !/abschnitt/.test(n)) return `das ${name}`;
  return `einen ${name}`;
};

/** Schnellbefehl ohne Claude. null = nicht gemeint (dann laufen Windrad, Werkstatt usw. wie bisher). */
export async function quickCommand(text) {
  const e = erkenne(text);
  if (!e) return null;
  const L = letzte();
  if (e.was === "wind") return L.wind ? windZeigen(L.wind) : null; // ohne Park: „bau mir ein Windrad“-Weg (windrad.js)
  if (e.was === "solar") {
    if (L.solar) return solarZeigen(L.solar);
    if (!R_SOLAR_KLAR.test(norm(text))) return null; // „Tisch“/„Modul“ ohne Solarpark: Werkstatt
    return { answer: "Ich habe gerade noch keinen Solarpark gebaut. Sag zum Beispiel: Friday, bau mir einen Solarpark. Danach zeige ich dir gern, wie ein Modultisch aufgebaut wird.", actions: [] };
  }
  if (e.was === "teil") {
    if (L.teil) return teilZeigen(L.teil, e.teil);
    if (!e.teil && L.wind && (!L.solar || L.wind.zeit >= L.solar.zeit)) return windZeigen(L.wind);
    if (!e.teil && L.solar) return solarZeigen(L.solar);
    return null; // kein Bau auf der Karte → Werkstatt/Claude
  }
  // „so ein Ding“: das zuletzt Gebaute
  const neu = Object.entries(L).filter(([, v]) => v).sort((a, b) => b[1].zeit - a[1].zeit)[0];
  if (!neu) return null;
  if (neu[0] === "wind") return windZeigen(neu[1]);
  if (neu[0] === "solar") return solarZeigen(neu[1]);
  return teilZeigen(neu[1], null);
}
