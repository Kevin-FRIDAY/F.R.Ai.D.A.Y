// Tests für den Beamer-Modus (v6.9.0): Sprachbefehle, Kalibrierung, Zustand – ohne echte Netzaufrufe.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// Eigener Daten-Ordner, damit die Tests nichts in server/data schreiben.
process.env.FRIDAY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "friday-beamer-test-"));
// Kein echtes Internet in Tests: jeder fetch scheitert sofort.
globalThis.fetch = async () => { throw new Error("kein Netz im Test"); };

const B = await import("./beamer.js");
const { parseBeamerBefehl, quickCommand, zustand, setzeKalibrierung, setzeSzene, _reset } = B;

const szene = (t) => parseBeamerBefehl(t)?.szene ?? null;
const aktion = (t) => parseBeamerBefehl(t)?.aktion ?? null;
const STANDARD_ECKEN = [[0, 0], [1, 0], [1, 1], [0, 1]];

test("Exporte laut Vertrag vorhanden", () => {
  for (const name of ["beamerRouten", "quickCommand", "parseBeamerBefehl", "zustand", "setzeSzene", "setzeKalibrierung", "_reset"]) {
    assert.equal(typeof B[name], "function", `${name} fehlt`);
  }
});

test("Orte an der Wand / auf dem Beamer", () => {
  const faelle = [
    ["Friday, zeig mir Berlin an der Wand", "berlin"],
    ["zeig mir Berlin an der Wand", "berlin"],
    ["wirf Japan auf den Beamer", "japan"],
    ["projiziere Paris", "paris"],
    ["Friday, projizier Rom an die Wand", "rom"],
    ["zeig Italien auf der Leinwand", "italien"],
    ["zeig mir New York auf dem Projektor", "new york"],
  ];
  for (const [satz, ort] of faelle) {
    const r = parseBeamerBefehl(satz);
    assert.ok(r, `nicht erkannt: ${satz}`);
    assert.equal(r.szene, "ort", satz);
    assert.equal(String(r.ort || "").toLowerCase().trim(), ort, satz);
  }
});

test("Feste Szenen an der Wand", () => {
  assert.equal(szene("zeig den Globus an der Wand"), "globus");
  assert.equal(szene("Friday, zeig die Erde an der Wand"), "globus");
  assert.equal(szene("zeig die Welt auf dem Beamer"), "globus");
  assert.equal(szene("zeig das Modell an der Wand"), "modell");
  assert.equal(szene("zeig die Werkstatt an der Wand"), "modell");
  assert.equal(szene("zeig was du gebaut hast an der Wand"), "modell");
  assert.equal(szene("zeig dich an der Wand"), "kopf");
  assert.equal(szene("zeig deinen Kopf an der Wand"), "kopf");
  assert.equal(szene("zeig Friday an der Wand"), "kopf");
  assert.equal(szene("Kern an die Wand"), "kern");
  assert.equal(szene("Uhr an die Wand"), "uhr");
  assert.equal(szene("Beamer Testbild"), "testbild");
});

test("Beamer aus / schwarz", () => {
  for (const s of ["Beamer aus", "Friday, Beamer aus", "Wand schwarz", "Bild aus"]) {
    const r = parseBeamerBefehl(s);
    assert.ok(r, `nicht erkannt: ${s}`);
    assert.ok(r.szene === "schwarz" || r.aktion === "aus", `${s} → ${JSON.stringify(r)}`);
  }
});

test("Kalibrieren, drehen, spiegeln, öffnen", () => {
  assert.equal(aktion("Beamer kalibrieren"), "kalibrieren");
  assert.equal(aktion("Bild an der Wand anpassen"), "kalibrieren");
  assert.equal(aktion("Beamer drehen"), "drehen");
  assert.equal(aktion("Beamer spiegeln"), "spiegeln");
  assert.equal(aktion("öffne den Beamer"), "oeffnen");
  assert.equal(aktion("Friday, öffne den Beamer"), "oeffnen");
  assert.equal(aktion("Beamer-Modus"), "oeffnen");
});

test("Andere Befehle bleiben bei ihren Modulen", () => {
  for (const t of ["zeig mir Berlin", "öffne die Werkstatt", "mach Netflix an", "zeig mir das Weltgeschehen",
    "bau mir ein Haus", "Alexa Licht an", "zeig mir Japan", "wie spät ist es", "öffne die Kamera-Zentrale", "Fernseher aus", ""]) {
    assert.equal(parseBeamerBefehl(t), null, `fälschlich erkannt: "${t}"`);
  }
});

test("Zustand hat die Form aus dem Vertrag", () => {
  _reset();
  const z = zustand();
  assert.equal(typeof z.seq, "number");
  assert.ok(["kern", "kopf", "globus", "modell", "ort", "uhr", "testbild", "schwarz"].includes(z.szene));
  assert.equal(z.ort, null);
  assert.deepEqual(z.kalibrierung.ecken, STANDARD_ECKEN);
  assert.equal(z.kalibrierung.drehen, false);
  assert.equal(z.kalibrierung.spiegeln, false);
  assert.equal(z.kalibrierung.helligkeit, 100);
  assert.equal(z.kalibrierung.groesse, 100);
  assert.equal(z.kalibrieren, false);
  assert.equal(typeof z.verbunden, "boolean");
  assert.equal(z.verbunden, false);
  assert.ok(z.zuletzt === null || typeof z.zuletzt === "string");
});

test("Kalibrierung wird geklemmt und geprüft", () => {
  _reset();
  setzeKalibrierung({ helligkeit: 500, groesse: 10 });
  let k = zustand().kalibrierung;
  assert.equal(k.helligkeit, 150);
  assert.equal(k.groesse, 50);
  setzeKalibrierung({ helligkeit: 1, groesse: 999 });
  k = zustand().kalibrierung;
  assert.equal(k.helligkeit, 30);
  assert.equal(k.groesse, 100);
  // Ungültige Ecken bleiben, wie sie waren.
  for (const falsch of ["quatsch", [[0, 0], [1, 0]], [[0, 0], [1, 0], [1, 1], ["x", 1]], [[0, 0], [1, 0], [1, 1], [NaN, 1]], null]) {
    setzeKalibrierung({ ecken: falsch });
    assert.deepEqual(zustand().kalibrierung.ecken, STANDARD_ECKEN, `ecken übernommen: ${JSON.stringify(falsch)}`);
  }
  // Gültige Ecken werden übernommen, zu weit draußen wird auf -0.2..1.2 geklemmt.
  setzeKalibrierung({ ecken: [[0.05, 0.02], [0.95, 0], [1, 0.97], [0, 1]] });
  assert.deepEqual(zustand().kalibrierung.ecken, [[0.05, 0.02], [0.95, 0], [1, 0.97], [0, 1]]);
  setzeKalibrierung({ ecken: [[-5, 0], [1, 0], [1, 9], [0, 1]] });
  const e = zustand().kalibrierung.ecken;
  assert.ok(e[0][0] >= -0.2 && e[2][1] <= 1.2, JSON.stringify(e));
  setzeKalibrierung({ drehen: true, spiegeln: true });
  assert.equal(zustand().kalibrierung.drehen, true);
  assert.equal(zustand().kalibrierung.spiegeln, true);
  setzeKalibrierung({ zuruecksetzen: true });
  k = zustand().kalibrierung;
  assert.deepEqual(k.ecken, STANDARD_ECKEN);
  assert.equal(k.drehen, false);
  assert.equal(k.helligkeit, 100);
});

test("seq zählt bei Änderungen hoch, _reset setzt zurück", async () => {
  _reset();
  const s0 = zustand().seq;
  await setzeSzene("globus");
  assert.equal(zustand().szene, "globus");
  assert.ok(zustand().seq > s0);
  _reset();
  assert.equal(zustand().ort, null);
  assert.deepEqual(zustand().kalibrierung.ecken, STANDARD_ECKEN);
});

test("Szene globus geht ohne Netz", async () => {
  _reset();
  await setzeSzene("globus");
  const z = zustand();
  assert.equal(z.szene, "globus");
  assert.equal(z.ort, null);
});

test("Unbekannte Szene wird abgelehnt", async () => {
  _reset();
  let fehler = false;
  try {
    const r = await setzeSzene("disco");
    fehler = r === null || r === false || r?.ok === false || Boolean(r?.error);
  } catch { fehler = true; }
  assert.ok(fehler, "unbekannte Szene müsste scheitern");
  assert.notEqual(zustand().szene, "disco");
});

test("quickCommand: Beamer aus → schwarz, ehrliche Antwort", async () => {
  _reset();
  const r = await quickCommand("Friday, Beamer aus", "web");
  assert.ok(r && typeof r.answer === "string" && r.answer.length > 5, JSON.stringify(r));
  assert.ok(Array.isArray(r.actions));
  assert.equal(zustand().szene, "schwarz");
  assert.match(r.answer, /schwarz/i);
});

test("quickCommand: öffne den Beamer → Aktion beamer", async () => {
  _reset();
  const r = await quickCommand("öffne den Beamer", "web");
  assert.ok(r, "nicht erkannt");
  assert.ok(r.actions.includes("beamer"), JSON.stringify(r));
});

test("quickCommand: Globus an der Wand, Beamer-Seite nicht verbunden → Hinweis + Fenster", async () => {
  _reset();
  const r = await quickCommand("zeig den Globus an der Wand", "web");
  assert.ok(r, "nicht erkannt");
  assert.equal(zustand().szene, "globus");
  assert.ok(r.actions.includes("beamer"), JSON.stringify(r));
  assert.match(r.answer, /Beamer-Seite/i);
});

test("quickCommand ignoriert fremde Sätze", async () => {
  _reset();
  assert.equal(await quickCommand("zeig mir Berlin", "web"), null);
  assert.equal(await quickCommand("mach Netflix an", "web"), null);
});

test("Ort ohne Internet: Name trotzdem an der Wand, Antwort ehrlich", async () => {
  B._reset();
  const r = await B.quickCommand("Friday, zeig mir Berlin an der Wand", "web");
  assert.ok(r && /keine Infos/.test(r.answer), r?.answer);
  const z = B.zustand();
  assert.equal(z.szene, "ort");
  assert.equal(z.ort.titel, "Berlin");
  assert.equal(z.ort.ohneInfos, true);
});

test("Start mit gespeicherter beamer.json stürzt nicht ab", async () => {
  const { execFileSync } = await import("node:child_process");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "beamer-start-"));
  fs.writeFileSync(path.join(dir, "beamer.json"), JSON.stringify({ szene: "globus", ort: null, kalibrierung: { ecken: [[0.1, 0], [0.9, 0.05], [1, 1], [0, 0.95]], drehen: true, spiegeln: false, helligkeit: 120, groesse: 90 } }));
  const aus = execFileSync(process.execPath, ["--input-type=module", "-e", `const B = await import(${JSON.stringify(new URL("./beamer.js", import.meta.url).href)}); console.log(JSON.stringify(B.zustand()));`], { env: { ...process.env, FRIDAY_DATA_DIR: dir }, encoding: "utf8" });
  const z = JSON.parse(aus.trim().split("\n").pop());
  assert.equal(z.szene, "globus");
  assert.equal(z.kalibrierung.drehen, true);
  assert.deepEqual(z.kalibrierung.ecken[0], [0.1, 0]);
});

// ---------------------------------------------------------------- v6.10.0 Automatik
test("„Zeig mir das in groß“ und Varianten werden erkannt", () => {
  for (const t of ["Friday, zeig mir das in groß", "mach das groß", "zeig das als Hologramm", "in groß", "Hologramm an", "zeig das an der Wand", "zeig mir das ganz groß"]) {
    assert.equal(aktion(t), "gross", t);
  }
  assert.deepEqual(parseBeamerBefehl("zeig mir den Globus in groß"), { szene: "globus", folgen: true });
  assert.equal(parseBeamerBefehl("zeig mir Japan in groß")?.ort, "Japan");
  // Kein Beamer gemeint
  for (const t of ["größer", "zeig mir Großbritannien", "zoom rein", "was ist groß", "zeig mir das große Haus"]) {
    assert.equal(parseBeamerBefehl(t), null, t);
  }
});

test("Welt-Runde → „in groß“: Friday öffnet die Seite selbst, Wand folgt der Runde", async () => {
  _reset();
  const aufrufe = [];
  B._setzeAgent(async (action, params) => { aufrufe.push([action, params.value]); return { ok: true, geoeffnet: true, browser: "Chrome" }; });
  await B.merkeKontext(["weltgeschehen", "welttour"]);
  // Noch nicht „in groß“: die Runde meldet sich, die Wand bleibt, wie sie ist.
  assert.deepEqual(B.folge({ name: "USA", lat: 38, lon: -97, titel: "Erste Meldung" }), { ok: true, folgen: false });
  assert.equal(zustand().szene, "kern");

  const r = await quickCommand("zeig mir das in groß", "web");
  assert.equal(zustand().szene, "globus");
  assert.equal(zustand().folgen, true);
  assert.match(r.answer, /automatisch/);
  assert.match(r.answer, /öffne die Beamer-Seite/);
  assert.equal(aufrufe.length, 1);
  assert.equal(aufrufe[0][0], "beamer_oeffnen");
  const code = aufrufe[0][1].match(/^http:\/\/127\.0\.0\.1:\d+\/beamer\.html#c=([a-f0-9]{32})$/)?.[1];
  assert.ok(code, aufrufe[0][1]);
  assert.ok(!r.actions.includes("beamer"), "Fenster nicht nötig, wenn die Seite selbst aufgeht");

  // Einmal-Code: genau einmal gültig
  assert.equal(B.codeEinloesen(code), true);
  assert.equal(B.codeEinloesen(code), false);
  assert.equal(B.codeEinloesen("falsch"), false);

  // Ab jetzt folgt die Wand jeder Station
  const seq = zustand().seq;
  assert.deepEqual(B.folge({ name: "China", flag: "🇨🇳", lat: 35, lon: 103, titel: "Meldung aus China" }), { ok: true, folgen: true });
  const z = zustand();
  assert.equal(z.szene, "globus");
  assert.equal(z.ort.name, "China");
  assert.equal(z.ort.schlagzeile, "Meldung aus China");
  assert.ok(z.seq > seq);
  // Dieselbe Meldung doppelt: kein neues Bild
  B.folge({ name: "China", flag: "🇨🇳", lat: 35, lon: 103, titel: "Meldung aus China" });
  assert.equal(zustand().seq, z.seq);

  // „Beamer aus“ beendet das Mitgehen
  await quickCommand("Beamer aus", "web");
  assert.equal(zustand().folgen, false);
  assert.equal(B.folge({ name: "Indien", lat: 20, lon: 78 }).folgen, false);
  assert.equal(zustand().szene, "schwarz");
});

test("Kein zweiter Bildschirm: ehrliche Antwort + Beamer-Fenster als Hilfe", async () => {
  _reset();
  B._setzeAgent(async () => ({ ok: true, geoeffnet: false, grund: "kein_zweiter_bildschirm", bildschirme: 1 }));
  const r = await quickCommand("zeig mir das in groß", "web");
  assert.match(r.answer, /keinen Beamer/);
  assert.match(r.answer, /nicht Spiegeln/);
  assert.ok(r.actions.includes("beamer"));
});

test("Seite schon offen: kein zweites Öffnen; Wand folgt einem Land", async () => {
  _reset();
  let n = 0;
  B._setzeAgent(async () => { n++; return { ok: true, geoeffnet: true }; });
  B._seiteGesehen();
  await quickCommand("mach das groß", "web");
  assert.equal(n, 0);
  await B.merkeKontext(["land_info", "land:392"]); // Japan
  // ohne Netz bleibt nur der Name, aber die Wand zeigt das Land
  assert.equal(zustand().szene, "ort");
  assert.match(zustand().ort.titel, /Japan/);
});

test("Öffnen wird nicht im Sekundentakt wiederholt", async () => {
  _reset();
  let n = 0;
  B._setzeAgent(async () => { n++; return { ok: true, geoeffnet: true }; });
  assert.equal(await B.aufBeamerOeffnen(3000), "offen");
  assert.equal(await B.aufBeamerOeffnen(3000), "gerade");
  assert.equal(n, 1);
});

test("Anmelden mit Einmal-Code nur von diesem Mac", async () => {
  _reset();
  const routen = {};
  B.beamerAnmeldeRoute({ post: (p, fn) => { routen[p] = fn; } }, () => "tok.en.x");
  const antwort = () => { const r = { code: 200, body: null, status(c) { r.code = c; return r; }, json(b) { r.body = b; return r; } }; return r; };
  let code = "";
  B._setzeAgent(async (a, p) => { code = p.value.split("#c=")[1]; return { ok: true, geoeffnet: true }; });
  await B.aufBeamerOeffnen(3000);
  // von außen (Tailscale/Weiterleitung) → nein
  let res = antwort();
  routen["/api/beamer/anmelden"]({ socket: { remoteAddress: "100.64.0.5" }, headers: {}, body: { code } }, res);
  assert.equal(res.code, 403);
  res = antwort();
  routen["/api/beamer/anmelden"]({ socket: { remoteAddress: "127.0.0.1" }, headers: { "x-forwarded-for": "1.2.3.4" }, body: { code } }, res);
  assert.equal(res.code, 403);
  res = antwort();
  routen["/api/beamer/anmelden"]({ socket: { remoteAddress: "127.0.0.1" }, headers: {}, body: { code } }, res);
  assert.deepEqual(res.body, { token: "tok.en.x" });
  res = antwort();
  routen["/api/beamer/anmelden"]({ socket: { remoteAddress: "127.0.0.1" }, headers: {}, body: { code } }, res);
  assert.equal(res.code, 401);
});
