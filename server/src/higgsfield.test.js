// Tests für Higgsfield KI-Videos (v12.8.0): Satz verstehen, Schlüssel im Fenster Verbindungen, Rückfrage mit Preis,
// Auftrag bis zum fertigen Video – alles mit nachgebautem Higgsfield, ohne echtes Internet und ohne Kosten.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

process.env.FRIDAY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "friday-hf-test-"));
process.env.FRIDAY_VIDEO_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "friday-hf-video-"));
process.env.HIGGSFIELD_API_URL = "https://hf.test";
delete process.env.HIGGSFIELD_KEY;

const anfragen = [];
let antwort = () => ({ status: 404, body: {} });
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
globalThis.fetch = async (url, opt = {}) => {
  anfragen.push({ url: String(url), method: opt.method || "GET", headers: opt.headers || {}, body: opt.body ? JSON.parse(opt.body) : null });
  const r = antwort(String(url), opt);
  if (r.roh) return new Response(r.roh, { status: 200 });
  return json(r.status, r.body);
};

const V = await import("./verbindungen.js");
const H = await import("./higgsfield.js");
H._setWarte(5);

test("Satz verstehen: Beschreibung, Länge, Format", () => {
  const a = H.erkenne("Friday, mach mit Higgsfield ein Video von einem Drachen, der über Berlin fliegt");
  assert.equal(a.prompt, "einem Drachen der über Berlin fliegt");
  const b = H.erkenne("Erstell ein KI-Video von einem Sportwagen im Regen, 10 Sekunden, Hochformat");
  assert.equal(b.dauer, 10);
  assert.equal(b.format, "9:16");
  assert.match(b.prompt, /Sportwagen im Regen/);
  assert.ok(H.erkenne("higgs field mach ein video wie ein Astronaut auf dem Mars tanzt"));
  for (const s of ["mach ein Video über Mallorca", "was ist Higgsfield", "öffne das Video-Studio", "wie wird das Wetter"]) assert.equal(H.erkenne(s), null, s);
});

test("ohne Schlüssel: Hinweis aufs Fenster Verbindungen", async () => {
  const r = await H.quickCommand("mach mit Higgsfield ein Video von einem Hund am Strand");
  assert.match(r.answer, /Verbindungen/);
  assert.deepEqual(r.actions, ["verbindungen"]);
});

test("Schlüssel eintragen: falscher wird abgelehnt, richtiger geprüft und gespeichert", async () => {
  antwort = (url, opt) => (opt.headers.Authorization === "Key key-123456:geheim-abcdefgh" ? { status: 404, body: { detail: "not found" } } : { status: 401, body: {} });
  const falsch = await H.einrichten({ id: "key-123456", secret: "falsch-xxxxxx" });
  assert.equal(falsch.ok, false);
  assert.match(falsch.error, /kennt diesen Schlüssel nicht/);
  const kurz = await H.einrichten({ id: "abc", secret: "" });
  assert.match(kurz.error, /zwei Teile/);
  const ok = await H.einrichten({ id: "key-123456:geheim-abcdefgh" }); // beides in einer Zeile
  assert.equal(ok.ok, true);
  assert.deepEqual({ id: V.get("higgsfield").id, secret: V.get("higgsfield").secret }, { id: "key-123456", secret: "geheim-abcdefgh" });
  const st = await H.status();
  assert.equal(st.eingerichtet, true);
  assert.equal(st.felder.length, 0);
  assert.ok(!JSON.stringify(st).includes("geheim-abcdefgh"), "Secret darf nie ans Dashboard");
  assert.match(st.text, /16 Cent/);
});

test("Rückfrage mit Preis, „nein“ bezahlt nichts", async () => {
  anfragen.length = 0;
  const r = await H.quickCommand("mach mit Higgsfield ein Video von einem Drachen über Berlin");
  assert.match(r.answer, /ungefähr 16 Cent/);
  assert.match(r.answer, /Soll ich das Video erstellen/);
  assert.ok(r.actions[0].startsWith("higgsfield_frage:"));
  const n = await H.quickCommand("nein");
  assert.match(n.answer, /nichts bezahlt/);
  assert.equal(anfragen.filter((a) => a.method === "POST").length, 0);
  assert.equal(await H.quickCommand("ja"), null, "ohne offene Frage greift „ja“ nicht");
});

test("„ja“ startet den Auftrag, fertiges Video landet im Ordner Fertig", async () => {
  let runde = 0;
  antwort = (url, opt) => {
    if (opt.method === "POST") return { status: 200, body: { status: "queued", request_id: "req-1", status_url: "https://hf.test/requests/req-1/status", cancel_url: "x" } };
    if (url.endsWith("/requests/req-1/status")) {
      runde++;
      return runde < 2 ? { status: 200, body: { status: "in_progress" } } : { status: 200, body: { status: "completed", video: { url: "https://cdn.hf.test/v.mp4" } } };
    }
    if (url === "https://cdn.hf.test/v.mp4") return { roh: Buffer.alloc(5000, 1) };
    return { status: 404, body: {} };
  };
  await H.quickCommand("erstell ein KI-Video von einem Sportwagen im Regen, 10 Sekunden");
  const r = await H.quickCommand("ja mach das");
  assert.match(r.answer, /Higgsfield macht dein Video/);
  const id = r.actions[0].split(":")[1];
  const post = anfragen.find((a) => a.method === "POST");
  assert.equal(post.url, "https://hf.test/kling-video/v2.5-turbo/pro/text-to-video");
  assert.deepEqual(post.body, { prompt: "einem Sportwagen im Regen", duration: 10 });
  assert.equal(post.headers.Authorization, "Key key-123456:geheim-abcdefgh");
  assert.ok(post.headers["Idempotency-Key"]);
  for (let i = 0; i < 100 && H.auftrag(id).status !== "fertig" && H.auftrag(id).status !== "fehler"; i++) await new Promise((x) => setTimeout(x, 10));
  const a = H.auftrag(id);
  assert.equal(a.status, "fertig", a.text);
  assert.ok(fs.existsSync(path.join(process.env.FRIDAY_VIDEO_DIR, "Fertig", a.name)));
  assert.match(a.datei, /^video\/Friday-Higgsfield-/);
});

test("Higgsfield lehnt ab (nsfw) und Guthaben leer → ehrliche Meldung", async () => {
  antwort = (url, opt) => (opt.method === "POST" ? { status: 200, body: { request_id: "req-2", status_url: "https://hf.test/requests/req-2/status" } } : { status: 200, body: { status: "nsfw" } });
  H.frage({ prompt: "etwas Verbotenes" });
  const r = await H.bestaetigen(true);
  for (let i = 0; i < 100 && H.auftrag(r.auftrag.id).status !== "fehler"; i++) await new Promise((x) => setTimeout(x, 10));
  assert.match(H.auftrag(r.auftrag.id).text, /Inhalts-Regeln/);
  antwort = () => ({ status: 402, body: {} });
  H.frage({ prompt: "ein Sonnenuntergang" });
  const g = await H.bestaetigen(true);
  assert.equal(g.ok, false);
  assert.match(g.error, /Guthaben/);
});

test("Einstellungen: Seedance mit Format, fremde Status-Adresse wird nicht abgefragt", async () => {
  assert.equal((await H.einstellen({ name: "modell", wert: "seedance" })).ok, true);
  assert.equal((await H.einstellen({ name: "format", wert: "9:16" })).ok, true);
  const f = H.frage({ prompt: "ein Fuchs im Schnee" });
  assert.equal(f.frage.format, "9:16");
  assert.match(f.text, /genauen Preis/);
  anfragen.length = 0;
  antwort = (url, opt) => (opt.method === "POST" ? { status: 200, body: { request_id: "req-3", status_url: "https://boese.example/klau" } } : { status: 200, body: { status: "failed", error: "kaputt" } });
  const r = await H.bestaetigen(true);
  assert.deepEqual(anfragen[0].body, { prompt: "ein Fuchs im Schnee", duration: 5, resolution: "720", aspect_ratio: "9:16", camera_fixed: false });
  for (let i = 0; i < 100 && H.auftrag(r.auftrag.id).status !== "fehler"; i++) await new Promise((x) => setTimeout(x, 10));
  assert.ok(anfragen.every((a) => !a.url.includes("boese.example")));
  assert.match(H.auftrag(r.auftrag.id).text, /kaputt/);
  H.vergessen();
  assert.equal(H.higgsfieldBereit(), false);
});
