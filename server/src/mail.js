// F.R.Ai.D.A.Y iCloud-Mail: lesen + sortieren über IMAP (imapflow).
// Zugang per App-spezifischem Passwort (appleid.apple.com), in .env.
import { ImapFlow } from "imapflow";
import { config} from "./config.js";
import * as store from "./store.js";

const HOST = "imap.mail.me.com";
const PORT = 993;

export function mailConfigured() {
  return Boolean(config.icloudMail && config.icloudPass);
}

function newClient() {
  return new ImapFlow({
    host: HOST, port: PORT, secure: true,
    auth: { user: config.icloudMail, pass: config.icloudPass },
    logger: false,
    emitLogs: false,
  });
}

let overviewCache = null;

// Übersicht: ungelesen/gesamt + die letzten Nachrichten (Absender, Betreff, Datum).
export async function getMailOverview(force = false) {
  if (!mailConfigured()) return { ok: false, grund: "nicht_verbunden" };
  if (!force && overviewCache && Date.now() - overviewCache.at < 60 * 1000) return overviewCache.data;
  const client = newClient();
  try {
    await client.connect();
    const lock = await client.getMailboxLock("INBOX");
    try {
      const status = await client.status("INBOX", { messages: true, unseen: true });
      const total = status.messages || 0;
      const nachrichten = [];
      if (total > 0) {
        const from = Math.max(1, total - 24);
        for await (const msg of client.fetch(`${from}:*`, { envelope: true, flags: true })) {
          const f = msg.envelope?.from?.[0];
          nachrichten.push({
            von: f ? (f.name || f.address || "") : "",
            vonMail: f ? f.address || "" : "",
            betreff: msg.envelope?.subject || "(kein Betreff)",
            datum: msg.envelope?.date ? new Date(msg.envelope.date).toISOString() : "",
            gelesen: msg.flags ? msg.flags.has("\\Seen") : true,
          });
        }
        nachrichten.reverse();
      }
      const data = { ok: true, email: config.icloudMail, ungelesen: status.unseen || 0, gesamt: total, nachrichten: nachrichten.slice(0, 25) };
      overviewCache = { at: Date.now(), data };
      return data;
    } finally { lock.release(); }
  } catch (err) {
    return { ok: false, grund: "fehler", fehler: friendlyMailError(err) };
  } finally {
    try { await client.logout(); } catch { /* egal */ }
  }
}

// Sortieren: Newsletter/Werbung (Header List-Unsubscribe) aus dem Posteingang
// in den Ordner "Newsletter" verschieben. Nichts wird gelöscht.
export async function sortMail() {
  if (!mailConfigured()) return { ok: false, grund: "nicht_verbunden" };
  const client = newClient();
  try {
    await client.connect();
    try { await client.mailboxCreate("Newsletter"); } catch { /* existiert schon */ }
    const lock = await client.getMailboxLock("INBOX");
    let verschoben = 0;
    try {
      const status = await client.status("INBOX", { messages: true });
      const total = status.messages || 0;
      if (total > 0) {
        const from = Math.max(1, total - 199); // letzte ~200 Mails prüfen
        const toMove = [];
        for await (const msg of client.fetch(`${from}:*`, { uid: true, headers: ["list-unsubscribe"] })) {
          const hdr = msg.headers ? msg.headers.toString() : "";
          if (/list-unsubscribe/i.test(hdr)) toMove.push(msg.uid);
        }
        if (toMove.length) {
          await client.messageMove(toMove, "Newsletter", { uid: true });
          verschoben = toMove.length;
        }
      }
    } finally { lock.release(); }
    overviewCache = null;
    if (verschoben) store.logActivity("mail", `${verschoben} Newsletter sortiert`);
    return { ok: true, verschoben };
  } catch (err) {
    return { ok: false, grund: "fehler", fehler: friendlyMailError(err) };
  } finally {
    try { await client.logout(); } catch { /* egal */ }
  }
}

function friendlyMailError(err) {
  const m = String(err?.message || err || "");
  if (/auth/i.test(m) || /login/i.test(m) || /credentials/i.test(m)) return "Anmeldung fehlgeschlagen – App-Passwort prüfen.";
  if (/timeout|ETIMEDOUT|ECONN/i.test(m)) return "Keine Verbindung zu iCloud.";
  return "Mail-Fehler.";
}

// ---------- v12.2.0 „Friday 10x“ Stufe 3b: Mails lesen, suchen, Antwort-Entwürfe, Sprachbefehle ----------
// Friday SCHICKT nie selbst eine Mail. Antworten landen als Entwurf im Ordner „Entwürfe“; Kevin sendet sie in der Mail-App.

const ohneHtml = (h) => String(h || "")
  .replace(/<(script|style|head)[\s\S]*?<\/\1>/gi, " ")
  .replace(/<br\s*\/?>|<\/(p|div|tr|li|h\d)>/gi, "\n")
  .replace(/<[^>]+>/g, " ")
  .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
  .replace(/[ \t]+/g, " ").replace(/\n\s*\n\s*/g, "\n\n").trim();

/** Zitate und Signatur abschneiden, damit nur das Neue vorgelesen wird. */
export function kernText(text) {
  const zeilen = String(text || "").replace(/\r/g, "").split("\n");
  const raus = [];
  for (const z of zeilen) {
    if (/^\s*>/.test(z)) continue;
    if (/^(am|on) .{5,80}(schrieb|wrote).{0,40}:\s*$/i.test(z.trim())) break;
    if (/^-- ?$/.test(z) || /^-{2,}\s*(original|ursprüngliche)/i.test(z.trim())) break;
    raus.push(z);
  }
  return raus.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

/** Den lesbaren Teil (text/plain, sonst text/html) aus dem Aufbau einer Mail finden. */
export function textTeil(struktur) {
  let plain = null, html = null;
  const geh = (k) => {
    if (!k) return;
    if (k.childNodes?.length) return k.childNodes.forEach(geh);
    if (k.disposition === "attachment") return;
    if (k.type === "text/plain" && !plain) plain = k.part || "1";
    if (k.type === "text/html" && !html) html = k.part || "1";
  };
  geh(struktur);
  return plain ? { part: plain, html: false } : html ? { part: html, html: true } : null;
}

const norm = (s) => String(s || "").toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").normalize("NFKD").replace(/[\u0300-\u036f]/g, "");

/** Passende Mail in einer Liste finden: nach Absender oder Betreff, sonst die neueste. */
export function waehleMail(liste, { von = "", betreff = "", nummer = 0 } = {}) {
  if (!liste?.length) return null;
  if (nummer > 0) return liste[nummer - 1] || null;
  const v = norm(von).trim(), b = norm(betreff).trim();
  if (v) return liste.find((n) => norm(`${n.von} ${n.vonMail}`).includes(v)) || null;
  if (b) return liste.find((n) => norm(n.betreff).includes(b)) || null;
  return liste[0];
}

async function mitPostfach(ordner, fn) {
  const client = newClient();
  try {
    await client.connect();
    const lock = await client.getMailboxLock(ordner);
    try { return await fn(client); } finally { lock.release(); }
  } finally {
    try { await client.logout(); } catch { /* egal */ }
  }
}

/** Liste der letzten Mails mit UID (neueste zuerst). */
async function letzteMails(client, anzahl = 40) {
  const st = await client.status("INBOX", { messages: true });
  const total = st.messages || 0;
  if (!total) return [];
  const liste = [];
  for await (const msg of client.fetch(`${Math.max(1, total - anzahl + 1)}:*`, { uid: true, envelope: true, flags: true })) {
    const f = msg.envelope?.from?.[0];
    liste.push({
      uid: msg.uid,
      von: f ? (f.name || f.address || "") : "",
      vonMail: f?.address || "",
      betreff: msg.envelope?.subject || "(kein Betreff)",
      datum: msg.envelope?.date ? new Date(msg.envelope.date).toISOString() : "",
      gelesen: msg.flags ? msg.flags.has("\\Seen") : true,
      messageId: msg.envelope?.messageId || "",
    });
  }
  return liste.reverse();
}

/**
 * Eine Mail lesen (ohne sie als gelesen zu markieren).
 * @param {{von?:string, betreff?:string, nummer?:number}} wunsch – leer = neueste
 */
export async function mailLesen(wunsch = {}) {
  if (!mailConfigured()) return { ok: false, grund: "nicht_verbunden", fehler: "iCloud-Mail ist noch nicht verbunden." };
  try {
    return await mitPostfach("INBOX", async (client) => {
      const liste = await letzteMails(client, 60);
      const m = waehleMail(liste, wunsch);
      if (!m) return { ok: false, grund: "nicht_gefunden", fehler: wunsch.von ? `Keine Mail von „${wunsch.von}“ unter den letzten 60.` : wunsch.betreff ? `Keine Mail mit „${wunsch.betreff}“ im Betreff gefunden.` : "Der Posteingang ist leer." };
      const info = await client.fetchOne(String(m.uid), { bodyStructure: true }, { uid: true });
      const teil = textTeil(info?.bodyStructure);
      let text = "";
      if (teil) {
        const { content } = await client.download(String(m.uid), teil.part, { uid: true });
        const stuecke = [];
        for await (const s of content) stuecke.push(s);
        text = Buffer.concat(stuecke).toString("utf8");
        if (teil.html) text = ohneHtml(text);
      }
      const kern = kernText(text);
      return { ok: true, ...m, text: kern.slice(0, 6000), gekuerzt: kern.length > 6000 };
    });
  } catch (err) {
    return { ok: false, grund: "fehler", fehler: friendlyMailError(err) };
  }
}

const kopfWort = (s) => /^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${Buffer.from(s, "utf8").toString("base64")}?=`;

/** RFC-822-Text für einen Entwurf bauen. */
export function entwurfRoh({ von, an, betreff, text, antwortAuf = "", datum = new Date() }) {
  const kopf = [
    `From: ${von}`,
    `To: ${an}`,
    `Subject: ${kopfWort(betreff || "")}`,
    `Date: ${datum.toUTCString().replace("GMT", "+0000")}`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    ...(antwortAuf ? [`In-Reply-To: ${antwortAuf}`, `References: ${antwortAuf}`] : []),
  ];
  const body = Buffer.from(String(text || "").replace(/\r?\n/g, "\r\n"), "utf8").toString("base64").replace(/.{76}/g, "$&\r\n");
  return `${kopf.join("\r\n")}\r\n\r\n${body}\r\n`;
}

const MAIL_RE = /^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$/i;

/**
 * Antwort- oder neue Mail als ENTWURF ablegen (wird nicht gesendet).
 * @param {{an?:string, betreff?:string, text:string, antwortAufVon?:string}} p
 */
export async function mailEntwurf({ an = "", betreff = "", text = "", antwortAufVon = "" } = {}) {
  if (!mailConfigured()) return { ok: false, fehler: "iCloud-Mail ist noch nicht verbunden." };
  if (!String(text).trim()) return { ok: false, fehler: "Der Entwurf hat keinen Text." };
  try {
    const client = newClient();
    await client.connect();
    try {
      let ziel = String(an).trim(), bez = String(betreff).trim(), antwortAuf = "";
      if (antwortAufVon) {
        const lock = await client.getMailboxLock("INBOX");
        try {
          const m = waehleMail(await letzteMails(client, 60), { von: antwortAufVon });
          if (!m) return { ok: false, fehler: `Keine Mail von „${antwortAufVon}“ gefunden, auf die ich antworten kann.` };
          ziel ||= m.vonMail;
          bez ||= /^(re|aw):/i.test(m.betreff) ? m.betreff : `Re: ${m.betreff}`;
          antwortAuf = m.messageId;
        } finally { lock.release(); }
      }
      if (!MAIL_RE.test(ziel)) return { ok: false, fehler: "Ich brauche eine gültige Empfänger-Adresse." };
      const ordner = (await client.list()).find((f) => f.specialUse === "\\Drafts")?.path || "Drafts";
      await client.append(ordner, entwurfRoh({ von: config.icloudMail, an: ziel, betreff: bez, text, antwortAuf }), ["\\Draft", "\\Seen"]);
      store.logActivity("mail", `Entwurf an ${ziel} abgelegt`);
      return { ok: true, an: ziel, betreff: bez, ordner };
    } finally {
      try { await client.logout(); } catch { /* egal */ }
    }
  } catch (err) {
    return { ok: false, fehler: friendlyMailError(err) };
  }
}

const zahlWort = (n) => ["keine", "eine", "zwei", "drei", "vier", "fünf", "sechs", "sieben", "acht", "neun", "zehn", "elf", "zwölf"][n] ?? String(n);
const kurzVon = (n) => String(n.von || n.vonMail || "jemandem").replace(/\s*<.*>$/, "").replace(/^"|"$/g, "").slice(0, 40);

/** Sätze für „Habe ich neue Mails?“ – ohne Claude. */
export function neueMailsSatz(o) {
  if (!o?.ok) return o?.fehler ? `Ich komme gerade nicht an deine Mails: ${o.fehler}` : "Ich komme gerade nicht an deine Mails.";
  const neu = o.nachrichten.filter((n) => !n.gelesen);
  if (!o.ungelesen) return "Keine neuen Mails, Boss. Dein Posteingang ist gelesen.";
  const namen = [...new Set(neu.map(kurzVon))].slice(0, 3);
  const satz = `Du hast ${zahlWort(o.ungelesen)} ungelesene ${o.ungelesen === 1 ? "Mail" : "Mails"}`;
  if (!namen.length) return `${satz}.`;
  const liste = namen.length > 1 ? `${namen.slice(0, -1).join(", ")} und ${namen.at(-1)}` : namen[0];
  return `${satz}, unter anderem von ${liste}. Soll ich dir eine vorlesen?`;
}

/** Vorlesen: Absender, Betreff und der Anfang des Textes. */
export function vorleseSatz(m) {
  if (!m?.ok) return m?.fehler || "Die Mail konnte ich nicht lesen.";
  const anfang = m.text.replace(/\s+/g, " ").trim();
  const stueck = anfang.length > 500 ? `${anfang.slice(0, 500).replace(/\s\S*$/, "")} … Der Rest ist länger, soll ich es zusammenfassen?` : anfang;
  return `Mail von ${kurzVon(m)}, Betreff: ${m.betreff}. ${stueck || "Die Mail hat keinen lesbaren Text."}`.trim();
}

/**
 * Sprachbefehle ohne Claude.
 * „Habe ich neue Mails?“, „Lies mir die neueste Mail vor“, „Lies mir die Mail von Amazon vor“.
 */
export function mailBefehl(t) {
  const MAIL = "(?:e-?mails?|mails?|nachrichten im postfach|post im postfach)";
  if (new RegExp(`^(?:hab|habe|hast|hab ich|habe ich|gibt (?:es|'s)|gibts|sind)(?: ich| du)?(?: da)? (?:neue|ungelesene|irgendwelche|wichtige)? ?${MAIL}(?: für mich| bekommen| gekommen| da)?$`).test(t)
    || new RegExp(`^(?:wie ?viele|wieviel|wie viel) (?:neue |ungelesene )?${MAIL}(?: hab ich| habe ich)?$`).test(t)
    || new RegExp(`^(?:check|prüf|pruef|prüfe|zeig)(?: mal)?(?: mir)? (?:meine )?${MAIL}$`).test(t)
    || /^wer hat mir (?:ge)?(?:schrieben|gemailt|eine mail geschickt)$/.test(t)) return { art: "neu" };
  const m = t.match(/^(?:lies|lese|les)(?: mir)?(?: bitte| mal)? (?:die |meine )?(?:letzte|neueste|neuste|aktuellste|erste)? ?(?:e-?mail|mail)(?: von (.+?))?(?: vor)?$/);
  if (m) return { art: "lesen", von: m[1] || "" };
  // Sortieren bleibt bewusst bei Claude (Werkzeug sort_mail mit Freigabe-Glocke).
  return null;
}

export async function quick(t) {
  if (!mailConfigured()) return null;
  const b = mailBefehl(t);
  if (b?.art === "neu") return neueMailsSatz(await getMailOverview(true));
  if (b?.art === "lesen") return vorleseSatz(await mailLesen({ von: b.von }));
  return null;
}
