// 3D-Welt per Sprache (v7.2.0) – ohne Claude. Zeichnet Cesium im Dashboard (dashboard/welt3d.js).
//   „Friday, zeig mir Berlin in 3D“, „der Eiffelturm in 3D“, „flieg nach Rom in 3D“, „zeig mir das in 3D“ (zuletzt gezeigter Ort),
//   „mein Zuhause in 3D“, „öffne den 3D-Globus“, „3D-Welt aus“, „Gebäude als Hologramm / echt / fotorealistisch / aus“.
// Orte findet Friday über OpenStreetMap (Photon, sonst Nominatim) – dafür braucht es keinen Schlüssel.
// Aktionen ans Dashboard: welt3d (öffnen), welt3d_ort:lat|lon|radius|name, welt3d_aus, welt3d_gebaeude:osm|google|aus|holo|echt.
import { normalize } from "./offline.js";
import { cesiumBereit } from "./cesium.js";
import { holeJson } from "./verbindungen.js";
import { finde as routenFinde, heimOrt, schoen } from "./routen.js";
import { findCountry } from "./lagezentrum.js";

const DREI_D = "(?:3 ?-?d|drei ?-?d(?:e|ee)?)";
const R_OEFFNEN = new RegExp(`^(?:öffne |oeffne |starte |zeig |mach )?(?:mir )?(?:den |die |das )?(?:${DREI_D}[ -]?(?:globus|welt|weltkarte|karte|erde|ansicht|modus|stadt|städte)|cesium(?: welt| globus)?)(?: an| auf| öffnen| starten)?$`);
const R_AUS = new RegExp(`^(?:(?:schließ|schliess|schließe|beende|mach)(?: mal)? (?:den |die |das )?${DREI_D}[ -]?(?:globus|welt|karte|ansicht|modus)?(?: aus| zu)?|${DREI_D}[ -]?(?:globus|welt|karte|ansicht|modus)? (?:aus|zu|schließen|beenden|weg))$`);
const R_ORT = new RegExp(`^(?:(?:flieg|fliege|flieg mich|bring mich|geh|gehe|reise|zoom)(?: mal| mich)? (?:nach|zu|zum|zur|in|auf|über|ueber) |zeig(?:e)? (?:mir )?|zeig mal )?(.{2,80}?) (?:in|als|im) ${DREI_D}(?:[ -](?:ansicht|globus|welt|modus))?(?: an| zeigen| sehen| anschauen)?$`);
const R_DAS = /^(?:das|dies|dieses|den ort|die stadt|das land|es|hier|dort|da)( (?:mal|bitte|auch|jetzt|noch))*$/;
const R_HEIM = /^(?:mein(?:e|en)? )?(?:zuhause|zu hause|daheim|haus|wohnung|straße|strasse|zuhaus)$/;
// Werkstatt-Wünsche nicht abfangen („zeig mir einen Ferrari in 3D“, „bau mir ein Haus in 3D“).
const R_WERKSTATT = /^(?:bau|baue|erstell|erstelle|mach|zeichne|konstruier|entwirf|modellier)|^(?:ein|eine|einen|einem|einer) |\b(?:modell|auto|motor|turbine|flugzeug|rakete|roboter|werkstatt|bauplan|grundriss|wohnung|haus|zimmer|raum|räume|raeume|gebäude|gebaeude|teil|teile|bauteil)\b/;
// v11.9.2: „zeig mir X“ / „wo ist X“ / „flieg zu X“ – nur wenn die 3D-Welt offen ist
const R_ZEIG = /^(?:zeig(?:e)?(?: mir)?(?: mal)?|wo (?:ist|liegt|steht)|flieg(?:e)?(?: mich)? (?:zu|zum|zur|nach|an)|such(?:e)?(?: mir)?) (.{2,80}?)\??$/;
const R_NICHT_ORT = /br(?:ü|ue)cke|hochhaus|wetter|termin|kalender|nachricht|news|mail|erinnerung|aufgabe|liste|rezept|video|bild|foto|film|musik|song|kurs|aktie|preis|^(?:mein|meine|meinen|deine|die nachrichten)\b/;
const FUELL = new Set(["in", "im", "bei", "am", "an", "der", "die", "das", "den", "dem", "von", "vom", "zum", "zur", "mir", "mal", "bitte"]);
const kernWorte = (x) => String(x || "").replace(/-/g, " ").split(/\s+/).filter((w) => w && !FUELL.has(w));
/** Steckt der kurze Ort („ikea“) in einer der letzten zwei Fragen mit mehr Angaben? Dann diese Angaben als Suche. */
function genauereFrage(kurz, verlauf, t) {
  if (!verlauf) return null;
  const k = kernWorte(kurz);
  if (!k.length) return null;
  const fragen = (verlauf() || []).filter((x) => x?.role === "user").map((x) => roh(x.content)).filter((x) => x && normalize(x) !== t).reverse().slice(0, 2);
  for (const f of fragen) {
    const kern = ortAusFrage(f);
    if (!kern) continue;
    const w = kernWorte(kern.replace(/ (?:im|in der|auf der|auf dem) (?:lage ?zentrum|weltgeschehen|karte|globus).*$/, ""));
    if (w.length > k.length && k.every((x) => w.includes(x))) return w.join(" ");
  }
  return null;
}
/** Kleingeschrieben, ohne „Friday,“ und Satzzeichen am Ende – aber mit „zeig mir“ (normalize schneidet das ab). */
const roh = (x) => String(x || "").toLowerCase().replace(/^(?:hey |hallo )?friday[,!]?\s*/, "").replace(/[.!?„“"]+/g, " ").replace(/\s+/g, " ").trim();
/** „zeig mir das IKEA in Berlin-Lichtenberg“ → „ikea in berlin-lichtenberg“ */
function ortAusFrage(f) {
  const z = f.match(R_ZEIG) || f.match(/^(?:wo finde ich|kennst du|was ist mit) (.{2,80}?)\??$/);
  if (!z) return null;
  return z[1].replace(/^(?:mir |mal |bitte )+/, "").replace(/^(?:das|der|die|den|dem) /, "").replace(/ (?:in|als|im) (?:3 ?-?d|drei ?-?d(?:e|ee)?).*$/, "").trim();
}
// Nur Sätze, die mit „Gebäude“ anfangen („Gebäude als Hologramm“, „mach die Gebäude aus“) – „zeig mir das Gebäude als Hologramm“ bleibt beim Beamer.
const R_GEBAEUDE = /^(?:(?:mach|schalt|schalte|zeig|stell|stelle)(?: mir)? (?:die |alle )?)?(?:3 ?d ?)?geb(?:ä|ae)ude\b/;

function gebaeudeWunsch(t) {
  if (!R_GEBAEUDE.test(t) || t.split(" ").length > 7) return null;
  if (/hologramm|holo|neon|orange|leuchten/.test(t)) return "holo";
  if (/fotorealistisch|foto ?realistisch|realistisch|google|echte städte|echte staedte/.test(t)) return "google";
  if (/openstreetmap|osm|normal|weiß|weiss|echt/.test(t)) return "echt";
  if (/\b(aus|weg|ausblenden|verstecken)\b/.test(t)) return "aus";
  if (/\b(an|ein|einblenden|zeigen)\b/.test(t)) return "osm";
  return null;
}

// ---------- v14.1.0 Lagezentrum in echtem 3D ----------
// Kevin: „Öffne mir das Lagezentrum. Zeig mir in den USA den Canyon.“ → Friday fliegt in der echten 3D-Welt (Cesium, Foto-3D)
// hin, nah genug bis zur Straßenlaterne. Dort tippt er zwei Punkte an und sagt „spann hier eine Brücke drüber“ (geobau.js).
// „Öffne Google Maps“ bleibt auch in Friday (die 3D-Karte im Lagezentrum), außer Kevin sagt ausdrücklich „im Browser“.
// Bekannte Naturwunder und Wahrzeichen mit festen Aussichtspunkten (Photon findet „den Canyon“ sonst als Dorf „Canyon“).
const WAHRZEICHEN = [
  { re: /^(?:grand )?canyon$|^gro(?:ß|ss)e(?:r|n)? canyon$/, land: ["840", null], name: "Grand Canyon", lat: 36.0800, lon: -112.1250, radius: 6000 },
  { re: /^antelope canyon$/, name: "Antelope Canyon", lat: 36.8619, lon: -111.3743, radius: 600 },
  { re: /^(?:mount )?everest$/, name: "Mount Everest", lat: 27.9881, lon: 86.9250, radius: 7000 },
  { re: /^matterhorn$/, name: "Matterhorn", lat: 45.9763, lon: 7.6586, radius: 4000 },
  { re: /^zugspitze$/, name: "Zugspitze", lat: 47.4211, lon: 10.9853, radius: 3000 },
  { re: /^kilimandscharo$|^kilimanjaro$/, name: "Kilimandscharo", lat: -3.0674, lon: 37.3556, radius: 9000 },
  { re: /^niagara ?f(?:ä|ae)lle$|^niagara$/, name: "Niagarafälle", lat: 43.0799, lon: -79.0747, radius: 1500 },
  { re: /^yosemite(?: tal| valley| nationalpark)?$/, name: "Yosemite Valley", lat: 37.7300, lon: -119.5800, radius: 5000 },
  { re: /^monument valley$/, name: "Monument Valley", lat: 36.9980, lon: -110.0985, radius: 6000 },
  { re: /^golden gate(?: br(?:ü|ue)cke| bridge)?$/, name: "Golden Gate Bridge", lat: 37.8199, lon: -122.4783, radius: 1800 },
  { re: /^freiheitsstatue$/, name: "Freiheitsstatue", lat: 40.6892, lon: -74.0445, radius: 500 },
  { re: /^uluru$|^ayers rock$/, name: "Uluru", lat: -25.3444, lon: 131.0369, radius: 4000 },
  { re: /^(?:der )?fjord$|^geirangerfjord$/, land: ["578", null], name: "Geirangerfjord", lat: 62.1049, lon: 7.0950, radius: 5000 },
  { re: /^(?:die )?(?:verdon ?schlucht|gorges du verdon)$/, name: "Verdonschlucht", lat: 43.7600, lon: 6.3500, radius: 4000 },
  { re: /^(?:der )?(?:königssee|koenigssee)$/, name: "Königssee", lat: 47.5560, lon: 12.9790, radius: 3000 },
  { re: /^(?:die )?(?:sächsische schweiz|saechsische schweiz|bastei)$/, name: "Bastei, Sächsische Schweiz", lat: 50.9620, lon: 14.0730, radius: 1800 },
];
const ARTIKEL = /^(?:der|die|das|den|dem|des) /;
/** „in den USA den Canyon“ → { was: "canyon", land: USA }, „den Canyon in den USA“ → dito, „Berlin“ → { was: "berlin" } */
export function zerlegeOrt(text) {
  let t = String(text || "").trim().replace(/^(?:mir |mal |bitte |jetzt )+/, "");
  let land = null, was = t;
  const vorn = t.match(/^(?:in|im|bei) (?:den |der |dem )?([a-zäöüß .-]{2,40}?) (?:(?:den|die|das|der|dem|einen|eine|ein) )(.{2,60})$/);
  const hinten = t.match(/^(.{2,60}?) (?:in|im) (?:den |der |dem )?([a-zäöüß .-]{2,40})$/);
  if (vorn && findCountry(vorn[1].trim())) { land = findCountry(vorn[1].trim()); was = vorn[2]; }
  else if (hinten && findCountry(hinten[2].trim())) { land = findCountry(hinten[2].trim()); was = hinten[1]; }
  was = was.replace(ARTIKEL, "").trim();
  return { was, land };
}
/** Bekanntes Naturwunder/Wahrzeichen → fester Blick, sonst null. */
export function wahrzeichen(was, land, { nurMehrdeutig = false } = {}) {
  const w = String(was || "").toLowerCase().trim();
  const z = WAHRZEICHEN.find((x) => x.re.test(w) && (!x.land || !land || x.land.includes(land.id)) && (!nurMehrdeutig || x.land));
  return z ? { name: z.name, lat: z.lat, lon: z.lon, radius: z.radius } : null;
}
// „öffne Google Maps / Google Earth / die Karte“ → Friday-eigene 3D-Karte im Lagezentrum
const R_GOOGLE_MAPS = /^(?:öffne|oeffne|starte|zeig|mach|geh auf|gehe auf)(?: mir| mal| bitte)* (?:die |den |das )?(?:google ?maps|google ?earth|google ?karte|google ?karten|karten ?app|maps|apple ?karten)(?: an| auf)?$/;
const R_IM_BROWSER = /(?:im|in|mit) (?:dem )?(?:browser|safari|chrome|firefox|tab)|auf dem (?:mac|iphone|handy)/;

const OHNE_SCHLUESSEL = "Für die 3D-Welt brauche ich deinen Cesium-Schlüssel. Öffne Verbindungen, Karte „Cesium 3D-Welt“, und füg ihn dort ein. Bitte nicht in den Chat schreiben.";

// Wie groß ist das Gebiet? Aus Photon-Ausdehnung (extent) oder Ortsart einen Blick-Radius in Metern.
const ART_RADIUS = { country: 900000, state: 220000, region: 120000, county: 60000, city: 9000, town: 4000, village: 1500, suburb: 2500, district: 3000, locality: 1500, street: 500, house: 220 };
function radiusAus(extent, art) {
  if (Array.isArray(extent) && extent.length === 4 && extent.every(Number.isFinite)) {
    const [w, n, o, s] = extent;
    const mitte = ((n + s) / 2) * Math.PI / 180;
    const dx = Math.abs(o - w) * 111320 * Math.cos(mitte), dy = Math.abs(n - s) * 110540;
    const r = Math.hypot(dx, dy) / 2;
    if (r > 50) return Math.min(2500000, Math.max(250, Math.round(r)));
  }
  return ART_RADIUS[art] || 700;
}

/** Ort über OpenStreetMap suchen (Photon mit Ausdehnung, sonst Fridays Routen-Suche). */
export async function ortFinden(text) {
  const q = String(text || "").trim();
  if (!q) return null;
  try {
    // v11.9.4: Nähe zu Kevins Zuhause bevorzugen („IKEA“ = das in Berlin, nicht in Zwolle); große Orte wie Paris bleiben Paris.
    const h = await heimOrt().catch(() => null);
    const nahe = h && Number.isFinite(+h.lat) && Number.isFinite(+h.lon) ? `&lat=${(+h.lat).toFixed(3)}&lon=${(+h.lon).toFixed(3)}` : "";
    const j = await holeJson(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=1&lang=de${nahe}`, { timeout: 8000 });
    const f = j.ok ? j.data?.features?.[0] : null;
    if (f?.geometry?.coordinates) {
      const p = f.properties || {};
      return { name: p.name || schoen(q), lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], radius: radiusAus(p.extent, p.type || p.osm_value) };
    }
  } catch { /* weiter mit der Routen-Suche */ }
  const o = await routenFinde(q); // wirft bei Netzausfall: quickCommand sagt das ehrlich
  return o ? { name: o.name || schoen(q), lat: o.lat, lon: o.lon, radius: 1500 } : null;
}

const ortAktion = (o) => `welt3d_ort:${(+o.lat).toFixed(6)}|${(+o.lon).toFixed(6)}|${Math.round(o.radius || 1500)}|${String(o.name || "").replace(/[|\n]/g, " ").slice(0, 60)}`;

/**
 * Schnellbefehl. opts.letzterOrt() liefert den zuletzt gezeigten Ort (Text) für „zeig mir das in 3D“.
 * @returns {Promise<{answer:string, actions:string[]} | null>}
 */
export async function quickCommand(text, opts = {}) {
  const t = normalize(text);
  if (!t || t.length > 140) return null;
  const finden = opts.finden || ortFinden;

  if (R_AUS.test(t)) return { answer: "3D-Welt ist zu.", actions: ["welt3d_aus"] };
  // v14.1.0: Punkte per Sprache (bei offener 3D-Karte): „setz hier einen Punkt“, „lösch die Punkte“
  if (opts.karteOffen && /^(?:setz|setze|mach|markier|markiere)(?: mir| mal| bitte)* (?:hier |da |dort )?(?:einen |den |noch einen |den zweiten |den ersten )?(?:punkt|marker|markierung)(?: [ab])?(?: hier| da| dort)?(?: hin)?$/.test(t)) return { answer: "Punkt gesetzt.", actions: ["welt3d_punkt"] };
  if (opts.karteOffen && /^(?:lösch|lösche|loesch|loesche|entfern|entferne|nimm)(?: mir| mal| bitte)* (?:die |alle |beide )?(?:punkte|marker|markierungen)(?: weg)?$|^punkte (?:weg|löschen|loeschen)$/.test(t)) return { answer: "Punkte sind weg.", actions: ["welt3d_punkte_aus"] };

  const g = gebaeudeWunsch(t);
  if (g) {
    const satz = { holo: "Gebäude leuchten jetzt als Hologramm.", echt: "Gebäude sind wieder normal.", google: "Ich zeige die Städte fotorealistisch.", aus: "Gebäude sind aus.", osm: "Gebäude sind an." }[g];
    return { answer: satz, actions: [`welt3d_gebaeude:${g}`] };
  }

  // v14.1.0 „Öffne Google Maps“ → die echte 3D-Karte im Lagezentrum (nicht extern), außer ausdrücklich im Browser
  if (R_GOOGLE_MAPS.test(t) && !R_IM_BROWSER.test(t)) {
    if (!cesiumBereit()) return { answer: OHNE_SCHLUESSEL, actions: ["verbindungen"] };
    return { answer: "Hier ist die 3D-Karte im Lagezentrum, mit echten 3D-Städten und Bergen. Sag mir einen Ort. Zum Bauen tippst du zwei Punkte an und sagst: Friday, spann hier eine Brücke drüber.", actions: ["welt3d_lage", "welt3d"] };
  }

  if (R_OEFFNEN.test(t)) {
    if (!cesiumBereit()) return { answer: OHNE_SCHLUESSEL, actions: ["verbindungen"] };
    return { answer: "Hier ist die 3D-Welt. Sag mir einen Ort, zum Beispiel „Friday, zeig mir New York in 3D“.", actions: ["welt3d"] };
  }

  let m = t.match(R_ORT);
  // v14.1.0: Im Lagezentrum fliegt „zeig mir in den USA den Canyon“ direkt in die echte 3D-Welt.
  // Ein Land allein („zeig mir Japan“) bleibt beim Globus des Lagezentrums.
  if (!m && (opts.lageOffen || opts.karteOffen)) {
    const r = roh(text), z = r.match(R_ZEIG);
    if (z && !R_WERKSTATT.test(z[1]) && !R_NICHT_ORT.test(z[1]) && !/^(?:das |die |den )?(?:lagezentrum|weltgeschehen|globus|welt|nachrichten|lage)\b/.test(z[1])) {
      const { was, land } = zerlegeOrt(z[1]);
      const nurLand = !was || findCountry(was) || (land && !was);
      const fest = nurLand ? null : wahrzeichen(was, land);
      // Bei offener 3D-Welt (ohne Lagezentrum) nur „in <Land> <Ort>“ und bekannte Wahrzeichen – der Rest geht den bisherigen Weg
      const lage = opts.lageOffen ? ["welt3d_lage"] : [];
      if (!nurLand && cesiumBereit() && (opts.lageOffen || land || fest)) {
        if (fest) return { answer: `${fest.name} in echtem 3D. Zoom ganz nah ran. Zum Bauen tipp zwei Punkte an und sag: Friday, spann hier eine Brücke drüber.`, actions: [...lage, "welt3d", ortAktion(fest)] };
        let o = null;
        try {
          for (const q of [...new Set([land ? `${was} ${land.en}` : null, land ? `${was} ${land.name}` : null, was].filter(Boolean))]) {
            o = await finden(q);
            if (o && Number.isFinite(+o.lat)) break;
            o = null;
          }
        } catch (err) { return { answer: err.message || "Der Kartendienst ist gerade nicht erreichbar.", actions: [] }; }
        if (o) return { answer: `${o.name || schoen(was)} in echtem 3D. Zum Bauen tipp zwei Punkte an und sag: Friday, spann hier eine Brücke drüber.`, actions: [...lage, "welt3d", ortAktion({ ...o, radius: Math.min(o.radius || 1500, 12000) })] };
      }
    }
  }
  // v11.9.2: Ist die 3D-Welt schon offen, reicht „zeig mir das IKEA in Berlin-Lichtenberg“ / „wo ist …“ / „flieg zu …“
  if (!m && opts.karteOffen) {
    const r = roh(text), z = r.match(R_ZEIG);
    // Nur echte Ortswünsche: „flieg zu …“, „wo ist …“ oder „zeig mir X in/bei Y“ – nicht „zeig mir das Wetter“.
    const ortig = z && (/^(?:flieg|wo )/.test(r) || / (?:in|bei|am|an der) [a-zäöüß]/.test(z[1]));
    if (ortig && !R_WERKSTATT.test(z[1]) && !R_NICHT_ORT.test(z[1])) m = z;
  }
  if (!m) return null;
  let ortText = m[1].replace(/^(?:mir |mal |bitte )+/, "").trim();
  if (R_WERKSTATT.test(ortText) && !R_HEIM.test(ortText)) return null;
  // Ohne Schlüssel bleibt „… in 3D“ beim Beamer („in groß an die Wand“, v6.10.0) wie bisher.
  if (!cesiumBereit()) return null;

  let ort = null;
  if (R_DAS.test(ortText)) {
    // „das“ ohne gezeigten Ort (z. B. ein Werkstatt-Modell): gehört dem Beamer/der Werkstatt.
    // v11.9.2: Zuerst den Ort aus Kevins letzten Fragen nehmen („zeig mir das IKEA in Berlin-Lichtenberg“ → „zeig mir das in 3D“),
    // sonst den Ort, den Friday zuletzt an der Wand gezeigt hat.
    let letzter = null, gefunden = null;
    if (opts.verlauf) {
      const fragen = (opts.verlauf() || []).filter((x) => x?.role === "user").map((x) => roh(x.content)).filter((x) => x && normalize(x) !== t).reverse().slice(0, 2);
      for (const f of fragen) {
        const kern = ortAusFrage(f);
        if (!kern || R_DAS.test(kern) || R_WERKSTATT.test(kern)) continue;
        for (const q of [kern, kern.replace(/ (?:in|bei|am|an der) /g, " ")]) {
          try { gefunden = await finden(q); } catch { gefunden = null; }
          if (gefunden && Number.isFinite(+gefunden.lat)) break;
          gefunden = null;
        }
        if (gefunden) { letzter = kern; break; }
      }
    }
    if (!letzter) letzter = opts.letzterOrt?.() || null;
    if (!letzter) return null;
    ortText = letzter;
    if (gefunden) return { answer: `${gefunden.name || schoen(ortText)} in 3D. Zum Drehen ziehen, zum Zoomen zwei Finger oder Mausrad.`, actions: ["welt3d", ortAktion({ ...gefunden, radius: Math.min(gefunden.radius || 700, 2500) })] };
  }
  if (R_HEIM.test(ortText)) {
    const h = await heimOrt().catch(() => null);
    if (!h) return { answer: "Ich kenne deine Adresse noch nicht. Trag sie unter Einstellungen, Profil ein, dann zeige ich dir dein Zuhause in 3D.", actions: ["welt3d"] };
    ort = { name: "Dein Zuhause", lat: h.lat, lon: h.lon, radius: 350 };
  } else {
    ortText = ortText.replace(/^(?:der|die|das|den|dem) /, (a) => (/^(den|dem) $/.test(a) ? "" : a));
    // v11.9.2: „das IKEA in Berlin-Lichtenberg“ findet Photon oft nicht – dann ohne Artikel und ohne „in“ nochmal.
    const ohne = ortText.replace(/^(?:der|die|das) /, "");
    const versuche = [...new Set([ortText, ohne, ohne.replace(/ (?:in|bei|am|an der) /g, " ")])];
    // v11.9.3: „das IKEA in 3D“ nach „zeig mir in Berlin Lichtenberg das IKEA“ → die genauere Frage von eben nehmen.
    const genauer = genauereFrage(ohne, opts.verlauf, t);
    if (genauer) versuche.unshift(genauer);
    // v14.1.0: „den Canyon in den USA in 3D“ → fester Aussichtspunkt
    const zo = zerlegeOrt(ohne), fest = wahrzeichen(zo.was, zo.land, { nurMehrdeutig: true });
    if (fest) return { answer: `${fest.name} in 3D. Zum Drehen ziehen, zum Zoomen zwei Finger oder Mausrad.`, actions: ["welt3d", ortAktion(fest)] };
    if (zo.land && zo.was) versuche.push(`${zo.was} ${zo.land.en}`);
    try {
      for (const q of versuche) {
        ort = await finden(q);
        if (ort && Number.isFinite(+ort.lat)) break;
      }
    } catch (err) {
      return { answer: err.message || "Der Kartendienst ist gerade nicht erreichbar.", actions: ["welt3d"] };
    }
  }
  if (!ort || !Number.isFinite(+ort.lat) || !Number.isFinite(+ort.lon)) {
    return { answer: `„${schoen(ortText)}“ finde ich auf der Karte nicht. Sag es bitte nochmal anders.`, actions: ["welt3d"] };
  }
  return { answer: `${ort.name} in 3D. Zum Drehen ziehen, zum Zoomen zwei Finger oder Mausrad.`, actions: ["welt3d", ortAktion(ort)] };
}
