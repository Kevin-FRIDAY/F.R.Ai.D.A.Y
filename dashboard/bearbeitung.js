// F.R.Ai.D.A.Y Bearbeitungsmodus (v9.1.0, Kevins Wunsch vom 20.12.2026):
// Knopf „✎ Bearbeiten“ oben → Liste aller Funktionen (aus modi-daten.js, dazu Startseite und Einstellungen).
// Kevin wählt eine aus → sie öffnet sich, alles andere ist gesperrt (Klicks daneben zeigen „Gesperrt“).
// Unten rechts ein Chat: Kevin schreibt, was ihm nicht gefällt → Friday gibt es an Claude Code auf dem Mac,
// lädt die Änderung zu GitHub und schaltet sie (wenn gewünscht direkt) live. Server: server/src/bearbeitung.js.
// Nach dem Update-Neustart geht der Modus von selbst mit derselben Funktion weiter.
(() => {
  "use strict";
  const F = window.Friday || {};
  const api = F.api;
  const MD = window.FridayModiDaten;
  if (!api || !MD) return;
  const esc = F.escapeHtml || ((s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])));
  const $ = (id) => document.getElementById(id);

  // ---------- Funktionsliste ----------
  const ALLGEMEIN = { id: "allgemein", name: "Allgemein", farbe: "#9fb4c8", f: [
    { id: "startseite", name: "Startseite", hint: "Dashboard mit Kopf/Erde, Uhr, Wetter, Kacheln", o: "" },
    { id: "einstellungen", name: "Einstellungen", hint: "Alle Einstellungen und Designs", o: "#settings-btn" },
    { id: "werkzeug-menue", name: "Werkzeug-Menü", hint: "Das Menü mit allen Kacheln", o: "#menu-fab" },
  ] };
  function liste() {
    const gruppen = [ALLGEMEIN];
    for (const m of MD.MODI) {
      const f = [];
      for (const e of m.f) {
        if (e.sammel) for (const t of e.teile) f.push({ name: t.name, hint: t.hint, o: t.o, gruppe: e.name });
        else {
          f.push({ name: e.name, hint: e.hint, o: e.o });
          for (const t of e.teile) if (t.name !== e.name) f.push({ name: t.name, hint: t.hint, o: t.o, gruppe: e.name });
        }
      }
      if (f.length) gruppen.push({ id: m.id, name: m.name, farbe: m.farbe, f: f.map((x, i) => ({ id: `${m.id}-${i}`, ...x })) });
    }
    return gruppen;
  }

  // ---------- Bausteine ----------
  const knopf = document.createElement("button");
  knopf.type = "button";
  knopf.id = "bm-knopf";
  knopf.className = "hb-chip hb-btn";
  knopf.title = "Bearbeitungsmodus: eine Funktion auswählen und Änderungen direkt an Claude schreiben";
  knopf.innerHTML = '<span class="bm-stift" aria-hidden="true">✎</span><b>Bearbeiten</b>';
  function knopfEinsetzen() {
    const bar = document.querySelector(".hud-bar");
    // iPhone/schmal: immer als kleiner Knopf oben rechts in der Ecke (die Leiste steht dort mitten auf der Seite).
    const sichtbar = innerWidth > 900 && bar && bar.offsetParent !== null && getComputedStyle(bar).display !== "none";
    if (sichtbar) { if (knopf.parentElement !== bar) bar.insertBefore(knopf, $("hb-version")?.parentElement === bar ? $("hb-version") : null); knopf.classList.remove("bm-frei"); }
    else { if (knopf.parentElement !== document.body) document.body.appendChild(knopf); knopf.classList.add("bm-frei"); }
  }

  const wahl = document.createElement("section");
  wahl.id = "bm-wahl";
  wahl.className = "sheet hidden";
  wahl.setAttribute("aria-label", "Bearbeitungsmodus");
  wahl.innerHTML = `
    <div class="panel sheet-box bm-box">
      <header class="sheet-top"><h2>✎ Bearbeitungsmodus</h2><button id="bm-wahl-x" class="ghost small" type="button">✕</button></header>
      <p class="bm-intro">Such dir die Funktion aus, die du ändern willst. Sie öffnet sich, alles andere wird gesperrt. Unten rechts schreibst du dann direkt, was anders sein soll.</p>
      <div id="bm-bereit" class="bm-bereit"></div>
      <label class="bm-schalter"><input type="checkbox" id="bm-direkt"> <span>Direkt live schalten (sonst erst „Übernehmen“ drücken)</span></label>
      <input id="bm-suche" type="search" placeholder="Funktion suchen … z. B. Werkstatt, Traden, Lagezentrum" autocomplete="off" data-kein-haken>
      <div id="bm-liste" class="bm-liste"></div>
    </div>`;
  document.body.appendChild(wahl);

  const banner = document.createElement("div");
  banner.id = "bm-banner";
  banner.className = "hidden";
  banner.innerHTML = `<span class="bm-b-titel">✎ BEARBEITUNGSMODUS</span><span class="bm-b-name" id="bm-b-name"></span><span class="bm-b-schloss">🔒 alles andere gesperrt</span>
    <button type="button" id="bm-oeffnen">Funktion öffnen</button><button type="button" id="bm-beenden">Beenden</button>`;
  document.body.appendChild(banner);

  const dock = document.createElement("div");
  dock.id = "bm-dock";
  dock.className = "hidden";
  dock.innerHTML = `
    <header class="bm-d-kopf"><span class="bm-d-titel">Chat mit Claude</span><span class="bm-d-fn" id="bm-d-fn"></span><button type="button" id="bm-d-oeffnen" class="bm-d-mini" title="Funktion wieder öffnen">↺</button><button type="button" id="bm-d-ende" class="bm-d-mini rot" title="Bearbeitungsmodus beenden">Beenden</button><button type="button" id="bm-klein" title="Kleiner/größer">▾</button></header>
    <div class="bm-d-verlauf" id="bm-verlauf" aria-live="polite"></div>
    <div class="bm-d-arbeit hidden" id="bm-arbeit"><div class="bm-d-balken"><i id="bm-balken"></i></div><span id="bm-schritt">…</span></div>
    <div class="bm-d-knoepfe" id="bm-knoepfe"></div>
    <form class="bm-d-form" id="bm-form"><textarea id="bm-text" rows="2" placeholder="Was soll anders sein? z. B. „Der Hammer soll einen Holzgriff haben und größer sein“" data-kein-haken></textarea><button type="submit" id="bm-senden" title="Senden">➤</button></form>`;
  document.body.appendChild(dock);

  const toast = document.createElement("div");
  toast.id = "bm-toast";
  toast.className = "hidden";
  document.body.appendChild(toast);

  // ---------- Zustand ----------
  let sitzung = null, einstellungen = { direktLive: true }, bereit = null, arbeitet = false;
  let basis = new Set(); // was beim Start sichtbar war (= gesperrt)
  let pollT = null, letzteAnzahl = -1;

  function istFenster(el) {
    return el.parentElement === document.body || el.classList.contains("sheet") || /^(sat|camera|vision|schnitt|markt|werkstatt|webseiten|lage|dok)$/.test(el.id || "");
  }
  function sichtbar(el) {
    if (el.classList.contains("hidden")) return false;
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }
  function merkeBasis() {
    basis = new Set();
    for (const el of document.querySelectorAll("body > *, .sheet, #sat, #camera, #vision, #schnitt, #markt, #werkstatt, #webseiten, #lage, #dok")) if (sichtbar(el)) basis.add(el);
    for (const el of [knopf, wahl, banner, dock, toast]) basis.delete(el);
  }

  const IMMER = "#bm-dock, #bm-banner, #bm-toast, #bm-wahl, #upd-bar, #auftrag-bar, #login, #sync-toast, #chat-form, #mic-send, #status-ring";
  const NAVI = ".side-nav, .side-panel, #menu-fab, #menu-pop, .cc-nav, .hud-bar, .nav-item, #hb-modus, #bm-knopf, .quick, #cc-kopf";
  function erlaubt(ziel) {
    if (!sitzung || !(ziel instanceof Element)) return true;
    if (ziel.closest(IMMER)) return true;
    if (sitzung.funktion.id === "startseite") return !ziel.closest(NAVI);
    if (sitzung.funktion.id === "werkzeug-menue" && ziel.closest("#menu-fab, #menu-pop")) return true;
    // Tipp auf den dunklen Rand eines Fensters würde es schließen → im Modus gesperrt (Schließen nur per ✕).
    if (ziel.classList.contains("sheet")) return false;
    for (let el = ziel; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
      if (istFenster(el) && !basis.has(el)) return true; // erst nach dem Start aufgegangen = gehört zur Funktion
    }
    return false;
  }
  let toastT = null;
  function gesperrt(e) {
    if (!sitzung || erlaubt(e.target)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.type === "click") {
      toast.textContent = `🔒 Gesperrt – du bearbeitest gerade „${sitzung.funktion.name}“. Zum Verlassen „Beenden“ drücken.`;
      toast.classList.remove("hidden");
      toast.classList.remove("bm-wackel"); void toast.offsetWidth; toast.classList.add("bm-wackel");
      clearTimeout(toastT);
      toastT = setTimeout(() => toast.classList.add("hidden"), 2400);
    }
  }
  for (const typ of ["click", "pointerdown", "mousedown", "dblclick", "contextmenu", "submit"]) window.addEventListener(typ, gesperrt, true); // window statt document: läuft vor allen anderen Fang-Lauschern
  window.addEventListener("keydown", (e) => {
    // Tastenkürzel (z. B. F = Vollbild) außerhalb der Funktion nicht auslösen, Tippen im Chat bleibt frei.
    if (sitzung && e.key !== "Escape" && !erlaubt(document.activeElement || document.body) && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) e.stopImmediatePropagation();
  }, true);

  // ---------- Liste ----------
  function zeigeBereit() {
    const el = $("bm-bereit");
    if (!bereit) { el.innerHTML = ""; return; }
    el.className = `bm-bereit ${bereit.bereit ? "ok" : "warn"}`;
    el.innerHTML = bereit.bereit
      ? "✓ Claude Code, Fridays Code-Ordner und GitHub sind auf diesem Mac bereit – Wünsche werden direkt umgesetzt."
      : `⚠ Direkt umsetzen geht noch nicht:<br>${bereit.hinweise.map(esc).join("<br>")}<br><small>Du kannst den Modus trotzdem nutzen: Friday schreibt deine Wünsche als fertigen Auftrag für Claude auf.</small>`;
  }
  function zeigeListe() {
    const q = $("bm-suche").value.trim().toLowerCase();
    const html = [];
    for (const g of liste()) {
      const f = g.f.filter((x) => !q || `${x.name} ${x.hint} ${x.gruppe || ""} ${g.name}`.toLowerCase().includes(q));
      if (!f.length) continue;
      html.push(`<div class="bm-gruppe" style="--bm-c:${esc(g.farbe)}"><h3>${esc(g.name)}</h3><div class="bm-kacheln">${f.map((x) =>
        `<button type="button" class="bm-kachel" data-id="${esc(x.id)}" data-gruppe="${esc(g.id)}"><b>${esc(x.name)}</b><span>${esc(x.gruppe ? `${x.gruppe} · ${x.hint}` : x.hint)}</span></button>`).join("")}</div></div>`);
    }
    $("bm-liste").innerHTML = html.join("") || '<p class="bm-leer">Nichts gefunden.</p>';
  }
  $("bm-suche").addEventListener("input", zeigeListe);
  $("bm-liste").addEventListener("click", (e) => {
    const k = e.target.closest(".bm-kachel");
    if (!k) return;
    const g = liste().find((x) => x.id === k.dataset.gruppe);
    const f = g?.f.find((x) => x.id === k.dataset.id);
    if (f) starte({ id: f.id, name: f.name, modus: g.name, hinweis: f.hint, oeffner: f.o });
  });
  $("bm-direkt").addEventListener("change", async (e) => {
    einstellungen.direktLive = e.target.checked;
    try { await api("/api/bearbeitung/einstellungen", { method: "POST", body: JSON.stringify({ direktLive: e.target.checked }) }); } catch { /* egal */ }
    zeigeKnoepfe();
  });
  $("bm-wahl-x").addEventListener("click", () => wahl.classList.add("hidden"));

  async function holeStatus() {
    try {
      const r = await (await api("/api/bearbeitung")).json();
      bereit = r.bereit || null;
      einstellungen = r.einstellungen || einstellungen;
      arbeitet = Boolean(r.arbeitet);
      return r;
    } catch { return null; }
  }

  knopf.addEventListener("click", async () => {
    if (sitzung) { dock.classList.remove("hidden", "bm-zu"); $("bm-text").focus(); return; }
    window.fridayFenster?.alleZu?.();
    $("bm-suche").value = "";
    zeigeListe();
    wahl.classList.remove("hidden");
    await holeStatus();
    $("bm-direkt").checked = einstellungen.direktLive !== false;
    zeigeBereit();
  });

  // ---------- Modus an/aus ----------
  function oeffneFunktion() {
    const o = sitzung?.funktion?.oeffner;
    if (o) MD.oeffne(o);
  }
  async function starte(f) {
    let r;
    try { r = await (await api("/api/bearbeitung/start", { method: "POST", body: JSON.stringify({ funktion: f }) })).json(); } catch { r = { error: "Friday ist nicht erreichbar." }; }
    if (r.error) { alert(r.error); return; }
    wahl.classList.add("hidden");
    aktiviere(r.sitzung, true);
  }
  function aktiviere(s, frisch) {
    sitzung = s;
    window.fridayFenster?.alleZu?.();
    document.documentElement.classList.add("bm-an");
    knopf.classList.add("bm-aktiv");
    knopf.querySelector("b").textContent = "Bearbeiten ●";
    $("bm-b-name").textContent = s.funktion.name;
    $("bm-d-fn").textContent = s.funktion.name;
    banner.classList.remove("hidden");
    dock.classList.remove("hidden");
    $("bm-oeffnen").classList.toggle("hidden", !s.funktion.oeffner);
    $("bm-d-oeffnen").classList.toggle("hidden", !s.funktion.oeffner);
    setTimeout(() => {
      merkeBasis();
      oeffneFunktion();
      zeichne();
      if (frisch) $("bm-text").focus({ preventScroll: true });
    }, frisch ? 250 : 1200);
    planePoll();
  }
  function deaktiviere() {
    sitzung = null;
    document.documentElement.classList.remove("bm-an");
    knopf.classList.remove("bm-aktiv");
    knopf.querySelector("b").textContent = "Bearbeiten";
    banner.classList.add("hidden");
    dock.classList.add("hidden");
    clearTimeout(pollT);
  }
  $("bm-oeffnen").addEventListener("click", oeffneFunktion);
  $("bm-d-oeffnen").addEventListener("click", oeffneFunktion);
  $("bm-d-ende").addEventListener("click", () => $("bm-beenden").click());
  $("bm-beenden").addEventListener("click", async () => {
    let r;
    try { r = await (await api("/api/bearbeitung/ende", { method: "POST" })).json(); } catch { r = { error: "Friday ist nicht erreichbar." }; }
    if (r.error) { alert(r.error); return; }
    if (r.offenerPr) F.say?.(`Bearbeitungsmodus aus. Deine letzte Änderung ist noch nicht übernommen, sie wartet auf GitHub.`);
    deaktiviere();
  });
  $("bm-klein").addEventListener("click", () => dock.classList.toggle("bm-zu"));

  // ---------- Chat ----------
  function kontextAusChat() {
    const msgs = [...document.querySelectorAll(".msg")].slice(-4).map((m) => `${m.classList.contains("user") ? "Kevin" : "Friday"}: ${m.textContent.trim().slice(0, 200)}`);
    return msgs.join("\n");
  }
  $("bm-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const text = $("bm-text").value.trim();
    if (!text || !sitzung) return;
    $("bm-senden").disabled = true;
    let r;
    try { r = await (await api("/api/bearbeitung/nachricht", { method: "POST", body: JSON.stringify({ text, kontext: kontextAusChat() }) })).json(); } catch { r = { error: "Friday ist nicht erreichbar." }; }
    $("bm-senden").disabled = false;
    if (r.error) { zeigeHinweis(r.error); return; }
    $("bm-text").value = "";
    sitzung = r.sitzung;
    zeichne();
    planePoll(1500);
  });
  $("bm-text").addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); $("bm-form").requestSubmit(); } });

  function zeigeHinweis(t) {
    const v = $("bm-verlauf");
    const d = document.createElement("div");
    d.className = "bm-n friday fehler";
    d.textContent = t;
    v.appendChild(d);
    v.scrollTop = v.scrollHeight;
  }

  const ROLLE = { kevin: "Du", friday: "Friday", claude: "Claude" };
  function zeichne() {
    if (!sitzung) return;
    const v = $("bm-verlauf");
    const n = sitzung.nachrichten || [];
    if (n.length !== letzteAnzahl) {
      v.innerHTML = n.map((m) => `<div class="bm-n ${esc(m.rolle)}${m.fehler ? " fehler" : ""}"><em>${ROLLE[m.rolle] || ""}</em>${esc(m.text)}${m.pr ? ` <a href="${esc(m.pr)}" target="_blank" rel="noopener">PR ansehen</a>` : ""}</div>`).join("");
      v.scrollTop = v.scrollHeight;
      letzteAnzahl = n.length;
    }
    const a = sitzung.auftrag;
    const laeuft = a && (a.status === "laeuft" || a.status === "uebernimmt");
    $("bm-arbeit").classList.toggle("hidden", !laeuft);
    if (laeuft) { $("bm-balken").style.width = `${a.prozent || 3}%`; $("bm-schritt").textContent = a.schritt || "…"; }
    $("bm-text").disabled = Boolean(laeuft);
    $("bm-senden").disabled = Boolean(laeuft);
    zeigeKnoepfe();
  }
  function zeigeKnoepfe() {
    const a = sitzung?.auftrag;
    const k = [];
    if (a?.status === "laeuft") k.push('<button type="button" data-tat="abbrechen" class="bm-k rot">Abbrechen</button>');
    if (sitzung?.pr && a?.status === "fertig" && !einstellungen.direktLive) k.push('<button type="button" data-tat="uebernehmen" class="bm-k gruen">✓ Übernehmen</button>');
    if (sitzung?.pr && (a?.status === "fertig" || a?.status === "fehler")) k.push('<button type="button" data-tat="verwerfen" class="bm-k">Verwerfen</button>');
    if (sitzung?.pr && a?.status === "fehler") k.push('<button type="button" data-tat="uebernehmen" class="bm-k gruen">Nochmal übernehmen</button>');
    const auftrag = [...(sitzung?.nachrichten || [])].reverse().find((m) => m.auftragText)?.auftragText;
    if (auftrag) k.push('<button type="button" data-tat="kopieren" class="bm-k">Auftrag kopieren</button>');
    $("bm-knoepfe").innerHTML = k.join("");
    $("bm-knoepfe").dataset.auftrag = auftrag || "";
  }
  $("bm-knoepfe").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-tat]");
    if (!b) return;
    const tat = b.dataset.tat;
    if (tat === "kopieren") {
      try { await navigator.clipboard.writeText($("bm-knoepfe").dataset.auftrag); b.textContent = "✓ Kopiert"; } catch { prompt("Auftrag zum Kopieren:", $("bm-knoepfe").dataset.auftrag); }
      return;
    }
    if (tat === "verwerfen" && !confirm("Die Änderung wirklich verwerfen? Friday bleibt dann, wie es war.")) return;
    b.disabled = true;
    let r;
    try { r = await (await api(`/api/bearbeitung/${tat}`, { method: "POST" })).json(); } catch { r = { error: "Friday ist nicht erreichbar." }; }
    if (r.error) zeigeHinweis(r.error);
    if (tat === "uebernehmen" && r.update) window.FridayUpdate?.start?.({ ziel: r.version });
    await aktualisiere();
  });

  async function aktualisiere() {
    const r = await holeStatus();
    if (!r) return;
    if (!r.sitzung) { if (sitzung) deaktiviere(); return; }
    const warUebernahme = sitzung?.auftrag?.status === "uebernimmt";
    sitzung = r.sitzung;
    zeichne();
    // Direkt-live: der Server hat das Update gestartet → Ladebalken zeigen.
    if (sitzung.auftrag?.status === "uebernommen" && (warUebernahme || !aktualisiere.balken)) {
      if (!aktualisiere.balken) { aktualisiere.balken = true; window.FridayUpdate?.start?.({ ziel: sitzung.version }); }
    }
  }
  function planePoll(ms) {
    clearTimeout(pollT);
    if (!sitzung) return;
    const a = sitzung.auftrag;
    const schnell = arbeitet || (a && (a.status === "laeuft" || a.status === "uebernimmt"));
    pollT = setTimeout(async () => { await aktualisiere(); planePoll(); }, ms || (schnell ? 2000 : 10000));
  }

  // ---------- Start ----------
  knopfEinsetzen();
  setTimeout(knopfEinsetzen, 1500);
  window.addEventListener("resize", () => { clearTimeout(knopfEinsetzen.t); knopfEinsetzen.t = setTimeout(knopfEinsetzen, 300); });
  window.addEventListener("friday-design", knopfEinsetzen);
  // Läuft ein Modus noch (z. B. nach dem Update-Neustart)? Dann mit derselben Funktion weitermachen.
  setTimeout(async () => {
    const r = await holeStatus();
    if (r?.sitzung) {
      if (r.sitzung.auftrag?.status === "uebernommen") aktualisiere.balken = true; // Update ist schon durch
      aktiviere(r.sitzung, false);
    }
  }, 1800);

  window.FridayBearbeitung = { aktiv: () => Boolean(sitzung), sitzung: () => sitzung, liste, erlaubt };
})();
