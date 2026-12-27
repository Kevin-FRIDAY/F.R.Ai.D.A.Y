// Welt-Ämter (v15.6.0) – Kevins Wunsch: „alle öffentlichen Daten von jedem Amt der Welt, mit Standorten, damit
// Fridays Daten immer echt und genau sind“. Ein Programm kann nicht jedes Amt einzeln anbinden – aber die großen
// offenen Sammelstellen, in die Ämter weltweit ihre Daten liefern:
//   • GBIF (Weltbiodiversitäts-Netz der Staaten) + iNaturalist  → Tiere, Pflanzen, Fische, Vögel, Pilze …
//   • OpenStreetMap / Overpass (viele Städte liefern dort ihr Baumkataster, Kraftwerks- und Netzdaten)
//                                                                → Bäume, Kraftwerke, Stromnetz/Kabel, Baustellen, Schutzgebiete
//   • Copernicus (EU-Erdbeobachtung) über Open-Meteo            → Flüsse (GloFAS), Luft (CAMS), Meer (Wellen, Wassertemperatur)
//   • ISRIC SoilGrids (Welt-Bodeninformation)                    → Boden/Erde
//   • USGS (US-Geologiebehörde, weltweites Erdbebennetz)          → Erdbeben in der Nähe
//   • TeleGeography Submarine Cable Map                           → Seekabel-Landepunkte
// Alles kostenlos, ohne Schlüssel, ohne Claude-Guthaben. Jede Antwort nennt ihre Quelle, Ergebnisse mit Standort
// kommen als `punkte` (Karte im Fenster „Öffentliche Daten“). Grenze wie überall: keine Daten über einzelne Personen.
import { holen, gemerkt, de, datum, heute, kuerzen, ortOder, ortZuKoordinaten, km } from "./hilfe.js";

const GRUPPE = "Welt-Ämter";
const STUNDE = 3600 * 1000;

// ---------- Hilfen ----------
const ORT_VOR = /^(?:in|bei|um|im|am|an der|an dem|für|fuer|von|rund um|nahe|in der nähe von|in der naehe von)\s+/i;
/** Ort aus der Eingabe (oder Fridays Ort) → { name, lat, lon }. */
export async function ortVon(eingabe) {
  const q = ortOder(String(eingabe || "").replace(ORT_VOR, "").trim());
  return ortZuKoordinaten(q);
}
const runden = (n, s = 4) => Math.round(Number(n) * 10 ** s) / 10 ** s;
const punkt = (lat, lon, titel, farbe) => (Number.isFinite(Number(lat)) && Number.isFinite(Number(lon)) ? { lat: runden(lat), lon: runden(lon), titel: kuerzen(titel, 80), ...(farbe ? { farbe } : {}) } : null);
const nurPunkte = (l) => l.filter(Boolean).slice(0, 400);
const zaehle = (liste, fn) => { const m = new Map(); for (const x of liste) { const k = fn(x); if (k) m.set(k, (m.get(k) || 0) + 1); } return [...m.entries()].sort((a, b) => b[1] - a[1]); };
const mitte = (o, zoom) => ({ lat: runden(o.lat), lon: runden(o.lon), zoom, name: o.name });

// Overpass (OpenStreetMap) mit zwei Spiegeln – der Hauptserver ist abends oft voll.
const OVERPASS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"];
export async function overpass(abfrage, timeout = 40000) {
  let fehler = null;
  for (const url of OVERPASS) {
    try {
      return await holen(url, { method: "POST", timeout, headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: "data=" + encodeURIComponent(abfrage) });
    } catch (err) { fehler = err; }
  }
  throw new Error(`OpenStreetMap antwortet gerade nicht (${fehler?.message || "?"})`);
}
const lage = (e) => (e.center ? [e.center.lat, e.center.lon] : [e.lat, e.lon]);

// ---------- 1) Tiere & Pflanzen (GBIF + iNaturalist) ----------
// GBIF-Schlüssel (taxonKey) und iNaturalist-Gruppe je Wort.
export const ARTGRUPPEN = [
  { re: /fische?n?/, name: "Fische", gbif: 204, inat: { iconic_taxa: "Actinopterygii" } },
  { re: /v(?:ö|oe)gel|vogel(?:arten)?/, name: "Vögel", gbif: 212, inat: { iconic_taxa: "Aves" } },
  { re: /s(?:ä|ae)ugetiere?/, name: "Säugetiere", gbif: 359, inat: { iconic_taxa: "Mammalia" } },
  { re: /insekten/, name: "Insekten", gbif: 216, inat: { iconic_taxa: "Insecta" } },
  { re: /schmetterlinge?/, name: "Schmetterlinge", gbif: 797, inat: { taxon_id: 47157 } },
  { re: /reptilien|echsen|schlangen/, name: "Reptilien", gbif: 358, inat: { iconic_taxa: "Reptilia" } },
  { re: /amphibien|fr(?:ö|oe)sche|kr(?:ö|oe)ten|lurche/, name: "Amphibien", gbif: 131, inat: { iconic_taxa: "Amphibia" } },
  { re: /pilze/, name: "Pilze", gbif: 5, inat: { iconic_taxa: "Fungi" } },
  { re: /pflanzen|blumen|kr(?:ä|ae)uter|wildpflanzen/, name: "Pflanzen", gbif: 6, inat: { iconic_taxa: "Plantae" } },
  { re: /tiere|tierarten|wildtiere/, name: "Tiere", gbif: 1, inat: { iconic_taxa: "Animalia" } },
];
const ART_WORT = "fische?n?|v(?:ö|oe)gel|vogelarten|s(?:ä|ae)ugetiere?|insekten|schmetterlinge?|reptilien|echsen|schlangen|amphibien|fr(?:ö|oe)sche|kr(?:ö|oe)ten|lurche|pilze|pflanzen|blumen|kr(?:ä|ae)uter|wildpflanzen|tiere|tierarten|wildtiere";
/** "Fische in Hamburg" → { gruppe, ort } */
export function artFrage(text) {
  const k = String(text || "").toLowerCase().trim();
  const gruppe = ARTGRUPPEN.find((g) => new RegExp(`\\b(?:${g.re.source})\\b`).test(k)) || ARTGRUPPEN.find((g) => g.name === "Tiere");
  const m = k.match(/\b(?:in|bei|um|im|am|an der|rund um|nahe)\s+(.+?)(?:\s+(?:vor|gesehen|beobachtet|gefunden|heimisch|zu hause|gerade|heute))*$/);
  const ort = m ? m[1].replace(/^(?:der|die|das|dem|den)\s+/, "").trim() : "";
  return { gruppe, ort: /^(?:mir|hier|meiner n(?:ä|ae)he|der n(?:ä|ae)he)$/.test(ort) ? "" : ort };
}
const arten = {
  id: "arten", titel: "Tiere & Pflanzen", icon: "🌿", gruppe: GRUPPE,
  info: "Welche Tiere, Pflanzen, Fische, Vögel oder Pilze an einem Ort weltweit nachgewiesen sind – mit Fundorten auf der Karte.",
  quelle: "GBIF (Staaten-Netz) + iNaturalist", link: "https://www.gbif.org",
  eingabe: { platzhalter: "z. B. Fische in Hamburg, Vögel bei Kapstadt" },
  ganzeFrage: true,
  kurz: (k) => { const f = artFrage(k); return `${f.gruppe.name}${f.ort ? ` in ${f.ort}` : ""}`; },
  sprache: [
    new RegExp(`^(?:welche |was für |was fuer |zeig mir (?:die )?)?(?:${ART_WORT})(?: und (?:${ART_WORT}))? (?:gibt es |leben |wachsen |kommen |wurden |sieht man |findet man )?(?:(?:hier|vor|so|alles|dort|gesehen|beobachtet|gefunden) )*(?:in|bei|um|im|am|an der|rund um|nahe) .+$`),
    new RegExp(`^(?:welche |was für |was fuer )(?:${ART_WORT}) (?:gibt es|leben|wachsen) (?:hier|bei mir|in meiner nähe|in meiner naehe)$`),
  ],
  async laden(eingabe) {
    const { gruppe, ort: ortText } = artFrage(eingabe);
    const o = await ortVon(ortText);
    const r = 10; // km
    const [gb, inat] = await Promise.allSettled([
      gemerkt(`gbif:${gruppe.gbif}:${o.lat},${o.lon}`, 12 * STUNDE, () => holen(`https://api.gbif.org/v1/occurrence/search?taxonKey=${gruppe.gbif}&geoDistance=${o.lat},${o.lon},${r}km&hasCoordinate=true&hasGeospatialIssue=false&limit=150`, { timeout: 20000 })),
      gemerkt(`inat:${gruppe.name}:${o.lat},${o.lon}`, 12 * STUNDE, () => holen(`https://api.inaturalist.org/v1/observations/species_counts?lat=${o.lat}&lng=${o.lon}&radius=${r}&quality_grade=research&locale=de&per_page=20&${new URLSearchParams(Object.entries(gruppe.inat).map(([a, b]) => [a, String(b)]))}`, { timeout: 20000 })),
    ]);
    if (gb.status === "rejected" && inat.status === "rejected") throw new Error(gb.reason?.message || "keine Antwort");
    const funde = gb.status === "fulfilled" ? (gb.value.results || []) : [];
    const gesamt = gb.status === "fulfilled" ? Number(gb.value.count) || 0 : null;
    let zeilen = [];
    if (inat.status === "fulfilled") {
      zeilen = (inat.value.results || []).map((x) => {
        const t = x.taxon || {};
        const deName = t.preferred_common_name ? String(t.preferred_common_name).replace(/^\p{L}/u, (c) => c.toUpperCase()) : "";
        return { titel: deName || t.name, unter: deName ? t.name : "", wert: `${de(x.count)}× gesehen`, bild: t.default_photo?.square_url || null, link: t.id ? `https://www.inaturalist.org/taxa/${t.id}` : null };
      });
    }
    if (!zeilen.length && funde.length) {
      zeilen = zaehle(funde, (f) => f.species || f.scientificName).slice(0, 20).map(([n, c]) => ({ titel: funde.find((f) => (f.species || f.scientificName) === n)?.vernacularName || n, unter: n, wert: `${de(c)} Funde` }));
    }
    const artenZahl = inat.status === "fulfilled" ? Number(inat.value.total_results) || zeilen.length : zeilen.length;
    if (!zeilen.length && !gesamt) return { text: `Für ${gruppe.name} rund um ${o.name} gibt es in den offenen Natur-Datenbanken noch keine bestätigten Funde.`, zeilen: [], mitte: mitte(o, 11) };
    const top = zeilen.slice(0, 3).map((z) => z.titel).join(", ");
    return {
      text: `Im Umkreis von ${r} Kilometern um ${o.name} sind ${artenZahl ? `${de(artenZahl)} Arten ` : ""}${gruppe.name} nachgewiesen${gesamt ? `, bei ${de(gesamt)} gemeldeten Funden` : ""}. Am häufigsten gesehen: ${top}.`,
      zeilen,
      punkte: nurPunkte(funde.map((f) => punkt(f.decimalLatitude, f.decimalLongitude, `${f.vernacularName || f.species || f.scientificName || "Fund"}${f.eventDate ? ` · ${String(f.eventDate).slice(0, 10)}` : ""}`, "#3ddc84"))),
      mitte: mitte(o, 11),
    };
  },
};

// ---------- 2) Bäume (Baumkataster der Städte in OpenStreetMap) ----------
const baeume = {
  id: "baeume", titel: "Bäume (Baumkataster)", icon: "🌳", gruppe: GRUPPE,
  info: "Einzelbäume rund um einen Ort mit Art, Höhe und Pflanzjahr – viele Städte stellen ihr Baumkataster offen bereit.",
  quelle: "OpenStreetMap (u. a. städtische Baumkataster)", link: "https://www.openstreetmap.org",
  eingabe: { platzhalter: "Ort oder Straße, z. B. Berlin Alexanderplatz" },
  sprache: [/^(?:welche |wie viele |wieviele |zeig mir (?:die )?)?(?:bäume|baeume|baumarten|stadtbäume|stadtbaeume)(?: (?:gibt es|stehen|wachsen))? (?:in|bei|um|im|am|an der|rund um) (.+)$/, /^baumkataster(?: (?:von|für|fuer|in))? (.+)$/],
  async laden(eingabe) {
    const o = await ortVon(eingabe);
    const d = await gemerkt(`baum:${o.lat},${o.lon}`, 24 * STUNDE, () => overpass(`[out:json][timeout:30];node["natural"="tree"](around:1500,${o.lat},${o.lon});out 3000;`));
    const b = (d.elements || []).map((e) => ({ ...e, art: e.tags?.["species:de"] || e.tags?.["genus:de"] || e.tags?.taxon || e.tags?.species || e.tags?.genus || "" }));
    if (!b.length) return { text: `Rund um ${o.name} sind in den offenen Karten keine Einzelbäume erfasst. Das heißt nicht, dass dort keine stehen – die Stadt hat ihr Baumkataster nur (noch) nicht offen geteilt.`, zeilen: [], mitte: mitte(o, 15) };
    const mitArt = b.filter((x) => x.art);
    const liste = zaehle(mitArt, (x) => x.art);
    const hoch = b.map((x) => parseFloat(String(x.tags?.height || "").replace(",", "."))).filter((h) => h > 0 && h < 120);
    return {
      text: `Im Umkreis von 1,5 Kilometern um ${o.name} sind ${de(b.length)} Bäume einzeln erfasst${mitArt.length ? `, ${de(mitArt.length)} davon mit Art` : ""}.${liste.length ? ` Am häufigsten: ${liste.slice(0, 3).map(([n, c]) => `${n} (${de(c)})`).join(", ")}.` : ""}${hoch.length ? ` Der höchste ist ${de(Math.max(...hoch))} Meter hoch.` : ""}`,
      zeilen: liste.slice(0, 25).map(([n, c]) => ({ titel: n, wert: `${de(c)} Bäume`, balken: (c / liste[0][1]) * 100 })),
      punkte: nurPunkte(b.map((x) => punkt(x.lat, x.lon, `${x.art || "Baum"}${x.tags?.height ? ` · ${x.tags.height} m` : ""}${x.tags?.start_date ? ` · gepflanzt ${x.tags.start_date}` : ""}`, "#3ddc84"))),
      mitte: mitte(o, 15),
    };
  },
};

// ---------- 3) Flüsse (Copernicus GloFAS) ----------
const flussLesen = (q) => String(q || "").replace(/^(?:der|die|das|den|dem)\s+/i, "");
const fluss = {
  id: "fluss", titel: "Flüsse: Wassermenge", icon: "🏞️", gruppe: GRUPPE,
  info: "Wie viel Wasser ein Fluss an einem Ort weltweit führt – heute, im Vergleich zu den letzten 5 Jahren und als 7-Tage-Vorhersage.",
  quelle: "Copernicus GloFAS (EU) über Open-Meteo", link: "https://www.globalfloods.eu",
  eingabe: { platzhalter: "Ort am Fluss, z. B. Kairo, Köln, Manaus" },
  sprache: [
    /^(?:wie ?viel wasser (?:führt|fuehrt|hat|fließt|fliesst) (?:der fluss |der |die )?(?:\S+ )?(?:in|bei|am|an der|durch))\s+(.+)$/,
    /^(?:abfluss|wasserführung|wasserfuehrung|wassermenge|durchfluss)(?: (?:des|vom) fluss(?:es)?)? (?:in|bei|am|an der|von|für|fuer) (.+)$/,
  ],
  async laden(eingabe) {
    const o = await ortVon(flussLesen(eingabe));
    const h = heute(), start = heute(-5 * 365).iso, ende = heute(7).iso;
    const d = await gemerkt(`glofas:${o.lat},${o.lon}:${h.iso}`, 6 * STUNDE, () => holen(`https://flood-api.open-meteo.com/v1/flood?latitude=${o.lat}&longitude=${o.lon}&daily=river_discharge&start_date=${start}&end_date=${ende}`, { timeout: 25000 }));
    const zeit = d.daily?.time || [], wert = d.daily?.river_discharge || [];
    const i = zeit.indexOf(h.iso);
    const heuteWert = Number(wert[i >= 0 ? i : wert.length - 8]);
    const alt = wert.slice(0, Math.max(0, i)).map(Number).filter(Number.isFinite);
    if (!Number.isFinite(heuteWert) || !alt.length || Math.max(...alt) < 0.5) return { text: `Bei ${o.name} gibt es im europäischen Hochwasser-Modell keinen größeren Fluss. Nimm einen Ort direkt am Fluss, zum Beispiel eine Stadt am Ufer.`, zeilen: [], mitte: mitte(o, 10) };
    const schnitt = alt.reduce((a, b) => a + b, 0) / alt.length;
    const sortiert = [...alt].sort((a, b) => a - b);
    const rang = sortiert.filter((x) => x <= heuteWert).length / sortiert.length;
    const vor = wert.slice(i + 1).map(Number).filter(Number.isFinite);
    const spitze = vor.length ? Math.max(...vor) : heuteWert;
    const proz = Math.round((heuteWert / schnitt - 1) * 100);
    const lageText = rang > 0.98 ? "Das ist ein Hochwasser – so viel war es in fünf Jahren nur an ganz wenigen Tagen." : rang > 0.9 ? "Das ist deutlich mehr als sonst." : rang < 0.1 ? "Der Fluss führt gerade sehr wenig Wasser (Niedrigwasser)." : "Das ist im üblichen Bereich.";
    const trend = spitze > heuteWert * 1.15 ? ` In den nächsten Tagen steigt er auf bis zu ${de(spitze)} m³ pro Sekunde.` : vor.length && vor[vor.length - 1] < heuteWert * 0.85 ? " In den nächsten Tagen fällt er wieder." : "";
    const letzte = zeit.map((t, j) => ({ x: datum(t, false), y: Number(wert[j]) })).slice(Math.max(0, i - 30)).filter((p) => Number.isFinite(p.y));
    return {
      text: `Am Fluss bei ${o.name} fließen heute etwa ${de(heuteWert)} Kubikmeter Wasser pro Sekunde, ${proz >= 0 ? `${de(proz)} Prozent mehr` : `${de(-proz)} Prozent weniger`} als im Schnitt der letzten fünf Jahre. ${lageText}${trend}`,
      verlauf: letzte,
      zeilen: [
        { titel: "Heute", wert: `${de(heuteWert)} m³/s`, farbe: rang > 0.9 ? "#ff5a4a" : "#3ddc84" },
        { titel: "Schnitt 5 Jahre", wert: `${de(schnitt)} m³/s` },
        { titel: "Höchstwert 5 Jahre", wert: `${de(sortiert[sortiert.length - 1])} m³/s` },
        { titel: "Spitze nächste 7 Tage", wert: `${de(spitze)} m³/s`, unter: "Vorhersage des Copernicus-Hochwasserdienstes (Modell, keine amtliche Warnung)" },
      ],
      punkte: [punkt(d.latitude ?? o.lat, d.longitude ?? o.lon, `Messpunkt Modell · ${de(heuteWert)} m³/s`, "#2aa8ff")].filter(Boolean),
      mitte: mitte(o, 10),
    };
  },
};

// ---------- 4) Boden / Erde (ISRIC SoilGrids) ----------
export function bodenart(sand, schluff, ton) {
  if (![sand, schluff, ton].every(Number.isFinite)) return "";
  if (ton >= 45) return "Ton";
  if (sand >= 85) return "Sand";
  if (sand >= 70 && ton < 15) return "lehmiger Sand";
  if (schluff >= 80) return "Schluff";
  if (schluff >= 50 && ton < 25) return "schluffiger Lehm";
  if (ton >= 25) return sand >= 45 ? "sandiger Ton-Lehm" : "toniger Lehm";
  return sand >= 50 ? "sandiger Lehm" : "Lehm";
}
const phText = (p) => (p < 5 ? "stark sauer" : p < 6 ? "sauer" : p < 6.8 ? "leicht sauer" : p <= 7.3 ? "neutral" : p < 8 ? "leicht basisch (kalkhaltig)" : "basisch");
const boden = {
  id: "boden", titel: "Boden & Erde", icon: "🪨", gruppe: GRUPPE,
  info: "Bodenart, pH-Wert, Humus und Stickstoff an jedem Punkt der Erde, dazu die Höhe über dem Meer.",
  quelle: "ISRIC SoilGrids + Copernicus-Höhenmodell", link: "https://soilgrids.org",
  eingabe: { platzhalter: "Ort oder Koordinaten, z. B. Potsdam oder 52.4, 13.0" },
  sprache: [/^(?:wie ist |was für |was fuer |welcher |welche )?(?:der |die )?(?:boden|erde|bodenart|bodenwerte|bodenqualität|bodenqualitaet|erdboden|ackerboden)(?: ist es)? (?:in|bei|um|im|am|von|für|fuer) (.+)$/],
  async laden(eingabe) {
    const o = await ortVon(eingabe);
    const eig = ["phh2o", "clay", "sand", "silt", "soc", "nitrogen", "bdod"];
    const [sg, hoehe] = await Promise.allSettled([
      gemerkt(`soil:${o.lat},${o.lon}`, 30 * 24 * STUNDE, () => holen(`https://rest.isric.org/soilgrids/v2.0/properties/query?lon=${o.lon}&lat=${o.lat}&${eig.map((e) => `property=${e}`).join("&")}&depth=0-5cm&depth=5-15cm&depth=15-30cm&value=mean`, { timeout: 30000 })),
      gemerkt(`hoehe:${o.lat},${o.lon}`, 30 * 24 * STUNDE, () => holen(`https://api.open-meteo.com/v1/elevation?latitude=${o.lat}&longitude=${o.lon}`)),
    ]);
    const m = Number(hoehe.status === "fulfilled" ? hoehe.value.elevation?.[0] : NaN);
    if (sg.status === "rejected") {
      if (!Number.isFinite(m)) throw new Error(sg.reason?.message || "keine Antwort");
      return { text: `Die Bodenkarte antwortet gerade nicht. ${o.name} liegt ${de(m)} Meter über dem Meer.`, zeilen: [{ titel: "Höhe", wert: `${de(m)} m ü. NN` }], mitte: mitte(o, 12) };
    }
    const wert = (name, tiefe = "0-5cm") => {
      const l = (sg.value.properties?.layers || []).find((x) => x.name === name);
      const v = l?.depths?.find((d) => d.label === tiefe)?.values?.mean;
      return v == null ? NaN : Number(v) / (Number(l.unit_measure?.d_factor) || 1);
    };
    const ph = wert("phh2o"), ton = wert("clay"), sand = wert("sand"), schluff = wert("silt"); // d_factor rechnet g/kg schon in % um
    const soc = wert("soc"), n = wert("nitrogen"), dichte = wert("bdod");
    if (!Number.isFinite(ph) && !Number.isFinite(sand)) return { text: `Bei ${o.name} ist laut Welt-Bodenkarte kein Boden kartiert – dort ist Wasser, dichte Stadt oder Fels.${Number.isFinite(m) ? ` Höhe: ${de(m)} Meter über dem Meer.` : ""}`, zeilen: [], mitte: mitte(o, 12) };
    const art = bodenart(sand, schluff, ton);
    const humus = soc * 1.72 / 10; // g/kg Kohlenstoff → % Humus
    const tief = [["0–5 cm", "0-5cm"], ["5–15 cm", "5-15cm"], ["15–30 cm", "15-30cm"]];
    return {
      text: `Der Boden bei ${o.name} ist ${art ? `ein ${art}` : "unbekannter Art"}${Number.isFinite(ph) ? ` mit pH ${de(ph, 1)}, also ${phText(ph)}` : ""}.${Number.isFinite(humus) ? ` Er enthält etwa ${de(humus, 1)} Prozent Humus.` : ""}${Number.isFinite(m) ? ` Der Ort liegt ${de(m)} Meter über dem Meer.` : ""}`,
      zeilen: [
        { titel: "Bodenart", wert: art || "–", unter: `Sand ${de(sand)} % · Schluff ${de(schluff)} % · Ton ${de(ton)} %` },
        { titel: "pH-Wert", wert: de(ph, 1), unter: phText(ph), balken: (ph / 14) * 100 },
        { titel: "Humus", wert: `${de(humus, 1)} %`, unter: `organischer Kohlenstoff ${de(soc, 1)} g/kg` },
        { titel: "Stickstoff", wert: `${de(n, 2)} g/kg` },
        ...(Number.isFinite(dichte) ? [{ titel: "Lagerungsdichte", wert: `${de(dichte, 2)} g/cm³` }] : []),
        ...tief.slice(1).map(([t, id]) => ({ titel: `Tiefe ${t}`, wert: `pH ${de(wert("phh2o", id), 1)}`, unter: bodenart(wert("sand", id), wert("silt", id), wert("clay", id)) })),
        ...(Number.isFinite(m) ? [{ titel: "Höhe über dem Meer", wert: `${de(m)} m` }] : []),
      ],
      punkte: [punkt(o.lat, o.lon, `Bodenprobe Karte · ${art}`, "#c08a50")].filter(Boolean),
      mitte: mitte(o, 12),
    };
  },
};

// ---------- 5) Kraftwerke ----------
const QUELLE_DE = { solar: "Sonne", wind: "Wind", hydro: "Wasser", gas: "Gas", coal: "Kohle", lignite: "Braunkohle", nuclear: "Atom", biomass: "Biomasse", biogas: "Biogas", oil: "Öl", diesel: "Diesel", waste: "Müll", geothermal: "Erdwärme", battery: "Batterie", tidal: "Gezeiten" };
const QUELLE_FARBE = { Sonne: "#ffd23a", Wind: "#7fd8ff", Wasser: "#2aa8ff", Gas: "#ff9a2a", Kohle: "#9a9a9a", Braunkohle: "#8a6a4a", Atom: "#c77dff", Biomasse: "#3ddc84", Biogas: "#3ddc84", Batterie: "#ff5ad1" };
export function megawatt(v) {
  const s = String(v || "").toLowerCase().replace(",", ".");
  const m = s.match(/([\d.]+)\s*(gw|mw|kw|w)?/);
  if (!m) return NaN;
  const n = Number(m[1]);
  return { gw: n * 1000, mw: n, kw: n / 1000, w: n / 1e6 }[m[2] || "mw"];
}
const kraftwerke = {
  id: "kraftwerke", titel: "Kraftwerke", icon: "🏭", gruppe: GRUPPE,
  info: "Kraftwerke, Wind- und Solarparks im Umkreis von 30 km um einen Ort weltweit – mit Energiequelle und Leistung.",
  quelle: "OpenStreetMap (Kraftwerksregister, Betreiberdaten)", link: "https://openinframap.org",
  eingabe: { platzhalter: "Ort, z. B. Cottbus, Texas, Shanghai" },
  sprache: [/^(?:welche |wie viele |wieviele |zeig mir (?:die |alle )?)?(?:kraftwerke|kraftwerk|windparks|solarparks|energieanlagen)(?: (?:gibt es|stehen))? (?:in|bei|um|im|am|rund um|nahe) (.+)$/, /^woher kommt (?:der )?strom (?:in|bei|für|fuer) (.+)$/],
  async laden(eingabe) {
    const o = await ortVon(eingabe);
    const d = await gemerkt(`kw:${o.lat},${o.lon}`, 24 * STUNDE, () => overpass(`[out:json][timeout:35];nwr["power"="plant"](around:30000,${o.lat},${o.lon});out center tags 500;`));
    const k = (d.elements || []).map((e) => {
      const t = e.tags || {};
      const q = String(t["plant:source"] || "").split(";")[0];
      const [lat, lon] = lage(e);
      return { name: t.name || t.operator || "", art: QUELLE_DE[q] || (q ? q : "unbekannt"), mw: megawatt(t["plant:output:electricity"]), betreiber: t.operator || "", lat, lon };
    });
    if (!k.length) return { text: `Im Umkreis von 30 Kilometern um ${o.name} ist kein Kraftwerk erfasst.`, zeilen: [], mitte: mitte(o, 10) };
    const sum = new Map();
    for (const x of k) { const s = sum.get(x.art) || { n: 0, mw: 0 }; s.n++; if (Number.isFinite(x.mw)) s.mw += x.mw; sum.set(x.art, s); }
    const reihe = [...sum.entries()].sort((a, b) => b[1].mw - a[1].mw || b[1].n - a[1].n);
    const gesamt = reihe.reduce((a, [, s]) => a + s.mw, 0);
    const gross = k.filter((x) => Number.isFinite(x.mw)).sort((a, b) => b.mw - a.mw)[0];
    return {
      text: `Im Umkreis von 30 Kilometern um ${o.name} sind ${de(k.length)} Kraftwerke erfasst${gesamt ? ` mit zusammen etwa ${de(gesamt)} Megawatt` : ""}. ${reihe.slice(0, 3).map(([a, s]) => `${a}: ${de(s.n)}`).join(", ")}.${gross?.name ? ` Das größte ist ${gross.name} mit ${de(gross.mw)} Megawatt.` : ""}`,
      zeilen: [
        ...reihe.map(([a, s]) => ({ titel: a, wert: s.mw ? `${de(s.mw)} MW` : `${de(s.n)}×`, unter: `${de(s.n)} Anlagen`, farbe: QUELLE_FARBE[a], balken: gesamt ? (s.mw / gesamt) * 100 : undefined })),
        ...k.filter((x) => x.name && Number.isFinite(x.mw)).sort((a, b) => b.mw - a.mw).slice(0, 12).map((x) => ({ titel: x.name, wert: `${de(x.mw)} MW`, unter: [x.art, x.betreiber].filter(Boolean).join(" · "), farbe: QUELLE_FARBE[x.art] })),
      ],
      punkte: nurPunkte(k.map((x) => punkt(x.lat, x.lon, `${x.name || "Kraftwerk"} · ${x.art}${Number.isFinite(x.mw) ? ` · ${de(x.mw)} MW` : ""}`, QUELLE_FARBE[x.art] || "#ff9a2a"))),
      mitte: mitte(o, 10),
    };
  },
};

// ---------- 6) Stromnetz & Kabel ----------
const stromnetz = {
  id: "stromnetz", titel: "Stromnetz & Kabel", icon: "🔌", gruppe: GRUPPE,
  info: "Umspannwerke, Hochspannungsleitungen und Erdkabel rund um einen Ort – mit Spannung und Netzbetreiber.",
  quelle: "OpenStreetMap (Netzbetreiber-Daten, OpenInfraMap)", link: "https://openinframap.org",
  eingabe: { platzhalter: "Ort, z. B. Hannover" },
  sprache: [/^(?:zeig mir (?:das |die )?)?(?:stromnetz|stromleitungen|hochspannungsleitungen|freileitungen|erdkabel|stromkabel|umspannwerke?)(?: (?:gibt es|sind))? (?:in|bei|um|im|am|rund um|nahe) (.+)$/],
  async laden(eingabe) {
    const o = await ortVon(eingabe);
    const d = await gemerkt(`netz:${o.lat},${o.lon}`, 24 * STUNDE, () => overpass(`[out:json][timeout:35];(nwr["power"="substation"](around:10000,${o.lat},${o.lon});way["power"~"^(line|cable|minor_line)$"](around:10000,${o.lat},${o.lon}););out center tags 1500;`));
    const el = d.elements || [];
    const uw = el.filter((e) => e.tags?.power === "substation");
    const ltg = el.filter((e) => e.tags?.power !== "substation");
    if (!el.length) return { text: `Rund um ${o.name} ist kein Stromnetz in den offenen Karten erfasst.`, zeilen: [], mitte: mitte(o, 12) };
    const kv = (v) => { const n = Math.max(...String(v || "").split(";").map(Number).filter(Number.isFinite)); return Number.isFinite(n) && n > 0 ? Math.round(n / 1000) : null; };
    const stufen = zaehle(ltg, (e) => { const v = kv(e.tags.voltage); return `${e.tags.power === "cable" ? "Erdkabel" : "Freileitung"}${v ? ` ${v} kV` : ""}`; });
    const betreiber = zaehle(el, (e) => e.tags?.operator);
    const kabel = ltg.filter((e) => e.tags.power === "cable").length;
    return {
      text: `Im Umkreis von 10 Kilometern um ${o.name} sind ${de(uw.length)} Umspannwerke und ${de(ltg.length)} Leitungsabschnitte erfasst${kabel ? `, ${de(kabel)} davon als Erdkabel` : ""}.${betreiber.length ? ` Größter Netzbetreiber dort: ${betreiber[0][0]}.` : ""}`,
      zeilen: [
        ...stufen.slice(0, 10).map(([n, c]) => ({ titel: n, wert: `${de(c)} Abschnitte`, farbe: /Erdkabel/.test(n) ? "#c77dff" : "#ffd23a" })),
        ...uw.filter((e) => e.tags?.name).slice(0, 15).map((e) => ({ titel: `Umspannwerk ${e.tags.name}`, wert: kv(e.tags.voltage) ? `${kv(e.tags.voltage)} kV` : "", unter: e.tags.operator || "" })),
      ],
      punkte: nurPunkte([...uw.map((e) => { const [la, lo] = lage(e); return punkt(la, lo, `Umspannwerk ${e.tags?.name || ""}${kv(e.tags?.voltage) ? ` · ${kv(e.tags.voltage)} kV` : ""}`, "#ff9a2a"); }),
        ...ltg.map((e) => { const [la, lo] = lage(e); return punkt(la, lo, `${e.tags.power === "cable" ? "Erdkabel" : "Leitung"}${kv(e.tags.voltage) ? ` · ${kv(e.tags.voltage)} kV` : ""}${e.tags.operator ? ` · ${e.tags.operator}` : ""}`, e.tags.power === "cable" ? "#c77dff" : "#ffd23a"); })]),
      mitte: mitte(o, 12),
    };
  },
};

// ---------- 7) Seekabel ----------
const SEEKABEL = "https://www.submarinecablemap.com/api/v3";
const seekabel = {
  id: "seekabel", titel: "Seekabel (Internet)", icon: "🌐", gruppe: GRUPPE,
  info: "Wo die Internet-Seekabel an Land kommen – die nächsten Landepunkte zu einem Ort und welche Kabel dort enden.",
  quelle: "TeleGeography Submarine Cable Map", link: "https://www.submarinecablemap.com",
  eingabe: { platzhalter: "Ort oder Küste, z. B. Sylt, Marseille, Singapur" },
  sprache: [/^(?:wo |welche |zeig mir (?:die )?)?(?:seekabel|unterseekabel|internetkabel|internet-?seekabel|tiefseekabel)(?: (?:kommen|enden|gibt es|landen))? (?:in|bei|um|im|am|an der|nahe|vor) (.+?)(?: an)?$/],
  async laden(eingabe) {
    const o = await ortVon(eingabe);
    const geo = await gemerkt("seekabel:punkte", 7 * 24 * STUNDE, () => holen(`${SEEKABEL}/landing-point/landing-point-geo.json`, { timeout: 30000 }));
    const lp = (geo.features || []).map((f) => ({ id: f.properties?.id, name: f.properties?.name || "", lon: f.geometry?.coordinates?.[0], lat: f.geometry?.coordinates?.[1] }))
      .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon)).map((p) => ({ ...p, km: km(o, p) })).sort((a, b) => a.km - b.km);
    const nah = lp.filter((p) => p.km <= 500).slice(0, 6);
    if (!nah.length) return { text: `Im Umkreis von 500 Kilometern um ${o.name} kommt kein Seekabel an Land. Der nächste Landepunkt ist ${lp[0] ? `${lp[0].name}, ${de(lp[0].km)} Kilometer entfernt` : "unbekannt"}.`, zeilen: [], punkte: lp[0] ? [punkt(lp[0].lat, lp[0].lon, lp[0].name, "#2aa8ff")] : [], mitte: mitte(o, 5) };
    const details = await Promise.allSettled(nah.map((p) => gemerkt(`seekabel:${p.id}`, 7 * 24 * STUNDE, () => holen(`${SEEKABEL}/landing-point/${encodeURIComponent(p.id)}.json`, { timeout: 15000 }))));
    const zeilen = nah.map((p, i) => {
      const k = details[i].status === "fulfilled" ? (details[i].value.cables || []).map((c) => c.name).filter(Boolean) : [];
      return { titel: p.name, wert: `${de(p.km)} km`, unter: k.length ? `${k.length} Kabel: ${kuerzen(k.join(", "), 200)}` : "", link: `https://www.submarinecablemap.com/landing-point/${encodeURIComponent(p.id)}`, kabel: k };
    });
    const alle = new Set(zeilen.flatMap((z) => z.kabel));
    return {
      text: `Der nächste Seekabel-Landepunkt zu ${o.name} ist ${nah[0].name}, ${de(nah[0].km)} Kilometer entfernt.${zeilen[0].kabel.length ? ` Dort kommen ${de(zeilen[0].kabel.length)} Kabel an, zum Beispiel ${zeilen[0].kabel.slice(0, 2).join(" und ")}.` : ""}${nah.length > 1 ? ` Im Umkreis von 500 Kilometern sind es ${de(nah.length)} Landepunkte mit ${de(alle.size)} Kabeln.` : ""}`,
      zeilen: zeilen.map(({ kabel, ...z }) => z),
      punkte: nurPunkte(nah.map((p) => punkt(p.lat, p.lon, `Landepunkt ${p.name}`, "#2aa8ff"))),
      mitte: mitte(o, 6),
    };
  },
};

// ---------- 8) Baustellen & Bauprojekte ----------
const BAU_DE = { building: "Gebäude", residential: "Wohnungen", apartments: "Wohnungen", commercial: "Gewerbe", office: "Büros", industrial: "Industrie", retail: "Läden", school: "Schule", hospital: "Krankenhaus", road: "Straße", motorway: "Autobahn", primary: "Hauptstraße", secondary: "Straße", tertiary: "Straße", residential_road: "Wohnstraße", cycleway: "Radweg", footway: "Fußweg", rail: "Bahnstrecke", tram: "Straßenbahn", subway: "U-Bahn", light_rail: "S-Bahn", bridge: "Brücke", house: "Haus", detached: "Einfamilienhaus", university: "Hochschule", hotel: "Hotel", warehouse: "Lager", yes: "" };
const baustellen = {
  id: "baustellen_welt", titel: "Baustellen & Bauprojekte", icon: "🏗️", gruppe: GRUPPE,
  info: "Was rund um einen Ort gerade gebaut wird: Gebäude, Straßen, Bahnstrecken, Baufelder – weltweit.",
  quelle: "OpenStreetMap (Bauämter, Verkehrsbehörden, Kartierer)", link: "https://www.openstreetmap.org",
  eingabe: { platzhalter: "Ort, z. B. München, Dubai" },
  sprache: [/^(?:was wird (?:gerade |alles |hier )?gebaut|welche baustellen gibt es|welche bauprojekte gibt es|bauprojekte|baustellen|neubauten|bauvorhaben) (?:in|bei|um|im|am|rund um|nahe) (.+)$/],
  async laden(eingabe) {
    const o = await ortVon(eingabe);
    const d = await gemerkt(`bau:${o.lat},${o.lon}`, 12 * STUNDE, () => overpass(`[out:json][timeout:35];(nwr["landuse"="construction"](around:4000,${o.lat},${o.lon});nwr["building"="construction"](around:4000,${o.lat},${o.lon});way["highway"="construction"](around:4000,${o.lat},${o.lon});way["railway"="construction"](around:4000,${o.lat},${o.lon}););out center tags 800;`));
    const b = (d.elements || []).map((e) => {
      const t = e.tags || {};
      const art = t.highway === "construction" ? "Straße" : t.railway === "construction" ? "Bahnstrecke" : t.building === "construction" ? "Gebäude" : "Baufeld";
      const was = BAU_DE[t.construction] ?? (t.construction ? t.construction : "");
      const [lat, lon] = lage(e);
      return { art, was, name: t.name || t["addr:street"] || "", ende: t.opening_date || t["construction:end_date"] || "", lat, lon };
    });
    if (!b.length) return { text: `Rund um ${o.name} sind gerade keine Baustellen in den offenen Karten eingetragen.`, zeilen: [], mitte: mitte(o, 13) };
    const arten = zaehle(b, (x) => x.art);
    const mitName = b.filter((x) => x.name);
    return {
      text: `Im Umkreis von 4 Kilometern um ${o.name} sind ${de(b.length)} Baustellen eingetragen: ${arten.map(([a, c]) => `${de(c)} ${a === "Baufeld" ? "Baufelder" : a === "Straße" ? "an Straßen" : a === "Bahnstrecke" ? "an Bahnstrecken" : "Gebäude"}`).join(", ")}.${mitName[0] ? ` Zum Beispiel ${mitName[0].name}${mitName[0].was ? ` (${mitName[0].was})` : ""}.` : ""}`,
      zeilen: (mitName.length ? mitName : b).slice(0, 30).map((x) => ({ titel: x.name || x.art, wert: x.art, unter: [x.was, x.ende ? `fertig geplant ${x.ende}` : ""].filter(Boolean).join(" · "), farbe: "#ff9a2a" })),
      punkte: nurPunkte(b.map((x) => punkt(x.lat, x.lon, `🏗️ ${x.name || x.art}${x.was ? ` · ${x.was}` : ""}`, "#ff9a2a"))),
      mitte: mitte(o, 13),
    };
  },
};

// ---------- 9) Schutzgebiete ----------
const schutzgebiete = {
  id: "schutzgebiete", titel: "Natur- & Schutzgebiete", icon: "🦌", gruppe: GRUPPE,
  info: "Naturschutzgebiete, Nationalparks, Wasserschutz- und Vogelschutzgebiete rund um einen Ort.",
  quelle: "OpenStreetMap (Daten der Naturschutzbehörden)", link: "https://www.protectedplanet.net",
  eingabe: { platzhalter: "Ort, z. B. Rügen, Yellowstone" },
  sprache: [/^(?:welche |zeig mir (?:die )?)?(?:naturschutzgebiete|schutzgebiete|nationalparks?|naturparks?|wasserschutzgebiete|vogelschutzgebiete)(?: (?:gibt es|sind))? (?:in|bei|um|im|am|rund um|nahe) (.+)$/],
  async laden(eingabe) {
    const o = await ortVon(eingabe);
    const d = await gemerkt(`schutz:${o.lat},${o.lon}`, 7 * 24 * STUNDE, () => overpass(`[out:json][timeout:35];(nwr["boundary"~"^(protected_area|national_park)$"](around:20000,${o.lat},${o.lon});nwr["leisure"="nature_reserve"](around:20000,${o.lat},${o.lon}););out center tags 300;`));
    const g = (d.elements || []).filter((e) => e.tags?.name).map((e) => {
      const t = e.tags;
      const [lat, lon] = lage(e);
      return { name: t.name, art: t.protection_title || (t.boundary === "national_park" ? "Nationalpark" : t.leisure === "nature_reserve" ? "Naturschutzgebiet" : "Schutzgebiet"), seit: t.start_date || "", lat, lon };
    });
    const ein = [...new Map(g.map((x) => [x.name, x])).values()];
    if (!ein.length) return { text: `Im Umkreis von 20 Kilometern um ${o.name} sind keine Schutzgebiete eingetragen.`, zeilen: [], mitte: mitte(o, 10) };
    const arten = zaehle(ein, (x) => x.art);
    return {
      text: `Im Umkreis von 20 Kilometern um ${o.name} liegen ${de(ein.length)} Schutzgebiete: ${arten.slice(0, 3).map(([a, c]) => `${de(c)}× ${a}`).join(", ")}.`,
      zeilen: ein.slice(0, 30).map((x) => ({ titel: x.name, wert: x.art, unter: x.seit ? `geschützt seit ${x.seit}` : "", farbe: "#3ddc84" })),
      punkte: nurPunkte(ein.map((x) => punkt(x.lat, x.lon, `${x.name} · ${x.art}`, "#3ddc84"))),
      mitte: mitte(o, 10),
    };
  },
};

// ---------- 10) Luft (Copernicus CAMS) ----------
const AQI = [[20, "sehr gut", "#3ddc84"], [40, "gut", "#9be15d"], [60, "mäßig", "#ffd23a"], [80, "schlecht", "#ff9a2a"], [100, "sehr schlecht", "#ff5a4a"], [Infinity, "extrem schlecht", "#c77dff"]];
const aqiStufe = (v) => AQI.find(([g]) => v <= g) || AQI[AQI.length - 1];
const luft = {
  id: "luft", titel: "Luft: Messwerte", icon: "🌬️", gruppe: GRUPPE,
  info: "Feinstaub, Stickstoffdioxid, Ozon, Schwefeldioxid und Kohlenmonoxid an jedem Ort der Welt mit europäischem Luftindex.",
  quelle: "Copernicus CAMS (EU) über Open-Meteo", link: "https://atmosphere.copernicus.eu",
  eingabe: { platzhalter: "Ort, z. B. Delhi, Paris" },
  sprache: [/^(?:wie (?:ist|sind) )?(?:die )?(?:luftwerte|luftmesswerte|luftdaten|feinstaubwerte|schadstoffwerte|luftverschmutzung|smog|feinstaub)(?: gerade| heute)? (?:in|bei|um|im|am|für|fuer|von) (.+)$/, /^wie (?:sauber|dreckig|schmutzig) ist die luft (?:in|bei|um|im|am) (.+)$/],
  async laden(eingabe) {
    const o = await ortVon(eingabe);
    const d = await gemerkt(`luft:${o.lat},${o.lon}`, STUNDE, () => holen(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${o.lat}&longitude=${o.lon}&current=european_aqi,pm10,pm2_5,nitrogen_dioxide,ozone,sulphur_dioxide,carbon_monoxide,dust&hourly=european_aqi&past_days=1&forecast_days=2&timezone=auto`));
    const c = d.current || {};
    const aqi = Number(c.european_aqi);
    if (!Number.isFinite(aqi)) throw new Error("keine Luftwerte für diesen Ort");
    const [, wort, farbe] = aqiStufe(aqi);
    const GRENZE = { pm2_5: ["Feinstaub PM2,5", 25], pm10: ["Feinstaub PM10", 50], nitrogen_dioxide: ["Stickstoffdioxid", 200], ozone: ["Ozon", 180], sulphur_dioxide: ["Schwefeldioxid", 350], carbon_monoxide: ["Kohlenmonoxid", 10000], dust: ["Saharastaub", null] };
    const zeilen = Object.entries(GRENZE).filter(([k]) => Number.isFinite(Number(c[k]))).map(([k, [name, g]]) => ({ titel: name, wert: `${de(c[k], 1)} µg/m³`, unter: g ? `EU-Grenzwert ${de(g)} µg/m³` : "", balken: g ? (Number(c[k]) / g) * 100 : undefined, farbe: g && Number(c[k]) > g ? "#ff5a4a" : "#3ddc84" }));
    const zeit = d.hourly?.time || [], w = d.hourly?.european_aqi || [];
    const verlauf = zeit.map((t, i) => ({ x: new Date(t).toLocaleString("de-DE", { weekday: "short", hour: "2-digit" }), y: Number(w[i]) })).filter((p) => Number.isFinite(p.y));
    const schlimm = zeilen.filter((z) => z.farbe === "#ff5a4a").map((z) => z.titel);
    return {
      text: `Die Luft in ${o.name} ist gerade ${wort}, europäischer Luftindex ${de(aqi)}. Feinstaub PM2,5 liegt bei ${de(c.pm2_5, 1)} Mikrogramm.${schlimm.length ? ` Über dem EU-Grenzwert: ${schlimm.join(", ")}.` : ""}`,
      zeilen: [{ titel: "Europäischer Luftindex", wert: de(aqi), unter: wort, farbe, balken: aqi }, ...zeilen],
      verlauf,
      punkte: [punkt(o.lat, o.lon, `Luftindex ${de(aqi)} · ${wort}`, farbe)].filter(Boolean),
      mitte: mitte(o, 10),
    };
  },
};

// ---------- 11) Erdbeben in der Nähe (USGS) ----------
const erdbebenNah = {
  id: "erdbeben_nah", titel: "Erdbeben in der Nähe", icon: "🌋", gruppe: GRUPPE,
  info: "Alle gemessenen Erdbeben der letzten 30 Tage im Umkreis von 500 km um einen Ort.",
  quelle: "USGS (US-Geologiebehörde, weltweites Messnetz)", link: "https://earthquake.usgs.gov",
  eingabe: { platzhalter: "Ort, z. B. Istanbul, Tokio, Island" },
  sprache: [/^(?:gab es |gibt es |welche )?(?:erdbeben|beben)(?: (?:gab es|gibt es))? (?:in der nähe von|in der naehe von|bei|um|rund um|nahe) (.+)$/, /^(?:gab es |gibt es )(?:erdbeben|beben) (?:in|im) (.+)$/],
  async laden(eingabe) {
    const o = await ortVon(eingabe);
    const start = heute(-30).iso;
    const d = await gemerkt(`usgs:${o.lat},${o.lon}:${start}`, STUNDE, () => holen(`https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&latitude=${o.lat}&longitude=${o.lon}&maxradiuskm=500&starttime=${start}&minmagnitude=2&orderby=time&limit=200`, { timeout: 20000 }));
    const b = (d.features || []).map((f) => ({ mag: Number(f.properties?.mag), ort: f.properties?.place || "", zeit: f.properties?.time, link: f.properties?.url, lon: f.geometry?.coordinates?.[0], lat: f.geometry?.coordinates?.[1], tiefe: f.geometry?.coordinates?.[2] }));
    if (!b.length) return { text: `In den letzten 30 Tagen hat es im Umkreis von 500 Kilometern um ${o.name} kein messbares Erdbeben ab Stärke 2 gegeben.`, zeilen: [], mitte: mitte(o, 6) };
    const st = [...b].sort((a, c) => c.mag - a.mag)[0];
    const farbe = (m) => (m >= 5 ? "#ff5a4a" : m >= 4 ? "#ff9a2a" : "#ffd23a");
    return {
      text: `In den letzten 30 Tagen gab es im Umkreis von 500 Kilometern um ${o.name} ${de(b.length)} Erdbeben ab Stärke 2. Das stärkste hatte Stärke ${de(st.mag, 1)}, ${de(km(o, st))} Kilometer entfernt, am ${datum(st.zeit, false)}.`,
      zeilen: b.slice(0, 30).map((x) => ({ titel: `Stärke ${de(x.mag, 1)}`, wert: `${de(km(o, x))} km`, unter: `${x.ort} · ${datum(x.zeit)} · ${de(x.tiefe)} km tief`, farbe: farbe(x.mag), link: x.link })),
      punkte: nurPunkte(b.map((x) => punkt(x.lat, x.lon, `Stärke ${de(x.mag, 1)} · ${datum(x.zeit, false)}`, farbe(x.mag)))),
      mitte: mitte(o, 6),
    };
  },
};

// ---------- 12) Meer (Copernicus Marine) ----------
const meer = {
  id: "meer", titel: "Meer: Wellen & Wasser", icon: "🌊", gruppe: GRUPPE,
  info: "Wellenhöhe, Wellenrichtung, Meerestemperatur und Strömung vor einer Küste – für Schiffe, Strand und Surfen.",
  quelle: "Copernicus Marine + DWD-Seewettermodell über Open-Meteo", link: "https://marine.copernicus.eu",
  eingabe: { platzhalter: "Küstenort, z. B. Sylt, Lissabon, Hawaii" },
  sprache: [/^(?:wie (?:warm|kalt) ist (?:das meer|die see|das wasser|die nordsee|die ostsee|das mittelmeer)|wie hoch sind die wellen|wellen|wellengang|seegang|meerestemperatur|wassertemperatur (?:im meer|der see)) (?:in|bei|vor|an|am|um) (.+)$/],
  async laden(eingabe) {
    const o = await ortVon(eingabe);
    const d = await gemerkt(`meer:${o.lat},${o.lon}`, STUNDE, () => holen(`https://marine-api.open-meteo.com/v1/marine?latitude=${o.lat}&longitude=${o.lon}&current=wave_height,wave_direction,wave_period,sea_surface_temperature,ocean_current_velocity&hourly=wave_height&forecast_days=3&timezone=auto&cell_selection=sea`));
    const c = d.current || {};
    const welle = Number(c.wave_height), temp = Number(c.sea_surface_temperature);
    if (!Number.isFinite(welle) && !Number.isFinite(temp)) return { text: `Bei ${o.name} liegt kein Meer in der Nähe – nimm einen Ort an der Küste.`, zeilen: [], mitte: mitte(o, 8) };
    const RICHT = ["Norden", "Nordosten", "Osten", "Südosten", "Süden", "Südwesten", "Westen", "Nordwesten"];
    const aus = Number.isFinite(Number(c.wave_direction)) ? RICHT[Math.round(Number(c.wave_direction) / 45) % 8] : "";
    const zeit = d.hourly?.time || [], w = d.hourly?.wave_height || [];
    return {
      text: `Vor ${o.name} sind die Wellen gerade ${de(welle, 1)} Meter hoch${aus ? ` und kommen aus ${aus}` : ""}.${Number.isFinite(temp) ? ` Das Wasser hat ${de(temp, 1)} Grad.` : ""}`,
      zeilen: [
        { titel: "Wellenhöhe", wert: `${de(welle, 1)} m`, farbe: welle > 2.5 ? "#ff5a4a" : "#2aa8ff" },
        ...(aus ? [{ titel: "Wellen aus", wert: aus }] : []),
        ...(Number.isFinite(Number(c.wave_period)) ? [{ titel: "Wellenperiode", wert: `${de(c.wave_period, 1)} s` }] : []),
        ...(Number.isFinite(temp) ? [{ titel: "Meerestemperatur", wert: `${de(temp, 1)} °C` }] : []),
        ...(Number.isFinite(Number(c.ocean_current_velocity)) ? [{ titel: "Strömung", wert: `${de(c.ocean_current_velocity, 1)} km/h` }] : []),
      ],
      verlauf: zeit.map((t, i) => ({ x: new Date(t).toLocaleString("de-DE", { weekday: "short", hour: "2-digit" }), y: Number(w[i]) })).filter((p) => Number.isFinite(p.y)),
      punkte: [punkt(d.latitude ?? o.lat, d.longitude ?? o.lon, `Wellen ${de(welle, 1)} m`, "#2aa8ff")].filter(Boolean),
      mitte: mitte(o, 8),
    };
  },
};

// ---------- 13) Orts-Check: alle Ämter auf einmal ----------
const TEILE = [luft, boden, fluss, erdbebenNah, meer];
const ortsCheck = {
  id: "orts_check", titel: "Orts-Check (alle Ämter)", icon: "🛰️", gruppe: GRUPPE,
  info: "Ein Ort, alle Behördendaten auf einmal: Luft, Boden, Fluss, Erdbeben, Meer – jeweils mit Quelle.",
  quelle: "Copernicus, ISRIC, USGS (gesammelt)", link: "https://www.copernicus.eu",
  eingabe: { platzhalter: "Ort, z. B. Lissabon" },
  sprache: [/^(?:was sagen die (?:ämter|aemter|behörden|behoerden) (?:über|ueber|zu)|amtliche daten (?:für|fuer|zu|über|ueber|von)|orts-?check(?: für| fuer| von)?|umwelt-?check(?: für| fuer| von)?|alle (?:amtlichen |öffentlichen |oeffentlichen )?daten (?:zu|über|ueber|für|fuer|von)) (.+)$/],
  async laden(eingabe) {
    const o = await ortVon(eingabe);
    const roh = await Promise.allSettled(TEILE.map((q) => q.laden(`${o.lat},${o.lon}`)));
    const ok = roh.map((r, i) => ({ q: TEILE[i], r })).filter((x) => x.r.status === "fulfilled" && x.r.value.text && (x.r.value.zeilen || []).length);
    if (!ok.length) throw new Error("keine der Quellen hat geantwortet");
    const satz = (t) => String(t).replace(/deinem Ort/g, o.name).split(/(?<=\.)\s/)[0];
    return {
      text: `${o.name}: ${ok.map((x) => satz(x.r.value.text)).join(" ")}`,
      zeilen: ok.map((x) => ({ titel: `${x.q.icon} ${x.q.titel}`, wert: x.r.value.zeilen[0]?.wert || "", unter: `${kuerzen(String(x.r.value.text).replace(/deinem Ort/g, o.name), 220)} (${x.q.quelle})`, link: x.q.link })),
      punkte: nurPunkte(ok.flatMap((x) => x.r.value.punkte || [])),
      mitte: mitte(o, 7),
    };
  },
};

export const QUELLEN = [ortsCheck, arten, baeume, fluss, boden, luft, meer, erdbebenNah, kraftwerke, stromnetz, seekabel, baustellen, schutzgebiete];
