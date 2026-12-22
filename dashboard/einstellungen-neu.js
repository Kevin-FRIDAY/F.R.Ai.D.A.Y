// F.R.Ai.D.A.Y Einstellungen, Teil 3 (v9.7.0) – Kevins Wunsch „Einstellungen erweitern, neu anordnen und verschönern“.
// • Neu geordnet: 10 Bereiche (Übersicht, Profil & Start, Design & Farben, Anzeige & Bedienung, Stimme & Hören, Assistent,
//   Mitteilungen & Ruhe, Welt & Werkzeuge, Datenschutz, System & Daten). Die Schalter selbst sind dieselben wie vorher.
// • Übersicht: alle Bereiche als Kacheln mit Anzahl der Einstellungen, antippen = Bereich öffnen.
// • Neue Einstellungen: Größere Knöpfe, Deutlicher Auswahl-Rahmen, Kompakte Fenster, Grüner Haken an/aus,
//   Automatisch sperren (nur dieses Gerät), Jetzt sperren, Zugriffe dieses Geräts (Mikrofon, Kamera, Standort, Mitteilungen),
//   Überall abmelden, Sicherheits-Zentrale/Datenschutz/Logbuch, Speicher dieses Geräts, Zwischenspeicher leeren.
// Werte liegen als friday_* in localStorage (einstellungen-sync.js spiegelt sie zum Mac; friday_autosperre bleibt auf dem Gerät).
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const box = $("settings");
  if (!box) return;
  const F = window.Friday || {};
  const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  const set = (k, v) => { try { localStorage.setItem(k, v); } catch { /* privat */ } };
  const esc = F.escapeHtml || ((t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])));
  const html = document.documentElement;

  // ---------- 1. Übersicht: alle Bereiche als Kacheln ----------
  function bereicheMalen() {
    const ziel = $("set-bereiche"); if (!ziel) return;
    const tabs = [...box.querySelectorAll(".set-tab")].filter((t) => t.dataset.setTab !== "schnell");
    ziel.innerHTML = tabs.map((t) => {
      const pane = box.querySelector(`.set-pane[data-pane="${t.dataset.setTab}"]`);
      const n = pane ? pane.querySelectorAll(".set-g-body > label.switch, .set-g-body > label.row-field, .set-g-body > .row-field, .set-g-body > .set-feld").length : 0;
      const ico = t.querySelector(".set-tab-ico")?.textContent || "";
      const name = t.querySelector(".set-tab-txt b")?.textContent || "";
      const sub = t.querySelector(".set-tab-txt small")?.textContent || "";
      return `<button type="button" class="set-bereich" data-zu="${esc(t.dataset.setTab)}" data-kein-haken>
        <span class="sb-ico" aria-hidden="true">${esc(ico)}</span>
        <span class="sb-txt"><b>${esc(name)}</b><small>${esc(sub)}</small></span>
        ${n ? `<em class="sb-zahl" title="${n} Einstellungen">${n}</em>` : ""}</button>`;
    }).join("");
  }
  box.addEventListener("click", (e) => {
    const b = e.target.closest(".set-bereich"); if (!b) return;
    box.querySelector(`.set-tab[data-set-tab="${CSS.escape(b.dataset.zu)}"]`)?.click();
  });
  bereicheMalen();
  // Gespeicherter Reiter, den es nicht mehr gibt → Übersicht
  if (!box.querySelector(`.set-pane[data-pane="${get("friday_set_tab") || "schnell"}"]`)) set("friday_set_tab", "schnell");

  // ---------- 2. Neue Schalter ----------
  const FLAGS = [
    ["set-grossknoepfe", "friday_grossknoepfe", false, "set-gross"],
    ["set-fokusrahmen", "friday_fokusrahmen", false, "set-fokus"],
    ["set-kompakt", "friday_kompakt", false, "set-kompakt"],
    ["set-haken", "friday_haken", true, null],
  ];
  const an = (key, std) => { const v = get(key); return v == null ? std : v === "1"; };
  function anwenden() {
    for (const [, key, std, klasse] of FLAGS) if (klasse) html.classList.toggle(klasse, an(key, std));
    html.classList.toggle("set-ohne-haken", !an("friday_haken", true));
  }
  for (const [id, key, std] of FLAGS) {
    const el = $(id); if (!el) continue;
    el.checked = an(key, std);
    el.addEventListener("change", () => { set(key, el.checked ? "1" : "0"); anwenden(); window.dispatchEvent(new Event("friday-settings")); });
  }
  addEventListener("storage", (e) => { if (e.key && FLAGS.some((f) => f[1] === e.key)) { for (const [id, key, std] of FLAGS) { const el = $(id); if (el) el.checked = an(key, std); } anwenden(); } });
  anwenden();

  // ---------- 3. Sperre ----------
  const sperrEl = $("set-autosperre");
  let letzteAktion = Date.now();
  const merke = () => { letzteAktion = Date.now(); };
  ["pointerdown", "keydown", "touchstart", "wheel"].forEach((t) => addEventListener(t, merke, { passive: true, capture: true }));
  function sperren() {
    const app = $("app");
    if (!app || app.classList.contains("hidden")) return; // schon gesperrt / nicht angemeldet
    try { speechSynthesis?.cancel?.(); } catch { /* egal */ }
    box.classList.add("hidden");
    $("logout")?.click();
  }
  if (sperrEl) {
    sperrEl.value = get("friday_autosperre") || "0";
    sperrEl.addEventListener("change", () => { set("friday_autosperre", sperrEl.value); merke(); });
  }
  setInterval(() => {
    const min = Number(get("friday_autosperre")) || 0;
    if (!min) return;
    // Spricht oder hört Friday gerade, zählt das als Benutzung.
    if (F.sprichtGerade?.() || F.beschaeftigt?.()) { merke(); return; }
    if (Date.now() - letzteAktion > min * 60000) { merke(); sperren(); }
  }, 20000);
  $("set-jetzt-sperren")?.addEventListener("click", sperren);

  // ---------- 4. Zugriffe dieses Geräts ----------
  const RECHTE = [["microphone", "🎤", "Mikrofon"], ["camera", "📷", "Kamera"], ["geolocation", "📍", "Standort"], ["notifications", "🔔", "Mitteilungen"]];
  const STAND = { granted: ["erlaubt", "ok"], denied: ["gesperrt", "bad"], prompt: ["fragt nach", "warn"] };
  async function rechteMalen() {
    const ziel = $("set-rechte"); if (!ziel) return;
    const zeilen = await Promise.all(RECHTE.map(async ([name, ico, titel]) => {
      let st = null;
      try { st = (await navigator.permissions?.query({ name }))?.state || null; } catch { st = null; }
      if (!st && name === "notifications" && "Notification" in window) st = Notification.permission === "default" ? "prompt" : Notification.permission;
      const [text, klasse] = STAND[st] || ["unbekannt", "off"];
      return `<div class="set-recht ${klasse}"><span class="sr-ico" aria-hidden="true">${ico}</span><span class="sr-name">${titel}</span><b>${text}</b></div>`;
    }));
    ziel.innerHTML = zeilen.join("");
  }

  // ---------- 5. Anmeldungen ----------
  const info = (t) => { const el = $("set-sicher-info"); if (el) el.textContent = t || ""; };
  let abBereit = 0;
  $("set-ueberall-ab")?.addEventListener("click", async (e) => {
    const b = e.currentTarget;
    // Zweimal tippen statt Bestätigungs-Fenster (confirm() hängt im Safari-Vollbild).
    if (Date.now() - abBereit > 5000) { abBereit = Date.now(); b.textContent = "Wirklich? Nochmal tippen"; info("Noch einmal tippen, dann sind alle anderen Geräte abgemeldet."); setTimeout(() => { if (Date.now() - abBereit >= 5000) b.textContent = "🚪 Überall abmelden"; }, 5200); return; }
    abBereit = 0; b.disabled = true; b.textContent = "Melde ab …";
    try {
      const r = await (await F.api("/api/sicherheit/ueberall-abmelden", { method: "POST", body: "{}" })).json();
      if (r.token) F.neueAnmeldung?.(r.token);
      info(r.text || "Alle anderen Geräte sind abgemeldet.");
      window.FridayHaken?.zeige(b, "Andere Geräte abgemeldet");
    } catch { info("Hat nicht geklappt – ist der Mac erreichbar?"); window.FridayHaken?.fehler(b, "Mac nicht erreichbar"); }
    b.disabled = false; b.textContent = "🚪 Überall abmelden";
  });
  box.addEventListener("click", (e) => {
    const ck = e.target.closest("[data-set-ck]");
    if (ck) { box.classList.add("hidden"); window.FridayCockpit?.open({ tab: ck.dataset.setCk }); return; }
    const go = e.target.closest("[data-set-go]");
    if (go) { box.classList.add("hidden"); $(go.dataset.setGo)?.click(); }
  });

  // ---------- 6. Dieses Gerät ----------
  const gb = (b) => (b >= 1e9 ? `${(b / 1e9).toLocaleString("de-DE", { maximumFractionDigits: 1 })} GB` : b >= 1e6 ? `${(b / 1e6).toLocaleString("de-DE", { maximumFractionDigits: 1 })} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`);
  async function geraetMalen() {
    const ziel = $("set-geraet"); if (!ziel) return;
    let belegt = null, frei = null, lsByte = 0, caches = 0;
    try { const e = await navigator.storage?.estimate?.(); if (e) { belegt = e.usage; frei = e.quota; } } catch { /* egal */ }
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); lsByte += (k.length + (localStorage.getItem(k) || "").length) * 2; } } catch { /* egal */ }
    try { caches = (await window.caches?.keys?.())?.length || 0; } catch { /* egal */ }
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const zeile = (k, v) => `<div class="si-zeile"><span>${esc(k)}</span><b>${esc(v)}</b></div>`;
    ziel.innerHTML = [
      zeile("Gerät", ios ? "iPhone / iPad" : /Mac/.test(navigator.userAgent) ? "Mac" : "Computer"),
      zeile("Friday im Browser", belegt != null ? `${gb(belegt)} belegt` : "unbekannt"),
      zeile("Platz für Friday", frei != null ? `bis ${gb(frei)}` : "unbekannt"),
      zeile("Einstellungen hier", gb(lsByte)),
      zeile("Zwischenspeicher", caches ? `${caches} Ablage${caches === 1 ? "" : "n"}` : "leer"),
      zeile("Als App installiert", matchMedia("(display-mode: standalone)").matches || navigator.standalone ? "ja" : "nein (läuft im Browser)"),
    ].join("");
  }
  $("set-cache-leeren")?.addEventListener("click", async (e) => {
    const b = e.currentTarget; b.disabled = true; b.textContent = "Leere …";
    try {
      if (window.caches) for (const k of await caches.keys()) await caches.delete(k);
      const regs = (await navigator.serviceWorker?.getRegistrations?.()) || [];
      for (const r of regs) await r.update().catch(() => {});
    } catch { /* egal */ }
    b.textContent = "Erledigt – lade neu …";
    setTimeout(() => location.reload(), 600);
  });
  $("set-system-auf")?.addEventListener("click", () => { box.classList.add("hidden"); window.FridaySystem?.open("uebersicht"); });

  // ---------- Beim Öffnen eines Bereichs frisch messen ----------
  const beobachter = () => {
    if (box.classList.contains("hidden")) return;
    const aktiv = box.querySelector(".set-pane.on")?.dataset.pane;
    if (aktiv === "privat") rechteMalen();
    if (aktiv === "system") geraetMalen();
  };
  const mo = new MutationObserver(beobachter);
  mo.observe(box, { attributes: true, attributeFilter: ["class"] });
  box.querySelectorAll(".set-pane").forEach((p) => mo.observe(p, { attributes: true, attributeFilter: ["class"] }));

  window.FridayEinstellungenNeu = { sperren, rechteMalen, geraetMalen, bereicheMalen };
})();
