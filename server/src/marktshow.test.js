// v17.10.0 Markt-Show: Sätze mit Szenen im Lagebild, Traden-Bericht bei offenem Fenster.
import { test } from "node:test";
import assert from "node:assert/strict";
import { lagebild } from "./markt-lage.js";
import { berichtCommand, istBerichtImTraden, marktShow, nimmShow } from "./traden.js";

const kurse = Array.from({ length: 61 }, (_, i) => ({ symbol: i === 0 ? "BTC-EUR" : i === 60 ? "PEPE-EUR" : `M${i}-EUR`, mid: 100 + i, change24h: i === 0 ? 6 : i === 60 ? -7 : (i % 3) - 1 }));

test("Lagebild: jeder Satz hat seine Szene, alle 61 Märkte dabei", () => {
  const l = lagebild({ kurse, analysen: [], positions: [], an: false });
  assert.equal(l.maerkte.length, 61);
  assert.equal(l.maerkte[0].symbol, "BTC-EUR");
  assert.equal(l.text, l.saetze.map((s) => s.t).join(" "));
  assert.match(l.saetze[0].t, /Ich beobachte gerade 61 Euro-Kryptomärkte/);
  assert.deepEqual(l.saetze[0].szene, { art: "alle" });
  assert.equal(l.saetze[1].szene.art, "stark");
  assert.deepEqual(l.saetze[1].szene.hervor, [{ symbol: "BTC-EUR", ton: "stark" }, { symbol: "PEPE-EUR", ton: "schwach" }]);
  assert.ok(l.saetze.some((s) => s.szene?.art === "keine"));
  assert.ok(l.saetze.some((s) => s.szene?.art === "autohandel"));
  assert.equal(l.saetze.at(-1).szene, null);
});

test("Traden offen: „zeig mir was zum Markt“ wird zum Bericht, andere Befehle nicht", () => {
  for (const t of ["Friday, zeig mir was zum Markt", "was ist am Markt los?", "erzähl mir was", "wie ist die Stimmung"]) assert.ok(istBerichtImTraden(t), t);
  for (const t of ["öffne Traden", "zeig mir Gold", "kaufe Bitcoin", "schließ das Fenster", "öffne das Handelsbudget"]) assert.ok(!istBerichtImTraden(t), t);
});

test("Bericht liefert Show + Aktion, nur einmal abholbar", async () => {
  const lage = lagebild({ kurse, an: true, budget: 50 });
  lage.naechstes = ["Friday wartet."];
  assert.equal(await berichtCommand("zeig mir was zum Markt", async () => lage), null); // ohne offenes Traden: nicht hier
  const r = await berichtCommand("zeig mir was zum Markt", async () => lage, { tradenOffen: true });
  assert.ok(r.actions.includes("marktshow"));
  assert.equal(r.marktshow.saetze.at(-1).t, "Als Nächstes: Friday wartet.");
  assert.equal(r.marktshow.maerkte.length, 61);
  assert.ok(nimmShow());
  assert.equal(nimmShow(), null);
  assert.equal(marktShow(null), null);
});
