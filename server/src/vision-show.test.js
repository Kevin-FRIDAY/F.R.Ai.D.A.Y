// v14.9.0 Friday Vision Start-Show: Sprachbefehle, Rundflug-Daten und Markt-Kapitel (nur lesen).
import test from "node:test";
import assert from "node:assert/strict";
import { quickCommand, istStart, lageDaten, marktKapitel, STATIONEN } from "./vision-show.js";
import { quickCommand as zentralenQuick } from "./zentralen.js";

const a = (t, ch = "test") => quickCommand(t, ch)?.actions || null;

test("Start-Befehle", () => {
  for (const t of ["Start Friday", "Starte Friday.", "Friday, start Friday", "starte Friday Vision", "Friday, starte Friday Vision",
    "Start Friday Vision", "Friday Vision starten", "Vision starten", "starte die Vision-Show", "Friday Vision Show", "starte die Show", "Starte Vision"]) {
    assert.ok(istStart(t), t);
  }
  assert.deepEqual(a("Start Friday", "s1"), ["vision_show"]);
});

test("Kamera-Befehle bleiben bei der Kamera", () => {
  for (const t of ["öffne Friday Vision", "zeig mir Friday Vision", "Friday Vision an", "Kamera an", "was siehst du", "starte die Kamera"]) {
    assert.equal(istStart(t), false, t);
    assert.equal(quickCommand(t, "k"), null, t);
  }
  assert.deepEqual(zentralenQuick("öffne Friday Vision", "web")?.actions, ["kamera_reiter:vision"]);
});

test("Weiter / Markt / Stopp nur während der Show", () => {
  assert.equal(a("weiter", "w0"), null);
  assert.equal(a("stopp", "w0"), null);
  a("starte Friday Vision", "w1");
  assert.deepEqual(a("weiter", "w1"), ["vision_show_weiter"]);
  assert.deepEqual(a("geh zum Markt", "w1"), ["vision_show_markt"]);
  assert.deepEqual(a("mach weiter", "w1"), ["vision_show_fortsetzen"]);
  assert.deepEqual(a("stopp", "w1"), ["vision_show_stopp"]);
  assert.equal(a("weiter", "w1"), null);
  assert.deepEqual(a("beende Friday Vision", "w2"), ["vision_show_stopp"]);
});

const meldung = (title, source = "Reuters") => ({ title, source, link: "https://example.com/" + encodeURIComponent(title), date: new Date(Date.now() - 2 * 3600000).toISOString() });

test("Rundflug: Top-Meldungen zuerst, dann die Länder, ohne doppelte Meldungen", async () => {
  const gleich = "Großer Gipfel zwischen Washington und Berlin beginnt heute";
  const d = await lageDaten({
    holeTop: async () => [meldung(gleich), meldung("Börsen weltweit legen nach Zinssignal kräftig zu"), meldung("Sturm über dem Atlantik zieht nach Osten weiter")],
    holeLand: async (c) => ({ items: [meldung(gleich), meldung(`Neue Regierungserklärung in ${c.name} sorgt für Debatte`), meldung(`Wirtschaft in ${c.name} wächst stärker als erwartet`)] }),
  });
  assert.equal(d.stationen.length, 1 + STATIONEN.length);
  assert.equal(d.stationen[0].id, "top");
  assert.match(d.stationen[0].text, /^Zuerst die Top-Meldungen\./);
  assert.deepEqual(d.stationen.slice(1, 4).map((s) => s.kurz), ["Deutschland", "USA", "Ukraine"]);
  const alle = d.stationen.flatMap((s) => s.schlagzeilen.map((x) => x.titel));
  assert.equal(alle.filter((t) => t.startsWith("Großer Gipfel")).length, 1, "gleiche Meldung nur einmal");
  assert.match(d.stationen[3].text, /^Ich bin jetzt in der Ukraine\./);
});

test("Rundflug: Ausfall wird ehrlich gesagt", async () => {
  const d = await lageDaten({ holeTop: async () => { throw new Error("weg"); }, holeLand: async () => { throw new Error("weg"); } });
  assert.match(d.stationen[0].text, /kann ich gerade nicht abrufen/);
  assert.match(d.stationen[1].text, /kann ich gerade nicht abrufen/);
});

test("Markt: Stand, Plus/Minus, Einschätzung, Gekauft, Nicht gekauft", () => {
  const now = Date.parse("2026-12-26T15:00:00Z");
  const status = {
    an: true, einsatz: 12.5, guthaben: 1.2,
    kurse: [{ symbol: "BTC-EUR", bid: 110, mid: 110 }, { symbol: "SOL-EUR", bid: 9, mid: 9 }],
    positions: [{ symbol: "BTC-EUR", menge: 0.1, einstieg: 100, einsatz: 10 }],
    trades: [
      { zeit: "2026-12-26T09:00:00Z", art: "Kauf", symbol: "BTC-EUR", betrag: 10 },
      { zeit: "2026-12-26T11:00:00Z", art: "Verkauf", symbol: "ETH-EUR", pnl: 0.8, pnlNetto: 0.7 },
    ],
    kennzahlen: { verkaeufe: 3, ergebnisNetto: 2.4 },
    lage: {
      stimmung: { maerkte: 40, steigend: 28, fallend: 12, median24: 1.4, wort: "freundlich", stufe: 2 },
      gewinner: [{ symbol: "SOL-EUR", wert: 6.2 }], verlierer: [{ symbol: "DOGE-EUR", wert: -3.1 }],
      kandidaten: [{ symbol: "SOL-EUR" }],
      knapp: [{ symbol: "XRP-EUR", grund: "zu steil in 1 Std.", erklaerung: "Über 5 % in einer Stunde – Strohfeuer-Gefahr." }],
      positionen: [{ symbol: "BTC-EUR", kurs: 110 }],
      naechstes: ["Beim nächsten Durchlauf (jede Minute) prüft Friday SOL für einen Kauf, wenn das Signal dann noch steht."],
    },
  };
  const m = marktKapitel(status, now);
  assert.equal(m.ok, true);
  assert.deepEqual(m.kapitel.map((k) => k.id), ["stand", "plusminus", "einschaetzung", "gekauft", "nicht"]);
  const k = Object.fromEntries(m.kapitel.map((x) => [x.id, x]));
  assert.equal(k.stand.wert, "23,50 €"); // 12,50 frei + 0,1 × 110
  assert.match(k.stand.text, /23,50 Euro/);
  assert.equal(k.plusminus.ton, "plus");
  assert.match(k.plusminus.text, /plus 1,00 Euro/);
  assert.match(k.plusminus.text, /heute habe ich einmal verkauft, mit plus 0,70 Euro/);
  assert.match(k.einschaetzung.text, /Stimmung ist freundlich/);
  assert.match(k.gekauft.text, /BTC für 10,00 Euro heute um 10:00/);
  assert.match(k.nicht.text, /SOL erfüllt gerade alle Kaufregeln/);
  assert.match(k.nicht.text, /XRP nicht, über 5 % in einer Stunde/);
  assert.match(k.nicht.text, /keine Vorhersage/);
});

test("Markt: Autohandel aus und keine Daten", () => {
  const m = marktKapitel({ an: false, einsatz: 20, kurse: [{ symbol: "BTC-EUR", bid: 1 }], trades: [], lage: { stimmung: { maerkte: 1, steigend: 0, fallend: 1, wort: "schwach", stufe: -2 }, kandidaten: [{ symbol: "ADA-EUR" }] } });
  const nicht = m.kapitel.find((x) => x.id === "nicht");
  assert.match(nicht.text, /weil der Autohandel aus ist/);
  assert.match(m.kapitel.find((x) => x.id === "gekauft").text, /noch nichts/);
  assert.equal(marktKapitel({}).ok, false);
});

test("v14.10.1: Whisper-Hörfehler „Wishing“ startet die Show", () => {
  for (const s of ["startet Friday Wishing", "Friday startet Friday Wishing.", "starte Friday Wision", "Friday Fision starten", "starte Vision"]) {
    assert.deepEqual(quickCommand(s, "hf")?.actions, ["vision_show"], s);
  }
  assert.equal(quickCommand("ich wünsche mir was", "hf2"), null);
  assert.equal(quickCommand("wischen", "hf3"), null);
});
