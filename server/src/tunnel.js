// Tunnel-Bau (v16.1.0) – Kevin: „Friday soll auch Tunnel bauen können, unter Wasser und in der Erde, z. B. zwei
// Länder unter Wasser mit einem Tunnel verbinden.“
//   „Friday, verbinde Deutschland und Dänemark mit einem Tunnel“  → Fehmarnbelt-Strecke, Absenktunnel
//   „Bau einen Tunnel von England nach Frankreich“                 → Ärmelkanal, Bohrtunnel unter dem Meeresboden
//   Lagezentrum: zwei Punkte antippen + „bau hier einen Tunnel“   → Tunnel genau zwischen A und B (auch durch Berge)
// Ohne Claude. Daten: Meerestiefe GEBCO (Open Topo Data), Geländehöhe Copernicus-DEM (Open-Meteo).
// Rechnet: Trasse mit Höchststeigung (Bahn 12,5 ‰, Straße 4 %), Bauweise (Absenktunnel / Schildvortrieb /
// Felstunnel), Querschnitt, Wasserdruck + Tübbing-Nachweis bzw. Auftriebssicherheit, Notausgänge, Bauzeit, Kosten.
import { holen } from "./wunsch-hilfe.js";

const M_PRO_GRAD = 111320;
const de = (n, s = 0) => Number(n).toLocaleString("de-DE", { minimumFractionDigits: s, maximumFractionDigits: s });
const rad = (x) => (x * Math.PI) / 180;
export function abstand(a, b) {
  const d = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
  return 6371000 * 2 * Math.asin(Math.sqrt(d));
}
const zwischen = (a, b, t) => ({ lat: a.lat + (b.lat - a.lat) * t, lon: a.lon + (b.lon - a.lon) * t });
export function peilung(a, b) {
  const y = Math.sin(rad(b.lon - a.lon)) * Math.cos(rad(b.lat));
  const x = Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) - Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(rad(b.lon - a.lon));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

// ---------- Bekannte Meerengen: zwei Länder → sinnvolle Strecke (Portale an Land) ----------
const L = (...n) => n;
export const LAENDER = {
  deutschland: L("deutschland", "germany"), daenemark: L("dänemark", "daenemark", "denmark"), schweden: L("schweden", "sweden"),
  england: L("england", "großbritannien", "grossbritannien", "britannien", "uk", "vereinigtes königreich", "vereinigten königreich", "london"),
  frankreich: L("frankreich", "france", "paris"), spanien: L("spanien", "spain", "europa"), marokko: L("marokko", "afrika"),
  finnland: L("finnland", "helsinki"), estland: L("estland", "tallinn"), russland: L("russland", "sibirien"), usa: L("usa", "amerika", "alaska", "vereinigte staaten", "vereinigten staaten"),
  china: L("china", "festland china"), taiwan: L("taiwan"), korea: L("südkorea", "suedkorea", "korea"), japan: L("japan"),
  italien: L("italien", "sizilien", "rom"), tunesien: L("tunesien"), irland: L("irland", "dublin"), wales: L("wales"),
  jemen: L("jemen", "arabien"), dschibuti: L("dschibuti", "djibouti"),
  norwegen: L("norwegen", "norway", "oslo"), albanien: L("albanien", "albania"), aegypten: L("ägypten", "aegypten", "egypt"),
  saudiarabien: L("saudi-arabien", "saudi arabien", "saudiarabien"), istanbul_eu: L("europa (istanbul)"), istanbul_as: L("asien"),
};
// [Land A, Land B, Name, Portal A, Portal B]
export const MEERENGEN = [
  ["deutschland", "daenemark", "Fehmarnbelt", { lat: 54.4945, lon: 11.2190, name: "Puttgarden (Fehmarn)" }, { lat: 54.6585, lon: 11.3600, name: "Rødby (Lolland)" }],
  ["england", "frankreich", "Ärmelkanal", { lat: 51.0960, lon: 1.1240, name: "Folkestone" }, { lat: 50.9230, lon: 1.7820, name: "Coquelles (Calais)" }],
  ["daenemark", "schweden", "Öresund", { lat: 55.6130, lon: 12.6550, name: "Kastrup (Kopenhagen)" }, { lat: 55.5620, lon: 12.9050, name: "Malmö" }],
  ["spanien", "marokko", "Straße von Gibraltar", { lat: 36.0640, lon: -5.7150, name: "Punta Paloma (Tarifa)" }, { lat: 35.8160, lon: -5.7450, name: "Punta Malabata (Tanger)" }],
  ["finnland", "estland", "Finnischer Meerbusen", { lat: 60.1660, lon: 24.9300, name: "Helsinki" }, { lat: 59.4450, lon: 24.7550, name: "Tallinn" }],
  ["russland", "usa", "Beringstraße", { lat: 66.1600, lon: -169.8000, name: "Uelen (Tschukotka)" }, { lat: 65.6100, lon: -168.0900, name: "Wales (Alaska)" }],
  ["china", "taiwan", "Taiwanstraße", { lat: 25.5000, lon: 119.7900, name: "Pingtan (Fujian)" }, { lat: 24.8400, lon: 120.9300, name: "Hsinchu" }],
  ["korea", "japan", "Koreastraße", { lat: 35.0800, lon: 129.0400, name: "Busan" }, { lat: 33.4500, lon: 129.9700, name: "Karatsu" }],
  ["italien", "tunesien", "Straße von Sizilien", { lat: 37.6500, lon: 12.5900, name: "Mazara del Vallo (Sizilien)" }, { lat: 36.8500, lon: 11.1000, name: "Kelibia" }],
  ["wales", "irland", "Irische See", { lat: 53.3100, lon: -4.6300, name: "Holyhead" }, { lat: 53.3450, lon: -6.1900, name: "Dublin" }],
  ["england", "irland", "Irische See", { lat: 53.3100, lon: -4.6300, name: "Holyhead (Wales)" }, { lat: 53.3450, lon: -6.1900, name: "Dublin" }],
  ["jemen", "dschibuti", "Bab al-Mandab", { lat: 12.6900, lon: 43.4500, name: "Ras Mnheli (Jemen)" }, { lat: 12.4700, lon: 43.3300, name: "Ras Siyyan (Dschibuti)" }],
  // v17.8.2: Live-Test – „Verbinde Deutschland und Schweden“ rechnete von Landesmitte zu Landesmitte (980 km) statt übers Meer
  ["deutschland", "schweden", "Ostsee (Rügen – Schonen)", { lat: 54.5160, lon: 13.6430, name: "Sassnitz (Rügen)" }, { lat: 55.3700, lon: 13.1570, name: "Trelleborg" }],
  ["daenemark", "norwegen", "Skagerrak", { lat: 57.5930, lon: 9.9630, name: "Hirtshals" }, { lat: 58.1450, lon: 7.9950, name: "Kristiansand" }],
  ["schweden", "finnland", "Kvarken", { lat: 63.6880, lon: 20.3500, name: "Holmsund (Umeå)" }, { lat: 63.0950, lon: 21.6150, name: "Vaasa" }],
  ["italien", "albanien", "Straße von Otranto", { lat: 40.1450, lon: 18.4900, name: "Otranto" }, { lat: 40.4100, lon: 19.3100, name: "Karaburun (Vlorë)" }],
  ["aegypten", "saudiarabien", "Straße von Tiran", { lat: 27.9100, lon: 34.4300, name: "Ras Nasrani (Sinai)" }, { lat: 27.9500, lon: 34.6000, name: "Ras Hamid" }],
  ["istanbul_eu", "istanbul_as", "Bosporus", { lat: 41.0090, lon: 28.9750, name: "Sirkeci (Europa)" }, { lat: 41.0220, lon: 29.0150, name: "Üsküdar (Asien)" }],
];
const norm = (s) => String(s || "").toLowerCase().trim().replace(/^(?:der|die|das|dem|den)\s+/, "");
export function landSchluessel(s) {
  const n = norm(s);
  for (const [k, namen] of Object.entries(LAENDER)) if (namen.includes(n)) return k;
  return null;
}
export function meerenge(von, nach) {
  const a = landSchluessel(von), b = landSchluessel(nach);
  if (!a || !b) return null;
  for (const [x, y, name, pa, pb] of MEERENGEN) {
    if (x === a && y === b) return { name, A: pa, B: pb };
    if (x === b && y === a) return { name, A: pb, B: pa };
  }
  if (a === "spanien" && b === "marokko") return null;
  return null;
}

// ---------- Sprache ----------
export const R_TUNNEL = /\b(?:unterwasser-?tunnel|unterseetunnel|tiefsee-?tunnel|eisenbahn-?tunnel|bahn-?tunnel|stra(?:ß|ss)en-?tunnel|auto-?tunnel|tunnel|tunnelr(?:ö|oe)hre)\b/;
const VERB = /\b(?:bau|baue|baust|bauen|errichte|grab|grabe|bohr|bohre|verbinde|verbinden|verbindest|leg|lege|zieh|ziehe|plan|plane|mach|mache)\b/;
/** → { art:"tunnel", von, nach, nutzung } oder null */
export function erkenneTunnel(text) {
  const t = String(text || "").toLowerCase().replace(/^(?:hey |ok |okay )?(?:friday|freitag)[ ,.!:]*/, "").replace(/[?!.]+$/, "").trim();
  if (!t || t.length > 240 || !R_TUNNEL.test(t)) return null;
  if (!VERB.test(t) && !/^(?:einen?|ein) .*tunnel/.test(t)) return null;
  if (/(?:karpaltunnel|tunnelblick|zeittunnel|wurmloch|tunnel-?modus|vpn|ssh)/.test(t)) return null;
  if (/\b(?:br(?:ü|ue)cke|seilbahn|gondel|hochhaus)\b/.test(t) && !/\bstatt\b/.test(t)) return null; // „Brücke über den Tunnel“ = Brücke
  let von = "", nach = "";
  const m = t.match(/(?:verbinde|verbinden|verbindest)\s+(.+?)\s+(?:und|mit)\s+(.+?)(?:\s+(?:mit|durch|über|ueber|unter)\s+(?:einem|einen|ein|dem|den)\b.*)?$/)
    || t.match(/\b(?:von|zwischen)\s+(.+?)\s+(?:nach|und|bis|bis nach|zu)\s+(.+?)(?:\s+(?:mit|durch|unter|bauen|graben|bohren)\b.*)?$/);
  if (m) { von = norm(m[1]).replace(/^(?:einen?|ein)\s+\S*tunnel\s+/, ""); nach = norm(m[2]).replace(/\s+(?:für|fuer|mit|durch|unter|bauen|graben|bohren|legen|verbinden)\b.*$/, ""); }
  if (/tunnel/.test(von)) von = "";
  if (/tunnel/.test(nach)) nach = nach.replace(/\s*(?:mit )?(?:einem|einen|ein)?\s*\S*tunnel.*$/, "").trim();
  const nutzung = /\b(?:auto|autos|stra(?:ß|ss)e|stra(?:ß|ss)en|lkw|autobahn)\b/.test(t) && !/\b(?:bahn|zug|z(?:ü|ue)ge|eisenbahn)\b/.test(t.replace(/autobahn/g, "")) ? "strasse"
    : /\b(?:bahn|zug|z(?:ü|ue)ge|eisenbahn|hochgeschwindigkeit)\b/.test(t.replace(/autobahn/g, "")) && !/\b(?:auto|autos|stra(?:ß|ss)e)\b/.test(t) ? "bahn" : null;
  const ziel = /unter (?:dem |der )?(?:wasser|meer|see|fluss|kanal)|unterwasser|unterseetunnel|tiefsee/.test(t) ? "wasser" : /durch (?:den |die |das )?(?:berg|gebirge|erde|alpen|fels)|in der erde|unter der erde|unterirdisch/.test(t) ? "erde" : null;
  return { art: "tunnel", von, nach, nutzung, ziel, hier: /\b(?:hier|da|dort|dazwischen|zwischen den punkten|von a nach b)\b/.test(t) };
}

// ---------- Höhen und Tiefen ----------
export async function profilHolen(A, B, n, opts = {}) {
  const pts = Array.from({ length: n }, (_, i) => zwischen(A, B, i / (n - 1)));
  const qs = pts.map((p) => `${p.lat.toFixed(5)},${p.lon.toFixed(5)}`).join("|");
  const [gebco, om] = await Promise.allSettled([
    holen(`https://api.opentopodata.org/v1/gebco2020?locations=${qs}`, { timeout: 20000 }),
    holen(`https://api.open-meteo.com/v1/elevation?latitude=${pts.map((p) => p.lat.toFixed(5)).join(",")}&longitude=${pts.map((p) => p.lon.toFixed(5)).join(",")}`, { timeout: 15000 }),
  ]);
  const g = gebco.status === "fulfilled" ? (gebco.value.results || []).map((r) => Number(r.elevation)) : [];
  const o = om.status === "fulfilled" ? (om.value.elevation || []).map(Number) : [];
  if (!g.length && !o.length) throw Object.assign(new Error("Die Höhen- und Tiefendaten kommen gerade nicht an. Versuch es gleich nochmal."), { nett: true });
  const gesamt = abstand(A, B);
  let geschaetzt = false;
  const profil = pts.map((p, i) => {
    const gi = g[i], oi = o[i];
    let meer = false, z;
    if (Number.isFinite(gi) && gi < 0 && (!Number.isFinite(oi) || oi <= 1)) { meer = true; z = gi; }
    else if (Number.isFinite(oi)) { z = oi; meer = oi <= 0.5 && Number.isFinite(gi) ? gi < 0 : false; if (oi <= 0.5 && !Number.isFinite(gi)) { meer = true; z = -(opts.tiefeSchaetzung ?? 30); geschaetzt = true; } }
    else { z = gi; meer = gi < 0; }
    return { ...p, s: (i / (n - 1)) * gesamt, z, meer };
  });
  return { profil, geschaetzt, quellen: [g.length ? "GEBCO-Meerestiefen (Open Topo Data)" : null, o.length ? "Copernicus-Höhenmodell (Open-Meteo)" : null].filter(Boolean) };
}

/** Längste zusammenhängende Meeresstrecke → [i0, i1] (oder null). */
export function meeresStrecke(profil) {
  let best = null, start = -1;
  for (let i = 0; i <= profil.length; i++) {
    if (i < profil.length && profil[i].meer) { if (start < 0) start = i; } else if (start >= 0) {
      if (!best || i - 1 - start > best[1] - best[0]) best = [start, i - 1];
      start = -1;
    }
  }
  return best;
}

/**
 * Höchstmögliche Gradiente unter Obergrenzen u_i bei Höchststeigung g (Zwei-Pass-Hülle):
 * z_i = min_j (u_j + g·|s_i − s_j|). Damit liegt die Röhre überall tief genug und ist nirgends zu steil.
 */
export function gradiente(s, u, g) {
  const z = [...u];
  for (let i = 1; i < z.length; i++) z[i] = Math.min(z[i], z[i - 1] + g * (s[i] - s[i - 1]));
  for (let i = z.length - 2; i >= 0; i--) z[i] = Math.min(z[i], z[i + 1] + g * (s[i + 1] - s[i]));
  return z;
}

// ---------- Bauweise und Bemessung ----------
const QUER = {
  absenk: { name: "Absenktunnel (Betonelemente auf dem Meeresboden)", breite: 42.2, hoehe: 8.9, element: 217 },
  schild_bahn: { name: "Bohrtunnel mit Tunnelbohrmaschinen (2 Bahnröhren + Servicetunnel)", d: 8.4, t: 0.45, roehren: 2, service: 5.6, abstand: 30 },
  schild_strasse: { name: "Bohrtunnel mit Tunnelbohrmaschinen (2 Straßenröhren)", d: 14.0, t: 0.6, roehren: 2, service: 0, abstand: 40 },
  fels: { name: "Felstunnel (Hartgestein-Bohrmaschine, Sprengvortrieb an den Portalen)", d: 9.4, t: 0.4, roehren: 2, service: 0, abstand: 40 },
};
const KOSTEN_PRO_KM = { absenk: 400, schild_bahn: 300, schild_strasse: 380, fels: 220 }; // Mio. € je km (Richtwerte großer Projekte, Stand 2026)
const VORTRIEB = { schild_bahn: 18, schild_strasse: 12, fels: 20 }; // m pro Tag und Maschine (Mittel inkl. Stillstand)

export function bemesse({ laenge, wasserLaenge, maxWasserTiefe, unterWasser, gebirge, nutzung }) {
  let nutz = nutzung;
  const hinweise = [];
  if (!nutz) nutz = laenge <= 22000 ? "beides" : "bahn";
  if ((nutz === "strasse" || nutz === "beides") && laenge > 25000) {
    hinweise.push(`Für Autos ist ein Tunnel von ${de(laenge / 1000)} Kilometern zu lang, Abgase und Brandschutz machen das zu gefährlich. Darum baue ich einen Bahntunnel mit Autozügen, wie unter dem Ärmelkanal.`);
    nutz = "bahn";
  }
  let art;
  if (unterWasser && maxWasserTiefe <= 45 && wasserLaenge <= 25000) art = "absenk";
  else if (gebirge) art = "fels";
  else art = nutz === "strasse" ? "schild_strasse" : "schild_bahn";
  if (art !== "absenk" && nutz === "beides") nutz = laenge <= 15000 ? "strasse" : "bahn";
  if (art === "schild_bahn" && nutz === "strasse") art = "schild_strasse";
  const steigung = nutz === "strasse" ? 0.04 : 0.0125; // mit Gleisen gilt die Bahn-Grenze
  if (art === "fels" && nutz === "strasse") art = "fels";
  return { art, nutzung: nutz, steigung, quer: QUER[art], hinweise };
}

/** Tübbing-Nachweis (Kesselformel): Ringdruckkraft N = p·r, Spannung N/t gegen C50/60 (f_cd = 28,3 MN/m²). */
export function tuebbing(druckKnm2, d, t) {
  const r = d / 2 + t / 2;
  const N = 1.35 * druckKnm2 * r; // kN/m, Teilsicherheit 1,35
  const sigma = N / t / 1000; // MN/m²
  return { N, sigma, fcd: 28.3, ausnutzung: sigma / 28.3 };
}
/** Auftrieb Absenkelement: Gewicht (Beton + Ballast + Steinschüttung) / Auftrieb ≥ 1,06. */
export function auftrieb(q) {
  const A = q.breite * q.hoehe;
  const beton = A * 0.36 * 25; // kN/m – Hohlquerschnitt, rund 36 % Beton
  const ballast = q.breite * 0.6 * 23; // Ballastbeton auf der Sohle
  const deckel = q.breite * 1.2 * 10; // 1,2 m Steinschüttung unter Wasser (Auftrieb abgezogen)
  const hoch = A * 10.25; // Meerwasser 10,25 kN/m³
  return { beton, ballast, deckel, auftrieb: hoch, sicherheit: (beton + ballast + deckel) / hoch };
}

// ---------- Planung ----------
/**
 * @param {object} wunsch – aus erkenneTunnel, optional wunsch.punkte = [A,B]
 * @param {object} hilfe – { finden(ortText) → {lat,lon,name}, ortsname(lat,lon), schritt(text) }
 */
export async function planeTunnel(wunsch, hilfe = {}) {
  const schritt = hilfe.schritt || (() => {});
  let A, B, strecke = "", aufStrecke = false;
  if (wunsch.punkte?.length >= 2) {
    [A, B] = wunsch.punkte.slice(-2).map((p) => ({ lat: +p.lat, lon: +p.lon, name: p.name || "" }));
  } else if (wunsch.von && wunsch.nach) {
    const me = meerenge(wunsch.von, wunsch.nach);
    if (me) { A = { ...me.A }; B = { ...me.B }; strecke = me.name; schritt(`Beste Stelle zwischen den Ländern: ${me.name}`); }
    else {
      schritt(`Suche ${wunsch.von} und ${wunsch.nach} auf der Karte`);
      const [a, b] = await Promise.all([hilfe.finden?.(wunsch.von), hilfe.finden?.(wunsch.nach)]);
      if (!a) throw Object.assign(new Error(`„${wunsch.von}“ finde ich auf der Karte nicht.`), { nett: true });
      if (!b) throw Object.assign(new Error(`„${wunsch.nach}“ finde ich auf der Karte nicht.`), { nett: true });
      A = { lat: +a.lat, lon: +a.lon, name: a.name || wunsch.von }; B = { lat: +b.lat, lon: +b.lon, name: b.name || wunsch.nach };
      aufStrecke = true; // grob (Landesmitte) → auf die Wasserstrecke kürzen
    }
  } else throw Object.assign(new Error("Sag mir, von wo nach wo der Tunnel gehen soll, oder tipp im Lagezentrum zwei Punkte an."), { nett: true });

  let gesamt = abstand(A, B);
  if (gesamt < 150) throw Object.assign(new Error("Die beiden Punkte liegen zu nah beieinander für einen Tunnel. Tipp den Anfang und das Ende weiter auseinander."), { nett: true });
  if (gesamt > 400000) throw Object.assign(new Error(`Das sind ${de(gesamt / 1000)} Kilometer Luftlinie. So einen langen Tunnel gibt es nicht und lässt sich auch nicht sinnvoll bauen – der längste geplante ist rund 130 Kilometer. Nimm zwei Länder, die näher beieinander liegen.`), { nett: true });

  schritt("Lese Meerestiefen und Geländehöhen entlang der Strecke");
  let { profil, geschaetzt, quellen } = await profilHolen(A, B, 100);
  if (aufStrecke) {
    const ms = meeresStrecke(profil);
    if (ms) {
      const d = profil[1].s;
      const rand = Math.ceil(2000 / d); // 2 km Land auf jeder Seite für die Rampen
      const i0 = Math.max(0, ms[0] - rand), i1 = Math.min(profil.length - 1, ms[1] + rand);
      if (i0 > 0 || i1 < profil.length - 1) {
        A = { lat: profil[i0].lat, lon: profil[i0].lon, name: "" }; B = { lat: profil[i1].lat, lon: profil[i1].lon, name: "" };
        gesamt = abstand(A, B);
        schritt(`Kürzeste Strecke unter Wasser gefunden: ${de(gesamt / 1000, 1)} km`);
        ({ profil, geschaetzt, quellen } = await profilHolen(A, B, 100));
      }
    }
  }
  const s = profil.map((p) => p.s), zGel = profil.map((p) => p.z);
  const ms = meeresStrecke(profil);
  const unterWasser = Boolean(ms);
  const wasserLaenge = ms ? s[ms[1]] - s[ms[0]] + s[1] : 0;
  const maxWasserTiefe = ms ? -Math.min(...profil.slice(ms[0], ms[1] + 1).map((p) => p.z)) : 0;
  const maxGelaende = Math.max(...zGel);
  const gebirge = !unterWasser && (maxGelaende - Math.max(zGel[0], zGel[zGel.length - 1]) > 150 || maxGelaende > 600) || wunsch.ziel === "erde" && maxGelaende > 300;
  const b = bemesse({ laenge: gesamt, wasserLaenge, maxWasserTiefe, unterWasser, gebirge, nutzung: wunsch.nutzung });
  const q = b.quer;
  const hoehe = q.hoehe || q.d + 2 * q.t;
  // Obergrenze für die Tunneldecke: Absenktunnel liegt im ausgebaggerten Graben (2 m Schutz),
  // Bohrtunnel braucht Überdeckung ≥ max(1,5·D, 20 m) unter Meeresboden bzw. Gelände.
  const ueber = b.art === "absenk" ? 2 : Math.max(1.5 * hoehe, 20);
  // An den Enden: unter Wasser braucht es eine Rampe (Röhre beginnt unter dem Ufer), an Land beginnt sie im Hang (Portal).
  const obergrenze = profil.map((p, i) => (i === 0 || i === profil.length - 1 ? (unterWasser ? p.z - hoehe - 1 : p.z) : p.z - ueber - hoehe / 2));
  let zAchse = gradiente(s, obergrenze, b.steigung);
  // An Land (Berg) möglichst flach wie ein Basistunnel: gerade Linie zwischen den Portalen, wo sie tief genug liegt.
  if (!unterWasser) zAchse = zAchse.map((z, i) => Math.min(z, zAchse[0] + ((zAchse.at(-1) - zAchse[0]) * s[i]) / s.at(-1)));
  // Rampen: an den Portalen kommt die Röhre wieder an die Oberfläche – fehlende Höhe = Rampe landeinwärts.
  const rampe = [Math.max(0, (zGel[0] - zAchse[0]) / b.steigung), Math.max(0, (zGel.at(-1) - zAchse.at(-1)) / b.steigung)];
  const laenge = gesamt + rampe[0] + rampe[1]; // die Röhre muss an Land erst wieder hochkommen
  const ueberdeckungMax = Math.max(...zGel.map((z, i) => z - zAchse[i] - hoehe / 2));
  const tiefster = Math.min(...zAchse);
  const iTief = zAchse.indexOf(tiefster);
  const wasserUeber = unterWasser ? Math.max(0, -tiefster + hoehe / 2) : Math.max(0, -tiefster); // Wassersäule bis Sohle
  const druckBar = (wasserUeber * 10.25) / 100;
  const statik = [];
  let tueb = null, auf = null;
  if (b.art === "absenk") {
    auf = auftrieb(q);
    statik.push({ titel: "Nachweis Auftrieb (Absenkelement)", zeilen: [
      { label: "Gewicht Beton", wert: `${de(auf.beton)} kN/m` }, { label: "Ballastbeton", wert: `${de(auf.ballast)} kN/m` }, { label: "Steinschüttung 1,2 m", wert: `${de(auf.deckel)} kN/m` },
      { label: "Auftrieb Meerwasser", wert: `${de(auf.auftrieb)} kN/m` }, { label: "Sicherheit (≥ 1,06)", wert: `${de(auf.sicherheit, 2)} ${auf.sicherheit >= 1.06 ? "✓" : "✗"}` },
    ] });
  } else {
    const last = druckBar * 100 + (unterWasser ? ueber * 10 * 0.5 : Math.min(ueberdeckungMax, 4 * q.d) * 25 * 0.5); // Wasser + Erd-/Felsauflast (Gewölbewirkung)
    tueb = tuebbing(last, q.d, q.t);
    while (tueb.ausnutzung > 0.95 && q.t < 1.5) { q.t = Math.round((q.t + 0.05) * 100) / 100; tueb = tuebbing(last, q.d, q.t); }
    statik.push({ titel: "Nachweis Tübbing-Ring (Wasser- und Erddruck)", zeilen: [
      { label: "Wasserdruck tiefste Stelle", wert: `${de(druckBar, 1)} bar` }, { label: "Innendurchmesser", wert: `${de(q.d, 1)} m` }, { label: "Tübbing-Dicke", wert: `${de(q.t * 100)} cm (Stahlfaserbeton C50/60)` },
      { label: "Ringdruckkraft", wert: `${de(tueb.N)} kN/m` }, { label: "Spannung / Festigkeit", wert: `${de(tueb.sigma, 1)} / ${de(tueb.fcd, 1)} MN/m²` }, { label: "Ausnutzung", wert: `${de(tueb.ausnutzung * 100)} % ${tueb.ausnutzung <= 1 ? "✓" : "✗ → dickere Tübbinge"}` },
    ] });
  }
  const neigungMax = Math.max(...zAchse.slice(1).map((z, i) => Math.abs(z - zAchse[i]) / (s[i + 1] - s[i])));
  // Sicherheit: Querschläge/Notausgänge
  const notAbstand = b.art === "absenk" ? 110 : b.nutzung === "bahn" ? 375 : 250;
  const notausgaenge = Math.floor(laenge / notAbstand);
  // Bauzeit und Kosten
  let monate, maschinen = 0, elemente = 0;
  if (b.art === "absenk") { elemente = Math.ceil((wasserLaenge || laenge) / q.element); monate = Math.ceil(elemente / 2) + 30; }
  else {
    maschinen = q.roehren * (laenge > 12000 ? 2 : 1) + (q.service ? (laenge > 12000 ? 2 : 1) : 0);
    const proRoehre = laenge / ((laenge > 12000 ? 2 : 1) * VORTRIEB[b.art] * 30);
    monate = Math.ceil(proRoehre + 24);
  }
  const kosten = (KOSTEN_PRO_KM[b.art] * laenge) / 1000 / 1000; // Mrd. €
  const ausbruch = b.art === "absenk" ? (wasserLaenge || laenge) * (q.breite + 20) * (q.hoehe + 4) : laenge * (Math.PI * ((q.d / 2 + q.t + 0.1) ** 2) * q.roehren + (q.service ? Math.PI * ((q.service / 2 + 0.4) ** 2) : 0));
  const betonT = b.art === "absenk" ? (wasserLaenge || laenge) * q.breite * q.hoehe * 0.36 * 2.5 : laenge * q.roehren * Math.PI * (q.d + q.t) * q.t * 2.5;

  const namen = await Promise.all([A.name || hilfe.ortsname?.(A.lat, A.lon), B.name || hilfe.ortsname?.(B.lat, B.lon)].map((x) => Promise.resolve(x).catch(() => "")));
  const nameA = namen[0] || "Portal West", nameB = namen[1] || "Portal Ost";
  const titel = strecke ? `${strecke}-Tunnel` : unterWasser ? "Unterwasser-Tunnel" : gebirge ? "Bergtunnel" : "Tunnel";
  const nutzWort = b.nutzung === "bahn" ? "Bahntunnel" : b.nutzung === "strasse" ? "Straßentunnel" : "Straßen- und Bahntunnel";
  const km = laenge / 1000;
  // v16.5.0 Bauteile und Innenausbau (für das Bau-Fenster wie beim Windpark)
  const bau = bauteile(b, q, { notAbstand, laenge, unterWasser, maxWasserTiefe, wasserLaenge, elemente, maschinen });
  const S = [
    ["strecke", [...b.hinweise, `Ich baue einen ${nutzWort} von ${nameA} nach ${nameB}, ${de(km, km < 10 ? 1 : 0)} Kilometer lang${unterWasser ? `, davon ${de(wasserLaenge / 1000, 1)} Kilometer unter Wasser` : ""}.`].join(" ")],
    ["vermessung", [tiefster < 0 ? `Ich vermesse den ${unterWasser ? "Meeresboden" : "Untergrund"}: Die tiefste Stelle liegt ${de(-tiefster)} Meter unter dem Meeresspiegel${druckBar > 0.5 && unterWasser ? `, dort drückt das Wasser mit ${de(druckBar, 1)} bar` : ""}.` : `Ich vermesse den Untergrund: Über der Röhre liegen bis zu ${de(ueberdeckungMax)} Meter Erde und Gestein.`,
      rampe[0] + rampe[1] > 1500 ? `Damit die Steigung für ${b.nutzung === "strasse" ? "Autos" : "Züge"} flach genug bleibt, führt die Röhre an Land noch ${de((rampe[0] + rampe[1]) / 1000, 1)} Kilometer unter der Erde weiter.` : ""].filter(Boolean).join(" ")],
    ["fabrik", bau.art === "element"
      ? `Zuerst die Fabrik an Land: Für jedes 24 Meter lange Segment wird ein Korb aus ${de(bau.fabrik.stahl)} Tonnen Bewehrungsstahl geflochten, die Schalung kommt drumherum, dann fließen ${de(bau.fabrik.beton)} Kubikmeter Beton hinein. Nach ${bau.fabrik.aushaerten} wird ausgeschalt, ${bau.fabrik.proElement} Segmente werden zu einem Element verspannt.`
      : `Zuerst das Tübbing-Werk: In eine Stahlform kommt ein Bewehrungskorb mit ${de(bau.fabrik.stahl)} Kilogramm Stahl und ${de(bau.fabrik.fasern)} Kilogramm Stahlfasern, dann ${de(bau.fabrik.steinBeton, 1)} Kubikmeter Beton. Nach ${bau.fabrik.aushaerten} ist der Stein fest, jeder wiegt ${de(bau.fabrik.steinMasse, 1)} Tonnen.`],
    ["bauweise", b.art === "absenk" ? `Das Meer ist dort höchstens ${de(maxWasserTiefe)} Meter tief. Darum baue ich einen Absenktunnel: Ein Bagger hebt einen Graben im Meeresboden aus, ${de(elemente)} Betonelemente, jedes ${q.element} Meter lang, werden an Land gegossen, eingeschwommen und abgesenkt.`
      : unterWasser ? `Das Meer ist dort bis zu ${de(maxWasserTiefe)} Meter tief, das ist zu tief für Betonelemente. Darum bohren ${de(maschinen)} Tunnelbohrmaschinen die Röhren ${de(ueber)} Meter unter dem Meeresboden, von beiden Seiten aufeinander zu.`
        : `Der Tunnel geht durch ${gebirge ? "den Berg, bis zu " + de(maxGelaende - Math.max(zGel[0], zGel.at(-1))) + " Meter Gestein darüber" : "die Erde"}. ${de(maschinen)} Tunnelbohrmaschinen arbeiten sich durch, jede ${de(bau.tbm?.laenge || 0)} Meter lang.`],
    ["bauteile", bau.art === "element"
      ? `Jedes Element besteht aus ${bau.element.segmente} Segmenten mit ${de(bau.element.wand, 1)} Meter dicken Wänden und ${bau.kammern.length} Kammern: ${bau.kammern.map((k) => k.name).join(", ")}. Die Elemente liegen mit ${de(auf.sicherheit, 2)}-facher Sicherheit gegen Auftrieb fest.`
      : `Jeder Ring besteht aus ${bau.ring.steine} Tübbingen und einem Schlussstein, ${de(bau.ring.breite, 1)} Meter breit und mit ${bau.ring.bolzen} Bolzen verschraubt. Die Tübbinge sind ${de(q.t * 100)} Zentimeter dick und halten den Druck mit ${de(tueb.ausnutzung * 100)} Prozent Auslastung.`],
    ["ausbau", `Dann der Innenausbau, Stück für Stück: zuerst ${bau.innen.strasse ? "die Fahrbahn aus Asphalt und die Markierung" : "das Gleis auf einer Betonplatte"}, dann Kabel und Licht${bau.innen.luefter ? ", die Ventilatoren" : ""}${bau.innen.bahn ? ", die Oberleitung" : ""}, Hydranten und zuletzt die Notausgangstüren.`],
    ["innen", `Innen ${bau.innen.text}`],
    ["sicherheit", `Alle ${de(notAbstand)} Meter gibt es einen Notausgang mit grünem Licht und Brandschutztür, zusammen ${de(notausgaenge)}. ${bau.innen.lueftungSatz}`],
    ["fertig", `Bauzeit etwa ${de(Math.round(monate / 12 * 2) / 2, 1).replace(",0", "")} Jahre, Kosten rund ${de(kosten, kosten < 10 ? 1 : 0)} Milliarden Euro.`],
  ];
  const sprechen = S.map((x) => x[1]).join(" ");
  const schritte = S.map(([art, satz]) => ({ art, start: satz.slice(0, 22) }));

  const rund = (p, z) => [Math.round(p.lon * 1e6) / 1e6, Math.round(p.lat * 1e6) / 1e6, Math.round(z * 10) / 10];
  // Rampen an Land: Röhre läuft in Achsrichtung weiter, bis sie an der Oberfläche ankommt (neue Portale).
  const ex = (p, q, m) => { const d = abstand(p, q) || 1; return { lat: p.lat + ((p.lat - q.lat) * m) / d, lon: p.lon + ((p.lon - q.lon) * m) / d }; };
  const portA = rampe[0] > 30 ? ex(profil[0], profil[profil.length - 1], rampe[0]) : profil[0];
  const portB = rampe[1] > 30 ? ex(profil.at(-1), profil[0], rampe[1]) : profil.at(-1);
  const linie = [...(rampe[0] > 30 ? [rund(portA, zGel[0])] : []), ...profil.map((p, i) => rund(p, zAchse[i])), ...(rampe[1] > 30 ? [rund(portB, zGel.at(-1))] : [])];
  const kennzahlen = [
    { label: "Länge", wert: `${de(km, 1)} km` },
    ...(unterWasser ? [{ label: "Unter Wasser", wert: `${de(wasserLaenge / 1000, 1)} km` }, { label: "Wassertiefe max.", wert: `${de(maxWasserTiefe)} m${geschaetzt ? " (geschätzt)" : ""}` }] : []),
    tiefster < 0 ? { label: "Tiefste Stelle", wert: `${de(-tiefster)} m unter NN` } : { label: "Überdeckung max.", wert: `${de(ueberdeckungMax)} m` },
    { label: "Bauweise", wert: b.art === "absenk" ? "Absenktunnel" : b.art === "fels" ? "Felstunnel (TBM)" : "Schildvortrieb (TBM)" },
    { label: "Nutzung", wert: nutzWort },
    { label: "Steigung max.", wert: `${de(neigungMax * 1000, 1)} ‰ (erlaubt ${de(b.steigung * 1000, 1)} ‰)` },
    b.art === "absenk" ? { label: "Elemente", wert: `${de(elemente)} × ${q.element} m` } : { label: "Röhren", wert: `${q.roehren} × Ø ${de(q.d, 1)} m${q.service ? ` + Service Ø ${de(q.service, 1)} m` : ""}` },
    ...(maschinen ? [{ label: "Bohrmaschinen", wert: String(maschinen) }] : []),
    { label: "Notausgänge", wert: `${de(notausgaenge)} (alle ${de(notAbstand)} m)` },
    { label: "Aushub", wert: `${de(ausbruch / 1e6, 1)} Mio. m³` },
    { label: "Beton", wert: `${de(betonT / 1e6, 1)} Mio. t` },
    { label: "Bauzeit", wert: `ca. ${de(monate)} Monate` },
    { label: "Kosten", wert: `ca. ${de(kosten, 1)} Mrd. €` },
  ];
  statik.push({ titel: "Trasse", zeilen: [
    { label: "Überdeckung", wert: b.art === "absenk" ? "Graben im Meeresboden + 2 m Schutzschicht" : `mind. ${de(ueber)} m unter Meeresboden/Gelände` },
    { label: "Rampen an den Portalen", wert: `${de(rampe[0])} m / ${de(rampe[1])} m` },
    { label: "Tiefster Punkt bei", wert: `km ${de(s[iTief] / 1000, 1)}` },
    { label: "Lüftung", wert: b.nutzung === "bahn" ? "Kolbenwirkung der Züge + Servicetunnel mit Überdruck" : "Strahlventilatoren in der Decke, Rauchabsaugung alle 100 m" },
  ] });
  return {
    art: "tunnel", titel, ort: { name: `${nameA} – ${nameB}`, lat: (A.lat + B.lat) / 2, lon: (A.lon + B.lon) / 2 },
    karte: { lat: (A.lat + B.lat) / 2, lon: (A.lon + B.lon) / 2, achse: peilung(A, B), linie, gelaende: profil.map((p) => [Math.round(p.lon * 1e6) / 1e6, Math.round(p.lat * 1e6) / 1e6, Math.round(p.z * 10) / 10, p.meer ? 1 : 0]), portale: [{ lat: portA.lat, lon: portA.lon, name: nameA }, { lat: portB.lat, lon: portB.lon, name: nameB }], durchmesser: q.d ? q.d + 2 * q.t : q.hoehe, breite: q.breite || (q.roehren * (q.d + 2 * q.t) + (q.abstand || 0)), bauweise: b.art, elementLaenge: q.element || 0 },
    werte: { laenge, wasserLaenge, maxWasserTiefe, tiefster, druckBar, bauweise: b.art, nutzung: b.nutzung, monate, kosten, notausgaenge, maschinen, elemente, typName: titel, spannweite: Math.round(laenge) },
    bau, schritte, saetze: S.map(([art, satz]) => ({ art, satz })), kennzahlen, statik, skizze: skizzeTunnel({ profil, zAchse, b, q, nameA, nameB, maxWasserTiefe, unterWasser }), sprechen,
    quellen: [...quellen, "Richtwerte Fehmarnbelt, Eurotunnel, Gotthard-Basistunnel"],
  };
}

// ---------- Bauteile und Innenausbau ----------
/** Was wirklich verbaut wird: Absenkelement mit Kammern bzw. Tübbing-Ring, Bohrmaschine, Fahrbahnen, Licht, Notausgänge, Lüftung. */
export function bauteile(b, q, { notAbstand, laenge, elemente, maschinen }) {
  const strasse = b.nutzung === "strasse" || b.nutzung === "beides", bahn = b.nutzung === "bahn" || b.nutzung === "beides";
  const licht = strasse ? 12 : 25; // m zwischen LED-Leuchten (Straße dichter, Einfahrtsbereich noch heller)
  const luefter = strasse ? Math.max(2, Math.round(laenge / 120)) : 0; // Paare Strahlventilatoren
  const fahrstreifen = strasse ? 2 : 0;
  const innen = {
    strasse, bahn, fahrstreifen, streifenBreite: 3.5, seitenstreifen: strasse ? 1.0 : 0, gleise: bahn ? 1 : 0, spur: 1435,
    licht, leuchten: Math.round(laenge / licht) * (b.art === "absenk" ? (strasse ? 2 : 1) + (bahn ? 2 : 0) : q.roehren),
    notAbstand, luefter, oberleitung: bahn ? "25 kV, 50 Hz" : "", hydranten: Math.round(laenge / 125),
  };
  const teile = [];
  if (strasse) teile.push(`${fahrstreifen} Fahrstreifen je Richtung, je 3,5 Meter breit, mit Notgehweg`);
  if (bahn) teile.push("je Röhre ein Gleis mit Oberleitung");
  teile.push(`LED-Licht alle ${licht} Meter`);
  innen.text = `gibt es ${teile.join(", ")}, dazu Löschwasser-Hydranten alle 125 Meter.`;
  innen.lueftungSatz = strasse ? `In der Decke hängen ${de(luefter * 2)} Strahlventilatoren, im Brandfall saugen sie den Rauch ab.` : "Die Züge schieben die Luft wie ein Kolben vor sich her, der Servicetunnel hat Überdruck, damit kein Rauch hineinkommt.";
  if (b.art === "absenk") {
    // Reihenfolge wie beim Fehmarnbelt: Fluchtgalerie zwischen den Röhren, damit jede Seite eine Tür hineinhat
    const nord = { name: "Straße Richtung Nord", typ: "strasse", breite: 11.0 }, sued = { name: "Straße Richtung Süd", typ: "strasse", breite: 11.0 };
    const west = { name: "Gleis West", typ: "bahn", breite: 6.0 }, ost = { name: "Gleis Ost", typ: "bahn", breite: 6.0 };
    const galerie = { name: "Fluchtgalerie", typ: "galerie", breite: 1.9 };
    const kammern = strasse && bahn ? [nord, sued, galerie, west, ost] : strasse ? [nord, galerie, sued] : [west, galerie, ost];
    const wand = 1.0, innenBreite = kammern.reduce((a, k) => a + k.breite, 0);
    const breite = Math.max(q.breite, Math.round((innenBreite + wand * (kammern.length + 1)) * 10) / 10);
    const masse = Math.round((breite * q.hoehe * 0.36 * q.element * 2.5) / 100) * 100; // t
    // Fabrik: jedes Segment (24 m) wird in einer Halle an Land gegossen, dann zum Element zusammengespannt
    const segBeton = Math.round(breite * q.hoehe * 0.36 * 24);
    const fabrik = { segLaenge: 24, beton: segBeton, stahl: Math.round((segBeton * 0.14) * 10) / 10, schalungTage: 7, aushaerten: "3 Tage", proElement: Math.round(q.element / 24) };
    return { art: "element", kammern, element: { laenge: q.element, breite, hoehe: q.hoehe, wand, decke: 1.2, sohle: 1.3, segmente: Math.round(q.element / 24), masse, anzahl: elemente }, innen, fabrik };
  }
  const steine = q.d >= 12 ? 9 : 7;
  const ring = { d: q.d, t: q.t, breite: q.d >= 12 ? 2.0 : 1.8, steine, bolzen: (steine + 1) * 2 + (steine + 1) * 3, roehren: q.roehren, abstand: q.abstand || 30, service: q.service || 0 };
  ring.anzahl = Math.round(laenge / ring.breite) * q.roehren;
  const tbm = { durchmesser: Math.round((q.d + 2 * q.t + 0.3) * 10) / 10, laenge: b.art === "fels" ? 160 : 140, typ: b.art === "fels" ? "Hartgestein-TBM (Gripper)" : "Mixschild (Flüssigkeitsdruck an der Ortsbrust)", anzahl: maschinen };
  // Tübbing-Werk: Stahlform, Bewehrungskorb + Stahlfasern, Beton, nach ~6 Stunden ausschalen
  const steinVol = (Math.PI * ((q.d / 2 + q.t) ** 2 - (q.d / 2) ** 2) * ring.breite) / (steine + 1 / 3);
  const fabrik = { steinBeton: Math.round(steinVol * 10) / 10, steinMasse: Math.round(steinVol * 2.5 * 10) / 10, fasern: Math.round(steinVol * 40), stahl: Math.round(steinVol * 80), aushaerten: "6 Stunden" };
  fabrik.ringeProTag = Math.max(4, Math.round(18 / ring.breite) * q.roehren);
  return { art: "ring", ring, tbm, innen, fabrik };
}

// ---------- Skizze: Längsschnitt + Querschnitt ----------
export function skizzeTunnel({ profil, zAchse, b, q, nameA, nameB, maxWasserTiefe, unterWasser }) {
  const W = 960, H = 420, L0 = 60, R0 = 20, T0 = 50, B0 = 70;
  const s = profil.map((p) => p.s), Lm = s.at(-1) || 1;
  const zs = [...profil.map((p) => p.z), ...zAchse];
  const zMax = Math.max(20, ...zs) + 10, zMin = Math.min(...zs) - 25;
  const X = (v) => L0 + (v / Lm) * (W - L0 - R0), Y = (z) => T0 + ((zMax - z) / (zMax - zMin)) * (H - T0 - B0);
  const boden = profil.map((p) => `${X(p.s).toFixed(1)},${Y(p.z).toFixed(1)}`).join(" ");
  const wasser = [];
  let lauf = null;
  profil.forEach((p, i) => { if (p.meer) { lauf ??= []; lauf.push(p); } if ((!p.meer || i === profil.length - 1) && lauf) { wasser.push(lauf); lauf = null; } });
  const wasserPoly = wasser.map((w) => `<polygon points="${X(w[0].s).toFixed(1)},${Y(0).toFixed(1)} ${w.map((p) => `${X(p.s).toFixed(1)},${Y(p.z).toFixed(1)}`).join(" ")} ${X(w.at(-1).s).toFixed(1)},${Y(0).toFixed(1)}" fill="#1d6fb8" fill-opacity=".55"/>`).join("");
  const achse = zAchse.map((z, i) => `${X(s[i]).toFixed(1)},${Y(z).toFixed(1)}`).join(" ");
  const iTief = zAchse.indexOf(Math.min(...zAchse));
  const raster = [0, 0.25, 0.5, 0.75, 1].map((f) => `<line x1="${X(f * Lm)}" y1="${T0}" x2="${X(f * Lm)}" y2="${H - B0}" stroke="#ffffff" stroke-opacity=".08"/><text x="${X(f * Lm)}" y="${H - B0 + 16}" fill="#9aa4b2" font-size="11" text-anchor="middle">${de((f * Lm) / 1000, 1)} km</text>`).join("");
  const tiefen = [0, Math.round(zMin / 2 / 10) * 10, Math.round(zMin / 10) * 10].filter((v, i, a) => a.indexOf(v) === i).map((z) => `<text x="${L0 - 6}" y="${Y(z) + 4}" fill="#9aa4b2" font-size="11" text-anchor="end">${de(z)} m</text><line x1="${L0}" y1="${Y(z)}" x2="${W - R0}" y2="${Y(z)}" stroke="#fff" stroke-opacity=".06"/>`).join("");
  // Querschnitt rechts oben
  const qx = W - 190, qy = T0 + 8;
  let quer;
  if (b.art === "absenk") {
    const f = 150 / q.breite;
    quer = `<rect x="${qx}" y="${qy}" width="${q.breite * f}" height="${q.hoehe * f}" fill="#8a8f98" stroke="#ffb15a"/>`
      + [[0.6, 11], [12.2, 11], [23.4, 6.5], [30.6, 5], [36.2, 5.4]].map(([x, w]) => `<rect x="${qx + x * f}" y="${qy + 0.8 * f}" width="${w * f}" height="${(q.hoehe - 1.6) * f}" fill="#141820"/>`).join("")
      + `<text x="${qx}" y="${qy + q.hoehe * f + 14}" fill="#cfd6df" font-size="11">Querschnitt ${de(q.breite, 1)} × ${de(q.hoehe, 1)} m: 2 Straßen, 2 Gleise, Fluchtgang</text>`;
  } else {
    const f = 130 / (q.roehren * (q.d + 2 * q.t) + (q.service ? q.service : 0) + 10);
    const r = ((q.d + 2 * q.t) / 2) * f;
    const kreise = [qx + r, qx + 2 * r + (q.service ? q.service * f + 10 : 8) + r];
    quer = kreise.map((cx) => `<circle cx="${cx}" cy="${qy + r}" r="${r}" fill="#141820" stroke="#ffb15a" stroke-width="${Math.max(2, q.t * f)}"/>`).join("")
      + (q.service ? `<circle cx="${qx + 2 * r + (q.service * f) / 2 + 5}" cy="${qy + r}" r="${(q.service * f) / 2}" fill="#141820" stroke="#ffd23a" stroke-width="2"/>` : "")
      + `<text x="${qx}" y="${qy + 2 * r + 16}" fill="#cfd6df" font-size="11">${q.roehren} Röhren Ø ${de(q.d, 1)} m${q.service ? ` + Service Ø ${de(q.service, 1)} m` : ""}, Tübbing ${de(q.t * 100)} cm</text>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="system-ui, sans-serif">
<rect width="${W}" height="${H}" fill="#0b0f16"/>
<text x="${L0}" y="28" fill="#ffb15a" font-size="16" font-weight="700">Längsschnitt ${esc(nameA)} → ${esc(nameB)}</text>
${raster}${tiefen}
<polygon points="${X(0)},${H - B0} ${boden} ${X(Lm)},${H - B0}" fill="#5b4632"/>
${wasserPoly}
<line x1="${L0}" y1="${Y(0)}" x2="${W - R0}" y2="${Y(0)}" stroke="#7fd8ff" stroke-dasharray="6 4" stroke-width="1.2"/>
<text x="${W - R0}" y="${Y(0) - 5}" fill="#7fd8ff" font-size="11" text-anchor="end">Meeresspiegel</text>
<polyline points="${achse}" fill="none" stroke="#ff8a1e" stroke-width="5" stroke-linejoin="round"/>
<circle cx="${X(s[iTief])}" cy="${Y(zAchse[iTief])}" r="5" fill="#ff5a4a"/>
<text x="${X(s[iTief])}" y="${Y(zAchse[iTief]) + 20}" fill="#ffd0c8" font-size="12" text-anchor="middle">tiefste Stelle ${de(-zAchse[iTief])} m${unterWasser ? ` · Meer bis ${de(maxWasserTiefe)} m` : ""}</text>
<text x="${L0}" y="${Y(profil[0].z) - 10}" fill="#fff" font-size="12">${esc(nameA)}</text>
<text x="${W - R0}" y="${Y(profil.at(-1).z) - 10}" fill="#fff" font-size="12" text-anchor="end">${esc(nameB)}</text>
${quer}
<text x="${L0}" y="${H - 18}" fill="#9aa4b2" font-size="11">${esc(b.quer.name)} · Höhen überhöht dargestellt</text>
</svg>`;
}
const esc = (s) => String(s || "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
