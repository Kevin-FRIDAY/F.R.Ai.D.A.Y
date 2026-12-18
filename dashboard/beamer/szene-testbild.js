// Beamer-Szene „Testbild“: zum Ausrichten und Kalibrieren. Gitter (5 % / 25 %), Mittelkreuz, großer Kreis
// (wird er ein Ei, ist das Bild verzerrt), Eckmarken 1–4 (Reihenfolge wie beim Ecken-Editor: oben links,
// oben rechts, unten rechts, unten links), Farbbalken, Graustufen und die Auflösung.
(() => {
  "use strict";
  window.BeamerSzenen = window.BeamerSzenen || {};
  const ORANGE = "#ff8a1e", TUERKIS = "#4fd8ff";

  window.BeamerSzenen.testbild = {
    start(host) {
      const canvas = document.createElement("canvas");
      canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;background:#000";
      host.appendChild(canvas);
      const g = canvas.getContext("2d");

      function zeichne() {
        const dpr = Math.min(3, window.devicePixelRatio || 1);
        const w = host.clientWidth || window.innerWidth, h = host.clientHeight || window.innerHeight;
        canvas.width = Math.max(1, Math.round(w * dpr)); canvas.height = Math.max(1, Math.round(h * dpr));
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.fillStyle = "#000"; g.fillRect(0, 0, w, h);
        const px = 1 / dpr; // ein echter Bildpunkt
        // Gitter: fein alle 5 %, kräftig alle 25 %
        for (let i = 0; i <= 20; i++) {
          const dick = i % 5 === 0;
          g.strokeStyle = dick ? "rgba(79,216,255,.85)" : "rgba(79,216,255,.28)";
          g.lineWidth = dick ? 2 : 1;
          const x = Math.round((w * i) / 20) + 0.5, y = Math.round((h * i) / 20) + 0.5;
          g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
        }
        const cx = w / 2, cy = h / 2, m = Math.min(w, h);
        // großer Kreis + kleiner Kreis + Mittelkreuz
        g.strokeStyle = ORANGE; g.lineWidth = 3;
        g.beginPath(); g.arc(cx, cy, m * 0.45, 0, Math.PI * 2); g.stroke();
        g.lineWidth = 2;
        g.beginPath(); g.arc(cx, cy, m * 0.15, 0, Math.PI * 2); g.stroke();
        g.strokeStyle = "#fff"; g.lineWidth = 2;
        g.beginPath(); g.moveTo(cx - m * 0.06, cy); g.lineTo(cx + m * 0.06, cy); g.moveTo(cx, cy - m * 0.06); g.lineTo(cx, cy + m * 0.06); g.stroke();
        // Farbbalken oben in der Mitte
        const farben = ["#ffffff", "#ffff00", "#00ffff", "#00ff00", "#ff00ff", "#ff0000", "#0000ff", "#000000"];
        const bw = w * 0.5, bh = h * 0.09, bx = (w - bw) / 2, by = h * 0.14;
        farben.forEach((f, i) => { g.fillStyle = f; g.fillRect(bx + (bw / farben.length) * i, by, bw / farben.length + px, bh); });
        // Graustufen-Treppe unten in der Mitte (11 Stufen 0–100 %)
        const gy = h * 0.77;
        for (let i = 0; i <= 10; i++) { const v = Math.round((i / 10) * 255); g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(bx + (bw / 11) * i, gy, bw / 11 + px, bh); }
        g.strokeStyle = "rgba(255,255,255,.5)"; g.lineWidth = 1;
        g.strokeRect(bx + 0.5, by + 0.5, bw, bh); g.strokeRect(bx + 0.5, gy + 0.5, bw, bh);
        // Text knapp unter der Mitte (Mittelkreuz bleibt frei)
        g.textAlign = "center"; g.textBaseline = "middle";
        const fs = Math.max(16, m * 0.04), ty = (cy + m * 0.15 + h * 0.77) / 2; // zwischen kleinem Kreis und Graustufen
        g.fillStyle = "rgba(0,0,0,.8)"; g.fillRect(cx - fs * 6.6, ty - fs * 1.35, fs * 13.2, fs * 2.75);
        g.font = `700 ${Math.round(fs)}px system-ui, -apple-system, sans-serif`;
        g.fillStyle = ORANGE; g.fillText("Friday Beamer-Testbild", cx, ty - fs * 0.5);
        g.font = `600 ${Math.round(fs * 0.75)}px ui-monospace, Menlo, monospace`;
        g.fillStyle = TUERKIS; g.fillText(`${Math.round(w * dpr)} × ${Math.round(h * dpr)}`, cx, ty + fs * 0.7);
        // Eckmarken 1–4 (TL, TR, BR, BL)
        const ecken = [[0, 0, 1, 1], [w, 0, -1, 1], [w, h, -1, -1], [0, h, 1, -1]];
        const l = m * 0.09, ef = Math.max(18, m * 0.07);
        ecken.forEach(([x, y, sx, sy], i) => {
          g.strokeStyle = ORANGE; g.lineWidth = 6;
          g.beginPath(); g.moveTo(x + sx * 3, y + sy * l); g.lineTo(x + sx * 3, y + sy * 3); g.lineTo(x + sx * l, y + sy * 3); g.stroke();
          g.font = `800 ${Math.round(ef)}px system-ui, -apple-system, sans-serif`;
          g.fillStyle = "#fff";
          g.fillText(String(i + 1), x + sx * l * 0.85, y + sy * l * 0.85);
        });
        // Rand: genau 1 Bildpunkt weiß
        g.strokeStyle = "#fff"; g.lineWidth = px;
        g.strokeRect(px / 2, px / 2, w - px, h - px);
      }
      let warte = 0;
      const ro = new ResizeObserver(() => { cancelAnimationFrame(warte); warte = requestAnimationFrame(zeichne); });
      ro.observe(host);
      zeichne();
      return { stop() { cancelAnimationFrame(warte); ro.disconnect(); canvas.remove(); }, update() {} };
    },
  };
})();
