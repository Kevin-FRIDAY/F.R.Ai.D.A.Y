// PDFs verstehen (v12.1.0, „Friday 10x“ Stufe 3): Ein PDF geht als Dokument-Block an Claude,
// ohne Text kommt eine Zusammenfassungs-Bitte, und im Verlauf steht ein Hinweis fürs Nachfragen.
import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

process.env.FRIDAY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "friday-pdf-"));
process.env.FRIDAY_OHNE_STREAM = "1";
let letzte = null;
const claude = http.createServer((req, res) => {
  let b = "";
  req.on("data", (c) => (b += c));
  req.on("end", () => {
    letzte = JSON.parse(b);
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ id: "m", type: "message", role: "assistant", model: "test", stop_reason: "end_turn", content: [{ type: "text", text: "Eine Rechnung über 42 Euro." }], usage: { input_tokens: 1, output_tokens: 1 } }));
  });
});
await new Promise((r) => claude.listen(0, "127.0.0.1", r));
process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${claude.address().port}`;
process.env.ANTHROPIC_API_KEY ||= "test";
const { ask } = await import("./brain.js");
const store = await import("./store.js");
test.after(() => claude.close());

const PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF").toString("base64");

test("PDF ohne Frage: Dokument-Block + Zusammenfassung", async () => {
  const r = await ask({ text: "", image: { data: PDF, mediaType: "application/pdf", name: "Rechnung.pdf" }, channel: "pdftest" });
  assert.match(r.answer, /42 Euro/);
  const inhalt = letzte.messages.at(-1).content;
  const dok = inhalt.find((b) => b.type === "document");
  assert.ok(dok, "document-Block fehlt");
  assert.equal(dok.source.media_type, "application/pdf");
  assert.equal(dok.title, "Rechnung.pdf");
  assert.ok(!inhalt.some((b) => b.type === "image"));
  assert.match(inhalt.at(-1).text, /zusammen/i);
  const verlauf = store.getHistory("pdftest");
  assert.match(verlauf.at(-2).content, /PDF „Rechnung\.pdf“/);
});

test("PDF mit Frage: Frage geht mit", async () => {
  await ask({ text: "Bis wann muss ich zahlen?", image: { data: PDF, mediaType: "application/pdf", name: "Brief.pdf" }, channel: "pdftest2" });
  const inhalt = letzte.messages.at(-1).content;
  assert.equal(inhalt.at(-1).text, "Bis wann muss ich zahlen?");
});

test("Foto bleibt Foto", async () => {
  const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
  await ask({ text: "", image: { data: png, mediaType: "image/png" }, channel: "pdftest3" });
  const inhalt = letzte.messages.at(-1).content;
  assert.ok(inhalt.some((b) => b.type === "image"));
  assert.ok(!inhalt.some((b) => b.type === "document"));
});
