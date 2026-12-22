// Tests für die Mac-Steuerung (v9.5.0): Verstehen der Sprachbefehle und Übersetzen in Agenten-Befehle.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { quickCommand, findeAppIn, fuehreAus, _setzeHub, _setzeAppsFuerTest } from "./macsteuerung.js";

const APPS = ["Safari", "Google Chrome", "Firefox", "Notes", "Photos", "Microsoft Word", "Microsoft Excel", "Pixelmator Pro", "Spotify", "GarageBand", "Activity Monitor", "TextEdit", "Calculator"];
let gesendet = [];
let antwort = () => ({ ok: true });
beforeEach(() => {
  gesendet = [];
  antwort = () => ({ ok: true });
  _setzeHub({ isAgentOnline: () => true, sendToAgent: async (action, params) => { gesendet.push({ action, value: params.value }); return action === "apps_installiert" ? { ok: true, apps: APPS } : antwort(action, params); } });
  _setzeAppsFuerTest(APPS);
});
const letzte = () => gesendet[gesendet.length - 1];
const wert = () => { try { return JSON.parse(letzte().value); } catch { return letzte().value; } };

test("findeAppIn: deutsche Namen, Teilnamen, Tippfehler", () => {
  assert.equal(findeAppIn("notizen", APPS), "Notes");
  assert.equal(findeAppIn("Word", APPS), "Microsoft Word");
  assert.equal(findeAppIn("pixelmator", APPS), "Pixelmator Pro");
  assert.equal(findeAppIn("garage band", APPS), "GarageBand");
  assert.equal(findeAppIn("aktivitätsanzeige", APPS), "Activity Monitor");
  assert.equal(findeAppIn("spotifi", APPS), "Spotify");
  assert.equal(findeAppIn("fenster", APPS), null);
  assert.equal(findeAppIn("das", APPS), null);
  assert.equal(findeAppIn("protokoll feierabend", APPS), null);
});

test("öffne YouTube in Chrome → browser_oeffnen mit Chrome", async () => {
  const r = await quickCommand("Friday, öffne YouTube in Chrome");
  assert.ok(r);
  assert.equal(letzte().action, "browser_oeffnen");
  assert.deepEqual(wert(), { url: "https://www.youtube.com", browser: "Google Chrome" });
});

test("geh auf spiegel.de mit Firefox", async () => {
  await quickCommand("geh auf spiegel.de mit firefox");
  assert.deepEqual(wert(), { url: "https://spiegel.de", browser: "Firefox" });
});

test("such bei YouTube nach Katzenvideos", async () => {
  await quickCommand("such bei youtube nach katzenvideos");
  assert.equal(letzte().action, "browser_oeffnen");
  assert.match(wert().url, /youtube\.com\/results\?search_query=katzenvideos/);
});

test("Tabs und Fenster", async () => {
  await quickCommand("neuen Tab");
  assert.deepEqual(wert(), { taste: "tab_neu", app: "" });
  await quickCommand("Tab schließen");
  assert.equal(wert().taste, "tab_zu");
  await quickCommand("Fenster nach links");
  assert.deepEqual(wert(), { was: "links", app: "" });
  await quickCommand("schieb das Safari-Fenster nach rechts");
  assert.deepEqual(wert(), { was: "rechts", app: "Safari" });
  await quickCommand("mach das Fenster groß");
  assert.equal(wert().was, "maximieren");
});

test("jede installierte App öffnen, schließen, wechseln", async () => {
  let r = await quickCommand("öffne Pixelmator");
  assert.equal(letzte().action, "open_app");
  assert.equal(letzte().value, "Pixelmator Pro");
  assert.match(r.answer, /Pixelmator Pro/);
  r = await quickCommand("beende Word");
  assert.equal(letzte().action, "quit_app");
  assert.equal(letzte().value, "Microsoft Word");
  await quickCommand("wechsel zu Excel");
  assert.equal(letzte().action, "app_wechseln");
  assert.equal(letzte().value, "Microsoft Excel");
  assert.equal(await quickCommand("öffne das Logbuch"), null); // keine App → andere Module
});

test("Tippen behält die Schreibweise, Enter am Ende", async () => {
  await quickCommand("Tippe: Hallo Kevin, wie geht's? und drück Enter");
  assert.equal(letzte().action, "tippen");
  assert.deepEqual(wert(), { text: "Hallo Kevin, wie geht's?", app: "", enter: true });
  await quickCommand("schreib in Notizen: Milch kaufen");
  assert.deepEqual(wert(), { text: "Milch kaufen", app: "Notes", enter: false });
  assert.equal(await quickCommand("schreib in die Familiengruppe: bin gleich da"), null);
});

test("Tasten, Zwischenablage, markierter Text", async () => {
  await quickCommand("kopiere das");
  assert.equal(wert().taste, "kopieren");
  await quickCommand("füg es ein");
  assert.equal(wert().taste, "einfuegen");
  await quickCommand("drück Enter");
  assert.equal(wert().taste, "enter");
  antwort = () => ({ ok: true, text: "Treffen um 15 Uhr" });
  let r = await quickCommand("was ist in der Zwischenablage");
  assert.match(r.answer, /Treffen um 15 Uhr/);
  antwort = () => ({ ok: true, text: "Markierter Satz.", app: "Safari" });
  r = await quickCommand("lies mir den markierten Text vor");
  assert.equal(letzte().action, "auswahl_lesen");
  assert.match(r.answer, /Markierter Satz/);
});

test("Fotos, Album, Notizen, Ordner", async () => {
  antwort = () => ({ ok: true, anzahl: 12 });
  let r = await quickCommand("zeig mir meine Fotos vom Strand");
  assert.deepEqual(wert(), { aktion: "suchen", text: "strand" });
  assert.match(r.answer, /12 Fotos/);
  antwort = () => ({ ok: true, album: "Urlaub 2025", anzahl: 80 });
  await quickCommand("öffne das Album Urlaub");
  assert.equal(wert().aktion, "album");
  antwort = () => ({ ok: true, notiz: "Einkauf" });
  await quickCommand("füg Milch zur Notiz Einkauf hinzu");
  assert.deepEqual(wert(), { name: "einkauf", text: "milch" });
  await quickCommand("öffne den Downloads-Ordner");
  assert.equal(letzte().action, "ordner_oeffnen");
  assert.equal(letzte().value, "downloads");
});

test("Mac nicht verbunden → ehrliche Antwort", async () => {
  _setzeHub({ isAgentOnline: () => false, sendToAgent: async () => ({ ok: false }) });
  const r = await quickCommand("öffne youtube in chrome");
  assert.match(r.answer, /Mac/);
});

test("Alter Mac-Agent kennt die Aktion nicht → Hinweis aufs Update", async () => {
  antwort = () => ({ ok: false, error: "Unbekannte Aktion" });
  const r = await quickCommand("Fenster nach links");
  assert.match(r.answer, /Update|neu/);
});

test("Claude-Werkzeug: maus_klick, browser_suchen, tippen", async () => {
  let r = await fuehreAus({ action: "maus_klick", x: 100, y: 200, art: "doppelt" });
  assert.equal(r.ok, true);
  assert.deepEqual(wert(), { x: 100, y: 200, art: "doppelt" });
  await fuehreAus({ action: "browser_suchen", text: "Wetter Berlin", dienst: "google", browser: "firefox" });
  assert.equal(letzte().action, "browser_oeffnen");
  assert.equal(wert().browser, "firefox");
  await fuehreAus({ action: "tippen", text: "Hallo", app: "notizen", enter: true });
  assert.deepEqual(wert(), { text: "Hallo", app: "Notes", enter: true });
  r = await fuehreAus({ action: "rm_rf" });
  assert.ok(r.error);
});
