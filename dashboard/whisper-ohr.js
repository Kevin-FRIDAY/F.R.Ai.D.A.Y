// Whisper-Dauerohr fürs iPhone (v3.4.0).
// Kevin: „egal wie oft ich Friday sage – nichts“. Das Mikrofon lieferte Ton (Pegel-Test bewegte sich), aber die
// Spracherkennung von Safari in der Home-Bildschirm-App lieferte keinen Text. Darum hört Friday auf dem iPhone
// jetzt selbst zu: Sie misst die Lautstärke, schneidet jeden gesprochenen Satz heraus (mit einem kleinen Vorlauf,
// damit „Fri…“ nicht fehlt) und lässt ihn auf dem Mac von Whisper aufschreiben. Steht „Friday“ darin, führt sie
// den Befehl aus. Safaris eigene Spracherkennung wird dafür nicht mehr gebraucht.
// • Nur iPhone/iPad, nur wenn Whisper auf dem Mac bereit ist (sonst bleibt alles wie bisher).
// • Während Friday spricht, ist das Mikrofon aus (sonst hört sie sich selbst / iOS macht die Stimme leise).
// • Einstellung friday_ohr: "auto" (Standard) | "safari" (alte Spracherkennung erzwingen).
//
// v8.9.0 Hintergrund-Ohr am Mac: Kevin: „Friday reagiert nicht, wenn ich in einem anderen Tab bin.“
// Safaris Spracherkennung ist im verdeckten Tab unzuverlässig, und ein Mikrofon darf dort nicht NEU starten
// (der Browser wartet, bis der Tab wieder vorne ist). Darum hält Friday am Mac das Mikrofon schon offen,
// solange sie vorne ist, wertet es aber nur aus, wenn ihr Tab verdeckt ist – über Whisper auf dem Mac.
// Ist sie wieder vorne, übernimmt Safaris Spracherkennung wie gewohnt. Ohne Whisper lässt Friday Safaris
// Erkennung im Hintergrund einfach weiterlaufen (klappt, solange Safari sie nicht beendet).
// • Einstellung friday_hintergrund_ohr: "1" (Standard) | "0" (Einstellungen → Stimme & Hören).
(() => {
  "use strict";
  const IOS = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const kann = Boolean(navigator.mediaDevices?.getUserMedia && (window.AudioContext || window.webkitAudioContext));
  const lies = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  const F = () => window.Friday || {};
  const diag = (t, s) => { try { window.FridayDiag?.schritt?.(t, s); } catch { /* egal */ } };
  const live = (t, a) => { try { F().ohrLive?.(t, a); } catch { /* egal */ } };

  let whisperBereit = null; // null = unbekannt
  let ctx = null, stream = null, quelle = null, proz = null;
  let laeuft = false, startet = false, brauchtTipp = false, fehler = "";
  let pausiert = false; // während Friday spricht
  const ZIEL = 16000;

  const gewolltIOS = () => IOS && kann && lies("friday_ohr") !== "safari" && whisperBereit === true;
  // v8.9.0: Mac/PC – Mikrofon bereithalten, damit Friday auch im anderen Tab hört.
  const hinten = () => document.visibilityState === "hidden";
  const bereitHalten = () => !IOS && kann && whisperBereit === true && !["0", "aus"].includes(lies("friday_hintergrund_ohr"));
  const hintergrund = () => bereitHalten() && laeuft && hinten();
  const gewollt = () => gewolltIOS() || hintergrund();
  let ruheBis = 0; // Mac: kurz nach Fridays Stimme noch nicht wieder auswerten (Echo)

  // ---------- Aufnahme-Puffer + Sprach-Erkennung (Lautstärke) ----------
  let vorlauf = [];      // letzte ~0,5 s (Float32Array, 16 kHz)
  let satz = null;       // laufender Satz: { teile: [], start, letzteStimme }
  let grund = 0.006;     // Grundrauschen (passt sich an)
  let unterwegs = 0;     // Anfragen an Whisper gleichzeitig
  let befehlBis = 0;     // nach „Friday“ allein: nächster Satz zählt als Befehl
  const profil = () => { try { return window.FridayHoeren?.profil?.() || { min: 0.005, faktor: 1.4, pauseMs: 1600 }; } catch { return { min: 0.005, faktor: 1.4, pauseMs: 1600 }; } };

  function runter(eingang, rate) {
    const faktor = rate / ZIEL;
    const n = Math.floor(eingang.length / faktor);
    const aus = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const a = Math.floor(i * faktor), b = Math.min(eingang.length, Math.floor((i + 1) * faktor));
      let s = 0; for (let k = a; k < b; k++) s += eingang[k];
      aus[i] = s / Math.max(1, b - a);
    }
    return aus;
  }

  function verarbeite(daten) {
    melden(); // v18.3.0: läuft auch im verdeckten Tab (Zeitgeber werden dort gebremst, der Ton nicht)
    // v17.2.0: Klatsch-Melder hört mit (auch wenn Whisper gerade nicht auswertet, z. B. Mac mit Friday vorne).
    try { window.FridayKlatschen?.fuettern?.(daten, ctx.sampleRate); } catch { /* egal */ }
    if (pausiert) return;
    const block = runter(daten, ctx.sampleRate);
    let q = 0; for (let i = 0; i < block.length; i++) q += block[i] * block[i];
    const rms = Math.sqrt(q / Math.max(1, block.length));
    const pr = profil();
    const schwelle = Math.max(pr.min * 1.6, grund * Math.max(1.8, pr.faktor + 0.4));
    const jetzt = Date.now();
    if (!satz) {
      grund = grund * 0.97 + Math.min(rms, 0.05) * 0.03; // Rauschen langsam mitlernen
      vorlauf.push(block);
      while (vorlauf.length > 7) vorlauf.shift(); // ~0,5 s
      if (rms > schwelle) {
        satz = { teile: vorlauf.slice(), start: jetzt, letzteStimme: jetzt, stimmBloecke: 1 };
        // v11.4.0: Hört Friday nach ihrer Antwort weiter zu, bleibt das Fenster offen, bis Whisper fertig ist.
        try { F().folgeVerlaengern?.(); } catch { /* egal */ }
      }
      return;
    }
    satz.teile.push(block);
    if (rms > schwelle) { satz.letzteStimme = jetzt; satz.stimmBloecke++; }
    const dauer = jetzt - satz.start;
    if (jetzt - satz.letzteStimme > Math.max(900, pr.pauseMs - 300) || dauer > 9000) {
      const fertig = satz; satz = null; vorlauf = [];
      if (fertig.stimmBloecke >= 4 && dauer >= 500) schicke(fertig.teile);
    }
  }

  function wav(teile) {
    const n = teile.reduce((s, t) => s + t.length, 0);
    const buf = new ArrayBuffer(44 + n * 2);
    const v = new DataView(buf);
    const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    str(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); str(8, "WAVE"); str(12, "fmt ");
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, ZIEL, true); v.setUint32(28, ZIEL * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    str(36, "data"); v.setUint32(40, n * 2, true);
    // leise Stimme anheben (wie hoeren.js), Begrenzung auf ±1
    let max = 0; for (const t of teile) for (let i = 0; i < t.length; i++) max = Math.max(max, Math.abs(t[i]));
    const g = max > 0 ? Math.min(6, 0.8 / max) : 1;
    let o = 44;
    for (const t of teile) for (let i = 0; i < t.length; i++) { const s = Math.max(-1, Math.min(1, t[i] * g)); v.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true); o += 2; }
    return new Blob([buf], { type: "audio/wav" });
  }

  let letzter = null; // v17.0.0: letzter gehörter Satz (nur im Speicher) – für die Stimm-Erkennung
  async function schicke(teile) {
    if (unterwegs >= 2) return; // nicht stauen (z. B. laute S-Bahn)
    letzter = { teile, zeit: Date.now() };
    unterwegs++;
    live("👂 …");
    try {
      const r = await F().api("/api/hoeren", { method: "POST", body: wav(teile), headers: { "Content-Type": "audio/wav" } });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || d.error) { diag(`Whisper-Fehler: ${d.error || r.status}`, "bad"); live(`⚠ Whisper: ${String(d.error || r.status).slice(0, 50)}`, "bad"); return; }
      const text = String(d.text || "").trim();
      if (!text) return;
      verstanden(text);
    } catch (e) {
      live("⚠ Mac nicht erreichbar", "bad");
    } finally { unterwegs--; }
  }

  function verstanden(text) {
    const f = F();
    const m = f.weckwort?.(text);
    // v11.4.0: Hört Friday nach ihrer Antwort weiter zu (Gesprächsmodus), zählt der Satz auch ohne „Friday“.
    if (!m && Date.now() > befehlBis && f.ohrZustand?.().modus === "befehl" && f.folgeSatz?.(text)) {
      live("👂 " + text.slice(0, 60), "wort");
      return;
    }
    if (!m && Date.now() > befehlBis) {
      const w = text.split(/\s+/);
      if (/\p{L}{2,}/u.test(text)) window.FridayKlatschen?.sprache?.(); // v17.9.1: Sprache im Raum → Klatschen zählt nicht
      diag(`Whisper hörte ohne „Friday“: „${w.slice(0, 3).join(" ")}${w.length > 3 ? " …" : ""}“`);
      live("👂 " + w.slice(0, 6).join(" ") + (w.length > 6 ? " …" : ""));
      return;
    }
    let befehl = (m ? text.slice(m.ende) : text).replace(/^[\s,.!?]+/, "").replace(/[.!?]+$/, "").trim();
    // v14.9.0: „Start Friday“ / „Starte Friday Vision“ – das Wort vor „Friday“ gehört zum Befehl.
    const vorne = m && f.startVorWeckwort?.(text.slice(0, m.index), befehl);
    if (vorne) befehl = vorne;
    live("👂 " + text.slice(0, 60), "wort");
    diag(`Gehört (Whisper): „${text.slice(0, 80)}“`);
    if (befehl.length < 2) {
      befehlBis = Date.now() + 9000;
      f.say?.(["Ja, Boss?", "Ja?", "Ich höre."][Math.floor(Math.random() * 3)], { hinweis: false });
      return;
    }
    befehlBis = 0;
    f.sprachBefehl?.(befehl);
  }

  // ---------- Mikrofon an / aus ----------
  async function mikroAn() {
    if (stream || startet) return;
    if (!IOS && hinten()) return; // im verdeckten Tab startet kein Mikrofon (der Browser wartet sonst ewig)
    startet = true;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
      if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state !== "running") await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 600))]);
      if (ctx.state !== "running") throw Object.assign(new Error("Ton braucht einen Tipp"), { tipp: true });
      quelle = ctx.createMediaStreamSource(stream);
      proz = ctx.createScriptProcessor(4096, 1, 1);
      proz.onaudioprocess = (e) => { try { verarbeite(e.inputBuffer.getChannelData(0)); } catch { /* egal */ } };
      const stumm = ctx.createGain(); stumm.gain.value = 0;
      quelle.connect(proz); proz.connect(stumm); stumm.connect(ctx.destination);
      laeuft = true; brauchtTipp = false; fehler = "";
      // Beendet der Browser das Mikrofon (z. B. anderes Programm, Rechte entzogen): sauber aufräumen,
      // dann übernimmt wieder Safaris Spracherkennung.
      stream.getAudioTracks().forEach((t) => { t.onended = () => { mikroAus(); diag("Hintergrund-Ohr: Mikrofon wurde beendet", "warn"); try { F().wakeWeiter?.(); } catch { /* egal */ } }; });
      if (IOS) diag("Whisper-Ohr an: warte auf „Friday“", "ok");
      else { pausiert = !hinten(); diag("Hintergrund-Ohr bereit: Friday hört auch im anderen Tab", "ok"); }
    } catch (e) {
      mikroAus();
      laeuft = false;
      if (e?.tipp || /notallowed|denied|permission/i.test(`${e?.name} ${e?.message}`)) brauchtTipp = true;
      fehler = /notallowed|denied|permission/i.test(`${e?.name} ${e?.message}`) ? "Mikrofon nicht erlaubt" : String(e?.message || e);
      diag(`Whisper-Ohr startet nicht: ${fehler}`, "bad");
    } finally { startet = false; }
  }
  function mikroAus() {
    try { proz && (proz.onaudioprocess = null); proz?.disconnect(); quelle?.disconnect(); } catch { /* egal */ }
    proz = quelle = null;
    stream?.getTracks().forEach((t) => t.stop());
    stream = null; satz = null; vorlauf = [];
    laeuft = false;
  }

  // v8.9.0 Mac: Mikrofon bleibt offen (im verdeckten Tab darf es nicht neu starten). Ausgewertet wird nur,
  // wenn Friday verdeckt ist und gerade nicht selbst spricht.
  function macTakt() {
    if (!bereitHalten()) { if (stream) mikroAus(); pausiert = false; return; }
    if (!stream && !startet && !brauchtTipp && !hinten()) mikroAn();
    const z = F().ohrZustand?.() || {};
    const jetzt = Date.now();
    if (!hinten() || z.speaking || F().mikroBelegt) {
      if (!pausiert) { satz = null; vorlauf = []; }
      pausiert = true;
      if (hinten()) ruheBis = jetzt + 700; // nach Fridays Stimme kurz warten
      return;
    }
    if (pausiert && jetzt >= ruheBis) pausiert = false;
  }
  document.addEventListener("visibilitychange", () => {
    if (IOS || !bereitHalten()) return;
    ruheBis = 0;
    macTakt();
    if (hinten() && laeuft) { diag("Anderer Tab: Hintergrund-Ohr hört auf „Friday“", "ok"); live("👂 Ich höre auch im anderen Tab"); }
  });

  // Während Friday spricht: Mikrofon ganz aus (iOS macht sonst die Stimme leise oder sie hört sich selbst).
  setInterval(() => {
    if (!IOS) { macTakt(); return; }
    if (!gewollt()) { if (stream) mikroAus(); return; }
    const z = F().ohrZustand?.() || {};
    const spricht = !!z.speaking || !!F().mikroBelegt || document.visibilityState === "hidden";
    if (spricht && stream) { pausiert = true; mikroAus(); return; }
    if (!spricht && pausiert) { pausiert = false; setTimeout(() => { if (!stream && gewollt()) mikroAn(); }, 400); return; }
    if (!spricht && !stream && !startet && !brauchtTipp && ctx) mikroAn();
  }, 250);

  // Erster Tipp (Geste): Ton-Motor freischalten und Mikrofon an.
  function tipp() {
    if (!gewolltIOS() && !bereitHalten()) return;
    try { if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)(); ctx.resume?.(); } catch { /* egal */ }
    brauchtTipp = false;
    if (!stream) mikroAn();
  }
  document.addEventListener("touchend", tipp, true);
  document.addEventListener("click", tipp, true);

  // Ist Whisper auf dem Mac bereit? (einmal beim Start, dann alle 10 Minuten)
  async function pruefen() {
    if (!kann) return;
    try {
      if (!F().api) return;
      const d = await (await F().api("/api/hoeren")).json();
      const vorher = whisperBereit;
      whisperBereit = d.bereit === true;
      if (!IOS) {
        if (whisperBereit && vorher !== true) { diag("Mac: Hintergrund-Ohr über Whisper bereit (hört auch im anderen Tab)", "ok"); macTakt(); }
        if (!whisperBereit && vorher === null) diag(`Hintergrund-Ohr: Whisper nicht bereit${d.grund ? " (" + d.grund + ")" : ""} – im anderen Tab hört Safaris Spracherkennung weiter, so gut Safari es zulässt`, "warn");
        return;
      }
      if (whisperBereit && vorher !== true) {
        diag("iPhone hört jetzt über Whisper auf dem Mac (Safari-Spracherkennung aus)", "ok");
        try { F().wakePause?.(); } catch { /* egal */ }
        F().api("/api/hoeren/vorwaermen", { method: "POST", body: "{}" }).catch(() => {});
      }
      if (!whisperBereit && vorher === null) diag(`Whisper auf dem Mac nicht bereit${d.grund ? ": " + d.grund : ""} – iPhone nutzt Safari-Spracherkennung`, "warn");
    } catch { /* später nochmal */ }
  }
  let n = 0;
  const warte = setInterval(() => { if (F().api || ++n > 60) { clearInterval(warte); pruefen(); } }, 300);
  setInterval(pruefen, 10 * 60 * 1000);

  // v18.3.0 Mac-Ohr ohne Browser: Friday auf dem Mac hört auch selbst übers Mac-Mikrofon (server/src/mac-ohr.js).
  // Damit sie nicht doppelt hört, sagt dieses Friday am Mac alle paar Sekunden, ob es gerade selbst zuhört.
  // Hört es selbst (vorne mit Weckwort-Ohr, oder im anderen Tab mit dem Hintergrund-Ohr), pausiert das Mac-Ohr.
  // Ist Zuhören hier ausgeschaltet, bleibt das Mac-Ohr auch still. iPhone meldet nichts (anderes Mikrofon).
  let gemeldet = 0;
  function melden(sofort = false) {
    if (IOS) return;
    const jetzt = Date.now();
    if (!sofort && jetzt - gemeldet < 4000) return;
    if (!F().api || !lies("friday_token")) return;
    gemeldet = jetzt;
    const zst = F().ohrZustand?.() || {};
    const hoert = hinten() ? hintergrund() : Boolean(zst.laeuft || zst.speaking || zst.busy || F().mikroBelegt);
    const stumm = document.getElementById("wake-toggle")?.checked === false;
    F().api("/api/mac-ohr/puls", { method: "POST", body: JSON.stringify({ hoert, stumm }) }).catch(() => {});
  }
  if (!IOS) {
    setInterval(() => melden(), 4000);
    document.addEventListener("visibilitychange", () => setTimeout(() => melden(true), 300));
  }

  window.FridayWhisperOhr = Object.freeze({
    aktiv: () => gewollt(),
    hintergrund: () => hintergrund(),
    bereit: () => bereitHalten() && laeuft,
    laeuft: () => laeuft || pausiert,
    brauchtTipp: () => gewolltIOS() && (brauchtTipp || (!laeuft && !pausiert && !startet)),
    fehler: () => fehler,
    letzterSatz: () => letzter,
  });
})();
