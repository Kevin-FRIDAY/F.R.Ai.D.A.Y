// Prüft, ob jeder benannte Import zwischen Friday-Modulen auch wirklich exportiert wird.
// Hintergrund: v1.198.3 startete nicht, weil tools.js noch getDepot aus markt.js holte,
// das dort entfernt worden war. `node --check` findet so etwas nicht, Node erst beim Start.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SRC = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(SRC, "..", "..");
const ORDNER = [path.join(REPO, "server", "src"), path.join(REPO, "dashboard"), path.join(REPO, "mac-agent")];

function jsDateien(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { recursive: true })
    .filter((f) => /\.m?js$/.test(f) && !String(f).includes("node_modules"))
    .map((f) => path.join(dir, f));
}

const cache = new Map();
function exporte(datei) {
  if (cache.has(datei)) return cache.get(datei);
  const s = fs.readFileSync(datei, "utf8");
  const set = new Set();
  for (const m of s.matchAll(/export\s+(?:async\s+)?(?:function\*?|const|let|var|class)\s+([\w$]+)/g)) set.add(m[1]);
  for (const m of s.matchAll(/export\s+(?:const|let|var)\s*\{([^}]*)\}/g)) for (const t of m[1].split(",")) { const n = t.split(":").pop().trim(); if (n) set.add(n); }
  for (const m of s.matchAll(/export\s*\{([^}]*)\}/g)) for (const t of m[1].split(",")) { const n = t.trim().split(/\s+as\s+/).pop().trim(); if (n) set.add(n); }
  if (/export\s+default/.test(s)) set.add("default");
  if (/export\s*\*\s*from/.test(s)) set.add("*");
  cache.set(datei, set);
  return set;
}

test("alle benannten Importe zwischen Friday-Modulen existieren", () => {
  const fehler = [];
  for (const datei of ORDNER.flatMap(jsDateien)) {
    const s = fs.readFileSync(datei, "utf8");
    for (const m of s.matchAll(/import\s+([^;]*?)\s+from\s+["'](\.{1,2}\/[^"']+)["']/g)) {
      const ziel = path.resolve(path.dirname(datei), m[2]);
      const rel = path.relative(REPO, datei);
      if (!fs.existsSync(ziel)) { fehler.push(`${rel}: Datei ${m[2]} fehlt`); continue; }
      if (!/\.m?js$/.test(ziel)) continue;
      const e = exporte(ziel);
      if (e.has("*")) continue;
      const benannt = m[1].match(/\{([^}]*)\}/);
      if (benannt) for (const t of benannt[1].split(",")) {
        const n = t.trim().split(/\s+as\s+/)[0].trim();
        if (n && !e.has(n)) fehler.push(`${rel}: "${n}" fehlt in ${m[2]}`);
      }
      const standard = m[1].replace(/\{[^}]*\}/, "").replace(/\*\s+as\s+[\w$]+/, "").replace(/,/g, "").trim();
      if (standard && !e.has("default")) fehler.push(`${rel}: ${m[2]} hat keinen Standard-Export`);
    }
  }
  assert.deepEqual(fehler, [], "Fehlende Importe:\n" + fehler.join("\n"));
});
