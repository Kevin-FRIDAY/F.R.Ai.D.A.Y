// Silvester-Modus (v18.7.0, Kevin 31.12.2026): „Friday zählt um Mitternacht laut runter, mit Feuerwerk auf dem Globus
// über den Zeitzonen, in denen gerade das neue Jahr anfängt.“
// - Countdown: eine Minute vorher eine Ansage, die letzten 10 Sekunden laut mitzählen, um 0:00 „Frohes neues Jahr“.
//   Das ist der EINE geplante Fall, in dem Friday von sich aus spricht (Kevin hat es bestellt). Stimme-Schalter aus = still.
//   Große Zahlen + Feuerwerk über allem (auch über offenen Fenstern), Klicks gehen durch.
// - Globus (Weltgeschehen): Feuerwerk über den Städten der Zeitzonen, in denen es gerade Mitternacht war,
//   dazu ein Schild „Gerade Neujahr: … · Als Nächstes: … in 12 Min.“. Läuft vom 31.12. bis 1.1. mittags.
// - Einstellung: Einstellungen → Feiertage → Silvester-Countdown (laut | still | aus), friday_silvester.
// - Sprache (server/src/gehirn.js): „zeig mir Silvester auf dem Globus“ → Aktion silvester_globus.
// - Test: FridaySilvester.probe(sekundenBisMitternacht) stellt eine Probe-Uhr, FridaySilvester.zonen() listet die Welle.
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const LS = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  const modus = () => { const v = LS("friday_silvester"); return v === "still" || v === "aus" ? v : "laut"; };

  // Probe-Uhr für Tests: versatz = Unterschied zur echten Zeit.
  let versatz = 0;
  const jetzt = () => Date.now() + versatz;

  // ---------- Zeitzonen der Neujahrs-Welle (Stand Dezember: Südhalbkugel in Sommerzeit) ----------
  // [UTC-Versatz in Stunden, Städte [Name, Breite, Länge]]
  const ZONEN = [
    [14, [["Kiritimati", 1.87, -157.4]]],
    [13, [["Auckland", -36.85, 174.76], ["Tonga", -21.14, -175.2], ["Samoa", -13.83, -171.76]]],
    [12.75, [["Chatham-Inseln", -43.95, -176.55]]],
    [12, [["Fidschi", -18.14, 178.44], ["Kamtschatka", 53.02, 158.65], ["Marshallinseln", 7.09, 171.38]]],
    [11, [["Sydney", -33.87, 151.21], ["Melbourne", -37.81, 144.96], ["Magadan", 59.56, 150.8], ["Salomonen", -9.43, 159.95]]],
    [10.5, [["Adelaide", -34.93, 138.6]]],
    [10, [["Brisbane", -27.47, 153.03], ["Wladiwostok", 43.12, 131.89], ["Guam", 13.44, 144.79], ["Port Moresby", -9.44, 147.18]]],
    [9.5, [["Darwin", -12.46, 130.84]]],
    [9, [["Tokio", 35.68, 139.69], ["Seoul", 37.57, 126.98], ["Pjöngjang", 39.04, 125.76]]],
    [8.75, [["Eucla", -31.68, 128.88]]],
    [8, [["Peking", 39.9, 116.41], ["Shanghai", 31.23, 121.47], ["Singapur", 1.35, 103.82], ["Perth", -31.95, 115.86], ["Manila", 14.6, 120.98], ["Hongkong", 22.32, 114.17]]],
    [7, [["Bangkok", 13.76, 100.5], ["Jakarta", -6.21, 106.85], ["Hanoi", 21.03, 105.85], ["Nowosibirsk", 55.01, 82.93]]],
    [6.5, [["Rangun", 16.87, 96.2]]],
    [6, [["Dhaka", 23.81, 90.41], ["Almaty", 43.24, 76.89]]],
    [5.75, [["Kathmandu", 27.72, 85.32]]],
    [5.5, [["Neu-Delhi", 28.61, 77.21], ["Mumbai", 19.08, 72.88], ["Colombo", 6.93, 79.86]]],
    [5, [["Karatschi", 24.86, 67.0], ["Taschkent", 41.3, 69.24], ["Malediven", 4.18, 73.51]]],
    [4.5, [["Kabul", 34.56, 69.21]]],
    [4, [["Dubai", 25.2, 55.27], ["Baku", 40.41, 49.87], ["Mauritius", -20.16, 57.5]]],
    [3.5, [["Teheran", 35.69, 51.39]]],
    [3, [["Moskau", 55.76, 37.62], ["Istanbul", 41.01, 28.98], ["Riad", 24.71, 46.68], ["Nairobi", -1.29, 36.82], ["Bagdad", 33.31, 44.36]]],
    [2, [["Kairo", 30.04, 31.24], ["Athen", 37.98, 23.73], ["Kiew", 50.45, 30.52], ["Helsinki", 60.17, 24.94], ["Johannesburg", -26.2, 28.05], ["Jerusalem", 31.77, 35.21]]],
    [1, [["Berlin", 52.52, 13.4], ["Paris", 48.86, 2.35], ["Rom", 41.9, 12.5], ["Madrid", 40.42, -3.7], ["Wien", 48.21, 16.37], ["Lagos", 6.52, 3.38], ["Stockholm", 59.33, 18.07]]],
    [0, [["London", 51.51, -0.13], ["Lissabon", 38.72, -9.14], ["Dublin", 53.35, -6.26], ["Accra", 5.6, -0.19], ["Reykjavík", 64.15, -21.94]]],
    [-1, [["Azoren", 37.74, -25.67], ["Kap Verde", 14.93, -23.51]]],
    [-2, [["Fernando de Noronha", -3.85, -32.42], ["Südgeorgien", -54.28, -36.51]]],
    [-3, [["Rio de Janeiro", -22.91, -43.17], ["São Paulo", -23.55, -46.63], ["Buenos Aires", -34.6, -58.38], ["Santiago de Chile", -33.45, -70.67]]],
    [-3.5, [["St. John's", 47.56, -52.71]]],
    [-4, [["Caracas", 10.48, -66.9], ["Halifax", 44.65, -63.58], ["La Paz", -16.5, -68.15], ["Puerto Rico", 18.47, -66.11]]],
    [-5, [["New York", 40.71, -74.01], ["Toronto", 43.65, -79.38], ["Miami", 25.76, -80.19], ["Bogotá", 4.71, -74.07], ["Lima", -12.05, -77.04], ["Havanna", 23.11, -82.37]]],
    [-6, [["Chicago", 41.88, -87.63], ["Mexiko-Stadt", 19.43, -99.13], ["Houston", 29.76, -95.37], ["Guatemala", 14.63, -90.51]]],
    [-7, [["Denver", 39.74, -104.99], ["Phoenix", 33.45, -112.07], ["Calgary", 51.05, -114.07]]],
    [-8, [["Los Angeles", 34.05, -118.24], ["San Francisco", 37.77, -122.42], ["Vancouver", 49.28, -123.12], ["Seattle", 47.61, -122.33]]],
    [-9, [["Anchorage", 61.22, -149.9]]],
    [-9.5, [["Marquesas", -9.0, -139.5]]],
    [-10, [["Honolulu", 21.31, -157.86], ["Tahiti", -17.65, -149.43]]],
    [-11, [["Amerikanisch-Samoa", -14.28, -170.7], ["Niue", -19.05, -169.87]]],
    [-12, [["Baker-Insel", 0.19, -176.48]]],
  ];
  // Welches neue Jahr? Im Dezember das nächste, im Januar das laufende.
  const neuesJahr = (ms = jetzt()) => { const d = new Date(ms); return d.getMonth() === 11 ? d.getFullYear() + 1 : d.getFullYear(); };
  const welle = (ms = jetzt()) => {
    const J = neuesJahr(ms), basis = Date.UTC(J, 0, 1);
    return ZONEN.map(([off, staedte]) => ({ off, staedte, um: basis - off * 3600e3, alter: ms - (basis - off * 3600e3) }));
  };
  // Zeitraum der Welle: Kiritimati (UTC+14) bis Baker-Insel (UTC−12) plus eine Stunde Nachglühen.
  const welleAktiv = (ms = jetzt()) => { const w = welle(ms); return ms > w[0].um - 3 * 3600e3 && ms < w[w.length - 1].um + 3600e3; };
  const minText = (ms) => { const m = Math.round(ms / 60000); if (m < 1) return "gleich"; if (m < 60) return m + " Min."; const h = Math.floor(m / 60), r = m % 60; return h + " Std." + (r ? " " + r + " Min." : ""); };
  const nameListe = (z) => z.staedte.slice(0, 3).map((s) => s[0]).join(", ");

  // ---------- Feuerwerk (gemeinsamer Teilchen-Motor) ----------
  const FARBEN = ["#ffb347", "#ff6a3d", "#ffd65c", "#8fd0ff", "#ff5fa2", "#9dff8a", "#ffffff", "#c58bff"];
  function neueSchar() { return { teile: [] }; }
  function knall(schar, x, y, gross, dpr) {
    const n = Math.round((gross ? 70 : 44) * (document.documentElement.classList.contains("perf-fluessig") ? 0.55 : 1));
    const farbe = FARBEN[(Math.random() * FARBEN.length) | 0], farbe2 = Math.random() < 0.4 ? FARBEN[(Math.random() * FARBEN.length) | 0] : farbe;
    const tempo = (gross ? 3.4 : 2.1) * dpr;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.2, v = tempo * (0.55 + Math.random() * 0.5);
      schar.teile.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, leben: 1, abbau: 0.011 + Math.random() * 0.012, f: i % 2 ? farbe : farbe2, gr: (gross ? 2.2 : 1.3) * dpr });
    }
    if (schar.teile.length > 2600) schar.teile.splice(0, schar.teile.length - 2600);
  }
  function scharZeichnen(ctx, schar, schwerkraft) {
    ctx.globalCompositeOperation = "lighter";
    const t = schar.teile;
    let w = 0;
    for (let i = 0; i < t.length; i++) {
      const p = t[i];
      p.x += p.vx; p.y += p.vy; p.vx *= 0.975; p.vy = p.vy * 0.975 + schwerkraft; p.leben -= p.abbau;
      if (p.leben <= 0) continue;
      ctx.globalAlpha = Math.min(1, p.leben * 1.4);
      ctx.fillStyle = p.f;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.gr * (0.5 + p.leben * 0.6), 0, Math.PI * 2); ctx.fill();
      t[w++] = p;
    }
    t.length = w;
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
  }

  // ---------- Feuerwerk auf dem Globus ----------
  let L = null, globusRaf = 0;
  const globusSchar = neueSchar();
  const naechsterKnall = new Map();
  const lageOffen = () => Boolean(window.FridayLage?.offen?.());
  let schild = null;
  function schildSetzen(text) {
    const lage = $("lage");
    if (!lage) return;
    if (!schild) {
      schild = document.createElement("div");
      schild.id = "sv-globus-schild";
      schild.setAttribute("role", "status");
      lage.append(schild);
    }
    if (schild.textContent !== text) schild.textContent = text;
    schild.classList.toggle("an", Boolean(text));
  }
  function globusTakt() {
    globusRaf = 0;
    const aktiv = modus() !== "aus" && lageOffen() && !document.hidden && welleAktiv();
    if (!aktiv) {
      if (L) L.ctx.clearRect(0, 0, L.canvas.width, L.canvas.height);
      globusSchar.teile.length = 0;
      if (schild) schildSetzen("");
      return;
    }
    if (!L) {
      L = window.FridayLeinwand?.erstelle?.("lage-silvestercanvas", 6);
      if (!L) { globusRaf = requestAnimationFrame(globusTakt); return; }
    }
    const { ctx, canvas, dpr } = L;
    const p = L.projektor();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (p) {
      const ms = jetzt(), out = [0, 0], w = welle(ms);
      for (const z of w) {
        // In den ersten 30 Minuten nach Mitternacht Feuerwerk, die ersten 3 Minuten richtig viel.
        if (z.alter < 0 || z.alter > 30 * 60000) continue;
        const stark = z.alter < 3 * 60000;
        for (const [name, lat, lon] of z.staedte) {
          if (!p(lat, lon, out)) continue;
          const t = naechsterKnall.get(name) || 0;
          if (ms < t) continue;
          const streu = 14 * dpr * Math.min(2, p.zoom || 1);
          knall(globusSchar, out[0] + (Math.random() - 0.5) * streu, out[1] + (Math.random() - 0.5) * streu, false, dpr * Math.min(1.5, Math.max(0.8, p.zoom || 1)));
          naechsterKnall.set(name, ms + (stark ? 220 + Math.random() * 380 : 1500 + Math.random() * 2500));
        }
      }
      scharZeichnen(ctx, globusSchar, 0.012 * dpr);
      // Schild: wer gerade feiert, wer als Nächstes dran ist
      const gerade = w.filter((z) => z.alter >= 0 && z.alter < 60 * 60000).sort((a, b) => a.alter - b.alter)[0];
      const naechste = w.filter((z) => z.alter < 0).sort((a, b) => b.alter - a.alter)[0];
      const J = neuesJahr(ms);
      const teile = [];
      if (gerade) teile.push("🎆 Gerade " + J + ": " + nameListe(gerade) + (gerade.alter > 90000 ? " (vor " + minText(gerade.alter) + ")" : ""));
      if (naechste) teile.push("Als Nächstes: " + nameListe(naechste) + " in " + minText(-naechste.alter));
      else teile.push("Die ganze Welt ist in " + J + " angekommen");
      schildSetzen(teile.join("  ·  "));
    }
    globusRaf = requestAnimationFrame(globusTakt);
  }
  const globusStart = () => { if (!globusRaf) globusRaf = requestAnimationFrame(globusTakt); };
  window.addEventListener("friday-lage", (e) => { if (e.detail?.offen) setTimeout(globusStart, 300); });
  setInterval(() => { if (lageOffen()) globusStart(); }, 5000);

  // Zeig mir Silvester auf dem Globus: Weltgeschehen auf, Blick auf die Zone, die gerade feiert (oder als Nächstes dran ist).
  async function zeigeAufGlobus() {
    if (!lageOffen()) window.FridayLage?.open?.({ stumm: true });
    try { await window.FridayGlobus?.bereit?.(); } catch { /* lädt weiter */ }
    const w = welle();
    const ziel = w.filter((z) => z.alter >= 0 && z.alter < 30 * 60000).sort((a, b) => a.alter - b.alter)[0]
      || w.filter((z) => z.alter < 0).sort((a, b) => b.alter - a.alter)[0] || w[w.length - 1];
    const [, lat, lon] = ziel.staedte[0];
    setTimeout(() => window.FridayGlobus?.zu?.(lon, Math.max(-40, Math.min(45, lat)), 1.4), 500);
    globusStart();
  }

  // ---------- Live-Bilder von dort, wo gerade Neujahr ist (v18.7.0, Kevin: „damit ich das Feuerwerk sehen kann“) ----------
  // Quellen vom Server (/api/silvester/live): öffentliche YouTube-Live-Streams („<Stadt> New Year fireworks live“) und
  // öffentliche Verkehrskameras in der Nähe (gibt es nur in manchen Ländern: USA, Norwegen, Hessen, Indonesien, Thailand).
  const ytEmbed = (v) => `https://www.youtube-nocookie.com/embed/${encodeURIComponent(v)}?autoplay=1&mute=1&playsinline=1&controls=1&rel=0&modestbranding=1`;
  const esc = (x) => String(x ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  let live = null, liveI = 0, liveNr = 0;
  function zoneJetzt() {
    const w = welle();
    return w.filter((z) => z.alter >= 0 && z.alter < 90 * 60000).sort((a, b) => a.alter - b.alter)[0]
      || w.filter((z) => z.alter < 0).sort((a, b) => b.alter - a.alter)[0] || w[w.length - 1];
  }
  async function liveZeigen(sprechen = false) {
    const nr = ++liveNr;
    const z = zoneJetzt();
    const [stadt, lat, lon] = z.staedte[0];
    let d = null;
    try { const r = await window.Friday.api(`/api/silvester/live?off=${encodeURIComponent(z.off)}`); if (r.ok) d = await r.json(); } catch { /* unten ehrlich */ }
    if (nr !== liveNr) return;
    live = { zone: z, videos: d?.videos || [], kameras: d?.kameras || [] };
    liveI = 0;
    globusStart();
    if (live.videos.length) return liveVideo(0, sprechen);
    if (live.kameras.length) {
      window.FridayLiveCams?.zeige?.(live.kameras[0].id);
      return;
    }
    // nichts gefunden: ehrlich sagen und trotzdem hinfliegen (Feuerwerk auf dem Globus läuft)
    await window.FridayLageImmersiv?.karte?.({
      ort: stadt, tag: "🎆 Neujahr", src: "Silvester-Modus", titel: nameListe(z),
      zeilen: ["Gerade finde ich hier keinen öffentlichen Live-Stream und keine Live-Kamera.", "Sag in ein paar Minuten nochmal „zeig mir, wo gerade Neujahr ist“."],
      lat, lon, zoom: 4,
    });
  }
  async function liveVideo(i, sprechen = false) {
    if (!live?.videos.length) return;
    liveI = ((i % live.videos.length) + live.videos.length) % live.videos.length;
    const v = live.videos[liveI], z = live.zone;
    const stadt = z.staedte.find((s) => s[0] === v.stadt) || z.staedte[0];
    const box = document.createElement("div");
    box.className = "sv-live";
    box.innerHTML = `<div class="li-medien"><div class="li-video live"><iframe src="${ytEmbed(v.id)}" title="Live: ${esc(v.stadt)}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></div></div>
      <div class="sv-live-knoepfe">${live.videos.length > 1 ? `<button type="button" data-sv="zurueck">◀</button><span>${liveI + 1} / ${live.videos.length}</span><button type="button" data-sv="weiter">▶ Nächster Stream</button>` : ""}
      ${live.kameras.slice(0, 3).map((k) => `<button type="button" data-cam="${esc(k.id)}" title="${esc(k.name || "")}">📹 ${esc(String(k.titel || k.name || k.stadt).replace(/^.*? - /, "").slice(0, 30))}</button>`).join("")}</div>`;
    box.addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return;
      if (b.dataset.sv === "weiter") liveVideo(liveI + 1);
      else if (b.dataset.sv === "zurueck") liveVideo(liveI - 1);
      else if (b.dataset.cam) window.FridayLiveCams?.zeige?.(b.dataset.cam);
    });
    await window.FridayLageImmersiv?.karte?.({
      ort: v.stadt, tag: "🎆 Neujahr live", src: "Öffentlicher Live-Stream",
      titel: v.stadt + (z.alter >= 0 ? " feiert " + neuesJahr() : " feiert gleich " + neuesJahr()),
      zeilen: ["Ton: im Video auf den Lautsprecher tippen."], lat: stadt[1], lon: stadt[2], zoom: 4,
      sag: sprechen ? "Live aus " + v.stadt + "." : "", medien: box, klasse: "sv-karte",
    });
  }

  // ---------- Mitternachts-Countdown ----------
  let buehne = null, bCanvas = null, bCtx = null, bRaf = 0, bisFeuerwerk = 0;
  const buehnenSchar = neueSchar();
  function buehneBauen() {
    if (buehne) return;
    buehne = document.createElement("div");
    buehne.id = "sv-buehne";
    buehne.setAttribute("aria-live", "polite");
    buehne.innerHTML = '<canvas id="sv-himmel" aria-hidden="true"></canvas><div class="sv-zahl"></div><div class="sv-unter"></div>';
    document.body.append(buehne);
    bCanvas = buehne.querySelector("canvas");
    bCtx = bCanvas.getContext("2d");
    const passe = () => { const d = Math.min(devicePixelRatio || 1, 2); bCanvas.width = innerWidth * d; bCanvas.height = innerHeight * d; };
    addEventListener("resize", passe); passe();
  }
  function buehneZeigen(zahl, unter, klasse) {
    buehneBauen();
    const z = buehne.querySelector(".sv-zahl"), u = buehne.querySelector(".sv-unter");
    if (z.textContent !== zahl) { z.textContent = zahl; z.classList.remove("puls"); void z.offsetWidth; z.classList.add("puls"); }
    u.textContent = unter || "";
    buehne.className = "an " + (klasse || "");
    document.documentElement.classList.add("sv-an");
  }
  function buehneWeg() {
    if (!buehne) return;
    buehne.className = "";
    document.documentElement.classList.remove("sv-an");
  }
  function himmelTakt() {
    bRaf = 0;
    if (!bCtx) return;
    const d = bCanvas.width / innerWidth;
    bCtx.clearRect(0, 0, bCanvas.width, bCanvas.height);
    if (jetzt() < bisFeuerwerk && Math.random() < 0.16) {
      knall(buehnenSchar, bCanvas.width * (0.12 + Math.random() * 0.76), bCanvas.height * (0.12 + Math.random() * 0.45), true, d);
    }
    scharZeichnen(bCtx, buehnenSchar, 0.035 * d);
    if (buehnenSchar.teile.length || jetzt() < bisFeuerwerk) bRaf = requestAnimationFrame(himmelTakt);
  }
  const himmelStart = (ms) => { bisFeuerwerk = Math.max(bisFeuerwerk, jetzt() + ms); buehneBauen(); if (!bRaf) bRaf = requestAnimationFrame(himmelTakt); };

  const ZAHLWORT = ["", "Eins", "Zwei", "Drei", "Vier", "Fünf", "Sechs", "Sieben", "Acht", "Neun", "Zehn"];
  const gesagt = new Set();
  function sag(schluessel, text) {
    if (gesagt.has(schluessel)) return;
    gesagt.add(schluessel);
    if (modus() !== "laut") return;
    try { window.Friday?.say?.(text, { hinweis: false }); } catch { /* Stimme optional */ }
  }
  const anrede = () => { const a = (LS("friday_anrede") || "").trim(); return a && !/^(ja|ok|okay)$/i.test(a) ? a : "Boss"; };
  function countdownTakt() {
    if (modus() === "aus") { buehneWeg(); return; }
    const ms = jetzt(), d = new Date(ms);
    const J = neuesJahr(ms);
    const mitternacht = new Date(J, 0, 1).getTime();      // Mitternacht in der Zeit DIESES Geräts (Kevin: Berlin)
    const rest = mitternacht - ms;
    const k = J + ":";
    if (d.getMonth() === 11 && rest > 0) {
      const sek = Math.ceil(rest / 1000);
      if (sek <= 62 && sek > 55) sag(k + "minute", "Noch eine Minute bis " + J + ", " + anrede() + "! Gleich zähle ich mit dir runter.");
      if (sek <= 10) {
        buehneZeigen(String(sek), "bis " + J, "zahl");
        sag(k + sek, ZAHLWORT[sek] + (sek === 1 ? "!" : ""));
      } else if (sek <= 60) {
        buehneZeigen(String(sek), "Sekunden bis " + J, "klein");
      } else buehneWeg();
      return;
    }
    // Nach Mitternacht: 90 Sekunden groß das neue Jahr + Feuerwerk
    const seit = ms - mitternacht;
    if (seit >= 0 && seit < 90000) {
      buehneZeigen(String(J), "Frohes neues Jahr, " + anrede() + "! 🎆", "jahr");
      if (!gesagt.has(k + "neu")) himmelStart(45000);
      sag(k + "neu", "[begeistert] Frohes neues Jahr, " + anrede() + "! Willkommen in " + J + ". Auf ein großartiges Jahr zusammen!");
      return;
    }
    buehneWeg();
  }
  // 4× pro Sekunde prüfen, damit jede Zahl pünktlich kommt.
  setInterval(countdownTakt, 250);

  // ---------- Einstellung ----------
  function einstellung() {
    const sel = $("set-silvester");
    if (!sel) return;
    sel.value = modus();
    sel.addEventListener("change", () => { try { localStorage.setItem("friday_silvester", sel.value); } catch { /* egal */ } window.dispatchEvent(new Event("friday-settings")); });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", einstellung); else einstellung();

  window.FridaySilvester = {
    globus: zeigeAufGlobus,
    live: () => liveZeigen(false),
    weiter: () => (live?.videos.length ? liveVideo(liveI + 1, true) : liveZeigen(true)),
    zonen: () => welle().map((z) => ({ utc: z.off, staedte: z.staedte.map((s) => s[0]), um: new Date(z.um).toISOString(), alterMin: Math.round(z.alter / 60000) })),
    // Probe-Uhr: probe(15) = in 15 Sekunden ist Mitternacht. probe(null) = echte Zeit.
    probe: (sekBisMitternacht, jahr) => {
      gesagt.clear();
      if (sekBisMitternacht == null) { versatz = 0; return; }
      const J = jahr || neuesJahr(Date.now());
      versatz = new Date(J, 0, 1).getTime() - sekBisMitternacht * 1000 - Date.now();
    },
    // Probe für den Globus: so tun, als sei es x Minuten nach Mitternacht in Zone mit UTC-Versatz off.
    probeZone: (off, minNach = 1, jahr) => {
      const J = jahr || neuesJahr(Date.now());
      versatz = Date.UTC(J, 0, 1) - off * 3600e3 + minNach * 60000 - Date.now();
      globusStart();
    },
    feuerwerk: (ms = 8000) => himmelStart(ms),
  };
})();
