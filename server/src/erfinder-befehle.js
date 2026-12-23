// v10.2.0 Sprachbefehle des Auto-Erfinders (ohne Claude). Steht in brain.js VOR der Spiele-Werkstatt und dem Video-Studio,
// damit „bau ein Spiel dazu“ / „dreh einen Kurzfilm dazu“ beim erfundenen Auto landen und nicht als neues Thema.
//   „Friday, erfind mir ein Auto“ / „… einen Elektro-SUV in Blau“ / „… und nenn es Blitz“
//   „bau ein Spiel dazu“, „bau ein Rennspiel mit dem Auto“
//   „dreh einen Kurzfilm dazu“, „mach einen Werbefilm über das Auto“
//   „zeig mir mein erfundenes Auto“, „zeig mir meine Erfindungen“
import * as erfinder from "./autoerfinder.js";
import { zeigeErfindung } from "./werkstatt.js";
import { starteSpiel } from "./spiele.js";
import { starteStudio, studioBereit } from "./videostudio.js";

const norm = (s) => String(s || "").toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/ß/g, "ss");
const SPIEL = /\b(spiel|spiele|game|rennspiel|autospiel|videospiel)\b/;
const FILM = /\b(kurzfilm|film|filmchen|video|trailer|werbefilm|werbespot|spot|clip|reel|animation)\b/;
const FILM_VERB = /\b(dreh\w*|mach\w*|erstell\w*|produzier\w*|bau\w*|erzeug\w*|generier\w*)\b/;
const BEZUG = /\b(dazu|damit|davon|darueber|zu dem auto|zum auto|mit dem auto|ueber das auto|ueber den wagen|vom auto|von dem auto|meinem auto|meines autos|zu meinem auto|zur erfindung|erfundene\w*|erfindung)\b/;

function zeigen(text, a, kanal) {
  const p = erfinder.plan(a);
  zeigeErfindung(text, p, a);
  return { answer: erfinder.ansageText(a), actions: ["werkstatt", `erfindung:${a.id}`], titel: p.titel, kanal };
}

/** Spiel zum erfundenen Auto starten (auch vom Knopf im Studio). */
export function spielZu(a, kanal = "web", wunsch = "") {
  const auftrag = `${wunsch && SPIEL.test(norm(wunsch)) ? wunsch : "Bau mir ein Auto-Spiel"} – mit meinem erfundenen Auto ${a.voll}`;
  const r = starteSpiel(auftrag, { kanal, auto: erfinder.alsSpielAuto(a) });
  if (!r.ok) return { ok: false, answer: r.error || "Das Spiel konnte ich gerade nicht starten." };
  return {
    ok: true, jobId: r.jobId,
    answer: r.laeuftSchon ? "Ich baue gerade schon ein Spiel, Chef. Danach mache ich gern das nächste." : r.quelle === "claude" ? `Ich programmiere ein Spiel mit dem ${a.voll}, Chef. Du kannst live zuschauen.` : `Mein Guthaben ist gerade leer, Chef. Ich starte Neon-Drift mit dem ${a.voll}.`,
    actions: [`spiel_bauen:${r.jobId}`],
  };
}

/** Kurzfilm mit den Bildern vom Dashboard (oder ohne Bilder nur mit Neon-Grafik). */
export function filmZu(a, bilder = [], quelle = "dashboard") {
  if (!studioBereit()) return { ok: false, answer: "Für den Kurzfilm braucht Friday das Programm ffmpeg, Chef. Am einfachsten im Terminal: brew install ffmpeg." };
  const r = starteStudio({ thema: a.voll, anweisung: `Kurzfilm über das neue Auto ${a.voll}`, sekunden: 32, format: "quer", musik: "auto", sprecher: true, bilder: bilder.length ? "auto" : "grafik", vorgabe: erfinder.filmVorgabe(a, bilder) }, { quelle });
  if (!r.ok) return { ok: false, answer: r.laeuftSchon ? `Moment, Chef. ${r.error} Danach drehe ich den Film.` : r.error };
  return { ok: true, jobId: r.id, answer: `Klappe, die erste: Ich drehe einen Kurzfilm über den ${a.voll}, Chef. Mit Musik und Titeln.`, actions: [`studio_job:${r.id}`] };
}

export function quickCommand(text, kanal = "web") {
  const t = norm(text);
  if (!t || t.length > 300) return null;

  // 1) Neu erfinden (auch mit Spiel/Film im selben Satz – die zerlegt verstehen.js, oder wir hängen es hier an)
  if (erfinder.istErfindBefehl(t)) {
    const a = erfinder.speichere(erfinder.erfindeAuto(text));
    erfinder.logbuch(a);
    const r = zeigen(text, a, kanal);
    const rest = t.split(/\b(?:und|dann|danach)\b/).slice(1).join(" ");
    if (rest && SPIEL.test(rest)) { const s = spielZu(a, kanal, rest); if (s.ok) { r.answer += " Das Spiel dazu baue ich gleich mit."; r.actions.push(...s.actions); } }
    else if (rest && FILM.test(rest)) r.actions.push(`erfinder_film:${a.id}`), (r.answer += " Den Kurzfilm drehe ich direkt danach.");
    return r;
  }

  // 2) Wieder zeigen
  if (/\b(zeig|zeige|oeffne|hol)\b.*\b(erfundene\w*|erfindung\w*)\b/.test(t)) {
    const a = erfinder.letzte();
    if (!a) return { answer: "Ich habe noch kein Auto erfunden, Chef. Sag einfach: Erfind mir ein Auto.", actions: [] };
    erfinder.speichere(a); // wieder das aktuelle Auto für Spiel und Film
    const r = zeigen(text, a, kanal);
    const n = erfinder.liste().length;
    r.answer = `Hier ist der ${a.voll}, Chef.${n > 1 ? ` Insgesamt habe ich dir schon ${n} Autos erfunden.` : ""}`;
    return r;
  }

  // 3) Spiel oder Film zum gerade erfundenen Auto
  const a = erfinder.aktuelleErfindung();
  if (!a) return null;
  const nenntAuto = t.includes(norm(a.name)) || t.includes(norm(a.marke));
  if (!(BEZUG.test(t) || nenntAuto || /\b(das|dem|den|diesem|dieses|meinem|mein|neuen) (auto|wagen)\b/.test(t))) return null;
  if (SPIEL.test(t) && /\b(bau\w*|mach\w*|programmier\w*|erstell\w*|erfind\w*|entwick\w*)\b/.test(t)) {
    const s = spielZu(a, kanal, text);
    return { answer: s.answer, actions: s.actions || [] };
  }
  if (FILM.test(t) && FILM_VERB.test(t)) {
    // Im Dashboard fotografiert Friday das Auto selbst; aus Telegram/Siri gibt es den Film mit Neon-Grafik.
    if (kanal === "web") return { answer: `Klappe, die erste: Ich fotografiere den ${a.voll} von allen Seiten und drehe daraus einen Kurzfilm, Chef.`, actions: [`erfinder_film:${a.id}`] };
    const f = filmZu(a, [], "sprache");
    return { answer: f.answer, actions: f.actions || [] };
  }
  return null;
}
