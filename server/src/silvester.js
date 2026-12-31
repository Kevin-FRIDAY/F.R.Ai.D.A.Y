// Silvester-Modus (v18.4.0) – Server-Teil: Sprache ohne Claude + Live-Bilder aus der Zeitzone, die gerade Neujahr feiert.
// Kevin (31.12.2026): „zeig mir, wo gerade Neujahr ist" → Globus fliegt hin und zeigt Live-Kameras/Live-Streams von dort,
// damit er das Feuerwerk sehen kann. Quellen: öffentliche Verkehrskameras (livecams.js, nur wo es welche gibt) und
// öffentliche YouTube-Live-Streams („<Stadt> New Year fireworks live").
import { naheBei, fuerBrowser, laden as camsLaden } from "./livecams.js";
import { ytLive } from "./lagezentrum.js";

// gleiche Tabelle wie dashboard/silvester.js: [UTC-Versatz, [[Stadt, Breite, Länge]]]
export const ZONEN = [
  [14, [["Kiritimati", 1.87, -157.4]]],
  [13, [["Auckland", -36.85, 174.76], ["Tonga", -21.14, -175.2], ["Samoa", -13.83, -171.76]]],
  [12.75, [["Chatham-Inseln", -43.95, -176.55]]],
  [12, [["Fidschi", -18.14, 178.44], ["Kamtschatka", 53.02, 158.65], ["Marshallinseln", 7.09, 171.38]]],
  [11, [["Sydney", -33.87, 151.21], ["Melbourne", -37.81, 144.96], ["Magadan", 59.56, 150.8], ["Salomonen", -9.43, 159.95]]],
  [10.5, [["Adelaide", -34.93, 138.6]]],
  [10, [["Brisbane", -27.47, 153.03], ["Wladiwostok", 43.12, 131.89], ["Guam", 13.44, 144.79], ["Port Moresby", -9.44, 147.18]]],
  [9.5, [["Darwin", -12.46, 130.84]]],
  [9, [["Tokio", 35.68, 139.69], ["Seoul", 37.57, 126.98], ["Pjöngjang", 39.04, 125.76]]],
  [8.75, [["Eucla", -31.68, 128.88]]],
  [8, [["Peking", 39.9, 116.41], ["Shanghai", 31.23, 121.47], ["Singapur", 1.35, 103.82], ["Perth", -31.95, 115.86], ["Manila", 14.6, 120.98], ["Hongkong", 22.32, 114.17]]],
  [7, [["Bangkok", 13.76, 100.5], ["Jakarta", -6.21, 106.85], ["Hanoi", 21.03, 105.85], ["Nowosibirsk", 55.01, 82.93]]],
  [6.5, [["Rangun", 16.87, 96.2]]],
  [6, [["Dhaka", 23.81, 90.41], ["Almaty", 43.24, 76.89]]],
  [5.75, [["Kathmandu", 27.72, 85.32]]],
  [5.5, [["Neu-Delhi", 28.61, 77.21], ["Mumbai", 19.08, 72.88], ["Colombo", 6.93, 79.86]]],
  [5, [["Karatschi", 24.86, 67.0], ["Taschkent", 41.3, 69.24], ["Malediven", 4.18, 73.51]]],
  [4.5, [["Kabul", 34.56, 69.21]]],
  [4, [["Dubai", 25.2, 55.27], ["Baku", 40.41, 49.87], ["Mauritius", -20.16, 57.5]]],
  [3.5, [["Teheran", 35.69, 51.39]]],
  [3, [["Moskau", 55.76, 37.62], ["Istanbul", 41.01, 28.98], ["Riad", 24.71, 46.68], ["Nairobi", -1.29, 36.82], ["Bagdad", 33.31, 44.36]]],
  [2, [["Kairo", 30.04, 31.24], ["Athen", 37.98, 23.73], ["Kiew", 50.45, 30.52], ["Helsinki", 60.17, 24.94], ["Johannesburg", -26.2, 28.05], ["Jerusalem", 31.77, 35.21]]],
  [1, [["Berlin", 52.52, 13.4], ["Paris", 48.86, 2.35], ["Rom", 41.9, 12.5], ["Madrid", 40.42, -3.7], ["Wien", 48.21, 16.37], ["Lagos", 6.52, 3.38], ["Stockholm", 59.33, 18.07]]],
  [0, [["London", 51.51, -0.13], ["Lissabon", 38.72, -9.14], ["Dublin", 53.35, -6.26], ["Accra", 5.6, -0.19], ["Reykjavík", 64.15, -21.94]]],
  [-1, [["Azoren", 37.74, -25.67], ["Kap Verde", 14.93, -23.51]]],
  [-2, [["Fernando de Noronha", -3.85, -32.42], ["Südgeorgien", -54.28, -36.51]]],
  [-3, [["Rio de Janeiro", -22.91, -43.17], ["São Paulo", -23.55, -46.63], ["Buenos Aires", -34.6, -58.38], ["Santiago de Chile", -33.45, -70.67]]],
  [-3.5, [["St. John's", 47.56, -52.71]]],
  [-4, [["Caracas", 10.48, -66.9], ["Halifax", 44.65, -63.58], ["La Paz", -16.5, -68.15], ["Puerto Rico", 18.47, -66.11]]],
  [-5, [["New York", 40.71, -74.01], ["Toronto", 43.65, -79.38], ["Miami", 25.76, -80.19], ["Bogotá", 4.71, -74.07], ["Lima", -12.05, -77.04], ["Havanna", 23.11, -82.37]]],
  [-6, [["Chicago", 41.88, -87.63], ["Mexiko-Stadt", 19.43, -99.13], ["Houston", 29.76, -95.37], ["Guatemala", 14.63, -90.51]]],
  [-7, [["Denver", 39.74, -104.99], ["Phoenix", 33.45, -112.07], ["Calgary", 51.05, -114.07]]],
  [-8, [["Los Angeles", 34.05, -118.24], ["San Francisco", 37.77, -122.42], ["Vancouver", 49.28, -123.12], ["Seattle", 47.61, -122.33]]],
  [-9, [["Anchorage", 61.22, -149.9]]],
  [-9.5, [["Marquesas", -9.0, -139.5]]],
  [-10, [["Honolulu", 21.31, -157.86], ["Tahiti", -17.65, -149.43]]],
  [-11, [["Amerikanisch-Samoa", -14.28, -170.7], ["Niue", -19.05, -169.87]]],
  [-12, [["Baker-Insel", 0.19, -176.48]]],
];

// Englische Namen für die YouTube-Suche (dort heißen die Streams meist englisch)
const EN = { Tokio: "Tokyo", Peking: "Beijing", Singapur: "Singapore", Moskau: "Moscow", Kairo: "Cairo", Athen: "Athens", Kiew: "Kyiv",
  Rom: "Rome", Wien: "Vienna", Lissabon: "Lisbon", "Neu-Delhi": "New Delhi", Karatschi: "Karachi", Riad: "Riyadh", Teheran: "Tehran",
  Rangun: "Yangon", Hongkong: "Hong Kong", "Mexiko-Stadt": "Mexico City", Havanna: "Havana", Azoren: "Azores", Marquesas: "Marquesas",
  "Amerikanisch-Samoa": "American Samoa", Fidschi: "Fiji", Taschkent: "Tashkent", Pjöngjang: "Pyongyang", Bagdad: "Baghdad", Wladiwostok: "Vladivostok" };

const neuesJahr = (ms) => { const d = new Date(ms); return d.getMonth() === 11 ? d.getFullYear() + 1 : d.getFullYear(); };
/** Die Zone, in der zuletzt Mitternacht war (innerhalb 90 Minuten), sonst die nächste. */
export function aktuelleZone(ms = Date.now()) {
  const J = neuesJahr(ms), basis = Date.UTC(J, 0, 1);
  const w = ZONEN.map(([off, staedte]) => ({ off, staedte, alter: ms - (basis - off * 3600e3) }));
  const gerade = w.filter((z) => z.alter >= 0 && z.alter < 90 * 60000).sort((a, b) => a.alter - b.alter)[0];
  const naechste = w.filter((z) => z.alter < 0).sort((a, b) => b.alter - a.alter)[0];
  return { gerade: gerade || null, naechste: naechste || null, jahr: J };
}

const cache = new Map(); // off → { at, daten }
/** Live-Bilder für eine Zone: Verkehrskameras in der Nähe der Städte + YouTube-Live-Streams. */
export async function liveFuerZone(off) {
  const zone = ZONEN.find(([o]) => o === off);
  if (!zone) return null;
  const c = cache.get(off);
  if (c && Date.now() - c.at < 10 * 60000) return c.daten;
  const [, staedte] = zone;
  try { await camsLaden(); } catch { /* ohne Kameras weiter */ }
  const kameras = [], gesehen = new Set();
  for (const [name, lat, lon] of staedte) {
    for (const { k, km } of naheBei(lat, lon, 400, 3)) {
      if (gesehen.has(k.id)) continue;
      gesehen.add(k.id);
      kameras.push({ ...fuerBrowser(k), stadt: name, km });
    }
  }
  const suchen = staedte.slice(0, 3).map(([name]) => ytLive(`${EN[name] || name} New Year fireworks live`, 2).then((ids) => ids.map((id) => ({ id, stadt: name }))));
  const videos = [], vg = new Set();
  for (const liste of await Promise.all(suchen)) for (const v of liste) if (!vg.has(v.id)) { vg.add(v.id); videos.push(v); }
  const daten = { off, staedte: staedte.map(([n, lat, lon]) => ({ name: n, lat, lon })), kameras: kameras.slice(0, 8), videos: videos.slice(0, 6) };
  cache.set(off, { at: Date.now(), daten });
  return daten;
}

export function silvesterRouten(app, asyncRoute) {
  app.get("/api/silvester/live", asyncRoute(async (req, res) => {
    let off = Number(req.query.off);
    if (!Number.isFinite(off)) { const z = aktuelleZone(); off = (z.gerade || z.naechste)?.off ?? 1; }
    const d = await liveFuerZone(off);
    if (!d) return res.status(404).json({ fehler: "Zeitzone unbekannt" });
    res.json(d);
  }));
}

// ---------------------------------------------------------------- Sprache (ohne Claude)
export function quickCommand(text, opts = {}) {
  const t = String(text || "").toLowerCase().replace(/[„“”"'!?.,:;-]/g, " ").replace(/\s+/g, " ").trim()
    .replace(/^(?:hey |hallo |hi |ok |okay )?(?:friday|freitag|fraiday)(?: |$)/, "").trim()
    .replace(/^(?:bitte |kannst du (?:mir )?(?:bitte )?|könntest du (?:mir )?(?:bitte )?)/, "").trim();
  // „nächster Stream“ – nur an Silvester/Neujahr, sonst gehört „nächstes Video“ anderen Funktionen
  const d0 = opts.jetzt ? new Date(opts.jetzt) : new Date();
  const festtag = (d0.getMonth() === 11 && d0.getDate() === 31) || (d0.getMonth() === 0 && d0.getDate() === 1);
  if (festtag && /^(?:zeig mir )?(?:den |das |die )?(?:nächste[nrs]?|naechste[nrs]?|andere[nrs]?) (?:stream|livestream|live stream|feuerwerk|neujahrs ?stream)$/.test(t)) {
    return { answer: "Hier ist der nächste, Boss.", actions: ["silvester_weiter"] };
  }
  const fest = /(?:silvester|neujahr|neues jahr|neue jahr|jahreswechsel|feuerwerk)/.test(t);
  // „zeig mir, wo gerade Neujahr ist“, „Live-Kameras vom Feuerwerk“, „Silvester auf dem Globus“
  if (fest && /(?:globus|welt|weltkarte|zeitzone|wo (?:ist|sind|feiern|gerade|jetzt|schon)|wer feiert|live|kamera|cam|stream|zeig)/.test(t)) {
    const z = aktuelleZone(opts.jetzt ? new Date(opts.jetzt).getTime() : Date.now());
    const namen = (zone) => zone.staedte.slice(0, 2).map((s) => s[0]).join(" und ");
    let answer;
    if (z.gerade) answer = `Gerade feiern ${namen(z.gerade)} Neujahr, Boss. Ich fliege hin und zeige dir die Live-Bilder von dort.`;
    else if (z.naechste) answer = `Als Nächstes feiern ${namen(z.naechste)} Neujahr, Boss. Ich zeige dir schon mal die Live-Bilder von dort.`;
    else answer = `Die ganze Welt ist schon in ${z.jahr} angekommen, Boss.`;
    return { answer, actions: ["silvester_globus", "silvester_live"] };
  }
  if (/^(?:wie (?:lange|lang|viel zeit|viele (?:minuten|stunden|sekunden))|wann ist) (?:noch |ist es noch |haben wir noch |dauert es noch )?(?:noch )?(?:bis )?(?:zu |zum )?(?:silvester|neujahr|mitternacht|zum neuen jahr|ins neue jahr|das neue jahr|(?:20\d\d))(?: noch)?$/.test(t)) {
    const d = opts.jetzt ? new Date(opts.jetzt) : new Date();
    const J = d.getMonth() === 11 ? d.getFullYear() + 1 : d.getFullYear();
    const rest = new Date(J, 0, 1).getTime() - d.getTime();
    if (d.getMonth() === 11 && d.getDate() === 31 && rest > 0) {
      const m = Math.ceil(rest / 60000), h = Math.floor(m / 60), r = m % 60;
      const zeit = h ? `${h} ${h === 1 ? "Stunde" : "Stunden"}${r ? ` und ${r} ${r === 1 ? "Minute" : "Minuten"}` : ""}` : `${m} ${m === 1 ? "Minute" : "Minuten"}`;
      return { answer: `Noch ${zeit} bis ${J}, Boss. Um Mitternacht zähle ich laut mit dir runter.`, actions: [] };
    }
  }
  return null;
}
