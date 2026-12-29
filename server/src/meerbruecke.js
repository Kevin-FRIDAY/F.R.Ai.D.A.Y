// v17.4.0 Meeresbrücke – Kevin (27.12.2026): „Verbinde Deutschland und Dänemark mit einer Brücke“.
// Bisher konnte Friday Länder nur mit einem Tunnel verbinden; bei „Brücke“ landete der Satz bei Claude,
// und das sagte, es könne keine Brücke bauen – auf dem Bildschirm passierte nichts.
// Jetzt baut Friday ohne Claude eine echte Meeresquerung wie Öresund oder Großer Belt:
//   Senkkästen auf dem Meeresboden → Pfeiler → Schrägseil-Hauptbrücke über der Fahrrinne → Vorlandbrücken → Rampen an Land.
// Daten: Meerestiefe GEBCO (Open Topo Data), Geländehöhe Copernicus-DEM (Open-Meteo) – dieselben wie beim Tunnel.
import { meerenge, landSchluessel, profilHolen, meeresStrecke, abstand, peilung } from "./tunnel.js";
import { BRUECKEN, box, fmt, r3, ergebnis } from "./bauwerke.js";

const de = (v, d = 0) => fmt(v, d);
const R_ERDE = 6371000;
const GRAD = 180 / Math.PI;

// ---------- Sprache ----------
const R_BR = /br(?:ü|ue)cke/;
const R_VERB = /(?:^|\s)(?:verbinde|verbinden|verbindest|zerbinde|bau|baue|bauen|spann|spanne|leg|lege|plan|plane|mach|mache|errichte)(?:\s|$)/;
const ORT_STOPP = /^(?:hier|da|dort|den|dem|die|der|punkt|punkten|a|b|beiden|zwei|meinen|ufer|bergen|stellen)\b/;
const norm = (s) => String(s || "").toLowerCase().replace(/^(?:der|die|das|dem|den)\s+/, "").replace(/\s+(?:hin|rüber|drüber)$/, "").trim();

/** „Verbinde Deutschland und Dänemark mit einer Brücke“ → { art:"bruecke", meer:true, von, nach, nutzung } | null */
export function erkenneMeerBruecke(text) {
  const t = String(text || "").toLowerCase().replace(/^(?:hey |ok |okay |also )?(?:friday|freitag)[ ,.!:]*/, "").replace(/[?!.„“"]+/g, "").replace(/\s+/g, " ").trim();
  if (!t || t.length > 240 || !R_BR.test(t) || !R_VERB.test(t)) return null;
  if (/tunnel|seilbahn|gondel/.test(t)) return null;
  let m = t.match(/(?:verbinde|verbinden|verbindest|zerbinde)\s+(.+?)\s+(?:und|mit)\s+(.+?)\s+(?:mit|über|ueber|durch)\s+(?:einer|eine|einem|ner|der)\s+(?:\S+-)?\S*br(?:ü|ue)cke/)
    || t.match(/br(?:ü|ue)cke\s+(?:von|zwischen)\s+(.+?)\s+(?:nach|und|bis nach|bis|zu|rüber nach)\s+(.+?)(?:\s+(?:bauen|spannen|legen|planen|hin|rüber))?$/)
    || t.match(/(?:von|zwischen)\s+(.+?)\s+(?:nach|und|bis nach|bis|zu)\s+(.+?)\s+(?:eine|einer|ne)\s+(?:\S+-)?\S*br(?:ü|ue)cke/);
  if (!m) return null;
  const von = norm(m[1]), nach = norm(m[2]).replace(/\s+(?:mit|über|ueber|durch|bauen|spannen)\b.*$/, "").trim();
  if (!von || !nach || ORT_STOPP.test(von) || ORT_STOPP.test(nach)) return null;
  // Zwei Orte an einem Fluss („von Köln nach Deutz“) sind keine Meeresquerung, außer es sind bekannte Länder/Meerengen
  const bekannt = Boolean(landSchluessel(von) && landSchluessel(nach));
  const ohneAb = t.replace(/autobahn/g, "");
  const bahn = /(?:eisenbahn|bahn|(?:^|\s)z(?:ü|ue)ge?(?:\s|$))/.test(ohneAb), auto = /(?:auto|stra(?:ß|ss)e|lkw)/.test(t);
  const nutzung = bahn && auto ? "beides" : bahn ? "bahn" : "strasse";
  return { art: "bruecke", meer: true, von, nach, bekannt, nutzung, ohnePruefung: true };
}

// ---------- Geometrie-Helfer ----------
const kruemmung = (x) => (x * x) / (2 * R_ERDE); // Erdkrümmung: in 10 km Entfernung liegt das Meer ~8 m tiefer
function senke(teil) {
  if (teil.form === "rohr") return { ...teil, punkte: teil.punkte.map(([a, b, c]) => [a, r3(b - kruemmung(a)), c]) };
  if (teil.form === "profil") return teil; // nur im kurzen Hauptfeld, Krümmung dort < 3 cm
  return { ...teil, pos: [teil.pos[0], r3(teil.pos[1] - kruemmung(teil.pos[0])), teil.pos[2]] };
}
/** Bauteil schräg zwischen x0/y0 und x1/y1 (Fahrbahn-Segment mit Steigung). */
function schraeg(name, x0, y0, x1, y1, dy, hoehe, breite, z, farbe, mat) {
  const L = Math.hypot(x1 - x0, y1 - y0);
  return box(name, [(x0 + x1) / 2, (y0 + y1) / 2 + dy, z], [L + 0.05, hoehe, breite], farbe, mat, { drehung: [0, 0, r3(Math.atan2(y1 - y0, x1 - x0) * GRAD)] });
}
function interp(profil, s) {
  if (s <= profil[0].s) return profil[0].z;
  for (let i = 1; i < profil.length; i++) if (profil[i].s >= s) { const a = profil[i - 1], b = profil[i], f = (s - a.s) / ((b.s - a.s) || 1); return a.z + f * (b.z - a.z); }
  return profil.at(-1).z;
}
const punktAuf = (A, B, f) => ({ lat: A.lat + (B.lat - A.lat) * f, lon: A.lon + (B.lon - A.lon) * f });

// ---------- Bemessung ----------
export const GRENZEN = { maxWasser: 60000, maxTiefe: 120, minWasser: 600 };
const BREITE = { strasse: 26, bahn: 14, beides: 33 };

/**
 * Plant die Brücke über das Profil A→B. profil: [{s, z, meer, lat, lon}] (s in m ab A).
 * Rückgabe: Maße, Pfeiler, Höhenverlauf und Bauteile in lokalen Metern (x = Achse A→B, 0 = Mitte Hauptfeld, y = Meeresspiegel 0).
 */
export function bemesseMeerBruecke(profil, { nutzung = "strasse" } = {}) {
  const ms = meeresStrecke(profil);
  if (!ms) throw Object.assign(new Error("Zwischen den beiden Stellen liegt kein Meer. Für Flüsse und Täler sag: Friday, bau mir hier eine Brücke."), { nett: true });
  const gesamt = profil.at(-1).s, sW0 = profil[ms[0]].s, sO0 = profil[ms[1]].s;
  const wasser = sO0 - sW0 + (profil[1]?.s || 0);
  const tiefen = profil.slice(ms[0], ms[1] + 1).map((p) => -p.z);
  const maxTiefe = Math.round(Math.max(0, ...tiefen));
  if (wasser > GRENZEN.maxWasser) throw Object.assign(new Error(`Das sind ${de(wasser / 1000)} Kilometer offenes Meer. Pfeiler über so eine Strecke baut niemand, die längste Meeresbrücke der Welt hat 55 Kilometer. Sag lieber: Friday, verbinde die beiden mit einem Tunnel.`), { nett: true });
  if (maxTiefe > GRENZEN.maxTiefe) throw Object.assign(new Error(`Das Meer ist dort bis zu ${de(maxTiefe)} Meter tief. So tief stellt niemand Brückenpfeiler auf, die tiefsten Fundamente der Welt reichen rund 60 Meter hinunter. Sag: Friday, verbinde die beiden mit einem Tunnel.`), { nett: true });
  const B = BREITE[nutzung] || BREITE.strasse;
  const lang = wasser > 6000;
  // Hauptfeld über der tiefsten Stelle (dort fahren die großen Schiffe), Durchfahrtshöhe wie Fehmarnbelt/Großer Belt
  const Lh = lang ? 724 : wasser > 2500 ? 490 : Math.max(200, Math.round((wasser * 0.3) / 10) * 10);
  const S = Lh * 0.42, a = Lh / 2 + S; // Seitenfelder der Schrägseilbrücke
  const frei = lang ? 65 : 45, hb = lang ? 4.5 : 3.5;
  const g = 0.02; // Längsneigung der Rampen (2 %)
  const yV = 18; // Vorlandbrücken knapp über den Wellen und Eis
  // Brücke beginnt 250 m vor dem Wasser auf dem Land
  const sW = Math.max(0, sW0 - 250), sO = Math.min(gesamt, sO0 + 250);
  const zW = Math.max(1, interp(profil, sW)), zO = Math.max(1, interp(profil, sO));
  // Tiefste Stelle, aber nicht zu nah an den Enden
  let sM = sW0, tief = Infinity;
  for (let i = ms[0]; i <= ms[1]; i++) if (profil[i].z < tief) { tief = profil[i].z; sM = profil[i].s; }
  const rampeMin = (frei + hb - Math.max(zW, zO)) / g;
  sM = Math.min(Math.max(sM, sW + a + rampeMin * 0.5), sO - a - rampeMin * 0.5);
  if (!(sM > sW && sM < sO)) sM = (sW + sO) / 2;
  const xW = sW - sM, xO = sO - sM;
  const yEndW = zW + 6, yEndO = zO + 6;
  const Dsoll = frei + hb + 0.6;
  const yDeckRoh = (x) => Math.min(Math.max(yV, Dsoll - g * Math.max(0, Math.abs(x) - a)), yEndW + g * (x - xW), yEndO + g * (xO - x));
  const D = Math.round(Math.min(Dsoll, yDeckRoh(-a), yDeckRoh(a)) * 10) / 10;
  const yDeck = (x) => Math.abs(x) <= a ? D : Math.min(yDeckRoh(x), D);
  const yK = (x) => yDeck(x) - kruemmung(x);
  const seeboden = (x) => interp(profil, x + sM);
  // Felder der Vorlandbrücken: im Meer 200 m (Großer Belt 193 m, Öresund 140 m), bei kurzen Querungen 120 m
  const Lf = lang ? 200 : 120;
  const felderSeite = (von, bis) => { const n = Math.max(1, Math.round(Math.abs(bis - von) / Lf)); return Array.from({ length: n + 1 }, (_, i) => von + ((bis - von) * i) / n); };
  const fugenW = xW < -a - 5 ? felderSeite(xW, -a) : [xW, -a];
  const fugenO = xO > a + 5 ? felderSeite(a, xO) : [a, xO];
  const pfeiler = [];
  for (const [seite, fugen] of [["West", fugenW], ["Ost", fugenO]]) {
    fugen.forEach((x, i) => {
      if ((seite === "West" && i === 0) || (seite === "Ost" && i === fugen.length - 1)) return; // dort steht das Widerlager
      if (Math.abs(Math.abs(x) - a) < 1) return; // Übergang zur Hauptbrücke: dort steht ihr Endpfeiler
      const zb = Math.min(seeboden(x), 30);
      const oben = yDeck(x) - hb - 0.5;
      pfeiler.push({ x: Math.round(x), seite, zb: Math.round(zb * 10) / 10, H: Math.round((oben - zb) * 10) / 10, imMeer: zb < 0 });
    });
  }
  // Übergangspfeiler am Ende der Hauptbrücke
  for (const [seite, x] of [["West", -a], ["Ost", a]]) pfeiler.push({ x: Math.round(x), seite, zb: Math.round(Math.min(seeboden(x), 30) * 10) / 10, H: Math.round((D - hb - 0.5 - Math.min(seeboden(x), 30)) * 10) / 10, imMeer: seeboden(x) < 0, uebergang: true });
  pfeiler.sort((p, q) => p.x - q.x);
  const imMeer = pfeiler.filter((p) => p.imMeer);
  const L = xO - xW;
  const vorland = L - 2 * a;
  // Mengen (Vorbemessung): Hohlkasten ~ 0,45 m² Beton je m² Brücke, Pfeiler hohl, Senkkästen voll
  const betonUeber = Math.round(L * B * 0.45);
  const betonPfeiler = Math.round(pfeiler.reduce((s, p) => s + p.H * 6 * B * 0.5 * 0.45 + (p.imMeer ? 16 * 6 * (B * 0.9) * 0.6 : 0), 0));
  const beton = betonUeber + betonPfeiler;
  const seile = Math.round(Lh * 2.2);
  const stahl = Math.round(beton * 0.16 + Lh * B * 0.35 + seile);
  const gewicht = Math.round(beton * 2.5 + stahl);
  const kosten = Math.round(((vorland * B * 3600 + 2 * a * B * 9000 + imMeer.length * 6e6) / 1e6) * 10) / 10; // Mio. €
  const bauzeit = Math.round(Math.min(120, 36 + L / 400));
  return {
    typ: "meerbruecke", typName: "Schrägseilbrücke mit Vorlandbrücken", nutzung, spannweite: Math.round(L), laenge: Math.round(L), wasser: Math.round(wasser), maxTiefe,
    hauptfeld: Lh, seitenfeld: Math.round(S), a, deck: D, frei: Math.round(D - hb - 0.6), bauhoehe: hb, breite: B, feld: Lf, pfeiler: pfeiler.length, pfeilerMeer: imMeer.length,
    pfeilerMax: Math.round(Math.max(...pfeiler.map((p) => p.H))), rampen: [0, 0], beton, stahl, gewicht, kosten, bauzeit, lebensdauer: 120,
    _intern: { xW, xO, sM, sW, sO, yDeck, yK, fugenW, fugenO, pfeilerListe: pfeiler, yEndW, yEndO, zW, zO },
  };
}

/** Bauteile Schritt für Schritt. */
export function teileMeerBruecke(b) {
  const { xW, xO, yK, fugenW, fugenO, pfeilerListe, zW, zO } = b._intern;
  const B = b.breite, hb = b.bauhoehe, D = b.deck;
  const steps = [];
  // 1) Senkkästen auf dem Meeresboden
  const sk = [];
  for (const p of pfeilerListe) {
    if (!p.imMeer) continue;
    sk.push(box(`Senkkasten ${p.seite}`, [p.x, p.zb + 3, 0], [16, 6, B * 0.9], "grau", "beton"));
    sk.push(box(`Steinschüttung ${p.seite}`, [p.x, p.zb + 0.6, 0], [26, 1.2, B * 1.3], "grau", "fels"));
  }
  steps.push({ status: "Gründung im Meer", sagen: `Zuerst die Gründung. ${b.pfeilerMeer} Senkkästen aus Beton werden an Land gegossen, hinausgeschleppt und auf den Meeresboden abgesenkt. An der tiefsten Stelle sind es ${de(b.maxTiefe)} Meter bis zum Grund.`, teile: sk.map(senke) });
  // 2) Pfeiler
  const pf = [];
  for (const p of pfeilerListe) {
    if (p.uebergang) continue; // Übergangspfeiler kommen mit der Hauptbrücke
    const unten = p.imMeer ? p.zb + 6 : p.zb - 1, oben = p.zb + p.H;
    pf.push(box(`Pfeiler ${p.seite}`, [p.x, (unten + oben) / 2, 0], [5.5, oben - unten, B * 0.5], "grau", "beton"));
    pf.push(box(`Eisbrecher ${p.seite}`, [p.x, 0.5, 0], [8, 4, B * 0.55], "grau", "beton_hell"));
    pf.push(box(`Pfeilerkopf ${p.seite}`, [p.x, oben - 0.5, 0], [6.5, 1, B * 0.72], "grau", "beton"));
  }
  const pfMax = pfeilerListe.reduce((m, p) => (p.H > m.H ? p : m), pfeilerListe[0]);
  steps.push({ status: "Pfeiler", sagen: `Darauf ${pfeilerListe.length} Pfeiler aus Stahlbeton, alle ${de(b.feld)} Meter einer. Der höchste ist ${de(pfMax.H)} Meter hoch. Unten schützt ein Eisbrecher vor Schiffen und Treibeis.`, teile: pf.map(senke) });
  // 3–5) Hauptbrücke über der Fahrrinne (Schrägseilbrücke aus der Werkstatt, ohne Fluss und Ufer)
  const haupt = BRUECKEN.schraegseilbruecke({ spannweite: b.hauptfeld, breite: B, deck: D }).schritte.filter((s) => !/Fluss und Ufer/.test(s.status));
  for (const s of haupt) {
    const text = s.status === "Pylone" ? `Über der Fahrrinne die Hauptbrücke: zwei Pylone, Hauptfeld ${de(b.hauptfeld)} Meter. Darunter passen Schiffe bis ${de(b.frei)} Meter Höhe.`
      : s.status === "Schrägseile" ? s.sagen : s.status === "Fahrbahn" ? "Der Hohlkasten der Hauptbrücke mit Fahrbahn." : s.sagen;
    steps.push({ status: s.status === "Fahrbahn" ? "Hauptbrücke Fahrbahn" : s.status, sagen: text, teile: s.teile.map(senke) });
  }
  // 6) Vorlandbrücken West und Ost: Hohlkasten-Segmente, die der Rampe folgen
  const vl = [];
  const segmente = (fugen, seite) => {
    for (let i = 0; i < fugen.length - 1; i++) {
      const x0 = fugen[i], x1 = fugen[i + 1], y0 = yK(x0), y1 = yK(x1);
      vl.push(schraeg(`Hohlkasten ${seite}`, x0, y0, x1, y1, -hb / 2 - 0.35, hb - 0.4, B * 0.55, 0, "grau", "beton"));
      vl.push(schraeg(`Fahrbahnplatte ${seite}`, x0, y0, x1, y1, -0.2, 0.4, B, 0, "grau", "beton"));
      vl.push(schraeg(`Asphalt ${seite}`, x0, y0, x1, y1, 0.05, 0.1, B - 3, 0, "schwarz", "asphalt"));
      for (const sz of [-1, 1]) vl.push(schraeg(`Schutzwand ${seite}`, x0, y0, x1, y1, 0.65, 1.2, 0.35, sz * (B / 2 - 0.2), "grau", "beton_hell"));
      if (b.nutzung !== "bahn") vl.push(schraeg(`Mittelleitplanke ${seite}`, x0, y0, x1, y1, 0.45, 0.8, 0.5, 0, "grau", "stahl_grau"));
    }
  };
  segmente(fugenW, "West"); segmente(fugenO, "Ost");
  steps.push({ status: "Vorlandbrücken", sagen: `Jetzt die Vorlandbrücken, Feld für Feld im Taktschiebeverfahren. Zusammen ${de((b.laenge - 2 * b.a) / 1000, 1)} Kilometer.`, teile: vl });
  // 7) Widerlager und Rampen an Land
  const wl = [];
  for (const [seite, x, z, r] of [["West", xW, zW, 1], ["Ost", xO, zO, -1]]) {
    const y = yK(x);
    wl.push(box(`Widerlager ${seite}`, [x, (z - 2 + y - hb) / 2, 0], [10, Math.max(3, y - hb - z + 2), B + 4], "grau", "beton"));
    wl.push(schraeg(`Rampe ${seite}`, x - r * 400, z + 0.3, x, y, -0.3, 0.6, B, 0, "schwarz", "asphalt"));
  }
  steps.push({ status: "Widerlager und Rampen", sagen: "Zum Schluss an beiden Küsten die Widerlager und die Auffahrten.", teile: wl });
  return steps;
}

/** Längsschnitt als SVG: Meeresboden, Wasser, Fahrbahn, Pylone. */
export function skizzeMeerBruecke(profil, b, nameA, nameB) {
  const W = 960, H = 380, L0 = 60, R0 = 20, T0 = 50, B0 = 60;
  const { sW, sO, sM, yDeck, pfeilerListe } = b._intern;
  const Lm = sO - sW;
  const zs = profil.filter((p) => p.s >= sW && p.s <= sO).map((p) => p.z);
  const zMax = Math.max(b.deck + b.hauptfeld * 0.3, 40), zMin = Math.min(-10, ...zs) - 5;
  const X = (s) => L0 + ((s - sW) / Lm) * (W - L0 - R0), Y = (z) => T0 + ((zMax - z) / (zMax - zMin)) * (H - T0 - B0);
  const teil = profil.filter((p) => p.s >= sW && p.s <= sO);
  const boden = teil.map((p) => `${X(p.s).toFixed(1)},${Y(p.z).toFixed(1)}`).join(" ");
  const deck = Array.from({ length: 81 }, (_, i) => { const s = sW + (Lm * i) / 80; return `${X(s).toFixed(1)},${Y(yDeck(s - sM)).toFixed(1)}`; }).join(" ");
  const pyl = [-b.hauptfeld / 2, b.hauptfeld / 2].map((x) => `<line x1="${X(sM + x)}" y1="${Y(0)}" x2="${X(sM + x)}" y2="${Y(b.deck + Math.max(38, b.hauptfeld * 0.24))}" stroke="#ffd23a" stroke-width="3"/>`).join("");
  const pf = pfeilerListe.map((p) => `<line x1="${X(sM + p.x)}" y1="${Y(p.zb)}" x2="${X(sM + p.x)}" y2="${Y(p.zb + p.H)}" stroke="#c9ced6" stroke-width="1.4"/>`).join("");
  const esc = (s) => String(s || "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="system-ui, sans-serif">
<rect width="${W}" height="${H}" fill="#0b0f16"/>
<text x="${L0}" y="28" fill="#ffb15a" font-size="16" font-weight="700">Längsschnitt ${esc(nameA)} → ${esc(nameB)} · ${de(b.laenge / 1000, 1)} km</text>
<polygon points="${X(sW)},${Y(0)} ${boden} ${X(sO)},${Y(0)}" fill="#1d6fb8" fill-opacity=".5"/>
<polygon points="${X(sW)},${H - B0} ${boden} ${X(sO)},${H - B0}" fill="#5b4632"/>
${pf}${pyl}
<polyline points="${deck}" fill="none" stroke="#ff8a1e" stroke-width="4"/>
<text x="${X(sM)}" y="${Y(b.deck) - 14}" fill="#fff" font-size="12" text-anchor="middle">Hauptfeld ${de(b.hauptfeld)} m · ${de(b.frei)} m Durchfahrt</text>
<text x="${L0}" y="${H - 22}" fill="#cfd6df" font-size="12">${esc(nameA)}</text>
<text x="${W - R0}" y="${H - 22}" fill="#cfd6df" font-size="12" text-anchor="end">${esc(nameB)}</text>
<text x="${W - R0}" y="${H - 8}" fill="#9aa4b2" font-size="11" text-anchor="end">Höhen überhöht · tiefste Stelle ${de(b.maxTiefe)} m · ${b.pfeiler} Pfeiler</text>
</svg>`;
}

/** Ganzer Ablauf: Strecke finden, Meeresboden vermessen, bemessen, Bauteile, Ansage. */
export async function planeMeerBruecke(wunsch, hilfe = {}) {
  const schritt = hilfe.schritt || (() => {});
  let A, B, strecke = "", aufStrecke = false;
  if (wunsch.punkte?.length >= 2) {
    [A, B] = wunsch.punkte.slice(-2).map((p) => ({ lat: +p.lat, lon: +p.lon, name: p.name || "" }));
  } else {
    const me = meerenge(wunsch.von, wunsch.nach);
    if (me) { A = { ...me.A }; B = { ...me.B }; strecke = me.name; schritt(`Beste Stelle zwischen den Ländern: ${me.name}`); }
    else {
      schritt(`Suche ${wunsch.von} und ${wunsch.nach} auf der Karte`);
      const [a, b] = await Promise.all([hilfe.finden?.(wunsch.von), hilfe.finden?.(wunsch.nach)]);
      if (!a) throw Object.assign(new Error(`„${wunsch.von}“ finde ich auf der Karte nicht.`), { nett: true });
      if (!b) throw Object.assign(new Error(`„${wunsch.nach}“ finde ich auf der Karte nicht.`), { nett: true });
      A = { lat: +a.lat, lon: +a.lon, name: a.name || wunsch.von }; B = { lat: +b.lat, lon: +b.lon, name: b.name || wunsch.nach };
      aufStrecke = true;
    }
  }
  let gesamt = abstand(A, B);
  if (gesamt > 600000) throw Object.assign(new Error(`Das sind ${de(gesamt / 1000)} Kilometer Luftlinie, so weit spannt keine Brücke. Nimm zwei Länder, die direkt am selben Meer liegen.`), { nett: true });
  schritt("Lese Meerestiefen und Geländehöhen entlang der Strecke");
  const n = (d) => Math.max(60, Math.min(100, Math.ceil(d / 150) + 1)); // Open Topo Data nimmt höchstens 100 Punkte je Abfrage
  // Open Topo Data erlaubt nur 1 Abfrage pro Sekunde – fehlen die Meerestiefen (geschätzt), einmal kurz warten und nachfassen
  const holeProfil = async () => {
    let r = await (hilfe.profil || profilHolen)(A, B, n(gesamt), { tiefeSchaetzung: 25 });
    if (r.geschaetzt) { await new Promise((ok) => setTimeout(ok, hilfe.profil ? 0 : 1300)); r = await (hilfe.profil || profilHolen)(A, B, n(gesamt), { tiefeSchaetzung: 25 }).catch(() => r); }
    return r;
  };
  let { profil, geschaetzt, quellen } = await holeProfil();
  if (aufStrecke) {
    const ms = meeresStrecke(profil);
    if (ms) {
      const d = profil[1].s, rand = Math.ceil(1500 / d);
      const i0 = Math.max(0, ms[0] - rand), i1 = Math.min(profil.length - 1, ms[1] + rand);
      if (i0 > 0 || i1 < profil.length - 1) {
        A = { lat: profil[i0].lat, lon: profil[i0].lon, name: A.name }; B = { lat: profil[i1].lat, lon: profil[i1].lon, name: B.name };
        gesamt = abstand(A, B);
        schritt(`Kürzeste Strecke übers Wasser: ${de(gesamt / 1000, 1)} km`);
        await new Promise((ok) => setTimeout(ok, hilfe.profil ? 0 : 1100));
        ({ profil, geschaetzt, quellen } = await holeProfil());
      }
    }
  }
  const ms = meeresStrecke(profil);
  const wasserM = ms ? profil[ms[1]].s - profil[ms[0]].s : 0;
  if (!ms || wasserM < GRENZEN.minWasser) throw Object.assign(new Error(ms ? "Da ist nur ein schmales Stück Wasser. Sag: Friday, bau mir hier eine Brücke, dann baue ich eine Flussbrücke." : "Zwischen den beiden Stellen liegt kein Meer. Für Flüsse und Täler sag: Friday, bau mir hier eine Brücke."), { nett: true });
  schritt(`Meeresboden vermessen: ${de(wasserM / 1000, 1)} km Wasser`);
  const b = bemesseMeerBruecke(profil, { nutzung: wunsch.nutzung });
  schritt(`Hauptfeld ${de(b.hauptfeld)} m über der tiefsten Stelle, ${b.pfeiler} Pfeiler`);
  const steps = teileMeerBruecke(b);
  const { sM, xW, xO } = b._intern;
  const M = punktAuf(A, B, sM / gesamt);
  const [nameA, nameB] = await Promise.all([
    A.name || hilfe.ortsname?.(A.lat, A.lon).catch(() => "") || "", B.name || hilfe.ortsname?.(B.lat, B.lon).catch(() => "") || "",
  ]);
  const gross = (x) => String(x || "").replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase());
  const vonName = wunsch.von ? gross(wunsch.von) : nameA || "Punkt A", nachName = wunsch.nach ? gross(wunsch.nach) : nameB || "Punkt B";
  const titel = `${strecke ? `${strecke}-Brücke` : "Meeresbrücke"} ${vonName} – ${nachName}`;
  const plan = ergebnis(titel, b.typName, steps, { Gesamtlänge: b.laenge, Hauptfeld: b.hauptfeld, Breite: b.breite, Durchfahrtshöhe: b.frei }, "Eine Schrägseilbrücke über der Fahrrinne, rechts und links lange Vorlandbrücken auf Pfeilern im Meer – wie Öresund und Großer Belt.");
  plan.titel = titel;
  plan.einleitung = `Ich verbinde ${vonName} und ${nachName} mit einer Brücke.`;
  plan.fazit = `Fertig, Chef. Die Brücke ist ${de(b.laenge / 1000, 1)} Kilometer lang.`;
  const nutzText = b.nutzung === "bahn" ? "2 Gleise" : b.nutzung === "beides" ? "4 Fahrspuren und 2 Gleise" : "4 Fahrspuren mit Standstreifen";
  plan.kennzahlen = [
    ["Strecke", `${nameA || vonName} → ${nameB || nachName}`], ["Brückenart", b.typName], ["Nutzung", nutzText],
    ["Gesamtlänge", `${de(b.laenge / 1000, 2)} km`], ["Davon über Wasser", `${de(b.wasser / 1000, 1)} km`], ["Tiefste Stelle", `${de(b.maxTiefe)} m`],
    ["Hauptfeld", `${de(b.hauptfeld)} m (Schrägseil)`], ["Durchfahrtshöhe", `${de(b.frei)} m`], ["Pfeiler", `${b.pfeiler}, davon ${b.pfeilerMeer} im Meer`],
    ["Höchster Pfeiler", `${de(b.pfeilerMax)} m`], ["Breite", `${de(b.breite)} m`], ["Beton", `${de(b.beton)} m³`], ["Stahl", `${de(b.stahl)} t`],
    ["Gewicht", `${de(b.gewicht)} t`], ["Baukosten", `ca. ${de(b.kosten / 1000, 1)} Mrd. €`], ["Bauzeit", `ca. ${de(b.bauzeit)} Monate`],
  ].map(([label, wert]) => ({ label, wert }));
  // Vorbemessung: Wind auf die Fahrbahn, Schiffsanprall an die Hauptpfeiler, Erdkrümmung
  const qp = 1.6; // kN/m² Böengeschwindigkeitsdruck auf offener See in ~60 m Höhe (Windzone 4, Küste)
  const windProM = qp * 1.3 * (b.bauhoehe + 3);
  plan.statik = [{ titel: "Vorbemessung", zeilen: [
    { label: "Wind auf die Fahrbahn", wert: `${de(windProM, 1)} kN je Meter (Böendruck ${de(qp, 1)} kN/m², offene See)` },
    { label: "Schiffsanprall Hauptpfeiler", wert: "160 MN frontal, 80 MN seitlich (Seeschiff, EN 1991-1-7) – Schutzinseln aus Steinschüttung" },
    { label: "Eisgang", wert: "Eisbrecher an jedem Pfeiler im Meer" },
    { label: "Erdkrümmung", wert: `auf ${de(b.laenge / 2000, 1)} km zur Mitte steigt das Meer um ${de(kruemmung(b.laenge / 2), 1)} m an – eingerechnet` },
    { label: "Längsneigung", wert: "höchstens 2 % von der Küste zur Hauptbrücke" },
  ] }, { titel: "Hinweis", zeilen: [{ label: "Genauigkeit", wert: "Vorbemessung von Friday mit echten Meerestiefen – eine echte Meeresbrücke rechnet ein Ingenieurbüro mit Windkanal und Baugrundbohrungen" }] }];
  const ansage = {
    start: `Ich verbinde ${vonName} und ${nachName}${strecke ? ` über den ${strecke}` : ""}. Ich lege ein Raster übers Wasser und vermesse den Meeresboden: ${de(b.wasser / 1000, 1)} Kilometer Wasser, an der tiefsten Stelle ${de(b.maxTiefe)} Meter. Ich baue eine Schrägseilbrücke über der Fahrrinne und Vorlandbrücken auf ${b.pfeiler} Pfeilern.`,
    ende: [`Fertig. Die Brücke ist ${de(b.laenge / 1000, 1)} Kilometer lang und ${de(b.breite)} Meter breit, mit ${nutzText}.`,
      `Unter dem Hauptfeld passen Schiffe bis ${de(b.frei)} Meter Höhe durch.`,
      `Sie braucht ${de(b.beton)} Kubikmeter Beton und ${de(b.stahl)} Tonnen Stahl, kostet etwa ${de(b.kosten / 1000, 1)} Milliarden Euro und wäre in rund ${de(Math.round(b.bauzeit / 12))} Jahren fertig.`].join(" "),
  };
  const r = (x) => punktAuf(A, B, (x + sM) / gesamt);
  return {
    art: "bruecke", titel, ort: { name: `${nameA || vonName} – ${nameB || nachName}`, lat: M.lat, lon: M.lon },
    karte: { lat: M.lat, lon: M.lon, achse: Math.round(peilung(A, B) * 10) / 10, wasserHoehe: 0, ufer: [r(xW), r(xO)], abriss: [], radius: Math.max(3000, b.laenge * 0.7), meer: true, punkte: [A, B] },
    lage: { meer: { laenge: b.wasser, tiefe: b.maxTiefe, strecke } },
    werte: { ...b, _intern: undefined }, kennzahlen: plan.kennzahlen, statik: plan.statik, plan,
    skizze: skizzeMeerBruecke(profil, b, nameA || vonName, nameB || nachName), sprechen: ansage.start, ansage,
    quellen: [...quellen, ...(geschaetzt ? ["Meerestiefe teils geschätzt"] : []), "Richtwerte Öresund, Großer Belt, Fehmarnbelt-Brückenentwurf"],
  };
}
