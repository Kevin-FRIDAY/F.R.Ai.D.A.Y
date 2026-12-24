// Tests fürs Sprach-Herz (v11.10.0). Die Sätze stammen aus Fridays echtem Archiv (Dezember 2026).
import test from "node:test";
import assert from "node:assert/strict";
import * as H from "./sprachherz.js";

const R = (s) => H.reparieren(s).text;

test("reparieren: Erkennungsfehler und Füllwörter aus dem Archiv", () => {
  const faelle = [
    ["Startüberwachung", "starte Überwachung"],
    ["Startüberwachung Modus", "starte Überwachung"],
    ["Staat Überwachung", "starte Überwachung"],
    ["Starte Überwachung Modus", "starte Überwachung"],
    ["Schließüberwachung", "Überwachung beenden"],
    ["schließt Überwachung Modus", "Überwachung beenden"],
    ["schließt den Globus", "schließ den Globus"],
    ["Danke reicht schließ den Globus", "schließ den Globus"],
    ["Zeige mir IKEA Lichtenberg im Lage Zentrum", "zeig mir IKEA Lichtenberg im Lagezentrum"],
    ["zeige mir in Berlin Lichtenberg das IKEA oft im Lagezentrum", "zeig mir das IKEA in Berlin Lichtenberg im Lagezentrum"],
    ["Okay zeig mir das IKEA in 3-D", "zeig mir das IKEA in 3D"],
    ["Okay, jetzt zeig mir den Berliner Wannsee", "zeig mir den Berliner Wannsee"],
    ["Guten Morgen Friday zeig mir was in der Welt passiert", "zeig mir was in der Welt passiert"],
    ["Zeit im offizielle Dokumente über die World Trade Center", "zeig mir offizielle Dokumente über die World Trade Center"],
    ["tag mir die Kommentare zu Area 51", "sag mir die Kommentare zu Area 51"],
    ["Zeige mir Dokumente zu Area fifty One", "zeig mir Dokumente zu Area 51"],
    ["zeige mir die AS ISS", "zeig mir die ISS"],
    ["spät ist es in Dubai", "wie spät ist es in Dubai"],
    ["Für ein Systemcheck aus", "führ einen Systemcheck aus"],
    ["Baume eine Brücke da, was ich markiert habe", "bau eine Brücke da, was ich markiert habe"],
    ["Da wo ich den Marker gesetzt habe bei Google Maps, baute eine Brücke", "Da wo ich den Marker gesetzt habe bei Google Maps, bau eine Brücke"],
    ["Das ist offen und ich habe einen Punkt markiert. Moment da bitte eine Brücke", "Das ist offen und ich habe einen Punkt markiert. bau mir da eine Brücke"],
    ["Google Maps Marker gesetzt, momentabete eine Brücke", "Google Maps Marker gesetzt, bau mir eine Brücke"],
    ["So und jetze bauen wir momentan Mehrfamilienhaus sind mit zehn Etagen", "bau ein Mehrfamilienhaus mit zehn Etagen"],
    ["Bauen halbe Kilometer weiter noch eine Brücke", "bau halbe Kilometer weiter noch eine Brücke"],
    ["Erzähl mir erzähl mir den Trading Markt", "Erzähl mir den Trading Markt"],
    ["Alles gut Bau mir noch ein Kampfjet", "Bau mir noch ein Kampfjet"],
  ];
  for (const [ein, aus] of faelle) assert.equal(R(ein), aus, ein);
});

test("reparieren: lässt normale und lange Sätze in Ruhe", () => {
  for (const s of ["Wie spät ist es?", "Bau mir ein Audi A6", "Sag meiner Frau dass ich sie liebe", "nächster Raum", "USA", "Erstelle mein Morgenbriefing. Hol dir das Wetter, meine offenen Erinnerungen für heute, meine Termine von heute (kalender, falls verbunden), die Nachrichten und den Markt und fasse alles kurz zusammen, so dass ich es beim Kaffee hören kann, danke dir"]) {
    assert.equal(H.reparieren(s).geaendert, false, s);
  }
  assert.equal(R("Ich will nicht mehr"), "Ich will nicht mehr");
});

test("absicht: Absicht, Ziel, Ort, Ansicht", () => {
  assert.deepEqual(H.absicht("zeig mir IKEA in Berlin Lichtenberg"), { absicht: "zeigen", ziel: "IKEA", ort: "Berlin Lichtenberg", ansicht: null, bezug: null });
  assert.equal(H.absicht("zeig mir das IKEA in 3D").ansicht, "3d");
  assert.equal(H.absicht("zeig mir das IKEA in 3D").ziel, "IKEA");
  assert.equal(H.absicht("zeig mir Area 51 im Lagezentrum").ansicht, "lagezentrum");
  const b = H.absicht("bau mir dort eine Brücke");
  assert.equal(b.absicht, "bauen"); assert.equal(b.ziel, "Brücke"); assert.equal(b.bezug, "dort");
  const r = H.absicht("Reißt es IKEA da weg");
  assert.equal(r.absicht, "abreissen"); assert.equal(r.ziel, "IKEA");
  assert.equal(H.absicht("schließ den Globus").absicht, "schliessen");
  assert.equal(H.absicht("wie spät ist es in Dubai").absicht, "frage");
});

test("Zusammenhang: „das / die IKEA in 3D“ meint das Letzte", () => {
  H._zuruecksetzen();
  H.merke("web", "zeig mir IKEA in Berlin Lichtenberg", { answer: "Okay Boss, IKEA. Dossier steht.", actions: ["dossier"] });
  assert.equal(H.aufloesen("zeig mir das in 3D", "web").text, "zeig mir IKEA Berlin Lichtenberg in 3D");
  assert.equal(H.aufloesen("zeig mir das IKEA in 3D", "web").text, "zeig mir IKEA Berlin Lichtenberg in 3D");
  assert.equal(H.aufloesen("zeig es mir auf dem Globus", "web").text, "zeig mir IKEA Berlin Lichtenberg auf dem Globus");
  assert.equal(H.aufloesen("flieg dahin", "web").text, "zeig mir IKEA Berlin Lichtenberg");
  // unbekanntes Ziel bleibt unverändert
  assert.equal(H.aufloesen("zeig mir Paris in 3D", "web"), null);
});

test("Zusammenhang: missglückte Antworten werden nicht gemerkt", () => {
  H._zuruecksetzen();
  H.merke("web", "zeig mir Atlantis", { answer: "„Atlantis“ finde ich auf keiner Karte.", actions: [] });
  assert.equal(H.aufloesen("zeig mir das in 3D", "web"), null);
});

test("Nachfragen nur, wenn etwas fehlt: abgeschnittene Sätze werden ergänzt", () => {
  H._zuruecksetzen();
  const a = H.aufloesen("zeige mir die Wohnung von", "web");
  assert.match(a.antwort, /nur „zeige mir die Wohnung von“ gehört/);
  H.merke("web", "zeige mir die Wohnung von", { answer: a.antwort, actions: [] });
  assert.equal(H.aufloesen("innen", "web").text, "zeige mir die Wohnung von innen");
  const b = H.aufloesen("Zeige mir", "web");
  assert.match(b.antwort, /Was soll ich dir zeigen/);
  assert.equal(H.aufloesen("Area 51", "web").text, "Zeige mir Area 51");
  // ein neuer ganzer Befehl ersetzt den abgeschnittenen
  H.aufloesen("zeig mir", "web");
  assert.equal(H.aufloesen("öffne die Werkstatt", "web"), null);
});

test("Google-Punkt gesetzt, Bauwunsch kommt danach", () => {
  H._zuruecksetzen();
  const a = H.aufloesen("Google Maps habe ich einen Punkt gesetzt", "web");
  assert.match(a.antwort, /Was soll ich dort bauen/);
  const b = H.aufloesen("eine Brücke", "web");
  assert.match(b.text, /Punkt gesetzt, bau mir dort eine Brücke$/);
  // mit Bauwunsch im selben Satz: nichts abfangen
  assert.equal(H.aufloesen("ich habe einen Marker gesetzt, bau mir da eine Brücke", "web"), null);
});

test("nur „Friday“ → Friday ist da, ohne Kartensuche", () => {
  assert.equal(H.aufloesen("Friday", "web").antwort, "Ja, Boss?");
  assert.equal(H.aufloesen("Friday, wie spät ist es", "web"), null);
});

test("keine falschen Nachfragen bei ganzen Sätzen", () => {
  H._zuruecksetzen();
  for (const s of ["zeig es mir", "mach das Licht an", "mach das Licht aus", "was ist das", "was kostet das", "hör auf", "Sag meiner Frau dass ich sie liebe", "nächster Raum", "Nein", "Kuscheln"]) {
    assert.equal(H.aufloesen(H.reparieren(s).text, "web"), null, s);
  }
});

test("zwei Befehle ohne „und“, Ansicht vorne, Ja bleibt Ja", () => {
  assert.equal(R("Startüberwachung zeige mir Infos zu Area Fifty"), "starte Überwachung und zeig mir Infos zu Area 51");
  assert.equal(R("Zeige mir im Lagezentrum Area 51"), "zeig mir Area 51 im Lagezentrum");
  assert.equal(R("Ja mach das"), "Ja mach das");
  assert.equal(R("Nein danke"), "Nein danke");
});

test("Zusammenhang: kurzer Name meint den vollen Namen von eben", () => {
  H._zuruecksetzen();
  H.merke("web", "zeig mir IKEA Lichtenberg im Lagezentrum", { answer: "Okay Boss, IKEA. Dossier steht.", actions: [] });
  assert.equal(H.aufloesen("zeig mir die IKEA in 3D", "web").text, "zeig mir IKEA Lichtenberg in 3D");
});
