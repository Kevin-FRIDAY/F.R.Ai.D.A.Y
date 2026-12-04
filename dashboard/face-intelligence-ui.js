// Friday Face Intelligence – Bedienoberfläche für lokale Datenschutz-Einstellungen.
(() => {
  "use strict";
  const panel = document.getElementById("face-intelligence-panel");
  if (!panel || !window.Friday?.api) return;
  const state = document.getElementById("face-intelligence-state");
  const enabled = document.getElementById("face-intelligence-enabled");
  let busy = false, gesperrt = true;
  const show = (s) => {
    enabled.checked = s.enabled === true;
    gesperrt = s.recognitionLocked !== false;
    state.textContent = s.enabled ? `Aktiv · ${s.mode === "recognition" ? "Haushalt" : s.mode} · lokal` : "Deaktiviert · lokal";
    panel.querySelectorAll("[data-face-mode]").forEach((b) => {
      const mode = b.dataset.faceMode;
      b.classList.toggle("primary", mode === s.mode);
      if (mode === "recognition") { b.disabled = gesperrt; b.title = gesperrt ? "Erst eine Person aus dem Haushalt anlernen" : "Nur angelernte Haushaltsmitglieder"; }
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
    panel.querySelectorAll("[data-face-mode], #face-intelligence-enabled").forEach((el) => { el.disabled = true; });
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
      panel.querySelectorAll("[data-face-mode]").forEach((b) => { b.disabled = b.dataset.faceMode === "recognition" && gesperrt; });
      enabled.disabled = false;
    }
  }
  enabled.addEventListener("change", () => update({ enabled: enabled.checked }));
  panel.querySelectorAll("[data-face-mode]").forEach((b) => b.addEventListener("click", () => update({ mode: b.dataset.faceMode })));
  // v3.10.0: Nach Anlernen/Löschen Status neu holen (Haushalt-Knopf frei/gesperrt).
  document.addEventListener("friday-gesicht", load);
  load();
})();
