// v12.2.0 Mail: reine Hilfsfunktionen (ohne iCloud-Verbindung).
import test from "node:test";
import assert from "node:assert/strict";
import { mailBefehl, kernText, textTeil, waehleMail, entwurfRoh, neueMailsSatz, vorleseSatz } from "./mail.js";

test("kernText schneidet Zitat und Signatur ab", () => {
  const t = "Hallo Kevin,\n\nder Termin passt.\n\nGruß Anna\n-- \nAnna Muster\nTel 123\n";
  assert.equal(kernText(t), "Hallo Kevin,\n\nder Termin passt.\n\nGruß Anna");
  assert.equal(kernText("Ja gerne!\n\nAm 24.12.2026 um 10:00 schrieb Kevin <k@x.de>:\n> Hast du Zeit?"), "Ja gerne!");
});

test("textTeil nimmt text/plain vor html und überspringt Anhänge", () => {
  const s = { childNodes: [
    { type: "multipart/alternative", childNodes: [{ type: "text/plain", part: "1.1" }, { type: "text/html", part: "1.2" }] },
    { type: "text/plain", part: "2", disposition: "attachment" },
  ] };
  assert.deepEqual(textTeil(s), { part: "1.1", html: false });
  assert.deepEqual(textTeil({ type: "text/html" }), { part: "1", html: true });
  assert.equal(textTeil({ childNodes: [{ type: "image/png", part: "1" }] }), null);
});

test("waehleMail findet Absender ohne Umlaute/Großschreibung", () => {
  const l = [{ von: "Amazon.de", vonMail: "versand@amazon.de", betreff: "Ihre Bestellung" }, { von: "Jürgen Groß", vonMail: "j@g.de", betreff: "Grillen" }];
  assert.equal(waehleMail(l, { von: "Jürgen" }).betreff, "Grillen");
  assert.equal(waehleMail(l, { von: "juergen gross" }).betreff, "Grillen");
  assert.equal(waehleMail(l, { von: "AMAZON" }).von, "Amazon.de");
  assert.equal(waehleMail(l, { betreff: "grill" }).von, "Jürgen Groß");
  assert.equal(waehleMail(l, {}).von, "Amazon.de");
  assert.equal(waehleMail(l, { nummer: 2 }).von, "Jürgen Groß");
  assert.equal(waehleMail(l, { von: "Sparkasse" }), null);
});

test("entwurfRoh baut gültigen Entwurf mit Umlauten", () => {
  const roh = entwurfRoh({ von: "k@icloud.com", an: "a@b.de", betreff: "Re: Grüße", text: "Hallo,\nbis morgen!", antwortAuf: "<id@x>", datum: new Date("2026-12-24T10:00:00Z") });
  assert.match(roh, /^From: k@icloud\.com\r\nTo: a@b\.de\r\nSubject: =\?UTF-8\?B\?/);
  assert.match(roh, /In-Reply-To: <id@x>/);
  const body = roh.split("\r\n\r\n")[1];
  assert.equal(Buffer.from(body.replace(/\r\n/g, ""), "base64").toString("utf8"), "Hallo,\r\nbis morgen!");
});

test("Sätze für neue Mails und Vorlesen", () => {
  assert.match(neueMailsSatz({ ok: true, ungelesen: 0, nachrichten: [] }), /Keine neuen Mails/);
  const s = neueMailsSatz({ ok: true, ungelesen: 3, nachrichten: [{ von: "Amazon", gelesen: false }, { von: "Anna", gelesen: false }, { von: "Amazon", gelesen: false }, { von: "Alt", gelesen: true }] });
  assert.equal(s, "Du hast drei ungelesene Mails, unter anderem von Amazon und Anna. Soll ich dir eine vorlesen?");
  assert.match(neueMailsSatz({ ok: false, fehler: "Keine Verbindung zu iCloud." }), /Keine Verbindung/);
  assert.equal(vorleseSatz({ ok: true, von: "Anna", betreff: "Grillen", text: "Kommst du Samstag?" }), "Mail von Anna, Betreff: Grillen. Kommst du Samstag?");
  assert.match(vorleseSatz({ ok: true, von: "X", betreff: "Lang", text: "wort ".repeat(200) }), /zusammenfassen\?$/);
});

test("Sprachbefehle (normalisierter Text)", async () => {
  const { normalize } = await import("./offline.js");
  const b = (x) => mailBefehl(normalize(x));
  for (const x of ["Habe ich neue Mails?", "Hab ich neue E-Mails", "Gibt es neue Mails?", "Wie viele ungelesene Mails habe ich?", "Check meine Mails", "Wer hat mir geschrieben?"]) assert.equal(b(x)?.art, "neu", x);
  assert.deepEqual(b("Lies mir die neueste Mail vor"), { art: "lesen", von: "" });
  assert.deepEqual(b("Lies mir die Mail von Amazon vor"), { art: "lesen", von: "amazon" });
  for (const x of ["Gibt es neue Nachrichten?", "Zeig mir die Nachrichten", "Sortier meine Mails", "Schreib eine Mail an Anna"]) assert.equal(b(x), null, x);
});
