// Beamer-Szene „kopf“: Fridays 3D-Kopf (dashboard/face.js) groß an der Wand.
// face.js sucht beim Laden #face-host und #reactor und lässt sich nicht wieder abbauen. Darum:
// beim ersten Start beide Elemente anlegen und face.js einmal nachladen; bei stop() nur verstecken,
// beim nächsten Start wieder in den neuen Host hängen. face.js selbst bleibt unverändert.
(() => {
  "use strict";
  window.BeamerSzenen = window.BeamerSzenen || {};
  const LABEL = { "": "", listening: "Ich h\u00f6re", thinking: "Denke nach", speaking: "" };
  let faceHost = null, reaktor = null, geladen = false;

  function vorbereiten() {
    if (faceHost) return;
    // Hilfs-Element, aus dessen Klasse face.js liest, ob Friday hört/denkt/spricht (volle Bildrate).
    reaktor = document.getElementById("reactor");
    if (!reaktor) {
      reaktor = document.createElement("div");
      reaktor.id = "reactor";
      reaktor.hidden = true;
      reaktor.setAttribute("aria-hidden", "true");
      document.body.appendChild(reaktor);
    }
    faceHost = document.createElement("div");
    faceHost.id = "face-host";
    faceHost.setAttribute("aria-hidden", "true");
    faceHost.style.cssText = "position:absolute;inset:0;width:100%;height:100%";
  }

  function ladeFace() {
    if (geladen) return;
    geladen = true;
    const s = document.createElement("script");
    s.src = "face.js"; // relativ zu beamer.html (dashboard/); face.js lädt bei Bedarf selbst face2d.js
    document.body.appendChild(s);
  }

  window.BeamerSzenen.kopf = {
    start(host, daten, ctx) {
      vorbereiten();
      host.style.background = "#000";
      faceHost.style.display = "";
      host.appendChild(faceHost); // erst einhängen, dann face.js laden (es misst die Größe)
      ladeFace();
      window.dispatchEvent(new Event("resize")); // nach dem Umhängen neu messen

      const wort = document.createElement("div");
      wort.style.cssText = "position:absolute;left:0;right:0;bottom:6%;text-align:center;font:600 clamp(24px,4vw,80px) ui-monospace,Menlo,monospace;letter-spacing:.3em;text-transform:uppercase;color:#ffb366;text-shadow:0 0 18px #ff8a1e;pointer-events:none";
      host.appendChild(wort);

      let war = "";
      const setze = (m) => {
        m = m || "";
        reaktor.className = m;
        wort.textContent = LABEL[m] || "";
        const ff = window.FridayFace;
        if (ff) {
          if (m === "speaking") ff.talk(true);
          else if (war === "speaking") ff.talk(false);
        }
        war = m;
      };
      setze(ctx?.modus?.() || "");
      const abmelden = ctx?.onModus?.(setze);
      // Falls face.js beim ersten Modus noch nicht fertig war: einmal nachziehen.
      const nach = setTimeout(() => { if (war === "speaking") window.FridayFace?.talk(true); }, 1500);

      return {
        stop() {
          clearTimeout(nach);
          abmelden?.();
          window.FridayFace?.stop?.();
          reaktor.className = "";
          faceHost.style.display = "none"; // face.js pausiert sich, wenn nicht sichtbar
          document.body.appendChild(faceHost);
          wort.remove();
          host.style.background = "";
        },
        update() {},
      };
    },
  };
})();
