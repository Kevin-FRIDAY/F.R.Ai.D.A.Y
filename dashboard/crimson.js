// 07 Crimson (v7.7.0): Zusatzteile für das Schwarz-Rot-Design (Aussehen in crimson.css).
//   • Zielrahmen mit Fadenkreuz-Strichen um Fridays Kopf (.cr-zier)
//   • schmale Statuszeile unten am Mac (.cr-ticker) – zeigt nur echte Werte aus der Kopfleiste
// Der neue Aufbau (Leiste oben, Kopf links, Datenspalte rechts, Dock unten) ist reines CSS in crimson.css.
// Wird nur im Design „crimson“ gebaut und beim Wechsel auf ein anderes Design wieder entfernt.
(() => {
  "use strict";
  const istAn = () => document.documentElement.dataset.design === "crimson";
  let uhr = null;

  const txt = (id) => (document.getElementById(id)?.querySelector("b")?.textContent || "").trim();

  function zierBauen() {
    const r = document.getElementById("reactor");
    if (!r || r.querySelector(".cr-zier")) return;
    const z = document.createElement("span");
    z.className = "cr-zier";
    z.setAttribute("aria-hidden", "true");
    z.innerHTML = "<i></i><i></i><i></i><i></i><b></b><b></b><b></b><b></b>";
    r.appendChild(z);
  }

  function tickerMalen() {
    const t = document.querySelector(".cr-ticker");
    if (!t) return;
    const jetzt = new Date();
    const zeit = jetzt.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
    const teile = [
      '<span class="cr-live"><b>Live</b></span>',
      `<span>Zeit <i>${zeit}</i></span>`,
    ];
    const mac = txt("hb-mac"), energie = txt("hb-energie"), version = txt("hb-ver") || (document.getElementById("hb-version")?.textContent || "").trim();
    if (mac && mac !== "–") teile.push(`<span>Mac <i>${esc(mac)}</i></span>`);
    if (energie && energie !== "–") teile.push(`<span>Energie <i>${esc(energie)}</i></span>`);
    if (version && version !== "-") teile.push(`<span>Version <i>${esc(version)}</i></span>`);
    teile.push("<span><b>07</b> Crimson</span>");
    t.innerHTML = teile.join("");
  }
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  function tickerBauen() {
    if (document.querySelector(".cr-ticker")) return;
    const t = document.createElement("div");
    t.className = "cr-ticker";
    t.setAttribute("aria-hidden", "true");
    document.body.appendChild(t);
    tickerMalen();
    clearInterval(uhr);
    uhr = setInterval(() => { if (!document.hidden) tickerMalen(); }, 10000);
  }

  function abbauen() {
    document.querySelectorAll(".cr-zier, .cr-ticker").forEach((el) => el.remove());
    clearInterval(uhr); uhr = null;
  }

  // Navigation zeigt bei schmalen Fenstern nur Symbole → Namen als Tooltip
  function titelSetzen() {
    document.querySelectorAll(".side-nav .nav-item").forEach((b) => { if (!b.title) b.title = b.textContent.trim(); });
  }

  function pruefen() { if (istAn()) { zierBauen(); tickerBauen(); titelSetzen(); } else abbauen(); }

  // Design-Wechsel (designs.js setzt data-design am <html>) sofort mitnehmen
  new MutationObserver(pruefen).observe(document.documentElement, { attributes: true, attributeFilter: ["data-design"] });
  window.addEventListener("friday-settings", pruefen);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", pruefen); else pruefen();
})();
