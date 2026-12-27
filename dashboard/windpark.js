// F.R.Ai.D.A.Y Windpark-Planer (v12.10.0) – Kevins Video: „Friday, bau mir in Deutschland einen Windpark.“
// Der Server (server/src/windpark.js) rechnet den Plan und schickt die Aktion windpark:<id>. Dieses Modul zeigt ihn
// Schritt für Schritt, passend zu Fridays Ansage (Ereignis „friday-spricht“):
//   bestand    → Globus über Deutschland, Karte „Windräder in Deutschland“
//   flaeche    → Globus über der Nordsee, alle Flächen umrandet, freie Fläche leuchtet orange + Schild
//   vermessung → Nahansicht (eigene Karte aus echten Tiefendaten, schräg von oben), Peil-Linien laufen über die Fläche
//   bohrung    → Bohrpunkte erscheinen, Karte mit Bodenprofil
//   suche      → Zähler läuft, Aufstellungen flackern durch
//   anlagen    → Punkte, dann stehende Windräder mit drehenden Rotoren, Kabel zum Umspannwerk
//   kosten / ertrag → Karten mit Zahlen und Rechenweg
// v15.6.0: „Friday, lass uns einen Windpark bauen“ → Aktion windpark-suche:<id>. Friday schaut erst nach, wo noch was frei ist
// (Nordsee, Ostsee, an Land, US-Ostküste): der Globus fliegt zu jedem Gebiet, die geprüften Felder laufen als Scan durch, jede
// Meldung wird vorgelesen. Danach vergleicht sie die Gebiete und plant im günstigsten (Ablauf wie oben).
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const G = () => window.FridayGlobus;
  const RAD = Math.PI / 180;
  const OR = "#ff8a1f";
  const de = (n, d = 0) => Number(n).toLocaleString("de-DE", { minimumFractionDigits: d, maximumFractionDigits: d });
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const token = () => { try { return localStorage.getItem("friday_token") || ""; } catch { return ""; } };

  let plan = null, schritt = -1, sprechNr = null, stellen = null, timer = 0, sprachZuletzt = 0;
  let L = null; // Globus-Leinwand

  // =================================================================== Ablauf
  const REIHE = ["bestand", "flaeche", "vermessung", "bohrung", "suche", "anlagen", "kosten", "ertrag"];
  async function starte(id) {
    weg();
    try {
      const r = await fetch(`/api/windpark/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${token()}` } });
      if (!r.ok) return;
      plan = await r.json();
    } catch { return; }
    if (!window.FridayLage?.offen?.()) window.FridayLage?.open?.({ stumm: true });
    await einrichten();
    schritt = -1; sprechNr = null; stellen = null; sprachZuletzt = 0;
    zuSchritt(0);
    // Spricht Friday nicht (stumm/kein Ton), läuft der Ablauf selbst weiter.
    clearInterval(timer);
    timer = setInterval(() => {
      if (!plan) return clearInterval(timer);
      if (Date.now() - sprachZuletzt > 7000) { if (schritt < REIHE.length - 1) zuSchritt(schritt + 1); else windradZeigen(); }
    }, 6000);
  }

  function zuSchritt(i) {
    if (!plan || i <= schritt || i >= REIHE.length) return;
    for (let k = schritt + 1; k <= i; k++) betrete(REIHE[k], k === i);
    schritt = i;
  }

  function betrete(art, sichtbar) {
    const p = plan;
    const reg = p.region || { id: "nordsee", name: "Nordsee", mitte: [54.85, 5.6], zoom: 27 };
    if (art === "bestand" && reg.id !== "nordsee") {
      G()?.flug?.([-reg.mitte[1], -reg.mitte[0], 0], (G()?.basis?.() || 200) * reg.zoom * 0.45, 1600);
      leuchten(true);
      karte("bestand", `<div class="wp-k-titel">Windräder im Suchgebiet · ${esc(reg.name)}</div><div class="wp-k-zahl">${de(p.bestand?.gesamt || 0)}</div>
        <div class="wp-k-zeile"><span>${p.land ? "Abstand zu Anlagen" : "Abstand zu Parks"}</span><b>${p.land ? "3 Rotordurchmesser" : "Park + 1 km"}</b></div>
        <div class="wp-k-quelle">${esc(p.bestand?.quelle || "OpenStreetMap")}</div>`, "links");
    } else if (art === "bestand") {
      G()?.flug?.([-10.3, -51.2, 0], (G()?.basis?.() || 200) * 6, 1600);
      leuchten(true);
      karte("bestand", `<div class="wp-k-titel">Windräder in Deutschland</div><div class="wp-k-zahl">${de(p.bestand.gesamt)}</div>
        <div class="wp-k-zeile"><span>an Land</span><b>${de(p.bestand.an_land)}</b></div><div class="wp-k-zeile"><span>auf See</span><b>${de(p.bestand.auf_see)}</b></div>
        <div class="wp-k-quelle">${esc(p.bestand.quelle)}</div>`, "links");
    } else if (art === "flaeche") {
      const [la, lo] = mitte(p.flaeche.poly);
      if (p.freisuche) G()?.flug?.([-reg.mitte[1], -reg.mitte[0], 0], (G()?.basis?.() || 200) * reg.zoom, 1800);
      else G()?.flug?.([-lo + 0.6, -la + 0.25, 0], (G()?.basis?.() || 200) * 34, 1800);
      flaecheZeit = performance.now();
      const fs = p.freisuche;
      if (fs && p.land) karte("flaeche", `<div class="wp-k-titel">Freie Fläche an Land · ${de(fs.zaehl.felder)} Felder</div><div class="wp-k-zahl">${de(p.flaeche.km2)} km²</div>
        <div class="wp-k-zeile"><span><i class="wp-fleck" style="--c:#ffffff"></i>an Windrädern</span><b>${de(fs.zaehl.parks || 0)}</b></div>
        <div class="wp-k-zeile"><span><i class="wp-fleck" style="--c:#ff5a8c"></i>zu nah an Häusern</span><b>${de(fs.zaehl.wohn || 0)}</b></div>
        <div class="wp-k-zeile"><span><i class="wp-fleck" style="--c:#2e9a50"></i>Wald</span><b>${de(fs.zaehl.wald || 0)}</b></div>
        <div class="wp-k-zeile"><span><i class="wp-fleck" style="--c:#4da3ff"></i>Wasser</span><b>${de(fs.zaehl.wasser || 0)}</b></div>
        <div class="wp-k-zeile"><span><i class="wp-fleck" style="--c:#b46cff"></i>Schutzgebiete</span><b>${de(fs.zaehl.schutz || 0)}</b></div>
        <div class="wp-k-zeile"><span><i class="wp-fleck" style="--c:#ff5a5a"></i>zu steil</span><b>${de(fs.zaehl.hang || 0)}</b></div>
        <div class="wp-k-zeile"><span><i class="wp-fleck" style="--c:#3ddc84"></i>frei</span><b>${de(fs.zaehl.frei)}</b></div>
        <div class="wp-k-zeile"><span>Wind · Höhe · Netz</span><b>${de(fs.wind, 1)} m/s · ${de(fs.hoehe || 0)} m · ${de(fs.kueste)} km</b></div>
        <div class="wp-k-quelle">gewählt nach Strompreis (${de(fs.ct, 1)} ct/kWh geschätzt) · ${esc(fs.quellen?.ausschluss)} · Wind: ${esc(fs.quellen?.wind)} · Höhe: ${esc(fs.quellen?.hoehe)}</div>`, "links");
      else if (fs) karte("flaeche", `<div class="wp-k-titel">Freie Fläche gesucht · ${esc(reg.name)} · ${de(fs.zaehl.felder)} Felder</div><div class="wp-k-zahl">${de(p.flaeche.km2)} km²</div>
        <div class="wp-k-zeile"><span><i class="wp-fleck" style="--c:#ffffff"></i>in Windparks</span><b>${de(fs.zaehl.parks)}</b></div>
        <div class="wp-k-zeile"><span><i class="wp-fleck" style="--c:#4da3ff"></i>Schifffahrtswege</span><b>${de(fs.zaehl.schifffahrt)}</b></div>
        <div class="wp-k-zeile"><span><i class="wp-fleck" style="--c:#b46cff"></i>Schutzgebiete</span><b>${de(fs.zaehl.schutz)}</b></div>
        <div class="wp-k-zeile"><span><i class="wp-fleck" style="--c:#ffd23f"></i>Seekabel</span><b>${de(fs.zaehl.kabel)}</b></div>
        <div class="wp-k-zeile"><span><i class="wp-fleck" style="--c:#ff5a5a"></i>zu flach / zu tief</span><b>${de((fs.zaehl.flach || 0) + (fs.zaehl.tief || 0))}</b></div>
        <div class="wp-k-zeile"><span><i class="wp-fleck" style="--c:#3ddc84"></i>frei</span><b>${de(fs.zaehl.frei)}</b></div>
        <div class="wp-k-zeile"><span>Wind · Tiefe · Netz</span><b>${de(fs.wind, 1)} m/s · ${de(fs.tiefe)} m · ${de(fs.kueste)} km</b></div>
        <div class="wp-k-quelle">${fs.rechtecke ? `${de(fs.rechtecke)} freie Rechtecke verglichen, ` : ""}gewählt nach Strompreis (${de(fs.ct, 1)} ct/kWh geschätzt) · ${esc(fs.quellen?.ausschluss)} · Wind: ${esc(fs.quellen?.wind)} · Tiefe: ${esc(fs.quellen?.tiefe || fs.quellen?.hoehe)}</div>`, "links");
      else karte("flaeche", `<div class="wp-k-titel">Freie Fläche</div><div class="wp-k-zahl">${esc(p.gebiet)}</div>
        <div class="wp-k-zeile"><span>Fläche</span><b>${de(p.flaeche.km2)} km²</b></div><div class="wp-k-zeile"><span>vorgesehen</span><b>${de(p.mwFlaeche)} MW</b></div>
        <div class="wp-k-zeile"><span>Stand</span><b>noch ohne Zuschlag</b></div><div class="wp-k-quelle">Flächenentwicklungsplan (BSH)</div>`, "links");
    } else if (art === "vermessung") {
      nahAuf();
      if (p.land) karte("vermessung", `<div class="wp-k-titel">Vermessung per Drohne (Lidar)</div><div class="wp-k-zahl">${de(p.vermessung.anzahl)} Bahnen</div>
        <div class="wp-k-zeile"><span>geflogen</span><b>${de(p.vermessung.km)} km</b></div><div class="wp-k-zeile"><span>Gelände</span><b>${de(p.spanne[0])}–${de(p.spanne[1])} m ü. NN</b></div>
        <div class="wp-k-zeile"><span>Bahnabstand</span><b>${de(p.vermessung.faecher)} m</b></div>
        <div class="wp-k-quelle">Geländehöhen echt aus AWS Terrain Tiles (SRTM/Copernicus), Laserscanner 150 m Streifen</div>`, "links");
      else karte("vermessung", `<div class="wp-k-titel">Vermessung per Schiff</div><div class="wp-k-zahl">${de(p.vermessung.anzahl)} Linien</div>
        <div class="wp-k-zeile"><span>gefahren</span><b>${de(p.vermessung.km)} km</b></div><div class="wp-k-zeile"><span>Wassertiefe</span><b>~${p.vermessung.tiefe} m</b></div>
        <div class="wp-k-zeile"><span>Linienabstand</span><b>${de(p.vermessung.faecher)} m</b></div>
        <div class="wp-k-quelle">Fächerlot: Streifen ≈ 3,5 × Tiefe, 20 % Überlappung</div>`, "links");
    } else if (art === "bohrung") {
      nahAuf();
      bodenKarte();
    } else if (art === "suche") {
      nahAuf();
      karte("suche", `<div class="wp-k-titel">Aufstellungen</div><div class="wp-k-zahl" id="wp-zaehler">0</div>
        <div class="wp-k-zeile"><span>passen auf die Fläche</span><b>${de(p.suche.passend)}</b></div>
        <div class="wp-k-zeile"><span>mit Windjahr bewertet</span><b>${p.suche.bewertet}</b></div>
        <div class="wp-k-quelle">${esc(p.wind.quelle)}</div>`, "rechts");
      zaehlen($("wp-zaehler"), p.suche.gerechnet, 3200);
    } else if (art === "anlagen") {
      nahAuf();
      karte("anlagen", `<div class="wp-k-titel">Beste Aufstellung</div><div class="wp-k-zahl">${p.anzahl} Anlagen</div>
        <div class="wp-k-zeile"><span>Leistung</span><b>${de(p.mw)} MW</b></div>
        <div class="wp-k-zeile"><span>je Anlage</span><b>${p.anlage.mw} MW · Rotor ${p.anlage.rotor} m</b></div>
        <div class="wp-k-zeile"><span>Abstand Reihe / Reihen</span><b>${de(p.suche.abstandReihe)} / ${de(p.suche.abstandReihen)} m</b></div>
        ${p.suche.minAbstand ? `<div class="wp-k-zeile"><span>kleinster Abstand</span><b>${de(p.suche.minAbstand)} m = ${de(p.suche.minAbstandD, 1)} D · keine berührt sich</b></div>` : ""}
        <div class="wp-k-zeile"><span>${p.land ? "Fundamente auf" : "Wassertiefe"}</span><b>${de(p.spanne[0])}–${de(p.spanne[1])} m</b></div>
        <div class="wp-k-zeile"><span>Windschatten-Verlust</span><b>${de(p.ertrag.nachlauf * 100, 1)} %</b></div>
        <div class="wp-k-zeile"><span>Kabel im Park</span><b>${de(p.kabel.km)} km</b></div>
        <div class="wp-k-quelle">Wind im Mittel ${de(p.wind.mittel, 1)} m/s in ${p.anlage.nabe} m · Nachlauf nach Jensen</div>`, "links");
    } else if (art === "kosten") {
      const t = p.kosten.teile, ges = p.kosten.gesamt;
      const mrd = ges >= 1000;
      const zeile = (n, v) => `<div class="wp-bar"><span>${n}</span><i style="--w:${(v / ges * 100).toFixed(1)}%"></i><b>${mrd ? `${de(v / 1000, 2)} Mrd €` : `${de(v, 1)} Mio €`}</b></div>`;
      karte("kosten", `<div class="wp-k-titel">Kosten</div><div class="wp-k-zahl">${mrd ? `${de(ges / 1000, 1)} Mrd €` : `${de(ges)} Mio €`}</div>
        ${zeile("Anlagen", t.anlagen)}${zeile("Fundamente", t.fundamente)}${zeile("Installation", t.installation)}${zeile("Planung, Versicherung", t.planung)}${zeile("Umspannwerk", t.umspannwerk)}${zeile(p.land ? "Kabel + Netzanschluss" : "Kabel im Park", t.kabel)}
        <div class="wp-k-zeile"><span>pro Anlage</span><b>${de(p.kosten.jeAnlage)} Mio €</b></div>
        <div class="wp-k-zeile gross"><span>Strompreis</span><b>${de(p.kosten.ct, 1)} ct/kWh</b></div>
        <div class="wp-k-quelle">(Investition × Annuität ${de(p.kosten.wacc * 100)} %/${p.kosten.jahre} J. + Betrieb ${de(p.kosten.betrieb)} Mio €/J.) ÷ Jahresertrag</div>`, "rechts");
    } else if (art === "ertrag") {
      karte("ertrag", `<div class="wp-k-titel">Strom im Jahr</div><div class="wp-k-zahl">${p.ertrag.twh >= 1 ? `${de(p.ertrag.twh, 1)} TWh` : `${de(p.ertrag.twh * 1000)} GWh`}</div>
        <div class="wp-k-zeile"><span>Haushalte</span><b>${p.haushalte >= 1e6 ? `${de(p.haushalte / 1e6, 1)} Mio` : de(Math.round(p.haushalte / 100) * 100)}</b></div>
        <div class="wp-k-zeile"><span>Auslastung</span><b>${de(p.ertrag.auslastung * 100)} %</b></div>
        <div class="wp-k-quelle">3.500 kWh je Haushalt · nach Windschatten, Verfügbarkeit, Leitungsverlusten</div>`, "links");
    }
    void sichtbar;
    zeichneBald();
  }

  // Zur Ansage passend weiterschalten
  addEventListener("friday-spricht", (e) => {
    if (!plan) return;
    const d = e.detail || {};
    if (sprechNr == null) {
      const t = String(d.text || "");
      const st = (plan.schritte || []).map((s) => t.indexOf(s.start));
      if (st.filter((x) => x >= 0).length < 3) return; // nicht unsere Ansage
      sprechNr = d.nr; stellen = st;
    } else if (d.nr !== sprechNr) return;
    sprachZuletzt = Date.now();
    const s = Number(d.stelle) || 0;
    let ziel = 0;
    stellen.forEach((x, i) => { if (x >= 0 && x <= s + 2) ziel = i; });
    if (d.ende) ziel = REIHE.length - 1;
    zuSchritt(ziel);
    if (d.ende) windradZeigen();
  });

  // v15.8.0: Nach dem Park baut Friday eine Anlage aus genau diesem Park Teil für Teil auf (Fenster „Windrad“)
  let windradGezeigt = null;
  async function windradZeigen() {
    if (!plan || windradGezeigt === plan.id) return;
    const id = windradGezeigt = plan.id;
    await pause(2500);
    while (window.Friday?.sprichtGerade?.()) await pause(300);
    if (!plan || plan.id !== id) return;
    try {
      const r = await fetch(`/api/windrad/fuer/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${token()}` } });
      if (!r.ok) return;
      const j = await r.json();
      if (!plan || plan.id !== id || !window.FridayWindrad) return;
      await window.FridayWindrad.starte(j.id);
      if (stimmeAn()) window.Friday.say(j.text);
    } catch { /* ohne Windrad weiter */ }
  }

  addEventListener("friday-aktionen", (e) => {
    const acts = (e.detail?.actions || []).filter((x) => typeof x === "string");
    const su = acts.find((x) => x.startsWith("windpark-suche:"));
    if (su) { starteSuche(su.slice(15)); return; }
    const so = acts.find((x) => x.startsWith("anlage-suche:")); // v15.8.0: Solarpark – gleicher Suchlauf, andere Daten
    if (so) { starteSuche(so.slice(13), "solar"); return; }
    const a = acts.find((x) => x.startsWith("windpark:"));
    if (a) { starte(a.slice(9)); return; }
    if ((plan || suchlauf) && acts.some((x) => /^(fokus:|welttour|land:|steckbrief:|orte:)/.test(x))) weg();
  });

  // Deutschland leuchtet weiß (ohne das Länder-Fenster zu öffnen, das die Karten verdecken würde)
  function leuchten(an, id = plan?.region?.landId || "276") { if (!an) { document.querySelectorAll("#lage-map .land.gp-wp").forEach((x) => x.classList.remove("gp-wp")); return; } document.querySelectorAll(`#lage-map .land[data-id="${id}"]`).forEach((x) => x.classList.toggle("gp-wp", an)); }

  function weg() {
    suchlauf = null; document.querySelector(".wp-such-schild")?.remove();
    plan = null; schritt = -1; clearInterval(timer); leuchten(false);
    nahZu();
    document.querySelectorAll(".wp-karte").forEach((k) => k.remove());
    zeichneBald();
  }

  const mitte = (poly) => [poly.reduce((s, p) => s + p[0], 0) / poly.length, poly.reduce((s, p) => s + p[1], 0) / poly.length];

  // =================================================================== Karten (HUD)
  function karte(id, html, seite = "links") {
    const wrap = document.querySelector("#lage .lage-map-wrap");
    let k = document.querySelector(`.wp-karte[data-k="${id}"]`);
    if (html == null) { k?.classList.add("weg"); setTimeout(() => k?.remove(), 400); return; }
    if (!wrap) return;
    // Handy: immer nur die neueste Karte (unten), sonst ist die Karte zugedeckt
    if (matchMedia("(max-width: 760px)").matches) wrap.querySelectorAll(".wp-karte").forEach((x) => { if (x.dataset.k !== id) x.remove(); });
    // Je Seite nur eine Karte: die neue ersetzt die alte
    wrap.querySelectorAll(`.wp-karte.${seite}`).forEach((x) => { if (x.dataset.k !== id) { x.classList.add("weg"); setTimeout(() => x.remove(), 400); } });
    if (!k) { k = document.createElement("div"); k.className = `wp-karte ${seite}`; k.dataset.k = id; wrap.append(k); }
    k.innerHTML = html;
  }
  function zaehlen(el, ziel, ms) {
    if (!el) return;
    const t0 = performance.now();
    const lauf = (t) => {
      const f = Math.min(1, (t - t0) / ms);
      el.textContent = de(Math.round(ziel * (1 - (1 - f) ** 2)));
      if (f < 1 && plan) requestAnimationFrame(lauf);
    };
    requestAnimationFrame(lauf);
  }
  function bodenKarte() {
    const p = plan, b = p.bohrungen[0];
    if (!b) return;
    const tief = p.bohrTiefe || 80;
    const H = 230, skala = (H - 56) / (b.wasser + tief);
    const y = (m) => 34 + m * skala;
    const wasserY = y(b.wasser);
    const schichten = b.schichten.map((s) => `<rect x="40" y="${(wasserY + s.von * skala).toFixed(1)}" width="120" height="${((s.bis - s.von) * skala).toFixed(1)}" fill="${s.farbe}"/>
      <text x="166" y="${(wasserY + (s.von + s.bis) / 2 * skala + 3).toFixed(1)}">${esc(s.name)}</text>`).join("");
    karte("boden", `<div class="wp-k-titel">Bodenprofil · ${p.bohrungen.length} Bohrungen bis ${tief} m</div>
      <svg class="wp-profil" viewBox="0 0 300 ${H}">
        <defs><linearGradient id="wp-w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4fb0e8"/><stop offset="1" stop-color="#1b5fae"/></linearGradient></defs>
        <rect x="40" y="34" width="120" height="${(wasserY - 34).toFixed(1)}" fill="url(#wp-w)"/>
        ${schichten}
        <path d="M70 30 h60 l-8 8 h-44 z" fill="#d8262e"/><rect x="92" y="18" width="18" height="12" fill="#eee"/><path d="M100 6 v12" stroke="#d8262e" stroke-width="2"/>
        <line class="wp-bohrer" x1="100" y1="38" x2="100" y2="${y(b.wasser + tief).toFixed(1)}" stroke="#111" stroke-width="2" stroke-dasharray="4 3"/>
        <text class="wp-tief" x="8" y="${(wasserY + 4).toFixed(1)}">${p.land ? `+${b.gelaende ?? 0} m` : `−${b.wasser} m`}</text>
        <text class="wp-tief" x="8" y="${(y(b.wasser + tief) + 4).toFixed(1)}">${p.land ? `${(b.gelaende ?? 0) - tief} m` : `−${b.wasser + tief} m`}</text>
      </svg><div class="wp-k-quelle">${p.land ? "Geländehöhe echt aus AWS Terrain Tiles · Schichtfolge Norddeutsches Tiefland (Eiszeit)" : "Wassertiefe aus GEBCO/ETOPO · typische Schichtfolge des Meeresbodens"}</div>`, "rechts");
  }

  // =================================================================== Globus-Ebene (Flächen + Bestand)
  async function einrichten() {
    if (L) return true;
    try { await G()?.bereit?.(); } catch { /* weiter */ }
    if (!window.FridayLeinwand || !G()) return false;
    L = window.FridayLeinwand.erstelle("lage-windparkcanvas", 6);
    if (!L) return false;
    L.onResize = zeichneBald;
    G().onRedraw(zeichneBald);
    return true;
  }
  let raf = 0, flaecheZeit = 0;
  const FARBE = { frei: "rgba(61,220,132,.20)", parks: "rgba(255,255,255,.42)", schifffahrt: "rgba(77,163,255,.55)", schutz: "rgba(180,108,255,.40)", kabel: "rgba(255,210,63,.6)", flach: "rgba(255,90,90,.45)", tief: "rgba(255,90,90,.45)", hang: "rgba(255,90,90,.45)", wohn: "rgba(255,90,140,.5)", wald: "rgba(46,154,80,.5)", wasser: "rgba(77,163,255,.45)" };
  const NORDSEE_RASTER = { la0: 53.8, la1: 56.0, lo0: 3.3, lo1: 8.0, dLat: 0.03, dLon: 0.05 };
  function zeichneBald() { if (!raf) raf = requestAnimationFrame(() => { raf = 0; zeichneGlobus(); }); }
  const out = [0, 0];
  function zeichneGlobus() {
    if (!L) return;
    const { ctx, canvas, dpr } = L;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!plan && suchlauf) return zeichneSuchlauf();
    if (!plan || schritt < 1 || nah) return;
    const p = L.projektor();
    if (!p) return;
    const pfad = (poly) => { ctx.beginPath(); let ok = false; poly.forEach(([la, lo], i) => { if (p(la, lo, out)) { ok = true; i ? ctx.lineTo(out[0], out[1]) : ctx.moveTo(out[0], out[1]); } }); ctx.closePath(); return ok; };
    // v13.0.0: geprüfte Felder der freien Suche (erscheinen von West nach Ost, wie ein Scan)
    const fs = plan.freisuche;
    if (fs && fs.zellen) zellenZeichnen(p, fs.zellen, fs.raster || NORDSEE_RASTER, flaecheZeit);
    for (const f of plan.andere) {
      if (fs && f.stand === "frei") continue;
      if (!pfad(f.poly)) continue;
      ctx.fillStyle = f.stand === "frei" ? "rgba(255,138,31,.10)" : "rgba(255,255,255,.08)"; ctx.fill();
      ctx.strokeStyle = f.stand === "frei" ? "rgba(255,138,31,.6)" : "rgba(255,255,255,.45)"; ctx.lineWidth = 1 * dpr; ctx.setLineDash([4 * dpr, 3 * dpr]); ctx.stroke(); ctx.setLineDash([]);
    }
    for (const b of plan.betrieb) if (p(b.lat, b.lon, out)) { ctx.beginPath(); ctx.arc(out[0], out[1], 2.4 * dpr, 0, 7); ctx.fillStyle = "rgba(255,255,255,.85)"; ctx.fill(); }
    if (pfad(plan.flaeche.poly)) {
      const puls = 0.5 + 0.5 * Math.sin(performance.now() / 380);
      ctx.fillStyle = `rgba(255,138,31,${0.22 + 0.12 * puls})`; ctx.fill();
      ctx.shadowColor = OR; ctx.shadowBlur = 12 * dpr;
      ctx.strokeStyle = OR; ctx.lineWidth = 2.2 * dpr; ctx.stroke(); ctx.shadowBlur = 0;
      const [la, lo] = mitte(plan.flaeche.poly);
      if (p(la, lo, out)) {
        ctx.font = `700 ${13 * dpr}px system-ui, sans-serif`; ctx.textAlign = "center"; ctx.fillStyle = "#fff";
        ctx.fillText(/^(N|O)-\d/.test(plan.gebiet) || !plan.freisuche ? plan.gebiet : "freies Feld", out[0], out[1] - 14 * dpr);
      }
      if (plan && !nah) requestAnimationFrame(zeichneBald);
    }
  }

  // Geprüfte Felder eines Gebiets, laufen von West nach Ost wie ein Scan (t0 = Start des Scans)
  function zellenZeichnen(p, zellen, r, t0) {
    const { ctx, dpr } = L;
    const scan = t0 ? Math.min(1, (performance.now() - t0) / 2600) : 1;
    const lonMax = r.lo0 + scan * (r.lo1 - r.lo0), hl = r.dLat * 0.45, ho = r.dLon * 0.45;
    let farbe = "";
    for (const [la, lo, grund] of zellen) {
      if (lo > lonMax) continue;
      if (!p(la - hl, lo - ho, out)) continue;
      const ax = out[0], ay = out[1];
      if (!p(la + hl, lo + ho, out)) continue;
      const f = FARBE[grund] || FARBE.frei;
      if (f !== farbe) { ctx.fillStyle = farbe = f; }
      ctx.fillRect(Math.min(ax, out[0]), Math.min(ay, out[1]), Math.abs(out[0] - ax) + 0.6, Math.abs(out[1] - ay) + 0.6);
    }
    if (scan < 1 && p((r.la0 + r.la1) / 2, lonMax, out)) { ctx.fillStyle = "rgba(255,138,31,.85)"; ctx.fillRect(out[0] - 1 * dpr, out[1] - 260 * dpr, 2 * dpr, 520 * dpr); }
    return scan < 1;
  }

  // =================================================================== Suchlauf: „Ich schaue mal, wo noch was frei ist“ (v15.6.0)
  let suchlauf = null; // { id, gesehen, warte: [], gebiete: [{ region, zellen, raster, t0, frei, poly }], gewaehlt, fertig }
  async function starteSuche(id, art = "wind") {
    weg();
    window.FridayAnlagen?.weg?.();
    if (!window.FridayLage?.offen?.()) window.FridayLage?.open?.({ stumm: true });
    await einrichten();
    const s = suchlauf = { id, art, gesehen: 0, warte: [], gebiete: [], gewaehlt: null, fertig: false, aktiv: null };
    const pfad = art === "solar" ? "/api/anlagenplaner/suche/" : "/api/windpark/suche/";
    G()?.flug?.([-10.3, -51.2, 0], (G()?.basis?.() || 200) * 2.2, 1600);
    schild("Friday sucht freie Flächen …");
    const holen = async () => {
      if (suchlauf !== s) return;
      try {
        const r = await fetch(`${pfad}${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${token()}` } });
        if (r.status === 404) { s.fertig = true; return; }
        if (r.ok) {
          const j = await r.json();
          for (const m of (j.meldungen || []).slice(s.gesehen)) s.warte.push(m);
          s.gesehen = (j.meldungen || []).length;
          if (j.status === "fertig") s.fertig = true;
        }
      } catch { /* nochmal */ }
      if (!s.fertig) setTimeout(holen, 1500);
    };
    holen();
    abarbeiten(s);
  }
  const pause = (ms) => new Promise((r) => setTimeout(r, ms));
  const stimmeAn = () => !!document.getElementById("voice-toggle")?.checked && !!window.Friday?.say;
  async function sagen(s, text) {
    if (!text) return;
    const t0 = Date.now();
    while (suchlauf === s && window.Friday?.sprichtGerade?.()) await pause(250);
    if (suchlauf !== s) return;
    if (stimmeAn()) { try { await window.Friday.say(text); } catch { /* weiter */ } }
    const rest = Math.max(stimmeAn() ? 1500 : 3500, text.length * (stimmeAn() ? 45 : 55)) - (Date.now() - t0); // nie schneller als lesbar
    if (rest > 0) await pause(rest);
  }
  // Meldungen der Reihe nach: Bild zuerst, dann vorlesen – so passt das Bild immer zum Gesagten
  async function abarbeiten(s) {
    await pause(700); // „Okay Boss …“ zuerst ausreden lassen
    while (suchlauf === s) {
      const m = s.warte.shift();
      if (!m) { if (s.fertig && !s.warte.length) break; await pause(300); continue; }
      const d = m.daten || {};
      if (m.art === "gebiet_start") {
        const R = d.region;
        s.aktiv = { region: R, zellen: [], raster: R.raster, t0: 0 };
        s.gebiete.push(s.aktiv);
        leuchten(false); leuchten(true, R.landId);
        G()?.flug?.([-R.mitte[1], -R.mitte[0], 0], (G()?.basis?.() || 200) * R.zoom, 1800);
        schild(`Prüfe ${R.name} …`);
        // v16.1.0: die nächste Gegend schon vorladen, dann ist sie beim Hinfliegen gleich scharf
        const naechste = s.warte.find((x) => x.art === "gebiet_start")?.daten?.region;
        if (naechste) setTimeout(() => G()?.vorladen?.([-naechste.mitte[1], -naechste.mitte[0], 0], (G()?.basis?.() || 200) * naechste.zoom), 1900);
        karte("such-" + R.id, `<div class="wp-k-titel">${esc(R.name)} · ${esc(R.staat)}</div><div class="wp-k-zahl">prüfe …</div>
          <div class="wp-k-quelle">${s.art === "solar" ? "Acker und Wiesen, Häuser, Wald, Wasser, Schutzgebiete, Hangneigung, Solarparks, Umspannwerke (OpenStreetMap) · Sonnenjahr Stunde für Stunde (Open-Meteo)" : "Windparks, Schifffahrt, Schutzgebiete, Kabel, Häuser, Wald, Tiefe/Höhe, Wind – aus öffentlichen Daten"}</div>`, "links");
        await pause(1900);
      } else if (m.art === "gebiet") {
        const g = s.aktiv && s.aktiv.region.id === d.region?.id ? s.aktiv : (s.gebiete.push({ region: d.region }), s.gebiete[s.gebiete.length - 1]);
        g.zellen = d.zellen || []; g.raster = d.raster || d.region?.raster || NORDSEE_RASTER; g.t0 = performance.now(); g.frei = d.frei; g.poly = d.poly; g.ct = d.ct;
        const z = d.zaehl || {};
        const land = d.region?.typ === "land", solar = d.region?.art === "solar";
        const zeilen = !z.felder ? "" : solar
          ? `<div class="wp-k-zeile"><span>Sonne im Jahr</span><b>${de(d.sonne || 0)} kWh/m²</b></div>
             <div class="wp-k-zeile"><span><i class="wp-fleck" style="--c:#ffffff"></i>belegt / Solarparks</span><b>${de(z.parks || 0)} · ${de(d.bestand || 0)} Parks</b></div>
             <div class="wp-k-zeile"><span><i class="wp-fleck" style="--c:#ff5a8c"></i>Häuser + 150 m</span><b>${de(z.wohn || 0)}</b></div>
             <div class="wp-k-zeile"><span><i class="wp-fleck" style="--c:#2e9a50"></i>Wald / <i class="wp-fleck" style="--c:#4da3ff"></i>Wasser</span><b>${de((z.wald || 0) + (z.wasser || 0))}</b></div>
             <div class="wp-k-zeile"><span><i class="wp-fleck" style="--c:#b46cff"></i>Schutzgebiete</span><b>${de(z.schutz || 0)}</b></div>
             <div class="wp-k-zeile"><span><i class="wp-fleck" style="--c:#ff5a5a"></i>steil / Nordhang</span><b>${de(z.hang || 0)}</b></div>`
          : land
          ? `<div class="wp-k-zeile"><span><i class="wp-fleck" style="--c:#ffffff"></i>an Windrädern</span><b>${de(z.parks || 0)}</b></div>
             <div class="wp-k-zeile"><span><i class="wp-fleck" style="--c:#ff5a8c"></i>zu nah an Häusern</span><b>${de(z.wohn || 0)}</b></div>
             <div class="wp-k-zeile"><span><i class="wp-fleck" style="--c:#2e9a50"></i>Wald / <i class="wp-fleck" style="--c:#4da3ff"></i>Wasser</span><b>${de((z.wald || 0) + (z.wasser || 0))}</b></div>
             <div class="wp-k-zeile"><span><i class="wp-fleck" style="--c:#b46cff"></i>Schutzgebiete</span><b>${de(z.schutz || 0)}</b></div>`
          : `<div class="wp-k-zeile"><span><i class="wp-fleck" style="--c:#ffffff"></i>in Windparks</span><b>${de(z.parks || 0)}</b></div>
             <div class="wp-k-zeile"><span><i class="wp-fleck" style="--c:#4da3ff"></i>Schifffahrtswege</span><b>${de(z.schifffahrt || 0)}</b></div>
             <div class="wp-k-zeile"><span><i class="wp-fleck" style="--c:#b46cff"></i>Schutzgebiete</span><b>${de(z.schutz || 0)}</b></div>
             <div class="wp-k-zeile"><span><i class="wp-fleck" style="--c:#ff5a5a"></i>zu flach / zu tief</span><b>${de((z.flach || 0) + (z.tief || 0))}</b></div>`;
        karte("such-" + d.region.id, `<div class="wp-k-titel">${esc(d.region.name)} · ${de(z.felder || 0)} ${solar ? "Hektar" : "Felder"}</div>
          <div class="wp-k-zahl">${d.frei ? `${de(z.frei || 0)}${solar ? " ha" : ""} frei` : "nichts frei"}</div>${zeilen}
          ${d.ct != null && d.frei ? `<div class="wp-k-zeile gross"><span>Strom ab</span><b>${de(d.ct, 1)} ct/kWh</b></div>` : ""}`, "links");
        schild(d.frei ? `${d.region.name}: noch was frei` : `${d.region.name}: voll`);
        zeichneBald();
        await sagen(s, m.text);
      } else if (m.art === "vergleich") {
        s.gewaehlt = d.gewaehlt || null;
        leuchten(false);
        s.gebiete.forEach((g) => karte("such-" + g.region.id, null));
        const freie = (d.regionen || []);
        // Alle Gebiete auf einmal zeigen: über den Atlantik, wenn die USA dabei sind
        const usa = s.gebiete.some((g) => (g.region?.id === "usa" || g.region?.staat === "USA") && g.frei);
        if (usa) G()?.flug?.([30, -47, 0], (G()?.basis?.() || 200) * 1.3, 2000);
        else G()?.flug?.([-9.5, -54.6, 0], (G()?.basis?.() || 200) * 9, 2000);
        karte("vergleich", `<div class="wp-k-titel">Noch frei</div>
          ${freie.map((f) => `<div class="wp-k-zeile${f.region.id === s.gewaehlt ? " gross" : ""}"><span>${f.region.id === s.gewaehlt ? "★ " : ""}${esc(f.region.name)}</span><b>${de(f.ct, 1)} ct/kWh</b></div>`).join("")}
          <div class="wp-k-quelle">${s.art === "solar" ? "Strompreis über 30 Jahre – Module, Gestell, Wechselrichter, Pacht, echtes Sonnenjahr" : "Strompreis über 25 Jahre (See) bzw. 20 Jahre (Land) – Investition, Betrieb, Windjahr"}</div>`, "rechts");
        schild(s.gewaehlt ? `Gewählt: ${freie.find((f) => f.region.id === s.gewaehlt)?.region.name || ""}` : "Nichts frei");
        zeichneBald();
        await sagen(s, m.text);
      } else if (m.art === "plan") {
        const text = m.text;
        document.querySelector(".wp-such-schild")?.remove();
        if (s.art === "solar") {
          weg();
          await window.FridayAnlagen?.starte?.(d.plan);
          if (stimmeAn()) { while (window.Friday?.sprichtGerade?.()) await pause(250); try { window.Friday.say(text); } catch { /* egal */ } }
          return;
        }
        await starte(d.plan);
        if (plan && stimmeAn()) { while (window.Friday?.sprichtGerade?.()) await pause(250); try { window.Friday.say(text); } catch { /* egal */ } }
        return;
      }
    }
  }
  function schild(text) {
    const wrap = document.querySelector("#lage .lage-map-wrap");
    if (!wrap) return;
    let el = wrap.querySelector(".wp-such-schild");
    if (!el) { el = document.createElement("div"); el.className = "wp-such-schild"; wrap.append(el); }
    el.textContent = text;
  }
  function zeichneSuchlauf() {
    const s = suchlauf, p = L.projektor();
    if (!s || !p) return;
    const { ctx, dpr } = L;
    let weiter = false;
    for (const g of s.gebiete) if (g.zellen?.length) weiter = zellenZeichnen(p, g.zellen, g.raster || NORDSEE_RASTER, g.t0) || weiter;
    // Suchgebiet umranden (an Land ist es klein auf dem Globus)
    if (s.aktiv?.raster && !s.gewaehlt) {
      const r = s.aktiv.raster; ctx.beginPath(); let ok = true;
      [[r.la0, r.lo0], [r.la0, r.lo1], [r.la1, r.lo1], [r.la1, r.lo0]].forEach(([la, lo], i) => { if (!p(la, lo, out)) ok = false; else i ? ctx.lineTo(out[0], out[1]) : ctx.moveTo(out[0], out[1]); });
      if (ok) { ctx.closePath(); ctx.strokeStyle = `rgba(255,138,31,${0.55 + 0.35 * Math.sin(performance.now() / 300)})`; ctx.lineWidth = 2 * dpr; ctx.shadowColor = OR; ctx.shadowBlur = 10 * dpr; ctx.stroke(); ctx.shadowBlur = 0; weiter = true; }
    }
    // Freie Felder leuchten orange, das gewählte stärker
    const puls = 0.5 + 0.5 * Math.sin(performance.now() / 380);
    for (const g of s.gebiete) {
      if (!g.poly || !g.frei) continue;
      ctx.beginPath(); let ok = false;
      g.poly.forEach(([la, lo], i) => { if (p(la, lo, out)) { ok = true; i ? ctx.lineTo(out[0], out[1]) : ctx.moveTo(out[0], out[1]); } });
      ctx.closePath();
      if (!ok) continue;
      const gew = s.gewaehlt === g.region.id;
      ctx.fillStyle = `rgba(255,138,31,${(gew ? 0.3 : 0.16) + 0.12 * puls})`; ctx.fill();
      ctx.shadowColor = OR; ctx.shadowBlur = (gew ? 16 : 8) * dpr; ctx.strokeStyle = OR; ctx.lineWidth = (gew ? 2.6 : 1.6) * dpr; ctx.stroke(); ctx.shadowBlur = 0;
      if (gew) {
        const [la, lo] = mitte(g.poly);
        if (p(la, lo, out)) { ctx.font = `700 ${12 * dpr}px system-ui, sans-serif`; ctx.textAlign = "center"; ctx.fillStyle = "#fff"; ctx.fillText(`★ ${g.region.name} · ${de(g.ct, 1)} ct`, out[0], out[1] - 12 * dpr); }
      }
      weiter = true;
    }
    if (weiter) requestAnimationFrame(zeichneBald);
  }

  // =================================================================== Nahansicht (schräg von oben, eigene Karte)
  let nah = null; // { el, canvas, ctx, boden, bodenCtx, start, bbox, ... }
  function nahAuf() {
    if (nah) return;
    const wrap = document.querySelector("#lage .lage-map-wrap");
    if (!wrap) return;
    const el = document.createElement("div");
    el.id = "wp-nah"; el.className = "wp-nah";
    el.innerHTML = `<canvas></canvas><button type="button" class="wp-x" title="Windpark schließen">✕</button><div class="wp-name"></div>`;
    wrap.append(el);
    el.querySelector(".wp-x").addEventListener("click", () => weg());
    el.querySelector(".wp-name").textContent = `Windpark ${plan.freisuche && !/^N-\d/.test(plan.gebiet) ? "" : plan.gebiet + " · "}${plan.region?.name || "Nordsee"}${plan.land ? " · an Land" : ""}`;
    const canvas = el.querySelector("canvas");
    // Ausschnitt: Fläche + Rand, in Web-Mercator
    const poly = plan.flaeche.poly;
    const merc = ([la, lo]) => [(lo + 180) / 360, (1 - Math.log(Math.tan(la * RAD) + 1 / Math.cos(la * RAD)) / Math.PI) / 2];
    const pts = poly.map(merc);
    let x0 = Math.min(...pts.map((q) => q[0])), x1 = Math.max(...pts.map((q) => q[0])), y0 = Math.min(...pts.map((q) => q[1])), y1 = Math.max(...pts.map((q) => q[1]));
    const rx = (x1 - x0) * 1.1, ry = (y1 - y0) * 1.6;
    x0 -= rx; x1 += rx; y0 -= ry; y1 += ry;
    const BW = 2400, BH = Math.round(BW * (y1 - y0) / (x1 - x0));
    const boden = document.createElement("canvas"); boden.width = BW; boden.height = BH;
    const basis = document.createElement("canvas"); basis.width = BW; basis.height = BH;
    nah = { el, canvas, ctx: canvas.getContext("2d"), boden, bodenCtx: boden.getContext("2d"), basis, merc, x0, x1, y0, y1, BW, BH, start: performance.now(), schrittZeit: {} };
    nah.zuBoden = ([la, lo]) => { const [mx, my] = merc([la, lo]); return [(mx - x0) / (x1 - x0) * BW, (my - y0) / (y1 - y0) * BH]; };
    { const q = poly.map(nah.zuBoden), us = q.map((a) => a[0] / BW), vs = q.map((a) => a[1] / BH);
      nah.park = { cu: (Math.min(...us) + Math.max(...us)) / 2, cv: (Math.min(...vs) + Math.max(...vs)) / 2, bu: Math.max(...us) - Math.min(...us) }; }
    meeresgrund();
    requestAnimationFrame(() => el.classList.add("an"));
    nahLauf();
    zeichneBald();
  }
  function nahZu() {
    if (!nah) return;
    const el = nah.el; nah = null;
    el.classList.remove("an");
    setTimeout(() => el.remove(), 500);
  }

  // Meeresgrund aus echten Tiefendaten (Terrarium-Kacheln), Farben wie auf dem Globus
  function meeresgrund() {
    const n0 = nah, g = n0.basis.getContext("2d");
    g.fillStyle = plan?.land ? "#3d5a32" : "#123f86"; g.fillRect(0, 0, n0.BW, n0.BH);
    const land = !!plan?.land;
    const z = Math.max(8, Math.min(12, Math.round(Math.log2(n0.BW / ((n0.x1 - n0.x0) * 256)))));
    const n = 2 ** z;
    const tx0 = Math.floor(n0.x0 * n), tx1 = Math.floor(n0.x1 * n), ty0 = Math.floor(n0.y0 * n), ty1 = Math.floor(n0.y1 * n);
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
      const img = new Image(); img.crossOrigin = "anonymous";
      img.onload = () => {
        if (nah !== n0) return;
        const c = faerben(img, z, ty, land);
        const dx = (tx / n - n0.x0) / (n0.x1 - n0.x0) * n0.BW, dy = (ty / n - n0.y0) / (n0.y1 - n0.y0) * n0.BH;
        const s = n0.BW / ((n0.x1 - n0.x0) * n);
        g.drawImage(c || img, dx, dy, s + 0.6, s + 0.6);
      };
      img.src = `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${tx}/${ty}.png`;
    }
  }
  function faerben(img, z, ty, land = false) {
    try {
      const c = document.createElement("canvas"); c.width = c.height = 256;
      const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, 256, 256), p = d.data, h = new Float32Array(65536);
      for (let i = 0, j = 0; i < 65536; i++, j += 4) h[i] = p[j] * 256 + p[j + 1] + p[j + 2] / 256 - 32768;
      const lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * (ty + 0.5) / 2 ** z))) / RAD;
      const m = 40075016 * Math.cos(lat * RAD) / (256 * 2 ** z), ueber = land ? 6 : 60; // Meeresboden stark überhöht: Sandrippen sichtbar; an Land Hügel leicht überhöht
      for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
        const i = y * 256 + x, j = i * 4;
        const dx = (h[y * 256 + Math.min(255, x + 1)] - h[y * 256 + Math.max(0, x - 1)]) / (2 * m) * ueber;
        const dy = (h[Math.min(255, y + 1) * 256 + x] - h[Math.max(0, y - 1) * 256 + x]) / (2 * m) * ueber;
        const licht = Math.max(0, (0.5 * dx + 0.5 * dy + 0.707) / Math.hypot(dx, dy, 1));
        const t = Math.max(0, -h[i]);
        const f = Math.max(0, Math.min(1, (t - 15) / 45)); // 15 m hell → 60 m dunkel
        const r = 40 - 24 * f, gg = 120 - 58 * f, b = 215 - 60 * f, k = 0.7 + 0.6 * (licht - 0.5);
        if (land && h[i] > 0.5) { // Gelände: tief grün → höher bräunlich, mit Schummerung
          const e = Math.max(0, Math.min(1, h[i] / 120)), k2 = 0.55 + 0.75 * (licht - 0.5) + 0.25;
          p[j] = (70 + 80 * e) * k2; p[j + 1] = (120 + 10 * e) * k2; p[j + 2] = (60 + 20 * e) * k2;
        } else if (h[i] > 0) { p[j] = 120; p[j + 1] = 130; p[j + 2] = 90; } else { p[j] = r * k; p[j + 1] = gg * k; p[j + 2] = b * k; }
        p[j + 3] = 255;
      }
      g.putImageData(d, 0, 0);
      return c;
    } catch { return null; }
  }

  function nahLauf() {
    if (!nah) return;
    nahZeichnen();
    requestAnimationFrame(nahLauf);
  }
  function seit(art) {
    if (!nah) return 0;
    const i = REIHE.indexOf(art);
    if (schritt < i) return -1;
    if (!nah.schrittZeit[art]) nah.schrittZeit[art] = performance.now();
    return (performance.now() - nah.schrittZeit[art]) / 1000;
  }

  function nahZeichnen() {
    const n = nah, p = plan;
    if (!n || !p) return;
    const jetzt = performance.now(), t = (jetzt - n.start) / 1000;
    const b = n.bodenCtx;
    b.drawImage(n.basis, 0, 0);
    // Fläche
    const poly = p.flaeche.poly.map(n.zuBoden);
    b.beginPath(); poly.forEach(([x, y], i) => (i ? b.lineTo(x, y) : b.moveTo(x, y))); b.closePath();
    b.fillStyle = "rgba(255,138,31,.10)"; b.fill();
    b.save(); b.shadowColor = OR; b.shadowBlur = 18; b.strokeStyle = OR; b.lineWidth = 5; b.stroke(); b.restore();
    // Vermessungslinien laufen von West nach Ost
    const tv = seit("vermessung");
    if (tv >= 0) {
      const anteil = Math.min(1, tv / 4.5), L2 = p.vermessung.linien, nz = Math.floor(L2.length * anteil);
      b.strokeStyle = "rgba(170,235,255,.55)"; b.lineWidth = 1.2;
      b.beginPath();
      for (let i = 0; i < nz; i++) { const [a, c] = L2[i]; const A = n.zuBoden(a), C = n.zuBoden(c); b.moveTo(A[0], A[1]); b.lineTo(C[0], C[1]); }
      b.stroke();
      if (anteil < 1 && L2[nz]) { // Schiff
        const [a, c] = L2[nz], A = n.zuBoden(a), C = n.zuBoden(c), f = (tv * 3) % 1;
        const x = A[0] + (C[0] - A[0]) * f, y = A[1] + (C[1] - A[1]) * f;
        b.fillStyle = "#fff"; b.beginPath(); b.arc(x, y, 6, 0, 7); b.fill();
        b.strokeStyle = "rgba(255,255,255,.4)"; b.beginPath(); b.arc(x, y, 14 + 6 * Math.sin(t * 6), 0, 7); b.stroke();
      }
    }
    // Bohrpunkte
    const tb = seit("bohrung");
    if (tb >= 0 && seit("anlagen") < 1.5) p.bohrungen.forEach((q, i) => {
      const f = Math.min(1, Math.max(0, tb * 8 - i * 0.6));
      if (f <= 0) return;
      const [x, y] = n.zuBoden([q.lat, q.lon]);
      b.beginPath(); b.arc(x, y, 9 * f, 0, 7); b.fillStyle = "rgba(255,255,255,.18)"; b.fill();
      b.lineWidth = 3; b.strokeStyle = "#fff"; b.stroke();
      b.beginPath(); b.arc(x, y, 3, 0, 7); b.fillStyle = OR; b.fill();
    });
    // Suche: Aufstellungen flackern
    const ts = seit("suche"), ta = seit("anlagen");
    if (ts >= 0 && ta < 0) {
      const w = (Math.floor(ts * 7) * 37) % 180 * RAD, c = Math.cos(w), s = Math.sin(w);
      const [cx, cy] = n.zuBoden(mitte(p.flaeche.poly)), abst = 26 + (Math.floor(ts * 7) % 5) * 6;
      b.fillStyle = "rgba(255,255,255,.6)";
      for (let u = -30; u <= 30; u++) for (let v = -20; v <= 20; v++) {
        const x = cx + (u * abst) * c - (v * abst * 1.3) * s, y = cy + (u * abst) * s + (v * abst * 1.3) * c;
        if (punktInnen([x, y], poly)) { b.beginPath(); b.arc(x, y, 2.4, 0, 7); b.fill(); }
      }
    }
    // Kabel + Umspannwerk
    const anl = p.anlagen.map((q) => n.zuBoden([q.lat, q.lon]));
    const um = n.zuBoden(p.umspann);
    if (ta >= 0) {
      const f = Math.min(1, ta / 2.5);
      b.strokeStyle = "rgba(90,220,255,.55)"; b.lineWidth = 1.6; b.beginPath();
      p.kabel.kanten.forEach(([i, j], k) => { if (k / p.kabel.kanten.length > f) return; const A = i < 0 ? um : anl[i], B = j < 0 ? um : anl[j]; b.moveTo(A[0], A[1]); b.lineTo(B[0], B[1]); });
      b.stroke();
      b.fillStyle = "#ffd23a"; b.fillRect(um[0] - 9, um[1] - 9, 18, 18);
      // Rotorkreise: zeigen, dass sich keine Anlage mit einer anderen berührt
      if (ta < 6) {
        const lat = p.anlagen[0]?.lat || 54, pxProM = n.BW / ((n.x1 - n.x0) * 40075016 * Math.cos(lat * RAD));
        const rr = (p.anlage.rotor / 2) * pxProM, a2 = Math.max(0, Math.min(1, ta / 0.6)) * Math.max(0, Math.min(1, (6 - ta) / 1.5));
        b.strokeStyle = `rgba(255,138,31,${0.85 * a2})`; b.lineWidth = 1.6;
        for (const [x, y] of anl) { b.beginPath(); b.arc(x, y, rr, 0, 7); b.stroke(); }
      }
    }
    // Boden schräg auf den Bildschirm (Streifen-Perspektive)
    const cv = n.canvas, r = cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
    const W = Math.max(2, Math.round(r.width * dpr)), H = Math.max(2, Math.round(r.height * dpr));
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const ctx = n.ctx;
    const hg = ctx.createLinearGradient(0, 0, 0, H); hg.addColorStop(0, "#020611"); hg.addColorStop(1, "#071a3a");
    ctx.fillStyle = hg; ctx.fillRect(0, 0, W, H);
    // Kamera neigt sich beim Öffnen von 0° (von oben) auf 52°
    const neig = Math.min(1, t / 2.2), theta = (52 * (neig * neig * (3 - 2 * neig))) * RAD;
    const proj = perspektive(W, H, n.BW, n.BH, theta, n.park);
    const streifen = 220;
    for (let i = 0; i < streifen; i++) {
      const v0 = i / streifen, v1 = (i + 1) / streifen;
      const a = proj(0, v0), c = proj(1, v0), d = proj(0, v1);
      if (!a || !d || d[1] < -40 || a[1] > H + 40) continue;
      const sy = v0 * n.BH, sh = n.BH / streifen;
      // Streifen als Trapez ≈ Rechteck mit Breite oben
      ctx.drawImage(n.boden, 0, sy, n.BW, sh + 0.8, a[0], a[1], c[0] - a[0], d[1] - a[1] + 0.8);
    }
    // Nebel zum Horizont
    const fog = ctx.createLinearGradient(0, 0, 0, H * 0.55); fog.addColorStop(0, "rgba(2,8,20,.92)"); fog.addColorStop(1, "rgba(2,8,20,0)");
    ctx.fillStyle = fog; ctx.fillRect(0, 0, W, H * 0.55);
    // Windräder stehend
    if (ta >= 0) {
      const liste = anl.map(([x, y], i) => ({ i, x, y })).sort((A, B) => A.y - B.y);
      for (const { i, x, y } of liste) {
        const f = Math.min(1, Math.max(0, ta * 3 - (i % 40) * 0.05));
        const q = proj(x / n.BW, y / n.BH);
        if (!q || f <= 0) continue;
        const s = q[2] * 0.045; // Höhe des Windrads im Verhältnis zur Breite der Fläche auf dem Bildschirm
        if (ta < 1.2) { ctx.beginPath(); ctx.arc(q[0], q[1], Math.max(1.5, s * 0.09), 0, 7); ctx.fillStyle = "#fff"; ctx.fill(); continue; }
        windrad(ctx, q[0], q[1], s * Math.min(1, (ta - 1.2) * 1.6), t * 1.6 + i * 0.7);
      }
    }
  }
  function punktInnen([x, y], P) {
    let a = false;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      const [xi, yi] = P[i], [xj, yj] = P[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) a = !a;
    }
    return a;
  }
  // Bodenebene (u, v ∈ 0..1, v = 0 hinten/Norden) → Bildschirm [x, y, Maßstab]. Kamera schaut schräg auf die Mitte der Fläche,
  // die Fläche füllt etwa 62 % der Breite.
  function perspektive(W, H, BW, BH, theta, park) {
    const asp = BH / BW, cam = 1.6;
    const hoch = H > W * 1.2; // Handy hochkant: Fläche breiter, Horizont höher
    const zoom = 1 / Math.max(0.05, park.bu), S = hoch ? W * 0.8 : Math.min(W * 0.62, H * 1.05);
    return (u, v) => {
      const gx = (u - park.cu) * zoom, gy = (v - park.cv) * asp * zoom;
      const tiefe = cam - gy * Math.sin(theta);
      if (tiefe <= 0.25) return null;
      const k = cam / tiefe;
      return [W / 2 + gx * S * k, H * (hoch ? 0.4 : 0.55) + gy * Math.cos(theta) * S * k, k * S];
    };
  }
  function windrad(ctx, x, y, h, w) {
    ctx.save();
    ctx.strokeStyle = "rgba(240,246,255,.95)"; ctx.lineCap = "round";
    ctx.lineWidth = Math.max(1, h * 0.045);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - h); ctx.stroke();
    ctx.fillStyle = "#ffd23a"; ctx.fillRect(x - h * 0.05, y - h * 0.08, h * 0.1, h * 0.08); // Übergangsstück
    ctx.lineWidth = Math.max(0.8, h * 0.03);
    for (let k = 0; k < 3; k++) {
      const a = w + k * 2.094;
      ctx.beginPath(); ctx.moveTo(x, y - h); ctx.lineTo(x + Math.cos(a) * h * 0.55, y - h + Math.sin(a) * h * 0.55); ctx.stroke();
    }
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(x, y - h, Math.max(1, h * 0.04), 0, 7); ctx.fill();
    ctx.restore();
  }

  // Globus zu → alles weg
  const lage = $("lage");
  if (lage && window.MutationObserver) new MutationObserver(() => { if (plan && lage.classList.contains("hidden")) weg(); }).observe(lage, { attributes: true, attributeFilter: ["class"] });

  window.FridayWindpark = { starte, weg, schritt: (i) => zuSchritt(i), zustand: () => ({ schritt, art: REIHE[schritt], plan: plan?.id }) };
})();
