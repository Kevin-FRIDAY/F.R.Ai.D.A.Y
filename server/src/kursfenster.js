// Kurs-Fenster (v7.8.0): „Friday, zeig mir Gold“ → eigenes Fenster mit Verlauf und allem, was dazugehört.
// Kevin hat beim Traden auf Fridays Frage „Soll ich dir was zeigen?“ mit „Gold“ geantwortet und wollte dann
// ein Fenster mit dem Gold-Verlauf sehen. Das gibt es jetzt für jeden Markt aus dem Katalog von Markt-Radar Plus
// (Gold, Silber, Öl, Bitcoin, DAX, Apple …) – ohne Claude, nur freie Quellen.
//
// Inhalt: Kurs + Tagesveränderung, Verlauf (1 Tag bis 1 Jahr, holt das Fenster selbst über /api/marktplus/markt),
// Kennzahlen (Trend, RSI, Schwankung, 52-Wochen-Spanne), bei Edelmetallen der Preis in Euro je Unze und je Gramm,
// „Dazu gehört“ (verwandte Märkte, z. B. bei Gold Silber, Platin und der Dollar), „Was den Kurs bewegt“ und
// aktuelle Schlagzeilen (Google News). Keine Anlageberatung, Friday kauft und verkauft hier nichts.
import { findeAuto } from "./autostudio.js";
import { KATALOG, eintragVon, findeMarkt, suche, verlauf, zahl } from "./marktplus.js";

const UA = { "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) F.R.Ai.D.A.Y", Accept: "application/rss+xml, text/xml, */*" };
const NEWS = () => String(process.env.FRIDAY_KURS_NEWS || "https://news.google.com").replace(/\/$/, "");
const UNZE_GRAMM = 31.1034768;

// Verwandte Märkte: was man beim Blick auf einen Markt gleich mit sehen will.
const DAZU = {
  "GC=F": [["SI=F", "Silber läuft oft mit Gold"], ["PL=F", "zweites Edelmetall"], ["EURUSD=X", "Gold wird in Dollar gehandelt"], ["DX-Y.NYB", "starker Dollar drückt oft auf Gold"], ["BTC-USD", "„digitales Gold“"]],
  "SI=F": [["GC=F", "großer Bruder"], ["PL=F", "Edelmetall"], ["HG=F", "Industriemetall"], ["EURUSD=X", "Handel in Dollar"]],
  "PL=F": [["PA=F", "Schwester-Metall"], ["GC=F", "Edelmetall"], ["SI=F", "Edelmetall"], ["EURUSD=X", "Handel in Dollar"]],
  "PA=F": [["PL=F", "Schwester-Metall"], ["GC=F", "Edelmetall"], ["EURUSD=X", "Handel in Dollar"]],
  "BZ=F": [["CL=F", "US-Öl"], ["NG=F", "Energie"], ["EURUSD=X", "Handel in Dollar"], ["^GDAXI", "Wirtschaft"]],
  "CL=F": [["BZ=F", "Nordsee-Öl"], ["NG=F", "Energie"], ["DX-Y.NYB", "Dollar"]],
  "BTC-USD": [["ETH-USD", "zweitgrößte Kryptowährung"], ["SOL-USD", "Krypto"], ["GC=F", "der „analoge“ Wertspeicher"], ["^NDX", "Technik-Aktien laufen oft mit"]],
  "ETH-USD": [["BTC-USD", "größte Kryptowährung"], ["SOL-USD", "Konkurrent"], ["LINK-USD", "baut auf Ethereum"]],
  "^GDAXI": [["^MDAXI", "mittlere Werte"], ["^STOXX50E", "Europa"], ["^GSPC", "USA"], ["EURUSD=X", "Euro"], ["SAP.DE", "schwerster DAX-Wert"]],
  "^GSPC": [["^NDX", "Technik"], ["^DJI", "Standardwerte"], ["^VIX", "Angst-Index"], ["^GDAXI", "Deutschland"]],
  "EURUSD=X": [["DX-Y.NYB", "Dollar-Index"], ["GC=F", "Gold in Dollar"], ["EURCHF=X", "Franken"], ["EURGBP=X", "Pfund"]],
};

// Kurzwissen „Was den Kurs bewegt“ – damit man den Verlauf einordnen kann.
const WISSEN = {
  "GC=F": ["Gold gilt als sicherer Hafen: Bei Krisen und Kriegen steigt die Nachfrage.", "Sinkende Zinsen helfen Gold meist, steigende Zinsen bremsen es (Gold bringt keine Zinsen).", "Gehandelt wird in US-Dollar je Feinunze (31,1 g). Ein schwacher Dollar macht Gold für Europäer günstiger.", "Zentralbanken (z. B. China, Polen, Indien) kaufen seit Jahren viel Gold."],
  "SI=F": ["Silber ist Edelmetall und Industriemetall zugleich (Solar, Elektronik).", "Schwankt deutlich stärker als Gold.", "Preis in US-Dollar je Feinunze (31,1 g)."],
  "PL=F": ["Platin steckt vor allem in Katalysatoren und in der Wasserstoff-Technik.", "Großteil kommt aus Südafrika und Russland, Störungen dort bewegen den Preis."],
  "PA=F": ["Palladium steckt fast nur in Benzin-Katalysatoren.", "Elektroautos brauchen keins, darum fiel der Preis seit 2022 stark."],
  "BZ=F": ["Brent ist die Nordsee-Referenz für Öl in Europa.", "OPEC+-Fördermengen, Konflikte im Nahen Osten und die Weltwirtschaft bewegen den Preis.", "Spürst du an der Zapfsäule mit ein paar Wochen Verzögerung."],
  "CL=F": ["WTI ist die US-Referenz für Öl.", "US-Lagerbestände (jeden Mittwoch) bewegen den Preis kurzfristig."],
  "BTC-USD": ["Bitcoin ist auf 21 Millionen Stück begrenzt.", "Bewegt sich oft mit Technik-Aktien und reagiert stark auf Zinsen und ETF-Zuflüsse.", "Schwankt sehr stark – 5 % an einem Tag sind normal."],
  "ETH-USD": ["Ethereum ist die Plattform für die meisten Krypto-Anwendungen.", "Läuft meist mit Bitcoin, schwankt aber stärker."],
  "^GDAXI": ["Die 40 größten deutschen Börsenfirmen.", "Der DAX ist ein Performance-Index: Dividenden werden eingerechnet.", "Hängt stark an Export, China und dem Euro."],
  "^GSPC": ["Die 500 größten US-Firmen – der wichtigste Aktienindex der Welt.", "Wenige Technik-Riesen (Apple, Microsoft, Nvidia) machen einen großen Teil aus."],
  "EURUSD=X": ["Zeigt, wie viele US-Dollar ein Euro kostet.", "Zinsunterschied zwischen EZB und US-Notenbank ist der größte Treiber."],
};
const WISSEN_GRUPPE = {
  rohstoffe: ["Rohstoffe werden meist in US-Dollar gehandelt, der Euro-Kurs spielt mit.", "Angebot (Förderung, Ernte, Wetter) und Nachfrage der Weltwirtschaft bestimmen den Preis."],
  krypto: ["Kryptowährungen schwanken sehr stark und handeln rund um die Uhr.", "Bitcoin gibt meist die Richtung vor."],
  aktien: ["Quartalszahlen, Ausblick und die Zinsen bewegen eine Aktie am stärksten.", "Der Gesamtmarkt (Index) zieht einzelne Aktien oft mit."],
  indizes: ["Ein Index bündelt viele Aktien – gut, um die Stimmung am ganzen Markt zu sehen."],
  devisen: ["Wechselkurse hängen vor allem an den Zinsen der Notenbanken."],
};
const SUCHWORT = { "GC=F": "Goldpreis", "SI=F": "Silberpreis", "BZ=F": "Ölpreis", "CL=F": "Ölpreis WTI", "NG=F": "Gaspreis", "BTC-USD": "Bitcoin Kurs", "ETH-USD": "Ethereum Kurs", "^GDAXI": "DAX", "EURUSD=X": "Euro Dollar Kurs" };
const EDELMETALL = new Set(["GC=F", "SI=F", "PL=F", "PA=F"]);
const mitFrist = (p, ms) => Promise.race([p, new Promise((res) => setTimeout(() => res(null), ms))]);

/** Symbol aus Kürzel oder Name („Gold“, „gc=f“, „Bitcoin“). */
export function symbolVon(eingabe) {
  const s = String(eingabe || "").trim();
  if (!s) return null;
  const e = eintragVon(s);
  if (e) return e.symbol;
  const m = findeMarkt(s) || KATALOG.find((x) => x.name.toLowerCase() === s.toLowerCase());
  if (m) return m.symbol;
  // Ein echtes Börsenkürzel (z. B. „TIO=F“, „RIO“, „^IXIC“) darf direkt durch.
  return /^[A-Z0-9^][A-Z0-9^.=\-]{0,23}$/.test(s) && /[A-Z^=]/.test(s) ? s : null;
}

// Dinge ohne Börsenkurs: Friday sagt das ehrlich, statt Zahlen zu erfinden (Kevin: „nur aktuelle Daten“).
const OHNE_KURS = [
  [/^(?:rubine?n?|saphire?n?|smaragde?n?|edelsteine?n?|halbedelsteine?n?|opale?n?|jade|turmaline?n?|topase?n?|amethyste?n?|aquamarine?n?|granate?n?|tansanite?n?|spinelle?n?)$/, (n) => `Für ${n} gibt es keinen Börsenkurs und keine freie Live-Preisquelle. Der Preis hängt bei jedem Stein von Größe, Farbe, Reinheit und Herkunft ab und wird beim Händler oder in Auktionen ausgehandelt. Darum zeige ich dir lieber nichts Erfundenes. Echte Live-Kurse habe ich zum Beispiel für Gold, Silber, Platin und Palladium.`],
  [/^(?:diamanten?|brillanten?)$/, () => "Für Diamanten gibt es keinen öffentlichen Live-Kurs. Händler nutzen kostenpflichtige Preislisten, und jeder Stein hat einen eigenen Preis nach Karat, Farbe, Reinheit und Schliff. Ich zeige dir deshalb keine erfundenen Zahlen. Echte Live-Kurse habe ich für Gold, Silber, Platin und Palladium."],
  [/^(?:bernstein|perlen?|korallen?)$/, (n) => `Für ${n} gibt es keinen Börsenkurs, nur Händlerpreise je Stück. Erfundene Zahlen zeige ich dir nicht.`],
  [/^(?:lithium|kobalt|cobalt|nickel|zink|zinn|blei|uran|seltene erden|neodym|wolfram|mangan|titan)$/, (n) => `Für ${n} habe ich keine freie Live-Quelle mit Kursverlauf. Die Börsenpreise dafür (zum Beispiel an der Londoner Metallbörse) gibt es nur gegen Gebühr. Ich zeige dir lieber nichts Erfundenes. Echte Kurse habe ich für Kupfer, Aluminium, Eisenerz und Stahl.`],
  // Firmen, die (Stand Ende 2026) nicht an der Börse sind – also gibt es keinen Aktienkurs.
  [/^(?:openai|open ai|anthropic|spacex|space x|stripe|bytedance|shein|databricks|celonis|xai|mistral ai|deepl)(?: aktie)?$/, (n) => `${n} ist nicht an der Börse, darum gibt es keinen Aktienkurs. Es gibt nur Schätzungen aus Finanzierungsrunden, und die zeige ich dir nicht als Kurs. Echte Kurse habe ich zum Beispiel für Microsoft, Nvidia oder Google.`],
];
export function ohneKurs(rest) {
  const r = String(rest || "").trim();
  const SCHREIBWEISE = { openai: "OpenAI", "open ai": "OpenAI", spacex: "SpaceX", "space x": "SpaceX", bytedance: "ByteDance", deepl: "DeepL", xai: "xAI", "mistral ai": "Mistral AI" };
  const anzeige = SCHREIBWEISE[r.replace(/ aktie$/, "")] || r.charAt(0).toUpperCase() + r.slice(1);
  for (const [re, text] of OHNE_KURS) if (re.test(r)) return text(anzeige);
  return null;
}
const ART_OK = new Set(["Aktie", "ETF", "Index", "Devisen", "Krypto", "Rohstoff/Future"]);
async function sucheBoerse(name) {
  const s = await mitFrist(suche(name).catch(() => null), 9000);
  const t = (s?.treffer || []).filter((x) => !x.art || ART_OK.has(x.art));
  return t.find((x) => x.art === "Rohstoff/Future") || t[0] || null;
}

const newsCache = new Map(); // suchwort -> { at, liste }
async function schlagzeilen(suchwort) {
  const c = newsCache.get(suchwort);
  if (c && Date.now() - c.at < 15 * 60e3) return c.liste;
  const url = `${NEWS()}/rss/search?q=${encodeURIComponent(suchwort)}+when:3d&hl=de&gl=DE&ceid=DE:de`;
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`Google News ${r.status}`);
  const xml = await r.text();
  const dec = (s) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&").trim();
  const liste = [];
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const get = (tag) => dec(m[1].match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`))?.[1] || "");
    const quelle = get("source");
    let titel = get("title");
    if (quelle && titel.endsWith(` - ${quelle}`)) titel = titel.slice(0, -quelle.length - 3);
    const link = get("link");
    if (!titel || !/^https:\/\//.test(link)) continue;
    liste.push({ titel: titel.slice(0, 200), quelle: quelle.slice(0, 60), link, zeit: Date.parse(get("pubDate")) || null });
    if (liste.length >= 6) break;
  }
  newsCache.set(suchwort, { at: Date.now(), liste });
  if (newsCache.size > 60) newsCache.delete(newsCache.keys().next().value);
  return liste;
}


/** Alles fürs Fenster außer dem Verlauf selbst (den holt das Fenster je Zeitraum über /api/marktplus/markt). */
export async function kursfenster(eingabe) {
  let symbol = symbolVon(eingabe);
  const ohne = !symbol && ohneKurs(String(eingabe || "").toLowerCase());
  if (ohne) return { ok: false, ohneKurs: true, error: ohne };
  if (!symbol && String(eingabe || "").trim()) symbol = (await sucheBoerse(String(eingabe).trim()))?.symbol || null;
  if (!symbol) return { ok: false, error: "Dafür finde ich keinen aktuellen Kurs. Sag zum Beispiel Gold, Kupfer, Eisenerz, Öl, Bitcoin, DAX oder den Namen einer Aktie." };
  const eintrag = eintragVon(symbol);
  const dazuListe = (DAZU[symbol] || KATALOG.filter((m) => m.gruppe === eintrag?.gruppe && m.symbol !== symbol).slice(0, 4).map((m) => [m.symbol, ""]))
    .filter(([s]) => eintragVon(s));
  const [tag, dazu, euro, news] = await Promise.all([
    verlauf(symbol, "1T", { maxAlter: 2 * 60e3 }).catch(() => null),
    Promise.all(dazuListe.map(async ([s, warum]) => {
      const v = await mitFrist(verlauf(s, "1T", { maxAlter: 5 * 60e3 }).catch(() => null), 9000);
      return { symbol: s, name: eintragVon(s).name, warum, jetzt: v?.ok ? v.jetzt : null, veraenderung: v?.ok ? v.veraenderung : null, waehrung: v?.waehrung || "" };
    })),
    EDELMETALL.has(symbol) ? verlauf("EURUSD=X", "1T", { maxAlter: 10 * 60e3 }).catch(() => null) : null,
    mitFrist(schlagzeilen(SUCHWORT[symbol] || eintrag?.name || symbol).catch(() => []), 9000),
  ]);
  let inEuro = null;
  if (tag?.ok && euro?.ok && euro.jetzt > 0 && /usd/i.test(tag.waehrung || "USD")) {
    const unze = tag.jetzt / euro.jetzt;
    inEuro = { unze, gramm: unze / UNZE_GRAMM, kilo: (unze / UNZE_GRAMM) * 1000, eurusd: euro.jetzt };
  }
  if (!eintrag && !tag?.ok) return { ok: false, error: `Für ${eingabe} kommen gerade keine echten Kurse an. Erfundene Zahlen zeige ich nicht.` };
  return {
    ok: true, symbol, name: eintrag?.name || tag?.name || symbol, gruppe: eintrag?.gruppe || "",
    jetzt: tag?.ok ? tag.jetzt : null, veraenderung: tag?.ok ? tag.veraenderung : null, waehrung: tag?.waehrung || "",
    einheit: EDELMETALL.has(symbol) ? "je Feinunze" : /^(BZ|CL)=F$/.test(symbol) ? "je Barrel" : "",
    inEuro, dazu, wissen: WISSEN[symbol] || WISSEN_GRUPPE[eintrag?.gruppe] || [], news: news || [],
    hinweis: "Kurse von Yahoo Finance, Binance oder der EZB, teils verzögert. Keine Anlageberatung.",
  };
}

// ---------- Sprache (ohne Claude) ----------
const norm = (t) => String(t || "").toLowerCase().replace(/[„“”"'!?.,:;]/g, " ").replace(/\s+/g, " ").trim()
  .replace(/^(?:hey |hallo |hi |ok |okay )?(?:friday|freitag|fraiday)(?: |$)/, "").trim()
  .replace(/^(?:ja |ja gerne |gerne |klar |okay |ok |bitte )+/, "").trim()
  .replace(/(?: bitte| mal| doch| gerne)+$/, "").trim();
// Aktien heißen oft wie Apps oder Dienste („Netflix“, „Google“) – als einzelnes Wort oder mit „öffne“ nicht als Kurs.
const EINZELWORT_OK = (m) => m.gruppe !== "aktien";

/**
 * „zeig mir Gold“, „öffne den Goldkurs“, „Gold-Verlauf“, „ich will Gold sehen“, „Gold“ (als Antwort auf
 * „Soll ich dir was zeigen?“), „Bitcoin Chart“, „zeig mir die Apple-Aktie“.
 * Analyse-Fragen („wie steht Gold“, „Prognose für Gold“) beantwortet weiter Markt-Radar Plus – das öffnet
 * jetzt aber auch dieses Fenster.
 */
export async function quickCommand(text) {
  const t = norm(text);
  if (!t || t.length > 80) return null;
  const zusatzWort = "(?:kurs|preis|verlauf|kursverlauf|preisverlauf|chart|grafik|fenster|aktie|entwicklung|börsenkurs|marktpreis)";
  const zusatz = `(?:[- ]?${zusatzWort})?`;
  const art = "(?:den |das |die |dem |der |mal den |mal das |mal die )?";
  const vonX = "(?:(?:von|vom|für|fuer) (?:der |dem |den |die |das )?)?";
  const muster = [
    // 0: „zeig mir Gold“, „öffne den Goldkurs“, „zeig mir den Preis von Kupfer“
    new RegExp(`^(?:zeig|zeige|öffne|oeffne|mach|mache)(?: mir| uns)?(?: mal)? ${art}(?:${zusatzWort} ${vonX})?(.+?)${zusatz}(?: an| auf)?$`),
    // 1: „ich will Gold sehen“
    new RegExp(`^(?:ich will|ich möchte|ich würde gern|ich wuerde gern|lass mich|lass uns)(?: mal)? ${art}(?:${zusatzWort} ${vonX})?(.+?)${zusatz} sehen$`),
    // 2: „Goldpreis“, „Kupfer Verlauf“, „Preis von Eisen“
    new RegExp(`^(.+?)[- ]?${zusatzWort}(?: zeigen| anzeigen| öffnen| sehen)?$`),
    new RegExp(`^(?:der |den |die )?${zusatzWort} ${vonX}(.+?)(?: zeigen| anzeigen| öffnen| sehen)?$`),
    // 4: nur der Name („Gold“ als Antwort auf „Soll ich dir was zeigen?“)
    new RegExp(`^${art}(.+?)(?: zeigen| anzeigen| öffnen| sehen)?$`),
  ];
  const mitZusatz = new RegExp(`${zusatzWort}|börse|boerse`).test(t);
  // v9.5.0: „zeig mir den BMW M4 / Porsche 911 GT3 / Ford Mustang“ ist ein Auto fürs Auto-Studio, kein Aktienkurs.
  // Nur die Marke allein („zeig mir BMW“) bleibt der Kurs; mit Kurs-Wort („BMW Aktie“) sowieso.
  if (!mitZusatz) { const auto = findeAuto(t); if (auto && (auto.art !== "reihe" || /modell|reihe|\bautos?\b|vergleich/.test(t))) return null; }
  // Für die Yahoo-Suche nach Unbekanntem nur eindeutige Kurs-Wörter (nicht „Verlauf“ oder „Fenster“ – Chat-Verlauf, Logbuch-Fenster …).
  const kursWort = /(?:kurs|preis|aktie|chart|börse|boerse)/.test(t);
  const STOPP = /^(?:kurse?|preise?|verlauf|chart|aktien?|grafik|fenster|mein\b.*|dein\b.*|traden|trading|handel|depot|bot|markt|märkte|maerkte|budget|börse|boerse|wetter|lage|welt|bitte|alles|alle|was|das|es|ihn|sie)$/;
  for (let i = 0; i < muster.length; i++) {
    const m = t.match(muster[i]);
    if (!m) continue;
    const rest = m[1].trim().replace(/^(?:mal |den |das |die |der |dem )/, "").trim();
    if (!rest || rest.split(" ").length > 4) continue;
    if (/^(?:zeig|zeige|öffne|oeffne|mach|mache|ich|lass)\b/.test(rest)) continue; // „zeig mir den Kurs“ ist kein Markt namens „zeig mir den“
    // Ehrlich bleiben: Rubin, Diamant, Lithium … haben keinen freien Live-Kurs.
    const ohne = ohneKurs(rest);
    if (ohne) return { answer: ohne, actions: [] };
    const eintrag = findeMarkt(rest);
    if (eintrag) {
      // Muster 4 (nur ein Name, z. B. „Gold“) braucht einen eindeutigen Markt-Namen, der den ganzen Satz ausmacht.
      if (i === 4) {
        const genau = [eintrag.name.toLowerCase(), ...eintrag.worte].includes(rest);
        if (!genau || !EINZELWORT_OK(eintrag)) continue;
      }
      // Aktien: „zeig mir Google“ zeigt den Kurs (Kevins Wunsch), „öffne Google“/„mach Netflix an“ bleibt bei Apps/TV.
      if (i === 0 && !EINZELWORT_OK(eintrag) && !mitZusatz && !/^(?:zeig|zeige)\b/.test(t)) continue;
      return antwortFuer(eintrag.symbol, eintrag.name);
    }
    // Unbekannter Name, aber klar nach einem Kurs gefragt („zeig mir den Rheinmetall-Kurs“, „Preis von Lufthansa“):
    // bei Yahoo suchen. Ohne Kurs-Wort nicht, sonst würde „zeig mir Paris“ eine Aktie suchen.
    if (kursWort && i !== 4 && !STOPP.test(rest) && !/\b(?:mein|dein|unser)\b/.test(rest)) {
      const treffer = await sucheBoerse(rest);
      if (treffer) return antwortFuer(treffer.symbol, treffer.name, rest);
      return { answer: `Für ${rest} finde ich keinen aktuellen Kurs. Erfundene Zahlen zeige ich dir nicht.`, actions: [] };
    }
  }
  return null;
}

/**
 * Späte Runde (nach Ländern, Orten, Lexikon, vor Claude): „zeig mir Siemens Energy“, „zeig mir Palantir“ ohne Kurs-Wort.
 * Nur wenn Yahoo eine Aktie, einen ETF oder eine Kryptowährung findet, deren Name zum Gesagten passt.
 */
export async function spaetQuick(text) {
  const t = norm(text);
  const m = t.match(/^(?:zeig|zeige)(?: mir| uns)?(?: mal)? (?:den |die |das )?(.+?)(?: an)?$/);
  if (!m) return null;
  const rest = m[1].trim();
  if (!rest || rest.split(" ").length > 3 || rest.length < 2) return null;
  const ohne = ohneKurs(rest);
  if (ohne) return { answer: ohne, actions: [] };
  if (/^(?:mein|dein|unser|das|es|alles|mal|bitte|wie|was|wo|wer|wann)\b/.test(rest)) return null;
  const s = await mitFrist(suche(rest).catch(() => null), 8000);
  const treffer = (s?.treffer || []).find((x) => ["Aktie", "ETF", "Krypto"].includes(x.art)
    && (String(x.name || "").toLowerCase().includes(rest) || String(x.symbol || "").toLowerCase() === rest));
  return treffer ? antwortFuer(treffer.symbol, treffer.name) : null;
}

async function antwortFuer(symbol, name, gesucht = "") {
  const v = await mitFrist(verlauf(symbol, "1T", { maxAlter: 2 * 60e3 }).catch(() => null), 6000);
  const gefunden = gesucht && name && !name.toLowerCase().includes(gesucht.toLowerCase()) ? ` Gefunden habe ich ${name}.` : "";
  if (!v?.ok) return { answer: `Ich öffne ${name}, aber die Kurse kommen gerade nicht an. Ich zeige dir nur echte Daten, sobald sie da sind.${gefunden}`, actions: [`kurs:${symbol}`] };
  const w = v.waehrung === "USD" ? " Dollar" : v.waehrung === "EUR" ? " Euro" : v.waehrung ? ` ${v.waehrung}` : "";
  const ch = Number.isFinite(v.veraenderung) ? ` Heute ${v.veraenderung >= 0 ? "plus" : "minus"} ${Math.abs(v.veraenderung).toLocaleString("de-DE", { maximumFractionDigits: 1 })} Prozent.` : "";
  const alt = v.veraltet ? " Achtung, das ist der letzte bekannte Stand." : "";
  return { answer: `Hier ist ${name}, Boss.${gefunden} Steht bei ${zahl(v.jetzt)}${w}${EDELMETALL.has(symbol) ? " je Unze" : ""}.${ch}${alt}`, actions: [`kurs:${symbol}`] };
}

export function kursfensterRouten(app, asyncRoute) {
  app.get("/api/kursfenster", asyncRoute(async (req, res) => {
    const r = await kursfenster(String(req.query.symbol || req.query.name || ""));
    res.status(r.ok ? 200 : 404).json(r);
  }));
}

// Für Tests
export const _intern = { DAZU, norm };
