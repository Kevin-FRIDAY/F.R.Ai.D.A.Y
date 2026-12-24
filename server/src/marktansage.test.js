// Tests: node --test server/src/marktansage.test.js
import test from "node:test";
import assert from "node:assert/strict";
import { maerkteImSatz, marktansageMarkieren, istMarktGespraech } from "./marktansage.js";

test("Gold, Dollar, Euro werden je Satz erkannt", () => {
  assert.deepEqual(maerkteImSatz("Gold ist gerade stark."), ["GC=F"]);
  assert.deepEqual(maerkteImSatz("Der Dollar schwankt."), ["DX-Y.NYB"]);
  assert.deepEqual(maerkteImSatz("Der Euro geht runter."), ["EURUSD=X"]);
});
test("Vergleich: beide Märkte in Sprechreihenfolge", () => {
  assert.deepEqual(maerkteImSatz("Der Euro verliert gegen den Dollar."), ["EURUSD=X", "DX-Y.NYB"]);
  assert.deepEqual(maerkteImSatz("Bitcoin und Ethereum steigen, der Ölpreis fällt."), ["BTC-USD", "ETH-USD", "BZ=F"]);
});
test("Währung als Preis-Einheit zählt nicht", () => {
  assert.deepEqual(maerkteImSatz("Gold kostet 3.900 Euro je Unze."), ["GC=F"]);
  assert.deepEqual(maerkteImSatz("Das kostet 5 Euro."), []);
});
test("Längster Treffer gewinnt", () => {
  assert.deepEqual(maerkteImSatz("Der Euro Stoxx legt zu."), ["^STOXX50E"]);
  assert.deepEqual(maerkteImSatz("Die Goldpreise ziehen an."), ["GC=F"]);
});
test("Nur im Markt-Gespräch", () => {
  assert.equal(istMarktGespraech("sag mir was zum Markt"), true);
  assert.equal(istMarktGespraech("was kostet ein Döner", []), false);
  assert.equal(istMarktGespraech("hallo", ["kurs:GC=F"]), true);
  const r = marktansageMarkieren({ answer: "Das sind 5 Euro.", actions: [] }, { text: "wie teuer ist Pizza" });
  assert.ok(!r.actions.includes("marktansage"));
});
test("Antwort bekommt Sätze + Aktion", () => {
  const r = marktansageMarkieren({ answer: "x", sprechen: "[ernst] Gold ist stark. Der Dollar schwankt! Euro gegen Dollar: der Euro fällt.", actions: ["kurs:GC=F"] }, { text: "sag mir was zum Markt" });
  assert.ok(r.actions.includes("marktansage"));
  assert.deepEqual(r.marktansage.saetze.map((s) => s.s), [["GC=F"], ["DX-Y.NYB"], ["EURUSD=X", "DX-Y.NYB"]]);
  assert.deepEqual(r.marktansage.maerkte.map((m) => m.name), ["Gold", "US-Dollar", "Euro"]);
});
