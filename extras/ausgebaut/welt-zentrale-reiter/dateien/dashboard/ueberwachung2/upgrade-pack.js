/* FRIDAY Überwachung 2 · MAX Upgrade Pack
 * Resilienz, lokale Komfortfunktionen, Quellenstatus und Sitzungs-Export.
 * Keine Telemetrie, keine Cloud-KI und keine stillen Standortabfragen.
 */
(() => {
  "use strict";
  const STORE = "friday.ueberwachung2.max.v1";
  const $ = (id) => document.getElementById(id);
  const state = { checks: [], errors: [], lastSelection: null, startedAt: new Date().toISOString() };
  const endpoints = [
    { id: "usgs", label: "USGS Erdbeben", url: "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_week.geojson", validate: d => d?.type === "FeatureCollection" && Array.isArray(d.features) },
    { id: "gdacs", label: "GDACS Katastrophen", url: "https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH?eventlist=EQ%3BTC%3BFL%3BVO%3BWF%3BDR&fromdate=" + new Date(Date.now()-7*86400000).toISOString().slice(0,10) + "&todate=" + new Date().toISOString().slice(0,10) + "&alertlevel=green%3Borange%3Bred", validate: d => d?.type === "FeatureCollection" && Array.isArray(d.features) },
    { id: "nasa", label: "NASA EONET", url: "https://eonet.gsfc.nasa.gov/api/v3/events/geojson?status=open&days=30&limit=5", validate: d => d?.type === "FeatureCollection" && Array.isArray(d.features) },
    { id: "gdelt", label: "GDELT Nachrichten", url: "https://api.gdeltproject.org/api/v2/doc/doc?query=world&mode=ArtList&format=json&maxrecords=1&timespan=24h", validate: d => d && Array.isArray(d.articles) }
  ];
  const validPoint = (lat,lng) => Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
  const readStore = () => { try { return JSON.parse(localStorage.getItem(STORE) || "{}"); } catch { return {}; } };
  const writeStore = value => { try { localStorage.setItem(STORE, JSON.stringify(value)); return true; } catch { return false; } };
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
  const getMarkers = () => Array.isArray(readStore().markers) ? readStore().markers.filter(m => validPoint(m.lat,m.lng)).slice(0,300) : [];
  function saveMarker(lat,lng,label) {
    if (!validPoint(lat,lng)) return;
    const items = getMarkers();
    const key = lat.toFixed(5)+":"+lng.toFixed(5);
    const next = items.filter(m => m.key !== key);
    next.push({ key, lat, lng, label: String(label || "Eigene Markierung").slice(0,100) });
    writeStore({ ...readStore(), markers: next.slice(-300) });
  }
  function addPanel() {
    const right = document.querySelector(".video-right-panel");
    if (!right || $("upgrade-panel")) return;
    const panel = document.createElement("section");
    panel.id = "upgrade-panel";
    panel.className = "upgrade-panel";
    panel.innerHTML = '<div class="upgrade-head"><div><b>SYSTEM-CHECK / MAX</b><small>QUELLENSTATUS · LOKALE SITZUNG</small></div><span id="upgrade-network" class="upgrade-pill">PRÜFE NETZ</span></div><div id="upgrade-sources" class="upgrade-sources"><div class="upgrade-source pending">Quellenprüfung noch nicht gestartet</div></div><div class="upgrade-actions"><button type="button" id="upgrade-check">QUELLEN PRÜFEN</button><button type="button" id="upgrade-copy">KOORDINATEN KOPIEREN</button><button type="button" id="upgrade-export">SITZUNG EXPORTIEREN</button></div><p id="upgrade-note" class="upgrade-note">Prüfung erfolgt nur auf Knopfdruck. Ergebnisse sind Erreichbarkeitstests, keine inhaltliche Verifikation.</p>';
    const filter = right.querySelector("#video-filter");
    right.insertBefore(panel, filter || right.children[1] || null);
    $("upgrade-check").addEventListener("click", checkSources);
    $("upgrade-copy").addEventListener("click", copySelection);
    $("upgrade-export").addEventListener("click", exportSession);
    renderNetwork();
  }
  function renderNetwork() {
    const online = navigator.onLine;
    const el = $("upgrade-network");
    if (el) { el.textContent = online ? "NETZ VERFÜGBAR" : "OFFLINE"; el.classList.toggle("offline", !online); }
  }
  function renderChecks() {
    const host = $("upgrade-sources");
    if (!host) return;
    if (!state.checks.length) { host.innerHTML = '<div class="upgrade-source pending">Noch keine Prüfung durchgeführt.</div>'; return; }
    host.innerHTML = state.checks.map(item => '<div class="upgrade-source '+(item.ok?"ok":"fail")+'"><span class="upgrade-dot"></span><span><b>'+esc(item.label)+'</b><small>'+esc(item.detail)+'</small></span><time>'+esc(item.duration+' ms')+'</time></div>').join("");
  }
  async function checkSources() {
    const button = $("upgrade-check");
    if (button) { button.disabled = true; button.textContent = "PRÜFE …"; }
    const checks = await Promise.all(endpoints.map(async source => {
      const start = performance.now(), controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 9000);
      try {
        const response = await fetch(source.url, { headers: { Accept: "application/json" }, signal: controller.signal, cache: "no-store" });
        if (!response.ok) throw new Error("HTTP " + response.status);
        const data = await response.json();
        if (!source.validate(data)) throw new Error("Unerwartetes Datenformat");
        return { id: source.id, label: source.label, ok: true, detail: "Antwort und Datenformat gültig", duration: Math.round(performance.now()-start) };
      } catch (error) {
        return { id: source.id, label: source.label, ok: false, detail: error.name === "AbortError" ? "Zeitlimit überschritten" : String(error.message || error).slice(0,90), duration: Math.round(performance.now()-start) };
      } finally { clearTimeout(timeout); }
    }));
    state.checks = checks;
    renderChecks();
    const ok = checks.filter(x=>x.ok).length;
    if ($("upgrade-note")) $("upgrade-note").textContent = ok + " von " + checks.length + " Quellen antworten mit gültigem Format. Dies prüft nur die technische Erreichbarkeit, nicht die Richtigkeit einzelner Meldungen.";
    if (button) { button.disabled = false; button.textContent = "ERNEUT PRÜFEN"; }
  }
  function selection() {
    const p = window.FridayGeo?.getSelection?.();
    if (p && validPoint(p.lat,p.lng)) return p;
    return state.lastSelection && validPoint(state.lastSelection.lat,state.lastSelection.lng) ? state.lastSelection : { lat: 52.52, lng: 13.405 };
  }
  async function copySelection() {
    const p = selection();
    const value = p.lat.toFixed(6)+", "+p.lng.toFixed(6);
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(value);
      else { const input=document.createElement("textarea");input.value=value;document.body.appendChild(input);input.select();document.execCommand("copy");input.remove(); }
      if ($("upgrade-note")) $("upgrade-note").textContent = "Koordinaten kopiert: " + value;
    } catch { if ($("upgrade-note")) $("upgrade-note").textContent = "Kopieren nicht möglich. Koordinaten: " + value; }
  }
  function exportSession() {
    const p = selection();
    const report = {
      format: "friday-surveillance-session", version: 1, exportedAt: new Date().toISOString(),
      selection: { lat: p.lat, lng: p.lng, label: String(p.label || "Ausgewählte Position").slice(0,100) },
      markers: getMarkers(),
      selectedArticle: window.FridayVideo?.getSelected?.() || null,
      sourceChecks: state.checks,
      privacy: "Nur lokal zusammengestellte Sitzungsdaten. Keine Daten werden automatisch hochgeladen."
    };
    const blob = new Blob([JSON.stringify(report,null,2)], { type: "application/json" });
    const url = URL.createObjectURL(blob), a = document.createElement("a");
    a.href=url; a.download="friday-ueberwachung-sitzung-"+new Date().toISOString().slice(0,10)+".json";
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(url),1000);
    if ($("upgrade-note")) $("upgrade-note").textContent = "Sitzungsdatei wurde lokal erstellt. Prüfe den Inhalt vor dem Teilen.";
  }
  function restoreMarkers() {
    const geo = window.FridayGeo;
    if (!geo?.addMarker) return;
    window.addEventListener("friday:geo-marker-added", event => { const d=event.detail||{}; saveMarker(d.lat,d.lng,d.label); });
    window.addEventListener("friday:geo-marker-removed", event => {
      const d=event.detail||{};
      if (!validPoint(Number(d.lat),Number(d.lng))) return;
      const key=Number(d.lat).toFixed(5)+":"+Number(d.lng).toFixed(5);
      writeStore({ ...readStore(), markers:getMarkers().filter(m=>m.key!==key) });
    });
    const clearSaved = () => writeStore({ ...readStore(), markers:[] });
    window.addEventListener("friday:geo-markers-cleared", clearSaved);
    window.addEventListener("friday:geo-markers-imported", event => {
      const imported=Array.isArray(event.detail?.markers)?event.detail.markers:[];
      imported.forEach(m=>saveMarker(m.lat,m.lng,m.label));
    });
    $("clear-markers")?.addEventListener("click",clearSaved);
    getMarkers().forEach(marker => geo.addMarker(marker.lat,marker.lng,marker.label));
  }
  function restorePreferences() {
    const prefs = readStore().preferences || {};
    const date = $("history-date"), opacity = $("history-opacity");
    if (date && prefs.historyDate && /^\d{4}-\d{2}-\d{2}$/.test(prefs.historyDate) && prefs.historyDate <= new Date().toISOString().slice(0,10)) date.value = prefs.historyDate;
    if (opacity && Number.isFinite(prefs.historyOpacity)) { opacity.value = String(Math.max(10,Math.min(100,prefs.historyOpacity))); opacity.dispatchEvent(new Event("input",{bubbles:true})); }
    date?.addEventListener("change",()=>writeStore({ ...readStore(), preferences:{ ...(readStore().preferences||{}), historyDate:date.value } }));
    opacity?.addEventListener("change",()=>writeStore({ ...readStore(), preferences:{ ...(readStore().preferences||{}), historyOpacity:Number(opacity.value) } }));
  }
  function installCoordinateSearch() {
    $("search-form")?.addEventListener("submit", event => {
      const value = $("place-search")?.value || "";
      const match = value.match(/^\s*(-?\d{1,2}(?:\.\d+)?)\s*[,;/]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/);
      if (!match) return;
      const lat=Number(match[1]),lng=Number(match[2]);
      if (!validPoint(lat,lng)) return;
      event.preventDefault(); event.stopImmediatePropagation();
      window.FridayGeo?.setView(lat,lng,14);
      if ($("map-status")) $("map-status").textContent = "KOORDINATEN DIREKT ANGEZEIGT";
    }, true);
  }
  function installShortcuts() {
    document.addEventListener("keydown", event => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const target = event.target;
      if (target && (target.matches("input,textarea,select") || target.isContentEditable)) {
        if (event.key !== "Escape") return;
      }
      const key = event.key.toLowerCase();
      if (key === "/" && !target?.matches("input,textarea,select")) { event.preventDefault(); $("place-search")?.focus(); }
      else if (key === "g") $("show-globe")?.click();
      else if (key === "c") $("toggle-compare")?.click();
      else if (key === "m") $("add-marker")?.click();
      else if (key === "escape") { if ($("globe-modal")) $("globe-modal").hidden = true; if ($("compare-wrap")) $("compare-wrap").hidden = true; }
    });
  }
  function installDiagnostics() {
    window.addEventListener("online",renderNetwork);
    window.addEventListener("offline",renderNetwork);
    window.addEventListener("error",event => { state.errors.push({ type:"error", message:String(event.message||"Unbekannter Fehler").slice(0,160), at:new Date().toISOString() }); state.errors=state.errors.slice(-20); });
    window.addEventListener("unhandledrejection",event => { state.errors.push({ type:"promise", message:String(event.reason?.message||event.reason||"Promise-Fehler").slice(0,160), at:new Date().toISOString() }); state.errors=state.errors.slice(-20); });
    window.addEventListener("friday:geo-selection",event => {
      const d=event.detail||{};
      if (validPoint(d.lat,d.lng)) { state.lastSelection={lat:d.lat,lng:d.lng,label:String(d.label||"").slice(0,100)}; }
    });
  }
  function start() {
    if (!$("map") || !window.FridayGeo) return;
    addPanel(); restorePreferences(); restoreMarkers(); installCoordinateSearch(); installShortcuts(); installDiagnostics();
    renderNetwork(); renderChecks();
    window.FridayUpgrade = Object.freeze({
      version: "1.0.0",
      checkSources,
      exportSession,
      copySelection,
      getDiagnostics: () => ({ online:navigator.onLine, checks:state.checks.slice(), recentErrors:state.errors.slice(), startedAt:state.startedAt })
    });
    window.dispatchEvent(new CustomEvent("friday:upgrade-ready",{detail:{version:"1.0.0",capabilities:["source-health","local-marker-persistence","coordinate-search","session-export","keyboard-shortcuts","diagnostics"]}}));
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded",start,{once:true}); else start();
})();
