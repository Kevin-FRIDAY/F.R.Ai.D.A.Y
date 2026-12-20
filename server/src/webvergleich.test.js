// Tests für Webseiten lesen und vergleichen (v8.2.0). Ohne Internet: der Abruf wird durch feste Seiten ersetzt.
import { test } from "node:test";
import assert from "node:assert/strict";
import os from "node:os";
import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";

process.env.FRIDAY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "friday-wv-"));
const wv = await import("./webvergleich.js");

const EIGENE = `<!doctype html><html><head><title>Sushi For You – Lieferservice Musterstadt</title>
<meta name="description" content="Frisches Sushi">
<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@type": "Restaurant", name: "Sushi For You", telephone: "+49 40 123456", address: { streetAddress: "Hauptstraße 5", postalCode: "22041", addressLocality: "Hamburg" } })}</script>
</head><body><nav><a href="https://www.lieferando.de/speisekarte/sushiforyou">Auch auf Lieferando</a></nav>
<h2>Maki</h2>
<div class="item"><h3>Lachs Maki (8 Stück)</h3><p>mit frischem Lachs</p><span>5,90 €</span></div>
<div class="item"><h3>Gurken Maki 8 Stk.</h3><span>4,50 €</span></div>
<div class="item"><h3>Avocado Maki</h3><span>4,90 €</span></div>
<h2>Vorspeisen</h2>
<li>Edamame ........ 4,90 €</li>
<li>Miso Suppe 3,50 €</li>
<p>Mindestbestellwert 15,00 €</p><p>Lieferkosten 2,00 €</p>
<p>Telefon: 040 123456</p>
</body></html>`;

const LIEFERANDO = `<!doctype html><html><head><title>Sushi For You | Lieferando.de</title>
<script type="application/ld+json">${JSON.stringify({ "@type": "Restaurant", name: "Sushi For You", telephone: "040 999999", address: { streetAddress: "Hauptstraße 5", postalCode: "22041", addressLocality: "Hamburg" } })}</script></head>
<body><section><h3>Lachs Maki 8 Stück</h3><p>Lachs, Reis</p><div>6,90 €</div></section>
<section><h3>Gurken Maki (8 Stk.)</h3><div>4,50 €</div></section>
<section><h3>Edamame</h3><p>gesalzen</p><div>5,90 €</div></section>
<section><h3>Miso Suppe</h3><div>3,90 €</div></section>
<section><h3>Mango Lassi</h3><div>3,50 €</div></section>
<p>Mindestbestellwert 20,00 €</p><p>Liefergebühr 2,00 €</p></body></html>`;

const SUCHE = `<html><body><a class="result__a" href="//duckduckgo.com/l/?uddg=${encodeURIComponent("https://www.lieferando.de/speisekarte/sushiforyou")}">Sushi For You</a></body></html>`;

function antwort(status, body, headers = {}) {
  const r = Readable.from([Buffer.from(body)]);
  r.statusCode = status;
  r.headers = { "content-type": "text/html; charset=utf-8", ...headers };
  return r;
}
const abgerufen = [];
wv._setzeAbruf(async (url) => {
  abgerufen.push(url);
  const u = new URL(url);
  if (u.hostname === "sushiforyou.de") return antwort(301, "", { location: "https://www.sushiforyou.de/" });
  if (u.hostname === "www.sushiforyou.de") return antwort(200, EIGENE);
  if (u.hostname === "www.lieferando.de") return antwort(200, LIEFERANDO);
  if (u.hostname === "html.duckduckgo.com") return antwort(200, SUCHE);
  if (u.hostname === "ohne-link.de") return antwort(200, "<html><body><h3>Edamame</h3><span>4,90 €</span></body></html>");
  return antwort(404, "nicht da");
});

test("erkennt Kevins Satz als Vergleich mit Lieferando", () => {
  const t = "öffne sushiforyou.de und Lieferando Sushiforyou und vergleiche mal die Preise und alles und ob es so Unstimmigkeiten gibt";
  assert.deepEqual(wv.erkenne(t), { art: "vergleich" });
  assert.equal(wv.plattformZiele(t, wv.domainsIn(t))[0].name, "Sushiforyou");
  assert.equal(wv.erkenne("öffne YouTube"), null);
  assert.equal(wv.erkenne("wie wird das Wetter morgen"), null);
  assert.deepEqual(wv.erkenne("lies mir sushiforyou.de vor"), { art: "lesen" });
});

test("Preise aus dem Seitentext (Name über dem Preis und in einer Zeile)", () => {
  const l = wv.leseHtml(EIGENE, "https://www.sushiforyou.de/");
  const p = Object.fromEntries(l.preise.map((x) => [x.name, x.preis]));
  assert.equal(p["Lachs Maki (8 Stück)"], 5.9);
  assert.equal(p.Edamame, 4.9);
  assert.equal(p["Miso Suppe"], 3.5);
  assert.ok(!l.preise.some((x) => /mindest|liefer/i.test(x.name)), "Liefer-Infos sind keine Gerichte");
  assert.equal(l.info.mindestbestellwert, 15);
  assert.equal(l.info.lieferkosten, 2);
  assert.equal(l.info.telefon, "+49 40 123456");
});

test("Preise aus eingebetteten Daten (JSON-LD-Speisekarte, Lieferando-Cent)", () => {
  const ld = { "@type": "Menu", hasMenuSection: [{ "@type": "MenuSection", name: "Nigiri", hasMenuItem: [{ "@type": "MenuItem", name: "Lachs Nigiri", offers: { "@type": "Offer", price: "3.20" } }] }] };
  const l = wv.leseHtml(`<script type="application/ld+json">${JSON.stringify(ld)}</script><p>x</p>`, "https://beispiel.de/");
  assert.deepEqual(l.preise.map((x) => [x.name, x.preis, x.kategorie]), [["Lachs Nigiri", 3.2, "Nigiri"]]);
  const next = { props: { menu: [{ name: "Edamame", variations: [{ prices: { delivery: 690 } }] }] } };
  const l2 = wv.leseHtml(`<script id="__NEXT_DATA__" type="application/json">${JSON.stringify(next)}</script>`, "https://www.lieferando.de/speisekarte/x");
  assert.equal(l2.preise[0].preis, 6.9);
});

test("ganzer Ablauf: eigene Seite lesen, Lieferando-Link finden, vergleichen", async () => {
  abgerufen.length = 0;
  const erg = await wv.webVergleich({ text: "öffne sushiforyou.de und Lieferando Sushiforyou und vergleiche die Preise" });
  assert.equal(erg.art, "vergleich");
  assert.equal(erg.seiten.length, 2);
  assert.ok(erg.seiten.every((s) => s.ok));
  assert.equal(erg.seiten[1].anzeige, "Lieferando");
  assert.match(erg.seiten[1].gefundenUeber, /Link auf/);
  assert.ok(!abgerufen.some((u) => u.includes("duckduckgo")), "Link von der eigenen Seite reicht, keine Suche nötig");
  const v = erg.vergleich;
  assert.equal(v.gemeinsam, 4); // Lachs Maki, Gurken Maki, Edamame, Miso Suppe
  assert.deepEqual(v.unterschiedlich.map((z) => z.name).sort(), ["Edamame", "Lachs Maki (8 Stück)", "Miso Suppe"].sort());
  assert.deepEqual(v.nurBei[0].map((x) => x.name), ["Avocado Maki"]);
  assert.deepEqual(v.nurBei[1].map((x) => x.name), ["Mango Lassi"]);
  assert.ok(v.abweichungen.some((a) => a.art === "telefon"));
  assert.ok(v.abweichungen.some((a) => a.art === "mindestbestellwert"));
  assert.ok(!v.abweichungen.some((a) => a.art === "lieferkosten" || a.art === "adresse"));
  assert.ok(v.aufschlag.prozent > 0);
  assert.match(erg.ansage, /teurer/);
  assert.match(erg.ansage, /Telefonnummer/);
  // gespeichert + wieder ladbar
  assert.equal(wv.lade(erg.id).id, erg.id);
  assert.equal(wv.liste()[0].id, erg.id);
});

test("ohne Link auf der Seite: Lieferando über die Websuche", async () => {
  const erg = await wv.webVergleich({ seiten: ["ohne-link.de", "Lieferando Sushiforyou"] });
  assert.equal(erg.seiten[1].url, "https://www.lieferando.de/speisekarte/sushiforyou");
  assert.equal(erg.seiten[1].gefundenUeber, "Websuche");
  assert.equal(erg.vergleich.unterschiedlich[0].name, "Edamame");
});

test("Sprachbefehl liefert Antwort + Fenster-Aktion und öffnet am Mac", async () => {
  const geoeffnet = [];
  const r = await wv.quickCommand("öffne sushiforyou.de und Lieferando Sushiforyou und vergleiche mal die Preise", { oeffneAmMac: async (u) => geoeffnet.push(u) });
  assert.ok(r.answer.length > 40);
  assert.match(r.actions[0], /^webvergleich:wv-/);
  assert.equal(geoeffnet.length, 2);
  assert.equal(await wv.quickCommand("öffne YouTube"), null);
});

test("private Adressen werden nicht abgerufen", async () => {
  for (const u of ["http://localhost:3000/", "http://192.168.1.10/", "http://10.0.0.1/", "http://macbook.ts.net/", "file:///etc/passwd", "http://user:pw@beispiel.de/"]) {
    assert.equal(wv.pruefeAdresse(u).ok, false, u);
  }
  assert.equal(wv.pruefeAdresse("https://sushiforyou.de/").ok, true);
});

test("nicht erreichbare Seite wird ehrlich gemeldet", async () => {
  const erg = await wv.webVergleich({ seiten: ["gibtsnicht.de", "sushiforyou.de"] });
  assert.equal(erg.seiten[0].ok, false);
  assert.match(erg.ansage, /gibtsnicht\.de konnte ich nicht lesen/);
});

test("Claude-Kurzfassung enthält Unterschiede, aber keine Riesenliste", async () => {
  const erg = await wv.webVergleich({ seiten: ["sushiforyou.de", "Lieferando Sushiforyou"] });
  const k = wv.fuerClaude(erg);
  assert.equal(k.gemeinsame_angebote, 4);
  assert.ok(k.preisunterschiede.length <= 40);
  assert.ok(k.weitere_abweichungen.length >= 1);
  assert.ok(JSON.stringify(k).length < 20000);
});
