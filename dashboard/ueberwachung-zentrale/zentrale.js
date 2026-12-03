/* v3.2.0: Überwachungs-Zentrale. Hält die drei Ansichten als Reiter in einem Fenster,
   teilt einen gemeinsamen Ort zwischen ihnen und merkt sich den letzten Reiter. Nur öffentliche Daten. */
(() => {
  "use strict";
  const ANSICHTEN = {
    lage: { pfad: "/ueberwachung2/", titel: "Lagezentrale" },
    kontroll: { pfad: "/ueberwachung/", titel: "Kontrollzentrum" },
    geo: { pfad: "/geo/", titel: "Geo-Karte" },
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
      return name === "kontroll" ? w.FridayKontroll || null : w.FridayGeo || null;
    } catch { return null; }
  }
  function setzeOrt(name, ort) {
    const a = api(name);
    if (!a || !gueltig(ort)) return false;
    try { return name === "kontroll" ? a.setView(ort.lat, ort.lng, ort.label) : a.setView(ort.lat, ort.lng, 12); } catch { return false; }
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

  async function suche(text) {
    const q = String(text || "").trim().slice(0, 200);
    if (!q) return;
    let ort = parseKoordinaten(q);
    if (!ort) {
      zeile("Suche läuft …");
      try {
        const r = await fetch("https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=" + encodeURIComponent(q), { headers: { Accept: "application/json" } });
        if (!r.ok) throw new Error("OpenStreetMap antwortet nicht (" + r.status + ")");
        const d = await r.json();
        if (!Array.isArray(d) || !d.length) { zeile("Kein Ort gefunden für „" + q + "“."); return; }
        ort = { lat: Number(d[0].lat), lng: Number(d[0].lon), label: String(d[0].display_name || q).slice(0, 100) };
      } catch (e) { zeile("Suche fehlgeschlagen: " + (e.message || e)); return; }
    }
    if (!gueltig(ort)) { zeile("Ungültige Position."); return; }
    gemeinsamerOrt = ort;
    for (const n of Object.keys(rahmen)) setzeOrt(n, ort);
    zeile("Ort für alle Ansichten: " + ort.label + " · Quelle: " + (parseKoordinaten(q) ? "Koordinaten" : "OpenStreetMap Nominatim"));
  }

  document.querySelectorAll(".reiter button").forEach((b) => b.addEventListener("click", () => zeige(b.dataset.ansicht)));
  $("suche").addEventListener("submit", (e) => { e.preventDefault(); suche($("suchfeld").value); });

  const start = new URLSearchParams(location.search).get("ansicht") || lies(MERKER) || "lage";
  zeige(start);

  window.FridayUeberwachung = Object.freeze({ zeige, suche, get aktiv() { return aktiv; } });
})();
