// Welt-Steckbrief (v6.8.0) – Kevin: „Alles auf der Welt anklickbar, für alles Infos: Seen (Größe, Tiefe, Alter),
// Firmen (Größe, was sie machen), Berge (Höhe, Alter) und so weiter.“
//
// • Tippen auf die Detailkarte (Leaflet) oder ins schon gewählte Land / aufs Meer im Globus → lagezentrum.js meldet
//   „friday-stelle“ → Friday fragt /api/steckbrief/punkt und zeigt den Steckbrief als Glas-Karte (iPhone: Blatt unten).
// • „In der Nähe“: bekannte Dinge rundherum (Wikidata) als Chips und als Punkte auf der Karte, auch antippbar.
// • Sprache (server/src/steckbrief.js): „Was ist das für ein See?“, „Wie tief ist der Bodensee?“, „Was macht die Firma
//   Siemens?“ → Aktion steckbrief:<Wikidata-ID>. Friday fliegt hin und zeigt die Karte.
// Quellen: Wikidata, Wikipedia, OpenStreetMap – ohne Schlüssel, ohne Claude. Nichts wird geschätzt.
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const F = () => window.Friday || {};
  const api = (p, o) => (F().api || fetch)(p, o);
  const json = async (p, o) => { const r = await api(p, o); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || `Fehler ${r.status}`); return j; };
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const url = (u) => (/^https?:\/\//i.test(String(u || "")) ? esc(u) : "#"); // nur echte Webadressen (kein javascript:)
  const sprich = (t) => { if (t && $("voice-toggle")?.checked !== false && !F().unterbrochen?.()) { try { F().say?.(t)?.catch?.(() => {}); } catch { /* Stimme optional */ } } };
  const buehne = () => $("lage"); // über der Länder-Leiste (.lage-side), damit nichts den Steckbrief verdeckt
  const G = () => window.FridayGlobus;
  const detailKarte = () => { const k = G()?.detailKarte?.(); return k && !$("lage-detailmap")?.classList.contains("hidden") ? k : null; };

  let panel = null, lauf = 0, aktuell = null;

  function geruest() {
    if (panel?.isConnected) return panel;
    panel = document.createElement("section");
    panel.id = "sb-panel";
    panel.setAttribute("aria-live", "polite");
    panel.innerHTML = `<div class="sb-scan"></div><button class="sb-x" title="Schließen" aria-label="Schließen">✕</button><div class="sb-inhalt"></div>`;
    panel.querySelector(".sb-x").addEventListener("click", zu);
    panel.addEventListener("click", (e) => {
      const b = e.target.closest("[data-sb]");
      if (b) { e.preventDefault(); zeigeId(b.dataset.sb, { fliegen: true, sprechen: true }); }
    });
    // Wischen nach unten schließt (iPhone)
    let y0 = null;
    panel.addEventListener("touchstart", (e) => { y0 = panel.scrollTop <= 0 ? e.touches[0].clientY : null; }, { passive: true });
    panel.addEventListener("touchend", (e) => { if (y0 != null && e.changedTouches[0].clientY - y0 > 90) zu(); y0 = null; }, { passive: true });
    buehne()?.append(panel);
    return panel;
  }

  function zu() {
    lauf++;
    panel?.classList.remove("an");
    document.documentElement.classList.remove("sb-offen");
    const p = panel;
    setTimeout(() => { if (p && !p.classList.contains("an")) p.remove(); }, 260);
    panel = null; aktuell = null;
    markerWeg();
  }
  addEventListener("keydown", (e) => { if (e.key === "Escape" && panel) zu(); });

  function laden(text) {
    const p = geruest();
    p.classList.add("an", "laedt");
    document.documentElement.classList.add("sb-offen");
    p.querySelector(".sb-inhalt").innerHTML = `
      <div class="sb-kopf"><span class="sb-tag">◎ Scan</span><h2>${esc(text)}</h2><p class="sb-unter">Friday fragt Karte und Lexikon …</p></div>
      <div class="sb-skel"><i></i><i></i><i></i><i></i></div>`;
  }

  const KACHELN = 4;
  function zeige(sb, nah = []) {
    const p = geruest();
    p.classList.add("an");
    p.classList.remove("laedt");
    document.documentElement.classList.add("sb-offen");
    aktuell = sb;
    const fakten = (sb.fakten || []).filter((f) => f.feld !== "webseite" && !(f.feld === "art" && f.wert === sb.art?.name));
    const gross = fakten.filter((f) => !f.lang && !f.leer && String(f.wert).length <= 28).slice(0, KACHELN);
    const rest = fakten.filter((f) => !gross.includes(f));
    const web = (sb.fakten || []).find((f) => f.feld === "webseite" && /^https?:\/\//i.test(f.wert));
    const kurz = sb.text ? (sb.text.length > 520 ? sb.text.slice(0, 520).replace(/\s+\S*$/, "") + " …" : sb.text) : "";
    p.querySelector(".sb-inhalt").innerHTML = `
      ${sb.bild ? `<div class="sb-bild"><img src="${url(sb.bild)}" alt="" loading="lazy" referrerpolicy="no-referrer"></div>` : ""}
      <div class="sb-kopf">
        <span class="sb-tag">${esc(sb.art?.icon || "◎")} ${esc(sb.art?.name || "Ort")}</span>
        <h2>${esc(sb.name)}</h2>
        ${sb.beschreibung ? `<p class="sb-unter">${esc(sb.beschreibung)}</p>` : ""}
      </div>
      ${gross.length ? `<div class="sb-kacheln">${gross.map((f) => `<div class="sb-k"><b${String(f.wert).length > 14 ? ' class="sb-lang"' : ""}>${esc(f.wert)}</b><span>${esc(f.label)}${f.stand ? ` · ${esc(f.stand)}` : ""}</span></div>`).join("")}</div>` : ""}
      ${kurz ? `<p class="sb-text">${esc(kurz)}</p>` : ""}
      ${rest.length ? `<dl class="sb-liste">${rest.map((f) => `<dt>${esc(f.label)}</dt><dd class="${f.leer ? "sb-leer" : ""}${f.lang ? " sb-zitat" : ""}">${f.lang ? "„" : ""}${esc(f.wert)}${f.lang ? "“" : ""}${f.stand ? ` <small>Stand ${esc(f.stand)}</small>` : ""}</dd>`).join("")}</dl>` : ""}
      ${sb.marke ? `<p class="sb-marke">Gehört zur Marke <a href="#" data-sb="${esc(sb.marke.id)}">${esc(sb.marke.name)} ›</a></p>` : ""}
      ${sb.nurKarte ? `<p class="sb-hinweis">Für diesen Ort gibt es keinen Lexikon-Eintrag. Friday zeigt nur, was in der offenen Karte steht.</p>` : ""}
      <div class="sb-nah"${nah.length ? "" : " hidden"}><h3>In der Nähe</h3><div class="sb-chips">${chips(nah)}</div></div>
      <p class="sb-quellen">${web ? `<a href="${url(web.wert)}" target="_blank" rel="noopener">Webseite</a> · ` : ""}${(sb.quellen || []).map((q) => q.url ? `<a href="${url(q.url)}" target="_blank" rel="noopener">${esc(q.name)}</a>` : esc(q.name)).join(" · ")}${sb.stand ? ` · Stand ${esc(String(sb.stand).slice(0, 10).split("-").reverse().join("."))}` : ""}</p>`;
    p.scrollTop = 0;
    p.querySelector(".sb-bild img")?.addEventListener("error", (e) => e.target.closest(".sb-bild")?.remove());
  }
  const chips = (nah) => nah.map((n) => `<button class="sb-chip" data-sb="${esc(n.id)}" title="${esc(n.beschreibung || "")}">${esc(n.name)}${n.abstandKm != null ? ` <small>${String(n.abstandKm).replace(".", ",")} km</small>` : ""}</button>`).join("");

  function fehler(text) {
    const p = geruest();
    p.classList.add("an"); p.classList.remove("laedt");
    p.querySelector(".sb-inhalt").innerHTML = `<div class="sb-kopf"><span class="sb-tag">◎ Scan</span><h2>Nichts gefunden</h2><p class="sb-unter">${esc(text)}</p></div>`;
  }

  // ------------------------------------------------------------- Markierung auf Karte/Globus
  let lMarker = null, lNah = null, gStelle = null;
  function markerWeg() {
    try { lMarker?.remove(); lNah?.remove(); } catch { /* egal */ }
    lMarker = null; lNah = null; gStelle = null;
    document.getElementById("sb-globus-ring")?.remove();
  }
  function markiere(lat, lon, nah = []) {
    markerWeg();
    gStelle = { lat, lon };
    const k = detailKarte();
    const L = window.L;
    if (k && L?.divIcon) {
      lMarker = L.marker([lat, lon], { icon: L.divIcon({ className: "sb-ring", iconSize: [34, 34], iconAnchor: [17, 17], html: "<i></i><b></b>" }), interactive: false, keyboard: false }).addTo(k);
      lNah = L.layerGroup().addTo(k);
      for (const n of nah) {
        if (!Number.isFinite(n.lat)) continue;
        L.marker([n.lat, n.lon], { icon: L.divIcon({ className: "sb-punkt", iconSize: [14, 14], iconAnchor: [7, 7], html: `<i></i><span>${esc(n.name)}</span>` }), title: n.name })
          .on("click", (e) => { L.DomEvent?.stopPropagation?.(e); zeigeId(n.id, { sprechen: true }); }).addTo(lNah);
      }
    }
    zeichneGlobus();
  }
  function zeichneGlobus() {
    const g = G(), svg = $("lage-map");
    document.getElementById("sb-globus-ring")?.remove();
    if (!gStelle || !g?.projektion || !svg) return;
    const pr = g.projektion();
    if (!pr || !g.visible?.(gStelle.lon, gStelle.lat)) return;
    const xy = pr([gStelle.lon, gStelle.lat]);
    if (!xy) return;
    const ring = g.el("g", { id: "sb-globus-ring", transform: `translate(${xy[0]},${xy[1]})`, "pointer-events": "none" });
    ring.append(g.el("circle", { r: 9, class: "sb-gr-a" }), g.el("circle", { r: 3.5, class: "sb-gr-b" }));
    svg.append(ring);
  }
  let hookDa = false;
  const hook = () => { if (hookDa || !G()?.onRedraw) return; hookDa = true; G().onRedraw(zeichneGlobus); };

  // ------------------------------------------------------------- Hinfliegen
  const ZOOM_ART = { see: 9, meer: 4, fluss: 7, berg: 12, vulkan: 11, gebirge: 7, gletscher: 11, insel: 9, wasserfall: 14, wald: 9, firma: 15, stadt: 11, land: 5, bauwerk: 16, ort: 13 };
  async function fliegeZu(sb) {
    const k = sb.koordinaten;
    if (!k || !Number.isFinite(k.lat)) return;
    const karte = detailKarte();
    if (karte) { karte.flyTo([k.lat, k.lon], ZOOM_ART[sb.art?.id] || 11, { duration: 1.2 }); return; }
    const z = sb.art?.id === "meer" ? 1.4 : sb.art?.id === "land" ? 2.6 : 9;
    G()?.zu?.(k.lon, k.lat, z);
  }
  function globusAuf() {
    const lage = $("lage");
    if (lage && lage.classList.contains("hidden")) window.FridayLage?.open?.({ stumm: true });
  }

  // ------------------------------------------------------------- Ablauf
  async function stelle({ lat, lon, zoom, meer, quelle }) {
    const nr = ++lauf;
    hook();
    markiere(lat, lon);
    laden(meer ? "Wasser …" : "Was ist hier?");
    let r;
    try { r = await json(`/api/steckbrief/punkt?lat=${lat.toFixed(5)}&lon=${lon.toFixed(5)}&zoom=${Math.round(zoom * 10) / 10}${meer ? "&meer=1" : ""}`); }
    catch (e) { if (nr === lauf) fehler(e.message); return; }
    if (nr !== lauf) return;
    if (!r.haupt) {
      const land = G()?.landAn?.(lon, lat);
      fehler(`An dieser Stelle${land ? ` (${land})` : ""} ist in den offenen Karten nichts Bekanntes eingetragen.${zoom < 8 ? " Zoom näher ran und tipp nochmal." : ""}`);
      if (r.nah?.length) { const n = panel.querySelector(".sb-inhalt"); n.insertAdjacentHTML("beforeend", `<div class="sb-nah"><h3>In der Nähe</h3><div class="sb-chips">${chips(r.nah)}</div></div>`); }
      markiere(lat, lon, r.nah || []);
      return;
    }
    zeige(r.haupt, r.nah || []);
    markiere(lat, lon, r.nah || []);
    // iPhone: das Blatt unten deckt die Stelle ab → Karte so schieben, dass der Punkt oben sichtbar bleibt
    const k = detailKarte();
    if (k && innerWidth <= 900 && panel) {
      const p = k.latLngToContainerPoint([lat, lon]), frei = k.getSize().y - panel.offsetHeight - 80;
      if (p.y > frei) k.panBy([0, p.y - frei / 2], { animate: true });
    }
    if (quelle) sprich(kurzSprech(r.haupt));
  }
  const kurzSprech = (sb) => String(sb.sprechtext || sb.name).split(/(?<=\.)\s/).slice(0, 3).join(" ");

  async function zeigeId(id, { fliegen = true, sprechen = false } = {}) {
    if (!/^Q\d+$/.test(String(id))) return;
    const nr = ++lauf;
    hook();
    globusAuf();
    laden("…");
    let sb;
    try { sb = await json(`/api/steckbrief/${encodeURIComponent(id)}`); }
    catch (e) { if (nr === lauf) fehler(e.message); return; }
    if (nr !== lauf) return;
    zeige(sb);
    if (sprechen) sprich(kurzSprech(sb));
    if (sb.koordinaten && Number.isFinite(sb.koordinaten.lat)) {
      if (fliegen) await fliegeZu(sb);
      markiere(sb.koordinaten.lat, sb.koordinaten.lon);
      api("/api/steckbrief/blick", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lat: sb.koordinaten.lat, lon: sb.koordinaten.lon, zoom: ZOOM_ART[sb.art?.id] || 10, name: sb.name }) }).catch(() => {});
      // „In der Nähe“ nachladen (Chips + Punkte)
      try {
        const n = await json(`/api/steckbrief/nah?lat=${sb.koordinaten.lat}&lon=${sb.koordinaten.lon}&zoom=${ZOOM_ART[sb.art?.id] || 10}`);
        if (nr !== lauf || aktuell !== sb) return;
        const liste = (n.nah || []).filter((x) => x.id !== sb.id).slice(0, 8);
        const box = panel?.querySelector(".sb-nah");
        if (box && liste.length) { box.hidden = false; box.querySelector(".sb-chips").innerHTML = chips(liste); }
        markiere(sb.koordinaten.lat, sb.koordinaten.lon, liste);
      } catch { /* „In der Nähe“ ist ein Bonus */ }
    }
  }

  addEventListener("friday-stelle", (e) => { const d = e.detail || {}; if (Number.isFinite(d.lat) && Number.isFinite(d.lon)) stelle(d); });
  let blickTimer = 0;
  addEventListener("friday-blick", (e) => {
    clearTimeout(blickTimer);
    const d = e.detail || {};
    blickTimer = setTimeout(() => api("/api/steckbrief/blick", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(d) }).catch(() => {}), 1500);
  });
  addEventListener("friday-aktionen", (e) => {
    const a = (e.detail?.actions || []).find((x) => typeof x === "string" && x.startsWith("steckbrief:Q"));
    if (a) zeigeId(a.slice(11), { fliegen: true, sprechen: false }); // vorgelesen hat Friday schon
  });
  // Globus zu → Steckbrief weg
  new MutationObserver(() => { if (panel && $("lage")?.classList.contains("hidden")) zu(); }).observe($("lage") || document.body, { attributes: true, attributeFilter: ["class"] });

  window.FridaySteckbrief = { zeigeId, stelle, zu, get aktuell() { return aktuell; } };

  // ------------------------------------------------------------- Stil (Friday: Glas, Neon-Kante, Akzentfarbe)
  const st = document.createElement("style");
  st.textContent = `
#sb-panel { position: absolute; z-index: 12; top: calc(14px + env(safe-area-inset-top)); right: 14px; bottom: 14px; width: clamp(300px, 30vw, 430px);
  overflow-y: auto; overscroll-behavior: contain; border-radius: 18px; color: rgba(255,255,255,.92); font-size: 14px; line-height: 1.5;
  background: linear-gradient(160deg, rgba(20,12,6,.88), rgba(6,5,4,.9)); border: 1px solid color-mix(in srgb, var(--cyan, #ff8a1e) 50%, transparent);
  box-shadow: 0 16px 50px rgba(0,0,0,.6), 0 0 26px color-mix(in srgb, var(--cyan, #ff8a1e) 22%, transparent), inset 0 1px 0 rgba(255,255,255,.06);
  opacity: 0; transform: translateX(18px) scale(.98); transition: opacity .22s ease, transform .22s ease; scrollbar-width: thin; }
#sb-panel.an { opacity: 1; transform: none; }
html.sb-offen #lage .lage-side { visibility: hidden; }
#sb-panel .sb-x { position: sticky; top: 10px; display: block; margin: 10px 10px -42px auto; z-index: 3; width: 32px; height: 32px; border-radius: 50%; cursor: pointer;
  background: rgba(0,0,0,.55); color: #fff; border: 1px solid rgba(255,255,255,.22); font-size: 14px; }
#sb-panel .sb-scan { position: absolute; left: 0; right: 0; top: 0; height: 2px; background: linear-gradient(90deg, transparent, var(--cyan, #ff8a1e), transparent); opacity: 0; }
#sb-panel.laedt .sb-scan { opacity: 1; animation: sbScan 1.4s ease-in-out infinite; }
@keyframes sbScan { from { transform: translateY(0); } 50% { transform: translateY(220px); } to { transform: translateY(0); } }
#sb-panel .sb-bild { margin: 0; height: 180px; overflow: hidden; border-radius: 18px 18px 0 0; position: relative; }
#sb-panel .sb-bild img { width: 100%; height: 100%; object-fit: cover; display: block; filter: saturate(1.05) contrast(1.03); }
#sb-panel .sb-bild::after { content: ""; position: absolute; inset: 0; background: linear-gradient(180deg, transparent 45%, rgba(8,6,4,.92)); }
#sb-panel .sb-bild + .sb-kopf { margin-top: -54px; position: relative; }
#sb-panel .sb-kopf { padding: 16px 18px 6px; }
#sb-panel .sb-tag { display: inline-block; font-size: 11px; letter-spacing: .16em; text-transform: uppercase; color: var(--cyan, #ff8a1e);
  border: 1px solid color-mix(in srgb, var(--cyan, #ff8a1e) 55%, transparent); background: rgba(0,0,0,.45); border-radius: 6px; padding: 2px 8px; }
#sb-panel h2 { margin: 8px 0 2px; font-size: 25px; line-height: 1.15; color: #fff; text-shadow: 0 0 14px color-mix(in srgb, var(--cyan, #ff8a1e) 55%, transparent); }
#sb-panel .sb-unter { margin: 0; color: rgba(255,255,255,.66); font-size: 13px; }
#sb-panel .sb-kacheln { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; padding: 10px 18px 4px; }
#sb-panel .sb-k { padding: 10px 12px; border-radius: 12px; background: rgba(255,255,255,.04); border: 1px solid color-mix(in srgb, var(--cyan, #ff8a1e) 28%, transparent); min-width: 0; }
#sb-panel .sb-k b { display: block; font-size: 19px; font-weight: 700; color: var(--cyan, #ff8a1e); text-shadow: 0 0 10px color-mix(in srgb, var(--cyan, #ff8a1e) 45%, transparent); overflow-wrap: anywhere; }
#sb-panel .sb-k b.sb-lang { font-size: 15px; line-height: 1.3; overflow-wrap: break-word; hyphens: auto; }
#sb-panel .sb-k span { font-size: 11px; letter-spacing: .06em; text-transform: uppercase; color: rgba(255,255,255,.58); }
#sb-panel .sb-text { margin: 12px 18px 4px; color: rgba(255,255,255,.86); }
#sb-panel .sb-liste { display: grid; grid-template-columns: minmax(90px, auto) 1fr; gap: 5px 14px; margin: 12px 18px; font-size: 13px; }
#sb-panel .sb-liste dt { color: rgba(255,255,255,.55); } #sb-panel .sb-liste dd { margin: 0; overflow-wrap: anywhere; }
#sb-panel .sb-liste small { color: rgba(255,255,255,.45); }
#sb-panel .sb-leer { color: rgba(255,255,255,.45); font-style: italic; } #sb-panel .sb-zitat { font-style: italic; color: rgba(255,255,255,.8); }
#sb-panel .sb-hinweis { margin: 10px 18px; font-size: 12px; color: rgba(255,255,255,.62); border-left: 2px solid var(--cyan, #ff8a1e); padding-left: 8px; }
#sb-panel .sb-marke { margin: 8px 18px; font-size: 13px; }
#sb-panel .sb-nah { margin: 12px 18px 4px; } #sb-panel .sb-nah[hidden] { display: none; }
#sb-panel h3 { margin: 0 0 6px; font-size: 11px; letter-spacing: .18em; text-transform: uppercase; color: rgba(255,255,255,.6); }
#sb-panel .sb-chips { display: flex; flex-wrap: wrap; gap: 6px; }
#sb-panel .sb-chip { font: inherit; font-size: 12px; color: #fff; cursor: pointer; padding: 5px 11px; border-radius: 999px;
  background: rgba(0,0,0,.42); border: 1px solid color-mix(in srgb, var(--cyan, #ff8a1e) 45%, transparent); transition: background .15s; }
#sb-panel .sb-chip:hover { background: color-mix(in srgb, var(--cyan, #ff8a1e) 28%, transparent); }
#sb-panel .sb-chip small { color: rgba(255,255,255,.55); }
#sb-panel .sb-quellen { margin: 12px 18px 16px; font-size: 11px; color: rgba(255,255,255,.5); }
#sb-panel a { color: var(--cyan, #ff8a1e); }
#sb-panel .sb-skel { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; padding: 10px 18px; }
#sb-panel .sb-skel i { height: 58px; border-radius: 12px; background: linear-gradient(90deg, rgba(255,255,255,.04), rgba(255,255,255,.1), rgba(255,255,255,.04)); background-size: 200% 100%; animation: sbSkel 1.2s linear infinite; }
@keyframes sbSkel { to { background-position: -200% 0; } }
.sb-ring { pointer-events: none; }
.sb-ring i, .sb-ring b { position: absolute; left: 50%; top: 50%; border-radius: 50%; transform: translate(-50%, -50%); }
.sb-ring i { width: 30px; height: 30px; border: 2px solid var(--cyan, #ff8a1e); box-shadow: 0 0 14px var(--cyan, #ff8a1e); animation: sbPuls 1.8s ease-out infinite; }
.sb-ring b { width: 9px; height: 9px; background: var(--cyan, #ff8a1e); box-shadow: 0 0 10px var(--cyan, #ff8a1e); }
@keyframes sbPuls { from { transform: translate(-50%, -50%) scale(.5); opacity: 1; } to { transform: translate(-50%, -50%) scale(1.6); opacity: 0; } }
.sb-punkt { cursor: pointer; }
.sb-punkt i { position: absolute; inset: 2px; border-radius: 50%; background: #fff; border: 2px solid var(--cyan, #ff8a1e); box-shadow: 0 0 8px var(--cyan, #ff8a1e); }
.sb-punkt span { position: absolute; left: 16px; top: -3px; white-space: nowrap; font: 600 11px/1.2 system-ui, sans-serif; color: #fff; text-shadow: 0 1px 3px #000, 0 0 6px #000; pointer-events: none; }
#sb-globus-ring .sb-gr-a { fill: none; stroke: var(--cyan, #ff8a1e); stroke-width: 2; filter: drop-shadow(0 0 5px var(--cyan, #ff8a1e)); }
#sb-globus-ring .sb-gr-b { fill: var(--cyan, #ff8a1e); }
html.perf-fluessig #sb-panel { background: rgba(10,7,4,.96); } html.perf-fluessig .sb-ring i { animation: none; }
@media (max-width: 900px) {
  #sb-panel { left: 8px; right: 8px; width: auto; top: auto; bottom: calc(72px + env(safe-area-inset-bottom)); max-height: 58vh; border-radius: 18px;
    transform: translateY(24px); }
  #sb-panel .sb-bild { height: 140px; }
  #sb-panel h2 { font-size: 21px; }
  #sb-panel .sb-k b { font-size: 17px; }
}`;
  document.head.append(st);
})();
