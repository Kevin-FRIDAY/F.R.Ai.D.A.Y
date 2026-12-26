// Tests für Routen Plus (v14.1.0): Autobahnen, Staumeldungen auf der Strecke, Rad-Typen, Höhen, Wetter, Sprache.
// Läuft ohne Internet: fetch wird durch Probe-Antworten ersetzt.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as plus from "./routen-plus.js";
import { erkenneRoute, sprechText } from "./routen.js";

test("Autobahnen aus OSRM-Schritten mit Kilometern und Anteil", () => {
  const steps = [
    { ref: "B 2; B 5", distance: 1000 },
    { ref: "A 114", distance: 8000 },
    { ref: "A 10", distance: 29000 },
    { ref: "A 24", distance: 175000 },
    { ref: "", distance: 3000 },
  ];
  const r = plus.autobahnenAusOsrm(steps, 216000);
  assert.deepEqual(r.autobahnen.map((a) => a.ref), ["A 114", "A 10", "A 24"]);
  assert.equal(r.autobahnen[2].km, 175);
  assert.ok(r.autobahnAnteil > 0.95 && r.autobahnAnteil <= 1);
  assert.equal(plus.ueberText(r.autobahnen), "A 114, A 10 und A 24");
});

test("Autobahnen aus Google-Text", () => {
  const ab = plus.autobahnenAusText("A24", "Auf A 10 Richtung Hamburg fahren", "A24 nehmen");
  assert.deepEqual(ab.map((a) => a.ref), ["A 24", "A 10"]);
});

test("OSRM-Schritte werden deutsch", () => {
  const s = plus.osrmSchritte([
    { maneuver: { type: "depart", location: [13.4, 52.5] }, name: "Spandauer Straße", distance: 2 },
    { maneuver: { type: "turn", modifier: "right", location: [13.41, 52.51] }, name: "Karl-Liebknecht-Straße", ref: "B 2; B 5", distance: 1087 },
    { maneuver: { type: "merge", modifier: "slight left" }, ref: "A 10", name: "", destinations: "A 10: Potsdam, Hamburg, Berlin-Zentrum", distance: 29091 },
    { maneuver: { type: "off ramp", modifier: "slight right" }, ref: "", name: "", destinations: "Elbbrücken, Arena", distance: 26 },
    { maneuver: { type: "roundabout", exit: 3 }, name: "Großer Stern", distance: 100 },
    { maneuver: { type: "exit roundabout" }, name: "Straße des 17. Juni", distance: 500 },
    { maneuver: { type: "arrive" }, distance: 0 },
  ]);
  assert.equal(s[0].text, "Losfahren auf Spandauer Straße");
  assert.equal(s[1].text, "Rechts abbiegen auf Karl-Liebknecht-Straße (B 2, B 5)");
  assert.equal(s[1].icon, "↱");
  assert.equal(s[2].text, "Auffahren auf A 10 Richtung Potsdam, Hamburg");
  assert.equal(s[3].text, "Ausfahrt nehmen Richtung Elbbrücken, Arena");
  assert.match(s[4].text, /3\. Ausfahrt/);
  assert.equal(s[4].distanz, 600, "Ausfahrt aus dem Kreisverkehr zählt zum Kreisverkehr");
  assert.equal(s.length, 5);
});

test("Abstand zur Linie und Fahrtrichtung", () => {
  const linie = [[52.0, 13.0], [52.1, 13.0], [52.2, 13.0]];
  const a = plus.abstandZurLinie([52.05, 13.001], linie);
  assert.ok(a.m < 100 && a.m > 50);
  assert.ok(a.i > 0.4 && a.i < 0.6);
  assert.ok(Math.abs(plus.richtung({ lat: 52, lon: 13 }, { lat: 53, lon: 13 }) - 0) < 1);
  assert.ok(Math.abs(plus.richtung({ lat: 52, lon: 13 }, { lat: 52, lon: 14 }) - 90) < 1);
});

function mitFetch(antworten, fn) {
  const alt = globalThis.fetch;
  const urls = [];
  globalThis.fetch = async (url, opt) => {
    urls.push(String(url));
    for (const [muster, wert] of antworten) {
      if (String(url).includes(muster)) {
        const body = typeof wert === "function" ? wert(url, opt) : wert;
        return { ok: true, status: 200, text: async () => JSON.stringify(body), json: async () => body };
      }
    }
    return { ok: false, status: 404, text: async () => "{}", json: async () => ({}) };
  };
  return Promise.resolve(fn(urls)).finally(() => { globalThis.fetch = alt; });
}

test("Staumeldungen nur auf der eigenen Strecke und in Fahrtrichtung", async () => {
  // Strecke fährt nach Norden auf der A 7
  const linie = []; for (let i = 0; i <= 100; i++) linie.push([52.0 + i * 0.01, 10.0]);
  const warning = { warning: [
    { identifier: "w1", title: "A7 | Nordstadt - Weststadt", subtitle: "Süd -> Nord", extent: "52.30,10.0003,52.35,10.0003", coordinate: { lat: 52.30, long: 10.0003 }, delayTimeValue: "15", abnormalTrafficType: "STATIONARY_TRAFFIC", description: ["Stau"], isBlocked: "false" },
    { identifier: "w2", title: "A7 | Weststadt - Nordstadt", subtitle: "Nord -> Süd", extent: "52.60,10.0003,52.55,10.0003", coordinate: { lat: 52.60, long: 10.0003 }, delayTimeValue: "30", abnormalTrafficType: "STATIONARY_TRAFFIC", description: ["Gegenrichtung"] },
    { identifier: "w3", title: "A7 | weit weg", extent: "53.5,11.0,53.6,11.0", coordinate: { lat: 53.5, long: 11.0 }, delayTimeValue: "40" },
  ] };
  const roadworks = { roadworks: [
    { identifier: "r1", title: "A7 | Baustelle", subtitle: "Süd -> Nord", extent: "52.70,10.0002,52.72,10.0002", coordinate: { lat: 52.70, long: 10.0002 }, description: ["Länge: 2.5 km | Max. 80 km/h"], future: false },
    { identifier: "r2", title: "A7 | Zukunft", extent: "52.75,10.0,52.76,10.0", coordinate: { lat: 52.75, long: 10.0 }, future: true },
  ] };
  await mitFetch([["/A7/services/warning", warning], ["/A7/services/roadworks", roadworks], ["/A7/services/closure", { closure: [] }]], async () => {
    const r = await plus.meldungenAufStrecke([{ ref: "A 7" }], linie);
    assert.deepEqual(r.meldungen.map((m) => m.art), ["stau", "baustelle"]);
    assert.equal(r.verzoegerung, 15);
    assert.equal(r.meldungen[0].abschnitt, "zwischen Nordstadt und Weststadt");
    assert.equal(r.meldungen[0].stauArt, "Stau");
    assert.equal(r.meldungen[1].tempo, 80);
    assert.equal(r.meldungen[1].laengeKm, 2.5);
    assert.match(plus.meldungSatz(r.meldungen, r.verzoegerung), /Stau auf der A 7 zwischen Nordstadt und Weststadt, plus 15 Minuten/);
  });
});

test("Höhenmeter: Anstieg, Abstieg, steilstes Stück", () => {
  const werte = []; for (let i = 0; i <= 40; i++) werte.push(i <= 20 ? 100 + i * 3 : 160 - (i - 20) * 3); // 30 m Abstand, 10 % hoch, 10 % runter
  const h = plus.hoehen(werte, 30);
  assert.ok(h.hoch >= 40 && h.hoch <= 62, `hoch ${h.hoch}`);
  assert.ok(h.runter >= 40 && h.runter <= 62);
  assert.ok(h.steil >= 8 && h.steil <= 10.5, `steil ${h.steil}`);
  assert.equal(h.max, 160);
  assert.ok(h.profil.length >= 2);
});

test("Rad über Valhalla mit Typ, ruhig, flach und Höhen", async () => {
  let gesendet = null;
  const shape = "_c`|eBcw}vX_ibE?"; // zwei Punkte
  await mitFetch([["/route", (url, opt) => { gesendet = JSON.parse(opt.body); return { trip: { summary: { time: 3600, length: 23.5 }, legs: [{ shape, maneuvers: [{ type: 1, instruction: "Auf Spandauer Straße Richtung Norden radeln.", length: 0.1, begin_shape_index: 0 }, { type: 4, instruction: "Ziel erreicht.", begin_shape_index: 1 }], elevation: [30, 33, 36, 40, 38], elevation_interval: 30 }] } }; }]], async () => {
    const r = await plus.radValhalla({ lat: 52.5, lon: 13.4 }, { lat: 52.4, lon: 13.06 }, { typ: "ebike", ruhig: true, flach: true });
    assert.equal(gesendet.costing, "bicycle");
    assert.equal(gesendet.costing_options.bicycle.cycling_speed, 23);
    assert.equal(gesendet.costing_options.bicycle.use_roads, 0.05);
    assert.equal(gesendet.costing_options.bicycle.use_hills, 0.05);
    assert.equal(gesendet.directions_options.language, "de-DE");
    assert.equal(r.dauer, 3600);
    assert.equal(r.distanz, 23500);
    assert.equal(r.radName, "E-Bike");
    assert.equal(r.schritte.length, 1, "Ziel-Hinweis fällt weg");
    assert.equal(r.schritte[0].text, "Auf Spandauer Straße Richtung Norden radeln");
    assert.ok(r.hoehe && r.hoehe.max === 40);
  });
});

test("Auto ohne Autobahn über Valhalla", async () => {
  let gesendet = null;
  await mitFetch([["/route", (url, opt) => { gesendet = JSON.parse(opt.body); return { trip: { summary: { time: 7200, length: 150, has_toll: false }, legs: [{ shape: "_c`|eBcw}vX_ibE?", maneuvers: [{ type: 10, instruction: "Rechts auf B 5 abbiegen.", street_names: ["B 5"], length: 1, begin_shape_index: 0 }] }] } }; }]], async () => {
    const r = await plus.autoValhalla({ lat: 52.5, lon: 13.4 }, { lat: 53.5, lon: 10 }, { autobahn: true });
    assert.equal(gesendet.costing_options.auto.use_highways, 0);
    assert.equal(r.dauer, 7200);
    assert.deepEqual(r.vermeiden, { autobahn: true, maut: false, faehre: false });
    assert.equal(r.schritte[0].icon, "↱");
  });
});

test("Wetter unterwegs: Regen und Gegenwind", async () => {
  const jetzt = Date.now();
  const stunde = (k) => new Date(Math.floor(jetzt / 3600e3) * 3600e3 + k * 3600e3).toISOString().slice(0, 16);
  const hourly = { time: [stunde(0), stunde(1), stunde(2)], precipitation_probability: [10, 70, 80], precipitation: [0, 0.8, 1.2], wind_speed_10m: [26, 28, 27], wind_direction_10m: [0, 5, 355], wind_gusts_10m: [40, 52, 45], temperature_2m: [6, 5, 5] };
  await mitFetch([["forecast", { hourly }]], async () => {
    // Fahrt nach Norden, Wind kommt aus Norden → Gegenwind
    const w = await plus.radWetter({ lat: 50.0, lon: 8.0 }, { lat: 50.3, lon: 8.0 }, jetzt, 2.5 * 3600);
    assert.equal(w.windArt, "gegen");
    assert.equal(w.regenProz, 80);
    assert.equal(w.windRichtung, "Nord");
    const satz = plus.wetterSatz(w, () => "17:00");
    assert.match(satz, /Regen/);
    assert.match(satz, /kräftiger Gegenwind mit 27 km\/h/);
    assert.match(satz, /Böen bis 52/);
  });
});

test("Sprache: Wünsche werden erkannt und landen nicht im Ziel", () => {
  assert.deepEqual(erkenneRoute("Friday, wie lange brauche ich nach Hamburg ohne Autobahn"), { nach: "hamburg", modus: "auto", vermeiden: { autobahn: true, maut: false, faehre: false } });
  assert.deepEqual(erkenneRoute("wie lange brauche ich mit dem E-Bike nach Potsdam"), { nach: "potsdam", modus: "rad", rad: { typ: "ebike" } });
  assert.deepEqual(erkenneRoute("berechne mir eine ruhige flache Radroute nach Potsdam"), { nach: "potsdam", modus: "rad", rad: { ruhig: true, flach: true } });
  assert.equal(erkenneRoute("gibt es stau auf dem weg nach hamburg").modus, "auto");
  assert.equal(erkenneRoute("wie komme ich mit dem Rennrad zum Wannsee").rad.typ, "rennrad");
  assert.equal(erkenneRoute("zeig mir die route nach münchen über landstraße").vermeiden.autobahn, true);
  assert.equal(erkenneRoute("wie lange brauche ich nach Köln ohne Maut").vermeiden.maut, true);
  assert.equal(erkenneRoute("fahrradtour nach werder").modus, "rad");
  // Alte Sätze bleiben gleich
  assert.deepEqual(erkenneRoute("wie lange brauche ich nach Hamburg"), { nach: "hamburg" });
  assert.equal(erkenneRoute("wann fährt der nächste zug nach köln").modus, "oepnv");
  assert.equal(erkenneRoute("mit dem fahrrad zum alexanderplatz").nach, "alexanderplatz");
});

test("Vorlesen: Autobahnen, Stau, Vergleich und Fahrrad", () => {
  const basis = {
    nach: { name: "hamburg", art: "adresse" }, von: { name: "Zuhause", art: "heim" }, luftlinie: 255000,
    oepnv: { verbindungen: [] }, fuss: { zuWeit: true }, hinweis: "",
  };
  const e = {
    ...basis, modus: "auto",
    auto: { dauer: 10680, distanz: 289000, autobahnen: [{ ref: "A 10", km: 29 }, { ref: "A 24", km: 175 }], ueber: "A 10 und A 24", meldungen: [{ art: "stau", strasse: "A 24", stauArt: "Stau", abschnitt: "zwischen Wittstock und Pritzwalk", verz: 15, anteil: 0.3 }], meldungVerz: 15 },
    autoAlternativen: [{ kurz: "ohne_autobahn", name: "Ohne Autobahn", dauer: 14000, distanz: 317000 }],
    rad: { zuWeit: true },
  };
  const t = sprechText(e);
  assert.match(t, /über A 10 und A 24/);
  assert.match(t, /3 Stunden 13/, "15 Minuten Stau werden eingerechnet (2:58 + 0:15)");
  assert.match(t, /Stau auf der A 24 zwischen Wittstock und Pritzwalk, plus 15 Minuten/);
  assert.match(t, /Ohne Autobahn wären es 3 Stunden 53/);

  const r = { ...basis, modus: "rad", nach: { name: "potsdam", art: "adresse" }, auto: { dauer: 2400, distanz: 30000 },
    rad: { dauer: 4200, distanz: 32000, radTyp: "ebike", radName: "E-Bike", hoehe: { hoch: 140, steil: 7.5, steilNachKm: 12 }, ruhig: true, wetter: { regenProz: 10, regenMm: 0, wind: 18, windArt: "ruecken", windRichtung: "West", boeen: 30, temp: 8 } } };
  const tr = sprechText(r);
  assert.match(tr, /mit dem E-Bike etwa 1 Stunde 10/);
  assert.match(tr, /140 Höhenmeter bergauf/);
  assert.match(tr, /ruhige Wege/);
  assert.match(tr, /7,5 Prozent/);
  assert.match(tr, /Rückenwind mit 18 km\/h/);
});

test("Höhenmeter: flaches Land mit Messrauschen bleibt flach", () => {
  const werte = []; for (let i = 0; i < 300; i++) werte.push(35 + ((i * 7919) % 5) - 2); // ±2 m Rauschen
  assert.ok(plus.hoehen(werte, 100).hoch < 15);
});
