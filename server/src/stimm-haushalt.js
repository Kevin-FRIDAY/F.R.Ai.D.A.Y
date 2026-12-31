// Stimm-Erkennung (v17.0.0): Friday erkennt an der Stimme, wer gerade spricht.
// Kevin: „Meine Stimme kennt sie, dass ich ihr Besitzer bin. Die Stimme meiner Frau erkennt sie auch. Und wenn
// meine Schwester was sagt: ‚Oh Boss, die Stimme kenne ich nicht. Hallo, wer sind Sie?‘ – ‚Ich bin die Schwester.‘
// Dann speichert sich Friday die Stimme ab.“
//
// So funktioniert es:
//   · Das Dashboard schickt nach jedem gesprochenen Befehl die letzten Sekunden Ton (16 kHz, nur der Satz) an den Mac.
//   · Ein kleines Stimm-Modell (CAM++ von 3D-Speaker, Apache-2.0, läuft mit sherpa-onnx lokal auf dem Mac) macht daraus
//     192 Zahlen, einen „Stimm-Abdruck“. Der Ton selbst wird sofort verworfen, nie gespeichert.
//   · Der Abdruck wird mit den gespeicherten Personen verglichen: Besitzer (Boss), Familie, Gäste.
//
// Regeln (fest im Code):
//   · Gespeichert wird eine Stimme nur, wenn die Person selbst „ja“ sagt (oder Boss sie im Fenster einrichtet und sie
//     dabei selbst spricht). Fremde, die nicht wollen, werden nicht gespeichert und eine halbe Stunde nicht mehr gefragt.
//   · Nur Zahlen-Abdrücke, verschlüsselt (AES-256-GCM), Datei nur für den Mac-Benutzer lesbar, bleibt auf dem Mac.
//   · Unbekannte und Gäste bekommen nur, was im Gäste-Modus erlaubt ist (nichts Privates von Boss).
//   · Nachschärfen geht nur mit der eigenen Stimme; die Stimme des Besitzers per Sprache nur, solange noch keine gespeichert ist.
//   · Jede Person lässt sich jederzeit löschen.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { DATA_DIR, config } from "./config.js";
import * as store from "./store.js";
import { eintragen } from "./logbuch.js";

export const RATE = 16000;
export const MIN_SEK = 1.0;          // kürzer = kein verlässlicher Abdruck
export const MAX_SEK = 12;
export const MAX_PERSONEN = 12;
export const MAX_PROBEN = 12;
export const STANDARD_SCHWELLE = 0.5; // ab hier „das ist X“ (Kosinus-Ähnlichkeit)
const UNSICHER_ABSTAND = 0.12;       // knapp darunter: unsicher → weder begrüßen noch nachfragen
const PROBE_GUELTIG_MS = 2 * 60 * 1000;
const DIALOG_MS = 3 * 60 * 1000;
const ABGELEHNT_MS = 30 * 60 * 1000;
// v17.3.1: Friday fragte ständig „wer sind Sie?“ – bei Fernseher, Geräuschen oder wenn die Probe schlecht war.
// Jetzt fragt sie nur noch bei einer klar fremden Stimme, bei einem richtigen Satz, und danach eine ganze Weile nicht mehr.
const FRAGE_ABSTAND = 0.2;            // nur nachfragen, wenn der Abdruck klar unter der Schwelle liegt (Standard < 0,30)
const FRAGE_PAUSE_MS = 30 * 60 * 1000; // nach einer Frage ohne Ergebnis: 30 Min. niemanden mehr fragen
const FRAGE_MIN_WOERTER = 3;          // „hm“, „ja“, Satzfetzen vom Fernseher → nie nachfragen
const GRUSS_PAUSE_MS = 3 * 3600 * 1000;

export const MODELL = {
  name: "CAM++ (3D-Speaker, Deutsch/Englisch/Chinesisch)",
  datei: "3dspeaker_speech_campplus_sv_zh_en_16k-common_advanced.onnx",
  url: "https://github.com/k2-fsa/sherpa-onnx/releases/download/speaker-recongition-models/3dspeaker_speech_campplus_sv_zh_en_16k-common_advanced.onnx",
  sha256: "53cab20ba8f2eb2f6e2d89ecc18e88ef3222169b61b4419cbc13666744a4574b",
  groesse: 28281165,
};
const modellOrdner = () => process.env.FRIDAY_STIMM_MODELL_DIR || path.join(os.homedir(), "Friday-Modelle", "stimme");
const modellPfad = () => path.join(modellOrdner(), MODELL.datei);
const datei = () => path.join(process.env.FRIDAY_DATA_DIR ? path.resolve(process.env.FRIDAY_DATA_DIR) : DATA_DIR, "stimm-haushalt.bin");

const fehler = (text, status = 400) => Object.assign(new Error(text), { status });
const jetztIso = () => new Date().toISOString();

// ---------------- Einstellungen (nicht geheim) ----------------
const EINST = "stimm-erkennung";
export function einstellungen() {
  const d = { an: true, fremdeFragen: true, schwelle: STANDARD_SCHWELLE, ...store.load(EINST, {}) };
  d.schwelle = Math.min(0.75, Math.max(0.3, Number(d.schwelle) || STANDARD_SCHWELLE));
  return d;
}
export function einstellen(neu = {}) {
  const d = einstellungen();
  if (neu.an !== undefined) d.an = Boolean(neu.an);
  if (neu.fremdeFragen !== undefined) d.fremdeFragen = Boolean(neu.fremdeFragen);
  if (neu.schwelle !== undefined) d.schwelle = Math.min(0.75, Math.max(0.3, Number(neu.schwelle) || STANDARD_SCHWELLE));
  store.save(EINST, d);
  return status();
}

// ---------------- Verschlüsselte Abdrücke ----------------
function schluessel() {
  const geheim = String(process.env.FRIDAY_STIMM_SCHLUESSEL || config?.sessionSecret || process.env.SESSION_SECRET || "");
  if (geheim.length < 32) throw fehler("SESSION_SECRET fehlt – ohne ihn speichert Friday keine Stimmen.", 503);
  return crypto.createHash("sha256").update("friday-stimm-haushalt:" + geheim).digest();
}
function verschluesseln(obj) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", schluessel(), iv);
  const daten = Buffer.concat([c.update(JSON.stringify(obj), "utf8"), c.final()]);
  return Buffer.concat([Buffer.from("FSH1"), iv, c.getAuthTag(), daten]);
}
function entschluesseln(buf) {
  if (buf.subarray(0, 4).toString() !== "FSH1") throw new Error("Unbekanntes Format");
  const d = crypto.createDecipheriv("aes-256-gcm", schluessel(), buf.subarray(4, 16));
  d.setAuthTag(buf.subarray(16, 32));
  return JSON.parse(Buffer.concat([d.update(buf.subarray(32)), d.final()]).toString("utf8"));
}
let zustand = null;
function lesen() {
  if (zustand) return zustand;
  try { zustand = entschluesseln(fs.readFileSync(datei())); } catch { zustand = { personen: [] }; }
  if (!Array.isArray(zustand.personen)) zustand.personen = [];
  return zustand;
}
function speichern() {
  const f = datei();
  fs.mkdirSync(path.dirname(f), { recursive: true, mode: 0o700 });
  if (!zustand.personen.length) { try { fs.unlinkSync(f); } catch { /* schon weg */ } return; }
  const tmp = f + ".tmp";
  fs.writeFileSync(tmp, verschluesseln(zustand), { mode: 0o600 });
  fs.renameSync(tmp, f);
}

// ---------------- Rechnen ----------------
function norm(v) { let s = 0; for (const x of v) s += x * x; s = Math.sqrt(s) || 1; return Array.from(v, (x) => Math.round((x / s) * 1e4) / 1e4); }
function cos(a, b) { let d = 0, x = 0, y = 0; for (let i = 0; i < a.length; i++) { d += a[i] * b[i]; x += a[i] * a[i]; y += b[i] * b[i]; } return d / (Math.sqrt(x * y) || 1); }
function mittel(proben) { const m = new Array(proben[0].length).fill(0); for (const v of proben) for (let i = 0; i < m.length; i++) m[i] += v[i]; return norm(m); }
const gueltig = (v) => Array.isArray(v) && v.length >= 64 && v.length <= 1024 && v.every((x) => typeof x === "number" && Number.isFinite(x));

/** Wie gut passt ein Abdruck zu einer Person? Mittelwert und bester Einzel-Abdruck zählen. */
function punkte(p, emb) {
  if (!p.proben?.length || p.proben[0].length !== emb.length) return -1;
  const m = cos(mittel(p.proben), emb);
  const einzeln = Math.max(...p.proben.map((x) => cos(x, emb)));
  return Math.max(m, einzeln * 0.97);
}

/** Vergleicht einen Abdruck mit allen Personen. Speichert NICHTS. */
export function vergleichen(emb, schwelle = einstellungen().schwelle) {
  const liste = lesen().personen.map((p) => ({ p, s: punkte(p, emb) })).sort((a, b) => b.s - a.s);
  const best = liste[0];
  if (!best) return { art: "unbekannt", score: 0 };
  const score = Math.round(best.s * 100) / 100;
  if (best.s >= schwelle && (!liste[1] || best.s - liste[1].s > 0.04 || liste[1].s < schwelle)) return { art: "bekannt", person: kurz(best.p), score };
  if (best.s >= schwelle - UNSICHER_ABSTAND) return { art: "unsicher", person: kurz(best.p), score };
  return { art: "unbekannt", score };
}
const kurz = (p) => ({ id: p.id, name: p.name, rolle: p.rolle, beziehung: p.beziehung || "" });

// ---------------- Motor (sherpa-onnx) ----------------
let motor = null, motorFehler = "", laedt = null, ladeStand = null;
const require_ = createRequire(import.meta.url);
function sherpa() {
  try { return require_("sherpa-onnx-node"); } catch (e) { motorFehler = "Baustein sherpa-onnx fehlt (wird mit dem nächsten Update installiert)."; return null; }
}
function holeMotor() {
  if (motor) return motor;
  if (process.env.FRIDAY_STIMM_TESTMOTOR) return null; // Tests setzen _setzeMotor
  if (!fs.existsSync(modellPfad())) { motorFehler = "Stimm-Modell noch nicht geladen."; return null; }
  const s = sherpa();
  if (!s) return null;
  try {
    const ex = new s.SpeakerEmbeddingExtractor({ model: modellPfad(), numThreads: 2, debug: false, provider: "cpu" });
    motor = {
      dim: ex.dim,
      abdruck(samples) {
        const st = ex.createStream();
        st.acceptWaveform({ sampleRate: RATE, samples });
        st.inputFinished();
        return norm(ex.compute(st));
      },
    };
    motorFehler = "";
    return motor;
  } catch (e) { motorFehler = `Stimm-Modell startet nicht: ${e.message}`; return null; }
}
export function _setzeMotor(m) { motor = m; }

/** Lädt das Stimm-Modell (einmalig ~28 MB von GitHub) nach ~/Friday-Modelle/stimme. */
export function modellLaden() {
  if (fs.existsSync(modellPfad())) return Promise.resolve(true);
  laedt ??= (async () => {
    fs.mkdirSync(modellOrdner(), { recursive: true });
    const tmp = modellPfad() + ".part";
    ladeStand = { prozent: 0 };
    const r = await fetch(MODELL.url, { redirect: "follow", signal: AbortSignal.timeout(10 * 60 * 1000) });
    if (!r.ok || !r.body) throw new Error(`Download fehlgeschlagen (${r.status})`);
    const hash = crypto.createHash("sha256");
    const out = fs.createWriteStream(tmp);
    let n = 0;
    for await (const teil of r.body) {
      hash.update(teil); n += teil.length;
      if (!out.write(teil)) await new Promise((ok) => out.once("drain", ok));
      ladeStand = { prozent: Math.min(99, Math.round((n / MODELL.groesse) * 100)) };
    }
    await new Promise((ok, nein) => out.end((e) => (e ? nein(e) : ok())));
    if (hash.digest("hex") !== MODELL.sha256) { fs.rmSync(tmp, { force: true }); throw new Error("Download beschädigt (Prüfsumme stimmt nicht)."); }
    fs.renameSync(tmp, modellPfad());
    ladeStand = null;
    eintragen({ bereich: "system", titel: "Stimm-Modell geladen", text: "Stimm-Erkennung ist bereit." });
    return true;
  })().catch((e) => { ladeStand = { fehler: e.message }; throw e; }).finally(() => { laedt = null; });
  return laedt;
}

export function bereit() { return Boolean(holeMotor()); }

export function status() {
  const e = einstellungen();
  const d = lesen();
  const m = holeMotor();
  return {
    bereit: Boolean(m), grund: m ? "" : motorFehler, modell: MODELL.name, modellDa: fs.existsSync(modellPfad()) || Boolean(motor),
    laedt: Boolean(laedt), laden: ladeStand, ...e,
    aktiv: Boolean(m) && e.an,
    personen: d.personen.map((p) => ({ id: p.id, name: p.name, rolle: p.rolle, beziehung: p.beziehung || "", proben: p.proben.length, seit: p.seit, zustimmung: p.zustimmung?.am || null })),
    besitzer: d.personen.some((p) => p.rolle === "besitzer"),
    max: MAX_PERSONEN,
    regeln: "Gespeichert wird eine Stimme nur mit Zustimmung der Person. Nur Zahlen-Abdrücke, verschlüsselt auf dem Mac – kein Ton. Unbekannte bekommen nichts Privates.",
  };
}

// ---------------- Ton → Abdruck ----------------
/** Float32-PCM (16 kHz, mono) als Buffer → Abdruck. */
export function abdruckAusTon(buf) {
  const m = holeMotor();
  if (!m) throw fehler(motorFehler || "Stimm-Erkennung ist nicht bereit.", 503);
  if (!Buffer.isBuffer(buf) || buf.length % 4) throw fehler("Ungültige Aufnahme.");
  const f = new Float32Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length));
  const n = Math.min(f.length, MAX_SEK * RATE);
  if (n < MIN_SEK * RATE) return null;
  let q = 0; for (let i = 0; i < n; i++) q += f[i] * f[i];
  if (Math.sqrt(q / n) < 0.002) return null; // nur Stille
  return m.abdruck(f.subarray(0, n));
}

// Stimmproben der letzten Befehle (nur im Speicher, 2 Minuten).
const proben = new Map();
function aufraeumen() { const t = Date.now(); for (const [k, v] of proben) if (t - v.zeit > PROBE_GUELTIG_MS) proben.delete(k); }
/** Neue Probe aus einem gesprochenen Befehl. Gibt die Kennung für /api/chat zurück. */
export function probeAnlegen(buf) {
  aufraeumen();
  const emb = abdruckAusTon(buf);
  const id = crypto.randomBytes(8).toString("hex");
  const ergebnis = emb ? vergleichen(emb) : { art: "zu_kurz" };
  proben.set(id, { emb, ergebnis, zeit: Date.now() });
  if (proben.size > 50) proben.delete(proben.keys().next().value);
  return { probe: id, art: ergebnis.art, name: ergebnis.person?.name || null, rolle: ergebnis.person?.rolle || null, score: ergebnis.score ?? null };
}
/** Für Tests: Probe direkt aus einem Abdruck. */
export function _probeAusAbdruck(emb) {
  const id = crypto.randomBytes(8).toString("hex");
  proben.set(id, { emb: emb ? norm(emb) : null, ergebnis: emb ? vergleichen(norm(emb)) : { art: "zu_kurz" }, zeit: Date.now() });
  return id;
}
const probeHolen = (id) => (typeof id === "string" && proben.get(id)) || null;

// ---------------- Personen ----------------
const nameOk = (n) => String(n || "").trim().replace(/\s+/g, " ").replace(/[^\p{L}\p{M}' .-]/gu, "").slice(0, 30);
const ROLLEN = ["besitzer", "familie", "gast"];

export function personSpeichern({ name, rolle = "gast", beziehung = "", abdruecke = [], zustimmung, wie = "" } = {}) {
  if (zustimmung !== true) throw fehler("Ohne Zustimmung der Person speichert Friday keine Stimme.");
  const n = nameOk(name);
  if (!n) throw fehler("Bitte einen Namen angeben.");
  if (!ROLLEN.includes(rolle)) throw fehler("Unbekannte Rolle.");
  const liste = abdruecke.filter(gueltig).map(norm);
  if (!liste.length) throw fehler("Keine brauchbare Stimmprobe.");
  const d = lesen();
  const m = mittel(liste);
  let p = d.personen.find((x) => x.name.toLowerCase() === n.toLowerCase());
  if (p) {
    // Nachschärfen nur mit der eigenen Stimme.
    if (punkte(p, m) < einstellungen().schwelle - UNSICHER_ABSTAND) throw fehler(`Diese Stimme passt nicht zu „${p.name}“. Nur ${p.name} selbst kann nachschärfen.`, 409);
  } else {
    if (d.personen.length >= MAX_PERSONEN) throw fehler(`Es sind schon ${MAX_PERSONEN} Stimmen gespeichert. Erst eine löschen.`, 409);
    const schon = vergleichen(m);
    if (schon.art === "bekannt") throw fehler(`Diese Stimme ist schon als „${schon.person.name}“ gespeichert.`, 409);
    if (rolle === "besitzer" && d.personen.some((x) => x.rolle === "besitzer")) throw fehler("Es gibt schon einen Besitzer. Den erst löschen.", 409);
    p = { id: "s-" + crypto.randomBytes(6).toString("hex"), name: n, rolle, beziehung: String(beziehung || "").slice(0, 30), seit: jetztIso(), proben: [] };
    d.personen.push(p);
  }
  p.zustimmung = { am: jetztIso(), wie: String(wie || "Person hat selbst zugestimmt").slice(0, 120) };
  p.proben = [...p.proben, ...liste].slice(-MAX_PROBEN);
  speichern();
  eintragen({ bereich: "sicherheit", titel: `Stimme gespeichert: ${p.name}`, text: `${rolleText(p)} · ${p.proben.length} Proben` });
  return kurz(p);
}

export function personAendern(id, { name, rolle, beziehung } = {}) {
  const d = lesen();
  const p = d.personen.find((x) => x.id === id);
  if (!p) throw fehler("Person nicht gefunden.", 404);
  if (name !== undefined) { const n = nameOk(name); if (n) p.name = n; }
  if (rolle !== undefined) {
    if (!ROLLEN.includes(rolle)) throw fehler("Unbekannte Rolle.");
    if (rolle === "besitzer" && d.personen.some((x) => x.rolle === "besitzer" && x.id !== id)) throw fehler("Es gibt schon einen Besitzer.", 409);
    p.rolle = rolle;
  }
  if (beziehung !== undefined) p.beziehung = String(beziehung || "").slice(0, 30);
  speichern();
  return status();
}

export function loeschen(id) {
  const d = lesen();
  const vorher = d.personen.length;
  const weg = d.personen.filter((p) => id === "alle" || p.id === id).map((p) => p.name);
  d.personen = id === "alle" ? [] : d.personen.filter((p) => p.id !== id);
  if (d.personen.length === vorher) throw fehler("Person nicht gefunden.", 404);
  speichern();
  eintragen({ bereich: "sicherheit", titel: `Stimme gelöscht: ${weg.join(", ")}` });
  return status();
}

/** Sehr sichere Treffer schärfen die Person nach (Stimmen ändern sich, Mikrofone auch). */
function nachlernen(personId, emb, score) {
  if (!emb || score < einstellungen().schwelle + 0.15) return;
  const p = lesen().personen.find((x) => x.id === personId);
  if (!p) return;
  if (Math.max(...p.proben.map((x) => cos(x, emb))) > 0.92) return; // nichts Neues
  p.proben = p.proben.length >= MAX_PROBEN ? [...p.proben.slice(0, 3), ...p.proben.slice(4), emb] : [...p.proben, emb];
  try { speichern(); } catch { /* egal */ }
}

// ---------------- Sprache: Vorstellung, Ja/Nein ----------------
const FAMILIE = /^(frau|ehefrau|mann|ehemann|schwester|bruder|mutter|mama|mutti|vater|papa|sohn|tochter|oma|opa|omi|tante|onkel|cousine|cousin|nichte|neffe|schwiegermutter|schwiegervater|schwiegertochter|schwiegersohn|schwägerin|schwagerin|schwager|enkel|enkelin|kind)$/;
const BEZIEHUNG = /\b(frau|ehefrau|mann|ehemann|schwester|bruder|mutter|mama|mutti|vater|papa|sohn|tochter|oma|opa|omi|tante|onkel|cousine|cousin|nichte|neffe|schwiegermutter|schwiegervater|schwiegertochter|schwiegersohn|schwägerin|schwagerin|schwager|enkel|enkelin|kind|freundin|freund|nachbarin|nachbar|kollegin|kollege|chefin|chef|babysitterin|babysitter|besuch|gast)\b/;
const KEIN_NAME = new Set(["ich", "bin", "die", "der", "das", "den", "dem", "von", "vom", "seine", "seiner", "sein", "deine", "deiner", "dein", "meine", "mein", "meiner", "kevins", "boss", "ja", "nein", "hallo", "hi", "na", "und", "also", "äh", "ähm", "hier", "ist", "heiße", "heisse", "name", "mein", "es", "s", "nur", "eine", "ein", "einer", "friday", "freitag", "doch", "aus", "mal", "bitte", "danke", "gut", "so", "genau"]);
// Typische Befehlswörter – „Mach Musik“ ist kein Name.
const BEFEHLSWORT = /^(mach|mache|zeig|zeige|spiel|spiele|öffne|oeffne|schalte|schalt|sag|sage|ruf|rufe|stell|stelle|wie|was|wo|wer|wann|warum|wieso|welche|welcher|welches|kannst|kann|gib|bitte|danke|stopp|stop|halt|weiter|licht|musik|wetter|nachrichten|timer|erinner|erinnere|such|suche|bau|baue|lies|lese|hilf|hilfe)$/;
const gross = (w) => w.charAt(0).toLocaleUpperCase("de-DE") + w.slice(1);

/** „Ich bin die Schwester“, „Ich heiße Lisa“, „Lisa, Kevins Schwester“, „Das ist meine Frau Carla“ → { name, beziehung } */
export function vorstellungLesen(text) {
  const t = String(text || "").replace(/^(hey |hallo |hi |ok |okay )?(friday|freitag)[ ,.!:]*/i, "").replace(/[!?.]+$/g, "").trim();
  const k = t.toLowerCase().replace(/[,;]/g, " ").replace(/\s+/g, " ").trim();
  if (!k) return null;
  const bz = k.match(BEZIEHUNG)?.[1] || "";
  const beziehung = bz ? gross(bz.replace("schwagerin", "schwägerin")) : "";
  let name = "";
  const m = k.match(/(?:ich hei(?:ß|ss)e|mein name ist|ich bin(?: es)?|ich bin's|ich bins|hier ist|hier spricht|das ist|hier sind|nenn mich|man nennt mich)\s+(.+)$/);
  const rest = (m ? m[1] : k).split(" ");
  // Bei „ich bin die Schwester Lisa“ steht der Name nach der Beziehung, bei „Lisa, Kevins Schwester“ davor.
  // „Kevins“ vor „Schwester“ ist ein Besitz-s, kein Name.
  const besitzerKlein = besitzerName().toLowerCase();
  const woerter = rest.filter((w, i) => /^[\p{L}][\p{L}'-]{1,20}$/u.test(w) && !KEIN_NAME.has(w) && !BEZIEHUNG.test(w) && !BEFEHLSWORT.test(w)
    && w !== `${besitzerKlein}s` && !(/s$/.test(w) && BEZIEHUNG.test(rest[i + 1] || "")));
  const orig = t.replace(/[,;]/g, " ").split(/\s+/);
  const original = (w) => orig.find((o) => o.toLowerCase() === w) || w;
  // Ohne „ich bin …“ zählt nur ein kurzer Satz aus groß geschriebenen Wörtern („Lisa“, „Lisa, Kevins Schwester“).
  const ohneMarker = rest.length <= 3 && !BEFEHLSWORT.test(rest[0] || "") && woerter.every((w) => /^\p{Lu}/u.test(original(w)));
  if (woerter.length && woerter.length <= 2 && (m || ohneMarker)) name = woerter.map((w) => gross(original(w))).join(" ");
  if (!name && !beziehung) return null;
  return { name, beziehung };
}
const JA = /^(ja|jo|jap|jep|jawohl|klar|na klar|gerne?|okay|ok|einverstanden|darfst du|mach das|mach ruhig|ja gerne?|ja klar|ja bitte|ja darfst du|ja mach|ja okay|ja ok|sicher|natürlich|naturlich|ja natürlich|ja kein problem|kein problem)\b/;
const NEIN = /^(nein|ne|nee|nö|no|lieber nicht|bitte nicht|auf keinen fall|nein danke|möchte ich nicht|will ich nicht|geht dich nichts an|egal|niemand)\b/;
const sauber = (text) => String(text || "").replace(/^(hey |hallo |ok |okay )?(friday|freitag)[ ,.!:]*/i, "").replace(/[!?.]+$/g, "").trim().toLowerCase();

function rolleText(p) {
  if (p.rolle === "besitzer") return "Besitzer";
  const r = p.rolle === "familie" ? "Familie" : "Gast";
  // „Kevins Schwester“ trägt die Beziehung schon im Namen
  return p.beziehung && !String(p.name || "").toLowerCase().includes(p.beziehung.toLowerCase()) ? `${r}, ${p.beziehung}` : r;
}
const besitzerName = () => {
  const b = lesen().personen.find((p) => p.rolle === "besitzer");
  return b?.name || (config.userName && config.userName !== "Boss" ? config.userName : "Boss");
};
const genitiv = (n) => (/[sßxz]$/i.test(n) ? `${n}'` : `${n}s`);
const anzeigeName = (name, beziehung) => name || (beziehung ? `${genitiv(besitzerName())} ${beziehung}` : "Gast");

// ---------------- Gespräch ----------------
const dialoge = new Map();   // kanal → { schritt, abdruecke, ref, name, beziehung, rolle, befehl, zeit, versuche }
const abgelehnt = [];        // { emb, bis } – nur im Speicher
const aktuell = new Map();   // kanal → { person, zeit }
const zuletztGesehen = new Map(); // personId → Zeitpunkt
let hooks = { profilWechsel: null, profilAnlegen: null };
/** brain.js hängt hier Familien-Profile an (damit dieses Modul nicht von familie.js abhängt). */
export function verbinden(h = {}) { hooks = { ...hooks, ...h }; }

const istAbgelehnt = (emb) => { const t = Date.now(); for (let i = abgelehnt.length - 1; i >= 0; i--) if (abgelehnt[i].bis < t) abgelehnt.splice(i, 1); return emb && abgelehnt.some((a) => cos(a.emb, emb) >= 0.5); };
const merkeAbgelehnt = (emb) => { if (emb) abgelehnt.push({ emb, bis: Date.now() + ABGELEHNT_MS }); };
let fragePauseBis = 0;              // bis dahin fragt Friday keine fremde Stimme mehr (gilt für alle Stimmen)
const fragePause = (ms = FRAGE_PAUSE_MS) => { fragePauseBis = Math.max(fragePauseBis, Date.now() + ms); };
const gleicheStimme = (a, b) => a && b && cos(a, b) >= Math.max(0.4, einstellungen().schwelle - 0.08);
const antwort = (answer, actions = []) => ({ answer, actions: ["stimme", ...actions] });

/** Für Claudes Kontext: wer spricht gerade (an der Stimme erkannt). */
export function kontextZeile(kanal = "web") {
  const a = aktuell.get(kanal);
  if (!a || Date.now() - a.zeit > 120000) return "";
  if (a.person.rolle === "besitzer") return `Stimm-Erkennung: Es spricht Boss (${a.person.name}) selbst.`;
  return `Stimm-Erkennung: Gerade spricht ${a.person.name} (${rolleText(a.person)}), nicht Boss. Sprich ${a.person.name} mit Namen und in der Du-Form an.`;
}
export function wer(kanal = "web") { const a = aktuell.get(kanal); return a && Date.now() - a.zeit < 120000 ? a.person : null; }

/**
 * Vor dem eigentlichen Gehirn. Ergebnis:
 *   null → nichts zu tun
 *   { answer, actions } → Friday antwortet direkt (Rückfrage, Bestätigung)
 *   { weiter, vor, gast } → Befehl (evtl. der zurückgehaltene) normal ausführen; vor = Satz davor; gast = mit Gäste-Schutz
 */
export function vorab({ text = "", kanal = "web", probe = null, mode = "normal" } = {}) {
  if (mode === "translate") return null;
  const t = sauber(text);
  const pr = probeHolen(probe);
  const e = einstellungen();
  const emb = pr?.emb || null;
  const erg = pr?.ergebnis || null;
  const fertig = bereit();
  let d = dialoge.get(kanal);
  if (d && Date.now() - d.zeit > DIALOG_MS) { if (d.schritt === "wer" || d.schritt === "zustimmung") fragePause(); dialoges(kanal); d = null; }

  // 1. Ausdrückliche Befehle rund um Stimmen
  const befehl = sprachBefehl(t, { kanal, emb, erg, fertig });
  if (befehl) return befehl;
  if (!fertig || !e.an) { if (d) dialoges(kanal); return null; }

  // 2. Laufendes Gespräch (Vorstellung, Zustimmung, Anlernen)
  if (d) {
    const r = dialogSchritt(d, { t, text, kanal, emb, erg });
    if (r) return r;
  }
  if (!pr) return null;

  // 3. Bekannte Stimme
  if (erg?.art === "bekannt") {
    const p = lesen().personen.find((x) => x.id === erg.person.id);
    if (!p) return null;
    aktuell.set(kanal, { person: kurz(p), zeit: Date.now() });
    nachlernen(p.id, emb, erg.score);
    try { hooks.profilWechsel?.(p); } catch { /* egal */ }
    const vorher = zuletztGesehen.get(p.id) || 0;
    zuletztGesehen.set(p.id, Date.now());
    const gruss = p.rolle !== "besitzer" && Date.now() - vorher > GRUSS_PAUSE_MS ? `Hallo ${p.name}!` : "";
    return { weiter: text, vor: gruss, gast: p.rolle === "gast", sprecher: kurz(p) };
  }
  aktuell.delete(kanal);
  // 4. Unbekannte Stimme → nachfragen (nur wenn der Besitzer seine Stimme schon gespeichert hat)
  if (erg?.art === "unbekannt" && emb) {
    const hatBesitzer = lesen().personen.some((x) => x.rolle === "besitzer");
    if (!hatBesitzer) return null;
    // Nicht klar fremd (z. B. Boss mit anderem Mikro, Hall, Fernseher im Hintergrund): einfach normal weitermachen.
    if ((erg.score ?? 0) >= e.schwelle - FRAGE_ABSTAND) return null;
    const woerter = t.split(/\s+/).filter((w) => /[a-zäöüß]{2,}/.test(w)).length;
    if (!e.fremdeFragen || istAbgelehnt(emb) || Date.now() < fragePauseBis || woerter < FRAGE_MIN_WOERTER) return { weiter: text, vor: "", gast: true };
    fragePause(); // höchstens eine Frage pro halbe Stunde, egal was danach passiert
    dialoge.set(kanal, { schritt: "wer", abdruecke: [emb], ref: emb, name: "", beziehung: "", rolle: "gast", befehl: text, zeit: Date.now(), versuche: 0 });
    eintragen({ bereich: "sicherheit", titel: "Unbekannte Stimme", text: "Friday fragt nach, wer spricht." });
    return antwort("Oh, Boss, diese Stimme kenne ich nicht. Hallo, wer sind Sie?", ["zuhoeren", "stimme_fremd"]);
  }
  return null;
}
function dialoges(kanal) { dialoge.delete(kanal); }

function dialogSchritt(d, { t, text, kanal, emb, erg }) {
  d.zeit = Date.now();
  const bekannt = erg?.art === "bekannt" ? erg.person : null;
  const vonFremd = !bekannt && (!emb || !d.ref || gleicheStimme(emb, d.ref));
  const abbrechenAlsGast = (satz) => {
    dialoges(kanal);
    merkeAbgelehnt(d.ref);
    return d.befehl ? { weiter: d.befehl, vor: satz, gast: true } : antwort(satz);
  };

  if (d.schritt === "lernen") { // Besitzer spricht Proben für die eigene Stimme
    if (!emb) return antwort("Das war zu kurz. Sag bitte einen ganzen Satz.", ["zuhoeren", "stimme_lernen"]);
    if (d.abdruecke.length && !gleicheStimme(emb, d.abdruecke[0])) return antwort("Das klang nach einer anderen Stimme. Bitte nur du, Boss: Sag noch einen Satz.", ["zuhoeren", "stimme_lernen"]);
    d.abdruecke.push(emb);
    if (d.abdruecke.length < 3) return antwort(["Gut. Noch einen Satz, zum Beispiel: Wie wird das Wetter morgen?", "Super. Und noch einer: Friday, mach das Licht an."][d.abdruecke.length - 1] || "Noch einen Satz bitte.", ["zuhoeren", "stimme_lernen"]);
    dialoges(kanal);
    try {
      personSpeichern({ name: d.name, rolle: "besitzer", abdruecke: d.abdruecke, zustimmung: true, wie: "Boss hat per Sprache „lern meine Stimme“ gesagt" });
    } catch (err) { return antwort(`Das hat nicht geklappt: ${err.message}`); }
    return antwort(`Fertig. Ab jetzt erkenne ich deine Stimme, ${d.name}. Fremde Stimmen frage ich, wer sie sind.`, ["stimme_gespeichert"]);
  }

  if (d.schritt === "warte_person") { // Boss hat gesagt „lern die Stimme meiner Frau“ – jetzt soll sie selbst sprechen
    if (bekannt?.rolle === "besitzer") {
      if (NEIN.test(t) || /^(abbrechen|stopp|lass|vergiss es)/.test(t)) { dialoges(kanal); return antwort("Okay, abgebrochen."); }
      return antwort(`Ich höre noch deine Stimme, Boss. ${d.name || d.beziehung ? `Gib ${d.name || `deiner ${d.beziehung}`}` : "Gib der Person"} bitte das Mikrofon.`, ["zuhoeren", "stimme_fremd"]);
    }
    if (bekannt) { dialoges(kanal); return antwort(`Das ist ${bekannt.name}, die Stimme kenne ich schon.`); }
    if (!emb) return antwort("Das war zu kurz. Bitte sag einen ganzen Satz, zum Beispiel: Hallo Friday, ich bin …", ["zuhoeren", "stimme_fremd"]);
    const v = vorstellungLesen(text);
    if (v?.name) d.name = v.name;
    if (v?.beziehung && !d.beziehung) d.beziehung = v.beziehung;
    d.abdruecke.push(emb); d.ref = emb;
    d.schritt = "zustimmung";
    return antwort(`Hallo ${anzeigeName(d.name, d.beziehung)}! Darf ich mir deine Stimme merken, damit ich dich erkenne? Ich speichere keinen Ton, nur einen Stimm-Abdruck auf ${genitiv(besitzerName())} Mac. Sag einfach ja oder nein.`, ["zuhoeren", "stimme_frage"]);
  }

  if (d.schritt === "wer") {
    const v = vorstellungLesen(text);
    if (bekannt) {
      // Jemand Bekanntes antwortet für die fremde Person („Das ist meine Schwester Lisa“).
      if (v && /^(das ist|das sind|die|der|meine|mein)\b/.test(t)) {
        if (v.name) d.name = v.name;
        if (v.beziehung) d.beziehung = v.beziehung;
        d.schritt = "zustimmung";
        return antwort(`Hallo ${anzeigeName(d.name, d.beziehung)}! Darf ich mir deine Stimme merken, damit ich dich nächstes Mal erkenne? Das musst du bitte selbst sagen: ja oder nein.`, ["zuhoeren", "stimme_frage"]);
      }
      dialoges(kanal); // Boss redet einfach weiter → Frage fallen lassen
      return null;
    }
    if (!vonFremd) { dialoges(kanal); return null; }
    if (NEIN.test(t)) return abbrechenAlsGast("Alles klar, dann ohne Namen. Ich merke mir nichts.");
    if (!v) {
      // Keine Vorstellung (oft Fernseher oder Leute, die miteinander reden): nicht noch mal fragen,
      // den zurückgehaltenen Satz auch nicht ausführen – einfach still aufhören.
      dialoges(kanal);
      merkeAbgelehnt(d.ref);
      return antwort("Okay.");
    }
    if (emb) d.abdruecke.push(emb);
    d.name = v.name || d.name;
    d.beziehung = v.beziehung || d.beziehung;
    // Gibt sich jemand als bekannte Person aus, klingt aber nicht so: nicht speichern, nur Gast.
    const gleich = lesen().personen.find((p) => d.name && p.name.toLowerCase() === d.name.toLowerCase());
    if (gleich) {
      dialoges(kanal);
      const satz = `Für mich klingst du heute nicht wie ${gleich.name}. Ich mache das trotzdem, aber wie bei Gästen ohne Privates. Nachschärfen geht im Fenster Stimm-Erkennung.`;
      return d.befehl ? { weiter: d.befehl, vor: satz, gast: true } : antwort(satz);
    }
    d.schritt = "zustimmung";
    return antwort(`Hallo ${anzeigeName(d.name, d.beziehung)}, schön dich kennenzulernen! Darf ich mir deine Stimme merken, damit ich dich nächstes Mal erkenne? Ich speichere keinen Ton, nur einen Stimm-Abdruck auf ${genitiv(besitzerName())} Mac. Sag einfach ja oder nein.`, ["zuhoeren", "stimme_frage"]);
  }

  if (d.schritt === "zustimmung") {
    const ja = JA.test(t), nein = NEIN.test(t);
    if (bekannt && (ja || nein)) return antwort(`Das muss ${anzeigeName(d.name, d.beziehung)} bitte selbst sagen.`, ["zuhoeren", "stimme_frage"]);
    if (bekannt) { dialoges(kanal); return null; }
    if (!vonFremd && (ja || nein)) return antwort(`Das muss ${anzeigeName(d.name, d.beziehung)} bitte selbst sagen.`, ["zuhoeren", "stimme_frage"]);
    if (nein) return abbrechenAlsGast("Kein Problem, ich merke mir deine Stimme nicht.");
    if (!ja) {
      if (++d.versuche >= 2) return abbrechenAlsGast("Dann lasse ich es. Ich merke mir nichts.");
      return antwort("Sag bitte einfach ja oder nein.", ["zuhoeren", "stimme_frage"]);
    }
    if (emb && vonFremd) d.abdruecke.push(emb);
    dialoges(kanal);
    const rolle = d.beziehung && FAMILIE.test(d.beziehung.toLowerCase()) ? "familie" : "gast";
    const name = anzeigeName(d.name, d.beziehung);
    let p;
    try {
      p = personSpeichern({ name, rolle, beziehung: d.beziehung, abdruecke: d.abdruecke, zustimmung: true, wie: "Person hat auf Fridays Frage selbst „ja“ gesagt" });
    } catch (err) {
      const satz = `Das Speichern hat nicht geklappt: ${err.message}`;
      return d.befehl ? { weiter: d.befehl, vor: satz, gast: true } : antwort(satz);
    }
    if (rolle === "familie") { try { hooks.profilAnlegen?.(p); } catch { /* egal */ } }
    fragePauseBis = 0;
    aktuell.set(kanal, { person: p, zeit: Date.now() });
    zuletztGesehen.set(p.id, Date.now());
    const satz = `Danke, ${p.name}! Ab jetzt erkenne ich deine Stimme.`;
    if (!d.befehl) return antwort(satz, ["stimme_gespeichert"]);
    try { hooks.profilWechsel?.(lesen().personen.find((x) => x.id === p.id)); } catch { /* egal */ }
    return { weiter: d.befehl, vor: `${satz} Jetzt zu deiner Frage.`, gast: rolle === "gast", sprecher: p, actions: ["stimme_gespeichert"] };
  }
  return null;
}

function sprachBefehl(t, { kanal, emb, erg, fertig }) {
  const nichtBereit = () => antwort(fertig ? "Die Stimm-Erkennung ist ausgeschaltet. Einschalten kannst du sie im Fenster Stimm-Erkennung." : `Die Stimm-Erkennung ist noch nicht bereit${motorFehler ? `: ${motorFehler}` : "."} Öffne das Fenster Stimm-Erkennung, dort richte ich sie ein.`, ["stimmen"]);
  const keineProbe = () => antwort("Von hier bekomme ich gerade keine Stimmprobe. Sprich am Mac oder iPhone mit mir, oder nimm das Fenster Stimm-Erkennung.", ["stimmen"]);
  const e = einstellungen();
  const besitzer = lesen().personen.find((p) => p.rolle === "besitzer");
  const istBesitzer = erg?.art === "bekannt" && erg.person.rolle === "besitzer";

  if (/^(öffne|oeffne|zeig)( mir)? (die )?stimm(-| )?erkennung$|^stimm(-| )?erkennung( öffnen)?$|^(öffne |zeig mir )?(die )?gespeicherten stimmen$/.test(t)) return antwort("Hier ist die Stimm-Erkennung.", ["stimmen"]);

  if (/^(lern|lerne|merk dir|speicher|speichere)( dir)? meine stimme( neu| ein)?$|^(stimme anlernen|meine stimme anlernen|erkenne meine stimme)$/.test(t)) {
    if (!fertig || !e.an) return nichtBereit();
    if (!emb) return keineProbe();
    if (besitzer) {
      if (istBesitzer) { nachlernen(besitzer.id, emb, 1); return antwort(`Deine Stimme kenne ich schon, ${besitzer.name}. Ich habe sie gerade noch etwas nachgeschärft.`); }
      return antwort(`Die Stimme des Besitzers ist schon gespeichert, und das klingt nicht nach ${besitzer.name}. Nachschärfen geht im Fenster Stimm-Erkennung.`, ["stimmen"]);
    }
    const name = config.userName && config.userName !== "Boss" ? config.userName : "Boss";
    dialoge.set(kanal, { schritt: "lernen", abdruecke: [emb], name, zeit: Date.now(), versuche: 0 });
    return antwort("Gern, Boss. Sag mir bitte noch zwei Sätze, damit ich deine Stimme sicher erkenne. Zum Beispiel: Heute ist ein schöner Tag.", ["zuhoeren", "stimme_lernen"]);
  }

  const lp = t.match(/^(?:lern|lerne|merk dir|speicher|speichere)(?: dir)?(?: auch)? (?:die stimme (?:von |meiner |meines |meinem )?(.{2,40})|(.{2,40}?)s stimme)$/);
  if (lp) {
    if (!fertig || !e.an) return nichtBereit();
    if (besitzer && !istBesitzer) return antwort(`Neue Stimmen lernt nur ${besitzer.name} an – oder die Person stellt sich selbst vor, wenn ich nach ihr frage.`);
    const wer_ = (lp[1] || lp[2] || "").trim();
    const v = vorstellungLesen(`das ist ${wer_}`) || {};
    const bz = (wer_.match(BEZIEHUNG)?.[1] || v.beziehung || "").toLowerCase();
    dialoge.set(kanal, { schritt: "warte_person", abdruecke: [], ref: null, name: v.name || "", beziehung: bz ? gross(bz) : "", rolle: "gast", befehl: "", zeit: Date.now(), versuche: 0 });
    const ziel = v.name || (bz ? `deine ${gross(bz)}` : wer_);
    return antwort(`Gern. ${gross(ziel)} soll jetzt bitte selbst etwas sagen, zum Beispiel: Hallo Friday, ich bin ${v.name || "…"}.`, ["zuhoeren", "stimme_fremd"]);
  }

  if (/^(wer spricht( gerade| hier)?|wer bin ich|erkennst du (mich|meine stimme)|wessen stimme ist das|weißt du wer ich bin|weisst du wer ich bin|kennst du meine stimme)$/.test(t)) {
    if (!fertig || !e.an) return nichtBereit();
    if (!emb) return keineProbe();
    if (erg?.art === "bekannt") return antwort(erg.person.rolle === "besitzer" ? `Das bist du, ${erg.person.name}. Mein Besitzer.` : `Das bist du, ${erg.person.name}.`);
    if (erg?.art === "unsicher") return antwort(`Ich bin mir nicht ganz sicher. Es klingt ein bisschen nach ${erg.person.name}.`);
    return antwort(lesen().personen.length ? "Diese Stimme kenne ich nicht." : "Ich kenne noch keine Stimmen. Sag: Friday, lern meine Stimme.");
  }

  if (/^(welche|wessen) stimmen kennst du$|^wen kennst du( an der stimme)?$/.test(t)) {
    const l = lesen().personen;
    if (!l.length) return antwort("Ich kenne noch keine Stimmen. Sag: Friday, lern meine Stimme.");
    return antwort(`Ich kenne ${l.length === 1 ? "eine Stimme" : `${l.length} Stimmen`}: ${l.map((p) => `${p.name} (${rolleText(p)})`).join(", ")}.`, ["stimmen"]);
  }

  const vg = t.match(/^(?:vergiss|lösch|lösche|losch|losche|entferne|entfern)(?: die stimme(?: von)? (.{2,40})| (.{2,40}?)s stimme| (meine) stimme)$/);
  if (vg) {
    const l = lesen().personen;
    const meine = Boolean(vg[3]);
    const wen = (vg[1] || vg[2] || "").replace(/^(meiner|meines|meinem|meine|mein|der|die|dem) /, "").trim();
    if (besitzer && !istBesitzer && !meine) return antwort(`Stimmen anderer löscht nur ${besitzer.name}.`);
    const p = meine ? (erg?.art === "bekannt" ? l.find((x) => x.id === erg.person.id) : null)
      : l.find((x) => x.name.toLowerCase() === wen || (x.beziehung || "").toLowerCase() === wen || x.name.toLowerCase().endsWith(" " + wen));
    if (!p) return antwort(meine ? "Deine Stimme habe ich gar nicht gespeichert." : `Eine Stimme „${wen}“ kenne ich nicht.`);
    loeschen(p.id);
    return antwort(`Erledigt. Die Stimme von ${p.name} ist gelöscht.`, ["stimmen_neu"]);
  }

  if (/^(frag|frage) (nicht mehr|nie mehr|niemanden mehr)( nach)?( fremden| unbekannten)?( stimmen)?$|^(hör|hoer|hör) auf( zu fragen)?,? wer (da ist|spricht|das ist)$|^frag nicht( mehr)?,? wer (da ist|spricht)$/.test(t)) {
    if (besitzer && !istBesitzer && erg?.art === "bekannt") return antwort(`Das darf nur ${besitzer.name}.`);
    einstellen({ fremdeFragen: false });
    dialoges(kanal);
    return antwort("Alles klar. Ich frage fremde Stimmen nicht mehr, wer sie sind. Sie dürfen trotzdem mit mir reden, nur ohne Privates.", ["stimmen_neu"]);
  }
  if (/^(frag|frage) (wieder|ruhig) (nach )?(fremden |unbekannten )?stimmen( nach)?$|^frag wieder,? wer (da ist|spricht)$/.test(t)) {
    if (besitzer && !istBesitzer) return antwort(`Das darf nur ${besitzer.name}.`);
    einstellen({ fremdeFragen: true });
    return antwort("Gut. Bei fremden Stimmen frage ich wieder nach, aber höchstens einmal pro halbe Stunde.", ["stimmen_neu"]);
  }
  if (/^stimm(-| )?erkennung (aus|ausschalten|abschalten)$|^(schalte |schalt )?(die )?stimm(-| )?erkennung aus$/.test(t)) {
    if (besitzer && !istBesitzer) return antwort(`Das darf nur ${besitzer.name}.`);
    einstellen({ an: false });
    return antwort("Stimm-Erkennung ist aus. Ich frage niemanden mehr, wer er ist.", ["stimmen_neu"]);
  }
  if (/^stimm(-| )?erkennung (an|einschalten)$|^(schalte |schalt )?(die )?stimm(-| )?erkennung (an|ein)$/.test(t)) {
    einstellen({ an: true });
    return antwort(fertig ? "Stimm-Erkennung ist an." : "Stimm-Erkennung ist an. Das Stimm-Modell richte ich im Fenster Stimm-Erkennung ein.", ["stimmen_neu"]);
  }
  return null;
}

/** Für Tests */
export function _fragePauseWeg() { fragePauseBis = 0; }
export function _reset() { fragePauseBis = 0; zustand = null; dialoge.clear(); abgelehnt.length = 0; aktuell.clear(); zuletztGesehen.clear(); proben.clear(); }

// ---------------- API ----------------
function rohKoerper(req, max = 1024 * 1024) {
  return new Promise((ok, nein) => {
    const teile = []; let n = 0;
    req.on("data", (c) => { n += c.length; if (n > max) { req.destroy(); nein(fehler("Aufnahme zu lang.", 413)); } else teile.push(c); });
    req.on("end", () => ok(Buffer.concat(teile)));
    req.on("error", nein);
  });
}

export function stimmHaushaltRouten(app) {
  const r = (fn) => async (req, res) => { try { res.json({ ok: true, ...(await fn(req)) }); } catch (e) { res.status(e.status || 500).json({ ok: false, error: e.message }); } };
  app.get("/api/stimme/haushalt", r(() => status()));
  app.post("/api/stimme/einstellungen", r((req) => einstellen(req.body || {})));
  app.post("/api/stimme/einrichten", r(async () => {
    modellLaden().catch((e) => console.error("Stimm-Modell:", e.message));
    return status();
  }));
  // Ton kommt roh (Float32, 16 kHz, mono): Content-Type application/octet-stream
  app.post("/api/stimme/probe", r(async (req) => probeAnlegen(Buffer.isBuffer(req.body) ? req.body : await rohKoerper(req))));
  // Anlernen aus dem Fenster: mehrere Aufnahmen hintereinander (?name=&rolle=&beziehung=&zustimmung=1&nr=1..n&von=n)
  const sammlung = new Map(); // sitzung → { abdruecke, zeit }
  app.post("/api/stimme/anlernen", r(async (req) => {
    const q = req.query || {};
    if (q.zustimmung !== "1") throw fehler("Ohne Zustimmung der Person speichert Friday keine Stimme.");
    const sitzung = String(q.sitzung || "").slice(0, 40);
    if (!sitzung) throw fehler("Sitzung fehlt.");
    const buf = Buffer.isBuffer(req.body) ? req.body : await rohKoerper(req);
    const emb = abdruckAusTon(buf);
    if (!emb) return { gespeichert: false, zu_kurz: true };
    for (const [k, v] of sammlung) if (Date.now() - v.zeit > 10 * 60 * 1000) sammlung.delete(k);
    const s = sammlung.get(sitzung) || { abdruecke: [], zeit: Date.now() };
    if (s.abdruecke.length && !gleicheStimme(emb, s.abdruecke[0])) return { gespeichert: false, andere: true, anzahl: s.abdruecke.length };
    s.abdruecke.push(emb); s.zeit = Date.now(); sammlung.set(sitzung, s);
    const ziel = Math.min(6, Math.max(1, Number(q.von) || 3));
    if (s.abdruecke.length < ziel) return { gespeichert: false, anzahl: s.abdruecke.length };
    sammlung.delete(sitzung);
    const p = personSpeichern({ name: q.name, rolle: String(q.rolle || "gast"), beziehung: String(q.beziehung || ""), abdruecke: s.abdruecke, zustimmung: true, wie: "Im Fenster Stimm-Erkennung eingerichtet, Person hat selbst gesprochen und zugestimmt" });
    if (p.rolle === "familie") { try { hooks.profilAnlegen?.(p); } catch { /* egal */ } }
    return { gespeichert: true, person: p, ...status() };
  }));
  app.post("/api/stimme/person/:id", r((req) => personAendern(String(req.params.id), req.body || {})));
  app.delete("/api/stimme/person/:id", r((req) => loeschen(String(req.params.id))));
}
