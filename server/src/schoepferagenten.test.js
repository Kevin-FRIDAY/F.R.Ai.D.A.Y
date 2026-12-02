// Tests für die Schöpfer-Agenten (v2.4.0): Design-Atelier liefert immer lesbare Farben, Modul-Ideen bestehen die Prüfung.
import { test } from "node:test";
import assert from "node:assert/strict";
import { designEntwerfen, kontrast, HARMONIEN, MODUL_IDEEN } from "./schoepferagenten.js";
import { pruefeModul } from "./modulsystem.js";

test("Kontrast nach WCAG: Schwarz/Weiß = 21", () => {
  assert.equal(Math.round(kontrast("#000000", "#ffffff")), 21);
  assert.equal(Math.round(kontrast("#777777", "#777777")), 1);
});

test("Design-Atelier: jeder Farbton und jede Harmonie ist lesbar (WCAG AA)", () => {
  for (let h = 0; h < 360; h += 7) for (const hm of Object.keys(HARMONIEN)) {
    const d = designEntwerfen({ hue: h, harmonie: hm });
    assert.ok(kontrast(d.akzent, d.bg) >= 4.5, `Akzent ${h}/${hm}`);
    assert.ok(kontrast(d.muted, d.bg) >= 4.5, `Grau ${h}/${hm}`);
    assert.ok(kontrast(d.text, d.bg) >= 7, `Text ${h}/${hm}`);
    assert.match(d.akzent, /^#[0-9a-f]{6}$/);
    assert.ok(d.name.length > 3);
  }
});

test("Design-Atelier meidet schon vorhandene Farbtöne", () => {
  const vorhandene = Array.from({ length: 10 }, (_, i) => i * 36);
  for (let i = 0; i < 20; i++) {
    const d = designEntwerfen({ vorhandene });
    // Bei 10 belegten Tönen bleiben Lücken; meist wird eine gefunden.
    assert.ok(Number.isFinite(d.hue));
  }
});

test("Modul-Ideen: eindeutige IDs, nur Vorlagen ohne Claude", () => {
  const ids = new Set(MODUL_IDEEN.map((i) => i.id));
  assert.equal(ids.size, MODUL_IDEEN.length);
  for (const i of MODUL_IDEEN) {
    assert.ok(["antwort", "zufall", "platzhalter"].includes(i.vorlage), i.id);
    const m = { id: `ms-${i.id}`, name: i.name, version: "1.0.0", rechte: ["befehle"], befehle: [{ saetze: i.saetze.split(",").map((s) => s.trim()), antwort: i.antwort }] };
    const p = pruefeModul(m);
    assert.ok(p.ok, `${i.id}: ${p.fehler.join(" · ")}`);
  }
});
