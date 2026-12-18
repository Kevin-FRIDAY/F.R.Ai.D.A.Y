// Beamer-Szene „Uhr“: riesige Uhrzeit mit leuchtendem Sekunden-Ring, Datum und (falls erreichbar) Wetter.
// Auf Schwarz, damit der Beamer drumherum kein Licht wirft. Aus 3 m Entfernung lesbar.
(() => {
  "use strict";
  window.BeamerSzenen = window.BeamerSzenen || {};
  const ORANGE = "#ff8a1e", TUERKIS = "#4fd8ff";

  window.BeamerSzenen.uhr = {
    start(host, _daten, ctx) {
      const canvas = document.createElement("canvas");
      canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;background:#000";
      host.appendChild(canvas);
      const g = canvas.getContext("2d");
      let w = 0, h = 0, dpr = 1, raf = 0, aus = false, wetter = null, wetterTimer = 0;

      function groesse() {
        dpr = Math.min(2, window.devicePixelRatio || 1);
        w = host.clientWidth || window.innerWidth; h = host.clientHeight || window.innerHeight;
        canvas.width = Math.max(1, Math.round(w * dpr)); canvas.height = Math.max(1, Math.round(h * dpr));
      }
      const ro = new ResizeObserver(groesse);
      ro.observe(host); groesse();

      async function holeWetter() {
        try {
          const r = await ctx.api("/api/weather");
          const d = r.ok ? await r.json() : null;
          wetter = d && !d.error && d.jetzt ? `${Math.round(d.jetzt.temperatur)}° · ${d.jetzt.wetter || ""}${d.ort ? " · " + d.ort : ""}` : null;
        } catch { wetter = null; } // ohne Internet einfach weglassen
        if (!aus) wetterTimer = setTimeout(holeWetter, 10 * 60 * 1000);
      }
      holeWetter();

      const zwei = (n) => String(n).padStart(2, "0");
      function zeichne() {
        if (aus) return;
        const now = new Date();
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.fillStyle = "#000"; g.fillRect(0, 0, w, h);
        const cx = w / 2, cy = h * 0.44, r = Math.min(w * 0.42, h * 0.38);
        // Ring: dunkle Spur + leuchtender Sekunden-Bogen + Minuten-Striche
        g.lineCap = "round";
        g.strokeStyle = "rgba(79,216,255,.14)"; g.lineWidth = r * 0.025;
        g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
        for (let i = 0; i < 60; i++) {
          const a = (i / 60) * Math.PI * 2 - Math.PI / 2, lang = i % 5 === 0;
          const r1 = r * (lang ? 0.9 : 0.94), r2 = r * 0.97;
          g.strokeStyle = lang ? "rgba(79,216,255,.7)" : "rgba(79,216,255,.25)"; g.lineWidth = lang ? r * 0.012 : r * 0.005;
          g.beginPath(); g.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); g.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2); g.stroke();
        }
        const sek = now.getSeconds() + now.getMilliseconds() / 1000;
        const ende = -Math.PI / 2 + (sek / 60) * Math.PI * 2;
        g.save();
        g.shadowColor = ORANGE; g.shadowBlur = r * 0.08;
        g.strokeStyle = ORANGE; g.lineWidth = r * 0.03;
        g.beginPath(); g.arc(cx, cy, r, -Math.PI / 2, ende); g.stroke();
        g.fillStyle = "#fff";
        g.beginPath(); g.arc(cx + Math.cos(ende) * r, cy + Math.sin(ende) * r, r * 0.03, 0, Math.PI * 2); g.fill();
        g.restore();
        // Uhrzeit
        const zeit = `${zwei(now.getHours())}:${zwei(now.getMinutes())}`;
        g.textAlign = "center"; g.textBaseline = "middle";
        g.font = `700 ${Math.round(r * 0.62)}px ui-monospace, Menlo, monospace`;
        g.save(); g.shadowColor = ORANGE; g.shadowBlur = r * 0.1; g.fillStyle = "#ffd2a6";
        g.fillText(zeit, cx, cy); g.restore();
        // Datum + Wetter unter dem Ring
        const datum = now.toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
        const fs = Math.max(18, Math.min(w, h) * 0.055);
        g.font = `600 ${Math.round(fs)}px system-ui, -apple-system, sans-serif`;
        g.fillStyle = TUERKIS; g.save(); g.shadowColor = TUERKIS; g.shadowBlur = fs * 0.4;
        g.fillText(datum, cx, Math.min(h - fs * 2.2, cy + r + fs * 1.1)); g.restore();
        if (wetter) {
          g.font = `500 ${Math.round(fs * 0.7)}px system-ui, -apple-system, sans-serif`;
          g.fillStyle = "rgba(255,255,255,.75)";
          g.fillText(wetter, cx, Math.min(h - fs * 0.9, cy + r + fs * 2.2));
        }
        raf = requestAnimationFrame(zeichne);
      }
      raf = requestAnimationFrame(zeichne);

      return {
        stop() { aus = true; cancelAnimationFrame(raf); clearTimeout(wetterTimer); ro.disconnect(); canvas.remove(); },
        update() {},
      };
    },
  };
})();
