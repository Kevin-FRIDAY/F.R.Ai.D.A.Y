// F.R.Ai.D.A.Y Einzelnes Windrad (v13.0.0) – Kevins Windpark-Video, Teil 2: „Bau mir mal so ein einzelnes Windrad.“
// Server (server/src/windrad.js) rechnet, Aktion windrad:<id>. Hier baut Three.js die Anlage Bauteil für Bauteil auf,
// passend zur Ansage (Ereignis „friday-spricht“), mit Maß-Schildern an den Bauteilen:
//   fundament → Meeresboden im Schnitt (Bodenschichten), Monopile rammt sich auf Einbindetiefe
//   turm      → 4 Sektionen setzen sich auf, Flansch-Ringe mit Schraubenzahl
//   generator → Kamera an die Gondel, Generator fährt auseinander (Stator Kupfer, Rotor mit Magneten, Lager, Nabe)
//   blaetter  → 3 Blätter, Rotor dreht an
//   sturm     → Sturm-Teilchen, Anlage schwankt, Spannungsfarben am Turm (blau → rot)
//   dauer     → Kamera an die Blattwurzel, Bolzen rot, Karte mit Schwingbreite und Wöhlerlinie
//   verstaerkt→ zweite Bolzenreihe grün
//   park      → Kamera fährt weit zurück, Reihen von Anlagen auf dem Meer
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const de = (n, d = 0) => Number(n).toLocaleString("de-DE", { minimumFractionDigits: d, maximumFractionDigits: d });
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const token = () => { try { return localStorage.getItem("friday_token") || ""; } catch { return ""; } };
  const REIHE = ["fundament", "turm", "generator", "blaetter", "sturm", "dauer", "verstaerkt", "park"];
  const ease = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };

  let r = null, schritt = -1, zeiten = {}, sprechNr = null, stellen = null, sprachZuletzt = 0, timer = 0;
  let S = null; // Szene

  // =================================================================== Fenster
  function fenster() {
    let el = $("windrad");
    if (el) return el;
    el = document.createElement("section");
    el.id = "windrad"; el.className = "sheet hidden wr-sheet"; el.setAttribute("aria-label", "Windrad");
    el.innerHTML = `<div class="sheet-box wr-box">
      <header class="sheet-top"><h2 id="wr-titel">Windrad</h2><button id="windrad-x" class="ghost small" title="Schließen">✕</button></header>
      <div class="wr-buehne"><canvas id="wr-canvas"></canvas><div id="wr-schilder"></div><div id="wr-karten"></div></div>
    </div>`;
    document.body.append(el);
    $("windrad-x").addEventListener("click", zu);
    return el;
  }
  function zu() { $("windrad")?.classList.add("hidden"); r = null; clearInterval(timer); if (S) { cancelAnimationFrame(S.raf); S.renderer.dispose(); S = null; } }

  async function starte(id) {
    let d;
    try {
      const res = await fetch(`/api/windrad/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${token()}` } });
      if (!res.ok) return;
      d = await res.json();
    } catch { return; }
    if (!window.THREE) return;
    zu();
    r = d; schritt = -1; zeiten = {}; sprechNr = null; stellen = null; sprachZuletzt = 0;
    const el = fenster();
    el.classList.remove("hidden");
    $("wr-karten").innerHTML = ""; $("wr-schilder").innerHTML = "";
    $("wr-titel").textContent = `Windrad · ${d.anlage?.mw || 15} MW${d.land ? " · an Land" : ""}`;
    szene();
    zuSchritt(0);
    timer = setInterval(() => { if (r && Date.now() - sprachZuletzt > 8000 && schritt < REIHE.length - 1) zuSchritt(schritt + 1); }, 6500);
  }

  function zuSchritt(i) {
    if (!r || i <= schritt || i >= REIHE.length) return;
    for (let k = schritt + 1; k <= i; k++) { zeiten[REIHE[k]] = performance.now(); betrete(REIHE[k]); }
    schritt = i;
  }
  const seit = (art) => (zeiten[art] ? (performance.now() - zeiten[art]) / 1000 : -1);

  addEventListener("friday-spricht", (e) => {
    if (!r) return;
    const d = e.detail || {};
    if (sprechNr == null) {
      const t = String(d.text || "");
      const st = (r.schritte || []).map((s) => t.indexOf(s.start));
      if (st.filter((x) => x >= 0).length < 3) return;
      sprechNr = d.nr; stellen = st;
    } else if (d.nr !== sprechNr) return;
    sprachZuletzt = Date.now();
    const s = Number(d.stelle) || 0;
    let ziel = 0;
    stellen.forEach((x, k) => { if (x >= 0 && x <= s + 2) ziel = k; });
    // v17.5.1: Bricht die Stimme vorzeitig ab (stumm, kein Ton), nicht alles überspringen – der Takt baut weiter.
    if (d.ende) { if (schritt >= REIHE.length - 1 - 1) ziel = REIHE.length - 1; else { ziel = schritt; sprachZuletzt = 0; } }
    zuSchritt(ziel);
  });
  addEventListener("friday-aktionen", (e) => {
    const a = (e.detail?.actions || []).find((x) => typeof x === "string" && x.startsWith("windrad:"));
    if (a) starte(a.slice(8));
  });

  // =================================================================== Karten (Rechenwege)
  function karte(id, html) {
    const box = $("wr-karten");
    if (!box) return;
    box.querySelectorAll(".wr-karte").forEach((k) => { if (k.dataset.k !== id) k.remove(); });
    let k = box.querySelector(`[data-k="${id}"]`);
    if (!k) { k = document.createElement("div"); k.className = "wr-karte"; k.dataset.k = id; box.append(k); }
    k.innerHTML = html;
  }
  const zeile = (a, b) => `<div class="wp-k-zeile"><span>${a}</span><b>${b}</b></div>`;
  function betrete(art) {
    const f = r.fundament, t = r.turm, g = r.generator, s = r.sturm, d = r.dauer, v = r.verstaerkt;
    const st = r.standort || {}, vw = f.verworfen || {};
    if (art === "fundament" && r.land) karte(art, `<div class="wp-k-titel">Geotechnik · Flachgründung</div><div class="wp-k-zahl">Ø ${de(f.D, 1)} m</div>
      ${zeile("Standort: Wind 50 J.", `${de(st.vRef)} m/s · Böe ${de(st.vBoee)} m/s`)}
      ${zeile("Varianten Fundament", `${de(r.varianten?.fundament || 0)} (${de((vw.kippen || 0) + (vw.boden || 0))} verworfen)`)}
      ${zeile("Dicke / Beton / Stahl", `${de(f.hoehe, 1)} m / ${de(f.beton)} m³ / ${de(f.stahl)} t`)}
      ${zeile("Kippen: Exzentrizität / erlaubt", `${de(f.e, 1)} / ${de(f.eMax, 1)} m`)}
      ${zeile("Bodenpressung / zulässig", `${de(f.sigma)} / ${de(f.sigZul)} kPa`)}
      <div class="wp-k-quelle">Klaffende Fuge höchstens bis zur Mitte (e ≤ 0,59 · R), wirksame Kreisfläche · Wind: ${esc(st.quelleWind || "")}</div>`);
    else if (art === "fundament") karte(art, `<div class="wp-k-titel">Geotechnik · Monopile</div><div class="wp-k-zahl">${f.einbinde} m tief</div>
      ${zeile("Standort: Wind 50 J. / Welle 50 J.", `${de(st.vRef)} m/s / ${de(st.hs50, 1)} m`)}
      ${zeile("Varianten Pfahl", `${de(r.varianten?.fundament || 0)} (${de((vw.spannung || 0) + (vw.beulen || 0) + (vw.frequenz || 0))} verworfen)`)}
      ${zeile("Gewählt: Durchmesser / Wand", `${de(f.D, 1)} m / ${de(f.wand * 1000)} mm`)}${zeile("Wassertiefe", `${r.wasser} m`)}
      ${zeile("Spannung / zulässig", `${de(f.sigma)} / ${de(f.fy)} MPa`)}
      ${zeile("Tragfähigkeit (Broms) / Steifigkeit", `≥ ${de(f.Lbroms, 1)} m / ≥ ${de(f.Lsteif)} m`)}
      ${zeile("Pfahl", `${de(f.pfahlLaenge)} m · ${de(f.pfahlMasse)} t`)}
      <div class="wp-k-quelle">Welle: Morison (Airy), H ${de(st.hMax, 1)} m, T ${de(st.tWelle, 1)} s · ${esc(st.quelleWelle || "")} · Wind: ${esc(st.quelleWind || "")}</div>`);
    else if (art === "turm") karte(art, `<div class="wp-k-titel">Turm</div><div class="wp-k-zahl">${de(t.schrauben)} Schrauben</div>
      ${zeile("Länge", `${de(t.laenge)} m in 4 × ${de(t.sektion, 1)} m`)}${zeile("Durchmesser", `${de(t.dUnten, 1)} → ${de(t.dOben, 1)} m`)}
      ${t.flansche.map((x, i) => zeile(`Flansch ${i + 1} (Ø ${de(x.d, 1)} m, ${x.art || ""})`, `${x.schrauben} × ${x.groesse || "M72"}`)).join("")}
      ${zeile("Eigenfrequenz", `${de(f.f0, 3)} Hz (${f.fOk === false ? "weicher Turm, Regelung meidet" : "erlaubt"} ${de(f.f1P, 3)}–${de(f.f3P, 3)})`)}
      <div class="wp-k-quelle">Schrauben = 4·M ÷ (Lochkreis · zulässige Kraft) × 1,3 Abstützung · ${de(r.varianten?.schrauben || 0)} Flansch-Varianten · Eigenfrequenz nach Rayleigh</div>`);
    else if (art === "generator") karte(art, `<div class="wp-k-titel">Direktantrieb</div><div class="wp-k-zahl">${g.pole} Magnete</div>
      ${zeile("Drehmoment", `${de(g.moment / 1e6, 1)} MNm bei ${de(g.drehzahl, 1)} U/min`)}
      ${zeile("Gewählt: Durchmesser × Länge", `${de(g.durchmesser, 2)} × ${de(g.laenge, 1)} m`)}${zeile("Masse", `${de(g.masse)} t`)}
      ${zeile("Frequenz", `${de(g.frequenz, 1)} Hz → Umrichter`)}${zeile("Stator / Getriebe", "Kupfer / keins")}
      ${r.gehaeuse ? zeile("Gehäuse GFK", `${de(r.gehaeuse.dicke * 1000, 1)} mm, Rippen alle ${de(r.gehaeuse.rippen, 1)} m`) : ""}
      <div class="wp-k-quelle">Moment = 2π · r² · Länge · 50 kPa Luftspalt-Schub · ${de(r.varianten?.generator || 0)} Bauformen bis 11 m (Transport)</div>`);
    else if (art === "blaetter") karte(art, `<div class="wp-k-titel">Rotor</div><div class="wp-k-zahl">${de(r.anlage.rotor)} m</div>
      ${zeile("Blattlänge", `${de(r.blaetter.laenge, 1)} m`)}${zeile("Masse je Blatt", `${r.blaetter.masse} t`)}${zeile("Holm-Gurte", `${esc(r.blaetter.werk || "Carbon")}, ${de((r.blaetter.gurt || 0) * 1000)} mm`)}
      ${r.blaetter.durchbiegung ? zeile("Spitze biegt sich / Platz", `${de(r.blaetter.durchbiegung, 1)} / ${de(r.blaetter.abstandSpitze, 1)} m`) : ""}
      ${zeile("Nabenhöhe", `${r.anlage.nabe} m`)}${zeile("Bolzen je Blattwurzel", `${r.blaetter.bolzen} × M48`)}`);
    else if (art === "sturm") karte(art, `<div class="wp-k-titel">50-Jahres-Sturm</div><div class="wp-k-zahl">${s.kmh} km/h</div>
      ${zeile("Böe", `${s.vBoee} m/s`)}${zeile("Moment Turmfuß", `${de(s.moment / 1e6)} MNm`)}${zeile("Spannung", `${de(s.sigma)} MPa`)}
      ${zeile("zulässig (S355 ÷ 1,1)", `${de(s.fy)} MPa`)}<div class="wp-k-zeile gross"><span>Auslastung</span><b>${de(s.auslastung * 100)} %</b></div>
      <div class="wp-k-quelle">Wind auf Turm und stehende Blätter × 1,35${r.land ? "" : " + Welle"}</div>`);
    else if (art === "dauer") karte(art, `<div class="wp-k-titel">${r.blaetter.bolzen} Bolzen je Blatt · ${d.jahre} Jahre</div><div class="wp-k-zahl">${de(d.umdrehungen / 1e6)} Mio. Umdrehungen</div>
      ${woehler(d.dsig, d.nBruch, d.umdrehungen, false)}
      ${d.dM ? zeile("Moment-Schwankung je Umdrehung", `${de(d.dM / 1e6)} MNm`) : ""}
      ${zeile("Schwingbreite je Bolzen", `${de(d.dsig, 1)} MPa`)}${Number.isFinite(d.jahreBruch) && d.jahreBruch < d.jahre ? `<div class="wp-k-zeile gross rot"><span>Bruch nach</span><b>${de(d.jahreBruch, 1)} Jahren</b></div>` : `<div class="wp-k-zeile gross gruen"><span>Lebensdauer</span><b>hält ${d.jahre} Jahre</b></div>`}
      <div class="wp-k-quelle">Eigengewicht (Kante) + Wind (Schlag) · Wöhlerlinie Kerbfall ${d.kat} (EN 1993-1-9), γMf ${de(d.gMf, 2)}, Knick ${de(d.dsigD, 1)} MPa, Grenze ${de(d.dsigL || 0, 1)} MPa</div>`);
    else if (art === "verstaerkt") karte(art, `<div class="wp-k-titel">${v.reihen > 1 ? `${v.reihen} Bolzenreihen` : "Bolzen neu gewählt"} · ${de(r.varianten?.bolzen || 0)} Varianten</div><div class="wp-k-zahl">${v.bolzen} × ${esc(v.groesse || "M48")}</div>
      ${woehler(v.dsig, Infinity, d.umdrehungen, true)}
      ${zeile("Schwingbreite", `${de(v.dsig, 1)} MPa`)}<div class="wp-k-zeile gross gruen"><span>Lebensdauer</span><b>${v.dauerfest ? "dauerfest" : `${de(v.jahre)} Jahre`}</b></div>
      <div class="wp-k-quelle">${de(v.dsig, 1)} × ${de(d.gMf, 2)} = ${de(v.dsig * d.gMf, 1)} MPa liegt unter der Grenze ${de(d.dsigL || d.dsigD, 1)} MPa</div>`);
    else if (art === "park") karte(art, `<div class="wp-k-titel">${r.park.gebiet ? `Windpark ${esc(r.park.gebiet)}` : "Windpark"}</div><div class="wp-k-zahl">${r.park.anzahl} Anlagen</div>
      ${zeile("Leistung", `${de(r.park.anzahl * r.anlage.mw)} MW`)}${r.park.twh ? zeile("Strom im Jahr", `${de(r.park.twh, 1)} TWh`) : ""}
      <div class="wp-k-zeile gross"><span>Haushalte</span><b>${r.park.haushalte >= 1e6 ? `${de(r.park.haushalte / 1e6, 1)} Mio` : de(Math.round(r.park.haushalte / 100) * 100)}</b></div>`);
  }
  // Kleine Schwingungs-Grafik wie im Video: Sinus der Bolzenspannung + Bruchgrenze
  function woehler(dsig, nBruch, n, gut) {
    const pts = [];
    for (let x = 0; x <= 260; x += 2) pts.push(`${x},${(30 - Math.sin(x / 9) * (gut ? 9 : 18)).toFixed(1)}`);
    const farbe = gut ? "#22a35a" : "#d8262e";
    return `<svg class="wr-sinus" viewBox="0 0 260 60"><line x1="0" y1="30" x2="260" y2="30" stroke="rgba(255,255,255,.25)"/>
      <line x1="0" y1="${gut ? 4 : 10}" x2="260" y2="${gut ? 4 : 10}" stroke="${farbe}" stroke-dasharray="4 3"/>
      <polyline fill="none" stroke="${farbe}" stroke-width="2" points="${pts.join(" ")}"/></svg>`;
  }

  // =================================================================== Three.js-Szene
  function szene() {
    const T = window.THREE, canvas = $("wr-canvas");
    const renderer = new T.WebGLRenderer({ canvas, antialias: !matchMedia("(max-width: 760px)").matches, alpha: false });
    renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
    const scene = new T.Scene();
    // Abendhimmel im Friday-Stil: oben tiefblau, am Horizont kühles Grau-Blau
    scene.background = new T.Color(0x0a1422);
    scene.fog = new T.Fog(0x1a2a3d, 1400, 7000);
    const himmel = new T.Mesh(new T.SphereGeometry(11000, 32, 16), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false,
      vertexShader: "varying float h; void main(){ h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
      fragmentShader: "varying float h; void main(){ vec3 a = vec3(0.10,0.16,0.24), b = vec3(0.02,0.05,0.10); gl_FragColor = vec4(mix(a, b, clamp(h*2.2,0.0,1.0)), 1.0); }" }));
    scene.add(himmel);
    const cam = new T.PerspectiveCamera(40, 1, 1, 24000);
    scene.add(new T.HemisphereLight(0xdfe9ff, 0x223344, 0.85));
    const sonne = new T.DirectionalLight(0xfff1dd, 1.0); sonne.position.set(-400, 700, 500); scene.add(sonne);
    const gegen = new T.DirectionalLight(0x88aaff, 0.35); gegen.position.set(500, 200, -400); scene.add(gegen);

    const W = r.wasser, F = r.fundament, Tu = r.turm, A = r.anlage;
    const mat = (c, o = {}) => new T.MeshStandardMaterial({ color: c, roughness: 0.55, metalness: 0.15, ...o });
    const FT = window.FridayFeinteile; // v17.7.0 Feinteile (Schrauben, Geländer, Lampen, Oberflächen)
    const weiss = mat(0xf3f5f7, FT ? { map: FT.textur(T, "lack", [3, 6]), roughness: 0.42 } : {}), gelb = mat(0xf2c21b), stahl = mat(0x6b7480, { metalness: 0.6 }), dunkel = mat(0x2b3138);

    // Meer (halb durchsichtig) und Meeresboden im Schnitt
    // Meer und Meeresboden: ganz, und für das Fundament mit Schnitt vorne (Blick in den Boden wie im Video)
    const ebene = (loch) => {
      const g = new T.Shape([new T.Vector2(-12000, -12000), new T.Vector2(12000, -12000), new T.Vector2(12000, 12000), new T.Vector2(-12000, 12000)]);
      if (loch) g.holes.push(new T.Path([new T.Vector2(-90, 0), new T.Vector2(-90, -90), new T.Vector2(90, -90), new T.Vector2(90, 0)]));
      const geo = new T.ShapeGeometry(g); geo.rotateX(-Math.PI / 2); return geo;
    };
    const land = !!r.land;
    if (land) { scene.background = new T.Color(0x0c1624); scene.fog = new T.Fog(0x1d2c3a, 1400, 7000); }
    const meerMat = new T.MeshStandardMaterial({ color: 0x0f3d5c, transparent: true, opacity: 0.82, roughness: 0.25, metalness: 0.35, depthWrite: false });
    const meer = new T.Mesh(ebene(false), meerMat), meerSchnitt = new T.Mesh(ebene(true), meerMat);
    const grundMat = mat(land ? 0x4f6b38 : 0x8c7a55, { roughness: 1 });
    if (land) meer.visible = meerSchnitt.visible = false;
    const grund = new T.Mesh(ebene(false), grundMat), grundSchnitt = new T.Mesh(ebene(true), grundMat);
    grund.position.y = grundSchnitt.position.y = -W;
    scene.add(meer, meerSchnitt, grund, grundSchnitt);
    // Bodenblock (Schnitt) mit Schichten: hinter dem Pfahl, Schnittfläche zeigt zur Kamera
    const block = new T.Group();
    const schichten = land
      ? [[0, 1, 0x5a4630, "Mutterboden"], [1, 7, 0xa8875a, "Geschiebelehm"], [7, 19, 0xdcc27a, "Schmelzwassersand"], [19, 40, 0x7d6a55, "Geschiebemergel"]]
      : [[0, 6, 0xe3c98a, "Sand, locker"], [6, 24, 0xd2a85e, "Sand, dicht"], [24, 31, 0x7d7590, "Ton"], [31, 54, 0xc39a52, "Sand, sehr dicht"], [54, 95, 0x6f5d4a, "Geschiebemergel"]];
    const tiefBlock = land ? 40 : 95;
    for (const [a, b, c] of schichten) {
      const m = new T.Mesh(new T.BoxGeometry(180, b - a, 90), mat(c, { roughness: 0.95 }));
      m.position.set(0, -W - (a + b) / 2, -45); block.add(m);
    }
    const wasserBox = new T.Mesh(new T.BoxGeometry(180, Math.max(0.01, W), 90), new T.MeshStandardMaterial({ color: 0x1d6fa8, transparent: true, opacity: 0.28, depthWrite: false }));
    wasserBox.position.set(0, -W / 2, -45); if (!land) block.add(wasserBox);
    const kante = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(180, W + tiefBlock, 90)), new T.LineBasicMaterial({ color: 0x9fd4ff, transparent: true, opacity: 0.5 }));
    kante.position.set(0, -(W + tiefBlock) / 2, -45); block.add(kante);
    scene.add(block);

    // Monopile (rammt sich ein) + Übergangsstück
    const pfahl = new T.Group();
    let rohr;
    if (land) {
      // Stahlbeton-Teller (unten zylindrisch, oben schräg zum Sockel) + Sockel mit Ankerkorb
      const beton = mat(0xa9adb2, { roughness: 0.9 });
      const teller = new T.Mesh(new T.CylinderGeometry(F.D / 2, F.D / 2, 1.2, 64), beton); teller.position.y = -F.einbinde + 0.6; pfahl.add(teller);
      const kegel = new T.Mesh(new T.CylinderGeometry(3.4, F.D / 2, F.hoehe - 1.2, 64), beton); kegel.position.y = -F.einbinde + 1.2 + (F.hoehe - 1.2) / 2; pfahl.add(kegel);
      const sockel = new T.Mesh(new T.CylinderGeometry(3.4, 3.4, F.einbinde - F.hoehe + F.tpOben, 48), beton); sockel.position.y = -F.einbinde + F.hoehe + (F.einbinde - F.hoehe + F.tpOben) / 2; pfahl.add(sockel);
      const korb = new T.Mesh(new T.TorusGeometry(3.0, 0.18, 8, 48), gelb); korb.rotation.x = Math.PI / 2; korb.position.y = F.tpOben + 0.05; pfahl.add(korb);
      rohr = teller;
    } else {
      rohr = new T.Mesh(new T.CylinderGeometry(F.D / 2, F.D / 2, F.pfahlLaenge, 48, 1, true), stahl);
      rohr.position.y = -W - F.einbinde + F.pfahlLaenge / 2; pfahl.add(rohr);
      const tp = new T.Mesh(new T.CylinderGeometry(F.D / 2 * 0.86, F.D / 2, F.tpOben + 5, 48), gelb);
      tp.position.y = (F.tpOben - 5) / 2 + 0.01; pfahl.add(tp);
    }
    scene.add(pfahl);

    // Turm aus 4 Sektionen mit Flansch-Ringen
    const turm = new T.Group(); scene.add(turm);
    const sektionen = [];
    for (let i = 0; i < 4; i++) {
      const d0 = Tu.dUnten - (Tu.dUnten - Tu.dOben) * (i / 4), d1 = Tu.dUnten - (Tu.dUnten - Tu.dOben) * ((i + 1) / 4);
      const g = new T.Group();
      const geo = new T.CylinderGeometry(d1 / 2, d0 / 2, Tu.sektion, 40, 8, false);
      const m = new T.Mesh(geo, weiss.clone()); m.position.y = Tu.sektion / 2; g.add(m);
      const ring = new T.Mesh(new T.TorusGeometry(d0 / 2 + 0.15, 0.25, 8, 48), dunkel); ring.rotation.x = Math.PI / 2; g.add(ring);
      g.position.y = F.tpOben + i * Tu.sektion; g.userData = { y: g.position.y, mesh: m };
      turm.add(g); sektionen.push(g);
    }
    // Gondel mit Generator (Direktantrieb), Nabe, Blätter
    const kopf = new T.Group(); kopf.position.y = A.nabe; turm.add(kopf);
    const gondel = new T.Mesh(new T.BoxGeometry(20, 9, 10), weiss); gondel.position.set(4, 0, 0); kopf.add(gondel);
    const gen = new T.Group(); gen.position.set(-8, 0, 0); kopf.add(gen);
    const stator = new T.Mesh(new T.TorusGeometry(4.2, 0.9, 16, 64), mat(0xb87333, { metalness: 0.8, roughness: 0.35 })); stator.rotation.y = Math.PI / 2; gen.add(stator);
    const laeufer = new T.Group(); gen.add(laeufer);
    const laeuferRing = new T.Mesh(new T.CylinderGeometry(5.2, 5.2, 2.2, 64, 1, true), mat(0x3a4048, { side: T.DoubleSide, metalness: 0.7 })); laeuferRing.rotation.z = Math.PI / 2; laeufer.add(laeuferRing);
    const magnetGeo = new T.BoxGeometry(1.6, 0.25, 0.12), magnetMat = mat(0x8f99a6, { metalness: 0.9 });
    const magnete = new T.InstancedMesh(magnetGeo, magnetMat, r.generator.pole);
    const dummy = new T.Object3D();
    for (let i = 0; i < r.generator.pole; i++) {
      const a = (i / r.generator.pole) * Math.PI * 2;
      dummy.position.set(0, Math.cos(a) * 5.05, Math.sin(a) * 5.05); dummy.rotation.set(a, 0, 0); dummy.updateMatrix(); magnete.setMatrixAt(i, dummy.matrix);
    }
    laeufer.add(magnete);
    const lager = new T.Mesh(new T.CylinderGeometry(1.6, 1.6, 3, 32), dunkel); lager.rotation.z = Math.PI / 2; gen.add(lager);
    const rotor = new T.Group(); rotor.position.set(-13, 0, 0); kopf.add(rotor);
    const nabe = new T.Mesh(new T.SphereGeometry(3.4, 32, 16), weiss); nabe.scale.set(1.3, 1, 1); rotor.add(nabe);
    // Blattwurzel-Bolzen (rot, später grün + zweite Reihe)
    const bolzenRinge = [];
    const blaetter = [];
    const blattGeo = blattForm(T, A.blatt);
    const blattMat = FT ? mat(0xffffff, { vertexColors: true, map: FT.textur(T, "gfk"), roughness: 0.35 }) : weiss;
    for (let i = 0; i < 3; i++) {
      const arm = new T.Group(); arm.rotation.x = (i * Math.PI * 2) / 3; rotor.add(arm);
      const b = new T.Mesh(blattGeo, blattMat); b.position.y = 3; arm.add(b); blaetter.push(b);
      const ring = boltRing(T, r.blaetter.bolzen, 2.3, 0xd8262e); ring.position.y = 3.05; arm.add(ring);
      const ring2 = boltRing(T, r.blaetter.bolzen, 2.0, 0x22c55e); ring2.position.y = 3.05; ring2.visible = false; arm.add(ring2);
      bolzenRinge.push({ ring, ring2 });
    }
    const fein = FT ? feinteile(T, FT, { mat, weiss, gelb, stahl, dunkel, sektionen, kopf, rotor, pfahl, scene, land, W, F, Tu, A, stator, blaetter, bolzen: r.blaetter.bolzen }) : { leuchten: [], turmLicht: null };

    // Park (Instanzen, erst am Ende sichtbar)
    const parkGruppe = new T.Group(); parkGruppe.visible = false; scene.add(parkGruppe);
    const mini = new T.Group();
    const mT = new T.Mesh(new T.CylinderGeometry(2.8, 4, A.nabe, 12), weiss); mT.position.y = A.nabe / 2; mini.add(mT);
    for (let i = 0; i < 3; i++) { const bl = new T.Mesh(new T.BoxGeometry(1.5, A.blatt, 3), weiss); bl.geometry.translate(0, A.blatt / 2, 0); bl.position.set(-6, A.nabe, 0); bl.rotation.x = (i * Math.PI * 2) / 3 + 0.3; mini.add(bl); }
    const abst = land ? 700 : 1050, reihen = land ? 3 : 7, proReihe = Math.ceil((r.park.anzahl || 133) / reihen);
    let n = 0;
    for (let a = 0; a < reihen && n < r.park.anzahl; a++) for (let b = 0; b < proReihe && n < r.park.anzahl; b++, n++) {
      if (a === 0 && b === 0) continue;
      const k = mini.clone(); k.position.set(-b * abst - (a % 2) * abst / 2, 0, -a * abst * 1.4); parkGruppe.add(k);
    }

    // Sturm-Teilchen
    const teilchenN = 600, tGeo = new T.BufferGeometry(), tPos = new Float32Array(teilchenN * 6);
    for (let i = 0; i < teilchenN; i++) { const x = -300 + Math.random() * 600, y = Math.random() * 320, z = -150 + Math.random() * 300; tPos.set([x, y, z, x + 14, y, z], i * 6); }
    tGeo.setAttribute("position", new T.BufferAttribute(tPos, 3));
    const teilchen = new T.LineSegments(tGeo, new T.LineBasicMaterial({ color: 0x55606e, transparent: true, opacity: 0 })); scene.add(teilchen);

    S = { fein, T, renderer, scene, cam, meer, meerSchnitt, grund, grundSchnitt, schichten, pfahl, rohr, sektionen, kopf, gen, stator, laeufer, lager, rotor, blaetter, bolzenRinge, parkGruppe, teilchen, tPos, turm, block, raf: 0, blick: { ziel: new T.Vector3(0, -W, 0), dist: 260, hoch: 0.25, dreh: 1.3 }, ziehen: null };
    // Ziehen dreht die Kamera
    canvas.addEventListener("pointerdown", (e) => { S && (S.ziehen = { x: e.clientX, y: e.clientY, d: S.blick.dreh, h: S.blick.hoch }); });
    addEventListener("pointerup", () => { if (S) S.ziehen = null; });
    addEventListener("pointermove", (e) => { if (S?.ziehen) { S.blick.dreh = S.ziehen.d - (e.clientX - S.ziehen.x) * 0.006; S.blick.hoch = Math.max(-0.3, Math.min(1.2, S.ziehen.h + (e.clientY - S.ziehen.y) * 0.004)); S.handDreh = performance.now(); } });
    canvas.addEventListener("wheel", (e) => { if (S) { S.zoomFaktor = Math.max(0.4, Math.min(3, (S.zoomFaktor || 1) * (e.deltaY > 0 ? 1.1 : 0.9))); e.preventDefault(); } }, { passive: false });
    const t0 = performance.now();
    const lauf = () => { if (!S) return; bild((performance.now() - t0) / 1000); S.raf = requestAnimationFrame(lauf); };
    lauf();
  }
  // Blatt: verjüngt, leicht verdreht (Profil als flache Ellipse)
  function blattForm(T, L) {
    const geo = new T.CylinderGeometry(0.4, 2.2, L, 14, 24, false);
    geo.translate(0, L / 2, 0);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i), f = y / L, x = p.getX(i), z = p.getZ(i);
      const breite = f < 0.2 ? 1 + f * 7 : 2.4 - (f - 0.2) * 2.4; // breiteste Stelle bei 20 %
      const tw = (1 - f) * 0.35;
      const xx = x * breite * 1.6, zz = z * 0.45;
      p.setXYZ(i, xx * Math.cos(tw) - zz * Math.sin(tw), y, xx * Math.sin(tw) + zz * Math.cos(tw));
    }
    geo.computeVertexNormals();
    // Tageskennzeichnung: von der Spitze aus 3 Streifen rot – weiß – rot, je 6 m (wie an echten Anlagen über 100 m)
    const col = new Float32Array(p.count * 3), b6 = Math.min(0.06, 6 / L);
    for (let i = 0; i < p.count; i++) {
      const f = p.getY(i) / L, rot = f > 1 - b6 || (f > 1 - 3 * b6 && f <= 1 - 2 * b6);
      col.set(rot ? [0.82, 0.08, 0.1] : [1, 1, 1], i * 3);
    }
    geo.setAttribute("color", new T.BufferAttribute(col, 3));
    return geo;
  }

  // v17.7.0 Feinteile: Flansch-Schrauben, Schweißnähte, Turmtür, Plattform mit Geländer, Bootsanleger, Kabel,
  // Kolkschutz, Gondel mit Kühler/Messmast/Flugbefeuerung, Blattlager mit Muttern, Generator-Nuten
  function feinteile(T, FT, o) {
    const { mat, weiss, gelb, stahl, dunkel, sektionen, kopf, rotor, pfahl, scene, land, W, F, Tu, A } = o;
    const leuchten = [];
    const mm = (g) => (Number(String(g || "M72").replace(/\D/g, "")) || 72) / 1000;
    const naht = mat(0xd5d9de, { roughness: 0.5 });
    // --- Turm: Flansch-Platte mit allen Schrauben je Stoß, 3 Rundnähte je Sektion, Tür unten
    sektionen.forEach((g, i) => {
      const d0 = Tu.dUnten - (Tu.dUnten - Tu.dOben) * (i / 4), d1 = Tu.dUnten - (Tu.dUnten - Tu.dOben) * ((i + 1) / 4), fl = Tu.flansche[i] || {};
      const platte = new T.Mesh(new T.CylinderGeometry(d0 / 2 + 0.34, d0 / 2 + 0.34, 0.22, 72), mat(0x4a5058, { metalness: 0.7, roughness: 0.4 }));
      platte.position.y = 0.11; g.add(platte);
      const d = mm(fl.groesse);
      g.add(FT.muttern(T, FT.kranz(fl.schrauben || 120, d0 / 2 + 0.2, 0.22), { d, farbe: 0x3c4249 }));
      for (const f of [0.25, 0.5, 0.75]) {
        const rr = (d0 + (d1 - d0) * f) / 2;
        const n = new T.Mesh(new T.TorusGeometry(rr + 0.005, 0.035, 6, 72), naht); n.rotation.x = Math.PI / 2; n.position.y = Tu.sektion * f; g.add(n);
      }
      if (i === 0) {
        // Tür mit Rahmen, Griff, Lüftungsgitter und Typenschild, davor Podest mit Treppe
        const tuer = new T.Group(); tuer.position.set(0, land ? 1.4 : 1.6, d0 / 2 - 0.05); g.add(tuer);
        const rahmen = new T.Mesh(new T.BoxGeometry(1.3, 2.5, 0.3), mat(0xcfd4d9)); rahmen.position.y = 1.25; tuer.add(rahmen);
        const blatt = new T.Mesh(new T.BoxGeometry(1.0, 2.15, 0.08), mat(0x8e979f, { metalness: 0.5, roughness: 0.4 })); blatt.position.set(0, 1.15, 0.16); tuer.add(blatt);
        const griff = new T.Mesh(new T.BoxGeometry(0.18, 0.04, 0.05), mat(0x222222, { metalness: 0.8 })); griff.position.set(0.34, 1.1, 0.22); tuer.add(griff);
        for (let k = 0; k < 6; k++) { const l = new T.Mesh(new T.BoxGeometry(0.7, 0.025, 0.03), dunkel); l.position.set(0, 0.3 + k * 0.07, 0.21); tuer.add(l); }
        const ts = FT.tafel(T, `${A.mw || 15} MW · Nr. 1\nFRIDAY WIND`, { b: 0.6, h: 0.3, hinten: "#f4f6f7", vorn: "#1c2b3a", rand: "#1c2b3a" }); ts.position.set(-1.0, 1.7, 0.03); tuer.add(ts);
        const lampe = FT.leuchte(T, 0xfff1c8, 0.07, { gross: 10 }); lampe.position.set(0, 2.6, 0.25); tuer.add(lampe);
        const podest = new T.Mesh(new T.BoxGeometry(2.6, 0.08, 1.8), FT ? mat(0x9ea6ae, { map: FT.textur(T, "verzinkt", [3, 2]), metalness: 0.6 }) : stahl); podest.position.set(0, -0.04, 1.05); tuer.add(podest);
        const gl = FT.gelaender(T, 2.6, { hoehe: 1.1, abstand: 0.65, farbe: 0xb9c1c8 }); gl.position.set(0, 0, 1.92); tuer.add(gl);
        for (const sx of [-1, 1]) { const st = FT.gelaender(T, 1.8, { hoehe: 1.1, abstand: 0.6, farbe: 0xb9c1c8 }); st.rotation.y = Math.PI / 2; st.position.set(sx * 1.28, 0, 1.0); if (sx > 0) tuer.add(st); }
        const stufen = Math.max(4, Math.round(((land ? 1.4 : 1.6) + 0.0) / 0.2));
        for (let k = 0; k < stufen; k++) { const st = new T.Mesh(new T.BoxGeometry(1.0, 0.04, 0.28), stahl); st.position.set(-1.9 - k * 0.24, -0.2 - k * 0.2, 1.4); tuer.add(st); }
      }
    });
    // Turmkopf: Azimutlager-Kranz unter der Gondel
    const oben = Tu.dOben / 2;
    const azi = new T.Mesh(new T.CylinderGeometry(oben + 0.2, oben + 0.2, 0.5, 64), mat(0x3a4047, { metalness: 0.7 })); azi.position.y = -5.0; kopf.add(azi);
    kopf.add(Object.assign(FT.muttern(T, FT.kranz(Tu.flansche[3]?.schrauben || 100, oben + 0.05, -4.75), { d: 0.064, farbe: 0x30353b }), {}));
    // Hindernisfeuer in halber Nabenhöhe (4 rote Lampen rund um den Turm)
    const turmLicht = new T.Group(); turmLicht.position.y = A.nabe * 0.5; o.sektionen[0].parent.add(turmLicht);
    const dMitte = Tu.dUnten - (Tu.dUnten - Tu.dOben) * ((A.nabe * 0.5 - F.tpOben) / Tu.laenge);
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + Math.PI / 4, l = FT.leuchte(T, 0xff2420, 0.22, { gross: 14, blink: 0.5 });
      l.position.set(Math.cos(a) * (dMitte / 2 + 0.25), 0, Math.sin(a) * (dMitte / 2 + 0.25)); turmLicht.add(l); leuchten.push(l);
      const h = new T.Mesh(new T.BoxGeometry(0.5, 0.12, 0.3), dunkel); h.position.copy(l.position).multiplyScalar(0.97); turmLicht.add(h);
    }

    // --- Gondel: Fugen, Dachluke, Kühler mit Lamellen, Messmast (Anemometer + Fahne), Flugbefeuerung, Geländer am Heck
    const gx = 4, gl = 20, gh = 9, gb = 10;
    const fuge = mat(0xc4cad0);
    for (const x of [-3, 2, 7, 11]) for (const s of [-1, 1]) { const f = new T.Mesh(new T.BoxGeometry(0.06, gh + 0.02, 0.02), fuge); f.position.set(x, 0, s * (gb / 2 + 0.005)); kopf.add(f); }
    for (const x of [-3, 2, 7, 11]) { const f = new T.Mesh(new T.BoxGeometry(0.06, 0.02, gb + 0.02), fuge); f.position.set(x, gh / 2 + 0.005, 0); kopf.add(f); }
    const luke = new T.Mesh(new T.BoxGeometry(2.2, 0.12, 1.6), mat(0xd9dee3)); luke.position.set(-1, gh / 2 + 0.06, -2.4); kopf.add(luke);
    const kuehler = new T.Group(); kuehler.position.set(gx + 4.5, gh / 2, 0); kopf.add(kuehler);
    const kRahmen = mat(0xe6e9ec);
    for (const s of [-1, 1]) { const w = new T.Mesh(new T.BoxGeometry(5.0, 2.6, 0.15), kRahmen); w.position.set(0, 1.3, s * 3); kuehler.add(w); }
    kuehler.add(FT.viele(T, new T.BoxGeometry(0.04, 2.3, 5.8), mat(0x9aa3ab, { metalness: 0.6 }), 40, (q, i) => q.position.set(-2.4 + i * 0.123, 1.3, 0)));
    const kDach = new T.Mesh(new T.BoxGeometry(5.0, 0.1, 6.15), kRahmen); kDach.position.y = 2.6; kuehler.add(kDach);
    const heck = FT.gelaender(T, 6, { hoehe: 1.1, abstand: 1, farbe: 0xf2c21b }); heck.position.set(gx + gl / 2 - 3.2, gh / 2, -gb / 2 + 0.3); kopf.add(heck);
    const heck2 = FT.gelaender(T, 9.4, { hoehe: 1.1, abstand: 1, farbe: 0xf2c21b }); heck2.rotation.y = Math.PI / 2; heck2.position.set(gx + gl / 2 - 0.2, gh / 2, 0); kopf.add(heck2);
    const mast = new T.Group(); mast.position.set(gx + gl / 2 - 1.2, gh / 2, 0); kopf.add(mast);
    const stange = new T.Mesh(new T.CylinderGeometry(0.06, 0.08, 4, 10), stahl); stange.position.y = 2; mast.add(stange);
    const quer = new T.Mesh(new T.BoxGeometry(0.06, 0.06, 3.2), stahl); quer.position.y = 3.6; mast.add(quer);
    const anemo = new T.Group(); anemo.position.set(0, 4.1, 1.5); mast.add(anemo);
    const sch = mat(0x222222);
    for (let k = 0; k < 3; k++) { const arm = new T.Mesh(new T.BoxGeometry(0.4, 0.02, 0.02), sch); const a = (k / 3) * Math.PI * 2; arm.position.set(Math.cos(a) * 0.2, 0, Math.sin(a) * 0.2); arm.rotation.y = -a; anemo.add(arm); const becher = new T.Mesh(new T.SphereGeometry(0.07, 10, 6, 0, Math.PI), sch); becher.position.set(Math.cos(a) * 0.4, 0, Math.sin(a) * 0.4); becher.rotation.y = -a; anemo.add(becher); }
    const ast = new T.Mesh(new T.CylinderGeometry(0.02, 0.02, 0.5, 6), stahl); ast.position.set(0, 3.85, 1.5); mast.add(ast);
    const fahne = new T.Group(); fahne.position.set(0, 4.0, -1.5); mast.add(fahne);
    const fStiel = new T.Mesh(new T.BoxGeometry(0.7, 0.02, 0.02), sch); fStiel.position.x = 0.3; fahne.add(fStiel);
    const fBlatt = new T.Mesh(new T.BoxGeometry(0.02, 0.22, 0.3), sch); fBlatt.position.x = 0.62; fahne.add(fBlatt);
    for (const z of [-1.5, 1.5]) { const l = FT.leuchte(T, 0xff2420, 0.18, { gross: 16, blink: 0.5 }); l.position.set(0, 3.75, z * 0.55); mast.add(l); leuchten.push(l); }
    // --- Rotor: Spinner-Naht, Blattlager-Ringe mit allen Muttern
    const spinnerNaht = new T.Mesh(new T.TorusGeometry(3.38, 0.03, 6, 64), naht); spinnerNaht.rotation.y = Math.PI / 2; rotor.add(spinnerNaht);
    o.blaetter.map((b) => b.parent).forEach((arm) => {
      const lagerRing = new T.Mesh(new T.CylinderGeometry(2.55, 2.55, 0.35, 64), mat(0x3a4047, { metalness: 0.7, roughness: 0.4 })); lagerRing.position.y = 2.85; arm.add(lagerRing);
      arm.add(FT.muttern(T, FT.kranz(o.bolzen || 128, 2.3, 3.02), { d: 0.048, farbe: 0x2e3338 }));
    });
    // --- Fundament
    let kolk = null;
    if (!land) {
      const tpR = (F.D / 2) * 0.86;
      // Plattform (Gitterrost) mit Geländer, Kran (Davit), Bootsanleger mit Fendern und Leiter, J-Rohre für die Kabel
      const rost = new T.Mesh(new T.CylinderGeometry(tpR + 3.2, tpR + 3.2, 0.3, 64, 1, false), mat(0x9ea6ae, { map: FT.textur(T, "verzinkt", [10, 1]), metalness: 0.6 })); rost.position.y = F.tpOben - 0.15; pfahl.add(rost);
      for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2, kon = new T.Mesh(new T.BoxGeometry(3.3, 0.3, 0.25), gelb); kon.position.set(Math.cos(a) * (tpR + 1.6), F.tpOben - 0.5, Math.sin(a) * (tpR + 1.6)); kon.rotation.y = -a; kon.rotation.z = 0; pfahl.add(kon); }
      const ring = FT.ringGelaender(T, tpR + 3.05, { farbe: 0xf2c21b }); ring.position.y = F.tpOben; pfahl.add(ring);
      const davit = new T.Group(); davit.position.set(-(tpR + 1.6), F.tpOben, 0.8); pfahl.add(davit);
      const dS = new T.Mesh(new T.CylinderGeometry(0.15, 0.2, 4.5, 12), gelb); dS.position.y = 2.25; davit.add(dS);
      const dA = new T.Mesh(new T.BoxGeometry(3.2, 0.25, 0.25), gelb); dA.position.set(-1.4, 4.4, 0); davit.add(dA);
      const dSeil = new T.Mesh(new T.CylinderGeometry(0.02, 0.02, 3, 6), dunkel); dSeil.position.set(-2.9, 2.9, 0); davit.add(dSeil);
      const anleger = new T.Group(); anleger.rotation.y = -Math.PI / 2 + 0.25; pfahl.add(anleger);
      const fender = mat(0x1d1f22, { roughness: 0.9 });
      for (const dx of [-0.8, 0.8]) {
        const r0 = F.D / 2 + 1.3, h = F.tpOben + 2;
        const rohr = new T.Mesh(new T.CylinderGeometry(0.22, 0.22, h, 12), gelb); rohr.position.set(dx, -3 + h / 2 - 2, r0); anleger.add(rohr);
        for (const y of [-2, 3, 8]) { const f2 = new T.Mesh(new T.CylinderGeometry(0.42, 0.42, 1.8, 14), fender); f2.position.set(dx, y, r0); anleger.add(f2); }
        for (const y of [0, F.tpOben - 6]) { const st = new T.Mesh(new T.BoxGeometry(0.2, 0.2, 1.3), gelb); st.position.set(dx, y, r0 - 0.65); anleger.add(st); }
      }
      anleger.add(FT.viele(T, new T.CylinderGeometry(0.03, 0.03, 1.6, 6).rotateZ(Math.PI / 2), gelb, Math.round((F.tpOben + 3) / 0.3), (q, i) => q.position.set(0, -3 + i * 0.3, F.D / 2 + 1.3)));
      const kabelMat = { r: 0.16, farbe: 0x1a1c1f };
      for (const [k, a] of [[0, 2.4], [1, 2.75]]) {
        const rx = Math.cos(a) * (F.D / 2 + 0.6), rz = Math.sin(a) * (F.D / 2 + 0.6);
        const jt = new T.Mesh(new T.CylinderGeometry(0.3, 0.3, F.tpOben - 2 + W, 12), gelb); jt.position.set(rx, (F.tpOben - 2 - W) / 2, rz); pfahl.add(jt);
        const pts = [new T.Vector3(rx, -W + 0.6, rz), new T.Vector3(rx * 1.6, -W + 0.3, rz * 1.6), new T.Vector3(rx * 3 - 30, -W + 0.25, rz * 2 + k * 6), new T.Vector3(-260, -W + 0.25, rz * 2 + k * 18)];
        pfahl.add(FT.kabel(T, pts, kabelMat));
      }
      // Kolkschutz: Steinschüttung rund um den Pfahl auf dem Meeresboden
      const r0 = zufallsReihe(91);
      kolk = FT.viele(T, new T.DodecahedronGeometry(0.7, 0), mat(0x6f6a62, { roughness: 1, flatShading: true }), 420, (q, i) => {
        const a = r0() * Math.PI * 2, rr = F.D / 2 + 0.6 + Math.pow(r0(), 0.8) * 13;
        q.position.set(Math.cos(a) * rr, -W + 0.2 + r0() * 0.4, Math.sin(a) * rr); q.rotation.set(r0() * 3, r0() * 3, r0() * 3); const s = 0.5 + r0() * 0.9; q.scale.set(s, s * 0.7, s);
      });
      scene.add(kolk);
    } else {
      // Trafostation neben dem Turm, Kabel im Graben dorthin, Kranstellfläche aus Schotter
      const trafo = new T.Group(); trafo.position.set(14, 0, 9); trafo.rotation.y = -0.4; scene.add(trafo);
      const haus = new T.Mesh(new T.BoxGeometry(4.5, 2.8, 2.6), mat(0xb9b4a6, { map: FT.textur(T, "betonhell"), roughness: 0.9 })); haus.position.y = 1.4; trafo.add(haus);
      const dach = new T.Mesh(new T.BoxGeometry(4.8, 0.2, 2.9), mat(0x5b5f63)); dach.position.y = 2.9; trafo.add(dach);
      for (const x of [-1.3, 0.2]) { const t2 = new T.Mesh(new T.BoxGeometry(1.0, 2.0, 0.06), mat(0x7f878e, { metalness: 0.5 })); t2.position.set(x, 1.1, 1.31); trafo.add(t2); }
      trafo.add(FT.viele(T, new T.BoxGeometry(0.8, 0.03, 0.05), dunkel, 8, (q, i) => q.position.set(1.6, 0.6 + i * 0.12, 1.32)));
      const warn = FT.tafel(T, "⚡ 20 kV", { b: 0.5, h: 0.4, hinten: "#f2c21b", vorn: "#111111", rand: "#111111" }); warn.position.set(-0.55, 1.6, 1.34); trafo.add(warn);
      const flaeche = new T.Mesh(new T.PlaneGeometry(40, 24), mat(0xffffff, { map: FT.textur(T, "kies", [10, 6]), roughness: 1 })); flaeche.rotation.x = -Math.PI / 2; flaeche.position.set(-14, 0.03, 18); scene.add(flaeche);
      const graben = FT.kabel(T, [new T.Vector3(0, 0.05, F.D / 2 * 0.4), new T.Vector3(6, 0.05, 6), new T.Vector3(13, 0.05, 8.4)], { r: 0.25, farbe: 0x3a2c1c, glanz: 1 }); scene.add(graben);
    }
    // --- Generator: Nuten/Zähne im Stator (sieht man beim Auseinanderfahren)
    const stator = o.stator;
    if (stator) stator.add(FT.viele(T, new T.BoxGeometry(0.18, 0.5, 1.4), mat(0x8c5a2b, { metalness: 0.8, roughness: 0.35 }), 96, (q, i) => { const a = (i / 96) * Math.PI * 2; q.position.set(Math.cos(a) * 4.2, Math.sin(a) * 4.2, 0); q.rotation.z = a; }));
    return { leuchten, turmLicht, kolk };
  }
  function zufallsReihe(s) { let x = s; return () => ((x = (x * 16807) % 2147483647) / 2147483647); }

  function boltRing(T, n, rad, farbe) {
    const m = new T.InstancedMesh(new T.CylinderGeometry(0.06, 0.06, 0.5, 6), new T.MeshStandardMaterial({ color: farbe, emissive: farbe, emissiveIntensity: 0.4 }), n);
    const d = new T.Object3D();
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; d.position.set(Math.cos(a) * rad, 0, Math.sin(a) * rad); d.updateMatrix(); m.setMatrixAt(i, d.matrix); }
    return m;
  }

  // Schilder an Bauteilen (HTML, dem 3D-Punkt folgend)
  function schild(id, pos, text, an) {
    const box = $("wr-schilder");
    if (!box || !S) return;
    let el = box.querySelector(`[data-s="${id}"]`);
    if (!an) { el?.remove(); return; }
    if (!el) { el = document.createElement("div"); el.className = "wr-schild"; el.dataset.s = id; box.append(el); }
    if (el.textContent !== text) el.textContent = text;
    const v = pos.clone().project(S.cam);
    const c = S.renderer.domElement.getBoundingClientRect();
    el.style.transform = `translate(${((v.x + 1) / 2 * c.width).toFixed(0)}px, ${((1 - v.y) / 2 * c.height).toFixed(0)}px)`;
    el.style.opacity = v.z < 1 ? "1" : "0";
  }

  function bild(t) {
    const { T, renderer, cam, scene } = S;
    const c = renderer.domElement, w = c.clientWidth, h = c.clientHeight;
    if (c.width !== Math.round(w * renderer.getPixelRatio()) || c.height !== Math.round(h * renderer.getPixelRatio())) { renderer.setSize(w, h, false); cam.aspect = w / Math.max(1, h); cam.updateProjectionMatrix(); }
    const F = r.fundament, A = r.anlage, Tu = r.turm, W = r.wasser;
    const V = (x, y, z) => new T.Vector3(x, y, z);

    // --- Fundament: Pfahl kommt von oben und rammt sich ein
    const tf = seit("fundament");
    const ein = ease((tf - 0.3) / 2.6);
    S.pfahl.visible = tf >= 0;
    S.pfahl.position.y = (1 - ein) * (F.einbinde + 40);
    // --- Turm: Sektionen setzen sich nacheinander auf
    const tt = seit("turm");
    S.sektionen.forEach((g, i) => { const e = ease((tt - i * 0.6) / 0.9); g.visible = e > 0; g.position.y = g.userData.y + (1 - e) * 60; });
    // --- Kopf + Generator
    const tg = seit("generator");
    S.kopf.visible = tg >= 0;
    const explo = tg >= 0 ? ease(tg / 1.6) * (1 - ease((seit("blaetter") >= 0 ? seit("blaetter") : 0) / 1.2)) : 0;
    S.stator.position.x = -explo * 6; S.laeufer.position.x = -explo * 14; S.lager.position.x = explo * 6;
    S.kopf.position.y = A.nabe + (1 - ease(tg / 0.9)) * 40;
    // --- Blätter
    const tb = seit("blaetter");
    S.blaetter.forEach((b, i) => { const e = ease((tb - i * 0.4) / 0.8); b.visible = e > 0; b.scale.set(1, Math.max(0.01, e), 1); });
    const ts = seit("sturm"), td = seit("dauer"), tv = seit("verstaerkt"), tp = seit("park");
    const sturmAn = ts >= 0 && td < 0;
    const dreh = tb >= 1.2 ? (sturmAn ? 0 : 0.68) : 0; // im Sturm steht der Rotor (Fahnenstellung)
    S.rotor.rotation.x += dreh * 0.016;
    S.laeufer.rotation.x = S.rotor.rotation.x;
    // --- Sturm: Schwanken + Spannungsfarben + Teilchen
    const schwank = sturmAn ? Math.sin(t * 1.3) * 0.012 * ease(ts / 1.5) + 0.01 * ease(ts / 1.5) : 0;
    S.turm.rotation.z = -schwank;
    S.sektionen.forEach((g, i) => {
      const m = g.userData.mesh.material;
      if (sturmAn) { const k = (3 - i) / 3 * r.sturm.auslastung; m.color.setHSL(0.62 - 0.62 * Math.min(1, k * 1.15), 0.85, 0.5); }
      else m.color.set(0xf3f5f7);
    });
    S.teilchen.material.opacity = sturmAn ? 0.55 : 0;
    if (sturmAn) { const p = S.tPos; for (let i = 0; i < p.length; i += 6) { p[i] += 9; p[i + 3] += 9; if (p[i] > 320) { p[i] -= 640; p[i + 3] -= 640; } } S.teilchen.geometry.attributes.position.needsUpdate = true; }
    // --- Bolzen
    const haelt = !(Number.isFinite(r.dauer.jahreBruch) && r.dauer.jahreBruch < r.dauer.jahre);
    const gruen = tv >= 0 || haelt;
    S.bolzenRinge.forEach(({ ring, ring2 }) => { ring.visible = td >= 0; ring2.visible = tv >= 0 && (r.verstaerkt.reihen || 2) > 1; ring.material.color.set(gruen ? 0x22c55e : 0xd8262e); ring.material.emissive.set(gruen ? 0x22c55e : 0xd8262e); ring.material.emissiveIntensity = !gruen && td >= 0 ? 0.4 + 0.4 * Math.sin(t * 6) : 0.4; });
    // --- Park
    S.parkGruppe.visible = tp >= 0;
    const schnitt = tt < 0 || tt < 1.2; // Schnitt nur beim Fundament und kurz danach
    S.block.visible = schnitt; S.meerSchnitt.visible = S.grundSchnitt.visible = schnitt; S.meer.visible = S.grund.visible = !schnitt;
    if (r.land) S.meer.visible = S.meerSchnitt.visible = false;
    if (window.FridayFeinteile && S.fein) { window.FridayFeinteile.blinken(S.fein.leuchten, t); if (S.fein.turmLicht) S.fein.turmLicht.visible = tt > 2.4; }
    S.scene.fog.near = tp >= 0 ? 4000 : 1400; S.scene.fog.far = tp >= 0 ? 16000 : 7000;

    // --- Kamera je Schritt
    let ziel = r.land ? V(0, -6, 0) : V(0, -W * 0.75, 0), dist = r.land ? 140 : 250, hoch = 0.2, drehZiel = null;
    if (tt < 0) drehZiel = 1.45; // beim Fundament auf die Schnittfläche schauen
    if (tt >= 0) { ziel = V(0, F.tpOben + Tu.laenge * 0.4, 0); dist = 330; hoch = 0.15; }
    // v17.7.0: kurz an den untersten Flansch heran (Schrauben + Tür), dann wieder den ganzen Turm
    if (tt > 2.8 && tt < 9.5 && tg < 0 && S.fein?.leuchten) { ziel = V(0, F.tpOben + 1.5, Tu.dUnten / 2); dist = 26; hoch = 0.18; drehZiel = 1.25; }
    if (tg >= 0 && tb < 0) { ziel = V(-10, A.nabe, 0); dist = 70; hoch = 0.12; }
    if (tb >= 0) { ziel = V(0, A.nabe * 0.62, 0); dist = 420; hoch = 0.1; }
    if (ts >= 0) { ziel = V(0, A.nabe * 0.6, 0); dist = 470; hoch = 0.08; }
    if (td >= 0) { ziel = V(-13, A.nabe + 4, 0); dist = 40; hoch = 0.1; }
    if (tp >= 0) { ziel = V(-1700, 90, -2400); dist = 3600; hoch = 0.16; drehZiel = 0.95; }
    const B = S.blick;
    // Hochformat (iPhone): weiter weg und Bild nach oben schieben, unten liegt die Karte
    if (h > w * 1.1) { dist *= td >= 0 && tp < 0 ? 1.5 : 1.9; ziel.y -= dist * 0.16; }
    B.ziel.lerp(ziel, 0.07);
    B.dist += ((dist * (S.zoomFaktor || 1)) - B.dist) * 0.07;
    if (!S.ziehen && performance.now() - (S.handDreh || 0) > 4000) { B.hoch += (hoch - B.hoch) * 0.03; if (drehZiel != null) B.dreh += (drehZiel - B.dreh) * 0.03; else B.dreh += 0.0009; }
    cam.position.set(B.ziel.x + Math.cos(B.dreh) * Math.cos(B.hoch) * B.dist, B.ziel.y + Math.sin(B.hoch) * B.dist, B.ziel.z + Math.sin(B.dreh) * Math.cos(B.hoch) * B.dist);
    cam.lookAt(B.ziel);

    // --- Schilder
    schild("einbinde", V(F.D / 2 + 1, -W - F.einbinde / 2, 0), r.land ? `${de(F.einbinde, 1)} m tief · ${de(F.beton)} m³ Beton` : `Einbindetiefe ${F.einbinde} m`, tf > 2 && tt < 0);
    schild("wasser", V(-F.D / 2 - 1, -W / 2, 0), `Wassertiefe ${W} m`, !r.land && tf > 1 && tt < 0);
    S.schichten.forEach(([a, b, , name], i) => schild(`sch${i}`, V(-88, -W - (a + b) / 2, 0.5), name, tf > 1.4 && schnitt && tt < 0));
    schild("pfahl", V(-F.D / 2, -W - F.einbinde, 0), r.land ? `Flachgründung Ø ${de(F.D, 1)} m` : `Geotechnik – Monopile Ø ${F.D} m`, tf > 2.4 && tt < 0);
    r.turm.flansche.forEach((f, i) => schild(`fl${i}`, V(f.d / 2 + 1, f.hoehe, 0), `${f.schrauben} × ${f.groesse || "M72"}`, tt > 1 + i * 0.6 && tg < 0));
    schild("tuer", V(0, F.tpOben + 4.8, Tu.dUnten / 2 + 0.5), `Turmtür · Flansch ${r.turm.flansche[0]?.schrauben || ""} × ${r.turm.flansche[0]?.groesse || "M72"}`, tt > 3.4 && tt < 9.5 && tg < 0);
    schild("turm", V(6, F.tpOben + Tu.laenge * 0.5, 0), `Turm ${de(Tu.laenge)} m · 4 Teile`, tt > 2.6 && tg < 0);
    schild("stator", V(-8 - 6 * explo, A.nabe + 5, 0), "Stator · Kupferwicklungen", tg > 1.2 && tb < 0);
    schild("laeufer", V(-8 - 14 * explo, A.nabe - 6, 0), `Rotor · ${r.generator.pole} Magnete`, tg > 1.2 && tb < 0);
    schild("lager", V(-2 + 6 * explo, A.nabe + 3, 0), "Hauptlager", tg > 1.2 && tb < 0);
    schild("blatt", V(-13, A.nabe + A.blatt * 0.75, 0), `Blattlänge ${de(A.blatt, 1)} m`, tb > 2 && ts < 0);
    schild("nabe", V(0, A.nabe / 2, 0), `Nabenhöhe ${A.nabe} m`, tb > 2 && ts < 0);
    schild("sturm", V(0, A.nabe + 40, 0), `${r.sturm.kmh} km/h · Auslastung ${de(r.sturm.auslastung * 100)} %`, sturmAn && ts > 1);
    schild("bolzen", V(-13, A.nabe + 9, 0), tv >= 0 ? `${r.verstaerkt.bolzen} × ${r.verstaerkt.groesse || "M48"} · ${r.verstaerkt.dauerfest ? "dauerfest" : `${de(r.verstaerkt.jahre)} J.`}` : haelt ? `${r.dauer.bolzen} Bolzen · halten ${r.dauer.jahre} J.` : `${r.dauer.bolzen} Bolzen · Bruch nach ${de(r.dauer.jahreBruch, 1)} J.`, td > 0.8 && tp < 0);
    renderer.render(scene, cam);
  }

  window.FridayWindrad = { starte, zu, schritt: (i) => zuSchritt(i), zustand: () => ({ schritt, art: REIHE[schritt] }) };
})();
