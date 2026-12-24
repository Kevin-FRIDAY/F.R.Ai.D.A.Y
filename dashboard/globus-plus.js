// Globus Plus (v8.10.0): Zeitraffer, Entfernung mit Linie, Ländervergleich, Ansicht per Sprache, Bildschirmschoner.
// Hängt sich an den Weltgeschehen-Globus (window.FridayGlobus aus lagezentrum.js). Alles wird per Sprache gestartet
// (Aktionen vom Server, server/src/globus-plus.js) – keine neuen Knöpfe auf dem Globus, Kevins Wunsch.
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const F = () => window.Friday || {};
  const G = () => window.FridayGlobus;
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const json = async (url) => { const r = await F().api(url); if (!r.ok) throw new Error(`Fehler ${r.status}`); return r.json(); };
  const nf = (v, d = 0) => Number(v).toLocaleString("de-DE", { maximumFractionDigits: d });
  const RAD = Math.PI / 180;
  const lageOffen = () => Boolean(window.FridayLage?.offen?.());
  const lageAuf = () => { if (!lageOffen()) window.FridayLage?.open?.({ stumm: true }); };
  // Ein einziger Zeichen-Haken im Globus; die aktuellen Ebenen tragen sich hier ein (sonst sammeln sich Haken an).
  const zeichner = new Map();
  let hakenDa = false;
  const bereit = async () => {
    lageAuf();
    await G()?.bereit?.();
    if (!G()?.projektion?.()) return null;
    if (!hakenDa) { hakenDa = true; G().onRedraw(() => { for (const f of zeichner.values()) { try { f(); } catch { /* Ebene optional */ } } }); }
    return G();
  };
  const warte = (ms) => new Promise((r) => setTimeout(r, ms));

  // Eigene Ebene im Globus-SVG (über allem, unter den Fenstern).
  function ebene() {
    const svg = $("lage-map");
    if (!svg) return null;
    let g = $("lage-plus");
    if (!g) { g = G().el("g", { id: "lage-plus" }); svg.append(g); }
    else if (g.nextSibling) svg.append(g); // immer ganz oben
    return g;
  }
  // Blickwinkel, damit beide Punkte ins Bild passen (Mitte des Großkreises, Zoom nach Abstand).
  function blickAuf(a, b) {
    const d3 = G().d3();
    // Am breiten Bildschirm liegt rechts die Karte: Blick etwas zum Ziel schieben, damit beide Punkte frei bleiben.
    const breit = innerWidth > 900;
    const mitte = d3.geoInterpolate([a.lon, a.lat], [b.lon, b.lat])(breit ? 0.6 : 0.5);
    const grad = d3.geoDistance([a.lon, a.lat], [b.lon, b.lat]) / RAD;
    const faktor = Math.max(0.95, Math.min(7, 0.78 / Math.sin(Math.min(80, grad / 2 + 7) * RAD)));
    // Sichtbare Breite (in viewBox-Einheiten): am iPhone schneidet "slice" links und rechts viel ab.
    const svg = $("lage-map"), r = svg?.getBoundingClientRect();
    const slice = /slice/.test(svg?.getAttribute("preserveAspectRatio") || "");
    const sichtW = r && r.height && slice ? Math.min(960, 500 * (r.width / r.height)) : 960;
    const passt = (sichtW * (breit ? 0.3 : 0.4)) / Math.max(0.05, Math.sin(Math.min(90, grad * 0.6) * RAD));
    return { rot: [-mitte[0], -mitte[1], 0], scale: Math.min(G().basis() * faktor, Math.max(G().basis() * 0.45, passt)), mitte };
  }

  // =================================================================== Karte (schwebendes Feld)
  let karteEl = null;
  function karte(html, klasse = "") {
    karteZu();
    const wrap = document.querySelector("#lage .lage-map-wrap");
    if (!wrap) return null;
    karteEl = document.createElement("div");
    karteEl.className = `gp-karte ${klasse}`;
    karteEl.innerHTML = html;
    wrap.append(karteEl);
    requestAnimationFrame(() => karteEl?.classList.add("da"));
    return karteEl;
  }
  function karteZu() { karteEl?.remove(); karteEl = null; }

  // =================================================================== Entfernung
  let linie = null;
  function linieAus() {
    if (!linie) return;
    cancelAnimationFrame(linie.raf);
    zeichner.delete("linie");
    linie.g?.remove();
    linie = null;
    karteZu();
  }
  async function linieZeigen(teile) {
    const [la1, lo1, n1, la2, lo2, n2, km, min] = teile;
    const a = { lat: Number(la1), lon: Number(lo1), name: n1 }, b = { lat: Number(la2), lon: Number(lo2), name: n2 };
    if (![a.lat, a.lon, b.lat, b.lon].every(Number.isFinite)) return;
    allesAus();
    const glob = await bereit();
    if (!glob) return;
    const d3 = glob.d3(), el = glob.el;
    const g = el("g", { class: "gp-linie" });
    const bahn = el("path", { class: "gp-bahn", pathLength: "1" });
    const leuchten = el("path", { class: "gp-bahn-glow", pathLength: "1" });
    const flieger = el("g", { class: "gp-flieger" });
    flieger.append(el("circle", { r: 7, class: "gp-flieger-glow" }), Object.assign(el("text", { class: "gp-flieger-sym", "text-anchor": "middle", "dominant-baseline": "central" }), { textContent: "✈" }));
    const punkt = (o) => { const p = el("g", { class: "gp-endpunkt" }); p.append(el("circle", { r: 9, class: "gp-ring" }), el("circle", { r: 3.6 })); const t = el("text", { class: "gp-name", y: -12, "text-anchor": "middle" }); t.textContent = o.name; p.append(t); return p; };
    const pa = punkt(a), pb = punkt(b);
    const mitteTxt = el("text", { class: "gp-mitte", "text-anchor": "middle" });
    mitteTxt.textContent = `${nf(Math.round(Number(km) / (Number(km) >= 1000 ? 100 : 10)) * (Number(km) >= 1000 ? 100 : 10))} km`;
    g.append(leuchten, bahn, pa, pb, flieger, mitteTxt);
    ebene()?.append(g);
    const geo = { type: "LineString", coordinates: [[a.lon, a.lat], [b.lon, b.lat]] };
    const weg = d3.geoInterpolate([a.lon, a.lat], [b.lon, b.lat]);
    const start = performance.now();
    linie = { g, raf: 0, zeichnen: null };
    const sichtbar = (o) => glob.visible(o[0], o[1]);
    const setze = (node, ll) => {
      if (!sichtbar(ll)) { node.style.display = "none"; return null; }
      const p = glob.projektion()(ll);
      node.style.display = "";
      node.setAttribute("transform", `translate(${p[0].toFixed(1)},${p[1].toFixed(1)})`);
      return p;
    };
    linie.zeichnen = () => {
      const pfad = glob.pfad();
      const d = pfad(geo) || "";
      bahn.setAttribute("d", d); leuchten.setAttribute("d", d);
      setze(pa, [a.lon, a.lat]); setze(pb, [b.lon, b.lat]);
      setze(mitteTxt, weg(0.5));
    };
    zeichner.set("linie", linie.zeichnen);
    linie.zeichnen();
    // Flugzeug fliegt immer wieder die Strecke ab (Richtung = nächster Punkt auf dem Großkreis).
    const flug = (now) => {
      if (!linie) return;
      const t = ((now - start - 1600) / 5200) % 1;
      if (t >= 0) {
        const p0 = weg(t), p1 = weg(Math.min(1, t + 0.01));
        const s0 = setze(flieger, p0);
        if (s0 && sichtbar(p1)) {
          const s1 = glob.projektion()(p1);
          const w = Math.atan2(s1[1] - s0[1], s1[0] - s0[0]) / RAD;
          flieger.setAttribute("transform", `translate(${s0[0].toFixed(1)},${s0[1].toFixed(1)}) rotate(${w.toFixed(1)})`);
        }
      } else flieger.style.display = "none";
      linie.raf = requestAnimationFrame(flug);
    };
    linie.raf = requestAnimationFrame(flug);
    const { rot, scale } = blickAuf(a, b);
    glob.flug(rot, scale, 1600);
    const zeit = Number(min) > 0 ? `<div class="gp-zeile"><span>✈ Flugzeit (grob)</span><b>${esc(dauerKurz(Number(min)))}</b></div>` : "";
    karte(`<div class="gp-tag">📏 Entfernung</div>
      <div class="gp-titel">${esc(a.name)} → ${esc(b.name)}</div>
      <div class="gp-zeile"><span>Luftlinie</span><b>${nf(Number(km))} km</b></div>${zeit}
      <div class="gp-quelle">Großkreis über die Erdkugel · Flugzeit ohne Umsteigen geschätzt (830 km/h + 30 Min.)</div>`, "gp-entfernung");
  }
  const dauerKurz = (min) => (min < 60 ? `${min} Min.` : `${Math.floor(min / 60)} Std. ${Math.round(min % 60) ? `${Math.round(min % 60)} Min.` : ""}`.trim());

  // =================================================================== Ländervergleich
  let vergleich = null;
  function vergleichAus() {
    if (!vergleich) return;
    clearInterval(vergleich.uhr);
    zeichner.delete("vergleich");
    document.querySelectorAll(".land.gp-va, .land.gp-vb").forEach((n) => n.classList.remove("gp-va", "gp-vb"));
    vergleich = null;
    karteZu();
  }
  async function vergleichZeigen(idA, idB) {
    allesAus();
    const glob = await bereit();
    if (!glob) return;
    vergleich = { a: idA, b: idB, uhr: 0 };
    const markieren = () => {
      if (!vergleich) return;
      document.querySelectorAll(`.land[data-id="${vergleich.a}"]`).forEach((n) => n.classList.add("gp-va"));
      document.querySelectorAll(`.land[data-id="${vergleich.b}"]`).forEach((n) => n.classList.add("gp-vb"));
    };
    zeichner.set("vergleich", markieren);
    markieren();
    // Zu beiden Ländern drehen (Mitte zwischen den Hauptteilen).
    const d3 = glob.d3();
    const mitteVon = (id) => { const f = glob.landUmriss(id); try { const c = d3.geoCentroid(glob.hauptteil(f) || f); return { lon: c[0], lat: c[1] }; } catch { return null; } };
    const ma = mitteVon(idA), mb = mitteVon(idB);
    if (ma && mb) { const { rot, scale } = blickAuf(ma, mb); glob.flug(rot, Math.min(scale, glob.basis() * 3.2), 1600); }
    const k = karte(`<div class="gp-tag">⚖ Ländervergleich</div><div class="gp-lade">Lade Zahlen der Weltbank …</div>`, "gp-vergleich");
    let d;
    try { d = await json(`/api/globus/vergleich?a=${encodeURIComponent(idA)}&b=${encodeURIComponent(idB)}`); }
    catch { if (k && vergleich) k.querySelector(".gp-lade").textContent = "Die Länderdaten kommen gerade nicht durch."; return; }
    if (!vergleich || karteEl !== k) return;
    const A = d.a, B = d.b;
    const zahl = (x) => x?.wert;
    const zeile = (titel, va, vb, fmt, jahr) => {
      if (va == null && vb == null) return "";
      const max = Math.max(va || 0, vb || 0) || 1;
      const balken = (v, cls) => `<i class="${cls}" style="width:${v ? Math.max(3, (v / max) * 100).toFixed(1) : 0}%"></i>`;
      return `<div class="gp-vz"><div class="gp-vz-kopf"><span>${titel}</span>${jahr ? `<small>${esc(jahr)}</small>` : ""}</div>
        <div class="gp-vz-wert a"><b>${va == null ? "–" : fmt(va)}</b>${balken(va, "a")}</div>
        <div class="gp-vz-wert b"><b>${vb == null ? "–" : fmt(vb)}</b>${balken(vb, "b")}</div></div>`;
    };
    const kopf = (L, cls) => `<div class="gp-vk ${cls}">${L.flaggeBild ? `<img src="${esc(L.flaggeBild)}" alt="" loading="lazy">` : `<span class="gp-flagge">${esc(L.flagge)}</span>`}
      <div><b>${esc(L.name)}</b><small>${esc(L.hauptstadt || "")}</small></div></div>`;
    const uhrHtml = (L) => (L.jetzt?.utcOffsetMin != null ? `<b class="gp-uhr" data-off="${L.jetzt.utcOffsetMin}"></b>` : "<b>–</b>");
    const wetter = (L) => (L.jetzt?.grad != null ? `${nf(Math.round(L.jetzt.grad))} °C${L.jetzt.wetter ? ` · ${esc(L.jetzt.wetter)}` : ""}` : "–");
    const jahr = (...x) => { const j = x.map((y) => y?.jahr).filter(Boolean); return j.length ? `Weltbank ${[...new Set(j)].join("/")}` : ""; };
    k.innerHTML = `<div class="gp-tag">⚖ Ländervergleich</div>
      <div class="gp-vkoepfe">${kopf(A, "a")}<span class="gp-gegen">vs</span>${kopf(B, "b")}</div>
      <div class="gp-vz"><div class="gp-vz-kopf"><span>Uhrzeit (Hauptstadt)</span></div><div class="gp-vz-wert a">${uhrHtml(A)}</div><div class="gp-vz-wert b">${uhrHtml(B)}</div></div>
      <div class="gp-vz"><div class="gp-vz-kopf"><span>Wetter jetzt</span></div><div class="gp-vz-wert a"><b>${wetter(A)}</b></div><div class="gp-vz-wert b"><b>${wetter(B)}</b></div></div>
      ${zeile("Einwohner", zahl(A.einwohner), zahl(B.einwohner), (v) => (v >= 1e6 ? `${nf(v / 1e6, 1)} Mio.` : nf(v)), jahr(A.einwohner, B.einwohner))}
      ${zeile("Fläche", zahl(A.flaeche), zahl(B.flaeche), (v) => `${nf(v)} km²`, jahr(A.flaeche, B.flaeche))}
      ${zeile("Menschen pro km²", zahl(A.einwohner) && zahl(A.flaeche) ? zahl(A.einwohner) / zahl(A.flaeche) : null, zahl(B.einwohner) && zahl(B.flaeche) ? zahl(B.einwohner) / zahl(B.flaeche) : null, (v) => nf(v), "")}
      ${zeile("Wirtschaft pro Kopf", zahl(A.bipKopf), zahl(B.bipKopf), (v) => `${nf(v)} $`, jahr(A.bipKopf, B.bipKopf))}
      ${zeile("Lebenserwartung", zahl(A.lebenserwartung), zahl(B.lebenserwartung), (v) => `${nf(v, 1)} J.`, jahr(A.lebenserwartung, B.lebenserwartung))}
      <div class="gp-quelle">Quellen: Weltbank, Open-Meteo · Wetter und Uhrzeit in der Hauptstadt</div>`;
    const tick = () => k.querySelectorAll(".gp-uhr").forEach((u) => { const t = new Date(Date.now() + Number(u.dataset.off) * 60000); u.textContent = `${String(t.getUTCHours()).padStart(2, "0")}:${String(t.getUTCMinutes()).padStart(2, "0")} Uhr`; });
    tick();
    vergleich.uhr = setInterval(tick, 15000);
  }

  // =================================================================== Zeitraffer
  let zr = null;
  const ZR_FARBE = { erdbeben: "beben", feuer: "feuer", stuerme: "sturm", vulkane: "vulkan" };
  function zeitrafferAus() {
    if (!zr) return;
    cancelAnimationFrame(zr.raf);
    zeichner.delete("zeitraffer");
    zr.g?.remove();
    zr.hud?.remove();
    document.documentElement.classList.remove("gp-zeitraffer");
    zr = null;
  }
  async function zeitrafferStart(art, tage) {
    allesAus();
    const glob = await bereit();
    if (!glob) return;
    const hud = document.createElement("div");
    hud.className = "gp-zr-hud";
    hud.innerHTML = `<div class="gp-zr-titel">⏱ Zeitraffer</div><div class="gp-zr-datum">Lade Daten …</div><div class="gp-zr-balken"><i></i></div><div class="gp-zr-info"></div>`;
    document.querySelector("#lage .lage-map-wrap")?.append(hud);
    zr = { g: null, hud, raf: 0 };
    let d;
    try { d = await json(`/api/globus/zeitraffer?art=${encodeURIComponent(art)}&tage=${encodeURIComponent(tage)}`); }
    catch { if (zr?.hud === hud) hud.querySelector(".gp-zr-datum").textContent = "Die Daten kommen gerade nicht durch."; return; }
    if (zr?.hud !== hud) return;
    document.documentElement.classList.add("gp-zeitraffer");
    const el = glob.el;
    const g = el("g", { class: `gp-zr gp-zr-${ZR_FARBE[art] || "beben"}` });
    ebene()?.append(g);
    zr.g = g;
    const von = Date.parse(d.von), bis = Date.parse(d.bis);
    const punkte = d.punkte.map((p) => ({ ...p, t: Date.parse(p.zeit) })).filter((p) => Number.isFinite(p.t));
    // Größe nach Stärke (Erdbeben: Magnitude, Feuer: Strahlungsleistung)
    const groesse = (p) => (art === "erdbeben" ? Math.max(1.6, (Number(p.staerke) || 2.5) ** 1.7 / 4.5) : art === "feuer" ? Math.max(1.2, Math.min(5, Math.sqrt(Number(p.staerke) || 10) / 2.4)) : 3.2);
    const spuren = new Map();
    for (const p of punkte) {
      p.node = el("g", { class: "gp-zr-p" });
      p.node.append(el("circle", { r: (groesse(p) * 2.6).toFixed(1), class: "gp-zr-welle" }), el("circle", { r: groesse(p).toFixed(1), class: "gp-zr-kern" }));
      p.node.style.display = "none";
      g.append(p.node);
      if (p.spur) { if (!spuren.has(p.spur)) spuren.set(p.spur, []); spuren.get(p.spur).push(p); }
    }
    const bahnen = [...spuren.values()].filter((l) => l.length > 1).map((l) => ({ l, node: g.insertBefore(el("path", { class: "gp-zr-bahn" }), g.firstChild) }));
    const DAUER = Math.max(14000, Math.min(30000, 9000 + punkte.length * 12)); // ms für den ganzen Zeitraum
    const start = performance.now() + 900;
    let jetztSim = von;
    const datum = hud.querySelector(".gp-zr-datum"), balken = hud.querySelector(".gp-zr-balken i"), info = hud.querySelector(".gp-zr-info");
    hud.querySelector(".gp-zr-titel").textContent = `⏱ ${d.name} · ${d.tage === 1 ? "letzte 24 Stunden" : `letzte ${d.tage} Tage`}`;
    const fmt = new Intl.DateTimeFormat("de-DE", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
    let gezeigt = 0, staerkster = null;
    const zeichnen = () => {
      const proj = glob.projektion();
      for (const p of punkte) {
        if (p.t > jetztSim) { if (p.node.style.display !== "none") p.node.style.display = "none"; continue; }
        if (!glob.visible(p.lon, p.lat)) { p.node.style.display = "none"; continue; }
        const xy = proj([p.lon, p.lat]);
        p.node.style.display = "";
        p.node.setAttribute("transform", `translate(${xy[0].toFixed(1)},${xy[1].toFixed(1)})`);
        // Neue Ereignisse leuchten auf, ältere verblassen langsam (Alter im Zeitraffer).
        const alter = (jetztSim - p.t) / Math.max(1, bis - von);
        p.node.style.opacity = String(Math.max(0.35, 1 - alter * 1.3).toFixed(2));
      }
      const pfad = glob.pfad();
      for (const b of bahnen) {
        const sicht = b.l.filter((p) => p.t <= jetztSim).map((p) => [p.lon, p.lat]);
        b.node.setAttribute("d", sicht.length > 1 ? pfad({ type: "LineString", coordinates: sicht }) || "" : "");
      }
    };
    zeichner.set("zeitraffer", zeichnen);
    // Zu Beginn zur Gegend mit den meisten/stärksten Ereignissen drehen.
    if (punkte.length) {
      const d3 = glob.d3();
      const gewicht = punkte.slice().sort((x, y) => (Number(y.staerke) || 0) - (Number(x.staerke) || 0)).slice(0, Math.max(5, Math.round(punkte.length / 3)));
      let sx = 0, sy = 0, sz = 0;
      for (const p of gewicht) { const la = p.lat * RAD, lo = p.lon * RAD; sx += Math.cos(la) * Math.cos(lo); sy += Math.cos(la) * Math.sin(lo); sz += Math.sin(la); }
      const lon = Math.atan2(sy, sx) / RAD, lat = Math.atan2(sz, Math.hypot(sx, sy)) / RAD;
      const streuung = Math.max(...gewicht.map((p) => d3.geoDistance([lon, lat], [p.lon, p.lat]) / RAD));
      glob.flug([-lon, -Math.max(-35, Math.min(35, lat)), 0], glob.basis() * (streuung < 30 ? 2 : 1.05), 1500);
    }
    const lauf = (now) => {
      if (zr?.g !== g) return;
      const t = Math.max(0, Math.min(1, (now - start) / DAUER));
      jetztSim = von + (bis - von) * t;
      datum.textContent = fmt.format(new Date(jetztSim));
      balken.style.width = `${(t * 100).toFixed(1)}%`;
      let n = 0;
      for (const p of punkte) { if (p.t <= jetztSim) { n++; if (!staerkster || (Number(p.staerke) || 0) > (Number(staerkster.staerke) || 0)) staerkster = p; } }
      if (n !== gezeigt) {
        // frisch aufgetauchte Ereignisse pulsieren einmal
        for (const p of punkte) if (p.t <= jetztSim && !p.neu) { p.neu = true; p.node.classList.add("puls"); }
        gezeigt = n;
        info.textContent = `${nf(n)} ${art === "feuer" ? "Brandgebiete" : d.name}${art === "erdbeben" && staerkster ? ` · stärkstes bisher ${String(staerkster.staerke).replace(".", ",")}` : ""} · Quelle ${d.quelle}`;
      }
      zeichnen();
      if (t < 1) zr.raf = requestAnimationFrame(lauf);
      else { hud.classList.add("fertig"); datum.textContent = `Bis jetzt · ${fmt.format(new Date(bis))}`; }
    };
    zr.raf = requestAnimationFrame(lauf);
  }

  // =================================================================== Ansicht
  function ansichtSetzen(id, an) {
    const key = { nacht: "friday_globus_nacht", wolken: "friday_globus_wolken", sterne: "friday_globus_sterne", relief: "friday_globus_relief" }[id];
    if (!key) return;
    try { localStorage.setItem(key, an ? "1" : "0"); } catch { /* egal */ }
    const box = $({ nacht: "set-globus-nacht", wolken: "set-globus-wolken", sterne: "set-globus-sterne", relief: "set-globus-relief" }[id]);
    if (box) box.checked = an;
    window.dispatchEvent(new Event("friday-settings"));
  }

  // =================================================================== Bildschirmschoner
  // Startet nach X Minuten ohne Bedienung (nur am Mac/Rechner): Globus dreht langsam, mit Stadtlichtern, Uhrzeit und
  // wechselnden echten Ereignissen (stärkstes Erdbeben, Brände, Stürme, ISS). Jede Berührung, Taste oder Ansage beendet ihn.
  const SCHONER_KEY = "friday_schoner_min";
  const schonerMin = () => { try { const v = localStorage.getItem(SCHONER_KEY); return v === null ? 10 : Math.max(0, Number(v) || 0); } catch { return 10; } };
  const amRechner = matchMedia("(pointer: fine)").matches;
  let letzteAktivitaet = Date.now(), schoner = null;
  const aktiv = () => {
    letzteAktivitaet = Date.now();
    if (schoner && Date.now() - schoner.seit > 1200) schonerAus();
  };
  let mausPos = null;
  addEventListener("pointermove", (e) => { const p = [e.clientX, e.clientY]; if (mausPos && Math.hypot(p[0] - mausPos[0], p[1] - mausPos[1]) > 12) aktiv(); mausPos = p; }, { passive: true });
  for (const ev of ["pointerdown", "keydown", "wheel", "touchstart"]) addEventListener(ev, aktiv, { passive: true, capture: true });
  addEventListener("friday-aktionen", () => { letzteAktivitaet = Date.now(); });
  function blockiert() {
    if (document.hidden || F().sprichtGerade?.() || F().beschaeftigt?.()) return true;
    if ([...document.querySelectorAll("video")].some((v) => !v.paused && !v.ended)) return true;
    if (document.querySelector(".lage-vids:not(.hidden), #welt3d:not([hidden]):not(.hidden), .spiel-buehne:not(.hidden)")) return true;
    if (zr || linie || vergleich || window.FridayWelttour?.aktiv?.() || window.FridayLageImmersiv?.aktiv?.()) return true;
    return false;
  }
  setInterval(() => {
    if (schoner) { if (F().sprichtGerade?.()) schonerAus(); return; }
    const min = schonerMin();
    if (!min || !amRechner) return;
    if (blockiert()) { letzteAktivitaet = Date.now(); return; }
    if (Date.now() - letzteAktivitaet > min * 60000) schonerStart();
  }, 5000);

  async function schonerStart() {
    if (schoner) return;
    const warOffen = lageOffen();
    schoner = { seit: Date.now(), warOffen, timer: 0, ruhe: 0, i: 0, ereignisse: [] };
    document.documentElement.classList.add("gp-schoner");
    const glob = await bereit();
    if (!glob || !schoner) return;
    if (glob.gewaehlt?.()) glob.welt();
    glob.drehen(true, { erzwingen: true, tempo: 0.55 });
    const box = document.createElement("div");
    box.className = "gp-schoner-hud";
    box.innerHTML = `<div class="gp-s-uhr"></div><div class="gp-s-datum"></div><div class="gp-s-ereignis"></div>`;
    document.querySelector("#lage .lage-map-wrap")?.append(box);
    schoner.box = box;
    const uhr = () => {
      const d = new Date();
      box.querySelector(".gp-s-uhr").textContent = d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
      box.querySelector(".gp-s-datum").textContent = d.toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" });
    };
    uhr();
    schoner.uhr = setInterval(uhr, 10000);
    schoner.ereignisse = await schonerEreignisse().catch(() => []);
    const zeige = () => {
      if (!schoner) return;
      const l = schoner.ereignisse;
      const feld = box.querySelector(".gp-s-ereignis");
      if (!l.length) { feld.classList.remove("da"); return; }
      const e = l[schoner.i++ % l.length];
      feld.classList.remove("da");
      setTimeout(() => {
        if (!schoner) return;
        feld.innerHTML = `<span>${esc(e.tag)}</span><b>${esc(e.titel)}</b>${e.text ? `<small>${esc(e.text)}</small>` : ""}`;
        feld.classList.add("da");
        if (Number.isFinite(e.lat)) {
          glob.drehen(false);
          glob.flug([-e.lon, -Math.max(-55, Math.min(55, e.lat)) * 0.6, 0], glob.basis() * 1.15, 3800, () => setTimeout(() => schoner && glob.drehen(true, { erzwingen: true, tempo: 0.55 }), 2500));
          schonerMarker(e);
        }
      }, 600);
    };
    zeige();
    schoner.timer = setInterval(zeige, 16000);
    // Nach einer Stunde hält der Globus an (Strom sparen), Uhr bleibt.
    schoner.ruhe = setTimeout(() => { if (!schoner) return; clearInterval(schoner.timer); glob.drehen(false); document.documentElement.classList.add("gp-schoner-ruhe"); }, 60 * 60000);
  }
  function schonerMarker(e) {
    const g = ebene();
    const glob = G();
    if (!g || !glob) return;
    $("gp-s-marker")?.remove();
    const m = glob.el("g", { id: "gp-s-marker", class: "gp-s-marker" });
    m.append(glob.el("circle", { r: 14, class: "gp-ring" }), glob.el("circle", { r: 4 }));
    g.append(m);
    const setze = () => {
      if (!m.isConnected) return;
      if (!glob.visible(e.lon, e.lat)) { m.style.display = "none"; return; }
      const p = glob.projektion()([e.lon, e.lat]);
      m.style.display = "";
      m.setAttribute("transform", `translate(${p[0].toFixed(1)},${p[1].toFixed(1)})`);
    };
    zeichner.set("marker", setze);
    setze();
  }
  async function schonerEreignisse() {
    const out = [];
    const [beben, ev, iss] = await Promise.all([
      json("/api/lage-beben").catch(() => []),
      json("/api/lage-ereignisse").catch(() => ({})),
      json("/api/lage-iss").catch(() => null),
    ]);
    const b = (Array.isArray(beben) ? beben : []).slice().sort((x, y) => (y.staerke || 0) - (x.staerke || 0))[0];
    if (b) out.push({ tag: "Erdbeben", titel: `Stärke ${String(b.staerke).replace(".", ",")}`, text: b.ort || "", lat: b.lat, lon: b.lon });
    const sturm = (ev?.stuerme || [])[0];
    if (sturm) out.push({ tag: "Sturm", titel: sturm.titel || "Unwetter", text: "NASA EONET", lat: sturm.lat, lon: sturm.lon });
    const feuer = ev?.feuer || [];
    if (feuer.length) { const f = feuer[0]; out.push({ tag: "Brände", titel: `${nf(feuer.length)} aktive Brandgebiete`, text: f.titel || "NASA, letzte 24 Stunden", lat: f.lat, lon: f.lon }); }
    const vulkan = (ev?.vulkane || [])[0];
    if (vulkan) out.push({ tag: "Vulkan", titel: vulkan.titel || "Vulkan aktiv", text: "NASA EONET", lat: vulkan.lat, lon: vulkan.lon });
    if (iss?.lat != null) out.push({ tag: "ISS", titel: "Die Raumstation ist gerade hier", text: [iss.hoehe_km ? `${nf(iss.hoehe_km)} km hoch` : "", iss.ueber || ""].filter(Boolean).join(" · "), lat: Number(iss.lat), lon: Number(iss.lon) });
    return out;
  }
  function schonerAus() {
    if (!schoner) return;
    const s = schoner;
    schoner = null;
    clearInterval(s.timer); clearInterval(s.uhr); clearTimeout(s.ruhe);
    s.box?.remove();
    $("gp-s-marker")?.remove();
    zeichner.delete("marker");
    document.documentElement.classList.remove("gp-schoner", "gp-schoner-ruhe");
    G()?.drehen?.(true);
    if (!s.warOffen) window.FridayLage?.close?.();
    letzteAktivitaet = Date.now();
  }

  // =================================================================== Aufräumen + Aktionen
  function allesAus() { zeitrafferAus(); linieAus(); vergleichAus(); }
  const lageEl = $("lage");
  if (lageEl) new MutationObserver(() => { if (!lageOffen()) { allesAus(); if (schoner) { schoner.warOffen = true; schonerAus(); } } }).observe(lageEl, { attributes: true, attributeFilter: ["class"] });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (zr || linie || vergleich) { allesAus(); e.stopPropagation(); }
  }, true);

  addEventListener("friday-aktionen", (e) => {
    const acts = (e.detail?.actions || []).filter((x) => typeof x === "string");
    const finde = (p) => acts.find((a) => a.startsWith(p));
    const lin = finde("globus_linie:");
    if (lin) linieZeigen(lin.slice(13).split("|"));
    const ver = finde("globus_vergleich:");
    if (ver) { const [a, b] = ver.slice(17).split("|"); vergleichZeigen(a, b); }
    const z = finde("zeitraffer:");
    if (z === "zeitraffer:aus") zeitrafferAus();
    else if (z) { const [art, tage] = z.slice(11).split("|"); zeitrafferStart(art, Number(tage) || 7); }
    for (const a of acts.filter((x) => x.startsWith("globus_ansicht:"))) { const [, id, v] = a.split(":"); ansichtSetzen(id, v === "1"); }
    const s = finde("schoner:");
    if (s === "schoner:start") setTimeout(schonerStart, 2500); // erst Friday ausreden lassen
    else if (s === "schoner:aus") { try { localStorage.setItem(SCHONER_KEY, "0"); } catch { /* egal */ } schonerAus(); syncSchoner(); }
    else if (s === "schoner:an") { try { if (!schonerMin()) localStorage.setItem(SCHONER_KEY, "10"); } catch { /* egal */ } syncSchoner(); }
    else if (s?.startsWith("schoner:min:")) { try { localStorage.setItem(SCHONER_KEY, String(Number(s.slice(12)) || 10)); } catch { /* egal */ } syncSchoner(); }
    if (acts.includes("schliessen")) allesAus();
  });

  // Einstellungen → Welt & Werkzeuge → Globus
  function syncSchoner() { const sel = $("set-schoner"); if (sel) sel.value = String(schonerMin()); }
  const sel = $("set-schoner");
  if (sel) {
    if (![...sel.options].some((o) => o.value === String(schonerMin()))) sel.append(new Option(`nach ${schonerMin()} Minuten`, String(schonerMin())));
    syncSchoner();
    sel.addEventListener("change", () => { try { localStorage.setItem(SCHONER_KEY, sel.value); } catch { /* egal */ } letzteAktivitaet = Date.now(); });
  }

  window.FridayGlobusPlus = Object.freeze({ linie: linieZeigen, vergleich: vergleichZeigen, zeitraffer: zeitrafferStart, schoner: schonerStart, schonerAus, aus: allesAus });
})();
