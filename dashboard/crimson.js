// 07 Crimson (v7.7.0): Zusatzteile für das Schwarz-Rot-Design „Reaktor“ (Aussehen in crimson.css).
//   • roter Arc-Reaktor mit Ringen um Fridays Kopf (.cr-reaktor) – Beschriftung zeigt nur echte Werte aus der Kopfleiste
//   • leuchtender Gitter-Boden unten (.cr-boden)
//   • Tafeln bekommen die Klasse .cr-holo (Holo-Optik)
// Der Aufbau selbst (Tafeln links/rechts, Reaktor in der Mitte, Navigation unten) ist reines CSS in crimson.css.
// Wird nur im Design „crimson“ gebaut und beim Wechsel auf ein anderes Design wieder entfernt.
(() => {
  "use strict";
  const istAn = () => document.documentElement.dataset.design === "crimson";
  const SVG = "http://www.w3.org/2000/svg";
  const HOLO = ["#weather", "#panel-heute", ".quick", ".side-nav > .side-panel:nth-child(2)", "#panel-status", "#panel-backup", "#side-diag-panel", "#panel-proc"];
  let uhr = null;

  const wert = (id) => (document.getElementById(id)?.querySelector("b")?.textContent || "").trim();
  const gueltig = (s) => s && s !== "–" && s !== "-";

  // Ringe wie im Entwurf: innerer Kreis, Strich-Kranz, Bögen, gepunkteter Ring, Segment-Ring außen
  function reaktorBauen() {
    const r = document.getElementById("reactor");
    if (!r || r.querySelector(".cr-reaktor")) return;
    const s = document.createElementNS(SVG, "svg");
    s.setAttribute("class", "cr-reaktor");
    s.setAttribute("viewBox", "-380 -380 760 760");
    s.setAttribute("fill", "none");
    s.setAttribute("aria-hidden", "true");
    s.innerHTML = `
      <circle r="200" stroke-width="2"/>
      <g class="cr-dreh2"><circle r="214" stroke-width="10" stroke-dasharray="3 9" opacity=".8"/></g>
      <circle r="240" stroke-width="1" opacity=".6"/>
      <g class="cr-dreh"><path d="M 0 -270 A 270 270 0 0 1 233.8 135" stroke-width="5"/>
        <path d="M -233.8 135 A 270 270 0 0 1 -150 -224.5" stroke-width="5" opacity=".7"/></g>
      <circle r="300" stroke-width="1" stroke-dasharray="1 5" opacity=".7"/>
      <circle r="335" stroke-width="22" stroke-dasharray="60 14" opacity=".22"/>
      <path d="M 335 0 A 335 335 0 0 1 0 335" stroke-width="22" stroke-dasharray="60 14" opacity=".9"/>
      <g stroke-width="2"><line x1="-375" y1="0" x2="-350" y2="0"/><line x1="350" y1="0" x2="375" y2="0"/></g>
      <g font-size="15">
        <text x="0" y="-284" text-anchor="middle">◆ FRIDAY BEREIT ◆</text>
        <text class="cr-w1" x="-250" y="-160" text-anchor="end"></text>
        <text class="cr-w2" x="250" y="-160"></text>
        <text class="cr-w3" x="-250" y="175" text-anchor="end"></text>
        <text class="cr-w4" x="250" y="175"></text>
      </g>`;
    r.appendChild(s);
    werteMalen();
    clearInterval(uhr);
    uhr = setInterval(() => { if (!document.hidden) werteMalen(); }, 10000);
  }

  // Beschriftung am Ring: Energie, Mac, Sicherung, Version – leer, solange kein Wert da ist
  function werteMalen() {
    const s = document.querySelector(".cr-reaktor");
    if (!s) return;
    const ver = (document.getElementById("hb-version")?.textContent || "").trim();
    const setze = (k, t) => { const el = s.querySelector(k); if (el) el.textContent = t; };
    const energie = wert("hb-energie"), mac = wert("hb-mac"), sich = wert("hb-backup");
    setze(".cr-w1", gueltig(energie) ? `ENERGIE ${energie}` : "");
    setze(".cr-w2", gueltig(mac) ? `MAC ${mac}` : "");
    setze(".cr-w3", gueltig(sich) ? `SICHER ${sich}` : "");
    setze(".cr-w4", gueltig(ver) ? `v${ver}` : "");
  }

  function bodenBauen() {
    if (document.querySelector(".cr-boden")) return;
    const b = document.createElement("div");
    b.className = "cr-boden";
    b.setAttribute("aria-hidden", "true");
    b.appendChild(document.createElement("i"));
    document.body.prepend(b);
  }

  function holoSetzen(an) {
    HOLO.forEach((q) => document.querySelectorAll(q).forEach((el) => el.classList.toggle("cr-holo", an)));
  }


  // ---- Navigation als 3D-Karussell (Kevin 20.12.: „Menüpunkte kommen von hinten nach vorne und drehen sich im Kreis“) ----
  // Nur am Mac (ab 901px). Erst fliegen die Punkte nacheinander aus der Tiefe heran, dann kreisen sie langsam
  // auf einer flachen Ellipse. Maus drüber (oder Tastatur-Fokus) → Karussell hält an, damit man bequem klicken kann.
  const kar = { an: false, raf: 0, winkel: 0, start: 0, zuletzt: 0, pause: false, panel: null };
  const breit = window.matchMedia("(min-width: 901px)");
  const ruhig = () => document.documentElement.classList.contains("perf-fluessig") || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const navPunkte = () => kar.panel ? [...kar.panel.querySelectorAll(".nav-item")].filter((b) => b.offsetParent !== null || b.style.transform) : [];

  function karussellMalen(t) {
    const p = kar.panel; if (!p) return;
    const items = navPunkte(); const n = items.length; if (!n) return;
    const rx = Math.max(160, Math.min(380, p.clientWidth / 2 - 70)), ry = Math.min(24, p.clientHeight / 2 - 20);
    const dt = kar.zuletzt ? Math.min(64, t - kar.zuletzt) : 16; kar.zuletzt = t;
    if (!kar.pause && !ruhig()) kar.winkel += dt * 0.0002;   // eine Runde ≈ 31 s
    items.forEach((b, i) => {
      const a = kar.winkel + (i / n) * Math.PI * 2;
      const z = Math.cos(a);                       // 1 = vorne, -1 = hinten
      const x = Math.sin(a) * rx, y = z * ry;
      let s = 0.62 + 0.38 * (z + 1) / 2, o = 0.35 + 0.65 * (z + 1) / 2;
      // Heranfliegen: jeder Punkt startet weit hinten (klein, unscharf) und kommt nacheinander nach vorne
      const f = Math.min(1, Math.max(0, (t - kar.start - i * 140) / 900));
      const e = 1 - Math.pow(1 - f, 3);
      const flugY = (1 - e) * 160, flugS = 0.15 + 0.85 * e;   // Kevin: von unten nach oben
      b.style.transform = `translate(-50%, -50%) translate(${x.toFixed(1)}px, ${(y + flugY).toFixed(1)}px) scale(${(s * flugS).toFixed(3)})`;
      b.style.opacity = (o * e).toFixed(3);
      b.style.filter = e < 1 ? `blur(${((1 - e) * 6).toFixed(1)}px)` : (z < -0.2 ? "blur(.6px)" : "");
      b.style.zIndex = String(Math.round((z + 1) * 50));
      b.classList.toggle("cr-vorne", z > 0.75 && e >= 1);
    });
  }
  function karussellLauf(t) { if (!kar.an) return; if (!document.hidden) karussellMalen(t); kar.raf = requestAnimationFrame(karussellLauf); }
  function karussellAn() {
    if (kar.an || !breit.matches) return;
    kar.panel = document.querySelector(".side-nav > .side-panel:first-child");
    if (!kar.panel) return;
    kar.an = true; kar.panel.classList.add("cr-karussell");
    kar.start = performance.now(); kar.zuletzt = 0; kar.winkel = 0;
    kar.panel.addEventListener("mouseenter", karPause); kar.panel.addEventListener("mouseleave", karWeiter);
    kar.panel.addEventListener("focusin", karPause); kar.panel.addEventListener("focusout", karWeiter);
    kar.raf = requestAnimationFrame(karussellLauf);
  }
  function karPause() { kar.pause = true; }
  function karWeiter() { kar.pause = false; }
  function karussellAus() {
    if (!kar.an) return;
    kar.an = false; cancelAnimationFrame(kar.raf);
    const p = kar.panel;
    if (p) {
      p.classList.remove("cr-karussell");
      p.removeEventListener("mouseenter", karPause); p.removeEventListener("mouseleave", karWeiter);
      p.removeEventListener("focusin", karPause); p.removeEventListener("focusout", karWeiter);
      p.querySelectorAll(".nav-item").forEach((b) => { b.style.transform = b.style.opacity = b.style.filter = b.style.zIndex = ""; b.classList.remove("cr-vorne"); });
    }
    kar.panel = null; kar.pause = false;
  }
  breit.addEventListener("change", () => { if (istAn() && breit.matches) karussellAn(); else karussellAus(); });

  function abbauen() {
    document.querySelectorAll(".cr-reaktor, .cr-boden, .cr-zier, .cr-ticker").forEach((el) => el.remove());
    holoSetzen(false);
    karussellAus();
    clearInterval(uhr); uhr = null;
  }

  // Navigation zeigt bei schmalen Fenstern nur Symbole → Namen als Tooltip
  function titelSetzen() {
    document.querySelectorAll(".side-nav .nav-item").forEach((b) => { if (!b.title) b.title = b.textContent.trim(); });
  }

  function pruefen() { if (istAn()) { reaktorBauen(); bodenBauen(); holoSetzen(true); titelSetzen(); karussellAn(); } else abbauen(); }

  // Design-Wechsel (designs.js setzt data-design am <html>) sofort mitnehmen
  new MutationObserver(pruefen).observe(document.documentElement, { attributes: true, attributeFilter: ["data-design"] });
  window.addEventListener("friday-settings", pruefen);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", pruefen); else pruefen();
})();
