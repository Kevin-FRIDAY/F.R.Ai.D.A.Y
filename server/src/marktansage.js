// F.R.Ai.D.A.Y Markt-Ansage (v10.11.0): Friday öffnet beim Reden über den Markt immer das Fenster, über das sie gerade spricht.
// „Gold steigt“ → Gold offen. „Der Dollar schwankt“ → Dollar offen. „Euro gegen Dollar“ → beide nebeneinander.
// Der Server sucht in der fertigen Antwort Satz für Satz, welche Märkte vorkommen (res.marktansage), das Dashboard
// (dashboard/kursansage.js) öffnet die Fenster, sobald die Stimme bei diesem Satz ist (Ereignis „friday-spricht“).
import { KATALOG } from "./marktplus.js";

// Gesprochen heißt „Dollar“ meist der Dollar selbst (Dollar-Index), „Euro“ der Euro zum Dollar.
// Mehrdeutige Kürzel (sol, ada, eth, dow, meta, gas …) zählen nur, wenn wirklich über den Markt geredet wird – das
// prüft istMarktGespraech(); trotzdem lassen wir die ganz kurzen Allerweltswörter hier weg.
const WEG = new Set(["sol", "ada", "eth", "meta", "novo", "alu", "dow", "gas", "mais", "reis", "rind", "rinder", "schwein", "schweine", "holz", "eisen", "zucker", "kaffee", "euro dollar", "euro", "dollar", "s", "s p 500", "s und p", "cac", "smi"]);
const EXTRA = [
  { symbol: "EURUSD=X", name: "Euro", worte: ["euro", "eur usd", "euro dollar", "euro zum dollar", "euro kurs", "eurokurs", "gemeinschaftswährung"] },
  { symbol: "DX-Y.NYB", name: "US-Dollar", worte: ["dollar", "us dollar", "us-dollar", "greenback", "dollarkurs", "dollar index", "dollarindex", "dxy"] },
  { symbol: "BZ=F", worte: ["ölpreis", "ölpreise", "rohöl", "erdöl", "öl"] },
  { symbol: "NG=F", worte: ["erdgas", "gaspreis", "gaspreise"] },
  { symbol: "^DJI", worte: ["dow jones"] },
];
const WAEHRUNG = new Set(["euro", "dollar", "us dollar", "us-dollar", "pfund", "franken", "yen", "lira", "zloty", "yuan"]);

let tabelle = null;
/** [{symbol, name, gruppe, worte:[…]}] – auch fürs Dashboard. */
export function marktWorte() {
  if (tabelle) return tabelle;
  const map = new Map();
  for (const m of KATALOG) {
    const worte = [m.name.toLowerCase().replace(/\s*\(.*\)$/, ""), ...m.worte].filter((w) => w.length > 1 && !WEG.has(w));
    map.set(m.symbol, { symbol: m.symbol, name: m.name, gruppe: m.gruppe, worte: [...new Set(worte)] });
  }
  for (const e of EXTRA) {
    const alt = map.get(e.symbol) || { symbol: e.symbol, name: e.name, gruppe: "devisen", worte: [] };
    map.set(e.symbol, { ...alt, name: e.name || alt.name, worte: [...new Set([...e.worte, ...alt.worte])] });
  }
  // „Euro → US-Dollar“ liest sich als eigenes Fenster komisch: Euro heißt hier einfach „Euro“.
  tabelle = [...map.values()].filter((m) => m.worte.length);
  return tabelle;
}

const BU = "a-zäöüß0-9";
const esc = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/[\s-]+/g, "[\\s-]+");
let muster = null;
function alleMuster() {
  if (muster) return muster;
  muster = [];
  for (const m of marktWorte()) {
    for (const w of m.worte) {
      muster.push({ m, w, re: new RegExp(`(^|[^${BU}])(${esc(w)})(preise?|kurse?s?|aktien?|index|s|es|n)?(?=$|[^${BU}])`, "g") });
    }
  }
  return muster;
}

/** Märkte in einem Satz, in der Reihenfolge, in der sie vorkommen. „3.900 Euro“ (Einheit) zählt nicht als Euro. */
export function maerkteImSatz(satz) {
  const t = String(satz || "").toLowerCase();
  const treffer = [];
  for (const { m, w, re } of alleMuster()) {
    re.lastIndex = 0;
    let r;
    while ((r = re.exec(t))) {
      const ab = r.index + r[1].length;
      const davor = t.slice(Math.max(0, ab - 24), ab);
      if (WAEHRUNG.has(w) && /(\d[\d.,]*|hundert|tausend|millionen?|milliarden?|mio\.?|mrd\.?|zwei|drei|vier|fünf|zehn)\s*$/.test(davor)) continue;
      treffer.push({ m, ab, len: r[2].length + (r[3] || "").length });
    }
  }
  // Längster Treffer gewinnt bei Überschneidung („Euro Stoxx“ statt „Euro“).
  treffer.sort((a, b) => b.len - a.len || a.ab - b.ab);
  const belegt = [], gewaehlt = [];
  for (const tr of treffer) {
    if (belegt.some(([a, e]) => tr.ab < e && tr.ab + tr.len > a)) continue;
    belegt.push([tr.ab, tr.ab + tr.len]);
    gewaehlt.push(tr);
  }
  gewaehlt.sort((a, b) => a.ab - b.ab);
  const symbole = [];
  for (const g of gewaehlt) if (!symbole.includes(g.m.symbol)) symbole.push(g.m.symbol);
  return symbole;
}

export const saetze = (text) => String(text || "").replace(/\[[a-zäöü]+\]/gi, " ").replace(/\s+/g, " ").trim()
  .split(/(?<=[.!?…])\s+(?=[^a-zäöü])/).map((s) => s.trim()).filter(Boolean);

const MARKT_FRAGE = /\b(markt|märkte|maerkte|börse|boerse|börsen|kurs|kurse|aktie|aktien|anleihe|anleger|rohstoff|rohstoffe|krypto|devisen|wechselkurs|währung|währungen|inflation|zinsen|leitzins|fed|ezb|traden|trading|investier\w*|anlage|depot|gold|silber|platin|kupfer|ölpreis|dollar|euro|bitcoin|ethereum|solana|dax|nasdaq|dow|s&p|wirtschaft)\b/i;
const MARKT_AKTION = (a) => typeof a === "string" && (/^(kurs|marktplus):/.test(a) || ["markt_plus", "traden", "markt_radar", "marktplus"].includes(a));

/** Geht es in Frage oder Antwort um den Markt? Nur dann gehen Fenster auf (sonst öffnet „das kostet 5 Euro“ nichts). */
export function istMarktGespraech(frage, actions = []) {
  return (actions || []).some(MARKT_AKTION) || MARKT_FRAGE.test(String(frage || ""));
}

/** Hängt { saetze:[{t, s:[symbol]}], maerkte:[{symbol,name,gruppe}] } an und die Aktion „marktansage“. */
export function marktansageMarkieren(res, opts = {}) {
  if (!res || typeof res !== "object" || res.fehler || opts?.mode === "translate") return res;
  const text = res.sprechen || res.answer;
  if (!text || !istMarktGespraech(opts?.text, res.actions)) return res;
  const liste = saetze(text).map((t) => ({ t, s: maerkteImSatz(t) }));
  const alle = [...new Set(liste.flatMap((x) => x.s))];
  if (!alle.length) return res;
  const info = new Map(marktWorte().map((m) => [m.symbol, m]));
  return {
    ...res,
    actions: [...(res.actions || []), "marktansage"],
    marktansage: { saetze: liste, maerkte: alle.slice(0, 12).map((s) => ({ symbol: s, name: info.get(s)?.name || s, gruppe: info.get(s)?.gruppe || "" })) },
  };
}
