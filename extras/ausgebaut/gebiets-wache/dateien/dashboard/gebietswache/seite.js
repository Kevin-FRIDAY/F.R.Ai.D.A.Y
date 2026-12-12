// Gebiets-Wache (v3.8.0): verbindet die Alarmzentrale aus Beitrag #13 mit Fridays Server (/api/gebietswache)
// und der vorhandenen Geo-Karte (/geo/, window.FridayGeo.showAreas). Nur öffentliche Ereignisse.
import "./alarm-center.js";

const $ = (id) => document.getElementById(id);
const zentrale = $("zentrale");
const karte = $("karte");
const token = () => { try { return localStorage.getItem("friday_token") || ""; } catch { return ""; } };
async function api(pfad, opts = {}) {
  const r = await fetch(pfad, { ...opts, headers: { "Content-Type": "application/json", Authorization: `Bearer ${token()}`, ...(opts.headers || {}) } });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || `Fehler ${r.status}`);
  return d;
}
const meldung = (t) => { $("meldung").textContent = t; };
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
let stand = { watches: [], events: [], sourceStatus: [], preferences: {} };

// Speicher der Alarmzentrale = Fridays Server (gelesen, pausiert, Timeline leeren, Benachrichtigungen).
zentrale.setStorageAdapter({
  load: () => api("/api/gebietswache"),
  save: async (d) => { stand = await api("/api/gebietswache/zustand", { method: "POST", body: JSON.stringify(d) }); zeichneKarte(); zeichneGebiete(); },
});

function geo() { try { return karte.contentWindow?.FridayGeo || null; } catch { return null; } }
function zeichneKarte(fit = false) {
  const g = geo();
  if (!g?.showAreas) return false;
  g.showAreas(stand.watches, stand.events.filter((e) => !e.read).slice(-150));
  if (fit && stand.watches.length) g.fitAreas?.();
  return true;
}
function zeichneGebiete() {
  $("gebiete").innerHTML = stand.watches.map((w) => `<span class="chip ${w.enabled === false ? "aus" : ""}" data-id="${esc(w.id)}">
    ${esc(w.name)}
    <button type="button" data-tat="glocke" title="Benachrichtigung für dieses Gebiet">${w.notificationsEnabled ? "🔔" : "🔕"}</button>
    <button type="button" data-tat="weg" title="Gebiet löschen">✕</button></span>`).join("");
}
async function neuLaden(fit = false) {
  try { stand = await api("/api/gebietswache"); }
  catch (e) { meldung("Gebiets-Wache gerade nicht erreichbar: " + e.message); return; }
  zentrale.setData(stand);
  zeichneGebiete();
  zeichneKarte(fit);
}

$("gebiete").addEventListener("click", async (e) => {
  const b = e.target.closest("button[data-tat]");
  const id = e.target.closest(".chip")?.dataset.id;
  if (!b || !id) return;
  const w = stand.watches.find((x) => x.id === id);
  try {
    if (b.dataset.tat === "weg") await api(`/api/gebietswache/gebiet/${encodeURIComponent(id)}`, { method: "DELETE" });
    else await api(`/api/gebietswache/gebiet/${encodeURIComponent(id)}`, { method: "POST", body: JSON.stringify({ notificationsEnabled: !w?.notificationsEnabled }) });
  } catch (err) { meldung(err.message); }
  neuLaden();
});

async function anlegen(body, text) {
  try {
    await api("/api/gebietswache/gebiet", { method: "POST", body: JSON.stringify(body) });
    meldung(text + " Ich prüfe gleich die Quellen …");
    await neuLaden(true);
    await pruefen();
  } catch (err) { meldung("Gebiet nicht angelegt: " + err.message); }
}

$("neu").addEventListener("submit", async (e) => {
  e.preventDefault();
  const q = $("ort").value.trim();
  if (!q) return;
  meldung("Suche " + q + " …");
  try {
    const r = await fetch("https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&accept-language=de&q=" + encodeURIComponent(q));
    const d = await r.json();
    if (!d?.length) { meldung("Kein Ort gefunden für „" + q + "“."); return; }
    const name = String(d[0].name || d[0].display_name || q).split(",")[0].slice(0, 60);
    await anlegen({ name, lat: +d[0].lat, lon: +d[0].lon, radiusKm: +$("radius").value }, `${name} (${$("radius").value} km) wird bewacht.`);
    $("ort").value = "";
  } catch (err) { meldung("Ortssuche fehlgeschlagen: " + (err.message || err)); }
});

$("ausschnitt").addEventListener("click", () => {
  const b = geo()?.getBounds?.();
  if (!b) { meldung("Die Karte ist noch nicht bereit."); return; }
  // Name: was im Ortsfeld steht, sonst Kartenausschnitt mit Uhrzeit (kein Dialog, der Friday blockiert).
  const name = $("ort").value.trim().slice(0, 60) || `Kartenausschnitt ${new Date().toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })}`;
  anlegen({ name, bounds: b }, `„${name}“ wird bewacht.`);
});

async function pruefen() {
  meldung("Prüfe öffentliche Quellen …");
  try {
    const r = await api("/api/gebietswache/pruefen", { method: "POST" });
    stand = r.zustand || stand;
    zentrale.setData(stand); zeichneGebiete(); zeichneKarte();
    const gestoert = (stand.sourceStatus || []).filter((s) => s.status !== "ok").map((s) => s.name);
    meldung(`${r.neu || 0} neue Meldungen in ${r.gebiete === 1 ? "einem Gebiet" : `${r.gebiete || 0} Gebieten`}.${gestoert.length ? " Gestört: " + gestoert.join(", ") + "." : ""}`);
  } catch (err) { meldung("Prüfen fehlgeschlagen: " + err.message); }
}
$("pruefen").addEventListener("click", pruefen);

// Karte bereit → Gebiete einzeichnen (die Geo-Karte meldet sich mit friday:geo-ready).
karte.addEventListener("load", () => {
  try {
    const doc = karte.contentDocument;
    doc.querySelectorAll('a[href="/"]').forEach((a) => { a.style.display = "none"; });
    // Hier nur die Karte selbst zeigen (Menü, Kopf und Analyse-Leiste der Geo-Karte gibt es im Reiter „Geo-Karte“).
    const st = doc.createElement("style");
    st.textContent = `.rail,.topbar,.toolbar,.workspace>:not(.map-wrap){display:none!important}
      html,body,.shell,.main,.workspace,.map-wrap{height:100%!important;min-height:0!important;margin:0!important;padding:0!important;max-width:none!important;display:block!important;border:0!important;border-radius:0!important}
      .map-wrap>:not(#map):not(.leaflet-container){display:none!important} #map{position:absolute!important;inset:0!important;height:100%!important}`;
    doc.head.appendChild(st);
    setTimeout(() => karte.contentWindow.dispatchEvent(new Event("resize")), 100);
    karte.contentWindow.addEventListener("friday:geo-ready", () => zeichneKarte(true));
  } catch {}
  let n = 0; const t = setInterval(() => { if (zeichneKarte(true) || ++n > 40) clearInterval(t); }, 250);
});

// Für die Überwachungs-Zentrale: gemeinsamer Ort (setView/getSelection) wie bei den anderen Reitern.
window.FridayGeo = Object.freeze({
  setView: (lat, lng, zoom) => geo()?.setView?.(lat, lng, zoom) ?? false,
  getSelection: () => geo()?.getSelection?.() ?? null,
});
window.FridayGebietswache = Object.freeze({ neuLaden, pruefen });

neuLaden(true);
setInterval(() => { if (!document.hidden) neuLaden(); }, 2 * 60 * 1000);
