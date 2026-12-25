// Satz-Test (v12.0.0, „Friday 10x“ Stufe 2): echte Sätze aus Fridays Archiv laufen durch das ganze Gehirn (ask),
// wie am Mac – nur mit einem Claude-Ersatz. Läuft bei jedem Pull Request in der Prüfung (npm test). Geht hier etwas
// kaputt, wird der PR rot und das Update kommt gar nicht erst auf den Mac.
// Nur Sätze, die ohne Internet laufen (Uhrzeit, Überwachung, Globus, Sprach-Herz, Listen …).
import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

process.env.FRIDAY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "friday-satztest-"));
process.env.FRIDAY_OHNE_STREAM = "1";
const claude = http.createServer((req, res) => {
  req.resume();
  req.on("end", () => {
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ id: "m", type: "message", role: "assistant", model: "test", stop_reason: "end_turn", content: [{ type: "text", text: "[CLAUDE]" }], usage: { input_tokens: 1, output_tokens: 1 } }));
  });
});
await new Promise((r) => claude.listen(0, "127.0.0.1", r));
process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${claude.address().port}`;
process.env.ANTHROPIC_API_KEY ||= "test";
const { ask } = await import("./brain.js");
test.after(() => claude.close());

const CLAUDE = "→claude";
// [Satz, erwartet: Aktion (Anfang) | CLAUDE | /Antwort-Muster/]
const FAELLE = [
  ["Wie spät ist es?", "offline"],
  ["spät ist es in Dubai", "weltzeit"],
  ["Startüberwachung", "fokus:ueberwachung"],
  ["Staat Überwachung", "fokus:ueberwachung"],
  ["Für ein Systemcheck aus", CLAUDE], // während der Überwachung kein Ortsname mehr
  ["in Ruhe lassen", CLAUDE],
  ["Schließüberwachung", "fokus:aus"],
  ["Startüberwachung Modus", "fokus:ueberwachung"],
  ["schließt den Globus", "schliessen"],
  ["Danke reicht schließ den Globus", "schliessen"],
  ["Guten Morgen Friday zeig mir was in der Welt passiert", "welttour"],
  ["Friday", /^Ja, Boss\?$/],
  ["Zeige mir", /Was soll ich dir zeigen/],
  ["zeige mir die Wohnung von", /Wie geht der Satz weiter/],
  ["innen", /von innen|Wohnung/],
  ["Google Maps habe ich einen Punkt gesetzt", /Was soll ich dort bauen/],
  ["Setz Milch auf die Einkaufsliste", "offline"],
  ["Was steht auf der Einkaufsliste?", /Milch/i],
  ["Stell einen Timer auf 5 Minuten", "offline"],
  ["Was hältst du von moderner Kunst", CLAUDE],
  // v13.3.0 Gesamt-Check (echte Sätze vom 24.12.)
  ["Schließüberwachung", "fokus:aus"],
  ["Zeig mir den Globus mit Relief", "globus_ansicht:relief:1"],
  ["Zeige mir den Trading Markt", "traden"],
  ["Was habe ich heute für Termine", /Kalender sehe ich gerade nicht/],
  ["Google Maps Marker gesetzt, momentabete eine Brücke", /Google Maps|Mac/],
  // v13.4.0 Friday 10x Stufe 4: Bauvideo per Sprache
  ["Zeig mir das Bauvideo", /kein fertiges Bauvideo/],
  ["Mach ein Zeitraffer Video vom Bau", /kein fertiges Bauvideo/],
  ["spiel das Blender Video ab", /kein fertiges Bauvideo/],
  // v13.4.0: Google-Kalender (ohne Mac → Schritte zum Einschalten)
  ["Ist mein Google Kalender verbunden?", /Internetaccounts/],
  ["verbinde meinen Google-Kalender", /Internetaccounts/],
  // v13.5.0 Ideen-Tresor (ohne Netz in der Testumgebung → ehrliche Meldung, aber kein Claude)
  ["Regnet es gleich?", /Regen|trocken|erreiche ich gerade nicht/],
  ["Welche Tonne kommt morgen?", /Müllkalender/],
  ["Wird morgen ein Kopfschmerz-Tag?", /Wetter/],
  ["Wann läuft mein Reisepass ab?", /Reisepass/],
  ["Öffne meine Zeitkapsel", /Zeitkapsel/],
  ["Lies meine Notfall-Mappe vor", /Notfall-Mappe/],
  ["Welche Verträge kann ich bald kündigen?", /Verträge/],
  ["Welche Pflanzen muss ich heute gießen?", /Gießplan/],
  ["Was ist in der Steuermappe?", /Steuermappe/],
  ["Starte eine Fokus-Runde", /Fokus-Runde läuft/],
  ["Ich fliege am 3. März nach Mallorca", /Reise gemerkt/],
  ["Setz Der Marsianer auf meine Leseliste", /Leseliste/],
  ["Welche Spiele gibt es gerade gratis?", /Epic|Spiele-Angebote/],
  ["Metronom 120", /Metronom läuft mit 120/],
  ["Wie war meine Woche?", /Deine Woche/],
  ["Welche Fristen habe ich?", /Frist/],
  ["Zeig mir die Stromfresser", /Shelly/],
];

for (const [satz, erwartet] of FAELLE) {
  test(`Satz: „${satz}“`, async () => {
    const r = await ask({ text: satz, channel: "satztest" });
    const acts = (r.actions || []).filter((a) => typeof a === "string");
    const info = `Antwort: ${String(r.answer).slice(0, 120)} | Aktionen: ${acts.join(",")}`;
    if (erwartet === CLAUDE) assert.match(String(r.answer), /\[CLAUDE\]/, info);
    else if (erwartet instanceof RegExp) assert.match(String(r.answer), erwartet, info);
    else assert.ok(acts.some((a) => a.startsWith(erwartet)), `erwartet Aktion ${erwartet}. ${info}`);
  });
}
