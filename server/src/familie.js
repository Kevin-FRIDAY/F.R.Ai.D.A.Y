// Familien-Pinnwand (v1.160.0, Wunsch aus der Ideen-Schmiede).
// Mehrere Profile (Kevin, Carla …) mit eigener Liste und eigenen Erinnerungen, dazu eine gemeinsame Pinnwand.
// "Friday, schreib an die Pinnwand: Oma kommt Sonntag" · "Was steht an der Pinnwand?"
// "Setz Windeln auf Carlas Liste" · "Was steht auf Carlas Liste?" · "Erinner Carla morgen um 8 an den Arzt"
// Alles bleibt auf dem Mac (data/familie.json). Erinnerungen laufen über Fridays normale Erinnerungen.
import * as store from "./store.js";
import * as logbuch from "./logbuch.js";
import { config } from "./config.js";
import { U } from "./datum.js";
import { neueId, sauber, tagStr, uhrzeit, datumLang } from "./wunsch-hilfe.js";
import { parseZeit } from "./offline.js";

const DATEI = "familie";
const FARBEN = ["#ff8a2a", "#38e1ff", "#ff6fb5", "#38e08c", "#a978ff", "#ffc44d"];
const lade = () => {
  const d = store.load(DATEI, {});
  return { profile: d.profile?.length ? d.profile : [{ id: "ich", name: config.userName && config.userName !== "Boss" ? config.userName : "Kevin", emoji: "🦾", farbe: FARBEN[0] }], pinnwand: d.pinnwand || [], listen: d.listen || {},
    aktiv: d.aktiv || null, aktivSeit: d.aktivSeit || null, notizen: d.notizen || {} };
};
const sichere = (d) => store.save(DATEI, d);
export const stand = () => { const d = lade(); const a = aktivesProfil(); return { ...d, aktiv: a.id, aktivName: a.name, haupt: d.profile[0].id, pinnwand: d.pinnwand.slice().reverse() }; };

export function profilSpeichern({ id, name, emoji = "🙂", farbe, anrede } = {}) {
  const n = String(name || "").trim().slice(0, 30);
  if (!n) throw new Error("Wie heißt das Profil?");
  const d = lade();
  let p = d.profile.find((x) => x.id === id) || d.profile.find((x) => x.name.toLowerCase() === n.toLowerCase());
  if (!p) { if (d.profile.length >= 8) throw new Error("Höchstens 8 Profile."); p = { id: neueId() }; d.profile.push(p); }
  Object.assign(p, { name: n, emoji: String(emoji).slice(0, 4) || "🙂", farbe: /^#[0-9a-f]{6}$/i.test(farbe || "") ? farbe : p.farbe || FARBEN[d.profile.length % FARBEN.length] });
  if (anrede !== undefined) { const a = String(anrede || "").trim().slice(0, 30); if (a) p.anrede = a; else delete p.anrede; } // v10.0.0
  sichere(d);
  return p;
}
export function profilWeg(id) { const d = lade(); if (d.profile.length <= 1) throw new Error("Ein Profil muss bleiben."); if (d.profile[0].id === id) throw new Error("Das Hauptprofil bleibt."); d.profile = d.profile.filter((p) => p.id !== id); delete d.listen[id]; delete d.notizen[id]; if (d.aktiv === id) { d.aktiv = null; d.aktivSeit = null; } sichere(d); return true; }

// ---------- v10.0.0 Mehrere Profile mit eigener Anrede und eigenen Daten (Erweiterungspaket Punkt 14) ----------
// „Friday, hier ist Carla“ → Friday spricht Carla mit ihrer Anrede an, „meine Liste“ ist Carlas Liste, was Carla
// Friday über sich erzählt („merk dir …“), landet in Carlas Profil statt in Bosses Gedächtnis, und Bosses private
// Dinge (Gedächtnis, Konten, Nachrichten) gibt Friday ihr nicht ungefragt heraus. Nach 3 Stunden (oder mit
// „hier ist Kevin“ / „ich bin wieder da“) gilt wieder das Hauptprofil.
export const PROFIL_STUNDEN = 3;
export function aktivesProfil(jetzt = Date.now()) {
  const d = lade();
  const haupt = d.profile[0];
  const p = d.aktiv && d.profile.find((x) => x.id === d.aktiv);
  if (!p || p.id === haupt.id) return { ...haupt, haupt: true };
  if (d.aktivSeit && jetzt - Date.parse(d.aktivSeit) > PROFIL_STUNDEN * 3600 * 1000) {
    d.aktiv = null; d.aktivSeit = null; sichere(d);
    return { ...haupt, haupt: true };
  }
  return { ...p, haupt: false };
}
export const istHauptProfil = () => aktivesProfil().haupt;
export function wechseln(idOderName) {
  const d = lade();
  const p = d.profile.find((x) => x.id === idOderName) || finde(d, idOderName);
  if (!p) return { error: `Ein Profil „${idOderName}“ gibt es noch nicht. Leg es im Fenster Familie an.` };
  const haupt = p.id === d.profile[0].id;
  d.aktiv = haupt ? null : p.id;
  d.aktivSeit = haupt ? null : new Date().toISOString();
  d.profile.find((x) => x.id === p.id).zuletzt = new Date().toISOString();
  sichere(d);
  logbuch.eintragen({ bereich: "familie", titel: `Profil gewechselt: ${p.name}` });
  return { ok: true, profil: { ...p, haupt } };
}
export const anredeVon = (p) => String(p?.anrede || p?.name || "").trim();
/** Notiz für das aktive (Neben-)Profil merken – statt in Bosses Gedächtnis. */
export function notizMerken(text, profilId = aktivesProfil().id) {
  const t = String(text || "").trim().slice(0, 300);
  if (!t) return { error: "Was soll ich mir merken?" };
  const d = lade();
  (d.notizen[profilId] ||= []).push({ id: neueId(), text: t, at: new Date().toISOString() });
  d.notizen[profilId] = d.notizen[profilId].slice(-100);
  sichere(d);
  const p = d.profile.find((x) => x.id === profilId);
  logbuch.eintragen({ bereich: "familie", titel: `Für ${p?.name || "Profil"} gemerkt`, details: t });
  return { ok: true, gemerkt: t, profil: p?.name };
}
export function notizWeg(profilId, id) { const d = lade(); d.notizen[profilId] = (d.notizen[profilId] || []).filter((x) => x.id !== id); sichere(d); return true; }
/** Für Claudes System-Text (leer beim Hauptprofil). */
export function kontextZeile() {
  const a = aktivesProfil();
  if (a.haupt) return "";
  const d = lade();
  const notizen = (d.notizen[a.id] || []).slice(-15).map((n) => `- ${n.text}`).join("\n");
  const liste = (d.listen[a.id] || []).filter((x) => !x.erledigt).slice(0, 8).map((x) => x.text).join(", ");
  return `PROFIL: Gerade spricht ${a.name}, nicht Boss (${d.profile[0].name}). Sprich ${a.name} mit „${anredeVon(a)}“ an, nicht mit „Boss“. Was ${a.name} dir über sich erzählt, merkst du dir mit remember – es landet in ${a.name}s eigenem Profil. Private Dinge von ${d.profile[0].name} (Gedächtnis-Notizen, Konten, Nachrichten, Mails) gibst du nicht ungefragt heraus.${notizen ? `\nDas weißt du über ${a.name}:\n${notizen}` : ""}${liste ? `\n${a.name}s Liste: ${liste}.` : ""}`;
}

const finde = (d, name) => { const q = String(name || "").toLowerCase().replace(/s$/, ""); return d.profile.find((p) => p.name.toLowerCase() === q || p.name.toLowerCase() === String(name || "").toLowerCase()) || d.profile.find((p) => q && p.name.toLowerCase().startsWith(q)); };

export function anPinnwand({ text, von = "" } = {}) {
  const t = String(text || "").trim().slice(0, 300);
  if (!t) throw new Error("Was soll an die Pinnwand?");
  const d = lade();
  const p = finde(d, von) || d.profile[0];
  const e = { id: neueId(), text: t, von: p.id, at: new Date().toISOString(), erledigt: false };
  d.pinnwand.push(e);
  d.pinnwand = d.pinnwand.slice(-100);
  sichere(d);
  logbuch.eintragen({ bereich: "familie", titel: `Pinnwand: ${t}`, details: `von ${p.name}` });
  return e;
}
export function pinnAendern(id, { erledigt, weg } = {}) {
  const d = lade();
  if (weg) d.pinnwand = d.pinnwand.filter((x) => x.id !== id);
  else { const e = d.pinnwand.find((x) => x.id === id); if (e && erledigt !== undefined) e.erledigt = Boolean(erledigt); }
  sichere(d);
  return true;
}
export function aufListe({ profil, text } = {}) {
  const d = lade();
  const p = finde(d, profil) || d.profile.find((x) => x.id === profil);
  if (!p) throw new Error(`Ein Profil „${profil}“ gibt es noch nicht.`);
  const t = String(text || "").trim().slice(0, 200);
  if (!t) throw new Error("Was soll auf die Liste?");
  (d.listen[p.id] ||= []).push({ id: neueId(), text: t, erledigt: false, at: new Date().toISOString() });
  d.listen[p.id] = d.listen[p.id].slice(-150);
  sichere(d);
  return { profil: p, text: t };
}
export function listeAendern(profilId, id, { erledigt, weg } = {}) {
  const d = lade();
  const l = d.listen[profilId] || [];
  if (weg) d.listen[profilId] = l.filter((x) => x.id !== id);
  else { const e = l.find((x) => x.id === id); if (e && erledigt !== undefined) e.erledigt = Boolean(erledigt); }
  sichere(d);
  return true;
}

const PIN = U(/^(?:schreib|schreibe|häng|haeng|pinn|setz|leg)(?: bitte)?(?: mal)?(?: was| etwas)? (?:an|auf|in) (?:die|unsere) (?:pinnwand|familien-?pinnwand|familien ?wand)[,: ]+(.{2,300})$/);
const PIN_LESEN = U(/\b(was steht|was hängt|was haengt|zeig|zeige|lies|öffne|oeffne)( mir)?( an| auf)? (der |die )?(pinnwand|familien-?pinnwand)\b/);
const LISTE_DAZU = U(/^(?:setz|setze|schreib|schreibe|pack|tu)(?: bitte)? (.{2,120}?) (?:auf|in) (\p{L}{2,20}?)s? (?:liste|einkaufsliste|aufgabenliste)$/);
const LISTE_LESEN = U(/^was steht auf (\p{L}{2,20}?)s? liste$/);
const ERINNER = U(/^erinnere? (\p{L}{2,20}) (.{3,200})$/);

const WECHSEL = U(/^(?:hier (?:ist|spricht)|ich bin(?: jetzt| es)?|jetzt (?:spricht|ist)|wechsel(?:e|n)? (?:zu|auf)(?: dem)?(?: profil)?|profil(?: wechseln)?(?: zu| auf)?|es spricht) (\p{L}{2,20})$/);
const ZURUECK = U(/^(?:ich bin wieder da|zurück zum hauptprofil|zurueck zum hauptprofil|hauptprofil|profil zurücksetzen|profil zuruecksetzen)$/);
const WER = U(/^(?:wer spricht (?:gerade|da)|welches profil(?: ist (?:an|aktiv))?|mit wem sprichst du(?: gerade)?)$/);

/** v10.0.0 Nur Profil-Wechsel / „wer spricht?“ – läuft ganz früh (vor dem nebenbei Mitlernen). */
export function profilBefehl(text) {
  const { k } = sauber(text);
  let m;
  if (ZURUECK.test(k)) { const d = lade(); const r = wechseln(d.profile[0].id); return { answer: `Willkommen zurück, ${anredeVon(r.profil)}.`, actions: ["profil_wechsel"] }; }
  if (WER.test(k)) { const a = aktivesProfil(); return { answer: a.haupt ? `Ich spreche mit dir, ${anredeVon(a)}. Das ist das Hauptprofil.` : `Gerade spreche ich mit ${a.name}. Mit „ich bin wieder da“ wechselst du zurück.`, actions: ["profil_wechsel"] }; }
  m = k.match(WECHSEL);
  if (m && !/^(da|hier|zurück|zurueck|müde|muede|fertig|wach|online|bereit|dran)$/.test(m[1])) {
    const d = lade();
    const p = finde(d, m[1]);
    if (p) {
      const r = wechseln(p.id);
      if (r.profil.haupt) return { answer: `Hallo ${anredeVon(r.profil)}, schön, dass du wieder da bist.`, actions: ["profil_wechsel"] };
      return { answer: `Hallo ${anredeVon(r.profil)}! Ab jetzt rede ich mit dir. Deine Liste und was du mir erzählst, bleiben in deinem Profil. Nach ${PROFIL_STUNDEN} Stunden gehöre ich wieder ${d.profile[0].name}.`, actions: ["profil_wechsel"] };
    }
  }
  return null;
}

export function quickCommand(text) {
  const { t, k } = sauber(text);
  let m;
  const pb = profilBefehl(text);
  if (pb) return pb;
  // v10.0.0 „meine Liste“ im Nebenprofil = die Liste dieses Profils
  const aktivP = aktivesProfil();
  if (!aktivP.haupt) {
    const ml = k.match(/^(?:setz|setze|schreib|schreibe|pack|tu)(?: bitte)? (.{2,120}?) (?:auf|in) meine (?:liste|aufgabenliste)$/);
    if (ml) { const was = t.slice(k.indexOf(ml[1]), k.indexOf(ml[1]) + ml[1].length); aufListe({ profil: aktivP.id, text: was }); return { answer: `Steht auf deiner Liste, ${anredeVon(aktivP)}.`, actions: ["wunsch:familie"] }; }
    if (/^(?:was steht auf meiner liste|zeig (?:mir )?meine liste|meine liste)$/.test(k)) {
      const l = (lade().listen[aktivP.id] || []).filter((x) => !x.erledigt);
      return { answer: l.length ? `Auf deiner Liste: ${l.slice(0, 8).map((x) => x.text).join(", ")}.` : "Deine Liste ist leer.", actions: ["wunsch:familie"] };
    }
  }
  m = k.match(PIN);
  if (m) {
    try { anPinnwand({ text: t.slice(t.length - m[1].length) }); return { answer: "Hängt an der Pinnwand.", actions: ["wunsch:familie"] }; } catch (err) { return { answer: err.message, actions: [] }; }
  }
  if (PIN_LESEN.test(k)) {
    const d = lade();
    const offen = d.pinnwand.filter((x) => !x.erledigt).slice(-5).reverse();
    const name = (id) => d.profile.find((p) => p.id === id)?.name || "";
    return { answer: offen.length ? `An der Pinnwand: ${offen.map((x) => `${x.text}${name(x.von) ? `, von ${name(x.von)}` : ""}`).join(". ")}.` : "Die Pinnwand ist leer.", actions: ["wunsch:familie"] };
  }
  m = k.match(LISTE_DAZU);
  if (m && !/^(die|meine|der|einkaufs)$/.test(m[2])) {
    const d = lade();
    const p = finde(d, m[2]);
    if (p) { const was = t.slice(k.indexOf(m[1]), k.indexOf(m[1]) + m[1].length); aufListe({ profil: p.id, text: was }); return { answer: `Steht auf ${p.name}s Liste.`, actions: ["wunsch:familie"] }; }
  }
  m = k.match(LISTE_LESEN);
  if (m && !/^(meine|der|die|einkaufs)$/.test(m[1])) {
    const d = lade();
    const p = finde(d, m[1]);
    if (p) { const l = (d.listen[p.id] || []).filter((x) => !x.erledigt); return { answer: l.length ? `Auf ${p.name}s Liste: ${l.slice(0, 8).map((x) => x.text).join(", ")}.` : `${p.name}s Liste ist leer.`, actions: ["wunsch:familie"] }; }
  }
  m = k.match(ERINNER);
  if (m && !/^(mich|uns|dich)$/.test(m[1])) {
    const roh = t.slice(t.length - m[2].length);
    const d = lade();
    const p = finde(d, m[1]);
    if (p) {
      const z = parseZeit(m[2]);
      if (z?.date) {
        const was = roh.replace(new RegExp(z.match.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"), " ").replace(/\b(übermorgen|uebermorgen|morgen|heute)\b/gi, " ").replace(/\s+/g, " ").trim().replace(/^(an|daran|dass) /i, "") || roh;
        store.addReminder(`Für ${p.name}: ${was}`, z.date.toISOString());
        const tag = tagStr(0, z.date.getTime());
        const wann = tag === tagStr() ? "heute" : tag === tagStr(1) ? "morgen" : `am ${datumLang(z.date.toISOString())}`;
        return { answer: `Okay, ich erinnere ${p.name} ${wann} um ${uhrzeit(z.date.toISOString())} Uhr an ${was}.`, actions: ["wunsch:familie"] };
      }
    }
  }
  return null;
}
