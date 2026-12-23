// Gewohnheits-Vorschläge für Automationen (v10.0.0, Erweiterungspaket Punkt 10).
// Friday schaut ins Logbuch: Sagt Boss an mindestens 4 verschiedenen Tagen (in den letzten 21) ungefähr zur selben
// Uhrzeit (±30 Min.) denselben Befehl, schlägt sie vor, das künftig selbst zu übernehmen:
//   „Du fragst fast jeden Morgen gegen 7:30 nach dem Wetter. Soll ich das ab jetzt automatisch machen?“
// Die Vorschläge stehen im Fenster Agenten-Vorschläge (Reiter „Gewohnheiten“), kommen einmal als Mitteilung und
// lassen sich per Sprache annehmen („Ja, übernimm das“ / „Nein danke“, innerhalb von 10 Minuten).
// Annehmen legt eine ganz normale Automation an (automationen.js, Aktion „Friday einen Auftrag geben“) –
// die läuft durch den Autonomie-Regler und lässt sich in der Modul-Zentrale jederzeit ändern oder löschen.
// Nichts mit Geld, Nachrichten an andere oder Smart-Home-Schlössern wird vorgeschlagen.
import * as store from "./store.js";
import * as logbuch from "./logbuch.js";
import * as automationen from "./automationen.js";
import { config } from "./config.js";
import { sauber, tagStr } from "./wunsch-hilfe.js";

const NAME = "gewohnheits-vorschlaege";
const MIN_TAGE = 4;
const FENSTER_MIN = 30;
const TAGE_ZURUECK = 21;
const lade = () => ({ liste: [], abgelehnt: [], gefragt: null, ...store.load(NAME, {}) });
const sichere = (d) => { d.liste = d.liste.slice(-40); d.abgelehnt = d.abgelehnt.slice(-200); store.save(NAME, d); };

// Was Friday nie von allein übernehmen soll.
const TABU = /\b(kauf\w*|verkauf\w*|bestell\w*|überweis\w*|ueberweis\w*|zahl\w*|bezahl\w*|trade\w*|traden|handel\w*|depot|revolut|bitcoin|krypto|ruf|anruf\w*|schreib\w*|schick\w*|sende\w*|nachricht\w*|mail\w*|sms|imessage|whatsapp|lösch\w*|loesch\w*|schloss|schlösser|tür\w*|tuer\w*|alarm\w* aus|privat-?modus|gäste-?modus|gaeste-?modus|update\w*|neu ?start\w*|wiederherstell\w*|sicherung zurück)\b/;
// Reine Rückfragen und Gesprächsfetzen sind keine Gewohnheiten.
const UNSINN = /^(ja|nein|ok|okay|danke|stopp|stop|weiter|nochmal|hallo|hi|hey|gute nacht|guten morgen|wie bitte|was|hä|tschüss|tschuess)$/;

/** Befehl vergleichbar machen. */
export function normalisiere(text) {
  return sauber(String(text || "")).k
    .replace(/\b(bitte|mal|doch|kurz|eben|jetzt|gerade|heute|nochmal|noch mal)\b/g, " ")
    .replace(/[„“"',;:]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Minuten seit Mitternacht in Fridays Zeitzone. */
function minuteVon(iso) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: config.timezone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return Number(p.hour) * 60 + Number(p.minute);
}
const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const wochentag = (tag) => new Date(`${tag}T12:00:00`).getDay();

/**
 * Gewohnheiten aus Befehlen finden (reine Funktion, für Tests).
 * @param {{at:string, tag:string, titel:string}[]} befehle
 */
export function finden(befehle, { minTage = MIN_TAGE, fenster = FENSTER_MIN } = {}) {
  const gruppen = new Map();
  for (const e of befehle) {
    const n = normalisiere(e.titel);
    if (!n || n.length < 4 || n.length > 70 || UNSINN.test(n) || TABU.test(n) || n.startsWith("🔒")) continue;
    if (!gruppen.has(n)) gruppen.set(n, { text: sauber(e.titel).t, eintraege: [] });
    gruppen.get(n).eintraege.push({ tag: e.tag, minute: minuteVon(e.at) });
  }
  const treffer = [];
  for (const [schluessel, g] of gruppen) {
    // je Tag nur der erste Befehl
    const proTag = new Map();
    for (const x of g.eintraege) if (!proTag.has(x.tag) || proTag.get(x.tag) > x.minute) proTag.set(x.tag, x.minute);
    if (proTag.size < minTage) continue;
    // bester Zeitpunkt: der mit den meisten Tagen im Fenster
    let best = null;
    for (const m of proTag.values()) {
      const tage = [...proTag].filter(([, mm]) => Math.abs(mm - m) <= fenster);
      if (!best || tage.length > best.tage.length) best = { tage };
    }
    if (!best || best.tage.length < minTage) continue;
    const minuten = best.tage.map(([, m]) => m).sort((a, b) => a - b);
    const mitte = minuten[Math.floor(minuten.length / 2)];
    const zeit = hhmm(Math.max(0, Math.round((mitte - 5) / 5) * 5)); // 5 Min. vorher, auf 5 Min. gerundet
    const wt = best.tage.map(([t]) => wochentag(t));
    const werktags = wt.every((d) => d >= 1 && d <= 5);
    treffer.push({ schluessel, text: g.text, zeit, tage: werktags ? [1, 2, 3, 4, 5] : [0, 1, 2, 3, 4, 5, 6], anzahl: best.tage.length, werktags });
  }
  return treffer.sort((a, b) => b.anzahl - a.anzahl);
}

const satz = (v) => `Du sagst ${v.werktags ? "fast jeden Werktag" : "fast jeden Tag"} gegen ${v.zeit.replace(/^0/, "")} Uhr „${v.text}“. Soll ich das ab jetzt ${v.werktags ? "werktags" : "jeden Tag"} um ${v.zeit.replace(/^0/, "")} Uhr von selbst machen?`;

/** Logbuch auswerten und neue Vorschläge anlegen. */
export function suchen({ jetzt = Date.now() } = {}) {
  const tage = new Set(Array.from({ length: TAGE_ZURUECK }, (_, i) => tagStr(-i, jetzt)));
  const befehle = logbuch.letzte({ anzahlMonate: 2, limit: 20000 }).filter((e) => e.bereich === "befehl" && e.ok !== false && tage.has(e.tag) && e.kanal !== "briefing");
  const d = lade();
  const regeln = automationen.liste().regeln || [];
  const schonDa = (v) => regeln.some((r) => r.aktion?.art === "friday" && normalisiere(r.aktion.text) === v.schluessel);
  const neu = [];
  for (const v of finden(befehle)) {
    if (d.abgelehnt.includes(v.schluessel) || schonDa(v) || d.liste.some((x) => x.schluessel === v.schluessel && x.status !== "abgelaufen")) continue;
    const e = { id: `gw${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, ...v, satz: satz(v), status: "neu", at: new Date(jetzt).toISOString() };
    d.liste.push(e);
    neu.push(e);
  }
  if (neu.length) sichere(d);
  return neu;
}

export const offen = () => lade().liste.filter((v) => v.status === "neu");

export function annehmen(id) {
  const d = lade();
  const v = d.liste.find((x) => x.id === id && x.status === "neu");
  if (!v) return { error: "Diesen Vorschlag gibt es nicht mehr." };
  const r = automationen.speichereRegel({ name: `Gewohnheit: ${v.text}`.slice(0, 80), an: true, ausloeser: { art: "taeglich", zeit: v.zeit, tage: v.tage }, aktion: { art: "friday", text: v.text } });
  if (r.error) return r;
  v.status = "uebernommen"; v.erledigt = new Date().toISOString(); v.regel = r.regel.id;
  if (d.gefragt?.id === id) d.gefragt = null;
  sichere(d);
  logbuch.eintragen({ bereich: "system", titel: `Gewohnheit übernommen: ${v.text} (${v.zeit})`, quelle: "gewohnheiten" });
  return { ok: true, art: "aktion", geklappt: true, text: `Abgemacht. Ab jetzt mache ich „${v.text}“ ${v.werktags ? "werktags" : "jeden Tag"} um ${v.zeit.replace(/^0/, "")} Uhr von selbst. Ändern oder löschen kannst du das in der Modul-Zentrale unter Automationen.` };
}

export function ablehnen(id) {
  const d = lade();
  const v = d.liste.find((x) => x.id === id);
  if (!v) return { error: "Diesen Vorschlag gibt es nicht mehr." };
  v.status = "verworfen"; v.erledigt = new Date().toISOString();
  if (!d.abgelehnt.includes(v.schluessel)) d.abgelehnt.push(v.schluessel);
  if (d.gefragt?.id === id) d.gefragt = null;
  sichere(d);
  return { ok: true };
}

/** Für das Fenster Agenten-Vorschläge (gleiches Format wie die anderen Agenten). */
export function alsAgentenVorschlaege() {
  return lade().liste.filter((v) => v.status !== "abgelaufen").map((v) => ({
    id: `gewohnheit:${v.id}`, agent: "gewohnheiten", art: "automation", status: v.status === "uebernommen" ? "uebernommen" : v.status === "verworfen" ? "verworfen" : "neu", at: v.at,
    titel: `🔁 ${v.text} – ${v.werktags ? "werktags" : "täglich"} um ${v.zeit}`, text: v.satz,
    uebernehmen: { art: "aktion", knopf: "Ja, übernimm das" }, daten: { anzahl: v.anzahl },
  }));
}

/** Einmal als Mitteilung fragen (merkt sich die Frage für 10 Minuten für „Ja, übernimm das“). */
export async function fragen(melde) {
  const v = offen().find((x) => !x.gefragt);
  if (!v) return { text: "Nichts Neues." };
  const d = lade();
  const e = d.liste.find((x) => x.id === v.id);
  e.gefragt = new Date().toISOString();
  d.gefragt = { id: v.id, at: Date.now() };
  sichere(d);
  await melde("🔁 Friday hat eine Idee", `${v.satz} Antworte im Dashboard unter Agenten-Vorschläge oder sag „Friday, übernimm das“.`);
  return { text: `Gefragt: ${v.text}` };
}

const JA = /^(?:ja|jawohl|klar|gerne|gern|okay|ok|mach das|mach mal|ja mach das|ja,? (?:übernimm|uebernimm) das|(?:übernimm|uebernimm) das(?: ab jetzt)?|ja bitte|das kannst du übernehmen|übernimm die gewohnheit)$/;
const NEIN = /^(?:nein|nee|ne|nein danke|lieber nicht|nicht nötig|nicht noetig|lass mal|lass das)$/;
const LISTE = /^(?:hast du (?:gewohnheits-?)?vorschläge(?: für mich)?|was (?:könntest|kannst) du (?:für mich )?(?:automatisch )?übernehmen|welche gewohnheiten hast du (?:bei mir )?(?:erkannt|bemerkt)|gewohnheits-?vorschläge)$/;

/** Sprachbefehle: Vorschläge hören, annehmen, ablehnen (nur kurz nach einer Frage). */
export function quickCommand(text) {
  const { k } = sauber(text);
  if (LISTE.test(k)) {
    let o = offen();
    if (!o.length) { suchen(); o = offen(); }
    if (!o.length) return { answer: "Gerade sehe ich keine feste Gewohnheit, die ich übernehmen könnte. Ich achte weiter darauf.", actions: ["vorschlaege:gewohnheiten"] };
    const d = lade();
    d.gefragt = { id: o[0].id, at: Date.now(), sprache: true };
    sichere(d);
    return { answer: o[0].satz, actions: ["vorschlaege:gewohnheiten", "zuhoeren"] };
  }
  const d = lade();
  const frisch = d.gefragt && Date.now() - d.gefragt.at < 10 * 60 * 1000;
  if (!frisch) return null;
  // „Ja“/„Nein“ allein nur, wenn Friday eben per Sprache gefragt hat (2 Min.) – sonst gehört es woanders hin.
  const direkt = /(?:übernimm|uebernimm)/.test(k);
  if (!direkt && !(d.gefragt.sprache && Date.now() - d.gefragt.at < 2 * 60 * 1000)) return null;
  if (JA.test(k)) { const r = annehmen(d.gefragt.id); return { answer: r.error || r.text, actions: ["vorschlaege:gewohnheiten"] }; }
  if (NEIN.test(k)) { ablehnen(d.gefragt.id); return { answer: "Alles klar, dann lasse ich das. Ich frage dazu nicht noch einmal.", actions: ["vorschlaege:gewohnheiten"] }; }
  return null;
}

export async function gewohnheitsStart() {
  const hz = await import("./herzschlag.js");
  hz.aufgabeRegistrieren("gewohnheits-vorschlaege", {
    name: "Gewohnheits-Vorschläge", text: "Sucht abends im Logbuch nach Befehlen, die du fast täglich zur selben Zeit gibst, und fragt, ob Friday sie übernehmen soll.",
    art: "taeglich", zeit: "19:30", standardAn: true,
    lauf: async () => {
      const neu = suchen();
      if (!neu.length) return { text: "Keine neue Gewohnheit." };
      const { notifyAll } = await import("./notify.js");
      return fragen((t, m) => notifyAll(t, m));
    },
  });
}
