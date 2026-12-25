// v13.5.0 (Teil 2) Ideen-Tresor: Medikamenten-Wecker. Einnahmezeiten, „genommen“ bestätigen, Vorrat zählt mit.
// Nur Erinnerung, keine Beratung: Dosis und Einnahme bestimmt der Arzt. Daten bleiben am Mac (data/medikamente.json).
import * as store from "./store.js";
import { heuteKey, listeText, name } from "./ideen-hilfe.js";

const DATEI = "medikamente";
const lade = () => store.load(DATEI, { liste: [], genommen: {} });
const speichere = (d) => store.save(DATEI, d);
const norm = (s) => String(s || "").toLowerCase().trim();
const hhmm = (h, m = 0) => `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
export function zeitenAus(text) {
  const out = new Set();
  for (const m of String(text).matchAll(/\b(\d{1,2})(?:[:.](\d{2}))?\s*(?:uhr)?\b/g)) {
    const h = Number(m[1]), mi = Number(m[2] || 0);
    if (h <= 23 && mi < 60 && (m[2] || /uhr/.test(m[0]) || /\bum\b|\bund\b/.test(text))) out.add(hhmm(h, mi));
  }
  if (/\bmorgens\b/.test(text)) out.add("08:00");
  if (/\bmittags\b/.test(text)) out.add("12:00");
  if (/\babends\b/.test(text)) out.add("19:00");
  return [...out].sort();
}
export function anlegen(nameText, zeiten, vorrat = null) {
  const n = String(nameText || "").trim().slice(0, 60);
  if (!n) return { ok: false, error: "Wie heißt das Medikament?" };
  if (!zeiten.length) return { ok: false, error: `Um wie viel Uhr nimmst du ${n}? Sag zum Beispiel „${n} um 8 und 20 Uhr“.` };
  const d = lade();
  d.liste = d.liste.filter((x) => norm(x.name) !== norm(n));
  d.liste.push({ name: n, zeiten, vorrat: Number.isFinite(vorrat) ? vorrat : null });
  speichere(d);
  return { ok: true, text: `${n} ist eingetragen: ${zeiten.map((z) => `${z.replace(":00", "")} Uhr`).join(" und ")}.${Number.isFinite(vorrat) ? ` Vorrat ${vorrat} Stück.` : ""} Sag danach einfach „${n} genommen“.` };
}
function finde(d, t) {
  return d.liste.find((x) => t.includes(norm(x.name))) || (d.liste.length === 1 && /\b(tablette|medikament|pille|tabletten)\b/.test(t) ? d.liste[0] : null);
}
/** Offene Einnahmen heute bis jetzt (+30 Min. Vorlauf). */
export function offen(jetzt = new Date()) {
  const d = lade(), h = heuteKey(jetzt);
  const nun = hhmm(jetzt.getHours(), jetzt.getMinutes());
  const spaeter = hhmm(Math.min(23, jetzt.getHours() + (jetzt.getMinutes() >= 30 ? 1 : 0)), (jetzt.getMinutes() + 30) % 60);
  const out = [];
  for (const m of d.liste) for (const z of m.zeiten) if (z <= spaeter && !(d.genommen[h] || []).includes(`${m.name}|${z}`)) out.push({ name: m.name, zeit: z, faellig: z <= nun });
  return out;
}
export function genommen(t, jetzt = new Date()) {
  const d = lade();
  const m = finde(d, t);
  if (!m) return { ok: false, error: d.liste.length ? `Welches Medikament? Ich kenne ${listeText(d.liste.map((x) => x.name))}.` : "Ich kenne noch kein Medikament von dir. Sag zum Beispiel „Neues Medikament Ibuprofen um 8 Uhr“." };
  const h = heuteKey(jetzt);
  const nun = hhmm(jetzt.getHours(), jetzt.getMinutes());
  const schon = new Set(d.genommen[h] || []);
  const zeit = m.zeiten.filter((z) => !schon.has(`${m.name}|${z}`)).sort((a, b) => Math.abs(toMin(a) - toMin(nun)) - Math.abs(toMin(b) - toMin(nun)))[0];
  if (!zeit) return { ok: true, text: `${m.name} hast du heute schon ${m.zeiten.length === 1 ? "genommen" : "zu allen Zeiten genommen"}. Pass auf, nicht doppelt nehmen.` };
  d.genommen[h] = [...schon, `${m.name}|${zeit}`];
  for (const k of Object.keys(d.genommen)) if (k < heuteKey(new Date(jetzt.getTime() - 14 * 864e5))) delete d.genommen[k];
  if (Number.isFinite(m.vorrat)) m.vorrat = Math.max(0, m.vorrat - 1);
  speichere(d);
  const knapp = Number.isFinite(m.vorrat) && m.vorrat <= 5;
  return { ok: true, text: `Gut, ${m.name} für ${zeit.replace(":00", "")} Uhr abgehakt.${Number.isFinite(m.vorrat) ? ` Noch ${m.vorrat} Stück${knapp ? " – denk ans Nachkaufen oder ein neues Rezept" : ""}.` : ""}` };
}
const toMin = (z) => Number(z.slice(0, 2)) * 60 + Number(z.slice(3));

const wieGeschrieben = (n, roh) => { const i = String(roh).toLowerCase().indexOf(n.toLowerCase()); return i >= 0 ? String(roh).slice(i, i + n.length) : n.charAt(0).toUpperCase() + n.slice(1); };
export async function quickCommand(t, roh = t) {
  const neu = t.match(/^(?:neues medikament|medikament eintragen|medikament|erinnere mich an (?:meine |die )?tablette(?:n)?)\s*:?\s*([a-zäöüß][\w äöüß-]*?)\s+(?:um|morgens|mittags|abends|jeden tag)\b(.*)$/i);
  if (neu) {
    const vorrat = Number((t.match(/\b(\d+)\s*(?:stück|stueck|tabletten)\b/) || [])[1]);
    const r = anlegen(wieGeschrieben(neu[1].replace(/\b(tabletten?|um)\b/g, "").trim(), roh), zeitenAus(t.replace(/\b\d+\s*(stück|stueck|tabletten)\b/, "")), Number.isFinite(vorrat) ? vorrat : null);
    return { answer: r.ok ? r.text : r.error, actions: [] };
  }
  if (/\b(genommen|eingenommen)\b/.test(t)) {
    if (/^(hab|habe) ich\b/.test(t)) {
      const d = lade(); const m = finde(d, t);
      if (!m) return null;
      const schon = (d.genommen[heuteKey()] || []).filter((x) => x.startsWith(`${m.name}|`)).map((x) => x.split("|")[1]);
      return { answer: schon.length ? `Ja, ${m.name} hast du heute um ${listeText(schon.map((z) => `${z.replace(":00", "")} Uhr`))} abgehakt.` : `Nein, ${m.name} hast du heute noch nicht abgehakt.`, actions: [] };
    }
    const r = genommen(t);
    return { answer: r.ok ? r.text : r.error, actions: [] };
  }
  const v = t.match(/^vorrat\s+([a-zäöüß][\w äöüß-]*?)\s+(\d+)/);
  if (v) {
    const d = lade(); const m = finde(d, norm(v[1]));
    if (!m) return { answer: "Das Medikament kenne ich noch nicht.", actions: [] };
    m.vorrat = Number(v[2]); speichere(d);
    return { answer: `Vorrat von ${m.name}: ${m.vorrat} Stück.`, actions: [] };
  }
  if (/\b(welche|muss ich|hab ich|habe ich)\b.*\b(tabletten?|medikamente?|pillen?)\b/.test(t)) {
    const d = lade();
    if (!d.liste.length) return { answer: "Du hast noch keine Medikamente eingetragen. Sag zum Beispiel „Neues Medikament Vitamin D morgens“.", actions: [] };
    const o = offen();
    if (!o.length) return { answer: `Für jetzt ist alles genommen, ${name()}.`, actions: [] };
    return { answer: `Noch offen: ${listeText(o.map((x) => `${x.name} um ${x.zeit.replace(":00", "")} Uhr`))}.`, actions: [] };
  }
  return null;
}

const gemeldet = new Set();
export async function waechter(jetzt = new Date()) {
  const f = offen(jetzt).filter((x) => x.faellig && toMin(hhmm(jetzt.getHours(), jetzt.getMinutes())) - toMin(x.zeit) <= 90);
  const neu = f.filter((x) => !gemeldet.has(`${heuteKey(jetzt)}|${x.name}|${x.zeit}`));
  for (const x of neu) gemeldet.add(`${heuteKey(jetzt)}|${x.name}|${x.zeit}`);
  if (neu.length) await import("./notify.js").then((n) => n.notifyAll("💊 Medikament", `Zeit für ${listeText(neu.map((x) => x.name))}. Danach „genommen“ sagen.`)).catch(() => {});
  return { ok: true, text: neu.length ? `erinnert: ${neu.map((x) => x.name).join(", ")}` : "nichts fällig" };
}
