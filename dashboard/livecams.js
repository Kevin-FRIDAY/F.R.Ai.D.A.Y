// F.R.Ai.D.A.Y Live-Kameras auf dem Globus (v5.3.0) – aus Mira übernommen und für Friday erweitert.
// Öffentliche Verkehrskameras von Straßenbehörden als grüne Punkte auf dem Globus. Ganz ohne Knöpfe (Kevin, v5.2.0):
//   „Friday, zeig mir die Live-Kameras“        → grüne Punkte auf dem Globus
//   „Live-Kamera in Seattle / Norwegen / Bali“ → hinfliegen, Live-Bild schwebt als Karte ein
//   „nächste Kamera“                           → nächste Kamera am selben Ort
//   „Live-Kamera-Runde“                        → alle 20 s eine Kamera aus einem anderen Land
//   „Live-Kameras aus“ / „Friday, schließen“   → weg
// Einen grünen Punkt antippen öffnet ebenfalls das Live-Bild. Ist eine Kamera gerade offline, nimmt Friday
// still die nächste in der Nähe. Videos laufen stumm (Verkehrskameras haben keinen Ton) und stoppen, sobald die
// Karte verschwindet. Safari/iPhone spielen HLS selbst, sonst hilft hls.js (vendor/hls.light.min.js, lädt erst bei Bedarf).
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const F = () => window.Friday || {};
  const api = (p, o) => (F().api || fetch)(p, o);
  const G = () => window.FridayGlobus;
  const RUNDE_MS = 20000;
  const FARBE = "#3dff9a";

  let an = false, punkte = [], laedt = null;
  let L = null, sx = null, sy = null, sicht = null, ux = null, uy = null, uz = null;
  let gewaehlt = null;          // id der gezeigten Kamera
  let player = null;            // { video, hls, karte }
  let rundeListe = [], rundeI = 0, rundeTimer = 0;
  let wahlNr = 0;

  const offen = () => !$("lage")?.classList.contains("hidden");
  const fluessig = () => { const c = document.documentElement.classList; return c.contains("perf-fluessig") || c.contains("friday-ruhe"); };

  // ---------- Punkte laden + zeichnen ----------
  async function ladePunkte() {
    if (punkte.length) return punkte;
    if (laedt) return laedt;
    laedt = (async () => {
      try {
        const d = await (await api("/api/livecams")).json();
        punkte = Array.isArray(d.punkte) ? d.punkte : [];
        const n = punkte.length, R = Math.PI / 180;
        ux = new Float32Array(n); uy = new Float32Array(n); uz = new Float32Array(n);
        sx = new Float32Array(n); sy = new Float32Array(n); sicht = new Uint8Array(n);
        for (let i = 0; i < n; i++) {
          const la = punkte[i][1] * R, lo = punkte[i][2] * R, c = Math.cos(la);
          ux[i] = c * Math.cos(lo); uy[i] = c * Math.sin(lo); uz[i] = Math.sin(la);
        }
      } catch { punkte = []; }
      finally { laedt = null; }
      return punkte;
    })();
    return laedt;
  }

  // v5.3.0: Kameras aus Suche/Nachbarschaft zusätzlich zeigen (die Globus-Auswahl hat nur ~320 von ~6.400).
  function punkteDazu(liste) {
    const da = new Set(punkte.map((x) => x[0]));
    const neu = (liste || []).filter((k) => k && !da.has(k.id)).map((k) => [k.id, k.lat, k.lon, k.land]);
    if (!neu.length) return;
    punkte = punkte.concat(neu);
    const n = punkte.length, R = Math.PI / 180;
    const nx = new Float32Array(n), ny = new Float32Array(n), nz = new Float32Array(n);
    nx.set(ux || []); ny.set(uy || []); nz.set(uz || []);
    for (let i = n - neu.length; i < n; i++) {
      const la = punkte[i][1] * R, lo = punkte[i][2] * R, c = Math.cos(la);
      nx[i] = c * Math.cos(lo); ny[i] = c * Math.sin(lo); nz[i] = Math.sin(la);
    }
    ux = nx; uy = ny; uz = nz;
    sx = new Float32Array(n); sy = new Float32Array(n); sicht = new Uint8Array(n);
  }

  async function einrichten() {
    if (L) return true;
    try { await G()?.bereit?.(); } catch { /* Globus lädt weiter */ }
    if (!window.FridayLeinwand || !G()) return false;
    L = window.FridayLeinwand.erstelle("lage-livecamcanvas", 3);
    if (!L) return false;
    L.onResize = zeichneBald;
    G().onRedraw(zeichneBald);
    window.FridayLeinwand.registriere({ kandidat: tippen });
    return true;
  }

  let raf = 0;
  function zeichneBald() { if (!raf) raf = requestAnimationFrame(() => { raf = 0; zeichne(); }); }
  function zeichne() {
    if (!L) return;
    const { ctx, canvas, dpr } = L;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!an || !offen() || !punkte.length) return;
    const p = L.projektor();
    if (!p) return;
    const out = [0, 0];
    const r = (p.zoom >= 3 ? 3.4 : 2.4) * dpr;
    const t = performance.now() / 1000;
    ctx.fillStyle = FARBE;
    ctx.shadowColor = FARBE;
    ctx.shadowBlur = fluessig() ? 0 : 6 * dpr;
    ctx.beginPath();
    for (let i = 0; i < punkte.length; i++) {
      sicht[i] = 0;
      if (!p.vek(ux[i], uy[i], uz[i], out)) continue;
      sx[i] = out[0]; sy[i] = out[1]; sicht[i] = 1;
      ctx.moveTo(out[0] + r, out[1]);
      ctx.arc(out[0], out[1], r, 0, 7);
    }
    ctx.fill();
    ctx.shadowBlur = 0;
    // gewählte Kamera: pulsierender Ring
    if (gewaehlt && player?.lat != null && p(player.lat, player.lon, out)) {
      const puls = 8 + 4 * Math.sin(t * 4);
      ctx.strokeStyle = FARBE; ctx.lineWidth = 2 * dpr; ctx.globalAlpha = 0.9;
      ctx.beginPath(); ctx.arc(out[0], out[1], puls * dpr, 0, 7); ctx.stroke();
      ctx.globalAlpha = 1;
      if (!fluessig()) setTimeout(zeichneBald, 60);
    }
  }

  function tippen(cx, cy, radiusCss) {
    if (!an || !L || !sx || !punkte.length) return null;
    const rect = L.canvas.getBoundingClientRect();
    const px = (cx - rect.left) * L.dpr, py = (cy - rect.top) * L.dpr, rad = radiusCss * L.dpr;
    let best = -1, bd = rad * rad;
    for (let i = 0; i < punkte.length; i++) {
      if (!sicht[i]) continue;
      const d = (sx[i] - px) ** 2 + (sy[i] - py) ** 2;
      if (d < bd) { bd = d; best = i; }
    }
    if (best < 0) return null;
    const id = punkte[best][0];
    return { d2: bd / (L.dpr * L.dpr), nimm: () => { rundeAus(); zeigeKamera(id, { sprechen: true }); } };
  }

  // ---------- Ebene an/aus ----------
  async function einblenden() {
    if (!offen()) window.FridayLage?.open?.({ stumm: true });
    an = true;
    if (!(await einrichten())) return;
    await ladePunkte();
    zeichneBald();
  }
  function ausblenden() {
    an = false;
    rundeAus();
    const karte = player?.karte;
    playerWeg();
    karte?.classList.add("geht");
    setTimeout(() => karte?.remove(), 400);
    gewaehlt = null;
    if (L) L.ctx.clearRect(0, 0, L.canvas.width, L.canvas.height);
  }

  // ---------- Live-Bild ----------
  let hlsLaden = null;
  function ladeHls() {
    if (window.Hls) return Promise.resolve(window.Hls);
    if (hlsLaden) return hlsLaden;
    hlsLaden = new Promise((ok, nein) => {
      const s = document.createElement("script");
      s.src = "vendor/hls.light.min.js";
      s.onload = () => ok(window.Hls);
      s.onerror = () => { hlsLaden = null; nein(new Error("hls.js fehlt")); };
      document.head.append(s);
    });
    return hlsLaden;
  }
  const kannHlsSelbst = () => {
    const v = document.createElement("video");
    return Boolean(v.canPlayType("application/vnd.apple.mpegurl"));
  };

  function playerWeg() {
    if (!player) return;
    try { player.hls?.destroy(); } catch { /* egal */ }
    try { player.video.pause(); player.video.removeAttribute("src"); player.video.load(); } catch { /* egal */ }
    clearInterval(player.waechter);
    player = null;
  }

  /** Startet das Video. Ruft fehler() auf, wenn die Kamera nicht liefert (dann nimmt Friday die nächste). */
  async function spiele(video, cam, fehler) {
    let erledigt = false;
    const fail = () => { if (!erledigt) { erledigt = true; fehler(); } };
    const timer = setTimeout(() => { if (video.readyState < 2) fail(); }, 14000);
    video.addEventListener("playing", () => { erledigt = true; clearTimeout(timer); video.closest(".li-karte")?.classList.add("lc-laeuft"); }, { once: true });
    video.addEventListener("error", fail, { once: true });
    if (cam.typ === "mp4" || kannHlsSelbst()) {
      video.src = cam.stream;
      video.play().catch(() => { /* Autoplay stumm klappt fast immer; sonst bleibt das Standbild */ });
      return null;
    }
    try {
      const Hls = await ladeHls();
      if (!Hls?.isSupported()) { fail(); return null; }
      const hls = new Hls({ lowLatencyMode: false, manifestLoadingTimeOut: 12000, manifestLoadingMaxRetry: 1, levelLoadingMaxRetry: 2, fragLoadingMaxRetry: 2, backBufferLength: 10, maxBufferLength: 12 });
      hls.on(Hls.Events.ERROR, (_e, d) => { if (d?.fatal) fail(); });
      hls.loadSource(cam.stream);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, () => video.play().catch(() => {}));
      return hls;
    } catch { fail(); return null; }
  }

  const ortKurz = (c) => c.titel || String(c.ort || c.name || "").replace(/,\s*(USA|Indonesia|Thailand|Norway|Taiwan|Germany)$/i, "");

  async function zeigeKamera(id, { sprechen = false, versuche = 0, sag = "" } = {}) {
    const nr = ++wahlNr;
    await einblenden();
    let d = null;
    try { d = await (await api(`/api/livecams/kamera/${encodeURIComponent(id)}`)).json(); } catch { /* unten */ }
    if (nr !== wahlNr) return;
    const cam = d?.kamera;
    if (!cam) return;
    playerWeg();
    gewaehlt = cam.id;
    punkteDazu([cam, ...(d.nah || [])]);
    const box = document.createElement("div");
    box.className = "li-medien lc-medien";
    box.innerHTML = `<div class="li-video live lc-video"><video muted playsinline autoplay preload="auto" disablepictureinpicture></video><span class="lc-live">LIVE</span></div>`;
    const video = box.querySelector("video");
    video.muted = true; // iPhone: nur stumm startet es von allein
    const zeilen = [
      cam.landName && cam.landName !== cam.land ? cam.landName : "",
      cam.aufloesung ? `Auflösung ${cam.aufloesung}` : "",
      cam.betreiber ? `Kamera: ${cam.betreiber}` : "",
    ].filter(Boolean);
    const ansage = sag || (sprechen ? `Live aus ${cam.landName === "USA" ? "den USA" : cam.landName}: ${ortKurz(cam)}.` : "");
    const karte = await window.FridayLageImmersiv?.karte?.({
      ort: ortKurz(cam), tag: "Live-Kamera", src: "Öffentliche Verkehrskamera",
      titel: ortKurz(cam), zeilen, lat: cam.lat, lon: cam.lon, zoom: 5, sag: ansage, medien: box, klasse: "lc-karte",
    });
    if (nr !== wahlNr) return;
    player = { video, hls: null, karte, lat: cam.lat, lon: cam.lon, id: cam.id };
    if (karte) karte.title = cam.name;
    zeichneBald();
    const p = player;
    // Karte weg (nächste Szene, Welt-Runde, Schließen) → Video stoppen.
    p.waechter = setInterval(() => { if (!video.isConnected && player === p) { playerWeg(); gewaehlt = null; zeichneBald(); } }, 1500);
    p.hls = await spiele(video, cam, () => {
      if (player !== p || nr !== wahlNr) return;
      // offline → still die nächste in der Nähe (höchstens 3 Versuche)
      const naechste = (d.nah || [])[0];
      if (naechste && versuche < 3) zeigeKamera(naechste.id, { versuche: versuche + 1 });
      else karte?.classList.add("lc-offline");
    });
  }

  // ---------- Runde ----------
  function rundeAus() { clearTimeout(rundeTimer); rundeTimer = 0; rundeListe = []; }
  async function rundeStart(ids = null) {
    rundeAus();
    await einblenden();
    // v13.3.0: feste Liste (z. B. „alle 30 Kameras in Los Angeles nacheinander“), sonst eine Welt-Runde vom Server
    if (ids && ids.length) rundeListe = ids.map((id) => ({ id }));
    else try { rundeListe = (await (await api("/api/livecams/runde")).json()).kameras || []; } catch { rundeListe = []; }
    rundeI = 0;
    schritt();
  }
  function schritt() {
    clearTimeout(rundeTimer);
    if (!rundeListe.length || !an) return;
    const cam = rundeListe[rundeI % rundeListe.length];
    rundeI++;
    zeigeKamera(cam.id, { sprechen: true });
    rundeTimer = setTimeout(schritt, RUNDE_MS);
  }

  // ---------- Sprachbefehle (Aktionen vom Server) ----------
  addEventListener("friday-aktionen", (e) => {
    const acts = (e.detail?.actions || []).filter((x) => typeof x === "string");
    if (acts.includes("livecams_aus") || acts.includes("schliessen")) { ausblenden(); return; }
    if (acts.includes("welttour_stopp") || acts.includes("welttour")) rundeAus();
    if (!acts.includes("livecams")) return;
    const kam = acts.find((a) => a.startsWith("livecam:"));
    // Die Antwort liest Friday selbst vor – darum hier nicht nochmal sprechen.
    setTimeout(() => {
      const feste = acts.find((a) => a.startsWith("livecam_runde:"));
      if (feste) rundeStart(feste.slice(14).split(",").filter(Boolean));
      else if (acts.includes("livecam_runde")) rundeStart();
      else if (kam) {
        zeigeKamera(kam.slice(8));
        // „nächste Kamera“ während der Runde: springen und die Runde läuft von hier weiter
        if (rundeTimer) { clearTimeout(rundeTimer); rundeTimer = setTimeout(schritt, RUNDE_MS); }
      }
      else einblenden();
    }, 150);
  });

  // Globus zu → aufräumen (die Ebene ist nur bei Bedarf da, wie die anderen seit v3.3.0)
  const lageEl = $("lage");
  if (lageEl && window.MutationObserver) {
    new MutationObserver(() => { if (!offen() && an) ausblenden(); }).observe(lageEl, { attributes: true, attributeFilter: ["class"] });
  }
  document.addEventListener("visibilitychange", () => { if (document.hidden) player?.video?.pause(); else player?.video?.play?.().catch(() => {}); });

  window.FridayLiveCams = Object.freeze({
    an: einblenden, aus: ausblenden, zeige: (id) => zeigeKamera(id, { sprechen: true }), runde: rundeStart,
    get aktiv() { return an; }, get gewaehlt() { return gewaehlt; },
  });
})();
