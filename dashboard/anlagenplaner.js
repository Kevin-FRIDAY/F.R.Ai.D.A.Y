// F.R.Ai.D.A.Y Anlagen-Planer im Weltgeschehen (Solarpark, Ladepark, Batteriespeicher) – Muster: Windpark-Planer.
// Der Server (server/src/anlagenplaner.js) rechnet den Plan und schickt die Aktion anlage:<id>. Jeder Schritt bringt
// seine Karte (Zahlen, Rechenweg, Belastungstest) und seine Ansicht mit; dieses Modul zeigt sie passend zu Fridays Ansage
// (Ereignis „friday-spricht“), ohne Ton läuft es selbst weiter.
//   ansicht "globus" → Globus fliegt über die Gegend, Umriss und Bestand leuchten
//   ansicht "nah"    → eigene Karte aus Satellitenbild (Esri), schräg von oben; darauf je nach Planer:
//      Solarpark/Speicher: Such-Raster (geeignet grün, belegt grau/rot), beste Fläche orange, Modulreihen, Container,
//                          Trafostationen, Kabel, Umspannwerk
//      Ladepark:           Ladestationen (Schnelllader grün), geprüfte Parkplätze, Standort, Säulen mit Autos, Trafo
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const G = () => window.FridayGlobus;
  const RAD = Math.PI / 180;
  const OR = "#ff8a1f";
  const de = (n, d = 0) => Number(n).toLocaleString("de-DE", { minimumFractionDigits: d, maximumFractionDigits: d });
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const token = () => { try { return localStorage.getItem("friday_token") || ""; } catch { return ""; } };
  const handy = () => matchMedia("(max-width: 760px)").matches;

  let plan = null, schritt = -1, sprechNr = null, stellen = null, timer = 0, sprachZuletzt = 0, L = null;

  // =================================================================== Ablauf
  async function starte(id) {
    weg();
    try {
      const r = await fetch(`/api/anlagenplaner/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${token()}` } });
      if (!r.ok) return;
      plan = await r.json();
    } catch { return; }
    window.FridayWindpark?.weg?.();
    if (!window.FridayLage?.offen?.()) window.FridayLage?.open?.({ stumm: true });
    await einrichten();
    schritt = -1; sprechNr = null; stellen = null; sprachZuletzt = 0;
    zuSchritt(0);
    clearInterval(timer);
    timer = setInterval(() => {
      if (!plan) return clearInterval(timer);
      if (Date.now() - sprachZuletzt > 7500 && schritt < plan.schritte.length - 1) zuSchritt(schritt + 1);
    }, 6500);
  }
  function zuSchritt(i) {
    if (!plan || i <= schritt || i >= plan.schritte.length) return;
    for (let k = schritt + 1; k <= i; k++) betrete(k);
    schritt = i;
  }
  // v16.3.0: EIN Modultisch, Teil für Teil aufgebaut (dashboard/solartisch.js), mit eigener Ansage.
  // v17.5.0 (Kevin): nicht mehr von selbst nach dem Park, sondern nur auf Nachfrage („zeig mir, wie du so ein Solarpanel
  // gebaut hast“ → server/src/bauanleitung.js → Aktion solartisch:<planId>).
  const pauseMs = (ms) => new Promise((r) => setTimeout(r, ms));
  async function solarZeigen(id) {
    if (!window.FridaySolartisch) return;
    let p = plan && plan.id === id ? plan : null;
    if (!p) {
      try {
        const r = await fetch(`/api/anlagenplaner/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${token()}` } });
        if (!r.ok) return;
        p = await r.json();
      } catch { return; }
    }
    await pauseMs(400);
    while (window.Friday?.sprichtGerade?.()) await pauseMs(300); // erst die kurze Antwort ausreden lassen
    const text = window.FridaySolartisch.starte(p);
    const stimme = !!document.getElementById("voice-toggle")?.checked && !!window.Friday?.say;
    if (text && stimme) window.Friday.say(text);
  }
  addEventListener("friday-aktionen", (e) => {
    const a = (e.detail?.actions || []).find((x) => typeof x === "string" && x.startsWith("solartisch:"));
    if (a) solarZeigen(a.slice(11));
  });
  function betrete(k) {
    const s = plan.schritte[k];
    if (s.ansicht === "nah") nahAuf(s.ausschnitt || (k <= ersterNah() ? "gebiet" : "park"));
    else { nahZu(); fliegen(k); }
    if (s.karte) karte(s.art, s.karte);
    zeichneBald();
  }
  const ersterNah = () => plan.schritte.findIndex((s) => s.ansicht === "nah");
  function fliegen(k) {
    const g = plan.gegend, b = G()?.basis?.() || 200;
    const off = handy() ? 0 : 0.35;
    if (k === 0) G()?.flug?.([-g.lon - off * 4, -g.lat + 0.4, 0], b * 7, 1600);
    else G()?.flug?.([-g.lon - off, -g.lat + 0.08, 0], b * 32, 1700);
  }

  addEventListener("friday-spricht", (e) => {
    if (!plan) return;
    const d = e.detail || {};
    if (sprechNr == null) {
      const t = String(d.text || "");
      const st = plan.schritte.map((s) => t.indexOf(s.start));
      if (st.filter((x) => x >= 0).length < 3) return; // nicht unsere Ansage
      sprechNr = d.nr; stellen = st;
    } else if (d.nr !== sprechNr) return;
    sprachZuletzt = Date.now();
    const pos = Number(d.stelle) || 0;
    let ziel = 0;
    stellen.forEach((x, i) => { if (x >= 0 && x <= pos + 2) ziel = i; });
    // v17.8.2: Bricht die Stimme vorzeitig ab (stumm, kein Ton), nicht alles überspringen – der Takt baut weiter.
    if (d.ende) { if (schritt >= plan.schritte.length - 1 - 1) ziel = plan.schritte.length - 1; else { ziel = schritt; sprachZuletzt = 0; } }
    zuSchritt(ziel);
  });
  addEventListener("friday-aktionen", (e) => {
    const acts = (e.detail?.actions || []).filter((x) => typeof x === "string");
    const a = acts.find((x) => x.startsWith("anlage:"));
    if (a) { starte(a.slice(7)); return; }
    if (plan && acts.some((x) => /^(fokus:|welttour|land:|steckbrief:|orte:|windpark:)/.test(x))) weg();
  });
  function weg() {
    plan = null; schritt = -1; clearInterval(timer);
    nahZu();
    document.querySelectorAll(".ap-karte").forEach((k) => k.remove());
    zeichneBald();
  }

  // =================================================================== Karten (HUD), vom Server beschrieben
  function karte(id, k) {
    const wrap = document.querySelector("#lage .lage-map-wrap");
    if (!wrap) return;
    const seite = k.seite === "rechts" ? "rechts" : "links";
    if (handy()) wrap.querySelectorAll(".ap-karte").forEach((x) => { if (x.dataset.k !== id) x.remove(); });
    wrap.querySelectorAll(`.ap-karte.${seite}`).forEach((x) => { if (x.dataset.k !== id) { x.classList.add("weg"); setTimeout(() => x.remove(), 400); } });
    let el = wrap.querySelector(`.ap-karte[data-k="${id}"]`);
    if (!el) { el = document.createElement("div"); el.className = `ap-karte ${seite}`; el.dataset.k = id; wrap.append(el); }
    const zeilen = (k.zeilen || []).map(([a, b]) => `<div class="ap-zeile"><span>${esc(a)}</span><b>${esc(b)}</b></div>`).join("");
    const balken = (k.balken || []).map(([a, , f, txt]) => `<div class="ap-bar"><span>${esc(a)}</span><i style="--w:${(Math.max(0, Math.min(1, f)) * 100).toFixed(1)}%"></i><b>${esc(txt)}</b></div>`).join("");
    const test = (k.test || []).map((t, i) => `<div class="ap-test ${t.ok ? "ok" : "bruch"}" style="--d:${i * 0.9}s"><div class="ap-test-name">${esc(t.name)}</div>
      <div class="ap-test-bahn"><i style="--w:${Math.min(100, t.wert * 100 / 1.5).toFixed(1)}%"></i><em style="left:${(100 / 1.5).toFixed(1)}%"></em></div>
      <div class="ap-test-wert">${de(t.wert * 100)} % · ${t.ok ? "hält" : "versagt"}</div></div>`).join("");
    const rechnung = (k.rechnung || []).length ? `<details class="ap-rechnung"${handy() ? "" : " open"}><summary>Rechenweg</summary>${k.rechnung.map((r) => `<div>${esc(r)}</div>`).join("")}</details>` : "";
    el.innerHTML = `<div class="ap-titel">${esc(k.titel)}</div><div class="ap-zahl">${esc(k.zahl)}</div>${k.profil ? profilSvg(k.profil) : ""}${test}${balken}${zeilen}${rechnung}${k.quelle ? `<div class="ap-quelle">${esc(k.quelle)}</div>` : ""}`;
  }
  function profilSvg(p) {
    const w = p.werte || [];
    if (!w.length) return "";
    const W = 280, H = 90, mn = Math.min(0, ...w), mx = Math.max(...w), sx = W / w.length, sy = (H - 16) / (mx - mn || 1);
    const y = (v) => H - 12 - (v - mn) * sy;
    const balken = w.map((v, i) => {
      const cls = (p.laden || []).includes(i) ? "laden" : (p.entladen || []).includes(i) ? "entladen" : "";
      return `<rect class="${cls}" x="${(i * sx + 1).toFixed(1)}" y="${Math.min(y(v), y(0)).toFixed(1)}" width="${(sx - 2).toFixed(1)}" height="${Math.max(1, Math.abs(y(v) - y(0))).toFixed(1)}"/>`;
    }).join("");
    return `<div class="ap-profil-titel">${esc(p.titel || "")} · <span class="laden">laden</span> · <span class="entladen">verkaufen</span></div>
      <svg class="ap-profil" viewBox="0 0 ${W} ${H}"><line x1="0" x2="${W}" y1="${y(0).toFixed(1)}" y2="${y(0).toFixed(1)}"/>${balken}
      <text x="0" y="${H - 1}">0 Uhr</text><text x="${W / 2 - 10}" y="${H - 1}">12</text><text x="${W - 16}" y="${H - 1}">24</text></svg>`;
  }

  // =================================================================== Globus-Ebene
  async function einrichten() {
    if (L) return true;
    try { await G()?.bereit?.(); } catch { /* weiter */ }
    if (!window.FridayLeinwand || !G()) return false;
    L = window.FridayLeinwand.erstelle("lage-anlagencanvas", 6);
    if (!L) return false;
    L.onResize = zeichneBald;
    G().onRedraw(zeichneBald);
    return true;
  }
  let raf = 0;
  function zeichneBald() { if (!raf) raf = requestAnimationFrame(() => { raf = 0; zeichneGlobus(); }); }
  const out = [0, 0];
  function zeichneGlobus() {
    if (!L) return;
    const { ctx, canvas, dpr } = L;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!plan || nah) return;
    const p = L.projektor();
    if (!p) return;
    const punkt = (la, lo, r, farbe) => { if (p(la, lo, out)) { ctx.beginPath(); ctx.arc(out[0], out[1], r * dpr, 0, 7); ctx.fillStyle = farbe; ctx.fill(); } };
    for (const b of plan.bestand?.liste || []) punkt(b.lat, b.lon, b.kw >= 50 || b.mw >= 5 ? 2.6 : 1.6, b.kw >= 50 ? "#3dff9a" : "rgba(255,255,255,.85)");
    for (const u of plan.umspannwerke || []) if (u.kv >= 110 || u.art === "substation") punkt(u.lat, u.lon, 2.2, "#ffd23a");
    // Gegend: Suchgebiet als Quadrat, Puls in der Mitte
    const g = plan.raster || null, halb = g ? g.halbM : plan.halbM || 4000, m = g ? g.mitte : [plan.gegend.lat, plan.gegend.lon];
    const dLa = halb / 110574, dLo = halb / (111320 * Math.cos(m[0] * RAD));
    const ecken = [[m[0] - dLa, m[1] - dLo], [m[0] - dLa, m[1] + dLo], [m[0] + dLa, m[1] + dLo], [m[0] + dLa, m[1] - dLo]];
    ctx.beginPath(); let ok = false;
    ecken.forEach(([la, lo], i) => { if (p(la, lo, out)) { ok = true; i ? ctx.lineTo(out[0], out[1]) : ctx.moveTo(out[0], out[1]); } });
    ctx.closePath();
    const puls = 0.5 + 0.5 * Math.sin(performance.now() / 380);
    if (ok) { ctx.fillStyle = `rgba(255,138,31,${0.10 + 0.08 * puls})`; ctx.fill(); ctx.shadowColor = OR; ctx.shadowBlur = 10 * dpr; ctx.strokeStyle = OR; ctx.lineWidth = 2 * dpr; ctx.stroke(); ctx.shadowBlur = 0; }
    if (p(m[0], m[1], out)) {
      ctx.font = `700 ${13 * dpr}px system-ui, sans-serif`; ctx.textAlign = "center"; ctx.fillStyle = "#fff";
      ctx.fillText(`${plan.titel} · ${plan.gegend.name}`, out[0], out[1] - 16 * dpr);
    }
    if (plan && !nah) requestAnimationFrame(zeichneBald);
  }

  // =================================================================== Nahansicht
  let nah = null;
  const merc = ([la, lo]) => [(lo + 180) / 360, (1 - Math.log(Math.tan(la * RAD) + 1 / Math.cos(la * RAD)) / Math.PI) / 2];
  function ausschnittBox(art) {
    const p = plan;
    let pts;
    if (art === "gebiet") {
      const m = p.raster ? p.raster.mitte : [p.gegend.lat, p.gegend.lon], h = (p.raster ? p.raster.halbM : p.halbM) * 1.02;
      const dLa = h / 110574, dLo = h / (111320 * Math.cos(m[0] * RAD));
      pts = [[m[0] - dLa, m[1] - dLo], [m[0] + dLa, m[1] + dLo]];
    } else if (art === "saeulen") {
      pts = [...(p.saeulen || []), ...(p.trafoLage ? [p.trafoLage] : [])];
    } else {
      pts = [...(p.umriss || []), ...(p.saeulen || [])];
      if (p.uw && p.typ !== "solarpark") pts.push([p.uw.lat, p.uw.lon]);
      if (p.trafoLage) pts.push(p.trafoLage);
    }
    const q = pts.map(merc);
    let x0 = Math.min(...q.map((a) => a[0])), x1 = Math.max(...q.map((a) => a[0])), y0 = Math.min(...q.map((a) => a[1])), y1 = Math.max(...q.map((a) => a[1]));
    const minB = (art === "gebiet" ? 0 : art === "saeulen" ? 70 : p.typ === "ladepark" ? 200 : p.typ === "speicher" ? 320 : 900) / 40075016 / Math.cos((p.mitte?.[0] || p.gegend.lat) * RAD);
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    let bw = Math.max(x1 - x0, minB), bh = Math.max(y1 - y0, minB);
    const rand = art === "gebiet" ? 1 : 1.4;
    bw *= rand; bh *= rand;
    const s = Math.max(bw, bh * 1.25);
    return { x0: cx - s / 2, x1: cx + s / 2, y0: cy - s / 2.5, y1: cy + s / 2.5 };
  }
  function nahAuf(art) {
    const wrap = document.querySelector("#lage .lage-map-wrap");
    if (!wrap) return;
    if (nah && nah.art === art) return;
    let el = nah?.el;
    if (!el) {
      el = document.createElement("div");
      el.id = "ap-nah"; el.className = "ap-nah";
      el.innerHTML = `<canvas></canvas><button type="button" class="ap-x" title="Planer schließen">✕</button><div class="ap-name"></div>`;
      wrap.append(el);
      el.querySelector(".ap-x").addEventListener("click", () => weg());
      requestAnimationFrame(() => el.classList.add("an"));
    }
    el.querySelector(".ap-name").textContent = `${plan.titel} · ${plan.gegend.name}`;
    const box = ausschnittBox(art);
    const BW = handy() ? 1600 : 2400, BH = Math.round(BW * (box.y1 - box.y0) / (box.x1 - box.x0));
    const boden = document.createElement("canvas"); boden.width = BW; boden.height = BH;
    const basis = document.createElement("canvas"); basis.width = BW; basis.height = BH;
    const canvas = el.querySelector("canvas");
    const alt = nah;
    nah = { el, art, canvas, ctx: canvas.getContext("2d"), boden, bctx: boden.getContext("2d"), basis, ...box, BW, BH, start: performance.now(), seit: alt?.seit || {}, wechsel: alt ? performance.now() : 0 };
    nah.zu = ([la, lo]) => { const [mx, my] = merc([la, lo]); return [(mx - box.x0) / (box.x1 - box.x0) * BW, (my - box.y0) / (box.y1 - box.y0) * BH]; };
    nah.mPx = BW / ((box.x1 - box.x0) * 40075016 * Math.cos((plan.mitte?.[0] || plan.gegend.lat) * RAD)); // Pixel je Meter
    luftbild(nah);
    if (!alt) nahLauf();
    zeichneBald();
  }
  function nahZu() {
    if (!nah) return;
    const el = nah.el; nah = null;
    el.classList.remove("an");
    setTimeout(() => el.remove(), 500);
  }
  // v16.3.0 (Kevins Foto: „Warum sind die Ränder schwarz?“): Umland rund um den Plan-Ausschnitt – dasselbe
  // Satellitenbild, gröber und größer (links/rechts je 2 Breiten, nach hinten 4 Höhen), damit der Boden bis zum
  // Horizont reicht statt an der Kante ins Schwarze abzubrechen.
  const UM = { u0: -2, u1: 3, v0: -4, v1: 1.6 };
  function umland(n0) {
    const bw = n0.x1 - n0.x0, bh = n0.y1 - n0.y0;
    const ux0 = n0.x0 + UM.u0 * bw, ux1 = n0.x0 + UM.u1 * bw, uy0 = n0.y0 + UM.v0 * bh, uy1 = n0.y0 + UM.v1 * bh;
    const UW = handy() ? 1100 : 1600, UH = Math.round(UW * (uy1 - uy0) / (ux1 - ux0));
    const c = document.createElement("canvas"); c.width = UW; c.height = UH;
    const g = c.getContext("2d");
    g.fillStyle = "#1c2416"; g.fillRect(0, 0, UW, UH);
    n0.umland = c;
    let z = Math.max(8, Math.min(17, Math.round(Math.log2(UW / ((ux1 - ux0) * 256)))));
    const zahl = (zz) => { const n = 2 ** zz; return (Math.floor(ux1 * n) - Math.floor(ux0 * n) + 1) * (Math.floor(uy1 * n) - Math.floor(uy0 * n) + 1); };
    while (z > 8 && zahl(z) > 90) z--;
    const n = 2 ** z;
    for (let ty = Math.floor(uy0 * n); ty <= Math.floor(uy1 * n); ty++) for (let tx = Math.floor(ux0 * n); tx <= Math.floor(ux1 * n); tx++) {
      const img = new Image();
      img.onload = () => {
        if (nah !== n0) return;
        const dx = (tx / n - ux0) / (ux1 - ux0) * UW, dy = (ty / n - uy0) / (uy1 - uy0) * UH, sz = UW / ((ux1 - ux0) * n);
        g.drawImage(img, dx, dy, sz + 0.6, sz + 0.6);
      };
      img.src = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${((ty % n) + n) % n}/${((tx % n) + n) % n}`;
    }
  }
  // Satellitenbild (Esri World Imagery) als Boden; bis es da ist: dunkles Gelände
  function luftbild(n0) {
    umland(n0);
    const g = n0.basis.getContext("2d");
    g.fillStyle = "#1c2416"; g.fillRect(0, 0, n0.BW, n0.BH);
    const z = Math.max(10, Math.min(18, Math.round(Math.log2(n0.BW / ((n0.x1 - n0.x0) * 256)))));
    const n = 2 ** z;
    const tx0 = Math.floor(n0.x0 * n), tx1 = Math.floor(n0.x1 * n), ty0 = Math.floor(n0.y0 * n), ty1 = Math.floor(n0.y1 * n);
    if ((tx1 - tx0 + 1) * (ty1 - ty0 + 1) > 140) return;
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
      const img = new Image();
      img.onload = () => {
        if (nah !== n0) return;
        const dx = (tx / n - n0.x0) / (n0.x1 - n0.x0) * n0.BW, dy = (ty / n - n0.y0) / (n0.y1 - n0.y0) * n0.BH, s = n0.BW / ((n0.x1 - n0.x0) * n);
        g.drawImage(img, dx, dy, s + 0.6, s + 0.6);
      };
      img.src = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${ty}/${tx}`;
    }
  }
  function nahLauf() {
    if (!nah) return;
    try { nahZeichnen(); } catch (e) { console.warn("Anlagen-Planer:", e); }
    requestAnimationFrame(nahLauf);
  }
  // Sekunden seit Beginn eines Schritts (−1 = noch nicht dran)
  function seit(art) {
    if (!nah || !plan) return -1;
    const i = plan.schritte.findIndex((s) => s.art === art);
    if (i < 0 || schritt < i) return -1;
    if (!nah.seit[art]) nah.seit[art] = performance.now();
    return (performance.now() - nah.seit[art]) / 1000;
  }

  const KLASSE_FARBE = { 1: "rgba(70,230,120,.38)", 2: "rgba(255,70,70,.42)", 3: "rgba(20,90,40,.45)", 4: "rgba(40,120,255,.45)", 5: "rgba(200,80,255,.40)", 6: "rgba(160,160,160,.40)", 7: "rgba(255,200,60,.40)", 8: "rgba(255,120,80,.30)" };
  function zeichneRaster(b, n, anteil) {
    const r = plan.raster; if (!r) return;
    const N = r.n, dLa = r.halbM / 110574, dLo = r.halbM / (111320 * Math.cos(r.mitte[0] * RAD));
    const [ax, ay] = n.zu([r.mitte[0] + dLa, r.mitte[1] - dLo]), [bx, by] = n.zu([r.mitte[0] - dLa, r.mitte[1] + dLo]);
    const cw = (bx - ax) / N, ch = (by - ay) / N, zeilen = Math.floor(N * anteil);
    for (let y = 0; y < zeilen; y++) for (let x = 0; x < N; x++) {
      const k = r.klasse.charCodeAt(y * N + x) - 48;
      if (!k) continue;
      b.fillStyle = KLASSE_FARBE[k] || "rgba(0,0,0,0)";
      b.fillRect(ax + x * cw, ay + y * ch, cw + 0.5, ch + 0.5);
    }
    if (anteil < 1) { b.fillStyle = "rgba(160,255,220,.9)"; b.fillRect(ax, ay + zeilen * ch, bx - ax, Math.max(2, ch * 0.6)); }
  }
  function felderPfad(b, n) {
    const r = plan.raster; if (!r || !plan.felder) return;
    const N = r.n, z = r.zelle, L0 = r.mitte;
    const mx = 111320 * Math.cos(L0[0] * RAD), my = 110574;
    b.beginPath();
    for (const i of plan.felder) {
      const x = -r.halbM + (i % N) * z, y = r.halbM - Math.floor(i / N) * z;
      const [px, py] = n.zu([L0[0] + y / my, L0[1] + x / mx]), [qx, qy] = n.zu([L0[0] + (y - z) / my, L0[1] + (x + z) / mx]);
      b.rect(px, py, qx - px + 0.5, qy - py + 0.5);
    }
  }
  function modulReihen(b, n, anteil) {
    const lay = plan.layout; if (!lay) return;
    const pitch = lay.pitch * n.mPx, tief = Math.max(1, lay.tisch * n.mPx);
    b.save(); felderPfad(b, n); b.clip();
    const ys = plan.felder.map((i) => Math.floor(i / plan.raster.n));
    const r = plan.raster, oben = n.zu([r.mitte[0] + (r.halbM - Math.min(...ys) * r.zelle) / 110574, r.mitte[1]])[1], unten = n.zu([r.mitte[0] + (r.halbM - (Math.max(...ys) + 1) * r.zelle) / 110574, r.mitte[1]])[1];
    const grenze = oben + (unten - oben) * anteil;
    b.fillStyle = "#0d2a5a"; b.strokeStyle = "rgba(150,200,255,.55)"; b.lineWidth = Math.max(0.5, tief * 0.08);
    for (let y = oben; y < Math.min(unten, grenze); y += Math.max(2.5, pitch)) { b.fillRect(0, y, n.BW, tief); if (pitch > 6) b.strokeRect(-2, y, n.BW + 4, tief); }
    b.restore();
  }

  function nahZeichnen() {
    const n = nah, p = plan;
    if (!n || !p) return;
    const jetzt = performance.now(), t = (jetzt - n.start) / 1000;
    const b = n.bctx;
    b.drawImage(n.basis, 0, 0);
    const pfadAus = (ring) => { b.beginPath(); ring.forEach((q, i) => { const [x, y] = n.zu(q); i ? b.lineTo(x, y) : b.moveTo(x, y); }); b.closePath(); };
    const leuchtRand = (ring, farbe = OR, w = 4) => { pfadAus(ring); b.save(); b.shadowColor = farbe; b.shadowBlur = 16; b.strokeStyle = farbe; b.lineWidth = w; b.stroke(); b.restore(); };
    const kreis = (q, r, farbe, rand = null) => { const [x, y] = n.zu(q); b.beginPath(); b.arc(x, y, r, 0, 7); b.fillStyle = farbe; b.fill(); if (rand) { b.lineWidth = 2; b.strokeStyle = rand; b.stroke(); } };
    const uwZeichen = (u) => { if (!u) return; const [x, y] = n.zu([u.lat, u.lon]); b.fillStyle = "#ffd23a"; b.fillRect(x - 9, y - 9, 18, 18); b.strokeStyle = "#111"; b.lineWidth = 2; b.beginPath(); b.moveTo(x - 4, y - 6); b.lineTo(x + 1, y); b.lineTo(x - 2, y); b.lineTo(x + 4, y + 6); b.stroke(); };

    if (p.typ === "solarpark" || p.typ === "speicher") {
      const ts = seit("suche");
      if (ts >= 0) zeichneRaster(b, n, Math.min(1, ts / 4));
      for (const u of p.umspannwerke || []) uwZeichen(u);
      const tf = p.typ === "solarpark" ? seit("flaeche") : seit("suche");
      if (tf >= (p.typ === "speicher" ? 3 : 0) && p.felder) {
        felderPfad(b, n); b.fillStyle = `rgba(255,138,31,${0.18 + 0.1 * Math.sin(t * 3)})`; b.fill();
        if (p.umriss?.length > 2) leuchtRand(p.umriss);
      }
      if (p.typ === "solarpark") {
        const ta = seit("auslegung");
        if (ta >= 0) modulReihen(b, n, Math.min(1, ta / 3));
        const tn = seit("netz");
        if (tn >= 0) {
          const st = p.stationen || [], alle = [p.uebergabe, ...st];
          b.strokeStyle = "rgba(90,220,255,.9)"; b.lineWidth = 3; b.beginPath();
          (p.kabelKanten || []).forEach(([i, j]) => { const A = n.zu(alle[i]), B = n.zu(alle[j]); b.moveTo(A[0], A[1]); b.lineTo(B[0], B[1]); }); b.stroke();
          if (p.uw) { const A = n.zu(p.uebergabe), B = n.zu([p.uw.lat, p.uw.lon]), f = Math.min(1, tn / 2); b.setLineDash([10, 6]); b.lineWidth = 3.5; b.strokeStyle = "#ffd23a"; b.beginPath(); b.moveTo(A[0], A[1]); b.lineTo(A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f); b.stroke(); b.setLineDash([]); }
          st.forEach((q) => { const [x, y] = n.zu(q); b.fillStyle = "#ffd23a"; b.fillRect(x - 6, y - 6, 12, 12); });
          const [ux, uy] = n.zu(p.uebergabe); b.fillStyle = "#fff"; b.fillRect(ux - 8, uy - 8, 16, 16);
        }
      }
    }
    if (p.typ === "ladepark") {
      for (const u of p.umspannwerke || []) uwZeichen(u);
      for (const l of p.bestand.liste || []) kreis([l.lat, l.lon], l.kw >= 50 ? 7 : 4, l.kw >= 50 ? "#3dff9a" : "rgba(255,255,255,.9)", "rgba(0,0,0,.6)");
      const ts = seit("suche");
      if (ts >= 0) (p.suche.kandidaten || []).forEach((k, i) => { if (ts * 30 > i) kreis([k.lat, k.lon], 5, "rgba(255,138,31,.85)", "#fff"); });
      if (seit("standort") >= 0 && p.umriss) { pfadAus(p.umriss); b.fillStyle = "rgba(255,138,31,.22)"; b.fill(); leuchtRand(p.umriss, OR, 5); }
      const tt = seit("technik");
      if (tt >= 0 && p.trafoLage) {
        const T = n.zu(p.trafoLage);
        b.strokeStyle = "rgba(90,220,255,.95)"; b.lineWidth = 3; b.beginPath();
        p.saeulen.forEach((s) => { const S = n.zu(s); b.moveTo(T[0], T[1]); b.lineTo(S[0], S[1]); }); b.stroke();
        if (p.uw) { const U = n.zu([p.uw.lat, p.uw.lon]); b.setLineDash([10, 6]); b.strokeStyle = "#ffd23a"; b.lineWidth = 3; b.beginPath(); b.moveTo(T[0], T[1]); b.lineTo(U[0], U[1]); b.stroke(); b.setLineDash([]); }
      }
    }

    // ---- schräg auf den Bildschirm
    const cv = n.canvas, r = cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
    const W = Math.max(2, Math.round(r.width * dpr)), H = Math.max(2, Math.round(r.height * dpr));
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const ctx = n.ctx;
    const hg = ctx.createLinearGradient(0, 0, 0, H); hg.addColorStop(0, "#040a14"); hg.addColorStop(1, "#0b1a10");
    ctx.fillStyle = hg; ctx.fillRect(0, 0, W, H);
    const tw = n.wechsel ? Math.min(1, (jetzt - n.wechsel) / 900) : 1;
    const neig = Math.min(1, t / 2.2), theta = (48 * (neig * neig * (3 - 2 * neig))) * RAD;
    const proj = perspektive(W, H, n.BW, n.BH, theta);
    // Umland zuerst (etwas dunkler, damit der Plan-Ausschnitt hervorsticht)
    if (n.umland) {
      ctx.globalAlpha = tw * 0.82;
      const U = n.umland, us = 240;
      for (let i = 0; i < us; i++) {
        const f0 = i / us, f1 = (i + 1) / us;
        const v0 = UM.v0 + (UM.v1 - UM.v0) * f0, v1 = UM.v0 + (UM.v1 - UM.v0) * f1;
        const a = proj(UM.u0, v0), c = proj(UM.u1, v0), d = proj(UM.u0, v1);
        if (!a || !c || !d || d[1] < -40 || a[1] > H + 40 || d[1] - a[1] < 0.05) continue;
        ctx.drawImage(U, 0, f0 * U.height, U.width, U.height / us + 0.8, a[0], a[1], c[0] - a[0], d[1] - a[1] + 0.8);
      }
    }
    ctx.globalAlpha = tw;
    const streifen = 200;
    for (let i = 0; i < streifen; i++) {
      const v0 = i / streifen, v1 = (i + 1) / streifen;
      const a = proj(0, v0), c = proj(1, v0), d = proj(0, v1);
      if (!a || !d || d[1] < -40 || a[1] > H + 40) continue;
      ctx.drawImage(n.boden, 0, v0 * n.BH, n.BW, n.BH / streifen + 0.8, a[0], a[1], c[0] - a[0], d[1] - a[1] + 0.8);
    }
    const fog = ctx.createLinearGradient(0, 0, 0, H * 0.5); fog.addColorStop(0, "rgba(3,8,16,.95)"); fog.addColorStop(1, "rgba(3,8,16,0)");
    ctx.fillStyle = fog; ctx.fillRect(0, 0, W, H * 0.5);
    // ---- stehende Dinge (nach Tiefe sortiert)
    const dinge = [];
    const aufs = (q) => { const [x, y] = n.zu(q); const s = proj(x / n.BW, y / n.BH); return s; };
    if (p.typ === "ladepark") {
      const tsim = seit("simulation");
      if (tsim >= 0) p.saeulen.forEach((q, i) => { const s = aufs(q); if (s) dinge.push({ y: s[1], f: () => saeule(ctx, s, i, tsim, t) }); });
      if (seit("technik") >= 0 && p.trafoLage) { const s = aufs(p.trafoLage); if (s) dinge.push({ y: s[1], f: () => kiste(ctx, s, 2.6, 2.4, 2.2, "#d9dde3", "#9aa3ad") }); }
    }
    if (p.typ === "speicher") {
      const tt = seit("technik");
      if (tt >= 0) containerReihen(p, n).forEach((q, i) => { if (tt * 18 < i) return; const s = aufs(q); if (s) dinge.push({ y: s[1], f: () => kiste(ctx, s, 6.06, 2.44, 2.6, "#f1f3f5", "#b8c0c8", i % 4 === 0) }); });
      if (seit("suche") >= 0 && p.uw) { const s = aufs([p.uw.lat, p.uw.lon]); if (s) dinge.push({ y: s[1], f: () => mast(ctx, s) }); }
    }
    if (p.typ === "solarpark" && seit("netz") >= 0 && p.uw && p.hv) { const s = aufs([p.uw.lat, p.uw.lon]); if (s) dinge.push({ y: s[1], f: () => mast(ctx, s) }); }
    dinge.sort((a, c) => a.y - c.y).forEach((d) => d.f());
    ctx.globalAlpha = 1;
    function kiste(c, s, lx, ly, hz, hell, dunkel, licht = false) {
      const m = s[2] * n.mPx / n.BW; // Bildschirm-Pixel je Meter
      const w = lx * m, d = ly * m * 0.5, h = hz * m;
      c.fillStyle = dunkel; c.fillRect(s[0] - w / 2, s[1] - h, w, h);
      c.fillStyle = hell; c.beginPath(); c.moveTo(s[0] - w / 2, s[1] - h); c.lineTo(s[0] + w / 2, s[1] - h); c.lineTo(s[0] + w / 2 + d * 0.3, s[1] - h - d); c.lineTo(s[0] - w / 2 + d * 0.3, s[1] - h - d); c.closePath(); c.fill();
      if (licht) { c.fillStyle = `rgba(61,255,154,${0.5 + 0.5 * Math.sin(t * 4)})`; c.fillRect(s[0] - w * 0.4, s[1] - h * 0.7, Math.max(1, w * 0.06), Math.max(1, h * 0.2)); }
    }
    function mast(c, s) {
      const m = s[2] * n.mPx / n.BW, h = Math.max(14, 30 * m);
      c.strokeStyle = "#e6e9ee"; c.lineWidth = Math.max(1, h * 0.04);
      c.beginPath(); c.moveTo(s[0] - h * 0.18, s[1]); c.lineTo(s[0], s[1] - h); c.lineTo(s[0] + h * 0.18, s[1]); c.moveTo(s[0] - h * 0.3, s[1] - h * 0.75); c.lineTo(s[0] + h * 0.3, s[1] - h * 0.75); c.stroke();
      c.fillStyle = "#ffd23a"; c.font = `700 ${Math.max(10, h * 0.28)}px system-ui`; c.textAlign = "center"; c.fillText(`${de(p.uw.kv || 110)} kV`, s[0], s[1] - h - 4);
    }
    function saeule(c, s, i, ts, tt) {
      const m = s[2] * n.mPx / n.BW, h = Math.max(10, 2.4 * m), w = Math.max(3, 0.8 * m);
      if (ts * 3 < i * 0.4) return;
      c.fillStyle = "#e9edf2"; c.fillRect(s[0] - w / 2, s[1] - h, w, h);
      c.fillStyle = "#3dff9a"; c.fillRect(s[0] - w / 2, s[1] - h, w, h * 0.12);
      // Auto kommt, lädt, fährt (versetzt je Säule)
      const zyklus = (tt * 0.25 + i * 0.37) % 1;
      if (zyklus < 0.75) {
        const auto = Math.min(1, zyklus * 8), aw = 4.6 * m, ah = 1.5 * m;
        c.fillStyle = ["#d8262e", "#f5f5f5", "#1d4fbf", "#222", "#8a8f96"][i % 5];
        c.globalAlpha = Math.min(1, auto) * (c.globalAlpha || 1);
        c.fillRect(s[0] + w, s[1] - ah, aw * 0.5, ah);
        c.globalAlpha = 1;
        c.fillStyle = "#3dff9a"; c.font = `700 ${Math.max(9, m * 1.1)}px system-ui`; c.textAlign = "left";
        if (m > 6) c.fillText(`${Math.round(20 + zyklus * 100)} %`, s[0] + w + 2, s[1] - ah - 3);
      }
    }
  }
  function containerReihen(p, n) {
    const anz = p.technik?.container || 0, um = p.umriss;
    if (!anz || !um?.length) return [];
    const lats = um.map((q) => q[0]), lons = um.map((q) => q[1]);
    const la0 = Math.min(...lats), la1 = Math.max(...lats), lo0 = Math.min(...lons), lo1 = Math.max(...lons);
    const mx = 111320 * Math.cos(la0 * RAD), my = 110574;
    const sx = 9.06 / mx, sy = 8.44 / my, out2 = [];
    for (let la = la1 - sy; la > la0 && out2.length < anz; la -= sy) for (let lo = lo0 + sx; lo < lo1 && out2.length < anz; lo += sx) out2.push([la, lo]);
    void n;
    return out2;
  }
  // Boden (u, v ∈ 0..1, v = 0 Norden) → Bildschirm [x, y, Maßstab]
  function perspektive(W, H, BW, BH, theta) {
    const asp = BH / BW, cam = 1.6, hoch = H > W * 1.2;
    const S = hoch ? W * 1.05 : Math.min(W * 0.95, H * 1.5);
    return (u, v) => {
      const gx = u - 0.5, gy = (v - 0.5) * asp;
      const tiefe = cam - gy * Math.sin(theta);
      if (tiefe <= 0.25) return null;
      const k = cam / tiefe;
      return [W / 2 + gx * S * k, H * (hoch ? 0.42 : 0.52) + gy * Math.cos(theta) * S * k, k * S];
    };
  }

  const lage = $("lage");
  if (lage && window.MutationObserver) new MutationObserver(() => { if (plan && lage.classList.contains("hidden")) weg(); }).observe(lage, { attributes: true, attributeFilter: ["class"] });

  window.FridayAnlagen = { starte, weg, schritt: (i) => zuSchritt(i), zustand: () => ({ schritt, art: plan?.schritte[schritt]?.art, plan: plan?.id, typ: plan?.typ }) };
})();
