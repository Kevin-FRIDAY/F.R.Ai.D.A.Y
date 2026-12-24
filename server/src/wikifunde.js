// F.R.Ai.D.A.Y Wikipedia-Funde (v10.9.0): Kevins Wunsch „Friday hat gesagt, sie hat was aus Wikipedia geholt –
// das soll sie mir zeigen“. Jedes Nachschlagen bei Wikipedia (Claude-Werkzeug „lookup“ und Offline-Gehirn)
// wird hier gemerkt: Titel, Zusammenfassung, Bild, Link, Frage und Zeit. Das Dashboard öffnet danach das
// Fenster „Wikipedia-Fund“ (dashboard/wikifund.js). Per Sprache: „zeig mir, was du aus Wikipedia geholt hast“.
// Speicher: data/wiki-funde.json (die letzten 50 Funde), wird bei Updates nicht überschrieben.
// v10.9.0: Nicht nur Wikipedia – alles, was Friday holt, wird ein Fund mit eigener Art (Kevins Wunsch
// „Infos, Bilder, Artikel, Berichte, Dokumente“): info (Wikipedia), artikel (Websuche), bericht (Nachrichten),
// dokument (eigene Unterlagen), bild (Wikimedia Commons). Jede Art hat im Fenster ihr eigenes Aussehen.
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "./config.js";

const MAX = 50;
const DATEI = () => path.join(DATA_DIR, "wiki-funde.json");

function ladeAlle() {
  try {
    const d = JSON.parse(fs.readFileSync(DATEI(), "utf8"));
    return Array.isArray(d) ? d : [];
  } catch { return []; }
}

function speichere(liste) {
  try {
    fs.mkdirSync(path.dirname(DATEI()), { recursive: true });
    const tmp = `${DATEI()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(liste.slice(0, MAX), null, 1));
    fs.renameSync(tmp, DATEI());
  } catch (e) { console.error("Wikipedia-Funde speichern:", e.message); }
}

const sicher = (u) => (/^https:\/\//i.test(String(u || "")) ? String(u).slice(0, 600) : "");
// Wikimedia-Vorschaubilder sind nur 320 px breit – fürs große Bild im Fenster dieselbe Datei in 800 px.
const gross = (u) => (/upload\.wikimedia\.org\/.+\/\d+px-/.test(u) ? u.replace(/\/\d+px-([^/]+)$/, "/800px-$1") : u);

/** Merkt einen Fund aus getWiki() ({titel, zusammenfassung, link, bild}). Gibt die id zurück (oder null). */
export function merke(fund, { frage = "", quelle = "claude" } = {}) {
  if (!fund || fund.error || !fund.titel || !fund.zusammenfassung) return null;
  const _art = "info";
  const liste = ladeAlle();
  const jetzt = new Date().toISOString();
  // Gleicher Artikel kurz hintereinander: nur nach oben holen, nicht doppelt speichern.
  const alt = liste.findIndex((f) => (f.art || "info") === "info" && f.titel === fund.titel);
  if (alt >= 0) {
    const [f] = liste.splice(alt, 1);
    Object.assign(f, { zeit: jetzt, frage: String(frage || f.frage || "").slice(0, 200), zusammenfassung: String(fund.zusammenfassung).slice(0, 4000), bild: sicher(fund.bild) || f.bild, bildGross: gross(sicher(fund.bild)) || f.bildGross, link: sicher(fund.link) || f.link });
    liste.unshift(f);
    speichere(liste);
    return f.id;
  }
  const id = `w${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  liste.unshift({
    id, art: _art, zeit: jetzt, quelle, quelleName: "Wikipedia",
    frage: String(frage || "").slice(0, 200),
    titel: String(fund.titel).slice(0, 200),
    zusammenfassung: String(fund.zusammenfassung).slice(0, 4000),
    bild: sicher(fund.bild),
    bildGross: gross(sicher(fund.bild)),
    link: sicher(fund.link),
  });
  speichere(liste);
  return id;
}

const kurz = (t, n) => String(t ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const ARTEN = new Set(["info", "artikel", "bericht", "dokument", "bild", "akte"]);

/** Merkt einen beliebigen Fund: { art, titel, zusammenfassung?, bild?, link?, eintraege?: [{titel,text,link,bild,meta}] }. */
export function merkeFund(f, { frage = "", quelle = "claude" } = {}) {
  if (!f || !f.titel || !ARTEN.has(f.art)) return null;
  const eintraege = (Array.isArray(f.eintraege) ? f.eintraege : []).slice(0, 12).map((e) => ({
    titel: kurz(e.titel, 240), text: kurz(e.text, 1600), link: sicher(e.link), bild: sicher(e.bild), bildGross: gross(sicher(e.bildGross || e.bild)), meta: kurz(e.meta, 160),
  })).filter((e) => e.titel || e.text || e.bild);
  if (!eintraege.length && !f.zusammenfassung) return null;
  const liste = ladeAlle();
  const alt = liste.findIndex((x) => (x.art || "info") === f.art && x.titel === kurz(f.titel, 200));
  if (alt >= 0) liste.splice(alt, 1);
  const id = `w${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  liste.unshift({
    id, art: f.art, zeit: new Date().toISOString(), quelle, quelleName: kurz(f.quelleName, 80),
    frage: kurz(frage, 200), titel: kurz(f.titel, 200), zusammenfassung: kurz(f.zusammenfassung, 4000),
    bild: sicher(f.bild), bildGross: gross(sicher(f.bild)), link: sicher(f.link), eintraege,
  });
  speichere(liste);
  return id;
}

const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };

/** Macht aus einem Werkzeug-Ergebnis einen Fund (oder null, wenn es nichts zu zeigen gibt). Gibt die id zurück. */
export function ausWerkzeug(name, input = {}, r = {}) {
  if (!r || r.error) return null;
  try {
    if (name === "lookup") return r.fund_id || null;
    if (name === "world_news" && r.land && Array.isArray(r.schlagzeilen) && r.schlagzeilen.length) {
      return merkeFund({ art: "bericht", titel: `Lage in ${r.land}`, quelleName: "Nachrichten",
        zusammenfassung: `${r.schlagzeilen.length} aktuelle Schlagzeilen aus ${r.land}.`,
        eintraege: r.schlagzeilen.map((z) => { const m = String(z).match(/^(.*)\s\(([^()]+)\)$/); return { titel: m ? m[1] : z, meta: m ? m[2] : "" }; }) }, { frage: input.country || r.land });
    }
    if (name === "world_news" && Array.isArray(r) && r.length) {
      return merkeFund({ art: "bericht", titel: "Weltlage", quelleName: "Nachrichten", zusammenfassung: `Die ${r.length} Länder mit den meisten Meldungen gerade.`,
        eintraege: r.map((c) => ({ titel: c.land, text: typeof c.top === "string" ? c.top : c.top?.title || "", meta: `${c.meldungen} Meldungen` })) }, { frage: "Weltlage" });
    }
    if (name === "dokumente_suchen" && Array.isArray(r.stellen) && r.stellen.length) {
      return merkeFund({ art: "dokument", titel: input.frage || "Deine Unterlagen", quelleName: "Deine Unterlagen",
        zusammenfassung: `${r.stellen.length} passende Stelle${r.stellen.length === 1 ? "" : "n"} in deinen Unterlagen.`,
        eintraege: r.stellen.map((x) => ({ titel: x.quelle, text: x.text })) }, { frage: input.frage });
    }
    if (name === "bilder_suchen" && Array.isArray(r.bilder) && r.bilder.length) {
      return merkeFund({ art: "bild", titel: input.suche || "Bilder", quelleName: "Wikimedia Commons", bild: r.bilder[0].bild,
        zusammenfassung: `${r.bilder.length} freie Bilder zu „${input.suche}“.`,
        eintraege: r.bilder.map((b) => ({ titel: b.titel, bild: b.bild, link: b.link, meta: [b.urheber, b.lizenz].filter(Boolean).join(" · ") })) }, { frage: input.suche });
    }
  } catch (e) { console.error("Fund merken:", e.message); }
  return null;
}

/** Ergebnisse der Claude-Websuche (server_tool_use + web_search_tool_result) als Artikel-Fund. */
export function ausWebsuche(content = []) {
  const ids = [];
  for (const b of content) {
    if (b?.type !== "web_search_tool_result" || !Array.isArray(b.content)) continue;
    const frage = content.find((x) => x?.type === "server_tool_use" && x.id === b.tool_use_id)?.input?.query || "Websuche";
    const treffer = b.content.filter((x) => x?.type === "web_search_result" && x.url);
    if (!treffer.length) continue;
    const id = merkeFund({ art: "artikel", titel: frage, quelleName: "Websuche",
      zusammenfassung: `${treffer.length} Artikel aus dem Netz zu „${frage}“.`,
      eintraege: treffer.slice(0, 8).map((x) => ({ titel: x.title || host(x.url), link: x.url, meta: [host(x.url), x.page_age].filter(Boolean).join(" · ") })) }, { frage });
    if (id) ids.push(id);
  }
  return ids;
}

// --- Bilder suchen (Wikimedia Commons, frei, ohne Schlüssel) ---
export const BILDER_WERKZEUG = {
  name: "bilder_suchen",
  description: "Sucht freie Fotos und Bilder bei Wikimedia Commons (z. B. 'Eiffelturm', 'Tiger', 'Mars Oberfläche'). Kostenlos. Das Dashboard zeigt sie als Bilder-Fenster. Nimm es, wenn Boss Bilder/Fotos sehen will.",
  input_schema: { type: "object", properties: { suche: { type: "string", description: "Wonach gesucht wird, gern auf Englisch für mehr Treffer" } }, required: ["suche"] },
};
const ohneHtml = (h) => String(h || "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
export async function bilderSuchen(suche) {
  const q = String(suche || "").trim().slice(0, 120);
  if (!q) return { error: "Wonach soll ich suchen?" };
  const url = `https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2&generator=search&gsrnamespace=6&gsrlimit=10&gsrsearch=${encodeURIComponent(`${q} filetype:bitmap`)}&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=800`;
  const r = await fetch(url, { headers: { "User-Agent": "F.R.Ai.D.A.Y/1.0" }, signal: AbortSignal.timeout(12000) });
  if (!r.ok) return { error: `Wikimedia Commons antwortet nicht (${r.status}).` };
  const d = await r.json();
  const bilder = (d.query?.pages || []).map((p) => {
    const ii = p.imageinfo?.[0] || {}, m = ii.extmetadata || {};
    return { titel: ohneHtml(m.ObjectName?.value) || String(p.title || "").replace(/^File:|\.[a-z]+$/gi, ""), bild: ii.thumburl || ii.url, link: ii.descriptionurl, urheber: ohneHtml(m.Artist?.value).slice(0, 80), lizenz: ohneHtml(m.LicenseShortName?.value) };
  }).filter((b) => /^https:/.test(b.bild || "")).slice(0, 8);
  if (!bilder.length) return { error: `Zu „${q}“ habe ich keine freien Bilder gefunden.` };
  return { bilder, hinweis: "Das Dashboard zeigt die Bilder als Fenster. Beschreib kurz, was zu sehen ist, ohne Links vorzulesen." };
}

export function liste() { return ladeAlle(); }
export function hole(id) { return ladeAlle().find((f) => f.id === id) || null; }
export function letzter() { return ladeAlle()[0] || null; }

const ZEIG = /^(?:friday,? )?(?:zeig|zeige|öffne|oeffne)(?: mir| uns)?(?: mal| bitte)?(?: noch mal| nochmal)? (?:(?:was|das,? was) du (?:da |gerade |eben |vorhin )?(?:aus|von|bei|in|auf) (?:der )?wikipedia (?:geholt|gefunden|gelesen|nachgeschlagen|herausgefunden|rausgeholt)(?: hast)?|(?:den |deinen |die |deine )?(?:letzten? |neuesten? )?wikipedia[- ]?(?:fund|funde|artikel|eintrag|ergebnis|ergebnisse|seite)|(?:die |deine )?(?:letzten? )?(?:funde|ergebnisse) (?:aus|von) wikipedia|(?:das |den artikel )?(?:aus|von) wikipedia)[.!?]?$/;
const FRAG = /^(?:friday,? )?(?:was|welche[ns]?(?: artikel| infos?)?) hast du (?:da |gerade |eben |vorhin )?(?:aus|von|bei|in) (?:der )?wikipedia (?:geholt|gefunden|gelesen|nachgeschlagen|rausgeholt)[.!?]?$/;
const ALLE = /\b(?:alle|liste|übersicht|uebersicht|verlauf)\b/;

/** Sprachbefehl ohne Claude: öffnet den letzten Fund (oder die Liste). */
export function quickCommand(text) {
  const t = String(text || "").toLowerCase().replace(/\s+/g, " ").trim();
  const allgemein = /^(?:friday,? )?(?:zeig|zeige)(?: mir| uns)?(?: mal| bitte)?(?: noch mal| nochmal)? (?:was du (?:da |gerade |eben |vorhin )?(?:geholt|gefunden|rausgefunden|herausgefunden|recherchiert)(?: hast)?|(?:deine |die )?(?:letzten )?funde)[.!?]?$/.test(t);
  if (!allgemein && !t.includes("wikipedia")) return null;
  if (!allgemein && !ZEIG.test(t) && !FRAG.test(t)) return null;
  const f = letzter();
  if (!f) return { answer: "Ich habe bisher noch nichts geholt, Boss. Frag mich etwas, dann zeige ich dir den Fund.", actions: ["wikifunde"] };
  if (ALLE.test(t)) return { answer: `Hier sind meine letzten Wikipedia-Funde, Boss. Der neueste ist ${f.titel}.`, actions: ["wikifunde"] };
  // Mehrere Funde aus derselben Antwort (innerhalb von 3 Minuten): alle zeigen, jeder als eigenes Fenster,
  // in der Reihenfolge, in der Friday sie nennt (älteste zuerst).
  const t0 = Date.parse(f.zeit) || Date.now();
  const gruppe = ladeAlle().filter((x) => t0 - (Date.parse(x.zeit) || 0) <= 3 * 60000).slice(0, 6).reverse();
  const ersterSatz = (x) => (x.zusammenfassung.match(/[^.!?]+[.!?]+/) || [x.zusammenfassung])[0].trim();
  if (gruppe.length > 1) {
    return {
      answer: `Ich habe ${gruppe.length} Sachen geholt. ${gruppe.map((x, i) => `${i === 0 ? "Erstens" : i === gruppe.length - 1 ? "Und zuletzt" : "Dann"} ${x.titel}: ${ersterSatz(x)}`).join(" ")}`,
      actions: gruppe.map((x) => `wikifund:${x.id}`),
    };
  }
  return { answer: `Das habe ich geholt: ${f.titel}. ${ersterSatz(f)}`, actions: [`wikifund:${f.id}`] };
}

export function wikifundeRouten(app) {
  app.get("/api/wikifunde", (req, res) => res.json({ liste: ladeAlle() }));
  app.get("/api/wikifunde/:id", (req, res) => {
    const f = req.params.id === "neuester" ? letzter() : hole(req.params.id);
    if (!f) return res.status(404).json({ error: "Fund nicht gefunden" });
    res.json(f);
  });
}
