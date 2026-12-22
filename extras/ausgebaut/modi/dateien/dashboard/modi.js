// F.R.Ai.D.A.Y Modi (v2.8.0) – oberste Ebene: Architekt-, Überwachungs-, Planungs-, Bau-Modus und mehr.
// • Fenster „Modi“: alle Modi als Kacheln, darunter der gewählte Modus mit seinen Funktionen,
//   Sprachbefehlen und dem, was noch kommt. Leere Modi bleiben sichtbar („kommt bald“).
// • Werkzeug-Menü: oben die Modus-Kacheln, darunter die Werkzeuge nach Modi geordnet (menue-plus.js).
// • Seitenleiste/iPhone-Leiste: Eintrag „Modi“. HUD oben: Chip mit dem aktiven Modus.
// • Sprache: „Friday, Architekt-Modus“, „zeig mir die Modi“, „Modus aus“ (server/src/modi.js → Aktion modus:<id>).
// Der aktive Modus steht in friday_modus (wird über einstellungen-sync.js auf den Mac gespiegelt).
(() => {
  "use strict";
  const MD = window.FridayModiDaten;
  const H = window.FridayHelfer;
  if (!MD || !H) return;
  const { MODI, oeffne } = MD;
  const esc = H.esc;
  const KEY = "friday_modus";
  const lies = () => { try { return localStorage.getItem(KEY) || ""; } catch { return ""; } };
  const schreib = (v) => { try { if (v) localStorage.setItem(KEY, v); else localStorage.removeItem(KEY); } catch { /* privat */ } };
  const svg = (inner, k = "md-i") => `<svg viewBox="0 0 24 24" class="${k}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
  // v7.1.0: Sammel-Kacheln zählen mit ihren Teilen (Bau = 1 Kachel, aber 4 Funktionen)
  const anzahl = (m) => m.f.reduce((n, e) => n + (e.teile?.length || 1), 0);
  const zahl = (m) => { const n = anzahl(m); return n ? `${n} Funktion${n === 1 ? "" : "en"}` : "kommt bald"; };

  let gewaehlt = lies() || MODI[0].id;

  // ---------- Fenster ----------
  const w = H.fenster({
    id: "modi", titel: "◆ Modi", klasse: "md-box",
    html: `
      <p class="hf-hinweis md-intro">Wähle einen Bereich. Jeder Modus sammelt alles, was Friday dafür kann.</p>
      <div class="md-kacheln" id="md-kacheln" role="tablist" aria-label="Modi"></div>
      <div class="md-detail" id="md-detail" aria-live="polite"></div>`,
    onOpen: (opts = {}) => {
      if (opts.modus && MD.finde(opts.modus)) gewaehlt = opts.modus; else if (lies()) gewaehlt = lies();
      zeichne();
      w.$(".hf-inhalt")?.scrollTo?.(0, 0); w.sheet.querySelector(".hf-box")?.scrollTo?.(0, 0);
      if (opts.modus) setTimeout(zumDetail, 60);
    },
  });

  function kachel(m, k = "md-kachel") {
    const an = m.id === gewaehlt, aktiv = m.id === lies();
    return `<button type="button" class="${k}${an ? " an" : ""}${aktiv ? " aktiv" : ""}${m.f.length ? "" : " leer"}" data-modus="${m.id}" style="--mc:${m.farbe}" role="tab" aria-selected="${an}">
      <span class="md-ring">${svg(m.svg)}</span>
      <span class="md-kt"><b>${esc(m.name)}</b><small>${esc(zahl(m))}</small></span>
      ${aktiv ? '<i class="md-punkt" title="Aktiver Modus"></i>' : ""}
    </button>`;
  }

  function iconFuer(e, m) {
    if (e.icon && MD.SYM?.[e.icon]) return svg(MD.SYM[e.icon], "md-fi");
    const z = CSS.escape(e.ziel || "");
    const row = e.ziel && document.querySelector(`#menu-pop .menu-row[data-target="${z}"] svg, #menu-pop .menu-row[href="${z}"] svg, #menu-ablage .menu-row[data-target="${z}"] svg, #menu-ablage .menu-row[href="${z}"] svg, #menu-ablage .menu-row#${z} svg`);
    if (row && !row.closest(".menu-neu")) return `<svg viewBox="0 0 24 24" class="md-fi" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${row.innerHTML}</svg>`;
    return svg(m.svg, "md-fi");
  }

  function zeichne() {
    w.$("#md-kacheln").innerHTML = MODI.map((m) => kachel(m)).join("");
    const m = MD.finde(gewaehlt) || MODI[0];
    const aktiv = lies() === m.id;
    const funktionen = m.f.length
      ? `<div class="md-funktionen">${m.f.map((e, i) => `<button type="button" class="md-f" data-i="${i}">
          ${iconFuer(e, m)}<span class="md-ft"><b>${esc(e.name)}</b><small>${esc(e.hint)}</small></span>${e.teile?.length ? `<em class="md-zahl">${e.teile.length}</em>` : ""}<span class="md-pfeil" aria-hidden="true">›</span></button>`).join("")}</div>`
      : `<div class="md-leer">${svg(m.svg, "md-leer-i")}<b>Dieser Bereich ist noch leer</b><span>Hier ist Platz für neue Funktionen. Sag Bescheid, was rein soll.</span></div>`;
    const sag = m.sag.length ? `<div class="md-block"><h3>🗣 Das kannst du sagen</h3><div class="md-sag">${[`Friday, ${m.titel}`, ...m.sag].map((s) => `<span>„${esc(s)}“</span>`).join("")}</div></div>` : "";
    const bald = m.bald.length ? `<div class="md-block"><h3>Kommt bald</h3><div class="md-bald">${m.bald.map((b) => `<span>${esc(b)}</span>`).join("")}</div></div>` : "";
    w.$("#md-detail").style.setProperty("--mc", m.farbe);
    w.$("#md-detail").innerHTML = `
      <div class="md-kopf">
        <span class="md-ring gross">${svg(m.svg)}</span>
        <div class="md-kopf-t"><small>MODUS</small><h3>${esc(m.titel)}</h3><p>${esc(m.text)}</p></div>
        <button type="button" class="hf-btn ${aktiv ? "leise" : "haupt"} md-an">${aktiv ? "Modus beenden" : "Modus aktivieren"}</button>
      </div>
      ${m.grenze ? `<p class="md-grenze">🔒 ${esc(m.grenze)}</p>` : ""}
      ${funktionen}${sag}${bald}`;
  }

  function zumDetail() {
    if (!matchMedia("(max-width: 900px)").matches) return;
    try { w.$("#md-detail").scrollIntoView({ block: "start", behavior: "smooth" }); } catch { /* egal */ }
  }

  w.$("#md-kacheln").addEventListener("click", (e) => {
    const b = e.target.closest("[data-modus]"); if (!b) return;
    gewaehlt = b.dataset.modus;
    zeichne();
    zumDetail();
  });
  w.$("#md-detail").addEventListener("click", (e) => {
    const m = MD.finde(gewaehlt); if (!m) return;
    if (e.target.closest(".md-an")) { setze(lies() === m.id ? "" : m.id); zeichne(); return; }
    const f = e.target.closest(".md-f"); if (!f) return;
    const eintrag = m.f[Number(f.dataset.i)];
    if (!eintrag) return;
    if (lies() !== m.id) setze(m.id);
    w.zu();
    // Knopf-Ziele direkt (wie das Werkzeug-Menü), sonst über den Öffner
    if (eintrag.o.startsWith("url:")) oeffne(eintrag.o); // im Klick, sonst blockt Safari das neue Fenster
    else setTimeout(() => oeffne(eintrag.o), 30);
  });

  // ---------- v7.1.0: Sammel-Fach – eine Kachel, darin alle zusammengehörigen Funktionen ----------
  // Kevins Wunsch: „alles was zusammengehört zusammenpacken … nicht 10 verschiedene“.
  // Teile ohne eigene Zeile (z. B. alte Kacheln) holen ihr Symbol aus der Ablage (menue-plus.js).
  let fach = null;
  const fw = H.fenster({
    id: "sammel", titel: "◆ Werkzeuge", klasse: "md-box md-fach",
    html: `<div class="md-detail" id="md-fach"></div>`,
    onOpen: () => { fw.$(".hf-inhalt")?.scrollTo?.(0, 0); },
  });
  function teilIcon(t, m) {
    const z = t.o.startsWith("#") && !t.o.includes(">") ? t.o.slice(1) : t.o.startsWith("url:") ? t.o.slice(4) : "";
    return iconFuer({ ziel: z }, m);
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

  // ---------- Aktiver Modus: Chip im HUD + Markierung ----------
  function setze(id) {
    const m = id ? MD.finde(id) : null;
    schreib(m ? m.id : "");
    document.documentElement.dataset.modus = m ? m.id : "";
    const chip = document.getElementById("hb-modus");
    if (chip) {
      chip.style.setProperty("--mc", m ? m.farbe : "var(--cyan)");
      chip.classList.toggle("an", Boolean(m));
      chip.querySelector("b").textContent = m ? m.name : "wählen";
      chip.title = m ? `${m.titel} – tippen zum Wechseln` : "Modus wählen";
    }
    document.querySelectorAll("#menu-pop .wz-modus").forEach((b) => b.classList.toggle("aktiv", b.dataset.modus === (m?.id || "")));
  }

  const hud = document.querySelector(".hud-bar");
  if (hud && !document.getElementById("hb-modus")) {
    const c = document.createElement("button");
    c.type = "button"; c.id = "hb-modus"; c.className = "hb-chip hb-btn hb-modus";
    c.innerHTML = `${svg('<rect x="3" y="3" width="7" height="7" rx="1.6"/><rect x="14" y="3" width="7" height="7" rx="1.6"/><rect x="3" y="14" width="7" height="7" rx="1.6"/><rect x="14" y="14" width="7" height="7" rx="1.6"/>', "hb-mi")}Modus <b>–</b>`;
    c.addEventListener("click", () => w.auf({ modus: lies() || gewaehlt }));
    hud.insertBefore(c, hud.firstChild);
  }

  // ---------- Seitenleiste / iPhone-Leiste ----------
  document.querySelectorAll('.nav-item[data-nav="modi"]').forEach((b) => b.addEventListener("click", () => {
    w.auf({});
    setTimeout(() => document.querySelectorAll(".nav-item").forEach((n) => n.classList.toggle("active", n.dataset.nav === "home")), 400);
  }));

  // ---------- Werkzeug-Menü: Modus-Kacheln oben, Farben je Modus ----------
  function menue() {
    const pop = document.getElementById("menu-pop");
    if (!pop || pop.dataset.modi) return;
    pop.dataset.modi = "1";
    pop.classList.add("md-menue");
    const top = pop.querySelector(".wz-top");
    if (top) {
      const box = document.createElement("div");
      box.className = "wz-modi";
      box.innerHTML = `<div class="wz-modi-titel"><b>Modi</b><small>Tippen öffnet den Bereich</small></div>
        <div class="wz-modi-raster">${MODI.map((m) => `<button type="button" class="wz-modus${m.f.length ? "" : " leer"}" data-modus="${m.id}" style="--mc:${m.farbe}" title="${esc(m.titel)}: ${esc(m.kurz)}">${svg(m.svg)}<span>${esc(m.name)}</span></button>`).join("")}</div>`;
      top.prepend(box);
      box.addEventListener("click", (e) => {
        const b = e.target.closest("[data-modus]"); if (!b) return;
        e.stopPropagation();
        pop.classList.add("hidden");
        setze(b.dataset.modus);
        w.auf({ modus: b.dataset.modus });
      });
    }
    pop.querySelectorAll(".wz-gruppe[data-modus]").forEach((g) => {
      const m = MD.finde(g.dataset.modus); if (!m) return;
      g.style.setProperty("--c", m.farbe);
      g.querySelectorAll(".menu-sep, .menu-row").forEach((el) => el.style.setProperty("--c", m.farbe));
      const s = g.querySelector(".menu-sep");
      if (s && !s.querySelector(".wz-alle")) {
        const a = document.createElement("button");
        a.type = "button"; a.className = "wz-alle"; a.textContent = "Modus ›";
        a.title = `${m.titel} öffnen`;
        a.addEventListener("click", (e) => { e.stopPropagation(); pop.classList.add("hidden"); setze(m.id); w.auf({ modus: m.id }); });
        s.appendChild(a);
      }
    });
  }

  // ---------- Sprache: Aktionen vom Server ----------
  addEventListener("friday-aktionen", (e) => {
    const acts = e.detail?.actions || [];
    const a = acts.find((x) => typeof x === "string" && (x === "modi" || x.startsWith("modus:")));
    if (!a) return;
    if (a === "modi") { w.auf({}); return; }
    const id = a.slice(6);
    if (id === "aus") { setze(""); if (w.offen()) zeichne(); return; }
    if (!MD.finde(id)) return;
    setze(id);
    // v3.3.0: „starte die Überwachung“ öffnet direkt die Überwachung (ueberwachung-fenster.js), nicht das Modus-Fenster.
    if (acts.includes("ueberwachung_zentrale")) { if (w.offen()) w.zu(); return; }
    w.auf({ modus: id });
  });
  addEventListener("storage", (e) => { if (e.key === KEY) { setze(lies()); if (w.offen()) zeichne(); } });

  // ---------- Stil ----------
  const style = document.createElement("style");
  style.textContent = `
.md-box { width: min(1180px, 100%); }
.md-intro { margin: 0; }
.md-kacheln { display: grid; grid-template-columns: repeat(auto-fill, minmax(178px, 1fr)); gap: 8px; }
.md-kachel { --mc: var(--cyan); position: relative; display: flex; align-items: center; gap: 10px; padding: 10px 12px; text-align: left; cursor: pointer;
  border: 1px solid var(--u-rand-soft, var(--line)); border-radius: 14px; color: var(--text); font: inherit;
  background: linear-gradient(160deg, color-mix(in srgb, var(--mc) 10%, rgba(255,255,255,.02)), rgba(0,0,0,.25)); transition: transform .15s, border-color .15s, box-shadow .15s; }
.md-kachel:hover { transform: translateY(-1px); border-color: color-mix(in srgb, var(--mc) 70%, transparent); }
.md-kachel.an { border-color: var(--mc); box-shadow: 0 0 0 1px var(--mc), 0 0 22px color-mix(in srgb, var(--mc) 40%, transparent); }
.md-kachel.leer { opacity: .62; } .md-kachel.leer.an { opacity: 1; }
.md-ring { flex: none; width: 38px; height: 38px; border-radius: 50%; display: grid; place-items: center; color: var(--mc);
  border: 1px solid color-mix(in srgb, var(--mc) 55%, transparent); background: radial-gradient(circle, color-mix(in srgb, var(--mc) 22%, transparent), transparent 70%);
  box-shadow: inset 0 0 10px color-mix(in srgb, var(--mc) 30%, transparent), 0 0 12px color-mix(in srgb, var(--mc) 25%, transparent); }
.md-ring .md-i { width: 21px; height: 21px; filter: drop-shadow(0 0 4px var(--mc)); }
.md-ring.gross { width: 64px; height: 64px; } .md-ring.gross .md-i { width: 34px; height: 34px; }
.md-kt { display: flex; flex-direction: column; min-width: 0; }
.md-kt b { font-size: 14px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.md-kt small { font-size: 11.5px; color: var(--muted); white-space: nowrap; }
.md-punkt { position: absolute; top: 8px; right: 9px; width: 8px; height: 8px; border-radius: 50%; background: var(--mc); box-shadow: 0 0 10px var(--mc); }
.md-detail { --mc: var(--cyan); display: flex; flex-direction: column; gap: 14px; padding: 16px; border-radius: 18px; scroll-margin-top: 10px;
  border: 1px solid color-mix(in srgb, var(--mc) 40%, transparent);
  background: radial-gradient(ellipse at 0% 0%, color-mix(in srgb, var(--mc) 14%, transparent), transparent 60%), rgba(0,0,0,.22); }
.md-kopf { display: flex; align-items: center; gap: 16px; }
.md-kopf-t { flex: 1; min-width: 0; }
.md-kopf-t small { font-size: 10.5px; letter-spacing: .3em; color: var(--mc); font-family: var(--font-head, inherit); }
.md-kopf-t h3 { margin: 2px 0 4px !important; font-size: 22px; letter-spacing: .04em; color: var(--u-titel, var(--text)); text-shadow: 0 0 16px color-mix(in srgb, var(--mc) 45%, transparent); }
.md-kopf-t p { margin: 0; font-size: 13.5px; color: var(--muted); line-height: 1.45; }
.md-kopf .md-an { flex: none; }
.md-grenze { margin: 0; font-size: 12.5px; padding: 8px 11px; border-radius: 10px; border: 1px dashed color-mix(in srgb, var(--mc) 55%, transparent); color: var(--text); background: rgba(0,0,0,.2); }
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
.md-block h3 { margin: 0 0 8px !important; font-size: 11.5px; letter-spacing: .14em; text-transform: uppercase; color: var(--u-titel, var(--mc)); }
.md-sag, .md-bald { display: flex; flex-wrap: wrap; gap: 6px; }
.md-sag span { font-size: 12.5px; padding: 5px 10px; border-radius: 999px; border: 1px solid color-mix(in srgb, var(--mc) 35%, transparent); background: color-mix(in srgb, var(--mc) 8%, transparent); }
.md-bald span { font-size: 12.5px; padding: 5px 10px; border-radius: 10px; border: 1px dashed var(--u-rand-soft, var(--line)); color: var(--muted); }
.md-bald span::before { content: "○ "; color: var(--mc); }
.md-leer { display: flex; flex-direction: column; align-items: center; gap: 6px; text-align: center; padding: 26px 12px; border-radius: 14px; border: 1px dashed color-mix(in srgb, var(--mc) 45%, transparent); color: var(--muted); font-size: 13px; }
.md-leer b { color: var(--text); font-size: 15px; }
.md-leer-i { width: 40px; height: 40px; color: var(--mc); opacity: .7; }

/* HUD-Chip */
.hb-modus { --mc: var(--cyan); display: inline-flex; align-items: center; gap: 6px; }
.hb-modus .hb-mi { width: 14px; height: 14px; color: var(--mc); }
.hb-modus.an { border-color: color-mix(in srgb, var(--mc) 65%, transparent) !important; box-shadow: 0 0 14px color-mix(in srgb, var(--mc) 30%, transparent); }
.hb-modus.an b { color: var(--mc); }

/* Werkzeug-Menü: Modus-Kacheln */
.menu-pop .wz-modi { grid-column: 1 / -1; display: flex; flex-direction: column; gap: 8px; margin-bottom: 4px; }
.wz-modi-titel { display: flex; align-items: baseline; gap: 8px; padding: 0 2px; }
.wz-modi-titel b { font-size: 11px; letter-spacing: .24em; text-transform: uppercase; color: var(--u-titel, var(--cyan)); }
.wz-modi-titel small { font-size: 11px; color: var(--muted); }
.wz-modi-raster { display: grid; grid-template-columns: repeat(auto-fill, minmax(92px, 1fr)); gap: 6px; }
.wz-modus { --mc: var(--cyan); position: relative; display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 9px 4px 7px; cursor: pointer; font: inherit; font-size: 12px; color: var(--text);
  border: 1px solid color-mix(in srgb, var(--mc) 30%, transparent); border-radius: 12px; background: linear-gradient(180deg, color-mix(in srgb, var(--mc) 12%, transparent), rgba(0,0,0,.2)); }
.wz-modus .md-i { width: 22px; height: 22px; color: var(--mc); filter: drop-shadow(0 0 5px var(--mc)); }
.wz-modus span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
.wz-modus:hover, .wz-modus:focus-visible { outline: 0; border-color: var(--mc); box-shadow: 0 0 14px color-mix(in srgb, var(--mc) 35%, transparent); }
.wz-modus.leer { opacity: .6; }
.wz-modus.aktiv::after { content: ""; position: absolute; top: 6px; right: 7px; width: 7px; height: 7px; border-radius: 50%; background: var(--mc); box-shadow: 0 0 8px var(--mc); }
.menu-pop.wz-sucht .wz-modi { display: none; }
.menu-pop .menu-sep .wz-alle { margin-left: auto; order: 3; flex: none; border: 1px solid color-mix(in srgb, var(--c, var(--cyan)) 45%, transparent); background: transparent; color: var(--c, var(--cyan));
  border-radius: 999px; padding: 2px 9px; font: inherit; font-size: 10px; letter-spacing: .08em; cursor: pointer; }
.menu-pop .menu-sep .wz-alle:hover { background: color-mix(in srgb, var(--c, var(--cyan)) 18%, transparent); }
.menu-pop.gs-menu .menu-sep:has(.wz-alle)::after { order: 2; }
.menu-pop .menu-bald { font-size: 12px; color: var(--muted); padding: 8px 10px; border: 1px dashed var(--u-rand-soft, var(--line)); border-radius: 10px; margin: 2px 0; }

@media (max-width: 900px) {
  .md-kacheln { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
  .md-kachel { flex-direction: column; align-items: center; text-align: center; gap: 5px; padding: 10px 4px 8px; }
  .md-kt { align-items: center; max-width: 100%; }
  .md-kt b { font-size: 12.5px; max-width: 100%; }
  .md-kt small { font-size: 10.5px; }
  .md-ring { width: 34px; height: 34px; }
  .md-detail { padding: 12px; scroll-margin-top: 96px; }
  .md-kopf { flex-wrap: wrap; gap: 12px; }
  .md-ring.gross { width: 50px; height: 50px; } .md-ring.gross .md-i { width: 27px; height: 27px; }
  .md-kopf-t { flex: 1 1 calc(100% - 64px); }
  .md-kopf-t h3 { font-size: 19px; }
  .md-kopf .md-an { width: 100%; }
  .md-funktionen { grid-template-columns: 1fr; }
  .wz-modi-raster { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .wz-modus { font-size: 11px; padding: 8px 2px 6px; }
}`;
  document.head.appendChild(style);

  menue();
  setTimeout(menue, 1600); // falls das Menü später fertig wird
  setze(lies());
  window.FridayModi = { open: (opts) => w.auf(opts || {}), setze, aktiv: lies, offen: w.offen, sammel };
})();
