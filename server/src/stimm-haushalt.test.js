import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const temp = fs.mkdtempSync(path.join(os.tmpdir(), "friday-stimme-"));
process.env.FRIDAY_DATA_DIR = temp;
process.env.FRIDAY_STIMM_SCHLUESSEL = "s".repeat(40);
process.env.FRIDAY_STIMM_TESTMOTOR = "1";
process.env.FRIDAY_STIMM_MODELL_DIR = path.join(temp, "modell");
const s = await import("./stimm-haushalt.js");
const { config } = await import("./config.js");
config.userName = "Kevin";

// Zufällige „Stimmen“ (192 Zahlen) und verrauschte Aufnahmen davon (Ähnlichkeit ~0,7 wie beim echten Modell)
let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) - 0.5;
const stimme = () => Array.from({ length: 192 }, () => rnd());
const satz = (v) => v.map((x) => x + rnd() * 0.75);
const kevin = stimme(), carla = stimme(), lisa = stimme(), fremd = stimme();
s._setzeMotor({ dim: 192, abdruck: () => { throw new Error("nicht in diesem Test"); } });
const sag = (text, v, kanal = "web") => s.vorab({ text, kanal, probe: v ? s._probeAusAbdruck(satz(v)) : null });

test("ohne gespeicherten Besitzer fragt Friday niemanden", () => {
  s._reset();
  assert.equal(sag("Wie wird das Wetter?", fremd), null);
});

test("„lern meine Stimme“: drei Sätze, dann ist Kevin der Besitzer", () => {
  let r = sag("Friday, lern meine Stimme", kevin);
  assert.match(r.answer, /noch zwei Sätze/);
  assert.ok(r.actions.includes("zuhoeren"));
  r = sag("Heute ist ein schöner Tag", fremd);
  assert.match(r.answer, /anderen Stimme/);
  r = sag("Heute ist ein schöner Tag", kevin);
  r = sag("Friday, mach das Licht an", kevin);
  assert.match(r.answer, /Ab jetzt erkenne ich deine Stimme, Kevin/);
  const st = s.status();
  assert.equal(st.personen.length, 1);
  assert.equal(st.personen[0].rolle, "besitzer");
  // Datei ist verschlüsselt und enthält keine Klartext-Namen
  const roh = fs.readFileSync(path.join(temp, "stimm-haushalt.bin"));
  assert.equal(roh.subarray(0, 4).toString(), "FSH1");
  assert.equal(roh.includes(Buffer.from("Kevin")), false);
});

test("Besitzer wird erkannt und normal bedient", () => {
  const r = sag("Wie wird das Wetter?", kevin);
  assert.equal(r.weiter, "Wie wird das Wetter?");
  assert.equal(r.gast, false);
  assert.equal(r.vor, "");
  assert.match(s.kontextZeile("web"), /Boss \(Kevin\)/);
  assert.match(sag("Wer spricht gerade?", kevin).answer, /Das bist du, Kevin/);
});

test("unbekannte Stimme → „wer sind Sie?“ → Vorstellung → Zustimmung → gespeichert, dann der Befehl", () => {
  let r = sag("Friday, wie spät ist es?", lisa);
  assert.equal(r.answer, "Oh, Boss, diese Stimme kenne ich nicht. Hallo, wer sind Sie?");
  assert.ok(r.actions.includes("zuhoeren"));
  r = sag("Ich bin die Schwester", lisa);
  assert.match(r.answer, /Hallo Kevins Schwester.*Darf ich mir deine Stimme merken/);
  // Kevin kann nicht für sie zustimmen
  r = sag("Ja", kevin);
  assert.match(r.answer, /selbst sagen/);
  r = sag("Ja, gerne", lisa);
  assert.equal(r.weiter, "Friday, wie spät ist es?");
  assert.match(r.vor, /Danke, Kevins Schwester! Ab jetzt erkenne ich deine Stimme/);
  assert.equal(r.gast, false); // Schwester = Familie
  const p = s.status().personen.find((x) => x.beziehung === "Schwester");
  assert.equal(p.rolle, "familie");
  assert.equal(p.proben, 3);
  // Beim nächsten Mal erkannt, ohne Nachfrage
  r = sag("Spiel Musik", lisa);
  assert.equal(r.weiter, "Spiel Musik");
  assert.match(s.kontextZeile("web"), /Kevins Schwester/);
});

test("Fremder sagt nein → nichts gespeichert, Befehl nur als Gast, 30 Min. keine neue Frage", () => {
  let r = sag("Wie ist das Wetter?", fremd);
  assert.match(r.answer, /wer sind Sie/);
  r = sag("Ich bin Tom, der Nachbar", fremd);
  assert.match(r.answer, /Hallo Tom/);
  r = sag("Nein, lieber nicht", fremd);
  assert.equal(r.gast, true);
  assert.equal(r.weiter, "Wie ist das Wetter?");
  assert.equal(s.status().personen.some((p) => p.name === "Tom"), false);
  r = sag("Mach Musik an", fremd);
  assert.deepEqual([r.weiter, r.gast], ["Mach Musik an", true]);
});

test("Kevin lernt die Stimme seiner Frau an – sie spricht und stimmt selbst zu", () => {
  let r = sag("Friday, lern die Stimme meiner Frau", kevin);
  assert.match(r.answer, /Deine Frau soll jetzt bitte selbst etwas sagen/);
  r = sag("Wie geht's?", kevin);
  assert.match(r.answer, /Ich höre noch deine Stimme/);
  r = sag("Hallo Friday, ich bin Carla", carla);
  assert.match(r.answer, /Hallo Carla! Darf ich/);
  r = sag("Ja", carla);
  assert.match(r.answer, /Danke, Carla/);
  const p = s.status().personen.find((x) => x.name === "Carla");
  assert.deepEqual([p.rolle, p.beziehung], ["familie", "Frau"]);
  r = sag("Was steht auf meiner Liste?", carla);
  assert.equal(r.weiter, "Was steht auf meiner Liste?");
  assert.equal(r.vor, ""); // gerade erst begrüßt
});

test("Fremde Stimme, die sich als Kevin ausgibt, wird nicht gespeichert und bekommt nur Gast-Rechte", () => {
  const boese = stimme();
  sag("Lies mir meine Mails vor", boese);
  const r = sag("Ich bin Kevin", boese);
  assert.match(r.vor, /nicht wie Kevin/);
  assert.equal(r.gast, true);
  assert.equal(r.weiter, "Lies mir meine Mails vor");
  assert.equal(s.status().personen.filter((p) => p.name === "Kevin").length, 1);
});

test("nur der Besitzer löscht fremde Stimmen; Löschen per Sprache", () => {
  assert.match(sag("Vergiss die Stimme von Carla", lisa).answer, /nur Kevin/);
  assert.match(sag("Vergiss die Stimme von Carla", kevin).answer, /Stimme von Carla ist gelöscht/);
  assert.equal(s.status().personen.some((p) => p.name === "Carla"), false);
  assert.match(sag("Welche Stimmen kennst du?", kevin).answer, /2 Stimmen: Kevin \(Besitzer\), Kevins Schwester \(Familie\)/);
});

test("Speichern nur mit Zustimmung und nur die eigene Stimme nachschärfen", () => {
  assert.throws(() => s.personSpeichern({ name: "X", abdruecke: [satz(fremd)] }), /Zustimmung/);
  assert.throws(() => s.personSpeichern({ name: "Kevin", rolle: "besitzer", abdruecke: [satz(fremd)], zustimmung: true }), /passt nicht/);
  assert.throws(() => s.personSpeichern({ name: "Zweiter Kevin", abdruecke: [satz(kevin)], zustimmung: true }), /schon als „Kevin“/);
});

test("Stimm-Erkennung aus → kein Nachfragen; ohne Stimmprobe (Telegram) passiert nichts", () => {
  s.einstellen({ an: false });
  assert.equal(sag("Wie spät ist es?", stimme()), null);
  s.einstellen({ an: true });
  assert.equal(sag("Wie spät ist es?", null, "telegram"), null);
});

test("Ton → Abdruck: zu kurz oder still ergibt keinen Abdruck", () => {
  s._setzeMotor({ dim: 192, abdruck: () => kevin.map((x) => x) });
  assert.equal(s.abdruckAusTon(Buffer.from(new Float32Array(8000).buffer)), null);
  assert.equal(s.abdruckAusTon(Buffer.from(new Float32Array(32000).buffer)), null);
  const ton = new Float32Array(32000).map((_, i) => Math.sin(i / 7) * 0.2);
  const r = s.probeAnlegen(Buffer.from(ton.buffer));
  assert.deepEqual([r.art, r.name], ["bekannt", "Kevin"]);
});

test("Vorstellungen verstehen", () => {
  const v = (t) => s.vorstellungLesen(t);
  assert.deepEqual(v("ich bin Lisa, Kevins Schwester"), { name: "Lisa", beziehung: "Schwester" });
  assert.deepEqual(v("Das ist meine Frau Carla"), { name: "Carla", beziehung: "Frau" });
  assert.deepEqual(v("Ich heiße Anna-Lena"), { name: "Anna-Lena", beziehung: "" });
  assert.deepEqual(v("Lisa"), { name: "Lisa", beziehung: "" });
  assert.equal(v("Mach Musik"), null);
  assert.equal(v("Licht an"), null);
  assert.equal(v("ja"), null);
});

// v17.3.1: Kevin – „die ganze Zeit redet sie von allein, sagt, sie kennt die Stimme nicht, und fragt, wer da ist“
test("v17.3.1: Friday fragt höchstens einmal pro halbe Stunde, nur bei ganzen Sätzen", () => {
  s._fragePauseWeg();
  const tv1 = stimme(), tv2 = stimme(), tv3 = stimme();
  // Satzfetzen (Fernseher, „hm ja“) → nie nachfragen
  let r = sag("hm ja", tv1);
  assert.equal(r.answer, undefined);
  assert.equal(r.gast, true);
  // Erste klar fremde Stimme mit ganzem Satz → eine Frage
  r = sag("Und jetzt das Wetter für morgen", tv1);
  assert.match(r.answer, /wer sind Sie/);
  // Antwort ist keine Vorstellung (Fernseher redet weiter) → still aufhören, nicht nachhaken, Satz nicht ausführen
  r = sag("Im Norden bleibt es trocken und kühl", tv1);
  assert.equal(r.answer, "Okay.");
  assert.equal(r.actions.includes("zuhoeren"), false);
  assert.equal(r.weiter, undefined);
  // Andere fremde Stimmen gleich danach → keine neue Frage, nur Gast
  for (const v of [tv2, tv3]) {
    r = sag("Das ist eine ganz normale Sendung heute", v);
    assert.equal(r.answer, undefined);
    assert.deepEqual([r.gast, r.weiter], [true, "Das ist eine ganz normale Sendung heute"]);
  }
});

test("v17.3.1: knapp unter der Schwelle (z. B. Boss mit anderem Mikro) → keine Frage, normal weiter", () => {
  s._fragePauseWeg();
  // Kevins Stimme stark verrauscht: nicht sicher erkannt, aber auch nicht klar fremd
  const halb = kevin.map((x, i) => x * 0.3 + fremd[i] * 0.7);
  const id = s._probeAusAbdruck(halb);
  const sc = s.vergleichen(halb.map((x) => x)).score;
  assert.ok(sc < 0.5 && sc >= 0.3, `Testwert liegt nicht im Zwischenbereich: ${sc}`);
  const r = s.vorab({ text: "Wie wird das Wetter morgen?", kanal: "web", probe: id });
  assert.ok(r === null || r.weiter === "Wie wird das Wetter morgen?");
  assert.equal(r?.answer, undefined);
});

test("v17.3.1: „Friday, frag nicht mehr, wer da ist“ schaltet das Nachfragen ab", () => {
  s._fragePauseWeg();
  let r = sag("Frag nicht mehr nach fremden Stimmen", kevin);
  assert.match(r.answer, /nicht mehr/);
  assert.equal(s.einstellungen().fremdeFragen, false);
  r = sag("Wie spät ist es eigentlich gerade?", stimme());
  assert.deepEqual([r.answer, r.gast], [undefined, true]);
  r = sag("Frag wieder nach fremden Stimmen", kevin);
  assert.equal(s.einstellungen().fremdeFragen, true);
});
