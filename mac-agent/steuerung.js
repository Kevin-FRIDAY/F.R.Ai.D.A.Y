// v9.6.0 Mac-Steuerung: Friday bedient den ganzen Mac – jede installierte App, alle Browser, Fenster,
// Tastenkürzel, Tippen, Zwischenablage, Fotos, Notizen, Ordner, Bildschirmfoto, Helligkeit und Mausklicks.
//
// Sicherheitsregeln (wie im restlichen Agenten):
// - Keine beliebigen Shell-Befehle. Jede Aktion ist fest eingebaut.
// - Texte (App-Namen, Suchwörter, getippter Text) gehen als argv an AppleScript, nie in den Code.
// - Tastenkürzel nur aus einer festen Liste (kein Cmd+Q auf gut Glück, kein Herunterfahren).
// - Ist Fridays eigenes Dashboard vorne, tippt/klickt Friday nicht in sich selbst, sondern in die App dahinter.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

const HOME = os.homedir();
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
const jsonVal = (v) => { try { return JSON.parse(v || "{}") || {}; } catch { return {}; } };
const kurz = (s, n) => String(s ?? "").trim().slice(0, n);

// Bekannte Browser → Programmname am Mac. Chrome-Familie und Safari können per AppleScript Tabs lesen.
export const BROWSER = {
  safari: "Safari", chrome: "Google Chrome", "google chrome": "Google Chrome", firefox: "Firefox", "mozilla firefox": "Firefox",
  edge: "Microsoft Edge", "microsoft edge": "Microsoft Edge", brave: "Brave Browser", arc: "Arc", opera: "Opera",
  vivaldi: "Vivaldi", chromium: "Chromium", orion: "Orion", duckduckgo: "DuckDuckGo", "duck duck go": "DuckDuckGo", zen: "Zen",
};
const CHROME_ARTIG = new Set(["Google Chrome", "Microsoft Edge", "Brave Browser", "Arc", "Opera", "Vivaldi", "Chromium"]);
const BROWSER_APPS = new Set(Object.values(BROWSER));
// Fridays eigenes Dashboard (Mac oder Tailscale-Adresse).
const FRIDAY_URL = /^https?:\/\/(127\.0\.0\.1|localhost|[a-z0-9-]+\.[a-z0-9-]+\.ts\.net)(:\d+)?\//i;

// Tastenkürzel: Name → AppleScript-Zeile. Nur diese Liste, nichts Freies.
const T = (z, mod = "") => `keystroke "${z}"${mod ? ` using {${mod}}` : ""}`;
const K = (code, mod = "") => `key code ${code}${mod ? ` using {${mod}}` : ""}`;
export const TASTEN = {
  enter: K(36), eingabe: K(36), return: K(36), tab: K(48), leertaste: K(49), escape: K(53), esc: K(53),
  loeschen: K(51), entf: K(117), links: K(123), rechts: K(124), runter: K(125), hoch: K(126),
  seite_runter: K(121), seite_hoch: K(116), anfang: K(115), ende: K(119),
  kopieren: T("c", "command down"), einfuegen: T("v", "command down"), ausschneiden: T("x", "command down"),
  rueckgaengig: T("z", "command down"), wiederholen: T("z", "command down, shift down"), alles_markieren: T("a", "command down"),
  speichern: T("s", "command down"), suchen: T("f", "command down"), drucken: T("p", "command down"), neu: T("n", "command down"),
  oeffnen: T("o", "command down"), schliessen: T("w", "command down"), minimieren: T("m", "command down"),
  vollbild: T("f", "control down, command down"), verstecken: T("h", "command down"), andere_verstecken: T("h", "command down, option down"),
  tab_neu: T("t", "command down"), tab_zu: T("w", "command down"), tab_wieder: T("t", "command down, shift down"),
  tab_weiter: K(48, "control down"), tab_zurueck: K(48, "control down, shift down"),
  neu_laden: T("r", "command down"), zurueck: T("[", "command down"), vor: T("]", "command down"), adressleiste: T("l", "command down"),
  groesser: T("+", "command down"), kleiner: T("-", "command down"), originalgroesse: T("0", "command down"),
  spotlight: K(49, "command down"), emoji: K(49, "control down, command down"), app_wechseln: K(48, "command down"),
  fett: T("b", "command down"), kursiv: T("i", "command down"), unterstrichen: T("u", "command down"),
  bildschirmfoto_auswahl: T("4", "command down, shift down"), einstellungen_app: T(",", "command down"),
};

// Ordner, die Friday im Finder öffnen darf.
export const ORDNER = {
  downloads: "Downloads", schreibtisch: "Desktop", desktop: "Desktop", dokumente: "Documents", bilder: "Pictures",
  filme: "Movies", videos: "Movies", musik: "Music", programme: "/Applications", apps: "/Applications", home: "",
  benutzerordner: "", icloud: "Library/Mobile Documents/com~apple~CloudDocs", "icloud drive": "Library/Mobile Documents/com~apple~CloudDocs",
  papierkorb: ".Trash", archiv: "Friday-Archiv", "friday archiv": "Friday-Archiv", webseiten: "Friday-Webseiten", "friday videos": "Friday-Video",
};

// macOS-Rechte verständlich erklären statt AppleScript-Kauderwelsch.
export function rechteText(err) {
  const m = String(err?.message || err || "");
  if (/-1719|-25211|assistive|Hilfszugriff|Bedienungshilfen|nicht berechtigt, Tastatureingaben|not allowed to send keystrokes/i.test(m)) {
    return "macOS erlaubt Friday das Tippen und Klicken noch nicht. Einmalig: Systemeinstellungen → Datenschutz & Sicherheit → Bedienungshilfen → „node“ einschalten (mit + hinzufügen, falls es fehlt). Danach geht es sofort.";
  }
  if (/-1743|nicht berechtigt|not authorized|Not authorised/i.test(m)) {
    return "macOS fragt noch nach einer Erlaubnis. Systemeinstellungen → Datenschutz & Sicherheit → Automation → bei „node“ die App (z. B. System Events, Fotos oder Notizen) einschalten.";
  }
  return m.slice(0, 300);
}

export function macheSteuerung({ run, osa }) {
  const jxa = (code, ...args) => run("osascript", ["-l", "JavaScript", "-e", code, ...args.map(String)], 15000);
  const sys = (zeile) => osa(`tell application "System Events" to ${zeile}`);
  const mitRechten = async (fn) => { try { return await fn(); } catch (err) { throw new Error(rechteText(err)); } };

  // ---------- Was läuft, was ist vorne ----------
  // Fenster von vorne nach hinten (CoreGraphics), nur normale App-Fenster. Braucht keine Sonderrechte.
  const FENSTER_REIHE = `ObjC.import("CoreGraphics");
    const l = ObjC.deepUnwrap(ObjC.castRefToObject($.CGWindowListCopyWindowInfo(1 | 16, 0))) || [];
    const o = []; for (const w of l) { if (w.kCGWindowLayer === 0 && w.kCGWindowOwnerName && !o.includes(w.kCGWindowOwnerName)) o.push(w.kCGWindowOwnerName); }
    JSON.stringify(o);`;
  async function appReihe() {
    try { return JSON.parse(await jxa(FENSTER_REIHE)); } catch { return []; }
  }
  async function vorneApp() {
    try { return await sys("name of first application process whose frontmost is true"); } catch { return ""; }
  }
  async function tabAdresse(app) {
    try {
      if (app === "Safari") return await osa('tell application "Safari" to return URL of current tab of front window');
      if (CHROME_ARTIG.has(app)) return await osa("tell application (item 1 of argv) to return URL of active tab of front window", app);
    } catch { /* kein Fenster */ }
    return "";
  }
  async function tabTitel(app) {
    try {
      if (app === "Safari") return await osa('tell application "Safari" to return name of current tab of front window');
      if (CHROME_ARTIG.has(app)) return await osa("tell application (item 1 of argv) to return title of active tab of front window", app);
      return await osa('tell application "System Events" to return name of front window of (first application process whose frontmost is true)');
    } catch { return ""; }
  }
  const istFriday = async (app) => BROWSER_APPS.has(app) && FRIDAY_URL.test(await tabAdresse(app));

  // Vor Tippen/Klicken/Tasten: die richtige App nach vorne holen.
  // Mit Namen → genau diese App. Ohne Namen und Friday ist vorne → die App direkt dahinter
  // (bzw. das zweite Fenster desselben Browsers).
  async function zielVorne(app) {
    if (app) {
      await osa("tell application (item 1 of argv) to activate", app);
      await warte(450);
      return app;
    }
    const vorne = await vorneApp();
    if (!(await istFriday(vorne))) return vorne;
    try {
      const n = Number(await osa("tell application (item 1 of argv) to return count of windows", vorne));
      if (n > 1) {
        await osa("tell application (item 1 of argv) to set index of window 2 to 1", vorne);
        await warte(350);
        if (!(await istFriday(vorne))) return vorne;
      }
    } catch { /* weiter mit der nächsten App */ }
    const naechste = (await appReihe()).find((a) => a !== vorne && a !== "Dock" && a !== "Window Server");
    if (naechste) {
      await osa("tell application (item 1 of argv) to activate", naechste);
      await warte(450);
      return naechste;
    }
    return vorne;
  }

  // ---------- Zwischenablage ----------
  const clipLesen = async () => { try { return await run("pbpaste", [], 4000); } catch { return ""; } };
  const clipSetzen = (text) => new Promise((resolve, reject) => {
    const p = spawn("pbcopy");
    p.on("error", reject);
    p.on("close", (code) => (code === 0 ? resolve() : reject(new Error("Zwischenablage nicht erreichbar"))));
    p.stdin.end(String(text));
  });

  // ---------- Installierte Programme ----------
  function installierteApps() {
    const wurzeln = ["/Applications", "/Applications/Utilities", "/System/Applications", "/System/Applications/Utilities", path.join(HOME, "Applications"), "/System/Library/CoreServices/Applications"];
    const namen = new Set();
    const geh = (dir, tiefe) => {
      let eintraege = [];
      try { eintraege = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
      for (const e of eintraege) {
        if (e.name.startsWith(".")) continue;
        if (e.name.endsWith(".app")) namen.add(e.name.slice(0, -4));
        else if (tiefe > 0 && e.isDirectory()) geh(path.join(dir, e.name), tiefe - 1);
      }
    };
    for (const w of wurzeln) geh(w, 1);
    return [...namen].sort((a, b) => a.localeCompare(b, "de"));
  }

  // Letztes Bildschirmbild: Größe merken, damit Mausklicks an die richtige Stelle gehen.
  let schirm = null;

  // Läuft Fridays Dashboard in diesem Browser? (irgendein Tab) – dann den Browser nicht beenden.
  async function fridayIn(app) {
    try {
      let roh = "";
      if (app === "Safari") roh = await osa('set o to ""\ntell application "Safari"\nrepeat with w in windows\nrepeat with t in tabs of w\nset o to o & (URL of t) & linefeed\nend repeat\nend repeat\nend tell\nreturn o');
      else if (CHROME_ARTIG.has(app)) roh = await osa('set o to ""\ntell application (item 1 of argv)\nrepeat with w in windows\nrepeat with t in tabs of w\nset o to o & (URL of t) & linefeed\nend repeat\nend repeat\nend tell\nreturn o', app);
      return String(roh).split(/\n/).some((u) => FRIDAY_URL.test(u.trim()));
    } catch { return false; }
  }

  return {
    // Ersetzt das alte quit_app: Fridays eigenen Browser nicht aus Versehen beenden.
    async quit_app({ value }) {
      const app = kurz(value, 80);
      if (!app) throw new Error("Welche App?");
      if (BROWSER_APPS.has(app) && await fridayIn(app)) {
        throw new Error(`In ${app} läuft gerade mein Dashboard. Wenn ich ${app} beende, bin ich weg. Sag lieber „Tab schließen“ für den Tab, den du nicht brauchst.`);
      }
      await osa("tell application (item 1 of argv) to quit", app);
      return `${app} beendet`;
    },

    async apps_installiert() {
      return { apps: installierteApps() };
    },

    async apps_laufend() {
      const roh = await mitRechten(() => sys("name of every application process whose background only is false"));
      const apps = String(roh || "").split(/,\s*/).map((s) => s.trim()).filter(Boolean);
      return { apps, vorne: await vorneApp() };
    },

    async app_wechseln({ value }) {
      const app = kurz(value, 80);
      if (!app) throw new Error("Welche App?");
      await osa("tell application (item 1 of argv) to activate", app);
      return { app };
    },

    async app_verstecken({ value }) {
      const { app, alle } = jsonVal(value);
      if (alle) {
        // Alles außer der vordersten App (meist Friday) wegräumen.
        await mitRechten(() => sys("set visible of every application process whose visible is true and frontmost is false to false"));
        return { versteckt: "alle" };
      }
      const name = kurz(app, 80);
      if (!name) throw new Error("Welche App?");
      await mitRechten(() => osa('tell application "System Events" to set visible of application process (item 1 of argv) to false', name));
      return { versteckt: name };
    },

    // Fenster der vorderen App: links/rechts/oben/unten-Hälfte, maximieren, mittig, Vollbild, minimieren, schließen, neu.
    async fenster({ value }) {
      const { was, app } = jsonVal(value);
      const w = String(was || "");
      const ziel = await mitRechten(() => zielVorne(kurz(app, 80)));
      const tasten = { vollbild: "vollbild", minimieren: "minimieren", schliessen: "schliessen", neu: "neu" };
      if (tasten[w]) { await mitRechten(() => sys(TASTEN[tasten[w]])); return { fenster: w, app: ziel }; }
      const LAGE = ["links", "rechts", "oben", "unten", "maximieren", "mitte"];
      if (!LAGE.includes(w)) throw new Error("Unbekannte Fenster-Aktion");
      const JXA_LAGE = `ObjC.import("AppKit");
        function run(argv) {
          const was = argv[0];
          const voll = $.NSScreen.screens.objectAtIndex(0).frame;
          const v = $.NSScreen.mainScreen.visibleFrame;
          const x0 = v.origin.x, y0 = voll.size.height - (v.origin.y + v.size.height), b = v.size.width, h = v.size.height;
          const r = { links: [x0, y0, b / 2, h], rechts: [x0 + b / 2, y0, b / 2, h], oben: [x0, y0, b, h / 2], unten: [x0, y0 + h / 2, b, h / 2],
            maximieren: [x0, y0, b, h], mitte: [x0 + b * 0.15, y0 + h * 0.1, b * 0.7, h * 0.8] }[was];
          const se = Application("System Events");
          const p = se.applicationProcesses.whose({ frontmost: true })[0];
          const f = p.windows[0];
          f.position = [Math.round(r[0]), Math.round(r[1])];
          f.size = [Math.round(r[2]), Math.round(r[3])];
          return p.name();
        }`;
      const name = await mitRechten(() => jxa(JXA_LAGE, w));
      return { fenster: w, app: name || ziel };
    },

    // Feste Tastenkürzel (siehe TASTEN). Optional erst eine bestimmte App nach vorne holen.
    async taste({ value }) {
      const { taste, app, mal } = jsonVal(value);
      const zeile = TASTEN[String(taste || "")];
      if (!zeile) throw new Error("Diese Taste kenne ich nicht");
      const ziel = await mitRechten(() => zielVorne(kurz(app, 80)));
      const n = Math.max(1, Math.min(20, Math.round(Number(mal) || 1)));
      for (let i = 0; i < n; i++) { await mitRechten(() => sys(zeile)); if (n > 1) await warte(60); }
      return { taste, app: ziel };
    },

    // Text in die vordere App schreiben. Über die Zwischenablage, damit Umlaute und lange Texte sicher ankommen.
    async tippen({ value }) {
      const { text, app, enter } = jsonVal(value);
      const t = String(text ?? "").slice(0, 5000);
      if (!t) throw new Error("Was soll ich schreiben?");
      const ziel = await mitRechten(() => zielVorne(kurz(app, 80)));
      const alt = await clipLesen();
      await clipSetzen(t);
      try {
        await mitRechten(() => sys(TASTEN.einfuegen));
        await warte(250);
        if (enter) await mitRechten(() => sys(TASTEN.enter));
      } finally {
        setTimeout(() => { clipSetzen(alt).catch(() => {}); }, 900);
      }
      return { getippt: t.length, app: ziel };
    },

    async zwischenablage({ value }) {
      const { aktion, text } = jsonVal(value);
      if (aktion === "setzen") { await clipSetzen(String(text ?? "").slice(0, 20000)); return { gesetzt: true }; }
      const t = await clipLesen();
      return { text: t.slice(0, 6000), laenge: t.length };
    },

    // Markierten Text der vorderen App holen (Cmd+C), die alte Zwischenablage kommt zurück.
    async auswahl_lesen({ value }) {
      const { app } = jsonVal(value);
      const ziel = await mitRechten(() => zielVorne(kurz(app, 80)));
      const alt = await clipLesen();
      const marke = `friday-${Date.now()}`;
      await clipSetzen(marke);
      await mitRechten(() => sys(TASTEN.kopieren));
      await warte(350);
      const neu = await clipLesen();
      await clipSetzen(alt).catch(() => {});
      if (!neu || neu === marke) return { text: "", app: ziel, leer: true };
      return { text: neu.slice(0, 8000), app: ziel };
    },

    // Seite in einem bestimmten Browser öffnen (oder im Standard-Browser).
    async browser_oeffnen({ value }) {
      const { url, browser } = jsonVal(value);
      const u = String(url || "").trim();
      if (!/^https?:\/\/\S+$/i.test(u)) throw new Error("Nur http- und https-Links erlaubt");
      const b = BROWSER[String(browser || "").toLowerCase()] || (BROWSER_APPS.has(browser) ? browser : "");
      if (b) {
        try { await run("open", ["-a", b, u]); }
        catch { throw new Error(`${b} ist auf diesem Mac nicht installiert.`); }
        return { browser: b, url: u };
      }
      await run("open", [u]);
      return { browser: "Standard-Browser", url: u };
    },

    // v10.4.0: Offene Karten-Tabs (Google Maps, Apple Karten, OpenStreetMap) in allen laufenden Browsern –
    // damit „Friday, bau mir da eine Brücke“ die Stelle aus Google Maps nimmt. Nur Karten-Adressen, sonst nichts.
    async karten_tabs() {
      const KARTE = /^https?:\/\/((www\.|maps\.)?google\.[a-z.]+\/maps|maps\.google\.|maps\.app\.goo\.gl|goo\.gl\/maps|maps\.apple\.com|(www\.)?openstreetmap\.org)/i;
      let laufend = [];
      try { laufend = String(await sys("name of every application process whose background only is false")).split(/,\s*/).map((x) => x.trim()); } catch { return { tabs: [] }; }
      const reihe = await appReihe();
      const apps = [...new Set([...reihe, ...laufend])].filter((a) => BROWSER_APPS.has(a) && laufend.includes(a));
      const tabs = [];
      // v13.3.0: Welcher Browser liegt ganz vorne? Ist das einer ohne Tab-Zugriff (z. B. Firefox) und zeigt er eine Karte,
      // dann ist ein Google-Maps-Tab in Safari meist ein alter (Kevin bekam so immer wieder eine Stelle in Schottland).
      const erster = reihe.find((a) => BROWSER_APPS.has(a) && laufend.includes(a)) || "";
      let ersterTitel = "";
      if (erster && erster !== "Safari" && !CHROME_ARTIG.has(erster)) {
        try { ersterTitel = String(await sys(`name of front window of application process "${erster.replace(/"/g, "")}"`)).slice(0, 200); } catch { /* ohne Titel */ }
      }
      for (const app of apps) {
        let roh = "";
        try {
          if (app === "Safari") roh = await osa('set o to ""\ntell application "Safari"\nrepeat with w in windows\nset c to current tab of w\nrepeat with t in tabs of w\nset o to o & (URL of t) & tab & (name of t) & tab & (((index of t) = (index of c)) as string) & linefeed\nend repeat\nend repeat\nend tell\nreturn o');
          else if (CHROME_ARTIG.has(app)) roh = await osa('set o to ""\ntell application (item 1 of argv)\nrepeat with w in windows\nset c to active tab index of w\nset i to 0\nrepeat with t in tabs of w\nset i to i + 1\nset o to o & (URL of t) & tab & (title of t) & tab & ((i = c) as string) & linefeed\nend repeat\nend repeat\nend tell\nreturn o', app);
        } catch { continue; }
        for (const z of String(roh).split(/\n/)) {
          const [url = "", titel = "", vorne = ""] = z.split("\t");
          if (KARTE.test(url.trim())) tabs.push({ browser: app, url: url.trim().slice(0, 2000), titel: titel.slice(0, 200), vorne: vorne.trim() === "true" });
        }
      }
      return { tabs: tabs.slice(0, 20), erster, ersterTitel };
    },

    // v11.8.0: Zurück zu Friday – den Browser-Tab mit dem Friday-Dashboard nach vorne holen (z. B. nach Google Maps)
    async friday_vorne() {
      let laufend = [];
      try { laufend = String(await sys("name of every application process whose background only is false")).split(/,\s*/).map((x) => x.trim()); } catch { return { ok: false }; }
      if (laufend.includes("Friday")) { try { await osa('tell application "Friday" to activate'); return { ok: true, app: "Friday" }; } catch { /* weiter */ } }
      for (const app of [...new Set([...(await appReihe()), ...laufend])].filter((a) => BROWSER_APPS.has(a) && laufend.includes(a))) {
        try {
          let r = "";
          if (app === "Safari") r = await osa('tell application "Safari"\nrepeat with w in windows\nrepeat with t in tabs of w\nset u to URL of t\nif u starts with "http://127.0.0.1" or u starts with "http://localhost" or u contains ".ts.net" then\nset current tab of w to t\nset index of w to 1\nactivate\nreturn "ja"\nend if\nend repeat\nend repeat\nend tell\nreturn ""');
          else if (CHROME_ARTIG.has(app)) r = await osa('tell application (item 1 of argv)\nrepeat with w in windows\nset i to 0\nrepeat with t in tabs of w\nset i to i + 1\nset u to URL of t\nif u starts with "http://127.0.0.1" or u starts with "http://localhost" or u contains ".ts.net" then\nset active tab index of w to i\nset index of w to 1\nactivate\nreturn "ja"\nend if\nend repeat\nend repeat\nend tell\nreturn ""', app);
          if (String(r).trim() === "ja") return { ok: true, app };
        } catch { /* nächster Browser */ }
      }
      return { ok: false };
    },

    // Welche Seite ist im Browser offen? (vorderster Browser, der nicht Friday zeigt)
    async browser_seite({ value }) {
      const { browser } = jsonVal(value);
      let app = BROWSER[String(browser || "").toLowerCase()] || "";
      if (!app) {
        const reihe = await appReihe();
        for (const a of reihe) {
          if (!BROWSER_APPS.has(a)) continue;
          if (await istFriday(a)) continue;
          app = a; break;
        }
      }
      if (!app) return { offen: false };
      return { browser: app, titel: (await tabTitel(app)).slice(0, 300), url: (await tabAdresse(app)).slice(0, 500) };
    },

    // Apple Fotos: suchen (z. B. „Strand“, „Hund“, „2023“), Album öffnen, oder nur öffnen.
    async fotos({ value }) {
      const { aktion, text } = jsonVal(value);
      const q = kurz(text, 80);
      if (aktion === "album") {
        if (!q) throw new Error("Welches Album?");
        const r = await mitRechten(() => osa(`set q to item 1 of argv
tell application "Photos"
  activate
  set as to (every album whose name is q)
  if (count of as) is 0 then set as to (every album whose name contains q)
  if (count of as) is 0 then error "Kein Album mit diesem Namen"
  set a to item 1 of as
  spotlight a
  return (name of a) & (character id 31) & ((count of media items of a) as text)
end tell`, q));
        const [name, n] = r.split(String.fromCharCode(31));
        return { album: name, anzahl: Number(n) || 0 };
      }
      if (aktion === "suchen") {
        if (!q) throw new Error("Wonach soll ich suchen?");
        const n = await mitRechten(() => osa(`set q to item 1 of argv
tell application "Photos"
  activate
  set r to search for q
  set n to count of r
  if n > 0 then spotlight item 1 of r
  return n
end tell`, q));
        return { suche: q, anzahl: Number(n) || 0 };
      }
      await run("open", ["-a", "Photos"]);
      return { geoeffnet: true };
    },

    // Apple Notizen: eine Notiz in der App zeigen oder Text an eine bestehende Notiz anhängen.
    async notiz_zeigen({ value }) {
      const { name } = jsonVal(value);
      const q = kurz(name, 120);
      if (!q) throw new Error("Welche Notiz?");
      const r = await mitRechten(() => osa(`set q to item 1 of argv
tell application "Notes"
  set ns to (every note whose name is q)
  if (count of ns) is 0 then set ns to (every note whose name contains q)
  if (count of ns) is 0 then error "Keine Notiz mit diesem Namen"
  set nt to item 1 of ns
  activate
  show nt
  return name of nt
end tell`, q));
      return { notiz: r };
    },
    async notiz_anhaengen({ value }) {
      const { name, text } = jsonVal(value);
      const q = kurz(name, 120);
      const t = String(text ?? "").trim().slice(0, 4000);
      if (!q || !t) throw new Error("Welche Notiz und welcher Text?");
      const html = t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").split(/\n/).map((z) => `<div>${z || "<br>"}</div>`).join("");
      const r = await mitRechten(() => osa(`set q to item 1 of argv
set zusatz to item 2 of argv
tell application "Notes"
  set ns to (every note whose name is q)
  if (count of ns) is 0 then set ns to (every note whose name contains q)
  if (count of ns) is 0 then error "Keine Notiz mit diesem Namen"
  set nt to item 1 of ns
  set body of nt to (body of nt) & zusatz
  return name of nt
end tell`, q, html));
      return { notiz: r };
    },

    async ordner_oeffnen({ value }) {
      const key = String(value || "").toLowerCase().trim();
      if (!Object.hasOwn(ORDNER, key)) throw new Error("Diesen Ordner kenne ich nicht");
      const rel = ORDNER[key];
      const ziel = rel.startsWith("/") ? rel : path.join(HOME, rel);
      if (!fs.existsSync(ziel)) throw new Error("Den Ordner gibt es auf diesem Mac nicht");
      await run("open", [ziel]);
      return { ordner: key };
    },

    // Bildschirmfoto speichern: ~/Friday-Archiv/Bildschirmfotos/<Jahr>/<MM>/
    async bildschirmfoto() {
      const d = new Date();
      const z = (n) => String(n).padStart(2, "0");
      const dir = path.join(HOME, "Friday-Archiv", "Bildschirmfotos", String(d.getFullYear()), z(d.getMonth() + 1));
      fs.mkdirSync(dir, { recursive: true });
      const datei = path.join(dir, `Bildschirmfoto ${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}.${z(d.getMinutes())}.${z(d.getSeconds())}.png`);
      try { await run("screencapture", ["-x", datei]); }
      catch { throw new Error("Der Mac liefert kein Bildschirmbild. Systemeinstellungen → Datenschutz & Sicherheit → Bildschirm- & Systemaudioaufnahme → node einschalten."); }
      return { datei: path.basename(datei), ordner: path.relative(HOME, dir) };
    },

    async helligkeit({ value }) {
      const hoch = String(value || "") !== "runter";
      const n = 3;
      for (let i = 0; i < n; i++) await mitRechten(() => sys(K(hoch ? 144 : 145)));
      return { helligkeit: hoch ? "heller" : "dunkler" };
    },

    // Menüpunkt der vorderen App anklicken, z. B. Menü „Ablage“ → „Neues Fenster“.
    async menue_klick({ value }) {
      const { menue, punkt, app } = jsonVal(value);
      const m = kurz(menue, 60), p = kurz(punkt, 80);
      if (!m || !p) throw new Error("Welches Menü und welcher Punkt?");
      const ziel = await mitRechten(() => zielVorne(kurz(app, 80)));
      await mitRechten(() => osa(`tell application "System Events"
  set pr to first application process whose frontmost is true
  click menu item (item 2 of argv) of menu (item 1 of argv) of menu bar item (item 1 of argv) of menu bar 1 of pr
end tell`, m, p));
      return { menue: m, punkt: p, app: ziel };
    },

    // Friday schaut auf den Bildschirm. Merkt sich die Bildgröße für maus_klick.
    async screenshot_look() {
      const file = path.join(os.tmpdir(), `friday-${Date.now()}.jpg`);
      try {
        try {
          await run("screencapture", ["-x", "-t", "jpg", file]);
        } catch (err) {
          if (/could not create image|display/i.test(err.message)) {
            throw new Error("Der Mac liefert kein Bildschirmbild. Entweder ist der Bildschirm gesperrt bzw. aus, oder Node darf keine Bildschirmaufnahmen machen (Systemeinstellungen → Datenschutz & Sicherheit → Bildschirm- & Systemaudioaufnahme → node einschalten).");
          }
          throw err;
        }
        await run("sips", ["-Z", "1600", file]);
        let breite = 0, hoehe = 0;
        try {
          const g = await run("sips", ["-g", "pixelWidth", "-g", "pixelHeight", file]);
          breite = Number(g.match(/pixelWidth:\s*(\d+)/)?.[1]) || 0;
          hoehe = Number(g.match(/pixelHeight:\s*(\d+)/)?.[1]) || 0;
          const s = JSON.parse(await jxa('ObjC.import("AppKit"); const f = $.NSScreen.screens.objectAtIndex(0).frame; JSON.stringify({ w: f.size.width, h: f.size.height });'));
          if (breite && hoehe && s.w) schirm = { breite, hoehe, w: s.w, h: s.h, zeit: Date.now() };
        } catch { /* Klicks gehen dann nicht, Sehen schon */ }
        return { image: fs.readFileSync(file).toString("base64"), breite, hoehe };
      } finally {
        fs.rmSync(file, { force: true });
      }
    },

    // Mausklick an eine Stelle des letzten Bildschirmbilds (x/y in Bild-Pixeln, wie Friday es gesehen hat).
    async maus_klick({ value }) {
      const { x, y, art } = jsonVal(value);
      if (!schirm || Date.now() - schirm.zeit > 10 * 60_000) throw new Error("Ich muss zuerst auf den Bildschirm schauen (screenshot_look), dann weiß ich, wo ich klicken soll.");
      const bx = Number(x), by = Number(y);
      if (!Number.isFinite(bx) || !Number.isFinite(by) || bx < 0 || by < 0 || bx > schirm.breite || by > schirm.hoehe) throw new Error("Die Stelle liegt außerhalb des Bildschirms.");
      const px = Math.round((bx * schirm.w) / schirm.breite), py = Math.round((by * schirm.h) / schirm.hoehe);
      const a = ["links", "doppelt", "rechts"].includes(art) ? art : "links";
      const JXA_KLICK = `ObjC.import("CoreGraphics");
        function run(argv) {
          const x = Number(argv[0]), y = Number(argv[1]), art = argv[2];
          const p = $.CGPointMake(x, y);
          const rechts = art === "rechts";
          const knopf = rechts ? 1 : 0, ab = rechts ? 3 : 1, auf = rechts ? 4 : 2;
          $.CGEventPost(0, $.CGEventCreateMouseEvent(null, 5, p, knopf));
          delay(0.05);
          const n = art === "doppelt" ? 2 : 1;
          for (let i = 1; i <= n; i++) {
            const d = $.CGEventCreateMouseEvent(null, ab, p, knopf); $.CGEventSetIntegerValueField(d, 1, i); $.CGEventPost(0, d);
            const u = $.CGEventCreateMouseEvent(null, auf, p, knopf); $.CGEventSetIntegerValueField(u, 1, i); $.CGEventPost(0, u);
            delay(0.05);
          }
          return "ok";
        }`;
      await mitRechten(() => jxa(JXA_KLICK, px, py, a));
      return { geklickt: a, x: px, y: py };
    },

    // Scrollen in der vorderen App (Seite runter/hoch).
    async scrollen({ value }) {
      const { richtung, app, mal } = jsonVal(value);
      const ziel = await mitRechten(() => zielVorne(kurz(app, 80)));
      const zeile = richtung === "hoch" ? TASTEN.seite_hoch : TASTEN.seite_runter;
      const n = Math.max(1, Math.min(10, Math.round(Number(mal) || 1)));
      for (let i = 0; i < n; i++) await mitRechten(() => sys(zeile));
      return { gescrollt: richtung === "hoch" ? "hoch" : "runter", app: ziel };
    },
  };
}
