// v13.10.0 (Teil 6) Ideen-Tresor: Dokumenten-Archiv Paperless-ngx. Friday sucht per Sprache in deinem eigenen
// Paperless (läuft z. B. per Docker auf dem Mac): „Zeig mir die letzte Stromrechnung“, „Such den Mietvertrag“.
import { verbindung } from "./ideen-verbindung.js";
import { holeJson, listeText } from "./ideen-hilfe.js";

const basis = (x) => String(x.url || "").replace(/\/+$/, "");
async function api(x, pfad) { return holeJson(`${basis(x)}/api${pfad}`, { ms: 9000, headers: { authorization: `Token ${x.token}`, accept: "application/json; version=5" } }); }
export function suchbegriff(t) {
  return t.replace(/^(zeig|zeige|such|suche|finde|find|wo ist|wo sind|hol|öffne|oeffne)( mir)?\s+/, "")
    .replace(/\b(in paperless|bei paperless|im archiv|in meinen dokumenten|meine[nrs]?|die|den|das|der|letzte[nrs]?|neueste[nrs]?|aktuelle[nrs]?|bitte|dokument|von)\b/g, " ")
    .replace(/\s+/g, " ").trim();
}
const datum = (s) => (s ? new Date(s).toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" }) : "");
export async function suchen(q, x = v.werte()) {
  const j = await api(x, `/documents/?query=${encodeURIComponent(q)}&page_size=3&ordering=-created`);
  return (j?.results || []).map((d) => ({ id: d.id, titel: d.title, erstellt: d.created || d.created_date, link: `${basis(x)}/documents/${d.id}/details` }));
}
export async function quickCommand(t0, roh = t0) {
  const t = String(roh).toLowerCase().replace(/^\s*(hey |hallo )?friday[,!]?\s*/, "").replace(/[?!.]+$/, "").trim();
  const frage = /(\bpaperless|\bdokument\w*|rechnung\w*|bescheid\w*|vertrag\b|\bunterlagen|kontoauszug\w*|abrechnung\w*|police)\b/.test(t) && /^(zeig|zeige|such|suche|finde|find|wo ist|wo sind|hol)\b/.test(t);
  if (!frage) return null;
  if (!v.bereit()) return /paperless/.test(t) ? { answer: "Paperless ist noch nicht verbunden. Trag im Fenster Verbindungen bei „🗂️ Paperless-ngx“ Adresse und Token ein.", actions: [] } : null;
  const q = suchbegriff(t);
  if (q.length < 3) return { answer: "Wonach soll ich in Paperless suchen?", actions: [] };
  try {
    const l = await suchen(q);
    if (!l.length) return { answer: `In Paperless finde ich nichts zu „${q}“.`, actions: [] };
    return { answer: `In Paperless gefunden: ${listeText(l.map((d) => `${d.titel}${d.erstellt ? ` vom ${datum(d.erstellt)}` : ""}`))}. Öffnen kannst du es in Paperless.`, actions: [], dokumente: l };
  } catch (e) { return { answer: `Paperless antwortet gerade nicht (${e.message}).`, actions: [] }; }
}
const v = verbindung({
  id: "paperless", name: "Paperless-ngx", emoji: "🗂️", kurz: "Dein eigenes Dokumenten-Archiv: Friday findet jedes eingescannte Papier per Sprache.",
  hinweis: "Adresse deines Paperless (z. B. http://127.0.0.1:8000). Token: in Paperless oben rechts auf deinen Namen → „Mein Profil“ → „API-Token“ erzeugen und kopieren. Nie im Chat posten.",
  felder: [{ name: "url", label: "Adresse", platzhalter: "http://127.0.0.1:8000" }, { name: "token", label: "API-Token", typ: "password", platzhalter: "aus Mein Profil → API-Token" }],
  pruefe: async (x) => {
    if (!/^https?:\/\//i.test(x.url)) return { ok: false, error: "Die Adresse muss mit http:// oder https:// anfangen." };
    try { const j = await api(x, "/documents/?page_size=1"); return { ok: true, text: `Paperless ist verbunden (${j?.count ?? "?"} Dokumente).` }; }
    catch (e) { return { ok: false, error: /401|403/.test(e.message) ? "Paperless lehnt den Token ab." : `Paperless nicht erreichbar (${e.message}).` }; }
  },
  textEin: (x) => `Verbunden · ${basis(x)}`,
});
export const { info, status, einrichten, einstellen, vergessen, command } = v;
