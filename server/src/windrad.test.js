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
