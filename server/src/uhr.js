// Friday auf der Apple Watch (v6.10.0)
//
// Idee: An der Uhr wird nur geredet. Der Kurzbefehl "Friday" (Text diktieren → /api/siri → Text sprechen)
// schickt den Satz mit "quelle": "uhr". Friday erledigt den Auftrag wie immer auf dem Mac, und alles,
// was man sehen muss (Globus, Fenster, Karten, lange Antworten), erscheint auf dem offenen Friday am
// iPhone oder Mac. Die Uhr bekommt nur eine kurze Ansage zurück.
//
// Ablauf:
//  1. Jedes offene Dashboard hält eine Leitung offen: GET /api/uhr/strom?geraet=mac|iphone
//  2. POST /api/siri mit quelle "uhr": Ziel aus dem Satz ("… am Mac", "… aufs Handy"), sonst alle.
//     Ist ein passendes Dashboard offen, denkt Friday im Kanal "uhr" (wie das Dashboard, mit Fenstern),
//     sonst im Kanal "siri" (reiner Text).
//  3. Das Ergebnis geht an die passenden Dashboards. Ist keins offen, aber der Mac-Agent verbunden,
//     öffnet Friday sich am Mac im Browser und holt den Auftrag nach (bis 3 Minuten).

import { isAgentOnline, sendToAgent } from "./agent-hub.js";
import { config } from "./config.js";

const GERAETE = ["mac", "iphone"];
const HALTEN_MS = 3 * 60000; // so lange darf ein frisch geöffnetes Dashboard einen Auftrag nachholen
const leitungen = new Map(); // nr -> { res, geraet, seit }
let leitungNr = 0;
let letzteId = 0;
const offen = []; // letzte Aufträge von der Uhr (neueste zuletzt)
const verlauf = []; // kurze Übersicht für die Einstellungen

// Aktionen, die nichts auf dem Bildschirm zeigen
const OHNE_ANZEIGE = new Set(["offline", "zuhoeren", "set_reminder", "schnellbefehl"]);

/** "zeig mir das Weltgeschehen am Mac" → { ziel: "mac", text: "zeig mir das Weltgeschehen" } */
export function zielAusText(text) {
  const t = String(text || "");
  const muster = [
    ["mac", /\s*(?:,\s*)?\b(?:am|auf dem|aufm|auf den|zum)\s+(?:mac|macbook|computer|rechner|laptop)\b\s*/i],
    ["iphone", /\s*(?:,\s*)?\b(?:am|auf dem|aufm|aufs|auf das|zum)\s+(?:handy|iphone|telefon|smartphone)\b\s*/i],
  ];
  for (const [ziel, re] of muster) {
    if (re.test(t)) return { ziel, text: t.replace(re, " ").replace(/\s{2,}/g, " ").trim() };
  }
  return { ziel: "alle", text: t.trim() };
}

const passt = (ziel, geraet) => ziel === "alle" || ziel === geraet;

/** Welche Geräte haben Friday gerade offen? */
export function verbundeneGeraete() {
  const s = new Set();
  for (const l of leitungen.values()) s.add(l.geraet);
  return [...s];
}

export function hatBildschirm(ziel) {
  return verbundeneGeraete().some((g) => passt(ziel, g));
}

export function zeigtWas(res) {
  const aktionen = (res?.actions || []).filter((a) => typeof a === "string" && !OHNE_ANZEIGE.has(a));
  return aktionen.length > 0;
}

const WO = { mac: "am Mac", iphone: "am Handy", alle: "am Handy oder Mac" };
const SCHAU = { mac: "Schau auf den Mac.", iphone: "Schau aufs Handy.", alle: "Schau aufs Handy oder auf den Mac." };

/**
 * Kurze Ansage für die Uhr: höchstens zwei Sätze. Der Rest steht auf dem Bildschirm.
 * @returns {string}
 */
export function uhrAnsage(answer, { zeigt = false, bildschirm = false, ziel = "alle", geraete = [] } = {}) {
  const text = String(answer || "").replace(/\s+/g, " ").trim();
  // Wo es zu sehen ist: das Ziel, sonst das Gerät, das gerade offen ist
  const wohin = ziel !== "alle" ? ziel : geraete.length === 1 ? geraete[0] : "alle";
  const wo = WO[wohin];
  if (!text) return zeigt && bildschirm ? `Erledigt, Boss. ${SCHAU[wohin]}` : "Erledigt, Boss.";
  const saetze = text.match(/[^.!?]+[.!?]+["“”»«]?|[^.!?]+$/g) || [text];
  let kurz = "";
  for (const s of saetze) {
    if ((kurz + s).length > 240 && kurz) break;
    kurz += s;
    if (kurz.split(/[.!?]/).filter((x) => x.trim()).length >= 2) break;
  }
  kurz = kurz.trim();
  if (kurz.length > 280) kurz = `${kurz.slice(0, 260).replace(/\s+\S*$/, "")} …`;
  const gekuerzt = kurz.length < text.length - 3;
  if (bildschirm && (gekuerzt || zeigt)) return `${kurz} ${gekuerzt ? `Den Rest zeige ich dir ${wo}.` : SCHAU[wohin]}`.trim();
  if (zeigt) return `${kurz} Öffne Friday am Handy, dann zeige ich es dir dort.`;
  if (gekuerzt) return `${kurz} Mehr sage ich dir, wenn du Friday öffnest.`;
  return kurz;
}

function schreibe(l, e) {
  try { l.res.write(`id: ${e.id}\ndata: ${JSON.stringify(e)}\n\n`); return true; } catch { return false; }
}

/**
 * Ergebnis eines Uhr-Auftrags an die offenen Dashboards geben.
 * @returns {{ zugestellt: string[], macGeoeffnet: boolean }}
 */
export async function weitergeben({ frage, res, ziel = "alle" }) {
  letzteId = Math.max(letzteId + 1, Date.now());
  const e = {
    id: letzteId,
    at: new Date().toISOString(),
    frage: String(frage || "").slice(0, 400),
    ziel,
    data: {
      answer: String(res?.answer || ""),
      ...(res?.sprechen ? { sprechen: String(res.sprechen) } : {}),
      ...(res?.stimmung ? { stimmung: res.stimmung } : {}),
      actions: (res?.actions || []).filter((a) => typeof a === "string").slice(0, 30),
    },
    zeigt: zeigtWas(res),
    zugestellt: [],
  };
  for (const l of leitungen.values()) {
    if (passt(ziel, l.geraet) && schreibe(l, e) && !e.zugestellt.includes(l.geraet)) e.zugestellt.push(l.geraet);
  }
  offen.push(e);
  while (offen.length > 10) offen.shift();
  verlauf.unshift({ at: e.at, frage: e.frage, ziel, zugestellt: e.zugestellt });
  verlauf.length = Math.min(verlauf.length, 15);
  // Kein Friday offen, aber am Mac gibt es etwas zu sehen: Friday am Mac im Browser öffnen.
  let macGeoeffnet = false;
  if (!e.zugestellt.length && ziel !== "iphone" && zeigtWas(res) && isAgentOnline()) {
    const r = await sendToAgent("open_url", { value: `http://127.0.0.1:${config.port}/?von=uhr` }, 8000).catch(() => ({ ok: false }));
    macGeoeffnet = Boolean(r?.ok);
    if (macGeoeffnet) verlauf[0].macGeoeffnet = true;
  }
  return { zugestellt: e.zugestellt, macGeoeffnet };
}

/** Express-Routen (hinter der normalen Anmeldung). */
export function uhrRouten(app) {
  app.get("/api/uhr/strom", (req, res) => {
    const geraet = GERAETE.includes(req.query.geraet) ? req.query.geraet : "mac";
    const ab = Number(req.query.ab) || 0;
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();
    const nr = ++leitungNr;
    const l = { res, geraet, seit: Date.now() };
    leitungen.set(nr, l);
    // Nachholen: Auftrag der letzten 3 Minuten, den noch kein Gerät gezeigt hat (z. B. Mac-Browser frisch geöffnet).
    const jetzt = Date.now();
    for (const e of offen) {
      if (e.id > ab && e.zeigt && !e.zugestellt.length && passt(e.ziel, geraet) && jetzt - Date.parse(e.at) < HALTEN_MS) {
        if (schreibe(l, e)) { e.zugestellt.push(geraet); const v = verlauf.find((x) => x.at === e.at); if (v) v.zugestellt = [...e.zugestellt]; }
      }
    }
    try { res.write(": bereit\n\n"); } catch { /* egal */ }
    const puls = setInterval(() => { try { res.write(": puls\n\n"); } catch { /* egal */ } }, 20000);
    req.on("close", () => { leitungen.delete(nr); clearInterval(puls); });
  });
  app.get("/api/uhr/stand", (req, res) => {
    res.json({ geraete: verbundeneGeraete(), mac_agent: isAgentOnline(), verlauf: verlauf.slice(0, 10) });
  });
}

// Nur für Tests
export function _zuruecksetzen() {
  for (const l of leitungen.values()) { try { l.res.end(); } catch { /* egal */ } }
  leitungen.clear(); offen.length = 0; verlauf.length = 0;
}
