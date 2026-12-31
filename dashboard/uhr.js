// Friday auf der Apple Watch (v7.0.0)
// An der Uhr redet Boss nur. Was man sehen muss, zeigt dieses Dashboard (iPhone oder Mac):
// Es hält eine Leitung zum Mac offen (/api/uhr/strom) und führt Aufträge von der Uhr hier aus,
// ohne sie noch einmal vorzulesen (die Uhr hat schon geantwortet).
(() => {
  const IST_IPHONE = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const GERAET = IST_IPHONE ? "iphone" : "mac";
  const AB_KEY = "uhr_ab_id"; // bewusst ohne friday_-Vorsilbe: gilt nur für dieses Gerät
  const ALT_MS = 3 * 60000; // ältere Aufträge nicht mehr zeigen
  let leitung = null;
  let warteschlange = [];
  let wartet = false;

  const ab = () => Number(localStorage.getItem(AB_KEY)) || 0;
  const merke = (id) => { try { if (id > ab()) localStorage.setItem(AB_KEY, String(id)); } catch { /* egal */ } };

  function hinweis(text) {
    let el = document.getElementById("uhr-hinweis");
    if (!el) {
      el = document.createElement("div");
      el.id = "uhr-hinweis";
      document.body.appendChild(el);
    }
    el.textContent = text;
    el.classList.add("an");
    clearTimeout(hinweis.t);
    hinweis.t = setTimeout(() => el.classList.remove("an"), 4200);
  }

  async function abarbeiten() {
    if (wartet) return;
    wartet = true;
    try {
      while (warteschlange.length) {
        const F = window.Friday;
        if (!F?.send || F.beschaeftigt?.()) { await new Promise((r) => setTimeout(r, 700)); continue; }
        const e = warteschlange.shift();
        hinweis(`${e.quelle === "mac-ohr" ? "👂 Am Mac gehört" : "⌚ Von der Uhr"}: „${String(e.frage).slice(0, 80)}“`); // v18.3.0 Mac-Ohr
        await F.send(e.frage, { vonUhr: e.data });
      }
    } catch (err) {
      console.warn("Uhr-Auftrag:", err);
    } finally {
      wartet = false;
    }
  }

  function annehmen(e) {
    if (!e || !e.id || e.id <= ab()) return;
    merke(e.id);
    if (Date.now() - Date.parse(e.at) > ALT_MS) return;
    warteschlange.push(e);
    abarbeiten();
  }

  async function verbinden() {
    if (leitung || !window.Friday?.api || !localStorage.getItem("friday_token")) return;
    const ctl = new AbortController();
    leitung = ctl;
    try {
      const r = await window.Friday.api(`/api/uhr/strom?geraet=${GERAET}&ab=${ab()}`, { signal: ctl.signal, headers: { Accept: "text/event-stream" } });
      if (!r.ok || !r.body) throw new Error(`Status ${r.status}`);
      const leser = r.body.getReader();
      const dek = new TextDecoder();
      let puffer = "";
      for (;;) {
        const { value, done } = await leser.read();
        if (done) break;
        puffer += dek.decode(value, { stream: true });
        let i;
        while ((i = puffer.indexOf("\n\n")) >= 0) {
          const block = puffer.slice(0, i);
          puffer = puffer.slice(i + 2);
          const zeile = block.split("\n").find((z) => z.startsWith("data: "));
          if (!zeile) continue;
          try { annehmen(JSON.parse(zeile.slice(6))); } catch { /* kaputte Zeile */ }
        }
      }
    } catch { /* Verbindung zu oder abgebrochen */ }
    try { ctl.abort(); } catch { /* egal */ }
    if (leitung === ctl) leitung = null;
    if (document.visibilityState === "visible") setTimeout(verbinden, 4000);
  }

  // iPhone: Im Hintergrund reißt die Leitung ab, beim Zurückkommen neu verbinden (holt Verpasstes bis 3 Min. nach).
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") { if (!leitung) verbinden(); }
  });

  const css = document.createElement("style");
  css.textContent = `
#uhr-hinweis { position: fixed; left: 50%; top: calc(env(safe-area-inset-top, 0px) + 14px); transform: translate(-50%, -20px); opacity: 0; pointer-events: none;
  z-index: 9999; padding: 8px 16px; border-radius: 999px; font-size: 13px; letter-spacing: .03em; color: var(--text, #f5e9dc);
  background: rgba(20, 12, 4, .82); border: 1px solid color-mix(in srgb, var(--cyan, #ff8a1e) 55%, transparent);
  box-shadow: 0 0 22px color-mix(in srgb, var(--cyan, #ff8a1e) 30%, transparent); transition: opacity .25s, transform .25s; max-width: 90vw;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#uhr-hinweis.an { opacity: 1; transform: translate(-50%, 0); }`;
  document.head.appendChild(css);

  // Warten, bis app.js angemeldet ist, dann verbinden.
  (function start() {
    if (window.Friday?.api && localStorage.getItem("friday_token")) return verbinden();
    setTimeout(start, 2000);
  })();
  window.FridayUhr = { geraet: GERAET, verbinden, _annehmen: annehmen };
})();
