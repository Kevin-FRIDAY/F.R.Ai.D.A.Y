import test from "node:test";
import assert from "node:assert/strict";
import { erkenne, rechne, ansage, holeWindrad, quickCommand, _setzeFetch } from "./windrad.js";

test("erkennt den Wunsch nach einem einzelnen Windrad", () => {
  assert.ok(erkenne("Friday, bau mir mal so ein einzelnes Windrad"));
  assert.ok(erkenne("zeig mir wie ein Windrad gebaut wird"));
  assert.ok(!erkenne("bau mir in Deutschland einen Windpark"));
  assert.ok(!erkenne("wie ist das Wetter"));
});

test("legt Fundament, Turm, Generator, Blätter und Bolzen aus (ohne Netz)", async () => {
  _setzeFetch(async () => { throw new Error("offline"); });
  const r = await rechne();
  _setzeFetch(null);
  assert.ok(r.fundament.einbinde >= 30 && r.fundament.einbinde <= 60, `Einbindetiefe ${r.fundament.einbinde}`);
  assert.equal(r.turm.flansche.length, 4);
  assert.ok(r.turm.schrauben > 400);
  assert.equal(r.blaetter.bolzen, 128);
  assert.ok(r.sturm.auslastung < 1, "Turm hält den 50-Jahre-Sturm");
  assert.ok(r.fundament.f0 > r.fundament.f1P && r.fundament.f0 < r.fundament.f3P, "Eigenfrequenz zwischen 1P und 3P");
  assert.ok(r.fundament.sigma <= r.fundament.fy, "Pfahl hält");
  assert.ok(r.gesamt > 300, "viele Varianten gerechnet");
  assert.ok(r.verstaerkt.dauerfest || r.verstaerkt.jahre >= 25, "gewählte Bolzen halten 25 Jahre");
  assert.ok(r.generator.pole > 150 && r.generator.durchmesser <= 11);
  assert.ok(r.gehaeuse.dicke > 0.002 && r.gehaeuse.dicke < 0.03);
  const a = ansage(r);
  assert.equal(a.schritte.length, 8);
  for (const s of a.schritte) assert.ok(a.text.includes(s.start), `Start fehlt: ${s.art}`);
});

test("Schnellbefehl liefert Aktion und speichert die Rechnung", async () => {
  _setzeFetch(async () => { throw new Error("offline"); });
  const q = await quickCommand("Friday, bau mir mal so ein einzelnes Windrad");
  assert.ok(q && q.answer);
  const akt = (q.actions || []).find((x) => String(x).startsWith("windrad:"));
  assert.ok(akt);
  assert.ok(holeWindrad(akt.slice(8)));
  _setzeFetch(null);
});

// v15.8.0: Nach dem Windpark baut Friday eine Anlage aus genau diesem Park auf – an Land mit Flachgründung
import { fuerPark } from "./windrad.js";
import { quickCommand as wpQuick, holeSuche, _setzeFetch as wpFetch } from "./windpark.js";

async function parkAus(satz) {
  const r = await wpQuick(satz);
  const id = r.actions[1].split(":")[1];
  let j;
  for (let i = 0; i < 600; i++) { j = holeSuche(id); if (j.status === "fertig") break; await new Promise((x) => setTimeout(x, 50)); }
  return j.plan;
}

test("v15.8.0: Windrad aus dem Windpark – an Land Betonfundament, auf See Monopile", async () => {
  wpFetch(async () => { throw new Error("offline"); }); _setzeFetch(async () => { throw new Error("offline"); });
  try {
    const land = await fuerPark(await parkAus("bau einen Windpark an Land"));
    const rl = holeWindrad(land.id);
    assert.equal(rl.land, true);
    assert.equal(rl.anlage.mw, 7);
    assert.equal(rl.fundament.art, "flach");
    assert.ok(rl.fundament.e <= rl.fundament.eMax && rl.fundament.sigma <= rl.fundament.sigZul);
    assert.ok(rl.fundament.D >= 16 && rl.fundament.D <= 36);
    assert.match(land.text, /^Jetzt baue ich eine Anlage auf\./);
    assert.match(land.text, /Kubikmeter Beton/);
    for (const s of rl.schritte) assert.ok(land.text.includes(s.start), s.art);
    const see = await fuerPark(await parkAus("bau einen Windpark in der Ostsee"));
    const rs = holeWindrad(see.id);
    assert.equal(rs.land, false);
    assert.ok(rs.fundament.einbinde > 10 && rs.fundament.D >= 7);
    assert.equal(await fuerPark("gibtsnicht"), null);
  } finally { wpFetch(null); _setzeFetch(null); }
});
