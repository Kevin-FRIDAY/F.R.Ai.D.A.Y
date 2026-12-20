// Design „Command Center“ (v7.6.0): leuchtende Erde in der Mitte der Startseite – wie auf Kevins Vorlagebild
// (Dashboard: dunkle Erde mit orange glühenden Ländern, Stadtlichtern und Umlaufbahnen).
// Kevin (19.12.): „1 zu 1 wie auf den Bildern“. Wer lieber den Kopf will: Einstellungen → Aussehen →
// „Mitte der Startseite“ (Merker friday_cc_mitte = globus | kopf). Standard: globus.
// Zeichnet auf ein Canvas im Reaktor-Knopf (Antippen spricht weiter mit Friday). Dreht sich langsam,
// pausiert bei verdeckter Seite / im Flüssig-Modus (dann ein stehendes Bild). Gleiche Kartendaten wie
// das Lagezentrum (d3-geo, topojson, world-atlas 110m) – kommen also meist schon aus dem Cache.
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const html = document.documentElement;
  const aktiv = () => html.dataset.design === "command";
  // Kevin (19.12., 22:43): „nicht den Kopf, sondern den Kreis, der aktuell ist“ → die leuchtende Erde bleibt Fridays Kreis
  // in der Mitte (einmalig per Merker friday_cc_mitte_kreis2). Nachrichten-Karten bleiben weg.
  if (localStorage.getItem("friday_cc_mitte_kreis2") !== "1") {
    localStorage.setItem("friday_cc_mitte", "globus");
    localStorage.setItem("friday_cc_mitte_kreis2", "1");
  }
  const modus = () => (localStorage.getItem("friday_cc_mitte") === "kopf" ? "kopf" : "globus");
  const an = () => aktiv() && modus() === "globus";

  let cv = null, ctx = null, geo = null, land = null, grenzen = null, laeuft = false, imBild = true;
  let lambda = -15, letzte = 0, muster = null, ladeVersuch = null;

  function bauen() {
    if (cv) return;
    const reaktor = $("reactor");
    if (!reaktor) return;
    cv = document.createElement("canvas");
    cv.id = "cc-globus";
    cv.className = "cc-nur";
    cv.setAttribute("aria-hidden", "true");
    reaktor.append(cv);
    ctx = cv.getContext("2d");
    if (window.IntersectionObserver) new IntersectionObserver((e) => { imBild = e[e.length - 1].isIntersecting; if (imBild) schleife(); }).observe(cv);
  }

  async function laden() {
    if (land) return true;
    if (!ladeVersuch) {
      ladeVersuch = Promise.all([
        import("https://cdn.jsdelivr.net/npm/d3-geo@3.1.1/+esm"),
        import("https://cdn.jsdelivr.net/npm/topojson-client@3.1.0/+esm"),
        fetch("https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-110m.json").then((r) => r.json()),
      ]).then(([g, topo, welt]) => {
        geo = g;
        land = topo.feature(welt, welt.objects.land);
        grenzen = topo.mesh(welt, welt.objects.countries, (a, b) => a !== b);
        return true;
      }).catch(() => { ladeVersuch = null; return false; });
    }
    return ladeVersuch;
  }

  // Stadtlichter: feines Punktmuster, das nur auf dem Land liegt
  function lichter(px) {
    const c = document.createElement("canvas");
    const s = Math.round(7 * px);
    c.width = s; c.height = s;
    const g = c.getContext("2d");
    const punkte = [[1.2, 1.5], [4.8, 0.8], [3.2, 4.2], [6.2, 5.6], [0.8, 5.8], [5.2, 3]];
    for (const [x, y] of punkte) {
      g.fillStyle = rgba(mix(0, 0.3 + Math.random() * 0.35), 0.55 + Math.random() * 0.45);
      g.beginPath(); g.arc(x * px, y * px, (0.45 + Math.random() * 0.5) * px, 0, Math.PI * 2); g.fill();
    }
    return ctx.createPattern(c, "repeat");
  }

  // Farben folgen der Akzentfarbe (Einstellungen → Aussehen); Standard Neon-Orange.
  let farbe = [255, 106, 0], farbeKey = "";
  function farbeLesen() {
    const t = getComputedStyle(html).getPropertyValue("--akzent-rgb").split(",").map((n) => parseInt(n, 10));
    if (t.length === 3 && t.every(Number.isFinite)) farbe = t;
    const k = farbe.join(",");
    if (k !== farbeKey) { farbeKey = k; muster = null; }
  }
  const mix = (f, w) => farbe.map((c) => Math.round(c + (255 - c) * w)); // w>0 heller
  const dunkel = (f) => farbe.map((c) => Math.round(c * f));
  const rgba = (c, a) => `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${a})`;
  const hex = (c) => "#" + c.map((n) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, "0")).join("");

  function groesse() {
    const r = cv.getBoundingClientRect();
    const px = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(r.width * px)), h = Math.max(1, Math.round(r.height * px));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; muster = null; }
    return { w, h, px };
  }

  function zeichne() {
    if (!ctx || !geo || !land) return;
    const { w, h, px } = groesse();
    farbeLesen();
    if (!muster) muster = lichter(px);
    const r = Math.min(w, h) * 0.42, cx = w / 2, cy = h / 2;
    const proj = geo.geoOrthographic().translate([cx, cy]).scale(r).rotate([lambda, -18, 0]).clipAngle(90).precision(0.6);
    const pfad = geo.geoPath(proj, ctx);
    ctx.clearRect(0, 0, w, h);

    // Leuchten um die Erde
    const halo = ctx.createRadialGradient(cx, cy, r * 0.9, cx, cy, r * 1.25);
    halo.addColorStop(0, rgba(farbe, .95));
    halo.addColorStop(0.35, rgba(farbe, .42));
    halo.addColorStop(1, rgba(farbe, 0));
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(cx, cy, r * 1.25, 0, Math.PI * 2); ctx.fill();

    // Meer: fast schwarz mit warmem Schimmer
    const meer = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.35, r * 0.1, cx, cy, r);
    meer.addColorStop(0, hex(dunkel(0.1))); meer.addColorStop(0.7, hex(dunkel(0.03))); meer.addColorStop(1, "#000");
    ctx.fillStyle = meer;
    ctx.beginPath(); pfad({ type: "Sphere" }); ctx.fill();

    // Gradnetz
    ctx.strokeStyle = rgba(mix(0, .2), .09); ctx.lineWidth = 0.8 * px;
    ctx.beginPath(); pfad(geo.geoGraticule10()); ctx.stroke();

    // Land: glühendes Orange + Stadtlichter
    const lg = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    lg.addColorStop(0, hex(dunkel(0.54))); lg.addColorStop(0.5, hex(dunkel(0.3))); lg.addColorStop(1, hex(dunkel(0.11)));
    ctx.fillStyle = lg;
    ctx.beginPath(); pfad(land); ctx.fill();
    ctx.save();
    ctx.beginPath(); pfad(land); ctx.clip();
    ctx.fillStyle = muster; ctx.fillRect(0, 0, w, h);
    ctx.restore();
    ctx.strokeStyle = rgba(mix(0, .15), .6); ctx.lineWidth = 0.6 * px;
    ctx.beginPath(); pfad(grenzen); ctx.stroke();
    ctx.shadowColor = rgba(mix(0, .15), .9); ctx.shadowBlur = 6 * px;
    ctx.strokeStyle = rgba(mix(0, .2), 1); ctx.lineWidth = 1 * px;
    ctx.beginPath(); pfad(land); ctx.stroke();
    ctx.shadowBlur = 0;

    // Schatten unten rechts + Lichtkante oben links
    const schatten = ctx.createRadialGradient(cx + r * 0.35, cy - r * 0.3, r * 0.2, cx, cy, r * 1.05);
    schatten.addColorStop(0, "rgba(0,0,0,0)"); schatten.addColorStop(0.7, "rgba(0,0,0,.2)"); schatten.addColorStop(1, "rgba(0,0,0,.65)");
    ctx.fillStyle = schatten;
    ctx.beginPath(); pfad({ type: "Sphere" }); ctx.fill();
    const kante = ctx.createLinearGradient(cx - r, cy, cx + r, cy);
    kante.addColorStop(0, rgba(farbe, .4)); kante.addColorStop(1, rgba(mix(0, .4), 1));
    ctx.strokeStyle = kante; ctx.lineWidth = 2.8 * px;
    ctx.shadowColor = rgba(farbe, 1); ctx.shadowBlur = 28 * px;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    ctx.shadowBlur = 0;
  }

  function schleife(t = performance.now()) {
    if (laeuft) return;
    const fluessig = html.classList.contains("perf-fluessig");
    if (!an() || !imBild || document.hidden || !land) return;
    laeuft = true;
    requestAnimationFrame((jetzt) => {
      laeuft = false;
      if (!an()) return;
      if (jetzt - letzte >= 33) { // ~30 Bilder/s reichen für eine langsame Drehung
        lambda = (lambda + (letzte ? (jetzt - letzte) * 0.004 : 0)) % 360;
        letzte = jetzt;
        zeichne();
      }
      if (!fluessig) schleife(jetzt);
    });
    void t;
  }

  async function zustand() {
    html.classList.toggle("cc-globus", an());
    if (!an()) return;
    bauen();
    if (await laden()) { letzte = 0; zeichne(); schleife(); }
  }

  function start() {
    const sel = $("set-cc-mitte");
    if (sel) {
      sel.value = modus();
      sel.addEventListener("change", () => window.FridayCommandGlobus.setze(sel.value));
    }
    zustand();
    new MutationObserver(zustand).observe(html, { attributes: true, attributeFilter: ["data-design", "class"] });
    window.addEventListener("storage", (e) => { if (e.key === "friday_cc_mitte") zustand(); });
    window.addEventListener("friday-theme", () => setTimeout(() => { if (an()) zeichne(); }, 40)); // neue Akzentfarbe sofort
    window.addEventListener("friday-settings", zustand);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) schleife(); });
    window.addEventListener("resize", () => { if (an()) zeichne(); });
  }
  window.FridayCommandGlobus = {
    modus,
    setze: (m) => { localStorage.setItem("friday_cc_mitte", m === "kopf" ? "kopf" : "globus"); zustand(); },
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
  else start();
})();
