// F.R.Ai.D.A.Y Windpark-Planer (v12.10.0) – Kevins Video: „Friday, bau mir in Deutschland einen Windpark.“
// Der Server (server/src/windpark.js) rechnet den Plan und schickt die Aktion windpark:<id>. Dieses Modul zeigt ihn
// Schritt für Schritt, passend zu Fridays Ansage (Ereignis „friday-spricht“):
//   bestand    → Globus über Deutschland, Karte „Windräder in Deutschland“
//   flaeche    → Globus über der Nordsee, alle Flächen umrandet, freie Fläche leuchtet orange + Schild
//   vermessung → Nahansicht (eigene Karte aus echten Tiefendaten, schräg von oben), Peil-Linien laufen über die Fläche
//   bohrung    → Bohrpunkte erscheinen, Karte mit Bodenprofil
//   suche      → Zähler läuft, Aufstellungen flackern durch
//   anlagen    → Punkte, dann stehende Windräder mit drehenden Rotoren, Kabel zum Umspannwerk
//   kosten / ertrag → Karten mit Zahlen und Rechenweg
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const G = () => window.FridayGlobus;
  const RAD = Math.PI / 180;
  const OR = "#ff8a1f";
  const de = (n, d = 0) => Number(n).toLocaleString("de-DE", { minimumFractionDigits: d, maximumFractionDigits: d });
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const token = () => { try { return localStorage.getItem("friday_token") || ""; } catch { return ""; } };

  let plan = null, schritt = -1, sprechNr = null, stellen = null, timer = 0, sprachZuletzt = 0;
  let L = null; // Globus-Leinwand

  // =================================================================== Ablauf
  const REIHE = ["bestand", "flaeche", "vermessung", "bohrung", "suche", "anlagen", "kosten", "ertrag"];
  async function starte(id) {
    weg();
    try {
      const r = await fetch(`/api/windpark/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${token()}` } });
      if (!r.ok) return;
      plan = await r.json();
    } catch { return; }
    if (!window.FridayLage?.offen?.()) window.FridayLage?.open?.({ stumm: true });
    await einrichten();
    schritt = -1; sprechNr = null; stellen = null; sprachZuletzt = 0;
    zuSchritt(0);
    // Spricht Friday nicht (stumm/kein Ton), läuft der Ablauf selbst weiter.
    clearInterval(timer);
    timer = setInterval(() => {
      if (!plan) return clearInterval(timer);
      if (Date.now() - sprachZuletzt > 7000 && schritt < REIHE.length - 1) zuSchritt(schritt + 1);
    }, 6000);
  }

  function zuSchritt(i) {
    if (!plan || i <= schritt || i >= REIHE.length) return;
    for (let k = schritt + 1; k <= i; k++) betrete(REIHE[k], k === i);
    schritt = i;
  }

  function betrete(art, sichtbar) {
    const p = plan;
    if (art === "bestand") {
      G()?.flug?.([-10.3, -51.2, 0], (G()?.basis?.() || 200) * 6, 1600);
      leuchten(true);
      karte("bestand", `<div class="wp-k-titel">Windräder in Deutschland</div><div class="wp-k-zahl">${de(p.bestand.gesamt)}</div>
        <div class="wp-k-zeile"><span>an Land</span><b>${de(p.bestand.an_land)}</b></div><div class="wp-k-zeile"><span>auf See</span><b>${de(p.bestand.auf_see)}</b></div>
        <div class="wp-k-quelle">${esc(p.bestand.quelle)}</div>`, "links");
    } else if (art === "flaeche") {
      const [la, lo] = mitte(p.flaeche.poly);
      if (p.freisuche) G()?.flug?.([-5.6, -54.85, 0], (G()?.basis?.() || 200) * 27, 1800);
      else G()?.flug?.([-lo + 0.6, -la + 0.25, 0], (G()?.basis?.() || 200) * 34, 1800);
      flaecheZeit = performance.now();
      const fs = p.freisuche;
      if (fs) karte("flaeche", `<div class="wp-k-titel">Freie Fläche gesucht · ${de(fs.zaehl.felder)} Felder</div><div class="wp-k-zahl">${de(p.flaeche.km2)} km²</div>
        <div class="wp-k-zeile"><span><i class="wp-fleck" style="--c:#ffffff"></i>in Windparks</span><b>${de(fs.zaehl.parks)}</b></div>
        <div class="wp-k-zeile"><span><i class="wp-fleck" style="--c:#4da3ff"></i>Schifffahrtswege</span><b>${de(fs.zaehl.schifffahrt)}</b></div>
        <div class="wp-k-zeile"><span><i class="wp-fleck" style="--c:#b46cff"></i>Schutzgebiete</span><b>${de(fs.zaehl.schutz)}</b></div>
        <div class="wp-k-zeile"><span><i class="wp-fleck" style="--c:#ffd23f"></i>Seekabel</span><b>${de(fs.zaehl.kabel)}</b></div>
        <div class="wp-k-zeile"><span><i class="wp-fleck" style="--c:#ff5a5a"></i>zu flach / zu tief</span><b>${de(fs.zaehl.flach + fs.zaehl.tief)}</b></div>
        <div class="wp-k-zeile"><span><i class="wp-fleck" style="--c:#3ddc84"></i>frei</span><b>${de(fs.zaehl.frei)}</b></div>
        <div class="wp-k-zeile"><span>Wind · Tiefe · Netz</span><b>${de(fs.wind, 1)} m/s · ${de(fs.tiefe)} m · ${de(fs.kueste)} km</b></div>
        <div class="wp-k-quelle">${de(fs.rechtecke)} freie Rechtecke verglichen, gewählt nach Strompreis (${de(fs.ct, 1)} ct/kWh geschätzt) · ${esc(fs.quellen.ausschluss)} · Wind: ${esc(fs.quellen.wind)} · Tiefe: ${esc(fs.quellen.tiefe)}</div>`, "links");
      else karte("flaeche", `<div class="wp-k-titel">Freie Fläche</div><div class="wp-k-zahl">${esc(p.gebiet)}</div>
        <div class="wp-k-zeile"><span>Fläche</span><b>${de(p.flaeche.km2)} km²</b></div><div class="wp-k-zeile"><span>vorgesehen</span><b>${de(p.mwFlaeche)} MW</b></div>
        <div class="wp-k-zeile"><span>Stand</span><b>noch ohne Zuschlag</b></div><div class="wp-k-quelle">Flächenentwicklungsplan (BSH)</div>`, "links");
    } else if (art === "vermessung") {
      nahAuf();
      karte("vermessung", `<div class="wp-k-titel">Vermessung per Schiff</div><div class="wp-k-zahl">${de(p.vermessung.anzahl)} Linien</div>
        <div class="wp-k-zeile"><span>gefahren</span><b>${de(p.vermessung.km)} km</b></div><div class="wp-k-zeile"><span>Wassertiefe</span><b>~${p.vermessung.tiefe} m</b></div>
        <div class="wp-k-zeile"><span>Linienabstand</span><b>${de(p.vermessung.faecher)} m</b></div>
        <div class="wp-k-quelle">Fächerlot: Streifen ≈ 3,5 × Tiefe, 20 % Überlappung</div>`, "links");
    } else if (art === "bohrung") {
      nahAuf();
      bodenKarte();
    } else if (art === "suche") {
      nahAuf();
      karte("suche", `<div class="wp-k-titel">Aufstellungen</div><div class="wp-k-zahl" id="wp-zaehler">0</div>
        <div class="wp-k-zeile"><span>passen auf die Fläche</span><b>${de(p.suche.passend)}</b></div>
        <div class="wp-k-zeile"><span>mit Windjahr bewertet</span><b>${p.suche.bewertet}</b></div>
        <div class="wp-k-quelle">${esc(p.wind.quelle)}</div>`, "rechts");
      zaehlen($("wp-zaehler"), p.suche.gerechnet, 3200);
    } else if (art === "anlagen") {
      nahAuf();
      karte("anlagen", `<div class="wp-k-titel">Beste Aufstellung</div><div class="wp-k-zahl">${p.anzahl} Anlagen</div>
        <div class="wp-k-zeile"><span>Leistung</span><b>${de(p.mw)} MW</b></div>
        <div class="wp-k-zeile"><span>je Anlage</span><b>${p.anlage.mw} MW · Rotor ${p.anlage.rotor} m</b></div>
        <div class="wp-k-zeile"><span>Abstand Reihe / Reihen</span><b>${de(p.suche.abstandReihe)} / ${de(p.suche.abstandReihen)} m</b></div>
        <div class="wp-k-zeile"><span>Windschatten-Verlust</span><b>${de(p.ertrag.nachlauf * 100, 1)} %</b></div>
        <div class="wp-k-zeile"><span>Kabel im Park</span><b>${de(p.kabel.km)} km</b></div>
        <div class="wp-k-quelle">Wind im Mittel ${de(p.wind.mittel, 1)} m/s in ${p.anlage.nabe} m · Nachlauf nach Jensen</div>`, "links");
    } else if (art === "kosten") {
      const t = p.kosten.teile, ges = p.kosten.gesamt;
      const zeile = (n, v) => `<div class="wp-bar"><span>${n}</span><i style="--w:${(v / ges * 100).toFixed(1)}%"></i><b>${de(v / 1000, 2)} Mrd €</b></div>`;
      karte("kosten", `<div class="wp-k-titel">Kosten</div><div class="wp-k-zahl">${de(ges / 1000, 1)} Mrd €</div>
        ${zeile("Anlagen", t.anlagen)}${zeile("Fundamente", t.fundamente)}${zeile("Installation", t.installation)}${zeile("Planung, Versicherung", t.planung)}${zeile("Umspannwerk", t.umspannwerk)}${zeile("Kabel im Park", t.kabel)}
        <div class="wp-k-zeile"><span>pro Anlage</span><b>${de(p.kosten.jeAnlage)} Mio €</b></div>
        <div class="wp-k-zeile gross"><span>Strompreis</span><b>${de(p.kosten.ct, 1)} ct/kWh</b></div>
        <div class="wp-k-quelle">(Investition × Annuität ${de(p.kosten.wacc * 100)} %/${p.kosten.jahre} J. + Betrieb ${de(p.kosten.betrieb)} Mio €/J.) ÷ Jahresertrag</div>`, "rechts");
    } else if (art === "ertrag") {
      karte("ertrag", `<div class="wp-k-titel">Strom im Jahr</div><div class="wp-k-zahl">${de(p.ertrag.twh, 1)} TWh</div>
        <div class="wp-k-zeile"><span>Haushalte</span><b>${de(p.haushalte / 1e6, 1)} Mio</b></div>
        <div class="wp-k-zeile"><span>Auslastung</span><b>${de(p.ertrag.auslastung * 100)} %</b></div>
        <div class="wp-k-quelle">3.500 kWh je Haushalt · nach Windschatten, Verfügbarkeit, Leitungsverlusten</div>`, "links");
    }
    void sichtbar;
    zeichneBald();
  }

  // Zur Ansage passend weiterschalten
  addEventListener("friday-spricht", (e) => {
    if (!plan) return;
    const d = e.detail || {};
    if (sprechNr == null) {
      const t = String(d.text || "");
      const st = (plan.schritte || []).map((s) => t.indexOf(s.start));
      if (st.filter((x) => x >= 0).length < 3) return; // nicht unsere Ansage
      sprechNr = d.nr; stellen = st;
    } else if (d.nr !== sprechNr) return;
    sprachZuletzt = Date.now();
    const s = Number(d.stelle) || 0;
    let ziel = 0;
    stellen.forEach((x, i) => { if (x >= 0 && x <= s + 2) ziel = i; });
    if (d.ende) ziel = REIHE.length - 1;
    zuSchritt(ziel);
  });

  addEventListener("friday-aktionen", (e) => {
    const acts = (e.detail?.actions || []).filter((x) => typeof x === "string");
    const a = acts.find((x) => x.startsWith("windpark:"));
    if (a) { starte(a.slice(9)); return; }
    if (plan && acts.some((x) => /^(fokus:|welttour|land:|steckbrief:|orte:)/.test(x))) weg();
  });

  // Deutschland leuchtet weiß (ohne das Länder-Fenster zu öffnen, das die Karten verdecken würde)
  function leuchten(an) { document.querySelectorAll('#lage-map .land[data-id="276"]').forEach((x) => x.classList.toggle("gp-wp", an)); }

  function weg() {
    plan = null; schritt = -1; clearInterval(timer); leuchten(false);
    nahZu();
    document.querySelectorAll(".wp-karte").forEach((k) => k.remove());
    zeichneBald();
  }

  const mitte = (poly) => [poly.reduce((s, p) => s + p[0], 0) / poly.length, poly.reduce((s, p) => s + p[1], 0) / poly.length];

  // =================================================================== Karten (HUD)
  function karte(id, html, seite = "links") {
    const wrap = document.querySelector("#lage .lage-map-wrap");
    let k = document.querySelector(`.wp-karte[data-k="${id}"]`);
    if (html == null) { k?.classList.add("weg"); setTimeout(() => k?.remove(), 400); return; }
    if (!wrap) return;
    // Handy: immer nur die neueste Karte (unten), sonst ist die Karte zugedeckt
    if (matchMedia("(max-width: 760px)").matches) wrap.querySelectorAll(".wp-karte").forEach((x) => { if (x.dataset.k !== id) x.remove(); });
    // Je Seite nur eine Karte: die neue ersetzt die alte
    wrap.querySelectorAll(`.wp-karte.${seite}`).forEach((x) => { if (x.dataset.k !== id) { x.classList.add("weg"); setTimeout(() => x.remove(), 400); } });
    if (!k) { k = document.createElement("div"); k.className = `wp-karte ${seite}`; k.dataset.k = id; wrap.append(k); }
    k.innerHTML = html;
  }
  function zaehlen(el, ziel, ms) {
    if (!el) return;
    const t0 = performance.now();
    const lauf = (t) => {
      const f = Math.min(1, (t - t0) / ms);
      el.textContent = de(Math.round(ziel * (1 - (1 - f) ** 2)));
      if (f < 1 && plan) requestAnimationFrame(lauf);
    };
    requestAnimationFrame(lauf);
  }
  function bodenKarte() {
    const p = plan, b = p.bohrungen[0];
    if (!b) return;
    const H = 230, skala = (H - 56) / (b.wasser + 80);
    const y = (m) => 34 + m * skala;
    const wasserY = y(b.wasser);
    const schichten = b.schichten.map((s) => `<rect x="40" y="${(wasserY + s.von * skala).toFixed(1)}" width="120" height="${((s.bis - s.von) * skala).toFixed(1)}" fill="${s.farbe}"/>
      <text x="166" y="${(wasserY + (s.von + s.bis) / 2 * skala + 3).toFixed(1)}">${esc(s.name)}</text>`).join("");
    karte("boden", `<div class="wp-k-titel">Bodenprofil · ${p.bohrungen.length} Bohrungen bis 80 m</div>
      <svg class="wp-profil" viewBox="0 0 300 ${H}">
        <defs><linearGradient id="wp-w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4fb0e8"/><stop offset="1" stop-color="#1b5fae"/></linearGradient></defs>
        <rect x="40" y="34" width="120" height="${(wasserY - 34).toFixed(1)}" fill="url(#wp-w)"/>
        ${schichten}
        <path d="M70 30 h60 l-8 8 h-44 z" fill="#d8262e"/><rect x="92" y="18" width="18" height="12" fill="#eee"/><path d="M100 6 v12" stroke="#d8262e" stroke-width="2"/>
        <line class="wp-bohrer" x1="100" y1="38" x2="100" y2="${y(b.wasser + 80).toFixed(1)}" stroke="#111" stroke-width="2" stroke-dasharray="4 3"/>
        <text class="wp-tief" x="8" y="${(wasserY + 4).toFixed(1)}">−${b.wasser} m</text>
        <text class="wp-tief" x="8" y="${(y(b.wasser + 80) + 4).toFixed(1)}">−${b.wasser + 80} m</text>
      </svg><div class="wp-k-quelle">Wassertiefe aus GEBCO/ETOPO · Schichtfolge der Deutschen Bucht</div>`, "rechts");
  }

  // =================================================================== Globus-Ebene (Flächen + Bestand)
  async function einrichten() {
    if (L) return true;
    try { await G()?.bereit?.(); } catch { /* weiter */ }
    if (!window.FridayLeinwand || !G()) return false;
    L = window.FridayLeinwand.erstelle("lage-windparkcanvas", 6);
    if (!L) return false;
    L.onResize = zeichneBald;
    G().onRedraw(zeichneBald);
    return true;
  }
  let raf = 0, flaecheZeit = 0;
  const FARBE = { frei: "rgba(61,220,132,.20)", parks: "rgba(255,255,255,.42)", schifffahrt: "rgba(77,163,255,.55)", schutz: "rgba(180,108,255,.40)", kabel: "rgba(255,210,63,.6)", flach: "rgba(255,90,90,.45)", tief: "rgba(255,90,90,.45)" };
  function zeichneBald() { if (!raf) raf = requestAnimationFrame(() => { raf = 0; zeichneGlobus(); }); }
  const out = [0, 0];
  function zeichneGlobus() {
    if (!L) return;
    const { ctx, canvas, dpr } = L;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!plan || schritt < 1 || nah) return;
    const p = L.projektor();
    if (!p) return;
    const pfad = (poly) => { ctx.beginPath(); let ok = false; poly.forEach(([la, lo], i) => { if (p(la, lo, out)) { ok = true; i ? ctx.lineTo(out[0], out[1]) : ctx.moveTo(out[0], out[1]); } }); ctx.closePath(); return ok; };
    // v13.0.0: geprüfte Felder der freien Suche (erscheinen von West nach Ost, wie ein Scan)
    const fs = plan.freisuche;
    if (fs && fs.zellen) {
      const scan = flaecheZeit ? Math.min(1, (performance.now() - flaecheZeit) / 2600) : 1;
      const lonMax = 3.3 + scan * 4.8;
      for (const [la, lo, grund] of fs.zellen) {
        if (lo > lonMax) continue;
        if (!pfad([[la - 0.0135, lo - 0.0225], [la - 0.0135, lo + 0.0225], [la + 0.0135, lo + 0.0225], [la + 0.0135, lo - 0.0225]])) continue;
        ctx.fillStyle = FARBE[grund] || FARBE.frei; ctx.fill();
      }
      if (scan < 1 && p(55, lonMax, out)) { ctx.fillStyle = "rgba(255,138,31,.8)"; ctx.fillRect(out[0] - 1 * dpr, out[1] - 260 * dpr, 2 * dpr, 520 * dpr); }
    }
    for (const f of plan.andere) {
      if (fs && f.stand === "frei") continue;
      if (!pfad(f.poly)) continue;
      ctx.fillStyle = f.stand === "frei" ? "rgba(255,138,31,.10)" : "rgba(255,255,255,.08)"; ctx.fill();
      ctx.strokeStyle = f.stand === "frei" ? "rgba(255,138,31,.6)" : "rgba(255,255,255,.45)"; ctx.lineWidth = 1 * dpr; ctx.setLineDash([4 * dpr, 3 * dpr]); ctx.stroke(); ctx.setLineDash([]);
    }
    for (const b of plan.betrieb) if (p(b.lat, b.lon, out)) { ctx.beginPath(); ctx.arc(out[0], out[1], 2.4 * dpr, 0, 7); ctx.fillStyle = "rgba(255,255,255,.85)"; ctx.fill(); }
    if (pfad(plan.flaeche.poly)) {
      const puls = 0.5 + 0.5 * Math.sin(performance.now() / 380);
      ctx.fillStyle = `rgba(255,138,31,${0.22 + 0.12 * puls})`; ctx.fill();
      ctx.shadowColor = OR; ctx.shadowBlur = 12 * dpr;
      ctx.strokeStyle = OR; ctx.lineWidth = 2.2 * dpr; ctx.stroke(); ctx.shadowBlur = 0;
      const [la, lo] = mitte(plan.flaeche.poly);
      if (p(la, lo, out)) {
        ctx.font = `700 ${13 * dpr}px system-ui, sans-serif`; ctx.textAlign = "center"; ctx.fillStyle = "#fff";
        ctx.fillText(plan.gebiet, out[0], out[1] - 14 * dpr);
      }
      if (plan && !nah) requestAnimationFrame(zeichneBald);
    }
  }

  // =================================================================== Nahansicht (schräg von oben, eigene Karte)
  let nah = null; // { el, canvas, ctx, boden, bodenCtx, start, bbox, ... }
  function nahAuf() {
    if (nah) return;
    const wrap = document.querySelector("#lage .lage-map-wrap");
    if (!wrap) return;
    const el = document.createElement("div");
    el.id = "wp-nah"; el.className = "wp-nah";
    el.innerHTML = `<canvas></canvas><button type="button" class="wp-x" title="Windpark schließen">✕</button><div class="wp-name"></div>`;
    wrap.append(el);
    el.querySelector(".wp-x").addEventListener("click", () => weg());
    el.querySelector(".wp-name").textContent = `Windpark ${plan.gebiet} · Nordsee`;
    const canvas = el.querySelector("canvas");
    // Ausschnitt: Fläche + Rand, in Web-Mercator
    const poly = plan.flaeche.poly;
    const merc = ([la, lo]) => [(lo + 180) / 360, (1 - Math.log(Math.tan(la * RAD) + 1 / Math.cos(la * RAD)) / Math.PI) / 2];
    const pts = poly.map(merc);
    let x0 = Math.min(...pts.map((q) => q[0])), x1 = Math.max(...pts.map((q) => q[0])), y0 = Math.min(...pts.map((q) => q[1])), y1 = Math.max(...pts.map((q) => q[1]));
    const rx = (x1 - x0) * 1.1, ry = (y1 - y0) * 1.6;
    x0 -= rx; x1 += rx; y0 -= ry; y1 += ry;
    const BW = 2400, BH = Math.round(BW * (y1 - y0) / (x1 - x0));
    const boden = document.createElement("canvas"); boden.width = BW; boden.height = BH;
    const basis = document.createElement("canvas"); basis.width = BW; basis.height = BH;
    nah = { el, canvas, ctx: canvas.getContext("2d"), boden, bodenCtx: boden.getContext("2d"), basis, merc, x0, x1, y0, y1, BW, BH, start: performance.now(), schrittZeit: {} };
    nah.zuBoden = ([la, lo]) => { const [mx, my] = merc([la, lo]); return [(mx - x0) / (x1 - x0) * BW, (my - y0) / (y1 - y0) * BH]; };
    { const q = poly.map(nah.zuBoden), us = q.map((a) => a[0] / BW), vs = q.map((a) => a[1] / BH);
      nah.park = { cu: (Math.min(...us) + Math.max(...us)) / 2, cv: (Math.min(...vs) + Math.max(...vs)) / 2, bu: Math.max(...us) - Math.min(...us) }; }
    meeresgrund();
    requestAnimationFrame(() => el.classList.add("an"));
    nahLauf();
    zeichneBald();
  }
  function nahZu() {
    if (!nah) return;
    const el = nah.el; nah = null;
    el.classList.remove("an");
    setTimeout(() => el.remove(), 500);
  }

  // Meeresgrund aus echten Tiefendaten (Terrarium-Kacheln), Farben wie auf dem Globus
  function meeresgrund() {
    const n0 = nah, g = n0.basis.getContext("2d");
    g.fillStyle = "#123f86"; g.fillRect(0, 0, n0.BW, n0.BH);
    const z = Math.max(8, Math.min(12, Math.round(Math.log2(n0.BW / ((n0.x1 - n0.x0) * 256)))));
    const n = 2 ** z;
    const tx0 = Math.floor(n0.x0 * n), tx1 = Math.floor(n0.x1 * n), ty0 = Math.floor(n0.y0 * n), ty1 = Math.floor(n0.y1 * n);
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
      const img = new Image(); img.crossOrigin = "anonymous";
      img.onload = () => {
        if (nah !== n0) return;
        const c = faerben(img, z, ty);
        const dx = (tx / n - n0.x0) / (n0.x1 - n0.x0) * n0.BW, dy = (ty / n - n0.y0) / (n0.y1 - n0.y0) * n0.BH;
        const s = n0.BW / ((n0.x1 - n0.x0) * n);
        g.drawImage(c || img, dx, dy, s + 0.6, s + 0.6);
      };
      img.src = `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${tx}/${ty}.png`;
    }
  }
  function faerben(img, z, ty) {
    try {
      const c = document.createElement("canvas"); c.width = c.height = 256;
      const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, 256, 256), p = d.data, h = new Float32Array(65536);
      for (let i = 0, j = 0; i < 65536; i++, j += 4) h[i] = p[j] * 256 + p[j + 1] + p[j + 2] / 256 - 32768;
      const lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * (ty + 0.5) / 2 ** z))) / RAD;
      const m = 40075016 * Math.cos(lat * RAD) / (256 * 2 ** z), ueber = 60; // Meeresboden stark überhöht: Sandrippen sichtbar
      for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
        const i = y * 256 + x, j = i * 4;
        const dx = (h[y * 256 + Math.min(255, x + 1)] - h[y * 256 + Math.max(0, x - 1)]) / (2 * m) * ueber;
        const dy = (h[Math.min(255, y + 1) * 256 + x] - h[Math.max(0, y - 1) * 256 + x]) / (2 * m) * ueber;
        const licht = Math.max(0, (0.5 * dx + 0.5 * dy + 0.707) / Math.hypot(dx, dy, 1));
        const t = Math.max(0, -h[i]);
        const f = Math.max(0, Math.min(1, (t - 15) / 45)); // 15 m hell → 60 m dunkel
        const r = 40 - 24 * f, gg = 120 - 58 * f, b = 215 - 60 * f, k = 0.7 + 0.6 * (licht - 0.5);
        if (h[i] > 0) { p[j] = 120; p[j + 1] = 130; p[j + 2] = 90; } else { p[j] = r * k; p[j + 1] = gg * k; p[j + 2] = b * k; }
        p[j + 3] = 255;
      }
      g.putImageData(d, 0, 0);
      return c;
    } catch { return null; }
  }

  function nahLauf() {
    if (!nah) return;
    nahZeichnen();
    requestAnimationFrame(nahLauf);
  }
  function seit(art) {
    if (!nah) return 0;
    const i = REIHE.indexOf(art);
    if (schritt < i) return -1;
    if (!nah.schrittZeit[art]) nah.schrittZeit[art] = performance.now();
    return (performance.now() - nah.schrittZeit[art]) / 1000;
  }

  function nahZeichnen() {
    const n = nah, p = plan;
    if (!n || !p) return;
    const jetzt = performance.now(), t = (jetzt - n.start) / 1000;
    const b = n.bodenCtx;
    b.drawImage(n.basis, 0, 0);
    // Fläche
    const poly = p.flaeche.poly.map(n.zuBoden);
    b.beginPath(); poly.forEach(([x, y], i) => (i ? b.lineTo(x, y) : b.moveTo(x, y))); b.closePath();
    b.fillStyle = "rgba(255,138,31,.10)"; b.fill();
    b.save(); b.shadowColor = OR; b.shadowBlur = 18; b.strokeStyle = OR; b.lineWidth = 5; b.stroke(); b.restore();
    // Vermessungslinien laufen von West nach Ost
    const tv = seit("vermessung");
    if (tv >= 0) {
      const anteil = Math.min(1, tv / 4.5), L2 = p.vermessung.linien, nz = Math.floor(L2.length * anteil);
      b.strokeStyle = "rgba(170,235,255,.55)"; b.lineWidth = 1.2;
      b.beginPath();
      for (let i = 0; i < nz; i++) { const [a, c] = L2[i]; const A = n.zuBoden(a), C = n.zuBoden(c); b.moveTo(A[0], A[1]); b.lineTo(C[0], C[1]); }
      b.stroke();
      if (anteil < 1 && L2[nz]) { // Schiff
        const [a, c] = L2[nz], A = n.zuBoden(a), C = n.zuBoden(c), f = (tv * 3) % 1;
        const x = A[0] + (C[0] - A[0]) * f, y = A[1] + (C[1] - A[1]) * f;
        b.fillStyle = "#fff"; b.beginPath(); b.arc(x, y, 6, 0, 7); b.fill();
        b.strokeStyle = "rgba(255,255,255,.4)"; b.beginPath(); b.arc(x, y, 14 + 6 * Math.sin(t * 6), 0, 7); b.stroke();
      }
    }
    // Bohrpunkte
    const tb = seit("bohrung");
    if (tb >= 0 && seit("anlagen") < 1.5) p.bohrungen.forEach((q, i) => {
      const f = Math.min(1, Math.max(0, tb * 8 - i * 0.6));
      if (f <= 0) return;
      const [x, y] = n.zuBoden([q.lat, q.lon]);
      b.beginPath(); b.arc(x, y, 9 * f, 0, 7); b.fillStyle = "rgba(255,255,255,.18)"; b.fill();
      b.lineWidth = 3; b.strokeStyle = "#fff"; b.stroke();
      b.beginPath(); b.arc(x, y, 3, 0, 7); b.fillStyle = OR; b.fill();
    });
    // Suche: Aufstellungen flackern
    const ts = seit("suche"), ta = seit("anlagen");
    if (ts >= 0 && ta < 0) {
      const w = (Math.floor(ts * 7) * 37) % 180 * RAD, c = Math.cos(w), s = Math.sin(w);
      const [cx, cy] = n.zuBoden(mitte(p.flaeche.poly)), abst = 26 + (Math.floor(ts * 7) % 5) * 6;
      b.fillStyle = "rgba(255,255,255,.6)";
      for (let u = -30; u <= 30; u++) for (let v = -20; v <= 20; v++) {
        const x = cx + (u * abst) * c - (v * abst * 1.3) * s, y = cy + (u * abst) * s + (v * abst * 1.3) * c;
        if (punktInnen([x, y], poly)) { b.beginPath(); b.arc(x, y, 2.4, 0, 7); b.fill(); }
      }
    }
    // Kabel + Umspannwerk
    const anl = p.anlagen.map((q) => n.zuBoden([q.lat, q.lon]));
    const um = n.zuBoden(p.umspann);
    if (ta >= 0) {
      const f = Math.min(1, ta / 2.5);
      b.strokeStyle = "rgba(90,220,255,.55)"; b.lineWidth = 1.6; b.beginPath();
      p.kabel.kanten.forEach(([i, j], k) => { if (k / p.kabel.kanten.length > f) return; const A = i < 0 ? um : anl[i], B = j < 0 ? um : anl[j]; b.moveTo(A[0], A[1]); b.lineTo(B[0], B[1]); });
      b.stroke();
      b.fillStyle = "#ffd23a"; b.fillRect(um[0] - 9, um[1] - 9, 18, 18);
    }
    // Boden schräg auf den Bildschirm (Streifen-Perspektive)
    const cv = n.canvas, r = cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
    const W = Math.max(2, Math.round(r.width * dpr)), H = Math.max(2, Math.round(r.height * dpr));
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const ctx = n.ctx;
    const hg = ctx.createLinearGradient(0, 0, 0, H); hg.addColorStop(0, "#020611"); hg.addColorStop(1, "#071a3a");
    ctx.fillStyle = hg; ctx.fillRect(0, 0, W, H);
    // Kamera neigt sich beim Öffnen von 0° (von oben) auf 52°
    const neig = Math.min(1, t / 2.2), theta = (52 * (neig * neig * (3 - 2 * neig))) * RAD;
    const proj = perspektive(W, H, n.BW, n.BH, theta, n.park);
    const streifen = 220;
    for (let i = 0; i < streifen; i++) {
      const v0 = i / streifen, v1 = (i + 1) / streifen;
      const a = proj(0, v0), c = proj(1, v0), d = proj(0, v1);
      if (!a || !d || d[1] < -40 || a[1] > H + 40) continue;
      const sy = v0 * n.BH, sh = n.BH / streifen;
      // Streifen als Trapez ≈ Rechteck mit Breite oben
      ctx.drawImage(n.boden, 0, sy, n.BW, sh + 0.8, a[0], a[1], c[0] - a[0], d[1] - a[1] + 0.8);
    }
    // Nebel zum Horizont
    const fog = ctx.createLinearGradient(0, 0, 0, H * 0.55); fog.addColorStop(0, "rgba(2,8,20,.92)"); fog.addColorStop(1, "rgba(2,8,20,0)");
    ctx.fillStyle = fog; ctx.fillRect(0, 0, W, H * 0.55);
    // Windräder stehend
    if (ta >= 0) {
      const liste = anl.map(([x, y], i) => ({ i, x, y })).sort((A, B) => A.y - B.y);
      for (const { i, x, y } of liste) {
        const f = Math.min(1, Math.max(0, ta * 3 - (i % 40) * 0.05));
        const q = proj(x / n.BW, y / n.BH);
        if (!q || f <= 0) continue;
        const s = q[2] * 0.045; // Höhe des Windrads im Verhältnis zur Breite der Fläche auf dem Bildschirm
        if (ta < 1.2) { ctx.beginPath(); ctx.arc(q[0], q[1], Math.max(1.5, s * 0.09), 0, 7); ctx.fillStyle = "#fff"; ctx.fill(); continue; }
        windrad(ctx, q[0], q[1], s * Math.min(1, (ta - 1.2) * 1.6), t * 1.6 + i * 0.7);
      }
    }
  }
  function punktInnen([x, y], P) {
    let a = false;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      const [xi, yi] = P[i], [xj, yj] = P[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) a = !a;
    }
    return a;
  }
  // Bodenebene (u, v ∈ 0..1, v = 0 hinten/Norden) → Bildschirm [x, y, Maßstab]. Kamera schaut schräg auf die Mitte der Fläche,
  // die Fläche füllt etwa 62 % der Breite.
  function perspektive(W, H, BW, BH, theta, park) {
    const asp = BH / BW, cam = 1.6;
    const hoch = H > W * 1.2; // Handy hochkant: Fläche breiter, Horizont höher
    const zoom = 1 / Math.max(0.05, park.bu), S = hoch ? W * 0.8 : Math.min(W * 0.62, H * 1.05);
    return (u, v) => {
      const gx = (u - park.cu) * zoom, gy = (v - park.cv) * asp * zoom;
      const tiefe = cam - gy * Math.sin(theta);
      if (tiefe <= 0.25) return null;
      const k = cam / tiefe;
      return [W / 2 + gx * S * k, H * (hoch ? 0.4 : 0.55) + gy * Math.cos(theta) * S * k, k * S];
    };
  }
  function windrad(ctx, x, y, h, w) {
    ctx.save();
    ctx.strokeStyle = "rgba(240,246,255,.95)"; ctx.lineCap = "round";
    ctx.lineWidth = Math.max(1, h * 0.045);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - h); ctx.stroke();
    ctx.fillStyle = "#ffd23a"; ctx.fillRect(x - h * 0.05, y - h * 0.08, h * 0.1, h * 0.08); // Übergangsstück
    ctx.lineWidth = Math.max(0.8, h * 0.03);
    for (let k = 0; k < 3; k++) {
      const a = w + k * 2.094;
      ctx.beginPath(); ctx.moveTo(x, y - h); ctx.lineTo(x + Math.cos(a) * h * 0.55, y - h + Math.sin(a) * h * 0.55); ctx.stroke();
    }
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(x, y - h, Math.max(1, h * 0.04), 0, 7); ctx.fill();
    ctx.restore();
  }

  // Globus zu → alles weg
  const lage = $("lage");
  if (lage && window.MutationObserver) new MutationObserver(() => { if (plan && lage.classList.contains("hidden")) weg(); }).observe(lage, { attributes: true, attributeFilter: ["class"] });

  window.FridayWindpark = { starte, weg, schritt: (i) => zuSchritt(i), zustand: () => ({ schritt, art: REIHE[schritt], plan: plan?.id }) };
})();
