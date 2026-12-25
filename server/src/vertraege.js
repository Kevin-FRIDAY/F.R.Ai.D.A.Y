// v13.7.0 (Teil 3) Ideen-Tresor: Vertrags-Ordner mit Kündigungs-Wecker.
// „Vertrag: Handy Telekom läuft bis 31.03.2027, Kündigungsfrist 3 Monate“ → Friday rechnet den letzten Kündigungstag,
// erinnert 4 Wochen vorher und schreibt auf Wunsch das Kündigungsschreiben (Textdatei im Archiv). Abschicken macht Kevin selbst.
import fs from "node:fs";
import path from "node:path";
import * as store from "./store.js";
import { ARCHIV_DIR } from "./archiv.js";
import { config } from "./config.js";
import { datumAus, heuteKey, datumSchoen, tageZwischen, listeText } from "./ideen-hilfe.js";

const DATEI = "vertraege";
const lade = () => store.load(DATEI, []);
const speichere = (l) => store.save(DATEI, l);
const norm = (s) => String(s || "").toLowerCase().replace(/[^a-zäöüß0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
export function minusFrist(bis, menge, einheit) {
  const d = new Date(`${bis}T12:00:00Z`);
  if (/^monat/.test(einheit)) d.setUTCMonth(d.getUTCMonth() - menge);
  else if (/^woche/.test(einheit)) d.setUTCDate(d.getUTCDate() - 7 * menge);
  else d.setUTCDate(d.getUTCDate() - menge);
  return d.toISOString().slice(0, 10);
}
export function lesen(t, jetzt = new Date()) {
  const name = (t.match(/^(?:neuer )?vertrag\s*:?\s*(.+?)(?:,|\s+(?:l(ä|ae)uft|gilt|endet|bis)\b)/) || t.match(/^(?:mein(?:e)?\s+)?(.+?)[- ]?vertrag\s+(?:l(ä|ae)uft|gilt|endet)\b/) || [])[1];
  const bis = datumAus(t, { jetzt, zukunft: true });
  const f = t.match(/k(ü|ue)ndigungsfrist\s*:?\s*(\d+|ein|einen|einem|zwei|drei|sechs)\s*(monat\w*|woche\w*|tag\w*)/);
  if (!name || !bis) return null;
  const zahl = f ? ({ ein: 1, einen: 1, einem: 1, zwei: 2, drei: 3, sechs: 6 }[f[2]] || Number(f[2])) : 1;
  const einheit = f ? f[3] : "monat";
  return { name: name.trim().replace(/^(mein|meine|der|die|das)\s+/, "").slice(0, 60), bis: bis.tag, frist: { zahl, einheit: einheit.replace(/e?n$/, "") }, fristGeraten: !f };
}
export function speichern(v) {
  const l = lade().filter((x) => norm(x.name) !== norm(v.name));
  const letzter = minusFrist(v.bis, v.frist.zahl, v.frist.einheit);
  l.push({ ...v, letzter, gemeldet: false });
  speichere(l);
  return `Vertrag „${v.name}“ gespeichert: läuft bis ${datumSchoen(v.bis)}. Kündigen spätestens am ${datumSchoen(letzter)}${v.fristGeraten ? " (ich habe 1 Monat Frist angenommen – sag mir sonst die Kündigungsfrist)" : ""}. Ich erinnere dich 4 Wochen vorher.`;
}
export function bald(jetzt = new Date(), tage = 90) {
  const h = heuteKey(jetzt);
  return lade().map((x) => ({ ...x, rest: tageZwischen(h, x.letzter) })).filter((x) => x.rest >= 0 && x.rest <= tage).sort((a, b) => a.rest - b.rest);
}
export function kuendigung(nameText, jetzt = new Date()) {
  const v = lade().find((x) => norm(nameText).includes(norm(x.name)) || norm(x.name).includes(norm(nameText)));
  if (!v) return { ok: false, error: `Den Vertrag „${nameText}“ kenne ich nicht.` };
  const ich = config.userName && config.userName !== "Boss" ? config.userName : "[Dein Name]";
  const text = [`${ich}`, "[Deine Adresse]", "", `An: ${v.name} – Kundenservice`, "", `Datum: ${datumSchoen(heuteKey(jetzt))}`, "", `Kündigung meines Vertrags „${v.name}“`, "[Kundennummer / Vertragsnummer]", "",
    "Sehr geehrte Damen und Herren,", "", `hiermit kündige ich meinen Vertrag fristgerecht zum ${datumSchoen(v.bis)}, hilfsweise zum nächstmöglichen Zeitpunkt.`,
    "Bitte bestätigen Sie mir die Kündigung und das Vertragsende schriftlich.", "", "Mit freundlichen Grüßen", "", ich].join("\n");
  const ordner = path.join(ARCHIV_DIR, "Dokumente");
  let datei = "";
  try { fs.mkdirSync(ordner, { recursive: true }); datei = path.join(ordner, `Kündigung ${v.name.replace(/[\\/:*?"<>|]/g, "-")} ${heuteKey(jetzt)}.txt`); fs.writeFileSync(datei, text); } catch { datei = ""; }
  return { ok: true, text, datei, satz: `Das Kündigungsschreiben für „${v.name}“ ist fertig${datei ? " und liegt im Archiv unter Dokumente" : ""}. Trag noch Adresse und Kundennummer ein und schick es selbst ab, am besten mit Bestätigung.` };
}
export async function quickCommand(t) {
  if (!/\bvertr(a|ä|ae)g\w*\b|\bk(ü|ue)ndig\w*\b/.test(t)) return null;
  const k = t.match(/\bk(ü|ue)ndigung(?:sschreiben)?\s+(?:f(ü|ue)r|von)\s+(?:den |das |die |meinen |mein |meine )?(.+?)(?:\s*vertrag)?$/);
  if (k && /\b(schreib|mach|erstell|brauche)/.test(t) || k && /^k(ü|ue)ndigung/.test(t)) { const r = kuendigung(k[3]); return { answer: r.ok ? r.satz : r.error, actions: [] }; }
  const v = lesen(t);
  if (v && /\b(l(ä|ae)uft|gilt|endet|bis)\b/.test(t)) return { answer: speichern(v), actions: [] };
  if (/\b(welche|meine|kann ich|bald|demn(ä|ae)chst)\b/.test(t) && /\bvertr(a|ä|ae)g|\bk(ü|ue)ndig/.test(t)) {
    const alle = lade();
    if (!alle.length) return { answer: "Du hast noch keine Verträge eingetragen. Sag zum Beispiel „Vertrag: Handy Telekom läuft bis 31.03.2027, Kündigungsfrist 3 Monate“.", actions: [] };
    const b = bald();
    if (!b.length) return { answer: `In den nächsten 3 Monaten musst du nichts kündigen. Du hast ${alle.length} Verträge eingetragen.`, actions: [] };
    return { answer: `Bald kündbar: ${listeText(b.map((x) => `${x.name} bis spätestens ${datumSchoen(x.letzter)} (noch ${x.rest} Tage)`))}. Sag „Kündigung für ${b[0].name} schreiben“, dann bereite ich das Schreiben vor.`, actions: [] };
  }
  return null;
}
export async function waechter(jetzt = new Date()) {
  const l = lade();
  const f = l.filter((x) => !x.gemeldet && tageZwischen(heuteKey(jetzt), x.letzter) <= 28 && tageZwischen(heuteKey(jetzt), x.letzter) >= 0);
  for (const x of f) x.gemeldet = true;
  if (f.length) { speichere(l); await import("./notify.js").then((n) => n.notifyAll("📄 Vertrag kündigen?", `${listeText(f.map((x) => `${x.name} bis ${datumSchoen(x.letzter)}`))}. Wenn du kündigen willst: „Friday, Kündigung für ${f[0].name} schreiben“.`)).catch(() => {}); }
  return { ok: true, text: f.length ? `${f.length} Vertrag/Verträge gemeldet` : "nichts fällig" };
}
