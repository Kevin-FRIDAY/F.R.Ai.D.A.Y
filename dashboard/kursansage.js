// F.R.Ai.D.A.Y Markt-Ansage (v11.2.0): Redet Friday über den Markt, ist immer das Fenster offen, über das sie gerade spricht.
// „Gold ist stark“ → Gold-Fenster. „Der Dollar schwankt“ → Dollar-Fenster. „Euro gegen Dollar“ → beide nebeneinander.
// Der Server schickt Satz für Satz, welche Märkte darin vorkommen (data.marktansage). Die Stimme meldet über das Ereignis
// „friday-spricht“ (app.js say()), wo sie gerade ist. Antippen eines Fensters öffnet das große Kurs-Fenster (kursfenster.js).
(() => {
  "use strict";
  const F = window.Friday || {};
  const api = F.api;
  if (!api) return;
  const esc = F.escapeHtml || ((s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])));
  const fmt = (v) => (v == null || !Number.isFinite(v) ? "–" : v.toLocaleString("de-DE", { maximumFractionDigits: Math.abs(v) >= 1000 ? 0 : Math.abs(v) < 10 ? 4 : 2 }));
  const pz = (v) => (v == null || !Number.isFinite(v) ? "" : `${v >= 0 ? "+" : "−"}${Math.abs(v).toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} %`);
  const kl = (v) => (v == null || !Number.isFinite(v) ? "" : v >= 0 ? "pos" : "neg");
  const wsym = (w) => ({ USD: "$", EUR: "€", GBP: "£", JPY: "¥", CHF: "CHF" }[w] ?? (w || ""));
  const RING = { "GC=F": "Au", "SI=F": "Ag", "PL=F": "Pt", "PA=F": "Pd", "EURUSD=X": "€", "DX-Y.NYB": "$", "BTC-USD": "₿", "ETH-USD": "Ξ", "BZ=F": "Öl", "CL=F": "Öl" };
  const MAX = () => (window.matchMedia?.("(max-width: 760px)").matches ? 2 : 3);

  const css = document.createElement("style");
  css.textContent = `
  #kursansage { position: fixed; left: 50%; top: clamp(64px, 11vh, 120px); transform: translateX(-50%); z-index: 940; display: flex; gap: 14px;
    align-items: stretch; justify-content: center; pointer-events: none; width: min(1040px, 96vw); }
  #kursansage .ka-karte { pointer-events: auto; position: relative; flex: 1 1 0; min-width: 0; max-width: 340px; padding: 14px 16px 12px; border-radius: 16px; cursor: pointer;
    --ka: var(--cyan, #ff8a1e); color: var(--text, #eee);
    background: linear-gradient(160deg, rgba(255,138,30,.10), rgba(0,0,0,.55) 50%), rgba(8,6,4,.92); border: 1px solid color-mix(in srgb, var(--ka) 50%, transparent);
    box-shadow: 0 0 34px color-mix(in srgb, var(--ka) 22%, transparent), 0 12px 40px rgba(0,0,0,.5); backdrop-filter: blur(10px);
    transition: opacity .35s ease, transform .35s ease; opacity: 0; transform: translateY(-14px) scale(.96); }
  #kursansage .ka-karte.da { opacity: 1; transform: none; }
  #kursansage .ka-karte.weg { opacity: 0; transform: translateY(-10px) scale(.94); pointer-events: none; }
  #kursansage .ka-karte.spricht { border-color: var(--ka); box-shadow: 0 0 46px color-mix(in srgb, var(--ka) 38%, transparent), 0 12px 40px rgba(0,0,0,.5); }
  #kursansage .ka-kopf { display: flex; align-items: center; gap: 10px; padding-right: 22px; }
  #kursansage .ka-ring { width: 34px; height: 34px; border-radius: 50%; flex: none; display: grid; place-items: center; font: 700 13px ui-monospace, Menlo, monospace; color: #1a1002;
    background: radial-gradient(circle at 35% 30%, #fff, var(--ka) 55%, #3a1d02); box-shadow: 0 0 12px color-mix(in srgb, var(--ka) 55%, transparent); }
  #kursansage .ka-ring.gold { background: radial-gradient(circle at 35% 30%, #fff6d8, #ffd36b 35%, #c98a12 75%, #6b4405); }
  #kursansage .ka-name { flex: 1; min-width: 0; }
  #kursansage .ka-name b { display: block; font: 700 16px/1.15 var(--font-head, ui-monospace, Menlo, monospace); letter-spacing: .04em; color: #fff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  #kursansage .ka-name small { font: 10px ui-monospace, Menlo, monospace; letter-spacing: .1em; color: var(--muted, #a99); }
  #kursansage .ka-x { position: absolute; top: 8px; right: 8px; width: 24px; height: 24px; border-radius: 50%; border: 1px solid var(--line, rgba(255,255,255,.15));
    background: rgba(0,0,0,.4); color: var(--muted, #bbb); cursor: pointer; font: 12px/1 system-ui, sans-serif; }
  #kursansage .ka-preis { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 10px; margin: 10px 0 6px; }
  #kursansage .ka-preis b { font: 700 22px/1 ui-monospace, Menlo, monospace; color: #fff; white-space: nowrap; }
  #kursansage .ka-preis em { white-space: nowrap; }
  #kursansage .ka-preis em { font: 600 12px ui-monospace, Menlo, monospace; font-style: normal; }
  #kursansage .pos { color: #4dffa6; } #kursansage .neg { color: #ff5d6c; }
  #kursansage canvas { display: block; width: 100%; height: 78px; border-radius: 10px; background: rgba(0,0,0,.35); }
  #kursansage .ka-fuss { display: flex; justify-content: space-between; margin-top: 6px; font: 10.5px ui-monospace, Menlo, monospace; color: var(--muted, #999); letter-spacing: .06em; }
  #kursansage .ka-vs { pointer-events: none; align-self: center; font: 700 13px ui-monospace, Menlo, monospace; letter-spacing: .2em; color: var(--cyan, #ff8a1e);
    text-shadow: 0 0 12px var(--cyan, #ff8a1e); }
  @media (max-width: 760px) { #kursansage { top: 70px; gap: 8px; } #kursansage .ka-karte { padding: 11px 12px 10px; } #kursansage .ka-preis b { font-size: 17px; }
    #kursansage canvas { height: 58px; } #kursansage .ka-vs { display: none; } }`;
  document.head.appendChild(css);

  const buehne = document.createElement("div");
  buehne.id = "kursansage";
  buehne.setAttribute("aria-live", "polite");
  document.body.appendChild(buehne);

  const daten = new Map(); // symbol → Promise der Kurs-Daten (1 Monat)
  const karten = new Map(); // symbol → Element
  let plan = null; // { saetze, maerkte, nr, satz, notfall }

  function lade(sym) {
    if (!daten.has(sym)) {
      const p = (async () => {
        const r = await api(`/api/marktplus/markt?symbol=${encodeURIComponent(sym)}&zeitraum=1M`);
        const d = await r.json().catch(() => ({}));
        if (!r.ok || d.ok === false) throw new Error(d.error || `Fehler ${r.status}`);
        return d;
      })();
      daten.set(sym, p);
      p.catch(() => setTimeout(() => daten.delete(sym), 30000));
      setTimeout(() => daten.delete(sym), 5 * 60000);
    }
    return daten.get(sym);
  }

  function zeichne(cv, punkte) {
    const r = cv.getBoundingClientRect();
    if (!r.width || punkte.length < 2) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
    const g = cv.getContext("2d");
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const W = r.width, H = r.height, P = 6;
    const ys = punkte.map((p) => p[1]);
    const lo = Math.min(...ys), hi = Math.max(...ys), sp = hi - lo || 1;
    const x = (i) => P + (i / (punkte.length - 1)) * (W - 2 * P);
    const y = (v) => P + (1 - (v - lo) / sp) * (H - 2 * P);
    const steigt = ys.at(-1) >= ys[0];
    const grad = g.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, steigt ? "rgba(77,255,166,.22)" : "rgba(255,93,108,.22)"); grad.addColorStop(1, "rgba(0,0,0,0)");
    g.beginPath(); ys.forEach((v, i) => (i ? g.lineTo(x(i), y(v)) : g.moveTo(x(i), y(v))));
    g.lineTo(x(ys.length - 1), H); g.lineTo(x(0), H); g.closePath(); g.fillStyle = grad; g.fill();
    // Stück für Stück grün (plus) und rot (minus), wie im großen Kurs-Fenster
    g.lineWidth = 1.8; g.lineCap = "round"; g.shadowBlur = 6;
    for (let i = 1; i < ys.length; i++) {
      const f = ys[i] >= ys[i - 1] ? "#4dffa6" : "#ff5d6c";
      g.strokeStyle = f; g.shadowColor = f;
      g.beginPath(); g.moveTo(x(i - 1), y(ys[i - 1])); g.lineTo(x(i), y(ys[i])); g.stroke();
    }
    g.shadowBlur = 0; g.fillStyle = "#fff";
    g.beginPath(); g.arc(x(ys.length - 1), y(ys.at(-1)), 2.6, 0, Math.PI * 2); g.fill();
  }

  function karte(m) {
    if (karten.has(m.symbol)) return karten.get(m.symbol);
    const el = document.createElement("div");
    el.className = "ka-karte";
    el.dataset.sym = m.symbol;
    el.title = "Antippen: großes Kurs-Fenster";
    el.innerHTML = `<button type="button" class="ka-x" aria-label="Schließen">✕</button>
      <div class="ka-kopf"><span class="ka-ring ${m.symbol === "GC=F" ? "gold" : ""}">${esc(RING[m.symbol] || String(m.name || m.symbol).replace(/[^A-Za-zÄÖÜäöü0-9]/g, "").slice(0, 2).toUpperCase())}</span>
      <div class="ka-name"><b>${esc(m.name || m.symbol)}</b><small>${esc(m.symbol)}</small></div></div>
      <div class="ka-preis"><b>…</b><em></em></div><canvas></canvas><div class="ka-fuss"><span class="ka-monat">1 MONAT</span><span>MEHR ›</span></div>`;
    el.querySelector(".ka-x").addEventListener("click", (e) => { e.stopPropagation(); weg(m.symbol); });
    el.addEventListener("click", () => window.FridayKurs?.open(m.symbol));
    karten.set(m.symbol, el);
    lade(m.symbol).then((d) => {
      if (!el.isConnected && !karten.has(m.symbol)) return;
      const jetzt = d.jetzt, ch = d.tag?.veraenderung, mon = d.verlauf?.veraenderung;
      el.querySelector(".ka-preis").innerHTML = `<b>${esc(`${fmt(jetzt)} ${wsym(d.waehrung)}`.trim())}</b><em class="${kl(ch)}">${esc(ch == null ? "" : `${pz(ch)} heute`)}</em>`;
      el.querySelector(".ka-monat").innerHTML = `1 MONAT <span class="${kl(mon)}">${esc(pz(mon))}</span>`;
      const pk = (d.verlauf?.punkte || []).map((p) => [p[0], p[4]]).filter((p) => Number.isFinite(p[1]));
      el._punkte = pk;
      requestAnimationFrame(() => zeichne(el.querySelector("canvas"), pk));
    }).catch((err) => {
      el.querySelector(".ka-preis").innerHTML = `<em>${esc(err.message || "Kurs gerade nicht erreichbar")}</em>`;
    });
    return el;
  }

  function weg(sym) {
    const el = karten.get(sym);
    karten.delete(sym);
    if (!el) return;
    el.classList.remove("da", "spricht"); el.classList.add("weg");
    setTimeout(() => { el.remove(); ordneVs(); }, 380);
  }

  function ordneVs() {
    buehne.querySelectorAll(".ka-vs").forEach((v) => v.remove());
    const da = [...buehne.querySelectorAll(".ka-karte:not(.weg)")];
    if (da.length === 2 && plan?.vergleich) da[0].after(Object.assign(document.createElement("span"), { className: "ka-vs", textContent: "VS" }));
  }

  /** Zeigt genau diese Märkte (in dieser Reihenfolge), alles andere geht zu. */
  function zeige(symbole, { vergleich = false } = {}) {
    const liste = symbole.slice(0, MAX());
    const info = new Map((plan?.maerkte || []).map((m) => [m.symbol, m]));
    for (const sym of [...karten.keys()]) if (!liste.includes(sym)) weg(sym);
    if (plan) plan.vergleich = vergleich && liste.length > 1;
    liste.forEach((sym) => {
      const el = karte(info.get(sym) || { symbol: sym, name: sym });
      if (!el.isConnected) { buehne.appendChild(el); requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add("da"))); }
      el.classList.add("spricht");
      if (el._punkte) requestAnimationFrame(() => zeichne(el.querySelector("canvas"), el._punkte));
    });
    // Reihenfolge wie gesprochen
    liste.forEach((sym) => buehne.appendChild(karten.get(sym)));
    ordneVs();
  }

  const norm = (s) => String(s || "").toLowerCase().replace(/[^a-zäöüß0-9]+/g, " ").trim();
  /** Welcher Server-Satz wird gerade gesprochen? (Gesprochener Text kann „Haha!“ usw. enthalten, darum über den Inhalt.) */
  function satzBei(text, stelle) {
    const t = String(text || "");
    const vor = t.slice(0, stelle + 1);
    const a = Math.max(vor.search(/[^.!?…]*$/), 0);
    const rest = t.slice(stelle);
    const e = rest.search(/[.!?…](\s|$)/);
    const gesprochen = norm(t.slice(a, e < 0 ? t.length : stelle + e + 1));
    if (!gesprochen) return -1;
    let best = -1, bestWert = 0;
    plan.saetze.forEach((s, i) => {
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
    if (plan.nr == null) plan.nr = d.nr; // die erste Ansage nach dem Start ist unsere
    if (d.nr !== plan.nr) return;
    clearTimeout(plan.notfall);
    // v17.10.0: Fertig geredet → Fenster wieder zu (Kevin: öffnen, solange sie davon spricht, danach schließen).
    if (d.ende) { buehne.querySelectorAll(".ka-karte").forEach((k) => k.classList.remove("spricht")); plan.fertig = true; const p = plan; setTimeout(() => { if (plan === p) close(); }, 2500); return; }
    const i = satzBei(d.text, d.stelle);
    if (i < 0 || i === plan.satz) return;
    plan.satz = i;
    const s = plan.saetze[i].s;
    if (s.length) zeige(s, { vergleich: s.length > 1 });
    else zeige([]); // v17.10.0: Satz ohne Markt → Fenster zu, beim nächsten Markt geht dessen Fenster auf
  }
  window.addEventListener("friday-spricht", beimSprechen);

  /**
   * data.marktansage = { saetze:[{t, s:[symbol]}], maerkte:[{symbol,name,gruppe}] }.
   * stimme=false (stumm): gleich alle genannten Märkte zeigen.
   */
  function start(ma, { stimme = true } = {}) {
    if (!ma?.saetze?.length || !ma.maerkte?.length) return false;
    if (plan) clearTimeout(plan.notfall);
    plan = { saetze: ma.saetze, maerkte: ma.maerkte, nr: null, satz: -1, vergleich: false };
    ma.maerkte.forEach((m) => lade(m.symbol).catch(() => {})); // vorladen, damit das Fenster sofort Zahlen hat
    const erster = ma.saetze.find((s) => s.s.length)?.s || [];
    if (!stimme) { zeige(ma.maerkte.map((m) => m.symbol), { vergleich: ma.maerkte.length === 2 }); return true; }
    zeige([]);
    // Kommt keine Stimme (iPhone gesperrt, Stimme hängt): nach 4 s der Reihe nach zeigen.
    plan.notfall = setTimeout(() => {
      if (!plan || plan.nr != null) return;
      const mitMarkt = plan.saetze.filter((s) => s.s.length);
      mitMarkt.forEach((s, i) => setTimeout(() => { if (plan && plan.nr == null) zeige(s.s, { vergleich: s.s.length > 1 }); }, i * 2600));
      if (!mitMarkt.length && erster.length) zeige(erster);
    }, 4000);
    return true;
  }

  function close() { if (plan) clearTimeout(plan.notfall); plan = null; [...karten.keys()].forEach(weg); }
  window.addEventListener("resize", () => karten.forEach((el) => el._punkte && zeichne(el.querySelector("canvas"), el._punkte)));

  window.FridayKursAnsage = { start, close, zeige, zustand: () => ({ offen: [...karten.keys()], satz: plan?.satz ?? -1, nr: plan?.nr ?? null, vergleich: Boolean(plan?.vergleich) }) };
})();
