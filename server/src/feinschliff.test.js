// v14.0.0 Feinschliff: Meldungen, Werkstatt-Prüfung, Lern-Bericht, Hörfehler, Präzisions-Regeln.
import test from "node:test";
import assert from "node:assert/strict";
import { landBezug, themaVon, zeitText, meldungSatz, anreichern, promptZeile } from "./meldung-detail.js";
import { bauPruefung, pruefungEintragen, echteLaenge, huelle } from "./werkstatt-pruefung.js";
import { lernBericht, lernUebersicht, leererLernZustand, lerneAusTrade, anpassungFuer } from "./handel-lernen.js";
import { reparieren } from "./sprachherz.js";
import { praezisionText, redeflussText } from "./wortschatz.js";
import { schlagzeilenDetail } from "./weltgespraech.js";

const ITALIEN = { id: "380", name: "Italien", cap: "Rome" };
const USA = { id: "840", name: "Vereinigte Staaten", cap: "Washington D.C." };

test("Meldungen: Landesbezug erkennt Land, Hauptstadt, Bewohner", () => {
  assert.equal(landBezug("Italiens Regierung verliert Abstimmung", ITALIEN), true);
  assert.equal(landBezug("Rom: Papst feiert Christmette", ITALIEN), true);
  assert.equal(landBezug("Wien: Neue Regeln für Mieter", ITALIEN), false);
  assert.equal(landBezug("US-Präsident trifft Kanzler", USA), true);
  assert.equal(landBezug("Unwetter in Bayern", USA), false);
});

test("Meldungen: Meldungen mit Landesbezug rutschen nach vorn, Reihenfolge sonst stabil", () => {
  const items = [{ title: "Wien: Streik der Bahn" }, { title: "Italien: Neuer Haushalt" }, { title: "Österreich wählt" }, { title: "Mailand: Italienische Mode" }];
  const r = anreichern(items, ITALIEN);
  assert.deepEqual(r.map((x) => x.title), ["Italien: Neuer Haushalt", "Mailand: Italienische Mode", "Wien: Streik der Bahn", "Österreich wählt"]);
  assert.equal(r[2].bezug, false);
  // Kein Treffer: alte Reihenfolge bleibt
  assert.deepEqual(anreichern([{ title: "A b c" }, { title: "D e f" }], ITALIEN).map((x) => x.title), ["A b c", "D e f"]);
});

test("Meldungen: Thema", () => {
  assert.equal(themaVon("Raketenangriff auf Charkiw"), "Konflikt");
  assert.equal(themaVon("Erdbeben der Stärke 6 erschüttert Japan"), "Unglück");
  assert.equal(themaVon("Parlament stimmt über Haushalt ab"), "Politik");
  assert.equal(themaVon("DAX schließt im Plus"), "Wirtschaft");
  assert.equal(themaVon("Bayern gewinnt in der Bundesliga"), "Sport");
  assert.equal(themaVon("Brandenburg feiert Weihnachten"), null); // „Brand“ im Ortsnamen ist kein Brand
  assert.equal(themaVon("Merz trifft sich mit dem Bürgermeister"), null);
});

test("Meldungen: Alter sprechbar und vollständiger Satz", () => {
  const now = Date.parse("2026-12-25T12:00:00Z");
  assert.equal(zeitText("2026-12-25T11:58:00Z", now), "gerade eben");
  assert.equal(zeitText("2026-12-25T11:40:00Z", now), "vor 20 Minuten");
  assert.equal(zeitText("2026-12-25T09:00:00Z", now), "vor drei Stunden");
  assert.equal(zeitText("2026-12-24T10:00:00Z", now), "gestern");
  assert.equal(zeitText("kaputt", now), "");
  assert.equal(meldungSatz("Regierung tritt zurück.", { source: "tagesschau.de", date: "2026-12-25T10:00:00Z", quellen: 4 }, now),
    "Regierung tritt zurück, meldet die Tagesschau vor zwei Stunden, von vier Quellen bestätigt");
  assert.equal(meldungSatz("Regierung tritt zurück", { source: "Reuters" }, now), "Regierung tritt zurück, meldet Reuters");
  assert.match(promptZeile({ title: "X", source: "dpa", date: "2026-12-25T11:00:00Z", quellen: 3, thema: "Politik", bezug: false }, 0, now), /\[vor 1 Std\. · dpa · 3 Quellen · Politik · evtl\. anderes Land\]/);
});

test("Meldungen: Welt-Runde/Lagebericht lesen erste Meldung mit allen Details, die anderen kürzer", () => {
  const now = Date.now();
  const items = [
    { title: "Erste große Meldung aus dem Land heute", source: "Reuters", date: new Date(now - 3600e3).toISOString(), quellen: 5, link: "https://a.example/1" },
    { title: "Zweite wichtige Meldung über die Wirtschaft", source: "dpa", date: new Date(now - 7200e3).toISOString(), quellen: 3 },
  ];
  const r = schlagzeilenDetail(items, 2, now);
  assert.equal(r[0].link, "https://a.example/1");
  assert.match(r[0].satz, /meldet Reuters vor einer Stunde, von fünf Quellen bestätigt$/);
  assert.match(r[1].satz, /meldet dpa vor zwei Stunden$/);
});

const PLAN = {
  kennzahlen: [{ label: "Länge", wert: "4.762 mm" }, { label: "Leistung", wert: "204 PS" }],
  schritte: [
    { status: "Karosserie", teile: [
      { name: "Unterbau", form: "profil", pos: [0, 0, 0], punkte2d: [[-2.38, 0.2], [2.38, 0.2], [2.3, 0.9], [-2.3, 1.0]], breite: 1.84 },
      { name: "Dach", form: "box", pos: [0, 1.3, 0], groesse: [2, 0.2, 1.5] },
    ] },
    { status: "Räder", teile: [
      { name: "Rad vorne links", form: "zylinder", pos: [1.4, 0.33, 0.8], radius: 0.33, hoehe: 0.22, achse: "z" },
      { name: "Rad vorne links", form: "zylinder", pos: [1.4, 0.33, -0.8], radius: 0.33, hoehe: 0.22, achse: "z" },
      { name: "Auspuff", form: "zylinder", pos: [-2.3, -0.3, 0.5], radius: 0.05, hoehe: 0.3, achse: "x" },
    ] },
    { status: "Licht", teile: [] },
  ],
};

test("Werkstatt: echte Länge aus Kennzahlen lesen", () => {
  assert.deepEqual(echteLaenge([{ label: "Länge", wert: "4.762 mm" }]), { wert: 4.762, art: "laenge" });
  assert.deepEqual(echteLaenge([{ label: "Höhe", wert: "828 m" }]), { wert: 828, art: "hoehe" });
  assert.deepEqual(echteLaenge([{ label: "Länge", wert: "4,76 m" }]), { wert: 4.76, art: "laenge" });
  assert.equal(echteLaenge([{ label: "Radstand", wert: "2.820 mm" }]), null);
  assert.equal(huelle({ form: "box", pos: [0, 1, 0], groesse: [2, 2, 2] })[0][1], 0);
});

test("Werkstatt: Bau-Prüfung misst Modell, findet Fehler, schreibt Infokarte", () => {
  const p = bauPruefung(PLAN);
  assert.equal(p.teile, 5);
  assert.ok(Math.abs(p.masse.laenge - 4.83) < 0.02, `Länge ${p.masse.laenge}`);
  assert.ok(p.abgleich && Math.abs(p.abgleich.abweichung) < 0.05);
  assert.ok(p.hinweise.some((h) => /unter dem Boden: Auspuff/.test(h)));
  assert.ok(p.hinweise.some((h) => /doppelt/.test(h)));
  assert.ok(p.hinweise.some((h) => /Abschnitt ohne Teile: Licht/.test(h)));
  const plan = structuredClone(PLAN);
  pruefungEintragen(plan); pruefungEintragen(plan); // zweimal: keine doppelten Zeilen
  assert.equal(plan.kennzahlen.filter((k) => k.label === "Modell-Maße").length, 1);
  assert.match(plan.kennzahlen.find((k) => k.label === "Maß-Abgleich").wert, /Original 4,76 m/);
  assert.equal(pruefungEintragen(null), null);
});

test("Markt: Lern-Bericht wertet aus, ohne die Regeln zu ändern", () => {
  let z = leererLernZustand();
  const vorher = anpassungFuer(z, "BTC-EUR");
  const v = [];
  for (let i = 0; i < 12; i++) {
    const gewinn = i % 3 !== 0;
    v.push({ symbol: i % 2 ? "BTC-EUR" : "ETH-EUR", zeit: new Date(Date.UTC(2026, 11, 1 + i, 8)).toISOString(), grund: gewinn ? "Gewinnziel" : "Stop-Loss", pnlNetto: gewinn ? 0.5 : -0.4, rendite: gewinn ? 0.015 : -0.012, haltedauerMin: gewinn ? 120 : 40 });
  }
  const b = lernBericht(v);
  assert.equal(b.n, 12);
  assert.equal(b.sicherheit, "mittel");
  assert.ok(Math.abs(b.trefferquote - 8 / 12) < 1e-9);
  assert.ok(b.gewinnFaktor > 1);
  assert.equal(b.ausstiege[0].grund, "Gewinnziel");
  assert.equal(b.tageszeit.find((t) => t.name === "Morgen").n, 12); // 8 Uhr UTC = 9 Uhr Berlin
  assert.ok(b.erkenntnisse.length >= 4);
  assert.deepEqual(lernBericht([]).n, 0);
  // Bericht steckt in der Übersicht, Anpassungen bleiben unberührt
  z = { ...z, verlauf: v };
  assert.equal(lernUebersicht(z).bericht.n, 12);
  assert.deepEqual(anpassungFuer(z, "BTC-EUR"), vorher);
  // lerneAusTrade bleibt unverändert nutzbar
  assert.ok(lerneAusTrade(z, v[0]).zustand.verlauf.length === 13);
});

test("Zuhören: neue Hörfehler-Korrekturen", () => {
  assert.equal(reparieren("zeig mir das markt radar").text, "zeig mir das Markt-Radar");
  assert.equal(reparieren("öffne die werk statt").text, "öffne die Werkstatt");
  assert.equal(reparieren("wie steht bit coin").text, "wie steht Bitcoin");
  assert.equal(reparieren("was macht ätherium").text, "was macht Ethereum");
  assert.equal(reparieren("kauft revolution x gerade").text, "kauft Revolut X gerade");
  assert.equal(reparieren("zeig mir die bau pläne").text, "zeig mir die Baupläne");
});

test("Antworten: Präzisions-Regeln im System-Text", () => {
  const t = praezisionText("Boss");
  assert.match(t, /zuerst genau das, was gefragt wurde/);
  assert.match(t, /beide Werte oder die Differenz/);
  assert.match(redeflussText("Boss"), /Bei Kursen, Preisen, Uhrzeiten/);
});
