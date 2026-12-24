// F.R.Ai.D.A.Y Orte-Liste auf dem Globus (v11.9.0) – Kevin: „Friday, zeig mir die größten US-Militärbasen“ →
// Friday hat nur darüber geredet: nichts auf dem Globus und kein Info-Fenster. Jetzt:
//   • Jeder genannte Ort bekommt eine Markierung auf dem Globus (Nummer + Name), der Globus fliegt zum Ort,
//     über den Friday gerade spricht (dashboard/orte-globus.js, Ereignis „friday-spricht“).
//   • Zu jedem Ort geht ein Info-Fenster auf (Funde-Fenster aus v10.9.0, dashboard/wikifund.js), genau dann,
//     wenn Friday ihn ansagt.
//   • Schnellbefehl ohne Claude für US-Militärbasen (USA, Ausland, Deutschland), alles andere über das
//     Claude-Werkzeug „orte_zeigen“ („zeig mir die größten Häfen der Welt“).
// Quellen: nur Wikipedia (Text + Koordinaten). Grenzen (Projektregel): nur öffentlich bekannte Orte, keine Live-
// Militärdaten, keine Truppenbewegungen, nichts Nicht-Öffentliches. Militärische Orte zeigen wie im Orts-Dossier
// nur Grundangaben ohne Bilder.
import { merkeFund } from "./wikifunde.js";

const UA = { "User-Agent": "F.R.Ai.D.A.Y/1.0 (privater Assistent)" };
let holen = (...a) => fetch(...a);
/** Nur für Tests. */
export function _setzeFetch(f) { holen = f || ((...a) => fetch(...a)); }

const norm = (t) => String(t || "").toLowerCase().replace(/[„“"!?.,:;()]/g, " ").replace(/-/g, " ").replace(/\s+/g, " ").trim();
const kurz = (t, n) => String(t ?? "").replace(/\s+/g, " ").trim().slice(0, n);

// ---------------------------------------------------------------- Katalog: bekannte US-Militärbasen (öffentlich)
// Koordinaten = Ersatz, falls Wikipedia gerade nicht antwortet (sonst gelten die Koordinaten aus Wikipedia).
// wiki = Artikel-Kandidaten in Reihenfolge (deutsch zuerst, „en:“ = englische Wikipedia).
// 2025 hat die US-Armee Fort Liberty wieder in Fort Bragg und Fort Cavazos wieder in Fort Hood umbenannt.
const BASEN = {
  bragg: { name: "Fort Bragg", wo: "North Carolina", lat: 35.139, lon: -79.006, wiki: ["Fort Bragg (North Carolina)", "Fort Liberty", "en:Fort Bragg"],
    satz: "Fort Bragg in North Carolina, nach Zahl der Soldaten die größte Basis der US-Armee und Heimat der 82. Luftlandedivision. Von 2023 bis 2025 hieß sie kurz Fort Liberty." },
  norfolk: { name: "Naval Station Norfolk", wo: "Virginia", lat: 36.946, lon: -76.303, wiki: ["Naval Station Norfolk", "en:Naval Station Norfolk"],
    satz: "Die Naval Station Norfolk in Virginia, der größte Marinestützpunkt der Welt und Heimathafen der US-Atlantikflotte." },
  hood: { name: "Fort Hood", wo: "Texas", lat: 31.135, lon: -97.776, wiki: ["Fort Hood", "Fort Cavazos", "en:Fort Hood"],
    satz: "Fort Hood in Texas, einer der größten Armeestützpunkte der Welt, mit dem III. Korps der US-Armee." },
  bliss: { name: "Fort Bliss", wo: "Texas und New Mexico", lat: 31.812, lon: -106.422, wiki: ["Fort Bliss", "en:Fort Bliss"],
    satz: "Fort Bliss bei El Paso in Texas und New Mexico, eines der flächenmäßig größten Gelände der US-Armee." },
  jblm: { name: "Joint Base Lewis-McChord", wo: "Washington", lat: 47.086, lon: -122.581, wiki: ["Joint Base Lewis-McChord", "en:Joint Base Lewis–McChord"],
    satz: "Joint Base Lewis-McChord im Bundesstaat Washington, wo Armee und Luftwaffe zusammen stationiert sind, die größte Basis an der US-Westküste." },
  eglin: { name: "Eglin Air Force Base", wo: "Florida", lat: 30.483, lon: -86.525, wiki: ["Eglin Air Force Base", "en:Eglin Air Force Base"],
    satz: "Die Eglin Air Force Base in Florida, flächenmäßig einer der größten Luftwaffenstützpunkte der Welt." },
  humphreys: { name: "Camp Humphreys", wo: "Südkorea", lat: 36.963, lon: 127.031, wiki: ["Camp Humphreys", "en:Camp Humphreys"],
    satz: "Camp Humphreys in Südkorea, der größte US-Stützpunkt außerhalb der Vereinigten Staaten." },
  ramstein: { name: "Ramstein Air Base", wo: "Rheinland-Pfalz", lat: 49.437, lon: 7.600, wiki: ["Ramstein Air Base", "en:Ramstein Air Base"],
    satz: "Die Ramstein Air Base in Rheinland-Pfalz, die wichtigste Drehscheibe der US-Luftwaffe in Europa." },
  kadena: { name: "Kadena Air Base", wo: "Okinawa, Japan", lat: 26.356, lon: 127.768, wiki: ["Kadena Air Base", "en:Kadena Air Base"],
    satz: "Die Kadena Air Base auf Okinawa in Japan, der größte Stützpunkt der US-Luftwaffe im Pazifik." },
  grafenwoehr: { name: "Truppenübungsplatz Grafenwöhr", wo: "Bayern", lat: 49.698, lon: 11.940, wiki: ["Truppenübungsplatz Grafenwöhr", "en:Grafenwöhr Training Area"],
    satz: "Der Truppenübungsplatz Grafenwöhr in Bayern, das größte Übungsgelände der US-Armee in Europa." },
  landstuhl: { name: "Landstuhl Regional Medical Center", wo: "Rheinland-Pfalz", lat: 49.403, lon: 7.556, wiki: ["Landstuhl Regional Medical Center", "en:Landstuhl Regional Medical Center"],
    satz: "Das Landstuhl Regional Medical Center bei Ramstein, das größte US-Militärkrankenhaus außerhalb der USA." },
  spangdahlem: { name: "Spangdahlem Air Base", wo: "Rheinland-Pfalz", lat: 49.973, lon: 6.692, wiki: ["Spangdahlem Air Base", "en:Spangdahlem Air Base"],
    satz: "Die Spangdahlem Air Base in der Eifel, ein Kampfjet-Stützpunkt der US-Luftwaffe." },
  wiesbaden: { name: "Lucius D. Clay Kaserne", wo: "Wiesbaden", lat: 50.050, lon: 8.325, wiki: ["Lucius D. Clay Kaserne", "en:Lucius D. Clay Kaserne"],
    satz: "Die Lucius D. Clay Kaserne in Wiesbaden, Sitz des Hauptquartiers der US-Armee für Europa und Afrika." },
};
const LISTEN = {
  welt: { titel: "die größten US-Militärbasen", ids: ["bragg", "norfolk", "hood", "bliss", "jblm", "eglin", "humphreys", "ramstein"] },
  usa: { titel: "die größten Militärbasen in den USA", ids: ["bragg", "norfolk", "hood", "bliss", "jblm", "eglin"] },
  ausland: { titel: "die größten US-Militärbasen im Ausland", ids: ["humphreys", "ramstein", "kadena", "grafenwoehr", "landstuhl"] },
  deutschland: { titel: "die wichtigsten US-Militärstandorte in Deutschland", ids: ["ramstein", "grafenwoehr", "landstuhl", "spangdahlem", "wiesbaden"] },
};

// „zeig mir die größten US-Militärbasen“, „wo sind die größten amerikanischen Stützpunkte“, „usa militär bases“ …
const BASIS_WORT = /\b(milit[äa]r ?(basen|basis|base|bases|st[üu]tzpunkte?|stuetzpunkte?|standorte?|anlagen)|militaerbasen|militaerstuetzpunkte?|(air|army|navy|naval|military) (base|bases)|luftwaffen ?(basen|basis|st[üu]tzpunkte?)|marine ?(basen|st[üu]tzpunkte?)|(basen|bases|st[üu]tzpunkte?|stuetzpunkte?|kasernen))\b/;
const US = /\b(us|usa|u s a|amerika|amerikas|amerikanisch\w*|ami|amis|vereinigten staaten|united states|us milit[äa]r\w*|us army|us air force|us navy)\b|\bus(milit|basen|st[üu]tz)/;
const FRAGE = /^(bitte )?(zeig|zeige|zeigm|zeich|öffne|oeffne|markier\w*|wo (sind|liegen|gibt es|befinden sich)|welche(s)? (sind|ist|gibt es)|was sind|nenn\w*|liste|gib mir|such\w*|finde?|flieg\w*)\b/;

/** Welche Liste meint Kevin? null = kein Basen-Wunsch. */
export function erkenneBasen(text) {
  const t = norm(text).replace(/^(hey |hallo |ok |okay )?(friday|freitag) /, "");
  if (!t || t.length > 140) return null;
  if (!BASIS_WORT.test(t) || !US.test(t) || !FRAGE.test(t)) return null;
  // Nur US-Basen ohne „Militär“-Wort? Dann muss es klar um Stützpunkte gehen, nicht um z. B. „Datenbasen“.
  if (/\b(daten|wissens|kunden)basen\b/.test(t)) return null;
  if (/\b(deutschland|germany|bei uns|deutschen)\b/.test(t)) return "deutschland";
  if (/\b(ausland|au(ß|ss)erhalb|europa|übersee|uebersee|weltweit au)/.test(t)) return "ausland";
  if (/\b(in den usa|in amerika|in den vereinigten staaten|im inland|innerhalb)\b/.test(t)) return "usa";
  return "welt";
}

// ---------------------------------------------------------------- Wikipedia: Text + Koordinaten
async function wikiSummary(titel) {
  const en = titel.startsWith("en:");
  const t = encodeURIComponent((en ? titel.slice(3) : titel).trim().replace(/\s+/g, "_"));
  const r = await holen(`https://${en ? "en" : "de"}.wikipedia.org/api/rest_v1/page/summary/${t}`, { headers: UA, signal: AbortSignal.timeout(8000) });
  if (!r.ok) return null;
  const d = await r.json();
  if (!d || d.type === "disambiguation" || !d.extract) return null;
  return {
    titel: d.title, text: d.extract, en, link: d.content_urls?.desktop?.page || "", bild: d.thumbnail?.source || "",
    lat: Number(d.coordinates?.lat), lon: Number(d.coordinates?.lon),
  };
}

async function ersterTreffer(kandidaten) {
  for (const k of kandidaten) {
    try { const s = await wikiSummary(k); if (s) return s; } catch { /* nächster Kandidat */ }
  }
  return null;
}

/**
 * Holt alle Orte (parallel), merkt jeden als Info-Fund und baut die Aktionen fürs Dashboard.
 * ort = { name, wiki?: [Titel…], lat?, lon?, satz?, wo? }. Orte ohne Koordinaten werden weggelassen.
 */
export async function orteHolen(orte, { frage = "", quelle = "offline", militaer = false } = {}) {
  const liste = (orte || []).filter((o) => o && o.name).slice(0, 10);
  const geholt = await Promise.all(liste.map(async (o) => {
    const s = await ersterTreffer(o.wiki?.length ? o.wiki : [o.name, `en:${o.name}`]);
    const lat = Number.isFinite(s?.lat) ? s.lat : Number(o.lat);
    const lon = Number.isFinite(s?.lon) ? s.lon : Number(o.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
    const text = s?.text ? `${s.text}${s.en ? " (aus der englischen Wikipedia)" : ""}` : `${o.satz || o.name} Wikipedia antwortet gerade nicht, darum nur die Kurzinfo.`;
    const fundId = merkeFund({
      art: "info", titel: o.name, quelleName: "Wikipedia",
      zusammenfassung: [o.wo ? `📍 ${o.wo}` : "", text].filter(Boolean).join(" · "),
      link: s?.link || "",
      // Militärische Orte: nur Grundangaben, keine Bilder (Regel aus dem Orts-Dossier).
      bild: militaer ? "" : s?.bild || "",
    }, { frage, quelle });
    return { name: o.name, wo: o.wo || "", lat: Math.round(lat * 10000) / 10000, lon: Math.round(lon * 10000) / 10000, fundId, satz: o.satz || "", wiki: Boolean(s), kurz: kurz(s?.text, 300) };
  }));
  const ok = geholt.filter(Boolean);
  const aktionen = ok.length ? [
    `orte:${ok.map((o) => [o.lat, o.lon, encodeURIComponent(o.name), o.fundId || ""].join("|")).join(";")}`,
    ...ok.filter((o) => o.fundId).map((o) => `wikifund:${o.fundId}`),
  ] : [];
  return { orte: ok, aktionen, fehlen: liste.length - ok.length };
}

const ZAHL = ["Erstens", "Zweitens", "Drittens", "Viertens", "Fünftens", "Sechstens", "Siebtens", "Achtens", "Neuntens", "Zehntens"];

/** Schnellbefehl ohne Claude. Gibt { answer, actions } oder null. */
export async function quickCommand(text) {
  const art = erkenneBasen(text);
  if (!art) return null;
  const L = LISTEN[art];
  const r = await orteHolen(L.ids.map((id) => BASEN[id]), { frage: kurz(text, 200), militaer: true });
  if (!r.orte.length) return { answer: "Die Orte bekomme ich gerade nicht auf den Globus, Boss. Versuch es gleich nochmal.", actions: [] };
  const saetze = r.orte.map((o, i) => `${ZAHL[i]}: ${o.satz}`);
  return {
    answer: `Hier sind ${L.titel}, Boss. Ich markiere sie dir auf dem Globus und fliege der Reihe nach hin. ${saetze.join(" ")} Das sind öffentlich bekannte Standorte aus Wikipedia, keine Live-Daten.`,
    actions: r.aktionen,
  };
}

// ---------------------------------------------------------------- Claude-Werkzeug
export const ORTE_WERKZEUG = {
  name: "orte_zeigen",
  description: "Markiert mehrere Orte auf Fridays Globus, fliegt der Reihe nach hin und öffnet zu jedem ein Info-Fenster (Wikipedia). Nimm es IMMER, wenn Boss mehrere Orte sehen oder wissen will (z. B. 'die größten Häfen', 'die höchsten Berge', 'die größten Flughäfen Europas', 'bekannte Militärbasen'). Nur öffentlich bekannte Orte, keine Live-Militärdaten. Nenne die Orte danach in derselben Reihenfolge und mit demselben Namen.",
  input_schema: {
    type: "object",
    properties: {
      orte: {
        type: "array", maxItems: 10,
        items: {
          type: "object",
          properties: {
            name: { type: "string", description: "Name, wie du ihn ansagst, z. B. 'Hafen Rotterdam'" },
            wikipedia: { type: "string", description: "Genauer Titel des deutschen Wikipedia-Artikels (sonst 'en:Titel' für die englische)" },
            wo: { type: "string", description: "Kurz: Stadt/Region und Land" },
          },
          required: ["name"],
        },
      },
    },
    required: ["orte"],
  },
};

const MILITAER = /\b(milit|army|armee|air force|air base|naval|navy|marine|kaserne|st[üu]tzpunkt|fort |camp |luftwaffe|truppen)/i;
export async function orteFuerClaude(input = {}) {
  const orte = (Array.isArray(input.orte) ? input.orte : []).map((o) => ({
    name: kurz(o?.name, 120), wo: kurz(o?.wo, 120),
    wiki: [o?.wikipedia, o?.name, `en:${o?.wikipedia || o?.name}`].filter(Boolean).map((x) => kurz(x, 160)),
  })).filter((o) => o.name);
  if (!orte.length) return { error: "Keine Orte angegeben." };
  const militaer = orte.some((o) => MILITAER.test(`${o.name} ${o.wiki.join(" ")}`));
  const r = await orteHolen(orte, { frage: orte.map((o) => o.name).join(", "), quelle: "claude", militaer });
  if (!r.orte.length) return { error: "Zu diesen Orten habe ich bei Wikipedia keine Koordinaten gefunden." };
  return {
    aktionen: r.aktionen,
    orte: r.orte.map((o) => ({ name: o.name, wo: o.wo, wikipedia: o.kurz || "nicht gefunden" })),
    fehlen: r.fehlen,
    hinweis: "Die Orte sind auf dem Globus markiert, zu jedem geht ein Info-Fenster auf, sobald du ihn nennst. Nenne sie in dieser Reihenfolge, je ein kurzer Satz. Nur was öffentlich bekannt ist.",
  };
}
