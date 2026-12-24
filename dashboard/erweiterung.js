// F.R.Ai.D.A.Y – Erweiterungspaket v10.0.0 (Dashboard-Teil)
// 1) Echtzeit-Antworten: Während Friday denkt, läuft unten leise mit, was sie gerade schreibt (Live-Text).
// 2) Anzeige oben: 🔒 Privatmodus und 👤 wer gerade spricht (Familien-Profil). Antippen schaltet zurück.
// 3) Tag/Nacht: abends und nachts automatisch gedimmtes Leuchten (Einstellung friday_tagnacht = auto/aus).
// 4) Flüssigere Fenster: sanftes Einblenden (nicht im Modus „Flüssig“ und nicht bei „Bewegung reduzieren“).
// 5) Ladeanzeige pro Fenster: dünne Linie oben im offenen Fenster, solange es auf Daten wartet.
// 6) ⌘K / Strg+K: Befehlssuche über alle Funktionen. Enter ohne Treffer = als Befehl an Friday, 🎙 = sprechen.
(() => {
  "use strict";
  const F = window.Friday;
  if (!F?.api) return;
  const ls = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } } };
  const esc = F.escapeHtml || ((s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])));
  const angemeldet = () => Boolean(ls.get("friday_token"));

  // ---------- 5) Ladeanzeige pro Fenster (vor allem anderen, damit alle späteren Abrufe mitzählen) ----------
  const LEISE = /\/api\/(auftrag\/|uhr\/strom|ereignisse\/strom|update\/fortschritt|status\b|chat\b)/;
  const apiOrig = F.api;
  let offen = 0;
  const offenesFenster = () => [...document.querySelectorAll("section.sheet:not(.hidden)")].pop()?.querySelector(".sheet-box, .panel") || null;
  F.api = function (pfad, opts = {}) {
    const p = String(pfad || "");
    const strom = /event-stream/.test(opts?.headers?.Accept || "");
    const box = !strom && !LEISE.test(p) ? offenesFenster() : null;
    let t = 0;
    if (box) { offen++; t = setTimeout(() => box.classList.add("erw-laedt"), 250); }
    const fertig = () => { if (!box) return; clearTimeout(t); offen = Math.max(0, offen - 1); if (!offen) document.querySelectorAll(".erw-laedt").forEach((b) => b.classList.remove("erw-laedt")); };
    const r = apiOrig.call(this, pfad, opts);
    Promise.resolve(r).then(fertig, fertig);
    return r;
  };

  // ---------- 1) Live-Text ----------
  const live = document.createElement("div");
  live.id = "erw-live";
  live.setAttribute("aria-hidden", "true"); // Friday liest die fertige Antwort ohnehin vor
  document.body.appendChild(live);
  let leitung = null, ausT = 0;
  const liveAn = () => ls.get("friday_live_text") !== "0";
  async function liveVerbinden() {
    if (leitung || !liveAn() || !angemeldet()) return;
    const ctl = new AbortController();
    leitung = ctl;
    try {
      const r = await apiOrig("/api/auftrag/live?kanal=web", { signal: ctl.signal, headers: { Accept: "text/event-stream" } });
      if (!r.ok || !r.body) throw new Error(String(r.status));
      const leser = r.body.getReader();
      const dek = new TextDecoder();
      let puffer = "";
      for (;;) {
        const { value, done } = await leser.read();
        if (done) break;
        puffer += dek.decode(value, { stream: true });
        let i;
        while ((i = puffer.indexOf("\n\n")) >= 0) {
          const zeile = puffer.slice(0, i).split("\n").find((z) => z.startsWith("data: "));
          puffer = puffer.slice(i + 2);
          if (!zeile) continue;
          try { liveZeigen(JSON.parse(zeile.slice(6))); } catch { /* kaputte Zeile */ }
        }
      }
    } catch { /* abgebrochen */ }
    if (leitung === ctl) leitung = null;
  }
  // v12.0.0 Tempo: Friday spricht schon, während sie noch denkt. Sobald der erste ganze Satz da ist (danach kommt ein
  // neuer Satz mit Großbuchstaben), sagt sie ihn sofort. app.js lässt ihn bei der fertigen Antwort weg.
  // Aus: Einstellung friday_vorab = "0".
  let vorabGesagt = false;
  function vorabPruefen(text) {
    if (vorabGesagt || ls.get("friday_vorab") === "0") return;
    const m = String(text).match(/^\s*(.{20,220}?[.!?])\s+(?=["„“]?[A-ZÄÖÜ])/);
    if (!m || /\d[.]$/.test(m[1])) return;
    vorabGesagt = true;
    try { F.vorabSagen?.(m[1].trim()); } catch { /* egal */ }
  }
  function liveZeigen(d) {
    if (!d || d.ende || !d.text) { liveAus(800); return; }
    vorabPruefen(d.text);
    clearTimeout(ausT);
    // nur das Ende zeigen (eine Zeile), wie ein Untertitel
    const t = d.text.length > 150 ? `… ${d.text.slice(-150).replace(/^\S*\s/, "")}` : d.text;
    live.textContent = t;
    live.classList.add("an");
  }
  function liveAus(ms = 0) {
    clearTimeout(ausT);
    ausT = setTimeout(() => { live.classList.remove("an"); }, ms);
  }
  function liveTrennen() { try { leitung?.abort(); } catch { /* egal */ } leitung = null; }
  // An den Arbeits-Balken hängen: Leitung nur, solange Friday an einer Antwort arbeitet.
  const A = window.FridayAuftrag;
  if (A) {
    const s = A.start, e = A.ende;
    A.start = (...x) => { live.textContent = ""; live.classList.remove("an"); vorabGesagt = false; liveVerbinden(); return s(...x); };
    A.ende = (...x) => { liveAus(600); setTimeout(liveTrennen, 1500); return e(...x); };
  }

  // ---------- 2) Privatmodus- und Profil-Anzeige ----------
  const chips = document.createElement("div");
  chips.id = "erw-chips";
  chips.setAttribute("role", "status");
  document.body.appendChild(chips);
  let chipT = 0;
  async function chipsLaden() {
    if (!angemeldet()) return;
    const teile = [];
    try {
      const [p, f] = await Promise.all([
        apiOrig("/api/privatmodus").then((r) => (r.ok ? r.json() : null)).catch(() => null),
        apiOrig("/api/wunsch/familie").then((r) => (r.ok ? r.json() : null)).catch(() => null),
      ]);
      if (p?.an) teile.push(`<button type="button" class="erw-chip erw-privat" data-erw="privat-aus" title="Privatmodus ausschalten">🔒 Privat</button>`);
      if (f && f.aktiv && f.haupt && f.aktiv !== f.haupt) teile.push(`<button type="button" class="erw-chip" data-erw="profil-zurueck" title="Zurück zum Hauptprofil">👤 ${esc(f.aktivName || "Gast")}</button>`);
    } catch { /* egal */ }
    chips.innerHTML = teile.join("");
    chips.classList.toggle("an", teile.length > 0);
  }
  chips.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-erw]");
    if (!b) return;
    try {
      if (b.dataset.erw === "privat-aus") await apiOrig("/api/privatmodus", { method: "POST", body: JSON.stringify({ an: false }) });
      if (b.dataset.erw === "profil-zurueck") {
        const f = await (await apiOrig("/api/wunsch/familie")).json();
        await apiOrig("/api/wunsch/familie/wechseln", { method: "POST", body: JSON.stringify({ id: f.haupt }) });
      }
    } catch { /* egal */ }
    chipsLaden();
  });
  window.addEventListener("friday-aktionen", (e) => {
    const a = e.detail?.actions || [];
    if (a.includes("privatmodus") || a.includes("profil_wechsel")) chipsLaden();
  });
  window.addEventListener("friday-profil", () => chipsLaden());

  // ---------- 3) Tag/Nacht ----------
  function tageszeit() {
    const h = new Date().getHours();
    const auto = !["aus", "0"].includes(ls.get("friday_tagnacht"));
    const nacht = auto && (h >= 21 || h < 6);
    const abend = auto && !nacht && h >= 18;
    const root = document.documentElement;
    root.classList.toggle("tz-nacht", nacht);
    root.classList.toggle("tz-abend", abend);
    root.classList.toggle("tz-tag", auto && !nacht && !abend);
    const basis = Number(ls.get("friday_glow") ?? "1");
    const faktor = nacht ? 0.6 : abend ? 0.85 : 1;
    if (Number.isFinite(basis)) root.style.setProperty("--glow", String(Math.round(basis * faktor * 100) / 100));
  }
  // Wenn der Glow-Regler bewegt wird, setzt app.js --glow neu – danach den Tageszeit-Faktor wieder drauf.
  document.addEventListener("input", (e) => { if (e.target?.id === "set-glow") setTimeout(tageszeit, 0); }, true);
  document.addEventListener("change", (e) => { if (e.target?.id === "set-glow") setTimeout(tageszeit, 0); }, true);

  // ---------- 6) ⌘K-Befehlssuche ----------
  const pal = document.createElement("div");
  pal.id = "erw-palette";
  pal.className = "hidden";
  pal.setAttribute("role", "dialog");
  pal.setAttribute("aria-label", "Befehlssuche");
  pal.innerHTML = `<div class="erw-pal-box" lang="de">
    <div class="erw-pal-kopf"><span>⌘K</span><input id="erw-pal-q" type="search" placeholder="Funktion suchen oder Befehl eingeben …" autocomplete="off" spellcheck="false"><button type="button" id="erw-pal-mic" class="ghost small" title="Sprechen">🎙</button></div>
    <ul id="erw-pal-liste" role="listbox"></ul>
    <p class="erw-pal-fuss">↑↓ wählen · Enter öffnen · ohne Treffer geht der Text als Befehl an Friday · Esc schließt</p></div>`;
  document.body.appendChild(pal);
  const q = pal.querySelector("#erw-pal-q");
  const liste = pal.querySelector("#erw-pal-liste");
  let treffer = [], wahl = 0;

  const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ß/g, "ss");
  function eintraege() {
    const MD = window.FridayModiDaten;
    const alle = [];
    const gesehen = new Set();
    const dazu = (name, hint, o, modus) => { const k = `${name}|${o}`; if (gesehen.has(k)) return; gesehen.add(k); alle.push({ name, hint: hint || "", o, modus }); };
    for (const m of MD?.MODI || []) {
      for (const e of m.f) {
        if (e.teile?.length) e.teile.forEach((t) => dazu(t.name, t.hint, t.o, m.name));
        else dazu(e.name, e.hint, e.o, m.name);
      }
    }
    // Menü-Zeilen, die in keinem Modus stehen
    document.querySelectorAll("#menu-pop .menu-row").forEach((r) => {
      const name = r.textContent.trim();
      const z = r.dataset.target || r.id;
      if (!name || !z || [...gesehen].some((k) => k.startsWith(`${name}|`))) return;
      dazu(name, r.dataset.hint || "", r.dataset.target ? `#${r.dataset.target}` : `#${r.id}`, "Menü");
    });
    for (const [name, hint, o] of [
      ["Einstellungen", "Aussehen, Stimme, Profil", "nav:einstellungen"],
      ["Privatmodus an/aus", "Friday speichert nichts", "privat"],
      ["Nacht-Check jetzt", "Was nachts repariert wurde", "befehl:Was hast du heute Nacht gemacht?"],
      ["Wochenrückblick", "Wie war meine Woche?", "befehl:Wie war meine Woche?"],
      ["Gewohnheits-Vorschläge", "Automationen aus deinen Gewohnheiten", "befehl:Hast du Vorschläge für Automationen?"],
      ["Dokument suchen", "z. B. „Wo war nochmal mein Mietvertrag?“", "frage:Wo war nochmal mein "],
    ]) dazu(name, hint, o, "Friday");
    return alle;
  }
  function suchen() {
    const t = norm(q.value.trim());
    const alle = eintraege();
    if (!t) treffer = alle.slice(0, 12);
    else {
      const w = t.split(/\s+/);
      treffer = alle
        .map((e) => { const n = norm(e.name), h = norm(`${e.hint} ${e.modus}`); let p = 0; for (const x of w) { if (n.startsWith(x)) p += 3; else if (n.includes(x)) p += 2; else if (h.includes(x)) p += 1; else return null; } return { e, p }; })
        .filter(Boolean).sort((a, b) => b.p - a.p).slice(0, 12).map((x) => x.e);
    }
    wahl = 0;
    malen();
  }
  function malen() {
    const frei = q.value.trim();
    const zeilen = treffer.map((e, i) => `<li role="option" data-i="${i}" class="${i === wahl ? "an" : ""}" aria-selected="${i === wahl}"><b>${esc(e.name)}</b><small>${esc(e.hint)}</small><em>${esc(e.modus)}</em></li>`);
    if (frei) zeilen.push(`<li role="option" data-i="frei" class="erw-frei${!treffer.length ? " an" : ""}"><b>„${esc(frei)}“</b><small>als Befehl an Friday schicken</small><em>Enter</em></li>`);
    liste.innerHTML = zeilen.join("");
  }
  function ausfuehren(e) {
    zu();
    if (!e) return;
    const o = e.o;
    if (o === "privat") { apiOrig("/api/privatmodus").then((r) => r.json()).then((p) => apiOrig("/api/privatmodus", { method: "POST", body: JSON.stringify({ an: !p.an }) })).then(chipsLaden).catch(() => {}); return; }
    if (o.startsWith("befehl:")) { F.send?.(o.slice(7)); return; }
    if (o.startsWith("frage:")) { auf(o.slice(6)); return; }
    window.FridayModiDaten?.oeffne(o);
  }
  function freiSenden() { const t = q.value.trim(); zu(); if (t) F.send?.(t); }
  function auf(text = "") {
    pal.classList.remove("hidden");
    q.value = text;
    suchen();
    setTimeout(() => { q.focus(); try { q.setSelectionRange(q.value.length, q.value.length); } catch { /* egal */ } }, 0);
  }
  function zu() { pal.classList.add("hidden"); }
  q.addEventListener("input", suchen);
  q.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); wahl = Math.min(wahl + 1, Math.max(0, treffer.length - 1)); malen(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); wahl = Math.max(0, wahl - 1); malen(); }
    else if (e.key === "Enter") { e.preventDefault(); if (treffer.length) ausfuehren(treffer[wahl]); else freiSenden(); }
    else if (e.key === "Escape") { e.preventDefault(); zu(); }
  });
  liste.addEventListener("click", (e) => {
    const li = e.target.closest("li");
    if (!li) return;
    if (li.dataset.i === "frei") freiSenden(); else ausfuehren(treffer[Number(li.dataset.i)]);
  });
  pal.addEventListener("click", (e) => { if (e.target === pal) zu(); });
  pal.querySelector("#erw-pal-mic").addEventListener("click", () => {
    zu();
    if (typeof window.Friday?.zuhoeren === "function") window.Friday.zuhoeren(); else document.getElementById("reactor")?.click();
  });
  document.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "k") {
      e.preventDefault();
      if (pal.classList.contains("hidden")) auf(); else zu();
    }
  });

  // ---------- Stil ----------
  const css = document.createElement("style");
  css.textContent = `
#erw-live { position: fixed; left: 50%; bottom: calc(env(safe-area-inset-bottom, 0px) + 92px); transform: translate(-50%, 8px); max-width: min(720px, 88vw);
  z-index: 40; pointer-events: none; opacity: 0; transition: opacity .3s, transform .3s; text-align: center; font-size: 15px; line-height: 1.4;
  color: var(--text, #f5e9dc); text-shadow: 0 0 calc(10px * var(--glow, 1)) color-mix(in srgb, var(--cyan, #ff8a1e) 55%, transparent), 0 1px 3px rgba(0,0,0,.8); }
#erw-live.an { opacity: .92; transform: translate(-50%, 0); }
@media (max-width: 900px) { #erw-live { bottom: calc(env(safe-area-inset-bottom, 0px) + 120px); font-size: 14px; } }
#erw-chips { position: fixed; top: calc(env(safe-area-inset-top, 0px) + 8px); left: 50%; transform: translateX(-50%); z-index: 41; display: none; gap: 6px; }
#erw-chips.an { display: flex; }
.erw-chip { font: inherit; font-size: 12px; letter-spacing: .04em; padding: 4px 12px; border-radius: 999px; cursor: pointer; color: var(--text, #f5e9dc);
  background: rgba(20, 12, 4, .78); border: 1px solid color-mix(in srgb, var(--cyan, #ff8a1e) 55%, transparent); }
.erw-chip.erw-privat { border-color: #7fd1ff; color: #cfeeff; box-shadow: 0 0 12px rgba(127,209,255,.3); }
.erw-laedt { position: relative; }
.erw-laedt::before { content: ""; position: absolute; left: 0; top: 0; height: 2px; width: 100%; z-index: 5; border-radius: 2px; pointer-events: none;
  background: linear-gradient(90deg, transparent, var(--cyan, #ff8a1e), transparent); background-size: 40% 100%; background-repeat: no-repeat;
  animation: erw-lauf 1s linear infinite; }
@keyframes erw-lauf { from { background-position: -40% 0; } to { background-position: 140% 0; } }
/* 4) flüssigere Fenster */
section.sheet:not(.hidden) > .sheet-box, section.sheet:not(.hidden) > .panel { animation: erw-rein .22s cubic-bezier(.2,.8,.2,1); }
@keyframes erw-rein { from { opacity: 0; transform: translateY(10px) scale(.985); } to { opacity: 1; transform: none; } }
html.perf-fluessig section.sheet > *, html.perf-fluessig .erw-laedt::before { animation: none !important; }
@media (prefers-reduced-motion: reduce) { section.sheet > *, .erw-laedt::before, #erw-live { animation: none !important; transition: none !important; } }
/* 3) Nacht: Leuchten gedimmt (über --glow, siehe tageszeit()) */
/* 6) Befehlssuche */
#erw-palette { position: fixed; inset: 0; z-index: 60; display: flex; align-items: flex-start; justify-content: center; padding: 12vh 16px 16px; background: rgba(0,0,0,.55); }
#erw-palette.hidden { display: none; }
.erw-pal-box { width: min(640px, 100%); border-radius: 16px; overflow: hidden; background: rgba(16, 10, 4, .96);
  border: 1px solid color-mix(in srgb, var(--cyan, #ff8a1e) 45%, transparent); box-shadow: 0 0 calc(40px * var(--glow, 1)) color-mix(in srgb, var(--cyan, #ff8a1e) 25%, transparent); }
.erw-pal-kopf { display: flex; align-items: center; gap: 10px; padding: 12px 14px; border-bottom: 1px solid rgba(255,255,255,.08); }
.erw-pal-kopf span { font-size: 12px; opacity: .6; }
#erw-pal-q { flex: 1; min-width: 0; background: transparent; border: 0; outline: 0; color: var(--text, #f5e9dc); font: inherit; font-size: 17px; }
#erw-pal-liste { list-style: none; margin: 0; padding: 6px; max-height: 52vh; overflow: auto; }
#erw-pal-liste li { display: grid; grid-template-columns: auto 1fr auto; gap: 2px 12px; align-items: baseline; padding: 8px 10px; border-radius: 10px; cursor: pointer; }
#erw-pal-liste li small { opacity: .6; font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
#erw-pal-liste li em { font-style: normal; font-size: 11px; opacity: .5; }
#erw-pal-liste li.an, #erw-pal-liste li:hover { background: color-mix(in srgb, var(--cyan, #ff8a1e) 16%, transparent); }
.erw-pal-fuss { margin: 0; padding: 8px 14px 10px; font-size: 11px; opacity: .5; border-top: 1px solid rgba(255,255,255,.06); }
@media (max-width: 600px) { #erw-palette { padding-top: calc(env(safe-area-inset-top, 0px) + 12px); } #erw-pal-q { font-size: 16px; } .erw-pal-fuss { display: none; } }`;
  document.head.appendChild(css);

  // ---------- Schalter in den Einstellungen ----------
  for (const [id, key, fn] of [["set-livetext", "friday_live_text", () => { if (!liveAn()) liveTrennen(); }], ["set-tagnacht", "friday_tagnacht", tageszeit]]) {
    const el = document.getElementById(id);
    if (!el) continue;
    el.checked = !["0", "aus"].includes(ls.get(key));
    el.addEventListener("change", () => { try { localStorage.setItem(key, el.checked ? "1" : "0"); } catch { /* egal */ } fn(); });
  }

  // ---------- Start ----------
  tageszeit();
  setInterval(tageszeit, 60 * 1000);
  const chipsStart = () => { if (angemeldet()) chipsLaden(); };
  setTimeout(chipsStart, 1500);
  clearInterval(chipT);
  chipT = setInterval(() => { if (document.visibilityState === "visible") chipsStart(); }, 5 * 60 * 1000);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") { chipsStart(); tageszeit(); } });

  window.FridayErweiterung = { chips: chipsLaden, palette: auf, tageszeit };
})();
