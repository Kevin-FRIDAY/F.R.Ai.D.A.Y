import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { EventEmitter } from "node:events";

const temp = fs.mkdtempSync(path.join(os.tmpdir(), "friday-macohr-"));
process.env.FRIDAY_DATA_DIR = temp;
process.env.FRIDAY_MAC_OHR_TEST = "1";
process.env.FRIDAY_MAC_OHR_WARTE = "0";
const o = await import("./mac-ohr.js");
const TON = new Float32Array(16000);
const hoer = (t) => o.verstanden(t, TON);
const { setUiSettings } = await import("./einstellungen.js");

// Probe-Teile: kein ffmpeg, kein Whisper, kein Claude, kein `say`
let gesagt, gefragt, gezeigt, stimmeVon, text, jetzt;
function sprecher() { const p = new EventEmitter(); p.kill = () => p.emit("exit", null); setImmediate(() => p.emit("exit", 0)); return p; }
let aufnahme;
function neu() {
  o._reset();
  gesagt = []; gefragt = []; gezeigt = []; stimmeVon = { art: "bekannt", rolle: "besitzer", besitzerDa: true, probe: "p1" }; text = ""; jetzt = 1_000_000;
  aufnahme = null;
  o._setzeTeile({
    aufnahme: async () => { const p = new EventEmitter(); p.stdout = new EventEmitter(); p.stderr = new EventEmitter(); p.kill = () => {}; p.exitCode = null; p.signalCode = null; aufnahme = p; return p; },
    bereit: async () => true,
    transkribiere: async () => ({ text }),
    ask: async (a) => { gefragt.push(a); return { answer: `Antwort auf ${a.text} [witzig] 😀`, actions: a.text.includes("zeig") ? ["globus"] : [] }; },
    probe: async () => stimmeVon,
    weitergeben: async (a) => { if (a.res.actions.length) gezeigt.push(a); return { zugestellt: a.res.actions.length ? ["mac"] : [] }; },
    hatMac: async () => false,
    sagen: (t) => { gesagt.push(t); return sprecher(); },
    jetzt: () => jetzt,
  });
}

test("Weckwort: nur mit „Friday“ (Black Friday zählt nicht)", () => {
  assert.ok(o.weckwort("Friday, wie spät ist es?"));
  assert.ok(o.weckwort("Hey Freitag wie wird das Wetter", 4));
  assert.equal(o.weckwort("Black Friday Angebote"), null);
  assert.equal(o.weckwort("Wie wird das Wetter?"), null);
  assert.equal(o.weckwort("Frida wie spät", 1), null);
});

test("Satz mit „Friday“ → Befehl, Antwort wird vorgelesen (ohne Regie-Zeichen/Emoji)", async () => {
  neu();
  const r = await hoer("Friday, wie wird das Wetter?");
  assert.ok(r.ok);
  assert.equal(gefragt[0].text, "wie wird das Wetter");
  assert.equal(gefragt[0].channel, "siri");
  assert.equal(gefragt[0].sprecher, "p1");
  assert.deepEqual(gesagt, ["Antwort auf wie wird das Wetter"]);
});

test("ohne „Friday“ redet sie nie", async () => {
  neu();
  const r = await hoer("Carla, gibst du mir mal das Salz?");
  assert.equal(r.ignoriert, "ohne Friday");
  assert.equal(gefragt.length, 0);
  assert.equal(gesagt.length, 0);
});

test("nur „Friday“ → „Ja, Boss?“, nächster Satz ist der Befehl", async () => {
  neu();
  await hoer("Friday.");
  assert.equal(gesagt.length, 1);
  jetzt += 3000;
  await hoer("Wie spät ist es?");
  assert.equal(gefragt[0].text, "Wie spät ist es");
});

test("Nachsatz ohne „Friday“: nur Kevins Stimme, höchstens zwei", async () => {
  neu();
  await hoer("Friday, zeig mir die ISS");
  jetzt += 2000;
  stimmeVon = { art: "unbekannt", besitzerDa: true, probe: "p2" };
  assert.equal((await hoer("Wie viele Leute sind an Bord?")).ignoriert, "fremde Stimme");
  // fremde Stimme beendet das Nachhören
  stimmeVon = { art: "bekannt", rolle: "besitzer", besitzerDa: true, probe: "p3" };
  assert.equal((await hoer("Und wie schnell ist sie?")).ignoriert, "ohne Friday");

  await hoer("Friday, zeig mir die ISS");
  jetzt += 2000; assert.ok((await hoer("Wie viele Leute sind an Bord?")).ok);
  jetzt += 2000; assert.ok((await hoer("Und wie schnell fliegt sie?")).ok);
  jetzt += 2000; assert.equal((await hoer("Und wie hoch fliegt sie?")).ignoriert, "zu viele Nachsätze");
});

test("Nachhören endet nach der eingestellten Zeit; Krümel zählen nie", async () => {
  neu();
  await hoer("Friday, wie spät ist es");
  jetzt += 1000;
  assert.equal((await hoer("Ähm")).ignoriert, "ohne Friday");
  jetzt += 12000;
  assert.equal((await hoer("Und morgen?")).ignoriert, "ohne Friday");
});

test("„Danke“ beendet das Nachhören", async () => {
  neu();
  await hoer("Friday, wie spät ist es");
  jetzt += 1000;
  assert.ok((await hoer("Danke!")).ende);
  jetzt += 1000;
  assert.equal((await hoer("Wie wird das Wetter morgen?")).ignoriert, "ohne Friday");
});

test("Sichtbares geht an Friday am Mac", async () => {
  neu();
  await hoer("Friday, zeig mir Japan");
  assert.equal(gezeigt.length, 1);
  assert.equal(gezeigt[0].ziel, "mac");
  assert.equal(gezeigt[0].quelle, "mac-ohr");
});

test("Befehl kam gerade schon übers Dashboard → nicht doppelt", async () => {
  neu();
  o.webBefehl("wie wird das Wetter");
  const r = await hoer("Friday, wie wird das Wetter?");
  assert.equal(r.ignoriert, "doppelt");
  assert.equal(gefragt.length, 0);
});

test("Dashboard am Mac hört selbst → Mac-Ohr aus; Puls veraltet → wieder an", async () => {
  neu();
  await o.takt();
  assert.ok(aufnahme, "Aufnahme läuft");
  assert.ok(o.status().laeuft);
  o.puls({ hoert: true });
  await o.takt();
  assert.equal(o.status().laeuft, false);
  assert.equal(o.status().pausiert, "Friday im Browser hört selbst");
  jetzt += 16000;
  await o.takt();
  assert.ok(o.status().laeuft);
  o.puls({ hoert: false, stumm: true }); // Zuhören im Browser ausgeschaltet → auch Mac still
  await o.takt();
  assert.equal(o.status().laeuft, false);
});

test("Schalter friday_mac_ohr = 0 → aus", async () => {
  neu();
  setUiSettings({ set: { friday_mac_ohr: "0" } });
  await o.takt();
  assert.equal(o.status().laeuft, false);
  assert.equal(o.status().an, false);
  setUiSettings({ set: { friday_mac_ohr: "1" } });
});

test("Ton → Satz → Whisper → Befehl (ganzer Weg)", async () => {
  neu();
  await o.takt();
  text = "Friday, wie spät ist es?";
  // 1 s Stille, 1 s „Stimme“ (Sinus), 2 s Stille – als s16le wie von ffmpeg
  const teil = (sek, amp) => { const n = Math.round(sek * 16000); const b = Buffer.alloc(n * 2); for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(i / 8) * amp * 32767), i * 2); return b; };
  for (const [s, a] of [[1, 0.001], [1, 0.3], [2, 0.001]]) {
    const b = teil(s, a);
    for (let i = 0; i < b.length; i += 2730) { aufnahme.stdout.emit("data", b.subarray(i, i + 2730)); jetzt += 85; }
  }
  for (let i = 0; i < 20 && !gesagt.length; i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(gefragt[0]?.text, "wie spät ist es");
  assert.equal(gesagt.length, 1);
});

test("nur exakte Nullen = Mikrofon-Erlaubnis fehlt", async () => {
  neu();
  await o.takt();
  const b = Buffer.alloc(2730);
  for (let i = 0; i < 140; i++) { aufnahme.stdout.emit("data", b); jetzt += 85; }
  assert.match(o.status().fehler, /Erlaubnis/);
});

test("Text fürs Vorlesen", () => {
  assert.equal(o.fuerStimme("**Hallo** [lacht] Boss 🚀 [Link](https://x.de)"), "Hallo Boss Link");
});
