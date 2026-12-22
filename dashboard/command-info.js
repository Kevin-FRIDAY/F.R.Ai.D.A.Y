// Design „Command Center“ (v7.9.0): Alles anklickbar (Kevins Wunsch vom 20.12.: „mach, dass alles anklickbar ist,
// mit Infos, die sich im Fenster öffnen“).
// Ein gemeinsames Info-Fenster (#cc-info) zeigt zu jeder Kachel und Zeile die echten Daten dahinter:
//   • Wetter (Kopfleiste, Wetter-Kachel, Lagezentrum): jetzt + Vorhersage aus /api/weather
//   • Module (Startseite): Zustand des Bausteins + Knopf zum passenden Fenster
//   • Echtzeit-Lage (Lagezentrum): Welt-Alarm-Ereignis bzw. Erdbeben mit Ort, Zeit, Stärke + „Auf dem Globus zeigen“
// Kurse (Markt, Lagezentrum) öffnen das Kurs-Fenster (FridayKurs), System-Werte die System-Zentrale.
// Nur echte Daten: Fehlt etwas, steht dort „nicht erreichbar“. Nur in diesem Design aktiv.
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const aktiv = () => document.documentElement.dataset.design === "command";
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const api = async (p) => { const f = window.Friday?.api; if (!f) throw new Error("noch nicht angemeldet"); const r = await f(p); return r.json(); };
  const zahl = (n, st = 1) => (Number.isFinite(Number(n)) ? Number(n).toLocaleString("de-DE", { maximumFractionDigits: st }) : "–");
  const vor = (iso) => { const t = Date.parse(iso || ""); if (!Number.isFinite(t)) return ""; const m = Math.round((Date.now() - t) / 60000); return m < 60 ? `vor ${Math.max(1, m)} Min.` : m < 1440 ? `vor ${Math.round(m / 60)} Std.` : `vor ${Math.round(m / 1440)} Tg.`; };
  const zeit = (iso) => { const d = new Date(iso || ""); return Number.isFinite(d.getTime()) ? d.toLocaleString("de-DE", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : ""; };
  const httpsUrl = (u) => (/^https:\/\/[^\s'"<>\\]+$/.test(String(u || "")) ? String(u) : "");

  // ---------- Das Fenster ----------
  let w = null;
  let aktionen = [];
  function fenster() {
    if (w) return w;
    const sheet = document.createElement("section");
    sheet.id = "cc-info"; sheet.className = "sheet hidden"; sheet.setAttribute("aria-label", "Info");
    sheet.innerHTML = `<div class="panel sheet-box cci-box" lang="de" role="dialog" aria-modal="true" aria-labelledby="cc-info-titel">
      <header class="sheet-top"><h2 id="cc-info-titel">Info</h2><button type="button" id="cc-info-x" class="ghost small" aria-label="Schließen">✕</button></header>
      <div class="cci-inhalt" id="cc-info-inhalt"></div>
      <div class="cci-knoepfe" id="cc-info-knoepfe"></div></div>`;
    (document.getElementById("app") || document.body).appendChild(sheet);
    const zu = () => sheet.classList.add("hidden");
    $("cc-info-x").addEventListener("click", zu);
    sheet.addEventListener("click", (e) => {
      if (e.target === sheet) { zu(); return; }
      const b = e.target.closest("[data-cci]");
      if (b) { const fn = aktionen[Number(b.dataset.cci)]; if (fn) { zu(); fn(); } return; }
      const k = e.target.closest("[data-kurs]");
      if (k) { zu(); window.FridayKurs?.open(k.dataset.kurs); }
    });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !sheet.classList.contains("hidden")) zu(); });
    w = { sheet, zu };
    return w;
  }
  function zeige(titel, html, knoepfe = []) {
    const f = fenster();
    $("cc-info-titel").textContent = titel;
    $("cc-info-inhalt").innerHTML = html;
    aktionen = knoepfe.map((k) => k[1]);
    $("cc-info-knoepfe").innerHTML = knoepfe.map((k, i) => `<button type="button" class="hf-btn cci-btn" data-cci="${i}">${esc(k[0])}</button>`).join("");
    f.sheet.classList.remove("hidden");
    $("cc-info-x").focus({ preventScroll: true });
  }
  const laden = (titel) => zeige(titel, '<p class="cci-leer">Lade …</p>');
  const offen = () => w && !w.sheet.classList.contains("hidden");
  const werte = (paare) => `<dl class="cci-werte">${paare.filter((p) => p[1] != null && p[1] !== "").map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>`;
  const klick = (sel) => document.querySelector(sel)?.click();

  // ---------- Wetter ----------
  const TAG = (iso) => { const d = new Date(`${iso}T12:00:00`); return Number.isFinite(d.getTime()) ? d.toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "short" }) : iso; };
  async function wetter() {
    laden("Wetter");
    const d = await api("/api/weather").catch(() => null);
    if (!offen()) return;
    const j = d?.jetzt;
    if (!j) { zeige("Wetter", '<p class="cci-leer">Wetter gerade nicht erreichbar.</p>'); return; }
    const tage = (d.tage || []).map((t) => `<tr><td>${esc(TAG(t.tag))}</td><td>${esc(t.wetter || "")}</td><td class="cci-r">${esc(zahl(t.min, 0))}° / <b>${esc(zahl(t.max, 0))}°</b></td><td class="cci-r">${t.regen_prozent != null ? `${esc(zahl(t.regen_prozent, 0))} % Regen` : ""}</td></tr>`).join("");
    zeige(`Wetter · ${d.ort || ""}`, `<div class="cci-gross"><b>${esc(zahl(j.temperatur, 0))} °C</b><span>${esc(j.wetter || "")}</span></div>
      ${werte([["Gefühlt", j.gefuehlt != null ? `${zahl(j.gefuehlt, 0)} °C` : null], ["Luftfeuchte", j.luftfeuchte != null ? `${zahl(j.luftfeuchte, 0)} %` : null], ["Wind", j.wind_kmh != null ? `${zahl(j.wind_kmh, 0)} km/h` : null]])}
      ${tage ? `<h3>Vorhersage</h3><table class="cci-tabelle">${tage}</table>` : ""}
      ${d.hinweis ? `<p class="cci-klein">${esc(d.hinweis)}</p>` : ""}<p class="cci-klein">Quelle: Open-Meteo</p>`,
    [["Friday sagt mir das Wetter", () => window.Friday?.send?.("Wie wird das Wetter?")]]);
  }

  // ---------- Module der Startseite ----------
  async function modul(name) {
    const s = window.__ccLetzterStatus || {};
    const lageBtn = ["Lagezentrum öffnen", () => window.FridayCommand?.oeffne("lage")];
    switch (name) {
      case "Friday-Kern": {
        const min = Math.round((s.uptime || 0) / 60);
        zeige("Friday-Kern", `<p>Der Kern ist Fridays Server auf deinem Mac. Er beantwortet deine Fragen, holt die Daten und steuert alles.</p>
          ${werte([["Zustand", "Aktiv"], ["Version", s.version || "–"], ["Läuft seit", min >= 60 ? `${Math.floor(min / 60)} Std. ${min % 60} Min.` : `${min} Min.`]])}`,
        [["System-Check starten", () => window.FridayCommand?.oeffne("check")], ["System-Zentrale", () => klick('[data-nav="system"]')]]);
        break;
      }
      case "Mac-Agent": {
        const an = Boolean(s.agent?.online);
        zeige("Mac-Agent", `<p>Der Mac-Agent ist Fridays Hand am Mac: Er öffnet Apps, liest CPU, RAM und Speicher und führt Befehle aus.</p>
          ${werte([["Zustand", an ? "Verbunden" : "Getrennt"]])}
          ${an ? "" : '<p class="cci-klein">Getrennt heißt: Friday läuft, kann aber gerade nichts am Mac steuern. Ein Neustart von Friday am Mac verbindet ihn meist wieder.</p>'}`,
        [["System-Check starten", () => window.FridayCommand?.oeffne("check")]]);
        break;
      }
      case "Lagezentrum": {
        laden("Lagezentrum");
        const l = await api("/api/lage").catch(() => null);
        if (!offen()) return;
        if (!l) { zeige("Lagezentrum", '<p class="cci-leer">Weltdaten gerade nicht erreichbar.</p>', [lageBtn]); return; }
        const rang = { schlecht: 0, gemischt: 1, gut: 2 };
        const top = (l.laender || []).filter((c) => c.top).sort((a, b) => (rang[a.bewertung] ?? 1) - (rang[b.bewertung] ?? 1) || (b.meldungen || 0) - (a.meldungen || 0)).slice(0, 6);
        zeige("Lagezentrum", `${werte([["Länder geladen", `${l.geladen || 0} von ${l.gesamt || 0}`], ["Stand", l.stand ? `${zeit(l.stand)} (${vor(l.stand)})` : null]])}
          ${top.length ? `<h3>Wichtigste Schlagzeilen</h3><ul class="cci-liste">${top.map((c) => `<li><button type="button" data-cci-land="${esc(c.id)}"><i class="cci-p" data-b="${esc(c.bewertung || "gemischt")}"></i><span><b>${esc(c.top)}</b><small>${esc(c.name)} · ${esc(c.meldungen || 0)} Meldungen</small></span></button></li>`).join("")}</ul>` : ""}`,
        [lageBtn]);
        break;
      }
      case "Markt-Daten": {
        laden("Markt-Daten");
        const [ind, kry] = await Promise.all([api("/api/marktplus/uebersicht/indizes").catch(() => null), api("/api/marktplus/uebersicht/krypto").catch(() => null)]);
        if (!offen()) return;
        const reihen = [...(ind?.maerkte || []), ...(kry?.maerkte || [])].filter((m) => m && m.jetzt != null);
        zeige("Markt-Daten", reihen.length
          ? `<p>Live-Kurse (öffentliche Börsendaten, leicht verzögert). Tippe auf einen Kurs für Verlauf und Infos.</p>${kursTabelle(reihen)}`
          : '<p class="cci-leer">Kurse gerade nicht erreichbar.</p>',
        [["Markt öffnen", () => window.FridayCommand?.oeffne("markt")]]);
        break;
      }
      case "Telegram":
        zeige("Telegram", `<p>Über Telegram schreibt dir Friday unterwegs (z. B. Erinnerungen und Alarme) und du kannst ihr dort schreiben.</p>
          ${werte([["Zustand", s.telegram ? "Aktiv" : "Aus"]])}
          ${s.telegram ? "" : '<p class="cci-klein">Zum Einrichten am Mac „Telegram einrichten.command“ im Friday-Ordner öffnen.</p>'}`,
        [["Verbindungen öffnen", () => klick("#verbindungen-open")]]);
        break;
      case "Sicherung":
        zeige("Sicherung", `<p>Friday sichert sich jeden Tag und vor jedem Update selbst (Ordner Friday-Backups auf deinem Mac).</p>
          ${werte([["Sicherungen", String(s.sicherung?.anzahl ?? 0)], ["Letzte", s.sicherung?.letzte ? `${zeit(s.sicherung.letzte)} (${vor(s.sicherung.letzte)})` : "noch keine"]])}`,
        [["Sicherungen ansehen", () => { const p = $("panel-backup"); if (p) { p.scrollIntoView({ behavior: "smooth", block: "center" }); p.querySelector("button")?.focus(); } }]]);
        break;
    }
  }
  function kursTabelle(reihen) {
    return `<table class="cci-tabelle cci-kurse">${reihen.map((m) => {
      const v = Number(m.veraenderung);
      const kl = !Number.isFinite(v) ? "" : v >= 0 ? "plus" : "minus";
      return `<tr data-kurs="${esc(m.symbol)}" tabindex="0"><td>${esc(m.name)}</td><td class="cci-r">${esc(zahl(m.jetzt, 2))}</td><td class="cci-r ${kl}">${Number.isFinite(v) ? `${v >= 0 ? "▲ +" : "▼ "}${esc(zahl(v, 2))} %` : "–"}</td></tr>`;
    }).join("")}</table>`;
  }

  // ---------- Lagezentrum: Echtzeit-Lage ----------
  const TYP = { EQ: "Erdbeben", TC: "Wirbelsturm", FL: "Überschwemmung", VO: "Vulkan", WF: "Waldbrand", DR: "Dürre" };
  const STUFE = { Red: "Rot (sehr ernst)", Orange: "Orange (ernst)", Green: "Grün (gering)" };
  const aufGlobus = (lon, lat) => (Number.isFinite(lon) && Number.isFinite(lat) && window.FridayGlobus?.zu
    ? [["Auf dem Globus zeigen", () => { window.FridayGlobus.zu(lon, lat, 4); }]] : []);
  async function ereignis(nr) {
    laden("Welt-Alarm");
    const a = await api("/api/lage-alarm").catch(() => null);
    if (!offen()) return;
    const e = a?.ereignisse?.[nr];
    if (!e) { zeige("Welt-Alarm", '<p class="cci-leer">Dieses Ereignis ist gerade nicht mehr in der Liste.</p>'); return; }
    const bild = httpsUrl(e.bild), bericht = httpsUrl(e.bericht);
    zeige(e.titel || e.name || TYP[e.typ] || "Ereignis", `${bild ? `<img class="cci-bild" src="${esc(bild)}" alt="">` : ""}
      ${werte([["Art", TYP[e.typ] || e.typ], ["Warnstufe", STUFE[e.stufe] || e.stufe], ["Länder", e.laender], ["Seit", e.von ? `${zeit(e.von)} (${vor(e.von)})` : null],
        ["Betroffen", e.menschen ? `${Number(e.menschen).toLocaleString("de-DE")} Menschen` : null], ["Stärke", e.text || (e.wert ? `${e.wert} ${e.einheit || ""}` : null)]])}
      ${e.beschreibung && e.beschreibung !== e.titel ? `<p>${esc(e.beschreibung)}</p>` : ""}
      ${bericht ? `<p class="cci-klein"><a href="${esc(bericht)}" target="_blank" rel="noopener noreferrer">Ganzer Bericht bei GDACS ↗</a></p>` : '<p class="cci-klein">Quelle: GDACS (UN/EU-Katastrophenwarnung)</p>'}`,
    [...aufGlobus(Number(e.lon), Number(e.lat)), ["Welt-Alarm öffnen", () => klick("#lage-alarm-btn")]]);
  }
  async function beben(nr = 0) {
    laden("Erdbeben");
    const b = await api("/api/lage-beben").catch(() => null);
    if (!offen()) return;
    const liste = Array.isArray(b) ? b : [];
    // v9.5.0: gleiche Reihenfolge wie im Lagezentrum (stärkste zuerst), nr = welche Zeile angetippt wurde
    const q = liste.filter((x) => Number.isFinite(Number(x.staerke))).sort((a, c) => c.staerke - a.staerke)[nr] || liste[0];
    if (!q) { zeige("Erdbeben", '<p class="cci-leer">Erdbeben-Daten gerade nicht erreichbar.</p>'); return; }
    zeige(`Erdbeben M ${zahl(q.staerke, 1)}`, `${werte([["Ort", q.ort], ["Zeit", q.zeit ? `${zeit(q.zeit)} (${vor(q.zeit)})` : null], ["Stärke", `Magnitude ${zahl(q.staerke, 1)}`],
        ["Position", Number.isFinite(q.lat) ? `${zahl(q.lat, 2)}°, ${zahl(q.lon, 2)}°` : null]])}
      <h3>Stärkste Beben der letzten 24 Std. (${liste.length})</h3>
      <table class="cci-tabelle">${liste.slice(0, 10).map((x) => `<tr><td><b>M ${esc(zahl(x.staerke, 1))}</b></td><td>${esc(x.ort || "")}</td><td class="cci-r">${esc(vor(x.zeit))}</td></tr>`).join("")}</table>
      <p class="cci-klein">Quelle: USGS (US-Erdbebendienst), ab Stärke 2,5</p>`,
    aufGlobus(Number(q.lon), Number(q.lat)));
  }

  // ---------- Klicks verteilen ----------
  document.addEventListener("click", (e) => {
    if (!aktiv()) return;
    const t = e.target;
    // im Info-Fenster: Land antippen
    const land = t.closest("[data-cci-land]");
    if (land) { w?.zu(); window.FridayLage?.showCountry?.(land.dataset.cciLand); return; }
    if (t.closest("#cc-info")) return;
    // Kopfleiste
    if (t.closest("#cc-wetter")) { e.stopImmediatePropagation(); wetter(); return; }
    if (t.closest("#cc-kopf .cc-wert")) { klick('[data-nav="system"]'); return; }
    if (t.closest("#cc-status")) { window.FridayCommand?.oeffne("check"); return; }
    // Startseite: Kacheln
    const mod = t.closest("#cc-mod-liste li[data-modul]");
    if (mod) { modul(mod.dataset.modul); return; }
    if (t.closest("#ka-wetter, #weather") && !t.closest("button, a, input, select")) { wetter(); return; }
    if (t.closest("#ka-mac") && !t.closest(".ka-link")) { klick('[data-nav="system"]'); return; }
    // Lagezentrum
    const ev = t.closest("#ccl-echt li[data-ev]");
    if (ev) { if (ev.dataset.ev.startsWith("beben")) beben(Number(ev.dataset.ev.slice(6)) || 0); else ereignis(Number(ev.dataset.ev)); return; }
    const kurs = t.closest("#ccl-markt tr[data-kurs]");
    if (kurs) { window.FridayKurs?.open(kurs.dataset.kurs); return; }
    if (t.closest("#ccl-wetter")) { wetter(); return; }
    if (t.closest("#ccl-sys")) { klick('[data-nav="system"]'); return; }
    if (t.closest("#ccl-auf li")) { window.FridayCommand?.oeffne("aufgaben"); return; }
    // Markt: Bewegungen, Überblick, Kennzahlen → Kurs-Fenster
    const mk = t.closest("#ccm-beweg [data-sym], #ccm-ueber [data-sym], .ccm-info[data-sym]");
    if (mk) { e.stopPropagation(); window.FridayKurs?.open(mk.dataset.sym); return; }
  }, true);
  // Tastatur: Zeilen mit tabindex per Enter öffnen
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || !aktiv()) return;
    const z = e.target.closest?.("#cc-mod-liste li[data-modul], #ccl-echt li[data-ev], #ccl-markt tr[data-kurs], #cc-info tr[data-kurs]");
    if (z) { e.preventDefault(); z.click(); }
  });

  window.FridayCCInfo = { zeige, wetter, modul, ereignis, beben };
})();
