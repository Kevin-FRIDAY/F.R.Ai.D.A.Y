// v17.3.0: Echte KI-3D-Autos (Tripo) – nur nach Ja, einmal bezahlen, danach gespeichert.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "friday-autoki-"));
process.env.FRIDAY_DATA_DIR = tmp;
delete process.env.TRIPO_API_KEY;
const ki = await import("./autoki.js");
const V = await import("./verbindungen.js");

const glb = Buffer.concat([Buffer.from("glTF"), Buffer.alloc(5000, 1)]);

test("v17.3.0: ohne Schlüssel wird nichts bestellt, Prompt enthält den echten Namen", async () => {
  ki._reset();
  const r = await ki.bestellen("bmw-x5", { name: "BMW X5" }, { holeJson: async () => { throw new Error("darf nicht rufen"); } });
  assert.equal(r.ok, false);
  assert.equal(r.grund, "kein-schluessel");
  assert.match(ki.prompt("BMW X5 <script>"), /^Highly realistic BMW X5 script/);
  assert.equal(ki.kiStatus("../etc").ok, false);
  assert.equal(ki.kiStatus("bmw-x5").da, false);
});

test("v17.3.0: Bestellung läuft durch, Modell wird gespeichert und nicht nochmal bezahlt", async () => {
  ki._reset(); ki._setWarte(5);
  V.set("tripo", { key: "tsk_testschluessel1234567890" });
  const rufe = [];
  const holeJson = async (url, o = {}) => {
    rufe.push([o.method || "GET", url]);
    if (o.method === "POST") { assert.equal(o.headers.Authorization, "Bearer tsk_testschluessel1234567890"); assert.equal(o.body.model, "v3.5-20261108"); return { ok: true, status: 200, data: { code: 0, data: { task_id: "t1" } } }; }
    return rufe.length < 3 ? { ok: true, data: { code: 0, data: { status: "running", progress: 40 } } } : { ok: true, data: { code: 0, data: { status: "success", output: { model_url: "https://cdn.tripo3d.com/x.glb" } } } };
  };
  const laden = async (url) => { assert.equal(url, "https://cdn.tripo3d.com/x.glb"); return { ok: true, arrayBuffer: async () => glb }; };
  const r = await ki.bestellen("bmw-x5", { name: "BMW X5" }, { holeJson, laden });
  assert.equal(r.ok, true);
  for (let i = 0; i < 100 && ki.kiStatus("bmw-x5").auftrag?.status !== "fertig"; i++) await new Promise((x) => setTimeout(x, 10));
  const st = ki.kiStatus("bmw-x5");
  assert.equal(st.auftrag.status, "fertig");
  assert.equal(st.da, true);
  assert.ok(ki.modellDatei("bmw-x5"));
  const nochmal = await ki.bestellen("bmw-x5", { name: "BMW X5" }, { holeJson: async () => { throw new Error("darf nicht nochmal bestellen"); } });
  assert.equal(nochmal.da, true);
  assert.equal(rufe.filter((x) => x[0] === "POST").length, 1);
});

test("v17.3.0: kaputte Datei und fehlendes Guthaben werden ehrlich gemeldet", async () => {
  ki._reset(); ki._setWarte(5);
  const holeJson = async (url, o = {}) => (o.method === "POST" ? { ok: true, data: { code: 0, data: { task_id: "t2" } } } : { ok: true, data: { code: 0, data: { status: "success", output: { model_url: "https://cdn.tripo3d.com/y.glb" } } } });
  await ki.bestellen("audi-q7", { name: "Audi Q7" }, { holeJson, laden: async () => ({ ok: true, arrayBuffer: async () => Buffer.alloc(5000) }) });
  for (let i = 0; i < 100 && !ki.kiStatus("audi-q7").auftrag?.ende; i++) await new Promise((x) => setTimeout(x, 10));
  assert.equal(ki.kiStatus("audi-q7").auftrag.status, "fehler");
  assert.equal(ki.kiStatus("audi-q7").da, false);
  const arm = await ki.bestellen("audi-q8", { name: "Audi Q8" }, { holeJson: async () => ({ ok: false, status: 402, data: { message: "insufficient balance" } }) });
  assert.match(arm.error, /Guthaben/);
});
