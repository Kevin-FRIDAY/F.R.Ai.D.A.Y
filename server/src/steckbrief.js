// Welt-Steckbrief (v6.8.0) – Kevins Wunsch: „Alles auf der Welt anklickbar, für alles Infos: Seen (Größe, Tiefe, Alter),
// Firmen (Größe, was sie machen), Berge (Höhe, Alter) und so weiter.“
//
// Tippen auf den Globus oder die Detailkarte → Friday schaut nach, was an dieser Stelle liegt, und zeigt einen Steckbrief:
//   • OpenStreetMap Nominatim (rückwärts): See, Berg, Fluss, Insel, Gebäude, Firma … an genau dieser Stelle
//   • Wikidata: Zahlen (Fläche, Tiefe, Höhe, Länge, Einwohner, Mitarbeiter, Umsatz, Gründung …) + „In der Nähe“
//   • Wikipedia: Kurztext (was ist das / was macht die Firma), Foto, Sätze zum Alter wörtlich zitiert
// Per Sprache: „Was ist das für ein See?“, „Was ist das hier?“, „Wie tief ist der Bodensee?“, „Steckbrief Zugspitze“,
// „Was macht die Firma Siemens?“. Alles ohne Claude und ohne Schlüssel.
//
// Grenzen (wie beim Orts-Dossier): nur öffentliche Lexikon-/Kartendaten, keine Personen (Wikidata Q5 wird abgelehnt,
// Personen-Eigenschaften wie Gründer/Chef werden nie gelesen), nichts wird geschätzt. Fehlt eine Zahl in den Quellen,
// steht „keine Angabe“ da.
import { hole } from "./dossier/netz.js";
import { wikidataEntitaet, wikidataLabels, wikidataSuche, wdZeitText } from "./dossier/quellen.js";
import { PERSONEN_EIGENSCHAFTEN, VERBOTEN_WD } from "./dossier/typen.js";
import { findeLand } from "./laenderinfo.js";

const DAY = 24 * 3600e3;
const NOM = "https://nominatim.openstreetmap.org";
const WDQS = "https://query.wikidata.org/sparql";

// ---------------------------------------------------------------- Arten (woran man was erkennt)
// wd = typische Wikidata-Klassen (P31), osm = Nominatim class/type. Reihenfolge = Vorrang.
export const ARTEN = [
  { id: "see", name: "See", icon: "◒", wd: ["Q23397", "Q131681", "Q187223", "Q1898470", "Q9019918", "Q211302", "Q188025", "Q3215290"], osm: [/^natural\/water$/, /^water\/(lake|reservoir|lagoon|pond)$/, /^landuse\/reservoir$/], woerter: /\b(see|seen|stausee|talsperre|teich|weiher|lagune)\b/ },
  { id: "meer", name: "Meer / Ozean", icon: "≈", wd: ["Q9430", "Q165", "Q1322134", "Q39594", "Q31615", "Q37901"], osm: [/^place\/(sea|ocean)$/, /^natural\/(bay|strait)$/], woerter: /\b(meer|ozean|bucht|golf|meerenge)\b/ },
  { id: "fluss", name: "Fluss", icon: "〰", wd: ["Q4022", "Q47521", "Q12284", "Q573344", "Q1437299"], osm: [/^waterway\/(river|stream|canal)$/], woerter: /\b(fluss|flüsse|fluesse|bach|strom|kanal)\b/ },
  { id: "berg", name: "Berg", icon: "▲", wd: ["Q8502", "Q207326", "Q1595289", "Q54050", "Q133056", "Q1437459", "Q12766313"], osm: [/^natural\/(peak|hill|ridge|saddle|mountain_range)$/], woerter: /\b(berg|berge|gipfel|hügel|huegel|spitze)\b/ },
  { id: "vulkan", name: "Vulkan", icon: "▲", wd: ["Q8072", "Q169358", "Q212057", "Q190869", "Q332614"], osm: [/^natural\/volcano$/], woerter: /\b(vulkan|vulkane)\b/ },
  { id: "gebirge", name: "Gebirge", icon: "⛰", wd: ["Q46831", "Q1437459", "Q271669"], osm: [], woerter: /\b(gebirge|gebirgszug|massiv)\b/ },
  { id: "gletscher", name: "Gletscher", icon: "❄", wd: ["Q35666"], osm: [/^natural\/glacier$/], woerter: /\b(gletscher)\b/ },
  { id: "insel", name: "Insel", icon: "◍", wd: ["Q23442", "Q33837", "Q34763", "Q1402592"], osm: [/^place\/(island|islet|archipelago)$/], woerter: /\b(insel|inseln|eiland|atoll)\b/ },
  { id: "wasserfall", name: "Wasserfall", icon: "⇣", wd: ["Q34038"], osm: [/^waterway\/waterfall$/, /^natural\/waterfall$/], woerter: /\b(wasserfall)\b/ },
  { id: "wald", name: "Wald / Natur", icon: "❦", wd: ["Q4421", "Q46169", "Q8514", "Q39816", "Q179049", "Q473972"], osm: [/^(natural\/wood|landuse\/forest|boundary\/national_park|natural\/desert|natural\/valley)$/], woerter: /\b(wald|nationalpark|wüste|wueste|tal|naturpark)\b/ },
  { id: "firma", name: "Firma", icon: "◆", wd: ["Q4830453", "Q6881511", "Q891723", "Q783794", "Q1664720", "Q460178", "Q167037", "Q658255", "Q161726", "Q2659904", "Q219577", "Q1589009", "Q15265344", "Q1631129", "Q507619", "Q18388277"], osm: [/^office\//, /^(shop|craft)\//, /^man_made\/works$/, /^landuse\/industrial$/], woerter: /\b(firma|unternehmen|konzern|betrieb|fabrik|werk|marke)\b/ },
  { id: "stadt", name: "Stadt / Ort", icon: "⌂", wd: ["Q515", "Q1549591", "Q3957", "Q532", "Q5119", "Q262166", "Q42744322", "Q1637706", "Q200250", "Q486972", "Q15284", "Q1093829", "Q2264924", "Q123705", "Q5084"], osm: [/^place\/(city|town|village|hamlet|suburb|quarter|neighbourhood|borough|municipality)$/, /^boundary\/administrative$/], woerter: /\b(stadt|städtchen|dorf|ort|ortschaft|gemeinde|metropole|hauptstadt|stadtteil|viertel)\b/ },
  { id: "land", name: "Land", icon: "⚑", wd: ["Q6256", "Q3624078", "Q7275", "Q35657", "Q10742"], osm: [/^boundary\/administrative$/], woerter: /\b(land|staat|bundesland|region)\b/ },
  { id: "bauwerk", name: "Bauwerk", icon: "▣", wd: ["Q11303", "Q12518", "Q12280", "Q23413", "Q16970", "Q33506", "Q1248784", "Q483110", "Q12323", "Q16560", "Q41176", "Q570116", "Q2977", "Q44613", "Q1081138", "Q4989906", "Q839954"], osm: [/^(building|tourism|historic|amenity|aeroway|man_made|leisure|bridge|railway)\//], woerter: /\b(gebäude|gebaeude|turm|brücke|bruecke|burg|schloss|kirche|dom|museum|flughafen|stadion|damm|staudamm|denkmal|bauwerk|hochhaus|wolkenkratzer|kloster|tempel|moschee|ruine|bahnhof)\b/ },
];
const ART_NACH_ID = Object.fromEntries(ARTEN.map((a) => [a.id, a]));
const ORT_ALLGEMEIN = { id: "ort", name: "Ort", icon: "◎" };

export function artAusKlassen(klassen = []) {
  for (const a of ARTEN) if (klassen.some((k) => a.wd.includes(k))) return a;
  return null;
}
export function artAusOsm(klasse, typ) {
  const k = `${klasse}/${typ}`;
  for (const a of ARTEN) if (a.osm.some((re) => re.test(k))) return a;
  return null;
}
export function artAusWort(text) {
  const t = String(text || "").toLowerCase();
  for (const a of ARTEN) if (a.woerter.test(t)) return a;
  return null;
}

// ---------------------------------------------------------------- Wikidata-Felder
// typ: item | menge | zeit | text. mehrere: wie viele Werte höchstens. neuester: jüngster Wert (Qualifikator P585).
const F = (p, feld, label, typ, extra = {}) => [p, { feld, label, typ, ...extra }];
export const FELDER = Object.fromEntries([
  F("P31", "art", "Art", "item", { mehrere: 3 }),
  F("P17", "land", "Land", "item", { mehrere: 4 }),
  F("P131", "liegt_in", "Liegt in", "item", { mehrere: 2 }),
  F("P30", "kontinent", "Kontinent", "item", { mehrere: 2 }),
  F("P4552", "gebirge", "Gebirge", "item"),
  F("P2044", "hoehe", "Höhe über dem Meer", "menge"),
  F("P2660", "schartenhoehe", "Schartenhöhe", "menge"),
  F("P2048", "hoehe_bauwerk", "Höhe", "menge"),
  F("P2046", "flaeche", "Fläche", "menge"),
  F("P4511", "tiefe", "Größte Tiefe", "menge"),
  F("P2234", "volumen", "Wassermenge", "menge"),
  F("P2043", "laenge", "Länge", "menge"),
  F("P2049", "breite", "Breite", "menge"),
  F("P2053", "einzugsgebiet", "Einzugsgebiet", "menge"),
  F("P2225", "abfluss", "Abfluss (Mittel)", "menge"),
  F("P885", "quelle", "Quelle", "item"),
  F("P403", "muendung", "Mündet in", "item"),
  F("P200", "zufluesse", "Zuflüsse", "item", { mehrere: 5 }),
  F("P201", "abfluss_see", "Abfluss", "item", { mehrere: 2 }),
  F("P974", "nebenfluesse", "Nebenflüsse", "item", { mehrere: 6 }),
  F("P1082", "einwohner", "Einwohner", "menge", { neuester: true }),
  F("P571", "entstanden", "Entstanden / gegründet", "zeit"),
  F("P2348", "zeitalter", "Erdzeitalter", "item"),
  F("P186", "material", "Gestein / Material", "item", { mehrere: 3 }),
  F("P1101", "etagen", "Stockwerke", "menge"),
  F("P452", "branche", "Branche", "item", { mehrere: 3 }),
  F("P1056", "produkte", "Produkte", "item", { mehrere: 6 }),
  F("P1128", "mitarbeiter", "Mitarbeiter", "menge", { neuester: true }),
  F("P2139", "umsatz", "Umsatz", "menge", { neuester: true }),
  F("P2295", "gewinn", "Gewinn (netto)", "menge", { neuester: true }),
  F("P2226", "boersenwert", "Börsenwert", "menge", { neuester: true }),
  F("P159", "hauptsitz", "Hauptsitz", "item"),
  F("P414", "boerse", "Börse", "item", { mehrere: 2 }),
  F("P749", "mutter", "Gehört zu", "item"),
  F("P1376", "hauptstadt_von", "Hauptstadt von", "item"),
  F("P36", "hauptstadt", "Hauptstadt", "item"),
  F("P1435", "schutz", "Schutzstatus", "item", { mehrere: 2 }),
  F("P856", "webseite", "Webseite", "text"),
]);
// Welche Zahlen bei welcher Art zuerst kommen (die ersten 4 werden groß gezeigt).
const REIHENFOLGE = {
  see: ["flaeche", "tiefe", "volumen", "laenge", "breite", "hoehe", "alter", "zufluesse", "abfluss_see", "einzugsgebiet", "land"],
  meer: ["flaeche", "tiefe", "volumen", "laenge", "breite", "alter", "kontinent"],
  fluss: ["laenge", "einzugsgebiet", "abfluss", "quelle", "muendung", "nebenfluesse", "land"],
  berg: ["hoehe", "schartenhoehe", "gebirge", "alter", "erstbesteigung", "zeitalter", "material", "land"],
  vulkan: ["hoehe", "schartenhoehe", "gebirge", "alter", "erstbesteigung", "zeitalter", "material", "land"],
  gebirge: ["hoehe", "laenge", "breite", "flaeche", "alter", "zeitalter", "material", "land"],
  gletscher: ["laenge", "flaeche", "hoehe", "alter", "land"],
  insel: ["flaeche", "einwohner", "hoehe", "laenge", "alter", "land"],
  wasserfall: ["hoehe_bauwerk", "breite", "hoehe", "land"],
  firma: ["mitarbeiter", "umsatz", "gewinn", "boersenwert", "branche", "produkte", "entstanden", "hauptsitz", "boerse", "mutter", "land", "webseite"],
  stadt: ["einwohner", "flaeche", "hoehe", "entstanden", "hauptstadt_von", "liegt_in", "land"],
  land: ["einwohner", "flaeche", "hauptstadt", "kontinent"],
  bauwerk: ["hoehe_bauwerk", "etagen", "entstanden", "laenge", "flaeche", "schutz", "liegt_in", "land"],
};
// Bei diesen Arten fragt Kevin nach dem Alter → immer eine Zeile, auch wenn die Quellen nichts sagen.
const ALTER_WICHTIG = new Set(["see", "berg", "vulkan", "gebirge", "gletscher", "insel", "meer"]);

const EINHEIT = { Q11573: "m", Q828224: "km", Q174728: "cm", Q3710: "ft", Q25343: "m²", Q712226: "km²", Q35852: "ha", Q81292: "acre", Q232291: "mi²", Q253276: "mi", Q4243638: "km³", Q25517: "m³", Q794261: "m³/s", Q4916: "€", Q4917: "US$", Q25224: "£", Q25344: "CHF", Q8146: "¥", Q39099: "¥", Q41044: "₽", Q1092296: "Jahre", Q577: "Jahre", Q11570: "kg", Q191118: "t" };
const GELD = new Set(["€", "US$", "£", "CHF", "¥", "₽"]);

const zahl = (n, stellen = 2) => Number(n).toLocaleString("de-DE", { maximumFractionDigits: stellen });
export function geldText(n, e) {
  const a = Math.abs(n);
  if (a >= 1e9) return `${zahl(n / 1e9, 1)} Mrd. ${e}`;
  if (a >= 1e6) return `${zahl(n / 1e6, 1)} Mio. ${e}`;
  return `${zahl(n, 0)} ${e}`;
}

function aussagen(liste = [], neuester = false) {
  const gueltig = liste.filter((s) => s.rank !== "deprecated" && s.mainsnak?.snaktype === "value");
  if (neuester) {
    const t = (s) => { const m = String(s.qualifiers?.P585?.[0]?.datavalue?.value?.time || "").match(/^\+(\d{4})-(\d\d)/); return m ? Number(m[1]) * 12 + Number(m[2]) : -1; };
    return [...gueltig].sort((a, b) => t(b) - t(a) || (b.rank === "preferred") - (a.rank === "preferred"));
  }
  const bevorzugt = gueltig.filter((s) => s.rank === "preferred");
  return bevorzugt.length ? bevorzugt : gueltig;
}

/** Wikidata-Eintrag → Rohdaten für den Steckbrief. Personen werden abgelehnt. */
export async function wikidataFakten(qid) {
  const { e, zeit } = await wikidataEntitaet(qid);
  const klassen = (e.claims?.P31 || []).map((s) => s.mainsnak?.datavalue?.value?.id).filter(Boolean);
  const verboten = klassen.find((k) => VERBOTEN_WD[k]);
  if (verboten) { const err = new Error(`Zu ${VERBOTEN_WD[verboten]} zeige ich keine Steckbriefe.`); err.verboten = true; throw err; }
  const ids = new Set();
  const roh = [];
  for (const [p, def] of Object.entries(FELDER)) {
    if (PERSONEN_EIGENSCHAFTEN.has(p)) continue;
    const aus = aussagen(e.claims?.[p], def.neuester);
    if (!aus.length) continue;
    for (const s of aus.slice(0, def.mehrere || 1)) {
      const v = s.mainsnak.datavalue?.value;
      if (def.typ === "item" && v?.id) ids.add(v.id);
      if (def.typ === "menge" && v?.unit && v.unit !== "1") ids.add(v.unit.split("/").pop());
      const q585 = s.qualifiers?.P585?.[0]?.datavalue?.value;
      roh.push({ p, def, v, stand: q585 ? wdZeitText(q585) : null });
    }
  }
  // Erstbesteigung steht als Ereignis (P793 = Q1194369) mit Datum
  let erstbesteigung = null;
  for (const s of e.claims?.P793 || []) {
    if (s.mainsnak?.datavalue?.value?.id !== "Q1194369") continue;
    const d = s.qualifiers?.P585?.[0]?.datavalue?.value;
    if (d) erstbesteigung = wdZeitText(d);
  }
  const labels = await wikidataLabels([...ids]);
  const fakten = new Map();
  for (const r of roh) {
    let wert = "", num = null, einheit = "";
    if (r.def.typ === "item") wert = labels[r.v.id] || "";
    else if (r.def.typ === "zeit") wert = wdZeitText(r.v);
    else if (r.def.typ === "text") wert = String(r.v || "");
    else if (r.def.typ === "menge") {
      num = Number(r.v.amount);
      const uid = r.v.unit && r.v.unit !== "1" ? r.v.unit.split("/").pop() : "";
      einheit = EINHEIT[uid] || (uid ? labels[uid] || "" : "");
      if (einheit === "ft") { num = num * 0.3048; einheit = "m"; }
      if (einheit === "mi") { num = num * 1.609344; einheit = "km"; }
      if (einheit === "mi²") { num = num * 2.589988; einheit = "km²"; }
      if (einheit === "ha" && num >= 1000) { num = num / 100; einheit = "km²"; }
      if (einheit === "m²" && num >= 1e6) { num = num / 1e6; einheit = "km²"; }
      if (einheit === "m³" && num >= 1e9) { num = num / 1e9; einheit = "km³"; }
      if (!Number.isFinite(num)) continue;
      wert = GELD.has(einheit) ? geldText(num, einheit) : `${zahl(num, num < 10 ? 2 : num < 1000 ? 1 : 0)}${einheit ? " " + einheit : ""}`;
    }
    if (!wert || /^Q\d+$/.test(wert)) continue;
    const alt = fakten.get(r.def.feld);
    if (alt) { if (r.def.mehrere && !alt.wert.split(", ").includes(wert)) alt.wert += `, ${wert}`; continue; }
    fakten.set(r.def.feld, { feld: r.def.feld, label: r.def.label, wert, roh: num, einheit, stand: r.stand || null });
  }
  if (erstbesteigung) fakten.set("erstbesteigung", { feld: "erstbesteigung", label: "Erstbesteigung", wert: erstbesteigung });
  const koord = e.claims?.P625?.[0]?.mainsnak?.datavalue?.value;
  return {
    qid, zeit, klassen, fakten,
    name: e.labels?.de?.value || e.labels?.en?.value || qid,
    beschreibung: e.descriptions?.de?.value || e.descriptions?.en?.value || "",
    bildDatei: e.claims?.P18?.[0]?.mainsnak?.datavalue?.value || null,
    wiki: e.sitelinks?.dewiki?.title ? { sprache: "de", titel: e.sitelinks.dewiki.title } : e.sitelinks?.enwiki?.title ? { sprache: "en", titel: e.sitelinks.enwiki.title } : null,
    koordinaten: koord ? { lat: koord.latitude, lon: koord.longitude } : null,
    stand: e.modified || null,
  };
}

// ---------------------------------------------------------------- Wikipedia (Text, Bild, Alter wörtlich)
export async function wikipediaText(titel, sprache = "de") {
  const url = `https://${sprache}.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&redirects=1&prop=extracts|pageimages|info&inprop=url&explaintext=1&exsectionformat=plain&exchars=6000&piprop=thumbnail&pithumbsize=900&titles=${encodeURIComponent(titel)}`;
  const r = await hole(url, { maxAlterMs: DAY });
  const s = r.daten?.query?.pages?.[0];
  if (!s || s.missing || !s.extract) return null;
  const ganz = String(s.extract).replace(/\s*\(\s*\)/g, "").replace(/[ \t]+/g, " ");
  const absaetze = ganz.split(/\n+/).map((x) => x.trim()).filter((x) => x.length > 40);
  return {
    titel: s.title, text: absaetze[0] || ganz.slice(0, 600), ganz,
    link: s.fullurl || `https://${sprache}.wikipedia.org/wiki/${encodeURIComponent(String(titel).replace(/ /g, "_"))}`,
    bild: s.thumbnail?.source || null, stand: s.touched || null, sprache,
  };
}

// Sätze, in denen die Quelle selbst ein Alter nennt (z. B. „entstand vor etwa 15.000 Jahren“). Wörtlich, nichts geschätzt.
const ALTER_RE = /(vor (etwa |rund |ungefähr |ca\. |über |mehr als |knapp )?[\d.,]+( bis [\d.,]+)? ?(Millionen|Milliarden|Tausend|Mio\.)? ?Jahren|Jahrmillionen|Eiszeit|Kaltzeit|Würm|Pleistozän|Holozän|Tertiär|Kreide(zeit)?|Jura(zeit)?|Trias|Perm|Devon|Karbon|Kambrium|Präkambrium|Miozän|Pliozän|Eozän|Oligozän|Paläozän|Erdmittelalter|Erdaltertum|Erdneuzeit|Gebirgsbildung|entstand(en)?|gebildet|gegründet|erbaut|errichtet)/i;
export function alterSatz(text) {
  if (!text) return null;
  const saetze = String(text).replace(/\n+/g, " ").split(/(?<=[.!?])\s+(?=[A-ZÄÖÜ])/);
  const passt = (x) => x.length < 320 && ALTER_RE.test(x);
  // Zuerst Sätze mit einer echten Zeitangabe („vor etwa 15.000 Jahren“), dann Erdzeitalter, dann „entstand/gegründet … 1847“
  const s = saetze.find((x) => passt(x) && /vor [^.]{0,30}\d[\d.,]* ?(Millionen |Milliarden |Tausend )?Jahren|Jahrmillionen/i.test(x))
    || saetze.find((x) => passt(x) && /zän|Kreide|Jura|Trias|Perm|Devon|Karbon|Kambrium|Eiszeit|Kaltzeit/i.test(x))
    || saetze.find((x) => passt(x) && /\d/.test(x));
  return s ? s.trim() : null;
}

const commonsBild = (datei) => datei ? `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(String(datei).replace(/ /g, "_"))}?width=900` : null;

// ---------------------------------------------------------------- Steckbrief bauen
const cache = new Map(); // qid -> { t, sb }
const CACHE_MS = 6 * 3600e3;

/** Fertiger Steckbrief zu einem Wikidata-Eintrag. */
export async function steckbriefZu(qid, { artHinweis = null } = {}) {
  const c = cache.get(qid);
  if (c && Date.now() - c.t < CACHE_MS) return c.sb;
  const wd = await wikidataFakten(qid);
  let wiki = null;
  if (wd.wiki) { try { wiki = await wikipediaText(wd.wiki.titel, wd.wiki.sprache); } catch { /* Text ist ein Bonus */ } }
  const art = artAusKlassen(wd.klassen) || (artHinweis && ART_NACH_ID[artHinweis]) || artAusWort(wd.beschreibung) || ORT_ALLGEMEIN;
  const fakten = ordne(art.id, wd.fakten, wiki);
  const sb = {
    id: wd.qid, name: wd.name, beschreibung: wd.beschreibung,
    art: { id: art.id, name: art.name, icon: art.icon },
    fakten,
    text: wiki?.text || "",
    bild: wiki?.bild || commonsBild(wd.bildDatei),
    koordinaten: wd.koordinaten,
    links: { wikidata: `https://www.wikidata.org/wiki/${wd.qid}`, wikipedia: wiki?.link || null },
    quellen: [{ name: "Wikidata", url: `https://www.wikidata.org/wiki/${wd.qid}`, lizenz: "CC0" }, ...(wiki ? [{ name: "Wikipedia", url: wiki.link, lizenz: "CC BY-SA 4.0" }] : [])],
    stand: wd.stand, abgerufen: wd.zeit,
  };
  sb.sprechtext = sprechText(sb);
  cache.set(qid, { t: Date.now(), sb });
  if (cache.size > 400) cache.delete(cache.keys().next().value);
  return sb;
}

function ordne(artId, fakten, wiki) {
  const reihe = REIHENFOLGE[artId] || [];
  const aus = [];
  const nimm = (feld) => { const f = fakten.get(feld); if (f && !aus.includes(f)) aus.push(f); };
  for (const feld of reihe) {
    if (feld === "alter") {
      const ent = fakten.get("entstanden");
      if (ent) aus.push({ ...ent, label: "Alter / entstanden" });
      else {
        const satz = alterSatz(wiki?.ganz);
        if (satz) aus.push({ feld: "alter", label: "Alter (laut Wikipedia)", wert: satz, lang: true });
        else if (ALTER_WICHTIG.has(artId)) aus.push({ feld: "alter", label: "Alter", wert: "keine gesicherte Angabe in den Quellen", leer: true });
      }
      continue;
    }
    nimm(feld);
  }
  for (const f of fakten.values()) if (!aus.includes(f) && !(f.feld === "entstanden" && aus.some((x) => x.feld === "entstanden"))) aus.push(f);
  // Doppelte (Alter/Entstanden) zusammenlegen
  return aus.filter((f, i) => !(f.feld === "entstanden" && aus.findIndex((x) => x.feld === "entstanden") !== i));
}

// ---------------------------------------------------------------- Sprechen
const SPRECH = [[/ km²/g, " Quadratkilometer"], [/ m²/g, " Quadratmeter"], [/ km³/g, " Kubikkilometer"], [/ m³\/s/g, " Kubikmeter pro Sekunde"], [/ km\b/g, " Kilometer"], [/ m\b/g, " Meter"], [/ Mrd\. /g, " Milliarden "], [/ Mio\. /g, " Millionen "], [/ US\$/g, " US-Dollar"], [/ €/g, " Euro"], [/ £/g, " Pfund"]];
export const sprechbar = (s) => SPRECH.reduce((t, [re, w]) => t.replace(re, w), ` ${s}`).trim();

export function sprechText(sb) {
  const f = (feld) => sb.fakten.find((x) => x.feld === feld && !x.leer);
  const teile = [];
  const was = sb.beschreibung ? `${sb.name}, ${sb.beschreibung}.` : `${sb.name}.`;
  teile.push(`Das ist ${was}`);
  const satz = (feld, vor) => { const x = f(feld); if (x) teile.push(`${vor} ${sprechbar(x.wert)}.`); };
  switch (sb.art.id) {
    case "see": case "meer": satz("flaeche", "Fläche:"); satz("tiefe", "An der tiefsten Stelle"); break;
    case "berg": case "vulkan": satz("hoehe", "Höhe:"); satz("erstbesteigung", "Erstbesteigung:"); break;
    case "fluss": satz("laenge", "Länge:"); satz("muendung", "Er mündet in"); break;
    case "firma": satz("branche", "Branche:"); satz("mitarbeiter", "Mitarbeiter:"); satz("umsatz", "Umsatz:"); break;
    case "stadt": case "land": satz("einwohner", "Einwohner:"); break;
    case "insel": satz("flaeche", "Fläche:"); break;
    case "bauwerk": satz("hoehe_bauwerk", "Höhe:"); satz("entstanden", "Gebaut:"); break;
    default: for (const x of sb.fakten.filter((y) => !["art", "land", "liegt_in", "webseite"].includes(y.feld) && !y.lang && !y.leer).slice(0, 2)) teile.push(`${x.label}: ${sprechbar(x.wert)}.`);
  }
  const alter = sb.fakten.find((x) => x.feld === "alter" && !x.leer);
  if (alter && ALTER_WICHTIG.has(sb.art.id)) teile.push(alter.lang ? alter.wert : `Entstanden: ${alter.wert}.`);
  return teile.join(" ").replace(/\.\./g, ".").replace(/\s+/g, " ").trim();
}

// ---------------------------------------------------------------- Was liegt an dieser Stelle?
/** Suchradius in km je nach Kartenzoom (Zoom 10 ≈ 20 km). */
export const radiusKm = (zoom) => Math.max(0.6, Math.min(80, 20 * 2 ** (10 - (Number(zoom) || 6))));

export function abstandKm(a, b) {
  const R = 6371, r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

async function nominatimAn(lat, lon, zoom) {
  const z = Math.max(3, Math.min(18, Math.round(zoom)));
  const url = `${NOM}/reverse?format=jsonv2&lat=${lat.toFixed(5)}&lon=${lon.toFixed(5)}&zoom=${z}&layer=natural,poi,manmade&extratags=1&namedetails=1&addressdetails=1&accept-language=de`;
  const r = await hole(url, { maxAlterMs: 30 * DAY, timeout: 12000 });
  const d = r.daten;
  if (!d || d.error || !d.name) return null;
  return d;
}

/** Wikidata-Einträge mit Koordinaten im Umkreis (bekannteste zuerst). klasse = nur diese Art (z. B. Seen). */
export async function inDerNaehe(lat, lon, { radius = 10, klassen = null, limit = 10 } = {}) {
  const r = Math.max(0.5, Math.min(klassen ? 150 : 60, radius));
  const minLinks = klassen ? 0 : r > 30 ? 12 : r > 8 ? 5 : 2;
  const klasseFilter = klassen?.length ? `VALUES ?k { ${klassen.map((k) => "wd:" + k).join(" ")} } ?item wdt:P31/wdt:P279? ?k .` : "";
  const q = `SELECT ?item ?itemLabel ?itemDescription ?dist ?links ?loc WHERE {
  SERVICE wikibase:around { ?item wdt:P625 ?loc . bd:serviceParam wikibase:center "Point(${lon.toFixed(5)} ${lat.toFixed(5)})"^^geo:wktLiteral . bd:serviceParam wikibase:radius "${r.toFixed(2)}" . bd:serviceParam wikibase:distance ?dist . }
  ${klasseFilter}
  ?item wikibase:sitelinks ?links . FILTER(?links >= ${minLinks})
  FILTER NOT EXISTS { ?item wdt:P31 wd:Q5 }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "de,en". }
} ORDER BY ${klassen ? "ASC(?dist)" : "DESC(?links)"} LIMIT ${Math.min(30, limit * 2)}`;
  const res = await hole(`${WDQS}?format=json&query=${encodeURIComponent(q)}`, { maxAlterMs: 7 * DAY, timeout: 20000, headers: { Accept: "application/sparql-results+json" } });
  const gesehen = new Set();
  const liste = [];
  for (const b of res.daten?.results?.bindings || []) {
    const qid = String(b.item?.value || "").split("/").pop();
    if (!/^Q\d+$/.test(qid) || gesehen.has(qid)) continue;
    gesehen.add(qid);
    const m = String(b.loc?.value || "").match(/Point\(([-\d.eE]+) ([-\d.eE]+)\)/);
    const name = b.itemLabel?.value || qid;
    if (/^Q\d+$/.test(name)) continue;
    liste.push({ id: qid, name, beschreibung: b.itemDescription?.value || "", abstandKm: Math.round(Number(b.dist?.value || 0) * 10) / 10, bekanntheit: Number(b.links?.value || 0), lat: m ? Number(m[2]) : null, lon: m ? Number(m[1]) : null });
  }
  return liste.slice(0, limit);
}

// Meere/Ozeane grob nach Lage (wenn auf dem offenen Wasser nichts Genaueres zu finden ist). Wikidata-IDs geprüft 12/2026.
const MEERE = [
  ["Ostsee", "Q545", (la, lo) => la > 53.5 && la < 66 && lo > 9.5 && lo < 30.5],
  ["Nordsee", "Q1693", (la, lo) => la > 51 && la < 61.5 && lo > -4 && lo < 9.5],
  ["Schwarzes Meer", "Q166", (la, lo) => la > 40.5 && la < 47 && lo > 27.5 && lo < 42],
  ["Mittelmeer", "Q4918", (la, lo) => la > 30 && la < 46 && lo > -6 && lo < 36.5],
  ["Rotes Meer", "Q23406", (la, lo) => la > 12.5 && la < 30 && lo > 32 && lo < 44 && lo - 32 < (30 - la) * 0.75 + 2],
  ["Persischer Golf", "Q34675", (la, lo) => la > 24 && la < 30.5 && lo > 48 && lo < 56.5],
  ["Golf von Mexiko", "Q12570", (la, lo) => la > 18 && la < 31 && lo > -98 && lo < -81],
  ["Karibisches Meer", "Q1247", (la, lo) => la > 9 && la < 22 && lo > -89 && lo < -60],
  ["Arktischer Ozean", "Q788", (la) => la > 66],
  ["Südlicher Ozean", "Q7354", (la) => la < -60],
  ["Indischer Ozean", "Q1239", (la, lo) => la < 30 && lo > 20 && lo < 120 && !(la > 0 && lo > 100)],
  ["Atlantischer Ozean", "Q97", (la, lo) => (la >= 8 ? lo > -82 && lo < 20 : lo > -70 && lo < 20)],
  ["Pazifischer Ozean", "Q98", () => true],
];
export const meerAn = (lat, lon) => { const m = MEERE.find(([, , t]) => t(lat, lon)); return m ? { name: m[0], id: m[1] } : null; };

/** OSM-Objekt ohne Wikidata → Steckbrief nur aus den Karten-Angaben (nichts dazu erfunden). */
function osmSteckbrief(d, lat, lon) {
  const t = d.extratags || {};
  const art = artAusOsm(d.category || d.class, d.type) || ORT_ALLGEMEIN;
  const fakten = [];
  const add = (label, wert, feld = label) => { if (wert) fakten.push({ feld, label, wert: String(wert) }); };
  if (t.ele) add("Höhe über dem Meer", `${zahl(Number(t.ele) || t.ele, 0)} m`, "hoehe");
  if (t.depth) add("Tiefe", `${t.depth} m`, "tiefe");
  if (t.height) add("Höhe", `${t.height} m`, "hoehe_bauwerk");
  if (t["building:levels"]) add("Stockwerke", t["building:levels"], "etagen");
  if (t.population) add("Einwohner", zahl(Number(t.population) || 0, 0), "einwohner");
  if (t.start_date) add("Entstanden / gegründet", t.start_date, "entstanden");
  if (t.operator) add("Betreiber", t.operator, "betreiber");
  if (t.brand) add("Marke", t.brand, "marke");
  if (t.website) add("Webseite", t.website, "webseite");
  const adr = d.address || {};
  const ortTeil = [adr.city || adr.town || adr.village || adr.municipality, adr.state, adr.country].filter(Boolean);
  if (ortTeil.length) add("Liegt in", [...new Set(ortTeil)].join(", "), "liegt_in");
  if (ALTER_WICHTIG.has(art.id) && !t.start_date) fakten.push({ feld: "alter", label: "Alter", wert: "keine gesicherte Angabe in den Quellen", leer: true });
  const typText = String(d.type || "").replace(/_/g, " ");
  const sb = {
    id: `osm:${d.osm_type}/${d.osm_id}`, name: d.name, beschreibung: art.id === "ort" ? `OpenStreetMap: ${typText}` : art.name,
    art: { id: art.id, name: art.name, icon: art.icon }, fakten, text: "", bild: null,
    koordinaten: { lat: Number(d.lat) || lat, lon: Number(d.lon) || lon },
    links: { osm: `https://www.openstreetmap.org/${d.osm_type}/${d.osm_id}` },
    quellen: [{ name: "OpenStreetMap", url: `https://www.openstreetmap.org/${d.osm_type}/${d.osm_id}`, lizenz: "ODbL · © OpenStreetMap-Mitwirkende" }],
    marke: t["brand:wikidata"] && /^Q\d+$/.test(t["brand:wikidata"]) ? { id: t["brand:wikidata"], name: t.brand || "Marke" } : null,
    nurKarte: true,
  };
  sb.sprechtext = `Das ist ${sb.name}${art.id !== "ort" ? `, ${art.name}` : ""}. Mehr steht in den offenen Karten dazu nicht.`;
  return sb;
}

function anDerStelle(d, lat, lon, zoom) {
  const bb = (d.boundingbox || []).map(Number);
  if (bb.length === 4 && lat >= bb[0] && lat <= bb[1] && lon >= bb[2] && lon <= bb[3]) return true;
  return abstandKm({ lat, lon }, { lat: Number(d.lat), lon: Number(d.lon) }) <= radiusKm(zoom) / 3;
}

// Zuletzt angesehene Stelle (für „Was ist das für ein See?“)
let blick = null;
export function merkeBlick(b) {
  const lat = Number(b?.lat), lon = Number(b?.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90) return null;
  blick = { lat, lon: ((lon + 540) % 360) - 180, zoom: Math.max(1, Math.min(19, Number(b.zoom) || 6)), t: Date.now(), name: b.name ? String(b.name).slice(0, 120) : null };
  return blick;
}
export const letzterBlick = (maxMs = 15 * 60e3) => (blick && Date.now() - blick.t < maxMs ? blick : null);
// v10.5.1: die zuletzt angetippte Stelle selbst (nicht die Wikidata-Koordinate des Flusses) – für „bau mir hier eine Brücke“
let tipp = null;
export const letzterTipp = (maxMs = 5 * 60e3) => (tipp && Date.now() - tipp.t < maxMs ? tipp : null);

/**
 * Was liegt an dieser Stelle? → { haupt: Steckbrief, nah: [...], stelle }
 * meer = der Globus meldet „kein Land hier“.
 */
export async function steckbriefAn(lat, lon, { zoom = 8, meer = false } = {}) {
  lat = Number(lat); lon = ((Number(lon) + 540) % 360) - 180;
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90) throw new Error("Ungültige Stelle");
  merkeBlick({ lat, lon, zoom });
  tipp = { lat, lon, t: Date.now() };
  const r = radiusKm(zoom);
  const [nom, nah] = await Promise.all([
    nominatimAn(lat, lon, zoom).catch(() => null),
    zoom >= 7 ? inDerNaehe(lat, lon, { radius: r, limit: 10 }).catch(() => []) : Promise.resolve([]),
  ]);
  let haupt = null;
  if (nom && anDerStelle(nom, lat, lon, zoom)) {
    const qid = nom.extratags?.wikidata;
    const hinweis = artAusOsm(nom.category || nom.class, nom.type)?.id || null;
    if (qid && /^Q\d+$/.test(qid)) { try { haupt = await steckbriefZu(qid, { artHinweis: hinweis }); } catch (e) { if (e.verboten) throw e; } }
    if (!haupt) haupt = osmSteckbrief(nom, lat, lon);
  }
  if (!haupt && (meer || (!nom && zoom < 7))) {
    const m = meerAn(lat, lon);
    if (m && meer) { try { haupt = await steckbriefZu(m.id, { artHinweis: "meer" }); } catch { /* weiter unten */ } }
  }
  if (!haupt && nah.length) {
    // Bekannteste Sache in der Nähe, nahe Dinge leicht bevorzugt
    const best = [...nah].sort((a, b) => b.bekanntheit / (1 + a.abstandKm / r * 2) - a.bekanntheit / (1 + b.abstandKm / r * 2))[0];
    try { haupt = await steckbriefZu(best.id); } catch { /* nichts */ }
  }
  const nahOhne = nah.filter((x) => x.id !== haupt?.id).slice(0, 8);
  return { haupt, nah: nahOhne, stelle: { lat, lon, zoom } };
}

/** Steckbrief nach Name („Bodensee“, „Zugspitze“, „Siemens“). art = gewünschte Art (aus „der See …“). */
export async function steckbriefNachName(name, { art = null } = {}) {
  const q = String(name || "").trim().slice(0, 80);
  if (q.length < 2) return null;
  const { treffer } = await wikidataSuche(q, { limit: 7 });
  const wunsch = art ? ART_NACH_ID[art] : null;
  let erster = null;
  for (const t of treffer.slice(0, 5)) {
    if (/begriffskl|disambiguation|wikimedia-liste|wikimedia list/i.test(t.description || "")) continue;
    let sb;
    try { sb = await steckbriefZu(t.id, { artHinweis: art }); } catch (e) { if (e.verboten) continue; continue; }
    if (!wunsch || sb.art.id === wunsch.id) return sb;
    erster ||= sb;
  }
  return erster;
}

// ---------------------------------------------------------------- Sprache
const norm = (t) => String(t || "").toLowerCase().replace(/[„“"!?¿.,;:]/g, " ").replace(/\s+/g, " ").trim()
  .replace(/^(hey |hallo |ok |okay )?(friday|freitag)( |$)/, "").replace(/^(bitte |sag mir |sag mal |kannst du mir sagen )/, "").replace(/ (bitte|mal|da|denn|eigentlich)$/g, "").trim();
const ART_LOS = /^(der |die |das |den |dem |des |ein |eine |einen )/;
const ohneArtikel = (s) => String(s).replace(ART_LOS, "").trim();

const FRAGE_FELD = {
  tief: ["tiefe"], hoch: ["hoehe", "hoehe_bauwerk"], groß: ["flaeche", "mitarbeiter", "umsatz", "einwohner", "laenge"], gross: ["flaeche", "mitarbeiter", "umsatz", "einwohner", "laenge"],
  lang: ["laenge"], breit: ["breite"], alt: ["alter", "entstanden"],
};
const SPRICH_FELD = { tiefe: "an der tiefsten Stelle", hoehe: "hoch", hoehe_bauwerk: "hoch", flaeche: "groß", laenge: "lang", breite: "breit" };

function antwortAufFrage(sb, wort) {
  const felder = FRAGE_FELD[wort] || [];
  const f = felder.map((x) => sb.fakten.find((y) => y.feld === x && !y.leer)).find(Boolean);
  if (!f) {
    if (wort === "alt") return `Wie alt ${sb.name} ist, steht in den offenen Quellen nicht gesichert drin. Ich zeig dir den Steckbrief.`;
    return `${sb.name}: Dazu steht in Wikidata keine Zahl. Ich zeig dir den Steckbrief.`;
  }
  if (f.feld === "alter") return f.lang ? `${sb.name}: ${f.wert}` : `${sb.name} ist entstanden ${sprechbar(f.wert)}.`;
  if (f.feld === "entstanden") return `${sb.name}: entstanden beziehungsweise gegründet ${sprechbar(f.wert)}.`;
  if (f.feld === "tiefe") return `${sb.name} ist an der tiefsten Stelle ${sprechbar(f.wert)} tief.`;
  if (SPRICH_FELD[f.feld]) return `${sb.name} ist ${sprechbar(f.wert)} ${SPRICH_FELD[f.feld]}.`;
  return `${sb.name}: ${f.label} ${sprechbar(f.wert)}.`;
}

const aktion = (sb) => [`steckbrief:${sb.id}`];
const KEIN_NAME = /\b(iss|satellit|satelliten|schiff|schiffe|flugzeug|flugzeuge|auto|autos|modell|haus|wohnung|werkstatt|wetter|uhrzeit|zeit|mein|meine|dein|deine|friday|lage|welt|weltgeschehen|ich|du|er|sie|es|wir|ihr)\b/;

/** Sprachbefehle. Gibt { answer, actions } oder null (dann ist ein anderer Teil von Friday dran). */
export async function quickCommand(text) {
  const t = norm(text);
  if (!t || t.length > 120) return null;
  let m;

  // „Was ist das für ein See/Berg …?“ – bezieht sich auf die zuletzt angetippte bzw. angesehene Stelle
  if ((m = t.match(/^(?:was|welche[rsn]?) (?:ist|sind) (?:das|der|die|dies|dieser|diese|dieses) (?:hier |da |dort )?(?:für (?:ein|eine|einen) )?(see|stausee|teich|meer|ozean|bucht|fluss|bach|kanal|berg|gipfel|hügel|huegel|vulkan|gebirge|gletscher|insel|wasserfall|wald|nationalpark|wüste|wueste|tal|stadt|dorf|ort|firma|unternehmen|fabrik|werk|gebäude|gebaeude|turm|brücke|bruecke|burg|schloss|kirche|museum|stadion|flughafen|bauwerk)(?: hier| da| dort)?$/))) {
    const art = artAusWort(m[1]);
    const b = letzterBlick();
    if (!b) return { answer: `Tipp erst auf dem Globus oder der Karte auf die Stelle, Boss. Dann sag ich dir, was für ein ${m[1].replace(/^./, (c) => c.toUpperCase())} das ist.`, actions: ["weltgeschehen"] };
    const liste = await inDerNaehe(b.lat, b.lon, { radius: Math.max(radiusKm(b.zoom) * 2, art.id === "see" || art.id === "meer" ? 40 : 8), klassen: art.wd.slice(0, 8), limit: 3 }).catch(() => []);
    if (!liste.length) return { answer: `Da finde ich in den offenen Daten keinen Eintrag zu einem ${art.name} in der Nähe.`, actions: [] };
    const sb = await steckbriefZu(liste[0].id, { artHinweis: art.id });
    return { answer: sb.sprechtext, actions: aktion(sb) };
  }
  // „Was ist das (hier)?“ – nur, wenn gerade auf Globus/Karte getippt wurde (sonst ist vielleicht die Kamera gemeint)
  if (/^was (?:ist|siehst du) (?:das|dort|da|hier)(?: hier| da| dort| unten)?$|^was ist an dieser stelle$|^was liegt (?:hier|da|dort)$/.test(t)) {
    const b = letzterBlick(10 * 60e3);
    if (!b) return null;
    const r = await steckbriefAn(b.lat, b.lon, { zoom: b.zoom });
    if (!r.haupt) return { answer: "An dieser Stelle ist in den offenen Karten nichts Bekanntes eingetragen.", actions: [] };
    return { answer: r.haupt.sprechtext, actions: aktion(r.haupt) };
  }
  // „Wie tief ist der Bodensee?“, „Wie hoch ist die Zugspitze?“, „Wie alt ist der Baikalsee?“
  if ((m = t.match(/^wie (tief|hoch|groß|gross|lang|breit|alt) (?:ist|sind|war) (.{2,60})$/))) {
    const name = ohneArtikel(m[2]);
    const geo = artAusWort(name);
    // „wie groß/alt/hoch …“ ist oft etwas anderes (Personen, Dinge) → nur bei Erdkunde-Wörtern oder wenn der Globus gerade benutzt wird
    if (KEIN_NAME.test(name) || findeLand(name)) return null;
    const sb = await steckbriefNachName(name, { art: geo?.id || null }).catch(() => null);
    if (!sb) return m[1] === "tief" ? { answer: `Zu ${name} finde ich in Wikidata nichts.`, actions: [] } : null;
    // Ohne Erdkunde-Wort und ohne Globus nur, wenn der Treffer eindeutig ein Ort/Berg/See/Firma ist und der Name passt
    if (m[1] !== "tief" && !geo && !letzterBlick()) {
      const a = sb.name.toLowerCase(), n = name.toLowerCase();
      if (sb.art.id === "ort" || !(a.includes(n) || n.includes(a))) return null;
    }
    return { answer: antwortAufFrage(sb, m[1]), actions: aktion(sb) };
  }
  // „Was macht die Firma Siemens?“, „Wie viele Mitarbeiter hat BMW?“, „Steckbrief Firma Bosch“
  if ((m = t.match(/^(?:was (?:macht|ist|produziert|stellt) (?:die firma|das unternehmen|der konzern) (.{2,50}?)(?: her)?|was für (?:eine firma|ein unternehmen) ist (.{2,50})|wie viele mitarbeiter hat (?:die firma |das unternehmen |der konzern )?(.{2,50})|wie viel umsatz (?:macht|hat) (?:die firma |das unternehmen |der konzern )?(.{2,50})|(?:steckbrief|infos?|informationen) (?:zur|zu der|über die|ueber die|von der) firma (.{2,50}))$/))) {
    const name = ohneArtikel(m[1] || m[2] || m[3] || m[4] || m[5]);
    if (KEIN_NAME.test(name)) return null;
    const sb = await steckbriefNachName(name, { art: "firma" }).catch(() => null);
    if (!sb) return { answer: `Zur Firma ${name} finde ich in Wikidata nichts.`, actions: [] };
    let answer = sb.sprechtext;
    if (m[3]) { const f = sb.fakten.find((x) => x.feld === "mitarbeiter"); answer = f ? `${sb.name} hat ${sprechbar(f.wert)} Mitarbeiter${f.stand ? `, Stand ${f.stand}` : ""}.` : `Zur Mitarbeiterzahl von ${sb.name} steht in Wikidata nichts.`; }
    if (m[4]) { const f = sb.fakten.find((x) => x.feld === "umsatz"); answer = f ? `${sb.name} hatte ${sprechbar(f.wert)} Umsatz${f.stand ? `, Stand ${f.stand}` : ""}.` : `Zum Umsatz von ${sb.name} steht in Wikidata nichts.`; }
    if (m[1] && sb.text) answer = `${sb.name}: ${sb.text.split(/(?<=[.!?])\s/).slice(0, 2).join(" ")}`;
    return { answer, actions: aktion(sb) };
  }
  // „Steckbrief Zugspitze“, „Zeig mir den Steckbrief vom Bodensee“, „Infos über den Mount Everest auf dem Globus“
  if ((m = t.match(/^(?:(?:zeig|zeige)(?: mir)? )?(?:den |einen )?steckbrief (?:von |vom |zu |zum |zur |über |ueber |für |fuer )?(.{2,60})$/)) ||
      (m = t.match(/^(?:zeig|zeige)(?: mir)? (?:infos?|informationen) (?:zu|über|ueber|von|vom|zum|zur) (.{2,60}?) (?:auf dem globus|auf der karte)$/))) {
    const name = ohneArtikel(m[1]);
    if (KEIN_NAME.test(name) || findeLand(name)) return null;
    const sb = await steckbriefNachName(name, { art: artAusWort(name)?.id || null }).catch(() => null);
    if (!sb) return { answer: `Zu ${name} finde ich in Wikidata keinen Eintrag.`, actions: [] };
    return { answer: sb.sprechtext, actions: aktion(sb) };
  }
  return null;
}

// ---------------------------------------------------------------- Routen
export function steckbriefRouten(app, asyncRoute) {
  app.get("/api/steckbrief/punkt", asyncRoute(async (req, res) => {
    try {
      res.json(await steckbriefAn(req.query.lat, req.query.lon, { zoom: Number(req.query.zoom) || 8, meer: req.query.meer === "1" }));
    } catch (e) { res.status(e.verboten ? 403 : 400).json({ error: e.message }); }
  }));
  app.get("/api/steckbrief/nah", asyncRoute(async (req, res) => {
    const lat = Number(req.query.lat), lon = Number(req.query.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return res.status(400).json({ error: "Ungültige Stelle" });
    try { res.json({ nah: await inDerNaehe(lat, lon, { radius: radiusKm(Number(req.query.zoom) || 10), limit: 10 }) }); }
    catch (e) { res.json({ nah: [], fehler: e.message }); }
  }));
  app.post("/api/steckbrief/blick", (req, res) => { res.json({ ok: Boolean(merkeBlick(req.body || {})) }); });
  app.get("/api/steckbrief/:id", asyncRoute(async (req, res) => {
    const id = String(req.params.id);
    if (!/^Q\d+$/.test(id)) return res.status(400).json({ error: "Ungültige ID" });
    try { res.json(await steckbriefZu(id)); }
    catch (e) { res.status(e.verboten ? 403 : 502).json({ error: e.message }); }
  }));
}

/** Nur für Tests */
export function _leeren() { cache.clear(); blick = null; }
