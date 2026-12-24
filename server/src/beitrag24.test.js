// v11.4.1 Fehlerkorrekturen aus Beitrag #24 (verbessert übernommen).
import { test } from "node:test";
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import fs from "node:fs";

process.env.FRIDAY_DATA_DIR ||= fs.mkdtempSync(path.join(os.tmpdir(), "b24-"));
const K = await import("./auftragskern.js");
const H = await import("./agenten-hilfen.js");
const M = await import("./missionen.js");
const F = await import("./globus-fokus.js");

// ---------- Fix 1: Auftragskern erkennt MCP-Fehler
test("ergebnisStatus: MCP-Fehler mit content-Array ist fehler", () => {
  const r = { isError: true, content: [{ type: "text", text: "Kalender nicht erreichbar" }] };
  assert.equal(K.ergebnisStatus(r), "fehler");
  assert.equal(K.fehlerText(r), "Kalender nicht erreichbar");
});
test("ergebnisStatus: error-Feld neben content zählt als fehler", () => {
  assert.equal(K.ergebnisStatus({ error: "kaputt", content: [{ type: "text", text: "x" }] }), "fehler");
});
test("ergebnisStatus: normales content-Array bleibt ok, Freigabe bleibt wartet", () => {
  assert.equal(K.ergebnisStatus({ content: [{ type: "text", text: "ok" }] }), "ok");
  assert.equal(K.ergebnisStatus({ wartet_auf_freigabe: true }), "wartet");
  assert.equal(K.ergebnisStatus(null), "ok");
  assert.equal(K.ergebnisStatus("text"), "ok");
});
test("Protokoll: MCP-Fehler macht den Auftrag nicht erledigt", () => {
  const p = K.neuesProtokoll(null);
  p.eintragen("mcp_kalender", { isError: true, content: [{ type: "text", text: "nein" }] });
  assert.equal(p.status(), "fehler");
});

// ---------- Fix 7: Zeitlimit räumt Timer auf
test("mitZeitlimit: Erfolg, Fehler, Zeitlimit", async () => {
  assert.equal(await H.mitZeitlimit(async () => 42, 1000), 42);
  await assert.rejects(H.mitZeitlimit(async () => { throw new Error("weg"); }, 1000), /weg/);
  await assert.rejects(H.mitZeitlimit(() => new Promise(() => {}), 20, "Zeitlimit!"), /Zeitlimit!/);
});
test("mitZeitlimit: kein offener Timer nach Erfolg (Prozess hängt nicht)", async () => {
  const vorher = process.getActiveResourcesInfo().filter((x) => x === "Timeout").length;
  await H.mitZeitlimit(async () => 1, 60_000);
  const nachher = process.getActiveResourcesInfo().filter((x) => x === "Timeout").length;
  assert.ok(nachher <= vorher);
});

// ---------- Fix 6: Team-Lagebericht nur mit bestandener Prüfung
test("teamBerichtGut", () => {
  assert.equal(H.teamBerichtGut({ ok: true, pruefung: { status: "bestanden" } }), true);
  assert.equal(H.teamBerichtGut({ ok: true, pruefung: { status: "fehler" } }), false);
  assert.equal(H.teamBerichtGut({ ok: false, pruefung: { status: "bestanden" } }), false);
  assert.equal(H.teamBerichtGut({ ok: true }), true); // Leitung nicht geladen → wie Logbuch nicht durchgefallen
});

// ---------- Fix 5 (verbessert): KI-Schritt nur fertig, wenn wirklich erledigt
test("kiSchrittGescheitert", () => {
  assert.equal(M.kiSchrittGescheitert({ erledigt: { status: "fehler", schritte: [{ werkzeug: "x", status: "fehler" }] } }), true);
  assert.equal(M.kiSchrittGescheitert({ erledigt: { status: "nicht_erledigt", schritte: [] } }), true);
  assert.equal(M.kiSchrittGescheitert({ erledigt: { status: "ok", schritte: [{ status: "ok" }] } }), false);
  assert.equal(M.kiSchrittGescheitert({ erledigt: { status: "antwort", schritte: [] } }), false); // nur schreiben/zusammenfassen
  assert.equal(M.kiSchrittGescheitert({ answer: "Zusammenfassung …" }), false); // ohne Auftrags-Kern
});

// ---------- Fix 8 (verbessert): Pause/Stopp während eines Schritts bleibt erhalten
test("statusNachSchritt", () => {
  assert.equal(M.statusNachSchritt({ vorher: "laeuft" }), "wartet");
  assert.equal(M.statusNachSchritt({ vorher: "laeuft", vonHand: true }), "pausiert");
  assert.equal(M.statusNachSchritt({ vorher: "pausiert" }), "pausiert");
  assert.equal(M.statusNachSchritt({ vorher: "gestoppt", vonHand: true }), "gestoppt");
});

// ---------- Fix 2: Akten-Folgefrage wartet aufs ladende Dossier
const { ortAusZustand } = F._intern;
test("ortAusZustand: wartet auf Dossier", async () => {
  const st = { jobId: "j1", ort: null };
  const o = await ortAusZustand(st, { jobLaden: () => ({ promise: Promise.resolve({ id: "d1", name: "Flughafen BER", ort: { lat: 52.36, lon: 13.5 } }) }) });
  assert.equal(o.name, "Flughafen BER");
  assert.equal(st.ort.dossierId, "d1");
});
test("ortAusZustand: Fehler, fehlender Job, Zeitlimit → null", async () => {
  assert.equal(await ortAusZustand({ jobId: "x" }, { jobLaden: () => ({ promise: Promise.reject(new Error("weg")) }) }), null);
  assert.equal(await ortAusZustand({ jobId: "x" }, { jobLaden: () => null }), null);
  assert.equal(await ortAusZustand({ jobId: "x" }, { timeoutMs: 20, jobLaden: () => ({ promise: new Promise(() => {}) }) }), null);
  assert.equal(await ortAusZustand(null), null);
});

// ---------- Missionen echt durchspielen (Stopp/Pause mitten im Schritt, nur angekündigt)
let askVerhalten = async () => ({ answer: "ok" });
M.missionenStart((...a) => askVerhalten(...a));
async function mission() {
  const r = await M.neu({ titel: "Test", ziel: "Test", schritte: ["Schritt A", "Schritt B"], starten: false, planen: false });
  return (r.mission || r).id;
}
const status = (id) => M.liste().find?.((m) => m.id === id)?.status ?? (M.liste().missionen || []).find((m) => m.id === id)?.status;

test("Stopp mitten im Schritt bleibt gestoppt", async () => {
  const id = await mission();
  askVerhalten = async () => { await M.steuern(id, "stopp"); return { answer: "Erledigt." }; };
  await M.steuern(id, "schritt");
  assert.equal(status(id), "gestoppt");
});
test("Pause mitten im Schritt bleibt pausiert (auch ohne Knopf)", async () => {
  const id = await mission();
  askVerhalten = async () => { await M.steuern(id, "pause"); return { answer: "Erledigt." }; };
  await M.steuern(id, "schritt");
  assert.equal(status(id), "pausiert");
});
test("Nur angekündigter Schritt zählt nicht als fertig", async () => {
  const id = await mission();
  askVerhalten = async () => ({ answer: "Ich habe das noch nicht erledigt, Boss.", erledigt: { status: "nicht_erledigt", schritte: [] } });
  const r = await M.steuern(id, "schritt");
  const s = r.mission.schritte[0];
  assert.notEqual(s.status, "fertig");
  assert.match(s.letzterFehler, /angekündigt/);
});
test("Reine Text-Antwort ohne Werkzeug zählt als fertig", async () => {
  const id = await mission();
  askVerhalten = async () => ({ answer: "Hier die Zusammenfassung.", erledigt: { status: "antwort", schritte: [] } });
  const r = await M.steuern(id, "schritt");
  assert.equal(r.mission.schritte[0].status, "fertig");
});
