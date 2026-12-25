// v13.10.0: Kleine Verbindungen für die Ideen-Tresor-Geräte (Shelly, MQTT, Paperless, Bild-KI) im Fenster „Verbindungen“.
// Jede Verbindung hat ein paar Felder (Adresse, Schlüssel …), eine Prüfung und optional Aktionen.
import * as V from "./verbindungen.js";

/**
 * def = { id, name, emoji, kurz, hinweis, felder:[{name,label,typ,platzhalter,pflicht}], pruefe: async (werte) => ({ok, text|error}),
 *         textEin: (werte) => string, aktionen: [{action,text}], befehl: async (action, werte) => ({ok,text}) }
 */
export function verbindung(def) {
  const werte = () => V.get(def.id);
  const bereit = () => def.felder.filter((f) => f.pflicht !== false).every((f) => String(werte()[f.name] || "").trim());
  return {
    werte, bereit,
    info: { id: def.id, name: def.name, emoji: def.emoji, kurz: def.kurz },
    async status() {
      const ein = bereit();
      return {
        id: def.id, name: def.name, emoji: def.emoji, kurz: def.kurz, eingerichtet: ein,
        text: ein ? (def.textEin ? def.textEin(werte()) : "Verbunden.") : "Nicht eingerichtet.",
        hinweis: ein ? "" : def.hinweis || "",
        felder: ein ? [] : def.felder.map(({ name, label, typ = "text", platzhalter = "" }) => ({ name, label, typ, platzhalter })),
        auswahl: [], aktionen: ein ? def.aktionen || [] : [],
      };
    },
    async einrichten(body = {}) {
      const neu = {};
      for (const f of def.felder) {
        const v = String(body[f.name] ?? "").trim().slice(0, 500);
        if (!v && f.pflicht !== false) return { ok: false, error: `Bitte „${f.label}“ ausfüllen.` };
        if (v) neu[f.name] = v;
      }
      const p = def.pruefe ? await def.pruefe(neu).catch((e) => ({ ok: false, error: e.message })) : { ok: true };
      if (!p.ok) return p;
      V.set(def.id, { ...neu, ...(p.extra || {}) });
      return { ok: true, text: p.text || `${def.name} ist verbunden.` };
    },
    async einstellen() { return { ok: false, error: "Hier gibt es nichts einzustellen." }; },
    vergessen() { V.clear(def.id); return { ok: true }; },
    async command({ action } = {}) {
      if (!def.befehl) return { ok: false, error: "Unbekannte Aktion." };
      return def.befehl(action, werte()).catch((e) => ({ ok: false, error: e.message }));
    },
  };
}
