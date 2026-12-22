// F.R.Ai.D.A.Y Sammel-Fächer im Werkzeug-Menü (v7.1.0) – seit v9.7.0 OHNE Modi.
// Kevins Wunsch (22.12.2026): „Die Modi kannst du raus nehmen, aber die Anordnung der einzelnen Sachen kannst du so lassen.“
// • Weg: Modus-Fenster, Knopf „Modus wählen“ oben, Eintrag „Modi“ links/iPhone-Leiste, Modus-Kacheln oben im Menü,
//   „Modus ›“-Knöpfe an den Bereichen, gemerkter aktiver Modus (friday_modus). Alte Fassung: extras/ausgebaut/modi/.
// • Bleibt: Das Werkzeug-Menü ist genau so geordnet wie vorher (Bereiche + Kacheln aus modi-daten.js, menue-plus.js),
//   jeder Bereich behält seine Farbe, Sammel-Kacheln öffnen weiter ihr kleines Fach mit allen Teilen.
// • Sprache: „Friday, Architekt-Modus“ antwortet weiter (server/src/modi.js). Statt eines Modus-Fensters springt das
//   Werkzeug-Menü zum passenden Bereich; Kommando/System/Wissen öffnen Fridays System-Fenster.
(() => {
  "use strict";
  const MD = window.FridayModiDaten;
  const H = window.FridayHelfer;
  if (!MD || !H) return;
  const { oeffne } = MD;
  const esc = H.esc;
  const svg = (inner, k = "md-i") => `<svg viewBox="0 0 24 24" class="${k}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;

  // Alte Merker der Modi aufräumen (einmalig, harmlos)
  try { if (localStorage.getItem("friday_modus") != null) localStorage.removeItem("friday_modus"); } catch { /* privat */ }
  delete document.documentElement.dataset.modus;
  document.getElementById("hb-modus")?.remove();
  document.querySelectorAll('.nav-item[data-nav="modi"]').forEach((b) => b.remove());

  function iconFuer(ziel, m) {
    const z = CSS.escape(ziel || "");
    const row = ziel && document.querySelector(`#menu-pop .menu-row[data-target="${z}"] svg, #menu-pop .menu-row[href="${z}"] svg, #menu-ablage .menu-row[data-target="${z}"] svg, #menu-ablage .menu-row[href="${z}"] svg, #menu-ablage .menu-row#${z} svg`);
    if (row && !row.closest(".menu-neu")) return `<svg viewBox="0 0 24 24" class="md-fi" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${row.innerHTML}</svg>`;
    return svg(m.svg, "md-fi");
  }

  // ---------- Sammel-Fach – eine Kachel, darin alle zusammengehörigen Funktionen ----------
  let fach = null;
  const fw = H.fenster({
    id: "sammel", titel: "◆ Werkzeuge", klasse: "md-box md-fach",
    html: `<div class="md-detail" id="md-fach"></div>`,
    onOpen: () => { fw.$(".hf-inhalt")?.scrollTo?.(0, 0); },
  });
  function teilIcon(t, m) {
    const z = t.o.startsWith("#") && !t.o.includes(">") ? t.o.slice(1) : t.o.startsWith("url:") ? t.o.slice(4) : "";
    return iconFuer(z, m);
  }
  function sammel(m, e) {
    fach = { m, e };
    fw.$("h2").textContent = `◆ ${e.name}`;
    const d = fw.$("#md-fach");
    d.style.setProperty("--mc", m.farbe);
    d.innerHTML = `
      <div class="md-kopf">
        <span class="md-ring gross">${e.icon && MD.SYM?.[e.icon] ? svg(MD.SYM[e.icon]) : svg(m.svg)}</span>
        <div class="md-kopf-t"><small>${esc(m.name.toUpperCase())}</small><h3>${esc(e.name)}</h3><p>${esc(e.hint)}</p></div>
      </div>
      <div class="md-funktionen">${e.teile.map((t, i) => `<button type="button" class="md-f" data-t="${i}">
        ${teilIcon(t, m)}<span class="md-ft"><b>${esc(t.name)}</b><small>${esc(t.hint)}</small></span><span class="md-pfeil" aria-hidden="true">›</span></button>`).join("")}</div>`;
    fw.auf();
  }
  fw.$("#md-fach").addEventListener("click", (ev) => {
    const b = ev.target.closest(".md-f"); if (!b || !fach) return;
    const t = fach.e.teile[Number(b.dataset.t)]; if (!t) return;
    fw.zu();
    if (t.o.startsWith("url:")) oeffne(t.o); else setTimeout(() => oeffne(t.o), 30);
  });

  // ---------- Werkzeug-Menü: Bereiche behalten ihre Farbe ----------
  function menue() {
    const pop = document.getElementById("menu-pop");
    if (!pop) return;
    pop.querySelectorAll(".wz-modi, .wz-alle").forEach((el) => el.remove());
    pop.classList.remove("md-menue");
    pop.querySelectorAll(".wz-gruppe[data-modus]").forEach((g) => {
      const m = MD.finde(g.dataset.modus); if (!m) return;
      g.style.setProperty("--c", m.farbe);
      g.querySelectorAll(".menu-sep, .menu-row").forEach((el) => el.style.setProperty("--c", m.farbe));
    });
  }

  /** Werkzeug-Menü öffnen und (optional) zum Bereich springen, kurz aufleuchten lassen. */
  function zeigeBereich(id) {
    const pop = document.getElementById("menu-pop");
    if (!pop) return;
    pop.classList.remove("hidden");
    if (!id) return;
    const g = pop.querySelector(`.wz-gruppe[data-modus="${CSS.escape(id)}"]`);
    if (!g) return;
    setTimeout(() => {
      try { g.scrollIntoView({ block: "center", behavior: "smooth" }); } catch { /* egal */ }
      g.classList.remove("wz-blink"); void g.offsetWidth; g.classList.add("wz-blink");
      setTimeout(() => g.classList.remove("wz-blink"), 2600);
    }, 80);
  }

  // ---------- Sprache: Aktionen vom Server ----------
  // Modi mit Rückfrage („Was soll ich bauen?“) bleiben ruhig – die Antwort öffnet dann das Richtige.
  const MIT_FRAGE = new Set(["architekt", "planung", "bau", "welt", "kreativ", "unterwegs", "wissen", "gesundheit"]);
  addEventListener("friday-aktionen", (e) => {
    const acts = e.detail?.actions || [];
    const a = acts.find((x) => typeof x === "string" && (x === "modi" || x.startsWith("modus:")));
    if (!a) return;
    if (a === "modi") { zeigeBereich(""); return; }
    const id = a.slice(6);
    if (id === "aus" || MIT_FRAGE.has(id) || acts.includes("ueberwachung_zentrale")) return;
    if ((id === "system" || id === "kommando") && window.FridaySystem?.open) { window.FridaySystem.open(id === "kommando" ? "werkzeuge" : "uebersicht"); return; }
    if (MD.finde(id)) zeigeBereich(id);
  });

  // ---------- Stil (nur noch für die Sammel-Fächer) ----------
  const style = document.createElement("style");
  style.textContent = `
.md-box { width: min(1180px, 100%); }
.md-ring { flex: none; width: 38px; height: 38px; border-radius: 50%; display: grid; place-items: center; color: var(--mc);
  border: 1px solid color-mix(in srgb, var(--mc) 55%, transparent); background: radial-gradient(circle, color-mix(in srgb, var(--mc) 22%, transparent), transparent 70%);
  box-shadow: inset 0 0 10px color-mix(in srgb, var(--mc) 30%, transparent), 0 0 12px color-mix(in srgb, var(--mc) 25%, transparent); }
.md-ring .md-i { width: 21px; height: 21px; filter: drop-shadow(0 0 4px var(--mc)); }
.md-ring.gross { width: 64px; height: 64px; } .md-ring.gross .md-i { width: 34px; height: 34px; }
.md-detail { --mc: var(--cyan); display: flex; flex-direction: column; gap: 14px; padding: 16px; border-radius: 18px; scroll-margin-top: 10px;
  border: 1px solid color-mix(in srgb, var(--mc) 40%, transparent);
  background: radial-gradient(ellipse at 0% 0%, color-mix(in srgb, var(--mc) 14%, transparent), transparent 60%), rgba(0,0,0,.22); }
.md-kopf { display: flex; align-items: center; gap: 16px; }
.md-kopf-t { flex: 1; min-width: 0; }
.md-kopf-t small { font-size: 10.5px; letter-spacing: .3em; color: var(--mc); font-family: var(--font-head, inherit); }
.md-kopf-t h3 { margin: 2px 0 4px !important; font-size: 22px; letter-spacing: .04em; color: var(--u-titel, var(--text)); text-shadow: 0 0 16px color-mix(in srgb, var(--mc) 45%, transparent); }
.md-kopf-t p { margin: 0; font-size: 13.5px; color: var(--muted); line-height: 1.45; }
.md-funktionen { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 8px; }
.md-f { display: flex; align-items: center; gap: 11px; padding: 10px 12px; border-radius: 12px; text-align: left; cursor: pointer; font: inherit; color: var(--text);
  border: 1px solid var(--u-rand-soft, var(--line)); background: rgba(0,0,0,.28); transition: border-color .15s, background .15s, box-shadow .15s; }
.md-f:hover, .md-f:focus-visible { outline: 0; border-color: var(--mc); background: linear-gradient(90deg, color-mix(in srgb, var(--mc) 16%, transparent), rgba(0,0,0,.2)); box-shadow: 0 0 14px color-mix(in srgb, var(--mc) 25%, transparent); }
.md-fi { flex: none; width: 22px; height: 22px; padding: 6px; border-radius: 10px; color: var(--mc); box-sizing: content-box;
  border: 1px solid color-mix(in srgb, var(--mc) 40%, transparent); background: color-mix(in srgb, var(--mc) 10%, transparent); }
.md-ft { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.md-ft b { font-size: 14px; font-weight: 600; }
.md-ft small { font-size: 12px; color: var(--muted); }
.md-pfeil { color: var(--mc); font-size: 20px; opacity: .7; }
.md-zahl, .menu-pop .menu-row .wz-zahl { flex: none; margin-left: auto; min-width: 20px; height: 20px; padding: 0 6px; box-sizing: border-box; border-radius: 999px; display: inline-grid; place-items: center;
  font: 600 11px/1 var(--font-ui, inherit); font-style: normal; color: var(--mc, var(--c, var(--cyan))); border: 1px solid color-mix(in srgb, var(--mc, var(--c, var(--cyan))) 50%, transparent);
  background: color-mix(in srgb, var(--mc, var(--c, var(--cyan))) 12%, transparent); }
.md-fach { width: min(760px, 100%); }
.menu-pop .menu-bald { font-size: 12px; color: var(--muted); padding: 8px 10px; border: 1px dashed var(--u-rand-soft, var(--line)); border-radius: 10px; margin: 2px 0; }
.menu-pop .wz-gruppe.wz-blink { animation: wz-blink 1.2s ease-in-out 2; }
@keyframes wz-blink { 50% { box-shadow: 0 0 0 2px var(--c, var(--cyan)), 0 0 26px color-mix(in srgb, var(--c, var(--cyan)) 55%, transparent); } }
@media (max-width: 900px) {
  .md-detail { padding: 12px; }
  .md-kopf { flex-wrap: wrap; gap: 12px; }
  .md-ring.gross { width: 50px; height: 50px; } .md-ring.gross .md-i { width: 27px; height: 27px; }
  .md-kopf-t { flex: 1 1 calc(100% - 64px); }
  .md-kopf-t h3 { font-size: 19px; }
  .md-funktionen { grid-template-columns: 1fr; }
}`;
  document.head.appendChild(style);

  menue();
  setTimeout(menue, 1600); // falls das Menü später fertig wird
  window.FridayModi = { sammel, zeigeBereich };
})();
