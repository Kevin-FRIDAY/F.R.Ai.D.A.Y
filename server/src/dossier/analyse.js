// Orts-Dossier (v3.10.0): Auswertung. Regelbasiert und nachvollziehbar – jeder Satz nennt seine Quellen.
// Keine KI-Fantasie: Es wird nur verglichen, gerechnet und zusammengefasst, was die Quellen geliefert haben.
import { SOLL_LABEL, WD_FELDER } from "./typen.js";
import { QUELLEN_INFO } from "./quellen.js";
import { abstand, zahl, flaecheText, laengeText } from "./geo.js";

const LABEL_VON = Object.fromEntries(Object.values(WD_FELDER).map((d) => [d.feld, d.label]));
export const feldLabel = (f) => SOLL_LABEL[f] || LABEL_VON[f] || f;

/** Welche erwarteten Angaben fehlen – und wo wurde nachgesehen? */
export function fehlendeAngaben(soll = [], angaben = [], tabellen = [], geprueft = []) {
  const da = new Set(angaben.map((a) => a.feld));
  for (const t of tabellen) if (t.zeilen?.length) da.add(t.id);
  return soll.filter((f) => !da.has(f)).map((f) => ({ feld: f, label: feldLabel(f), geprueft }));
}

function urteil(abw) {
  if (abw == null) return { urteil: "nicht vergleichbar", stufe: "grau" };
  if (abw <= 2) return { urteil: "übereinstimmend", stufe: "gruen" };
  if (abw <= 10) return { urteil: "leicht abweichend", stufe: "gelb" };
  return { urteil: "deutlich abweichend", stufe: "rot" };
}
const abweichung = (a, b) => (Number.isFinite(a) && Number.isFinite(b) && Math.max(Math.abs(a), Math.abs(b)) > 0 ? (Math.abs(a - b) / Math.max(Math.abs(a), Math.abs(b))) * 100 : null);

/** Gleiche Größe aus verschiedenen Quellen gegenüberstellen. */
export function vergleiche(d) {
  const out = [];
  const zahlen = (feld) => d.angaben.filter((a) => a.feld === feld && Number.isFinite(a.roh)).map((a) => ({ quelle: a.quelle, wert: a.wert, roh: a.einheit === "ft" ? a.roh * 0.3048 : a.einheit === "km²" ? a.roh * 1e6 : a.einheit === "ha" ? a.roh * 1e4 : a.einheit === "km" ? a.roh * 1000 : a.roh }));
  const paar = (thema, werte, erklaerung, einheitText) => {
    if (werte.length < 2) return;
    const [a, b] = werte;
    const abw = abweichung(a.roh, b.roh);
    out.push({ thema, werte: werte.map((w) => ({ quelle: w.quelle, wert: w.wert })), abweichungProzent: abw == null ? null : Math.round(abw * 10) / 10, ...urteil(abw), erklaerung: erklaerung(abw, einheitText) });
  };
  // Lage: Abstand der Koordinaten verschiedener Quellen
  const pkt = (d.punkte || []).filter((p) => Number.isFinite(p.lat));
  if (pkt.length >= 2) {
    const m = Math.max(...pkt.slice(1).map((p) => abstand(pkt[0], p)));
    const u = m < 300 ? { urteil: "übereinstimmend", stufe: "gruen" } : m < 1500 ? { urteil: "leicht abweichend", stufe: "gelb" } : { urteil: "deutlich abweichend", stufe: "rot" };
    out.push({ thema: "Lage (Koordinaten)", werte: pkt.map((p) => ({ quelle: p.quelle, wert: `${p.lat.toFixed(5)}, ${p.lon.toFixed(5)}` })), abweichungMeter: Math.round(m), ...u,
      erklaerung: `Die Quellen setzen den Mittelpunkt bis zu ${laengeText(m) || "0 m"} auseinander${m >= 300 ? " – bei großen Anlagen ist das normal (anderer Bezugspunkt)" : ""}.` });
  }
  paar("Höhe über Meer", zahlen("hoehe"), (abw) => (abw == null ? "" : abw <= 2 ? "Die Höhenangaben passen zusammen." : "Die Quellen nennen verschiedene Höhen (anderer Messpunkt oder Rundung)."));
  paar("Fläche", zahlen("flaeche"), (abw) => (abw == null ? "" : abw <= 10 ? "Die gemeldete Fläche passt zur Kartenfläche." : "Gemeldete und aus der Karte berechnete Fläche unterscheiden sich – oft zählt die Karte nur das eingezäunte Gelände oder eine andere Grenze."));
  paar("Einwohner", zahlen("einwohner"), (abw) => (abw == null ? "" : abw <= 2 ? "Die Einwohnerzahlen stimmen überein." : "Die Einwohnerzahlen stammen aus verschiedenen Jahren."));
  paar("Länge", zahlen("laenge"), (abw) => (abw == null ? "" : abw <= 5 ? "Die Längenangaben passen zusammen." : "Gemeldete und aus der Karte gemessene Länge weichen ab (Messweise, Rampen, Abschnitte)."));
  // Flughafen: Bahnen aus OurAirports gegen OSM-Geometrie
  const bt = (d.tabellen || []).find((t) => t.id === "bahnen");
  if (bt?.zeilen?.length) {
    const oa = bt.zeilen.filter((z) => Number.isFinite(z.laengeM));
    const osm = bt.zeilen.filter((z) => Number.isFinite(z.osmLaengeM));
    if (Number.isFinite(bt.anzahlOa) && Number.isFinite(bt.anzahlOsm)) {
      const gleich = bt.anzahlOa === bt.anzahlOsm;
      out.push({ thema: "Anzahl Start-/Landebahnen", werte: [{ quelle: "ourairports", wert: String(bt.anzahlOa) }, { quelle: "osm", wert: String(bt.anzahlOsm) }], ...(gleich ? { urteil: "übereinstimmend", stufe: "gruen" } : { urteil: "abweichend", stufe: "gelb" }),
        erklaerung: gleich ? "Beide Quellen zählen gleich viele Bahnen." : "Die Quellen zählen unterschiedlich viele Bahnen (z. B. Graspisten, geschlossene oder geteilte Bahnen)." });
    }
    for (const z of bt.zeilen) {
      if (!Number.isFinite(z.laengeM) || !Number.isFinite(z.osmLaengeM)) continue;
      const abw = abweichung(z.laengeM, z.osmLaengeM);
      out.push({ thema: `Bahn ${z.bezeichnung}: Länge`, werte: [{ quelle: "ourairports", wert: laengeText(z.laengeM) }, { quelle: "osm", wert: `${laengeText(z.osmLaengeM)} (aus Kartengeometrie gemessen)` }], abweichungProzent: Math.round(abw * 10) / 10, ...urteil(abw),
        erklaerung: abw <= 2 ? "Gemeldete und gemessene Länge passen." : "Die Kartenlinie ist anders lang als die gemeldete Bahn (versetzte Schwellen oder Linie über das Bahnende hinaus gezeichnet)." });
    }
    void oa; void osm;
  }
  return out;
}

/** Datenqualität: Vollständigkeit, Bestätigung durch mehrere Quellen, erreichte Quellen, Aktualität. */
export function qualitaet(d) {
  const soll = d.soll?.length || 1;
  const fehlt = d.fehlend?.length || 0;
  const voll = Math.max(0, Math.min(1, (soll - fehlt) / soll));
  const vgl = (d.vergleiche || []).filter((v) => v.stufe !== "grau");
  const best = vgl.length ? vgl.filter((v) => v.stufe === "gruen").length / vgl.length : 0.5;
  const q = d.quellen || [];
  const ok = q.length ? q.filter((x) => x.status === "ok").length / q.length : 0;
  const wert = Math.round(100 * (0.5 * voll + 0.3 * best + 0.2 * ok));
  const alter = q.filter((x) => x.stand).map((x) => ({ quelle: x.id, stand: x.stand }));
  return {
    wert, stufe: wert >= 80 ? "hoch" : wert >= 55 ? "mittel" : "niedrig",
    vollstaendigkeit: Math.round(voll * 100), bestaetigt: vgl.filter((v) => v.stufe === "gruen").length, verglichen: vgl.length,
    quellenOk: q.filter((x) => x.status === "ok").length, quellenGesamt: q.length, datenstand: alter,
    erklaerung: "Wert = 50 % Vollständigkeit der erwarteten Angaben + 30 % Übereinstimmung zwischen Quellen + 20 % erreichte Quellen.",
  };
}

const haupt = (d, feld, vorrang = ["wikidata", "ourairports", "osm", "nominatim", "friday"]) => {
  const l = d.angaben.filter((a) => a.feld === feld);
  return l.sort((a, b) => vorrang.indexOf(a.quelle) - vorrang.indexOf(b.quelle))[0] || null;
};
const q = (...ids) => [...new Set(ids.filter(Boolean))];

/** Analysebericht in Abschnitten. Jeder Satz trägt die Quellen-IDs, aus denen er stammt. */
export function bericht(d) {
  const ab = [];
  const satz = (text, quellen) => ({ text, quellen: q(...quellen) });
  // 1. Überblick
  const ub = [];
  const lage = [haupt(d, "verwaltung"), haupt(d, "land")].filter(Boolean);
  ub.push(satz(`${d.name} wurde als „${d.typ.name}“ erkannt${lage.length ? ` und liegt in ${lage.map((a) => a.wert).join(", ")}` : ""}.`, ["friday", ...lage.map((a) => a.quelle)]));
  if (d.kurztext?.text) ub.push(satz(`Lexikon: „${d.kurztext.text.split(/(?<=[.!?])\s/)[0]}“`, ["wikipedia"]));
  for (const f of ["betreiber", "eroeffnet", "gegruendet"]) { const a = haupt(d, f); if (a) ub.push(satz(`${a.label}: ${a.wert}.`, [a.quelle])); }
  ab.push({ id: "ueberblick", titel: "Überblick", saetze: ub });
  // 2. Lage und Geometrie
  const lg = [satz(`Koordinaten: ${d.ort.lat.toFixed(5)}° N, ${d.ort.lon.toFixed(5)}° O.`, [d.ort.quelle || "nominatim"])];
  const h = haupt(d, "hoehe"); if (h) lg.push(satz(`Höhe über Meer: ${h.wert}.`, [h.quelle]));
  const fl = d.angaben.filter((a) => a.feld === "flaeche");
  for (const a of fl) lg.push(satz(`${a.quelle === "friday" ? "Aus der Kartenfläche berechnet" : "Gemeldete Fläche"}: ${a.wert}.`, [a.quelle, ...(a.basis || [])]));
  const um = haupt(d, "umfang", ["friday"]); if (um) lg.push(satz(`Umfang der Kartenfläche: ${um.wert}.`, ["friday", "nominatim"]));
  ab.push({ id: "lage", titel: "Lage und Geometrie", saetze: lg });
  // 3. Technik
  const te = [];
  for (const t of d.tabellen || []) {
    if (!t.zeilen?.length) continue;
    if (t.id === "bahnen") {
      const l = [...t.zeilen].filter((z) => Number.isFinite(z.laengeM || z.osmLaengeM)).sort((a, b) => (b.laengeM || b.osmLaengeM) - (a.laengeM || a.osmLaengeM));
      te.push(satz(`${t.zeilen.length} Start-/Landebahn${t.zeilen.length === 1 ? "" : "en"} verzeichnet.`, t.quellen));
      if (l[0]) te.push(satz(`Längste Bahn: ${l[0].bezeichnung} mit ${laengeText(l[0].laengeM || l[0].osmLaengeM)}${l[0].breiteM ? ` × ${zahl(l[0].breiteM)} m` : ""}${l[0].belag ? ` (${l[0].belag})` : ""}.`, t.quellen));
    } else te.push(satz(`${t.titel}: ${t.zeilen.length} Einträge${t.zeilen.slice(0, 4).map((z) => z.name).filter(Boolean).length ? ` (u. a. ${t.zeilen.slice(0, 4).map((z) => z.name).filter(Boolean).join(", ")})` : ""}.`, t.quellen));
  }
  for (const f of ["iata", "icao", "leistung", "energietraeger", "fahrgaeste", "gleise", "bahnsteige", "kategorie", "laenge", "breite", "hoehe_bauwerk", "spannweite", "etagen", "tempo", "spuren", "belag", "nummer", "einwohner", "dichte", "tiefe", "kapazitaet"]) {
    const a = haupt(d, f);
    if (a) te.push(satz(`${a.label}: ${a.wert}${a.stand && /Stand/.test(a.stand) ? ` (${a.stand})` : ""}.`, [a.quelle, ...(a.basis || [])]));
  }
  if (te.length) ab.push({ id: "technik", titel: "Technische Daten", saetze: te });
  // 4. Öffentlich kartierte Infrastruktur
  const mk = Object.values(d.merkmale || {}).filter((m) => m.anzahl > 0);
  if (mk.length) ab.push({ id: "infrastruktur", titel: "Öffentlich kartierte Infrastruktur", saetze: [satz(mk.map((m) => `${m.name}: ${zahl(m.anzahl)}`).join(" · ") + ".", ["osm"]), satz("Gezählt wird, was in OpenStreetMap eingetragen ist – das kann unvollständig sein.", ["osm"])] });
  // 5. Abgleich
  if (d.vergleiche?.length) ab.push({ id: "abgleich", titel: "Abgleich der Quellen", saetze: d.vergleiche.map((v) => satz(`${v.thema}: ${v.urteil}. ${v.erklaerung}`, v.werte.map((w) => w.quelle))) });
  // 6. Bilder
  const bi = [];
  const sat = (d.bilder || []).filter((b) => b.quelle !== "commons");
  if (sat.length) {
    const jahre = sat.map((b) => b.jahr).filter(Boolean);
    bi.push(satz(`${sat.length} Satellitenbilder aus ${Math.min(...jahre)} bis ${Math.max(...jahre)} verfügbar; die schärfsten (Sentinel-2, 10 m) als wolkenfreie Jahresmosaike.`, ["friday"]));
  }
  for (const v of (d.bildvergleiche || []).slice(-3)) bi.push(satz(`Bildvergleich ${v.a} ↔ ${v.b}: ${zahl(v.anteil, 1)} % der Fläche ${v.art === "bebaut" ? "neu bebaut/versiegelt (Hinweis)" : "verändert"} (Bildvergleich am ${v.zeit.slice(0, 10)}; Jahreszeit, Licht und Bildquelle können Unterschiede vortäuschen).`, ["friday"]));
  if (bi.length) ab.push({ id: "bilder", titel: "Bilder und Veränderungen", saetze: bi });
  // 7. Umfeld (öffentliche Ereignisse, Wetter)
  const uf = [];
  if (d.umfeld?.wetter) uf.push(satz(`Wetter jetzt: ${zahl(d.umfeld.wetter.temperatur, 1)} °C, Wind ${zahl(d.umfeld.wetter.wind)} km/h, Bewölkung ${zahl(d.umfeld.wetter.wolken)} %.`, ["openmeteo"]));
  if (d.umfeld?.beben?.length) uf.push(satz(`${d.umfeld.beben.length} Erdbeben ab Stärke 2,5 im Umkreis von 300 km in den letzten 30 Tagen, das nächste ${d.umfeld.beben[0].abstandKm} km entfernt (M ${zahl(d.umfeld.beben[0].staerke, 1)}).`, ["usgs"]));
  else if (d.umfeld) uf.push(satz("Keine Erdbeben ab Stärke 2,5 im Umkreis von 300 km in den letzten 30 Tagen.", ["usgs"]));
  if (uf.length) ab.push({ id: "umfeld", titel: "Umfeld jetzt", saetze: uf });
  // 8. Lücken
  if (d.fehlend?.length) ab.push({ id: "luecken", titel: "Nicht gefunden", saetze: [satz(`Zu ${d.fehlend.map((f) => f.label).join(", ")} hat keine der geprüften Quellen eine Angabe. Friday ergänzt hier nichts.`, d.fehlend[0].geprueft)] });
  if (d.eingeschraenkt) ab.unshift({ id: "grenze", titel: "Eingeschränktes Dossier", saetze: [satz("Bei militärischen oder vergleichbaren Anlagen zeigt Friday nur Name, Lage und Lexikon-Kurztext – keine Details.", ["friday"])] });
  return ab;
}

/** Kurzer Text zum Vorlesen (2–3 Sätze, nur Fakten mit Quelle). */
export function sprechtext(d) {
  const teile = [`Dossier ${d.name} steht.`];
  const bt = (d.tabellen || []).find((t) => t.id === "bahnen");
  if (bt?.zeilen?.length) {
    const l = [...bt.zeilen].sort((a, b) => (b.laengeM || b.osmLaengeM || 0) - (a.laengeM || a.osmLaengeM || 0))[0];
    teile.push(`${bt.zeilen.length} Start- und Landebahn${bt.zeilen.length === 1 ? "" : "en"}, die längste ${laengeText(l.laengeM || l.osmLaengeM).replace("km", "Kilometer").replace(/ m$/, " Meter")}.`);
  }
  const e = haupt(d, "einwohner"); if (e) teile.push(`Rund ${e.wert} Einwohner.`);
  const lst = haupt(d, "leistung"); if (lst) teile.push(`Leistung ${lst.wert}.`);
  const fl = haupt(d, "flaeche", ["friday", "wikidata"]); if (fl && teile.length < 3) teile.push(`Fläche ${fl.wert}.`);
  teile.push(`Datenqualität ${d.qualitaet?.stufe || "unbekannt"}, ${d.quellen.filter((x) => x.status === "ok").length} Quellen.${d.fehlend?.length ? ` ${d.fehlend.length === 1 ? "Eine Angabe habe" : `${d.fehlend.length} Angaben habe`} ich nicht gefunden.` : ""}`);
  return teile.join(" ");
}

/** Was hat sich seit der letzten Fassung geändert? (für automatische Aktualisierung) */
export function aenderungen(alt, neu) {
  if (!alt) return [];
  const key = (a) => `${a.feld}|${a.quelle}`;
  const m = new Map((alt.angaben || []).map((a) => [key(a), a]));
  const out = [];
  for (const a of neu.angaben || []) {
    const b = m.get(key(a));
    if (!b) out.push({ art: "neu", text: `${a.label}: ${a.wert}`, quelle: a.quelle });
    else if (b.wert !== a.wert) out.push({ art: "geändert", text: `${a.label}: ${b.wert} → ${a.wert}`, quelle: a.quelle });
    m.delete(key(a));
  }
  for (const b of m.values()) out.push({ art: "weg", text: `${b.label}: ${b.wert} (nicht mehr gemeldet)`, quelle: b.quelle });
  for (const [id, mk] of Object.entries(neu.merkmale || {})) {
    const vor = alt.merkmale?.[id]?.anzahl;
    if (Number.isFinite(vor) && vor !== mk.anzahl) out.push({ art: "geändert", text: `${mk.name}: ${vor} → ${mk.anzahl}`, quelle: "osm" });
  }
  return out;
}

export const quelleName = (id) => QUELLEN_INFO[id]?.name || id;
export { flaecheText, laengeText };
