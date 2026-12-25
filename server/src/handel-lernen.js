// v5.10.0: Der Revolut-X-Bot lernt aus jedem abgeschlossenen Kauf + Verkauf (Kevins Wunsch: "mach, dass sie mit jedem
// Kauf und Verkauf lernt"). Reine Rechenregeln ohne Netz, ohne Aufträge – genutzt vom echten Bot UND vom Strategie-Test.
//
// Einfach erklärt: Nach jedem Verkauf schaut Friday auf die letzten Trades (insgesamt und pro Münze) und dreht an
// ein paar kleinen Stellschrauben – immer nur einen kleinen Schritt und erst, wenn genug Trades da sind:
//   • Kauf-Schwelle: Viele Fehlkäufe → Friday kauft nur noch bei stärkerem Signal. Läuft es gut → wieder etwas lockerer.
//   • Stopp-Abstand: Lief der Kurs oft erst ins Plus und dann auf den Stopp zurück → Stopp etwas weiter.
//     Wichtig: Der Einsatz richtet sich nach dem Risiko. Weiterer Stopp = kleinerer Einsatz, das Risiko bleibt gleich.
//   • Gewinnziel: Oft erreicht → Gewinner etwas länger laufen lassen. Oft Zeitlimit → Gewinne früher mitnehmen.
//   • Pro Münze: Einsatz-Gewicht (nur KLEINER, nie größer als Kevins Einstellung), längere Abkühlzeit nach
//     Verlusten in Folge, 24 Std. Pause für Münzen, die fast nur Verlust bringen.
//
// Leitplanken (fest, das Lernen kann sie nicht ändern): Budget, Risiko pro Kauf, Höchstanteil je Position,
// Verlustgrenze, max. Positionen und Trades pro Tag. Das Einsatz-Gewicht ist höchstens 1 (= 100 % von Kevins Einstellung).
// Ehrlich: Bei wenigen Trades ist vieles Zufall. Lernen ist kein Gewinnversprechen.

export const LERN_GRENZEN = Object.freeze({
  stopFaktor: [0.9, 1.3],     // Stopp-Abstand × 0,9 … 1,3 (danach gilt weiter die feste Spanne 1,5–6 %)
  zielFaktor: [0.8, 1.4],     // Gewinnziel × 0,8 … 1,4
  schwelleExtra: [0, 0.004],  // Kauf-Schwelle insgesamt + 0 … 0,4 Prozentpunkte
  paarSchwelle: [0, 0.004],   // Kauf-Schwelle je Münze + 0 … 0,4 Prozentpunkte
  gewicht: [0.5, 1],          // Einsatz je Münze 50 … 100 % – NIE über 100 %
  abkuehlFaktor: [1, 3],      // Abkühlzeit × 1 … 3
});
export const SCHRITT = Object.freeze({ faktor: 0.05, schwelle: 0.0005, gewicht: 0.1, abkuehl: 0.5 });
export const MIN_TRADES_GESAMT = 5;   // erst ab 5 Verkäufen wird an den allgemeinen Regeln gedreht
export const MIN_TRADES_PAAR = 3;     // erst ab 3 Verkäufen einer Münze wird an ihren Regeln gedreht
export const FENSTER_GESAMT = 12, FENSTER_PAAR = 8;
export const PAUSE_MS = 24 * 3600000;
const MAX_VERLAUF = 300, MAX_PROTOKOLL = 200;

const klemme = (x, [a, b]) => Math.max(a, Math.min(b, Number.isFinite(Number(x)) ? Number(x) : a));
const rund = (x, n = 6) => Math.round(Number(x) * 10 ** n) / 10 ** n;
export const NEUTRAL_GLOBAL = Object.freeze({ stopFaktor: 1, zielFaktor: 1, schwelleExtra: 0 });
export const NEUTRAL_PAAR = Object.freeze({ schwelleExtra: 0, gewicht: 1, abkuehlFaktor: 1, pauseBis: 0 });

export function leererLernZustand() {
  return { an: true, verlauf: [], global: { ...NEUTRAL_GLOBAL }, paare: {}, protokoll: [], zurueckgesetzt: null };
}

// Zustand aus der Datei laden und alle Werte in die Leitplanken zwingen (auch falls jemand die Datei von Hand ändert).
export function normalisiere(z) {
  const roh = z && typeof z === "object" ? z : {};
  const g = roh.global || {};
  const paare = {};
  for (const [s, p] of Object.entries(roh.paare || {})) {
    paare[s] = {
      schwelleExtra: klemme(p?.schwelleExtra ?? 0, LERN_GRENZEN.paarSchwelle),
      gewicht: klemme(p?.gewicht ?? 1, LERN_GRENZEN.gewicht),
      abkuehlFaktor: klemme(p?.abkuehlFaktor ?? 1, LERN_GRENZEN.abkuehlFaktor),
      pauseBis: Number(p?.pauseBis) > 0 ? Number(p.pauseBis) : 0,
    };
  }
  return {
    an: roh.an !== false,
    verlauf: Array.isArray(roh.verlauf) ? roh.verlauf.slice(-MAX_VERLAUF) : [],
    global: {
      stopFaktor: klemme(g.stopFaktor ?? 1, LERN_GRENZEN.stopFaktor),
      zielFaktor: klemme(g.zielFaktor ?? 1, LERN_GRENZEN.zielFaktor),
      schwelleExtra: klemme(g.schwelleExtra ?? 0, LERN_GRENZEN.schwelleExtra),
    },
    paare,
    protokoll: Array.isArray(roh.protokoll) ? roh.protokoll.slice(-MAX_PROTOKOLL) : [],
    zurueckgesetzt: roh.zurueckgesetzt || null,
  };
}

// Aus einem Verkaufs-Eintrag (und der verkauften Position) den kompakten Lern-Datensatz machen.
export function lernDatensatz(eintrag, pos = {}) {
  const basis = Number(eintrag.basis || pos.einsatz || eintrag.betrag || 0);
  const pnl = Number.isFinite(Number(eintrag.pnlNetto)) ? Number(eintrag.pnlNetto) : Number(eintrag.pnl) || 0;
  const e = Number(pos.einstieg), hoch = Number(pos.hoch);
  return {
    symbol: eintrag.symbol, zeit: eintrag.zeit || new Date().toISOString(), grund: eintrag.grund || "",
    pnlNetto: rund(pnl, 4), rendite: basis > 0 ? rund(pnl / basis) : 0,
    stopAbstand: Number(pos.stopAbstand) || null,
    hochProzent: e > 0 && hoch > 0 ? rund(hoch / e - 1) : null, // wie weit lief der Kurs höchstens ins Plus?
    haltedauerMin: Number.isFinite(Number(eintrag.haltedauerMin)) ? Number(eintrag.haltedauerMin) : null,
  };
}

// Alte Verkäufe (vor v5.10.0) als Startwissen übernehmen – ohne sofort etwas zu ändern.
export function ausAltenTrades(trades = []) {
  return [...trades].filter((t) => t.art === "Verkauf" && Number.isFinite(Number(t.pnl)))
    .sort((a, b) => String(a.zeit || "").localeCompare(String(b.zeit || "")))
    .map((t) => lernDatensatz(t, {}));
}

// Kennzahlen einer Liste von Lern-Datensätzen.
export function statistik(liste = []) {
  const n = liste.length;
  if (!n) return { n: 0, trefferquote: null, schnittRendite: null, stopQuote: 0, zielQuote: 0, zeitQuote: 0, knappeStopps: 0, fruehStopps: 0, verlusteInFolge: 0, gewinneInFolge: 0 };
  const gewinne = liste.filter((t) => t.pnlNetto > 0).length;
  const stopps = liste.filter((t) => t.grund === "Stop-Loss");
  const mitDaten = stopps.filter((t) => t.hochProzent != null && t.stopAbstand > 0);
  let verlusteInFolge = 0, gewinneInFolge = 0;
  for (const t of [...liste].reverse()) { if (t.pnlNetto <= 0) verlusteInFolge++; else break; }
  for (const t of [...liste].reverse()) { if (t.pnlNetto > 0) gewinneInFolge++; else break; }
  return {
    n, trefferquote: gewinne / n,
    schnittRendite: liste.reduce((s, t) => s + (Number(t.rendite) || 0), 0) / n,
    stopQuote: stopps.length / n,
    zielQuote: liste.filter((t) => t.grund === "Gewinnziel").length / n,
    zeitQuote: liste.filter((t) => t.grund === "Zeitlimit").length / n,
    // Stopp, obwohl der Kurs vorher schon ein gutes Stück im Plus war → Stopp war wohl zu eng
    knappeStopps: mitDaten.length ? mitDaten.filter((t) => t.hochProzent >= 0.5 * t.stopAbstand).length / mitDaten.length : 0,
    // Stopp, ohne dass der Kurs je nennenswert stieg → der Kauf selbst war schlecht
    fruehStopps: mitDaten.filter((t) => t.hochProzent < 0.2 * t.stopAbstand).length / n,
    verlusteInFolge, gewinneInFolge,
  };
}

const pz = (x) => `${(x * 100).toFixed(2).replace(".", ",")} %`;
const fx = (x) => `×${x.toFixed(2).replace(".", ",")}`;
export const FELD_NAMEN = {
  stopFaktor: "Stopp-Abstand", zielFaktor: "Gewinnziel", schwelleExtra: "Kauf-Schwelle (zusätzlich)",
  gewicht: "Einsatz", abkuehlFaktor: "Abkühlzeit", pauseBis: "Pause",
};
export function wertText(feld, v) {
  if (feld === "schwelleExtra") return `+${pz(v)}`;
  if (feld === "gewicht") return `${Math.round(v * 100)} %`;
  if (feld === "pauseBis") return v ? `bis ${new Date(v).toLocaleString("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}` : "keine";
  return fx(v);
}

// Kernstück: nach jedem Verkauf lernen. Gibt den neuen Zustand und die Liste der Änderungen (mit Grund) zurück.
export function lerneAusTrade(zustand, datensatz, now = Date.now()) {
  const z = normalisiere(zustand);
  z.verlauf = [...z.verlauf, datensatz].slice(-MAX_VERLAUF);
  const aenderungen = [];
  if (!z.an) return { zustand: z, aenderungen }; // Lernen aus: Trade merken, aber nichts verstellen

  const setze = (bereich, ziel, feld, neu, grenzen, grund) => {
    const alt = ziel[feld], wert = rund(klemme(neu, grenzen));
    if (Math.abs(wert - alt) < 1e-9) return;
    ziel[feld] = wert;
    aenderungen.push({ zeit: new Date(now).toISOString(), bereich, feld, von: alt, nach: wert, grund, ausTrade: `${datensatz.symbol} ${datensatz.pnlNetto >= 0 ? "+" : ""}${datensatz.pnlNetto.toFixed(2).replace(".", ",")} € (${datensatz.grund || "–"})` });
  };

  // ---- allgemeine Regeln (alle Münzen) ----
  const alle = z.verlauf.slice(-FENSTER_GESAMT), s = statistik(alle), g = z.global;
  if (s.n >= MIN_TRADES_GESAMT) {
    if (s.stopQuote >= 0.4 && s.knappeStopps >= 0.5)
      setze("alle", g, "stopFaktor", g.stopFaktor + SCHRITT.faktor, LERN_GRENZEN.stopFaktor, "Stopp war oft zu eng: Der Kurs lief erst ins Plus und fiel dann auf den Stopp. Stopp etwas weiter, Einsatz dafür kleiner (Risiko bleibt gleich).");
    else if (s.stopQuote <= 0.15 && s.trefferquote >= 0.55 && g.stopFaktor > 1)
      setze("alle", g, "stopFaktor", g.stopFaktor - SCHRITT.faktor, LERN_GRENZEN.stopFaktor, "Stopp wurde kaum gebraucht: Friday nimmt ihn wieder etwas enger.");
    if (s.zielQuote >= 0.4 && s.trefferquote >= 0.5)
      setze("alle", g, "zielFaktor", g.zielFaktor + SCHRITT.faktor, LERN_GRENZEN.zielFaktor, "Gewinnziel wurde oft erreicht: Friday lässt Gewinner etwas länger laufen.");
    else if (s.zeitQuote >= 0.35 || (s.n >= 8 && s.zielQuote <= 0.1 && s.trefferquote < 0.5))
      setze("alle", g, "zielFaktor", g.zielFaktor - SCHRITT.faktor, LERN_GRENZEN.zielFaktor, "Gewinnziel wurde selten erreicht: Friday nimmt Gewinne etwas früher mit.");
    if (s.trefferquote < 0.4 || s.fruehStopps >= 0.4)
      setze("alle", g, "schwelleExtra", g.schwelleExtra + SCHRITT.schwelle, LERN_GRENZEN.schwelleExtra, `Zu viele Fehlkäufe (Treffer ${Math.round(s.trefferquote * 100)} %): Friday kauft nur noch bei stärkerem Anstieg.`);
    else if (s.trefferquote >= 0.6 && s.schnittRendite > 0)
      setze("alle", g, "schwelleExtra", g.schwelleExtra - SCHRITT.schwelle, LERN_GRENZEN.schwelleExtra, `Läuft gut (Treffer ${Math.round(s.trefferquote * 100)} %): Kauf-Schwelle wieder etwas lockerer.`);
  }

  // ---- Regeln je Münze ----
  const sym = datensatz.symbol;
  const p = z.paare[sym] ? { ...z.paare[sym] } : { ...NEUTRAL_PAAR };
  const eigene = z.verlauf.filter((t) => t.symbol === sym).slice(-FENSTER_PAAR), ps = statistik(eigene);
  if (ps.verlusteInFolge >= 2)
    setze(sym, p, "abkuehlFaktor", p.abkuehlFaktor + SCHRITT.abkuehl, LERN_GRENZEN.abkuehlFaktor, `${ps.verlusteInFolge} Verluste in Folge: Friday wartet nach einem Verkauf länger, bevor sie diese Münze wieder kauft.`);
  else if (datensatz.pnlNetto > 0 && p.abkuehlFaktor > 1)
    setze(sym, p, "abkuehlFaktor", p.abkuehlFaktor - SCHRITT.abkuehl, LERN_GRENZEN.abkuehlFaktor, "Wieder ein Gewinn: Abkühlzeit wird kürzer.");
  if (ps.n >= MIN_TRADES_PAAR) {
    if (ps.schnittRendite < 0)
      setze(sym, p, "gewicht", p.gewicht - SCHRITT.gewicht, LERN_GRENZEN.gewicht, "Diese Münze bringt im Schnitt Verlust: kleinerer Einsatz.");
    else if (ps.schnittRendite > 0 && ps.trefferquote >= 0.5 && p.gewicht < 1)
      setze(sym, p, "gewicht", p.gewicht + SCHRITT.gewicht, LERN_GRENZEN.gewicht, "Diese Münze läuft wieder: Einsatz steigt zurück Richtung deiner Einstellung (nie darüber).");
    if (ps.verlusteInFolge >= 2)
      setze(sym, p, "schwelleExtra", p.schwelleExtra + SCHRITT.schwelle, LERN_GRENZEN.paarSchwelle, "Fehlkäufe bei dieser Münze: Friday braucht hier ein stärkeres Signal.");
    else if (ps.trefferquote >= 0.6 && ps.schnittRendite > 0)
      setze(sym, p, "schwelleExtra", p.schwelleExtra - SCHRITT.schwelle, LERN_GRENZEN.paarSchwelle, "Gute Treffer bei dieser Münze: Kauf-Schwelle wieder lockerer.");
  }
  if (ps.n >= 5 && ps.trefferquote <= 0.2 && ps.schnittRendite < 0 && !(p.pauseBis > now))
    setze(sym, p, "pauseBis", now + PAUSE_MS, [0, Number.MAX_SAFE_INTEGER], `Nur ${Math.round(ps.trefferquote * 100)} % Treffer bei dieser Münze: 24 Std. Pause.`);
  z.paare[sym] = p;

  z.protokoll = [...z.protokoll, ...aenderungen].slice(-MAX_PROTOKOLL);
  return { zustand: z, aenderungen };
}

// Was gilt gerade für eine Münze? Bei ausgeschaltetem Lernen: alles neutral (= feste Regeln wie vor v5.10.0).
export function anpassungFuer(zustand, symbol, now = Date.now()) {
  const z = zustand && zustand.global ? zustand : normalisiere(zustand);
  if (z.an === false) return { aktiv: false, ...NEUTRAL_GLOBAL, gewicht: 1, abkuehlFaktor: 1, pauseBis: 0 };
  const g = z.global || NEUTRAL_GLOBAL, p = (z.paare || {})[symbol] || NEUTRAL_PAAR;
  return {
    aktiv: true,
    stopFaktor: klemme(g.stopFaktor, LERN_GRENZEN.stopFaktor),
    zielFaktor: klemme(g.zielFaktor, LERN_GRENZEN.zielFaktor),
    schwelleExtra: klemme(g.schwelleExtra, LERN_GRENZEN.schwelleExtra) + klemme(p.schwelleExtra, LERN_GRENZEN.paarSchwelle),
    gewicht: klemme(p.gewicht, LERN_GRENZEN.gewicht),
    abkuehlFaktor: klemme(p.abkuehlFaktor, LERN_GRENZEN.abkuehlFaktor),
    pauseBis: Number(p.pauseBis) > now ? Number(p.pauseBis) : 0,
  };
}

export function zuruecksetzen(zustand, now = Date.now()) {
  const z = normalisiere(zustand);
  return { ...leererLernZustand(), an: z.an, verlauf: z.verlauf, zurueckgesetzt: new Date(now).toISOString(),
    protokoll: [...z.protokoll, { zeit: new Date(now).toISOString(), bereich: "alle", feld: "reset", grund: "Gelerntes zurückgesetzt: wieder die festen Grundregeln." }].slice(-MAX_PROTOKOLL) };
}

// v14.0.0 Feinschliff: genauer Lern-Bericht – NUR Auswertung, ändert keine Regel und keinen Auftrag.
// Zeigt, woraus Friday lernt: Ergebnis je Ausstiegsgrund, Gewinn-/Verlustgröße, Gewinnfaktor, Erwartungswert,
// Haltedauer, Tageszeit, stärkste/schwächste Münze, und wie belastbar das alles schon ist.
const TAGESZEITEN = [["Nacht", 0, 6], ["Morgen", 6, 12], ["Nachmittag", 12, 18], ["Abend", 18, 24]];
function stundeBerlin(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const h = parseInt(new Intl.DateTimeFormat("de-DE", { hour: "numeric", hourCycle: "h23", timeZone: "Europe/Berlin" }).format(d), 10); // „17 Uhr“
  return Number.isFinite(h) ? h % 24 : null;
}
const schnitt = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
const pzText = (x) => `${x >= 0 ? "+" : "−"}${Math.abs(x * 100).toFixed(2).replace(".", ",")} %`;

export function lernBericht(verlauf = []) {
  const liste = (Array.isArray(verlauf) ? verlauf : []).filter((t) => t && Number.isFinite(Number(t.pnlNetto)));
  const n = liste.length;
  const leer = { n, sicherheit: "keine", erkenntnisse: [n ? "" : "Noch kein Verkauf – Friday sammelt erst Erfahrung."].filter(Boolean) };
  if (!n) return leer;
  const gew = liste.filter((t) => t.pnlNetto > 0), verl = liste.filter((t) => t.pnlNetto <= 0);
  const summeGew = gew.reduce((s, t) => s + t.pnlNetto, 0), summeVerl = Math.abs(verl.reduce((s, t) => s + t.pnlNetto, 0));
  const r = (a) => schnitt(a.map((t) => Number(t.rendite) || 0));
  const ausstiege = {};
  for (const t of liste) {
    const g = ["Stop-Loss", "Gewinnziel", "Zeitlimit"].includes(t.grund) ? t.grund : "Sonstiges";
    (ausstiege[g] ||= []).push(t);
  }
  const ausstiegTabelle = Object.entries(ausstiege).map(([grund, a]) => ({ grund, n: a.length, anteil: a.length / n, schnittRendite: r(a), summe: a.reduce((s, t) => s + t.pnlNetto, 0) }))
    .sort((a, b) => b.n - a.n);
  const tageszeit = TAGESZEITEN.map(([name, von, bis]) => {
    const a = liste.filter((t) => { const h = stundeBerlin(t.zeit); return h != null && h >= von && h < bis; });
    return { name, n: a.length, trefferquote: a.length ? a.filter((t) => t.pnlNetto > 0).length / a.length : null, schnittRendite: r(a) };
  });
  const proMuenze = {};
  for (const t of liste) (proMuenze[t.symbol] ||= []).push(t);
  const muenzen = Object.entries(proMuenze).filter(([, a]) => a.length >= 2)
    .map(([symbol, a]) => ({ symbol, n: a.length, summe: a.reduce((s, t) => s + t.pnlNetto, 0), schnittRendite: r(a) }))
    .sort((a, b) => b.summe - a.summe);
  const halteG = schnitt(gew.map((t) => t.haltedauerMin).filter((x) => Number.isFinite(x)));
  const halteV = schnitt(verl.map((t) => t.haltedauerMin).filter((x) => Number.isFinite(x)));
  const bericht = {
    n,
    sicherheit: n < 10 ? "gering" : n < 30 ? "mittel" : "solide",
    trefferquote: gew.length / n,
    schnittGewinn: gew.length ? r(gew) : null,
    schnittVerlust: verl.length ? r(verl) : null,
    gewinnFaktor: summeVerl > 0 ? summeGew / summeVerl : (summeGew > 0 ? null : 0),
    erwartung: r(liste),
    summe: liste.reduce((s, t) => s + t.pnlNetto, 0),
    haltedauer: { gewinnMin: halteG != null ? Math.round(halteG) : null, verlustMin: halteV != null ? Math.round(halteV) : null },
    ausstiege: ausstiegTabelle, tageszeit,
    beste: muenzen[0] && muenzen[0].summe > 0 ? muenzen[0] : null,
    schwaechste: muenzen.length && muenzen.at(-1).summe < 0 ? muenzen.at(-1) : null,
  };
  const e = [];
  e.push(`${n} Verkäufe ausgewertet, ${Math.round(bericht.trefferquote * 100)} % davon mit Gewinn. Im Schnitt ${pzText(bericht.erwartung)} je Trade.`);
  if (bericht.schnittGewinn != null && bericht.schnittVerlust != null) {
    const verh = Math.abs(bericht.schnittGewinn / (bericht.schnittVerlust || -1e-9));
    e.push(`Gewinner bringen im Schnitt ${pzText(bericht.schnittGewinn)}, Verlierer kosten ${pzText(bericht.schnittVerlust)} – ${verh >= 1 ? `Gewinne sind ${verh.toFixed(1).replace(".", ",")}-mal so groß wie Verluste` : `Verluste sind größer als Gewinne (Verhältnis ${verh.toFixed(2).replace(".", ",")})`}.`);
  }
  if (bericht.gewinnFaktor != null && verl.length && gew.length) e.push(`Gewinnfaktor ${bericht.gewinnFaktor.toFixed(2).replace(".", ",")} (über 1 heißt: unterm Strich mehr gewonnen als verloren).`);
  const haupt = ausstiegTabelle[0];
  if (haupt && haupt.n >= 2) e.push(`Häufigster Ausstieg: ${haupt.grund} (${Math.round(haupt.anteil * 100)} %, im Schnitt ${pzText(haupt.schnittRendite || 0)}).`);
  if (halteG != null && halteV != null && Math.abs(halteG - halteV) >= 30) e.push(`Gewinner hält Friday im Schnitt ${Math.round(halteG)} Minuten, Verlierer ${Math.round(halteV)} Minuten.`);
  const zeiten = tageszeit.filter((z) => z.n >= 3).sort((a, b) => (b.schnittRendite ?? 0) - (a.schnittRendite ?? 0));
  if (zeiten.length >= 2 && (zeiten[0].schnittRendite ?? 0) - (zeiten.at(-1).schnittRendite ?? 0) > 0.003)
    e.push(`Beste Tageszeit bisher: ${zeiten[0].name} (${pzText(zeiten[0].schnittRendite)}), schwächste: ${zeiten.at(-1).name} (${pzText(zeiten.at(-1).schnittRendite)}).`);
  if (bericht.beste) e.push(`Stärkste Münze: ${bericht.beste.symbol.split("-")[0]} (${bericht.beste.n} Trades, ${bericht.beste.summe >= 0 ? "+" : ""}${bericht.beste.summe.toFixed(2).replace(".", ",")} €).`);
  if (bericht.schwaechste) e.push(`Schwächste Münze: ${bericht.schwaechste.symbol.split("-")[0]} (${bericht.schwaechste.n} Trades, −${Math.abs(bericht.schwaechste.summe).toFixed(2).replace(".", ",")} €).`);
  e.push(bericht.sicherheit === "gering" ? "Ehrlich: Unter 10 Verkäufen ist das noch viel Zufall." : bericht.sicherheit === "mittel" ? "Die Zahlen werden langsam belastbar, sind aber noch kein Beweis." : "Genug Verkäufe für eine belastbare Tendenz – trotzdem kein Gewinnversprechen.");
  bericht.erkenntnisse = e;
  return bericht;
}

// Übersicht fürs Handels-Fenster.
export function lernUebersicht(zustand, now = Date.now()) {
  const z = normalisiere(zustand);
  const s = statistik(z.verlauf.slice(-FENSTER_GESAMT));
  const paare = Object.entries(z.paare).map(([symbol, p]) => {
    const st = statistik(z.verlauf.filter((t) => t.symbol === symbol).slice(-FENSTER_PAAR));
    return { symbol, ...p, pausiert: p.pauseBis > now, trades: z.verlauf.filter((t) => t.symbol === symbol).length, trefferquote: st.trefferquote, schnittRendite: st.schnittRendite };
  }).sort((a, b) => b.trades - a.trades);
  const abweichend = paare.filter((p) => p.gewicht < 1 || p.schwelleExtra > 0 || p.abkuehlFaktor > 1 || p.pausiert).length;
  const g = z.global;
  const globalGeaendert = g.stopFaktor !== 1 || g.zielFaktor !== 1 || g.schwelleExtra !== 0;
  return {
    an: z.an, trades: z.verlauf.length, fenster: s, global: g, paare, abweichend, globalGeaendert,
    protokoll: z.protokoll.slice(-40).reverse(), zurueckgesetzt: z.zurueckgesetzt,
    bericht: lernBericht(z.verlauf),
    mindestTrades: { gesamt: MIN_TRADES_GESAMT, paar: MIN_TRADES_PAAR }, grenzen: LERN_GRENZEN,
    phase: z.verlauf.length < MIN_TRADES_GESAMT ? `sammelt noch (${z.verlauf.length} von ${MIN_TRADES_GESAMT} Verkäufen)` : "lernt mit jedem Verkauf",
  };
}
