// v6.4.0: Markt-Lage für "Traden" – Friday scannt den Markt dauerhaft und erklärt in einfachen Worten,
// was sie sieht, was sie rechnet und was sie als Nächstes tut. Reine Rechnung ohne Netz und ohne Aufträge.
// Ehrlich bleiben: Das ist eine Beschreibung der Lage und der festen Regeln, keine Vorhersage und keine Anlageberatung.
import { ZEITLIMIT_MS, stopKurs, uebernehmePosition } from "./handel-strategie.js";

const de = (v, d = 1) => Number(v || 0).toLocaleString("de-DE", { minimumFractionDigits: d, maximumFractionDigits: d });
const kurz = (s) => String(s || "").replace(/-EUR$/, "");
const prozent = (v, d = 1) => `${v >= 0 ? "plus" : "minus"} ${de(Math.abs(v), d)} Prozent`;
const zahl = (x) => (Number.isFinite(Number(x)) ? Number(x) : null);

export const ERKLAERUNG_GRUND = {
  "noch zu wenig Kursverlauf": "Friday kennt den Kurs noch keine Stunde lang.",
  "zu wenig Schwung": "Der Kurs steigt in der letzten Stunde zu wenig (unter der Kauf-Schwelle).",
  "zu steil in 1 Std.": "Über 5 % in einer Stunde – Strohfeuer-Gefahr.",
  "24 Std. im Minus": "Über den Tag gesehen fällt die Münze.",
  "schon zu stark gestiegen": "Schon über 15 % am Tag – zu spät zum Einsteigen.",
  "3-Std.-Trend negativ": "In den letzten 3 Stunden ging es bergab.",
  "Spread zu groß": "Kauf- und Verkaufskurs liegen zu weit auseinander.",
  "zu wenig Umsatz": "Zu wenig gehandelt, schwer wieder zu verkaufen.",
  "zu wild": "Schwankt zu stark für einen sinnvollen Stopp.",
  "Gebühren fressen den Gewinn": "Das mögliche Ziel ist zu klein im Vergleich zu den Gebühren.",
  "Pause (aus Verlusten gelernt)": "Friday hat mit dieser Münze zuletzt Verluste gemacht und macht Pause.",
};

// Stimmung aus allen EUR-Märkten: Anteil steigend/fallend und mittlere Tagesänderung (Median, robust gegen Ausreißer).
export function stimmung(kurse = [], analysen = []) {
  const tag = kurse.map((k) => zahl(k.change24h ?? k.day)).filter((v) => v != null);
  const std = analysen.map((a) => zahl(a.change1h)).filter((v) => v != null).map((v) => v * 100);
  const median = (xs) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const steigend = tag.filter((v) => v > 0).length, fallend = tag.filter((v) => v < 0).length;
  const anteil = tag.length ? steigend / tag.length : null;
  const med24 = median(tag), med1 = median(std);
  let wort = "unklar", stufe = 0;
  if (anteil != null) {
    if (anteil >= 0.65 && med24 > 0.5) { wort = "freundlich"; stufe = 2; }
    else if (anteil >= 0.55) { wort = "leicht freundlich"; stufe = 1; }
    else if (anteil <= 0.35 && med24 < -0.5) { wort = "schwach"; stufe = -2; }
    else if (anteil <= 0.45) { wort = "leicht schwach"; stufe = -1; }
    else { wort = "gemischt"; stufe = 0; }
  }
  return { maerkte: tag.length, steigend, fallend, anteilSteigend: anteil, median24: med24, median1h: med1,
    steigend1h: std.filter((v) => v > 0).length, fallend1h: std.filter((v) => v < 0).length, wort, stufe };
}

// Warum gerade nicht gekauft wird: Gründe zählen (häufigste zuerst).
export function gruende(analysen = []) {
  const z = {};
  for (const a of analysen) if (!a.eligible && a.grundNein) z[a.grundNein] = (z[a.grundNein] || 0) + 1;
  return Object.entries(z).map(([grund, anzahl]) => ({ grund, anzahl, erklaerung: ERKLAERUNG_GRUND[grund] || "" })).sort((a, b) => b.anzahl - a.anzahl);
}

// Position: wie weit bis Stopp und Ziel, wie lange noch bis zum Zeitlimit, was Friday dann tut.
export function positionsPlan(p, kurse = [], now = Date.now()) {
  const q = kurse.find((k) => k.symbol === p.symbol);
  const bid = zahl(q?.bid) || zahl(q?.mid) || zahl(p.einstieg) || 0;
  const pos = uebernehmePosition(p, bid);
  const e = Number(pos.einstieg) || 0;
  const stop = zahl(p.stopKurs) ?? stopKurs(pos);
  const ziel = zahl(p.zielKurs) ?? e * (1 + Number(pos.zielAbstand || 0.03));
  const pnlProzent = e ? (bid / e - 1) * 100 : null;
  const bisStopp = bid ? (stop / bid - 1) * 100 : null;
  const bisZiel = bid ? (ziel / bid - 1) * 100 : null;
  const restMs = Math.max(0, Number(pos.seit || now) + ZEITLIMIT_MS - now);
  const gesichert = stop > e;
  // Wo zwischen Stopp (0) und Ziel (1) steht der Kurs gerade?
  const lage = ziel > stop ? Math.max(0, Math.min(1, (bid - stop) / (ziel - stop))) : 0.5;
  let plan;
  if (gesichert) plan = `Gewinn ist gesichert: Fällt ${kurz(p.symbol)} auf ${de(stop, stop < 1 ? 4 : 2)} €, verkauft Friday trotzdem mit Plus. Steigt er auf ${de(ziel, ziel < 1 ? 4 : 2)} €, nimmt sie den Gewinn mit.`;
  else if (bisZiel != null && bisZiel < 0.6) plan = `Kurz vor dem Ziel – noch ${de(bisZiel, 1)} % bis zum Verkauf mit Gewinn.`;
  else if (bisStopp != null && bisStopp > -0.6) plan = `Nah am Stopp – noch ${de(Math.abs(bisStopp), 1)} % Luft, dann verkauft Friday, um den Verlust klein zu halten.`;
  else plan = `Friday hält. Verkauf bei +${de(bisZiel, 1)} % (Ziel) oder bei −${de(Math.abs(bisStopp), 1)} % (Stopp). Spätestens nach ${Math.max(0, Math.round(restMs / 3600000))} Std. ohne Fortschritt wird das Geld wieder frei gemacht.`;
  return { symbol: p.symbol, kurs: bid, einstieg: e, stopKurs: stop, zielKurs: ziel, pnlProzent, bisStopp, bisZiel, lage, gesichert, restStd: restMs / 3600000, plan };
}

const reihe = (kurse, schluessel, n, richtung = -1) => kurse
  .map((k) => ({ symbol: k.symbol, wert: zahl(schluessel(k)), kurs: k.mid, umsatz: Number(k.quoteVolume24h || 0) }))
  .filter((x) => x.wert != null)
  .sort((a, b) => richtung * (a.wert - b.wert))
  .slice(0, n);

// Das gesamte Lagebild für das Fenster und für Fridays Erzählung.
export function lagebild({ kurse = [], analysen = [], positions = [], an = false, pending = null, budget = 0, einsatz = 0, trades = [], lernen = null, eintrittsschwelle = 0.003, scan = {}, ereignisse = [], now = Date.now() } = {}) {
  const st = stimmung(kurse, analysen);
  const mitStunde = kurse.map((k) => ({ ...k, h1: analysen.find((a) => a.symbol === k.symbol)?.change1h }));
  const gewinner = reihe(kurse, (k) => k.change24h ?? k.day, 5, -1);
  const verlierer = reihe(kurse, (k) => k.change24h ?? k.day, 5, 1);
  const schwung = reihe(mitStunde, (k) => (k.h1 == null ? null : k.h1 * 100), 5, -1);
  // Münzen, die Friday schon hält, kauft sie nicht doppelt – darum zählen sie nicht als Kandidat.
  const gehalten = new Set(positions.map((p) => p.symbol));
  const kandidaten = analysen.filter((a) => a.eligible && !gehalten.has(a.symbol)).slice(0, 5).map((a) => ({
    symbol: a.symbol, change1h: a.change1h, day: a.day, stopAbstand: a.stopAbstand, zielAbstand: a.zielAbstand, vola: a.vola, rang: a.rang,
  }));
  // "Knapp dran": die besten Märkte ohne Kaufsignal, mit Grund.
  const knapp = analysen.filter((a) => !a.eligible && a.change1h != null && a.grundNein && a.grundNein !== "noch zu wenig Kursverlauf")
    .sort((a, b) => Number(b.rang ?? -Infinity) - Number(a.rang ?? -Infinity)).slice(0, 4)
    .map((a) => ({ symbol: a.symbol, change1h: a.change1h, day: a.day, grund: a.grundNein, erklaerung: ERKLAERUNG_GRUND[a.grundNein] || "" }));
  const gr = gruende(analysen);
  const plaene = positions.map((p) => positionsPlan(p, kurse, now));
  const heute = new Date(now).toISOString().slice(0, 10);
  const tradesHeute = trades.filter((t) => String(t.zeit || "").slice(0, 10) === heute).length;

  // ---- Was Friday als Nächstes tut (in Sätzen) ----
  const naechstes = [];
  if (pending) naechstes.push(`Ein Auftrag für ${kurz(pending.symbol)} ist unklar. Friday macht nichts, bis du ihn in Revolut X geprüft hast.`);
  else if (!an) naechstes.push("Der Autohandel ist aus. Friday scannt trotzdem weiter und zeigt dir, was sie kaufen würde – sie sendet aber keine Aufträge.");
  else if (kandidaten.length && positions.length < 7 && einsatz > 3) naechstes.push(`Beim nächsten Durchlauf (jede Minute) prüft Friday ${kurz(kandidaten[0].symbol)} für einen Kauf, wenn das Signal dann noch steht.`);
  else if (positions.length >= 7) naechstes.push("Alle 7 Plätze sind belegt. Erst nach einem Verkauf kauft Friday Neues.");
  else if (einsatz <= 3) naechstes.push("Kein freies Handelsgeld mehr. Neues kauft Friday erst nach einem Verkauf.");
  else naechstes.push("Kein Markt erfüllt gerade alle Regeln. Friday wartet und prüft jede Minute neu.");
  if (plaene.length) naechstes.push(`${plaene.length} ${plaene.length === 1 ? "Position wird" : "Positionen werden"} jede Minute auf Stopp, Ziel, Trendabbruch und Zeitlimit geprüft.`);
  if (tradesHeute >= 10) naechstes.push("Tageslimit von 10 Aufträgen erreicht – heute kauft Friday nichts mehr.");

  // ---- Fridays Erzählung zum Vorlesen (kurz, ohne Zeichensalat) ----
  // v17.10.0 Markt-Show: Jeder Satz sagt dazu, was das Dashboard beim Sprechen zeigt (dashboard/marktshow.js):
  // alle = Fenster mit allen Märkten, stark = dieselben Märkte, genannte Münzen dick, gruende/positionen/keine/autohandel = eigene Karte.
  const s = [];
  const satz = (t, szene = null) => s.push({ t, szene });
  if (st.maerkte) {
    satz(`Ich beobachte gerade ${st.maerkte} Euro-Kryptomärkte. Die Stimmung ist ${st.wort}: ${st.steigend} steigen, ${st.fallend} fallen${st.median24 != null ? `, im Mittel ${prozent(st.median24)} über 24 Stunden` : ""}.`, { art: "alle" });
    if (gewinner[0] && gewinner[0].wert > 0) {
      const schwach = verlierer[0] && verlierer[0].wert < 0 ? verlierer[0] : null;
      satz(`Stärkster Wert heute ist ${kurz(gewinner[0].symbol)} mit ${prozent(gewinner[0].wert)}${schwach ? `, am schwächsten ${kurz(schwach.symbol)} mit ${prozent(schwach.wert)}` : ""}.`,
        { art: "stark", hervor: [{ symbol: gewinner[0].symbol, ton: "stark" }, ...(schwach ? [{ symbol: schwach.symbol, ton: "schwach" }] : [])] });
    }
  } else satz("Ich bekomme gerade keine Kurse von Revolut X. Ich versuche es jede Minute neu.");
  if (kandidaten.length) {
    const k = kandidaten[0];
    satz(`${kandidaten.length === 1 ? "Ein Markt erfüllt" : `${kandidaten.length} Märkte erfüllen`} gerade alle Kaufregeln. Am besten sieht ${kurz(k.symbol)} aus: ${prozent((k.change1h || 0) * 100)} in der letzten Stunde. Stopp läge bei minus ${de((k.stopAbstand || 0) * 100)}, das Ziel bei plus ${de((k.zielAbstand || 0) * 100)} Prozent.`,
      { art: "stark", hervor: kandidaten.slice(0, 3).map((x, i) => ({ symbol: x.symbol, ton: i ? "kauf2" : "kauf" })) });
  } else if (gr[0]) {
    satz(`Kein Markt erfüllt gerade alle Regeln. Häufigster Grund: ${gr[0].grund}, bei ${gr[0].anzahl} Märkten.`, { art: "gruende" });
  }
  if (plaene.length) {
    const sum = plaene.map((p) => `${kurz(p.symbol)} ${p.pnlProzent == null ? "" : prozent(p.pnlProzent)}`).join(", ");
    satz(`Offen ${plaene.length === 1 ? "ist eine Position" : `sind ${plaene.length} Positionen`}: ${sum}.`, { art: "positionen" });
    const gesichert = plaene.filter((p) => p.gesichert).length;
    if (gesichert) satz(`Bei ${gesichert} davon ist der Gewinn schon abgesichert.`, { art: "positionen" });
  } else satz("Ich halte gerade keine Position.", { art: "keine" });
  satz(an ? `Der Autohandel läuft mit einem Budget von ${de(budget, 0)} Euro.` : "Der Autohandel ist aus, ich schaue nur zu.", { art: "autohandel" });
  satz("Das ist eine Momentaufnahme nach festen Regeln, keine Vorhersage. Kryptokurse können jederzeit drehen.");
  // Alle Märkte fürs Fenster (stärkste zuerst), knapp gehalten.
  const maerkte = kurse.map((k) => ({ symbol: k.symbol, kurs: zahl(k.mid ?? k.bid), tag: zahl(k.change24h ?? k.day),
    h1: (() => { const h = zahl(analysen.find((a) => a.symbol === k.symbol)?.change1h); return h == null ? null : h * 100; })() }))
    .filter((m) => m.symbol).sort((a, b) => (b.tag ?? -1e9) - (a.tag ?? -1e9));

  return {
    zeit: now, stimmung: st, gewinner, verlierer, schwung, kandidaten, knapp, gruende: gr, positionen: plaene, naechstes,
    regeln: { schwelleProzent: Number(eintrittsschwelle) * 100, takt: "Kurse jede Minute, Kaufentscheidung jede Minute (nur wenn Autohandel an)" },
    scan, ereignisse: ereignisse.slice(-30).reverse(), text: s.map((x) => x.t).join(" "), tradesHeute,
    saetze: s, maerkte, an, budget,
    lernt: lernen ? { an: lernen.an !== false, trades: lernen.trades || 0, phase: lernen.phase || "" } : null,
  };
}

// Neue Ereignisse zwischen zwei Scans: neuer Kaufkandidat, Kandidat weg, starke Bewegung in 1 Std.
// merker: { kandidaten: [symbol], bewegung: { symbol: bisZeit } } – wird angepasst zurückgegeben.
export function findeEreignisse(analysen = [], merker = {}, now = Date.now()) {
  const neu = [], alt = new Set(merker.kandidaten || []), jetzt = analysen.filter((a) => a.eligible).map((a) => a.symbol);
  const bewegung = { ...(merker.bewegung || {}) }, gemeldet = { ...(merker.gemeldet || {}) };
  // Kandidaten springen manchmal Minute für Minute rein und raus: dieselbe Münze höchstens einmal pro Stunde melden.
  for (const s of jetzt) {
    if (alt.has(s) || !merker.kandidaten || Number(gemeldet[s] || 0) > now) continue;
    gemeldet[s] = now + 3600000;
    neu.push({ zeit: now, art: "kandidat", symbol: s, text: `${kurz(s)} erfüllt jetzt alle Kaufregeln.` });
  }
  for (const s of alt) if (!jetzt.includes(s) && Number(gemeldet[s] || 0) > now) neu.push({ zeit: now, art: "weg", symbol: s, text: `${kurz(s)} ist kein Kaufkandidat mehr.` });
  for (const a of analysen) {
    const h = zahl(a.change1h);
    if (h == null || Math.abs(h) < 0.04 || Number(a.quoteVolume24h || 0) < 25000) continue;
    if (Number(bewegung[a.symbol] || 0) > now) continue;
    bewegung[a.symbol] = now + 3 * 3600000; // dieselbe Münze höchstens alle 3 Std. melden
    neu.push({ zeit: now, art: h > 0 ? "hoch" : "runter", symbol: a.symbol, text: `${kurz(a.symbol)} ${h > 0 ? "springt" : "fällt"} ${de(Math.abs(h) * 100)} % in einer Stunde.` });
  }
  for (const [s, bis] of Object.entries(bewegung)) if (bis <= now) delete bewegung[s];
  for (const [s, bis] of Object.entries(gemeldet)) if (bis <= now - 3600000) delete gemeldet[s];
  return { ereignisse: neu, merker: { kandidaten: jetzt, bewegung, gemeldet } };
}
