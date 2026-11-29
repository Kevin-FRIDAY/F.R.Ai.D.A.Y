// Friday Markt-Radar: live Revolut-X status, budget controls and trade history.
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const { api, escapeHtml } = window.Friday;
  const box = $("markt");
  if (!box) return;

  const euro = (v) => Number(v || 0).toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const qty = (v) => Number(v || 0).toLocaleString("de-DE", { maximumFractionDigits: 8 });
  const lines = { "BTC-EUR": [], "ETH-EUR": [] };
  let poll = null, busy = false;

  function chart() {
    const cv = $("markt-live-chart"), dpr = window.devicePixelRatio || 1;
    const W = cv.clientWidth || 600, H = cv.clientHeight || 170;
    cv.width = W * dpr; cv.height = H * dpr;
    const g = cv.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const colors = { "BTC-EUR": "#ff9a36", "ETH-EUR": "#6da9ff" };
    for (const [symbol, points] of Object.entries(lines)) {
      if (points.length < 2) continue;
      const vals = points.map((p) => p.mid), low = Math.min(...vals), high = Math.max(...vals), span = high - low || high * 0.001;
      const top = symbol === "BTC-EUR" ? 22 : 98, height = 48;
      g.strokeStyle = colors[symbol]; g.lineWidth = 2; g.beginPath();
      vals.forEach((v, i) => { const x = 12 + i * (W - 24) / (vals.length - 1), y = top + height - (v - low) / span * height; if (!i) g.moveTo(x, y); else g.lineTo(x, y); }); g.stroke();
      g.fillStyle = colors[symbol]; g.font = "11px ui-monospace,Menlo,monospace";
      g.fillText(`${symbol} · ${euro(vals.at(-1))} €`, 12, top - 5);
    }
    if (!Object.values(lines).some((x) => x.length > 1)) { g.fillStyle = "rgba(255,255,255,.5)"; g.font = "12px ui-monospace,Menlo,monospace"; g.fillText("Live-Kursverlauf wird aufgebaut …", 12, 24); }
  }

  function renderQuotes(quotes) {
    const list = $("markt-live-quotes");
    if (!quotes?.length) { list.innerHTML = '<div class="muted">Kursdaten vorübergehend nicht verfügbar.</div>'; return; }
    list.innerHTML = quotes.map((q) => {
      const sym = String(q.symbol || ""), last = Number(q.mid || 0);
      if (lines[sym] && last > 0) { lines[sym].push({ at: Date.now(), mid: last }); lines[sym] = lines[sym].slice(-120); }
      return `<article class="markt-quote"><span>${escapeHtml(sym.replace("-EUR", ""))}<small> / EUR · 24 Std. ${Number(q.change24h || 0) >= 0 ? "+" : ""}${Number(q.change24h || 0).toLocaleString("de-DE", { maximumFractionDigits: 2 })} %</small></span><b>${euro(last)} €</b></article>`;
    }).join("");
  }

  function render(b) {
    const active = Boolean(b.an), pending = b.pending;
    const state = $("markt-live-state"); state.textContent = active ? "● HANDEL LÄUFT" : pending ? "! AUFTRAG PRÜFEN" : "○ PAUSIERT";
    state.className = `markt-live-state ${active ? "on" : pending ? "warn" : ""}`;
    $("markt-budget").value = b.budget;
    $("markt-verlust").value = b.verlustLimit;
    $("markt-verlust").max = b.budget;
    const q = (b.kurse || []).find((x) => x.symbol === b.position?.symbol);
    const marketValue = b.position ? Number(b.position.menge) * Number(q?.bid || q?.mid || b.position.einstieg) : 0;
    const equity = Number(b.einsatz || 0) + marketValue;
    const pnl = b.startKapital ? equity - Number(b.startKapital) : 0;
    $("markt-live-stats").innerHTML = `
      <div><small>BUDGET</small><b>${euro(b.budget)} €</b></div>
      <div><small>OFFENE POSITION</small><b>${euro(marketValue)} €</b></div>
      <div><small>FREI VERFÜGBAR</small><b>${euro(b.einsatz)} €</b></div>
      <div><small>ERGEBNIS SEIT START</small><b class="${pnl >= 0 ? "pos" : "neg"}">${pnl >= 0 ? "+" : "−"}${euro(Math.abs(pnl))} €</b></div>`;
    renderQuotes(b.kurse || []); chart();
    $("markt-live-position").innerHTML = pending
      ? `<div class="markt-live-pos-head"><b>AUFTRAG MUSS GEPRÜFT WERDEN</b><span>${escapeHtml(b.meldung || "Kein automatischer Neuversuch. Prüfe den Auftrag in Revolut X.")}</span><span>${escapeHtml(pending.side || "")} · ${escapeHtml(pending.symbol || "")} · ${new Date(pending.seit || Date.now()).toLocaleString("de-DE")}</span></div>`
      : b.position
        ? `<div class="markt-live-pos-head"><b>OFFENE POSITION · ${escapeHtml(b.position.symbol)}</b><span>${escapeHtml(b.meldung || "")}</span></div><div class="markt-live-pos-grid"><span>Menge</span><b>${qty(b.position.menge)} ${escapeHtml(String(b.position.symbol).split("-")[0])}</b><span>Einstieg</span><b>${euro(b.position.einstieg)} €</b><span>Verkaufskurs</span><b>${q ? euro(q.bid) + " €" : "Kurs lädt …"}</b><span>Aktueller Wert</span><b>${euro(marketValue)} €</b><span>Seit</span><b>${new Date(b.position.seit || Date.now()).toLocaleString("de-DE")}</b></div>`
        : `<div class="markt-live-pos-head"><b>KEINE OFFENE POSITION</b><span>${escapeHtml(b.meldung || "Friday wartet auf ein Handelssignal.")}</span></div>`;
    $("markt-live-message").textContent = pending
      ? "Auftrag in Revolut X prüfen. Friday versucht ihn nicht erneut."
      : (b.meldung || (active ? "Friday beobachtet den Markt." : "Autohandel pausiert."));
    $("markt-start").disabled = active || Boolean(pending);
    $("markt-stop").disabled = !active && !pending;
    const trades = b.trades || [];
    $("markt-live-count").textContent = `${trades.length} Einträge`;
    $("markt-live-log").innerHTML = trades.length ? trades.map((t) => {
      const date = new Date(t.zeit).toLocaleString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" });
      return `<article class="markt-live-trade ${t.art === "Kauf" ? "buy" : "sell"}"><div class="markt-live-trade-top"><b>${t.art === "Kauf" ? "▲ KAUF" : "▼ VERKAUF"} · ${escapeHtml(t.symbol || "")}</b><time>${date}</time></div><div class="markt-live-trade-data"><span>${qty(t.menge)} ${escapeHtml(String(t.symbol || "").split("-")[0])}</span><span>${euro(t.preis)} €/Stk.</span><b>${euro(t.betrag)} € · ${escapeHtml(t.status || "")}</b></div><div class="markt-live-trade-note">${escapeHtml(t.grund || "")}${t.pnl != null ? ` · Ergebnis ${t.pnl >= 0 ? "+" : "−"}${euro(Math.abs(Number(t.pnl)))} €` : ""}</div></article>`;
    }).join("") : '<div class="muted">Noch keine ausgeführten Aufträge.</div>';
  }

  async function refresh() {
    try {
      const r = await api("/api/revolut-x/bot");
      if (!r.ok) throw Error("Revolut-X-Handel ist nicht erreichbar.");
      render(await r.json());
    } catch (e) {
      $("markt-live-state").textContent = "NICHT VERBUNDEN";
      $("markt-live-message").textContent = e.message || "Status konnte nicht geladen werden.";
    }
  }

  async function send(path, body) {
    const r = await api(path, { method: "POST", body: JSON.stringify(body || {}) });
    const data = await r.json();
    if (!r.ok || data.ok === false) throw Error(data.error || "Aktion konnte nicht ausgeführt werden.");
    return data;
  }

  async function busyAction(button, action) {
    if (busy) return;
    busy = true; button.disabled = true;
    try { await action(); await refresh(); }
    catch (e) { $("markt-live-message").textContent = `⚠ ${e.message}`; }
    finally { busy = false; await refresh(); }
  }

  $("markt-budget").addEventListener("input", () => { $("markt-verlust").max = String(Math.max(1, Number($("markt-budget").value) || 1)); });
  $("markt-budget-save").addEventListener("click", (e) => busyAction(e.currentTarget, async () => {
    await send("/api/revolut-x/bot/einstellen", { budget: $("markt-budget").value, verlustLimit: $("markt-verlust").value });
    $("markt-live-message").textContent = "Budget und Verluststopp gespeichert.";
  }));
  $("markt-start").addEventListener("click", (e) => busyAction(e.currentTarget, async () => {
    await send("/api/revolut-x/bot/einstellen", { budget: $("markt-budget").value, verlustLimit: $("markt-verlust").value });
    await send("/api/revolut-x/bot/start");
    $("markt-live-message").textContent = "Autohandel gestartet. Friday wartet auf ein bestätigtes Signal.";
  }));
  $("markt-stop").addEventListener("click", (e) => busyAction(e.currentTarget, async () => {
    await send("/api/revolut-x/bot/stop");
    $("markt-live-message").textContent = "Not-Stopp gesetzt. Es werden keine neuen Aufträge gestartet.";
  }));

  function open() {
    box.classList.remove("hidden"); clearInterval(poll); refresh();
    poll = setInterval(() => { if (!box.classList.contains("hidden")) refresh(); }, 15000);
  }
  function close() { box.classList.add("hidden"); clearInterval(poll); }
  $("markt-open")?.addEventListener("click", open);
  $("markt-x")?.addEventListener("click", close);
  window.addEventListener("resize", () => { if (!box.classList.contains("hidden")) chart(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !box.classList.contains("hidden")) close(); });
})();
