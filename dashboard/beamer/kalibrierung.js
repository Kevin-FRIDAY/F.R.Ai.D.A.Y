// F.R.Ai.D.A.Y Beamer-Modus (v6.9.0): Bildanpassung für jede Wand.
// Der Beamer steht selten genau gerade vor der Wand. Darum wird die ganze Bühne so verzerrt,
// dass ihre vier Ecken genau auf den Wand-Ecken landen (Homographie = „Trapez-Korrektur“ in alle Richtungen).
// Dazu: 180° drehen (Beamer an der Decke), spiegeln (Rückprojektion), Helligkeit und Größe.
// Ecken werden als Anteile 0..1 der Fensterfläche gespeichert – so passt es bei jeder Auflösung.
(() => {
  "use strict";

  const STANDARD = [[0, 0], [1, 0], [1, 1], [0, 1]]; // oben links, oben rechts, unten rechts, unten links
  const klemme = (v, a, b) => Math.min(b, Math.max(a, v));
  const zahl = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);

  function eckenSauber(ecken) {
    if (!Array.isArray(ecken) || ecken.length !== 4) return STANDARD.map((p) => p.slice());
    return ecken.map((p, i) => [
      klemme(zahl(p?.[0], STANDARD[i][0]), -0.2, 1.2),
      klemme(zahl(p?.[1], STANDARD[i][1]), -0.2, 1.2),
    ]);
  }

  // Einheitsquadrat (0,0),(1,0),(1,1),(0,1) → vier Punkte (Heckbert). Ergebnis H als [a,b,c,d,e,f,g,h,i]:
  // x' = (a·u + b·v + c) / (g·u + h·v + i), y' = (d·u + e·v + f) / (g·u + h·v + i)
  function quadratZuViereck(q) {
    const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q;
    const dx3 = x0 - x1 + x2 - x3, dy3 = y0 - y1 + y2 - y3;
    if (Math.abs(dx3) < 1e-9 && Math.abs(dy3) < 1e-9) {
      return [x1 - x0, x3 - x0, x0, y1 - y0, y3 - y0, y0, 0, 0, 1];
    }
    const dx1 = x1 - x2, dx2 = x3 - x2, dy1 = y1 - y2, dy2 = y3 - y2;
    let den = dx1 * dy2 - dx2 * dy1;
    if (Math.abs(den) < 1e-12) den = 1e-12; // entartetes Viereck: nicht abstürzen
    const g = (dx3 * dy2 - dx2 * dy3) / den;
    const h = (dx1 * dy3 - dx3 * dy1) / den;
    return [x1 - x0 + g * x1, x3 - x0 + h * x3, x0, y1 - y0 + g * y1, y3 - y0 + h * y3, y0, g, h, 1];
  }

  // 3×3-Matrizen (zeilenweise) multiplizieren: A·B
  function mal(A, B) {
    const r = new Array(9);
    for (let z = 0; z < 3; z++) for (let s = 0; s < 3; s++) {
      r[z * 3 + s] = A[z * 3] * B[s] + A[z * 3 + 1] * B[3 + s] + A[z * 3 + 2] * B[6 + s];
    }
    return r;
  }

  // 3×3-Homographie → CSS matrix3d (spaltenweise, z bleibt unberührt)
  function css(H) {
    const n = H[8] || 1;
    const m = H.map((v) => v / n);
    const f = (v) => (Math.abs(v) < 1e-12 ? 0 : +v.toPrecision(12));
    return `matrix3d(${[m[0], m[3], 0, m[6], m[1], m[4], 0, m[7], 0, 0, 1, 0, m[2], m[5], 0, m[8]].map(f).join(",")})`;
  }

  // Vorab im Rechteck 0..w × 0..h: Größe um die Mitte, 180° drehen, waagerecht spiegeln.
  function vorab(kal, w, h) {
    const k = klemme(zahl(kal?.groesse, 100), 50, 100) / 100;
    let M = [k, 0, (1 - k) * w / 2, 0, k, (1 - k) * h / 2, 0, 0, 1];
    if (kal?.drehen) M = mal([-1, 0, w, 0, -1, h, 0, 0, 1], M);
    if (kal?.spiegeln) M = mal([-1, 0, w, 0, 1, 0, 0, 0, 1], M);
    return M;
  }

  function homographie(ecken, w, h, kal) {
    const q = eckenSauber(ecken).map(([x, y]) => [x * w, y * h]);
    const Hq = quadratZuViereck(q);
    const S = [1 / (w || 1), 0, 0, 0, 1 / (h || 1), 0, 0, 0, 1];
    let H = mal(Hq, S);
    if (kal) H = mal(H, vorab(kal, w, h));
    return H;
  }

  // Öffentlich: nur die Ecken (Rechteck 0..w × 0..h → Ecken in px)
  function matrix(ecken, w, h) {
    return css(homographie(ecken, w, h, null));
  }

  function anwenden(buehne, kal = {}) {
    if (!buehne) return;
    const w = window.innerWidth, h = window.innerHeight;
    buehne.style.transformOrigin = "0 0";
    buehne.style.transform = css(homographie(kal.ecken, w, h, kal));
    const hell = klemme(zahl(kal.helligkeit, 100), 30, 150);
    buehne.style.filter = hell === 100 ? "" : `brightness(${hell}%)`;
  }

  // ---------------- Ecken-Editor ----------------
  const STIL_ID = "beamer-kal-stil";
  function stilEinmal() {
    if (document.getElementById(STIL_ID)) return;
    const s = document.createElement("style");
    s.id = STIL_ID;
    s.textContent = `
      .bk-ebene { position: fixed; inset: 0; z-index: 9000; touch-action: none; user-select: none; -webkit-user-select: none; }
      .bk-ebene svg { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
      .bk-griff { position: absolute; width: 64px; height: 64px; margin: -32px 0 0 -32px; border-radius: 50%;
        border: 3px solid #ff8a1e; background: rgba(255,138,30,.18); color: #fff; font: 700 26px/58px ui-monospace, Menlo, monospace;
        text-align: center; box-shadow: 0 0 18px #ff8a1e, inset 0 0 12px rgba(255,138,30,.6); cursor: grab; touch-action: none; }
      .bk-griff::after { content: ""; position: absolute; left: 50%; top: 50%; width: 6px; height: 6px; margin: -3px; border-radius: 50%; background: #fff; }
      .bk-griff.an { border-color: #4fd8ff; background: rgba(79,216,255,.22); box-shadow: 0 0 26px #4fd8ff, inset 0 0 14px rgba(79,216,255,.6); }
      .bk-griff.zieht { cursor: grabbing; }
      .bk-hilfe { position: absolute; left: 50%; top: 50%; transform: translate(-50%,-50%); max-width: min(90vw, 900px);
        padding: 18px 26px; border: 2px solid #ff8a1e; border-radius: 14px; background: rgba(0,0,0,.78); color: #ffd3a8;
        font: 600 clamp(16px, 2.2vw, 28px)/1.45 ui-monospace, Menlo, monospace; text-align: center; letter-spacing: .02em;
        box-shadow: 0 0 22px rgba(255,138,30,.45); pointer-events: none; }
      .bk-hilfe b { color: #fff; }
    `;
    document.head.appendChild(s);
  }

  function editor(ebene, kal = {}, { onChange, onSave, onEnde } = {}) {
    stilEinmal();
    // Die Ebene darf nicht mitverzerrt werden: Liegt sie in einem transformierten Eltern-Element,
    // wandert sie für die Dauer der Bearbeitung direkt in <body> (danach zurück).
    let platz = null;
    let el = ebene;
    if (!el) { el = document.createElement("div"); document.body.appendChild(el); }
    else if (el.parentNode && el.parentNode !== document.body) {
      platz = { eltern: el.parentNode, nach: el.nextSibling };
      document.body.appendChild(el);
    }
    const vorher = { className: el.className, html: el.innerHTML, style: el.getAttribute("style") };
    el.className = (vorher.className ? vorher.className + " " : "") + "bk-ebene";
    el.removeAttribute("style");
    el.innerHTML = `
      <svg aria-hidden="true"><polygon class="bk-linie" fill="rgba(255,138,30,.06)" stroke="#ff8a1e" stroke-width="3" stroke-dasharray="14 8"/>
        <line class="bk-x1" stroke="rgba(79,216,255,.55)" stroke-width="2"/><line class="bk-x2" stroke="rgba(79,216,255,.55)" stroke-width="2"/></svg>
      <div class="bk-hilfe">Ecken auf die Wand-Ecken ziehen · <b>1–4</b> wählen · <b>Pfeile</b> feinjustieren ·
        <b>Enter</b> speichern · <b>R</b> zurücksetzen · <b>Esc</b> fertig</div>`;
    const stand = { ...kal, ecken: eckenSauber(kal.ecken) };
    let aktiv = 0;
    const griffe = stand.ecken.map((_, i) => {
      const g = document.createElement("div");
      g.className = "bk-griff";
      g.textContent = String(i + 1);
      g.setAttribute("role", "button");
      g.setAttribute("aria-label", `Ecke ${i + 1}`);
      el.appendChild(g);
      return g;
    });
    const poly = el.querySelector(".bk-linie"), x1 = el.querySelector(".bk-x1"), x2 = el.querySelector(".bk-x2");

    function zeichne() {
      const w = window.innerWidth, h = window.innerHeight;
      const px = stand.ecken.map(([x, y]) => [x * w, y * h]);
      griffe.forEach((g, i) => {
        g.style.left = `${px[i][0]}px`; g.style.top = `${px[i][1]}px`;
        g.classList.toggle("an", i === aktiv);
      });
      poly.setAttribute("points", px.map((p) => p.join(",")).join(" "));
      x1.setAttribute("x1", px[0][0]); x1.setAttribute("y1", px[0][1]); x1.setAttribute("x2", px[2][0]); x1.setAttribute("y2", px[2][1]);
      x2.setAttribute("x1", px[1][0]); x2.setAttribute("y1", px[1][1]); x2.setAttribute("x2", px[3][0]); x2.setAttribute("y2", px[3][1]);
    }
    const geaendert = () => { zeichne(); onChange?.({ ...stand, ecken: stand.ecken.map((p) => p.slice()) }); };
    const setze = (i, x, y) => { stand.ecken[i] = [klemme(x, -0.2, 1.2), klemme(y, -0.2, 1.2)]; };

    // Ziehen mit Maus, Stift oder Finger
    let zug = null;
    const runter = (e) => {
      const i = griffe.indexOf(e.currentTarget);
      if (i < 0) return;
      e.preventDefault();
      aktiv = i;
      const w = window.innerWidth, h = window.innerHeight;
      zug = { i, id: e.pointerId, dx: e.clientX - stand.ecken[i][0] * w, dy: e.clientY - stand.ecken[i][1] * h };
      e.currentTarget.classList.add("zieht");
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* egal */ }
      zeichne();
    };
    const bewegen = (e) => {
      if (!zug || e.pointerId !== zug.id) return;
      e.preventDefault();
      const w = window.innerWidth, h = window.innerHeight;
      setze(zug.i, (e.clientX - zug.dx) / w, (e.clientY - zug.dy) / h);
      geaendert();
    };
    const hoch = (e) => {
      if (!zug || e.pointerId !== zug.id) return;
      griffe[zug.i].classList.remove("zieht");
      zug = null;
    };
    griffe.forEach((g) => {
      g.addEventListener("pointerdown", runter);
      g.addEventListener("pointermove", bewegen);
      g.addEventListener("pointerup", hoch);
      g.addEventListener("pointercancel", hoch);
    });

    const taste = (e) => {
      const w = window.innerWidth, h = window.innerHeight;
      if (/^[1-4]$/.test(e.key)) { aktiv = Number(e.key) - 1; zeichne(); e.preventDefault(); return; }
      const schritt = e.shiftKey ? 10 : 1;
      const pfeil = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (pfeil) {
        const [x, y] = stand.ecken[aktiv];
        setze(aktiv, x + (pfeil[0] * schritt) / w, y + (pfeil[1] * schritt) / h);
        geaendert(); e.preventDefault(); return;
      }
      if (e.key === "r" || e.key === "R") { stand.ecken = STANDARD.map((p) => p.slice()); geaendert(); e.preventDefault(); return; }
      if (e.key === "Enter") { onSave?.({ ...stand, ecken: stand.ecken.map((p) => p.slice()) }); e.preventDefault(); return; }
      if (e.key === "Escape") { e.preventDefault(); ende(); }
    };
    window.addEventListener("keydown", taste, true);
    window.addEventListener("resize", zeichne);
    zeichne();

    let fertig = false;
    function stop() {
      if (fertig) return;
      fertig = true;
      window.removeEventListener("keydown", taste, true);
      window.removeEventListener("resize", zeichne);
      el.innerHTML = vorher.html;
      el.className = vorher.className;
      if (vorher.style === null) el.removeAttribute("style"); else el.setAttribute("style", vorher.style);
      if (platz) platz.eltern.insertBefore(el, platz.nach && platz.nach.parentNode === platz.eltern ? platz.nach : null);
      else if (!ebene) el.remove();
    }
    function ende() { stop(); onEnde?.(); }
    return { stop };
  }

  window.BeamerKalibrierung = { matrix, anwenden, editor, _homographie: homographie, STANDARD };
})();
