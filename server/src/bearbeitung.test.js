// Tests für den Bearbeitungsmodus (v9.1.0). Ohne Internet und ohne echtes Claude/GitHub:
// ein lokales „GitHub“ (nacktes git-Repo), ein Schein-Claude (ändert eine Datei, gibt stream-json aus)
// und ein Schein-gh (pr create/merge/close).
import { test } from "node:test";
import assert from "node:assert/strict";
import os from "node:os";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const T = fs.mkdtempSync(path.join(os.tmpdir(), "friday-bm-"));
const sh = (args, cwd) => execFileSync("git", args, { cwd, stdio: "pipe" }).toString().trim();
const ORIGIN = path.join(T, "origin.git");
const START = path.join(T, "start");
sh(["init", "--quiet", "--bare", "-b", "main", ORIGIN], T);
fs.mkdirSync(path.join(START, "dashboard"), { recursive: true });
fs.writeFileSync(path.join(START, "VERSION"), "8.6.0\n");
fs.writeFileSync(path.join(START, "dashboard", "sw.js"), 'const CACHE = "friday-v343";\n');
fs.writeFileSync(path.join(START, "dashboard", "werkstatt.js"), 'const HAMMER = { griff: "metall" };\n');
sh(["init", "--quiet", "-b", "main"], START);
sh(["-c", "user.name=t", "-c", "user.email=t@t", "add", "-A"], START);
sh(["-c", "user.name=t", "-c", "user.email=t@t", "commit", "--quiet", "-m", "start"], START);
sh(["remote", "add", "origin", ORIGIN], START);
sh(["push", "--quiet", "origin", "main"], START);
const REPO = path.join(T, "Friday-Repo");
sh(["clone", "--quiet", ORIGIN, REPO], T);
sh(["config", "user.name", "Test"], REPO); sh(["config", "user.email", "test@example.com"], REPO);

// Schein-Claude: schreibt den Wunsch als Holzgriff in werkstatt.js (oder macht absichtlich Kaputtes)
const CLAUDE = path.join(T, "claude");
fs.writeFileSync(CLAUDE, `#!/usr/bin/env node
const fs = require("fs");
const prompt = process.argv[process.argv.indexOf("-p") + 1] || "";
const out = (o) => process.stdout.write(JSON.stringify(o) + "\\n");
out({ type: "system", subtype: "init", session_id: "sitz-1" });
out({ type: "assistant", message: { content: [{ type: "tool_use", name: "Read", input: { file_path: process.cwd() + "/dashboard/werkstatt.js" } }] } });
if (/kaputt/.test(prompt)) fs.writeFileSync("dashboard/werkstatt.js", "const = ;\\n");
else if (!/nichts/.test(prompt)) fs.writeFileSync("dashboard/werkstatt.js", 'const HAMMER = { griff: "holz" };\\n');
out({ type: "assistant", message: { content: [{ type: "tool_use", name: "Edit", input: { file_path: "dashboard/werkstatt.js" } }] } });
out({ type: "result", subtype: "success", is_error: false, result: "Der Hammer hat jetzt einen Holzgriff.", session_id: "sitz-1" });
`);
fs.chmodSync(CLAUDE, 0o755);
// Schein-gh: pr create → URL, pr merge → Zweig in main mergen, pr close → nichts
const GH = path.join(T, "gh");
fs.writeFileSync(GH, `#!/bin/bash
echo "$@" >> "${T}/gh.log"
if [ "$1 $2" = "pr create" ]; then echo "https://github.com/Kevin-FRIDAY/F.R.Ai.D.A.Y/pull/301"; exit 0; fi
if [ "$1 $2" = "pr merge" ]; then
  Z="$(grep -o 'bearbeitung/[^ ]*' "${T}/gh.log" | tail -1)"
  D="$(mktemp -d)"; git clone --quiet "${ORIGIN}" "$D/c" && cd "$D/c" && git -c user.name=t -c user.email=t@t merge --quiet --squash "origin/$Z" >/dev/null && git -c user.name=t -c user.email=t@t commit --quiet -m squash && git push --quiet origin main; exit $?
fi
exit 0
`);
fs.chmodSync(GH, 0o755);

process.env.FRIDAY_DATA_DIR = path.join(T, "data");
process.env.FRIDAY_BEARBEITUNG_REPO = REPO;
process.env.FRIDAY_BEARBEITUNG_WERK = path.join(T, "werk");
process.env.FRIDAY_CLAUDE_BIN = CLAUDE;
process.env.FRIDAY_GH_BIN = GH;
process.env.FRIDAY_BEARBEITUNG_KEIN_UPDATE = "1";
const bm = await import("./bearbeitung.js");

async function warte(bis, ms = 20000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { const s = bm.status().sitzung; if (bis(s)) return s; await new Promise((r) => setTimeout(r, 50)); }
  throw new Error("Zeitüberschreitung: " + JSON.stringify(bm.status().sitzung?.auftrag));
}

test("Version: nur letzte Zahl", () => {
  assert.equal(bm.naechstePatch("8.6.0"), "8.6.1");
  assert.equal(bm.naechstePatch("2.10.3"), "2.10.4");
});

test("Bereitschaft erkennt Claude, Repo und gh", async () => {
  const b = await bm.bereitschaft();
  assert.equal(b.bereit, true, JSON.stringify(b));
});

test("Ganzer Ablauf: Wunsch → Claude → PR → Übernehmen", async () => {
  bm.einstellen({ direktLive: false });
  const s0 = bm.starte({ id: "bau-0", name: "3D-Werkstatt", modus: "Bau", oeffner: "fn:FridayWerkstattZentrale.zeige" });
  assert.ok(s0.ok);
  assert.ok(bm.nachrichtSenden("").error);
  assert.ok(bm.nachrichtSenden("Der Hammer soll einen Holzgriff haben").ok);
  assert.ok(bm.nachrichtSenden("noch was").error, "zweiter Wunsch während der Arbeit wird abgelehnt");
  const s = await warte((x) => x.auftrag?.status !== "laeuft");
  assert.equal(s.auftrag.status, "fertig", JSON.stringify(s.auftrag));
  assert.equal(s.pr.nummer, 301);
  assert.equal(s.claudeSession, "sitz-1");
  assert.ok(s.nachrichten.some((n) => n.rolle === "claude" && /Holzgriff/.test(n.text)));
  assert.deepEqual(s.auftrag.dateien, ["dashboard/werkstatt.js"]);
  // Zweig liegt auf „GitHub“ mit hochgezählter Version und neuem SW-Cache
  assert.equal(sh(["show", `${s.zweig}:VERSION`], ORIGIN), "8.6.1");
  assert.match(sh(["show", `${s.zweig}:dashboard/sw.js`], ORIGIN), /friday-v344/);
  assert.match(sh(["show", `${s.zweig}:dashboard/werkstatt.js`], ORIGIN), /holz/);
  // main ist zwischendurch weitergegangen (anderer PR) → beim Übernehmen nachziehen, Version neu zählen
  const anders = path.join(T, "anders");
  sh(["clone", "--quiet", ORIGIN, anders], T);
  fs.writeFileSync(path.join(anders, "VERSION"), "8.7.0\n");
  fs.writeFileSync(path.join(anders, "dashboard", "sw.js"), 'const CACHE = "friday-v350";\n');
  fs.writeFileSync(path.join(anders, "anderes.txt"), "x\n");
  sh(["-c", "user.name=t", "-c", "user.email=t@t", "commit", "--quiet", "-am", "anders"], anders);
  sh(["-c", "user.name=t", "-c", "user.email=t@t", "add", "-A"], anders);
  sh(["-c", "user.name=t", "-c", "user.email=t@t", "commit", "--quiet", "-m", "anders2"], anders);
  sh(["push", "--quiet", "origin", "main"], anders);
  const u = await bm.uebernehmen();
  assert.ok(u.ok, JSON.stringify(u) + JSON.stringify(bm.status().sitzung.nachrichten.slice(-2)));
  assert.equal(u.version, "8.7.1");
  assert.equal(sh(["show", "main:VERSION"], ORIGIN), "8.7.1");
  assert.match(sh(["show", "main:dashboard/sw.js"], ORIGIN), /friday-v351/);
  assert.match(sh(["show", "main:dashboard/werkstatt.js"], ORIGIN), /holz/);
  assert.equal(sh(["show", "main:anderes.txt"], ORIGIN), "x");
  const nach = bm.status().sitzung;
  assert.equal(nach.auftrag.status, "uebernommen");
  assert.equal(nach.pr, null, "neuer Wunsch startet frischen Zweig");
});

test("Kaputte Änderung wird nicht hochgeladen", async () => {
  bm.starte({ id: "x", name: "Werkstatt" });
  bm.nachrichtSenden("mach es kaputt");
  const s = await warte((x) => x.auftrag?.status !== "laeuft");
  assert.equal(s.auftrag.status, "fehler");
  assert.match(s.auftrag.fehler, /Fehler/);
  assert.equal(s.pr, null);
});

test("Ohne Claude Code: ehrlicher Hinweis + Auftragstext", async () => {
  bm.beende();
  process.env.FRIDAY_CLAUDE_BIN = path.join(T, "gibtsnicht");
  bm.starte({ id: "y", name: "Traden", modus: "Handel" });
  bm.nachrichtSenden("Mach die Kurse größer");
  const s = await warte((x) => x.auftrag?.status !== "laeuft");
  assert.equal(s.auftrag.status, "fehler");
  assert.match(s.auftrag.fehler, /Claude Code fehlt/);
  assert.match(s.auftrag.auftragText, /Traden/);
  assert.match(s.auftrag.auftragText, /Kurse größer/);
  process.env.FRIDAY_CLAUDE_BIN = CLAUDE;
  const e = bm.beende();
  assert.ok(e.ok);
  assert.equal(bm.status().sitzung, null);
});

test.after(() => { try { fs.rmSync(T, { recursive: true, force: true }); } catch { /* egal */ } });
