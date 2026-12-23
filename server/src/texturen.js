// v10.4.0 Echte Oberflächen-Fotos für Brücken und Bauwerke: CC0-Texturen von Poly Haven (polyhaven.com).
// Einmal geholt, dann aus data/texturen. Ohne Internet bleibt es bei den gezeichneten Strukturen.
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "./config.js";

const UA = { "User-Agent": "F.R.Ai.D.A.Y/10.4 (privater Assistent; Brücken-Oberflächen)" };
const ORDNER = () => path.join(DATA_DIR, "texturen");
const API = "https://api.polyhaven.com";
const TAGE = 90;
// Welche Fotos zu welchem Material passen (Reihenfolge = Vorliebe)
export const ARTEN = {
  beton: [/^concrete_wall_0\d+$/, /^concrete_panels?/, /^concrete/],
  asphalt: [/^asphalt_0\d+$/, /asphalt/, /road/],
  korn: [/^granite/, /cobblestone/, /^gravel/],
  stahl: [/^metal_plate/, /painted_metal/, /^metal/],
};
let holen = (u, o) => fetch(u, o);
export function _setzeFetch(f) { holen = f || ((u, o) => fetch(u, o)); }
let liste = null, laeuft = new Map();

async function json(url) {
  const r = await holen(url, { headers: UA, signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw new Error(`Poly Haven ${r.status}`);
  return r.json();
}
async function assetFuer(art) {
  if (!liste) liste = Object.keys(await json(`${API}/assets?t=textures`)).sort();
  for (const re of ARTEN[art]) { const id = liste.find((x) => re.test(x)); if (id) return id; }
  return null;
}
function diffuseUrl(files) {
  const key = Object.keys(files || {}).find((k) => /^diff(use)?$/i.test(k)) || Object.keys(files || {}).find((k) => /diff/i.test(k));
  const d = key && files[key];
  return d?.["1k"]?.jpg?.url || d?.["2k"]?.jpg?.url || null;
}

/** JPEG-Foto für eine Material-Art: { buf, typ, quelle } oder null. */
export async function textur(art) {
  if (!ARTEN[art]) return null;
  const datei = path.join(ORDNER(), `${art}.jpg`), info = path.join(ORDNER(), `${art}.json`);
  try {
    const st = fs.statSync(datei);
    if (Date.now() - st.mtimeMs < TAGE * 864e5) return { buf: fs.readFileSync(datei), typ: "image/jpeg", quelle: JSON.parse(fs.readFileSync(info, "utf8")).id };
  } catch { /* noch nicht da */ }
  if (laeuft.has(art)) return laeuft.get(art);
  const p = (async () => {
    try {
      const id = await assetFuer(art);
      if (!id) return null;
      const url = diffuseUrl(await json(`${API}/files/${encodeURIComponent(id)}`));
      if (!url || !/^https:\/\/dl\.polyhaven\.org\//.test(url)) return null;
      const r = await holen(url, { headers: UA, signal: AbortSignal.timeout(20000) });
      if (!r.ok) return null;
      const buf = Buffer.from(await r.arrayBuffer());
      if (buf.length < 1000 || buf.length > 8e6 || buf[0] !== 0xff || buf[1] !== 0xd8) return null; // nur echte JPEGs
      fs.mkdirSync(ORDNER(), { recursive: true });
      fs.writeFileSync(datei, buf); fs.writeFileSync(info, JSON.stringify({ id, url, zeit: Date.now() }));
      return { buf, typ: "image/jpeg", quelle: id };
    } catch { return null; } finally { laeuft.delete(art); }
  })();
  laeuft.set(art, p);
  return p;
}
