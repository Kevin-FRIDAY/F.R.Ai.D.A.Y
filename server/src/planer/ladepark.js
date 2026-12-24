// F.R.Ai.D.A.Y Ladepark-Planer (Schnelllader für E-Autos) – nach dem Muster des Windpark-Planers.
// „Friday, bau mir in Berlin Ladestationen für E-Autos.“ / „plane einen Schnellladepark hier“
// Ablauf:
//   1. Bestand: alle Ladestationen im Umkreis (OpenStreetMap, live), davon Schnelllader ab 50 kW
//   2. Nachfrage: Verkehr an den Straßen (Straßenklasse → Fahrzeuge am Tag), E-Anteil heute und 2030
//   3. Standortsuche: alle öffentlichen Parkplätze prüfen (Größe, Lücke zum nächsten Schnelllader, Straße, Supermarkt,
//      Tankstelle, Weg zum Umspannwerk/Trafo) → bester Parkplatz
//   4. Simulation: Hunderte Varianten (Ladepunkte × Leistung × Netzanschluss × Pufferspeicher), je 28 Tage Minute für Minute
//      mit ankommenden Autos (Tagesgang, Akkugröße, Ladekurve) → Wartezeit, Auslastung, Gewinn
//   5. Technik + Belastungstest: Trafo am heißen Sommertag, Kabelquerschnitt je Säule (Strom, Spannungsfall)
//   6. Kosten, Amortisation, Strom im Jahr
import { RAD, de, norm, klemm, zufall, saat, lokal, flaecheM2, abstandM, linienAbstand, mitteVon, ringeVon, overpass, karte, annuitaet } from "./kern.js";

export function erkenne(text) {
  const t = norm(text);
  const lade = /\b(lade ?parks?|lade ?stationen?|lade ?s(ä|ae)ulen?|lade ?punkte?|lade ?hubs?|schnell ?lade\w*|hpc ?parks?|supercharger|e ?auto ?lade\w*|elektroauto ?lade\w*|lande ?s?t?ations?)\b/.test(t);
  if (!lade) return null;
  if (/\blande ?s?t?ations?\b/.test(t) && !/\b(e ?autos?|elektro|strom|laden)\b/.test(t)) return null;
  if (!/\b(bau|baue|bauen|plan|plane|planen|errichte|stell|stelle|leg|lege|mach|mache|wo|such|suche|find|finde|entwirf)\b/.test(t)) return null;
  if (/\b(wallbox|zu ?hause|garage|daheim)\b/.test(t)) return null;
  if (/\b(zeig|zeige|wo ist|wo sind|n(ä|ae)chste)\b/.test(t) && !/\b(bau|plan|errichte)/.test(t)) return null; // „wo ist die nächste Ladesäule“ ist eine Suche
  return { ok: true };
}

// Fahrzeuge am Tag je Straßenklasse (Mittelwerte der Bundesanstalt für Straßenwesen / städtische Zählungen)
const VERKEHR = { motorway: 60000, trunk: 32000, primary: 18000, secondary: 9000 };
const E_ANTEIL = { heute: 0.045, 2030: 0.16 }; // E-Autos im fließenden Verkehr (KBA-Bestand 2025 ≈ 3,5 %, Ziel 2030)
const STUNDEN = [0.5, 0.3, 0.2, 0.2, 0.3, 0.6, 1.2, 2.0, 2.6, 3.0, 3.4, 3.8, 4.2, 4.2, 4.4, 4.8, 5.4, 5.8, 5.4, 4.4, 3.4, 2.4, 1.6, 1.0];
const AUTOS = [[50, 0.10], [100, 0.25], [150, 0.30], [250, 0.25], [350, 0.10]]; // max. Ladeleistung der Autos, Anteil
export const TRAFOS = [630, 800, 1000, 1250, 1600, 2000, 2500, 3150]; // kVA
export const KABEL = [[95, 298], [120, 338], [150, 381], [185, 430], [240, 497], [300, 559]]; // mm² Cu, A in Erde (VDE 0276-603)
const PREIS_SAEULE = { 150: 55000, 300: 105000, 400: 135000 };

function bboxStr(lat, lon, m) { const a = m / 110574, b = m / (111320 * Math.cos(lat * RAD)); return [lat - a, lon - b, lat + a, lon + b].map((x) => x.toFixed(5)).join(","); }
export function ladeKW(tags = {}) {
  let m = 0;
  for (const [k, v] of Object.entries(tags)) if (/^socket:.*:output$/.test(k) || k === "charging_station:output") {
    const x = String(v).replace(",", ".").match(/([\d.]+)\s*(kw|w)?/i); if (x) m = Math.max(m, /^w$/i.test(x[2] || "") ? parseFloat(x[1]) / 1000 : parseFloat(x[1]));
  }
  if (!m && /ionity|tesla|supercharger|fastned|enbw hyper|aral pulse|allego hpc/i.test(`${tags.operator || ""} ${tags.brand || ""} ${tags.name || ""}`)) m = 150;
  if (!m && /ccs|chademo/i.test(Object.keys(tags).join(" "))) m = 50;
  return m;
}

async function osmLaden(lat, lon, halbM) {
  const bb = bboxStr(lat, lon, halbM), bw = bboxStr(lat, lon, halbM + 2000);
  const q = `(node["amenity"="charging_station"](${bw});way["amenity"="charging_station"](${bw}););out center tags;`
    + `way["amenity"="parking"]["parking"!~"underground|street_side|lane|on_kerb|layby"]["access"!~"private|no"](${bb});out geom 900;`
    + `(node["shop"~"^(supermarket|mall|doityourself|department_store)$"](${bb});way["shop"~"^(supermarket|mall|doityourself|department_store)$"](${bb});node["amenity"="fuel"](${bb});way["amenity"="fuel"](${bb});way["highway"~"^(services|rest_area)$"](${bb});node["highway"~"^(services|rest_area)$"](${bb}););out center tags;`
    + `(node["power"="substation"](${bw});way["power"="substation"](${bw});node["power"="transformer"](${bb}););out center tags;`
    + `way["highway"~"^(motorway|trunk|primary|secondary)$"](${bb});out geom;`;
  const r = await overpass(q, { maxAlterMs: 7 * 864e5, timeout: 40000 });
  return r.daten.elements || [];
}

// ---------------------------------------------------------------- Warteschlangen-Simulation
function tage(sessions, anzahl, seed) {
  const rnd = zufall(seed), summe = STUNDEN.reduce((s, x) => s + x, 0), liste = [];
  for (let d = 0; d < anzahl; d++) {
    const autos = [], n = Math.max(0, Math.round(sessions * (0.75 + 0.5 * rnd())));
    for (let k = 0; k < n; k++) {
      let u = rnd() * summe, h = 0; while (h < 23 && (u -= STUNDEN[h]) > 0) h++;
      let a = rnd(), kw = AUTOS[0][0]; for (const [p, w] of AUTOS) { if ((a -= w) <= 0) { kw = p; break; } }
      const kwh = klemm(32 + 12 * (rnd() + rnd() + rnd() - 1.5) * 1.4, 8, 75);
      autos.push({ t: h * 60 + Math.floor(rnd() * 60), kw, kwh });
    }
    liste.push(autos.sort((x, y) => x.t - y.t));
  }
  return liste;
}
/** Eine Variante: n Ladepunkte à P kW, Netzanschluss netzKW, Puffer kWh. Schritt 2 Minuten. */
export function simuliere(tageListe, { n, P, netzKW, puffer }) {
  const dt = 2 / 60; // h
  let wartenSumme = 0, gezaehlt = 0, aufgegeben = 0, energie = 0, spitze = 0, belegtMin = 0;
  const wartezeiten = [];
  for (const autos of tageListe) {
    const punkte = new Array(n).fill(null), schlange = [];
    let k = 0, soc = puffer;
    for (let m = 0; m < 1440 + 240; m += 2) {
      while (k < autos.length && autos[k].t <= m) schlange.push({ ...autos[k++], rest: 0 }), schlange[schlange.length - 1].rest = schlange[schlange.length - 1].kwh;
      // Wer zu lange wartet (> 15 min), fährt weiter
      for (let i = schlange.length - 1; i >= 0; i--) if (m - schlange[i].t > 15) { aufgegeben++; wartezeiten.push(15); schlange.splice(i, 1); }
      for (let i = 0; i < n && schlange.length; i++) if (!punkte[i]) { const a = schlange.shift(); const w = m - a.t; wartenSumme += w; gezaehlt++; wartezeiten.push(w); punkte[i] = a; }
      // Leistungsbedarf: min(Säule, Auto) × 0,72 (Ladekurve: oben flacht es ab)
      let bedarf = 0; const will = punkte.map((a) => (a ? Math.min(P, a.kw) * 0.72 : 0));
      for (const w of will) bedarf += w;
      const ausPuffer = Math.min(Math.max(0, bedarf - netzKW), soc / dt, puffer ? puffer * 2 : 0);
      const verfuegbar = netzKW + ausPuffer, f = bedarf > verfuegbar ? verfuegbar / bedarf : 1;
      soc -= ausPuffer * dt;
      const ausNetz = Math.min(bedarf, netzKW);
      if (puffer && soc < puffer && ausNetz < netzKW) { const lade = Math.min(netzKW - ausNetz, (puffer - soc) / dt, puffer); soc += lade * dt * 0.92; spitze = Math.max(spitze, ausNetz + lade); }
      else spitze = Math.max(spitze, ausNetz);
      for (let i = 0; i < n; i++) if (punkte[i]) {
        belegtMin += 2;
        const e = will[i] * f * dt; punkte[i].rest -= e; energie += e;
        if (punkte[i].rest <= 0) punkte[i] = null;
      }
    }
  }
  wartezeiten.sort((a, b) => a - b);
  const tageN = tageListe.length;
  return { warteMittel: gezaehlt ? wartenSumme / gezaehlt : 0, warte95: wartezeiten[Math.floor(wartezeiten.length * 0.95)] || 0, aufgegeben: aufgegeben / Math.max(1, gezaehlt + aufgegeben), kwhTag: energie / tageN, spitze, auslastung: belegtMin / (tageN * 1440 * n) };
}

function trafoWahl(kw) {
  const noetig = kw / 0.95; // cos φ 0,95
  const hitze = 1 - 0.008 * (35 - 20); // ONAN-Trafo: −0,8 % je Kelvin über 20 °C Umgebung (IEC 60076-7, vereinfacht)
  const erster = TRAFOS.find((s) => s >= noetig) || TRAFOS[TRAFOS.length - 1];
  const gewaehlt = TRAFOS.find((s) => s * hitze >= noetig) || TRAFOS[TRAFOS.length - 1];
  return { noetig, hitze, erster, ersterAuslastung: noetig / (erster * hitze), gewaehlt, auslastung: noetig / (gewaehlt * hitze) };
}
export function kabelWahl(P, laenge) {
  const I = (P / 0.95 * 1000) / (Math.sqrt(3) * 400 * 0.98), haeufung = 0.8, rho = 0.0225; // Ω·mm²/m bei 70 °C
  const reihe = [...KABEL.map(([a, i]) => ({ a, i: i * haeufung, n: 1 })), ...KABEL.map(([a, i]) => ({ a, i: 2 * i * haeufung * 0.9, n: 2 }))];
  for (const k of reihe) {
    const du = (Math.sqrt(3) * I * laenge * (rho / (k.a * k.n)) * 0.98) / 400 * 100;
    if (k.i >= I && du <= 2) return { I, querschnitt: k.a, parallel: k.n, belastbar: k.i, spannungsfall: du };
  }
  const k = reihe[reihe.length - 1];
  return { I, querschnitt: k.a, parallel: k.n, belastbar: k.i, spannungsfall: (Math.sqrt(3) * I * laenge * (rho / (k.a * 2)) * 0.98) / 400 * 100 };
}

// ---------------------------------------------------------------- Plan
export async function planen({ ort }) {
  const halbM = 3500, L = lokal(ort.lat, ort.lon);
  let el = [], osm = true;
  try { el = await osmLaden(ort.lat, ort.lon, halbM); } catch { osm = false; }
  const lader = [], parkplaetze = [], ziele = [], umspann = [], strassen = [];
  for (const e of el) {
    const t = e.tags || {};
    if (t.amenity === "charging_station") { const m = mitteVon(e); if (m) lader.push({ lat: m[0], lon: m[1], kw: ladeKW(t), punkte: +t.capacity || 2, name: t.operator || t.brand || t.name || "" }); }
    else if (t.amenity === "parking") { const r = ringeVon(e)[0]; if (r && r.length > 3) parkplaetze.push({ ring: r, tags: t }); }
    else if (t.power) { const m = mitteVon(e); if (m) umspann.push({ lat: m[0], lon: m[1], art: t.power, kv: parseInt(t.voltage, 10) / 1000 || 0 }); }
    else if (t.highway && e.geometry) strassen.push({ klasse: t.highway, linie: e.geometry.map((q) => L.hin([q.lat, q.lon])), name: t.name || t.ref || "" });
    else { const m = mitteVon(e); if (m) ziele.push({ lat: m[0], lon: m[1], art: t.shop ? "einkauf" : t.amenity === "fuel" ? "tanken" : "rast", name: t.name || t.brand || "" }); }
  }
  const schnell = lader.filter((l) => l.kw >= 50);
  const schnellLokal = schnell.map((l) => L.hin([l.lat, l.lon]));
  const zielLokal = ziele.map((z) => ({ ...z, p: L.hin([z.lat, z.lon]) }));
  const uwLokal = umspann.map((u) => ({ ...u, p: L.hin([u.lat, u.lon]) }));

  // Kandidaten bewerten
  const kandidaten = [];
  const ersatz = !parkplaetze.length;
  const quellen = ersatz
    ? Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * 2 * Math.PI, r = 600 + (i % 3) * 700, c = L.zurueck([Math.cos(a) * r, Math.sin(a) * r]); const d = 22 / 110574; return { ring: [[c[0] - d, c[1] - d * 1.6], [c[0] - d, c[1] + d * 1.6], [c[0] + d, c[1] + d * 1.6], [c[0] + d, c[1] - d * 1.6]], tags: {} }; })
    : parkplaetze;
  for (const pp of quellen) {
    const P = pp.ring.map(L.hin), m2 = flaecheM2(P);
    if (m2 < 600 && !(+pp.tags.capacity >= 25)) continue;
    const c = [P.reduce((s, q) => s + q[0], 0) / P.length, P.reduce((s, q) => s + q[1], 0) / P.length];
    let luecke = 5000; for (const q of schnellLokal) luecke = Math.min(luecke, Math.hypot(q[0] - c[0], q[1] - c[1]));
    let verkehr = 3000, strasse = null;
    for (const s of strassen) { const d = linienAbstand(c, s.linie); if (d < 300) { const v = VERKEHR[s.klasse] * Math.exp(-d / 250); if (v > verkehr) { verkehr = v; strasse = { ...s, d }; } } }
    const einkauf = zielLokal.some((z) => z.art === "einkauf" && Math.hypot(z.p[0] - c[0], z.p[1] - c[1]) < 150);
    const tanken = zielLokal.some((z) => z.art === "tanken" && Math.hypot(z.p[0] - c[0], z.p[1] - c[1]) < 120);
    const rast = zielLokal.some((z) => z.art === "rast" && Math.hypot(z.p[0] - c[0], z.p[1] - c[1]) < 300);
    let netz = 2500, netzArt = ""; for (const u of uwLokal) { const d = Math.hypot(u.p[0] - c[0], u.p[1] - c[1]) * (u.art === "substation" ? 1 : 1.6); if (d < netz) { netz = d; netzArt = u.art; } }
    const plaetze = +pp.tags.capacity || Math.round(m2 / 25);
    const sessions2030 = verkehr * E_ANTEIL[2030] * 0.006 + (einkauf ? 22 : 0) + (tanken ? 10 : 0) + (rast ? 30 : 0) + Math.min(15, plaetze / 12);
    const lueckeFaktor = 1 - Math.exp(-luecke / 1200);
    const punkte = sessions2030 * (0.25 + 0.75 * lueckeFaktor) - netz / 250;
    kandidaten.push({ ring: pp.ring, P, c, m2, plaetze, luecke, verkehr, strasse, einkauf, tanken, rast, netz, netzArt, sessions2030, sessionsHeute: sessions2030 * (E_ANTEIL.heute / E_ANTEIL[2030]), punkte, name: pp.tags.name || "" });
  }
  if (!kandidaten.length) throw new Error(`Rund um ${ort.name} habe ich keinen großen öffentlichen Parkplatz gefunden.`);
  kandidaten.sort((a, b) => b.punkte - a.punkte);
  const best = kandidaten[0];
  const sessions = Math.max(8, Math.round(best.sessions2030));

  // Simulation: Varianten
  const tl = tage(sessions, 28, saat(`${best.c[0].toFixed(0)}${best.c[1].toFixed(0)}${sessions}`));
  const varianten = [];
  for (let n = 2; n <= 16; n += 2) for (const P of [150, 300, 400]) for (const anteil of [1, 0.7, 0.5]) for (const puffer of [0, 250, 500]) {
    const netzKW = Math.round(n * P * anteil);
    if (anteil < 1 && n * P < 600) continue; // Lastmanagement erst bei größeren Anschlüssen sinnvoll
    const s = simuliere(tl, { n, P, netzKW, puffer });
    const capex = n * PREIS_SAEULE[P] + 50000 + 30 * netzKW / 0.95 + 120 * netzKW + n * 12000 + puffer * 380;
    const kwhJahr = s.kwhTag * 365;
    const marge = 0.30; // €/kWh: Verkauf 0,59 € − Einkauf, Netzentgelt, Gebühren
    const jaehrlich = capex * annuitaet(0.06, 10) + netzKW * 110 + n * 1800 + 9000; // Kapital + Leistungspreis + Wartung/Software + Miete
    const gewinn = kwhJahr * marge - jaehrlich;
    const ok = s.warte95 <= 5 && s.aufgegeben <= 0.02;
    varianten.push({ n, P, netzKW, puffer, anteil, ...s, capex, kwhJahr, gewinn, ok });
  }
  const gut = varianten.filter((v) => v.ok).sort((a, b) => b.gewinn - a.gewinn);
  const wahl = gut[0] || varianten.sort((a, b) => a.warte95 - b.warte95 || b.gewinn - a.gewinn)[0];
  const knapp = varianten.filter((v) => !v.ok && v.P === wahl.P && v.puffer === wahl.puffer && v.anteil === wahl.anteil).sort((a, b) => b.n - a.n)[0] || null;

  // Aufbau auf dem Parkplatz: Säulen an der längsten Kante, Trafo an der Ecke zur Straße
  const P2 = best.P;
  let lang = 0, kante = [P2[0], P2[1]];
  for (let i = 0; i < P2.length; i++) { const a = P2[i], b = P2[(i + 1) % P2.length], d = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d > lang) { lang = d; kante = [a, b]; } }
  const [A, B] = kante, ex = (B[0] - A[0]) / lang, ey = (B[1] - A[1]) / lang;
  let nx = -ey, ny = ex; if ((best.c[0] - A[0]) * nx + (best.c[1] - A[1]) * ny < 0) { nx = -nx; ny = -ny; }
  const breite = 3.6, start = Math.max(4, (lang - wahl.n * breite) / 2);
  const saeulen = Array.from({ length: wahl.n }, (_, i) => { const u = Math.min(lang - 2, start + (i + 0.5) * breite); return [A[0] + ex * u + nx * 6, A[1] + ey * u + ny * 6]; });
  const trafoP = [A[0] + ex * Math.max(2, start - 6) + nx * 4, A[1] + ey * Math.max(2, start - 6) + ny * 4];
  const weite = saeulen.map((s) => Math.hypot(s[0] - trafoP[0], s[1] - trafoP[1]) + 8);
  const trafo = trafoWahl(wahl.netzKW + (wahl.puffer ? 0 : 0));
  const kabel = kabelWahl(wahl.P, Math.max(...weite));
  const dachKWp = Math.round(wahl.n * 3.6 * 5.5 * 0.21);
  const uw = uwLokal.map((u) => ({ ...u, d: Math.hypot(u.p[0] - best.c[0], u.p[1] - best.c[1]) })).sort((a, b) => a.d - b.d)[0] || null;
  const msKm = (uw ? uw.d : 800) / 1000 * 1.3;

  const kosten = {
    saeulen: (wahl.n * PREIS_SAEULE[wahl.P]) / 1e6,
    trafo: (50000 + 30 * trafo.gewaehlt) / 1e6,
    netzanschluss: (120 * wahl.netzKW + msKm * 1000 * 95) / 1e6,
    tiefbau: (wahl.n * 12000 + weite.reduce((s, x) => s + x, 0) * kabel.parallel * (kabel.querschnitt * 0.9)) / 1e6,
    puffer: (wahl.puffer * 380) / 1e6,
    dach: (dachKWp * 950 + 25000) / 1e6,
    planung: 0,
  };
  kosten.planung = Object.values(kosten).reduce((s, x) => s + x, 0) * 0.08;
  const invest = Object.values(kosten).reduce((s, x) => s + x, 0);
  const kwhJahr = wahl.kwhJahr, umsatz = kwhJahr * 0.59, ueberschuss = kwhJahr * 0.30 - (wahl.netzKW * 110 + wahl.n * 1800 + 9000);
  const amortJahre = ueberschuss > 0 ? (invest * 1e6) / ueberschuss : null;
  const kmJahr = kwhJahr / 0.18, co2 = (kmJahr * (0.150 - 0.18 * 0.380)) / 1000; // Verbrenner 150 g/km vs. E-Auto 18 kWh/100 km × Strommix

  const plan = {
    typ: "ladepark", titel: "Ladepark", ort: { ...ort }, gegend: { name: ort.name, lat: ort.lat, lon: ort.lon }, halbM, osm, ersatz,
    bestand: { anzahl: lader.length, schnell: schnell.length, punkte: lader.reduce((s, l) => s + l.punkte, 0), liste: lader.slice(0, 400).map((l) => ({ lat: l.lat, lon: l.lon, kw: l.kw })) },
    nachfrage: { heute: best.sessionsHeute, jahr2030: best.sessions2030, verkehr: best.verkehr, strasse: best.strasse ? { name: best.strasse.name, klasse: best.strasse.klasse, d: best.strasse.d } : null, eHeute: E_ANTEIL.heute, e2030: E_ANTEIL[2030] },
    suche: { geprueft: quellen.length, passend: kandidaten.length, top: kandidaten.slice(0, 5).map((k) => ({ name: k.name, sessions: k.sessions2030, luecke: k.luecke, punkte: k.punkte })), kandidaten: kandidaten.slice(0, 120).map((k) => { const [la, lo] = L.zurueck(k.c); return { lat: la, lon: lo, p: k.punkte }; }) },
    standort: { ring: best.ring, m2: best.m2, plaetze: best.plaetze, luecke: best.luecke, einkauf: best.einkauf, tanken: best.tanken, rast: best.rast, netz: best.netz, name: best.name, mitte: L.zurueck(best.c) },
    mitte: L.zurueck(best.c), umriss: best.ring,
    sim: { varianten: varianten.length, tage: tl.length, autosTag: sessions, wahl, knapp, gut: gut.length },
    saeulen: saeulen.map((p) => L.zurueck(p)), trafoLage: L.zurueck(trafoP), trafo, kabel, dachKWp, uw: uw ? { lat: uw.lat, lon: uw.lon, art: uw.art, d: uw.d } : null, msKm,
    umspannwerke: umspann.filter((u) => u.art === "substation").slice(0, 60),
    kosten: { teile: kosten, gesamt: invest, umsatz, ueberschuss, amortJahre },
    ertrag: { kwhJahr, kmJahr, co2, ladungenJahr: wahl.kwhJahr / 32 },
  };
  plan.schritte = schritte(plan);
  return plan;
}

const pz = (x, d = 0) => `${de(x * 100, d)} %`;
const STRASSE = { motorway: "Autobahn", trunk: "Schnellstraße", primary: "Hauptstraße", secondary: "Landstraße" };
function schritte(p) {
  const w = p.sim.wahl, k = p.kosten, t = k.teile, s = p.standort, tr = p.trafo, kb = p.kabel;
  const nah = [s.einkauf && "Supermarkt", s.tanken && "Tankstelle", s.rast && "Rastplatz"].filter(Boolean);
  return [
    { art: "bestand", ansicht: "nah", ausschnitt: "gebiet", satz: p.bestand.anzahl ? `Okay Boss. Rund um ${p.gegend.name} gibt es ${de(p.bestand.anzahl)} Ladestationen, davon ${de(p.bestand.schnell)} Schnelllader ab 50 Kilowatt.` : `Okay Boss. Rund um ${p.gegend.name} finde ich gerade keine einzige Ladestation.`,
      karte: karte("Ladestationen im Umkreis", de(p.bestand.anzahl), { zeilen: [["Schnelllader ab 50 kW", de(p.bestand.schnell)], ["Ladepunkte gesamt", de(p.bestand.punkte)], ["Umkreis", `${de(p.halbM / 1000 + 2, 1)} km`]], quelle: p.osm ? "OpenStreetMap (amenity=charging_station), gerade abgefragt" : "OpenStreetMap gerade nicht erreichbar" }) },
    { art: "nachfrage", ansicht: "nah", ausschnitt: "gebiet", satz: `${p.nachfrage.strasse ? `An der ${p.nachfrage.strasse.name || STRASSE[p.nachfrage.strasse.klasse]} fahren` : "Dort fahren"} rund ${de(Math.round(p.nachfrage.verkehr / 1000) * 1000)} Autos am Tag. 2030 sind ${pz(p.nachfrage.e2030)} davon elektrisch, das macht etwa ${de(p.nachfrage.jahr2030)} Ladungen am Tag.`,
      karte: karte("Nachfrage", `${de(p.nachfrage.jahr2030)} Ladungen/Tag`, { zeilen: [["Verkehr", `${de(Math.round(p.nachfrage.verkehr / 100) * 100)} Kfz/Tag`], ["E-Anteil heute / 2030", `${pz(p.nachfrage.eHeute, 1)} / ${pz(p.nachfrage.e2030)}`], ["Ladungen heute", de(p.nachfrage.heute, 1)], ["Ziel in der Nähe", nah.join(", ") || "–"]], seite: "rechts", rechnung: ["Ladungen = Verkehr × E-Anteil × 0,6 % Ladestopps + Supermarkt 22 + Tankstelle 10 + Rastplatz 30"], quelle: "Straßenklasse → Fahrzeuge/Tag (BASt-Mittelwerte), E-Anteil nach KBA-Bestand und Ziel 2030" }) },
    { art: "suche", ansicht: "nah", ausschnitt: "gebiet", satz: `Ich prüfe ${de(p.suche.geprueft)} Parkplätze: Größe, Abstand zum nächsten Schnelllader, Straße, Einkauf und den Weg zum Stromnetz.`,
      karte: karte("Standortsuche", `${de(p.suche.geprueft)} Parkplätze`, { zeilen: [["groß genug", de(p.suche.passend)], ...p.suche.top.slice(0, 3).map((x, i) => [`${i + 1}. ${x.name || "Parkplatz"}`, `${de(x.sessions)} Ladungen · ${de(x.luecke)} m Lücke`])], quelle: p.ersatz ? "keine OSM-Parkplätze erreichbar: Ersatz-Raster" : "OpenStreetMap (amenity=parking, öffentlich, ohne Tiefgarage)" }) },
    { art: "standort", ansicht: "nah", ausschnitt: "standort", satz: `Am besten passt ${s.name ? `der Parkplatz ${s.name}` : "ein Parkplatz"} mit ${de(s.plaetze)} Stellplätzen. Der nächste Schnelllader ist ${de(s.luecke >= 4999 ? 5 : s.luecke / 1000, 1)} Kilometer weg${nah.length ? `, daneben ${nah[0] === "Supermarkt" ? "ein" : "eine"} ${nah[0]}` : ""}.`,
      karte: karte("Bester Standort", `${de(s.plaetze)} Stellplätze`, { zeilen: [["Fläche", `${de(s.m2)} m²`], ["nächster Schnelllader", s.luecke >= 4999 ? "> 5 km" : `${de(s.luecke)} m`], ["nebenan", nah.join(", ") || "–"], ["Stromnetz", p.uw ? `${de(p.uw.d)} m bis ${p.uw.art === "substation" ? "Umspannwerk" : "Trafo"}` : "nicht in OSM"]], seite: "rechts", quelle: "Wert = Ladungen × Lücke-Faktor (1 − e^(−Abstand/1,2 km)) − Netzweg" }) },
    { art: "simulation", ansicht: "nah", ausschnitt: "saeulen", satz: `Ich simuliere ${de(p.sim.varianten)} Varianten, jede ${p.sim.tage} Tage lang Minute für Minute. Am besten: ${w.n} Ladepunkte mit ${w.P} Kilowatt${w.puffer ? ` und ${w.puffer} Kilowattstunden Pufferspeicher` : ""}, Wartezeit im Schnitt ${de(w.warteMittel, 1)} Minuten.`,
      karte: karte("Simulation", `${de(p.sim.varianten)} Varianten`, { zeilen: [["Ladepunkte × Leistung", `${w.n} × ${w.P} kW`], ["Netzanschluss", `${de(w.netzKW)} kW${w.anteil < 1 ? ` (Lastmanagement ${pz(w.anteil)})` : ""}`], ["Pufferspeicher", w.puffer ? `${w.puffer} kWh` : "–"], ["Wartezeit Ø / 95 %", `${de(w.warteMittel, 1)} / ${de(w.warte95)} min`], ["weitergefahren", pz(w.aufgegeben, 1)], ["Auslastung", pz(w.auslastung)]],
        test: p.sim.knapp ? [{ name: `${p.sim.knapp.n} Ladepunkte: 95 % warten ≤ ${de(p.sim.knapp.warte95)} min, ${pz(p.sim.knapp.aufgegeben, 1)} fahren weiter`, wert: Math.min(3, p.sim.knapp.warte95 / 5), ok: false }, { name: `${w.n} Ladepunkte: 95 % warten ≤ ${de(w.warte95)} min`, wert: Math.max(0.05, w.warte95 / 5), ok: true }] : null,
        rechnung: [`${p.sim.autosTag} Autos/Tag (±25 %), Tagesgang mit Spitze 17 Uhr, 8–75 kWh, Autos laden 50–350 kW`, "Ziel: 95 % warten höchstens 5 min, höchstens 2 % fahren weiter, dann größter Gewinn"], seite: "links" }) },
    { art: "technik", ansicht: "nah", ausschnitt: "saeulen", satz: `${tr.erster === tr.gewaehlt ? `Belastungstest am heißen Sommertag: Der ${de(tr.gewaehlt)}-kVA-Trafo kommt auf ${pz(tr.auslastung)}, das hält.` : `Belastungstest am heißen Sommertag: Ein ${de(tr.erster)}-kVA-Trafo käme auf ${pz(tr.ersterAuslastung)}, zu viel. Ich nehme ${de(tr.gewaehlt)} kVA.`} Jede Säule bekommt ${kb.parallel > 1 ? "zwei Kabel mit je" : "ein Kabel mit"} ${kb.querschnitt} Quadratmillimetern.`,
      karte: karte("Technik und Belastung", `${de(tr.gewaehlt)} kVA`, { zeilen: [["Trafo bei 35 °C", `${pz(tr.hitze)} Leistung → ${pz(tr.auslastung)} ausgelastet`], ["Strom je Säule", `${de(kb.I)} A`], ["Kabel", `${kb.parallel > 1 ? "2 × " : ""}${kb.querschnitt} mm² Cu, ${de(kb.belastbar)} A belastbar`], ["Spannungsfall", `${de(kb.spannungsfall, 2)} % (≤ 2 %)`], ["Solardach", `${de(p.dachKWp)} kWp`], ["Mittelspannung", `${de(p.msKm, 2)} km`]], seite: "rechts",
        test: [{ name: `Trafo ${de(tr.erster)} kVA bei 35 °C`, wert: tr.ersterAuslastung, ok: tr.ersterAuslastung <= 1 }, { name: `Trafo ${de(tr.gewaehlt)} kVA bei 35 °C`, wert: tr.auslastung, ok: tr.auslastung <= 1 }],
        rechnung: [`I = ${w.P} kW ÷ 0,95 ÷ (√3 × 400 V × 0,98) = ${de(kb.I)} A`, "Belastbarkeit in Erde × 0,8 (mehrere Kabel im Graben), Spannungsfall mit ρ = 0,0225 Ω·mm²/m"], quelle: "IEC 60076-7 (Trafo-Erwärmung, vereinfacht), VDE 0276-603" }) },
    { art: "kosten", ansicht: "nah", ausschnitt: "saeulen", satz: `Das kostet ${de(k.gesamt, 2)} Millionen Euro.${k.amortJahre ? ` Mit 30 Cent Marge pro Kilowattstunde ist das in ${de(k.amortJahre, 1)} Jahren bezahlt.` : ""}`,
      karte: karte("Kosten", `${de(k.gesamt, 2)} Mio €`, { balken: [["Ladesäulen", t.saeulen], ["Trafo", t.trafo], ["Netzanschluss", t.netzanschluss], ["Tiefbau, Kabel", t.tiefbau], ["Pufferspeicher", t.puffer], ["Solardach", t.dach], ["Planung", t.planung]].filter((x) => x[1] > 0).map(([a, v]) => [a, v, v / k.gesamt, `${de(v * 1000)} T€`]),
        zeilen: [["Umsatz (0,59 €/kWh)", `${de(k.umsatz / 1e6, 2)} Mio €/J.`], ["Überschuss nach Netz und Wartung", `${de(k.ueberschuss / 1e3)} T€/J.`], ["bezahlt nach", k.amortJahre ? `${de(k.amortJahre, 1)} Jahren` : "–"]], quelle: "Richtpreise Schnellladen Deutschland 2025, Baukostenzuschuss 120 €/kW" }) },
    { art: "ertrag", ansicht: "nah", ausschnitt: "saeulen", satz: `Der Ladepark gibt ${de(p.ertrag.kwhJahr / 1e6, 2)} Gigawattstunden im Jahr ab, das reicht für ${de(p.ertrag.kmJahr / 1e6, 1)} Millionen Kilometer und spart ${de(Math.round(p.ertrag.co2 / 10) * 10)} Tonnen CO₂.`,
      karte: karte("Strom im Jahr", `${de(p.ertrag.kwhJahr / 1e6, 2)} GWh`, { zeilen: [["Ladungen", de(Math.round(p.ertrag.ladungenJahr))], ["Kilometer", `${de(p.ertrag.kmJahr / 1e6, 1)} Mio`], ["CO₂ gespart", `${de(p.ertrag.co2)} t`]], seite: "rechts", quelle: "18 kWh/100 km · Verbrenner 150 g CO₂/km · Strommix 380 g/kWh" }) },
  ];
}
