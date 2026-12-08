// Welt-Zentrale (v3.7.0): Lagezentrum und Überwachung sind EIN Fenster mit Reitern.
// Kevins Wunsch: „Friday, zeig mir was in der Welt passiert“ öffnet das Fenster im Lagezentrum (Globus),
// „Friday, starte Überwachung“ öffnet dasselbe Fenster im Überwachungs-Teil. Alles, was den Globus betrifft,
// liegt hier zusammen:
//   🌍 Lagezentrum    = Weltgeschehen-Globus (lagezentrum.js, Abschnitt #lage) mit Welt-Runde, Welt-Alarm, Lagebild …
//   ◎ Überwachung     = Lagezentrale (/ueberwachung2/)        ┐
//   ◍ Kontrollzentrum = Kontrollzentrum (/ueberwachung/)       ├ laufen in der Überwachungs-Zentrale (ueberwachung-fenster.js)
//   ▧ Geo-Karte       = Geo-Karte (/geo/)                      │
//   ⚠ Gebiets-Wache   = eigene Gebiete + Zeitleiste (/gebietswache/, v3.8.0) │
//   ◈ Dossier         = Orts-Dossier (/dossier/, v4.10.0)                    ┘
// Die Leiste oben gehört zu beiden Teilen; wer umschaltet, bleibt im selben Fenster. Nur öffentliche Quellen.
// Aktionen vom Server: welt_reiter:<welt|lage|kontroll|geo>, weltzentrale (letzter Reiter).
(() => {
  "use strict";
  const REITER = [
    { id: "welt", icon: "🌍", name: "Lagezentrum", kurz: "Lage", hinweis: "Globus, Länder, Nachrichten, Satelliten, Schiffe, Flugzeuge" },
    { id: "lage", icon: "◎", name: "Überwachung", kurz: "Überwachung", hinweis: "Lagezentrale: öffentliche Lage, Ereignisse, Tiefen-Lage" },
    { id: "kontroll", icon: "◍", name: "Kontrollzentrum", kurz: "Kontrolle", hinweis: "Kontrollzentrum mit Karte und Kennzahlen" },
    { id: "geo", icon: "▧", name: "Geo-Karte", kurz: "Geo", hinweis: "Detail-Karte mit Satellit und Orten" },
    { id: "wache", icon: "⚠", name: "Gebiets-Wache", kurz: "Wache", hinweis: "Eigene Gebiete, öffentliche Ereignisse, Zeitleiste (v3.8.0)" },
    { id: "dossier", icon: "◈", name: "Dossier", kurz: "Dossier", hinweis: "Orts-Dossier: Friday recherchiert einen Ort oder ein Objekt komplett (v4.10.0)" },
  ];
  const UEW = new Set(["lage", "kontroll", "geo", "wache", "dossier"]);
  const MERKER = "friday_weltzentrale_reiter";
  const lies = () => { try { return localStorage.getItem(MERKER); } catch { return null; } };
  const merke = (v) => { try { localStorage.setItem(MERKER, v); } catch {} };
  const html = document.documentElement;

  let aktiv = null;
  let wechselt = false; // während des Umschaltens die Zu-Meldungen des anderen Teils überhören

  const leiste = document.createElement("div");
  leiste.id = "wz";
  leiste.setAttribute("role", "navigation");
  leiste.setAttribute("aria-label", "Welt-Zentrale");
  leiste.hidden = true;
  leiste.innerHTML = `
    <div class="wz-marke"><span class="wz-punkt"></span>WELT<span>ZENTRALE</span></div>
    <div class="wz-reiter" role="tablist">
      ${REITER.map((r) => `<button type="button" role="tab" data-reiter="${r.id}" aria-selected="false" title="${r.name}: ${r.hinweis}"><i>${r.icon}</i><b>${r.name}</b><em>${r.kurz}</em></button>`).join("")}
    </div>
    <button type="button" class="wz-knopf wz-runde" title="Welt-Runde: Friday fliegt die Brennpunkte ab">▶<span> Welt-Runde</span></button>
    <button type="button" class="wz-knopf wz-tiefe" title="Tiefen-Lage ein/aus">◆<span> Tiefen-Lage</span></button>
    <button type="button" class="wz-knopf wz-zu" title="Schließen (Esc)" aria-label="Schließen">✕</button>`;
  document.body.appendChild(leiste);

  const L = () => window.FridayLage;
  const U = () => window.FridayUeberwachungFenster;

  function hoeheSetzen() { html.style.setProperty("--wz-h", `${leiste.offsetHeight || 52}px`); }
  addEventListener("resize", () => { if (!leiste.hidden) hoeheSetzen(); });

  function markieren(id) {
    aktiv = id;
    merke(id);
    leiste.querySelectorAll("[data-reiter]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.reiter === id)));
    html.classList.toggle("wz-globus", id === "welt");
    leiste.querySelector(".wz-tiefe").hidden = !UEW.has(id);
    leiste.querySelector(".wz-runde").hidden = id !== "welt";
    leiste.querySelector(`[data-reiter="${id}"]`)?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }

  function zeigeLeiste(id) {
    leiste.hidden = false;
    html.classList.add("wz-offen");
    markieren(id);
    hoeheSetzen();
  }

  function versteckeLeiste() {
    leiste.hidden = true;
    html.classList.remove("wz-offen", "wz-globus");
  }

  /** Reiter öffnen (öffnet das Fenster, falls es zu ist). */
  function zeige(id) {
    if (!REITER.some((r) => r.id === id)) id = lies() || "welt";
    wechselt = true;
    try {
      if (id === "welt") {
        if (U()?.offen) U().zu();
        if (!L()?.offen?.()) L()?.open?.({ stumm: true });
      } else {
        // v4.2.0 Ein Globus: der Globus bleibt offen, die Überwachung liegt als Schwebefenster darüber.
        if (!L()?.offen?.()) L()?.open?.({ stumm: true });
        U()?.auf({ ansicht: id });
      }
    } finally { wechselt = false; }
    zeigeLeiste(id);
  }

  function zu() {
    wechselt = true;
    try {
      if (L()?.offen?.()) L().close?.();
      if (U()?.offen) U().zu();
    } finally { wechselt = false; }
    versteckeLeiste();
  }

  // Lagezentrum (Globus) ging auf oder zu – egal ob per Knopf, Menü oder Sprache.
  addEventListener("friday-lage", (e) => {
    if (wechselt) return;
    if (e.detail?.offen) {
      // v4.2.0 Ein Globus: die Überwachung bleibt als Schwebefenster bestehen.
      zeigeLeiste(UEW.has(aktiv) ? aktiv : "welt");
    } else if (!U()?.offen) versteckeLeiste();
  });

  // Überwachungs-Teil ging auf oder zu.
  addEventListener("friday-uew", (e) => {
    if (wechselt) return;
    if (e.detail?.offen) {
      // v4.2.0 Ein Globus: die Überwachung legt sich über den offenen Globus, statt ihn zu schließen.
      zeigeLeiste(UEW.has(a) ? a : (UEW.has(aktiv) ? aktiv : "lage"));
    } else if (!L()?.offen?.()) versteckeLeiste();
    // v4.5.0: Nach Abschluss kehrt Friday zur zentralen Globusansicht zurück (Globus bleibt offen).
    else markieren("welt");
  });

  // Die Zentrale meldet ihren Reiter (z. B. nach dem Laden mit dem gemerkten Reiter).
  addEventListener("friday-uew-reiter", (e) => { const a = e.detail?.ansicht; if (UEW.has(a) && U()?.offen) markieren(a); });

  // Sprache: welt_reiter:<id> und weltzentrale. Läuft nach den anderen Lauschern (Skript steht zuletzt),
  // darum gewinnt der gewünschte Reiter.
  addEventListener("friday-aktionen", (e) => {
    const acts = (e.detail?.actions || []).filter((x) => typeof x === "string");
    const r = acts.find((a) => a.startsWith("welt_reiter:"));
    if (r) {
      zeige(r.slice("welt_reiter:".length));
      // Neues Gebiet per Sprache angelegt → Gebiets-Wache neu laden, damit es sofort auf der Karte steht.
      if (acts.some((a) => a.startsWith("gebietswache_zeige:"))) {
        let n = 0;
        const t = setInterval(() => {
          let gw = null;
          try { gw = document.querySelector("#uew iframe")?.contentWindow?.FridayUeberwachung?.fenster?.("wache")?.FridayGebietswache; } catch {}
          if (gw) { clearInterval(t); gw.neuLaden(true); } else if (++n > 30) clearInterval(t);
        }, 300);
      }
      return;
    }
    if (acts.includes("weltzentrale")) zeige(lies() || "welt");
  });

  leiste.querySelectorAll("[data-reiter]").forEach((b) => b.addEventListener("click", () => zeige(b.dataset.reiter)));
  leiste.querySelector(".wz-zu").addEventListener("click", zu);
  leiste.querySelector(".wz-tiefe").addEventListener("click", () => U()?.tiefenSchalter?.());
  leiste.querySelector(".wz-runde").addEventListener("click", () => { if (window.FridayLageImmersiv?.aktiv) window.FridayLageImmersiv.an(); else window.FridayWelttour?.start?.(); });

  // v4.9.0: Im Vollbild liegt nichts über dem Globus – die Leiste ist ausgeblendet.
  // Maus oder Finger an den oberen Rand holt sie kurz zurück (Peek), damit alle
  // Funktionen (Reiter, Welt-Runde, Schließen) erreichbar bleiben.
  const peek = (e) => {
    if (leiste.hidden || !html.classList.contains("li-voll")) { leiste.classList.remove("peek"); return; }
    if (e.clientY <= 16) leiste.classList.add("peek");
    else if (!leiste.contains(e.target)) leiste.classList.remove("peek");
  };
  addEventListener("pointermove", peek, { passive: true });
  addEventListener("pointerdown", peek, { passive: true });

  window.FridayWelt = Object.freeze({ zeige, zu, get aktiv() { return leiste.hidden ? null : aktiv; }, reiter: REITER.map((r) => r.id) });

  const st = document.createElement("style");
  st.textContent = `
#wz { position: fixed; left: 0; right: 0; top: 0; z-index: 9050; display: flex; align-items: center; gap: 10px;
  padding: 7px 12px; padding-top: max(7px, env(safe-area-inset-top)); color: #fff;
  background: linear-gradient(180deg, #0b0805, #070504);
  border-bottom: 1px solid color-mix(in srgb, var(--cyan, #ff8a1e) 45%, transparent);
  box-shadow: 0 6px 22px rgba(0,0,0,.45); }
#wz[hidden] { display: none; }
html.wz-globus #wz { z-index: 21; } /* über dem Globus, aber unter allen Fenstern, die man darüber öffnet */
#wz .wz-marke { font-weight: 800; letter-spacing: .14em; font-size: 13px; display: flex; align-items: center; gap: 7px; flex: none; }
#wz .wz-marke span:last-child { color: var(--gold, var(--cyan, #ff8a1e)); }
#wz .wz-punkt { width: 8px; height: 8px; border-radius: 50%; background: var(--cyan, #ff8a1e); box-shadow: 0 0 10px var(--cyan, #ff8a1e); }
#wz .wz-reiter { display: flex; gap: 6px; flex: 1; min-width: 0; overflow-x: auto; scrollbar-width: none; }
#wz .wz-reiter::-webkit-scrollbar { display: none; }
#wz .wz-reiter button { flex: none; display: flex; align-items: center; gap: 6px; padding: 7px 12px; border-radius: 10px; cursor: pointer;
  font: inherit; font-size: 13px; color: rgba(255,255,255,.75); background: rgba(255,255,255,.04); border: 1px solid rgba(255,255,255,.1); }
#wz .wz-reiter button i { font-style: normal; }
#wz .wz-reiter button em { display: none; font-style: normal; }
#wz .wz-reiter button[aria-selected="true"] { color: #fff; background: color-mix(in srgb, var(--cyan, #ff8a1e) 18%, transparent);
  border-color: color-mix(in srgb, var(--cyan, #ff8a1e) 65%, transparent); box-shadow: 0 0 14px color-mix(in srgb, var(--cyan, #ff8a1e) 30%, transparent); }
#wz .wz-knopf { flex: none; background: rgba(255,138,30,.12); color: var(--cyan, #ff8a1e); border: 1px solid color-mix(in srgb, var(--cyan, #ff8a1e) 50%, transparent);
  border-radius: 10px; padding: 7px 10px; font: inherit; font-size: 13px; cursor: pointer; }
#wz .wz-knopf[hidden] { display: none; }
/* Beide Teile rutschen unter die Leiste; ihre eigenen Köpfe/Schließen-Knöpfe übernimmt die Leiste. */
html.wz-offen .lage { top: var(--wz-h, 52px); padding-top: 12px; }
html.wz-offen .lage-top .brand, html.wz-offen #lage-close { display: none; }
html.wz-offen #uew { top: var(--wz-h, 52px); }
html.wz-offen #uew .uew-kopf { display: none; }
@media (max-width: 900px) {
  #wz { gap: 6px; padding-left: 8px; padding-right: 8px; }
  #wz .wz-marke { display: none; }
  #wz .wz-reiter { gap: 4px; }
  #wz .wz-reiter button { flex: 1 1 0; min-width: 0; flex-direction: column; gap: 1px; padding: 5px 2px; font-size: 15px; line-height: 1.1; }
  #wz .wz-reiter button b { display: none; }
  #wz .wz-reiter button em { display: block; font-size: 10px; letter-spacing: 0; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  #wz .wz-knopf { padding: 9px 10px; }
  #wz .wz-knopf span, #wz .wz-runde, #wz .wz-tiefe { display: none; } /* Tiefen-Lage geht am Handy von selbst auf, wenn du ein Land sagst */
}`;
  document.head.appendChild(st);
})();
