// v10.3.0 Geo-Bau: Friday baut direkt an einer echten Stelle der Karte.
// Kevin schaut sich in der 3D-Welt eine Stelle an (z. B. Berlin an der Spree, IKEA-Parkplatz) und sagt:
//   „Friday, bau mir hier eine Brücke“            → Lage-Analyse (Fluss, Breite, Ufer, Schifffahrt, Pegel),
//                                                   passende Brücke mit Spannweite, Durchfahrtshöhe, Gewicht, Traglast, Rampen
//   „reiß das IKEA weg und bau hier ein Hochhaus mit 30 Etagen“ → Gebäude verschwindet, Hochhaus mit allen Kennzahlen
//   „reiß das weg“                                 → nur abreißen (Gebäude ausblenden, Bauschutt, Fläche)
//   „bau mir eine Brücke über die Spree in Berlin“ → ohne Karte: Ort + Fluss werden gesucht
// Echte, offene Daten (ohne Schlüssel): OpenStreetMap (Overpass: Gewässer, Wasserstraßenklasse, Gebäude, Parkplätze,
// Straßen, Brücken), Höhenmodell (Open-Meteo/Copernicus DEM), PEGELONLINE (Wasserstraßen- und Schifffahrtsverwaltung
// des Bundes: Wasserstand, Mittelwasser, Höchster Schifffahrtswasserstand).
// Ergebnis: Werkstatt-Bauplan (X = Brückenachse/Gebäudeachse, Y = oben, Z = quer, Meter; Wasser/Boden y = 0),
// Platzierung auf der Karte (lat, lon, Achsrichtung, abzureißende OSM-Gebäude), Skizze (SVG) und Kennzahlen.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { normalize } from "./offline.js";
import { overpass, hole } from "./dossier/netz.js";
import { ortFinden } from "./welt3d.js";
import { heimOrt } from "./routen.js";
import { COUNTRIES } from "./lagezentrum.js";
import { ortAusText, ortVomMac, fridayNachVorne, macOnline, unlesbarerBrowser } from "./kartenlink.js";
import { letzterTipp } from "./steckbrief.js";
import { statikHochhaus } from "./statik-hochhaus.js";
import { pfeilerBemessen, ueberbauBemessen, brueckenNachweise } from "./statik-tal.js";
import { pruefeStandort } from "./standortpruefung.js";
import { erkenneTunnel, planeTunnel } from "./tunnel.js";
import { erkenneMeerBruecke, planeMeerBruecke } from "./meerbruecke.js";
import { baugrundSchaetzen, windzone, nachweis, bemesseBisEsHaelt, nachweisGruppe } from "./ingenieur.js";
import { bogenSuchen, bemesseBogen, teileBogen, statikBogen, planmappe, ansageBogen } from "./talbogen.js";
import { BRUECKEN, box, zyl, rohr, profil, fahrbahn, pfeiler, auto, baeume, fmt, r3, ergebnis } from "./bauwerke.js";

const de = (v, d = 0) => fmt(v, d);
const RAD = Math.PI / 180;

// ---------- Verstehen ----------
const BAU_VERB = /(?:^|\s)(bau|baue|bauen|errichte|errichten|stell|stelle|setz|setze|plan|plane|planen|entwirf|entwerfe|mach|mache|konstruier|konstruiere|zeichne|spann|spanne|spannen|zieh|ziehe|leg|lege)(?:\s|$)/;
// v14.1.0: Seilbahn/Gondel zwischen zwei Punkten („spann mir hier eine Gondel drüber“)
const R_SEILBAHN = /(?<![a-zäöüß])(?:(pendel|sessel|kabinen|dreiseil|3s|umlauf)-?)?(?:seilbahn|seil-bahn|gondel(?:bahn|lift|zug)?|gondeln|kabinenbahn|pendelbahn|sessellift|sesselbahn|luftseilbahn|cable car)(?![a-zäöüß])/;
const SEIL_TYP = { pendel: "pendel", sessel: "sessel", kabinen: "umlauf", umlauf: "umlauf", dreiseil: "dreiseil", "3s": "dreiseil" };
const R_BRUECKE = /(?<![a-zäöüß])(?:(fu(?:ß|ss)g(?:ä|ae)nger|fu(?:ß|ss)|rad|radweg|eisenbahn|bahn|s-bahn|u-bahn|zug|stra(?:ß|ss)en|auto|autobahn|h(?:ä|ae)nge|schr(?:ä|ae)gseil|bogen|stabbogen|fachwerk|balken|holz|rahmen|tal|talbogen|bogental)-?)?br(?:ü|ue)cke(?![a-zäöüß])/;
// v11.9.4: Zahlwörter („zehn Etagen“) und Mehrfamilienhaus/Wohnhaus/Bürogebäude zählen auch
const ZAHLWORT = { zwei: 2, drei: 3, vier: 4, "fünf": 5, fuenf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, "zwölf": 12, zwoelf: 12, dreizehn: 13, vierzehn: 14, "fünfzehn": 15, fuenfzehn: 15, sechzehn: 16, siebzehn: 17, achtzehn: 18, neunzehn: 19, zwanzig: 20, "dreißig": 30, dreissig: 30, vierzig: 40, "fünfzig": 50, fuenfzig: 50 };
const R_ZAHLWORT = new RegExp(`(?:^|\\s)(${Object.keys(ZAHLWORT).join("|")})(?=\\s*-?\\s*(?:etagen|etagig|stockwerke?|st(?:ö|oe)ckig|geschosse?|geschossig))`, "g");
const R_WOHNBAU = /mehrfamilienhaus|wohnhaus|wohnblock|wohngeb(?:ä|ae)ude|plattenbau|b(?:ü|ue)rogeb(?:ä|ae)ude|b(?:ü|ue)rohaus|hotel(?:geb(?:ä|ae)ude)?(?![a-zäöüß])/;
const R_HOCH = /mehrfamilienhaus|wohnhaus|wohnblock|wohngeb(?:ä|ae)ude|plattenbau|b(?:ü|ue)rogeb(?:ä|ae)ude|b(?:ü|ue)rohaus|hochhaus|wolkenkratzer|skyscraper|tower|turm(?:haus)?(?![a-zäöüß])|b(?:ü|ue)rohochhaus|wohnturm|(\d{1,3})\s*-?\s*(?:etagen|etagig|stockwerke?|st(?:ö|oe)ckig|geschosse?|geschossig)/;
const R_ABRISS = /(?:^|\s)(rei(?:ß|ss)|reiss|rei(?:ß|ss)t|abrei(?:ß|ss)en|abreissen|abriss|weg ?rei(?:ß|ss)en|entfern|entferne|platt ?machen|plattmachen|sprengen|spreng|abtragen)(?:\s|$)|(?:^|\s)(weg|abrei(?:ß|ss)en)(?:\s|$)/;
const R_HIER = /(?:^|\s)(hier|hierhin|hierher|da|dahin|dort|dorthin|an diese stelle|an dieser stelle|an der stelle|auf die karte|in der karte|auf der karte|mitte der karte|(?:auf|an|bei) (?:dem|den|diesem|diesen|meinem|meinen) (?:punkt|pin|marker|ort)|dr(?:ü|ue)ber|hier ?r(?:ü|ue)ber|dar(?:ü|ue)ber|dazwischen|zwischen (?:den|die|meinen|beiden|zwei) (?:beiden |zwei )?(?:punkte|punkten|bergen|berge|gipfeln|stellen|h(?:ä|ae)ngen)|von (?:punkt )?a (?:nach|zu|bis) (?:punkt )?b|am punkt|am pin|am marker|beim marker|an der markierung|an die markierung|wo (?:der|mein) (?:punkt|pin|marker)|markierte(?:n|m)? (?:stelle|ort|punkt)|in google maps|auf google maps|bei google maps|in maps|in google)(?:\s|$)/;
// v10.7.1: „ich habe Google offen und einen Marker gesetzt“ → zuerst den Pin aus Google Maps nehmen, nicht die Mitte der 3D-Karte
const R_GOOGLE = /google|maps|marker|markierung|markiert|(?:^|\s)pin(?:\s|$)|stecknadel|punkt gesetzt|punkt markiert|(?:^|\s)(?:einen|ein|den) punkt(?:\s|$)/;
// v11.9.1: „bau mir dort/da eine Brücke“ zeigt meist auf Google Maps (nicht auf die 3D-Karte, das wäre „hier“)
const R_DORT = /(?:^|\s)(?:dort|dorthin|da|dahin)(?:\s|$)/;
const R_WEG = /^(?:friday )?(?:entfern|entferne|l(?:ö|oe)sch|l(?:ö|oe)sche|nimm|mach)(?: mal)? (?:die |das |den )?(?:neue |gebaute |geplante )?(?:br(?:ü|ue)cke|hochhaus|bau|modell|geb(?:ä|ae)ude|turm)(?: wieder)?(?: weg| raus| aus)?$/;
const R_PLANER = /^(?:friday )?(?:(?:öffne|oeffne|starte|zeig|zeige|mach)(?: mir)? (?:den |die |das )?)(?:bau-?planer|geo-?bau|bau-?karte|karte zum bauen|karten-?bau|stadtplaner|stadt-?planer)(?: auf| an)?$/;
const R_VIDEO = /^(?:friday )?(?:mach|mache|erstell|erstelle|nimm|dreh|drehe)(?: mir| mal| bitte)* (?:ein(?:en)? )?(?:zeitraffer|video|film|zeitraffer[- ]?video|zeitraffer[- ]?film)(?: davon| vom bau| von der br(?:ü|ue)cke| vom hochhaus| von dem bau)?(?: auf)?$|^(?:friday )?(?:(?:zeig|zeige)(?: mir)? )?(?:den bau|die br(?:ü|ue)cke|das hochhaus|das) (?:im|als) zeitraffer$/;
// v12.9.0 Bogen-Talbrücke: Bauherrenmodus (Blick vom Talgrund), Planmappe zeigen, Planmappe fürs Straßenbauamt fertig machen
const R_BAUHERR = /bauherr(?:en)?-? ?modus|(?:zeig|zeige)(?: mir)? (?:die br(?:ü|ue)cke|das|sie) (?:von unten|vom tal(?:grund)?)|(?:aus|von) (?:der )?sicht (?:vom|des|der) (?:tal|talgrund|bauherr(?:en)?)|^(?:die br(?:ü|ue)cke|sie|das) (?:von unten|vom tal(?:grund)?)$/;
const R_PLAENE = /^(?:friday )?(?:(?:zeig|zeige|öffne|oeffne|mach)(?: mir)?(?: noch ?mal)? )?(?:die |den |das )?(?:planmappe|pl(?:ä|ae)ne|bauplan|baupl(?:ä|ae)ne|planbl(?:ä|ae)tter|plan-?bl(?:ä|ae)tter)(?: auf)?$/;
const R_JA = /^(?:friday )?(?:ja|jo|jawohl|gerne|ja gerne|ja bitte|bitte|mach das|ja mach das|ja mach|mach mal|okay|ok|okay mach das|mach)(?: bitte| friday| chef| gerne)*$/;
const R_AMT = /(?:planmappe|stra(?:ß|ss)enbauamt|bauamt)/;
const R_WERKSTATT = /^(?:friday )?(?:zeig|zeige|öffne|oeffne)(?: mir)? (?:die |das |den )?(?:br(?:ü|ue)cke|hochhaus|bau|modell)(?: von der karte)? (?:in der werkstatt|als bauplan|schritt f(?:ü|ue)r schritt)$/;

const TYP_AUS_WORT = { "hänge": "haengebruecke", haenge: "haengebruecke", "schrägseil": "schraegseilbruecke", schraegseil: "schraegseilbruecke", bogen: "bogenbruecke", stabbogen: "bogenbruecke", fachwerk: "fachwerkbruecke", balken: "balkenbruecke", holz: "holzbruecke", rahmen: "rahmenbruecke", tal: "talbruecke", talbogen: "talbogen", bogental: "talbogen" };

function zahl(s) { return Number(String(s).replace(/\./g, "").replace(",", ".")); }

/** Was will Kevin bauen? → { art, hier, ortText, flussName, etagen, hoehe, nutzung, typ, abriss, abrissName } | null */
export function erkenne(text, { karteOffen = false } = {}) {
  const t = normalize(text).replace(R_ZAHLWORT, (a, w) => a.replace(w, String(ZAHLWORT[w])));
  if (!t || t.length > 240) return null;
  const hier = R_HIER.test(t);
  const bauen = BAU_VERB.test(t) || /^(?:friday )?(?:eine?n? )?(?:br(?:ü|ue)cke|hochhaus)\b/.test(t);
  const abriss = R_ABRISS.test(t) && /(rei(?:ß|ss)|abriss|abrei|entfern|spreng|platt|abtrag|weg)/.test(t);
  const b = t.match(R_BRUECKE);
  const h = t.match(R_HOCH);
  // Werkstatt-Bauteile (Gabelbrücke …) nicht abfangen.
  const bruecke = b && !/(gabel|ansaug|zahn|esels|kommando|mess|lade|hebe|waage|kabel|steck)br(?:ü|ue)cke/.test(t);
  // Ort aus dem Satz: „… über die Spree in Berlin“, „… in Hamburg“, „… am Alexanderplatz“
  const fluss = t.match(/(?:über|ueber) (?:die |den |das )?([a-zäöüß-]{3,30}(?: [a-zäöüß-]{3,20})?)(?= in | bei | am | an | zwischen |$)/);
  const ortM = t.match(/(?:^|\s)(?:in|bei|am|an der|an dem|im) ([a-zäöüß][a-zäöüß .-]{2,50}?)(?: mit | als | und |$)/);
  let ortText = ortM ? ortM[1].trim() : "";
  if (/^(der|die|das|dieser|diese|dem|den)$|stelle|karte|mitte|punkt|pin|marker|markierung|google|maps|^\d/.test(ortText)) ortText = "";
  const flussName = fluss && !/^(den fluss|die straße|die strasse|das tal|das wasser|den kanal|die bahn)$/.test(fluss[1]) ? fluss[1].replace(/ (in|bei)$/, "") : "";
  const ortsangabe = Boolean(hier || ortText || flussName || karteOffen);

  const sb = t.match(R_SEILBAHN);
  // „spann eine Brücke oder so einen Gondelzug drüber“ → erst die Brücke, ist es dafür zu weit, die Seilbahn
  if (sb && bruecke && bauen && ortsangabe && b.index < sb.index) return { ...erkenne(t.replace(R_SEILBAHN, " "), { karteOffen }), oderSeilbahn: true };
  if (sb && bauen && ortsangabe) {
    const typ = SEIL_TYP[sb[1]] || (/sessel/.test(sb[0]) ? "sessel" : /pendel|luftseilbahn/.test(sb[0]) ? "pendel" : null);
    return { art: "seilbahn", hier, ortText, typ, nutzung: "fuss" };
  }
  if (bruecke && bauen && ortsangabe) {
    const wort = (b[1] || "").replace(/-$/, "");
    const typ = TYP_AUS_WORT[wort] || null;
    const nutzung = /fu(?:ß|ss)|rad|holz/.test(wort) || /fu(?:ß|ss)g(?:ä|ae)nger|f(?:ü|ue)r fu(?:ß|ss)|radweg|fahrr(?:ä|ae)der/.test(t) ? "fuss"
      : /bahn|zug/.test(wort) || /f(?:ü|ue)r (?:die )?(?:bahn|z(?:ü|ue)ge|s-bahn|u-bahn|stra(?:ß|ss)enbahn|tram)/.test(t) ? "bahn" : "strasse";
    const spuren = t.match(/(\d|zwei|vier|sechs|acht)\s*-?\s*(?:spurig|spuren|fahrstreifen)/);
    const SP = { zwei: 2, vier: 4, sechs: 6, acht: 8 };
    const nutzungExplizit = nutzung !== "strasse" || /stra(?:ß|ss)en|auto/.test(wort) || /f(?:ü|ue)r (?:die )?(?:autos|lkw|verkehr)|autobr|stra(?:ß|ss)enbr/.test(t) || Boolean(spuren);
    return { art: "bruecke", hier, ortText, flussName, typ: typ || (nutzung === "bahn" ? null : null), nutzung, nutzungExplizit, spuren: spuren ? (SP[spuren[1]] || Number(spuren[1])) : null };
  }
  if (h && (bauen || abriss) && ortsangabe) {
    let etagen = h[1] ? Number(h[1]) : null;
    // Mehrfamilienhaus ohne Zahl: 5 Etagen, typisch für die Stadt
    if (!etagen && R_WOHNBAU.test(t) && !/hochhaus|turm|wolkenkratzer/.test(t)) etagen = 5;
    const et = t.match(/(\d{1,3})\s*-?\s*(?:etagen|etagig|stockwerke?|st(?:ö|oe)ckig|geschosse?|geschossig)/);
    if (et) etagen = Number(et[1]);
    const m = t.match(/(\d[\d.,]*)\s*(?:m|meter)\s*hoch/);
    const hoehe = m ? zahl(m[1]) : null;
    const nutzung = /b(?:ü|ue)ro|office|firma|firmen/.test(t) ? "buero" : /hotel/.test(t) ? "hotel" : "wohnen";
    return { art: "hochhaus", hier, ortText, etagen, hoehe, nutzung, abriss, abrissName: abrissName(t) };
  }
  if (abriss && (hier || karteOffen) && /(rei(?:ß|ss)|abriss|abrei|spreng|platt)/.test(t) && !bruecke && t.split(" ").length <= 9) {
    return { art: "abriss", hier: true, ortText: "", abriss: true, abrissName: abrissName(t) };
  }
  return null;
}

// „reiß das IKEA weg“ → "ikea"; „reiß das Gebäude weg“ → "" (= das Gebäude in der Mitte)
function abrissName(t) {
  const m = t.match(/(?:rei(?:ß|ss)t?|reisst?|sprenge?|entferne?|abrei(?:ß|ss)en)(?: mal)? (?:es |mal )?(?:das |den |die |dieses |diesen |diese )?([a-zäöüß0-9&' -]{2,40}?)(?: da| dort| hier)?(?: weg| ab| platt|$| und )/);
  const n = m ? m[1].trim() : "";
  if (!n || /^(gebäude|gebaeude|haus|ding|teil|alles|das|da|hier|es|halle|markt|laden|geschäft|geschaeft)$/.test(n)) return "";
  return n.replace(/ (gebäude|gebaeude|haus|markt|halle)$/, "");
}

// ---------- Geometrie (lokale Meter um einen Mittelpunkt) ----------
export function projektion(lat0, lon0) {
  const kx = 111320 * Math.cos(lat0 * RAD), ky = 110540;
  return {
    zu: (lat, lon) => [(lon - lon0) * kx, (lat - lat0) * ky],
    von: (x, y) => ({ lat: lat0 + y / ky, lon: lon0 + x / kx }),
  };
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const mul = (a, k) => [a[0] * k, a[1] * k];
const len = (a) => Math.hypot(a[0], a[1]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
function naechsterPunkt(p, a, b) {
  const ab = sub(b, a), l2 = dot(ab, ab) || 1e-9;
  const k = Math.max(0, Math.min(1, dot(sub(p, a), ab) / l2));
  return { q: add(a, mul(ab, k)), d: len(sub(p, add(a, mul(ab, k)))), richtung: mul(ab, 1 / Math.sqrt(l2)) };
}
// Strahl p + s·r gegen Strecke a–b → s (Abstand) oder null
function strahlTreffer(p, r, a, b) {
  const e = sub(b, a), den = r[0] * e[1] - r[1] * e[0];
  if (Math.abs(den) < 1e-12) return null;
  const w = sub(a, p);
  const s = (w[0] * e[1] - w[1] * e[0]) / den, u = (w[0] * r[1] - w[1] * r[0]) / den;
  return s > 0.5 && u >= 0 && u <= 1 ? s : null;
}
function imPolygon(p, ring) {
  let innen = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > p[1]) !== (yj > p[1]) && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi || 1e-12) + xi) innen = !innen;
  }
  return innen;
}
function flaeche(ring) { let a = 0; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) a += (ring[j][0] + ring[i][0]) * (ring[j][1] - ring[i][1]); return Math.abs(a / 2); }
function schwerpunkt(ring) { const n = ring.length || 1; return [ring.reduce((s, p) => s + p[0], 0) / n, ring.reduce((s, p) => s + p[1], 0) / n]; }
function abstandZuRing(p, ring) { let d = Infinity; for (let i = 0; i < ring.length; i++) d = Math.min(d, naechsterPunkt(p, ring[i], ring[(i + 1) % ring.length]).d); return imPolygon(p, ring) ? 0 : d; }
// Kleinstes umschließendes Rechteck (Drehwinkel in Grad, Seiten a ≥ b, Mitte)
export function rechteck(ring) {
  let best = null;
  for (let w = 0; w < 90; w += 1) {
    const c = Math.cos(w * RAD), s = Math.sin(w * RAD);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const [x, y] of ring) { const u = x * c + y * s, v = -x * s + y * c; x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v); }
    const A = (x1 - x0) * (y1 - y0);
    if (!best || A < best.A) {
      const um = (x0 + x1) / 2, vm = (y0 + y1) / 2;
      best = { A, w, a: x1 - x0, b: y1 - y0, mitte: [um * c - vm * s, um * s + vm * c] };
    }
  }
  if (best.b > best.a) best = { ...best, w: best.w + 90, a: best.b, b: best.a };
  return best; // w: Winkel der langen Seite gegen Osten (mathematisch, gegen den Uhrzeigersinn)
}
// mathematischer Winkel (Osten = 0, gegen Uhrzeigersinn) → Kompass-Richtung (Norden = 0, im Uhrzeigersinn)
const kompass = (wGrad) => ((90 - wGrad) % 360 + 360) % 360;

// ---------- Daten holen ----------
const BEREICH = 0.0065; // ± Grad Breite → ~700 m
function overpassAbfrage(lat, lon, art) {
  const dl = BEREICH, dlo = BEREICH / Math.cos(lat * RAD);
  const bbox = `${(lat - dl).toFixed(5)},${(lon - dlo).toFixed(5)},${(lat + dl).toFixed(5)},${(lon + dlo).toFixed(5)}`;
  const a = `${lat.toFixed(6)},${lon.toFixed(6)}`;
  const teile = art === "bruecke"
    ? [`way(around:500,${a})[waterway~"^(river|canal|stream|tidal_channel|ditch|drain|fairway)$"]`, `way(around:500,${a})[natural=water]`, `relation(around:500,${a})[natural=water]`,
      `way(around:500,${a})[waterway=riverbank]`, `relation(around:500,${a})[waterway=riverbank]`, `way(around:700,${a})[bridge][highway]`, `way(around:700,${a})[bridge][railway]`,
      `way(around:220,${a})[highway~"^(motorway|trunk|primary|secondary|tertiary|residential|unclassified|living_street|pedestrian|cycleway)$"]`]
    : [`way(around:350,${a})[building]`, `relation(around:350,${a})[building]`, `way(around:200,${a})[amenity=parking]`, `way(around:200,${a})[landuse]`,
      `way(around:200,${a})[highway~"^(motorway|trunk|primary|secondary|tertiary|residential|unclassified)$"]`];
  return `(${teile.join(";")};);out geom(${bbox});`;
}

function ringe(el, proj) {
  const r = [];
  const zuRing = (geo) => (geo || []).filter((g) => g && Number.isFinite(g.lat)).map((g) => proj.zu(g.lat, g.lon));
  if (el.type === "way") { const g = zuRing(el.geometry); if (g.length >= 2) r.push({ pts: g, rolle: "outer" }); }
  else for (const m of el.members || []) { const g = zuRing(m.geometry); if (g.length >= 2) r.push({ pts: g, rolle: m.role || "outer" }); }
  return r;
}
// Teilstücke (bei abgeschnittener Geometrie fehlen Punkte) → nur zusammenhängende Strecken
function strecken(el) {
  const out = [];
  const ways = el.type === "way" ? [el.geometry] : (el.members || []).map((m) => m.geometry);
  for (const g of ways) {
    let lauf = [];
    for (const p of g || []) {
      if (p && Number.isFinite(p.lat)) lauf.push(p); else { if (lauf.length > 1) out.push(lauf); lauf = []; }
    }
    if (lauf.length > 1) out.push(lauf);
  }
  return out;
}

async function hoehen(punkte) {
  if (!punkte.length) return [];
  const url = `https://api.open-meteo.com/v1/elevation?latitude=${punkte.map((p) => p.lat.toFixed(5)).join(",")}&longitude=${punkte.map((p) => p.lon.toFixed(5)).join(",")}`;
  const r = await hole(url, { timeout: 9000, maxAlterMs: 30 * 24 * 3600e3 });
  const e = r.daten?.elevation;
  return Array.isArray(e) ? e.map((v) => (Number.isFinite(v) ? v : null)) : [];
}

async function ortsname(lat, lon) {
  try {
    const r = await hole(`https://photon.komoot.io/reverse?lat=${lat.toFixed(6)}&lon=${lon.toFixed(6)}&lang=de&limit=1`, { timeout: 7000, maxAlterMs: 7 * 24 * 3600e3 });
    const p = r.daten?.features?.[0]?.properties;
    if (!p) return "";
    return [p.street || p.name, p.district || p.locality, p.city || p.town || p.village].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).slice(0, 3).join(", ");
  } catch { return ""; }
}

const PEGEL_API = "https://www.pegelonline.wsv.de/webservices/rest-api/v2";
async function pegel(lat, lon, flussName) {
  try {
    const r = await hole(`${PEGEL_API}/stations.json?latitude=${lat.toFixed(5)}&longitude=${lon.toFixed(5)}&radius=25&includeTimeseries=true&includeCurrentMeasurement=true&includeCharacteristicValues=true&timeseries=W`, { timeout: 9000, maxAlterMs: 15 * 60e3 });
    let liste = Array.isArray(r.daten) ? r.daten : [];
    const fn = String(flussName || "").toUpperCase().split(/[ -]/)[0];
    if (fn) { const passend = liste.filter((s) => String(s.water?.longname || s.water?.shortname || "").toUpperCase().startsWith(fn)); if (passend.length) liste = passend; else return null; }
    const proj = projektion(lat, lon);
    liste = liste.filter((s) => Number.isFinite(s.latitude)).map((s) => ({ s, d: len(proj.zu(s.latitude, s.longitude)) })).sort((a, b) => a.d - b.d);
    if (!liste.length) return null;
    const { s, d } = liste[0];
    const w = (s.timeseries || []).find((x) => x.shortname === "W") || {};
    const kenn = {};
    for (const k of w.characteristicValues || []) if (k?.shortname && Number.isFinite(k.value)) kenn[k.shortname] = k.value;
    return { name: String(s.longname || s.shortname || "").replace(/\b\p{L}+/gu, (x) => x.charAt(0) + x.slice(1).toLowerCase()), fluss: s.water?.longname || "", km: Math.round(d / 100) / 10, wert: w.currentMeasurement?.value ?? null, einheit: w.unit || "cm", MW: kenn.MW ?? null, MHW: kenn.MHW ?? null, HSW: kenn.HSW ?? null, HHW: kenn.HHW ?? null };
  } catch { return null; }
}

// ---------- Wasserstraße ----------
// Durchfahrtshöhen nach Wasserstraßenklasse (CEMT/Bundeswasserstraßen, neue Brücken über Höchstem Schifffahrtswasserstand)
const KLASSEN = {
  "0": { h: 3.2, schiff: "Sport- und Freizeitboote" },
  I: { h: 4.0, schiff: "Penichen bis 38 m Länge" },
  II: { h: 4.5, schiff: "Kempenaar-Schiffe bis 55 m" },
  III: { h: 4.5, schiff: "Gustav-Koenigs-Schiffe bis 80 m" },
  IV: { h: 5.25, schiff: "Europaschiffe bis 85 m und 1.350 Tonnen" },
  VA: { h: 5.25, schiff: "Großmotorgüterschiffe bis 110 m" },
  VB: { h: 5.25, schiff: "Schubverbände bis 185 m" },
  VIA: { h: 7.0, schiff: "Schubverbände mit vier Leichtern bis 195 m" },
  VIB: { h: 7.0, schiff: "große Schubverbände bis 195 m, drei Lagen Container" },
  VIC: { h: 9.1, schiff: "Schubverbände mit sechs Leichtern, vier Lagen Container" },
  VII: { h: 9.1, schiff: "die größten Schubverbände Europas" },
};
export function schifffahrt(tags = {}, typ = "river") {
  if (typ === "lake") return /yes|designated/.test(`${tags.boat || ""}${tags.motorboat || ""}`) ? { klasse: "0", ...KLASSEN["0"], quelle: "Boote laut OpenStreetMap" } : { klasse: null, h: 2.5, schiff: "Ruder-, Tret- und Paddelboote", quelle: "See ohne Schifffahrt" };
  const c = String(tags.CEMT || tags.cemt || "").toUpperCase().replace(/\s/g, "");
  if (KLASSEN[c]) return { klasse: c === "VA" ? "Va" : c === "VB" ? "Vb" : c.startsWith("VI") && c.length === 3 ? `VI${c[2].toLowerCase()}` : c, ...KLASSEN[c], quelle: "Wasserstraßenklasse aus OpenStreetMap" };
  const boote = /yes|designated/.test(`${tags.boat || ""}${tags.ship || ""}${tags.motorboat || ""}`);
  if (typ === "river" || typ === "canal" || typ === "fairway" || typ === "tidal_channel") return { klasse: boote || typ !== "river" ? "III" : "IV", h: boote || typ !== "river" ? 4.5 : 5.25, schiff: boote || typ !== "river" ? "Binnenschiffe bis 80 m" : "Europaschiffe bis 85 m", quelle: "geschätzt (keine Klasse in OpenStreetMap)" };
  if (boote) return { klasse: "0", ...KLASSEN["0"], quelle: "Boote laut OpenStreetMap" };
  return { klasse: null, h: 1.5, schiff: "keine Schifffahrt", quelle: "kleiner Wasserlauf" };
}

// ---------- Lage für eine Brücke ----------
function seeLage(see, { proj, P, wasserKanten, bruecken, strassen }) {
  // Startpunkt im Wasser: der Punkt selbst oder knapp hinter dem nächsten Ufer
  let Q = P;
  if (!see.drin) {
    let n = null; for (let i = 0; i < see.ring.length; i++) { const k = naechsterPunkt(P, see.ring[i], see.ring[(i + 1) % see.ring.length]); if (!n || k.d < n.d) n = k; }
    const r = sub(n.q, P), l = Math.hypot(...r) || 1;
    Q = add(n.q, mul(r, 3 / l));
  }
  let quer = null;
  for (let w = 0; w < 180; w += 4) {
    const n = [Math.cos(w * RAD), Math.sin(w * RAD)];
    let dl = Infinity, dr = Infinity;
    for (const [a, b] of wasserKanten) {
      const s1 = strahlTreffer(Q, n, a, b); if (s1 != null && s1 > 0.5) dr = Math.min(dr, s1);
      const s2 = strahlTreffer(Q, mul(n, -1), a, b); if (s2 != null && s2 > 0.5) dl = Math.min(dl, s2);
    }
    if (dl < 3000 && dr < 3000 && (!quer || dl + dr < quer.breite)) quer = { breite: dl + dr, n, dl, dr };
  }
  if (!quer) return null;
  const { n } = quer, breite = quer.breite, mitte = add(Q, mul(n, (quer.dr - quer.dl) / 2));
  const tg = see.tg, art = /pond/.test(tg.water || "") ? "Teich" : /reservoir|basin/.test(tg.water || "") ? "Becken" : "See";
  const u = n, v = [-n[1], n[0]], zuB = (p) => { const d = sub(p, mitte); return [dot(d, u), dot(d, v)]; };
  bruecken.sort((a, b) => a.d - b.d);
  return {
    gewaesser: { name: tg.name || "", art, typ: "lake", breite: Math.round(breite * 10) / 10, breiteQuelle: "schmalste Stelle am markierten Punkt, gemessen an der Uferlinie (OpenStreetMap)", tags: { CEMT: null, boat: tg.boat || null, ship: null } },
    mitte: proj.von(...mitte), achse: kompass(Math.atan2(n[1], n[0]) / RAD), flussRichtung: kompass(Math.atan2(v[1], v[0]) / RAD),
    ufer: [add(mitte, mul(n, -breite / 2)), add(mitte, mul(n, breite / 2))].map((p) => proj.von(...p)),
    uferInnen: [add(mitte, mul(n, -breite / 2 - 18)), add(mitte, mul(n, breite / 2 + 18))].map((p) => proj.von(...p)),
    bruecken: bruecken.filter((b) => b.d < 700).slice(0, 3).map((b) => ({ ...b, d: Math.round(b.d) })),
    strassen: strassen.slice(0, 6),
    kanten: wasserKanten.map(([a, b]) => [zuB(a), zuB(b)]).filter(([a, b]) => naechsterPunkt([0, 0], a, b).d < 450).slice(0, 600),
    see: true,
  };
}

export function brueckenLage(daten, lat, lon) {
  const proj = projektion(lat, lon);
  const P = [0, 0];
  const els = daten?.elements || [];
  const laeufe = [], wasserKanten = [], bruecken = [], strassen = [], seen = [];
  for (const el of els) {
    const tg = el.tags || {};
    if (tg.waterway && /^(river|canal|stream|tidal_channel|ditch|drain|fairway)$/.test(tg.waterway) && !tg.tunnel) {
      for (const s of strecken(el)) laeufe.push({ el, pts: s.map((g) => proj.zu(g.lat, g.lon)) });
    }
    if (tg.natural === "water" || tg.waterway === "riverbank") for (const r of ringe(el, proj)) {
      for (let i = 1; i < r.pts.length; i++) wasserKanten.push([r.pts[i - 1], r.pts[i]]);
      if (tg.natural === "water" && !/river|canal|stream|ditch|drain/.test(tg.water || "") && r.rolle !== "inner" && r.pts.length >= 4) seen.push({ tg, ring: r.pts });
    }
    if (tg.bridge && (tg.highway || tg.railway)) {
      const g = strecken(el)[0]; if (!g) continue;
      const pts = g.map((x) => proj.zu(x.lat, x.lon));
      let d = Infinity; for (let i = 1; i < pts.length; i++) d = Math.min(d, naechsterPunkt(P, pts[i - 1], pts[i]).d);
      bruecken.push({ name: tg["bridge:name"] || tg.name || "", art: tg.railway ? "Bahnbrücke" : tg.highway === "footway" || tg.highway === "cycleway" || tg.highway === "path" ? "Fuß-/Radbrücke" : "Straßenbrücke", d, maxweight: tg.maxweight || null });
    }
    if (tg.highway && !tg.bridge) strassen.push({ name: tg.name || "", art: tg.highway, spuren: Number(tg.lanes) || null });
  }
  // Nächster Wasserlauf (Flüsse/Kanäle bevorzugt)
  let best = null;
  for (const l of laeufe) {
    for (let i = 1; i < l.pts.length; i++) {
      const n = naechsterPunkt(P, l.pts[i - 1], l.pts[i]);
      const gross = /river|canal|fairway|tidal/.test(l.el.tags.waterway);
      const wert = n.d * (gross ? 1 : 1.8);
      if (!best || wert < best.wert) best = { ...n, wert, el: l.el };
    }
  }
  // v10.5.0 See/Teich: Steht der Punkt auf (oder dicht an) einem See, quer über die schmalste Stelle dort bauen.
  let seeTreffer = null;
  for (const see of seen) {
    const drin = imPolygon(P, see.ring), d = drin ? 0 : abstandZuRing(P, see.ring);
    if (d <= 150 && (!seeTreffer || d < seeTreffer.d)) seeTreffer = { ...see, d, drin };
  }
  if (seeTreffer && (!best || seeTreffer.drin || best.d > 40)) return seeLage(seeTreffer, { proj, P, wasserKanten, bruecken, strassen });
  if (!best || best.d > 480) return null;
  const tg = best.el.tags;
  const Q = best.q;
  // Quer zum Fluss die Ufer suchen; leicht schräg probieren und die kürzeste Querung nehmen (Flüsse sind krumm).
  const nGrund = [-best.richtung[1], best.richtung[0]];
  let quer = null;
  if (wasserKanten.length) {
    for (let w = -30; w <= 30; w += 5) {
      const c = Math.cos(w * RAD), s = Math.sin(w * RAD);
      const n = [nGrund[0] * c - nGrund[1] * s, nGrund[0] * s + nGrund[1] * c];
      let dl = Infinity, dr = Infinity;
      for (const [a, b] of wasserKanten) {
        const s1 = strahlTreffer(Q, n, a, b); if (s1 != null) dr = Math.min(dr, s1);
        const s2 = strahlTreffer(Q, mul(n, -1), a, b); if (s2 != null) dl = Math.min(dl, s2);
      }
      if (dl < 2500 && dr < 2500 && (!quer || dl + dr < quer.breite - 0.5 * Math.abs(w) / 30)) quer = { breite: dl + dr, n, dl, dr };
    }
  }
  const STANDARD = { river: 30, canal: 22, fairway: 60, tidal_channel: 40, stream: 4, ditch: 2, drain: 2 };
  const tagBreite = Number(String(tg.width || "").replace(",", "."));
  let breite, n, mitte, breiteQuelle;
  if (quer && quer.breite <= 3000) {
    breite = quer.breite; n = quer.n; mitte = add(Q, mul(n, (quer.dr - quer.dl) / 2)); breiteQuelle = "gemessen an der Uferlinie (OpenStreetMap)";
  } else {
    breite = tagBreite > 0 ? tagBreite : STANDARD[tg.waterway] || 20; n = nGrund; mitte = Q; breiteQuelle = tagBreite > 0 ? "Breite aus OpenStreetMap" : "geschätzt nach Gewässerart";
  }
  const ufer = [add(mitte, mul(n, -breite / 2)), add(mitte, mul(n, breite / 2))];
  const m = proj.von(...mitte);
  const achse = kompass(Math.atan2(n[1], n[0]) / RAD); // Brückenachse = quer zum Fluss
  const flussRichtung = kompass(Math.atan2(best.richtung[1], best.richtung[0]) / RAD);
  bruecken.sort((a, b) => a.d - b.d);
  const art = { river: "Fluss", canal: "Kanal", stream: "Bach", ditch: "Graben", drain: "Graben", fairway: "Fahrrinne", tidal_channel: "Priel" }[tg.waterway] || "Gewässer";
  // Uferlinien in Brücken-Koordinaten (für die Skizze): x entlang Achse, y quer dazu
  const u = n, v = [-n[1], n[0]]; // v = u um 90° gegen den Uhrzeigersinn → in der Skizze oben
  const zuB = (p) => { const d = sub(p, mitte); return [dot(d, u), dot(d, v)]; };
  const kanten = wasserKanten.map(([a, b]) => [zuB(a), zuB(b)]).filter(([a, b]) => naechsterPunkt([0, 0], a, b).d < 450).slice(0, 600);
  return {
    gewaesser: { name: tg.name || "", art, typ: tg.waterway, breite: Math.round(breite * 10) / 10, breiteQuelle, tags: { CEMT: tg.CEMT || null, boat: tg.boat || null, ship: tg.ship || null } },
    mitte: m, achse, flussRichtung,
    ufer: ufer.map((p) => proj.von(...p)),
    uferInnen: [add(mitte, mul(n, -breite / 2 - 18)), add(mitte, mul(n, breite / 2 + 18))].map((p) => proj.von(...p)),
    bruecken: bruecken.filter((b) => b.d < 700).slice(0, 3).map((b) => ({ ...b, d: Math.round(b.d) })),
    strassen: strassen.slice(0, 6),
    kanten,
  };
}

// ---------- Brücke bemessen ----------
const NUTZUNG = {
  strasse: { name: "Straßenbrücke", steigung: 0.04, gehweg: 2.5 },
  fuss: { name: "Fuß- und Radwegbrücke", steigung: 0.06, gehweg: 0 },
  bahn: { name: "Eisenbahnbrücke", steigung: 0.0125, gehweg: 0.8 },
};
const TYPNAME = { balkenbruecke: "Balkenbrücke aus Stahlverbund", bogenbruecke: "Stabbogenbrücke", schraegseilbruecke: "Schrägseilbrücke", haengebruecke: "Hängebrücke", fachwerkbruecke: "Fachwerkbrücke", holzbruecke: "Fußgängerbrücke aus Brettschichtholz", rahmenbruecke: "Rahmenbrücke aus Stahlbeton" };
const BAUHOEHE = { balkenbruecke: (L) => Math.max(1.2, L / 22) + 0.3, bogenbruecke: () => 1.5, schraegseilbruecke: () => 2.9, haengebruecke: () => 3.3, fachwerkbruecke: () => 1.7, holzbruecke: (L) => Math.max(0.9, L / 14) + 0.3, rahmenbruecke: (L) => Math.max(0.5, L / 17) + 0.3 };
const STAHL = { balkenbruecke: (L) => 0.16 + 0.0045 * L, bogenbruecke: (L) => 0.28 + 0.003 * L, schraegseilbruecke: (L) => 0.34 + 0.0012 * L, haengebruecke: (L) => 0.4 + 0.0008 * L, fachwerkbruecke: (L) => 0.45 + 0.004 * L, holzbruecke: () => 0.03, rahmenbruecke: (L) => 0.09 + 0.004 * L };
const EURO = { balkenbruecke: 3800, bogenbruecke: 5600, schraegseilbruecke: 7400, haengebruecke: 9500, fachwerkbruecke: 6200, holzbruecke: 3100, rahmenbruecke: 3300 };

export function waehleTyp(L, nutzung, wunsch) {
  if (wunsch && TYPNAME[wunsch] && !(wunsch === "holzbruecke" && (nutzung !== "fuss" || L > 40)) && !(wunsch === "rahmenbruecke" && L > 35)) return wunsch;
  if (nutzung === "bahn") return L <= 70 ? "fachwerkbruecke" : "bogenbruecke";
  if (nutzung === "fuss") return L <= 45 ? "balkenbruecke" : L <= 140 ? "bogenbruecke" : L <= 320 ? "schraegseilbruecke" : "haengebruecke";
  return L <= 42 ? "balkenbruecke" : L <= 170 ? "bogenbruecke" : L <= 460 ? "schraegseilbruecke" : "haengebruecke";
}

/** Rechnet alle Kennzahlen einer Brücke. */
export function bemesseBruecke({ breiteWasser, uferHoehe = [2.5, 2.5], schiff, pegelInfo = null, nutzung = "strasse", typWunsch = null, spuren = null }) {
  const N = NUTZUNG[nutzung] || NUTZUNG.strasse;
  const L = Math.max(12, Math.round(breiteWasser + 2 * Math.max(6, Math.min(25, breiteWasser * 0.08))));
  const typ = waehleTyp(L, nutzung, typWunsch);
  // Breite
  let B, fahrstreifen = 0, gleise = 0;
  if (nutzung === "fuss") B = L <= 25 ? 3.5 : L > 150 ? 6 : 5; // v10.6.0: kleiner Steg 3,5 m (Rad + Fuß, Rettungsfahrzeug passt)
  else if (nutzung === "bahn") { gleise = 2; B = 11.5; }
  else { fahrstreifen = Math.max(2, Math.min(8, spuren || 2)); B = fahrstreifen * 3.5 + 2 * 1.8 + 2 * N.gehweg; } // Spuren + Radwege + Gehwege
  if (typ === "fachwerkbruecke" && nutzung !== "bahn") B = Math.min(B, 12);
  // Hochwasser: Durchfahrt gilt über dem Höchsten Schifffahrtswasserstand (HSW), sonst 1 m Reserve über Mittelwasser
  let hwReserve = 1.0, hwQuelle = "1 m Reserve für Hochwasser";
  if (pegelInfo && Number.isFinite(pegelInfo.HSW) && Number.isFinite(pegelInfo.MW)) {
    hwReserve = Math.max(0.3, Math.min(4, (pegelInfo.HSW - pegelInfo.MW) / 100));
    hwQuelle = `Höchster Schifffahrtswasserstand am Pegel ${pegelInfo.name}: ${de(hwReserve, 2)} m über Mittelwasser`;
  } else if (pegelInfo && Number.isFinite(pegelInfo.MHW) && Number.isFinite(pegelInfo.MW)) {
    hwReserve = Math.max(0.3, Math.min(4, (pegelInfo.MHW - pegelInfo.MW) / 100));
    hwQuelle = `mittleres Hochwasser am Pegel ${pegelInfo.name}: ${de(hwReserve, 2)} m über Mittelwasser`;
  }
  let durchfahrt = schiff.h;
  const bauhoehe = BAUHOEHE[typ](L);
  let deck = Math.round((hwReserve + durchfahrt + bauhoehe) * 100) / 100; // Oberkante Fahrbahn über Mittelwasser
  // v10.6.0: Kleiner Bach ohne Boote – die Brücke liegt auf Uferhöhe (keine 80-m-Rampen), mit 1 m Luft fürs Hochwasser
  if (!schiff.klasse && breiteWasser < 25) {
    deck = Math.round(Math.max(bauhoehe + 1.2, Math.min(deck, Math.min(...uferHoehe) + 0.4)) * 100) / 100;
    durchfahrt = Math.round((deck - bauhoehe - hwReserve) * 100) / 100;
    if (durchfahrt < 0.5) { durchfahrt = Math.round((deck - bauhoehe) * 100) / 100; hwReserve = 0; hwQuelle = "kleiner Bach, Brücke auf Uferhöhe"; }
  }
  const rampen = uferHoehe.map((u) => Math.max(0, Math.round((deck - u) / N.steigung)));
  // Gewicht
  const A = L * B;
  const stahl = A * STAHL[typ](L);
  const betonDeck = typ === "rahmenbruecke" ? A * (BAUHOEHE.rahmenbruecke(L) - 0.3) + 2 * (B + 0.5) * (Math.max(1, L / 30 + 0.3)) * 1.2 : A * (nutzung === "bahn" ? 0.72 : nutzung === "fuss" ? 0.2 : 0.3); // m³ (Rahmen: Riegel + Wandköpfe)
  const ausbau = A * (nutzung === "bahn" ? 1.1 : nutzung === "fuss" ? 0.08 : 0.24); // t (Asphalt, Schotter, Kappen)
  const klein = L <= 25; // v10.6.0: kleiner Steg = kleine Widerlager (vorher 500 m³ Beton für 16 m)
  const widerlager = klein ? 2 * (B + 1) * (deck + 1.2) * 3 : 2 * (B + 4) * (deck + 3) * 6; // m³
  const pylon = typ === "schraegseilbruecke" ? 2 * (deck + L * 0.24 + 8) * 2 * 5 * 3.6 : typ === "haengebruecke" ? 2 * (deck + L * 0.22) * 2 * 5 * 5.5 + 2 * Math.min(16, 4 + L * 0.02) * Math.min(12, 3 + L * 0.015) * (B + Math.min(11, 2 + L * 0.01)) : 0; // Ankerblöcke wachsen mit der Spannweite
  const holz = typ === "holzbruecke" ? A * (0.11 + L * 0.004) * 0.5 : 0; // t Brettschichtholz (≈ 500 kg/m³)
  const ueberbau = stahl + holz + betonDeck * 2.5 + ausbau;
  const gesamt = ueberbau + (widerlager + pylon) * 2.4;
  // Traglast nach Eurocode
  let verkehr, verkehrText, lkw = 0;
  if (nutzung === "fuss") { verkehr = (5 * A) / 9.81; verkehrText = "5 kN pro m² Menschenmenge (Eurocode)"; }
  else if (nutzung === "bahn") { verkehr = gleise * (4 * 250 + 80 * Math.max(0, L - 6.4)) / 9.81; verkehrText = `Lastmodell 71 auf ${gleise} Gleisen (Eurocode)`; }
  else {
    const fb = fahrstreifen * 3.5 + 2 * 1.8, tand = [600, 400, 200];
    let kN = 0;
    for (let i = 0; i < Math.min(3, fahrstreifen); i++) kN += tand[i];
    kN += 9 * 3 * L + 2.5 * Math.max(0, fb - 3) * L + 3 * 2 * N.gehweg * L;
    verkehr = kN / 9.81; lkw = Math.max(1, Math.round(verkehr / 40)); verkehrText = "Lastmodell 1 (Eurocode), alle Spuren voll";
  }
  const kosten = (A * EURO[typ] + (rampen[0] + rampen[1]) * B * 1600) / 1e6;
  const bauzeit = Math.round(Math.min(60, 10 + L / 9 + (typ === "haengebruecke" ? 14 : typ === "schraegseilbruecke" ? 8 : 0)));
  return {
    typ, typName: TYPNAME[typ], nutzung, nutzungName: N.name, spannweite: L, breite: Math.round(B * 10) / 10, fahrstreifen, gleise,
    durchfahrt, hwReserve: Math.round(hwReserve * 100) / 100, hwQuelle, bauhoehe: Math.round(bauhoehe * 100) / 100, deck, uferHoehe, rampen, steigung: N.steigung,
    stahl: Math.round(stahl), beton: Math.round(betonDeck + widerlager + pylon), ueberbau: Math.round(ueberbau), gesamt: Math.round(gesamt),
    verkehr: Math.round(verkehr), verkehrText, lkw, kosten: Math.round(kosten * 10) / 10, bauzeit, lebensdauer: 100,
  };
}

// Artikel für Gewässer: die Spree, die Elbe – aber der Rhein, der Main, der Landwehrkanal, der Mühlbach.
const MAENNLICH = /^(rhein|main|neckar|inn|lech|regen|kocher|jagst|nil|amazonas|mississippi|po|tiber|ebro|jordan)$|kanal$|graben$|bach$|fluss$|see$|strom$/i;
export function mitArtikel(name, fall = "nom") {
  if (!name) return fall === "akk" ? "den Fluss" : "der Fluss";
  const m = MAENNLICH.test(name.trim());
  return `${m ? (fall === "akk" ? "den" : "der") : "die"} ${name}`;
}

// ---------- Bauplan Brücke (Werkstatt + Karte) ----------
function balkenbruecke(o) {
  const L = o.spannweite, B = o.breite, D = o.deck, h = o.bauhoehe - 0.3;
  const steps = [];
  const kl = L <= 25; // kleiner Steg: kleine Widerlager
  steps.push({ status: "Widerlager", sagen: "Auf beiden Ufern ein Widerlager aus Stahlbeton.", teile: [-1, 1].map((sx) => (kl
    ? box(`Widerlager ${sx < 0 ? "West" : "Ost"}`, [sx * (L / 2 + 1.5), (D - h - 0.3) / 2 - 0.6, 0], [4, D - h - 0.3 + 1.2, B + 1], "grau", "beton")
    : box(`Widerlager ${sx < 0 ? "West" : "Ost"}`, [sx * (L / 2 + 3), (D - h) / 2 - 1.5, 0], [8, D - h + 3, B + 3], "grau", "beton"))) });
  const n = Math.max(3, Math.round(B / 3.2)), t = [];
  for (let i = 0; i < n; i++) {
    const z = -B / 2 + 1 + (i * (B - 2)) / (n - 1);
    if (o.holz) {
      t.push(box("Brettschichtholz-Träger", [0, D - 0.3 - h / 2, z], [L + 6, h, 0.2 + L / 200], "braun", "holz_dunkel"));
      t.push(box("Blechabdeckung", [0, D - 0.3 + 0.01, z], [L + 6, 0.02, 0.26 + L / 200], "grau", "stahl_grau"));
      continue;
    }
    t.push(box("Hauptträger Steg", [0, D - 0.3 - h / 2, z], [L + 6, h, 0.06 + L / 2000], "grau", "stahl_grau"));
    for (const dy of [-h / 2, h / 2]) t.push(box("Hauptträger Gurt", [0, D - 0.3 - h / 2 + dy, z], [L + 6, 0.06, 0.7], "grau", "stahl_grau"));
  }
  const nq = Math.max(3, Math.round(L / 8));
  for (let i = 0; i <= nq; i++) t.push(box("Querträger", [-L / 2 - 3 + (i * (L + 6)) / nq, D - 0.3 - h * 0.6, 0], [o.holz ? 0.16 : 0.4, h * 0.6, B - 2], "grau", "stahl_grau"));
  steps.push(o.holz
    ? { status: "Holzträger", sagen: `${n} Träger aus Brettschichtholz, ${de(h, 1)} Meter hoch, überspannen ${de(L)} Meter ohne Pfeiler im Wasser. Oben schützt ein Blech das Holz vor Regen.`, teile: t }
    : { status: "Stahlträger", sagen: `${n} Stahlträger, ${de(h, 1)} Meter hoch, überspannen ${de(L)} Meter ohne Pfeiler im Wasser.`, teile: t });
  steps.push({ status: "Fahrbahn", sagen: "Darauf die Betonplatte und die Fahrbahn.", teile: o.nutzung === "fuss" ? fussweg(-L / 2 - 4, L / 2 + 4, D, B) : fahrbahn({ x0: -L / 2 - 4, x1: L / 2 + 4, y: D, B, platte: 0.3, laternen: 30, autos: Math.min(4, Math.round(L / 14)) }) });
  return { steps, ende: L / 2 + 4 };
}
/** v11.8.0 Rahmenbrücke aus Stahlbeton: zwei Wände und die Platte als ein Stück, ohne Lager und Fugen. */
export function rahmenbruecke(o) {
  const L = o.spannweite, B = o.breite, D = o.deck, hs = o.bauhoehe - 0.3, tw = Math.max(0.6, L / 30 + 0.3), unten = -1.5;
  const steps = [];
  const wand = (sx) => [
    box(`Rahmenwand ${sx < 0 ? "West" : "Ost"}`, [sx * (L / 2 + tw / 2), (D - 0.3 - hs + unten) / 2, 0], [tw, D - 0.3 - hs - unten, B + 0.4], "grau", "beton"),
    box(`Fundament ${sx < 0 ? "West" : "Ost"}`, [sx * (L / 2 + tw / 2), unten - 0.6, 0], [tw + 2.4, 1.2, B + 1.4], "grau", "beton", { unterirdisch: true }),
  ];
  steps.push({ status: "Rahmenwände", sagen: `Auf beiden Ufern eine Wand aus Stahlbeton, ${de(tw, 1)} Meter dick, auf einem Fundament mit Bohrpfählen.`, teile: [...wand(-1), ...wand(1)] });
  const t = [box("Rahmenriegel", [0, D - 0.3 - hs / 2, 0], [L + 2 * tw, hs, B], "grau", "beton")];
  for (const sx of [-1, 1]) {
    t.push(box("Voute", [sx * (L / 2 - 0.6), D - 0.3 - hs - 0.2, 0], [1.2, 0.4, B], "grau", "beton"));
    t.push(box("Schleppplatte", [sx * (L / 2 + tw + (4 - tw) / 2), D - 0.3 - 0.25, 0], [4 - tw, 0.3, B], "grau", "beton"));
  }
  steps.push({ status: "Rahmenriegel", sagen: `Darüber die Platte, ${de(hs, 2)} Meter dick, in einem Guss mit den Wänden betoniert. So braucht die Brücke keine Lager und keine Fugen.`, teile: t });
  steps.push({ status: "Fahrbahn", sagen: "Darauf Abdichtung und Belag.", teile: o.nutzung === "fuss" ? fussweg(-L / 2 - 4, L / 2 + 4, D, B) : fahrbahn({ x0: -L / 2 - 4, x1: L / 2 + 4, y: D, B, platte: 0.3, laternen: 30, autos: 0 }) });
  return { steps, ende: L / 2 + 4 };
}
function fussweg(x0, x1, y, B) {
  const L = x1 - x0, xm = (x0 + x1) / 2, t = [box("Gehwegplatte", [xm, y - 0.15, 0], [L, 0.3, B], "grau", "beton_hell"), box("Belag", [xm, y + 0.02, 0], [L, 0.04, B - 0.4], "braun", "holz_dunkel")];
  for (const s of [-1, 1]) {
    const z = s * (B / 2 - 0.08);
    t.push(rohr("Handlauf", [[x0, y + 1.3, z], [x1, y + 1.3, z]], 0.07, "chrom", "edelstahl"));
    t.push(box("Glasbrüstung", [xm, y + 0.65, z], [L, 1.1, 0.03], "glas", null));
  }
  return t;
}

function rampenTeile(o, x, seite, ufer, laenge) {
  if (laenge < 2) return [];
  const s = seite, B = o.breite, D = o.deck;
  const pts = [[x, D - 0.4], [x + s * laenge, ufer], [x + s * laenge, ufer - 1.2], [x, ufer - 1.2]].map(([a, b]) => [a, b]);
  const t = [profil(`Rampe ${s < 0 ? "West" : "Ost"}`, s < 0 ? pts.reverse() : pts, 0, B, "grau", "beton")];
  const L = laenge, ang = Math.atan2(ufer - D, s * L) * 180 / Math.PI;
  const lang = Math.hypot(L, D - ufer), xm = x + s * L / 2, ym = (D + ufer) / 2, dreh = { drehung: [0, 0, r3(ang)] };
  t.push(box(`Rampe Belag ${s < 0 ? "West" : "Ost"}`, [xm, ym + 0.06, 0], [lang, 0.12, B - 2], "schwarz", "asphalt", dreh));
  // Kappen + Geländer auch auf der Rampe, Stützmauer-Abdeckung außen
  for (const z of [-1, 1]) {
    t.push(box("Rampe Kappe", [xm, ym + 0.2, z * (B / 2 - 0.5)], [lang, 0.3, 1], "grau", "beton_hell", dreh));
    t.push(rohr("Rampe Handlauf", [[x, D + 1.35, z * (B / 2 - 0.2)], [x + s * L, ufer + 1.35, z * (B / 2 - 0.2)]], 0.08, "chrom", "edelstahl"));
    t.push(box("Rampe Geländer Füllstäbe", [xm, ym + 0.95, z * (B / 2 - 0.2)], [lang, 1.0, 0.025], "grau", "gitter", dreh));
  }
  return t;
}

function gelaendeTeile(o, lage) {
  const W = lage.gewaesser.breite, L = o.spannweite, [hl, hr] = o.uferHoehe, ende = Math.max(L / 2 + 30, o.ende + Math.max(...o.rampen) + 30), tiefe = Math.max(120, o.breite * 6);
  const t = [box("Fluss", [0, -0.6, 0], [W + 8, 1.2, tiefe], "blau", "fluss", { umgebung: true }), box("Flussbett", [0, -3, 0], [W + 12, 3, tiefe], "braun", "erde", { umgebung: true })];
  for (const [s, h] of [[-1, hl], [1, hr]]) {
    const pts = [[W / 2 - 3, -3.5], [W / 2, 0.2], [W / 2 + Math.max(2, h * 1.2), h], [ende, h], [ende, -3.5]].map(([x, y]) => [s * x, y]);
    t.push({ ...profil(`Ufer ${s < 0 ? "West" : "Ost"}`, s < 0 ? pts.reverse() : pts, 0, tiefe, "gruen", "gras"), umgebung: true });
  }
  t.push(...baeume([-(L / 2 + 14), L / 2 + 14], 0, o.breite + 8, 2).map((p, i) => ({ ...p, pos: [p.pos[0], p.pos[1] + (i < 4 ? hl : hr), p.pos[2]], umgebung: true })));
  return t;
}

// ---------- Echte Ausstattung: Querschnitt, Kappen, Markierungen, Geländer, Verkehr, Widerlager ----------
const AUSBAU_WEG = /^(Asphalt|Gehweg (links|rechts)|Randlinie|Mittellinie|Handlauf|Geländerholm|Geländerpfosten|Laternenmast|Laternenarm|Leuchte|Auto |Rad$|Gehwegplatte|Belag|Glasbrüstung)/;

/** Querschnitt der Brücke wie im Regelquerschnitt (RQ): von außen nach innen. */
export function querschnitt(Bp, b) {
  if (b.nutzung === "fuss") {
    const kappe = 0.5, weg = Math.max(2.5, Bp - 2 * kappe);
    return { art: "fuss", kappe, weg, text: `${de(kappe, 2)} m Kappe + ${de(weg, 2)} m Geh- und Radweg + ${de(kappe, 2)} m Kappe` };
  }
  const spuren = Math.max(2, b.fahrstreifen || 2), fb = spuren * 3.5;
  let rest = (Bp - fb) / 2, rad = Math.min(1.85, Math.max(0, rest - 1.6)), geh = rest - rad;
  if (rest < 1.6) { rad = 0; geh = rest; }
  return { art: "strasse", spuren, fb, rad, geh, rest, text: `${de(geh, 2)} m Gehweg + ${rad ? `${de(rad, 2)} m Radweg + ` : ""}${spuren} × 3,50 m Fahrstreifen + ${rad ? `${de(rad, 2)} m Radweg + ` : ""}${de(geh, 2)} m Gehweg` };
}

function geländer(x0, x1, y, z, hoehe, seite) {
  const L = x1 - x0, xm = (x0 + x1) / 2, t = [];
  t.push(rohr(`Handlauf ${seite}`, [[x0, y + hoehe, z], [x1, y + hoehe, z]], 0.08, "chrom", "edelstahl"));
  t.push(box(`Geländer Untergurt ${seite}`, [xm, y + 0.12, z], [L, 0.08, 0.06], "grau", "stahl_grau"));
  t.push(box(`Geländer Füllstäbe ${seite}`, [xm, y + hoehe / 2 + 0.05, z], [L, hoehe - 0.15, 0.025], "grau", "gitter"));
  const n = Math.min(90, Math.max(2, Math.round(L / 2.5)));
  for (let i = 0; i <= n; i++) {
    const x = x0 + (i * L) / n;
    t.push(box("Geländerpfosten", [x, y + hoehe / 2, z], [0.08, hoehe, 0.06], "grau", "stahl_grau"));
    // v17.7.0 Feinteile: Fußplatte mit 2 Ankerschrauben M16 je Pfosten
    t.push(box("Geländer Fußplatte", [x, y + 0.008, z], [0.2, 0.016, 0.16], "grau", "stahl_grau"));
    for (const dx of [-0.065, 0.065]) t.push(zyl("Ankerschraube M16", [x + dx, y + 0.026, z], 0.016, 0.02, "y", "grau", "edelstahl"));
  }
  return t;
}

/** v17.7.0 Kappe: Scheinfugen alle 5 m, Kabelschacht-Deckel alle 50 m (Leerrohre für Licht/Telekom liegen in der Kappe). */
function kappeFein(x0, x1, yOben, zk, breite, seite) {
  const t = [], Lg = x1 - x0;
  const nf = Math.min(80, Math.floor(Lg / 5));
  for (let i = 1; i < nf; i++) t.push(box(`Kappe Scheinfuge ${seite}`, [x0 + (i * Lg) / nf, yOben + 0.002, zk], [0.012, 0.004, breite * 0.96], "grau", "metall_schwarz"));
  const nk = Math.min(10, Math.max(1, Math.floor(Lg / 50)));
  for (let i = 0; i < nk; i++) t.push(box("Kabelschacht-Deckel", [x0 + ((i + 0.5) * Lg) / nk, yOben + 0.004, zk], [0.6, 0.008, 0.4], "grau", "stahl_grau"));
  return t;
}

/** v17.7.0 Entwässerung: Fallrohr unter jedem Straßenablauf in die Sammelleitung unter dem Kragarm (DN 200, mit Schellen). */
function entwaesserung(x0, x1, y, zAblauf, zLeitung, seite) {
  const t = [], Lg = x1 - x0, na = Math.min(30, Math.floor(Lg / 15));
  if (!na) return t;
  const yL = y - 1.15;
  t.push(rohr(`Sammelleitung DN 200 ${seite}`, [[x0 + 1, yL, zLeitung], [x1 - 1, yL - Lg * 0.005, zLeitung]], 0.2, "grau", "stahl_grau"));
  for (let i = 1; i <= na; i++) {
    const x = x0 + (i * Lg) / (na + 1), yh = yL - ((x - x0 - 1) / Lg) * Lg * 0.005;
    t.push(rohr("Fallrohr DN 150", [[x, y - 0.25, zAblauf], [x, yh + 0.35, zAblauf], [x, yh, zLeitung]], 0.15, "grau", "stahl_grau"));
  }
  const ns = Math.min(60, Math.floor(Lg / 4));
  for (let i = 1; i < ns; i++) { const x = x0 + (i * Lg) / ns; t.push(box("Rohrschelle", [x, yL + 0.2 - ((x - x0) / Lg) * Lg * 0.005, zLeitung], [0.06, 0.4, 0.05], "grau", "metall_schwarz")); }
  return t;
}

/** Fahrbahn-Ausbau einer Straßenbrücke: Kappen, Gesims, Bord, Rad-/Gehweg, Markierungen, Geländer, Laternen, Abläufe, Übergänge, Verkehr. */
function ausbauStrasse(x0, x1, y, Bp, q, L) {
  const t = [], Lg = x1 - x0, xm = (x0 + x1) / 2;
  t.push(box("Asphalt Fahrbahn", [xm, y + 0.04, 0], [Lg, 0.08, q.fb], "schwarz", "asphalt"));
  for (const s of [-1, 1]) {
    const seite = s < 0 ? "links" : "rechts", zi = s * q.fb / 2, zk = s * (q.fb / 2 + q.rest / 2);
    t.push(box(`Kappe ${seite}`, [xm, y + 0.11, zk], [Lg, 0.22, q.rest], "grau", "beton_hell"));
    t.push(box(`Gesims ${seite}`, [xm, y - 0.2, s * (Bp / 2 - 0.15)], [Lg, 0.9, 0.36], "grau", "beton"));
    t.push(box(`Bordstein ${seite}`, [xm, y + 0.1, zi + s * 0.1], [Lg, 0.22, 0.2], "grau", "granit"));
    if (q.rad) {
      const zr = zi + s * (0.2 + q.rad / 2);
      t.push(box(`Radweg ${seite}`, [xm, y + 0.235, zr], [Lg, 0.03, q.rad], "rot", "asphalt_rot"));
      t.push(box(`Radweg Linie ${seite}`, [xm, y + 0.252, zi + s * (0.2 + q.rad)], [Lg, 0.006, 0.12], "weiss", "markierung"));
    }
    t.push(box(`Randlinie ${seite}`, [xm, y + 0.085, zi - s * 0.375], [Lg, 0.008, 0.25], "weiss", "markierung"));
    t.push(...kappeFein(x0, x1, y + 0.22, zk, q.rest, seite));
    t.push(...entwaesserung(x0, x1, y, zi - s * 0.3, s * (Bp / 2 - 1.1), seite));
    t.push(...geländer(x0, x1, y + 0.22, s * (Bp / 2 - 0.2), q.rad ? 1.3 : 1.1, seite));
    // Straßenabläufe am Bord, alle 15 m
    const na = Math.min(30, Math.floor(Lg / 15));
    for (let i = 1; i <= na; i++) t.push(box("Straßenablauf", [x0 + (i * Lg) / (na + 1), y + 0.086, zi - s * 0.3], [0.5, 0.01, 0.35], "schwarz", "metall_schwarz"));
  }
  // Leitlinien zwischen den Fahrstreifen (3 m Strich, 6 m Lücke), Mitte bei 4+ Spuren doppelt durchgezogen
  for (let k = 1; k < q.spuren; k++) {
    const z = -q.fb / 2 + k * 3.5, mitte = k === q.spuren / 2;
    if (mitte && q.spuren >= 4) { for (const dz of [-0.15, 0.15]) t.push(box("Fahrstreifenbegrenzung", [xm, y + 0.085, z + dz], [Lg, 0.008, 0.15], "weiss", "markierung")); continue; }
    const n = Math.floor(Lg / 9);
    if (n > 60) { t.push(box("Leitlinie", [xm, y + 0.085, z], [Lg, 0.008, 0.12], "weiss", "markierung")); continue; }
    for (let i = 0; i < n; i++) t.push(box("Leitlinie", [x0 + 4.5 + i * 9, y + 0.085, z], [3, 0.008, 0.12], "weiss", "markierung"));
  }
  // Fahrbahnübergänge (Dehnfugen) an beiden Brückenenden
  for (const xf of L ? [-(L / 2 + 2), L / 2 + 2] : [x0 + 0.4, x1 - 0.4]) {
    t.push(box("Fahrbahnübergang", [xf, y + 0.082, 0], [0.4, 0.012, q.fb], "schwarz", "stahl_grau"));
    t.push(box("Fahrbahnübergang Lamelle", [xf, y + 0.09, 0], [0.08, 0.01, q.fb], "grau", "edelstahl"));
  }
  // LED-Mastleuchten wechselseitig alle 32 m (auf dem Land ohne Straße: keine)
  const nl = q.laendlich ? 0 : Math.max(2, Math.round(Lg / 32));
  for (let i = 0; i < nl; i++) {
    const s = i % 2 ? 1 : -1, x = x0 + ((i + 0.5) * Lg) / nl, zl = s * (Bp / 2 - 0.7);
    t.push(zyl("Lichtmast", [x, y + 0.22 + 4.5, zl], 0.1, 9, "y", "grau", "stahl_grau", { radius2: 0.065 }));
    t.push(box("Lichtmast Fußplatte", [x, y + 0.235, zl], [0.4, 0.03, 0.4], "grau", "stahl_grau"));
    for (const [dx, dz] of [[-0.15, -0.15], [0.15, -0.15], [-0.15, 0.15], [0.15, 0.15]]) t.push(zyl("Mast-Anker M24", [x + dx, y + 0.27, zl + dz], 0.024, 0.05, "y", "grau", "edelstahl"));
    t.push(box("Mast-Klappe", [x, y + 0.22 + 0.9, zl + s * 0.1], [0.08, 0.35, 0.02], "grau", "metall_schwarz"));
    t.push(box("Lichtmast Ausleger", [x, y + 9.1, zl - s * 0.8], [0.1, 0.08, 1.6], "grau", "stahl_grau"));
    t.push(box("LED-Leuchte", [x, y + 9.02, zl - s * 1.55], [0.7, 0.1, 0.32], "grau", "metall_schwarz"));
    t.push(box("LED-Leuchtfläche", [x, y + 8.965, zl - s * 1.55], [0.6, 0.01, 0.26], "weiss", "licht"));
  }
  // v10.6.0: keine Spielzeug-Autos mehr auf der Brücke (Kevin: „sieht aus wie Spielzeug“)
  return t;
}

function ausbauFuss(x0, x1, y, Bp, q) {
  const t = [], Lg = x1 - x0, xm = (x0 + x1) / 2;
  t.push(box("Belag Geh- und Radweg", [xm, y + 0.03, 0], [Lg, 0.06, q.weg], "grau", "asphalt"));
  for (const s of [-1, 1]) {
    const seite = s < 0 ? "links" : "rechts";
    t.push(box(`Kappe ${seite}`, [xm, y + 0.08, s * (Bp / 2 - q.kappe / 2)], [Lg, 0.16, q.kappe], "grau", "beton_hell"));
    t.push(...geländer(x0, x1, y + 0.16, s * (Bp / 2 - 0.15), 1.3, seite));
    t.push(...kappeFein(x0, x1, y + 0.16, s * (Bp / 2 - q.kappe / 2), q.kappe, seite));
    const nl = q.laendlich ? 0 : Math.max(2, Math.round(Lg / 12));
    for (let i = 0; i < nl; i++) t.push(zyl("Pollerleuchte", [x0 + ((i + 0.5) * Lg) / nl, y + 0.16 + 0.5, s * (Bp / 2 - 0.4)], 0.1, 1, "y", "grau", "stahl_grau"));
  }
  t.push(box("Mittellinie Radweg", [xm, y + 0.065, 0], [Lg, 0.006, 0.12], "weiss", "markierung"));
  return t;
}

/** Widerlager mit Flügelwänden, Auflagerbank, Lagern und Pfahlgründung (Pfähle nur in der Werkstatt sichtbar). */
function widerlagerAusbau(b, Bp) {
  const t = [], L = b.spannweite, D = b.deck;
  for (const [s, i] of [[-1, 0], [1, 1]]) {
    const kl = L <= 25, xw = s * (L / 2 + 3), u = b.uferHoehe[i];
    const xa = s * (L / 2 + (b.typ === "rahmenbruecke" ? 1 + Math.max(0.6, L / 30 + 0.3) : kl ? 3.5 : 7.5));
    for (const z of [-1, 1]) {
      // v10.6.0: Flügelwand unter der Kappe (vorher standen die Wände über die Fahrbahn hinaus)
      const oben = D - 0.35, unten = Math.min(u, D - b.bauhoehe) - 1.5, lang = Math.min(8, Math.max(3, (D - u) * 1.5 + 3));
      if (oben - unten > 0.5) t.push(box(`Flügelwand ${s < 0 ? "West" : "Ost"}`, [xa + s * (lang / 2 - 1), (oben + unten) / 2, z * (Bp / 2 + 0.1)], [lang, oben - unten, 0.6], "grau", "beton"));
    }
    const nl = b.typ === "rahmenbruecke" ? 0 : Math.max(2, Math.round(Bp / 5)); // Rahmen: keine Lager
    for (let k = 0; k < nl; k++) {
      const z = -Bp / 2 + 2 + (k * (Bp - 4)) / Math.max(1, nl - 1);
      t.push(box("Lagersockel", [xw - s * 3.2, D - b.bauhoehe - 0.35, z], [1.2, 0.3, 1.2], "grau", "beton_hell"));
      t.push(box("Kalottenlager", [xw - s * 3.2, D - b.bauhoehe - 0.12, z], [0.9, 0.16, 0.9], "grau", "stahl_grau"));
      // v17.7.0: Lager-Oberplatte, 4 Ankerbolzen M30 unten + 4 Kopfbolzen oben, Verschiebungsanzeiger
      t.push(box("Lager-Oberplatte", [xw - s * 3.2, D - b.bauhoehe - 0.025, z], [1.0, 0.03, 1.0], "grau", "stahl_grau"));
      for (const [dx, dz] of [[-0.52, -0.52], [0.52, -0.52], [-0.52, 0.52], [0.52, 0.52]]) {
        t.push(zyl("Lager-Ankerbolzen M30", [xw - s * 3.2 + dx * 0.95, D - b.bauhoehe - 0.18, z + dz * 0.95], 0.03, 0.06, "y", "grau", "edelstahl"));
        t.push(zyl("Lager-Kopfbolzen M30", [xw - s * 3.2 + dx * 0.82, D - b.bauhoehe - 0.002, z + dz * 0.82], 0.028, 0.025, "y", "grau", "edelstahl"));
      }
      t.push(box("Lager-Verschiebungsanzeiger", [xw - s * 3.2, D - b.bauhoehe - 0.12, z + 0.47], [0.3, 0.06, 0.01], "gelb", "lack"));
    }
    const np = kl ? 2 : Math.max(3, Math.round((Bp + 4) / 3));
    for (const dx of kl ? [-1.5] : [-2.2, 2.2]) for (let k = 0; k < np; k++) {
      const z = -(Bp + 3) / 2 + ((k + 0.5) * (Bp + 3)) / np;
      if (kl) t.push(zyl("Bohrpfahl Ø 0,9 m", [xw + s * dx, -1.2 - 5, z * 0.6], 0.45, 10, "y", "grau", "beton", { unterirdisch: true }));
      else t.push(zyl("Bohrpfahl Ø 1,2 m", [xw + dx, -3 - 8, z], 0.6, 16, "y", "grau", "beton", { unterirdisch: true }));
    }
  }
  return t;
}

function ausstatten(steps, b, { widerlager = true } = {}) {
  if (b.nutzung === "bahn") return steps;
  let fertig = false;
  const out = steps.map((s) => {
    const platte = (s.teile || []).find((p) => p.name === "Fahrbahnplatte" || p.name === "Gehwegplatte");
    if (!platte || fertig) return s;
    fertig = true;
    const x0 = platte.pos[0] - platte.groesse[0] / 2, x1 = platte.pos[0] + platte.groesse[0] / 2, y = platte.pos[1] + platte.groesse[1] / 2, Bp = platte.groesse[2];
    const q = querschnitt(Bp, b); q.laendlich = Boolean(b.laendlich);
    const teile = s.teile.filter((p) => !AUSBAU_WEG.test(p.name)).map((p) => (p.name === "Gehwegplatte" ? { ...p, name: "Fahrbahnplatte" } : p));
    teile.push(...(q.art === "fuss" ? ausbauFuss(x0, x1, y, Bp, q) : ausbauStrasse(x0, x1, y, Bp, q, b.spannweite)));
    return { ...s, status: "Fahrbahn und Ausbau", sagen: `${s.sagen} Querschnitt: ${q.text}.`, teile };
  });
  if (!widerlager) return out;
  const platte = out.flatMap((s) => s.teile || []).find((p) => p.name === "Fahrbahnplatte");
  const Bp = platte ? platte.groesse[2] : b.breite;
  const iw = out.findIndex((s) => /Widerlager|Rahmenwände/.test(s.status));
  const wl = widerlagerAusbau(b, Bp);
  if (iw >= 0) out[iw] = { ...out[iw], sagen: `${out[iw].sagen} Mit Flügelwänden, ${b.typ === "rahmenbruecke" ? "" : "Kalottenlagern und "}${wl.filter((p) => /Bohrpfahl/.test(p.name)).length} Bohrpfählen, je ${b.spannweite <= 25 ? 10 : 16} Meter tief.`, teile: [...out[iw].teile, ...wl] };
  return out;
}

/** v10.5.0: Auch die Werkstatt-Brücken („bau mir eine Hängebrücke“) bekommen den echten Fahrbahn-Ausbau. */
export function ausbauWerkstatt(plan) {
  if (!plan || !/^(haenge|schraegseil|bogen|fachwerk|tal)bruecke$/.test(plan.vorlage || "")) return plan;
  const platte = (plan.schritte || []).flatMap((s) => s.teile || []).find((p) => p.name === "Fahrbahnplatte");
  if (!platte) return plan;
  const Bp = platte.groesse[2], spuren = Math.max(2, 2 * Math.floor((Bp - 6.8) / 7));
  const schritte = ausstatten(plan.schritte, { nutzung: "strasse", fahrstreifen: spuren, spannweite: null }, { widerlager: false });
  const n = schritte.reduce((a, s) => a + (s.teile || []).length, 0), alt = plan.konstruktion?.einzelteile;
  const zahl = (t) => (alt ? String(t).replace(new RegExp(`\\b${alt}\\b`), String(n)) : t);
  return {
    ...plan, schritte, fazit: zahl(plan.fazit),
    kennzahlen: (plan.kennzahlen || []).map((k) => (k.label === "Bauteile" ? { ...k, wert: String(n) } : k)),
    konstruktion: plan.konstruktion ? { ...plan.konstruktion, einzelteile: n } : plan.konstruktion,
  };
}

// ---------- Statik: Maße, Gewichte, Lasten (Eurocode) ----------
// Schiffsanprall Binnenschiffe nach EN 1991-1-7, Tabelle C.3: [frontal, seitlich] in MN
const ANPRALL = { I: [2, 1], II: [3, 1.5], III: [4, 2], IV: [5, 2.5], Va: [8, 3.5], Vb: [10, 4], VIa: [10, 4], VIb: [14, 5], VIc: [17, 8], VII: [20, 10] };

export function statikBruecke(b, lage) {
  const L = b.feld || b.spannweite, Bp = b.typ === "balkenbruecke" ? b.breite : b.typ === "bogenbruecke" ? b.breite - 1.2 : b.breite;
  const q = querschnitt(Bp, b);
  const ende = b.typ === "talbruecke" ? b.spannweite / 2 + 4 : b.typ === "haengebruecke" ? L / 2 + L * 0.38 : b.typ === "schraegseilbruecke" ? L / 2 + L * 0.42 : L / 2 + 4;
  const gesamtLaenge = Math.round(2 * ende + b.rampen[0] + b.rampen[1]);
  const masse = [
    ["Gesamtlänge mit Rampen", `${de(gesamtLaenge)} m`], ["Stützweite Hauptfeld", `${de(L)} m`],
    ["Breite zwischen den Geländern", `${de(Bp - 0.4, 2)} m`], ["Querschnitt", q.text],
    ["Bauhöhe Überbau", `${de(b.bauhoehe, 2)} m`], [b.typ === "talbruecke" ? "Fahrbahn über deinem Punkt" : "Fahrbahn über Mittelwasser", `${de(b.deck, 2)} m`],
    b.typ === "talbruecke" ? ["Frei unter der Brücke", `${de(b.durchfahrt, 1)} m bis zum Talgrund`] : ["Lichte Durchfahrt", `${de(b.durchfahrt, 2)} m hoch × ${de(lage?.gewaesser?.breite || L)} m breit`],
    ["Längsneigung Rampen", `${de(b.steigung * 100, 1)} %`],
  ];
  if (b.typ === "bogenbruecke") { const n = Math.round(L / 7); masse.push(["Bogenstich", `${de(L * 0.18, 1)} m (1/${de(1 / 0.18, 1)} der Spannweite)`], ["Hänger", `${2 * (n - 1)} Stück, alle ${de(L / n, 2)} m, Rundstahl Ø 100 mm`], ["Bogenrohr", `Ø ${de(Math.max(1.4, L / 90) * 1000)} mm, S355`]); }
  if (b.typ === "schraegseilbruecke") masse.push(["Pylonhöhe über Fahrbahn", `${de(L * 0.24 + 8, 1)} m`], ["Schrägseile", `${4 * Math.max(6, Math.round(L / 24))} Stück, Litzenbündel`]);
  if (b.typ === "haengebruecke") masse.push(["Pylonhöhe über Fahrbahn", `${de(L * 0.22, 1)} m`], ["Tragkabel", `2 Stück, Durchhang ${de(L / 10, 1)} m`]);
  if (b.typ === "balkenbruecke") masse.push(["Hauptträger", `${Math.max(3, Math.round(b.breite / 3.2))} geschweißte I-Träger, ${de(b.bauhoehe - 0.3, 2)} m hoch`]);
  if (b.typ === "rahmenbruecke") masse.push(["Tragwerk", `Stahlbeton-Rahmen: Platte ${de(b.bauhoehe - 0.3, 2)} m, Wände ${de(Math.max(0.6, b.spannweite / 30 + 0.3), 2)} m, ohne Lager und Fugen`]);
  if (b.typ === "holzbruecke") masse.push(["Hauptträger", `${Math.max(3, Math.round(b.breite / 3.2))} Brettschichtholz-Träger GL28h, ${de(b.bauhoehe - 0.3, 2)} m hoch, mit Blechabdeckung`]);
  // Gewichte
  const ausbauT = Math.round(L * Bp * (b.nutzung === "fuss" ? 0.12 : 0.36));
  const betonUeberbauT = Math.round(b.ueberbau - b.stahl - ausbauT > 0 ? b.ueberbau - b.stahl - ausbauT : b.ueberbau * 0.4);
  const gProM = (b.ueberbau * 9.81) / b.spannweite; // kN/m
  const gewicht = [
    ["Stahlbau", `${de(b.stahl)} t`], ["Betonfahrbahnplatte", `${de(betonUeberbauT)} t`], ["Ausbau (Asphalt, Kappen, Geländer)", `${de(ausbauT)} t`],
    ["Überbau gesamt", `${de(b.ueberbau)} t`], ["Widerlager und Gründung", `${de(b.gesamt - b.ueberbau)} t`], ["Bauwerk gesamt", `${de(b.gesamt)} t`],
    ["Eigengewicht je Meter", `${de(gProM, 0)} kN/m (${de(gProM / 9.81, 1)} t/m)`],
  ];
  // Lasten
  const last = [];
  let qProM;
  if (b.nutzung === "strasse") {
    const fb = q.fb, td = [300, 200, 100].slice(0, Math.min(3, q.spuren));
    last.push(["Verkehr (LM1, EN 1991-2)", `Doppelachsen ${td.map((x) => `2 × ${x}`).join(" / ")} kN`], ["Flächenlast", `9 kN/m² auf Spur 1, 2,5 kN/m² auf dem Rest`], ["Geh- und Radweg", "5 kN/m² Menschengedränge"]);
    qProM = 9 * 3 + 2.5 * Math.max(0, fb - 3) + 5 * 2 * q.rest + (2 * td.reduce((s, x) => s + x, 0)) / L;
  } else { last.push(["Verkehr (EN 1991-2)", "5 kN/m² Menschengedränge, Dienstfahrzeug 12 t"]); qProM = 5 * Bp; }
  const qw = 0.8, wind = qw * 1.3 * (b.bauhoehe + 2) * L; // kN
  const dT = 35, dL = 12e-6 * dT * L * 1000; // mm
  const M = ((1.35 * gProM + 1.5 * qProM) * L * L) / 8 / 1000; // MNm
  const fA = b.typ === "talbruecke" ? 1.1 : 0.5; // Durchlaufträger: Innenstütze trägt ~1,1 Felder
  const auflager = ((gProM + qProM) * L * fA) / 1000; // MN je Brückenende bzw. Pfeiler
  const nl = Math.max(2, Math.round(Bp / 5));
  last.push(
    ["Verkehrslast je Meter", `${de(qProM, 0)} kN/m`], ["Größtes Biegemoment (1,35 G + 1,5 Q)", `${de(M, 0)} MNm in Feldmitte`],
    [b.typ === "talbruecke" ? "Auflagerkraft je Pfeiler" : "Auflagerkraft je Brückenende", `${de(auflager, 1)} MN, ${de((auflager * 1000) / nl / 9.81)} t je Lager (${nl} Lager)`],
    ["Wind quer (Windzone 2)", `${de(wind)} kN bei ${de(qw, 1)} kN/m²`], ["Temperatur ±35 K", `Längenänderung ±${de(dL)} mm an den Fahrbahnübergängen`],
  );
  const kl = lage?.schiff?.klasse, an = kl && ANPRALL[kl];
  if (an) last.push(["Schiffsanprall (EN 1991-1-7)", `Klasse ${kl}: ${de(an[0])} MN frontal, ${de(an[1], 1)} MN seitlich auf die Widerlager`]);
  last.push(["Bemessungslebensdauer", "100 Jahre, Stahl S355, Beton C35/45"]);
  if (b.typ === "rahmenbruecke") {
    // v11.8.0: Rahmen – eingespannt in die Wände: Eckmoment ~ qL²/12, Feldmoment ~ qL²/24; keine Lager
    const qd = 1.35 * gProM + 1.5 * qProM, hs = b.bauhoehe - 0.3, tw = Math.max(0.6, L / 30 + 0.3);
    const Mecke = (qd * L * L) / 12 / 1000, Mfeld = (qd * L * L) / 24 / 1000; // MNm
    const as = (M) => ((M / Bp) / (0.9 * (hs - 0.06) * 435)) * 1e4; // cm² je m Breite, B500, f_yd 435 N/mm²
    const i = last.findIndex(([l]) => /Größtes Biegemoment/.test(l));
    if (i >= 0) last[i] = ["Biegemoment (1,35 G + 1,5 Q)", `${de(Mecke, 1)} MNm in den Rahmenecken, ${de(Mfeld, 1)} MNm in Feldmitte`];
    const j = last.findIndex(([l]) => /Auflagerkraft/.test(l));
    if (j >= 0) last[j] = ["Last je Rahmenwand", `${de(auflager, 1)} MN (${de((auflager * 1000) / 9.81)} t) – geht ohne Lager direkt in die Wand`];
    const k = last.findIndex(([l]) => /Temperatur/.test(l));
    if (k >= 0) last[k] = ["Temperatur ±35 K", `±${de(dL)} mm – die Wände biegen sich ein wenig mit, keine Fugen nötig`];
    const zeilen = [
      ["Lager", "keine – Platte und Wände sind ein Stück Beton"],
      ["Platte in den Ecken", `${de(hs, 2)} m dick, Voute 1,2 × 0,4 m`], ["Wanddicke", `${de(tw, 2)} m`],
      ["Bewehrung oben in den Ecken", `ca. ${de(as(Mecke), 0)} cm² je Meter Breite (B500)`], ["Bewehrung unten in Feldmitte", `ca. ${de(as(Mfeld), 0)} cm² je Meter Breite`],
      ["Gründung", `Bohrpfähle unter jeder Wand, Beton C35/45`],
    ];
    return [
      { titel: "Maße", zeilen: masse.map(([label, wert]) => ({ label, wert })) },
      { titel: "Gewicht", zeilen: gewicht.map(([label, wert]) => ({ label, wert })) },
      { titel: "Belastung (Eurocode)", zeilen: last.map(([label, wert]) => ({ label, wert })) },
      { titel: "Rahmenecke und Gründung", zeilen: zeilen.map(([label, wert]) => ({ label, wert })) },
    ];
  }
  const la = lagerAnker({ L, Bp, gProM, qProM, nl, wind, fuss: b.nutzung === "fuss", fA, gesamtL: b.spannweite });
  const tr = /^(balkenbruecke|holzbruecke)$/.test(b.typ) ? traegerNachweis(b, { L, Bp, M, qProM }) : null;
  return [
    { titel: "Maße", zeilen: masse.map(([label, wert]) => ({ label, wert })) },
    { titel: "Gewicht", zeilen: gewicht.map(([label, wert]) => ({ label, wert })) },
    { titel: "Belastung (Eurocode)", zeilen: last.map(([label, wert]) => ({ label, wert })) },
    ...(tr ? tr.gruppen : []),
    { titel: "Lager und Bolzen", zeilen: la.zeilen.map(([label, wert]) => ({ label, wert })), werte: la.werte },
  ];
}

/**
 * Hauptträger von Balken- und Holzbrücken: Biegung (1,35 G + 1,5 Q) und Durchbiegung unter Verkehr.
 * Stahl S355: geschweißter I-Träger, Gurte werden dicker, bis beides hält. Holz GL28h: Träger wird breiter.
 */
export function traegerNachweis(b, { L, Bp, M, qProM }) {
  const n = Math.max(3, Math.round(b.breite / 3.2)), h = Math.max(0.4, b.bauhoehe - 0.3);
  const holz = b.typ === "holzbruecke";
  const Md = M / n; // MNm je Träger
  const qk = qProM / n; // kN/m Verkehr je Träger
  const start = holz ? { b: Math.max(0.2, Math.round(h * 0.2 * 50) / 50) } : { tf: 0.02, bf: Math.min(1.0, Math.round((0.3 * h + 0.3) * 20) / 20) };
  function rechne(z) {
    let MRd, I;
    if (holz) { const fmd = (0.8 * 28) / 1.3; MRd = (fmd * z.b * h * h) / 6; I = (z.b * h ** 3) / 12; }
    else { const Af = z.bf * z.tf, tw = 0.016; MRd = 355 * (Af * (h - z.tf) + (tw * (h - 2 * z.tf) ** 2) / 4); I = 2 * Af * ((h - z.tf) / 2) ** 2 + (tw * h ** 3) / 12; }
    const E = holz ? 12600 : 210000; // MN/m²
    const w = (5 * (qk / 1000) * L ** 4) / (384 * E * I); // m
    const grenze = L / (holz ? 300 : 400);
    return { MRd, I, w, nachweise: [nachweis("Hauptträger: Biegung", Md, MRd, "MNm"), nachweis(`Durchbiegung unter Verkehr (L/${holz ? 300 : 400})`, w * 100, grenze * 100, "cm")] };
  }
  const e = bemesseBisEsHaelt(start, rechne, (z) => (holz ? (z.b < 1.6 ? ((z.b = Math.round((z.b + 0.04) * 100) / 100), `Träger ${de(z.b * 100)} cm breit`) : null) : z.tf < 0.12 ? ((z.tf = Math.round((z.tf + 0.005) * 1000) / 1000), `Gurte ${de(z.tf * 1000)} mm dick`) : null));
  const z = e.zustand;
  const erst = rechne(start).nachweise.filter((x) => !x.ok);
  const quer = holz ? `${n} Träger GL28h, ${de(z.b * 100)} × ${de(h * 100)} cm` : `${n} I-Träger S355, ${de(h * 100)} cm hoch, Gurte ${de(z.bf * 100)} cm × ${de(z.tf * 1000)} mm, Steg 16 mm`;
  const gruppen = [{ ...nachweisGruppe(e.nachweise, "Nachweise Hauptträger"), zeilen: [{ label: "Querschnitt", wert: quer }, ...nachweisGruppe(e.nachweise).zeilen] }];
  if (erst.length) gruppen.push({ titel: "Verstärkt", zeilen: [...erst.map((x) => ({ label: `${x.name} (erst)`, wert: `${x.ausnutzung} % – hielt nicht` })), { label: "Darum", wert: holz ? `Träger von ${de(start.b * 100)} auf ${de(z.b * 100)} cm verbreitert` : `Gurte von ${de(start.tf * 1000)} auf ${de(z.tf * 1000)} mm verstärkt` }] });
  return { gruppen, nachweise: e.nachweise, haelt: e.haelt, querschnitt: quer };
}

/**
 * v10.5.0 Lager und Ankerbolzen: wie stark drücken Lager und Bolzen in den Beton?
 * Teilflächenpressung nach EN 1992-1-1, 6.7 (C35/45, f_cd = 19,8 N/mm², Lagersockel doppelt so breit wie die Lagerplatte → bis 2 f_cd).
 * Bremskraft nach EN 1991-2, 4.4.1 (Straße) bzw. 5.4 (Fußgänger). Ankerbolzen M30 8.8 auf Abscheren (EN 1993-1-8, Tab. 3.4).
 */
export function lagerAnker({ L, Bp, gProM, qProM, nl, wind, fuss, fA = 0.5, gesamtL = L }) {
  const fcd = (0.85 * 35) / 1.5; // N/mm²
  const Fk = ((gProM + qProM) * L * fA) / nl; // kN je Lager
  const FEd = ((1.35 * gProM + 1.5 * qProM) * L * fA) / nl;
  const a = Math.max(0.3, Math.ceil(Math.sqrt((FEd * 1e3) / (2 * fcd * 1e6)) * 20) / 20); // Lagerplatte a × a in m
  const sEd = (FEd * 1e3) / (a * a * 1e6), sRd = 2 * fcd; // N/mm²
  const brems = fuss ? Math.max(0.1 * 5 * Bp * gesamtL, 0.6 * 120) : Math.min(900, Math.max(180, 0.6 * 2 * 300 + 0.1 * 9 * 3 * gesamtL));
  const HEd = (1.5 * brems + 1.5 * (wind / 2)) / nl; // kN je festem Lager
  const VRd = (0.6 * 800 * 561) / 1.25 / 1000; // kN je Bolzen M30 8.8
  const n = Math.max(4, 2 * Math.ceil(HEd / VRd / 2 / 0.8)); // 80 % Ausnutzung, gerade Anzahl
  const V = HEd / n, d = 30, hef = 12 * d;
  const sBolz = (V * 1e3) / (d * 5 * d); // N/mm², Lochleibung im Beton über 5 d
  const pct = (x, y) => Math.round((x / y) * 100);
  const zeilen = [
    ["Last je Lager", `${de(Fk / 9.81)} t im Betrieb, mit Sicherheitsbeiwerten ${de(FEd / 9.81)} t`],
    ["Lagerplatte", `${de(a * 100)} × ${de(a * 100)} cm auf Lagersockel ${de(2 * a * 100)} × ${de(2 * a * 100)} cm`],
    ["Druck des Lagers auf den Beton", `${de(sEd, 1)} N/mm² – Beton C35/45 hält hier ${de(sRd, 1)} N/mm² aus (${pct(sEd, sRd)} %)`],
    ["Bremskraft", `${de(brems)} kN längs, nimmt das feste Lager auf`],
    ["Ankerbolzen je festem Lager", `${n} × M30, Festigkeit 8.8, ${de(hef)} mm tief einbetoniert`],
    ["Kraft je Bolzen", `${de(V)} kN quer – hält ${de(VRd)} kN (${pct(V, VRd)} %)`],
    ["Druck der Bolzen in den Beton", `${de(sBolz, 1)} N/mm² seitlich – zulässig ${de(sRd, 1)} N/mm² (${pct(sBolz, sRd)} %)`],
  ];
  return { zeilen, werte: { lastT: Math.round(FEd / 9.81), platteCm: Math.round(a * 100), druck: Math.round(sEd * 10) / 10, druckProzent: pct(sEd, sRd), bolzen: n, bolzenProzent: pct(V, VRd), bolzenDruck: Math.round(sBolz * 10) / 10 } };
}

/** Werkstatt-Bauplan einer Brücke an der echten Stelle (Gelände-Teile mit umgebung:true fehlen auf der Karte). */
export function planBruecke(lage, b) {
  const o = { spannweite: b.spannweite, breite: b.breite, deck: b.deck, bauhoehe: b.bauhoehe, nutzung: b.nutzung, uferHoehe: b.uferHoehe, rampen: b.rampen, anlauf: 0 };
  let steps, ende;
  if (b.typ === "balkenbruecke" || b.typ === "holzbruecke") ({ steps, ende } = balkenbruecke({ ...o, holz: b.typ === "holzbruecke" }));
  else if (b.typ === "rahmenbruecke") ({ steps, ende } = rahmenbruecke(o));
  else {
    const roh = BRUECKEN[b.typ]({ ...o, ...(b.typ === "fachwerkbruecke" || b.typ === "bogenbruecke" ? { anlauf: 4 } : {}) });
    steps = roh.schritte.filter((s) => !/Fluss und Ufer/.test(s.status));
    const L = b.spannweite;
    ende = b.typ === "haengebruecke" ? L / 2 + L * 0.38 : b.typ === "schraegseilbruecke" ? L / 2 + L * 0.42 : L / 2 + (b.typ === "fachwerkbruecke" ? 4 : 0);
    // Seitenfelder über Land brauchen Stützen bis zum Ufer
    if (ende > L / 2 + 10) {
      const st = [];
      for (const s of [-1, 1]) for (let x = L / 2 + 30; x < ende - 5; x += 36) st.push(...pfeiler("Stütze", s * x, b.uferHoehe[s < 0 ? 0 : 1], b.deck - 3, 2.4, Math.max(4, b.breite * 0.4)));
      if (st.length) steps.splice(1, 0, { status: "Stützen", sagen: "Über dem Ufer tragen Betonstützen die Seitenfelder.", teile: st });
    }
    // Ufer-Widerlager auch für Bogen/Fachwerk an die echte Höhe
    if (b.typ === "bogenbruecke" || b.typ === "fachwerkbruecke") {
      steps = steps.map((s) => (/Widerlager/.test(s.status) ? { ...s, teile: [-1, 1].map((sx) => box(`Widerlager ${sx < 0 ? "West" : "Ost"}`, [sx * (L / 2 + 3), b.deck / 2 - 1.5, 0], [9, b.deck + 3, b.breite + 5], "grau", "beton")) } : s));
    }
  }
  steps = ausstatten(steps, b);
  o.ende = ende;
  const rampen = [];
  for (const [i, s] of [[0, -1], [1, 1]]) rampen.push(...rampenTeile(o, s * ende, s, b.uferHoehe[i], b.rampen[i]));
  if (rampen.length) steps.push({ status: "Rampen", sagen: `Die Rampen führen mit ${de(b.steigung * 100, 1)} Prozent Steigung vom Ufer hoch, ${de(b.rampen[0])} und ${de(b.rampen[1])} Meter lang.`, teile: rampen });
  steps.unshift({ status: "Gelände", sagen: `${lage.gewaesser.name ? mitArtikel(lage.gewaesser.name).replace(/^./, (c) => c.toUpperCase()) : "Der Fluss"} ist hier ${de(lage.gewaesser.breite)} Meter breit.`, teile: gelaendeTeile(o, lage) });
  // Ein Schiff in der Durchfahrt zeigt den Maßstab
  if (b.durchfahrt >= 3.2) {
    const sl = b.durchfahrt >= 5 ? 85 : 38, sb = b.durchfahrt >= 5 ? 9.5 : 5.1, hs = Math.min(b.durchfahrt - 0.4, b.durchfahrt >= 5 ? 4.6 : 3.2);
    steps.push({ status: "Schiff", sagen: `Darunter passt ein Schiff mit ${de(hs, 1)} Metern Höhe durch.`, teile: [
      box("Schiffsrumpf", [0, 0.9, 0], [sb, 2.6, sl], "schwarz", "metall_schwarz", { umgebung: true, schiff: true }),
      box("Laderaum", [0, 2.3 + (hs - 2.6) / 2, sl * 0.08], [sb - 1, hs - 2.6 + 0.6, sl * 0.62], "rot", null, { umgebung: true, schiff: true }),
      box("Steuerhaus", [0, hs - 0.6, -sl / 2 + 5], [sb * 0.6, 2.4, 4], "weiss", null, { umgebung: true, schiff: true }),
    ].map((p) => ({ ...p, pos: [p.pos[2], p.pos[1], p.pos[0]], groesse: [p.groesse[2], p.groesse[1], p.groesse[0]] })) });
  }
  const masse = { Spannweite: b.spannweite, Breite: b.breite, "Durchfahrtshöhe": b.durchfahrt };
  const plan = ergebnis(TYPNAME[b.typ], TYPNAME[b.typ], steps, masse, `${b.nutzungName} über ${mitArtikel(lage.gewaesser.name, "akk")}.`);
  plan.titel = `${TYPNAME[b.typ]} über ${mitArtikel(lage.gewaesser.name, "akk")}`;
  plan.einleitung = `Ich baue die ${TYPNAME[b.typ]} genau an die Stelle.`;
  plan.kennzahlen = kennzahlenBruecke(b, lage);
  plan.statik = statikBruecke(b, lage);
  if (b.vergleich) plan.statik.unshift({ titel: "Vergleich der Brückenarten", zeilen: b.vergleich.arten.map((a) => ({
    label: `${a.typ === b.typ ? "✓ " : ""}${a.name}`,
    wert: a.machbar ? `${de(a.punkte, 1)} von 10 Punkten, Sicherheit ${de(a.sicherheit, 1)} – ${a.typ === b.typ ? a.gut : a.schlecht}` : `geht nicht: ${a.grund}` })) });
  plan.fazit = "Fertig, Chef. So steht sie an der echten Stelle.";
  return plan;
}

function kennzahlenBruecke(b, lage) {
  const k = [
    ["Brückenart", b.typName], ["Nutzung", b.nutzung === "strasse" ? `${b.fahrstreifen} Fahrstreifen, Rad- und Gehwege` : b.nutzung === "bahn" ? `${b.gleise} Gleise` : "Fuß- und Radweg"],
    ["Spannweite", `${de(b.spannweite)} m, ohne Pfeiler im Wasser`], ["Breite", `${de(b.breite, 1)} m`],
    ["Durchfahrtshöhe", `${de(b.durchfahrt, 2)} m über Hochwasser`], ["Fahrbahn über Wasser", `${de(b.deck, 1)} m`],
    ["Rampen", `${de(b.rampen[0])} m / ${de(b.rampen[1])} m (${de(b.steigung * 100, 1)} %)`],
    ["Gewicht", `${de(b.gesamt)} t (Überbau ${de(b.ueberbau)} t)`], ["Stahl", `${de(b.stahl)} t`], ["Beton", `${de(b.beton)} m³`],
    ["Traglast", `${de(b.verkehr)} t Verkehr gleichzeitig`], ...(b.lkw ? [["Das sind", `${de(b.lkw)} Lkw à 40 t`]] : []),
    ["Baukosten", `ca. ${de(b.kosten, 1)} Mio. €`], ["Bauzeit", `ca. ${de(b.bauzeit)} Monate`], ["Lebensdauer", `${b.lebensdauer} Jahre`],
  ];
  if (lage?.gewaesser) k.splice(0, 0, ["Gewässer", `${lage.gewaesser.name || lage.gewaesser.art}, ${de(lage.gewaesser.breite)} m breit`]);
  return k.map(([label, wert]) => ({ label, wert }));
}

// ---------- Lage für ein Hochhaus ----------
export function grundstueckLage(daten, lat, lon, { abrissName = "" } = {}) {
  const proj = projektion(lat, lon), P = [0, 0];
  const gebaeude = [], parkplaetze = [], nutzungen = [], strassen = [];
  for (const el of daten?.elements || []) {
    const tg = el.tags || {};
    const rs = ringe(el, proj).filter((r) => r.rolle !== "inner" && r.pts.length >= 4);
    if (!rs.length) { if (tg.highway) strassen.push({ name: tg.name || "", art: tg.highway }); continue; }
    const ring = rs.sort((a, b) => flaeche(b.pts) - flaeche(a.pts))[0].pts;
    const eintrag = { id: el.id, typ: el.type, tags: tg, ring, flaeche: flaeche(ring), d: abstandZuRing(P, ring), mitte: schwerpunkt(ring) };
    if (tg.building && tg.building !== "no") gebaeude.push(eintrag);
    else if (tg.amenity === "parking") parkplaetze.push(eintrag);
    else if (tg.landuse) nutzungen.push(eintrag);
    if (tg.highway) strassen.push({ name: tg.name || "", art: tg.highway });
  }
  const geb = (e) => ({ id: e.id, typ: e.typ, name: e.tags.name || e.tags.brand || "", art: e.tags.shop || e.tags.amenity || e.tags.building, flaeche: Math.round(e.flaeche), hoehe: gebHoehe(e.tags), ring: e.ring, mitte: e.mitte, d: Math.round(e.d) });
  const unterMitte = gebaeude.filter((g) => g.d === 0).sort((a, b) => a.flaeche - b.flaeche)[0];
  const parkMitte = parkplaetze.filter((p) => p.d === 0).sort((a, b) => a.flaeche - b.flaeche)[0];
  const nutzMitte = nutzungen.filter((p) => p.d === 0).sort((a, b) => a.flaeche - b.flaeche)[0];
  // Was soll weg?
  const abriss = [];
  const nm = String(abrissName || "").toLowerCase();
  if (nm) {
    const passt = (g) => [g.tags.name, g.tags.brand, g.tags.operator, g.tags.shop].filter(Boolean).some((v) => String(v).toLowerCase().includes(nm));
    const treffer = gebaeude.filter(passt).sort((a, b) => a.d - b.d)[0];
    if (treffer) abriss.push(treffer);
  }
  // Grundstück: Gebäude unter der Mitte > Parkplatz > Nutzungsfläche > freier Platz
  let grund, grundArt, grundName = "";
  if (unterMitte) { grund = unterMitte.ring; grundArt = "gebaeude"; grundName = unterMitte.tags.name || unterMitte.tags.brand || ""; if (!abriss.includes(unterMitte)) abriss.push(unterMitte); }
  else if (parkMitte) { grund = parkMitte.ring; grundArt = "parkplatz"; grundName = parkMitte.tags.name || ""; }
  else if (nutzMitte && nutzMitte.flaeche < 60000) { grund = nutzMitte.ring; grundArt = nutzMitte.tags.landuse; }
  else { grund = Array.from({ length: 16 }, (_, i) => [Math.cos(i * Math.PI / 8) * 32, Math.sin(i * Math.PI / 8) * 32]); grundArt = "frei"; }
  // Ein Hochhaus auf einem riesigen Parkplatz steht dort, wo Kevin hinschaut, nicht in der Mitte des Parkplatzes
  const R = rechteck(grund);
  let mitte = R.mitte;
  if (R.a > 160 || len(mitte) > 70) mitte = [0, 0];
  // Gebäude, die mit dem Hochhaus kollidieren würden, kommen ebenfalls weg
  const fuss = { a: Math.min(55, Math.max(18, R.a * 0.75)), b: Math.min(40, Math.max(14, R.b * 0.75)) };
  for (const g of gebaeude) if (!abriss.includes(g) && len(sub(g.mitte, mitte)) < Math.max(fuss.a, fuss.b) * 0.55 && g.flaeche < 20000) abriss.push(g);
  const m = proj.von(...mitte);
  const pm = projektion(m.lat, m.lon);
  const zuM = (ring) => ring.map(([x, y]) => [x - mitte[0], y - mitte[1]]);
  return {
    mitte: m, achse: kompass(R.w), winkelMath: R.w,
    grund: { art: grundArt, name: grundName, flaeche: Math.round(flaeche(grund)), seiten: [Math.round(R.a), Math.round(R.b)], ring: zuM(grund) },
    abriss: abriss.slice(0, 6).map(geb).map((g) => ({ ...g, ring: zuM(g.ring), polygon: g.ring.map(([x, y]) => { const q = proj.von(x, y); return [r6(q.lat), r6(q.lon)]; }) })),
    nachbarn: gebaeude.filter((g) => !abriss.includes(g)).sort((a, b) => a.d - b.d).slice(0, 40).map((g) => ({ ring: zuM(g.ring), hoehe: gebHoehe(g.tags) })),
    hoechsterNachbar: Math.max(0, ...gebaeude.filter((g) => !abriss.includes(g) && g.d < 300).map((g) => gebHoehe(g.tags))),
    parkplatzFlaeche: parkMitte ? Math.round(parkMitte.flaeche) : 0,
    strassen: [...new Set(strassen.map((s) => s.name).filter(Boolean))].slice(0, 4),
    _pm: pm,
  };
}
const r6 = (v) => Math.round(v * 1e6) / 1e6;
function gebHoehe(tg = {}) {
  const h = Number(String(tg.height || "").replace(",", ".").replace(/\s*m$/, ""));
  if (h > 0) return h;
  const l = Number(tg["building:levels"]);
  if (l > 0) return l * 3.2 + (Number(tg["roof:levels"]) || 0) * 2.5;
  return /retail|commercial|warehouse|industrial|supermarket/.test(`${tg.building} ${tg.shop || ""}`) ? 9 : 10;
}

// ---------- Hochhaus bemessen ----------
// v11.9.4: Unter der Hochhausgrenze (22 m) heißt es Mehrfamilienhaus / Bürogebäude / Hotel
function bauName(h, lang = false) {
  const hoch = (h.etagen || 0) > 7 && (h.hoehe || 0) > 22; // Fußboden oberstes Geschoss über 22 m ≈ ab 8 Etagen
  if (h.nutzung === "buero") return hoch ? (lang ? "Bürohochhaus" : "Hochhaus") : "Bürogebäude";
  if (h.nutzung === "hotel") return hoch ? (lang ? "Hotelhochhaus" : "Hochhaus") : "Hotel";
  return hoch ? (lang ? "Wohnhochhaus" : "Hochhaus") : "Mehrfamilienhaus";
}
export function bemesseHochhaus({ etagen = null, hoehe = null, nutzung = "wohnen", grund, abriss = [], breitengrad = 52.5, parkplatzFlaeche = 0, hoechsterNachbar = 0 }) {
  const fh = nutzung === "buero" ? 3.8 : nutzung === "hotel" ? 3.4 : 3.25, eg = 5.5;
  let N = etagen || (hoehe ? Math.round((hoehe - eg - 6) / fh) + 1 : 30);
  N = Math.max(3, Math.min(200, N));
  const [ga, gb] = grund.seiten;
  let ta = Math.min(45, Math.max(16, ga * 0.72)), tb = Math.min(32, Math.max(14, gb * 0.72));
  if (N > 60) { ta = Math.max(ta, 34); tb = Math.max(tb, 30); } // sehr hohe Türme brauchen eine breite Basis
  if (ta / tb > 2.2) ta = tb * 2.2;
  const H = eg + (N - 1) * fh;
  const krone = Math.max(4, Math.min(30, H * 0.06));
  const gesamtH = H + krone;
  const podium = N >= 12 && ga * gb > 2500 ? { a: Math.min(ga * 0.9, ta + 34), b: Math.min(gb * 0.9, tb + 22), etagen: 3 } : null;
  const fuss = ta * tb;
  const bgf = fuss * N + (podium ? (podium.a * podium.b - fuss) * podium.etagen : 0);
  const nf = bgf * 0.74;
  const wohnungen = nutzung === "wohnen" ? Math.round(nf / 72) : 0;
  const bewohner = Math.round(wohnungen * 1.9);
  const arbeitsplaetze = nutzung === "buero" ? Math.round(nf / 14) : 0;
  const zimmer = nutzung === "hotel" ? Math.round(nf / 32) : 0;
  const aufzuege = Math.max(2, nutzung === "buero" ? Math.ceil(bgf / 4500) + 1 : Math.ceil(N / 8) + 1) + (H > 22 ? 1 : 0);
  const treppen = H > 60 ? 2 : 1;
  const gewicht = bgf * 1.15 + fuss * 2.8 * 2.5; // Stahlbeton + Bodenplatte
  const pfahlLaenge = Math.round(Math.min(60, Math.max(15, gesamtH * 0.22)));
  const pfaehle = Math.ceil(gewicht / 650);
  const wind = (1.3 * (0.9 + gesamtH / 400) * Math.max(ta, tb) * gesamtH) / 9.81; // t Horizontalkraft
  const schwankung = Math.round((gesamtH / 500) * 100); // cm
  const sonneWinter = 90 - breitengrad - 23.44, sonneSommer = 90 - breitengrad + 23.44;
  const schatten = [gesamtH / Math.tan(Math.max(3, sonneWinter) * RAD), gesamtH / Math.tan(sonneSommer * RAD)];
  const euroM2 = nutzung === "buero" ? 5200 : nutzung === "hotel" ? 5600 : 4700;
  const abrissBri = abriss.reduce((s, g) => s + g.flaeche * (g.hoehe || 9), 0);
  const schutt = abrissBri * 0.32;
  const kosten = (bgf * euroM2 + abrissBri * 38 + fuss * 2.5 * 900) / 1e6;
  const bauzeit = Math.round(10 + (N * 7) / 30 + 8);
  const stellplaetze = nutzung === "wohnen" ? Math.round(wohnungen * 0.5) : nutzung === "buero" ? Math.round(arbeitsplaetze / 6) : Math.round(zimmer / 4);
  // Tragwerk rechnen (Kern, Stützen, Wind, Kippen, Pfähle) – ersetzt die Schätzwerte
  const st = statikHochhaus({ etagen: N, geschosshoehe: fh, dach: H, hoehe: gesamtH, fuss: [ta, tb], nutzung }, { breitengrad });
  return {
    statikHH: st,
    etagen: N, nutzung, geschosshoehe: fh, hoehe: Math.round(gesamtH * 10) / 10, dach: Math.round(H * 10) / 10, krone: Math.round(krone * 10) / 10,
    fuss: [Math.round(ta * 10) / 10, Math.round(tb * 10) / 10], podium, bgf: Math.round(bgf), nutzflaeche: Math.round(nf), wohnungen, bewohner, arbeitsplaetze, zimmer,
    aufzuege, treppen, gewicht: st.gewicht, pfaehle: st.pfaehle?.anzahl || pfaehle, pfahlLaenge: st.pfaehle?.laenge || pfahlLaenge, pfahlD: st.pfaehle?.d || 1.2, wind: st.wind, schwankung: Math.round(st.auslenkung),
    schatten: schatten.map((s) => Math.round(s)), kosten: Math.round(kosten), bauzeit, stellplaetze, tiefgarage: Math.max(1, Math.ceil((stellplaetze * 28) / Math.max(1, (podium ? podium.a * podium.b : fuss)))),
    abrissBri: Math.round(abrissBri), schutt: Math.round(schutt), parkplatzWeg: parkplatzFlaeche ? Math.round(Math.min(parkplatzFlaeche, (podium ? podium.a * podium.b : fuss) * 1.3) / 25) : 0,
    hoechsterNachbar: Math.round(hoechsterNachbar), hochhausrichtlinie: H > 22, sicherheitstreppen: H > 60,
  };
}

export function planHochhaus(lage, h) {
  const [ta, tb] = h.fuss, N = h.etagen, fh = h.geschosshoehe, eg = 5.5, H = h.dach;
  const yE = (i) => (i === 0 ? 0 : eg + (i - 1) * fh);
  const steps = [];
  // Grundstück (nur Werkstatt)
  const R = lage.grund.ring;
  const c = Math.cos(-lage.winkelMath * RAD), s = Math.sin(-lage.winkelMath * RAD);
  const zuPlan = ([x, y]) => [x * c - y * s, -(x * s + y * c)]; // Karte (Ost, Nord) → Plan (x entlang Achse, z quer)
  const gr = R.map(zuPlan);
  const gx = gr.map((p) => p[0]), gz = gr.map((p) => p[1]);
  const gw = Math.max(80, Math.max(...gx) - Math.min(...gx) + 40), gt = Math.max(80, Math.max(...gz) - Math.min(...gz) + 40);
  const umg = [box("Boden", [0, -0.25, 0], [gw, 0.5, gt], "grau", "asphalt", { umgebung: true })];
  for (const n of lage.nachbarn.slice(0, 24)) {
    const ring = n.ring.map(zuPlan);
    if (ring.length >= 3 && Math.max(...ring.map((p) => Math.hypot(...p))) < Math.max(gw, gt) * 0.75) umg.push({ name: "Nachbargebäude", form: "flaeche", punkte2d: ring.map(([x, z]) => [r3(x), r3(z)]), dicke: r3(n.hoehe), pos: [0, r3(n.hoehe / 2), 0], farbe: "weiss", mat: "beton_hell", umgebung: true });
  }
  steps.push({ status: "Grundstück", sagen: lage.grund.art === "parkplatz" ? `Das Grundstück ist ein Parkplatz mit ${de(lage.grund.flaeche)} Quadratmetern.` : `Das Grundstück hat ${de(lage.grund.flaeche)} Quadratmeter.`, teile: umg });
  // Gründung
  const S = h.statikHH, pl = S?.platte || { a: ta + 4, b: tb + 4, d: 2.4 };
  const g = [box("Bodenplatte", [0, -pl.d / 2, 0], [pl.a, pl.d, pl.b], "grau", "beton")];
  const [pc, pr] = S?.pfaehle?.raster || [Math.ceil(Math.sqrt(h.pfaehle)), Math.ceil(Math.sqrt(h.pfaehle))];
  const pab = S?.pfaehle?.abstand || 3.6, pd = h.pfahlD || 1.2;
  for (let i = 0; i < pc; i++) for (let j = 0; j < pr; j++) g.push(zyl("Bohrpfahl", [-((pr - 1) * pab) / 2 + j * pab, -pl.d - h.pfahlLaenge / 2, -((pc - 1) * pab) / 2 + i * pab], pd / 2, h.pfahlLaenge, "y", "grau", "beton", { unterirdisch: true }));
  steps.push({ status: "Gründung", sagen: `${de(h.pfaehle)} Bohrpfähle, ${de(h.pfahlLaenge)} Meter tief, und eine ${de(pl.d, 1)} Meter dicke Bodenplatte tragen ${de(h.gewicht)} Tonnen.`, teile: g });
  // Kern (Maße aus der Statik)
  const kA = S?.kern?.a || ta * 0.36, kB = S?.kern?.b || tb * 0.4, kT = S?.kern?.t || 0.4;
  steps.push({ status: "Kern", sagen: `Der Betonkern, ${de(kA, 1)} mal ${de(kB, 1)} Meter mit ${de(kT * 100)} Zentimeter dicken Wänden. Er trägt den Wind, drin ${h.aufzuege} Aufzüge und ${h.treppen === 2 ? "zwei Sicherheitstreppenhäuser" : "ein Sicherheitstreppenhaus"}.`, teile: [box("Kern", [0, H / 2, 0], [kA, H, kB], "grau", "beton")] });
  // Stützen am Rand (Raster aus der Statik)
  if (S?.stuetzen) {
    const { nA, nB, s: sq } = S.stuetzen, st = [];
    const xs = Array.from({ length: nA }, (_, i) => -ta / 2 + 0.6 + (i * (ta - 1.2)) / (nA - 1)), zs = Array.from({ length: nB }, (_, i) => -tb / 2 + 0.6 + (i * (tb - 1.2)) / (nB - 1));
    for (const x of xs) for (const zz of [zs[0], zs[zs.length - 1]]) st.push(box("Stütze", [x, H / 2, zz], [sq, H, sq], "grau", "beton_hell"));
    for (const zz of zs.slice(1, -1)) for (const x of [xs[0], xs[xs.length - 1]]) st.push(box("Stütze", [x, H / 2, zz], [sq, H, sq], "grau", "beton_hell"));
    steps.push({ status: "Stützen", sagen: `${S.stuetzen.anzahl} Stützen am Rand, unten ${de(sq * 100)} Zentimeter dick.${S.outrigger ? ` Dazu ${S.outrigger} Outrigger-Geschosse, die Kern und Stützen koppeln.` : ""}`, teile: st });
  }
  // Podium
  if (h.podium) {
    const p = h.podium, ph = eg + 2 * 4.2;
    steps.push({ status: "Sockel", sagen: "Ein Sockel mit drei Etagen für Läden und Eingang.", teile: [
      box("Sockel", [0, ph / 2, 0], [p.a, ph, p.b], "glas", null), box("Sockel Dach", [0, ph + 0.3, 0], [p.a, 0.6, p.b], "grau", "beton_hell"),
      ...[1, 2].map((k) => box("Sockel Decke", [0, eg + (k - 1) * 4.2, 0], [p.a + 0.3, 0.45, p.b + 0.3], "grau", "beton_hell")),
    ] });
  }
  // Etagen
  const decken = [], fassade = [];
  for (let i = 0; i < N; i++) decken.push(box(`Decke ${i}`, [0, yE(i) + (i ? 0 : 0.2), 0], [ta + 0.4, i ? 0.45 : 0.4, tb + 0.4], "grau", "beton_hell"));
  fassade.push(box("Glasfassade", [0, H / 2, 0], [ta, H, tb], "glas", null));
  const nfa = Math.max(4, Math.round(ta / 3.2)), nfb = Math.max(4, Math.round(tb / 3.2));
  for (const sz of [-1, 1]) for (let i = 0; i <= nfa; i++) fassade.push(box("Lisene", [-ta / 2 + (i * ta) / nfa, H / 2, sz * (tb / 2 + 0.12)], [0.22, H, 0.32], "grau", "alu"));
  for (const sx of [-1, 1]) for (let i = 1; i < nfb; i++) fassade.push(box("Lisene", [sx * (ta / 2 + 0.12), H / 2, -tb / 2 + (i * tb) / nfb], [0.32, H, 0.22], "grau", "alu"));
  const halb = Math.ceil(N / 2);
  steps.push({ status: "Rohbau", sagen: `Jetzt die Etagen, ${N} Stück, eine pro Woche.`, teile: decken.slice(0, halb) });
  steps.push({ status: "Rohbau oben", sagen: `Die Decke der obersten Etage liegt bei ${de(H)} Metern.`, teile: decken.slice(halb) });
  steps.push({ status: "Fassade", sagen: "Die Glasfassade mit Aluminium-Lisenen.", teile: fassade });
  // Krone
  const k = h.krone;
  steps.push({ status: "Krone", sagen: `Oben eine ${de(k)} Meter hohe Krone mit Technik${h.hoehe > 100 ? " und Antenne" : ""}.`, teile: [
    box("Kronenrahmen", [0, H + k / 2, 0], [ta + 0.4, k, tb + 0.4], "glas", null),
    box("Dachtechnik", [0, H + Math.min(3, k * 0.4) / 2, 0], [ta * 0.5, Math.min(3, k * 0.4), tb * 0.5], "grau", "metall_schwarz"),
    ...(h.hoehe > 100 ? [zyl("Antenne", [0, H + k + 8, 0], 0.35, 16, "y", "weiss", "edelstahl"), zyl("Warnlicht", [0, H + k + 16.3, 0], 0.5, 0.6, "y", "rot", "licht")] : []),
  ] });
  // Menschen für den Maßstab
  const leute = [];
  for (let i = 0; i < 6; i++) leute.push(zyl("Mensch", [ta / 2 + 4 + (i % 3) * 1.6, 0.9, -tb / 2 + i * 2.2], 0.25, 1.8, "y", ["rot", "blau", "gelb"][i % 3], null, { umgebung: true }));
  leute.push(...auto(ta / 2 + 10, 0, tb / 2 + 2, 1).map((p) => ({ ...p, umgebung: true })));
  steps.push({ status: "Maßstab", sagen: "", teile: leute });
  const titel = `${bauName(h, true)} mit ${N} Etagen`;
  const plan = ergebnis(titel, "Hochhaus", steps, { Höhe: h.hoehe, Breite: ta, Tiefe: tb }, `${bauName(h)} auf ${lage.grund.art === "parkplatz" ? "einem Parkplatz" : "dem Grundstück"}.`);
  plan.titel = titel;
  plan.einleitung = `Ich setze das ${bauName(h)} genau an die Stelle.`;
  plan.kennzahlen = kennzahlenHochhaus(h);
  plan.fazit = `Fertig, Chef. ${de(h.hoehe)} Meter hoch.`;
  return plan;
}
function kennzahlenHochhaus(h) {
  const k = [
    ["Höhe", `${de(h.hoehe)} m (${h.etagen} Etagen)`], ["Grundfläche Turm", `${de(h.fuss[0], 1)} × ${de(h.fuss[1], 1)} m`],
    ["Bruttogeschossfläche", `${de(h.bgf)} m²`], ["Nutzfläche", `${de(h.nutzflaeche)} m²`],
    ...(h.wohnungen ? [["Wohnungen", `${de(h.wohnungen)} (ca. ${de(h.bewohner)} Bewohner)`]] : []),
    ...(h.arbeitsplaetze ? [["Arbeitsplätze", de(h.arbeitsplaetze)]] : []), ...(h.zimmer ? [["Hotelzimmer", de(h.zimmer)]] : []),
    ["Aufzüge", `${h.aufzuege} (davon 1 Feuerwehraufzug)`], ["Treppenhäuser", h.treppen === 2 ? "2 Sicherheitstreppenhäuser" : "1 Sicherheitstreppenhaus"],
    ["Gewicht", `${de(h.gewicht)} t`], ["Gründung", `${de(h.pfaehle)} Bohrpfähle, ${h.pfahlLaenge} m tief`],
    ["Windlast", `${de(h.wind)} t Seitenkraft, oben ±${h.schwankung} cm`],
    ...(h.statikHH ? [["Nachweise", h.statikHH.haelt ? `alle ${h.statikHH.nachweise.length} erfüllt` : "nicht alle erfüllt"]] : []), ["Schatten mittags", `Winter ${de(h.schatten[0])} m, Sommer ${de(h.schatten[1])} m`],
    ["Stellplätze", `${de(h.stellplaetze)} in ${h.tiefgarage} Tiefgaragen-Etage${h.tiefgarage > 1 ? "n" : ""}`],
    ...(h.schutt ? [["Abriss", `${de(h.abrissBri)} m³ umbauter Raum → ${de(h.schutt)} t Bauschutt`]] : []),
    ...(h.parkplatzWeg ? [["Parkplätze weg", `ca. ${de(h.parkplatzWeg)}`]] : []),
    ["Baukosten", `ca. ${de(h.kosten)} Mio. €`], ["Bauzeit", `ca. ${de(h.bauzeit)} Monate`],
  ];
  return k.map(([label, wert]) => ({ label, wert }));
}

// ---------- Skizze (SVG) ----------
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
function svgKopf(w, h, titel) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" font-family="system-ui,sans-serif"><rect width="${w}" height="${h}" fill="#081420"/>`
    + `<defs><pattern id="r" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke="#123049" stroke-width="1"/></pattern><pattern id="sch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="8" stroke="#ff5a4a" stroke-width="2"/></pattern><marker id="pf" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#ffd27a"/></marker></defs>`
    + `<rect width="${w}" height="${h}" fill="url(#r)"/><text x="18" y="28" fill="#ff8a1e" font-size="15" font-weight="700" letter-spacing="2">${esc(titel)}</text>`;
}
const linie = (x1, y1, x2, y2, f = "#cfe6ff", w = 2, extra = "") => `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${f}" stroke-width="${w}" ${extra}/>`;
const text = (x, y, t, f = "#e6f2ff", g = 12, a = "middle", extra = "") => `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" fill="${f}" font-size="${g}" text-anchor="${a}" ${extra}>${esc(t)}</text>`;
const mass = (x1, y1, x2, y2, t, dx = 0, dy = -6) => `${linie(x1, y1, x2, y2, "#ffd27a", 1.4, 'marker-start="url(#pf)" marker-end="url(#pf)"')}${text((x1 + x2) / 2 + dx, (y1 + y2) / 2 + dy, t, "#ffd27a", 12)}`;
const poly = (pts, f, s, w = 1.5, extra = "") => `<polygon points="${pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ")}" fill="${f}" stroke="${s}" stroke-width="${w}" ${extra}/>`;

// Regelquerschnitt mit Maßkette (unten links in der Skizze)
function querschnittSvg(b, x0, y0, w) {
  const Bp = b.typ === "bogenbruecke" ? b.breite - 1.2 : b.breite, q = querschnitt(Bp, b), k = (w - 40) / Bp;
  const X = (z) => x0 + 20 + (z + Bp / 2) * k, Y = (y) => y0 + 70 - y * k;
  let s = `<rect x="${x0}" y="${y0}" width="${w}" height="170" fill="#06101a" stroke="#1d4a6e"/>` + text(x0 + 8, y0 + 16, `REGELQUERSCHNITT · ${de(Bp, 2)} m`, "#ff8a1e", 11, "start");
  const platte = Math.min(0.45, b.bauhoehe * 0.3), th = Math.max(0.6, b.bauhoehe - platte);
  s += poly([[X(-Bp / 2), Y(0)], [X(Bp / 2), Y(0)], [X(Bp / 2), Y(-platte)], [X(-Bp / 2), Y(-platte)]], "#5a5f66", "#b3aea4", 1);
  s += poly([[X(-Bp / 2 + 1.2), Y(-platte)], [X(Bp / 2 - 1.2), Y(-platte)], [X(Bp / 2 - 1.8), Y(-platte - th)], [X(-Bp / 2 + 1.8), Y(-platte - th)]], "#ff8a1e22", "#ff8a1e", 1);
  const kette = [];
  if (q.art === "fuss") kette.push([q.kappe, "Kappe"], [q.weg, "Geh-/Radweg"], [q.kappe, "Kappe"]);
  else { kette.push([q.geh, "Gehweg"]); if (q.rad) kette.push([q.rad + 0.2, "Rad"]); for (let i = 0; i < q.spuren; i++) kette.push([3.5, "Fahrstr."]); if (q.rad) kette.push([q.rad + 0.2, "Rad"]); kette.push([q.geh, "Gehweg"]); }
  let z = -Bp / 2;
  for (const [bw, name] of kette) {
    const hoch = /Gehweg|Rad|Kappe/.test(name) ? 0.22 : 0.08, farbe = name === "Rad" ? "#8a3b2e" : name === "Fahrstr." ? "#2c2e31" : "#c9c6bf";
    s += poly([[X(z), Y(0)], [X(z + bw), Y(0)], [X(z + bw), Y(hoch)], [X(z), Y(hoch)]], farbe, "#7f8a96", 0.6);
    s += mass(X(z), Y(-platte - th) + 18, X(z + bw), Y(-platte - th) + 18, de(bw, 2), 0, 14);
    s += text(X(z + bw / 2), Y(hoch) - 6, name, "#9fb6cc", 9);
    z += bw;
  }
  for (const sg of [-1, 1]) { const zg = sg * (Bp / 2 - 0.2); s += linie(X(zg), Y(0.22), X(zg), Y(0.22 + (q.rad || q.art === "fuss" ? 1.3 : 1.1)), "#d8e2ee", 2); }
  s += text(X(Bp / 2) - 6, Y(1.55), `Geländer ${q.rad || q.art === "fuss" ? "1,30" : "1,10"} m`, "#d8e2ee", 9, "end");
  s += text(X(0), Y(-platte - th / 2) + 4, `Bauhöhe ${de(b.bauhoehe, 2)} m`, "#ffb36b", 10);
  return s;
}

export function skizzeBruecke(lage, b) {
  const W = 1000, H = 740, L = b.spannweite, ende = L / 2 + Math.max(b.rampen[0], b.rampen[1]) + 20;
  const sx = 900 / (2 * ende);
  const top = Math.max(b.deck + (b.typ === "bogenbruecke" ? L * 0.18 : b.typ === "schraegseilbruecke" ? L * 0.24 + 8 : b.typ === "haengebruecke" ? L * 0.22 + 4 : b.typ === "fachwerkbruecke" ? Math.max(9, L / 8) : 2), 8);
  const sy = Math.min(sx * 3, 190 / top); // Höhe überhöht, damit man etwas sieht
  const X = (x) => 500 + x * sx, Y = (y) => 250 - y * sy;
  let s = svgKopf(W, H, `SKIZZE · ${b.typName.toUpperCase()} · ANSICHT (HÖHEN ${de(sy / sx, 1)}-FACH)`);
  const wb = lage.gewaesser.breite;
  // Wasser + Ufer
  s += poly([[X(-wb / 2), Y(0)], [X(wb / 2), Y(0)], [X(wb / 2 - 2), Y(-3)], [X(-wb / 2 + 2), Y(-3)]], "#1b5d9e", "#4aa3ff");
  if (b.hwReserve) s += linie(X(-wb / 2), Y(b.hwReserve), X(wb / 2), Y(b.hwReserve), "#4aa3ff", 1, 'stroke-dasharray="6 4"') + text(X(-wb / 2) - 6, Y(b.hwReserve) + 3, "Hochwasser", "#7cc0ff", 10, "end");
  for (const [sg, i] of [[-1, 0], [1, 1]]) {
    const u = b.uferHoehe[i];
    s += poly([[X(sg * wb / 2), Y(0)], [X(sg * (wb / 2 + 4)), Y(u)], [X(sg * ende), Y(u)], [X(sg * ende), Y(-4)], [X(sg * wb / 2), Y(-4)]], "#3a2e22", "#8a6a48");
  }
  // Fahrbahn + Rampen
  const e = b.typ === "haengebruecke" ? L / 2 + L * 0.38 : b.typ === "schraegseilbruecke" ? L / 2 + L * 0.42 : L / 2 + 4;
  s += linie(X(-e), Y(b.deck), X(e), Y(b.deck), "#ff8a1e", 4);
  s += linie(X(-e), Y(b.deck - b.bauhoehe), X(e), Y(b.deck - b.bauhoehe), "#ff8a1e", 1.5);
  s += linie(X(-e), Y(b.deck), X(-e - b.rampen[0]), Y(b.uferHoehe[0]), "#ffb36b", 3) + linie(X(e), Y(b.deck), X(e + b.rampen[1]), Y(b.uferHoehe[1]), "#ffb36b", 3);
  // Tragwerk
  if (b.typ === "bogenbruecke") { let d = ""; for (let i = 0; i <= 40; i++) { const x = -L / 2 + (i * L) / 40; d += `${i ? "L" : "M"}${X(x).toFixed(1)} ${Y(b.deck + 1.2 + L * 0.18 * (1 - (2 * x / L) ** 2)).toFixed(1)}`; } s += `<path d="${d}" fill="none" stroke="#f2f6ff" stroke-width="3"/>`; for (let i = 1; i < 12; i++) { const x = -L / 2 + (i * L) / 12; s += linie(X(x), Y(b.deck + 1.2 + L * 0.18 * (1 - (2 * x / L) ** 2)), X(x), Y(b.deck), "#9fb6cc", 1); } }
  if (b.typ === "schraegseilbruecke" || b.typ === "haengebruecke") {
    const hp = b.deck + (b.typ === "haengebruecke" ? Math.max(40, L * 0.22) : Math.max(38, L * 0.24));
    for (const sg of [-1, 1]) { s += linie(X(sg * L / 2), Y(-1), X(sg * L / 2), Y(hp), "#d8e2ee", 5); for (let i = 1; i <= 6; i++) { s += linie(X(sg * L / 2), Y(hp - i * 2), X(sg * (L / 2 - (i * L) / 13)), Y(b.deck), "#9fb6cc", 1); s += linie(X(sg * L / 2), Y(hp - i * 2), X(sg * (L / 2 + (i * L * 0.4) / 7)), Y(b.deck), "#9fb6cc", 1); } }
  }
  if (b.typ === "fachwerkbruecke") { const hf = Math.max(9, L / 8), n = Math.max(6, Math.round(L / 8)); s += linie(X(-L / 2), Y(b.deck + hf), X(L / 2), Y(b.deck + hf), "#4dffa6", 2); for (let i = 0; i <= n; i++) { const x = -L / 2 + (i * L) / n; s += linie(X(x), Y(b.deck), X(x), Y(b.deck + hf), "#4dffa6", 1); if (i < n) s += linie(X(x), Y(i < n / 2 ? b.deck + hf : b.deck), X(x + L / n), Y(i < n / 2 ? b.deck : b.deck + hf), "#4dffa6", 1); } }
  if (b.typ === "balkenbruecke") s += poly([[X(-L / 2 - 3), Y(b.deck - 0.3)], [X(L / 2 + 3), Y(b.deck - 0.3)], [X(L / 2 + 3), Y(b.deck - b.bauhoehe)], [X(-L / 2 - 3), Y(b.deck - b.bauhoehe)]], "#ff8a1e44", "#ff8a1e");
  // Schiff
  if (b.durchfahrt >= 3.2) { const sl = b.durchfahrt >= 5 ? 85 : 38, hs = Math.min(b.durchfahrt - 0.4, b.durchfahrt >= 5 ? 4.6 : 3.2); const bx = Math.min(sl, wb * 0.8) / 2; s += poly([[X(-bx), Y(0.3)], [X(bx), Y(0.3)], [X(bx - 2), Y(hs)], [X(-bx + 2), Y(hs)]], "#c0392b88", "#ff6a5a"); }
  // Maße
  const hu = b.hwReserve, hd = b.deck - b.bauhoehe;
  s += mass(X(wb / 2 + 2) + 18, Y(hu), X(wb / 2 + 2) + 18, Y(hd), `${de(b.durchfahrt, 2)} m Durchfahrt`, 62, 4);
  s += mass(X(-L / 2), Y(-6), X(L / 2), Y(-6), `Spannweite ${de(L)} m`, 0, 18);
  s += mass(X(-wb / 2), Y(-11), X(wb / 2), Y(-11), `${lage.gewaesser.name || "Gewässer"} ${de(wb)} m`, 0, 18);
  s += text(X(-e - b.rampen[0] / 2), Y(b.uferHoehe[0]) + 18, `Rampe ${de(b.rampen[0])} m`, "#ffb36b", 11) + text(X(e + b.rampen[1] / 2), Y(b.uferHoehe[1]) + 18, `Rampe ${de(b.rampen[1])} m`, "#ffb36b", 11);
  // Lageplan unten rechts
  const lp = { x: 640, y: 360, w: 340, h: 180 }, k = Math.min(lp.w / (2 * ende), lp.h / 260);
  s += `<rect x="${lp.x}" y="${lp.y}" width="${lp.w}" height="${lp.h}" fill="#06101a" stroke="#1d4a6e"/>` + text(lp.x + 8, lp.y + 16, "LAGEPLAN", "#ff8a1e", 11, "start");
  const LX = (x) => lp.x + lp.w / 2 + x * k, LY = (y) => lp.y + lp.h / 2 - y * k;
  s += `<clipPath id="lpc"><rect x="${lp.x}" y="${lp.y}" width="${lp.w}" height="${lp.h}"/></clipPath><g clip-path="url(#lpc)">`;
  for (const [a, c] of lage.kanten || []) s += linie(LX(a[0]), LY(a[1]), LX(c[0]), LY(c[1]), "#4aa3ff", 1.4);
  s += `</g>`;
  s += poly([[LX(-e - b.rampen[0]), LY(b.breite / 2)], [LX(e + b.rampen[1]), LY(b.breite / 2)], [LX(e + b.rampen[1]), LY(-b.breite / 2)], [LX(-e - b.rampen[0]), LY(-b.breite / 2)]], "#ff8a1e66", "#ff8a1e");
  // Nordpfeil: die Brückenachse (x) zeigt nach Kompass „achse“ → Norden liegt um achse Grad gegen den Uhrzeigersinn
  s += `<g transform="translate(${lp.x + lp.w - 24} ${lp.y + 30}) rotate(${(90 - lage.achse).toFixed(1)})"><path d="M0 -14 L5 6 L0 2 L-5 6Z" fill="#fff"/><text y="-17" fill="#fff" font-size="10" text-anchor="middle">N</text></g>`;
  // Kennzahlen links unten
  const kz = [["Gewicht", `${de(b.gesamt)} t`], ["Traglast", `${de(b.verkehr)} t`], ["Stahl", `${de(b.stahl)} t`], ["Beton", `${de(b.beton)} m³`], ["Kosten", `~${de(b.kosten, 1)} Mio. €`], ["Bauzeit", `~${b.bauzeit} Monate`]];
  kz.forEach(([l, w], i) => { s += text(24 + (i % 3) * 200, 400 + Math.floor(i / 3) * 46, l.toUpperCase(), "#7fa8c9", 10, "start") + text(24 + (i % 3) * 200, 420 + Math.floor(i / 3) * 46, w, "#fff", 17, "start", 'font-weight="700"'); });
  s += querschnittSvg(b, 20, 550, 600);
  // Lasten rechts neben dem Querschnitt
  const st = statikBruecke(b, lage).find((g) => /Belastung/.test(g.titel))?.zeilen || [];
  s += `<rect x="640" y="550" width="340" height="170" fill="#06101a" stroke="#1d4a6e"/>` + text(648, 566, "LASTEN (EUROCODE)", "#ff8a1e", 11, "start");
  st.filter((z) => /Biegemoment|Auflager|Wind|Temperatur|Schiffsanprall|Verkehrslast/.test(z.label)).slice(0, 6).forEach((z, i) => {
    s += text(648, 588 + i * 22, z.label.replace(/ \(.*\)/, ""), "#7fa8c9", 9.5, "start") + text(972, 588 + i * 22, z.wert.split(", ")[0].replace(/ in Feldmitte| bei .*| an den .*/, ""), "#fff", 11, "end", 'font-weight="600"');
  });
  s += text(24, 734, `Ort: ${lage.ortName || ""} · Daten: OpenStreetMap, Copernicus-Höhenmodell${lage.pegel ? ", PEGELONLINE (WSV)" : ""} · Lasten nach EN 1991-2 / EN 1991-1-7`, "#5f86a6", 10, "start");
  return s + "</svg>";
}

export function skizzeHochhaus(lage, h) {
  const W = 1000, H = 560;
  let s = svgKopf(W, H, `SKIZZE · HOCHHAUS ${h.etagen} ETAGEN · ANSICHT + LAGEPLAN`);
  // Ansicht links
  const boden = 500, ky = 440 / Math.max(h.hoehe + 20, 60), kx = ky;
  const cx = 230, ta = h.fuss[0];
  s += linie(30, boden, 470, boden, "#8a6a48", 2);
  for (const n of lage.grund.art === "gebaeude" ? lage.abriss.slice(0, 1) : []) { const w = Math.min(380, Math.sqrt(n.flaeche) * kx * 1.4); s += `<rect x="${(cx - w / 2).toFixed(1)}" y="${(boden - n.hoehe * ky).toFixed(1)}" width="${w.toFixed(1)}" height="${(n.hoehe * ky).toFixed(1)}" fill="url(#sch)" stroke="#ff5a4a" stroke-dasharray="5 4"/>` + text(cx - w / 2 + 6, boden - 8, `Abriss: ${n.name || "Bestand"}`, "#ff8a7a", 11, "start"); }
  if (h.podium) s += `<rect x="${(cx - h.podium.a * kx / 2).toFixed(1)}" y="${(boden - 14 * ky).toFixed(1)}" width="${(h.podium.a * kx).toFixed(1)}" height="${(14 * ky).toFixed(1)}" fill="#4fd8ff22" stroke="#9fe8ff"/>`;
  s += `<rect x="${(cx - ta * kx / 2).toFixed(1)}" y="${(boden - h.hoehe * ky).toFixed(1)}" width="${(ta * kx).toFixed(1)}" height="${(h.hoehe * ky).toFixed(1)}" fill="#4fd8ff1a" stroke="#ff8a1e" stroke-width="2"/>`;
  const schritt = Math.max(1, Math.round(h.etagen / 40));
  for (let i = 1; i < h.etagen; i += schritt) { const y = boden - (5.5 + (i - 1) * h.geschosshoehe) * ky; s += linie(cx - ta * kx / 2, y, cx + ta * kx / 2, y, "#9fe8ff", 0.6); }
  if (h.hochhausrichtlinie) s += linie(40, boden - 22 * ky, 460, boden - 22 * ky, "#ffd27a", 1, 'stroke-dasharray="4 4"') + text(44, boden - 22 * ky - 4, "22 m Hochhausgrenze", "#ffd27a", 10, "start");
  if (h.hoechsterNachbar) s += linie(40, boden - h.hoechsterNachbar * ky, 460, boden - h.hoechsterNachbar * ky, "#7fa8c9", 1, 'stroke-dasharray="2 4"') + text(456, boden - h.hoechsterNachbar * ky - 4, `höchster Nachbar ${de(h.hoechsterNachbar)} m`, "#7fa8c9", 10, "end");
  s += mass(cx + ta * kx / 2 + 26, boden, cx + ta * kx / 2 + 26, boden - h.hoehe * ky, `${de(h.hoehe)} m`, 34, 4);
  s += mass(cx - ta * kx / 2, boden + 18, cx + ta * kx / 2, boden + 18, `${de(ta, 1)} m`, 0, 16);
  s += `<rect x="${cx + ta * kx / 2 + 70}" y="${boden - 1.8 * ky}" width="${Math.max(1.5, 0.5 * kx)}" height="${Math.max(3, 1.8 * ky)}" fill="#fff"/>` + text(cx + ta * kx / 2 + 74, boden - 6, "Mensch", "#aaa", 9, "start");
  // Lageplan rechts
  const lp = { x: 500, y: 50, w: 480, h: 330 };
  s += `<rect x="${lp.x}" y="${lp.y}" width="${lp.w}" height="${lp.h}" fill="#06101a" stroke="#1d4a6e"/>` + text(lp.x + 8, lp.y + 16, "LAGEPLAN", "#ff8a1e", 11, "start");
  const alle = [lage.grund.ring, ...lage.abriss.map((g) => g.ring)].flat();
  const ausd = Math.max(80, ...alle.map(([x, y]) => Math.max(Math.abs(x), Math.abs(y)))) * 1.15;
  const k = Math.min(lp.w, lp.h) / (2 * ausd);
  const LX = (x) => lp.x + lp.w / 2 + x * k, LY = (y) => lp.y + lp.h / 2 - y * k;
  for (const n of lage.nachbarn) if (n.ring.every(([x, y]) => Math.abs(x) < ausd && Math.abs(y) < ausd * 0.68)) s += poly(n.ring.map(([x, y]) => [LX(x), LY(y)]), "#1a2c3c", "#36506a", 1);
  s += poly(lage.grund.ring.map(([x, y]) => [LX(x), LY(y)]), "none", "#ffd27a", 1.5, 'stroke-dasharray="6 4"');
  for (const g of lage.abriss) s += poly(g.ring.map(([x, y]) => [LX(x), LY(y)]), "url(#sch)", "#ff5a4a", 1.5);
  // Turm-Grundriss gedreht
  const w = lage.winkelMath * RAD, c = Math.cos(w), si = Math.sin(w);
  const ecke = ([a, b]) => [a * c - b * si, a * si + b * c];
  const [fa, fb] = h.fuss;
  if (h.podium) s += poly([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => ecke([a * h.podium.a / 2, b * h.podium.b / 2])).map(([x, y]) => [LX(x), LY(y)]), "#4fd8ff22", "#9fe8ff", 1);
  s += poly([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => ecke([a * fa / 2, b * fb / 2])).map(([x, y]) => [LX(x), LY(y)]), "#ff8a1e88", "#ff8a1e", 2);
  // Schatten Winter mittags (nach Norden)
  s += linie(LX(0), LY(0), LX(0), LY(Math.min(ausd * 0.95, h.schatten[0])), "#8899aa", 2, 'stroke-dasharray="3 3"') + text(LX(0) + 6, LY(Math.min(ausd * 0.9, h.schatten[0])), `Schatten Winter ${de(h.schatten[0])} m`, "#8899aa", 10, "start");
  s += `<g transform="translate(${lp.x + lp.w - 22} ${lp.y + 30})"><path d="M0 -14 L5 6 L0 2 L-5 6Z" fill="#fff"/><text y="-17" fill="#fff" font-size="10" text-anchor="middle">N</text></g>`;
  const kz = [["Gewicht", `${de(h.gewicht)} t`], ["BGF", `${de(h.bgf)} m²`], [h.wohnungen ? "Wohnungen" : h.arbeitsplaetze ? "Arbeitsplätze" : "Zimmer", de(h.wohnungen || h.arbeitsplaetze || h.zimmer)], ["Kosten", `~${de(h.kosten)} Mio. €`]];
  kz.forEach(([l, v], i) => { s += text(510 + i * 120, 420, l.toUpperCase(), "#7fa8c9", 10, "start") + text(510 + i * 120, 442, v, "#fff", 16, "start", 'font-weight="700"'); });
  s += text(510, 480, `Grundstück: ${lage.grund.name || lage.grund.art} · ${de(lage.grund.flaeche)} m²`, "#9fb6cc", 11, "start");
  if (lage.abriss.length) s += text(510, 500, `Abriss (rot schraffiert): ${lage.abriss.map((g) => g.name || g.art || "Gebäude").slice(0, 3).join(", ")}`, "#ff8a7a", 11, "start");
  s += text(510, 535, `Ort: ${lage.ortName || ""} · Daten: OpenStreetMap`, "#5f86a6", 10, "start");
  return s + "</svg>";
}

// ---------- Aufträge ----------
const jobs = new Map();
let seq = 0;
let letzteKarte = null; // { lat, lon, zeit } – zuletzt mitgeschickter Kartenblick (auch für Sprache von der Uhr)
var werkstattZeigen; // wird von brain gesetzt (vermeidet Kreis-Import mit werkstatt.js; var, weil brain es schon beim Laden setzt)

export function setzeWerkstatt(fn) { werkstattZeigen = fn; }
export function merkeKarte(k) {
  if (k === null) { letzteKarte = null; return; }
  if (k && Number.isFinite(+k.lat) && Number.isFinite(+k.lon) && Math.abs(+k.lat) <= 85 && Math.abs(+k.lon) <= 180) letzteKarte = { lat: +k.lat, lon: +k.lon, hoehe: Number(k.hoehe) || null, zeit: Date.now() };
}
export const holeJob = (id) => jobs.get(Number(id)) || null;
export const letzterJob = () => (seq ? jobs.get(seq) || null : null);
/** Nur für Tests: einen fertigen Bau eintragen. */
export function _testJob(job) { seq += 1; jobs.set(seq, { id: seq, status: "fertig", start: Date.now(), ...job }); return seq; }

// v12.5.0 „Friday 10x“ Stufe 4: Zeitraffer-Video. Das Dashboard baut das Bauwerk im Schnelldurchlauf noch einmal auf,
// fliegt dabei herum und nimmt den 3D-Bildschirm auf. Hier landet die Datei in ~/Friday-Video/Fertig (Archiv zeigt sie).
export const VIDEO_ORDNER = () => process.env.FRIDAY_VIDEO_FERTIG || path.join(os.homedir(), "Friday-Video", "Fertig");
export function videoSpeichern(id, daten, typ = "") {
  const j = holeJob(id);
  if (!j?.ergebnis) return { error: "Unbekannter Bau." };
  if (!Buffer.isBuffer(daten) || daten.length < 1000) return { error: "Das Video ist leer." };
  const endung = /mp4/.test(typ) ? "mp4" : /webm/.test(typ) ? "webm" : null;
  if (!endung) return { error: "Nur MP4 oder WebM." };
  const titel = String(j.ergebnis.titel || "Bau").replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60) || "Bau";
  const ordner = VIDEO_ORDNER();
  fs.mkdirSync(ordner, { recursive: true });
  const stempel = new Date().toISOString().slice(0, 16).replace("T", " ").replace(":", "-");
  const datei = path.join(ordner, `Zeitraffer ${titel} ${stempel}.${endung}`);
  fs.writeFileSync(datei, daten);
  return { ok: true, datei, name: path.basename(datei), mb: Math.round((daten.length / 1048576) * 10) / 10 };
}

/** v12.9.0: Planmappe (SVG-Blätter) + Anschreiben + Kennzahlen nach ~/Friday-Archiv/Bauplaene/<Datum> <Titel>/ */
export function mappeSpeichern(job) {
  const e = job?.ergebnis;
  if (!e?.blaetter?.length) return { error: "Keine Planmappe da." };
  try {
    const titel = String(e.titel || "Bau").replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
    const stempel = new Date().toISOString().slice(0, 16).replace("T", " ").replace(":", "-");
    const ordner = path.join(process.env.FRIDAY_ARCHIV_DIR || path.join(os.homedir(), "Friday-Archiv"), "Bauplaene", `${stempel} ${titel}`);
    fs.mkdirSync(ordner, { recursive: true });
    e.blaetter.forEach((b, i) => fs.writeFileSync(path.join(ordner, `Blatt ${i + 1} - ${b.titel}.svg`), b.svg));
    const kz = (e.kennzahlen || []).map((k) => `- ${k.label}: ${k.wert}`).join("\n");
    const statik = (e.statik || []).map((g) => `${g.titel}\n${(g.zeilen || []).map((z) => `  - ${z.label}: ${z.wert}`).join("\n")}`).join("\n\n");
    const brief = `Betreff: Anfrage zur Planung – ${e.titel}${e.ort?.name ? ` (${e.ort.name})` : ""}\n\nSehr geehrte Damen und Herren,\n\nanbei sende ich Ihnen einen Vorentwurf für eine ${e.werte?.typName || "Brücke"} an folgender Stelle: ${e.ort?.lat?.toFixed(5)}, ${e.ort?.lon?.toFixed(5)}${e.ort?.name ? ` bei ${e.ort.name}` : ""}.\nIch bitte um eine erste Einschätzung, welche Unterlagen und Abstimmungen für das weitere Verfahren nötig sind.\n\nKennzahlen:\n${kz}\n\nDie Planmappe mit ${e.blaetter.length} Blättern (Geländeschnitt, Bogen und Lasten, Gründung, Pfeiler, Überbau und Mengen) liegt bei.\n\nMit freundlichen Grüßen\n`;
    fs.writeFileSync(path.join(ordner, "Anschreiben Straßenbauamt.txt"), brief);
    fs.writeFileSync(path.join(ordner, "Statik und Kennzahlen.txt"), `${e.titel}\n\n${kz}\n\n${statik}\n\nDaten: ${(e.quellen || []).join(", ")}\n`);
    return { ok: true, ordner, blaetter: e.blaetter.length };
  } catch (err) { return { error: String(err.message || err).slice(0, 120) }; }
}

function schritt(job, s) { job.schritt = s; job.schritte.push({ text: s, zeit: Date.now() - job.start }); }

async function analyseBruecke(job, wunsch, ort) {
  let { lat, lon } = ort;
  // „über die Spree in Berlin“ ohne Karte: den Fluss bei dem Ort suchen
  if (wunsch.flussName && !wunsch.hier) {
    schritt(job, `Suche ${wunsch.flussName} bei ${ort.name || "dem Ort"}`);
    const name = wunsch.flussName.replace(/^(die|den|das) /, "");
    const nm = name.replace(/[^a-zäöüß -]/gi, ""), um = `(around:9000,${lat.toFixed(5)},${lon.toFixed(5)})`;
    const r = await overpass(`(way${um}[waterway][name~"^${nm}",i];way${um}[natural=water][name~"^${nm}",i];relation${um}[natural=water][name~"^${nm}",i];);out geom 60;`).catch(() => null);
    const pr = projektion(lat, lon);
    let best = null;
    for (const el of r?.daten?.elements || []) for (const s of strecken(el)) for (let i = 1; i < s.length; i++) { const n = naechsterPunkt([0, 0], pr.zu(s[i - 1].lat, s[i - 1].lon), pr.zu(s[i].lat, s[i].lon)); if (!best || n.d < best.d) best = n; }
    if (best) ({ lat, lon } = pr.von(...best.q));
  }
  schritt(job, "Lese Gewässer, Ufer und Brücken aus OpenStreetMap");
  // v12.9.0: Tal gleich mit vermessen – liegt der Fluss tief unten im Tal (Lennetal), wird es eine Talbrücke hoch oben
  const [r, talVorab] = await Promise.all([
    overpass(overpassAbfrage(lat, lon, "bruecke"), { maxAlterMs: 7 * 24 * 3600e3, timeout: 15000 }),
    wunsch.nutzung === "fuss" && !/^tal/.test(wunsch.typ || "") ? null : talSuchen(lat, lon).catch(() => null),
  ]);
  const lage = brueckenLage(r.daten, lat, lon);
  if (talVorab && (/^tal/.test(wunsch.typ || "") || (talVorab.tiefe >= 50 && !wunsch.typ))) {
    schritt(job, `Tiefes Tal: ${de(talVorab.tiefe)} m – ich hole mir das Geländemodell`);
    return analyseTal(job, wunsch, { lat, lon }, talVorab, r.daten, lage?.gewaesser?.name || "");
  }
  if (!lage) {
    // v10.5.0: kein Wasser – vielleicht ein Tal? Dann eine Talbrücke aus Spannbeton an der echten Stelle.
    schritt(job, "Kein Wasser – vermesse das Gelände rundherum");
    const tal = talVorab || await talSuchen(lat, lon).catch(() => null);
    if (tal) return analyseTal(job, wunsch, { lat, lon }, tal, r.daten);
    throw Object.assign(new Error("Ich sehe hier keinen Fluss, keinen See und kein Tal. Setz den Punkt aufs Wasser oder mitten ins Tal und sag es nochmal."), { nett: true });
  }
  schritt(job, `${lage.gewaesser.name || lage.gewaesser.art}: ${de(lage.gewaesser.breite)} m breit`);
  schritt(job, "Messe Uferhöhen im Höhenmodell");
  const pts = [lage.mitte, ...lage.uferInnen];
  // v10.7.1: Höhen, Pegel und Ortsname gleichzeitig holen (vorher nacheinander → langer Start)
  const schiff0 = schifffahrt(lage.gewaesser.tags, lage.gewaesser.typ);
  const [e, pg0, ortName0] = await Promise.all([
    hoehen(pts).catch(() => []),
    /^(stream|ditch|drain|lake)$/.test(lage.gewaesser.typ) ? null : pegel(lage.mitte.lat, lage.mitte.lon, lage.gewaesser.name).catch(() => null),
    ortsname(lage.mitte.lat, lage.mitte.lon).catch(() => ""),
  ]);
  let uferHoehe = [2.5, 2.5], hoeheQuelle = "geschätzt";
  if (e.length === 3 && e.every(Number.isFinite)) { uferHoehe = [e[1] - e[0], e[2] - e[0]].map((v) => Math.max(0.8, Math.min(35, Math.round(v * 10) / 10))); hoeheQuelle = "Copernicus-Höhenmodell"; }
  lage.wasserHoehe = Number.isFinite(e[0]) ? e[0] : null;
  schritt(job, "Prüfe Schifffahrt und Pegel");
  const schiff = schiff0, pg = pg0;
  lage.pegel = pg; lage.schiff = schiff; lage.uferHoeheQuelle = hoeheQuelle;
  lage.ortName = ortName0;
  schritt(job, "Berechne die Brücke");
  // Ohne Straße in der Nähe: Fuß- und Radwegbrücke (außer Kevin sagt Straßenbrücke). v10.6.0: an jedem Gewässer, nicht nur am See.
  const autoStrasse = lage.strassen.some((x) => (lage.see ? /^(motorway|trunk|primary|secondary|tertiary)$/ : /^(motorway|trunk|primary|secondary|tertiary|unclassified|residential)$/).test(x.art));
  const laendlich = !lage.strassen.some((x) => /^(motorway|trunk|primary|secondary|tertiary|residential|living_street|service)$/.test(x.art));
  const nutzung = wunsch.nutzungExplizit || autoStrasse ? wunsch.nutzung : "fuss";
  lage.nutzungGrund = nutzung !== wunsch.nutzung ? `${lage.see ? "Am See" : "Hier"} führt keine Straße hin, darum eine Fuß- und Radwegbrücke. Sag „Straßenbrücke“, wenn Autos drüber sollen.` : "";
  // v10.6.0: verschiedene Brückenarten vergleichen, die sicherste und passendste wird gebaut
  const b0 = bemesseBruecke({ breiteWasser: lage.gewaesser.breite, uferHoehe, schiff, pegelInfo: pg, nutzung, spuren: wunsch.spuren });
  const vergleich = vergleicheBruecken({ L: b0.spannweite, nutzung, schiff, laendlich, pegel: Boolean(pg) });
  const b = bemesseBruecke({ breiteWasser: lage.gewaesser.breite, uferHoehe, schiff, pegelInfo: pg, nutzung, typWunsch: (/^tal/.test(wunsch.typ || "") ? null : wunsch.typ) || vergleich.beste, spuren: wunsch.spuren });
  b.laendlich = laendlich; b.vergleich = { ...vergleich, gewaehlt: b.typ, wunsch: Boolean(wunsch.typ) };
  const plan = planBruecke(lage, b);
  const sprechen = sprechBruecke(lage, b);
  const ansage = ansageBruecke(lage, b, plan.statik);
  return {
    art: "bruecke", titel: plan.titel, ort: { name: lage.ortName, ...lage.mitte },
    karte: { lat: lage.mitte.lat, lon: lage.mitte.lon, achse: lage.achse, wasserHoehe: lage.wasserHoehe, ufer: lage.ufer, abriss: [], radius: Math.round(Math.max(70, b.spannweite * 2.2 + Math.max(...b.rampen) + 30)) },
    lage: { gewaesser: lage.gewaesser, schiff, pegel: pg, uferHoehe, uferHoeheQuelle: hoeheQuelle, bruecken: lage.bruecken, strassen: lage.strassen.map((s) => s.name).filter(Boolean).slice(0, 3) },
    werte: b, kennzahlen: plan.kennzahlen, statik: plan.statik, plan, skizze: skizzeBruecke(lage, b), sprechen, ansage,
    quellen: ["OpenStreetMap (Overpass)", hoeheQuelle === "geschätzt" ? null : "Copernicus-Höhenmodell (Open-Meteo)", pg ? `PEGELONLINE, Pegel ${pg.name}` : null].filter(Boolean),
  };
}

// ---------- v10.6.0 Brückenarten vergleichen: Sicherheit zuerst ----------
// Grundlagen: übliche Stützweiten je Bauart (Leonhardt „Brücken“, BASt-Bauwerksstatistik), Prüfaufwand nach DIN 1076
// (Seile, Hänger und viele Knoten = mehr Prüfung), Kosten je m² aus BASt-Kostenkennwerten (gerundet, siehe EURO).
const ARTEN = {
  // v11.8.0: kurze Brücken als Rahmen (keine Lager, keine Fugen); Balken ab ~35 m, Bogen ab ~50 m
  rahmenbruecke: { von: 0, bis: 35, sicher: (L) => (L <= 25 ? 9.7 : 9.4), wartung: 9.5, natur: 7, stadt: 8, bau: 7,
    gut: "Platte und Wände sind ein Stück Beton, ohne Lager und Fugen – sehr robust und kaum Wartung", schlecht: "nur für kurze Strecken bis etwa 35 Meter" },
  balkenbruecke: { von: 0, bis: 80, sicher: (L) => (L <= 35 ? 9.3 : 9.3 - (L - 35) / 6), wartung: 9, natur: 9, stadt: 6, bau: 9,
    gut: "einfach, robust, wenige Teile und leicht zu prüfen", schlecht: "wird bei großer Spannweite sehr hoch und schwer" },
  fachwerkbruecke: { von: 20, bis: 160, sicher: (L, n) => (n === "bahn" ? 9 : 7.5), wartung: 6, natur: 6, stadt: 6, bau: 8,
    gut: "sehr steif, ideal für schwere Lasten", schlecht: "viele Knoten, die rosten können und oft geprüft werden müssen" },
  bogenbruecke: { von: 35, bis: 260, sicher: (L) => (L <= 220 ? 9 : 8), wartung: 7.5, natur: 7, stadt: 9, bau: 7,
    gut: "trägt über Druck wie ein Gewölbe, sehr tragfähig und ohne Pfeiler im Wasser", schlecht: "die Hänger brauchen regelmäßige Prüfung" },
  schraegseilbruecke: { von: 120, bis: 900, sicher: (L) => (L >= 200 ? 8.5 : 7), wartung: 6, natur: 4, stadt: 8, bau: 5,
    gut: "überspannt große Weiten ohne Pfeiler im Wasser", schlecht: "Seile müssen gegen Schwingungen gedämpft und oft geprüft werden" },
  holzbruecke: { von: 0, bis: 40, nur: "fuss", sicher: (L) => (L <= 25 ? 8.5 : 8), wartung: 6.5, natur: 10, stadt: 6, bau: 9,
    gut: "leicht, schnell gebaut und passt in die Natur", schlecht: "Holz muss vor Nässe geschützt und öfter geprüft werden" },
  haengebruecke: { von: 300, bis: 2000, sicher: (L) => (L >= 600 ? 8 : 6.5), wartung: 5, natur: 3, stadt: 7, bau: 4,
    gut: "die einzige Bauart für sehr große Weiten", schlecht: "windanfällig und wartungsintensiv" },
};
export function vergleicheBruecken({ L, nutzung = "strasse", schiff = {}, laendlich = false, pegel = false }) {
  const arten = Object.entries(ARTEN).map(([typ, a]) => {
    const machbar = L >= a.von && L <= a.bis && !(nutzung === "bahn" && typ === "haengebruecke") && (!a.nur || a.nur === nutzung);
    const sicherheit = Math.max(0, Math.min(10, a.sicher(L, nutzung)));
    const kosten = Math.max(0, Math.min(10, 10 - (EURO[typ] - 3500) / 700));
    const umgebung = laendlich ? a.natur : a.stadt;
    // Sicherheit zählt am meisten, dann Wartung (bleibt sicher), Kosten, Umgebung, Bauzeit
    const punkte = Math.round((0.4 * sicherheit + 0.2 * a.wartung + 0.2 * kosten + 0.1 * umgebung + 0.1 * a.bau) * 10) / 10;
    return { typ, name: TYPNAME[typ], machbar, punkte: machbar ? punkte : 0, sicherheit: Math.round(sicherheit * 10) / 10, gut: a.gut, schlecht: a.schlecht,
      grund: machbar ? "" : a.nur && a.nur !== nutzung ? "nur für Fußgänger und Radfahrer" : L < a.von ? `für ${de(L)} m Spannweite überdimensioniert` : `schafft keine ${de(L)} m` };
  }).sort((x, y) => y.punkte - x.punkte || y.sicherheit - x.sicherheit);
  const beste = arten.find((x) => x.machbar) || arten[0];
  const warum = [beste.gut];
  if (schiff?.klasse) warum.push(`kein Pfeiler im Fahrwasser, also kein Risiko durch Schiffsanprall`);
  if (pegel) warum.push("die Höhe kommt vom echten Hochwasserstand am Pegel");
  if (laendlich) warum.push("sie passt in die Landschaft");
  return { beste: beste.typ, arten, warum };
}

// ---------- v10.5.0 Talbrücke: über ein echtes Tal (Höhenprofile aus dem Copernicus-Höhenmodell) ----------
const TAL_RICHTUNGEN = 8, TAL_SCHRITT = 25, TAL_WEIT = 800; // v12.9.0: ±800 m, damit auch 1-km-Täler (Lennetal) passen

async function hoehenViele(punkte) {
  const aus = [];
  for (let i = 0; i < punkte.length; i += 95) aus.push(...(await hoehen(punkte.slice(i, i + 95))));
  return aus;
}

/** Höhenprofile in 8 Richtungen um den Punkt (±800 m, alle 25 m). */
export async function talSuchen(lat, lon) {
  const pr = projektion(lat, lon), n = TAL_WEIT / TAL_SCHRITT, profile = [], punkte = [];
  for (let k = 0; k < TAL_RICHTUNGEN; k++) {
    const b = (k * 180) / TAL_RICHTUNGEN, r = [Math.sin(b * RAD), Math.cos(b * RAD)];
    const d = Array.from({ length: 2 * n + 1 }, (_, i) => (i - n) * TAL_SCHRITT);
    profile.push({ achse: b, d });
    for (const x of d) punkte.push(pr.von(r[0] * x, r[1] * x));
  }
  const z = await hoehenViele(punkte);
  if (z.length !== punkte.length) return null;
  profile.forEach((p, k) => { p.z = z.slice(k * p.d.length, (k + 1) * p.d.length); });
  return talAuswerten(profile);
}

/** Sucht die kürzeste Querung: Fahrbahn so hoch, dass beide Hänge sie erreichen, höchstens 1.200 m lang, mindestens 15 m über dem Talgrund. */
export function talAuswerten(profile) {
  let best = null;
  for (const p of profile) {
    if (!p.z || p.z.some((v) => !Number.isFinite(v))) continue;
    const m = (p.d.length - 1) / 2, z0 = p.z[m];
    const links = p.z.slice(0, m + 1).reverse(), rechts = p.z.slice(m);
    const E = Math.min(Math.max(...links), Math.max(...rechts));
    const kreuz = (seite, zz) => { for (let i = 1; i < seite.length; i++) if (seite[i] >= zz) { const t = (zz - seite[i - 1]) / Math.max(0.01, seite[i] - seite[i - 1]); return (i - 1 + t) * TAL_SCHRITT; } return null; };
    for (let zz = E - 1; zz > z0 + 15; zz -= 4) {
      const dl = kreuz(links, zz), dr = kreuz(rechts, zz);
      if (dl == null || dr == null) continue;
      const L = dl + dr;
      if (L > 1200 || L < 40) continue;
      const innen = p.d.map((d, i) => ({ x: d, z: p.z[i] })).filter((q) => q.x >= -dl && q.x <= dr);
      const zmin = Math.min(...innen.map((q) => q.z));
      const tiefe = zz - zmin;
      if (tiefe < 15) continue;
      const wert = L / Math.min(tiefe, 80); // kurz und trotzdem ein echtes Tal
      const xTief = innen.reduce((a, q) => (q.z < a.z ? q : a), innen[0]).x;
      if (!best || wert < best.wert) best = { wert, achse: kompass(90 - p.achse), richtung: p.achse, dl, dr, laenge: Math.round(L), deckZ: zz, z0, zmin, xTief, tiefe: Math.round(tiefe), profil: innen };
      break; // höchste passende Fahrbahn je Richtung
    }
  }
  return best;
}

function talHoehe(tal, x) {
  const p = tal.profil;
  if (x <= p[0].x) return p[0].z;
  for (let i = 1; i < p.length; i++) if (p[i].x >= x) { const t = (x - p[i - 1].x) / (p[i].x - p[i - 1].x); return p[i - 1].z + t * (p[i].z - p[i - 1].z); }
  return p[p.length - 1].z;
}

export function bemesseTal(tal, { nutzung = "strasse", spuren = null } = {}) {
  const N = NUTZUNG[nutzung] || NUTZUNG.strasse;
  const L = tal.laenge, nf = Math.max(2, Math.round(L / 55)), feld = L / nf;
  let B, fahrstreifen = 0, gleise = 0;
  if (nutzung === "fuss") B = 5;
  else if (nutzung === "bahn") { gleise = 2; B = 14; }
  else { fahrstreifen = Math.max(2, Math.min(8, spuren || 2)); B = fahrstreifen * 3.5 + 2 * 1.8 + 2 * N.gehweg; }
  // Überbau rechnen (Spannbeton-Hohlkasten), dann jeden Pfeiler einzeln
  const fbT = fahrstreifen ? fahrstreifen * 3.5 + 2 * 1.8 : 0;
  const gDeckT = B * 0.62 * 25 + B * (nutzung === "fuss" ? 1.2 : 2.4);
  const qT = nutzung === "fuss" ? 5 * B : nutzung === "bahn" ? 80 * gleise : 9 * 3 + 2.5 * Math.max(0, fbT - 3) + 5 * 2 * 2.5;
  const PT = nutzung === "fuss" ? 0 : nutzung === "bahn" ? 4 * 250 * gleise : 2 * [300, 200, 100].slice(0, Math.min(3, fahrstreifen || 2)).reduce((a, c) => a + c, 0);
  const ub = ueberbauBemessen({ feld, B, gDeck: gDeckT, q: qT, P: PT, bhStart: Math.max(2.5, Math.round((feld / 17) * 10) / 10) });
  const bauhoehe = ub.bh;
  const rand = [tal.profil?.[0], tal.profil?.[tal.profil.length - 1]].filter(Boolean);
  const steil = rand.length ? Math.max(...rand.map((p) => Math.abs(p.z - tal.zmin) / Math.max(1, Math.abs(p.x - (tal.xTief ?? 0))))) : 0;
  const boden = baugrundSchaetzen({ hoeheNN: tal.zmin, tiefe: tal.tiefe, steil });
  const zone = windzone(tal.lat ?? 51, tal.zmin);
  const pfeilerListe = [];
  for (let i = 1; i < nf; i++) {
    const x = -tal.dl + i * feld, H = Math.max(3, tal.deckZ - bauhoehe - talHoehe(tal, x));
    const p = pfeilerBemessen({ H, B, gDeck: gDeckT, q: qT, P: PT, feld, bh: bauhoehe, zone, boden });
    p.x = Math.round(x * 10) / 10; p.name = `P${String(pfeilerListe.length + 1).padStart(2, "0")}`;
    pfeilerListe.push(p);
  }
  const nachweise = brueckenNachweise(pfeilerListe, ub);
  const deck = Math.round((tal.deckZ - tal.z0) * 10) / 10, unten = Math.round((tal.deckZ - tal.zmin - bauhoehe) * 10) / 10;
  const A = L * B;
  const pfeilerH = pfeilerListe.map((p) => p.H);
  const betonUeberbau = A * 0.62, betonPfeiler = pfeilerListe.reduce((s, p) => s + p.beton + (p.pfaehle ? p.pfaehle.platte.laenge * p.pfaehle.platte.breite * p.pfaehle.platte.dicke + p.pfaehle.anzahl * Math.PI * (p.pfaehle.d / 2) ** 2 * p.pfaehle.laenge : 0), 0), widerlager = 2 * (B + 4) * (bauhoehe + 4) * 8;
  const stahl = A * 0.21 + betonPfeiler * 0.12; // Betonstahl + Spannstahl
  const ueberbau = betonUeberbau * 2.5 + A * (nutzung === "fuss" ? 0.08 : 0.24);
  const gesamt = ueberbau + (betonPfeiler + widerlager) * 2.5;
  let verkehr, verkehrText, lkw = 0;
  if (nutzung === "fuss") { verkehr = (5 * A) / 9.81; verkehrText = "5 kN pro m² Menschenmenge (Eurocode)"; }
  else if (nutzung === "bahn") { verkehr = gleise * (4 * 250 + 80 * Math.max(0, L - 6.4)) / 9.81; verkehrText = `Lastmodell 71 auf ${gleise} Gleisen (Eurocode)`; }
  else {
    const fb = fahrstreifen * 3.5 + 2 * 1.8; let kN = 0; const tand = [600, 400, 200];
    for (let i = 0; i < Math.min(3, fahrstreifen); i++) kN += tand[i];
    kN += 9 * 3 * L + 2.5 * Math.max(0, fb - 3) * L + 3 * 2 * N.gehweg * L;
    verkehr = kN / 9.81; lkw = Math.max(1, Math.round(verkehr / 40)); verkehrText = "Lastmodell 1 (Eurocode), alle Spuren voll";
  }
  return {
    typ: "talbruecke", typName: "Talbrücke aus Spannbeton", nutzung, nutzungName: N.name, spannweite: L, feld: Math.round(feld * 10) / 10, felder: nf,
    breite: Math.round(B * 10) / 10, fahrstreifen, gleise, durchfahrt: unten, hwReserve: 0, hwQuelle: "", bauhoehe, deck, uferHoehe: [deck, deck], rampen: [0, 0], steigung: N.steigung,
    pfeilerMax: Math.round(Math.max(0, ...pfeilerH)), pfeiler: nf - 1, tiefe: tal.tiefe,
    stahl: Math.round(stahl), beton: Math.round(betonUeberbau + betonPfeiler + widerlager), ueberbau: Math.round(ueberbau), gesamt: Math.round(gesamt),
    verkehr: Math.round(verkehr), verkehrText, lkw, kosten: Math.round((A * 3400) / 1e5) / 10, bauzeit: Math.round(Math.min(60, 14 + L / 25)), lebensdauer: 100,
    pfeilerListe, ueberbauStatik: ub, nachweise, boden, windzone: zone,
  };
}

export function planTal(tal, b) {
  const D = b.deck, h = b.bauhoehe, B = b.breite, x0 = -tal.dl, x1 = tal.dr, L = x1 - x0, xm = (x0 + x1) / 2;
  const yG = (x) => talHoehe(tal, x) - tal.z0; // Gelände relativ zum Punkt
  const steps = [];
  const pf = [];
  for (let i = 1; i < b.felder; i++) {
    const x = x0 + i * b.feld, yu = yG(x) - 1.5; // Pfahlkopfplatte im Hang
    const p = b.pfeilerListe?.[i - 1];
    if (p) {
      const pk = p.pfaehle;
      if (pk) {
        pf.push(box("Pfahlkopfplatte", [x, yu - pk.platte.dicke / 2, 0], [pk.platte.laenge, pk.platte.dicke, pk.platte.breite], "grau", "beton", { unterirdisch: true }));
        const [c, r] = pk.raster;
        for (let u = 0; u < c; u++) for (let v = 0; v < r; v++) pf.push(zyl("Bohrpfahl", [x - ((r - 1) * pk.abstand) / 2 + v * pk.abstand, yu - pk.platte.dicke - pk.laenge / 2, -((c - 1) * pk.abstand) / 2 + u * pk.abstand], pk.d / 2, pk.laenge, "y", "grau", "beton", { unterirdisch: true }));
      }
      pf.push(box("Pfeiler", [x, (yu + D - h - 0.6) / 2, 0], [p.a, D - h - 0.6 - yu, p.bq], "grau", "beton"));
    } else for (const sz of [-1, 1]) {
      pf.push(box("Pfahlkopfplatte", [x, yu - 1.2, sz * B * 0.22], [7.2, 2.5, 8.5], "grau", "beton", { unterirdisch: true }));
      pf.push(box("Pfeiler", [x, (yu + D - h - 0.6) / 2, sz * B * 0.22], [4.2, D - h - 0.6 - yu, 5.5], "grau", "beton"));
    }
    pf.push(box("Pfeilerkopf", [x, D - h - 0.4, 0], [5, 0.8, B * 0.7], "grau", "beton"));
    for (const sz of [-1, 1]) pf.push(box("Kalottenlager", [x, D - h - 0.05, sz * B * 0.22], [1.1, 0.12, 1.1], "grau", "stahl_grau"));
  }
  const pfH = b.pfeilerListe?.reduce((a, p) => (p.H > (a?.H || 0) ? p : a), null);
  steps.push({ status: "Pfeiler", sagen: pfH ? `${b.pfeiler} hohle Pfeiler aus Stahlbeton, jeden einzeln gerechnet. Der höchste ist ${de(pfH.H)} Meter hoch, ${de(pfH.a, 1)} mal ${de(pfH.bq, 1)} Meter, und steht auf ${pfH.pfaehle?.anzahl || 0} Bohrpfählen.${b.nachweise?.satz ? ` ${b.nachweise.satz}` : ""}` : `${b.pfeiler} Doppelpfeiler aus Stahlbeton, der höchste ist ${de(b.pfeilerMax)} Meter hoch. Sie stehen auf Pfahlkopfplatten im Hang.`, teile: pf });
  steps.push({ status: "Widerlager", sagen: "An beiden Hängen ein Widerlager aus Stahlbeton.", teile: [x0 - 4, x1 + 4].map((x, i) => box(`Widerlager ${i ? "Ost" : "West"}`, [x, D - h - 3 + (h + 3) / 2 - 1, 0], [8, h + 5, B + 4], "grau", "beton")) });
  steps.push({ status: "Überbau", sagen: `Der Spannbeton-Hohlkasten, ${de(h, 1)} Meter hoch, im Taktschiebeverfahren über ${b.felder} Felder mit je ${de(b.feld)} Metern.`, teile: [
    box("Hohlkasten", [xm, D - h / 2 - 0.3, 0], [L + 8, h - 0.6, B * 0.55], "grau", "beton"),
    ...[-1, 1].map((sz) => box("Kragarm", [xm, D - 0.55, sz * B * 0.36], [L + 8, 0.5, B * 0.3], "grau", "beton")),
    ...(b.nutzung === "fuss" ? [box("Gehwegplatte", [xm, D - 0.15, 0], [L + 8, 0.3, B], "grau", "beton")] : fahrbahn({ x0: x0 - 4, x1: x1 + 4, y: D - 0.3, B, platte: 0.3, laternen: 40, autos: Math.min(6, Math.round(L / 40)), geh: 1.6 })),
  ] });
  const out = ausstatten(steps, { ...b, spannweite: null }, { widerlager: false });
  const plan = ergebnis("Talbrücke", "Talbrücke aus Spannbeton", out, { Länge: b.spannweite, Felder: b.felder, Breite: b.breite, "Höhe über Talgrund": Math.round(tal.deckZ - tal.zmin) }, `${b.nutzungName} über das Tal.`);
  plan.titel = "Talbrücke über das Tal"; plan.einleitung = "Ich baue die Talbrücke genau an die Stelle.";
  plan.kennzahlen = [
    ["Tal", `${de(b.tiefe)} m tief, ${de(b.spannweite)} m breit auf Fahrbahnhöhe`], ["Brückenart", b.typName],
    ["Nutzung", b.nutzung === "strasse" ? `${b.fahrstreifen} Fahrstreifen, Rad- und Gehwege` : b.nutzung === "bahn" ? `${b.gleise} Gleise` : "Fuß- und Radweg"],
    ["Länge", `${de(b.spannweite)} m, ${b.felder} Felder à ${de(b.feld)} m`], ["Breite", `${de(b.breite, 1)} m`],
    ["Höchster Pfeiler", `${de(b.pfeilerMax)} m`], ["Frei unter der Brücke", `${de(b.durchfahrt)} m bis zum Talgrund`],
    ["Gewicht", `${de(b.gesamt)} t (Überbau ${de(b.ueberbau)} t)`], ["Stahl", `${de(b.stahl)} t Beton- und Spannstahl`], ["Beton", `${de(b.beton)} m³`],
    ["Traglast", `${de(b.verkehr)} t Verkehr gleichzeitig`], ...(b.lkw ? [["Das sind", `${de(b.lkw)} Lkw à 40 t`]] : []),
    ["Baukosten", `ca. ${de(b.kosten, 1)} Mio. €`], ["Bauzeit", `ca. ${de(b.bauzeit)} Monate`],
  ].map(([label, wert]) => ({ label, wert }));
  plan.statik = statikBruecke(b, { gewaesser: { breite: b.spannweite }, schiff: {} });
  if (b.nachweise) plan.statik.unshift(
    { titel: "Pfeiler einzeln", zeilen: b.pfeilerListe.map((p) => ({ label: `${p.name}`, wert: `${de(p.H, 1)} m, hohl ${de(p.a, 1)} × ${de(p.bq, 1)} m, Wand ${de(p.t * 100)} cm, ${de(p.Nd, 1)} MN${p.pfaehle ? `, ${p.pfaehle.anzahl} Pfähle à ${p.pfaehle.laenge} m` : ""}` })) },
    { titel: "Gründung", zeilen: [{ label: "Baugrund", wert: `${b.boden.name} (geschätzt)` }, { label: "Verfahren", wert: b.boden.verfahren }] },
    b.nachweise.gruppe, ...(b.nachweise.verstaerktGruppe ? [b.nachweise.verstaerktGruppe] : []));
  plan.fazit = "Fertig, Chef. So steht sie im echten Tal.";
  return plan;
}

async function analyseTal(job, wunsch, ort, tal, daten, fluss = "") {
  schritt(job, `Tal gefunden: ${de(tal.tiefe)} m tief, ${de(tal.laenge)} m breit`);
  const b = bemesseTal(tal, { nutzung: wunsch.nutzung, spuren: wunsch.spuren });
  const pr = projektion(ort.lat, ort.lon), r = [Math.sin(tal.richtung * RAD), Math.cos(tal.richtung * RAD)];
  const ufer = [pr.von(-r[0] * tal.dl, -r[1] * tal.dl), pr.von(r[0] * tal.dr, r[1] * tal.dr)];
  // v12.9.0: tiefes Tal → Bogen-Talbrücke mit Planmappe
  const bg = /^(balken|rahmen|holz|fachwerk|haenge|schraegseil)/.test(wunsch.typ || "") ? null : bogenSuchen(tal, Math.max(2.8, b.bauhoehe));
  if (bg) return analyseTalBogen(job, wunsch, ort, tal, daten, fluss, b, bg, ufer);
  const plan = planTal(tal, b);
  const ortName = await ortsname(ort.lat, ort.lon);
  const strassen = [...new Set((daten?.elements || []).map((e) => e.tags?.highway && e.tags?.name).filter(Boolean))].slice(0, 3);
  const la = plan.statik.find((x) => x.werte)?.werte;
  const breit = de(b.breite, 1).replace(/,0$/, "");
  const ansage = {
    start: `Ich lege ein Raster über die Stelle und scanne das Gelände. Hier ist kein Wasser, aber ein Tal: ${de(b.tiefe)} Meter tief und auf Fahrbahnhöhe ${de(b.spannweite)} Meter breit. Ich baue eine Talbrücke aus Spannbeton mit ${b.felder} Feldern.`,
    ende: [`Fertig. Die Talbrücke ist ${de(b.spannweite)} Meter lang und ${breit} Meter breit${b.fahrstreifen ? `, mit ${b.fahrstreifen} Fahrspuren` : ""}.`,
      `Die Fahrbahn liegt ${de(Math.round(tal.deckZ - tal.zmin))} Meter über dem Talgrund, der höchste Pfeiler ist ${de(b.pfeilerMax)} Meter hoch.`,
      `Sie braucht ${de(b.stahl)} Tonnen Stahl, wiegt ${de(b.gesamt)} Tonnen und trägt ${de(b.verkehr)} Tonnen Verkehr gleichzeitig.`,
      ...(b.nachweise ? [b.nachweise.haelt ? `Alle ${b.nachweise.alle.length} Nachweise halten, am knappsten ist ${b.nachweise.knappster.name} mit ${b.nachweise.knappster.ausnutzung} Prozent.` : `Achtung: ${b.nachweise.knappster.name} hält nicht.`] : []),
      ...(la ? [`Jedes Lager drückt mit ${de(la.lastT)} Tonnen auf den Beton, das sind ${de(la.druck, 1)} Newton pro Quadratmillimeter, der Beton ist zu ${la.druckProzent} Prozent ausgelastet. Je Lager halten ${la.bolzen} Ankerbolzen M30, zu ${la.bolzenProzent} Prozent ausgelastet.`] : [])].join(" "),
  };
  return {
    art: "bruecke", titel: plan.titel, ort: { name: ortName, lat: ort.lat, lon: ort.lon },
    karte: { lat: ort.lat, lon: ort.lon, achse: tal.achse, wasserHoehe: tal.z0, ufer, abriss: [], radius: Math.max(300, b.spannweite * 1.3) },
    lage: { tal: { tiefe: b.tiefe, laenge: b.spannweite }, strassen },
    werte: b, kennzahlen: plan.kennzahlen, statik: plan.statik, plan, skizze: null, sprechen: ansage.start, ansage,
    quellen: ["OpenStreetMap (Overpass)", "Copernicus-Höhenmodell (Open-Meteo), 8 Geländeprofile"],
  };
}

/** v12.9.0 Bogen-Talbrücke: Geländeschnitt, Bogen, Gründung, Pfeiler einzeln, Taktschieben, Planmappe mit 5 Blättern. */
async function analyseTalBogen(job, wunsch, ort, tal, daten, fluss, b0, bg, ufer) {
  schritt(job, `Geländemodell: Talsohle ${de(tal.zmin, 1)} m NN, Fahrbahn ${de(tal.deckZ, 1)} m NN`);
  schritt(job, `Bogen passt: ${de(bg.l)} m weit, ${de(bg.f)} m Stich`);
  const w = bemesseBogen(tal, b0, bg);
  schritt(job, `Bemesse ${w.pfeiler.length} Pfeiler einzeln und die Gründung`);
  const b = { ...b0, typName: "Bogen-Talbrücke aus Stahlbeton", felder: w.nf, feld: w.feld, bauhoehe: w.bh, pfeiler: w.pfeiler.length, pfeilerMax: Math.round(w.maxPfeiler),
    beton: w.mengen.beton, stahl: w.mengen.stahl, gesamt: w.mengen.gesamt, kosten: w.mengen.kosten, bauzeit: w.mengen.bauzeit,
    durchfahrt: Math.round((w.unterkante - tal.zmin) * 10) / 10, bogen: { l: bg.l, f: bg.f, N: w.bogen.N, ausnutzung: w.bogen.ausnutzung } };
  b.ueberbau = Math.round(w.L * b.breite * (0.62 * 2.5 + (b.nutzung === "fuss" ? 0.08 : 0.24)));
  const D = b.deck, x0 = -tal.dl, x1 = tal.dr;
  const fb = b.nutzung === "fuss" ? [box("Gehwegplatte", [(x0 + x1) / 2, D - 0.15, 0], [x1 - x0 + 8, 0.3, b.breite], "grau", "beton")]
    : fahrbahn({ x0: x0 - 4, x1: x1 + 4, y: D - 0.3, B: b.breite, platte: 0.3, laternen: 40, autos: Math.min(6, Math.round(w.L / 60)), geh: 1.6 });
  const steps = teileBogen(tal, w, { fahrbahn: fb, B: b.breite });
  const out = ausstatten(steps, { ...b, spannweite: null }, { widerlager: false });
  const plan = ergebnis("Bogen-Talbrücke", b.typName, out, { Länge: w.L, Bogen: bg.l, Stich: bg.f, Breite: b.breite, "Höhe über Talgrund": Math.round(tal.deckZ - tal.zmin) }, `${b.nutzungName} mit Betonbogen über das Tal.`);
  const [ortName] = await Promise.all([ortsname(ort.lat, ort.lon).catch(() => "")]);
  plan.titel = `Bogen-Talbrücke${fluss ? ` über ${mitArtikel(fluss, "akk")}` : ortName ? ` bei ${ortName}` : ""}`;
  plan.einleitung = "Ich rechne die Brücke durch, dann baue ich sie genau an die Stelle.";
  plan.kennzahlen = [
    ["Tal", `${de(tal.deckZ - tal.zmin)} m tief, ${de(w.L)} m von Hang zu Hang`], ["Brückenart", b.typName],
    ["Bogen", `${de(bg.l)} m weit, ${de(bg.f)} m Stich, drückt mit ${de(w.bogen.N)} MN`], ["Ausnutzung Bogen", `${w.bogen.ausnutzung} % (${de(w.bogen.tonnen)} t Beton)`],
    ["Nutzung", b.nutzung === "strasse" ? `${b.fahrstreifen} Fahrstreifen, Rad- und Gehwege` : b.nutzung === "bahn" ? `${b.gleise} Gleise` : "Fuß- und Radweg"],
    ["Pfeiler", `${w.pfeiler.length}, keiner gleich, der höchste ${de(w.maxPfeiler)} m`], ["Gründung", `${w.pfeiler.filter((p) => p.pfaehle).reduce((s, p) => s + p.pfaehle.anzahl, 0)} Bohrpfähle, ${de(w.boden.pfahlL)} m tief`],
    ["Temperatur", `im Sommer ${de(w.temp.sommer)} cm länger`], ["Beton", `${de(w.mengen.beton)} m³`], ["Stahl", `${de(w.mengen.stahl)} t`],
    ["Baukosten", `ca. ${de(w.mengen.kosten, 1)} Mio. €`], ["Bauzeit", `ca. ${de(w.mengen.bauzeit)} Monate`],
  ].map(([label, wert]) => ({ label, wert }));
  const lager = statikBruecke(b, { gewaesser: { breite: w.L }, schiff: {} }).find((g) => g.titel === "Lager und Bolzen");
  plan.statik = [...statikBogen(w), ...(lager ? [lager] : [])];
  plan.fazit = "Fertig, Chef. So steht sie im echten Tal.";
  const strassen = [...new Set((daten?.elements || []).map((e) => e.tags?.highway && e.tags?.name).filter(Boolean))].slice(0, 3);
  schritt(job, "Zeichne die Planmappe");
  const blaetter = planmappe(tal, w, { projekt: plan.titel, ort: ortName, fluss, achse: tal.achse < 0 ? `${Math.round(tal.achse + 360)}°` : `${Math.round(tal.achse)}°` });
  const ansage = ansageBogen(tal, w, { fluss: fluss ? mitArtikel(fluss) : "", ort: ortName, sekunden: Math.max(1, Math.round((Date.now() - job.start) / 1000)) });
  return {
    art: "bruecke", titel: plan.titel, ort: { name: ortName, lat: ort.lat, lon: ort.lon },
    karte: { lat: ort.lat, lon: ort.lon, achse: tal.achse, wasserHoehe: tal.z0, ufer, abriss: [], radius: Math.max(400, w.L * 1.2), talGrund: tal.zmin - tal.z0, talTief: tal.xTief ?? 0 },
    lage: { tal: { tiefe: Math.round(tal.deckZ - tal.zmin), laenge: Math.round(w.L), fluss }, strassen },
    werte: { ...b, spannweite: Math.round(w.L) }, kennzahlen: plan.kennzahlen, statik: plan.statik, plan, skizze: blaetter[0].svg, blaetter, sprechen: ansage.start, ansage, bogenTal: true,
    quellen: ["OpenStreetMap (Overpass)", "Copernicus-Höhenmodell (Open-Meteo), 8 Geländeprofile", "Lasten DIN EN 1991-2, Beton DIN EN 1992"],
  };
}

/** v10.5.0 Ansage in drei Teilen: vor dem Scan, je Bauschritt (sagen im Plan), am Ende alle Zahlen. */
// ---------- v14.1.0 Zwischen zwei Punkten bauen (Kevin, 26.12.2026) ----------
// Im Lagezentrum (3D-Welt) tippt Kevin zwei Stellen an – zum Beispiel zwei Bergkanten am Grand Canyon – und sagt:
//   „Friday, spann mir hier eine Brücke drüber“  → Brücke genau von Punkt A nach Punkt B (Talbrücke, Bogen oder Hängebrücke)
//   „bau mir eine Gondel / Seilbahn dazwischen“  → Seilbahn mit Tal- und Bergstation, Stützen nach dem echten Geländeprofil
// Höhen: Copernicus-Höhenmodell (Open-Meteo) entlang der Linie A→B. Die Karte passt Anfang und Ende im Dashboard
// zusätzlich an die echte 3D-Oberfläche an (karte.anker).

/** Entfernung (m) und Kompass-Richtung (°) von a nach b. */
export function strecke(a, b) {
  const m = { lat: (a.lat + b.lat) / 2, lon: (a.lon + b.lon) / 2 };
  const pr = projektion(m.lat, m.lon), pa = pr.zu(a.lat, a.lon), pb = pr.zu(b.lat, b.lon);
  const d = sub(pb, pa), L = len(d);
  return { L, richtung: ((Math.atan2(d[0], d[1]) / RAD) + 360) % 360, mitte: m, pr, pa, pb };
}
/** Höhenprofil von a nach b: [{x, z}] mit x von -L/2 bis +L/2 (Meter), z in m NN. */
async function profilZwischen(a, b, schritt = 20, minN = 21, maxN = 141) {
  const l = strecke(a, b), n = Math.max(minN, Math.min(maxN, Math.ceil(l.L / schritt) + 1));
  const punkte = Array.from({ length: n }, (_, i) => { const f = i / (n - 1); return { lat: a.lat + (b.lat - a.lat) * f, lon: a.lon + (b.lon - a.lon) * f }; });
  const z = await hoehenViele(punkte);
  if (z.length !== n || z.filter(Number.isFinite).length < n * 0.8) throw Object.assign(new Error("Das Höhenmodell antwortet gerade nicht. Versuch es gleich nochmal."), { nett: true });
  // Lücken (null) aus den Nachbarn füllen
  for (let i = 0; i < n; i++) if (!Number.isFinite(z[i])) { let j = i; while (j < n && !Number.isFinite(z[j])) j++; z[i] = Number.isFinite(z[j]) ? z[j] : z[i - 1] ?? 0; }
  return { ...l, profil: z.map((v, i) => ({ x: -l.L / 2 + (i * l.L) / (n - 1), z: v })) };
}
const hoeheBei = (profil, x) => talHoehe({ profil }, x);
const runde = (v, d = 1) => Math.round(v * 10 ** d) / 10 ** d;

/**
 * Aus dem Profil A→B ein „Tal“ wie bei talSuchen machen: Fahrbahn auf Höhe der niedrigeren Kante,
 * auf der höheren Seite endet die Brücke dort, wo der Hang die Fahrbahn erreicht.
 */
export function talZwischen(p) {
  const prof = p.profil, n = prof.length, zA = prof[0].z, zB = prof[n - 1].z;
  const deckZ = Math.min(zA, zB);
  // v14.1.0: Auf beiden Seiten dort anfangen, wo das Gelände unter die Fahrbahn fällt (Punkte dürfen weiter hinten auf der Hochfläche liegen)
  let xl = prof[0].x, xr = prof[n - 1].x;
  const schnitt = (i, j) => { const t = (deckZ - prof[i].z) / ((prof[j].z - prof[i].z) || 1e-6); return prof[i].x + Math.max(0, Math.min(1, t)) * (prof[j].x - prof[i].x); };
  for (let i = 1; i < n; i++) if (prof[i].z < deckZ - 0.5) { xl = schnitt(i - 1, i); break; }
  for (let i = n - 2; i >= 0; i--) if (prof[i].z < deckZ - 0.5) { xr = schnitt(i + 1, i); break; }
  if (xr <= xl) { xl = prof[0].x; xr = prof[n - 1].x; }
  const innen = prof.filter((q) => q.x > xl && q.x < xr);
  const zmin = Math.min(deckZ, ...innen.map((q) => q.z));
  const xm = (xl + xr) / 2, L = xr - xl;
  const tief = innen.reduce((a, q) => (q.z < a.z ? q : a), innen[0] || { x: xm, z: zmin });
  const profil = [{ x: -L / 2, z: deckZ }, ...innen.map((q) => ({ x: q.x - xm, z: q.z })), { x: L / 2, z: deckZ }];
  return { achse: p.richtung, richtung: p.richtung, dl: L / 2, dr: L / 2, laenge: Math.round(L), deckZ, z0: hoeheBei(profil, 0), zmin, xTief: tief.x - xm, tiefe: Math.round(deckZ - zmin), profil, verschub: xm, hangA: zA - deckZ, hangB: zB - deckZ };
}

/** Alle Teile eines Plans um dy nach oben schieben (Plan-Nullpunkt = Boden in der Mitte). */
function verschiebeY(steps, dy) {
  const y = (p) => {
    if (p.form === "rohr") return { ...p, punkte: p.punkte.map(([a, b, c]) => [a, r3(b + dy), c]) };
    if (p.form === "profil") return { ...p, punkte2d: p.punkte2d.map(([a, b]) => [a, r3(b + dy)]) };
    return { ...p, pos: [p.pos[0], r3(p.pos[1] + dy), p.pos[2]] };
  };
  return steps.map((s) => ({ ...s, teile: s.teile.map(y) }));
}

async function analysePunktBruecke(job, wunsch, A, B) {
  const l0 = strecke(A, B);
  schritt(job, `Punkt A und B: ${de(l0.L)} m auseinander`);
  if (l0.L < 12) throw Object.assign(new Error(`Die beiden Punkte liegen nur ${de(l0.L)} Meter auseinander. Tipp zwei Stellen an, zwischen denen ein Tal, ein Fluss oder eine Schlucht liegt.`), { nett: true });
  // v17.4.0: Punkte auf zwei Küsten (Meer dazwischen) → Meeresbrücke mit Pfeilern im Meer
  const meer = async () => {
    try { return await planeMeerBruecke({ ...wunsch, punkte: [A, B] }, { finden: ortFinden, ortsname, schritt: (t) => schritt(job, t) }); }
    catch (err) { if (err.nett && /Tunnel/.test(err.message)) throw err; return null; } // zu tief/zu weit: ehrlich sagen, sonst normal weiter
  };
  if (l0.L > 12000) { const e = await meer(); if (e) return e; }
  if (l0.L > 12000) throw Object.assign(new Error(`Zwischen den Punkten liegen ${de(l0.L / 1000, 1)} Kilometer. Tipp die beiden Kanten näher an der Stelle an, die überbrückt werden soll.`), { nett: true });
  schritt(job, "Vermesse das Gelände zwischen den Punkten");
  const p = await profilZwischen(A, B, 20, 21, 241);
  const tal = talZwischen(p);
  if (tal.tiefe < 10 && l0.L > 3000) { const e = await meer(); if (e) return e; }
  if (tal.laenge > 2100 && wunsch.oderSeilbahn) { schritt(job, "Zu weit für eine Brücke – ich baue die Seilbahn"); return analyseSeilbahn(job, { ...wunsch, art: "seilbahn", typ: null }, A, B); }
  if (tal.laenge > 2100) throw Object.assign(new Error(`Von Kante zu Kante sind es ${de(tal.laenge / 1000, 1)} Kilometer. So weit trägt keine Brücke der Welt, die längste Hängebrücke schafft 2.023 Meter. Sag: „Friday, spann eine Seilbahn drüber“, die schafft das.`), { nett: true });
  const M = p.pr.von(...add(mul(sub(p.pb, p.pa), 0.5 + tal.verschub / Math.max(1, p.L)), p.pa));
  const ort = { lat: M.lat, lon: M.lon };
  // Kaum Tal dazwischen (flacher Fluss, See): die bekannte Wasser-Analyse an der Mitte
  if (tal.tiefe < 10) {
    schritt(job, "Kein tiefes Tal – ich schaue nach Wasser zwischen den Punkten");
    return analyseBruecke(job, { ...wunsch, hier: true }, { lat: (A.lat + B.lat) / 2, lon: (A.lon + B.lon) / 2 });
  }
  const anker = (e) => {
    const pr = projektion(ort.lat, ort.lon), r = [Math.sin(tal.richtung * RAD), Math.cos(tal.richtung * RAD)];
    return [-tal.dl, tal.dr].map((x) => ({ x: runde(x), y: runde(tal.deckZ - tal.z0 - (e || 0)), ...pr.von(r[0] * x, r[1] * x) }));
  };
  if (tal.laenge <= 1200 && tal.tiefe <= 260) {
    schritt(job, `Tal zwischen A und B: ${de(tal.tiefe)} m tief, ${de(tal.laenge)} m breit`);
    const e = await analyseTal(job, wunsch, ort, tal, null);
    e.karte.anker = anker(0);
    e.karte.punkte = [A, B];
    e.punkteText = `Gebaut von Punkt A nach Punkt B${Math.abs(tal.hangA - tal.hangB) > 3 ? `. Die Fahrbahn liegt auf Höhe der niedrigeren Kante, auf der höheren Seite endet sie am Hang` : ""}.`;
    return e;
  }
  return analyseHaengeTal(job, wunsch, ort, tal, { A, B, anker: anker(0) });
}

/** Schlucht, die zu tief oder zu breit für Pfeiler ist (Grand Canyon): Hängebrücke von Kante zu Kante. */
async function analyseHaengeTal(job, wunsch, ort, tal, { A, B, anker }) {
  const fuss = wunsch.nutzung === "fuss";
  const L = tal.laenge, Bq = fuss ? 7 : wunsch.nutzung === "bahn" ? 16 : 24, D = 6;
  schritt(job, `Schlucht: ${de(tal.tiefe)} m tief, ${de(L)} m von Kante zu Kante – das geht nur als Hängebrücke`);
  const roh = BRUECKEN.haengebruecke({ spannweite: L, breite: Bq, deck: D });
  let steps = roh.schritte.filter((s) => !/Fluss und Ufer/.test(s.status));
  steps = verschiebeY(steps, tal.deckZ - D - tal.z0);
  const top = Math.max(40, L * 0.22), f = top - 3; // Turmhöhe über Fahrbahn, Seildurchhang
  // Überschlag: Eigengewicht + Verkehr je Meter, Seilkraft H = q·L²/(8f), Seilstahl 1.770 N/mm², Sicherheit 2,2
  const gT = fuss ? 3.2 : 13 + Bq * 0.25, qT = fuss ? 5 * Bq / 9.81 : 9 * 3 * 2 / 9.81 + 2.5 * (Bq - 6) / 9.81 + 1.2;
  const q = (gT + qT) * 9.81; // kN/m
  const H = (q * L * L) / (8 * f), T = H * Math.sqrt(1 + (4 * f / L) ** 2); // kN, beide Seile zusammen
  const flaeche = (T * 1000 * 2.2) / 1770e6 / 2; // m² je Seil
  const dSeil = Math.sqrt((4 * flaeche) / Math.PI) / 0.78; // Füllgrad Paralleldrahtbündel ~ 78 %
  const seilT = flaeche * 2 * 7850 * (L + 2 * L * 0.38) / 1000;
  const stahl = Math.round(seilT + L * (fuss ? 1.6 : 9) + 2 * (top + D) * (fuss ? 6 : 40));
  const kosten = Math.round((L * Bq * 9500 + 2 * 25e6) / 1e5) / 10, bauzeit = Math.round(Math.min(84, 30 + L / 40));
  const ueberGrund = Math.round(tal.deckZ - tal.zmin);
  const werte = { typ: "haengebruecke", typName: "Hängebrücke", nutzung: wunsch.nutzung, spannweite: L, breite: Bq, deck: runde(tal.deckZ - tal.z0), bauhoehe: 3.3, turm: Math.round(top), tiefe: tal.tiefe, stahl, kosten, bauzeit, durchfahrt: ueberGrund };
  const plan = ergebnis("Hängebrücke", "Hängebrücke", steps, { Spannweite: L, Breite: Bq, "Turmhöhe über Fahrbahn": top }, "Zwei Tragseile über zwei Türme tragen die Fahrbahn über die Schlucht.");
  plan.titel = "Hängebrücke über die Schlucht"; plan.einleitung = "Ich spanne die Hängebrücke von Kante zu Kante.";
  plan.kennzahlen = [
    ["Schlucht", `${de(tal.tiefe)} m tief, ${de(L)} m breit`], ["Brückenart", "Hängebrücke (keine Pfeiler in der Schlucht)"],
    ["Nutzung", fuss ? "Fuß- und Radweg" : wunsch.nutzung === "bahn" ? "2 Gleise" : "4 Fahrspuren mit Gehwegen"],
    ["Spannweite", `${de(L)} m`], ["Türme", `${de(top)} m über der Fahrbahn`], ["Unter der Brücke", `${de(ueberGrund)} m bis zum Grund`],
    ["Tragseile", `2 × Ø ${de(dSeil * 100)} cm`], ["Seilkraft", `${de(T / 1000, 1)} MN zusammen`],
    ["Stahl", `ca. ${de(stahl)} t`], ["Baukosten", `ca. ${de(kosten, 1)} Mio. €`], ["Bauzeit", `ca. ${de(bauzeit)} Monate`],
  ].map(([label, wert]) => ({ label, wert }));
  plan.statik = [{ titel: "Tragseil (Überschlag)", zeilen: [
    { label: "Last je Meter", wert: `${de(gT, 1)} t Eigengewicht + ${de(qT, 1)} t Verkehr` },
    { label: "Durchhang", wert: `${de(f)} m (1/${de(L / f)} der Spannweite)` },
    { label: "Horizontalzug", wert: `H = q·L²/(8·f) = ${de(H / 1000, 1)} MN` },
    { label: "Größte Seilkraft", wert: `${de(T / 1000, 1)} MN am Turm` },
    { label: "Seilquerschnitt", wert: `${de(flaeche * 1e4)} cm² je Seil, Stahl 1.770 N/mm², Sicherheit 2,2` },
    { label: "Ankerblöcke", wert: "je Seite ein Felsanker, zieht mit der Seilkraft schräg nach unten" },
  ] }, { titel: "Hinweis", zeilen: [{ label: "Genauigkeit", wert: "Vorbemessung von Friday – eine echte Brücke dieser Größe rechnet ein Ingenieurbüro mit Windkanal" }] }];
  plan.fazit = "Fertig, Chef. Die Hängebrücke spannt über die Schlucht.";
  const ortName = await ortsname(ort.lat, ort.lon).catch(() => "");
  const ansage = {
    start: `Ich lege ein Raster über die Schlucht und vermesse sie zwischen deinen Punkten. Sie ist ${de(tal.tiefe)} Meter tief und ${de(L)} Meter breit. Pfeiler gehen da nicht, darum spanne ich eine Hängebrücke von Kante zu Kante.`,
    ende: `Fertig. Die Hängebrücke ist ${de(L)} Meter lang, die Türme ragen ${de(top)} Meter über die Fahrbahn. Unter dir geht es ${de(ueberGrund)} Meter runter. Zwei Tragseile mit je ${de(dSeil * 100)} Zentimetern Durchmesser halten zusammen ${de(T / 1000, 1)} Meganewton.`,
  };
  const pr = projektion(ort.lat, ort.lon), r = [Math.sin(tal.richtung * RAD), Math.cos(tal.richtung * RAD)];
  return {
    art: "bruecke", titel: plan.titel, ort: { name: ortName, lat: ort.lat, lon: ort.lon },
    karte: { lat: ort.lat, lon: ort.lon, achse: tal.achse, wasserHoehe: tal.z0, ufer: [pr.von(-r[0] * tal.dl, -r[1] * tal.dl), pr.von(r[0] * tal.dr, r[1] * tal.dr)], abriss: [], radius: Math.max(400, L * 1.2), anker, punkte: [A, B] },
    lage: { tal: { tiefe: tal.tiefe, laenge: L } }, werte, kennzahlen: plan.kennzahlen, statik: plan.statik, plan, skizze: null, sprechen: ansage.start, ansage,
    quellen: ["Copernicus-Höhenmodell (Open-Meteo), Profil zwischen deinen Punkten"],
  };
}

// ---------- Seilbahn ----------
const SEILBAHN = {
  umlauf: { name: "Kabinenbahn (Einseil-Umlaufbahn)", kurz: "10er-Kabinen", v: 6, kabine: 10, leistung: 2400, spur: 3.2, sag: 0.035, abstand: 140, euroKm: 4.5e6, station: 9e6 },
  dreiseil: { name: "3S-Bahn (Dreiseil-Umlaufbahn)", kurz: "32er-Kabinen", v: 7.5, kabine: 32, leistung: 3000, spur: 4.5, sag: 0.02, abstand: 450, euroKm: 14e6, station: 18e6 },
  pendel: { name: "Pendelbahn", kurz: "2 Großkabinen", v: 10, kabine: 120, leistung: 0, spur: 6, sag: 0.03, abstand: 0, euroKm: 9e6, station: 16e6 },
  sessel: { name: "Sesselbahn (6er-Sessel)", kurz: "6er-Sessel", v: 5, kabine: 6, leistung: 3000, spur: 3, sag: 0.04, abstand: 40, euroKm: 3e6, station: 5e6 },
};
const SEIL_HOCH = 9; // Seil an der Station über dem Boden (m)
const FREI = 14; // Mindestabstand Seil ↔ Gelände (Kabine hängt ~5 m darunter)

/** Seil zwischen zwei Stützpunkten mit Durchhang (Parabel). */
function seilY(a, b, x, sag) { const t = (x - a.x) / ((b.x - a.x) || 1); return a.y + t * (b.y - a.y) - 4 * sag * (b.x - a.x) * t * (1 - t); }

/** Stützen setzen: wo das Seil dem Gelände zu nah kommt, kommt eine Stütze hin (höchstens 24). */
export function stuetzenSetzen(profil, { sag = 0.035, frei = FREI, hoch = SEIL_HOCH, maxStuetzen = 24 } = {}) {
  const n = profil.length;
  const pkt = [{ x: profil[0].x, y: profil[0].z + hoch, station: true }, { x: profil[n - 1].x, y: profil[n - 1].z + hoch, station: true }];
  for (let runde = 0; runde < maxStuetzen; runde++) {
    let schlimm = null;
    for (let i = 0; i < pkt.length - 1; i++) {
      const a = pkt[i], b = pkt[i + 1];
      for (const q of profil) {
        if (q.x <= a.x + 15 || q.x >= b.x - 15) continue;
        const luft = seilY(a, b, q.x, sag) - q.z;
        if (luft < frei && (!schlimm || luft < schlimm.luft)) schlimm = { luft, x: q.x, z: q.z, i };
      }
    }
    if (!schlimm) break;
    // Stütze so hoch, dass das Seil auch über ein langes Feld frei bleibt (übliche Stützen 20–50 m)
    const H = Math.min(60, Math.max(18, frei + 24));
    pkt.splice(schlimm.i + 1, 0, { x: schlimm.x, y: schlimm.z + H, z: schlimm.z, H });
  }
  return pkt;
}

export function seilbahnArt(wunschTyp, felder, L) {
  if (wunschTyp && SEILBAHN[wunschTyp]) return wunschTyp;
  const groesstes = Math.max(...felder);
  if (groesstes > 1500 || L > 7000) return "dreiseil";
  return "umlauf";
}

async function analyseSeilbahn(job, wunsch, A, B, ortName0 = "") {
  const l0 = strecke(A, B);
  schritt(job, `Tal- und Bergstation: ${de(l0.L)} m auseinander`);
  if (l0.L < 80) throw Object.assign(new Error(`Die Punkte liegen nur ${de(l0.L)} Meter auseinander. Für eine Seilbahn tipp eine Stelle unten und eine weiter oben an.`), { nett: true });
  if (l0.L > 9000) throw Object.assign(new Error(`Zwischen den Punkten liegen ${de(l0.L / 1000, 1)} Kilometer. Die längsten Seilbahnen in einem Stück schaffen etwa 7 Kilometer. Setz die Punkte näher zusammen.`), { nett: true });
  schritt(job, "Vermesse das Gelände entlang der Seillinie");
  const p = await profilZwischen(A, B, 20, 30, 301);
  // Talstation ist immer der niedrigere Punkt (x läuft von Tal nach Berg)
  let prof = p.profil, richtung = p.richtung, tal = A, berg = B;
  if (prof[0].z > prof[prof.length - 1].z) { prof = prof.map((q) => ({ x: -q.x, z: q.z })).reverse(); richtung = (richtung + 180) % 360; tal = B; berg = A; }
  const zM = hoeheBei(prof, 0), ort = { lat: p.mitte.lat, lon: p.mitte.lon };
  let art = wunsch.typ && SEILBAHN[wunsch.typ] ? wunsch.typ : "umlauf";
  let pkt = stuetzenSetzen(prof, { sag: SEILBAHN[art].sag });
  const felderVon = (q) => q.slice(1).map((s, i) => s.x - q[i].x);
  let neu = seilbahnArt(wunsch.typ, felderVon(pkt), p.L);
  if (neu === "pendel" && pkt.length > 5) neu = "dreiseil"; // Pendelbahnen haben nur wenige Stützen
  if (neu !== art) { art = neu; pkt = stuetzenSetzen(prof, { sag: SEILBAHN[art].sag }); }
  const S = SEILBAHN[art], felder = felderVon(pkt), stuetzen = pkt.filter((q) => !q.station);
  schritt(job, `${S.name}: ${stuetzen.length} Stützen, größtes Feld ${de(Math.max(...felder))} m`);
  const dz = prof[prof.length - 1].z - prof[0].z, schraeg = Math.hypot(p.L, dz);
  const fahrzeit = schraeg / S.v + 40; // + Ein-/Ausfahrt
  const kabinen = art === "pendel" ? 2 : Math.max(2, Math.round((2 * schraeg) / Math.max(60, S.abstand)));
  const leistung = art === "pendel" ? Math.round((S.kabine * 3600) / (fahrzeit + 120)) : S.leistung;
  // höchster Abstand Seil ↔ Boden
  let hoechst = 0;
  for (let i = 0; i < pkt.length - 1; i++) for (const q of prof) if (q.x > pkt[i].x && q.x < pkt[i + 1].x) hoechst = Math.max(hoechst, seilY(pkt[i], pkt[i + 1], q.x, S.sag) - q.z);
  // Seil (Überschlag): Seilgewicht + Kabinen, Zugkraft H = q·l²/(8f) im größten Feld, Bruchsicherheit 4,5 (EN 12927)
  const lmax = Math.max(...felder), f = S.sag * lmax;
  const dSeil = art === "dreiseil" ? 0.058 : art === "pendel" ? 0.07 : art === "sessel" ? 0.05 : 0.054;
  const seilKg = Math.PI * (dSeil / 2) ** 2 * 7850 * 0.8; // kg/m (Füllgrad 80 %)
  const kabKg = art === "pendel" ? 0 : (S.kabine * 80 + S.kabine * 60) / Math.max(40, S.abstand);
  const q = (seilKg + kabKg) * 9.81 / 1000; // kN/m
  const Hz = (q * lmax * lmax) / (8 * Math.max(1, f)) + (art === "pendel" ? (S.kabine * 80 + 14000) * 9.81 / 1000 * lmax / (4 * Math.max(1, f)) : 0);
  const bruch = (dSeil * 1000) ** 2 * 0.53; // kN, grob für Litzenseile (≈ 0,53·d² mit d in mm)
  const sicherheit = bruch / Math.max(1, Hz);
  const antrieb = Math.round(((leistung / 3600) * 80 * 9.81 * Math.max(0, dz)) / 0.82 / 1000 * 1.25 + schraeg * 0.06);
  const kosten = Math.round((S.station * 2 + S.euroKm * schraeg / 1000 + stuetzen.length * 0.6e6) / 1e5) / 10;
  const bauzeit = Math.round(Math.min(48, 12 + schraeg / 500 + stuetzen.length * 0.6));
  const hoechsteStuetze = stuetzen.reduce((a, s) => Math.max(a, s.H), 0);

  // ---------- Bauteile (x = Seilachse von Tal nach Berg, y = oben relativ zur Mitte, z = quer) ----------
  const y0 = (z) => z - zM, spur = S.spur;
  const steps = [];
  const station = (x, z, seite, name, berg) => {
    const yb = y0(z), sx = berg ? 1 : -1, lang = art === "pendel" ? 34 : 30, breit = art === "pendel" ? 22 : 16;
    const xm = x - sx * (lang / 2 - 6);
    return [
      box(`${name} Fundament ${seite}`, [xm, yb - 1.2, 0], [lang + 2, 3, breit + 2], "grau", "beton"),
      box(`${name} Halle ${seite}`, [xm, yb + 5, 0], [lang, 10, breit], "grau", "beton_hell"),
      box(`${name} Glasfront ${seite}`, [xm - sx * (lang / 2 - 0.2), yb + 5, 0], [0.4, 8, breit - 2], "glas", null),
      box(`${name} Dach ${seite}`, [xm, yb + 10.6, 0], [lang + 3, 1.2, breit + 3], "orange", "stahl_rot"),
      box(`${name} Bahnsteig ${seite}`, [xm, yb + SEIL_HOCH - 4.4, 0], [lang - 4, 0.4, breit - 3], "grau", "beton"),
      zyl(`${name} Seilscheibe ${seite}`, [x + sx * 3, yb + SEIL_HOCH, 0], spur + 0.8, 0.6, "y", "grau", "stahl_grau"),
      box(`${name} Schriftzug ${seite}`, [xm, yb + 12.2, 0], [lang * 0.5, 1.8, 0.4], "orange", "licht"),
    ];
  };
  steps.push({ status: "Stationen", sagen: `Zuerst die Talstation auf ${de(prof[0].z)} Metern und die Bergstation auf ${de(prof[prof.length - 1].z)} Metern, ${de(dz)} Meter höher.`, teile: [
    ...station(prof[0].x, prof[0].z, "West", "Talstation", false), ...station(prof[prof.length - 1].x, prof[prof.length - 1].z, "Ost", "Bergstation", true)] });
  const st = [];
  stuetzen.forEach((s, i) => {
    const yb = y0(s.z), nm = `Stütze ${i + 1}`;
    st.push(box(`${nm} Fundament`, [s.x, yb - 0.5, 0], [7, 2, 7], "grau", "beton"));
    st.push(zyl(nm, [s.x, yb + s.H / 2, 0], Math.max(0.9, s.H / 34), s.H, "y", "grau", "stahl_grau", { radius2: 0.75 }));
    st.push(box(`${nm} Joch`, [s.x, yb + s.H + 0.4, 0], [1.6, 1.2, 2 * spur + 3], "grau", "stahl_grau"));
    for (const sz of [-1, 1]) st.push(box(`${nm} Rollenbatterie`, [s.x, yb + s.H + 1.4, sz * spur], [8, 0.8, 0.8], "gelb", null));
    st.push(box(`${nm} Wartungsbühne`, [s.x, yb + s.H - 1.2, 0], [3, 0.2, 2 * spur + 4], "grau", "stahl_grau"));
  });
  if (st.length) steps.push({ status: "Stützen", sagen: `${stuetzen.length} ${stuetzen.length === 1 ? "Stütze steht" : "Stützen stehen"} genau da, wo das Gelände dem Seil zu nah kommt. Die höchste ist ${de(hoechsteStuetze)} Meter hoch.`, teile: st });
  // Seile: Linie je Fahrbahn (bergauf / bergab), bei 3S zusätzlich zwei Tragseile
  const seilPunkte = (z, dy = 0) => {
    const out = [[prof[0].x + 3, y0(pkt[0].y - SEIL_HOCH) + SEIL_HOCH + dy, z]];
    for (let i = 0; i < pkt.length - 1; i++) {
      const a = pkt[i], b = pkt[i + 1], n = Math.max(2, Math.min(24, Math.ceil((b.x - a.x) / 60)));
      for (let k = 1; k <= n; k++) { const x = a.x + ((b.x - a.x) * k) / n; out.push([r3(x), r3(y0(seilY(a, b, x, S.sag)) + dy + (a.station && k === 0 ? 0 : 0)), z]); }
    }
    return out;
  };
  const seile = [];
  for (const sz of [-1, 1]) {
    seile.push(rohr(art === "dreiseil" ? "Zugseil" : art === "pendel" ? "Tragseil" : "Förderseil", seilPunkte(sz * spur), dSeil * 2.2, "chrom", "seil"));
    if (art === "dreiseil" || art === "pendel") seile.push(rohr(art === "pendel" ? "Zugseil" : "Tragseil", seilPunkte(sz * spur, art === "dreiseil" ? 0.9 : -1.2), dSeil * 2.2, "chrom", "seil"));
  }
  steps.push({ status: "Seile", sagen: `Jetzt die Seile: ${art === "dreiseil" ? "je Fahrbahn zwei Tragseile und ein Zugseil" : art === "pendel" ? "Tragseile und Zugseil" : "ein umlaufendes Förderseil"}, ${de(dSeil * 1000)} Millimeter dick. Das größte Spannfeld ist ${de(lmax)} Meter lang.`, teile: seile });
  // Kabinen
  const kab = [];
  const seilBei = (x) => { for (let i = 0; i < pkt.length - 1; i++) if (x >= pkt[i].x && x <= pkt[i + 1].x) return y0(seilY(pkt[i], pkt[i + 1], x, S.sag)); return y0(pkt[0].y); };
  const x0 = prof[0].x + 20, x1 = prof[prof.length - 1].x - 20;
  const proSeite = art === "pendel" ? 1 : Math.min(14, Math.max(1, Math.round(kabinen / 2)));
  const gr = art === "pendel" ? [9, 3.2, 4.4] : art === "dreiseil" ? [4.4, 2.6, 3] : art === "sessel" ? [1.2, 0.9, 3] : [2.4, 2.3, 2.1];
  for (const sz of [-1, 1]) for (let k = 0; k < proSeite; k++) {
    const f = proSeite === 1 ? (sz < 0 ? 0.32 : 0.68) : (k + (sz < 0 ? 0.25 : 0.75)) / proSeite;
    const x = x0 + f * (x1 - x0), ys = seilBei(x), z = sz * spur, hg = art === "pendel" ? 3.5 : 2.2;
    kab.push(rohr("Gehänge", [[x, ys, z], [x, ys - hg, z]], 0.12, "grau", "stahl_grau"));
    kab.push(box("Kabine", [x, ys - hg - gr[1] / 2, z], gr, "orange", "autolack"));
    kab.push(box("Kabinenfenster", [x, ys - hg - gr[1] * 0.4, z], [gr[0] + 0.04, gr[1] * 0.4, gr[2] + 0.04], "glas", null));
  }
  steps.push({ status: "Kabinen", sagen: art === "pendel" ? `Zum Schluss die beiden Großkabinen für je ${S.kabine} Personen.` : `Zum Schluss die ${S.kurz}. Sie fahren mit ${de(S.v, 1)} Metern pro Sekunde.`, teile: kab });

  const ortName = ortName0 || await ortsname(ort.lat, ort.lon).catch(() => "");
  const name = art === "pendel" ? "Pendelbahn" : art === "sessel" ? "Sesselbahn" : "Seilbahn";
  const plan = ergebnis(name, S.name, steps, { Länge: schraeg, Höhenunterschied: dz }, `${S.name} von der Tal- zur Bergstation.`);
  plan.titel = `${name}${ortName ? ` bei ${ortName}` : ""}`; plan.einleitung = `Ich baue die ${name} zwischen deinen Punkten.`;
  plan.kennzahlen = [
    ["Bahn", S.name], ["Länge", `${de(schraeg)} m am Seil (${de(p.L)} m Luftlinie)`], ["Höhenunterschied", `${de(dz)} m`],
    ["Stützen", stuetzen.length ? `${stuetzen.length}, die höchste ${de(hoechsteStuetze)} m` : "keine – freies Spannfeld"],
    ["Größtes Spannfeld", `${de(lmax)} m`], ["Höchster Punkt über Grund", `${de(hoechst)} m`],
    ["Fahrzeit", `${de(Math.floor(fahrzeit / 60))}:${String(Math.round(fahrzeit % 60)).padStart(2, "0")} Minuten`], ["Förderleistung", `${de(leistung)} Personen pro Stunde`],
    ["Kabinen", art === "pendel" ? `2 × ${S.kabine} Personen` : `${kabinen} ${S.kurz}`], ["Antrieb", `ca. ${de(antrieb)} kW`],
    ["Baukosten", `ca. ${de(kosten, 1)} Mio. €`], ["Bauzeit", `ca. ${de(bauzeit)} Monate`],
  ].map(([label, wert]) => ({ label, wert }));
  plan.statik = [
    { titel: "Seil (Überschlag nach EN 12927)", zeilen: [
      { label: "Seil", wert: `Ø ${de(dSeil * 1000)} mm, ${de(seilKg, 1)} kg pro Meter` },
      { label: "Durchhang größtes Feld", wert: `${de(f)} m auf ${de(lmax)} m` },
      { label: "Seilzug", wert: `ca. ${de(Hz)} kN` },
      { label: "Bruchkraft", wert: `ca. ${de(bruch)} kN` },
      { label: "Sicherheit", wert: `${de(sicherheit, 1)}-fach (nötig: 4,5)${sicherheit < 4.5 ? " – Seil muss dicker werden" : " – hält"}` },
    ] },
    ...(stuetzen.length ? [{ titel: "Stützen einzeln", zeilen: stuetzen.map((s, i) => ({ label: `Stütze ${i + 1}`, wert: `${de(s.H)} m hoch, bei ${de(s.x - prof[0].x)} m, Boden ${de(s.z)} m NN` })) }] : []),
    { titel: "Hinweis", zeilen: [{ label: "Genauigkeit", wert: "Vorplanung von Friday aus dem Höhenmodell – eine echte Seilbahn plant ein Seilbahn-Ingenieur mit Vermessung vor Ort" }] },
  ];
  plan.fazit = `Fertig, Chef. Die ${name} steht.`;
  const ansage = {
    start: `Ich lege ein Raster über die Strecke und vermesse das Gelände zwischen deinen Punkten. Unten die Talstation, oben die Bergstation, ${de(dz)} Meter höher. Ich baue eine ${S.name}.`,
    ende: `Fertig. Die ${name} ist ${de(schraeg)} Meter lang und überwindet ${de(dz)} Höhenmeter. ${stuetzen.length ? `Sie hat ${stuetzen.length} ${stuetzen.length === 1 ? "Stütze" : "Stützen"}, die höchste ist ${de(hoechsteStuetze)} Meter hoch.` : "Sie spannt ohne eine einzige Stütze."} An der höchsten Stelle schwebst du ${de(hoechst)} Meter über dem Boden. Eine Fahrt dauert ${de(Math.round(fahrzeit / 60))} Minuten.`,
  };
  const pr = projektion(ort.lat, ort.lon), r = [Math.sin(richtung * RAD), Math.cos(richtung * RAD)];
  const xl = prof[0].x, xr = prof[prof.length - 1].x;
  const anker = [[xl, prof[0].z], [xr, prof[prof.length - 1].z]].map(([x, z]) => ({ x: runde(x), y: runde(z - zM), ...pr.von(r[0] * x, r[1] * x) }));
  const werte = { typ: art, typName: S.name, spannweite: Math.round(p.L), laenge: Math.round(schraeg), hoehe: Math.round(dz), deck: Math.round(Math.max(SEIL_HOCH, hoechst / 2)), stuetzen: stuetzen.length, kosten, bauzeit };
  return {
    art: "seilbahn", titel: plan.titel, ort: { name: ortName, lat: ort.lat, lon: ort.lon },
    karte: { lat: ort.lat, lon: ort.lon, achse: richtung, wasserHoehe: zM, ufer: [tal, berg].map((q) => ({ lat: q.lat, lon: q.lon })), abriss: [], radius: Math.max(300, p.L * 0.75), anker, punkte: [A, B],
      seillinie: [-1, 1].map((sz) => seilPunkte(sz * spur)) },
    lage: {}, werte, kennzahlen: plan.kennzahlen, statik: plan.statik, plan, skizze: null, sprechen: ansage.start, ansage,
    quellen: ["Copernicus-Höhenmodell (Open-Meteo), Profil zwischen deinen Punkten"],
  };
}

/** Seilbahn ohne zwei Punkte: an einer Stelle mit Tal die beiden Hänge als Stationen nehmen. */
async function seilbahnAmOrt(job, wunsch, ort) {
  schritt(job, "Suche die Talhänge rundherum");
  const tal = await talSuchen(ort.lat, ort.lon).catch(() => null);
  if (!tal) throw Object.assign(new Error("Für die Seilbahn brauche ich zwei Punkte. Tipp in der 3D-Karte die Talstation und die Bergstation an, dann sag: „Friday, bau mir hier eine Seilbahn.“"), { nett: true });
  const pr = projektion(ort.lat, ort.lon), r = [Math.sin(tal.richtung * RAD), Math.cos(tal.richtung * RAD)];
  return analyseSeilbahn(job, wunsch, pr.von(-r[0] * tal.dl, -r[1] * tal.dl), pr.von(r[0] * tal.dr, r[1] * tal.dr));
}

function ansageBruecke(lage, b, statik) {
  const g = lage.gewaesser, n = g.name ? mitArtikel(g.name).replace(/^./, (c) => c.toUpperCase()) : "Das Gewässer";
  const la = (statik || []).find((x) => x.werte)?.werte;
  const start = [`Ich lege ein Raster über die Stelle und scanne das Gelände. ${n} ist hier ${de(g.breite)} Meter breit.`];
  if (lage.schiff.klasse) start.push(`Wasserstraße der Klasse ${lage.schiff.klasse}, hier fahren ${lage.schiff.schiff}.`);
  else if (g.typ === "lake") start.push(`Auf dem See fahren nur ${lage.schiff.schiff}.`);
  if (lage.nutzungGrund) start.push(lage.nutzungGrund);
  const v = b.vergleich;
  if (v && !v.wunsch) {
    const n2 = v.arten.filter((a) => a.machbar).length;
    // v10.7.1: kurz halten, damit der Bau schnell anfängt – das Warum kommt am Ende
    start.push(`Ich habe ${v.arten.length} Brückenarten verglichen. Am sichersten ist hier eine ${b.typName}, ${de(b.spannweite)} Meter lang.`);
  } else start.push(`Ich baue eine ${b.typName} mit ${de(b.spannweite)} Metern Spannweite.`);
  const breit = de(b.breite, 1).replace(/,0$/, "");
  const ende = [];
  if (v && !v.wunsch) ende.push(`Warum diese Brücke: ${v.warum.join(", ")}.`);
  ende.push(`Fertig. Die Brücke ist ${breit} Meter breit${b.fahrstreifen ? ` und hat ${b.fahrstreifen} Fahrspuren` : ", für Fußgänger und Radfahrer"}.`,
    `Die Fahrbahn liegt ${de(b.deck, 1)} Meter über dem Wasser, unten bleiben ${de(b.durchfahrt, 1)} Meter frei.`,
    `Sie braucht ${de(b.stahl)} Tonnen Stahl, wiegt insgesamt ${de(b.gesamt)} Tonnen und trägt ${de(b.verkehr)} Tonnen Verkehr gleichzeitig.`);
  if (b.typ === "rahmenbruecke") ende.push("Sie hat keine Lager und keine Fugen: Platte und Wände sind ein Stück Stahlbeton. Darum ist sie besonders robust und braucht kaum Wartung.");
  if (la) ende.push(`Jedes Lager drückt mit ${de(la.lastT)} Tonnen auf den Beton, das sind ${de(la.druck, 1)} Newton pro Quadratmillimeter. Der Beton ist damit zu ${la.druckProzent} Prozent ausgelastet.`,
    `Je Lager halten ${la.bolzen} Ankerbolzen M30 die Brücke fest. Sie drücken mit ${de(la.bolzenDruck, 1)} Newton pro Quadratmillimeter seitlich in den Beton und sind zu ${la.bolzenProzent} Prozent ausgelastet.`);
  return { start: start.join(" "), ende: ende.join(" ") };
}

function sprechBruecke(lage, b) {
  const g = lage.gewaesser, n = g.name ? mitArtikel(g.name).replace(/^./, (c) => c.toUpperCase()) : `${g.art === "Gewässer" ? "Das" : g.art === "Fahrrinne" ? "Die" : "Der"} ${g.art}`;
  const teile = [`Ich habe mir die Stelle angeschaut. ${n} ist hier ${de(g.breite)} Meter breit.`];
  if (lage.schiff.klasse) teile.push(`Das ist eine Wasserstraße der Klasse ${lage.schiff.klasse}, hier fahren ${lage.schiff.schiff}.`);
  else teile.push(g.typ === "lake" ? `Auf dem ${g.art === "Teich" ? "Teich" : "See"} fahren nur ${lage.schiff.schiff}.` : "Hier fahren keine Schiffe.");
  if (lage.nutzungGrund) teile.push(lage.nutzungGrund);
  if (lage.pegel?.wert != null) teile.push(`Der Pegel ${lage.pegel.name} steht gerade bei ${de(lage.pegel.wert)} Zentimetern.`);
  teile.push(`Ich baue eine ${b.typName} mit ${de(b.spannweite)} Metern Spannweite, ohne Pfeiler im Wasser.`);
  teile.push(`Unten bleiben ${de(b.durchfahrt, 2)} Meter frei für ${lage.schiff.klasse ? "die Schiffe" : "die Boote"}, auch bei Hochwasser.`);
  teile.push(`Sie wiegt etwa ${de(b.gesamt)} Tonnen und trägt ${de(b.verkehr)} Tonnen Verkehr gleichzeitig${b.lkw ? `, so viel wie ${de(b.lkw)} voll beladene Lastwagen` : ""}.`);
  if (Math.max(...b.rampen) > 5) teile.push(`Die Rampen sind ${de(b.rampen[0])} und ${de(b.rampen[1])} Meter lang.`);
  teile.push(`Kosten etwa ${de(b.kosten, 1)} Millionen Euro, Bauzeit rund ${de(b.bauzeit)} Monate.`);
  return teile.join(" ");
}

async function analyseHochhaus(job, wunsch, ort) {
  const { lat, lon } = ort;
  schritt(job, "Lese Gebäude, Parkplätze und Straßen aus OpenStreetMap");
  const r = await overpass(overpassAbfrage(lat, lon, "hochhaus"), { maxAlterMs: 7 * 24 * 3600e3 });
  const lage = grundstueckLage(r.daten, lat, lon, { abrissName: wunsch.abriss ? wunsch.abrissName : "" });
  if (wunsch.abriss && wunsch.abrissName && !lage.abriss.some((g) => (g.name || "").toLowerCase().includes(wunsch.abrissName))) {
    schritt(job, `„${wunsch.abrissName}“ finde ich hier nicht – ich nehme das Gebäude in der Mitte`);
  }
  for (const g of lage.abriss) schritt(job, `Abriss: ${g.name || g.art || "Gebäude"} (${de(g.flaeche)} m²)`);
  if (wunsch.art === "abriss") {
    if (!lage.abriss.length) throw Object.assign(new Error("Da steht kein Gebäude, das ich abreißen kann. Schieb das Gebäude in die Mitte der Karte."), { nett: true });
    lage.ortName = await ortsname(lage.mitte.lat, lage.mitte.lon);
    const bri = lage.abriss.reduce((s, g) => s + g.flaeche * (g.hoehe || 9), 0);
    const g0 = lage.abriss[0];
    return {
      art: "abriss", titel: `Abriss: ${g0.name || "Gebäude"}`, ort: { name: lage.ortName, ...lage.mitte },
      karte: { lat: lage.mitte.lat, lon: lage.mitte.lon, achse: lage.achse, abriss: lage.abriss.map((g) => ({ id: g.id, typ: g.typ, polygon: g.polygon, name: g.name })), radius: 260 },
      kennzahlen: [{ label: "Gebäude", wert: g0.name || g0.art || "Bestand" }, { label: "Grundfläche", wert: `${de(lage.abriss.reduce((s, g) => s + g.flaeche, 0))} m²` }, { label: "Umbauter Raum", wert: `${de(bri)} m³` }, { label: "Bauschutt", wert: `ca. ${de(bri * 0.32)} t` }, { label: "Lkw-Fahrten", wert: `ca. ${de(Math.ceil((bri * 0.32) / 25))} à 25 t` }],
      sprechen: `Weg damit. ${g0.name ? `${g0.name} ist` : "Das Gebäude ist"} verschwunden. Das wären etwa ${de(bri * 0.32)} Tonnen Bauschutt, rund ${de(Math.ceil((bri * 0.32) / 25))} Lastwagen voll. Sag mir, was ich hier hinbauen soll.`,
      quellen: ["OpenStreetMap (Overpass)"],
    };
  }
  lage.ortName = await ortsname(lage.mitte.lat, lage.mitte.lon);
  schritt(job, "Berechne das Hochhaus");
  const h = bemesseHochhaus({ etagen: wunsch.etagen, hoehe: wunsch.hoehe, nutzung: wunsch.nutzung, grund: lage.grund, abriss: lage.abriss, breitengrad: lage.mitte.lat, parkplatzFlaeche: lage.parkplatzFlaeche, hoechsterNachbar: lage.hoechsterNachbar });
  const plan = planHochhaus(lage, h);
  const g0 = lage.abriss[0];
  const sprechen = [
    g0 ? `${g0.name ? `${g0.name} ist` : "Das alte Gebäude ist"} weg, das wären ${de(h.schutt)} Tonnen Bauschutt.` : `Das Grundstück ist ${lage.grund.art === "parkplatz" ? "ein Parkplatz" : "frei"}, ${de(lage.grund.flaeche)} Quadratmeter.`,
    `Hier steht jetzt ein ${bauName(h)} mit ${h.etagen} Etagen, ${de(h.hoehe)} Meter hoch${h.hoechsterNachbar ? `, das höchste Gebäude ringsum hat ${de(h.hoechsterNachbar)} Meter` : ""}.`,
    h.wohnungen ? `Drin sind ${de(h.wohnungen)} Wohnungen für etwa ${de(h.bewohner)} Menschen.` : h.arbeitsplaetze ? `Drin ist Platz für ${de(h.arbeitsplaetze)} Arbeitsplätze.` : `Das Hotel hat ${de(h.zimmer)} Zimmer.`,
    `Es wiegt etwa ${de(h.gewicht)} Tonnen und steht auf ${de(h.pfaehle)} Bohrpfählen, ${h.pfahlLaenge} Meter tief.`,
    h.statikHH?.ansage || "",
    `Im Winter wirft es mittags ${de(h.schatten[0])} Meter Schatten.`,
    `Kosten etwa ${de(h.kosten)} Millionen Euro, Bauzeit rund ${de(h.bauzeit)} Monate.`,
  ].join(" ");
  return {
    art: "hochhaus", titel: plan.titel, ort: { name: lage.ortName, ...lage.mitte },
    karte: { lat: lage.mitte.lat, lon: lage.mitte.lon, achse: lage.achse, abriss: lage.abriss.map((g) => ({ id: g.id, typ: g.typ, polygon: g.polygon, name: g.name })), radius: Math.max(220, h.hoehe * 2.6) },
    lage: { grund: { art: lage.grund.art, name: lage.grund.name, flaeche: lage.grund.flaeche, seiten: lage.grund.seiten }, abriss: lage.abriss.map((g) => ({ name: g.name, art: g.art, flaeche: g.flaeche, hoehe: g.hoehe })), strassen: lage.strassen, hoechsterNachbar: lage.hoechsterNachbar },
    werte: { ...h, statikHH: undefined }, kennzahlen: plan.kennzahlen, statik: h.statikHH?.statik, plan, skizze: skizzeHochhaus(lage, h), sprechen,
    quellen: ["OpenStreetMap (Overpass)"],
  };
}

/** Startet einen Geo-Bau im Hintergrund. Das Dashboard holt den Stand über GET /api/geobau/:id. */
let pruefungAn = true;
/** Nur für Tests: Standort-Prüfung aus (alte Tests ohne Fetch-Attrappe für GBIF/SoilGrids). */
export function setzeStandortPruefung(an) { pruefungAn = Boolean(an); }
export function starte(wunsch, ort, text = "") {
  seq += 1;
  // v17.4.0: Länder verbinden (Tunnel/Meeresbrücke) kennt die Stelle erst nach der Suche → nicht vorher nach 0°/0° fliegen
  const unbekannt = !ort || (ort.lat === 0 && ort.lon === 0);
  const job = { id: seq, art: wunsch.art, status: "laeuft", schritt: "Schaue mir die Stelle an", schritte: [], start: Date.now(), ort: unbekannt ? null : { lat: ort.lat, lon: ort.lon, name: ort.name || "" } };
  jobs.set(seq, job);
  for (const id of jobs.keys()) if (id < seq - 8) jobs.delete(id);
  (async () => {
    let [A, B] = (wunsch.punkte || []).slice(-2);
    // v16.0.0 Standort-Prüfung: seltene Arten, Boden, Schutzgebiet – ist die Stelle schlecht, geht Friday 100–300 m weiter.
    let standort = null;
    const kurzerTunnel = wunsch.art === "tunnel" && B && Math.hypot((A.lat - B.lat) * 111, (A.lon - B.lon) * 111 * Math.cos((A.lat * Math.PI) / 180)) < 5;
    if (pruefungAn && !wunsch.ohnePruefung && (wunsch.art === "bruecke" || wunsch.art === "seilbahn" || kurzerTunnel || (wunsch.art === "hochhaus" && !wunsch.abriss))) {
      schritt(job, "Prüfe den Standort: seltene Arten, Boden, Schutzgebiete");
      standort = await pruefeStandort({ punkte: B ? [A, B] : [ort], art: wunsch.art }).catch(() => null);
      if (standort?.verschoben) {
        if (B) [A, B] = standort.verschoben.punkte;
        else ort = { ...ort, lat: standort.verschoben.punkte[0].lat, lon: standort.verschoben.punkte[0].lon };
      }
      if (standort) schritt(job, standort.kurz);
    }
    const ergebnisRoh = wunsch.art === "bruecke" && wunsch.meer ? await planeMeerBruecke({ ...wunsch, punkte: B ? [A, B] : wunsch.punkte }, { finden: ortFinden, ortsname, schritt: (t) => schritt(job, t) })
      : wunsch.art === "tunnel" ? await planeTunnel({ ...wunsch, punkte: B ? [A, B] : wunsch.punkte }, { finden: ortFinden, ortsname, schritt: (t) => schritt(job, t) })
      : wunsch.art === "seilbahn" ? await (B ? analyseSeilbahn(job, wunsch, A, B) : seilbahnAmOrt(job, wunsch, ort))
      : wunsch.art === "bruecke" && B ? await analysePunktBruecke(job, wunsch, A, B)
        : wunsch.art === "bruecke" ? await analyseBruecke(job, wunsch, ort) : await analyseHochhaus(job, wunsch, ort);
    if (standort) {
      ergebnisRoh.standort = { ok: standort.ok, verschoben: standort.verschoben, gruende: standort.gruende, quellen: standort.quellen };
      if (standort.ansage) {
        ergebnisRoh.sprechen = `${standort.ansage} ${ergebnisRoh.sprechen || ""}`.trim();
        if (ergebnisRoh.ansage) ergebnisRoh.ansage = { ...ergebnisRoh.ansage, start: `${standort.ansage} ${ergebnisRoh.ansage.start || ""}`.trim() };
      }
      if (Array.isArray(ergebnisRoh.kennzahlen)) ergebnisRoh.kennzahlen.unshift({ label: "Standort", wert: standort.verschoben ? `${standort.verschoben.meter} m nach ${standort.verschoben.richtung} verlegt` : standort.ok ? "geprüft, geeignet" : "schwierig" });
      if (Array.isArray(ergebnisRoh.quellen)) ergebnisRoh.quellen.push(...standort.quellen.filter((q) => !ergebnisRoh.quellen.includes(q)));
    }
    if (ergebnisRoh.plan && werkstattZeigen) {
      try { ergebnisRoh.werkstattId = werkstattZeigen(text || ergebnisRoh.titel, ergebnisRoh.plan); } catch (err) { console.error("Geo-Bau → Werkstatt:", err.message); }
    }
    Object.assign(job, { status: "fertig", ergebnis: ergebnisRoh, dauer_ms: Date.now() - job.start });
    schritt(job, "Fertig");
  })().catch((err) => {
    Object.assign(job, { status: "fehler", fehler: err.nett ? err.message : `Die Kartendaten kamen nicht an (${String(err.message || err).slice(0, 80)}). Versuch es gleich nochmal.` });
  });
  return job;
}

const MAPS_NICHT_GEFUNDEN = "Ich finde in deinem Browser keinen Google-Maps-Tab mit einem Marker. Setz den Marker mit einem Klick auf die Stelle, so dass links die Stelle aufgeht, und sag es nochmal. Fragt dein Mac, ob Friday Safari oder Chrome steuern darf, tipp auf Erlauben. Sonst: Systemeinstellungen, Datenschutz und Sicherheit, Automation.";
/** v13.3.0: „Achtung, der Marker liegt 1.050 km von dir weg, bei Vereinigtes Königreich.“ – leer, wenn nah oder unbekannt. */
export async function weitWeg(ort, heimFn) {
  const h = await (heimFn || heimOrt)();
  if (!h || !Number.isFinite(+h.lat) || !Number.isFinite(+ort?.lat)) return "";
  const rad = Math.PI / 180, dLat = (ort.lat - h.lat) * rad, dLon = (ort.lon - h.lon) * rad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(h.lat * rad) * Math.cos(ort.lat * rad) * Math.sin(dLon / 2) ** 2;
  const km = 6371 * 2 * Math.asin(Math.sqrt(a));
  if (km < 300) return "";
  let land = null, best = Infinity;
  const k = Math.cos(ort.lat * rad);
  for (const c of COUNTRIES) { const d = Math.hypot((c.lon - ort.lon) * k, c.lat - ort.lat); if (d < best) { best = d; land = c; } }
  const wo = land && best < 9 ? `, bei ${land.name}` : "";
  return `Achtung: Der Marker liegt rund ${Math.round(km / 10) * 10 >= 1000 ? (Math.round(km / 10) * 10).toLocaleString("de-DE") : Math.round(km / 10) * 10} Kilometer von dir weg${wo}. Ist das ein alter Marker, setz einfach einen neuen und sag es nochmal. `;
}

/** v13.4.0: Gibt es einen fertigen Bau auf der Karte (für „mach ein Zeitraffer-Video vom Bau“)? */
export function geobauFertig() { const lj = letzterJob(); return Boolean(lj?.status === "fertig" && lj.ergebnis?.art !== "abriss"); }
export const R_BAUVIDEO = R_VIDEO;

/** Punkte aus dem Dashboard prüfen: höchstens 4, jeweils lat/lon im gültigen Bereich. */
export function gueltigePunkte(liste) {
  if (!Array.isArray(liste)) return [];
  return liste.slice(-4).map((p) => ({ lat: Number(p?.lat), lon: Number(p?.lon), hoehe: Number.isFinite(Number(p?.hoehe)) ? Number(p.hoehe) : null }))
    .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon) && Math.abs(p.lat) <= 85 && Math.abs(p.lon) <= 180);
}

const OHNE_ORT = "Wo genau? Markier die Stelle in Google Maps, oder öffne die 3D-Karte und flieg hin. Du kannst auch den Ort sagen, zum Beispiel: „Friday, bau mir eine Brücke über den Retsee in Hönow.“";

/**
 * Schnellbefehl (ohne Claude). opts.karte = aktueller Kartenblick {lat, lon} aus dem Dashboard (3D-Welt offen).
 * @returns {Promise<{answer:string, actions:string[]} | null>}
 */
export async function quickCommand(text, opts = {}) {
  const t = normalize(text);
  if (!t) return null;
  if (opts.karte) merkeKarte(opts.karte);
  const karteFrisch = letzteKarte && Date.now() - letzteKarte.zeit < 30 * 60e3 ? letzteKarte : null;
  if (R_PLANER.test(t)) return { answer: "Hier ist die Bau-Karte. Flieg zu einer Stelle und sag zum Beispiel: Friday, bau mir hier eine Brücke. Oder: reiß das weg und bau hier ein Hochhaus mit 30 Etagen.", actions: ["welt3d", "geobau_planer"] };
  if (R_WEG.test(t) && letzterJob()?.status === "fertig") return { answer: "Weg ist es.", actions: ["geobau_weg"] };
  // „mach ein Video“ allein nur kurz nach einem Bau (sonst ist das Video-Studio gemeint); mit „Zeitraffer/Bau/Brücke“ immer
  const lj = letzterJob();
  if (R_VIDEO.test(t) && lj?.status === "fertig" && lj.ergebnis?.art !== "abriss" && (/zeitraffer|bau|br(?:ü|ue)cke|hochhaus/.test(t) || Date.now() - lj.start < 30 * 60e3)) return { answer: "Ich baue es im Zeitraffer noch einmal auf und nehme es als Video auf. Bitte die Karte dabei nicht bewegen.", actions: ["geobau_video"] };
  if (lj?.status === "fertig" && lj.ergebnis?.art === "bruecke") {
    if (R_BAUHERR.test(t)) return { answer: "Bauherrenmodus aktiv.", actions: ["geobau_bauherr"] };
    if (R_PLAENE.test(t) && lj.ergebnis.blaetter) return { answer: "Hier die Planmappe.", actions: ["geobau_plaene"] };
    if (lj.ergebnis.bogenTal && lj.amtOffen !== false && Date.now() - lj.start < 15 * 60e3 && (R_JA.test(t) || (R_AMT.test(t) && /mach|fertig|schick|ruf|bereit|speicher/.test(t)))) {
      const r = mappeSpeichern(lj);
      lj.amtOffen = false;
      return r.ok
        ? { answer: `Erledigt, Chef. Die Planmappe mit ${r.blaetter} Blättern und einem Anschreiben ans Straßenbauamt liegt im Archiv unter Baupläne. Anrufen und abschicken machst du, das Anschreiben ist fertig.`, actions: [] }
        : { answer: `Ich konnte die Planmappe nicht speichern: ${r.error}`, actions: [] };
    }
    if (lj.ergebnis.bogenTal) lj.amtOffen = false; // etwas anderes gesagt: die Frage nach dem Straßenbauamt ist vorbei
  }
  if (R_WERKSTATT.test(t) && letzterJob()?.ergebnis?.werkstattId) return { answer: "Hier Schritt für Schritt.", actions: ["geobau_werkstatt"] };
  // v17.4.0 Meeresbrücke: „verbinde Deutschland und Dänemark mit einer Brücke“ (vorher ging das an Claude und es kam nichts)
  const mb = erkenneMeerBruecke(text);
  if (mb) {
    const gross = (x) => String(x).replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase());
    const mj = starte(mb, { lat: 0, lon: 0, name: "" }, text);
    return { answer: `Ich verbinde ${gross(mb.von)} und ${gross(mb.nach)} mit einer Brücke. Ich suche die beste Stelle und vermesse den Meeresboden.`, actions: ["welt3d", `geobau:${mj.id}`] };
  }
  // v16.2.0 Tunnel: „verbinde Deutschland und Dänemark mit einem Tunnel“ oder zwei angetippte Punkte + „bau hier einen Tunnel“
  const tw = erkenneTunnel(text);
  if (tw) {
    const tp = gueltigePunkte(opts.karte?.punkte);
    if (tp.length >= 2 && !(tw.von && tw.nach)) tw.punkte = tp.slice(-2);
    else if (!(tw.von && tw.nach)) return { answer: "Wo soll der Tunnel hin? Tipp im Lagezentrum zwei Punkte an, Anfang und Ende, und sag: bau hier einen Tunnel. Oder sag zum Beispiel: verbinde Deutschland und Dänemark mit einem Tunnel.", actions: ["welt3d"] };
    const gross = (x) => String(x).replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase());
    const tj = starte(tw, tw.punkte ? { lat: tw.punkte[0].lat, lon: tw.punkte[0].lon, name: "" } : { lat: 0, lon: 0, name: "" }, text);
    return {
      answer: tw.punkte ? "Ich nehme deine Punkte A und B und vermesse Gelände und Meeresboden für den Tunnel." : `Ich plane einen Tunnel zwischen ${gross(tw.von)} und ${gross(tw.nach)}. Ich suche die beste Stelle und vermesse den Meeresboden.`,
      actions: ["welt3d", `geobau:${tj.id}`, ...(tw.punkte ? ["welt3d_punkte_aus"] : [])],
    };
  }
  const ausText = ortAusText(text);
  const macOrt = opts.macOrt || ortVomMac;
  const tipp = opts.karte ? null : "tipp" in opts ? opts.tipp : letzterTipp(); // v10.5.1: angetippte Stelle im Weltgeschehen
  let w = erkenne(text, { karteOffen: Boolean(opts.karte || karteFrisch || ausText || tipp) });
  let mac = null;
  // v14.1.0: In der 3D-Karte angetippte Punkte (A, B) gehen vor Kartenmitte und Google Maps
  const punkte = gueltigePunkte(opts.karte?.punkte);
  if (w && punkte.length) { /* keine Google-Maps-Suche nötig */ } else if (w && !ausText && !w.ortText && R_GOOGLE.test(t)) mac = await macOrt({ nurGenau: false }).catch(() => null);
  else if (w && !ausText && !w.ortText && R_DORT.test(t)) mac = await macOrt({ nurGenau: true }).catch(() => null);
  // „bau mir eine Brücke“ ohne Ortsangabe, aber in Google Maps ist eine Stelle markiert → die nehmen
  if (!w && !opts.karte) {
    const w2 = erkenne(text, { karteOffen: true });
    // v13.3.0: Spricht Kevin von Google Maps/Marker, bleibt der Auftrag hier – auch ohne gefundenen Pin (dann sagt Friday, warum),
    // statt still in der 3D-Werkstatt eine Brücke ohne Ort zu bauen.
    const google = R_GOOGLE.test(t);
    if (w2 && w2.art !== "abriss") { mac = await macOrt({ nurGenau: !google }).catch(() => null); if (mac || google) w = w2; }
  }
  if (!w) return null;
  let ort = null;
  const mitPunkten = !ausText && !w.ortText && punkte.length > 0 && w.art !== "abriss";
  if (mitPunkten && punkte.length >= 2 && (w.art === "bruecke" || w.art === "seilbahn")) {
    const [A, B] = punkte.slice(-2);
    w = { ...w, punkte: [A, B] };
    ort = { lat: (A.lat + B.lat) / 2, lon: (A.lon + B.lon) / 2, name: "" };
    mac = null;
  } else if (mitPunkten) { const P = punkte[punkte.length - 1]; ort = { lat: P.lat, lon: P.lon, name: "" }; mac = null; }
  if (ort) { /* schon gesetzt */ } else if (ausText) ort = { lat: ausText.lat, lon: ausText.lon, name: ausText.name || "" };
  else if (w.ortText || (w.flussName && !w.hier && !opts.karte)) {
    try { ort = await (opts.finden || ortFinden)(w.ortText || w.flussName); } catch (err) { return { answer: err.message || "Der Kartendienst ist gerade nicht erreichbar.", actions: [] }; }
    if (!ort) return { answer: `„${w.ortText || w.flussName}“ finde ich auf der Karte nicht.`, actions: [] };
  } else if (mac) ort = { lat: mac.lat, lon: mac.lon, name: mac.name || "" };
  else if (opts.karte) ort = { lat: +opts.karte.lat, lon: +opts.karte.lon, name: "" };
  else if (tipp) ort = { lat: tipp.lat, lon: tipp.lon, name: "" };
  else {
    if (!mac) mac = await macOrt({ nurGenau: false }).catch(() => null);
    if (mac) ort = { lat: mac.lat, lon: mac.lon, name: mac.name || "" };
    else if (karteFrisch) ort = { lat: karteFrisch.lat, lon: karteFrisch.lon, name: "" };
  }
  if (!ort) {
    // v11.9.1: Kevin spricht von Google Maps, aber Friday findet keinen Marker → sagen, woran es liegt
    const ub = (opts.unlesbar || unlesbarerBrowser)();
    if (R_GOOGLE.test(t) && ub) return { answer: `Google Maps ist bei dir in ${ub} offen, da kann ich nicht hineinschauen. Öffne die Karte in Safari oder Chrome, oder klick in Google Maps mit Rechtsklick auf den Punkt und dann auf die Koordinaten, dann sag es nochmal.`, actions: [] };
    if (R_GOOGLE.test(t)) return { answer: (opts.agentOnline ?? macOnline)() ? MAPS_NICHT_GEFUNDEN : "Ich komme gerade nicht an deinen Mac, darum sehe ich Google Maps nicht. Läuft der Mac-Agent? Bis dahin: sag mir den Ort, oder öffne die 3D-Karte.", actions: [] };
    return { answer: OHNE_ORT, actions: ["welt3d"] };
  }
  if (mitPunkten) {
    const job2 = starte(w, ort, text);
    const satz2 = w.punkte ? (w.art === "seilbahn" ? "Ich nehme deine Punkte A und B und vermesse das Gelände dazwischen für die Seilbahn." : "Ich nehme deine Punkte A und B und vermesse, was dazwischen liegt.") : "Ich nehme deinen Punkt und schaue mir die Stelle an.";
    return { answer: satz2, actions: ["welt3d", `geobau:${job2.id}`, "welt3d_punkte_aus"] };
  }
  const job = starte(w, ort, text);
  // v11.8.0: Stelle kam aus einem Google-Maps-Tab → Friday holt sich selbst wieder nach vorne
  if (mac && /\(/.test(String(mac.quelle || "")) && !/Zwischenablage/.test(mac.quelle)) (opts.nachVorne || fridayNachVorne)().catch(() => {});
  const woher = ausText ? "Ich nehme deine Koordinaten. " : !mac && !opts.karte && tipp && ort.lat === tipp.lat ? "Ich nehme die Stelle, die du im Weltgeschehen angetippt hast. " : mac ? (mac.genau === false
      ? `In ${String(mac.quelle || "Google Maps").replace(/ \(.*\)$/, "")} sehe ich keinen Pin, darum nehme ich die Mitte der Karte. Für die genaue Stelle: Rechtsklick auf den Punkt und auf die Koordinaten klicken. `
      : `Ich nehme die Stelle aus ${String(mac.quelle || "Google Maps").replace(/ \(.*\)$/, "")}${mac.name ? `: ${mac.name}` : ""}. `) : "";
  // v13.3.0: Marker weit weg von zu Hause (z. B. alter Google-Maps-Tab in Schottland) → laut sagen, wo das ist.
  const weit = mac ? await weitWeg(ort, opts.heim).catch(() => "") : "";
  const satz = w.art === "seilbahn" ? "Ich suche die Talhänge für die Seilbahn." : w.art === "bruecke" ? "Ich schaue mir die Stelle an: Wasser, Ufer und Schifffahrt." : w.art === "abriss" ? "Ich schaue, was da steht." : "Ich schaue mir das Grundstück an.";
  return { answer: woher + weit + satz, actions: ["welt3d", `geobau:${job.id}`] };
}
