/* v3.2.0: Überwachungs-Zentrale. Hält die drei Ansichten als Reiter in einem Fenster,
   teilt einen gemeinsamen Ort zwischen ihnen und merkt sich den letzten Reiter. Nur öffentliche Daten. */
(() => {
  "use strict";
  const ANSICHTEN = {
    lage: { pfad: "/ueberwachung2/", titel: "Lagezentrale" },
    kontroll: { pfad: "/ueberwachung/", titel: "Kontrollzentrum" },
    geo: { pfad: "/geo/", titel: "Geo-Karte" },
    wache: { pfad: "/gebietswache/", titel: "Gebiets-Wache" }, // v3.8.0 (Beitrag #13)
    dossier: { pfad: "/dossier/", titel: "Orts-Dossier" }, // v4.10.0
  };
  const MERKER = "friday_ueberwachung_reiter";
  const $ = (id) => document.getElementById(id);
  const rahmen = {};
  let aktiv = null;
  let gemeinsamerOrt = null; // { lat, lng, label }

  const lies = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  const schreib = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
  const zeile = (t) => { $("zeile").textContent = t; };
  const gueltig = (o) => o && Number.isFinite(o.lat) && Number.isFinite(o.lng) && Math.abs(o.lat) <= 90 && Math.abs(o.lng) <= 180;

  // Schnittstelle der jeweiligen Ansicht (gleiche Herkunft, daher direkter Zugriff möglich).
  function api(name) {
    try {
      const w = rahmen[name]?.contentWindow;
      if (!w) return null;
      return name === "kontroll" ? w.FridayKontroll || null : name === "dossier" ? w.FridayDossier || null : w.FridayGeo || null;
    } catch { return null; }
  }
  function setzeOrt(name, ort) {
    const a = api(name);
    if (!a || !gueltig(ort)) return false;
    // v3.3.0: Länder brauchen einen weiteren Blick als Straßen (zoom kommt von Friday oder aus der Suche).
    try { return name === "kontroll" ? a.setView(ort.lat, ort.lng, ort.label) : a.setView(ort.lat, ort.lng, ort.zoom || 12); } catch { return false; }
  }
  function holeOrt(name) {
    const a = api(name);
    try {
      const s = a?.getSelection?.();
      return gueltig(s) ? { lat: s.lat, lng: s.lng, label: s.label || "Gewählter Ort" } : null;
    } catch { return null; }
  }

  function erstelleRahmen(name) {
    const f = document.createElement("iframe");
    f.title = ANSICHTEN[name].titel;
    f.src = ANSICHTEN[name].pfad;
    f.setAttribute("allow", "geolocation; fullscreen");
    f.addEventListener("load", () => {
      try {
        // Die Zentrale hat oben schon einen Zurück-Knopf. Die eigenen der Ansichten ausblenden
        // und, falls doch sichtbar, ins ganze Fenster zu Friday führen statt in den Rahmen.
        f.contentDocument.querySelectorAll('a[href="/"]').forEach((a) => {
          a.target = "_top";
          if (a.classList.contains("zurueck")) a.style.display = "none";
        });
      } catch {}
      // Ansichten bauen ihre Schnittstelle kurz nach dem Laden. Dann den gemeinsamen Ort übergeben.
      let versuche = 0;
      const t = setInterval(() => {
        versuche++;
        if (api(name) || versuche > 40) {
          clearInterval(t);
          if (gemeinsamerOrt) setzeOrt(name, gemeinsamerOrt);
        }
      }, 150);
    });
    $("buehne").appendChild(f);
    rahmen[name] = f;
    return f;
  }

  function zeige(name) {
    if (!ANSICHTEN[name]) name = "lage";
    if (aktiv && aktiv !== name) {
      const vorher = holeOrt(aktiv);
      const gleich = vorher && gemeinsamerOrt && Math.abs(vorher.lat - gemeinsamerOrt.lat) < 1e-4 && Math.abs(vorher.lng - gemeinsamerOrt.lng) < 1e-4;
      if (vorher && !gleich) gemeinsamerOrt = vorher;
    }
    aktiv = name;
    schreib(MERKER, name);
    document.querySelectorAll(".reiter button").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.ansicht === name)));
    for (const n of Object.keys(rahmen)) rahmen[n].hidden = n !== name;
    // v3.7.0: Friday (Welt-Zentrale) zeigt den Reiter in seiner eigenen Leiste oben an.
    try { if (window.parent !== window) window.parent.dispatchEvent(new CustomEvent("friday-uew-reiter", { detail: { ansicht: name } })); } catch {}
    if (!rahmen[name]) erstelleRahmen(name);
    else if (gemeinsamerOrt) setzeOrt(name, gemeinsamerOrt);
    // Leaflet/Globus messen ihre Größe neu, wenn der Rahmen wieder sichtbar wird.
    try { rahmen[name].contentWindow.dispatchEvent(new Event("resize")); } catch {}
  }

  function parseKoordinaten(text) {
    const m = String(text).trim().match(/^(-?\d+(?:[.,]\d+)?)\s*[,;\s]\s*(-?\d+(?:[.,]\d+)?)$/);
    if (!m) return null;
    const lat = parseFloat(m[1].replace(",", ".")), lng = parseFloat(m[2].replace(",", "."));
    return gueltig({ lat, lng }) ? { lat, lng, label: `${lat.toFixed(4)}, ${lng.toFixed(4)}` } : null;
  }

  // Zoom passend zur Größe des Treffers (Land, Bundesland, Stadt, Straße).
  function zoomAus(bb) {
    const z = (Array.isArray(bb) ? bb : []).map(Number);
    if (z.length !== 4 || z.some((x) => !Number.isFinite(x))) return 12;
    const span = Math.max(Math.abs(z[1] - z[0]), Math.abs(z[3] - z[2]));
    return span > 40 ? 3 : span > 15 ? 4 : span > 6 ? 5 : span > 3 ? 6 : span > 1.5 ? 7 : span > 0.6 ? 9 : span > 0.2 ? 11 : 13;
  }

  /** Friday zeigt einen Ort direkt (ohne Suche), z. B. „Friday, USA“. */
  function zeigeOrt(o) {
    const ort = { lat: Number(o?.lat), lng: Number(o?.lng), label: String(o?.label || "Ort von Friday").slice(0, 100), zoom: Number(o?.zoom) || 12 };
    if (!gueltig(ort)) return false;
    gemeinsamerOrt = ort;
    for (const n of Object.keys(rahmen)) setzeOrt(n, ort);
    zeile("Ort für alle Ansichten: " + ort.label + " · von Friday per Sprache gewählt");
    return true;
  }

  async function suche(text) {
    const q = String(text || "").trim().slice(0, 200);
    if (!q) return;
    // v4.10.0: Im Reiter „Dossier“ startet die Suche ein Dossier zu diesem Ort/Objekt.
    if (aktiv === "dossier") { dossier("q:" + q); return; }
    let ort = parseKoordinaten(q);
    if (!ort) {
      zeile("Suche läuft …");
      try {
        const r = await fetch("https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=" + encodeURIComponent(q), { headers: { Accept: "application/json" } });
        if (!r.ok) throw new Error("OpenStreetMap antwortet nicht (" + r.status + ")");
        const d = await r.json();
        if (!Array.isArray(d) || !d.length) { zeile("Kein Ort gefunden für „" + q + "“."); return; }
        ort = { lat: Number(d[0].lat), lng: Number(d[0].lon), label: String(d[0].display_name || q).slice(0, 100), zoom: zoomAus(d[0].boundingbox) };
      } catch (e) { zeile("Suche fehlgeschlagen: " + (e.message || e)); return; }
    }
    if (!gueltig(ort)) { zeile("Ungültige Position."); return; }
    gemeinsamerOrt = ort;
    for (const n of Object.keys(rahmen)) setzeOrt(n, ort);
    zeile("Ort für alle Ansichten: " + ort.label + " · Quelle: " + (parseKoordinaten(q) ? "Koordinaten" : "OpenStreetMap Nominatim"));
  }

  document.querySelectorAll(".reiter button").forEach((b) => b.addEventListener("click", () => zeige(b.dataset.ansicht)));
  $("suche").addEventListener("submit", (e) => { e.preventDefault(); suche($("suchfeld").value); });

  const par = new URLSearchParams(location.search);
  // v3.7.0: In Friday eingebettet → eigene Reiter und Zurück-Pfeil weg, die Welt-Zentrale-Leiste übernimmt.
  if (par.get("eingebettet") === "1") document.documentElement.classList.add("eingebettet");
  const start = par.get("ansicht") || lies(MERKER) || "lage";
  // v3.3.0: Friday öffnet die Überwachung mit Ort (?lat=&lng=&zoom=&label= oder ?ort=Hamburg).
  if (par.get("lat") && par.get("lng")) gemeinsamerOrt = { lat: Number(par.get("lat")), lng: Number(par.get("lng")), zoom: Number(par.get("zoom")) || 6, label: par.get("label") || "Ort von Friday" };
  if (!gueltig(gemeinsamerOrt)) gemeinsamerOrt = null;
  zeige(start);
  if (par.get("ort")) suche(par.get("ort"));
  else if (gemeinsamerOrt) zeile("Ort für alle Ansichten: " + gemeinsamerOrt.label + " · von Friday per Sprache gewählt");

  /** v4.10.0: Dossier-Reiter zeigen und dort einen Auftrag verfolgen (job:<id>), ein Dossier öffnen (id:<id>) oder suchen (q:<text>). */
  function dossier(wert) {
    zeige("dossier");
    const [art, ...rest] = String(wert || "").split(":");
    const arg = rest.join(":");
    let n = 0;
    const t = setInterval(() => {
      const a = api("dossier");
      if (!a && ++n < 60) return;
      clearInterval(t);
      if (!a) return;
      if (art === "job") a.job(arg); else if (art === "id") a.oeffne(arg); else if (art === "q") a.starte(arg);
    }, 150);
  }

  const fenster = (name) => { try { return rahmen[name]?.contentWindow || null; } catch { return null; } };
  window.FridayUeberwachung = Object.freeze({ zeige, suche, zeigeOrt, fenster, dossier, get aktiv() { return aktiv; } });
})();
