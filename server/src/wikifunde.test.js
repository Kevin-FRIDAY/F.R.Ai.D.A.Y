// Wikipedia-Funde (v10.9.0): merken, Werkzeug „lookup“ merkt mit, Sprachbefehl zeigt einen oder mehrere Funde.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
process.env.FRIDAY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "wikifunde-"));

const ARTIKEL = {
  Albert_Einstein: { title: "Albert Einstein", extract: "Albert Einstein war ein Physiker. Er entwickelte die Relativitätstheorie.", thumbnail: { source: "https://upload.wikimedia.org/einstein.jpg" }, content_urls: { desktop: { page: "https://de.wikipedia.org/wiki/Albert_Einstein" } } },
  Marie_Curie: { title: "Marie Curie", extract: "Marie Curie war eine Physikerin und Chemikerin.", content_urls: { desktop: { page: "https://de.wikipedia.org/wiki/Marie_Curie" } } },
};
globalThis.fetch = async (url) => {
  const name = decodeURIComponent(String(url).split("/page/summary/")[1] || "");
  const a = ARTIKEL[name];
  return { ok: Boolean(a), status: a ? 200 : 404, json: async () => a || {} };
};

const W = await import("./wikifunde.js");
const { runTool } = await import("./tools.js");

test("lookup merkt den Fund und gibt fund_id zurück", async () => {
  const r = await runTool("lookup", { term: "Albert Einstein" });
  assert.equal(r.titel, "Albert Einstein");
  assert.ok(r.fund_id);
  const f = W.hole(r.fund_id);
  assert.equal(f.bild, "https://upload.wikimedia.org/einstein.jpg");
  assert.equal(f.frage, "Albert Einstein");
});

test("Fehler wird nicht gemerkt", async () => {
  const r = await runTool("lookup", { term: "Gibtsnicht" });
  assert.ok(r.error);
  assert.equal(r.fund_id, undefined);
});

test("Sprachbefehl zeigt alle Funde der letzten Minuten, ältester zuerst", async () => {
  await runTool("lookup", { term: "Marie Curie" });
  const q = W.quickCommand("Friday, zeig mir was du aus Wikipedia geholt hast");
  assert.equal(q.actions.length, 2);
  assert.ok(q.actions.every((a) => a.startsWith("wikifund:")));
  assert.equal(W.hole(q.actions[0].slice(9)).titel, "Albert Einstein");
  assert.match(q.answer, /Albert Einstein.*Marie Curie/);
  assert.ok(W.quickCommand("was hast du bei wikipedia gefunden"));
  assert.ok(W.quickCommand("zeig mir den wikipedia artikel"));
  assert.equal(W.quickCommand("öffne wikipedia"), null); // bleibt Mac-Befehl
  assert.equal(W.quickCommand("wer war einstein"), null);
});

test("gleicher Artikel nicht doppelt, Liste begrenzt", async () => {
  await runTool("lookup", { term: "Albert Einstein" });
  assert.equal(W.liste().filter((f) => f.titel === "Albert Einstein").length, 1);
  assert.equal(W.letzter().titel, "Albert Einstein");
});
