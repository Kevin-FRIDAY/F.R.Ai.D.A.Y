// Friday Vision – die Start-Show (v14.9.0)
// „Friday, start Friday“ / „Friday, starte Friday Vision“: Friday fliegt erst durchs Lagezentrum
// (Top-Meldungen, Deutschland, USA, Ukraine, Russland, Nahost, China) und liest die wichtigsten
// Meldungen vor. Danach öffnet sie Traden und erzählt, wie der Markt steht: Kontostand, Plus/Minus,
// Einschätzung, was sie gekauft hat und was nicht (mit Grund). Ganz ohne Claude-Guthaben.
// Wichtig: Der Markt-Teil liest nur. Hier wird nie ein Auftrag gesendet oder am Handel etwas geändert.
// Die Kamera-Funktion heißt weiter „Friday Vision“ im Kamera-Reiter: „öffne Friday Vision“ = Kamera,
// „starte Friday Vision“ = diese Show.
import { COUNTRIES, getCountryNews, parseRss } from "./lagezentrum.js";
import { schlagzeilenDetail } from "./weltgespraech.js";
import { meldungSatz } from "./meldung-detail.js";
import { entdoppeln } from "./quellen.js";
import { imLand } from "./landname.js";

// Reihenfolge des Rundflugs. Kevin: „Top-Meldungen, Deutschland, USA, Ukraine und sowas“.
export const STATIONEN = [
  { id: "276", kurz: "Deutschland" },
  { id: "840", kurz: "USA" },
  { id: "804", kurz: "Ukraine" },
  { id: "643", kurz: "Russland" },
  { id: "376", kurz: "Nahost", sprich: "im Nahen Osten, in Israel" },
  { id: "156", kurz: "China" },
];
const PRO_LAND = 2;
const TOP_ANZAHL = 3;
const AKTIV_MS = 20 * 60 * 1000;
const aktiv = new Map(); // Kanal -> bis wann die Show läuft (damit „weiter“/„stopp“ hier landen)

// ---------- Top-Meldungen (Google News, Schlagzeilen Deutschland) ----------
let topCache = null;
async function topMeldungen() {
  if (topCache && Date.now() - topCache.at < 10 * 60 * 1000) return topCache.items;
  const url = `${process.env.FRIDAY_TEST_NEWS || "https://news.google.com"}/rss?hl=de&gl=DE&ceid=DE:de`;
  try {
    const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 F.R.Ai.D.A.Y" }, signal: AbortSignal.timeout(12000) });
    if (!res.ok) throw new Error(`Google News ${res.status}`);
    const items = entdoppeln(parseRss(await res.text())).slice(0, 20);
    topCache = { at: Date.now(), items };
    return items;
  } catch (e) {
    if (topCache) return topCache.items;
    throw e;
  }
}

const schluessel = (t) => String(t || "").toLowerCase().replace(/[^a-zäöüß0-9 ]/g, "").split(" ").filter((w) => w.length > 3).slice(0, 5).join(" ");
const zahlWort = (n) => ["keine", "eine", "zwei", "drei", "vier"][n] || String(n);

/** Baut die Stationen des Rundflugs. holeLand/holeTop sind austauschbar (Tests ohne Netz). */
export async function lageDaten({ holeLand = getCountryNews, holeTop = topMeldungen, now = Date.now() } = {}) {
  const schon = new Set();
  const nimm = (liste) => { const out = liste.filter((x) => !schon.has(schluessel(x.titel))); for (const x of out) schon.add(schluessel(x.titel)); return out; };
  const [topRoh, ...landRoh] = await Promise.all([
    holeTop().then((items) => ({ items, fehler: false })).catch(() => ({ items: [], fehler: true })),
    ...STATIONEN.map((s) => {
      const c = COUNTRIES.find((x) => x.id === s.id);
      return c ? holeLand(c).then((r) => ({ items: r?.items || [], fehler: false })).catch(() => ({ items: [], fehler: true })) : Promise.resolve({ items: [], fehler: true });
    }),
  ]);
  const stationen = [];
  // 1) Top-Meldungen: der Globus zeigt die ganze Welt.
  const top = nimm(schlagzeilenDetail(topRoh.items.map((x) => ({ ...x, bezug: true })), 8, now)).slice(0, TOP_ANZAHL);
  stationen.push({
    id: "top", name: "Top-Meldungen", kurz: "Top", flag: "🌍", lon: 10, lat: 25, welt: true,
    schlagzeilen: top.map((x) => ({ titel: x.titel, link: x.link })),
    text: top.length
      ? `Zuerst die Top-Meldungen. ${top.map((x) => x.satz).join(". ")}.`
      : "Die Top-Meldungen kann ich gerade nicht abrufen. Ich fliege direkt zu den Ländern.",
  });
  // 2) Die Länder.
  STATIONEN.forEach((s, k) => {
    const c = COUNTRIES.find((x) => x.id === s.id);
    if (!c) return;
    const { items, fehler } = landRoh[k];
    const meld = nimm(schlagzeilenDetail(items, 10, now)).slice(0, PRO_LAND);
    const ort = `Ich bin jetzt ${s.sprich || imLand(c)}.`;
    const text = meld.length
      ? `${ort} ${meld.length === 1 ? "Die wichtigste Meldung" : `Die ${zahlWort(meld.length)} wichtigsten Meldungen`}: ${meld.map((x) => x.satz).join(". ")}.`
      : `${ort} ${fehler ? "Die Nachrichten von dort kann ich gerade nicht abrufen." : "Aus den letzten 24 Stunden gibt es keine großen Meldungen."}`;
    stationen.push({ id: c.id, name: s.kurz, kurz: s.kurz, flag: c.flag || "", lon: c.lon, lat: c.lat,
      schlagzeilen: meld.map((x) => ({ titel: x.titel, link: x.link })), text });
  });
  return { stand: new Date(now).toISOString(), stationen };
}

// ---------- Markt (nur lesen) ----------
const de = (v, d = 2) => Number(v || 0).toLocaleString("de-DE", { minimumFractionDigits: d, maximumFractionDigits: d });
const euro = (v) => `${de(Math.abs(v))} Euro`;
const kurz = (s) => String(s || "").replace(/-EUR$/, "");
const zahl = (x) => (Number.isFinite(Number(x)) ? Number(x) : null);
const tagBerlin = (t) => new Date(t).toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });
const uhrBerlin = (t) => new Date(t).toLocaleTimeString("de-DE", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" });
const wann = (t, now) => {
  const z = Date.parse(t);
  if (!Number.isFinite(z)) return "";
  if (tagBerlin(z) === tagBerlin(now)) return `heute um ${uhrBerlin(z)}`;
  if (tagBerlin(z) === tagBerlin(now - 86400000)) return `gestern um ${uhrBerlin(z)}`;
  return `am ${new Date(z).toLocaleDateString("de-DE", { timeZone: "Europe/Berlin", day: "numeric", month: "long" })}`;
};
const plusMinus = (v) => (v > 0.005 ? "plus" : v < -0.005 ? "minus" : "neutral");
const vorzeichen = (v) => `${v > 0.005 ? "+" : v < -0.005 ? "−" : "±"}${de(Math.abs(v))} €`;
const prozentText = (v) => `${v >= 0 ? "plus" : "minus"} ${de(Math.abs(v), 1)} Prozent`;
const prozentZeile = (v) => `${v >= 0 ? "+" : "−"}${de(Math.abs(v), 1)} %`;

/**
 * Macht aus dem Status des Handels-Bots (revxBotStatus) die Kapitel für die Show.
 * Jedes Kapitel: { id, titel, wert, ton: plus|minus|neutral, zeilen: [..], text } – text wird vorgelesen.
 */
export function marktKapitel(status = {}, now = Date.now()) {
  const lage = status.lage || {};
  const kurse = status.kurse || [];
  const positionen = status.positions || [];
  const plaene = lage.positionen || [];
  const trades = [...(status.trades || [])].sort((a, b) => String(b.zeit || "").localeCompare(String(a.zeit || ""))); // neueste zuerst
  const frei = Number(status.einsatz || 0);
  const guthaben = Number(status.guthaben || 0);
  const kapitel = [];
  if (!kurse.length && !positionen.length && !trades.length) {
    return { ok: false, kapitel: [{ id: "stand", titel: "Markt", wert: "keine Daten", ton: "neutral", zeilen: ["Revolut X antwortet gerade nicht"],
      text: "Beim Markt bekomme ich gerade keine Daten von Revolut X. Ich versuche es gleich wieder." }] };
  }

  // 1) Stand: freies Geld + Wert der offenen Positionen
  const pos = positionen.map((p) => {
    const plan = plaene.find((x) => x.symbol === p.symbol) || {};
    const q = kurse.find((k) => k.symbol === p.symbol);
    const kurs = zahl(plan.kurs) || zahl(q?.bid) || zahl(q?.mid) || zahl(p.einstieg) || 0;
    const wert = Number(p.menge || 0) * kurs;
    const einsatz = Number(p.einsatz || 0) || Number(p.menge || 0) * Number(p.einstieg || 0);
    return { symbol: p.symbol, wert, einsatz, pnl: wert - einsatz, pnlProzent: einsatz ? (wert / einsatz - 1) * 100 : null };
  });
  const posWert = pos.reduce((s, p) => s + p.wert, 0);
  const stand = frei + posWert;
  kapitel.push({
    id: "stand", titel: "Stand", wert: `${de(stand)} €`, ton: "neutral",
    zeilen: [`Frei ${de(frei)} €`, `${pos.length} ${pos.length === 1 ? "Position" : "Positionen"} · ${de(posWert)} €`, ...(guthaben > 0.005 ? [`Gesichert ${de(guthaben)} €`] : [])],
    text: `Jetzt der Markt. Dein Handelskonto steht bei ${euro(stand)}: ${euro(frei)} sind frei${pos.length ? `, ${euro(posWert)} stecken in ${pos.length === 1 ? "einer Position" : `${pos.length} Positionen`}` : ", gerade ist nichts investiert"}.${guthaben > 0.005 ? ` Dazu kommen ${euro(guthaben)} gesicherte Gewinne.` : ""}`,
  });

  // 2) Plus/Minus: offene Positionen (noch nicht verkauft) + heute verkauft + gesamt
  const offenPnl = pos.reduce((s, p) => s + p.pnl, 0);
  const heute = tagBerlin(now);
  const netto = (t) => Number(Number.isFinite(Number(t.pnlNetto)) ? t.pnlNetto : t.pnl || 0);
  const verkaeufeHeute = trades.filter((t) => t.art === "Verkauf" && Number.isFinite(Number(t.pnl)) && tagBerlin(t.zeit) === heute);
  const heutePnl = verkaeufeHeute.reduce((s, t) => s + netto(t), 0);
  const gesamt = zahl(status.kennzahlen?.ergebnisNetto);
  const pmText = [];
  if (pos.length) pmText.push(`Die offenen Positionen liegen zusammen bei ${offenPnl >= 0 ? "plus" : "minus"} ${euro(offenPnl)}`);
  else pmText.push("Offene Positionen habe ich gerade keine");
  if (verkaeufeHeute.length) pmText.push(`heute habe ich ${verkaeufeHeute.length === 1 ? "einmal" : `${verkaeufeHeute.length} mal`} verkauft, mit ${heutePnl >= 0 ? "plus" : "minus"} ${euro(heutePnl)} nach Gebühren`);
  if (gesamt != null && (status.kennzahlen?.verkaeufe || 0) > 0) pmText.push(`seit Beginn stehe ich bei ${gesamt >= 0 ? "plus" : "minus"} ${euro(gesamt)}`);
  const pmHaupt = pos.length ? offenPnl : verkaeufeHeute.length ? heutePnl : gesamt ?? 0;
  kapitel.push({
    id: "plusminus", titel: "Plus / Minus", wert: vorzeichen(pmHaupt), ton: plusMinus(pmHaupt),
    zeilen: [
      ...(pos.length ? [`Offen ${vorzeichen(offenPnl)}`] : []),
      ...(verkaeufeHeute.length ? [`Heute verkauft ${vorzeichen(heutePnl)}`] : []),
      ...(gesamt != null && (status.kennzahlen?.verkaeufe || 0) > 0 ? [`Gesamt ${vorzeichen(gesamt)}`] : []),
      ...pos.slice(0, 3).map((p) => `${kurz(p.symbol)} ${p.pnlProzent == null ? "" : prozentZeile(p.pnlProzent)}`),
    ],
    text: `${pmText.join(", ")}.`,
  });

  // 3) Einschätzung
  const st = lage.stimmung || {};
  const g = (lage.gewinner || [])[0], v = (lage.verlierer || [])[0];
  const kand = lage.kandidaten || [];
  let fazit;
  if (kand.length && st.stufe >= 0) fazit = "Es gibt gerade Chancen, aber nur kleine Schritte.";
  else if (kand.length) fazit = "Einzelne Münzen laufen gut, der Rest ist schwach. Ich bleibe vorsichtig.";
  else if (st.stufe < 0) fazit = "Ich halte mich zurück und warte auf bessere Signale.";
  else fazit = "Ruhiger Markt. Ich warte auf ein klares Signal.";
  const einText = st.maerkte
    ? `Meine Einschätzung: Die Stimmung ist ${st.wort}. Von ${st.maerkte} Kryptomärkten steigen ${st.steigend}, ${st.fallend} fallen${st.median24 != null ? `, im Mittel ${prozentText(st.median24)} in 24 Stunden` : ""}.${g && g.wert > 0 ? ` Am stärksten ist ${kurz(g.symbol)} mit ${prozentText(g.wert)}${v && v.wert < 0 ? `, am schwächsten ${kurz(v.symbol)} mit ${prozentText(v.wert)}` : ""}.` : ""} ${fazit}`
    : "Für eine Einschätzung fehlen mir gerade die Kurse.";
  kapitel.push({
    id: "einschaetzung", titel: "Einschätzung", wert: st.wort ? st.wort[0].toUpperCase() + st.wort.slice(1) : "unklar", ton: st.stufe > 0 ? "plus" : st.stufe < 0 ? "minus" : "neutral",
    zeilen: [
      ...(st.maerkte ? [`${st.steigend} ↑ · ${st.fallend} ↓ von ${st.maerkte}`] : []),
      ...(g && g.wert > 0 ? [`Top ${kurz(g.symbol)} ${prozentZeile(g.wert)}`] : []),
      ...(v && v.wert < 0 ? [`Flop ${kurz(v.symbol)} ${prozentZeile(v.wert)}`] : []),
    ],
    text: einText,
  });

  // 4) Gekauft (letzte 24 Std., sonst der letzte Kauf)
  const kaeufe = trades.filter((t) => t.art === "Kauf");
  const frisch = kaeufe.filter((t) => now - Date.parse(t.zeit) < 24 * 3600000).slice(0, 3);
  let kaufText;
  if (frisch.length) {
    kaufText = `Gekauft habe ich in den letzten 24 Stunden ${frisch.map((t) => `${kurz(t.symbol)} für ${euro(Number(t.betrag || 0))} ${wann(t.zeit, now)}`).join(", ")}.`;
  } else if (kaeufe[0]) {
    kaufText = `In den letzten 24 Stunden habe ich nichts gekauft. Zuletzt war es ${kurz(kaeufe[0].symbol)} ${wann(kaeufe[0].zeit, now)}.`;
  } else kaufText = "Gekauft habe ich bisher noch nichts.";
  if (pos.length) kaufText += ` Gerade halte ich ${pos.map((p) => kurz(p.symbol)).join(", ")}.`;
  kapitel.push({
    id: "gekauft", titel: "Gekauft", wert: frisch.length ? `${frisch.length}× in 24 Std.` : "nichts neu", ton: frisch.length ? "plus" : "neutral",
    zeilen: frisch.length ? frisch.map((t) => `${kurz(t.symbol)} · ${de(Number(t.betrag || 0))} € · ${uhrBerlin(Date.parse(t.zeit))}`)
      : kaeufe[0] ? [`Zuletzt ${kurz(kaeufe[0].symbol)}`] : ["Noch keine Käufe"],
    text: kaufText,
  });

  // 5) Nicht gekauft – und warum
  const knapp = lage.knapp || [];
  const gr = (lage.gruende || [])[0];
  const nicht = [];
  if (kand.length) {
    let warum = "";
    if (status.pending) warum = "weil ein Auftrag noch geprüft werden muss";
    else if (!status.an) warum = "weil der Autohandel aus ist, ich schaue nur zu";
    else if (positionen.length >= 7) warum = "weil alle sieben Plätze belegt sind";
    else if (frei <= 3) warum = "weil kein freies Geld mehr da ist";
    if (warum) nicht.push(`${kurz(kand[0].symbol)} würde alle Kaufregeln erfüllen, gekauft habe ich nicht, ${warum}`);
    else nicht.push(`${kurz(kand[0].symbol)} erfüllt gerade alle Kaufregeln, das prüfe ich beim nächsten Durchlauf`);
  }
  for (const k of knapp.slice(0, 2)) nicht.push(`${kurz(k.symbol)} nicht, ${(k.erklaerung || k.grund || "").replace(/\.$/, "").replace(/^./, (c) => c.toLowerCase())}`);
  if (!nicht.length && gr) nicht.push(`Kein Markt erfüllt gerade alle Regeln, meistens ${gr.grund}`);
  const naechstes = (lage.naechstes || [])[0];
  kapitel.push({
    id: "nicht", titel: "Nicht gekauft", wert: knapp.length || kand.length ? `${knapp.length + kand.length} geprüft` : "–", ton: "neutral",
    zeilen: [...(kand[0] ? [`${kurz(kand[0].symbol)} · Signal`] : []), ...knapp.slice(0, 2).map((k) => `${kurz(k.symbol)} · ${k.grund}`)],
    text: `${nicht.length ? `Nicht gekauft: ${nicht.join(". ")}.` : "Nicht gekauft habe ich, was meine Regeln nicht erfüllt."}${naechstes ? ` ${naechstes}` : ""} Das ist eine Momentaufnahme nach festen Regeln, keine Vorhersage.`,
  });
  return { ok: true, kapitel, autohandel: Boolean(status.an) };
}

// ---------- Sprachbefehle ----------
function vorbereiten(text) {
  return String(text || "").toLowerCase()
    .replace(/['’´`]/g, "")
    .replace(/[„“”"!?¿¡;.,:-]/g, " ").replace(/\s+/g, " ").trim()
    .replace(/^(?:hey |hallo |hi |ok |okay )?(?:friday|freitag|fraiday)(?: |$)/, "").trim()
    .replace(/^(?:bitte |kannst du (?:mir |uns )?(?:bitte )?|könntest du (?:bitte )?)/, "").trim();
}
const FRIDAY = "(?:friday|freitag|fraiday|freiday)";
const SHOW = "(?:show|schau|runde|modus|tour)";
// v14.10.1: Whisper hört „Vision“ oft falsch („Friday startet Friday Wishing“ am iPhone).
const VISION = "(?:vision|visions|wishing|wisching|vishing|wision|vission|fision|vizion|visien|visian|vischen|wischen|wiesion)";
const STARTE = "(?:start|starte|startet|starten|beginne|beginn|spiel|spiele|leg los mit|lass laufen)";
const START_RE = [
  // „start Friday“ (der Teil vor dem Weckwort kommt vom Dashboard mit)
  new RegExp(`^${STARTE}(?: mal| bitte| jetzt)* ${FRIDAY}(?: bitte| jetzt)*$`),
  // „starte Friday Vision“, „starte die Vision-Show“, „start Vision“
  new RegExp(`^${STARTE}(?: mal| bitte| jetzt)*(?: die| das| den| mit der| mit)? (?:${FRIDAY} |fridays )?${VISION}(?: ?${SHOW})?(?: bitte| jetzt)*$`),
  // „Friday Vision starten“, „Vision-Show starten“
  new RegExp(`^(?:die |das )?(?:${FRIDAY} |fridays )?${VISION}(?: ?${SHOW})? (?:starten|start|beginnen|los|abspielen)(?: bitte| jetzt)*$`),
  // „Vision-Show“, „Friday Vision Show“, „starte die Show“
  new RegExp(`^(?:${FRIDAY} |fridays )?${VISION} ?show(?: bitte)?$`),
  new RegExp(`^${STARTE}(?: mal| bitte| jetzt)*(?: die| deine)? (?:start ?show|show)(?: bitte| jetzt)*$`),
];
const STOPP_IMMER = new RegExp(`^(?:beende|beenden|stopp?|stoppe|halt|schließ|schliess|schließe|schliesse|mach|brich)(?: die| das| den)? (?:${FRIDAY} |fridays )?${VISION}(?: ?${SHOW})?(?: ab| aus| zu| bitte)*$`);
const WEITER = /^(?:weiter|nächstes?|naechstes?|das nächste|nächster punkt|naechster punkt|überspring(?:en)?|ueberspring(?:en)?|skip)(?: bitte| land| friday| boss)*$/;
const ZUM_MARKT = /^(?:(?:geh|spring|weiter|gleich|direkt)(?: mal)?(?: direkt| gleich)? (?:zum|zu dem|in den) markt|zum markt|markt jetzt)(?: bitte)?$/;
const FORTSETZEN = /^(?:mach weiter|weitermachen|weiter machen|fortsetzen|fortfahren|weiter gehts|weiter geht s|weiter bitte|und weiter|los)(?: bitte| friday| boss)*$/;
const STOPP = /^(?:stopp?|halt|genug|aufhören|aufhoeren|ende|beenden|abbrechen|schluss|das reicht|das wars|das war s)(?: bitte| danke| friday| boss)*$/;

export function istStart(text) {
  const t = vorbereiten(text);
  return Boolean(t) && t.length <= 60 && START_RE.some((re) => re.test(t));
}

export function quickCommand(text, channel = "web") {
  const t = vorbereiten(text);
  if (!t || t.length > 60) return null;
  if (STOPP_IMMER.test(t)) { aktiv.delete(channel); return { answer: "Alles klar, Boss. Friday Vision ist beendet.", actions: ["vision_show_stopp"] }; }
  const bis = aktiv.get(channel);
  if (bis && Date.now() < bis) {
    if (ZUM_MARKT.test(t)) return { answer: "", actions: ["vision_show_markt"] };
    if (FORTSETZEN.test(t)) return { answer: "", actions: ["vision_show_fortsetzen"] };
    if (WEITER.test(t)) return { answer: "", actions: ["vision_show_weiter"] };
    if (STOPP.test(t)) { aktiv.delete(channel); return { answer: "Alles klar, Boss. Friday Vision ist beendet.", actions: ["vision_show_stopp"] }; }
  } else if (bis) aktiv.delete(channel);
  if (START_RE.some((re) => re.test(t))) {
    aktiv.set(channel, Date.now() + AKTIV_MS);
    return { answer: "", actions: ["vision_show"] };
  }
  return null;
}

export function visionShowEnde(channel = "web") { aktiv.delete(channel); }

export function visionShowRouten(app, asyncRoute, { marktStatus } = {}) {
  app.get("/api/vision-show/lage", asyncRoute(async (_req, res) => {
    aktiv.set("web", Date.now() + AKTIV_MS);
    res.json(await lageDaten());
  }));
  app.get("/api/vision-show/markt", asyncRoute(async (_req, res) => {
    let status = {};
    try { status = (await marktStatus?.()) || {}; } catch { status = {}; }
    res.json(marktKapitel(status));
  }));
  app.post("/api/vision-show/ende", (_req, res) => { visionShowEnde("web"); res.json({ ok: true }); });
}
