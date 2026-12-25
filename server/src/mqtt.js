// v13.10.0 (Teil 6) Ideen-Tresor: Eigene Sensoren über MQTT (ESP32, Zigbee2MQTT, Tasmota …).
// Friday hört beim eigenen MQTT-Broker (z. B. Mosquitto auf dem Mac) auf alle Themen, merkt sich die letzten Werte
// und beantwortet „Wie warm ist es im Keller?“. Briefkasten/Tür-Sensoren melden sich per Mitteilung.
// Kleiner eigener MQTT-3.1.1-Client (nur lesen), damit Friday kein Zusatzpaket braucht.
import net from "node:net";
import { verbindung } from "./ideen-verbindung.js";
import { listeText } from "./ideen-hilfe.js";

const werte = new Map(); // thema → { wert, zeit }
let sock = null, ping = null, neuVersuch = null, verbunden = false;

// ---------- MQTT-Pakete ----------
const str = (s) => { const b = Buffer.from(String(s), "utf8"); const l = Buffer.alloc(2); l.writeUInt16BE(b.length); return Buffer.concat([l, b]); };
function laenge(n) { const out = []; do { let b = n % 128; n = Math.floor(n / 128); if (n > 0) b |= 128; out.push(b); } while (n > 0); return Buffer.from(out); }
export function connectPaket({ clientId = `friday-${process.pid}`, user = "", pass = "", keepalive = 60 } = {}) {
  let flags = 0x02; // clean session
  if (user) flags |= 0x80;
  if (user && pass) flags |= 0x40;
  const kopf = Buffer.concat([str("MQTT"), Buffer.from([4, flags, keepalive >> 8, keepalive & 255])]);
  const rumpf = Buffer.concat([kopf, str(clientId), ...(user ? [str(user)] : []), ...(user && pass ? [str(pass)] : [])]);
  return Buffer.concat([Buffer.from([0x10]), laenge(rumpf.length), rumpf]);
}
export function subscribePaket(themen, id = 1) {
  const rumpf = Buffer.concat([Buffer.from([id >> 8, id & 255]), ...themen.map((t) => Buffer.concat([str(t), Buffer.from([0])]))]);
  return Buffer.concat([Buffer.from([0x82]), laenge(rumpf.length), rumpf]);
}
/** Zerlegt einen Byte-Strom in Pakete → [{ typ, thema?, wert? }], Rest bleibt im Puffer. */
export function zerlege(puffer) {
  const pakete = [];
  let i = 0;
  while (i + 2 <= puffer.length) {
    let mult = 1, len = 0, j = i + 1, b;
    do { if (j >= puffer.length) return { pakete, rest: puffer.subarray(i) }; b = puffer[j++]; len += (b & 127) * mult; mult *= 128; } while (b & 128);
    if (j + len > puffer.length) break;
    const typ = puffer[i] >> 4, inhalt = puffer.subarray(j, j + len);
    if (typ === 3) {
      const tl = inhalt.readUInt16BE(0), thema = inhalt.subarray(2, 2 + tl).toString("utf8");
      const qos = (puffer[i] >> 1) & 3, start = 2 + tl + (qos ? 2 : 0);
      pakete.push({ typ, thema, wert: inhalt.subarray(start).toString("utf8").slice(0, 2000) });
    } else pakete.push({ typ, code: typ === 2 ? inhalt[1] : undefined });
    i = j + len;
  }
  return { pakete, rest: puffer.subarray(i) };
}
// ---------- Werte merken und verstehen ----------
export function merke(thema, wert, zeit = Date.now()) {
  const alt = werte.get(thema)?.wert;
  werte.set(thema, { wert, zeit });
  if (werte.size > 2000) werte.delete(werte.keys().next().value);
  if (/briefkasten|mailbox|t(ü|ue)r|door|fenster|window/i.test(thema) && alt !== undefined && alt !== wert && istOffen(wert)) {
    import("./notify.js").then((n) => n.notifyAll(/briefkasten|mailbox/i.test(thema) ? "📬 Post ist da" : "🚪 Sensor", `${schoen(thema)}: ${/briefkasten|mailbox/i.test(thema) ? "Der Briefkasten wurde geöffnet." : "ist offen."}`)).catch(() => {});
  }
}
const istOffen = (w) => /^(1|true|on|open|offen|auf|ON|OPEN)$/i.test(String(w).trim()) || /"(contact)"\s*:\s*false/.test(w) || /"(state|status)"\s*:\s*"(on|open)"/i.test(w);
const schoen = (t) => t.split("/").filter((x) => !/^(zigbee2mqtt|tele|stat|sensor|sensors|home|haus)$/i.test(x)).join(" ");
/** Zahl für eine Größe aus Rohwert ziehen (reiner Wert oder JSON wie {"temperature":19.5}). */
export function groesse(wert, art) {
  const s = String(wert).trim();
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  try {
    const j = JSON.parse(s);
    const keys = { temp: ["temperature", "temp", "Temperature"], feucht: ["humidity", "Humidity", "feuchte"], boden: ["soil_moisture", "moisture", "Bodenfeuchte"] }[art] || [];
    const suche = (o) => { if (!o || typeof o !== "object") return null; for (const k of keys) if (typeof o[k] === "number") return o[k]; for (const v of Object.values(o)) { const r = suche(v); if (r != null) return r; } return null; };
    return suche(j);
  } catch { return null; }
}
export function antwort(t, jetzt = Date.now()) {
  const art = /warm|kalt|grad|temperatur/.test(t) ? "temp" : /feucht|luftfeuchte/.test(t) && !/boden|erde|pflanze/.test(t) ? "feucht" : /boden|erde|pflanze/.test(t) ? "boden" : /briefkasten|post da/.test(t) ? "post" : null;
  if (!art) return null;
  const ortWort = (t.match(/\b(?:im|in der|in dem|auf dem|am|beim)\s+([a-zäöüß]+)/) || [])[1];
  const passend = [...werte.entries()].filter(([th]) => (!ortWort || th.toLowerCase().includes(ortWort.slice(0, 5))) && (art === "post" ? /briefkasten|mailbox/i.test(th) : art === "temp" ? /temp|klima|climate|sensor|zigbee2mqtt/i.test(th) : true));
  if (art === "post") { const p = passend.sort((a, b) => b[1].zeit - a[1].zeit)[0]; return p ? `Der Briefkasten-Sensor hat sich zuletzt vor ${Math.round((jetzt - p[1].zeit) / 60000)} Minuten gemeldet (${p[1].wert.slice(0, 40)}).` : null; }
  const zahlen = passend.map(([th, v]) => ({ th, z: groesse(v.wert, art), alt: jetzt - v.zeit })).filter((x) => x.z != null);
  if (!zahlen.length) return ortWort ? `Für ${ortWort} habe ich keinen Sensorwert.` : null;
  const e = { temp: (z) => `${z.toFixed(1).replace(".", ",")} Grad`, feucht: (z) => `${Math.round(z)} Prozent Luftfeuchte`, boden: (z) => `Bodenfeuchte ${Math.round(z)} Prozent` }[art];
  return `${listeText(zahlen.slice(0, 4).map((x) => `${schoen(x.th)}: ${e(x.z)}${x.alt > 3600_000 ? " (älter als eine Stunde)" : ""}`))}.`;
}
// ---------- Verbindung zum Broker ----------
export function starten() {
  const c = v.werte();
  clearInterval(ping); clearTimeout(neuVersuch); try { sock?.destroy(); } catch { /* egal */ }
  verbunden = false;
  if (!v.bereit()) return;
  const [host, port] = String(c.broker).replace(/^mqtts?:\/\//, "").split(":");
  sock = net.connect({ host, port: Number(port) || 1883 });
  let puffer = Buffer.alloc(0);
  sock.on("connect", () => { sock.write(connectPaket({ user: c.user || "", pass: c.pass || "" })); });
  sock.on("data", (d) => {
    puffer = Buffer.concat([puffer, d]);
    const { pakete, rest } = zerlege(puffer); puffer = Buffer.from(rest);
    for (const p of pakete) {
      if (p.typ === 2) { verbunden = p.code === 0; if (verbunden) sock.write(subscribePaket(String(c.themen || "#").split(",").map((x) => x.trim()).filter(Boolean))); }
      if (p.typ === 3) merke(p.thema, p.wert);
    }
  });
  ping = setInterval(() => { try { sock?.write(Buffer.from([0xc0, 0])); } catch { /* egal */ } }, 45_000); ping.unref?.();
  const weg = () => { verbunden = false; clearInterval(ping); clearTimeout(neuVersuch); neuVersuch = setTimeout(starten, 60_000); neuVersuch.unref?.(); };
  sock.on("error", weg); sock.on("close", weg);
}
export async function quickCommand(t) {
  if (!werte.size) {
    if (/\b(mqtt|sensor\w*)\b/.test(t) && /\b(wert|werte|zeig|status|verbunden)\b/.test(t)) return { answer: v.bereit() ? `MQTT ist eingetragen${verbunden ? " und verbunden" : ", aber gerade nicht verbunden"}. Es kamen noch keine Werte an.` : "Eigene Sensoren laufen über MQTT. Trag deinen Broker (z. B. 127.0.0.1:1883) im Fenster Verbindungen bei „📡 Eigene Sensoren (MQTT)“ ein.", actions: [] };
    return null;
  }
  if (/\b(mqtt|sensor\w*)\b/.test(t) && /\b(alle|zeig|werte|liste)\b/.test(t)) return { answer: `${werte.size} Sensor-Themen, zuletzt: ${listeText([...werte.entries()].sort((a, b) => b[1].zeit - a[1].zeit).slice(0, 5).map(([th, x]) => `${schoen(th)} ${String(x.wert).slice(0, 30)}`))}.`, actions: [] };
  const a = antwort(t);
  return a ? { answer: a, actions: [] } : null;
}
const v = verbindung({
  id: "mqtt", name: "Eigene Sensoren (MQTT)", emoji: "📡", kurz: "ESP32-, Zigbee- und Tasmota-Sensoren über deinen MQTT-Broker: Temperatur, Tür, Briefkasten, Bodenfeuchte.",
  hinweis: "Broker auf dem Mac installieren: im Terminal „brew install mosquitto“ und „brew services start mosquitto“. Dann hier 127.0.0.1:1883 eintragen. Benutzer und Passwort nur, wenn dein Broker welche hat.",
  felder: [{ name: "broker", label: "Broker (Adresse:Port)", platzhalter: "127.0.0.1:1883" }, { name: "themen", label: "Themen (leer = alle)", platzhalter: "#", pflicht: false }, { name: "user", label: "Benutzer", pflicht: false }, { name: "pass", label: "Passwort", typ: "password", pflicht: false }],
  pruefe: async (x) => new Promise((ok) => {
    const [host, port] = String(x.broker).replace(/^mqtts?:\/\//, "").split(":");
    const s = net.connect({ host, port: Number(port) || 1883 });
    const fertig = (r) => { try { s.destroy(); } catch { /* egal */ } ok(r); };
    s.setTimeout(5000, () => fertig({ ok: false, error: "Der Broker antwortet nicht." }));
    s.on("error", (e) => fertig({ ok: false, error: `Broker nicht erreichbar (${e.code || e.message}).` }));
    s.on("connect", () => s.write(connectPaket({ user: x.user || "", pass: x.pass || "" })));
    s.on("data", (d) => { const p = zerlege(d).pakete.find((q) => q.typ === 2); if (p) fertig(p.code === 0 ? { ok: true, text: "MQTT ist verbunden. Friday hört jetzt auf deine Sensoren." } : { ok: false, error: p.code === 4 || p.code === 5 ? "Benutzer oder Passwort falsch." : `Broker lehnt ab (Code ${p.code}).` }); });
  }),
  textEin: (x) => `${verbunden ? "Verbunden" : "Eingetragen"} · ${x.broker} · ${werte.size} Themen gehört`,
});
export const { info, status, vergessen, command, einstellen } = v;
export async function einrichten(b) { const r = await v.einrichten(b); if (r.ok) setTimeout(starten, 200); return r; }
