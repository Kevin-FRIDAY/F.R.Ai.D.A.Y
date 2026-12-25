// v13.8.0 (Teil 4) Ideen-Tresor: Fokus-Timer mit Statistik (Pomodoro). „Starte eine Fokus-Runde“ → 25 Minuten,
// Fokus-Sound an, danach meldet Friday die 5 Minuten Pause. Jede Runde kommt in die Wochen-Statistik.
import * as store from "./store.js";
import { heuteKey, tageZwischen, uhr } from "./ideen-hilfe.js";

const DATEI = "fokus";
const lade = () => store.load(DATEI, { runden: [] });
const MERK = "Timer: Fokus-Runde";

export function starten(minuten = 25, jetzt = new Date()) {
  const m = Math.max(5, Math.min(120, Math.round(minuten)));
  const ende = new Date(jetzt.getTime() + m * 60_000);
  store.updateReminders(store.getReminders().filter((r) => !String(r.text).startsWith(MERK)));
  store.addReminder(`${MERK} vorbei – ${m >= 45 ? "10" : "5"} Minuten Pause`, ende.toISOString());
  const d = lade();
  d.runden.push({ start: jetzt.toISOString(), minuten: m, tag: heuteKey(jetzt) });
  d.runden = d.runden.slice(-2000);
  store.save(DATEI, d);
  return `Fokus-Runde läuft: ${m} Minuten bis ${uhr(ende)}. Handy weg, ich sage dir, wann Pause ist.`;
}
export function abbrechen() {
  const r = store.getReminders();
  const rest = r.filter((x) => !String(x.text).startsWith(MERK));
  store.updateReminders(rest);
  const d = lade(); const letzte = d.runden.at(-1);
  if (letzte && Date.now() - Date.parse(letzte.start) < letzte.minuten * 60_000) { letzte.abgebrochen = true; store.save(DATEI, d); }
  return rest.length < r.length ? "Fokus-Runde abgebrochen." : "Es läuft gerade keine Fokus-Runde.";
}
export function statistik(jetzt = new Date(), tage = 7) {
  const h = heuteKey(jetzt);
  const r = lade().runden.filter((x) => !x.abgebrochen && tageZwischen(x.tag, h) < tage && tageZwischen(x.tag, h) >= 0);
  const heute = r.filter((x) => x.tag === h);
  return { runden: r.length, minuten: r.reduce((a, x) => a + x.minuten, 0), heute: heute.length, heuteMin: heute.reduce((a, x) => a + x.minuten, 0) };
}
export async function quickCommand(t) {
  if (!/\b(fokus|pomodoro|konzentrations?)[- ]?(runde|timer|zeit|modus|statistik|sitzung)?\b/.test(t) || /\bglobus|karte|land|stadt\b/.test(t)) return null;
  if (/\b(statistik|wie viele|wie lange|wie viel|bilanz)\b/.test(t)) {
    const s = statistik();
    return { answer: s.runden ? `Diese Woche ${s.runden} Fokus-Runden, zusammen ${Math.round(s.minuten / 6) / 10} Stunden. Heute ${s.heute} Runden.` : "Diese Woche noch keine Fokus-Runde. Sag „Starte eine Fokus-Runde“.", actions: [] };
  }
  if (/\b(stopp|stop|abbrechen|abbruch|beenden|aus)\b/.test(t)) return { answer: abbrechen(), actions: ["klang:aus"] };
  if (/\b(start\w*|beginn\w*|los|mach|neue)\b/.test(t) || /^(fokus|pomodoro)( runde| timer)?$/.test(t)) {
    const m = Number((t.match(/\b(\d{1,3})\s*min/) || [])[1]) || 25;
    return { answer: starten(m), actions: ["klang:fokus"] };
  }
  return null;
}
