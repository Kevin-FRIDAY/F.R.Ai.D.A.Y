// F.R.Ai.D.A.Y System-Zentrale = seit v9.5.0 „Friday-System“: EIN Fenster für alles, was Friday selbst betrifft.
// Reiter: Übersicht (Karten, Live-Ringe, Verlauf, Dienste, Eckdaten) · Gehirn · Datenbank · Gedächtnis · Werkzeuge.
// Alles lokal vom Mac (GET /api/system/live), kostet kein Claude-Guthaben.
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const F = window.Friday || {};
  const api = F.api;
  const esc = F.escapeHtml || ((s) => String(s));
  const sheet = $("brain");
  if (!sheet || !api) return;

  const UMFANG = 2 * Math.PI * 42;
  let timer = null, status = null, live = null;

  // ---------- Reiter ----------
  // v9.5.0 (Kevins Wunsch „alles, was Friday direkt betrifft – Datenbank und System – zusammen, schön und übersichtlich,
  // nicht 40 verschiedene Tabs“): EIN Fenster mit fünf Reitern. Übersicht (vorher Übersicht + Dienste), Gehirn,
  // Datenbank (vorher eigenes Fenster), Gedächtnis, Werkzeuge (Wartung + alles rund um Friday zum Antippen).
  const TITEL = { uebersicht: "Friday-System", gehirn: "Fridays Gehirn", datenbank: "Fridays Datenbank", gedaechtnis: "Fridays Gedächtnis", werkzeuge: "Werkzeuge & Wartung" };
  const tabs = sheet.querySelectorAll(".sz-tabs button");
  function zeigeReiter(name) {
    if (!sheet.querySelector(`.sz-pane[data-pane="${name}"]`)) name = "uebersicht";
    tabs.forEach((b) => { const an = b.dataset.sz === name; b.classList.toggle("active", an); b.setAttribute("aria-selected", an ? "true" : "false"); });
    sheet.querySelectorAll(".sz-pane").forEach((p) => p.classList.toggle("hidden", p.dataset.pane !== name));
    try { localStorage.setItem("fsz_tab", name); } catch { /* egal */ }
    const h2 = sheet.querySelector(".sz-title h2");
    if (h2) h2.textContent = TITEL[name] || "Friday-System";
    sheet.dataset.reiter = name;
    window.dispatchEvent(new CustomEvent("friday-sz-reiter", { detail: name }));
  }
  tabs.forEach((b) => b.addEventListener("click", () => zeigeReiter(b.dataset.sz)));
  // v9.5.0: Einmalig mit der neuen Übersicht starten, danach merkt sich Friday den letzten Reiter.
  try {
    if (localStorage.getItem("fsz_v95") !== "1") { localStorage.setItem("fsz_v95", "1"); localStorage.setItem("fsz_gehirn_v1", "1"); localStorage.setItem("fsz_tab", "uebersicht"); }
    zeigeReiter(localStorage.getItem("fsz_tab") || "uebersicht");
  } catch { zeigeReiter("uebersicht"); }

  // ---------- Hilfen ----------
  const dauer = (s) => {
    if (s == null) return "–";
    const t = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
    if (t) return `${t} T ${h} Std`;
    if (h) return `${h} Std ${m} Min`;
    return `${Math.max(1, m)} Min`;
  };
  const stufe = (p) => (p >= 90 ? "bad" : p >= 70 ? "warn" : "ok");
  function ring(id, prozent, text, sub) {
    const el = $(id); if (!el) return;
    const p = Math.max(0, Math.min(100, Number(prozent) || 0));
    const val = el.querySelector(".sz-g-val");
    val.style.strokeDasharray = `${UMFANG}`;
    val.style.strokeDashoffset = `${UMFANG * (1 - p / 100)}`;
    el.dataset.stufe = stufe(p);
    el.querySelector("b").textContent = text;
    let s = el.querySelector(".sz-g-sub");
    if (!s) { s = document.createElement("em"); s.className = "sz-g-sub"; el.querySelector(".sz-g-txt").append(s); }
    s.textContent = sub || "";
  }
  function spark(verlauf) {
    const svg = $("sz-spark"); if (!svg || !verlauf?.length) return;
    const n = Math.max(verlauf.length, 2);
    const pfad = (k) => verlauf.map((v, i) => `${i ? "L" : "M"}${((i / (n - 1)) * 300).toFixed(1)},${(68 - (v[k] / 100) * 64).toFixed(1)}`).join(" ");
    svg.querySelector(".sz-sp-cpu").setAttribute("d", pfad("cpu"));
    svg.querySelector(".sz-sp-ram").setAttribute("d", pfad("ram"));
  }

  // ---------- Live-Werte ----------
  async function ladeLive() {
    try {
      live = await (await api("/api/system/live")).json();
    } catch { live = null; }
    malen();
  }
  function malen() {
    const L = live;
    if (L) {
      ring("sz-g-cpu", L.cpu.prozent, `${L.cpu.prozent}%`, `${L.cpu.kerne} Kerne`);
      ring("sz-g-ram", L.ram.prozent, `${L.ram.prozent}%`, `${L.ram.belegtGB} / ${L.ram.gesamtGB} GB`);
      if (L.platte) ring("sz-g-disk", L.platte.prozent, `${L.platte.prozent}%`, `${Math.round(L.platte.freiGB)} GB frei`);
      ring("sz-g-fri", Math.min(100, (L.friday.ramMB / 1024) * 100), `${L.friday.ramMB}`, "MB Speicher");
      spark(L.verlauf);
    }
    const facts = $("sz-facts");
    if (facts) {
      const s = status || {};
      const kachel = (k, v) => `<div class="sz-fact"><small>${esc(k)}</small><b>${esc(v)}</b></div>`;
      facts.innerHTML = [
        kachel("Friday läuft seit", dauer(L?.friday.laufzeit ?? s.uptime)),
        kachel("Rechner an seit", dauer(L?.rechner.laufzeit)),
        kachel("Version", s.version || "–"),
        kachel("Letzte Sicherung", s.sicherung?.letzte ? (F.relTime ? F.relTime(new Date(s.sicherung.letzte)) : new Date(s.sicherung.letzte).toLocaleString("de-DE")) : "keine"),
        kachel("Fridays Daten", L ? `${L.friday.datenMB} MB` : "–"),
        kachel("System", L ? `${L.rechner.plattform} · ${L.rechner.arch}` : "–"),
        kachel("Prozessor", L?.cpu.modell ? L.cpu.modell.replace(/\(R\)|\(TM\)|CPU|Processor/gi, "").replace(/\s+/g, " ").trim() : "–"),
        kachel("Node", L?.friday.node || "–"),
      ].join("");
    }
    zusammenfassung();
  }

  // ---------- Kopf: Gesamtzustand ----------
  function zusammenfassung() {
    const s = status;
    const sum = $("sz-summary"), score = $("sz-score");
    if ($("sz-version")) $("sz-version").textContent = s?.version || "–";
    if (!s) { if (sum) sum.textContent = "Server nicht erreichbar"; sheet.dataset.zustand = "bad"; if (score) score.textContent = "!"; return; }
    const punkte = [
      ["Gehirn", true],
      ["Mac", Boolean(s.agent?.online)],
      ["Sicherung", Boolean(s.sicherung?.letzte) && Date.now() - Date.parse(s.sicherung.letzte) < 7 * 864e5],
      ["Speicher", !live || live.ram.prozent < 92],
      ["Festplatte", !live?.platte || live.platte.prozent < 92],
      ["Prozessor", !live || live.cpu.prozent < 90],
    ];
    const gut = punkte.filter((p) => p[1]).length;
    const schlecht = punkte.filter((p) => !p[1]).map((p) => p[0]);
    if (score) score.textContent = `${Math.round((gut / punkte.length) * 100)}`;
    sheet.dataset.zustand = schlecht.length === 0 ? "ok" : schlecht.length <= 2 ? "warn" : "bad";
    if (sum) sum.textContent = schlecht.length ? `${schlecht.length === 1 ? "Ein Hinweis" : `${schlecht.length} Hinweise`}: ${schlecht.join(", ")}` : "Alle Systeme laufen";
  }

  // Dienste-Kacheln, die app.js nicht selbst setzt
  function dienstExtras() {
    const setz = (id, an, tAn, tAus) => { const el = $(id); if (!el) return; el.textContent = an ? tAn : tAus; el.className = an ? "ok" : "off"; };
    setz("st-wake", $("wake-toggle")?.checked, "hört zu", "aus");
    setz("st-net", navigator.onLine !== false, "online", "offline");
    if (status) setz("st-screen", status.agent?.online, "verfügbar", "Mac aus");
    const bat = $("st-battery");
    if (bat && bat.textContent === "-") { bat.textContent = "unbekannt"; bat.className = "off"; }
    const srv = $("st-server");
    if (srv && srv.textContent === "offline") srv.className = "bad";
  }

  window.addEventListener("friday-status", (e) => { status = e.detail || null; if (!sheet.classList.contains("hidden")) { dienstExtras(); zusammenfassung(); malen(); } });
  window.addEventListener("online", dienstExtras);
  window.addEventListener("offline", dienstExtras);

  // ---------- Öffnen / Schließen: nur messen, solange die Zentrale offen ist ----------
  function aufAuf() {
    if (sheet.classList.contains("hidden")) { clearInterval(timer); timer = null; return; }
    if (timer) return;
    window.dispatchEvent(new CustomEvent("friday-sz-reiter", { detail: sheet.dataset.reiter || "uebersicht" }));
    karten();
    dienstExtras();
    ladeLive();
    timer = setInterval(() => { if (document.visibilityState !== "hidden") ladeLive(); }, 4000);
  }
  new MutationObserver(aufAuf).observe(sheet, { attributes: true, attributeFilter: ["class"] });

  // ---------- Werkzeuge ----------
  const msg = (t) => { const m = $("sz-msg"); if (m) m.textContent = t; };
  const schliessen = () => sheet.classList.add("hidden");
  sheet.querySelectorAll("[data-sz-go]").forEach((b) => b.addEventListener("click", () => { schliessen(); $(b.dataset.szGo)?.click(); }));
  sheet.querySelectorAll("[data-sz-nav]").forEach((b) => b.addEventListener("click", () => { schliessen(); document.querySelector(`.nav-item[data-nav="${b.dataset.szNav}"]`)?.click(); }));
  sheet.querySelectorAll("[data-sz-act]").forEach((b) => b.addEventListener("click", async () => {
    const was = b.dataset.szAct;
    if (was === "neuladen") { location.reload(); return; }
    if (was === "cache") {
      msg("Leere Zwischenspeicher …");
      try {
        if (window.caches) for (const k of await caches.keys()) await caches.delete(k);
        const regs = (await navigator.serviceWorker?.getRegistrations?.()) || [];
        for (const r of regs) await r.update().catch(() => {});
      } catch { /* egal */ }
      msg("Erledigt. Lade neu …");
      setTimeout(() => location.reload(), 600);
      return;
    }
    if (was === "sichern") {
      b.disabled = true; msg("Sichere Daten und Programm …");
      try {
        const r = await api("/api/backups", { method: "POST" });
        const j = await r.json();
        msg(r.ok ? "Sicherung fertig ✓" : j.error || "Sicherung hat nicht geklappt.");
        F.refreshStatus?.();
      } catch { msg("Sicherung hat nicht geklappt."); }
      b.disabled = false;
      return;
    }
    if (was === "update") {
      const sub = $("sz-upd-sub");
      if (sub) sub.textContent = "Prüfe GitHub …";
      try {
        const u = await (await api("/api/update")).json();
        if (u.available) {
          if (sub) sub.textContent = `Neu: ${u.latest} – tippen zum Installieren`;
          b.dataset.szAct = "installieren";
          msg(`Version ${u.latest} ist da. Noch einmal tippen, dann installiert Friday sie (vorher wird gesichert).`);
        } else if (sub) sub.textContent = u.error ? "Konnte nicht prüfen" : `Aktuell ✓ (${u.installed})`;
      } catch { if (sub) sub.textContent = "Konnte nicht prüfen"; }
      return;
    }
    if (was === "installieren") {
      try { await api("/api/update", { method: "POST" }); msg("Update läuft – siehe Ladebalken oben."); } catch { msg("Update konnte nicht starten."); }
      b.dataset.szAct = "update";
    }
  }));

  // ---------- v9.5.0: Übersicht-Karten – Friday auf einen Blick, antippen = passender Reiter ----------
  const relZeit = (iso) => (iso ? (F.relTime ? F.relTime(new Date(iso)) : new Date(iso).toLocaleString("de-DE")) : "");
  const zahl = (n) => Number(n || 0).toLocaleString("de-DE");
  const KARTEN_SVG = {
    gehirn: '<path d="M9 4a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 6 1V5a3 3 0 0 0-3-1z"/><path d="M15 4a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-6 1"/>',
    datenbank: '<ellipse cx="12" cy="5.5" rx="7" ry="2.5"/><path d="M5 5.5v6c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5v-6M5 11.5v6c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5v-6"/>',
    gedaechtnis: '<path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z"/>',
    sicherung: '<path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
    mac: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M9 20h6M12 16v4"/>',
  };
  function karte(id, ziel, titel, wert, unter, stufe = "") {
    return `<button type="button" class="sz-karte${stufe ? ` ${stufe}` : ""}" data-sz-tab="${ziel}" id="sz-k-${id}">
      <span class="sz-k-ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${KARTEN_SVG[id]}</svg></span>
      <span class="sz-k-txt"><small>${esc(titel)}</small><b>${esc(wert)}</b><em>${esc(unter)}</em></span><span class="sz-k-pfeil" aria-hidden="true">›</span></button>`;
  }
  async function karten() {
    const ziel = $("sz-karten"); if (!ziel) return;
    const s = status || {};
    const [db, mem, gh] = await Promise.all([
      api("/api/wissen/uebersicht").then((r) => r.json()).catch(() => null),
      api("/api/memory").then((r) => r.json()).catch(() => null),
      api("/api/gehirn").then((r) => r.json()).catch(() => null),
    ]);
    const fakten = Array.isArray(mem) ? mem.length : Array.isArray(mem?.facts) ? mem.facts.length : Array.isArray(mem?.fakten) ? mem.fakten.length : null;
    const heute = Number.isFinite(gh?.aktivitaet?.heute) ? gh.aktivitaet.heute : null;
    const sich = s.sicherung?.letzte;
    const sichAlt = !sich || Date.now() - Date.parse(sich) > 7 * 864e5;
    ziel.innerHTML = [
      karte("gehirn", "gehirn", "Gehirn", heute != null ? `${zahl(heute)} Aktionen` : "bereit", gh?.befehle?.erfolg != null ? `heute · ${gh.befehle.erfolg} % Erfolg` : "Denken, Lernen, Handeln"),
      karte("datenbank", "datenbank", "Datenbank", db ? `${zahl(db.gesamt)} Einträge` : "–", db ? `+${zahl(db.heute)} heute` : "nicht erreichbar"),
      karte("gedaechtnis", "gedaechtnis", "Gedächtnis", fakten != null ? `${zahl(fakten)} Fakten` : "–", "dauerhaft gemerkt"),
      karte("sicherung", "werkzeuge", "Sicherung", sich ? relZeit(sich) : "keine", sichAlt ? "bitte bald sichern" : "alles gesichert", sichAlt ? "warn" : "ok"),
      karte("mac", "uebersicht-live", "Mac", s.agent?.online ? "verbunden" : "getrennt", s.agent?.online ? "Friday steuert den Mac" : "Mac-Agent aus", s.agent?.online ? "ok" : "warn"),
    ].join("");
  }
  sheet.addEventListener("click", (e) => {
    const b = e.target.closest("[data-sz-tab]"); if (!b) return;
    if (b.dataset.szTab === "uebersicht-live") { sheet.querySelector(".sz-gauges")?.scrollIntoView({ block: "start", behavior: "smooth" }); return; }
    zeigeReiter(b.dataset.szTab);
  });

  // ---------- v9.5.0: „Alles rund um Friday“ – Gehirn, Agenten, Wissen, System als Kacheln (aus modi-daten.js) ----------
  // Gleiche Einteilung wie im Werkzeug-Menü (Bereiche Kommando, Wissen, System). Was hier schon ein Reiter ist, springt zum Reiter.
  const EIGEN = { "nav:system": "uebersicht", "nav:wissen": "datenbank", "fn:FridayWissen.oeffne": "datenbank", "#gehirn-open": "gehirn" };
  function allesMalen() {
    const ziel = $("sz-alles"); const MD = window.FridayModiDaten;
    if (!ziel || !MD || ziel.childElementCount) return;
    const gruppen = [];
    for (const id of ["kommando", "wissen", "system"]) {
      const m = MD.finde(id); if (!m) continue;
      for (const e of m.f) {
        const teile = e.teile?.length ? e.teile : [{ name: e.name, hint: e.hint, o: e.o }];
        gruppen.push({ farbe: m.farbe, name: e.name, svg: (e.icon && MD.SYM?.[e.icon]) || m.svg, teile: teile.filter((t) => !/^(nav:einstellungen)$/.test(t.o)) });
      }
    }
    ziel.innerHTML = gruppen.filter((g) => g.teile.length).map((g, gi) => `<section class="sz-gruppe" style="--mc:${g.farbe}">
        <h4><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${g.svg}</svg>${esc(g.name)}</h4>
        <div class="sz-g-liste">${g.teile.map((t, ti) => `<button type="button" class="sz-teil" data-g="${gi}" data-t="${ti}"><b>${esc(t.name)}</b><small>${esc(t.hint)}</small></button>`).join("")}</div>
      </section>`).join("");
    ziel.addEventListener("click", (ev) => {
      const b = ev.target.closest(".sz-teil"); if (!b) return;
      const t = gruppen.filter((g) => g.teile.length)[Number(b.dataset.g)]?.teile[Number(b.dataset.t)]; if (!t) return;
      if (EIGEN[t.o]) { zeigeReiter(EIGEN[t.o]); sheet.querySelector(".sz-box")?.scrollTo?.({ top: 0, behavior: "smooth" }); return; }
      schliessen();
      if (t.o.startsWith("url:")) MD.oeffne(t.o); else setTimeout(() => MD.oeffne(t.o), 40);
    });
  }
  window.addEventListener("friday-sz-reiter", (e) => { if (e.detail === "werkzeuge") allesMalen(); });
  setTimeout(allesMalen, 2500);

  function oeffnen(reiter) {
    sheet.classList.remove("hidden");
    if (reiter) zeigeReiter(reiter);
    else window.dispatchEvent(new CustomEvent("friday-sz-reiter", { detail: sheet.dataset.reiter || "uebersicht" }));
  }

  window.FridaySystem = { aktualisieren: ladeLive, reiter: zeigeReiter, open: oeffnen };
})();
