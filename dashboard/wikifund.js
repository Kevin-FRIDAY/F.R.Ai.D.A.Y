// F.R.Ai.D.A.Y Wikipedia-Fund (v10.9.0): Wenn Friday bei Wikipedia nachschlägt, zeigt dieses Fenster,
// was sie geholt hat – Titel, Bild, die Zusammenfassung, wonach gefragt wurde und den Link zum ganzen Artikel.
// Mehrere Funde (Kevins Wunsch): das erste Fenster geht auf, jedes weitere legt sich leicht versetzt darüber –
// und zwar genau dann, wenn Friday in ihrer Ansage bei diesem Thema ankommt (Ereignis „friday-spricht“ aus app.js).
// Unten stehen die letzten Funde zum Antippen. Öffnet sich von selbst (Aktionen „wikifund:<id>“) oder per Sprache
// „zeig mir, was du aus Wikipedia geholt hast“.
// Daten: GET /api/wikifunde, GET /api/wikifunde/:id.
(() => {
  "use strict";
  const F = window.Friday || {};
  const api = F.api;
  if (!api) return;
  const esc = F.escapeHtml || ((s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])));
  const sicher = (u) => (/^https:\/\//i.test(String(u || "")) ? String(u) : "");
  const wann = (iso) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    const min = Math.round((Date.now() - d.getTime()) / 60000);
    if (min < 1) return "gerade eben";
    if (min < 60) return `vor ${min} Min.`;
    const heute = new Date().toDateString() === d.toDateString();
    return `${heute ? "heute" : d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" })}, ${d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })} Uhr`;
  };

  const css = document.createElement("style");
  css.textContent = `
  #wikifund { --wf: var(--cyan, #ff8a1e); }
  #wikifund .wf-stapel { position: relative; width: min(860px, 100%); height: min(88vh, 760px); }
  #wikifund .wf-box { position: absolute; left: 0; top: 0; width: calc(100% - var(--rand-x, 0px)); max-height: calc(100% - var(--rand-y, 0px)); overflow-y: auto;
    padding: clamp(16px, 2.6vw, 28px); transform: translate(var(--x, 0px), var(--y, 0px)); transition: transform .35s cubic-bezier(.2,.8,.2,1), filter .25s, opacity .25s;
    animation: wf-rein .38s cubic-bezier(.2,.8,.2,1); box-shadow: 0 24px 60px rgba(0,0,0,.55);
    background: linear-gradient(160deg, rgb(28,18,10), rgb(10,7,5)) !important; opacity: 1; }
  #wikifund .wf-box.hinten { filter: brightness(.72) saturate(.85); cursor: pointer; }
  #wikifund .wf-box.hinten:hover { filter: brightness(.9); }
  #wikifund .wf-nr { display: inline-block; margin-left: 8px; padding: 1px 8px; border-radius: 999px; border: 1px solid color-mix(in srgb, var(--wf) 55%, transparent); letter-spacing: .12em; }
  #wikifund .wf-alle { position: absolute; right: 0; top: -40px; padding: 7px 14px; border-radius: 999px; border: 1px solid rgba(255,255,255,.18); background: rgba(0,0,0,.45); color: #fff; font: 600 11.5px var(--font, ui-monospace, monospace); letter-spacing: .08em; cursor: pointer; }
  @keyframes wf-rein { from { opacity: 0; transform: translate(calc(var(--x, 0px) + 26px), calc(var(--y, 0px) + 26px)) scale(.97); } }
  @media (prefers-reduced-motion: reduce) { #wikifund .wf-box { animation: none; transition: none; } }
  html.perf-fluessig #wikifund .wf-box { animation: none; }
  #wikifund .wf-kopf { display: flex; align-items: flex-start; gap: 14px; }
  #wikifund .wf-titel { flex: 1; min-width: 0; }
  #wikifund .wf-ober { font: 600 10.5px var(--font, ui-monospace, monospace); letter-spacing: .28em; color: var(--wf); opacity: .85; }
  #wikifund .wf-name { margin-top: 6px; font: 700 clamp(22px, 3vw, 32px)/1.1 var(--font-head, var(--font, ui-monospace, monospace)); color: #fff; overflow-wrap: anywhere; }
  #wikifund .wf-zeit { margin-top: 6px; font-size: 12px; color: var(--muted, #a99a8a); }
  #wikifund .wf-x { width: 38px; height: 38px; border-radius: 50%; border: 1px solid rgba(255,255,255,.14); background: rgba(255,255,255,.04); color: #fff; font-size: 16px; cursor: pointer; flex: none; }
  #wikifund .wf-x:hover { background: color-mix(in srgb, var(--wf) 22%, transparent); border-color: var(--wf); }
  #wikifund .wf-karte { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 20px; margin-top: 20px; padding: 18px 20px; border-radius: 18px;
    border: 1px solid color-mix(in srgb, var(--wf) 40%, transparent); background: linear-gradient(160deg, color-mix(in srgb, var(--wf) 10%, transparent), rgba(255,255,255,.02)); }
  #wikifund .wf-karte.ohne-bild { grid-template-columns: 1fr; }
  #wikifund .wf-bild { width: 200px; max-height: 240px; object-fit: cover; border-radius: 14px; border: 1px solid rgba(255,255,255,.12); background: rgba(255,255,255,.04); }
  #wikifund .wf-frage { font-size: 12px; color: var(--muted, #a99a8a); margin-bottom: 10px; }
  #wikifund .wf-frage b { color: var(--wf); font-weight: 600; }
  #wikifund .wf-text { font-size: 15px; line-height: 1.6; color: #eee3d6; white-space: pre-line; }
  #wikifund .wf-knoepfe { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 16px; }
  #wikifund .wf-knopf { display: inline-flex; align-items: center; gap: 6px; padding: 9px 16px; border-radius: 999px; font: 600 12.5px var(--font, ui-monospace, monospace); letter-spacing: .06em;
    border: 1px solid var(--wf); color: #160c03; background: linear-gradient(135deg, var(--wf), color-mix(in srgb, var(--wf) 70%, #fff)); text-decoration: none; cursor: pointer; }
  #wikifund .wf-knopf.leise { background: rgba(255,255,255,.04); color: #fff; border-color: rgba(255,255,255,.18); }
  #wikifund .wf-lizenz { margin-top: 12px; font-size: 11px; color: var(--muted, #a99a8a); }
  #wikifund .wf-ueber { margin: 24px 0 10px; font: 600 10.5px var(--font, ui-monospace, monospace); letter-spacing: .24em; color: var(--wf); opacity: .85; }
  #wikifund .wf-liste { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 10px; }
  #wikifund .wf-eintrag { display: flex; gap: 10px; align-items: center; padding: 10px 12px; border-radius: 14px; text-align: left; cursor: pointer; min-width: 0;
    border: 1px solid rgba(255,255,255,.1); background: rgba(255,255,255,.03); color: #fff; font: inherit; }
  #wikifund .wf-eintrag:hover, #wikifund .wf-eintrag.on { border-color: var(--wf); background: color-mix(in srgb, var(--wf) 12%, transparent); }
  #wikifund .wf-eintrag img, #wikifund .wf-eintrag i { width: 38px; height: 38px; border-radius: 10px; object-fit: cover; flex: none; display: grid; place-items: center; font-style: normal; font-weight: 800; background: rgba(255,255,255,.06); }
  #wikifund .wf-eintrag span { min-width: 0; }
  #wikifund .wf-eintrag b { display: block; font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  #wikifund .wf-eintrag small { font-size: 11px; color: var(--muted, #a99a8a); }
  #wikifund .wf-leer { margin-top: 20px; padding: 18px; border-radius: 14px; border: 1px dashed rgba(255,255,255,.18); color: var(--muted, #a99a8a); line-height: 1.5; }
  @media (max-width: 760px) {
    #wikifund .wf-stapel { height: calc(100% - 10px); width: 100%; }
    #wikifund .wf-box { border-radius: 20px 20px 0 0; }
    #wikifund .wf-stapel { margin-top: 44px; height: calc(100% - 54px); }
    #wikifund .wf-alle { top: -40px; right: 10px; z-index: 100; }
    #wikifund .wf-karte { grid-template-columns: 1fr; padding: 14px; }
    #wikifund .wf-bild { width: 100%; max-height: 220px; order: -1; }
  }`;
  document.head.appendChild(css);

  const sheet = document.createElement("section");
  sheet.id = "wikifund";
  sheet.className = "sheet hidden";
  sheet.setAttribute("aria-label", "Wikipedia-Funde");
  sheet.innerHTML = `<div class="wf-stapel" id="wf-stapel"><button type="button" class="wf-alle hidden" id="wf-alle">ALLE SCHLIESSEN ✕</button></div>`;
  document.body.appendChild(sheet);
  const $ = (id) => document.getElementById(id);
  const stapel = $("wf-stapel");
  const SCHRITT = () => (window.matchMedia("(max-width: 760px)").matches ? 14 : 30); // Versatz pro Fenster
  let liste = [];          // alle gemerkten Funde (vom Server)
  let karten = [];         // offene Fenster: [{ id, el }]
  let plan = null;         // laufende Ansage: { ids, stellen, offen:Set, nr, notfall }

  function close() {
    sheet.classList.add("hidden");
    karten.forEach((k) => k.el.remove());
    karten = [];
    plan = null;
    $("wf-alle").classList.add("hidden");
  }
  $("wf-alle").addEventListener("click", close);
  sheet.addEventListener("click", (e) => { if (e.target === sheet) close(); });

  async function holeJson(pfad) {
    const r = await api(pfad);
    let d = {};
    try { d = await r.json(); } catch { /* leer */ }
    if (!r.ok) throw new Error(d.error || `Fehler ${r.status}`);
    return d;
  }
  async function ladeListe() {
    try { liste = (await holeJson("/api/wikifunde")).liste || []; } catch { /* alte Liste behalten */ }
    return liste;
  }
  async function fund(id) {
    let f = liste.find((x) => x.id === id);
    if (!f) { await ladeListe(); f = liste.find((x) => x.id === id); }
    if (!f) { try { f = await holeJson(`/api/wikifunde/${encodeURIComponent(id)}`); } catch { f = null; } }
    return f;
  }

  // Ordnet die Fenster: das neueste vorne, jedes ältere ein Stück nach links oben versetzt dahinter.
  function ordne() {
    const n = karten.length, d = SCHRITT();
    karten.forEach((k, i) => {
      const vonVorne = n - 1 - i;
      k.el.style.zIndex = String(10 + i);
      k.el.style.setProperty("--x", `${i * d}px`);
      k.el.style.setProperty("--y", `${i * d}px`);
      k.el.style.setProperty("--rand-x", `${(n - 1) * d}px`);
      k.el.style.setProperty("--rand-y", `${(n - 1) * d}px`);
      k.el.classList.toggle("hinten", vonVorne > 0);
      const nr = k.el.querySelector(".wf-nr");
      if (nr) { nr.textContent = `${i + 1}/${n}`; nr.classList.toggle("hidden", n < 2); }
    });
    $("wf-alle").classList.toggle("hidden", n < 2);
  }
  function nachVorne(k) {
    karten = karten.filter((x) => x !== k).concat(k);
    ordne();
  }
  function schliesse(k) {
    k.el.remove();
    karten = karten.filter((x) => x !== k);
    if (!karten.length) close(); else ordne();
  }

  function karteHtml(f, mitVerlauf) {
    const bild = sicher(f.bild), link = sicher(f.link);
    const weitere = mitVerlauf ? liste.filter((x) => x.id !== f.id).slice(0, 10) : [];
    return `
      <header class="wf-kopf">
        <div class="wf-titel"><div class="wf-ober">FRIDAY · AUS WIKIPEDIA GEHOLT<span class="wf-nr hidden"></span></div><div class="wf-name">${esc(f.titel)}</div>
          <div class="wf-zeit">${esc(wann(f.zeit))}${f.quelle === "offline" ? " · ohne Claude nachgeschlagen" : ""}</div></div>
        <button class="wf-x" type="button" aria-label="Schließen">✕</button>
      </header>
      <div class="wf-karte ${bild ? "" : "ohne-bild"}">
        <div>
          ${f.frage && f.frage.toLowerCase() !== String(f.titel).toLowerCase() ? `<div class="wf-frage">Nachgeschlagen: <b>${esc(f.frage)}</b></div>` : ""}
          <div class="wf-text">${esc(f.zusammenfassung)}</div>
          <div class="wf-knoepfe">
            ${link ? `<a class="wf-knopf" href="${esc(link)}" target="_blank" rel="noopener noreferrer">GANZEN ARTIKEL ÖFFNEN ↗</a>` : ""}
            <button type="button" class="wf-knopf leise wf-vorlesen">🔊 VORLESEN</button>
          </div>
          <div class="wf-lizenz">Quelle: Wikipedia (de) · Text unter CC BY-SA 4.0</div>
        </div>
        ${bild ? `<img class="wf-bild" src="${esc(bild)}" alt="${esc(f.titel)}" loading="lazy" referrerpolicy="no-referrer">` : ""}
      </div>
      ${weitere.length ? `<div class="wf-ueber">FRÜHERE FUNDE · ${liste.length}</div><div class="wf-liste">${weitere.map((x) => {
        const b = sicher(x.bild);
        return `<button type="button" class="wf-eintrag" data-id="${esc(x.id)}">${b ? `<img src="${esc(b)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<i>W</i>`}<span><b>${esc(x.titel)}</b><small>${esc(wann(x.zeit))}</small></span></button>`;
      }).join("")}</div>` : ""}`;
  }

  /** Legt ein Fenster für den Fund oben auf den Stapel (oder holt es nach vorne, falls schon offen). */
  function legeAuf(f, { mitVerlauf = false } = {}) {
    if (!f) return;
    sheet.classList.remove("hidden");
    const da = karten.find((k) => k.id === f.id);
    if (da) { nachVorne(da); return; }
    const el = document.createElement("div");
    el.className = "panel sheet-box wf-box";
    el.innerHTML = karteHtml(f, mitVerlauf);
    const k = { id: f.id, el };
    el.querySelector(".wf-x").addEventListener("click", (e) => { e.stopPropagation(); schliesse(k); });
    el.querySelector(".wf-vorlesen").addEventListener("click", (e) => { e.stopPropagation(); F.say?.(`${f.titel}. ${f.zusammenfassung}`); });
    el.addEventListener("click", (e) => { if (el.classList.contains("hinten") && !e.target.closest("a")) { e.preventDefault(); nachVorne(k); } });
    const img = el.querySelector(".wf-bild");
    img?.addEventListener("error", () => { img.remove(); el.querySelector(".wf-karte")?.classList.add("ohne-bild"); });
    el.querySelectorAll(".wf-eintrag").forEach((b) => b.addEventListener("click", async (e) => {
      e.stopPropagation();
      legeAuf(await fund(b.dataset.id));
    }));
    stapel.appendChild(el);
    karten.push(k);
    ordne();
  }

  // Wo im gesprochenen Text kommt das Thema vor? Titel, sonst Frage, sonst das längste Wort des Titels.
  function stelleIm(text, f) {
    const t = String(text || "").toLowerCase();
    const kandidaten = [f.titel, f.frage, String(f.titel || "").replace(/\s*\(.*\)\s*$/, ""),
      ...String(f.titel || "").split(/[\s,()-]+/).filter((w) => w.length >= 4).sort((a, b) => b.length - a.length)];
    for (const k of kandidaten) {
      const w = String(k || "").toLowerCase().trim();
      if (w.length < 3) continue;
      const i = t.indexOf(w);
      if (i >= 0) return i;
    }
    return -1;
  }

  function oeffneBis(stelle, ende = false) {
    if (!plan) return;
    plan.ids.forEach((id, i) => {
      if (plan.offen.has(id)) return;
      if (ende || stelle >= plan.stellen[i]) { plan.offen.add(id); legeAuf(plan.funde[i]); }
    });
    if (plan.offen.size === plan.ids.length) { clearTimeout(plan.notfall); plan = null; }
  }

  // Ereignis aus app.js say(): { text, stelle, ende }. Erst beim ersten Ereignis werden die Stellen
  // im wirklich gesprochenen Text gesucht (der kann von der Antwort leicht abweichen).
  window.addEventListener("friday-spricht", (e) => {
    if (!plan) return;
    const d = e.detail || {};
    if (plan.nr == null) {
      plan.nr = d.nr;
      plan.stellen = berechneStellen(d.text || plan.text);
    } else if (d.nr !== plan.nr) { oeffneBis(0, true); return; } // neue Ansage: Rest sofort zeigen
    clearTimeout(plan.notfall);
    plan.notfall = setTimeout(() => oeffneBis(0, true), 15000); // Stimme hängt: nicht ewig warten
    oeffneBis(Number(d.stelle) || 0, Boolean(d.ende));
  });

  function berechneStellen(text) {
    const len = Math.max(1, String(text || "").length);
    const n = plan.ids.length;
    const roh = plan.funde.map((f) => stelleIm(text, f));
    // Nicht gefundene Themen gleichmäßig über die Ansage verteilen; das erste Fenster geht immer sofort auf.
    return roh.map((s, i) => (i === 0 ? 0 : s >= 0 ? s : Math.round((i / n) * len)));
  }

  /** Mehrere Funde aus einer Antwort: das erste sofort, die weiteren, sobald Friday davon spricht. */
  async function zeigeBeimSprechen(ids, text = "", { stimme = true } = {}) {
    const eindeutig = [...new Set((ids || []).filter(Boolean))];
    if (!eindeutig.length) return;
    close();
    await ladeListe();
    const funde = (await Promise.all(eindeutig.map(fund))).filter(Boolean);
    if (!funde.length) return;
    if (!stimme || funde.length === 1) { funde.forEach((f) => legeAuf(f, { mitVerlauf: funde.length === 1 })); return; }
    plan = { ids: funde.map((f) => f.id), funde, text, stellen: funde.map((_, i) => (i === 0 ? 0 : Infinity)), offen: new Set(), nr: null, notfall: null };
    oeffneBis(0);
    // Kommt gar keine Stimme (stumm geschaltet, iPhone gesperrt): nacheinander aufblättern.
    plan.notfall = setTimeout(() => {
      if (!plan || plan.nr != null) return;
      const rest = plan.funde.filter((f) => !plan.offen.has(f.id));
      rest.forEach((f, i) => setTimeout(() => legeAuf(f), (i + 1) * 1400));
      plan = null;
    }, 4000);
  }

  /** Ohne id: neuester Fund (mit früheren Funden darunter). */
  async function open(id = "") {
    close();
    await ladeListe();
    const f = id ? await fund(id) : liste[0];
    if (!f) {
      sheet.classList.remove("hidden");
      legeAuf({ id: "leer", titel: "Noch kein Wikipedia-Fund", zusammenfassung: "Ich habe noch nichts bei Wikipedia nachgeschlagen. Frag mich z. B. „Wer war Albert Einstein?“, dann siehst du hier, was ich geholt habe.", zeit: "", frage: "" });
      return;
    }
    legeAuf(f, { mitVerlauf: true });
  }

  window.FridayWikifund = { open, close, zeigeBeimSprechen, zustand: () => ({ offen: !sheet.classList.contains("hidden"), karten: karten.map((k) => k.id), vorne: karten.at(-1)?.id || null, wartet: plan ? plan.ids.filter((id) => !plan.offen.has(id)) : [] }) };
})();
