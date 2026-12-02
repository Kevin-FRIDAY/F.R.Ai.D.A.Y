// Werkzeug-Menü aufgeräumt (v2.2.0, Kevins Wunsch „Menü aufräumen und verschönern“).
// • Kopf mit Titel, Suche und Schließen-Knopf
// • oben drei große Kacheln (Gehirn-Cockpit, Modul-Zentrale, Tool-Ökosystem)
// • jeder Bereich (Welt, Erschaffen, …) als eigener Kasten; am Mac nebeneinander in Spalten
// • überlange Bereiche geteilt: „Friday“ → Friday + Sehen, „Alltag“ → Alltag + Zuhause & Apps
// • kurzer Hinweis unter jedem Werkzeug, Suche filtert sofort (Enter öffnet den ersten Treffer)
// Die Knöpfe selbst bleiben dieselben (gleiche data-target), Klicks laufen weiter über app.js.
// Muss VOR gehirn-stil.js laufen, damit die neuen Bereiche ihre Farbe bekommen.
(() => {
  "use strict";
  const pop = document.getElementById("menu-pop");
  if (!pop || pop.dataset.wz) return;
  pop.dataset.wz = "1";

  const HINWEIS = {
    "cockpit-open": "Alles zu Fridays Denken", "zentrale-open": "Module & Agenten steuern", "oekosystem-open": "Wie alles zusammenhängt",
    "lage-btn": "Globus, Länder, Nachrichten", "markt-open": "Kurse & Markt-Radar", "handelsbudget-open": "Spielgeld & Budget",
    "sport-open": "Spiele & Ergebnisse live", "oeffentlich-open": "Offene Datenquellen",
    "werkstatt-open": "3D-Modelle bauen", "webseiten-open": "Webseiten erstellen", "ideen-open": "Ideen sammeln & prüfen", "schnitt-open": "Videos schneiden",
    "archiv-open": "Fotos & Werke", "logbuch-open": "Was Friday getan hat", "dokwissen-open": "Wissen aus Dokumenten", "backups-btn": "Sichern & zurückholen",
    "gehirn-open": "Gedächtnis & Denken", "call-btn": "Freihändig sprechen", "agents-open": "Fridays Helfer", "vorschlaege-open": "Ideen der Agenten annehmen", "kern-open": "Fridays Kern",
    "glocke-open": "Freigaben bestätigen", "wache-open": "Eigene Kamera bewachen", "vision-open": "Friday sieht mit",
    "camera-live-btn": "Live-Kamera", "look-btn": "Bildschirm zeigen",
    "konten-open": "Banken & Konten", "lernen-open": "Lernen mit Friday", "apple-open": "Kalender, Erinnerungen …", "dwaechter-open": "Dauerhaft beobachten",
    "routen-open": "Auto, Bahn, Rad, zu Fuß", "briefing-btn": "Dein Tag in Kürze", "mail-btn": "Postfach", "apps-open": "Alle Apps",
    "dienste-open": "Verbundene Dienste", "alexa-open": "Licht & Echo-Geräte", "aktiv-btn": "Deine Aktivität",
    "syscheck-btn": "Läuft alles?", "new-chat-btn": "Neu anfangen",
  };
  const SEHEN = ["wache-open", "vision-open", "camera-live-btn", "look-btn"];
  const ZUHAUSE = ["apple-open", "apps-open", "dienste-open", "alexa-open"];

  const sep = (name) => { const d = document.createElement("div"); d.className = "menu-sep"; d.setAttribute("role", "presentation"); d.textContent = name; return d; };
  const row = (t) => pop.querySelector(`.menu-row[data-target="${t}"]`);

  // 1) v2.8.0: Nach Modi ordnen (modi-daten.js). Ohne Modi-Daten wie bisher: überlange Bereiche teilen.
  const MD = window.FridayModiDaten;
  const kernZweit = pop.querySelector('a.menu-row[href="/core.html"]');
  if (MD) {
    const rows = [...pop.querySelectorAll(".menu-row")];
    const ziel = (r) => r.dataset.target || r.getAttribute("href");
    pop.querySelectorAll(".menu-sep").forEach((s) => s.remove());
    const benutzt = new Set();
    for (const m of MD.MODI) {
      const s = sep(m.name);
      s.dataset.modus = m.id;
      pop.appendChild(s);
      let anzahl = 0;
      for (const e of m.f) {
        if (MD.heimat.get(e.ziel) !== m.id) continue;
        const r = rows.find((x) => ziel(x) === e.ziel);
        if (!r || benutzt.has(r)) continue;
        if (!HINWEIS[e.ziel] && !r.dataset.hint) r.dataset.hint = e.hint;
        pop.appendChild(r); benutzt.add(r); anzahl++;
      }
      if (!anzahl) {
        const b = document.createElement("div");
        b.className = "menu-bald";
        b.textContent = m.f.length ? "Funktionen stehen in anderen Modi" : "Kommt bald";
        pop.appendChild(b);
      }
    }
    const rest = rows.filter((r) => !benutzt.has(r));
    if (rest.length) { pop.appendChild(sep("Weitere")); rest.forEach((r) => pop.appendChild(r)); }
  } else {
    const sepAlltag = [...pop.querySelectorAll(".menu-sep")].find((s) => /alltag/i.test(s.textContent));
    if (sepAlltag) {
      const s = sep("Sehen");
      pop.insertBefore(s, sepAlltag);
      for (const t of SEHEN) { const r = row(t); if (r) pop.insertBefore(r, sepAlltag); }
      if (kernZweit) pop.insertBefore(kernZweit, sepAlltag);
    }
    const sepSystem = [...pop.querySelectorAll(".menu-sep")].find((s) => /system/i.test(s.textContent));
    if (sepSystem) {
      pop.insertBefore(sep("Zuhause & Apps"), sepSystem);
      for (const t of ZUHAUSE) { const r = row(t); if (r) pop.insertBefore(r, sepSystem); }
    }
  }

  // 2) Hinweise unter den Namen
  pop.querySelectorAll(".menu-row").forEach((r) => {
    const h = HINWEIS[r.dataset.target] || r.dataset.hint || (r.getAttribute("href") === "/core.html" ? "Kern auf zweitem Gerät" : "");
    const svg = r.querySelector("svg");
    const name = [...r.childNodes].filter((n) => n !== svg).map((n) => n.textContent).join("").trim();
    const text = document.createElement("span");
    text.className = "wz-text";
    text.innerHTML = `<span class="wz-name"></span>${h ? '<small class="wz-hint"></small>' : ""}`;
    text.firstChild.textContent = name;
    if (h) text.lastChild.textContent = h;
    [...r.childNodes].forEach((n) => { if (n !== svg) n.remove(); });
    r.appendChild(text);
    r.dataset.suche = (name + " " + h).toLowerCase();
  });

  // 3) In Kästen ordnen: oben die Zentrale-Kacheln, darunter je Bereich ein Kasten
  [...pop.childNodes].forEach((n) => { if (n.nodeType === 3 && !n.textContent.trim()) n.remove(); });
  const kopf = document.createElement("div");
  kopf.className = "wz-kopf";
  kopf.innerHTML = `<div class="wz-titel"><b>Werkzeuge</b><small>Alles, was Friday kann</small></div>
    <label class="wz-suche"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg><input type="search" placeholder="Werkzeug suchen …" aria-label="Werkzeug suchen" autocomplete="off"></label>
    <button type="button" class="wz-zu" aria-label="Menü schließen">✕</button>`;
  const top = document.createElement("div");
  top.className = "wz-top";
  const gruppen = document.createElement("div");
  gruppen.className = "wz-gruppen";
  let akt = null;
  for (const el of [...pop.children]) {
    if (el.classList.contains("menu-sep")) {
      akt = document.createElement("div");
      akt.className = "wz-gruppe";
      akt.dataset.gruppe = el.textContent.trim().toLowerCase();
      if (el.dataset.modus) akt.dataset.modus = el.dataset.modus;
      gruppen.appendChild(akt);
      akt.appendChild(el);
    } else if (el.classList.contains("menu-row") || el.classList.contains("menu-bald")) {
      (akt || top).appendChild(el);
    }
  }
  const leer = document.createElement("div");
  leer.className = "wz-leer hidden";
  leer.textContent = "Kein Werkzeug gefunden.";
  pop.replaceChildren(kopf, top, gruppen, leer);

  // 4) Suche
  const feld = kopf.querySelector("input");
  function filtern() {
    const q = feld.value.trim().toLowerCase();
    let treffer = 0;
    pop.querySelectorAll(".menu-row").forEach((r) => { const ja = !q || (r.dataset.suche || "").includes(q); r.classList.toggle("wz-weg", !ja); if (ja) treffer++; });
    pop.querySelectorAll(".wz-gruppe").forEach((g) => g.classList.toggle("wz-weg", !g.querySelector(".menu-row:not(.wz-weg)")));
    top.classList.toggle("wz-weg", Boolean(q) && !top.querySelector(".menu-row:not(.wz-weg)"));
    leer.classList.toggle("hidden", treffer > 0);
    pop.classList.toggle("wz-sucht", Boolean(q));
  }
  feld.addEventListener("input", filtern);
  feld.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); pop.querySelector(".menu-row:not(.wz-weg)")?.click(); }
    if (e.key === "Escape") { if (feld.value) { feld.value = ""; filtern(); } else pop.classList.add("hidden"); }
  });
  kopf.querySelector(".wz-zu").addEventListener("click", () => pop.classList.add("hidden"));

  // Beim Öffnen: Suche leeren; am Mac gleich ins Suchfeld (auf dem Handy nicht, sonst springt die Tastatur auf)
  let warZu = pop.classList.contains("hidden");
  new MutationObserver(() => {
    const zu = pop.classList.contains("hidden");
    const geradeAuf = warZu && !zu;
    warZu = zu;
    if (!geradeAuf) return;
    if (feld.value) { feld.value = ""; filtern(); }
    pop.scrollTop = 0;
    if (matchMedia("(min-width: 901px) and (pointer: fine)").matches) setTimeout(() => feld.focus({ preventScroll: true }), 30);
  }).observe(pop, { attributes: true, attributeFilter: ["class"] });
})();
