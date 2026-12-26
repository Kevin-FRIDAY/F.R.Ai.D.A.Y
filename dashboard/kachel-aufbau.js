// Kachel-Aufbau (v2.1.0) nach Kevins Vorlagebild „02 Royal Purple / 04 Platinum“.
// Startseite als Kommandozentrale: links/rechts vom Kopf zwei Kennzahl-Karten, darunter eine Reihe
// „Welt live“ (Schlagzeilen, Welt-Alarm, Erdbeben; Kevins Wahl statt der Agenten), „Aktive Aufgaben“,
// „Mac System“ (CPU/RAM/SSD-Ringe + Verlauf), „Markt Überblick“ und „Uhr & Wetter“. Alles mit echten Daten:
//   /api/lage, /api/lage-alarm, /api/lage-beben, /api/tasks, /api/system/live, /api/status, /api/marktplus/uebersicht/*, #weather.
// Schalter: friday_aufbau = auto (Kacheln bei Royal Purple/Platinum, klassisch bei Neon-Orange) | klassisch | bild.
// Gesetzt wird <html data-aufbau="bild|klassisch">. Nichts vom alten Aufbau wird gelöscht, nur umgestellt.
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  const KACHEL_DESIGNS = new Set(["royal", "platinum", "kommando", "command"]); // v5.5.0: + Kommandozentrale, v7.9.0: + Command Center
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  function modus() {
    const w = get("friday_aufbau") || "auto";
    if (w === "bild" || w === "klassisch") return w;
    return KACHEL_DESIGNS.has(document.documentElement.dataset.design) ? "bild" : "klassisch";
  }
  function setzen() {
    const m = modus();
    const vorher = document.documentElement.dataset.aufbau;
    document.documentElement.dataset.aufbau = m;
    if (m === "bild" && !gebaut) { bauen(); laden(); marktLaden(); weltLaden(); }
    if (vorher !== m) window.dispatchEvent(new Event("resize")); // Kopf/Globus passen ihre Größe an
  }
  window.FridayAufbau = { setzen, modus };
  document.documentElement.dataset.aufbau = modus(); // so früh wie möglich (Karten baut start())

  // ---------- Karten bauen ----------
  const ICON = {
    agent: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="8" width="16" height="12" rx="3"/><path d="M12 4v4M9 13h.01M15 13h.01M9 17h6"/></svg>',
    schloss: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
    aufgabe: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2l8 4.5v9L12 20l-8-4.5v-9z"/><path d="M12 11l8-4.5M12 11v9M12 11L4 6.5"/></svg>',
    mac: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/></svg>',
    markt: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="M6 15l4-4 3 3 6-7"/></svg>',
    wetter: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  };
  const kopf = (ico, titel, link, ziel) => `<div class="ka-kopf"><span class="ka-ico">${ICON[ico]}</span><b>${titel}</b>${link ? `<button type="button" class="ka-link" data-ziel="${ziel}">${link} →</button>` : ""}</div>`;

  let gebaut = false;
  function bauen() {
    if (gebaut) return;
    const center = document.querySelector("#app .center");
    if (!center) return;
    gebaut = true;
    const karte = (id, cls, html) => { const d = document.createElement("div"); d.id = id; d.className = "panel ka-karte " + cls; d.innerHTML = html; return d; };
    const vorQuick = center.querySelector(".quick");
    const neu = [
      karte("ka-top", "ka-topkarte", `<div class="ka-top-kopf"><span class="ka-live"><i></i>Welt live</span><small id="ka-top-art">Wichtigste Meldung</small></div><div class="ka-top-innen" id="ka-top-innen"><span class="muted">Lade Weltlage …</span></div>`),
      karte("ka-privat", "ka-zahl", `<div class="ka-zahl-oben"><span class="ka-ico ka-ico-gross">${ICON.schloss}</span><span><b id="ka-pr-titel">Gesichert</b><small id="ka-pr-txt">Daten auf deinem Mac</small></span></div><div class="ka-balken" id="ka-pr-balken"></div>`),
      karte("ka-welt", "ka-modelle", `<div class="ka-modell-reihe" id="ka-welt-reihe"><span class="muted">Lade Schlagzeilen, Welt-Alarm und Erdbeben …</span></div>`),
      karte("ka-aufgaben", "ka-liste", kopf("aufgabe", "Aktive Aufgaben", "Alle anzeigen", "aufgaben") + `<ul class="ka-aufg" id="ka-aufg-liste"><li class="muted">Lade …</li></ul>`),
      karte("ka-mac", "ka-system", kopf("mac", "Mac System", "Alle Details", "system") + `<div class="ka-ringe" id="ka-ringe"></div><svg class="ka-spark ka-spark-breit" id="ka-mac-spark" viewBox="0 0 240 40" preserveAspectRatio="none"></svg>`),
      karte("ka-markt", "ka-marktkarte", kopf("markt", "Markt Überblick", "Live", "markt") + `<div class="ka-markt-innen"><table class="ka-kurse" id="ka-kurse"><tr><td class="muted">Lade Kurse …</td></tr></table><svg class="ka-spark ka-spark-markt" id="ka-markt-spark" viewBox="0 0 160 70" preserveAspectRatio="none"></svg></div>`),
      karte("ka-wetter", "ka-wetterkarte", kopf("wetter", "Uhr &amp; Wetter") + `<div class="ka-uhr" id="ka-uhr">--:--</div><div class="ka-datum" id="ka-datum"></div><div class="ka-wetter-innen" id="ka-wetter-innen"></div>`),
    ];
    neu.forEach((n) => center.insertBefore(n, vorQuick || null));
    center.addEventListener("click", (e) => {
      const l = e.target.closest(".ka-link");
      if (l) {
        const ziel = { aufgaben: '[data-nav="aufgaben"]', system: '[data-nav="system"]', markt: "#markt-open" }[l.dataset.ziel];
        document.querySelector(ziel)?.click();
        return;
      }
      const k = e.target.closest("[data-welt]");
      if (k) weltOeffnen(k.dataset.welt, k.dataset.land);
    });
    setInterval(uhr, 1000); uhr();
  }

  // ---------- Daten ----------
  const api = async (p) => { const f = window.Friday?.api; if (!f) throw new Error("noch nicht angemeldet"); const r = await f(p); return r.json(); };
  function spark(svg, werte, { w = 120, h = 36, fuellen = true } = {}) {
    if (!svg) return;
    const v = werte.filter((x) => Number.isFinite(x));
    if (v.length < 2) { svg.innerHTML = ""; return; }
    const min = Math.min(...v), max = Math.max(...v), sp = max - min || 1;
    const pkt = v.map((x, i) => `${(i / (v.length - 1)) * w},${h - 3 - ((x - min) / sp) * (h - 6)}`);
    svg.innerHTML = (fuellen ? `<polygon class="ka-flaeche" points="0,${h} ${pkt.join(" ")} ${w},${h}"/>` : "") + `<polyline class="ka-linie" points="${pkt.join(" ")}"/>`;
  }
  function ring(name, prozent, extra = "") {
    const p = Math.max(0, Math.min(100, Math.round(prozent || 0)));
    const u = 2 * Math.PI * 22;
    return `<div class="ka-ring ka-ring-${name.toLowerCase()}"><svg viewBox="0 0 54 54"><circle class="ka-r-bg" cx="27" cy="27" r="22"/><circle class="ka-r-wert" cx="27" cy="27" r="22" stroke-dasharray="${(u * p) / 100} ${u}"/></svg><span><small>${name}</small><b>${p}%</b>${extra}</span></div>`;
  }

  // ---------- Welt live ----------
  const TYP = { EQ: ["〰️", "Erdbeben"], TC: ["🌀", "Wirbelsturm"], FL: ["🌊", "Flut"], VO: ["🌋", "Vulkan"], WF: ["🔥", "Waldbrand"], DR: ["☀️", "Dürre"] };
  const STUFE = { Red: "Rot", Orange: "Orange", Green: "Grün" };
  function weltOeffnen(art, land) {
    const L = window.FridayLage;
    if (!L) return;
    if (art === "land" && land) { L.showCountry(land); return; }
    L.open();
    if (art === "alarm") setTimeout(() => $("lage-alarm-btn")?.click(), 400);
  }
  const vor = (iso) => { const t = Date.parse(iso || ""); if (!Number.isFinite(t)) return ""; const m = Math.round((Date.now() - t) / 60000); return m < 60 ? `vor ${Math.max(1, m)} Min.` : m < 1440 ? `vor ${Math.round(m / 60)} Std.` : `vor ${Math.round(m / 1440)} T.`; };
  const kachel = (art, land, ico, titel, unter, kl = "") => `<button type="button" class="ka-modell ka-welt-k ${kl}" data-welt="${art}"${land ? ` data-land="${esc(land)}"` : ""} title="${esc(titel)}">
      <span class="ka-emoji">${ico}</span><b>${esc(titel)}</b><small>${unter}</small></button>`;
  async function welt() {
    const [lage, alarm, beben] = await Promise.all([
      api("/api/lage").catch(() => null), api("/api/lage-alarm").catch(() => null), api("/api/lage-beben").catch(() => null),
    ]);
    const rang = { schlecht: 0, gemischt: 1, gut: 2 };
    const zeilen = (lage?.laender || []).filter((c) => c.top)
      .sort((a, b) => (rang[a.bewertung] ?? 1) - (rang[b.bewertung] ?? 1) || (b.meldungen || 0) - (a.meldungen || 0));
    const ereignisse = alarm?.ereignisse || [];
    const bebenListe = Array.isArray(beben) ? beben : [];

    // Linke Karte: wichtigste Meldung (größte Katastrophe mit Karte, sonst die Top-Schlagzeile)
    const top = $("ka-top-innen");
    const e0 = alarm?.ruhig ? null : ereignisse[0]; // ruhige Lage: lieber die Top-Schlagzeile
    if (e0) {
      const [ico, art] = TYP[e0.typ] || ["⚠️", "Ereignis"];
      $("ka-top-art").textContent = `Welt-Alarm · ${STUFE[e0.stufe] || e0.stufe || ""}`;
      top.innerHTML = `${e0.bild ? `<img class="ka-top-bild" src="${e0.bild}" alt="">` : `<span class="ka-top-ico">${ico}</span>`}
        <div class="ka-top-txt"><b>${esc(e0.titel || e0.name || art)}</b><small>${esc([e0.laender, e0.menschen ? `${Number(e0.menschen).toLocaleString("de-DE")} Menschen betroffen` : "", vor(e0.von)].filter(Boolean).join(" · "))}</small></div>`;
      top.dataset.welt = "alarm"; delete top.dataset.land;
    } else if (zeilen[0]) {
      $("ka-top-art").textContent = `Schlagzeile · ${zeilen[0].name}`;
      top.innerHTML = `<span class="ka-top-ico">📰</span><div class="ka-top-txt"><b>${esc(zeilen[0].top)}</b><small>${esc(zeilen[0].name)} · ${zeilen[0].meldungen} Meldungen</small></div>`;
      top.dataset.welt = "land"; top.dataset.land = zeilen[0].id;
    } else {
      $("ka-top-art").textContent = "Wichtigste Meldung";
      top.innerHTML = leer("🛰️", "Weltdaten gerade nicht erreichbar");
      top.dataset.welt = "lage";
    }

    // Reihe: 2 Schlagzeilen, 2 Welt-Alarme, 2 Erdbeben (fehlt etwas, füllen die anderen auf)
    const k = {
      zeile: zeilen.slice(0, 6).map((c) => kachel("land", c.id, "📰", c.top, `<i class="ka-punkt ka-p-${c.bewertung || "gemischt"}"></i>${esc(c.name)}`)),
      alarm: ereignisse.slice(e0 ? 1 : 0, 6).map((e) => { const [ico, art] = TYP[e.typ] || ["⚠️", "Ereignis"]; return kachel("alarm", "", ico, e.titel || e.name || art, `<i class="ka-punkt ka-p-${(e.stufe || "").toLowerCase()}"></i>${esc(art)} · ${esc(STUFE[e.stufe] || e.stufe || "")}`, "ka-alarm"); }),
      beben: bebenListe.slice(0, 6).map((q) => kachel("lage", "", "〰️", q.ort || "Erdbeben", `<i class="ka-punkt ka-p-beben"></i>M ${Number(q.staerke).toFixed(1)} · ${vor(q.zeit)}`)),
    };
    const reihe = [...k.zeile.splice(0, 2), ...k.alarm.splice(0, 2), ...k.beben.splice(0, 2)];
    for (const rest of [k.zeile, k.alarm, k.beben]) while (reihe.length < 6 && rest.length) reihe.push(rest.shift());
    $("ka-welt-reihe").innerHTML = reihe.length ? reihe.join("") : leer("🌐", "Schlagzeilen, Welt-Alarm und Erdbeben gerade nicht erreichbar");
  }
  // v14.1.0: einheitlicher Leer-Zustand (Symbol + Satz + „neuer Versuch“) statt nacktem Text, der auf dem iPhone Wort für Wort umbrach
  function leer(ico, txt) { return `<div class="ka-ruhe"><span class="ka-ruhe-ico" aria-hidden="true">${ico}</span><span class="ka-ruhe-txt"><b>${esc(txt)}</b><small>Neuer Versuch in ein paar Minuten</small></span></div>`; }
  async function aufgaben() {
    const t = await api("/api/tasks");
    const offen = (Array.isArray(t) ? t : []).filter((x) => !x.done);
    const ul = $("ka-aufg-liste");
    if (!offen.length) { ul.innerHTML = '<li class="muted ka-leer">Keine offenen Aufgaben. Sag z. B. „Friday, neue Aufgabe …“</li>'; return; }
    ul.innerHTML = offen.slice(0, 4).map((x) => {
      const p = x.grossauftrag?.prozent ?? x.grossauftrag?.fortschritt;
      const pr = Number.isFinite(p) ? Math.round(p) : null;
      return `<li><span class="ka-check"></span><span class="ka-aufg-txt">${esc(x.text)}</span>${pr !== null ? `<i class="ka-fort"><i style="width:${pr}%"></i></i><small>${pr}%</small>` : ""}</li>`;
    }).join("");
  }
  async function system() {
    const s = await api("/api/system/live");
    $("ka-ringe").innerHTML = ring("CPU", s.cpu?.prozent) + ring("RAM", s.ram?.prozent) + ring("SSD", s.platte?.prozent) +
      ring("FRIDAY", Math.min(100, ((s.friday?.ramMB || 0) / 1024) * 100), `<em>${Math.round(s.friday?.ramMB || 0)} MB</em>`);
    const v = (s.verlauf || []).map((x) => x.cpu);
    spark($("ka-mac-spark"), v, { w: 240, h: 40 });
    window.dispatchEvent(new CustomEvent("friday-system-live", { detail: s })); // v5.5.0: Diagnose + Netzwerk (kommando.js), nach dem Neuzeichnen der Ringe
    // Balken für „Gesichert“: Arbeitsspeicher-Verlauf
    const rv = (s.verlauf || []).slice(-24).map((x) => x.ram + x.cpu / 4);
    const rmin = Math.min(...rv), rmax = Math.max(...rv), rsp = rmax - rmin || 1;
    $("ka-pr-balken").innerHTML = rv.map((x) => `<i style="height:${Math.round(20 + 80 * (x - rmin) / rsp)}%"></i>`).join("");
  }
  async function status() {
    const s = await api("/api/status");
    window.dispatchEvent(new CustomEvent("friday-status", { detail: s }));
    const n = s.sicherung?.anzahl || 0;
    const letzte = s.sicherung?.letzte;
    $("ka-pr-titel").textContent = n ? "Gesichert" : "Lokal & privat";
    $("ka-pr-txt").textContent = letzte ? `Letzte Sicherung ${window.Friday?.relTime ? window.Friday.relTime(letzte) : new Date(letzte).toLocaleDateString("de-DE")}` : "Daten bleiben auf deinem Mac";
  }
  async function markt() {
    const gruppen = await Promise.all(["indizes", "aktien", "krypto"].map((g) => api(`/api/marktplus/uebersicht/${g}`).catch(() => null)));
    const alle = gruppen.flatMap((g) => g?.maerkte || []);
    const wahl = ["^GDAXI", "^GSPC", "AAPL", "BTC-USD"].map((s) => alle.find((m) => m.symbol === s)).filter(Boolean);
    const zeilen = (wahl.length ? wahl : alle.slice(0, 4));
    const tab = $("ka-kurse");
    if (!zeilen.length || zeilen.every((m) => m.jetzt == null)) { tab.innerHTML = `<tr><td colspan="4">${leer("📈", "Kurse gerade nicht erreichbar")}</td></tr>`; spark($("ka-markt-spark"), []); return; }
    const zahl = (x) => x == null ? "–" : Number(x).toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    tab.innerHTML = zeilen.map((m) => {
      const v = m.veraenderung;
      const kl = v == null ? "" : v >= 0 ? "ka-plus" : "ka-minus";
      return `<tr><td>${esc(m.name.replace(/ ?\(.*\)$/, ""))}</td><td class="ka-r">${zahl(m.jetzt)}</td><td class="ka-r ${kl}">${v == null ? "" : (v >= 0 ? "+" : "") + zahl(v) + "%"}</td></tr>`;
    }).join("");
    spark($("ka-markt-spark"), (zeilen.find((m) => (m.spark || []).length > 2)?.spark || []), { w: 160, h: 70 });
  }
  function uhr() {
    if (document.documentElement.dataset.aufbau !== "bild") return;
    const c = $("clock"), d = $("date"), w = $("weather");
    if (c && $("ka-uhr")) $("ka-uhr").textContent = c.textContent;
    if (d && $("ka-datum")) $("ka-datum").textContent = d.textContent;
    const ziel = $("ka-wetter-innen");
    if (w && ziel && ziel.dataset.quelle !== w.innerHTML) { ziel.innerHTML = w.innerHTML; ziel.dataset.quelle = w.innerHTML; }
  }

  let ladeTimer = null;
  async function laden() {
    clearTimeout(ladeTimer);
    if (document.documentElement.dataset.aufbau !== "bild" || !gebaut) return;
    if (!document.hidden && window.Friday?.api) {
      await Promise.allSettled([aufgaben(), system(), status()]);
    }
    ladeTimer = setTimeout(laden, 15000);
  }
  let weltTimer = null;
  async function weltLaden() {
    clearTimeout(weltTimer);
    if (document.documentElement.dataset.aufbau === "bild" && gebaut && window.Friday?.api && !document.hidden) await welt().catch(() => {});
    weltTimer = setTimeout(weltLaden, 180000);
  }
  let marktTimer = null;
  async function marktLaden() {
    clearTimeout(marktTimer);
    if (document.documentElement.dataset.aufbau === "bild" && gebaut && window.Friday?.api && !document.hidden) await markt().catch(() => {});
    marktTimer = setTimeout(marktLaden, 120000);
  }

  function start() {
    if (modus() === "bild") { bauen(); setTimeout(laden, 800); setTimeout(marktLaden, 1500); setTimeout(weltLaden, 1100); }
    setzen();
    window.addEventListener("friday-settings", () => { const vor = document.documentElement.dataset.aufbau; setzen(); if (vor !== "bild" && modus() === "bild") { laden(); marktLaden(); weltLaden(); } });
    document.addEventListener("visibilitychange", () => { if (!document.hidden) laden(); });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
