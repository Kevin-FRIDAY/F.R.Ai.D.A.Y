// F.R.Ai.D.A.Y Stimm-Erkennung (v17.0.0) – Friday erkennt, wer spricht.
// 1. Stimm-Ohr: Am Mac/PC hält Friday die letzten ~10 Sekunden Ton im Speicher (nur im Browser, nie gespeichert).
//    Kommt ein gesprochener Befehl, geht nur der letzte Satz (16 kHz) an den Mac. Dort wird daraus ein Stimm-Abdruck,
//    der Ton wird sofort verworfen. Auf dem iPhone nimmt Friday den Satz, den das Whisper-Ohr gerade gehört hat.
// 2. Fenster „Stimm-Erkennung“: Modell einrichten, Stimmen anlernen (mit Zustimmung), Rollen, löschen, Test.
// Per Sprache: „Friday, lern meine Stimme“, „… lern die Stimme meiner Frau“, „wer spricht gerade?“,
// „welche Stimmen kennst du?“, „vergiss die Stimme von Lisa“. Unbekannte Stimme → „Hallo, wer sind Sie?“
(() => {
  "use strict";
  const H = window.FridayHelfer;
  if (!H) return;
  const { esc, json } = H;
  const F = () => window.Friday || {};
  const IOS = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const kann = Boolean(navigator.mediaDevices?.getUserMedia && (window.AudioContext || window.webkitAudioContext));
  const ZIEL = 16000;
  const diag = (t, s) => { try { window.FridayDiag?.schritt?.(t, s); } catch { /* egal */ } };

  let st = null; // Stand vom Mac (/api/stimme/haushalt)
  let letzte = null; // v18.1.1: Ergebnis der letzten Stimmprobe

  // ---------- Ton-Helfer ----------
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
  const rmsVon = (b) => { let q = 0; for (let i = 0; i < b.length; i++) q += b[i] * b[i]; return Math.sqrt(q / Math.max(1, b.length)); };
  function verbinde(teile) {
    const n = teile.reduce((s, t) => s + t.length, 0);
    const aus = new Float32Array(n);
    let o = 0; for (const t of teile) { aus.set(t, o); o += t.length; }
    return aus;
  }
  /** Nur die Stimme: aus den Blöcken den letzten zusammenhängenden Satz (bis 6 s) herausschneiden. */
  function letzterSatz(bloecke) {
    const liste = bloecke.filter((b) => !b.spricht);
    if (liste.length < 8) return null;
    const sortiert = liste.map((b) => b.rms).sort((a, b) => a - b);
    const grund = sortiert[Math.floor(sortiert.length * 0.2)] || 0.002;
    const schwelle = Math.max(0.006, grund * 2.5);
    const teile = [];
    let stimme = 0, luecke = 0, angefangen = false;
    for (let i = liste.length - 1; i >= 0; i--) {
      const b = liste[i];
      const laut = b.rms > schwelle;
      if (!angefangen) { if (laut) angefangen = true; else continue; }
      if (laut) { teile.unshift(b.d); stimme += b.d.length; luecke = 0; } else { luecke += b.d.length; if (luecke > ZIEL * 1.2) break; if (luecke < ZIEL * 0.3) teile.unshift(b.d); }
      if (stimme > ZIEL * 6) break;
    }
    if (stimme < ZIEL * 1.0) return null;
    return verbinde(teile);
  }

  // ---------- Stimm-Ohr (Mac/PC): Ringpuffer der letzten 10 Sekunden ----------
  const ring = { ctx: null, stream: null, quelle: null, proz: null, bloecke: [], startet: false, fehler: "" };
  const ringGewollt = () => Boolean(kann && !IOS && st?.aktiv);
  async function ringAn() {
    if (ring.stream || ring.startet || !ringGewollt()) return;
    if (document.visibilityState === "hidden") return; // im verdeckten Tab startet kein Mikrofon
    ring.startet = true;
    try {
      ring.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
      ring.ctx ??= new (window.AudioContext || window.webkitAudioContext)();
      if (ring.ctx.state !== "running") await Promise.race([ring.ctx.resume(), new Promise((r) => setTimeout(r, 600))]);
      ring.quelle = ring.ctx.createMediaStreamSource(ring.stream);
      ring.proz = ring.ctx.createScriptProcessor(4096, 1, 1);
      ring.proz.onaudioprocess = (e) => {
        try {
          const d = runter(e.inputBuffer.getChannelData(0), ring.ctx.sampleRate);
          const z = F().ohrZustand?.() || {};
          // v17.3.1: auch 1,5 s nach Fridays eigener Stimme nichts nehmen (Nachhall aus dem Lautsprecher).
          if (z.speaking) ring.zuletztGesprochen = Date.now();
          ring.bloecke.push({ d, rms: rmsVon(d), spricht: Boolean(z.speaking) || Date.now() - (ring.zuletztGesprochen || 0) < 1500 });
          let n = 0; for (let i = ring.bloecke.length - 1; i >= 0; i--) { n += ring.bloecke[i].d.length; if (n > ZIEL * 10) { ring.bloecke.splice(0, i); break; } }
        } catch { /* egal */ }
      };
      const stumm = ring.ctx.createGain(); stumm.gain.value = 0;
      ring.quelle.connect(ring.proz); ring.proz.connect(stumm); stumm.connect(ring.ctx.destination);
      ring.stream.getAudioTracks().forEach((t) => { t.onended = () => ringAus(); });
      ring.fehler = "";
      diag("Stimm-Erkennung hört mit (nur die letzten Sekunden, bleibt im Browser)", "ok");
    } catch (e) {
      ringAus();
      ring.fehler = /notallowed|denied|permission/i.test(`${e?.name} ${e?.message}`) ? "Mikrofon nicht erlaubt" : String(e?.message || e);
      diag(`Stimm-Erkennung: Mikrofon startet nicht (${ring.fehler})`, "warn");
    } finally { ring.startet = false; }
  }
  function ringAus() {
    try { ring.proz && (ring.proz.onaudioprocess = null); ring.proz?.disconnect(); ring.quelle?.disconnect(); } catch { /* egal */ }
    ring.stream?.getTracks().forEach((t) => t.stop());
    ring.stream = ring.proz = ring.quelle = null;
    ring.bloecke = [];
  }
  const weckRing = () => { if (!ring.stream && ringGewollt()) ringAn(); try { ring.ctx?.state === "suspended" && ring.ctx.resume(); } catch { /* egal */ } };
  document.addEventListener("click", weckRing, true);
  document.addEventListener("keydown", weckRing, true);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") weckRing(); });

  /** Stimmprobe des gerade gesprochenen Befehls → Kennung für /api/chat (oder null). Wartet höchstens 1,5 s. */
  async function probe() {
    if (!st?.aktiv) return null;
    let ton = null;
    if (IOS) {
      const s = window.FridayWhisperOhr?.letzterSatz?.();
      if (s && Date.now() - s.zeit < 15000) ton = letzterSatz(s.teile.map((d) => ({ d, rms: rmsVon(d), spricht: false })));
    } else if (ring.stream) ton = letzterSatz(ring.bloecke.slice());
    if (!ton) return null;
    const ab = new AbortController();
    const zeit = setTimeout(() => ab.abort(), 1500);
    try {
      const r = await F().api("/api/stimme/probe", { method: "POST", body: ton.buffer, headers: { "Content-Type": "application/octet-stream" }, signal: ab.signal });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.probe) return null;
      letzte = { art: d.art, rolle: d.rolle || null, name: d.name || null, zeit: Date.now() }; // v18.1.1
      diag(`Stimme: ${d.art === "bekannt" ? d.name : d.art === "unsicher" ? `vielleicht ${d.name}` : d.art === "zu_kurz" ? "zu kurz" : "unbekannt"}${d.score != null ? ` (${Math.round(d.score * 100)} %)` : ""}`);
      return d.probe;
    } catch { return null; } finally { clearTimeout(zeit); }
  }

  /** Eine Aufnahme fürs Fenster (Anlernen, Test): ms lang, gibt Float32 16 kHz zurück. */
  async function aufnehmen(ms, beiPegel) {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    try {
      await ctx.resume?.();
      const quelle = ctx.createMediaStreamSource(stream);
      const proz = ctx.createScriptProcessor(4096, 1, 1);
      const bloecke = [];
      proz.onaudioprocess = (e) => { const d = runter(e.inputBuffer.getChannelData(0), ctx.sampleRate); const r = rmsVon(d); bloecke.push({ d, rms: r, spricht: false }); beiPegel?.(r); };
      const stumm = ctx.createGain(); stumm.gain.value = 0;
      quelle.connect(proz); proz.connect(stumm); stumm.connect(ctx.destination);
      await new Promise((r) => setTimeout(r, ms));
      proz.onaudioprocess = null; proz.disconnect(); quelle.disconnect();
      // fürs Anlernen alles Gesprochene nehmen, nicht nur den letzten Satz
      const laut = bloecke.filter((b) => b.rms > 0.006);
      return laut.length * 1365 >= ZIEL ? verbinde(laut.map((b) => b.d)) : null;
    } finally { stream.getTracks().forEach((t) => t.stop()); ctx.close?.(); }
  }

  // ---------- Fenster ----------
  const style = document.createElement("style");
  style.textContent = `
.sm-box { width: min(900px, 100%); }
.sm-kopf { display: flex; gap: 16px; align-items: center; flex-wrap: wrap; }
.sm-welle { width: 74px; height: 74px; flex: none; border-radius: 50%; display: grid; place-items: center; font-size: 34px;
  border: 2px solid var(--cyan); box-shadow: 0 0 22px color-mix(in srgb, var(--cyan) 45%, transparent), inset 0 0 18px color-mix(in srgb, var(--cyan) 25%, transparent); }
.sm-welle.aus { filter: grayscale(1); opacity: .55; }
.sm-text { flex: 1; min-width: 220px; }
.sm-text h3 { margin: 0 0 4px !important; font-size: 19px !important; letter-spacing: 0 !important; text-transform: none !important; color: var(--text) !important; }
.sm-text p { margin: 0; color: var(--muted); font-size: 13.5px; line-height: 1.45; }
.sm-personen { display: flex; flex-direction: column; gap: 8px; }
.sm-p { display: grid; grid-template-columns: 34px 1fr 150px 130px auto; gap: 8px; align-items: center; padding: 8px 10px; border-radius: 12px;
  border: 1px solid var(--u-rand-soft, var(--line)); background: rgba(0,0,0,.24); }
.sm-p .ic { font-size: 22px; text-align: center; }
.sm-p small { display: block; color: var(--muted); font-size: 11.5px; margin-top: 2px; }
.sm-p select, .sm-p input { background: rgba(0,0,0,.35); color: var(--text); border: 1px solid var(--u-rand-soft, var(--line)); border-radius: 9px; padding: 7px 8px; font: inherit; font-size: 14px; width: 100%; box-sizing: border-box; }
.sm-neu { display: grid; grid-template-columns: 1fr 160px 150px; gap: 8px; }
.sm-zust { display: flex; gap: 8px; align-items: flex-start; font-size: 13px; color: var(--muted); margin: 10px 0; line-height: 1.4; }
.sm-zust input { width: 18px; height: 18px; accent-color: var(--cyan); flex: none; margin-top: 1px; }
.sm-sag { font-size: 19px; color: var(--text); padding: 12px 14px; border-radius: 12px; border: 1px dashed var(--cyan); margin: 10px 0 6px; text-align: center; }
.sm-pegel { height: 6px; border-radius: 4px; background: rgba(255,255,255,.08); overflow: hidden; }
.sm-pegel i { display: block; height: 100%; width: 0; background: var(--cyan); box-shadow: 0 0 10px var(--cyan); transition: width .08s; }
.sm-schalter { display: flex; gap: 18px; flex-wrap: wrap; align-items: center; font-size: 13.5px; color: var(--muted); }
.sm-schalter label { display: inline-flex; gap: 8px; align-items: center; cursor: pointer; }
.sm-schalter input[type=checkbox] { width: 18px; height: 18px; accent-color: var(--cyan); }
.sm-schalter input[type=range] { accent-color: var(--cyan); }
@media (max-width: 700px) {
  .sm-p { grid-template-columns: 30px 1fr auto; }
  .sm-p .rolle, .sm-p .bez { grid-column: 2 / -1; }
  .sm-neu { grid-template-columns: 1fr; }
}`;
  document.head.appendChild(style);

  const SAETZE = ["Hallo Friday, wie wird das Wetter morgen?", "Friday, mach bitte das Licht im Wohnzimmer an.", "Heute ist ein schöner Tag, und ich trinke einen Kaffee."];
  const ROLLE_ICON = { besitzer: "👑", familie: "🏠", gast: "🛋" };

  const w = H.fenster({
    id: "stimmen", titel: "🎙 Stimm-Erkennung", klasse: "sm-box",
    html: `
      <div class="hf-karte sm-kopf">
        <div class="sm-welle" id="sm-welle">🎙</div>
        <div class="sm-text"><h3 id="sm-titel">Friday erkennt, wer spricht</h3>
          <p id="sm-info">Lädt …</p>
          <div class="hf-reihe" style="margin-top:8px"><button class="hf-btn haupt hidden" id="sm-laden" type="button">⬇ Stimm-Modell einrichten (28 MB, einmalig)</button>
          <button class="hf-btn" id="sm-test" type="button">🧪 Wer spricht? (Test)</button></div>
        </div>
      </div>
      <div class="hf-karte"><h3>Einstellungen</h3>
        <div class="sm-schalter">
          <label><input type="checkbox" id="sm-an"> Stimm-Erkennung an</label>
          <label><input type="checkbox" id="sm-fragen"> Unbekannte Stimmen fragen „Wer sind Sie?“</label>
          <label title="Wie ähnlich eine Stimme sein muss">Strenge <input type="range" id="sm-schwelle" min="0.35" max="0.7" step="0.05"> <span id="sm-schwelle-w"></span></label>
        </div>
        <p class="hf-hinweis">Nur der Besitzer und angelernte Stimmen bekommen alles. Unbekannte und Gäste bekommen nur, was im Gäste-Modus erlaubt ist (Licht, Musik, Wetter, Wissen – nichts Privates).</p>
      </div>
      <div class="hf-karte"><h3>Bekannte Stimmen</h3><div class="sm-personen" id="sm-personen"></div></div>
      <div class="hf-karte"><h3>Neue Stimme anlernen</h3>
        <div class="sm-neu">
          <input class="hf-input" id="sm-name" maxlength="30" placeholder="Name (z. B. Carla)">
          <select class="hf-input" id="sm-rolle"><option value="besitzer">👑 Besitzer (du)</option><option value="familie" selected>🏠 Familie</option><option value="gast">🛋 Gast</option></select>
          <input class="hf-input" id="sm-bez" maxlength="30" placeholder="z. B. Frau, Schwester">
        </div>
        <label class="sm-zust"><input type="checkbox" id="sm-ok"> <span>Die Person spricht gleich selbst und ist einverstanden, dass Friday ihre Stimme erkennt. Gespeichert wird kein Ton, nur ein verschlüsselter Zahlen-Abdruck auf dem Mac. Jederzeit löschbar.</span></label>
        <div class="hf-reihe"><button class="hf-btn haupt" id="sm-aufnehmen" type="button">🎙 Aufnehmen (3 kurze Sätze)</button></div>
        <div id="sm-ablauf" class="hidden"><div class="sm-sag" id="sm-sag"></div><div class="sm-pegel"><i id="sm-pegel"></i></div></div>
        <p class="hf-hinweis">Oder per Sprache: „Friday, lern meine Stimme“ · „Friday, lern die Stimme meiner Frau“. Fremde fragt Friday selbst, wer sie sind – gespeichert wird nur, wenn die Person „ja“ sagt.</p>
      </div>
      <div class="hf-status" id="sm-status"></div>`,
    onOpen: () => laden(),
  });
  const $ = w.$;
  const status = (t, fehler) => { const s = $("#sm-status"); s.textContent = t || ""; s.classList.toggle("fehler", Boolean(fehler)); };

  async function stand() {
    try { st = await json("/api/stimme/haushalt"); } catch { /* später */ }
    if (st?.aktiv) weckRing(); else if (ring.stream) ringAus();
    return st;
  }
  let ladeTimer = 0;
  async function laden() {
    await stand();
    zeichnen();
    clearTimeout(ladeTimer);
    if (st?.laedt && w.offen()) ladeTimer = setTimeout(laden, 1500);
  }
  function zeichnen() {
    if (!st) { $("#sm-info").textContent = "Mac nicht erreichbar."; return; }
    $("#sm-welle").classList.toggle("aus", !st.aktiv);
    $("#sm-titel").textContent = st.aktiv ? (st.besitzer ? "Friday erkennt, wer spricht" : "Bereit – jetzt deine Stimme anlernen") : st.bereit ? "Stimm-Erkennung ist aus" : "Noch nicht eingerichtet";
    const lad = st.laden;
    $("#sm-info").textContent = st.laedt ? `Lade das Stimm-Modell … ${lad?.prozent ?? 0} %`
      : !st.bereit ? `${st.grund || "Nicht bereit."}${lad?.fehler ? ` (${lad.fehler})` : ""}`
      : `${st.personen.length} ${st.personen.length === 1 ? "Stimme" : "Stimmen"} gespeichert · Modell: ${st.modell}. ${st.regeln}${!IOS && ring.fehler ? ` · Mikrofon: ${ring.fehler}` : ""}`;
    $("#sm-laden").classList.toggle("hidden", Boolean(st.bereit || st.laedt || st.modellDa));
    $("#sm-an").checked = st.an; $("#sm-fragen").checked = st.fremdeFragen;
    $("#sm-schwelle").value = String(st.schwelle); $("#sm-schwelle-w").textContent = `${Math.round(st.schwelle * 100)} %`;
    if (st.besitzer && $("#sm-rolle").value === "besitzer") $("#sm-rolle").value = "familie";
    $("#sm-rolle option[value=besitzer]").disabled = st.besitzer;
    $("#sm-personen").innerHTML = st.personen.length ? st.personen.map((p) => `<div class="sm-p" data-id="${esc(p.id)}">
        <span class="ic">${ROLLE_ICON[p.rolle] || "🙂"}</span>
        <div><input class="name" value="${esc(p.name)}" maxlength="30" aria-label="Name"><small>${p.proben} Proben · seit ${esc(new Date(p.seit).toLocaleDateString("de-DE"))}${p.zustimmung ? " · Zustimmung ✓" : ""}</small></div>
        <select class="rolle" aria-label="Rolle">${["besitzer", "familie", "gast"].map((r) => `<option value="${r}"${p.rolle === r ? " selected" : ""}${r === "besitzer" && st.besitzer && p.rolle !== "besitzer" ? " disabled" : ""}>${ROLLE_ICON[r]} ${r === "besitzer" ? "Besitzer" : r === "familie" ? "Familie" : "Gast"}</option>`).join("")}</select>
        <input class="bez" value="${esc(p.beziehung)}" maxlength="30" placeholder="Beziehung" aria-label="Beziehung">
        <span class="hf-reihe"><button type="button" class="hf-mini" data-schaerfen title="Nachschärfen (die Person spricht selbst)">🎙</button><button type="button" class="hf-mini" data-weg title="Stimme löschen">🗑</button></span></div>`).join("")
      : `<p class="hf-hinweis">Noch keine Stimme gespeichert. Fang mit deiner eigenen an (Rolle „Besitzer“).</p>`;
  }

  async function einstellen(teil) { try { st = await json("/api/stimme/einstellungen", { body: teil }); zeichnen(); } catch (e) { status(e.message, true); } }
  $("#sm-an").addEventListener("change", (e) => einstellen({ an: e.target.checked }));
  $("#sm-fragen").addEventListener("change", (e) => einstellen({ fremdeFragen: e.target.checked }));
  $("#sm-schwelle").addEventListener("input", (e) => { $("#sm-schwelle-w").textContent = `${Math.round(Number(e.target.value) * 100)} %`; });
  $("#sm-schwelle").addEventListener("change", (e) => einstellen({ schwelle: Number(e.target.value) }));
  $("#sm-laden").addEventListener("click", async () => { try { st = await json("/api/stimme/einrichten", { body: {} }); status("Das Stimm-Modell wird geladen …"); laden(); } catch (e) { status(e.message, true); } });

  let laeuft = false;
  async function anlernen({ name, rolle, beziehung }) {
    if (laeuft) return;
    if (!kann) { status("Dieses Gerät erlaubt hier keine Aufnahme.", true); return; }
    laeuft = true;
    const sitzung = Math.random().toString(36).slice(2, 12);
    $("#sm-ablauf").classList.remove("hidden");
    const pegel = (r) => { $("#sm-pegel").style.width = `${Math.min(100, Math.round(r * 900))}%`; };
    try {
      for (let i = 0; i < SAETZE.length; i++) {
        $("#sm-sag").textContent = `${i + 1}/${SAETZE.length}: „${SAETZE[i]}“`;
        status(`${name}, lies bitte den Satz laut vor …`);
        let ton = await aufnehmen(4200, pegel);
        if (!ton) { status("Das war zu leise oder zu kurz. Nochmal bitte.", true); i--; await new Promise((r) => setTimeout(r, 900)); continue; }
        const q = new URLSearchParams({ sitzung, name, rolle, beziehung, zustimmung: "1", von: String(SAETZE.length) });
        const r = await F().api(`/api/stimme/anlernen?${q}`, { method: "POST", body: ton.buffer, headers: { "Content-Type": "application/octet-stream" } });
        const d = await r.json().catch(() => ({}));
        ton = null;
        if (!r.ok) throw new Error(d.error || `Fehler ${r.status}`);
        if (d.zu_kurz) { status("Das war zu kurz. Nochmal bitte.", true); i--; continue; }
        if (d.andere) { status("Das klang nach einer anderen Stimme. Bitte nur eine Person.", true); i--; continue; }
        if (d.gespeichert) { st = d; status(`✓ Gespeichert. Friday erkennt jetzt ${name}.`); F().say?.(`Fertig. Hallo ${name}, ab jetzt erkenne ich deine Stimme.`); }
      }
    } catch (e) { status(e.message, true); } finally {
      laeuft = false; $("#sm-ablauf").classList.add("hidden"); pegel(0); laden();
    }
  }
  $("#sm-aufnehmen").addEventListener("click", () => {
    const name = $("#sm-name").value.trim();
    if (!st?.bereit) { status("Erst das Stimm-Modell einrichten.", true); return; }
    if (!name) { status("Bitte einen Namen eintragen.", true); return; }
    if (!$("#sm-ok").checked) { status("Ohne Zustimmung der Person speichert Friday keine Stimme.", true); return; }
    anlernen({ name, rolle: $("#sm-rolle").value, beziehung: $("#sm-bez").value.trim() }).then(() => { $("#sm-ok").checked = false; $("#sm-name").value = ""; $("#sm-bez").value = ""; });
  });

  $("#sm-personen").addEventListener("change", async (e) => {
    const zeile = e.target.closest(".sm-p"); if (!zeile) return;
    const body = {};
    if (e.target.classList.contains("name")) body.name = e.target.value;
    if (e.target.classList.contains("rolle")) body.rolle = e.target.value;
    if (e.target.classList.contains("bez")) body.beziehung = e.target.value;
    try { st = await json(`/api/stimme/person/${encodeURIComponent(zeile.dataset.id)}`, { body }); zeichnen(); status("Gespeichert."); } catch (err) { status(err.message, true); laden(); }
  });
  $("#sm-personen").addEventListener("click", async (e) => {
    const zeile = e.target.closest(".sm-p"); if (!zeile) return;
    const p = st?.personen.find((x) => x.id === zeile.dataset.id); if (!p) return;
    if (e.target.closest("[data-weg]")) {
      try { st = await json(`/api/stimme/person/${encodeURIComponent(p.id)}`, { method: "DELETE" }); zeichnen(); status(`Stimme von ${p.name} gelöscht.`); } catch (err) { status(err.message, true); }
    }
    if (e.target.closest("[data-schaerfen]")) anlernen({ name: p.name, rolle: p.rolle, beziehung: p.beziehung });
  });

  $("#sm-test").addEventListener("click", async () => {
    if (!st?.bereit) { status("Erst das Stimm-Modell einrichten.", true); return; }
    try {
      status("Sag etwas (3 Sekunden) …");
      $("#sm-ablauf").classList.remove("hidden"); $("#sm-sag").textContent = "Sag einfach irgendwas …";
      const ton = await aufnehmen(3200, (r) => { $("#sm-pegel").style.width = `${Math.min(100, Math.round(r * 900))}%`; });
      $("#sm-ablauf").classList.add("hidden");
      if (!ton) { status("Zu leise oder zu kurz.", true); return; }
      const r = await F().api("/api/stimme/probe", { method: "POST", body: ton.buffer, headers: { "Content-Type": "application/octet-stream" } });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || `Fehler ${r.status}`);
      const pz = d.score != null ? ` (${Math.round(d.score * 100)} % ähnlich)` : "";
      status(d.art === "bekannt" ? `✓ Das ist ${d.name}${pz}.` : d.art === "unsicher" ? `Nicht sicher – klingt etwas nach ${d.name}${pz}.` : d.art === "zu_kurz" ? "Zu kurz." : `Diese Stimme kenne ich nicht${pz}.`);
    } catch (e) { $("#sm-ablauf").classList.add("hidden"); status(e.message, true); }
  });

  window.addEventListener("friday-aktionen", (e) => {
    const a = e.detail?.actions || [];
    if (a.includes("stimmen")) { if (!w.offen()) w.auf(); else laden(); }
    if (a.includes("stimme_gespeichert") || a.includes("stimmen_neu")) { if (w.offen()) laden(); else stand(); }
  });

  // Beim Start (nach der Anmeldung) und alle 10 Minuten nachsehen, ob die Stimm-Erkennung aktiv ist.
  let n = 0;
  const warte = setInterval(() => { if (F().api || ++n > 60) { clearInterval(warte); if (F().api) stand(); } }, 400);
  setInterval(() => { if (F().api) stand(); }, 10 * 60 * 1000);

  window.FridayStimmen = Object.freeze({ probe, letzte: () => letzte, open: () => w.auf(), stand: () => st, _letzterSatz: letzterSatz });
})();
