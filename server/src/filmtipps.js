// v13.9.0 (Teil 5) Ideen-Tresor: Film- und Serien-Tipps von TMDB (kostenloser Schlüssel, Kevin legt ihn selbst an).
// „Was soll ich heute schauen?“ → beliebte Filme/Serien mit Bewertung und wo sie laufen (Netflix, Prime, Disney+ …).
// Merkt sich, was Kevin mag („Ich mag Science-Fiction“), und bevorzugt diese Genres.
import * as V from "./verbindungen.js";
import * as store from "./store.js";
import { holeJson, listeText } from "./ideen-hilfe.js";

const d = () => V.get("tmdb");
const schluessel = () => d().key || process.env.TMDB_KEY || "";
export const tmdbBereit = () => Boolean(schluessel());
export const GENRES = { action: 28, abenteuer: 12, animation: 16, komoedie: 35, krimi: 80, doku: 99, drama: 18, familie: 10751, fantasy: 14, horror: 27, romantik: 10749, "science-fiction": 878, thriller: 53 };
const GENRE_WORTE = [[/action/, "action"], [/abenteuer/, "abenteuer"], [/animation|zeichentrick|anime/, "animation"], [/kom(ö|oe)die|lustig|witzig/, "komoedie"], [/krimi/, "krimi"], [/doku/, "doku"], [/drama/, "drama"], [/familie|kinder/, "familie"], [/fantasy/, "fantasy"], [/horror|grusel/, "horror"], [/romanti|liebes/, "romantik"], [/science.?fiction|sci.?fi|weltraum/, "science-fiction"], [/thriller|spannend/, "thriller"]];
const genreAus = (t) => GENRE_WORTE.find(([re]) => re.test(t))?.[1] || null;

async function tmdb(pfad, params = {}) {
  const k = schluessel();
  const q = new URLSearchParams({ language: "de-DE", region: "DE", ...params });
  const bearer = k.length > 60; // v4-Lesetoken (lang) oder v3-Schlüssel (kurz)
  if (!bearer) q.set("api_key", k);
  return holeJson(`https://api.themoviedb.org/3${pfad}?${q}`, { ms: 9000, headers: bearer ? { authorization: `Bearer ${k}` } : {} });
}
export async function tipps({ serie = false, genre = null } = {}) {
  const art = serie ? "tv" : "movie";
  const mag = store.load("filmgeschmack", { genres: [] }).genres;
  const g = genre || mag[0] || null;
  const j = await tmdb(`/discover/${art}`, { sort_by: "popularity.desc", "vote_average.gte": "6.8", "vote_count.gte": "300", watch_region: "DE", with_watch_monetization_types: "flatrate", ...(g ? { with_genres: String(GENRES[g]) } : {}), ...(serie ? {} : { "primary_release_date.gte": `${new Date().getFullYear() - 3}-01-01` }) });
  const top = (j?.results || []).slice(0, 4);
  const mitAnbieter = await Promise.all(top.map(async (x) => {
    const p = await tmdb(`/${art}/${x.id}/watch/providers`).catch(() => null);
    const anb = (p?.results?.DE?.flatrate || []).map((a) => a.provider_name).slice(0, 2);
    return { titel: x.title || x.name, note: x.vote_average, jahr: String(x.release_date || x.first_air_date || "").slice(0, 4), anbieter: anb };
  }));
  return { genre: g, liste: mitAnbieter };
}
export function satz(r, serie) {
  if (!r.liste.length) return "Dazu habe ich gerade keine guten Tipps gefunden.";
  return `${serie ? "Serien" : "Filme"}${r.genre ? ` (${r.genre.replace("komoedie", "Komödie").replace(/^./, (c) => c.toUpperCase())})` : ""}, die gerade gut ankommen: ${listeText(r.liste.map((x) => `${x.titel}${x.jahr ? ` (${x.jahr})` : ""}, ${x.note.toFixed(1).replace(".", ",")} von 10${x.anbieter.length ? `, läuft bei ${x.anbieter.join(" und ")}` : ""}`))}.`;
}
export async function quickCommand(t) {
  const mag = t.match(/\bich mag (?:gerne )?(.+?)(?: filme| serien)?$/);
  if (mag && genreAus(mag[1]) && /film|serie|kino|schauen|gucken|science|krimi|kom(ö|oe)die|horror|thriller|doku|fantasy|action|anime/.test(t)) {
    const g = genreAus(mag[1]);
    const s = store.load("filmgeschmack", { genres: [] });
    s.genres = [g, ...s.genres.filter((x) => x !== g)].slice(0, 5);
    store.save("filmgeschmack", s);
    return { answer: `Gemerkt, du magst ${g.replace("komoedie", "Komödien")}. Das bevorzuge ich bei den Tipps.`, actions: [] };
  }
  if (!/\b(was soll ich|was k(ö|oe)nnen wir|was sollen wir|was kann ich) (heute |heute abend |jetzt )?(schauen|gucken|anschauen|ansehen)\b|\b(film|serien?)[- ]?(tipps?|empfehlung\w*|vorschl(ä|ae)ge?)\b|\b(empfiehl|empfehle) (mir )?(einen|eine) (film|serie)\b|\bguter? (film|serie) (für )?heute\b/.test(t)) return null;
  if (!tmdbBereit()) return { answer: "Für Film-Tipps brauche ich einen kostenlosen TMDB-Schlüssel. Leg ihn auf themoviedb.org an (Einstellungen → API) und trag ihn im Fenster Verbindungen bei „🎬 Film-Tipps (TMDB)“ ein. Nicht im Chat posten.", actions: [] };
  const serie = /\bserie/.test(t);
  try { return { answer: satz(await tipps({ serie, genre: genreAus(t) }), serie), actions: [] }; }
  catch (e) { return { answer: `TMDB antwortet gerade nicht (${e.message}).`, actions: [] }; }
}

// ---------- Verbindungen-Fenster ----------
export const info = { id: "tmdb", name: "Film-Tipps (TMDB)", emoji: "🎬", kurz: "Film- und Serien-Tipps mit Bewertung und wo sie laufen. Kostenloser Schlüssel von themoviedb.org." };
export async function status() {
  const ein = tmdbBereit();
  return {
    ...info, eingerichtet: ein,
    text: ein ? "Verbunden. Frag: „Was soll ich heute schauen?“" : "Nicht eingerichtet.",
    hinweis: ein ? "" : "themoviedb.org → kostenlos registrieren → Einstellungen → API → „API-Schlüssel“ (v3) oder „API-Lesezugriffstoken“ kopieren und hier einfügen. Nie im Chat posten.",
    felder: ein ? [] : [{ name: "key", label: "TMDB-Schlüssel", typ: "password", platzhalter: "API-Schlüssel oder Lesezugriffstoken" }],
    auswahl: [], aktionen: ein ? [{ action: "testen", text: "🎬 Tipps testen" }] : [],
  };
}
export async function einrichten({ key } = {}) {
  const k = String(key || "").trim().replace(/^bearer\s+/i, "");
  if (!V.schluesselOk(k, 20, 600)) return { ok: false, error: "Das sieht nicht wie ein TMDB-Schlüssel aus." };
  const alt = d().key;
  V.set("tmdb", { key: k });
  try { await tmdb("/configuration"); return { ok: true, text: "TMDB ist verbunden." }; }
  catch (e) { V.set("tmdb", { key: alt || undefined }); return { ok: false, error: /401/.test(e.message) ? "TMDB lehnt den Schlüssel ab." : `TMDB nicht erreichbar (${e.message}).` }; }
}
export async function einstellen() { return { ok: false, error: "Hier gibt es nichts einzustellen." }; }
export function vergessen() { V.clear("tmdb"); return { ok: true }; }
export async function command({ action } = {}) {
  if (action === "testen") { try { return { ok: true, text: satz(await tipps(), false) }; } catch (e) { return { ok: false, error: e.message }; } }
  return { ok: false, error: "Unbekannte Aktion." };
}
