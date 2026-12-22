// v9.6.0 Mac-Steuerung: Friday bedient den ganzen Mac.
// - Sprachbefehle ohne Claude: jede installierte App öffnen/schließen/wechseln, Seiten in einem bestimmten Browser,
//   Tabs, Fenster anordnen, Tastenkürzel, Tippen, Zwischenablage, markierten Text vorlesen, Fotos, Notizen,
//   Ordner, Bildschirmfoto, Helligkeit, Scrollen.
// - Für Claude: Das Werkzeug "mac" hat dieselben Aktionen (plus Mausklick nach einem Blick auf den Bildschirm).
// Ausgeführt wird alles vom Mac-Agenten (mac-agent/steuerung.js); hier wird nur verstanden und übersetzt.
import * as agentHub from "./agent-hub.js";
import { aktiv as gaesteAktiv } from "./gaeste.js";
import { config } from "./config.js";
import { sag } from "./wortschatz.js";

const name = () => config.userName || "Boss";
// Für Tests austauschbar (echter Agent → Attrappe).
let hub = agentHub;
export function _setzeHub(h) { hub = h || agentHub; appsCache = { zeit: 0, apps: [] }; }
const isAgentOnline = () => hub.isAgentOnline();
const sendToAgent = (...a) => hub.sendToAgent(...a);

// Neue Aktionen des Mac-Agenten (zusätzlich zu den alten in tools.js).
export const NEUE_AKTIONEN = [
  "apps_installiert", "apps_laufend", "app_wechseln", "app_verstecken", "fenster", "taste", "tippen", "zwischenablage",
  "auswahl_lesen", "browser_oeffnen", "browser_seite", "browser_suchen", "fotos", "notiz_zeigen", "notiz_anhaengen",
  "ordner_oeffnen", "bildschirmfoto", "helligkeit", "menue_klick", "maus_klick", "scrollen",
];
// Im Gäste-Modus gesperrt: alles, was Privates liest oder in Apps schreibt.
const PRIVAT = new Set(["tippen", "zwischenablage", "auswahl_lesen", "browser_seite", "fotos", "notiz_zeigen", "notiz_anhaengen", "maus_klick", "menue_klick", "ordner_oeffnen", "taste"]);

export const TASTEN_NAMEN = [
  "enter", "tab", "leertaste", "escape", "loeschen", "entf", "links", "rechts", "runter", "hoch", "seite_runter", "seite_hoch", "anfang", "ende",
  "kopieren", "einfuegen", "ausschneiden", "rueckgaengig", "wiederholen", "alles_markieren", "speichern", "suchen", "drucken", "neu", "oeffnen",
  "schliessen", "minimieren", "vollbild", "verstecken", "andere_verstecken", "tab_neu", "tab_zu", "tab_wieder", "tab_weiter", "tab_zurueck",
  "neu_laden", "zurueck", "vor", "adressleiste", "groesser", "kleiner", "originalgroesse", "spotlight", "emoji", "app_wechseln",
  "fett", "kursiv", "unterstrichen", "bildschirmfoto_auswahl", "einstellungen_app",
];
export const BROWSER = {
  safari: "Safari", chrome: "Google Chrome", "google chrome": "Google Chrome", firefox: "Firefox", edge: "Microsoft Edge", "microsoft edge": "Microsoft Edge",
  brave: "Brave Browser", arc: "Arc", opera: "Opera", vivaldi: "Vivaldi", chromium: "Chromium", orion: "Orion", duckduckgo: "DuckDuckGo",
};
const BROWSER_RE = "safari|google chrome|chrome|firefox|microsoft edge|edge|brave|arc|opera|vivaldi|chromium|orion|duckduckgo";

// Bekannte Seiten für „öffne YouTube in Chrome“.
export const SEITEN = {
  youtube: "https://www.youtube.com", google: "https://www.google.com", netflix: "https://www.netflix.com", amazon: "https://www.amazon.de",
  "prime video": "https://www.primevideo.com", disney: "https://www.disneyplus.com", "disney plus": "https://www.disneyplus.com", spotify: "https://open.spotify.com",
  twitch: "https://www.twitch.tv", tiktok: "https://www.tiktok.com", instagram: "https://www.instagram.com", facebook: "https://www.facebook.com",
  whatsapp: "https://web.whatsapp.com", telegram: "https://web.telegram.org", gmail: "https://mail.google.com", "google maps": "https://maps.google.com",
  maps: "https://maps.google.com", x: "https://x.com", twitter: "https://x.com", reddit: "https://www.reddit.com", chatgpt: "https://chatgpt.com",
  claude: "https://claude.ai", ebay: "https://www.ebay.de", paypal: "https://www.paypal.com", wikipedia: "https://de.wikipedia.org", github: "https://github.com",
  linkedin: "https://www.linkedin.com", "google drive": "https://drive.google.com", icloud: "https://www.icloud.com", outlook: "https://outlook.live.com",
  "web.de": "https://web.de", "gmx": "https://www.gmx.net", bild: "https://www.bild.de", spiegel: "https://www.spiegel.de", tagesschau: "https://www.tagesschau.de",
};
// Suchdienste für „such bei YouTube nach …“.
export const SUCHE = {
  google: (q) => `https://www.google.com/search?q=${encodeURIComponent(q)}`,
  youtube: (q) => `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`,
  wikipedia: (q) => `https://de.wikipedia.org/w/index.php?search=${encodeURIComponent(q)}`,
  amazon: (q) => `https://www.amazon.de/s?k=${encodeURIComponent(q)}`,
  ebay: (q) => `https://www.ebay.de/sch/i.html?_nkw=${encodeURIComponent(q)}`,
  maps: (q) => `https://www.google.com/maps/search/${encodeURIComponent(q)}`,
  "google maps": (q) => `https://www.google.com/maps/search/${encodeURIComponent(q)}`,
  bilder: (q) => `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(q)}`,
  "google bilder": (q) => `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(q)}`,
};

// Deutsche Namen → Programmname am Mac. Alles andere wird in den installierten Apps gesucht.
export const ALIAS = {
  safari: "Safari", mail: "Mail", kalender: "Calendar", notizen: "Notes", "notizen app": "Notes", fotos: "Photos", "fotos app": "Photos", bilder: "Photos",
  musik: "Music", "apple music": "Music", nachrichten: "Messages", imessage: "Messages", karten: "Maps", "apple karten": "Maps", rechner: "Calculator",
  taschenrechner: "Calculator", finder: "Finder", terminal: "Terminal", facetime: "FaceTime", einstellungen: "System Settings",
  systemeinstellungen: "System Settings", erinnerungen: "Reminders", kontakte: "Contacts", "app store": "App Store", appstore: "App Store",
  podcasts: "Podcasts", vorschau: "Preview", textedit: "TextEdit", "text edit": "TextEdit", uhr: "Clock", wetter: "Weather", buecher: "Books",
  "bücher": "Books", aktien: "Stocks", sprachmemos: "Voice Memos", kurzbefehle: "Shortcuts", "wo ist": "Find My", "wo ist app": "Find My",
  aktivitaetsanzeige: "Activity Monitor", "aktivitätsanzeige": "Activity Monitor", festplattendienstprogramm: "Disk Utility",
  "bildschirmfoto app": "Screenshot", "quicktime": "QuickTime Player", "quicktime player": "QuickTime Player", "tv": "TV", "apple tv": "TV",
  "tv app": "TV", home: "Home", "home app": "Home", freeform: "Freeform", schach: "Chess", lexikon: "Dictionary", woerterbuch: "Dictionary",
  "wörterbuch": "Dictionary", "photo booth": "Photo Booth", garageband: "GarageBand", imovie: "iMovie", "i movie": "iMovie",
  chrome: "Google Chrome", "google chrome": "Google Chrome", firefox: "Firefox", edge: "Microsoft Edge", brave: "Brave Browser", arc: "Arc",
  word: "Microsoft Word", excel: "Microsoft Excel", powerpoint: "Microsoft PowerPoint", outlook: "Microsoft Outlook", teams: "Microsoft Teams",
  "vs code": "Visual Studio Code", vscode: "Visual Studio Code", "visual studio code": "Visual Studio Code", zoom: "zoom.us",
  whatsapp: "WhatsApp", telegram: "Telegram", discord: "Discord", slack: "Slack", spotify: "Spotify", blender: "Blender", freecad: "FreeCAD",
  pages: "Pages", numbers: "Numbers", keynote: "Keynote", xcode: "Xcode", "claude": "Claude", "chatgpt": "ChatGPT",
};

// Wörter, die nie als App gelten (sonst würde „öffne das Fenster“ eine App namens „Fenster“ suchen).
const KEINE_APP = new Set(["das", "die", "den", "es", "mal", "fenster", "tab", "seite", "datei", "ordner", "notiz", "album", "menü", "menue", "alles", "mac", "bildschirm", "licht", "tür", "tuer"]);

const normal = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/ß/g, "ss").replace(/[^a-z0-9+]+/g, "");

let appsCache = { zeit: 0, apps: [] };
async function installierte() {
  if (Date.now() - appsCache.zeit < 10 * 60_000 && appsCache.apps.length) return appsCache.apps;
  const r = await sendToAgent("apps_installiert", { value: "{}" }, 15000).catch(() => null);
  if (r?.ok && Array.isArray(r.apps)) appsCache = { zeit: Date.now(), apps: r.apps };
  return appsCache.apps;
}
export function _setzeAppsFuerTest(apps) { appsCache = { zeit: Date.now(), apps }; }

function abstand(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 9;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

/** Findet zu einem gesprochenen Namen die passende installierte App (oder null). */
export function findeAppIn(gesprochen, apps) {
  const roh = String(gesprochen || "").toLowerCase().replace(/^(die|das|den|meine?n?|mein)\s+/, "").replace(/\s+(app|programm|anwendung)$/, "").trim();
  if (!roh || KEINE_APP.has(roh)) return null;
  const alias = ALIAS[roh];
  const liste = apps || [];
  if (alias && (!liste.length || liste.includes(alias))) return alias;
  const n = normal(roh);
  if (n.length < 2) return null;
  const mitN = liste.map((a) => ({ a, n: normal(a) }));
  let t = mitN.find((x) => x.n === n);
  if (!t && n.length >= 3) t = mitN.find((x) => x.n.startsWith(n) || x.n.replace(/^(microsoft|google|adobe|apple)/, "").startsWith(n));
  if (!t && n.length >= 4) t = mitN.find((x) => x.n.includes(n));
  if (!t && n.length >= 5) t = mitN.map((x) => ({ ...x, d: abstand(n, x.n) })).filter((x) => x.d <= (n.length >= 8 ? 2 : 1)).sort((x, y) => x.d - y.d)[0];
  return t ? t.a : alias || null;
}

// Antwort des Agenten verständlich machen (auch für einen alten Agenten, der die Aktion noch nicht kennt).
function fehlerText(r) {
  if (!r) return "Der Mac hat nicht geantwortet.";
  if (r.error === "Unbekannte Aktion") return "Das kann der Mac-Teil von mir erst nach dem Update. Starte Friday einmal neu (oder installiere das Update), dann klappt es.";
  return r.error || "Das hat am Mac nicht geklappt.";
}
const agent = (action, value, ms = 20000) => sendToAgent(action, { value: typeof value === "string" ? value : JSON.stringify(value || {}) }, ms);

/** Übersetzt einen Aufruf des Claude-Werkzeugs "mac" mit den neuen Aktionen in einen Agenten-Befehl. */
export async function fuehreAus(input = {}) {
  const a = String(input.action || "");
  if (!NEUE_AKTIONEN.includes(a)) return { error: "Unbekannte Mac-Aktion" };
  if (PRIVAT.has(a) && gaesteAktiv()) return { error: "Im Gäste-Modus bediene ich den Mac nicht in privaten Apps." };
  const v = String(input.value ?? "");
  const app = input.app ? (findeAppIn(input.app, await installierte()) || String(input.app)) : "";
  let r;
  switch (a) {
    case "apps_installiert": r = await agent(a, {}); break;
    case "apps_laufend": r = await agent(a, {}); break;
    case "app_wechseln": r = await agent(a, app || findeAppIn(v, await installierte()) || v); break;
    case "app_verstecken": r = await agent(a, /^(alle|alles)$/i.test(v) ? { alle: true } : { app: app || findeAppIn(v, await installierte()) || v }); break;
    case "fenster": r = await agent(a, { was: v, app }); break;
    case "taste": r = await agent(a, { taste: v, app, mal: input.mal }); break;
    case "tippen": r = await agent(a, { text: input.text ?? v, app, enter: Boolean(input.enter) }, 30000); break;
    case "zwischenablage": r = await agent(a, input.text ? { aktion: "setzen", text: input.text } : { aktion: "lesen" }); break;
    case "auswahl_lesen": r = await agent(a, { app }); break;
    case "browser_oeffnen": {
      let url = v.trim();
      if (!/^https?:\/\//i.test(url)) url = SEITEN[url.toLowerCase()] || (/^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(url) ? `https://${url}` : SUCHE.google(url));
      r = await agent(a, { url, browser: input.browser || "" });
      break;
    }
    case "browser_suchen": {
      const dienst = SUCHE[String(input.dienst || "google").toLowerCase()] || SUCHE.google;
      r = await agent("browser_oeffnen", { url: dienst(input.text || v), browser: input.browser || "" });
      break;
    }
    case "browser_seite": r = await agent(a, { browser: input.browser || "" }); break;
    case "fotos": r = await agent(a, { aktion: input.dienst || (v ? "suchen" : "oeffnen"), text: input.text || v }, 60000); break;
    case "notiz_zeigen": r = await agent(a, { name: v }); break;
    case "notiz_anhaengen": r = await agent(a, { name: v, text: input.text || "" }); break;
    case "ordner_oeffnen": r = await agent(a, v); break;
    case "bildschirmfoto": r = await agent(a, {}); break;
    case "helligkeit": r = await agent(a, v === "runter" ? "runter" : "hoch"); break;
    case "menue_klick": r = await agent(a, { menue: v, punkt: input.text || "", app }); break;
    case "maus_klick": r = await agent(a, { x: input.x, y: input.y, art: input.art || "links" }); break;
    case "scrollen": r = await agent(a, { richtung: v === "hoch" ? "hoch" : "runter", app, mal: input.mal }); break;
    default: return { error: "Unbekannte Mac-Aktion" };
  }
  if (!r?.ok) return { error: fehlerText(r) };
  const { ok, ...rest } = r;
  return { ok: true, ...rest };
}

// ---------- Sprachbefehle ohne Claude ----------
const sauber = (text) => String(text || "").toLowerCase()
  .replace(/^(hey |ok |okay )?(friday|freitag)[,!.:]?\s*/, "")
  .replace(/^(bitte|kannst du( mir)?|könntest du|koenntest du|würdest du|wuerdest du)\s+/, "")
  .replace(/[?!.]+$/, "").replace(/\s+bitte$/, "").replace(/\s+/g, " ").trim()
  .replace(/^(\S+) (?:doch )?mal /, "$1 ");

const ok = (answer, ...actions) => ({ answer, actions: actions.length ? actions : ["mac"] });
const weg = () => ok(sag("macWeg", { name: name() }));
const zitat = (s, n = 500) => { const t = String(s || "").replace(/\s+/g, " ").trim(); return t.length > n ? `${t.slice(0, n).replace(/\s\S*$/, "")} …` : t; };

/** Ziel-Adresse aus „youtube“, „spiegel.de“ oder freiem Text. */
function zielAdresse(was) {
  const w = was.trim().replace(/^(die seite|die webseite|seite|webseite)\s+/, "");
  if (SEITEN[w]) return SEITEN[w];
  if (/^(https?:\/\/)?[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(w.replace(/\s+punkt\s+/g, "."))) {
    const u = w.replace(/\s+punkt\s+/g, ".");
    return /^https?:\/\//.test(u) ? u : `https://${u}`;
  }
  return SUCHE.google(w);
}

export async function quickCommand(text) {
  const t = sauber(text);
  if (!t || t.length > 300) return null;
  let m;

  // Hilfe
  if (/^(was kannst du (alles )?(am|auf dem|mit dem) mac|wie steuerst du (den|meinen) mac|mac steuerung|mac-steuerung)$/.test(t)) {
    return ok("Am Mac öffne, wechsle und schließe ich jede App, auch Chrome, Firefox und Co. Ich rufe Seiten in einem Browser deiner Wahl auf, suche bei Google oder YouTube, "
      + "mache Tabs auf und zu und ordne Fenster links, rechts oder groß an. Außerdem tippe ich Texte, drücke Tasten wie Kopieren oder Enter, lese dir die Zwischenablage "
      + "oder markierten Text vor, zeige Fotos und Alben, öffne Notizen und hänge etwas an, mache Bildschirmfotos und regle Helligkeit und Lautstärke. "
      + "Und wenn nichts davon passt, schaue ich auf den Bildschirm und klicke selbst. Sag zum Beispiel: Öffne YouTube in Chrome, oder: Fenster nach links.", "mac");
  }

  // ---------- Browser ----------
  // „öffne youtube in chrome“, „geh auf spiegel.de mit firefox“, „zeig mir wikipedia in safari“
  m = t.match(new RegExp(`^(?:öffne|oeffne|geh(?:e)? auf|ruf|zeig(?:e)?(?: mir)?|mach)\\s+(.{2,80}?)\\s+(?:in|mit|im|über|ueber)\\s+(?:dem\\s+|meinem\\s+)?(${BROWSER_RE})(?:\\s+(?:auf|an|browser))*$`));
  if (m && !/^(einen |ein )?(neuen )?tab$/.test(m[1])) {
    if (!isAgentOnline()) return weg();
    const browser = BROWSER[m[2]];
    const r = await agent("browser_oeffnen", { url: zielAdresse(m[1]), browser });
    return r?.ok ? ok(sag("browserIn", { browser }), "mac:browser_oeffnen") : ok(fehlerText(r));
  }
  // „such bei youtube nach katzenvideos (in firefox)“, „google nach rezepten“, „such auf amazon nach kopfhörern“
  m = t.match(new RegExp(`^(?:such(?:e)?|schau)(?: mir)?\\s+(?:bei|auf|in|über|ueber)\\s+(google bilder|google maps|google|youtube|wikipedia|amazon|ebay|maps|bilder)\\s+(?:nach\\s+)?(.{2,120}?)(?:\\s+(?:in|mit|im)\\s+(${BROWSER_RE}))?$`))
    || t.match(new RegExp(`^(google)(?:\\s+mal)?\\s+(?:nach\\s+)?(.{2,120}?)(?:\\s+(?:in|mit|im)\\s+(${BROWSER_RE}))?$`))
    || t.match(new RegExp(`^(?:such(?:e)?)\\s+(?:nach\\s+)?(.{2,120}?)\\s+(?:bei|auf|in)\\s+(google|youtube|wikipedia|amazon|ebay)(?:\\s+(?:in|mit|im)\\s+(${BROWSER_RE}))?$`));
  if (m) {
    let dienst = m[1], q = m[2];
    if (SUCHE[q] && !SUCHE[dienst]) [dienst, q] = [q, dienst]; // dritte Form: „such X bei youtube“
    if (SUCHE[dienst] && q && !/^(datei|dateien|notiz|notizen|fotos)\b/.test(q)) {
      if (!isAgentOnline()) return weg();
      const browser = m[3] ? BROWSER[m[3]] : "";
      const r = await agent("browser_oeffnen", { url: SUCHE[dienst](q), browser });
      return r?.ok ? ok(sag("suche", { was: q }), "mac:browser_suchen") : ok(fehlerText(r));
    }
  }
  // Tabs und Navigation
  const tabBefehle = [
    [/^(?:mach |öffne |oeffne )?(?:einen |ein )?neuen tab(?: auf)?(?: (?:in|im) (\S+(?: \S+)?))?$/, "tab_neu", "Neuer Tab ist offen."],
    [/^(?:schließ(?:e)?|schliess(?:e)?|mach) (?:den |diesen )?tab(?: zu)?$|^tab (?:schließen|schliessen|zu)$/, "tab_zu", "Tab ist zu."],
    [/^(?:hol(?:e)? )?(?:den )?(?:letzten |geschlossenen )?tab (?:wieder|zurück|zurueck)(?: (?:her|auf))?$/, "tab_wieder", "Der Tab ist wieder da."],
    [/^(?:nächster|naechster|nächsten|naechsten) tab$|^(?:geh(?:e)? )?(?:zum |einen )?tab (?:weiter|vor)$/, "tab_weiter", "Nächster Tab."],
    [/^(?:vorheriger|letzter|vorherigen) tab$|^(?:geh(?:e)? )?(?:einen )?tab zurück$/, "tab_zurueck", "Ein Tab zurück."],
    [/^(?:lade? (?:die )?seite neu|seite neu laden|aktualisier(?:e)? (?:die )?seite|neu laden|seite aktualisieren)$/, "neu_laden", "Seite lädt neu."],
    [/^(?:geh(?:e)? )?(?:eine seite )?zurück(?: im browser)?$|^(?:geh(?:e)? )?(?:eine seite )?zurueck(?: im browser)?$|^vorherige seite$/, "zurueck", "Eine Seite zurück."],
    [/^(?:geh(?:e)? )?(?:eine seite )?(?:vorwärts|vorwaerts)(?: im browser)?$|^nächste seite$/, "vor", "Eine Seite vor."],
  ];
  for (const [re, taste, antwort] of tabBefehle) {
    const tm = t.match(re);
    if (!tm) continue;
    if (!isAgentOnline()) return weg();
    const app = tm[1] && BROWSER[tm[1]] ? BROWSER[tm[1]] : "";
    const r = await agent("taste", { taste, app });
    return r?.ok ? ok(antwort, `mac:taste:${taste}`) : ok(fehlerText(r));
  }
  if (/^(?:welche|was für eine|auf welcher) (?:seite|webseite) (?:ist (?:gerade )?offen|bin ich|habe ich offen|hab ich offen)|^was ist (?:gerade )?im browser offen$|^was ist das für eine seite$/.test(t)) {
    if (!isAgentOnline()) return weg();
    const r = await agent("browser_seite", {});
    if (!r?.ok) return ok(fehlerText(r));
    if (r.offen === false || !r.titel) return ok("Gerade ist kein Browser mit einer Seite offen, außer meinem Dashboard.");
    let host = "";
    try { host = new URL(r.url).hostname.replace(/^www\./, ""); } catch { /* egal */ }
    return ok(`In ${r.browser} ist „${zitat(r.titel, 120)}“ offen${host ? `, auf ${host}` : ""}.`, "mac:browser_seite");
  }

  // ---------- Apps ----------
  if (/^(?:welche (?:apps|programme) (?:laufen|sind (?:gerade )?offen|hab ich offen)|was läuft (?:gerade )?(?:am|auf dem) mac|was laeuft (?:gerade )?(?:am|auf dem) mac|was ist (?:alles )?offen am mac)$/.test(t)) {
    if (!isAgentOnline()) return weg();
    const r = await agent("apps_laufend", {});
    if (!r?.ok) return ok(fehlerText(r));
    const apps = (r.apps || []).filter((a) => a !== "Finder");
    if (!apps.length) return ok("Außer dem Finder läuft gerade nichts.");
    const liste = apps.length > 1 ? `${apps.slice(0, -1).slice(0, 11).join(", ")} und ${apps[apps.length - 1]}` : apps[0];
    return ok(`Gerade laufen ${apps.length === 1 ? "eine App" : `${apps.length} Apps`}: ${liste}.`, "mac:apps_laufend");
  }
  if (/^(?:räum(?:e)? (?:den )?(?:bildschirm|schreibtisch|mac) auf|raeum(?:e)? (?:den )?(?:bildschirm|schreibtisch|mac) auf|versteck(?:e)? alles|alle fenster weg|blende alles aus|alle (?:anderen )?apps ausblenden)$/.test(t)) {
    if (!isAgentOnline()) return weg();
    const r = await agent("app_verstecken", { alle: true });
    return r?.ok ? ok(sag("versteckt"), "mac:app_verstecken") : ok(fehlerText(r));
  }
  m = t.match(/^(?:versteck(?:e)?|blende) (.{2,40}?)(?: aus)?$/);
  if (m && !/^alles$/.test(m[1])) {
    if (!isAgentOnline()) return null;
    const app = findeAppIn(m[1], await installierte());
    if (app) {
      const r = await agent("app_verstecken", { app });
      return r?.ok ? ok(`${app} ist ausgeblendet.`, "mac:app_verstecken") : ok(fehlerText(r));
    }
  }
  // „schließe Spotify“, „beende Word“, „mach Safari zu“
  m = t.match(/^(?:schließ(?:e)?|schliess(?:e)?|beende|beenden|quit) (?:die app |das programm )?(.{2,40}?)(?: app)?$/) || t.match(/^mach (?:die app |das programm )?(.{2,40}?) zu$/);
  if (m) {
    const ziel = m[1];
    if (!KEINE_APP.has(ziel) && !/^(den |das |die )?(tab|fenster|seite)$/.test(ziel) && isAgentOnline()) {
      const app = findeAppIn(ziel, await installierte());
      if (app) {
        const r = await agent("quit_app", app);
        return r?.ok ? ok(sag("beendet", { app }), "mac:quit_app") : ok(fehlerText(r));
      }
    }
  }
  // „wechsel zu Word“, „hol Safari nach vorne“, „geh zu Notizen“
  m = t.match(/^(?:wechsel(?:e)?|wechsle|spring(?:e)?|geh(?:e)?) (?:zu|zur|zum|in|nach) (?:der |dem |den )?(.{2,40}?)(?: app)?$/) || t.match(/^hol(?:e)? (.{2,40}?) (?:nach vorne|nach vorn|her)$/);
  if (m && isAgentOnline()) {
    const app = findeAppIn(m[1], await installierte());
    if (app) {
      const r = await agent("app_wechseln", app);
      return r?.ok ? ok(sag("gewechselt", { app }), "mac:app_wechseln") : ok(fehlerText(r));
    }
  }

  // ---------- Fenster ----------
  m = t.match(/^(?:(?:mach|schieb(?:e)?|leg(?:e)?|stell(?:e)?|pack(?:e)?) )?(?:das )?(?:(.{2,30}?)[- ])?fenster (?:nach |auf die |in die )?(links|rechts|oben|unten|linke hälfte|rechte hälfte|linke haelfte|rechte haelfte|groß|gross|maximieren|maximiert|ganz groß|in die mitte|mitte|mittig|klein|minimieren|weg|zu|schließen|schliessen|vollbild|im vollbild|neu)$/)
    || t.match(/^(?:öffne |oeffne |mach )?(?:ein )?(neues) fenster(?: auf)?$/);
  if (m) {
    const w0 = (m[2] || m[1] || "").replace(/ hälfte| haelfte/, "").replace(/^linke$/, "links").replace(/^rechte$/, "rechts");
    const was = { links: "links", rechts: "rechts", oben: "oben", unten: "unten", groß: "maximieren", gross: "maximieren", maximieren: "maximieren", maximiert: "maximieren", "ganz groß": "maximieren",
      "in die mitte": "mitte", mitte: "mitte", mittig: "mitte", klein: "minimieren", minimieren: "minimieren", weg: "minimieren", zu: "schliessen", schließen: "schliessen",
      schliessen: "schliessen", vollbild: "vollbild", "im vollbild": "vollbild", neu: "neu", neues: "neu" }[w0];
    if (was) {
      if (!isAgentOnline()) return weg();
      const app = m[2] && m[1] ? (findeAppIn(m[1], await installierte()) || "") : "";
      const r = await agent("fenster", { was, app });
      return r?.ok ? ok(sag("fenster"), `mac:fenster:${was}`) : ok(fehlerText(r));
    }
  }
  m = t.match(/^(?:mach |zeig(?:e)? |stell(?:e)? )?(.{2,30}?) (?:im |in den |auf )?vollbild$/);
  if (m && !/^(friday|dich|das dashboard|die welt|den globus|globus|das|es)$/.test(m[1]) && isAgentOnline()) {
    const app = findeAppIn(m[1], await installierte());
    if (app) {
      const r = await agent("fenster", { was: "vollbild", app });
      return r?.ok ? ok(`${app} ist im Vollbild.`, "mac:fenster:vollbild") : ok(fehlerText(r));
    }
  }

  // ---------- Tippen ----------
  // „tippe: Hallo zusammen“, „schreib in Notizen: Milch kaufen“, „schreib am Mac Guten Morgen und drück Enter“
  m = t.match(/^(?:tipp(?:e)?|diktier(?:e)?|schreib(?:e)? am mac)[:,]?\s+(.{1,2000})$/) || t.match(/^schreib(?:e)? (?:in|ins|bei) (?:die |das |den )?(.{2,30}?)[:,]\s*(.{1,2000})$/);
  if (m) {
    const appRoh = m.length > 2 && m[2] !== undefined ? m[1] : "";
    let inhalt = (m.length > 2 && m[2] !== undefined ? m[2] : m[1]).trim();
    const enter = /\s+und (?:drück(?:e)?|drueck(?:e)?) (?:auf )?(?:enter|eingabe|return)$|\s+und (?:schick(?:e)? (?:es |das )?ab|absenden)$/.test(inhalt);
    inhalt = inhalt.replace(/\s+und (?:drück(?:e)?|drueck(?:e)?) (?:auf )?(?:enter|eingabe|return)$|\s+und (?:schick(?:e)? (?:es |das )?ab|absenden)$/, "");
    if (gaesteAktiv()) return ok("Im Gäste-Modus tippe ich nichts am Mac.");
    if (!isAgentOnline()) return weg();
    const app = appRoh ? findeAppIn(appRoh, await installierte()) : "";
    if (appRoh && !app) return null; // „schreib in die Gruppe: …“ ist keine App → andere Module / Claude
    // Originalschreibweise (Groß/Klein) aus dem Ursprungstext nehmen.
    const original = String(text || "");
    const pos = original.toLowerCase().lastIndexOf(inhalt.slice(0, 20));
    const echt = pos >= 0 ? original.slice(pos, pos + inhalt.length) : inhalt;
    const r = await agent("tippen", { text: echt, app, enter }, 30000);
    return r?.ok ? ok(sag(enter ? "getipptEnter" : "getippt"), "mac:tippen") : ok(fehlerText(r));
  }

  // ---------- Tasten ----------
  const TASTE_WORTE = [
    [/^(?:drück(?:e)?|drueck(?:e)?) (?:auf )?(?:die )?(?:taste )?(enter|eingabe|return)$|^enter$/, "enter"],
    [/^(?:drück(?:e)?|drueck(?:e)?) (?:auf )?(?:die )?(?:taste )?(escape|esc)$/, "escape"],
    [/^(?:drück(?:e)?|drueck(?:e)?) (?:auf )?(?:die )?(?:taste )?tab$/, "tab"],
    [/^(?:drück(?:e)?|drueck(?:e)?) (?:auf )?(?:die )?leertaste$/, "leertaste"],
    [/^(?:drück(?:e)?|drueck(?:e)?) (?:auf )?(?:die )?(?:taste )?(?:pfeil |pfeiltaste )?(hoch|runter|links|rechts|nach oben|nach unten)$/, "pfeil"],
    [/^(?:kopier(?:e)?|kopieren)(?: das| es| den text| die auswahl)?$/, "kopieren"],
    [/^(?:füg(?:e)?|fueg(?:e)?) (?:das |es |den text )?ein$|^einfügen$|^einfuegen$/, "einfuegen"],
    [/^(?:schneid(?:e)? (?:das |es )?aus|ausschneiden)$/, "ausschneiden"],
    [/^(?:markier(?:e)? alles|alles markieren|wähl(?:e)? alles aus|alles auswählen|alles auswaehlen)$/, "alles_markieren"],
    [/^(?:speicher(?:e)? (?:das|die datei|das dokument|es)|datei speichern|dokument speichern)$/, "speichern"],
    [/^(?:(?:am mac|im programm|in der app) rückgängig|rückgängig am mac|(?:drück(?:e)? )?(?:cmd|command|befehl) z)$/, "rueckgaengig"],
    [/^(?:druck(?:e)? (?:das|die seite|das dokument|es)|seite drucken|dokument drucken)$/, "drucken"],
    [/^(?:mach )?(?:die )?(?:seite|schrift) (größer|groesser|kleiner)$|^(?:zoom(?:e)?|zoom) (rein|raus)$/, "zoom"],
    [/^(?:öffne |oeffne )?spotlight$/, "spotlight"],
  ];
  for (const [re, art] of TASTE_WORTE) {
    const tm = t.match(re);
    if (!tm) continue;
    if (gaesteAktiv()) return ok("Im Gäste-Modus bediene ich den Mac nicht.");
    if (!isAgentOnline()) return weg();
    let taste = art;
    if (art === "pfeil") taste = { hoch: "hoch", "nach oben": "hoch", runter: "runter", "nach unten": "runter", links: "links", rechts: "rechts" }[tm[1]];
    if (art === "zoom") taste = /größer|groesser|rein/.test(tm[1]) ? "groesser" : "kleiner";
    const r = await agent("taste", { taste });
    return r?.ok ? ok(sag("taste"), `mac:taste:${taste}`) : ok(fehlerText(r));
  }
  m = t.match(/^scroll(?:e)?(?: (?:mal|ein ?stück|etwas))? (?:nach )?(runter|unten|hoch|oben|rauf)(?: (?:in|bei) (.{2,30}))?$/);
  if (m) {
    if (!isAgentOnline()) return weg();
    const app = m[2] ? (findeAppIn(m[2], await installierte()) || "") : "";
    const r = await agent("scrollen", { richtung: /hoch|oben|rauf/.test(m[1]) ? "hoch" : "runter", app });
    return r?.ok ? ok(sag("taste"), "mac:scrollen") : ok(fehlerText(r));
  }

  // ---------- Zwischenablage & markierter Text ----------
  if (/^(?:was (?:ist|steht) in (?:der|meiner) zwischenablage|lies (?:mir )?(?:vor,? )?was ich kopiert hab(?:e)?|was hab(?:e)? ich kopiert|lies (?:mir )?die zwischenablage vor)$/.test(t)) {
    if (gaesteAktiv()) return ok("Im Gäste-Modus lese ich die Zwischenablage nicht vor.");
    if (!isAgentOnline()) return weg();
    const r = await agent("zwischenablage", { aktion: "lesen" });
    if (!r?.ok) return ok(fehlerText(r));
    if (!r.text?.trim()) return ok("Die Zwischenablage ist leer, oder es ist ein Bild drin.");
    return ok(`In der Zwischenablage steht: ${zitat(r.text)}`, "mac:zwischenablage");
  }
  if (/^(?:lies (?:mir )?(?:den )?markierten text vor|lies (?:mir )?vor,? was (?:ich )?markiert (?:ist|hab(?:e)?)|was (?:ist|hab(?:e)? ich) markiert|lies (?:mir )?das markierte vor|lies (?:mir )?die auswahl vor)$/.test(t)) {
    if (gaesteAktiv()) return ok("Im Gäste-Modus lese ich nichts vom Mac vor.");
    if (!isAgentOnline()) return weg();
    const r = await agent("auswahl_lesen", {});
    if (!r?.ok) return ok(fehlerText(r));
    if (r.leer || !r.text?.trim()) return ok(`In ${r.app || "der App"} ist gerade nichts markiert.`);
    return ok(zitat(r.text, 1500), "mac:auswahl_lesen");
  }

  // ---------- Fotos ----------
  m = t.match(/^(?:zeig(?:e)?|such(?:e)?|finde?)(?: mir)? (?:meine |in meinen |in den |aus meinen )?fotos (?:von|vom|mit|aus|zu|nach) (.{2,60})$/)
    || t.match(/^(?:such(?:e)?|finde?)(?: mir)? (?:in |bei )?(?:fotos|der fotos app|meiner mediathek)(?: nach)? (.{2,60})$/);
  if (m && /meine|fotos app|mediathek|in fotos|bei fotos/.test(t)) {
    if (gaesteAktiv()) return ok("Im Gäste-Modus zeige ich keine privaten Fotos.");
    if (!isAgentOnline()) return weg();
    const r = await agent("fotos", { aktion: "suchen", text: m[1] }, 60000);
    if (!r?.ok) return ok(fehlerText(r));
    return ok(r.anzahl ? `Ich hab ${r.anzahl === 1 ? "ein Foto" : `${r.anzahl} Fotos`} zu „${m[1]}“ gefunden. Fotos ist am Mac offen.` : `Zu „${m[1]}“ finde ich in deinen Fotos nichts.`, "mac:fotos");
  }
  m = t.match(/^(?:öffne|oeffne|zeig(?:e)?(?: mir)?) (?:das |mein )?(?:foto)?album (.{2,60})$/);
  if (m) {
    if (gaesteAktiv()) return ok("Im Gäste-Modus zeige ich keine privaten Fotos.");
    if (!isAgentOnline()) return weg();
    const r = await agent("fotos", { aktion: "album", text: m[1] }, 60000);
    return r?.ok ? ok(`Das Album „${r.album}“ ist offen${r.anzahl ? `, ${r.anzahl} Bilder` : ""}.`, "mac:fotos") : ok(fehlerText(r));
  }

  // ---------- Notizen ----------
  m = t.match(/^(?:öffne|oeffne|zeig(?:e)?(?: mir)?) (?:die |meine )?notiz (.{2,80})$/);
  if (m) {
    if (gaesteAktiv()) return ok("Im Gäste-Modus öffne ich keine Notizen.");
    if (!isAgentOnline()) return weg();
    const r = await agent("notiz_zeigen", { name: m[1] });
    return r?.ok ? ok(`Die Notiz „${r.notiz}“ ist offen.`, "mac:notiz_zeigen") : ok(fehlerText(r));
  }
  m = t.match(/^(?:häng(?:e)?|haeng(?:e)?|füg(?:e)?|fueg(?:e)?|schreib(?:e)?) (.{1,500}?) (?:an|in|zu|zur) (?:die |meine |der )?notiz (.{2,80}?)(?: an| hinzu| dazu| rein)?$/)
    || t.match(/^(?:füg(?:e)?|fueg(?:e)?|schreib(?:e)?) (?:zu|zur|in) (?:die |meine |der )?notiz (.{2,80}?) (?:hinzu|dazu)?[:,]\s*(.{1,500})$/);
  if (m) {
    const zweite = /^(?:füg|fueg|schreib)\S* (?:zu|zur|in) /.test(t) && t.includes(":");
    const [inhalt, notiz] = zweite ? [m[2], m[1]] : [m[1], m[2]];
    if (gaesteAktiv()) return ok("Im Gäste-Modus ändere ich keine Notizen.");
    if (!isAgentOnline()) return weg();
    const r = await agent("notiz_anhaengen", { name: notiz, text: inhalt });
    return r?.ok ? ok(`Steht jetzt in der Notiz „${r.notiz}“.`, "mac:notiz_anhaengen") : ok(fehlerText(r));
  }

  // ---------- Ordner ----------
  m = t.match(/^(?:öffne|oeffne|zeig(?:e)?(?: mir)?) (?:den |die |das |meine?n? )?(?:ordner )?(downloads|schreibtisch|desktop|dokumente|icloud drive|icloud|papierkorb|programme)(?:[- ]ordner)?$/)
    || t.match(/^(?:öffne|oeffne|zeig(?:e)?(?: mir)?) (?:den |meinen )?(bilder|filme|musik|videos)[- ]?ordner$/);
  if (m) {
    if (gaesteAktiv()) return ok("Im Gäste-Modus öffne ich keine privaten Ordner.");
    if (!isAgentOnline()) return weg();
    const r = await agent("ordner_oeffnen", m[1]);
    return r?.ok ? ok(`Der Ordner ${m[1].charAt(0).toUpperCase() + m[1].slice(1)} ist offen.`, "mac:ordner_oeffnen") : ok(fehlerText(r));
  }

  // ---------- Bildschirmfoto, Helligkeit ----------
  if (/^(?:mach (?:ein(?:en)? )?(?:bildschirmfoto|screenshot)(?: (?:vom|von meinem) (?:mac|bildschirm))?|bildschirmfoto machen|screenshot machen|speicher(?:e)? den bildschirm)$/.test(t)) {
    if (!isAgentOnline()) return weg();
    const r = await agent("bildschirmfoto", {});
    return r?.ok ? ok(`${sag("foto")} Es liegt im Archiv unter Bildschirmfotos.`, "mac:bildschirmfoto") : ok(fehlerText(r));
  }
  m = t.match(/^(?:mach )?(?:den )?(?:bildschirm|display|monitor) (heller|dunkler)$|^helligkeit (hoch|rauf|runter|höher|hoeher|niedriger)$/);
  if (m) {
    if (!isAgentOnline()) return weg();
    const hoch = /heller|hoch|rauf|höher|hoeher/.test(m[1] || m[2]);
    const r = await agent("helligkeit", hoch ? "hoch" : "runter");
    return r?.ok ? ok(hoch ? "Etwas heller." : "Etwas dunkler.", "mac:helligkeit") : ok(fehlerText(r));
  }

  // ---------- Jede installierte App öffnen ----------
  // „öffne Pixelmator“, „starte Excel“, „mach GarageBand auf“, „ruf die Aktivitätsanzeige auf“.
  // Läuft spät: Fridays eigene Fenster, App-Zentrale und Webseiten sind vorher schon dran.
  m = t.match(/^(?:öffne|oeffne|öffnen|starte|start|ruf(?:e)?) (?:mir )?(?:die app |das programm |die anwendung )?(.{2,40}?)(?: auf)?(?: (?:am|auf dem) mac)?$/) || t.match(/^mach (?:mir )?(?:die app |das programm )?(.{2,40}?) auf$/);
  if (m && isAgentOnline()) {
    const app = findeAppIn(m[1], await installierte());
    if (app) {
      const r = await sendToAgent("open_app", { value: app });
      return r?.ok ? ok(sag("offen", { app }), "open_app") : ok(fehlerText(r));
    }
  }
  return null;
}

/** Kurzbeschreibung fürs Claude-Werkzeug "mac". */
export const WERKZEUG_TEXT =
  " Ganze Mac-Steuerung (v9.6.0): apps_laufend, apps_installiert, app_wechseln (app), app_verstecken (app oder value='alle'), " +
  "fenster (value=links|rechts|oben|unten|maximieren|mitte|vollbild|minimieren|schliessen|neu, optional app), " +
  `taste (value=${TASTEN_NAMEN.join("|")}, optional app, mal), tippen (text, optional app, enter=true zum Abschicken; schreibt in die App, nicht in Friday), ` +
  "zwischenablage (ohne text = vorlesen, mit text = setzen), auswahl_lesen (markierten Text holen), " +
  "browser_oeffnen (value=Adresse, Seitenname oder Suchbegriff, browser=safari|chrome|firefox|edge|brave|arc|opera|vivaldi), " +
  "browser_suchen (text=Suchbegriff, dienst=google|youtube|wikipedia|amazon|ebay|maps|bilder, optional browser), browser_seite (welche Seite ist offen), " +
  "fotos (dienst=suchen|album|oeffnen, text=Suchwort oder Albumname), notiz_zeigen (value=Notizname), notiz_anhaengen (value=Notizname, text=Zusatz), " +
  "ordner_oeffnen (value=downloads|schreibtisch|dokumente|bilder|filme|musik|programme|icloud|papierkorb|archiv), bildschirmfoto (speichert ins Archiv), " +
  "helligkeit (value=hoch|runter), scrollen (value=runter|hoch, optional app), menue_klick (value=Menü, text=Menüpunkt, optional app). " +
  "Wenn keine Aktion passt: erst screenshot_look (du bekommst das Bild mit Breite/Höhe), dann maus_klick mit x und y in Pixeln dieses Bildes (art=links|doppelt|rechts), " +
  "danach wieder screenshot_look zur Kontrolle. So bedienst du jede App, Schritt für Schritt. Nie Passwörter eintippen, nichts kaufen, nichts löschen ohne Boss' ausdrückliches Okay.";
