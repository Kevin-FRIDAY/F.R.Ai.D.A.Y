// Friday Markt-Radar: real Revolut-X account balance, trade limits and order history.
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const { api, escapeHtml } = window.Friday;
  const box = $("markt");
  if (!box) return;

  const euro = (v) => Number(v || 0).toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const qty = (v) => Number(v || 0).toLocaleString("de-DE", { maximumFractionDigits: 8 });
  const lines = Object.create(null);
  let poll = null, busy = false, lastAnalysis = [];

  function chart(analysis = []) {
    const cv = $("markt-live-chart"), dpr = window.devicePixelRatio || 1;
    const W = cv.clientWidth || 600, H = cv.clientHeight || 170;
    cv.width = W * dpr; cv.height = H * dpr;
    const g = cv.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const rows = analysis.filter((x) => lines[x.symbol]?.length > 1).sort((a, b) => Number(b.eligible) - Number(a.eligible) || Number(b.score || -Infinity) - Number(a.score || -Infinity)).slice(0, 2);
    const colors = ["#ff9a36", "#6da9ff"];
    for (const [i, item] of rows.entries()) {
      const symbol = item.symbol, points = lines[symbol];
      if (points.length < 2) continue;
      const vals = points.map((p) => p.mid), low = Math.min(...vals), high = Math.max(...vals), span = high - low || high * 0.001;
      const top = i === 0 ? 22 : 98, height = 48;
      g.strokeStyle = colors[i]; g.lineWidth = 2; g.beginPath();
      vals.forEach((v, i) => { const x = 12 + i * (W - 24) / (vals.length - 1), y = top + height - (v - low) / span * height; if (!i) g.moveTo(x, y); else g.lineTo(x, y); }); g.stroke();
      g.fillStyle = colors[i]; g.font = "11px ui-monospace,Menlo,monospace";
      g.fillText(`${symbol} · ${euro(vals.at(-1))} €`, 12, top - 5);
    }
    if (!rows.length) { g.fillStyle = "rgba(255,255,255,.5)"; g.font = "12px ui-monospace,Menlo,monospace"; g.fillText("Live-Kursverlauf wird aufgebaut …", 12, 24); }
  }

  function renderQuotes(quotes, analysis) {
    const list = $("markt-live-quotes");
    if (!quotes?.length) { list.innerHTML = '<div class="muted">Kursdaten vorübergehend nicht verfügbar.</div>'; return; }
    const bySymbol = new Map((analysis || []).map((x) => [x.symbol, x]));
    list.innerHTML = quotes.map((q) => {
      const sym = String(q.symbol || ""), last = Number(q.mid || 0);
      if (last > 0) { lines[sym] ||= []; lines[sym].push({ at: Date.now(), mid: last }); lines[sym] = lines[sym].slice(-120); }
      const a = bySymbol.get(sym), day = Number(q.change24h ?? q.day ?? 0), h = a?.change1h;
      const volume = Number(q.quoteVolume24h || 0);
      return `<article class="markt-quote ${a?.eligible ? "candidate" : ""}"><span>${escapeHtml(sym.replace("-EUR", ""))}<small>1 Std. ${h == null ? "Daten sammeln …" : `${h >= 0 ? "+" : ""}${(h * 100).toLocaleString("de-DE", { maximumFractionDigits: 2 })} %`} · 24 Std. ${day >= 0 ? "+" : ""}${day.toLocaleString("de-DE", { maximumFractionDigits: 2 })} %</small></span><b>${euro(last)} €<small>Spread ${a ? (a.spread * 100).toLocaleString("de-DE", { maximumFractionDigits: 2 }) : "–"} % · Vol. ${new Intl.NumberFormat("de-DE", { notation: "compact", maximumFractionDigits: 1 }).format(volume)} €</small></b></article>`;
    }).join("");
  }

  function render(b, konten) {
    const active = Boolean(b.an), pending = b.pending;
    const state = $("markt-live-state"); state.textContent = active ? "● HANDEL LÄUFT" : pending ? "! AUFTRAG PRÜFEN" : "○ PAUSIERT";
    state.className = `markt-live-state ${active ? "on" : pending ? "warn" : ""}`;
    $("markt-budget").value = b.budget;
    $("markt-verlust").value = b.verlustLimit;
    $("markt-verlust").max = b.budget;
    const positions = Array.isArray(b.positions) ? b.positions : (b.position ? [b.position] : []);
    const marketValue = positions.reduce((sum, p) => {
      const q = (b.kurse || []).find((x) => x.symbol === p.symbol);
      return sum + Number(p.menge) * Number(q?.bid || q?.mid || p.einstieg);
    }, 0);
    const balances = new Map();
    for (const konto of (konten?.konten || [])) {
      const currency = String(konto.waehrung || konten.waehrung || "EUR").toUpperCase();
      const amount = Number(konto.betrag);
      if (Number.isFinite(amount)) balances.set(currency, (balances.get(currency) || 0) + amount);
    }
    const balanceLabel = konten?.fehler ? "Abruf fehlgeschlagen"
      : !konten?.eingerichtet ? "Nicht verbunden"
      : balances.size ? [...balances.entries()].map(([currency, amount]) => euro(amount) + " " + currency).join(" · ")
      : "Keine Kontostände gemeldet";
    $("markt-live-stats").innerHTML =
      '<div><small>ECHTER REVOLUT-X-KONTOSTAND</small><b>' + escapeHtml(balanceLabel) + '</b></div>' +
      '<div><small>' + positions.length + ' OFFENE POSITION' + (positions.length === 1 ? '' : 'EN') + '</small><b>' + euro(marketValue) + ' €</b></div>' +
      '<div><small>LETZTER REVOLUT-X-ABRUF</small><b>' + (konten?.abgerufen ? new Date(konten.abgerufen).toLocaleTimeString("de-DE") : "–") + '</b></div>';
    const analysis = b.analysen || [], best = analysis.find((x) => x.eligible), learning = b.lernen || {};
    lastAnalysis = analysis;
    const trained = Number(learning.sales || 0);
    $("markt-live-analysis").innerHTML = `<div><b>${Number(b.anzahlMaerkte || analysis.length)} EUR-Kryptomärkte</b> geprüft · Mindestumsatz 25.000 € / Tag · maximaler Spread 0,30 %</div><div>${best ? `<b>Bester Kandidat: ${escapeHtml(best.symbol)}</b> · 1 Std. ${(best.change1h * 100).toLocaleString("de-DE", { maximumFractionDigits: 2 })} % · 24 Std. ${Number(best.day).toLocaleString("de-DE", { maximumFractionDigits: 2 })} % · Signalstärke ${Number(best.score).toFixed(4)}` : "Kein Kandidat erfüllt gerade alle Trend-, Liquiditäts- und Spread-Regeln; Friday wartet."}</div><small>${trained ? `Lernbasis: letzte ${trained} Verkäufe · Trefferquote ${Math.round((learning.winRate || 0) * 100)} % · nächste Kauf-Schwelle ${(Number(b.eintrittsschwelle || 0) * 100).toLocaleString("de-DE", { maximumFractionDigits: 2 })} %` : `Lernbasis wird aufgebaut · Grundschwelle ${(Number(b.eintrittsschwelle || 0) * 100).toLocaleString("de-DE", { maximumFractionDigits: 2 })} %`}</small>`;
    renderQuotes(b.kurse || [], analysis); chart(analysis);
    $("markt-live-position").innerHTML = pending
      ? `<div class="markt-live-pos-head"><b>AUFTRAG MUSS GEPRÜFT WERDEN</b><span>${escapeHtml(b.meldung || "Kein automatischer Neuversuch. Prüfe den Auftrag in Revolut X.")}</span><span>${escapeHtml(pending.side || "")} · ${escapeHtml(pending.symbol || "")} · ${new Date(pending.seit || Date.now()).toLocaleString("de-DE")}</span></div>`
      : positions.length
        ? positions.map((p) => {
          const q = (b.kurse || []).find((x) => x.symbol === p.symbol);
          const value = Number(p.menge) * Number(q?.bid || q?.mid || p.einstieg);
          const pnl = value - Number(p.einsatz || 0);
          return `<div class="markt-live-pos-head"><b>OFFENE POSITION · ${escapeHtml(p.symbol)}</b><span>${escapeHtml(b.meldung || "")}</span></div><div class="markt-live-pos-grid"><span>Menge</span><b>${qty(p.menge)} ${escapeHtml(String(p.symbol).split("-")[0])}</b><span>Einstieg</span><b>${euro(p.einstieg)} €</b><span>Verkaufskurs</span><b>${q ? euro(q.bid) + " €" : "Kurs lädt …"}</b><span>Aktueller Wert</span><b>${euro(value)} €</b><span>Ergebnis</span><b class="${pnl >= 0 ? "pos" : "neg"}">${pnl >= 0 ? "+" : "−"}${euro(Math.abs(pnl))} €</b><span>Seit</span><b>${new Date(p.seit || Date.now()).toLocaleString("de-DE")}</b></div>`;
        }).join("")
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
      let konten;
      try {
        const kontoResponse = await api("/api/revolut-x/konten");
        if (!kontoResponse.ok) throw Error("Kontostand konnte nicht abgerufen werden.");
        konten = await kontoResponse.json();
      } catch {
        konten = { eingerichtet: false, fehler: true, konten: [] };
      }
      render(await r.json(), konten);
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
  const budgetBox = $("handelsbudget");
  function openBudget() { budgetBox?.classList.remove("hidden"); refresh(); }
  function closeBudget() { budgetBox?.classList.add("hidden"); }
  $("markt-open")?.addEventListener("click", open);
  $("markt-x")?.addEventListener("click", close);
  $("handelsbudget-open")?.addEventListener("click", openBudget);
  $("handelsbudget-x")?.addEventListener("click", closeBudget);
  window.addEventListener("resize", () => { if (!box.classList.contains("hidden")) chart(lastAnalysis); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") { if (budgetBox && !budgetBox.classList.contains("hidden")) closeBudget(); else if (!box.classList.contains("hidden")) close(); } });
})();
