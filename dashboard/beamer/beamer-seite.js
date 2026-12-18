// Friday Beamer-Seite (v6.9.0): holt vom Server, was an der Wand zu sehen ist, und zeigt es im Vollbild.
// Szenen kommen aus beamer/szene-*.js (window.BeamerSzenen), die Bildanpassung aus beamer/kalibrierung.js.
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const NAMEN = { kern: "Kern", kopf: "Friday", schwarz: "Schwarz", globus: "Globus", modell: "Modell", ort: "Ort", uhr: "Uhr", testbild: "Testbild" };

  // v6.10.0: Öffnet Friday die Seite selbst auf dem Beamer (eigenes Chrome-Profil ohne Anmeldung), kommt ein
  // Einmal-Code mit (#c=…, 2 Minuten gültig). Den tauscht die Seite gegen eine Anmeldung und lädt sich ohne Code neu.
  const code = (location.hash.match(/^#c=([a-f0-9]{16,64})$/) || [])[1];
  if (code) {
    fetch("/api/beamer/anmelden", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }) })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d && d.token) { try { localStorage.setItem("friday_token", d.token); } catch { /* kein Speicher */ } } })
      .catch(() => {})
      .finally(() => location.replace(location.pathname + "?auto=1"));
    return;
  }

  let token = null;
  try { token = localStorage.getItem("friday_token"); } catch { /* kein Speicher */ }
  const zeigeLogin = () => { $("login").classList.remove("aus"); };
  if (!token) { zeigeLogin(); return; }

  const api = (pfad, opts = {}) => fetch(pfad, { ...opts, headers: { Authorization: `Bearer ${token}`, ...(opts.body ? { "Content-Type": "application/json" } : {}), ...(opts.headers || {}) } });
  const post = (pfad, body) => api(pfad, { method: "POST", body: JSON.stringify(body) }).catch(() => null);

  // ---------- Fridays Zustand (hört, denkt, spricht) ----------
  let modus = "";
  const modusHoerer = new Set();
  const ctx = {
    api,
    modus: () => modus,
    onModus(cb) { modusHoerer.add(cb); return () => modusHoerer.delete(cb); },
    THREE: window.THREE,
  };
  async function pollModus(seq = -1) {
    try {
      const res = await api(`/api/core-state?since=${seq}`);
      if (res.status === 401) { zeigeLogin(); return; }
      const s = await res.json();
      const neu = ["listening", "thinking", "speaking"].includes(s.mode) ? s.mode : "";
      if (neu !== modus) { modus = neu; for (const cb of [...modusHoerer]) { try { cb(modus); } catch (e) { console.error(e); } } }
      setTimeout(() => pollModus(s.seq), 50);
    } catch { setTimeout(() => pollModus(seq), 3000); }
  }

  // ---------- Szenen ----------
  const inhalt = $("inhalt"), buehne = $("buehne"), ebene = $("kal-ebene");
  let aktuell = null; // { name, host, inst }
  let daten = null;

  function stoppe(alt) {
    if (!alt) return;
    alt.host.classList.remove("an");
    setTimeout(() => {
      try { alt.inst?.stop?.(); } catch (e) { console.error("Szene stoppen:", e); }
      alt.host.remove();
    }, 650);
  }

  function starte(name) {
    const S = window.BeamerSzenen || {};
    let wahl = S[name] ? name : S.kern ? "kern" : null;
    const host = document.createElement("div");
    host.className = "szene";
    inhalt.appendChild(host);
    let inst = null;
    if (wahl) {
      try { inst = S[wahl].start(host, daten, ctx) || null; }
      catch (e) { console.error("Szene starten:", wahl, e); host.innerHTML = ""; wahl = null; }
    }
    if (!wahl) host.innerHTML = '<div class="leer">Friday Beamer · keine Anzeige</div>';
    requestAnimationFrame(() => requestAnimationFrame(() => host.classList.add("an")));
    return { name, host, inst };
  }

  function zeigeSzene() {
    const name = daten?.szene || "kern";
    if (aktuell && aktuell.name === name) {
      try { aktuell.inst?.update?.(daten); } catch (e) { console.error("Szene aktualisieren:", e); }
      return;
    }
    const alt = aktuell;
    aktuell = starte(name);
    stoppe(alt);
    statusZeigen(`Beamer · ${NAMEN[name] || name}`);
  }

  // ---------- Status-Ecke ----------
  let statusTimer = 0;
  function statusZeigen(t) {
    const s = $("status-ecke");
    s.textContent = t;
    s.classList.add("an");
    clearTimeout(statusTimer);
    statusTimer = setTimeout(() => s.classList.remove("an"), 4000);
  }

  // ---------- Kalibrierung ----------
  let lokaleKal = null; // während des Ziehens
  let editor = null;
  function kalAnwenden() {
    const K = window.BeamerKalibrierung;
    const kal = lokaleKal || daten?.kalibrierung;
    if (!K || !kal) return;
    try { K.anwenden(buehne, kal); } catch (e) { console.error("Kalibrierung:", e); }
  }
  window.addEventListener("resize", kalAnwenden);

  function editorPruefen() {
    const K = window.BeamerKalibrierung;
    const soll = Boolean(daten?.kalibrieren) && K && typeof K.editor === "function";
    if (soll && !editor) {
      ebene.classList.add("aktiv");
      try {
        editor = K.editor(ebene, structuredClone(daten.kalibrierung), {
          onChange(kal) { lokaleKal = kal; kalAnwenden(); },
          async onSave(kal) {
            lokaleKal = kal; kalAnwenden();
            await post("/api/beamer/kalibrierung", { ecken: kal.ecken });
            await post("/api/beamer/kalibrieren", { an: false });
            statusZeigen("Beamer · gespeichert");
          },
          onEnde() { post("/api/beamer/kalibrieren", { an: false }); },
        });
      } catch (e) { console.error("Editor:", e); editor = null; ebene.classList.remove("aktiv"); }
      hinweisPruefen();
    } else if (!soll && editor) {
      try { editor.stop?.(); } catch { /* egal */ }
      editor = null; lokaleKal = null;
      ebene.classList.remove("aktiv");
      kalAnwenden();
      hinweisPruefen();
    }
  }

  // ---------- Zustand vom Server (wartet auf Änderungen) ----------
  async function pollBeamer(seq = -1) {
    try {
      const res = await api(`/api/beamer/warte?since=${seq}&anzeige=1`);
      if (res.status === 401) { zeigeLogin(); return; }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const d = await res.json();
      if (d.seq !== seq || !daten) {
        daten = d;
        zeigeSzene();
        kalAnwenden();
        editorPruefen();
      }
      setTimeout(() => pollBeamer(d.seq), 50);
    } catch { setTimeout(() => pollBeamer(seq), 3000); }
  }

  // ---------- Vollbild, Tasten, Mauszeiger, Bildschirm anlassen ----------
  const istVoll = () => Boolean(document.fullscreenElement || document.webkitFullscreenElement);
  function vollbild() {
    const el = document.documentElement;
    (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el)?.catch?.(() => {});
  }
  // Hinweis „aufs Beamer-Fenster ziehen“: nur am Anfang. Nach 20 s oder dem ersten Klick/Tastendruck weg,
  // damit er auch ohne Vollbild (z. B. Safari-Fenster) nicht dauerhaft mitten an der Wand steht.
  // Von Friday selbst im Vollbild geöffnet (?auto=1): kein „Zieh mich auf den Beamer“-Hinweis.
  var hinweisGesehen = /[?&]auto=1\b/.test(location.search); // var: hinweisPruefen() kann schon vorher laufen
  setTimeout(() => { hinweisGesehen = true; hinweisPruefen(); }, 20000);
  ["pointerdown", "keydown"].forEach((ev) => document.addEventListener(ev, () => { hinweisGesehen = true; hinweisPruefen(); }, { once: true }));
  function hinweisPruefen() { $("vollbild-hinweis").classList.toggle("aus", hinweisGesehen || istVoll() || Boolean(editor)); }
  document.addEventListener("fullscreenchange", () => { hinweisPruefen(); kalAnwenden(); });
  document.addEventListener("webkitfullscreenchange", () => { hinweisPruefen(); kalAnwenden(); });
  hinweisPruefen();

  async function keepAwake() { try { await navigator.wakeLock?.request("screen"); } catch { /* nicht unterstützt */ } }
  keepAwake();
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") keepAwake(); });

  document.addEventListener("click", () => { keepAwake(); if (!editor && !istVoll()) vollbild(); });
  document.addEventListener("keydown", (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (editor && !["k", "K"].includes(e.key)) return; // im Editor gehören die Tasten dem Editor
    if (e.key === "f" || e.key === "F") { e.preventDefault(); istVoll() ? document.exitFullscreen?.() : vollbild(); }
    else if (e.key === "k" || e.key === "K") { e.preventDefault(); post("/api/beamer/kalibrieren", { an: !daten?.kalibrieren }); }
  });

  let zeigerTimer = 0;
  function zeigerAktiv() {
    document.body.classList.remove("zeiger-weg");
    clearTimeout(zeigerTimer);
    zeigerTimer = setTimeout(() => { if (!editor) document.body.classList.add("zeiger-weg"); }, 3000);
  }
  document.addEventListener("mousemove", zeigerAktiv);
  zeigerAktiv();

  pollModus();
  pollBeamer();
})();
