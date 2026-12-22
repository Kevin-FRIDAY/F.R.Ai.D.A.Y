// Ein Globus für alles (v5.9.0) – Kevins Wunsch: keine eigenen Reiter mehr für die Welt.
// Alles läuft per Sprache im EINEN Weltgeschehen-Globus (lagezentrum.js):
//   • Fokus-Ebene: „zeig mir die Schiffe / Flugzeuge / Satelliten und die ISS / Erdbeben …“ → Welt-Runde und Nachrichten
//     aus, alle anderen Ebenen aus, nur diese Ebene an (wird NICHT gemerkt – beim nächsten Start wieder wie vorher).
//   • Überwachung: „starte Überwachung“ → Überwachungs-Rahmen über dem Globus; Orte („Area 51“, „Pentagon“) zeigt Friday
//     mit Satellitenbild (echtes Aufnahmedatum, Esri Wayback), Vergleichsbild per Schieber und Beschreibung aus dem
//     Orts-Dossier (Lexikon, Karten). Öffentliche Satellitenbilder sind nicht live – das steht immer dabei.
//   • Offizielle Dokumente: „zeig mir offizielle Dokumente“ → A4-Seiten echter Gesetze/Urkunden, Friday blättert zur Stelle
//     und markiert sie farbig.
// Aktionen vom Server (server/src/globus-fokus.js, server/src/amtsdokumente.js):
//   fokus:<ebene>, fokus:ueberwachung, fokus:ort:<jobId>, fokus:vergleich:<tage>, fokus:land:<id>|lat|lon|name, fokus:aus,
//   dok:katalog, dok:zeige:<id>|<abschnitt>|<absatz>|<wort>, dok:zu,
//   v5.10.2: dok:seite:<n>|+1|-1|ende, dok:uebersetzen, dok:original, dok:deutsch:immer|aus
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const F = () => window.Friday || {};
  const api = (p, o) => (F().api || fetch)(p, o);
  const json = async (p) => { const r = await api(p); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || `Fehler ${r.status}`); return j; };
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const warte = (ms) => new Promise((r) => setTimeout(r, ms));
  const lageEl = $("lage");
  const buehne = () => lageEl?.querySelector(".lage-map-wrap") || lageEl;
  const lageOffen = () => Boolean(lageEl && !lageEl.classList.contains("hidden"));
  const oeffneGlobus = () => { if (!lageOffen()) window.FridayLage?.open?.({ stumm: true }); };
  const sprich = (t) => { if (t && $("voice-toggle")?.checked !== false && !F().unterbrochen?.()) { try { F().say?.(t)?.catch?.(() => {}); } catch { /* Stimme optional */ } } };
  const datumDe = (iso) => { const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}.${m[2]}.${m[1]}` : "–"; };

  // ======================================================================= Fokus-Ebenen
  const EBENEN = {
    satelliten: { name: "Satelliten & ISS", ids: ["lage-sats-on"] },
    schiffe: { name: "Schiffe", ids: ["lage-ships-on"] },
    flugzeuge: { name: "Flugzeuge", ids: ["lage-planes-on"] },
    erdbeben: { name: "Erdbeben", ids: ["lage-quakes-on"] },
    feuer: { name: "Brände", ids: ["lage-fires-on"] },
    vulkane: { name: "Vulkane", ids: ["lage-volc-on"] },
    unwetter: { name: "Stürme & Unwetter", ids: ["lage-storms-on", "lage-lp-hurrikan-on"] },
  };
  const ERKENNE = [
    [/^(fokus:satelliten|satelliten|satellit:|satgruppe:|iss_marker)/, "satelliten"],
    [/^(fokus:schiffe|schiffe|schiff:|schiffgruppe:)/, "schiffe"],
    [/^(fokus:flugzeuge|flugzeuge|flugzeug:|fluggruppe:)/, "flugzeuge"],
    [/^fokus:erdbeben/, "erdbeben"], [/^fokus:feuer/, "feuer"], [/^fokus:vulkane/, "vulkane"], [/^fokus:unwetter/, "unwetter"],
  ];
  const schalter = () => [...document.querySelectorAll("#lage-legend .legend-groups input[type=checkbox]")].filter((b) => b.id);
  // Nicht vertrauenswürdiges change-Ereignis → lage-ebenen.js merkt es sich nicht (nur Kevins eigene Klicks werden gemerkt).
  const setze = (b, an) => { if (b && b.checked !== an) { b.checked = an; b.dispatchEvent(new Event("change", { bubbles: true })); } };

  let chip = null, fokusAktiv = null;
  function zeigeChip(text) {
    if (!chip) {
      chip = document.createElement("div");
      chip.id = "gf-chip";
      chip.setAttribute("role", "status");
    }
    if (!chip.isConnected) buehne()?.append(chip);
    chip.innerHTML = `<span class="gf-punkt"></span>${esc(text)}`;
    chip.hidden = false;
  }
  const versteckeChip = () => { if (chip) chip.hidden = true; };

  function nachrichtenAus() {
    try { if (window.FridayLageImmersiv?.aktiv?.()) window.FridayLageImmersiv.aus(); } catch { /* egal */ }
    try { if (window.FridayWelttour?.aktiv?.()) window.FridayWelttour.stopp(true); } catch { /* egal */ }
  }

  function ebeneZeigen(id, { ohneNachrichten = true, ganzeWelt = true } = {}) {
    const e = EBENEN[id];
    if (!e) return;
    oeffneGlobus();
    if (ohneNachrichten) nachrichtenAus();
    ueberwachungAus({ still: true });
    dokZu();
    fokusAktiv = id;
    fokusKlasse(id);
    panelsZu(id);
    // Nach lage-ebenen.js (120 ms): alles andere aus, nur diese Ebene an.
    setTimeout(() => {
      const ziel = new Set(e.ids);
      for (const b of schalter()) setze(b, ziel.has(b.id));
      // v6.1.0: Bei einem bestimmten Ziel (z. B. ISS) fliegt Friday selbst hin – dann nicht auf die ganze Welt zurück.
      if (ganzeWelt) window.FridayGlobus?.welt?.();
    }, 220);
    zeigeChip(`Fokus: ${e.name} · keine Nachrichten`);
  }

  // v6.1.0: Fokus-Ebene → auch Brennpunkt-Routen, Krisenpunkte und (außer bei Satelliten) das ISS-Symbol ausblenden.
  function fokusKlasse(id) {
    const h = document.documentElement;
    h.classList.toggle("gf-fokus", Boolean(id));
    h.classList.toggle("gf-fokus-sat", id === "satelliten");
  }

  // Kevin schaltet selbst eine Ebene um → Fokus vorbei, Routen/Krisenpunkte wieder normal.
  document.addEventListener("change", (e) => {
    if (!e.isTrusted || !fokusAktiv || fokusAktiv === "ueberwachung" || !e.target?.closest?.("#lage-legend")) return;
    fokusAktiv = null; fokusKlasse(null); versteckeChip();
  });

  // v6.1.0 – Kevin: „Zeig mir, was in der Welt passiert“ → nur Brennpunkte und Nachrichten, sonst nichts.
  // Alle Ebenen aus (wird NICHT gemerkt), Steckbrief-Leisten zu, Fokus-Chip weg.
  function nurNachrichten() {
    ueberwachungAus({ still: true });
    dokZu();
    versteckeChip();
    fokusAktiv = null;
    fokusKlasse(null);
    panelsZu();
    setTimeout(() => { for (const b of schalter()) setze(b, false); }, 220);
  }

  // ======================================================================= Überwachung
  let uew = null; // Rahmen-Element
  let ortPanel = null, ortStand = null; // { lat, lon, name, bilder }
  let leafletBereit = null, karte = null, schichtNeu = null, schichtAlt = null;

  function rahmen() {
    if (uew?.isConnected) return uew;
    uew = document.createElement("div");
    uew.id = "gf-uew";
    uew.setAttribute("aria-hidden", "true");
    uew.innerHTML = `<i class="gf-ecke lo"></i><i class="gf-ecke ro"></i><i class="gf-ecke lu"></i><i class="gf-ecke ru"></i>
      <div class="gf-scan"></div>
      <div class="gf-uew-kopf"><span class="gf-rec"></span>ÜBERWACHUNG<em>nur öffentliche Quellen · Satellitenbilder sind nicht live</em></div>`;
    buehne()?.append(uew);
    return uew;
  }

  // Steckbrief-Leisten der anderen Ebenen zuklappen (Satelliten, Schiffe, Flugzeuge).
  const PANELS = { satelliten: "sat-panel", schiffe: "ship-panel", flugzeuge: "plane-panel" };
  function panelsZu(ausser) {
    for (const [k, id] of Object.entries(PANELS)) if (k !== ausser) document.getElementById(id)?.classList.add("hidden");
  }

  function ueberwachungStart() {
    panelsZu();
    oeffneGlobus();
    nachrichtenAus();
    dokZu();
    fokusAktiv = "ueberwachung";
    fokusKlasse(null);
    versteckeChip();
    setTimeout(() => { for (const b of schalter()) setze(b, false); }, 220);
    rahmen();
    document.documentElement.classList.add("gf-uew-an");
  }

  function ueberwachungAus({ still = false } = {}) {
    uew?.remove(); uew = null;
    ortPanel?.remove(); ortPanel = null; ortStand = null;
    if (karte) { try { karte.remove(); } catch { /* egal */ } karte = null; }
    document.documentElement.classList.remove("gf-uew-an");
    if (!still && fokusAktiv === "ueberwachung") fokusAktiv = null;
  }

  async function ladeLeaflet() {
    if (window.L?.map) return window.L;
    if (!document.getElementById("leaflet-css")) {
      const l = document.createElement("link"); l.id = "leaflet-css"; l.rel = "stylesheet";
      l.href = "https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css"; document.head.append(l);
    }
    const m = await import("https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet-src.esm.js");
    window.L = window.L?.map ? window.L : m;
    return window.L;
  }

  function panelGeruest(titel) {
    rahmen();
    document.documentElement.classList.add("gf-uew-an");
    ortPanel?.remove();
    if (karte) { try { karte.remove(); } catch { /* egal */ } karte = null; }
    ortPanel = document.createElement("section");
    ortPanel.id = "gf-ort";
    ortPanel.setAttribute("aria-label", `Überwachung: ${titel}`);
    ortPanel.innerHTML = `
      <div class="gf-bild">
        <div class="gf-karte" id="gf-karte"></div>
        <div class="gf-bild-info"><span class="gf-lade">Satellitenbild wird gesucht …</span></div>
      </div>
      <div class="gf-akte">
        <div class="gf-akte-kopf"><span class="gf-tag">Ziel</span><h2>${esc(titel)}</h2></div>
        <ol class="gf-schritte"></ol>
        <div class="gf-inhalt"></div>
      </div>`;
    buehne()?.append(ortPanel);
    return ortPanel;
  }

  async function ortZeigen(jobId) {
    ueberwachungStart();
    const p = panelGeruest("Ziel wird gesucht …");
    const schritte = p.querySelector(".gf-schritte");
    let job = null;
    for (let i = 0; i < 90; i++) {
      try { job = await json(`/api/dossier/job/${encodeURIComponent(jobId)}`); } catch { job = null; }
      if (!ortPanel || ortPanel !== p) return; // inzwischen etwas anderes gezeigt
      if (job?.schritte) schritte.innerHTML = job.schritte.slice(-6).map((s) => `<li class="s-${s.status === "ok" ? "ok" : s.status === "fehler" ? "fehler" : "laeuft"}">${esc(s.name)}${s.text ? ` <small>${esc(s.text)}</small>` : ""}</li>`).join("");
      if (job && job.status !== "läuft") break;
      await warte(1000);
    }
    if (!job || job.status !== "fertig") {
      p.querySelector(".gf-inhalt").innerHTML = `<p class="gf-fehler">${esc(job?.fehler || "Der Ort ließ sich nicht laden.")}</p>`;
      p.querySelector(".gf-bild-info").textContent = "Kein Bild.";
      return;
    }
    let ort;
    try { ort = await json(`/api/fokus/ort/${encodeURIComponent(job.dossierId)}`); }
    catch (e) { p.querySelector(".gf-inhalt").innerHTML = `<p class="gf-fehler">${esc(e.message)}</p>`; return; }
    schritte.remove();
    zeigeAkte(p, ort);
    window.FridayGlobus?.zu?.(Number(ort.ort.lon), Number(ort.ort.lat), 14);
    ortStand = { lat: ort.ort.lat, lon: ort.ort.lon, name: ort.name, bbox: ort.ort.bbox };
    const bilder = await ladeBilder(p, ortStand, 0);
    // Antwort kam nicht rechtzeitig vom Server? Dann jetzt vorlesen (einmal).
    if (job.sprechen) {
      sprich(`${ort.name}. ${ort.sprechtext || ""} ${bilder?.satz || ""}`.replace(/\s+/g, " ").trim());
      api(`/api/dossier/job/${encodeURIComponent(jobId)}?gesprochen=1`).catch(() => {});
    }
  }

  function zeigeAkte(p, ort) {
    p.querySelector(".gf-akte-kopf h2").textContent = ort.name;
    p.querySelector(".gf-akte-kopf .gf-tag").textContent = `${ort.typ?.icon || "◎"} ${ort.typ?.name || "Ort"}`;
    const text = ort.kurztext?.text || ort.ort?.beschreibung || "";
    p.querySelector(".gf-inhalt").innerHTML = `
      ${text ? `<p class="gf-text">${esc(text.length > 700 ? text.slice(0, 700).replace(/\s+\S*$/, "") + " …" : text)}</p>` : ""}
      ${ort.kurztext?.link ? `<p class="gf-q">Lexikon: <a href="${esc(ort.kurztext.link)}" target="_blank" rel="noopener">Wikipedia</a>${ort.kurztext.stand ? `, Stand ${datumDe(ort.kurztext.stand)}` : ""}</p>` : ""}
      ${ort.fakten?.length ? `<dl class="gf-fakten">${ort.fakten.map((f) => `<dt>${esc(f.label)}</dt><dd>${esc(f.wert)}</dd>`).join("")}</dl>` : ""}
      ${ort.eingeschraenkt ? `<p class="gf-hinweis">Militär- oder Sicherheitsgelände: Friday zeigt nur Lexikon und das öffentliche Kartenbild, zählt und deutet dort nichts.</p>` : ""}
      <p class="gf-hinweis">Friday sagt nur, was die Quellen hergeben. Gebäude, Fahrzeuge oder „Aktivitäten“ werden nicht geschätzt.</p>
      <p class="gf-q">Quellen: ${(ort.quellen || []).map((q) => q.url ? `<a href="${esc(q.url)}" target="_blank" rel="noopener">${esc(q.name)}</a>` : esc(q.name)).join(" · ") || "–"}</p>`;
  }

  async function ladeBilder(p, o, tage) {
    const info = p.querySelector(".gf-bild-info");
    let b;
    try { b = await json(`/api/wayback?lat=${o.lat}&lon=${o.lon}${tage ? `&tage=${tage}` : ""}`); }
    catch (e) { info.innerHTML = `<span class="gf-fehler">${esc(e.message)}</span>`; return null; }
    if (!ortPanel || ortPanel !== p) return b;
    o.bilder = b;
    try { await zeigeKarte(p, o, b); }
    catch { info.innerHTML = `<span class="gf-fehler">Kartenansicht konnte nicht laden.</span>`; return b; }
    const zeile = (x, art) => x ? `<span class="gf-b gf-b-${art}"><b>${art === "neu" ? "Neuestes Bild" : "Vergleich"}</b> Aufnahme ${datumDe(x.datum)}${x.aufloesungM ? ` · ${String(x.aufloesungM).replace(".", ",")} m/Pixel` : ""}${x.anbieter ? ` · ${esc(x.anbieter)}` : ""}</span>` : "";
    info.innerHTML = b.neu
      ? `${zeile(b.vergleich, "alt")}${zeile(b.neu, "neu")}<small>Quelle: Esri World Imagery Wayback · Aufnahmedatum laut Esri-Metadaten · nicht live${b.vergleich ? " · Schieber ziehen zum Vergleichen" : " · kein älteres Bild mit anderem Datum vorhanden"}</small>`
      : `<span class="gf-fehler">Für diesen Ort gibt es kein Satellitenbild mit Aufnahmedatum.</span>`;
    return b;
  }

  async function zeigeKarte(p, o, b) {
    leafletBereit ??= ladeLeaflet().catch((e) => { leafletBereit = null; throw e; });
    const L = await leafletBereit;
    const el = p.querySelector("#gf-karte");
    if (!el || !b.neu) return;
    if (!karte) {
      karte = L.map(el, { zoomControl: false, attributionControl: true, maxZoom: 19 });
      karte.attributionControl.setPrefix("");
      const bb = o.bbox;
      if (Array.isArray(bb) && bb.length === 4 && (bb[2] - bb[0]) < 0.4 && (bb[3] - bb[1]) < 0.4) karte.fitBounds([[bb[1], bb[0]], [bb[3], bb[2]]], { maxZoom: 17 });
      else karte.setView([o.lat, o.lon], 16);
    }
    const nennung = "Esri, Maxar, Earthstar Geographics & GIS-Community (World Imagery Wayback)";
    if (schichtNeu) karte.removeLayer(schichtNeu);
    if (schichtAlt) karte.removeLayer(schichtAlt);
    schichtAlt = null;
    schichtNeu = L.tileLayer(b.neu.kachel, { maxZoom: 19, maxNativeZoom: 19, attribution: nennung }).addTo(karte);
    p.querySelector(".gf-schieber")?.remove();
    if (b.vergleich) {
      schichtAlt = L.tileLayer(b.vergleich.kachel, { maxZoom: 19, maxNativeZoom: 19, attribution: nennung, pane: "overlayPane" }).addTo(karte);
      schieberAn(p, schichtAlt);
    }
    setTimeout(() => karte?.invalidateSize(), 60);
  }

  // Vergleichs-Schieber: links das alte Bild, rechts das neue.
  function schieberAn(p, schicht) {
    const wrap = p.querySelector(".gf-bild");
    const s = document.createElement("div");
    s.className = "gf-schieber";
    s.innerHTML = `<span class="gf-sl">früher</span><i></i><span class="gf-sr">neu</span>`;
    wrap.append(s);
    let anteil = 0.5;
    const pane = karte.getPane("overlayPane");
    const clip = () => {
      if (!karte) return;
      const g = karte.getSize();
      const nw = karte.containerPointToLayerPoint([0, 0]);
      const se = karte.containerPointToLayerPoint([g.x * anteil, g.y]);
      pane.style.clip = `rect(${nw.y}px, ${se.x}px, ${se.y}px, ${nw.x}px)`;
      s.style.left = `${anteil * 100}%`;
    };
    karte.on("move zoom resize", clip);
    const zieh = (e) => {
      const r = wrap.getBoundingClientRect();
      const x = (e.touches ? e.touches[0].clientX : e.clientX) - r.left;
      anteil = Math.max(0.02, Math.min(0.98, x / r.width));
      clip();
    };
    const an = (e) => { e.preventDefault(); e.stopPropagation(); karte.dragging.disable(); addEventListener("pointermove", zieh); addEventListener("pointerup", aus, { once: true }); };
    const aus = () => { removeEventListener("pointermove", zieh); karte?.dragging.enable(); };
    s.addEventListener("pointerdown", an);
    clip();
    // kleine Vorführung: einmal hin und her, damit man den Unterschied sieht
    (async () => { for (const a of [0.5, 0.25, 0.75, 0.5]) { await warte(450); anteil = a; clip(); } })();
    void schicht;
  }

  async function vergleich(tage) {
    if (!ortPanel || !ortStand) return;
    const b = await ladeBilder(ortPanel, ortStand, Number(tage) || 0);
    void b;
  }

  function landZeigen(roh) {
    const [id, lat, lon, name] = String(roh).split("|");
    ueberwachungStart();
    ortPanel?.remove(); ortPanel = null; ortStand = null;
    // v5.10.2: das RICHTIGE Land wählen (vorher blieb das zuletzt gewählte Land, z. B. USA, im Fenster stehen).
    if (id && window.FridayLage?.showCountry) window.FridayLage.showCountry(id, { stumm: true });
    else if (Number.isFinite(Number(lat))) window.FridayGlobus?.zu?.(Number(lon), Number(lat), 2.6);
    zeigeChip(`Überwachung: ${name || "Land"} · wähle einen Ort`);
  }

  // ======================================================================= Offizielle Dokumente (A4)
  let dok = null; // { el, doc, seiten, seite }
  const SEITE_ZEILEN = 40, ZEICHEN = 78; // Seite im festen A4-Maß (595 × 842), Schrift fest → gleiche Umbrüche auf Mac und iPhone

  function dokRahmen() {
    if (dok?.el?.isConnected) return dok.el;
    const el = document.createElement("section");
    el.id = "gf-dok";
    el.setAttribute("aria-label", "Offizielle Dokumente");
    el.innerHTML = `<div class="gf-dok-kopf"><span class="gf-tag">Offizielle Dokumente</span><b class="gf-dok-titel"></b><button type="button" class="gf-dok-pfeil" data-r="erste" aria-label="Erste Seite" title="Erste Seite">«</button><button type="button" class="gf-dok-pfeil" data-r="-1" aria-label="Vorherige Seite" title="Vorherige Seite (←)">‹</button><span class="gf-dok-seite"></span><button type="button" class="gf-dok-pfeil" data-r="1" aria-label="Nächste Seite" title="Nächste Seite (→)">›</button><button type="button" class="gf-dok-pfeil" data-r="ende" aria-label="Letzte Seite" title="Letzte Seite">»</button><button type="button" class="gf-dok-sprache" hidden>Deutsch</button><button type="button" class="gf-dok-x" aria-label="Schließen">✕</button></div>
      <div class="gf-dok-akten" hidden></div>
      <div class="gf-dok-buehne"><div class="gf-blatt-wrap"></div></div>
      <div class="gf-dok-fuss"></div>`;
    el.querySelector(".gf-dok-x").addEventListener("click", dokZu);
    el.querySelectorAll(".gf-dok-pfeil").forEach((b) => b.addEventListener("click", () => {
      const r = b.dataset.r;
      seiteWechseln(r === "erste" ? "1" : r === "ende" ? "ende" : Number(r) > 0 ? "+1" : "-1");
    }));
    el.querySelector(".gf-dok-sprache").addEventListener("click", () => (dok?.deutsch ? originalZeigen() : uebersetzeSeite()));
    // Wischen auf dem Blatt (iPhone/Trackpad): links = weiter, rechts = zurück
    let wx = null, wy = 0;
    const b = el.querySelector(".gf-dok-buehne");
    b.addEventListener("pointerdown", (e) => { wx = e.clientX; wy = e.clientY; });
    b.addEventListener("pointerup", (e) => {
      if (wx === null) return;
      const dx = e.clientX - wx, dy = e.clientY - wy; wx = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) seiteWechseln(dx < 0 ? "+1" : "-1");
    });
    b.addEventListener("pointercancel", () => { wx = null; });
    buehne()?.append(el);
    dok = { el, doc: null, seiten: [], seite: 0, deutsch: false, de: new Map() };
    addEventListener("resize", skaliere);
    return el;
  }
  function dokZu() { dok?.el?.remove(); dok = null; }

  // Pfeiltasten blättern, solange ein Dokument offen ist (nicht beim Tippen in ein Feld).
  addEventListener("keydown", (e) => {
    if (!dok?.doc || !dok.seiten.length || e.metaKey || e.ctrlKey || e.altKey) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || "") || document.activeElement?.isContentEditable) return;
    const r = { ArrowRight: "+1", ArrowLeft: "-1", PageDown: "+1", PageUp: "-1", Home: "1", End: "ende" }[e.key];
    if (r) { e.preventDefault(); seiteWechseln(r); }
  });

  // „zeig mir Seite 6“, „nächste Seite“, Pfeile, Wischen
  async function seiteWechseln(wohin) {
    if (!dok?.doc || !dok.seiten.length) return;
    const n = dok.seiten.length;
    let ziel = wohin === "+1" ? dok.seite + 1 : wohin === "-1" ? dok.seite - 1 : wohin === "ende" ? n - 1 : Number(wohin) - 1;
    if (!Number.isFinite(ziel)) return;
    if (ziel >= n) { ziel = n - 1; if (/^\d+$/.test(String(wohin))) sprich(`Das Dokument hat nur ${n} Seiten. Hier ist die letzte.`); }
    if (ziel < 0) ziel = 0;
    dok.markierung = null;
    await blaetternZu(ziel);
    if (dok?.deutsch) uebersetzeSeite({ still: true });
  }

  // ---------------------------------------------------------- Übersetzen (v5.10.2)
  // Kevin: „Friday, übersetz mir das“ → die gezeigte Seite auf Deutsch. Maschinell (Friday, KI), klar beschriftet.
  // Einstellung friday_dok_deutsch = "1": jede Seite gleich auf Deutsch. Original immer per Knopf/„zeig das Original“.
  const immerDeutsch = () => { try { return localStorage.getItem("friday_dok_deutsch") === "1"; } catch { return false; } };
  async function uebersetzeSeite({ still = false } = {}) {
    if (!dok?.doc || !dok.seiten.length) return;
    const nr = dok.seite;
    const texte = [...new Set(dok.seiten[nr].map((b) => b.text))].filter((t) => !dok.de.has(t));
    dok.deutsch = true;
    if (texte.length) {
      const lbl = dok.el.querySelector(".gf-dok-seite");
      lbl.textContent = `übersetzt … Seite ${nr + 1} / ${dok.seiten.length}`;
      try {
        const r = await api("/api/amtsdokumente/uebersetzen", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ texte }) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || `Fehler ${r.status}`);
        texte.forEach((t, i) => { if (j.texte?.[i]) dok?.de.set(t, j.texte[i]); });
      } catch (e) {
        if (!dok) return;
        dok.deutsch = false;
        zeichneSeiten();
        if (!still) sprich(`Übersetzen klappt gerade nicht. ${e.message}`);
        return;
      }
      if (!dok || dok.seite !== nr) return;
    }
    zeichneSeiten();
  }
  function originalZeigen() { if (!dok) return; dok.deutsch = false; zeichneSeiten(); }

  function skaliere() {
    const w = dok?.el?.querySelector(".gf-dok-buehne");
    if (!w) return;
    const zwei = false; // v5.10.1 – Kevin: immer nur eine Seite, damit man den Globus daneben sieht
    const breit = zwei ? 595 * 2 + 24 : 595;
    const f = Math.min((w.clientWidth - 16) / breit, (w.clientHeight - 16) / 842);
    w.style.setProperty("--gf-f", String(Math.max(0.3, f)));
    w.classList.toggle("zwei", zwei);
  }

  async function katalogZeigen() {
    oeffneGlobus(); nachrichtenAus(); ueberwachungAus({ still: true });
    const el = dokRahmen();
    el.querySelector(".gf-dok-titel").textContent = "Aktenschrank";
    el.querySelectorAll(".gf-dok-pfeil, .gf-dok-sprache").forEach((b) => { b.hidden = true; });
    if (dok) dok.doc = null;
    el.querySelector(".gf-dok-seite").textContent = "";
    el.querySelector(".gf-dok-fuss").textContent = "Nur echte öffentliche Texte: Bundesgesetze (gesetze-im-internet.de) und historische Urkunden (Wikisource). Sag: „Grundgesetz Artikel 5“ oder „such im Strafgesetzbuch nach Notwehr“.";
    let k = [];
    try { k = (await json("/api/amtsdokumente")).katalog; } catch { /* leer */ }
    if (!dok) return;
    const wrap = el.querySelector(".gf-blatt-wrap");
    wrap.className = "gf-blatt-wrap gf-schrank";
    wrap.innerHTML = k.map((d) => `<button type="button" class="gf-deckblatt" data-id="${esc(d.id)}"><small>${esc(d.quelle)}</small><b>${esc(d.kurz)}</b><span>${esc(d.titel)}</span></button>`).join("");
    wrap.querySelectorAll(".gf-deckblatt").forEach((b) => b.addEventListener("click", () => dokZeigen(`${b.dataset.id}|0||`)));
    el.querySelector(".gf-dok-buehne").style.removeProperty("--gf-f");
  }

  // Abschnitte → Seiten (Schätzung über Zeilen; Schrift und Seitenmaß sind fest).
  function seitenBauen(doc) {
    const seiten = [];
    let akt = [], zeilen = 0;
    const neueSeite = () => { if (akt.length) seiten.push(akt); akt = []; zeilen = 0; };
    const zeilenVon = (t, faktor = 1) => Math.ceil((t.length * faktor) / ZEICHEN) + 0.45;
    doc.abschnitte.forEach((a, ai) => {
      if (a.gliederung && a.gliederung !== doc.abschnitte[ai - 1]?.gliederung) {
        if (zeilen > SEITE_ZEILEN - 6) neueSeite();
        akt.push({ art: "gl", text: a.gliederung, ai }); zeilen += 2.2;
      }
      const kopf = [a.nr, a.titel].filter(Boolean).join(" ");
      if (kopf) { if (zeilen > SEITE_ZEILEN - 4) neueSeite(); akt.push({ art: "h", text: kopf, ai }); zeilen += 1.8; }
      a.text.forEach((t, ti) => {
        // lange Absätze in Satzgruppen teilen, damit sie über Seiten laufen können
        const stuecke = [];
        if (t.length > ZEICHEN * 14) {
          let s = "";
          for (const satz of t.split(/(?<=[.;:])\s+/)) { if ((s + " " + satz).length > ZEICHEN * 12 && s) { stuecke.push(s); s = satz; } else s = s ? `${s} ${satz}` : satz; }
          if (s) stuecke.push(s);
        } else stuecke.push(t);
        stuecke.forEach((st, si) => {
          const z = zeilenVon(st);
          if (zeilen + z > SEITE_ZEILEN && akt.length) neueSeite();
          akt.push({ art: "p", text: st, ai, ti, weiter: si > 0 }); zeilen += z;
        });
      });
    });
    neueSeite();
    return seiten;
  }

  function seiteHtml(nr) {
    const s = dok.seiten[nr];
    if (!s) return `<div class="gf-blatt leer"></div>`;
    const m = dok.markierung;
    const wortRe = m?.wort ? new RegExp(`(${m.wort.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "gi") : null;
    const inhalt = s.map((b) => {
      const markiert = m && b.ai === m.ai && (m.ti === null || b.ti === m.ti || b.art === "h");
      const de = dok.deutsch ? dok.de.get(b.text) : null;
      let t = esc(de || b.text);
      if (markiert && wortRe && b.art === "p" && !de) t = t.replace(wortRe, "<mark>$1</mark>");
      const cls = markiert ? " class=\"markiert\"" : "";
      return b.art === "gl" ? `<h3${cls}>${t}</h3>` : b.art === "h" ? `<h4${cls}>${t}</h4>` : `<p${cls}>${t}</p>`;
    }).join("");
    return `<div class="gf-blatt"><div class="gf-blatt-kopf">${esc(dok.doc.kurz)}</div>${inhalt}<div class="gf-blatt-fuss">Seite ${nr + 1} von ${dok.seiten.length} · ${esc(dok.doc.quelle)}${dok.deutsch ? " · Maschinell übersetzt (Friday, KI), verbindlich ist das Original" : ""}</div></div>`;
  }

  function zeichneSeiten() {
    const el = dok.el;
    const wrap = el.querySelector(".gf-blatt-wrap");
    wrap.className = "gf-blatt-wrap";
    const zwei = el.querySelector(".gf-dok-buehne").classList.contains("zwei");
    const links = zwei ? dok.seite - (dok.seite % 2) : dok.seite;
    wrap.innerHTML = zwei ? seiteHtml(links) + seiteHtml(links + 1) : seiteHtml(links);
    el.querySelector(".gf-dok-seite").textContent = `Seite ${dok.seite + 1} / ${dok.seiten.length}`;
    const sp = el.querySelector(".gf-dok-sprache");
    sp.hidden = false;
    sp.textContent = dok.deutsch ? "Original" : "Deutsch";
    sp.classList.toggle("an", !!dok.deutsch);
    el.classList.toggle("gf-deutsch", !!dok.deutsch);
    el.querySelectorAll(".gf-dok-pfeil").forEach((b) => { b.hidden = false; b.disabled = Number(b.dataset.r) > 0 ? dok.seite >= dok.seiten.length - 1 : dok.seite <= 0; });
    wrap.querySelector(".markiert")?.scrollIntoView?.({ block: "center" });
  }

  // Sichtbar blättern: bis zu 7 Blätter umschlagen, bei weiten Sprüngen dazwischen springen.
  async function blaetternZu(ziel) {
    const start = dok.seite;
    if (ziel === start) { zeichneSeiten(); return; }
    const schritte = Math.min(7, Math.abs(ziel - start));
    const richtung = ziel > start ? 1 : -1;
    const wrap = dok.el.querySelector(".gf-blatt-wrap");
    for (let i = 1; i <= schritte; i++) {
      const nr = i === schritte ? ziel : Math.round(start + ((ziel - start) * i) / schritte);
      const blatt = document.createElement("div");
      blatt.className = `gf-umschlag ${richtung > 0 ? "vor" : "zurueck"}`;
      blatt.innerHTML = seiteHtml(dok.seite);
      wrap.append(blatt);
      dok.seite = nr;
      dok.el.querySelector(".gf-dok-seite").textContent = `blättert … Seite ${nr + 1} / ${dok.seiten.length}`;
      await warte(i === schritte ? 420 : 170);
      blatt.remove();
      if (!dok) return;
      if (i < schritte) wrap.querySelectorAll(".gf-blatt").forEach((b, k) => { if (k === 0) b.outerHTML = seiteHtml(nr); });
    }
    zeichneSeiten();
  }

  async function dokZeigen(roh, { behalteOrt = false } = {}) {
    const [id, abs, absatz, wortRoh] = String(roh).split("|");
    oeffneGlobus(); nachrichtenAus();
    if (!behalteOrt) ueberwachungAus({ still: true });
    const el = dokRahmen();
    skaliere();
    if (!dok.doc || dok.doc.id !== id) {
      el.querySelector(".gf-dok-titel").textContent = "Akte wird geholt …";
      el.querySelector(".gf-blatt-wrap").innerHTML = `<div class="gf-blatt"><p class="gf-lade">Lade das Dokument von der offiziellen Quelle …</p></div>`;
      try { dok.doc = await json(`/api/amtsdokumente/${encodeURIComponent(id)}`); }
      catch (e) { el.querySelector(".gf-blatt-wrap").innerHTML = `<div class="gf-blatt"><p class="gf-fehler">${esc(e.message)}</p></div>`; return; }
      if (!dok) return;
      dok.seiten = seitenBauen(dok.doc);
      dok.seite = 0;
      dok.de = new Map();
      dok.deutsch = immerDeutsch();
      el.querySelector(".gf-dok-titel").textContent = dok.doc.titel;
      el.querySelector(".gf-dok-fuss").innerHTML = `Quelle: <a href="${esc(dok.doc.url)}" target="_blank" rel="noopener">${esc(dok.doc.quelle)}</a> · ${esc(dok.doc.lizenz)} · abgerufen ${datumDe(dok.doc.abgerufen)} · Friday markiert nur, was wörtlich im Text steht.`;
      zeichneSeiten();
      await warte(250);
    }
    const ai = Number(abs) || 0;
    const ti = absatz === "" || absatz == null ? null : Number(absatz);
    const wort = wortRoh ? decodeURIComponent(wortRoh) : "";
    dok.markierung = (ai || ti !== null || wort) ? { ai, ti, wort } : null;
    let ziel = dok.seiten.findIndex((s) => s.some((b) => b.ai === ai && (ti === null || b.ti === ti)));
    if (ziel < 0) ziel = 0;
    await blaetternZu(ziel);
    if (dok?.deutsch) uebersetzeSeite({ still: true });
  }

  // ======================================================================= Aktionen vom Server
  addEventListener("friday-aktionen", (e) => {
    const acts = (e.detail?.actions || []).filter((x) => typeof x === "string");
    const finde = (p) => acts.find((a) => a.startsWith(p));
    // v9.5.0 (Kevin: „Area 51 – schneller zum Ziel, nicht 2–3 Min. suchen“): bekannter Ort → sofort hinfliegen
    // (fokus:hin:lat|lon|name), Dossier lädt nebenher, die Akten gehen gleich nach dem Flug auf statt erst danach.
    const hin = finde("fokus:hin:");
    if (hin) {
      const [lat, lon] = hin.slice(10).split("|").map(Number);
      if (Number.isFinite(lat) && Number.isFinite(lon)) {
        const warZu = !lageOffen();
        oeffneGlobus();
        setTimeout(() => window.FridayGlobus?.zu?.(lon, lat, 14), warZu ? 900 : 0); // frisch geöffnet: Globus erst aufbauen lassen
      }
    }
    const dOrt = finde("dok:ort:");
    if (dOrt) {
      const o = finde("fokus:ort:"), l = finde("fokus:land:");
      (async () => {
        if (o) { ortZeigen(o.slice(10)); await warte(hin ? 1400 : 3500); }
        else if (l) { landZeigen(l.slice(11)); await warte(2500); }
        await aktenZeigen(dOrt.slice(8), { behalteOrt: !!(o || l) });
      })();
      return;
    }
    const d = finde("dok:");
    if (d?.startsWith("dok:akte:")) { if (aktenWechsel) aktenWechsel(d.slice(9)); else sprich("Gerade ist keine Aktenmappe offen."); return; }
    if (d?.startsWith("dok:katalog") || d?.startsWith("dok:zeige:")) { const lz = dok?.el?.querySelector(".gf-dok-akten"); if (lz) lz.hidden = true; }
    if (d === "dok:katalog") return void katalogZeigen();
    if (d === "dok:zu") return void dokZu();
    if (d?.startsWith("dok:zeige:")) return void dokZeigen(d.slice(10));
    if (d?.startsWith("dok:seite:")) return void seiteWechseln(d.slice(10));
    if (d === "dok:uebersetzen") return void uebersetzeSeite();
    if (d === "dok:original") return void originalZeigen();
    if (d === "dok:deutsch:immer" || d === "dok:deutsch:aus") {
      try { localStorage.setItem("friday_dok_deutsch", d.endsWith("immer") ? "1" : "0"); } catch { /* egal */ }
      if (d.endsWith("immer")) uebersetzeSeite({ still: true }); else originalZeigen();
      return;
    }
    if (acts.includes("fokus:aus")) { ueberwachungAus(); versteckeChip(); fokusAktiv = null; fokusKlasse(null); return; }
    if (acts.includes("fokus:ueberwachung")) return void ueberwachungStart();
    const ort = finde("fokus:ort:");
    if (ort) return void ortZeigen(ort.slice(10));
    const v = finde("fokus:vergleich:");
    if (v) return void vergleich(v.slice(16));
    const land = finde("fokus:land:");
    if (land) return void landZeigen(land.slice(11));
    if (acts.includes("welttour")) return void nurNachrichten();
    for (const [re, id] of ERKENNE) {
      if (!acts.some((a) => re.test(a))) continue;
      ebeneZeigen(id, { ganzeWelt: !acts.some((a) => /^(satellit|schiff|flugzeug):/.test(a)) });
      // v6.1.0: „Zeig mir die ISS“ → ISS mit Steckbrief UND alle anderen Satelliten (Gruppen-Filter nur für diesmal auf alle).
      if (acts.includes("sat_alle")) window.FridaySatelliten?.alle?.();
      if (acts.includes("iss_marker")) window.FridayLageImmersiv?.iss?.();
      return;
    }
  });

  // ======================================================================= Akten zu einem Ort (v5.9.1)
  // roh = "id~wort,id~wort": echte öffentliche Dokumente zum Ort, Friday blättert zur Stelle und markiert sie.
  let katalogCache = null;
  async function aktenZeigen(roh, { behalteOrt = true } = {}) {
    const akten = String(roh).split(",").map((x) => { const [id, w] = x.split("~"); return { id, wort: w ? decodeURIComponent(w) : "" }; }).filter((a) => a.id);
    if (!akten.length) return;
    oeffneGlobus(); nachrichtenAus();
    const el = dokRahmen();
    skaliere();
    try { katalogCache ||= (await json("/api/amtsdokumente")).katalog; } catch { katalogCache = []; }
    if (!dok) return;
    const leiste = el.querySelector(".gf-dok-akten");
    const zeige = async (a) => {
      leiste.querySelectorAll("button").forEach((b) => b.classList.toggle("an", b.dataset.id === a.id));
      if (!dok.doc || dok.doc.id !== a.id) {
        el.querySelector(".gf-dok-titel").textContent = "Akte wird geholt …";
        el.querySelector(".gf-blatt-wrap").className = "gf-blatt-wrap";
        el.querySelector(".gf-blatt-wrap").innerHTML = `<div class="gf-blatt"><p class="gf-lade">Lade die Akte von der offiziellen Quelle … (große Akten brauchen beim ersten Mal etwas)</p></div>`;
      }
      let f = null;
      if (a.wort) { try { f = await json(`/api/amtsdokumente/${encodeURIComponent(a.id)}/suche?wort=${encodeURIComponent(a.wort)}`); } catch { f = null; } }
      if (!dok) return;
      const stelle = f && f.treffer ? `${f.abschnitt}|${f.absatz ?? ""}|${encodeURIComponent(a.wort)}` : "0||";
      await dokZeigen(`${a.id}|${stelle}`, { behalteOrt });
    };
    // v9.5.0 (Kevin: „Werkzeuge zum Wechseln der Akten“): ◀ Akte n/N ▶ plus je Akte ein Knopf; per Sprache
    // „nächste Akte“, „vorherige Akte“, „Akte 2“ (Aktion dok:akte:+1|-1|N). Beim Wechsel sagt Friday kurz, was es ist.
    const kurz = (a) => katalogCache.find((k) => k.id === a.id)?.kurz || a.id;
    leiste.innerHTML = `<span class="gf-akte-wechsel"><button type="button" class="gf-akte-pfeil" data-r="-1" title="Vorherige Akte" aria-label="Vorherige Akte">◀</button><b class="gf-akte-nr"></b><button type="button" class="gf-akte-pfeil" data-r="1" title="Nächste Akte" aria-label="Nächste Akte">▶</button></span>`
      + akten.map((a) => `<button type="button" class="gf-akte-knopf" data-id="${esc(a.id)}">${esc(kurz(a))}</button>`).join("");
    leiste.hidden = akten.length < 2;
    let aktIdx = 0;
    const wechsle = async (i, { ansage = false } = {}) => {
      if (!dok) return;
      aktIdx = ((i % akten.length) + akten.length) % akten.length;
      leiste.querySelector(".gf-akte-nr").textContent = `Akte ${aktIdx + 1}/${akten.length}`;
      if (ansage) sprich(`Akte ${aktIdx + 1} von ${akten.length}: ${kurz(akten[aktIdx])}.`);
      await zeige(akten[aktIdx]);
      if (ansage && dok?.doc) {
        const n = dok.seiten.length;
        const m = dok.markierung?.wort ? ` Die Stelle zu „${dok.markierung.wort}“ ist markiert.` : "";
        sprich(`${n} ${n === 1 ? "Seite" : "Seiten"}, von ${dok.doc.quelle}.${m}`);
      }
    };
    leiste.querySelectorAll(".gf-akte-knopf").forEach((b, i) => b.addEventListener("click", () => wechsle(i)));
    leiste.querySelectorAll(".gf-akte-pfeil").forEach((b) => b.addEventListener("click", () => wechsle(aktIdx + Number(b.dataset.r))));
    aktenWechsel = (w) => {
      if (w === "+1") return wechsle(aktIdx + 1, { ansage: true });
      if (w === "-1") return wechsle(aktIdx - 1, { ansage: true });
      const n = Number(w);
      if (Number.isFinite(n) && n >= 1) {
        if (n > akten.length) { sprich(`Ich habe hier nur ${akten.length} Akten.`); return null; }
        return wechsle(n - 1, { ansage: true });
      }
      return null;
    };
    await wechsle(0);
  }
  let aktenWechsel = null;

  // Globus zu → alles abräumen.
  if (lageEl) new MutationObserver(() => { if (!lageOffen()) { ueberwachungAus(); dokZu(); versteckeChip(); fokusAktiv = null; fokusKlasse(null); } }).observe(lageEl, { attributes: true, attributeFilter: ["class"] });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && (dok || ortPanel)) { if (dok) dokZu(); else { ortPanel?.remove(); ortPanel = null; } } });

  window.FridayFokus = Object.freeze({
    ebene: (id) => ebeneZeigen(id),
    nurNachrichten: () => nurNachrichten(), // v6.1.0: für die Welt-Runde (lage-immersiv.js)
    ueberwachung: () => { ueberwachungStart(); sprich("Von mir versteckt sich niemand. Was soll ich dir zeigen?"); },
    dokumente: () => katalogZeigen(),
    get aktiv() { return fokusAktiv; },
  });

  // ======================================================================= Stil
  const st = document.createElement("style");
  st.textContent = `
#gf-chip { position: absolute; left: 50%; top: calc(14px + env(safe-area-inset-top)); transform: translateX(-50%); z-index: 9;
  display: flex; align-items: center; gap: 8px; padding: 7px 14px; border-radius: 999px; font-size: 13px; letter-spacing: .04em; color: #fff;
  background: rgba(8,6,4,.72); border: 1px solid color-mix(in srgb, var(--cyan, #ff8a1e) 55%, transparent);
  box-shadow: 0 0 18px color-mix(in srgb, var(--cyan, #ff8a1e) 25%, transparent); pointer-events: none; }
#gf-chip[hidden] { display: none; }
/* v6.1.0: Fokus-Ebene zeigt NUR diese Ebene – keine Brennpunkt-Routen/Krisenpunkte, ISS-Symbol nur bei Satelliten.
   Welt-Runde: nur Brennpunkte und Nachrichten, kein ISS-Symbol. */
html.gf-fokus #lage-routes, html.gf-fokus #lage-hotspots, html.gf-fokus #lage-alarm,
html.gf-fokus:not(.gf-fokus-sat) #lage-iss, html.gf-fokus:not(.gf-fokus-sat) #lage-isstrail,
html.li-runde #lage-iss, html.li-runde #lage-isstrail { display: none; }
#gf-chip .gf-punkt { width: 8px; height: 8px; border-radius: 50%; background: var(--cyan, #ff8a1e); box-shadow: 0 0 10px var(--cyan, #ff8a1e); }
#gf-uew { position: absolute; inset: 10px; z-index: 8; pointer-events: none; }
#gf-uew .gf-ecke { position: absolute; width: 46px; height: 46px; border: 2px solid var(--cyan, #ff8a1e); filter: drop-shadow(0 0 6px var(--cyan, #ff8a1e)); }
#gf-uew .lo { left: 0; top: 0; border-right: 0; border-bottom: 0; } #gf-uew .ro { right: 0; top: 0; border-left: 0; border-bottom: 0; }
#gf-uew .lu { left: 0; bottom: 0; border-right: 0; border-top: 0; } #gf-uew .ru { right: 0; bottom: 0; border-left: 0; border-top: 0; }
#gf-uew .gf-scan { position: absolute; inset: 0; background: linear-gradient(180deg, transparent 0, color-mix(in srgb, var(--cyan, #ff8a1e) 10%, transparent) 50%, transparent 100%);
  height: 18%; animation: gfScan 6s linear infinite; opacity: .6; }
@keyframes gfScan { from { transform: translateY(-20%); } to { transform: translateY(560%); } }
html.perf-fluessig #gf-uew .gf-scan { animation: none; display: none; }
#gf-uew .gf-uew-kopf { position: absolute; left: 50%; top: calc(4px + env(safe-area-inset-top)); transform: translateX(-50%); display: flex; align-items: center; gap: 8px;
  font-weight: 800; letter-spacing: .22em; font-size: 13px; color: var(--cyan, #ff8a1e); text-shadow: 0 0 10px var(--cyan, #ff8a1e); white-space: nowrap; }
#gf-uew .gf-uew-kopf em { font-style: normal; font-weight: 500; letter-spacing: .04em; font-size: 11px; color: rgba(255,255,255,.7); text-shadow: none; }
#gf-uew .gf-rec { width: 9px; height: 9px; border-radius: 50%; background: #ff3b3b; box-shadow: 0 0 10px #ff3b3b; animation: gfBlink 1.4s steps(2) infinite; }
@keyframes gfBlink { 50% { opacity: .2; } }
#gf-ort { position: absolute; z-index: 9; left: 3%; right: 3%; top: calc(46px + env(safe-area-inset-top)); bottom: 4%;
  display: grid; grid-template-columns: minmax(0, 1.6fr) minmax(280px, 1fr); gap: 14px; }
#gf-ort .gf-bild, #gf-ort .gf-akte { position: relative; border-radius: 16px; overflow: hidden; background: rgba(8,6,4,.78);
  border: 1px solid color-mix(in srgb, var(--cyan, #ff8a1e) 45%, transparent); box-shadow: 0 10px 40px rgba(0,0,0,.55), 0 0 22px color-mix(in srgb, var(--cyan, #ff8a1e) 18%, transparent); }
#gf-ort .gf-karte { position: absolute; inset: 0; background: #050403; }
#gf-ort .gf-bild-info { position: absolute; left: 10px; right: 10px; bottom: 10px; z-index: 500; display: flex; flex-wrap: wrap; gap: 6px; align-items: center; font-size: 12px; color: #fff; pointer-events: none; }
#gf-ort .gf-bild-info small { flex-basis: 100%; color: rgba(255,255,255,.75); text-shadow: 0 1px 3px #000; }
#gf-ort .gf-b { padding: 5px 9px; border-radius: 9px; background: rgba(0,0,0,.66); border: 1px solid rgba(255,255,255,.18); }
#gf-ort .gf-b b { color: var(--cyan, #ff8a1e); margin-right: 4px; }
#gf-ort .gf-b-neu { margin-left: auto; }
#gf-ort .gf-schieber { position: absolute; top: 0; bottom: 0; left: 50%; width: 0; z-index: 600; cursor: ew-resize; touch-action: none; }
#gf-ort .gf-schieber i { position: absolute; top: 0; bottom: 0; left: -1px; width: 2px; background: var(--cyan, #ff8a1e); box-shadow: 0 0 10px var(--cyan, #ff8a1e); }
#gf-ort .gf-schieber::after { content: "⇆"; position: absolute; top: 50%; left: -19px; width: 38px; height: 38px; margin-top: -19px; border-radius: 50%;
  display: grid; place-items: center; color: #000; font-weight: 800; background: var(--cyan, #ff8a1e); box-shadow: 0 0 16px var(--cyan, #ff8a1e); }
#gf-ort .gf-schieber span { position: absolute; top: 12px; font-size: 11px; letter-spacing: .12em; text-transform: uppercase; padding: 3px 7px; border-radius: 6px; background: rgba(0,0,0,.65); color: #fff; white-space: nowrap; }
#gf-ort .gf-sl { right: 10px; } #gf-ort .gf-sr { left: 10px; }
#gf-ort .gf-akte { padding: 16px 16px 12px; overflow-y: auto; color: rgba(255,255,255,.9); font-size: 14px; line-height: 1.5; }
#gf-ort .gf-akte-kopf h2 { margin: 6px 0 10px; font-size: 22px; color: #fff; text-shadow: 0 0 12px color-mix(in srgb, var(--cyan, #ff8a1e) 50%, transparent); }
.gf-tag { display: inline-block; font-size: 11px; letter-spacing: .14em; text-transform: uppercase; color: var(--cyan, #ff8a1e); border: 1px solid color-mix(in srgb, var(--cyan, #ff8a1e) 50%, transparent); border-radius: 6px; padding: 2px 7px; }
#gf-ort .gf-schritte { list-style: none; margin: 0 0 10px; padding: 0; font-size: 13px; }
#gf-ort .gf-schritte li::before { content: "◌ "; color: var(--cyan, #ff8a1e); }
#gf-ort .gf-schritte li.s-ok::before { content: "✓ "; color: #45e08a; } #gf-ort .gf-schritte li.s-fehler::before { content: "✕ "; color: #ff5b5b; }
#gf-ort .gf-schritte small { color: rgba(255,255,255,.55); }
#gf-ort .gf-fakten { display: grid; grid-template-columns: auto 1fr; gap: 3px 12px; margin: 10px 0; font-size: 13px; }
#gf-ort .gf-fakten dt { color: rgba(255,255,255,.6); } #gf-ort .gf-fakten dd { margin: 0; }
#gf-ort .gf-hinweis { font-size: 12px; color: rgba(255,255,255,.62); border-left: 2px solid var(--cyan, #ff8a1e); padding-left: 8px; }
#gf-ort .gf-q { font-size: 12px; color: rgba(255,255,255,.6); } #gf-ort a, #gf-dok a { color: var(--cyan, #ff8a1e); }
.gf-fehler { color: #ff8a8a; } .gf-lade { color: rgba(255,255,255,.75); }
#gf-dok { position: absolute; z-index: 10; top: calc(10px + env(safe-area-inset-top)); bottom: calc(10px + env(safe-area-inset-bottom)); right: 2%; left: auto; width: clamp(360px, 36vw, 620px); display: flex; flex-direction: column; gap: 8px;
  border-radius: 16px; background: rgba(6,5,4,.86); border: 1px solid color-mix(in srgb, var(--cyan, #ff8a1e) 45%, transparent); padding: 10px; box-shadow: 0 10px 50px rgba(0,0,0,.6); }
#gf-dok .gf-dok-kopf { display: flex; align-items: center; gap: 10px; color: #fff; min-width: 0; }
#gf-dok .gf-dok-kopf { flex-wrap: wrap; row-gap: 6px; }
#gf-dok .gf-dok-kopf .gf-tag { margin-right: auto; }
#gf-dok .gf-dok-titel { order: 10; flex: 1 1 100%; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; }
#gf-dok .gf-dok-seite { font-size: 12px; color: rgba(255,255,255,.7); white-space: nowrap; }
#gf-dok .gf-dok-pfeil { background: rgba(255,140,40,.12); border: 1px solid rgba(255,160,60,.45); color: #ffb35c; border-radius: 8px; width: 30px; height: 28px; padding: 0; display: inline-grid; place-items: center; font-size: 20px; line-height: 1; cursor: pointer; flex: none; }
#gf-dok .gf-dok-pfeil:disabled { opacity: .3; cursor: default; }
#gf-dok .gf-dok-sprache { background: rgba(255,140,40,.12); border: 1px solid rgba(255,160,60,.45); color: #ffb35c; border-radius: 8px; padding: 4px 9px; font-size: 12px; cursor: pointer; flex: none; }
#gf-dok .gf-dok-sprache.an { background: rgba(255,255,255,.08); border-color: rgba(255,255,255,.25); color: #fff; }
#gf-dok .gf-dok-buehne { touch-action: pan-y; }
#gf-dok .gf-dok-x { background: none; border: 1px solid rgba(255,255,255,.2); color: #fff; border-radius: 8px; padding: 4px 9px; cursor: pointer; }
#gf-dok .gf-dok-akten { display: flex; gap: 8px; flex-wrap: wrap; }
#gf-dok .gf-dok-akten[hidden] { display: none; }
#gf-dok .gf-dok-akten button { font: inherit; font-size: 12px; letter-spacing: .06em; color: #fff; background: rgba(0,0,0,.45); border: 1px solid color-mix(in srgb, var(--cyan, #ff8a1e) 45%, transparent); border-radius: 999px; padding: 5px 12px; cursor: pointer; }
#gf-dok .gf-akte-wechsel { display: inline-flex; align-items: center; gap: 6px; margin-right: 4px; }
#gf-dok .gf-akte-wechsel b { font-size: 12px; letter-spacing: .06em; color: var(--cyan, #ff8a1e); min-width: 62px; text-align: center; }
#gf-dok .gf-dok-akten .gf-akte-pfeil { padding: 5px 9px; }
#gf-dok .gf-dok-akten button.an { background: color-mix(in srgb, var(--cyan, #ff8a1e) 35%, transparent); border-color: var(--cyan, #ff8a1e); }
#gf-dok .gf-dok-buehne { flex: 1; min-height: 0; position: relative; display: grid; place-items: center; perspective: 2200px; overflow: hidden; --gf-f: 1; }
#gf-dok .gf-blatt-wrap { position: relative; display: flex; gap: 24px; transform: scale(var(--gf-f)); transform-origin: center; }
#gf-dok .gf-blatt-wrap:not(.gf-schrank) { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%) scale(var(--gf-f)); }
#gf-dok .gf-blatt { width: 595px; height: 842px; flex: none; box-sizing: border-box; padding: 54px 58px 46px; position: relative; overflow: hidden;
  background: #fbf8f1; color: #1d1a16; border-radius: 3px; box-shadow: 0 18px 40px rgba(0,0,0,.55); font: 13px/1.52 Georgia, "Times New Roman", serif; text-align: justify; hyphens: auto; }
#gf-dok .gf-blatt.leer { background: #efe9dc; }
#gf-dok .gf-blatt-kopf { position: absolute; top: 20px; left: 58px; right: 58px; font: 10px/1 system-ui, sans-serif; letter-spacing: .2em; text-transform: uppercase; color: #8a8174; border-bottom: 1px solid #ddd5c6; padding-bottom: 6px; }
#gf-dok .gf-blatt-fuss { position: absolute; bottom: 18px; left: 58px; right: 58px; font: 10px/1 system-ui, sans-serif; color: #8a8174; text-align: center; }
#gf-dok .gf-blatt h3 { font: 600 13px/1.3 system-ui, sans-serif; letter-spacing: .06em; text-transform: uppercase; color: #5b5246; margin: 10px 0 6px; text-align: left; }
#gf-dok .gf-blatt h4 { font: 700 14px/1.3 Georgia, serif; margin: 10px 0 4px; text-align: left; }
#gf-dok .gf-blatt p { margin: 0 0 6px; }
#gf-dok .markiert { background: linear-gradient(transparent 6%, rgba(255,200,40,.55) 6%, rgba(255,170,30,.48) 94%, transparent 94%); box-shadow: -6px 0 0 rgba(255,150,20,.85); border-radius: 2px; }
#gf-dok mark { background: #ff8a1e; color: #000; padding: 0 2px; border-radius: 2px; }
#gf-dok .gf-umschlag { position: absolute; top: 0; z-index: 3; transform-origin: left center; animation: gfUm .42s ease-in forwards; }
#gf-dok .gf-umschlag.zurueck { transform-origin: right center; animation-name: gfUmZ; }
#gf-dok .gf-dok-buehne.zwei .gf-umschlag { left: 619px; }
@keyframes gfUm { from { transform: rotateY(0); } to { transform: rotateY(-178deg); opacity: .25; } }
@keyframes gfUmZ { from { transform: rotateY(0); } to { transform: rotateY(178deg); opacity: .25; } }
#gf-dok .gf-dok-fuss { font-size: 11px; color: rgba(255,255,255,.62); }
#gf-dok .gf-schrank { transform: none; display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 14px; width: 100%; max-height: 100%; overflow-y: auto; padding: 6px; }
#gf-dok .gf-deckblatt { aspect-ratio: 210 / 297; display: flex; flex-direction: column; justify-content: center; gap: 8px; text-align: center; padding: 14px; cursor: pointer;
  background: #fbf8f1; color: #1d1a16; border: 0; border-radius: 3px; box-shadow: 0 10px 24px rgba(0,0,0,.5); font: 12px/1.35 Georgia, serif; transition: transform .2s; }
#gf-dok .gf-deckblatt:hover { transform: translateY(-4px) rotate(-1deg); }
#gf-dok .gf-deckblatt b { font-size: 17px; } #gf-dok .gf-deckblatt small { font: 9px/1.2 system-ui, sans-serif; letter-spacing: .1em; text-transform: uppercase; color: #8a8174; }
@media (max-width: 900px) {
  #gf-dok .gf-dok-kopf .gf-tag { display: none; }
  #gf-dok .gf-dok-kopf .gf-dok-seite { margin-right: auto; }
  #gf-ort { grid-template-columns: 1fr; grid-template-rows: minmax(0, 1.15fr) minmax(0, 1fr); left: 8px; right: 8px; top: calc(40px + env(safe-area-inset-top)); bottom: calc(76px + env(safe-area-inset-bottom)); gap: 8px; }
  #gf-ort .gf-akte { padding: 12px; font-size: 13px; }
  #gf-ort .gf-akte-kopf h2 { font-size: 19px; }
  #gf-ort .gf-b-neu { margin-left: 0; }
  #gf-uew .gf-uew-kopf em { display: none; }
  #gf-dok { inset: calc(8px + env(safe-area-inset-top)) 6px calc(76px + env(safe-area-inset-bottom)); width: auto; }
  #gf-dok .gf-schrank { grid-template-columns: repeat(2, 1fr); }
}`;
  document.head.append(st);
})();
