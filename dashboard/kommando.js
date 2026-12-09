// Design „Kommandozentrale“ (v5.5.0, überarbeitet v5.6.0 nach Kevins Rückmeldung):
//   • wieder mit Fridays Kopf in der Mitte (kein Globus), Diagnose links wie vorher
//   • kräftigerer Hintergrund: Nacht-Skyline hinter dem Kopf (CSS in kommando.css)
//   • Mac-System-Ringe in Ampelfarben: bis 30 % grün, 30–70 % orange, ab 70 % rot; dazu Netzwerk ↑↓
//   • „Welt live“ (oben links) und „Gesichert“ (oben rechts) ausgeblendet (CSS)
// Aktiv nur bei html[data-design="kommando"].
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const aktiv = () => document.documentElement.dataset.design === "kommando";

  /** Ampelstufe für einen Prozentwert. */
  const ampel = (p) => (!Number.isFinite(p) ? "" : p < 30 ? "gruen" : p < 70 ? "orange" : "rot");

  // Ringe einfärben: der Wert steht im <b> („36%“)
  function ringeFaerben() {
    document.querySelectorAll("#ka-ringe .ka-ring").forEach((r) => {
      r.dataset.ampel = ampel(parseInt(r.querySelector("b")?.textContent || "", 10));
    });
  }

  let letzteDaten = null;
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

  // Daten kommen von kachel-aufbau.js (holt /api/system/live alle 15 s), nach dem Neuzeichnen der Ringe.
  window.addEventListener("friday-system-live", (e) => {
    letzteDaten = e.detail;
    ringeFaerben();
    if (aktiv()) netzMalen();
  });

  window.FridayKommando = { ampel };
})();
