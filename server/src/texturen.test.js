import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
process.env.FRIDAY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "friday-tex-"));
const T = await import("./texturen.js");

test("Texturen: sucht passendes Poly-Haven-Foto, speichert es, holt es danach aus dem Ordner", async () => {
  const jpg = Buffer.concat([Buffer.from([0xff, 0xd8]), Buffer.alloc(2000, 7)]);
  const urls = [];
  T._setzeFetch(async (u, o) => {
    urls.push(u); assert.match(o.headers["User-Agent"], /F\.R\.Ai\.D\.A\.Y/);
    if (u.endsWith("/assets?t=textures")) return { ok: true, json: async () => ({ brick_wall: {}, concrete_wall_004: {}, asphalt_02: {} }) };
    if (u.includes("/files/concrete_wall_004")) return { ok: true, json: async () => ({ Diffuse: { "1k": { jpg: { url: "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/concrete_wall_004/concrete_wall_004_diff_1k.jpg" } } } }) };
    if (u.startsWith("https://dl.polyhaven.org/")) return { ok: true, arrayBuffer: async () => jpg };
    return { ok: false, status: 404 };
  });
  const a = await T.textur("beton");
  assert.equal(a.quelle, "concrete_wall_004"); assert.equal(a.buf.length, jpg.length);
  const n = urls.length;
  const b = await T.textur("beton");
  assert.equal(b.quelle, "concrete_wall_004"); assert.equal(urls.length, n); // aus dem Ordner
  assert.equal(await T.textur("quatsch"), null);
  T._setzeFetch(async () => { throw new Error("offline"); });
  assert.equal(await T.textur("stahl"), null);
  T._setzeFetch(null);
});
