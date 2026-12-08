// Lage-Bühne (v4.0.0) – Weltgeschehen wie in der Überwachung.
// Wählt Kevin ein Land, steht es groß als Satellitenbild in der Mitte (Detailkarte aus lagezentrum.js),
// und die Infos schweben als Karten drumherum: Schlagzeile → Bild → Video → Steckbrief → nächste
// Schlagzeile … Alle paar Sekunden verschwindet eine Karte und die nächste schiebt sich darüber.
// Die alte Liste rechts gibt es weiter hinter „☰ Liste“. Ausschalten: Einstellungen → Lagezentrum.
(() => {
  const lage = document.getElementById("lage");
  const wrap = document.querySelector("#lage .lage-map-wrap");
  if (!lage || !wrap) return;

  const MERKER = "friday_lage_buehne";
  const erlaubt = () => { try { return localStorage.getItem(MERKER) !== "0"; } catch { return true; } };
  const handy = () => window.matchMedia("(max-width: 900px)").matches;
  const ruhig = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const TAKT = 3400; // ms bis die nächste Karte kommt

  // ---------- Bühne bauen ----------
  const buehne = document.createElement("div");
  buehne.id = "lage-buehne";
  buehne.className = "lbu hidden";
  buehne.innerHTML = `
    <svg class="lbu-linien" aria-hidden="true"></svg>
    <div class="lbu-kopf">
      <div class="lbu-titel"><span class="lbu-flagge"></span><b class="lbu-name">Land</b><span class="lbu-wert hidden"></span></div>
      <div class="lbu-knoepfe">
        <button type="button" class="lbu-k lbu-pause" title="Anhalten / weiter">⏸</button>
        <button type="button" class="lbu-k lbu-weiter" title="Nächste Karte">›</button>
        <button type="button" class="lbu-k lbu-schaetz" title="Friday schätzt die Lage ein">◉<span class="lbu-wort"> Lage</span></button>
        <button type="button" class="lbu-k lbu-liste" title="Alle Infos als Liste">☰<span class="lbu-wort"> Liste</span></button>
        <button type="button" class="lbu-k lbu-welt" title="Zurück zur Welt">🌍<span class="lbu-wort"> Welt</span></button>
      </div>
    </div>
    <div class="lbu-feld"></div>
    <div class="lbu-laden">Lade Lage …</div>`;
  wrap.append(buehne);
  const feld = buehne.querySelector(".lbu-feld");
  const linien = buehne.querySelector(".lbu-linien");

  // ---------- Zustand ----------
  let land = null;        // {id, name, ...}
  let daten = {};         // meldungen, info, medien, bilder
  let schritt = 0;        // wievielte Karte als Nächstes
  let platz = 0;          // reihum: welcher Platz als Nächstes wechselt
  let uhr = null;
  let pausiert = false, haltMaus = false, haltVideo = false;
  const TYPEN = ["meldung", "bild", "video", "fakt"];
  const slots = () => (handy() ? 2 : 4);

  const an = () => Boolean(land) && erlaubt();

  // Freiraum für die Detailkarte: das Land soll zwischen den Karten in der Mitte stehen.
  function polster(box) {
    const w = (box || wrap).clientWidth || 800, h = (box || wrap).clientHeight || 600;
    if (handy()) return { tl: [14, Math.round(54 + h * 0.24)], br: [14, Math.round(24 + h * 0.26)] };
    const seite = Math.round(Math.min(360, w * 0.27)) + 34;
    return { tl: [seite, 70], br: [seite, 36] };
  }

  // ---------- Karten-Inhalt ----------
  const zeit = (d) => {
    const t = new Date(d).getTime();
    if (!Number.isFinite(t)) return "";
    const min = Math.round((Date.now() - t) / 60000);
    if (min < 1) return "gerade eben";
    if (min < 60) return `vor ${min} Min.`;
    const h = Math.round(min / 60);
    return h < 24 ? `vor ${h} Std.` : `vor ${Math.round(h / 24)} T.`;
  };
  const zahl = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1).replace(".", ",")} Mio.` : Math.round(n).toLocaleString("de-DE"));

  function videos() {
    const m = daten.medien || {};
    const v = (m.videos && m.videos.length ? m.videos : (m.video ? [m.video] : [])).map((id) => ({ yt: id }));
    if (m.webcam?.embed) v.unshift({ cam: m.webcam.embed, titel: m.webcam.titel });
    return v;
  }
  function fakten() {
    const i = daten.info, n = daten.meldungen || [], liste = [];
    if (i) {
      const z = [];
      if (i.hauptstadt) z.push(["Hauptstadt", i.hauptstadt]);
      if (i.einwohner) z.push(["Einwohner", zahl(i.einwohner)]);
      if (i.waehrung) z.push(["Währung", i.waehrung]);
      if (i.region) z.push(["Region", i.region]);
      if (i.luft?.luftqualitaet_index != null && i.luft.bewertung) z.push(["Luft", i.luft.bewertung]);
      if (z.length) liste.push({ titel: "Steckbrief", zeilen: z });
    }
    if (n.length) {
      const quellen = new Set(n.map((x) => x.source).filter(Boolean)).size;
      const bestaetigt = n.filter((x) => x.quellen > 1).length;
      const z = [["Meldungen (24 Std.)", String(n.length)], ["Verschiedene Quellen", String(quellen)]];
      if (bestaetigt) z.push(["Mehrfach bestätigt", String(bestaetigt)]);
      if (daten.bewertung) z.push(["Fridays Einschätzung", { gut: "GUT", schlecht: "SCHLECHT", gemischt: "GEMISCHT" }[daten.bewertung] || daten.bewertung]);
      liste.push({ titel: "Lage-Bild", zeilen: z });
    }
    return liste;
  }
  function liste(typ) {
    if (typ === "meldung") return daten.meldungen || [];
    if (typ === "bild") return daten.bilder || [];
    if (typ === "video") return videos();
    return fakten();
  }

  // Nächste Karte: Schlagzeile, Bild, Video, Fakt – dann die nächste Schlagzeile. Fehlt ein Typ, kommt der nächste.
  function naechste() {
    for (let versuch = 0; versuch < 4; versuch++) {
      const typ = TYPEN[schritt % 4];
      const runde = Math.floor(schritt / 4);
      schritt++;
      const l = liste(typ);
      if (l.length) return { typ, k: runde % l.length, eintrag: l[runde % l.length] };
    }
    return null;
  }

  function karteHtml({ typ, k, eintrag: e }) {
    if (typ === "meldung") {
      const quelle = e.bewertung?.name ? `<span class="lbu-chip s${Number(e.bewertung.stufe) || 3}">${esc(e.bewertung.name)}${e.quellen > 1 ? ` · ✓ ${e.quellen}` : ""}</span>` : "";
      const titel = e.link && /^https?:\/\//i.test(e.link) ? `<a href="${esc(e.link)}" target="_blank" rel="noopener noreferrer">${esc(e.title)}</a>` : esc(e.title);
      return `<div class="lbu-typ">${k === 0 ? "Top-Meldung" : `Schlagzeile ${k + 1}`}</div>
        <h3 class="lbu-schlag">${titel}</h3>
        <div class="lbu-meta"><span>${esc(e.source || "Quelle")}</span>${quelle}<time>${esc(zeit(e.date))}</time></div>`;
    }
    if (typ === "bild") {
      return `<button type="button" class="lbu-bild" data-k="${k}" title="Groß ansehen"><img src="${esc(e.bild)}" alt="${esc(e.titel || "")}" loading="lazy"></button>
        <div class="lbu-unter"><span class="lbu-typ">Bild</span>${e.titel ? `<span class="lbu-bildtitel">${esc(e.titel)}</span>` : ""}${e.quelle ? `<small>${esc(e.quelle)}</small>` : ""}</div>`;
    }
    if (typ === "video") {
      if (e.cam) return `<button type="button" class="lbu-video lbu-cam" data-cam="${esc(e.cam)}"><span class="lbu-play">📹</span><span class="lbu-camtext">Live-Kamera${e.titel ? ` · ${esc(e.titel)}` : ""}<small>Antippen zum Ansehen</small></span></button>
        <div class="lbu-unter"><span class="lbu-typ">Live-Kamera</span></div>`;
      return `<button type="button" class="lbu-video" data-yt="${esc(e.yt)}"><img src="https://img.youtube.com/vi/${encodeURIComponent(e.yt)}/mqdefault.jpg" alt="Video" loading="lazy"><span class="lbu-play">▶</span></button>
        <div class="lbu-unter"><span class="lbu-typ">Video</span><a href="https://www.youtube.com/watch?v=${encodeURIComponent(e.yt)}" target="_blank" rel="noopener noreferrer">auf YouTube ↗</a></div>`;
    }
    return `<div class="lbu-typ">${esc(e.titel)}</div>
      <dl class="lbu-fakten">${e.zeilen.map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join("")}</dl>`;
  }

  // ---------- Karten auf die Bühne ----------
  function zeige(slotNr) {
    const n = slots();
    let slot = slotNr;
    if (slot == null) {
      // reihum, aber ein Platz mit laufendem Video wird übersprungen
      for (let i = 0; i < n; i++) { const s = platz++ % n; if (!feld.querySelector(`.lbu-karte.spielt[data-slot="${s}"]`)) { slot = s; break; } }
      if (slot == null) return false;
    }
    const item = naechste();
    if (!item) return false;
    // Die alte Karte im selben Platz geht – die neue kommt leicht versetzt darüber (sie überlappen kurz).
    feld.querySelectorAll(`.lbu-karte[data-slot="${slot}"]:not(.weg)`).forEach((alt) => {
      if (alt.classList.contains("spielt")) return; // laufendes Video bleibt
      alt.classList.add("weg");
      setTimeout(() => alt.remove(), 900);
    });
    const el = document.createElement("article");
    el.className = `lbu-karte lbu-t-${item.typ} lbu-s${slot}${n === 2 ? " lbu-zwei" : ""}`;
    el.dataset.slot = slot;
    el.style.setProperty("--jx", `${Math.round((Math.random() - 0.5) * 26)}px`);
    el.style.setProperty("--jy", `${Math.round((Math.random() - 0.5) * 18)}px`);
    el.innerHTML = karteHtml(item);
    feld.append(el);
    verdrahte(el, item);
    requestAnimationFrame(() => requestAnimationFrame(() => { el.classList.add("da"); linienZeichnen(); }));
    return true;
  }

  function verdrahte(el, item) {
    el.querySelector(".lbu-bild")?.addEventListener("click", () => window.FridayLage?.bildGross?.(daten.bilder || [], item.k));
    el.querySelector(".lbu-video")?.addEventListener("click", (ev) => {
      const b = ev.currentTarget;
      try { window.FridayWelttour?.pause?.(); } catch { /* egal */ }
      const src = b.dataset.cam
        ? b.dataset.cam
        : `https://www.youtube-nocookie.com/embed/${encodeURIComponent(b.dataset.yt)}?autoplay=1&playsinline=1&rel=0`;
      b.outerHTML = `<div class="lbu-player"><iframe src="${esc(src)}" title="Video" allow="autoplay; fullscreen; encrypted-media" allowfullscreen></iframe>
        <button type="button" class="lbu-zu" title="Video schließen">✕</button></div>`;
      el.classList.add("spielt");
      haltVideo = true;
      el.querySelector(".lbu-zu").addEventListener("click", () => {
        el.classList.remove("spielt");
        haltVideo = Boolean(feld.querySelector(".lbu-karte.spielt"));
        el.classList.add("weg");
        setTimeout(() => el.remove(), 900);
        zeige(Number(el.dataset.slot));
      });
    });
    el.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") haltMaus = true; });
    el.addEventListener("pointerleave", () => { haltMaus = false; });
  }

  // Dünne Leuchtlinien von jeder Karte zur Landesmitte – wie ein Hologramm-Dossier.
  function linienZeichnen() {
    if (buehne.classList.contains("hidden")) return;
    const r = buehne.getBoundingClientRect();
    if (!r.width) return;
    const mx = r.width / 2, my = r.height / 2 + (handy() ? 0 : 16);
    linien.setAttribute("viewBox", `0 0 ${Math.round(r.width)} ${Math.round(r.height)}`);
    const teile = [`<circle class="lbu-ziel" cx="${mx}" cy="${my}" r="5"/><circle class="lbu-ziel-ring" cx="${mx}" cy="${my}" r="18"/>`];
    feld.querySelectorAll(".lbu-karte.da:not(.weg)").forEach((k) => {
      const b = k.getBoundingClientRect();
      const x = Math.min(Math.max(mx, b.left - r.left), b.right - r.left);
      const y = Math.min(Math.max(my, b.top - r.top), b.bottom - r.top);
      teile.push(`<line x1="${x.toFixed(1)}" y1="${y.toFixed(1)}" x2="${mx}" y2="${my}"/><circle class="lbu-punkt" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3"/>`);
    });
    linien.innerHTML = teile.join("");
  }

  function takt() {
    clearInterval(uhr);
    uhr = setInterval(() => {
      if (!an() || pausiert || haltMaus || haltVideo || document.hidden || lage.classList.contains("hidden")) return;
      zeige();
    }, ruhig() ? TAKT * 2 : TAKT);
  }

  // Sobald Inhalte da sind: alle Plätze nacheinander füllen.
  let gefuellt = false;
  function fuellen() {
    if (gefuellt || !an()) return;
    const hat = TYPEN.some((t) => liste(t).length);
    if (!hat) return;
    gefuellt = true;
    hoehe();
    buehne.querySelector(".lbu-laden").classList.add("hidden");
    const n = slots();
    for (let s = 0; s < n; s++) setTimeout(() => { if (an()) zeige(s); }, 250 + s * 420);
    takt();
  }

  // Die Bühne füllt den Rest des Bildschirms unter Suche und Brennpunkten (ohne Scrollen).
  function hoehe() {
    if (!land) return;
    const oben = wrap.getBoundingClientRect().top - lage.getBoundingClientRect().top + lage.scrollTop;
    const unten = parseFloat(getComputedStyle(lage).paddingBottom) || 12;
    const h = `${Math.max(380, Math.round(lage.clientHeight - oben - unten))}px`;
    if (wrap.style.getPropertyValue("--lbu-h") === h) return;
    wrap.style.setProperty("--lbu-h", h);
    try { window.FridayGlobus?.detailKarte?.()?.invalidateSize(); } catch { /* egal */ }
  }

  // ---------- Ein- und Ausschalten ----------
  function aus() {
    land = null; daten = {}; schritt = 0; platz = 0; gefuellt = false; haltVideo = false; haltMaus = false;
    clearInterval(uhr);
    feld.innerHTML = ""; linien.innerHTML = "";
    buehne.classList.add("hidden");
    document.documentElement.classList.remove("lage-buehne", "lage-buehne-liste");
    buehne.querySelector(".lbu-liste").classList.remove("on");
  }
  function ein(id, d) {
    aus();
    land = { id, ...d };
    if (!erlaubt()) { land = null; return; }
    document.documentElement.classList.add("lage-buehne");
    lage.scrollTop = 0;
    hoehe();
    buehne.classList.remove("hidden");
    buehne.classList.toggle("leicht", Boolean(d.leicht));
    buehne.querySelector(".lbu-name").textContent = d.name || "Land";
    buehne.querySelector(".lbu-flagge").textContent = "";
    const w = buehne.querySelector(".lbu-wert"); w.className = "lbu-wert hidden"; w.textContent = "";
    buehne.querySelector(".lbu-laden").classList.remove("hidden");
    buehne.querySelector(".lbu-pause").textContent = pausiert ? "▶" : "⏸";
    linienZeichnen();
  }
  function wertZeigen(v) {
    const w = buehne.querySelector(".lbu-wert");
    const t = { gut: "GUT", schlecht: "SCHLECHT", gemischt: "GEMISCHT" }[v];
    if (!t) return;
    w.className = `lbu-wert ${v}`; w.textContent = t;
  }

  document.addEventListener("friday-lage-buehne", (e) => {
    const { art, id, daten: d } = e.detail || {};
    if (art === "aus") return aus();
    if (art === "land") return ein(id, d || {});
    if (!land || id !== land.id) return;
    if (art === "meldungen") daten.meldungen = Array.isArray(d) ? d : [];
    else if (art === "info") { daten.info = d; if (d?.flagge) buehne.querySelector(".lbu-flagge").textContent = d.flagge; }
    else if (art === "medien") daten.medien = d || {};
    else if (art === "bilder") daten.bilder = Array.isArray(d) ? d : [];
    else if (art === "bewertung") { daten.bewertung = d; wertZeigen(d); }
    fuellen();
    // Keine Meldungen und nichts anderes? Nach kurzer Zeit ehrlich sagen.
    if (art === "meldungen" && !daten.meldungen.length) setTimeout(() => { if (land?.id === id && !gefuellt) buehne.querySelector(".lbu-laden").textContent = "Gerade keine Meldungen – Bilder und Videos kommen gleich."; }, 1200);
  });

  buehne.querySelector(".lbu-pause").addEventListener("click", (e) => { pausiert = !pausiert; e.currentTarget.textContent = pausiert ? "▶" : "⏸"; });
  buehne.querySelector(".lbu-weiter").addEventListener("click", () => { if (an()) zeige(); });
  buehne.querySelector(".lbu-schaetz").addEventListener("click", () => window.FridayLage?.einschaetzen?.());
  buehne.querySelector(".lbu-welt").addEventListener("click", () => document.getElementById("lage-world")?.click());
  buehne.querySelector(".lbu-liste").addEventListener("click", (e) => {
    const on = document.documentElement.classList.toggle("lage-buehne-liste");
    e.currentTarget.classList.toggle("on", on);
  });
  window.addEventListener("resize", () => requestAnimationFrame(() => { hoehe(); linienZeichnen(); }));
  // Ändert sich der Platz (Zentralen-Leiste kommt dazu, Handy dreht sich), passt die Bühne sich an.
  if ("ResizeObserver" in window) new ResizeObserver(() => { if (land) { hoehe(); linienZeichnen(); } }).observe(lage);
  window.addEventListener("friday-settings", () => { if (!erlaubt() && land) aus(); });

  window.FridayLageBuehne = { an, polster, aus, zeige: () => zeige() };
})();
