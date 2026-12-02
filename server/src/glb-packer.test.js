import test from "node:test";
import assert from "node:assert/strict";
import { gltfZuGlb, sichereUri } from "./glb-packer.js";

test("glTF mit .bin und Textur wird zu einer gültigen GLB", async () => {
  const gltf = { asset: { version: "2.0" }, buffers: [{ uri: "a.bin", byteLength: 6 }], bufferViews: [{ buffer: 0, byteOffset: 2, byteLength: 4 }], images: [{ uri: "textures/t.jpg" }] };
  const dateien = { "a.bin": Buffer.from([1, 2, 3, 4, 5, 6]), "textures/t.jpg": Buffer.from([9, 9, 9]) };
  const glb = await gltfZuGlb(gltf, async (u) => dateien[u]);
  assert.equal(glb.subarray(0, 4).toString(), "glTF");
  assert.equal(glb.readUInt32LE(8), glb.length);
  const jl = glb.readUInt32LE(12);
  const j = JSON.parse(glb.subarray(20, 20 + jl).toString());
  assert.equal(j.buffers.length, 1);
  assert.equal(j.images[0].uri, undefined);
  assert.equal(j.images[0].mimeType, "image/jpeg");
  const bin = glb.subarray(20 + jl + 8);
  const bv = j.bufferViews[j.images[0].bufferView];
  assert.deepEqual([...bin.subarray(bv.byteOffset, bv.byteOffset + bv.byteLength)], [9, 9, 9]);
  assert.deepEqual([...bin.subarray(2, 6)], [3, 4, 5, 6]);
  assert.equal(glb.length % 4, 0);
});

test("Gefährliche Adressen werden abgelehnt", () => {
  for (const u of ["../x.bin", "/etc/passwd", "https://boese.de/a.bin", "data:abc", "a/../../b"]) assert.equal(sichereUri(u), null, u);
  assert.equal(sichereUri("textures/old_gas_mask_diff_1k.jpg"), "textures/old_gas_mask_diff_1k.jpg");
});
