// F.R.Ai.D.A.Y Geo-Bau (v10.3.0): Friday baut direkt in der 3D-Karte.
// „Friday, bau mir hier eine Brücke“ / „reiß das IKEA weg und bau hier ein Hochhaus mit 30 Etagen“ / „reiß das weg“.
// Der Server analysiert die Stelle mit echten Geodaten (server/src/geobau.js) und liefert einen Bauplan.
// Hier wird daraus ein echtes 3D-Modell (glTF, im Browser erzeugt) und Schritt für Schritt an die Stelle in
// Cesium gesetzt. Abgerissene Gebäude verschwinden. Rechts: Lage, Kennzahlen, Skizze, Knopf „Bauschritte“.
(() => {
  "use strict";
  const F = () => window.Friday || {};
  const W3 = () => window.FridayWelt3d;
  const handy = () => { try { return !!window.FridayLeistung?.istHandy?.(); } catch { return false; } };
  const esc = (s) => (F().escapeHtml ? F().escapeHtml(String(s ?? "")) : String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])));

  const css = `
  #geobau { position: fixed; z-index: 61; top: calc(64px + env(safe-area-inset-top, 0px)); right: 14px; width: min(380px, calc(100vw - 28px)); max-height: calc(100vh - 110px); overflow: auto;
    border-radius: 18px; border: 1px solid color-mix(in srgb, var(--cyan, #ff8a1e) 55%, transparent); background: linear-gradient(160deg, rgba(26, 14, 4, .9), rgba(6, 4, 2, .94));
    box-shadow: 0 0 28px color-mix(in srgb, var(--cyan, #ff8a1e) 30%, transparent); color: #f3ece4; font: 14px/1.4 system-ui, sans-serif; padding: 14px 16px 16px; -webkit-backdrop-filter: blur(12px); backdrop-filter: blur(12px); }
  #geobau.hidden { display: none; }
  #geobau .gb-kopf { display: flex; align-items: center; gap: 10px; }
  #geobau .gb-titel { flex: 1; font-weight: 700; font-size: 16px; }
  #geobau .gb-mini { font: 600 10px/1 system-ui, sans-serif; letter-spacing: .2em; color: var(--cyan, #ff8a1e); text-shadow: 0 0 8px var(--cyan, #ff8a1e); margin-bottom: 6px; }
  #geobau .gb-zu { width: 30px; height: 30px; border-radius: 50%; border: 1px solid color-mix(in srgb, var(--cyan, #ff8a1e) 50%, transparent); background: transparent; color: inherit; cursor: pointer; }
  #geobau .gb-ort { opacity: .7; font-size: 12px; margin: 2px 0 10px; }
  #geobau .gb-schritte { list-style: none; margin: 0 0 8px; padding: 0; font-size: 13px; }
  #geobau .gb-schritte li { padding: 3px 0 3px 22px; position: relative; opacity: .85; }
  #geobau .gb-schritte li::before { content: "✓"; position: absolute; left: 2px; color: #4dffa6; }
  #geobau .gb-schritte li.jetzt::before { content: "◌"; color: var(--cyan, #ff8a1e); animation: gb-dreh 1s linear infinite; display: inline-block; }
  @keyframes gb-dreh { to { transform: rotate(360deg); } }
  #geobau .gb-balken { height: 3px; border-radius: 2px; background: rgba(255,255,255,.08); overflow: hidden; margin: 6px 0 10px; }
  #geobau .gb-balken i { display: block; height: 100%; width: 30%; background: var(--cyan, #ff8a1e); box-shadow: 0 0 8px var(--cyan, #ff8a1e); animation: gb-lauf 1.3s ease-in-out infinite; }
  @keyframes gb-lauf { from { transform: translateX(-100%); } to { transform: translateX(330%); } }
  #geobau .gb-werte { display: grid; grid-template-columns: 1fr 1fr; grid-auto-flow: dense; gap: 8px; margin: 10px 0; }
  #geobau .gb-wert { border: 1px solid rgba(255, 170, 90, .18); border-radius: 12px; padding: 8px 10px; background: rgba(255, 140, 40, .05); }
  #geobau .gb-wert b { display: block; font-size: 15px; color: #fff; }
  #geobau .gb-wert span { font: 600 10px/1.2 system-ui, sans-serif; letter-spacing: .08em; text-transform: uppercase; color: #d9b48a; }
  #geobau .gb-wert.gross { grid-column: span 2; }
  #geobau .gb-statik { margin: 8px 0; border: 1px solid rgba(255, 170, 90, .18); border-radius: 12px; background: rgba(255, 140, 40, .04); }
  #geobau .gb-statik summary { cursor: pointer; padding: 8px 10px; font: 700 11px/1.2 system-ui, sans-serif; letter-spacing: .12em; text-transform: uppercase; color: #ffb36b; }
  #geobau .gb-statik dl { margin: 0; padding: 0 10px 8px; }
  #geobau .gb-statik dl div { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr); gap: 8px; padding: 5px 0; border-top: 1px solid rgba(255, 255, 255, .06); }
  #geobau .gb-statik dt { font-size: 11.5px; color: #d9b48a; }
  #geobau .gb-statik dd { margin: 0; font-size: 12.5px; color: #fff; font-variant-numeric: tabular-nums; }
  #geobau .gb-skizze { width: 100%; border-radius: 12px; border: 1px solid rgba(80, 160, 255, .3); cursor: zoom-in; display: block; margin: 8px 0; background: #081420; }
  #geobau .gb-knoepfe { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
  #geobau .gb-knoepfe button { flex: 1 1 auto; min-height: 38px; border-radius: 19px; border: 1px solid color-mix(in srgb, var(--cyan, #ff8a1e) 55%, transparent); background: rgba(255, 140, 40, .12); color: inherit; font: 600 13px system-ui, sans-serif; cursor: pointer; padding: 0 12px; }
  #geobau .gb-quelle { font-size: 10.5px; opacity: .55; margin-top: 10px; }
  #geobau .gb-fehler { color: #ffb0a0; }
  #geobau-gross { position: fixed; inset: 0; z-index: 75; background: rgba(0,0,0,.86); display: grid; place-items: center; padding: 16px; cursor: zoom-out; }
  #geobau-gross img { max-width: calc(100vw - 32px); max-height: calc(100vh - 32px); width: auto; height: auto; border-radius: 12px; }
  /* v12.9.0 Planmappe der Bogen-Talbrücke: Blätter wie im Ingenieurbüro, beim Planen erzählt Friday zu jedem Blatt */
  #geobau-mappe { position: fixed; inset: 0; z-index: 76; background: rgba(4,8,14,.96); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; padding: 14px; }
  #geobau-mappe img { max-width: calc(100vw - 28px); max-height: calc(100vh - 130px); border-radius: 10px; box-shadow: 0 0 40px rgba(255,138,30,.25); background: #f8f8f4; animation: gbBlatt .5s ease; }
  @keyframes gbBlatt { from { opacity: 0; transform: translateY(14px) scale(.985); } to { opacity: 1; transform: none; } }
  #geobau-mappe .gm-leiste { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; justify-content: center; }
  #geobau-mappe button { background: rgba(255,138,30,.14); border: 1px solid rgba(255,138,30,.5); color: #ffd9b0; border-radius: 10px; padding: 7px 12px; font: 600 13px system-ui; cursor: pointer; }
  #geobau-mappe button.an { background: rgba(255,138,30,.5); color: #fff; }
  #geobau-mappe .gm-text { color: #ffe7cc; font: 500 15px system-ui; max-width: 900px; text-align: center; min-height: 20px; }
  #geobau .gb-mappe { display: grid; grid-template-columns: repeat(5, 1fr); gap: 6px; margin: 8px 0; }
  #geobau .gb-mappe img { width: 100%; aspect-ratio: 14 / 9; object-fit: cover; border-radius: 6px; background: #f8f8f4; cursor: zoom-in; border: 1px solid rgba(255,138,30,.35); }
  @media (max-width: 900px) {
    #geobau { top: auto; bottom: calc(10px + env(safe-area-inset-bottom, 0px)); right: 10px; left: 10px; width: auto; max-height: 46vh; }
  }`;

  let box = null;
  function bauen() {
    if (box) return box;
    const st = document.createElement("style"); st.textContent = css; document.head.append(st);
    box = document.createElement("div"); box.id = "geobau"; box.className = "hidden"; box.setAttribute("role", "region"); box.setAttribute("aria-label", "Friday baut auf der Karte");
    document.body.append(box);
    return box;
  }

  // ---------- Zustand ----------
  let lauf = 0, aktuell = null; // { id, ergebnis, modelle[], entities[] }
  const warte = (ms) => new Promise((r) => setTimeout(r, ms));
  // v17.4.0: Cesium-Aufgaben (Foto-3D laden, Höhen abfragen, Modell bauen) können ewig warten, wenn Kacheln nicht kommen.
  // Dann hing das Bild und es wurde nie gebaut. Jetzt wartet Friday höchstens ms und baut mit dem Ersatzwert weiter.
  const bis = (p, ms, ersatz = null) => Promise.race([Promise.resolve(p).catch(() => ersatz), warte(ms).then(() => ersatz)]);

  function zeigeLaden(job) {
    bauen().classList.remove("hidden");
    const art = job?.art === "bruecke" ? "BRÜCKE" : job?.art === "seilbahn" ? "SEILBAHN" : job?.art === "abriss" ? "ABRISS" : "HOCHHAUS";
    const s = job?.schritte || [];
    box.innerHTML = `<div class="gb-mini">◆ FRIDAY BAUT HIER · ${art}</div>
      <div class="gb-kopf"><div class="gb-titel">Lage-Analyse</div><button class="gb-zu" type="button" aria-label="Schließen">✕</button></div>
      <div class="gb-balken"><i></i></div>
      <ul class="gb-schritte">${s.map((x, i) => `<li class="${i === s.length - 1 ? "jetzt" : ""}">${esc(x.text)}</li>`).join("") || `<li class="jetzt">Schaue mir die Stelle an</li>`}</ul>`;
    box.querySelector(".gb-zu").onclick = () => weg();
  }

  function zeigeFehler(text) {
    bauen().classList.remove("hidden");
    box.innerHTML = `<div class="gb-mini">◆ FRIDAY BAUT HIER</div><div class="gb-kopf"><div class="gb-titel">Geht hier nicht</div><button class="gb-zu" type="button" aria-label="Schließen">✕</button></div><p class="gb-fehler">${esc(text)}</p>`;
    box.querySelector(".gb-zu").onclick = () => weg();
  }

  async function skizzeUrl(id) {
    try { const r = await F().api(`/api/geobau/${id}/skizze`); if (!r.ok) return null; return URL.createObjectURL(await r.blob()); } catch { return null; }
  }

  async function blattUrls(id, n) {
    const urls = [];
    for (let i = 0; i < n; i++) {
      try { const r = await F().api(`/api/geobau/${id}/skizze?blatt=${i}`); urls.push(r.ok ? URL.createObjectURL(await r.blob()) : null); } catch { urls.push(null); }
    }
    return urls;
  }

  // Planmappe groß: Blätter durchblättern (Pfeile, Wischen, Klick auf Leiste). vortrag = [{ blatt, sagen }] → Friday erzählt dazu.
  function mappe(start = 0, vortrag = null) {
    const urls = aktuell?.blaetter || [], titel = aktuell?.ergebnis?.blaetter || [];
    if (!urls.length) return Promise.resolve();
    document.getElementById("geobau-mappe")?.remove();
    const d = document.createElement("div"); d.id = "geobau-mappe";
    d.innerHTML = `<img alt="Planblatt"><div class="gm-text"></div><div class="gm-leiste">${titel.map((t, i) => `<button type="button" data-i="${i}">${i + 1} · ${esc(t)}</button>`).join("")}<button type="button" data-zu="1">✕ Schließen</button></div>`;
    document.body.append(d);
    let nr = start, aus = false;
    const zeige = (i, text = "") => {
      nr = Math.max(0, Math.min(urls.length - 1, i));
      const img = d.querySelector("img"); img.src = urls[nr] || ""; img.style.animation = "none"; void img.offsetWidth; img.style.animation = "";
      d.querySelectorAll("[data-i]").forEach((b) => b.classList.toggle("an", Number(b.dataset.i) === nr));
      d.querySelector(".gm-text").textContent = text;
    };
    const zu = () => { aus = true; d.remove(); document.removeEventListener("keydown", taste); };
    const taste = (ev) => { if (ev.key === "Escape") zu(); if (ev.key === "ArrowRight") zeige(nr + 1); if (ev.key === "ArrowLeft") zeige(nr - 1); };
    document.addEventListener("keydown", taste);
    d.addEventListener("click", (ev) => { const b = ev.target.closest("button"); if (b?.dataset.zu) zu(); else if (b) zeige(Number(b.dataset.i)); else if (ev.target.tagName === "IMG") zeige(nr + 1 < urls.length ? nr + 1 : 0); });
    let x0 = null;
    d.addEventListener("touchstart", (ev) => { x0 = ev.touches[0].clientX; }, { passive: true });
    d.addEventListener("touchend", (ev) => { if (x0 == null) return; const dx = ev.changedTouches[0].clientX - x0; if (Math.abs(dx) > 50) zeige(nr + (dx < 0 ? 1 : -1)); x0 = null; }, { passive: true });
    zeige(start);
    if (!vortrag) return Promise.resolve();
    // Vortrag: jedes Blatt so lange, wie Friday dazu spricht; Schließen bricht ab, dann geht der Bau weiter
    return (async () => {
      for (const v of vortrag) {
        if (aus) return;
        zeige(v.blatt, v.sagen || "");
        await Promise.all([v.sagen ? sag(v.sagen) : null, warte(v.sagen ? 1200 : 2600)]);
      }
      if (!aus) zu();
    })();
  }

  // v12.9.0 Bauherrenmodus: unten im Tal stehen und hochschauen, Abendlicht, langsamer Schwenk
  async function bauherr() {
    const v = await viewerBereit(), C = window.Cesium, e = aktuell?.ergebnis, b = aktuell?.blick;
    if (!v || !e || !b) { F().say?.("Erst bauen, dann zeige ich sie dir von unten."); return; }
    W3()?.rundflugStopp?.();
    try {
      const az = 255 * Math.PI / 180, el = 9 * Math.PI / 180; // tiefe Abendsonne aus Westsüdwest
      const mm = C.Transforms.eastNorthUpToFixedFrame(b.mitte);
      const dir = C.Matrix4.multiplyByPointAsVector(mm, new C.Cartesian3(-Math.sin(az) * Math.cos(el), -Math.cos(az) * Math.cos(el), -Math.sin(el)), new C.Cartesian3());
      C.Cartesian3.normalize(dir, dir);
      v.scene.light = new C.DirectionalLight({ direction: dir, intensity: 2.0, color: C.Color.fromCssColorString("#ffd6a8") });
    } catch { /* egal */ }
    const k = e.karte, gr = b.gr, unten = (k.talGrund ?? -(e.werte?.deck || 30)) + 2;
    const tiefe = (e.werte?.deck || 30) - unten;
    // Standpunkt: im Tal, seitlich neben der Achse, Blick schräg nach oben
    const kugel = new C.BoundingSphere(b.mitte, gr / 2), range = Math.max(120, gr * 0.6);
    const pitch = Math.min(28, Math.atan2(tiefe * 0.6, range) * 180 / Math.PI);
    await flug(v, kugel, (k.achse || 0) + 90, pitch, range, 3.5);
    const C0 = C.Math.toRadians((k.achse || 0) + 90), t0 = performance.now(), dauer = 26000;
    let stopp = false; const halt = () => { stopp = true; };
    for (const t of ["pointerdown", "wheel", "touchstart"]) v.canvas.addEventListener(t, halt, { once: true, passive: true });
    await new Promise((ok) => {
      const bild = (t) => {
        if (stopp || v.isDestroyed() || !aktuell) return ok();
        const x = Math.min(1, (t - t0) / dauer);
        v.camera.lookAt(kugel.center, new C.HeadingPitchRange(C0 + Math.sin(x * Math.PI) * 0.7, C.Math.toRadians(pitch), range));
        v.scene.requestRender();
        if (x < 1) requestAnimationFrame(bild); else ok();
      };
      requestAnimationFrame(bild);
    });
    try { v.camera.lookAtTransform(C.Matrix4.IDENTITY); } catch { /* egal */ }
  }

  function zeigeErgebnis(job, skizze) {
    const e = job.ergebnis;
    bauen().classList.remove("hidden");
    const art = e.art === "bruecke" ? "BRÜCKE" : e.art === "seilbahn" ? "SEILBAHN" : e.art === "abriss" ? "ABRISS" : e.art === "tunnel" ? "TUNNEL" : "HOCHHAUS";
    const lageZeilen = [];
    if (e.lage?.gewaesser) {
            if (e.lage.schiff) lageZeilen.push(["Schifffahrt", e.lage.schiff.klasse ? `Klasse ${e.lage.schiff.klasse} · ${e.lage.schiff.schiff}` : e.lage.schiff.schiff]);
      if (e.lage.pegel?.wert != null) lageZeilen.push(["Pegel", `${e.lage.pegel.name}: ${e.lage.pegel.wert} ${e.lage.pegel.einheit}`]);
      if (e.lage.bruecken?.[0]) lageZeilen.push(["Nächste Brücke", `${e.lage.bruecken[0].name || e.lage.bruecken[0].art} · ${e.lage.bruecken[0].d} m`]);
    }
    const kz = [...lageZeilen.map(([label, wert]) => ({ label, wert, lage: true })), ...(e.kennzahlen || [])];
    box.innerHTML = `<div class="gb-mini">◆ FRIDAY BAUT HIER · ${art}</div>
      <div class="gb-kopf"><div class="gb-titel">${esc(e.titel || "")}</div><button class="gb-zu" type="button" aria-label="Schließen">✕</button></div>
      <div class="gb-ort">${esc(e.ort?.name || "")}</div>
      <div class="gb-werte">${kz.map((k) => `<div class="gb-wert ${String(k.wert).length > 26 ? "gross" : ""}"><span>${esc(k.label)}</span><b>${esc(k.wert)}</b></div>`).join("")}</div>
      ${(e.statik || []).map((g) => `<details class="gb-statik" open><summary>${esc(g.titel)}</summary><dl>${(g.zeilen || []).map((z) => `<div><dt>${esc(z.label)}</dt><dd>${esc(z.wert)}</dd></div>`).join("")}</dl></details>`).join("")}
      ${aktuell?.blaetter?.length ? `<div class="gb-mappe">${aktuell.blaetter.map((u, i) => `<img alt="Blatt ${i + 1}" data-blatt="${i}" src="${u || ""}">`).join("")}</div>` : skizze ? `<img class="gb-skizze" alt="Skizze" src="${skizze}">` : ""}
      <div class="gb-knoepfe">
        ${aktuell?.blaetter?.length ? `<button type="button" data-k="mappe">📐 Planmappe (${aktuell.blaetter.length} Blätter)</button><button type="button" data-k="bauherr">🏞 Bauherrenmodus</button>` : ""}
        ${e.werkstattId ? `<button type="button" data-k="werkstatt">🛠 Bauschritte</button>` : ""}
        ${skizze && !aktuell?.blaetter?.length ? `<button type="button" data-k="skizze">✏️ Skizze groß</button>` : ""}
        <button type="button" data-k="nochmal">🔄 Nochmal ansehen</button>
        ${e.art !== "abriss" && e.art !== "tunnel" ? `<button type="button" data-k="video">🎬 Zeitraffer-Video</button>` : ""}
        ${e.art === "tunnel" && e.bau ? `<button type="button" data-k="tunnelbau">🖥 Querschnitt im Fenster</button>` : ""}
        <button type="button" data-k="weg">✕ Entfernen</button>
      </div>
      <div class="gb-quelle">Daten: ${esc((e.quellen || []).join(", "))}</div>`;
    box.querySelector(".gb-zu").onclick = () => weg();
    box.querySelectorAll("[data-k]").forEach((b) => b.addEventListener("click", () => {
      const k = b.dataset.k;
      if (k === "weg") weg();
      if (k === "werkstatt") werkstatt();
      if (k === "nochmal") hinfliegen(e);
      if (k === "video") zeitraffer();
      if (k === "tunnelbau") window.FridayTunnelbau?.starte(e);
      if (k === "skizze") gross(skizze);
      if (k === "mappe") mappe(0);
      if (k === "bauherr") bauherr();
    }));
    box.querySelectorAll("[data-blatt]").forEach((im) => im.addEventListener("click", () => mappe(Number(im.dataset.blatt))));
    box.querySelector(".gb-skizze")?.addEventListener("click", () => gross(skizze));
  }

  function gross(url) {
    if (!url) return;
    const d = document.createElement("div"); d.id = "geobau-gross"; d.innerHTML = `<img alt="Skizze" src="${url}">`;
    d.addEventListener("click", () => d.remove());
    document.body.append(d);
  }

  // ---------- 3D-Modell aus dem Bauplan (glTF/GLB im Browser) ----------
  const COLORS = { cyan: 0x4fd8ff, weiss: 0xf2f6ff, rot: 0xd8453a, orange: 0xff8a1e, gelb: 0xffd84d, gruen: 0x4d9a66, blau: 0x3d7dff, lila: 0xb57bff, grau: 0x9aa4b2, schwarz: 0x2a2f38, glas: 0x8fc8e8, chrom: 0xd8e2ee, braun: 0x8a6440, hellorange: 0xffc078, alu: 0xcfd6de, gummi: 0x26282c };
  const MATS = {
    stahl_rot: [0xb8432b, 0.6, 0.45], stahl_weiss: [0xf0f0ee, 0.5, 0.4], stahl_grau: [0x868d95, 0.7, 0.45], stahl_gruen: [0x3e6a4a, 0.5, 0.5],
    beton: [0xb3aea4, 0, 0.9], beton_hell: [0xd4d0c6, 0, 0.85], asphalt: [0x303236, 0, 0.95], markierung: [0xf4f4f0, 0, 0.8], seil: [0xc9d1da, 0.9, 0.3], edelstahl: [0xd0d6dc, 0.9, 0.25],
    metall_schwarz: [0x25272b, 0.6, 0.5], licht: [0xfff6dc, 0, 0.4], holz_dunkel: [0x6b4a2e, 0, 0.8], schotter: [0x8a857c, 0, 1], stein: [0xa59d8f, 0, 0.9], alu: [0xc9ced4, 0.85, 0.3],
    granit: [0x8e8c88, 0, 0.7], asphalt_rot: [0x8a3b2e, 0, 0.92], scheibe: [0x0d1014, 0.3, 0.06], gummi: [0x1d1f23, 0, 0.92], plane: [0xe7e8ea, 0, 0.85], rueck: [0xb81e16, 0, 0.5],
  };
  // Struktur in echter Größe (1 Kachel = 4 m): Schalungsfugen im Beton, Körnung im Asphalt, Walzspuren im Stahl
  const STRUKTUR = { beton: "beton", beton_hell: "beton", asphalt: "asphalt", asphalt_rot: "asphalt", granit: "korn", stahl_weiss: "stahl", stahl_grau: "stahl", stahl_rot: "stahl", stahl_gruen: "stahl", schotter: "korn", stein: "korn" };
  const texCache = new Map(), fotoCache = new Map();
  // v10.5.0: echte Oberflächen-Fotos (Poly Haven, CC0) über den eigenen Server. Helligkeit wird angeglichen,
  // damit die Materialfarbe (z. B. roter Radweg) stimmt – das Foto bringt Körnung, Flecken, Fugen.
  let texturenLaden = null;
  function fotoTexturen() { return (texturenLaden ??= fotoTexturenHolen().catch(() => { texturenLaden = null; })); }
  async function fotoTexturenHolen() {
    await Promise.all(["beton", "asphalt", "korn", "stahl"].map(async (art) => {
      if (fotoCache.has(art)) return;
      fotoCache.set(art, null);
      try {
        const r = await F().api(`/api/texturen/${art}`);
        if (!r.ok) return;
        const bild = await createImageBitmap(await r.blob());
        const c = document.createElement("canvas"); c.width = c.height = 512;
        const g = c.getContext("2d"); g.drawImage(bild, 0, 0, 512, 512);
        const d = g.getImageData(0, 0, 512, 512), px = d.data;
        let summe = 0; for (let i = 0; i < px.length; i += 4) summe += 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
        const k = 236 / Math.max(20, summe / (px.length / 4));
        for (let i = 0; i < px.length; i += 4) {
          const l = 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
          for (let j = 0; j < 3; j++) px[i + j] = Math.min(255, (l * 0.7 + px[i + j] * 0.3) * k);
        }
        g.putImageData(d, 0, 0);
        const bin = atob(c.toDataURL("image/jpeg", 0.86).split(",")[1]), u8 = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
        fotoCache.set(art, u8);
      } catch { /* bleibt gezeichnet */ }
    }));
  }
  function strukturBild(art) {
    const f = fotoCache.get(art);
    return f ? { daten: f, typ: "image/jpeg" } : { daten: strukturPng(art), typ: "image/png" };
  }
  function strukturPng(art) {
    if (texCache.has(art)) return texCache.get(art);
    const c = document.createElement("canvas"); c.width = c.height = 256;
    const g = c.getContext("2d"), r = (a, b) => a + Math.random() * (b - a);
    g.fillStyle = "#ececec"; g.fillRect(0, 0, 256, 256);
    const flecken = (n, gr, alpha, hell) => { for (let i = 0; i < n; i++) { const v = Math.round(r(hell ? 200 : 150, hell ? 255 : 215)); g.fillStyle = `rgba(${v},${v},${v},${alpha})`; g.beginPath(); g.arc(r(0, 256), r(0, 256), r(gr * 0.3, gr), 0, 7); g.fill(); } };
    if (art === "beton") {
      flecken(160, 26, 0.08, false); flecken(120, 18, 0.08, true); flecken(2600, 1.2, 0.35, false);
      g.strokeStyle = "rgba(120,120,120,.55)"; g.lineWidth = 1.4; // Schalungsfugen alle 2 m, Ankerlöcher
      for (const k of [0, 128]) { g.beginPath(); g.moveTo(0, k + 0.5); g.lineTo(256, k + 0.5); g.stroke(); g.beginPath(); g.moveTo(k + 0.5, 0); g.lineTo(k + 0.5, 256); g.stroke(); }
      g.fillStyle = "rgba(90,90,90,.6)"; for (const x of [32, 96, 160, 224]) for (const y of [32, 96, 160, 224]) { g.beginPath(); g.arc(x, y, 1.6, 0, 7); g.fill(); }
      g.fillStyle = "rgba(110,110,110,.10)"; for (let i = 0; i < 14; i++) g.fillRect(r(0, 256), r(0, 200), r(2, 5), r(30, 90)); // Wasserläufe
    } else if (art === "asphalt") {
      flecken(5200, 1.1, 0.5, false); flecken(1800, 1, 0.45, true); flecken(40, 30, 0.05, false);
    } else if (art === "korn") {
      flecken(3800, 1.6, 0.45, false); flecken(1400, 1.3, 0.5, true);
    } else {
      flecken(90, 30, 0.05, false); g.fillStyle = "rgba(160,160,160,.08)"; for (let i = 0; i < 60; i++) g.fillRect(0, r(0, 256), 256, r(0.5, 2));
    }
    const b64 = c.toDataURL("image/png").split(",")[1], bin = atob(b64), u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    texCache.set(art, u8);
    return u8;
  }
  function materialVon(p) {
    // v17.9.0 eigene Farbe/Durchsicht (Meerwasser, Meeresboden, Graben beim Tunnel)
    if (p.mat === "eigen" && Number.isFinite(p.hex)) { const al = Math.max(0.05, Math.min(1, Number(p.alpha) || 1)); return { key: `e_${p.hex}_${al}_${p.rau}_${p.metall}`, farbe: p.hex, metall: Number(p.metall) || 0, rau: Number.isFinite(p.rau) ? p.rau : 0.9, alpha: al }; }
    if (p.farbe === "glas") return { key: "glas", farbe: 0x86bfe0, metall: 0.1, rau: 0.05, alpha: 0.55 };
    if (p.mat === "gitter") return { key: "gitter", farbe: 0x3a3f45, metall: 0.5, rau: 0.5, alpha: 0.5 }; // Füllstäbe von weitem
    if (p.mat === "autolack") return { key: `lack_${p.farbe}`, farbe: COLORS[p.farbe] ?? 0x9aa4b2, metall: 0.55, rau: 0.28, alpha: 1 };
    const m = MATS[p.mat];
    if (m) return { key: p.mat, farbe: m[0], metall: m[1], rau: m[2], alpha: 1, leuchten: p.mat === "licht" ? [1, 0.95, 0.8] : p.mat === "rueck" ? [0.9, 0.1, 0.05] : null, struktur: STRUKTUR[p.mat] };
    return { key: `f_${p.farbe}`, farbe: COLORS[p.farbe] ?? 0x9aa4b2, metall: 0.1, rau: 0.7, alpha: 1 };
  }
  function geometrie(THREE, p) {
    const v = (a, i, d) => (Array.isArray(a) && Number.isFinite(a[i]) ? Math.max(0.005, a[i]) : d);
    let geo = null, pos = p.pos || [0, 0, 0];
    if (p.form === "box") geo = new THREE.BoxGeometry(v(p.groesse, 0, 1), v(p.groesse, 1, 1), v(p.groesse, 2, 1));
    else if (p.form === "kugel") geo = new THREE.SphereGeometry(p.radius || 0.5, 18, 12);
    else if (p.form === "zylinder") {
      const r1 = Math.max(0.002, Number(p.radius) || 0.3), r2 = Number.isFinite(p.radius2) ? Math.max(0, p.radius2) : r1;
      geo = new THREE.CylinderGeometry(r2, r1, p.hoehe || 1, 22);
      if (p.achse === "x") geo.rotateZ(Math.PI / 2);
      if (p.achse === "z") geo.rotateX(Math.PI / 2);
    } else if (p.form === "rohr" && Array.isArray(p.punkte) && p.punkte.length >= 2) {
      const path = new THREE.CurvePath();
      for (let i = 1; i < p.punkte.length; i++) path.add(new THREE.LineCurve3(new THREE.Vector3(...p.punkte[i - 1]), new THREE.Vector3(...p.punkte[i])));
      geo = new THREE.TubeGeometry(path, Math.max(2, Math.min(80, (p.punkte.length - 1) * 2)), Math.max(0.02, (p.dicke || 0.05) / 2), (p.dicke || 0) > 0.5 ? 20 : 10, false);
      pos = [0, 0, 0];
    } else if (p.form === "profil") {
      const pts = (p.punkte2d || []).filter((q) => Array.isArray(q) && Number.isFinite(q[0]) && Number.isFinite(q[1]));
      if (pts.length < 3) return null;
      const breite = Math.max(0.02, Number(p.breite) || 1);
      geo = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), { depth: breite, bevelEnabled: false });
      geo.translate(0, 0, -breite / 2);
      pos = [0, 0, Array.isArray(p.pos) && Number.isFinite(p.pos[2]) ? p.pos[2] : 0];
    } else if (p.form === "flaeche") {
      const pts = (p.punkte2d || []).filter((q) => Array.isArray(q) && Number.isFinite(q[0]) && Number.isFinite(q[1]));
      if (pts.length < 3) return null;
      const d = Math.max(0.01, Number(p.dicke) || 0.1);
      geo = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z))), { depth: d, bevelEnabled: false });
      geo.translate(0, 0, -d / 2); geo.rotateX(-Math.PI / 2);
    }
    if (!geo) return null;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    if (Array.isArray(p.drehung)) q.setFromEuler(new THREE.Euler(...p.drehung.map((d) => (Number(d) || 0) * Math.PI / 180)));
    const sk = Array.isArray(p.skala) && p.skala.length === 3 && p.skala.every((k) => Number.isFinite(k) && k > 0) ? new THREE.Vector3(...p.skala) : new THREE.Vector3(1, 1, 1);
    m.compose(new THREE.Vector3(...pos), q, sk);
    geo.applyMatrix4(m);
    if (!geo.attributes.normal) geo.computeVertexNormals();
    return geo;
  }

  /** Teile → GLB (ArrayBuffer). Koordinaten gleich in Ost/Nord/Oben um den Ursprung (achse = Kompassrichtung der Plan-X-Achse). */
  function glb(teile, achse) {
    const THREE = window.THREE;
    const b = (achse || 0) * Math.PI / 180, sb = Math.sin(b), cb = Math.cos(b);
    const gruppen = new Map();
    for (const p of teile) {
      const geo = geometrie(THREE, p);
      if (!geo) continue;
      const mat = materialVon(p);
      const g = gruppen.get(mat.key) || { mat, pos: [], nor: [], uv: [], idx: [], n: 0 };
      const P = geo.attributes.position, N = geo.attributes.normal;
      for (let i = 0; i < P.count; i++) {
        const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
        g.pos.push(x * sb + z * cb, x * cb - z * sb, y); // Ost, Nord, Oben
        const nx = N.getX(i), ny = N.getY(i), nz = N.getZ(i);
        g.nor.push(nx * sb + nz * cb, nx * cb - nz * sb, ny);
        // Würfel-Projektion in Metern: Struktur liegt in echter Größe auf jeder Fläche (4 m je Kachel)
        const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
        if (ay >= ax && ay >= az) g.uv.push(x / 4, z / 4); else if (ax >= az) g.uv.push(z / 4, y / 4); else g.uv.push(x / 4, y / 4);
      }
      if (geo.index) for (let i = 0; i < geo.index.count; i++) g.idx.push(g.n + geo.index.getX(i));
      else for (let i = 0; i < P.count; i++) g.idx.push(g.n + i);
      g.n += P.count;
      gruppen.set(mat.key, g);
      geo.dispose();
    }
    if (!gruppen.size) return null;
    const json = { asset: { version: "2.0", generator: "F.R.Ai.D.A.Y Geo-Bau" }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }], meshes: [{ primitives: [] }], materials: [], accessors: [], bufferViews: [], buffers: [{ byteLength: 0 }] };
    const stuecke = [], bilder = new Map();
    let laenge = 0;
    const ansicht = (arr, target) => {
      const buf = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
      json.bufferViews.push({ buffer: 0, byteOffset: laenge, byteLength: buf.byteLength, ...(target ? { target } : {}) });
      stuecke.push(buf); laenge += buf.byteLength;
      const pad = (4 - (laenge % 4)) % 4; if (pad) { stuecke.push(new Uint8Array(pad)); laenge += pad; }
      return json.bufferViews.length - 1;
    };
    for (const g of gruppen.values()) {
      const pos = new Float32Array(g.pos), nor = new Float32Array(g.nor), idx = new Uint32Array(g.idx);
      const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], pos[i + k]); max[k] = Math.max(max[k], pos[i + k]); }
      const a0 = json.accessors.push({ bufferView: ansicht(pos, 34962), componentType: 5126, count: pos.length / 3, type: "VEC3", min, max }) - 1;
      const a1 = json.accessors.push({ bufferView: ansicht(nor, 34962), componentType: 5126, count: nor.length / 3, type: "VEC3" }) - 1;
      const a2 = json.accessors.push({ bufferView: ansicht(idx, 34963), componentType: 5125, count: idx.length, type: "SCALAR" }) - 1;
      const a3 = json.accessors.push({ bufferView: ansicht(new Float32Array(g.uv), 34962), componentType: 5126, count: g.uv.length / 2, type: "VEC2" }) - 1;
      const c = g.mat.farbe, lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
      const m = { pbrMetallicRoughness: { baseColorFactor: [lin((c >> 16) & 255), lin((c >> 8) & 255), lin(c & 255), g.mat.alpha], metallicFactor: g.mat.metall, roughnessFactor: g.mat.rau }, doubleSided: true };
      if (g.mat.alpha < 1) m.alphaMode = "BLEND";
      if (g.mat.leuchten) m.emissiveFactor = g.mat.leuchten;
      if (g.mat.struktur) {
        try {
          if (!bilder.has(g.mat.struktur)) {
            json.images = json.images || []; json.textures = json.textures || []; json.samplers = json.samplers || [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }];
            const sb = strukturBild(g.mat.struktur);
            json.images.push({ bufferView: ansicht(sb.daten), mimeType: sb.typ });
            json.textures.push({ sampler: 0, source: json.images.length - 1 });
            bilder.set(g.mat.struktur, json.textures.length - 1);
          }
          m.pbrMetallicRoughness.baseColorTexture = { index: bilder.get(g.mat.struktur) };
          m.pbrMetallicRoughness.baseColorFactor = m.pbrMetallicRoughness.baseColorFactor.map((v, i) => (i < 3 ? Math.min(1, v * 1.08) : v));
        } catch { /* ohne Struktur */ }
      }
      json.materials.push(m);
      json.meshes[0].primitives.push({ attributes: { POSITION: a0, NORMAL: a1, TEXCOORD_0: a3 }, indices: a2, material: json.materials.length - 1 });
    }
    json.buffers[0].byteLength = laenge;
    const enc = new TextEncoder();
    let js = enc.encode(JSON.stringify(json));
    const jpad = (4 - (js.byteLength % 4)) % 4;
    if (jpad) { const t = new Uint8Array(js.byteLength + jpad); t.set(js); t.fill(0x20, js.byteLength); js = t; }
    const total = 12 + 8 + js.byteLength + 8 + laenge;
    const out = new ArrayBuffer(total), dv = new DataView(out), u8 = new Uint8Array(out);
    dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, total, true);
    dv.setUint32(12, js.byteLength, true); dv.setUint32(16, 0x4e4f534a, true); u8.set(js, 20);
    let o = 20 + js.byteLength;
    dv.setUint32(o, laenge, true); dv.setUint32(o + 4, 0x004e4942, true); o += 8;
    for (const s of stuecke) { u8.set(s, o); o += s.byteLength; }
    return out;
  }
  window.FridayGeobauGlb = glb; // für Tests
  window.FridayGeobauTunnelTest = (e) => { const nr = ++lauf; aktuell = { id: "test", ergebnis: e, modelle: [], entities: [] }; return tunnelZeigen(e, nr); }; // für Tests

  async function viewerBereit(ms = 20000) {
    const t0 = performance.now();
    while (performance.now() - t0 < ms) {
      const v = W3()?._viewer?.();
      if (v && window.Cesium && !v.isDestroyed?.()) return v;
      await warte(250);
    }
    return null;
  }

  async function bodenHoehe(v, lat, lon, ersatz) {
    const C = window.Cesium;
    if (v.terrainProvider instanceof C.EllipsoidTerrainProvider) return 0; // Gelände lädt nicht → flache Erde, Modell auf 0
    try {
      const [c] = await C.sampleTerrainMostDetailed(v.terrainProvider, [C.Cartographic.fromDegrees(lon, lat)]);
      if (Number.isFinite(c?.height)) return c.height;
    } catch { /* weiter */ }
    return Number.isFinite(ersatz) ? ersatz : 0;
  }

  function hinfliegen(e) {
    const k = e.karte;
    if (e.art === "tunnel") { tunnelFlug(e).catch(() => {}); return; }
    W3()?.fliege({ lat: k.lat, lon: k.lon, radius: k.radius || 300, name: e.titel || "", nah: true });
  }

  // ---------- v16.2.0 Tunnel: Röhre unter Meer und Erde, sichtbar durch den Boden (Röntgenblick) ----------
  async function tunnelFlug(e) {
    const v = await viewerBereit(), C = window.Cesium;
    if (!v) return;
    const pts = (e.karte.linie || []).map(([lo, la, z]) => C.Cartesian3.fromDegrees(lo, la, Math.max(z, 0)));
    if (!pts.length) return;
    const kugel = C.BoundingSphere.fromPoints(pts);
    W3()?.rundflugStopp?.();
    await new Promise((ok) => v.camera.flyToBoundingSphere(kugel, { offset: new C.HeadingPitchRange(C.Math.toRadians((e.karte.achse || 0) + 90), C.Math.toRadians(-32), Math.max(2500, kugel.radius * 2.4)), duration: 3, complete: ok, cancel: ok }));
  }
  // ---------- v17.9.0 Tunnel direkt im Globus bauen ----------
  // Kevin: „Kannst du machen, dass sie das in den Globus baut und man das in dem Meer sieht und nicht in so ein extra Fenster?“
  // Die Erde wird durchsichtig (Röntgenblick), ein Schnitt durchs echte Meer zeigt Wasser, Meeresboden und Graben,
  // dann werden die Betonelemente eingeschwommen und abgesenkt (bzw. die Bohrmaschinen bohren die Röhren).
  // Zum Schluss fliegt die Kamera in den Tunnel hinein. Das Three.js-Fenster gibt es nur noch per Knopf.
  function tunnelRahmen(C, k) {
    const mm = C.Transforms.eastNorthUpToFixedFrame(C.Cartesian3.fromDegrees(k.lon, k.lat, 0));
    const inv = C.Matrix4.inverseTransformation(mm, new C.Matrix4());
    const b = (k.achse || 0) * Math.PI / 180, sb = Math.sin(b), cb = Math.cos(b);
    // Plan-Koordinaten wie glb(): x = Tunnelachse, y = oben, z = quer (+z zeigt nach achse + 90°)
    const plan = (lon, lat, z) => { const p = C.Matrix4.multiplyByPoint(inv, C.Cartesian3.fromDegrees(lon, lat, z), new C.Cartesian3()); return [p.x * sb + p.y * cb, p.z, p.x * cb - p.y * sb]; };
    const welt = ([x, y, z]) => C.Matrix4.multiplyByPoint(mm, new C.Cartesian3(x * sb + z * cb, x * cb - z * sb, y), new C.Cartesian3());
    return { mm, plan, welt };
  }
  // Achse als Polylinie mit Stationierung; punkt(s) gibt Lage + Richtung bei s Metern
  function tunnelAchse(pts) {
    const s = [0];
    for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + Math.hypot(...[0, 1, 2].map((j) => pts[i][j] - pts[i - 1][j])));
    const L = s.at(-1);
    const punkt = (d) => {
      d = Math.max(0, Math.min(L, d));
      let i = 1; while (i < s.length - 1 && s[i] < d) i++;
      const a = pts[i - 1], b = pts[i], t = (d - s[i - 1]) / ((s[i] - s[i - 1]) || 1);
      const dir = [0, 1, 2].map((j) => b[j] - a[j]), n = Math.hypot(...dir) || 1;
      return { p: [0, 1, 2].map((j) => a[j] + (b[j] - a[j]) * t), d: dir.map((x) => x / n) };
    };
    const stueck = (d0, d1) => { const out = [punkt(d0).p]; for (let i = 0; i < s.length; i++) if (s[i] > d0 && s[i] < d1) out.push(pts[i]); out.push(punkt(d1).p); return out; };
    return { L, s, punkt, stueck };
  }
  const drehAus = (d) => [0, (Math.atan2(-d[2], d[0]) * 180) / Math.PI, (Math.atan2(d[1], Math.hypot(d[0], d[2])) * 180) / Math.PI];
  // Kasten entlang der Achse: Mitte bei s, Länge l, Höhe h, Breite w, seitlich versetzt um q (quer), oben versetzt um o
  function achsKasten(A, s, l, h, w, extra = {}, q = 0, o = 0) {
    const { p, d } = A.punkt(s), r = drehAus(d);
    // seitlicher Versatz quer zur Achse (waagerecht), Höhenversatz senkrecht zur Achse
    const qv = [d[2], 0, -d[0]].map((x) => x / (Math.hypot(d[0], d[2]) || 1)), ov = [-d[0] * d[1], d[0] * d[0] + d[2] * d[2], -d[2] * d[1]].map((x, _, a) => x / (Math.hypot(...a) || 1));
    return { form: "box", groesse: [l, h, w], pos: [0, 1, 2].map((j) => p[j] - qv[j] * q + ov[j] * o), drehung: r, ...extra };
  }
  const eigen = (hex, alpha = 1, rau = 0.9, metall = 0) => ({ mat: "eigen", hex, alpha, rau, metall });

  async function tunnelModell(v, rahmen, teile, offset) {
    const C = window.Cesium;
    const daten = glb(teile, aktuell?.ergebnis?.karte?.achse || 0);
    if (!daten) return null;
    const url = URL.createObjectURL(new Blob([daten], { type: "model/gltf-binary" }));
    try {
      const mm = offset ? C.Matrix4.multiply(rahmen.mm, C.Matrix4.fromTranslation(offset), new C.Matrix4()) : rahmen.mm;
      const m = await bis(C.Model.fromGltfAsync({ url, modelMatrix: mm, upAxis: C.Axis.Z, forwardAxis: C.Axis.X, shadows: C.ShadowMode.DISABLED }), 20000);
      if (!m || !aktuell || v.isDestroyed()) { URL.revokeObjectURL(url); return null; }
      v.scene.primitives.add(m);
      aktuell.modelle.push({ m, url });
      v.scene.requestRender();
      return m;
    } catch (err) { console.warn("Geo-Bau Tunnel-Modell:", err); URL.revokeObjectURL(url); return null; }
  }
  function tunnelModellWeg(v, m) {
    if (!m || !aktuell) return;
    const i = aktuell.modelle.findIndex((x) => x.m === m);
    if (i >= 0) { const [x] = aktuell.modelle.splice(i, 1); try { v.scene.primitives.remove(x.m); } catch { /* egal */ } URL.revokeObjectURL(x.url); }
  }
  function roentgen(v, an) {
    const C = window.Cesium, g = v.scene.globe, sc = v.scene.screenSpaceCameraController;
    if (an) {
      if (!aktuell.altGlobus) aktuell.altGlobus = { tr: g.translucency.enabled, fa: g.translucency.frontFaceAlphaByDistance, ba: g.translucency.backFaceAlpha, coll: sc.enableCollisionDetection, unter: g.undergroundColor };
      g.translucency.enabled = true;
      g.translucency.frontFaceAlphaByDistance = new C.NearFarScalar(800, 0.12, 120000, 0.5);
      g.translucency.backFaceAlpha = 0.25;
      g.undergroundColor = C.Color.fromCssColorString("#0b1a2a");
      sc.enableCollisionDetection = false; // Kamera darf unter den Meeresspiegel, in den Tunnel hinein
    } else if (aktuell?.altGlobus) {
      const a = aktuell.altGlobus;
      g.translucency.enabled = a.tr; g.translucency.frontFaceAlphaByDistance = a.fa; g.translucency.backFaceAlpha = a.ba; g.undergroundColor = a.unter; sc.enableCollisionDetection = a.coll;
      aktuell.altGlobus = null;
    }
    v.scene.requestRender();
  }
  function kamera(v, rahmen, p, heading, pitch, range, dauer = 2.4) {
    const C = window.Cesium;
    return flug(v, new C.BoundingSphere(rahmen.welt(p), 1), heading, pitch, range, handy() ? Math.min(dauer, 1.8) : dauer);
  }
  // Teile für Wasser, Meeresboden und Graben (Längsschnitt quer zur Achse ausgezogen)
  function meerTeile(rahmen, k, A, w) {
    const g = (k.gelaende || []).filter((p) => p.every(Number.isFinite));
    if (g.length < 2) return { wasser: [], boden: [], graben: [], verfuellung: [] };
    const W = Math.min(1600, Math.max(420, A.L * 0.05)), halb = w / 2 + 25;
    const oben = g.map(([lo, la]) => rahmen.plan(lo, la, 0)), grund = g.map(([lo, la, z]) => rahmen.plan(lo, la, z));
    const tiefst = Math.min(...g.map((p) => p[2]), ...((k.linie || []).map((p) => p[2]))) - 30;
    const unten = g.map(([lo, la]) => rahmen.plan(lo, la, tiefst));
    const profil = (top, bot) => [...top.map((p) => [p[0], p[1]]), ...bot.slice().reverse().map((p) => [p[0], p[1]])];
    // Wasser nur dort, wo Meer ist (zusammenhängende Stücke)
    const wasser = [];
    let st = -1;
    for (let i = 0; i <= g.length; i++) {
      const m = i < g.length && g[i][3] === 1 && g[i][2] < -0.5;
      if (m && st < 0) st = i;
      if (!m && st >= 0) {
        const a = Math.max(0, st - 1), b = Math.min(g.length - 1, i);
        if (b - a >= 1) wasser.push({ form: "profil", punkte2d: profil(oben.slice(a, b + 1), grund.slice(a, b + 1).map((p, j) => (g[a + j][3] === 1 ? p : oben[a + j]))), breite: W / 2 + halb, pos: [0, 0, (W / 2 - halb) / 2], ...eigen(0x1f7fd0, 0.36, 0.6, 0), name: "Meerwasser" });
        st = -1;
      }
    }
    const hinten = W / 2 - halb;
    const boden = [
      // hinter der Achse: massiver Meeresboden (Sand und Mergel) als Schnitt, vorn nur eine dünne Schicht
      { form: "profil", punkte2d: profil(grund, unten), breite: hinten, pos: [0, 0, halb + hinten / 2], ...eigen(0xd8bf7f, 1, 0.95), name: "Meeresboden Schnitt" },
    ];
    // Graben: vom Meeresboden bis 1,5 m unter die Tunnelsohle
    const achsZ = new Map((k.linie || []).map((a) => [`${a[0]},${a[1]}`, a[2]]));
    const sohle = g.map((p) => { const z = achsZ.get(`${p[0]},${p[1]}`); return Number.isFinite(z) ? Math.min(p[2], z - (k.durchmesser || 9) / 2 - 1.5) : p[2]; });
    const grabenUnten = g.map(([lo, la], i) => rahmen.plan(lo, la, sohle[i]));
    const graben = [{ form: "profil", punkte2d: profil(grund, grabenUnten), breite: w + 40, pos: [0, 0, 0], ...eigen(0x3b2c1c, 0.55, 1), name: "Graben" }];
    const verfuellung = [
      { form: "profil", punkte2d: profil(grund.map((p) => [p[0], p[1] + 1.2, p[2]]), grabenUnten), breite: w + 40, pos: [0, 0, 0], ...eigen(0xb59d68, 0.42, 1), name: "Rückverfüllung" },
      { form: "profil", punkte2d: profil(grund.map((p) => [p[0], p[1] + 1.2, p[2]]), grund), breite: w + 44, pos: [0, 0, 0], ...eigen(0x77736b, 0.8, 0.9), name: "Steinschutz 1,2 m" },
    ];
    return { wasser, boden, graben, verfuellung, W };
  }
  // Ein Absenkelement von außen: Beton, Segmentfugen alle 24 m, Gina-Dichtung an der Stirn
  function elementTeile(A, s0, el, h, w) {
    const t = [], m = s0 + el / 2;
    t.push(achsKasten(A, m, el - 0.7, h, w, { mat: "beton", name: "Absenkelement" }));
    for (let x = 24; x < el - 1; x += 24) t.push(achsKasten(A, s0 + x, 0.25, h + 0.06, w + 0.06, { mat: "metall_schwarz", name: "Segmentfuge" }));
    t.push(achsKasten(A, s0 + el - 0.35, 0.7, h - 0.6, w - 0.6, { mat: "gummi", name: "Gina-Dichtung" }));
    return t;
  }
  // Ponton mit Absenkturm über dem Element (fährt mit ihm nach unten)
  function pontonTeile(A, s, h, w, el) {
    const t = [];
    for (const f of [-0.32, 0.32]) {
      t.push(achsKasten(A, s + f * el, 22, 4.5, w + 6, eigen(0xf2c230, 1, 0.6, 0.2), 0, h / 2 + 2.25));
      t.push(achsKasten(A, s + f * el, 3, 26, 3, eigen(0xe9eef2, 1, 0.5, 0.4), w / 2 - 2, h / 2 + 13));
      t.push(achsKasten(A, s + f * el, 3, 26, 3, eigen(0xe9eef2, 1, 0.5, 0.4), -w / 2 + 2, h / 2 + 13));
      t.push(achsKasten(A, s + f * el, 1.2, 1.2, 1.2, { mat: "licht" }, w / 2 - 2, h / 2 + 26.6));
    }
    return t;
  }
  // Innenausbau für ein Stück (Kamerafahrt): Fahrbahn, Markierung, Trennwände, Licht, Notausgangsschilder
  function innenTeile(A, s0, s1, bau, h, w) {
    const t = [], kam = bau.kammern || [], wand = bau.element?.wand || 1, sohle = bau.element?.sohle || 1.3, decke = bau.element?.decke || 1.2;
    const innenH = h - sohle - decke;
    let q = -w / 2 + wand;
    const lagen = kam.map((k) => { const m = q + k.breite / 2; q += k.breite + wand; return { ...k, m }; });
    for (let s = s0; s < s1; s += 24) {
      const l = Math.min(24, s1 - s), m = s + l / 2;
      // Innenwände (heller Beton mit Beschichtung)
      for (let i = 0; i < lagen.length - 1; i++) t.push(achsKasten(A, m, l, innenH, wand, { mat: "beton_hell" }, lagen[i].m + lagen[i].breite / 2 + wand / 2, sohle / 2 - decke / 2));
      for (const k of lagen) {
        const y0 = -h / 2 + sohle;
        t.push(achsKasten(A, m, l, 0.12, k.breite, eigen(0xe8e4da, 1, 0.8), k.m, y0 + innenH - 0.06)); // Decke innen hell
        if (k.typ === "strasse") {
          t.push(achsKasten(A, m, l, 0.3, k.breite, { mat: "asphalt" }, k.m, y0 + 0.15));
          for (const f of [-0.5, 0.5]) t.push(achsKasten(A, m, l, 0.03, 0.15, { mat: "markierung" }, k.m + f * (k.breite - 1.2), y0 + 0.31));
          for (let x = 0; x < l; x += 12) t.push(achsKasten(A, s + x + 3, 6, 0.03, 0.15, { mat: "markierung" }, k.m, y0 + 0.31)); // Leitlinie 6/6 m
          for (const f of [-0.5, 0.5]) t.push(achsKasten(A, m, l, 0.9, 0.25, { mat: "beton_hell" }, k.m + f * (k.breite - 0.3), y0 + 0.45)); // Notgehweg/Schrammbord
          for (let x = 2; x < l; x += 12) t.push(achsKasten(A, s + x, 1.6, 0.12, 0.5, { mat: "licht" }, k.m - k.breite * 0.3, y0 + innenH - 0.15));
          for (let x = 8; x < l; x += 12) t.push(achsKasten(A, s + x, 1.6, 0.12, 0.5, { mat: "licht" }, k.m + k.breite * 0.3, y0 + innenH - 0.15));
        } else if (k.typ === "bahn") {
          t.push(achsKasten(A, m, l, 0.4, k.breite - 0.6, { mat: "beton" }, k.m, y0 + 0.2));
          for (const f of [-0.7175, 0.7175]) t.push(achsKasten(A, m, l, 0.18, 0.07, { mat: "edelstahl" }, k.m + f, y0 + 0.49));
          t.push(achsKasten(A, m, l, 0.05, 0.05, { mat: "seil" }, k.m, y0 + 5.6)); // Oberleitung
          for (let x = 4; x < l; x += 25) t.push(achsKasten(A, s + x, 1.6, 0.12, 0.4, { mat: "licht" }, k.m - k.breite * 0.4, y0 + innenH - 0.2));
        } else {
          for (let x = 6; x < l; x += 12) t.push(achsKasten(A, s + x, 1.2, 0.1, 0.4, { mat: "licht" }, k.m, y0 + innenH - 0.2));
        }
      }
      // grünes Notausgangsschild an der Galerie-Wand
      if (lagen.length > 1 && Math.round((s - s0) / 24) % 4 === 1) for (const k of lagen.filter((x) => x.typ === "strasse")) t.push(achsKasten(A, s + 12, 1.2, 0.5, 0.08, eigen(0x1fb35a, 1, 0.5), k.m + (k.m < 0 ? 1 : -1) * (k.breite / 2 - 0.05), -h / 2 + sohle + 3.2));
    }
    return { teile: t, lagen };
  }

  async function tunnelZeigen(e, nr) {
    const v = await viewerBereit(), C = window.Cesium;
    if (!v || nr !== lauf || !aktuell) return;
    const k = e.karte, ents = aktuell.entities;
    const linie = (k.linie || []).filter((p) => p.every(Number.isFinite));
    if (linie.length < 2) return;
    const weiter = () => nr === lauf && aktuell && !v.isDestroyed() && W3()?.offen?.() !== false;
    // Fotorealistische Kacheln würden das Meer zudecken: für den Tunnel die normale Erde nehmen
    if (W3()?._gebaeudeArt?.() === "google") { try { W3()?.gebaeude?.("osm"); } catch { /* egal */ } }
    const rahmen = tunnelRahmen(C, k);
    const A = tunnelAchse(linie.map(([lo, la, z]) => rahmen.plan(lo, la, z)));
    const bau = e.bau || {}, absenk = bau.art === "element" || k.bauweise === "absenk";
    const h = absenk ? (bau.element?.hoehe || k.durchmesser || 8.9) : (k.durchmesser || 10);
    const w = absenk ? (bau.element?.breite || k.breite || 42) : (k.breite || h);
    const satz = Object.fromEntries((e.saetze || []).map((x) => [x.art, x.satz]));
    const orange = C.Color.fromCssColorString("#ff8a1e");
    const achse = k.achse || 0;
    const mitteP = A.punkt(A.L / 2).p;
    const blickSeite = achse + 90; // Kamera steht vorn (-z), schaut auf den Schnitt
    const gross = Math.max(2500, A.L * 0.62);

    // 1) Strecke: Röntgenblick an, Linie auf dem Wasser, Portale
    roentgen(v, true);
    if (!weiter()) return;
    ents.push(v.entities.add({ polyline: { positions: C.Cartesian3.fromDegreesArrayHeights(linie.flatMap(([lo, la]) => [lo, la, 2])), width: 3, material: new C.PolylineDashMaterialProperty({ color: orange, dashLength: 24 }), arcType: C.ArcType.NONE } }));
    for (const p of k.portale || []) {
      ents.push(v.entities.add({ position: C.Cartesian3.fromDegrees(p.lon, p.lat, 30), point: { pixelSize: 12, color: orange, outlineColor: C.Color.WHITE, outlineWidth: 2, disableDepthTestDistance: Number.POSITIVE_INFINITY },
        label: { text: `⬤ Portal ${p.name || ""}`, font: "600 14px system-ui", fillColor: C.Color.WHITE, outlineColor: C.Color.BLACK, outlineWidth: 3, style: C.LabelStyle.FILL_AND_OUTLINE, showBackground: true, backgroundColor: C.Color.fromCssColorString("rgba(20,10,2,0.75)"), pixelOffset: new C.Cartesian2(0, -18), disableDepthTestDistance: Number.POSITIVE_INFINITY } }));
    }
    ents.push(v.entities.add({ position: C.Cartesian3.fromDegrees(k.lon, k.lat, 500), label: { text: `${e.werte?.typName || "Tunnel"} · ${(e.werte.laenge / 1000).toLocaleString("de-DE", { maximumFractionDigits: 1 })} km`, font: "600 15px system-ui", fillColor: C.Color.WHITE, outlineColor: C.Color.BLACK, outlineWidth: 3, style: C.LabelStyle.FILL_AND_OUTLINE, showBackground: true, backgroundColor: C.Color.fromCssColorString("rgba(20,10,2,0.7)"), disableDepthTestDistance: Number.POSITIVE_INFINITY } }));
    W3()?.rundflugStopp?.();
    await Promise.all([kamera(v, rahmen, mitteP, blickSeite, -30, gross, 3), sag(satz.strecke)]);
    if (!weiter()) return;

    // 2) Vermessen: Schnitt durchs Meer (Wasser, Meeresboden), tiefste Stelle
    const meer = meerTeile(rahmen, k, A, w);
    await tunnelModell(v, rahmen, [...meer.boden, ...meer.wasser]);
    const tief = linie.reduce((a, b) => (b[2] < a[2] ? b : a));
    ents.push(v.entities.add({ position: C.Cartesian3.fromDegrees(tief[0], tief[1], tief[2]), point: { pixelSize: 10, color: C.Color.fromCssColorString("#ff5a4a"), disableDepthTestDistance: Number.POSITIVE_INFINITY },
      label: { text: `tiefste Stelle ${Math.round(-tief[2]).toLocaleString("de-DE")} m`, font: "600 13px system-ui", fillColor: C.Color.WHITE, outlineColor: C.Color.BLACK, outlineWidth: 3, style: C.LabelStyle.FILL_AND_OUTLINE, pixelOffset: new C.Cartesian2(0, 18), disableDepthTestDistance: Number.POSITIVE_INFINITY } }));
    await Promise.all([kamera(v, rahmen, A.punkt(A.L * 0.3).p, blickSeite - 30, -6, 700, 2.6), sag(satz.vermessung)]);
    if (!weiter()) return;

    // 3) Fabrik / Baudock an Land beim ersten Portal
    const p0 = A.punkt(Math.min(A.L * 0.03, 400));
    if (absenk) {
      const el = bau.element?.laenge || k.elementLaenge || 217;
      // Baudock: Becken neben dem Portal, zwei Elemente liegen fertig drin
      const off = w * 1.7 + 40;
      const dockTeile = [
        achsKasten(A, el * 0.6, el * 1.4, 2, w * 2.4 + 20, eigen(0x5d6670, 1, 0.9), off, -h / 2 - 1),
        ...[-0.22, 0.22].flatMap((f) => [achsKasten(A, el * 0.6, el - 1, h, w, { mat: "beton" }, off + f * (w * 2.4), 0)]),
        achsKasten(A, el * 0.6, 4, 18, w * 2.4 + 20, eigen(0x9aa3ab, 1, 0.6, 0.3), off, h / 2 + 4), // Schleusentor
      ];
      await tunnelModell(v, rahmen, dockTeile);
      await Promise.all([kamera(v, rahmen, A.punkt(el * 0.6).p, achse + 145, -24, Math.max(700, w * 14), 2.6), sag(satz.fabrik)]);
    } else {
      await Promise.all([kamera(v, rahmen, p0.p, achse + 145, -24, 900, 2.6), sag(satz.fabrik)]);
    }
    if (!weiter()) return;

    // 4) Bauen
    const sprache = sag(satz.bauweise);
    if (absenk) {
      const el = bau.element?.laenge || k.elementLaenge || 217;
      const n = Math.max(1, Math.ceil(A.L / el));
      const graben = await tunnelModell(v, rahmen, meer.graben);
      const kies = [];
      for (let i = 0; i < n; i++) kies.push(achsKasten(A, i * el + el / 2, el, 1, w + 4, { mat: "schotter", name: "Kiesbett" }, 0, -h / 2 - 0.5));
      await kamera(v, rahmen, A.punkt(A.L * 0.3).p, blickSeite - 30, -6, 900, 2.2);
      await tunnelModell(v, rahmen, kies);
      await warte(handy() ? 600 : 1200);
      tunnelModellWeg(v, graben); // der Graben ist jetzt das Bett für die Elemente
      // Reihenfolge: abwechselnd von beiden Ufern zur Mitte
      const folge = [];
      for (let a = 0, b = n - 1; a <= b; a++, b--) { folge.push(a); if (b !== a) folge.push(b); }
      const runden = Math.min(8, n);
      const proRunde = Math.ceil(n / runden);
      for (let r = 0; r < runden; r++) {
        if (!weiter()) return;
        const nummern = folge.slice(r * proRunde, (r + 1) * proRunde);
        if (!nummern.length) break;
        const letztes = nummern.at(-1), s0 = letztes * el;
        // Element mit Ponton sinkt vom Meeresspiegel auf den Kies
        const sMitte = s0 + el / 2, pm = A.punkt(sMitte).p;
        const wasserOben = (() => { const c = C.Cartographic.fromCartesian(rahmen.welt(pm)); return rahmen.plan(C.Math.toDegrees(c.longitude), C.Math.toDegrees(c.latitude), 0)[1]; })();
        const hub = Math.max(0, wasserOben - (pm[1] + h / 2) + 1.2);
        await kamera(v, rahmen, pm, achse + 90 + (r % 2 ? 30 : -30), -6, Math.max(650, el * 3.2), 1.6);
        if (!weiter()) return;
        const sink = await tunnelModell(v, rahmen, [...elementTeile(A, s0, el, h, w), ...pontonTeile(A, sMitte, h, w, el)], new C.Cartesian3(0, 0, hub));
        if (sink) {
          const t0 = performance.now(), dauer = handy() ? 1600 : 2600;
          await new Promise((ok) => {
            const bild = () => {
              if (!weiter()) return ok();
              const x = Math.min(1, (performance.now() - t0) / dauer), e2 = 1 - (1 - x) ** 2;
              sink.modelMatrix = C.Matrix4.multiply(rahmen.mm, C.Matrix4.fromTranslation(new C.Cartesian3(0, 0, hub * (1 - e2))), new C.Matrix4());
              v.scene.requestRender();
              if (x < 1) requestAnimationFrame(bild); else ok();
            };
            requestAnimationFrame(bild);
          });
          await warte(250);
          tunnelModellWeg(v, sink);
        }
        await tunnelModell(v, rahmen, nummern.flatMap((i) => elementTeile(A, i * el, Math.min(el, A.L - i * el), h, w)));
        await warte(handy() ? 200 : 450);
      }
    } else {
      // Bohrtunnel: Röhren wachsen von beiden Portalen, vorne die Bohrmaschine
      const ring = bau.ring || {}, roehren = ring.roehren || 2, abstand = ring.abstand || 30;
      const querLagen = roehren === 1 ? [0] : Array.from({ length: roehren }, (_, i) => (i - (roehren - 1) / 2) * abstand);
      if (ring.service) querLagen.push(0);
      const durchm = (q) => (q === 0 && ring.service && roehren % 2 === 0 ? ring.service + 2 * (ring.t || 0.4) : h);
      const tbmD = bau.tbm?.durchmesser || h + 0.3;
      let maschinen = null;
      const runden = 7;
      for (let r = 1; r <= runden; r++) {
        if (!weiter()) return;
        const a0 = ((r - 1) / runden) * A.L / 2, a1 = (r / runden) * A.L / 2, b0 = A.L - a1, b1 = A.L - a0;
        const teile = [];
        for (const q of querLagen) {
          for (const [d0, d1] of [[a0, a1], [b0, b1]]) {
            const pts = A.stueck(d0, d1).map((p) => { const { d } = A.punkt(d0 + 1); const qv = [d[2], 0, -d[0]].map((x) => x / (Math.hypot(d[0], d[2]) || 1)); return [p[0] - qv[0] * q, p[1], p[2] - qv[2] * q]; });
            teile.push({ form: "rohr", punkte: pts, dicke: durchm(q), mat: "beton", name: "Tübbing-Röhre" });
            for (let s = Math.ceil(d0 / 60) * 60; s < d1; s += 60) teile.push({ ...achsKasten(A, s, 0.6, durchm(q) + 0.12, durchm(q) + 0.12, { mat: "metall_schwarz" }, q), form: "zylinder", radius: durchm(q) / 2 + 0.06, hoehe: 0.6, achse: "x", groesse: undefined });
          }
        }
        await tunnelModell(v, rahmen, teile);
        if (maschinen) tunnelModellWeg(v, maschinen);
        maschinen = null;
        if (r < runden) {
          const tbm = [];
          for (const q of querLagen.filter((x) => !(x === 0 && ring.service && roehren % 2 === 0))) {
            for (const [s, f] of [[a1, 1], [b0, -1]]) {
              tbm.push({ ...achsKasten(A, s - f * 6, 12, tbmD, tbmD, {}, q), form: "zylinder", radius: tbmD / 2, hoehe: 12, achse: "x", groesse: undefined, ...eigen(0xf2c230, 1, 0.5, 0.4) });
              tbm.push({ ...achsKasten(A, s + f * 0.3, 0.6, tbmD, tbmD, {}, q), form: "zylinder", radius: tbmD / 2 + 0.05, hoehe: 0.6, achse: "x", groesse: undefined, ...eigen(0x4a4f55, 1, 0.5, 0.6) });
              tbm.push({ ...achsKasten(A, s - f * 70, 110, tbmD * 0.6, tbmD * 0.6, {}, q), form: "zylinder", radius: tbmD * 0.3, hoehe: 110, achse: "x", groesse: undefined, ...eigen(0x9aa3ab, 1, 0.6, 0.3) });
            }
          }
          maschinen = await tunnelModell(v, rahmen, tbm);
          await kamera(v, rahmen, A.punkt(a1).p, achse + 90 - 35, -10, Math.max(600, tbmD * 40), 1.6);
        }
        await warte(handy() ? 250 : 500);
      }
    }
    await sprache;
    if (!weiter()) return;

    // 5) Bauteile: nah an ein Element / an die Röhre
    const sNah = A.L * 0.42;
    await Promise.all([kamera(v, rahmen, A.punkt(sNah).p, achse + 90 - 40, -14, Math.max(220, w * 5), 2.4), sag(satz.bauteile)]);
    if (!weiter()) return;

    // 6) Ausbau: zuschütten + Steinschutz, Portale, Licht an
    if (absenk) await tunnelModell(v, rahmen, meer.verfuellung);
    const portalTeile = [];
    for (const [s, f] of [[0, -1], [A.L, 1]]) {
      portalTeile.push(achsKasten(A, s - f * 20, 40, h + 6, w + 12, { mat: "beton_hell", name: "Portalbauwerk" }, 0, 3));
      portalTeile.push(achsKasten(A, s + f * 160, 300, 0.5, w * 0.8, { mat: "asphalt", name: "Zufahrt" }, 0, -h / 2 + 0.5));
    }
    await tunnelModell(v, rahmen, portalTeile);
    const lichtGelb = C.Color.fromCssColorString("#fff1b8");
    ents.push(v.entities.add({ polyline: { positions: A.stueck(0, A.L).map((p) => rahmen.welt(p)), width: 6, material: new C.PolylineGlowMaterialProperty({ color: lichtGelb, glowPower: 0.3 }), depthFailMaterial: new C.PolylineGlowMaterialProperty({ color: lichtGelb.withAlpha(0.8), glowPower: 0.3 }), arcType: C.ArcType.NONE } }));
    v.scene.requestRender();
    await Promise.all([kamera(v, rahmen, A.punkt(A.L * 0.38).p, blickSeite + 25, -6, 1300, 2.8), sag(satz.ausbau)]);
    if (!weiter()) return;

    // 7) Innen: ein Stück voll ausgebaut, die Kamera fährt hinein
    if (absenk && bau.kammern?.length) {
      const s0 = Math.max(60, A.L / 2 - 260), s1 = s0 + 520;
      const { teile, lagen } = innenTeile(A, s0, s1, bau, h, w);
      await tunnelModell(v, rahmen, teile);
      const fahr = lagen.find((x) => x.typ === "strasse") || lagen.find((x) => x.typ === "bahn") || lagen[0];
      const sohle = bau.element?.sohle || 1.3;
      const lage = (s) => { const { p, d } = A.punkt(s); const qv = [d[2], 0, -d[0]].map((x) => x / (Math.hypot(d[0], d[2]) || 1)); return rahmen.welt([p[0] - qv[0] * fahr.m, p[1] - h / 2 + sohle + 2.4, p[2] - qv[2] * fahr.m]); };
      const richt = (s) => { const a = lage(s), b = lage(s + 5); const enu = C.Matrix4.multiplyByPointAsVector(C.Matrix4.inverseTransformation(C.Transforms.eastNorthUpToFixedFrame(a), new C.Matrix4()), C.Cartesian3.subtract(b, a, new C.Cartesian3()), new C.Cartesian3()); return { heading: Math.atan2(enu.x, enu.y), pitch: Math.atan2(enu.z, Math.hypot(enu.x, enu.y)) }; };
      const sichtbar = ents.map((en) => en.show);
      ents.forEach((en) => { en.show = false; }); // drinnen keine Schilder und Linien durch die Wand
      await new Promise((ok) => v.camera.flyTo({ destination: lage(s0 + 10), orientation: { ...richt(s0 + 10), roll: 0 }, duration: handy() ? 2 : 3, complete: ok, cancel: ok }));
      const sprechenInnen = sag(satz.innen);
      const t0 = performance.now(), dauer = 11000;
      await new Promise((ok) => {
        const bild = () => {
          if (!weiter()) return ok();
          const x = Math.min(1, (performance.now() - t0) / dauer), s = s0 + 10 + x * (s1 - s0 - 40);
          v.camera.setView({ destination: lage(s), orientation: { ...richt(s), roll: 0 } });
          if (x < 1) requestAnimationFrame(bild); else ok();
        };
        requestAnimationFrame(bild);
      });
      await sprechenInnen;
      aktuell.sichtbar = sichtbar;
    } else {
      await sag(satz.innen);
    }
    if (!weiter()) return;

    // 8) Sicherheit: Notausgänge als grüne Punkte
    const notAb = bau.innen?.notAbstand || 110;
    for (let s = notAb; s < A.L - notAb / 2; s += notAb) {
      ents.push(v.entities.add({ position: rahmen.welt(A.punkt(s).p), point: { pixelSize: 6, color: C.Color.fromCssColorString("#3ddc84"), outlineColor: C.Color.fromCssColorString("#0b3"), outlineWidth: 1, disableDepthTestDistance: Number.POSITIVE_INFINITY } }));
    }
    v.scene.requestRender();
    const zeigen = () => { if (aktuell?.sichtbar) { ents.forEach((en, i) => { en.show = aktuell.sichtbar[i] !== false; }); aktuell.sichtbar = null; } };
    await Promise.all([kamera(v, rahmen, mitteP, blickSeite - 20, -38, gross * 0.55, 3).then(zeigen), sag(satz.sicherheit)]);
    zeigen();
    if (!weiter()) return;

    // 9) Fertig: einmal herum
    if (satz.fertig) sag(satz.fertig);
    if (!e.saetze?.length) sag(e.sprechen);
    try { await vorfuehren(v, nr, new C.BoundingSphere(rahmen.welt(mitteP), A.L / 2), achse, A.L * 0.55); } catch { /* egal */ }
  }

  // Sprechen und dabei weiterbauen: wartet, bis der Satz gesagt ist (höchstens so lange, wie er ungefähr dauert)
  function sag(text) {
    if (!text) return Promise.resolve();
    return Promise.race([Promise.resolve(F().say?.(text)).catch(() => {}), warte(Math.min(16000, 1500 + text.length * 75))]);
  }

  // v10.5.0 Scan-Raster: oranges Gitter auf die Stelle legen, eine Scan-Linie fährt drüber, dann hebt es sich in 3D.
  function raster(v, mm, e, h) {
    const C = window.Cesium, k = e.karte;
    const L = (e.werte?.spannweite || 60) * 1.5 + 50, Bq = Math.max(50, L * 0.55);
    const th = ((k.achse || 0) * Math.PI) / 180, ax = [Math.sin(th), Math.cos(th)], qu = [Math.cos(th), -Math.sin(th)];
    const punkt = (a, b, z = 0) => C.Matrix4.multiplyByPoint(mm, new C.Cartesian3(ax[0] * a + qu[0] * b, ax[1] * a + qu[1] * b, z), new C.Cartesian3());
    const ecken = [[-L / 2, -Bq / 2], [L / 2, -Bq / 2], [L / 2, Bq / 2], [-L / 2, Bq / 2]].map(([a, b]) => punkt(a, b, 0.6));
    const oben = (e.werte?.deck || 8) + 14;
    const zustand = { t0: performance.now(), hebe: 0, alpha: 0.9, scan: 0, fertig: false };
    const farbe = () => C.Color.fromCssColorString("#ff8a1e").withAlpha(zustand.alpha);
    const ent = v.entities.add({
      polygon: {
        hierarchy: new C.PolygonHierarchy(ecken), perPositionHeight: true,
        extrudedHeight: new C.CallbackProperty(() => h + 0.6 + zustand.hebe * oben, false),
        material: new C.GridMaterialProperty({ color: new C.CallbackProperty(farbe, false), cellAlpha: 0.06, lineCount: new C.Cartesian2(Math.min(240, Math.round(L / 8)), Math.min(120, Math.round(Bq / 8))), lineThickness: new C.Cartesian2(1.4, 1.4) }),
        outline: true, outlineColor: new C.CallbackProperty(farbe, false),
      },
    });
    const linie = v.entities.add({
      polyline: {
        positions: new C.CallbackProperty(() => { const a = -L / 2 + zustand.scan * L; return [punkt(a, -Bq / 2, 1 + zustand.hebe * oben), punkt(a, Bq / 2, 1 + zustand.hebe * oben)]; }, false),
        width: 4, material: new C.PolylineGlowMaterialProperty({ glowPower: 0.35, color: C.Color.fromCssColorString("#ffd08a") }),
      },
    });
    aktuell.entities.push(ent, linie);
    const loop = () => { if (zustand.fertig || v.isDestroyed()) return; v.scene.requestRender(); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
    const anim = (ms, f) => new Promise((ok) => { const t0 = performance.now(); const s = () => { const x = Math.min(1, (performance.now() - t0) / ms); f(x * x * (3 - 2 * x)); x < 1 && !v.isDestroyed() ? requestAnimationFrame(s) : ok(); }; requestAnimationFrame(s); });
    return {
      scannen: () => anim(2600, (x) => { zustand.scan = x; }),
      heben: async () => { await anim(1600, (x) => { zustand.hebe = x; }); linie.show = false; await anim(900, (x) => { zustand.alpha = 0.9 - 0.65 * x; }); },
      weg: async () => { await anim(1200, (x) => { zustand.alpha = 0.25 * (1 - x); }); ent.show = false; zustand.fertig = true; v.scene.requestRender(); },
    };
  }

  // v10.5.0 Vorführung: nah ran, einmal langsam um die fertige Brücke herum, zum Schluss von der Seite
  // (Blick unter die Brücke ins Tal / aufs Wasser). Jede Berührung beendet die Vorführung.
  function flug(v, kugel, heading, pitch, range, dauer) {
    const C = window.Cesium;
    return new Promise((ok) => v.camera.flyToBoundingSphere(kugel, { offset: new C.HeadingPitchRange(C.Math.toRadians(heading), C.Math.toRadians(pitch), range), duration: dauer, complete: ok, cancel: ok }));
  }
  // Ausdehnung eines Bauteils in lokalen Metern (Profile und Rohre haben ihre Punkte, keine Größe)
  function teilBox(p) {
    if (p.form === "profil" && p.punkte2d?.length) {
      const xs = p.punkte2d.map((q) => q[0]), ys = p.punkte2d.map((q) => q[1]), z = p.pos?.[2] || 0, b = (p.breite || 1) / 2;
      return { lo: [Math.min(...xs), Math.min(...ys), z - b], hi: [Math.max(...xs), Math.max(...ys), z + b] };
    }
    if (p.form === "rohr" && p.punkte?.length) {
      const d = (p.dicke || 0.1) / 2;
      return { lo: [0, 1, 2].map((i) => Math.min(...p.punkte.map((q) => q[i])) - d), hi: [0, 1, 2].map((i) => Math.max(...p.punkte.map((q) => q[i])) + d) };
    }
    if (!Array.isArray(p.pos)) return null;
    const g = Array.isArray(p.groesse) ? p.groesse : [Number(p.laenge) || Number(p.radius) * 2 || 1, Number(p.laenge) || Number(p.radius) * 2 || 1, Number(p.radius) * 2 || 1];
    return { lo: p.pos.map((v, i) => v - g[i] / 2), hi: p.pos.map((v, i) => v + g[i] / 2) };
  }
  const teilX = (p) => { const b = teilBox(p); return b ? (b.lo[0] + b.hi[0]) / 2 : 0; };

  // v11.8.0: echte Geländehöhe entlang der Brückenachse (Foto-3D, sonst Gelände) – damit nichts im Fels steckt
  async function hoehenEntlang(v, k, xs) {
    const C = window.Cesium, b = (k.achse || 0) * Math.PI / 180;
    const pkt = xs.map((x) => C.Cartographic.fromDegrees(k.lon + (x * Math.sin(b)) / (111320 * Math.cos(k.lat * Math.PI / 180)), k.lat + (x * Math.cos(b)) / 110540));
    try {
      if (v.scene.sampleHeightSupported && W3()?._gebaeudeArt?.() !== "osm") {
        const r = await v.scene.sampleHeightMostDetailed(pkt.map((c) => c.clone()), [], 1);
        if (r.some((c) => Number.isFinite(c?.height))) return r.map((c) => (Number.isFinite(c?.height) ? c.height : null));
      }
    } catch { /* Gelände versuchen */ }
    try {
      if (v.terrainProvider instanceof C.EllipsoidTerrainProvider) return xs.map(() => null);
      const r = await C.sampleTerrainMostDetailed(v.terrainProvider, pkt);
      return r.map((c) => (Number.isFinite(c?.height) ? c.height : null));
    } catch { return xs.map(() => null); }
  }
  async function anGelaendeAnpassen(v, k, h, w) {
    const L = w.spannweite || 30, D = w.deck || 4, bh = w.bauhoehe || 1.5, r = w.rampen || [0, 0];
    const innen = [-0.35, -0.2, 0.2, 0.35].map((f) => f * L), auflager = [-(L / 2 + 3), L / 2 + 3];
    const rampeW = [0.3, 0.6, 0.95].map((f) => -(L / 2 + 4 + f * r[0])), rampeO = [0.3, 0.6, 0.95].map((f) => L / 2 + 4 + f * r[1]);
    const xs = [...innen, ...auflager, ...rampeW, ...rampeO];
    const z = await hoehenEntlang(v, k, xs);
    const rel = (i) => (Number.isFinite(z[i]) ? z[i] - h : null);
    let hub = 0;
    innen.forEach((_, i) => { const u = rel(i); if (u != null) hub = Math.max(hub, u + 0.4 - (D - bh)); });
    auflager.forEach((_, j) => { const u = rel(innen.length + j); if (u != null) hub = Math.max(hub, u + 0.3 - D); });
    hub = Math.min(hub, 40);
    // Rampe weglassen, wenn das echte Ufer schon so hoch ist wie die Fahrbahn (sonst steckt sie im Hang)
    const ohne = new Set();
    for (const [seite, reihe, off] of [[-1, rampeW, innen.length + 2], [1, rampeO, innen.length + 2 + rampeW.length]]) {
      const lang = seite < 0 ? r[0] : r[1];
      reihe.forEach((x, j) => { const u = rel(off + j); const oben = D + hub - (D - (w.uferHoehe?.[seite < 0 ? 0 : 1] ?? 0)) * ((Math.abs(x) - L / 2 - 4) / Math.max(1, lang)); if (u != null && u > oben - 0.3) ohne.add(seite); });
    }
    return { hub: Math.round(hub * 100) / 100, ohne };
  }

  // v14.1.0: Plan-Höhen an zwei Ankern (Anfang/Ende) an die echte 3D-Oberfläche anpassen.
  // y' = y + a + s·x (x entlang der Achse): eine Scherung, senkrechte Teile bleiben senkrecht. Begrenzt auf ±60 m und 4 %.
  async function ankerAnpassen(v, k, h, mm) {
    const C = window.Cesium;
    const z = await hoehenEntlang(v, k, k.anker.map((a) => a.x));
    if (!z.every(Number.isFinite)) return mm;
    const [a0, a1] = k.anker, d0 = z[0] - h - a0.y, d1 = z[1] - h - a1.y;
    const s = Math.max(-0.04, Math.min(0.04, (d1 - d0) / ((a1.x - a0.x) || 1)));
    const a = Math.max(-60, Math.min(60, d0 - s * a0.x));
    if (Math.abs(a) < 0.05 && Math.abs(s) < 1e-5) return mm;
    const b = (k.achse || 0) * Math.PI / 180, sb = Math.sin(b), cb = Math.cos(b);
    // lokale ENU-Matrix: oben += a + s·(Ost·sin + Nord·cos)
    const scher = new C.Matrix4(1, 0, 0, 0, 0, 1, 0, 0, s * sb, s * cb, 1, a, 0, 0, 0, 1);
    return C.Matrix4.multiply(mm, scher, new C.Matrix4());
  }

  // Kamera nah an die Teile eines Bauschritts (lokale Koordinaten: x = Brückenachse, y = oben, z = quer)
  function zumBauteil(v, mm, teile, achse, maxAbstand = 400) {
    const C = window.Cesium;
    const boxen = teile.map(teilBox).filter(Boolean);
    if (!boxen.length) return Promise.resolve();
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const q of boxen) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], q.lo[i]); hi[i] = Math.max(hi[i], q.hi[i]); }
    const c = lo.map((a, i) => (a + hi[i]) / 2), groesse = Math.max(4, hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
    const b = achse * Math.PI / 180, sb = Math.sin(b), cb = Math.cos(b);
    const welt = C.Matrix4.multiplyByPoint(mm, new C.Cartesian3(c[0] * sb + c[2] * cb, c[0] * cb - c[2] * sb, c[1]), new C.Cartesian3());
    // von der Seite schräg drauf schauen, auf der Seite des Bauteils
    const heading = achse + (c[0] < -2 ? -55 : c[0] > 2 ? 55 : 35) + 90;
    return flug(v, new C.BoundingSphere(welt, groesse / 2), heading, -22, Math.min(maxAbstand, Math.max(18, groesse * 1.5 + 10)), handy() ? 1.4 : 1.8);
  }
  async function vorfuehren(v, nr, kugel, achse, gr) {
    const C = window.Cesium;
    let stopp = false;
    const halt = () => { stopp = true; };
    const el = v.canvas;
    for (const t of ["pointerdown", "wheel", "touchstart"]) el.addEventListener(t, halt, { once: true, passive: true });
    const weiter = () => !stopp && nr === lauf && !v.isDestroyed() && W3()?.offen?.();
    W3()?.rundflugStopp?.();
    await flug(v, kugel, achse + 58, -17, gr * 1.05 + 45, 3.2);
    if (!weiter()) return;
    await warte(1200);
    // einmal herum, ~30 s, leicht von oben
    const start = C.Math.toRadians(achse + 58), range = gr * 1.15 + 60, pitch = C.Math.toRadians(-13), dauer = handy() ? 24000 : 30000;
    await new Promise((ok) => {
      const t0 = performance.now();
      const schritt = (t) => {
        if (!weiter()) return ok();
        const x = Math.min(1, (t - t0) / dauer);
        v.camera.lookAt(kugel.center, new C.HeadingPitchRange(start + x * Math.PI * 2, pitch, range));
        v.scene.requestRender();
        if (x < 1) requestAnimationFrame(schritt); else ok();
      };
      requestAnimationFrame(schritt);
    });
    try { v.camera.lookAtTransform(C.Matrix4.IDENTITY); } catch { /* egal */ }
    if (!weiter()) return;
    // von der Seite, knapp über dem Gelände: so sieht man, wie sie im Tal / über dem Wasser steht
    await flug(v, kugel, achse + 90, -4, gr * 0.85 + 40, 3.5);
  }

  async function aufbauen(e, nr) {
    const v = await viewerBereit(), C = window.Cesium; // v17.4.0: Cesium erst NACH dem Warten holen – vorher war C noch leer, der Bau brach ab und das Bild blieb stehen
    if (nr !== lauf) return;
    if (!v) { zeigeFehler("Die 3D-Karte startet nicht. Lade Friday einmal neu und sag es nochmal."); return; }
    const k = e.karte;
    // v10.5.0: echte Fotos – Foto-3D (Google) als Umgebung, Foto-Oberflächen fürs Bauwerk
    await bis(aktuell.vorladen, 12000);
    await bis(Promise.all([W3()?.fotoWelt?.().catch(() => null), fotoTexturen()]), 12000); // schon geladen = sofort fertig
    if (nr !== lauf) return;
    if (k.abriss?.length) W3()?.verstecke(k.abriss);
    const hErsatz = e.art === "bruecke" ? k.wasserHoehe : null;
    let h = await bis(bodenHoehe(v, k.lat, k.lon, hErsatz), 8000, Number.isFinite(hErsatz) ? hErsatz : 0);
    const hFoto = await bis(W3()?.fotoHoehe?.(k.lat, k.lon), 8000);
    if (Number.isFinite(hFoto)) h = hFoto; // auf der echten Wasser-/Bodenfläche des Foto-3D aufsetzen
    if (nr !== lauf) return;
    let anpassung = { hub: 0, ohne: new Set() };
    if (e.art === "bruecke" && e.werte && !k.anker && !k.meer) { try { anpassung = (await bis(anGelaendeAnpassen(v, k, h, e.werte), 10000)) || anpassung; } catch (err) { console.warn("Geo-Bau Gelände:", err); } }
    if (anpassung.hub > 0.05) h += anpassung.hub; // ganze Brücke höher setzen, damit sie auf dem echten Ufer aufliegt
    if (nr !== lauf) return;
    let mm = C.Transforms.eastNorthUpToFixedFrame(C.Cartesian3.fromDegrees(k.lon, k.lat, h));
    // v14.1.0: Bau zwischen zwei Punkten – Anfang und Ende genau auf die echte 3D-Oberfläche legen (leichte Scherung, Teile bleiben senkrecht)
    if (k.anker?.length === 2) { try { mm = (await bis(ankerAnpassen(v, k, h, mm), 8000)) || mm; } catch (err) { console.warn("Geo-Bau Anker:", err); } }
    licht(v, mm);
    // Überblick: Flussbreite / Abriss-Umrisse
    const ents = aktuell.entities;
    if (e.art === "bruecke" && k.ufer?.length === 2) {
      ents.push(v.entities.add({ polyline: { positions: C.Cartesian3.fromDegreesArrayHeights([k.ufer[0].lon, k.ufer[0].lat, h + 0.4, k.ufer[1].lon, k.ufer[1].lat, h + 0.4]), width: 3, material: new C.PolylineDashMaterialProperty({ color: C.Color.fromCssColorString("#4aa3ff") }) } }));
    }
    // v14.1.0 Seilbahn: Seile zusätzlich als feine Linie, damit man sie auch von weit weg sieht
    for (const linie of k.seillinie || []) {
      const b = (k.achse || 0) * Math.PI / 180, sb = Math.sin(b), cb = Math.cos(b);
      const pos = linie.map(([x, y, z]) => C.Matrix4.multiplyByPoint(mm, new C.Cartesian3(x * sb + z * cb, x * cb - z * sb, y), new C.Cartesian3()));
      ents.push(v.entities.add({ polyline: { positions: pos, width: 1.6, material: C.Color.fromCssColorString("#d6dde6").withAlpha(0.9) } }));
    }
    // v16.0.0 Standort-Prüfung: alte Stelle rot mit Grund, gestrichelter Pfeil zur neuen Stelle
    const vs = e.standort?.verschoben;
    if (vs?.vorher?.length) {
      const mit = (l) => ({ lat: l.reduce((s, p) => s + p.lat, 0) / l.length, lon: l.reduce((s, p) => s + p.lon, 0) / l.length });
      const alt = mit(vs.vorher), neu = mit(vs.punkte);
      const grund = (e.standort.gruende || []).map((g) => ({ arten: "seltene Art", boden: "Boden zu weich", schutz: "Schutzgebiet" })[g.art]).filter(Boolean).join(" · ");
      if (vs.vorher.length === 2) ents.push(v.entities.add({ polyline: { positions: C.Cartesian3.fromDegreesArrayHeights(vs.vorher.flatMap((p) => [p.lon, p.lat, h + 0.8])), width: 3, material: new C.PolylineDashMaterialProperty({ color: C.Color.fromCssColorString("#ff5a4a") }) } }));
      ents.push(v.entities.add({ position: C.Cartesian3.fromDegrees(alt.lon, alt.lat, h + 2), point: { pixelSize: 14, color: C.Color.fromCssColorString("#ff5a4a"), outlineColor: C.Color.WHITE, outlineWidth: 2, disableDepthTestDistance: Number.POSITIVE_INFINITY },
        label: { text: `✕ Hier nicht: ${grund || "ungeeignet"}`, font: "600 14px system-ui", fillColor: C.Color.WHITE, outlineColor: C.Color.BLACK, outlineWidth: 3, style: C.LabelStyle.FILL_AND_OUTLINE, showBackground: true, backgroundColor: C.Color.fromCssColorString("rgba(90,10,5,0.75)"), pixelOffset: new C.Cartesian2(0, -18), disableDepthTestDistance: Number.POSITIVE_INFINITY } }));
      ents.push(v.entities.add({ polyline: { positions: C.Cartesian3.fromDegreesArrayHeights([alt.lon, alt.lat, h + 2, neu.lon, neu.lat, h + 2]), width: 10, material: new C.PolylineArrowMaterialProperty(C.Color.fromCssColorString("#3ddc84")) } }));
    }
    for (const g of k.abriss || []) {
      if (!g.polygon?.length) continue;
      ents.push(v.entities.add({ polyline: { positions: C.Cartesian3.fromDegreesArrayHeights([...g.polygon, g.polygon[0]].flatMap(([la, lo]) => [lo, la, h + 0.6])), width: 2.5, material: C.Color.fromCssColorString("#ff5a4a") } }));
    }
    const titelHoehe = e.art === "hochhaus" ? (e.werte?.hoehe || 60) + 12 : e.art === "bruecke" || e.art === "seilbahn" ? (e.werte?.deck || 8) + 30 : 25;
    ents.push(v.entities.add({ position: C.Cartesian3.fromDegrees(k.lon, k.lat, h + titelHoehe), label: { text: e.art === "seilbahn" ? `${e.werte.typName} · ${Number(e.werte.laenge).toLocaleString("de-DE")} m · ${Number(e.werte.hoehe).toLocaleString("de-DE")} Hm` : e.art === "bruecke" ? (k.meer ? `${e.werte.typName} · ${(e.werte.spannweite / 1000).toLocaleString("de-DE", { maximumFractionDigits: 1 })} km` : `${e.werte.typName} · ${e.werte.spannweite} m`) : e.art === "hochhaus" ? `${e.werte.etagen} Etagen · ${String(e.werte.hoehe).replace(".", ",")} m` : "Abriss", font: "600 15px system-ui", fillColor: C.Color.WHITE, outlineColor: C.Color.BLACK, outlineWidth: 3, style: C.LabelStyle.FILL_AND_OUTLINE, showBackground: true, backgroundColor: C.Color.fromCssColorString("rgba(20,10,2,0.7)"), pixelOffset: new C.Cartesian2(0, -10), disableDepthTestDistance: Number.POSITIVE_INFINITY } }));
    v.scene.requestRender();
    // v10.6.0: vor dem Scan nah an den Bauplatz (Kevin: „nicht aus 20 Kilometer Entfernung“)
    try {
      const lang = e.art === "seilbahn" ? Math.min(2500, e.werte?.spannweite || 600) : e.art === "bruecke" ? (e.werte?.spannweite || 40) + Math.max(0, ...(e.werte?.rampen || [0])) : Math.max(40, (e.werte?.hoehe || 60));
      const nahMitte = C.Cartesian3.fromDegrees(k.lon, k.lat, h + (e.art === "bruecke" || e.art === "seilbahn" ? (e.werte?.deck || 4) / 2 : (e.werte?.hoehe || 40) / 3));
      W3()?.rundflugStopp?.();
      await flug(v, new C.BoundingSphere(nahMitte, lang / 2), (k.achse || 0) + 40, -24, Math.min(k.meer ? 30000 : 900, Math.max(55, lang * 1.4 + 30)), 2.6);
    } catch { /* egal */ }
    if (nr !== lauf) return;
    // v10.5.0: Raster drüberlegen, scannen, in 3D anheben – und dabei erzählen
    let ras = null;
    if (e.ansage) {
      try { ras = raster(v, mm, e, h); } catch (err) { console.warn("Geo-Bau Raster:", err); }
      const satz = sag(e.ansage.start);
      if (ras) { await ras.scannen(); await ras.heben(); }
      await satz;
      if (nr !== lauf) return;
      // v12.9.0: erst planen wie im Ingenieurbüro (Blätter mit Erzählung), dann bauen
      if (e.ansage.plan?.length && aktuell?.blaetter?.length) {
        await mappe(0, [{ blatt: 0, sagen: "" }, ...e.ansage.plan.slice(1)]);
        if (nr !== lauf) return;
      }
    }
    // Schritt für Schritt aufbauen (ohne Gelände: das echte Gelände ist ja da)
    const schritte = (e.schritte || []).map((s) => ({ ...s, teile: (s.teile || []).filter((t) => !t.umgebung && !t.unterirdisch && !(/Rampe/.test(s.status || "") && anpassung.ohne.has(teilX(t) < 0 ? -1 : 1))) })).filter((s) => s.teile.length);
    const pause = handy() ? 500 : 900;
    // v10.7.1: beide Ufer nacheinander bauen, die Kamera fährt bei jedem Schritt nah an das Bauteil
    const folge = [];
    for (const s of schritte) {
      const L = e.werte?.spannweite || 40;
      const seite = (p) => { if (/West\b/.test(p.name)) return -1; if (/Ost\b/.test(p.name)) return 1; const x = teilX(p); return x < -L / 2 + 1 ? -1 : x > L / 2 - 1 ? 1 : 0; };
      const w = s.teile.filter((p) => seite(p) < 0), o = s.teile.filter((p) => seite(p) > 0), m = s.teile.filter((p) => seite(p) === 0);
      if (w.length && o.length && m.length <= s.teile.length * 0.2) {
        folge.push({ ...s, teile: [...w, ...m] }, { ...s, teile: o, sagen: e.art === "seilbahn" ? (/Station/.test(s.status) ? "Jetzt die Bergstation." : "") : "Jetzt das andere Ufer." });
      } else folge.push(s);
    }
    for (const s of folge) {
      if (nr !== lauf || !W3()?.offen?.()) return;
      if (e.art === "bruecke" || e.art === "seilbahn") { try { await bis(zumBauteil(v, mm, s.teile, k.achse || 0, k.meer ? 8000 : 400), 6000); } catch (err) { console.warn("Geo-Bau Kamera:", err); } }
      if (nr !== lauf) return;
      const daten = glb(s.teile, k.achse);
      if (!daten) continue;
      const url = URL.createObjectURL(new Blob([daten], { type: "model/gltf-binary" }));
      const satz = e.ansage ? sag(s.sagen) : null;
      try {
        const m = await bis(C.Model.fromGltfAsync({ url, modelMatrix: mm, upAxis: C.Axis.Z, forwardAxis: C.Axis.X, shadows: handy() ? C.ShadowMode.DISABLED : C.ShadowMode.ENABLED }), 20000);
        if (!m) throw new Error("Modell kam nicht rechtzeitig");
        if (nr !== lauf || v.isDestroyed()) { URL.revokeObjectURL(url); return; }
        v.scene.primitives.add(m);
        aktuell.modelle.push({ m, url });
        v.scene.requestRender();
      } catch (err) { console.warn("Geo-Bau Modell:", err); URL.revokeObjectURL(url); }
      await Promise.all([warte(pause), satz]);
    }
    // Zum Schluss nah ranfliegen, damit man die Details sieht
    if (nr !== lauf || v.isDestroyed()) return;
    try {
      // v17.4.0 Meeresbrücke (18 km): die Runde geht um die Hauptbrücke mit den Pylonen, sonst wäre alles nur ein Strich
      const gr = k.meer && e.werte?.hauptfeld ? e.werte.hauptfeld + 2 * (e.werte.seitenfeld || 0) : e.art === "bruecke" || e.art === "seilbahn" ? (e.werte?.spannweite || 60) : Math.max(40, (e.werte?.hoehe || 60) * 0.8);
      const mitte = C.Cartesian3.fromDegrees(k.lon, k.lat, h + (e.art === "bruecke" || e.art === "seilbahn" ? (e.werte?.deck || 8) : (e.werte?.hoehe || 60) / 2));
      W3()?.rundflugStopp?.();
      if (ras) ras.weg();
      if (aktuell) aktuell.blick = { mitte, gr, achse: k.achse || 0, schritte: folge.length }; // v12.5.0 für den Zeitraffer
      if (e.ansage?.ende) sag(e.ansage.ende);
      await vorfuehren(v, nr, new C.BoundingSphere(mitte, gr / 2), k.achse || 0, gr);
    } catch { /* egal */ }
  }

  // Tageslicht von Süd-Südwest, 38° hoch, mit weichen Schatten – egal wie spät es gerade ist
  function licht(v, mm) {
    const C = window.Cesium;
    try {
      if (!aktuell.altLicht) aktuell.altLicht = { light: v.scene.light, shadows: v.shadows };
      const az = 200 * Math.PI / 180, el = 38 * Math.PI / 180;
      const enu = new C.Cartesian3(-Math.sin(az) * Math.cos(el), -Math.cos(az) * Math.cos(el), -Math.sin(el));
      const dir = C.Matrix4.multiplyByPointAsVector(mm, enu, new C.Cartesian3());
      C.Cartesian3.normalize(dir, dir);
      v.scene.light = new C.DirectionalLight({ direction: dir, intensity: 2.4 });
      if (!handy()) { v.shadows = true; const sm = v.shadowMap; sm.softShadows = true; sm.size = 2048; sm.darkness = 0.42; sm.maximumDistance = 2500; }
    } catch (err) { console.warn("Geo-Bau Licht:", err); }
  }

  async function start(id) {
    const nr = ++lauf;
    weg({ still: true, behalteLauf: true });
    aktuell = { id, ergebnis: null, modelle: [], entities: [] };
    zeigeLaden({ schritte: [] });
    const t0 = Date.now();
    let job = null, frueh = false;
    // v10.7.1: Fotos und Oberflächen schon laden, während der Server rechnet – dann geht der Bau sofort los
    aktuell.vorladen = Promise.all([W3()?.fotoWelt?.().catch(() => null), fotoTexturen()]).catch(() => null);
    while (nr === lauf && Date.now() - t0 < 90000) {
      try { const r = await F().api(`/api/geobau/${id}`); job = r.ok ? await r.json() : null; } catch { job = null; }
      if (!job) { await warte(1000); continue; }
      // gleich zur Stelle fliegen, nicht erst nach der Analyse
      if (!frueh && job.ort?.lat != null) { frueh = true; W3()?.fliege({ lat: job.ort.lat, lon: job.ort.lon, radius: 90, name: job.ort.name || "", nah: true }); }
      if (job.status !== "laeuft") break;
      zeigeLaden(job);
      await warte(700);
    }
    if (nr !== lauf) return;
    if (!job || job.status === "laeuft") { zeigeFehler("Die Analyse dauert zu lange. Versuch es gleich nochmal."); return; }
    if (job.status === "fehler") { zeigeFehler(job.fehler); F().say?.(job.fehler); return; }
    const e = job.ergebnis;
    aktuell.ergebnis = e;
    const skizze = e.hatSkizze ? await skizzeUrl(id) : null;
    aktuell.skizze = skizze;
    if (e.blaetter?.length) aktuell.blaetter = await blattUrls(id, e.blaetter.length);
    zeigeErgebnis(job, skizze);
    if (e.art === "tunnel") { tunnelZeigen(e, nr).catch((err) => console.warn("Geo-Bau Tunnel:", err)); return; }
    if (e.art !== "bruecke" && e.art !== "seilbahn") hinfliegen(e); // Brücke/Seilbahn: aufbauen fliegt selbst nah ran
    aufbauen(e, nr).catch((err) => console.warn("Geo-Bau:", err));
    if (e.sprechen && !e.ansage) F().say?.(e.sprechen); // Brücke: Friday erzählt beim Bauen (aufbauen)
  }

  function weg({ still = false, behalteLauf = false } = {}) {
    if (!behalteLauf) lauf++;
    const v = W3()?._viewer?.();
    if (aktuell) {
      for (const { m, url } of aktuell.modelle) { try { if (v && !v.isDestroyed()) v.scene.primitives.remove(m); } catch { /* egal */ } URL.revokeObjectURL(url); }
      for (const en of aktuell.entities) { try { v?.entities.remove(en); } catch { /* egal */ } }
      if (aktuell.skizze) URL.revokeObjectURL(aktuell.skizze);
      for (const u of aktuell.blaetter || []) if (u) URL.revokeObjectURL(u);
      document.getElementById("geobau-mappe")?.remove();
      if (aktuell.altGlobus && v && !v.isDestroyed()) { try { roentgen(v, false); } catch { /* egal */ } }
      if (aktuell.altLicht && v && !v.isDestroyed()) { try { v.scene.light = aktuell.altLicht.light; v.shadows = aktuell.altLicht.shadows; } catch { /* egal */ } }
      aktuell = null;
      try { W3()?.verstecke([]); } catch { /* egal */ }
      try { v?.scene.requestRender(); } catch { /* egal */ }
    }
    if (!behalteLauf) box?.classList.add("hidden");
    void still;
  }

  // v12.5.0 „Friday 10x“ Stufe 4: Zeitraffer-Video. Baut das Bauwerk im Schnelldurchlauf neu auf (Teil für Teil),
  // die Kamera kreist dabei einmal herum, der 3D-Bildschirm wird aufgenommen (MediaRecorder) und am Mac gespeichert.
  let filmt = false;
  async function zeitraffer() {
    const v = await viewerBereit(), C = window.Cesium;
    const a = aktuell;
    if (filmt) return;
    if (!v || !a?.ergebnis || !a.modelle.length || !a.blick) { F().say?.("Warte, bis der Bau fertig ist, dann mache ich das Video."); return; }
    const typ = ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm"].find((t) => window.MediaRecorder?.isTypeSupported?.(t));
    if (!typ || !v.canvas.captureStream) { F().say?.("Dieser Browser kann den 3D-Bildschirm leider nicht aufnehmen."); return; }
    filmt = true;
    const nr = lauf;
    const knopf = box?.querySelector('[data-k="video"]');
    const knopfText = knopf?.textContent;
    const zeige = (t) => { if (knopf) knopf.textContent = t; };
    W3()?.rundflugStopp?.();
    const modelle = a.modelle.map((x) => x.m);
    const { mitte, gr, achse } = a.blick;
    const kugel = new C.BoundingSphere(mitte, gr / 2);
    const startH = C.Math.toRadians(achse + 35), range = gr * 1.25 + 70;
    const n = modelle.length, proTeil = Math.max(350, Math.min(1200, 9000 / n));
    const vorlauf = 1500, aufbau = n * proTeil, nachlauf = 5000, dauer = vorlauf + aufbau + nachlauf;
    const stueck = [];
    let rec = null;
    try {
      for (const m of modelle) m.show = false;
      v.camera.lookAt(kugel.center, new C.HeadingPitchRange(startH, C.Math.toRadians(-22), range));
      v.scene.requestRender();
      await warte(400);
      rec = new MediaRecorder(v.canvas.captureStream(30), { mimeType: typ, videoBitsPerSecond: handy() ? 4e6 : 10e6 });
      rec.ondataavailable = (ev) => { if (ev.data?.size) stueck.push(ev.data); };
      const fertig = new Promise((ok) => { rec.onstop = ok; });
      rec.start(1000);
      zeige("⏺ Nehme auf …");
      await new Promise((ok) => {
        const t0 = performance.now();
        const bild = (t) => {
          if (nr !== lauf || v.isDestroyed() || aktuell !== a) return ok();
          const z = t - t0, x = Math.min(1, z / dauer);
          const sichtbar = Math.max(0, Math.min(n, Math.ceil((z - vorlauf) / proTeil)));
          for (let i = 0; i < n; i++) modelle[i].show = i < sichtbar;
          // eine ganze Runde, dabei langsam von schräg oben auf Augenhöhe herunter
          v.camera.lookAt(kugel.center, new C.HeadingPitchRange(startH + x * Math.PI * 2, C.Math.toRadians(-22 + x * 14), range * (1 - x * 0.2)));
          v.scene.requestRender();
          zeige(`⏺ ${Math.round(x * 100)} %`);
          if (x < 1) requestAnimationFrame(bild); else ok();
        };
        requestAnimationFrame(bild);
      });
      rec.stop();
      await fertig;
    } catch (err) {
      console.warn("Zeitraffer:", err);
      try { if (rec?.state === "recording") rec.stop(); } catch { /* egal */ }
    } finally {
      for (const m of modelle) { try { m.show = true; } catch { /* egal */ } }
      try { v.camera.lookAtTransform(C.Matrix4.IDENTITY); v.scene.requestRender(); } catch { /* egal */ }
      filmt = false;
    }
    if (!stueck.length || nr !== lauf) { zeige(knopfText); return; }
    const blob = new Blob(stueck, { type: typ.split(";")[0] });
    zeige("💾 Speichere …");
    let name = "";
    try {
      const r = await F().api(`/api/geobau/${a.id}/video`, { method: "POST", body: blob, headers: { "Content-Type": blob.type } });
      const j = await r.json().catch(() => ({}));
      if (r.ok && j.ok) name = j.name;
    } catch { /* unten */ }
    zeige(knopfText);
    if (name) {
      F().say?.("Das Zeitraffer-Video ist fertig. Es liegt im Archiv bei den Videos.");
      window.FridayDiag?.schritt?.(`Zeitraffer gespeichert: ${name}`, "ok");
    } else {
      // Mac nicht erreichbar: dann wenigstens im Browser herunterladen
      const url = URL.createObjectURL(blob);
      const link = Object.assign(document.createElement("a"), { href: url, download: `Zeitraffer.${blob.type.includes("mp4") ? "mp4" : "webm"}` });
      document.body.append(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      F().say?.("Ich konnte das Video nicht am Mac speichern, darum habe ich es heruntergeladen.");
    }
  }

  async function werkstatt() {
    const id = aktuell?.ergebnis?.werkstattId;
    if (!id || !window.FridayWerkstatt) return;
    try {
      const r = await F().api(`/api/werkstatt/job/${id}`);
      if (!r.ok) return;
      const entry = await r.json();
      W3()?.rundflugStopp?.();
      document.documentElement.classList.add("geobau-werkstatt");
      box?.classList.add("hidden");
      window.FridayWerkstatt.play(entry);
      const wb = document.getElementById("werkstatt");
      if (wb) {
        const ob = new MutationObserver(() => {
          if (wb.classList.contains("hidden")) { ob.disconnect(); document.documentElement.classList.remove("geobau-werkstatt"); if (aktuell) box?.classList.remove("hidden"); }
        });
        ob.observe(wb, { attributes: true, attributeFilter: ["class"] });
      }
    } catch { /* egal */ }
  }

  // Aktionen aus Fridays Antworten
  function aktionen(liste = []) {
    const a = (liste || []).filter((x) => typeof x === "string");
    const g = a.find((x) => /^geobau:\d+$/.test(x));
    if (g) { start(Number(g.slice(7))); return; }
    if (a.includes("geobau_weg")) weg();
    if (a.includes("geobau_werkstatt")) werkstatt();
    if (a.includes("geobau_video")) zeitraffer();
    if (a.includes("geobau_plaene")) mappe(0);
    if (a.includes("geobau_bauherr")) bauherr();
  }

  window.FridayGeobau = { aktionen, start, weg, werkstatt, zeitraffer, glb, mappe, bauherr, _anpassen: anGelaendeAnpassen };
})();
