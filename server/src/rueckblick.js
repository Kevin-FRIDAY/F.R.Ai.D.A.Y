// Abend-Rückblick (v1.160.0, Wunsch aus der Ideen-Schmiede).
// Um 21 Uhr (einstellbar) fasst Friday den Tag zusammen – nur aus Fridays eigener Datenbank, ohne Claude:
// erledigt (Logbuch), offen (Aufgaben, Pinnwand), morgen wichtig (Termine, Erinnerungen, Geburtstage, Wetter).
// Kommt per Telegram/Push (nur Friday) und steht im Fenster Wunschliste. "Friday, wie war mein Tag?"
import * as store from "./store.js";
import * as logbuch from "./logbuch.js";
import { config} from "./config.js";
import { U } from "./datum.js";
import { getWeather } from "./tools.js";
import * as kalender from "./kalender.js";
import * as geb from "./geburtstage.js";
import * as familie from "./familie.js";
import { tagStr, uhrJetzt, uhrzeit, sauber } from "./wunsch-hilfe.js";
import * as gewohnheiten from "./gewohnheiten.js";

const DATEI = "rueckblick";
export const einstellungen = () => ({ an: true, stunde: 21, woche: true, wochenStunde: 19, ...(store.load(DATEI, {}).einstellungen || {}) });
export function einstellen(e = {}) {
  const d = store.load(DATEI, {});
  const alt = einstellungen();
  const h = Number(e.stunde);
  const wh = Number(e.wochenStunde);
  d.einstellungen = { an: e.an ?? alt.an, stunde: Number.isInteger(h) && h >= 15 && h <= 23 ? h : alt.stunde,
    woche: e.woche ?? alt.woche, wochenStunde: Number.isInteger(wh) && wh >= 8 && wh <= 23 ? wh : alt.wochenStunde };
  store.save(DATEI, d);
  return d.einstellungen;
}
export const verlauf = () => (store.load(DATEI, {}).liste || []).slice().reverse();

const zahlWort = (n) => ["keine", "eine", "zwei", "drei", "vier", "fünf", "sechs", "sieben", "acht", "neun", "zehn"][n] || String(n);

/** Baut den Rückblick für heute. */
export async function bauen() {
  const heute = tagStr();
  const lb = logbuch.tag({ tag: heute, limit: 2000 });
  const eintraege = lb.eintraege || [];
  const erledigt = eintraege.filter((e) => /^Aufgabe erledigt: /.test(e.titel)).map((e) => e.titel.replace(/^Aufgabe erledigt: /, ""));
  const gekauft = eintraege.filter((e) => e.bereich === "einkauf" && /eingekauft|abgehakt|gekauft/i.test(e.titel)).length;
  let gespraeche = 0;
  try { gespraeche = store.leseArchiv().filter((e) => String(e.at || "").startsWith(heute) || tagStr(0, Date.parse(e.at)) === heute).length; } catch { /* egal */ }
  const offeneAufgaben = store.getTasks().filter((t) => !t.done).map((t) => t.text);
  const morgen = tagStr(1);
  const erinnerungen = store.getReminders().filter((r) => !r.done && r.due && tagStr(0, Date.parse(r.due)) === morgen).map((r) => `${uhrzeit(r.due)} ${r.text}`);
  let termine = [];
  try { if (kalender.kalenderBereit()) { const r = await kalender.termine(1, 1); if (r.ok) termine = r.termine.map((t) => (t.ganz ? t.titel : `${uhrzeit(t.start)} ${t.titel}`)); } } catch { /* Mac aus */ }
  const geburtstage = geb.kommende(1).map((e) => `${e.name}${e.tage === 0 ? " (heute)" : " (morgen)"}`);
  const pinnwand = familie.stand().pinnwand.filter((x) => !x.erledigt).slice(0, 5).map((x) => x.text);
  let wetter = null;
  try { const w = await getWeather(config.city); const t = w.tage?.[1]; if (t) wetter = { ort: w.ort, text: t.wetter, max: Math.round(t.max), min: Math.round(t.min), regen: t.regen_prozent }; } catch { /* egal */ }

  const s = [];
  s.push(`Dein Tag in Kürze: ${gespraeche ? `Wir haben ${gespraeche === 1 ? "einmal" : `${gespraeche}-mal`} gesprochen` : "Heute haben wir nicht gesprochen"}${lb.gesamt ? (lb.gesamt === 1 ? ", im Logbuch steht ein Eintrag" : `, im Logbuch stehen ${lb.gesamt} Einträge`) : ""}.`);
  if (erledigt.length) s.push(`Erledigt: ${erledigt.slice(0, 4).join(", ")}${erledigt.length > 4 ? ` und ${erledigt.length - 4} mehr` : ""}.`);
  if (offeneAufgaben.length) s.push(`Noch offen sind ${zahlWort(offeneAufgaben.length)} ${offeneAufgaben.length === 1 ? "Aufgabe" : "Aufgaben"}, zum Beispiel ${offeneAufgaben.slice(0, 2).join(" und ")}.`);
  const mrg = [...termine.slice(0, 4), ...erinnerungen.slice(0, 3)];
  if (mrg.length) s.push(`Morgen wichtig: ${mrg.join(", ")}.`);
  else s.push("Morgen steht nichts Festes an.");
  if (geburtstage.length) s.push(`Geburtstag: ${geburtstage.join(", ")}.`);
  if (wetter) s.push(`Wetter morgen in ${wetter.ort}: ${wetter.text}, ${wetter.min} bis ${wetter.max} Grad${wetter.regen >= 40 ? `, ${wetter.regen} Prozent Regenrisiko – Schirm einpacken` : ""}.`);
  if (pinnwand.length) s.push(`An der Pinnwand: ${pinnwand.slice(0, 2).join(", ")}.`);
  s.push("Schlaf gut.");
  return { tag: heute, at: new Date().toISOString(), text: s.join(" "), teile: { gespraeche, logbuch: lb.gesamt || 0, erledigt, offeneAufgaben: offeneAufgaben.slice(0, 10), termine, erinnerungen, geburtstage, pinnwand, wetter } };
}

// ---------- v10.0.0 Wochenrückblick (Erweiterungspaket Punkt 8) ----------
// Sonntagabend (Standard 19 Uhr): Was lief diese Woche (Gespräche, erledigt, Gewohnheits-Serien, Fehler im Logbuch),
// was steht nächste Woche an (Termine, Geburtstage). Wieder nur aus Fridays eigenen Daten, ohne Claude.
const WOCHENTAG = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
export async function woche({ jetzt = Date.now() } = {}) {
  const tage = Array.from({ length: 7 }, (_, i) => tagStr(-i, jetzt));
  let gespraeche = 0, eintraege = 0, fehler = 0;
  const erledigt = [];
  const proTag = {};
  for (const t of tage) {
    const lb = logbuch.tag({ tag: t, limit: 5000 });
    const l = lb.eintraege || [];
    eintraege += l.length;
    fehler += l.filter((e) => e.ok === false).length;
    for (const e of l) if (/^Aufgabe erledigt: /.test(e.titel)) erledigt.push(e.titel.replace(/^Aufgabe erledigt: /, ""));
    proTag[t] = l.filter((e) => e.bereich === "befehl").length;
  }
  try {
    const ab = Date.parse(`${tage[6]}T00:00:00`) - 864e5;
    gespraeche = store.leseArchiv().filter((e) => tage.includes(String(e.at || "").slice(0, 10)) || (Date.parse(e.at) >= ab && tage.includes(tagStr(0, Date.parse(e.at))))).length;
  } catch { /* egal */ }
  // aktivster Tag
  const top = Object.entries(proTag).sort((a, b) => b[1] - a[1])[0];
  const aktivsterTag = top && top[1] > 0 ? WOCHENTAG[new Date(`${top[0]}T12:00:00`).getDay()] : "";
  let serien = [];
  try { serien = (gewohnheiten.stand().liste || []).filter((g) => g.aktuell > 1).sort((a, b) => b.aktuell - a.aktuell).slice(0, 3).map((g) => `${g.name} ${g.aktuell} Tage am Stück`); } catch { /* egal */ }
  let termine = [];
  try { if (kalender.kalenderBereit()) { const r = await kalender.termine(1, 7); if (r.ok) termine = r.termine.filter((t) => !t.ganz).slice(0, 5).map((t) => `${WOCHENTAG[new Date(t.start).getDay()].slice(0, 2)} ${uhrzeit(t.start)} ${t.titel}`); } } catch { /* Mac aus */ }
  const geburtstage = geb.kommende(7).map((e) => `${e.name}${e.tage === 0 ? " (heute)" : e.tage === 1 ? " (morgen)" : ` (in ${e.tage} Tagen)`}`);
  const offen = store.getTasks().filter((t) => !t.done).length;

  const s = [];
  s.push(`Deine Woche: ${gespraeche ? `${gespraeche} Gespräche mit mir` : "diese Woche haben wir kaum gesprochen"}${aktivsterTag ? `, am meisten los war am ${aktivsterTag}` : ""}.`);
  if (erledigt.length) s.push(`Erledigt hast du ${erledigt.length === 1 ? "eine Aufgabe" : `${erledigt.length} Aufgaben`}, zum Beispiel ${erledigt.slice(0, 3).join(", ")}.`);
  if (offen) s.push(`Offen ${offen === 1 ? "ist noch eine Aufgabe" : `sind noch ${zahlWort(offen)} Aufgaben`}.`);
  if (serien.length) s.push(`Deine Serien: ${serien.join(", ")}. Stark!`);
  if (fehler) s.push(`Bei mir lief ${fehler === 1 ? "einmal" : `${fehler}-mal`} etwas schief, das steht im Logbuch.`);
  if (termine.length) s.push(`Nächste Woche: ${termine.join(", ")}.`);
  else s.push("Nächste Woche stehen noch keine festen Termine im Kalender.");
  if (geburtstage.length) s.push(`Geburtstage: ${geburtstage.join(", ")}.`);
  s.push("Schönen Sonntagabend.");
  return { typ: "woche", tag: tagStr(0, jetzt), at: new Date(jetzt).toISOString(), text: s.join(" "), teile: { gespraeche, eintraege, fehler, erledigt: erledigt.slice(0, 20), offen, serien, termine, geburtstage, aktivsterTag } };
}

/** Jede Minute vom Takt aufgerufen: zur eingestellten Stunde einmal am Tag senden. */
export async function pruefen(melde) {
  const e = einstellungen();
  const { h } = uhrJetzt();
  // v10.0.0 Wochenrückblick: sonntags zur Wochen-Stunde.
  if (e.woche && h === e.wochenStunde && new Date(`${tagStr()}T12:00:00`).getDay() === 0) {
    const dw = store.load(DATEI, {});
    if (dw.wocheZuletzt !== tagStr()) {
      dw.wocheZuletzt = tagStr();
      store.save(DATEI, dw);
      const w = await woche();
      const neu = store.load(DATEI, {});
      neu.wochen = [...(neu.wochen || []), w].slice(-26);
      store.save(DATEI, neu);
      logbuch.eintragen({ bereich: "rueckblick", titel: "Wochenrückblick verschickt", details: w.text.slice(0, 600) });
      try { await melde("📅 Wochenrückblick", w.text); } catch { /* egal */ }
    }
  }
  if (!e.an) return;
  if (h !== e.stunde) return;
  const d = store.load(DATEI, {});
  if (d.zuletzt === tagStr()) return;
  d.zuletzt = tagStr();
  store.save(DATEI, d);
  const r = await bauen();
  const neu = store.load(DATEI, {});
  neu.liste = [...(neu.liste || []), r].slice(-60);
  store.save(DATEI, neu);
  logbuch.eintragen({ bereich: "rueckblick", titel: "Abend-Rückblick verschickt", details: r.text.slice(0, 600) });
  try { await melde("🌙 Abend-Rückblick", r.text); } catch { /* egal */ }
}

const FRAGE = U(/\b(wie war (mein|der|unser) tag|tages-?rückblick|tages-?rueckblick|abend-?rückblick|abend-?rueckblick|fass (mir )?(den|meinen) tag zusammen|was habe ich heute (geschafft|erledigt))\b/);
const WOCHE_FRAGE = U(/\b(wie war (meine|die|unsere) woche|wochen-?rückblick|wochen-?rueckblick|wochenbilanz|fass (mir )?(die|meine) woche zusammen|was habe ich (diese|die) woche (geschafft|erledigt))\b/);
export const wochenVerlauf = () => (store.load(DATEI, {}).wochen || []).slice().reverse();
export async function quickCommand(text) {
  const { k } = sauber(text);
  const sw = k.match(/^(?:den )?wochen-?r(?:ü|ue)ckblick (aus|an|ein)$/);
  if (sw) { einstellen({ woche: sw[1] !== "aus" }); return { answer: sw[1] === "aus" ? "Der Wochenrückblick ist aus." : `Okay, jeden Sonntag um ${einstellungen().wochenStunde} Uhr bekommst du deinen Wochenrückblick.`, actions: ["wunsch:rueckblick"] }; }
  if (WOCHE_FRAGE.test(k)) { const w = await woche(); return { answer: w.text.replace(/ Schönen Sonntagabend\.$/, new Date().getDay() === 0 && uhrJetzt().h >= 17 ? " Schönen Sonntagabend." : ""), actions: ["wunsch:rueckblick"] }; }
  const sch = k.match(/^(?:den )?(?:abend-?|tages-?)?r(?:ü|ue)ckblick (aus|an|ein)$/);
  if (sch) { einstellen({ an: sch[1] !== "aus" }); return { answer: sch[1] === "aus" ? "Der Abend-Rückblick ist aus." : `Okay, ab jetzt bekommst du jeden Abend um ${einstellungen().stunde} Uhr deinen Rückblick.`, actions: ["wunsch:rueckblick"] }; }
  if (!FRAGE.test(k)) return null;
  const r = await bauen();
  return { answer: r.text.replace(/ Schlaf gut\.$/, uhrJetzt().h >= 20 ? " Schlaf gut." : ""), actions: ["wunsch:rueckblick"] };
}
