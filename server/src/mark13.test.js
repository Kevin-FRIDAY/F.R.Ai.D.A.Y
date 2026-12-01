import test from "node:test";
import assert from "node:assert/strict";
import { mark13Status, mark13Routen } from "./mark13.js";
import { parseRss } from "./lagezentrum.js";
import { istEchtgeldWerkzeug, freigabeNoetig } from "./kommando.js";

test("Friday status exposes a stable project contract", () => {
  const status = mark13Status();
  assert.equal(status.projekt, "Friday");
  assert.equal(status.produktivFreigegeben, false);
  assert.ok(Number.isFinite(Date.parse(status.stand)));
  assert.ok(Array.isArray(status.module) && status.module.length > 0);
  assert.ok(Array.isArray(status.phasen) && status.phasen.length > 0);
});

test("dangerous capabilities remain disabled by default", () => {
  const { sicherheit } = mark13Status();
  assert.equal(sicherheit.biometrischeIdentifizierung, false);
  assert.equal(sicherheit.unbekanntePersonenIdentifizieren, false);
  assert.equal(sicherheit.tradingEchtgeldAutomatik, false);
  assert.equal(sicherheit.kritischeAktionenOhneFreigabe, false);
});

test("status route is registered and returns the status payload", () => {
  let route;
  const app = { get(path, handler) { route = { path, handler }; } };
  mark13Routen(app);
  assert.equal(route.path, "/api/mark13/status");
  let payload;
  route.handler({}, { json(value) { payload = value; } });
  assert.equal(payload.projekt, "Friday");
  assert.equal(payload.produktivFreigegeben, false);
});

test("world intelligence RSS parser tolerates missing or invalid publication dates", () => {
  const xml = `<rss><channel>
    <item><title>Valid item - Example Source</title><source>Example Source</source><link>https://example.org/a</link><pubDate>Sat, 28 Nov 2026 10:00:00 GMT</pubDate></item>
    <item><title>Undated item</title><link>https://example.org/b</link><pubDate>not-a-date</pubDate></item>
  </channel></rss>`;
  const items = parseRss(xml);
  assert.equal(items.length, 2);
  assert.equal(items[0].title, "Valid item");
  assert.equal(items[0].date, "2026-11-28T10:00:00.000Z");
  assert.equal(items[1].date, null);
  assert.equal(items[1].link, "https://example.org/b");
});


test("real-money and transfer tool identifiers are fail-closed", () => {
  for (const name of [
    "revolut_order", "revolut_trade", "revolut_buy", "revolut_sell",
    "broker_order", "broker_transfer", "live_trade", "trading_live",
    "echtgeld_trade", "order_platzieren", "bank_transfer", "konto_ueberweisung",
  ]) assert.equal(istEchtgeldWerkzeug(name), true, name);
  for (const name of ["markt_radar", "markt_plus", "get_weather", "paper_trade", "list_tasks"]) {
    assert.equal(istEchtgeldWerkzeug(name), false, name);
  }
});


test("critical autonomous actions still require approval at every autonomy level", () => {
  for (const autonomie of [2, 3]) {
    assert.equal(freigabeNoetig({ autonomie, automatisch: true, kritisch: true }), true);
  }
  assert.equal(freigabeNoetig({ autonomie: 3, automatisch: true, kritisch: false }), false);
  assert.equal(freigabeNoetig({ autonomie: 3, automatisch: false, kritisch: true }), false);
  assert.equal(freigabeNoetig({ autonomie: 1, automatisch: true, kritisch: false }), true);
  assert.equal(freigabeNoetig({ autonomie: 0, automatisch: false, kritisch: false }), true);
});


import { hatOffeneFreigaben, missionFortschritt, waehleMissionsAgent } from "./missionen.js";
import { revxAuftragVorbereiten, revxAuftragBestaetigen } from "./revolut-x.js";
import { revxBotStart } from "./revolut-x-bot.js";
import { kameraDarfDatenSenden } from "./wache.js";
import { istFrei, katalog } from "./eve.js";
import { IST_EVE } from "./config.js";

test("Mission Control cannot bypass unresolved approvals", () => {
  assert.equal(hatOffeneFreigaben({ schritte: [{ status: "wartet_freigabe", freigaben: ["abc"] }] }), true);
  assert.equal(hatOffeneFreigaben({ schritte: [{ status: "offen", freigaben: ["abc"] }] }), true);
  assert.equal(hatOffeneFreigaben({ schritte: [{ status: "offen", freigaben: [] }] }), false);
  assert.equal(hatOffeneFreigaben({ schritte: [] }), false);
});

test("Mission progress summary reports completion, approvals and failures", () => {
  assert.deepEqual(missionFortschritt({ schritte: [
    { status: "fertig" }, { status: "uebersprungen" }, { status: "wartet_freigabe" },
    { status: "fehler" }, { status: "offen" },
  ] }), {
    gesamt: 5, abgeschlossen: 2, prozent: 40, inArbeit: 0, wartetFreigabe: 1, fehler: 1,
  });
});


test("Revolut X manual and automatic live trading are disabled at the broker boundary", async () => {
  const draft = revxAuftragVorbereiten({ symbol: "BTC-EUR", seite: "buy", menge: "0.01", preis: "50000" });
  assert.equal(draft.ok, false);
  assert.equal(draft.status, 423);
  assert.match(draft.error, /gesperrt/i);
  const confirm = await revxAuftragBestaetigen("not-a-real-order");
  assert.equal(confirm.ok, false);
  assert.equal(confirm.status, 423);
  const bot = revxBotStart();
  assert.equal(bot.ok, false);
  assert.match(bot.error, /gesperrt/i);
});


test("mission agent routing prefers available specialists and avoids paused agents", () => {
  const kandidaten = [
    { id: "wetter", status: "aktiv", bevorzugt: false },
    { id: "recherche", status: "aktiv", bevorzugt: true },
    { id: "pollen", status: "aktiv", pausiert: true },
    { id: "markt", status: "setup" },
  ];
  assert.equal(waehleMissionsAgent("Prüfe das Wetter und die Temperatur", kandidaten), "wetter");
  assert.equal(waehleMissionsAgent("Recherchiere Hintergrundinformationen", kandidaten), "recherche");
  assert.equal(waehleMissionsAgent("Prüfe Pollenflug", kandidaten), "wetter");
  assert.equal(waehleMissionsAgent("Beliebige Aufgabe", kandidaten.filter((a) => a.status !== "aktiv")), null);
});


test("camera streams require explicit local consent and can be revoked", () => {
  assert.equal(kameraDarfDatenSenden(null), false);
  assert.equal(kameraDarfDatenSenden({}), false);
  assert.equal(kameraDarfDatenSenden({ freigegeben: false }), false);
  assert.equal(kameraDarfDatenSenden({ freigegeben: true }), true);
});



test("Friday status lists every registered Eve feature and its Friday release state", () => {
  const status = mark13Status();
  const funktionen = katalog();
  assert.equal(status.modus, IST_EVE ? "eve" : "friday");
  assert.deepEqual(status.funktionsFreigaben.map((f) => f.id), funktionen.map((f) => f.id));
  for (const f of status.funktionsFreigaben) {
    assert.equal(f.inEve, true);
    assert.equal(f.inFriday, IST_EVE ? false : istFrei(f.id));
    assert.equal(f.status, IST_EVE ? "test-offen" : istFrei(f.id) ? "freigegeben" : "gesperrt");
  }
  assert.equal(status.funktionsFreigaben.some((f) => f.id === "unknown-new-feature"), false);
});

test("new features are locked in Friday until explicitly released", () => {
  assert.equal(istFrei("mark13-mission-agent-routing"), false);
  assert.equal(istFrei("mark13-agent-office"), false);
  assert.equal(istFrei("unknown-new-feature"), true); // bestehende Friday-Funktionen ohne Katalog-Eintrag bleiben frei
});

test("bestehende Friday-Funktionen bleiben nach MARK XIII frei", () => {
  for (const id of ["app-zentrale", "live-sport", "lernecke-recherche", "markt-plus", "webseiten-live"]) {
    if (katalog().some((f) => f.id === id)) continue; // steht sie im Katalog, entscheidet Kevins Freigabe
    assert.equal(istFrei(id), true, `${id} wäre in Friday gesperrt`);
  }
});
