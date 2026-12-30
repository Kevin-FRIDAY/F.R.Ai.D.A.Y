// 08 Hologramm (v17.8.0): Kevins neues Dashboard – nur Schwarz und eine blaue Hologramm-Figur in der Mitte
// (nach Kevins Vorlagebild vom 29.12.2026: „Das ist das Dashboard, das wird nur weiter ausgebaut“).
// Zu sehen: Figur auf einem Sockel mit Ringen, Lichtkegel, aufsteigende Lichtpunkte, oben Logo + Uhr + Datum,
// unten der Zustand (Bereit / Ich höre / Denkt nach / Spricht). Alles andere der Startseite ist ausgeblendet
// (hologramm.css). Skelett im Bild: Arm/Unterarm/Hand und Kopf bewegen sich (Gitter mit Gewichten, siehe SKIN).
// Antippen der Figur = wie der Reaktor-Knopf (Sprechen). Menü-Knopf bleibt für Fenster/Einstellungen.
// Zeichnet mit three.js (vendor/three.min.js) + Nachleuchten aus vendor/three-extras.js. Pausiert, wenn ein Fenster
// offen ist, die Seite verdeckt ist oder ein anderes Design gewählt wird. Im Flüssig-Modus ohne Nachleuchten.
(() => {
  "use strict";
  const html = document.documentElement;
  const $ = (id) => document.getElementById(id);
  const istAn = () => html.dataset.design === "hologramm";
  const BILD = "designs/hologramm-figur.jpg"; // 620×1740, Füße 25 px über der Unterkante
  const BILD_B = 620, BILD_H = 1740;
  const HAND_HALTEN = 1.5; // v17.9.1: Sekunden, die die Hand mit dem Globus länger offen bleibt (Lagezentrum lädt fertig)

  let kopfUi = null, lungeUi = null, herzUi = null;
  const ringZustand = { zustand: "", text: "" };
  let buehne = null, gl = null, laeuft = false, gebaut = false, ladeFehler = false;

  function ladeSkript(src) {
    return new Promise((ok, nein) => {
      if (document.querySelector(`script[data-hg="${src}"]`)) return ok();
      const s = document.createElement("script");
      s.src = src; s.dataset.hg = src; s.onload = () => ok(); s.onerror = nein;
      document.head.appendChild(s);
    });
  }

  // ---------- Lunge (v18.0.0): jeder Einstellungs-Bereich ist ein Punkt auf der Lunge, Design zeigt alle Designs ----------
  function lungeBauen() {
    const ld = document.createElement("div");
    ld.id = "hg-lunge"; ld.hidden = true;
    ld.innerHTML = `
      <div class="hl-titel"><b>FRIDAYS LUNGE</b><span id="hl-unter">Einstellungen · tippe auf einen Punkt</span></div>
      <div id="hl-punkte"></div>
      <div id="hl-karte" hidden><button type="button" class="hl-zu" aria-label="Schließen">✕</button><img alt=""><small></small><b></b><p></p><button type="button" class="hl-nehmen">Design übernehmen</button></div>
      <div class="hk-knoepfe"><button type="button" id="hl-zurueck" hidden>‹ Alle Bereiche</button><button type="button" id="hl-alle">Alle Einstellungen</button><button type="button" id="hl-raus">✕ Zurück</button></div>`;
    document.body.appendChild(ld);
    const box = () => $("settings");
    let modus = "bereiche", punkte = [], gewaehlt = null;
    // Anker auf den Lungenflügeln (Lunge-Koordinaten): abwechselnd links/rechts, von oben nach unten
    const anker = (i, n) => { const seite = i % 2 ? 1 : -1, reihe = Math.floor(i / 2), reihen = Math.ceil(n / 2);
      const abst = reihen > 1 ? 0.124 / (reihen - 1) : 0.06;
      const y = 0.068 - reihe * abst - (seite > 0 ? abst / 2 : 0);   // rechts versetzt, damit sich Schilder nie überlappen
      const breit = 1 - Math.pow(Math.abs(y) / 0.09, 2) * 0.6;
      return new THREE.Vector3(seite * (0.05 + 0.02 * breit), y, 0.03); };
    function malen() {
      const ziel = $("hl-punkte");
      let liste;
      if (modus === "design") liste = (window.FridayDesign?.liste || []).map((d) => ({ art: "design", id: d.id, ico: d.nr, name: d.name, sub: d.info, d,
        an: window.FridayDesign?.aktuell?.() === d.id }));
      else liste = [...(box()?.querySelectorAll(".set-tab") || [])].filter((t) => t.dataset.setTab !== "schnell").map((t) => ({ art: "bereich", id: t.dataset.setTab,
        ico: t.querySelector(".set-tab-ico")?.textContent || "•", name: t.querySelector(".set-tab-txt b")?.childNodes[0]?.textContent.trim() || "", sub: t.querySelector(".set-tab-txt small")?.textContent || "" }));
      punkte = liste.map((p, i) => ({ ...p, v: anker(i, liste.length), seite: i % 2 ? 1 : -1 }));
      ziel.innerHTML = "";
      for (const p of punkte) {
        const b = document.createElement("button");
        // Handy: Schilder nach innen (zwischen die Lungenflügel), sonst ragen sie aus dem Bild
        const rechts = innerWidth < 600 ? p.seite < 0 : p.seite > 0;
        b.type = "button"; b.className = `hl-punkt ${rechts ? "hl-r" : "hl-l"}${p.an ? " hl-an" : ""}`;
        b.innerHTML = `<i></i><span><em></em><b></b><small></small></span>`;
        b.querySelector("em").textContent = p.ico; b.querySelector("b").textContent = p.name; b.querySelector("small").textContent = p.sub;
        b.addEventListener("click", () => tippen(p));
        p.el = b; ziel.appendChild(b);
      }
      $("hl-unter").textContent = modus === "design" ? "Designs · tippe auf ein Design" : "Einstellungen · tippe auf einen Punkt";
      $("hl-zurueck").hidden = modus !== "design";
      karte(null);
    }
    function karte(p) {
      const k = $("hl-karte"); gewaehlt = p;
      punkte.forEach((q) => q.el?.classList.toggle("hl-wahl", q === p));
      if (!p) { k.hidden = true; return; }
      k.querySelector("img").src = `designs/vorschau-${p.id}.jpg`; k.querySelector("img").hidden = !!p.d?.atelier;
      k.querySelector("small").textContent = `Design ${p.ico}${p.an ? " · aktiv" : ""}`; k.querySelector("b").textContent = p.name; k.querySelector("p").textContent = p.sub;
      k.hidden = false;
    }
    // Fenster aus dem Punkt heraus öffnen (Bereich vorher auswählen)
    function oeffnen(tab, el) {
      const b = box(); if (!b) return;
      if (tab) b.querySelector(`.set-tab[data-set-tab="${CSS.escape(tab)}"]`)?.click();
      const r = el?.querySelector("i")?.getBoundingClientRect();
      html.style.setProperty("--hg-x", r ? `${((r.left + r.width / 2) / innerWidth * 100).toFixed(1)}%` : "50%");
      html.style.setProperty("--hg-y", r ? `${((r.top + r.height / 2) / innerHeight * 100).toFixed(1)}%` : "50%");
      lungeUi.zeigen(false);
      b.classList.remove("hg-versteckt"); b.classList.add("hg-auf"); setTimeout(() => b.classList.remove("hg-auf"), 1100);
    }
    function tippen(p) {
      if (p.art === "design") { karte(gewaehlt === p ? null : p); return; }
      if (p.id === "aussehen") { modus = "design"; malen(); return; }
      oeffnen(p.id, p.el);
    }
    ld.querySelector(".hl-zu").addEventListener("click", () => karte(null));
    ld.querySelector(".hl-nehmen").addEventListener("click", () => {
      if (!gewaehlt) return;
      const id = gewaehlt.id;
      box()?.classList.add("hidden");   // Einstellungen zu → Kamera fährt heraus
      window.FridayDesign?.anwenden?.(id);
    });
    $("hl-zurueck").addEventListener("click", () => { modus = "bereiche"; malen(); });
    $("hl-alle").addEventListener("click", () => oeffnen(modus === "design" ? "aussehen" : null, null));
    $("hl-raus").addEventListener("click", () => box()?.classList.add("hidden"));
    lungeUi = {
      zeigen(an) { if (an) { modus = "bereiche"; malen(); } ld.hidden = !an; html.classList.toggle("hg-imkopf", an || !$("hg-kopf")?.hidden); },
      offen: () => !ld.hidden,
      // jedes Bild: Punkte an die Bildschirm-Lage ihrer Lungen-Stelle schieben
      lage(proj) { if (ld.hidden) return; for (const p of punkte) { const q = proj(p.v); if (p.el) p.el.style.transform = `translate(${q.x.toFixed(1)}px, ${q.y.toFixed(1)}px)`; } },
      _punkte: () => punkte.map((p) => ({ id: p.id, art: p.art })),
    };
  }

  // ---------- Herz (v18.0.0): System + System-Check. Werte als Punkte am Herz, jede Prüfung ein Punkt (grün/rot) ----------
  function herzBauen() {
    const hd = document.createElement("div");
    hd.id = "hg-herz"; hd.hidden = true;
    hd.innerHTML = `
      <div class="hl-titel"><b>FRIDAYS HERZ</b><span id="hh-unter">System wird geprüft …</span></div>
      <div id="hh-punkte"></div>
      <div id="hh-karte" class="hl-karte" hidden><button type="button" class="hl-zu" aria-label="Schließen">✕</button><small></small><b></b><p></p></div>
      <div class="hk-knoepfe"><button type="button" id="hh-neu">↻ Neu prüfen</button><button type="button" id="hh-fenster">Fenster öffnen</button><button type="button" id="hh-raus">✕ Zurück</button></div>`;
    document.body.appendChild(hd);
    let werte = [], pruef = [], punkte = [], gewaehlt = null, takt = 0, laedt = false;
    const H = () => window.FridayHelfer;
    function karte(p) {
      const k = $("hh-karte"); gewaehlt = p;
      punkte.forEach((q) => q.el?.classList.toggle("hl-wahl", q === p));
      if (!p) { k.hidden = true; return; }
      k.querySelector("small").textContent = p.kicker; k.querySelector("b").textContent = p.titel; k.querySelector("p").textContent = p.text || "";
      k.style.setProperty("--hh-farbe", p.farbe); k.hidden = false;
    }
    function malen() {
      const ziel = $("hh-punkte"), anker = gl?.herzAnker?.() || { werte: [], pruef: [] };
      const alt = gewaehlt && gewaehlt.titel;
      // gleiche Punkte wie vorher (nur neue Live-Werte): Schilder nur auffrischen, nicht neu bauen (sonst springen sie kurz)
      if (punkte.length === werte.length + pruef.length && punkte.every((p) => p.el)) {
        [...werte, ...pruef].forEach((w, i) => { const p = punkte[i]; Object.assign(p, w); p.el.style.setProperty("--hh-farbe", p.farbe);
          if (p.gross) { p.el.querySelector("b").textContent = p.wert; } });
        if (gewaehlt) karte(gewaehlt);
        return;
      }
      punkte = [
        ...werte.map((w, i) => ({ ...w, gross: true, v: anker.werte[i % anker.werte.length], seite: anker.werte[i % anker.werte.length]?.x > 0 ? 1 : -1 })),
        ...pruef.map((c, i) => ({ ...c, v: anker.pruef[i % anker.pruef.length] })),
      ].filter((p) => p.v);
      ziel.innerHTML = "";
      for (const p of punkte) {
        const b = document.createElement("button");
        b.type = "button"; b.className = p.gross ? `hl-punkt ${p.seite > 0 ? "hl-r" : "hl-l"}` : "hl-punkt hh-klein";
        b.style.setProperty("--hh-farbe", p.farbe);
        b.innerHTML = p.gross ? `<i></i><span><em></em><b></b><small></small></span>` : `<i></i>`;
        if (p.gross) { b.querySelector("em").textContent = p.ico; b.querySelector("b").textContent = p.wert; b.querySelector("small").textContent = p.name; }
        b.setAttribute("aria-label", `${p.titel}: ${p.text || ""}`);
        b.addEventListener("click", () => karte(gewaehlt === p ? null : p));
        p.el = b; ziel.appendChild(b);
      }
      karte(punkte.find((p) => p.titel === alt) || null);
    }
    async function liveLaden() {
      const d = await H()?.json?.("/api/system/live").catch(() => null); if (!d) return;
      const gut = "#38e08c", mittel = "#ffc44d", schlecht = "#ff4646";
      const ampel = (x, a, b) => (x >= b ? schlecht : x >= a ? mittel : gut);
      const std = (s) => (s >= 86400 ? `${Math.floor(s / 86400)} T ${Math.floor(s % 86400 / 3600)} Std` : s >= 3600 ? `${Math.floor(s / 3600)} Std ${Math.floor(s % 3600 / 60)} Min` : `${Math.max(1, Math.floor(s / 60))} Min`);
      werte = [
        { ico: "⚙", name: "Prozessor", wert: `${d.cpu?.prozent ?? "–"} %`, farbe: ampel(d.cpu?.prozent || 0, 70, 90), kicker: "System · Prozessor", titel: `Prozessor ${d.cpu?.prozent ?? "–"} %`, text: `${d.cpu?.kerne || "?"} Kerne · ${d.cpu?.modell || ""}` },
        { ico: "▦", name: "Arbeitsspeicher", wert: `${d.ram?.prozent ?? "–"} %`, farbe: ampel(d.ram?.prozent || 0, 75, 90), kicker: "System · Arbeitsspeicher", titel: `Arbeitsspeicher ${d.ram?.prozent ?? "–"} %`, text: `${d.ram?.belegtGB ?? "?"} von ${d.ram?.gesamtGB ?? "?"} GB belegt` },
        { ico: "◫", name: "Speicher frei", wert: `${d.platte?.freiGB ?? "–"} GB`, farbe: ampel(d.platte?.prozent || 0, 85, 95), kicker: "System · Festplatte", titel: `${d.platte?.freiGB ?? "–"} GB frei`, text: `${d.platte?.prozent ?? "?"} % von ${d.platte?.gesamtGB ?? "?"} GB belegt` },
        { ico: "F", name: "Friday", wert: `${d.friday?.ramMB ?? "–"} MB`, farbe: gut, kicker: "Friday · Programm", titel: `Friday braucht ${d.friday?.ramMB ?? "–"} MB`, text: `läuft seit ${std(d.friday?.laufzeit || 0)} · Daten ${d.friday?.datenMB ?? "?"} MB · Node ${d.friday?.node || ""}` },
        { ico: "⏱", name: "Rechner läuft", wert: std(d.rechner?.laufzeit || 0), farbe: gut, kicker: "System · Rechner", titel: `Rechner läuft seit ${std(d.rechner?.laufzeit || 0)}`, text: `${d.rechner?.plattform || ""} ${d.rechner?.version || ""}` },
      ];
      malen();
    }
    async function checkLaden() {
      if (laedt) return; laedt = true;
      $("hh-unter").textContent = "System-Check läuft …";
      const d = await H()?.json?.("/api/systemcheck").catch(() => null);
      laedt = false;
      if (!d) { $("hh-unter").textContent = "System-Check nicht erreichbar"; return; }
      pruef = (d.checks || []).map((c) => ({ farbe: c.ok ? "#38e08c" : "#ff4646", kicker: `System-Check · ${c.ok ? "läuft" : "Störung oder aus"}`, titel: c.label, text: c.detail || "" }));
      $("hh-unter").textContent = `System-Check: ${d.ok} von ${d.gesamt} in Ordnung · tippe auf einen Punkt`;
      gl?.herzStatus?.(d.ok / Math.max(1, d.gesamt));
      malen();
    }
    hd.querySelector(".hl-zu").addEventListener("click", () => karte(null));
    $("hh-neu").addEventListener("click", () => { checkLaden(); liveLaden(); });
    $("hh-raus").addEventListener("click", () => { const el = gl?.herzFenster; if (el) el.classList.add("hidden"); else gl?.kopfRaus?.(); });
    $("hh-fenster").addEventListener("click", () => {
      const el = gl?.herzFenster; if (!el) return;
      herzUi.zeigen(false);
      html.style.setProperty("--hg-x", "50%"); html.style.setProperty("--hg-y", "50%");
      el.classList.remove("hg-versteckt"); el.classList.add("hg-auf"); setTimeout(() => el.classList.remove("hg-auf"), 1100);
    });
    herzUi = {
      zeigen(an) {
        clearInterval(takt); hd.hidden = !an;
        html.classList.toggle("hg-imkopf", an || !$("hg-kopf")?.hidden || !$("hg-lunge")?.hidden);
        if (an) { karte(null); malen(); liveLaden(); checkLaden(); takt = setInterval(liveLaden, 3000); }
      },
      offen: () => !hd.hidden,
      lage(proj) { if (hd.hidden) return; for (const p of punkte) { const q = proj(p.v); if (p.el) p.el.style.transform = `translate(${q.x.toFixed(1)}px, ${q.y.toFixed(1)}px)`; } },
      _punkte: () => punkte.map((p) => ({ titel: p.titel, gross: !!p.gross })),
    };
  }

  // ---------- Oberfläche (Logo, Uhr, Zustand, Tipp-Fläche) ----------
  function buehneBauen() {
    if (buehne) return;
    buehne = document.createElement("div");
    buehne.id = "hg-buehne";
    buehne.setAttribute("aria-hidden", "false");
    buehne.innerHTML = `
      <div class="hg-logo">F.R.Ai.D.A.Y<small>HOLOGRAMM</small></div>
      <div class="hg-zeit"><b id="hg-uhr">--:--</b><span id="hg-datum"></span></div>
      <div class="hg-linie"></div>
      <button type="button" id="hg-tippen" aria-label="Mit Friday sprechen"></button>
      <div class="hg-status" id="hg-status"><i></i><span>BEREIT</span></div>
      <button type="button" class="hg-hinweis" id="hg-hinweis" hidden><i></i><span></span><b title="Hinweis ausblenden">✕</b></button>
      <div class="hg-ecke hg-e1"></div><div class="hg-ecke hg-e2"></div>`;
    document.body.prepend(buehne);
    // Bedienung im Kopf (Nervensystem): Kopfzeile, Legende, Info-Karte, Knöpfe
    const kd = document.createElement("div");
    kd.id = "hg-kopf"; kd.hidden = true;
    kd.innerHTML = `
      <div class="hk-titel"><b>FRIDAYS GEHIRN</b><span id="hk-zahl">Daten werden geladen …</span></div>
      <div class="hk-legende"><span><i style="background:#4fb8ff"></i>Wissen</span><span><i style="background:#38e08c"></i>Verbindungen</span><span><i style="background:#ffc44d"></i>Apps</span></div>
      <div class="hk-tipp">Tippe auf einen großen Punkt</div>
      <div id="hk-info" hidden><button type="button" class="hk-zu" aria-label="Info schließen">✕</button><small></small><b></b><p></p></div>
      <div class="hk-knoepfe"><button type="button" id="hk-fenster">Fenster öffnen</button><button type="button" id="hk-raus">✕ Zurück</button></div>`;
    document.body.appendChild(kd);
    kopfUi = {
      zeigen(an) { kd.hidden = !an; html.classList.toggle("hg-imkopf", an); if (!an) $("hk-info").hidden = true; },
      zahlen(z) { $("hk-zahl").textContent = `${z.wissen} Daten · ${z.verbindung} Verbindungen · ${z.app} Apps`; },
      info(d) {
        const box = $("hk-info");
        if (!d) { box.hidden = true; return; }
        box.querySelector("small").textContent = d.kicker; box.querySelector("b").textContent = d.titel; box.querySelector("p").textContent = d.text || "";
        box.style.setProperty("--hk-farbe", `#${d.farbe.getHexString()}`); box.hidden = false;
      },
    };
    kd.querySelector(".hk-zu").addEventListener("click", () => { kopfUi.info(null); gl?.kopfWahl?.(-1); });
    $("hk-raus").addEventListener("click", () => { const el = gl?.kopfFenster; if (el) el.classList.add("hidden"); else gl?.kopfRaus?.(); });
    $("hk-fenster").addEventListener("click", () => {
      const el = gl?.kopfFenster; if (!el) return;
      kopfUi.zeigen(false);
      html.style.setProperty("--hg-x", "50%"); html.style.setProperty("--hg-y", "50%");
      el.classList.remove("hg-versteckt"); el.classList.add("hg-auf"); setTimeout(() => el.classList.remove("hg-auf"), 1100);
    });
    // Ziehen dreht das Nervensystem, kurzes Tippen wählt einen Punkt
    let zug = null;
    kd.addEventListener("pointerdown", (e) => { if (e.target.closest("button, #hk-info")) return; zug = { x: e.clientX, y: e.clientY, weg: 0 }; if (gl) gl.ziehen = true; });
    kd.addEventListener("pointermove", (e) => { if (!zug || !gl) return; const dx = e.clientX - zug.x, dy = e.clientY - zug.y; zug.weg += Math.abs(dx) + Math.abs(dy); zug.x = e.clientX; zug.y = e.clientY; gl.kopfDrehen?.(dx, dy); });
    const los = (e) => { if (!zug) return; const kurz = zug.weg < 8; zug = null; if (gl) gl.ziehen = false; if (kurz) gl?.kopfTippen?.(e.clientX, e.clientY); };
    kd.addEventListener("pointerup", los); kd.addEventListener("pointercancel", () => { zug = null; if (gl) gl.ziehen = false; });
    lungeBauen(); herzBauen();
    $("hg-tippen").addEventListener("click", () => $("reactor")?.click());
    // Hinweis vom Status-Ring (Update, Fehler …) unter dem Zustand; Antippen = wie das Schild am Kopf
    const hinweis = $("hg-hinweis");
    const ringNeu = (d) => {
      Object.assign(ringZustand, d || {});
      const sch = document.querySelector("#reactor .ring-schild");
      const an = sch?.classList.contains("an") && ringZustand.zustand && ringZustand.zustand !== "spricht";
      hinweis.hidden = !an;
      if (an) { hinweis.dataset.stufe = sch.dataset.stufe || ""; hinweis.querySelector("span").textContent = sch.querySelector(".rs-text")?.textContent || "";
        hinweis.querySelector("b").hidden = sch.querySelector(".rs-x")?.hidden !== false; }
    };
    addEventListener("friday-ring", (e) => ringNeu(e.detail));
    hinweis.addEventListener("click", (e) => {
      const sch = document.querySelector("#reactor .ring-schild"); if (!sch) return;
      if (e.target.closest("b")) sch.querySelector(".rs-x")?.click(); else sch.click();
      setTimeout(() => ringNeu(), 50);
    });
    setTimeout(() => { const r = $("reactor"); ringNeu({ zustand: r?.dataset.ring || "", text: r?.title || "" }); }, 1500);
    uhr(); setInterval(() => { if (istAn() && !document.hidden) uhr(); }, 5000);
    // Zustand aus #state / Klasse am Reaktor übernehmen
    const st = $("state"), re = $("reactor");
    const zustand = () => {
      const modus = (re?.className || "").replace("reactor", "").trim();
      const text = st?.classList.contains("ruhe") || !st?.textContent.trim() ? "Bereit" : st.textContent.trim();
      const s = $("hg-status");
      s.querySelector("span").textContent = text.replace(/[.,!]+$/, "").toUpperCase();
      s.dataset.modus = modus;
      if (gl) gl.modus = modus;
    };
    if (st) new MutationObserver(zustand).observe(st, { childList: true, characterData: true, subtree: true, attributes: true });
    if (re) new MutationObserver(zustand).observe(re, { attributes: true, attributeFilter: ["class"] });
    zustand();
  }

  function uhr() {
    const d = new Date();
    const zwoelf = localStorage.getItem("friday_uhr12") === "1";
    $("hg-uhr").textContent = d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit", hour12: zwoelf });
    $("hg-datum").textContent = d.toLocaleDateString("de-DE", { weekday: "short", day: "numeric", month: "long" }).toUpperCase().replace(",", " ·");
  }

  // ---------- 3D-Szene ----------
  async function szeneBauen() {
    if (gebaut || ladeFehler) return;
    gebaut = true;
    const THREE = window.THREE;
    if (!THREE) { ladeFehler = true; return; }
    const fluessig = html.classList.contains("perf-fluessig");
    if (!fluessig) { try { await ladeSkript("vendor/three-extras.js"); } catch { /* ohne Nachleuchten */ } }

    const cv = document.createElement("canvas");
    cv.id = "hg-leinwand";
    buehne.prepend(cv);
    const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: false, powerPreference: "high-performance" });
    renderer.setClearColor(0x000000, 1);
    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 50);

    const uni = { t: { value: 0 }, bild: { value: null }, staerke: { value: 1 }, mund: { value: 0 }, augen: { value: 0 }, blick: { value: 0 }, hand: { value: 0 },
      armO: { value: 0 }, armU: { value: 0 }, armK: { value: 1 }, armH: { value: 0 }, kopf: { value: 0 }, kopfS: { value: 0 }, kopfR: { value: 0 }, pGr: { value: 400 },
      rO: { value: 0 }, rU: { value: 0 }, rK: { value: 1 }, rH: { value: 0 }, hand2: { value: 0 }, blickR: { value: 1 } };
    let tex;
    try { tex = await new THREE.TextureLoader().loadAsync(BILD); } catch { ladeFehler = true; return; }
    tex.anisotropy = 4;
    uni.bild.value = tex;

    // Figur: Bild als Hologramm (Helligkeit = Deckkraft, Farbe aus dem Bild, Streifen, Lichtband, kleines Zucken)
    const FH = 1.854, FW = FH * BILD_B / BILD_H, FY = -0.007 + FH / 2;
    const koerper = new THREE.Group(); scene.add(koerper);

    // ---------- Skelett (v17.9.0): Knochen im Bild, die Figur verbiegt sich mit ihnen ----------
    // Bildpunkte (620×1740): Schulter S, Ellbogen E, Handgelenk W ihres linken Arms (im Bild rechts).
    // Jeder Gitterpunkt der Figur hat Gewichte gw = (Arm, Unterarm, Kopf, Hand). Kopf neigt sich nach hinten (Aufschauen)
    // und wiegt leicht; Oberarm/Unterarm/Hand drehen um ihre Gelenke, der Unterarm wird beim Nach-vorne-Halten verkürzt.
    const S_ = [468, 340], E_ = [480, 612], W_ = [522, 812], D_ = (() => { const x = 48, y = 268, l = Math.hypot(x, y); return [x / l, y / l]; })();
    // rechter Arm (ihre rechte Seite = im Bild links): gespiegelt, eigene Gelenke + Grenze (links davon = Arm)
    const S2 = [168, 345], E2_ = [145, 612], W2_ = [95, 812], D2 = (() => { const x = -57, y = 268, l = Math.hypot(x, y); return [x / l, y / l]; })();
    const GRENZE_R = [[320, 182], [500, 182], [530, 204], [600, 198], [640, 193], [680, 174], [700, 165], [720, 157], [740, 148], [780, 141], [1000, 137]];
    const GRENZE = [[320, 452], [500, 456], [530, 432], [600, 434], [640, 444], [680, 458], [700, 468], [740, 479], [780, 490], [1000, 494]];
    const glatt = (a, b, x) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
    function armGrenze(y, G = GRENZE) {
      if (y <= G[0][0]) return G[0][1];
      for (let i = 1; i < G.length; i++) if (y <= G[i][0]) { const [y0, x0] = G[i - 1], [y1, x1] = G[i]; return x0 + (x1 - x0) * (y - y0) / (y1 - y0); }
      return G[G.length - 1][1];
    }
    function gewichtR(x, y) {
      const xb = armGrenze(y, GRENZE_R);
      const arm = glatt(xb + 5, xb - 5, x) * glatt(318, 362, y) * glatt(1000, 975, y);
      return [arm, glatt(585, 640, y), glatt(792, 832, y), 0];
    }
    function gewicht(x, y) {
      const xb = armGrenze(y);
      const arm = glatt(xb - 5, xb + 5, x) * glatt(318, 362, y) * glatt(1000, 975, y);
      return [arm, glatt(585, 640, y), glatt(305, 262, y) * glatt(135, 108, Math.abs(x - 317)), glatt(792, 832, y)];
    }
    const v2 = (a) => `vec2(${a[0].toFixed(5)}, ${a[1].toFixed(5)})`;
    const SKIN = `uniform float armO; uniform float armU; uniform float armK; uniform float armH; uniform float kopf; uniform float kopfS; uniform float kopfR;
      uniform float rO; uniform float rU; uniform float rK; uniform float rH; attribute vec4 gw; attribute vec4 gr;
      mat2 dreh(float a){ float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
      vec2 armBiegen(vec2 p, vec2 S, vec2 E, vec2 W, vec2 D, float o, float u, float k, float hh, float wF, float wH){
        mat2 RO = dreh(o), RF = dreh(o + u), RH = dreh(o + u + hh);
        vec2 pU = S + RO * (p - S);
        vec2 E2 = S + RO * (E - S);
        vec2 q = p - E; q -= D * dot(q, D) * (1. - k);
        vec2 pF = E2 + RF * q;
        vec2 w = W - E; w -= D * dot(w, D) * (1. - k);
        vec2 W2 = E2 + RF * w;
        vec2 h = p - W; h -= D * dot(h, D) * (1. - mix(1., k, .5));
        vec2 pH = W2 + RH * h;
        return mix(pU, mix(pF, pH, wH), wF);
      }
      vec2 verform(vec2 p){
        vec2 o = mix(p, armBiegen(p, ${v2(S_)}, ${v2(E_)}, ${v2(W_)}, ${v2(D_)}, armO, armU, armK, armH, gw.y, gw.w), gw.x);
        o = mix(o, armBiegen(p, ${v2(S2)}, ${v2(E2_)}, ${v2(W2_)}, ${v2(D2)}, rO, rU, rK, rH, gr.y, gr.z), gr.x);
        o.y -= kopf * gw.z * (4. + .045 * (p.y - 60.));
        o.x += kopfS * gw.z * (1. - .004 * max(0., 300. - p.y));
        o = mix(o, vec2(317., 292.) + dreh(kopfR) * (o - vec2(317., 292.)), gw.z);   // Kopf neigt sich um den Hals zur Hand
        return o;
      }`;
    const dreh2 = (a, [x, y]) => [Math.cos(a) * x - Math.sin(a) * y, Math.sin(a) * x + Math.cos(a) * y];
    // gleiche Rechnung in JS – nur für Punkte der Hand (Globus und Lichtfaden folgen ihr)
    const kuerzD = ([x, y], k, D) => { const d = x * D[0] + y * D[1]; return [x - D[0] * d * (1 - k), y - D[1] * d * (1 - k)]; };
    function handPx(x, y, rechts = false) {
      const [S, E, W, D] = rechts ? [S2, E2_, W2_, D2] : [S_, E_, W_, D_];
      const o = (rechts ? uni.rO : uni.armO).value, u = (rechts ? uni.rU : uni.armU).value, k = (rechts ? uni.rK : uni.armK).value, hh = (rechts ? uni.rH : uni.armH).value;
      const e = dreh2(o, [E[0] - S[0], E[1] - S[1]]), Ez = [S[0] + e[0], S[1] + e[1]];
      const w = dreh2(o + u, kuerzD([W[0] - E[0], W[1] - E[1]], k, D)), Wz = [Ez[0] + w[0], Ez[1] + w[1]];
      const h = dreh2(o + u + hh, kuerzD([x - W[0], y - W[1]], 1 - (1 - k) * 0.5, D));
      return [Wz[0] + h[0], Wz[1] + h[1]];
    }
    const figMat = new THREE.ShaderMaterial({
      uniforms: uni, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `${SKIN} varying vec2 u; varying float vY; varying float vA; varying float vR; void main(){ u = uv; vA = gw.x; vR = gr.x;
        vec2 q = verform(vec2(uv.x * 620., (1. - uv.y) * 1740.));
        vec3 pos = vec3((q.x / 620. - .5) * ${FW.toFixed(5)}, (.5 - q.y / 1740.) * ${FH.toFixed(5)}, position.z);
        vec4 w = modelMatrix * vec4(pos, 1.); vY = w.y;
        gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform sampler2D bild; uniform float t; uniform float staerke; uniform float mund; uniform float augen; uniform float blick; uniform float hand; uniform float hand2; uniform float blickR; uniform float armU; uniform float rU; varying vec2 u; varying float vY; varying float vA; varying float vR;
        float hell(vec2 p){ vec3 c = texture2D(bild, p).rgb; return smoothstep(.07, 1., max(c.r, max(c.g, c.b))); }
        void main(){
          float glitch = step(.985, fract(sin(floor(vY*60.) + floor(t*8.)) * 43758.5)) * .004;
          vec2 p = u + vec2(glitch, 0.);
          vec2 pp = vec2(u.x * 620., (1. - u.y) * 1740.);       // Bildpunkt in der Vorlage (620×1740)
          // Mund (Lippen-Linie y≈230, Mitte x≈317): Unterlippe + Kinn wandern nach unten, dazwischen dunkel
          float innen = 0.;
          float mw = clamp(1. - pow((pp.x - 317.) / 21., 2.), 0., 1.);
          if (mund > .001 && mw > 0. && pp.y > 229. && pp.y < 268.) {
            float sy = pp.y - mund * 7. * mw * smoothstep(268., 231., pp.y);
            if (sy < 230.) { innen = mw; sy = 225.; }
            p.y = 1. - sy / 1740.;
          }
          // Augen (291|176 und 345|176): beim Aufschauen wandert die Iris nach oben
          vec2 d1 = pp - vec2(291., 176.), d2 = pp - vec2(345., 176.);
          float imAuge = max(step(dot(d1, d1), 90.), step(dot(d2, d2), 90.));
          p += imAuge * blick * vec2(-2.6 * blickR / 620., 1.6 / 1740.);   // Blick zum Globus: Iris nach rechts unten (aus Fridays Sicht links)
          float v = hell(p) * (1. - innen * .85);
          vec2 e = vec2(1./620., 1./1740.) * 2.;
          float k = abs(hell(p+vec2(e.x,0.)) - hell(p-vec2(e.x,0.))) + abs(hell(p+vec2(0.,e.y)) - hell(p-vec2(0.,e.y)));
          v = pow(v, 1.7) * .62 + k * .9;
          float linien = .82 + .18 * smoothstep(.3, .7, fract(vY * 140.));
          float band = exp(-pow((vY - mod(t * .45, 2.3) + .2) * 10., 2.));
          float flacker = .95 + .05 * sin(t * 29. + vY * 5.);
          float a = (v * linien * flacker + band * v * .5) * staerke;
          vec3 farbe = normalize(texture2D(bild, p).rgb + .001) * 1.6;
          // Augen leuchten auf
          float glanzA = augen * .7 * (exp(-dot(d1, d1) / 18.) + exp(-dot(d2, d2) / 18.));
          // linke Hand (aus Fridays Sicht, im Bild rechts bei 528|905) öffnet sich = leuchtet auf
          vec2 dh = pp - vec2(528., 900.);
          vec2 dh2 = pp - vec2(90., 895.);
          float glanzH = v * 1.6 * (hand * exp(-dot(dh, dh) / 2600.) + hand2 * exp(-dot(dh2, dh2) / 2600.));
          farbe = mix(farbe, vec3(.85, .95, 1.), clamp(glanzA + glanzH * .6, 0., 1.));
          a += glanzA * .8 + glanzH;
          // gedehnte Stellen zwischen Arm und Körper ausblenden, solange der Arm angehoben ist
          a *= mix(1., smoothstep(.12, .45, abs(vA - .5)), clamp(-armU * 2. - .1, 0., 1.) * smoothstep(380., 460., pp.y));
          a *= mix(1., smoothstep(.12, .45, abs(vR - .5)), clamp(rU * 2. - .1, 0., 1.) * smoothstep(380., 460., pp.y));
          gl_FragColor = vec4(farbe, clamp(a, 0., 1.));
        }`,
    });
    const fGeo = new THREE.PlaneGeometry(FW, FH, 70, 196);
    { const uv = fGeo.attributes.uv, n = uv.count, g = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) g.set(gewicht(uv.getX(i) * BILD_B, (1 - uv.getY(i)) * BILD_H), i * 4);
      fGeo.setAttribute("gw", new THREE.BufferAttribute(g, 4));
      const g2 = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) g2.set(gewichtR(uv.getX(i) * BILD_B, (1 - uv.getY(i)) * BILD_H), i * 4);
      fGeo.setAttribute("gr", new THREE.BufferAttribute(g2, 4)); }
    const figur = new THREE.Mesh(fGeo, figMat);
    figur.position.y = FY; koerper.add(figur);

    // Punktwolke aus den hellen Stellen der Figur (gibt etwas Tiefe)
    const pc = document.createElement("canvas"); pc.width = 155; pc.height = 435;
    const px = pc.getContext("2d"); px.drawImage(tex.image, 0, 0, 155, 435);
    const daten = px.getImageData(0, 0, 155, 435).data, pts = [], ptb = [], ptw = [], ptr = [];
    for (let y = 0; y < 435; y++) for (let x = 0; x < 155; x++) {
      const i = (y * 155 + x) * 4, h = Math.max(daten[i], daten[i + 1], daten[i + 2]) / 255;
      if (h > 0.3 && Math.random() < h * 0.5) { const bx = (x + Math.random()) * 4, by = (y + Math.random()) * 4;
        pts.push((bx / BILD_B - 0.5) * FW, FY + (0.5 - by / BILD_H) * FH, (Math.random() - 0.5) * 0.07); ptb.push(bx, by); ptw.push(...gewicht(bx, by)); ptr.push(...gewichtR(bx, by)); }
    }
    const pg = new THREE.BufferGeometry(); pg.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    pg.setAttribute("bp", new THREE.Float32BufferAttribute(ptb, 2)); pg.setAttribute("gw", new THREE.Float32BufferAttribute(ptw, 4)); pg.setAttribute("gr", new THREE.Float32BufferAttribute(ptr, 4));
    // Punkte hängen am selben Skelett wie die Figur
    const punkte = new THREE.Points(pg, new THREE.ShaderMaterial({
      uniforms: uni, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
      vertexShader: `${SKIN} uniform float pGr; attribute vec2 bp; void main(){ vec2 q = verform(bp);
        vec4 mv = modelViewMatrix * vec4((q.x / 620. - .5) * ${FW.toFixed(5)}, ${FY.toFixed(5)} + (.5 - q.y / 1740.) * ${FH.toFixed(5)}, position.z, 1.);
        gl_PointSize = .0045 * pGr / -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform float staerke; void main(){ gl_FragColor = vec4(.486, .769, 1., .35 * min(1., staerke)); }`,
    }));
    koerper.add(punkte);

    const BLAU = 0x7cc4ff;
    // Sockel mit Ringen, Strich-Kranz und drehendem Bogen
    const sockel = new THREE.Group(); scene.add(sockel);
    const sockelMats = []; // färben sich wie der Status-Ring: grün spricht, rot Fehler, gelb Hinweis/Update
    const add = (geo, a, farbe = 0xffffff) => {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: farbe, transparent: true, opacity: a, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
      m.material.userData.grund = new THREE.Color(farbe); sockelMats.push(m.material);
      m.rotation.x = -Math.PI / 2; sockel.add(m); return m;
    };
    add(new THREE.RingGeometry(0.42, 0.425, 128), 0.9);
    add(new THREE.RingGeometry(0.5, 0.503, 128), 0.35);
    add(new THREE.RingGeometry(0.62, 0.622, 128), 0.25);
    add(new THREE.RingGeometry(0.3, 0.31, 128), 0.25, BLAU);
    const striche = new THREE.Group(); sockel.add(striche);
    for (let i = 0; i < 72; i++) {
      const lang = i % 6 === 0, w = i / 72 * Math.PI * 2;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.003, lang ? 0.05 : 0.022), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: lang ? 0.8 : 0.4, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
      m.material.userData.grund = new THREE.Color(0xffffff); sockelMats.push(m.material);
      m.position.set(Math.cos(w) * 0.54, 0, Math.sin(w) * 0.54); m.rotation.x = -Math.PI / 2; m.rotation.z = -w + Math.PI / 2;
      striche.add(m);
    }
    const bogen = add(new THREE.RingGeometry(0.455, 0.47, 64, 1, 0, Math.PI * 0.6), 0.7);
    const glanz = new THREE.Mesh(new THREE.CircleGeometry(0.6, 64), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `varying vec2 u; void main(){ float d = length(u - .5) * 2.; gl_FragColor = vec4(.75, .88, 1., pow(1. - d, 3.) * .2); }`,
    }));
    glanz.rotation.x = -Math.PI / 2; glanz.position.y = 0.001; sockel.add(glanz);
    const kegel = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.62, 1.95, 64, 1, true), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: `varying float h; void main(){ h = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `varying float h; void main(){ gl_FragColor = vec4(.8, .9, 1., pow(1. - h, 3.) * .035); }`,
    }));
    kegel.position.y = 0.975; scene.add(kegel);

    // aufsteigende Lichtpunkte
    const N = 520, tp = new Float32Array(N * 3), tv = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const w = Math.random() * 6.283, r = Math.sqrt(Math.random()) * 0.6;
      tp[i * 3] = Math.cos(w) * r; tp[i * 3 + 1] = Math.random() * 2; tp[i * 3 + 2] = Math.sin(w) * r; tv[i] = 0.05 + Math.random() * 0.15;
    }
    const tg = new THREE.BufferGeometry(); tg.setAttribute("position", new THREE.BufferAttribute(tp, 3));
    const funkenMat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.008, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false });
    scene.add(new THREE.Points(tg, funkenMat));

    // ---------- Globus über der linken Hand (für „zeig mir, was in der Welt passiert“ und alles mit dem Globus) ----------
    const HAND = new THREE.Vector3((590 / BILD_B - 0.5) * FW, FY + (0.5 - 790 / BILD_H) * FH, 0.06);
    const globus = new THREE.Group(); globus.position.copy(HAND); globus.visible = false; scene.add(globus);
    const gMat = new THREE.PointsMaterial({ color: 0x8fd0ff, size: 0.0042, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    const gLinien = new THREE.LineBasicMaterial({ color: 0x5fb4ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    const gRand = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({
      uniforms: { a: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec3 n; varying vec3 vv; void main(){ vec4 w = modelMatrix * vec4(position, 1.); n = normalize(mat3(modelMatrix) * normal); vv = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform float a; varying vec3 n; varying vec3 vv; void main(){ float f = pow(1. - abs(dot(n, vv)), 2.5); gl_FragColor = vec4(.55, .8, 1., (f * .9 + .03) * a); }`,
    }));
    globus.add(gRand);
    { // Breiten-/Längenkreise
      const lp = [];
      for (let b = -60; b <= 60; b += 30) { const r = Math.cos(b * Math.PI / 180), y = Math.sin(b * Math.PI / 180);
        for (let i = 0; i < 64; i++) { const w1 = i / 64 * 6.283, w2 = (i + 1) / 64 * 6.283; lp.push(Math.cos(w1) * r, y, Math.sin(w1) * r, Math.cos(w2) * r, y, Math.sin(w2) * r); } }
      for (let l = 0; l < 180; l += 30) { const w = l * Math.PI / 180;
        for (let i = 0; i < 64; i++) { const a1 = i / 64 * 6.283, a2 = (i + 1) / 64 * 6.283;
          lp.push(Math.cos(a1) * Math.cos(w), Math.sin(a1), Math.cos(a1) * Math.sin(w), Math.cos(a2) * Math.cos(w), Math.sin(a2), Math.cos(a2) * Math.sin(w)); } }
      const lg = new THREE.BufferGeometry(); lg.setAttribute("position", new THREE.Float32BufferAttribute(lp, 3));
      globus.add(new THREE.LineSegments(lg, gLinien));
    }
    // Land als Lichtpunkte (Landmaske aus vendor/klimazonen.json, 0,5°-Raster; „.“ = Meer)
    fetch("vendor/klimazonen.json").then((r) => r.json()).then((d) => {
      const { spalten, zeilen, zeilenRle } = d.raster, land = new Uint8Array(spalten * zeilen);
      for (let z = 0; z < zeilen; z++) { let x = 0; for (const [, n, ch] of zeilenRle[z].matchAll(/(\d*)(\S)/g)) { const k = n ? +n : 1; if (ch !== ".") land.fill(1, z * spalten + x, z * spalten + x + k); x += k; } }
      const lp = [], N2 = 9000;
      for (let i = 0; i < N2; i++) {
        const y = 1 - (i + 0.5) / N2 * 2, r = Math.sqrt(1 - y * y), w = i * 2.39996;
        const lat = Math.asin(y) * 180 / Math.PI, lon = ((w * 180 / Math.PI) % 360) - 180;
        const zi = Math.min(zeilen - 1, Math.floor((90 - lat) / 0.5)), si = Math.min(spalten - 1, Math.floor((lon + 180) / 0.5));
        if (land[zi * spalten + si]) lp.push(Math.cos(w) * r, y, Math.sin(w) * r);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(lp, 3));
      globus.add(new THREE.Points(g, gMat));
    }).catch(() => { /* dann nur Gitter */ });
    // Lichtfaden von der Hand zum Globus
    const faden = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.012, 1, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0x9fd6ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    scene.add(faden);
    const welt = ([x, y], z) => new THREE.Vector3((x / BILD_B - 0.5) * FW, FY + (0.5 - y / BILD_H) * FH, z);
    const handPunkt = new THREE.Vector3();

    // ---------- Zeichen über der rechten Hand (Markt = Kurs-Tafel, Werkstatt = Zahnräder) ----------
    const zeichenMats = [];
    const lin = (pts, farbe, a, loop = false) => {
      const m = new THREE.LineBasicMaterial({ color: farbe, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
      m.userData.a = a; zeichenMats.push(m);
      const g = new THREE.BufferGeometry().setFromPoints(pts.map(([x, y, z = 0]) => new THREE.Vector3(x, y, z)));
      return loop ? new THREE.LineLoop(g, m) : new THREE.Line(g, m);
    };
    const flaeche = (w, h, farbe, a) => {
      const m = new THREE.MeshBasicMaterial({ color: farbe, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      m.userData.a = a; zeichenMats.push(m);
      return new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
    };
    const zMarkt = new THREE.Group();
    { // Tafel mit Rahmen, Gitter, Kerzen und steigender Linie mit Pfeil
      zMarkt.add(lin([[-1.3, -0.85], [1.3, -0.85], [1.3, 0.85], [-1.3, 0.85]], 0x8fd0ff, 0.7, true));
      zMarkt.add(flaeche(2.6, 1.7, 0x2a6cff, 0.08));
      for (const y of [-0.42, 0, 0.42]) zMarkt.add(lin([[-1.2, y], [1.2, y]], 0x5fb4ff, 0.18));
      const kerzen = [[-0.55, -0.2, 1], [-0.35, -0.05, 1], [-0.12, -0.25, 0], [0.12, 0.05, 1], [0.3, 0.2, 1], [0.5, 0.05, 0], [0.75, 0.45, 1]];
      kerzen.forEach(([m, mitte, hoch], i) => {
        const x = -1.0 + i * 0.32, farbe = hoch ? 0x8fe0ff : 0xff9a3c;
        zMarkt.add(lin([[x, mitte - 0.3], [x, mitte + 0.3]], farbe, 0.7));
        const k = flaeche(0.14, 0.34, farbe, 0.55); k.position.set(x, mitte, 0.01); zMarkt.add(k);
      });
      const kurve = [[-1.15, -0.55], [-0.7, -0.3], [-0.35, -0.42], [0, -0.05], [0.35, 0.05], [0.7, 0.35], [1.1, 0.62]];
      zMarkt.add(lin(kurve.map(([x, y]) => [x, y, 0.03]), 0xffffff, 0.95));
      zMarkt.add(lin([[0.9, 0.64, 0.03], [1.1, 0.62, 0.03], [1.04, 0.43, 0.03]], 0xffffff, 0.95));
    }
    const zWerk = new THREE.Group(), rad1 = new THREE.Group(), rad2 = new THREE.Group();
    { // zwei Zahnräder, die sich gegeneinander drehen
      const zahnrad = (r, zaehne, tiefe) => { const pts = [];
        for (let i = 0; i < zaehne; i++) for (const [f, rr] of [[0, r], [0.18, r], [0.28, r + tiefe], [0.62, r + tiefe], [0.72, r], [1, r]]) {
          const w = (i + f) / zaehne * Math.PI * 2; pts.push([Math.cos(w) * rr, Math.sin(w) * rr]); }
        return pts; };
      const kreis = (r, n = 48) => Array.from({ length: n }, (_, i) => [Math.cos(i / n * 6.283) * r, Math.sin(i / n * 6.283) * r]);
      rad1.add(lin(zahnrad(0.78, 12, 0.2), 0x8fd0ff, 0.9, true)); rad1.add(lin(kreis(0.3), 0x8fd0ff, 0.7, true)); rad1.add(lin(kreis(0.56), 0x5fb4ff, 0.25, true));
      for (let i = 0; i < 6; i++) { const w = i / 6 * 6.283; rad1.add(lin([[Math.cos(w) * 0.3, Math.sin(w) * 0.3], [Math.cos(w) * 0.56, Math.sin(w) * 0.56]], 0x5fb4ff, 0.4)); }
      rad2.add(lin(zahnrad(0.42, 8, 0.15), 0xff9a3c, 0.85, true)); rad2.add(lin(kreis(0.14, 24), 0xff9a3c, 0.7, true));
      rad2.position.set(0.98, 0.62, 0.02);
      zWerk.add(rad1, rad2);
    }
    const zeichen = new THREE.Group(); zeichen.add(zMarkt, zWerk); zeichen.visible = false; scene.add(zeichen);

    // ---------- Nervensystem im Kopf (Gehirn, Wissen, Datenbank): Kamera fährt in den Kopf, innen Neuronen + Bahnen ----------
    const KOPF = welt([317, 120], -0.01);           // Mitte des Schädels

    // ---------- Lunge (Einstellungen, v17.10.0): Kamera fährt in die Brust, zwei atmende Lungenflügel aus Licht ----------
    const LUNGE = welt([317, 445], -0.02);
    const lunge = new THREE.Group(); lunge.position.copy(LUNGE); lunge.visible = false; scene.add(lunge);
    const lungeUni = { a: { value: 0 }, t: uni.t };
    {
      const pts = [];
      for (const seite of [-1, 1]) for (let i = 0; i < 2600; i++) {
        let x, y, z, ok = false;
        while (!ok) {
          x = Math.random() * 2 - 1; y = Math.random() * 2 - 1; z = Math.random() * 2 - 1;
          const breite = 0.45 + 0.55 * Math.min(1, (1 - y) * 0.85);   // oben spitz, unten breit
          const innen = seite * x < -0.55 + (seite > 0 ? 0.25 * Math.max(0, -y) : 0); // Herz-Einbuchtung links unten
          ok = (x / breite) ** 2 + y * y + z * z < 1 && !innen;
        }
        pts.push(seite * 0.05 + x * 0.042, y * 0.088 - 0.005, z * 0.04);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
      lunge.add(new THREE.Points(g, new THREE.ShaderMaterial({
        uniforms: { a: lungeUni.a, t: uni.t, pGr: uni.pGr }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        vertexShader: `uniform float pGr; uniform float t; varying float h; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.);
          h = pow(.5 + .5 * sin(t * 2. + position.y * 90. + position.x * 40.), 6.);
          gl_PointSize = clamp(.0013 * pGr / -mv.z, 1.5, 5.) * (1. + h); gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `uniform float a; varying float h; void main(){ float d = length(gl_PointCoord - .5); if (d > .5) discard;
          gl_FragColor = vec4(mix(vec3(.45, .75, 1.), vec3(1.), h), smoothstep(.5, .1, d) * (.7 + h * .8) * a); }`,
      })));
      // Luftröhre + Bronchien als verzweigter Baum
      const lp = [], zf = [];
      // Äste bleiben im Lungenflügel (Ellipse je Seite), sonst wird es ein Baum statt einer Lunge
      const drin = (x, y) => ((Math.abs(x) - 0.05) / 0.046) ** 2 + ((y + 0.005) / 0.09) ** 2 < 1;
      const ast = (x, y, z, wx, wy, len, tiefe) => {
        const x2 = x + wx * len, y2 = y + wy * len, z2 = z + (Math.random() - 0.5) * len * 0.6, r = Math.random();
        if (tiefe > 0 && !drin(x2, y2)) return;
        lp.push(x, y, z, x2, y2, z2); zf.push(r, r);
        if (tiefe >= 7) return;
        for (const k of [-1, 1]) { const w = (0.22 + Math.random() * 0.3) * k, c = Math.cos(w), sn = Math.sin(w);
          ast(x2, y2, z2, wx * c - wy * sn, wx * sn + wy * c, len * 0.76, tiefe + 1); }
      };
      lp.push(0, 0.12, 0, 0, 0.05, 0); zf.push(0.3, 0.3);
      ast(0, 0.05, 0, -0.55, -0.83, 0.036, 0); ast(0, 0.05, 0, 0.55, -0.83, 0.036, 0);
      const lg = new THREE.BufferGeometry(); lg.setAttribute("position", new THREE.Float32BufferAttribute(lp, 3)); lg.setAttribute("zf", new THREE.Float32BufferAttribute(zf, 1));
      lunge.add(new THREE.LineSegments(lg, new THREE.ShaderMaterial({
        uniforms: lungeUni, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        vertexShader: `attribute float zf; varying float f; varying vec3 p; void main(){ f = zf; p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
        fragmentShader: `uniform float a; uniform float t; varying float f; varying vec3 p;
          void main(){ float puls = pow(.5 + .5 * sin(t * 3. - p.y * 70. + f * 6.), 8.);   // Luftstrom von oben nach unten
            vec3 c = mix(vec3(.55, .82, 1.), vec3(1., .62, .28), step(.82, f));
            gl_FragColor = vec4(c, (.4 + puls * .9) * a); }`,
      })));
    }
    // ---------- Herz (System + System-Check): schlagendes Herz aus Licht, Adern mit Puls ----------
    const HERZ = welt([328, 452], -0.01);
    const herz = new THREE.Group(); herz.position.copy(HERZ); herz.rotation.z = 0.4; herz.visible = false; scene.add(herz);
    const herzKoerper = new THREE.Group(); herzKoerper.position.y = -0.008; herz.add(herzKoerper);
    const herzUni = { a: { value: 0 }, t: uni.t, schlag: { value: 0 }, gesund: { value: 1 } };
    const herzRand = [];   // Punkte auf der Vorderseite der Oberfläche (für die Daten-Punkte)
    {
      const S = 0.032, pts = [], rnd = [];
      const f = (x, y, z) => (x * x + 2.25 * z * z + y * y - 1) ** 3 - x * x * y ** 3 - 0.1125 * z * z * y ** 3;   // klassische 3D-Herzform
      while (pts.length < 7000 * 3) {
        const x = (Math.random() * 2 - 1) * 1.25, y = Math.random() * 2.4 - 1.15, z = (Math.random() * 2 - 1) * 0.8, w = f(x, y, z);
        if (w > 0) continue;
        pts.push(x * S, y * S, z * S); const rand = w > -0.05; rnd.push(rand ? 1 : 0);
        if (rand && z > 0.35 && herzRand.length < 600) herzRand.push(new THREE.Vector3(x * S, y * S, z * S));
      }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3)); g.setAttribute("rand", new THREE.Float32BufferAttribute(rnd, 1));
      herzKoerper.add(new THREE.Points(g, new THREE.ShaderMaterial({
        uniforms: { a: herzUni.a, t: uni.t, pGr: uni.pGr, schlag: herzUni.schlag, gesund: herzUni.gesund }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        vertexShader: `uniform float pGr; uniform float t; uniform float schlag; attribute float rand; varying float h; varying float r; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.);
          h = pow(.5 + .5 * sin(t * 2.5 + position.y * 200. + position.x * 90.), 6.) * .6 + schlag * .8; r = rand;
          gl_PointSize = clamp(.0013 * pGr / -mv.z, 1.5, 5.) * (1. + h * .7 + rand * .5); gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `uniform float a; uniform float gesund; varying float h; varying float r; void main(){ float d = length(gl_PointCoord - .5); if (d > .5) discard;
          vec3 kern = mix(vec3(1., .35, .3), vec3(1., .55, .32), gesund);   // innen warm, bei vielen Störungen röter
          vec3 c = mix(mix(kern, vec3(.5, .8, 1.), r), vec3(1.), h * .6);
          gl_FragColor = vec4(c, smoothstep(.5, .1, d) * (.6 + r * .6 + h * .8) * a); }`,
      })));
      // Adern: Aorta-Bogen + Lungen-Arterien oben, Herzkranz-Gefäße auf der Oberfläche
      const lp = [], zf = [];
      const linie = (punkte, id) => { for (let i = 0; i < punkte.length - 1; i++) { lp.push(...punkte[i], ...punkte[i + 1]); zf.push(id + i * 0.01, id + (i + 1) * 0.01); } };
      const bogen = (x0, y0, x1, y1, hoch, z, n = 14) => Array.from({ length: n + 1 }, (_, i) => { const k = i / n; return [(x0 + (x1 - x0) * k) * S, (y0 + (y1 - y0) * k + Math.sin(k * Math.PI) * hoch) * S, z * S]; });
      linie(bogen(0.15, 0.9, -0.9, 1.6, 1.0, 0.1), 0.1); linie(bogen(-0.15, 0.85, 0.95, 1.9, 0.5, -0.1), 0.3);
      linie(bogen(-0.5, 1.95, -0.6, 2.6, 0, 0.1, 5), 0.5); linie(bogen(-0.2, 2.05, -0.15, 2.7, 0, 0.1, 5), 0.55); linie(bogen(0.2, 1.9, 0.35, 2.6, 0, 0.1, 5), 0.6);
      for (let k = 0; k < 7; k++) {   // Kranzgefäße: Wege über die Vorderseite nach unten
        let p = herzRand[(k * 53) % herzRand.length].clone().divideScalar(S); const weg = [[p.x * S, p.y * S, p.z * S]];
        for (let i = 0; i < 9; i++) { p.y -= 0.16; p.x += (Math.random() - 0.5) * 0.25 - p.x * 0.08; const zz = Math.sqrt(Math.max(0, 1 - p.x * p.x - p.y * p.y * 0.8)) / 1.5;
          if (f(p.x, p.y, 0) > 0) break; weg.push([p.x * S, p.y * S, (zz + 0.08) * S]); }
        if (weg.length > 2) linie(weg, 0.7 + k * 0.03);
      }
      const lg = new THREE.BufferGeometry(); lg.setAttribute("position", new THREE.Float32BufferAttribute(lp, 3)); lg.setAttribute("zf", new THREE.Float32BufferAttribute(zf, 1));
      herzKoerper.add(new THREE.LineSegments(lg, new THREE.ShaderMaterial({
        uniforms: herzUni, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        vertexShader: `attribute float zf; varying float f; void main(){ f = zf; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
        fragmentShader: `uniform float a; uniform float t; uniform float schlag; varying float f;
          void main(){ float puls = pow(.5 + .5 * sin(t * 6. - f * 60.), 10.);   // Blut strömt durch die Adern
            vec3 c = mix(vec3(.55, .82, 1.), vec3(1., .45, .35), step(.68, f) * .7);
            gl_FragColor = vec4(c, (.35 + puls * .8 + schlag * .4) * a); }`,
      })));
    }
    // Anker für die Daten-Punkte: große Werte links/rechts am Rand, Prüfungen verteilt auf der Vorderseite
    function herzAnker() {
      const S = 0.032, werte = [[-1.05, 0.55], [1.05, 0.35], [-0.95, -0.1], [0.85, -0.3], [-0.45, -0.75]].map(([x, y]) => new THREE.Vector3(x * S, y * S, 0.45 * S));
      const pruef = [], min = 0.28 * S;
      for (const v of herzRand) { if (pruef.every((q) => q.distanceTo(v) > min)) pruef.push(v); if (pruef.length >= 48) break; }
      const ab = (v) => v.clone().setY(v.y - 0.008);   // Herz-Körper sitzt etwas tiefer
      return { werte: werte.map(ab), pruef: pruef.map(ab) };
    }
    const netz = new THREE.Group(); netz.position.copy(KOPF); netz.visible = false; scene.add(netz);
    const netzUni = { a: { value: 0 }, t: uni.t };
    {
      const N3 = 900, kn = [];
      for (let i = 0; i < N3; i++) { // Gehirn-Form: zwei Hälften, oben breiter
        let x, y, z; do { x = Math.random() * 2 - 1; y = Math.random() * 2 - 1; z = Math.random() * 2 - 1; } while (x * x + y * y + z * z > 1);
        kn.push(new THREE.Vector3(x * 0.075 + Math.sign(x) * 0.004, y * 0.06 + 0.01, z * 0.08));
      }
      const pos = [], zuf = [];
      for (let i = 0; i < N3; i++) {
        const nah = kn.map((k, j) => [k.distanceToSquared(kn[i]), j]).sort((a, b) => a[0] - b[0]).slice(1, 4);
        for (const [, j] of nah) if (j > i) { pos.push(kn[i].x, kn[i].y, kn[i].z, kn[j].x, kn[j].y, kn[j].z); const r = Math.random(); zuf.push(r, r); }
      }
      const lg = new THREE.BufferGeometry(); lg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); lg.setAttribute("zf", new THREE.Float32BufferAttribute(zuf, 1));
      netz.add(new THREE.LineSegments(lg, new THREE.ShaderMaterial({
        uniforms: netzUni, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        vertexShader: `attribute float zf; varying float f; varying vec3 p; void main(){ f = zf; p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
        fragmentShader: `uniform float a; uniform float t; varying float f; varying vec3 p;
          void main(){ float puls = pow(.5 + .5 * sin(t * 4. + f * 40. + p.y * 60.), 6.);
            vec3 c = mix(vec3(.35, .7, 1.), vec3(1., .6, .25), step(.78, f));
            gl_FragColor = vec4(c, (.32 + puls * .8) * a); }`,
      })));
      // Knoten: kleine Füll-Neuronen + große Daten-Neuronen (Wissen, Verbindungen, Apps) in eigener Farbe, antippbar
      const pg2 = new THREE.BufferGeometry(); pg2.setFromPoints(kn);
      const farbeA = new Float32Array(N3 * 3).fill(0.7), grossA = new Float32Array(N3).fill(1);
      pg2.setAttribute("farbe", new THREE.BufferAttribute(farbeA, 3)); pg2.setAttribute("gross", new THREE.BufferAttribute(grossA, 1));
      pg2.setAttribute("idx", new THREE.BufferAttribute(Float32Array.from({ length: N3 }, (_, i) => i), 1));
      netzUni.wahl = { value: -1 };
      netz.add(new THREE.Points(pg2, new THREE.ShaderMaterial({
        uniforms: { a: netzUni.a, t: uni.t, pGr: uni.pGr, wahl: netzUni.wahl }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        vertexShader: `uniform float pGr; uniform float t; uniform float wahl; attribute vec3 farbe; attribute float gross; attribute float idx; varying float h; varying vec3 fc; varying float dg;
          void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.);
          h = pow(.5 + .5 * sin(t * 3. + position.x * 300. + position.z * 200.), 8.);
          float gew = abs(idx - wahl) < .5 ? 2.2 : 1.;
          fc = farbe; dg = step(1.5, gross);
          gl_PointSize = clamp(.0012 * pGr / -mv.z, 1.5, 7.) * (1. + h * (1. - dg)) * gross * gew; gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `uniform float a; varying float h; varying vec3 fc; varying float dg; void main(){ float d = length(gl_PointCoord - .5); if (d > .5) discard;
          vec3 c = mix(mix(vec3(.6, .85, 1.), vec3(1.), h), fc, dg);
          float ring = dg * smoothstep(.5, .42, d) * smoothstep(.3, .38, d);
          gl_FragColor = vec4(mix(c, vec3(1.), ring * .6), (smoothstep(.5, .1, d) * mix(.55 + h, 1.1, dg) + ring) * a); }`,
      })));
      netz.userData = { kn, farbeA, grossA, pg2, daten: new Array(N3).fill(null) };
    }
    // echte Daten auf die Knoten verteilen (Wissen überall, Verbindungen linke Hälfte, Apps rechte Hälfte)
    async function kopfDatenLaden() {
      const H = window.FridayHelfer, nd = netz.userData;
      if (!H?.json || nd.geladen) return;
      nd.geladen = true;
      const hex = (f, ers) => { const c = new THREE.Color(); try { c.set(f || ers); } catch { c.set(ers); } return c; };
      const [db, ue, di, ap] = await Promise.all([H.json("/api/wissen/datenbank?limit=160").catch(() => null), H.json("/api/wissen/uebersicht").catch(() => null),
        H.json("/api/dienste").catch(() => null), H.json("/api/apps").catch(() => null)]);
      const q = ue?.quellen || {};
      const liste = [];
      for (const e of db?.eintraege || []) liste.push({ art: "wissen", bereich: 0, farbe: hex(q[e.typ]?.farbe, "#4fb8ff"),
        kicker: `${q[e.typ]?.icon || "•"} ${q[e.typ]?.name || e.typ}${e.at ? " · " + new Date(e.at).toLocaleDateString("de-DE") : ""}`, titel: e.text, text: [e.inhalt, e.info].filter(Boolean).join(" – ") });
      for (const d of di?.dienste || []) liste.push({ art: "verbindung", bereich: -1, farbe: hex(d.eingerichtet ? "#38e08c" : "#7b8794"),
        kicker: `🔌 Verbindung · ${d.eingerichtet ? "eingerichtet" : "noch nicht eingerichtet"}`, titel: `${d.emoji || ""} ${d.name}`.trim(), text: d.kurz || "" });
      for (const a of ap?.apps || []) liste.push({ art: "app", bereich: 1, farbe: hex(a.farbe, "#ffc44d"),
        kicker: `🧩 App · ${a.artText || ""}`, titel: a.name, text: a.kann || "" });
      const frei = { "-1": [], 0: [], 1: [] };
      nd.kn.forEach((k, i) => { frei[k.x < -0.02 ? -1 : k.x > 0.02 ? 1 : 0].push(i); });
      for (const b of Object.values(frei)) b.sort(() => Math.random() - 0.5);
      const zaehl = { wissen: 0, verbindung: 0, app: 0 };
      for (const d of liste) {
        const topf = d.bereich === 0 ? [frei[0], frei[-1], frei[1]].sort((x, y) => y.length - x.length)[0] : frei[d.bereich];
        const i = topf.pop(); if (i == null) continue;
        nd.daten[i] = d; nd.farbeA.set([d.farbe.r, d.farbe.g, d.farbe.b], i * 3); nd.grossA[i] = 3.4; zaehl[d.art]++;
      }
      nd.pg2.attributes.farbe.needsUpdate = nd.pg2.attributes.gross.needsUpdate = true;
      kopfUi?.zahlen(zaehl);
    }
    // Antippen im Kopf: nächster Daten-Knoten auf dem Bildschirm (bis 28 px)
    function kopfTreffer(cx, cy) {
      const nd = netz.userData, r = cv.getBoundingClientRect(), v = new THREE.Vector3();
      let best = -1, bd = 28 * 28;
      netz.updateMatrixWorld();
      nd.daten.forEach((d, i) => { if (!d) return;
        v.copy(nd.kn[i]).applyMatrix4(netz.matrixWorld).project(cam); if (v.z > 1) return;
        const dx = (v.x + 1) / 2 * r.width + r.left - cx, dy = (1 - v.y) / 2 * r.height + r.top - cy, dd = dx * dx + dy * dy;
        if (dd < bd) { bd = dd; best = i; } });
      return best;
    }

    let comp = null, bloom = null;
    if (!fluessig && THREE.EffectComposer && THREE.UnrealBloomPass) {
      comp = new THREE.EffectComposer(renderer);
      comp.addPass(new THREE.RenderPass(scene, cam));
      bloom = new THREE.UnrealBloomPass(new THREE.Vector2(256, 256), 0.55, 0.5, 0.55);
      comp.addPass(bloom);
    }

    const camBasis = new THREE.Vector3(), camZiel = new THREE.Vector3(0, 0.86, 0);
    // Auflösung passt sich an: läuft es ruckelig, rechnet die Szene mit weniger Pixeln (gl.feiner), sonst wieder schärfer
    let aufl = 1;
    function groesse() {
      const w = innerWidth, h = innerHeight, schmal = w < 600;
      const dpr = Math.max(1, Math.min(devicePixelRatio || 1, schmal ? 1.5 : 1.75) * aufl);
      renderer.setPixelRatio(dpr); renderer.setSize(w, h, false);
      if (comp) { comp.setPixelRatio(dpr); comp.setSize(w, h); }
      cam.fov = schmal ? 40 : 30; cam.aspect = w / h;
      camBasis.set(0, 0.95, schmal ? 4.6 : 4.4); cam.position.copy(camBasis); cam.lookAt(camZiel);
      cam.updateProjectionMatrix();
      uni.pGr.value = h * dpr / 2;
    }
    groesse();
    addEventListener("resize", () => { if (istAn()) groesse(); });

    const RINGFARBE = { spricht: 0x38e08c, bad: 0xff4646, warn: 0xffc44d };
    const ringZiel = new THREE.Color(0xffffff);
    let ringMisch = 0;
    const t0 = performance.now();
    let zuletzt = 0, staerke = 1, mund = 0, silbe = 0, silbeBis = 0;
    const ss = (a, b, x) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
    gl = {
      feiner(richtung) { // -1 = weniger Pixel, +1 = mehr
        const neu = Math.max(0.6, Math.min(1, aufl + richtung * 0.15));
        if (neu !== aufl) { aufl = neu; groesse(); }
      },
      kopfLaden: () => kopfDatenLaden(),
      kopfRaus() { if (!this.rausSeit) this.rausSeit = performance.now(); kopfUi?.zeigen(false); lungeUi?.zeigen(false); herzUi?.zeigen(false); weiter(); },
      herzAnker: () => herzAnker(),
      herzStatus(anteil) { herzUni.gesund.value = anteil; },
      kopfWahl(i) { netzUni.wahl.value = i; },
      kopfDrehen(dx, dy) { netz.rotation.y += dx * 0.006; netz.rotation.x = Math.max(-0.8, Math.min(0.8, netz.rotation.x + dy * 0.004)); },
      _kopfZiele() { // nur für Tests: Bildschirm-Lage der Daten-Punkte
        const nd = netz.userData, r = cv.getBoundingClientRect(), v = new THREE.Vector3(), out = []; netz.updateMatrixWorld();
        nd.daten.forEach((d, i) => { if (!d) return; v.copy(nd.kn[i]).applyMatrix4(netz.matrixWorld).project(cam);
          if (Math.abs(v.x) < 0.8 && Math.abs(v.y) < 0.6 && v.z < 1) out.push({ x: (v.x + 1) / 2 * r.width + r.left, y: (1 - v.y) / 2 * r.height + r.top, art: d.art }); });
        return out;
      },
      kopfTippen(x, y) { const i = kopfTreffer(x, y); netzUni.wahl.value = i; kopfUi?.info(i >= 0 ? netz.userData.daten[i] : null); },
      modus: "", intro: 0, // intro = Startzeit (ms) der Globus-Szene, 0 = aus
      bild(jetzt) {
        const t = (jetzt - t0) / 1000, dt = zuletzt ? Math.min(0.05, (jetzt - zuletzt) / 1000) : 0.016;
        zuletzt = jetzt;
        // Spricht = Figur leuchtet kräftiger und pulsiert leicht, hört zu = etwas heller
        const ziel = this.modus === "speaking" ? 1.25 + Math.sin(t * 9) * 0.08 : this.modus === "listening" ? 1.12 : this.modus === "thinking" ? 1 + Math.sin(t * 4) * 0.06 : 1;
        staerke += (ziel - staerke) * Math.min(1, dt * 6);
        uni.t.value = t; uni.staerke.value = staerke;
        // Mund: beim Sprechen Silben-Takt (zufällige Öffnung alle 90–220 ms), sonst zu
        if (this.modus === "speaking") {
          if (jetzt > silbeBis) { silbe = Math.random() < 0.18 ? 0.05 : 0.35 + Math.random() * 0.65; silbeBis = jetzt + 90 + Math.random() * 130; }
        } else silbe = 0;
        mund += (silbe - mund) * Math.min(1, dt * 18);
        uni.mund.value = mund;
        // Skelett in Ruhe: Arm pendelt kaum merklich, Kopf wiegt sich, beim Sprechen nickt sie leicht mit
        let armA = 0, kopfHoch = 0;
        // Szene: Hand öffnet sich → Globus/Zeichen schwebt darüber → sie schaut es an, Augen leuchten → Fenster öffnet sich daraus
        // linke Hand = Globus (Lagezentrum), rechte Hand = Markt-Tafel oder Zahnräder (Werkstatt)
        let rechtsA = 0;
        const s0 = this.festS != null ? this.festS : this.intro ? (jetzt - this.intro) / 1000 : -1; // festS nur für Test-Bilder
        const s = s0;
        let camFahrt = 0;
        if (s >= 0 && this.szene === "herz") {
          // System: Kamera fährt in die Brust → Herz schlägt (lub-dub) → System-Werte und alle Prüfungen als Punkte.
          const raus = this.rausSeit ? (jetzt - this.rausSeit) / 1000 : 0;
          const sk = Math.min(s, 2.4);
          camFahrt = ss(0.2, 1.9, sk) * (1 - ss(0, 1.3, raus));
          herz.visible = true;
          herzUni.a.value = ss(0.8, 1.6, sk) * (1 - ss(0, 0.6, raus));
          const ph = (t % 0.95) / 0.95, schlag = Math.exp(-((ph - 0.05) ** 2) / 0.0012) + 0.6 * Math.exp(-((ph - 0.24) ** 2) / 0.0015);
          herzUni.schlag.value = schlag;
          herzKoerper.scale.setScalar(1 + 0.07 * schlag);
          if (s > 2.2 && !this.aufGemeldet && !this.rausSeit) { this.aufGemeldet = true; herzUi?.zeigen(true); }
          if (this.rausSeit && raus > 1.4) { this.intro = 0; this.rausSeit = 0; this.aufGemeldet = false; herz.visible = false; camFahrt = 0; }
          this.herzPunkte = herzUi?.offen();
        } else if (s >= 0 && this.szene === "lunge") {
          // Einstellungen: Kamera fährt in die Brust → Lunge atmet → Einstellungen gehen aus der Mitte auf.
          // Fenster zu → Kamera fährt wieder heraus.
          const raus = this.rausSeit ? (jetzt - this.rausSeit) / 1000 : 0;
          const sk = Math.min(s, 2.4);
          camFahrt = ss(0.2, 1.9, sk) * (1 - ss(0, 1.3, raus));
          lunge.visible = true;
          lungeUni.a.value = ss(0.8, 1.6, sk) * (1 - ss(0, 0.6, raus));
          lunge.scale.setScalar(1 + 0.04 * Math.sin(t * 1.7));   // Atmen
          lunge.rotation.y = this.lungePunkte ? lunge.rotation.y * 0.92 : Math.sin(t * 0.35) * 0.12;   // mit Punkten ruhig, damit man gut tippen kann
          // sie bleibt in der Lunge: jeder Einstellungs-Bereich ist ein Punkt, bis Kevin einen antippt oder „Alle Einstellungen“
          if (s > 2.2 && !this.aufGemeldet && !this.rausSeit) { this.aufGemeldet = true; lungeUi?.zeigen(true); }
          if (this.rausSeit && raus > 1.4) { this.intro = 0; this.rausSeit = 0; this.aufGemeldet = false; lunge.visible = false; camFahrt = 0; }
          this.lungePunkte = lungeUi?.offen();
        } else if (s >= 0 && this.szene === "kopf") {
          // Augen leuchten kurz → Kamera fährt in den Kopf → sie bleibt drin: Nervensystem mit allen Daten zum Antippen.
          // Raus (✕/Esc/Fenster zu): Kamera fährt zurück. „Fenster öffnen“ zeigt das normale Fenster darüber.
          const raus = this.rausSeit ? (jetzt - this.rausSeit) / 1000 : 0;
          const sk = Math.min(s, 2.4);
          uni.augen.value = ss(0, 0.35, s) * (1 - ss(0.8, 1.3, s));
          camFahrt = ss(0.5, 2.3, sk) * (1 - ss(0, 1.3, raus));
          netz.visible = true;
          netzUni.a.value = ss(1.2, 2.0, sk) * (1 - ss(0, 0.6, raus));
          if (!this.ziehen) netz.rotation.y += dt * 0.05;
          if (s > 2.2 && !this.aufGemeldet && !this.rausSeit) { this.aufGemeldet = true; this.imKopf = true; kopfUi?.zeigen(true); }
          if (this.rausSeit && raus > 1.4) { this.intro = 0; this.rausSeit = 0; this.aufGemeldet = false; this.imKopf = false; uni.augen.value = 0; netz.visible = false; camFahrt = 0; netzUni.wahl.value = -1; }
        } else if (s0 >= 0) {
          const rechts = this.szene === "markt" || this.szene === "werkstatt";
          // v17.9.1 (Kevin): Beim Globus hält Friday die Hand 1,5 s länger offen, damit das Lagezentrum
          // dahinter fertig lädt – die Zeit bleibt stehen, sobald der Globus voll über der Hand schwebt.
          const s = rechts ? s0 : s0 < 1.4 ? s0 : Math.max(1.4, s0 - HAND_HALTEN);
          const handA = ss(0, 0.6, s) * (1 - ss(3.0, 3.6, s));
          const gA = ss(0.4, 1.4, s) * (1 - ss(2.9, 3.4, s));
          const groesse = 0.085 * (0.25 + 0.75 * ss(0.4, 1.4, s)) * (1 + ss(2.4, 3.2, s) * 1.6);
          uni.hand.value = rechts ? 0 : handA; uni.hand2.value = rechts ? handA : 0;
          uni.blickR.value = rechts ? -1 : 1;
          uni.augen.value = ss(1.4, 1.9, s) * (1 - ss(3.4, 4.2, s));
          uni.blick.value = ss(1.2, 1.8, s) * (1 - ss(3.4, 4.2, s));
          const bew = ss(0, 0.9, s) * (1 - ss(3.0, 4.0, s));     // Arm heben, Unterarm nach vorne, Hand flach öffnen
          if (rechts) rechtsA = bew; else armA = bew;
          kopfHoch = ss(1.1, 1.8, s) * (1 - ss(3.4, 4.2, s));     // Kopf dreht sich hin und senkt sich leicht = sie schaut es an
          const hp = rechts ? welt(handPx(92, 872, true), 0.06) : welt(handPx(532, 872), 0.06);
          const ziel = rechts ? zeichen : globus;
          globus.visible = !rechts && gA > 0.001;
          zeichen.visible = rechts && gA > 0.001;
          zMarkt.visible = this.szene === "markt"; zWerk.visible = this.szene === "werkstatt";
          ziel.scale.setScalar(rechts ? groesse * 1.05 : groesse);
          ziel.position.set(hp.x + (rechts ? -0.012 : 0.012), hp.y + 0.115 + Math.sin(t * 2) * 0.006 + ss(2.4, 3.2, s) * 0.05, 0.06);
          handPunkt.copy(rechts ? welt(handPx(90, 862, true), 0.03) : welt(handPx(530, 862), 0.03));
          if (rechts) {
            zeichen.rotation.set(0, Math.sin(t * 0.9) * 0.35, 0);
            rad1.rotation.z = t * 0.8; rad2.rotation.z = -t * 0.8 * 12 / 8 + 0.2;
            for (const m of zeichenMats) m.opacity = gA * m.userData.a;
          } else {
            globus.rotation.y = t * 0.6; globus.rotation.x = 0.35;
            gMat.opacity = gA * 0.95; gLinien.opacity = gA * 0.28; gRand.material.uniforms.a.value = gA;
          }
          const fA = ss(0.3, 0.9, s) * (1 - ss(2.2, 2.8, s));
          faden.material.opacity = fA * 0.35;
          const unten = ziel.position.clone().add(new THREE.Vector3(0, -groesse * (rechts ? 0.9 : 1), 0));
          faden.position.copy(handPunkt).add(unten).multiplyScalar(0.5);
          faden.scale.set(1, Math.max(0.001, unten.distanceTo(handPunkt)), 1);
          faden.lookAt(unten); faden.rotateX(Math.PI / 2);
          if (s > 2.6 && !this.aufGemeldet) { this.aufGemeldet = true; this.beiAuf?.(ziel.position.clone().project(cam)); }
          if (s > 4.4) { this.intro = 0; this.aufGemeldet = false; uni.hand.value = uni.hand2.value = uni.augen.value = uni.blick.value = 0; globus.visible = zeichen.visible = false; faden.material.opacity = 0; }
        }
        uni.armO.value = 0.012 * Math.sin(t * 0.7) - 0.1 * armA;
        uni.armU.value = -0.025 - 0.02 * Math.sin(t * 0.7 + 1) - 0.62 * armA;
        uni.armK.value = 1 - 0.42 * armA;
        uni.armH.value = -0.75 * armA;
        uni.kopf.value = -0.35 * kopfHoch + (this.modus === "speaking" ? 0.1 * mund : 0);
        // v18.0.1 (Kevin): Kopf dreht sich deutlich zur Hand – weiter zur Seite und zusätzlich zur Hand geneigt
        uni.kopfS.value = 2.2 * Math.sin(t * 0.33) * (1 - kopfHoch) + 13 * kopfHoch * uni.blickR.value; // zum Globus/Zeichen hin
        uni.kopfR.value = 0.16 * kopfHoch * uni.blickR.value;
        // rechter Arm gespiegelt (positive Winkel = nach außen, im Bild nach links)
        uni.rO.value = -0.012 * Math.sin(t * 0.7 + 2) + 0.1 * rechtsA;
        uni.rU.value = 0.025 + 0.02 * Math.sin(t * 0.7 + 3) + 0.62 * rechtsA;
        uni.rK.value = 1 - 0.42 * rechtsA;
        uni.rH.value = 0.75 * rechtsA;
        // Kamera: in Ruhe fest, bei der Kopf-Szene fährt sie bis in den Schädel; Figur wird dabei durchsichtig
        if (camFahrt > 0 || this.camWarBewegt) {
          const k = camFahrt * camFahrt * (3 - 2 * camFahrt);
          const imHerz = this.szene === "herz", imBauch = this.szene === "lunge" || imHerz, Z = imHerz ? HERZ : imBauch ? LUNGE : KOPF;
          cam.position.lerpVectors(camBasis, new THREE.Vector3(Z.x, Z.y + 0.005, Z.z + (imHerz ? (innerWidth < 600 ? 0.33 : 0.2) : imBauch ? 0.42 : 0.125)), k);
          cam.lookAt(new THREE.Vector3().lerpVectors(camZiel, Z, Math.min(1, k * 1.6)));
          uni.staerke.value *= 1 - ss(0.45, 0.85, camFahrt);   // Kopf verschwindet ganz, nur das Nervensystem bleibt
          funkenMat.opacity = 0.6 * (1 - ss(0.2, 0.6, camFahrt));
          this.camWarBewegt = camFahrt > 0;
        }
        punkte.rotation.y = Math.sin(t * 0.4) * 0.08;
        koerper.position.y = Math.sin(t * 1.2) * 0.008;
        striche.rotation.y = t * (this.modus === "thinking" ? 0.6 : 0.15);
        // Sockel-Kreis in der Farbe des Status-Rings (wie früher der Kreis um den Kopf)
        const rz = ringZustand.zustand, rf = RINGFARBE[rz];
        ringMisch += ((rf ? 1 : 0) - ringMisch) * Math.min(1, dt * 4);
        if (rf) ringZiel.set(rf);
        const puls = rz === "bad" || rz === "warn" ? 0.75 + 0.25 * Math.sin(t * 4) : 1;
        for (const m of sockelMats) m.color.copy(m.userData.grund).lerp(ringZiel, ringMisch * 0.9).multiplyScalar(ringMisch > 0.01 ? puls * (1 + ringMisch * 0.3) : 1);
        bogen.rotation.z = -t * 0.6;
        for (let i = 0; i < N; i++) tp[i * 3 + 1] = (tp[i * 3 + 1] + tv[i] * dt) % 2;
        tg.attributes.position.needsUpdate = true;
        if (this.herzPunkte) {
          herz.updateMatrixWorld(); cam.updateMatrixWorld();
          const r = cv.getBoundingClientRect(), v = new THREE.Vector3();
          herzUi.lage((p) => { v.copy(p).applyMatrix4(herz.matrixWorld).project(cam); return { x: (v.x + 1) / 2 * r.width + r.left, y: (1 - v.y) / 2 * r.height + r.top }; });
        }
        if (this.lungePunkte) {
          lunge.updateMatrixWorld(); cam.updateMatrixWorld();
          const r = cv.getBoundingClientRect(), v = new THREE.Vector3();
          lungeUi.lage((p) => { v.copy(p).applyMatrix4(lunge.matrixWorld).project(cam); return { x: (v.x + 1) / 2 * r.width + r.left, y: (1 - v.y) / 2 * r.height + r.top }; });
        }
        if (comp) comp.render(); else renderer.render(scene, cam);
      },
    };
    weiter();
  }

  // Pause, wenn ein Fenster offen ist (verdeckt die Startseite) oder die Seite im Hintergrund liegt
  const SZENEN = { lage: "globus", markt: "markt", werkstatt: "werkstatt", brain: "kopf", wissen: "kopf", wachstum: "kopf", cockpit: "kopf", dienste: "kopf", apps: "kopf", settings: "lunge", syscheck: "herz" };
  // Friday-System (#brain): Gehirn/Datenbank/Gedächtnis → Kopf, Übersicht/Werkzeuge (System) → Herz
  const szeneVon = (id, el) => (id === "brain" && !["gehirn", "datenbank", "gedaechtnis"].includes(el.dataset.reiter || "") ? "herz" : SZENEN[id]);
  const beobachtet = new Set();
  const sichtbar = (el) => el && !el.classList.contains("hidden") && !el.classList.contains("hg-versteckt") && !el.classList.contains("hg-auf");
  const fensterOffen = () => [...document.querySelectorAll(".sheet:not(.set-mini)")].some(sichtbar) || Object.keys(SZENEN).some((id) => sichtbar($(id)) && !$(id).classList.contains("set-mini"));
  const pausiert = () => !istAn() || document.hidden || fensterOffen();

  // Lagezentrum / Markt / Werkstatt geht auf → erst die Szene über der Hand, dann öffnet sich das Fenster daraus.
  // Gilt für alles, was diese Fenster öffnet (Sprache, Menü, Welt-Runde, Länder …), weil es am Fenster selbst hängt.
  function lageBeobachten() {
    for (const id of Object.keys(SZENEN)) {
      let szene = SZENEN[id];
      const el = $(id);
      if (!el || beobachtet.has(el)) continue;
      beobachtet.add(el);
      let warOffen = !el.classList.contains("hidden");
      new MutationObserver(() => {
        const offen = !el.classList.contains("hidden");
        if (offen && !warOffen && istAn() && gl && !gl.intro) {
          szene = szeneVon(id, el);
          kopfUi?.zeigen(false); lungeUi?.zeigen(false); herzUi?.zeigen(false);   // nie zwei Bedienungen übereinander
          el.classList.add("hg-versteckt");
          el.classList.remove("hg-auf");
          gl.szene = szene; gl.intro = performance.now(); gl.aufGemeldet = false; gl.rausSeit = 0; gl.kopfFenster = szene === "kopf" ? el : null;
          if (szene === "kopf") { gl.kopfLaden?.(); weiter(); warOffen = offen; return; }   // bleibt im Kopf, bis „Fenster öffnen“ oder ✕
          gl.herzFenster = szene === "herz" ? el : null;
          if (szene === "lunge" || szene === "herz") { weiter(); warOffen = offen; return; }   // bleibt drin, bis ein Punkt/„Fenster öffnen“   // bleibt in der Lunge, bis ein Punkt oder „Alle Einstellungen“
          gl.beiAuf = (ndc) => {
            html.style.setProperty("--hg-x", `${((ndc.x + 1) / 2 * 100).toFixed(1)}%`);
            html.style.setProperty("--hg-y", `${((1 - ndc.y) / 2 * 100).toFixed(1)}%`);
            el.classList.remove("hg-versteckt");
            el.classList.add("hg-auf");
            setTimeout(() => el.classList.remove("hg-auf"), 1100);
          };
          // Sicherheitsnetz: spätestens nach 4 s ist das Fenster sichtbar (nicht beim Kopf: dort entscheidet Kevin)
          setTimeout(() => el.classList.remove("hg-versteckt"), 4000 + (szene === "markt" || szene === "werkstatt" ? 0 : HAND_HALTEN * 1000));
          weiter();
        }
        // Einstellungen-Vorschau (klein eingeklappt): raus aus der Lunge, damit man das Dashboard sieht
        if (offen && szene === "lunge" && el.classList.contains("set-mini") && gl && gl.szene === "lunge" && gl.intro && !gl.rausSeit) gl.kopfRaus?.();
        if (!offen && warOffen) {
          el.classList.remove("hg-versteckt", "hg-auf");
          if (gl && gl.szene === szene) { if ((szene === "kopf" || szene === "lunge" || szene === "herz") && gl.intro) { gl.kopfRaus?.(); } else gl.intro = 0; }
          weiter();
        }
        warOffen = offen;
      }).observe(el, { attributes: true, attributeFilter: ["class"] });
    }
  }
  let letzteZeit = 0;
  const tempo = { stufe: 0, fps30: false, boden: 0 };
  function weiter() {
    if (laeuft || !gl || pausiert()) return;
    laeuft = true;
    // v17.8.1 flüssiger: Ziel 60 Bilder/s überall. Misst laufend; schafft das Gerät es nicht, erst Auflösung runter,
    // dann 30 Bilder/s. Läuft es wieder locker, geht es stufenweise zurück nach oben.
    let summe = 0, n = 0, vorher = 0;
    const schritt = (jetzt) => {
      if (pausiert()) { laeuft = false; return; }
      const takt = tempo.fps30 ? 33 : 0;
      if (!takt || jetzt - letzteZeit >= takt - 3) {
        if (vorher) { summe += jetzt - vorher; n++; }
        vorher = jetzt; letzteZeit = jetzt; gl.bild(jetzt);
        if (n >= 90) {
          const mittel = summe / n; summe = 0; n = 0;
          const soll = tempo.fps30 ? 34 : 17.5;
          // Stufe, die schon zu langsam war, merken (tempo.boden) – sonst springt es hin und her
          if (mittel > soll * 1.25) { tempo.boden = Math.max(tempo.boden, tempo.stufe + 1); if (tempo.stufe < 3) { tempo.stufe++; gl.feiner(-1); } else tempo.fps30 = true; }
          else if (!tempo.fps30 && mittel < soll * 1.06 && tempo.stufe > tempo.boden) { tempo.stufe--; gl.feiner(1); }
        }
      }
      requestAnimationFrame(schritt);
    };
    requestAnimationFrame(schritt);
  }

  function zustand() {
    if (!istAn()) return;
    buehneBauen();
    szeneBauen().then(weiter);
    weiter();
  }

  function start() {
    zustand();
    lageBeobachten();
    new MutationObserver(zustand).observe(html, { attributes: true, attributeFilter: ["data-design"] });
    // Fenster zu → weiterzeichnen
    new MutationObserver(() => { if (istAn()) weiter(); }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ["class"] });
    // Fenster, die erst später gebaut werden (Wachstum, Cockpit …), auch beobachten
    new MutationObserver(() => lageBeobachten()).observe(document.body, { childList: true, subtree: true });
    document.addEventListener("visibilitychange", weiter);
  }
  window.FridayHologramm = { _tempo: () => tempo, an: istAn, _bild: () => gl && gl.bild(performance.now()), _gl: () => gl };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
  else start();
})();
