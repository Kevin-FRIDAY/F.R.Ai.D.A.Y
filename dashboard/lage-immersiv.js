// F.R.Ai.D.A.Y Weltgeschehen: Schwebende Meldungen um den Globus (v1 – "eine Szene statt einzelner Felder").
// Öffnet man das Weltgeschehen, füllt der vorhandene 3D-Globus automatisch die ganze Seite und
// fliegt nacheinander zu den Ländern mit aktuellen Meldungen. Die Nachrichten schweben als Karten
// UM und ÜBER dem Globus: eine Schlagzeile mit ihren Bildern/Videos, dann überlappt die nächste
// Karte die alte, die alte blendet aus und die neue bleibt. Keine neuen Felder, kein Zusatz-Knopf.
// Pausiert automatisch, sobald ein Land gewählt wird (dann erscheint wie bisher die Detailansicht)
// und läuft weiter, wenn es zurück zur Welt geht. Bei Mausberührung auf Karten/Land-Tafel und
// Tab-Wechsel pausiert die Runde ebenfalls. Steuerung: Pfeiltasten = blättern, Leertaste = Pause,
// Esc = Runde beenden. Keine neuen Datenquellen, nur die vorhandenen Lagezentrum-Endpunkte.
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const F = () => window.Friday || {};
  const api = (p, o) => (F().api || fetch)(p, o);
  const esc = (s) => (F().escapeHtml || ((x) => String(x ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]))))(s);
  const relTime = F().relTime || ((d) => d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }));
  const warte = (ms) => new Promise((r) => setTimeout(r, ms));

  const STATIONEN_MAX = 12;
  const SZENEN_PRO_LAND = 3;
  const SZENE_MS = 7500;
  const FLUG_MS = 1500;
  const CACHE_MS = 5 * 60 * 1000;

  let an = false, lauf = 0, pause = false, hoverPause = false;
  let stationen = [], si = 0, szenen = [], sz = 0;
  let root = null, landEl = null, posEl = null, buehne = null, fort = null;
  const cache = new Map();
  const touch = () => window.matchMedia?.("(pointer: coarse)").matches;

  const lageEl = $("lage");
  const buhneEl = () => lageEl?.querySelector(".lage-body");
  const seiteOffen = () => Boolean(buhneEl()?.classList.contains("open"));
  const lageOffen = () => Boolean(lageEl && !lageEl.classList.contains("hidden"));

  function baue() {
    if (root) return;
    root = document.createElement("div");
    root.id = "lage-immersiv";
    root.setAttribute("aria-label", "Schwebende Weltmeldungen");
    root.innerHTML = `
      <div class="li-land"><span class="li-land-name">Welt</span><span class="li-land-pos"></span></div>
      <div class="li-buehne" aria-live="polite"></div>
      <div class="li-steg">
        <button type="button" class="li-btn" data-li="zurueck" title="Zurück (Pfeil links)">‹</button>
        <button type="button" class="li-btn" data-li="pause" title="Pause (Leertaste)">⏸</button>
        <button type="button" class="li-btn" data-li="weiter" title="Weiter (Pfeil rechts)">›</button>
        <button type="button" class="li-btn" data-li="aus" title="Runde beenden (Esc)">✕</button>
      </div>`;
    buehne = root.querySelector(".li-buehne");
    landEl = root.querySelector(".li-land-name");
    posEl = root.querySelector(".li-land-pos");
    fort = root.querySelector('[data-li="pause"]');
    root.querySelector(".li-steg").addEventListener("click", (e) => {
      const b = e.target.closest("[data-li]");
      if (!b) return;
      if (b.dataset.li === "aus") aus();
      else if (b.dataset.li === "pause") setzePause(!pause);
      else if (b.dataset.li === "weiter") weiter();
      else if (b.dataset.li === "zurueck") zurueck();
    });
    // Berührung: Karten anhalten, solange der Finger draufen ist (Handy). Maus: Pause bei Überfahren.
    // Eine vorher manuell gesetzte Pause (⏸ / Leertaste) bleibt danach erhalten.
    let pauseVorHover = false;
    const zeigPause = () => { if (!hoverPause) { hoverPause = true; pauseVorHover = pause; setzePause(true); } };
    const lassLos = () => { if (hoverPause) { hoverPause = false; if (!seiteOffen()) setzePause(pauseVorHover); } };
    root.querySelector(".li-land").addEventListener("pointerenter", zeigPause);
    root.querySelector(".li-land").addEventListener("pointerleave", lassLos);
    root.querySelector(".li-land").addEventListener("pointercancel", lassLos);
    buehne.addEventListener("pointerenter", zeigPause);
    buehne.addEventListener("pointerleave", lassLos);
    buehne.addEventListener("pointercancel", lassLos);
    lageEl?.querySelector(".lage-map-wrap")?.append(root);
  }

  function setzePause(v) {
    if (!v) hoverPause = false;
    pause = v;
    if (fort) { fort.textContent = v ? "▶" : "⏸"; fort.title = v ? "Weiter (Leertaste)" : "Pause (Leertaste)"; }
    root?.classList.toggle("pausiert", v);
  }

  async function wartePausierbar(ms, nr) {
    let rest = ms;
    while (rest > 0) {
      if (!an || nr !== lauf) return false;
      if (pause || document.hidden) { await warte(200); continue; }
      const schritt = Math.min(250, rest);
      await warte(schritt);
      rest -= schritt;
    }
    return an && nr === lauf;
  }

  function zeit(n) {
    const d = new Date(n);
    return Number.isNaN(d.getTime()) ? "" : relTime(d);
  }

  function karte(szene) {
    const k = document.createElement("article");
    k.className = `li-karte ${sz % 2 ? "rechts" : "links"}`;
    const m = szene.meldung || {};
    const quelle = m.link ? `<a class="li-quelle" href="${esc(m.link)}" target="_blank" rel="noopener noreferrer" title="Originalmeldung öffnen">Originalmeldung ↗</a>` : "";
    const bew = m.bewertung?.name ? `<span class="li-vt s${Number(m.bewertung.stufe) || 3}" title="Quellen-Art: ${esc(m.bewertung.name)}">${esc(m.bewertung.name)}${m.quellen > 1 ? ` · ✓ ${m.quellen} Quellen` : ""}</span>` : "";
    const bilder = (szene.bilder || []).map((f) =>
      `<a class="li-bild" href="${esc(f.seite || f.bild)}" target="_blank" rel="noopener noreferrer" title="${esc(f.titel || "")}${f.quelle ? " · " + esc(f.quelle) : ""}">
         <img loading="lazy" src="${esc(f.bild)}" alt="${esc(f.titel || "Bild")}"></a>`).join("");
    const vids = (szene.videos || []).map((v) =>
      `<a class="li-video" href="https://www.youtube.com/watch?v=${encodeURIComponent(v)}" target="_blank" rel="noopener noreferrer" title="Video ansehen (extern)">
         <img loading="lazy" src="https://img.youtube.com/vi/${encodeURIComponent(v)}/mqdefault.jpg" alt="Video"><span class="play">▶</span></a>`).join("");
    k.innerHTML = `
      <header class="li-kopf"><span class="li-tag">Live</span><span class="li-src">${esc(m.source || "Lagezentrum")}</span>${bew}</header>
      <p class="li-titel">${esc(m.title || szene.titel || "Aktuelle Lage")}</p>
      <div class="li-meta">${m.date ? `<time>${esc(zeit(m.date))}</time>` : ""}${szene.pos ? `<span>${esc(szene.pos)}</span>` : ""}</div>
      ${bilder || vids ? `<div class="li-medien">${bilder}${vids}</div>` : ""}
      ${quelle ? `<div class="li-fuss">${quelle}</div>` : ""}`;
    return k;
  }

  function kartenAusblenden() {
    if (!buehne) return;
    buehne.querySelectorAll(".li-karte:not(.geht)").forEach((k, i) => {
      k.classList.add("geht");
      k.style.setProperty("--li-delay", `${i * 60}ms`);
      setTimeout(() => k.remove(), 800);
    });
  }

  function zeigeSzene() {
    if (!buehne) return;
    const szene = szenen[sz];
    if (!szene) return;
    kartenAusblenden();
    const neu = karte(szene);
    neu.classList.add("kommt");
    buehne.append(neu);
    if (szene.land) landEl.textContent = szene.land;
    posEl.textContent = `Land ${si + 1}/${stationen.length} · Szene ${sz + 1}/${szenen.length}`;
    if ($("voice-toggle")?.checked && !F().unterbrochen?.()) {
      const m = szene.meldung || {};
      const text = m.title || szene.titel;
      if (text) { try { F().say?.(`${szene.land}. ${text}`)?.catch?.(() => {}); } catch { /* Stimme optional */ } }
    }
  }

  function szenenFuer(c, d) {
    const meldungen = (d.meldungen || []).slice(0, SZENEN_PRO_LAND);
    if (meldungen.length) {
      return meldungen.map((m, idx) => ({
        meldung: m, land: c.name, pos: c.name,
        bilder: (d.bilder || []).slice(idx * 2, idx * 2 + 2),
        videos: idx === 0 ? (d.videos || []).slice(0, 2) : [],
      }));
    }
    return [{ titel: "Keine Meldungen in den letzten 24 Stunden", land: c.name, pos: c.name, bilder: (d.bilder || []).slice(0, 2), videos: (d.videos || []).slice(0, 2) }];
  }

  async function detailsFuer(c) {
    const bekannt = cache.get(c.id);
    if (bekannt && Date.now() - bekannt.t < CACHE_MS) return bekannt.d;
    const leer = { meldungen: [], bilder: [], videos: [] };
    try {
      const id = encodeURIComponent(c.id);
      const [news, bilder, medien] = await Promise.all([
        api(`/api/lage/${id}`).then((r) => r.json()).catch(() => ({})),
        api(`/api/lage/${id}/nachrichten-bilder`).then((r) => r.json()).catch(() => []),
        api(`/api/lage/${id}/medien`).then((r) => r.json()).catch(() => ({})),
      ]);
      const d = {
        meldungen: Array.isArray(news?.meldungen) ? news.meldungen : [],
        bilder: Array.isArray(bilder) ? bilder : [],
        videos: Array.isArray(medien?.videos) ? medien.videos : (medien?.video ? [medien.video] : []),
      };
      cache.set(c.id, { t: Date.now(), d });
      return d;
    } catch { return leer; }
  }

  async function besuche(nr, i, startSz, fliege = true) {
    if (!an || nr !== lauf || !stationen.length || !lageOffen()) return;
    si = ((i % stationen.length) + stationen.length) % stationen.length;
    sz = Math.max(0, Number(startSz) || 0);
    const c = stationen[si];
    if (fliege) {
      kartenAusblenden();
      window.FridayGlobus?.zu?.(c.lon, c.lat, 3.1);
      if (!(await wartePausierbar(FLUG_MS, nr))) return;
    }
    if (!an || nr !== lauf || !lageOffen()) return;
    const d = await detailsFuer(c);
    if (!an || nr !== lauf || !lageOffen()) return;
    szenen = szenenFuer(c, d);
    if (sz >= szenen.length) sz = 0;
    for (; sz < szenen.length; sz++) {
      if (!an || nr !== lauf || !lageOffen()) return;
      zeigeSzene();
      if (!(await wartePausierbar(SZENE_MS, nr))) return;
    }
    besuche(nr, si + 1, 0, true);
  }

  async function ladeStationen() {
    const d = await (await api("/api/lage")).json();
    const alle = (d.laender || []).filter((c) => c && c.lon != null && c.lat != null);
    stationen = alle.filter((c) => (Number(c.meldungen) || 0) > 0)
      .sort((a, b) => (Number(b.meldungen) || 0) - (Number(a.meldungen) || 0))
      .slice(0, STATIONEN_MAX);
    if (!stationen.length) stationen = alle.slice(0, STATIONEN_MAX);
  }

  function weiter() {
    if (!an) return;
    setzePause(seiteOffen());
    if (sz + 1 < szenen.length) besuche(lauf + 1, si, sz + 1, false);
    else besuche(lauf + 1, si + 1, 0, true);
  }

  function zurueck() {
    if (!an) return;
    setzePause(seiteOffen());
    if (sz > 0) besuche(lauf + 1, si, sz - 1, false);
    else besuche(lauf + 1, si - 1, 0, true);
  }

  function anfangen() {
    if (an) return;
    // Auch per Sprache/Befehl startbar, wenn das Weltgeschehen noch zu ist.
    if (!lageOffen()) { window.FridayLage?.open?.({ stumm: true }); if (!lageOffen()) return; }
    if (window.FridayWelttour?.aktiv?.()) window.FridayWelttour.stopp();
    baue();
    if (!root) return;
    an = true;
    lauf += 1;
    const offen = seiteOffen();
    setzePause(offen);
    root.classList.toggle("versteckt", offen);
    (async () => {
      try { await window.FridayGlobus?.bereit?.(); } catch { /* Globus lädt weiter */ }
      if (!an) return;
      try {
        await ladeStationen();
      } catch { landEl.textContent = "Welt"; posEl.textContent = "Lagedaten nicht erreichbar"; return; }
      if (!an) return;
      besuche(lauf, 0, 0, true);
    })();
  }

  function aus() {
    an = false;
    lauf += 1;
    setzePause(false);
    root?.remove();
    root = null; buehne = null; fort = null; landEl = null; posEl = null;
    stationen = []; szenen = []; si = 0; sz = 0;
  }

  document.addEventListener("keydown", (e) => {
    if (!an) return;
    if (e.key === "Escape") aus();
    else if (e.key === "ArrowRight") weiter();
    else if (e.key === "ArrowLeft") zurueck();
    else if (e.key === " ") { e.preventDefault(); setzePause(!pause || seiteOffen()); }
  });

  if (lageEl) {
    new MutationObserver(() => {
      if (!lageOffen()) { if (an) aus(); return; }
      const offen = seiteOffen();
      root?.classList.toggle("versteckt", offen);
      if (!an) anfangen();
      else setzePause(offen || pause);
    }).observe(lageEl, { attributes: true, attributeFilter: ["class"] });
    const buehnenKnoten = buhneEl();
    if (buehnenKnoten) {
      new MutationObserver(() => {
        const offen = seiteOffen();
        root?.classList.toggle("versteckt", offen);
        if (an) setzePause(offen);
      }).observe(buehnenKnoten, { attributes: true, attributeFilter: ["class"] });
    }
    if (lageOffen()) anfangen();
  }

  window.FridayLageImmersiv = {
    an: anfangen, aus,
    aktiv: () => an,
    pause: () => { if (an) setzePause(true); },
    weiter: () => { if (an) weiter(); },
    zurueck: () => { if (an) zurueck(); },
  };
})();
