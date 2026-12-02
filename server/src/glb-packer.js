// v2.5.0: glTF (JSON + .bin + Texturen) → eine einzige GLB-Datei.
// Poly Haven liefert Modelle als .gltf mit losen Dateien; Fridays Modell-Bibliothek speichert aber
// genau eine .glb je Modell (lädt schneller, auch auf dem iPhone). Ohne fremde Bibliothek.

const pad4 = (n) => (4 - (n % 4)) % 4;
const MIME = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };

/** Nur einfache, relative Dateinamen erlauben (kein "..", keine Adresse, kein data:). */
export function sichereUri(uri) {
  const u = decodeURIComponent(String(uri || ""));
  if (!u || /^[a-z]+:/i.test(u) || u.startsWith("/") || u.split(/[\\/]/).includes("..")) return null;
  return /^[\w./ -]{1,200}$/.test(u) ? u : null;
}

/**
 * @param {object} gltf    geparstes .gltf-JSON
 * @param {(uri:string)=>Promise<Buffer>} hole  lädt eine Nachbardatei (z. B. "medical_tape.bin")
 * @returns {Promise<Buffer>} fertige GLB-Datei
 */
export async function gltfZuGlb(gltf, hole) {
  const j = JSON.parse(JSON.stringify(gltf || {}));
  if (!j.asset || String(j.asset.version || "").split(".")[0] !== "2") throw new Error("Kein glTF 2.0");
  const teile = [];
  let laenge = 0;
  const anhaengen = (buf) => {
    const start = laenge;
    teile.push(buf);
    laenge += buf.length;
    const p = pad4(laenge);
    if (p) { teile.push(Buffer.alloc(p)); laenge += p; }
    return start;
  };
  // 1) Alle Buffer hintereinander in einen einzigen Buffer 0
  const versatz = [];
  for (const b of j.buffers || []) {
    const uri = sichereUri(b.uri);
    if (!uri) throw new Error("Unerlaubte Buffer-Adresse");
    const daten = await hole(uri);
    if (!Buffer.isBuffer(daten) || daten.length < (b.byteLength || 0)) throw new Error(`Buffer ${uri} unvollständig`);
    versatz.push(anhaengen(daten.subarray(0, b.byteLength || daten.length)));
  }
  for (const v of j.bufferViews || []) {
    v.byteOffset = (v.byteOffset || 0) + (versatz[v.buffer || 0] || 0);
    v.buffer = 0;
  }
  // 2) Texturen als bufferViews einbetten
  j.bufferViews = j.bufferViews || [];
  for (const img of j.images || []) {
    if (img.bufferView != null || !img.uri) continue;
    const uri = sichereUri(img.uri);
    if (!uri) throw new Error("Unerlaubte Bild-Adresse");
    const daten = await hole(uri);
    const start = anhaengen(daten);
    j.bufferViews.push({ buffer: 0, byteOffset: start, byteLength: daten.length });
    img.bufferView = j.bufferViews.length - 1;
    img.mimeType = img.mimeType || MIME[uri.split(".").pop().toLowerCase()] || "image/jpeg";
    delete img.uri;
  }
  const bin = Buffer.concat(teile);
  j.buffers = [{ byteLength: bin.length }];
  // 3) GLB zusammensetzen: Kopf (12) + JSON-Block + BIN-Block, je auf 4 Byte aufgefüllt
  let json = Buffer.from(JSON.stringify(j), "utf8");
  json = Buffer.concat([json, Buffer.alloc(pad4(json.length), 0x20)]);
  const kopf = Buffer.alloc(12), jk = Buffer.alloc(8), bk = Buffer.alloc(8);
  const gesamt = 12 + 8 + json.length + 8 + bin.length;
  kopf.write("glTF", 0, "ascii"); kopf.writeUInt32LE(2, 4); kopf.writeUInt32LE(gesamt, 8);
  jk.writeUInt32LE(json.length, 0); jk.write("JSON", 4, "ascii");
  bk.writeUInt32LE(bin.length, 0); bk.write("BIN\0", 4, "ascii");
  return Buffer.concat([kopf, jk, json, bk, bin]);
}
