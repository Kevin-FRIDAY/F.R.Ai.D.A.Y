// F.R.Ai.D.A.Y Kurs-Fenster (v7.8.0): „Friday, zeig mir Gold“ → großes Fenster mit Verlauf und allem, was dazugehört.
// Kurs + Tagesveränderung, Verlauf 1 Tag bis 1 Jahr (antippen/drüberfahren zeigt Datum und Kurs), Kennzahlen,
// bei Edelmetallen Euro je Unze/Gramm/Kilo, „Dazu gehört“ (antippbar), „Was den Kurs bewegt“, Schlagzeilen.
// Daten: /api/marktplus/markt (Verlauf + Analyse) und /api/kursfenster (Rest). Keine Anlageberatung.
(() => {
  "use strict";
  const F = window.Friday || {};
  const api = F.api;
  if (!api) return;
  const esc = F.escapeHtml || ((s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])));
  const fmt = (v, nk) => (v == null || !Number.isFinite(v) ? "–" : v.toLocaleString("de-DE", nk != null ? { minimumFractionDigits: nk, maximumFractionDigits: nk } : { maximumFractionDigits: Math.abs(v) >= 1000 ? 0 : Math.abs(v) < 10 ? 4 : 2 }));
  const pz = (v) => (v == null || !Number.isFinite(v) ? "–" : `${v >= 0 ? "+" : "−"}${Math.abs(v).toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} %`);
  const kl = (v) => (v == null || !Number.isFinite(v) ? "" : v >= 0 ? "pos" : "neg");
  const wsym = (w) => ({ USD: "$", EUR: "€", GBP: "£", JPY: "¥", CHF: "CHF" }[w] ?? (w || ""));
  const GRUPPE = { rohstoffe: "Rohstoff", krypto: "Krypto", aktien: "Aktie", indizes: "Index", devisen: "Währung" };
  const ZEITEN = [["1T", "1 Tag"], ["1W", "1 Woche"], ["1M", "1 Monat"], ["3M", "3 Monate"], ["6M", "6 Monate"], ["1J", "1 Jahr"]];

  const css = document.createElement("style");
  css.textContent = `
  #kurs .kf-box { width: min(1180px, 100%); max-height: 92vh; overflow-y: auto; padding: clamp(14px, 2.4vw, 26px); --kf: var(--cyan, #ff8a1e);
    background: linear-gradient(160deg, rgba(255,138,30,.07), rgba(0,0,0,.55) 45%), rgba(8,6,4,.86); border: 1px solid color-mix(in srgb, var(--kf) 45%, transparent);
    box-shadow: 0 0 40px color-mix(in srgb, var(--kf) 18%, transparent), inset 0 0 60px rgba(0,0,0,.4); }
  #kurs .kf-kopf { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; }
  #kurs .kf-ring { width: 46px; height: 46px; border-radius: 50%; flex: none; display: grid; place-items: center; font: 700 15px ui-monospace, Menlo, monospace; color: #1a1002;
    background: radial-gradient(circle at 35% 30%, #fff6d8, #ffd36b 35%, #c98a12 75%, #6b4405); box-shadow: 0 0 18px rgba(255,200,80,.55); }
  #kurs .kf-ring.anders { background: radial-gradient(circle at 35% 30%, #fff, var(--kf) 55%, #3a1d02); }
  #kurs .kf-titel { flex: 1; min-width: 180px; }
  #kurs .kf-titel h2 { margin: 0; font: 700 clamp(22px, 3vw, 30px)/1.1 var(--font-head, ui-monospace, Menlo, monospace); letter-spacing: .04em; color: #fff; text-shadow: 0 0 14px color-mix(in srgb, var(--kf) 60%, transparent); }
  #kurs .kf-titel small { color: var(--muted, #a99); font: 11px ui-monospace, Menlo, monospace; letter-spacing: .08em; }
  #kurs .kf-preis { text-align: right; }
  #kurs .kf-preis b { display: block; font: 700 clamp(24px, 3.4vw, 36px)/1 ui-monospace, Menlo, monospace; color: #fff; }
  #kurs .kf-preis em { font: 600 14px ui-monospace, Menlo, monospace; font-style: normal; }
  #kurs .pos, #kurs .kf-kacheln b.pos { color: #4dffa6; } #kurs .neg, #kurs .kf-kacheln b.neg { color: #ff5d6c; }
  #kurs .kf-kopf { position: relative; padding-right: 44px; }
  #kurs .kf-x { position: absolute; top: 0; right: 0; }
  #kurs .kf-zeit { display: flex; gap: 6px; flex-wrap: wrap; margin: 16px 0 8px; align-items: center; }
  #kurs .kf-zeit button, #kurs .kf-knopf { font: 600 11px ui-monospace, Menlo, monospace; letter-spacing: .1em; padding: 7px 11px; border-radius: 14px; border: 1px solid var(--line, rgba(255,255,255,.15)); background: rgba(255,255,255,.03); color: var(--muted, #bbb); cursor: pointer; }
  #kurs .kf-zeit button.on { color: #120a02; background: var(--kf); border-color: var(--kf); box-shadow: 0 0 14px color-mix(in srgb, var(--kf) 55%, transparent); }
  #kurs .kf-zeit .kf-periode { margin-left: auto; font: 600 12px ui-monospace, Menlo, monospace; }
  #kurs .kf-chart-wrap { position: relative; border-radius: 14px; border: 1px solid rgba(255,255,255,.07); background: rgba(0,0,0,.35); overflow: hidden; }
  #kurs canvas { display: block; width: 100%; height: clamp(230px, 38vh, 380px); touch-action: pan-y; }
  #kurs .kf-tip { position: absolute; pointer-events: none; padding: 5px 9px; border-radius: 8px; background: rgba(10,6,2,.94); border: 1px solid var(--kf); font: 11px ui-monospace, Menlo, monospace; color: #fff; white-space: nowrap; transform: translate(-50%, -130%); display: none; }
  #kurs .kf-status { font: 12px ui-monospace, Menlo, monospace; color: var(--muted, #aaa); min-height: 16px; margin: 6px 2px; }
  #kurs .kf-kacheln { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 8px; margin-top: 10px; }
  #kurs .kf-kacheln div { border: 1px solid var(--line, rgba(255,255,255,.12)); border-radius: 11px; padding: 9px 11px; background: rgba(255,255,255,.025); position: relative; overflow: hidden; }
  #kurs .kf-kacheln small { display: block; font: 10px ui-monospace, Menlo, monospace; letter-spacing: .12em; color: var(--muted, #aaa); }
  #kurs .kf-kacheln b { font: 600 16px ui-monospace, Menlo, monospace; color: #fff; }
  #kurs .kf-kacheln .kf-spanne { position: absolute; left: 0; right: 0; bottom: 0; height: 3px; background: linear-gradient(90deg, #ff5d6c, #ffcc4d, #4dffa6); }
  #kurs .kf-kacheln .kf-marke { position: absolute; bottom: -1px; width: 3px; height: 8px; background: #fff; box-shadow: 0 0 6px #fff; }
  #kurs .kf-euro { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 8px; margin-top: 10px; }
  #kurs .kf-euro div { border-radius: 11px; padding: 10px 12px; border: 1px solid rgba(255,211,107,.45); background: linear-gradient(135deg, rgba(255,211,107,.12), rgba(255,211,107,.02)); }
  #kurs .kf-euro small { display: block; font: 10px ui-monospace, Menlo, monospace; letter-spacing: .12em; color: #ffd36b; }
  #kurs .kf-euro b { font: 700 18px ui-monospace, Menlo, monospace; color: #fff; }
  #kurs .kf-spalten { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 14px; margin-top: 14px; }
  @media (max-width: 860px) { #kurs .kf-spalten { grid-template-columns: 1fr; } #kurs .kf-preis { text-align: left; } }
  #kurs h3 { margin: 0 0 8px; font: 600 11px ui-monospace, Menlo, monospace; letter-spacing: .16em; color: var(--kf); }
  #kurs .kf-karte { border: 1px solid var(--line, rgba(255,255,255,.12)); border-radius: 14px; padding: 12px 14px; background: rgba(255,255,255,.02); }
  #kurs .kf-dazu button { width: 100%; display: grid; grid-template-columns: 1fr auto; gap: 2px 10px; align-items: center; text-align: left; padding: 8px 10px; margin-bottom: 5px; border-radius: 10px; border: 1px solid transparent; background: rgba(255,255,255,.03); color: var(--text, #eee); cursor: pointer; font: 13px ui-monospace, Menlo, monospace; }
  #kurs .kf-dazu button:hover { border-color: color-mix(in srgb, var(--kf) 60%, transparent); background: color-mix(in srgb, var(--kf) 9%, transparent); }
  #kurs .kf-dazu small { color: var(--muted, #aaa); font-size: 10.5px; grid-column: 1; }
  #kurs .kf-dazu .r { grid-row: 1 / span 2; grid-column: 2; text-align: right; white-space: nowrap; }
  #kurs .kf-wissen ul { margin: 0; padding-left: 18px; font: 13.5px/1.55 system-ui, sans-serif; color: var(--text, #eee); }
  #kurs .kf-wissen li { margin-bottom: 4px; }
  #kurs .kf-news a { display: block; padding: 8px 0; border-bottom: 1px solid rgba(255,255,255,.06); color: var(--text, #eee); text-decoration: none; font: 13.5px/1.4 system-ui, sans-serif; }
  #kurs .kf-news a:hover { color: #fff; }
  #kurs .kf-news small { display: block; color: var(--muted, #aaa); font: 10.5px ui-monospace, Menlo, monospace; margin-top: 2px; }
  #kurs .kf-prog { margin-top: 10px; font: 13.5px/1.5 system-ui, sans-serif; color: #cfe; }
  #kurs .kf-fuss { margin-top: 14px; display: flex; gap: 8px; align-items: center; flex-wrap: wrap; font: 10.5px ui-monospace, Menlo, monospace; color: var(--muted, #999); }
  #kurs .kf-fuss select { font: 12px ui-monospace, Menlo, monospace; padding: 6px 8px; border-radius: 10px; background: rgba(0,0,0,.45); color: var(--text, #eee); border: 1px solid var(--line, rgba(255,255,255,.15)); }
  #kurs .kf-fuss .kf-hinweis { margin-left: auto; }`;
  document.head.appendChild(css);

  const sheet = document.createElement("section");
  sheet.id = "kurs";
  sheet.className = "sheet hidden";
  sheet.setAttribute("aria-label", "Kurs-Fenster");
  sheet.innerHTML = `
    <div class="panel sheet-box kf-box">
      <header class="kf-kopf">
        <span class="kf-ring" id="kf-ring">Au</span>
        <div class="kf-titel"><h2 id="kf-name">–</h2><small id="kf-sub"></small></div>
        <div class="kf-preis"><b id="kf-kurs">–</b><em id="kf-chg"></em></div>
        <button id="kurs-x" class="ghost small kf-x" aria-label="Schließen">✕</button>
      </header>
      <div class="kf-zeit" id="kf-zeit"></div>
      <div class="kf-chart-wrap"><canvas id="kf-chart"></canvas><div class="kf-tip" id="kf-tip"></div></div>
      <div class="kf-status" id="kf-status"></div>
      <div class="kf-kacheln" id="kf-kacheln"></div>
      <div class="kf-euro" id="kf-euro" hidden></div>
      <div class="kf-spalten">
        <div class="kf-karte kf-dazu"><h3>DAZU GEHÖRT</h3><div id="kf-dazu"></div></div>
        <div class="kf-karte kf-wissen"><h3>WAS DEN KURS BEWEGT</h3><div id="kf-wissen"></div><div class="kf-prog" id="kf-prog"></div></div>
      </div>
      <div class="kf-karte kf-news" style="margin-top:14px"><h3>SCHLAGZEILEN</h3><div id="kf-news"></div></div>
      <div class="kf-fuss">
        <select id="kf-wahl" aria-label="Anderen Markt zeigen"></select>
        <button class="kf-knopf" id="kf-prognose">🔮 PROGNOSE 1 MONAT</button>
        <span class="kf-hinweis" id="kf-hinweis">Keine Anlageberatung.</span>
      </div>
    </div>`;
  document.body.appendChild(sheet);
  const $ = (id) => document.getElementById(id);

  let symbol = "GC=F", zeitraum = "1M", verlauf = null, extra = null, anfrage = 0;

  function close() { sheet.classList.add("hidden"); }
  $("kurs-x").addEventListener("click", close);
  sheet.addEventListener("click", (e) => { if (e.target === sheet) close(); });

  async function json(pfad) {
    const r = await api(pfad);
    let d = {};
    try { d = await r.json(); } catch { /* leer */ }
    if (!r.ok || d.ok === false) throw new Error(d.error || `Fehler ${r.status}`);
    return d;
  }

  function zeichneZeiten() {
    const p = verlauf?.verlauf?.veraenderung;
    $("kf-zeit").innerHTML = ZEITEN.map(([k, t]) => `<button type="button" data-z="${k}" class="${k === zeitraum ? "on" : ""}" title="${t}">${k}</button>`).join("")
      + `<span class="kf-periode ${kl(p)}">${p == null ? "" : `${ZEITEN.find((z) => z[0] === zeitraum)?.[1]}: ${pz(p)}`}</span>`;
  }
  $("kf-zeit").addEventListener("click", (e) => {
    const b = e.target.closest("[data-z]");
    if (b && b.dataset.z !== zeitraum) { zeitraum = b.dataset.z; ladeVerlauf(); }
  });

  // ---------- Chart ----------
  let punkte = [], geo = null;
  function zeichneChart(hover = -1) {
    const cv = $("kf-chart");
    const r = cv.getBoundingClientRect();
    if (!r.width) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
    const g = cv.getContext("2d");
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const W = r.width, H = r.height, L = 8, R = 64, T = 16, B = 24;
    g.clearRect(0, 0, W, H);
    if (punkte.length < 2) { geo = null; return; }
    const ys = punkte.map((p) => p[1]);
    let lo = Math.min(...ys), hi = Math.max(...ys);
    const pad = (hi - lo) * 0.08 || hi * 0.01 || 1; lo -= pad; hi += pad;
    const t0 = punkte[0][0], t1 = punkte.at(-1)[0];
    const x = (t) => L + ((t - t0) / (t1 - t0 || 1)) * (W - L - R);
    const y = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
    geo = { x, y, L, R, W, H };
    const steigt = ys.at(-1) >= ys[0];
    const farbe = steigt ? "#4dffa6" : "#ff5d6c";
    // Raster + Achse rechts
    g.font = "10px ui-monospace, Menlo, monospace"; g.textAlign = "left"; g.textBaseline = "middle";
    for (let i = 0; i <= 4; i++) {
      const v = lo + ((hi - lo) * i) / 4, yy = y(v);
      g.strokeStyle = "rgba(255,255,255,.06)"; g.beginPath(); g.moveTo(L, yy); g.lineTo(W - R, yy); g.stroke();
      g.fillStyle = "rgba(255,255,255,.45)"; g.fillText(fmt(v), W - R + 6, yy);
    }
    g.textAlign = "center"; g.textBaseline = "alphabetic";
    const kurz = zeitraum === "1T" || zeitraum === "1W";
    const nx = W < 520 ? 2 : 4;
    for (let i = 0; i <= nx; i++) {
      const t = t0 + ((t1 - t0) * i) / nx;
      g.fillStyle = "rgba(255,255,255,.38)";
      g.fillText(new Date(t).toLocaleString("de-DE", kurz ? (zeitraum === "1T" ? { hour: "2-digit", minute: "2-digit" } : { weekday: "short", day: "2-digit" }) : { day: "2-digit", month: "short" }), Math.min(Math.max(x(t), L + 20), W - R - 20), H - 7);
    }
    // Fläche + Linie, Stück für Stück gefärbt (Kevin: grün = plus, rot = minus)
    const GRUEN = "#4dffa6", ROT = "#ff5d6c";
    const laeufe = []; // zusammenhängende Stücke gleicher Richtung
    for (let i = 1; i < punkte.length; i++) {
      const hoch = punkte[i][1] >= punkte[i - 1][1];
      const letzter = laeufe.at(-1);
      if (letzter && letzter.hoch === hoch) letzter.bis = i; else laeufe.push({ hoch, von: i - 1, bis: i });
    }
    const pfad = (l) => { g.beginPath(); for (let i = l.von; i <= l.bis; i++) (i === l.von ? g.moveTo : g.lineTo).call(g, x(punkte[i][0]), y(punkte[i][1])); };
    const grad = g.createLinearGradient(0, T, 0, H - B);
    grad.addColorStop(0, steigt ? "rgba(77,255,166,.18)" : "rgba(255,93,108,.18)"); grad.addColorStop(1, "rgba(0,0,0,0)");
    g.beginPath(); punkte.forEach((p, i) => (i ? g.lineTo(x(p[0]), y(p[1])) : g.moveTo(x(p[0]), y(p[1]))));
    g.lineTo(x(t1), H - B); g.lineTo(x(t0), H - B); g.closePath(); g.fillStyle = grad; g.fill();
    g.lineWidth = 2; g.lineJoin = "round"; g.lineCap = "round"; g.shadowBlur = 8;
    for (const l of laeufe) { const f = l.hoch ? GRUEN : ROT; pfad(l); g.strokeStyle = f; g.shadowColor = f; g.stroke(); }
    g.shadowBlur = 0;
    // Hoch/Tief markieren
    const iH = ys.indexOf(Math.max(...ys)), iT = ys.indexOf(Math.min(...ys));
    for (const [i, txt, oben] of [[iH, "H", true], [iT, "T", false]]) {
      const px = x(punkte[i][0]), py = y(punkte[i][1]);
      g.fillStyle = "#fff"; g.beginPath(); g.arc(px, py, 3, 0, Math.PI * 2); g.fill();
      g.fillStyle = "rgba(255,255,255,.75)"; g.textAlign = "center"; g.fillText(`${txt} ${fmt(punkte[i][1])}`, Math.min(Math.max(px, L + 40), W - R - 40), oben ? py - 8 : py + 15);
    }
    // letzter Kurs rechts
    const yl = y(ys.at(-1));
    g.setLineDash([3, 4]); g.strokeStyle = farbe; g.beginPath(); g.moveTo(L, yl); g.lineTo(W - R, yl); g.stroke(); g.setLineDash([]);
    g.fillStyle = farbe; g.fillRect(W - R + 2, yl - 9, R - 4, 18);
    g.fillStyle = "#04130b"; g.textAlign = "left"; g.textBaseline = "middle"; g.font = "bold 10px ui-monospace, Menlo, monospace"; g.fillText(fmt(ys.at(-1)), W - R + 6, yl);
    // Fadenkreuz
    if (hover >= 0) {
      const p = punkte[hover], px = x(p[0]), py = y(p[1]);
      g.strokeStyle = "rgba(255,255,255,.35)"; g.beginPath(); g.moveTo(px, T); g.lineTo(px, H - B); g.stroke();
      g.fillStyle = farbe; g.beginPath(); g.arc(px, py, 4.5, 0, Math.PI * 2); g.fill();
    }
  }
  function zeigeTip(ev) {
    if (!geo || punkte.length < 2) return;
    const cv = $("kf-chart"), r = cv.getBoundingClientRect();
    const mx = (ev.touches?.[0]?.clientX ?? ev.clientX) - r.left;
    let best = 0, bd = Infinity;
    punkte.forEach((p, i) => { const d = Math.abs(geo.x(p[0]) - mx); if (d < bd) { bd = d; best = i; } });
    zeichneChart(best);
    const p = punkte[best], tip = $("kf-tip");
    const ab = (p[1] / punkte[0][1] - 1) * 100;
    tip.innerHTML = `${esc(new Date(p[0]).toLocaleString("de-DE", zeitraum === "1T" || zeitraum === "1W" || zeitraum === "1M" ? { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" } : { day: "2-digit", month: "2-digit", year: "numeric" }))} · <b>${fmt(p[1])}</b> <span class="${kl(ab)}">${pz(ab)}</span>`;
    tip.style.left = `${Math.min(Math.max(geo.x(p[0]), 90), r.width - 90)}px`;
    tip.style.top = `${geo.y(p[1])}px`;
    tip.style.display = "block";
  }
  const cv = $("kf-chart");
  cv.addEventListener("pointermove", zeigeTip);
  cv.addEventListener("touchmove", zeigeTip, { passive: true });
  cv.addEventListener("pointerleave", () => { $("kf-tip").style.display = "none"; zeichneChart(); });
  window.addEventListener("resize", () => { if (!sheet.classList.contains("hidden")) zeichneChart(); });

  // ---------- Inhalt ----------
  function zeichneKopf() {
    const e = extra || {}, v = verlauf || {};
    const name = e.name || v.name || symbol;
    $("kf-name").textContent = name;
    const ring = $("kf-ring");
    const metall = { "GC=F": "Au", "SI=F": "Ag", "PL=F": "Pt", "PA=F": "Pd" }[symbol];
    ring.textContent = metall || (name.replace(/[^A-Za-zÄÖÜäöü0-9]/g, "").slice(0, 2).toUpperCase() || "€");
    ring.classList.toggle("anders", symbol !== "GC=F");
    const w = e.waehrung || v.waehrung || "";
    $("kf-sub").textContent = [GRUPPE[e.gruppe || v.gruppe] || "Markt", symbol, w && `in ${w}${e.einheit ? ` ${e.einheit}` : ""}`, v.quelle].filter(Boolean).join(" · ");
    const jetzt = e.jetzt ?? v.jetzt, ch = e.veraenderung ?? v.tag?.veraenderung;
    $("kf-kurs").textContent = jetzt == null ? "–" : `${fmt(jetzt, Math.abs(jetzt) >= 1000 ? 2 : undefined)} ${wsym(w)}`.trim();
    const chg = $("kf-chg");
    chg.className = kl(ch); chg.textContent = ch == null ? "" : `${pz(ch)} heute`;
  }
  function zeichneKacheln() {
    const a = verlauf?.analyse, z = verlauf?.verlauf;
    const k = [];
    if (z) { k.push(["HOCH (ZEITRAUM)", fmt(z.hoch)], ["TIEF (ZEITRAUM)", fmt(z.tief)]); }
    if (a) {
      k.push(["1 WOCHE", pz(a.veraenderung?.["1W"]), kl(a.veraenderung?.["1W"])], ["1 JAHR", pz(a.veraenderung?.["1J"]), kl(a.veraenderung?.["1J"])]);
      k.push(["TREND", a.trend === "aufwärts" ? "↗ aufwärts" : a.trend === "abwärts" ? "↘ abwärts" : "→ seitwärts", a.trend === "aufwärts" ? "pos" : a.trend === "abwärts" ? "neg" : ""]);
      if (a.rsi != null) k.push(["RSI 14", `${Math.round(a.rsi)}${a.rsi >= 70 ? " heiß" : a.rsi <= 30 ? " kalt" : ""}`]);
      if (a.schwankung != null) k.push(["SCHWANKUNG", `${Math.round(a.schwankung)} % ${a.schwankungStufe}`]);
    }
    let html = k.map(([l, w, c]) => `<div><small>${l}</small><b class="${c || ""}">${esc(w)}</b></div>`).join("");
    if (a) html += `<div title="Wo der Kurs in der 52-Wochen-Spanne liegt"><small>52 WOCHEN</small><b>${fmt(a.tief52)} – ${fmt(a.hoch52)}</b><span class="kf-spanne"></span><span class="kf-marke" style="left:calc(${Math.max(0, Math.min(100, a.lage52)).toFixed(1)}% - 1px)"></span></div>`;
    $("kf-kacheln").innerHTML = html;
  }
  function zeichneExtra() {
    const e = extra;
    const eu = $("kf-euro");
    if (e?.inEuro) {
      eu.hidden = false;
      eu.innerHTML = `<div><small>IN EURO JE UNZE (31,1 G)</small><b>${fmt(e.inEuro.unze, 2)} €</b></div><div><small>IN EURO JE GRAMM</small><b>${fmt(e.inEuro.gramm, 2)} €</b></div><div><small>IN EURO JE KILO</small><b>${fmt(Math.round(e.inEuro.kilo))} €</b></div><div><small>1 EURO =</small><b>${fmt(e.inEuro.eurusd, 4)} $</b></div>`;
    } else { eu.hidden = true; eu.innerHTML = ""; }
    $("kf-dazu").innerHTML = e?.dazu?.length ? e.dazu.map((d) => `<button type="button" data-sym="${esc(d.symbol)}"><span>${esc(d.name)}</span><small>${esc(d.warum || "")}</small><span class="r">${fmt(d.jetzt)} ${esc(wsym(d.waehrung))}<br><span class="${kl(d.veraenderung)}">${pz(d.veraenderung)}</span></span></button>`).join("") : `<div class="kf-status">${e ? "Nichts Passendes gefunden." : "Lade …"}</div>`;
    $("kf-wissen").innerHTML = e?.wissen?.length ? `<ul>${e.wissen.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>` : "";
    $("kf-news").innerHTML = e?.news?.length
      ? e.news.map((n) => `<a href="${esc(n.link)}" target="_blank" rel="noopener noreferrer">${esc(n.titel)}<small>${esc(n.quelle || "")}${n.zeit ? ` · ${esc(new Date(n.zeit).toLocaleString("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }))}` : ""}</small></a>`).join("")
      : `<div class="kf-status">${e ? "Gerade keine Schlagzeilen erreichbar." : "Lade …"}</div>`;
    if (e?.hinweis) $("kf-hinweis").textContent = e.hinweis;
  }
  $("kf-dazu").addEventListener("click", (e) => { const b = e.target.closest("[data-sym]"); if (b) open(b.dataset.sym); });

  async function ladeWahl() {
    if ($("kf-wahl").options.length) { $("kf-wahl").value = symbol; return; }
    try {
      const k = await json("/api/marktplus/katalog");
      $("kf-wahl").innerHTML = Object.entries(k.gruppen || {}).map(([g, t]) => `<optgroup label="${esc(t)}">${(k.maerkte || []).filter((m) => m.gruppe === g).map((m) => `<option value="${esc(m.symbol)}">${esc(m.name)}</option>`).join("")}</optgroup>`).join("");
      $("kf-wahl").value = symbol;
    } catch { /* ohne Auswahl geht es auch */ }
  }
  $("kf-wahl").addEventListener("change", (e) => open(e.target.value));

  async function ladeVerlauf() {
    const nr = ++anfrage;
    zeichneZeiten();
    $("kf-status").textContent = "Lade Verlauf …";
    try {
      const d = await json(`/api/marktplus/markt?symbol=${encodeURIComponent(symbol)}&zeitraum=${zeitraum}`);
      if (nr !== anfrage) return;
      verlauf = d;
      punkte = (d.verlauf?.punkte || []).map((p) => [p[0], p[4]]);
      $("kf-status").textContent = d.verlauf?.veraltet ? "Ältere Kurse – die Quelle antwortet gerade nicht." : "";
      zeichneZeiten(); zeichneKopf(); zeichneKacheln();
      requestAnimationFrame(() => zeichneChart());
    } catch (err) {
      if (nr !== anfrage) return;
      punkte = []; zeichneChart();
      $("kf-status").textContent = err.message;
    }
  }
  async function ladeExtra() {
    const sym = symbol;
    try {
      const d = await json(`/api/kursfenster?symbol=${encodeURIComponent(sym)}`);
      if (sym !== symbol) return;
      extra = d; zeichneKopf(); zeichneExtra();
    } catch (err) {
      if (sym !== symbol) return;
      extra = { dazu: [], wissen: [], news: [] }; zeichneExtra();
    }
  }
  $("kf-prognose").addEventListener("click", async () => {
    const ziel = $("kf-prog");
    ziel.textContent = "Rechne 500 mögliche Verläufe …";
    try {
      const d = await json(`/api/marktplus/markt?symbol=${encodeURIComponent(symbol)}&zeitraum=${zeitraum}&prognose=20`);
      ziel.textContent = d.prognose?.ok ? d.prognose.text : "Für eine Prognose fehlen gerade Daten.";
    } catch (err) { ziel.textContent = err.message; }
  });

  /** „GC=F“, „Gold“ oder leer (dann Gold bzw. der zuletzt gezeigte Markt). */
  async function open(arg = "") {
    const s = String(arg || "").split("|")[0].trim();
    let neu = s || symbol;
    if (s && !/[=^.\-]|^[A-Z0-9]{1,6}$/.test(s)) {
      try { const d = await json(`/api/kursfenster?name=${encodeURIComponent(s)}`); neu = d.symbol; extra = d; } catch { neu = symbol; }
    } else if (neu !== symbol || !extra) extra = null;
    if (neu !== symbol) { verlauf = null; punkte = []; }
    symbol = neu;
    $("kf-prog").textContent = "";
    sheet.classList.remove("hidden");
    zeichneKopf(); zeichneExtra(); ladeWahl();
    ladeVerlauf();
    if (!extra || extra.symbol !== symbol) ladeExtra();
    if (String(arg).includes("|prognose")) $("kf-prognose").click();
  }
  window.FridayKurs = { open, close, zustand: () => ({ symbol, zeitraum, punkte: punkte.length, offen: !sheet.classList.contains("hidden") }) };
})();
