// Designs (v1.209.0): komplette Looks für das ganze Dashboard, nicht nur eine Akzentfarbe.
//   standard = 01 Neon-Orange (bisheriger Look)
//   royal    = 02 Royal Purple (Violett/Neon, nach Kevins Vorlagebild)
//   platinum = 04 Platinum (Silber/Blau mit Kontrollraum im Hintergrund)
// Gespeichert als friday_design (wird über einstellungen-sync.js auf den Mac gespiegelt).
// Neue Designs tragen ein „NEU“-Schild, bis das Datum in neuBis vorbei ist.
//
// Live-Vorschau: Wer in den Einstellungen Design, Akzentfarbe oder Schrift ändert, sieht das
// Ergebnis sofort. Das Einstellungs-Fenster klappt dafür nach unten weg, unten erscheint eine
// Leiste mit „Speichern“ / „Verwerfen“ / „Menü“ und Knöpfen zum schnellen Umschalten der Designs.
// Läuft im <head> (setzt data-design sofort, damit nichts aufblitzt); die Oberfläche baut sich nach DOMContentLoaded.
(() => {
  "use strict";
  const DESIGNS = [
    { id: "standard", nr: "01", name: "Neon-Orange", info: "Schwarz + Neon-Orange, Glas-Optik", theme: "orange", farben: ["#050403", "#ff8a1e", "#ffe9d6"] },
    { id: "royal", nr: "02", name: "Royal Purple", info: "Tiefes Violett, Neon-Rahmen, Nebel", theme: "royal", farben: ["#0a0318", "#a855ff", "#f3eaff"], neuBis: "2027-01-15" },
    { id: "platinum", nr: "04", name: "Platinum", info: "Silber + Blau, Kontrollraum", theme: "platin", farben: ["#05070b", "#d4dde9", "#4da3ff"], neuBis: "2027-01-15" },
  ];
  const META = { standard: "#050403", royal: "#07020f", platinum: "#05070b" };
  const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  const set = (k, v) => { try { if (v === null || v === undefined) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* privat */ } };
  const finde = (id) => DESIGNS.find((d) => d.id === id) || DESIGNS[0];
  const istNeu = (d) => Boolean(d.neuBis) && Date.now() < Date.parse(d.neuBis);
  const aktuell = () => finde(get("friday_design")).id;

  // Sofort im <head>: Design setzen, bevor irgendetwas gemalt wird.
  function setzeAttr(id) {
    document.documentElement.dataset.design = id;
    const m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute("content", META[id] || META.standard);
  }
  setzeAttr(aktuell());

  // Design anwenden. theme=true stellt auch die passende Akzentfarbe ein.
  function anwenden(id, { theme = true } = {}) {
    const d = finde(id);
    set("friday_design", d.id);
    setzeAttr(d.id);
    if (theme && window.FridayTheme) window.FridayTheme(d.theme);
    malen();
    window.dispatchEvent(new Event("friday-settings"));
  }
  window.FridayDesign = { liste: DESIGNS, anwenden, aktuell };

  // Wenn die Einstellungen vom Mac nachgeladen werden (anderes Gerät hat umgestellt)
  window.addEventListener("storage", (e) => { if (e.key === "friday_design") { setzeAttr(aktuell()); malen(); } });

  // ---------------- Oberfläche ----------------
  let box = null; // #settings
  let leiste = null;
  let vorher = null; // Zustand vor der ersten Änderung (für „Verwerfen“)
  let still = false; // beim Zurückstellen keine neue Vorschau auslösen

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const neuSchild = '<span class="dz-neu" aria-label="neu">NEU</span>';

  function karteHtml(d) {
    const [bg, ak, tx] = d.farben;
    return `<button type="button" class="dz-karte" data-design="${d.id}" data-kein-haken style="--dz-bg:${bg};--dz-ak:${ak};--dz-tx:${tx}" aria-pressed="false">
      <span class="dz-bild dz-bild-${d.id}" aria-hidden="true">
        <i class="dz-side"><i></i><i></i><i></i><i></i></i>
        <i class="dz-mitte"><i class="dz-kreis"></i><i class="dz-reihe"><i></i><i></i><i></i></i></i>
        <i class="dz-rechts"><i></i><i></i><i></i></i>
      </span>
      <span class="dz-txt"><b><small>${esc(d.nr)}</small> ${esc(d.name)}${istNeu(d) ? " " + neuSchild : ""}</b><small>${esc(d.info)}</small></span>
      <span class="dz-haken" aria-hidden="true">✓</span>
    </button>`;
  }

  function gruppeBauen() {
    const pane = box.querySelector('.set-pane[data-pane="aussehen"]');
    if (!pane || pane.querySelector(".dz-gruppe")) return;
    const g = document.createElement("div");
    g.className = "set-group dz-gruppe";
    g.innerHTML = `<div class="set-g-head"><span class="set-g-ico">◆</span><div class="set-g-txt"><h3>Design ${DESIGNS.some(istNeu) ? neuSchild : ""}</h3><small>Kompletter Look: Farben, Glas, Menüs, Karten, Hintergrund</small></div></div>
      <div class="set-g-body">
        <div class="dz-raster">${DESIGNS.map(karteHtml).join("")}</div>
        <small class="muted small-text dz-tipp">Tipp: Beim Antippen klappt das Menü weg, damit du das Ergebnis sofort siehst. Unten kannst du dann speichern, verwerfen oder weiter umschalten.</small>
      </div>`;
    const kopf = pane.querySelector(".set-pane-kopf");
    kopf ? kopf.after(g) : pane.prepend(g);
    g.addEventListener("click", (e) => {
      const k = e.target.closest(".dz-karte");
      if (!k) return;
      vorschauStart();
      anwenden(k.dataset.design);
    });
    // Schnellzugriff: gleiche Karten ganz oben
    const schnell = box.querySelector('.set-pane[data-pane="schnell"]');
    if (schnell && !schnell.querySelector(".dz-gruppe")) {
      const s = g.cloneNode(true);
      s.querySelector(".dz-tipp")?.remove();
      const sk = schnell.querySelector(".set-pane-kopf");
      sk ? sk.after(s) : schnell.prepend(s);
      s.addEventListener("click", (e) => { const k = e.target.closest(".dz-karte"); if (!k) return; vorschauStart(); anwenden(k.dataset.design); });
    }
    // NEU-Schild am Reiter „Aussehen“
    const tab = box.querySelector('.set-tab[data-set-tab="aussehen"] .set-tab-txt b');
    if (tab && DESIGNS.some(istNeu) && !tab.querySelector(".dz-neu")) tab.insertAdjacentHTML("beforeend", " " + neuSchild);
  }

  function malen() {
    const id = aktuell();
    document.querySelectorAll(".dz-karte, .dz-chip").forEach((k) => {
      const an = k.dataset.design === id;
      k.classList.toggle("on", an);
      k.setAttribute("aria-pressed", an ? "true" : "false");
    });
    const n = leiste?.querySelector(".dz-l-name");
    if (n) { const d = finde(id); n.textContent = `${d.nr} ${d.name}`; }
  }

  // ---------- Live-Vorschau ----------
  function zustand() {
    return { design: aktuell(), theme: get("friday_theme") || "orange", farbe: get("friday_themefarbe"), font: get("friday_font") || "1" };
  }
  function leisteBauen() {
    if (leiste) return;
    leiste = document.createElement("div");
    leiste.id = "dz-leiste";
    leiste.className = "dz-leiste hidden";
    leiste.setAttribute("role", "dialog");
    leiste.setAttribute("aria-label", "Design-Vorschau");
    leiste.setAttribute("data-kein-haken", "");
    leiste.innerHTML = `<div class="dz-l-kopf"><span class="dz-l-punkt"></span><span><small>Vorschau</small><b class="dz-l-name"></b></span></div>
      <div class="dz-l-wahl">
        <button type="button" class="dz-l-pfeil" data-schritt="-1" aria-label="Voriges Design">‹</button>
        ${DESIGNS.map((d) => `<button type="button" class="dz-chip" data-design="${d.id}" style="--dz-ak:${d.farben[1]}"><i></i>${esc(d.name)}${istNeu(d) ? neuSchild : ""}</button>`).join("")}
        <button type="button" class="dz-l-pfeil" data-schritt="1" aria-label="Nächstes Design">›</button>
      </div>
      <div class="dz-l-knoepfe">
        <button type="button" class="ghost dz-l-menue" title="Einstellungen wieder aufklappen">⚙ Menü</button>
        <button type="button" class="ghost dz-l-weg" title="Alles wie vorher">↺ Verwerfen</button>
        <button type="button" class="dz-l-ok">✓ Speichern</button>
      </div>`;
    document.body.appendChild(leiste);
    leiste.addEventListener("click", (e) => {
      const chip = e.target.closest(".dz-chip");
      if (chip) { anwenden(chip.dataset.design); return; }
      const pf = e.target.closest(".dz-l-pfeil");
      if (pf) {
        const i = DESIGNS.findIndex((d) => d.id === aktuell());
        anwenden(DESIGNS[(i + Number(pf.dataset.schritt) + DESIGNS.length) % DESIGNS.length].id);
        return;
      }
      if (e.target.closest(".dz-l-menue")) { box.classList.toggle("set-mini"); leiste.classList.toggle("dz-offen", !box.classList.contains("set-mini")); return; }
      if (e.target.closest(".dz-l-weg")) { verwerfen(); return; }
      if (e.target.closest(".dz-l-ok")) speichern();
    });
    malen();
  }

  function vorschauStart() {
    if (still || !box || box.classList.contains("hidden")) return;
    if (!vorher) vorher = zustand();
    leisteBauen();
    box.classList.add("set-mini");
    document.documentElement.classList.add("dz-vorschau");
    leiste.classList.remove("hidden", "dz-offen", "dz-fertig");
    malen();
  }
  function vorschauEnde({ menueAuf = true } = {}) {
    vorher = null;
    document.documentElement.classList.remove("dz-vorschau");
    leiste?.classList.add("hidden");
    leiste?.classList.remove("dz-offen");
    box?.classList.remove("set-mini");
    if (!menueAuf) box?.classList.add("hidden");
  }
  function speichern() {
    const knopf = leiste.querySelector(".dz-l-ok");
    leiste.classList.add("dz-fertig");
    knopf.textContent = "✓ Gespeichert";
    // Werte liegen schon in friday_* und gehen über einstellungen-sync.js an den Mac.
    window.dispatchEvent(new Event("friday-settings"));
    window.FridaySync?.flush?.();
    setTimeout(() => { document.documentElement.classList.remove("dz-vorschau"); window.FridaySync?.gespeichert?.(); }, 50);
    setTimeout(() => { knopf.textContent = "✓ Speichern"; vorschauEnde(); }, 900);
  }
  function verwerfen() {
    const v = vorher;
    if (v) {
      still = true;
      try {
        set("friday_themefarbe", v.farbe);
        anwenden(v.design, { theme: false });
        window.FridayTheme?.(v.theme);
        const fs = document.getElementById("font-select");
        if (fs && fs.value !== v.font) { fs.value = v.font; fs.dispatchEvent(new Event("change", { bubbles: true })); }
        const ef = document.getElementById("set-eigenfarbe");
        if (ef && v.farbe) ef.value = v.farbe;
      } finally { still = false; }
    }
    vorschauEnde();
  }

  function start() {
    box = document.getElementById("settings");
    if (!box) return;
    gruppeBauen();
    malen();
    // Akzentfarbe, eigene Farbe, Schrift → Vorschau (Capture, damit es vor den eigentlichen Handlern läuft)
    box.addEventListener("click", (e) => { if (e.target.closest("#theme-swatches .swatch:not(.swatch-eigen)")) vorschauStart(); }, true);
    box.addEventListener("input", (e) => { if (e.target.id === "set-eigenfarbe") vorschauStart(); }, true);
    box.addEventListener("change", (e) => { if (e.target.id === "font-select" || e.target.id === "set-eigenfarbe") vorschauStart(); }, true);
    // Fenster wurde ganz geschlossen (✕, Esc) → Änderungen behalten, Leiste weg
    new MutationObserver(() => {
      if (box.classList.contains("hidden") && vorher) { vorher = null; leiste?.classList.add("hidden"); box.classList.remove("set-mini"); document.documentElement.classList.remove("dz-vorschau"); }
      if (!box.classList.contains("hidden")) malen();
    }).observe(box, { attributes: true, attributeFilter: ["class"] });
    document.addEventListener("keydown", (e) => {
      if (!vorher || !leiste || leiste.classList.contains("hidden")) return;
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        if (/input|select|textarea/i.test(document.activeElement?.tagName || "")) return;
        const i = DESIGNS.findIndex((d) => d.id === aktuell());
        anwenden(DESIGNS[(i + (e.key === "ArrowRight" ? 1 : -1) + DESIGNS.length) % DESIGNS.length].id);
      }
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
