// v10.2.0: Auto-Erfinder – erfundene Autos, Sprachbefehle, Spiel und Kurzfilm dazu.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "friday-erfinder-"));
process.env.FRIDAY_DATA_DIR = tmp;
process.env.HOME = tmp; // Spiele/Videos landen im Test-Ordner
const er = await import("./autoerfinder.js");
const befehle = await import("./erfinder-befehle.js");
const spiele = await import("./spiele.js");
const { MARKEN, letztesAuto } = await import("./autostudio.js");

test("Befehl erkennen: erfinden ja, normale Fragen nein", () => {
  for (const s of ["Friday, erfind mir ein Auto", "erfinde ein brandneues Auto", "denk dir mal ein neues Auto aus", "entwirf mir einen Sportwagen", "kannst du ein Elektroauto erfinden?", "erfinde einen SUV in Blau"]) assert.ok(er.istErfindBefehl(s), s);
  for (const s of ["wer hat das Auto erfunden", "zeig mir den BMW M4", "bau mir ein Spiel", "erfinde eine Geschichte", "zeig mir das Design vom Auto"]) assert.equal(er.istErfindBefehl(s), false, s);
});

test("Erfundene Autos: Werte passen zusammen und sind plausibel", () => {
  const echte = new Set(MARKEN.map((m) => m.marke.toLowerCase()));
  for (let seed = 1; seed < 400; seed++) {
    const a = er.erfindeAuto("", { seed });
    assert.ok(a.ps >= 150 && a.ps <= 1800, `PS ${a.ps}`);
    assert.ok(a.null100 >= 1.8 && a.null100 <= 9, `0-100 ${a.null100}`);
    assert.ok(a.spitzeZahl >= 180 && a.spitzeZahl <= 430, `Spitze ${a.spitzeZahl}`);
    assert.ok(a.reichweite >= 250 && a.reichweite <= 1200, `Reichweite ${a.reichweite} (${a.antrieb})`);
    assert.ok(a.gewicht >= 1200 && a.gewicht <= 3300, `Gewicht ${a.gewicht}`);
    assert.ok(a.radstand < a.laenge * 0.66);
    assert.ok(!echte.has(a.marke.toLowerCase()), a.marke);
    assert.equal(a.besonderheiten.length, 4);
    assert.match(a.farbe, /^#[0-9a-f]{6}$/i);
  }
  // mehr Leistung → schneller
  const schwach = er.erfindeAuto("einen günstigen Kompaktwagen, elektrisch", { seed: 5 });
  const hyper = er.erfindeAuto("ein Hypercar mit Elektroantrieb", { seed: 5 });
  assert.equal(schwach.karosserie, "schraeg");
  assert.equal(hyper.karosserie, "coupe");
  assert.ok(hyper.ps > schwach.ps && hyper.null100 < schwach.null100 && hyper.spitzeZahl > schwach.spitzeZahl);
});

test("Wünsche: Art, Antrieb, Farbe und eigener Name", () => {
  const a = er.erfindeAuto("erfind mir einen Wasserstoff-SUV in Rot und nenn es Feuerfuchs", { seed: 9 });
  assert.equal(a.karosserie, "suv");
  assert.equal(a.antrieb, "wasserstoff");
  assert.equal(a.farbWort, "rot");
  assert.equal(a.name, "Feuerfuchs");
  assert.equal(er.erfindeAuto("einen Geländewagen mit V8", { seed: 3 }).karosserie, "gelaende");
  assert.equal(er.erfindeAuto("einen Kombi für die Familie", { seed: 3 }).karosserie, "kombi");
});

test("Sprachbefehl: erfinden → Werkstatt, danach Spiel dazu mit genau diesem Auto", () => {
  const r = befehle.quickCommand("Friday, erfind mir ein Auto", "web");
  assert.ok(r.actions.includes("werkstatt"));
  const id = r.actions.find((x) => x.startsWith("erfindung:")).slice(10);
  const a = er.hole(id);
  assert.ok(a && r.answer.includes(a.voll));
  assert.equal(letztesAuto().name, a.voll);
  assert.equal(spiele.autoFuerSpiel("bau ein spiel dazu")?.name, a.voll);
  const sp = befehle.quickCommand("bau ein Spiel dazu", "web");
  assert.ok(sp.actions[0].startsWith("spiel_bauen:"), JSON.stringify(sp));
  const f = befehle.quickCommand("dreh einen Kurzfilm dazu", "web");
  assert.deepEqual(f.actions, [`erfinder_film:${a.id}`]);
  // andere Videos bleiben beim Video-Studio
  assert.equal(befehle.quickCommand("mach ein Video über Mallorca", "web"), null);
  const z = befehle.quickCommand("zeig mir mein erfundenes Auto", "web");
  assert.ok(z.answer.includes(a.voll));
});

test("Kurzfilm: Drehbuch mit eigenen Bildern, Bilder nur als echtes JPEG", () => {
  const a = er.speichere(er.erfindeAuto("", { seed: 77 }));
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(5000, 7)]);
  const r = er.speichereBilder(a.id, [`data:image/jpeg;base64,${jpeg.toString("base64")}`, "data:image/png;base64,AAAA", "../../etc/passwd"]);
  assert.ok(r.ok);
  assert.equal(r.pfade.length, 1);
  assert.ok(r.pfade[0].startsWith(er.BILDER_DIR));
  const v = er.filmVorgabe(a, r.pfade);
  assert.equal(v.szenen.length, 8);
  assert.equal(v.szenen[0].datei, r.pfade[0]);
  assert.ok(v.sprecher.includes(a.voll));
  assert.equal(er.speichereBilder("gibt-es-nicht", []).ok, false);
});

test("v10.4.0: Werkstatt baut ein neues Auto ohne Marke mit dem Auto-Erfinder statt aus Kästen", async () => {
  const { nenntEchteMarke, erfindeAuto } = await import("./autoerfinder.js");
  assert.equal(nenntEchteMarke("bau mir einen Ferrari"), true);
  assert.equal(nenntEchteMarke("bau mir einen BMW M4"), true);
  assert.equal(nenntEchteMarke("bau mir ein futuristisches Keilsportcoupé"), false);
  assert.equal(erfindeAuto("bau mir ein futuristisches Keilsportcoupé", { seed: 3 }).karosserie, "coupe");
});

test("v10.4.0: 3D-Datei des erfundenen Autos für das Blender-Fotostudio", async () => {
  const { erfindeAuto, speichere, speichereGlb } = await import("./autoerfinder.js");
  const a = erfindeAuto("erfind mir einen Sportwagen", { seed: 9 });
  speichere(a);
  assert.equal(speichereGlb(a.id, "kein glb").ok, false);
  const glb = Buffer.concat([Buffer.from("glTF"), Buffer.alloc(2000, 1)]);
  const g = speichereGlb(a.id, glb.toString("base64"));
  assert.equal(g.ok, true);
  assert.ok(fs.existsSync(g.pfad));
  const w = await import("./werkstatt.js");
  assert.equal(w.erfindungGlb("erf-unbekannt", g.pfad).ok, false);
});

test("v16.10.0: Studio-Auto – Blender bekommt Fridays eigenes Modell, nie das fremde", async () => {
  const w = await import("./werkstatt.js");
  const r = w.quickCommand("Friday, zeig mir den Audi A6 Avant e-tron");
  assert.ok(r?.actions?.includes("werkstatt"), "Auto-Studio startet");
  const job = await w.getLatestBuild();
  assert.ok(job?.studio, "Studio-Job angelegt");
  assert.equal(w.eigenesAutoGlb(job.id, "kein glb").ok, false);
  assert.equal(w.eigenesAutoGlb(99999, "x").ok, false);
  const glb = Buffer.concat([Buffer.from("glTF"), Buffer.alloc(2000, 1)]);
  const g = w.eigenesAutoGlb(job.id, glb.toString("base64"));
  assert.equal(g.ok, true);
  assert.ok(fs.existsSync(path.join(tmp, "studio-autos", `job-${job.id}.glb`)));
  assert.equal(w.eigenesAutoGlb(job.id, glb.toString("base64")).schon, true, "zweimal senden startet Blender nicht doppelt");
});
