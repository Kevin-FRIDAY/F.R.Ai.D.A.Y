// F.R.Ai.D.A.Y Whisper-Ohr (v1.134.0, Idee aus OpenJarvis "Speech: faster-whisper")
// Nimmt deinen Befehl mit dem Mikrofon auf (hört selbst auf, wenn du nicht mehr sprichst) und lässt ihn
// auf dem Mac von Whisper verstehen. Das Weckwort „Friday“ hört weiter das Gerät; Whisper übernimmt danach:
// nach „Friday“ allein, nach einem Tipp auf Fridays Kopf und bei Rückfragen. Ohne Geräte-Spracherkennung
// (z. B. manche iPhone-Apps) geht so trotzdem: Kopf antippen, sprechen.
(() => {
  "use strict";
  const KEY = "friday_hoeren";
  const lies = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  const schreib = (k, v) => { try { localStorage.setItem(k, v); } catch { /* privater Modus */ } };
  const hatGeraetOhr = Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
  const kannAufnehmen = Boolean(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
  let server = { bereit: null, grund: "" };
  let aufnahme = null; // { stopp(), abbrechen() }
  let gesperrtBis = 0; // nach einem Fehler kurz das Gerät nehmen

  const modus = () => lies(KEY) || "auto";
  /** Soll Whisper den nächsten Befehl aufnehmen? */
  function soll() {
    if (!kannAufnehmen || Date.now() < gesperrtBis || server.bereit === false) return false;
    const m = modus();
    return m === "whisper" || (m === "auto" && !hatGeraetOhr);
  }

  async function status(neu = false) {
    if (!window.Friday?.api) return server;
    try { server = await (await window.Friday.api(`/api/hoeren${neu ? "?neu=1" : ""}`)).json(); } catch { /* später */ }
    zeigeInfo();
    return server;
  }

  // v2.7.0 Mikrofon-Empfindlichkeit (Stufe 1–5 aus app.js, Standard 4): ab wann zählt ein Ton als Stimme,
  // wie stark wird die Aufnahme für Whisper verstärkt, wie lange darf eine Sprechpause sein.
  const PROFILE = [null,
    { min: 0.016, faktor: 2.2, verstaerkung: 1, pauseMs: 1100 }, // Gering
    { min: 0.012, faktor: 1.8, verstaerkung: 1, pauseMs: 1200 }, // Normal (wie früher)
    { min: 0.008, faktor: 1.55, verstaerkung: 1.6, pauseMs: 1400 }, // Erhöht
    { min: 0.005, faktor: 1.4, verstaerkung: 2.2, pauseMs: 1600 }, // Hoch (Standard)
    { min: 0.003, faktor: 1.25, verstaerkung: 3, pauseMs: 1900 }, // Maximal
  ];
  function profil() {
    let st = 4;
    try { st = window.Friday?.mikroStufe?.() || 4; } catch { /* Standard */ }
    return { stufe: st, ...PROFILE[Math.min(5, Math.max(1, st))] };
  }

  function mimeWahl() {
    for (const t of ["audio/webm;codecs=opus", "audio/mp4", "audio/webm", "audio/ogg;codecs=opus"]) {
      try { if (MediaRecorder.isTypeSupported?.(t)) return t; } catch { /* weiter */ }
    }
    return "";
  }

  /**
   * Nimmt auf, bis du still bist (1,2 s Pause nach dem Sprechen), höchstens maxMs.
   * Ergebnis: { text } oder { error } oder { text: "", leer: true }.
   */
  async function aufnehmen({ maxMs = 9000, wartenMs = 6000, onPegel } = {}) {
    if (aufnahme) aufnahme.abbrechen();
    if (!kannAufnehmen) return { error: "Dieses Gerät kann keine Aufnahme machen." };
    window.Friday.mikroBelegt = true;
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
    } catch (err) {
      window.Friday.mikroBelegt = false;
      return { error: /denied|notallowed|permission/i.test(`${err?.name} ${err?.message}`) ? "Ich darf das Mikrofon nicht benutzen. Erlaube es in den Browser-Einstellungen." : `Mikrofon nicht verfügbar (${err?.message || err}).` };
    }
    const pr = profil();

    // Stille-Erkennung über die Lautstärke (gemessen vor der Verstärkung)
    let ctx = null, analyser = null, puffer = null, aufnahmeStrom = stream;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state === "suspended") await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 300))]);
      if (ctx.state === "running") {
        analyser = ctx.createAnalyser();
        analyser.fftSize = 1024;
        const quelle = ctx.createMediaStreamSource(stream);
        quelle.connect(analyser);
        puffer = new Float32Array(analyser.fftSize);
        // v2.7.0: leise Stimme für Whisper lauter machen (Begrenzer verhindert Übersteuern).
        if (pr.verstaerkung > 1 && ctx.createMediaStreamDestination) {
          try {
            const gain = ctx.createGain();
            gain.gain.value = pr.verstaerkung;
            const begrenzer = ctx.createDynamicsCompressor();
            begrenzer.threshold.value = -6; begrenzer.knee.value = 6; begrenzer.ratio.value = 12;
            begrenzer.attack.value = 0.003; begrenzer.release.value = 0.15;
            const ziel = ctx.createMediaStreamDestination();
            quelle.connect(gain); gain.connect(begrenzer); begrenzer.connect(ziel);
            if (ziel.stream?.getAudioTracks?.().length) aufnahmeStrom = ziel.stream;
          } catch { aufnahmeStrom = stream; }
        }
      }
    } catch { analyser = null; }

    const typ = mimeWahl();
    let rec;
    try { rec = new MediaRecorder(aufnahmeStrom, typ ? { mimeType: typ, audioBitsPerSecond: 64000 } : undefined); } catch { rec = null; }
    if (!rec && aufnahmeStrom !== stream) { aufnahmeStrom = stream; rec = new MediaRecorder(stream, typ ? { mimeType: typ, audioBitsPerSecond: 64000 } : undefined); }
    if (!rec) { stream.getTracks().forEach((t) => t.stop()); try { ctx?.close(); } catch { /* egal */ } window.Friday.mikroBelegt = false; return { error: "Aufnahme auf diesem Gerät nicht möglich." }; }
    const teile = [];
    rec.ondataavailable = (e) => { if (e.data?.size) teile.push(e.data); };

    let abgebrochen = false;
    const fertig = new Promise((ok) => { rec.onstop = ok; });
    const start = Date.now();
    let gesprochen = false, letzteStimme = 0, grund = 0.008, timer = null;
    const ende = () => { clearInterval(timer); if (rec.state !== "inactive") try { rec.stop(); } catch { /* egal */ } };
    aufnahme = { stopp: ende, abbrechen: () => { abgebrochen = true; ende(); } };
    rec.start(250);
    document.body.classList.add("whisper-hoert");
    timer = setInterval(() => {
      const jetzt = Date.now();
      if (analyser) {
        analyser.getFloatTimeDomainData(puffer);
        let s = 0;
        for (let i = 0; i < puffer.length; i++) s += puffer[i] * puffer[i];
        const rms = Math.sqrt(s / puffer.length);
        if (jetzt - start < 400) grund = Math.max(grund, rms * 1.6); // Grundrauschen der ersten Zehntelsekunden
        const schwelle = Math.max(pr.min, grund * pr.faktor);
        onPegel?.(Math.min(1, rms / (schwelle * 3)));
        if (rms > schwelle) { if (!gesprochen && jetzt - start > 150) gesprochen = true; letzteStimme = jetzt; }
        if (!gesprochen && jetzt - start > wartenMs) { abgebrochen = "still"; ende(); }
        if (gesprochen && jetzt - letzteStimme > pr.pauseMs) ende();
      } else if (jetzt - start > Math.min(maxMs, 6500)) ende(); // ohne Pegel: feste Zeit
      if (jetzt - start > maxMs) ende();
    }, 80);

    await fertig;
    stream.getTracks().forEach((t) => t.stop());
    try { ctx?.close(); } catch { /* egal */ }
    document.body.classList.remove("whisper-hoert");
    aufnahme = null;
    window.Friday.mikroBelegt = false;
    if (abgebrochen === "still") return { text: "", leer: true };
    if (abgebrochen) return { text: "", abgebrochen: true };
    const blob = new Blob(teile, { type: (rec.mimeType || typ || "audio/webm").split(";")[0] });
    if (blob.size < 1200) return { text: "", leer: true };
    try {
      const r = await window.Friday.api("/api/hoeren", { method: "POST", body: blob, headers: { "Content-Type": blob.type || "audio/webm" } });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || d.error) { if (r.status === 503) { gesperrtBis = Date.now() + 5 * 60 * 1000; status(true); } return { error: d.error || `Whisper-Fehler ${r.status}` }; }
      window.FridayDiag?.schritt?.(`Whisper (${d.modell || "?"}, ${Math.round((d.dauer_ms || 0) / 100) / 10} s): „${String(d.text || "").slice(0, 80)}“`);
      return { text: d.text || "", leer: !d.text };
    } catch (err) {
      return { error: `Mac nicht erreichbar (${err?.message || err}).` };
    }
  }

  // ---------- Einstellungen ----------
  const $ = (id) => document.getElementById(id);
  function zeigeInfo() {
    const info = $("set-hoeren-info");
    if (!info) return;
    const teile = [];
    if (server.bereit === false) teile.push(`⚠ ${server.grund || "Whisper ist am Mac nicht bereit."}`);
    else if (server.bereit) teile.push(`✓ Whisper ist bereit${server.geladen ? " und geladen" : ""}${server.letzte_dauer_ms ? `, zuletzt ${Math.round(server.letzte_dauer_ms / 100) / 10} s` : ""}.`);
    if (!kannAufnehmen) teile.push("Dieses Gerät kann keine Aufnahmen machen.");
    if (window.FridayWhisperOhr?.aktiv?.()) teile.push("Auf diesem iPhone hört Whisper auch auf das Weckwort „Friday“ (v3.6.0) – Safaris Spracherkennung wird nicht gebraucht. Einmal nach dem Öffnen irgendwo tippen, dann „Friday, …“ sagen.");
    else teile.push(hatGeraetOhr ? "Das Weckwort „Friday“ hört weiter das Gerät. Mit Whisper nimmt Friday danach deinen Befehl auf (nach „Friday“ allein, nach einem Tipp auf den Kopf, bei Rückfragen)." : "Dieses Gerät hat keine eigene Spracherkennung: Tipp auf Fridays Kopf und sprich, Whisper versteht dich.");
    info.textContent = teile.join(" ");
    const m = $("set-hoeren-modell");
    if (m && server.modell && document.activeElement !== m) m.value = server.modell;
  }
  function einstellungen() {
    const sel = $("set-hoeren");
    if (!sel || sel.dataset.fertig) return;
    sel.dataset.fertig = "1";
    sel.value = modus();
    sel.addEventListener("change", () => {
      schreib(KEY, sel.value);
      gesperrtBis = 0;
      if (sel.value !== "geraet") window.Friday?.api?.("/api/hoeren/vorwaermen", { method: "POST", body: "{}" }).then((r) => r.json()).then((d) => { server = d; zeigeInfo(); }).catch(() => {});
    });
    $("set-hoeren-modell")?.addEventListener("change", async (e) => {
      try { server = await (await window.Friday.api("/api/hoeren/modell", { method: "POST", body: JSON.stringify({ modell: e.target.value }) })).json(); zeigeInfo(); } catch { /* egal */ }
    });
    $("set-hoeren-test")?.addEventListener("click", async (e) => {
      const b = e.currentTarget;
      const alt = b.textContent;
      b.disabled = true;
      b.textContent = "🔴 Sprich jetzt …";
      const r = await aufnehmen({ maxMs: 7000, wartenMs: 5000 });
      b.disabled = false;
      b.textContent = alt;
      const info = $("set-hoeren-info");
      if (info) info.textContent = r.error ? `⚠ ${r.error}` : r.text ? `✓ Verstanden: „${r.text}“` : "Ich habe nichts gehört. Sprich näher am Mikrofon oder stell oben bei „Zuhören“ die Mikrofon-Empfindlichkeit höher.";
    });
    status();
  }

  // v2.7.0 Pegel-Test: zeigt 6 Sekunden lang, wie laut das Mikrofon dich hört (Strich = ab hier zählt es als Stimme).
  let pegelLaeuft = false;
  async function pegelTest() {
    const knopf = $("set-mikro-test"), balken = $("mikro-pegel"), info = $("set-mikro-info");
    if (pegelLaeuft || !balken) return;
    if (!navigator.mediaDevices?.getUserMedia) { if (info) info.textContent = "Dieses Gerät erlaubt keinen Mikrofon-Test."; return; }
    pegelLaeuft = true;
    const alt = knopf?.textContent;
    if (knopf) { knopf.disabled = true; knopf.textContent = "🔴 Sprich leise …"; }
    // Das Weckwort-Mikrofon kurz pausieren (iPhone kann nur ein Mikrofon gleichzeitig).
    try { window.Friday?.wakePause?.(); } catch { /* egal */ }
    window.Friday.mikroBelegt = true;
    let stream = null, ctx = null, maxStimme = 0, ueber = 0;
    const pr = profil();
    try {
      if (/iPhone|iPad|iPod/i.test(navigator.userAgent)) await new Promise((r) => setTimeout(r, 450));
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state === "suspended") await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 300))]);
      const an = ctx.createAnalyser();
      an.fftSize = 1024;
      ctx.createMediaStreamSource(stream).connect(an);
      const buf = new Float32Array(an.fftSize);
      const fuell = balken.querySelector(".mp-fuell"), strich = balken.querySelector(".mp-schwelle");
      balken.classList.add("an");
      const skala = (rms) => Math.min(1, Math.sqrt(rms / 0.12)); // Wurzel: leise Töne sichtbar
      let grund = 0.004;
      const start = Date.now();
      await new Promise((fertig) => {
        const t = setInterval(() => {
          an.getFloatTimeDomainData(buf);
          let q = 0;
          for (let i = 0; i < buf.length; i++) q += buf[i] * buf[i];
          const rms = Math.sqrt(q / buf.length);
          if (Date.now() - start < 400) grund = Math.max(grund, rms * 1.6);
          const schwelle = Math.max(pr.min, grund * pr.faktor);
          if (rms > schwelle) ueber++;
          maxStimme = Math.max(maxStimme, rms / schwelle);
          if (fuell) { fuell.style.width = `${skala(rms) * 100}%`; fuell.classList.toggle("stimme", rms > schwelle); }
          if (strich) strich.style.left = `${skala(schwelle) * 100}%`;
          if (Date.now() - start > 6000) { clearInterval(t); fertig(); }
        }, 60);
      });
      if (info) {
        info.textContent = ueber > 6
          ? (maxStimme > 4 ? "✓ Friday hört dich sehr gut. Du kannst ruhig leiser sprechen." : "✓ Friday hört dich. Ist es knapp, stell die Empfindlichkeit eine Stufe höher.")
          : "Kaum etwas gehört. Stell die Empfindlichkeit höher oder sprich näher am Mikrofon. Auf dem Mac: Systemeinstellungen → Ton → Eingang → Eingangslautstärke höher.";
      }
    } catch (err) {
      if (info) info.textContent = /denied|notallowed|permission/i.test(`${err?.name} ${err?.message}`) ? "Ich darf das Mikrofon nicht benutzen. Erlaube es in den Browser-Einstellungen." : `Mikrofon nicht verfügbar (${err?.message || err}).`;
    } finally {
      stream?.getTracks().forEach((t) => t.stop());
      try { ctx?.close(); } catch { /* egal */ }
      balken.classList.remove("an");
      window.Friday.mikroBelegt = false;
      try { window.Friday?.wakeWeiter?.(); } catch { /* egal */ }
      if (knopf) { knopf.disabled = false; knopf.textContent = alt; }
      pegelLaeuft = false;
    }
  }
  document.addEventListener("click", (e) => { if (e.target.closest?.("#set-mikro-test")) pegelTest(); });

  const style = document.createElement("style");
  style.textContent = `
body.whisper-hoert .reactor { filter: drop-shadow(0 0 22px color-mix(in srgb, var(--cyan) 70%, transparent)); }
body.whisper-hoert #state::after { content: " ● REC"; color: #ff5a4a; font-size: 11px; letter-spacing: .12em; animation: wh-blink 1s steps(2) infinite; }
@keyframes wh-blink { 50% { opacity: .2; } }`;
  document.head.appendChild(style);

  // Warten bis angemeldet, dann einmal den Stand holen; Whisper vorwärmen, wenn es genutzt wird.
  let n = 0;
  const warte = setInterval(() => {
    if (!window.Friday?.api && ++n < 120) return;
    clearInterval(warte);
    einstellungen();
    status().then(() => { if (soll() || modus() === "whisper") window.Friday?.api?.("/api/hoeren/vorwaermen", { method: "POST", body: "{}" }).catch(() => {}); });
  }, 500);
  document.addEventListener("click", (e) => { if (e.target.closest?.("[data-target='settings-open'], #settings-btn, .set-g-head, .set-tab")) einstellungen(); }, true);

  window.FridayHoeren = {
    soll,
    aufnehmen,
    nimmtAuf: () => Boolean(aufnahme),
    fertig: () => aufnahme?.stopp(),
    abbrechen: () => aufnahme?.abbrechen(),
    status,
    profil,
    pegelTest,
  };
})();
