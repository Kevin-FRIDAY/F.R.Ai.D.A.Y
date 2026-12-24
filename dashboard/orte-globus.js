// F.R.Ai.D.A.Y Orte-Liste auf dem Globus (v11.7.0) – Kevin: „Zeig mir die größten US-Militärbasen“ → Friday hat
// nur geredet, nichts gezeigt. Jetzt kommt vom Server (server/src/orteliste.js) die Aktion
//   orte:<lat>|<lon>|<name>|<fundId>;<lat>|<lon>|<name>|<fundId>;…
// Dieses Modul öffnet den Globus, setzt für jeden Ort eine nummerierte Markierung mit Namen und fliegt zum Ort,
// über den Friday gerade spricht (Ereignis „friday-spricht“ aus app.js say()). Die Info-Fenster je Ort macht
// wikifund.js (Aktionen wikifund:<id>), ebenfalls passend zur Ansage. Markierung antippen → hinfliegen + Info-Fenster.
// Weg sind die Markierungen, wenn der Globus zugeht oder ein anderer Globus-Befehl kommt.
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const G = () => window.FridayGlobus;
  const FARBE = "#ff8a1f";
  const ZOOM = 7;

  let orte = [];          // { lat, lon, name, fundId }
  let aktiv = -1;         // Index des Orts, über den Friday gerade spricht
  let plan = null;        // { nr, stellen: [] }
  let L = null;
  const out = [0, 0];

  const offen = () => Boolean($("lage") && !$("lage").classList.contains("hidden"));

  async function einrichten() {
    if (L) return true;
    try { await G()?.bereit?.(); } catch { /* Globus lädt weiter */ }
    if (!window.FridayLeinwand || !G()) return false;
    L = window.FridayLeinwand.erstelle("lage-ortecanvas", 6);
    if (!L) return false;
    L.onResize = zeichneBald;
    G().onRedraw(zeichneBald);
    window.FridayLeinwand.registriere({ kandidat: tippen });
    return true;
  }

  let raf = 0;
  function zeichneBald() { if (!raf) raf = requestAnimationFrame(() => { raf = 0; zeichne(); }); }
  function zeichne() {
    if (!L) return;
    const { ctx, canvas, dpr } = L;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!orte.length || !offen()) return;
    const p = L.projektor();
    if (!p) return;
    ctx.font = `600 ${12 * dpr}px system-ui, -apple-system, sans-serif`;
    ctx.textBaseline = "middle";
    orte.forEach((o, i) => {
      o.sicht = p(o.lat, o.lon, out);
      if (!o.sicht) return;
      o.x = out[0]; o.y = out[1];
      const an = i === aktiv;
      const r = (an ? 11 : 8) * dpr;
      // Leuchtring + Kreis mit Nummer
      ctx.beginPath(); ctx.arc(o.x, o.y, r + 4 * dpr, 0, 7);
      ctx.strokeStyle = an ? "rgba(255,138,31,.85)" : "rgba(255,138,31,.35)"; ctx.lineWidth = 2 * dpr; ctx.stroke();
      ctx.beginPath(); ctx.arc(o.x, o.y, r, 0, 7);
      ctx.fillStyle = an ? FARBE : "rgba(20,12,4,.85)"; ctx.fill();
      ctx.strokeStyle = FARBE; ctx.lineWidth = 1.5 * dpr; ctx.stroke();
      ctx.fillStyle = an ? "#140c04" : "#ffd2a6"; ctx.textAlign = "center";
      ctx.fillText(String(i + 1), o.x, o.y + 0.5 * dpr);
      // Name daneben, mit dunklem Schild
      const name = o.name.length > 34 ? `${o.name.slice(0, 33)}…` : o.name;
      const w = ctx.measureText(name).width;
      const lx = o.x + r + 7 * dpr, ly = o.y;
      ctx.fillStyle = "rgba(10,6,2,.78)";
      ctx.fillRect(lx - 4 * dpr, ly - 10 * dpr, w + 8 * dpr, 20 * dpr);
      ctx.fillStyle = an ? "#ffb36b" : "#ffe3c7"; ctx.textAlign = "left";
      ctx.fillText(name, lx, ly);
    });
  }

  function tippen(cx, cy, rad) {
    if (!L || !orte.length || !offen()) return null;
    const b = L.canvas.getBoundingClientRect();
    const k = L.dpr;
    let best = null;
    orte.forEach((o, i) => {
      if (!o.sicht) return;
      const dx = (cx - b.left) * k - o.x, dy = (cy - b.top) * k - o.y, d2 = dx * dx + dy * dy;
      const grenze = (rad + 10) * k;
      if (d2 <= grenze * grenze && (!best || d2 < best.d2)) best = { d2: d2 / (k * k), nimm: () => fliegeZu(i) };
    });
    return best;
  }

  // Handy: Die Info-Fenster liegen unten → den Ort ins obere Drittel rücken (Globus etwas weiter nach Süden drehen).
  function ziellat(lat) {
    if (!matchMedia("(max-width: 760px)").matches) return lat;
    const svg = $("lage-map"), basis = G()?.basis?.();
    if (!svg || !basis) return lat;
    const r = svg.getBoundingClientRect();
    const slice = /slice/.test(svg.getAttribute("preserveAspectRatio") || "");
    const s = (slice ? Math.max : Math.min)(r.width / 960, r.height / 500);
    const radius = basis * ZOOM * s; // Globus-Radius in CSS-Pixeln
    if (!radius) return lat;
    const grad = (Math.asin(Math.min(0.9, (0.22 * r.height) / radius)) * 180) / Math.PI;
    return Math.max(-89, lat - grad);
  }

  function fliegeZu(i) {
    const o = orte[i];
    if (!o) return;
    aktiv = i;
    G()?.zu?.(o.lon, ziellat(o.lat), ZOOM);
    // Passendes Info-Fenster nach vorne (nochmal kurz danach, falls wikifund.js gerade noch Fenster auflegt).
    if (o.fundId) { window.FridayWikifund?.vorne?.(o.fundId); setTimeout(() => { if (aktiv === i && orte[i] === o) window.FridayWikifund?.vorne?.(o.fundId); }, 1500); }
    zeichneBald();
  }

  // Die Info-Fenster (wikifund.js) sind solange Begleiter: schmal rechts, der Globus bleibt offen (fenster.js).
  const begleiter = (an) => { const w = $("wikifund"); if (w) { if (an) w.dataset.begleiter = "1"; else delete w.dataset.begleiter; } };

  function weg() {
    orte = []; aktiv = -1; plan = null;
    // Die Info-Fenster gehören zu den Orten: mit weg (sonst bleiben sie als Begleiter beim nächsten Befehl stehen).
    if ($("wikifund")?.dataset.begleiter) window.FridayWikifund?.close?.();
    begleiter(false);
    zeichneBald();
  }

  async function zeige(roh) {
    const liste = String(roh).split(";").map((x) => {
      const [lat, lon, name, fundId] = x.split("|");
      return { lat: Number(lat), lon: Number(lon), name: decodeURIComponent(name || ""), fundId: fundId || "" };
    }).filter((o) => Number.isFinite(o.lat) && Number.isFinite(o.lon) && o.name);
    if (!liste.length) return;
    begleiter(true);
    const warZu = !offen();
    if (warZu) window.FridayLage?.open?.({ stumm: true });
    try { if (window.FridayWelttour?.aktiv?.()) window.FridayWelttour.stopp(true); } catch { /* egal */ }
    orte = liste; aktiv = -1;
    plan = { nr: null, stellen: null };
    if (!(await einrichten())) return;
    setTimeout(() => { if (orte === liste) fliegeZu(0); }, warZu ? 900 : 50); // frisch geöffnet: Globus erst aufbauen lassen
  }

  // Wo im gesprochenen Text fängt jeder Ort an? (Name, sonst sein längstes Wort)
  function stellen(text) {
    const t = String(text || "").toLowerCase();
    let ab = 0;
    return orte.map((o) => {
      const kandidaten = [o.name, ...o.name.split(/[\s,()-]+/).filter((w) => w.length >= 5).sort((a, b) => b.length - a.length)];
      for (const k of kandidaten) {
        const i = t.indexOf(k.toLowerCase(), ab);
        if (i >= 0) { ab = i + 1; return i; }
      }
      return -1;
    });
  }

  addEventListener("friday-spricht", (e) => {
    if (!plan || !orte.length) return;
    const d = e.detail || {};
    if (plan.nr == null) { plan.nr = d.nr; plan.stellen = stellen(d.text); }
    else if (d.nr !== plan.nr) { plan = null; return; } // neue Ansage: Markierungen bleiben, kein Mitfliegen mehr
    const stelle = Number(d.stelle) || 0;
    let ziel = 0;
    plan.stellen.forEach((s, i) => { if (s >= 0 && s <= stelle) ziel = i; });
    if (ziel !== aktiv) fliegeZu(ziel);
    if (d.ende) plan = null;
  });

  addEventListener("friday-aktionen", (e) => {
    const acts = (e.detail?.actions || []).filter((x) => typeof x === "string");
    const o = acts.find((a) => a.startsWith("orte:"));
    if (o) { zeige(o.slice(5)); return; }
    // Anderer Globus-Befehl (Ort, Land, Ebene, Welt-Runde) → alte Markierungen weg.
    if (orte.length && acts.some((a) => /^(fokus:|welttour|weltgeschehen$|land:|steckbrief:)/.test(a))) weg();
  });

  // Globus zu → Markierungen weg (beim nächsten Öffnen sauber).
  const lage = $("lage");
  if (lage && window.MutationObserver) new MutationObserver(() => { if (!offen() && orte.length) weg(); }).observe(lage, { attributes: true, attributeFilter: ["class"] });

  window.FridayOrte = { zeige, weg, zustand: () => ({ orte: orte.map((x) => x.name), aktiv }) };
})();
