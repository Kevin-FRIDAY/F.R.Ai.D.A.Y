// Lauschmodus (v18.8.0). „Friday, starte Lauschmodus“ → Friday hört nur zu: Sie nimmt das Gespräch als Ton auf
// und schreibt gleichzeitig mit (Whisper auf dem Mac). „Friday, beende Lauschmodus“ (oder der Knopf im roten Band)
// → Schluss. Ton + Protokoll liegen danach im Archiv unter 🎙 Gespräche (server/src/lauschmodus.js).
// Aufnehmen nur mit Zustimmung ALLER im Gespräch (§ 201 StGB). Darum nichts Verstecktes: Das rote Band
// „Aufnahme läuft“ bleibt die ganze Zeit sichtbar, und beim Start erinnert eine Meldung daran, dass alle
// zustimmen müssen. Auf Kevins Wunsch stumm (keine Ansage). Während der Aufnahme sagt Friday nichts und führt
// nichts aus – nur „beende Lauschmodus“ zählt.
(() => {
  "use strict";
  const F = () => window.Friday || {};
  const diag = (t, s) => { try { window.FridayDiag?.schritt?.(t, s); } catch { /* egal */ } };
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const IOS = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const ZIEL = 16000;

  // ---------- Sprachbefehle (wie server/src/lauschmodus.js) ----------
  const norm = (t) => String(t || "").toLowerCase().replace(/[„“”"'!?.,:;()–-]/g, " ").replace(/\s+/g, " ").trim()
    .replace(/^(?:hey |hallo |ok |okay )?(?:friday|freitag|fraiday)(?: |$)/, "").trim()
    .replace(/^(?:bitte |kannst du (?:bitte )?|könntest du (?:bitte )?)/, "").trim();
  const LAUSCH = "(?:lausch ?modus|lauschmodus|lauschen|lausch ?funktion|laus ?modus)";
  const START = new RegExp(`^(?:(?:starte?|aktiviere?|beginne?|mach|schalte?)(?: (?:den|mal|jetzt))* ${LAUSCH}(?: an| ein| bitte)?|${LAUSCH} (?:an|ein|starten|start|aktivieren)(?: bitte)?|${LAUSCH}|(?:geh|gehe|wechsel|wechsle) in den ${LAUSCH})$`);
  const STOPP = new RegExp(`(?:(?:beende|beenden|stopp|stoppe|stop|halt|schalte?|mach|deaktiviere?)(?: (?:den|mal|jetzt|bitte))* ${LAUSCH}(?: aus| ab| bitte)?|${LAUSCH} (?:aus|beenden|stoppen|stopp|stop|ende|fertig|ausschalten))`);

  // ---------- Aussehen ----------
  const css = document.createElement("style");
  css.textContent = `
  #lausch-band{position:fixed;left:50%;top:calc(env(safe-area-inset-top,0px) + 10px);transform:translateX(-50%);z-index:9990;width:min(560px,calc(100vw - 20px));
    background:rgba(40,4,6,.88);border:1.5px solid #ff2d3d;border-radius:16px;box-shadow:0 0 28px rgba(255,45,61,.45),inset 0 0 18px rgba(255,45,61,.18);
    color:#ffe9ea;font:500 14px/1.35 system-ui,-apple-system,sans-serif;padding:10px 12px;backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px)}
  #lausch-band.hidden,#lausch-hinweis.hidden,#lausch-fertig.hidden,#lausch-zeige.hidden{display:none}
  #lausch-band .lm-kopf{display:flex;align-items:center;gap:10px}
  #lausch-band .lm-punkt{width:13px;height:13px;border-radius:50%;background:#ff2d3d;box-shadow:0 0 10px #ff2d3d;animation:lbPuls 1.2s ease-in-out infinite;flex:none}
  @keyframes lbPuls{50%{opacity:.35;transform:scale(.8)}}
  #lausch-band .lm-titel{font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:#fff}
  #lausch-band .lm-zeit{font-variant-numeric:tabular-nums;color:#ff9aa2;margin-left:auto}
  #lausch-band .lm-knopf{background:#ff2d3d;color:#fff;border:0;border-radius:10px;padding:7px 12px;font-weight:700;cursor:pointer;margin-left:8px}
  #lausch-band .lm-sub{font-size:12px;color:#ffb8be;margin-top:4px}
  #lausch-band .lm-live{font-size:13px;color:#fff;margin-top:6px;opacity:.9;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-height:1.2em}
  #lausch-hinweis{position:fixed;left:50%;top:calc(env(safe-area-inset-top,0px) + 112px);transform:translateX(-50%);z-index:9991;width:min(460px,calc(100vw - 24px))}
  #lausch-hinweis .lh-box,#lausch-fertig,#lausch-zeige .lz-box{background:rgba(20,8,6,.94);border:1.5px solid #ff8a1e;border-radius:18px;box-shadow:0 0 30px rgba(255,138,30,.35);color:#fff3e6;
    font:500 15px/1.45 system-ui,-apple-system,sans-serif;padding:18px 18px 14px;max-width:440px}
  #lausch-hinweis h3,#lausch-fertig h3,#lausch-zeige h3{margin:0 0 8px;color:#ffb366;font-size:17px}
  #lausch-hinweis p{margin:0 0 10px}
  #lausch-hinweis small{display:block;color:#d9b89a;font-size:12px;margin-bottom:12px}
  .lausch-knoepfe{display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end}
  .lausch-knoepfe button,.lausch-knoepfe a{background:rgba(255,138,30,.16);border:1px solid #ff8a1e;color:#fff;border-radius:10px;padding:8px 12px;font:600 14px system-ui,sans-serif;cursor:pointer;text-decoration:none}
  .lausch-knoepfe .haupt{background:#ff8a1e;color:#1a0a00}
  #lausch-fertig{position:fixed;left:50%;top:calc(env(safe-area-inset-top,0px) + 16px);transform:translateX(-50%);z-index:9990;width:min(440px,calc(100vw - 24px))}
  #lausch-zeige{position:fixed;inset:0;z-index:9996;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.6);padding:14px}
  #lausch-zeige .lz-box{max-width:720px;width:100%;max-height:88vh;display:flex;flex-direction:column}
  #lausch-zeige audio{width:100%;margin:6px 0 10px}
  #lausch-zeige pre{flex:1;overflow:auto;white-space:pre-wrap;background:rgba(0,0,0,.35);border-radius:10px;padding:12px;margin:0 0 10px;font:14px/1.5 system-ui,sans-serif;color:#fff}`;
  document.head.appendChild(css);

  const band = document.createElement("div");
  band.id = "lausch-band"; band.className = "hidden"; band.setAttribute("role", "status");
  band.innerHTML = `<div class="lm-kopf"><span class="lm-punkt" aria-hidden="true"></span><span class="lm-titel">Aufnahme läuft</span><span class="lm-zeit" id="lm-zeit">00:00</span><button class="lm-knopf" id="lm-stopp" type="button">■ Beenden</button></div>
    <div class="lm-sub" id="lm-sub">Lauschmodus · Ton + Protokoll · Alle im Gespräch müssen zustimmen</div><div class="lm-live" id="lm-live"></div>`;
  const hinweis = document.createElement("div");
  hinweis.id = "lausch-hinweis"; hinweis.className = "hidden"; hinweis.setAttribute("role", "status");
  hinweis.innerHTML = `<div class="lh-box"><h3>🎙 Lauschmodus läuft</h3>
    <p><b>Sag deinem Gesprächspartner Bescheid, dass aufgenommen wird.</b> Aufnehmen ist nur erlaubt, wenn alle im Gespräch zustimmen.</p>
    <small>Heimliche Aufnahmen von nicht-öffentlich gesprochenen Worten sind in Deutschland strafbar (§ 201 StGB). Das rote Band oben bleibt sichtbar, solange aufgenommen wird.</small>
    <div class="lausch-knoepfe"><button type="button" id="lh-abbruch">Nicht aufnehmen</button><button type="button" class="haupt" id="lh-ok">OK</button></div></div>`;
  const fertig = document.createElement("div");
  fertig.id = "lausch-fertig"; fertig.className = "hidden"; fertig.setAttribute("role", "status");
  const zeigeBox = document.createElement("div");
  zeigeBox.id = "lausch-zeige"; zeigeBox.className = "hidden"; zeigeBox.setAttribute("role", "dialog");
  document.body.append(band, hinweis, fertig, zeigeBox);
  const $ = (id) => document.getElementById(id);

  // ---------- Zustand ----------
  let s = null; // { id, start, stream, ctx, quelle, proz, rec, tonKette, offen:Set, satz, vorlauf, grund, whisper, takt, wach }
  let beendet = null; // Promise, solange gerade beendet wird
  const aktiv = () => Boolean(s);
  const api = (p, o) => F().api(p, o);

  function zeit() { if (!s) return; const sek = Math.floor((Date.now() - s.start) / 1000); const h = Math.floor(sek / 3600); $("lm-zeit").textContent = `${h ? h + ":" : ""}${String(Math.floor((sek % 3600) / 60)).padStart(2, "0")}:${String(sek % 60).padStart(2, "0")}`; }
  const live = (t) => { const el = $("lm-live"); if (el) el.textContent = t || ""; };

  // ---------- Ton: Gesamtaufnahme in Stücken an den Mac (Reihenfolge wichtig) ----------
  function tonTyp() {
    for (const t of ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"]) { try { if (window.MediaRecorder?.isTypeSupported?.(t)) return t; } catch { /* weiter */ } }
    return "";
  }
  function tonSchicken(blob) {
    if (!s || !blob?.size) return;
    const id = s.id, mime = (blob.type || s.tonMime || "audio/webm");
    s.tonKette = s.tonKette.then(async () => {
      for (let v = 0; v < 3; v++) {
        try { const r = await api(`/api/lausch/ton?id=${encodeURIComponent(id)}`, { method: "POST", body: blob, headers: { "Content-Type": mime } }); const d = await r.json().catch(() => ({})); if (d.beendet && s?.id === id) beenden({ vomMac: true }); return; } catch { await new Promise((ok) => setTimeout(ok, 1500 * (v + 1))); }
      }
      diag("Lauschmodus: ein Ton-Stück kam nicht am Mac an", "warn");
    });
  }

  // ---------- Protokoll: Sätze an den Pausen schneiden, Whisper schreibt mit ----------
  function runter(eingang, rate) {
    const f = rate / ZIEL, n = Math.floor(eingang.length / f), aus = new Float32Array(n);
    for (let i = 0; i < n; i++) { const a = Math.floor(i * f), b = Math.min(eingang.length, Math.floor((i + 1) * f)); let q = 0; for (let k = a; k < b; k++) q += eingang[k]; aus[i] = q / Math.max(1, b - a); }
    return aus;
  }
  function wav(teile) {
    const n = teile.reduce((x, t) => x + t.length, 0);
    const buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
    const str = (o, t) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); };
    str(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); str(8, "WAVE"); str(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, ZIEL, true); v.setUint32(28, ZIEL * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, "data"); v.setUint32(40, n * 2, true);
    let max = 0; for (const t of teile) for (let i = 0; i < t.length; i++) max = Math.max(max, Math.abs(t[i]));
    const g = max > 0 ? Math.min(6, 0.8 / max) : 1; let o = 44;
    for (const t of teile) for (let i = 0; i < t.length; i++) { const x = Math.max(-1, Math.min(1, t[i] * g)); v.setInt16(o, x < 0 ? x * 0x8000 : x * 0x7fff, true); o += 2; }
    return new Blob([buf], { type: "audio/wav" });
  }
  function verarbeite(daten, rate) {
    if (!s) return;
    const block = runter(daten, rate);
    let q = 0; for (let i = 0; i < block.length; i++) q += block[i] * block[i];
    const rms = Math.sqrt(q / Math.max(1, block.length));
    const schwelle = Math.max(0.008, s.grund * 2.2);
    const jetzt = Date.now();
    if (!s.satz) {
      s.grund = s.grund * 0.97 + Math.min(rms, 0.05) * 0.03;
      s.vorlauf.push(block); while (s.vorlauf.length > 7) s.vorlauf.shift();
      if (rms > schwelle) s.satz = { teile: s.vorlauf.slice(), start: jetzt - 450, letzteStimme: jetzt, bloecke: 1 };
      return;
    }
    s.satz.teile.push(block);
    if (rms > schwelle) { s.satz.letzteStimme = jetzt; s.satz.bloecke++; }
    // Satz fertig: 1,2 s Pause, oder spätestens nach 25 s (lange Redebeiträge in Stücken)
    if (jetzt - s.satz.letzteStimme > 1200 || jetzt - s.satz.start > 25000) satzFertig();
  }
  function satzFertig() {
    if (!s?.satz) return;
    const satz = s.satz; s.satz = null; s.vorlauf = [];
    if (satz.bloecke < 3 || satz.teile.length < 6) return; // nur ein Knacken
    const id = s.id, ms = Math.max(0, satz.start - s.start);
    const p = (async () => {
      try {
        const r = await api(`/api/lausch/satz?id=${encodeURIComponent(id)}&ms=${Math.round(ms)}`, { method: "POST", body: wav(satz.teile), headers: { "Content-Type": "audio/wav" } });
        const d = await r.json().catch(() => ({}));
        if (d.beendet && s?.id === id) { beenden({ vomMac: true }); return; }
        if (d.stopp && s?.id === id) { diag("Lauschmodus: „beende Lauschmodus“ gehört"); beenden(); return; }
        if (d.text && s?.id === id) { s.saetze++; live(`${d.marke || ""} ${d.text}`); }
        if (d.error && s?.id === id && !s.whisperWarnung) { s.whisperWarnung = true; $("lm-sub").textContent = `Ton läuft · Protokoll gerade nicht möglich (${String(d.error).slice(0, 60)}) – wird später nachgetragen`; }
      } catch { /* Mac kurz weg – Ton läuft weiter */ }
    })();
    s.offen.add(p); p.finally(() => s?.offen.delete(p));
  }

  // ---------- Start / Ende ----------
  // Stumme Meldung (keine Ansage, blockiert nichts): erinnert an die Zustimmung, verschwindet nach 15 s oder mit OK.
  function zeigeHinweis() {
    hinweis.classList.remove("hidden");
    clearTimeout(zeigeHinweis.t);
    zeigeHinweis.t = setTimeout(() => hinweis.classList.add("hidden"), 15000);
  }
  $("lh-ok").addEventListener("click", () => hinweis.classList.add("hidden"));
  $("lh-abbruch").addEventListener("click", () => { hinweis.classList.add("hidden"); if (s) beenden({ abbruch: true }); });

  async function starten() {
    if (s || beendet) return;
    if (!navigator.mediaDevices?.getUserMedia) { zeigeFertig("⚠ Lauschmodus geht hier nicht", "Dieses Gerät erlaubt keine Mikrofon-Aufnahme im Browser."); return; }
    try { F().stopSpeaking?.(); } catch { /* egal */ }
    // Mikrofon für Friday selbst frei machen (Weckwort-Ohr/Whisper-Ohr pausieren), wie in der Lernecke.
    window.Friday = window.Friday || {};
    window.Friday.mikroBelegt = true;
    try { F().wakePause?.(); } catch { /* egal */ }
    let stream = null, d = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
      d = await (await api("/api/lausch/start", { method: "POST", body: JSON.stringify({ geraet: IOS ? "iPhone" : "Mac/PC" }) })).json();
      if (!d?.id) throw new Error(d?.error || "Der Mac hat den Lauschmodus nicht gestartet.");
    } catch (e) {
      stream?.getTracks().forEach((t) => t.stop());
      window.Friday.mikroBelegt = false;
      try { F().wakeWeiter?.(); } catch { /* egal */ }
      const verboten = /notallowed|denied|permission/i.test(`${e?.name} ${e?.message}`);
      zeigeFertig("⚠ Lauschmodus startet nicht", verboten ? "Friday darf das Mikrofon nicht benutzen. Erlaube es in Safari (aA → Website-Einstellungen → Mikrofon)." : esc(e?.message || e));
      return;
    }
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    try { if (ctx.state !== "running") await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 800))]); } catch { /* egal */ }
    s = { id: d.id, start: Date.now(), stream, ctx, tonKette: Promise.resolve(), offen: new Set(), satz: null, vorlauf: [], grund: 0.006, saetze: 0, tonMime: "" };
    if (d.schon && d.seit) s.start = Date.parse(d.seit) || s.start;
    // Ton aufnehmen
    const typ = tonTyp();
    try {
      s.rec = new MediaRecorder(stream, typ ? { mimeType: typ, audioBitsPerSecond: 48000 } : undefined);
      s.tonMime = (s.rec.mimeType || typ || "audio/webm").split(";")[0];
      s.rec.ondataavailable = (e) => tonSchicken(e.data);
      s.rec.start(4000);
    } catch { s.rec = null; diag("Lauschmodus: Ton-Aufnahme geht auf diesem Gerät nicht, nur Protokoll", "warn"); }
    // Mitschreiben
    s.quelle = ctx.createMediaStreamSource(stream);
    s.proz = ctx.createScriptProcessor(4096, 1, 1);
    s.proz.onaudioprocess = (e) => { try { verarbeite(e.inputBuffer.getChannelData(0), ctx.sampleRate); } catch { /* egal */ } };
    const stumm = ctx.createGain(); stumm.gain.value = 0;
    s.quelle.connect(s.proz); s.proz.connect(stumm); stumm.connect(ctx.destination);
    stream.getAudioTracks().forEach((t) => { t.onended = () => { if (s?.stream === stream) { diag("Lauschmodus: Mikrofon wurde beendet", "warn"); beenden(); } }; });
    // Bildschirm an lassen (iPhone beendet sonst das Mikrofon beim Sperren)
    try { s.wach = await navigator.wakeLock?.request?.("screen"); } catch { /* nicht überall */ }
    // Anzeige
    fertig.classList.add("hidden");
    $("lm-sub").textContent = "Lauschmodus · Ton + Protokoll · Alle im Gespräch müssen zustimmen";
    live(IOS ? "Lass Friday offen und den Bildschirm an, sonst stoppt das iPhone das Mikrofon." : "Ich höre zu und schreibe mit …");
    band.classList.remove("hidden");
    zeit();
    s.takt = setInterval(async () => {
      zeit();
      if (!s || Date.now() - (s.letzterCheck || 0) < 5000) return;
      s.letzterCheck = Date.now();
      try { const st = await (await api("/api/lausch")).json(); if (s && (!st.aktiv || st.id !== s.id)) beenden({ vomMac: true }); } catch { /* egal */ }
    }, 1000);
    diag("Lauschmodus gestartet (Ton + Protokoll)", "ok");
    // Erinnerung an die Zustimmung: stumm, als Meldung (Kevins Wunsch). „Nicht aufnehmen“ bricht ab und verwirft die Aufnahme.
    zeigeHinweis();
  }

  function beenden({ vomMac = false, abbruch = false } = {}) {
    if (!s) return beendet || Promise.resolve();
    if (beendet) return beendet;
    const alt = s;
    beendet = (async () => {
      clearInterval(alt.takt);
      hinweis.classList.add("hidden");
      live("Speichere …");
      // letzten Satz noch mitnehmen, letztes Ton-Stück abholen
      satzFertig();
      if (alt.rec && alt.rec.state !== "inactive") {
        await new Promise((ok) => { alt.rec.addEventListener("stop", ok, { once: true }); try { alt.rec.stop(); } catch { ok(); } setTimeout(ok, 3000); });
      }
      try { alt.proz.onaudioprocess = null; alt.proz.disconnect(); alt.quelle.disconnect(); } catch { /* egal */ }
      alt.stream.getTracks().forEach((t) => t.stop());
      try { alt.ctx.close(); } catch { /* egal */ }
      try { alt.wach?.release?.(); } catch { /* egal */ }
      // Whisper fertig schreiben lassen (höchstens 20 s), Ton zu Ende hochladen
      await Promise.race([Promise.allSettled([...alt.offen, alt.tonKette]), new Promise((r) => setTimeout(r, 20000))]);
      let r = {};
      if (!vomMac) { try { r = await (await api("/api/lausch/stopp", { method: "POST", body: JSON.stringify({ id: alt.id, verwerfen: abbruch }) })).json(); } catch { r = { error: "Mac nicht erreichbar" }; } }
      s = null;
      band.classList.add("hidden");
      window.Friday.mikroBelegt = false;
      try { F().wakeWeiter?.(); } catch { /* egal */ }
      if (abbruch) zeigeFertig("Lauschmodus abgebrochen", r.verworfen ? "Die angefangene Aufnahme ist verworfen. Es wurde nichts gespeichert." : "Abgebrochen.");
      else if (r.error) zeigeFertig("⚠ Lauschmodus beendet", `Der Mac hat das Ende nicht bestätigt (${esc(r.error)}). Er schließt die Aufnahme nach 3 Minuten von selbst ab.`);
      else zeigeFertig("✓ Gespräch gespeichert", esc(r.zusammenfassung || "Ton und Protokoll liegen im Archiv unter 🎙 Gespräche."), true);
      try { window.FridayArchiv?.refresh?.(); } catch { /* egal */ }
      diag("Lauschmodus beendet", "ok");
    })().finally(() => { beendet = null; });
    return beendet;
  }
  $("lm-stopp").addEventListener("click", () => beenden());

  function zeigeFertig(titel, text, mitArchiv = false) {
    fertig.innerHTML = `<h3>${titel}</h3><p style="margin:0 0 12px">${text}</p><div class="lausch-knoepfe">${mitArchiv ? '<button type="button" class="haupt" data-l="archiv">🗂 Im Archiv ansehen</button>' : ""}<button type="button" data-l="zu">OK</button></div>`;
    fertig.classList.remove("hidden");
    clearTimeout(zeigeFertig.t);
    zeigeFertig.t = setTimeout(() => fertig.classList.add("hidden"), 20000);
  }
  fertig.addEventListener("click", (e) => {
    const b = e.target.closest("[data-l]"); if (!b) return;
    fertig.classList.add("hidden");
    if (b.dataset.l === "archiv") window.FridayArchiv?.open?.();
  });

  // ---------- Gespräch aus dem Archiv ansehen/anhören ----------
  async function zeige({ titel, protokoll, ton }) {
    zeigeBox.innerHTML = `<div class="lz-box"><h3>🎙 ${esc(titel)}</h3>${ton ? `<audio controls preload="metadata" src="${esc(ton)}"></audio>` : "<p>Kein Ton gespeichert.</p>"}<pre>Lade Protokoll …</pre>
      <div class="lausch-knoepfe">${ton ? `<a href="${esc(ton)}" download>⬇ Ton</a>` : ""}<a href="${esc(protokoll)}" download="protokoll.md">⬇ Protokoll</a><button type="button" class="haupt" data-z="zu">Schließen</button></div></div>`;
    zeigeBox.classList.remove("hidden");
    try { const r = await fetch(protokoll); zeigeBox.querySelector("pre").textContent = r.ok ? (await r.text()).replace(/\*\*/g, "") : "Protokoll nicht gefunden."; }
    catch { zeigeBox.querySelector("pre").textContent = "Protokoll konnte nicht geladen werden."; }
  }
  zeigeBox.addEventListener("click", (e) => {
    if (e.target === zeigeBox || e.target.closest("[data-z]")) { zeigeBox.querySelector("audio")?.pause(); zeigeBox.classList.add("hidden"); zeigeBox.innerHTML = ""; }
  });

  // Eine Aufnahme, die noch läuft (z. B. nach Neuladen der Seite), nicht unbemerkt weiterlaufen lassen:
  // Der Mac schließt sie ab, sobald keine Ton-Stücke mehr kommen (3 Min.). Hier nur anzeigen.

  /** Für app.js send(): true = erledigt (Start/Ende oder während der Aufnahme geschluckt). */
  function befehl(text) {
    const k = norm(text);
    if (s) {
      if (STOPP.test(k)) beenden();
      else { live("Ich höre nur zu. Zum Beenden: „Friday, beende Lauschmodus“ oder ■ Beenden."); }
      return true;
    }
    if (START.test(k)) { starten(); return true; }
    return false;
  }

  window.FridayLausch = Object.freeze({ aktiv, befehl, starten, beenden, zeige, _norm: norm });
})();
