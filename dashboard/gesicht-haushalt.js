// Haushalts-Erkennung (v4.0.0) in Friday Vision: erkennt nur angelernte Haushaltsmitglieder
// (höchstens 2, z. B. Kevin und seine Frau) und begrüßt sie persönlich.
// Die Gesichtserkennung läuft lokal im Browser (face-api, Modelle liegen in /vendor/face-api/, kein Internet nötig).
// An den Friday-Server gehen nur Zahlen-Merkmale zum Vergleichen, nie Bilder. Fremde heißen „unbekannte Person“,
// von ihnen wird nichts gespeichert.
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const panel = $("gesicht-haushalt");
  const video = $("vision-video");
  if (!panel || !video || !window.Friday?.api) return;
  const { api } = window.Friday;
  const say = (t) => window.Friday.say?.(t);
  const BASIS = "/vendor/face-api";
  const PROBEN = 5;

  const stage = video.parentElement;
  const canvas = document.createElement("canvas");
  canvas.id = "gesicht-canvas";
  canvas.style.pointerEvents = "none";
  stage.appendChild(canvas);
  const ctx = canvas.getContext("2d");

  let faceapi = null, laden = null, an = false, timer = 0, busy = false, daten = null;
  const gegruesst = new Map(); // Name → Zeitpunkt (nur im Speicher, nur angelernte Personen)

  const lies = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  const schreib = (k, v) => { try { localStorage.setItem(k, v); } catch { /* egal */ } };
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  let halteBis = 0; // Fehlermeldungen bleiben kurz stehen, statt sofort von der Live-Anzeige überschrieben zu werden
  const infoLive = (text) => { if (Date.now() >= halteBis) info(text); };
  const info = (text, fehler = false) => { halteBis = fehler ? Date.now() + 8000 : 0; if (fehler) panel.open = true; const el = $("gh-info"); el.textContent = text; el.classList.toggle("error", fehler); };

  function modelle() {
    laden ??= (async () => {
      const m = await import(`${BASIS}/face-api.esm.js`);
      const fa = m.default?.nets ? m.default : m;
      await fa.tf?.ready?.();
      await Promise.all([
        fa.nets.tinyFaceDetector.loadFromUri(`${BASIS}/model`),
        fa.nets.faceLandmark68TinyNet.loadFromUri(`${BASIS}/model`),
        fa.nets.faceRecognitionNet.loadFromUri(`${BASIS}/model`),
      ]);
      faceapi = fa;
      return fa;
    })().catch((e) => { laden = null; throw e; });
    return laden;
  }

  const kameraLaeuft = () => Boolean(video.srcObject && video.videoWidth);
  async function gesichter() {
    const fa = await modelle();
    const opt = new fa.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.5 });
    return fa.detectAllFaces(video, opt).withFaceLandmarks(true).withFaceDescriptors();
  }

  function zeichne(liste) {
    if (canvas.width !== video.videoWidth) { canvas.width = video.videoWidth; canvas.height = video.videoHeight; }
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const gr = Math.max(18, Math.round(canvas.width / 28)); ctx.lineWidth = Math.max(3, gr / 6); ctx.font = `bold ${gr}px ui-monospace, Menlo, monospace`;
    for (const { box, name, erkannt } of liste) {
      const farbe = erkannt ? "#4dffa6" : "#ffb347";
      ctx.strokeStyle = farbe; ctx.strokeRect(box.x, box.y, box.width, box.height);
      const text = erkannt ? name : "Unbekannte Person";
      const w = ctx.measureText(text).width + 14;
      ctx.fillStyle = "rgba(0,0,0,.65)"; ctx.fillRect(box.x, Math.max(0, box.y - gr - 10), w, gr + 8);
      ctx.fillStyle = farbe; ctx.fillText(text, box.x + 7, Math.max(gr, box.y - 9));
    }
  }

  function begruesse(name) {
    const jetzt = Date.now();
    if (jetzt - (gegruesst.get(name) || 0) < 30 * 60e3) return;
    gegruesst.set(name, jetzt);
    if (lies("friday_gesicht_gruss") === "0") return;
    const gruss = window.Friday.tagesGruss?.() || "Hallo";
    say(`${gruss}, ${name}.`);
  }

  async function runde() {
    if (!an || busy) return;
    if (!kameraLaeuft() || document.hidden) { ctx.clearRect(0, 0, canvas.width, canvas.height); return; }
    busy = true;
    try {
      const funde = await gesichter();
      if (!funde.length) { zeichne([]); infoLive("Kein Gesicht im Bild."); return; }
      const r = await api("/api/gesicht/erkennen", { method: "POST", body: JSON.stringify({ gesichter: funde.map((f) => Array.from(f.descriptor)) }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Vergleich fehlgeschlagen");
      const liste = funde.map((f, i) => ({ box: f.detection.box, ...(d.treffer[i] || { erkannt: false }) }));
      zeichne(liste);
      liste.filter((x) => x.erkannt).forEach((x) => begruesse(x.name));
      const bekannt = liste.filter((x) => x.erkannt).map((x) => x.name);
      const fremd = liste.length - bekannt.length;
      infoLive([bekannt.length ? `Erkannt: ${bekannt.join(", ")}` : "", fremd ? `${fremd} unbekannte Person${fremd > 1 ? "en" : ""} (nicht gespeichert)` : ""].filter(Boolean).join(" · "));
    } catch (e) { info(e.message, true); }
    finally { busy = false; }
  }

  async function starte(ein, { still = false } = {}) {
    an = ein;
    schreib("friday_gesicht_erkennen", ein ? "1" : "0");
    $("gh-erkennen").checked = ein;
    clearInterval(timer);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!ein) { info("Erkennung aus."); return; }
    if (!daten?.personen?.length) { an = false; $("gh-erkennen").checked = false; info("Erst eine Person anlernen.", true); return; }
    if (!still) info("Lade Erkennung (lokal) …");
    try { await modelle(); } catch (e) { an = false; $("gh-erkennen").checked = false; info("Erkennung konnte nicht geladen werden: " + e.message, true); return; }
    if (!still) info(kameraLaeuft() ? "Erkennung läuft." : "Erkennung bereit – startet, sobald die Kamera läuft.");
    timer = setInterval(runde, 1500);
  }

  async function anlernen() {
    const name = $("gh-name").value.trim();
    if (!name) return info("Bitte deinen Namen eintragen.", true);
    if (!$("gh-zustimmung").checked) return info("Bitte erst zustimmen. Nur die Person selbst darf ihr Gesicht anlernen.", true);
    if (!kameraLaeuft()) { await window.FridayVision?.open?.(); await new Promise((r) => setTimeout(r, 1200)); }
    if (!kameraLaeuft()) return info("Die Kamera läuft nicht.", true);
    const knopf = $("gh-anlernen"); knopf.disabled = true;
    const war = an; an = false; clearInterval(timer);
    while (busy) await new Promise((r) => setTimeout(r, 100)); // laufende Erkennung erst fertig werden lassen
    try {
      info("Lade Erkennung …");
      await modelle();
      const proben = [];
      for (let versuch = 0; proben.length < PROBEN && versuch < 25; versuch++) {
        info(`Schau in die Kamera, dreh den Kopf leicht … ${proben.length}/${PROBEN}`);
        const f = await gesichter();
        if (f.length === 1) { proben.push(Array.from(f[0].descriptor)); zeichne([{ box: f[0].detection.box, erkannt: true, name }]); }
        else if (f.length > 1) info("Bitte allein vor die Kamera – es sind mehrere Gesichter im Bild.", true);
        await new Promise((r) => setTimeout(r, 450));
      }
      if (proben.length < PROBEN) throw new Error("Kein Gesicht klar erkannt. Mehr Licht und gerade in die Kamera schauen.");
      const r = await api("/api/gesicht/anlernen", { method: "POST", body: JSON.stringify({ name, proben, zustimmung: true }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Anlernen fehlgeschlagen");
      daten = d; zeigeListe();
      $("gh-zustimmung").checked = false; $("gh-name").value = "";
      info(`${name} ist angelernt. Friday erkennt dich jetzt.`);
      say(`Alles klar, ${name}. Ich erkenne dich jetzt.`);
    } catch (e) { info(e.message, true); }
    finally { knopf.disabled = false; ctx.clearRect(0, 0, canvas.width, canvas.height); if (war) starte(true, { still: true }); }
  }

  function zeigeListe() {
    document.dispatchEvent(new CustomEvent("friday-gesicht"));
    const p = daten?.personen || [];
    $("gh-liste").innerHTML = p.length
      ? p.map((x) => `<div class="gh-person"><b>${esc(x.name)}</b><span>${x.proben} Aufnahmen · seit ${esc(new Date(x.seit).toLocaleDateString("de-DE"))}</span><button type="button" class="chip" data-gh-loeschen="${esc(x.id)}">Löschen</button></div>`).join("")
      : `<p class="muted small-text">Noch niemand angelernt.</p>`;
    $("gh-neu").classList.toggle("hidden", !(daten?.frei > 0));
    $("gh-frei").textContent = `${p.length}/${daten?.max || 2} Personen`;
  }

  async function lade() {
    try { const r = await api("/api/gesicht/haushalt"); daten = await r.json(); if (!r.ok) throw new Error(daten.error); zeigeListe(); }
    catch (e) { info("Nicht erreichbar: " + e.message, true); }
  }

  $("gh-anlernen").addEventListener("click", anlernen);
  $("gh-erkennen").addEventListener("change", (e) => starte(e.target.checked));
  $("gh-gruss").checked = lies("friday_gesicht_gruss") !== "0";
  $("gh-gruss").addEventListener("change", (e) => schreib("friday_gesicht_gruss", e.target.checked ? "1" : "0"));
  $("gh-liste").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-gh-loeschen]"); if (!b) return;
    b.disabled = true;
    try {
      const r = await api("/api/gesicht/person/" + encodeURIComponent(b.dataset.ghLoeschen), { method: "DELETE" });
      daten = await r.json(); if (!r.ok) throw new Error(daten.error);
      zeigeListe(); info("Gelöscht. Friday hat dieses Gesicht vergessen.");
      if (!daten.personen.length) starte(false);
    } catch (err) { info(err.message, true); b.disabled = false; }
  });
  lade().then(() => { if (lies("friday_gesicht_erkennen") === "1") starte(true); });

  window.FridayGesicht = { starte, anlernen, lade, get daten() { return daten; } };
})();
