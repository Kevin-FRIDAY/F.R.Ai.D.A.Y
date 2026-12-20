// Webseiten lesen und vergleichen (v8.2.0).
// Kevin: „Öffne sushiforyou.de und Lieferando Sushiforyou und vergleiche mal die Preise und ob es Unstimmigkeiten gibt.“
// Friday sagte bisher, das könne sie nicht. Jetzt holt sie öffentliche Seiten selbst ab (vom Mac aus, wie ein Browser),
// liest Gerichte/Produkte mit Preisen, Liefer-Infos, Telefon, Adresse und Öffnungszeiten heraus und vergleicht sie.
//
// • Ziele: eine Adresse („sushiforyou.de“) oder ein Name mit Plattform („Lieferando Sushiforyou“). Für Namen sucht
//   Friday zuerst auf den schon gelesenen Seiten nach einem passenden Link (viele Restaurants verlinken ihre
//   Lieferando-Seite), sonst über eine Websuche (DuckDuckGo, Bing).
// • Preise kommen aus eingebetteten Daten (JSON-LD, __NEXT_DATA__ …) und aus dem Seitentext (Name → Preis).
// • Vergleich: gleiche Gerichte (auch bei leicht anderer Schreibweise), Preisunterschiede, nur auf einer Seite,
//   abweichende Telefonnummer/Adresse/Liefer-Bedingungen. Ergebnis als Fenster im Dashboard und als kurze Ansage.
// • Sicherheit: nur http/https, keine Zugangsdaten in der Adresse, keine privaten Netze (Heimnetz, localhost,
//   Tailscale) – auch nicht über Weiterleitungen. Nur lesen: Friday füllt keine Formulare aus und bestellt nichts.
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import zlib from "node:zlib";
import { DATA_DIR } from "./config.js";
import { istPrivateAdresse, sichererLookup } from "./livecams.js";

const ORDNER = () => path.join(DATA_DIR, "webvergleiche");
const ZEIT_MS = 15000;
const MAX_BYTES = 6 * 1024 * 1024;
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15";
const LOKAL_ERLAUBT = () => process.env.FRIDAY_WEB_LOKAL === "1"; // nur für Tests

// Liefer- und Shop-Plattformen, die man beim Namen nennt („auf Lieferando“).
export const PLATTFORMEN = [
  { id: "lieferando", name: "Lieferando", domains: ["lieferando.de", "lieferando.at", "lieferando.ch"], wort: /lieferando/i },
  { id: "wolt", name: "Wolt", domains: ["wolt.com"], wort: /\bwolt\b/i },
  { id: "ubereats", name: "Uber Eats", domains: ["ubereats.com"], wort: /uber\s*eats/i },
  { id: "foodpanda", name: "foodpanda", domains: ["foodpanda.de", "foodpanda.com"], wort: /foodpanda/i },
  { id: "amazon", name: "Amazon", domains: ["amazon.de", "amazon.com"], wort: /\bamazon\b/i },
  { id: "ebay", name: "eBay", domains: ["ebay.de", "ebay.com"], wort: /\bebay\b/i },
  { id: "idealo", name: "idealo", domains: ["idealo.de"], wort: /\bidealo\b/i },
  { id: "google", name: "Google Maps", domains: ["google.com/maps", "maps.google"], wort: /google\s*maps/i },
  { id: "tripadvisor", name: "Tripadvisor", domains: ["tripadvisor.de", "tripadvisor.com"], wort: /tripadvisor/i },
];
const CENT_HOSTS = /lieferando|takeaway|thuisbezorgd|just-?eat|pyszne|wolt|ubereats|foodpanda/i;
const TLD = "de|com|net|org|eu|at|ch|io|shop|info|biz|co|app|online|store|site|me|nl|fr|it|es|uk|pl|be|lu|dk|se|restaurant|menu|berlin|hamburg|koeln|nrw|bayern";
const DOMAIN_RE = new RegExp(`\\b(?:https?:\\/\\/)?((?:[a-z0-9äöü](?:[a-z0-9äöü-]{0,61}[a-z0-9äöü])?\\.)+(?:${TLD}))(\\/[^\\s"'<>]*)?`, "gi");

const DOMAIN_EIN = new RegExp(DOMAIN_RE.source, "i");

// ------------------------------------------------------------------ Abrufen
function einAbruf(url, headers) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const mod = u.protocol === "http:" ? http : https;
    const req = mod.request(u, {
      method: "GET",
      ...(LOKAL_ERLAUBT() ? {} : { lookup: sichererLookup }),
      timeout: ZEIT_MS,
      headers,
    }, resolve);
    req.on("timeout", () => req.destroy(new Error("Zeitüberschreitung")));
    req.on("error", reject);
    req.end();
  });
}
let abrufFn = einAbruf;
/** Nur für Tests: Netz-Abruf ersetzen. */
export function _setzeAbruf(f) { abrufFn = f || einAbruf; }

export function pruefeAdresse(roh) {
  let u;
  try { u = new URL(roh); } catch { return { ok: false, fehler: "ungültige Adresse" }; }
  if (!["http:", "https:"].includes(u.protocol)) return { ok: false, fehler: "nur http und https" };
  if (u.username || u.password) return { ok: false, fehler: "Zugangsdaten in der Adresse sind nicht erlaubt" };
  if (LOKAL_ERLAUBT()) return { ok: true, url: u };
  const h = u.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (!h || h === "localhost" || /\.(localhost|local|internal|lan|home|ts\.net)$/.test(h) || !h.includes(".")) return { ok: false, fehler: "private Adresse – nur öffentliche Webseiten" };
  if (net.isIP(h) && istPrivateAdresse(h)) return { ok: false, fehler: "private Adresse – nur öffentliche Webseiten" };
  return { ok: true, url: u };
}

function sammle(res, max) {
  return new Promise((resolve, reject) => {
    const enc = String(res.headers?.["content-encoding"] || "").toLowerCase();
    let strom = res;
    if (enc.includes("br")) strom = res.pipe(zlib.createBrotliDecompress());
    else if (enc.includes("gzip")) strom = res.pipe(zlib.createGunzip());
    else if (enc.includes("deflate")) strom = res.pipe(zlib.createInflate());
    const teile = [];
    let n = 0;
    strom.on("data", (c) => { n += c.length; if (n > max) { res.destroy?.(); strom.destroy?.(); resolve(Buffer.concat(teile)); return; } teile.push(c); });
    strom.on("end", () => resolve(Buffer.concat(teile)));
    strom.on("error", reject);
  });
}

/** Holt eine öffentliche Seite. Weiterleitungen werden einzeln geprüft. → { ok, url, status, html } */
export async function holeSeite(roh, { maxWeiter = 5 } = {}) {
  let url = roh;
  const headers = { "User-Agent": UA, Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8", "Accept-Language": "de-DE,de;q=0.9,en;q=0.6", "Accept-Encoding": "gzip, deflate, br" };
  for (let i = 0; i <= maxWeiter; i++) {
    const p = pruefeAdresse(url);
    if (!p.ok) return { ok: false, url, fehler: p.fehler };
    let res;
    try { res = await abrufFn(p.url.href, headers); } catch (err) {
      // https klappt nicht (altes Zertifikat)? Einmal mit http versuchen.
      if (i === 0 && p.url.protocol === "https:" && /cert|ssl|tls|EPROTO/i.test(String(err.code || err.message))) { url = p.url.href.replace(/^https:/, "http:"); continue; }
      return { ok: false, url: p.url.href, fehler: err.code === "EPRIVAT" ? "private Adresse – nur öffentliche Webseiten" : `nicht erreichbar (${err.message})` };
    }
    const st = res.statusCode || res.status || 0;
    if (st >= 300 && st < 400 && res.headers?.location) { res.resume?.(); url = new URL(res.headers.location, p.url).href; continue; }
    const typ = String(res.headers?.["content-type"] || "");
    if (typ && !/html|xml|text|json/i.test(typ)) { res.resume?.(); return { ok: false, url: p.url.href, status: st, fehler: `keine Webseite (${typ.split(";")[0]})` }; }
    const buf = await sammle(res, MAX_BYTES);
    const zs = (typ.match(/charset=([\w-]+)/i) || [])[1] || (buf.subarray(0, 3000).toString("latin1").match(/<meta[^>]+charset=["']?([\w-]+)/i) || [])[1] || "utf-8";
    let html;
    try { html = new TextDecoder(/^(iso-8859-1|latin1|windows-1252)$/i.test(zs) ? "windows-1252" : "utf-8").decode(buf); } catch { html = buf.toString("utf8"); }
    if (st >= 400) return { ok: false, url: p.url.href, status: st, html, fehler: st === 403 || st === 429 ? `die Seite blockt automatische Abrufe (${st})` : `Fehler ${st}` };
    return { ok: true, url: p.url.href, status: st, html };
  }
  return { ok: false, url, fehler: "zu viele Weiterleitungen" };
}

// ------------------------------------------------------------------ Lesen
const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", euro: "€", auml: "ä", ouml: "ö", uuml: "ü", Auml: "Ä", Ouml: "Ö", Uuml: "Ü", szlig: "ß", ndash: "–", mdash: "—", hellip: "…", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", bdquo: "„", middot: "·", eacute: "é", egrave: "è", times: "×", deg: "°" };
export function entities(s) {
  return String(s || "").replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === "#") { const c = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(c) && c > 0 && c < 0x110000 ? String.fromCodePoint(c) : m; }
    return ENT[e] ?? ENT[e.toLowerCase()] ?? m;
  });
}

const MARKE = "\u0001"; // markiert Überschriften (h2–h6), dort stehen meist die Namen der Gerichte
/** HTML → Textzeilen (Blöcke werden zu Zeilen). Mit marke: Überschriften beginnen mit MARKE. */
export function textZeilen(html, { marke = false } = {}) {
  const ohne = String(html || "")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg|template|iframe|head)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<h[2-6]\b[^>]*>/gi, marke ? `\n${MARKE}` : "\n")
    .replace(/<(br|hr)\b[^>]*>/gi, "\n")
    .replace(/<\/?(p|div|li|ul|ol|h[1-6]|tr|td|th|table|section|article|header|footer|nav|main|aside|button|dt|dd|dl|figure|figcaption|label|option|form|fieldset|legend|address|blockquote|pre)\b[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  return entities(ohne).split(/\n+/).map((z) => z.replace(/[\s\u00a0\u200b]+/g, " ").trim()).filter((z) => z && z !== MARKE);
}

const PREIS_RE = /(?:(?:ab|nur|je|für)\s*)?(?:€\s*(\d{1,4}(?:[.,]\d{1,2})?)|(\d{1,4}(?:[.,]\d{1,2})?)\s*(?:€|EUR\b|Euro\b))/i;
export function preisZahl(s) {
  if (s == null) return null;
  if (typeof s === "number") return Number.isFinite(s) ? s : null;
  const t = String(s).replace(/\s/g, "").replace(/[€]|EUR/gi, "");
  const m = t.match(/^(\d{1,3}(?:\.\d{3})+|\d+)(?:[.,](\d{1,2}))?$/) || t.match(/(\d+)(?:[.,](\d{1,2}))?/);
  if (!m) return null;
  const n = Number(`${m[1].replace(/\./g, "")}.${m[2] || "0"}`);
  return Number.isFinite(n) ? n : null;
}
const euro = (n) => (n == null ? "–" : `${n.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`);
const INFO_WORT = /liefer(kosten|gebühr|gebuehr)|mindestbestell|servicegebühr|servicegebuehr|versand|gutschein|rabatt|ersparnis|sparen|gesamt|summe|warenkorb|zwischensumme|trinkgeld|bewertung/i;
const KEIN_NAME = /^(neu|beliebt|bestseller|vegan|vegetarisch|scharf|ab|preis|bestellen|in den warenkorb|hinzufügen|mehr|info|details|optionen|auswählen|\+|−|-|[0-9 ]+)$/i;
const buchstaben = (s) => (String(s).match(/[a-zäöüßéèà]/gi) || []).length;

/** Gerichte/Produkte mit Preis aus den Textzeilen. */
export function preiseAusText(zeilen) {
  const out = [];
  let grenze = -1; // Zeile nach dem letzten Preis: dort beginnt das nächste Gericht
  let kategorie = "";
  const ist = (z) => z.startsWith(MARKE);
  const ohneM = (z) => (ist(z) ? z.slice(1).trim() : z);
  for (let i = 0; i < zeilen.length; i++) {
    const roh = zeilen[i];
    const z = ohneM(roh);
    const m = z.match(PREIS_RE);
    if (!m) {
      if (z.length <= 40 && buchstaben(z) >= 3 && i + 1 < zeilen.length && !PREIS_RE.test(zeilen[i + 1]) && /^[A-ZÄÖÜ0-9]/.test(z) && (i - grenze > 3 || (ist(roh) && i + 1 < zeilen.length && ist(zeilen[i + 1])))) kategorie = z;
      continue;
    }
    if (INFO_WORT.test(z)) { grenze = i; continue; }
    const preis = preisZahl(m[1] || m[2]);
    if (preis == null || preis <= 0 || preis > 5000) { grenze = i; continue; }
    const rest = z.replace(m[0], " ").replace(/[.·…:\-–|]+/g, " ").replace(/\s+/g, " ").trim();
    let name = "", beschreibung = "";
    if (buchstaben(rest) >= 3 && rest.length <= 90) name = rest;
    else {
      const kand = [];
      for (let k = Math.max(grenze + 1, i - 6); k < i; k++) { const c = ohneM(zeilen[k]); if (!KEIN_NAME.test(c) && buchstaben(c) >= 2) kand.push({ t: c, h: ist(zeilen[k]) }); }
      // 1. die letzte Überschrift vor dem Preis, 2. direkt nach dem letzten Preis die erste kurze Zeile,
      // 3. sonst die letzte kurze Zeile, die nicht wie eine Beschreibung aussieht (klein geschrieben).
      const ueber = kand.filter((c) => c.h && c.t.length <= 80).pop();
      const erste = grenze >= 0 && kand.length <= 3 ? kand.find((c) => c.t.length <= 80) : null;
      const letzte = [...kand].reverse().find((c) => c.t.length <= 60 && !/^[a-zäöü]/.test(c.t));
      name = (ueber || erste || letzte || {}).t || "";
      beschreibung = kand.map((c) => c.t).filter((s) => s !== name && s !== kategorie).join(" ").slice(0, 220);
    }
    grenze = i;
    if (!name || INFO_WORT.test(name)) continue;
    out.push({ name: name.slice(0, 90), preis, ...(beschreibung ? { beschreibung } : {}), ...(kategorie ? { kategorie } : {}), quelle: "text" });
  }
  return out;
}

function jsonBloecke(html) {
  const out = [];
  const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(html))) {
    const attr = m[1] || "";
    const body = m[2].trim();
    if (!body) continue;
    if (/application\/(ld\+)?json/i.test(attr) || /id=["']__NEXT_DATA__["']/i.test(attr)) {
      try { out.push({ ld: /ld\+json/i.test(attr), daten: JSON.parse(body) }); } catch { /* kaputtes JSON */ }
    } else {
      const s = body.match(/(?:window\.__(?:INITIAL_STATE|PRELOADED_STATE|NUXT|APOLLO_STATE)__|__INITIAL_STATE__)\s*=\s*(\{[\s\S]*\})\s*;?\s*$/);
      if (s) { try { out.push({ ld: false, daten: JSON.parse(s[1]) }); } catch { /* egal */ } }
    }
  }
  return out;
}

/** Läuft durch beliebige JSON-Daten und sammelt Objekte mit Name + Preis. */
export function preiseAusJson(daten, host = "") {
  const out = [];
  const cent = CENT_HOSTS.test(host);
  let schritte = 0;
  const preisVon = (o) => {
    for (const k of ["price", "preis", "priceInCents", "price_cents", "priceCents", "amount", "deliveryPrice", "basePrice", "unitPrice", "lowPrice"]) {
      if (o[k] == null) continue;
      let v = o[k];
      if (typeof v === "object") v = v.value ?? v.amount ?? v.delivery ?? v.price ?? v.formatted;
      if (typeof v === "object" || v == null) continue;
      let n = preisZahl(v);
      if (n == null) continue;
      if (/cent/i.test(k) || (cent && Number.isInteger(v) && v >= 50)) n = n / 100;
      return n;
    }
    // Lieferando/Takeaway: variations[0].prices.delivery (Cent)
    const pr = o.prices || o.variations?.[0]?.prices || o.variations?.[0]?.price;
    if (pr && typeof pr === "object") {
      const v = pr.delivery ?? pr.pickup ?? pr.value ?? pr.amount;
      const n = preisZahl(v);
      if (n != null) return Number.isInteger(v) && (cent || v >= 100) ? n / 100 : n;
    }
    if (Array.isArray(o.offers) || (o.offers && typeof o.offers === "object")) {
      const of = Array.isArray(o.offers) ? o.offers[0] : o.offers;
      if (of) return preisZahl(of.price ?? of.lowPrice);
    }
    return null;
  };
  const lauf = (o, kat, tiefe) => {
    if (!o || tiefe > 40 || ++schritte > 200000) return;
    if (Array.isArray(o)) { for (const x of o) lauf(x, kat, tiefe + 1); return; }
    if (typeof o !== "object") return;
    const name = typeof o.name === "string" ? o.name : typeof o.title === "string" ? o.title : null;
    const typ = String(o["@type"] || "");
    let k2 = kat;
    if (/MenuSection/i.test(typ) && name) k2 = name;
    if (name && name.length <= 120 && buchstaben(name) >= 2 && !/MenuSection|Menu$|Restaurant|Organization|WebSite|BreadcrumbList/i.test(typ)) {
      const p = preisVon(o);
      if (p != null && p > 0 && p < 5000) {
        const besch = typeof o.description === "string" ? o.description : "";
        out.push({ name: entities(name).trim().slice(0, 90), preis: Math.round(p * 100) / 100, ...(besch ? { beschreibung: entities(besch).slice(0, 220) } : {}), ...(k2 ? { kategorie: k2 } : {}), quelle: "daten" });
      }
    }
    for (const [k, v] of Object.entries(o)) if (v && typeof v === "object" && k !== "offers") lauf(v, k2, tiefe + 1);
  };
  lauf(daten, "", 0);
  return out;
}

function infoAusLd(bloecke) {
  const info = {};
  const lauf = (o, t = 0) => {
    if (!o || t > 12 || typeof o !== "object") return;
    if (Array.isArray(o)) return o.forEach((x) => lauf(x, t + 1));
    const typ = String(o["@type"] || "");
    if (/Restaurant|LocalBusiness|FoodEstablishment|Store|Organization/i.test(typ)) {
      if (o.name && !info.name) info.name = entities(String(o.name));
      if (o.telephone && !info.telefon) info.telefon = String(o.telephone);
      const a = o.address;
      if (a && !info.adresse) info.adresse = typeof a === "string" ? a : [a.streetAddress, [a.postalCode, a.addressLocality].filter(Boolean).join(" ")].filter(Boolean).join(", ");
      if (o.aggregateRating?.ratingValue && !info.bewertung) info.bewertung = `${o.aggregateRating.ratingValue}${o.aggregateRating.reviewCount ? ` (${o.aggregateRating.reviewCount} Bewertungen)` : ""}`;
      const oh = o.openingHours || o.openingHoursSpecification;
      if (oh && !info.oeffnungszeiten) info.oeffnungszeiten = (Array.isArray(oh) ? oh : [oh]).map((x) => (typeof x === "string" ? x : `${[].concat(x.dayOfWeek || []).map((d) => String(d).split("/").pop().slice(0, 2)).join(",")} ${x.opens || ""}–${x.closes || ""}`)).join("; ").slice(0, 200);
    }
    for (const v of Object.values(o)) if (v && typeof v === "object") lauf(v, t + 1);
  };
  for (const b of bloecke) if (b.ld) lauf(b.daten);
  return info;
}

function infoAusText(zeilen) {
  const text = zeilen.join("\n");
  const info = {};
  const betrag = (re) => { const m = text.match(re); return m ? preisZahl(m[1]) : null; };
  const mb = betrag(/mindestbestell(?:wert|ung)?[^\d€\n]{0,25}(?:€\s*)?(\d{1,3}(?:[.,]\d{1,2})?)/i);
  if (mb != null) info.mindestbestellwert = mb;
  if (/kostenlose? lieferung|liefer(?:kosten|gebühr)[^\n]{0,15}(?:gratis|kostenlos|0,00)/i.test(text)) info.lieferkosten = 0;
  else { const lk = betrag(/liefer(?:kosten|gebühr|gebuehr)[^\d€\n]{0,25}(?:€\s*)?(\d{1,2}(?:[.,]\d{1,2})?)/i); if (lk != null) info.lieferkosten = lk; }
  const tel = text.match(/(?:tel(?:efon)?\.?|fon|☎|📞)[:\s]*((?:\+|0)[\d\s/().-]{6,20}\d)/i) || text.match(/((?:\+49|0049)[\d\s/().-]{7,18}\d)/);
  if (tel) info.telefon = tel[1].trim();
  const adr = text.match(/([A-ZÄÖÜ][\wäöüß.-]+(?:\s[\wäöüß.-]+){0,3}\s(?:str\.|straße|strasse|weg|platz|allee|ring|gasse|damm|ufer|chaussee)\s?\d+\s?[a-z]?)[,\s]+(\d{5}\s[A-ZÄÖÜ][\wäöüß-]+)/);
  if (adr) info.adresse = `${adr[1]}, ${adr[2]}`;
  else { const plz = text.match(/\b(\d{5})\s([A-ZÄÖÜ][a-zäöüß]+(?:[\s-][A-ZÄÖÜ][a-zäöüß]+)?)\b/); if (plz) info.ort = `${plz[1]} ${plz[2]}`; }
  const oz = text.match(/öffnungszeiten[:\s]*([^\n]{0,30}\n?[^\n]{0,120})/i);
  if (oz) info.oeffnungszeiten = oz[1].replace(/\s+/g, " ").trim().slice(0, 160);
  const lz = text.match(/(\d{1,3})\s?[-–]\s?(\d{1,3})\s?min/i);
  if (lz) info.lieferzeit = `${lz[1]}–${lz[2]} Min.`;
  return info;
}

const linksAus = (html, basis) => {
  const out = [];
  const re = /<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]{0,300}?)<\/a>/gi;
  let m;
  while ((m = re.exec(html)) && out.length < 600) {
    try { out.push({ url: new URL(entities(m[1]), basis).href, text: entities(m[2].replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim().slice(0, 80) }); } catch { /* egal */ }
  }
  return out;
};

/** Liest eine Seite (HTML) aus: Titel, Beschreibung, Preise, Infos, Text-Auszug, Links. */
export function leseHtml(html, url) {
  const host = (() => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; } })();
  const titel = entities((String(html).match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || "").replace(/\s+/g, " ").trim();
  const beschreibung = entities((String(html).match(/<meta[^>]+(?:name|property)=["'](?:og:)?description["'][^>]*content=["']([^"']*)["']/i) || [])[1] || "").trim();
  const zeilen = textZeilen(html);
  const bloecke = jsonBloecke(html);
  const ausDaten = bloecke.flatMap((b) => preiseAusJson(b.daten, host));
  const ausText = preiseAusText(textZeilen(html, { marke: true }));
  // Eingebettete Daten zuerst (genauer), dann Text; doppelte Namen nur einmal.
  const gesehen = new Set();
  const preise = [];
  for (const p of [...ausDaten, ...ausText]) {
    const k = `${norm(p.name)}|${p.preis}`;
    if (!norm(p.name) || gesehen.has(k)) continue;
    gesehen.add(k);
    preise.push(p);
    if (preise.length >= 800) break;
  }
  const info = { ...infoAusText(zeilen), ...infoAusLd(bloecke) };
  const text = zeilen.join("\n");
  return {
    url, host, titel, beschreibung, info, preise,
    textAuszug: text.slice(0, 6000), textLaenge: text.length,
    nurJavascript: !preise.length && text.length < 600 && /<script/i.test(html),
    links: linksAus(html, url),
  };
}

// ------------------------------------------------------------------ Ziele finden
export function domainsIn(text) {
  const out = [];
  for (const m of String(text || "").matchAll(DOMAIN_RE)) {
    const d = m[1].toLowerCase();
    if (/^(z\.b|d\.h|u\.a|bzw|usw|ca)\./.test(d)) continue;
    const url = /^https?:/i.test(m[0]) ? m[0] : `https://${m[1]}${m[2] || ""}`;
    if (!out.some((x) => x.url === url)) out.push({ url: url.replace(/[.,;:!?)]+$/, ""), domain: d });
  }
  return out;
}

const STOP = new Set(["die", "der", "das", "den", "dem", "des", "von", "vom", "bei", "auf", "und", "mal", "mir", "seite", "webseite", "website", "homepage", "shop", "online", "auch", "eine", "einen", "ein", "noch", "mit", "im", "in", "zu", "zum", "zur", "für", "fuer", "öffne", "oeffne", "vergleiche", "vergleich", "preise", "seiten", "beide", "beiden", "friday", "bitte", "lieferseite", "speisekarte", "menü", "menu", "deren", "dessen", "ihre", "seine", "dann", "da", "so", "was", "wie", "ob", "es", "gibt", "irgendwelche", "unstimmigkeiten", "schau", "lies", "lese", "an", "nach", "ab", "als"]);

/** Aus „Lieferando Sushiforyou“ / „die Lieferando-Seite von Sushi for you“ den Suchbegriff. */
export function plattformZiele(text, domains = []) {
  const out = [];
  const t = String(text || "");
  for (const p of PLATTFORMEN) {
    const m = t.match(p.wort);
    if (!m) continue;
    if (domains.some((d) => p.domains.some((pd) => d.domain.endsWith(pd.split("/")[0])))) continue; // Adresse schon genannt
    // Name direkt dahinter oder davor („Lieferando Sushiforyou“, „Sushiforyou auf Lieferando“)
    const nach = t.slice(m.index + m[0].length).replace(/^[-\s]*(seite|page)?\s*(von|vom|bei|für)?\s*/i, "").split(/\s+(?:und|vergleich|vergleiche|schau|lies|prüf|check)\b|[,.;!?]/i)[0];
    const vor = t.slice(0, m.index).split(/\b(?:und|öffne|oeffne|vergleiche?)\b|[,.;!?]/i).pop() || "";
    const woerter = (s) => s.split(/\s+/).map((w) => w.replace(/[^\wäöüß.-]/gi, "")).filter((w) => w && !STOP.has(w.toLowerCase()) && !DOMAIN_EIN.test(w));
    let name = woerter(nach).slice(0, 4).join(" ") || woerter(vor).slice(-3).join(" ");
    if (!name && domains[0]) name = domains[0].domain.split(".").slice(-2, -1)[0];
    out.push({ plattform: p.id, plattformName: p.name, name: name || "", suche: `${p.name} ${name}`.trim() });
  }
  return out;
}

const nameKern = (s) => norm(s).replace(/\s/g, "");
/** Passt ein Link zur gesuchten Plattform + Name? */
function linkPasst(link, ziel) {
  const p = PLATTFORMEN.find((x) => x.id === ziel.plattform);
  let host = "";
  try { host = new URL(link).hostname; } catch { return false; }
  if (!p?.domains.some((d) => host.endsWith(d.split("/")[0]))) return false;
  const kern = nameKern(ziel.name);
  const pfad = nameKern(decodeURIComponent(link.replace(/^https?:\/\/[^/]+/, "")));
  if (ziel.plattform === "lieferando" && !/\/(speisekarte|menu)\//.test(link)) return false;
  return !kern || pfad.includes(kern) || kern.includes(pfad.slice(-12));
}

async function suchLinks(begriff) {
  const ergebnisse = [];
  const quellen = [
    { url: `${process.env.FRIDAY_WEBSUCHE_DDG || "https://html.duckduckgo.com"}/html/?q=${encodeURIComponent(begriff)}&kl=de-de`, re: /<a[^>]+class=["'][^"']*result__a[^"']*["'][^>]+href=["']([^"']+)["']/gi },
    { url: `${process.env.FRIDAY_WEBSUCHE_BING || "https://www.bing.com"}/search?q=${encodeURIComponent(begriff)}&setlang=de&cc=DE`, re: /<h2[^>]*>\s*<a[^>]+href=["'](https?:[^"']+)["']/gi },
  ];
  for (const q of quellen) {
    const s = await holeSeite(q.url).catch(() => null);
    if (!s?.ok) continue;
    for (const m of s.html.matchAll(q.re)) {
      let u = entities(m[1]);
      const ud = u.match(/[?&]uddg=([^&]+)/);
      if (ud) u = decodeURIComponent(ud[1]);
      if (/^https?:/.test(u) && !ergebnisse.includes(u)) ergebnisse.push(u);
    }
    if (ergebnisse.length) break;
  }
  return ergebnisse;
}

/** Findet die Adresse für ein Plattform-Ziel: erst Links der schon gelesenen Seiten, dann Websuche. */
export async function findeAdresse(ziel, gelesen = []) {
  for (const s of gelesen) for (const l of s.links || []) if (linkPasst(l.url, ziel)) return { url: l.url, wie: `Link auf ${s.host}` };
  // Auch ohne passenden Namen: ein einziger Lieferando-Link auf der eigenen Seite gehört fast sicher dazu.
  for (const s of gelesen) {
    const p = PLATTFORMEN.find((x) => x.id === ziel.plattform);
    const treffer = (s.links || []).filter((l) => { try { const h = new URL(l.url).hostname; return p.domains.some((d) => h.endsWith(d.split("/")[0])) && (ziel.plattform !== "lieferando" || /\/(speisekarte|menu)\//.test(l.url)); } catch { return false; } });
    if (treffer.length === 1) return { url: treffer[0].url, wie: `Link auf ${s.host}` };
  }
  const links = await suchLinks(ziel.suche);
  const gut = links.find((l) => linkPasst(l, ziel)) || links.find((l) => linkPasst(l, { ...ziel, name: "" }));
  return gut ? { url: gut, wie: "Websuche" } : null;
}

// ------------------------------------------------------------------ Vergleichen
const UMLAUT = { ä: "ae", ö: "oe", ü: "ue", ß: "ss", é: "e", è: "e", à: "a" };
const FUELL = new Set(["mit", "und", "der", "die", "das", "stk", "stueck", "st", "pcs", "pc", "inkl", "a", "the", "&"]);
export function norm(s) {
  return String(s || "").toLowerCase().replace(/[äöüßéèà]/g, (c) => UMLAUT[c]).replace(/(\d)\s*(stk|stueck|st|pcs|pc|x)\b/g, "$1")
    .replace(/[^a-z0-9]+/g, " ").split(" ").filter((w) => w && !FUELL.has(w)).join(" ").trim();
}
const zahlenIn = (s) => (s.match(/\d+/g) || []).join(",");
function aehnlich(a, b) {
  if (zahlenIn(a) !== zahlenIn(b)) return 0;
  const A = new Set(a.split(" ")), B = new Set(b.split(" "));
  let gleich = 0;
  for (const w of A) if (B.has(w)) gleich++;
  const j = gleich / (A.size + B.size - gleich);
  if (a.replace(/\s/g, "") === b.replace(/\s/g, "")) return 1;
  return j;
}

/**
 * Vergleicht gelesene Seiten (erste Seite = Basis).
 * → { zeilen: [{ name, preise: [p|null …], diff, prozent }], nurBei: [[…], …], abweichungen: [...], zusammenfassung }
 */
export function vergleiche(seiten) {
  const listen = seiten.map((s) => {
    const m = new Map();
    for (const p of s.preise || []) { const k = norm(p.name); if (k && !m.has(k)) m.set(k, p); }
    return m;
  });
  const zeilen = [];
  const benutzt = listen.map(() => new Set());
  const alleSchluessel = [];
  listen.forEach((m, i) => { for (const k of m.keys()) alleSchluessel.push([i, k]); });
  for (const [i, k] of alleSchluessel) {
    if (benutzt[i].has(k)) continue;
    const preise = listen.map(() => null);
    const namen = listen.map(() => null);
    preise[i] = listen[i].get(k).preis; namen[i] = listen[i].get(k).name; benutzt[i].add(k);
    for (let j = 0; j < listen.length; j++) {
      if (j === i) continue;
      let best = null, wert = 0;
      if (listen[j].has(k) && !benutzt[j].has(k)) { best = k; wert = 1; }
      else for (const k2 of listen[j].keys()) { if (benutzt[j].has(k2)) continue; const a = aehnlich(k, k2); if (a > wert) { wert = a; best = k2; } }
      if (best && wert >= 0.72) { preise[j] = listen[j].get(best).preis; namen[j] = listen[j].get(best).name; benutzt[j].add(best); }
    }
    const da = preise.filter((p) => p != null);
    const diff = preise[0] != null && da.length > 1 ? Math.round((Math.max(...da) - Math.min(...da)) * 100) / 100 : da.length > 1 ? Math.round((Math.max(...da) - Math.min(...da)) * 100) / 100 : null;
    const basis = preise[0];
    const zweit = preise.slice(1).find((p) => p != null);
    zeilen.push({
      name: namen.find(Boolean), namen, preise, diff,
      prozent: basis && zweit != null ? Math.round(((zweit - basis) / basis) * 1000) / 10 : null,
    });
  }
  const gemeinsam = zeilen.filter((z) => z.preise.filter((p) => p != null).length > 1);
  const unterschiedlich = gemeinsam.filter((z) => z.diff >= 0.05).sort((a, b) => b.diff - a.diff);
  const nurBei = seiten.map((_, i) => zeilen.filter((z) => z.preise[i] != null && z.preise.filter((p) => p != null).length === 1).map((z) => ({ name: z.name, preis: z.preise[i] })));

  // Weitere Unstimmigkeiten: Telefon, Adresse, Liefer-Bedingungen, Öffnungszeiten.
  const abweichungen = [];
  const feld = (k, titel, fmt = (v) => v, gleich = (a, b) => a === b) => {
    const werte = seiten.map((s) => s.info?.[k]).map((v) => (v == null || v === "" ? null : v));
    const da = werte.filter((v) => v != null);
    if (da.length > 1 && !da.every((v) => gleich(v, da[0]))) abweichungen.push({ art: k, text: `${titel}: ${seiten.map((s, i) => `${s.anzeige || s.host} ${werte[i] == null ? "–" : fmt(werte[i])}`).join(" · ")}` });
  };
  const ziffern = (s) => String(s).replace(/\D/g, "").replace(/^(0049|49)/, "0");
  feld("telefon", "Telefonnummer", (v) => v, (a, b) => ziffern(a) === ziffern(b));
  feld("adresse", "Adresse", (v) => v, (a, b) => norm(a).slice(0, 18) === norm(b).slice(0, 18));
  feld("mindestbestellwert", "Mindestbestellwert", euro);
  feld("lieferkosten", "Lieferkosten", euro);
  feld("oeffnungszeiten", "Öffnungszeiten", (v) => v, (a, b) => norm(a) === norm(b));

  // Durchschnittlicher Aufschlag Seite 2 gegenüber Seite 1 (bei gemeinsamen Gerichten).
  let aufschlag = null;
  const paare = gemeinsam.filter((z) => z.preise[0] != null && z.preise[1] != null);
  if (paare.length) {
    const summe0 = paare.reduce((s, z) => s + z.preise[0], 0);
    const summe1 = paare.reduce((s, z) => s + z.preise[1], 0);
    aufschlag = { prozent: Math.round(((summe1 - summe0) / summe0) * 1000) / 10, teurerBei1: paare.filter((z) => z.preise[1] > z.preise[0] + 0.004).length, billigerBei1: paare.filter((z) => z.preise[1] < z.preise[0] - 0.004).length, gleich: paare.filter((z) => Math.abs(z.preise[1] - z.preise[0]) < 0.005).length, anzahl: paare.length };
  }
  return { zeilen, gemeinsam: gemeinsam.length, unterschiedlich, nurBei, abweichungen, aufschlag };
}

// ------------------------------------------------------------------ Ansage
function zahlwort(n) { return n === 1 ? "einem" : String(n); }
export function ansage(erg) {
  const s = erg.seiten;
  const lesbar = s.filter((x) => x.ok);
  const namen = s.map((x) => x.anzeige);
  const teile = [];
  const kaputt = s.filter((x) => !x.ok);
  if (kaputt.length) teile.push(kaputt.map((x) => `${x.anzeige} konnte ich nicht lesen (${x.fehler})`).join(". ") + ".");
  if (erg.art === "lesen") {
    const x = lesbar[0];
    if (!x) return teile.join(" ") || "Die Seite konnte ich nicht lesen.";
    teile.push(`Ich habe ${x.anzeige} gelesen${x.titel ? `: „${x.titel.slice(0, 80)}“` : ""}.`);
    if (x.preise.length) {
      const sort = [...x.preise].sort((a, b) => a.preis - b.preis);
      teile.push(`${x.preise.length} Angebote mit Preis, von ${euro(sort[0].preis)} bis ${euro(sort.at(-1).preis)}.`);
    }
    if (x.info?.lieferkosten != null) teile.push(`Lieferkosten ${euro(x.info.lieferkosten)}.`);
    if (x.info?.mindestbestellwert != null) teile.push(`Mindestbestellwert ${euro(x.info.mindestbestellwert)}.`);
    if (x.nurJavascript) teile.push("Die Seite baut ihren Inhalt erst im Browser auf, darum sehe ich nur wenig davon.");
    return teile.join(" ");
  }
  if (lesbar.length < 2) { teile.push("Für einen Vergleich brauche ich mindestens zwei lesbare Seiten."); return teile.join(" "); }
  const v = erg.vergleich;
  const ohnePreise = lesbar.filter((x) => !x.preise.length);
  if (ohnePreise.length) teile.push(`Auf ${ohnePreise.map((x) => x.anzeige).join(" und ")} habe ich keine Preise gefunden${ohnePreise.some((x) => x.nurJavascript) ? ", die Seite lädt ihre Speisekarte erst im Browser" : ""}.`);
  if (v.gemeinsam) {
    teile.push(`Ich habe ${namen.join(" und ")} verglichen: ${v.gemeinsam} Angebote gibt es auf beiden.`);
    const a = v.aufschlag;
    if (a && a.anzahl) {
      if (!v.unterschiedlich.length) teile.push("Die Preise sind überall gleich.");
      else {
        const richtung = a.prozent > 0 ? `auf ${namen[1]} im Schnitt ${String(a.prozent).replace(".", ",")} Prozent teurer` : a.prozent < 0 ? `auf ${namen[1]} im Schnitt ${String(-a.prozent).replace(".", ",")} Prozent günstiger` : "im Schnitt gleich teuer";
        teile.push(`Bei ${v.unterschiedlich.length} weichen die Preise ab, ${richtung}. ${a.teurerBei1} teurer, ${a.billigerBei1} günstiger, ${a.gleich} gleich.`);
        const top = v.unterschiedlich.slice(0, 3).map((z) => `${z.name} kostet ${z.preise.map((p, i) => (p == null ? null : `${euro(p)} auf ${namen[i]}`)).filter(Boolean).join(" und ")}`);
        if (top.length) teile.push(`Größte Unterschiede: ${top.join("; ")}.`);
      }
    }
  } else if (lesbar.every((x) => x.preise.length)) teile.push(`Ich habe auf beiden Seiten Preise gefunden, aber kaum gleiche Angebote. Vielleicht heißen sie verschieden.`);
  v.nurBei.forEach((l, i) => { if (l.length && v.gemeinsam) teile.push(`${l.length === 1 ? "Ein Angebot gibt" : `${l.length} Angebote gibt`} es nur auf ${namen[i]}.`); });
  if (v.abweichungen.length) teile.push(`Außerdem auffällig: ${v.abweichungen.map((x) => x.text).join(". ")}.`);
  else if (v.gemeinsam) teile.push("Telefon, Adresse und Liefer-Bedingungen widersprechen sich nicht, soweit sie auf den Seiten stehen.");
  teile.push("Die ganze Liste liegt im Fenster.");
  return teile.join(" ").replace(/\s+/g, " ");
}

// ------------------------------------------------------------------ Ablauf
const neueId = () => `wv-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
function anzeigeName(url, ziel) {
  let h = "";
  try { h = new URL(url).hostname.replace(/^www\./, ""); } catch { /* egal */ }
  if (ziel?.plattformName) return ziel.plattformName;
  return h || String(url);
}

/**
 * Liest und vergleicht Webseiten.
 * @param {object} o
 * @param {string[]} [o.seiten] - Adressen oder Begriffe („sushiforyou.de“, „Lieferando Sushiforyou“)
 * @param {string} [o.text] - alternativ: der ganze Satz von Boss
 * @param {string} [o.art] - "vergleich" | "lesen" (Standard: ab zwei Seiten Vergleich)
 */
export async function webVergleich({ seiten = [], text = "", art, fortschritt } = {}) {
  const roh = [...(seiten || []).map(String).filter(Boolean)];
  const quelle = roh.length ? roh.join(" und ") : text;
  // Ziele: zuerst alle Adressen, dann Plattform-Nennungen ohne Adresse.
  const domains = domainsIn(quelle);
  const ziele = domains.map((d) => ({ url: d.url }));
  for (const r of roh) if (!domainsIn(r).length && !PLATTFORMEN.some((p) => p.wort.test(r))) ziele.push({ begriff: r, suche: r });
  for (const p of plattformZiele(quelle, domains)) ziele.push(p);
  if (!ziele.length) return { ok: false, fehler: "Ich habe keine Webseite in deinem Auftrag gefunden. Nenn mir die Adresse, zum Beispiel sushiforyou.de." };

  const gelesen = [];
  const ergebnisSeiten = [];
  // Erst die direkten Adressen (parallel), dann Plattformen (brauchen evtl. die Links der ersten Seiten).
  const direkt = ziele.filter((z) => z.url);
  fortschritt?.(`Friday liest ${direkt.length ? direkt.map((z) => anzeigeName(z.url)).join(", ") : "die Seiten"} …`);
  const lies = async (url, ziel) => {
    const s = await holeSeite(url);
    if (!s.ok) return { ok: false, url: s.url || url, anzeige: anzeigeName(s.url || url, ziel), fehler: s.fehler, preise: [], info: {} };
    const l = leseHtml(s.html, s.url);
    return { ok: true, ...l, anzeige: anzeigeName(s.url, ziel), ...(ziel?.wie ? { gefundenUeber: ziel.wie } : {}) };
  };
  for (const r of await Promise.all(direkt.map((z) => lies(z.url)))) { ergebnisSeiten.push(r); if (r.ok) gelesen.push(r); }
  for (const z of ziele.filter((x) => !x.url)) {
    fortschritt?.(`Friday sucht ${z.suche} …`);
    const f = z.plattform ? await findeAdresse(z, gelesen) : (await suchLinks(z.suche)).map((u) => ({ url: u, wie: "Websuche" }))[0];
    if (!f) { ergebnisSeiten.push({ ok: false, url: "", anzeige: z.plattformName || z.suche, fehler: `nicht gefunden (Suche „${z.suche}“)`, preise: [], info: {} }); continue; }
    fortschritt?.(`Friday liest ${anzeigeName(f.url, z)} …`);
    const r = await lies(f.url, { ...z, wie: f.wie });
    ergebnisSeiten.push(r);
    if (r.ok) gelesen.push(r);
  }
  // Gleiche Anzeige-Namen unterscheidbar machen.
  ergebnisSeiten.forEach((s, i) => { if (ergebnisSeiten.findIndex((x) => x.anzeige === s.anzeige) !== i) s.anzeige = `${s.anzeige} (${i + 1})`; });

  const modus = art || (ergebnisSeiten.length >= 2 ? "vergleich" : "lesen");
  fortschritt?.("Friday vergleicht …");
  const erg = {
    id: neueId(), zeit: new Date().toISOString(), art: modus, auftrag: String(text || quelle).slice(0, 300),
    seiten: ergebnisSeiten.map(({ links, ...rest }) => rest),
  };
  if (modus === "vergleich") erg.vergleich = vergleiche(erg.seiten);
  erg.ansage = ansage(erg);
  erg.ok = ergebnisSeiten.some((s) => s.ok);
  speichere(erg);
  return erg;
}

function speichere(erg) {
  try {
    fs.mkdirSync(ORDNER(), { recursive: true });
    fs.writeFileSync(path.join(ORDNER(), `${erg.id}.json`), JSON.stringify(erg));
    // Nur die letzten 40 behalten.
    const alle = fs.readdirSync(ORDNER()).filter((f) => f.endsWith(".json")).sort();
    for (const f of alle.slice(0, Math.max(0, alle.length - 40))) fs.rmSync(path.join(ORDNER(), f), { force: true });
  } catch (err) { console.error("Webvergleich speichern:", err.message); }
}
export function lade(id) {
  if (!/^wv-[a-z0-9-]+$/.test(String(id || ""))) return null;
  try { return JSON.parse(fs.readFileSync(path.join(ORDNER(), `${id}.json`), "utf8")); } catch { return null; }
}
export function liste() {
  try {
    return fs.readdirSync(ORDNER()).filter((f) => f.endsWith(".json")).sort().reverse().slice(0, 20).map((f) => {
      const e = lade(f.slice(0, -5));
      return e && { id: e.id, zeit: e.zeit, art: e.art, seiten: e.seiten.map((s) => s.anzeige), auftrag: e.auftrag };
    }).filter(Boolean);
  } catch { return []; }
}

/** Kurzfassung fürs Claude-Werkzeug (nicht die ganze Liste, spart Tokens). */
export function fuerClaude(erg) {
  if (!erg.ok && erg.fehler) return { error: erg.fehler };
  const v = erg.vergleich;
  return {
    id: erg.id,
    seiten: erg.seiten.map((s) => ({
      name: s.anzeige, adresse: s.url, gelesen: s.ok, ...(s.fehler ? { fehler: s.fehler } : {}), titel: s.titel, info: s.info,
      angebote_mit_preis: s.preise?.length || 0, ...(s.gefundenUeber ? { gefunden_ueber: s.gefundenUeber } : {}),
      ...(s.nurJavascript ? { hinweis: "Seite baut Inhalt erst im Browser auf, kaum Text lesbar" } : {}),
      ...(erg.art === "lesen" ? { preise: (s.preise || []).slice(0, 80).map((p) => `${p.name}: ${euro(p.preis)}`), text: (s.textAuszug || "").slice(0, 5000) } : { text_anfang: (s.textAuszug || "").slice(0, 1200) }),
    })),
    ...(v ? {
      gemeinsame_angebote: v.gemeinsam,
      durchschnitt: v.aufschlag,
      preisunterschiede: v.unterschiedlich.slice(0, 40).map((z) => `${z.name}: ${z.preise.map((p, i) => `${erg.seiten[i].anzeige} ${euro(p)}`).join(" / ")}`),
      nur_auf_einer_seite: v.nurBei.map((l, i) => ({ seite: erg.seiten[i].anzeige, anzahl: l.length, beispiele: l.slice(0, 15).map((x) => `${x.name} ${euro(x.preis)}`) })),
      weitere_abweichungen: v.abweichungen.map((a) => a.text),
    } : {}),
    friday_zusammenfassung: erg.ansage,
    hinweis: "Das Dashboard zeigt das Ergebnis als Fenster mit der ganzen Liste. Erzähl Boss kurz das Wichtigste (größte Unterschiede, Auffälligkeiten), lies keine langen Listen vor.",
  };
}

// ------------------------------------------------------------------ Sprachbefehl (ohne Claude)
const VERGLEICH_WORT = /vergleich|unterschied|unstimmig|abweich|günstiger|guenstiger|teurer|preise?\s+(?:checken|prüfen|pruefen)|gegenüberstell/i;
const LESE_WORT = /\b(lies|lese|lesen|zusammenfass|fass\b.*zusammen|was steht|schau dir|guck dir|prüf|pruef|check|analysier|durchsuch)/i;

/** Erkennt „öffne X und Y und vergleiche …“ bzw. „lies sushiforyou.de“. → { art, ziele } oder null */
export function erkenne(text) {
  const t = String(text || "");
  if (t.length > 600) return null;
  const domains = domainsIn(t);
  const plattf = plattformZiele(t, domains);
  const anzahl = domains.length + plattf.length;
  if (!anzahl) return null;
  if (VERGLEICH_WORT.test(t) && anzahl >= 2) return { art: "vergleich" };
  if (VERGLEICH_WORT.test(t) && domains.length === 1 && /\b(beide|beiden|anderen?)\b/i.test(t)) return null; // unklar → Claude
  if (LESE_WORT.test(t) && anzahl === 1 && domains.length === 1) return { art: "lesen" };
  return null;
}

export async function quickCommand(text, { oeffneAmMac, fortschritt } = {}) {
  const e = erkenne(text);
  if (!e) return null;
  const erg = await webVergleich({ text, art: e.art, fortschritt });
  if (!erg.ok && erg.fehler && !erg.seiten) return { answer: erg.fehler, actions: [] };
  // „Öffne …“: Seiten am Mac im Browser öffnen (wenn verbunden). Das Fenster im Dashboard hat außerdem Links.
  if (/(^|[\s,])(öffne|oeffne|zeig)|mach .* auf/i.test(text) && oeffneAmMac) {
    for (const s of erg.seiten) if (s.ok && s.url) await oeffneAmMac(s.url).catch(() => {});
  }
  return { answer: erg.ansage, actions: [`webvergleich:${erg.id}`], webvergleich: erg.id };
}

export function webvergleichRouten(app, asyncRoute) {
  app.get("/api/webvergleich", (req, res) => res.json({ liste: liste() }));
  app.get("/api/webvergleich/:id", (req, res) => {
    const e = lade(req.params.id);
    if (!e) return res.status(404).json({ error: "Vergleich nicht gefunden" });
    res.json(e);
  });
  app.post("/api/webvergleich", asyncRoute(async (req, res) => {
    const seiten = Array.isArray(req.body?.seiten) ? req.body.seiten.slice(0, 5).map((s) => String(s).slice(0, 300)) : [];
    if (!seiten.length) return res.status(400).json({ error: "seiten fehlt" });
    const erg = await webVergleich({ seiten, art: req.body?.art });
    res.json(erg);
  }));
}

export const WERKZEUGE = [
  {
    name: "webseiten_vergleichen",
    description: "Öffnet und liest öffentliche Webseiten selbst (wie ein Browser) und vergleicht sie: Gerichte/Produkte mit Preisen, Preisunterschiede, was nur auf einer Seite steht, abweichende Telefonnummer/Adresse/Lieferkosten/Mindestbestellwert/Öffnungszeiten. Für Aufträge wie „vergleiche die Preise von sushiforyou.de mit Lieferando“ oder „schau, ob es Unstimmigkeiten zwischen der Webseite und Lieferando gibt“. Seiten als Adresse („sushiforyou.de“) oder als Plattform + Name („Lieferando Sushiforyou“) – die Adresse sucht das Werkzeug selbst. Das Dashboard zeigt das Ergebnis als Fenster.",
    input_schema: { type: "object", properties: { seiten: { type: "array", items: { type: "string" }, description: "2–5 Seiten: Adressen oder „Plattform Name“" }, im_browser_oeffnen: { type: "boolean", description: "true, wenn Boss gesagt hat, die Seiten sollen geöffnet werden: dann gehen sie zusätzlich am Mac im Browser auf" } }, required: ["seiten"] },
  },
  {
    name: "webseite_lesen",
    description: "Öffnet und liest eine öffentliche Webseite selbst: Titel, Text, Preise, Kontakt, Öffnungszeiten. Für „lies mir sushiforyou.de vor“, „was steht auf …“, „fass die Seite zusammen“, „was kostet X auf …“. Adresse oder „Plattform Name“.",
    input_schema: { type: "object", properties: { seite: { type: "string", description: "Adresse oder „Plattform Name“" }, im_browser_oeffnen: { type: "boolean" } }, required: ["seite"] },
  },
];
