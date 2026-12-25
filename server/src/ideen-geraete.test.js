// v13.10.0 Ideen-Tresor Teil 6: Shelly, MQTT, Paperless, Bild-KI, Brief-Scanner.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import net from "node:net";
process.env.FRIDAY_DATA_DIR ||= fs.mkdtempSync(path.join(os.tmpdir(), "ideen6-"));
process.env.FRIDAY_ARCHIV_DIR ||= fs.mkdtempSync(path.join(os.tmpdir(), "archiv6-"));
const H = await import("./ideen-hilfe.js");
const IB = await import("./ideen-bau.js");
const SH = await import("./shelly.js");
const MQ = await import("./mqtt.js");
const PL = await import("./paperless.js");
const BK = await import("./bildki.js");
const BS = await import("./briefscanner.js");
const store = await import("./store.js");
const frag = async (s) => (await IB.quickCommand(s)) || { answer: null, actions: [] };

test("Shelly: anlegen, messen (Gen2), Stromfresser, schalten, Gen1-Ersatz", async () => {
  const geschaltet = [];
  H.setzeFetch(async (url) => {
    if (url.includes("192.168.1.50/rpc/Switch.GetStatus")) return { output: true, apower: 143.6, aenergy: { total: 12345 } };
    if (url.includes("192.168.1.51/rpc/")) throw new Error("404");
    if (url.includes("192.168.1.51/status")) return { relays: [{ ison: true }], meters: [{ power: 1800, total: 600000 }] };
    if (url.includes("Switch.Set")) { geschaltet.push(url); return { was_on: true }; }
    throw new Error("unbekannt " + url);
  });
  assert.match((await IB.quickCommand("Shelly PC ist 192.168.1.50")).answer, /„PC“ gespeichert. Gerade an, 144 Watt/);
  await IB.quickCommand("Shelly Waschmaschine ist 192.168.1.51");
  assert.equal(SH.geraete().length, 2);
  assert.match((await frag("Wie viel Strom zieht der PC")).answer, /PC: 144 Watt, bisher 12,3 Kilowattstunden/);
  assert.match((await frag("Zeig mir die Stromfresser")).answer, /zusammen 1\.944 Watt: Waschmaschine 1\.800 Watt und PC 144 Watt/);
  assert.match((await frag("Schalte den PC aus")).answer, /PC ist aus/);
  assert.match(geschaltet[0], /on=false/);
  H.setzeFetch(null);
});

test("MQTT: Pakete bauen und zerlegen, Werte verstehen", () => {
  const c = MQ.connectPaket({ clientId: "t", user: "u", pass: "p" });
  assert.equal(c[0], 0x10);
  assert.equal(c[9], 0xc2); // Benutzer + Passwort + clean session
  const s = MQ.subscribePaket(["#"]);
  assert.equal(s[0], 0x82);
  const thema = Buffer.from("zigbee2mqtt/keller"), wert = Buffer.from('{"temperature":14.5,"humidity":71}');
  const pub = Buffer.concat([Buffer.from([0x30, 2 + thema.length + wert.length, 0, thema.length]), thema, wert]);
  const { pakete, rest } = MQ.zerlege(Buffer.concat([Buffer.from([0x20, 2, 0, 0]), pub, Buffer.from([0x30])]));
  assert.deepEqual(pakete.map((p) => p.typ), [2, 3]);
  assert.equal(pakete[1].thema, "zigbee2mqtt/keller");
  assert.equal(rest.length, 1);
  MQ.merke(pakete[1].thema, pakete[1].wert);
  assert.equal(MQ.groesse('{"temperature":14.5}', "temp"), 14.5);
  assert.match(MQ.antwort("wie warm ist es im keller"), /keller: 14,5 Grad/);
  assert.match(MQ.antwort("wie feucht ist es im keller"), /71 Prozent Luftfeuchte/);
});

test("MQTT: echter Mini-Broker – Verbindung prüfen", async () => {
  const srv = net.createServer((s) => s.on("data", (d) => { if (d[0] === 0x10) s.write(Buffer.from([0x20, 2, 0, 0])); }));
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  const r = await MQ.einrichten({ broker: `127.0.0.1:${srv.address().port}` });
  assert.equal(r.ok, true, r.error);
  MQ.vergessen();
  srv.close();
});

test("Paperless: Suchbegriff, Suche mit Token", async () => {
  assert.equal(PL.suchbegriff("zeig mir die letzte stromrechnung"), "stromrechnung");
  const V = await import("./verbindungen.js");
  V.set("paperless", { url: "http://127.0.0.1:8000/", token: "abc" });
  H.setzeFetch(async (url, o) => { assert.equal(o.headers.authorization, "Token abc"); assert.match(url, /query=stromrechnung/); return { results: [{ id: 7, title: "Stromrechnung März", created: "2026-03-14" }] }; });
  assert.match((await frag("Zeig mir die letzte Stromrechnung")).answer, /Stromrechnung März vom 14\. März 2026/);
  H.setzeFetch(null);
});

test("Bild-KI: ohne Verbindung nichts, mit Verbindung Bild im Archiv", async () => {
  assert.equal((await frag("Mal mir einen Drachen über Hamburg")).answer, null);
  const V = await import("./verbindungen.js");
  V.set("bildki", { url: "http://127.0.0.1:7860" });
  H.setzeFetch(async (url, o) => { assert.match(url, /txt2img/); assert.match(JSON.parse(o.body).prompt, /Drachen über Hamburg/); return { images: [Buffer.from("PNG").toString("base64")] }; });
  const r = await frag("Mal mir einen Drachen über Hamburg");
  assert.match(r.answer, /Fertig gemalt: „Drachen über Hamburg“/);
  const ordner = path.join(process.env.FRIDAY_ARCHIV_DIR, "Bilder", String(new Date().getFullYear()));
  assert.equal(fs.readdirSync(ordner).length, 1);
  assert.equal((await frag("Mal mir einen Plan für die Woche")).answer, null);
  H.setzeFetch(null);
});

test("Brief-Scanner: JSON lesen, ablegen, Frist-Erinnerung, Fristen-Frage, erledigt", async () => {
  BS.setzeDenker(async ({ image, system }) => { assert.ok(image.data && /JSON/.test(system)); return { ok: true, text: 'Hier: {"absender":"Finanzamt Berlin","betreff":"Einkommensteuerbescheid 2025","datum":"2026-12-20","frist":"2027-01-20","betrag":312.5,"art":"bescheid","zusammenfassung":"Du musst 312,50 Euro nachzahlen.","zutun":"Bis zur Frist überweisen oder Einspruch einlegen."}' }; });
  const r = await IB.bildBefehl("Scan den Brief", { data: Buffer.from("JPG").toString("base64"), mediaType: "image/jpeg" });
  assert.match(r.answer, /Brief von Finanzamt Berlin: Einkommensteuerbescheid 2025.*312,50 Euro.*Frist: 20\. Januar 2027/);
  assert.ok(store.getReminders().some((x) => /Frist in 3 Tagen: Einkommensteuerbescheid/.test(x.text)));
  assert.match((await frag("Welche Fristen habe ich?")).answer, /Einkommensteuerbescheid 2025 \(Finanzamt Berlin\) bis 20\. Januar 2027/);
  assert.match((await frag("Brief vom Finanzamt ist erledigt")).answer, /Erledigt/);
  assert.equal(store.getReminders().some((x) => /Einkommensteuerbescheid/.test(x.text)), false);
  assert.equal(await IB.bildBefehl("Was ist auf dem Foto?", { data: "x" }), null);
  assert.equal(BS.lesenJson("kein json"), null);
});
