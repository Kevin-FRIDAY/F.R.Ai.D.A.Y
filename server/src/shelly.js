// v13.10.0 (Teil 6) Ideen-Tresor: Strom-Messsteckdosen (Shelly) im eigenen WLAN. Friday fragt die Steckdosen direkt
// (lokal, ohne Cloud) nach dem Verbrauch und schaltet sie. Gen2/Gen3 (Plus, Plug S Gen3 …) per RPC, Gen1 per /status.
// Einrichten: „Shelly PC ist 192.168.178.50“ oder im Fenster Verbindungen (Name=IP, mehrere mit Komma).
import * as V from "./verbindungen.js";
import { holeJson, listeText } from "./ideen-hilfe.js";
import { verbindung } from "./ideen-verbindung.js";

const IP = /^(?:\d{1,3}\.){3}\d{1,3}(?::\d+)?$|^[a-z0-9-]+\.local$/i;
export function geraete() {
  const roh = String(V.get("shelly").liste || "");
  return roh.split(",").map((x) => x.split("=").map((y) => y.trim())).filter(([n, ip]) => n && ip && IP.test(ip)).map(([name, ip]) => ({ name, ip }));
}
function speichereGeraete(l) { V.set("shelly", { liste: l.map((g) => `${g.name}=${g.ip}`).join(", ") }); }
export async function messen(g) {
  try {
    const r = await holeJson(`http://${g.ip}/rpc/Switch.GetStatus?id=0`, { ms: 4000 });
    if (r && "output" in r) return { ok: true, an: Boolean(r.output), watt: Number(r.apower ?? 0), kwh: r.aenergy?.total != null ? r.aenergy.total / 1000 : null, gen: 2 };
  } catch { /* evtl. Gen1 */ }
  const s = await holeJson(`http://${g.ip}/status`, { ms: 4000 });
  return { ok: true, an: Boolean(s?.relays?.[0]?.ison), watt: Number(s?.meters?.[0]?.power ?? 0), kwh: s?.meters?.[0]?.total != null ? s.meters[0].total / 60000 : null, gen: 1 };
}
export async function schalten(g, an) {
  try { const r = await holeJson(`http://${g.ip}/rpc/Switch.Set?id=0&on=${an}`, { ms: 4000 }); if (r && !r.code) return true; } catch { /* Gen1 */ }
  await holeJson(`http://${g.ip}/relay/0?turn=${an ? "on" : "off"}`, { ms: 4000 });
  return true;
}
const finde = (t) => geraete().filter((g) => t.includes(g.name.toLowerCase())).sort((a, b) => b.name.length - a.name.length)[0] || null;
const w = (x) => `${Math.round(x).toLocaleString("de-DE")} Watt`;
export async function quickCommand(t, roh = t) {
  const neu = String(roh).match(/shelly\s+(?:steckdose\s+)?(.+?)\s+(?:ist|hat (?:die )?(?:ip|adresse))\s+((?:\d{1,3}\.){3}\d{1,3})\s*[.!]?$/i);
  if (neu) {
    const l = geraete().filter((g) => g.name.toLowerCase() !== neu[1].trim().toLowerCase());
    l.push({ name: neu[1].trim(), ip: neu[2] }); speichereGeraete(l);
    try { const m = await messen({ ip: neu[2] }); return { answer: `Shelly „${neu[1].trim()}“ gespeichert. Gerade ${m.an ? "an" : "aus"}, ${w(m.watt)}.`, actions: [] }; }
    catch { return { answer: `Shelly „${neu[1].trim()}“ gespeichert, aber unter ${neu[2]} antwortet gerade nichts. Ist sie im selben WLAN wie der Mac?`, actions: [] }; }
  }
  const l = geraete();
  if (!l.length) return /\bshelly\b|\bstromfresser\b/.test(t) ? { answer: "Ich kenne noch keine Shelly-Steckdose. Sag zum Beispiel „Shelly PC ist 192.168.178.50“ (die Adresse steht in der Shelly-App unter Gerät → Geräteinformationen).", actions: [] } : null;
  if (/\b(stromfresser|was verbraucht|wie viel strom (zieht|ziehen|verbraucht|verbrauchen) (alle|meine)|gesamt ?verbrauch)\b/.test(t)) {
    const m = await Promise.all(l.map(async (g) => ({ g, m: await messen(g).catch(() => null) })));
    const ok = m.filter((x) => x.m).sort((a, b) => b.m.watt - a.m.watt);
    if (!ok.length) return { answer: "Keine Shelly-Steckdose antwortet gerade.", actions: [] };
    return { answer: `Gerade zusammen ${w(ok.reduce((a, x) => a + x.m.watt, 0))}: ${listeText(ok.map((x) => `${x.g.name} ${w(x.m.watt)}`))}.${ok.length < l.length ? ` ${l.length - ok.length} antworten nicht.` : ""}`, actions: [] };
  }
  const g = finde(t);
  if (!g) return null;
  if (/\b(wie viel|wieviel|verbrauch|zieht|watt|strom)\b/.test(t) && !/\b(aus|an|ein)schalten\b|\bmach\b/.test(t)) {
    try { const m = await messen(g); return { answer: `${g.name}: ${m.an ? w(m.watt) : "ist aus"}${m.kwh != null ? `, bisher ${m.kwh.toFixed(1).replace(".", ",")} Kilowattstunden gezählt` : ""}.`, actions: [] }; }
    catch { return { answer: `Die Steckdose ${g.name} antwortet gerade nicht.`, actions: [] }; }
  }
  const an = /\b(an|ein)(schalten)?\b|\banmachen\b/.test(t) && !/\baus\b/.test(t), aus = /\baus(schalten|machen)?\b/.test(t);
  if ((an || aus) && /\b(schalt|mach|stell|steckdose|shelly)\w*\b|^\S+ (an|aus)$/.test(t)) {
    try { await schalten(g, an); return { answer: `${g.name} ist ${an ? "an" : "aus"}.`, actions: [] }; }
    catch { return { answer: `Die Steckdose ${g.name} antwortet gerade nicht.`, actions: [] }; }
  }
  return null;
}
const v = verbindung({
  id: "shelly", name: "Shelly-Steckdosen", emoji: "🔌", kurz: "Verbrauch live und Geräte schalten, lokal im WLAN ohne Cloud.",
  hinweis: "Name=IP-Adresse, mehrere mit Komma, z. B. „PC=192.168.178.50, Waschmaschine=192.168.178.51“. Die Adresse steht in der Shelly-App unter Gerät → Geräteinformationen.",
  felder: [{ name: "liste", label: "Steckdosen", platzhalter: "PC=192.168.178.50, Waschmaschine=192.168.178.51" }],
  pruefe: async (x) => { const n = String(x.liste).split(",").filter((y) => /=/.test(y)).length; return n ? { ok: true, text: `${n} Steckdose(n) gespeichert.` } : { ok: false, error: "Bitte als Name=IP eintragen." }; },
  textEin: () => `${geraete().length} Steckdosen: ${geraete().map((g) => g.name).join(", ")}`,
  aktionen: [{ action: "messen", text: "⚡ Verbrauch jetzt" }],
  befehl: async (a) => { if (a !== "messen") return { ok: false, error: "Unbekannte Aktion." }; const r = await quickCommand("stromfresser"); return { ok: true, text: r.answer }; },
});
export const { info, status, einrichten, einstellen, vergessen, command } = v;
