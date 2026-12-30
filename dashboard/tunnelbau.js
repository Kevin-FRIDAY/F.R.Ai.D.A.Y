// F.R.Ai.D.A.Y Tunnelbau (v16.5.0) – Kevin: „mach das mit dem Tunnelbau so wie mit dem Windpark, man soll die Bauteile sehen,
// die benutzt werden, auch mal von innen mit Fahrbahnen, Licht, Notausgang und so.“
// Daten kommen fertig aus dem Geo-Bau (server/src/tunnel.js → ergebnis.bau, ergebnis.schritte). Three.js baut ein
// 400-m-Stück des Tunnels Schritt für Schritt auf, passend zu Fridays Ansage (Ereignis „friday-spricht“):
//   strecke    → Überblick: Meer bzw. Gelände, Boden im Schnitt
//   vermessung → Scan-Linie fährt über den Meeresboden, Tiefen-Schilder
//   bauweise   → Absenktunnel: Graben wird ausgehoben, erstes Element liegt · Bohrtunnel: Bohrmaschine fährt, Ringe entstehen
//   bauteile   → das Bauteil groß und auseinandergezogen (Element mit Kammern bzw. Tübbing-Ring mit Schlussstein und Bolzen),
//                beim Absenktunnel schwimmt das nächste Element ein und sinkt in den Graben
//   innen      → Fahrt durch den Tunnel: Fahrstreifen, Gleis, LED-Licht, Ventilatoren, Hydranten, Autos/Zug
//   sicherheit → Halt am Notausgang, die Tür geht auf, grüne Pfeile
//   fertig     → Kamera fährt heraus, Bauzeit und Kosten
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const de = (n, d = 0) => Number(n).toLocaleString("de-DE", { minimumFractionDigits: d, maximumFractionDigits: d });
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const REIHE = ["strecke", "vermessung", "fabrik", "bauweise", "bauteile", "ausbau", "innen", "sicherheit", "fertig"];
  const NAMEN = ["Strecke", "Vermessen", "Fabrik", "Bauen", "Bauteile", "Ausbau", "Innen", "Notausgang", "Fertig"];
  // Innenausbau: Reihenfolge und Sekunden ab Schrittbeginn
  const AUSBAU = [["fahrbahn", 0.3], ["markierung", 2.5], ["oberleitung", 4], ["licht", 5.2], ["luefter", 7], ["hydrant", 8.5], ["tuer", 10]];
  const AUSBAU_TEXT = { fahrbahn: "Fahrbahn / Gleis", markierung: "Markierung", oberleitung: "Oberleitung", licht: "Kabel und LED-Licht", luefter: "Ventilatoren", hydrant: "Hydranten", tuer: "Notausgangstüren" };
  const ease = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
  const kz = (e, label) => (e.kennzahlen || []).find((k) => k.label === label)?.wert || "–";
  const zeile = (a, b) => `<div class="wp-k-zeile"><span>${esc(a)}</span><b>${esc(b)}</b></div>`;

  let e = null, schritt = -1, zeiten = {}, sprechNr = null, stellen = null, sprachZuletzt = 0, timer = 0, S = null;

  // =================================================================== Fenster
  function fenster() {
    let el = $("tunnelbau");
    if (el) return el;
    el = document.createElement("section");
    el.id = "tunnelbau"; el.className = "sheet hidden wr-sheet"; el.setAttribute("aria-label", "Tunnelbau");
    el.innerHTML = `<div class="sheet-box wr-box">
      <header class="sheet-top"><h2 id="tb-titel">Tunnel</h2>
        <div class="tb-knoepfe"><button id="tb-innen" class="ghost small" title="Von innen ansehen">🚗 Von innen</button><button id="tb-aussen" class="ghost small" title="Von außen ansehen">🌊 Von außen</button><button id="tunnelbau-x" class="ghost small" title="Schließen">✕</button></div></header>
      <div class="wr-buehne"><canvas id="tb-canvas"></canvas><div id="tb-schilder"></div><div id="tb-karten"></div><div id="tb-leiste"></div></div>
    </div>`;
    document.body.append(el);
    $("tunnelbau-x").addEventListener("click", zu);
    $("tb-innen").addEventListener("click", () => { if (!S) return; zuSchritt(REIHE.indexOf("innen"), true); });
    $("tb-aussen").addEventListener("click", () => { if (!S) return; zuSchritt(REIHE.indexOf("fertig"), true); });
    return el;
  }
  function zu() {
    $("tunnelbau")?.classList.add("hidden"); e = null; clearInterval(timer);
    if (S) { cancelAnimationFrame(S.raf); S.renderer.dispose(); S = null; }
  }

  function starte(ergebnis) {
    if (!ergebnis?.bau || !window.THREE) return false;
    zu();
    e = ergebnis; schritt = -1; zeiten = {}; sprechNr = null; stellen = null; sprachZuletzt = 0;
    const el = fenster();
    el.classList.remove("hidden");
    $("tb-karten").innerHTML = ""; $("tb-schilder").innerHTML = "";
    $("tb-titel").textContent = `${e.titel || "Tunnel"} · ${de((e.werte?.laenge || 0) / 1000, 1)} km`;
    $("tb-leiste").innerHTML = REIHE.map((r, i) => `<button type="button" data-i="${i}">${NAMEN[i]}</button>`).join("");
    $("tb-leiste").onclick = (ev) => { const b = ev.target.closest("button[data-i]"); if (b) zuSchritt(Number(b.dataset.i), true); };
    szene();
    zuSchritt(0);
    timer = setInterval(() => { if (e && Date.now() - sprachZuletzt > 9000 && schritt < REIHE.length - 1) zuSchritt(schritt + 1); }, 8000);
    return true;
  }

  // Knopf/Leiste: auch rückwärts springen (Zeiten neu setzen), Sprache: nur vorwärts
  function zuSchritt(i, hand = false) {
    if (!e || i < 0 || i >= REIHE.length) return;
    if (!hand && i <= schritt) return;
    if (hand) { sprachZuletzt = Date.now() + 20000; zeiten = {}; for (let k = 0; k < i; k++) zeiten[REIHE[k]] = performance.now() - 60000; }
    for (let k = hand ? i : schritt + 1; k <= i; k++) { zeiten[REIHE[k]] = performance.now(); karteFuer(REIHE[k]); }
    schritt = i;
    $("tb-leiste")?.querySelectorAll("button").forEach((b, k) => b.classList.toggle("an", k === i));
  }
  const seit = (art) => (zeiten[art] ? (performance.now() - zeiten[art]) / 1000 : -1);

  addEventListener("friday-spricht", (ev) => {
    if (!e) return;
    const d = ev.detail || {};
    if (sprechNr == null) {
      const t = String(d.text || "");
      const st = (e.schritte || []).map((s) => t.indexOf(s.start));
      if (st.filter((x) => x >= 0).length < 3) return;
      sprechNr = d.nr; stellen = st;
    } else if (d.nr !== sprechNr) return;
    sprachZuletzt = Date.now();
    const s = Number(d.stelle) || 0;
    let ziel = 0;
    stellen.forEach((x, k) => { if (x >= 0 && x <= s + 2) ziel = k; });
    // v17.8.2: Bricht die Stimme vorzeitig ab (stumm, kein Ton), nicht alles überspringen – der Takt baut weiter.
    if (d.ende) { if (schritt >= REIHE.length - 1 - 1) ziel = REIHE.length - 1; else { ziel = schritt; sprachZuletzt = 0; } }
    zuSchritt(ziel);
  });

  // =================================================================== Karten (Rechenwege)
  function karte(id, html) {
    const box = $("tb-karten");
    if (!box) return;
    box.innerHTML = `<div class="wr-karte" data-k="${id}">${html}</div>`;
  }
  function karteFuer(art) {
    const B = e.bau, W = e.werte || {}, I = B.innen, ring = B.art === "ring";
    const nachweis = (e.statik || [])[0];
    if (art === "strecke") karte(art, `<div class="wp-k-titel">${esc(e.titel)}</div><div class="wp-k-zahl">${de(W.laenge / 1000, 1)} km</div>
      ${zeile("Von – nach", e.ort?.name || "")}${W.wasserLaenge ? zeile("Unter Wasser", kz(e, "Unter Wasser")) : ""}${zeile("Nutzung", kz(e, "Nutzung"))}${zeile("Bauweise", kz(e, "Bauweise"))}`);
    else if (art === "vermessung") karte(art, `<div class="wp-k-titel">Vermessung</div><div class="wp-k-zahl">${W.tiefster < 0 ? `${de(-W.tiefster)} m tief` : kz(e, "Überdeckung max.")}</div>
      ${W.maxWasserTiefe ? zeile("Wassertiefe max.", kz(e, "Wassertiefe max.")) : ""}${W.druckBar > 0.5 ? zeile("Wasserdruck unten", `${de(W.druckBar, 1)} bar`) : ""}
      ${zeile("Steigung max.", kz(e, "Steigung max."))}<div class="wp-k-quelle">${esc((e.quellen || []).slice(0, 2).join(" · "))}</div>`);
    else if (art === "fabrik") karte(art, ring
      ? `<div class="wp-k-titel">Tübbing-Werk</div><div class="wp-k-zahl">${de(B.fabrik.steinMasse, 1)} t je Stein</div>
        ${zeile("Bewehrung", `${de(B.fabrik.stahl)} kg Stahl`)}${zeile("Stahlfasern", `${de(B.fabrik.fasern)} kg`)}${zeile("Beton", `${de(B.fabrik.steinBeton, 1)} m³ C50/60`)}${zeile("Aushärten", B.fabrik.aushaerten)}${zeile("Ringe pro Tag", `ca. ${de(B.fabrik.ringeProTag)}`)}
        <div class="wp-k-quelle">Korb in die Stahlform, Beton rein, rütteln, unter Folie erhärten, ausschalen, lagern.</div>`
      : `<div class="wp-k-titel">Fabrik an Land</div><div class="wp-k-zahl">${de(B.fabrik.beton)} m³ Beton</div>
        ${zeile("Segment", `${B.fabrik.segLaenge} m lang`)}${zeile("Bewehrungsstahl", `${de(B.fabrik.stahl)} t`)}${zeile("Aushärten", B.fabrik.aushaerten)}${zeile("Segmente je Element", String(B.fabrik.proElement))}
        <div class="wp-k-quelle">Bewehrungskorb flechten, Schalung, Beton in einem Guss, ausschalen, Segment vorschieben (Taktverfahren).</div>`);
    else if (art === "ausbau") {
      const gew = AUSBAU.filter(([k]) => (k !== "oberleitung" || I.bahn) && (k !== "luefter" || I.luefter) && (k !== "markierung" || I.strasse));
      karte(art, `<div class="wp-k-titel">Innenausbau</div><div class="wp-k-zahl">${gew.length} Gewerke</div>${gew.map(([k], i) => zeile(`${i + 1}.`, AUSBAU_TEXT[k])).join("")}`);
    }
    else if (art === "bauweise") karte(art, ring
      ? `<div class="wp-k-titel">Tunnelbohrmaschine</div><div class="wp-k-zahl">${de(B.tbm.anzahl)} × Ø ${de(B.tbm.durchmesser, 1)} m</div>
        ${zeile("Bauart", B.tbm.typ)}${zeile("Länge mit Nachläufer", `${de(B.tbm.laenge)} m`)}${zeile("Röhren", kz(e, "Röhren"))}${zeile("Aushub", kz(e, "Aushub"))}
        <div class="wp-k-quelle">Schneidrad dreht, Pressen schieben die Maschine vor, dahinter setzt der Erektor jeden Ring.</div>`
      : `<div class="wp-k-titel">Absenktunnel</div><div class="wp-k-zahl">${de(B.element.anzahl)} Elemente</div>
        ${zeile("Je Element", `${de(B.element.laenge)} × ${de(B.element.breite, 1)} × ${de(B.element.hoehe, 1)} m`)}${zeile("Gewicht je Element", `${de(B.element.masse)} t`)}
        ${zeile("Graben", "Meeresboden ausbaggern, Kiesbett, 2 m Schutzschicht")}${zeile("Aushub", kz(e, "Aushub"))}`);
    else if (art === "bauteile") karte(art, ring
      ? `<div class="wp-k-titel">Tübbing-Ring</div><div class="wp-k-zahl">${B.ring.steine} + 1 Steine</div>
        ${zeile("Dicke / Breite", `${de(B.ring.t * 100)} cm / ${de(B.ring.breite, 1)} m`)}${zeile("Bolzen je Ring", String(B.ring.bolzen))}${zeile("Ringe gesamt", de(B.ring.anzahl))}
        ${(nachweis?.zeilen || []).slice(3).map((z) => zeile(z.label, z.wert)).join("")}<div class="wp-k-quelle">Kesselformel N = p · r, Stahlfaserbeton C50/60</div>`
      : `<div class="wp-k-titel">Betonelement</div><div class="wp-k-zahl">${B.kammern.length} Kammern</div>
        ${B.kammern.map((k) => zeile(k.name, `${de(k.breite, 1)} m`)).join("")}${zeile("Wand / Decke / Sohle", `${de(B.element.wand, 1)} / ${de(B.element.decke, 1)} / ${de(B.element.sohle, 1)} m`)}
        ${(nachweis?.zeilen || []).slice(3).map((z) => zeile(z.label, z.wert)).join("")}<div class="wp-k-quelle">${B.element.segmente} Segmente je Element, Fugen mit Gina-Dichtung</div>`);
    else if (art === "innen") karte(art, `<div class="wp-k-titel">Innenausbau</div><div class="wp-k-zahl">${de(I.leuchten)} Leuchten</div>
      ${I.strasse ? zeile("Fahrstreifen", `${I.fahrstreifen} × ${de(I.streifenBreite, 1)} m je Richtung`) : ""}${I.bahn ? zeile("Gleis", `Normalspur ${de(I.spur)} mm, Oberleitung ${I.oberleitung}`) : ""}
      ${zeile("LED-Licht", `alle ${I.licht} m`)}${zeile("Hydranten", `${de(I.hydranten)} (alle 125 m)`)}${I.luefter ? zeile("Strahlventilatoren", de(I.luefter * 2)) : ""}`);
    else if (art === "sicherheit") karte(art, `<div class="wp-k-titel">Sicherheit</div><div class="wp-k-zahl">${de(W.notausgaenge)} Notausgänge</div>
      ${zeile("Abstand", `alle ${de(I.notAbstand)} m`)}${zeile("Fluchtweg", ring ? "Querschlag in die Nachbarröhre" : "Tür in die Fluchtgalerie")}${zeile("Lüftung", I.luefter ? "Strahlventilatoren, Rauchabsaugung" : "Kolbenwirkung + Überdruck")}
      <div class="wp-k-quelle">Brandschutztür, grüne Fluchtweg-Leuchten, Notruf alle 125 m</div>`);
    else if (art === "fertig") karte(art, `<div class="wp-k-titel">${esc(e.titel)}</div><div class="wp-k-zahl">${kz(e, "Kosten")}</div>
      ${zeile("Bauzeit", kz(e, "Bauzeit"))}${zeile("Beton", kz(e, "Beton"))}${zeile("Aushub", kz(e, "Aushub"))}${zeile("Notausgänge", kz(e, "Notausgänge"))}`);
  }

  // =================================================================== Three.js-Szene
  function textSprite(T, text, farbe = "#3ddc84", hoehe = 0.6) {
    const c = document.createElement("canvas"); c.width = 512; c.height = 128;
    const g = c.getContext("2d");
    g.fillStyle = farbe; g.fillRect(0, 0, 512, 128);
    g.fillStyle = "#fff"; g.font = "bold 64px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(text, 256, 68);
    const tex = new T.CanvasTexture(c);
    const m = new T.Mesh(new T.PlaneGeometry(hoehe * 4, hoehe), new T.MeshBasicMaterial({ map: tex, side: T.DoubleSide }));
    return m;
  }

  function szene() {
    const T = window.THREE, canvas = $("tb-canvas");
    const renderer = new T.WebGLRenderer({ canvas, antialias: !matchMedia("(max-width: 760px)").matches });
    renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
    const scene = new T.Scene();
    scene.background = new T.Color(0x0a1422);
    const nebel = new T.Fog(0x1a2a3d, 900, 4000);
    scene.fog = nebel;
    const cam = new T.PerspectiveCamera(50, 1, 0.3, 9000);
    const hemi = new T.HemisphereLight(0xdfe9ff, 0x334455, 0.95); scene.add(hemi);
    const sonne = new T.DirectionalLight(0xfff1dd, 0.9); sonne.position.set(-300, 600, 400); scene.add(sonne);
    const lampe = new T.PointLight(0xfff4e0, 0, 70, 1.6); scene.add(lampe); // Tunnellicht um die Kamera, nur innen

    const B = e.bau, W = e.werte || {}, ring = B.art === "ring", I = B.innen;
    const unter = (W.wasserLaenge || 0) > 0;
    const mat = (c, o = {}) => new T.MeshStandardMaterial({ color: c, roughness: 0.7, metalness: 0.05, ...o });
    const FT = window.FridayFeinteile; // v17.7.0 Feinteile
    const beton = mat(0xc4c7ca, FT ? { map: FT.textur(T, "beton", [8, 1]) } : {}), betonDunkel = mat(0x8e9398, FT ? { map: FT.textur(T, "beton", [40, 1]) } : {}), weiss = new T.MeshBasicMaterial({ color: 0xf4f4f4 });
    const asphalt = FT ? mat(0xffffff, { roughness: 0.95, map: FT.textur(T, "asphalt", [60, 2]) }) : mat(0x2a2d31, { roughness: 0.95 });
    const wandMat = FT ? mat(0xffffff, { roughness: 0.6, map: FT.textur(T, "tunnelwand", [24, 1]) }) : null;
    const stahl = mat(0x8a929b, { metalness: 0.7, roughness: 0.35 }), gelb = mat(0xf2b81b, { metalness: 0.3 }), orange = mat(0xff8a1e, { metalness: 0.4 });
    const leuchte = new T.MeshBasicMaterial({ color: 0xfff3d6 }), gruen = new T.MeshBasicMaterial({ color: 0x23d36b }), rot = mat(0xd02a2a);

    // Maße der Szene
    const L = ring ? 200 : Math.max(120, B.element.laenge); // halbe Länge
    const X0 = -L, X1 = L, LEN = X1 - X0;
    const Wd = unter ? Math.max(12, Math.min(W.maxWasserTiefe || 30, ring ? 60 : 40)) : 0;
    const yGrund = -Wd;
    let R = 0, tt = 0, yA = 0, rohre = [], yTop = 0, yBot = 0, Bw = 0, H = 0;
    if (ring) {
      R = B.ring.d / 2; tt = B.ring.t;
      yA = yGrund - (unter ? 20 : 30) - R - tt;
      const a = B.ring.roehren > 1 ? B.ring.abstand / 2 : 0;
      rohre = B.ring.roehren > 1 ? [{ z: -a, r: R, haupt: true, richtung: 1 }, { z: a, r: R, haupt: true, richtung: -1 }] : [{ z: 0, r: R, haupt: true, richtung: 1 }];
      if (B.ring.service) rohre.push({ z: 0, r: B.ring.service / 2, haupt: false });
    } else {
      Bw = B.element.breite; H = B.element.hoehe;
      yTop = yGrund - 2; yBot = yTop - H;
    }
    const yUnten = (ring ? yA - R - tt : yBot) - 28;
    // Schnitt-Modell: Meer und Boden nur hinter dem Tunnel, die Schnittfläche zeigt die Schichten, davor liegt der Tunnel frei
    const halb = ring ? Math.max(...rohre.map((x) => Math.abs(x.z) + x.r)) + tt : Bw / 2;
    const zCut = -(halb + 4), TIEF = 220, zMit = zCut - TIEF / 2;

    // --- Meer und Boden (durchsichtig, damit man den Tunnel darin sieht)
    const welt = new T.Group(); scene.add(welt);
    if (unter) {
      const wasser = new T.Mesh(new T.BoxGeometry(LEN + 200, Wd, TIEF), new T.MeshStandardMaterial({ color: 0x1b6c9c, transparent: true, opacity: 0.35, depthWrite: false, roughness: 0.2 }));
      wasser.position.set(0, -Wd / 2, zMit); welt.add(wasser);
      const flaeche = new T.Mesh(new T.PlaneGeometry(LEN + 200, TIEF), new T.MeshStandardMaterial({ color: 0x2a86b8, transparent: true, opacity: 0.6, depthWrite: false, roughness: 0.15, metalness: 0.3, side: T.DoubleSide }));
      flaeche.rotation.x = -Math.PI / 2; flaeche.position.z = zMit; welt.add(flaeche);
      // Wasserlinie vorne an der Schnittkante
      const kante = new T.Mesh(new T.BoxGeometry(LEN + 200, 0.4, 0.4), new T.MeshBasicMaterial({ color: 0x6fc3ff })); kante.position.set(0, 0, zCut); welt.add(kante);
    }
    const fels = W.bauweise === "fels";
    const schichtFarben = fels ? [0x6d6f73, 0x5b5d61, 0x4c4e52] : unter ? [0xd9bf85, 0x8e7a6a, 0x6a5a4c] : [0x6b5536, 0xa48655, 0x7a6a58];
    const dicke = (yGrund - yUnten) / 3;
    const schichten = schichtFarben.map((c, i) => {
      const m = new T.Mesh(new T.BoxGeometry(LEN + 200, dicke, TIEF), new T.MeshStandardMaterial({ color: c, roughness: 1 }));
      m.position.set(0, yGrund - dicke * (i + 0.5), zMit); welt.add(m); return m;
    });
    // Oberkante Boden als festes Raster (Meeresboden/Gelände)
    // Meeresboden/Gelände vorne nur als feines Raster, damit man durchsieht
    const boden = new T.Mesh(new T.PlaneGeometry(LEN + 200, -zCut + 60, 44, 8), new T.MeshBasicMaterial({ color: 0xd9c08a, wireframe: true, transparent: true, opacity: 0.18 }));
    boden.rotation.x = -Math.PI / 2; boden.position.set(0, yGrund + 0.05, (zCut - zCut + 60) / 2 + zCut / 2); welt.add(boden);
    const scan = new T.Mesh(new T.PlaneGeometry(3, TIEF + 60), new T.MeshBasicMaterial({ color: 0xff8a1e, transparent: true, opacity: 0.7, side: T.DoubleSide, depthWrite: false }));
    scan.rotation.x = -Math.PI / 2; scan.position.set(0, yGrund + 0.3, zCut - TIEF / 2 + 30); scan.visible = false; welt.add(scan);

    const bau = new T.Group(); scene.add(bau);
    const innen = new T.Group(); bau.add(innen);
    const fahrzeuge = [];
    const S0 = { teile: {}, T, renderer, scene, cam, lampe, hemi, sonne, zCut, nebel, schichten, boden, scan, bau, innen, fahrzeuge, ring, unter, L, X0, X1, yGrund, yA, R, tt, rohre, yTop, yBot, Bw, H, Wd };

    // --- Innenausbau-Bausteine (gemeinsam für Element-Kammern und Röhren)
    let kat = "fahrbahn";
    const add = (o) => { innen.add(o); (S0.teile[kat] ||= []).push(o); };
    const reihe = (geo, m, xs, f) => { const im = new T.InstancedMesh(geo, m, xs.length); const o = new T.Object3D(); xs.forEach((x, i) => { f(o, x, i); o.updateMatrix(); im.setMatrixAt(i, o.matrix); }); add(im); return im; };
    const alle = (ab, schritt) => { const xs = []; for (let x = X0 + ab; x < X1; x += schritt) xs.push(x); return xs; };
    function fahrbahn(zMitte, breite, yBoden, richtung, mitGehweg = true) {
      kat = "fahrbahn";
      const b = new T.Mesh(new T.BoxGeometry(LEN, 0.25, breite), asphalt); b.position.set(0, yBoden + 0.12, zMitte); add(b);
      const nS = I.fahrstreifen || 2, sb = I.streifenBreite || 3.5, z0 = zMitte - (nS * sb) / 2;
      kat = "markierung";
      // Randlinien durchgehend, Leitlinien 6 m Strich / 12 m Lücke
      for (const z of [z0, z0 + nS * sb]) { const l = new T.Mesh(new T.BoxGeometry(LEN, 0.03, 0.15), weiss); l.position.set(0, yBoden + 0.26, z); add(l); }
      for (let k = 1; k < nS; k++) reihe(new T.BoxGeometry(6, 0.03, 0.15), weiss, alle(3, 18), (o, x) => o.position.set(x, yBoden + 0.26, z0 + k * sb));
      kat = "fahrbahn";
      if (mitGehweg) { const g = new T.Mesh(new T.BoxGeometry(LEN, 0.9, 1.0), betonDunkel); g.position.set(0, yBoden + 0.45, zMitte + (breite / 2 - 0.5) * (richtung > 0 ? 1 : -1)); add(g); }
      kat = "fahrzeug";
      // Autos fahren in Fahrtrichtung
      const farben = [0xd8dde3, 0x1f4e8c, 0xb3261e, 0x2b2f35, 0x8a8f96, 0xe7c34a];
      for (let k = 0; k < 7; k++) {
        const auto = new T.Group();
        const lkw = k % 4 === 3;
        const koerper = new T.Mesh(new T.BoxGeometry(lkw ? 12 : 4.5, lkw ? 3.4 : 1.45, lkw ? 2.5 : 1.85), mat(farben[k % farben.length], { metalness: 0.5, roughness: 0.35 }));
        koerper.position.y = (lkw ? 3.4 : 1.45) / 2 + 0.3; auto.add(koerper);
        const licht = new T.Mesh(new T.BoxGeometry(0.1, 0.25, 1.4), new T.MeshBasicMaterial({ color: richtung > 0 ? 0xff2a2a : 0xfff6d0 }));
        licht.position.set(-(lkw ? 6 : 2.25) * 1.01, 0.8, 0); auto.add(licht);
        auto.position.set(X0 + ((k * 61) % LEN), yBoden + 0.25, z0 + sb * (k % nS + 0.5));
        auto.userData = { v: (lkw ? 22 : 28 + (k % 3) * 3) * richtung };
        if (richtung < 0) auto.rotation.y = Math.PI;
        add(auto); fahrzeuge.push(auto);
      }
    }
    function gleis(zMitte, yBoden, yFahrdraht, richtung) {
      kat = "fahrbahn";
      const bett = new T.Mesh(new T.BoxGeometry(LEN, 0.5, 3.4), betonDunkel); bett.position.set(0, yBoden + 0.25, zMitte); add(bett);
      reihe(new T.BoxGeometry(0.26, 0.2, 2.6), mat(0x9a9590), alle(0.3, 0.65), (o, x) => o.position.set(x, yBoden + 0.6, zMitte));
      for (const dz of [-0.7175, 0.7175]) { const s = new T.Mesh(new T.BoxGeometry(LEN, 0.17, 0.07), stahl); s.position.set(0, yBoden + 0.78, zMitte + dz); add(s); }
      kat = "oberleitung";
      const draht = new T.Mesh(new T.BoxGeometry(LEN, 0.03, 0.03), mat(0xb87333, { metalness: 0.8 })); draht.position.set(0, yFahrdraht, zMitte); add(draht);
      reihe(new T.BoxGeometry(0.1, 0.8, 0.1), stahl, alle(20, 50), (o, x) => o.position.set(x, yFahrdraht + 0.4, zMitte));
      kat = "fahrzeug";
      const zug = new T.Group();
      const wagen = new T.Mesh(new T.BoxGeometry(200, 3.9, 2.9), mat(0xe8ecef, { metalness: 0.4, roughness: 0.3 })); wagen.position.y = 2.6; zug.add(wagen);
      const band = new T.Mesh(new T.BoxGeometry(200.2, 0.7, 2.95), new T.MeshBasicMaterial({ color: 0xffe9b0 })); band.position.y = 2.95; zug.add(band);
      const streifen = new T.Mesh(new T.BoxGeometry(200.3, 0.25, 3.0), new T.MeshBasicMaterial({ color: 0xff8a1e })); streifen.position.y = 1.9; zug.add(streifen);
      zug.position.set(X0 - 120, yBoden + 0.9, zMitte); zug.userData = { v: 45 * richtung, lang: 200 };
      if (richtung < 0) zug.position.x = X1 + 120;
      add(zug); fahrzeuge.push(zug);
    }
    function decke(zMitte, yDecke, breite, mitLuefter) {
      kat = "licht";
      for (const dz of [-breite / 2 + 0.6, breite / 2 - 0.6]) reihe(new T.BoxGeometry(1.2, 0.12, 0.3), leuchte, alle(2, I.licht), (o, x) => o.position.set(x, yDecke - 0.1, zMitte + dz));
      kat = "luefter";
      if (mitLuefter) {
        const rohr = new T.CylinderGeometry(0.65, 0.65, 3.2, 20, 1, true); rohr.rotateZ(Math.PI / 2);
        for (const x of alle(60, 120)) for (const dz of [-1.2, 1.2]) {
          const f = new T.Group(); const m = new T.Mesh(rohr, mat(0x9ba3ab, { metalness: 0.7, side: T.DoubleSide })); f.add(m);
          const fluegel = new T.Mesh(new T.BoxGeometry(0.05, 1.1, 0.18), mat(0x333333)); fluegel.userData.dreht = true; f.add(fluegel);
          const f2 = fluegel.clone(); f2.rotation.x = Math.PI / 2; f2.userData.dreht = true; f.add(f2);
          if (FT) { for (const hx of [-1, 1]) { const h = new T.Mesh(new T.BoxGeometry(0.08, 0.35, 0.08), stahl); h.position.set(hx, 0.75, 0); f.add(h); } const gitter = new T.Mesh(new T.TorusGeometry(0.62, 0.02, 4, 24), stahl); gitter.rotation.y = Math.PI / 2; gitter.position.x = 1.6; f.add(gitter); }
          f.position.set(x, yDecke - 0.9, zMitte + dz); add(f); (S0.luefter ||= []).push(fluegel, f2);
        }
      }
    }
    function notausgang(x, z, yBoden, seite) {
      // seite: +1 Tür in der Wand bei größerem z
      kat = "tuer";
      const tuer = new T.Group();
      // Tür schaut nach +z; liegt die Wand bei größerem z (seite +1), wird sie umgedreht
      const rahmen = new T.Mesh(new T.BoxGeometry(2.3, 2.6, 0.2), mat(0x1a8f4a)); rahmen.position.y = 1.3; tuer.add(rahmen);
      const blatt = new T.Mesh(new T.BoxGeometry(1.9, 2.2, 0.12), mat(0x24b45c, { emissive: 0x0a5a2a, emissiveIntensity: 0.6 })); blatt.position.set(0, 1.15, 0.1); tuer.add(blatt);
      const schildN = textSprite(T, "🏃 NOTAUSGANG", "#169a4c", 0.55); schildN.position.set(0, 3.1, 0.15); tuer.add(schildN);
      const strip = new T.Mesh(new T.BoxGeometry(14, 0.12, 0.12), gruen); strip.position.set(0, 0.25, 0.2); tuer.add(strip);
      tuer.position.set(x, yBoden, z); if (seite > 0) tuer.rotation.y = Math.PI;
      add(tuer); (S0.tueren ||= []).push({ g: tuer, blatt, x, z, yBoden, seite });
    }
    function hydranten(z, yBoden) { kat = "hydrant"; reihe(new T.BoxGeometry(0.6, 1.0, 0.25), rot, alle(40, 125), (o, x) => o.position.set(x, yBoden + 1.2, z)); }
    const tuerXs = () => { const xs = alle(25, I.notAbstand); return xs.length ? xs : [25]; };
    // v17.7.0 Wand-Ausstattung je Fahrraum: Kabeltrasse mit Konsolen und Kabeln, SOS-Notrufnischen, Fluchtweg-Schilder
    // mit Entfernung zum nächsten Notausgang, LED-Leitlichter im Bord, Fahrstreifen-Signale, Halter der Ventilatoren.
    // dir = +1: die Wand schaut nach +z (Schilder ohne Drehung)
    function wandFein(zWand, dir, yBoden, yDecke, { signale = true, zMitte = null } = {}) {
      if (!FT) return;
      const zi = zWand + dir * 0.02, rotY = dir > 0 ? 0 : Math.PI, yT = Math.min(yDecke - 0.9, yBoden + 4.2);
      kat = "licht";
      const konsole = mat(0x9aa3ab, { metalness: 0.6, roughness: 0.4 }), zinkMat = mat(0xb8bfc4, { metalness: 0.6, roughness: 0.4, map: FT.textur(T, "verzinkt", [80, 1]) });
      reihe(new T.BoxGeometry(0.06, 0.06, 0.5), konsole, alle(0.5, 1.5), (o, x) => o.position.set(x, yT - 0.05, zi + dir * 0.25));
      const rinne = new T.Mesh(new T.BoxGeometry(LEN, 0.06, 0.42), zinkMat); rinne.position.set(0, yT, zi + dir * 0.27); add(rinne);
      const rand = new T.Mesh(new T.BoxGeometry(LEN, 0.1, 0.02), zinkMat); rand.position.set(0, yT + 0.05, zi + dir * 0.48); add(rand);
      [[0x1a1c1f, 0.05], [0xd1471b, 0.035], [0x1f5fa8, 0.03], [0x1a1c1f, 0.045]].forEach(([c, r], k) => {
        const g = new T.Mesh(new T.CylinderGeometry(r, r, LEN, 8).rotateZ(Math.PI / 2), mat(c, { roughness: 0.5 })); g.position.set(0, yT + 0.03 + r, zi + dir * (0.12 + k * 0.1)); add(g);
      });
      kat = "markierung";
      reihe(new T.BoxGeometry(0.12, 0.05, 0.02), new T.MeshBasicMaterial({ color: 0xffe9a8 }), alle(3, 12.5), (o, x) => o.position.set(x, yBoden + 0.75, zi + dir * 1.02));
      kat = "tuer";
      const tueren = tuerXs();
      for (const x of alle(12, 25)) {
        const vor = tueren.filter((t) => t > x).map((t) => t - x)[0], zur = tueren.filter((t) => t <= x).map((t) => x - t).slice(-1)[0];
        const text = `${zur != null ? `← ${Math.round(zur)} m` : ""}  🏃  ${vor != null ? `${Math.round(vor)} m →` : ""}`;
        const t = FT.tafel(T, text, { b: 1.4, h: 0.35, hinten: "#169a4c", vorn: "#ffffff", beide: false }); t.position.set(x, yBoden + 1.25, zi); t.rotation.y = rotY; add(t);
      }
      for (const x of alle(75, 150)) {
        const n = new T.Group(); n.position.set(x, yBoden, zi); n.rotation.y = rotY; add(n);
        const ni = new T.Mesh(new T.BoxGeometry(1.6, 2.3, 0.04), mat(0x234a8c, { emissive: 0x0c2148, emissiveIntensity: 0.8 })); ni.position.y = 1.35; n.add(ni);
        const tf = FT.tafel(T, "SOS ☎", { b: 1.2, h: 0.4, hinten: "#ffffff", vorn: "#1f4ea8", rand: "#1f4ea8", beide: false }); tf.position.set(0, 2.75, 0.03); n.add(tf);
        const fl = FT.tafel(T, "🧯", { b: 0.35, h: 0.35, hinten: "#c81e1e", vorn: "#ffffff", beide: false }); fl.position.set(-0.4, 1.4, 0.04); n.add(fl);
        const tel = new T.Mesh(new T.BoxGeometry(0.35, 0.5, 0.12), mat(0xf2c21b)); tel.position.set(0.35, 1.4, 0.06); n.add(tel);
        const l = FT.leuchte(T, 0x6aa8ff, 0.06, { gross: 18 }); l.position.set(0, 3.05, 0.1); n.add(l);
      }
      if (signale && zMitte != null) {
        kat = "licht";
        const nS = I.fahrstreifen || 2, sb = I.streifenBreite || 3.5, z0 = zMitte - (nS * sb) / 2;
        for (const x of [X0 + LEN * 0.3, X0 + LEN * 0.8]) {
          const bruecke = new T.Mesh(new T.BoxGeometry(0.35, 0.35, nS * sb + 1), mat(0x5b636b, { metalness: 0.6 })); bruecke.position.set(x, yDecke - 0.35, zMitte); add(bruecke);
          for (let k = 0; k < nS; k++) {
            const sig = FT.tafel(T, k === nS - 1 && x > 0 ? "✕" : "↓", { b: 0.7, h: 0.7, hinten: "#0b0c0d", vorn: k === nS - 1 && x > 0 ? "#ff2a2a" : "#2bff6a", gross: 0.9 });
            sig.position.set(x - 0.2, yDecke - 0.9, z0 + sb * (k + 0.5)); sig.rotation.y = -Math.PI / 2; add(sig);
            const kasten = new T.Mesh(new T.BoxGeometry(0.3, 0.85, 0.85), mat(0x1c1f22)); kasten.position.set(x, yDecke - 0.9, z0 + sb * (k + 0.5)); add(kasten);
          }
        }
      }
    }

    if (!ring) {
      // ---------- Absenktunnel: Elemente mit Kammern, Graben
      const El = B.element, wand = El.wand;
      // Graben: in der Schnittfläche als dunkle Kerbe, wächst beim Baggern in die Länge
      const graben = new T.Mesh(new T.BoxGeometry(1, yGrund - yBot + 1.5, 1.2), new T.MeshStandardMaterial({ color: 0x241c14, roughness: 1 }));
      graben.position.set(0, (yGrund + yBot - 1.5) / 2, zCut + 0.5); graben.scale.x = 0.001; welt.add(graben);
      const kies = new T.Mesh(new T.BoxGeometry(LEN, 1.2, Bw + 4), mat(0x9b9183)); kies.position.set(0, yBot - 0.6, 0); kies.visible = false; welt.add(kies);
      // Kammer-Lagen von West nach Ost (z)
      let z = -Bw / 2 + wand; const kam = [];
      for (const k of B.kammern) { kam.push({ ...k, z0: z, z1: z + k.breite, zm: z + k.breite / 2 }); z += k.breite + wand; }
      const yIn0 = yBot + El.sohle, yIn1 = yTop - El.decke;
      function elementBauen(len) {
        const g = new T.Group();
        const sohle = new T.Mesh(new T.BoxGeometry(len, El.sohle, Bw), beton); sohle.position.y = yBot + El.sohle / 2; g.add(sohle);
        const dk = new T.Mesh(new T.BoxGeometry(len, El.decke, Bw), beton); dk.position.y = yTop - El.decke / 2; g.add(dk);
        const wz = [-Bw / 2 + wand / 2, ...kam.map((k) => k.z1 + wand / 2)];
        for (const zw of wz) { const w = new T.Mesh(new T.BoxGeometry(len, yIn1 - yIn0, wand), wandMat || beton); w.position.set(0, (yIn0 + yIn1) / 2, zw); g.add(w); }
        return g;
      }
      const elemente = [elementBauen(El.laenge - 0.4), elementBauen(El.laenge - 0.4)];
      elemente[0].position.x = -El.laenge / 2; elemente[1].position.x = El.laenge / 2;
      elemente.forEach((g) => { g.visible = false; bau.add(g); });
      const pontons = new T.Group();
      for (const dx of [-El.laenge / 3, El.laenge / 3]) { const p = new T.Mesh(new T.BoxGeometry(24, 4, Bw + 6), gelb); p.position.set(dx, yTop + 2, 0); pontons.add(p); }
      elemente[1].add(pontons);
      // Innenausbau je Kammer
      for (const k of kam) {
        if (k.typ === "strasse") { fahrbahn(k.zm, k.breite, yIn0, k.name.includes("Süd") ? -1 : 1); decke(k.zm, yIn1, k.breite, true); hydranten(k.z0 + 0.15, yIn0); wandFein(k.z0, 1, yIn0, yIn1, { zMitte: k.zm }); }
        else if (k.typ === "bahn") { gleis(k.zm, yIn0, yIn1 - 0.6, k.name.includes("Ost") ? -1 : 1); decke(k.zm, yIn1, k.breite, false); }
        else { kat = "fahrbahn"; const b = new T.Mesh(new T.BoxGeometry(LEN, 0.1, k.breite), betonDunkel); b.position.set(0, yIn0 + 0.05, k.zm); add(b); kat = "licht"; reihe(new T.BoxGeometry(0.8, 0.1, 0.3), gruen, alle(4, 8), (o, x) => o.position.set(x, yIn1 - 0.1, k.zm)); }
      }
      // Notausgänge: Türen aus den Kammern neben der Fluchtgalerie
      const gi = kam.findIndex((k) => k.typ === "galerie");
      const links = kam[gi - 1], rechts = kam[gi + 1];
      for (const x of tuerXs()) {
        if (links) notausgang(x, links.z1 - 0.02, yIn0 + (links.typ === "bahn" ? 0.6 : 0), 1);
        if (rechts) notausgang(x, rechts.z0 + 0.02, yIn0 + (rechts.typ === "bahn" ? 0.6 : 0), -1);
      }
      const fahrKammer = (links?.typ === "strasse" ? links : rechts?.typ === "strasse" ? rechts : links || rechts) || kam.find((k) => k.typ !== "galerie");
      innen.visible = false;
      // Bauteil-Vorführung: 24-m-Segment groß über dem Wasser, Kammern beschriftet
      const demo = elementBauen(24); demo.position.set(0, -yBot + 14, 0); demo.visible = false; scene.add(demo);
      Object.assign(S0, { graben, kies, elemente, pontons, demo, kam, yIn0, yIn1, fahrKammer, demoY: 14 + H / 2 });
      S0.fahrt = { z: fahrKammer.zm + (fahrKammer.typ === "strasse" ? (I.streifenBreite || 3.5) / 2 : 1.8), y: yIn0 + (fahrKammer.typ === "strasse" ? 2.2 : 3.2) };
    } else {
      // ---------- Bohrtunnel: Röhren aus Ringen, Bohrmaschine
      const Rg = B.ring;
      for (const rr of rohre) {
        const geo = new T.CylinderGeometry(rr.r + 0.02, rr.r + 0.02, Rg.breite * 0.96, 40, 1, true); geo.rotateZ(Math.PI / 2);
        const n = Math.ceil(LEN / Rg.breite);
        const im = new T.InstancedMesh(geo, mat(0xbfc2c5, { side: T.DoubleSide }), n);
        const o = new T.Object3D();
        for (let i = 0; i < n; i++) { o.position.set(X0 + (i + 0.5) * Rg.breite, yA, rr.z); o.updateMatrix(); im.setMatrixAt(i, o.matrix); }
        im.count = 0; bau.add(im); rr.ringe = im; rr.n = n;
        // Bohrmaschine
        const tbm = new T.Group();
        const schild = new T.Mesh(new T.CylinderGeometry(rr.r + tt + 0.15, rr.r + tt + 0.15, 12, 40, 1, true), mat(0xe2b322, { metalness: 0.5, side: T.DoubleSide })); schild.rotation.z = Math.PI / 2; schild.position.x = -6; tbm.add(schild);
        const rad = new T.Group();
        const scheibe = new T.Mesh(new T.CylinderGeometry(rr.r + tt + 0.2, rr.r + tt + 0.2, 0.8, 40), mat(0xd29a1a, { metalness: 0.6 })); scheibe.rotation.z = Math.PI / 2; rad.add(scheibe);
        for (let k = 0; k < 6; k++) { const sp = new T.Mesh(new T.BoxGeometry(0.6, (rr.r + tt) * 2, 0.6), stahl); sp.rotation.x = (k * Math.PI) / 6; sp.position.x = 0.5; rad.add(sp); }
        tbm.add(rad);
        for (let k = 1; k <= 5; k++) { const w = new T.Mesh(new T.BoxGeometry(18, rr.r * 0.9, rr.r * 0.9), mat(k % 2 ? 0x5b6470 : 0xe2b322, { metalness: 0.4 })); w.position.set(-12 - k * 20, -rr.r * 0.3, 0); tbm.add(w); }
        tbm.position.set(X0, yA, rr.z); tbm.visible = false; bau.add(tbm); rr.tbm = tbm; rr.rad = rad;
      }
      // Innenausbau je Hauptröhre
      const haupt = rohre.filter((r) => r.haupt);
      for (const rr of haupt) {
        const strasse = I.strasse, k = strasse ? 0.42 : 0.62;
        const yB = yA - rr.r * k, hb = rr.r * Math.sqrt(1 - k * k);
        rr.yBoden = yB;
        if (strasse) fahrbahn(rr.z, hb * 2 - 0.4, yB, rr.richtung, true);
        else {
          gleis(rr.z + (rr.richtung > 0 ? -0.6 : 0.6), yB, yB + 6.2, rr.richtung);
          kat = "fahrbahn"; const weg = new T.Mesh(new T.BoxGeometry(LEN, 0.6, 1.3), betonDunkel); weg.position.set(0, yB + 0.3, rr.z + (hb - 1.0) * (rr.z < 0 ? 1 : -1)); add(weg);
        }
        const yLicht = yA + rr.r * 0.35, zl = rr.r * Math.sqrt(1 - 0.35 * 0.35) - 0.25;
        kat = "licht";
        for (const dz of [-zl, zl]) reihe(new T.BoxGeometry(1.2, 0.15, 0.15), leuchte, alle(2, I.licht), (o, x) => o.position.set(x, yLicht, rr.z + dz));
        kat = "luefter";
        if (I.luefter) {
          const rohr = new T.CylinderGeometry(0.65, 0.65, 3.2, 20, 1, true); rohr.rotateZ(Math.PI / 2);
          for (const x of alle(60, 120)) for (const dz of [-1.3, 1.3]) {
            const f = new T.Group(); f.add(new T.Mesh(rohr, mat(0x9ba3ab, { metalness: 0.7, side: T.DoubleSide })));
            const fl = new T.Mesh(new T.BoxGeometry(0.05, 1.1, 0.18), mat(0x333333)); const f2 = fl.clone(); f2.rotation.x = Math.PI / 2; f.add(fl, f2); (S0.luefter ||= []).push(fl, f2);
            f.position.set(x, yA + rr.r - 1.4, rr.z + dz); add(f);
          }
        }
        // Querschlag zur Nachbarröhre: Tür auf der Innenseite
        const seite = rr.z < 0 ? 1 : -1, zw = rr.z + seite * (hb - 0.05);
        for (const x of tuerXs()) notausgang(x, zw, yB + (strasse ? 0.9 : 0.6), seite);
        kat = "hydrant";
        reihe(new T.BoxGeometry(0.6, 1.0, 0.25), rot, alle(40, 125), (o, x) => o.position.set(x, yB + 1.8, rr.z - seite * (hb - 0.2)));
        const hw = rr.r * Math.sqrt(Math.max(0, 1 - ((yB + 2.2 - yA) / rr.r) ** 2)); // Wand in Schildhöhe (Röhre ist rund)
        wandFein(rr.z - seite * (hw - 0.1), seite, yB + (strasse ? 0.9 : 0.6), yA + rr.r * 0.75, { signale: strasse, zMitte: rr.z });
      }
      innen.visible = false;
      // Bauteil-Vorführung: ein Ring, auseinandergezogen, mit Schlussstein und Bolzen
      const demo = new T.Group();
      const einheiten = Rg.steine + 1 / 3, w1 = (2 * Math.PI) / einheiten;
      const steine = [];
      let a = 0;
      for (let k = 0; k <= Rg.steine; k++) {
        const w = k === Rg.steine ? w1 / 3 : w1;
        const sh = new T.Shape();
        sh.absarc(0, 0, R + tt, a + 0.004, a + w - 0.004, false);
        sh.absarc(0, 0, R, a + w - 0.004, a + 0.004, true);
        const geo = new T.ExtrudeGeometry(sh, { depth: Rg.breite, bevelEnabled: false, curveSegments: 18 });
        const m = new T.Mesh(geo, k === Rg.steine ? mat(0xff9d3f) : mat(0xc9ccd0));
        m.userData = { mitte: a + w / 2, schluss: k === Rg.steine };
        demo.add(m); steine.push(m);
        for (const dw of [0.004, w - 0.004]) for (const dz of [Rg.breite * 0.3, Rg.breite * 0.7]) {
          const bz = new T.Mesh(new T.CylinderGeometry(0.06, 0.06, 0.7, 8), orange);
          const ang = a + dw, rm = R + tt / 2;
          bz.position.set(Math.cos(ang) * rm, Math.sin(ang) * rm, dz); bz.rotation.z = ang; m.add(bz);
        }
        a += w;
      }
      demo.rotation.y = Math.PI / 2; demo.position.set(-Rg.breite / 2, -yA + R + 10, 0); demo.visible = false; scene.add(demo);
      Object.assign(S0, { demo, steine, demoY: -yA + R + 10 });
      const h0 = haupt[0];
      const hb0 = h0.r * Math.sqrt(1 - (I.strasse ? 0.42 : 0.62) ** 2);
      // Straße: Fahrersicht auf der Spur · Bahn: auf dem Fluchtweg neben dem Gleis, der Zug fährt vorbei
      S0.fahrt = I.strasse ? { z: h0.z + (h0.richtung > 0 ? -1 : 1) * 1.75, y: h0.yBoden + 2.2 } : { z: h0.z + (hb0 - 1.0) * (h0.z < 0 ? 1 : -1), y: h0.yBoden + 2.3 };
    }

    // ---------- Fabrik an Land: das Bauteil entsteht (Bewehrung → Schalung → Beton → ausschalen)
    renderer.localClippingEnabled = true;
    const WX = X1 + 170, werk = new T.Group(); werk.position.set(WX, 0, 0); werk.visible = false; scene.add(werk);
    const platte = new T.Mesh(new T.BoxGeometry(90, 1, 80), mat(0x7d8288)); platte.position.y = 0.5; werk.add(platte);
    for (const x of [-40, 40]) for (const z of [-36, 36]) { const st = new T.Mesh(new T.BoxGeometry(0.8, 26, 0.8), stahl); st.position.set(x, 14, z); werk.add(st); }
    for (const z of [-36, 36]) { const tr = new T.Mesh(new T.BoxGeometry(81, 0.8, 0.8), stahl); tr.position.set(0, 26.5, z); werk.add(tr); }
    const kran = new T.Mesh(new T.BoxGeometry(2, 1.6, 73), gelb); kran.position.set(0, 25, 0); werk.add(kran);
    const kranSeil = new T.Mesh(new T.BoxGeometry(0.1, 8, 0.1), stahl); kranSeil.position.set(0, 20.5, 0); werk.add(kranSeil);
    const bewehrung = new T.MeshBasicMaterial({ color: 0xc2602e, wireframe: true });
    const schalMat = mat(0xc89b45, { roughness: 0.8 });
    const clip = new T.Plane(new T.Vector3(0, -1, 0), 0);
    const frisch = mat(0xb9bdc0, { clippingPlanes: [clip], roughness: 0.85 });
    const kaefige = [], schalungen = [];
    let werkMitte = 10, werkH = 10, werkBreite = 40;
    if (!ring) {
      const El = B.element, wand = El.wand, segL = B.fabrik.segLaenge, y0 = 1;
      const H2 = El.hoehe, yIn0 = y0 + El.sohle, yIn1 = y0 + H2 - El.decke;
      const teile = [[segL, El.sohle, Bw, y0 + El.sohle / 2, 0], [segL, El.decke, Bw, y0 + H2 - El.decke / 2, 0]];
      let zw = -Bw / 2 + wand / 2;
      teile.push([segL, yIn1 - yIn0, wand, (yIn0 + yIn1) / 2, zw]);
      for (const k of B.kammern) { zw += k.breite + wand; teile.push([segL, yIn1 - yIn0, wand, (yIn0 + yIn1) / 2, zw]); }
      for (const [lx, ly, lz, y, z] of teile) {
        const n = (a, m) => Math.max(2, Math.min(m, Math.round(a / 0.9)));
        const korb = new T.Mesh(new T.BoxGeometry(lx * 0.98, ly * 0.8, lz * 0.95, n(lx, 26), n(ly, 3), n(lz, 46)), bewehrung); korb.position.set(0, y, z); korb.visible = false; werk.add(korb); kaefige.push(korb);
        const b = new T.Mesh(new T.BoxGeometry(lx, ly, lz), frisch); b.position.set(0, y, z); werk.add(b);
      }
      for (const sz of [-1, 1]) { const sch = new T.Mesh(new T.BoxGeometry(segL + 1, H2 + 0.6, 0.3), schalMat); sch.position.set(0, y0 + H2 / 2, sz * (Bw / 2 + 0.2)); sch.userData = { z: sch.position.z, sz }; werk.add(sch); schalungen.push(sch); }
      for (const sx of [-1, 1]) { const st = new T.Mesh(new T.BoxGeometry(0.3, H2 + 0.6, Bw + 0.6), schalMat); st.position.set(sx * (segL / 2 + 0.2), y0 + H2 / 2, 0); st.userData = { x: st.position.x, sx }; werk.add(st); schalungen.push(st); }
      Object.assign(S0, { werkY0: y0, werkY1: y0 + H2 });
      werkMitte = y0 + H2 / 2; werkH = H2; werkBreite = Bw;
    } else {
      // ein Tübbing, oben liegend wie in der Form (Bogen nach oben)
      const Rg = B.ring, w1 = (2 * Math.PI) / (Rg.steine + 1 / 3), a0 = Math.PI / 2 - w1 / 2;
      const sh = new T.Shape(); sh.absarc(0, 0, R + tt, a0, a0 + w1, false); sh.absarc(0, 0, R, a0 + w1, a0, true);
      const geo = new T.ExtrudeGeometry(sh, { depth: Rg.breite, bevelEnabled: false, curveSegments: 24 }); geo.translate(0, 0, -Rg.breite / 2);
      const unten = R * Math.cos(w1 / 2), y0 = 1.4;
      const g = new T.Group(); g.position.y = y0 - unten; g.position.y = y0 - unten; werk.add(g);
      const korbGeo = new T.ExtrudeGeometry(sh, { depth: Rg.breite * 0.8, bevelEnabled: false, curveSegments: 14, steps: 6 }); korbGeo.translate(0, 0, -Rg.breite * 0.4);
      const korb = new T.Mesh(korbGeo, bewehrung); korb.visible = false; g.add(korb); kaefige.push(korb);
      g.add(new T.Mesh(geo, frisch));
      const breite = 2 * (R + tt) * Math.sin(w1 / 2), hoeh = (R + tt - unten), tief = Rg.breite;
      for (const sz of [-1, 1]) { const sch = new T.Mesh(new T.BoxGeometry(breite + 1, hoeh + 0.6, 0.35), mat(0x4a5058, { metalness: 0.6 })); sch.position.set(0, y0 + hoeh / 2, sz * (tief / 2 + 0.2)); sch.userData = { z: sch.position.z, sz }; werk.add(sch); schalungen.push(sch); }
      for (const sx of [-1, 1]) { const st = new T.Mesh(new T.BoxGeometry(0.35, hoeh + 0.6, tief + 0.7), mat(0x4a5058, { metalness: 0.6 })); st.position.set(sx * (breite / 2 + 0.2), y0 + hoeh / 2, 0); st.userData = { x: st.position.x, sx }; werk.add(st); schalungen.push(st); }
      Object.assign(S0, { werkY0: y0, werkY1: y0 + hoeh + 0.2 });
      werkMitte = y0 + hoeh / 2; werkH = hoeh; werkBreite = breite * 1.6;
    }
    Object.assign(S0, { werk, WX, kaefige, schalungen, clip, kranSeil, werkMitte, werkH, werkBreite });

    S = { ...S0, raf: 0, blick: { ziel: new T.Vector3(0, yGrund / 2, 0), dist: 420, hoch: 0.35, dreh: 0.9 }, ziehen: null, zoom: 1 };
    canvas.addEventListener("pointerdown", (ev) => { if (S) S.ziehen = { x: ev.clientX, y: ev.clientY, d: S.blick.dreh, h: S.blick.hoch }; });
    addEventListener("pointerup", () => { if (S) S.ziehen = null; });
    addEventListener("pointermove", (ev) => { if (S?.ziehen) { S.blick.dreh = S.ziehen.d - (ev.clientX - S.ziehen.x) * 0.006; S.blick.hoch = Math.max(-0.6, Math.min(1.3, S.ziehen.h + (ev.clientY - S.ziehen.y) * 0.004)); S.hand = performance.now(); } });
    canvas.addEventListener("wheel", (ev) => { if (S) { S.zoom = Math.max(0.3, Math.min(3, S.zoom * (ev.deltaY > 0 ? 1.1 : 0.9))); ev.preventDefault(); } }, { passive: false });
    let alt = performance.now();
    const lauf = () => { if (!S) return; const jetzt = performance.now(); bild(Math.min(0.1, (jetzt - alt) / 1000)); alt = jetzt; S.raf = requestAnimationFrame(lauf); };
    lauf();
  }

  function schild(id, pos, text, an) {
    const box = $("tb-schilder");
    if (!box || !S) return;
    let el = box.querySelector(`[data-s="${id}"]`);
    if (!an) { el?.remove(); return; }
    const v = pos.clone().project(S.cam);
    if (v.z > 1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1) { el?.remove(); return; }
    if (!el) { el = document.createElement("div"); el.className = "wr-schild"; el.dataset.s = id; box.append(el); }
    if (el.textContent !== text) el.textContent = text;
    const c = S.renderer.domElement.getBoundingClientRect();
    el.style.transform = `translate(${((v.x + 1) / 2 * c.width).toFixed(0)}px, ${((1 - v.y) / 2 * c.height).toFixed(0)}px)`;
  }

  // =================================================================== ein Bild
  function bild(dt) {
    const { T, renderer, cam, scene } = S;
    const c = renderer.domElement, w = c.clientWidth, h = c.clientHeight;
    if (c.width !== Math.round(w * renderer.getPixelRatio()) || c.height !== Math.round(h * renderer.getPixelRatio())) { renderer.setSize(w, h, false); cam.aspect = w / Math.max(1, h); cam.updateProjectionMatrix(); }
    const V = (x, y, z) => new T.Vector3(x, y, z);
    const B = e.bau, I = B.innen, W = e.werte || {};
    const ts = seit("strecke"), tv = seit("vermessung"), tw = seit("fabrik"), tb = seit("bauweise"), tt = seit("bauteile"), ta = seit("ausbau"), ti = seit("innen"), tsi = seit("sicherheit"), tf = seit("fertig");
    const fertigBau = tt >= 0 || ta >= 0 || tf >= 0;
    const drinnen = ta >= 0 && tf < 0;
    const ausbauJetzt = ta >= 0 && ti < 0;

    // --- Fabrik: Bewehrung → Schalung → Beton steigt → Schalung weg
    const fabrikJetzt = tw >= 0 && tb < 0;
    S.werk.visible = fabrikJetzt;
    if (fabrikJetzt) {
      S.kaefige.forEach((k, i) => { k.visible = tw > 0.4 + i * (2.4 / S.kaefige.length) && tw < 9.5; });
      const zu = ease((tw - 3) / 1.4), auf = ease((tw - 9.6) / 1.6);
      for (const sch of S.schalungen) {
        const weg = (1 - zu) * 14 + auf * 10;
        if (sch.userData.sz) sch.position.z = sch.userData.z + sch.userData.sz * weg; else sch.position.x = sch.userData.x + sch.userData.sx * weg;
        sch.visible = tw > 2.8;
      }
      const fuell = ease((tw - 4.6) / 4.6);
      S.clip.constant = S.werkY0 + 0.001 + fuell * (S.werkY1 - S.werkY0 + 0.5);
      S.kranSeil.scale.y = 1 + Math.sin(tw * 1.3) * 0.2;
    }

    // --- Vermessung: Scan-Linie fährt einmal über den Boden
    S.scan.visible = tv >= 0 && tb < 0;
    if (S.scan.visible) S.scan.position.x = S.X0 + ((tv * 70) % (S.X1 - S.X0));

    // --- Bauen
    let ziel = V(0, S.yGrund / 2, 0), dist = 420, hoch = 0.35, dreh = 0.9;
    if (S.ring) {
      const lauf = tb < 0 ? 0 : fertigBau ? 1 : ease(tb / 14);
      for (const rr of S.rohre) {
        const x = S.X0 + lauf * (S.X1 - S.X0);
        rr.ringe.count = Math.min(rr.n, Math.round(lauf * rr.n));
        rr.tbm.visible = tb >= 0 && !fertigBau;
        rr.tbm.position.x = x;
        rr.rad.rotation.x += dt * 1.6;
      }
      if (tb >= 0 && !fertigBau) { const rr = S.rohre[0]; ziel = V(rr.tbm.position.x - 25, S.yA, rr.z); dist = 70 + S.R * 4; hoch = 0.25; dreh = 1.05; }
      // Tübbing-Ring auseinandergezogen, Steine fügen sich nacheinander zusammen
      S.demo.visible = tt >= 0 && ta < 0;
      if (S.demo.visible) {
        S.steine.forEach((m, k) => { const e2 = ease((tt - 1 - k * 0.45) / 0.8); const off = (1 - e2) * 6 + 0.6 * (1 - ease((tt - 6) / 1.5)); m.position.set(Math.cos(m.userData.mitte) * off, Math.sin(m.userData.mitte) * off, 0); });
        ziel = V(0, S.demoY, 0); dist = S.R * 4.2 + 8; hoch = 0.12; dreh = 0.45;
      }
    } else {
      const El = B.element;
      const graben = tb < 0 ? 0 : fertigBau ? 1 : ease(tb / 6);
      S.graben.scale.x = Math.max(0.001, graben * (S.X1 - S.X0)); S.graben.position.x = S.X0 + (graben * (S.X1 - S.X0)) / 2;
      S.kies.visible = graben > 0.99;
      S.elemente[0].visible = tb >= 6 || fertigBau;
      const sinken = tt < 0 ? 0 : ease((tt - 3) / 7);
      S.elemente[1].visible = tt >= 0;
      S.elemente[1].position.y = (1 - (ta >= 0 ? 1 : sinken)) * (-S.yBot - El.hoehe * 0.15);
      S.pontons.visible = ta < 0 && sinken < 1 && !(tt >= 0 && tt < 3.5);
      if (tb >= 0 && !fertigBau) { ziel = V(-El.laenge / 2, S.yBot, 0); dist = 260; hoch = 0.3; dreh = 0.8; }
      S.demo.visible = tt >= 0 && tt < 3.5 && ta < 0;
      if (S.demo.visible) { ziel = V(0, S.demoY, 0); dist = S.Bw * 1.2 + 10; hoch = 0.1; dreh = 0.15; }
      else if (tt >= 0 && ta < 0) { ziel = V(El.laenge / 2, S.yBot + S.elemente[1].position.y, 0); dist = 300; hoch = 0.22; dreh = 0.75; }
    }
    if (ts >= 0 && tv < 0) { ziel = V(0, S.yGrund / 2, 0); dist = 460; hoch = 0.32; dreh = 0.9 + ts * 0.02; }
    if (tv >= 0 && tb < 0) { ziel = V(S.scan.position.x, S.yGrund - 10, 0); dist = 240; hoch = 0.12; dreh = 1.45; }
    if (fabrikJetzt) { ziel = V(S.WX, S.werkMitte, 0); dist = S.ring ? 16 : S.werkBreite * 1.1 + 14; hoch = 0.38; dreh = 0.85 + tw * 0.015; }
    if (tf >= 0) { ziel = V(0, (S.ring ? S.yA : S.yBot) / 2, 0); dist = 520; hoch = 0.3; dreh = 0.6 + tf * 0.04; }
    S.innen.visible = drinnen || tf >= 0;
    // Innenausbau: Gewerk für Gewerk sichtbar, Fahrzeuge erst danach
    let stufe = "";
    for (const [k, liste] of Object.entries(S.teile)) {
      let an = true;
      if (ausbauJetzt) { const ab = AUSBAU.find(([n]) => n === k); an = ab ? ta >= ab[1] : false; if (ab && an) stufe = k; }
      for (const o of liste) o.visible = an;
    }
    if (ausbauJetzt) stufe = AUSBAU.filter(([n, t]) => ta >= t && S.teile[n]?.length).at(-1)?.[0] || "";

    // --- Fahrzeuge, Lüfter
    for (const f of S.fahrzeuge) {
      f.position.x += f.userData.v * dt;
      const pad = f.userData.lang || 12;
      if (f.userData.v > 0 && f.position.x > S.X1 + pad) f.position.x = S.X0 - pad;
      if (f.userData.v < 0 && f.position.x < S.X0 - pad) f.position.x = S.X1 + pad;
    }
    for (const l of S.luefter || []) l.rotation.x += dt * (tsi >= 0 ? 14 : 4);
    // Notausgang: Tür gleitet auf
    for (const t of S.tueren || []) { const a = tsi >= 0 ? ease((tsi - 2) / 1.5) : 0; t.blatt.position.x = a * 1.95; }

    // --- Kamera
    const B0 = S.blick;
    if (drinnen) {
      const fz = S.fahrt;
      let x, blickX;
      if (tsi >= 0) {
        const nah = (S.tueren || []).filter((t) => Math.abs(t.z - fz.z) < 12);
        const tuer = nah.length ? nah.reduce((a, b) => (Math.abs(b.x) < Math.abs(a.x) ? b : a)) : { x: 0, z: fz.z + 4, yBoden: fz.y - 2.2 };
        x = tuer.x - 9; blickX = tuer.x;
        const zc = tuer.z - (tuer.seite || 1) * Math.max(3.5, Math.abs(fz.z - tuer.z));
        cam.position.lerp(V(x, fz.y, zc), 1 - Math.exp(-dt * 2));
        cam.lookAt(V(blickX, tuer.yBoden + 1.5, tuer.z));
        schild("tuer", V(tuer.x, tuer.yBoden + 3.6, tuer.z), `Notausgang · alle ${de(I.notAbstand)} m`, true);
      } else {
        x = ausbauJetzt ? S.X0 + 40 + ta * 1.5 : S.X0 + 15 + ((ti * 9) % (S.X1 - S.X0 - 40));
        const soll = V(x, fz.y, fz.z);
        if (cam.position.distanceTo(soll) > 30) cam.position.copy(soll); else cam.position.lerp(soll, 1 - Math.exp(-dt * 8));
        cam.lookAt(V(x + 40, fz.y - 0.6, fz.z));
        schild("tuer", V(0, 0, 0), "", false);
      }
      schild("stufe", V(x + 25, fz.y + 0.6, fz.z), stufe ? `Jetzt: ${AUSBAU_TEXT[stufe]}` : "", ausbauJetzt && Boolean(stufe));
      S.lampe.intensity = 1.3; S.lampe.position.copy(cam.position); S.hemi.intensity = 0.28; S.sonne.intensity = 0.08;
      scene.fog.near = 20; scene.fog.far = 260; scene.fog.color.setHex(0x14100c); scene.background.setHex(0x0b0a09);
    } else {
      S.lampe.intensity = 0; S.hemi.intensity = 0.95; S.sonne.intensity = 0.9;
      schild("stufe", V(0, 0, 0), "", false);
      schild("tuer", V(0, 0, 0), "", false);
      scene.fog.near = 900; scene.fog.far = 4000; scene.fog.color.setHex(0x1a2a3d); scene.background.setHex(0x0a1422);
      const hand = S.ziehen || performance.now() - (S.hand || 0) < 4000;
      const k = 1 - Math.exp(-dt);
      B0.ziel.lerp(ziel, k); B0.dist += (dist * S.zoom - B0.dist) * k;
      if (!hand) { B0.hoch += (hoch - B0.hoch) * k; B0.dreh += (dreh - B0.dreh) * k; }
      const ch = Math.cos(B0.hoch);
      cam.position.set(B0.ziel.x + B0.dist * ch * Math.cos(B0.dreh), B0.ziel.y + B0.dist * Math.sin(B0.hoch), B0.ziel.z + B0.dist * ch * Math.sin(B0.dreh));
      cam.lookAt(B0.ziel);
    }

    // --- Schilder
    const zeig = (id, p, t, an) => schild(id, p, t, an && !drinnen);
    zeig("wasser", V(S.X0 * 0.6, -S.Wd / 2, 0), `Wasser ${de(W.maxWasserTiefe || S.Wd)} m tief`, S.unter && tv >= 0 && tb < 0);
    zeig("grund", V(S.scan.position.x, S.yGrund, 0), S.unter ? "Meeresboden vermessen" : "Gelände vermessen", tv >= 0 && tb < 0);
    if (S.ring) {
      const rr = S.rohre[0];
      zeig("tbm", V(rr.tbm.position.x, S.yA + S.R + 3, rr.z), `Bohrmaschine Ø ${de(B.tbm.durchmesser, 1)} m · ${de(B.tbm.laenge)} m lang`, tb >= 0 && !fertigBau);
      zeig("ueber", V(S.X0 * 0.5, (S.yGrund + S.yA + S.R) / 2, rr.z), `${S.unter ? "unter Meeresboden" : "Überdeckung"} ≥ ${S.unter ? 20 : 30} m`, tb >= 0 && !fertigBau);
      const dm = S.demo.visible;
      zeig("tueb", V(0, S.demoY + S.R + S.tt + 1, 0), `Tübbing ${de(S.tt * 100)} cm · Stahlfaserbeton`, dm);
      zeig("schluss", V(0, S.demoY + Math.sin(S.steine.at(-1)?.userData.mitte || 0) * (S.R + S.tt), -Math.cos(S.steine.at(-1)?.userData.mitte || 0) * (S.R + S.tt)), "Schlussstein", dm && tt > 4);
      zeig("bolzen", V(0, S.demoY - S.R - S.tt - 1, 0), `${B.ring.bolzen} Bolzen je Ring`, dm && tt > 5);
    } else {
      zeig("graben", V(S.X0 * 0.5, S.yGrund + 2, 0), "Graben im Meeresboden", tb >= 0 && !fertigBau);
      zeig("el1", V(-B.element.laenge / 2, S.yTop + 3, 0), `Element ${de(B.element.laenge)} m · ${de(B.element.masse)} t`, tb >= 6 && !fertigBau);
      zeig("el2", V(B.element.laenge / 2, S.yTop + S.elemente[1].position.y + 6, 0), "nächstes Element sinkt ab", tt >= 3 && ta < 0);
      for (const k of S.kam) zeig(`k-${k.z0}`, V(12.5, S.demoY, k.zm), k.name, S.demo.visible && tt > 0.8);
    }
    const wk = (dy) => V(S.WX, S.werkY1 + dy, 0);
    zeig("f1", wk(2.5), S.ring ? `Bewehrungskorb ${de(B.fabrik.stahl)} kg + Stahlfasern` : `Bewehrung ${de(B.fabrik.stahl)} t Stahl`, fabrikJetzt && tw > 0.5 && tw < 3);
    zeig("f2", wk(2.5), S.ring ? "Stahlform schließt" : "Schalung", fabrikJetzt && tw >= 3 && tw < 4.6);
    zeig("f3", wk(2.5), S.ring ? `Beton ${de(B.fabrik.steinBeton, 1)} m³` : `Beton ${de(B.fabrik.beton)} m³`, fabrikJetzt && tw >= 4.6 && tw < 9.6);
    zeig("f4", wk(2.5), S.ring ? `Ausschalen · ${de(B.fabrik.steinMasse, 1)} t` : `Ausschalen nach ${B.fabrik.aushaerten}`, fabrikJetzt && tw >= 9.6);
    renderer.render(scene, cam);
  }

  window.FridayTunnelbau = { starte, zu, offen: () => Boolean(e) };
})();
