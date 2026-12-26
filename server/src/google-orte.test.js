import { test } from "node:test";
import assert from "node:assert/strict";
import zlib from "node:zlib";
import { leseDatei, lese, koordAusUrl, finde, zipDateien } from "./google-orte.js";

const GEO = JSON.stringify({ type: "FeatureCollection", features: [
  { geometry: { type: "Point", coordinates: [13.3777, 52.5163] }, properties: { date: "2024-05-01", google_maps_url: "http://maps.google.com/?cid=1", location: { address: "Pariser Platz, 10117 Berlin", name: "Brandenburger Tor", country_code: "DE" }, Comment: "Mit Oma" } },
  { geometry: { type: "Point", coordinates: [0, 0] }, properties: { google_maps_url: "https://www.google.com/maps/place/X/@52.39,13.06,17z", location: { name: "Sanssouci" } } },
] });
const LABEL = JSON.stringify({ type: "FeatureCollection", features: [{ geometry: { type: "Point", coordinates: [13.2, 52.43] }, properties: { name: "Omas Garten", address: "Am See 3, Berlin" } }] });
const CSV = 'Title,Note,URL,Tags,Comment\n"Café Einstein, Unter den Linden",lecker,https://www.google.com/maps/place/Caf%C3%A9/data=!4m2!3m1!1s0x0:0x1!3d52.517!4d13.389,,\nPizzeria Toni,,https://www.google.com/maps/search/Pizzeria+Toni/,,\n';
const KML = '<?xml version="1.0"?><kml><Document><Placemark><name>Angelplatz</name><description><![CDATA[Beste Stelle]]></description><Point><coordinates>13.75,52.6,0</coordinates></Point></Placemark></Document></kml>';

test("Google Takeout: GeoJSON, markierte Orte, CSV, KML", () => {
  const g = leseDatei("Takeout/Maps (your places)/Saved Places.json", GEO);
  assert.equal(g.length, 2);
  assert.deepEqual([g[0].name, g[0].lat, g[0].lon, g[0].liste, g[0].notiz], ["Brandenburger Tor", 52.5163, 13.3777, "Gespeichert", "Mit Oma"]);
  assert.deepEqual([g[1].lat, g[1].lon], [52.39, 13.06]); // 0,0 ungültig → aus der URL
  const l = leseDatei("Takeout/Maps/My labeled places/Labeled places.json", LABEL);
  assert.deepEqual([l[0].name, l[0].liste, l[0].adresse], ["Omas Garten", "Markiert", "Am See 3, Berlin"]);
  const c = leseDatei("Takeout/Saved/Favoriten.csv", CSV);
  assert.equal(c.length, 2);
  assert.deepEqual([c[0].name, c[0].lat, c[0].lon, c[0].liste], ["Café Einstein, Unter den Linden", 52.517, 13.389, "Favoriten"]);
  assert.equal(c[1].lat, null);
  const k = leseDatei("karte.kml", KML);
  assert.deepEqual([k[0].name, k[0].lat, k[0].lon, k[0].notiz], ["Angelplatz", 52.6, 13.75, "Beste Stelle"]);
});

test("Google Takeout: ZIP wird ausgepackt", () => {
  const eintraege = [["Takeout/Maps (your places)/Saved Places.json", GEO], ["Takeout/Saved/Favoriten.csv", CSV], ["Takeout/archive_browser.html", "<html>"]];
  const lokal = [], zentral = []; let off = 0;
  for (const [name, text] of eintraege) {
    const n = Buffer.from(name), roh = Buffer.from(text), komp = zlib.deflateRawSync(roh);
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(8, 8); h.writeUInt32LE(komp.length, 18); h.writeUInt32LE(roh.length, 22); h.writeUInt16LE(n.length, 26);
    lokal.push(h, n, komp);
    const z = Buffer.alloc(46); z.writeUInt32LE(0x02014b50, 0); z.writeUInt16LE(8, 10); z.writeUInt32LE(komp.length, 20); z.writeUInt32LE(roh.length, 24); z.writeUInt16LE(n.length, 28); z.writeUInt32LE(off, 42);
    zentral.push(z, n);
    off += 30 + n.length + komp.length;
  }
  const zb = Buffer.concat(zentral), e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(eintraege.length, 8); e.writeUInt16LE(eintraege.length, 10); e.writeUInt32LE(zb.length, 12); e.writeUInt32LE(off, 16);
  const zip = Buffer.concat([...lokal, zb, e]);
  assert.equal(zipDateien(zip).length, 2);
  const orte = lese("takeout.zip", zip);
  assert.equal(orte.length, 4);
  assert.ok(orte.some((o) => o.name === "Pizzeria Toni"));
});

test("Google-Orte: Koordinaten aus URLs und Suche nach Namen", () => {
  assert.deepEqual(koordAusUrl("https://maps.google.com/?q=52.5,13.4"), { lat: 52.5, lon: 13.4 });
  assert.equal(koordAusUrl("https://maps.google.com/?cid=123"), null);
  const liste = [{ name: "Omas Garten" }, { name: "Brandenburger Tor" }, { name: "Café Einstein, Unter den Linden" }];
  assert.equal(finde("omas garten", liste)?.name, "Omas Garten");
  assert.equal(finde("meinem gespeicherten Ort Omas Garten", liste)?.name, "Omas Garten");
  assert.equal(finde("cafe einstein unter den", liste)?.name, "Café Einstein, Unter den Linden");
  assert.equal(finde("Hamburg", liste), null);
  assert.equal(finde("hamburg", [{ name: "Hamburg Elbphilharmonie Plaza" }]), null);
  assert.equal(finde("om", liste), null);
});
