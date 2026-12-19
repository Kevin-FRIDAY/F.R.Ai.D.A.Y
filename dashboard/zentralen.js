// Kamera-Zentrale und Werkstatt-Zentrale (v3.10.0), gebaut wie die Welt-Zentrale (weltzentrale.js).
// Kevins Wunsch: „Pack alles, was die Kamera betrifft, zusammen wie bei Weltgeschehen und Überwachung,
// und das Gleiche mit der Werkstatt.“
//
// Jede Zentrale ist EINE Leiste oben mit Reitern (die Werkstatt seit v7.3.0 ohne Leiste). Die Fenster selbst bleiben, wie sie sind (gleiche Knöpfe,
// gleiche Sprachbefehle); sobald eins davon aufgeht, erscheint die Leiste, und ein Tipp auf einen Reiter
// wechselt im selben Fenster zur anderen Funktion.
//
//   📷 KAMERA-ZENTRALE      Kamera · Friday Vision · Kamera-Wache · Fotos
//   🛠 WERKSTATT-ZENTRALE   (ohne Leiste seit v7.3.0: ein Fenster für alles, umschalten per Sprache/Menü)
//
// Neuer Reiter (z. B. später die Haushalts-Gesichtserkennung): einfach einen Eintrag in REITER der
// passenden Zentrale ergänzen ({ id, icon, name, kurz, hinweis, sel, auf, zu? }).
// Aktionen vom Server: kamera_reiter:<id>, kamerazentrale, werkstatt_reiter:<id>, werkstattzentrale.
(() => {
  "use strict";
  const html = document.documentElement;
  const $ = (sel) => document.querySelector(sel);
  const sichtbar = (el) => Boolean(el && !el.classList.contains("hidden") && !el.hidden);
  const klick = (sel) => { const b = $(sel); if (b) b.click(); return Boolean(b); };
  const warte = (ms) => new Promise((r) => setTimeout(r, ms));
  const alleZentralen = [];

  /** Schließt ein Fenster wie fenster.js: über seinen ✕-Knopf (damit z. B. die Kamera richtig ausgeht). */
  function schliesseFenster(el) {
    if (!sichtbar(el)) return;
    const knopf = el.querySelector(':scope > [id$="-x"], :scope > header [id$="-x"], :scope > .panel > header [id$="-x"], [id$="-x"]');
    if (knopf) knopf.click();
    if (sichtbar(el)) el.classList.add("hidden");
  }

  function baue({ id, marke, label, merker, aktion, REITER, ohneLeiste = false }) {
    const lies = () => { try { return localStorage.getItem(merker); } catch { return null; } };
    const merke = (v) => { try { localStorage.setItem(merker, v); } catch { /* egal */ } };
    const finde = (rid) => REITER.find((r) => r.id === rid);
    const elVon = (r) => $(r.sel);
    const mitErkennung = REITER.filter((r) => r.erkenne);
    const ohne = REITER.filter((r) => !r.erkenne);

    let aktiv = null;
    let wechselt = false;
    let wunsch = null; // { id, bis } – gerade per Reiter gewählt (z. B. Haus wird noch gebaut)
    const perReiter = new Set(); // Fenster, die nur über den Reiter zur Zentrale gehören (Fotos = Archiv)

    const leiste = document.createElement("div");
    leiste.id = id;
    leiste.className = "zl";
    leiste.setAttribute("role", "navigation");
    leiste.setAttribute("aria-label", label);
    leiste.hidden = true;
    leiste.innerHTML = `
      <div class="zl-marke"><span class="zl-punkt"></span>${marke[0]}<span>${marke[1]}</span></div>
      <div class="zl-reiter" role="tablist">
        ${REITER.map((r) => `<button type="button" role="tab" data-reiter="${r.id}" aria-selected="false" title="${r.name}: ${r.hinweis}"><i>${r.icon}</i><b>${r.name}</b><em>${r.kurz}</em></button>`).join("")}
      </div>
      <button type="button" class="zl-knopf zl-zu" title="Schließen (Esc)" aria-label="Schließen">✕</button>`;
    document.body.appendChild(leiste);

    // Die Fenster rutschen unter die Leiste.
    const st = document.createElement("style");
    const sels = `:is(${[...new Set(REITER.map((r) => r.sel))].join(", ")})`;
    st.textContent = `html.${id}-offen ${sels} { top: var(--${id}-h, 52px); }
html.${id}-offen ${sels} > .sheet-box { max-height: 100% !important; }
html.${id}-offen, html.${id}-offen body { overflow: hidden; } /* Seite darunter nicht mitscrollen (iPhone) */
@media (max-width: 900px) {
  html.${id}-offen ${sels}.sheet { padding-top: 6px; }
  html.${id}-offen ${sels}:is(.vision, .webseiten) { padding-top: 10px; }
}`;
    document.head.appendChild(st);

    const hoeheSetzen = () => html.style.setProperty(`--${id}-h`, `${leiste.offsetHeight || 52}px`);
    addEventListener("resize", () => { if (!leiste.hidden) hoeheSetzen(); });

    /** Welcher Reiter ist gerade zu sehen? null = keins der Fenster ist offen. */
    function ermittle() {
      const gehoert = (r) => sichtbar(elVon(r)) && (!r.nurReiter || perReiter.has(r.id));
      // Gerade per Reiter gewählt? Dann gilt der, solange sein Fenster offen ist (z. B. Haus wird noch gebaut).
      if (wunsch && Date.now() < wunsch.bis) { const w = finde(wunsch.id); if (w && gehoert(w) && !mitErkennung.some((r) => r !== w && gehoert(r) && r.erkenne())) return w.id; }
      const treffer = mitErkennung.find((r) => gehoert(r) && r.erkenne());
      if (treffer) return treffer.id;
      return ohne.find(gehoert)?.id || null;
    }

    function markieren(rid) {
      aktiv = rid;
      merke(rid);
      leiste.querySelectorAll("[data-reiter]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.reiter === rid)));
      // Nur die Reiterleiste seitlich schieben (scrollIntoView würde am iPhone die ganze Seite verschieben).
      const knopf = leiste.querySelector(`[data-reiter="${rid}"]`), reihe = leiste.querySelector(".zl-reiter");
      if (knopf && reihe && reihe.scrollWidth > reihe.clientWidth) {
        const l = knopf.offsetLeft - reihe.offsetLeft, r = l + knopf.offsetWidth;
        if (l < reihe.scrollLeft) reihe.scrollLeft = l - 8;
        else if (r > reihe.scrollLeft + reihe.clientWidth) reihe.scrollLeft = r - reihe.clientWidth + 8;
      }
    }

    let offen = false;
    function zeigeLeiste(rid) {
      offen = true;
      // v7.3.0 (Kevin: „oben die ganzen Fenster weg, nur eins für alles“): Werkstatt ohne Reiter-Leiste –
      // umgeschaltet wird per Sprache, Werkzeug-Menü oder Vorlagen-Knopf, das Fenster bleibt dasselbe.
      if (ohneLeiste) { markieren(rid); return; }
      if (leiste.hidden) {
        // Nur eine Zentrale zur Zeit.
        for (const z of alleZentralen) if (z !== api && z.sichtbar) z._verstecke();
        leiste.hidden = false;
        html.classList.add(`${id}-offen`);
      }
      markieren(rid);
      hoeheSetzen();
      if (scrollY) scrollTo(0, 0);
    }

    function verstecke() {
      offen = false;
      leiste.hidden = true;
      html.classList.remove(`${id}-offen`);
    }

    function aktualisiere() {
      if (wechselt) return;
      for (const rid of [...perReiter]) if (!sichtbar(elVon(finde(rid)))) perReiter.delete(rid);
      const rid = ermittle();
      if (rid) zeigeLeiste(rid);
      else if (offen) verstecke();
    }

    /** Reiter öffnen (öffnet das Fenster, falls es zu ist). */
    async function zeige(rid) {
      let r = finde(rid);
      if (!r) r = finde(lies()) || REITER[0];
      const ziel = elVon(r);
      wechselt = true;
      wunsch = { id: r.id, bis: Date.now() + 6000 };
      if (r.nurReiter) perReiter.add(r.id);
      try {
        const zu = new Set();
        for (const x of REITER) { const el = elVon(x); if (el && el !== ziel && sichtbar(el)) zu.add(x); }
        for (const x of zu) (x.zu ? x.zu() : schliesseFenster(elVon(x)));
        zeigeLeiste(r.id);
        await r.auf();
      } catch (err) {
        console.warn(`${label}: Reiter ${r.id}`, err);
      } finally { wechselt = false; }
      setTimeout(aktualisiere, 60);
    }

    function zu() {
      wechselt = true;
      try {
        const offen = new Set(REITER.map(elVon).filter(sichtbar));
        for (const x of REITER) { const el = elVon(x); if (offen.has(el)) { offen.delete(el); x.zu ? x.zu() : schliesseFenster(el); } }
      } finally { wechselt = false; }
      perReiter.clear();
      wunsch = null;
      verstecke();
    }

    // Fenster gehen auf/zu – egal ob per Knopf, Menü, Sprache oder Esc.
    const ids = new Set(REITER.flatMap((r) => [r.sel, ...(r.beobachte || [])]).map((s) => s.replace(/^#/, "")));
    let geplant = false;
    new MutationObserver((liste) => {
      if (geplant || !liste.some((m) => ids.has(m.target.id))) return;
      geplant = true;
      setTimeout(() => { geplant = false; aktualisiere(); }, 30);
    }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ["class", "hidden"] });

    leiste.querySelectorAll("[data-reiter]").forEach((b) => b.addEventListener("click", () => zeige(b.dataset.reiter)));
    leiste.querySelector(".zl-zu").addEventListener("click", zu);

    addEventListener("friday-aktionen", (e) => {
      const acts = (e.detail?.actions || []).filter((x) => typeof x === "string");
      const r = acts.find((a) => a.startsWith(`${aktion}_reiter:`));
      if (r) { zeige(r.slice(aktion.length + 8)); return; }
      if (acts.includes(`${aktion}zentrale`)) zeige(lies() || REITER[0].id);
    });

    const api = {
      zeige, zu,
      get aktiv() { return offen ? aktiv : null; },
      get sichtbar() { return offen; },
      reiter: REITER.map((r) => r.id),
      _verstecke: verstecke,
    };
    alleZentralen.push(api);
    aktualisiere();
    return api;
  }

  // ---------- 📷 Kamera-Zentrale ----------
  const vision = () => window.FridayVision;
  window.FridayKamera = Object.freeze(baue({
    id: "kz", marke: ["KAMERA", "ZENTRALE"], label: "Kamera-Zentrale", merker: "friday_kamerazentrale_reiter", aktion: "kamera",
    REITER: [
      { id: "kamera", icon: "📷", name: "Kamera", kurz: "Kamera", hinweis: "Live-Kamera: „Friday, was siehst du?“", sel: "#camera",
        auf: () => { if (!sichtbar($("#camera"))) klick("#camera-live-btn"); }, zu: () => klick("#camera-x") },
      { id: "vision", icon: "👁", name: "Friday Vision", kurz: "Vision", hinweis: "Dinge und Gesten erkennen, Produkt-Scan, Fokus-Coach", sel: "#vision",
        auf: () => { if (!vision()?.offen) vision()?.open?.(); }, zu: () => vision()?.close?.() },
      { id: "wache", icon: "🛡", name: "Kamera-Wache", kurz: "Wache", hinweis: "Deine eigenen Kameras bewachen dein Zuhause", sel: "#wache",
        auf: () => { if (!sichtbar($("#wache"))) window.FridayWache?.open?.(); } },
      { id: "fotos", icon: "🖼", name: "Fotos", kurz: "Fotos", hinweis: "Fotos aus Vision und Kamera im Archiv", sel: "#archiv", nurReiter: true,
        auf: async () => {
          if (!sichtbar($("#archiv"))) window.FridayArchiv?.open?.();
          for (let i = 0; i < 20 && !$('#arc-filter [data-typ="foto"]'); i++) await warte(100);
          $('#arc-filter [data-typ="foto"]:not(.active)')?.click();
        } },
    ],
  }));

  // ---------- 🛠 Werkstatt-Zentrale ----------
  const W = () => window.FridayWerkstatt;
  const S = () => window.FridayStudio;
  // v6.2.0: Zerlegen ist ein eigener Reiter – im Labor oder direkt am Modell auf dem Tisch.
  const zerlegtGerade = () => sichtbar($("#zerlegelabor")) || Boolean($("#werkstatt")?.classList.contains("zg-an")) || Boolean($("#autostudio")?.classList.contains("zg-an"));
  const zerlegenZu = () => {
    W()?.zerlegenEnde?.(); S()?.zerlegenEnde?.();
    if (sichtbar($("#zerlegelabor"))) window.FridayZerlege?.close?.();
  };
  const unterZu = () => {
    zerlegenZu();
    if (S()?.autoOffen) S().schliessen?.();
    if (sichtbar($("#engine3d"))) klick("#engine3d-close") || $("#engine3d").classList.add("hidden");
    if (sichtbar($("#werkstatt-quellen"))) klick("#werkstatt-quellen-close") || $("#werkstatt-quellen").classList.add("hidden");
    $("#werkstatt-vorlagen")?.classList.add("hidden");
  };
  const werkstattAuf = () => { if (!sichtbar($("#werkstatt"))) W()?.open?.(); };
  window.FridayWerkstattZentrale = Object.freeze(baue({
    id: "wkz", marke: ["WERKSTATT", "ZENTRALE"], label: "Werkstatt-Zentrale", merker: "friday_werkstattzentrale_reiter", aktion: "werkstatt", ohneLeiste: true,
    REITER: [
      { id: "bau3d", icon: "🧊", name: "3D-Werkstatt", kurz: "3D", hinweis: "Hologramme bauen: Autos, Flugzeuge, Maschinen", sel: "#werkstatt",
        // Liegt noch ein Haus auf dem Tisch, gehen die Vorlagen auf: dort wählst du, was als Nächstes gebaut wird.
        auf: () => { werkstattAuf(); unterZu(); if (sichtbar($("#werkstatt-haus")) && $("#werkstatt-vorlagen")?.classList.contains("hidden")) klick("#werkstatt-beispiel"); } },
      { id: "haus", icon: "🏠", name: "Haus", kurz: "Haus", hinweis: "Häuser mit Grundriss, Etagen und Leitungen", sel: "#werkstatt", beobachte: ["#werkstatt-haus", "#werkstatt-vorlagen"],
        erkenne: () => sichtbar($("#werkstatt-haus")) && !sichtbar($("#werkstatt-vorlagen")) && !S()?.autoOffen && !sichtbar($("#engine3d")) && !sichtbar($("#werkstatt-quellen")) && !zerlegtGerade(),
        auf: () => { werkstattAuf(); unterZu(); if (!sichtbar($("#werkstatt-haus"))) W()?.bau?.("bau mir ein Einfamilienhaus"); } },
      { id: "auto", icon: "🏁", name: "Auto-Studio", kurz: "Autos", hinweis: "Autos im Studio, Modellreihen vergleichen", sel: "#werkstatt", beobachte: ["#autostudio"],
        erkenne: () => Boolean(S()?.autoOffen) && !zerlegtGerade(),
        auf: () => { werkstattAuf(); unterZu(); if (!S()?.auf?.()) W()?.bau?.("BMW M Modellreihe"); } },
      { id: "zerlegen", icon: "🔧", name: "Zerlegen", kurz: "Zerlegen", hinweis: "Was auf dem Tisch steht in seine Teile zerlegen, sonst das Zerlege-Labor (V8, Triebwerk, Getriebe …)", sel: "#werkstatt", beobachte: ["#zerlegelabor", "#autostudio"],
        erkenne: zerlegtGerade,
        auf: () => {
          werkstattAuf();
          if (zerlegtGerade()) return;
          if (S()?.autoOffen && S().zerlegen?.()) return;
          if (!S()?.autoOffen && W()?.hatModell && W().zerlegen?.()) return;
          window.FridayZerlege?.open?.();
        } },
      { id: "engine", icon: "⚙", name: "3D-Engine", kurz: "Engine", hinweis: "Projekte und Rechen-Programme", sel: "#werkstatt", beobachte: ["#engine3d"],
        erkenne: () => sichtbar($("#engine3d")),
        auf: () => { werkstattAuf(); zerlegenZu(); if (S()?.autoOffen) S().schliessen?.(); if (!sichtbar($("#engine3d"))) klick("#engine3d-open"); } },
      { id: "bib", icon: "◈", name: "Bibliothek", kurz: "Bibliothek", hinweis: "Echte 3D-Modelle und Datenquellen", sel: "#werkstatt", beobachte: ["#werkstatt-quellen"],
        erkenne: () => sichtbar($("#werkstatt-quellen")),
        auf: () => { werkstattAuf(); zerlegenZu(); if (S()?.autoOffen) S().schliessen?.(); if (!sichtbar($("#werkstatt-quellen"))) klick("#werkstatt-quellen-open"); } },
      { id: "web", icon: "🌐", name: "Webseiten", kurz: "Web", hinweis: "Webseiten bauen, Angebot und Preis", sel: "#webseiten",
        auf: () => { if (!sichtbar($("#webseiten"))) window.FridayWebseiten?.open?.(); } },
      { id: "spiele", icon: "🎮", name: "Spiele", kurz: "Spiele", hinweis: "Friday programmiert Spiele live", sel: "#spiele",
        auf: () => { if (!sichtbar($("#spiele"))) window.FridaySpiele?.open?.(); }, zu: () => window.FridaySpiele?.close?.() },
      { id: "video", icon: "🎬", name: "Video-Studio", kurz: "Video", hinweis: "Videos erstellen und schneiden (Schnitt-Team)", sel: "#schnitt",
        auf: () => { if (!sichtbar($("#schnitt"))) S()?.open?.(); }, zu: () => S()?.close?.() },
    ],
  }));

  const css = document.createElement("style");
  css.textContent = `
.zl { position: fixed; left: 0; right: 0; top: 0; z-index: 9040; display: flex; align-items: center; gap: 10px;
  padding: 7px 12px; padding-top: max(7px, env(safe-area-inset-top)); color: #fff;
  background: linear-gradient(180deg, #0b0805, #070504);
  border-bottom: 1px solid color-mix(in srgb, var(--cyan, #ff8a1e) 45%, transparent);
  box-shadow: 0 6px 22px rgba(0,0,0,.45); }
.zl[hidden] { display: none; }
.zl .zl-marke { font-weight: 800; letter-spacing: .14em; font-size: 13px; display: flex; align-items: center; gap: 7px; flex: none; }
.zl .zl-marke span:last-child { color: var(--gold, var(--cyan, #ff8a1e)); }
.zl .zl-punkt { width: 8px; height: 8px; border-radius: 50%; background: var(--cyan, #ff8a1e); box-shadow: 0 0 10px var(--cyan, #ff8a1e); }
.zl .zl-reiter { display: flex; gap: 6px; flex: 1; min-width: 0; overflow-x: auto; scrollbar-width: none; }
.zl .zl-reiter::-webkit-scrollbar { display: none; }
.zl .zl-reiter button { flex: none; display: flex; align-items: center; gap: 6px; padding: 7px 12px; border-radius: 10px; cursor: pointer;
  font: inherit; font-size: 13px; color: rgba(255,255,255,.75); background: rgba(255,255,255,.04); border: 1px solid rgba(255,255,255,.1); }
.zl .zl-reiter button i { font-style: normal; }
.zl .zl-reiter button em { display: none; font-style: normal; }
.zl .zl-reiter button[aria-selected="true"] { color: #fff; background: color-mix(in srgb, var(--cyan, #ff8a1e) 18%, transparent);
  border-color: color-mix(in srgb, var(--cyan, #ff8a1e) 65%, transparent); box-shadow: 0 0 14px color-mix(in srgb, var(--cyan, #ff8a1e) 30%, transparent); }
.zl .zl-knopf { flex: none; background: rgba(255,138,30,.12); color: var(--cyan, #ff8a1e); border: 1px solid color-mix(in srgb, var(--cyan, #ff8a1e) 50%, transparent);
  border-radius: 10px; padding: 7px 10px; font: inherit; font-size: 13px; cursor: pointer; }
@media (max-width: 1200px) { .zl .zl-marke { display: none; } }
@media (max-width: 900px) {
  .zl { gap: 6px; padding-left: 8px; padding-right: 8px; }
  .zl .zl-reiter { gap: 4px; }
  .zl .zl-reiter button { flex: 1 0 auto; min-width: 54px; flex-direction: column; gap: 1px; padding: 5px 4px; font-size: 15px; line-height: 1.1; }
  .zl .zl-reiter button b { display: none; }
  .zl .zl-reiter button em { display: block; font-size: 10px; letter-spacing: 0; white-space: nowrap; }
  .zl .zl-knopf { padding: 9px 10px; }
}`;
  document.head.appendChild(css);
})();
