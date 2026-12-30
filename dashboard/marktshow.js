// F.R.Ai.D.A.Y Markt-Show (v17.10.0): Erzählt Friday im Traden, was am Markt los ist, geht zu jedem Satz das passende
// Fenster auf und danach wieder zu.
// „Ich beobachte 61 Märkte“ → Fenster mit allen 61 Märkten und Kursen. „Stärkster Wert ist BTC“ → BTC wird dick.
// „Ich halte keine Position“ → Positions-Karte. Am Ende schließt alles. Der Server schickt die Sätze mit ihrer Szene
// (server/src/markt-lage.js lagebild().saetze), die Stimme meldet über „friday-spricht“ (app.js say()), wo sie gerade ist.
(() => {
  "use strict";
  const F = window.Friday || {};
  const esc = F.escapeHtml || ((s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])));
  const kurz = (s) => String(s || "").replace(/-EUR$/, "");
  const preis = (v) => (v == null || !Number.isFinite(v) ? "–" : `${v.toLocaleString("de-DE", { maximumFractionDigits: v >= 1000 ? 0 : v >= 10 ? 2 : v >= 1 ? 3 : v >= 0.01 ? 4 : 6 })} €`);
  const pz = (v) => (v == null || !Number.isFinite(v) ? "–" : `${v >= 0 ? "+" : "−"}${Math.abs(v).toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %`);
  const kl = (v) => (v == null || !Number.isFinite(v) ? "" : v >= 0 ? "pos" : "neg");
  const LABEL = { stark: "STÄRKSTER", schwach: "SCHWÄCHSTER", kauf: "KAUFSIGNAL", kauf2: "AUCH KAUFSIGNAL" };

  const css = document.createElement("style");
  css.textContent = `
  #marktshow { position: fixed; left: 50%; top: clamp(60px, 9vh, 110px); transform: translateX(-50%); z-index: 945; width: min(1120px, 96vw);
    pointer-events: none; }
  #marktshow .ms-fenster { pointer-events: auto; position: relative; border-radius: 18px; padding: 16px 18px 14px; color: var(--text, #eee);
    --ms: var(--cyan, #ff8a1e);
    background: linear-gradient(160deg, color-mix(in srgb, var(--ms) 12%, transparent), rgba(0,0,0,.6) 45%), rgba(8,6,4,.94);
    border: 1px solid color-mix(in srgb, var(--ms) 55%, transparent);
    box-shadow: 0 0 44px color-mix(in srgb, var(--ms) 25%, transparent), 0 16px 50px rgba(0,0,0,.6); backdrop-filter: blur(12px);
    opacity: 0; transform: translateY(-16px) scale(.97); transition: opacity .35s ease, transform .35s ease; }
  #marktshow .ms-fenster.da { opacity: 1; transform: none; }
  #marktshow .ms-fenster.weg { opacity: 0; transform: translateY(-12px) scale(.95); pointer-events: none; }
  #marktshow .ms-x { position: absolute; top: 10px; right: 10px; width: 26px; height: 26px; border-radius: 50%; border: 1px solid var(--line, rgba(255,255,255,.15));
    background: rgba(0,0,0,.45); color: var(--muted, #bbb); cursor: pointer; font: 12px/1 system-ui, sans-serif; }
  #marktshow .ms-kopf { display: flex; flex-wrap: wrap; align-items: baseline; gap: 6px 16px; padding-right: 34px; margin-bottom: 12px; }
  #marktshow .ms-kopf b { font: 700 15px/1.2 var(--font-head, ui-monospace, Menlo, monospace); letter-spacing: .14em; color: #fff; text-shadow: 0 0 14px var(--ms); }
  #marktshow .ms-kopf span { font: 11.5px ui-monospace, Menlo, monospace; letter-spacing: .08em; color: var(--muted, #a99); }
  #marktshow .pos { color: #4dffa6; } #marktshow .neg { color: #ff5d6c; }
  #marktshow .ms-raster { display: flex; flex-direction: column; gap: 3px; max-height: min(60vh, 560px); overflow: auto; padding: 2px 4px 2px 2px; scrollbar-width: thin; }
  #marktshow .ms-k, #marktshow .ms-liste-kopf { display: grid; grid-template-columns: 30px minmax(70px, 1.1fr) minmax(90px, 1fr) minmax(60px, 1.4fr) 76px 92px; align-items: center; gap: 12px; }
  #marktshow .ms-liste-kopf { padding: 0 12px 6px 14px; font: 600 10px ui-monospace, Menlo, monospace; letter-spacing: .14em; color: var(--muted, #998); }
  #marktshow .ms-liste-kopf b, #marktshow .ms-liste-kopf span, #marktshow .ms-liste-kopf em { font: inherit; color: inherit; font-style: normal; }
  #marktshow .ms-k { position: relative; padding: 5px 12px; border-radius: 8px; background: rgba(255,255,255,.03); border: 1px solid rgba(255,255,255,.05);
    border-left: 3px solid var(--k, #777); transition: opacity .3s ease, transform .3s ease, box-shadow .3s ease, background .3s ease, padding .3s ease; min-width: 0; }
  #marktshow .ms-k:nth-child(even) { background: rgba(255,255,255,.055); }
  #marktshow .ms-k small { font: 10.5px ui-monospace, Menlo, monospace; color: var(--muted, #888); text-align: right; }
  #marktshow .ms-k b { font: 700 13px/1.2 ui-monospace, Menlo, monospace; color: #fff; letter-spacing: .04em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  #marktshow .ms-k span { font: 12px/1.2 ui-monospace, Menlo, monospace; color: var(--text, #ddd); white-space: nowrap; text-align: right; }
  #marktshow .ms-k u { display: block; height: 6px; border-radius: 3px; background: rgba(255,255,255,.07); overflow: hidden; text-decoration: none; }
  #marktshow .ms-k u s { display: block; height: 100%; background: var(--k); box-shadow: 0 0 8px var(--k); border-radius: 3px; text-decoration: none; }
  #marktshow .ms-k em, #marktshow .ms-liste-kopf em { font: 600 12.5px/1.2 ui-monospace, Menlo, monospace; font-style: normal; text-align: right; white-space: nowrap; }
  #marktshow .ms-liste-kopf em { font: 600 10px ui-monospace, Menlo, monospace; letter-spacing: .14em; }
  #marktshow .ms-k em.ms-h1 { font-size: 11px; font-weight: 400; opacity: .8; }
  #marktshow .ms-k i { display: none; }
  #marktshow .ms-raster.hervor .ms-k:not(.dick) { opacity: .32; }
  #marktshow .ms-k.dick { padding: 12px 14px; border-width: 2px; border-left-width: 6px; z-index: 1; margin: 3px 0;
    background: color-mix(in srgb, var(--k) 16%, rgba(0,0,0,.5)); border-color: var(--k);
    box-shadow: 0 0 32px color-mix(in srgb, var(--k) 45%, transparent), inset 0 0 22px color-mix(in srgb, var(--k) 14%, transparent);
    animation: ms-puls 1.6s ease-in-out infinite; }
  #marktshow .ms-k.dick b { font-size: 22px; overflow: visible; }
  #marktshow .ms-k.dick span { font-size: 16px; color: #fff; }
  #marktshow .ms-k.dick em { font-size: 19px; }
  #marktshow .ms-k.dick u { height: 10px; }
  #marktshow .ms-k.dick i { display: block; font: 700 9.5px ui-monospace, Menlo, monospace; font-style: normal; letter-spacing: .16em; color: var(--k); margin-top: 3px; }
  #marktshow .ms-k.stark { --k: #4dffa6; } #marktshow .ms-k.schwach { --k: #ff5d6c; } #marktshow .ms-k.kauf, #marktshow .ms-k.kauf2 { --k: #ffb340; }
  @keyframes ms-puls { 50% { box-shadow: 0 0 46px color-mix(in srgb, var(--k) 65%, transparent), inset 0 0 26px color-mix(in srgb, var(--k) 20%, transparent); } }
  #marktshow .ms-stimmung { display: flex; height: 6px; border-radius: 3px; overflow: hidden; margin: -4px 0 12px; background: rgba(255,255,255,.08); }
  #marktshow .ms-stimmung .pos { background: #4dffa6; } #marktshow .ms-stimmung .neg { background: #ff5d6c; }
  #marktshow .ms-gross { display: flex; align-items: center; gap: 18px; flex-wrap: wrap; }
  #marktshow .ms-zahl { font: 700 46px/1 ui-monospace, Menlo, monospace; color: #fff; text-shadow: 0 0 22px var(--ms); }
  #marktshow .ms-zahl small { display: block; font: 600 11px ui-monospace, Menlo, monospace; letter-spacing: .14em; color: var(--muted, #aaa); margin-top: 6px; text-shadow: none; }
  #marktshow .ms-liste { flex: 1; min-width: 240px; display: grid; gap: 8px; }
  #marktshow .ms-zeile { display: grid; grid-template-columns: 1fr auto; gap: 4px 12px; align-items: center; font: 13px ui-monospace, Menlo, monospace; }
  #marktshow .ms-zeile b { color: #fff; }
  #marktshow .ms-balken { grid-column: 1 / -1; position: relative; height: 7px; border-radius: 4px; background: rgba(255,255,255,.08); overflow: hidden; }
  #marktshow .ms-balken > span { position: absolute; inset: 0 auto 0 0; background: var(--ms); box-shadow: 0 0 10px var(--ms); border-radius: 4px; }
  #marktshow .ms-spanne { grid-column: 1 / -1; position: relative; height: 10px; border-radius: 5px; background: linear-gradient(90deg, rgba(255,93,108,.55), rgba(255,255,255,.08) 50%, rgba(77,255,166,.55)); }
  #marktshow .ms-spanne > span { position: absolute; top: -3px; width: 4px; height: 16px; margin-left: -2px; border-radius: 2px; background: #fff; box-shadow: 0 0 10px #fff; }
  #marktshow .ms-spanne-text { grid-column: 1 / -1; display: flex; justify-content: space-between; font: 10px ui-monospace, Menlo, monospace; color: var(--muted, #999); }
  #marktshow .ms-chip { display: inline-block; padding: 8px 14px; border-radius: 999px; font: 700 13px ui-monospace, Menlo, monospace; letter-spacing: .12em; border: 1px solid; }
  #marktshow .ms-chip.an { color: #4dffa6; border-color: #4dffa6; box-shadow: 0 0 18px rgba(77,255,166,.35); }
  #marktshow .ms-chip.aus { color: #ccc; border-color: rgba(255,255,255,.3); }
  #marktshow .ms-fenster.klein { max-width: 640px; margin: 0 auto; }
  @media (max-width: 760px) {
    #marktshow { top: calc(58px + env(safe-area-inset-top, 0px)); }
    #marktshow .ms-fenster { padding: 12px 12px 10px; }
    #marktshow .ms-raster { max-height: 54vh; }
    #marktshow .ms-k, #marktshow .ms-liste-kopf { grid-template-columns: 20px minmax(48px, 1fr) minmax(64px, auto) 62px; gap: 8px; }
    #marktshow .ms-k u, #marktshow .ms-liste-kopf u, #marktshow .ms-h1 { display: none; }
    #marktshow .ms-k { padding: 5px 8px; } #marktshow .ms-k b { font-size: 12px; } #marktshow .ms-k span { font-size: 11px; }
    #marktshow .ms-k.dick b { font-size: 18px; } #marktshow .ms-k.dick em { font-size: 15px; } #marktshow .ms-k.dick span { font-size: 13px; }
    #marktshow .ms-zahl { font-size: 36px; }
  }`;
  document.head.appendChild(css);

  const buehne = document.createElement("div");
  buehne.id = "marktshow";
  buehne.setAttribute("aria-live", "polite");
  document.body.appendChild(buehne);

  let plan = null; // { daten, nr, satz, notfall, zu, art }
  let fenster = null; // aktuelles .ms-fenster

  function rahmen(inhalt, { klein = false, art = "" } = {}) {
    const el = document.createElement("div");
    el.className = `ms-fenster${klein ? " klein" : ""}`;
    el.dataset.art = art;
    el.innerHTML = `<button type="button" class="ms-x" aria-label="Schließen">✕</button>${inhalt}`;
    el.querySelector(".ms-x").addEventListener("click", () => close());
    return el;
  }

  function rasterHtml(d) {
    const st = d.stimmung || {};
    const n = d.maerkte.length;
    const auf = st.steigend ?? d.maerkte.filter((m) => m.tag > 0).length, ab = st.fallend ?? d.maerkte.filter((m) => m.tag < 0).length;
    // v17.10.0 (Kevins Wunsch): als Liste, Zeile für Zeile – Rang, Münze, Kurs, Balken, heute, 1 Std.
    const maxAbs = Math.max(1, ...d.maerkte.map((m) => Math.abs(m.tag || 0)));
    const kacheln = d.maerkte.map((m, i) => `<div class="ms-k" data-sym="${esc(m.symbol)}" style="--k:${m.tag == null ? "#777" : m.tag >= 0 ? "#4dffa6" : "#ff5d6c"}">
      <small>${i + 1}</small><b>${esc(kurz(m.symbol))}<i></i></b><span>${esc(preis(m.kurs))}</span>
      <u><s style="width:${Math.round((Math.abs(m.tag || 0) / maxAbs) * 100)}%"></s></u><em class="${kl(m.tag)}">${esc(pz(m.tag))}</em><em class="ms-h1 ${kl(m.h1)}">${m.h1 == null ? "" : `${esc(pz(m.h1))} 1h`}</em></div>`).join("");
    return `<div class="ms-kopf"><b>◆ ${n} MÄRKTE · REVOLUT X</b><span>▲ <span class="pos" style="display:inline">${auf}</span> steigen · ▼ <span class="neg" style="display:inline">${ab}</span> fallen${st.wort ? ` · Stimmung ${esc(st.wort)}` : ""}${st.median24 != null ? ` · Mittel ${esc(pz(st.median24))}` : ""}</span></div>
      <div class="ms-stimmung"><span class="pos" style="width:${n ? (auf / n) * 100 : 0}%"></span><span style="flex:1"></span><span class="neg" style="width:${n ? (ab / n) * 100 : 0}%"></span></div>
      <div class="ms-liste-kopf"><small>#</small><b>MÜNZE</b><span>KURS</span><u></u><em>HEUTE</em><em class="ms-h1">1 STD.</em></div><div class="ms-raster">${kacheln}</div>`;
  }

  function hervorheben(el, hervor = []) {
    const raster = el.querySelector(".ms-raster");
    if (!raster) return;
    raster.querySelectorAll(".ms-k").forEach((k) => { k.classList.remove("dick", "stark", "schwach", "kauf", "kauf2"); k.querySelector("i").textContent = ""; });
    raster.classList.toggle("hervor", hervor.length > 0);
    let erste = null;
    hervor.forEach((h) => {
      const k = [...raster.querySelectorAll(".ms-k")].find((x) => x.dataset.sym === h.symbol);
      if (!k) return;
      k.classList.add("dick", h.ton || "stark");
      k.querySelector("i").textContent = LABEL[h.ton] || "";
      // Hervorgehobene nach vorn, damit sie ohne Scrollen zu sehen sind (Reihenfolge wie gesagt)
      raster.insertBefore(k, raster.children[hervor.indexOf(h)] || null);
      erste ||= k;
    });
    if (erste) raster.scrollTo?.({ top: 0, behavior: "smooth" });
  }

  function karteHtml(art, d) {
    if (art === "gruende") {
      const g = d.gruende || [], max = Math.max(1, ...g.map((x) => x.anzahl));
      return `<div class="ms-kopf"><b>◆ WARUM FRIDAY NICHT KAUFT</b><span>${d.maerkte.length} Märkte geprüft</span></div>
        <div class="ms-gross"><div class="ms-zahl">0<small>KAUFSIGNALE</small></div><div class="ms-liste">${g.map((x) => `<div class="ms-zeile"><b>${esc(x.grund)}</b><span>${x.anzahl} Märkte</span>
        <div class="ms-balken"><span style="width:${(x.anzahl / max) * 100}%"></span></div></div>`).join("")}</div></div>`;
    }
    if (art === "positionen") {
      const p = d.positionen || [];
      return `<div class="ms-kopf"><b>◆ OFFENE POSITIONEN · ${p.length}</b><span>Stopp ← Kurs → Ziel</span></div>
        <div class="ms-liste">${p.map((x) => `<div class="ms-zeile"><b>${esc(kurz(x.symbol))} · ${esc(preis(x.kurs))}</b><em class="${kl(x.pnlProzent)}" style="font-style:normal">${esc(pz(x.pnlProzent))}${x.gesichert ? " · gesichert ✓" : ""}</em>
        <div class="ms-spanne"><span style="left:${Math.round((x.lage ?? 0.5) * 100)}%"></span></div>
        <div class="ms-spanne-text"><span>Stopp ${esc(preis(x.stopKurs))}</span><span>Ziel ${esc(preis(x.zielKurs))}</span></div></div>`).join("")}</div>`;
    }
    if (art === "keine") {
      return `<div class="ms-kopf"><b>◆ POSITIONEN</b><span>Revolut X</span></div><div class="ms-gross"><div class="ms-zahl">0<small>OFFENE POSITIONEN</small></div>
        <div class="ms-liste"><div class="ms-zeile"><b>Alles Geld ist frei</b><span>${d.an ? "Autohandel an" : "nur zuschauen"}</span></div></div></div>`;
    }
    if (art === "autohandel") {
      return `<div class="ms-kopf"><b>◆ AUTOHANDEL</b><span>Kurse jede Minute</span></div><div class="ms-gross">
        <span class="ms-chip ${d.an ? "an" : "aus"}">${d.an ? "● LÄUFT" : "○ AUS · NUR ZUSCHAUEN"}</span>
        ${d.an ? `<div class="ms-zahl">${esc(Number(d.budget || 0).toLocaleString("de-DE", { maximumFractionDigits: 0 }))} €<small>BUDGET</small></div>` : ""}</div>`;
    }
    return "";
  }

  function wegMit(el) {
    if (!el) return;
    el.classList.remove("da"); el.classList.add("weg");
    setTimeout(() => el.remove(), 380);
  }

  /** Zeigt die Szene eines Satzes. Raster-Szenen (alle/stark) teilen sich ein Fenster, sonst neues Fenster. */
  function szene(sz) {
    if (!plan) return;
    clearTimeout(plan.zu);
    const d = plan.daten;
    const art = sz?.art || "";
    const raster = (art === "alle" || art === "stark") && d.maerkte.length;
    const html = raster ? null : karteHtml(art, d);
    if (!raster && !html) { wegMit(fenster); fenster = null; plan.art = ""; return; } // Satz ohne Bild: Fenster zu
    if (raster && fenster?.dataset.art === "raster") { hervorheben(fenster, art === "stark" ? sz.hervor || [] : []); plan.art = art; return; }
    wegMit(fenster);
    fenster = rahmen(raster ? rasterHtml(d) : html, { klein: !raster, art: raster ? "raster" : art });
    buehne.appendChild(fenster);
    if (raster) hervorheben(fenster, art === "stark" ? sz.hervor || [] : []);
    const el = fenster;
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add("da")));
    plan.art = art;
  }

  const norm = (s) => String(s || "").toLowerCase().replace(/[^a-zäöüß0-9]+/g, " ").trim();
  /** Welcher Satz wird gerade gesprochen? (Über den Inhalt, weil die Stimme „Haha!“ o. Ä. davorsetzen kann.) */
  function satzBei(text, stelle) {
    const t = String(text || "");
    const a = Math.max(t.slice(0, stelle + 1).search(/[^.!?…]*$/), 0);
    const e = t.slice(stelle).search(/[.!?…](\s|$)/);
    const gesprochen = norm(t.slice(a, e < 0 ? t.length : stelle + e + 1));
    if (!gesprochen) return -1;
    let best = -1, bestWert = 0;
    plan.daten.saetze.forEach((s, i) => {
      const n = norm(s.t);
      if (!n) return;
      if (n === gesprochen) { best = i; bestWert = 2; return; }
      if (bestWert < 2 && (n.includes(gesprochen) || gesprochen.includes(n))) {
        const w = Math.min(n.length, gesprochen.length) / Math.max(n.length, gesprochen.length);
        if (w > bestWert) { best = i; bestWert = w; }
      }
    });
    return best;
  }

  function beimSprechen(e) {
    if (!plan) return;
    const d = e.detail || {};
    if (plan.nr == null) plan.nr = d.nr;
    if (d.nr !== plan.nr) { close(); return; } // neue Ansage (Stopp, neue Frage): Show vorbei
    clearTimeout(plan.notfall);
    if (d.ende) { const p = plan; p.zu = setTimeout(() => { if (plan === p) close(); }, 1500); return; }
    const i = satzBei(d.text, d.stelle);
    if (i < 0 || i === plan.satz) return;
    plan.satz = i;
    szene(plan.daten.saetze[i].szene);
  }
  window.addEventListener("friday-spricht", beimSprechen);

  /** Ohne Stimme (stumm, iPhone gesperrt): Szenen nacheinander zeigen, dann schließen. */
  function ablauf(von = 0) {
    const p = plan;
    const liste = p.daten.saetze;
    let i = von;
    const weiter = () => {
      if (plan !== p || p.nr != null) return;
      if (i >= liste.length) { close(); return; }
      const s = liste[i++];
      if (s.szene) szene(s.szene);
      p.notfall = setTimeout(weiter, s.szene ? 3400 : 300);
    };
    weiter();
  }

  /**
   * show = { saetze:[{t, szene}], maerkte:[{symbol,kurs,tag,h1}], stimmung, positionen, gruende, an, budget }
   * (server/src/traden.js marktShow). stimme=false: Szenen der Reihe nach ohne Stimme.
   */
  function start(show, { stimme = true } = {}) {
    if (!show?.saetze?.length || !show.saetze.some((s) => s.szene)) return false;
    close(true);
    plan = { daten: { maerkte: [], ...show }, nr: null, satz: -1 };
    if (!stimme) { ablauf(); return true; }
    // Kommt keine Stimme (iPhone gesperrt, Stimme hängt): nach 4 s ohne sie der Reihe nach zeigen.
    plan.notfall = setTimeout(() => { if (plan && plan.nr == null) ablauf(); }, 4000);
    return true;
  }

  function close(sofort = false) {
    if (plan) { clearTimeout(plan.notfall); clearTimeout(plan.zu); }
    plan = null;
    if (fenster) { if (sofort) fenster.remove(); else wegMit(fenster); }
    fenster = null;
  }

  window.FridayMarktShow = { start, close, szene, zustand: () => ({ offen: Boolean(fenster), art: fenster?.dataset.art || "", dick: fenster ? [...fenster.querySelectorAll(".ms-k.dick")].map((k) => k.dataset.sym) : [], satz: plan?.satz ?? -1, nr: plan?.nr ?? null }) };
})();
