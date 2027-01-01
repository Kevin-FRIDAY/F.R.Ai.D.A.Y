// F.R.Ai.D.A.Y Dashboard
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const storage = {
    get(key) { try { return localStorage.getItem(key); } catch { return null; } },
    set(key, value) { try { localStorage.setItem(key, value); } catch { /* privater Modus */ } },
    remove(key) { try { localStorage.removeItem(key); } catch { /* egal */ } },
  };

  let token = storage.get("friday_token");
  let status = {};
  let pendingImage = null;
  let speaking = false;
  let busy = false;

  // ---------- Server ----------
  async function api(path, options = {}) {
    const t0 = Date.now();
    const kurz = String(path).split("?")[0];
    let res;
    try {
      res = await fetch(path, {
        ...options,
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, ...(options.headers || {}) },
      });
    } catch (err) {
      if (err?.name !== "AbortError" && kurz !== "/api/tts") window.FridayDiag?.schritt(`Mac nicht erreichbar bei ${kurz} (${err?.message || err})`, "bad");
      throw err;
    }
    const ms = Date.now() - t0;
    if (!res.ok && res.status !== 401 && kurz !== "/api/tts") window.FridayDiag?.schritt(`Mac meldet Fehler ${res.status} bei ${kurz}`, "bad");
    else if (ms > 8000 && kurz !== "/api/chat") window.FridayDiag?.schritt(`${kurz} hat ${Math.round(ms / 1000)} s gebraucht`, "warn");
    if (res.status === 401) {
      showLogin();
      throw new Error("Nicht angemeldet");
    }
    return res;
  }

  // ---------- Anmeldung ----------
  function showLogin() {
    token = null;
    storage.remove("friday_token");
    $("app").classList.add("hidden");
    $("login").classList.remove("hidden");
    $("password").focus();
  }

  function showApp() {
    $("login").classList.add("hidden");
    $("app").classList.remove("hidden");
    refreshAll();
  }

  function tagesGruss(h = new Date().getHours()) {
    return h >= 4 && h < 11 ? "Guten Morgen" : h >= 11 && h < 18 ? "Guten Tag" : "Guten Abend";
  }
  window.Friday = Object.assign(window.Friday || {}, { tagesGruss });

  $("login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    $("login-error").textContent = "";
    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: $("password").value }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Fehler");
      token = data.token;
      storage.set("friday_token", token);
      $("password").value = "";
      showApp();
      say(`${tagesGruss()}, ${data.name || "Boss"}. Willkommen zurück.`);
    } catch (err) {
      $("login-error").textContent = err.message;
    }
  });

  $("logout").addEventListener("click", showLogin);

  // ---------- v1.122.6: Diagnose-Zeile ----------
  // Zeigt unten links kurz an, was gerade passiert: gehört → gesendet → Antwort → gesprochen.
  // So sieht man auf dem iPhone, an welcher Stelle es hängt. Antippen = ganze Liste. Aus: Einstellungen
  // → Assistent → "Diagnose anzeigen" (friday_diagnose = "0").
  const diag = (() => {
    const liste = [];
    let el = null, versteck = null;
    const an = () => storage.get("friday_diagnose") !== "0";
    // v1.129.0: Die Diagnose sitzt jetzt fest in der linken Seitenleiste (unter "Meine Dienste", über dem Profil).
    // Gibt es den Platz nicht (z. B. core.html), schwebt sie wie früher unten links.
    let imPanel = false;
    function box() {
      if (el) return el;
      el = document.getElementById("diag");
      imPanel = !!el;
      if (!el) {
        el = document.createElement("div");
        el.id = "diag"; el.className = "diag";
        document.body.append(el);
      }
      el.setAttribute("aria-live", "polite");
      el.title = "Diagnose: antippen für alle Schritte";
      el.addEventListener("click", () => { el.classList.toggle("gross"); zeichne(); zeigen(); });
      return el;
    }
    function panelSichtbar() { document.body.classList.toggle("diag-aus", !an()); }
    panelSichtbar();
    window.addEventListener("storage", panelSichtbar);
    window.addEventListener("friday-settings", panelSichtbar);
    function zeichne() {
      if (!el) return;
      const n = el.classList.contains("gross") ? 40 : (imPanel ? 14 : 4);
      el.innerHTML = liste.slice(-n).map((x) => `<div class="d-${x.stufe}"><b>${x.zeit}</b> ${escapeHtml(x.text)}</div>`).join("");
      if (imPanel) el.scrollTop = el.scrollHeight;
    }
    function zeigen() {
      clearTimeout(versteck);
      el.classList.add("sichtbar");
      if (imPanel) return; // in der Seitenleiste bleibt sie stehen
      versteck = setTimeout(() => { if (!el.classList.contains("gross")) el.classList.remove("sichtbar"); }, 25000);
    }
    function schritt(text, stufe = "info") {
      text = String(text || "").slice(0, 160);
      if (liste.length && liste.at(-1).text === text) return;
      const d = new Date();
      const zeit = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}:${String(d.getSeconds()).padStart(2, "0")}`;
      liste.push({ zeit, text, stufe });
      if (liste.length > 60) liste.shift();
      try { console.log("[Friday]", zeit, text); } catch { /* egal */ }
      panelSichtbar();
      if (!an()) return;
      box(); zeichne(); zeigen();
    }
    // v3.3.3: Die Schritte gehen zusätzlich unsichtbar an den Mac (server/data/diag-geraete.jsonl), damit
    // Fehler auf dem iPhone (Mikrofon, Weckwort) später nachvollziehbar sind.
    let raus = [], rausTimer = null;
    const geraet = /iPhone|iPad|iPod/i.test(navigator.userAgent) ? "iPhone" : /Android/i.test(navigator.userAgent) ? "Android" : "Computer";
    function senden() {
      rausTimer = null;
      if (!raus.length || !token) return;
      const paket = raus.splice(0, 80);
      fetch("/api/diag/geraet", { method: "POST", keepalive: true, headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ geraet, app: !!(navigator.standalone || window.matchMedia?.("(display-mode: standalone)").matches), schritte: paket }) }).catch(() => {});
    }
    const schrittLokal = schritt;
    function schrittMitMac(text, stufe = "info") {
      const vorher = liste.length && liste.at(-1);
      schrittLokal(text, stufe);
      const neu = liste.at(-1);
      if (!neu || neu === vorher) return;
      raus.push({ t: Date.now(), text: neu.text, stufe });
      if (raus.length > 200) raus.splice(0, raus.length - 200);
      if (!rausTimer) rausTimer = setTimeout(senden, 4000);
    }
    addEventListener("pagehide", senden);
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") senden(); });
    return { schritt: schrittMitMac, liste: () => liste.slice() };
  })();
  window.FridayDiag = diag;
  // Diagnose für alles (v1.122.7): Programmfehler, Fenster auf/zu, Lagezentrum, Netz, Mac-Verbindung.
  window.addEventListener("error", (e) => {
    if (!e?.message || /ResizeObserver/.test(e.message)) return;
    diag.schritt(`Programmfehler: ${e.message}${e.filename ? " (" + String(e.filename).split("/").pop() + ":" + e.lineno + ")" : ""}`, "bad");
  });
  window.addEventListener("unhandledrejection", (e) => {
    const m = e?.reason?.message || String(e?.reason || "");
    if (!m || /AbortError|aborted|play\(\)|NotAllowedError/i.test(m)) return;
    diag.schritt(`Fehler im Hintergrund: ${m.slice(0, 100)}`, "bad");
  });
  window.addEventListener("friday-lage", (e) => diag.schritt(e.detail?.offen ? "Lagezentrum geöffnet" : "Lagezentrum geschlossen"));
  window.addEventListener("online", () => diag.schritt("Internet wieder da", "ok"));
  window.addEventListener("offline", () => diag.schritt("Kein Internet auf diesem Gerät", "bad"));
  // Fenster: jedes große Fenster meldet, wenn es auf- oder zugeht.
  try {
    const namen = new Map();
    const fensterName = (el) => el.getAttribute("aria-label") || el.querySelector("h2")?.textContent?.trim() || el.id;
    new MutationObserver((liste) => {
      for (const m of liste) {
        const el = m.target;
        if (!el.id || !(el.classList.contains("sheet") || el.id === "werkstatt" || el.id === "vision" || el.id === "camera")) continue;
        const war = String(m.oldValue || "").split(/\s+/).includes("hidden");
        const ist = el.classList.contains("hidden");
        if (war === ist) continue;
        if (!namen.has(el.id)) namen.set(el.id, String(fensterName(el)).slice(0, 40));
        diag.schritt(`Fenster ${ist ? "zu" : "offen"}: ${namen.get(el.id)}`);
      }
    }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ["class"], attributeOldValue: true });
  } catch { /* egal */ }

  // ---------- Anzeige ----------
  let coreMode = null;
  // v1.98.0: Ruhe-Zustand ("Bereit, Boss.") wird auf der Startseite nicht mehr angezeigt.
  const RUHE = /^(Bereit, Boss\.|Höre auf "Friday")$/;
  function setState(text, mode = "") {
    $("state").textContent = text;
    $("state").classList.toggle("ruhe", RUHE.test(text));
    $("reactor").className = `reactor ${mode}`;
    // Zustand an Fridays Kern (Orb auf dem Zweitgerät) melden.
    if (token && mode !== coreMode) {
      coreMode = mode;
      fetch("/api/core-state", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ mode }) }).catch(() => {});
    }
  }

  function addMessage(who, text) {
    const div = document.createElement("div");
    div.className = `msg ${who}`;
    const label = document.createElement("small");
    label.textContent = who === "user" ? (status.name || "DU").toUpperCase() : "F.R.AI.D.A.Y";
    div.append(label, document.createTextNode(text));
    $("transcript").append(div);
    kuerzeVerlauf();
  }
  // Chat-Verlauf klein halten: nur die letzten Nachrichten, der Rest steht in der Datenbank (Wissen).
  const VERLAUF_MAX = 4;
  function kuerzeVerlauf() {
    const t = $("transcript");
    if (!t) return;
    const alle = t.querySelectorAll(".msg:not(.speaking-msg)");
    for (let i = 0; i < alle.length - VERLAUF_MAX; i++) alle[i].remove();
    $("verlauf-link")?.classList.toggle("hidden", alle.length < 2);
    t.scrollTop = t.scrollHeight;
  }

  // "Nur vorlesen": statt Text ein Hinweis, dass Friday spricht.
  function addSpeaking() {
    clearSpeaking();
    const div = document.createElement("div");
    div.className = "msg friday speaking-msg";
    div.id = "speaking-msg";
    const label = document.createElement("small");
    label.textContent = "F.R.AI.D.A.Y";
    const note = document.createElement("span");
    note.className = "speaking-note";
    note.textContent = "🔊 Friday spricht";
    div.append(label, note);
    $("transcript").append(div);
    kuerzeVerlauf();
  }

  function clearSpeaking() {
    document.getElementById("speaking-msg")?.remove();
  }

  function tick() {
    const now = new Date();
    // Einstellungen → Uhr & Startseite: 12/24 Stunden, Sekunden, Datum lang/kurz/aus
    const h12 = storage.get("friday_uhr12") === "1";
    const sek = storage.get("friday_uhrsek") !== "0";
    const datum = storage.get("friday_datum") || "lang";
    $("clock").textContent = now.toLocaleTimeString(h12 ? "en-US" : "de-DE", { hour: "2-digit", minute: "2-digit", ...(sek ? { second: "2-digit" } : {}), hour12: h12 });
    const d = $("date");
    d.textContent = datum === "aus" ? "" : now.toLocaleDateString("de-DE", datum === "kurz" ? { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric" } : { weekday: "long", day: "numeric", month: "long", year: "numeric" });
    d.hidden = datum === "aus";
  }
  window.addEventListener("friday-settings", () => tick());
  setInterval(tick, 1000);
  tick();

  function setBadge(id, on, onText = "aktiv", offText = "aus") {
    const el = $(id);
    el.textContent = on ? onText : offText;
    el.className = on ? "ok" : "off";
  }

  // Friday aktualisiert sich selbst: Wechselt die Version auf dem Server, lädt das Dashboard neu,
  // sobald gerade nichts läuft (kein Gespräch, kein offenes Werkzeug).
  let bootVersion = null, reloadPending = false;
  function reloadWhenIdle(v) {
    if (reloadPending) return;
    reloadPending = true;
    setState(`Update auf ${v} – lade neu …`);
    const tryReload = () => {
      const openTool = document.querySelector("#call:not(.hidden), #werkstatt:not(.hidden), #schnitt:not(.hidden), #vision:not(.hidden), #webseiten:not(.hidden), #markt:not(.hidden), #spiele:not(.hidden)");
      if (busy || speaking || openTool) { setTimeout(tryReload, 15000); return; }
      if (window.FridayUpdate?.neuLaden) window.FridayUpdate.neuLaden(); else location.reload();
    };
    setTimeout(tryReload, 3000);
  }

  async function refreshStatus() {
    try {
      status = await (await api("/api/status")).json();
      if (status.version) {
        if (!bootVersion) bootVersion = status.version;
        else if (status.version !== bootVersion) reloadWhenIdle(status.version);
      }
      setBadge("st-server", true, "online");
      setBadge("st-mac", status.agent?.online, status.agent?.name || "verbunden", "getrennt");
      setBadge("st-voice", true, germanVoice ? `Apple: ${stimmName(germanVoice)}` : "Apple: Systemstimme", "Apple-Stimme");
      setBadge("st-push", status.push);
      setBadge("st-telegram", status.telegram);
      setBadge("st-home", status.smartHome);
      $("st-version").textContent = status.version || "-";
      updateHudBar(true);
      window.dispatchEvent(new CustomEvent("friday-status", { detail: status }));
    } catch {
      updateHudBar(false);
      window.dispatchEvent(new Event("friday-status-fehler"));
      $("st-server").textContent = "offline";
      $("st-server").className = "bad";
    }
  }

  // Obere HUD-Leiste: Kern, Mac, Sicherung, Version auf einen Blick.
  function updateHudBar(online) {
    const chip = (id, state, text) => {
      const el = $(id); if (!el) return;
      el.querySelector(".hb-dot").className = `hb-dot ${state}`;
      el.querySelector("b").textContent = text;
    };
    chip("hb-core", online ? "ok" : "bad", online ? "online" : "offline");
    chip("hb-mac", status.agent?.online ? "ok" : "warn", status.agent?.online ? "verbunden" : "getrennt");
    const last = status.sicherung?.letzte ? new Date(status.sicherung.letzte) : null;
    const age = last ? Date.now() - last.getTime() : Infinity;
    chip("hb-backup", age < 36 * 3600000 ? "ok" : age < 7 * 86400000 ? "warn" : "bad", last ? relTime(last) : "keine");
    if ($("hb-version")) $("hb-version").textContent = status.version || "-";
  }

  function relTime(d) {
    const min = Math.round((Date.now() - d.getTime()) / 60000);
    if (min < 1) return "gerade eben";
    if (min < 60) return `vor ${min} Min.`;
    const h = Math.round(min / 60);
    if (h < 24) return `vor ${h} Std.`;
    const t = Math.round(h / 24);
    return t === 1 ? "gestern" : `vor ${t} Tagen`;
  }

  // Wetter-Symbole (eigene Linien-Icons im Neon-Stil)
  function weatherIcon(text = "") {
    const t = text.toLowerCase();
    const sun = '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/>';
    const cloud = '<path d="M7 18h10a4 4 0 0 0 .6-7.95A5.5 5.5 0 0 0 7.1 9.2 4.4 4.4 0 0 0 7 18z"/>';
    let body = cloud, cls = "wi-cloud";
    if (/gewitter/.test(t)) { body = cloud + '<path d="M12.5 13.5l-2 3.2h3l-2 3.3"/>'; cls = "wi-storm"; }
    else if (/schnee/.test(t)) { body = cloud + '<path d="M9 20.5h.01M12 21.5h.01M15 20.5h.01"/>'; cls = "wi-snow"; }
    else if (/regen|niesel|schauer/.test(t)) { body = '<path d="M7 15h10a4 4 0 0 0 .6-7.95A5.5 5.5 0 0 0 7.1 6.2 4.4 4.4 0 0 0 7 15z"/><path d="M9 18l-1 2.5M13 18l-1 2.5M17 18l-1 2.5"/>'; cls = "wi-rain"; }
    else if (/nebel/.test(t)) { body = '<path d="M4 9h16M6 13h12M4 17h16"/>'; cls = "wi-fog"; }
    else if (/klar|sonnig|heiter/.test(t)) { body = sun; cls = "wi-sun"; }
    else if (/bewölkt|wolkig/.test(t)) { body = '<path d="M8.5 6.5a3.5 3.5 0 0 1 6.4 1"/><path d="M7 19h10a4 4 0 0 0 .6-7.95A5.5 5.5 0 0 0 7.1 10.2 4.4 4.4 0 0 0 7 19z"/>'; cls = "wi-cloud"; }
    return `<svg class="wi ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  }
  let weatherRetry = null;
  async function refreshWeather() {
    clearTimeout(weatherRetry);
    try {
      const w = await (await api("/api/weather")).json();
      if (w.error) throw new Error(w.error);
      const days = w.tage.slice(1).map((d) => {
        const name = new Date(d.tag).toLocaleDateString("de-DE", { weekday: "short" }).replace(".", "");
        return `<div class="wd" title="${escapeHtml(d.wetter)}"><span>${escapeHtml(name)}</span>${weatherIcon(d.wetter)}<b>${Math.round(d.max)}°</b><small>${Math.round(d.min)}°</small></div>`;
      }).join("");
      $("weather").classList.remove("muted");
      $("weather").innerHTML = `<div class="weather-top">${weatherIcon(w.jetzt.wetter)}<div class="weather-now">${Math.round(w.jetzt.temperatur)}°</div></div>
        <div class="weather-place">${escapeHtml(w.ort)} · ${escapeHtml(w.jetzt.wetter)}</div><div class="weather-days">${days}</div>`;
    } catch {
      $("weather").classList.add("muted");
      $("weather").innerHTML = `<div class="weather-off">${weatherIcon("bewölkt")}<span>Wetter offline</span><small>neuer Versuch gleich</small></div>`;
      weatherRetry = setTimeout(() => token && refreshWeather(), 60000);
    }
  }

  async function refreshReminders() {
    try {
      const list = await (await api("/api/reminders")).json();
      const ul = $("reminders");
      if (!ul) return;
      ul.innerHTML = "";
      if (!list.length) ul.innerHTML = '<li class="muted">Keine</li>';
      list.sort((a, b) => a.due.localeCompare(b.due)).slice(0, 6).forEach((r) => {
        const li = document.createElement("li");
        const when = new Date(r.due).toLocaleString("de-DE", { weekday: "short", hour: "2-digit", minute: "2-digit" });
        li.textContent = `${when} · ${r.text}`;
        ul.append(li);
      });
    } catch { /* still */ }
  }

  async function refreshProtocols() {
    try {
      const protocols = await (await api("/api/protocols")).json();
      const box = $("protocols");
      if (!box) return;
      box.innerHTML = "";
      Object.entries(protocols).forEach(([name, p]) => {
        const b = document.createElement("button");
        b.className = "chip";
        b.textContent = name;
        b.title = p.description || "";
        b.addEventListener("click", () => send(`Starte Protokoll ${name}`));
        box.append(b);
      });
    } catch { /* still */ }
  }

  function refreshAll() {
    refreshStatus();
    checkUpdate();
    refreshWeather();
    refreshReminders();
    refreshProtocols();
    refreshSystem();
    loadToday();
    setGreeting();
  }

  // System-Infos (vom Mac): Wärme, Akku, Prozessor, Netzwerk, Speicher, Leistung.
  async function refreshSystem() {
    const box = $("system-body"); const proc = $("proc-list");
    if (!box) return;
    try {
      const s = await (await api("/api/system")).json();
      if (!s.online) { box.innerHTML = '<div class="sys-off"><i class="hb-dot warn"></i><span>Mac nicht verbunden</span></div>'; if (proc) proc.innerHTML = '<li class="muted">–</li>'; return; }
      // Runde Anzeige je Wert; ab 85 % rot.
      const stat = (label, p, val) => {
        const v = Math.max(0, Math.min(100, Number(p) || 0));
        return `<div class="gauge${v > 85 ? " hot" : ""}" style="--p:${v}"><svg viewBox="0 0 40 40"><circle class="g-bg" cx="20" cy="20" r="16"/><circle class="g-val" cx="20" cy="20" r="16" pathLength="100"/></svg><b>${val}</b><span>${label}</span></div>`;
      };
      const rows = [];
      if (s.cpu_prozent != null) rows.push(stat("CPU", s.cpu_prozent, s.cpu_prozent + "%"));
      if (s.ram_prozent != null) rows.push(stat("RAM", s.ram_prozent, s.ram_prozent + "%"));
      if (s.disk_prozent != null) rows.push(stat("Speicher", s.disk_prozent, s.disk_prozent + "%"));
      const extra = [];
      if (s.akku != null) extra.push(`Akku ${s.akku}%${s.akku_laedt ? " ⚡" : ""}`);
      extra.push(`Wärme ${s.temp || "-"}`);
      if (s.netzwerk) extra.push(escapeHtml(s.netzwerk));
      box.innerHTML = `<div class="gauges">${rows.join("")}</div><div class="sys-extra muted">${extra.join(" · ")}</div>`;
      if (proc) proc.innerHTML = (s.prozesse || []).length
        ? s.prozesse.map((a) => `<li class="procrow"><span>${escapeHtml(a.name)}</span><b>${a.cpu}%</b></li>`).join("")
        : '<li class="muted">–</li>';
    } catch { box.innerHTML = '<span class="muted">nicht verfügbar</span>'; }
  }
  // Abfragen ruhen, solange die App im Hintergrund ist (spart Akku und Netz auf dem iPhone)
  const aktiv = () => token && !document.hidden;
  setInterval(() => { if (aktiv()) refreshSystem(); }, 8000);

  setInterval(() => aktiv() && refreshStatus(), 20000);
  setInterval(() => aktiv() && refreshReminders(), 60000);
  document.addEventListener("visibilitychange", () => { if (aktiv()) { refreshSystem(); refreshStatus(); } });
  setInterval(() => token && refreshWeather(), 15 * 60000);
  window.addEventListener("friday-wetter-neu", () => token && refreshWeather());

  if (navigator.getBattery) {
    navigator.getBattery().then((b) => {
      const show = () => { $("st-battery").textContent = `${Math.round(b.level * 100)} %${b.charging ? " ⚡" : ""}`; };
      show();
      b.addEventListener("levelchange", show);
      b.addEventListener("chargingchange", show);
    }).catch(() => {});
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  // ---------- Stimme (Ausgabe) ----------
  // Alle Apple-/Systemstimmen des Geräts: Qualität erkennen (Premium > Erweitert > Standard), Spaß-/Retro-Stimmen markieren.
  const SPASS_STIMMEN = /^(albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|junior|ralph|fred|kathy)\b/i;
  const RETRO_STIMMEN = /^(eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley)\b/i;
  function stimmArt(v) {
    const s = `${v.voiceURI || ""} ${v.name || ""}`.toLowerCase();
    if (/premium/.test(s)) return { rang: 3, text: "Premium" };
    if (/enhanced|erweitert|verbessert/.test(s)) return { rang: 2, text: "Erweitert" };
    if (/siri/.test(s)) return { rang: 2, text: "Siri" };
    if (SPASS_STIMMEN.test(v.name)) return { rang: -1, text: "Spaß" };
    if (/eloquence/.test(s) || RETRO_STIMMEN.test(v.name)) return { rang: 0, text: "Retro" };
    if (v.localService === false) return { rang: 1, text: "Online" };
    return { rang: 1, text: "Standard" };
  }
  const stimmKey = (v) => v.voiceURI || v.name;
  const stimmName = (v) => String(v.name || "").replace(/\s*\((premium|enhanced|erweitert|verbessert)\)\s*/i, "").trim();
  window.Friday = window.Friday || {};
  window.Friday.stimmArt = stimmArt;
  let germanVoice = null;
  function besteDeutsche(all) {
    const de = all.filter((v) => /^de/i.test(v.lang));
    const wert = (v) => stimmArt(v).rang * 10 + (/anna|helena|petra|marlene|katja|vicki/i.test(v.name) ? 1 : 0);
    return de.sort((a, b) => wert(b) - wert(a))[0] || null;
  }
  // v1.123.1: Das iPhone zeigt Webseiten oft nur einen Teil der geladenen Stimmen (Schutz vor
  // Fingerprinting in Safari). "Systemstimme" gibt keine Stimme vor, nur Deutsch: dann spricht Friday mit
  // der Stimme, die in den iPhone-Einstellungen für Deutsch ausgewählt ist (auch Premium-Stimmen).
  const SYSTEMSTIMME = "__system__";
  const AUF_IOS = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  let systemStimme = false;
  function pickVoice() {
    const all = speechSynthesis.getVoices();
    const saved = storage.get("friday_voice") || (AUF_IOS ? SYSTEMSTIMME : "");
    systemStimme = saved === SYSTEMSTIMME;
    if (systemStimme) { germanVoice = null; return; }
    germanVoice = (saved && (all.find((v) => v.voiceURI === saved) || all.find((v) => v.name === saved)))
      || besteDeutsche(all) || all[0] || null;
  }
  if ("speechSynthesis" in window) {
    pickVoice();
    speechSynthesis.onvoiceschanged = pickVoice;
  }

  const audio = new Audio();

  // Philips Hue: Lampen leuchten Neon-Orange, solange Friday spricht (wenn in Verbindungen eingeschaltet).
  const hueSprechen = (an) => { if (status.hueSprechen) api("/api/dienste/hue/sprechen", { method: "POST", body: JSON.stringify({ an }) }).catch(() => {}); };

  // Lange Texte in Häppchen teilen: Der erste Satz wird sofort gesprochen, der Rest lädt währenddessen.
  // So fängt Friday schneller an zu reden, statt auf die Stimme für den ganzen Text zu warten.
  function haeppchen(text) {
    const saetze = String(text).match(/[^.!?…]+[.!?…]+["“”»)]*\s*|[^.!?…]+$/g) || [text];
    const out = [];
    let cur = "";
    for (const satz of saetze) {
      const grenze = out.length === 0 ? 60 : 320; // erstes Häppchen kurz, danach größere
      if (cur && (cur + satz).length > grenze) { out.push(cur.trim()); cur = ""; }
      cur += satz;
    }
    if (cur.trim()) out.push(cur.trim());
    return out.length ? out : [text];
  }
  let aktiveAnsage = 0; // Nummer der zuletzt GESTARTETEN Ansage (v5.0.0)
  let sprechNr = 0; // jede neue Ansage / jedes Stoppen bricht die alte ab
  // v1.123.0: ElevenLabs ist entfernt. Friday spricht nur noch mit der Apple-Stimme des Geräts.
  window.Friday = window.Friday || {};
  window.Friday.stimmHinweis = () => false;

  // v1.121.1: Friday redet nicht von allein. Meldungen, die keiner bestellt hat (Timer, Erinnerung,
  // Energie, "Video fertig"), erscheinen still am Status-Ring statt vorgelesen zu werden.
  // Einschalten: Einstellungen → Assistent → "Friday darf von sich aus sprechen".
  // v1.155.0: In der Ruhezeit (Einstellungen → Assistent) spricht sie nie von selbst.
  const vonSelbstAn = () => storage.get("friday_vonselbst") === "1" && !window.FridayRuhezeit?.();
  window.Friday.sagVonSelbst = (text, { quelle = "hinweis", stufe = "warn", dauer = 10 * 60000 } = {}) => {
    if (!text) return;
    if (vonSelbstAn()) return say(text);
    try { window.FridayRing?.melde?.(quelle, stufe, text, dauer); } catch { /* egal */ }
  };

  // kette: true = gleich kommt die nächste Ansage (Welt-Runde). Dann bleibt das iPhone-Mikrofon
  // zwischen den Sätzen aus, statt jedes Mal an- und auszugehen (das ließ die Stimme hängen/stottern).
  // v6.3.0 Persönlichkeit: stimmung = Grundstimmung vom Server; der Text darf Regie-Zeichen enthalten
  // ([witzig] … [lacht] … [ernst] …). sprechweise.js macht daraus Stücke mit eigenem Tempo, Tonhöhe und Pausen.
  // v15.6.2 (Kevin, 26.12.: „Friday spricht“ stand da, aber nichts zu hören – das iPhone war auf stumm):
  // Safari spielt die Stimme im Stumm-Modus lautlos ab und merkt es nicht. Darum einmal am Tag beim ersten
  // Sprechen ein kurzer Hinweis unten am Bildschirm. Nur iPhone/iPad, ohne Ton und ohne Vorlesen.
  function stummHinweis() {
    try {
      if (!/iPhone|iPad|iPod/i.test(navigator.userAgent) && !(navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) return;
      const heute = new Date().toISOString().slice(0, 10);
      if (localStorage.getItem("friday_stummhinweis_tag") === heute) return;
      localStorage.setItem("friday_stummhinweis_tag", heute);
      let el = document.getElementById("stumm-hinweis");
      if (!el) {
        el = document.createElement("div");
        el.id = "stumm-hinweis";
        el.setAttribute("role", "status");
        el.style.cssText = "position:fixed;left:50%;top:calc(64px + env(safe-area-inset-top));transform:translateX(-50%);z-index:2000;"
          + "max-width:88vw;padding:10px 16px;border-radius:14px;background:rgba(10,10,12,.88);color:#ffd9a8;font:500 15px/1.35 system-ui,sans-serif;"
          + "border:1px solid rgba(255,150,40,.6);box-shadow:0 0 18px rgba(255,140,30,.35);text-align:center;transition:opacity .4s;pointer-events:auto";
        el.addEventListener("click", () => { el.style.opacity = "0"; });
        document.body.append(el);
      }
      el.textContent = "🔇 Nichts zu hören? Stumm-Schalter am iPhone prüfen und lauter drehen.";
      el.style.opacity = "1";
      clearTimeout(stummHinweis.t);
      stummHinweis.t = setTimeout(() => { el.style.opacity = "0"; }, 7000);
    } catch { /* egal */ }
  }

  async function say(text, { hinweis = true, kette = false, stimmung = "" } = {}) {
    if (!$("voice-toggle").checked || !text) return;
    if (window.FridayLausch?.aktiv?.()) return; // v18.9.0 Lauschmodus: Friday bleibt still, solange aufgenommen wird
    const plan = window.FridaySprechweise?.plane(text, stimmung) || [{ text: String(text).replace(/\[(normal|witzig|frech|warm|ernst|begeistert|ruhig|lacht|kichert|seufzt|pause)\]/gi, " ").trim(), rate: 1, pitch: 1, pause: 0 }];
    text = plan.map((p) => p.text).join(" ");
    if (!text.trim()) return;
    const nr = ++sprechNr;
    aktiveAnsage = nr;
    speaking = true;
    hueSprechen(true);
    gesagtText = String(text);
    setState("Spricht", "speaking");
    diag.schritt(`Spricht: „${String(text).slice(0, 50)}${String(text).length > 50 ? " …" : ""}“`);
    stummHinweis();
    const mikroWarAn = ohrVorStimme(nr);
    try {
      // iPhone: Das Mikrofon braucht einen Moment, bis es wirklich aus ist. Sonst bleibt die Stimme stumm.
      // v15.0.0: Die Zusatz-Wartezeit aus v14.2.1 (Whisper-Mikro vorher aus, Ruhe nach der Kamera) ist wieder raus –
      // damit blieb Friday auf dem iPhone ganz stumm. Wie vorher: nur warten, wenn Safaris Ohr lief.
      if (mikroWarAn) await new Promise((r) => setTimeout(r, 600));
      if (nr !== sprechNr) return;
      if ("speechSynthesis" in window) {
        // v1.191.1: Das iPhone lässt die Stimme nach Hintergrund/Auto-Update manchmal "hängen":
        // Safari meint, es spreche noch (oder ist pausiert), und stellt jeden neuen Satz stumm hinten an.
        // Darum vor dem Sprechen aufräumen, wenn gerade keine eigene Ansage läuft.
        try {
          if (speechSynthesis.paused) speechSynthesis.resume();
          // v5.0.0: Auch eine eigene, noch laufende Ansage wird ersetzt – sonst stellte Safari die neue
          // stumm hinten an, der 4-s-Wächter hielt sie für „hängt“ und brach alles ab (Stottern/Stille).
          if (speechSynthesis.speaking || speechSynthesis.pending) {
            speechSynthesis.cancel();
            await new Promise((r) => setTimeout(r, 120));
          }
        } catch { /* egal */ }
        let irgendwasGehoert = false, stummVersuche = 0;
        // v1.121.3: Auf dem iPhone bricht iOS die Stimme ab, wenn ein Geräusch (S-Bahn) das Mikrofon
        // anspringen lässt. Hört Friday auf, ohne dass jemand "Friday"/Stopp gesagt hat, spricht sie
        // ab der Stelle weiter, an der sie unterbrochen wurde (höchstens 4-mal).
        const basisTempo = Number(storage.get("friday_rate")) || 1.05;
        const basisHoehe = Number(storage.get("friday_pitch")) || 1;
        // v10.9.0: Meldet, bis wohin Friday gerade spricht (Zeichen im ganzen Text) – damit Fenster wie der
        // Wikipedia-Fund genau dann aufgehen, wenn Friday davon redet.
        const melde = (stelle, ende = false) => { try { window.dispatchEvent(new CustomEvent("friday-spricht", { detail: { text, stelle, ende, nr } })); } catch { /* egal */ } };
        let stueckAb = 0;
        planSchleife: for (const stueck of plan) {
        if (nr !== sprechNr) break;
        const stueckStart = stueckAb;
        stueckAb += stueck.text.length + 1;
        const tempo = Math.min(2, Math.max(0.5, basisTempo * (stueck.rate || 1)));
        const hoehe = Math.min(2, Math.max(0.1, basisHoehe * (stueck.pitch || 1)));
        let rest = stueck.text, neuStarts = 0;
        while (rest && nr === sprechNr) {
          const teil = rest;
          let bisZeichen = 0, fehler = "", zeitUm = false, gestartet = false;
          const t0 = Date.now();
          await new Promise((resolve) => {
            const u = new SpeechSynthesisUtterance(teil);
            u.lang = germanVoice?.lang || "de-DE";
            if (germanVoice) u.voice = germanVoice;
            u.rate = tempo;
            u.pitch = hoehe;
            u.volume = Math.min(1, Math.max(0.05, Number(storage.get("friday_lautstaerke")) || 1));
            const teilAb = stueckStart + Math.max(0, stueck.text.length - teil.length);
            u.onstart = () => { gestartet = true; irgendwasGehoert = true; window.FridayFace?.talk(true); melde(teilAb); };
            // Mund im Takt der gesprochenen Wörter bewegen
            u.onboundary = (e) => {
              gestartet = true; irgendwasGehoert = true;
              if (e.charIndex > bisZeichen) bisZeichen = e.charIndex;
              if (!e.name || e.name === "word") window.FridayFace?.boundary?.(e.charIndex, teil);
              if (!e.name || e.name === "word") melde(teilAb + e.charIndex);
            };
            // v1.121.4: Safari auf dem iPhone meldet das Ende manchmal nie. Wächter: nach geschätzter
            // Sprechdauer + 4 s weiter, oder wenn die Stimme 3 s lang sichtbar nicht mehr spricht.
            let fertig = false;
            const ende = () => { if (fertig) return; fertig = true; clearTimeout(waechter); clearInterval(pruef); resolve(); };
            const waechter = setTimeout(() => { zeitUm = true; diag.schritt("Stimme hing, übersprungen", "warn"); ende(); }, Math.min(90000, 4000 + teil.split(/\s+/).length * 550));
            let still = 0, sek = 0;
            const pruef = setInterval(() => {
              sek++;
              try { still = (speechSynthesis.speaking || speechSynthesis.pending) ? 0 : still + 1; } catch { still++; }
              if (still >= 3) ende();
              // v1.191.1: Nach 4 s noch kein einziger Laut → hängt (Safari meldet sonst erst viel später).
              else if (!gestartet && sek >= 4) ende();
            }, 1000);
            u.onend = ende;
            u.onerror = (e) => { fehler = e?.error || "fehler"; if (fehler !== "interrupted" && fehler !== "canceled") diag.schritt(`Stimme: Fehler „${fehler}“${fehler === "not-allowed" ? " – einmal tippen" : ""}`, "bad"); ende(); };
            speechSynthesis.speak(u);
          });
          // v15.0.0: Fürs Geräte-Protokoll (iPhone): lief die Stimme wirklich und wie lange?
          if (IST_IOS) diag.schritt(`Stimme ${gestartet ? "lief" : "startete nicht"} (${((Date.now() - t0) / 1000).toFixed(1).replace(".", ",")} s, ${teil.length} Zeichen${fehler ? ", " + fehler : ""})`, gestartet ? "info" : "warn");
          if (nr !== sprechNr) break planSchleife; // absichtlich gestoppt ("Friday", Stopp, Tippen)
          // v1.191.1: Stimme ist gar nicht erst angegangen (iPhone: Ton gesperrt oder Stimme hängt).
          // Einmal mit frischer Stimme neu versuchen, sonst ehrlich melden und beim nächsten Tippen nachholen.
          if (!gestartet && fehler !== "interrupted" && fehler !== "canceled") {
            if (stummVersuche < 1) {
              stummVersuche++;
              diag.schritt("Stimme blieb stumm, neuer Versuch", "warn");
              try { speechSynthesis.cancel(); if (speechSynthesis.paused) speechSynthesis.resume(); } catch { /* egal */ }
              await new Promise((r) => setTimeout(r, 300));
              continue;
            }
            if (!irgendwasGehoert) stimmeGesperrt(text);
            break planSchleife;
          }
          if (zeitUm) { try { speechSynthesis.cancel(); } catch { /* egal */ } break planSchleife; } // hing: nicht noch mal von vorn
          const erwartetMs = (teil.length / 14) * 1000 / tempo;
          const zuFrueh = fehler === "interrupted" || fehler === "canceled"
            || (bisZeichen > 0 && bisZeichen < teil.length - 25)
            || (bisZeichen === 0 && teil.length > 60 && Date.now() - t0 < erwartetMs * 0.5);
          if (!zuFrueh || neuStarts >= 4) break;
          neuStarts++;
          // Ab dem Satz bzw. Wort weitermachen, in dem sie unterbrochen wurde.
          let ab = bisZeichen;
          if (!ab) ab = Math.min(teil.length, Math.round(((Date.now() - t0) / erwartetMs) * teil.length));
          const satz = Math.max(teil.lastIndexOf(". ", ab), teil.lastIndexOf("! ", ab), teil.lastIndexOf("? ", ab));
          ab = satz > 0 && ab - satz < 160 ? satz + 2 : Math.max(0, teil.lastIndexOf(" ", ab));
          rest = teil.slice(ab).trim();
          if (rest.length < 3) break;
          await new Promise((r) => setTimeout(r, 250));
        }
        // Kunstpause / Luft nach dem Stück (v6.3.0)
        if (stueck.pause > 0 && nr === sprechNr) await new Promise((r) => setTimeout(r, stueck.pause));
        }
        melde(text.length, true);
      }
    } catch { /* still */ } finally {
      // v5.0.0: Wurde diese Ansage von einer neueren abgelöst, gehört der Zustand der neuen.
      // („Stopp“ zählt nicht als neue Ansage – dann wird hier normal aufgeräumt.)
      if (aktiveAnsage === nr) {
        speaking = false;
        hueSprechen(false);
        window.FridayFace?.stop();
      }
      if (nr === sprechNr) gesagtEnde = Date.now();
      if (nr === sprechNr) audioFreigeben();
      if (kette && nr === sprechNr) setTimeout(() => ohrNachStimme(nr), 3500); // kommt keine weitere Ansage: Mikro wieder an
      else ohrNachStimme(nr);
      if (ohr.modus === "befehl") setState("Ich höre", "listening");
      else zeigeRuhe();
    }
  }

  // v12.0.0 Tempo: der erste Satz kommt schon, während Claude noch schreibt (erweiterung.js → Live-Text).
  let vorab = null; // { text, promise, zeit }
  const ohneRegie = (t) => String(t || "").replace(/\[[a-zäöüß]{3,12}\]/gi, " ");
  const vorabNorm = (t) => ohneRegie(t).toLowerCase().replace(/[^a-zäöüß0-9]/g, "");
  window.Friday.vorabSagen = (satz) => {
    if (vorab || !$("voice-toggle")?.checked || !satz) return;
    vorab = { text: satz, zeit: Date.now(), promise: say(satz) };
  };
  /** Rest der Antwort nach dem schon gesagten ersten Satz – oder null, wenn die Antwort anders anfängt. */
  function restNachVorab(antwort, satz) {
    const ziel = vorabNorm(satz);
    if (!ziel) return null;
    let n = 0;
    for (let i = 0; i < antwort.length; i++) {
      if (antwort[i] === "[") { const zu = antwort.indexOf("]", i); if (zu > i && zu - i <= 13) { i = zu; continue; } }
      const c = antwort[i].toLowerCase();
      if (!/[a-zäöüß0-9]/.test(c)) continue;
      if (c !== ziel[n]) return null;
      n++;
      if (n === ziel.length) return antwort.slice(i + 1).replace(/^[\s.!?"“”»)]+/, "");
    }
    return null;
  }
  async function sagMitVorab(text, opts) {
    const v = vorab && Date.now() - vorab.zeit < 120000 ? vorab : null;
    vorab = null;
    if (!v) return say(text, opts);
    const rest = restNachVorab(String(text || ""), v.text);
    if (rest === null) return say(text, opts);
    await v.promise; // erster Satz zu Ende, dann nahtlos weiter
    if (rest.trim()) return say(rest, opts);
  }

  // ---------- Senden ----------
  async function send(text, opts = {}) {
    text = (text || "").trim();
    if ((!text && !pendingImage) || busy) { if (busy && text) diag.schritt(`Nicht gesendet, Friday ist noch beschäftigt: „${text}“`, "warn"); return false; }
    // v7.0.0 Apple Watch: Der Auftrag ist schon erledigt (opts.vonUhr = Antwort vom Mac), hier nur noch zeigen.
    const vonUhr = opts.vonUhr && typeof opts.vonUhr === "object" ? opts.vonUhr : null;
    if (vonUhr) pendingImage = null;
    vorab = null; // v12.0.0: ein neuer Befehl beginnt ohne vorab gesagten Satz
    // v11.6.0: Neuer Befehl → was er öffnet, ersetzt das offene Fenster (Markt zu, Deutschland auf).
    window.fridayFenster?.befehl?.();
    // "System Check" / "System Status": lokal prüfen (ohne Guthaben)
    if (!vonUhr && /^system\s*[- ]?\s*(check|status|pr[üu]fung|test)$/i.test(text)) {
      addMessage("user", text);
      clearPhoto();
      if (window.openSysCheck) window.openSysCheck();
      const t = $("text"); if (t) t.value = "";
      return;
    }
    // v18.9.0 Lauschmodus: „starte/beende Lauschmodus“ – und während der Aufnahme wird nichts anderes ausgeführt.
    if (!vonUhr && !pendingImage && window.FridayLausch?.befehl?.(text)) {
      diag.schritt(`Lauschmodus: „${text}“`);
      befehlEnde();
      const t = $("text"); if (t) t.value = "";
      return;
    }
    // v11.3.0: "Friday, mach ein Foto von uns" → Kamera, Countdown, Klick, Archiv (dashboard/fotograf.js).
    if (!vonUhr && !pendingImage && window.FridayFotograf?.sprachBefehl) {
      if (window.FridayFotograf.sprachBefehl(text)) {
        diag.schritt(`Foto: „${text}“`);
        befehlEnde();
        const t = $("text"); if (t) t.value = "";
        return;
      }
    }
    // v1.154.0: "Friday, was siehst du?" / "scann das" aus jedem Menü → Friday Vision (Kamera geht von selbst auf).
    if (!vonUhr && !pendingImage && window.FridayVision?.artDerFrage) {
      const art = window.FridayVision.artDerFrage(text);
      if (art) {
        diag.schritt(`Kamera-Frage (${art}): „${text}“`);
        befehlEnde();
        const t = $("text"); if (t) t.value = "";
        window.FridayVision.frage(text, art);
        return;
      }
    }
    busy = true;
    // Für den Stimmungs-Sound (Automatik): nur was Boss gerade in Friday sagt/tippt.
    try { window.dispatchEvent(new CustomEvent("friday-eingabe", { detail: { text } })); } catch { /* egal */ }
    window.FridayAuftrag?.start();
    befehlEnde(); // getippt statt gesprochen
    const meinAuftrag = ++auftragNr;
    addMessage("user", vonUhr ? `⌚ ${text}` : pendingImage ? `${pendingImage.mediaType === "application/pdf" ? "📄" : "📷"} ${text}` : text);
    setState("Denkt nach", "thinking");
    const body = { text, image: pendingImage || undefined };
    // Routen: Standort mitschicken, wenn im Routen-Fenster erlaubt ("wie lange brauche ich nach …" ab hier).
    const standort = window.FridayRouten?.standort?.();
    if (standort) body.standort = standort;
    // Geo-Bau (v10.3.0): bei offener 3D-Karte die Mitte mitschicken („bau mir hier eine Brücke“).
    // v15.3.0: ohne offene 3D-Welt zählt die Detailkarte im Lagezentrum (Mitte + dort angetippte Punkte A/B)
    const w3offen = !!window.FridayWelt3d?.offen?.();
    const karte = window.FridayWelt3d?.blick?.() || (!w3offen ? window.FridayGelaende?.blick?.() : null);
    // v14.1.0: angetippte Punkte A/B mitschicken („spann hier eine Brücke drüber“) und ob das Lagezentrum offen ist
    const punkte = w3offen ? window.FridayWelt3d.punkte?.() || [] : (window.FridayGelaende?.blick?.() ? window.FridayGelaende.punkte?.() || [] : []);
    if (karte || punkte.length) body.karte = { ...(karte || { lat: punkte[punkte.length - 1].lat, lon: punkte[punkte.length - 1].lon }), punkte };
    if (window.FridayLage?.offen?.()) body.lage = true;
    // v17.10.0 Markt-Show: Traden offen → „zeig mir was zum Markt“ erzählt die Lage mit passenden Fenstern.
    if (document.getElementById("markt") && !document.getElementById("markt").classList.contains("hidden")) body.traden = true;
    // v17.0.0 Stimm-Erkennung: Wer hat das gesagt? Stimmprobe des letzten Satzes mitschicken (höchstens 1,5 s warten).
    if (opts.gesprochen && window.FridayStimmen?.probe) { try { const p = await window.FridayStimmen.probe(); if (p) body.sprecher = p; } catch { /* ohne Stimme weiter */ } }
    // v18.1.1 (Kevin: „warum redet Friday ständig von allein?“, 31.12. 08:38–08:44): Im Gesprächsmodus hörte Friday
    // ohne „Friday“ weiter zu und beantwortete minutenlang, was Carla und andere im Raum sagten. Jetzt gilt für Sätze
    // OHNE „Friday“: nur deine eigene Stimme (Besitzer) zählt, und höchstens zwei Nachfragen hintereinander.
    if (opts.nachfrage) {
      const st = window.FridayStimmen?.letzte?.();
      const besitzerDa = !!window.FridayStimmen?.stand?.()?.besitzer;
      const fremd = besitzerDa && st && Date.now() - st.zeit < 5000 && !(st.art === "bekannt" && st.rolle === "besitzer");
      ohr.nachfragen = (ohr.nachfragen || 0) + 1;
      if (fremd || ohr.nachfragen > 2) {
        diag.schritt(fremd ? `Nachfrage ignoriert: nicht deine Stimme („${text.slice(0, 40)}“)` : "Nachfrage ignoriert: schon zwei ohne „Friday“", "info");
        befehlEnde(); zeigeRuhe(); return;
      }
    } else ohr.nachfragen = 0;
    if ($("translate-toggle").checked) {
      body.mode = "translate";
      body.targetLang = $("translate-lang").value;
    }
    clearPhoto();
    const t0 = Date.now();
    diag.schritt(vonUhr ? `Von der Apple Watch: „${text}“` : `Gesendet an den Mac: „${text}“`);
    // Hängt die Verbindung (Tailscale, WLAN), nicht ewig "Denkt nach" zeigen.
    const abbruch = new AbortController();
    const langsam = setTimeout(() => diag.schritt("Noch keine Antwort vom Mac (15 s) …", "warn"), 15000);
    const zuLang = setTimeout(() => abbruch.abort(), 120000);
    try {
      let res;
      if (vonUhr) { res = { ok: true, status: 200 }; clearTimeout(langsam); clearTimeout(zuLang); }
      else {
        try { res = await api("/api/chat", { method: "POST", body: JSON.stringify(body), signal: abbruch.signal }); }
        finally { clearTimeout(langsam); clearTimeout(zuLang); }
      }
      const sek = ((Date.now() - t0) / 1000).toFixed(1).replace(".", ",");
      let data;
      if (vonUhr) data = vonUhr;
      else { try { data = await res.json(); } catch { throw new Error(`Mac antwortet mit Status ${res.status}`); } }
      diag.schritt(`Antwort nach ${sek} s${data.error ? " – Fehler: " + data.error : ""}${data.answer ? ": „" + String(data.answer).slice(0, 60) + "“" : ""}${data.actions?.length ? " · Aktionen: " + data.actions.filter((a) => typeof a === "string").join(", ") : ""}`, data.error || !res.ok ? "bad" : "ok");
      if (meinAuftrag !== auftragNr) { diag.schritt("Antwort verworfen (vorher „Stopp“ gehört)", "warn"); return; } // "Friday, stopp" während sie nachdachte
      // Lernecke: Begrüßung macht das Fenster selbst (es weiß, ob Carla oder Kevin da ist), darum hier ohne Text.
      const stillLernen = !data.answer && !data.error && data.actions?.some((a) => typeof a === "string" && a.startsWith("lernen"));
      // v1.121.2: Nur Aktionen ohne Text (z. B. Welt-Runde) → nichts sagen, statt "Keine Antwort." vorzulesen.
      const nurAktion = !data.answer && !data.error && data.actions?.length > 0;
      let answer = data.answer || data.error || (stillLernen || nurAktion ? "" : "Keine Antwort.");
      const hat = (a) => data.actions?.includes(a);
      window.fridayFenster?.befehl?.(); // Antwort da: Fenster, die sie öffnet, verdrängen die alten
      window.FridayAuftrag?.ende(res.ok && !data.error);
      const aktion = (p) => data.actions?.find((a) => typeof a === "string" && a.startsWith(p));
      try {
        // Friday hat ein Dokument oder einen Fragebogen erstellt: gleich zeigen.
        if (hat("fragebogen_erstellen") || hat("dokument_erstellen") || hat("tabelle_erstellen")) window.FridayDokumente?.neuestes();
        // Vollbild: im Browser umschalten (auf dem iPhone ist die Home-Bildschirm-App schon Vollbild).
        if (hat("vollbild") || hat("vollbild_aus")) {
          const r = window.FridayVollbild?.sprachBefehl(hat("vollbild"));
          if (r) answer = r;
        }
        // Nur vorlesen: Bei erfolgreicher Antwort und aktivem Vorlesen keinen Text zeigen.
        const voiceOn = $("voice-toggle").checked && "speechSynthesis" in window;
        // Von der Uhr: Die Uhr hat schon kurz geantwortet, hier steht die ganze Antwort zum Nachlesen.
        if (vonUhr) { if (answer) addMessage("friday", answer); }
        else if (data.answer && voiceOn) addSpeaking();
        else if (answer) addMessage("friday", answer);
        busy = false;
        if (data.actions?.some((a) => a === "set_reminder")) { refreshReminders(); window.FridayHud?.refresh(); }
        if (data.actions?.includes("werkstatt")) {
          // v6.2.0: Neuer Bau per Sprache – offenes Zerlege-Labor schließen, sonst verdeckt es das neue Modell.
          if (document.getElementById("zerlegelabor")?.classList.contains("hidden") === false) window.FridayZerlege?.close?.();
          window.FridayWerkstatt?.showLatest();
        }
        // v2.6.2 Rundgang: "zeig mir die Wohnung von innen", "nächster Raum", "von außen".
        const innenA = data.actions?.find((a) => typeof a === "string" && a.startsWith("werkstatt_innen:"));
        if (innenA) { try { window.FridayWerkstatt?.innen(JSON.parse(innenA.slice(16))); } catch { /* egal */ } }
        if (hat("werkstatt_aussen")) window.FridayWerkstatt?.aussen?.();
        // v15.1.0: „von oben / hinten / links / rechts“ – Werkstatt-Ansicht drehen
        const ansichtA = aktion("werkstatt_ansicht:");
        if (ansichtA) window.FridayWerkstatt?.ansicht?.(ansichtA.slice(18));
        if (data.actions?.includes("engine3d")) window.FridayEngine3d?.open();
        const landAktion = data.actions?.find((a) => typeof a === "string" && a.startsWith("land:"));
        if (landAktion) window.FridayLand?.open(landAktion.slice(5));
        // Weltgeschehen als Gespräch: Globus öffnen, Land anfliegen, Bewertung zeigen.
        const lageLand = data.actions?.find((a) => typeof a === "string" && a.startsWith("lage_land:"));
        const lageWert = data.actions?.find((a) => typeof a === "string" && a.startsWith("lage_bewertung:"));
        if (lageLand) window.FridayLage?.showCountry(lageLand.slice(10), { stumm: true, bewertung: lageWert?.slice(15) });
        else if (hat("weltgeschehen") && !window.FridayLage?.offen()) window.FridayLage?.open({ stumm: true });
        if (data.actions?.includes("welt_alarm")) window.FridayAlarm?.play();
        // Satelliten (v1.113.0): einzelner Satellit mit Steckbrief, eine Gruppe oder alle.
        const satA = data.actions?.find((a) => typeof a === "string" && a.startsWith("satellit:"));
        const satG = data.actions?.find((a) => typeof a === "string" && a.startsWith("satgruppe:"));
        if (satA) window.FridaySatelliten?.zeigeNr(Number(satA.slice(9)));
        else if (satG) window.FridaySatelliten?.gruppe(satG.slice(10));
        else if (hat("satelliten")) window.FridaySatelliten?.oeffne();
        // Schiffe (v1.114.0)
        const schiffA = data.actions?.find((a) => typeof a === "string" && a.startsWith("schiff:"));
        const schiffG = data.actions?.find((a) => typeof a === "string" && a.startsWith("schiffgruppe:"));
        if (schiffA) window.FridaySchiffe?.zeigeNr(Number(schiffA.slice(7)));
        else if (schiffG) window.FridaySchiffe?.gruppe(schiffG.slice(13));
        else if (hat("schiffe")) window.FridaySchiffe?.oeffne();
        // Flugzeuge (v1.115.0)
        const flugA = data.actions?.find((a) => typeof a === "string" && a.startsWith("flugzeug:"));
        const flugG = data.actions?.find((a) => typeof a === "string" && a.startsWith("fluggruppe:"));
        if (flugA) window.FridayFlugzeuge?.zeigeNr(flugA.slice(9));
        else if (flugG) window.FridayFlugzeuge?.gruppe(flugG.slice(11));
        else if (hat("flugzeuge")) window.FridayFlugzeuge?.oeffne();
        // 3D-Welt mit Cesium (v7.2.0): „zeig mir Berlin in 3D“, „3D-Welt aus“, Gebäude-Wünsche, fehlender Schlüssel → Verbindungen.
        if (data.actions?.some((a) => typeof a === "string" && (a.startsWith("welt3d") || a === "verbindungen"))) window.FridayWelt3d?.aktionen(data.actions);
        // Geo-Bau (v10.3.0): Brücke/Hochhaus/Abriss direkt in der 3D-Karte.
        if (data.actions?.some((a) => typeof a === "string" && a.startsWith("geobau"))) window.FridayGeobau?.aktionen(data.actions);
        // Klimazonen (v1.119.0)
        if (hat("klimazonen")) window.FridayKlima?.an();
        if (hat("klimazonen_aus")) window.FridayKlima?.aus();
        // Welt-Runde (v1.116.0): "Zeig mir, was in der Welt passiert" – seit v4.1.2 als schwebende Welt-Ansicht.
        // v14.9.0 Friday Vision Start-Show: „start Friday“ / „starte Friday Vision“ (Rundflug Lagezentrum + Markt).
        if (hat("vision_show")) window.FridayVisionShow?.start();
        if (hat("vision_show_weiter")) window.FridayVisionShow?.weiter();
        if (hat("vision_show_markt")) window.FridayVisionShow?.zumMarkt();
        if (hat("vision_show_fortsetzen")) window.FridayVisionShow?.fortsetzen();
        if (hat("vision_show_stopp")) window.FridayVisionShow?.stopp();
        if (hat("welttour")) { if (window.FridayLageImmersiv?.aktiv) window.FridayLageImmersiv.an(); else window.FridayWelttour?.start(); }
        // v5.2.0: Die schwebende Welt-Runde (lage-immersiv) hört auf dieselben Sprachbefehle – ohne Knöpfe.
        const runde = window.FridayLageImmersiv?.aktiv?.() ? window.FridayLageImmersiv : null;
        if (hat("welttour_weiter")) { if (runde) runde.weiter(); else window.FridayWelttour?.weiter(); }
        if (hat("welttour_zurueck")) { if (runde) runde.zurueck(); else window.FridayWelttour?.zurueck(); }
        if (hat("welttour_pause")) { if (runde) runde.pause(); else window.FridayWelttour?.pause?.(); }
        if (hat("welttour_fortsetzen")) { if (runde) runde.fortsetzen?.(); else window.FridayWelttour?.weiter?.(); }
        if (hat("welttour_stopp")) { if (runde) runde.aus(); window.FridayWelttour?.stopp(true); }
        const zoomA = aktion("globus_zoom:");
        if (zoomA) {
          const art = zoomA.split(":")[1];
          if (!window.FridayLage?.offen?.()) window.FridayLage?.open?.({ stumm: true });
          if (art === "welt") window.FridayGlobus?.welt?.();
          else window.FridayGlobus?.zoom?.(art === "rein" ? 1.6 : 0.62);
        }
        // „Friday, schließen“: Lagezentrum zu – sonst das oberste offene Fenster (wie die Esc-Taste).
        if (hat("schliessen")) {
          if (window.FridayWelt3d?.offen?.()) window.FridayWelt3d.close();
          else if (window.FridayLage?.offen?.()) window.FridayLage.close?.();
          else document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        }
        // Ein Globus (v4.2.0): ISS und Wetter laufen im selben Globus wie das Weltgeschehen.
        if (hat("iss")) { if (window.FridayLageImmersiv?.iss) window.FridayLageImmersiv.iss(); else if (!window.FridayLage?.offen()) window.FridayLage?.open({ stumm: true }); }
        const wetterA = aktion("wetter_ort:");
        if (wetterA && window.FridayLageImmersiv?.wetter) {
          const [wOrt, wLat, wLon] = wetterA.slice("wetter_ort:".length).split("|");
          window.FridayLageImmersiv.wetter({ ort: wOrt, lat: Number(wLat), lon: Number(wLon) });
        } else if (hat("get_weather") && !window.FridayLage?.offen()) window.FridayLage?.open({ stumm: true });
        if (data.actions?.includes("webseite_bauen")) window.FridayWebseiten?.open();
        if (data.actions?.some((a) => a === "dateien" || a === "mac:find_file")) window.FridayDateien?.zeigeLetzte();
        // Schnitt-Team / Video-Studio (v1.132.0): "erstell mir ein 20-Sekunden-Video über …"
        // Großauftrag (v1.177.0): Drehbuch, Film, Webseite, Auto … der Reihe nach – Fortschritt zeigen.
        const gaA = aktion("grossauftrag:");
        if (gaA) window.FridayGrossauftrag?.open(gaA.slice(13));
        // v10.2.0 Auto-Erfinder: „dreh einen Kurzfilm dazu“ – das Dashboard fotografiert das erfundene Auto selbst.
        const erfFilm = aktion("erfinder_film:");
        if (erfFilm) window.FridayErfinder?.film(erfFilm.slice(14));
        const studioJob = aktion("studio_job:");
        if (studioJob) window.FridayStudio?.verfolge(studioJob.slice(11));
        else if (hat("video_erstellen")) window.FridayStudio?.verfolge(null);
        else if (hat("studio:videos")) window.FridayStudio?.open({ tab: "videos" });
        else if (hat("studio")) window.FridayStudio?.open({ tab: "erstellen" });
        else if (hat("video_schnitt")) window.FridayStudio?.open({ tab: "schneiden" });
        if (hat("archiv")) window.FridayArchiv?.open();
        // v3.0.0: "oeffne:<knopf-id>" öffnet ein Fenster wie der Knopf im Werkzeug-Menü.
        for (const a of data.actions || []) if (typeof a === "string" && /^oeffne:[a-z0-9-]{2,40}$/.test(a)) document.getElementById(a.slice(7))?.click();
        if (hat("traden")) window.FridayMarkt?.open();
        if (hat("handelsbudget")) window.FridayMarkt?.openBudget();
        if (hat("gehirn")) window.FridayGehirn?.open();
        if (hat("silvester_live")) window.FridaySilvester?.live();   // v18.7.0 Silvester-Modus: Live-Bilder von dort, wo gerade Neujahr ist
        else if (hat("silvester_globus")) window.FridaySilvester?.globus();
        if (hat("silvester_weiter")) window.FridaySilvester?.weiter();
        if (hat("herz")) window.FridaySystem?.open("uebersicht");   // v18.1.0: Herz = System (Hologramm: Kamera ins Herz)
        // Gehirn-Cockpit (v1.178.0): "cockpit" oder "cockpit:<reiter>"
        const cockpitA = data.actions?.find((a) => a === "cockpit" || (typeof a === "string" && a.startsWith("cockpit:")));
        if (cockpitA) window.FridayCockpit?.open({ tab: cockpitA.startsWith("cockpit:") ? cockpitA.slice(8) : "uebersicht" });
        if (hat("oekosystem")) window.FridayOekosystem?.open();
        // Agenten-Vorschläge (v2.4.0): "vorschlaege" oder "vorschlaege:<agent>"
        const vsA = data.actions?.find((a) => a === "vorschlaege" || (typeof a === "string" && a.startsWith("vorschlaege:")));
        if (vsA) window.FridayVorschlaege?.open({ agent: vsA.startsWith("vorschlaege:") ? vsA.slice(12) : "" });
        // Agenten-Einsatz (v1.165.0): Büro öffnen und den losgeschickten Agenten zeigen
        const bueroA = aktion("buero:");
        if (bueroA) window.Friday?.buero?.zeige(bueroA.slice(6));
        // Routen & Verbindungen: Karte mit Auto, Rad, zu Fuß und Bahn/Bus zeigen.
        const routeAktion = data.actions?.find((a) => typeof a === "string" && a.startsWith("route:"));
        const routeZiel = data.actions?.find((a) => typeof a === "string" && a.startsWith("route_ziel:"));
        if (routeAktion) window.FridayRouten?.zeige(routeAktion.slice(6));
        else if (hat("route_planen")) window.FridayRouten?.neueste();
        else if (routeZiel) window.FridayRouten?.open({ ziel: decodeURIComponent(routeZiel.slice(11)) });
        else if (hat("routen")) window.FridayRouten?.open();
        // Kontrollraum (v1.135.0): "öffne den Kontrollraum", "zeig mir deine Seele", "was hast du heute ausgegeben?"
        if (hat("beamer")) window.FridayBeamer?.open(); // v6.9.0 Beamer-Modus
        const kernA = data.actions?.find((a) => a === "kern" || (typeof a === "string" && a.startsWith("kern:")));
        if (kernA) window.FridayKern?.open({ tab: kernA.startsWith("kern:") ? kernA.slice(5) : "" });
        else if (hat("kosten_deckel")) window.FridayKern?.open({ tab: "kosten" });
        // Kamera-Wache (v1.127.0): Fenster öffnen, eine Kamera zeigen, Ereignisse zeigen.
        const wacheA = aktion("wache:");
        if (wacheA === "wache:ereignisse") window.FridayWache?.open({ tab: "ereignisse" });
        else if (wacheA) window.FridayWache?.open({ kamera: wacheA.slice(6) });
        else if (hat("wache")) window.FridayWache?.open();
        else if (hat("wache_status")) window.FridayWache?.refresh();
        // OpenJarvis-Paket (v1.134.0): Freigabe-Glocke, Dauer-Wächter, Dokumenten-Wissen, Apple-Apps.
        if (hat("glocke")) window.FridayGlocke?.open();
        else window.FridayGlocke?.refresh();
        if (hat("dauerwaechter")) window.FridayWaechter?.open();
        else window.FridayWaechter?.refresh();
        const dokA = data.actions?.find((a) => a === "dokwissen" || (typeof a === "string" && a.startsWith("dokwissen:")));
        if (dokA === "dokwissen:dokumente") window.FridayDokwissen?.open({ tab: "dokumente" });
        else if (dokA) window.FridayDokwissen?.open(dokA.startsWith("dokwissen:") ? { frage: decodeURIComponent(dokA.slice(10)), ergebnis: data.answer } : {});
        const appleA = data.actions?.find((a) => a === "apple" || (typeof a === "string" && a.startsWith("apple:")));
        if (appleA) { const [, t, q] = appleA.split(":"); window.FridayApple?.open({ tab: t || "notizen", q: q ? decodeURIComponent(q) : "" }); }
        // Meine Konten (v1.163.0): "konten", "konten:<tab>", "konten:umsaetze:<suche>"
        const kontenA = data.actions?.find((a) => a === "konten" || (typeof a === "string" && a.startsWith("konten:")));
        if (kontenA) { const [, t, q] = kontenA.split(":"); window.FridayKonten?.open({ tab: t || "uebersicht", ...(q ? { q: decodeURIComponent(q) } : {}) }); }
        // App-Zentrale (v1.139.0, im Test): "apps" = Übersicht, "apps:<id>" = eine App zeigen, "apps_oeffnen:<id>" = Öffnen-Knopf hervorheben.
        // Zerlege-Labor (v1.143.0, im Test): "zerlegen:<modell>:<befehl>"
        const zerlA = aktion("zerlegen:");
        // v6.2.0: „Zerleg das“ zerlegt, was gerade auf dem Tisch steht (Turbine, Haus, Auto im Studio …).
        // Nur wenn der Satz ein Labor-Modell nennt (V8, Triebwerk, Getriebe …) oder nichts dasteht, geht das Labor auf.
        if (zerlA) {
          const [, mid, bef] = zerlA.split(":");
          const satz = bef ? decodeURIComponent(bef) : "";
          const laborModell = window.FridayZerlege?.eigenesModell?.(satz) || /zerlege ?-?labor|teile ?-?labor/i.test(satz);
          const st = window.FridayStudio, ws = window.FridayWerkstatt;
          const laborOffen = document.getElementById("zerlegelabor")?.classList.contains("hidden") === false;
          const vorOrt = !laborModell && !laborOffen && ((st?.autoOffen && st.zerlegen?.(satz)) || (!st?.autoOffen && ws?.hatModell && ws.zerlegen?.(satz)));
          if (laborOffen && !window.FridayZerlege?.eigenesModell?.(satz)) window.FridayZerlege?.befehl?.(satz); // Labor ist schon offen: dort weitermachen
          else if (!vorOrt) window.FridayZerlege?.open({ modell: mid, befehl: satz });
        }
        const appsA = aktion("apps:");
        if (appsA) window.FridayApps?.open({ id: appsA.slice(5), hervor: hat(`apps_oeffnen:${appsA.slice(5)}`) });
        else if (hat("apps")) window.FridayApps?.open();
        // Werkzeugkasten (v1.162.0): 100 Rechner/Generatoren ohne Claude.
        window.FridayWerkzeugkasten?.vonAussen(data.actions || []);
        // Helfer-Paket (v1.106.0): Kühlschrank, Kaufberater, Advocatus Diaboli, Ideen-Schmiede, Stimmungs-Sound.
        if (hat("profil")) window.FridayProfil?.open();
        if (hat("kuehlschrank")) window.FridayKuehl?.open({ tab: hat("kuehlschrank:rezepte") ? "rezepte" : "vorrat" });
        else window.FridayKuehl?.refresh();
        const kaufA = aktion("kauf:");
        if (kaufA) window.FridayKauf?.open({ id: kaufA.slice(5) });
        else if (hat("kaufberater")) window.FridayKauf?.open();
        const gegenA = aktion("gegenrede:");
        if (gegenA) window.FridayGegen?.open({ id: gegenA.slice(10) });
        else if (hat("gegenrede")) window.FridayGegen?.open();
        // Öffentliche Daten (v1.167.0): "daten", "daten:<id>:<eingabe>", "oeffentliche_daten" (Claude)
        window.FridayDaten?.vonAussen(data.actions || []);
        const wissenA = data.actions?.find((a) => a === "wissen" || (typeof a === "string" && a.startsWith("wissen:")));
        if (wissenA) window.FridayWissen?.oeffne(wissenA.startsWith("wissen:") ? decodeURIComponent(wissenA.slice(7)) : "");
        const lexA = data.actions?.find((a) => a === "lexikon" || (typeof a === "string" && a.startsWith("lexikon:")));
        if (lexA) window.FridayWissen?.oeffne(lexA.startsWith("lexikon:") ? decodeURIComponent(lexA.slice(8)) : "", "lexikon");
        // Kevins Wunschliste (v1.160.0): "wunsch" = Übersicht, "wunsch:<reiter>[:suche]" = ein Bereich.
        const wunschA = data.actions?.find((a) => a === "wunsch" || (typeof a === "string" && a.startsWith("wunsch:")));
        if (wunschA) { const [, r, q] = wunschA.split(":"); window.FridayWunsch?.open({ reiter: r || "", q: q ? decodeURIComponent(q) : "" }); }
        // Stern-Ideen (v1.169.0): Radio/Podcast abspielen, Gäste-Modus anzeigen – erledigt dashboard/sternideen.js.
        try { window.dispatchEvent(new CustomEvent("friday-aktionen", { detail: { actions: data.actions || [] } })); } catch { /* egal */ }
        if (hat("ideen:ausbau")) window.FridayIdeen?.open({ reiter: "ausbau" });
        const ideeA = aktion("idee:");
        if (ideeA) { try { window.FridayIdeen?.open({ wurf: JSON.parse(decodeURIComponent(ideeA.slice(5))) }); } catch { window.FridayIdeen?.open(); } }
        else if (hat("ideen")) window.FridayIdeen?.open();
        const klangA = aktion("klang:");
        if (klangA === "klang:aus") window.FridayKlang?.aus();
        else if (klangA?.startsWith("klang:wo:")) window.FridayKlang?.wo(klangA.slice(9));
        else if (klangA === "klang:auto") { window.FridayKlang?.auto(true); window.FridayKlang?.open(); }
        else if (klangA) window.FridayKlang?.spiele(klangA.slice(6));
        else if (hat("klang")) window.FridayKlang?.open();
        if (hat("klangvideo")) window.FridayKlang?.ansicht("video");
        // Live-Sport (v1.150.0, im Test): "sport", "sport_liga:<liga>", "sport_spiel:<liga>:<id>"
        const sportSp = aktion("sport_spiel:");
        const sportLi = aktion("sport_liga:");
        if (sportSp) { const [, lg, ...rest] = sportSp.split(":"); window.FridaySport?.open({ liga: lg, id: rest.join(":"), still: true }); }
        else if (sportLi) window.FridaySport?.open({ liga: sportLi.slice(11) });
        else if (hat("sport")) window.FridaySport?.open();
        // Spiele-Werkstatt: live zuschauen, wie Friday programmiert, oder ein gespeichertes Spiel starten.
        const spielBau = data.actions?.find((a) => typeof a === "string" && a.startsWith("spiel_bauen:"));
        const spielStart = data.actions?.find((a) => typeof a === "string" && a.startsWith("spiel:"));
        if (spielBau) window.FridaySpiele?.verfolge(spielBau.slice(12));
        else if (hat("spiel_bauen")) window.FridaySpiele?.neuester();
        else if (spielStart) window.FridaySpiele?.spiel(spielStart.slice(6));
        else if (hat("spiele")) window.FridaySpiele?.open();
        // Markt-Radar Plus (v1.150.0): Markt anzeigen, Prognose oder Markt-Wache.
        // v7.8.0: Das alte Markt-Radar-Plus-Feld hat im neuen Traden keinen Platz mehr → alles ins Kurs-Fenster.
        const kursA = aktion("kurs:");
        const mpA = aktion("marktplus:");
        // v11.2.0 Markt-Ansage: Redet Friday über den Markt, geht immer das Fenster auf, über das sie gerade spricht
        // (Gold → Gold, Dollar → Dollar, Euro gegen Dollar → beide). Dann nicht zusätzlich das große Kurs-Fenster davor.
        // v17.10.0 Markt-Show (Traden): beim Vorlesen Satz für Satz das passende Fenster (alle Märkte, stärkste dick, Positionen …).
        const show = hat("marktshow") && window.FridayMarktShow?.start(data.marktshow, { stimme: $("voice-toggle")?.checked !== false && !vonUhr });
        const ansage = !show && hat("marktansage") && window.FridayKursAnsage?.start(data.marktansage, { stimme: $("voice-toggle")?.checked !== false && !vonUhr && !data.actions?.includes("werkstatt") });
        if (!ansage) window.FridayKursAnsage?.close();
        if (ansage && !String(kursA || mpA || "").includes("|prognose")) { /* Fenster folgen der Stimme */ }
        else if (kursA) window.FridayKurs?.open(kursA.slice(5));
        else if (mpA && mpA.slice(10) && mpA.slice(10) !== "wache") window.FridayKurs?.open(mpA.slice(10));
        else if (mpA || hat("markt_plus")) window.FridayKurs?.open("");
        // v8.2.0 Webseiten gelesen/verglichen → Fenster mit der ganzen Liste.
        const wvA = aktion("webvergleich:");
        if (wvA) window.FridayWebvergleich?.open(wvA.slice(13));
        // v10.9.0 Wikipedia-Funde: jedes Fenster geht auf, sobald Friday davon spricht (versetzt übereinander).
        const wikiIds = (data.actions || []).filter((a) => typeof a === "string" && a.startsWith("wikifund:")).map((a) => a.slice(9));
        if (wikiIds.length) window.FridayWikifund?.zeigeBeimSprechen(wikiIds, answer, { stimme: $("voice-toggle")?.checked !== false });
        else if (hat("wikifunde")) window.FridayWikifund?.open();
        const zentraleAktion = data.actions?.find((a) => typeof a === "string" && a.startsWith("zentrale:"));
        if (zentraleAktion) window.FridayZentrale?.open(zentraleAktion.slice(9));
        else window.FridayZentrale?.refresh();
        const logbuchAktion = data.actions?.find((a) => typeof a === "string" && a.startsWith("logbuch:"));
        if (logbuchAktion) window.FridayLogbuch?.open(logbuchAktion.slice(8));
        else window.FridayLogbuch?.refresh();
        window.FridayEnergie?.refresh();
        window.FridayRing?.melde("auftrag", null);
      } catch (e) { diag.schritt(`Fehler beim Anzeigen: ${e?.message || e}`, "bad"); busy = false; }
      // Die Werkstatt erzählt selbst, was sie baut (Einleitung, jedes Bauteil, Fazit): nicht doppelt reden.
      if (!data.actions?.includes("werkstatt") && !vonUhr) await sagMitVorab(answer === data.answer && data.sprechen ? data.sprechen : answer, { stimmung: data.stimmung });
      else vorab = null;
      clearSpeaking();
      // Carlas Lernecke (v1.108.0): erst begrüßen bzw. ansagen, dann öffnet sich die Lernecke und hört selbst zu.
      const lernA = aktion("lernen");
      if (lernA) window.FridayLernen?.open({ modus: lernA.split(":")[1] || "start", suche: lernA.split(":").slice(2).join(" "), stimme: Boolean(opts.stimme) });
      // Friday hat eine Frage gestellt ("Welches Land?"): gleich zuhören, ohne Knopfdruck.
      // Gesprächsmodus: Kam der Befehl per Stimme, hört Friday danach weiter zu, ohne "Friday" davor.
      const weiter = !vonUhr && ohr.modus !== "befehl" && !ohr.wartend && !unterbrochenEben() && !lernA && !window.FridayLernen?.offen() && (hat("zuhoeren") || (opts.stimme && (gespraechAn() || gespraechDauer() > 0) && data.answer));
      if (weiter && (Recognition || window.FridayHoeren?.soll()) && !callActive && !window.FridayDokumente?.offen()) {
        // v11.4.0: Nicht nur einmal nach 150 ms prüfen – spricht/denkt Friday da noch, ging das Nachhören
        // bisher einfach verloren. Jetzt bis zu 6 s lang warten, bis sie wirklich fertig ist.
        const frageJetzt = hat("zuhoeren"), seit = Date.now();
        const nachhoeren = () => {
          if (ohr.modus === "befehl" || ohr.wartend) return;
          if (busy || speaking) { if (Date.now() - seit < 6000) setTimeout(nachhoeren, 200); return; }
          diag.schritt(frageJetzt ? "Warte auf deine Antwort (ohne „Friday“)" : `Höre ${Math.round(befehlMsFolge() / 1000)} s weiter zu (ohne „Friday“)`);
          listenOnce({ folge: true, frage: frageJetzt });
        };
        setTimeout(nachhoeren, 150);
      }
    } catch (err) {
      window.FridayAuftrag?.ende(false);
      const weg = err?.name === "AbortError" || /load failed|failed to fetch|network/i.test(err?.message || "");
      const grund = err?.name === "AbortError" ? "Der Mac hat 2 Minuten nicht geantwortet." : weg ? "Ich erreiche den Mac nicht." : err.message;
      diag.schritt(`Fehler: ${grund} (${err?.message || err})`, "bad");
      addMessage("friday", `Verbindung gestört: ${grund}`);
      if (weg) say(`${grund} Prüfe am Mac, ob Tailscale an ist.`);
      else say(`Das hat nicht geklappt, Boss. ${grund}`); // v2.6.2: nie stumm bleiben
      setState("Fehler", "");
      window.FridayRing?.melde("auftrag", "bad", "Auftrag fehlgeschlagen: Verbindung gestört", 2 * 60000);
    } finally {
      busy = false;
      if (!speaking) zeigeRuhe();
      // Kam während des Nachdenkens schon der nächste "Friday …"-Befehl: jetzt ausführen.
      const naechster = ohr.wartend; ohr.wartend = "";
      if (naechster) setTimeout(() => send(naechster, { stimme: true, gesprochen: true }), 50);
    }
    return true;
  }

  $("chat-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const t = $("text").value;
    $("text").value = "";
    send(t);
  });

  // Für das Lagezentrum (lagezentrum.js).
  window.Friday = Object.assign(window.Friday || {}, { api, say, send, escapeHtml, sprichtGerade: () => speaking, beschaeftigt: () => busy, relTime, refreshStatus: () => refreshStatus(), neueAnmeldung: (t) => { if (typeof t === "string" && t.split(".").length === 3) { token = t; storage.set("friday_token", t); } } });

  // ---------- Seitenleiste: Einstellungen & Gehirn ----------
  // v9.7.0: Fridays Datenbank ist jetzt ein Reiter im System-Fenster (#brain) – „wissen“ öffnet dorthin.
  const openSheet = (id) => {
    if (id === "wissen") { $("brain")?.classList.remove("hidden"); window.FridaySystem?.reiter("datenbank"); return; }
    $(id)?.classList.remove("hidden");
  };
  const closeSheet = (id) => $(id)?.classList.add("hidden");
  $("settings-btn")?.addEventListener("click", () => openSheet("settings"));
  $("settings-x")?.addEventListener("click", () => closeSheet("settings"));

  // Schwebendes Menü: hält alle Funktionen ohne Seitenleiste erreichbar.
  const menuPop = $("menu-pop");
  $("menu-fab")?.addEventListener("click", (e) => { e.stopPropagation(); menuPop?.classList.toggle("hidden"); });
  $("menu-side")?.addEventListener("click", (e) => { e.stopPropagation(); menuPop?.classList.toggle("hidden"); });
  menuPop?.addEventListener("click", (e) => {
    const row = e.target.closest(".menu-row");
    if (!row) return;
    menuPop.classList.add("hidden");
    document.getElementById(row.dataset.target)?.click();
  });
  document.addEventListener("click", (e) => { if (menuPop && !menuPop.classList.contains("hidden") && !menuPop.contains(e.target) && e.target.id !== "menu-fab" && !e.target.closest("#menu-side")) menuPop.classList.add("hidden"); });

  // ---------- Schriftart ----------
  const FONTS = {
    "1": { head: "Orbitron", ui: "Rajdhani" },
    "2": { head: "'Exo 2'", ui: "'Exo 2'" },
    "3": { head: "Audiowide", ui: "'Chakra Petch'" },
    "4": { head: "Oxanium", ui: "Oxanium" },
    "5": { head: "Michroma", ui: "Saira" },
  };
  function applyFont(key) {
    const f = FONTS[key] || FONTS["1"];
    const root = document.documentElement.style;
    root.setProperty("--font-head", `${f.head}, ui-monospace, monospace`);
    root.setProperty("--font-ui", `${f.ui}, system-ui, sans-serif`);
    storage.set("friday_font", key);
    const sel = $("font-select"); if (sel) sel.value = key;
  }
  $("font-select")?.addEventListener("change", (e) => applyFont(e.target.value));
  applyFont(storage.get("friday_font") || "1");

  // ---------- Design: Farb-Themes + AMOLED ----------
  const THEMES = { orange: "#ff8a1e", cyan: "#4fd8ff", gruen: "#46e0a0", rot: "#ff5d6c", lila: "#b57bff", gold: "#ffcc4d", pink: "#ff6ec7", eis: "#8fb6ff", royal: "#a855ff", platin: "#c9d4e4", crimson: "#ff1f3d" };
  const hexRgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  function applyTheme(name) {
    const eigen = /^#[0-9a-f]{6}$/i.test(storage.get("friday_themefarbe") || "") ? storage.get("friday_themefarbe") : THEMES.orange;
    const hex = name === "eigen" ? eigen : THEMES[name] || THEMES.orange;
    const [r, g, b] = hexRgb(hex);
    const root = document.documentElement.style;
    root.setProperty("--cyan", hex);
    root.setProperty("--akzent-rgb", `${r}, ${g}, ${b}`);
    root.setProperty("--cyan-soft", `rgba(${r},${g},${b},0.12)`);
    root.setProperty("--line", `rgba(${r},${g},${b},0.24)`);
    root.setProperty("--gold", hex);
    storage.set("friday_theme", name);
    document.querySelectorAll(".swatch").forEach((sw) => sw.classList.toggle("on", sw.dataset.theme === name || (name === "eigen" && sw.classList.contains("swatch-eigen"))));
    window.dispatchEvent(new CustomEvent("friday-theme", { detail: name }));
  }
  window.FridayTheme = applyTheme;
  $("theme-swatches")?.addEventListener("click", (e) => { const sw = e.target.closest(".swatch"); if (sw) applyTheme(sw.dataset.theme); });
  function applyAmoled(on) {
    document.documentElement.style.setProperty("--bg", on ? "#000000" : "#050403");
    storage.set("friday_amoled", on ? "1" : "0");
  }
  $("amoled-toggle")?.addEventListener("change", (e) => applyAmoled(e.target.checked));
  // Gesicht- & Globus-Schalter (von face.js/lagezentrum.js via localStorage gelesen)
  function bindFlag(id, key, def) {
    const el = $(id);
    if (!el) return;
    const saved = storage.get(key);
    el.checked = saved === null || saved === undefined ? def : saved === "1";
    el.addEventListener("change", () => { storage.set(key, el.checked ? "1" : "0"); window.dispatchEvent(new Event("friday-settings")); });
  }
  bindFlag("set-mouth", "friday_mouth", true);
  bindFlag("set-vollbild", "friday_vollbild", false);
  bindFlag("set-lebendig", "friday_lebendig", true); // v6.3.0 Persönlichkeit in der Stimme
  // Probe: einmal durch alle Stimmungen, damit Boss hört, wie Friday je nach Lage klingt.
  $("voice-stimmungen")?.addEventListener("click", () => {
    say("[warm] Hallo Boss, schön, dass du da bist. [witzig] Zwölf Grad und Nieselregen … [pause] perfektes Wetter, um drinnen genial zu sein. [frech] Schon wieder Pizza? [lacht] Na gut, ich sag nichts. [begeistert] Das Update ist durch, alles läuft! [ernst] Aber wenn es ernst wird, zum Beispiel bei einer Unwetterwarnung, spreche ich ruhig und klar. Ohne Witze.", { stimmung: "warm" });
  });
  // Einmalig umstellen (v1.118.1): Gesprächsmodus aus, damit Friday nur noch auf "Friday" hört.
  if (storage.get("friday_nur_weckwort") !== "1") {
    // Je zweimal setzen: Nur eine echte Änderung (alter Wert vorhanden) nimmt der Mac-Abgleich mit,
    // sonst würde ein alter Wert vom Mac die Umstellung gleich wieder überschreiben.
    storage.set("friday_gespraech", "1");
    storage.set("friday_gespraech", "0");
    storage.set("friday_nur_weckwort", "0");
    storage.set("friday_nur_weckwort", "1");
  }
  bindFlag("set-gespraech", "friday_gespraech", false);
  (() => { // v1.147.0: wie lange Friday im Gespräch dran bleibt (Eve-Test „gespraech-laenger“)
    const el = $("set-gespraech-dauer");
    if (!el) return;
    const v = storage.get("friday_gespraech_dauer");
    el.value = v === null || v === undefined || v === "" ? "10" : String(v);
    if (!el.value) el.value = "10";
    el.addEventListener("change", () => { storage.set("friday_gespraech_dauer", el.value); window.dispatchEvent(new Event("friday-settings")); });
  })();
  bindFlag("set-hintergrund-ohr", "friday_hintergrund_ohr", true); // v8.9.0 (whisper-ohr.js)
  bindFlag("set-mac-ohr", "friday_mac_ohr", true); // v18.3.0 Mac-Ohr ohne Browser (server/src/mac-ohr.js)
  (() => {
    const info = $("set-mac-ohr-info");
    if (!info) return;
    const grund = info.textContent;
    const zeige = async () => {
      if (!info.offsetParent || !storage.get("friday_token")) return;
      try {
        const d = await (await api("/api/mac-ohr")).json();
        const stand = !d.an ? "Aus." : d.fehler ? `⚠ ${d.fehler}` : d.pausiert ? "Pausiert: Friday im Browser hört gerade selbst." : d.laeuft ? "Hört gerade auf „Friday“." : d.hinweis ? `Wartet: ${d.hinweis}.` : "";
        info.textContent = stand ? `${grund}. Stand: ${stand}` : grund;
      } catch { /* später */ }
    };
    setInterval(zeige, 15000);
    $("set-mac-ohr")?.addEventListener("change", () => setTimeout(zeige, 3500));
    document.addEventListener("click", () => setTimeout(zeige, 400), { passive: true });
  })();
  bindFlag("set-unterbrechen", "friday_unterbrechen", true);
  bindFlag("set-vonselbst", "friday_vonselbst", false);
  bindFlag("set-diagnose", "friday_diagnose", true);
  // Kopf-Stil: wird beim Laden von face.js gelesen, darum nach dem Wechsel neu laden
  (() => {
    const sel = $("set-kopfstil");
    if (!sel) return;
    sel.value = storage.get("friday_kopfstil") || window.FridayFace?.standardStil || "neuronen";
    sel.addEventListener("change", () => { storage.set("friday_kopfstil", sel.value); location.reload(); });
  })();
  // Leistungsmodus (leistung.js): Automatisch / Schön / Flüssig – gilt nur für dieses Gerät
  (() => {
    const sel = $("set-leistung"), info = $("set-leistung-info");
    const L = window.FridayLeistung;
    if (!sel || !L) return;
    const zeige = () => {
      sel.value = L.modus;
      if (info) info.textContent = L.modus === "auto"
        ? `Gerade aktiv: ${L.fluessig ? "Flüssig" : "Schön"} (${L.istHandy() ? "Handy erkannt" : "Computer erkannt"})`
        : `Gerade aktiv: ${L.fluessig ? "Flüssig" : "Schön"}`;
    };
    zeige();
    sel.addEventListener("change", () => {
      L.setzen(sel.value);
      zeige();
      // Pixeldichte und Partikel des Kopfes werden beim Laden festgelegt → kurz neu laden
      setTimeout(() => location.reload(), 350);
    });
    window.addEventListener("friday-leistung", zeige);
  })();
  bindFlag("set-headmove", "friday_headmove", true);
  bindFlag("set-globespin", "friday_globespin", true);
  bindFlag("set-globus-nacht", "friday_globus_nacht", true); // v8.10.0
  bindFlag("set-globus-wolken", "friday_globus_wolken", true);
  bindFlag("set-globus-sterne", "friday_globus_sterne", true);
  bindFlag("set-globus-relief", "friday_globus_relief", true); // v12.9.0
  bindFlag("set-reduce", "friday_reduce", false);
  const applyReduce = () => document.body.classList.toggle("reduce-anim", storage.get("friday_reduce") === "1");
  applyReduce();
  window.addEventListener("friday-settings", applyReduce);
  bindFlag("set-ticker", "friday_ticker", true);
  const applyTicker = () => { const t = document.getElementById("lage-ticker"); if (t) t.style.display = storage.get("friday_ticker") === "0" ? "none" : ""; };
  applyTicker();
  window.addEventListener("friday-settings", applyTicker);
  // Länder-Namen auf dem Globus (von lagezentrum.js gelesen)
  bindFlag("set-globelabels", "friday_globelabels", true);
  bindFlag("set-alarmauto", "friday_alarm_auto", false);
  bindFlag("set-lagedetail", "friday_lage_detail", true);
  bindFlag("set-marktspeak", "friday_markt_speak", true);
  bindFlag("set-visiongesten", "friday_vision_gesten", true);
  bindFlag("set-werkstattmassiv", "friday_werkstatt_massiv", false);
  // Auswahlfelder und Regler, die einfach gespeichert werden
  const bindValue = (id, key, def) => {
    const el = $(id); if (!el) return;
    el.value = storage.get(key) ?? def;
    el.addEventListener("input", () => { storage.set(key, el.value); window.dispatchEvent(new Event("friday-settings")); });
  };
  bindValue("set-marktdefault", "friday_markt_default", "gold");
  bindValue("set-visionschwelle", "friday_vision_schwelle", "45");
  bindValue("set-schnittlook", "friday_schnitt_look", "natürlich");

  // ---------- Glow ----------
  const applyGlow = () => {
    document.documentElement.style.setProperty("--glow", storage.get("friday_glow") ?? "1");
    document.body.classList.toggle("glow-breathe", storage.get("friday_glowbreathe") === "1");
  };
  bindValue("set-glow", "friday_glow", "1");
  bindFlag("set-glowbreathe", "friday_glowbreathe", false);
  applyGlow();
  window.addEventListener("friday-settings", applyGlow);

  // ---------- Immer aktuell (Server-Einstellungen + Update-Stand) ----------
  async function loadServerSettings() {
    try {
      const s = await (await api("/api/einstellungen")).json();
      for (const k of ["autoUpdate", "vorladen", "marktVorrechnen"]) { const el = $(`srv-${k}`); if (el) el.checked = Boolean(s[k]); }
      if ($("srv-tempo") && s.tempo) $("srv-tempo").value = s.tempo;
    } catch { /* später */ }
  }
  for (const k of ["autoUpdate", "vorladen", "marktVorrechnen"]) {
    $(`srv-${k}`)?.addEventListener("change", (e) => api("/api/einstellungen", { method: "POST", body: JSON.stringify({ [k]: e.target.checked }) })
      .then((r) => (r.ok ? window.FridaySync?.gespeichert() : window.FridaySync?.nichtGespeichert()))
      .catch(() => window.FridaySync?.nichtGespeichert()));
  }
  $("srv-tempo")?.addEventListener("change", (e) => api("/api/einstellungen", { method: "POST", body: JSON.stringify({ tempo: e.target.value }) })
    .then((r) => (r.ok ? window.FridaySync?.gespeichert() : window.FridaySync?.nichtGespeichert()))
    .catch(() => window.FridaySync?.nichtGespeichert()));
  async function checkUpdateInfo() {
    const info = $("upd-info"); if (!info) return;
    info.textContent = "Prüfe GitHub …";
    try {
      const u = await (await api("/api/update")).json();
      info.textContent = u.error ? `Version ${u.installed} · ${u.error}` : u.available ? `Version ${u.installed} · neu: ${u.latest}` : `Version ${u.installed} · aktuell ✓`;
      zeigeInstallKnopf(u);
      showGhKey(u.githubSchluessel);
    } catch { info.textContent = "Konnte nicht prüfen."; zeigeInstallKnopf(null); }
  }
  // Deutlicher Knopf „Jetzt installieren“, sobald eine neue Version da ist.
  let einstUpdate = null;
  function zeigeInstallKnopf(u) {
    const box = $("upd-neu"); if (!box) return;
    einstUpdate = u && !u.error && u.available ? u : null;
    box.classList.toggle("hidden", !einstUpdate);
    if (!einstUpdate) return;
    $("upd-neu-titel").textContent = `Update auf ${u.latest} verfügbar`;
    $("upd-neu-sub").textContent = `Du hast ${u.installed}. Vorher wird automatisch gesichert, Friday ist danach kurz offline.`;
    const btn = $("upd-install");
    const laeuft = window.FridayUpdate?.aktiv?.();
    btn.disabled = Boolean(laeuft);
    btn.textContent = laeuft ? "Update läuft …" : "⬇ Jetzt installieren";
  }
  $("upd-check")?.addEventListener("click", checkUpdateInfo);
  $("upd-install")?.addEventListener("click", async () => {
    if (!einstUpdate) return;
    const btn = $("upd-install");
    btn.disabled = true; btn.textContent = "Startet …";
    const ok = await installUpdate(einstUpdate);
    if (ok) { btn.textContent = "Update läuft …"; $("upd-info").textContent = `Installiere Version ${einstUpdate.latest} …`; }
    else { btn.disabled = false; btn.textContent = "⬇ Jetzt installieren"; }
  });
  // GitHub-Schlüssel (nur nötig, wenn das Repo privat ist). Der Schlüssel selbst kommt nie zurück.
  function showGhKey(k) {
    const el = $("gh-info"); if (!el || !k) return;
    el.textContent = k.set ? `GitHub-Schlüssel: ✓ eingetragen${k.source === "env" ? " (in der .env)" : ""}` : "GitHub-Schlüssel: keiner (reicht, solange das Repo öffentlich ist)";
    $("gh-forget")?.classList.toggle("hidden", k.source !== "dashboard");
  }
  $("gh-save")?.addEventListener("click", async () => {
    const inp = $("gh-token"), btn = $("gh-save");
    const token = inp.value.trim(); if (!token) return;
    btn.disabled = true; btn.textContent = "Prüfe …";
    let r;
    try { r = await (await api("/api/update/schluessel", { method: "POST", body: JSON.stringify({ token }) })).json(); } catch { r = { error: "Friday ist nicht erreichbar." }; }
    btn.disabled = false; btn.textContent = "Speichern";
    if (!r.ok) { alert(r.error || "Das hat nicht geklappt."); return; }
    inp.value = "";
    showGhKey(r);
    checkUpdateInfo();
  });
  $("gh-forget")?.addEventListener("click", async () => {
    if (!confirm("GitHub-Schlüssel entfernen? Bei einem privaten Repo klappen Updates dann nicht mehr.")) return;
    try { showGhKey(await (await api("/api/update/schluessel/vergessen", { method: "POST" })).json()); checkUpdateInfo(); } catch { /* später */ }
  });
  // Sobald die Einstellungen sichtbar werden: Server-Werte und Update-Stand holen.
  const settingsSheet = $("settings");
  if (settingsSheet) new MutationObserver(() => { if (!settingsSheet.classList.contains("hidden")) { loadServerSettings(); checkUpdateInfo(); } }).observe(settingsSheet, { attributes: true, attributeFilter: ["class"] });

  // ---------- Textgröße ----------
  function applyTextSize(v) {
    const map = { s: "0.92", m: "1", l: "1.1", xl: "1.2" };
    document.documentElement.style.zoom = map[v] || map.m;
    storage.set("friday_textsize", v);
    const s = $("text-size"); if (s) s.value = v;
  }
  $("text-size")?.addEventListener("change", (e) => applyTextSize(e.target.value));
  applyTextSize(storage.get("friday_textsize") || "m");

  // ---------- Globus-Stil: Echt / Hologramm ----------
  function applyGlobeStyle(v) {
    document.body.classList.toggle("globe-holo", v === "holo");
    storage.set("friday_globestyle", v);
    const s = $("globe-style"); if (s) s.value = v;
    window.dispatchEvent(new Event("friday-settings"));
  }
  $("globe-style")?.addEventListener("change", (e) => applyGlobeStyle(e.target.value));
  applyGlobeStyle(storage.get("friday_globestyle") || "echt");

  // Gespeicherte Vorlieben anwenden.
  // Einmalige Umstellung auf Mockup-Orange (falls noch ein altes Theme gespeichert war).
  if (!storage.get("friday_theme_mockup")) { applyTheme("orange"); storage.set("friday_theme_mockup", "1"); }
  else applyTheme(storage.get("friday_theme") || "orange");
  if (storage.get("friday_amoled") === "1") { applyAmoled(true); const a = $("amoled-toggle"); if (a) a.checked = true; }

  // ---------- Stimme: Auswahl, Tempo, Tonhöhe ----------
  function fillVoices() {
    const sel = $("voice-select");
    if (!sel || !("speechSynthesis" in window)) return;
    const voices = speechSynthesis.getVoices();
    pickVoice();
    const aktiv = systemStimme ? SYSTEMSTIMME : germanVoice ? stimmKey(germanVoice) : "";
    let sprachName = (c) => c;
    try { const dn = new Intl.DisplayNames(["de"], { type: "language" }); sprachName = (c) => dn.of(c) || c; } catch { /* alter Browser */ }
    const gruppen = new Map();
    for (const v of voices) {
      const code = String(v.lang || "?").replace("_", "-").split("-")[0].toLowerCase();
      if (!gruppen.has(code)) gruppen.set(code, []);
      gruppen.get(code).push(v);
    }
    const reihe = (c) => (c === "de" ? 0 : c === "en" ? 1 : 2);
    const codes = [...gruppen.keys()].sort((a, b) => reihe(a) - reihe(b) || sprachName(a).localeCompare(sprachName(b), "de"));
    const option = (v) => {
      const art = stimmArt(v);
      const land = String(v.lang || "").replace("_", "-").split("-")[1];
      const extra = [art.rang >= 2 || art.rang <= 0 || art.text === "Online" ? art.text : "", land && land !== "DE" ? land : ""].filter(Boolean).join(", ");
      const stern = art.rang >= 3 ? "★ " : art.rang === 2 ? "☆ " : "";
      return `<option value="${escapeHtml(stimmKey(v))}"${stimmKey(v) === aktiv ? " selected" : ""}>${stern}${escapeHtml(stimmName(v))}${extra ? ` · ${escapeHtml(extra)}` : ""}</option>`;
    };
    sel.innerHTML = codes.map((c) => {
      const liste = gruppen.get(c).sort((a, b) => stimmArt(b).rang - stimmArt(a).rang || stimmName(a).localeCompare(stimmName(b), "de"));
      const titel = c === "de" ? `Deutsch (${liste.length})` : `${sprachName(c)} (${liste.length})${c === "en" ? "" : " – spricht mit Akzent"}`;
      const sys = c === "de" ? `<option value="${SYSTEMSTIMME}"${aktiv === SYSTEMSTIMME ? " selected" : ""}>⚙︎ Systemstimme (wie in den ${AUF_IOS ? "iPhone" : "Mac"}-Einstellungen)</option>` : "";
      return `<optgroup label="${escapeHtml(titel)}">${sys}${liste.map(option).join("")}</optgroup>`;
    }).join("");
    if (!gruppen.has("de")) sel.insertAdjacentHTML("afterbegin", `<option value="${SYSTEMSTIMME}"${aktiv === SYSTEMSTIMME ? " selected" : ""}>⚙︎ Systemstimme</option>`);
    const info = $("voice-info");
    if (info) {
      const de = gruppen.get("de") || [];
      const gut = de.filter((v) => stimmArt(v).rang >= 2).length;
      info.innerHTML = voices.length
        ? `${voices.length} Stimmen auf diesem Gerät, davon <b>${de.length} auf Deutsch</b>${gut ? ` (${gut} in Premium/Erweitert ★)` : " – noch keine Premium-Stimme geladen"}.`
        : "Dieses Gerät meldet noch keine Stimmen. Tippe auf „Liste neu laden“.";
      if (AUF_IOS) info.innerHTML += `<br><b>iPhone:</b> Safari zeigt Webseiten nur einen Teil deiner geladenen Stimmen. Nimm oben <b>„⚙︎ Systemstimme“</b> und wähle die Stimme im iPhone aus: Einstellungen → Bedienungshilfen → Gesprochene Inhalte → Stimmen → Deutsch → Stimme antippen (Häkchen). Danach Friday ganz schließen und neu öffnen.`;
    }
  }
  if ("speechSynthesis" in window) { fillVoices(); speechSynthesis.addEventListener?.("voiceschanged", fillVoices); }
  $("voice-reload")?.addEventListener("click", () => { fillVoices(); setTimeout(fillVoices, 600); });
  // Gerätestimme kurz probehören.
  function probeGeraet() {
    if (!("speechSynthesis" in window) || (!germanVoice && !systemStimme)) return;
    try {
      speechSynthesis.cancel();
      const de = systemStimme || /^de/i.test(germanVoice.lang);
      const name = germanVoice ? stimmName(germanVoice) : "Friday";
      const u = new SpeechSynthesisUtterance(de ? `Hallo ${status.name || "Boss"}, ich bin ${name}.` : `Hello, I am ${name}.`);
      if (germanVoice) { u.voice = germanVoice; u.lang = germanVoice.lang; } else u.lang = "de-DE";
      u.rate = Number(storage.get("friday_rate")) || 1.05;
      u.pitch = Number(storage.get("friday_pitch")) || 1;
      u.volume = Math.min(1, Math.max(0.05, Number(storage.get("friday_lautstaerke")) || 1));
      speechSynthesis.speak(u);
    } catch { /* egal */ }
  }
  $("voice-select")?.addEventListener("change", (e) => { storage.set("friday_voice", e.target.value); pickVoice(); probeGeraet(); });
  $("voice-probe")?.addEventListener("click", probeGeraet);
  $("voice-rate")?.addEventListener("input", (e) => storage.set("friday_rate", e.target.value));
  $("voice-pitch")?.addEventListener("input", (e) => storage.set("friday_pitch", e.target.value));
  { const r = storage.get("friday_rate"); if (r && $("voice-rate")) $("voice-rate").value = r; const p = storage.get("friday_pitch"); if (p && $("voice-pitch")) $("voice-pitch").value = p; }
  $("voice-test")?.addEventListener("click", () => say(`${tagesGruss()}, ${status.name || "Boss"}. So klinge ich jetzt.`));
  $("brain-btn")?.addEventListener("click", () => { openSheet("brain"); loadBrain(); });
  $("brain-x")?.addEventListener("click", () => closeSheet("brain"));
  $("apps-btn")?.addEventListener("click", () => { openSheet("apps"); buildApps(); });
  $("apps-x")?.addEventListener("click", () => closeSheet("apps"));
  $("organizer-btn")?.addEventListener("click", () => { openSheet("organizer"); loadOrganizer(); });
  $("organizer-x")?.addEventListener("click", () => closeSheet("organizer"));

  // ---------- Organizer: Aufgaben + Einkaufsliste ----------
  async function loadOrganizer() { renderOrg("task", "/api/tasks"); renderOrg("shop", "/api/shopping"); }
  async function renderOrg(kind, url) {
    const list = $(kind + "-list");
    if (!list) return;
    try {
      const items = await (await api(url)).json();
      list.innerHTML = items.length ? items.map((i) =>
        `<li class="org-item${i.done ? " done" : ""}" data-id="${i.id}"><button class="org-check" aria-label="Erledigt">${i.done ? "☑" : "☐"}</button><span>${escapeHtml(i.text)}</span>${i.grossauftrag ? `<button class="org-ga org-ga-${escapeHtml(i.grossauftrag.status)}" data-ga="${escapeHtml(i.grossauftrag.id)}" title="Friday erledigt diesen Auftrag selbst – Fortschritt ansehen">${i.grossauftrag.status === "fertig" ? "✓" : i.grossauftrag.status === "teilweise" ? "◐" : i.grossauftrag.status === "fehler" ? "✗" : "⚙"} ${i.grossauftrag.fertig}/${i.grossauftrag.gesamt}</button>` : ""}<button class="org-del" aria-label="Löschen">✕</button></li>`).join("")
        : '<li class="muted">Nichts hier.</li>';
    } catch { list.innerHTML = '<li class="muted">Nicht erreichbar.</li>'; }
  }
  function orgHandlers(kind, base) {
    $(kind + "-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const inp = $(kind + "-input"); const text = inp.value.trim(); if (!text) return;
      inp.value = "";
      const neu = await (await api(base, { method: "POST", body: JSON.stringify({ text }) })).json().catch(() => ({}));
      renderOrg(kind, base);
      // Auftrag mit mehreren Teilen: Friday legt sofort los und zeigt den Fortschritt.
      if (neu?.grossauftrag?.id) window.FridayGrossauftrag?.open(neu.grossauftrag.id);
    });
    $(kind + "-list")?.addEventListener("click", async (e) => {
      const li = e.target.closest(".org-item"); if (!li) return;
      const id = li.dataset.id;
      const ga = e.target.closest(".org-ga");
      if (ga) { window.FridayGrossauftrag?.open(ga.dataset.ga); return; }
      if (e.target.closest(".org-check")) { await api(`${base}/${id}`, { method: "PATCH" }); renderOrg(kind, base); }
      else if (e.target.closest(".org-del")) { await api(`${base}/${id}`, { method: "DELETE" }); renderOrg(kind, base); }
    });
  }
  orgHandlers("task", "/api/tasks");
  orgHandlers("shop", "/api/shopping");

  // ---------- Navigation (Seitenleiste + Schnellzugriff) ----------
  function navTo(where, el) {
    document.querySelectorAll(".nav-item").forEach((n) => n.classList.toggle("active", n.dataset.nav === where));
    switch (where) {
      case "home": try { window.scrollTo({ top: 0, behavior: "smooth" }); } catch { window.scrollTo(0, 0); } break;
      case "chat": $("text")?.focus(); break;
      case "kalender": openSheet("kalender"); loadKalender(); break;
      case "aufgaben": openSheet("organizer"); loadOrganizer(); break;
      case "dateien": openSheet("dateien"); break;
      case "wissen": openSheet("wissen"); loadBrain(); break;
      case "archiv": window.FridayArchiv?.open(); break;
      case "system": openSheet("brain"); loadBrain(); break;
      case "einstellungen": openSheet("settings"); break;
      case "websuche": { const t = $("text"); if (t) { t.value = ""; t.placeholder = "Was soll Friday im Web suchen?"; t.focus(); } break; }
    }
  }
  document.querySelectorAll("[data-nav]").forEach((b) => b.addEventListener("click", () => navTo(b.dataset.nav, b)));
  // Dienste in der Sidebar (Amazon/Netflix/YouTube) öffnen
  document.querySelectorAll(".nav-svc[data-url]").forEach((b) => b.addEventListener("click", () => {
    const u = b.dataset.url; try { window.open(u, "_blank", "noopener"); } catch { location.href = u; }
  }));

  // ---------- Begrüßung nach Tageszeit ----------
  // Morgens (4–11 Uhr) „Guten Morgen“, mittags/nachmittags (11–18 Uhr) „Guten Tag“, abends und nachts „Guten Abend“.
  function setGreeting() {
    const g = $("greeting"); if (!g) return;
    g.textContent = `${tagesGruss()}, ${status.name || "Boss"}.`;
  }
  setGreeting(); setInterval(setGreeting, 10 * 60000);
  window.addEventListener("friday-status", setGreeting);

  // ---------- "Heute" + Schnellzugriff-Zähler ----------
  async function loadToday() {
    try {
      const [rem, tasks] = await Promise.all([
        (await api("/api/reminders")).json(),
        (await api("/api/tasks")).json(),
      ]);
      const today = new Date().toDateString();
      const items = rem.filter((r) => new Date(r.due).toDateString() === today)
        .sort((a, b) => a.due.localeCompare(b.due))
        .map((r) => ({ t: r.text, z: new Date(r.due).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }) }));
      const tl = $("today-list");
      if (tl) tl.innerHTML = items.length
        ? items.map((i) => `<li class="todayrow"><span>${escapeHtml(i.t)}</span><small>${i.z}</small></li>`).join("")
        : '<li class="muted">Nichts geplant</li>';
      const open = tasks.filter((t) => !t.done).length;
      if ($("q-auf")) $("q-auf").textContent = `${open} offen`;
      const next = rem.filter((r) => new Date(r.due) >= new Date()).sort((a, b) => a.due.localeCompare(b.due))[0];
      if ($("q-kal")) $("q-kal").textContent = next ? new Date(next.due).toLocaleString("de-DE", { weekday: "short", hour: "2-digit", minute: "2-digit" }) : "Kein Termin";
    } catch { /* still */ }
  }
  setInterval(() => token && loadToday(), 60000);

  // ---------- Kalender-Sheet ----------
  $("kalender-x")?.addEventListener("click", () => closeSheet("kalender"));
  async function loadKalender() {
    const list = $("kal-list"); if (!list) return;
    try {
      const rem = await (await api("/api/reminders")).json();
      list.innerHTML = rem.length ? rem.sort((a, b) => a.due.localeCompare(b.due)).map((r) =>
        `<li class="org-item" data-id="${r.id}"><span>${escapeHtml(r.text)}</span><small class="muted" style="margin:0 8px">${new Date(r.due).toLocaleString("de-DE", { weekday: "short", hour: "2-digit", minute: "2-digit" })}</small><button class="org-del">✕</button></li>`).join("")
        : '<li class="muted">Keine Termine.</li>';
    } catch { list.innerHTML = '<li class="muted">Nicht erreichbar.</li>'; }
  }
  $("kal-form")?.addEventListener("submit", async (e) => {
    e.preventDefault(); const inp = $("kal-input"); const text = inp.value.trim(); if (!text) return;
    inp.value = ""; await api("/api/reminders", { method: "POST", body: JSON.stringify({ text }) }); loadKalender(); loadToday();
  });
  $("kal-list")?.addEventListener("click", async (e) => {
    const li = e.target.closest(".org-item"); if (!li || !e.target.closest(".org-del")) return;
    await api(`/api/reminders/${li.dataset.id}`, { method: "DELETE" }); loadKalender(); loadToday();
  });

  // ---------- Dateien-Sheet (v1.176.0: Treffer antippbar) ----------
  // Tipp auf einen Treffer: am Mac öffnet er sich in der passenden App (dort auch bearbeiten),
  // auf dem iPhone/iPad wird er im Browser angezeigt. Der Server kennt nur Treffer-Nummern, keine Pfade vom Browser.
  const AM_HANDY = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent) && !/^(127\.0\.0\.1|localhost)$/.test(location.hostname));
  const DATEI_ICON = (t) => t.istOrdner ? "📁" : ({ pdf: "📕", numbers: "📊", xlsx: "📊", xls: "📊", csv: "📊", pages: "📝", docx: "📝", doc: "📝", txt: "📝", key: "📽", pptx: "📽", jpg: "🖼", jpeg: "🖼", png: "🖼", heic: "🖼", mp4: "🎬", mov: "🎬", mp3: "🎵", m4a: "🎵" }[t.endung] || "📄");
  const kb = (b) => (b == null ? "" : b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1048576).toFixed(1).replace(".", ",")} MB`);
  let dateiTreffer = [];
  function zeigeDateien(r) {
    const list = $("file-list"); if (!list) return;
    if (r && r.online === false) { list.innerHTML = '<li class="muted">Mac nicht verbunden.</li>'; return; }
    if (r?.error) { list.innerHTML = `<li class="muted">${escapeHtml(r.error)}</li>`; return; }
    dateiTreffer = r?.treffer || [];
    if (!dateiTreffer.length) { list.innerHTML = '<li class="muted">Nichts gefunden.</li>'; return; }
    list.innerHTML = dateiTreffer.map((t) => `<li class="filerow datei-treffer" data-id="${escapeHtml(t.id)}">
      ${(() => { const inhalt = `<span class="datei-icon">${DATEI_ICON(t)}</span><span class="datei-text"><b>${escapeHtml(t.name)}</b><small class="muted">${escapeHtml([t.ordner, kb(t.groesse)].filter(Boolean).join(" · "))}</small></span>`;
        return AM_HANDY && t.ansehen ? `<a class="datei-haupt" href="${escapeHtml(t.ansehen)}" target="_blank" rel="noopener" title="Ansehen">${inhalt}</a>` : `<button type="button" class="datei-haupt" data-art="mac" title="Am Mac öffnen">${inhalt}</button>`; })()}
      <span class="datei-knoepfe">
        <button type="button" class="chip datei-k" data-art="mac" title="Am Mac in der passenden App öffnen – dort kannst du sie bearbeiten">🖥 Am Mac öffnen</button>
        ${t.ansehen ? `<a class="chip datei-k" href="${escapeHtml(t.ansehen)}" target="_blank" rel="noopener" title="Hier im Browser anzeigen">👁 Ansehen</a><a class="chip datei-k" href="${escapeHtml(t.laden)}" download="${escapeHtml(t.name)}" title="Auf dieses Gerät laden">⬇ Laden</a>` : ""}
        <button type="button" class="chip datei-k" data-art="finder" title="Im Finder zeigen">📂 Finder</button>
      </span><small class="datei-status muted" aria-live="polite"></small></li>`).join("");
  }
  async function dateiAktion(li, art) {
    const id = li.dataset.id; if (!dateiTreffer.some((x) => x.id === id)) return;
    const status = li.querySelector(".datei-status");
    const melde = (txt) => { if (status) status.textContent = txt; };
    try {
      melde("Öffne am Mac …");
      const r = await (await api(`/api/find/${encodeURIComponent(id)}/oeffnen`, { method: "POST", body: JSON.stringify({ art: art === "finder" ? "finder" : "oeffnen" }) })).json();
      melde(r.ok ? (art === "finder" ? "Im Finder gezeigt." : "Am Mac geöffnet – dort kannst du sie bearbeiten.") : (r.error || "Hat nicht geklappt."));
    } catch { melde("Fehler – ist der Mac erreichbar?"); }
  }
  async function zeigeLetzteDateien() {
    openSheet("dateien");
    try {
      const r = await (await api("/api/find/letzte")).json();
      if (r.treffer?.length) { if ($("file-input") && r.q) $("file-input").value = r.q; zeigeDateien({ online: true, treffer: r.treffer }); }
    } catch { /* egal */ }
  }
  window.FridayDateien = { zeigeLetzte: zeigeLetzteDateien };
  $("dateien-x")?.addEventListener("click", () => closeSheet("dateien"));
  $("file-list")?.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-art]"); const li = e.target.closest(".datei-treffer");
    if (b && li) dateiAktion(li, b.dataset.art);
  });
  $("file-form")?.addEventListener("submit", async (e) => {
    e.preventDefault(); const q = $("file-input").value.trim(); const list = $("file-list"); if (!q || !list) return;
    list.innerHTML = '<li class="muted">Suche...</li>';
    try { zeigeDateien(await (await api(`/api/find?q=${encodeURIComponent(q)}`)).json()); }
    catch { list.innerHTML = '<li class="muted">Fehler.</li>'; }
  });

  const APPS = [
    { n: "YouTube", d: "youtube.com", u: "https://www.youtube.com" },
    { n: "Netflix", d: "netflix.com", u: "https://www.netflix.com" },
    { n: "Amazon", d: "amazon.de", u: "https://www.amazon.de" },
    { n: "Prime Video", d: "primevideo.com", u: "https://www.primevideo.com" },
    { n: "Disney+", d: "disneyplus.com", u: "https://www.disneyplus.com" },
    { n: "Spotify", d: "spotify.com", u: "https://open.spotify.com" },
    { n: "Apple Music", d: "music.apple.com", u: "https://music.apple.com" },
    { n: "YouTube Music", d: "music.youtube.com", u: "https://music.youtube.com" },
    { n: "Twitch", d: "twitch.tv", u: "https://www.twitch.tv" },
    { n: "TikTok", d: "tiktok.com", u: "https://www.tiktok.com" },
    { n: "Instagram", d: "instagram.com", u: "https://www.instagram.com" },
    { n: "WhatsApp", d: "whatsapp.com", u: "https://web.whatsapp.com" },
    { n: "Telegram", d: "telegram.org", u: "https://web.telegram.org" },
    { n: "Gmail", d: "gmail.com", u: "https://mail.google.com" },
    { n: "Google", d: "google.com", u: "https://www.google.com" },
    { n: "Maps", d: "google.com/maps", u: "https://maps.google.com" },
    { n: "X", d: "x.com", u: "https://x.com" },
    { n: "Facebook", d: "facebook.com", u: "https://www.facebook.com" },
    { n: "Reddit", d: "reddit.com", u: "https://www.reddit.com" },
    { n: "ChatGPT", d: "chatgpt.com", u: "https://chatgpt.com" },
    { n: "eBay", d: "ebay.de", u: "https://www.ebay.de" },
    { n: "PayPal", d: "paypal.com", u: "https://www.paypal.com" },
    { n: "DAZN", d: "dazn.com", u: "https://www.dazn.com" },
    { n: "Wetter", d: "wetter.com", u: "https://www.wetter.com" },
  ];
  let appsBuilt = false;
  function buildApps() {
    const grid = $("apps-grid");
    if (!grid || appsBuilt) return;
    grid.innerHTML = APPS.map((a) =>
      `<a class="app-tile" href="${a.u}" target="_blank" rel="noopener noreferrer">
        <img loading="lazy" src="https://www.google.com/s2/favicons?domain=${encodeURIComponent(a.d)}&sz=64" alt="" width="40" height="40">
        <span>${escapeHtml(a.n)}</span></a>`).join("");
    appsBuilt = true;
  }
  $("briefing-btn2")?.addEventListener("click", () => { closeSheet("settings"); send("Gib mir mein Briefing."); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") { closeSheet("settings"); closeSheet("brain"); closeSheet("wissen"); } });
  document.querySelectorAll(".sheet").forEach((sh) => sh.addEventListener("click", (e) => { if (e.target === sh) sh.classList.add("hidden"); }));

  async function loadBrain() {
    const box = $("brain-memory");
    if (box) {
      try {
        const mem = await (await api("/api/memory")).json();
        const addRow = `<div class="mem-add"><input id="mem-add-input" type="text" placeholder="Etwas dauerhaft merken..." maxlength="300"><button id="mem-add-btn" class="chip">Merken</button></div>`;
        const head = `<div class="muted" style="margin-bottom:6px">${mem.length} ${mem.length === 1 ? "Eintrag" : "Einträge"} · bleiben dauerhaft gespeichert</div>`;
        const list = mem.length
          ? mem.slice().reverse().map((m) => {
              const d = m.created ? new Date(m.created).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "2-digit" }) : "";
              return `<div class="brain-mem-item"><span>${escapeHtml(m.text)}${d ? ` <small class="muted">· ${d}</small>` : ""}</span><button class="mem-del" data-id="${escapeHtml(m.id)}" title="Löschen">✕</button></div>`;
            }).join("")
          : '<span class="muted">Noch nichts gemerkt. Trag hier etwas ein oder sag "Merk dir ...".</span>';
        box.innerHTML = addRow + head + list;
      } catch { box.textContent = "Gedächtnis nicht erreichbar."; }
    }
    if ($("st-screen")) setBadge("st-screen", status.agent?.online, "verfügbar", "Mac aus");
  }
  async function addMemoryFromUI() {
    const inp = $("mem-add-input");
    const text = inp?.value.trim();
    if (!text) return;
    try { await api("/api/memory", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }) }); } catch {}
    if (inp) inp.value = "";
    loadBrain();
  }
  // ---------- Wissen = Fridays Datenbank: alles, was gesprochen und gemacht wurde ----------
  const W_ICON = { gespraech: "💬", aktion: "⚡", gedaechtnis: "🧠", aufgabe: "✅", erinnerung: "⏰", einkauf: "🛒", dokument: "📄", notiz: "📝", idee: "💡", entscheidung: "⚖️", ziel: "🎯", mission: "🚀", geraet: "🔌", vorrat: "🥫", lernen: "🎓",
    kauf: "🛍️", produkt: "🏷️", gegenrede: "😈", ablauf: "🔁", werkzeug: "🛠️", unterlage: "🗂️", datei: "📚", webseite: "🌐", spiel: "🎮", protokoll: "📜", lexikon: "📖" };
  const W_NAME = { gespraech: "Gespräche", aktion: "Aktionen", gedaechtnis: "Gemerkt", aufgabe: "Aufgaben", erinnerung: "Erinnerungen", einkauf: "Einkauf", dokument: "Dokumente", notiz: "Notizen", idee: "Ideen", entscheidung: "Entscheidungen", ziel: "Ziele", mission: "Missionen", geraet: "Geräte", vorrat: "Vorrat", lernen: "Lernstapel",
    kauf: "Kaufberater", produkt: "Produkte", gegenrede: "Gegenrede", ablauf: "Abläufe", werkzeug: "Werkzeug-Einsätze", unterlage: "Lern-Archiv", datei: "Eigene Dateien", webseite: "Webseiten", spiel: "Spiele", protokoll: "Protokolle", lexikon: "Lexikon" };
  const W_KANAL = { web: "Dashboard", telegram: "Telegram", siri: "Siri", briefing: "Briefing" };
  let wTyp = "", wQ = "", wLetztes = "", wSuchTimer = null, wLaedt = false;
  const wMark = (t) => {
    const h = escapeHtml(t || "");
    if (!wQ) return h;
    const q = escapeHtml(wQ).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return h.replace(new RegExp(q, "gi"), (m) => `<mark>${m}</mark>`);
  };
  const wTagName = (d) => {
    const heute = new Date(); const gestern = new Date(Date.now() - 864e5);
    const gleich = (a, b) => a.toDateString() === b.toDateString();
    if (gleich(d, heute)) return "Heute";
    if (gleich(d, gestern)) return "Gestern";
    return d.toLocaleDateString("de-DE", { weekday: "long", day: "2-digit", month: "long", year: "numeric" });
  };
  function wEintrag(e) {
    const d = new Date(e.at);
    const zeit = e.alt ? "früher" : d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
    let haupt = "", neben = "";
    if (e.typ === "gespraech") {
      haupt = `${wMark(e.frage || "(ohne Text)")}<span class="kanal">${escapeHtml(W_KANAL[e.kanal] || e.kanal || "")}</span>`;
      neben = e.antwort ? `<div class="antwort" title="Antippen zum Aufklappen">${wMark(e.antwort)}</div>` : "";
    } else if (e.typ === "erinnerung") {
      haupt = wMark(e.text);
      if (e.faellig) neben = `<div class="antwort">fällig ${escapeHtml(new Date(e.faellig).toLocaleString("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }))}</div>`;
    } else if (e.typ === "dokument") {
      haupt = `${wMark(e.text)}<span class="kanal">${e.art === "fragebogen" ? "Fragebogen" : "Dokument"}${e.info ? ` · ${escapeHtml(e.info)}` : ""}</span>`;
      neben = `<div class="antwort">${wMark((e.inhalt || "").slice(0, 400))}</div>`;
      return `<div class="wissen-e wissen-dok" data-dok="${escapeHtml(e.id)}" role="button" tabindex="0" title="Öffnen"><span class="ico">${e.art === "fragebogen" ? "📝" : "📄"}</span><div><div class="frage">${haupt}</div>${neben}</div><span class="zeit">${zeit}</span></div>`;
    } else {
      haupt = wMark(e.text);
      if (e.typ === "aktion" && e.art) haupt += `<span class="kanal">${escapeHtml(e.art)}</span>`;
      else if (e.info) haupt += `<span class="kanal">${escapeHtml(e.info)}</span>`;
      if (e.typ !== "gedaechtnis" && e.typ !== "aktion" && W_NAME[e.typ] && !wTyp) haupt += `<span class="kanal db-quelle">${escapeHtml(W_NAME[e.typ])}</span>`;
      if (e.inhalt) neben = `<div class="antwort" title="Antippen zum Aufklappen">${wMark(String(e.inhalt).slice(0, 1200))}</div>`;
    }
    const weg = e.typ === "notiz" && e.id ? `<button class="db-weg" type="button" data-notiz="${escapeHtml(e.id)}" title="Notiz löschen" aria-label="Notiz löschen">✕</button>` : "";
    return `<div class="wissen-e${e.erledigt ? " erledigt" : ""}" data-typ="${escapeHtml(e.typ)}"><span class="ico">${W_ICON[e.typ] || "•"}</span><div><div class="frage">${haupt}</div>${neben}</div><span class="zeit">${zeit}${weg}</span></div>`;
  }
  async function ladeWissen(weiter = false) {
    if (wLaedt) return;
    wLaedt = true;
    const liste = $("wissen-liste");
    // v1.156.0: Lexikon (eingebautes Wissen) hat eine eigene Ansicht in datenbank.js.
    if (wTyp === "lexikon" && window.FridayDatenbank?.lexikon) {
      try { $("wissen-mehr")?.classList.add("hidden"); await window.FridayDatenbank.lexikon(liste, wQ, weiter); } finally { wLaedt = false; }
      return;
    }
    if (!weiter) { wLetztes = ""; if (liste) liste.innerHTML = '<span class="muted">Lade …</span>'; }
    try {
      const u = new URLSearchParams({ typ: wTyp, q: wQ, limit: "120" });
      if (weiter && wLetztes) u.set("vor", wLetztes);
      const d = await (await api("/api/wissen/datenbank?" + u)).json();
      if (!weiter) { window.FridayDatenbank?.kern(); window.FridayDatenbank?.lexikonTreffer?.(wQ); }
      const tr = $("wissen-treffer");
      if (tr) tr.textContent = wQ || wTyp ? `${d.treffer || 0} Treffer${wTyp ? ` in ${W_NAME[wTyp] || wTyp}` : ""}${wQ ? ` zu „${wQ}“` : ""}` : "";
      let html = "", letzterTag = weiter && liste?.dataset.tag ? liste.dataset.tag : "";
      for (const e of d.eintraege || []) {
        const tag = e.alt ? "Ältere Gespräche" : wTagName(new Date(e.at));
        if (tag !== letzterTag) { html += `<div class="wissen-tag">${escapeHtml(tag)}</div>`; letzterTag = tag; }
        html += wEintrag(e);
      }
      if (liste) {
        liste.dataset.tag = letzterTag;
        if (!weiter) liste.innerHTML = html || `<span class="muted">${wQ ? `Nichts gefunden zu „${escapeHtml(wQ)}“.` : wTyp ? `Noch keine ${W_NAME[wTyp]} gespeichert.` : "Noch nichts gespeichert. Ab jetzt landet hier alles, was du mit Friday besprichst."}</span>`;
        else liste.insertAdjacentHTML("beforeend", html);
      }
      const l = d.eintraege || [];
      if (l.length) wLetztes = l[l.length - 1].at;
      $("wissen-mehr")?.classList.toggle("hidden", !d.mehr);
    } catch {
      if (liste && !weiter) liste.innerHTML = '<span class="muted">Datenbank nicht erreichbar.</span>';
    } finally { wLaedt = false; }
  }
  // v9.7.0: Datenbank-Reiter im System-Fenster sichtbar → Liste laden (nur wenn das Fenster offen ist).
  window.addEventListener("friday-sz-reiter", (e) => { if (e.detail === "datenbank" && !$("brain")?.classList.contains("hidden")) ladeWissen(); });
  $("wissen-mehr")?.addEventListener("click", () => ladeWissen(true));
  $("wissen-q")?.addEventListener("input", (e) => { clearTimeout(wSuchTimer); wSuchTimer = setTimeout(() => { wQ = e.target.value.trim(); ladeWissen(); }, 250); });
  $("wissen-filter")?.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-typ]");
    if (!b) return;
    wTyp = b.dataset.typ;
    document.querySelectorAll("#wissen-filter button").forEach((x) => x.classList.toggle("active", x === b));
    ladeWissen();
  });
  $("wissen-liste")?.addEventListener("click", async (e) => {
    const weg = e.target.closest("[data-notiz]");
    if (weg) {
      try { await api("/api/wissen/notiz/" + encodeURIComponent(weg.dataset.notiz), { method: "DELETE" }); } catch { /* egal */ }
      ladeWissen(); return;
    }
    const dok = e.target.closest("[data-dok]");
    if (dok) { window.FridayDokumente?.oeffne(dok.dataset.dok); return; }
    const a = e.target.closest(".antwort"); if (a) a.classList.toggle("offen");
  });
  $("wissen-csv")?.addEventListener("click", async () => {
    try {
      const blob = await (await api("/api/wissen/export?" + new URLSearchParams({ format: "csv", typ: wTyp, q: wQ }))).blob();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `friday-datenbank-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    } catch { /* egal */ }
  });
  // Von außen (Speicher-Karte, Themen, Sprachbefehl): Filter oder Suche setzen.
  window.FridayWissen = {
    oeffne(q = "", typ = "") {
      wQ = String(q || ""); wTyp = String(typ || "");
      openSheet("wissen");
      const f = $("wissen-q"); if (f) f.value = wQ;
      document.querySelectorAll("#wissen-filter button").forEach((x) => x.classList.toggle("active", x.dataset.typ === wTyp));
      ladeWissen();
    },
    typ(t) { wTyp = t || ""; document.querySelectorAll("#wissen-filter button").forEach((x) => x.classList.toggle("active", x.dataset.typ === wTyp)); ladeWissen(); },
    suche(q) { wQ = String(q || ""); const f = $("wissen-q"); if (f) f.value = wQ; ladeWissen(); },
    neu() { ladeWissen(); },
    get aktiverTyp() { return wTyp; },
    get suchtext() { return wQ; },
  };
  $("wissen-export")?.addEventListener("click", async () => {
    try {
      const blob = await (await api("/api/wissen/export")).blob();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `friday-datenbank-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    } catch { /* egal */ }
  });

  $("brain-memory")?.addEventListener("click", async (e) => {
    const del = e.target.closest(".mem-del");
    if (del) { try { await api("/api/memory/" + encodeURIComponent(del.dataset.id), { method: "DELETE" }); } catch {} loadBrain(); return; }
    if (e.target.id === "mem-add-btn") addMemoryFromUI();
  });
  $("brain-memory")?.addEventListener("keydown", (e) => { if (e.target.id === "mem-add-input" && e.key === "Enter") addMemoryFromUI(); });

  $("briefing-btn").addEventListener("click", () => send("Gib mir mein Briefing."));
  $("look-btn").addEventListener("click", () => send("Schau dir meinen Mac-Bildschirm an und sag mir kurz, was du siehst."));
  $("new-chat-btn").addEventListener("click", async () => {
    await api("/api/history/clear", { method: "POST" });
    $("transcript").innerHTML = "";
    setState("Neues Gespräch");
  });

  // v7.0.0: Schlüssel direkt unter dem Knopf zeigen (vorher landete er im versteckten Chat hinter den Einstellungen).
  $("key-btn").addEventListener("click", async () => {
    const knopf = $("key-btn");
    let box = $("key-box");
    if (!box) {
      box = document.createElement("div");
      box.id = "key-box";
      box.style.cssText = "flex-basis:100%;margin-top:8px;padding:10px 12px;border:1px solid color-mix(in srgb,var(--cyan) 50%,transparent);border-radius:12px;background:rgba(255,140,30,.06);font-size:13px;line-height:1.45";
      knopf.closest(".chips")?.after(box);
    }
    box.textContent = "Lade Schlüssel …";
    try {
      const r = await api("/api/shortcut-token");
      const { token: key } = await r.json();
      if (!key) throw new Error("Kein Schlüssel in der .env (SHORTCUT_TOKEN)");
      box.innerHTML = `<div style="margin-bottom:6px">Dein Kurzbefehl-Schlüssel für Siri, Apple Watch und Gesundheit. Nicht weitergeben, Boss.</div>
        <input id="key-feld" readonly style="width:100%;box-sizing:border-box;font:13px ui-monospace,monospace;padding:8px;border-radius:8px;border:1px solid var(--line);background:rgba(0,0,0,.35);color:var(--text)">
        <div style="display:flex;gap:8px;margin-top:8px"><button id="key-kopieren" class="chip" type="button">📋 Kopieren</button><button id="key-zu" class="chip" type="button">Ausblenden</button></div>`;
      const feld = $("key-feld");
      feld.value = key;
      const kopieren = async () => {
        try { await navigator.clipboard.writeText(key); $("key-kopieren").textContent = "✓ Kopiert"; }
        catch { feld.focus(); feld.select(); feld.setSelectionRange(0, key.length); try { document.execCommand("copy"); $("key-kopieren").textContent = "✓ Kopiert"; } catch { $("key-kopieren").textContent = "Markiert – jetzt Kopieren tippen"; } }
      };
      $("key-kopieren").addEventListener("click", kopieren);
      $("key-zu").addEventListener("click", () => box.remove());
      feld.addEventListener("focus", () => feld.select());
    } catch (err) {
      box.textContent = `Konnte den Schlüssel nicht laden: ${err.message || err}`;
    }
  });

  $("translate-toggle").addEventListener("change", (e) => {
    $("translate-lang").classList.toggle("hidden", !e.target.checked);
  });

  // ---------- Updates ----------
  // Rot = neue Version da, Grün = aktuell, Grau = konnte nicht prüfen.
  let update = null;

  function showUpdate(kind, label, title) {
    $("update-btn").className = `update-btn upd-${kind}`;
    $("update-label").textContent = label;
    $("update-btn").title = title || label;
  }

  async function checkUpdate() {
    try {
      update = await (await api("/api/update")).json();
      if (update.error) showUpdate("unknown", "Updates prüfen", update.error);
      else if (update.available) showUpdate("new", `Update auf ${update.latest}`, `Neue Version ${update.latest} (du hast ${update.installed})`);
      else showUpdate("ok", `Aktuell · ${update.installed}`, "Friday ist auf dem neuesten Stand");
    } catch {
      showUpdate("unknown", "Updates prüfen", "Konnte nicht nach Updates suchen");
    }
  }
  setInterval(() => token && checkUpdate(), 6 * 3600000);

  $("update-btn").addEventListener("click", async () => {
    if ($("update-btn").classList.contains("upd-busy")) return;
    if (!update?.available) {
      showUpdate("busy", "Suche...");
      await checkUpdate();
      if (update?.error) addMessage("sys", update.error);
      return;
    }
    // v8.4.1: Keine Rückfrage per confirm() mehr. Safari am Mac zeigte im Vollbild dabei nur ein
    // graues/schwarzes Bild und die Seite hing. Das Update startet direkt, wie „Jetzt installieren“.
    await installUpdate(update);
  });
  // Startet das Update sofort (Kopf-Knopf und „Jetzt installieren“ in den Einstellungen).
  async function installUpdate(u) {
    let res;
    try { res = await (await api("/api/update", { method: "POST" })).json(); } catch { res = { error: "Friday ist nicht erreichbar." }; }
    if (res.error) { addMessage("sys", res.error); return false; }
    showUpdate("busy", "Update läuft...");
    addMessage("friday", `Ich spiele Version ${u.latest} ein und starte gleich neu, Boss.`);
    // Ladebalken zeigt Herunterladen → Sicherung → Installieren → Neustart und lädt am Ende neu.
    window.FridayUpdate?.start({ ziel: u.latest, von: u.installed });
    return true;
  }
  window.addEventListener("friday-update-ende", (e) => {
    if (e.detail?.ok === false) { if (e.detail.text) addMessage("sys", e.detail.text); checkUpdate(); checkUpdateInfo(); }
  });

  // ---------- Foto ----------
  $("camera-btn")?.addEventListener("click", () => $("photo")?.click());
  $("photo")?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    // v12.1.0: Auch PDFs (Rechnung, Vertrag, Brief). Friday liest sie und legt sie ins Dokumenten-Wissen.
    if (file.type === "application/pdf" || /\.pdf$/i.test(file.name || "")) {
      if (file.size > 8 * 1024 * 1024) { addMessage("sys", "Das PDF ist größer als 8 MB. Lege es bitte in den Ordner Friday-Wissen auf dem Mac, dann finde ich es dort."); e.target.value = ""; return; }
      const data = await new Promise((ok, nein) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1] || ""); r.onerror = () => nein(r.error); r.readAsDataURL(file); }).catch(() => "");
      if (!data) { addMessage("sys", "Das PDF ließ sich nicht lesen."); return; }
      pendingImage = { data, mediaType: "application/pdf", name: file.name || "Dokument.pdf" };
      const karte = document.createElement("div");
      karte.className = "pdf-vorschau";
      karte.textContent = `📄 ${file.name || "Dokument.pdf"} (${Math.max(1, Math.round(file.size / 1024))} KB)`;
      $("photo-preview").replaceChildren(karte);
      $("photo-preview").classList.remove("hidden");
      $("text").placeholder = "Was soll Friday mit dem PDF machen? (leer = Zusammenfassung)";
      $("text").focus();
      return;
    }
    pendingImage = await shrinkImage(file);
    const img = document.createElement("img");
    img.src = `data:${pendingImage.mediaType};base64,${pendingImage.data}`;
    $("photo-preview").replaceChildren(img);
    $("photo-preview").classList.remove("hidden");
    $("text").placeholder = "Was soll Friday zum Foto sagen?";
    $("text").focus();
  });

  function clearPhoto() {
    pendingImage = null;
    if ($("photo")) $("photo").value = "";
    $("photo-preview")?.classList.add("hidden");
    if ($("text")) $("text").placeholder = "Schreib Friday etwas...";
  }

  function shrinkImage(file) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(img.src);
        resolve({ mediaType: "image/jpeg", data: canvas.toDataURL("image/jpeg", 0.85).split(",")[1] });
      };
      img.onerror = reject;
      img.src = URL.createObjectURL(file);
    });
  }


  // ---------- Live-Kamera (deine eigene, mit Erlaubnis) ----------
  let camStream = null;
  let camFacing = "environment";

  // v15.0.0 iPhone (Kevin, 2× getestet: „Kamera zu, ‚spricht‘ steht da, aber kein Wort zu hören“): Nach einer
  // Live-Kamera im Browser (getUserMedia) bleibt der Ton auf dem iPhone stumm, auch mit Wartezeit. Darum nimmt
  // Fridays Auge auf dem iPhone die eingebaute iPhone-Kamera (Foto-Aufnahme): kein Live-Bild im Browser,
  // also bleibt der Lautsprecher frei. Mac/PC behalten die Live-Kamera.
  const AUGE_NATIV = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  let augeInput = null;
  function augeFotoAufnehmen() {
    if (!augeInput) {
      augeInput = document.createElement("input");
      augeInput.type = "file"; augeInput.accept = "image/*"; augeInput.setAttribute("capture", "environment");
      augeInput.hidden = true; augeInput.id = "camera-nativ";
      document.body.append(augeInput);
      augeInput.addEventListener("change", async () => {
        const file = augeInput.files?.[0];
        augeInput.value = "";
        if (!file) return;
        try {
          pendingImage = await shrinkImage(file);
        } catch { $("camera-hint").textContent = "Das Foto ließ sich nicht lesen. Versuch es noch einmal."; return; }
        closeCamera();
        diag.schritt("Fridays Auge: Foto mit der iPhone-Kamera aufgenommen");
        send("Was siehst du durch die Kamera?");
      });
    }
    augeInput.click();
  }

  async function startCamera() {
    if (AUGE_NATIV) {
      $("camera").classList.remove("hidden");
      $("camera").classList.add("auge-nativ");
      $("camera-video").classList.add("hidden");
      $("camera-switch")?.classList.add("hidden");
      $("camera-hint").textContent = "Tippe auf „Friday, was siehst du?“ – die iPhone-Kamera geht auf. Foto machen, „Foto verwenden“, dann antwortet Friday.";
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      addMessage("friday", "Dieser Browser gibt mir keinen Kamerazugriff, Boss.");
      return;
    }
    $("camera").classList.remove("hidden");
    try {
      stopCamera();
      camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: camFacing }, audio: false });
      $("camera-video").srcObject = camStream;
      $("camera-hint").textContent = 'Richte die Kamera auf etwas und tippe auf "Friday, was siehst du?".';
    } catch (err) {
      $("camera-hint").innerHTML = `<span class="error">Kein Zugriff auf die Kamera (${escapeHtml(err.name || "Fehler")}). Erlaube den Zugriff in den Browser-Einstellungen.</span>`;
    }
  }

  function stopCamera() {
    if (camStream) { camStream.getTracks().forEach((t) => t.stop()); camStream = null; }
    $("camera-video").srcObject = null;
  }

  function closeCamera() { stopCamera(); $("camera").classList.add("hidden"); }

  function grabFrame() {
    const v = $("camera-video");
    if (!v.videoWidth) return null;
    const scale = Math.min(1, 1280 / Math.max(v.videoWidth, v.videoHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(v.videoWidth * scale);
    canvas.height = Math.round(v.videoHeight * scale);
    canvas.getContext("2d").drawImage(v, 0, 0, canvas.width, canvas.height);
    return { mediaType: "image/jpeg", data: canvas.toDataURL("image/jpeg", 0.85).split(",")[1] };
  }

  $("camera-live-btn").addEventListener("click", startCamera);
  $("camera-x").addEventListener("click", closeCamera);
  $("camera-switch").addEventListener("click", () => { camFacing = camFacing === "environment" ? "user" : "environment"; startCamera(); });
  $("camera-shot").addEventListener("click", () => {
    if (AUGE_NATIV) { augeFotoAufnehmen(); return; } // iPhone: eingebaute Kamera (Tipp = Geste, sonst öffnet iOS sie nicht)
    const frame = grabFrame();
    if (!frame) { $("camera-hint").textContent = "Die Kamera ist noch nicht bereit, einen Moment."; return; }
    pendingImage = frame;
    closeCamera();
    send("Was siehst du durch die Kamera?");
  });
  // Für Friday Vision (vision.js): Standbild fragen, Stimme stoppen.
  window.Friday.askAboutImage = (frame, text) => { pendingImage = frame; return send(text); };
  window.Friday.stopSpeaking = () => { sprechNr++; try { speechSynthesis?.cancel(); } catch { /* egal */ } try { audio.pause(); } catch { /* egal */ } };

  // ---------- Sprachsteuerung (v1.122.0): EIN Ohr, ein klarer Ablauf ----------
  // Früher liefen bis zu drei Mikrofone nacheinander (Weckwort-Ohr, Zuhören, Unterbrechen-Ohr). Jeder Wechsel
  // brauchte auf dem iPhone Zeit, schnitt die Stimme ab oder ließ Safari hängen ("Nicht verstanden", taub).
  // Jetzt gibt es genau EIN Mikrofon, das durchgehend läuft, und einen Ablauf mit vier Schritten:
  //   1. Warten:   Friday hört zu, reagiert aber NUR auf Sätze mit "Friday". Alles andere (Gespräche mit
  //                deiner Frau, Fernseher, S-Bahn) wird ignoriert.
  //   2. Befehl:   Nach "Friday" allein (oder wenn Friday etwas gefragt hat) zählt der nächste Satz auch ohne "Friday".
  //   3. Denken:   Der Server arbeitet. "Friday, stopp" bricht ab, ein neuer "Friday …"-Befehl wartet so lange.
  //   4. Sprechen: Friday redet. Nur "Friday …" unterbricht sie ("Friday, stopp" = sofort still), sonst redet sie weiter.
  // Das Mikrofon wird dafür nie umgeschaltet. Endet es von selbst (Browser, Stille, Geräusch), startet es neu.
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  // "Friday" zählt überall im Satz (außer "Black Friday"). Das deutsche Wort "Freitag" zählt nur ganz am
  // Anfang ("Freitag, wie spät ist es?"), sonst springt sie bei "am Freitag fahren wir zu Oma" an.
  // v2.7.0 Mikrofon-Empfindlichkeit (Einstellungen → Stimme & Hören, friday_mikro 1–5, Standard 4 „Hoch“).
  // Die Spracherkennung von Apple/Google hat keinen Lautstärke-Regler. Leises Sprechen wird dort aber oft
  // „falsch gehört“ (Fraiday, Fry day, Frida …) oder der Satz bricht in Denkpausen ab. Je höher die Stufe,
  // desto mehr ähnliche Wörter zählen als „Friday“, desto mehr Vorschläge der Erkennung werden geprüft und
  // desto länger wartet Friday auf deinen Befehl. Whisper (hoeren.js) verstärkt zusätzlich echt den Ton.
  const MIKRO_STUFEN = ["", "Gering", "Normal (wie früher)", "Erhöht", "Hoch", "Maximal"];
  const mikroStufe = () => { const n = Math.round(Number(storage.get("friday_mikro"))); return n >= 1 && n <= 5 ? n : 4; };
  window.Friday.mikroStufe = mikroStufe;
  window.Friday.mikroStufen = MIKRO_STUFEN;
  const WAKE_GENAU = /(?<!black\s)\b(?:friday)\b[,.!?]?\s*/i;
  const WAKE_WORT_NORMAL = /(?<!black\s)\b(?:friday|fraidei|freiday|frei day)\b[,.!?]?\s*/i;
  // Stufe 3+: so schreibt die Erkennung „Friday“ oft, wenn man es leise oder deutsch ausspricht.
  const WAKE_AEHNLICH = /(?<!black\s)\b(?:friday|fraidei|freiday|frei day|fraiday|fraidey|freidey|freidei|freidai|fridey|fridei|fridai|frydai|frydei|fryday|fry day|frei dei|frai day|frai dei|freyday|frajdej|fridays)\b[,.!?]?\s*/i;
  // Stufe 4+: Namen, die fast gleich klingen – nur ganz am Satzanfang („Frida, wie spät ist es?“). Stufe 5: überall.
  const NAH = "(?:frida|frieda|freda|freddy|freddie|fredi|fraidi|freidi|fritag)";
  const WAKE_NAH_START = new RegExp(`^\\s*(?:(?:hey|hi|hallo|ok|okay|na)[,]?\\s+)?${NAH}\\b[,.!?]?\\s*`, "i");
  const WAKE_NAH_UEBERALL = new RegExp(`(?<!black\\s)\\b${NAH}\\b[,.!?]?\\s*`, "i");
  const WAKE_START = /^\s*(?:(?:hey|hi|hallo|ok|okay|na)[,]?\s+)?freitag\b[,.!?]?\s*/i;
  // Das Weckwort selbst (überall im Satz) – je nach Stufe.
  function wakeWort(t) {
    const st = mikroStufe();
    const s = String(t || "");
    if (st <= 1) return s.match(WAKE_GENAU);
    if (st === 2) return s.match(WAKE_WORT_NORMAL);
    return s.match(WAKE_AEHNLICH) || (st >= 5 ? s.match(WAKE_NAH_UEBERALL) : null);
  }
  const WAKE = {
    [Symbol.match](said) {
      const t = String(said || "");
      return wakeWort(t) || t.match(WAKE_START) || (mikroStufe() >= 4 ? t.match(WAKE_NAH_START) : null);
    },
  };
  window.Friday.weckwort = (said) => { const m = String(said || "").match(WAKE); return m ? { index: m.index, ende: m.index + m[0].length } : null; };

  // Gesprächsmodus (Standard AUS): Nach einer gesprochenen Antwort zählt der nächste Satz auch ohne "Friday".
  // Aus, weil Friday sonst das Gespräch mit anderen an sich selbst schickt. Einschalten: Einstellungen → Assistent.
  const gespraechAn = () => storage.get("friday_gespraech") === "1";
  // v1.147.0 (Eve-Test „gespraech-laenger“): Hat Boss Friday mit „Friday …“ angesprochen, bleibt sie nach jeder
  // Antwort eine Weile dran (Einstellung friday_gespraech_dauer: 0 = aus, 10/15/30/60 s).
  // v11.4.0 (Kevin: „damit ich nicht für alles Friday sagen muss“): Standard 10 s nach jeder Antwort.
  // Die Zeit verlängert sich, sobald du zu sprechen anfängst.
  const langFrei = () => { try { return !window.FridayEve?.frei || window.FridayEve.frei("gespraech-laenger"); } catch { return false; } };
  const GESPRAECH_STANDARD = 10;
  const gespraechDauer = () => {
    if (!langFrei()) return 0;
    const v = storage.get("friday_gespraech_dauer");
    if (v === null || v === undefined || v === "") return GESPRAECH_STANDARD;
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? Math.min(120, n) : 0;
  };
  window.Friday.gespraechDauer = gespraechDauer;
  const unterbrechenAn = () => storage.get("friday_unterbrechen") !== "0";
  // Damit endet ein Gespräch, ohne dass es an Friday geschickt wird.
  const GESPRAECH_ENDE = /^(?:(?:ok(?:ay)?|gut|alles klar|super|perfekt)[ ,.!]*)?(?:danke(?: dir| schön| schoen| sehr)?|das wars?|das war's|das war es|das reicht|reicht|fertig|stopp?|ende|schluss|tschüss|tschuess|bis später|bis spaeter|nichts mehr|nein danke)(?: friday| boss)?[ .!]*$/i;
  // "Friday, stopp" & Co.: sofort still sein, nichts an den Server schicken.
  const NUR_STOPP = /^(?:(?:bitte|jetzt|mal)\s+)?(?:stopp?|halt|ruhe|still|sei still|sei ruhig|schluss|aus|hör auf|hoer auf|aufhören|aufhoeren|warte|moment|danke|ok(?:ay)?|genug|pause|das reicht|reicht|es reicht)(?:\s+(?:bitte|jetzt|friday|boss))*[ .!]*$/i;
  const IST_IOS = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

  const ohr = {
    rec: null,          // das eine Mikrofon
    laeuft: false,
    modus: "warten",    // "warten" (nur "Friday …") oder "befehl" (nächster Satz zählt)
    befehl: {},         // { folge, frage } im Befehl-Modus
    befehlTimer: null,
    timer: null,
    gestartet: 0,
    lebenszeichen: 0,
    gestoppt: 0,        // wann das Mikrofon zuletzt aus ging (iPhone braucht danach eine kurze Pause)
    schnell: 0,         // wie oft es direkt wieder aufgehört hat (sonst Dauerschleife)
    brauchtTipp: false, // Safari will erst einen Tipp aufs Display
    verbraucht: new Map(), // Satz-Nr. → wie viele Zeichen davon schon verarbeitet sind
    verstummt: new Set(),
    stabil: new Map(),     // Satz-Nr. → Zeitschalter: Zwischenstand gilt als fertig, wenn er sich nicht mehr ändert
    offen: new Map(),      // Satz-Nr. → letzter noch nicht fertiger Zwischenstand (v2.6.2)
    wartend: "",        // Befehl, der kam, während Friday noch nachdachte
  };
  let wakeActive = !!Recognition;
  let bargeZeit = 0;        // wann Friday zuletzt per "Friday …" unterbrochen wurde
  let gesagtText = "";      // was Friday gerade sagt oder zuletzt gesagt hat (Echo-Erkennung)
  let gesagtEnde = 0;
  let auftragNr = 0;        // "Friday, stopp" beim Nachdenken verwirft die laufende Antwort
  const unterbrochenEben = () => Date.now() - bargeZeit < 4000;
  window.Friday.unterbrochen = () => unterbrochenEben() || ohr.modus === "befehl";
  window.Friday.beschaeftigt = () => busy || speaking || ohr.modus === "befehl";

  const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9ß ]+/g, " ").replace(/\s+/g, " ").trim();
  const sagtFridaySelbst = () => /\b(friday|freitag)\b/.test(norm(gesagtText));
  // Hört das Mikrofon Fridays eigene Stimme aus dem Lautsprecher? (gleiche Wörter wie ihr Satz)
  function istEcho(said) {
    if (!speaking && Date.now() - gesagtEnde > 2500) return false;
    const woerter = norm(said).split(" ").filter((w) => w.length > 2);
    if (woerter.length <= 1) return false;
    const menge = new Set(norm(gesagtText).split(" "));
    return woerter.filter((w) => menge.has(w)).length / woerter.length >= 0.6;
  }

  // v1.122.5 iPhone: Läuft das Mikrofon, während Friday spricht, wird Safari stumm oder bricht ab
  // (Kevins Video: erster Satz hörbar, danach Stille). Darum auf dem iPhone: Mikrofon aus, kurz warten,
  // dann sprechen; erst wenn sie fertig ist (oder gestoppt wurde), wieder zuhören. "Friday, stopp" geht
  // dort in den Pausen zwischen den Sätzen, oder per Tipp auf Fridays Kopf.
  let stimmPause = false, stimmBesitzer = 0;
  function ohrVorStimme(nr) {
    if (!IST_IOS) return false;
    stimmBesitzer = nr;
    const warAn = ohr.laeuft || Date.now() - ohr.gestoppt < 500;
    clearTimeout(ohr.timer);
    stimmPause = true;
    ohrStopp();
    return warAn;
  }
  function ohrNachStimme(nr) {
    // Nur die neueste Ansage gibt das Mikrofon wieder frei (sonst springt es mitten in der nächsten an).
    if (!stimmPause || nr !== stimmBesitzer) return;
    stimmPause = false;
    ohrSpaeter(450);
  }

  function ohrDarf() {
    return wakeActive && !stimmPause && !ohr.brauchtTipp && !callActive && !window.Friday?.mikroBelegt
      && (document.visibilityState !== "hidden" || !IST_IOS) // v8.9.0: am Mac auch im anderen Tab weiter zuhören
      && !window.FridayWhisperOhr?.aktiv?.(); // v3.4.0: iPhone hört über Whisper (v8.9.0: Mac im anderen Tab ebenso)
  }
  function zeigeRuhe() {
    if (busy || speaking || ohr.modus === "befehl") return;
    if (ohr.brauchtTipp && ohr.sperrText && ohr.verweigert >= 2) setState(ohr.sperrText);
    else if (ohr.brauchtTipp) setState('Einmal tippen, dann höre ich auf "Friday"');
    else setState(wakeActive && Recognition ? 'Höre auf "Friday"' : "Bereit, Boss.");
  }

  function ohrSpaeter(ms) {
    clearTimeout(ohr.timer);
    ohr.timer = setTimeout(ohrStart, ms);
  }
  function ohrStart() {
    clearTimeout(ohr.timer);
    if (!Recognition || ohr.laeuft || !ohrDarf()) return;
    // iPhone: direkt nach dem Ausschalten ist das Mikrofon noch belegt.
    const pause = (IST_IOS ? 450 : 150) - (Date.now() - ohr.gestoppt);
    if (pause > 0) { ohrSpaeter(pause); return; }
    let rec;
    try { rec = new Recognition(); } catch { ohrSpaeter(2000); return; }
    rec.lang = "de-DE";
    rec.continuous = true;
    rec.interimResults = true;
    // v2.7.0: Ab Stufe 3 liefert die Erkennung mehrere Vorschläge; steckt „Friday“ nur in Vorschlag 2 oder 3, zählt es trotzdem.
    rec.maxAlternatives = mikroStufe() >= 3 ? 3 : 1;
    ohr.rec = rec; ohr.laeuft = true; ohr.gestartet = ohr.lebenszeichen = Date.now();
    ohrRundeNeu();
    rec.onstart = () => { if (ohr.rec === rec) { ohr.lebenszeichen = Date.now(); ohr.verweigert = 0;
      // v2.6.2: Das Befehls-Fenster zählt erst ab jetzt (iPhone: Mikrofon startet nach „Ja, Boss?“ spürbar später).
      if (ohr.modus === "befehl" && !ohr.befehl.whisper) { ohr.befehlMikro = true; if (!ohr.jaOffen) befehlZeit(Math.max(ohr.befehlBis - Date.now(), befehlMs())); } diag.schritt(ohr.modus === "befehl" ? "Mikrofon an, warte auf Befehl" : "Mikrofon an, warte auf „Friday“"); zeigeRuhe(); } };
    rec.onresult = (e) => {
      if (ohr.rec !== rec) return;
      ohr.lebenszeichen = Date.now();
      ohr.kaputt = 0;
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        let text = String(r[0]?.transcript || "").trim();
        if (ohr.modus === "warten" && r.length > 1 && !text.match(WAKE)) {
          const ab = ohr.verbraucht.get(i) || 0;
          for (let k = 1; k < r.length; k++) {
            const alt = String(r[k]?.transcript || "").trim();
            if (alt.length >= ab && alt.slice(ab).match(WAKE)) { text = alt; break; }
          }
        }
        clearTimeout(ohr.stabil.get(i));
        // v1.122.2: Safari auf dem iPhone meldet im Dauer-Zuhören oft NIE "fertig" (isFinal) und hängt
        // alles Gesagte an denselben Satz an. Darum: Ändert sich ein Zwischenstand eine Weile nicht mehr,
        // gilt er als fertig. Schon verarbeitete Teile werden übersprungen.
        // v1.122.6: Ein Befehl nach "Friday" bekommt mehr Zeit (kurze Denkpause mitten im Satz schneidet sonst ab).
        if (r.isFinal) ohr.offen.delete(i); else ohr.offen.set(i, text);
        if (!r.isFinal) ohr.stabil.set(i, setTimeout(() => { if (ohr.rec === rec) { try { hoeren(text, true, i); } catch { /* egal */ } } }, stabilMs(text, i)));
        try { hoeren(text, r.isFinal, i); } catch { /* ein Satz darf das Ohr nie anhalten */ }
      }
    };
    rec.onerror = (e) => {
      if (ohr.rec !== rec) return;
      const f = e?.error || "";
      if (f && f !== "no-speech" && f !== "aborted") diag.schritt(`Mikrofon-Fehler: ${f}${f === "not-allowed" ? " (einmal tippen oder Mikrofon erlauben)" : ""}`, "bad");
      // v1.122.7: "audio-capture" = Safari bekommt das Mikrofon nicht (Ton-Wiedergabe, Anruf, Siri,
      // andere App). Wiedergabe freigeben, länger warten; klappt es zweimal nicht, per Tipp neu starten.
      if (f === "audio-capture") {
        ohr.kaputt = (ohr.kaputt || 0) + 1;
        if (!speaking) audioFreigeben();
        if (ohr.kaputt >= 2 && IST_IOS) {
          ohr.brauchtTipp = true;
          ohr.sperrText = "Mikrofon blockiert: einmal auf den Bildschirm tippen";
          ohr.verweigert = 2;
          befehlEnde(); zeigeRuhe();
          diag.schritt("Mikrofon ist blockiert. Einmal tippen, dann starte ich es neu. Hilft das nicht: App ganz schließen und neu öffnen.", "warn");
        }
      }
      if (f === "not-allowed" || f === "service-not-allowed") {
        ohr.brauchtTipp = true;
        ohr.verweigert = (ohr.verweigert || 0) + 1;
        zeigeRuhe();
        // Home-Bildschirm-App auf dem iPhone: Manche iOS-Versionen erlauben dort gar keine Spracherkennung.
        const app = window.navigator.standalone || window.matchMedia?.("(display-mode: standalone)").matches;
        if (ohr.verweigert >= 2 && IST_IOS) {
          ohr.sperrText = (app ? "Mikrofon gesperrt: Einstellungen → Safari → Mikrofon „Erlauben“, oder Friday in Safari öffnen"
            : "Mikrofon gesperrt: aA in der Adressleiste → Website-Einstellungen → Mikrofon „Erlauben“");
          setState(ohr.sperrText);
        }
      }
      // Safari schickt nach einem Fehler manchmal kein Ende-Signal mehr: dann selbst beenden.
      setTimeout(() => { if (ohr.rec === rec) ohrEnde(rec); }, 1200);
    };
    rec.onend = () => ohrEnde(rec);
    try { rec.start(); } catch { ohr.rec = null; ohr.laeuft = false; ohr.gestoppt = Date.now(); ohrSpaeter(1000); return; }
    zeigeRuhe();
  }
  function ohrEnde(rec) {
    if (ohr.rec !== rec) return;
    ohr.rec = null; ohr.laeuft = false; ohr.gestoppt = Date.now();
    restVerarbeiten();
    if (!ohrDarf()) { zeigeRuhe(); return; }
    ohr.schnell = Date.now() - ohr.gestartet < 1500 ? Math.min(ohr.schnell + 1, 5) : 0;
    let ms = ohr.schnell ? 400 * 2 ** ohr.schnell : 250;
    if (ohr.kaputt) ms = Math.max(ms, 1500); // Mikrofon war belegt: etwas länger warten
    // iPhone: Ein Mikrofon-Neustart schneidet Friday kurz das Wort ab (say() spricht danach an der Stelle weiter).
    if (speaking && IST_IOS) ms = Math.max(ms, 1500);
    ohrSpaeter(ms);
  }
  function stabilMs(text, i) {
    const rest = String(text || "").slice(ohr.verbraucht.get(i) || 0);
    const m = wakeWort(rest);
    const nachWort = m ? rest.slice(m.index + m[0].length).trim() : rest.trim();
    const befehl = ohr.modus === "befehl" || (m && nachWort.length > 1);
    if (!befehl) return IST_IOS ? 1200 : 1500;
    // v2.7.0: Wer leise spricht, macht oft kleine Pausen – höhere Stufe wartet etwas länger aufs Satzende.
    return (IST_IOS ? 1800 : 2000) + [0, 0, 0, 300, 500, 800][mikroStufe()];
  }
  // v2.6.2: Safari beendet die Erkennung oft direkt nach dem Satz, ohne ihn als „fertig“ zu melden.
  // Früher ging der Satz dann verloren (Kevin: „Friday“ → „Ja, Boss?“ → Befehl → nichts). Jetzt zählt der letzte Stand.
  function restVerarbeiten() {
    const offen = [...(ohr.offen || new Map()).entries()];
    ohr.offen = new Map();
    for (const [i, text] of offen) {
      clearTimeout(ohr.stabil?.get(i));
      try { hoeren(text, true, i); } catch { /* egal */ }
    }
  }
  function ohrRundeNeu() {
    for (const t of ohr.stabil?.values?.() || []) clearTimeout(t);
    ohr.verbraucht = new Map(); ohr.verstummt = new Set(); ohr.stabil = new Map(); ohr.offen = new Map();
  }
  function ohrStopp() {
    clearTimeout(ohr.timer);
    const r = ohr.rec;
    ohr.rec = null;
    if (ohr.laeuft) ohr.gestoppt = Date.now();
    ohr.laeuft = false;
    if (r) { r.onend = null; r.onresult = null; r.onerror = null; try { r.abort(); } catch { /* egal */ } }
  }

  // Befehl-Modus: der nächste Satz zählt auch ohne "Friday" (nach "Friday" allein, nach einer Frage von Friday).
  function befehlModus({ folge = false, frage = false } = {}) {
    clearTimeout(ohr.befehlTimer);
    if (window.FridayHoeren?.soll()) { whisperBefehl({ folge, frage }); return; }
    ohr.modus = "befehl";
    ohr.befehl = { folge, frage };
    ohr.befehlMikro = ohr.laeuft && Date.now() - ohr.gestartet > 300;
    document.body.classList.toggle("gespraech", folge);
    setState(folge ? "Ich höre weiter …" : "Ich höre", "listening");
    befehlZeit(befehlMs());
  }
  // Wie lange der Befehl-Modus auf den nächsten Satz wartet. Im langen Gespräch: die eingestellte Zeit.
  function befehlMs() {
    const d = ohr.befehl.folge && !ohr.befehl.frage ? gespraechDauer() : 0;
    // v2.7.0: Ab Stufe „Hoch“ wartet Friday nach „Ja, Boss?“ länger auf deinen Befehl.
    const plus = [0, 0, 0, 1000, 2000, 4000][mikroStufe()];
    return d > 0 ? d * 1000 : (ohr.befehl.frage ? 12000 : 8000) + plus;
  }
  // Wie lange Friday nach einer Antwort weiter zuhört (für die Diagnose-Zeile).
  function befehlMsFolge() { return (gespraechDauer() || 8) * 1000; }
  function befehlZeit(ms) {
    clearTimeout(ohr.befehlTimer);
    ohr.befehlBis = Date.now() + ms;
    ohr.befehlTimer = setTimeout(befehlAbgelaufen, ms);
    gespraechPille();
  }
  // v6.5.2 (Kevin): Die Restzeit-Anzeige unten („Ich höre weiter · 24 s“) ist weg. Friday hört trotzdem
  // genauso lange weiter wie eingestellt – nur ohne sichtbaren Countdown. Hier wird nur noch eine evtl.
  // alte Anzeige entfernt.
  function gespraechPille() {
    document.getElementById("gespraech-pille")?.remove();
  }
  // v1.134.0 Whisper (hoeren.js): Befehl aufnehmen und auf dem Mac verstehen lassen.
  async function whisperBefehl({ folge = false, frage = false } = {}) {
    ohr.modus = "befehl";
    ohr.befehl = { folge, frage, whisper: true };
    document.body.classList.toggle("gespraech", folge);
    ohrStopp();
    if (speaking) stilleJetzt();
    setState(folge ? "Ich höre weiter (Whisper) …" : "Ich höre (Whisper) …", "listening");
    const lang = folge && !frage ? gespraechDauer() : 0;
    if (lang) { ohr.befehlBis = Date.now() + lang * 1000; gespraechPille(); }
    const r = await window.FridayHoeren.aufnehmen({ maxMs: lang ? lang * 1000 + 15000 : frage ? 14000 : 10000, wartenMs: lang ? lang * 1000 : frage ? 8000 : 6000 });
    if (ohr.modus !== "befehl" || !ohr.befehl.whisper) return; // inzwischen gestoppt
    ohr.modus = "warten";
    ohr.befehl = {};
    document.body.classList.remove("gespraech");
    gespraechPille();
    ohrSpaeter(600);
    if (r.error) { diag.schritt(`Whisper: ${r.error}`, "warn"); setState(r.error); setTimeout(zeigeRuhe, 4000); return; }
    const said = String(r.text || "").trim();
    if (!said) { zeigeRuhe(); return; }
    diag.schritt(`Gehört (Whisper): „${said.slice(0, 80)}“`);
    const m = said.match(WAKE);
    const cmd = m && m.index < 3 ? nachWeckwort(said, m) : said.replace(/^[,.!\s]+/, "").trim();
    if (folge && !frage && GESPRAECH_ENDE.test(cmd)) {
      addMessage("user", said);
      say(["Gern, Boss.", "Jederzeit, Boss.", "Alles klar, Boss."][Math.floor(Math.random() * 3)]);
      return;
    }
    if (cmd.length < 2) { zeigeRuhe(); return; }
    ausfuehren(cmd, folge && !(m && m.index < 3));
  }
  // v2.6.2: Fenster nach „Ja, Boss?“ ist abgelaufen. Erst den letzten Zwischenstand nehmen; kam gar nichts an,
  // sagt Friday das (statt stumm zu bleiben) – und ob das Mikrofon überhaupt lief.
  let nichtsGehoertZeit = 0;
  function befehlAbgelaufen() {
    if (ohr.modus !== "befehl") return;
    if (!ohr.befehl.whisper) restVerarbeiten();
    if (ohr.modus !== "befehl") return; // der Rest war der Befehl
    const { folge, frage, whisper } = ohr.befehl;
    const mikro = ohr.befehlMikro;
    befehlEnde();
    if (whisper || (folge && !frage) || busy || speaking) return; // im langen Gespräch ist Stille ein normales Ende
    if (Date.now() - nichtsGehoertZeit < 20000) return;
    // v17.9.1: Nach dem Klatschen still bleiben – war es ein Fehlalarm (Fernseher), redet Friday sonst ungefragt.
    if (Date.now() - (ohr.klatschZeit || 0) < 30000) { diag.schritt("Befehls-Fenster nach Klatschen abgelaufen: still", "info"); befehlEnde(); return; }
    nichtsGehoertZeit = Date.now();
    const satz = mikro ? "Ich habe nichts verstanden, Boss. Sag einfach nochmal Friday und dann deinen Wunsch."
      : "Mein Mikrofon ist nicht angesprungen, Boss. Tipp einmal auf den Bildschirm und sag dann nochmal Friday.";
    diag.schritt(mikro ? "Befehls-Fenster abgelaufen: nichts verstanden" : "Befehls-Fenster abgelaufen: Mikrofon lief nicht", "warn");
    say(satz, { hinweis: false });
  }
  function befehlEnde() {
    clearTimeout(ohr.befehlTimer);
    if (ohr.modus !== "befehl") return;
    if (ohr.befehl.whisper) window.FridayHoeren?.abbrechen();
    ohr.modus = "warten";
    ohr.befehl = {};
    document.body.classList.remove("gespraech");
    gespraechPille();
    zeigeRuhe();
  }
  function stilleJetzt() {
    window.Friday.stopSpeaking?.();
    bargeZeit = Date.now();
  }

  // v14.9.0 Friday Vision: „Start Friday“ → „Start Friday“, „Starte Friday Vision“ → „Starte Friday Vision“.
  function startVorWeckwort(vor, rest) {
    const v = String(vor || "").replace(/[,.!?]/g, " ").replace(/\s+/g, " ").trim().toLowerCase();
    if (!/^(?:(?:hey|ok|okay|bitte) )?(?:start|starte|startet|starten)(?: mal| bitte| jetzt)?$/.test(v)) return "";
    const r = String(rest || "").replace(/[.!?]+$/, "").trim();
    if (r && !/^(?:die )?(?:vision|visions|wishing|wisching|vishing|wision|vission|fision|vizion|visien|visian|vischen|wischen|wiesion)\b/i.test(r)) return "";
    return `${v.replace(/^(?:hey|ok|okay|bitte) /, "")} Friday${r ? " " + r : ""}`;
  }
  window.Friday.startVorWeckwort = startVorWeckwort;

  // Text nach dem Weckwort; "Friday, Friday, stopp" → "stopp".
  function nachWeckwort(said, m) {
    let rest = said.slice(m.index + m[0].length).replace(/^[,.!?\s]+/, "");
    // v14.9.0: „Start Friday“ / „Starte Friday Vision“ – das Wort vor dem Weckwort gehört zum Befehl.
    const vorne = startVorWeckwort(said.slice(0, m.index), rest);
    if (vorne) return vorne;
    for (let k = 0; k < 3; k++) {
      const w = wakeWort(rest);
      if (!w || w.index > 0) break;
      rest = rest.slice(w[0].length).replace(/^[,.!?\s]+/, "");
    }
    return rest.trim();
  }

  // Ein erkannter Satz (Zwischenstand oder fertig). Nummer i: Satz in dieser Mikrofon-Runde.
  function hoeren(ganz, fertig, i) {
    // Nur den Teil nehmen, der noch nicht verarbeitet wurde (iPhone hängt alles an einen Satz an).
    const ab = ohr.verbraucht.get(i) || 0;
    const said = String(ganz || "").slice(ab).replace(/^[\s,.!?]+/, "").trim();
    if (!/[a-zäöüß0-9]/i.test(said)) return;
    const erledigt = () => ohr.verbraucht.set(i, String(ganz).length);
    const m = said.match(WAKE);
    // Befehl-Modus: der nächste fertige Satz zählt, auch ohne "Friday".
    if (ohr.modus === "befehl" && !busy) {
      if (!fertig) { befehlZeit(Math.max(8000, befehlMs())); return; }
      // Fridays eigene letzte Worte ("Ja, Boss?") aus dem Lautsprecher
      if (!m && (istEcho(said) || /^(ja|ja boss|ich hore|boss)$/.test(norm(said)))) { erledigt(); return; }
      // v11.4.0: Beim Nachhören nach einer Antwort springt Friday nicht auf Geräusche an.
      if (!m && nurGeraeusch(said)) { erledigt(); diag.schritt(`Nachhören: Geräusch ignoriert („${said.slice(0, 30)}“)`); return; }
      if (speaking) stilleJetzt(); // Boss redet schon, während sie noch "Ja?" sagt
      erledigt();
      ohr.jaOffen = false;
      diag.schritt(`Gehört (Befehl): „${said.slice(0, 80)}“`);
      const { folge, frage } = ohr.befehl;
      befehlEnde();
      const cmd = m ? nachWeckwort(said, m) : said.replace(/^[,.!\s]+/, "").trim();
      if (folge && !frage && GESPRAECH_ENDE.test(cmd)) {
        addMessage("user", said);
        say(["Gern, Boss.", "Jederzeit, Boss.", "Alles klar, Boss."][Math.floor(Math.random() * 3)]);
        return;
      }
      if (!cmd && m) { ausfuehren(""); return; }
      ausfuehren(cmd, folge && !m);
      return;
    }
    // Sonst zählt nur, was mit "Friday" angesprochen wird. Nebengespräche, TV und Geräusche: ignorieren.
    if (!m) {
      if (fertig) {
        erledigt();
        const w = said.split(/\s+/); // v3.3.3: nur fürs Protokoll, nur die ersten Wörter
        diag.schritt(`Gehört ohne „Friday“: „${w.slice(0, 3).join(" ")}${w.length > 3 ? " …" : ""}“`);
      }
      return;
    }
    if (speaking) {
      if (!unterbrechenAn()) return;
      // Sagt Friday das Wort gerade selbst, erst den fertigen Satz abwarten (könnte ihr Echo sein).
      if (!fertig && sagtFridaySelbst()) return;
      if (sagtFridaySelbst() && istEcho(said)) { if (fertig) erledigt(); return; }
      if (!ohr.verstummt.has(i)) { ohr.verstummt.add(i); stilleJetzt(); setState("Ich höre", "listening"); }
    }
    if (!fertig) return;
    erledigt();
    diag.schritt(`Gehört: „${said.slice(0, 80)}“`);
    ausfuehren(nachWeckwort(said, m));
  }

  // v11.4.0: Beim Nachhören (nach einer Antwort, ohne „Friday“) zählt nur, was wie ein echter Satz an Friday
  // klingt. Einzelne Laute („hm“, „ja“, „oh“), Fernseh-Fetzen und typische Whisper-Erfindungen bei Rauschen
  // („Untertitel im Auftrag des ZDF“, „Vielen Dank fürs Zuschauen“, „Musik“) werden ignoriert.
  // Bei einer Frage von Friday („Welches Land?“) reicht dagegen ein Wort.
  const WHISPER_ERFINDUNG = /untertitel|im auftrag des|vielen dank f(ü|ue)rs? zuschauen|danke f(ü|ue)rs? zuschauen|abonniert|copyright|amara|swr|zdf|ard|^\(?musik\)?$|^\*|♪|^\[/i;
  function nurGeraeusch(said) {
    const { folge, frage } = ohr.befehl || {};
    const t = norm(said);
    // v18.1.1: „!“, „Im“ und andere Krümel sind nie ein Befehl – auch nicht nach einer Frage oder einem Klatschen.
    if (!/\p{L}{2,}/u.test(said)) return true;
    const nachKlatschen = Date.now() - (ohr.klatschZeit || 0) < 30000;
    if (nachKlatschen && t.split(" ").filter(Boolean).length < 2) return true;
    if (!folge || frage) return false;
    if (!t) return true;
    if (GESPRAECH_ENDE.test(said) || NUR_STOPP.test(said)) return false; // „Danke“, „Stopp“ beenden das Gespräch
    if (WHISPER_ERFINDUNG.test(said)) return true;
    const woerter = t.split(" ").filter(Boolean);
    if (woerter.length < 2) return true;
    if (woerter.every((w) => /^(ja|ne|nein|hm+|mhm|aha|oh|ah|äh|aeh|ähm|aehm|ok|okay|so|na|tja|und|also|gut)$/.test(w))) return true;
    return false;
  }
  // v11.4.0 Für das Whisper-Ohr (iPhone, Mac im anderen Tab): Ein Satz OHNE „Friday“, während Friday
  // nach ihrer Antwort weiter zuhört. Bisher hat das Whisper-Ohr solche Sätze immer verworfen – darum
  // reagierte Friday auf Nachfragen wie „Wie viele Leute sind an Bord?“ nicht. Gibt true zurück, wenn genommen.
  window.Friday.folgeSatz = (said) => {
    said = String(said || "").trim();
    if (ohr.modus !== "befehl" || busy || !said) return false;
    if (istEcho(said) || /^(ja|ja boss|ich hore|boss)$/.test(norm(said))) return true; // eigenes Echo: schlucken
    if (nurGeraeusch(said)) { diag.schritt(`Nachhören: Geräusch ignoriert („${said.slice(0, 30)}“)`); return true; }
    const { folge, frage } = ohr.befehl || {};
    diag.schritt(`Gehört (Nachfrage): „${said.slice(0, 80)}“`);
    befehlEnde();
    const cmd = said.replace(/^[,.!\s]+/, "").replace(/[.!?]+$/, "").trim();
    if (folge && !frage && GESPRAECH_ENDE.test(cmd)) {
      addMessage("user", said);
      say(["Gern, Boss.", "Jederzeit, Boss.", "Alles klar, Boss."][Math.floor(Math.random() * 3)]);
      return true;
    }
    ausfuehren(cmd, true);
    return true;
  };
  // Whisper-Ohr: Du fängst gerade an zu sprechen → Fenster offen halten, bis Whisper den Satz aufgeschrieben hat.
  window.Friday.folgeVerlaengern = () => {
    if (ohr.modus !== "befehl" || ohr.befehl?.whisper) return;
    befehlZeit(Math.max(ohr.befehlBis - Date.now(), 15000));
  };

  // Was nach "Friday" kam, ausführen.
  function ausfuehren(cmd, nachfrage = false) {
    cmd = String(cmd || "").trim();
    ohr.jaOffen = false;
    if (NUR_STOPP.test(cmd)) {
      diag.schritt(`Stopp erkannt („${cmd}“)`);
      stilleJetzt();
      if (busy) { auftragNr++; window.FridayAuftrag?.ende(false); }
      ohr.wartend = "";
      window.FridayWelttour?.stopp?.();
      try { window.dispatchEvent(new CustomEvent("friday-stopp", { detail: { cmd } })); } catch { /* egal */ }
      window.FridayRing?.melde?.("unterbrechen", null);
      befehlEnde();
      if (!busy) setState("Bereit, Boss.");
      setTimeout(zeigeRuhe, 1200);
      return;
    }
    // v17.2.0: Antwort auf Fridays Klatsch-Begrüßung („Gut geschlafen?“ → „Super!“): kurz und passend
    // antworten, ohne Claude, dann weiter zuhören. Ein richtiger Befehl („zeig mir das Wetter“) geht normal weiter.
    if (ohr.klatschGruss) {
      const g = ohr.klatschGruss; ohr.klatschGruss = null;
      const antwort = !busy && Date.now() - g.zeit < 40000 ? window.FridayKlatschen?.antwort?.(cmd, g.art) : null;
      if (antwort) {
        addMessage("user", cmd);
        diag.schritt(`👏 Antwort auf die Begrüßung: „${cmd.slice(0, 40)}“`);
        ohr.jaOffen = true;
        Promise.resolve(say(antwort, { hinweis: false }))
          .finally(() => { if (ohr.jaOffen) { ohr.jaOffen = false; befehlModus({ frage: true }); } });
        return;
      }
    }
    if (cmd.length < 2) { // nur "Friday": kurz antworten und auf den Befehl warten
      // Mit Whisper erst nach dem "Ja?" aufnehmen (sonst nimmt sie ihre eigene Stimme auf).
      if (!window.FridayHoeren?.soll()) befehlModus({});
      // Solange sie "Ja?" sagt, läuft die Zeit nicht (die Stimme kann ein paar Sekunden brauchen).
      // Danach läuft das 8-Sekunden-Fenster für den Befehl neu.
      clearTimeout(ohr.befehlTimer);
      ohr.jaOffen = true;
      Promise.resolve(say(["Ja, Boss?", "Ja?", "Ich höre."][Math.floor(Math.random() * 3)], { hinweis: false }))
        .finally(() => { if (ohr.jaOffen) { ohr.jaOffen = false; befehlModus({}); } });
      return;
    }
    if (busy) { ohr.wartend = cmd; diag.schritt(`Wartet, bis die letzte Antwort fertig ist: „${cmd}“`, "warn"); setState("Kommt gleich dran …", "thinking"); return; }
    send(cmd, { stimme: true, gesprochen: true, nachfrage }); // v17.3.1: nur echt Gesprochenes bekommt eine Stimmprobe
  }

  // Für andere Fenster und den Reaktor-Knopf: jetzt zuhören (ohne "Friday").
  function listenOnce(opts = {}) {
    if (window.FridayHoeren?.soll()) { befehlModus(opts); return; }
    if (!Recognition) {
      addMessage("friday", "Dein Browser kann keine Sprache erkennen. Nutze Safari oder Chrome, oder tipp unten.");
      return;
    }
    if (!wakeActive) { wakeActive = true; const t = $("wake-toggle"); if (t) t.checked = true; }
    ohr.brauchtTipp = false;
    befehlModus(opts);
    ohrStart();
  }
  window.Friday.zuhoeren = listenOnce;
  // v3.4.0 für das Whisper-Ohr (whisper-ohr.js). v11.4.0: ein offenes Nachhör-Fenster vorher schließen,
  // sonst hört Friday nach der nächsten Antwort nicht wieder weiter zu.
  window.Friday.sprachBefehl = (cmd) => { if (ohr.modus === "befehl" && !ohr.befehl?.whisper) befehlEnde(); ausfuehren(cmd); };
  // v17.2.0 Doppelt klatschen (klatschen.js): wie „Friday“ allein, aber mit passender Begrüßung
  // („Willkommen zuhause, Boss. Wie war dein Tag?“ beim ersten Mal, sonst kurz). Danach zählt dein nächster Satz.
  window.Friday.klatschWeck = (gruss, { frage = false, art = "kurz" } = {}) => {
    if (busy || speaking || ohr.modus === "befehl" || callActive) return false;
    diag.schritt("👏 Geklatscht: Friday hört zu");
    ohr.klatschZeit = Date.now();
    // Hat sie gefragt („Gut geschlafen?“), antwortet sie gleich passend auf deine Antwort (klatschen.js).
    // v18.1.1 (Kevin: „Friday redet immer noch von allein los“): Ein Knall im Raum (Tür, Tasse, Video) sieht
    // manchmal wie Klatschen aus. Darum spricht Friday nach dem Klatschen NICHT mehr – sie zeigt nur, dass sie
    // zuhört. Die Begrüßung steht als Text da; laut wird sie erst, wenn du wirklich etwas sagst.
    ohr.klatschGruss = null;
    ohr.klatschZeit = Date.now();
    setState(String(gruss || "Ja, Boss?"), "listening");
    befehlModus({ folge: true });
    return true;
  };

  $("reactor").addEventListener("click", () => {
    if (window.FridayHoeren?.nimmtAuf()) { window.FridayHoeren.fertig(); return; } // Tipp = fertig gesprochen
    if (speaking) { stilleJetzt(); setTimeout(zeigeRuhe, 300); return; }
    listenOnce();
  });

  window.Friday.unterbrechen = { an: unterbrechenAn, aktiv: () => ohr.laeuft && speaking };
  // Für die Lernecke (lernen.js): eigenes Mikrofon, solange sie abfragt.
  window.Friday.wakePause = () => { befehlEnde(); ohrStopp(); };
  window.Friday.wakeWeiter = () => ohrSpaeter(300);
  window.Friday.ohrZustand = () => ({ hinten: document.visibilityState === "hidden", laeuft: ohr.laeuft, modus: ohr.modus, speaking, busy, tipp: ohr.brauchtTipp });
  // v2.7.0: Regler „Mikrofon-Empfindlichkeit“ (Einstellungen → Stimme & Hören → Zuhören).
  const MIKRO_TEXT = ["", "Nur ein deutlich gesprochenes „Friday“ zählt. Gut bei lauter Umgebung.",
    "So wie bisher.", "Erkennt auch ähnlich klingende „Friday“ und wartet etwas länger.",
    "Leises Sprechen reicht. Friday prüft mehrere Vorschläge und wartet länger auf deinen Befehl.",
    "Hört auch Flüstern. Springt dafür öfter mal aus Versehen an."];
  (() => {
    const el = $("set-mikro");
    if (!el) return;
    const text = () => { const t = $("set-mikro-text"); if (t) t.textContent = `${MIKRO_STUFEN[mikroStufe()]}: ${MIKRO_TEXT[mikroStufe()]}`; };
    el.value = String(mikroStufe());
    text();
    el.addEventListener("input", () => {
      storage.set("friday_mikro", String(Math.round(Number(el.value)) || 4));
      text();
      window.dispatchEvent(new Event("friday-settings"));
    });
    // Neue Stufe gilt sofort: Mikrofon kurz neu starten (nur wenn Friday gerade einfach wartet).
    el.addEventListener("change", () => {
      if (ohr.laeuft && ohr.modus === "warten" && !speaking && !busy) { ohrStopp(); ohrSpaeter(IST_IOS ? 500 : 200); }
    });
  })();

  // Wächter: Ist das Ohr aus, obwohl es laufen dürfte, wieder anwerfen. Hängt es still (Chrome/Safari
  // melden manchmal nichts mehr), nach 2 Minuten ohne Lebenszeichen frisch starten.
  setInterval(() => {
    if (!ohrDarf()) return;
    if (!ohr.laeuft) { ohrStart(); return; }
    // Im anderen Tab nicht frisch starten: Ein Neustart klappt dort oft nicht mehr (Safari wartet, bis Friday wieder vorne ist).
    if (!speaking && !busy && ohr.modus === "warten" && document.visibilityState !== "hidden" && Date.now() - ohr.lebenszeichen > 120000) { ohrStopp(); ohrSpaeter(300); }
  }, 5000);
  storage.remove("friday_wake"); // alter, nie gelesener Wert

  $("wake-toggle").checked = true;
  $("wake-toggle").addEventListener("change", (e) => {
    wakeActive = e.target.checked && !!Recognition;
    if (wakeActive) { ohr.brauchtTipp = false; ohrStart(); }
    else { befehlEnde(); ohrStopp(); setState("Bereit, Boss."); }
  });

  // iPhone/Safari: Mikrofon darf oft erst nach einem Tipp starten – dann direkt beim Tipp anwerfen.
  const ohrNachTipp = () => {
    if (!wakeActive) return;
    if (ohr.kaputt >= 2) { ohr.kaputt = 0; ohr.verweigert = 0; ohr.sperrText = ""; ohrStopp(); }
    if (!ohr.laeuft) { ohr.brauchtTipp = false; ohrStart(); }
  };
  document.addEventListener("pointerdown", ohrNachTipp, true);
  document.addEventListener("keydown", ohrNachTipp, true);

  // v1.122.3: Ton freischalten. Das iPhone spielt Stimme und Audio nur ab, wenn das erste Abspielen
  // durch einen Fingertipp ausgelöst wurde. Ein Sprachbefehl zählt dafür nicht, darum blieb Friday dort
  // stumm. Beim ersten Tipp (egal wo) spielen wir einmal "Stille" ab, danach darf sie jederzeit reden.
  const STILLE = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";
  let tonFrei = false;
  let verpasst = ""; // v1.191.1: Antwort, die stumm blieb – wird beim nächsten Tippen nachgeholt
  function stimmeGesperrt(text) {
    verpasst = String(text || "");
    tonFrei = false; // nächstes Tippen schaltet den Ton neu frei
    diag.schritt("Ton gesperrt – einmal auf den Bildschirm tippen", "bad");
    try { window.FridayRing?.melde?.("stimme", "warn", "🔇 Ton gesperrt – einmal auf den Bildschirm tippen, dann spricht Friday", 5 * 60000, () => tonFreischalten()); } catch { /* egal */ }
  }
  function tonFreischalten() {
    if (tonFrei || speaking) return;
    tonFrei = true;
    if (verpasst) {
      const nochmal = verpasst; verpasst = "";
      try { window.FridayRing?.melde?.("stimme", null); } catch { /* egal */ }
      try { speechSynthesis.cancel(); if (speechSynthesis.paused) speechSynthesis.resume(); } catch { /* egal */ }
      // Direkt in der Tipp-Geste sprechen: so gibt iOS den Ton sicher frei.
      say(nochmal);
      return;
    }
    // v1.122.7: Auf dem iPhone darf dabei das Mikrofon nicht laufen, sonst bekommt Safari es danach
    // nicht mehr ("audio-capture", Friday hört nichts). Also: Mikro kurz aus, Stille abspielen,
    // Audio wieder freigeben, Mikro neu starten.
    if (IST_IOS) { clearTimeout(ohr.timer); stimmPause = true; ohrStopp(); diag.schritt("Ton wird freigeschaltet (Mikro kurz aus)"); }
    const fertig = () => {
      if (!IST_IOS) return;
      try { if (audio.src === STILLE || audio.src.startsWith("data:")) { audio.pause(); audio.removeAttribute("src"); audio.load(); } } catch { /* egal */ }
      if (!speaking) { stimmPause = false; ohrSpaeter(700); }
    };
    setTimeout(fertig, 900);
    try {
      if ("speechSynthesis" in window && !speechSynthesis.speaking) {
        const u = new SpeechSynthesisUtterance(" ");
        u.volume = 0;
        speechSynthesis.speak(u);
      }
    } catch { /* egal */ }
    // v1.123.0: Ohne ElevenLabs braucht es kein Audio-Element mehr, nur die Gerätestimme.
  }
  window.Friday.tonFrei = () => tonFrei;
  for (const ev of ["touchend", "click", "keydown"]) document.addEventListener(ev, tonFreischalten, true);
  // iPhone: Nach dem Abspielen über das Audio-Element die Wiedergabe ganz freigeben,
  // damit das Mikrofon danach wieder aufnehmen darf.
  function audioFreigeben() {
    if (!IST_IOS) return;
    try { audio.pause(); audio.removeAttribute("src"); audio.load(); } catch { /* egal */ }
  }
  // App im Hintergrund: Mikrofon aus. Wieder vorne: neu starten.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      ohr.brauchtTipp = false; ohrSpaeter(400);
      // v1.191.1: iPhone – nach dem Hintergrund hängt die Stimme oft. Aufräumen und beim nächsten Tippen neu freischalten.
      if (IST_IOS && !speaking) { try { speechSynthesis.cancel(); if (speechSynthesis.paused) speechSynthesis.resume(); } catch { /* egal */ } tonFrei = false; }
    }
    else if (IST_IOS) { befehlEnde(); ohrStopp(); }
    // v8.9.0: Am Mac hört Friday auch im anderen Tab weiter. Hat das Whisper-Hintergrund-Ohr übernommen,
    // schweigt Safaris Spracherkennung, sonst läuft sie einfach weiter (so lange Safari sie lässt).
    else if (window.FridayWhisperOhr?.aktiv?.()) ohrStopp();
  });
  window.addEventListener("pageshow", () => ohrSpaeter(400));
  setTimeout(ohrStart, 800);

  // ---------- Friday anrufen (freihändiges Gespräch: zuhören ↔ antworten) ----------
  let callActive = false, callRec = null, callMuted = false, callVoicePrev = null;
  const callStatus = (t) => { const e = $("call-status"); if (e) e.textContent = t; };
  const callOrb = (state) => { const o = $("call-orb"); if (o) o.className = "call-orb" + (state ? " " + state : ""); };
  const callText = (t) => { const e = $("call-transcript"); if (e) e.textContent = t; };

  function openCall() {
    if (!Recognition) { addMessage("friday", "Für den Anruf brauche ich Spracherkennung – nutze Chrome/Safari oder die App."); return; }
    if (callActive) return;
    callActive = true; callMuted = false;
    $("call")?.classList.remove("hidden");
    $("call-mute")?.classList.remove("off");
    callText("");
    const vt = $("voice-toggle"); callVoicePrev = vt ? vt.checked : null; if (vt) vt.checked = true; // Vorlesen fürs Gespräch an
    befehlEnde(); ohrStopp();
    callOrb("listening"); callStatus("Verbunden – ich höre");
    setTimeout(callListen, IST_IOS ? 450 : 50); // iPhone: erst das Friday-Ohr ganz ausgehen lassen
  }

  function closeCall() {
    callActive = false;
    if (callRec) { try { callRec.abort(); } catch { /* egal */ } callRec = null; }
    try { speechSynthesis?.cancel(); } catch { /* egal */ }
    try { audio.pause(); } catch { /* egal */ }
    $("call")?.classList.add("hidden");
    const vt = $("voice-toggle"); if (vt && callVoicePrev !== null) vt.checked = callVoicePrev;
    if (!busy && !speaking) zeigeRuhe();
    ohrSpaeter(IST_IOS ? 500 : 250);
  }

  function callListen() {
    if (!callActive || callMuted || speaking || busy) return;
    const rec = new Recognition();
    rec.lang = "de-DE"; rec.interimResults = true; rec.maxAlternatives = 1;
    callRec = rec;
    callOrb("listening"); callStatus("Ich höre…");
    let finalText = "";
    rec.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) finalText += r[0].transcript; else interim += r[0].transcript;
      }
      callText((finalText + " " + interim).trim());
    };
    rec.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        addMessage("friday", "Ich brauche die Mikrofon-Erlaubnis für den Anruf.");
        closeCall();
      }
    };
    rec.onend = async () => {
      callRec = null;
      if (!callActive) return;
      const text = finalText.trim();
      if (!text) { if (callActive && !callMuted) setTimeout(callListen, 250); return; } // nichts gehört → weiter zuhören
      callOrb("speaking"); callStatus("Friday antwortet…"); callText(text);
      try { await send(text); } catch { /* Fehler zeigt send selbst */ }
      if (callActive) { callText(""); callListen(); }
    };
    try { rec.start(); } catch { setTimeout(() => { if (callActive) callListen(); }, 400); }
  }

  $("call-btn")?.addEventListener("click", openCall);
  $("call-hang")?.addEventListener("click", closeCall);
  $("call-mute")?.addEventListener("click", () => {
    callMuted = !callMuted;
    $("call-mute")?.classList.toggle("off", callMuted);
    if (callMuted) { callStatus("Stumm – tipp aufs Mikro zum Weitersprechen"); callOrb(""); if (callRec) { try { callRec.abort(); } catch { /* egal */ } } }
    else { callStatus("Ich höre…"); callListen(); }
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && callActive) closeCall(); });

  // ---------- Start ----------
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
  if (token) showApp();
  else showLogin();
})();
