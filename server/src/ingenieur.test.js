import test from "node:test";
import assert from "node:assert/strict";
import { windDruck, windAufTurm, nachweis, bemesseBisEsHaelt, pfahlTraglast, pfahlgruppe, baugrundSchaetzen, druckglied, eigenfrequenz, BETON } from "./ingenieur.js";
import { statikHochhaus } from "./statik-hochhaus.js";
import { pfeilerBemessen, ueberbauBemessen } from "./statik-tal.js";
import { bemesseHochhaus, bemesseBruecke, statikBruecke } from "./geobau.js";

test("Rechenkern: Wind nach Höhe, Nachweis, Pfähle, Knicken", () => {
  assert.ok(Math.abs(windDruck(10, 2) - 0.66) < 0.02); // 1,7·0,39 = 0,66 kN/m²
  assert.ok(windDruck(100, 2) > windDruck(10, 2) * 1.5);
  const w = windAufTurm(30, 100, 2);
  assert.ok(w.F > 2500 && w.F < 6000, `Windkraft ${w.F}`);
  const n = nachweis("Test", 80, 100, "MN");
  assert.equal(n.ausnutzung, 80); assert.equal(n.ok, true);
  assert.equal(BETON.C50.fcd, 28.33);
  const fels = baugrundSchaetzen({ hoeheNN: 250, tiefe: 120 });
  assert.equal(fels.fels, true);
  assert.ok(pfahlTraglast(fels).Rd > pfahlTraglast(baugrundSchaetzen({ hoeheNN: 5, amWasser: true })).Rd);
  const pg = pfahlgruppe(80, 40, fels);
  assert.ok(pg.ausnutzung <= 100 && pg.anzahl >= 4);
  const kurz = druckglied(10, { a: 1, b: 1, H: 3 }), lang = druckglied(10, { a: 1, b: 1, H: 30 });
  assert.ok(lang.Nrd < kurz.Nrd * 0.7, "lange Stütze knickt früher");
  assert.ok(Math.abs(eigenfrequenz(230) - 0.2) < 0.01);
});

test("Verstärken bis es hält: zu schwaches Bauteil wird größer", () => {
  const e = bemesseBisEsHaelt({ d: 0.2 }, (z) => ({ nachweise: [nachweis("Balken", 10, z.d * 20)] }), (z) => ((z.d = Math.round((z.d + 0.05) * 100) / 100), `d = ${z.d}`));
  assert.equal(e.haelt, true);
  assert.equal(e.zustand.d, 0.5);
  assert.equal(e.verstaerkt[0].vorher, 250);
});

test("Hochhaus: Kern, Stützen, Wind, Kippen, Pfähle – alle Nachweise halten, notfalls verstärkt", () => {
  for (const [N, fuss, nutzung] of [[5, [20, 14], "wohnen"], [30, [32, 26], "wohnen"], [60, [38, 30], "buero"], [120, [40, 32], "buero"]]) {
    const fh = nutzung === "buero" ? 3.8 : 3.25, dach = 5.5 + (N - 1) * fh;
    const s = statikHochhaus({ etagen: N, geschosshoehe: fh, dach, hoehe: dach + 10, fuss, nutzung });
    assert.equal(s.haelt, true, `${N} Etagen: ${s.nachweise.filter((n) => !n.ok).map((n) => `${n.name} ${n.ausnutzung}`).join(", ")}`);
    assert.ok(s.auslenkung <= (dach + 10) / 5 + 0.1);
    assert.ok(s.statik.some((g) => g.titel === "Nachweise"));
    if (N >= 60) { assert.ok(s.verstaerkt.length > 0, "hohe Türme brauchen Verstärkung"); assert.match(s.ansage, /verstärkt/); }
    if (N === 120) assert.ok(s.outrigger > 0);
  }
  const h = bemesseHochhaus({ etagen: 40, grund: { seiten: [50, 40] }, breitengrad: 52.5 });
  assert.ok(h.statikHH.haelt);
  assert.equal(h.pfaehle, h.statikHH.pfaehle.anzahl);
});

test("Talbrücke: Pfeiler einzeln mit Knicken und Sturm, Überbau mit Spannstahl", () => {
  const boden = baugrundSchaetzen({ hoeheNN: 200, tiefe: 90 });
  const klein = pfeilerBemessen({ H: 20, B: 14, gDeck: 250, q: 60, P: 1200, feld: 50, bh: 3, boden });
  const gross = pfeilerBemessen({ H: 120, B: 14, gDeck: 250, q: 60, P: 1200, feld: 50, bh: 3, boden });
  assert.ok(klein.haelt && gross.haelt);
  assert.ok(gross.a > klein.a && gross.knick < klein.knick);
  assert.ok(gross.pfaehle.anzahl >= klein.pfaehle.anzahl);
  const ub = ueberbauBemessen({ feld: 50, B: 14, gDeck: 250, q: 60, P: 1200, bhStart: 2 });
  assert.ok(ub.haelt && ub.spannstahl > 0);
});

test("Balkenbrücke: Hauptträger werden verstärkt, bis Biegung und Durchbiegung halten", () => {
  const b = bemesseBruecke({ breiteWasser: 60, uferHoehe: [2, 2], schiff: {}, nutzung: "strasse", typWunsch: "balkenbruecke" });
  const st = statikBruecke(b, { gewaesser: { breite: 60 }, schiff: {} });
  const nw = st.find((g) => g.titel === "Nachweise Hauptträger");
  assert.ok(nw, "Nachweise fehlen");
  assert.ok(nw.zeilen.every((z) => !/✗/.test(z.wert)));
  assert.ok(st.some((g) => g.titel === "Verstärkt"));
});
