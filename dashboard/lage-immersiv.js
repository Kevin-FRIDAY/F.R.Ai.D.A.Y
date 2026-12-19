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

  const STATIONEN_MAX = 9; // 4 Weltmächte + 5 Länder mit den meisten Meldungen (v4.3.0).
  const WELTMAECHTE = ["276", "840", "643", "156"]; // zuerst: Deutschland, USA, Russland, China.
  const SZENEN_PRO_LAND = 3;
  const SZENE_MS = 7500; // ohne Stimme: so lange bleibt eine Szene stehen
  const SZENE_MIN_MS = 4200; // v5.0.0: mit Stimme mindestens so lange (Bilder wirken lassen)
  const NACH_SATZ_MS = 700; // v5.0.0: kurze Atempause nach jeder vorgelesenen Schlagzeile
  // v5.0.0: Auf dem iPhone nimmt ein laufendes Video der Stimme den Ton → dort nur Vorschaubilder.
  const AUF_IOS = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const ytEmbed = (v, stumm) => `https://www.youtube-nocookie.com/embed/${encodeURIComponent(v)}?autoplay=1&mute=${stumm ? 1 : 0}&playsinline=1&controls=0&rel=0&modestbranding=1&loop=1&playlist=${encodeURIComponent(v)}`;
  const FLUG_MS = 1250; // v4.6.0: Flug endet bei ~1200 ms – der Kartenstart schließt nahtlos an.
  const CACHE_MS = 5 * 60 * 1000;

  let an = false, lauf = 0, pause = false, hoverPause = false;
  let direktWunsch = false; // ISS/Wetter-Karte angefragt: die automatische Welt-Runde dafür pausieren.
  let stationen = [], si = 0, szenen = [], sz = 0;
  let sprachLand = null; // v4.7.0: den Ländernamen nur einmal pro Land ansagen, nicht in jeder Szene.
  let root = null, buehne = null, fort = null;
  const cache = new Map();
  const touch = () => window.matchMedia?.("(pointer: coarse)").matches;

  const lageEl = $("lage");
  const buhneEl = () => lageEl?.querySelector(".lage-body");
  const seiteOffen = () => Boolean(buhneEl()?.classList.contains("open"));
  const lageOffen = () => Boolean(lageEl && !lageEl.classList.contains("hidden"));
  // v4.4.0 Vollbild: solange die Runde/Direkt-Karte läuft, blendet CSS alles andere aus – nur Globus + Karten.
  // v4.8.0: Der Globus füllt dabei die ganze Bühne (preserveAspectRatio "slice").
  const voll = (v) => {
    document.documentElement.classList.toggle("li-voll", Boolean(v));
    window.FridayGlobus?.fuellen?.(Boolean(v));
  };

  function baue() {
    if (root) return;
    root = document.createElement("div");
    root.id = "lage-immersiv";
    root.setAttribute("aria-label", "Schwebende Weltmeldungen");
    // v5.2.0 (Kevin): keine Knöpfe mehr – Pause/Weiter/Schließen gehen per Sprache
    // („Pause“, „mach weiter“, „weiter“, „Friday, schließen“) oder still per Leertaste/Pfeilen/Esc.
    root.innerHTML = `<div class="li-buehne" aria-live="polite"></div>`;
    buehne = root.querySelector(".li-buehne");
    fort = null;
    // Berührung: Karten anhalten, solange der Finger draufen ist (Handy). Maus: Pause bei Überfahren.
    // Eine vorher manuell gesetzte Pause (⏸ / Leertaste) bleibt danach erhalten.
    let pauseVorHover = false;
    const zeigPause = () => { if (!hoverPause) { hoverPause = true; pauseVorHover = pause; setzePause(true); } };
    const lassLos = () => { if (hoverPause) { hoverPause = false; if (!seiteOffen()) setzePause(pauseVorHover); } };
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
    const hatMedien = Boolean(szene.bilder?.length || szene.videos?.length);
    // v5.0.0 (Kevin): Kein Schlagzeilen-Text mehr – Friday liest ihn ja vor. Die Karte zeigt nur
    // Bilder und Videos. Ohne Medien bleibt nur ein kleines Quellen-Schild am Rand.
    k.className = `li-karte ${sz % 2 ? "rechts" : "links"}${hatMedien ? " medien" : " nur-quelle"}`;
    const m = szene.meldung || {};
    const bilder = (szene.bilder || []).map((f, i) =>
      `<a class="li-bild" style="--li-zwitsch:${i * 140}ms" href="${esc(f.seite || f.bild)}" target="_blank" rel="noopener noreferrer" title="${esc(f.titel || "")}${f.quelle ? " · " + esc(f.quelle) : ""}">
         <img loading="eager" decoding="async"${i === 0 ? " fetchpriority=\"high\"" : ""} src="${esc(f.bild)}" alt="${esc(f.quelle || f.titel || "Bild")}" onerror="this.closest('.li-bild')?.remove()"></a>`).join("");
    // Mac: das Video läuft gleich stumm mit (Friday spricht darüber). iPhone: Vorschaubild, Tippen spielt ab.
    const vids = (szene.videos || []).map((v, i) => (!AUF_IOS && i === 0)
      ? `<div class="li-video live" style="--li-zwitsch:${i * 140}ms"><iframe src="${esc(ytEmbed(v, true))}" title="Video" allow="autoplay; encrypted-media; picture-in-picture" referrerpolicy="strict-origin-when-cross-origin" loading="eager"></iframe></div>`
      : `<button type="button" class="li-video" data-vid="${esc(v)}" style="--li-zwitsch:${i * 140}ms" title="Video abspielen">
         <img loading="eager" decoding="async" src="https://img.youtube.com/vi/${encodeURIComponent(v)}/hqdefault.jpg" alt="Video"></button>`).join("");
    // v5.2.0 (Kevin): keine Knöpfe, keine Symbole – nur die Bilder/Videos. Quelle steht im Tooltip.
    k.innerHTML = hatMedien ? `<div class="li-medien">${vids}${bilder}</div>` : "";
    if (m.source) k.title = m.source;
    k.addEventListener("click", (e) => {
      const b = e.target.closest("button.li-video[data-vid]");
      if (!b) return;
      // Tippen = Video mit Ton abspielen; die Runde hält so lange an.
      setzePause(true);
      const box = document.createElement("div");
      box.className = "li-video live";
      box.innerHTML = `<iframe src="${esc(ytEmbed(b.dataset.vid, false))}" title="Video" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
      b.replaceWith(box);
    });
    return k;
  }

  // v4.6.0: Bilder der nächsten Szene schon vorladen, damit die Karten nicht leer aufploppen.
  function ladeVor(szene) {
    if (!szene) return;
    for (const f of szene.bilder || []) if (f.bild) { const im = new Image(); im.decoding = "async"; im.src = f.bild; }
    for (const v of szene.videos || []) new Image().src = `https://img.youtube.com/vi/${encodeURIComponent(v)}/hqdefault.jpg`;
  }

  function kartenAusblenden() {
    if (!buehne) return;
    buehne.querySelectorAll(".li-karte:not(.geht)").forEach((k, i) => {
      k.classList.add("geht");
      k.style.setProperty("--li-delay", `${i * 60}ms`);
      setTimeout(() => k.remove(), 800);
    });
  }

  // Zeigt die Szene und gibt den Text zurück, den Friday dazu vorlesen soll.
  function zeigeSzene() {
    if (!buehne) return "";
    const szene = szenen[sz];
    if (!szene) return "";
    kartenAusblenden();
    if (szene.bilder?.length || szene.videos?.length) { // ohne Medien: nur Globus + Stimme
      const neu = karte(szene);
      neu.classList.add("kommt");
      buehne.append(neu);
    }
    // v4.7.0: Der Ländername kommt nur einmal, wenn Friday neu ankommt – danach nur noch die Schlagzeilen.
    const neuLand = szene.land !== sprachLand;
    if (neuLand) sprachLand = szene.land;
    ladeVor(szenen[sz + 1]); // v4.6.0: Medien der nächsten Szene stehen dann sofort bereit.
    const m = szene.meldung || {};
    const text = sprechText(m.title || szene.titel, m.source);
    // v6.10.0: Hat Kevin „zeig mir das in groß“ gesagt, geht die Beamer-Wand mit (Land + Schlagzeile). Sonst ignoriert der Server das.
    const st = stationen[si];
    if (st) api("/api/beamer/folge", { method: "POST", body: JSON.stringify({ name: st.name, flag: st.flag || "", lat: st.lat, lon: st.lon, titel: text }) }).catch(() => {});
    // v7.0.1 (Kevin): Nur „Russland.“ als ein Wort ging vor der Schlagzeile unter – bei Deutschland fiel es nur auf,
    // weil der Name auch in den Meldungen stand. Jetzt ein eigener Satz mit kurzer Pause: „Ich bin jetzt in Russland.“
    const ansage = neuLand && szene.land ? `Ich bin jetzt ${szene.imLand || "in " + szene.land}. … ` : "";
    return text ? `${ansage}${text}` : ansage.replace(/ … $/, "");
  }

  // Schlagzeilen kommen oft als „Titel - Quelle“ – die Quelle nicht mitvorlesen.
  function sprechText(t, quelle) {
    let s = String(t || "").trim();
    if (quelle) s = s.replace(new RegExp(`\\s+[-–|]\\s+${String(quelle).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*$`, "i"), "");
    s = s.replace(/\s+[-–|]\s+[\w.-]+\.(de|com|net|org|at|ch|eu|tv|info)\s*$/i, "");
    return s.trim();
  }

  const stimmeAn = () => Boolean($("voice-toggle")?.checked) && !F().unterbrochen?.();
  const sprichtGerade = () => Boolean(F().sprichtGerade?.());

  // v5.0.0: Vorlesen und Weiterblättern hängen jetzt zusammen. Früher kam alle 7,5 s die nächste
  // Schlagzeile – egal ob Friday fertig war. Die neue Ansage hat die alte abgewürgt (Stottern),
  // und am iPhone ging dazwischen jedes Mal das Mikrofon an und aus (Hänger, Stille).
  async function szeneAbspielen(text, nr) {
    const t0 = Date.now();
    if (text && stimmeAn() && F().say) {
      // Läuft noch eine andere Ansage (z. B. „Okay Boss …“), erst ausreden lassen (höchstens 12 s).
      for (let i = 0; i < 60 && sprichtGerade() && an && nr === lauf; i++) await warte(200);
      if (!an || nr !== lauf) return false;
      try { await F().say(text, { kette: true }); } catch { /* Stimme optional */ }
      if (!an || nr !== lauf) return false;
      return wartePausierbar(Math.max(NACH_SATZ_MS, SZENE_MIN_MS - (Date.now() - t0)), nr);
    }
    return wartePausierbar(SZENE_MS, nr);
  }

  function szenenFuer(c, d) {
    const meldungen = (d.meldungen || []).slice(0, SZENEN_PRO_LAND);
    // v5.0.0: Jede Szene bekommt eigene Bilder/Videos (Nachrichtenbilder zuerst, dann Länder-Fotos),
    // damit nie nur Text dasteht. Videos verteilt: eins pro Szene.
    const pool = [...(d.bilder || []), ...(d.fotos || [])];
    const vids = d.videos || [];
    const nimm = (idx) => {
      if (!pool.length) return [];
      const n = Math.min(2, pool.length);
      return Array.from({ length: n }, (_, j) => pool[(idx * 2 + j) % pool.length]);
    };
    const szene = (m, idx) => {
      // Ein Video pro Szene, solange welche da sind (gibt es keine Bilder, wiederholen sich die Videos).
      const v = vids.length && (idx < vids.length || !pool.length) ? [vids[idx % vids.length]] : [];
      return { meldung: m, land: c.name, imLand: c.imLand || `in ${c.name}`, pos: c.name, bilder: nimm(idx).slice(0, v.length ? 1 : 2), videos: v };
    };
    if (meldungen.length) return meldungen.map((m, idx) => szene(m, idx));
    return [{ ...szene(null, 0), meldung: undefined, titel: "Keine Meldungen in den letzten 24 Stunden" }];
  }

  async function detailsFuer(c) {
    const bekannt = cache.get(c.id);
    if (bekannt && Date.now() - bekannt.t < CACHE_MS) return bekannt.d;
    const leer = { meldungen: [], bilder: [], videos: [], fotos: [] };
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
        fotos: Array.isArray(medien?.fotos) ? medien.fotos : [],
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
    // v4.6.0: Ladedaten schon während des Flugs (parallel), nicht erst danach – die Karte
    // erscheint direkt nach der Landung, ohne Netz-Wartezeit.
    const daten = fliege ? detailsFuer(c) : null;
    if (fliege) {
      kartenAusblenden();
      window.FridayGlobus?.zu?.(c.lon, c.lat, 3.1);
      if (!(await wartePausierbar(FLUG_MS, nr))) return;
    }
    if (!an || nr !== lauf || !lageOffen()) return;
    const d = await (daten ?? detailsFuer(c));
    if (!an || nr !== lauf || !lageOffen()) return;
    szenen = szenenFuer(c, d);
    detailsFuer(stationen[(si + 1) % stationen.length]); // v4.6.0: nächste Station vorladen (landet im Cache).
    if (sz >= szenen.length) sz = 0;
    for (; sz < szenen.length; sz++) {
      if (!an || nr !== lauf || !lageOffen()) return;
      const text = zeigeSzene();
      if (!(await szeneAbspielen(text, nr))) return;
    }
    besuche(nr, si + 1, 0, true);
  }

  async function ladeStationen() {
    const d = await (await api("/api/lage")).json();
    const alle = (d.laender || []).filter((c) => c && c.lon != null && c.lat != null);
    // v4.3.0: Erst die Weltmächte (Deutschland, USA, Russland, China), dann die fünf Länder,
    // in denen gerade am meisten passiert. Ohne Meldungsdaten läuft die Weltmacht-Reise allein.
    const machte = WELTMAECHTE.map((id) => alle.find((c) => String(c.id) === id)).filter(Boolean);
    const rest = alle.filter((c) => !machte.includes(c) && (Number(c.meldungen) || 0) > 0)
      .sort((a, b) => (Number(b.meldungen) || 0) - (Number(a.meldungen) || 0))
      .slice(0, STATIONEN_MAX - machte.length);
    stationen = [...machte, ...rest];
    if (!stationen.length) stationen = alle.slice(0, STATIONEN_MAX);
  }

  function weiter() {
    if (!an) return;
    setzePause(seiteOffen());
    lauf += 1; // v4.3.0: Fix – der Blättern-Aufruf musste die laufende Runden-Nummer tragen, sonst passierte nichts.
    if (sz + 1 < szenen.length) besuche(lauf, si, sz + 1, false);
    else besuche(lauf, si + 1, 0, true);
  }

  function zurueck() {
    if (!an) return;
    setzePause(seiteOffen());
    lauf += 1; // v4.3.0: Fix – wie weiter().
    if (sz > 0) besuche(lauf, si, sz - 1, false);
    else besuche(lauf, si - 1, 0, true);
  }

  function anfangen() {
    if (an) return;
    if (direktWunsch) return; // Direkt-Ebene (ISS/Wetter) übernimmt den Globus.
    // Auch per Sprache/Befehl startbar, wenn das Weltgeschehen noch zu ist.
    if (!lageOffen()) { window.FridayLage?.open?.({ stumm: true }); if (!lageOffen()) return; }
    if (window.FridayWelttour?.aktiv?.()) window.FridayWelttour.stopp();
    // v6.1.0 – Kevin: Welt-Runde zeigt nur die Brennpunkte und liest vor, keine Schiffe/Flugzeuge/Satelliten daneben.
    try { window.FridayFokus?.nurNachrichten?.(); } catch { /* Fokus optional */ }
    document.documentElement.classList.add("li-runde"); // blendet das ISS-Symbol aus (Stil in globus-fokus.js)
    baue();
    if (!root) return;
    an = true;
    lauf += 1;
    voll(true);
    const offen = seiteOffen();
    setzePause(offen);
    root.classList.toggle("versteckt", offen);
    (async () => {
      try { await window.FridayGlobus?.bereit?.(); } catch { /* Globus lädt weiter */ }
      if (!an) return;
      try {
        await ladeStationen();
      } catch { return; }
      if (!an) return;
      besuche(lauf, 0, 0, true);
    })();
  }

  function aus() {
    an = false;
    document.documentElement.classList.remove("li-runde");
    lauf += 1;
    direktWunsch = false;
    // v4.9.0: Das Vollbild gehört zum offenen Globus – die Runde endet, das Vollbild bleibt,
    // solange das Weltgeschehen offen ist (der Observer räumt beim Schließen ab).
    voll(lageOffen());
    setzePause(false);
    root?.remove();
    root = null; buehne = null; fort = null;
    stationen = []; szenen = []; si = 0; sz = 0; sprachLand = null;
  }

  document.addEventListener("keydown", (e) => {
    if (!an) return;
    if (e.key === "Escape") aus();
    else if (e.key === "ArrowRight") weiter();
    else if (e.key === "ArrowLeft") zurueck();
    else if (e.key === " ") { e.preventDefault(); setzePause(!pause || seiteOffen()); }
  });

  if (lageEl) {
    // v4.8.0: Die Welt-Runde startet NICHT mehr von selbst beim Öffnen des Globus –
    // sonst las Friday bei „Starte Überwachung" auch gleich die Nachrichten vor.
    // Sie läuft nur noch auf ausdrücklichen Wunsch („Zeig mir, was in der Welt passiert",
    // „Zeig mir die USA“ …) oder über den Welt-Runde-Knopf. Beim Schließen räumt der
    // Observer weiter auf, und bei offenem Detail-Panel ruht/pausiert sie wie bisher.
    // v4.9.0: Das Vollbild gilt, SOLANGE der Globus offen ist – auch ohne Runde. Nur bei
    // gewähltem Land (Detailansicht) kehrt das Kartenfeld ins normale Layout zurück.
    new MutationObserver(() => {
      if (!lageOffen()) { if (an) aus(); voll(false); return; }
      const offen = seiteOffen();
      document.documentElement.classList.add("li-voll");
      window.FridayGlobus?.fuellen?.(!offen);
      root?.classList.toggle("versteckt", offen);
      if (an) setzePause(offen || pause);
    }).observe(lageEl, { attributes: true, attributeFilter: ["class"] });
    const buehnenKnoten = buhneEl();
    if (buehnenKnoten) {
      new MutationObserver(() => {
        const offen = seiteOffen();
        // v4.9.0: Detailansicht offen → Globus kehrt ins Kartenlayout zurück; zu → ganze Bühne.
        window.FridayGlobus?.fuellen?.(lageOffen() && !offen);
        root?.classList.toggle("versteckt", offen);
        if (an) setzePause(offen);
      }).observe(buehnenKnoten, { attributes: true, attributeFilter: ["class"] });
    }
    if (lageOffen()) {
      document.documentElement.classList.add("li-voll");
      window.FridayGlobus?.fuellen?.(!seiteOffen());
    }
  }

  // ---------- Direkt-Ebene (v4.2.0): Ein Globus für alles ----------
  // ISS-Ortung und Wetter öffnen denselben Globus, fliegen hin und schweben eine Karte ein.
  // v5.3.0: medien = fertiges Element (Live-Kamera-Video), klasse = Zusatz-Klasse für die Karte. Gibt die Karte zurück.
  async function direktKarte({ ort = "Welt", tag = "Lage", src = "", titel = "", zeilen = [], lat, lon, zoom = 4, sag = "", medien = null, klasse = "" }) {
    if (an) aus();
    direktWunsch = true;
    try {
      if (!lageOffen()) { window.FridayLage?.open?.({ stumm: true }); if (!lageOffen()) return; }
      baue();
      if (!root) return;
      an = true;
      lauf += 1;
      voll(true);
      setzePause(false);
      root.classList.remove("versteckt");
      try { await window.FridayGlobus?.bereit?.(); } catch { /* Globus lädt weiter */ }
      if (lat != null && lon != null) window.FridayGlobus?.zu?.(Number(lon), Number(lat), zoom);
      kartenAusblenden();
      const k = document.createElement("article");
      k.className = `li-karte links kommt${klasse ? " " + klasse : ""}`;
      k.innerHTML = `
        <header class="li-kopf"><span class="li-tag">${esc(tag)}</span>${src ? `<span class="li-src">${esc(src)}</span>` : ""}</header>
        <p class="li-titel">${esc(titel || ort)}</p>
        ${zeilen.length ? `<ul class="li-zeilen">${zeilen.filter(Boolean).map((z) => `<li>${esc(z)}</li>`).join("")}</ul>` : ""}`;
      if (medien) k.querySelector(".li-kopf").after(medien);
      buehne.append(k);
      if (sag && $("voice-toggle")?.checked && !F().unterbrochen?.()) {
        try { F().say?.(sag)?.catch?.(() => {}); } catch { /* Stimme optional */ }
      }
      return k;
    } finally { direktWunsch = false; }
  }

  async function iss() {
    let d = null;
    try { d = await (await api("/api/lage-iss")).json(); } catch { /* Karte zeigt den Hinweis */ }
    const lat = d?.lat, lon = d?.lon;
    const ueber = d?.ueber || "der Erde";
    await direktKarte({
      ort: "ISS", tag: "🛰️ ISS live", src: "wheretheiss.at",
      titel: d ? `ISS ist über ${ueber}` : "ISS-Position gerade nicht erreichbar",
      zeilen: d ? [
        `Höhe ${Number(d.hoehe_km).toLocaleString("de-DE")} km`,
        `Tempo ${Number(d.tempo_kmh).toLocaleString("de-DE")} km/h`,
        `Position ${Number(lat).toLocaleString("de-DE", { maximumFractionDigits: 2 })}° ${lat >= 0 ? "N" : "S"}, ${Number(lon).toLocaleString("de-DE", { maximumFractionDigits: 2 })}° ${lon >= 0 ? "O" : "W"}`,
      ] : ["Ein paar Sekunden später nochmal sagen, dann klappt es."],
      lat, lon, zoom: 2.6,
      sag: d ? `Die ISS fliegt gerade in ${Number(d.hoehe_km).toLocaleString("de-DE")} Kilometern Höhe über ${ueber}.` : "Die ISS-Position kann ich gerade nicht abrufen, Boss.",
    });
  }

  const WETTER_CODE = { 0: "klar", 1: "überwiegend klar", 2: "teilweise bewölkt", 3: "bedeckt", 45: "neblig", 48: "Reifnebel", 51: "leichter Niesel", 53: "Niesel", 55: "dichter Niesel", 61: "leichter Regen", 63: "Regen", 65: "starker Regen", 71: "leichter Schnee", 73: "Schnee", 75: "starker Schnee", 80: "Regenschauer", 81: "starke Schauer", 82: "heftige Schauer", 95: "Gewitter", 96: "Gewitter mit Hagel", 99: "schweres Gewitter" };

  async function wetter(a = {}) {
    const ort = String(a.ort || "").trim();
    const lat = Number(a.lat), lon = Number(a.lon);
    if (!ort || !Number.isFinite(lat) || !Number.isFinite(lon)) { if (!lageOffen()) window.FridayLage?.open?.({ stumm: true }); return; }
    let w = null;
    try {
      const u = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
        `&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m` +
        `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=3&timezone=auto`;
      w = await (await fetch(u)).json();
    } catch { /* Karte zeigt den Hinweis */ }
    const grad = (x) => `${Math.round(Number(x))}°`;
    const tagName = (iso) => { try { return new Date(iso).toLocaleDateString("de-DE", { weekday: "short" }); } catch { return ""; } };
    const tage = (w?.daily?.time || []).map((iso, i) => {
      const c = w.daily.weather_code?.[i];
      const n = w.daily.precipitation_probability_max?.[i];
      return `${tagName(iso)} ${grad(w.daily.temperature_2m_max?.[i])}/${grad(w.daily.temperature_2m_min?.[i])}${c != null && WETTER_CODE[c] ? `, ${WETTER_CODE[c]}` : ""}${n ? `, ${n}% Regen` : ""}`;
    });
    const jetzt = w?.current;
    const bed = jetzt ? (WETTER_CODE[jetzt.weather_code] || "unbekannt") : "";
    await direktKarte({
      ort, tag: "🌤️ Wetter", src: "open-meteo.com",
      titel: jetzt ? `${ort}: ${grad(jetzt.temperature_2m)}, ${bed}` : `${ort}: Wetter gerade nicht erreichbar`,
      zeilen: jetzt ? [
        `Gefühlt ${grad(jetzt.apparent_temperature)} · Wind ${Math.round(Number(jetzt.wind_speed_10m))} km/h`,
        ...tage,
      ] : ["Ein paar Sekunden später nochmal sagen, dann klappt es."],
      lat, lon, zoom: 5.5,
      sag: jetzt ? `In ${ort} sind es gerade ${grad(jetzt.temperature_2m)} und ${bed}.` : `Das Wetter für ${ort} bekomme ich gerade nicht, Boss.`,
    });
  }

  window.FridayLageImmersiv = {
    an: anfangen, aus,
    aktiv: () => an,
    pause: () => { if (an) setzePause(true); },
    fortsetzen: () => { if (an && !seiteOffen()) setzePause(false); }, // v5.2.0 „mach weiter“
    weiter: () => { if (an) weiter(); },
    zurueck: () => { if (an) zurueck(); },
    iss, wetter, // v4.2.0: Ein Globus für alles – ISS und Wetter im selben Globus.
    karte: direktKarte, // v5.3.0: für die Live-Kameras (livecams.js)
  };
})();
