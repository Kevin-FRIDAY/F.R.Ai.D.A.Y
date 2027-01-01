import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pruefeOrdner } from "./testlabor.js";

function mini() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "tl-"));
  for (const f of ["server/src", "dashboard", "mac-agent"]) fs.mkdirSync(path.join(d, f), { recursive: true });
  fs.writeFileSync(path.join(d, "VERSION"), "1.0.0\n");
  fs.writeFileSync(path.join(d, "update.sh"), "#!/bin/sh\n");
  fs.writeFileSync(path.join(d, "server/package.json"), "{\"type\":\"module\"}");
  fs.writeFileSync(path.join(d, "dashboard/index.html"), "<html></html>");
  fs.writeFileSync(path.join(d, "mac-agent/agent.js"), "export const a = 1;\n");
  fs.writeFileSync(path.join(d, "server/src/index.js"), `export const x = ${Date.now()};\n`);
  return d;
}

test("Merker: zweiter Lauf besteht, Syntaxfehler wird trotzdem gefunden", () => {
  const d = mini();
  assert.equal(pruefeOrdner(d).ok, true);
  assert.equal(pruefeOrdner(d).ok, true);
  fs.writeFileSync(path.join(d, "server/src/index.js"), "syntax error(\n");
  const r = pruefeOrdner(d);
  assert.equal(r.ok, false);
  assert.match(r.fehler[0], /index\.js/);
  fs.rmSync(d, { recursive: true, force: true });
});
