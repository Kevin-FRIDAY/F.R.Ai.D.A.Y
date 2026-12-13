// v5.8.0: Handelsstrategie für den Revolut-X-Bot (echtes Geld) – reine Rechenregeln ohne Netz und ohne Aufträge.
// Dieselben Regeln nutzt der echte Bot (revolut-x-bot.js) UND der Strategie-Test (simuliere). So prüft der Test
// genau das, was der Bot später tut. Keine Anlageberatung, keine Gewinngarantie: Kryptokurse können jederzeit fallen.
//
// Was die Strategie macht (einfach erklärt):
//  1. Einsatz nach Risiko: Pro Kauf riskiert Friday höchstens RISIKO_PRO_TRADE (1,5 %) des Budgets.
//     Bei wilden Coins (großer Stop-Abstand) wird der Einsatz kleiner, bei ruhigen größer – nie über MAX_ANTEIL (25 %).
//  2. Stop-Loss ab Kauf: Fällt der Kurs um den Stop-Abstand unter den Einstieg, verkauft Friday (Verlust begrenzt).
//     Der Abstand richtet sich nach der Schwankung des Coins (Volatilität), damit normales Zittern nicht auslöst.
//  3. Gewinn sichern: Ist eine Position gut im Plus, rückt der Stopp nach oben (erst auf "kein Verlust mehr",
//     dann nachziehend unter dem Höchstkurs).
//  4. Gewinnziel: Bei 1,5 × Stop-Abstand wird verkauft (Gewinn geht wie bisher ins Guthaben).
//  5. Zeitlimit: Kommt eine Position nach 24 Std. nicht vom Fleck, wird sie verkauft und das Geld wieder frei.
//  6. Gebühren und Spread werden eingerechnet: Ein Kauf lohnt nur, wenn das Gewinnziel deutlich über den Kosten liegt.
//  7. Keine Jagd auf Raketen: Coins mit über 15 % in 24 Std. oder über 5 % in 1 Std. kauft Friday nicht mehr.
//  8. Abkühlzeit: Nach einem Verkauf wird dasselbe Paar 30 Min. (Gewinn) bzw. 3 Std. (Verlust) nicht neu gekauft.

export const GEBUEHR = 0.0009;          // Revolut X Taker-Gebühr 0,09 % je Auftrag (Market-Aufträge sind Taker)
export const SLIPPAGE = 0.0005;         // zusätzliche Kursabweichung bei Market-Aufträgen (Schätzung)
export const RISIKO_PRO_TRADE = 0.015;  // max. 1,5 % des Budgets Verlust pro Position (wenn der Stopp greift)
export const MAX_ANTEIL = 0.25;         // höchstens 25 % des Budgets in eine Position
// Kevin kann beides im Fenster Handelsbudget ändern (mehr Einsatz = mehr Gewinn UND mehr Verlust möglich):
export const RISIKO_GRENZEN = [0.005, 0.05];  // 0,5 % … 5 % Risiko pro Kauf
export const ANTEIL_GRENZEN = [0.10, 0.50];   // 10 % … 50 % des Budgets je Position
export const MAX_BUDGET_EUR = 100000;          // technische Obergrenze für das Handelsbudget
export const MIN_AUFTRAG_EUR = 2;
// v6.5.0 (Kevin: das ganze Revolut-X-Sortiment nutzen): 10.000 € statt 25.000 € Tagesumsatz. Schutz bleibt über
// Spread < 0,3 %, Schwankungs-Grenze und die Einsatz-Grenze von höchstens 0,5 % des Tagesumsatzes (ANTEIL_AM_UMSATZ).
export const MIN_VOLUME_EUR = 10000;
export const ANTEIL_AM_UMSATZ = 0.005;
export const MAX_TAG_PROZENT = 15;      // schon über 15 % gestiegen → zu spät, nicht hinterherkaufen
export const MAX_STUNDE = 0.05;         // über 5 % in 1 Std. → Strohfeuer-Gefahr
export const MAX_VOLA = 0.03;           // mehr als 3 %/Std. Schwankung → zu wild für einen sinnvollen Stopp
export const ZEITLIMIT_MS = 24 * 3600000;
export const ABKUEHLEN_GEWINN_MS = 30 * 60000;
export const ABKUEHLEN_VERLUST_MS = 3 * 3600000;
export const STANDARD_STOP = 0.03, STANDARD_ZIEL = 0.03;
// v5.10.0: Was Friday aus den letzten Trades gelernt hat (handel-lernen.js). Neutral = feste Grundregeln.
import { anpassungFuer, lerneAusTrade, lernDatensatz, leererLernZustand } from "./handel-lernen.js";
const NEUTRAL = { stopFaktor: 1, zielFaktor: 1, schwelleExtra: 0, gewicht: 1, abkuehlFaktor: 1, pauseBis: 0 };

const klemme = (x, a, b) => Math.max(a, Math.min(b, x));
const zahl = (x) => (Number.isFinite(Number(x)) ? Number(x) : null);

// Kurs von vor ca. `minuten` Minuten (letzter Punkt, der alt genug ist). Toleranz wie bisher: 55 statt 60, 165 statt 180.
export function kursVor(hist, now, minuten) {
  const grenze = now - minuten * 60000;
  let treffer = null;
  for (const x of hist || []) if (x.at <= grenze) treffer = x; else break;
  return treffer;
}

// Schwankung pro Stunde aus den Beobachtungen der letzten 4 Std. (Wurzel aus Summe der quadrierten Log-Renditen / Stunden).
export function volatilitaet(hist, now = Date.now()) {
  const pts = (hist || []).filter((x) => x.at > now - 4 * 3600000 && x.at <= now && x.mid > 0);
  if (pts.length < 8) return null;
  let quadrate = 0, stunden = 0;
  for (let i = 1; i < pts.length; i++) {
    const dt = (pts[i].at - pts[i - 1].at) / 3600000;
    if (!(dt > 0)) continue;
    const r = Math.log(pts[i].mid / pts[i - 1].mid);
    quadrate += r * r; stunden += dt;
  }
  return stunden > 0.5 ? Math.sqrt(quadrate / stunden) : null;
}

export function risikoProfil(vola, spread = 0, anpassung = NEUTRAL) {
  const kosten = 2 * (GEBUEHR + SLIPPAGE) + Math.max(0, Number(spread) || 0);
  // v5.10.0: gelernte Faktoren – die feste Spanne (Stopp 1,5–6 %, Ziel 2–9 %) bleibt trotzdem.
  const sf = klemme(Number(anpassung?.stopFaktor) || 1, 0.9, 1.3), zf = klemme(Number(anpassung?.zielFaktor) || 1, 0.8, 1.4);
  if (vola == null) return { stopAbstand: klemme(STANDARD_STOP * sf, 0.015, 0.06), zielAbstand: klemme(STANDARD_ZIEL * zf, 0.02, 0.09), kosten };
  const stopAbstand = klemme((2.5 * vola + (Number(spread) || 0)) * sf, 0.015, 0.06);
  const zielAbstand = klemme(1.5 * stopAbstand * zf, 0.02, 0.09);
  return { stopAbstand, zielAbstand, kosten };
}

// Bewertet einen Markt für einen Kauf. q = { symbol, mid, bid, ask, day (24h in %), quoteVolume24h }, hist = [{at, mid}] aufsteigend.
export function bewerteEinstieg({ q, hist = [], now = Date.now(), schwelle = 0.003, minVolumen = MIN_VOLUME_EUR, anpassung = NEUTRAL }) {
  const anp = { ...NEUTRAL, ...(anpassung || {}) };
  schwelle = schwelle + klemme(Number(anp.schwelleExtra) || 0, 0, 0.008);
  const alt1 = kursVor(hist, now, 55), alt3 = kursVor(hist, now, 165);
  const change1h = alt1 ? q.mid / alt1.mid - 1 : null;
  const change3h = alt3 ? q.mid / alt3.mid - 1 : null;
  const spread = q.mid > 0 ? (q.ask - q.bid) / q.mid : 1;
  const vola = volatilitaet(hist, now);
  const profil = risikoProfil(vola, spread, anp);
  const day = Number(q.day) || 0;
  const score = change1h == null ? null : change1h * 0.55 + (change3h || 0) * 0.25 + (day / 100) * 0.2 - spread * 1.5;
  // Rangfolge: Schwung im Verhältnis zur Schwankung (ruhiger, sauberer Anstieg schlägt wildes Zappeln)
  const gewicht = klemme(Number(anp.gewicht) || 1, 0.5, 1);
  const rang = score == null ? null : score / Math.max(vola || 0.01, 0.004) * (score > 0 ? gewicht : 1);
  const mindestSchwung = Math.max(schwelle, vola ? 0.5 * vola : 0);
  let grund = "";
  if (anp.pauseBis > now) grund = "Pause (aus Verlusten gelernt)";
  else if (change1h == null) grund = "noch zu wenig Kursverlauf";
  else if (change1h <= mindestSchwung) grund = "zu wenig Schwung";
  else if (change1h > MAX_STUNDE) grund = "zu steil in 1 Std.";
  else if (!(day > 0)) grund = "24 Std. im Minus";
  else if (day > MAX_TAG_PROZENT) grund = "schon zu stark gestiegen";
  else if (change3h != null && change3h <= -0.01) grund = "3-Std.-Trend negativ";
  else if (!(spread < 0.003)) grund = "Spread zu groß";
  else if (!(Number(q.quoteVolume24h) >= minVolumen)) grund = "zu wenig Umsatz";
  else if (vola != null && vola > MAX_VOLA) grund = "zu wild";
  else if (profil.zielAbstand < 4 * profil.kosten) grund = "Gebühren fressen den Gewinn";
  return { change1h, change3h, spread, vola, ...profil, score, rang, mindestSchwung, gewicht, schwelle, eligible: !grund, grundNein: grund };
}

// Einsatz in Euro nach festem Risiko pro Trade. frei = freies Handelsgeld, reserve = Gebührenpuffer.
// v5.10.0: gewicht (0,5–1) = gelerntes Einsatz-Gewicht der Münze. Kann den Einsatz nur VERKLEINERN, nie vergrößern.
export function positionsGroesse({ budget, frei, stopAbstand = STANDARD_STOP, kosten = 0.003, reserve = 1, risiko = RISIKO_PRO_TRADE, maxAnteil = MAX_ANTEIL, gewicht = 1 } = {}) {
  const b = Number(budget), f = Number(frei), s = Number(stopAbstand), k = Number(kosten);
  if (![b, f, s, k].every(Number.isFinite) || b <= 0 || f <= reserve || s <= 0) return 0;
  const r = klemme(Number(risiko) || RISIKO_PRO_TRADE, ...RISIKO_GRENZEN), a = klemme(Number(maxAnteil) || MAX_ANTEIL, ...ANTEIL_GRENZEN);
  const nachRisiko = (b * r) / (s + k);
  const g = klemme(Number(gewicht) || 1, 0.5, 1);
  const betrag = Math.min(Math.min(nachRisiko, b * a) * g, f - reserve);
  const gerundet = Math.floor(betrag * 100) / 100;
  return gerundet >= MIN_AUFTRAG_EUR ? gerundet : 0;
}

// Neue Position mit ihren Grenzen anlegen.
export function neuePosition({ symbol, menge, einstieg, einsatz, now, profil }) {
  return {
    symbol, menge, einstieg, einsatz, seit: now, hoch: einstieg, stopBasis: einstieg,
    stopAbstand: profil?.stopAbstand ?? STANDARD_STOP, zielAbstand: profil?.zielAbstand ?? STANDARD_ZIEL,
    kosten: profil?.kosten ?? 0.003, gebuehrKauf: Number(einsatz || 0) * GEBUEHR,
  };
}

// Ältere Positionen (vor v5.8.0) bekommen Grenzen ab dem heutigen Kurs, damit das Update nicht sofort mit Verlust verkauft.
export function uebernehmePosition(pos, bid) {
  if (pos.stopAbstand) return pos;
  const e = Number(pos.einstieg) || Number(bid) || 0;
  return { ...pos, stopAbstand: STANDARD_STOP, zielAbstand: 0.025, kosten: 0.003, hoch: Math.max(e, Number(bid) || 0),
    stopBasis: Math.min(e, Number(bid) || e), gebuehrKauf: pos.gebuehrKauf ?? Number(pos.einsatz || 0) * GEBUEHR };
}

// Aktueller Stopp-Kurs einer Position (mit Gewinnsicherung und Nachziehen).
export function stopKurs(pos) {
  const e = Number(pos.einstieg), s = Number(pos.stopAbstand || STANDARD_STOP), hoch = Number(pos.hoch || e);
  let stop = Number(pos.stopBasis || e) * (1 - s);
  if (hoch >= e * (1 + 0.8 * s)) stop = Math.max(stop, e * (1 + Number(pos.kosten || 0.003)));
  if (hoch >= e * (1 + 1.2 * s)) stop = Math.max(stop, hoch * (1 - 0.6 * s));
  return stop;
}

// Soll verkauft werden? Gibt { verkaufen, grund, pos } zurück (pos mit aktualisiertem Höchstkurs).
export function pruefeAusstieg({ pos, bid, change1h = null, now = Date.now() }) {
  const p = { ...pos, hoch: Math.max(Number(pos.hoch || pos.einstieg), Number(bid) || 0) };
  const e = Number(p.einstieg), b = Number(bid), s = Number(p.stopAbstand || STANDARD_STOP);
  if (!(b > 0) || !(e > 0)) return { verkaufen: false, pos: p };
  const stop = stopKurs(p);
  p.stopKurs = stop;
  p.zielKurs = e * (1 + Number(p.zielAbstand || STANDARD_ZIEL));
  if (b >= p.zielKurs) return { verkaufen: true, grund: "Gewinnziel", pos: p };
  if (b <= stop) return { verkaufen: true, grund: stop > e ? "Gewinn gesichert" : "Stop-Loss", pos: p };
  const geschuetzt = stop > e;
  if (!geschuetzt && change1h != null && change1h < -Math.max(0.012, 0.6 * s)) return { verkaufen: true, grund: "Trendabbruch", pos: p };
  if (now - Number(p.seit || now) > ZEITLIMIT_MS && b < e * (1 + Number(p.kosten || 0.003) + 0.005)) return { verkaufen: true, grund: "Zeitlimit", pos: p };
  return { verkaufen: false, pos: p };
}

export function abkuehlzeit(pnlNetto, faktor = 1) { return (Number(pnlNetto) > 0 ? ABKUEHLEN_GEWINN_MS : ABKUEHLEN_VERLUST_MS) * klemme(Number(faktor) || 1, 1, 3); }

// Kennzahlen aus dem Handelsverlauf (chronologisch oder nicht – wird nach Zeit sortiert).
export function kennzahlen(trades = []) {
  const liste = [...trades].sort((a, b) => String(a.zeit || "").localeCompare(String(b.zeit || "")));
  const verkaeufe = liste.filter((t) => t.art === "Verkauf" && Number.isFinite(Number(t.pnl)));
  const netto = (t) => Number(Number.isFinite(Number(t.pnlNetto)) ? t.pnlNetto : t.pnl);
  const gewinne = verkaeufe.filter((t) => netto(t) > 0), verluste = verkaeufe.filter((t) => netto(t) <= 0);
  const sumG = gewinne.reduce((s, t) => s + netto(t), 0), sumV = verluste.reduce((s, t) => s + netto(t), 0);
  let lauf = 0, spitze = 0, maxDD = 0;
  for (const t of verkaeufe) { lauf += netto(t); spitze = Math.max(spitze, lauf); maxDD = Math.max(maxDD, spitze - lauf); }
  const gruende = {};
  for (const t of verkaeufe) { const g = t.grund || "–"; gruende[g] = (gruende[g] || 0) + 1; }
  const gebuehren = liste.reduce((s, t) => s + (Number(t.gebuehr) || 0), 0);
  return {
    verkaeufe: verkaeufe.length,
    trefferquote: verkaeufe.length ? gewinne.length / verkaeufe.length : null,
    schnittGewinn: gewinne.length ? sumG / gewinne.length : null,
    schnittVerlust: verluste.length ? sumV / verluste.length : null,
    profitFaktor: sumV < 0 ? sumG / -sumV : null,
    ergebnisNetto: sumG + sumV,
    gebuehren,
    maxRueckgang: maxDD,
    gruende,
  };
}

// ---------- Strategie-Test (Backtest) ----------
// reihen: { "BTC-EUR": [{ at, close }], ... } in 5-Min.-Kerzen, aufsteigend. Friday entscheidet in jedem Schritt NUR
// mit den Kursen bis zu diesem Zeitpunkt (kein Blick in die Zukunft) und kauft/verkauft zum Schlusskurs plus Spread,
// Slippage und Gebühr. variante "neu" = diese Strategie, "alt" = Regeln vor v5.8.0 zum Vergleich.
export function simuliere(reihen, { variante = "neu", budget = 100, verlustLimit = 50, spread = 0.0015, maxPositionen = 7, startIndex = 288, volumen = 1e9, risiko = RISIKO_PRO_TRADE, maxAnteil = MAX_ANTEIL, lernen = false } = {}) {
  const symbole = Object.keys(reihen || {}).filter((s) => Array.isArray(reihen[s]) && reihen[s].length > startIndex + 12);
  if (!symbole.length) return { ok: false, error: "Zu wenig Kursdaten für einen Strategie-Test." };
  const len = Math.min(...symbole.map((s) => reihen[s].length));
  const halb = spread / 2;
  let frei = budget, guthaben = 0;
  const positionen = [], trades = [], sperren = {};
  let spitze = budget, maxRueckgangProzent = 0, gestoppt = false;
  // v5.10.0: Mit lernen=true lernt die Simulation nach jedem Verkauf genau wie der echte Bot.
  let lern = leererLernZustand(), lernAenderungen = 0;
  const anp = (s, now) => (lernen && variante === "neu" ? anpassungFuer(lern, s, now) : NEUTRAL);
  const wert = (i) => frei + positionen.reduce((s, p) => s + p.menge * reihen[p.symbol][i].close * (1 - halb), 0);
  const tagVon = (at) => new Date(at).toISOString().slice(0, 10);
  const tradesAm = (tag) => trades.filter((t) => tagVon(t.at) === tag).length;
  const verkaufe = (p, i, grund) => {
    const c = reihen[p.symbol][i];
    const exit = c.close * (1 - halb - SLIPPAGE), erloes = p.menge * exit, gebuehr = erloes * GEBUEHR;
    const pnl = erloes - p.einsatz, pnlNetto = pnl - gebuehr - (p.gebuehrKauf || 0);
    // wie im echten Bot: Gewinn ins Guthaben, Einsatz (bzw. Rest bei Verlust) zurück ins Handelsgeld
    const gewinn = Math.max(0, erloes - p.einsatz);
    frei += erloes - gewinn - gebuehr; guthaben += gewinn;
    positionen.splice(positionen.indexOf(p), 1);
    sperren[p.symbol] = c.at + (variante === "neu" ? abkuehlzeit(pnlNetto, anp(p.symbol, c.at).abkuehlFaktor) : 0);
    const eintrag = { art: "Verkauf", symbol: p.symbol, at: c.at, zeit: new Date(c.at).toISOString(), grund, pnl, pnlNetto, gebuehr, betrag: erloes, basis: p.einsatz };
    trades.push(eintrag);
    if (lernen && variante === "neu") { const r = lerneAusTrade(lern, lernDatensatz(eintrag, p), c.at); lern = r.zustand; lernAenderungen += r.aenderungen.length; }
  };
  for (let i = startIndex; i < len && !gestoppt; i++) {
    const now = reihen[symbole[0]][i].at;
    const histVon = (s) => reihen[s].slice(Math.max(0, i - 48), i + 1).map((c) => ({ at: c.at, mid: c.close }));
    // 1) Verluststopp wie im Bot (Guthaben zählt dort nicht mit: Gewinne gleichen Verluste nicht aus)
    if (positionen.length && wert(i) <= budget - verlustLimit) {
      for (const p of [...positionen]) verkaufe(p, i, "Verlustlimit");
      gestoppt = true; break;
    }
    // 2) Ausstiege
    for (const p of [...positionen]) {
      const c = reihen[p.symbol][i], bid = c.close * (1 - halb), hist = histVon(p.symbol);
      const alt = kursVor(hist, now, 55), ch1 = alt ? c.close / alt.mid - 1 : null;
      if (variante === "neu") {
        const r = pruefeAusstieg({ pos: p, bid, change1h: ch1, now });
        Object.assign(p, r.pos);
        if (r.verkaufen) verkaufe(p, i, r.grund);
      } else if ((ch1 != null && ch1 < -0.012) || c.close >= p.einstieg * 1.025) {
        verkaufe(p, i, ch1 != null && ch1 < -0.012 ? "Trendabbruch" : "Gewinnziel");
      }
    }
    // 3) Einstiege
    if (tradesAm(tagVon(now)) >= 10 || positionen.length >= maxPositionen) continue;
    const kandidaten = symbole.filter((s) => !positionen.some((p) => p.symbol === s) && !(sperren[s] > now)).map((s) => {
      const c = reihen[s][i], vor24 = reihen[s][i - 288] || reihen[s][0];
      const q = { symbol: s, mid: c.close, bid: c.close * (1 - halb), ask: c.close * (1 + halb), day: (c.close / vor24.close - 1) * 100, quoteVolume24h: volumen };
      const hist = histVon(s);
      if (variante === "neu") return { s, c, ...bewerteEinstieg({ q, hist, now, anpassung: anp(s, now) }) };
      const a1 = kursVor(hist, now, 55), a3 = kursVor(hist, now, 165);
      const ch1 = a1 ? c.close / a1.mid - 1 : null, ch3 = a3 ? c.close / a3.mid - 1 : null;
      const score = ch1 == null ? null : ch1 * 0.55 + (ch3 || 0) * 0.25 + (q.day / 100) * 0.2 - spread * 1.5;
      return { s, c, score, rang: score, eligible: ch1 != null && ch1 > 0.003 && q.day > 0 && (ch3 == null || ch3 > -0.01) && spread < 0.003 };
    }).filter((k) => k.eligible).sort((a, b) => b.rang - a.rang);
    for (const k of kandidaten) {
      if (positionen.length >= maxPositionen || tradesAm(tagVon(now)) >= 10) break;
      const investiert = positionen.reduce((s, p) => s + p.einsatz, 0);
      const einsatz = variante === "neu"
        ? positionsGroesse({ budget, frei, stopAbstand: k.stopAbstand, kosten: k.kosten, risiko, maxAnteil, gewicht: k.gewicht })
        : Math.floor(Math.min(frei - 1, budget * 0.4) * 100) / 100;
      if (!(einsatz >= 1) || investiert + einsatz > budget + 0.01) break;
      const fill = k.c.close * (1 + halb + SLIPPAGE), gebuehr = einsatz * GEBUEHR;
      const menge = (einsatz - gebuehr) / fill;
      frei -= einsatz;
      const pos = neuePosition({ symbol: k.s, menge, einstieg: fill, einsatz, now, profil: variante === "neu" ? k : null });
      pos.gebuehrKauf = gebuehr; pos.einsatz = einsatz;
      positionen.push(pos);
      trades.push({ art: "Kauf", symbol: k.s, at: now, zeit: new Date(now).toISOString(), betrag: einsatz, gebuehr });
    }
    const jetzt = wert(i) + guthaben;
    spitze = Math.max(spitze, jetzt);
    maxRueckgangProzent = Math.max(maxRueckgangProzent, (spitze - jetzt) / spitze * 100);
  }
  const ende = len - 1;
  const offenWert = positionen.reduce((s, p) => s + p.menge * reihen[p.symbol][ende].close * (1 - halb) * (1 - GEBUEHR), 0);
  const endwert = frei + guthaben + offenWert;
  const k = kennzahlen(trades);
  return {
    ok: true, variante, lernen: !!lernen, lernAenderungen, budget, endwert, renditeProzent: (endwert / budget - 1) * 100, guthaben,
    kaeufe: trades.filter((t) => t.art === "Kauf").length, offen: positionen.length, gestoppt,
    maxRueckgangProzent, ...k, trades: trades.slice(-300),
    zeitraum: { von: reihen[symbole[0]][startIndex].at, bis: reihen[symbole[0]][len - 1].at }, maerkte: symbole.length,
  };
}
