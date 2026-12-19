// Cesium ion (v7.2.0): Kevins eigener Schlüssel für die 3D-Welt – echtes Gelände, 3D-Gebäude aus OpenStreetMap,
// Satellitenbild und auf Wunsch Googles fotorealistische 3D-Städte.
// Schlüssel holen: ion.cesium.com → Access Tokens → "Default" kopieren (oder neuen Token mit den Standard-Rechten).
// Boss trägt ihn im Fenster Verbindungen ein (nie im Chat posten). Er liegt in data/verbindungen.json unter "cesium"
// oder in der .env als CESIUM_ION_TOKEN.
// Andere Teile von Friday (z. B. später das Live-Gelände der Werkstatt) holen ihn über cesiumToken() – nur EIN Schlüssel.
import * as V from "./verbindungen.js";

const API = () => String(process.env.CESIUM_API_URL || "https://api.cesium.com").replace(/\/+$/, "");
const d = () => V.get("cesium");
const ausEnv = () => String(process.env.CESIUM_ION_TOKEN || "").trim();

/** Der Cesium-ion-Schlüssel (Verbindungen-Fenster geht vor .env), sonst "". */
export function cesiumToken() {
  return d().token || ausEnv() || "";
}
export const cesiumBereit = () => Boolean(cesiumToken());

/** Gebäude-Wahl für die 3D-Welt: osm (OpenStreetMap, Standard), google (fotorealistisch), aus. */
export function gebaeudeWahl() {
  const g = d().gebaeude;
  return g === "google" || g === "aus" ? g : "osm";
}

// Ion-Tokens sind JWTs: drei Teile mit Punkten, Buchstaben/Zahlen/-/_ .
const sieht_aus_wie_token = (t) => V.schluesselOk(t, 40, 3000) && /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(t);

function fehlerText(status, data) {
  const msg = String(data?.message || data?.code || "");
  if (status === 0) return "Cesium ist gerade nicht erreichbar. Hat der Mac Internet?";
  if (status === 401) return "Cesium kennt diesen Schlüssel nicht. Kopier ihn nochmal: ion.cesium.com → Access Tokens → beim Token auf das Kopier-Symbol.";
  if (status === 403) return "Der Schlüssel darf das Gelände nicht laden. Nimm den „Default“-Token oder gib deinem Token das Recht „assets:read“ und alle Standard-Inhalte (Asset 1, 2, 3 und 96188).";
  if (status === 404) return "Cesium findet das Gelände nicht. Nimm am besten den „Default“-Token aus ion.cesium.com → Access Tokens.";
  if (status === 429) return "Cesium meldet: zu viele Abfragen. Versuch es in ein paar Minuten nochmal.";
  return `Cesium meldet Fehler ${status}${msg ? `: ${msg.slice(0, 120)}` : ""}.`;
}

/** Prüft einen Schlüssel echt bei Cesium: darf er das Weltgelände (Asset 1) laden? */
export async function pruefen(token) {
  const r = await V.holeJson(`${API()}/v1/assets/1/endpoint?access_token=${encodeURIComponent(token)}`, { timeout: 12000 });
  if (!r.ok) return { ok: false, error: fehlerText(r.status, r.data) };
  return { ok: true };
}

// ---------- Fenster "Verbindungen" ----------
export const info = { id: "cesium", name: "Cesium 3D-Welt", emoji: "🌍", kurz: "Echte 3D-Erde: Berge, 3D-Gebäude aus OpenStreetMap, Satellitenbild. „Friday, zeig mir Berlin in 3D“." };

export async function status() {
  const ein = cesiumBereit();
  const env = !d().token && Boolean(ausEnv());
  return {
    ...info,
    eingerichtet: ein,
    ...(env ? { quelle: "env" } : {}),
    text: ein
      ? `Verbunden${env ? " (aus der .env)" : ""} · 3D-Welt mit Gelände und ${gebaeudeWahl() === "google" ? "fotorealistischen Google-Städten" : gebaeudeWahl() === "aus" ? "ohne Gebäude" : "3D-Gebäuden aus OpenStreetMap"} · Sag „Friday, zeig mir Paris in 3D“.`
      : "Nicht eingerichtet. Mit deinem Cesium-Schlüssel bekommt Friday eine echte 3D-Erde.",
    hinweis: ein
      ? "Kostenlos im Cesium-Gratis-Tarif. Fotorealistische Städte (Google) verbrauchen mehr vom Gratis-Kontingent als OpenStreetMap-Gebäude."
      : "Schlüssel holen: ion.cesium.com öffnen → anmelden → oben „Access Tokens“ → beim „Default“-Token auf Kopieren → hier einfügen. Für OpenStreetMap brauchst du keinen Schlüssel. Schritt für Schritt in Anleitung 121.",
    felder: ein ? [] : [{ name: "token", label: "Cesium-ion-Schlüssel (Access Token)", typ: "password", platzhalter: "beginnt meist mit eyJ…" }],
    auswahl: ein
      ? [{
        name: "gebaeude", label: "Gebäude in der 3D-Welt", wert: gebaeudeWahl(),
        optionen: [
          { wert: "osm", text: "3D-Gebäude aus OpenStreetMap (schnell)" },
          { wert: "google", text: "Fotorealistisch (Google, mehr Verbrauch)" },
          { wert: "aus", text: "Keine Gebäude" },
        ],
      }]
      : [],
    aktionen: ein ? [{ action: "test", text: "🧪 Schlüssel prüfen" }, { action: "zeigen", text: "🌍 3D-Welt öffnen" }] : [],
  };
}

export async function einrichten({ token } = {}) {
  const t = String(token || "").trim().replace(/^Bearer\s+/i, "");
  if (!sieht_aus_wie_token(t)) return { ok: false, error: "Das sieht nicht wie ein Cesium-Schlüssel aus. Er ist lang, hat zwei Punkte und beginnt meist mit „eyJ“. Kopier ihn in ion.cesium.com → Access Tokens." };
  const p = await pruefen(t);
  if (!p.ok) return p;
  V.set("cesium", { token: t });
  return { ok: true, text: "Cesium ist verbunden. Sag „Friday, zeig mir Berlin in 3D“." };
}

export async function einstellen({ name, wert } = {}) {
  if (name === "gebaeude") {
    const w = wert === "google" || wert === "aus" ? wert : "osm";
    V.set("cesium", { gebaeude: w === "osm" ? undefined : w });
    return { ok: true, text: w === "google" ? "3D-Welt zeigt fotorealistische Städte." : w === "aus" ? "3D-Welt zeigt keine Gebäude." : "3D-Welt zeigt Gebäude aus OpenStreetMap." };
  }
  return { ok: false, error: "Unbekannte Einstellung." };
}

export function vergessen() {
  V.clear("cesium");
  return { ok: true };
}

export async function command({ action } = {}) {
  if (action === "zeigen") return { ok: true, text: "Die 3D-Welt geht auf.", oeffnen: "welt3d" };
  if (action !== "test") return { ok: false, error: "Unbekannte Aktion." };
  const t = cesiumToken();
  if (!t) return { ok: false, error: "Es ist noch kein Cesium-Schlüssel eingetragen." };
  const p = await pruefen(t);
  if (!p.ok) return p;
  return { ok: true, sprechen: true, text: "Cesium antwortet. Dein Schlüssel funktioniert, die 3D-Welt ist bereit." };
}

/** Für das Dashboard (nur angemeldete Geräte): Schlüssel + Gebäude-Wahl. Ion-Tokens sind für den Browser gedacht. */
export function fuersDashboard() {
  return { an: cesiumBereit(), token: cesiumToken(), gebaeude: gebaeudeWahl() };
}
