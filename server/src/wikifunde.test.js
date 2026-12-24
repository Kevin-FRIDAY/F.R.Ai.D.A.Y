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

test("Nachrichten, Unterlagen und Websuche werden Funde mit eigener Art", async () => {
  const b = W.ausWerkzeug("world_news", { country: "Nigeria" }, { land: "Nigeria", schlagzeilen: ["Wahl in Lagos (BBC)", "Ölpreis steigt (Reuters)"] });
  assert.equal(W.hole(b).art, "bericht");
  assert.equal(W.hole(b).eintraege[1].meta, "Reuters");
  const d = W.ausWerkzeug("dokumente_suchen", { frage: "Kündigung" }, { stellen: [{ quelle: "Mietvertrag.pdf, S. 3", text: "Die Kündigungsfrist beträgt drei Monate." }] });
  assert.equal(W.hole(d).art, "dokument");
  const ids = W.ausWebsuche([
    { type: "server_tool_use", id: "s1", name: "web_search", input: { query: "Mars Mission 2026" } },
    { type: "web_search_tool_result", tool_use_id: "s1", content: [{ type: "web_search_result", url: "https://www.esa.int/mars", title: "ESA Mars", page_age: "vor 2 Tagen" }] },
  ]);
  assert.equal(ids.length, 1);
  assert.equal(W.hole(ids[0]).eintraege[0].meta, "esa.int · vor 2 Tagen");
  assert.equal(W.ausWerkzeug("world_news", {}, { error: "x" }), null);
});

test("bilder_suchen über Wikimedia Commons", async () => {
  const vorher = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ query: { pages: [{ title: "File:Tiger.jpg", imageinfo: [{ thumburl: "https://upload.wikimedia.org/x/800px-Tiger.jpg", descriptionurl: "https://commons.wikimedia.org/wiki/File:Tiger.jpg", extmetadata: { Artist: { value: "<a>Max</a>" }, LicenseShortName: { value: "CC BY 4.0" } } }] }] } }) });
  const r = await runTool("bilder_suchen", { suche: "Tiger" });
  globalThis.fetch = vorher;
  assert.equal(r.bilder[0].urheber, "Max");
  const id = W.ausWerkzeug("bilder_suchen", { suche: "Tiger" }, r);
  assert.equal(W.hole(id).art, "bild");
  assert.ok(W.quickCommand("zeig mir was du gefunden hast"));
});
