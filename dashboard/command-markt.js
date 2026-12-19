// Design „Command Center“ (v7.4.0): Reiter „Märkte“ im Fenster Markt & Trading – Aufbau wie auf Kevins Vorlagebild:
//   Watchlist links · großer Kerzen-Chart in der Mitte · „Friday – Analyst“ rechts ·
//   darunter Marktstimmung, Kennzahlen, Bewegungen · ganz unten der Marktüberblick (Aktien, Krypto, Devisen, Gold, Indizes).
// Nur echte Daten aus den vorhandenen Markt-Endpunkten (/api/marktplus/uebersicht/:gruppe, /api/marktplus/markt).
// Die Analyse ist Fridays nüchterne Rechnung (Trend, RSI, Schwankung, 52-Wochen-Spanne) – keine Kauf-/Verkaufstipps,
// keine erfundenen Trade-Ideen, kein Depot-Wert. Der Handel selbst bleibt in den anderen Reitern, wie er ist.
// Nur in diesem Design sichtbar; beim Öffnen des Markt-Fensters ist „Märkte“ der erste Reiter.
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const aktiv = () => document.documentElement.dataset.design === "command";
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const api = async (p) => { const f = window.Friday?.api; if (!f) throw new Error("noch nicht angemeldet"); const r = await f(p); return r.json(); };
  const zahl = (v, st) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return "–";
    const s = st ?? (Math.abs(n) >= 1000 ? 2 : Math.abs(n) >= 10 ? 2 : 4);
    return n.toLocaleString("de-DE", { minimumFractionDigits: s, maximumFractionDigits: s });
  };
  const pz = (v) => { const n = Number(v); return Number.isFinite(n) ? `${n >= 0 ? "+" : ""}${zahl(n, 2)} %` : "–"; };
  const kl = (v) => (!Number.isFinite(Number(v)) ? "" : Number(v) >= 0 ? "plus" : "minus");

  const GRUPPEN = [["aktien", "Aktien"], ["krypto", "Krypto"], ["devisen", "Forex"], ["rohstoffe", "Rohstoffe"], ["indizes", "Indizes"]];
  const ZR = [["1T", "1T"], ["1W", "1W"], ["1M", "1M"], ["3M", "3M"], ["1J", "1J"]];
  let gebaut = false, daten = {}, symbol = "^GDAXI", zeitraum = "1M", letzteMarkt = null, timer = null;

  function bauen() {
    if (gebaut) return;
    const box = $("markt");
    const tabs = box?.querySelector(".mx-tabs"), body = box?.querySelector(".mx-body");
    if (!tabs || !body) return;
    gebaut = true;
    const tab = document.createElement("button");
    tab.type = "button"; tab.dataset.marktTab = "ccm"; tab.className = "cc-nur ccm-tab"; tab.setAttribute("role", "tab");
    tab.textContent = "Märkte";
    tabs.prepend(tab);
    const pane = document.createElement("section");
    pane.className = "mx-pane ccm"; pane.dataset.marktPane = "ccm";
    pane.innerHTML = `
      <div class="ccm-raster">
        <article class="ccm-karte ccm-watch"><h3>★ Watchlist</h3><table id="ccm-watch"><tr><td class="ccm-leer">Lade Kurse …</td></tr></table></article>
        <article class="ccm-karte ccm-chart">
          <div class="ccm-chart-kopf"><b id="ccm-sym">DAX</b><span id="ccm-kurs"></span><span id="ccm-tag"></span>
            <div class="ccm-zr" id="ccm-zr">${ZR.map(([k, t]) => `<button type="button" data-zr="${k}"${k === zeitraum ? ' class="an"' : ""}>${t}</button>`).join("")}</div></div>
          <div class="ccm-chart-box"><canvas id="ccm-canvas" aria-label="Kursverlauf"></canvas><p id="ccm-chart-leer" class="ccm-leer"></p></div>
          <div class="ccm-legende" id="ccm-legende"></div>
        </article>
        <aside class="ccm-karte ccm-analyst">
          <div class="ccm-an-kopf"><span class="ccm-stern">✦</span><div><b>Friday – Analyst</b><small>Marktlage und Einschätzung</small></div><span class="ccm-live" title="Kurse von Yahoo Finance / Binance"><i></i>Live</span><button type="button" class="ccm-gross-btn" id="ccm-gross-btn" title="Groß / alles zeigen">⤢</button></div>
          <div id="ccm-analyse"><p class="ccm-leer">Lade Analyse …</p></div>
          <button type="button" class="ccm-vorlesen" id="ccm-vorlesen">🔊 Vorlesen lassen</button>
          <small class="ccm-hinweis">Fridays Rechnung aus den Kursen, keine Anlageberatung.</small>
        </aside>
        <article class="ccm-karte ccm-stimmung"><h3>Marktstimmung</h3><div id="ccm-stimmung"><p class="ccm-leer">Lade …</p></div></article>
        <article class="ccm-karte ccm-kennz"><h3>Kennzahlen</h3><div id="ccm-kennz"><p class="ccm-leer">Lade …</p></div></article>
        <article class="ccm-karte ccm-beweg"><h3>Bewegungen heute</h3><div id="ccm-beweg"><p class="ccm-leer">Lade …</p></div></article>
        <article class="ccm-karte ccm-ueber"><h3>Marktüberblick <small>wichtige Anlageklassen</small></h3><div class="ccm-kacheln" id="ccm-ueber"></div></article>
      </div>`;
    body.prepend(pane);
    // Kevin (19.12. abends): Analyst „größer, dass es über das Bild geht, den Rest ausblenden“ → Standard groß
    // (einmalig per Merker friday_cc_markt_gross_neu); ⤢ schaltet zwischen groß und allen Kästen um.
    if (localStorage.getItem("friday_cc_markt_gross_neu") !== "1") {
      localStorage.setItem("friday_cc_markt_gross", "an");
      localStorage.setItem("friday_cc_markt_gross_neu", "1");
    }
    const raster = pane.querySelector(".ccm-raster");
    raster.classList.toggle("ccm-gross", localStorage.getItem("friday_cc_markt_gross") !== "aus");
    $("ccm-gross-btn").addEventListener("click", () => {
      const gross = raster.classList.toggle("ccm-gross");
      localStorage.setItem("friday_cc_markt_gross", gross ? "an" : "aus");
      if (!gross) setTimeout(chartMalen, 0);
    });
    tab.addEventListener("click", () => zeige());
    pane.addEventListener("click", (e) => {
      const z = e.target.closest("[data-zr]");
      if (z) { zeitraum = z.dataset.zr; pane.querySelectorAll("[data-zr]").forEach((b) => b.classList.toggle("an", b === z)); chartLaden(); return; }
      const s = e.target.closest("[data-sym]");
      if (s) { symbol = s.dataset.sym; watchMalen(); chartLaden(); }
    });
    $("ccm-vorlesen").addEventListener("click", () => {
      const t = letzteMarkt?.analyse?.text;
      if (t) { try { window.Friday?.say?.(t)?.catch?.(() => {}); } catch { /* Stimme optional */ } }
    });
    window.addEventListener("resize", () => { if (sichtbar()) chartMalen(); });
  }

  const sichtbar = () => aktiv() && !$("markt")?.classList.contains("hidden") && document.querySelector('[data-markt-pane="ccm"]')?.classList.contains("on");

  function zeige() {
    const box = $("markt");
    box.querySelectorAll("[data-markt-tab]").forEach((b) => { const on = b.dataset.marktTab === "ccm"; b.classList.toggle("on", on); b.setAttribute("aria-selected", on); });
    box.querySelectorAll("[data-markt-pane]").forEach((p) => p.classList.toggle("on", p.dataset.marktPane === "ccm"));
    laden();
  }

  // ---------- Daten ----------
  async function laden() {
    clearTimeout(timer);
    if (!sichtbar()) return;
    const listen = await Promise.all(GRUPPEN.map(([g]) => api(`/api/marktplus/uebersicht/${g}`).catch(() => null)));
    daten = Object.fromEntries(GRUPPEN.map(([g], i) => [g, (listen[i]?.maerkte || []).filter(Boolean)]));
    watchMalen(); stimmung(); bewegungen(); ueberblick();
    await chartLaden();
    timer = setTimeout(laden, 120000);
  }
  const watchliste = () => [...(daten.indizes || []).slice(0, 3), ...(daten.aktien || []).slice(0, 4), ...(daten.krypto || []).slice(0, 2), ...(daten.devisen || []).slice(0, 1), ...(daten.rohstoffe || []).slice(0, 1)];

  function watchMalen() {
    const t = $("ccm-watch");
    const liste = watchliste().filter((m) => m.jetzt != null);
    if (!liste.length) { t.innerHTML = '<tr><td class="ccm-leer">Kurse gerade nicht erreichbar</td></tr>'; return; }
    if (!liste.some((m) => m.symbol === symbol)) symbol = liste[0].symbol;
    t.innerHTML = `<tr class="ccm-th"><th>Symbol</th><th>Kurs</th><th>Heute</th></tr>` + liste.map((m) => `<tr data-sym="${esc(m.symbol)}" class="${m.symbol === symbol ? "an" : ""}">
      <td><i class="ccm-st">${m.symbol === symbol ? "★" : "☆"}</i>${esc(m.name)}</td><td>${esc(zahl(m.jetzt))}</td><td class="${kl(m.veraenderung)}">${esc(pz(m.veraenderung))}</td></tr>`).join("");
  }

  function stimmung() {
    const alle = Object.values(daten).flat().filter((m) => Number.isFinite(Number(m.veraenderung)));
    const box = $("ccm-stimmung");
    if (!alle.length) { box.innerHTML = '<p class="ccm-leer">Keine Kurse</p>'; return; }
    const hoch = alle.filter((m) => m.veraenderung > 0).length;
    const wert = Math.round((hoch / alle.length) * 100);
    const wort = wert >= 60 ? "Bullisch" : wert <= 40 ? "Bärisch" : "Neutral";
    const winkel = Math.PI * (1 - wert / 100);
    const x = 60 + 46 * Math.cos(winkel), y = 60 - 46 * Math.sin(winkel);
    box.innerHTML = `<div class="ccm-gauge"><svg viewBox="0 0 120 70" aria-hidden="true"><defs><linearGradient id="ccmG" x1="0" x2="1"><stop offset="0" stop-color="#ff4747"/><stop offset=".5" stop-color="#f5a623"/><stop offset="1" stop-color="#35e07a"/></linearGradient></defs>
      <path d="M14 60 A46 46 0 0 1 106 60" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="10" stroke-linecap="round"/>
      <path d="M14 60 A46 46 0 0 1 106 60" fill="none" stroke="url(#ccmG)" stroke-width="10" stroke-linecap="round" stroke-dasharray="${(Math.PI * 46 * wert / 100).toFixed(1)} 400"/>
      <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5" fill="#fff"/></svg><b>${wert}</b><span>${wort}</span></div>
      <ul class="ccm-mini"><li><span>Steigend</span><b class="plus">${hoch}</b></li><li><span>Fallend</span><b class="minus">${alle.length - hoch}</b></li><li><span>Märkte</span><b>${alle.length}</b></li></ul>`;
  }

  function bewegungen() {
    const alle = Object.values(daten).flat().filter((m) => Number.isFinite(Number(m.veraenderung)));
    const box = $("ccm-beweg");
    if (!alle.length) { box.innerHTML = '<p class="ccm-leer">Keine Kurse</p>'; return; }
    const s = alle.slice().sort((a, b) => b.veraenderung - a.veraenderung);
    const zeile = (m) => `<li data-sym="${esc(m.symbol)}"><i class="ccm-p ${kl(m.veraenderung)}"></i><span>${esc(m.name)}</span><b class="${kl(m.veraenderung)}">${esc(pz(m.veraenderung))}</b></li>`;
    box.innerHTML = `<ul class="ccm-liste">${[...s.slice(0, 3), ...s.slice(-2).reverse()].map(zeile).join("")}</ul>`;
  }

  function spark(werte, w = 90, h = 30) {
    const v = (werte || []).filter((x) => Number.isFinite(x));
    if (v.length < 2) return "";
    const lo = Math.min(...v), hi = Math.max(...v), sp = hi - lo || 1;
    const pts = v.map((x, i) => `${((i / (v.length - 1)) * w).toFixed(1)},${(h - 2 - ((x - lo) / sp) * (h - 4)).toFixed(1)}`).join(" ");
    const auf = v.at(-1) >= v[0];
    return `<svg viewBox="0 0 ${w} ${h}" class="ccm-spark ${auf ? "plus" : "minus"}" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>`;
  }

  function ueberblick() {
    const box = $("ccm-ueber");
    const wahl = { aktien: "^GSPC", krypto: "BTC-USD", devisen: "EURUSD=X", rohstoffe: "GC=F", indizes: "^GDAXI" };
    box.innerHTML = GRUPPEN.map(([g, titel]) => {
      const liste = g === "aktien" ? [...(daten.indizes || []), ...(daten.aktien || [])] : daten[g] || [];
      const m = liste.find((x) => x.symbol === wahl[g] && x.jetzt != null) || (daten[g] || []).find((x) => x.jetzt != null);
      if (!m) return `<div class="ccm-kachel"><h4>${esc(titel)}</h4><p class="ccm-leer">nicht erreichbar</p></div>`;
      return `<button type="button" class="ccm-kachel" data-sym="${esc(m.symbol)}"><h4>${esc(titel)}</h4><small>${esc(m.name)}</small><b>${esc(zahl(m.jetzt))}</b><em class="${kl(m.veraenderung)}">${esc(pz(m.veraenderung))}</em>${spark(m.spark)}</button>`;
    }).join("");
  }

  async function chartLaden() {
    const nr = (chartLaden.nr = (chartLaden.nr || 0) + 1);
    const d = await api(`/api/marktplus/markt?symbol=${encodeURIComponent(symbol)}&zeitraum=${zeitraum}`).catch(() => null);
    if (nr !== chartLaden.nr) return;
    letzteMarkt = d?.ok ? d : null;
    $("ccm-sym").textContent = d?.name || watchliste().find((m) => m.symbol === symbol)?.name || symbol;
    $("ccm-kurs").textContent = d?.ok ? zahl(d.jetzt) : "";
    const t = $("ccm-tag");
    t.textContent = d?.tag ? pz(d.tag.veraenderung) : ""; t.className = kl(d?.tag?.veraenderung);
    chartMalen(); analyst(); kennzahlen();
  }

  function sma(werte, n) { return werte.map((_, i) => (i + 1 < n ? null : werte.slice(i + 1 - n, i + 1).reduce((a, b) => a + b, 0) / n)); }

  function chartMalen() {
    const cv = $("ccm-canvas"), leer = $("ccm-chart-leer");
    const p = letzteMarkt?.verlauf?.punkte || [];
    const g = cv.getContext("2d");
    const px = Math.min(window.devicePixelRatio || 1, 2);
    const W = cv.clientWidth || 600, H = cv.clientHeight || 260;
    cv.width = W * px; cv.height = H * px;
    g.setTransform(px, 0, 0, px, 0, 0); g.clearRect(0, 0, W, H);
    if (p.length < 2) { leer.textContent = letzteMarkt ? "Zu wenige Kurse für diesen Zeitraum" : "Kurse gerade nicht erreichbar"; $("ccm-legende").innerHTML = ""; return; }
    leer.textContent = "";
    const kerzen = p.slice(-120);
    const rechts = 64, volH = H * 0.16, chartH = H - volH - 18;
    const hi = Math.max(...kerzen.map((k) => k[2])), lo = Math.min(...kerzen.map((k) => k[3])), sp = hi - lo || 1;
    const y = (v) => 6 + (1 - (v - lo) / sp) * (chartH - 12);
    const bw = (W - rechts) / kerzen.length;
    // Raster + Achse
    g.strokeStyle = "rgba(255,255,255,.05)"; g.fillStyle = "rgba(236,222,208,.55)"; g.font = "11px -apple-system, system-ui, sans-serif"; g.textAlign = "left";
    for (let i = 0; i <= 4; i++) { const v = lo + (sp * i) / 4, yy = y(v); g.beginPath(); g.moveTo(0, yy); g.lineTo(W - rechts, yy); g.stroke(); g.fillText(zahl(v), W - rechts + 6, yy + 4); }
    // Volumen
    const vmax = Math.max(...kerzen.map((k) => k[5] || 0)) || 1;
    kerzen.forEach((k, i) => {
      const auf = k[4] >= k[1];
      g.fillStyle = auf ? "rgba(53,224,122,.28)" : "rgba(255,71,71,.28)";
      const vh = ((k[5] || 0) / vmax) * volH;
      g.fillRect(i * bw + bw * 0.15, H - 14 - vh, Math.max(1, bw * 0.7), vh);
    });
    // Kerzen
    kerzen.forEach((k, i) => {
      const auf = k[4] >= k[1], x = i * bw + bw / 2;
      g.strokeStyle = g.fillStyle = auf ? "#35e07a" : "#ff4747";
      g.beginPath(); g.moveTo(x, y(k[2])); g.lineTo(x, y(k[3])); g.stroke();
      const o = y(k[1]), c = y(k[4]);
      g.fillRect(x - Math.max(1, bw * 0.32), Math.min(o, c), Math.max(1.5, bw * 0.64), Math.max(1, Math.abs(c - o)));
    });
    // Durchschnitt (20) in Orange + Leuchtband
    const s20 = sma(kerzen.map((k) => k[4]), 20);
    g.strokeStyle = "rgba(255,138,30,.95)"; g.lineWidth = 1.6; g.shadowColor = "rgba(255,122,18,.8)"; g.shadowBlur = 8; g.beginPath();
    let start = false;
    s20.forEach((v, i) => { if (v == null) return; const x = i * bw + bw / 2; if (!start) { g.moveTo(x, y(v)); start = true; } else g.lineTo(x, y(v)); });
    g.stroke(); g.shadowBlur = 0; g.lineWidth = 1;
    // Letzter Kurs
    const letzt = kerzen.at(-1)[4], ly = y(letzt);
    g.setLineDash([3, 3]); g.strokeStyle = "rgba(53,224,122,.7)"; g.beginPath(); g.moveTo(0, ly); g.lineTo(W - rechts, ly); g.stroke(); g.setLineDash([]);
    g.fillStyle = "#1fb85e"; g.fillRect(W - rechts + 2, ly - 9, rechts - 4, 18); g.fillStyle = "#fff"; g.fillText(zahl(letzt), W - rechts + 6, ly + 4);
    // Datum unten
    g.fillStyle = "rgba(236,222,208,.5)"; g.textAlign = "center";
    const fmt = (t) => new Date(t).toLocaleDateString("de-DE", zeitraum === "1T" ? { hour: "2-digit", minute: "2-digit" } : { day: "2-digit", month: "short" });
    for (let i = 0; i < 5; i++) { const k = kerzen[Math.round((i / 4) * (kerzen.length - 1))]; g.fillText(fmt(k[0]), Math.min(W - rechts - 24, Math.max(24, (i / 4) * (W - rechts))), H - 2); }
    const a = letzteMarkt.analyse;
    $("ccm-legende").innerHTML = `<span><i style="background:#ff8a1e"></i>Ø 20</span>${a?.sma?.s50 ? `<span>Ø 50 (Tag): ${esc(zahl(a.sma.s50))}</span>` : ""}${a?.sma?.s200 ? `<span>Ø 200 (Tag): ${esc(zahl(a.sma.s200))}</span>` : ""}<span>Quelle: ${esc(letzteMarkt.quelle || "")}</span>`;
  }

  function analyst() {
    const box = $("ccm-analyse");
    const a = letzteMarkt?.analyse;
    if (!a) { box.innerHTML = '<p class="ccm-leer">Für diesen Markt gibt es gerade keine Analyse.</p>'; return; }
    const zeit = new Date().toLocaleString("de-DE", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
    const trendKl = a.trend === "aufwärts" ? "plus" : a.trend === "abwärts" ? "minus" : "";
    box.innerHTML = `<section class="ccm-an-block"><h4>Marktübersicht <small>(${esc(zeit)})</small></h4>${a.saetze.slice(0, 2).map((s) => `<p>${esc(s)}</p>`).join("")}</section>
      <section class="ccm-an-block"><h4>Technisches Bild</h4><ul>
        <li><span>Trend</span><b class="${trendKl}">${esc(a.trend)}</b></li>
        <li><span>RSI (14)</span><b>${a.rsi != null ? esc(Math.round(a.rsi)) : "–"}</b></li>
        <li><span>Schwankung</span><b>${esc(a.schwankungStufe || "–")}</b></li>
        <li><span>52-Wochen-Lage</span><b>${esc(Math.round(a.lage52))} %</b></li></ul></section>
      <section class="ccm-an-block ccm-fazit"><h4>💡 Fazit</h4><p>${esc(a.saetze.slice(2).join(" ") || a.trendText)}</p></section>`;
  }

  function kennzahlen() {
    const box = $("ccm-kennz");
    const a = letzteMarkt?.analyse;
    if (!a) { box.innerHTML = '<p class="ccm-leer">Keine Kennzahlen</p>'; return; }
    const v = a.veraenderung || {};
    box.innerHTML = `<ul class="ccm-liste">${[["1 Woche", v["1W"]], ["1 Monat", v["1M"]], ["3 Monate", v["3M"]], ["1 Jahr", v["1J"]], ["Max. Rückgang", a.maxRueckgang]]
      .map(([n, x]) => `<li><i class="ccm-p ${kl(x)}"></i><span>${n}</span><b class="${kl(x)}">${esc(pz(x))}</b></li>`).join("")}</ul>`;
  }

  function start() {
    const box = $("markt");
    if (!box) return;
    if (aktiv()) bauen();
    let warOffen = false;
    new MutationObserver(() => {
      const offen = !box.classList.contains("hidden");
      if (offen && !warOffen && aktiv()) { bauen(); zeige(); }
      if (!offen) clearTimeout(timer);
      warOffen = offen;
    }).observe(box, { attributes: true, attributeFilter: ["class"] });
    new MutationObserver(() => {
      if (aktiv()) bauen();
      else if (document.querySelector('[data-markt-pane="ccm"]')?.classList.contains("on")) document.querySelector('#markt [data-markt-tab="uebersicht"]')?.click();
    }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-design"] });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
  else start();
})();
