import { test } from "node:test";
import assert from "node:assert/strict";
import { ortAusLink, ortAusText, ortVomMac, _setzeHub, _setzeFetch } from "./kartenlink.js";

test("Google-Maps-Links: Pin vor Kartenmitte", () => {
  const u = "https://www.google.com/maps/place/Retsee/@52.5551,13.6243,15z/data=!3m1!4b1!4m6!3m5!1s0x47a84b!8m2!3d52.554284!4d13.629089!16s%2Fg%2F11";
  const o = ortAusLink(u);
  assert.equal(o.lat, 52.554284); assert.equal(o.lon, 13.629089); assert.equal(o.genau, true); assert.equal(o.name, "Retsee");
  const s = ortAusLink("https://www.google.com/maps/search/52.554284,+13.629089?entry=ttu");
  assert.equal(s.lat, 52.554284); assert.equal(s.genau, true);
  const m = ortAusLink("https://www.google.de/maps/@52.5,13.4,14z");
  assert.equal(m.lat, 52.5); assert.equal(m.genau, false);
  assert.equal(ortAusLink("https://maps.apple.com/?ll=52.55,13.62&q=Pin").lat, 52.55);
  assert.equal(ortAusLink("https://www.openstreetmap.org/?mlat=52.55&mlon=13.62#map=16/52.55/13.62").genau, true);
  assert.equal(ortAusLink("https://www.youtube.com/watch?v=x"), null);
});

test("Koordinaten im Satz", () => {
  assert.deepEqual([ortAusText("bau eine Brücke bei 52.554284, 13.629089").lat, ortAusText("bau eine Brücke bei 52.554284, 13.629089").lon], [52.554284, 13.629089]);
  const d = ortAusText(`52°33'15.4"N 13°37'44.7"E`);
  assert.ok(Math.abs(d.lat - 52.55428) < 1e-4 && Math.abs(d.lon - 13.62908) < 1e-4);
  assert.equal(ortAusText("bau mir eine Brücke mit 300 m"), null);
});

test("Karten-Tab am Mac und Kurzlink aus der Zwischenablage", async () => {
  _setzeHub({ isAgentOnline: () => true, sendToAgent: async (a) => (a === "karten_tabs" ? { ok: true, tabs: [{ browser: "Safari", url: "https://www.google.com/maps/place/Retsee/@52.55,13.62,15z/data=!3d52.554284!4d13.629089", titel: "Retsee – Google Maps", vorne: false }] } : { ok: true, text: "" }) });
  const o = await ortVomMac({ nurGenau: true });
  assert.equal(o.lat, 52.554284); assert.equal(o.name, "Retsee"); assert.match(o.quelle, /Google Maps \(Safari\)/);
  _setzeHub({ isAgentOnline: () => true, sendToAgent: async (a) => (a === "karten_tabs" ? { ok: true, tabs: [] } : { ok: true, text: "https://maps.app.goo.gl/abc123" }) });
  _setzeFetch(async () => ({ headers: { get: () => "https://www.google.com/maps/place/X/@1,2,3z/data=!3d52.1!4d13.2" } }));
  const k = await ortVomMac({ nurGenau: true });
  assert.equal(k.lat, 52.1); assert.match(k.quelle, /Zwischenablage/);
  _setzeHub({ isAgentOnline: () => false });
  assert.equal(await ortVomMac(), null);
  _setzeHub(null); _setzeFetch(null);
});

test("Google Maps: Klick auf freie Stelle (Grad/Minuten/Sekunden im Pfad)", () => {
  const o = ortAusLink("https://www.google.de/maps/place/57%C2%B000'00.0%22N+4%C2%B030'00.0%22W/@57,-4.5,15z");
  assert.ok(o && o.genau && Math.abs(o.lat - 57) < 1e-6 && Math.abs(o.lon + 4.5) < 1e-6);
});

test("v11.9.3: Tab mit Pin schlägt alten Tab, der nur einen Ausschnitt zeigt", async () => {
  const tabs = [
    { browser: "Safari", url: "https://www.google.com/maps/@56.5815831,-4.4902359,1375m/data=!3m1!1e3", titel: "Google Maps", vorne: true },
    { browser: "Safari", url: "https://www.google.com/maps/place/52%C2%B022'39.5%22N+13%C2%B002'04.4%22E/@52.3776432,13.0345663,406m", titel: "Google Maps", vorne: false },
  ];
  _setzeHub({ isAgentOnline: () => true, sendToAgent: async (a) => (a === "karten_tabs" ? { ok: true, tabs } : { ok: true, text: "" }) });
  const o = await ortVomMac();
  assert.ok(o.genau && Math.abs(o.lat - 52.3776) < 1e-3);
  // Ohne Pin: Kartenmitte, aber als ungenau markiert
  tabs.pop();
  const m = await ortVomMac();
  assert.equal(m.genau, false); assert.ok(Math.abs(m.lat - 56.58) < 1e-2);
  // Koordinaten aus „Rechtsklick → Koordinaten anklicken“ in der Zwischenablage schlagen den Ausschnitt
  _setzeHub({ isAgentOnline: () => true, sendToAgent: async (a) => (a === "karten_tabs" ? { ok: true, tabs } : { ok: true, text: "52.37765, 13.03457" }) });
  const z = await ortVomMac();
  assert.ok(z.genau && Math.abs(z.lat - 52.37765) < 1e-6); assert.match(z.quelle, /Zwischenablage/);
  _setzeHub(null);
});

test("v13.3.0: Vorne Firefox mit Google Maps → kein alter Safari-Tab (Schottland), sondern ehrlicher Hinweis", async () => {
  const { unlesbarerBrowser } = await import("./kartenlink.js");
  const tabs = [{ browser: "Safari", url: "https://www.google.com/maps/place/56%C2%B034'37.0%22N+4%C2%B028'49.0%22W/@56.57,-4.48,15z", titel: "Google Maps", vorne: true }];
  _setzeHub({ isAgentOnline: () => true, sendToAgent: async (a) => (a === "karten_tabs" ? { ok: true, tabs, erster: "Firefox", ersterTitel: "Google Maps — Mozilla Firefox" } : { ok: true, text: "" }) });
  assert.equal(await ortVomMac(), null);
  assert.equal(unlesbarerBrowser(), "Firefox");
  // Firefox vorne, aber mit etwas anderem: Safari-Karte bleibt gültig
  _setzeHub({ isAgentOnline: () => true, sendToAgent: async (a) => (a === "karten_tabs" ? { ok: true, tabs, erster: "Firefox", ersterTitel: "YouTube — Mozilla Firefox" } : { ok: true, text: "" }) });
  const o = await ortVomMac();
  assert.ok(o && Math.abs(o.lat - 56.5769) < 1e-3); assert.equal(unlesbarerBrowser(), "");
  _setzeHub(null);
});

test("v13.3.0: Tab im vordersten Browser schlägt Tab in einem anderen Browser", async () => {
  const tabs = [
    { browser: "Safari", url: "https://www.google.com/maps/place/A/@56.5,-4.4,15z/data=!3d56.5!4d-4.4", titel: "A", vorne: true },
    { browser: "Google Chrome", url: "https://www.google.com/maps/place/Retsee/@52.55,13.62,15z/data=!3d52.554284!4d13.629089", titel: "Retsee", vorne: true },
  ];
  _setzeHub({ isAgentOnline: () => true, sendToAgent: async (a) => (a === "karten_tabs" ? { ok: true, tabs, erster: "Google Chrome" } : { ok: true, text: "" }) });
  const o = await ortVomMac();
  assert.equal(o.lat, 52.554284);
  _setzeHub(null);
});
