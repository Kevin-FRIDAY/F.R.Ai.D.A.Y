// v18.8.0 Jahresrückblick, Fridays Tagebuch und Wochenplaner (Ideen aus dem Projekt-Chat, 31.12.2026).
// Alles ohne Claude und nur aus Fridays eigenen Daten (Logbuch, Archiv, Aufgaben, Apple-Kalender über den Mac-Agenten).
//  - „Friday, wie war mein Jahr?“ → Jahresrückblick mit Zahlen und Highlights aus dem Logbuch.
//  - „Friday, was steht in deinem Tagebuch?“ → drei Sätze: was heute los war, das Wichtigste, was morgen ansteht.
//    Nur auf Nachfrage, Friday liest es nie von allein vor.
//  - „Friday, plan meine Woche“ → Termine bleiben fest, offene Aufgaben werden auf die freien Lücken der Woche verteilt.
//    Erst nach „Ja, eintragen“ landen die Blöcke im Apple-Kalender.
import fs from "node:fs";
import path from "node:path";
import * as store from "./store.js";
import * as logbuch from "./logbuch.js";
import * as kalender from "./kalender.js";
import * as geb from "./geburtstage.js";
import { config, ROOT } from "./config.js";
import { tagStr, uhrJetzt } from "./wunsch-hilfe.js";
import { planen } from "./tagesplan.js";

const WT = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
const MONAT = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
const ZAHL = ["keine", "eine", "zwei", "drei", "vier", "fünf", "sechs", "sieben", "acht", "neun", "zehn", "elf", "zwölf"];
const zahl = (n) => (n <= 12 ? ZAHL[n] : n.toLocaleString("de-DE"));
const mal = (n) => (n === 1 ? "einmal" : `${n.toLocaleString("de-DE")}-mal`);
const liste = (a) => (a.length > 1 ? `${a.slice(0, -1).join(", ")} und ${a.at(-1)}` : a[0] || "");
const sicher = async (fn) => { try { return await fn(); } catch { return null; } };
const wochentag = (tag) => WT[new Date(`${tag}T12:00:00Z`).getUTCDay()];
const datumText = (tag) => { const [, m, d] = tag.split("-").map(Number); return `${d}. ${MONAT[m - 1]}`; };
const anrede = () => {
  const n = String(config.userName || "").trim();
  return /^(ja|ok|okay|boss)?$/i.test(n) ? "" : n;
};
const uhr = (min) => { const h = Math.floor(min / 60), m = Math.round(min % 60); return m ? `${h}:${String(m).padStart(2, "0")}` : `${h} Uhr`; };
// Bereiche, die beim Erzählen nichts hergeben (Befehle zählen wir extra, System/Updates sind Technik).
const LANGWEILIG = new Set(["befehl", "system", "update", "sonstiges", "rueckblick", "fehler", "sicherung"]);

// ======================= 📆 Jahresrückblick =======================
function aktuelleVersion() {
  try { return fs.readFileSync(path.join(ROOT, "..", "VERSION"), "utf8").trim(); } catch { return ""; }
}

/** Zahlen und Highlights eines Jahres aus Logbuch + Archiv. Reine Auswertung, schreibt nichts. */
export function jahresDaten(jahr = Number(tagStr().slice(0, 4))) {
  const j = String(jahr);
  const eintraege = logbuch.monate().filter((m) => m.startsWith(`${j}-`)).flatMap((m) => logbuch.monatEintraege(m));
  const tage = new Map(), monate = new Map(), bereiche = new Map(), stunden = new Array(24).fill(0);
  let befehle = 0, fehler = 0, claude = 0;
  const erledigt = [], updates = [];
  for (const e of eintraege) {
    tage.set(e.tag, (tage.get(e.tag) || 0) + 1);
    const m = Number(String(e.tag).slice(5, 7));
    monate.set(m, (monate.get(m) || 0) + 1);
    if (e.bereich === "befehl") {
      befehle++;
      const h = sicher2(() => uhrJetzt(Date.parse(e.at)).h);
      if (Number.isInteger(h)) stunden[h]++;
    } else if (!LANGWEILIG.has(e.bereich)) bereiche.set(e.bereich, (bereiche.get(e.bereich) || 0) + 1);
    if (e.ok === false) fehler++;
    if (e.claude) claude++;
    if (/^Aufgabe erledigt: /.test(e.titel)) erledigt.push(e.titel.replace(/^Aufgabe erledigt: /, ""));
    const u = String(e.titel).match(/^Update installiert: (\S+) → (\S+)/);
    if (u) updates.push({ von: u[1], nach: u[2], tag: e.tag });
  }
  let gespraeche = 0;
  try { gespraeche = store.leseArchiv().filter((e) => String(e.at || "").startsWith(j)).length; } catch { /* egal */ }
  const sortiert = (map) => [...map.entries()].sort((a, b) => b[1] - a[1]);
  const topTag = sortiert(tage)[0];
  const topMonat = sortiert(monate)[0];
  const topStunde = stunden.reduce((best, n, h) => (n > stunden[best] ? h : best), 0);
  const ersterTag = [...tage.keys()].sort()[0] || null;
  return {
    jahr: Number(j),
    eintraege: eintraege.length,
    befehle, gespraeche, fehler, claude,
    aktiveTage: tage.size,
    ersterTag,
    topTag: topTag ? { tag: topTag[0], anzahl: topTag[1] } : null,
    topMonat: topMonat ? { monat: topMonat[0], name: MONAT[topMonat[0] - 1], anzahl: topMonat[1] } : null,
    topStunde: befehle ? topStunde : null,
    bereiche: sortiert(bereiche).slice(0, 6).map(([id, n]) => ({ id, name: logbuch.BEREICHE[id]?.[1] || id, icon: logbuch.BEREICHE[id]?.[0] || "•", anzahl: n })),
    erledigt: erledigt.length, erledigtBeispiele: erledigt.slice(-3),
    updates: updates.length,
    versionVon: updates[0]?.von || null,
    versionNach: updates.at(-1)?.nach || aktuelleVersion() || null,
    monate: Array.from({ length: 12 }, (_, i) => monate.get(i + 1) || 0),
  };
}
function sicher2(fn) { try { return fn(); } catch { return null; } }

/** Der Rückblick als vorlesbarer Text. */
export function jahresRueckblick(jahr, { jetzt = Date.now() } = {}) {
  const d = jahresDaten(jahr);
  const name = anrede();
  if (!d.eintraege && !d.gespraeche) return { ...d, text: `Für ${d.jahr} habe ich nichts in meinem Logbuch, ${name || "Boss"}. Da kann ich leider keinen Rückblick machen.` };
  const s = [];
  const seit = d.ersterTag && d.ersterTag > `${d.jahr}-01-07` ? `Seit dem ${datumText(d.ersterTag)} haben` : "Dieses Jahr haben";
  s.push(`Dein Jahr ${d.jahr} mit mir: ${seit} wir an ${d.aktiveTage === 1 ? "einem Tag" : `${zahl(d.aktiveTage)} Tagen`} zusammengearbeitet${d.befehle ? `, du hast mir ${d.befehle.toLocaleString("de-DE")} ${d.befehle === 1 ? "Befehl" : "Befehle"} gegeben` : ""}${d.gespraeche > d.befehle ? ` und wir haben ${d.gespraeche.toLocaleString("de-DE")}-mal gesprochen` : ""}.`);
  if (d.topMonat && d.topTag) s.push(`Am meisten los war im ${d.topMonat.name}, der stärkste Tag war der ${datumText(d.topTag.tag)} mit ${d.topTag.anzahl.toLocaleString("de-DE")} Einträgen im Logbuch.`);
  if (d.bereiche.length) s.push(`Ganz vorne ${d.bereiche.length === 1 ? "lag" : "lagen"} ${liste(d.bereiche.slice(0, 3).map((b) => `${b.name} (${b.anzahl.toLocaleString("de-DE")})`))}.`);
  if (d.erledigt) s.push(`Du hast ${d.erledigt === 1 ? "eine Aufgabe" : `${d.erledigt.toLocaleString("de-DE")} Aufgaben`} mit mir erledigt.`);
  if (d.updates > 1 && d.versionVon) s.push(`Ich selbst habe ${d.updates} Updates bekommen, von Version ${d.versionVon} bis ${d.versionNach}.`);
  else if (d.versionNach) s.push(`Ich laufe inzwischen als Version ${d.versionNach}.`);
  if (d.topStunde != null) s.push(`Am liebsten hast du mich gegen ${d.topStunde} Uhr gerufen.`);
  const m = new Date(jetzt).getMonth();
  if (m === 11 || m === 0) s.push(`Danke für dieses Jahr${name ? `, ${name}` : ""}. Auf ein starkes ${d.jahr + 1}!`);
  return { ...d, text: s.join(" ") };
}

// ======================= 📔 Fridays Tagebuch =======================
const TB_DATEI = "friday-tagebuch";
export const tagebuchVerlauf = () => (store.load(TB_DATEI, []) || []).slice().reverse();

/** Drei Sätze über den Tag aus Fridays Sicht. Wird gespeichert (ein Eintrag pro Tag), aber nie von allein vorgelesen. */
export async function fridaysTagebuch({ tag = tagStr(), speichern = true } = {}) {
  const lb = logbuch.tag({ tag, limit: 5000 });
  const l = lb.eintraege || [];
  const zahlen = {};
  for (const e of l) if (!LANGWEILIG.has(e.bereich)) zahlen[e.bereich] = (zahlen[e.bereich] || 0) + 1;
  const themen = Object.entries(zahlen).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([b]) => logbuch.BEREICHE[b]?.[1] || b);
  const heute = tag === tagStr();
  const wann = heute ? "Heute" : `Am ${wochentag(tag)}`;
  // Satz 1: was los war
  const s1 = lb.befehle
    ? `${wann} hast du mich ${mal(lb.befehle)} gebraucht${themen.length ? `, vor allem für ${liste(themen)}` : ""}.`
    : l.length ? `${wann} war es ruhig zwischen uns, ich habe nur still im Hintergrund gearbeitet.` : `${wann} war es ganz still, wir haben nicht gesprochen.`;
  // Satz 2: das Wichtigste
  const erledigt = l.filter((e) => /^Aufgabe erledigt: /.test(e.titel)).map((e) => e.titel.replace(/^Aufgabe erledigt: /, ""));
  const besonders = l.find((e) => ["werkstatt", "haus", "anruf"].includes(e.bereich) && e.ok !== false);
  let s2;
  if (erledigt.length) s2 = `Das Beste: ${erledigt.length === 1 ? `du hast „${erledigt[0]}“ erledigt` : `du hast ${zahl(erledigt.length)} Aufgaben erledigt, darunter „${erledigt[0]}“`}.`;
  else if (besonders) s2 = `Besonders war: ${besonders.titel.replace(/[.!]+$/, "")}.`;
  else if (lb.fehler) s2 = `${lb.fehler === 1 ? "Einmal hat" : `${zahl(lb.fehler)[0].toUpperCase()}${zahl(lb.fehler).slice(1)}-mal hat`} bei mir etwas nicht geklappt, das steht im Logbuch.`;
  else s2 = lb.befehle ? "Alles lief rund, kein einziger Fehler." : "Ich habe die Zeit genutzt und alles in Ordnung gehalten.";
  // Satz 3: morgen
  const morgen = [];
  if (heute) {
    const kal = kalender.kalenderBereit() ? await sicher(() => kalender.termine(1, 1, { warten: 6000 })) : null;
    if (kal?.ok) morgen.push(...kal.termine.slice(0, 2).map((t) => (t.ganz ? t.titel : `um ${uhrJetzt(+t.start).h}${uhrJetzt(+t.start).m ? `:${String(uhrJetzt(+t.start).m).padStart(2, "0")}` : " Uhr"} ${t.titel}`)));
    const mrg = tagStr(1);
    morgen.push(...store.getReminders().filter((r) => !r.done && r.due && tagStr(0, Date.parse(r.due)) === mrg).slice(0, 2).map((r) => r.text));
    const g = sicher2(() => geb.kommende(1).filter((e) => e.tage === 1).map((e) => `${e.name} hat Geburtstag`)) || [];
    morgen.push(...g.slice(0, 1));
  }
  const s3 = !heute ? "" : morgen.length ? `Morgen steht an: ${liste(morgen.slice(0, 3))}.` : "Morgen steht nichts Festes an, ein guter Tag für Neues.";
  const text = [s1, s2, s3].filter(Boolean).join(" ");
  const eintrag = { tag, at: new Date().toISOString(), text };
  if (speichern) {
    const alt = (store.load(TB_DATEI, []) || []).filter((e) => e.tag !== tag);
    store.save(TB_DATEI, [...alt, eintrag].sort((a, b) => (a.tag < b.tag ? -1 : 1)).slice(-400));
  }
  return eintrag;
}

// ======================= 🗓 Wochenplaner =======================
const WP_DATEI = "wochenplan";
let offen = null; // { plan, ts } – wartet auf „Ja, eintragen“
const OFFEN_MS = 10 * 60_000;
const minuten = (ms) => { const u = uhrJetzt(ms); return u.h * 60 + u.m; };
export const _reset = () => { offen = null; };

/** Bundesweite Feiertage (fest + Ostern-abhängig) als "JJJJ-MM-TT" – an diesen Tagen plant Friday wie am Wochenende. */
export function feiertage(jahr) {
  const a = jahr % 19, b = Math.floor(jahr / 100), c = jahr % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const monat = Math.floor((h + l - 7 * m + 114) / 31), tag = ((h + l - 7 * m + 114) % 31) + 1;
  const ostern = Date.UTC(jahr, monat - 1, tag);
  const plus = (n) => new Date(ostern + n * 864e5).toISOString().slice(0, 10);
  return new Map([
    [`${jahr}-01-01`, "Neujahr"], [plus(-2), "Karfreitag"], [plus(1), "Ostermontag"], [`${jahr}-05-01`, "Tag der Arbeit"],
    [plus(39), "Christi Himmelfahrt"], [plus(50), "Pfingstmontag"], [`${jahr}-10-03`, "Tag der Deutschen Einheit"],
    [`${jahr}-12-25`, "1. Weihnachtstag"], [`${jahr}-12-26`, "2. Weihnachtstag"],
  ]);
}
const feiertagName = (tag) => feiertage(Number(tag.slice(0, 4))).get(tag) || "";

/**
 * Plant die Woche. Termine bleiben fest, Aufgaben (wichtigste zuerst) werden gleichmäßig auf die Werktage verteilt,
 * am Wochenende höchstens eine kleine Sache. Reine Planung, trägt nichts ein.
 * @param {{naechste?:boolean, jetzt?:number, termine?:Array, aufgaben?:Array}} opt termine/aufgaben nur für Tests
 */
export async function planeWoche({ naechste = false, jetzt = Date.now(), termine = null, aufgaben = null } = {}) {
  const ts = store.load("tagesplan", {});
  const von = Number.isInteger(ts.von) ? ts.von : 8, bis = Number.isInteger(ts.bis) ? ts.bis : 20;
  const heute = tagStr(0, jetzt);
  const wt = new Date(`${heute}T12:00:00Z`).getUTCDay();
  let start = 0;
  if (naechste) start = ((8 - wt) % 7) || 7; // nächster Montag
  else if (minuten(jetzt) >= bis * 60 - 30) start = 1; // nach Feierabend ab morgen
  const tage = Array.from({ length: 7 }, (_, i) => tagStr(start + i, jetzt));

  let kalOk = true, kalHinweis = "";
  if (!termine) {
    const kal = kalender.kalenderBereit() ? await sicher(() => kalender.termine(start, 7, { warten: 10000 })) : null;
    kalOk = Boolean(kal?.ok);
    if (!kalOk) kalHinweis = kal?.error || "Den Kalender am Mac konnte ich nicht lesen, ich plane ohne Termine.";
    termine = kalOk ? kal.termine : [];
  }
  if (!aufgaben) {
    const P = await sicher(() => import("./persoenlich.js"));
    aufgaben = ((P && sicher2(() => P.prioritaeten())) || []).filter((x) => x.quelle !== "Erinnerung").slice(0, 40);
  }
  const pool = aufgaben.slice();
  const istWerktag = (t) => ![0, 6].includes(new Date(`${t}T12:00:00Z`).getUTCDay()) && !feiertagName(t);
  let werktageRest = tage.filter(istWerktag).length;
  const plan = [];
  for (const tag of tage) {
    // gleichmäßig verteilen: was übrig ist durch die restlichen Werktage (höchstens 4 am Tag)
    const quote = Math.max(1, Math.min(4, Math.ceil(pool.length / Math.max(1, werktageRest))));
    if (istWerktag(tag)) werktageRest--;
    const wtag = new Date(`${tag}T12:00:00Z`).getUTCDay();
    const feiertag = feiertagName(tag);
    const wochenende = wtag === 0 || wtag === 6 || Boolean(feiertag);
    const fest = termine.filter((t) => tagStr(0, +new Date(t.start)) === tag || (t.ganz && tagStr(0, +new Date(t.start)) <= tag && tagStr(0, +new Date(t.ende || t.start) - 1) >= tag)).map((t) => {
      const s = +new Date(t.start), e = +new Date(t.ende || t.start);
      return { titel: t.titel, ganz: Boolean(t.ganz), vonMin: minuten(s), bisMin: tagStr(0, e) !== tag ? 24 * 60 : minuten(e) };
    });
    const n = wochenende ? Math.min(1, pool.length) : quote;
    const kandidaten = wochenende ? pool.filter((x) => (x.aufwand || 2) === 1).slice(0, n) : pool.slice(0, n);
    const p = planen({ termine: fest, aufgaben: kandidaten, jetztMin: tag === heute ? minuten(jetzt) : 0, von, bis });
    const gesetzt = new Set(p.bloecke.filter((b) => b.art === "aufgabe").map((b) => b.text.replace(/^Anfangen: /, "")));
    for (let i = pool.length - 1; i >= 0; i--) if (gesetzt.has(pool[i].text)) pool.splice(i, 1);
    plan.push({
      tag, wochentag: WT[wtag], wochenende, ...(feiertag ? { feiertag } : {}),
      termine: fest.map((t) => ({ titel: t.titel, ganz: t.ganz, von: t.ganz ? null : uhr(t.vonMin) })),
      bloecke: p.bloecke.filter((b) => b.art !== "termin").map((b) => ({ art: b.art, text: b.text, von: b.von, bis: b.bis, vonText: b.vonText, bisText: b.bisText })),
    });
  }
  const ergebnis = { ok: true, erstellt: new Date(jetzt).toISOString(), ab: tage[0], bis: tage.at(-1), naechste, von, bisStunde: bis, tage: plan, uebrig: pool.map((x) => x.text), kalender: { ok: kalOk, hinweis: kalHinweis }, eingetragen: false };
  store.save(WP_DATEI, ergebnis);
  return ergebnis;
}
export const letzterPlan = () => store.load(WP_DATEI, null);
const aufgabenBloecke = (p) => p.tage.flatMap((t) => t.bloecke.filter((b) => b.art === "aufgabe").map((b) => ({ ...b, tag: t.tag })));

export function planSatz(p) {
  const bl = aufgabenBloecke(p);
  const termineAnz = p.tage.reduce((s, t) => s + t.termine.length, 0);
  if (!bl.length) {
    if (!p.kalender.ok) return `Offene Aufgaben habe ich keine gefunden. ${p.kalender.hinweis}`;
    return `${termineAnz ? `Diese Woche hast du ${termineAnz === 1 ? "einen Termin" : `${zahl(termineAnz)} Termine`}` : "Diese Woche steht noch nichts im Kalender"}, offene Aufgaben habe ich keine gefunden.`;
  }
  const teile = [];
  const frei = [];
  for (const t of p.tage) {
    const a = t.bloecke.filter((b) => b.art === "aufgabe");
    if (!a.length && !t.termine.length) { frei.push(t.feiertag ? `${t.wochentag} (${t.feiertag})` : t.wochentag); continue; }
    if (frei.length) { teile.push(`${liste(frei)} ${frei.length === 1 ? "ist" : "sind"} frei`); frei.length = 0; }
    const ter = t.termine.length ? (t.termine.length === 1 ? "ein Termin" : `${zahl(t.termine.length)} Termine`) : "";
    const auf = a.slice(0, 2).map((b) => `um ${uhr(b.von)} ${b.text}`);
    teile.push(`${t.wochentag}: ${[ter, auf.length ? `${ter ? "dazu " : ""}${liste(auf)}` : ""].filter(Boolean).join(", ")}${a.length > 2 ? ` und ${zahl(a.length - 2)} mehr` : ""}`);
  }
  if (frei.length) teile.push(`${liste(frei)} ${frei.length === 1 ? "bleibt" : "bleiben"} frei`);
  const s = [`Dein Wochenplan ${p.naechste ? "für nächste Woche" : `ab ${p.ab === tagStr() ? "heute" : p.tage[0].wochentag}`}: ${teile.join(". ")}.`];
  if (p.uebrig.length) s.push(`${p.uebrig.length === 1 ? "Eine Aufgabe passt" : `${zahl(p.uebrig.length)[0].toUpperCase()}${zahl(p.uebrig.length).slice(1)} Aufgaben passen`} nicht mehr rein.`);
  if (!p.kalender.ok) s.push(p.kalender.hinweis);
  if (kalender.kalenderBereit()) s.push(`Soll ich die ${bl.length === 1 ? "Aufgabe" : `${zahl(bl.length)} Aufgaben`} in deinen Kalender eintragen? Sag „Ja, eintragen“.`);
  return s.join(" ");
}

/** Trägt die Aufgaben-Blöcke des letzten Plans in den Apple-Kalender ein (über den Mac-Agenten). */
export async function eintragen() {
  const p = letzterPlan();
  if (!p) return { ok: false, error: "Es gibt noch keinen Wochenplan. Sag „Friday, plan meine Woche“." };
  if (p.eingetragen) return { ok: true, text: "Der Wochenplan steht schon in deinem Kalender.", anzahl: 0 };
  if (!kalender.kalenderBereit()) return { ok: false, error: "Der Kalender am Mac ist gerade nicht erreichbar. Der Plan bleibt gespeichert, versuch es gleich nochmal." };
  const bl = aufgabenBloecke(p).filter((b) => `${b.tag}` >= tagStr());
  let n = 0;
  const fehler = [];
  for (const b of bl) {
    const [y, m, d] = b.tag.split("-").map(Number);
    const r = await sicher(() => kalender.neuerTermin({ titel: b.text, zeit: { y, m, d, h: Math.floor(b.von / 60), mi: b.von % 60 }, dauer: b.bis - b.von }));
    if (r?.ok) n++; else fehler.push(b.text);
  }
  p.eingetragen = n > 0 && !fehler.length;
  store.save(WP_DATEI, p);
  logbuch.eintragen({ bereich: "kalender", titel: `Wochenplan eingetragen: ${n} von ${bl.length} Blöcken`, details: bl.map((b) => `${b.tag} ${b.vonText} ${b.text}`).join(" · "), ok: !fehler.length });
  if (!n) return { ok: false, error: "Ich konnte nichts eintragen, der Kalender am Mac hat nicht geantwortet." };
  return { ok: true, anzahl: n, text: `Erledigt, ${n === 1 ? "eine Aufgabe steht" : `${zahl(n)} Aufgaben stehen`} jetzt in deinem Kalender.${fehler.length ? ` ${zahl(fehler.length)[0].toUpperCase()}${zahl(fehler.length).slice(1)} hat nicht geklappt.` : ""}` };
}

// ======================= Sprachbefehle =======================
const JAHR = /\b(jahres-?r(?:ü|ue)ckblick|jahresbilanz|wie war (?:mein|das|unser|dein) jahr|r(?:ü|ue)ckblick (?:auf )?(?:das|dieses|mein|unser|letztes) jahr|r(?:ü|ue)ckblick (?:auf )?20\d\d|was haben wir (?:dieses|das|letztes|im letzten) jahr (?:alles )?(?:zusammen |gemeinsam )?(?:gemacht|geschafft)|(?:mein|unser) jahr (?:20\d\d )?mit dir)\b/;
const TAGEBUCH = /\b(?:dein(?:em|en)? tagebuch|fridays tagebuch|tagebuch von friday)\b/;
const WOCHE = /^(?:(?:bitte |kannst du |könntest du )?(?:plan|plane|planen|plan mir|plane mir|organisier|organisiere|verteil|verteile)(?: mir| du| bitte)* (?:meine|die|diese|unsere|nächste|naechste|kommende|meine nächste|meine naechste) woche|(?:mach|erstell|erstelle|bau)(?: mir)? (?:einen |meinen |den )?wochenplan(?: für (?:diese|die|nächste|naechste) woche)?|wochenplan(?:ung)?|plan (?:für )?(?:die|meine) woche)(?: bitte)?$/;
const ZEIG_WOCHE = /^(?:zeig|zeige|öffne|oeffne)(?: mir)? (?:meinen |den )?wochenplan$|^was steht (?:in )?(?:meinem|im) wochenplan$/;
const JA = /^(?:(?:ja|jap|jo|klar|genau|ok|okay|gerne|gern|bitte|mach das|mach|los)\b[ ,]*)+(?:trag(?:e)? (?:es|sie|das|alles|den plan|die aufgaben|die blöcke)(?: in den kalender)? ein|eintragen|in den kalender(?: eintragen)?|bitte|gerne|danke)?$|^(?:trag(?:e)? (?:es|sie|das|alles|den plan|den wochenplan|die aufgaben|die blöcke)(?: in (?:den|meinen) kalender)? ein|in den kalender eintragen|eintragen)(?: bitte)?$/;
const NEIN = /^(?:nein|nee|ne|nö|noe|lieber nicht|nicht eintragen|abbrechen|doch nicht|lass es|lass mal)(?: danke| bitte)?$/;

export async function quickCommand(text, { jetzt = Date.now() } = {}) {
  const roh = String(text || "").trim();
  if (!roh || roh.length > 300) return null;
  const k = roh.toLowerCase().replace(/^(hey |hallo |ok |okay )?(friday|freitag)(?!s)[ ,.!:]*/, "").replace(/[?!.]+$/, "").trim();

  // Antwort auf „Soll ich das eintragen?“ – gilt nur direkt danach.
  if (offen && Date.now() - offen.ts < OFFEN_MS) {
    if (JA.test(k)) { offen = null; const r = await eintragen(); return { answer: r.ok ? r.text : r.error, actions: ["wunsch:wochenplan"] }; }
    if (NEIN.test(k)) { offen = null; return { answer: "Okay, ich trage nichts ein. Der Plan bleibt in deiner Wunschliste.", actions: [] }; }
  }
  offen = null;

  if (JAHR.test(k)) {
    const jz = Number(tagStr(0, jetzt).slice(0, 4));
    const ausdr = k.match(/\b(20\d\d)\b/);
    const d = new Date(jetzt);
    const jahr = ausdr ? Number(ausdr[1]) : /\bletzte[ns]? jahr|\bvorjahr/.test(k) || (d.getMonth() === 0 && d.getDate() <= 14) ? jz - 1 : jz;
    const r = jahresRueckblick(jahr, { jetzt });
    logbuch.eintragen({ bereich: "rueckblick", titel: `Jahresrückblick ${jahr} erzählt`, details: r.text.slice(0, 600) });
    return { answer: r.text, actions: [`wunsch:jahr`] };
  }

  if (TAGEBUCH.test(k) && !/^tagebuch\s*:/.test(k)) {
    if (/\bgestern\b/.test(k)) {
      const g = tagStr(-1, jetzt);
      const e = (store.load(TB_DATEI, []) || []).find((x) => x.tag === g) || await fridaysTagebuch({ tag: g, speichern: false });
      return { answer: `Mein Tagebuch von gestern: ${e.text}`, actions: ["wunsch:fridaytagebuch"] };
    }
    const e = await fridaysTagebuch();
    return { answer: e.text, actions: ["wunsch:fridaytagebuch"] };
  }

  if (ZEIG_WOCHE.test(k)) {
    const p = letzterPlan();
    return { answer: p ? `Dein letzter Wochenplan ab ${p.tage[0].wochentag}. ${planSatz(p).replace(/^Dein Wochenplan [^:]+: /, "")}` : "Es gibt noch keinen Wochenplan. Sag „Friday, plan meine Woche“.", actions: ["wunsch:wochenplan"] };
  }
  if (WOCHE.test(k) && !/tabelle/.test(k)) {
    const p = await planeWoche({ naechste: /n(?:ä|ae)chste|kommende/.test(k), jetzt });
    if (aufgabenBloecke(p).length && kalender.kalenderBereit()) offen = { ts: Date.now() };
    logbuch.eintragen({ bereich: "kalender", titel: `Wochenplan erstellt (${aufgabenBloecke(p).length} Aufgaben verteilt)`, details: `${p.ab} bis ${p.bis}` });
    return { answer: planSatz(p), actions: ["wunsch:wochenplan"] };
  }
  return null;
}
