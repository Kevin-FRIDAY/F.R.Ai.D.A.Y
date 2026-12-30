// Friday Traden (früher "Markt-Radar", v1.200.0/v1.202.0): übersichtliche Ansicht für Mac und iPhone.
// Drei Reiter: Übersicht (Kontostand, Positionen, Live-Verlauf, Einschätzung), Kurse (Tabelle mit Suche) und Verlauf (Aufträge).
// Daten: echter Revolut-X-Kontostand, Handelsstatus und Auftragsverlauf. Einstellungen liegen im eigenen Fenster "Handelsbudget".
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const { api, escapeHtml } = window.Friday;
  const box = $("markt");
  if (!box) return;

  const de = (v, min, max) => Number(v || 0).toLocaleString("de-DE", { minimumFractionDigits: min, maximumFractionDigits: max });
  const euro = (v) => de(v, 2, 2);
  const qty = (v) => de(v, 0, 8);
  // Kurse: große Werte mit 2, kleine (unter 1 €) mit mehr Nachkommastellen
  const kurs = (v) => { const n = Number(v || 0); return n >= 1 ? euro(n) : de(n, 2, 6); };
  const pct = (v, digits = 2) => (v == null || !Number.isFinite(Number(v)) ? "–" : `${v >= 0 ? "+" : "−"}${de(Math.abs(v), digits, digits)} %`);
  const cls = (v) => (v == null || !Number.isFinite(Number(v)) ? "" : v >= 0 ? "pos" : "neg");
  const kompakt = new Intl.NumberFormat("de-DE", { notation: "compact", maximumFractionDigits: 1 });
  const kurz = (sym) => String(sym || "").replace(/-EUR$/, "");
  const seit = (t) => {
    const min = Math.max(0, Math.round((Date.now() - Number(new Date(t))) / 60000));
    if (min < 1) return "gerade eben";
    if (min < 60) return `vor ${min} Min.`;
    const h = Math.round(min / 60);
    if (h < 24) return `vor ${h} Std.`;
    const d = Math.round(h / 24);
    return `vor ${d} ${d === 1 ? "Tag" : "Tagen"}`;
  };

  const lines = Object.create(null);
  let poll = null, busy = false, last = null, tab = "uebersicht", sortBy = "d24", chartSym = "", chartGewaehlt = "";

  // ---------- Reiter ----------
  function zeigeTab(name) {
    tab = name;
    box.querySelectorAll("[data-markt-tab]").forEach((b) => { const on = b.dataset.marktTab === name; b.classList.toggle("on", on); b.setAttribute("aria-selected", on); });
    box.querySelectorAll("[data-markt-pane]").forEach((p) => p.classList.toggle("on", p.dataset.marktPane === name));
    box.querySelector(".mx-body")?.scrollTo?.({ top: 0 });
    if (name === "uebersicht") requestAnimationFrame(() => chart());
  }
  box.querySelectorAll("[data-markt-tab]").forEach((b) => b.addEventListener("click", () => zeigeTab(b.dataset.marktTab)));

  // ---------- Live-Verlauf ----------
  function chartKandidaten() {
    if (!last) return [];
    const pos = (last.positions || []).map((p) => p.symbol);
    const best = (last.analysen || []).find((x) => x.eligible)?.symbol;
    const top = (last.kurse || []).slice().sort((a, b) => Number(b.quoteVolume24h || 0) - Number(a.quoteVolume24h || 0)).slice(0, 3).map((k) => k.symbol);
    return [...new Set([...pos, best, ...top].filter(Boolean))].slice(0, 6);
  }

  function chart() {
    const cv = $("markt-live-chart");
    if (!cv || box.classList.contains("hidden") || tab !== "uebersicht") return;
    const dpr = window.devicePixelRatio || 1;
    const W = cv.clientWidth || 600, H = cv.clientHeight || 180;
    cv.width = W * dpr; cv.height = H * dpr;
    const g = cv.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const info = $("mx-chart-info");
    const pts = lines[chartSym] || [];
    // dezentes Raster
    g.strokeStyle = "rgba(255,170,90,.08)"; g.lineWidth = 1;
    for (let i = 1; i < 4; i++) { const y = Math.round(H * i / 4) + .5; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    if (pts.length < 2) {
      info.innerHTML = chartSym ? `<b>${escapeHtml(kurz(chartSym))}</b><span>Verlauf wird aufgebaut … (Friday scannt jede Minute)</span>` : "";
      return;
    }
    const vals = pts.map((p) => p.mid), lo = Math.min(...vals), hi = Math.max(...vals), span = hi - lo || hi * 0.001 || 1;
    // v6.4.0: x-Achse nach Zeit (Server-Verlauf der letzten 4 Std. + Live-Punkte alle 15 Sek.)
    const t0 = pts[0].at, tSpan = Math.max(1, pts.at(-1).at - t0);
    const pad = 14, x = (i) => pad + (pts[i].at - t0) / tSpan * (W - pad * 2), y = (v) => pad + (H - pad * 2) * (1 - (v - lo) / span);
    const up = vals.at(-1) >= vals[0], farbe = up ? "#4dffa6" : "#ff5d6c";
    const grad = g.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, up ? "rgba(77,255,166,.28)" : "rgba(255,93,108,.28)"); grad.addColorStop(1, "rgba(0,0,0,0)");
    g.beginPath(); vals.forEach((v, i) => (i ? g.lineTo(x(i), y(v)) : g.moveTo(x(i), y(v))));
    g.lineTo(x(vals.length - 1), H); g.lineTo(x(0), H); g.closePath(); g.fillStyle = grad; g.fill();
    // v6.4.1 (Kevin): jedes Stück der Linie grün, wenn es steigt, rot, wenn es fällt
    g.lineWidth = 2; g.lineCap = "round"; g.shadowBlur = 6;
    for (let i = 1; i < vals.length; i++) {
      const f = vals[i] >= vals[i - 1] ? "#4dffa6" : "#ff5d6c";
      g.strokeStyle = f; g.shadowColor = f;
      g.beginPath(); g.moveTo(x(i - 1), y(vals[i - 1])); g.lineTo(x(i), y(vals[i])); g.stroke();
    }
    g.shadowBlur = 0;
    g.fillStyle = farbe; g.beginPath(); g.arc(x(vals.length - 1), y(vals.at(-1)), 3.5, 0, Math.PI * 2); g.fill();
    const diff = (vals.at(-1) / vals[0] - 1) * 100;
    const min = Math.max(1, Math.round((pts.at(-1).at - pts[0].at) / 60000));
    const dauer = min >= 90 ? `${de(min / 60, 1, 1)} Std.` : `${min} Min.`;
    info.innerHTML = `<b>${escapeHtml(kurz(chartSym))} · ${kurs(vals.at(-1))} €</b><span class="${cls(diff)}">${pct(diff)} in ${dauer}</span><small>Hoch ${kurs(hi)} € · Tief ${kurs(lo)} €</small>`;
    // Stopp- und Ziel-Linie, wenn Friday diese Münze hält
    const pos = (last?.positions || []).find((p) => p.symbol === chartSym);
    for (const [wert, farbe, name] of pos ? [[Number(pos.stopKurs), "#ff5d6c", "Stopp"], [Number(pos.zielKurs), "#4dffa6", "Ziel"], [Number(pos.einstieg), "#ffcc4d", "Kauf"]] : []) {
      if (!(wert > 0) || wert < lo - span * 0.6 || wert > hi + span * 0.6) continue;
      const yy = Math.max(4, Math.min(H - 4, y(wert)));
      g.setLineDash([5, 5]); g.strokeStyle = farbe; g.globalAlpha = .7; g.lineWidth = 1;
      g.beginPath(); g.moveTo(pad, yy); g.lineTo(W - pad, yy); g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
      g.fillStyle = farbe; g.font = "10px ui-monospace, Menlo, monospace"; g.fillText(`${name} ${kurs(wert)} €`, pad + 4, yy - 4);
    }
  }

  function chartWahl() {
    // v6.4.0: Eine angetippte Münze bleibt in der Auswahl (früher sprang die Grafik nach 15 Sek. zurück)
    const liste = [...new Set([chartGewaehlt, ...chartKandidaten()].filter(Boolean))].slice(0, 6);
    if (!liste.includes(chartSym)) chartSym = liste[0] || "";
    $("mx-chart-wahl").innerHTML = liste.map((s) => `<button type="button" data-sym="${escapeHtml(s)}" class="${s === chartSym ? "on" : ""}">${escapeHtml(kurz(s))}</button>`).join("");
  }
  $("mx-chart-wahl").addEventListener("click", (e) => {
    const b = e.target.closest("[data-sym]"); if (!b) return;
    chartSym = b.dataset.sym; chartWahl(); chart();
  });

  // ---------- Kurse ----------
  function renderKurse() {
    const list = $("markt-live-quotes");
    const quotes = last?.kurse || [];
    if (!quotes.length) { list.innerHTML = '<div class="mx-leer">Kursdaten vorübergehend nicht verfügbar.</div>'; return; }
    const bySymbol = new Map((last.analysen || []).map((x) => [x.symbol, x]));
    const offen = new Set((last.positions || []).map((p) => p.symbol));
    const q = ($("mx-suche").value || "").trim().toUpperCase();
    const rows = quotes.map((k) => {
      const a = bySymbol.get(k.symbol);
      return { k, a, h1: a?.change1h == null ? null : a.change1h * 100, d24: Number(k.change24h ?? k.day ?? 0), vol: Number(k.quoteVolume24h || 0) };
    }).filter((r) => !q || String(r.k.symbol).toUpperCase().includes(q));
    rows.sort((a, b) => (b[sortBy] ?? -Infinity) - (a[sortBy] ?? -Infinity));
    list.innerHTML = rows.length ? rows.map(({ k, a, h1, d24, vol }) => {
      const badges = `${a?.eligible ? '<i class="mx-badge kandidat">Kandidat</i>' : ""}${offen.has(k.symbol) ? '<i class="mx-badge offen">Im Depot</i>' : ""}`;
      return `<button type="button" class="mx-zeile ${a?.eligible ? "kandidat" : ""}" data-sym="${escapeHtml(k.symbol)}">
        <span class="mx-sym"><b>${escapeHtml(kurz(k.symbol))}</b>${badges}<small>Spread ${a ? de(a.spread * 100, 2, 2) + " %" : "–"}</small></span>
        <span class="mx-kurs">${kurs(k.mid)} €</span>
        <span class="mx-p ${cls(h1)}"><small>1 Std.</small>${h1 == null ? "…" : pct(h1)}</span>
        <span class="mx-p ${cls(d24)}"><small>24 Std.</small>${pct(d24)}</span>
        <span class="mx-vol"><small>Umsatz</small>${kompakt.format(vol)} €</span>
      </button>`;
    }).join("") : '<div class="mx-leer">Kein Markt passt zur Suche.</div>';
  }
  $("mx-suche").addEventListener("input", renderKurse);
  $("mx-sort").addEventListener("click", (e) => {
    const b = e.target.closest("[data-sort]"); if (!b) return;
    sortBy = b.dataset.sort;
    $("mx-sort").querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b));
    renderKurse();
  });
  // Tipp auf einen Markt: im Live-Verlauf anzeigen
  $("markt-live-quotes").addEventListener("click", (e) => {
    const b = e.target.closest("[data-sym]"); if (!b) return;
    chartSym = chartGewaehlt = b.dataset.sym;
    chartWahl();
    zeigeTab("uebersicht");
  });

  // ---------- Verlauf ----------
  function renderVerlauf() {
    const trades = last?.trades || [];
    $("mx-n-verlauf").textContent = trades.length ? String(trades.length) : "";
    const kaeufe = trades.filter((t) => t.art === "Kauf").length;
    const mitErgebnis = trades.filter((t) => t.pnl != null);
    const summe = mitErgebnis.reduce((s, t) => s + Number(t.pnl || 0), 0);
    const gewinne = mitErgebnis.filter((t) => Number(t.pnl) > 0).length;
    // v5.8.0: Kennzahlen nach geschätzten Gebühren (Trefferquote, Profit-Faktor, größter Rückgang)
    const k = last?.kennzahlen || {};
    const netto = Number.isFinite(Number(k.ergebnisNetto)) ? Number(k.ergebnisNetto) : summe;
    const vz = (v) => `${v >= 0 ? "+" : "−"}${euro(Math.abs(v))} €`;
    $("mx-bilanz").innerHTML = `
      <div><small>KÄUFE</small><b>${kaeufe}</b></div>
      <div><small>VERKÄUFE</small><b>${trades.length - kaeufe}</b></div>
      <div><small>ERGEBNIS NACH GEBÜHREN</small><b class="${cls(netto)}">${vz(netto)}</b></div>
      <div><small>TREFFERQUOTE</small><b>${k.trefferquote != null ? `${Math.round(k.trefferquote * 100)} %` : mitErgebnis.length ? `${gewinne} von ${mitErgebnis.length}` : "–"}</b></div>
      <div><small>Ø GEWINN / Ø VERLUST</small><b>${k.schnittGewinn != null ? vz(k.schnittGewinn) : "–"} / ${k.schnittVerlust != null ? vz(k.schnittVerlust) : "–"}</b></div>
      <div><small>PROFIT-FAKTOR</small><b title="Summe Gewinne geteilt durch Summe Verluste. Über 1 = unterm Strich Plus.">${k.profitFaktor != null ? de(k.profitFaktor, 2, 2) : "–"}</b></div>
      <div><small>GRÖSSTER RÜCKGANG</small><b class="${k.maxRueckgang > 0 ? "neg" : ""}">${k.maxRueckgang > 0 ? `−${euro(k.maxRueckgang)} €` : "–"}</b></div>
      <div><small>GEBÜHREN (GESCHÄTZT)</small><b>${euro(Number(k.gebuehren || 0))} €</b></div>`;
    $("markt-live-log").innerHTML = trades.length ? trades.map((t) => {
      const kauf = t.art === "Kauf";
      const datum = new Date(t.zeit).toLocaleString("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
      return `<article class="mx-trade ${kauf ? "kauf" : "verkauf"}">
        <span class="mx-trade-ico">${kauf ? "▲" : "▼"}</span>
        <div class="mx-trade-haupt"><b>${kauf ? "Kauf" : "Verkauf"} · ${escapeHtml(kurz(t.symbol))}</b><small>${qty(t.menge)} ${escapeHtml(kurz(t.symbol))} zu ${kurs(t.preis)} €${t.grund ? ` · ${escapeHtml(t.grund)}` : ""}</small></div>
        <div class="mx-trade-wert"><b>${euro(t.betrag)} €</b>${t.pnl != null ? (() => { const v = Number(t.pnlNetto ?? t.pnl); return `<em class="${cls(v)}" title="${t.pnlNetto != null ? "nach geschätzten Gebühren" : "vor Gebühren"}">${v >= 0 ? "+" : "−"}${euro(Math.abs(v))} €</em>`; })() : ""}<time title="${escapeHtml(new Date(t.zeit).toLocaleString("de-DE"))}">${datum}${t.status && t.status !== "ausgeführt" ? ` · ${escapeHtml(t.status)}` : ""}</time></div>
      </article>`;
    }).join("") : '<div class="mx-leer">Noch keine ausgeführten Aufträge.</div>';
  }

  // ---------- Übersicht ----------
  function render(b, konten) {
    last = b;
    // v6.4.0: Während ein Auftrag gerade gesendet wird (ein paar Sekunden), ist pending kurz gesetzt. Das ist normal
    // und keine Warnung. Erst wenn er nach 90 Sek. noch offen ist, muss Kevin in Revolut X nachsehen.
    const laeuft = Boolean(b.pending) && Date.now() - Number(b.pending.seit || 0) < 90000;
    const active = Boolean(b.an), pending = laeuft ? null : b.pending;
    const state = $("markt-live-state");
    // v6.4.1 (Kevin): grün = läuft, weiß = pausiert (Friday hat selbst angehalten, z. B. Prüfung/Budget), rot = aus/gestoppt
    const pausiert = !active && (Boolean(pending) || /pausiert/i.test(String(b.meldung || "")) && !/gesperrt|Gestoppt/i.test(String(b.meldung || "")));
    state.textContent = laeuft ? "◌ AUFTRAG LÄUFT" : active ? "● HANDEL LÄUFT" : pending ? "! AUFTRAG PRÜFEN" : pausiert ? "‖ PAUSIERT" : "○ HANDEL AUS";
    state.className = `mx-state ${laeuft || active ? "on" : pending ? "warn" : pausiert ? "pause" : "aus"}`;
    // v6.6.0: gleicher Status-Chip im Handelsbudget-Fenster
    if ($("hb-zustand")) { $("hb-zustand").textContent = state.textContent; $("hb-zustand").className = `hb-zustand ${laeuft || active ? "on" : pending ? "warn" : pausiert ? "pause" : "aus"}`; }
    state.title = `Limit ${euro(b.budget)} € · Verluststopp ${euro(b.verlustLimit)} €${b.meldung ? ` · ${b.meldung}` : ""}`;

    // Handelsbudget-Fenster (eigener Menüpunkt) mit aktuellen Werten füllen
    if ($("markt-budget") && document.activeElement !== $("markt-budget")) $("markt-budget").value = b.budget;
    if ($("markt-verlust") && document.activeElement !== $("markt-verlust")) { $("markt-verlust").value = b.verlustLimit; $("markt-verlust").max = b.budget; }
    // v5.8.0: Risiko pro Kauf und Höchstanteil je Position (einstellbar, für größere Einsätze)
    if ($("markt-risiko") && document.activeElement !== $("markt-risiko") && b.risiko != null) $("markt-risiko").value = +(b.risiko * 100).toFixed(2);
    if ($("markt-anteil") && document.activeElement !== $("markt-anteil") && b.maxAnteil != null) $("markt-anteil").value = Math.round(b.maxAnteil * 100);
    if ($("markt-budget") && b.maxBudget) $("markt-budget").max = b.maxBudget;
    einsatzInfo();
    if ($("markt-start")) $("markt-start").disabled = active || Boolean(pending);
    if ($("markt-stop")) $("markt-stop").disabled = !active && !pending;
    if ($("markt-live-message")) $("markt-live-message").textContent = pending
      ? "Auftrag in Revolut X prüfen. Friday versucht ihn nicht erneut."
      : (b.meldung || (active ? "Friday beobachtet den Markt." : "Autohandel pausiert."));

    // v6.4.0: Kursverlauf der letzten 4 Std. vom Server übernehmen (Grafik ist beim Öffnen sofort gefüllt)
    for (const [sym, hist] of Object.entries(b.verlaeufe || {})) {
      const server = (hist || []).filter((p) => p.mid > 0).map((p) => ({ at: Number(p.at), mid: Number(p.mid) }));
      if (!server.length) continue;
      const lastAt = server.at(-1).at;
      lines[sym] = [...server, ...(lines[sym] || []).filter((p) => p.at > lastAt)].slice(-300);
    }
    // Live-Punkte sammeln
    for (const q of b.kurse || []) {
      const mid = Number(q.mid || 0);
      if (mid > 0) { (lines[q.symbol] ||= []).push({ at: Date.now(), mid }); lines[q.symbol] = lines[q.symbol].slice(-300); }
    }

    // Kennzahlen
    const positions = Array.isArray(b.positions) ? b.positions : (b.position ? [b.position] : []);
    const quote = (sym) => (b.kurse || []).find((x) => x.symbol === sym);
    const posRows = positions.map((p) => {
      const q = quote(p.symbol), jetzt = Number(q?.bid || q?.mid || p.einstieg);
      const wert = Number(p.menge) * jetzt, pnl = wert - Number(p.einsatz || 0);
      return { p, q, jetzt, wert, pnl, pnlPct: Number(p.einsatz) ? pnl / Number(p.einsatz) * 100 : null };
    });
    const wertSumme = posRows.reduce((s, r) => s + r.wert, 0), pnlSumme = posRows.reduce((s, r) => s + r.pnl, 0);
    const einsatzSumme = positions.reduce((s, p) => s + Number(p.einsatz || 0), 0);
    const balances = new Map();
    for (const konto of (konten?.konten || [])) {
      const cur = String(konto.waehrung || konten.waehrung || "EUR").toUpperCase(), amount = Number(konto.betrag);
      if (Number.isFinite(amount)) balances.set(cur, (balances.get(cur) || 0) + amount);
    }
    const eur = balances.get("EUR");
    const andere = [...balances.entries()].filter(([c]) => c !== "EUR").map(([c, v]) => `${qty(v)} ${escapeHtml(c)}`).join(" · ");
    const kontoWert = eur != null && !konten?.fehler ? `${euro(eur)} €` : "–";
    const kontoKlein = konten?.fehler ? "Abruf fehlgeschlagen" : !konten?.eingerichtet ? "Revolut X nicht verbunden"
      : konten?.abgerufen ? `${andere ? andere + " · " : ""}Stand ${new Date(konten.abgerufen).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })}` : (andere || "Revolut X");
    $("markt-live-stats").innerHTML = `
      <div class="mx-kpi"><small>KONTOSTAND</small><b>${kontoWert}</b><span>${kontoKlein}</span></div>
      <div class="mx-kpi"><small>IN POSITIONEN</small><b>${euro(wertSumme)} €</b><span>${positions.length} offen · Einsatz ${euro(einsatzSumme)} €</span></div>
      <div class="mx-kpi"><small>ERGEBNIS OFFEN</small><b class="${positions.length ? cls(pnlSumme) : ""}">${positions.length ? `${pnlSumme >= 0 ? "+" : "−"}${euro(Math.abs(pnlSumme))} €` : "–"}</b><span>${positions.length && einsatzSumme ? pct(pnlSumme / einsatzSumme * 100) : "keine offene Position"}</span></div>
      <div class="mx-kpi mx-guthaben"><small>GUTHABEN · GEWINNE ZUR SEITE GELEGT</small><b class="${Number(b.guthaben) > 0 ? "pos" : ""}">${euro(Number(b.guthaben || 0))} €</b><span>Wird nicht wieder eingesetzt${Number(b.ausgezahlt) > 0 ? ` · bisher ausgezahlt ${euro(Number(b.ausgezahlt))} €` : ""}</span>${Number(b.guthaben) > 0 ? `<button type="button" id="mx-auszahlen" class="mx-knopf">Ausgezahlt eintragen</button>` : ""}</div>`;

    // Warnung / Meldung
    const warn = $("mx-warnung");
    warn.hidden = !pending;
    if (pending) warn.innerHTML = `<b>⚠ Auftrag muss geprüft werden</b><span>${escapeHtml(pending.side || "")} ${escapeHtml(pending.symbol || "")} seit ${new Date(pending.seit || Date.now()).toLocaleString("de-DE")}. ${escapeHtml(b.meldung || "Bitte in Revolut X nachsehen. Friday versucht ihn nicht erneut.")}</span><span>Schau in der Revolut-X-App unter Aufträge nach, ob er ausgeführt wurde. Danach hier bestätigen.</span><button type="button" id="mx-geprueft" class="mx-knopf">✓ Ich habe es in Revolut X geprüft</button>`;
    $("mx-meldung").textContent = b.meldung || (active ? "Friday beobachtet den Markt." : "Autohandel pausiert. Starten im Fenster Budget.");

    // Positionen
    $("mx-n-pos").textContent = positions.length ? String(positions.length) : "";
    $("markt-live-position").innerHTML = posRows.length ? posRows.map(({ p, q, jetzt, wert, pnl, pnlPct }) => `
      <div class="mx-pos">
        <div class="mx-pos-kopf"><b>${escapeHtml(kurz(p.symbol))}</b><span class="mx-pnl ${cls(pnl)}">${pnl >= 0 ? "+" : "−"}${euro(Math.abs(pnl))} €<small>${pct(pnlPct)}</small></span></div>
        <div class="mx-pos-wert">${euro(wert)} €</div>
        <div class="mx-pos-info"><span>${qty(p.menge)} ${escapeHtml(kurz(p.symbol))}</span><span>Einstieg ${kurs(p.einstieg)} € → ${q ? kurs(jetzt) + " €" : "lädt …"}</span><span>${seit(p.seit || Date.now())}</span></div>
        ${(() => { const pl = (b.lage?.positionen || []).find((x) => x.symbol === p.symbol); return pl ? `<div class="mx-pos-bahn" title="Wo der Kurs zwischen Stopp (links) und Ziel (rechts) steht"><i style="left:${Math.round(pl.lage * 100)}%"></i></div><p class="mx-pos-plan">${escapeHtml(pl.plan)}</p>` : ""; })()}
        ${p.stopKurs ? `<div class="mx-pos-grenzen"><span class="neg" title="Fällt der Kurs hierhin, verkauft Friday (Verlust begrenzt bzw. Gewinn gesichert)">${Number(p.stopKurs) > Number(p.einstieg) ? "🔒 Gewinn gesichert ab" : "⛔ Stopp"} ${kurs(p.stopKurs)} €</span><span class="pos" title="Hier verkauft Friday mit Gewinn">🎯 Ziel ${kurs(p.zielKurs)} €</span></div>` : ""}
      </div>`).join("") : `<div class="mx-leer gross">Keine offene Position.<small>Friday wartet auf ein passendes Signal.</small></div>`;

    // Plus/Minus-Feld: Wo stehe ich gerade insgesamt?
    const summe = $("mx-pos-summe");
    summe.hidden = !posRows.length;
    if (posRows.length) {
      const plus = pnlSumme >= 0;
      const proz = einsatzSumme ? pnlSumme / einsatzSumme * 100 : null;
      summe.className = `mx-summe ${plus ? "plus" : "minus"}`;
      summe.innerHTML = `<div class="mx-summe-links"><small>DU LIEGST GERADE IM</small><b>${plus ? "▲ PLUS" : "▼ MINUS"}</b></div>
        <div class="mx-summe-rechts"><b>${plus ? "+" : "−"}${euro(Math.abs(pnlSumme))} €</b><span>${pct(proz)} · Einsatz ${euro(einsatzSumme)} € → jetzt ${euro(wertSumme)} €</span></div>`;
    }

    // Einschätzung
    const analysis = b.analysen || [], best = analysis.find((x) => x.eligible), learning = b.lernen || {};
    const trained = Number(learning.trades || 0), lernQuote = learning.fenster?.trefferquote;
    const schwelle = de(Number(b.eintrittsschwelle || 0) * 100, 2, 2);
    $("markt-live-analysis").innerHTML = `
      <div class="mx-e-zeile"><span>Geprüft</span><b>${Number(b.anzahlMaerkte || analysis.length)} Märkte</b></div>
      <div class="mx-e-zeile"><span>Bester Kandidat</span><b>${best ? `${escapeHtml(kurz(best.symbol))} <em class="${cls(best.change1h)}">${pct(best.change1h * 100)} / 1 Std.</em>` : "keiner – Friday wartet"}</b></div>
      <div class="mx-e-zeile"><span>Trefferquote</span><b>${lernQuote != null ? `${Math.round(lernQuote * 100)} % <small>(letzte ${learning.fenster.n} Verkäufe)</small>` : "noch keine Verkäufe"}</b></div>
      <div class="mx-e-zeile"><span>Kauf-Schwelle</span><b>${schwelle} %</b></div>
      <div class="mx-e-zeile"><span>Lernen</span><b>${learning.an === false ? "aus" : `${trained ? `aus ${trained} Verkäufen` : "startet beim 1. Verkauf"}`} <small>${learning.an === false ? "feste Grundregeln" : escapeHtml(learning.phase || "")}</small></b></div>
      <div class="mx-e-zeile"><span>Einsatz je Kauf</span><b>max. ${de((b.strategie?.risikoProTrade || 0.015) * 100, 1, 1)} % Risiko · max. ${Math.round((b.strategie?.maxAnteil || 0.25) * 100)} % vom Budget</b></div>`;
    renderStrategie(b);

    $("mx-n-kurse").textContent = (b.kurse || []).length ? String(b.kurse.length) : "";
    renderLage(b.lage);
    chartWahl(); chart(); renderKurse(); renderVerlauf();
  }

  // ---------- v6.4.0: Dauer-Scan, Friday erzählt, Stimmung, Bewegungen, Gründe, Pläne ----------
  let bewegWahl = "gewinner";
  const zeitKurz = (t) => new Date(t).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
  function renderLage(l) {
    if (!l) return;
    const sc = l.scan || {};
    const alterSek = sc.letzte ? Math.round((Date.now() - sc.letzte) / 1000) : null;
    const frisch = alterSek != null && alterSek < 180;
    $("mx-scan").classList.toggle("aktiv", frisch);
    $("mx-scan-status").textContent = frisch ? `läuft · ${sc.maerkte || l.stimmung?.maerkte || 0} Märkte` : sc.letzte ? "wartet auf Kurse" : "startet …";
    const so = last?.sortiment;
    const sortiment = so ? ` · Sortiment ${so.maerkte} Märkte, ${so.mitVerlauf} mit Verlauf, ${so.genugUmsatz} mit genug Umsatz` : "";
    $("mx-scan-info").textContent = sc.letzte ? `Letzter Scan ${alterSek < 60 ? `vor ${alterSek} Sek.` : seit(sc.letzte)} · jede ${sc.taktSek || 60} Sek. · ${Number(sc.heute || 0).toLocaleString("de-DE")} Scans heute${sortiment}` : "Friday prüft jede Minute alle EUR-Kryptomärkte – auch wenn der Autohandel aus ist.";

    // Marktstimmung
    const st = l.stimmung || {};
    const anteil = st.anteilSteigend == null ? 0.5 : st.anteilSteigend;
    $("mx-stimmung-wort").textContent = st.wort ? st.wort.toUpperCase() : "";
    $("mx-stimmung-wort").className = `mx-zahl ${st.stufe > 0 ? "pos" : st.stufe < 0 ? "neg" : ""}`;
    $("mx-stimmung").innerHTML = st.maerkte ? `
      <div class="mx-balken" title="Anteil steigender Märkte (24 Std.)"><i class="hoch" style="width:${Math.round(anteil * 100)}%"></i><i class="runter" style="width:${Math.round((st.fallend / Math.max(1, st.maerkte)) * 100)}%"></i></div>
      <div class="mx-stimmung-zahlen">
        <div><small>STEIGEN (24 STD.)</small><b class="pos">${st.steigend}</b></div>
        <div><small>FALLEN (24 STD.)</small><b class="neg">${st.fallend}</b></div>
        <div><small>MITTEL 24 STD.</small><b class="${cls(st.median24)}">${pct(st.median24)}</b></div>
        <div><small>MITTEL 1 STD.</small><b class="${cls(st.median1h)}">${pct(st.median1h, 2)}</b></div>
        <div><small>STEIGEN / FALLEN (1 STD.)</small><b><span class="pos">${st.steigend1h}</span> / <span class="neg">${st.fallend1h}</span></b></div>
        <div><small>KAUF-SCHWELLE</small><b>+${de(l.regeln?.schwelleProzent || 0.3, 2, 2)} % / Std.</b></div>
      </div>
      <p class="mx-klein">Mittel = Median über ${st.maerkte} Märkte, damit einzelne Ausreißer das Bild nicht verzerren.</p>` : '<div class="mx-leer">Noch keine Kurse.</div>';

    // Bewegungen
    const liste = l[bewegWahl] || [];
    $("mx-bewegungen").innerHTML = liste.length ? liste.map((x, i) => `<button type="button" class="mx-li" data-sym="${escapeHtml(x.symbol)}">
      <span class="mx-rang">${i + 1}</span><b>${escapeHtml(kurz(x.symbol))}</b><span class="mx-li-kurs">${kurs(x.kurs)} €</span><em class="${cls(x.wert)}">${pct(x.wert)}</em></button>`).join("")
      : `<div class="mx-leer">${bewegWahl === "schwung" ? "Für 1 Std. braucht Friday noch etwas Kursverlauf." : "Noch keine Daten."}</div>`;

    // Gründe
    const gr = l.gruende || [], max = Math.max(1, ...gr.map((g) => g.anzahl));
    $("mx-gruende").innerHTML = gr.length ? gr.slice(0, 7).map((g) => `<div class="mx-grund" title="${escapeHtml(g.erklaerung)}">
      <div class="mx-grund-kopf"><b>${escapeHtml(g.grund)}</b><span>${g.anzahl}</span></div>
      <div class="mx-grund-balken"><i style="width:${Math.round(g.anzahl / max * 100)}%"></i></div>
      <small>${escapeHtml(g.erklaerung)}</small></div>`).join("") : '<div class="mx-leer">Alle geprüften Märkte erfüllen die Regeln – oder es fehlen noch Kurse.</div>';

    // Kandidaten + knapp dran
    const kand = l.kandidaten || [], knapp = l.knapp || [];
    $("mx-kandidaten").innerHTML = (kand.length ? kand.map((k) => `<button type="button" class="mx-li kandidat" data-sym="${escapeHtml(k.symbol)}">
        <span class="mx-rang">✓</span><b>${escapeHtml(kurz(k.symbol))}</b><span class="mx-li-kurs">1 Std. <em class="${cls(k.change1h)}">${pct((k.change1h || 0) * 100)}</em></span>
        <small>Stopp −${de((k.stopAbstand || 0) * 100, 1, 1)} % · Ziel +${de((k.zielAbstand || 0) * 100, 1, 1)} %${k.vola != null ? ` · Schwankung ${de(k.vola * 100, 2, 2)} %/Std.` : ""}</small></button>`).join("")
      : '<div class="mx-leer">Gerade erfüllt kein Markt alle Kaufregeln.</div>')
      + (knapp.length ? `<h4 class="mx-unter">KNAPP DRAN – DARUM NOCH NICHT</h4>` + knapp.map((k) => `<button type="button" class="mx-li" data-sym="${escapeHtml(k.symbol)}">
        <span class="mx-rang">·</span><b>${escapeHtml(kurz(k.symbol))}</b><span class="mx-li-kurs">1 Std. <em class="${cls(k.change1h)}">${pct((k.change1h || 0) * 100)}</em></span>
        <small>${escapeHtml(k.grund)}${k.erklaerung ? ` – ${escapeHtml(k.erklaerung)}` : ""}</small></button>`).join("") : "");

    // Nächste Schritte + Protokoll
    $("mx-naechstes").innerHTML = (l.naechstes || []).map((t) => `<li>${escapeHtml(t)}</li>`).join("");
    const ev = l.ereignisse || [];
    $("mx-n-ereignisse").textContent = ev.length ? String(ev.length) : "";
    const ico = { kandidat: "✓", weg: "–", hoch: "▲", runter: "▼" };
    $("mx-ereignisse").innerHTML = ev.length ? ev.slice(0, 12).map((e) => `<li class="${escapeHtml(e.art)}"><time>${zeitKurz(e.zeit)}</time><i>${ico[e.art] || "◆"}</i><span>${escapeHtml(e.text)}</span></li>`).join("")
      : '<li class="leer">Noch keine besonderen Ereignisse. Friday meldet hier neue Kauf-Kandidaten und starke Sprünge (über 4 % in einer Stunde).</li>';
  }
  $("mx-beweg-wahl").addEventListener("click", (e) => {
    const b = e.target.closest("[data-beweg]"); if (!b) return;
    bewegWahl = b.dataset.beweg;
    $("mx-beweg-wahl").querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b));
    renderLage(last?.lage);
  });
  // Tipp auf eine Münze in den Listen → im Live-Verlauf zeigen
  for (const id of ["mx-bewegungen", "mx-kandidaten"]) $(id).addEventListener("click", (e) => {
    const b = e.target.closest("[data-sym]"); if (!b) return;
    chartSym = chartGewaehlt = b.dataset.sym;
    chartWahl(); chart();
    $("markt-live-chart").scrollIntoView({ behavior: "smooth", block: "center" });
  });
  $("mx-vorlesen").addEventListener("click", () => {
    const l = last?.lage; if (!l?.text) return;
    const t = `${l.text}${l.naechstes?.[0] ? ` Als Nächstes: ${l.naechstes[0]}` : ""}`;
    // v17.10.0 Markt-Show: zu jedem Satz das passende Fenster (alle Märkte, stärkste dick, Positionen …), danach wieder zu.
    try {
      window.FridayMarktShow?.start({ saetze: [...(l.saetze || []), ...(l.naechstes?.[0] ? [{ t: `Als Nächstes: ${l.naechstes[0]}`, szene: null }] : [])],
        maerkte: l.maerkte || [], stimmung: l.stimmung, positionen: l.positionen || [], gruende: l.gruende || [], an: l.an, budget: l.budget },
      { stimme: Boolean(window.Friday?.say) && document.getElementById("voice-toggle")?.checked !== false });
    } catch { /* Show ist Beiwerk */ }
    try { if (window.Friday?.say) window.Friday.say(t); else if (window.speechSynthesis) { const u = new SpeechSynthesisUtterance(t); u.lang = "de-DE"; speechSynthesis.cancel(); speechSynthesis.speak(u); } } catch { /* Vorlesen nicht möglich */ }
  });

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
      $("markt-live-state").className = "mx-state warn";
      $("mx-meldung").textContent = e.message || "Status konnte nicht geladen werden.";
      if ($("markt-live-message")) $("markt-live-message").textContent = e.message || "Status konnte nicht geladen werden.";
    }
  }

  // ---------- v5.8.0: Handelsstrategie + Strategie-Test (Reiter Strategie-Labor) ----------
  function renderStrategie(b) {
    const el = $("mx-strat-regeln"); if (!el) return;
    const st = b.strategie || {};
    const p = (v, d = 1) => de(Number(v) * 100, d, d);
    el.innerHTML = `<ul class="mx-strat-liste">
      <li><b>Einsatz nach Risiko:</b> Pro Kauf riskiert Friday höchstens ${p(st.risikoProTrade ?? 0.015)} % deines Budgets (${euro(Number(b.budget || 0) * (st.risikoProTrade ?? 0.015))} €). Wilde Coins bekommen weniger Geld, ruhige mehr – nie über ${Math.round((st.maxAnteil ?? 0.25) * 100)} % des Budgets (${euro(Number(b.budget || 0) * (st.maxAnteil ?? 0.25))} €). Beides und das Budget stellst du im Fenster Budget ein.</li>
      <li><b>Kaufen:</b> nur bei sauberem Anstieg (1 Std. deutlich über dem normalen Zittern, 24 Std. im Plus), nicht bei Raketen über 15 % am Tag, genug Umsatz, kleiner Spread.</li>
      <li><b>Stop-Loss:</b> Abstand passt sich der Schwankung an (1,5–6 %). Fällt der Kurs dorthin, wird verkauft.</li>
      <li><b>Gewinn sichern:</b> Läuft es gut, rückt der Stopp nach oben – erst auf „kein Verlust mehr“, dann nachziehend.</li>
      <li><b>Gewinnziel:</b> 1,5 × Stopp-Abstand. Gewinne gehen wie bisher ins Guthaben.</li>
      <li><b>Zeitlimit:</b> Kommt eine Position nach ${st.zeitlimitStd ?? 24} Std. nicht vom Fleck, wird das Geld wieder frei gemacht.</li>
      <li><b>Gebühren:</b> ${de((st.gebuehr ?? 0.0009) * 100, 2, 2)} % je Auftrag plus Spread sind eingerechnet. Nach einem Verkauf wartet Friday 30 Min. (Gewinn) bzw. 3 Std. (Verlust), bevor sie dasselbe Paar wieder kauft.</li>
      <li><b>Lernt mit jedem Trade:</b> Nach jedem Verkauf passt Friday Kauf-Schwelle, Stopp, Ziel, Abkühlzeit und den Einsatz je Münze in kleinen Schritten an – siehe „Was Friday gelernt hat“. Der Einsatz je Münze kann dabei nur kleiner werden, nie größer als deine Einstellung.</li>
      <li><b>Bleibt wie gehabt:</b> Budget-Sperre, Verlustgrenze, höchstens ${st.maxPositionen ?? 7} Positionen, höchstens 10 Trades am Tag.</li>
    </ul><p class="mx-strat-hinweis">⚠ Echtes Geld, keine Anlageberatung. Auch mit besseren Regeln kann Friday Verluste machen.</p>`;
    if (b.strategieTest && !stratLaeuft) zeigeTest(b.strategieTest);
    renderLernen(b.lernen);
  }

  // ---------- v5.10.0: Was Friday beim Traden gelernt hat ----------
  const FELD = { stopFaktor: "Stopp-Abstand", zielFaktor: "Gewinnziel", schwelleExtra: "Kauf-Schwelle", gewicht: "Einsatz", abkuehlFaktor: "Abkühlzeit", pauseBis: "Pause", reset: "Zurückgesetzt" };
  const faktorText = (f) => (Math.abs(f - 1) < 1e-9 ? "normal" : `${f > 1 ? "+" : "−"}${Math.round(Math.abs(f - 1) * 100)} %`);
  const lernWert = (feld, v) => {
    if (v == null) return "–";
    if (feld === "schwelleExtra") return `+${de(v * 100, 2, 2)} %-Pkt.`;
    if (feld === "gewicht") return `${Math.round(v * 100)} %`;
    if (feld === "abkuehlFaktor") return `× ${de(v, 1, 1)}`;
    if (feld === "pauseBis") return v ? `bis ${new Date(v).toLocaleString("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}` : "keine";
    return faktorText(v);
  };
  // v14.0.0: genauer Lern-Bericht (nur Auswertung): Ausstiege, Gewinn-/Verlustgröße, Tageszeit, Erkenntnisse.
  function lernBerichtHtml(b) {
    if (!b || !b.n) return "";
    const p = (x) => (x == null ? "–" : pct(x * 100));
    const kachel = (t, w, k, c = "") => `<div class="mx-lernen-wert"><span>${t}</span><b class="${c}">${w}</b><small>${k}</small></div>`;
    return `<div class="mx-lernen-bericht"><b>Lern-Bericht <small class="mx-lb-sicher ${escapeHtml(b.sicherheit)}">Aussagekraft: ${escapeHtml(b.sicherheit)}</small></b>
      <div class="mx-lernen-werte">
        ${kachel("ERWARTUNG JE TRADE", p(b.erwartung), `${b.n} Verkäufe, Summe ${de(b.summe, 2, 2)} €`, cls(b.erwartung))}
        ${kachel("Ø GEWINNER / VERLIERER", `${p(b.schnittGewinn)} / ${p(b.schnittVerlust)}`, "Größe der Gewinne gegen Verluste")}
        ${kachel("GEWINNFAKTOR", b.gewinnFaktor != null ? de(b.gewinnFaktor, 2, 2) : "–", "über 1 = mehr gewonnen als verloren", b.gewinnFaktor != null ? (b.gewinnFaktor >= 1 ? "pos" : "neg") : "")}
        ${kachel("HALTEDAUER", `${b.haltedauer?.gewinnMin ?? "–"} / ${b.haltedauer?.verlustMin ?? "–"} Min.`, "Gewinner / Verlierer im Schnitt")}
      </div>
      ${(b.ausstiege || []).length ? `<table class="mx-lernen-tabelle"><thead><tr><th>Ausstieg</th><th>Anzahl</th><th>Anteil</th><th>Ø Ergebnis</th><th>Summe</th></tr></thead><tbody>${b.ausstiege.map((a) => `<tr><td>${escapeHtml(a.grund)}</td><td>${a.n}</td><td>${Math.round(a.anteil * 100)} %</td><td class="${cls(a.schnittRendite)}">${p(a.schnittRendite)}</td><td class="${cls(a.summe)}">${de(a.summe, 2, 2)} €</td></tr>`).join("")}</tbody></table>` : ""}
      ${(b.tageszeit || []).some((z) => z.n) ? `<table class="mx-lernen-tabelle"><thead><tr><th>Tageszeit</th><th>Verkäufe</th><th>Treffer</th><th>Ø Ergebnis</th></tr></thead><tbody>${b.tageszeit.filter((z) => z.n).map((z) => `<tr><td>${escapeHtml(z.name)}</td><td>${z.n}</td><td>${z.trefferquote != null ? Math.round(z.trefferquote * 100) + " %" : "–"}</td><td class="${cls(z.schnittRendite)}">${p(z.schnittRendite)}</td></tr>`).join("")}</tbody></table>` : ""}
      ${(b.erkenntnisse || []).length ? `<ul class="mx-lernen-protokoll">${b.erkenntnisse.map((t) => `<li>${escapeHtml(t)}</li>`).join("")}</ul>` : ""}
    </div>`;
  }
  function renderLernen(l) {
    const el = $("mx-lernen-inhalt"); if (!el || !l) return;
    const g = l.global || {}, an = l.an !== false;
    if ($("mx-lernen-schalter")) $("mx-lernen-schalter").textContent = an ? "Lernen ausschalten" : "Lernen einschalten";
    const paare = (l.paare || []).filter((p) => p.trades > 0);
    const protokoll = (l.protokoll || []).filter((a) => a.feld);
    el.innerHTML = `
      <div class="mx-lernen-kopf"><span class="mx-lernen-chip ${an ? "an" : "aus"}">${an ? "● LERNT" : "○ AUS – FESTE GRUNDREGELN"}</span><span>${escapeHtml(l.phase || "")} · ${l.trades || 0} Verkäufe gemerkt${l.fenster?.trefferquote != null ? ` · Treffer zuletzt ${Math.round(l.fenster.trefferquote * 100)} %` : ""}</span></div>
      <div class="mx-lernen-werte">
        <div class="mx-lernen-wert"><span>KAUF-SCHWELLE</span><b>${g.schwelleExtra ? lernWert("schwelleExtra", g.schwelleExtra) : "normal"}</b><small>${g.schwelleExtra ? "kauft nur bei stärkerem Anstieg" : "Grundregel 0,3 %"}</small></div>
        <div class="mx-lernen-wert"><span>STOPP-ABSTAND</span><b>${faktorText(g.stopFaktor ?? 1)}</b><small>${(g.stopFaktor ?? 1) > 1 ? "weiter – Einsatz dafür kleiner" : (g.stopFaktor ?? 1) < 1 ? "enger" : "nach Schwankung (1,5–6 %)"}</small></div>
        <div class="mx-lernen-wert"><span>GEWINNZIEL</span><b>${faktorText(g.zielFaktor ?? 1)}</b><small>${(g.zielFaktor ?? 1) > 1 ? "lässt Gewinner länger laufen" : (g.zielFaktor ?? 1) < 1 ? "nimmt Gewinne früher mit" : "1,5 × Stopp"}</small></div>
        <div class="mx-lernen-wert"><span>MÜNZEN MIT EIGENEN REGELN</span><b>${l.abweichend || 0}</b><small>weniger Einsatz, Pause oder längere Abkühlung</small></div>
      </div>
      ${paare.length ? `<div class="mx-lernen-tabelle-box"><table class="mx-lernen-tabelle"><thead><tr><th>Münze</th><th>Verkäufe</th><th>Treffer</th><th>Ø Ergebnis</th><th>Einsatz</th><th>Schwelle</th><th>Abkühlung</th><th>Pause</th></tr></thead><tbody>${paare.slice(0, 20).map((p) => `<tr>
        <td>${escapeHtml(kurz(p.symbol))}</td><td>${p.trades}</td><td>${p.trefferquote != null ? Math.round(p.trefferquote * 100) + " %" : "–"}</td>
        <td class="${cls(p.schnittRendite)}">${p.schnittRendite != null ? pct(p.schnittRendite * 100) : "–"}</td>
        <td class="${p.gewicht < 1 ? "neg" : ""}">${Math.round(p.gewicht * 100)} %</td><td>${p.schwelleExtra ? lernWert("schwelleExtra", p.schwelleExtra) : "–"}</td>
        <td>${p.abkuehlFaktor > 1 ? `× ${de(p.abkuehlFaktor, 1, 1)}` : "–"}</td><td>${p.pausiert ? lernWert("pauseBis", p.pauseBis) : "–"}</td></tr>`).join("")}</tbody></table></div>` : ""}
      ${lernBerichtHtml(l.bericht)}
      <div><b>Letzte Änderungen</b>${protokoll.length ? `<ul class="mx-lernen-protokoll">${protokoll.slice(0, 15).map((a) => `<li><b>${escapeHtml(FELD[a.feld] || a.feld)}${a.bereich && a.bereich !== "alle" ? ` · ${escapeHtml(kurz(a.bereich))}` : a.feld !== "reset" ? " · alle Münzen" : ""}</b>${a.feld !== "reset" ? `: ${lernWert(a.feld, a.von)} → ${lernWert(a.feld, a.nach)}` : ""}<small>${escapeHtml(a.grund || "")}${a.ausTrade ? ` · Auslöser: ${escapeHtml(a.ausTrade)}` : ""} · ${new Date(a.zeit).toLocaleString("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</small></li>`).join("")}</ul>` : `<p class="mx-lernen-hinweis">Noch nichts geändert. Friday merkt sich jeden Verkauf; an den allgemeinen Regeln dreht sie ab ${l.mindestTrades?.gesamt ?? 5} Verkäufen, bei einer einzelnen Münze ab ${l.mindestTrades?.paar ?? 3}.</p>`}</div>
      <p class="mx-lernen-hinweis">⚠ Ehrlich gesagt: Bei wenigen Trades ist vieles Zufall. Lernen macht Friday vorsichtiger bei dem, was schiefging – es verspricht keinen Gewinn. Jede Änderung steht auch im Logbuch (Traden).</p>`;
  }
  async function lernAktion(knopf, pfad, body) {
    knopf.disabled = true;
    try { const r = await send(pfad, body); if (r.status) renderLernen(r.status.lernen); await refresh(); }
    catch (err) { $("mx-meldung").textContent = `⚠ ${err.message}`; }
    finally { knopf.disabled = false; }
  }
  $("mx-lernen-schalter")?.addEventListener("click", (e) => lernAktion(e.currentTarget, "/api/revolut-x/bot/lernen", { an: last?.lernen?.an === false }));
  $("mx-lernen-reset")?.addEventListener("click", (e) => {
    if (!window.confirm("Alles Gelernte löschen? Friday handelt danach wieder mit den festen Grundregeln und fängt neu an zu lernen. Der Handelsverlauf bleibt.")) return;
    lernAktion(e.currentTarget, "/api/revolut-x/bot/lernen-zuruecksetzen");
  });
  let stratLaeuft = false;
  function zeigeTest(r) {
    const el = $("mx-strat-ergebnis"); if (!el) return;
    if (!r?.ok) { el.textContent = r?.error || "Test nicht möglich."; el.classList.add("error"); return; }
    el.classList.remove("error");
    const zeile = (name, x) => `<tr><th>${name}</th><td class="${cls(x.renditeProzent)}">${pct(x.renditeProzent)}</td><td>${x.verkaeufe}</td><td>${x.trefferquote != null ? Math.round(x.trefferquote * 100) + " %" : "–"}</td><td>${x.profitFaktor != null ? de(x.profitFaktor, 2, 2) : "–"}</td><td>−${de(x.maxRueckgangProzent, 1, 1)} %</td><td>${euro(x.gebuehren)} €</td></tr>`;
    const von = new Date(r.neu.zeitraum.von).toLocaleString("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
    const bis = new Date(r.neu.zeitraum.bis).toLocaleString("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
    el.innerHTML = `<b>Rückblick ${von} – ${bis} · ${r.maerkte.length} Märkte · Budget ${euro(r.neu.budget)} €</b>
      <table class="mx-strat-tabelle"><thead><tr><th></th><th>Ergebnis</th><th>Verkäufe</th><th>Treffer</th><th>Profit-Faktor</th><th>Größter Rückgang</th><th>Gebühren</th></tr></thead>
      <tbody>${r.lernend?.ok ? zeile("Mit Lernen (v5.10)", r.lernend) : ""}${zeile("Feste Regeln (v5.8)", r.neu)}${zeile("Alte Strategie", r.alt)}</tbody></table>
      <small>${escapeHtml(r.hinweis || "")} Märkte: ${r.maerkte.map((m) => escapeHtml(kurz(m))).join(", ")}. Getestet ${seit(r.zeit)}.</small>`;
  }
  $("mx-strat-test")?.addEventListener("click", async (e) => {
    const knopf = e.currentTarget; if (stratLaeuft) return;
    stratLaeuft = true; knopf.disabled = true;
    $("mx-strat-ergebnis").classList.remove("error");
    $("mx-strat-ergebnis").textContent = "Friday lädt die Kurse der letzten 3 Tage und spielt beide Strategien durch … (ca. 30 Sek.)";
    try {
      const r = await api("/api/revolut-x/bot/strategie-test", { method: "POST", body: "{}" });
      zeigeTest(await r.json());
    } catch (err) { zeigeTest({ ok: false, error: err.message || "Test nicht möglich." }); }
    finally { stratLaeuft = false; knopf.disabled = false; }
  });

  // ---------- Handelsbudget (eigenes Fenster) ----------
  async function send(path, body) {
    const r = await api(path, { method: "POST", body: JSON.stringify(body || {}) });
    const data = await r.json();
    if (!r.ok || data.ok === false) throw Error(data.error || "Aktion konnte nicht ausgeführt werden.");
    return data;
  }

  async function busyAction(button, action) {
    if (busy) return;
    busy = true; button.disabled = true;
    let fehler = "";
    try { await action(); }
    catch (e) { fehler = e.message; }
    finally {
      busy = false; button.disabled = false; await refresh();
      // v1.203.0: Fehler sichtbar lassen (refresh überschrieb ihn sonst mit der alten Server-Meldung)
      if (fehler && $("markt-live-message")) $("markt-live-message").textContent = `⚠ ${fehler}`;
    }
  }

  // v5.8.0: Beispielrechnung, was ein Kauf höchstens einsetzt und verlieren kann (wenn der Stopp greift)
  function einstellungen() {
    return { budget: $("markt-budget").value, verlustLimit: $("markt-verlust").value, risikoProzent: $("markt-risiko")?.value, maxAnteilProzent: $("markt-anteil")?.value };
  }
  function einsatzInfo() {
    const el = $("markt-einsatz-info"); if (!el) return;
    const b = Number($("markt-budget")?.value) || 0, r = (Number($("markt-risiko")?.value) || 1.5) / 100, a = (Number($("markt-anteil")?.value) || 25) / 100, l = Number($("markt-verlust")?.value) || 0;
    const gross = b > 500 || r > 0.02 || a > 0.3;
    if ($("hb-einsatz")) { $("hb-einsatz").textContent = `${euro(b * a)} €`; $("hb-stopp").textContent = `≈ ${euro(b * r)} €`; $("hb-auto").textContent = `${euro(l)} €`; $("hb-auto").parentElement.classList.toggle("knapp", l > 0 && l < b * r); }
    el.className = `markt-einsatz-info${gross ? " warn" : ""}`;
    el.innerHTML = `Ein Kauf setzt höchstens <b>${euro(b * a)} €</b> ein und verliert beim Stopp etwa <b>${euro(b * r)} €</b>. Bei mehreren Positionen gleichzeitig kann es mehr sein – spätestens bei <b>${euro(l)} €</b> Verlust stoppt Friday alles.${l > 0 && l < b * r ? `<br>⚠ Dein Autostopp (${euro(l)} €) ist kleiner als ein einzelner Stopp-Verlust – Friday hält dann schon nach dem ersten Verlust alles an.` : ""}${gross ? "<br>⚠ Großer Einsatz: mehr Gewinn ist möglich, aber genauso höhere Verluste. Setz nur Geld ein, dessen Verlust du verkraften kannst." : ""}`;
  }
  // Bei großen Einsätzen einmal ausdrücklich bestätigen lassen
  // v6.5.1: Bestätigung direkt im Fenster statt window.confirm (Safari graut sonst die ganze Seite aus)
  function grossBestaetigt() {
    const e = einstellungen(), b = Number(e.budget), r = Number(e.risikoProzent), a = Number(e.maxAnteilProzent), l = Number(e.verlustLimit);
    const alt = last || {};
    const mehrAlsVorher = b > Number(alt.budget || 0) || r / 100 > Number(alt.risiko || 0) + 1e-9 || a / 100 > Number(alt.maxAnteil || 0) + 1e-9;
    if (!(mehrAlsVorher && (b > 500 || r > 2 || a > 30))) return Promise.resolve(true);
    const box = $("markt-bestaetigen");
    if (!box) return Promise.resolve(true);
    const knapp = l > 0 && l < b * r / 100 ? `<br>Hinweis: Dein Autostopp (${euro(l)} €) ist kleiner als ein einzelner Stopp-Verlust (${euro(b * r / 100)} €). Friday hält dann schon nach dem ersten Verlust alles an.` : "";
    box.innerHTML = `<p><b>Echtes Geld:</b> Budget ${euro(b)} €, Risiko ${de(r, 1, 1)} % pro Kauf, bis ${a} % je Position. Ein einzelner Kauf kann bis ${euro(b * a / 100)} € einsetzen. Höhere Einsätze bringen nicht sicher mehr Gewinn, Verluste werden genauso größer. Verlustgrenze: ${euro(l)} €.${knapp}</p><div class="markt-bestaetigen-knoepfe"><button type="button" class="chip" data-antwort="ja">Ja, so speichern</button><button type="button" class="ghost small" data-antwort="nein">Abbrechen</button></div>`;
    box.classList.remove("hidden");
    box.scrollIntoView({ block: "nearest", behavior: "smooth" });
    return new Promise((resolve) => {
      box.onclick = (ev) => {
        const k = ev.target.closest("[data-antwort]"); if (!k) return;
        box.onclick = null; box.classList.add("hidden"); box.innerHTML = "";
        resolve(k.dataset.antwort === "ja");
      };
    });
  }
  ["markt-budget", "markt-verlust", "markt-risiko", "markt-anteil"].forEach((id) => $(id)?.addEventListener("input", einsatzInfo));
  $("markt-budget")?.addEventListener("input", () => { $("markt-verlust").max = String(Math.max(1, Number($("markt-budget").value) || 1)); });
  $("markt-budget-save")?.addEventListener("click", async (e) => { const knopf = e.currentTarget; if (!(await grossBestaetigt())) return; busyAction(knopf, async () => {
    await send("/api/revolut-x/bot/einstellen", einstellungen());
    $("markt-live-message").textContent = "Budget, Verluststopp und Einsatz-Regeln gespeichert.";
  }); });
  $("markt-start")?.addEventListener("click", async (e) => { const knopf = e.currentTarget; if (!(await grossBestaetigt())) return; busyAction(knopf, async () => {
    await send("/api/revolut-x/bot/einstellen", einstellungen());
    await send("/api/revolut-x/bot/start");
    $("markt-live-message").textContent = "Autohandel gestartet. Friday wartet auf ein bestätigtes Signal.";
  }); });
  $("markt-stop")?.addEventListener("click", (e) => busyAction(e.currentTarget, async () => {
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
  window.FridayMarkt = { open, refresh, zeigeTab, openBudget };
  // Unklaren Auftrag als geprüft markieren (nur nach Kevins Bestätigung)
  $("mx-warnung")?.addEventListener("click", async (e) => {
    const b = e.target.closest("#mx-geprueft"); if (!b) return;
    if (!window.confirm("Hast du in Revolut X nachgesehen, ob der Auftrag ausgeführt wurde? Friday hebt dann die Sperre auf. Lief der Handel vorher, startet er danach wieder.")) return;
    b.disabled = true;
    try { await send("/api/revolut-x/bot/pending-geprueft"); } catch (err) { $("mx-meldung").textContent = `⚠ ${err.message}`; }
    await refresh();
  });
  // v3.5.0: Guthaben als ausgezahlt eintragen (Kevin zahlt selbst in Revolut X aus; Friday bewegt kein Geld)
  $("markt-live-stats")?.addEventListener("click", async (e) => {
    const b = e.target.closest("#mx-auszahlen"); if (!b) return;
    const eingabe = window.prompt("Wie viel Euro hast du dir in Revolut X ausgezahlt? (Friday trägt es nur ein, es bewegt kein Geld.)");
    if (eingabe == null) return;
    const betrag = Number(String(eingabe).replace(",", ".").replace(/[^0-9.]/g, ""));
    b.disabled = true;
    try { await send("/api/revolut-x/bot/guthaben-ausgezahlt", { betrag }); } catch (err) { $("mx-meldung").textContent = `⚠ ${err.message}`; }
    await refresh();
  });
  $("markt-open")?.addEventListener("click", open);
  $("markt-x")?.addEventListener("click", close);
  $("mx-budget")?.addEventListener("click", openBudget);
  $("handelsbudget-open")?.addEventListener("click", openBudget);
  $("handelsbudget-x")?.addEventListener("click", closeBudget);
  window.addEventListener("resize", () => { if (!box.classList.contains("hidden")) chart(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") { if (budgetBox && !budgetBox.classList.contains("hidden")) closeBudget(); else if (!box.classList.contains("hidden")) close(); } });
})();
