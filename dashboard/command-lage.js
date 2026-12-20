// Design „Command Center“ (v7.9.0): Lagezentrum wie auf Kevins Vorlagebildern (Lagezentrum · Command Center).
// Der Globus bleibt wie gewohnt über das ganze Bild (Kevin, v5.10.2). Nur in diesem Design schweben
// darüber feine Orange-Glas-Leisten:
//   • oben: „FRIDAY Lagezentrum“, Datenstand, Uhrzeit, Knöpfe Welt-Alarm / Lagebild / Videos / Schließen
//   • links: Navigation (Lagezentrum, Überwachung, Markt, Werkstatt, Einstellungen) + Welt-Nachrichten
//   • rechts: Echtzeit-Lage (Welt-Alarm GDACS, stärkstes Erdbeben USGS), Markt-Überblick, Wetter
//   • unten: öffentliche Live-Kameras (Verkehrskameras), System-Status (echte Mac-Werte), Mission Control (Aufgaben)
// Nur echte Daten aus den vorhandenen Endpunkten (/api/lage, /api/lage-alarm, /api/lage-beben,
// /api/marktplus/uebersicht/indizes, Wetter-Karte der Startseite). Fehlt etwas: „nicht erreichbar“.
// Während der Welt-Runde (schwebende Karten) und bei gewähltem Land rücken die Seitenleisten zur Seite.
// Mit „◧“ lassen sich die Leisten ganz ausblenden (Merker friday_cc_lage_leisten).
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const aktiv = () => document.documentElement.dataset.design === "command";
  const lageOffen = () => Boolean($("lage") && !$("lage").classList.contains("hidden"));
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const api = async (p) => { const f = window.Friday?.api; if (!f) throw new Error("noch nicht angemeldet"); const r = await f(p); return r.json(); };
  const svg = (inner) => `<svg viewBox="0 0 24 24" class="ccl-i" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
  const vor = (ms) => { if (!Number.isFinite(ms)) return ""; const m = Math.round((Date.now() - ms) / 60000); return m < 60 ? `vor ${Math.max(1, m)} Min.` : m < 1440 ? `vor ${Math.round(m / 60)} Std.` : `vor ${Math.round(m / 1440)} Tg.`; };
  const zahl = (v, st = 2) => Number(v).toLocaleString("de-DE", { minimumFractionDigits: st, maximumFractionDigits: st });
  const sauberUrl = (u) => (/^https:\/\/[^\s'"\\()<>]+$/.test(u || "") ? u : "");

  const I = {
    logo: '<svg viewBox="0 0 48 48" class="ccl-logo" aria-hidden="true"><circle cx="24" cy="24" r="19" fill="none" stroke="#ff8a1e" stroke-width="3" stroke-dasharray="20 6"/><circle cx="24" cy="24" r="11" fill="none" stroke="#ffb347" stroke-width="2.4"/><circle cx="24" cy="24" r="4" fill="#ff8a1e"/></svg>',
    welt: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/>',
    kamera: '<rect x="2" y="7" width="15" height="11" rx="2"/><path d="M17 11l5-3v9l-5-3"/>',
    markt: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    werkstatt: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.4 2.4-2.6-.4-.4-2.6z"/>',
    einst: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    haus: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
    wetter: '<path d="M8.5 6.5a3.5 3.5 0 0 1 6.4 1"/><path d="M7 19h10a4 4 0 0 0 .6-7.95A5.5 5.5 0 0 0 7.1 10.2 4.4 4.4 0 0 0 7 19z"/>',
    leisten: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16M15 4v16"/>',
  };
  const TYP = { EQ: "Erdbeben", TC: "Wirbelsturm", FL: "Flut", VO: "Vulkan", WF: "Waldbrand", DR: "Dürre" };
  const STUFE = { Red: "Rot", Orange: "Orange", Green: "Grün" };

  let root = null;
  function bauen() {
    if (root || !$("lage")) return;
    root = document.createElement("div");
    root.id = "cc-lage";
    root.className = "cc-nur";
    root.innerHTML = `
      <header class="ccl-kopf ccl-glas">
        <div class="ccl-marke"><img src="/icon.svg" class="cc-logo-orig" alt="" aria-hidden="true"><span><b>F.R.Ai.D.A.Y</b><small>Lagezentrum</small></span></div>
        <div class="ccl-status" id="ccl-status"><span class="ccl-pill"><i class="ccl-dot"></i>Lade Weltlage …</span></div>
        <div class="ccl-zeit"><b id="ccl-uhr">--:--</b><small id="ccl-datum"></small></div>
        <div class="ccl-knoepfe">
          <button type="button" data-ccl="alarm" title="Größte aktuelle Katastrophen">⚠ Welt-Alarm</button>
          <button type="button" data-ccl="lagebild" title="Lagebild: alles auf einen Blick">Lagebild</button>
          <button type="button" data-ccl="videos" title="Welt-Videos ansehen">Videos</button>
          <button type="button" data-ccl="leisten" class="ccl-ic" title="Seitenleisten ein/aus">${svg(I.leisten)}</button>
          <button type="button" data-ccl="zu" class="ccl-ic" title="Lagezentrum schließen">✕</button>
        </div>
      </header>
      <aside class="ccl-links">
        <nav class="ccl-nav ccl-glas" aria-label="Bereiche">
          <button type="button" class="an" data-ccl="lage">${svg(I.welt)}Lagezentrum</button>
          <button type="button" data-ccl="ueberwachung">${svg(I.kamera)}Überwachung</button>
          <button type="button" data-ccl="markt">${svg(I.markt)}Markt &amp; Trading</button>
          <button type="button" data-ccl="werkstatt">${svg(I.werkstatt)}3D-Werkstatt</button>
          <button type="button" data-ccl="einstellungen">${svg(I.einst)}Einstellungen</button>
          <button type="button" data-ccl="zu">${svg(I.haus)}Startseite</button>
        </nav>
        <section class="ccl-glas ccl-news">
          <h3>${svg(I.welt)}Welt-Nachrichten</h3>
          <div id="ccl-news-liste"><p class="ccl-leer">Lade Schlagzeilen …</p></div>
        </section>
      </aside>
      <aside class="ccl-rechts">
        <section class="ccl-glas">
          <h3>${svg(I.info)}Echtzeit-Lage</h3>
          <ul class="ccl-echt" id="ccl-echt"><li class="ccl-leer">Lade Welt-Alarm …</li></ul>
        </section>
        <section class="ccl-glas">
          <h3>${svg(I.markt)}Markt-Überblick</h3>
          <table class="ccl-markt" id="ccl-markt"><tr><td class="ccl-leer">Lade Kurse …</td></tr></table>
        </section>
        <section class="ccl-glas ccl-wetter-box">
          <h3>${svg(I.wetter)}Wetter</h3>
          <div id="ccl-wetter"><p class="ccl-leer">Wetter wird geladen …</p></div>
        </section>
      </aside>
      <div class="ccl-unten">
        <section class="ccl-glas ccl-kams">
          <h3>${svg(I.kamera)}Live-Kameras <i class="ccl-live"></i><button type="button" class="ccl-mehr" data-ccl="kameras">Alle Kameras →</button></h3>
          <div class="ccl-kam-liste" id="ccl-kams"><p class="ccl-leer">Lade öffentliche Verkehrskameras …</p></div>
        </section>
        <section class="ccl-glas ccl-sys">
          <h3>${svg(I.info)}System-Status</h3>
          <div id="ccl-sys"><p class="ccl-leer">Lade Systemwerte …</p></div>
        </section>
        <section class="ccl-glas ccl-mission">
          <h3>${svg(I.werkstatt)}Mission Control<button type="button" class="ccl-mehr" data-ccl="aufgaben">Details →</button></h3>
          <ul class="ccl-auf" id="ccl-auf"><li class="ccl-leer">Lade Aufgaben …</li></ul>
        </section>
      </div>`;
    $("lage").append(root);
    root.addEventListener("click", (e) => {
      const b = e.target.closest("[data-ccl]");
      if (b) aktion(b.dataset.ccl);
      const k = e.target.closest("[data-kam]");
      if (k) { window.FridayLiveCams?.zeige?.(k.dataset.kam); return; }
      const n = e.target.closest("[data-land]");
      if (n) window.FridayLage?.showCountry?.(n.dataset.land);
    });
    // Kevin (19.12. abends): „mach das in groß über das ganze Bild, blende alles darum aus“ → Erde im Vollbild ist jetzt
    // Standard (einmalig per Merker friday_cc_lage_gross). Mit „◧“ oben kommen die Kästen jederzeit zurück.
    if (localStorage.getItem("friday_cc_lage_gross") !== "1") {
      localStorage.setItem("friday_cc_lage_leisten", "aus");
      localStorage.setItem("friday_cc_lage_gross", "1");
    }
    if (localStorage.getItem("friday_cc_lage_leisten") === "aus") document.documentElement.classList.add("ccl-ohne");
  }

  const klick = (id) => $(id)?.click();
  function aktion(a) {
    const zu = () => { if (lageOffen()) klick("lage-close"); };
    switch (a) {
      case "alarm": klick("lage-alarm-btn"); break;
      case "lagebild": klick("lage-lb-btn"); break;
      case "videos": klick("lage-videos-btn"); break;
      case "leisten": {
        const ohne = document.documentElement.classList.toggle("ccl-ohne");
        localStorage.setItem("friday_cc_lage_leisten", ohne ? "aus" : "an");
        einpassen();
        break;
      }
      case "zu": zu(); break;
      case "kameras": window.FridayLiveCams?.an?.(); break;
      case "aufgaben": zu(); setTimeout(() => window.FridayCommand?.oeffne?.("aufgaben"), 120); break;
      case "lage": window.FridayGlobus?.welt?.(); break;
      case "ueberwachung": case "markt": case "werkstatt": case "einstellungen":
        zu();
        setTimeout(() => {
          if (a === "einstellungen") klick("settings-btn");
          else window.FridayCommand?.oeffne?.(a);
        }, 120);
        break;
      default: break;
    }
  }

  // ---------- Daten ----------
  async function news() {
    const d = await api("/api/lage").catch(() => null);
    const box = $("ccl-news-liste"), st = $("ccl-status");
    const laender = Array.isArray(d?.laender) ? d.laender.filter((c) => c.top) : [];
    const stand = Date.parse(d?.stand || "");
    if (st) {
      const geladen = Number(d?.geladen) || laender.length, gesamt = Number(d?.gesamt) || 197;
      st.innerHTML = d
        ? `<span class="ccl-pill"><i class="ccl-dot ok"></i>System online</span><span class="ccl-pill">${esc(geladen)}/${esc(gesamt)} Länder</span>${Number.isFinite(stand) ? `<span class="ccl-pill">Stand ${esc(vor(stand))}</span>` : ""}<span class="ccl-pill" id="ccl-beben-pill"></span>`
        : '<span class="ccl-pill"><i class="ccl-dot aus"></i>Weltlage nicht erreichbar</span>';
    }
    if (!box) return;
    if (!laender.length) { box.innerHTML = '<p class="ccl-leer">Schlagzeilen gerade nicht erreichbar</p>'; return; }
    const rang = { schlecht: 0, gemischt: 1, gut: 2 };
    const top = laender.slice().sort((a, b) => (rang[a.bewertung] ?? 1) - (rang[b.bewertung] ?? 1) || (b.meldungen || 0) - (a.meldungen || 0)).slice(0, 4);
    box.innerHTML = top.map((c) => `<button type="button" class="ccl-n" data-land="${esc(c.id)}">
      <span class="ccl-n-bild" data-bild="${esc(c.id)}">${svg(I.welt)}</span>
      <span class="ccl-n-txt"><b>${esc(c.top)}</b><small><i class="ccl-b" data-b="${esc(c.bewertung || "gemischt")}"></i>${esc(c.name)}${Number.isFinite(stand) ? ` · ${esc(vor(stand))}` : ""}</small></span></button>`).join("");
    for (const c of top) {
      const liste = await api(`/api/lage/${encodeURIComponent(c.id)}/nachrichten-bilder`).catch(() => null);
      const url = sauberUrl((Array.isArray(liste) ? liste : []).map((x) => x.bild).find((u) => sauberUrl(u)));
      const el = box.querySelector(`[data-bild="${CSS.escape(String(c.id))}"]`);
      if (el && url) { el.style.backgroundImage = `url('${url.replace(/'/g, "%27")}')`; el.innerHTML = ""; }
      if (!lageOffen()) break;
    }
  }

  async function echtzeit() {
    const [alarm, beben] = await Promise.all([api("/api/lage-alarm").catch(() => null), api("/api/lage-beben").catch(() => null)]);
    const ul = $("ccl-echt");
    if (!ul) return;
    const zeilen = [];
    for (const [nr, e] of (alarm?.ereignisse || []).slice(0, 3).entries()) {
      const stufe = String(e.stufe || "");
      zeilen.push(`<li data-ev="${nr}" tabindex="0" role="button"><i class="ccl-st" data-st="${esc(stufe.toLowerCase())}"></i><span><b>${esc(e.titel || e.name || TYP[e.typ] || "Ereignis")}</b><small>${esc(TYP[e.typ] || "Ereignis")} · Stufe ${esc(STUFE[stufe] || stufe || "?")}</small></span></li>`);
    }
    const q = Array.isArray(beben) ? beben[0] : null;
    if (q) zeilen.push(`<li data-ev="beben" tabindex="0" role="button"><i class="ccl-st" data-st="beben"></i><span><b>Erdbeben M ${esc(Number(q.staerke).toFixed(1))}</b><small>${esc(q.ort || "")}${q.zeit ? ` · ${esc(vor(Date.parse(q.zeit)))}` : ""}</small></span></li>`);
    const pill = $("ccl-beben-pill");
    if (pill) pill.textContent = Array.isArray(beben) ? `${beben.length} Erdbeben (24 Std.)` : "";
    ul.innerHTML = zeilen.length ? zeilen.join("") : '<li class="ccl-leer">Welt-Alarm und Erdbeben gerade nicht erreichbar</li>';
  }

  async function markt() {
    const t = $("ccl-markt");
    if (!t) return;
    const [ind, kry] = await Promise.all([api("/api/marktplus/uebersicht/indizes").catch(() => null), api("/api/marktplus/uebersicht/krypto").catch(() => null)]);
    const reihen = [...(ind?.maerkte || []).slice(0, 4), ...(kry?.maerkte || []).slice(0, 2)].filter((m) => m && m.jetzt != null);
    t.innerHTML = reihen.length
      ? reihen.map((m) => {
        const v = Number(m.veraenderung);
        const kl = !Number.isFinite(v) ? "" : v >= 0 ? "plus" : "minus";
        return `<tr data-kurs="${esc(m.symbol)}" tabindex="0" title="Verlauf und Infos zu ${esc(m.name)}"><td>${esc(m.name)}</td><td>${esc(zahl(m.jetzt))}</td><td class="${kl}">${Number.isFinite(v) ? `${v >= 0 ? "▲ +" : "▼ "}${esc(zahl(v))} %` : "–"}</td></tr>`;
      }).join("")
      : '<tr><td class="ccl-leer">Kurse gerade nicht erreichbar</td></tr>';
  }

  // Kamera-Kacheln mit Live-Vorschau (v7.9.0, wie im Vorlagebild Fotos statt Symbole): die ersten 3 Kameras laufen stumm
  // als kleines Video, nur wo der Browser HLS selbst kann (Safari auf Mac/iPhone) oder bei mp4. Sonst bleibt das Symbol.
  // Nur öffentliche Behörden-Verkehrskameras, nichts wird aufgenommen. Stoppt, sobald das Lagezentrum zu ist.
  let kamIds = "";
  const kannVideo = (k) => k.typ === "mp4" || Boolean(document.createElement("video").canPlayType("application/vnd.apple.mpegurl"));
  function kamVideosStopp() {
    document.querySelectorAll("#ccl-kams video").forEach((v) => { try { v.pause(); v.removeAttribute("src"); v.load(); } catch { /* egal */ } v.remove(); });
    document.querySelectorAll("#ccl-kams .ccl-kam-an").forEach((b) => b.classList.remove("ccl-kam-an"));
    kamIds = "";
  }
  function kamVideo(knopf, k) {
    if (!k.stream || !kannVideo(k) || !window.matchMedia("(min-width: 1100px)").matches) return;
    const v = document.createElement("video");
    v.muted = true; v.playsInline = true; v.autoplay = true; v.loop = true; v.preload = "auto";
    v.setAttribute("muted", ""); v.setAttribute("playsinline", ""); v.setAttribute("aria-hidden", "true");
    const weg = () => { v.remove(); knopf.classList.remove("ccl-kam-an"); };
    v.addEventListener("playing", () => knopf.classList.add("ccl-kam-an"), { once: true });
    v.addEventListener("error", weg, { once: true });
    setTimeout(() => { if (v.isConnected && v.readyState < 2) { try { v.removeAttribute("src"); v.load(); } catch { /* egal */ } weg(); } }, 15000);
    v.src = k.stream;
    knopf.querySelector(".ccl-kam-bild")?.append(v);
    v.play().catch(() => {});
  }
  async function kameras() {
    const box = $("ccl-kams");
    if (!box) return;
    const d = await api("/api/livecams/runde").catch(() => null);
    const liste = (d?.kameras || []).slice(0, 6);
    const ids = liste.map((k) => k.id).join(",");
    if (ids && ids === kamIds && box.querySelector(".ccl-kam")) return; // gleiche Kameras: Videos weiterlaufen lassen
    kamVideosStopp();
    box.innerHTML = liste.length
      ? liste.map((k) => `<button type="button" class="ccl-kam" data-kam="${esc(k.id)}" title="${esc(k.titel || k.name)}"><span class="ccl-kam-bild">${svg(I.kamera)}</span><b>${esc(k.ort || k.name || "Kamera")}</b><small>${esc(k.landName || k.land || "")}</small></button>`).join("")
      : '<p class="ccl-leer">Öffentliche Kameras gerade nicht erreichbar</p>';
    kamIds = ids;
    if (!lageOffen()) return;
    box.querySelectorAll(".ccl-kam").forEach((knopf, i) => { if (i < 3) kamVideo(knopf, liste[i]); });
  }

  async function system() {
    const box = $("ccl-sys");
    if (!box) return;
    const s = await api("/api/system/live").catch(() => null);
    const zeile = (n, v) => {
      const p = Number(v);
      if (!Number.isFinite(p)) return `<div class="ccl-bal"><span>${n}</span><i><i style="width:0"></i></i><b>–</b></div>`;
      const st = p >= 70 ? "rot" : p >= 30 ? "orange" : "gruen";
      return `<div class="ccl-bal" data-st="${st}"><span>${n}</span><i><i style="width:${Math.max(2, Math.min(100, Math.round(p)))}%"></i></i><b>${Math.round(p)} %</b></div>`;
    };
    box.innerHTML = s
      ? `<div class="ccl-ok">${s.cpu?.prozent != null ? "✓ Mac verbunden" : "Mac-Werte fehlen"}</div>${zeile("CPU", s.cpu?.prozent)}${zeile("RAM", s.ram?.prozent)}${zeile("Speicher", s.platte?.prozent)}`
      : '<p class="ccl-leer">Systemwerte gerade nicht erreichbar</p>';
  }

  async function aufgaben() {
    const ul = $("ccl-auf");
    if (!ul) return;
    const t = await api("/api/tasks").catch(() => null);
    const liste = Array.isArray(t) ? t : [];
    const offen = liste.filter((x) => !x.done).slice(0, 4);
    const fertig = liste.filter((x) => x.done).slice(-Math.max(0, 5 - offen.length));
    const alle = [...fertig.map((x) => [x, true]), ...offen.map((x) => [x, false])].slice(0, 5);
    ul.innerHTML = alle.length
      ? alle.map(([x, ok]) => `<li class="${ok ? "ok" : ""}"><i></i>${esc(x.text)}</li>`).join("")
      : `<li class="ccl-leer">${t ? "Keine Aufgaben. Sag z. B. „Friday, neue Aufgabe …“" : "Aufgaben gerade nicht erreichbar"}</li>`;
  }

  function wetter() {
    // Die Wetter-Karte der Startseite hat die Daten schon – hier nur gespiegelt (kein zweiter Abruf).
    const box = $("ccl-wetter");
    if (!box) return;
    const w = $("weather");
    const temp = (w?.querySelector(".weather-now")?.textContent || "").trim();
    const [ort = "", beschr = ""] = (w?.querySelector(".weather-place")?.textContent || "").split("·").map((x) => x.trim());
    const tage = w?.querySelector(".weather-days")?.innerHTML || "";
    box.innerHTML = temp
      ? `<div class="ccl-w"><b>${esc(temp)}</b><span>${esc(ort)}${ort && beschr ? " · " : ""}${esc(beschr)}</span></div>${tage ? `<div class="ccl-w-tage weather-days">${tage}</div>` : ""}`
      : '<p class="ccl-leer">Wetter gerade nicht erreichbar</p>';
  }

  function uhr() {
    const d = new Date();
    if ($("ccl-uhr")) $("ccl-uhr").textContent = d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    if ($("ccl-datum")) $("ccl-datum").textContent = d.toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric" });
  }

  let timer = null, uhrTimer = null;
  function laden() {
    clearTimeout(timer);
    if (!aktiv() || !lageOffen()) return;
    Promise.allSettled([news(), echtzeit(), markt(), kameras(), system(), aufgaben()]);
    wetter();
    timer = setTimeout(laden, 180000);
  }
  // Erde einpassen (nicht bildfüllend), solange die Leisten da sind; lage-immersiv setzt sonst „füllen“.
  function einpassen() {
    if (!aktiv() || !lageOffen() || !window.matchMedia("(min-width: 1100px)").matches) return;
    const voll = document.documentElement.classList.contains("li-runde") || $("lage")?.querySelector(".lage-body.open"); // „groß“ (ccl-ohne): ganze Erde zeigen, nicht abschneiden
    setTimeout(() => window.FridayGlobus?.fuellen?.(Boolean(voll)), 0);
  }
  function zustand() {
    einpassen();
    const an = aktiv() && lageOffen();
    if (an) {
      bauen();
      uhr();
      clearInterval(uhrTimer);
      uhrTimer = setInterval(uhr, 1000);
      laden();
    } else {
      clearInterval(uhrTimer);
      clearTimeout(timer);
      kamVideosStopp();
    }
  }

  document.addEventListener("visibilitychange", () => { if (document.hidden) kamVideosStopp(); else if (aktiv() && lageOffen()) kameras(); });

  function start() {
    const lage = $("lage");
    if (!lage) return;
    if (aktiv()) bauen();
    new MutationObserver(zustand).observe(lage, { attributes: true, attributeFilter: ["class"] });
    const buehne = lage.querySelector(".lage-body");
    if (buehne) new MutationObserver(einpassen).observe(buehne, { attributes: true, attributeFilter: ["class"] });
    let warRunde = false;
    new MutationObserver(() => { const r = document.documentElement.classList.contains("li-runde"); if (r !== warRunde) { warRunde = r; einpassen(); } }).observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    new MutationObserver(() => { if (aktiv()) bauen(); zustand(); }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-design"] });
    zustand();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
  else start();
})();
