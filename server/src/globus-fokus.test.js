// v5.9.0 Ein Globus: Überwachung, Ebenen, Satellitenbilder mit Aufnahmedatum, offizielle Dokumente.
import { test } from "node:test";
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import fs from "node:fs";

process.env.FRIDAY_DATA_DIR ||= fs.mkdtempSync(path.join(os.tmpdir(), "fokus-"));
const W = await import("./wayback.js");
const A = await import("./amtsdokumente.js");
const F = await import("./globus-fokus.js");

// ---------------------------------------------------------------- Wayback (Satellitenbilder)
const KONFIG = {
  "10": { itemTitle: "World Imagery (Wayback 2026-11-18)", itemURL: "https://wb/tile/10/{level}/{row}/{col}", metadataLayerUrl: "https://meta/r11/MapServer" },
  "9": { itemTitle: "World Imagery (Wayback 2026-10-29)", itemURL: "https://wb/tile/9/{level}/{row}/{col}", metadataLayerUrl: "https://meta/r10/MapServer" },
  "8": { itemTitle: "World Imagery (Wayback 2025-06-01)", itemURL: "https://wb/tile/8/{level}/{row}/{col}", metadataLayerUrl: "https://meta/r05/MapServer" },
  "7": { itemTitle: "World Imagery (Wayback 2023-01-10)", itemURL: "https://wb/tile/7/{level}/{row}/{col}", metadataLayerUrl: "https://meta/r01/MapServer" },
};
const AUFNAHME = { r11: "20250226", r10: "20250226", r05: "20230831", r01: "20210412" };
function waybackFetch(url) {
  if (url.includes("waybackconfig")) return Promise.resolve({ ok: true, json: async () => KONFIG });
  const r = url.match(/meta\/(r\d+)\//)?.[1];
  if (r) return Promise.resolve({ ok: true, json: async () => ({ results: [{ attributes: { SRC_DATE: AUFNAHME[r], SRC_RES: "0.3048", NICE_DESC: "VGIN", NICE_NAME: "Virginia" } }] }) });
  return Promise.resolve({ ok: false, status: 404, json: async () => ({}) });
}

test("Wayback: neuestes Bild + älteres Vergleichsbild mit echtem Aufnahmedatum", async () => {
  W.setzeFetch(waybackFetch);
  const b = await W.bilderAmOrt(38.8719, -77.0563);
  assert.equal(b.neu.datum, "2025-02-26");
  assert.equal(b.neu.aufloesungM, 0.3);
  assert.equal(b.neu.kachel, "https://wb/tile/10/{z}/{y}/{x}", "neuester Bildstand mit diesem Aufnahmetag");
  assert.equal(b.vergleich.datum, "2023-08-31", "Bildstand 9 hat dieselbe Aufnahme → übersprungen");
  assert.deepEqual(b.alle.map((x) => x.datum), ["2025-02-26", "2023-08-31", "2021-04-12"]);
  const alt = await W.bilderAmOrt(38.8719, -77.0563, { tage: 5 * 365 });
  assert.equal(alt.vergleich.datum, "2021-04-12", "Wunschzeit vor 5 Jahren → passendste ältere Aufnahme");
  assert.match(W.bilderSatz(b), /26\. Februar 2025.*31\. August 2023/);
  assert.match(W.bilderSatz(await W.bilderAmOrt(38.8719, -77.0563, { tage: 21 }), { tage: 21 }), /nächstliegende/, "vor 3 Wochen gibt es nicht → ehrlich sagen");
  assert.match(W.bilderSatz({ neu: null }), /finde ich hier gerade nicht/);
  await assert.rejects(W.bilderAmOrt("x", 1), /Ungültiger Ort/);
  W.setzeFetch(null);
});

test("Wayback: Datum und Alter in Worten", () => {
  assert.equal(W.datumSprech("2025-02-26"), "26. Februar 2025");
  const jetzt = Date.parse("2026-12-12");
  assert.equal(W.alterSprech("2026-11-21", jetzt), "vor 3 Wochen");
  assert.equal(W.alterSprech("2025-02-26", jetzt), "vor 2 Jahren");
  assert.equal(W.alterSprech("2026-12-10", jetzt), "vor 2 Tagen");
});

// ---------------------------------------------------------------- Offizielle Dokumente
const GG = `<html><body>
<div class="jnnorm" id="a" title="Gliederung"><div class="jnheader"><h2><span>I.</span><br /><span>Die Grundrechte</span></h2></div></div>
<div class="jnnorm" id="b" title="Einzelnorm"><div class="jnheader"><h3><span class="jnenbez">Art 1</span>&#160;<span class="jnentitel"></span></h3> </div>
<div><div class="jnhtml"><div><div class="jurAbsatz">(1) Die W&#252;rde des Menschen ist unantastbar.</div><div class="jurAbsatz">(2) Das Deutsche Volk bekennt sich darum zu Menschenrechten.</div></div></div></div></div>
<div class="jnnorm" id="c" title="Einzelnorm"><div class="jnheader"><h3><span class="jnenbez">Art 5</span>&#160;<span class="jnentitel"></span></h3> </div>
<div><div class="jnhtml"><div><div class="jurAbsatz">(1) Jeder hat das Recht, seine Meinung frei zu &#228;u&#223;ern. Die Pressefreiheit wird gew&#228;hrleistet. Eine Zensur findet nicht statt.</div></div></div></div></div>
<div class="jnnorm" id="d" title="Einzelnorm"><div class="jnheader"><h3><span class="jnenbez">Art 10</span>&#160;<span class="jnentitel"></span></h3> </div>
<div><div class="jnhtml"><div><div class="jurAbsatz">(1) Das Briefgeheimnis sowie das Post- und Fernmeldegeheimnis sind unverletzlich.</div></div></div></div></div>
</body></html>`;
const latin1 = (s) => { const b = Buffer.from(s, "latin1"); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
let dokAbrufe = 0;
function dokFetch(url) {
  dokAbrufe++;
  if (url === "https://www.gesetze-im-internet.de/gg/") return Promise.resolve({ ok: true, arrayBuffer: async () => latin1('<a href="BJNR000010949.html">Gesamt</a>') });
  if (url.endsWith("/gg/BJNR000010949.html")) return Promise.resolve({ ok: true, arrayBuffer: async () => latin1(GG) });
  if (url.includes("en.wikisource.org/w/api.php") && url.includes("Constitution")) {
    return Promise.resolve({ ok: true, text: async () => JSON.stringify({ parse: { text: '<div class="ws-noexport">Kopf</div><h2>Preamble</h2><p>We the People of the United States, in Order to form a more perfect Union …</p><h3>Article. I.</h3><p>All legislative Powers herein granted shall be vested in a Congress.</p><h3>Article. II.</h3><p>The executive Power shall be vested in a President.</p>' } }) });
  }
  return Promise.resolve({ ok: false, status: 404 });
}

test("Dokumente: gesetze-im-internet.de zerlegen (Artikel, Absätze, Umlaute, Gliederung)", () => {
  const a = A.parseGii(GG);
  assert.equal(a.length, 3);
  assert.equal(a[0].nr, "Art 1");
  assert.equal(a[0].gliederung, "I. – Die Grundrechte");
  assert.deepEqual(a[0].text, ["(1) Die Würde des Menschen ist unantastbar.", "(2) Das Deutsche Volk bekennt sich darum zu Menschenrechten."]);
  assert.match(a[1].text[0], /äußern/);
});

test("Dokumente: Wikisource zerlegen ohne Kopfzeilen", () => {
  const a = A.parseWikisource('<div class="ws-noexport">Kopf</div><h2>Preamble</h2><p>We the People</p><h3>Article. I.<span>[edit]</span></h3><p>Section 1</p>');
  assert.deepEqual(a.map((x) => x.nr), ["Preamble", "Article. I."]);
  assert.equal(a[1].text[0], "Section 1");
});

test("Dokumente: Suche nach Artikel und nach Wort", async () => {
  A.setzeFetch(dokFetch);
  const d = await A.lade("gg", { frisch: true });
  assert.equal(A.suche(d, { nummer: "5" }).abschnitt, 1);
  assert.equal(A.suche(d, { nummer: "99" }), null);
  const w = A.suche(d, { wort: "Pressefreiheit" });
  assert.deepEqual([w.abschnitt, w.absatz, w.markiere, w.treffer], [1, 0, "pressefreiheit", 1]);
  const us = await A.lade("us-verfassung", { frisch: true });
  assert.equal(A.suche(us, { nummer: "2" }).abschnitt, 2, "Article II über römische Zahl");
  assert.equal(A.roemisch(14), "XIV");
});

test("Dokumente per Sprache: Aktenschrank, Artikel, Suchwort, Folgefrage, schließen", async () => {
  A.setzeFetch(dokFetch); A.vergiss();
  const k = await A.quickCommand("Friday, zeig mir offizielle Dokumente", "d");
  assert.deepEqual(k.actions, ["weltgeschehen", "dok:katalog", "zuhoeren"]);
  const g = await A.quickCommand("das Grundgesetz", "d");
  assert.ok(g.actions.includes("dok:zeige:gg|0||"), "nach der Frage reicht der Name");
  const a5 = await A.quickCommand("zeig mir Artikel 5", "d");
  assert.match(a5.answer, /^Grundgesetz, Artikel 5\. Ich hab die Stelle markiert: \(1\) Jeder hat das Recht/);
  assert.ok(a5.actions.includes("dok:zeige:gg|1||"));
  const s = await A.quickCommand("such nach Fernmeldegeheimnis", "d");
  assert.ok(s.actions.includes("dok:zeige:gg|2|0|fernmeldegeheimnis"), s.actions.join());
  assert.match(s.answer, /Briefgeheimnis/);
  const direkt = await A.quickCommand("zeig mir im Grundgesetz Artikel eins", "andere");
  assert.match(direkt.answer, /Würde des Menschen/);
  assert.equal(await A.quickCommand("wie spät ist es", "frisch"), null);
  assert.equal(await A.quickCommand("Artikel 5", "frisch"), null, "ohne offenes Dokument nicht wegschnappen");
  assert.deepEqual((await A.quickCommand("Dokumente zu", "d")).actions, ["dok:zu"]);
  A.vergiss(); A.setzeFetch(null);
});

// ---------------------------------------------------------------- Überwachung + Ebenen (Sprache)
test("Überwachung: Start-Spruch, Nein beendet, Befehle bleiben frei", async () => {
  F.vergiss();
  for (const t of ["Friday, starte Überwachung", "Überwachung starten", "starte den Überwachungsmodus", "wechsel in den Überwachungsmodus", "Überwachung an"]) {
    const u = await F.quickCommand(t, "u");
    assert.match(u.answer, /versteckt sich niemand/, t);
    assert.deepEqual(u.actions, ["weltgeschehen", "fokus:ueberwachung", "zuhoeren"], t);
  }
  assert.deepEqual((await F.quickCommand("nein danke", "u")).actions, ["fokus:aus"]);
  assert.equal(await F.quickCommand("zeig mir Area 51", "u"), null, "nach dem Ende kein Ortswunsch mehr");
});

test("Überwachung: Ortswörter erkennen, Friday-Befehle nicht", () => {
  const { ortAus, tageAus } = F._intern;
  assert.equal(ortAus("zeig mir area 51"), "area 51");
  assert.equal(ortAus("das pentagon"), "das pentagon");
  assert.equal(ortAus("zeig mir den eiffelturm bitte"), "den eiffelturm");
  assert.equal(ortAus("zeig mir meine termine"), null);
  assert.equal(ortAus("zeig mir die schiffe"), null);
  assert.equal(ortAus("wie ist das wetter"), null);
  assert.equal(tageAus("wie sah es vor 3 wochen aus"), 21);
  assert.equal(tageAus("vor einem monat"), 30);
  assert.equal(tageAus("und vor zwei jahren"), 730);
});

test("Überwachung: Vergleich ohne Ort fragt nach dem Ort", async () => {
  F.vergiss();
  await F.quickCommand("starte Überwachung", "v");
  const r = await F.quickCommand("wie sah es vor 3 Wochen aus", "v");
  assert.match(r.answer, /zuerst einen Ort/);
  F.vergiss();
});

test("Bekannte Orte werden eindeutig gesucht (Pentagon nicht in Brüssel)", async () => {
  const { eindeutig } = await import("./globus-fokus.js");
  assert.equal(eindeutig("pentagon"), "The Pentagon, Arlington");
  assert.equal(eindeutig("Fort Knox"), "Fort Knox Bullion Depository");
  assert.equal(eindeutig("Hamburger Hafen"), "Hamburger Hafen");
});

// ---------------------------------------------------------------- v5.9.1: Dokumente zu Orten
function miniPdf(seiten) {
  // Kleines, gültiges PDF mit einer Textzeile je Seite (Helvetica).
  const objs = [];
  const kids = seiten.map((_, i) => `${3 + i * 2} 0 R`).join(" ");
  objs.push("<< /Type /Catalog /Pages 2 0 R >>");
  objs.push(`<< /Type /Pages /Kids [${kids}] /Count ${seiten.length} >>`);
  const fontNr = 3 + seiten.length * 2;
  seiten.forEach((t, i) => {
    const strom = `BT /F1 12 Tf 72 720 Td (${t}) Tj ET`;
    objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${fontNr} 0 R >> >> /Contents ${4 + i * 2} 0 R >>`);
    objs.push(`<< /Length ${strom.length} >>\nstream\n${strom}\nendstream`);
  });
  objs.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  let out = "%PDF-1.4\n";
  const off = [];
  objs.forEach((o, i) => { off.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${off.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new TextEncoder().encode(out);
}

test("Akten zu Orten: nur echte Einträge, richtige Stelle", () => {
  assert.deepEqual(A.aktenZumOrt("Area 51").map((a) => a.id), ["cia-u2-kap2", "cia-u2-kap6"]);
  assert.deepEqual(A.aktenZumOrt("das World Trade Center").map((a) => [a.id, a.wort]), [["911-kap1", "North Tower"]]);
  assert.equal(A.aktenZumOrt("Pentagon")[0].wort, "crashed into the Pentagon");
  assert.deepEqual(A.aktenZumOrt("Eiffelturm"), [], "keine erfundenen Akten");
});

test("PDF-Akte: Seiten werden Abschnitte, Suche findet die Stelle", async () => {
  const abschnitte = await A.parsePdf(miniPdf(["Searching for a site", "They spotted an airstrip by Groom Lake"]));
  assert.equal(abschnitte.length, 2);
  assert.equal(abschnitte[1].nr, "Seite 2");
  const f = A.suche({ abschnitte }, { wort: "groom lake" });
  assert.equal(f.abschnitt, 1);
  assert.deepEqual(A.pdfAbsaetze("Lock-\nheed employees\nmoved.\n\nNew para"), ["Lockheed employees moved.", "New para"]);
});

test("HTML-Akte: Tabellenzeilen (Goldbericht) werden lesbar", () => {
  const a = A.parseHtml("<h2>Mint-Held Gold - Deep Storage</h2><table><tr><th>Location</th><th>Fine Troy Ounces</th></tr><tr><td>Fort Knox, KY</td><td>147,341,858.382</td></tr></table><footer><p>x</p></footer>");
  assert.equal(a[0].nr, "Mint-Held Gold - Deep Storage");
  assert.deepEqual(a[0].text, ["Location · Fine Troy Ounces", "Fort Knox, KY · 147,341,858.382"]);
});

test("Ein Satz: „Zeig mir offizielle Dokumente zur Area 51“ → Globus + Akten, Gesetze-Schrank bleibt zu", async () => {
  F.vergiss(); A.vergiss();
  assert.equal(await A.quickCommand("Friday, zeig mir offizielle Dokumente zur Area 51", "t1"), null, "nicht der Aktenschrank");
  assert.match("zeig mir offizielle dokumente zum world trade center", F.DOK_ORT);
  assert.match("zeig mir die akten über das pentagon", F.DOK_ORT);
  assert.doesNotMatch("zeig mir offizielle dokumente", F.DOK_ORT);
});

test("Übersetzen + Blättern per Sprache, nur wenn ein Dokument offen ist", async () => {
  A.vergiss();
  assert.equal(await A.quickCommand("Friday, übersetz mir das", "t2"), null, "ohne Dokument geht es normal weiter");
  assert.equal(await A.quickCommand("zeig mir Seite 6", "t2"), null);
  A.merkeOffen("t2", "911-kap1");
  const q = (s) => A.quickCommand(s, "t2").then((r) => r?.actions);
  assert.deepEqual(await q("Friday übersetzt mir das"), ["dok:uebersetzen"]);
  assert.deepEqual(await q("übersetze mir das bitte auf Deutsch"), ["dok:uebersetzen"]);
  assert.deepEqual(await q("auf Deutsch bitte"), ["dok:uebersetzen"]);
  assert.deepEqual(await q("zeig mir das Original"), ["dok:original"]);
  assert.deepEqual(await q("immer auf Deutsch"), ["dok:deutsch:immer"]);
  assert.deepEqual(await q("Friday, zeig mir Seite 6"), ["dok:seite:6"]);
  assert.deepEqual(await q("Seite neun"), ["dok:seite:9"]);
  assert.deepEqual(await q("geh auf Seite 1"), ["dok:seite:1"]);
  assert.deepEqual(await q("nächste Seite"), ["dok:seite:+1"]);
  assert.deepEqual(await q("blätter weiter"), ["dok:seite:+1"]);
  assert.deepEqual(await q("eine Seite zurück"), ["dok:seite:-1"]);
  assert.deepEqual(await q("letzte Seite"), ["dok:seite:ende"]);
  assert.equal(await q("nächste Akte"), undefined, "nur eine Akte offen: kein Akten-Wechsel");
  A.vergiss();
});

test("v9.5.0: Akten wechseln per Sprache, wenn mehrere Akten zum Ort offen sind", async () => {
  A.vergiss();
  A.merkeOffen("t3", "cia-u2-kap2", 2);
  const q = (s) => A.quickCommand(s, "t3").then((r) => r?.actions);
  assert.deepEqual(await q("Friday, nächste Akte"), ["dok:akte:+1"]);
  assert.deepEqual(await q("zeig mir die andere Akte"), ["dok:akte:+1"]);
  assert.deepEqual(await q("vorherige Akte"), ["dok:akte:-1"]);
  assert.deepEqual(await q("Akte 2"), ["dok:akte:2"]);
  assert.deepEqual(await q("zeig mir die zweite Akte"), ["dok:akte:2"]);
  assert.deepEqual(await q("die erste Akte"), ["dok:akte:1"]);
  assert.deepEqual(await q("nächste Seite"), ["dok:seite:+1"], "Blättern geht weiter");
  A.vergiss();
});

test("v9.5.0: Area 51 – Globus fliegt sofort hin, Friday erklärt die Akten", async () => {
  F.vergiss(); A.vergiss();
  const alt = globalThis.fetch;
  globalThis.fetch = () => new Promise(() => {}); // Dienste hängen: Antwort darf trotzdem nicht warten
  try {
    const t0 = Date.now();
    const r = await F.quickCommand("Friday, zeig mir offizielle Dokumente zur Area 51", "t4");
    assert.ok(Date.now() - t0 < 4000, `zu langsam: ${Date.now() - t0} ms`);
    assert.ok(r.actions.includes("fokus:hin:37.235|-115.8111|Area 51"), r.actions.join(" "));
    assert.ok(r.actions.some((a) => a.startsWith("dok:ort:cia-u2-kap2")));
    assert.match(r.answer, /zwei echte, öffentliche Akten/);
    assert.match(r.answer, /Groom Lake/);
    assert.match(r.answer, /nächste Akte/);
  } finally { globalThis.fetch = alt; F.vergiss(); A.vergiss(); }
});

test("Übersetzer: nur Fremdsprachiges, Zwischenspeicher, Deutsch bleibt", async () => {
  let aufrufe = 0;
  A.setzeUebersetzer(async (texte) => { aufrufe++; return texte.map((t) => `DE:${t}`); });
  const r = await A.uebersetze(["The North Tower was hit at 8:46.", "Die Würde des Menschen ist unantastbar und sie ist zu achten."]);
  assert.equal(r[0], "DE:The North Tower was hit at 8:46.");
  assert.equal(r[1], "Die Würde des Menschen ist unantastbar und sie ist zu achten.");
  await A.uebersetze(["The North Tower was hit at 8:46."]);
  assert.equal(aufrufe, 1, "zweites Mal aus dem Zwischenspeicher");
  A.setzeUebersetzer(null);
});

// v6.1.0 – Kevin: „Zeig mir die ISS“ → nur ISS mit Steckbrief und die übrigen Satelliten, keine anderen Ebenen.
test("ISS per Sprache: ISS auswählen, alle Satelliten, nur Satelliten-Ebene; Überflüge bleiben beim Himmel", async () => {
  const l1 = "1 25544U 98067A   26346.50000000  .00016717  00000-0  10270-3 0  9005";
  const l2 = "2 25544  51.6400 208.9163 0006317  69.9862  25.2906 15.50000000123456";
  fs.writeFileSync(path.join(process.env.FRIDAY_DATA_DIR, "satelliten-katalog.json"), JSON.stringify({ stand: new Date().toISOString(), sats: [[25544, "ISS (ZARYA)", "station", l1, l2]] }));
  const alt = globalThis.fetch;
  globalThis.fetch = async (u) => {
    if (String(u).includes("wheretheiss.at")) return new Response(JSON.stringify({ latitude: 48.1, longitude: 11.5, altitude: 418, velocity: 27580, visibility: "daylight" }));
    throw new Error("offline");
  };
  try {
    for (const satz of ["Friday, zeig mir die ISS", "zeig mir die Internationale Raumstation", "zeig mir die Satelliten und die ISS"]) {
      const r = await F.quickCommand(satz, "test-iss");
      assert.ok(r, satz);
      assert.deepEqual(r.actions, ["weltgeschehen", "fokus:satelliten", "satellit:25544", "sat_alle"], satz);
      assert.match(r.answer, /418 Kilometern Höhe über der Tagseite der Erde/);
      assert.match(r.answer, /sonst nichts/);
    }
    assert.equal(await F.quickCommand("zeig mir die ISS Überflüge", "test-iss"), null);
  } finally { globalThis.fetch = alt; }
});
