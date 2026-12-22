// v9.8.0: Auto-Studio mit echten Fotos + erweiterte Auto-Datenbank.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "friday-autofotos-"));
process.env.FRIDAY_DATA_DIR = tmp;
const { findeAuto, studioPlan, MARKEN } = await import("./autostudio.js");
const { waehleFotos, auftrag, fotosFuer, bild, _zuruecksetzen } = await import("./autofotos.js");

const art = (t) => { const r = findeAuto(t); return r ? `${r.art}:${r.modell?.id || r.marke.id}${r.suche ? `:${r.suche}` : ""}` : null; };

test("Datenbank: Porsche, BMW, Audi zeigen echte Modellreihen, Schwester-Reihen werden gefunden", () => {
  assert.equal(art("zeig mir Porsche"), "reihe:porsche");
  assert.equal(art("zeig mir BMW"), "reihe:bmw");
  assert.equal(art("zeig mir die Audi Modelle"), "reihe:audi");
  assert.equal(art("bau mir einen BMW M4"), "modell:bmw-m4"); // steht in „BMW M“, gesagt wurde nur „BMW“
  assert.equal(art("zeig mir den Audi RS 6"), "modell:audi-rs6");
  assert.equal(art("zeig mir den BMW X5 M"), "modell:bmw-x5m");
  assert.equal(art("zeig mir den BMW X5"), "modell:bmw-x5");
  assert.equal(art("zeig mir den Audi RS Q8"), "modell:audi-rsq8");
  assert.equal(art("zeig mir den Audi Q8"), "modell:audi-q8");
  assert.equal(art("zeig mir den Taycan Turbo S"), "modell:porsche-taycan-turbo-s"); // nicht 911 Turbo S
  assert.equal(art("bau mir einen 911 GT3 RS"), "modell:porsche-911-gt3-rs");
  assert.equal(art("bau mir einen 911 GT3"), "modell:porsche-911-gt3");
  assert.equal(art("bau mir einen Porsche"), "modell:porsche-911-carrera"); // einzelnes Auto = bekanntestes Modell
  assert.equal(art("zeig mir einen Lambo"), "modell:lambo-revuelto");
  assert.equal(art("zeig mir Ferrari"), "reihe:ferrari");
  assert.equal(art("zeig mir einen Cybertruck"), "modell:tesla-cybertruck");
  assert.ok(MARKEN.length >= 13);
});

test("Datenbank: mehrdeutige Namen ohne Marke sind kein Auto", () => {
  assert.equal(art("bau mir eine Brücke mit 296 m"), null);
  assert.equal(art("bau mir ein Regal für A3 Papier"), null);
  assert.equal(art("bau mir ein Model S"), null);
  assert.equal(art("zeig mir einen Jaguar im Zoo"), null);
  assert.equal(art("bau mir eine Turbine"), null);
  assert.equal(art("zeig mir den Ferrari 296"), "modell:ferrari-296");
  assert.equal(art("zeig mir Tesla Model S"), "modell:tesla-model-s");
});

test("Autos ohne Datenbank-Eintrag: echte Fotos + Wikipedia statt Spielzeug-Skizze", () => {
  assert.equal(art("zeig mir einen Ford Mustang"), "frei:frei-ford:Ford Mustang");
  assert.equal(art("bau mir einen Aston Martin DB12 in Grün"), "frei:frei-astonmartin:Aston Martin DB12");
  const p = studioPlan(findeAuto("zeig mir einen Ford Mustang"));
  assert.equal(p.studio.art, "frei");
  assert.equal(p.studio.suche, "Ford Mustang");
});

const foto = (titel, extra = {}) => ({ id: titel.replace(/\W/g, "").slice(0, 16).padEnd(16, "0"), url: "https://upload.wikimedia.org/x.jpg", breite: 1600, hoehe: 1000, titel, autor: "A", lizenz: "CC BY-SA 4.0", original: 4000, ...extra });

test("Foto-Auswahl: nur Außenfotos des richtigen Modells, keine Innenräume, Spielzeuge oder Rennwagen", () => {
  const a = auftrag({ id: "porsche-911-gt3" });
  const liste = [
    foto("Porsche 911 GT3 (992) interior"),
    foto("Porsche 911 GT3 RS (992) IAA 2023"),
    foto("Porsche 911 GT3 Cup 2021 Nürburgring"),
    foto("Lego Porsche 911 GT3"),
    foto("2022 Porsche 911 GT3 (992) front"),
    foto("Porsche 911 GT3 (992) rear"),
    foto("Porsche 911 GT3 hochkant", { breite: 900, hoehe: 1400 }),
    foto("BMW M4 Competition 2021"),
    foto("2008 Porsche 911 GT3 (997)"),
  ];
  const w = waehleFotos(liste, a).map((f) => f.titel);
  assert.deepEqual(w.slice(0, 2), ["2022 Porsche 911 GT3 (992) front", "Porsche 911 GT3 (992) rear"]);
  assert.ok(!w.some((t) => /interior|RS|Cup|Lego|hochkant|BMW/.test(t)));
  // „photographed“ in der Beschreibung ist kein Grund zum Aussortieren (nur der Dateiname zählt)
  assert.equal(waehleFotos([foto("Porsche Taycan 2024", { beschreibung: "photographed at the engine plant" })], auftrag({ id: "porsche-taycan-turbo-s" })).length, 1);
  // Toyota ist kein „toy“
  assert.equal(waehleFotos([foto("2023 Toyota GR86")], auftrag({ q: "Toyota GR86" })).length, 1);
});

test("fotosFuer: holt Commons-Treffer, merkt sie sich und liefert Fotos über den eigenen Server", async () => {
  _zuruecksetzen();
  const echt = globalThis.fetch;
  let aufrufe = 0;
  globalThis.fetch = async (url) => {
    const u = String(url);
    aufrufe++;
    const json = (j) => ({ ok: true, json: async () => j, headers: new Map() });
    if (u.includes("commons.wikimedia.org") && u.includes("generator=search")) {
      return json({ query: { pages: [
        { index: 1, title: "File:Porsche 911 GT3 (992) Innenraum.jpg", imageinfo: [{ thumburl: "https://upload.wikimedia.org/a.jpg", thumbwidth: 1600, thumbheight: 1000, width: 5000, mime: "image/jpeg", descriptionurl: "https://commons.wikimedia.org/wiki/File:A.jpg", extmetadata: {} }] },
        { index: 2, title: "File:2023 Porsche 911 GT3 (992) 1X7A0001.jpg", imageinfo: [{ thumburl: "https://upload.wikimedia.org/b.jpg", thumbwidth: 1600, thumbheight: 1066, width: 5000, mime: "image/jpeg", descriptionurl: "https://commons.wikimedia.org/wiki/File:B.jpg", extmetadata: { Artist: { value: "<a href='x'>Alexander Migl</a>" }, LicenseShortName: { value: "CC BY-SA 4.0" } } }] },
        { index: 3, title: "File:Porsche 911 GT3 logo.svg", imageinfo: [{ thumburl: "https://upload.wikimedia.org/c.png", width: 2000, mime: "image/svg+xml", extmetadata: {} }] },
        { index: 4, title: "File:Porsche 911 GT3 (992) Heck.jpg", imageinfo: [{ thumburl: "https://evil.example/d.jpg", width: 4000, mime: "image/jpeg", extmetadata: {} }] },
      ] } });
    }
    if (u.includes("wikipedia.org")) return json({ query: { pages: [{ title: "Porsche 911 GT3", extract: "Der 911 GT3 …", pageimage: "X.jpg", fullurl: "https://en.wikipedia.org/wiki/Porsche_911_GT3" }] } });
    if (u.includes("commons.wikimedia.org") && u.includes("titles=")) return json({ query: { pages: [{ title: "File:X.jpg", imageinfo: [{ thumburl: "https://upload.wikimedia.org/x.jpg", thumbwidth: 1600, thumbheight: 1000, width: 3000, mime: "image/jpeg", extmetadata: {} }] }] } });
    if (u.startsWith("https://upload.wikimedia.org/")) return { ok: true, headers: new Map([["content-type", "image/jpeg"]]), arrayBuffer: async () => new Uint8Array(5000).fill(7).buffer };
    throw new Error(`unerwartet: ${u}`);
  };
  try {
    const r = await fotosFuer({ id: "porsche-911-gt3" });
    assert.equal(r.ok, true);
    assert.equal(r.fotos[0].autor, "Alexander Migl");
    assert.equal(r.fotos[0].lizenz, "CC BY-SA 4.0");
    assert.match(r.fotos[0].bild, /^\/api\/autos\/bild\/[a-f0-9]{16}$/);
    assert.ok(!r.fotos.some((f) => /Innenraum|logo|Heck/.test(f.titel)));
    assert.ok(!("url" in r.fotos[0]), "die Wikimedia-Adresse bleibt beim Server");
    const vorher = aufrufe;
    await fotosFuer({ id: "porsche-911-gt3" });
    assert.equal(aufrufe, vorher, "zweites Mal aus dem Speicher");
    const b = await bild(r.fotos[0].id);
    assert.equal(b.typ, "image/jpeg");
    assert.ok(fs.existsSync(path.join(tmp, "autofotos", `${r.fotos[0].id}.jpg`)));
    assert.equal(await bild("../../etc/passwd"), null);
    assert.equal(await bild("0123456789abcdef"), null); // unbekannt → nichts aus dem Netz
  } finally { globalThis.fetch = echt; }
});

test("Auto-Befehle landen nicht im Kurs-Fenster", async () => {
  const { quickCommand } = await import("./kursfenster.js");
  assert.equal(await quickCommand("zeig mir den BMW M4"), null);
  assert.equal(await quickCommand("zeig mir den Porsche 911 GT3"), null);
  const r = await quickCommand("zeig mir die BMW Aktie");
  assert.ok(r && r.actions.some((a) => a.startsWith("kurs:")));
});

test("BMW X6 in der Datenbank, Spiel mit dem zuletzt gezeigten Auto", async () => {
  const as = await import("./autostudio.js");
  const sp = await import("./spiele.js");
  assert.equal(as.findeAuto("bau mir einen bmw x6")?.modell?.id, "bmw-x6");
  assert.equal(as.findeAuto("bau mir einen bmw 6x")?.modell?.id, "bmw-x6");
  as.studioPlan(as.findeAuto("bau mir einen bmw x6"));
  assert.equal(sp.autoFuerSpiel("baue mit dem auto ein spiel")?.name, "BMW X6 xDrive40i");
  assert.equal(sp.autoFuerSpiel("bau mir ein spiel mit dem porsche 911 gt3")?.name, "Porsche 911 GT3");
  assert.equal(sp.autoFuerSpiel("bau mir ein snake spiel"), null);
});
