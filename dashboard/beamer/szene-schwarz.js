// Beamer-Szene „schwarz“: Wand dunkel (Beamer zeigt kein Licht). Nur ein winziger, kaum sichtbarer
// Punkt unten rechts atmet langsam, damit man sieht, dass die Seite noch läuft.
(() => {
  "use strict";
  window.BeamerSzenen = window.BeamerSzenen || {};
  window.BeamerSzenen.schwarz = {
    start(host) {
      host.style.background = "#000";
      const punkt = document.createElement("div");
      punkt.setAttribute("aria-hidden", "true");
      punkt.style.cssText = "position:absolute;right:14px;bottom:14px;width:3px;height:3px;border-radius:50%;background:#ff8a1e;opacity:.06;transition:opacity 2s ease-in-out";
      host.appendChild(punkt);
      let an = false;
      const takt = setInterval(() => { an = !an; punkt.style.opacity = an ? "0.12" : "0.04"; }, 2500);
      return {
        stop() { clearInterval(takt); punkt.remove(); host.style.background = ""; },
        update() {},
      };
    },
  };
})();
