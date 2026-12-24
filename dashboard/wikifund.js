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
  /* v10.9.0 Info-Felder im HUD-Stil: Bild-Bühne, Kernsatz, Info-Kacheln */
  #wikifund .wf-box::before, #wikifund .wf-box::after { content: ""; position: absolute; width: 22px; height: 22px; pointer-events: none; border: 2px solid var(--wf); opacity: .85; }
  #wikifund .wf-box::before { left: 10px; top: 10px; border-right: 0; border-bottom: 0; border-radius: 6px 0 0 0; }
  #wikifund .wf-box::after { right: 10px; bottom: 10px; border-left: 0; border-top: 0; border-radius: 0 0 6px 0; }
  #wikifund .wf-glanz { position: absolute; left: 0; right: 0; top: 0; height: 2px; background: linear-gradient(90deg, transparent, var(--wf), transparent); box-shadow: 0 0 18px var(--wf); opacity: .9; }
  #wikifund .wf-buehne { position: relative; margin-top: 18px; height: clamp(170px, 26vh, 250px); border-radius: 16px; overflow: hidden;
    border: 1px solid color-mix(in srgb, var(--wf) 45%, transparent); background: #0b0705; box-shadow: inset 0 0 40px rgba(0,0,0,.6), 0 0 28px color-mix(in srgb, var(--wf) 14%, transparent); }
  #wikifund .wf-buehne .hg { position: absolute; inset: -20px; width: calc(100% + 40px); height: calc(100% + 40px); object-fit: cover; filter: blur(22px) saturate(1.2) brightness(.55); }
  #wikifund .wf-buehne .vg { position: relative; display: block; height: 100%; max-width: 100%; margin: 0 auto; object-fit: contain; filter: drop-shadow(0 8px 24px rgba(0,0,0,.6)); }
  #wikifund .wf-buehne::after { content: ""; position: absolute; inset: 0; pointer-events: none;
    background: linear-gradient(180deg, transparent 55%, rgba(8,5,3,.85)), repeating-linear-gradient(0deg, rgba(255,255,255,.025) 0 1px, transparent 1px 3px); }
  #wikifund .wf-stempel { position: absolute; left: 14px; bottom: 12px; z-index: 1; display: flex; align-items: center; gap: 8px; font: 600 10.5px var(--font, ui-monospace, monospace); letter-spacing: .2em; color: #fff; }
  #wikifund .wf-stempel i { width: 26px; height: 26px; border-radius: 8px; display: grid; place-items: center; font: 700 15px Georgia, "Times New Roman", serif; font-style: normal; color: #160c03; background: linear-gradient(135deg, var(--wf), color-mix(in srgb, var(--wf) 60%, #fff)); box-shadow: 0 0 14px var(--wf); }
  #wikifund .wf-kern { position: relative; margin-top: 18px; padding: 14px 18px 14px 20px; border-radius: 14px; font: 600 clamp(16px, 1.6vw, 19px)/1.5 var(--font-head, inherit); color: #fff;
    background: linear-gradient(100deg, color-mix(in srgb, var(--wf) 16%, transparent), rgba(255,255,255,.02) 70%); border: 1px solid color-mix(in srgb, var(--wf) 30%, transparent); }
  #wikifund .wf-kern::before { content: ""; position: absolute; left: 0; top: 12px; bottom: 12px; width: 3px; border-radius: 3px; background: var(--wf); box-shadow: 0 0 12px var(--wf); }
  #wikifund .wf-text { margin-top: 14px; font-size: 14.5px; line-height: 1.7; color: #e6d9cb; }
  #wikifund .wf-kacheln { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; margin-top: 18px; }
  #wikifund .wf-kachel { position: relative; padding: 11px 12px 10px; border-radius: 12px; min-width: 0; background: rgba(255,255,255,.035); border: 1px solid rgba(255,255,255,.09); overflow: hidden; }
  #wikifund .wf-kachel::after { content: ""; position: absolute; left: 12px; right: 12px; bottom: 0; height: 2px; border-radius: 2px; background: linear-gradient(90deg, var(--wf), transparent); opacity: .7; }
  #wikifund .wf-kachel small { display: block; font: 600 9.5px var(--font, ui-monospace, monospace); letter-spacing: .2em; color: var(--wf); opacity: .9; }
  #wikifund .wf-kachel b { display: block; margin-top: 5px; font-size: 13.5px; color: #fff; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  #wikifund .wf-knoepfe { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 18px; }
  #wikifund .wf-knopf { display: inline-flex; align-items: center; gap: 6px; padding: 10px 18px; border-radius: 999px; font: 600 12.5px var(--font, ui-monospace, monospace); letter-spacing: .06em;
    border: 1px solid var(--wf); color: #160c03; background: linear-gradient(135deg, var(--wf), color-mix(in srgb, var(--wf) 70%, #fff)); text-decoration: none; cursor: pointer; box-shadow: 0 0 18px color-mix(in srgb, var(--wf) 35%, transparent); }
  #wikifund .wf-knopf.leise { background: rgba(255,255,255,.04); color: #fff; border-color: rgba(255,255,255,.18); box-shadow: none; }
  #wikifund .wf-lizenz { margin-top: 14px; font-size: 11px; color: var(--muted, #a99a8a); }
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
    #wikifund .wf-kacheln { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    #wikifund .wf-buehne { height: 190px; }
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
    const bild = sicher(f.bild), gBild = sicher(f.bildGross), link = sicher(f.link);
    const saetze = String(f.zusammenfassung || "").split(/(?<=[.!?])\s+(?=[A-ZÄÖÜ0-9„"])/);
    const kern = saetze[0] || "", rest = saetze.slice(1).join(" ");
    const woerter = String(f.zusammenfassung || "").split(/\s+/).filter(Boolean).length;
    const lesezeit = woerter < 120 ? "unter 1 Min." : `ca. ${Math.round(woerter / 200)} Min.`;
    const weitere = mitVerlauf ? liste.filter((x) => x.id !== f.id).slice(0, 10) : [];
    return `
      <div class="wf-glanz"></div>
      <header class="wf-kopf">
        <div class="wf-titel"><div class="wf-ober">FRIDAY · AUS WIKIPEDIA GEHOLT<span class="wf-nr hidden"></span></div><div class="wf-name">${esc(f.titel)}</div>
          </div>
        <button class="wf-x" type="button" aria-label="Schließen">✕</button>
      </header>
      ${bild ? `<div class="wf-buehne"><img class="hg" src="${esc(bild)}" alt="" referrerpolicy="no-referrer"><img class="vg wf-bild" src="${esc(gBild || bild)}" data-klein="${esc(bild)}" alt="${esc(f.titel)}" referrerpolicy="no-referrer"><div class="wf-stempel"><i>W</i>WIKIPEDIA · DE</div></div>` : ""}
      <div class="wf-kern">${esc(kern)}</div>
      ${rest ? `<div class="wf-text">${esc(rest)}</div>` : ""}
      <div class="wf-kacheln">
        <div class="wf-kachel"><small>GESUCHT</small><b title="${esc(f.frage || f.titel)}">${esc(f.frage || f.titel)}</b></div>
        <div class="wf-kachel"><small>GEHOLT</small><b>${esc(wann(f.zeit) || "–")}</b></div>
        <div class="wf-kachel"><small>LESEZEIT</small><b>${esc(lesezeit)}</b></div>
        <div class="wf-kachel"><small>QUELLE</small><b>${f.quelle === "offline" ? "Wikipedia · ohne Claude" : "Wikipedia"}</b></div>
      </div>
      <div class="wf-knoepfe">
        ${link ? `<a class="wf-knopf" href="${esc(link)}" target="_blank" rel="noopener noreferrer">GANZEN ARTIKEL ÖFFNEN ↗</a>` : ""}
        <button type="button" class="wf-knopf leise wf-vorlesen">🔊 VORLESEN</button>
      </div>
      <div class="wf-lizenz">Text aus der deutschen Wikipedia, Lizenz CC BY-SA 4.0</div>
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
    // Großes Bild fehlt → kleines nehmen; fehlt auch das, die Bild-Bühne weglassen.
    img?.addEventListener("error", () => {
      if (img.dataset.klein && img.src !== img.dataset.klein) { img.src = img.dataset.klein; img.dataset.klein = ""; return; }
      el.querySelector(".wf-buehne")?.remove();
    });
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
