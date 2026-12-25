// v13.8.0 (Teil 4) Ideen-Tresor: Bücherregal und Leseliste. Titel merken (Autor von Open Library, kostenlos),
// „gelesen / will lesen“, Seite merken und eine Jahres-Statistik.
import * as store from "./store.js";
import { holeJson, heuteKey, listeText } from "./ideen-hilfe.js";

const DATEI = "leseliste";
const lade = () => store.load(DATEI, []);
const speichere = (l) => store.save(DATEI, l.slice(-2000));
const norm = (s) => String(s || "").toLowerCase().replace(/[„“"'.,!?]/g, "").replace(/\s+/g, " ").trim();
const finde = (l, titel) => l.find((b) => norm(b.titel) === norm(titel)) || l.find((b) => norm(titel).length > 3 && (norm(b.titel).includes(norm(titel)) || norm(titel).includes(norm(b.titel))));

async function autorVon(titel) {
  try {
    const j = await holeJson(`https://openlibrary.org/search.json?title=${encodeURIComponent(titel)}&limit=1&fields=title,author_name,number_of_pages_median,first_publish_year`, { ms: 6000 });
    const d = j?.docs?.[0];
    return d ? { autor: d.author_name?.[0] || "", seiten: d.number_of_pages_median || null, jahr: d.first_publish_year || null } : {};
  } catch { return {}; }
}
export async function merken(titel, status = "will") {
  const t = String(titel).trim().replace(/^[„"]|[“"]$/g, "").slice(0, 120);
  if (t.length < 2) return "Welches Buch?";
  const l = lade();
  let b = finde(l, t);
  if (!b) { b = { titel: t, status, seit: heuteKey(), ...(await autorVon(t)) }; l.push(b); }
  else b.status = status;
  if (status === "gelesen") b.gelesen = heuteKey();
  speichere(l);
  const von = b.autor ? ` von ${b.autor}` : "";
  if (status === "gelesen") { const n = lade().filter((x) => x.gelesen?.startsWith(String(new Date().getFullYear()))).length; return `„${b.titel}“${von} als gelesen eingetragen. Das ist dein ${n}. Buch in diesem Jahr.`; }
  if (status === "liest") return `Du liest gerade „${b.titel}“${von}.`;
  return `„${b.titel}“${von} steht auf deiner Leseliste.`;
}
export function seite(titelOderLeer, s) {
  const l = lade();
  const b = titelOderLeer ? finde(l, titelOderLeer) : l.filter((x) => x.status === "liest").at(-1);
  if (!b) return "Welches Buch liest du gerade?";
  b.seite = s; b.status = b.status === "gelesen" ? "gelesen" : "liest"; speichere(l);
  return `„${b.titel}“ Seite ${s}${b.seiten ? ` von etwa ${b.seiten} – ${Math.round((s / b.seiten) * 100)} Prozent` : ""}.`;
}
export async function quickCommand(t, roh = t) {
  if (!/\b(lese ?liste|leseliste|buch|b(ü|ue)cher|gelesen|lese gerade|lesen|seite \d+)\b/.test(t)) return null;
  const r = String(roh).replace(/^\s*(friday,?\s*)/i, "");
  let m = r.match(/^(?:setz|setze|schreib|pack|tu|nimm)\s+(.+?)\s+(?:auf|in)\s+(?:meine|die)\s+lese-?\s?liste\s*[.!]?$/i);
  if (m) return { answer: await merken(m[1]), actions: [] };
  m = r.match(/^(?:ich habe|ich hab|hab|habe)\s+(.+?)\s+(?:fertig )?(?:gelesen|ausgelesen)\s*[.!]?$/i) || r.match(/^(.+?)\s+(?:fertig )?(?:gelesen|ausgelesen)\s*[.!]?$/i);
  if (m && !/^(wie viele|welche|was|wer|wann|wie|hast|hat|haben|habt|ist|du|er|sie|wir|ihr|die (e-?)?mail|die nachricht|mail|nachricht|e-?mails?)\b/i.test(m[1])) return { answer: await merken(m[1].replace(/^(das buch|den roman)\s+/i, ""), "gelesen"), actions: [] };
  m = r.match(/^ich lese (?:gerade|jetzt)\s+(.+?)\s*[.!]?$/i);
  if (m) { const s = m[1].match(/^(.+?),?\s+seite\s+(\d+)/i); if (s) { await merken(s[1], "liest"); return { answer: seite(s[1], Number(s[2])), actions: [] }; } return { answer: await merken(m[1], "liest"), actions: [] }; }
  m = t.match(/^(?:(.+?)\s+)?(?:bin (?:jetzt )?auf |bin bei )?seite (\d+)$/);
  if (m) return { answer: seite(m[1] && !/^(ich|bin)$/.test(m[1]) ? m[1] : "", Number(m[2])), actions: [] };
  const l = lade();
  if (/\bwie viele b(ü|ue)cher\b/.test(t)) {
    const jahr = new Date().getFullYear();
    const g = l.filter((b) => b.gelesen?.startsWith(String(jahr)));
    return { answer: g.length ? `${jahr} hast du ${g.length} Bücher gelesen: ${listeText(g.slice(-5).map((b) => `„${b.titel}“`))}${g.length > 5 ? " und mehr" : ""}.` : `${jahr} ist noch kein Buch als gelesen eingetragen.`, actions: [] };
  }
  if (/\b(was steht auf|zeig|lies)\b.*\blese ?-?liste\b|\bmeine leseliste\b|\bwas (soll|kann) ich als n(ä|ae)chstes lesen\b/.test(t)) {
    const will = l.filter((b) => b.status === "will"), liest = l.filter((b) => b.status === "liest");
    if (!will.length && !liest.length) return { answer: "Deine Leseliste ist leer. Sag zum Beispiel „Setz Der Marsianer auf meine Leseliste“.", actions: [] };
    return { answer: `${liest.length ? `Gerade liest du ${listeText(liest.map((b) => `„${b.titel}“`))}. ` : ""}${will.length ? `Auf der Liste: ${listeText(will.slice(0, 6).map((b) => `„${b.titel}“${b.autor ? ` von ${b.autor}` : ""}`))}${will.length > 6 ? ` und ${will.length - 6} weitere` : ""}. Als Nächstes vielleicht „${will[0].titel}“.` : ""}`.trim(), actions: [] };
  }
  return null;
}
