// Foto per Sprache (v11.3.0): „Friday, mach ein Foto von mir und meiner Frau“.
// Kamera geht auf (Mac-Webcam oder iPhone vorne/hinten), Friday sagt „Lächeln!“, großer Countdown mit Piepen,
// Blitz + Auslöser-Klick, das saubere Foto (ohne Erkennungs-Rahmen) geht ins Archiv (~/Friday-Archiv/Fotos/Jahr/Monat).
// Danach: Vorschau mit „Nochmal“, „Teilen“ und „Fertig“. Zum Anlass (z. B. Weihnachten) kommt ein Schriftzug aufs Foto.
// Die Erkennung des Satzes ist dieselbe wie in server/src/fotograf.js (dort auch die Tests).
(() => {
  const say = (t) => { try { return window.Friday?.say?.(t) || Promise.resolve(); } catch { return Promise.resolve(); } };
  const api = (pfad, opt) => window.Friday.api(pfad, opt);
  const warte = (ms) => new Promise((r) => setTimeout(r, ms));

  // ---------- Satz erkennen (wie server/src/fotograf.js) ----------
  const ZAHLEN = { eins: 1, einer: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, fuenf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, fünfzehn: 15, fuenfzehn: 15, zwanzig: 20, dreißig: 30, dreissig: 30 };
  const norm = (t) => String(t || "").toLowerCase().replace(/['’´`]/g, "").replace(/[„“”"!?¿¡;.,:]/g, " ").replace(/\s+/g, " ").trim()
    .replace(/^(hey |hallo |hi |ok |okay )?(friday|freitag|fraiday)( |$)/, "").trim();
  const FOTO_WORT = "(?:foto|fotos|photo|selfie|selfies|gruppenfoto|weihnachtsfoto|familienfoto|paerchenfoto|pärchenfoto|erinnerungsfoto|beweisfoto|portrait|porträt|portraet)";
  const MACHEN = "(?:mach|mache|machst|macht|schieß|schiess|schieße|schiesse|knips|knipse|knipst|nimm|nehm|aufnehmen|nimmst)";
  const RE_FOTO = new RegExp(`(?:^|\\s)${MACHEN}(?=\\s|$).{0,60}\\b${FOTO_WORT}\\b|\\b${FOTO_WORT}\\b.{0,60}\\b(?:machen|machst|macht|mache|schießen|schiessen|knipsen|knipst|aufnehmen)(?=\\s|$)`);
  const RE_FOTOGRAFIEREN = /\bfotografier(?:e|st|en)?\b/;
  const RE_BILD = new RegExp(`(?:^|\\s)${MACHEN}(?=\\s|$).{0,40}\\bbild\\b.{0,20}\\bvon (?:uns|mir|meiner|meinem|meinen|dem hier|das hier)\\b`);
  const RE_SELBSTAUSLOESER = /\bselbstauslöser\b|\bselbstausloeser\b/;
  const NICHT = /\b(?:bildschirm\w*|screenshot\w*|archiv\w*|album|alben|fotostudio|foto-studio|studio|zeig\w*|such\w*|finde?|generier\w*|erstell\w*|zeichne\w*|male?\s+mir|lösch\w*|loesch\w*|teile?|schick\w*|sende?|telegram|wikipedia|internet|google)\b/;
  const RE_NOCHMAL = /^(?:noch ?mal|nochmal bitte|noch eins|noch eines|noch ein foto|noch ein bild|wiederholen|nochmal machen)$/;
  const RE_FERTIG = /^(?:fertig|danke|passt|super|schön|schoen|perfekt|gut so|schließen|schliessen|zu|ok|okay)$/;

  function erkenne(text) {
    const t = norm(text);
    if (!t || t.length > 160 || NICHT.test(t)) return null;
    if (!(RE_FOTO.test(t) || RE_FOTOGRAFIEREN.test(t) || RE_BILD.test(t) || RE_SELBSTAUSLOESER.test(t))) return null;
    const mehrere = /\b(?:uns|wir|beide|beiden|zusammen|frau|mann|freundin|freund|familie|kinder|kind|gruppenfoto|familienfoto|pärchenfoto|paerchenfoto|alle)\b/.test(t);
    let sekunden = mehrere ? 5 : 3;
    const s = t.match(/\bin (\d{1,2}|[a-zäöüß]+) sekunden?\b/) || t.match(/\b(\d{1,2}|[a-zäöüß]+) sekunden? (?:countdown|selbstauslöser|vorlauf|warten)\b/);
    if (s) { const n = /^\d+$/.test(s[1]) ? Number(s[1]) : ZAHLEN[s[1]]; if (Number.isFinite(n)) sekunden = n; }
    if (/\b(?:sofort|ohne countdown|ohne zählen|ohne zaehlen|direkt)\b/.test(t)) sekunden = 0;
    sekunden = Math.max(0, Math.min(30, Math.round(sekunden)));
    const kamera = /\b(?:rückkamera|rueckkamera|hintere kamera|hinteren kamera|kamera hinten|von dem|von der|von das|das hier|dem hier|davon)\b/.test(t) && !/\b(?:uns|mir|mich)\b/.test(t) ? "hinten" : "vorne";
    let anlass = "";
    if (/weihnacht|heiligabend|heilig abend|christkind/.test(t)) anlass = "weihnachten";
    else if (/silvester|neujahr|neues jahr/.test(t)) anlass = "silvester";
    else if (/ostern|oster/.test(t)) anlass = "ostern";
    else if (/geburtstag/.test(t)) anlass = "geburtstag";
    return { sekunden, kamera, anlass, mehrere };
  }

  const SCHRIFT = {
    weihnachten: (d) => `🎄 Frohe Weihnachten · ${d.toLocaleDateString("de-DE")}`,
    silvester: (d) => `🎆 Frohes neues Jahr ${d.getMonth() === 11 ? d.getFullYear() + 1 : d.getFullYear()}`,
    ostern: (d) => `🐣 Frohe Ostern · ${d.toLocaleDateString("de-DE")}`,
    geburtstag: (d) => `🎂 Alles Gute zum Geburtstag · ${d.toLocaleDateString("de-DE")}`,
  };

  // ---------- Fenster ----------
  let box = null;
  function baueFenster() {
    if (box) return box;
    const css = document.createElement("style");
    css.textContent = `
#fotograf{position:fixed;inset:0;z-index:9996;background:#000;display:flex;align-items:center;justify-content:center;color:#fff;font-family:inherit}
#fotograf.hidden{display:none}
#fotograf video,#fotograf .fg-bild{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
#fotograf video.spiegel{transform:scaleX(-1)}
#fotograf .fg-bild{object-fit:contain;background:#000}
#fotograf .fg-zahl{position:relative;font-size:min(42vw,42vh);font-weight:800;line-height:1;color:#fff;text-shadow:0 0 40px var(--cyan,#ff8a1e),0 0 90px var(--cyan,#ff8a1e);pointer-events:none}
#fotograf .fg-zahl.puls{animation:fg-puls .9s ease-out}
@keyframes fg-puls{0%{transform:scale(1.35);opacity:0}25%{opacity:1}100%{transform:scale(.9);opacity:.85}}
#fotograf .fg-blitz{position:absolute;inset:0;background:#fff;opacity:0;pointer-events:none}
#fotograf .fg-blitz.an{animation:fg-blitz .5s ease-out}
@keyframes fg-blitz{0%{opacity:1}100%{opacity:0}}
#fotograf .fg-oben{position:absolute;top:max(14px,env(safe-area-inset-top));left:0;right:0;text-align:center;font-size:15px;letter-spacing:.18em;color:var(--cyan,#ff8a1e);text-shadow:0 0 12px rgba(0,0,0,.9)}
#fotograf .fg-hinweis{position:absolute;top:calc(max(14px,env(safe-area-inset-top)) + 30px);left:16px;right:16px;text-align:center;font-size:18px;text-shadow:0 1px 8px #000}
#fotograf .fg-leiste{position:absolute;bottom:max(20px,env(safe-area-inset-bottom));left:0;right:0;display:flex;gap:10px;justify-content:center;flex-wrap:wrap;padding:0 12px}
#fotograf .fg-leiste button{font:inherit;font-size:16px;padding:12px 20px;border-radius:999px;border:1px solid var(--cyan,#ff8a1e);background:rgba(10,10,12,.72);color:#fff;cursor:pointer;backdrop-filter:blur(6px)}
#fotograf .fg-leiste button.haupt{background:var(--cyan,#ff8a1e);color:#000;font-weight:700}
#fotograf .fg-leiste button.hidden{display:none}`;
    document.head.appendChild(css);
    box = document.createElement("section");
    box.id = "fotograf";
    box.className = "hidden";
    box.setAttribute("aria-label", "Foto machen");
    box.innerHTML = `<video playsinline autoplay muted></video><img class="fg-bild hidden" alt="Dein Foto">
      <div class="fg-oben">FRIDAY · FOTO</div><div class="fg-zahl"></div><div class="fg-blitz"></div>
      <p class="fg-hinweis"></p>
      <div class="fg-leiste">
        <button type="button" data-fg="nochmal" class="hidden">↻ Nochmal</button>
        <button type="button" data-fg="teilen" class="hidden">⤴ Teilen</button>
        <button type="button" data-fg="wechsel">⟲ Kamera</button>
        <button type="button" data-fg="jetzt">📸 Jetzt</button>
        <button type="button" data-fg="zu" class="haupt">✕ Abbrechen</button>
      </div>`;
    document.body.appendChild(box);
    box.addEventListener("click", (e) => {
      const b = e.target.closest("[data-fg]");
      if (!b) return;
      const was = b.dataset.fg;
      if (was === "zu") schliesse();
      else if (was === "nochmal") mache({ ...letzte, sekunden: Math.max(3, letzte?.sekunden ?? 3) }, { ansage: false });
      else if (was === "teilen") teile();
      else if (was === "jetzt") lauf.sofort = true;
      else if (was === "wechsel") wechsle();
    });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && offen()) schliesse(); });
    return box;
  }
  const q = (s) => baueFenster().querySelector(s);
  const offen = () => Boolean(box && !box.classList.contains("hidden"));
  const hinweis = (t) => { q(".fg-hinweis").textContent = t || ""; };
  const knopf = (name, an) => q(`[data-fg="${name}"]`).classList.toggle("hidden", !an);

  // ---------- Kamera ----------
  let stream = null, facing = "user", letzte = null, letztesFoto = null, schliesseTimer = 0;
  const lauf = { nr: 0, sofort: false };

  async function kameraAn(ziel) {
    const video = q("video");
    if (stream && ziel === facing) return true;
    stream?.getTracks().forEach((t) => t.stop());
    stream = null;
    facing = ziel;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
    } catch (err) {
      // Mac ohne Rückkamera: einfach irgendeine Kamera.
      try { stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false }); } catch { stream = null; }
      if (!stream) { hinweis(`Kein Zugriff auf die Kamera (${err?.name || "Fehler"}). Erlaube den Zugriff in den Browser-Einstellungen.`); return false; }
    }
    video.srcObject = stream;
    video.classList.toggle("spiegel", facing === "user");
    const t0 = Date.now();
    while (!video.videoWidth && Date.now() - t0 < 6000) await warte(100);
    if (!video.videoWidth) return false;
    await warte(500); // Belichtung
    return true;
  }
  function kameraAus() {
    stream?.getTracks().forEach((t) => t.stop());
    stream = null;
    q("video").srcObject = null;
  }
  async function wechsle() {
    if (!stream) return;
    await kameraAn(facing === "user" ? "environment" : "user");
  }

  // ---------- Klänge ----------
  let ac = null;
  function ton(freq = 880, dauer = 0.12, laut = 0.18) {
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      const o = ac.createOscillator(), g = ac.createGain();
      o.frequency.value = freq; o.type = "sine";
      g.gain.setValueAtTime(laut, ac.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dauer);
      o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + dauer);
    } catch { /* egal */ }
  }
  function ausloeser() {
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      const len = Math.floor(ac.sampleRate * 0.09), buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
      const src = ac.createBufferSource(), g = ac.createGain();
      src.buffer = buf; g.gain.value = 0.5; src.connect(g).connect(ac.destination); src.start();
    } catch { /* egal */ }
  }

  // ---------- Foto ----------
  function knipse(anlass) {
    const video = q("video");
    const c = document.createElement("canvas");
    c.width = video.videoWidth; c.height = video.videoHeight;
    const g = c.getContext("2d");
    // Selfie wie in der iPhone-Kamera-App: gespeichert seitenrichtig gespiegelt wie in der Vorschau.
    if (facing === "user") { g.translate(c.width, 0); g.scale(-1, 1); }
    g.drawImage(video, 0, 0, c.width, c.height);
    g.setTransform(1, 0, 0, 1, 0, 0);
    const text = SCHRIFT[anlass]?.(new Date());
    if (text) {
      const h = Math.round(c.height * 0.11);
      const grad = g.createLinearGradient(0, c.height - h * 1.6, 0, c.height);
      grad.addColorStop(0, "rgba(0,0,0,0)"); grad.addColorStop(1, "rgba(0,0,0,.65)");
      g.fillStyle = grad; g.fillRect(0, c.height - h * 1.6, c.width, h * 1.6);
      g.font = `600 ${Math.round(h * 0.48)}px system-ui, -apple-system, "Segoe UI", sans-serif`;
      g.textAlign = "center"; g.textBaseline = "middle";
      g.shadowColor = "rgba(255,170,60,.9)"; g.shadowBlur = h * 0.25;
      g.fillStyle = "#fff";
      g.fillText(text, c.width / 2, c.height - h * 0.62);
    }
    return c.toDataURL("image/jpeg", 0.92);
  }

  async function speichere(bild) {
    try {
      const r = await (await api("/api/archiv/foto", { method: "POST", body: JSON.stringify({ bild, quelle: "kamera" }) })).json();
      if (!r.ok) throw new Error(r.error || "Fehler");
      window.FridayArchiv?.refresh?.();
      return true;
    } catch {
      const a = document.createElement("a");
      a.href = bild;
      a.download = `friday-foto-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.jpg`;
      a.click();
      return false;
    }
  }

  async function teile() {
    if (!letztesFoto) return;
    try {
      const blob = await (await fetch(letztesFoto)).blob();
      const datei = new File([blob], "friday-foto.jpg", { type: "image/jpeg" });
      if (navigator.canShare?.({ files: [datei] })) await navigator.share({ files: [datei], title: "Foto von Friday" });
      else { const a = document.createElement("a"); a.href = letztesFoto; a.download = "friday-foto.jpg"; a.click(); }
    } catch { /* abgebrochen */ }
  }

  function schliesse() {
    lauf.nr++;
    clearTimeout(schliesseTimer);
    kameraAus();
    box?.classList.add("hidden");
  }

  /** Macht ein Foto: Kamera auf, Ansage, Countdown, Klick, Archiv, Vorschau. */
  async function mache(opt = {}, { ansage = true } = {}) {
    const f = { sekunden: 3, kamera: "vorne", anlass: "", ...opt };
    letzte = f;
    const nr = ++lauf.nr;
    lauf.sofort = false;
    clearTimeout(schliesseTimer);
    baueFenster();
    // Friday Vision teilt sich die Kamera nicht gut (iPhone): vorher zumachen.
    if (window.FridayVision?.offen) window.FridayVision.close?.();
    document.querySelectorAll("#menu-pop:not(.hidden)").forEach((m) => m.classList.add("hidden"));
    box.classList.remove("hidden");
    q(".fg-bild").classList.add("hidden");
    q("video").classList.remove("hidden");
    q(".fg-zahl").textContent = "";
    knopf("nochmal", false); knopf("teilen", false); knopf("wechsel", true); knopf("jetzt", true);
    q('[data-fg="zu"]').textContent = "✕ Abbrechen";
    hinweis("Kamera startet …");
    const ok = await kameraAn(f.kamera === "hinten" ? "environment" : "user");
    if (nr !== lauf.nr) return;
    if (!ok) { say("Ich komme gerade nicht an die Kamera. Erlaube den Kamera-Zugriff in den Einstellungen, dann probieren wir es nochmal."); return; }
    hinweis(f.sekunden ? `Foto in ${f.sekunden} Sekunden` : "");
    if (ansage) {
      const satz = f.mehrere ? "Okay! Rückt zusammen und lächelt." : "Okay, bitte lächeln!";
      // Nicht ewig auf die Stimme warten: das Zählen startet spätestens nach 3,5 Sekunden.
      await Promise.race([say(satz), warte(3500)]);
      if (nr !== lauf.nr) return;
    }
    if (f.sekunden) hinweis("Lächeln! 😊");
    for (let i = f.sekunden; i > 0; i--) {
      if (lauf.sofort) break;
      const z = q(".fg-zahl");
      z.textContent = String(i);
      z.classList.remove("puls"); void z.offsetWidth; z.classList.add("puls");
      ton(i === 1 ? 1320 : 880);
      for (let t = 0; t < 10 && !lauf.sofort; t++) { await warte(100); if (nr !== lauf.nr) return; }
    }
    q(".fg-zahl").textContent = "";
    hinweis("");
    const bild = knipse(f.anlass);
    ausloeser();
    const blitz = q(".fg-blitz");
    blitz.classList.remove("an"); void blitz.offsetWidth; blitz.classList.add("an");
    letztesFoto = bild;
    kameraAus();
    q("video").classList.add("hidden");
    const img = q(".fg-bild");
    img.src = bild; img.classList.remove("hidden");
    knopf("wechsel", false); knopf("jetzt", false); knopf("nochmal", true); knopf("teilen", true);
    q('[data-fg="zu"]').textContent = "✓ Fertig";
    const imArchiv = await speichere(bild);
    if (nr !== lauf.nr) return;
    hinweis(imArchiv ? "📸 Im Archiv gespeichert" : "Archiv nicht erreichbar, Foto wurde heruntergeladen.");
    say(imArchiv
      ? (f.anlass === "weihnachten" ? "Wunderschön! Das Foto ist im Archiv. Frohe Weihnachten euch beiden." : "Schönes Foto! Es ist im Archiv gespeichert. Sag nochmal, wenn ich noch eins machen soll.")
      : "Das Foto ist fertig, aber das Archiv war nicht erreichbar. Ich habe es heruntergeladen.");
    // Vorschau bleibt eine Weile stehen, dann geht das Fenster von selbst zu.
    schliesseTimer = setTimeout(() => { if (nr === lauf.nr) schliesse(); }, 45000);
  }

  // Sprachbefehl abfangen (app.js ruft das vor allem anderen auf). true = erledigt.
  function sprachBefehl(text) {
    const t = norm(text);
    if (offen() && letzte && RE_NOCHMAL.test(t)) { mache({ ...letzte, sekunden: Math.max(3, letzte.sekunden) }, { ansage: false }); return true; }
    if (offen() && RE_FERTIG.test(t)) { schliesse(); return true; }
    const f = erkenne(text);
    if (!f) return false;
    mache(f);
    return true;
  }

  // Aktion vom Server (Apple Watch, Claude-Werkzeug): „foto:<sek>:<vorne|hinten>:<anlass>“
  window.addEventListener("friday-aktionen", (e) => {
    const a = (e.detail?.actions || []).find((x) => typeof x === "string" && x.startsWith("foto:"));
    if (!a) return;
    const [, sek, kamera, anlass] = a.split(":");
    // Die Ansage („Bitte lächeln!“) kommt hier schon mit der Antwort vom Server, darum ohne eigene.
    mache({ sekunden: Number(sek) || 0, kamera: kamera === "hinten" ? "hinten" : "vorne", anlass: anlass || "", mehrere: Number(sek) >= 5 }, { ansage: false });
  });

  window.FridayFotograf = { erkenne, mache, sprachBefehl, schliesse, get offen() { return offen(); } };
})();
