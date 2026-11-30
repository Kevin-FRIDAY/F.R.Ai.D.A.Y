// Friday Face Intelligence – Bedienoberfläche für lokale Datenschutz-Einstellungen.
(() => {
  "use strict";
  const panel = document.getElementById("face-intelligence-panel");
  if (!panel || !window.Friday?.api) return;
  const state = document.getElementById("face-intelligence-state");
  const enabled = document.getElementById("face-intelligence-enabled");
  let busy = false;
  const show = (s) => {
    enabled.checked = s.enabled === true;
    state.textContent = s.enabled ? `Aktiv · ${s.mode} · lokal` : "Deaktiviert · lokal";
    panel.querySelectorAll("[data-face-mode]").forEach((b) => {
      const mode = b.dataset.faceMode;
      b.classList.toggle("primary", mode === s.mode);
      if (mode === "recognition") b.disabled = true;
    });
  };
  async function load() {
    try {
      const r = await window.Friday.api("/api/face-intelligence");
      const s = await r.json();
      if (!r.ok) throw new Error(s.error || "Status nicht verfügbar");
      show(s);
    } catch (e) { state.textContent = `Nicht erreichbar: ${e.message}`; }
  }
  async function update(data) {
    if (busy) return;
    busy = true;
    panel.querySelectorAll("button,input").forEach((el) => { el.disabled = true; });
    try {
      const r = await window.Friday.api("/api/face-intelligence", {
        method: "PATCH", body: JSON.stringify(data)
      });
      const s = await r.json();
      if (!r.ok) throw new Error(s.error || "Einstellung fehlgeschlagen");
      show(s);
    } catch (e) { state.textContent = e.message; await load(); }
    finally {
      busy = false;
      panel.querySelectorAll("[data-face-mode]").forEach((b) => { b.disabled = b.dataset.faceMode === "recognition"; });
      enabled.disabled = false;
    }
  }
  enabled.addEventListener("change", () => update({ enabled: enabled.checked }));
  panel.querySelectorAll("[data-face-mode]").forEach((b) => b.addEventListener("click", () => update({ mode: b.dataset.faceMode })));
  load();
})();
