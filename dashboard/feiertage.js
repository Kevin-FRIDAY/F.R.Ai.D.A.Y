// v10.7.0 Feiertags-Design: Friday schmückt sich an Feiertagen ein bisschen.
// Weihnachtszeit (1.–26.12.): leiser Schnee, Weihnachtskugeln oben, kleiner Baum mit Lichtern.
// Silvester/Neujahr (31.12. + 1.1.): Raketen und Feuerwerk (um Mitternacht mehr).
// Ostern (Gründonnerstag bis Ostermontag): bunte Eier, Osterhase, Blütenblätter.
// Dazu Valentinstag (Herzen) und Halloween (Kürbisse, Fledermäuse).
// Alles liegt UNTER den Fenstern (z-index 24), fängt keine Klicks ab und pausiert, wenn Friday verdeckt
// oder im Hintergrund ist. Einstellung: friday_feiertag (auto | aus | weihnachten | silvester | ostern | valentin | halloween),
// Menge: friday_feiertag_menge (wenig | normal | viel). Test: ?feiertag=silvester
(function () {
  "use strict";
  const root = document.documentElement;
  const LS = (k) => { try { return localStorage.getItem(k); } catch { return null; } };

  // ---------- Kalender ----------
  function ostersonntag(j) { // Gauß/Anonymer gregorianischer Algorithmus
    const a = j % 19, b = Math.floor(j / 100), c = j % 100, d = Math.floor(b / 4), e = b % 4;
    const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    const monat = Math.floor((h + l - 7 * m + 114) / 31), tag = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(j, monat - 1, tag);
  }
  function feiertagAm(d) {
    const m = d.getMonth() + 1, t = d.getDate();
    if (m === 12 && t <= 26) return "weihnachten";
    if ((m === 12 && t === 31) || (m === 1 && t === 1)) return "silvester";
    if (m === 2 && t === 14) return "valentin";
    if (m === 10 && t === 31) return "halloween";
    const os = ostersonntag(d.getFullYear());
    const tage = Math.round((new Date(d.getFullYear(), d.getMonth(), t) - os) / 86400000);
    if (tage >= -3 && tage <= 1) return "ostern";
    return null;
  }
  const NAMEN = { weihnachten: "Weihnachten", silvester: "Silvester", ostern: "Ostern", valentin: "Valentinstag", halloween: "Halloween" };
  function gewuenscht() {
    const url = new URLSearchParams(location.search).get("feiertag");
    if (url && (url === "aus" || NAMEN[url])) return url;
    return LS("friday_feiertag") || "auto";
  }
  function aktuell() {
    const w = gewuenscht();
    if (w === "aus") return null;
    if (NAMEN[w]) return w;
    return feiertagAm(new Date());
  }
  function gruss(f, d) {
    const m = d.getMonth() + 1, t = d.getDate();
    if (f === "weihnachten") return t >= 24 ? "🎄 Frohe Weihnachten!" : "🎄 Schöne Adventszeit!";
    if (f === "silvester") return m === 1 ? "🎆 Frohes neues Jahr " + d.getFullYear() + "!" : "🎆 Guten Rutsch ins " + (d.getFullYear() + 1) + "!";
    if (f === "ostern") return "🐣 Frohe Ostern!";
    if (f === "valentin") return "💖 Schönen Valentinstag!";
    if (f === "halloween") return "🎃 Happy Halloween!";
    return "";
  }

  // ---------- Bilder (SVG) ----------
  function kugel(farbe, glanz) {
    return '<svg viewBox="0 0 40 46" aria-hidden="true"><defs><radialGradient id="kg' + farbe.slice(1) + '" cx="35%" cy="38%" r="70%">' +
      '<stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset=".22" stop-color="' + glanz + '"/><stop offset="1" stop-color="' + farbe + '"/></radialGradient></defs>' +
      '<rect x="15" y="2" width="10" height="7" rx="2" fill="#d9b25a"/><rect x="15" y="6" width="10" height="2" fill="#a8843a"/>' +
      '<circle cx="20" cy="27" r="17" fill="url(#kg' + farbe.slice(1) + ')"/>' +
      '<path d="M5 25 Q20 31 35 25" stroke="rgba(255,255,255,.45)" stroke-width="1.4" fill="none"/>' +
      '<path d="M4.5 30 Q20 36 35.5 30" stroke="rgba(255,255,255,.25)" stroke-width="1" fill="none" stroke-dasharray="2 2"/></svg>';
  }
  function baum() {
    const lichter = [[50, 34], [38, 52], [60, 56], [30, 74], [52, 78], [70, 72], [24, 98], [44, 100], [64, 102], [80, 96], [36, 120], [58, 124], [76, 118], [20, 122]];
    const farben = ["#ffd45c", "#ff4d5e", "#6be3ff", "#ffffff", "#ff9c3a", "#9dff7a"];
    return '<svg viewBox="0 0 100 150" aria-hidden="true"><defs>' +
      '<linearGradient id="fx-tanne" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2fae63"/><stop offset="1" stop-color="#0f5a33"/></linearGradient>' +
      '<radialGradient id="fx-stern" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#fff6c8"/><stop offset=".5" stop-color="#ffd45c" stop-opacity=".7"/><stop offset="1" stop-color="#ffd45c" stop-opacity="0"/></radialGradient></defs>' +
      '<rect x="44" y="128" width="12" height="16" rx="2" fill="#6b3d1f"/>' +
      '<path d="M50 14 L74 50 H62 L84 84 H68 L94 128 H6 L32 84 H16 L38 50 H26 Z" fill="url(#fx-tanne)" stroke="rgba(160,255,190,.35)" stroke-width="1"/>' +
      '<path d="M34 60 Q52 70 66 58 M24 92 Q50 106 78 90" stroke="#ffd45c" stroke-opacity=".55" stroke-width="1.4" fill="none"/>' +
      lichter.map((p, i) => '<circle class="fx-licht" style="animation-delay:' + (i * 0.37 % 2.4).toFixed(2) + 's" cx="' + p[0] + '" cy="' + p[1] + '" r="2.6" fill="' + farben[i % farben.length] + '"/>').join("") +
      '<circle cx="50" cy="12" r="12" fill="url(#fx-stern)" class="fx-sternglow"/>' +
      '<path d="M50 3 L52.6 9.4 L59.5 9.9 L54.2 14.2 L55.9 21 L50 17.3 L44.1 21 L45.8 14.2 L40.5 9.9 L47.4 9.4 Z" fill="#ffe27a" stroke="#fff3b0" stroke-width=".6"/></svg>';
  }
  function ei(a, b, muster) {
    const id = "fxei" + Math.random().toString(36).slice(2, 7);
    const m = muster === 0
      ? '<path d="M4 26 Q12 21 20 26 T36 26" stroke="' + b + '" stroke-width="3" fill="none"/><path d="M4 34 Q12 29 20 34 T36 34" stroke="#fff" stroke-opacity=".7" stroke-width="1.6" fill="none"/>'
      : muster === 1
        ? [[12, 18], [26, 20], [18, 30], [10, 38], [28, 36], [20, 44]].map((p) => '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="3" fill="' + b + '"/>').join("")
        : '<path d="M3 30 L9 25 L15 30 L21 25 L27 30 L33 25 L38 30" stroke="' + b + '" stroke-width="2.6" fill="none"/><rect x="2" y="36" width="36" height="3" fill="#fff" fill-opacity=".6"/>';
    return '<svg viewBox="0 0 40 52" aria-hidden="true"><defs><clipPath id="' + id + '"><path d="M20 2 C31 2 38 20 38 33 C38 44 30 50 20 50 C10 50 2 44 2 33 C2 20 9 2 20 2 Z"/></clipPath>' +
      '<radialGradient id="' + id + 'g" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="#fff" stop-opacity=".75"/><stop offset=".3" stop-color="' + a + '"/><stop offset="1" stop-color="' + a + '"/></radialGradient></defs>' +
      '<g clip-path="url(#' + id + ')"><rect width="40" height="52" fill="url(#' + id + 'g)"/>' + m + '<rect width="40" height="52" fill="url(#' + id + 'g)" opacity=".25"/></g>' +
      '<path d="M20 2 C31 2 38 20 38 33 C38 44 30 50 20 50 C10 50 2 44 2 33 C2 20 9 2 20 2 Z" fill="none" stroke="rgba(255,255,255,.35)"/></svg>';
  }
  function hase() {
    return '<svg viewBox="0 0 90 90" aria-hidden="true">' +
      '<g class="fx-ohren"><ellipse cx="32" cy="22" rx="8" ry="22" fill="#f1ece6"/><ellipse cx="32" cy="24" rx="4" ry="16" fill="#ffb3c4"/>' +
      '<ellipse cx="56" cy="20" rx="8" ry="22" fill="#f1ece6" transform="rotate(12 56 40)"/><ellipse cx="56" cy="22" rx="4" ry="16" fill="#ffb3c4" transform="rotate(12 56 40)"/></g>' +
      '<ellipse cx="45" cy="62" rx="27" ry="24" fill="#f6f2ec"/>' +
      '<circle cx="35" cy="57" r="3.6" fill="#2a2320"/><circle cx="55" cy="57" r="3.6" fill="#2a2320"/><circle cx="36" cy="56" r="1.2" fill="#fff"/><circle cx="56" cy="56" r="1.2" fill="#fff"/>' +
      '<ellipse cx="45" cy="66" rx="4" ry="3" fill="#ff8fa8"/><path d="M45 69 Q41 74 37 72 M45 69 Q49 74 53 72" stroke="#8a6f66" stroke-width="1.4" fill="none"/>' +
      '<ellipse cx="27" cy="68" rx="5" ry="3" fill="#ffc6d2" opacity=".7"/><ellipse cx="63" cy="68" rx="5" ry="3" fill="#ffc6d2" opacity=".7"/></svg>';
  }
  function kuerbis() {
    return '<svg viewBox="0 0 60 52" aria-hidden="true"><path d="M30 8 Q29 2 34 1" stroke="#4a7a2a" stroke-width="3.5" fill="none" stroke-linecap="round"/>' +
      '<ellipse cx="18" cy="30" rx="14" ry="19" fill="#e5701c"/><ellipse cx="42" cy="30" rx="14" ry="19" fill="#e5701c"/><ellipse cx="30" cy="30" rx="15" ry="20" fill="#f58a2a"/>' +
      '<path d="M19 25 L25 20 L26 28 Z M41 25 L35 20 L34 28 Z" fill="#ffd45c" class="fx-glimm"/><path d="M17 36 Q30 46 43 36 L38 38 L35 34 L31 39 L27 34 L23 39 L20 35 Z" fill="#ffd45c" class="fx-glimm"/></svg>';
  }

  // ---------- Deko (DOM) ----------
  let deko = null, schild = null;
  function dekoBauen(f) {
    deko?.remove(); deko = null;
    if (!f) return;
    deko = document.createElement("div");
    deko.id = "fx-deko";
    deko.className = "fx-" + f;
    deko.setAttribute("aria-hidden", "true");
    let html = "";
    if (f === "weihnachten") {
      const kugeln = [
        [7, 34, "#c8102e", "#ff6b7d"], [17, 62, "#d4a017", "#ffe27a"], [27, 22, "#1e6fd9", "#8fd0ff"],
        [73, 46, "#c8102e", "#ff6b7d"], [84, 20, "#cfd6de", "#ffffff"], [93, 58, "#d4a017", "#ffe27a"],
      ];
      html += '<div class="fx-kugeln">' + kugeln.map((k, i) =>
        '<div class="fx-kugel" data-i="' + i + '" style="animation-delay:-' + (i * 0.9).toFixed(1) + 's">' +
        '<i class="fx-faden"></i>' + kugel(k[2], k[3]) + "</div>").join("") + "</div>";
      html += '<div class="fx-baum">' + baum() + '<div class="fx-geschenke"><i></i><i></i></div></div>';
    } else if (f === "ostern") {
      const eier = [["#ff7aa8", "#fff07a", 0], ["#7ad0ff", "#ffffff", 1], ["#ffd45c", "#ff6b3d", 2], ["#9be38a", "#ff7aa8", 1], ["#c69bff", "#ffe27a", 0]];
      html += '<div class="fx-wiese"></div><div class="fx-eier">' + eier.map((e, i) =>
        '<div class="fx-ei' + (i >= 1 && i <= 3 ? " fx-weg-handy" : "") + '" style="--dreh:' + [-14, 8, -4, 12, -9][i] + 'deg">' + ei(e[0], e[1], e[2]) + "</div>").join("") + "</div>";
      html += '<div class="fx-hase">' + hase() + "</div>";
    } else if (f === "halloween") {
      html += '<div class="fx-kuerbisse"><div>' + kuerbis() + '</div><div class="fx-weg-handy">' + kuerbis() + "</div></div>";
    }
    deko.innerHTML = html;
    document.body.appendChild(deko);
    platzieren();
  }
  // Die Deko sitzt in den freien Ecken rund um Fridays Mitte (#reactor: Kopf oder Erde, in jedem Design).
  // Kreis in einem Quadrat → die vier Ecken sind leer. Ohne sichtbare Mitte: an den Bildschirmrändern.
  function platzieren() {
    if (!deko) return;
    const re = document.getElementById("reactor");
    let r = re && re.offsetParent !== null ? re.getBoundingClientRect() : null;
    const handy = innerWidth <= 900;
    // Mitte gerade nicht zu sehen (z. B. auf dem iPhone weggescrollt): Deko ausblenden statt über Karten legen
    deko.classList.toggle("fx-aus", !!r && (r.width < 120 || r.bottom < 40 || r.top > innerHeight - 40));
    if (!r || r.width < 120) { const w = Math.min(innerWidth * 0.8, 600); r = { left: (innerWidth - w) / 2, top: 80, width: w, height: w, right: (innerWidth + w) / 2, bottom: 80 + w }; }
    // Fäden beginnen unter der Kopfleiste (das oberste breite Element)
    let oben = 0;
    for (const sel of ["#cc-kopf", ".cr-kopf", ".hud-top", "header"]) {
      const e = document.querySelector(sel); if (!e || e.offsetParent === null) continue;
      const b = e.getBoundingClientRect(); if (b.top <= 4 && b.width > innerWidth * 0.6 && b.bottom < r.top) { oben = b.bottom; break; }
    }
    // Kugeln: je drei links und rechts oben neben dem Kreis (x relativ zur Mitte, y = wo die Kugel hängt)
    if (handy) oben = Math.max(oben, r.top - 16); // iPhone: direkt unter der Kopfzeile, nicht über Uhr und Knöpfen
    const plan = handy
      ? [[0.02, 0.22], [0.13, 0.11], [0.84, 0.12], [0.95, 0.24], null, null]
      : [[-0.07, 0.24], [0.05, 0.13], [0.17, 0.05], [0.83, 0.05], [0.95, 0.13], [1.07, 0.24]];
    deko.querySelectorAll(".fx-kugel").forEach((k) => {
      const p = plan[+k.dataset.i];
      k.style.display = p ? "" : "none"; if (!p) return;
      const x = r.left + r.width * p[0], y = r.top + r.height * p[1];
      const faden = Math.max(14, y - oben - 26);
      k.style.left = Math.round(Math.max(4, Math.min(innerWidth - 30, x - (handy ? 10 : 13)))) + "px";
      k.style.top = Math.round(oben) + "px";
      k.style.setProperty("--faden", Math.round(faden) + "px");
    });
    const unten = Math.min(innerHeight - (handy ? 90 : 8), r.bottom);
    const baumEl = deko.querySelector(".fx-baum");
    if (baumEl) { const w = handy ? 58 : Math.max(70, Math.min(110, r.width * 0.2)); baumEl.style.width = w + "px";
      baumEl.style.left = Math.round(Math.min(innerWidth - w - 6, r.right - w * 0.2)) + "px"; baumEl.style.top = Math.round(unten - w * 1.5) + "px"; baumEl.style.right = "auto"; baumEl.style.bottom = "auto"; }
    const hase = deko.querySelector(".fx-hase");
    if (hase) { const w = handy ? 58 : 84; hase.style.left = Math.round(Math.max(4, r.left - w * 0.35)) + "px"; hase.style.top = Math.round(unten - w * 0.9) + "px"; hase.style.bottom = "auto"; }
    const eier = deko.querySelector(".fx-eier");
    if (eier) { eier.style.left = Math.round(r.left + r.width / 2) + "px"; eier.style.top = Math.round(unten - (handy ? 26 : 36)) + "px"; eier.style.bottom = "auto";
      eier.style.width = Math.round(Math.min(innerWidth - 8, r.width * (handy ? 1.1 : 1.25))) + "px"; }
    const kb = deko.querySelector(".fx-kuerbisse");
    if (kb) { const kl = Math.max(0, r.left - 50); kb.style.left = Math.round(kl) + "px"; kb.style.width = Math.round(Math.min(innerWidth - kl, r.width + 100)) + "px"; kb.style.right = "auto"; kb.style.top = Math.round(unten - (handy ? 40 : 56)) + "px"; kb.style.bottom = "auto"; }
  }
  window.addEventListener("resize", () => platzieren());
  let scrollPlan = 0; // beim Scrollen (auch in inneren Bereichen) mitwandern
  document.addEventListener("scroll", () => { if (deko && !scrollPlan) scrollPlan = requestAnimationFrame(() => { scrollPlan = 0; platzieren(); }); }, { capture: true, passive: true });
  setInterval(() => { if (deko && !document.hidden) platzieren(); }, 2500);
  function schildZeigen(f) {
    if (!f) return;
    const schon = (() => { try { return sessionStorage.getItem("friday_feiertag_gruss"); } catch { return null; } })();
    const heute = new Date().toDateString() + f;
    if (schon === heute) return;
    try { sessionStorage.setItem("friday_feiertag_gruss", heute); } catch {}
    schild = document.createElement("div");
    schild.id = "fx-gruss";
    schild.textContent = gruss(f, new Date());
    document.body.appendChild(schild);
    setTimeout(() => schild?.classList.add("weg"), 7000);
    setTimeout(() => { schild?.remove(); schild = null; }, 8200);
  }

  // ---------- Teilchen (Canvas) ----------
  const reduziert = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  let cv = null, ctx = null, W = 0, H = 0, dpr = 1, teile = [], funken = [], raketen = [], art = null, laeuft = false, letzt = 0, naechsteRakete = 0;
  function menge() {
    const m = { wenig: 0.55, normal: 1, viel: 1.8 }[LS("friday_feiertag_menge") || "normal"] || 1;
    const handy = W < 700 ? 0.5 : 1;
    const fl = root.classList.contains("perf-fluessig") ? 0.5 : 1;
    return m * handy * fl;
  }
  function groesse() {
    if (!cv) return;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = innerWidth; H = innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  let flockenBild = null;
  function flocke() { // weiche Schneeflocke (einmal gemalt, dann nur noch kopiert)
    if (flockenBild) return flockenBild;
    flockenBild = document.createElement("canvas"); flockenBild.width = flockenBild.height = 32;
    const c = flockenBild.getContext("2d"), g = c.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.35, "rgba(255,255,255,.85)"); g.addColorStop(0.7, "rgba(225,240,255,.25)"); g.addColorStop(1, "rgba(225,240,255,0)");
    c.fillStyle = g; c.fillRect(0, 0, 32, 32); return flockenBild;
  }
  function neuesTeil(oben) {
    const z = Math.random();
    const t = { x: Math.random() * W, y: oben ? -10 - Math.random() * 40 : Math.random() * H, z, ph: Math.random() * 6.28, dreh: Math.random() * 6.28 };
    if (art === "weihnachten") { t.r = 0.9 + z * 2.2; t.v = 16 + z * 38; t.a = 0.4 + z * 0.5; }
    else if (art === "ostern") { t.r = 3 + z * 3; t.v = 16 + z * 24; t.a = 0.55 + z * 0.35; t.f = ["#ffd1e0", "#fff3a8", "#d7f5c4", "#e7d4ff"][Math.floor(Math.random() * 4)]; }
    else if (art === "valentin") { t.r = 4 + z * 5; t.v = 14 + z * 26; t.a = 0.45 + z * 0.4; t.f = Math.random() < 0.6 ? "#ff4d6d" : "#ff9cc0"; }
    else if (art === "halloween") { t.r = 7 + z * 7; t.v = 0; t.a = 0.55 + z * 0.3; t.vx = (Math.random() < 0.5 ? -1 : 1) * (30 + z * 40); t.y = Math.random() * H * 0.45; }
    return t;
  }
  function zielAnzahl() {
    const basis = { weihnachten: 90, ostern: 26, valentin: 22, halloween: 5, silvester: 0 }[art] || 0;
    return Math.round(basis * menge());
  }
  function herz(x, y, r) {
    ctx.beginPath(); ctx.moveTo(x, y + r * 0.35);
    ctx.bezierCurveTo(x, y - r * 0.4, x - r, y - r * 0.4, x - r, y + r * 0.15);
    ctx.bezierCurveTo(x - r, y + r * 0.7, x, y + r * 1.05, x, y + r * 1.3);
    ctx.bezierCurveTo(x, y + r * 1.05, x + r, y + r * 0.7, x + r, y + r * 0.15);
    ctx.bezierCurveTo(x + r, y - r * 0.4, x, y - r * 0.4, x, y + r * 0.35); ctx.fill();
  }
  function fledermaus(x, y, r, schlag) {
    const s = Math.sin(schlag) * 0.6;
    ctx.beginPath(); ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x - r * 0.6, y - r * (0.7 + s), x - r * 1.6, y - r * (0.2 + s));
    ctx.quadraticCurveTo(x - r * 1.1, y + r * 0.1, x - r * 0.9, y + r * 0.35);
    ctx.quadraticCurveTo(x - r * 0.5, y + r * 0.1, x, y + r * 0.45);
    ctx.quadraticCurveTo(x + r * 0.5, y + r * 0.1, x + r * 0.9, y + r * 0.35);
    ctx.quadraticCurveTo(x + r * 1.1, y + r * 0.1, x + r * 1.6, y - r * (0.2 + s));
    ctx.quadraticCurveTo(x + r * 0.6, y - r * (0.7 + s), x, y); ctx.fill();
  }
  // Feuerwerk
  const FW_FARBEN = [[255, 210, 90], [255, 80, 100], [120, 220, 255], [190, 130, 255], [130, 255, 160], [255, 255, 255]];
  function raketeStarten() {
    const zx = W * (0.12 + Math.random() * 0.76);
    raketen.push({ x: zx + (Math.random() - 0.5) * 80, y: H + 6, zx, zy: H * (0.12 + Math.random() * 0.33), v: 0, spur: [] });
  }
  function platzen(r) {
    const c = Math.random() < 0.25 ? null : FW_FARBEN[Math.floor(Math.random() * FW_FARBEN.length)];
    const n = Math.round((W < 700 ? 50 : 90) * (root.classList.contains("perf-fluessig") ? 0.6 : 1));
    const kraft = (W < 700 ? 80 : 120) + Math.random() * 110;
    for (let i = 0; i < n; i++) {
      const w = (i / n) * 6.283 + Math.random() * 0.2, k = kraft * (0.55 + Math.random() * 0.45);
      funken.push({ x: r.x, y: r.y, vx: Math.cos(w) * k, vy: Math.sin(w) * k, t: 0, dauer: 1.3 + Math.random() * 1.0,
        c: c || FW_FARBEN[Math.floor(Math.random() * FW_FARBEN.length)] });
    }
  }
  function raketenTakt() { // Abstand bis zur nächsten Rakete in Sekunden
    const d = new Date(), h = d.getHours(), min = d.getMinutes();
    const mitternacht = (d.getMonth() === 11 && h === 23 && min >= 55) || (d.getMonth() === 0 && h === 0 && min < 20);
    if (mitternacht) return 0.25 + Math.random() * 0.5;
    const m = { wenig: 1.7, normal: 1, viel: 0.5 }[LS("friday_feiertag_menge") || "normal"] || 1;
    return (2.2 + Math.random() * 3.5) * m;
  }
  function schritt(jetzt) {
    if (!laeuft) return;
    requestAnimationFrame(schritt);
    const pause = document.hidden || root.classList.contains("fx-weg") || root.classList.contains("friday-verdeckt") || root.classList.contains("friday-ruhe");
    const fps = root.classList.contains("perf-fluessig") ? 20 : 30;
    if (pause || jetzt - letzt < 1000 / fps - 2) { if (pause) { letzt = jetzt; if (root.classList.contains("fx-weg")) ctx.clearRect(0, 0, W, H); } return; }
    const dt = Math.min(0.1, (jetzt - letzt) / 1000 || 0.033); letzt = jetzt;
    ctx.clearRect(0, 0, W, H);
    const soll = zielAnzahl();
    while (teile.length < soll) teile.push(neuesTeil(teile.length > soll * 0.5 && laeuft));
    if (teile.length > soll) teile.length = soll;
    const zeit = jetzt / 1000;
    for (const t of teile) {
      if (art === "halloween") {
        t.x += t.vx * dt; t.y += Math.sin(zeit * 1.3 + t.ph) * 12 * dt;
        if (t.x < -40 || t.x > W + 40) { Object.assign(t, neuesTeil(false)); t.x = t.vx > 0 ? -30 : W + 30; }
        ctx.fillStyle = "rgba(20,10,30," + t.a + ")"; ctx.shadowColor = "rgba(255,140,40,.35)"; ctx.shadowBlur = 6;
        fledermaus(t.x, t.y, t.r, zeit * 12 + t.ph); ctx.shadowBlur = 0;
        continue;
      }
      t.y += t.v * dt; t.x += Math.sin(zeit * (0.6 + t.z * 0.6) + t.ph) * (8 + t.z * 14) * dt; t.dreh += dt * (0.5 + t.z);
      if (t.y > H + 12) { Object.assign(t, neuesTeil(true)); }
      if (art === "weihnachten") {
        const d = t.r * 2.6; ctx.globalAlpha = t.a;
        ctx.drawImage(flocke(), t.x - d / 2, t.y - d / 2, d, d); ctx.globalAlpha = 1;
      } else if (art === "ostern") {
        ctx.save(); ctx.translate(t.x, t.y); ctx.rotate(t.dreh); ctx.globalAlpha = t.a; ctx.fillStyle = t.f;
        ctx.beginPath(); ctx.ellipse(0, 0, t.r, t.r * 0.55, 0, 0, 6.283); ctx.fill(); ctx.restore();
      } else if (art === "valentin") {
        ctx.save(); ctx.globalAlpha = t.a; ctx.fillStyle = t.f; ctx.translate(t.x, t.y); ctx.rotate(Math.sin(t.dreh) * 0.3);
        herz(0, 0, t.r); ctx.restore();
      }
    }
    if (art === "silvester") {
      naechsteRakete -= dt;
      if (naechsteRakete <= 0 && raketen.length < 6) { raketeStarten(); naechsteRakete = raketenTakt(); }
      ctx.globalCompositeOperation = "lighter";
      for (let i = raketen.length - 1; i >= 0; i--) {
        const r = raketen[i];
        r.v = Math.min(520, r.v + 900 * dt);
        const dx = r.zx - r.x, dy = r.zy - r.y, d = Math.hypot(dx, dy) || 1, s = Math.min(d, r.v * dt);
        r.x += (dx / d) * s; r.y += (dy / d) * s;
        r.spur.push([r.x, r.y]); if (r.spur.length > 10) r.spur.shift();
        for (let j = 0; j < r.spur.length; j++) {
          ctx.fillStyle = "rgba(255,200,120," + ((j / r.spur.length) * 0.7) + ")";
          ctx.beginPath(); ctx.arc(r.spur[j][0], r.spur[j][1], 1.1 + j * 0.12, 0, 6.283); ctx.fill();
        }
        if (d < 6) { platzen(r); raketen.splice(i, 1); }
      }
      for (let i = funken.length - 1; i >= 0; i--) {
        const f = funken[i];
        f.t += dt; if (f.t > f.dauer) { funken.splice(i, 1); continue; }
        f.vx *= 1 - 1.6 * dt; f.vy = f.vy * (1 - 1.6 * dt) + 60 * dt;
        f.x += f.vx * dt; f.y += f.vy * dt;
        const a = 1 - f.t / f.dauer, glimmer = 0.75 + Math.random() * 0.25;
        ctx.fillStyle = "rgba(" + f.c[0] + "," + f.c[1] + "," + f.c[2] + "," + (a * glimmer) + ")";
        ctx.beginPath(); ctx.arc(f.x, f.y, 1.6 + a * 1.6, 0, 6.283); ctx.fill();
        if (a > 0.6) { ctx.fillStyle = "rgba(" + f.c[0] + "," + f.c[1] + "," + f.c[2] + "," + (a * 0.18) + ")"; ctx.beginPath(); ctx.arc(f.x, f.y, 7, 0, 6.283); ctx.fill(); }
      }
      ctx.globalCompositeOperation = "source-over";
    }
  }
  function canvasStarten(f) {
    art = f; teile = []; funken = []; raketen = []; naechsteRakete = 0.6;
    if (!f || reduziert) { cv?.remove(); cv = null; laeuft = false; return; }
    if (!cv) {
      cv = document.createElement("canvas");
      cv.id = "fx-himmel"; cv.setAttribute("aria-hidden", "true");
      ctx = cv.getContext("2d");
      document.body.appendChild(cv);
      groesse();
    }
    if (!laeuft) { laeuft = true; letzt = performance.now(); requestAnimationFrame(schritt); }
  }
  window.addEventListener("resize", groesse);

  // ---------- Nur auf der Startseite (v10.8.1, Kevin: „mach das es nur auf dem Dashboard ist“) ----------
  // Sobald irgendein Fenster offen ist (Weltgeschehen/Globus, Werkstatt, Markt, Einstellungen …), verschwindet der Schmuck.
  // Ausnahme: die eingeklappte Live-Vorschau der Einstellungen (.set-mini), damit man den Schmuck dort ausprobieren kann.
  const FENSTER = ".sheet:not(.hidden):not(.set-mini), #lage:not(.hidden), #call:not(.hidden), .arc-gross, .lz-lightbox, .dok-huelle, #cc-lage:not(.hidden)";
  function fensterOffen() {
    if (root.classList.contains("li-runde")) return true;
    for (const n of document.querySelectorAll(FENSTER)) {
      if (n.id === "menu-pop") continue;
      const st = getComputedStyle(n);
      if (st.display === "none" || st.visibility === "hidden" || +st.opacity === 0) continue;
      const r = n.getBoundingClientRect();
      if (r.width > 40 && r.height > 40) return true;
    }
    return false;
  }
  function pruefeStartseite() {
    const weg = !!jetzt && fensterOffen();
    if (root.classList.contains("fx-weg") !== weg) root.classList.toggle("fx-weg", weg);
  }
  setInterval(pruefeStartseite, 400);
  document.addEventListener("click", () => setTimeout(pruefeStartseite, 40), true);
  document.addEventListener("keyup", () => setTimeout(pruefeStartseite, 40), true);

  // ---------- Start / Wechsel ----------
  let jetzt = undefined;
  function anwenden(mitGruss) {
    const f = aktuell();
    if (f === jetzt) return;
    jetzt = f;
    if (f) root.dataset.feiertag = f; else delete root.dataset.feiertag;
    dekoBauen(f);
    canvasStarten(f);
    if (mitGruss) schildZeigen(f);
  }
  function einstellungVerdrahten() {
    const sel = document.getElementById("set-feiertag"), mg = document.getElementById("set-feiertag-menge"), info = document.getElementById("set-feiertag-info");
    const merke = (k, v) => { try { localStorage.setItem(k, v); } catch {} window.dispatchEvent(new Event("friday-settings")); };
    const infoText = () => {
      if (!info) return;
      const heute = feiertagAm(new Date()), w = gewuenscht();
      info.textContent = w === "aus" ? "Feiertags-Schmuck ist aus." :
        NAMEN[w] ? "Vorschau: " + NAMEN[w] + " (unabhängig vom Datum)." :
          heute ? "Heute aktiv: " + NAMEN[heute] + "." : "Heute ist kein Feiertag – Friday schmückt sich automatisch, wenn es so weit ist.";
    };
    if (sel) {
      sel.value = gewuenscht();
      sel.addEventListener("change", () => { merke("friday_feiertag", sel.value); jetzt = undefined; anwenden(true); infoText(); });
    }
    if (mg) {
      mg.value = LS("friday_feiertag_menge") || "normal";
      mg.addEventListener("change", () => { merke("friday_feiertag_menge", mg.value); });
    }
    infoText();
  }
  function start() {
    anwenden(true);
    einstellungVerdrahten();
    // Um Mitternacht (z. B. Silvester → Neujahr) und nach geänderten Einstellungen vom anderen Gerät neu prüfen.
    setInterval(() => anwenden(false), 60000);
    window.addEventListener("storage", (e) => { if (e.key && e.key.startsWith("friday_feiertag")) { jetzt = undefined; anwenden(false); } });
  }
  window.FridayFeiertag = { aktuell, feiertagAm, ostersonntag, anwenden: () => { jetzt = undefined; anwenden(true); } };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
