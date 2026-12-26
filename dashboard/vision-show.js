// F.R.Ai.D.A.Y Friday Vision – die Start-Show (v14.9.0)
// „Friday, start Friday“ / „Friday, starte Friday Vision“:
//   1. Intro „FRIDAY VISION“
//   2. Rundflug im Lagezentrum: Top-Meldungen (ganze Welt), Deutschland, USA, Ukraine, Russland, Nahost, China –
//      der Globus fliegt hin, Friday liest die wichtigsten Meldungen vor, dazu Nachrichtenbilder.
//   3. Markt: Traden öffnet sich, Friday erzählt Stand, Plus/Minus, Einschätzung, was sie gekauft hat und was nicht.
//   4. Abschluss. Seit v15.2.0 schließt Friday danach alles und zeigt wieder das Dashboard (Kevins Wunsch).
// Steuerung per Sprache: „Friday, weiter“, „Friday, zum Markt“, „Friday, Pause“ / „mach weiter“, „Friday, stopp“.
// Ohne Knöpfe (Kevins Wunsch seit v5.2.0); Esc beendet, Pfeil rechts = weiter.
// Der Markt-Teil liest nur (GET /api/vision-show/markt) – er sendet nie einen Auftrag.
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const F = () => window.Friday || {};
  const api = (p, o) => (F().api || fetch)(p, o);
  const esc = (s) => (F().escapeHtml || ((x) => String(x ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]))))(s);
  const warte = (ms) => new Promise((r) => setTimeout(r, ms));
  const handy = () => window.matchMedia?.("(max-width: 900px)").matches;
  const stimmeAn = () => Boolean($("voice-toggle")?.checked);

  let root = null;
  let schritte = [];   // [{ art: "lage"|"wechsel"|"markt"|"ende", ... }]
  let i = 0;
  let lauf = 0;        // jede Navigation startet einen neuen Lauf; alte hören dann auf
  let pause = false;
  let an = false;
  let marktVorab = null;
  let ichSchliesse = false;
  let startZeit = 0;

  // ---------- Daten ----------
  async function hole(pfad, ms = 25000) {
    const ab = new AbortController();
    const t = setTimeout(() => ab.abort(), ms);
    try {
      const r = await api(pfad, { signal: ab.signal });
      if (!r.ok) throw new Error(`Server ${r.status}`);
      return await r.json();
    } finally { clearTimeout(t); }
  }
  const bilderCache = new Map();
  function bilderFuer(id) {
    if (!/^\d{3}$/.test(String(id))) return Promise.resolve([]);
    if (!bilderCache.has(id)) {
      bilderCache.set(id, hole(`/api/lage/${encodeURIComponent(id)}/nachrichten-bilder`, 9000)
        .then((d) => (Array.isArray(d) ? d.filter((b) => /^https:\/\//.test(b?.bild || "")).slice(0, 3) : []))
        .catch(() => []));
    }
    return bilderCache.get(id);
  }

  // ---------- Bühne ----------
  function baue() {
    root?.remove();
    root = document.createElement("div");
    root.id = "fv";
    root.className = "fv";
    root.setAttribute("aria-live", "polite");
    root.innerHTML = `
      <div class="fv-intro" id="fv-intro">
        <div class="fv-ring"><i></i><i></i><i></i></div>
        <div class="fv-titel">FRIDAY <b>VISION</b></div>
        <div class="fv-unter">Lagezentrum · Markt</div>
      </div>
      <header class="fv-hud">
        <span class="fv-marke">◆ FRIDAY VISION</span>
        <span class="fv-chips" id="fv-chips"></span>
        <span class="fv-phase" id="fv-phase">Startet …</span>
        <span class="fv-balken"><i id="fv-balken"></i></span>
      </header>
      <section class="fv-lage" id="fv-lage" hidden></section>
      <section class="fv-markt" id="fv-markt" hidden></section>
      <div class="fv-pause" id="fv-pause" hidden>⏸ Pause · „Friday, mach weiter“</div>`;
    document.body.append(root);
    document.documentElement.classList.add("fv-an");
  }

  function chips() {
    const box = $("fv-chips");
    if (!box) return;
    let markt = false;
    box.innerHTML = schritte.map((s, k) => {
      if (s.art === "lage") return `<span class="fv-chip${k === i ? " an" : ""}${k < i ? " fertig" : ""}" title="${esc(s.name)}">${esc(s.flag || "●")}<em>${esc(s.kurz || s.name)}</em></span>`;
      if (s.art === "markt" && !markt) {
        markt = true;
        const inMarkt = schritte[i]?.art === "markt" || schritte[i]?.art === "wechsel";
        const fertig = schritte[i]?.art === "ende";
        return `<span class="fv-chip fv-chip-markt${inMarkt ? " an" : ""}${fertig ? " fertig" : ""}">📈<em>Markt</em></span>`;
      }
      return "";
    }).join("");
    const b = $("fv-balken");
    if (b) b.style.width = `${Math.round((Math.min(i, schritte.length - 1) / Math.max(1, schritte.length - 1)) * 100)}%`;
  }

  function phase(text) {
    const p = $("fv-phase"); if (p) p.textContent = text;
    // Im Markt kompakt oben in der Mitte, damit Reiter und Knöpfe von Traden frei bleiben.
    root?.classList.toggle("im-markt", /^Markt|^Fertig/.test(text));
  }

  async function zeigeLage(s, nr) {
    const box = $("fv-lage");
    $("fv-markt").hidden = true;
    if (!box) return;
    const nummer = schritte.filter((x) => x.art === "lage").indexOf(s) + 1;
    const gesamt = schritte.filter((x) => x.art === "lage").length;
    phase(`Lagezentrum · ${nummer}/${gesamt}`);
    // Kevin: Friday liest vor, die Karte zeigt keinen langen Text. Ohne Stimme stehen die Schlagzeilen da.
    const zeilen = !stimmeAn() && s.schlagzeilen?.length
      ? `<ol class="fv-news">${s.schlagzeilen.map((n) => `<li>${esc(n.titel)}</li>`).join("")}</ol>` : "";
    box.innerHTML = `<article class="fv-karte kommt">
        <div class="fv-bilder" id="fv-bilder"></div>
        <div class="fv-ort"><span class="fv-flagge">${esc(s.flag || "🌍")}</span><span><b>${esc(s.name)}</b>
          <small>${s.welt ? "Weltweit" : "Live-Lage"} · ${s.schlagzeilen?.length || 0} ${s.schlagzeilen?.length === 1 ? "Meldung" : "Meldungen"}</small></span></div>
        ${zeilen}
      </article>`;
    box.hidden = false;
    const id = s.welt ? null : s.id;
    if (id) {
      const bilder = await bilderFuer(id);
      if (nr !== lauf || !bilder.length) return;
      const ziel = $("fv-bilder");
      if (ziel) ziel.innerHTML = bilder.slice(0, handy() ? 1 : 2).map((b, k) => `<img src="${esc(b.bild)}" alt="${esc(b.quelle || "Nachrichtenbild")}" style="--fv-k:${k}" decoding="async" onerror="this.remove()">`).join("");
    }
  }

  function zeigeMarkt(aktiv) {
    const box = $("fv-markt");
    $("fv-lage").hidden = true;
    if (!box) return;
    const kap = schritte.filter((x) => x.art === "markt");
    const nummer = kap.indexOf(aktiv) + 1;
    phase(`Markt · ${nummer}/${kap.length}`);
    box.innerHTML = kap.map((k) => {
      const z = kap.indexOf(k);
      const cls = `fv-kachel ton-${esc(k.ton || "neutral")}${k === aktiv ? " an" : ""}${z < nummer - 1 ? " fertig" : ""}`;
      return `<article class="${cls}">
        <span class="fv-k-titel">${esc(k.titel)}</span>
        <span class="fv-k-wert">${esc(k.wert)}</span>
        ${(k.zeilen || []).slice(0, 3).map((t) => `<span class="fv-k-zeile">${esc(t)}</span>`).join("")}
      </article>`;
    }).join("");
    box.hidden = false;
    box.querySelector(".fv-kachel.an")?.scrollIntoView?.({ block: "nearest", inline: "center", behavior: "smooth" });
  }

  // ---------- Sprechen ----------
  async function sprich(text, nr) {
    if (!text) return nr === lauf;
    const start = Date.now();
    const woerter = text.split(/\s+/).length;
    if (stimmeAn() && F().say) {
      // Läuft noch eine andere Ansage (z. B. die Bestätigung), kurz ausreden lassen.
      for (let k = 0; k < 40 && F().sprichtGerade?.() && nr === lauf; k++) await warte(200);
      if (nr !== lauf) return false;
      // Notbremse: hängt das Vorlesen (iPhone), geht die Show trotzdem weiter.
      await Promise.race([F().say(text, { kette: true }).catch(() => {}), warte(10000 + woerter * 650)]);
    }
    if (nr !== lauf) return false;
    // Hat Kevin „Friday …“ dazwischengerufen, auf seinen Befehl warten (höchstens 20 s), dann weiter.
    if (F().unterbrochen?.()) {
      for (let k = 0; k < 100 && nr === lauf && (F().unterbrochen?.() || F().beschaeftigt?.()); k++) await warte(200);
      if (nr !== lauf) return false;
    }
    // Ohne Stimme (oder wenn das Vorlesen sofort fertig war): Zeit zum Mitlesen.
    const lesen = Math.min(16000, Math.max(4500, woerter * 300));
    if (!stimmeAn() || Date.now() - start < 1500) await warte(Math.max(0, lesen - (Date.now() - start)));
    while (pause && nr === lauf) await warte(250);
    return nr === lauf;
  }

  // ---------- Ablauf ----------
  async function globusZu(s) {
    try {
      const G = window.FridayGlobus;
      if (!G) return;
      if (s.welt) { G.welt?.(); G.drehen?.(true, { erzwingen: true, tempo: 0.6 }); }
      else { G.drehen?.(false); G.zu?.(s.lon, s.lat, s.id === "376" ? 4.2 : s.id === "643" || s.id === "840" || s.id === "156" ? 2.4 : 3.2); }
    } catch { /* Globus optional */ }
  }

  function lageAuf() {
    if (window.FridayLageImmersiv?.aktiv?.()) window.FridayLageImmersiv.aus();
    if (window.FridayWelttour?.aktiv?.()) window.FridayWelttour.stopp();
    if (!window.FridayLage?.offen?.()) window.FridayLage?.open?.({ stumm: true });
    try { window.FridayFokus?.nurNachrichten?.(); } catch { /* Fokus optional */ }
  }

  async function gehe(k) {
    if (!an) return;
    const nr = ++lauf;
    F().stopSpeaking?.();
    i = Math.max(0, Math.min(k, schritte.length - 1));
    const s = schritte[i];
    chips();
    if (s.art === "lage") {
      lageAuf();
      try { await Promise.race([window.FridayGlobus?.bereit?.(), warte(6000)]); } catch { /* weiter */ }
      if (nr !== lauf) return;
      globusZu(s);
      zeigeLage(s, nr);
      await warte(1300); // Globus fliegt hin
      if (nr !== lauf) return;
      if (!(await sprich(s.text, nr))) return;
      await warte(900);
    } else if (s.art === "wechsel") {
      phase("Wechsel zum Markt");
      $("fv-lage").hidden = true;
      const sag = sprich("Das war der Rundflug. Jetzt öffne ich den Markt.", nr);
      // Frische Zahlen holen (der Vorab-Stand bleibt als Rückfall).
      let markt = null;
      try { markt = await hole("/api/vision-show/markt", 15000); } catch { markt = await marktVorab?.catch(() => null); }
      if (nr !== lauf) return;
      if (!(await sag)) return;
      ichSchliesse = true;
      try { if (window.FridayLage?.offen?.()) window.FridayLage.close(); } catch { /* egal */ }
      setTimeout(() => { ichSchliesse = false; }, 800);
      try { window.FridayGlobus?.drehen?.(false); } catch { /* egal */ }
      window.FridayMarkt?.open?.();
      // Reiter „Übersicht“ (Handel: Konto, Positionen, Käufe). Das Command-Design schaltet beim Öffnen auf „Märkte“ – danach nachziehen.
      const uebersicht = () => { try { window.FridayMarkt?.zeigeTab?.("uebersicht"); } catch { /* egal */ } };
      uebersicht(); setTimeout(uebersicht, 400); setTimeout(uebersicht, 1500);
      const kap = (markt?.kapitel || []).map((x) => ({ art: "markt", ...x }));
      // Markt-Schritte (neu) einsetzen: alles zwischen „wechsel“ und „ende“ ersetzen.
      const ende = schritte.findIndex((x) => x.art === "ende");
      schritte = [...schritte.slice(0, i + 1), ...(kap.length ? kap : [{ art: "markt", id: "stand", titel: "Markt", wert: "keine Daten", ton: "neutral", zeilen: [], text: "Beim Markt bekomme ich gerade keine Daten. Ich versuche es gleich wieder." }]), ...schritte.slice(ende)];
      await warte(700);
      if (nr !== lauf) return;
    } else if (s.art === "markt") {
      if (!$("markt") || $("markt").classList.contains("hidden")) window.FridayMarkt?.open?.();
      zeigeMarkt(s);
      if (!(await sprich(s.text, nr))) return;
      await warte(600);
    } else if (s.art === "ende") {
      phase("Fertig");
      $("fv-lage").hidden = true;
      await sprich("Das war Friday Vision, Boss. Ich bringe dich zurück zum Dashboard.", nr);
      if (nr === lauf) { aufraeumen(); allesZu(); }
      return;
    }
    if (nr !== lauf || !an) return;
    while (pause && nr === lauf) await warte(250);
    if (nr === lauf) gehe(i + 1);
  }

  async function start() {
    // Derselbe Befehl kommt manchmal doppelt an (Echo vom Mikrofon): laufende Show nicht neu starten.
    if (an && Date.now() - startZeit < 15000) return;
    if (an) aufraeumen(false);
    startZeit = Date.now();
    an = true; pause = false;
    const nr = ++lauf;
    window.FridayDiag?.schritt?.("Friday Vision startet");
    baue();
    const intro = Promise.all([warte(2800), stimmeAn() && F().say
      ? F().say("Friday Vision startet. Zuerst ein Rundflug durchs Lagezentrum, danach schauen wir auf den Markt.").catch(() => {})
      : null]);
    lageAuf();
    marktVorab = hole("/api/vision-show/markt", 20000);
    marktVorab.catch(() => {});
    let lage = null;
    try { lage = await hole("/api/vision-show/lage", 30000); } catch (e) {
      window.FridayDiag?.schritt?.(`Friday Vision: Lage nicht geladen (${e?.name === "AbortError" ? "Zeitüberschreitung" : e?.message || "Fehler"})`, "bad");
    }
    await Promise.race([intro, warte(12000)]);
    await warte(400);
    if (nr !== lauf || !an) return;
    $("fv-intro")?.classList.add("weg");
    setTimeout(() => $("fv-intro")?.remove(), 900);
    const lageSchritte = (lage?.stationen || []).map((s) => ({ art: "lage", ...s }));
    if (!lageSchritte.length) await sprich("Die Nachrichten kann ich gerade nicht laden. Ich springe direkt zum Markt.", nr);
    if (nr !== lauf || !an) return;
    schritte = [...lageSchritte, { art: "wechsel" }, { art: "markt", id: "laden", titel: "Markt", wert: "…", text: "" }, { art: "ende" }];
    gehe(0);
  }

  function aufraeumen(melden = true) {
    an = false; pause = false;
    lauf++;
    root?.remove(); root = null;
    document.documentElement.classList.remove("fv-an");
    try { window.FridayGlobus?.drehen?.(false); } catch { /* egal */ }
    schritte = []; i = 0;
    if (melden) api("/api/vision-show/ende", { method: "POST" }).catch(() => {});
  }

  // v15.2.0: Nach der Show (Ende oder „stopp“) alle Fenster zu – Lagezentrum, Traden, Welt-Runde – Dashboard frei.
  function allesZu() {
    ichSchliesse = true;
    try { if (window.FridayLageImmersiv?.aktiv?.()) window.FridayLageImmersiv.aus(); } catch { /* egal */ }
    try { if (window.FridayWelttour?.aktiv?.()) window.FridayWelttour.stopp(); } catch { /* egal */ }
    try { window.fridayFenster?.alleZu?.(); } catch { /* egal */ }
    try { window.fridayFenster?.schliessen?.("markt"); } catch { /* egal */ }
    try { if (window.FridayLage?.offen?.()) window.FridayLage.close(); } catch { /* egal */ }
    for (const id of ["markt", "lage"]) { const el = document.getElementById(id); if (el && !el.classList.contains("hidden")) el.classList.add("hidden"); }
    ichSchliesse = false;
    try { window.scrollTo({ top: 0, behavior: "smooth" }); } catch { /* egal */ }
    window.FridayDiag?.schritt?.("Friday Vision fertig – Dashboard");
  }

  function stopp() { if (!an) return; F().stopSpeaking?.(); aufraeumen(); allesZu(); }
  function weiter() { if (an) { pause = false; zeigePause(); gehe(i + 1); } }
  function zumMarkt() { if (!an) return; pause = false; zeigePause(); const w = schritte.findIndex((s) => s.art === "wechsel"); gehe(w >= 0 && w > i ? w : i + 1); }
  function zeigePause() { const p = $("fv-pause"); if (p) p.hidden = !pause; root?.classList.toggle("pausiert", pause); }
  function setzePause(v) { if (!an) return; pause = v; zeigePause(); if (v) F().stopSpeaking?.(); }
  function fortsetzen() { if (!an) return; pause = false; zeigePause(); gehe(i); }

  // „Friday, stopp“ / „Friday, Pause“ werden im Dashboard selbst erkannt (app.js) und melden sich per Ereignis.
  window.addEventListener("friday-stopp", (e) => {
    if (!an) return;
    if (/^(?:(?:bitte|jetzt|mal)\s+)?(?:pause|warte|moment)/i.test(String(e.detail?.cmd || ""))) setzePause(true);
    else stopp();
  });
  // Schließt Kevin das Lagezentrum während des Rundflugs selbst, endet die Show.
  window.addEventListener("friday-lage", (e) => {
    if (an && !ichSchliesse && e.detail && e.detail.offen === false && schritte[i]?.art === "lage") stopp();
  });
  document.addEventListener("keydown", (e) => {
    if (!an || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || "")) return;
    if (e.key === "Escape") stopp();
    else if (e.key === "ArrowRight") weiter();
  });

  window.FridayVisionShow = { start, stopp, weiter, zumMarkt, fortsetzen, pause: () => setzePause(true), aktiv: () => an };
})();
