// Designs (v1.209.0): komplette Looks für das ganze Dashboard, nicht nur eine Akzentfarbe.
//   standard = 01 Neon-Orange (bisheriger Look)
//   royal    = 02 Royal Purple (Violett/Neon, nach Kevins Vorlagebild)
//   platinum = 04 Platinum (Silber/Blau mit Kontrollraum im Hintergrund)
// Gespeichert als friday_design (wird über einstellungen-sync.js auf den Mac gespiegelt).
// Neue Designs tragen ein „NEU“-Schild, bis das Datum in neuBis vorbei ist.
//
// Live-Vorschau (ab 2.0.0 für alle sichtbaren Einstellungen: Farbe, Design, Schrift, Glas, Glow, Kopf, Uhr, Karten …): sieht man das
// Ergebnis sofort. Das Einstellungs-Fenster klappt dafür nach unten weg, unten erscheint eine
// Leiste mit „Speichern“ / „Verwerfen“ / „Menü“ und Knöpfen zum schnellen Umschalten der Designs.
// Läuft im <head> (setzt data-design sofort, damit nichts aufblitzt); die Oberfläche baut sich nach DOMContentLoaded.
(() => {
  "use strict";
  const DESIGNS = [
    { id: "standard", nr: "01", name: "Neon-Orange", info: "Schwarz + Neon-Orange, Glas-Optik", theme: "orange", farben: ["#050403", "#ff8a1e", "#ffe9d6"] },
    { id: "royal", nr: "02", name: "Royal Purple", info: "Tiefes Violett, Neon-Rahmen, Nebel", theme: "royal", farben: ["#0a0318", "#a855ff", "#f3eaff"], neuBis: "2027-01-15" },
    { id: "platinum", nr: "04", name: "Platinum", info: "Silber + Blau, Kontrollraum", theme: "platin", farben: ["#05070b", "#d4dde9", "#4da3ff"], neuBis: "2027-01-15" },
    // v5.5.0/v5.6.0 nach Kevins Vorlagebild: Kopf vor Skyline, kräftige Rahmen, Ampel-Ringe (kommando.js/.css)
    { id: "kommando", nr: "05", name: "Kommandozentrale", info: "Stadt-Skyline, kräftige Neon-Rahmen, Ampel-Ringe", theme: "orange", farben: ["#030201", "#ff8a1e", "#ffffff"], neuBis: "2027-02-01" },
    // v7.9.0 nach Kevins sechs Vorlagebildern: Kopfleiste, Assistent rechts, feines Orange-Glas überall (command.js/.css)
    { id: "command", nr: "06", name: "Command Center", info: "Schwarz + Orange-Glas, Kopfleiste, Assistent, alle Bereiche", theme: "orange", farben: ["#050302", "#ff7a12", "#ffffff"], neuBis: "2027-02-15" },
    // v7.7.0 Kevins Wunsch „komplett neu, schwarz-rot, nicht an die anderen angelehnt“ (crimson.css/.js)
    { id: "crimson", nr: "07", name: "Crimson", info: "Schwarz-Rot: Kopf im Arc-Reaktor, Holo-Tafeln", theme: "crimson", farben: ["#050102", "#ff1f3d", "#ffffff"], neuBis: "2027-02-15" },
    // v17.8.0 Kevin (29.12.): „Neues Dashboard, ganz neues Design – schwarz, Hologramm-Körper“ (hologramm.css/.js). Wird weiter ausgebaut.
    { id: "hologramm", nr: "08", name: "Hologramm", info: "Schwarz, blaue Hologramm-Figur in der Mitte – sonst nichts", theme: "cyan", farben: ["#000000", "#5fb4ff", "#ffffff"], neuBis: "2027-03-01" },
  ];
  const META = { standard: "#050403", royal: "#07020f", platinum: "#05070b", kommando: "#030201", command: "#050302", crimson: "#050102", hologramm: "#000000" };
  const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };

  // ---- v2.4.0: Atelier-Design (vom Design-Atelier-Agenten entworfen, per Knopf übernommen) ----
  // Gespeichert als friday_atelier (JSON) → wird wie alle friday_*-Schlüssel auf den Mac gespiegelt.
  // Aufbau wie „Neon-Orange“, nur mit eigenen Farben (Akzent, Hintergrund, Glas, Text).
  const HEX = /^#[0-9a-f]{6}$/i;
  const RGB = (a) => Array.isArray(a) && a.length === 3 && a.every((x) => Number.isFinite(x) && x >= 0 && x <= 255);
  function atelierLesen(roh = get("friday_atelier")) {
    let a = roh;
    try { if (typeof a === "string") a = JSON.parse(a); } catch { return null; }
    if (!a || !HEX.test(a.akzent) || !HEX.test(a.bg) || !HEX.test(a.text) || !HEX.test(a.muted) || !RGB(a.glas) || !RGB(a.tief)) return null;
    return { ...a, name: String(a.name || "Atelier").slice(0, 40), akzent2: HEX.test(a.akzent2) ? a.akzent2 : a.akzent };
  }
  function atelierEintrag(a) {
    return { id: "atelier", nr: "★", name: a.name, info: "Vom Design-Atelier entworfen", theme: "eigen", farben: [a.bg, a.akzent, a.text], atelier: true };
  }
  function atelierCss(a) {
    const rgb = (h) => { const n = parseInt(h.slice(1), 16); return `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`; };
    return `html[data-design="atelier"] { --glas-rgb: ${a.glas.join(", ")}; --tief-rgb: ${a.tief.join(", ")}; --bg: ${a.bg}; --text: ${a.text}; --muted: ${a.muted};
  --panel: rgba(${a.glas.join(", ")}, 0.46); --u-titel: ${a.text}; --atelier-2: ${a.akzent2}; }
html[data-design="atelier"] body { background: ${a.bg}; }
html[data-design="atelier"] body::before { background: radial-gradient(ellipse at 18% 12%, rgba(${rgb(a.akzent)}, .16), transparent 55%), radial-gradient(ellipse at 85% 90%, rgba(${rgb(a.akzent2)}, .12), transparent 55%); }`;
  }
  let atelierAktiv = null; // was gerade im <style> steht (gespeichert oder Vorschau)
  function atelierStil(a) {
    let st = document.getElementById("dz-atelier-css");
    if (!a) { st?.remove(); atelierAktiv = null; return; }
    if (!st) { st = document.createElement("style"); st.id = "dz-atelier-css"; document.head.appendChild(st); }
    st.textContent = atelierCss(a);
    atelierAktiv = a;
    META.atelier = a.bg;
  }
  const atelierStart = atelierLesen();
  if (atelierStart) DESIGNS.push(atelierEintrag(atelierStart));

  // v5.5.0: Einmalig auf „Kommandozentrale“ umstellen (Kevins Wunsch-Design). Danach gilt wieder seine eigene Wahl.
  // Merker erst "0", dann "1": so wird er mit dem Mac abgeglichen (einstellungen-sync speichert nur Änderungen)
  // und andere Geräte stellen nicht erneut um. Kachel-Aufbau „klassisch“ würde den Globus verstecken → auf auto.
  try {
    if (!localStorage.getItem("friday_design_kommando")) {
      localStorage.setItem("friday_design_kommando", "0");
      localStorage.setItem("friday_design_kommando", "1");
      localStorage.setItem("friday_design", "kommando");
      if (localStorage.getItem("friday_aufbau") === "klassisch") localStorage.setItem("friday_aufbau", "auto");
      localStorage.setItem("friday_theme", "orange"); // Akzent Neon-Orange (app.js liest das beim Start)
    }
  } catch { /* privat */ }
  // v7.9.0: Einmalig auf „Command Center“ umstellen (Kevins neue Vorlagebilder, 19.12.). Gleiches Merker-Spiel wie oben.
  try {
    if (!localStorage.getItem("friday_design_command")) {
      localStorage.setItem("friday_design_command", "0");
      localStorage.setItem("friday_design_command", "1");
      localStorage.setItem("friday_design", "command");
      if (localStorage.getItem("friday_aufbau") === "klassisch") localStorage.setItem("friday_aufbau", "auto");
      localStorage.setItem("friday_theme", "cyan");
    }
    // Kevin (20.12.): „mach mal das blaue“ → Command Center in Blau (einmalig per Merker friday_cc_blau).
    if (localStorage.getItem("friday_cc_blau") !== "1" && localStorage.getItem("friday_design") === "command") {
      localStorage.setItem("friday_cc_blau", "1");
      localStorage.setItem("friday_theme", "cyan");
    }
  } catch { /* privat */ }

  // v7.7.0: Einmalig auf „Crimson“ umstellen (Kevin hat es sich gewünscht). Danach gilt wieder seine eigene Wahl.
  // Gleiches Vorgehen wie oben (Merker "0" → "1", damit der Mac-Abgleich ihn mitnimmt).
  try {
    // v9.2.0: KEINE automatische Umstellung – Kevin wählt Crimson selbst in Einstellungen → Aussehen → Design.
    // Den Merker trotzdem setzen, damit ein älterer Stand (der noch umstellen würde) es nicht nachholt.
    if (!localStorage.getItem("friday_design_crimson")) {
      localStorage.setItem("friday_design_crimson", "0");
      localStorage.setItem("friday_design_crimson", "1");
    }
  } catch { /* privat */ }

  // v17.8.0: Einmalig auf „Hologramm“ umstellen – Kevin: „Das ist das Dashboard, das wird nur weiter ausgebaut“.
  // Gleiches Merker-Spiel wie oben ("0" → "1", damit der Mac-Abgleich ihn mitnimmt). Danach gilt wieder Kevins Wahl.
  try {
    if (!localStorage.getItem("friday_design_hologramm")) {
      localStorage.setItem("friday_design_hologramm", "0");
      localStorage.setItem("friday_design_hologramm", "1");
      localStorage.setItem("friday_design", "hologramm");
      localStorage.setItem("friday_theme", "cyan");
    }
  } catch { /* privat */ }

  const set = (k, v) => { try { if (v === null || v === undefined) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* privat */ } };
  const finde = (id) => DESIGNS.find((d) => d.id === id) || DESIGNS[0];
  const istNeu = (d) => Boolean(d.neuBis) && Date.now() < Date.parse(d.neuBis);
  const aktuell = () => finde(get("friday_design")).id;

  // Sofort im <head>: Design setzen, bevor irgendetwas gemalt wird.
  function setzeAttr(id) {
    if (id === "atelier") { const a = atelierLesen(); if (a) atelierStil(a); }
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
    if (d.id === "atelier") { const a = atelierLesen(); if (a) set("friday_themefarbe", a.akzent); }
    if (theme && window.FridayTheme) window.FridayTheme(d.theme);
    malen();
    window.dispatchEvent(new Event("friday-settings"));
  }
  // Atelier-Design übernehmen (dauerhaft) – vom Vorschlags-Fenster aufgerufen.
  function atelierUebernehmen(roh) {
    const a = atelierLesen(roh);
    if (!a) return false;
    set("friday_atelier", JSON.stringify(a));
    const i = DESIGNS.findIndex((x) => x.id === "atelier");
    if (i >= 0) DESIGNS[i] = atelierEintrag(a); else DESIGNS.push(atelierEintrag(a));
    atelierStil(a);
    anwenden("atelier");
    rasterNeu();
    return true;
  }
  // Nur anschauen: nichts wird gespeichert (auch nicht auf dem Mac). zurueck() stellt den gespeicherten Look wieder her.
  function atelierAnsehen(roh) {
    const a = atelierLesen(roh);
    if (!a) return false;
    atelierStil(a);
    document.documentElement.dataset.design = "atelier";
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(a.akzent.slice(i, i + 2), 16));
    const root = document.documentElement.style;
    root.setProperty("--cyan", a.akzent); root.setProperty("--akzent-rgb", `${r}, ${g}, ${b}`);
    root.setProperty("--cyan-soft", `rgba(${r},${g},${b},0.12)`); root.setProperty("--line", `rgba(${r},${g},${b},0.24)`); root.setProperty("--gold", a.akzent);
    window.dispatchEvent(new Event("friday-settings"));
    return true;
  }
  function zurueck() {
    const id = aktuell();
    if (id === "atelier") { const a = atelierLesen(); if (a) atelierStil(a); } else atelierStil(null);
    setzeAttr(id);
    window.FridayTheme?.(get("friday_theme") || "orange");
    window.dispatchEvent(new Event("friday-settings"));
  }
  function rasterNeu() {
    document.querySelectorAll(".dz-raster").forEach((r) => { r.innerHTML = DESIGNS.map(karteHtml).join(""); });
    malen();
  }
  window.FridayDesign = { liste: DESIGNS, anwenden, aktuell, atelierUebernehmen, atelierAnsehen, zurueck, atelier: () => atelierLesen() };

  // Wenn die Einstellungen vom Mac nachgeladen werden (anderes Gerät hat umgestellt)
  window.addEventListener("storage", (e) => {
    if (e.key === "friday_atelier") { const a = atelierLesen(); const i = DESIGNS.findIndex((x) => x.id === "atelier"); if (a) { if (i >= 0) DESIGNS[i] = atelierEintrag(a); else DESIGNS.push(atelierEintrag(a)); } if (aktuell() === "atelier") setzeAttr("atelier"); try { rasterNeu(); } catch { /* noch nicht gebaut */ } }
    if (e.key === "friday_design") { setzeAttr(aktuell()); malen(); }
  });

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
      <span class="dz-bild dz-bild-${d.id}${d.atelier ? "" : " dz-foto"}" aria-hidden="true">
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
        <label class="row-field dz-aufbau"><span>Startseiten-Aufbau<small>Kacheln wie im Vorlagebild: KI-Agenten, Aufgaben, Mac System, Markt, Wetter</small></span>
          <select id="set-aufbau"><option value="auto">Automatisch (Kacheln bei Royal Purple + Platinum)</option><option value="bild">Immer Kacheln wie im Vorlagebild</option><option value="klassisch">Immer klassisch (großer Kopf)</option></select></label>
        <small class="muted small-text dz-tipp">Tipp: Beim Antippen klappt das Menü weg, damit du das Ergebnis sofort siehst. Unten kannst du dann speichern, verwerfen oder weiter umschalten.</small>
      </div>`;
    const kopf = pane.querySelector(".set-pane-kopf");
    kopf ? kopf.after(g) : pane.prepend(g);
    // v5.6.1: Safari zeichnet „column-span: all“ in Spalten-Layouts falsch – die Design-Karte rutschte über
    // „Farbe & Glas“ und verdeckte die Akzentfarben. Darum stehen die übrigen Gruppen in einem eigenen
    // Spalten-Kasten unter der Design-Karte; der Bereich selbst ist einspaltig.
    const rest = [...pane.children].filter((el) => el !== g && el !== kopf);
    if (rest.length && !pane.querySelector(":scope > .set-spalten")) {
      const sp = document.createElement("div");
      sp.className = "set-spalten";
      rest.forEach((el) => sp.appendChild(el));
      g.after(sp);
    }
    const auf = g.querySelector("#set-aufbau");
    if (auf) {
      auf.value = get("friday_aufbau") || "auto";
      auf.addEventListener("change", () => {
        vorschauStart("Startseiten-Aufbau");
        set("friday_aufbau", auf.value);
        window.FridayAufbau?.setzen();
        merken();
      });
    }
    g.addEventListener("click", (e) => {
      const k = e.target.closest(".dz-karte");
      if (!k) return;
      vorschauStart();
      titel = "";
      anwenden(k.dataset.design);
    });
    // Schnellzugriff: gleiche Karten ganz oben
    const schnell = box.querySelector('.set-pane[data-pane="schnell"]');
    if (schnell && !schnell.querySelector(".dz-gruppe")) {
      const s = g.cloneNode(true);
      s.querySelector(".dz-tipp")?.remove();
      s.querySelector(".dz-aufbau")?.remove();
      const sk = schnell.querySelector(".set-pane-kopf");
      sk ? sk.after(s) : schnell.prepend(s);
      s.addEventListener("click", (e) => { const k = e.target.closest(".dz-karte"); if (!k) return; vorschauStart(); titel = ""; anwenden(k.dataset.design); });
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
    if (n) { const d = finde(id); n.textContent = titel || `Design ${d.nr} ${d.name}`; }
  }

  // ---------- Live-Vorschau (v2.0.0: für alle Einstellungen, die man sieht) ----------
  // Bereiche, deren Schalter/Auswahlen das Aussehen ändern. Texte (Name, Stadt) und
  // Dinge ohne sichtbare Wirkung (Vollbild, Wach halten, Startfenster) lösen keine Vorschau aus.
  const BEREICHE = '.set-pane[data-pane="aussehen"], .set-pane[data-pane="profil"], .set-pane[data-pane="schnell"]';
  const AUSNAHMEN = new Set(["set-vollbild", "set-wach", "set-startfenster", "srv-anrede", "srv-stadt", "set-suche"]);
  const KEIN_TYP = /^(text|search|number|password|email|tel|url|button|submit|file)$/;
  const MERKER = "friday_dz_vorschau"; // sessionStorage: Vorschau überlebt das Neuladen (Kopf-Stil)
  let titel = "";
  let basis = null; // Zustand beim Öffnen der Einstellungen bzw. nach dem letzten Speichern/Verwerfen

  const istFeld = (el) => el && /^(INPUT|SELECT)$/.test(el.tagName) && !KEIN_TYP.test(el.type || "") && !AUSNAHMEN.has(el.id) && Boolean(el.closest(BEREICHE)) && !el.closest(".dz-gruppe");
  const feldSchluessel = (el) => el.id || (el.dataset.karte ? "karte:" + el.dataset.karte : "");
  const felder = () => box ? [...box.querySelectorAll("input, select")].filter((el) => istFeld(el) && feldSchluessel(el)) : [];
  const feldWert = (el) => (el.type === "checkbox" || el.type === "radio") ? (el.checked ? "1" : "0") : el.value;
  function feldSetzen(el, w) {
    if (el.type === "checkbox" || el.type === "radio") el.checked = w === "1"; else el.value = w;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }
  function titelVon(el) {
    if (!el) return "";
    if (el.dataset?.karte) return "Startseite: " + (el.closest("label")?.textContent.trim() || "Karte");
    const l = el.closest("label") || el.closest(".set-feld");
    const sp = l?.querySelector("span, .set-label");
    const t = (sp?.childNodes[0]?.textContent || sp?.textContent || "").trim();
    return t || "Einstellung";
  }

  function zustand() {
    const ls = {};
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && /^friday_/.test(k) && !/^friday_(token|sync_.*|set_tab|boot)$/.test(k)) ls[k] = localStorage.getItem(k);
      }
    } catch { /* privat */ }
    const f = {};
    felder().forEach((el) => { f[feldSchluessel(el)] = feldWert(el); });
    return { design: aktuell(), theme: get("friday_theme") || "orange", ls, felder: f };
  }
  const merken = () => { try { if (vorher) sessionStorage.setItem(MERKER, JSON.stringify({ vorher, titel })); else sessionStorage.removeItem(MERKER); } catch { /* egal */ } };

  function leisteBauen() {
    if (leiste) return;
    leiste = document.createElement("div");
    leiste.id = "dz-leiste";
    leiste.className = "dz-leiste hidden";
    leiste.setAttribute("role", "dialog");
    leiste.setAttribute("aria-label", "Vorschau");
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
    const designSchritt = (id) => { titel = ""; anwenden(id); merken(); };
    leiste.addEventListener("click", (e) => {
      const chip = e.target.closest(".dz-chip");
      if (chip) { designSchritt(chip.dataset.design); return; }
      const pf = e.target.closest(".dz-l-pfeil");
      if (pf) {
        const i = DESIGNS.findIndex((d) => d.id === aktuell());
        designSchritt(DESIGNS[(i + Number(pf.dataset.schritt) + DESIGNS.length) % DESIGNS.length].id);
        return;
      }
      if (e.target.closest(".dz-l-menue")) { box.classList.toggle("set-mini"); leiste.classList.toggle("dz-offen", !box.classList.contains("set-mini")); return; }
      if (e.target.closest(".dz-l-weg")) { verwerfen(); return; }
      if (e.target.closest(".dz-l-ok")) speichern();
    });
    malen();
  }

  function zeigen() {
    leisteBauen();
    box.classList.remove("hidden");
    box.classList.add("set-mini");
    document.documentElement.classList.add("dz-vorschau");
    leiste.classList.remove("hidden", "dz-offen", "dz-fertig");
    malen();
  }
  function vorschauStart(was) {
    if (still || !box || box.classList.contains("hidden")) return;
    if (!vorher) vorher = basis || zustand();
    titel = was || "";
    merken();
    zeigen();
  }
  function vorschauEnde() {
    vorher = null; titel = ""; merken();
    setTimeout(() => { basis = zustand(); }, 120);
    document.documentElement.classList.remove("dz-vorschau");
    leiste?.classList.add("hidden");
    leiste?.classList.remove("dz-offen");
    box?.classList.remove("set-mini");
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
    vorschauEnde(); // Merker zuerst löschen (falls der Kopf-Stil gleich neu lädt)
    if (!v) return;
    still = true;
    let kopf = null;
    try {
      // 1. gespeicherte Werte zurück (auch was keinen eigenen Schalter hat: Design, Akzentfarbe)
      const jetzt = zustand().ls;
      for (const k of new Set([...Object.keys(jetzt), ...Object.keys(v.ls)])) {
        if (jetzt[k] !== v.ls[k]) set(k, k in v.ls ? v.ls[k] : null);
      }
      setzeAttr(finde(v.design).id);
      window.FridayTheme?.(v.theme);
      // 2. Schalter/Auswahlen zurückstellen, ihre eigenen Handler wenden es wieder an
      felder().forEach((el) => {
        const alt = v.felder[feldSchluessel(el)];
        if (alt === undefined || feldWert(el) === alt) return;
        if (el.id === "set-kopfstil") { kopf = [el, alt]; return; } // lädt neu → zuletzt
        feldSetzen(el, alt);
      });
      malen();
      const auf = document.getElementById("set-aufbau");
      if (auf) auf.value = get("friday_aufbau") || "auto";
      window.dispatchEvent(new Event("friday-settings"));
      window.FridayAufbau?.setzen();
    } finally { still = false; }
    if (kopf) { still = true; feldSetzen(kopf[0], kopf[1]); still = false; }
  }

  function start() {
    box = document.getElementById("settings");
    if (!box) return;
    gruppeBauen();
    malen();
    // Capture: läuft vor den eigentlichen Handlern, damit der Zustand davor gemerkt wird
    box.addEventListener("click", (e) => {
      if (e.target.closest("#theme-swatches .swatch:not(.swatch-eigen)")) vorschauStart("Akzentfarbe");
    }, true);
    box.addEventListener("input", (e) => { if (e.target.type === "color" && istFeld(e.target)) vorschauStart(titelVon(e.target)); }, true);
    box.addEventListener("change", (e) => { if (istFeld(e.target)) vorschauStart(titelVon(e.target)); });
    // Fenster wurde ganz geschlossen (✕, Esc) → Änderungen behalten, Leiste weg
    new MutationObserver(() => {
      const offen = !box.classList.contains("hidden");
      if (!offen && vorher) vorschauEnde();
      if (offen) { malen(); if (!vorher && !box.classList.contains("set-mini")) basis = zustand(); }
    }).observe(box, { attributes: true, attributeFilter: ["class"] });
    document.addEventListener("keydown", (e) => {
      if (!vorher || !leiste || leiste.classList.contains("hidden")) return;
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        if (/input|select|textarea/i.test(document.activeElement?.tagName || "")) return;
        const i = DESIGNS.findIndex((d) => d.id === aktuell());
        titel = "";
        anwenden(DESIGNS[(i + (e.key === "ArrowRight" ? 1 : -1) + DESIGNS.length) % DESIGNS.length].id);
        merken();
      }
    });
    // Nach dem Neuladen (z. B. Kopf-Stil) die Vorschau fortsetzen
    try {
      const m = JSON.parse(sessionStorage.getItem(MERKER) || "null");
      if (m && m.vorher) { vorher = m.vorher; titel = m.titel || ""; setTimeout(zeigen, 300); }
    } catch { /* egal */ }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
  // v11.5.0 Einheits-Stil (einheit.css): nur zum Vergleichen abschaltbar mit friday_einheit = "aus"
  try { document.documentElement.classList.toggle("ohne-einheit", localStorage.getItem("friday_einheit") === "aus"); } catch { /* privat */ }
})();
