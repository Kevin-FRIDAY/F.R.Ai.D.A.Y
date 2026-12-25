// v13.9.0 Ideen-Tresor: Stimmgerät und Metronom im Browser (Mikrofon, Web Audio). Karte unten links.
//  - „stimmgeraet:<instrument>“ → Mikrofon an, Tonhöhe per Autokorrelation, Nadel zeigt zu hoch / zu tief
//  - „metronom:<bpm>“ → Klick-Metronom, „metronom:0“ stoppt
(() => {
  const NOTEN = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "H"];
  const SAITEN = { gitarre: [["E", 82.41], ["A", 110], ["D", 146.83], ["G", 196], ["H", 246.94], ["E", 329.63]], bass: [["E", 41.2], ["A", 55], ["D", 73.42], ["G", 98]], ukulele: [["G", 392], ["C", 261.63], ["E", 329.63], ["A", 440]], geige: [["G", 196], ["D", 293.66], ["A", 440], ["E", 659.25]], violine: [["G", 196], ["D", 293.66], ["A", 440], ["E", 659.25]], cello: [["C", 65.41], ["G", 98], ["D", 146.83], ["A", 220]] };
  const css = document.createElement("style");
  css.textContent = `
  #sg-karte{position:fixed;left:18px;bottom:18px;z-index:9600;width:min(340px,calc(100vw - 24px));padding:14px 16px;border-radius:16px;
    background:linear-gradient(160deg,rgb(24,16,9),rgb(10,7,4));border:1px solid color-mix(in srgb,var(--cyan,#ff8a1f) 55%,transparent);
    box-shadow:0 0 28px color-mix(in srgb,var(--cyan,#ff8a1f) 30%,transparent);color:#f3e9dd;font-size:14px}
  #sg-karte.hidden{display:none}
  @media (max-width:900px){#sg-karte{left:12px;right:12px;width:auto;bottom:calc(92px + env(safe-area-inset-bottom,0px))}}
  #sg-karte h4{margin:0 0 8px;font-size:13px;letter-spacing:.14em;text-transform:uppercase;color:var(--cyan,#ff8a1f);display:flex;gap:8px}
  #sg-karte .sg-zu{margin-left:auto;background:none;border:0;color:inherit;font-size:18px;cursor:pointer;opacity:.7}
  #sg-note{font-size:54px;font-weight:700;text-align:center;line-height:1;margin:6px 0}
  #sg-hz{text-align:center;opacity:.75;font-size:12.5px}
  #sg-skala{position:relative;height:26px;margin:10px 0 4px;border-radius:8px;background:linear-gradient(90deg,#ff5b4a33,#38e08c55 45%,#38e08c55 55%,#ff5b4a33)}
  #sg-nadel{position:absolute;top:-3px;left:50%;width:3px;height:32px;background:var(--cyan,#ff8a1f);transition:left .12s}
  #sg-text{text-align:center;font-weight:600;min-height:1.4em}
  #sg-saiten{display:flex;gap:6px;justify-content:center;margin-top:8px;opacity:.85;font-size:12.5px}
  #sg-metro{display:flex;align-items:center;gap:10px;justify-content:center;margin-top:10px}
  #sg-metro b{font-size:28px}#sg-punkt{width:14px;height:14px;border-radius:50%;background:#333}
  #sg-punkt.an{background:var(--cyan,#ff8a1f);box-shadow:0 0 12px var(--cyan,#ff8a1f)}`;
  document.head.appendChild(css);
  const box = document.createElement("div");
  box.id = "sg-karte"; box.className = "hidden";
  box.innerHTML = `<h4><span id="sg-titel">🎸 Stimmgerät</span><button class="sg-zu" aria-label="Schließen">×</button></h4>
    <div id="sg-tuner"><div id="sg-note">–</div><div id="sg-hz">Zupf eine Saite …</div><div id="sg-skala"><i id="sg-nadel"></i></div><div id="sg-text"></div><div id="sg-saiten"></div></div>
    <div id="sg-metro" hidden><span id="sg-punkt"></span><b id="sg-bpm">90</b><span>Schläge/Min.</span></div>`;
  document.body.appendChild(box);
  const $ = (s) => box.querySelector(s);
  let ctx = null, strom = null, analyser = null, lauf = 0, metroTimer = null, inst = "gitarre";
  const audio = () => (ctx ||= new (window.AudioContext || window.webkitAudioContext)());

  /** Grundton per Autokorrelation (ACF2+), gibt Hz oder -1 zurück. */
  function tonhoehe(buf, rate) {
    let rms = 0; for (const x of buf) rms += x * x; rms = Math.sqrt(rms / buf.length);
    if (rms < 0.01) return -1;
    let a = 0, b = buf.length - 1; const s = 0.2;
    for (let i = 0; i < buf.length / 2; i++) if (Math.abs(buf[i]) < s) { a = i; break; }
    for (let i = 1; i < buf.length / 2; i++) if (Math.abs(buf[buf.length - i]) < s) { b = buf.length - i; break; }
    const x = buf.slice(a, b), n = x.length, c = new Float32Array(n);
    for (let i = 0; i < n; i++) for (let j = 0; j < n - i; j++) c[i] += x[j] * x[j + i];
    let d = 0; while (d < n - 1 && c[d] > c[d + 1]) d++;
    let max = -1, pos = -1; for (let i = d; i < n; i++) if (c[i] > max) { max = c[i]; pos = i; }
    if (pos <= 0) return -1;
    const x1 = c[pos - 1], x2 = c[pos], x3 = c[pos + 1] ?? x2, aa = (x1 + x3 - 2 * x2) / 2, bb = (x3 - x1) / 2;
    return rate / (aa ? pos - bb / (2 * aa) : pos);
  }
  window.FridayStimmTon = tonhoehe; // für Tests
  function zeige(hz) {
    if (hz <= 0 || hz > 2000) return;
    const halb = 12 * Math.log2(hz / 440) + 57, nr = Math.round(halb), cent = Math.round((halb - nr) * 100);
    const ziel = (SAITEN[inst] || []).reduce((best, s) => (Math.abs(Math.log2(hz / s[1])) < Math.abs(Math.log2(hz / best[1])) ? s : best), (SAITEN[inst] || [["", hz]])[0]);
    const zc = Math.round(1200 * Math.log2(hz / ziel[1]));
    const anzeige = Math.abs(zc) < 300 ? zc : cent;
    $("#sg-note").textContent = Math.abs(zc) < 300 ? ziel[0] : NOTEN[((nr % 12) + 12) % 12];
    $("#sg-hz").textContent = `${hz.toFixed(1)} Hz`;
    $("#sg-nadel").style.left = `${50 + Math.max(-50, Math.min(50, anzeige))}%`;
    $("#sg-text").textContent = Math.abs(anzeige) <= 5 ? "✓ Passt" : anzeige > 0 ? "zu hoch – lockerer drehen" : "zu tief – fester drehen";
  }
  async function tunerAn(i) {
    inst = SAITEN[i] ? i : "gitarre";
    $("#sg-titel").textContent = `🎸 Stimmgerät · ${inst.charAt(0).toUpperCase() + inst.slice(1)}`;
    $("#sg-saiten").textContent = (SAITEN[inst] || []).map((s) => s[0]).join(" · ");
    $("#sg-tuner").hidden = false; box.classList.remove("hidden");
    try {
      strom = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      const q = audio().createMediaStreamSource(strom); analyser = audio().createAnalyser(); analyser.fftSize = 2048; q.connect(analyser);
      const buf = new Float32Array(analyser.fftSize);
      const takt = () => { analyser.getFloatTimeDomainData(buf); zeige(tonhoehe(buf, audio().sampleRate)); lauf = requestAnimationFrame(takt); };
      takt();
    } catch { $("#sg-hz").textContent = "Kein Mikrofon-Zugriff. Erlaube das Mikrofon für Friday."; }
  }
  function tunerAus() { cancelAnimationFrame(lauf); strom?.getTracks().forEach((t) => t.stop()); strom = null; }
  function metronom(bpm) {
    clearInterval(metroTimer); metroTimer = null;
    if (!bpm) { $("#sg-metro").hidden = true; if ($("#sg-tuner").hidden) box.classList.add("hidden"); return; }
    $("#sg-metro").hidden = false; $("#sg-bpm").textContent = bpm; box.classList.remove("hidden");
    if (!strom) { $("#sg-tuner").hidden = true; $("#sg-titel").textContent = "🥁 Metronom"; }
    let n = 0;
    const klick = () => {
      const a = audio(), o = a.createOscillator(), g = a.createGain();
      o.frequency.value = n % 4 === 0 ? 1500 : 1000; g.gain.setValueAtTime(0.5, a.currentTime); g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + 0.06);
      o.connect(g).connect(a.destination); o.start(); o.stop(a.currentTime + 0.07);
      $("#sg-punkt").classList.add("an"); setTimeout(() => $("#sg-punkt").classList.remove("an"), 90); n++;
    };
    klick(); metroTimer = setInterval(klick, 60000 / bpm);
  }
  $(".sg-zu").addEventListener("click", () => { tunerAus(); metronom(0); box.classList.add("hidden"); });
  addEventListener("friday-aktionen", (e) => {
    const acts = (e.detail?.actions || []).filter((x) => typeof x === "string");
    const s = acts.find((x) => x.startsWith("stimmgeraet:"));
    if (s) tunerAn(s.slice(12));
    const m = acts.find((x) => x.startsWith("metronom:"));
    if (m) metronom(Math.max(0, Math.min(260, Number(m.slice(9)) || 0)));
  });
})();
