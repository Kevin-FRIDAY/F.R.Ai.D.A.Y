// F.R.Ai.D.A.Y Routen & Verbindungen (v1.103.0, v1.157.0: Standort-Gedächtnis + Google Maps, v14.2.0: Autobahn & Fahrrad Plus, v14.10.0: Satellit + Navigations-HUD)
// "Friday, wie lange brauche ich nach Hamburg?" → Fenster mit Karte, Fahrzeit für Auto, Fahrrad, zu Fuß
// und Bahn-/Bus-Verbindungen mit Abfahrt, Gleis, Umstiegen und Verspätung. Alles kostenlos, ohne Claude.
// Öffnen: Werkzeug-Menü → Routen & Verbindungen, oder per Sprache.
(() => {
  "use strict";
  const F = window.Friday || {};
  const api = F.api;
  if (!api) return;
  const esc = F.escapeHtml || ((s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])));
  const $ = (id) => document.getElementById(id);
  const ls = {
    get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* egal */ } },
  };

  const MODI = [
    { id: "auto", icon: "🚗", name: "Auto", farbe: "#ff8a2a", apple: "d", google: "driving" },
    { id: "oepnv", icon: "🚆", name: "Bahn & Bus", farbe: "#ffc44d", apple: "r", google: "transit" },
    { id: "rad", icon: "🚲", name: "Fahrrad", farbe: "#2ee6d0", apple: "c", google: "bicycling" },
    { id: "fuss", icon: "🚶", name: "Zu Fuß", farbe: "#a978ff", apple: "w", google: "walking" },
  ];

  // ---------- Fenster ----------
  const sheet = document.createElement("section");
  sheet.id = "routen";
  sheet.className = "sheet hidden";
  sheet.setAttribute("aria-label", "Routen und Verbindungen");
  sheet.innerHTML = `<div class="panel sheet-box rt-box" id="rt-box" lang="de">
      <header class="sheet-top"><h2>🧭 Routen &amp; Verbindungen</h2><button id="rt-x" class="ghost small" aria-label="Schließen">✕</button></header>
      <form id="rt-form" class="rt-form" autocomplete="off">
        <div class="rt-felder">
          <label class="rt-feld"><span class="rt-punkt">A</span><input id="rt-von" type="text" placeholder="Zuhause" enterkeyhint="next" aria-label="Start"><button type="button" id="rt-gps" class="rt-mini" title="Mein Standort" aria-label="Mein Standort">📍</button></label>
          <button type="button" id="rt-tausch" class="rt-tausch" title="Start und Ziel tauschen" aria-label="Tauschen">⇅</button>
          <label class="rt-feld"><span class="rt-punkt b">B</span><input id="rt-nach" type="text" placeholder="Wohin? z. B. Hamburg Hbf" enterkeyhint="go" aria-label="Ziel"></label>
        </div>
        <div class="rt-zeile">
          <select id="rt-wann" aria-label="Wann"><option value="jetzt">Jetzt los</option><option value="ab">Abfahrt um</option><option value="an">Ankunft um</option></select>
          <input id="rt-zeit" type="datetime-local" class="hidden" aria-label="Uhrzeit">
          <button type="submit" class="chip primary rt-go">Route berechnen</button>
        </div>
      </form>
      <div id="rt-status" class="rt-status muted">Sag zum Beispiel: „Friday, wie lange brauche ich nach Hamburg?“ oder „Wann fährt der nächste Zug nach Köln?“</div>
      <div id="rt-modi" class="rt-modi"></div>
      <div class="rt-haupt">
        <div class="rt-kartewrap"><div id="rt-karte" class="rt-karte" aria-label="Karte"></div><div id="rt-gkarte" class="rt-karte hidden" aria-label="Google-Karte"></div>
          <div class="rt-ansicht" id="rt-ansicht" role="group" aria-label="Kartenansicht"><button type="button" data-ansicht="karte">Karte</button><button type="button" data-ansicht="satellit">Satellit</button><button type="button" data-ansicht="hybrid">Hybrid</button></div>
          <button type="button" id="rt-kartenwahl" class="rt-kartenwahl hidden" title="Karte wechseln">🗺 Google</button>
          <div id="rt-hud" class="rt-hud hidden" aria-hidden="true"></div>
          <div id="rt-kmeld" class="rt-kmeld hidden" role="status"></div>
          <i class="rt-ecke e1"></i><i class="rt-ecke e2"></i><i class="rt-ecke e3"></i><i class="rt-ecke e4"></i></div>
        <div id="rt-liste" class="rt-liste"></div>
      </div>
      <div class="rt-aktionen">
        <button type="button" id="rt-sprich" class="chip">🔊 Vorlesen</button>
        <a id="rt-apple" class="chip" target="_blank" rel="noopener">🍎 Apple Karten</a>
        <a id="rt-google" class="chip" target="_blank" rel="noopener">🗺 Google Maps</a>
      </div>
      <details id="rt-orte" class="rt-orte">
        <summary>⚙ Meine Orte &amp; Standort</summary>
        <div class="rt-ort"><span>🏠 Zuhause</span><input id="rt-heim" type="text" placeholder="Straße Nr., PLZ Ort"><button type="button" class="chip" data-ort="heim">Speichern</button></div>
        <div class="rt-ort"><span>💼 Arbeit</span><input id="rt-arbeit" type="text" placeholder="Straße Nr., PLZ Ort"><button type="button" class="chip" data-ort="arbeit">Speichern</button></div>
        <div class="rt-gorte" id="rt-gorte">
          <div class="rt-gorte-kopf"><b>⭐ Meine Orte aus Google Maps</b><span id="rt-gorte-zahl" class="muted"></span>
            <label class="chip rt-gorte-knopf">⬆ Google-Datei laden<input type="file" id="rt-gorte-datei" accept=".zip,.json,.geojson,.csv,.kml,application/zip,application/json,text/csv" hidden></label></div>
          <p class="rt-klein muted">Google gibt gespeicherte und markierte Orte nur über <b>Google Takeout</b> heraus: <a href="https://takeout.google.com/" target="_blank" rel="noopener">takeout.google.com</a> → „Alle abwählen“ → nur <b>Maps (Meine Orte)</b> und <b>Gespeichert</b> anhaken → Export erstellen → die ZIP-Datei hier laden. Danach reicht z. B. „Friday, wie lange brauche ich zu Omas Garten?“</p>
          <input id="rt-gorte-suche" class="hidden" type="search" placeholder="Gespeicherte Orte durchsuchen" aria-label="Gespeicherte Orte durchsuchen">
          <div id="rt-gorte-liste" class="rt-gorte-liste"></div>
        </div>
        <label class="rt-check"><input type="checkbox" id="rt-gps-an"> 📍 Friday darf den Standort dieses Geräts kennen. Dann rechnet „Wie lange brauche ich nach Hause?“ ab dort, wo du gerade bist – auch über Telegram oder Siri.</label>
        <div id="rt-standort" class="rt-standort muted"></div>
        <details class="rt-kb"><summary>Im Hintergrund orten (iPhone-Kurzbefehl)</summary>
          <p class="rt-klein">Eine Web-App darf den Standort nur orten, solange sie offen ist. Damit Friday es auch weiß, wenn sie zu ist, schickt ein Kurzbefehl den Standort: Kurzbefehle-App → <b>+</b> → „Aktuellen Standort abrufen“ → „Inhalte von URL abrufen“ an <code id="rt-kb-url">…/api/standort/kurzbefehl</code>, Methode POST, Header <code>Authorization</code> = <code>Bearer</code> + Kurzbefehl-Schlüssel, JSON <code>lat</code> = Breitengrad, <code>lon</code> = Längengrad. Dann unter Automation z. B. „Beim Verlassen von Arbeit“ oder stündlich ausführen. Genaue Schritte: Anleitung 52.</p>
        </details>
        <p class="muted rt-klein" id="rt-quelle">Ohne Google: Fahrzeiten ohne Stau-Daten (OpenStreetMap). Mit Google Maps (Verbindungen) mit Live-Verkehr und Abbiege-Hinweisen. Fahrrad-Typen, Höhenmeter und Strecken ohne Autobahn von Valhalla (FOSSGIS), Staus und Baustellen von der Autobahn GmbH, Wetter von Open-Meteo, Verbindungen von Transitous, Karten © Esri, OpenStreetMap. Orte und Standort bleiben auf deinem Mac – gespeichert wird nur der letzte Punkt.</p>
      </details>
    </div>`;
  ($("app") || document.body).appendChild(sheet);
  const trigger = document.createElement("button");
  trigger.id = "routen-open"; trigger.className = "hidden"; trigger.setAttribute("aria-hidden", "true"); trigger.tabIndex = -1;
  document.body.appendChild(trigger);

  const style = document.createElement("style");
  style.textContent = `
.rt-box { width: min(1180px, 100%); max-height: 92vh; display: flex; flex-direction: column; gap: 12px; overflow-y: auto; }
.rt-box > .rt-haupt { flex: none; }
.rt-box > * { flex-shrink: 0; }
.rt-form { display: grid; grid-template-columns: 1fr auto; gap: 10px 14px; align-items: center; }
.rt-felder { display: grid; grid-template-columns: 1fr auto 1fr; gap: 8px; align-items: center; }
.rt-feld { display: flex; align-items: center; gap: 8px; padding: 4px 6px 4px 8px; border: 1px solid var(--u-rand-soft, var(--line)); border-radius: 12px; background: rgba(255,140,30,.05); min-width: 0; }
.rt-feld:focus-within { border-color: var(--u-rand, var(--cyan)); box-shadow: 0 0 14px color-mix(in srgb, var(--cyan) 30%, transparent); }
.rt-feld input, .rt-feld input:focus { flex: 1; min-width: 0; background: transparent !important; border: 0 !important; box-shadow: none !important; border-radius: 0 !important; outline: 0; color: var(--text); font: inherit; font-size: 15px; padding: 8px 2px; }
.rt-punkt { flex: none; width: 24px; height: 24px; border-radius: 50%; display: grid; place-items: center; font-size: 11px; font-weight: 700; color: #120800; background: var(--cyan); box-shadow: 0 0 12px var(--cyan); }
.rt-punkt.b { background: #fff3e6; box-shadow: 0 0 12px rgba(255,220,180,.7); }
.rt-mini, .rt-tausch { flex: none; border: 1px solid var(--u-rand-soft, var(--line)); background: transparent; color: var(--text); border-radius: 9px; width: 34px; height: 34px; cursor: pointer; font-size: 15px; }
.rt-mini.an { border-color: var(--cyan); box-shadow: 0 0 10px var(--cyan); }
.rt-tausch:hover, .rt-mini:hover { border-color: var(--cyan); }
.rt-zeile { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; justify-content: flex-end; }
.rt-zeile select, .rt-zeile input, .rt-ort input { background: rgba(255,140,30,.06); color: var(--text); border: 1px solid var(--u-rand-soft, var(--line)); border-radius: 10px; padding: 8px 10px; font: inherit; }
.rt-go { white-space: nowrap; }
.rt-status { font-size: 13px; min-height: 18px; }
.rt-status.fehler { color: #ff5a4a; }
.rt-modi { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
.rt-modus { position: relative; text-align: left; cursor: pointer; padding: 12px 14px; border-radius: 14px; border: 1px solid var(--u-rand-soft, var(--line)); background: var(--u-karte, rgba(255,140,30,.05)); color: var(--text); font: inherit; overflow: hidden; transition: border-color .2s, box-shadow .2s, transform .15s; }
.rt-modus::before { content: ""; position: absolute; left: 0; top: 0; bottom: 0; width: 3px; background: var(--m); box-shadow: 0 0 12px var(--m); opacity: .7; }
.rt-modus:hover { transform: translateY(-1px); }
.rt-modus.an { border-color: var(--m); box-shadow: 0 0 22px color-mix(in srgb, var(--m) 35%, transparent), inset 0 0 18px color-mix(in srgb, var(--m) 10%, transparent); }
.rt-modus.aus { opacity: .45; }
.rt-m-kopf { display: flex; align-items: center; gap: 8px; font-size: 11px; letter-spacing: .14em; text-transform: uppercase; color: var(--muted); }
.rt-m-kopf i { font-style: normal; font-size: 18px; }
.rt-m-zeit { display: block; margin-top: 6px; font-family: var(--font-head, inherit); font-size: 22px; letter-spacing: .03em; color: var(--u-titel, #fff); text-shadow: 0 0 12px color-mix(in srgb, var(--m) 55%, transparent); white-space: nowrap; }
.rt-m-sub { display: block; font-size: 12px; color: var(--muted); margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.rt-modus.laedt .rt-m-zeit { opacity: .4; animation: rt-puls 1s ease-in-out infinite; }
@keyframes rt-puls { 50% { opacity: .9; } }
.rt-haupt { display: grid; grid-template-columns: 1.25fr 1fr; gap: 12px; flex: 1 1 auto; min-height: 0; }
.rt-kartewrap { position: relative; border-radius: 14px; overflow: hidden; border: 1px solid var(--u-rand-soft, var(--line)); min-height: 380px; background: #0b0603; }
.rt-karte { position: absolute; inset: 0; }
.rt-karte .leaflet-container, .rt-karte.leaflet-container { background: #0b0603; }
.rt-karte .leaflet-control-zoom a { background: rgba(14,8,3,.9); color: var(--text); border-color: var(--u-rand-soft, var(--line)); }
.rt-karte .leaflet-control-attribution { background: rgba(8,5,2,.7); color: var(--muted); font-size: 9px; }
.rt-karte .leaflet-control-attribution a { color: var(--muted); }
.rt-pin { width: 26px; height: 26px; border-radius: 50%; display: grid; place-items: center; font: 700 12px/1 sans-serif; color: #120800; background: var(--cyan); box-shadow: 0 0 0 3px rgba(0,0,0,.5), 0 0 16px var(--cyan); }
.rt-pin.b { background: #fff3e6; box-shadow: 0 0 0 3px rgba(0,0,0,.5), 0 0 16px rgba(255,220,180,.9); }
.rt-karte-leer { position: absolute; inset: 0; display: grid; place-items: center; color: var(--muted); font-size: 13px; text-align: center; padding: 20px; }
.rt-liste { overflow-y: auto; min-height: 0; max-height: 52vh; display: flex; flex-direction: column; gap: 8px; padding-right: 2px; }
.rt-vb { border: 1px solid var(--u-rand-soft, var(--line)); border-radius: 12px; background: rgba(255,140,30,.04); cursor: pointer; transition: border-color .2s, box-shadow .2s; }
.rt-vb:hover { border-color: var(--u-rand, var(--cyan)); }
.rt-vb.an { border-color: #ffc44d; box-shadow: 0 0 18px rgba(255,196,77,.22); }
.rt-vb.ausfall { border-color: rgba(255,90,74,.6); }
.rt-vb-kopf { display: grid; grid-template-columns: auto 1fr auto; gap: 4px 12px; padding: 10px 12px; align-items: center; }
.rt-vb-zeit { font-family: var(--font-head, inherit); font-size: 17px; color: var(--u-titel, #fff); white-space: nowrap; }
.rt-vb-zeit small { font-size: 12px; margin-left: 3px; }
.rt-vb-dauer { text-align: right; font-size: 12px; color: var(--muted); white-space: nowrap; }
.rt-vb-dauer b { display: block; font-size: 14px; color: var(--text); }
.rt-linien { grid-column: 1 / -1; display: flex; flex-wrap: wrap; gap: 5px; align-items: center; }
.rt-chip { display: inline-flex; align-items: center; gap: 4px; padding: 2px 8px; border-radius: 6px; font-size: 12px; font-weight: 600; border: 1px solid color-mix(in srgb, var(--lc, #ffc44d) 70%, transparent); background: color-mix(in srgb, var(--lc, #ffc44d) 18%, transparent); color: #fff; white-space: nowrap; }
.rt-chip.fuss { border-style: dashed; background: transparent; color: var(--muted); font-weight: 400; }
.rt-pfeil { color: var(--muted); font-size: 11px; }
.rt-vb-ab { grid-column: 1 / -1; font-size: 12px; color: var(--muted); }
.rt-spaet { color: #ff5a4a; font-weight: 600; }
.rt-puenktlich { color: #6ee7a0; }
.rt-weg { display: none; padding: 4px 12px 12px 12px; }
.rt-vb.offen .rt-weg { display: block; }
.rt-schritt { display: grid; grid-template-columns: 46px 16px 1fr; gap: 0 8px; font-size: 13px; }
.rt-schritt .t { color: var(--u-titel, #fff); font-variant-numeric: tabular-nums; padding-top: 1px; }
.rt-schritt .s { position: relative; }
.rt-schritt .s::before { content: ""; position: absolute; left: 7px; top: 0; bottom: 0; width: 2px; background: var(--lc, var(--cyan)); opacity: .8; }
.rt-schritt.fuss .s::before { background: none; border-left: 2px dotted var(--muted); }
.rt-schritt .s::after { content: ""; position: absolute; left: 3px; top: 4px; width: 10px; height: 10px; border-radius: 50%; background: #0b0603; border: 2px solid var(--lc, var(--cyan)); }
.rt-schritt .i { padding-bottom: 10px; }
.rt-schritt .i small { display: block; color: var(--muted); font-size: 12px; }
.rt-karte-info { border: 1px solid var(--u-rand-soft, var(--line)); border-radius: 12px; padding: 14px; background: rgba(255,140,30,.04); }
.rt-karte-info h3 { margin: 0 0 6px; }
.rt-gross { font-family: var(--font-head, inherit); font-size: 30px; color: var(--u-titel, #fff); text-shadow: 0 0 14px color-mix(in srgb, var(--m, var(--cyan)) 55%, transparent); }
.rt-aktionen { display: flex; gap: 8px; flex-wrap: wrap; }
.rt-aktionen a.chip { text-decoration: none; }
.rt-orte { border-top: 1px solid var(--u-rand-soft, var(--line)); padding-top: 10px; }
.rt-kartenwahl { position: absolute; right: 10px; top: 10px; z-index: 500; border: 1px solid var(--u-rand-soft, var(--line)); background: rgba(14,8,3,.88); color: var(--text); border-radius: 10px; padding: 6px 10px; font: inherit; font-size: 12px; cursor: pointer; }
.rt-kartenwahl:hover { border-color: var(--cyan); }
.rt-standort { font-size: 12px; margin: 8px 0 0 26px; display: flex; flex-wrap: wrap; gap: 6px 10px; align-items: center; }
.rt-standort .chip { padding: 3px 9px; font-size: 12px; }
.rt-standort .live { color: #6ee7a0; }
.rt-kb { margin: 8px 0 0 26px; font-size: 12px; }
.rt-kb summary { cursor: pointer; color: var(--muted); }
.rt-kb code { font-size: 11px; word-break: break-all; background: rgba(255,140,30,.08); padding: 0 4px; border-radius: 4px; }
.rt-schritte { margin-top: 10px; display: flex; flex-direction: column; gap: 2px; max-height: 34vh; overflow-y: auto; }
.rt-sch { display: grid; grid-template-columns: 22px 1fr auto; gap: 8px; align-items: baseline; padding: 6px 4px; border-bottom: 1px solid rgba(255,140,30,.08); font-size: 13px; cursor: pointer; }
.rt-sch:hover { background: rgba(255,140,30,.06); }
.rt-sch i { font-style: normal; color: var(--cyan); text-align: center; font-size: 15px; }
.rt-sch small { color: var(--muted); white-space: nowrap; }
.rt-stau { color: #ff5a4a; font-weight: 600; }
/* v14.2.0 Routen Plus: Autobahn + Fahrrad */
.rt-block { margin-top: 12px; padding-top: 10px; border-top: 1px solid rgba(255,140,30,.12); }
.rt-block h4 { margin: 0 0 8px; font-size: 11px; letter-spacing: .14em; text-transform: uppercase; color: var(--muted); font-weight: 600; }
.rt-schilder { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.rt-schild { display: inline-flex; align-items: baseline; gap: 6px; padding: 3px 9px; border-radius: 6px; background: #1d5fbf; border: 2px solid #fff; color: #fff; font: 700 13px/1.2 system-ui, sans-serif; letter-spacing: .02em; box-shadow: 0 0 10px rgba(29,95,191,.55); }
.rt-schild small { font-weight: 500; font-size: 11px; opacity: .85; }
.rt-anteil { margin-top: 8px; height: 6px; border-radius: 4px; background: rgba(255,255,255,.08); overflow: hidden; }
.rt-anteil i { display: block; height: 100%; background: linear-gradient(90deg, #1d5fbf, #4f8fff); box-shadow: 0 0 10px #4f8fff; }
.rt-anteil-txt { font-size: 12px; color: var(--muted); margin-top: 4px; }
.rt-meld { display: grid; grid-template-columns: 22px 1fr auto; gap: 2px 8px; padding: 7px 6px; border-radius: 8px; font-size: 13px; cursor: pointer; border-left: 3px solid var(--mc, #ff9a2a); background: rgba(255,140,30,.04); margin-bottom: 5px; }
.rt-meld:hover { background: rgba(255,140,30,.1); }
.rt-meld b { font-weight: 600; }
.rt-meld small { grid-column: 2 / -1; color: var(--muted); font-size: 12px; }
.rt-meld em { font-style: normal; color: #ff5a4a; font-weight: 700; white-space: nowrap; }
.rt-meld.baustelle em { color: #ff9a2a; }
.rt-meld-mehr { font-size: 12px; color: var(--muted); cursor: pointer; background: none; border: 0; padding: 2px 0; text-decoration: underline; }
.rt-alt { display: grid; grid-template-columns: 1fr auto; gap: 2px 10px; padding: 8px 10px; border: 1px solid var(--u-rand-soft, var(--line)); border-radius: 10px; margin-bottom: 6px; cursor: pointer; font-size: 13px; }
.rt-alt.an { border-color: var(--m, var(--cyan)); box-shadow: 0 0 14px color-mix(in srgb, var(--m, var(--cyan)) 25%, transparent); }
.rt-alt b { font-size: 15px; }
.rt-alt small { grid-column: 1 / -1; color: var(--muted); }
.rt-alt .plus { color: #ff9a2a; } .rt-alt .minus { color: #6ee7a0; }
.rt-schalter { display: flex; flex-wrap: wrap; gap: 6px; }
.rt-schalter button { border: 1px solid var(--u-rand-soft, var(--line)); background: transparent; color: var(--text); border-radius: 999px; padding: 5px 11px; font: inherit; font-size: 12px; cursor: pointer; }
.rt-schalter button.an { border-color: var(--m, var(--cyan)); background: color-mix(in srgb, var(--m, var(--cyan)) 18%, transparent); box-shadow: 0 0 10px color-mix(in srgb, var(--m, var(--cyan)) 35%, transparent); }
.rt-profil { width: 100%; height: 86px; display: block; }
.rt-hoehe-txt { display: flex; flex-wrap: wrap; gap: 4px 14px; font-size: 12px; color: var(--muted); margin-top: 4px; }
.rt-hoehe-txt b { color: var(--text); }
.rt-wetter { display: flex; flex-wrap: wrap; gap: 6px; }
.rt-wetter span { padding: 3px 9px; border-radius: 8px; background: rgba(255,255,255,.05); font-size: 12px; }
.rt-wetter span.warn { background: rgba(255,90,74,.15); color: #ffb0a6; }
.rt-wetter span.gut { background: rgba(110,231,160,.12); color: #a8f0c6; }
.rt-frei { color: #6ee7a0; }
.rt-hint { position: fixed; left: 50%; bottom: calc(86px + env(safe-area-inset-bottom)); transform: translateX(-50%); z-index: 90; width: min(440px, calc(100% - 32px)); padding: 12px 14px; border-radius: 14px; border: 1px solid var(--u-rand, var(--cyan)); background: rgba(14,8,3,.95); box-shadow: 0 0 24px color-mix(in srgb, var(--cyan) 30%, transparent); font-size: 13px; display: grid; gap: 8px; }
.rt-hint div { display: flex; gap: 8px; justify-content: flex-end; }
.rt-orte summary { cursor: pointer; color: var(--muted); font-size: 13px; letter-spacing: .04em; }
.rt-ort { display: grid; grid-template-columns: 96px 1fr auto; gap: 8px; align-items: center; margin-top: 10px; }
.rt-check { display: flex; gap: 8px; align-items: flex-start; margin-top: 12px; font-size: 13px; }
.rt-klein { font-size: 11px; margin: 10px 0 0; }
/* ===== v14.10.0 Routen-Design „Navigations-HUD“: Glas, Neon-Kanten, Raster, Karten-HUD ===== */
#routen .rt-box { position: relative; isolation: isolate; border-radius: 20px; padding-top: 14px;
  background:
    radial-gradient(120% 60% at 0% 0%, color-mix(in srgb, var(--cyan) 14%, transparent), transparent 60%),
    radial-gradient(90% 60% at 100% 100%, rgba(46,230,208,.07), transparent 60%),
    linear-gradient(180deg, rgba(14,9,5,.96), rgba(6,4,2,.97));
  border: 1px solid color-mix(in srgb, var(--cyan) 38%, transparent);
  box-shadow: 0 0 0 1px rgba(255,255,255,.03) inset, 0 30px 80px rgba(0,0,0,.6), 0 0 40px color-mix(in srgb, var(--cyan) 14%, transparent); }
#routen .rt-box::before { content: ""; position: absolute; inset: 0; z-index: -1; pointer-events: none; border-radius: inherit; opacity: .5;
  background-image: linear-gradient(color-mix(in srgb, var(--cyan) 7%, transparent) 1px, transparent 1px), linear-gradient(90deg, color-mix(in srgb, var(--cyan) 7%, transparent) 1px, transparent 1px);
  background-size: 28px 28px; -webkit-mask-image: linear-gradient(180deg, #000, transparent 55%); mask-image: linear-gradient(180deg, #000, transparent 55%); }
#routen .rt-box::after { content: ""; position: absolute; left: 18px; right: 18px; top: 0; height: 2px; pointer-events: none; border-radius: 2px;
  background: linear-gradient(90deg, transparent, var(--cyan), #2ee6d0, transparent); box-shadow: 0 0 14px var(--cyan); opacity: .85; }
#routen .sheet-top h2 { font-family: var(--font-head, inherit); font-size: 17px; letter-spacing: .22em; text-transform: uppercase; font-weight: 600;
  background: linear-gradient(90deg, #fff, color-mix(in srgb, var(--cyan) 70%, #fff)); -webkit-background-clip: text; background-clip: text; color: transparent; text-shadow: none; }
.rt-feld { border-radius: 14px; background: linear-gradient(180deg, rgba(255,255,255,.045), rgba(255,255,255,.01)); border-color: rgba(255,255,255,.09); position: relative; }
.rt-feld::after { content: ""; position: absolute; left: 14px; right: 14px; bottom: -1px; height: 1px; background: linear-gradient(90deg, transparent, var(--cyan), transparent); opacity: .35; transition: opacity .25s; }
.rt-feld:focus-within::after { opacity: 1; }
.rt-punkt { box-shadow: 0 0 0 3px rgba(0,0,0,.45), 0 0 14px var(--cyan); }
.rt-zeile select, .rt-zeile input { border-radius: 12px; background: rgba(255,255,255,.04); border-color: rgba(255,255,255,.1); }
.rt-go { border-radius: 12px !important; letter-spacing: .08em; text-transform: uppercase; font-size: 12px !important; padding: 10px 16px !important; }
.rt-status { display: flex; align-items: center; gap: 8px; }
.rt-status::before { content: ""; flex: none; width: 7px; height: 7px; border-radius: 50%; background: #2ee6d0; box-shadow: 0 0 10px #2ee6d0; animation: rt-blink 2.4s ease-in-out infinite; }
.rt-status.fehler::before { background: #ff5a4a; box-shadow: 0 0 10px #ff5a4a; }
@keyframes rt-blink { 50% { opacity: .3; } }
.rt-modus { border-radius: 16px; padding: 14px 16px 12px; overflow: hidden; border-color: rgba(255,255,255,.08);
  background: linear-gradient(160deg, color-mix(in srgb, var(--m) 12%, transparent), rgba(255,255,255,.015) 55%), rgba(8,5,3,.6);
  transition: transform .2s, box-shadow .25s, border-color .25s; }
.rt-modus::before { left: 14px; right: 14px; top: 0; bottom: auto; width: auto; height: 2px; border-radius: 2px; opacity: .45; }
.rt-modus::after { content: ""; position: absolute; right: -30px; top: -30px; width: 90px; height: 90px; border-radius: 50%; background: radial-gradient(circle, color-mix(in srgb, var(--m) 30%, transparent), transparent 70%); opacity: .5; pointer-events: none; }
.rt-modus.an { background: linear-gradient(160deg, color-mix(in srgb, var(--m) 24%, transparent), rgba(255,255,255,.02) 60%), rgba(8,5,3,.7); }
.rt-modus.an::before { opacity: 1; box-shadow: 0 0 16px var(--m); }
.rt-modus.an::after { opacity: 1; }
.rt-m-kopf { letter-spacing: .18em; font-size: 10.5px; }
.rt-m-kopf i { filter: drop-shadow(0 0 6px var(--m)); }
.rt-m-zeit { font-size: 24px; font-variant-numeric: tabular-nums; text-shadow: 0 0 16px color-mix(in srgb, var(--m) 60%, transparent); }
.rt-modus.an .rt-m-zeit { color: #fff; }
/* Karte */
.rt-kartewrap { border-radius: 18px; border-color: color-mix(in srgb, var(--cyan) 30%, transparent); box-shadow: 0 0 0 1px rgba(0,0,0,.6) inset, 0 0 30px color-mix(in srgb, var(--cyan) 10%, transparent); }
.rt-kartewrap::after { content: ""; position: absolute; inset: 0; z-index: 400; pointer-events: none; border-radius: inherit;
  background: radial-gradient(120% 90% at 50% 50%, transparent 60%, rgba(0,0,0,.55)), repeating-linear-gradient(0deg, rgba(255,255,255,.018) 0 1px, transparent 1px 3px); }
.rt-kartewrap.sat::after { background: radial-gradient(120% 90% at 50% 50%, transparent 65%, rgba(0,0,0,.45)); }
.rt-ecke { position: absolute; z-index: 401; width: 18px; height: 18px; pointer-events: none; border: 0 solid var(--cyan); filter: drop-shadow(0 0 4px var(--cyan)); opacity: .9; }
.rt-ecke.e1 { left: 8px; top: 8px; border-left-width: 2px; border-top-width: 2px; border-top-left-radius: 6px; }
.rt-ecke.e2 { right: 8px; top: 8px; border-right-width: 2px; border-top-width: 2px; border-top-right-radius: 6px; }
.rt-ecke.e3 { left: 8px; bottom: 8px; border-left-width: 2px; border-bottom-width: 2px; border-bottom-left-radius: 6px; }
.rt-ecke.e4 { right: 8px; bottom: 8px; border-right-width: 2px; border-bottom-width: 2px; border-bottom-right-radius: 6px; }
.rt-ansicht { position: absolute; left: 14px; top: 14px; z-index: 500; display: flex; padding: 3px; gap: 2px; border-radius: 999px; background: rgba(8,5,3,.82); border: 1px solid color-mix(in srgb, var(--cyan) 35%, transparent); box-shadow: 0 6px 20px rgba(0,0,0,.5); }
.rt-ansicht button { border: 0; background: transparent; color: var(--muted); font: inherit; font-size: 11px; letter-spacing: .12em; text-transform: uppercase; padding: 6px 11px; border-radius: 999px; cursor: pointer; transition: color .2s, background .2s; }
.rt-ansicht button:hover { color: var(--text); }
.rt-ansicht button.an { color: #120800; background: linear-gradient(180deg, color-mix(in srgb, var(--cyan) 85%, #fff), var(--cyan)); box-shadow: 0 0 14px color-mix(in srgb, var(--cyan) 60%, transparent); font-weight: 700; }
.rt-kartenwahl { right: 14px; top: 14px; border-radius: 999px; padding: 7px 12px; font-size: 11px; letter-spacing: .1em; text-transform: uppercase; background: rgba(8,5,3,.82); border-color: color-mix(in srgb, var(--cyan) 35%, transparent); box-shadow: 0 6px 20px rgba(0,0,0,.5); }
.rt-hud { position: absolute; left: 14px; bottom: 14px; z-index: 500; display: flex; gap: 14px; align-items: center; padding: 8px 14px; border-radius: 14px; pointer-events: none;
  background: linear-gradient(180deg, rgba(10,6,3,.88), rgba(6,4,2,.92)); border: 1px solid color-mix(in srgb, var(--m, var(--cyan)) 45%, transparent); box-shadow: 0 0 18px color-mix(in srgb, var(--m, var(--cyan)) 22%, transparent), 0 8px 24px rgba(0,0,0,.5); }
.rt-hud span { display: grid; line-height: 1.15; }
.rt-hud small { font-size: 9px; letter-spacing: .18em; text-transform: uppercase; color: var(--muted); }
.rt-hud b { font-family: var(--font-head, inherit); font-size: 15px; color: #fff; font-variant-numeric: tabular-nums; text-shadow: 0 0 10px color-mix(in srgb, var(--m, var(--cyan)) 70%, transparent); }
.rt-hud .rt-hud-m { font-size: 11px; letter-spacing: .14em; text-transform: uppercase; color: var(--m, var(--cyan)); padding-right: 12px; border-right: 1px solid rgba(255,255,255,.1); }
.rt-kmeld { position: absolute; left: 50%; top: 56px; transform: translateX(-50%); z-index: 510; width: min(420px, calc(100% - 28px)); padding: 10px 14px; border-radius: 12px; font-size: 12.5px; line-height: 1.4;
  background: rgba(30,8,4,.92); border: 1px solid rgba(255,90,74,.6); color: #ffd8d2; box-shadow: 0 0 20px rgba(255,90,74,.25); }
.rt-karte .leaflet-control-zoom { border: 1px solid color-mix(in srgb, var(--cyan) 35%, transparent) !important; border-radius: 12px; overflow: hidden; margin: 0 14px 30px 0 !important; box-shadow: 0 6px 20px rgba(0,0,0,.5) !important; }
.rt-karte .leaflet-control-zoom a { width: 32px; height: 32px; line-height: 30px; background: rgba(8,5,3,.88); color: var(--cyan); }
#rt-gkarte .gm-bundled-control .gmnoprint > div { background: rgba(8,5,3,.88) !important; border: 1px solid color-mix(in srgb, var(--cyan) 35%, transparent) !important; border-radius: 12px !important; }
#rt-gkarte .gm-bundled-control button img { filter: invert(.75) sepia(1) saturate(4) hue-rotate(-12deg); }
.rt-pin { box-shadow: 0 0 0 3px rgba(0,0,0,.55), 0 0 0 7px color-mix(in srgb, var(--cyan) 25%, transparent), 0 0 20px var(--cyan); }
/* Seitenliste */
.rt-karte-info, .rt-vb { border-radius: 16px; border-color: rgba(255,255,255,.08); background: linear-gradient(170deg, rgba(255,255,255,.04), rgba(255,255,255,.01)); position: relative; overflow: hidden; }
.rt-karte-info::before { content: ""; position: absolute; left: 0; top: 14px; bottom: 14px; width: 2px; background: var(--m, var(--cyan)); box-shadow: 0 0 12px var(--m, var(--cyan)); border-radius: 2px; }
.rt-karte-info h3 { font-family: var(--font-head, inherit); font-size: 12px; letter-spacing: .18em; text-transform: uppercase; color: var(--muted); font-weight: 600; }
.rt-gross { font-size: 34px; letter-spacing: .02em; font-variant-numeric: tabular-nums; }
.rt-block { border-top-color: rgba(255,255,255,.07); }
.rt-schalter button { border-color: rgba(255,255,255,.12); background: rgba(255,255,255,.03); }
.rt-sch { border-bottom-color: rgba(255,255,255,.05); border-radius: 8px; }
.rt-sch i { filter: drop-shadow(0 0 5px var(--cyan)); }
.rt-aktionen .chip { border-radius: 999px; }
@media (prefers-reduced-motion: reduce) { .rt-status::before { animation: none; } }
/* v15.5.0 Orte aus Google Maps */
.rt-gorte { margin-top: 14px; padding: 12px; border-radius: 14px; border: 1px solid rgba(255,196,77,.25); background: linear-gradient(170deg, rgba(255,196,77,.06), rgba(255,255,255,.01)); }
.rt-gorte-kopf { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; }
.rt-gorte-kopf b { font-size: 13px; letter-spacing: .04em; }
.rt-gorte-knopf { margin-left: auto; cursor: pointer; }
.rt-gorte a { color: var(--cyan); }
#rt-gorte-suche { width: 100%; margin-top: 10px; background: rgba(255,255,255,.04); color: var(--text); border: 1px solid rgba(255,255,255,.1); border-radius: 10px; padding: 8px 10px; font: inherit; }
.rt-gorte-liste { margin-top: 8px; max-height: 260px; overflow-y: auto; display: flex; flex-direction: column; gap: 4px; }
.rt-go-ort { display: grid; grid-template-columns: 18px 1fr auto auto; gap: 8px; align-items: center; padding: 6px 8px; border-radius: 10px; background: rgba(255,255,255,.025); font-size: 13px; }
.rt-go-ort small { display: block; color: var(--muted); font-size: 11.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.rt-go-ort > span:nth-child(2) { min-width: 0; }
.rt-go-ort button { border: 1px solid rgba(255,255,255,.12); background: transparent; color: var(--text); border-radius: 8px; padding: 4px 9px; font: inherit; font-size: 12px; cursor: pointer; }
.rt-go-ort button[data-gweg] { color: var(--muted); padding: 4px 7px; }
.rt-go-ort button:hover { border-color: var(--cyan); }
.rt-gstern-k { width: 18px; height: 18px; display: grid; place-items: center; font-size: 17px; line-height: 1; color: #ffd76a; text-shadow: 0 0 2px #000, 0 0 2px #000, 0 0 8px rgba(255,200,80,.9); cursor: pointer; }
.rt-gstern { width: 12px; height: 12px; border-radius: 50%; background: #ffc44d; border: 2px solid #120800; box-shadow: 0 0 8px #ffc44d; }
@media (max-width: 900px) {
  #routen .rt-box { border-radius: 20px 20px 0 0; }
  #routen .sheet-top h2 { font-size: 14px; letter-spacing: .12em; }
  .rt-ansicht { left: 10px; top: 10px; }
  .rt-ansicht button { padding: 6px 9px; font-size: 10px; }
  .rt-kartenwahl { right: 10px; top: 10px; }
  .rt-hud { left: 10px; bottom: 10px; gap: 10px; padding: 7px 11px; }
  .rt-hud b { font-size: 13px; }
  .rt-gross { font-size: 28px; }
}
@media (max-width: 900px) {
  .rt-form { grid-template-columns: 1fr; }
  .rt-felder { grid-template-columns: 1fr; }
  .rt-felder { position: relative; gap: 10px; }
  .rt-tausch { position: absolute; right: 54px; top: 50%; transform: translateY(-50%); z-index: 2; height: 30px; width: 30px; border-radius: 50%; background: rgba(14,8,3,.96); }
  .rt-zeile { justify-content: stretch; }
  .rt-zeile > * { flex: 1; }
  .rt-feld input, .rt-zeile select, .rt-zeile input, .rt-ort input { font-size: 16px; }
  .rt-modi { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  .rt-modus { padding: 10px 12px; }
  .rt-m-zeit { font-size: 19px; }
  .rt-haupt { grid-template-columns: 1fr; }
  .rt-kartewrap { min-height: 240px; height: 42vh; }
  .rt-liste { max-height: none; overflow: visible; }
  .rt-ort { grid-template-columns: 1fr auto; }
  .rt-ort span { grid-column: 1 / -1; }
}
`;
  document.head.appendChild(style);

  // ---------- Hilfen ----------
  const uhr = (iso) => new Date(iso).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
  function dauer(sek) {
    const min = Math.max(1, Math.round(sek / 60));
    if (min < 60) return `${min} Min`;
    const h = Math.floor(min / 60), m = min % 60;
    return m ? `${h} Std ${m}` : `${h} Std`;
  }
  const km = (m) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toLocaleString("de-DE", { maximumFractionDigits: m < 10000 ? 1 : 0 })} km`);
  const halt = (n) => String(n || "").replace(/\s*\((?:Berlin|Hamburg|München|Köln)\)$/, "");
  const verspaetung = (min) => (min >= 2 ? ` <span class="rt-spaet">+${min}</span>` : min <= -2 ? "" : "");

  const farbe = (f, std = "#ffc44d") => (/^#[0-9a-f]{6}$/i.test(f || "") ? f : std);

  let aktuell = null, modus = "auto", gewaehlt = 0, autoVar = 0, alleMeldungen = false;

  // ---------- Standort ----------
  const gpsAn = () => ls.get("routen_gps") === "1";
  function letzterStandort(maxAlterMin = 30) {
    try {
      const p = JSON.parse(ls.get("routen_pos") || "null");
      if (p && Date.now() - p.at < maxAlterMin * 60000) return { lat: p.lat, lon: p.lon };
    } catch { /* egal */ }
    return null;
  }
  function holeStandort() {
    return new Promise((ok, nein) => {
      if (!navigator.geolocation) return nein(new Error("Dieses Gerät gibt keinen Standort heraus."));
      navigator.geolocation.getCurrentPosition((pos) => {
        const p = { lat: +pos.coords.latitude.toFixed(5), lon: +pos.coords.longitude.toFixed(5), genau: Math.round(pos.coords.accuracy || 0), at: Date.now() };
        ls.set("routen_pos", JSON.stringify(p));
        if (gpsAn()) senden(p);
        ok(p);
      }, (err) => nein(new Error(err.code === 1 ? "Standort nicht erlaubt. In Safari/Einstellungen den Standort für Friday zulassen." : "Standort gerade nicht verfügbar.")), { enableHighAccuracy: true, timeout: 12000, maximumAge: 120000 });
    });
  }
  // v1.157.0: Solange Friday offen ist, laufend orten und den letzten Punkt an den Mac schicken.
  // So weiß Friday auch über Telegram/Siri, wo Boss gerade ist. Nur wenn auf diesem Gerät erlaubt.
  let beobachter = null, gesendet = null, serverAn = true;
  const geraet = /iPhone/.test(navigator.userAgent) ? "iPhone" : /iPad/.test(navigator.userAgent) ? "iPad" : /Mac/.test(navigator.userAgent) ? "Mac" : "Gerät";
  const abstand = (a, b) => {
    const r = Math.PI / 180, x = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lon - a.lon) * r / 2) ** 2;
    return 12742000 * Math.asin(Math.sqrt(x));
  };
  function senden(p) {
    if (!serverAn) return;
    if (gesendet && Date.now() - gesendet.at < 3 * 60000 && abstand(gesendet, p) < 120) return; // höchstens alle 3 Min, außer man bewegt sich
    gesendet = { lat: p.lat, lon: p.lon, at: Date.now() };
    api("/api/standort", { method: "POST", body: JSON.stringify({ lat: p.lat, lon: p.lon, genau: p.genau, geraet }) })
      .then((r) => r.json()).then((d) => { if (d?.aus) serverAn = false; if (!sheet.classList.contains("hidden")) standortAnzeigen(); }).catch(() => { gesendet = null; });
  }
  function neuePosition(pos) {
    const p = { lat: +pos.coords.latitude.toFixed(5), lon: +pos.coords.longitude.toFixed(5), genau: Math.round(pos.coords.accuracy || 0), at: Date.now() };
    ls.set("routen_pos", JSON.stringify(p));
    senden(p);
  }
  function ortungStarten() {
    if (!gpsAn() || beobachter !== null || !navigator.geolocation || document.visibilityState !== "visible") return;
    beobachter = navigator.geolocation.watchPosition(neuePosition, (err) => {
      if (err.code === 1) { ortungStoppen(); ls.set("routen_gps", "0"); $("rt-gps-an").checked = false; }
    }, { enableHighAccuracy: false, maximumAge: 60000, timeout: 30000 });
  }
  function ortungStoppen() {
    if (beobachter !== null) { try { navigator.geolocation.clearWatch(beobachter); } catch { /* egal */ } }
    beobachter = null;
  }
  document.addEventListener("visibilitychange", () => (document.visibilityState === "visible" ? ortungStarten() : ortungStoppen()));
  setTimeout(() => {
    api("/api/standort").then((r) => r.json()).then((d) => { serverAn = d.an !== false; ortungStarten(); }).catch(ortungStarten);
  }, 3000);

  // Einmalig fragen (pro Gerät), ob Friday den Standort kennen darf – Boss wollte das ausdrücklich.
  function standortFragen() {
    if (gpsAn() || ls.get("routen_gps") === "0" || ls.get("routen_gps_gefragt") || !navigator.geolocation) return;
    ls.set("routen_gps_gefragt", "1");
    const h = document.createElement("div");
    h.className = "rt-hint panel"; h.setAttribute("role", "dialog");
    h.innerHTML = `<span>📍 Soll Friday wissen, wo du bist? Dann rechnet „Wie lange brauche ich nach Hause?“ ab deinem aktuellen Ort. Der Standort bleibt auf deinem Mac.</span><div><button type="button" class="ghost small" data-n>Später</button><button type="button" class="chip primary" data-j>Erlauben</button></div>`;
    document.body.appendChild(h);
    h.querySelector("[data-n]").onclick = () => h.remove();
    h.querySelector("[data-j]").onclick = async () => {
      h.remove();
      try { const p = await holeStandort(); ls.set("routen_gps", "1"); serverAn = true; await api("/api/standort", { method: "POST", body: JSON.stringify({ an: true }) }).catch(() => {}); gesendet = null; senden(p); ortungStarten(); F.say?.("Alles klar, Boss. Ich weiß jetzt, wo du bist."); }
      catch (err) { F.say?.(err.message); }
    };
  }
  setTimeout(standortFragen, 9000);

  function vorMin(at) {
    const min = Math.round((Date.now() - at) / 60000);
    return min < 2 ? "gerade eben" : min < 60 ? `vor ${min} Min` : min < 48 * 60 ? `vor ${Math.round(min / 60)} Std` : `vor ${Math.round(min / 1440)} Tagen`;
  }
  async function standortAnzeigen() {
    const box = $("rt-standort");
    if (!box) return;
    try {
      const d = await (await api("/api/standort")).json();
      serverAn = d.an !== false;
      const p = d.pos;
      const teile_ = [];
      if (!d.an) teile_.push("Friday merkt sich gerade keinen Standort.");
      else if (p) teile_.push(`${beobachter !== null && Date.now() - p.at < 5 * 60000 ? '<span class="live">● live</span> ' : ""}Zuletzt ${esc(vorMin(p.at))}${p.ort ? ` in <b>${esc(p.ort)}</b>` : ""} · ${p.quelle === "kurzbefehl" ? "Kurzbefehl" : esc(p.geraet || "App")}${p.genau ? ` · ±${p.genau} m` : ""}`);
      else teile_.push("Noch kein Standort gemerkt.");
      box.innerHTML = `<span>${teile_.join("")}</span>${p ? '<button type="button" class="ghost small chip" id="rt-st-weg">Vergessen</button>' : ""}<button type="button" class="ghost small chip" id="rt-st-schalter">${d.an ? "Ganz ausschalten" : "Wieder einschalten"}</button>`;
      $("rt-st-weg")?.addEventListener("click", async () => { await api("/api/standort/vergessen", { method: "POST", body: "{}" }); gesendet = null; standortAnzeigen(); });
      $("rt-st-schalter")?.addEventListener("click", async () => {
        await api("/api/standort", { method: "POST", body: JSON.stringify({ an: !d.an }) });
        serverAn = !d.an; gesendet = null;
        if (!serverAn) { ortungStoppen(); ls.set("routen_gps", "0"); $("rt-gps-an").checked = false; $("rt-gps").classList.remove("an"); }
        standortAnzeigen();
      });
    } catch { box.textContent = ""; }
    const u = $("rt-kb-url"); if (u) u.textContent = `${location.origin}/api/standort/kurzbefehl`;
  }

  // ---------- Karte ----------
  let karte = null, ebenen = null, leafletLaden = null;
  function ladeLeaflet() {
    if (window.L?.map) return Promise.resolve();
    leafletLaden ??= (async () => {
      if (!document.getElementById("leaflet-css")) {
        const l = document.createElement("link"); l.id = "leaflet-css"; l.rel = "stylesheet";
        l.href = "https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css"; document.head.append(l);
      }
      const m = await import("https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet-src.esm.js");
      window.L = window.L?.map ? window.L : m;
    })().catch((e) => { leafletLaden = null; throw e; });
    return leafletLaden;
  }
  // ---------- Google-Karte (wenn in Verbindungen eingerichtet) ----------
  let gInfo = null, gLaden = null, gKarte = null, gTeile = [], gVerkehr = null;
  let kartenArt = ls.get("routen_karte") || "google";
  async function googleInfo() {
    if (gInfo) return gInfo;
    try { gInfo = await (await api("/api/routen/googlekarte")).json(); } catch { gInfo = { an: false }; }
    return gInfo;
  }
  function ladeGoogle(key) {
    if (window.google?.maps?.Map) return Promise.resolve();
    gLaden ??= new Promise((ok, nein) => {
      window.__fridayGoogleBereit = () => ok();
      // v14.10.0: Google meldet Schlüssel-Probleme oft erst später (z. B. beim Wechsel auf Satellit) –
      // dann nicht Googles graue Fehlerseite stehen lassen, sondern auf die Friday-Karte umschalten.
      window.gm_authFailure = () => { if (gKarte) googleKaputt(); else { gInfo = { an: false, fehler: true }; kartenMeldung(G_FEHLER, 14000); } nein(new Error(G_FEHLER)); };
      const sc = document.createElement("script");
      sc.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&v=weekly&language=de&region=DE&loading=async&callback=__fridayGoogleBereit`;
      sc.async = true; sc.onerror = () => nein(new Error("Google-Karte nicht ladbar."));
      document.head.appendChild(sc);
    }).catch((e) => { gLaden = null; throw e; });
    return gLaden;
  }
  const G_FEHLER = "Google hat die Karte abgelehnt (API-Schlüssel: „Maps JavaScript API“ in der Google Cloud Console aktivieren). Ich zeige dir die Friday-Karte – Satellit geht da auch.";
  // v15.6.1: Kevin möchte Satellit als Standard. Einmalig umstellen (Merker routen_sat_standard),
  // danach bleibt jede eigene Wahl gemerkt.
  if (!ls.get("routen_sat_standard")) { ls.set("routen_ansicht", "satellit"); ls.set("routen_sat_standard", "1"); }
  let ansicht = ["karte", "satellit", "hybrid"].includes(ls.get("routen_ansicht")) ? ls.get("routen_ansicht") : "satellit";
  let meldTimer = null;
  function kartenMeldung(text, ms = 9000) {
    const el = $("rt-kmeld"); if (!el) return;
    el.textContent = text; el.classList.toggle("hidden", !text);
    clearTimeout(meldTimer); if (text) meldTimer = setTimeout(() => el.classList.add("hidden"), ms);
  }
  function googleKaputt(text = G_FEHLER) {
    gInfo = { an: false, fehler: true };
    kartenArt = "friday";
    $("rt-gkarte")?.classList.add("hidden"); $("rt-karte")?.classList.remove("hidden"); $("rt-kartenwahl")?.classList.add("hidden");
    kartenMeldung(text, 14000);
    if (aktuell) karteZeichnen();
  }
  const G_TYP = { karte: "roadmap", satellit: "satellite", hybrid: "hybrid" };
  const G_STIL = [
    { elementType: "geometry", stylers: [{ color: "#120b06" }] },
    { elementType: "labels.text.fill", stylers: [{ color: "#c9a88a" }] },
    { elementType: "labels.text.stroke", stylers: [{ color: "#0b0603" }] },
    { featureType: "road", elementType: "geometry", stylers: [{ color: "#2a1a0e" }] },
    { featureType: "road.highway", elementType: "geometry", stylers: [{ color: "#4a2a10" }] },
    { featureType: "water", elementType: "geometry", stylers: [{ color: "#06101a" }] },
    { featureType: "poi", stylers: [{ visibility: "off" }] },
    { featureType: "transit", elementType: "geometry", stylers: [{ color: "#24170c" }] },
  ];
  async function googleZeichnen() {
    const info = await googleInfo();
    const wahl = $("rt-kartenwahl");
    wahl.classList.toggle("hidden", !info.an);
    const nutzen = info.an && kartenArt === "google";
    wahl.textContent = nutzen ? "Friday-Karte" : "Google-Karte";
    $("rt-gkarte").classList.toggle("hidden", !nutzen);
    $("rt-karte").classList.toggle("hidden", nutzen);
    $("rt-ansicht").classList.toggle("hidden", !aktuell);
    if (!nutzen || !aktuell) return nutzen;
    try { await ladeGoogle(info.key); } catch (err) { $("rt-status").textContent = err.message === G_FEHLER ? "Google-Karte abgelehnt – die Friday-Karte ist aktiv." : err.message; kartenArt = "friday"; $("rt-gkarte").classList.add("hidden"); $("rt-karte").classList.remove("hidden"); wahl.classList.add("hidden"); return false; }
    const g = window.google.maps;
    if (!gKarte) {
      gKarte = new g.Map($("rt-gkarte"), { styles: G_STIL, disableDefaultUI: true, zoomControl: true, zoomControlOptions: { position: g.ControlPosition.RIGHT_BOTTOM }, mapTypeControl: false, gestureHandling: "greedy", backgroundColor: "#0b0603", tilt: 0 });
      gVerkehr = new g.TrafficLayer();
      // Googles eigene Fehlerseite („Ups, ein Fehler …“) erkennen und abfangen
      new MutationObserver((_, mo) => { if ($("rt-gkarte").querySelector(".gm-err-container, .gm-err-message")) { mo.disconnect(); googleKaputt(); } })
        .observe($("rt-gkarte"), { childList: true, subtree: true });
    }
    gKarte.setMapTypeId(G_TYP[ansicht]);
    gTeile.forEach((x) => x.setMap(null)); gTeile = [];
    const d = aktuell, grenzen = new g.LatLngBounds();
    const pfad = (pts) => pts.map(([la, lo]) => { const p = { lat: la, lng: lo }; grenzen.extend(p); return p; });
    const linie = (pts, farbe, gewicht = 5, gestrichelt = false) => {
      if (!pts?.length) return;
      const path = pfad(pts);
      if (gestrichelt) gTeile.push(new g.Polyline({ map: gKarte, path, strokeOpacity: 0, icons: [{ icon: { path: "M 0,-1 0,1", strokeOpacity: 0.9, strokeColor: farbe, scale: 2 }, offset: "0", repeat: "10px" }] }));
      else {
        gTeile.push(new g.Polyline({ map: gKarte, path, strokeColor: farbe, strokeOpacity: 0.25, strokeWeight: gewicht + 8 }));
        gTeile.push(new g.Polyline({ map: gKarte, path, strokeColor: farbe, strokeOpacity: 0.95, strokeWeight: gewicht }));
      }
    };
    const m = MODI.find((x) => x.id === modus);
    if (modus === "oepnv") {
      const v = d.oepnv.verbindungen?.[gewaehlt];
      for (const a of v?.abschnitte || []) linie(a.punkte, a.fuss ? "#e8dccd" : farbe(a.farbe, m.farbe), a.fuss ? 3 : 5, a.fuss);
      gVerkehr.setMap(null);
    } else {
      const r = d[modus];
      linie(r?.linie, m.farbe);
      for (const st of r?.stau || []) linie(r.linie.slice(st.von, st.bis + 1), st.tempo === "stau" ? "#ff3b30" : "#ffb020", 6);
      if (modus === "auto") for (const x of r?.meldungen || []) {
        if (Number.isFinite(x.lat)) gTeile.push(new g.Marker({ map: gKarte, position: { lat: x.lat, lng: x.lon }, title: `${x.strasse} ${x.art === "stau" ? x.stauArt : x.art}${x.verz ? ` +${x.verz} Min` : ""}`, icon: { path: g.SymbolPath.CIRCLE, scale: x.art === "baustelle" ? 5 : 7, fillColor: x.art === "baustelle" ? "#ff9a2a" : "#ff3b30", fillOpacity: 1, strokeColor: "#000", strokeWeight: 2 } }));
      }
      gVerkehr.setMap(modus === "auto" ? gKarte : null);
    }
    for (const o of gOrte.filter((x) => x.lat != null).slice(0, 400)) {
      const mk = new g.Marker({ map: gKarte, position: { lat: o.lat, lng: o.lon }, title: `⭐ ${o.name}`, icon: { path: "M 0,-10 2.9,-3.1 10,-3.1 4.3,1.2 6.5,8.1 0,3.9 -6.5,8.1 -4.3,1.2 -10,-3.1 -2.9,-3.1 Z", scale: 0.8, fillColor: "#ffd76a", fillOpacity: 1, strokeColor: "#120800", strokeWeight: 2 } });
      mk.addListener("click", () => routeZu(o.name)); gTeile.push(mk);
    }
    const pin = (p, txt, hell) => gTeile.push(new g.Marker({ map: gKarte, position: { lat: p.lat, lng: p.lon }, title: p.label || p.name, label: { text: txt, color: "#120800", fontWeight: "700" }, icon: { path: g.SymbolPath.CIRCLE, scale: 13, fillColor: hell ? "#fff3e6" : "#ff8a2a", fillOpacity: 1, strokeColor: "#000", strokeWeight: 2 } }));
    pin(d.von, "A"); pin(d.nach, "B", true);
    grenzen.extend({ lat: d.von.lat, lng: d.von.lon }); grenzen.extend({ lat: d.nach.lat, lng: d.nach.lon });
    setTimeout(() => gKarte.fitBounds(grenzen, 40), 40);
    return true;
  }
  function zuPunkt(lat, lon) {
    if (gKarte && kartenArt === "google" && !$("rt-gkarte").classList.contains("hidden")) { gKarte.panTo({ lat, lng: lon }); gKarte.setZoom(17); }
    else if (karte) karte.setView([lat, lon], 17);
  }

  // v14.10.0: Friday-Karte mit eigener Satelliten-Ansicht (Esri World Imagery, ohne Schlüssel)
  let basis = null, basisArt = null;
  function basisSetzen() {
    const L = window.L;
    if (!karte || basisArt === ansicht) return;
    basisArt = ansicht; basis.clearLayers();
    // v15.3.1: CARTO verlangt seit Ende 2026 einen Schlüssel („API KEY REQUIRED“ auf jeder Kachel) →
    // dunkle Karte jetzt von Esri (Dark Gray Canvas), ohne Schlüssel.
    const esri = (pfad, opt = {}) => L.tileLayer(`https://server.arcgisonline.com/ArcGIS/rest/services/${pfad}/MapServer/tile/{z}/{y}/{x}`, { maxZoom: 19, ...opt });
    if (ansicht === "karte") {
      basis.addLayer(esri("Canvas/World_Dark_Gray_Base", { maxNativeZoom: 16, attribution: "Karte © Esri, HERE, Garmin, © OpenStreetMap" }));
      basis.addLayer(esri("Canvas/World_Dark_Gray_Reference", { maxNativeZoom: 16 }));
      return;
    }
    let ok = 0, kaputt = 0;
    const sat = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", { maxZoom: 19, maxNativeZoom: 18, attribution: "Bilder © Esri, Maxar, Earthstar Geographics" });
    sat.on("tileload", () => { ok++; });
    sat.on("tileerror", () => {
      if (++kaputt >= 6 && ok === 0 && basisArt !== "karte") {
        kartenMeldung("Das Satellitenbild ist gerade nicht erreichbar – ich zeige die normale Karte.");
        ansicht = "karte"; ansichtKnoepfe(); basisSetzen();
      }
    });
    basis.addLayer(sat);
    if (ansicht === "hybrid") basis.addLayer(esri("Reference/World_Boundaries_and_Places", { opacity: 0.9 }));
  }
  function ansichtKnoepfe() {
    $("rt-ansicht")?.querySelectorAll("[data-ansicht]").forEach((b) => b.classList.toggle("an", b.dataset.ansicht === ansicht));
    document.querySelector("#routen .rt-kartewrap")?.classList.toggle("sat", ansicht !== "karte");
  }

  // Kleine HUD-Anzeige auf der Karte: Zeit, Strecke, Ankunft
  function hudZeigen() {
    const el = $("rt-hud"); if (!el) return;
    const d = aktuell, m = MODI.find((x) => x.id === modus);
    let zeit = null, weg = null, an = null;
    if (d && modus === "oepnv") { const v = d.oepnv?.verbindungen?.[gewaehlt]; if (v) { zeit = v.dauer; an = new Date(v.an).getTime(); } }
    else if (d) { const r = d[modus]; if (r?.dauer) { zeit = r.dauer; weg = r.distanz; an = Date.now() + r.dauer * 1000; } }
    el.classList.toggle("hidden", !zeit);
    if (!zeit) return;
    el.style.setProperty("--m", m.farbe);
    el.innerHTML = `<span class="rt-hud-m">${m.icon} ${esc(m.name)}</span><span><small>Dauer</small><b>${esc(dauer(zeit))}</b></span>${weg ? `<span><small>Strecke</small><b>${esc(km(weg))}</b></span>` : ""}${an ? `<span><small>Ankunft</small><b>${esc(uhr(an))}</b></span>` : ""}`;
  }

  async function karteZeichnen() {
    ansichtKnoepfe();
    hudZeigen();
    if (await googleZeichnen()) return;
    const box = $("rt-karte");
    if (!aktuell) { box.innerHTML = '<div class="rt-karte-leer">Hier erscheint die Route.</div>'; return; }
    try { await ladeLeaflet(); } catch { box.innerHTML = '<div class="rt-karte-leer">Karte gerade nicht ladbar – die Zeiten stimmen trotzdem.</div>'; return; }
    const L = window.L;
    if (!karte) {
      box.innerHTML = "";
      karte = L.map(box, { zoomControl: false, attributionControl: true });
      L.control.zoom({ position: "bottomright" }).addTo(karte);
      basis = L.layerGroup().addTo(karte);
      ebenen = L.layerGroup().addTo(karte);
    }
    basisSetzen();
    ebenen.clearLayers();
    const d = aktuell;
    const grenzen = L.latLngBounds([[d.von.lat, d.von.lon], [d.nach.lat, d.nach.lon]]);
    const linie = (pts, farbe, opt = {}) => {
      if (!pts?.length) return;
      if (!opt.dashArray) L.polyline(pts, { color: farbe, weight: (opt.weight || 5) + 8, opacity: 0.18, interactive: false }).addTo(ebenen); // Glow
      L.polyline(pts, { color: farbe, weight: opt.weight || 5, opacity: opt.opacity ?? 0.95, dashArray: opt.dashArray, lineCap: "round" }).addTo(ebenen);
      pts.forEach((p) => grenzen.extend(p));
    };
    // Erst die anderen Wege blass, dann der gewählte leuchtend
    for (const m of MODI) {
      if (m.id === modus || m.id === "oepnv") continue;
      const r = d[m.id];
      if (r?.linie?.length) L.polyline(r.linie, { color: m.farbe, weight: 3, opacity: 0.28, interactive: false }).addTo(ebenen);
    }
    const m = MODI.find((x) => x.id === modus);
    if (modus === "oepnv") {
      const v = d.oepnv.verbindungen?.[gewaehlt];
      for (const a of v?.abschnitte || []) {
        if (a.fuss) linie(a.punkte, "#e8dccd", { weight: 3, dashArray: "2 8", opacity: 0.8 });
        else linie(a.punkte, farbe(a.farbe, m.farbe), { weight: 5 });
      }
      for (const a of (v?.abschnitte || []).filter((x) => !x.fuss)) {
        const p = a.punkte?.[0];
        if (p) L.circleMarker(p, { radius: 5, color: "#0b0603", weight: 2, fillColor: "#ffc44d", fillOpacity: 1 }).bindTooltip(`${a.linie} · ${uhr(a.ab)} ${halt(a.von)}`).addTo(ebenen);
      }
    } else {
      const r = d[modus];
      if (modus === "auto") {
        for (const x of [d.autoHaupt, ...(d.autoAlternativen || [])]) if (x && x !== r && x.linie?.length) L.polyline(x.linie, { color: "#4f8fff", weight: 3, opacity: 0.55, dashArray: "6 8", interactive: false }).addTo(ebenen);
        for (const x of r?.meldungen || []) {
          if (!Number.isFinite(x.lat)) continue;
          L.circleMarker([x.lat, x.lon], { radius: x.art === "baustelle" ? 5 : 7, color: "#0b0603", weight: 2, fillColor: x.art === "baustelle" ? "#ff9a2a" : "#ff3b30", fillOpacity: 1 })
            .bindTooltip(`${x.icon} ${esc(x.strasse)} ${esc(x.art === "stau" ? x.stauArt : x.art)}${x.verz ? ` +${x.verz} Min` : ""}`).addTo(ebenen);
        }
      }
      linie(r?.linie, m.farbe);
      // Stau-Stellen (nur mit Google): rot = Stau, gelb = zäh
      for (const st of r?.stau || []) {
        const teil = r.linie.slice(st.von, st.bis + 1);
        if (teil.length > 1) L.polyline(teil, { color: st.tempo === "stau" ? "#ff3b30" : "#ffb020", weight: 6, opacity: 0.95, lineCap: "round" }).bindTooltip(st.tempo === "stau" ? "Stau" : "Zäher Verkehr").addTo(ebenen);
      }
    }
    for (const o of gOrte.filter((x) => x.lat != null).slice(0, 600)) {
      L.marker([o.lat, o.lon], { icon: L.divIcon({ className: "", html: '<div class="rt-gstern-k">★</div>', iconSize: [18, 18], iconAnchor: [9, 9] }) })
        .bindTooltip(`⭐ ${esc(o.name)}`).on("click", () => routeZu(o.name)).addTo(ebenen);
    }
    const pin = (p, txt, b) => L.marker([p.lat, p.lon], { icon: L.divIcon({ className: "", html: `<div class="rt-pin${b ? " b" : ""}">${txt}</div>`, iconSize: [26, 26], iconAnchor: [13, 13] }) }).bindTooltip(esc(p.label || p.name)).addTo(ebenen);
    pin(d.von, "A"); pin(d.nach, "B", true);
    setTimeout(() => { karte.invalidateSize(); karte.fitBounds(grenzen, { padding: [30, 30], maxZoom: 16 }); }, 40);
  }

  // ---------- Anzeige ----------
  function kacheln() {
    const d = aktuell;
    $("rt-modi").innerHTML = MODI.map((m) => {
      let zeit = "–", sub = "", aus = false;
      if (!d) { sub = m.id === "oepnv" ? "Abfahrten & Gleise" : "Fahrzeit"; }
      else if (m.id === "oepnv") {
        const v = d.oepnv.verbindungen?.find((x) => !x.ausfall) || d.oepnv.verbindungen?.[0];
        if (v) { zeit = dauer(v.dauer); sub = `ab ${uhr(v.erste?.ab || v.ab)} · ${v.umstiege === 0 ? "direkt" : `${v.umstiege}× umst.`}`; }
        else { aus = true; sub = d.oepnv.zuNah ? "zu nah" : d.oepnv.fehler ? "gerade nicht erreichbar" : "keine Verbindung"; }
      } else {
        const r = d[m.id];
        if (r?.dauer) {
          zeit = dauer(r.dauer);
          const stau = r.verkehr ? Math.round((r.dauer - (r.dauerOhneStau || r.dauer)) / 60) : 0;
          sub = `${km(r.distanz)} · an ${uhr(Date.now() + r.dauer * 1000)}${stau >= 3 ? ` · +${stau} Stau` : r.verkehr ? " · frei" : ""}`;
          if (m.id === "auto") {
            const n = (r.meldungen || []).filter((x) => x.art !== "baustelle").length;
            if (n) sub += ` · ⚠ ${n}`;
            else if (r.autobahnen?.length) sub += ` · ${r.autobahnen.slice(0, 2).map((a) => a.ref).join(", ")}`;
          }
          if (m.id === "rad" && r.hoehe?.hoch >= 30) sub += ` · ↗ ${r.hoehe.hoch} hm`;
        }
        else { aus = true; sub = r?.zuWeit ? "zu weit" : "nicht berechnet"; }
      }
      return `<button type="button" class="rt-modus${m.id === modus ? " an" : ""}${aus ? " aus" : ""}" data-modus="${m.id}" style="--m:${m.farbe}">
        <span class="rt-m-kopf"><i>${m.icon}</i>${m.name}</span><span class="rt-m-zeit">${zeit}</span><span class="rt-m-sub">${esc(sub)}</span></button>`;
    }).join("");
  }

  function linienChips(v) {
    const out = [];
    v.abschnitte.forEach((a, i) => {
      if (a.fuss) { if (a.dauer >= 120 || i === 0) out.push(`<span class="rt-chip fuss">🚶 ${Math.round(a.dauer / 60)}′</span>`); }
      else out.push(`<span class="rt-chip" style="--lc:${farbe(a.farbe)}">${a.icon} ${esc(a.linie)}</span>`);
    });
    return out.join('<span class="rt-pfeil">›</span>');
  }

  function wegListe(v) {
    const zeilen = [];
    for (const a of v.abschnitte) {
      const lc = a.fuss ? "" : `--lc:${farbe(a.farbe)}`;
      const gleis = a.gleisAb ? ` · ${/^\d/.test(a.gleisAb) ? "Gleis " : ""}${esc(a.gleisAb)}` : "";
      if (a.fuss) {
        zeilen.push(`<div class="rt-schritt fuss"><span class="t">${uhr(a.ab)}</span><span class="s"></span><span class="i">🚶 ${Math.max(1, Math.round(a.dauer / 60))} Min zu Fuß${a.distanz ? ` (${km(a.distanz)})` : ""}<small>bis ${esc(halt(a.nach))}</small></span></div>`);
      } else {
        zeilen.push(`<div class="rt-schritt" style="${lc}"><span class="t">${uhr(a.ab)}${verspaetung(a.verspaetungAb)}</span><span class="s"></span><span class="i"><b>${esc(halt(a.von))}</b>${gleis}<small>${a.icon} ${esc(a.linie)}${a.richtung ? ` → ${esc(a.richtung)}` : ""}${a.halte ? ` · ${a.halte} Halte` : ""}${a.reservierung ? " · Reservierung nötig" : ""}${a.ausfall ? ' · <span class="rt-spaet">fällt aus</span>' : ""}</small></span></div>`);
        zeilen.push(`<div class="rt-schritt" style="${lc}"><span class="t">${uhr(a.an)}${verspaetung(a.verspaetungAn)}</span><span class="s"></span><span class="i"><b>${esc(halt(a.nach))}</b>${a.gleisAn ? ` · ${/^\d/.test(a.gleisAn) ? "Gleis " : ""}${esc(a.gleisAn)}` : ""}</span></div>`);
      }
    }
    zeilen.push(`<div class="rt-schritt fuss"><span class="t">${uhr(v.an)}</span><span class="s"></span><span class="i"><b>🏁 ${esc(aktuell.nach.name)}</b></span></div>`);
    return zeilen.join("");
  }

  function liste() {
    const d = aktuell, box = $("rt-liste");
    if (!d) { box.innerHTML = ""; return; }
    const m = MODI.find((x) => x.id === modus);
    if (modus === "oepnv") {
      const vs = d.oepnv.verbindungen || [];
      if (!vs.length) {
        box.innerHTML = `<div class="rt-karte-info"><h3>🚆 Bahn &amp; Bus</h3><p class="muted">${d.oepnv.zuNah ? "Das Ziel ist so nah, dass sich Bahn und Bus nicht lohnen." : d.oepnv.fehler ? "Der Fahrplan-Dienst antwortet gerade nicht. Versuch es gleich noch mal." : "Für diese Strecke habe ich keine Verbindung gefunden."}</p></div>`;
        return;
      }
      box.innerHTML = vs.map((v, i) => {
        const e = v.erste;
        const ab = e?.ab || v.ab;
        const status = e?.verspaetung >= 2 ? `<span class="rt-spaet">+${e.verspaetung} Min</span>` : v.abschnitte.some((a) => a.echtzeit) ? '<span class="rt-puenktlich">pünktlich</span>' : "";
        return `<div class="rt-vb${i === gewaehlt ? " an offen" : ""}${v.ausfall ? " ausfall" : ""}" data-vb="${i}" role="button" tabindex="0">
          <div class="rt-vb-kopf">
            <span class="rt-vb-zeit">${uhr(ab)}<small>→ ${uhr(v.an)}</small></span>
            <span class="muted" style="font-size:12px">${status}${v.ausfall ? ' <span class="rt-spaet">Ausfall</span>' : ""}</span>
            <span class="rt-vb-dauer"><b>${dauer(v.dauer)}</b>${v.umstiege === 0 ? "direkt" : `${v.umstiege}× umsteigen`}</span>
            <div class="rt-linien">${linienChips(v)}</div>
            ${e?.von ? `<div class="rt-vb-ab">ab ${esc(halt(e.von))}${e.gleis ? ` · ${/^\d/.test(e.gleis) ? "Gleis " : ""}${esc(e.gleis)}` : ""}</div>` : ""}
          </div>
          <div class="rt-weg">${wegListe(v)}</div>
        </div>`;
      }).join("") + `<button type="button" class="chip" id="rt-spaeter">Spätere Verbindungen</button>`;
      return;
    }
    const r = d[modus];
    if (!r?.dauer) {
      box.innerHTML = `<div class="rt-karte-info" style="--m:${m.farbe}"><h3>${m.icon} ${m.name}</h3><p class="muted">${r?.zuWeit ? `Zu weit – Luftlinie ${km(d.luftlinie)}.` : "Diese Strecke konnte ich gerade nicht berechnen."}</p></div>`;
      return;
    }
    const an = Date.now() + r.dauer * 1000;
    box.innerHTML = `<div class="rt-karte-info" style="--m:${m.farbe}">
      <h3>${m.icon} ${modus === "rad" && r.radName && r.radTyp !== "trekking" ? esc(r.radName) : m.name}${modus === "auto" && d.vermeiden?.autobahn && r.vermeiden?.autobahn ? " · ohne Autobahn" : ""}</h3>
      <div class="rt-gross">${dauer(r.dauer)}</div>
      <p>${km(r.distanz)} · Ankunft ca. <b>${uhr(an)} Uhr</b>, wenn du jetzt losfährst.</p>
      ${r.ueber ? `<p>über <b>${esc(r.ueber)}</b></p>` : ""}
      ${verkehrZeile(r)}
      ${modus === "auto" ? autoExtras(d, r) : ""}
      ${modus === "rad" ? radExtras(d, r) : ""}
      <p class="muted rt-klein">Von <b>${esc(d.von.label || d.von.name)}</b>${d.von.standortAlter ? ` (Standort ${esc(vorMin(Date.now() - d.von.standortAlter * 60000))})` : ""}<br>nach <b>${esc(d.nach.label || d.nach.name)}</b></p>
      ${modus === "auto" && !r.verkehr ? `<p class="muted rt-klein">Ohne aktuelle Stau-Infos${r.googleFehler ? ` (Google: ${esc(r.googleFehler)})` : ". Mit Google Maps (Werkzeug-Menü → Verbindungen) rechnet Friday mit Live-Verkehr"}.</p>` : ""}
      ${r.schritte?.length ? `<div class="rt-schritte">${r.schritte.map((x) => `<div class="rt-sch"${x.lat ? ` data-lat="${x.lat}" data-lon="${x.lon}"` : ""}><i>${esc(x.icon)}</i><span>${esc(x.text)}</span><small>${x.distanz ? km(x.distanz) : ""}</small></div>`).join("")}<div class="rt-sch"><i>🏁</i><span>Ziel: ${esc(d.nach.label || d.nach.name)}</span><small></small></div></div>` : ""}
      <p class="muted rt-klein">Weg: ${esc(r.quelle || "OpenStreetMap")}${Array.isArray(r.meldungen) ? " · Staus &amp; Baustellen: Autobahn GmbH des Bundes" : ""}${r.hoehe ? " · Höhen: Valhalla" : ""}${r.wetter ? " · Wetter: Open-Meteo" : ""}</p>
    </div>`;
  }

  // ---------- v14.2.0: Autobahn ----------
  function autoExtras(d, r) {
    const out = [];
    const ab = r.autobahnen || [];
    const v = d.vermeiden || {};
    if (ab.length) {
      const anteil = Number.isFinite(r.autobahnAnteil) && r.autobahnAnteil > 0 ? Math.round(r.autobahnAnteil * 100) : null;
      out.push(`<div class="rt-block"><h4>🛣 Autobahnen auf deinem Weg</h4><div class="rt-schilder">${ab.map((a) => `<span class="rt-schild">${esc(a.ref)}${a.km ? `<small>${esc(String(a.km).replace(".", ","))} km</small>` : ""}</span>`).join("")}</div>
        ${anteil != null ? `<div class="rt-anteil"><i style="width:${anteil}%"></i></div><div class="rt-anteil-txt">${anteil} % der Strecke auf der Autobahn</div>` : ""}</div>`);
    } else if (r.dauer) {
      out.push(`<div class="rt-block"><h4>🛣 Autobahn</h4><p class="muted rt-klein" style="margin:0">${v.autobahn ? "Diese Strecke fährt ganz ohne Autobahn." : "Auf dieser Strecke fährst du keine Autobahn."}</p></div>`);
    }
    if (Array.isArray(r.meldungen) && ab.length) {
      const ms = r.meldungen;
      const wichtig = ms.filter((m) => m.art !== "baustelle"), bau = ms.filter((m) => m.art === "baustelle");
      const zeig = alleMeldungen ? ms : [...wichtig, ...bau.slice(0, 3)].sort((a, b) => a.anteil - b.anteil);
      const kopf = wichtig.length ? `⚠ Auf deiner Strecke${r.meldungVerz ? ` · zusammen +${r.meldungVerz} Min` : ""}` : "✅ Keine Staus gemeldet";
      out.push(`<div class="rt-block"><h4>${kopf}</h4>${zeig.map((m) => `<div class="rt-meld ${m.art}" style="--mc:${m.art === "baustelle" ? "#ff9a2a" : "#ff4a3a"}" data-lat="${m.lat}" data-lon="${m.lon}"><span>${m.icon}</span><span><b>${esc(m.strasse)}</b> ${esc(m.art === "stau" ? m.stauArt : m.art === "sperrung" ? "Sperrung" : "Baustelle")} ${esc(m.abschnitt || "")}</span><em>${m.verz ? `+${m.verz} Min` : m.gesperrt ? "gesperrt" : m.tempo ? `max. ${m.tempo}` : ""}</em><small>${esc([m.richtung, m.laengeKm ? `${String(m.laengeKm).replace(".", ",")} km lang` : "", m.text].filter(Boolean).join(" · "))}</small></div>`).join("")}
        ${!alleMeldungen && bau.length > 3 ? `<button type="button" class="rt-meld-mehr" id="rt-meld-alle">Alle ${bau.length} Baustellen zeigen</button>` : ""}
        ${!ms.length ? '<p class="muted rt-klein" style="margin:0">Die Autobahn GmbH meldet auf deinem Weg gerade weder Stau noch Baustelle.</p>' : ""}</div>`);
    }
    const alts = d.autoAlternativen || [];
    if (alts.length) {
      const haupt = d.autoHaupt || r;
      const karten = [haupt, ...alts].map((x, i) => {
        const diff = Math.round((x.dauer - haupt.dauer) / 60);
        const name = i === 0 ? (v.autobahn ? "Ohne Autobahn" : v.maut ? "Ohne Maut" : v.faehre ? "Ohne Fähre" : "Schnellste Strecke") : x.name;
        return `<div class="rt-alt${i === autoVar ? " an" : ""}" data-alt="${i}" role="button" tabindex="0"><span>${esc(name)}</span><b>${dauer(x.dauer)}</b><small>${km(x.distanz)}${x.ueber ? ` · über ${esc(x.ueber)}` : ""}${i ? ` · <span class="${diff > 0 ? "plus" : "minus"}">${diff > 0 ? "+" : "−"}${dauer(Math.abs(diff) * 60)}</span>` : ""}</small></div>`;
      }).join("");
      out.push(`<div class="rt-block"><h4>🔀 Strecken im Vergleich</h4>${karten}</div>`);
    }
    out.push(`<div class="rt-block"><h4>Wünsche</h4><div class="rt-schalter">
      <button type="button" data-meide="autobahn" class="${v.autobahn ? "an" : ""}">🛣 Ohne Autobahn</button>
      <button type="button" data-meide="maut" class="${v.maut ? "an" : ""}">💶 Ohne Maut</button>
      <button type="button" data-meide="faehre" class="${v.faehre ? "an" : ""}">⛴ Ohne Fähre</button></div>
      ${r.vermeidenFehler ? `<p class="rt-stau rt-klein">${esc(r.vermeidenFehler)}</p>` : ""}${r.maut && !v.maut ? '<p class="rt-klein" style="color:#ff9a2a">💶 Auf dieser Strecke ist Maut fällig.</p>' : ""}</div>`);
    return out.join("");
  }

  // ---------- v14.2.0: Fahrrad ----------
  const RADTYPEN = [["stadt", "🚲 Stadtrad"], ["trekking", "🚵 Trekking"], ["rennrad", "🏁 Rennrad"], ["mtb", "⛰ Mountainbike"], ["ebike", "⚡ E-Bike"]];
  function profilSvg(h) {
    const p = h?.profil || [];
    if (p.length < 2) return "";
    const W = 400, H = 86, min = Math.min(...p), max = Math.max(...p), span = Math.max(20, max - min);
    const x = (i) => (i / (p.length - 1)) * W, y = (v) => H - 6 - ((v - min) / span) * (H - 18);
    const pfad = p.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
    return `<svg class="rt-profil" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-label="Höhenprofil"><defs><linearGradient id="rt-hg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2ee6d0" stop-opacity=".55"/><stop offset="1" stop-color="#2ee6d0" stop-opacity="0"/></linearGradient></defs>
      <path d="${pfad}L${W},${H}L0,${H}Z" fill="url(#rt-hg)"/><path d="${pfad}" fill="none" stroke="#2ee6d0" stroke-width="2" vector-effect="non-scaling-stroke"/>
      <text x="4" y="12" fill="#9a8a7a" font-size="10">${max} m</text><text x="4" y="${H - 2}" fill="#9a8a7a" font-size="10">${min} m</text></svg>`;
  }
  function wetterChips(w) {
    if (!w) return "";
    const c = [];
    if (w.regenProz >= 50 && w.regenMm >= 0.3) c.push(`<span class="warn">🌧 Regen ${w.regenProz} %${w.regenAb ? ` ab ${uhr(w.regenAb)}` : ""}</span>`);
    else if (w.regenProz >= 30) c.push(`<span>🌦 vielleicht Tropfen (${w.regenProz} %)</span>`);
    else c.push('<span class="gut">☀ trocken</span>');
    const wn = { gegen: "Gegenwind", ruecken: "Rückenwind", seite: "Seitenwind", schwach: "kaum Wind" }[w.windArt] || "Wind";
    c.push(`<span class="${w.windArt === "gegen" && w.wind >= 15 ? "warn" : w.windArt === "ruecken" && w.wind >= 10 ? "gut" : ""}">💨 ${wn}${w.windArt === "schwach" ? "" : ` ${w.wind} km/h aus ${esc(w.windRichtung)}`}</span>`);
    if (w.boeen >= 45) c.push(`<span class="warn">Böen ${w.boeen} km/h</span>`);
    c.push(`<span class="${w.glatt ? "warn" : ""}">🌡 ${w.temp} °C${w.glatt ? " · Glättegefahr" : ""}</span>`);
    return `<div class="rt-block"><h4>🌤 Wetter unterwegs</h4><div class="rt-wetter">${c.join("")}</div></div>`;
  }
  function radExtras(d, r) {
    const out = [];
    const typ = r.radTyp || d.radStandard?.typ || "trekking";
    const ruhig = r.ruhig ?? d.radStandard?.ruhig, flach = r.flach ?? d.radStandard?.flach;
    out.push(`<div class="rt-block"><h4>Dein Fahrrad</h4><div class="rt-schalter">${RADTYPEN.map(([id, n]) => `<button type="button" data-radtyp="${id}" class="${id === typ ? "an" : ""}">${n}</button>`).join("")}</div>
      <div class="rt-schalter" style="margin-top:6px"><button type="button" data-radopt="ruhig" class="${ruhig ? "an" : ""}">🌳 Ruhige Wege</button><button type="button" data-radopt="flach" class="${flach ? "an" : ""}">➖ Möglichst flach</button></div></div>`);
    if (r.hoehe) {
      const h = r.hoehe;
      out.push(`<div class="rt-block"><h4>⛰ Höhenprofil</h4>${profilSvg(h)}<div class="rt-hoehe-txt"><span>↗ <b>${h.hoch} hm</b> bergauf</span><span>↘ <b>${h.runter} hm</b> bergab</span>${h.steil >= 2 ? `<span>steilstes Stück <b>${String(h.steil).replace(".", ",")} %</b> nach ${String(h.steilNachKm).replace(".", ",")} km</span>` : ""}</div></div>`);
    }
    if (r.schieben >= 100) out.push(`<p class="muted rt-klein">🚶 Davon ca. ${km(r.schieben)} schieben (Treppen oder Fußwege).</p>`);
    out.push(wetterChips(r.wetter));
    return out.join("");
  }

  function verkehrZeile(r) {
    if (!r.verkehr) return "";
    const stau = Math.round((r.dauer - (r.dauerOhneStau || r.dauer)) / 60);
    return stau >= 3 ? `<p class="rt-stau">🚦 ${stau} Min Verzögerung durch Verkehr</p>` : '<p class="rt-frei">🟢 Verkehr frei</p>';
  }

  function links() {
    const d = aktuell, m = MODI.find((x) => x.id === modus);
    const a = $("rt-apple"), g = $("rt-google");
    if (!d) { a.removeAttribute("href"); g.removeAttribute("href"); return; }
    const s = `${d.von.lat},${d.von.lon}`, z = `${d.nach.lat},${d.nach.lon}`;
    a.href = `https://maps.apple.com/?saddr=${s}&daddr=${z}&dirflg=${m.apple}`;
    g.href = `https://www.google.com/maps/dir/?api=1&origin=${s}&destination=${z}&travelmode=${m.google}`;
  }

  function zeigen() { kacheln(); liste(); links(); karteZeichnen(); }

  function uebernehmen(d) {
    aktuell = d;
    d.autoHaupt = d.auto; autoVar = 0; alleMeldungen = false;
    gewaehlt = Math.max(0, (d.oepnv.verbindungen || []).findIndex((v) => !v.ausfall));
    // Gewünschtes Verkehrsmittel vorn, sonst das schnellste
    if (d.modus) modus = d.modus;
    else {
      const zeiten = [["auto", d.auto?.dauer], ["oepnv", d.oepnv.verbindungen?.[gewaehlt]?.dauer], ["rad", d.rad?.dauer && d.rad.dauer < 3600 ? d.rad.dauer : null], ["fuss", d.fuss?.dauer && d.fuss.dauer < 1500 ? d.fuss.dauer : null]];
      modus = d.fuss?.dauer && d.fuss.dauer < 1200 ? "fuss" : d.auto?.dauer ? "auto" : (zeiten.find(([, t]) => t)?.[0] || "auto");
    }
    $("rt-von").value = d.von.art === "heim" ? "Zuhause" : d.von.art === "standort" ? "📍 Mein Standort" : d.von.art === "stadt" ? "" : d.von.label || d.von.name;
    $("rt-nach").value = d.nach.art === "heim" ? "Zuhause" : d.nach.art === "arbeit" ? "Arbeit" : d.nach.label || d.nach.name;
    const st = $("rt-status");
    st.classList.remove("fehler");
    st.innerHTML = `<b>${esc(d.von.name)}</b> → <b>${esc(d.nach.name)}</b> · Luftlinie ${km(d.luftlinie)}${d.zeit ? ` · ${d.ankunft ? "Ankunft" : "Abfahrt"} ${new Date(d.zeit).toLocaleString("de-DE", { weekday: "short", hour: "2-digit", minute: "2-digit" })}` : ""}${d.hinweis ? `<br>${esc(d.hinweis)}` : ""}`;
    zeigen();
  }

  function laedt(text) {
    const st = $("rt-status");
    st.classList.remove("fehler"); st.textContent = text;
    document.querySelectorAll(".rt-modus").forEach((b) => b.classList.add("laedt"));
  }
  function fehler(text) {
    const st = $("rt-status");
    st.classList.add("fehler"); st.textContent = text;
    document.querySelectorAll(".rt-modus").forEach((b) => b.classList.remove("laedt"));
  }

  // ---------- Berechnen ----------
  let vonStandort = null;
  async function berechnen(extra = {}) {
    const nach = $("rt-nach").value.trim();
    if (!nach) { fehler("Wohin soll es gehen? Trag ein Ziel ein."); $("rt-nach").focus(); return; }
    let von = $("rt-von").value.trim();
    const body = { nach, modus: aktuell && modus ? modus : "" };
    if (aktuell?.vermeiden && Object.values(aktuell.vermeiden).some(Boolean)) body.vermeiden = aktuell.vermeiden;
    if (von === "📍 Mein Standort" || (!von && gpsAn())) {
      const p = vonStandort || letzterStandort(10) || await holeStandort().catch((e) => { fehler(e.message); return null; });
      if (!p) return;
      body.standort = { lat: p.lat, lon: p.lon };
      von = "";
    }
    if (von === "Zuhause") body.von = "zuhause";
    else if (von) body.von = von;
    const wann = $("rt-wann").value;
    if (wann !== "jetzt" && $("rt-zeit").value) { body.zeit = new Date($("rt-zeit").value).toISOString(); body.ankunft = wann === "an"; }
    Object.assign(body, extra);
    laedt("Friday rechnet die Route …");
    try {
      const r = await api("/api/routen/planen", { method: "POST", body: JSON.stringify(body) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Fehler");
      uebernehmen(d);
    } catch (err) {
      fehler(err.message);
    }
  }

  async function ladeErgebnis(id) {
    oeffnen();
    laedt("Lade Route …");
    try {
      const r = await api(`/api/routen/ergebnis/${encodeURIComponent(id)}`);
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Fehler");
      uebernehmen(d);
    } catch (err) { fehler(err.message); }
  }

  async function orteLaden() {
    try {
      const r = await api("/api/routen/orte");
      const o = await r.json();
      $("rt-heim").value = o.heim?.text || "";
      $("rt-arbeit").value = o.arbeit?.text || "";
      if (!o.heim && !gpsAn()) $("rt-orte").open = true;
      const st = await (await api("/api/standort")).json().catch(() => ({}));
      const frisch = st.an && st.frisch;
      $("rt-von").placeholder = frisch ? "📍 Mein Standort" : o.heim ? "Zuhause" : "Start, z. B. deine Adresse";
    } catch { /* egal */ }
  }

  // ---------- v15.5.0: Orte aus Google Maps ----------
  let gOrte = [];
  function routeZu(name) {
    $("rt-nach").value = name;
    $("rt-form").requestSubmit();
  }
  function gOrteZeigen() {
    const box = $("rt-gorte-liste"), such = $("rt-gorte-suche");
    $("rt-gorte-zahl").textContent = gOrte.length ? `${gOrte.length} Orte` : "";
    such.classList.toggle("hidden", gOrte.length < 8);
    const q = such.value.trim().toLowerCase();
    const treffer = gOrte.filter((o) => !q || `${o.name} ${o.adresse || ""} ${o.liste || ""} ${o.notiz || ""}`.toLowerCase().includes(q)).slice(0, 150);
    box.innerHTML = treffer.map((o) => `<div class="rt-go-ort"><i class="rt-gstern"></i><span>${esc(o.name)}<small>${esc([o.liste, o.adresse || o.notiz].filter(Boolean).join(" · "))}</small></span><button type="button" data-gziel="${esc(o.name)}">Route</button><button type="button" data-gweg="${esc(o.id)}" title="Entfernen" aria-label="Entfernen">✕</button></div>`).join("")
      + (gOrte.length ? '<button type="button" class="ghost small chip" data-gweg="alle">Alle Google-Orte entfernen</button>' : "");
  }
  async function gOrteLaden() {
    try { gOrte = (await (await api("/api/routen/google-orte")).json()).orte || []; } catch { gOrte = []; }
    gOrteZeigen();
  }
  $("rt-gorte-suche").addEventListener("input", gOrteZeigen);
  $("rt-gorte-datei").addEventListener("change", async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const zahl = $("rt-gorte-zahl");
    zahl.textContent = "Lese die Datei …";
    try {
      const r = await api(`/api/routen/google-orte?name=${encodeURIComponent(f.name)}`, { method: "POST", body: f, headers: { "Content-Type": "application/octet-stream" } });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Fehler beim Lesen");
      gOrte = d.orte || [];
      gOrteZeigen();
      const satz = `${d.neu} neue Orte aus Google Maps übernommen, jetzt ${d.gesamt}.${d.ohneKoord ? ` ${d.ohneKoord} davon ohne Koordinaten – die suche ich, wenn du hinwillst.` : ""}`;
      $("rt-status").textContent = satz; $("rt-status").classList.remove("fehler");
      F.say?.(`Alles klar, Boss. ${satz}`);
      if (aktuell) karteZeichnen();
    } catch (err) { zahl.textContent = ""; fehler(err.message); }
    e.target.value = "";
  });
  $("rt-gorte-liste").addEventListener("click", async (e) => {
    const z = e.target.closest("[data-gziel]");
    if (z) return routeZu(z.dataset.gziel);
    const w = e.target.closest("[data-gweg]");
    if (!w) return;
    await api(`/api/routen/google-orte/${encodeURIComponent(w.dataset.gweg)}`, { method: "DELETE" }).catch(() => {});
    gOrteLaden();
    if (aktuell) karteZeichnen();
  });

  function oeffnen(opts = {}) {
    sheet.classList.remove("hidden");
    $("rt-gps-an").checked = gpsAn();
    $("rt-gps").classList.toggle("an", gpsAn());
    orteLaden();
    gOrteLaden();
    standortAnzeigen();
    ortungStarten();
    if (!aktuell) zeigen();
    else setTimeout(() => karte?.invalidateSize(), 60);
    if (opts.ziel) { $("rt-nach").value = opts.ziel; }
    if (!aktuell && !opts.ziel) setTimeout(() => $("rt-nach").focus({ preventScroll: true }), 80);
  }
  function schliessen() { sheet.classList.add("hidden"); }

  // ---------- Bedienung ----------
  $("rt-x").addEventListener("click", schliessen);
  sheet.addEventListener("click", (e) => { if (e.target === sheet) schliessen(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !sheet.classList.contains("hidden")) schliessen(); });
  trigger.addEventListener("click", () => oeffnen());
  $("rt-form").addEventListener("submit", (e) => { e.preventDefault(); berechnen(); });
  $("rt-wann").addEventListener("change", () => {
    const z = $("rt-zeit"), an = $("rt-wann").value !== "jetzt";
    z.classList.toggle("hidden", !an);
    if (an && !z.value) {
      const d = new Date(Date.now() + 30 * 60000); d.setMinutes(Math.round(d.getMinutes() / 5) * 5, 0, 0);
      z.value = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    }
  });
  $("rt-tausch").addEventListener("click", () => {
    const a = $("rt-von").value, b = $("rt-nach").value;
    $("rt-von").value = b; $("rt-nach").value = a || "Zuhause";
  });
  $("rt-gps").addEventListener("click", async () => {
    $("rt-von").value = "📍 Mein Standort";
    try { vonStandort = await holeStandort(); $("rt-gps").classList.add("an"); if ($("rt-nach").value.trim()) berechnen(); }
    catch (err) { fehler(err.message); }
  });
  $("rt-von").addEventListener("input", () => { vonStandort = null; });
  $("rt-gps-an").addEventListener("change", async (e) => {
    ls.set("routen_gps", e.target.checked ? "1" : "0");
    $("rt-gps").classList.toggle("an", e.target.checked);
    if (e.target.checked) {
      try {
        const p = await holeStandort();
        if (!serverAn) { await api("/api/standort", { method: "POST", body: JSON.stringify({ an: true }) }); serverAn = true; }
        gesendet = null; senden(p); ortungStarten();
      } catch (err) { fehler(err.message); e.target.checked = false; ls.set("routen_gps", "0"); }
    } else ortungStoppen();
    setTimeout(standortAnzeigen, 800);
  });
  $("rt-ansicht").addEventListener("click", (e) => {
    const b = e.target.closest("[data-ansicht]");
    if (!b || b.dataset.ansicht === ansicht) return;
    ansicht = b.dataset.ansicht; ls.set("routen_ansicht", ansicht);
    kartenMeldung("");
    karteZeichnen();
  });
  $("rt-kartenwahl").addEventListener("click", () => {
    kartenArt = kartenArt === "google" ? "friday" : "google";
    ls.set("routen_karte", kartenArt);
    karteZeichnen();
  });
  $("rt-orte").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-ort]");
    if (!b) return;
    const art = b.dataset.ort, text = $(art === "heim" ? "rt-heim" : "rt-arbeit").value.trim();
    b.disabled = true; b.textContent = "…";
    try {
      const r = await api("/api/routen/orte", { method: "POST", body: JSON.stringify({ art, text }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Fehler");
      b.textContent = "✓ Gespeichert";
      const st = $("rt-status"); st.classList.remove("fehler");
      st.textContent = d.ort ? `${art === "heim" ? "Zuhause" : "Arbeit"}: ${d.ort.label}` : "Gelöscht.";
      orteLaden();
    } catch (err) { fehler(err.message); b.textContent = "Speichern"; }
    finally { setTimeout(() => { b.disabled = false; b.textContent = "Speichern"; }, 1600); }
  });
  $("rt-modi").addEventListener("click", (e) => {
    const b = e.target.closest("[data-modus]");
    if (!b || !aktuell) return;
    modus = b.dataset.modus;
    zeigen();
  });
  $("rt-liste").addEventListener("click", (e) => {
    if (e.target.closest("#rt-spaeter")) {
      const vs = aktuell?.oepnv.verbindungen || [];
      const letzte = vs[vs.length - 1];
      if (letzte) berechnen({ zeit: new Date(new Date(letzte.erste?.ab || letzte.ab).getTime() + 60000).toISOString(), ankunft: false, modus: "oepnv" });
      return;
    }
    if (e.target.closest("#rt-meld-alle")) { alleMeldungen = true; liste(); return; }
    const meld = e.target.closest(".rt-meld[data-lat]");
    if (meld) { zuPunkt(+meld.dataset.lat, +meld.dataset.lon); return; }
    const alt = e.target.closest("[data-alt]");
    if (alt && aktuell) {
      autoVar = +alt.dataset.alt;
      aktuell.auto = autoVar ? aktuell.autoAlternativen[autoVar - 1] : aktuell.autoHaupt;
      zeigen(); return;
    }
    const meide = e.target.closest("[data-meide]");
    if (meide && aktuell) {
      const v = { autobahn: false, maut: false, faehre: false, ...(aktuell.vermeiden || {}) };
      v[meide.dataset.meide] = !v[meide.dataset.meide];
      berechnen({ vermeiden: v, modus: "auto" }); return;
    }
    const rt = e.target.closest("[data-radtyp]"), ro = e.target.closest("[data-radopt]");
    if ((rt || ro) && aktuell) {
      const r0 = aktuell.rad || {}, st = aktuell.radStandard || {};
      const rad = { typ: r0.radTyp || st.typ || "trekking", ruhig: Boolean(r0.ruhig ?? st.ruhig), flach: Boolean(r0.flach ?? st.flach) };
      if (rt) rad.typ = rt.dataset.radtyp;
      if (ro) rad[ro.dataset.radopt] = !rad[ro.dataset.radopt];
      berechnen({ rad, radMerken: true, modus: "rad" }); return;
    }
    const sch = e.target.closest(".rt-sch[data-lat]");
    if (sch) { zuPunkt(+sch.dataset.lat, +sch.dataset.lon); return; }
    const k = e.target.closest("[data-vb]");
    if (!k) return;
    const i = +k.dataset.vb;
    if (i === gewaehlt) k.classList.toggle("offen");
    else { gewaehlt = i; liste(); karteZeichnen(); }
  });
  $("rt-sprich").addEventListener("click", () => { if (aktuell?.sprechText) F.say?.(aktuell.sprechText); });

  window.FridayRouten = {
    open: oeffnen,
    close: schliessen,
    zeige: ladeErgebnis,
    neueste: () => ladeErgebnis("neuestes"),
    offen: () => !sheet.classList.contains("hidden"),
    // Für app.js: Standort mitschicken, wenn im Routen-Fenster erlaubt
    standort: () => (gpsAn() ? letzterStandort(30) : null),
  };
})();
