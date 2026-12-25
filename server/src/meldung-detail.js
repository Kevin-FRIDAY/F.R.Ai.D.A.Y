// v14.0.0 Feinschliff: Meldungen genauer und detaillierter.
// - landBezug(): Steht das Land (oder seine Hauptstadt, seine Bewohner) wirklich in der Schlagzeile?
//   Google News liefert bei „Italien“ auch Meldungen über Österreich. Solche Meldungen rutschen nach hinten.
// - themaVon(): Worum geht es? (Konflikt, Politik, Wirtschaft, Unglück, Justiz, Gesundheit, Wissenschaft, Sport)
// - zeitText(): „vor 20 Minuten“, „vor 3 Stunden“, „gestern“ – sprechbar.
// - meldungSatz(): eine Meldung mit Quelle, Alter und Bestätigungen, so wie Friday sie vorliest.
// Reine Rechenregeln, ohne Netz und ohne Claude.

const klein = (s) => String(s || "").toLowerCase();

// Bewohner, Hauptstädte auf Deutsch und gängige Kürzel. Alles andere erkennt der Wortstamm des Ländernamens.
const EXTRA = {
  "840": ["usa", "us-", "amerika", "washington", "weißes haus", "weisses haus", "trump", "pentagon"],
  "826": ["brit", "london", "england", "schott", "downing street"],
  "276": ["deutsch", "bundes", "berlin", "merz", "kanzler"],
  "250": ["franzö", "franzo", "paris", "élysée", "elysee", "macron"],
  "643": ["russ", "moskau", "kreml", "putin"],
  "156": ["chines", "peking", "beijing", "xi jinping"],
  "804": ["ukrain", "kiew", "kyjiw", "selenskyj"],
  "380": ["rom ", "roms", "römisch"],
  "724": ["madrid", "spani"],
  "792": ["türk", "tuerk", "ankara", "istanbul", "erdoğan", "erdogan"],
  "040": ["österreich", "oesterreich", "wien"],
  "756": ["schweiz", "bern ", "zürich", "zuerich", "genf"],
  "528": ["niederländ", "niederlaend", "holland", "amsterdam", "den haag"],
  "616": ["polni", "warschau"],
  "203": ["tschech", "prag"],
  "056": ["belgi", "brüssel", "bruessel"],
  "620": ["portugies", "lissabon"],
  "300": ["griech", "athen"],
  "208": ["dän", "daen", "kopenhagen"],
  "364": ["iran", "teheran"],
  "818": ["ägypt", "aegypt", "kairo"],
  "376": ["israel", "netanjahu", "jerusalem", "tel aviv"],
  "275": ["palästin", "palaestin", "gaza", "westjordanland"],
  "392": ["japan", "tokio"],
  "410": ["südkorea", "suedkorea", "seoul"],
  "408": ["nordkorea", "pjöngjang", "pjoengjang", "kim jong"],
  "356": ["indisch", "neu-delhi", "delhi", "modi "],
  "076": ["brasilian", "brasília", "brasilia", "rio de janeiro", "são paulo", "sao paulo"],
  "484": ["mexikan", "mexiko-stadt"],
  "124": ["kanad", "ottawa", "toronto"],
  "036": ["austral", "canberra", "sydney"],
  "682": ["saudi", "riad"],
  "760": ["syri", "damaskus"],
  "368": ["irak", "bagdad"],
  "887": ["jemen", "huthi", "sanaa"],
  "158": ["taiwan", "taipeh"],
  "784": ["emirat", "dubai", "abu dhabi"],
};

/** Wortstämme, an denen man ein Land in einer Schlagzeile erkennt. */
export function landStaemme(country) {
  const out = new Set(EXTRA[country?.id] || []);
  for (const wort of klein(country?.name).split(/[\s()-]+/)) {
    if (wort.length < 4 || ["und", "die", "der", "dem", "den", "rep.", "republik", "vereinigte", "vereinigtes"].includes(wort)) continue;
    out.add(wort.length > 6 ? wort.slice(0, wort.length - 2) : wort); // „italien“ → „itali“ (Italiens, italienisch)
  }
  const cap = klein(country?.cap);
  if (cap.length >= 4) out.add(cap);
  return [...out];
}

/** true, wenn die Schlagzeile das Land erkennbar nennt. */
export function landBezug(titel, country) {
  const t = ` ${klein(titel).replace(/[^\p{L}\p{N}-]+/gu, " ")} `;
  return landStaemme(country).some((s) => t.includes(s));
}

const THEMEN = [
  ["Konflikt", /krieg|angriff|angegriffen|rakete|drohne|militär|militaer|armee|soldat|truppen|gefecht|offensive|\bfront\b|beschuss|terror|anschlag|geisel|waffenruhe|waffenstillstand|feuerpause|\bnato\b|bombe|bomben/],
  ["Unglück", /erdbeben|tsunami|sturm|orkan|hurrikan|taifun|zyklon|\bflut|hochwasser|überschwemm|ueberschwemm|lawine|waldbrand|großbrand|grossbrand|\bbrand\b|brände|explosion|unwetter|vulkan|hitzewelle|dürre|duerre|unfall|absturz|abgestürzt|entgleis|tote bei|verletzte/],
  ["Politik", /regierung|wahl|präsident|praesident|minister|parlament|kanzler|partei|koalition|gipfel|abkommen|sanktion|diplomat|opposition|premier|abgeordnete|gesetz|reform|protest|demonstr/],
  ["Wirtschaft", /wirtschaft|börse|boerse|aktie|\bdax\b|inflation|\bzins|notenbank|zentralbank|konzern|unternehmen|export|import|\bzoll|zölle|haushalt|schulden|rezession|arbeitsmarkt|arbeitslos|insolvenz|ölpreis|oelpreis|bitcoin|\beuro\b|dollar/],
  ["Justiz", /gericht|urteil|anklage|prozess|polizei|festnahme|festgenommen|ermittl|razzia|\bmord|haft\b|verurteilt/],
  ["Gesundheit", /virus|pandemie|epidemie|krankheit|klinik|krankenhaus|impf|gesundheit|cholera|grippe/],
  ["Wissenschaft", /forscher|studie|wissenschaft|raumfahrt|\bnasa\b|\besa\b|satellit|\bki\b|künstliche intelligenz|kuenstliche intelligenz|klimawandel/],
  ["Sport", /fußball|fussball|bundesliga|champions league|weltmeister|\bwm\b|\bem\b|olymp|trainer|\bnba\b|\bnfl\b|formel 1|formel1|tennis|turnier|finale|transfer/],
];

/** Thema einer Schlagzeile oder null. */
export function themaVon(titel) {
  const t = klein(titel);
  for (const [name, re] of THEMEN) if (re.test(t)) return name;
  return null;
}

const ZAHL = ["null", "einer", "zwei", "drei", "vier", "fünf", "sechs", "sieben", "acht", "neun", "zehn", "elf", "zwölf"];

/** Sprechbares Alter einer Meldung: „gerade eben“, „vor 20 Minuten“, „vor drei Stunden“, „gestern“. */
export function zeitText(datum, now = Date.now()) {
  const t = Date.parse(datum || "");
  if (!Number.isFinite(t)) return "";
  const min = Math.round((now - t) / 60000);
  if (min < 0) return "gerade eben";
  if (min < 5) return "gerade eben";
  if (min < 55) return `vor ${Math.round(min / 5) * 5} Minuten`;
  const std = Math.round(min / 60);
  if (std === 1) return "vor einer Stunde";
  if (std < 24) return `vor ${ZAHL[std] || std} Stunden`;
  if (std < 48) return "gestern";
  return `vor ${ZAHL[Math.round(std / 24)] || Math.round(std / 24)} Tagen`;
}

/** Kurzform fürs Lesen (Liste im Dashboard, Prompt): „vor 3 Std.“ */
export function zeitKurz(datum, now = Date.now()) {
  const t = Date.parse(datum || "");
  if (!Number.isFinite(t)) return "";
  const min = Math.max(0, Math.round((now - t) / 60000));
  if (min < 60) return `vor ${min} Min.`;
  const std = Math.round(min / 60);
  return std < 48 ? `vor ${std} Std.` : `vor ${Math.round(std / 24)} Tagen`;
}

const QUELLE_SPRECHEN = { "tagesschau.de": "die Tagesschau", "Tagesschau": "die Tagesschau", "ZDFheute": "das ZDF", "DER SPIEGEL": "der Spiegel", "Spiegel": "der Spiegel", "FAZ": "die FAZ", "Süddeutsche Zeitung": "die Süddeutsche", "ZEIT ONLINE": "die Zeit", "Reuters": "Reuters", "dpa": "dpa", "WELT": "die Welt", "n-tv": "n-tv", "n-tv.de": "n-tv", "BILD": "Bild" };
const sprechQuelle = (q) => QUELLE_SPRECHEN[q] || String(q || "").replace(/\.(de|com|net|org|at|ch)$/i, "").trim();

/**
 * Eine Meldung, wie Friday sie vorliest:
 * „In Rom ist die Regierung zurückgetreten, meldet die Tagesschau vor zwei Stunden, von vier Quellen bestätigt“
 */
export function meldungSatz(titel, item = {}, now = Date.now()) {
  const teile = [String(titel || "").replace(/[.!?…]+$/, "")];
  const q = sprechQuelle(item.source);
  const z = zeitText(item.date, now);
  if (q && z) teile.push(`meldet ${q} ${z}`);
  else if (q) teile.push(`meldet ${q}`);
  if (Number(item.quellen) >= 2) teile.push(`von ${ZAHL[item.quellen] || item.quellen} Quellen bestätigt`);
  return teile.join(", ");
}

/** Meldungen eines Landes anreichern (thema, bezug) und Meldungen mit echtem Landesbezug nach vorn holen. */
export function anreichern(items = [], country = null) {
  const mit = items.map((it, i) => ({ ...it, thema: it.thema ?? themaVon(it.title), bezug: country ? landBezug(it.title, country) : true, _i: i }));
  if (country && mit.some((x) => x.bezug)) mit.sort((a, b) => Number(b.bezug) - Number(a.bezug) || a._i - b._i);
  return mit.map(({ _i, ...rest }) => rest);
}

/** Zeile für den Prompt der Lage-Einschätzung. */
export function promptZeile(it, i, now = Date.now()) {
  const meta = [zeitKurz(it.date, now), it.source, Number(it.quellen) > 1 ? `${it.quellen} Quellen` : "", it.thema || "", it.bezug === false ? "evtl. anderes Land" : ""].filter(Boolean).join(" · ");
  return `${i + 1}. ${it.title}${meta ? ` [${meta}]` : ""}`;
}
