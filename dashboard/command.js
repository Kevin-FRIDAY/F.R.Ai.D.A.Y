// Design „Command Center“ (v7.9.0) nach Kevins sechs Vorlagebildern (Dashboard, Markt & Trading,
// Einstellungen, Lagezentrum, Werkstatt): Schwarz + Neon-Orange-Glas, feine Kanten mit Glow, klare Schrift.
//
// Aufbau der Startseite (nur bei html[data-design="command"]):
//   • Kopfleiste oben: Logo „Friday · AI Command Center“, Datum + Uhrzeit, Wetter, System online,
//     CPU / RAM / Speicher (echte Werte vom Mac), die bisherigen Knöpfe (Modus, Energie, Vollbild, Glocke) und Profil.
//   • Seitenleiste wie im Bild: Dashboard, Lagezentrum, Überwachung, Markt, Werkstatt, Daten, Modi, System, Einstellungen.
//   • Mitte: „Guten Tag!“-Kopf, Fridays Kopf (kein Globus – Kevins Wunsch vom 09.12.) mit echten Schlagzeilen drumherum.
//   • Rechts: Friday-Assistent mit Schnellknöpfen und Eingabe. Antworten liest Friday vor (kein Antworttext).
//   • Unten: Wetter, Aufgaben, Module (echter Zustand), Systemaktivität (CPU/RAM/SSD), Markt.
// Es werden nur echte Daten gezeigt. Fehlt etwas, steht dort „nicht erreichbar“ statt erfundener Zahlen.
// Alles wird nur umgehängt, nichts gelöscht: Beim Wechsel auf ein anderes Design kommt alles an seinen alten Platz.
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const aktiv = () => document.documentElement.dataset.design === "command";
  const breit = () => window.matchMedia("(min-width: 901px)").matches;
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const api = async (p) => { const f = window.Friday?.api; if (!f) throw new Error("noch nicht angemeldet"); const r = await f(p); return r.json(); };
  const svg = (inner, cls = "cc-i") => `<svg viewBox="0 0 24 24" class="${cls}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;

  const I = {
    logo: '<svg viewBox="0 0 48 32" class="cc-logo-ic" aria-hidden="true"><defs><linearGradient id="ccLg" x1="0" x2="1"><stop offset="0" stop-color="#ffb347"/><stop offset="1" stop-color="#ff6a00"/></linearGradient></defs><path d="M2 26 L14 12 L22 20 L34 6 L46 4" fill="none" stroke="url(#ccLg)" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M2 30 L14 18 L22 26 L34 12" fill="none" stroke="#ff8a1e" stroke-opacity=".45" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    cpu: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3"/>',
    ram: '<rect x="3" y="7" width="18" height="10" rx="1.6"/><path d="M7 11v2M11 11v2M15 11v2M7 17v2M17 17v2"/>',
    platte: '<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6"/><path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
    profil: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7"/>',
    stern: '<path d="M12 2l2.2 6.6L21 11l-6.8 2.4L12 20l-2.2-6.6L3 11l6.8-2.4z" fill="currentColor" stroke="none"/>',
    welt: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/>',
    kamera: '<rect x="2" y="7" width="15" height="11" rx="2"/><path d="M17 11l5-3v9l-5-3"/>',
    markt: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    werkstatt: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.4 2.4-2.6-.4-.4-2.6z"/>',
    daten: '<ellipse cx="12" cy="5.5" rx="8" ry="3"/><path d="M4 5.5v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/><path d="M4 11.5v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/>',
    aufgaben: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/>',
    module: '<path d="M12 2l9 5-9 5-9-5z"/><path d="M3 12l9 5 9-5"/><path d="M3 17l9 5 9-5"/>',
    puls: '<path d="M2 12h4l3-8 4 16 3-8h6"/>',
    check: '<circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/>',
    briefing: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
    datei: '<path d="M3 7a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    wetter: '<path d="M8.5 6.5a3.5 3.5 0 0 1 6.4 1"/><path d="M7 19h10a4 4 0 0 0 .6-7.95A5.5 5.5 0 0 0 7.1 10.2 4.4 4.4 0 0 0 7 19z"/>',
  };

  // ---------- Merker, damit alles an seinen alten Platz zurück kann ----------
  const zurueck = new Map(); // Element -> { parent, next }
  function umhaengen(el, ziel, vor = null) {
    if (!el || !ziel) return;
    if (!zurueck.has(el)) zurueck.set(el, { parent: el.parentNode, next: el.nextSibling });
    if (el.parentNode !== ziel || (vor && el.nextSibling !== vor)) ziel.insertBefore(el, vor);
  }
  function heimbringen(el) {
    const z = zurueck.get(el);
    if (!z || !z.parent) return;
    const vor = z.next && z.next.parentNode === z.parent ? z.next : null;
    z.parent.insertBefore(el, vor);
    zurueck.delete(el);
  }

  // ---------- Bauen (einmal; sichtbar nur in diesem Design, per CSS) ----------
  let gebaut = false;
  function bauen() {
    if (gebaut) return;
    const app = $("app");
    const center = app?.querySelector(".center");
    if (!app || !center) return;
    gebaut = true;

    // Kopfleiste
    const kopf = document.createElement("header");
    kopf.id = "cc-kopf"; kopf.className = "cc-nur";
    kopf.innerHTML = `
      <div class="cc-marke"><img src="/icon.svg" class="cc-logo-orig" alt="" aria-hidden="true"><div><b>F.R.Ai.D.A.Y</b></div></div>
      <div class="cc-trenn"></div>
      <div class="cc-zeit"><span id="cc-datum">–</span><b id="cc-uhr">--:--</b></div>
      <div class="cc-trenn cc-weg-klein"></div>
      <button type="button" class="cc-wetter cc-weg-klein" id="cc-wetter" title="Wetter">${svg(I.wetter)}<span id="cc-wetter-txt">–</span></button>
      <div class="cc-luecke"></div>
      <span class="cc-status" id="cc-status"><i></i><span>Verbinde …</span></span>
      <span class="cc-wert cc-weg-klein" title="Prozessor des Mac">${svg(I.cpu)}CPU <b id="cc-cpu">–</b></span>
      <span class="cc-wert cc-weg-klein" title="Arbeitsspeicher des Mac">${svg(I.ram)}RAM <b id="cc-ram">–</b></span>
      <span class="cc-wert cc-weg-klein" title="Festplatte des Mac">${svg(I.platte)}Speicher <b id="cc-ssd">–</b></span>
      <div class="cc-knoepfe" id="cc-knoepfe"></div>
      <button type="button" class="cc-profil" id="cc-profil" title="Mein Profil">${svg(I.profil)}</button>`;
    app.insertBefore(kopf, app.firstChild);
    // v9.5.0 (Kevin): oben rechts wieder das eigene Profilbild; antippen öffnet „Mein Profil“.
    $("cc-profil").addEventListener("click", () => {
      if (window.FridayProfil?.open) { window.FridayProfil.open(); return; }
      $("settings-btn")?.click(); setTimeout(() => document.querySelector('.set-tab[data-set-tab="profil"]')?.click(), 150);
    });
    const profilBild = (d) => {
      const k = $("cc-profil");
      if (!k) return;
      const foto = /^(data:image\/|https:\/\/|\/)/.test(d?.foto || "") ? d.foto : "";
      k.classList.toggle("cc-profil-foto", Boolean(foto));
      k.title = d?.name ? `Mein Profil – ${d.name}` : "Mein Profil";
      if (foto) { const img = document.createElement("img"); img.src = foto; img.alt = ""; k.replaceChildren(img); }
      else k.innerHTML = svg(I.profil);
    };
    window.addEventListener("friday-profil", (e) => profilBild(e.detail));
    if (window.FridayProfil?.stand) profilBild(window.FridayProfil.stand());
    $("cc-wetter").addEventListener("click", () => (window.FridayCCInfo ? window.FridayCCInfo.wetter() : window.Friday?.send?.("Wie wird das Wetter?")));

    // Seitenleiste: fehlende Bereiche aus dem Vorlagebild ergänzen (öffnen die echten Fenster)
    const nav = app.querySelector(".side-nav .side-panel");
    if (nav) {
      const eintrag = (id, ico, text, vor) => {
        const b = document.createElement("button");
        b.type = "button"; b.className = "nav-item cc-nur cc-nav"; b.dataset.cc = id;
        b.innerHTML = `${svg(I[ico], "ni")}<span>${text}</span>`;
        nav.insertBefore(b, vor || null);
        return b;
      };
      const modi = nav.querySelector('[data-nav="system"]'); // v9.7.0: „Modi“ gibt es nicht mehr → vor „System“ einfügen
      eintrag("lage", "welt", "Lagezentrum", modi);
      eintrag("ueberwachung", "kamera", "Überwachung", modi);
      eintrag("markt", "markt", "Markt", modi);
      eintrag("werkstatt", "werkstatt", "Werkstatt", modi);
      nav.addEventListener("click", (e) => {
        const b = e.target.closest(".cc-nav");
        if (!b) return;
        oeffne(b.dataset.cc);
      });
    }

    // Seitenkopf „Guten Tag!“ (das echte #greeting wird hierher gehängt)
    const sk = document.createElement("div");
    sk.id = "cc-seitenkopf"; sk.className = "cc-nur";
    sk.innerHTML = `<div class="cc-sk-txt"><span id="cc-gruss-platz"></span></div>`;
    center.insertBefore(sk, center.firstChild);

    // Schlagzeilen rund um den Kopf
    const hero = center.querySelector(".hero");
    const news = document.createElement("div");
    news.id = "cc-news"; news.className = "cc-nur";
    news.innerHTML = '<span class="cc-news-leer">Lade Schlagzeilen …</span>';
    hero?.appendChild(news);
    news.addEventListener("click", (e) => {
      const k = e.target.closest("[data-land]");
      if (k) window.FridayLage?.showCountry(k.dataset.land);
    });

    // Friday-Assistent rechts
    const as = document.createElement("section");
    as.id = "cc-assist"; as.className = "panel cc-nur";
    as.innerHTML = `
      <div class="cc-as-kopf"><span class="cc-as-stern">${svg(I.stern)}</span><div><b>Friday</b><small>Dein KI-Assistent für Analyse, Planung und Automation.</small></div></div>
      <div class="cc-as-zustand"><i id="cc-as-punkt"></i><span id="cc-as-state">Bereit</span></div>
      <p class="cc-as-hinweis">Sag einfach „Friday …“ oder tippe unten. Antworten liest Friday dir vor.</p>
      <div class="cc-as-knoepfe">
        <button type="button" data-cc="briefing">${svg(I.briefing)}<span>Was gibt es heute?</span></button>
        <button type="button" data-cc="markt">${svg(I.markt)}<span>Marktlage ansehen</span></button>
        <button type="button" data-cc="aufgaben">${svg(I.aufgaben)}<span>Termine &amp; Aufgaben</span></button>
        <button type="button" data-cc="check">${svg(I.check)}<span>System-Check</span></button>
        <button type="button" data-cc="lage">${svg(I.welt)}<span>Weltlage</span></button>
        <button type="button" data-cc="dateien">${svg(I.datei)}<span>Dateien suchen</span></button>
      </div>
      <div class="cc-as-eingabe" id="cc-as-eingabe"></div>`;
    center.appendChild(as);
    as.addEventListener("click", (e) => { const b = e.target.closest(".cc-as-knoepfe [data-cc]"); if (b) oeffne(b.dataset.cc); });

    // Module (echter Zustand)
    const mod = document.createElement("div");
    mod.id = "cc-module"; mod.className = "panel ka-karte cc-nur";
    mod.innerHTML = `<div class="ka-kopf"><span class="ka-ico">${svg(I.module, "")}</span><b>Module</b><button type="button" class="ka-link" data-cc="check">Prüfen →</button></div><ul class="cc-mod-liste" id="cc-mod-liste"><li class="muted">Lade …</li></ul>`;
    center.appendChild(mod);
    mod.addEventListener("click", (e) => { if (e.target.closest(".ka-link[data-cc]")) oeffne("check"); });

    // Zustand (#state) in den Assistenten spiegeln
    const st = $("state");
    if (st) new MutationObserver(stateSpiegeln).observe(st, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ["class"] });
    stateSpiegeln();

    setInterval(uhr, 1000); uhr();
  }

  // Ziele: öffnen immer die echten Fenster
  function oeffne(ziel) {
    const klick = (id) => $(id)?.click();
    switch (ziel) {
      case "lage": klick("lage-btn"); break;
      case "ueberwachung": if (window.FridayKamera?.zeige) window.FridayKamera.zeige("kamera"); else klick("camera-live-btn"); break;
      case "markt": klick("markt-open"); break;
      case "werkstatt": if (window.FridayWerkstattZentrale?.zeige) window.FridayWerkstattZentrale.zeige("bau3d"); else klick("werkstatt-open"); break;
      case "briefing": klick("briefing-btn"); break;
      case "aufgaben": document.querySelector('.quick-card[data-nav="aufgaben"]')?.click(); break;
      case "dateien": document.querySelector('.quick-card[data-nav="dateien"]')?.click(); break;
      case "check": klick("syscheck-btn"); break;
    }
  }

  function stateSpiegeln() {
    const st = $("state"), ziel = $("cc-as-state"), p = $("cc-as-punkt");
    if (!st || !ziel) return;
    const t = (st.textContent || "").trim();
    const ruhe = st.classList.contains("ruhe") || !t || /^bereit/i.test(t);
    ziel.textContent = ruhe ? "Bereit – ich höre auf „Friday“" : t;
    if (p) p.dataset.an = ruhe ? "" : "1";
  }

  // ---------- Kopfleiste: Uhr, Wetter, Status, Systemwerte ----------
  function uhr() {
    if (!aktiv()) return;
    const n = new Date();
    const d = $("cc-datum"), u = $("cc-uhr");
    if (d) d.textContent = n.toLocaleDateString("de-DE", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
    if (u) u.textContent = n.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
    const w = $("weather"), wt = $("cc-wetter-txt");
    if (w && wt) {
      const temp = w.querySelector(".weather-now")?.textContent?.trim();
      const ort = (w.querySelector(".weather-place")?.textContent || "").split("·")[0].trim();
      const txt = temp ? `${temp.replace("°", " °C")}  ${ort}` : "Wetter offline";
      if (wt.textContent !== txt) wt.textContent = txt;
      const ic = w.querySelector(".weather-top svg");
      const knopf = $("cc-wetter");
      if (ic && knopf && knopf.dataset.ic !== ic.outerHTML) { knopf.querySelector("svg")?.replaceWith(ic.cloneNode(true)); knopf.dataset.ic = ic.outerHTML; }
    }
  }
  let letzterStatus = 0;
  window.addEventListener("friday-status", (e) => {
    letzterStatus = Date.now();
    const s = e.detail || {};
    const el = $("cc-status");
    if (el) {
      const mac = Boolean(s.agent?.online);
      el.dataset.stufe = mac ? "gut" : "halb";
      el.querySelector("span").textContent = mac ? "System online" : "Mac getrennt";
      el.title = `Friday läuft seit ${Math.round((s.uptime || 0) / 60)} Min. · Version ${s.version || "–"}`;
    }
    moduleMalen(s);
  });
  window.addEventListener("friday-system-live", (e) => {
    const s = e.detail || {};
    const p = (x) => Number.isFinite(x) ? `${Math.round(x)} %` : "–";
    const set = (id, v) => { const el = $(id); if (el) el.textContent = v; };
    set("cc-cpu", p(s.cpu?.prozent)); set("cc-ram", p(s.ram?.prozent)); set("cc-ssd", p(s.platte?.prozent));
    const amp = window.FridayKommando?.ampel;
    if (amp) for (const [id, v] of [["cc-cpu", s.cpu?.prozent], ["cc-ram", s.ram?.prozent], ["cc-ssd", s.platte?.prozent]]) { const el = $(id); if (el) el.dataset.ampel = amp(v); }
  });
  // Verbindung verloren? Nach 70 s ohne Status rot.
  setInterval(() => {
    const el = $("cc-status");
    if (!el || !aktiv() || !letzterStatus) return;
    if (Date.now() - letzterStatus > 70000) { el.dataset.stufe = "aus"; el.querySelector("span").textContent = "Keine Verbindung"; }
  }, 10000);

  // ---------- Module: was gerade wirklich läuft ----------
  let weltStand = null; // { geladen, gesamt }
  let marktOk = null;
  function moduleMalen(s) {
    const ul = $("cc-mod-liste");
    if (!ul) return;
    const z = (name, an, txt) => `<li data-modul="${esc(name)}" tabindex="0" role="button" title="Infos zu ${esc(name)}"><i data-an="${an}"></i><span>${esc(name)}</span><b data-an="${an}">${esc(txt)}</b></li>`;
    const welt = weltStand ? (weltStand.geladen > 0 ? ["1", `${weltStand.geladen}/${weltStand.gesamt} Länder`] : ["0", "lädt"]) : ["", "–"];
    ul.innerHTML = [
      z("Friday-Kern", "1", "Aktiv"),
      z("Mac-Agent", s.agent?.online ? "1" : "0", s.agent?.online ? "Verbunden" : "Getrennt"),
      z("Lagezentrum", welt[0], welt[1]),
      z("Markt-Daten", marktOk === null ? "" : marktOk ? "1" : "0", marktOk === null ? "–" : marktOk ? "Live" : "Nicht erreichbar"),
      z("Telegram", s.telegram ? "1" : "0", s.telegram ? "Aktiv" : "Aus"),
      z("Sicherung", s.sicherung?.anzahl ? "1" : "0", s.sicherung?.anzahl ? `${s.sicherung.anzahl} gesichert` : "Noch keine"),
    ].join("");
  }

  // ---------- Schlagzeilen rund um den Kopf (echte Daten aus dem Lagezentrum) ----------
  const vor = (ms) => { if (!Number.isFinite(ms)) return ""; const m = Math.round((Date.now() - ms) / 60000); return m < 60 ? `vor ${Math.max(1, m)} Min.` : m < 1440 ? `vor ${Math.round(m / 60)} Std.` : `vor ${Math.round(m / 1440)} Tg.`; };
  const bildCache = new Map(); // Land -> Bild-URL ("" = keins)
  async function news() {
    const box = $("cc-news");
    if (!box || !aktiv()) return;
    const lage = await api("/api/lage").catch(() => null);
    weltStand = lage ? { geladen: lage.geladen || 0, gesamt: lage.gesamt || 0 } : null;
    // Kevin (19.12. abends): „nimm die Nachrichten vom Dashboard weg“ → keine Schlagzeilen-Karten mehr um die Mitte.
    // /api/lage wird weiter geholt, weil die Modul-Kachel „197/197 Länder“ daraus zählt.
    box.innerHTML = ""; return;
    const rang = { schlecht: 0, gemischt: 1, gut: 2 };
    const top = (lage?.laender || []).filter((c) => c.top)
      .sort((a, b) => (rang[a.bewertung] ?? 1) - (rang[b.bewertung] ?? 1) || (b.meldungen || 0) - (a.meldungen || 0))
      .slice(0, 6);
    if (!top.length) {
      box.innerHTML = `<span class="cc-news-leer">${lage?.scannt ? "Friday sammelt gerade die Schlagzeilen …" : "Schlagzeilen gerade nicht erreichbar"}</span>`;
      return;
    }
    const stand = Date.parse(lage.stand || "");
    box.innerHTML = top.map((c, i) => {
      const b = bildCache.get(c.id);
      return `<button type="button" class="cc-nk cc-nk-${i}" data-land="${esc(c.id)}" title="${esc(c.top)}">
        <span class="cc-nk-bild"${b ? ` style="background-image:url('${esc(b.replace(/'/g, "%27"))}')"` : ""}>${b ? "" : svg(I.welt)}</span>
        <span class="cc-nk-txt"><small><i class="cc-nk-p" data-b="${esc(c.bewertung || "gemischt")}"></i>${esc(c.name)}</small><b>${esc(c.top)}</b><em>${esc(vor(stand))}</em></span></button>`;
    }).join("");
    // Bilder nachladen (öffentliche Nachrichtenbilder; der Server hält sie 30 Min. vor). Nur die ersten 4, nacheinander.
    for (const c of top.slice(0, 4)) {
      if (bildCache.has(c.id)) continue;
      const liste = await api(`/api/lage/${encodeURIComponent(c.id)}/nachrichten-bilder`).catch(() => []);
      const url = (Array.isArray(liste) ? liste : []).map((x) => x.bild).find((u) => /^https:\/\/[^\s'"\\()<>]+$/.test(u || "")) || "";
      bildCache.set(c.id, url);
      const k = box.querySelector(`[data-land="${CSS.escape(c.id)}"] .cc-nk-bild`);
      if (k && url) { k.style.backgroundImage = `url('${url.replace(/'/g, "%27")}')`; k.innerHTML = ""; }
      if (!aktiv()) break;
    }
  }
  async function marktPruefen() {
    const d = await api("/api/marktplus/uebersicht/indizes").catch(() => null);
    marktOk = Boolean(d?.maerkte?.some((m) => m.jetzt != null));
  }

  // ---------- Anordnen je nach Design und Bildschirm ----------
  function anordnen() {
    if (!gebaut) return;
    const an = aktiv();
    const gross = breit();
    const gr = $("greeting"), platz = $("cc-gruss-platz");
    const bar = document.querySelector(".hud-bar"), knoepfe = $("cc-knoepfe");
    const form = $("chat-form"), eing = $("cc-as-eingabe");
    if (an) {
      umhaengen(gr, platz?.parentNode, platz);
      if (gross) { umhaengen(bar, knoepfe); umhaengen(form, eing); }
      else { heimbringen(bar); heimbringen(form); }
    } else {
      heimbringen(gr); heimbringen(bar); heimbringen(form);
    }
  }

  let ladeTimer = null;
  async function laden() {
    clearTimeout(ladeTimer);
    if (aktiv() && !document.hidden && window.Friday?.api) {
      await Promise.allSettled([news(), marktPruefen()]);
      const s = window.__ccLetzterStatus;
      if (s) moduleMalen(s);
    }
    ladeTimer = setTimeout(laden, 180000);
  }
  window.addEventListener("friday-status", (e) => { window.__ccLetzterStatus = e.detail; });

  function start() {
    bauen();
    anordnen();
    if (aktiv()) setTimeout(laden, 1200);
    let war = aktiv();
    const neu = () => { anordnen(); const jetzt = aktiv(); if (jetzt && !war) laden(); war = jetzt; };
    window.addEventListener("friday-settings", neu);
    window.addEventListener("storage", (e) => { if (e.key === "friday_design") setTimeout(neu, 50); });
    new MutationObserver(neu).observe(document.documentElement, { attributes: true, attributeFilter: ["data-design"] });
    window.matchMedia("(min-width: 901px)").addEventListener("change", anordnen);
    document.addEventListener("visibilitychange", () => { if (!document.hidden && aktiv()) laden(); });
  }
  // Fenster im Rahmen (v7.9.0): Wer in der Seitenleiste etwas anderes wählt, schließt zuerst das offene Vollfenster.
  document.addEventListener("click", (e) => {
    if (!aktiv() || !window.matchMedia("(min-width: 1100px)").matches) return;
    if (!e.target.closest(".sidebar .nav-item, .sidebar .cc-nav")) return;
    for (const n of ["markt", "werkstatt", "vision", "schnitt", "webseiten"]) {
      const fenster = $(n);
      if (fenster && !fenster.classList.contains("hidden")) $(`${n}-x`)?.click();
    }
  }, true);
  // Wetter-Kachel wie im Vorlagebild: Luftfeuchte, Wind, Regen-Chance (echte Werte aus /api/weather, Server-Cache).
  async function wetterExtra() {
    if (!aktiv() || document.hidden || !window.Friday?.api) return;
    const karte = $("ka-wetter");
    if (!karte) return;
    const w = await api("/api/weather").catch(() => null);
    let box = $("cc-w-extra");
    if (!box) { box = document.createElement("ul"); box.id = "cc-w-extra"; box.className = "cc-nur"; karte.append(box); }
    const j = w?.jetzt;
    if (!j) { box.innerHTML = ""; return; }
    const regen = w.tage?.[0]?.regen_prozent;
    const z = (ic, wert, titel) => (wert == null ? "" : `<li title="${esc(titel)}">${svg(ic)}<b>${esc(wert)}</b></li>`);
    box.innerHTML = z('<path d="M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z"/>', j.luftfeuchte != null ? `${Math.round(j.luftfeuchte)} %` : null, "Luftfeuchte")
      + z('<path d="M3 8h11a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h8"/>', j.wind_kmh != null ? `${Math.round(j.wind_kmh)} km/h` : null, "Wind")
      + z('<path d="M4 14a8 8 0 0 1 16 0z"/><path d="M12 14v5a2 2 0 0 0 4 0"/>', regen != null ? `${Math.round(regen)} %` : null, "Regen-Chance heute")
      + z('<path d="M14 14.76V4a2 2 0 0 0-4 0v10.76a4 4 0 1 0 4 0z"/>', j.gefuehlt != null ? `gefühlt ${Math.round(j.gefuehlt)}°` : null, "Gefühlte Temperatur");
  }
  setTimeout(wetterExtra, 3000);
  setInterval(wetterExtra, 10 * 60 * 1000);
  new MutationObserver(() => { if (aktiv()) wetterExtra(); }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-design"] });

  // Kräftige Farben (v7.9.0, Kevins Wunsch): Beim Standard-Orange nutzt dieses Design ein satteres Neon-Orange.
  // Andere Akzentfarben bleiben unangetastet; beim Wechsel in ein anderes Design stellt FridayTheme die alte Farbe zurück.
  const CC_ORANGE = [255, 106, 0];
  let ccFarbeAn = false;
  function farbeKraeftig() {
    const thema = localStorage.getItem("friday_theme") || "orange";
    const root = document.documentElement.style;
    if (aktiv() && thema === "orange") {
      const [r, g, b] = CC_ORANGE;
      const hex = "#" + CC_ORANGE.map((n) => n.toString(16).padStart(2, "0")).join("");
      if (root.getPropertyValue("--akzent-rgb").trim() === `${r}, ${g}, ${b}`) return;
      root.setProperty("--cyan", hex); root.setProperty("--gold", hex);
      root.setProperty("--akzent-rgb", `${r}, ${g}, ${b}`);
      root.setProperty("--cyan-soft", `rgba(${r},${g},${b},0.14)`);
      root.setProperty("--line", `rgba(${r},${g},${b},0.32)`);
      ccFarbeAn = true;
    } else if (ccFarbeAn && !aktiv()) {
      ccFarbeAn = false;
      window.FridayTheme?.(thema);
    }
  }
  farbeKraeftig();
  window.addEventListener("friday-theme", () => setTimeout(farbeKraeftig, 0));
  new MutationObserver(farbeKraeftig).observe(document.documentElement, { attributes: true, attributeFilter: ["data-design"] });

  window.FridayCommand = { oeffne, aktiv };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
