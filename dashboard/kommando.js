// Design „Kommandozentrale“ (v5.5.0) nach Kevins Vorlagebild (grün markiert):
//   • Mitte: großer leuchtender Erd-Globus mit Orbit-Ringen über einer Nacht-Skyline (statt des Kopfes)
//   • Mac-System-Karte mit farbigen Ringen (CPU blau, RAM hellblau, SSD orange) + Netzwerk ↑↓
//   • links: Diagnose-Liste mit grünen Haken (System, Netzwerk, Speicher, CPU, GPU) + Kachel „FRIDAY Bereit“
//   • kräftige Neon-Orange-Umrandungen (CSS in kommando.css)
// Keine neuen Knöpfe: Kevin steuert per Sprache. Der Globus IST der Sprech-Knopf (liegt im #reactor).
// Aktiv nur bei html[data-design="kommando"]. Der Kopf (face.js) pausiert dann von selbst, weil er unsichtbar ist.
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const aktiv = () => document.documentElement.dataset.design === "kommando";

  // ---------- Globus ----------
  let canvas = null, ctx = null, punkte = null, laeuft = false, letzt = 0, winkel = 0, ringPhase = 0;
  const reactor = () => $("reactor");

  // Landkarte (360×180 Bits) → Punkte auf der Kugel, gleichmäßig verteilt (Abstand ~1,3°)
  function punkteBauen() {
    if (punkte || !window.KZ_LAND) return punkte;
    const roh = atob(window.KZ_LAND);
    const land = (lon, lat) => {
      const x = Math.min(359, Math.max(0, Math.floor(lon + 180))), y = Math.min(179, Math.max(0, Math.floor(90 - lat)));
      const i = y * 360 + x;
      return (roh.charCodeAt(i >> 3) >> (i & 7)) & 1;
    };
    // „Städte-Licht“: weiche Zufalls-Helligkeit (feste Saat, damit sie bei jedem Start gleich aussieht)
    const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
    const glatt = (lon, lat) => {
      const gx = lon / 9, gy = lat / 9, x0 = Math.floor(gx), y0 = Math.floor(gy), fx = gx - x0, fy = gy - y0;
      const a = hash(x0, y0), b = hash(x0 + 1, y0), c = hash(x0, y0 + 1), d = hash(x0 + 1, y0 + 1);
      return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
    };
    const liste = [];
    const schritt = 1.05;
    for (let lat = -58; lat <= 84; lat += schritt) {
      const cl = Math.cos(lat * Math.PI / 180);
      const sl = schritt / Math.max(0.2, cl);
      for (let lon = -180; lon < 180; lon += sl) {
        if (!land(lon, lat)) continue;
        // leicht verrücken, damit kein starres Raster sichtbar ist
        const la = (lat + (hash(lat, lon) - 0.5) * 0.8) * Math.PI / 180, lo = (lon + (hash(lon, lat) - 0.5) * 0.8) * Math.PI / 180;
        const hell = Math.pow(glatt(lon, lat), 2.2) * 0.85 + hash(lon, lat) * 0.3;
        liste.push([Math.cos(la) * Math.cos(lo), Math.sin(la), Math.cos(la) * Math.sin(lo), hell]);
      }
    }
    punkte = new Float32Array(liste.flat());
    return punkte;
  }

  function canvasBauen() {
    const r = reactor();
    if (!r || canvas) return;
    canvas = document.createElement("canvas");
    canvas.id = "kz-globus";
    canvas.setAttribute("aria-hidden", "true");
    r.prepend(canvas);
    ctx = canvas.getContext("2d");
    groesse();
    if (window.ResizeObserver) { try { new ResizeObserver(groesse).observe(canvas); } catch { /* alt */ } }
  }
  let W = 0, H = 0, dpr = 1;
  function groesse() {
    if (!canvas) return;
    const b = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, window.FridayLeistung?.fluessig ? 1.5 : 2);
    W = Math.max(1, Math.round(b.width)); H = Math.max(1, Math.round(b.height));
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  }

  const zustand = () => { const c = reactor()?.className || ""; return /\bspeaking\b/.test(c) ? "spricht" : /\blistening\b/.test(c) ? "hoert" : /\bthinking\b/.test(c) ? "denkt" : "ruhe"; };
  const akzent = () => (getComputedStyle(document.documentElement).getPropertyValue("--akzent-rgb").trim() || "255, 138, 30");

  // Ring: geneigte Ellipse, hinten (hinter dem Globus) oder vorne gezeichnet
  function ring(cx, cy, rx, ry, neig, farbe, breite, alpha, vorne, phase, perlen) {
    ctx.save();
    ctx.translate(cx, cy); ctx.rotate(neig);
    ctx.lineWidth = breite;
    ctx.strokeStyle = `rgba(${farbe}, ${alpha})`;
    ctx.shadowColor = `rgba(${farbe}, 0.9)`; ctx.shadowBlur = 12 * dpr;
    ctx.beginPath();
    if (vorne) ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI); else ctx.ellipse(0, 0, rx, ry, 0, Math.PI, Math.PI * 2);
    ctx.stroke();
    // Lichtperlen, die auf dem Ring kreisen
    ctx.shadowBlur = 16 * dpr;
    for (let i = 0; i < perlen; i++) {
      const t = (phase + i / perlen) % 1 * Math.PI * 2;
      const istVorne = Math.sin(t) > 0;
      if (istVorne !== vorne) continue;
      ctx.fillStyle = `rgba(255, 236, 200, ${Math.min(1, alpha + 0.3)})`;
      ctx.beginPath(); ctx.arc(Math.cos(t) * rx, Math.sin(t) * ry, 2.2 * dpr, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function malen(jetzt) {
    if (!laeuft) return;
    requestAnimationFrame(malen);
    const L = window.FridayLeistung;
    if (document.hidden || L?.verdeckt || !canvas || !canvas.isConnected) return;
    const z = zustand();
    const fps = z === "ruhe" ? (L?.fluessig ? 20 : 30) : (L?.fluessig ? 30 : 50);
    if (jetzt - letzt < 1000 / fps - 2) return;
    const dt = Math.min(0.1, (jetzt - (letzt || jetzt)) / 1000);
    letzt = jetzt;
    if (!W || !H) groesse();
    const pkt = punkteBauen();
    const tempo = z === "denkt" ? 0.5 : z === "spricht" ? 0.22 : 0.12;
    winkel += dt * tempo;
    ringPhase += dt * (z === "ruhe" ? 0.05 : z === "denkt" ? 0.22 : 0.12);
    const puls = z === "spricht" ? 0.5 + 0.5 * Math.sin(jetzt / 140) : z === "hoert" ? 0.5 + 0.5 * Math.sin(jetzt / 380) : 0;

    const w = W * dpr, h = H * dpr, cx = w / 2, cy = h * 0.5;
    const R = Math.min(w * (W < 640 ? 0.255 : 0.31), h * 0.43); // Handy: Ringe passen ganz aufs Bild
    const A = akzent();
    ctx.clearRect(0, 0, w, h);

    // Leuchten hinter dem Globus
    const halo = ctx.createRadialGradient(cx, cy, R * 0.9, cx, cy, R * 1.75);
    halo.addColorStop(0, `rgba(${A}, ${0.42 + puls * 0.25})`); halo.addColorStop(0.4, `rgba(${A}, 0.12)`); halo.addColorStop(1, `rgba(${A}, 0)`);
    ctx.fillStyle = halo; ctx.fillRect(0, 0, w, h);

    // Ringe (hintere Hälften)
    const ringe = [
      { rx: R * 1.72, ry: R * 0.34, n: -0.12, b: 3.2, a: 0.9, p: 0, perlen: 3 },
      { rx: R * 1.48, ry: R * 0.26, n: 0.08, b: 1.6, a: 0.55, p: 0.37, perlen: 2 },
      { rx: R * 1.95, ry: R * 0.42, n: -0.04, b: 1.2, a: 0.35, p: 0.71, perlen: 2 },
    ];
    for (const g of ringe) ring(cx, cy, g.rx, g.ry, g.n, A, g.b * dpr, g.a + puls * 0.25, false, ringPhase + g.p, g.perlen);

    // Kugel: dunkler Körper mit Rand-Leuchten
    const koerper = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.35, R * 0.1, cx, cy, R);
    koerper.addColorStop(0, "rgba(40, 26, 14, 0.96)"); koerper.addColorStop(0.75, "rgba(12, 8, 5, 0.97)"); koerper.addColorStop(1, "rgba(4, 3, 2, 0.98)");
    ctx.fillStyle = koerper; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
    // Längen-/Breitengrade, ganz zart
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.clip();
    ctx.strokeStyle = `rgba(${A}, 0.10)`; ctx.lineWidth = 1 * dpr;
    for (let k = -2; k <= 2; k++) { const yy = cy + Math.sin(k * 0.5) * R; const rr = Math.cos(k * 0.5) * R; ctx.beginPath(); ctx.ellipse(cx, yy, rr, rr * 0.12, 0, 0, Math.PI * 2); ctx.stroke(); }
    for (let k = 0; k < 6; k++) { const a = ((winkel * 0.999 + k * Math.PI / 6) % Math.PI); ctx.beginPath(); ctx.ellipse(cx, cy, Math.abs(Math.cos(a)) * R, R, 0, 0, Math.PI * 2); ctx.stroke(); }
    ctx.restore();

    // Landpunkte (Lichter der Städte)
    if (pkt) {
      const neigung = 0.32; // Erde leicht nach vorne gekippt
      const cw = Math.cos(winkel), sw = Math.sin(winkel), cn = Math.cos(neigung), sn = Math.sin(neigung);
      const gr = Math.max(1, R / 230) * 1.45;
      for (let i = 0; i < pkt.length; i += 4) {
        const x = pkt[i], y = pkt[i + 1], zz = pkt[i + 2];
        const x1 = x * cw - zz * sw, z1 = x * sw + zz * cw;
        const y2 = y * cn - z1 * sn, z2 = y * sn + z1 * cn;
        if (z2 <= 0.02) continue;
        const hell = pkt[i + 3];
        const kante = Math.min(1, z2 * 1.8);
        const a = Math.min(1, (0.38 + hell * 0.9) * kante);
        ctx.fillStyle = hell > 0.55 ? `rgba(255, 226, 170, ${a})` : `rgba(${A}, ${a})`;
        const s = gr * (hell > 0.55 ? 1.35 : 1);
        ctx.fillRect(cx + x1 * R - s / 2, cy - y2 * R - s / 2, s, s);
      }
    }
    // Lichtkante (Atmosphäre)
    ctx.save();
    ctx.lineWidth = 3 * dpr; ctx.strokeStyle = `rgba(${A}, ${0.75 + puls * 0.25})`;
    ctx.shadowColor = `rgba(${A}, 1)`; ctx.shadowBlur = (22 + puls * 18) * dpr;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    // Glanzlicht oben links
    const glanz = ctx.createRadialGradient(cx - R * 0.45, cy - R * 0.5, 0, cx - R * 0.45, cy - R * 0.5, R * 0.9);
    glanz.addColorStop(0, "rgba(255, 220, 180, 0.10)"); glanz.addColorStop(1, "rgba(255, 220, 180, 0)");
    ctx.fillStyle = glanz; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();

    // Ringe (vordere Hälften)
    for (const g of ringe) ring(cx, cy, g.rx, g.ry, g.n, A, g.b * dpr, g.a + puls * 0.25, true, ringPhase + g.p, g.perlen);
  }

  function globusStart() {
    if (!aktiv()) { laeuft = false; return; }
    canvasBauen();
    groesse();
    if (!laeuft) { laeuft = true; letzt = 0; requestAnimationFrame(malen); }
  }

  // ---------- Diagnose links + „FRIDAY Bereit“ ----------
  const HAKEN = '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8.2"/><path d="M6.2 10.3l2.6 2.6 5-5.2"/></svg>';
  const WARN = '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8.2"/><path d="M10 5.8v5.2M10 14.1v.1"/></svg>';
  let diagGebaut = false;
  function diagBauen() {
    if (diagGebaut) return;
    const panel = $("side-diag-panel");
    if (!panel) return;
    diagGebaut = true;
    const ul = document.createElement("ul");
    ul.id = "kz-diag"; ul.className = "kz-diag";
    ul.innerHTML = zeilen([["System", "Prüfe …", null], ["Netzwerk", "Prüfe …", null], ["Speicher", "–", null], ["CPU", "–", null]]);
    panel.querySelector("h2")?.after(ul);
    const bereit = document.createElement("div");
    bereit.id = "kz-bereit"; bereit.className = "panel side-panel kz-bereit";
    bereit.setAttribute("role", "status");
    bereit.innerHTML = `<svg class="kz-puls" viewBox="0 0 48 24" aria-hidden="true"><path d="M1 13h10l4-9 6 17 5-12 3 4h18"/></svg><span><b>FRIDAY</b><small id="kz-bereit-txt">Bereit</small></span>`;
    panel.after(bereit);
  }
  function zeilen(liste) {
    return liste.map(([name, wert, ok]) => `<li class="${ok === false ? "kz-schlecht" : ok ? "kz-gut" : ""}">${ok === false ? WARN : HAKEN}<span>${name} ${wert}</span></li>`).join("");
  }
  let netzOk = navigator.onLine, letzteDaten = null, letzterStatus = null;
  function diagMalen() {
    const ul = $("kz-diag");
    if (!ul) return;
    const s = letzteDaten;
    const serverDa = Boolean(s) && Date.now() - (s._t || 0) < 60000;
    const liste = [];
    liste.push(["System", serverDa ? (s.cpu?.prozent > 95 || s.ram?.prozent > 97 ? "ausgelastet" : "OK") : "keine Antwort", serverDa && !(s.cpu?.prozent > 95 || s.ram?.prozent > 97)]);
    liste.push(["Netzwerk", netzOk ? "OK" : "offline", netzOk]);
    if (s?.ram) liste.push(["Speicher", `${s.ram.prozent} %`, s.ram.prozent < 92]);
    if (s?.cpu) liste.push(["CPU", `${s.cpu.prozent} %`, s.cpu.prozent < 90]);
    if (s?.gpu) liste.push(["GPU", `${s.gpu.prozent} %`, true]);
    if (letzterStatus && !letzterStatus.agent?.online) liste.push(["Mac-Agent", "getrennt", false]);
    ul.innerHTML = zeilen(liste);
  }
  const ZUSTAND_TEXT = { ruhe: "Bereit", hoert: "Hört zu", denkt: "Denkt nach", spricht: "Spricht" };
  let letzterZustand = "";
  function bereitMalen() {
    const z = zustand();
    if (z === letzterZustand) return;
    letzterZustand = z;
    const t = $("kz-bereit-txt");
    if (t) t.textContent = ZUSTAND_TEXT[z];
    $("kz-bereit")?.setAttribute("data-zustand", z);
  }

  // ---------- Mac-System-Karte: Netzwerk ----------
  const kb = (v) => v == null ? "–" : v >= 1024 ? `${(v / 1024).toLocaleString("de-DE", { maximumFractionDigits: 1 })} MB/s` : `${v} KB/s`;
  function netzMalen() {
    const ringe = $("ka-ringe");
    if (!ringe) return;
    let n = $("kz-netz");
    if (!n || !ringe.contains(n)) {
      n = document.createElement("div");
      n.id = "kz-netz"; n.className = "kz-netz";
      ringe.appendChild(n);
    }
    const d = letzteDaten?.netz;
    n.innerHTML = `<b>Netzwerk</b><span class="kz-hoch">↑ ${kb(d?.raus)}</span><span class="kz-runter">↓ ${kb(d?.rein)}</span>`;
  }

  // Daten kommen von kachel-aufbau.js (holt /api/system/live alle 15 s) – hier nichts doppelt abfragen.
  window.addEventListener("friday-system-live", (e) => {
    letzteDaten = { ...e.detail, _t: Date.now() };
    if (!aktiv()) return;
    diagMalen(); netzMalen();
  });
  window.addEventListener("friday-status", (e) => { letzterStatus = e.detail; if (aktiv()) diagMalen(); });
  window.addEventListener("online", () => { netzOk = true; if (aktiv()) diagMalen(); });
  window.addEventListener("offline", () => { netzOk = false; if (aktiv()) diagMalen(); });

  function anwenden() {
    if (!aktiv()) { laeuft = false; return; }
    diagBauen(); diagMalen(); bereitMalen();
    globusStart();
  }
  function start() {
    anwenden();
    window.addEventListener("friday-settings", anwenden);
    window.addEventListener("storage", (e) => { if (e.key === "friday_design") setTimeout(anwenden, 30); });
    // Zustand (Bereit/Hört zu/…) folgt der Klasse am #reactor
    const r = reactor();
    if (r && window.MutationObserver) new MutationObserver(() => { if (aktiv()) bereitMalen(); }).observe(r, { attributes: true, attributeFilter: ["class"] });
  }
  window.FridayKommando = { anwenden, get punkte() { return punkteBauen()?.length / 4 || 0; } };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
