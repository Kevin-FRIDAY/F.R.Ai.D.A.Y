// F.R.Ai.D.A.Y Webseiten-Vergleich (v8.2.0): „Öffne sushiforyou.de und Lieferando Sushiforyou und vergleiche die Preise“
// → Fenster mit Seite gegen Seite, Ergebnis-Ring (wer ist im Schnitt teurer), Kennzahlen, Auffälligkeiten,
// Infos der Seiten nebeneinander und allen Angeboten mit Preisbalken. Unten lässt sich ein neuer Vergleich starten.
// Daten: GET /api/webvergleich/:id, POST /api/webvergleich { seiten: [...] }.
(() => {
  "use strict";
  const F = window.Friday || {};
  const api = F.api;
  if (!api) return;
  const esc = F.escapeHtml || ((s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])));
  const euro = (n) => (n == null || !Number.isFinite(n) ? "–" : `${n.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`);
  const pz = (n) => `${n > 0 ? "+" : n < 0 ? "−" : "±"}${Math.abs(n).toLocaleString("de-DE", { maximumFractionDigits: 1 })} %`;
  const sicher = (u) => (/^https?:\/\//i.test(String(u || "")) ? String(u) : "");
  const kurzUrl = (u) => String(u || "").replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
  const INFO = [["lieferkosten", "Lieferkosten", euro, "🛵"], ["mindestbestellwert", "Mindestbestellwert", euro, "🧾"], ["lieferzeit", "Lieferzeit", null, "⏱"], ["telefon", "Telefon", null, "☎"], ["adresse", "Adresse", null, "📍"], ["ort", "Ort", null, "📍"], ["oeffnungszeiten", "Öffnungszeiten", null, "🕘"], ["bewertung", "Bewertung", null, "★"]];
  const ICON = { telefon: "☎", adresse: "📍", mindestbestellwert: "🧾", lieferkosten: "🛵", oeffnungszeiten: "🕘" };

  const css = document.createElement("style");
  css.textContent = `
  #webvergleich { --wv: var(--cyan, #ff8a1e); --wv-rot: #ff5d6c; --wv-gruen: #4dffa6; }
  #webvergleich .wv-box { width: min(1160px, 100%); max-height: 92vh; overflow-y: auto; padding: 0; position: relative;
    background: radial-gradient(120% 60% at 50% -10%, color-mix(in srgb, var(--wv) 16%, transparent), transparent 60%), linear-gradient(180deg, rgba(14,10,6,.94), rgba(6,5,4,.96));
    border: 1px solid color-mix(in srgb, var(--wv) 38%, transparent); border-radius: 22px;
    box-shadow: 0 30px 80px rgba(0,0,0,.6), 0 0 0 1px rgba(255,255,255,.03) inset, 0 0 60px color-mix(in srgb, var(--wv) 14%, transparent); }
  #webvergleich .wv-innen { padding: clamp(16px, 2.6vw, 30px); }
  #webvergleich .wv-kopf { display: flex; align-items: flex-start; gap: 14px; }
  #webvergleich .wv-titel { flex: 1; min-width: 0; }
  #webvergleich .wv-ober { font: 600 10.5px var(--font, ui-monospace, monospace); letter-spacing: .28em; color: var(--wv); opacity: .85; }
  #webvergleich .wv-name { margin-top: 6px; font: 700 clamp(22px, 3vw, 32px)/1.05 var(--font-head, var(--font, ui-monospace, monospace)); color: #fff; letter-spacing: .02em; }
  #webvergleich .wv-zeit { margin-top: 6px; font-size: 12px; color: var(--muted, #a99a8a); }
  #webvergleich .wv-x { width: 38px; height: 38px; border-radius: 50%; border: 1px solid rgba(255,255,255,.14); background: rgba(255,255,255,.04); color: #fff; font-size: 16px; cursor: pointer; flex: none; transition: background .2s, border-color .2s; }
  #webvergleich .wv-x:hover { background: color-mix(in srgb, var(--wv) 22%, transparent); border-color: var(--wv); }

  /* Seite gegen Seite */
  #webvergleich .wv-duell { display: grid; grid-template-columns: 1fr auto 1fr; gap: 14px; align-items: stretch; margin: 22px 0 18px; }
  #webvergleich .wv-seite { position: relative; display: flex; gap: 12px; align-items: center; padding: 14px 16px; border-radius: 16px; min-width: 0;
    background: linear-gradient(160deg, rgba(255,255,255,.055), rgba(255,255,255,.015)); border: 1px solid rgba(255,255,255,.09); }
  #webvergleich .wv-seite.b { flex-direction: row-reverse; text-align: right; }
  #webvergleich .wv-seite.kaputt { border-color: color-mix(in srgb, var(--wv-rot) 55%, transparent); background: linear-gradient(160deg, rgba(255,93,108,.09), rgba(255,93,108,.02)); }
  #webvergleich .wv-logo { width: 46px; height: 46px; border-radius: 14px; flex: none; display: grid; place-items: center; font: 800 19px var(--font-head, var(--font, monospace)); color: #160c03;
    background: linear-gradient(145deg, #fff3e0, var(--wv) 70%); box-shadow: 0 0 22px color-mix(in srgb, var(--wv) 45%, transparent); }
  #webvergleich .wv-seite.b .wv-logo { background: linear-gradient(145deg, #ffffff, #c9c2ba 70%); box-shadow: 0 0 18px rgba(255,255,255,.18); }
  #webvergleich .wv-seite .t { min-width: 0; }
  #webvergleich .wv-seite b { display: block; font: 700 16px var(--font-head, var(--font, monospace)); color: #fff; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  #webvergleich .wv-seite a { display: inline-block; max-width: 100%; margin-top: 3px; font-size: 12px; color: var(--muted, #b8a998); text-decoration: none; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  #webvergleich .wv-seite a:hover { color: #fff; }
  #webvergleich .wv-chip { display: inline-flex; align-items: center; gap: 5px; margin-top: 7px; padding: 3px 9px; border-radius: 999px; font: 600 10.5px var(--font, monospace); letter-spacing: .06em;
    background: rgba(77,255,166,.1); color: var(--wv-gruen); border: 1px solid rgba(77,255,166,.25); }
  #webvergleich .wv-chip.rot { background: rgba(255,93,108,.1); color: #ff9aa3; border-color: rgba(255,93,108,.3); }
  #webvergleich .wv-chip.gelb { background: rgba(255,207,107,.1); color: #ffd98a; border-color: rgba(255,207,107,.3); }
  #webvergleich .wv-vs { align-self: center; width: 52px; height: 52px; border-radius: 50%; display: grid; place-items: center; font: 800 13px var(--font, monospace); letter-spacing: .1em; color: var(--wv);
    border: 1px solid color-mix(in srgb, var(--wv) 55%, transparent); background: radial-gradient(circle, color-mix(in srgb, var(--wv) 18%, transparent), transparent 70%); box-shadow: 0 0 26px color-mix(in srgb, var(--wv) 30%, transparent); }

  /* Ergebnis */
  #webvergleich .wv-ergebnis { display: grid; grid-template-columns: 190px 1fr; gap: 22px; align-items: center; padding: 18px 20px; border-radius: 18px;
    background: linear-gradient(120deg, color-mix(in srgb, var(--wv) 9%, transparent), rgba(255,255,255,.02)); border: 1px solid color-mix(in srgb, var(--wv) 22%, transparent); }
  #webvergleich .wv-ring { --p: 0; --f: var(--wv); position: relative; width: 150px; height: 150px; margin: 0 auto; border-radius: 50%;
    background: conic-gradient(var(--f) calc(var(--p) * 1%), rgba(255,255,255,.07) 0); display: grid; place-items: center;
    box-shadow: 0 0 34px color-mix(in srgb, var(--f) 30%, transparent); }
  #webvergleich .wv-ring::before { content: ""; position: absolute; inset: 10px; border-radius: 50%; background: radial-gradient(circle at 50% 35%, #1c140c, #090705); box-shadow: inset 0 0 18px rgba(0,0,0,.7); }
  #webvergleich .wv-ring > div { position: relative; text-align: center; }
  #webvergleich .wv-ring b { display: block; font: 800 27px/1 var(--font-head, var(--font, monospace)); color: #fff; }
  #webvergleich .wv-ring small { display: block; margin: 6px auto 0; font: 600 9.5px var(--font, monospace); letter-spacing: .14em; color: var(--muted, #a99); text-transform: uppercase; max-width: 108px; }
  #webvergleich .wv-urteil { font: 700 clamp(17px, 2.1vw, 21px)/1.3 var(--font-head, var(--font, monospace)); color: #fff; }
  #webvergleich .wv-urteil em { font-style: normal; color: var(--f, var(--wv)); }
  #webvergleich .wv-ansage { margin-top: 10px; font-size: 13.5px; line-height: 1.6; color: #e9dccd; }
  #webvergleich .wv-ansage summary { cursor: pointer; list-style: none; color: var(--wv); font: 600 11px var(--font, monospace); letter-spacing: .1em; margin-top: 8px; }
  #webvergleich .wv-ansage summary::-webkit-details-marker { display: none; }
  #webvergleich .wv-ansage .q { position: relative; padding-left: 14px; border-left: 2px solid color-mix(in srgb, var(--wv) 60%, transparent); }

  /* Kennzahlen */
  #webvergleich .wv-zahlen { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; margin: 16px 0; }
  #webvergleich .wv-zahl { position: relative; overflow: hidden; padding: 14px 15px 13px; border-radius: 15px; background: linear-gradient(170deg, rgba(255,255,255,.05), rgba(255,255,255,.012)); border: 1px solid rgba(255,255,255,.08); }
  #webvergleich .wv-zahl::after { content: ""; position: absolute; left: 0; right: 0; bottom: 0; height: 2px; background: linear-gradient(90deg, transparent, var(--z, var(--wv)), transparent); opacity: .8; }
  #webvergleich .wv-zahl small { display: block; font: 600 9.5px var(--font, monospace); letter-spacing: .16em; color: var(--muted, #a99); text-transform: uppercase; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  #webvergleich .wv-zahl b { display: block; margin-top: 7px; font: 800 26px/1 var(--font-head, var(--font, monospace)); color: #fff; }

  /* Abschnitte */
  #webvergleich .wv-abschnitt { margin-top: 18px; }
  #webvergleich .wv-ueber { display: flex; align-items: center; gap: 10px; margin: 0 0 10px; font: 700 11px var(--font, monospace); letter-spacing: .22em; color: var(--muted, #b0a191); }
  #webvergleich .wv-ueber::after { content: ""; flex: 1; height: 1px; background: linear-gradient(90deg, rgba(255,255,255,.14), transparent); }
  #webvergleich .wv-ueber.rot { color: #ff9aa3; }
  #webvergleich .wv-auff { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 10px; }
  #webvergleich .wv-fund { display: flex; gap: 12px; align-items: flex-start; padding: 12px 14px; border-radius: 14px; background: linear-gradient(160deg, rgba(255,93,108,.09), rgba(255,93,108,.02)); border: 1px solid rgba(255,93,108,.28); }
  #webvergleich .wv-fund i { font-style: normal; width: 32px; height: 32px; border-radius: 10px; display: grid; place-items: center; flex: none; background: rgba(255,93,108,.14); font-size: 15px; }
  #webvergleich .wv-fund b { display: block; color: #fff; font-size: 13.5px; }
  #webvergleich .wv-fund span { display: block; margin-top: 3px; color: #e3cfc4; font-size: 12.5px; line-height: 1.45; }
  #webvergleich .wv-fund.preis { background: linear-gradient(160deg, color-mix(in srgb, var(--wv) 10%, transparent), rgba(255,255,255,.015)); border-color: color-mix(in srgb, var(--wv) 30%, transparent); }
  #webvergleich .wv-fund.preis i { background: color-mix(in srgb, var(--wv) 18%, transparent); color: var(--wv); font-weight: 800; }
  #webvergleich .wv-gut { padding: 12px 14px; border-radius: 14px; background: rgba(77,255,166,.06); border: 1px solid rgba(77,255,166,.22); color: #c8f7de; font-size: 13px; }

  /* Infos nebeneinander */
  #webvergleich .wv-infos { width: 100%; table-layout: fixed; border-collapse: separate; border-spacing: 0; font-size: 13px; border-radius: 14px; overflow: hidden; border: 1px solid rgba(255,255,255,.08); }
  #webvergleich .wv-infos th, #webvergleich .wv-infos td { padding: 9px 12px; text-align: left; border-bottom: 1px solid rgba(255,255,255,.06); }
  #webvergleich .wv-infos th { font: 600 10px var(--font, monospace); letter-spacing: .14em; color: var(--muted, #aaa); background: rgba(255,255,255,.03); text-transform: uppercase; }
  #webvergleich .wv-infos td:first-child { color: var(--muted, #b7a898); white-space: nowrap; }
  #webvergleich .wv-infos td { color: #f3e9dc; overflow-wrap: anywhere; }
  #webvergleich .wv-infos th:first-child, #webvergleich .wv-infos td:first-child { width: 30%; }
  #webvergleich .wv-infos tr.anders td { background: rgba(255,93,108,.06); }
  #webvergleich .wv-infos tr.anders td:not(:first-child) { color: #ffb3ba; }
  #webvergleich .wv-infos tr:last-child td { border-bottom: 0; }

  /* Angebote */
  #webvergleich .wv-filter { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 10px; }
  #webvergleich .wv-pill { display: inline-flex; align-items: center; gap: 7px; font: 600 11.5px var(--font, monospace); padding: 8px 13px; border-radius: 999px; cursor: pointer;
    border: 1px solid rgba(255,255,255,.12); background: rgba(255,255,255,.03); color: #d8cabb; transition: all .18s; }
  #webvergleich .wv-pill span { padding: 1px 7px; border-radius: 999px; background: rgba(255,255,255,.08); font-size: 10.5px; }
  #webvergleich .wv-pill:hover { border-color: color-mix(in srgb, var(--wv) 60%, transparent); color: #fff; }
  #webvergleich .wv-pill.on { color: #160c03; background: linear-gradient(135deg, #ffd9a8, var(--wv)); border-color: transparent; box-shadow: 0 0 18px color-mix(in srgb, var(--wv) 40%, transparent); }
  #webvergleich .wv-pill.on span { background: rgba(0,0,0,.18); }
  #webvergleich .wv-liste { border-radius: 16px; border: 1px solid rgba(255,255,255,.08); overflow: hidden; background: rgba(0,0,0,.22); }
  #webvergleich .wv-zeile { display: grid; grid-template-columns: minmax(0, 1.6fr) repeat(var(--n, 2), minmax(84px, .55fr)) 130px; gap: 12px; align-items: center; padding: 11px 16px; border-bottom: 1px solid rgba(255,255,255,.055); }
  #webvergleich .wv-zeile:last-child { border-bottom: 0; }
  #webvergleich .wv-zeile.kopf { background: rgba(255,255,255,.035); font: 600 10px var(--font, monospace); letter-spacing: .14em; color: var(--muted, #aaa); text-transform: uppercase; padding-top: 10px; padding-bottom: 10px; }
  #webvergleich .wv-zeile.kopf > div:not(:first-child) { text-align: right; }
  #webvergleich .wv-zeile:not(.kopf):hover { background: rgba(255,255,255,.03); }
  #webvergleich .wv-gericht b { display: block; color: #fff; font-weight: 600; font-size: 14px; }
  #webvergleich .wv-gericht small { display: block; margin-top: 2px; color: var(--muted, #9d8f80); font-size: 11.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  #webvergleich .wv-preis { text-align: right; font: 600 14px var(--font, monospace); color: #f3e9dc; white-space: nowrap; }
  #webvergleich .wv-preis.leer { color: rgba(255,255,255,.22); }
  #webvergleich .wv-preis.hoch { color: var(--wv-rot); } #webvergleich .wv-preis.tief { color: var(--wv-gruen); }
  #webvergleich .wv-preis i { display: block; height: 3px; margin: 6px 0 0 auto; border-radius: 3px; background: currentColor; opacity: .55; }
  #webvergleich .wv-diff-zelle { display: grid; }
  #webvergleich .wv-diff { justify-self: end; font: 700 11.5px var(--font, monospace); padding: 4px 9px; border-radius: 999px; white-space: nowrap; }
  #webvergleich .wv-diff.mehr { color: #ffb3ba; background: rgba(255,93,108,.12); border: 1px solid rgba(255,93,108,.3); }
  #webvergleich .wv-diff.weniger { color: #b5ffd8; background: rgba(77,255,166,.1); border: 1px solid rgba(77,255,166,.28); }
  #webvergleich .wv-diff.gleich { color: var(--muted, #aaa); background: rgba(255,255,255,.05); border: 1px solid rgba(255,255,255,.1); }
  #webvergleich .wv-diff.nur { color: #ffd98a; background: rgba(255,207,107,.08); border: 1px solid rgba(255,207,107,.25); }
  #webvergleich .wv-leer { padding: 28px; text-align: center; color: var(--muted, #aaa); }

  /* Neuer Vergleich */
  #webvergleich .wv-neu { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; margin-top: 22px; padding: 14px; border-radius: 16px; background: rgba(255,255,255,.025); border: 1px dashed rgba(255,255,255,.12); }
  #webvergleich .wv-neu label { width: 100%; font: 600 10px var(--font, monospace); letter-spacing: .2em; color: var(--muted, #aaa); }
  #webvergleich .wv-neu input { flex: 1 1 220px; min-width: 0; font: 15px var(--font, monospace); padding: 11px 13px; border-radius: 12px; border: 1px solid rgba(255,255,255,.12); background: rgba(0,0,0,.4); color: #fff; outline: none; transition: border-color .2s, box-shadow .2s; }
  #webvergleich .wv-neu input:focus { border-color: var(--wv); box-shadow: 0 0 0 3px color-mix(in srgb, var(--wv) 18%, transparent); }
  #webvergleich .wv-los { font: 700 11.5px var(--font, monospace); letter-spacing: .14em; padding: 12px 18px; border-radius: 12px; border: 0; cursor: pointer; color: #160c03; background: linear-gradient(135deg, #ffd9a8, var(--wv)); box-shadow: 0 6px 22px color-mix(in srgb, var(--wv) 35%, transparent); }
  #webvergleich .wv-status { min-height: 18px; margin-top: 10px; color: var(--muted, #bbb); font: 12px var(--font, monospace); }
  #webvergleich .wv-status.laeuft::before { content: ""; display: inline-block; width: 10px; height: 10px; margin-right: 8px; border-radius: 50%; border: 2px solid var(--wv); border-right-color: transparent; vertical-align: -1px; animation: wv-dreh .8s linear infinite; }
  @keyframes wv-dreh { to { transform: rotate(360deg); } }
  @keyframes wv-rein { from { opacity: 0; transform: translateY(8px); } }
  #webvergleich .wv-rein > * { animation: wv-rein .45s cubic-bezier(.2,.7,.2,1) both; }
  #webvergleich .wv-rein > *:nth-child(2) { animation-delay: .05s; } #webvergleich .wv-rein > *:nth-child(3) { animation-delay: .1s; }
  #webvergleich .wv-rein > *:nth-child(4) { animation-delay: .15s; } #webvergleich .wv-rein > *:nth-child(n+5) { animation-delay: .2s; }
  @media (prefers-reduced-motion: reduce) { #webvergleich .wv-rein > * { animation: none; } }
  html.perf-fluessig #webvergleich .wv-rein > * { animation: none; }

  @media (max-width: 760px) {
    #webvergleich .wv-box { border-radius: 20px 20px 0 0; }
    #webvergleich .wv-duell { grid-template-columns: 1fr; gap: 8px; }
    #webvergleich .wv-seite.b { flex-direction: row; text-align: left; }
    #webvergleich .wv-vs { width: 34px; height: 34px; font-size: 10px; justify-self: center; margin: -4px 0; }
    #webvergleich .wv-ergebnis { grid-template-columns: 1fr; gap: 14px; padding: 16px; text-align: center; }
    #webvergleich .wv-ansage { text-align: left; }
    #webvergleich .wv-ring { width: 132px; height: 132px; }
    #webvergleich .wv-zahlen { grid-template-columns: 1fr 1fr; }
    #webvergleich .wv-zahl b { font-size: 22px; }
    #webvergleich .wv-zeile { grid-template-columns: minmax(0, 1fr) repeat(var(--n, 2), auto); gap: 10px; padding: 11px 12px; }
    #webvergleich .wv-zeile .wv-diff-zelle { grid-column: 1 / -1; margin-top: -4px; }
    #webvergleich .wv-zeile .wv-diff-zelle .wv-diff { justify-self: start; }
    #webvergleich .wv-zeile.kopf .wv-diff-zelle { display: none; }
    #webvergleich .wv-infos { font-size: 12px; } #webvergleich .wv-infos th, #webvergleich .wv-infos td { padding: 8px 6px; }
    #webvergleich .wv-infos td:first-child { white-space: normal; } #webvergleich .wv-infos th { letter-spacing: .06em; }
  }
  `;
  document.head.appendChild(css);

  const sheet = document.createElement("section");
  sheet.id = "webvergleich";
  sheet.className = "sheet hidden";
  sheet.setAttribute("aria-label", "Webseiten-Vergleich");
  sheet.innerHTML = `
    <div class="panel sheet-box wv-box"><div class="wv-innen">
      <header class="wv-kopf">
        <div class="wv-titel"><div class="wv-ober">FRIDAY · WEB-ANALYSE</div><div class="wv-name" id="wv-name">Webseiten-Vergleich</div><div class="wv-zeit" id="wv-zeit"></div></div>
        <button id="wv-x" class="wv-x" type="button" aria-label="Schließen">✕</button>
      </header>
      <div id="wv-inhalt"></div>
      <form class="wv-neu" id="wv-form">
        <label for="wv-a">NEUER VERGLEICH</label>
        <input id="wv-a" placeholder="sushiforyou.de" autocomplete="off" aria-label="Erste Seite">
        <input id="wv-b" placeholder="Lieferando Sushiforyou" autocomplete="off" aria-label="Zweite Seite (leer = nur lesen)">
        <button class="wv-los" type="submit">VERGLEICHEN</button>
      </form>
      <div class="wv-status" id="wv-status"></div>
    </div></div>`;
  document.body.appendChild(sheet);
  const $ = (id) => document.getElementById(id);
  let daten = null, filter = "alle";

  function close() { sheet.classList.add("hidden"); }
  $("wv-x").addEventListener("click", close);
  sheet.addEventListener("click", (e) => { if (e.target === sheet) close(); });

  const buchstabe = (s) => (String(s.anzeige || s.host || "?").replace(/^www\./, "").match(/[a-zäöü0-9]/i)?.[0] || "?").toUpperCase();
  function seiteKarte(s, seite) {
    const u = sicher(s.url);
    const chip = !s.ok ? `<span class="wv-chip rot">✕ NICHT LESBAR</span>` : s.nurJavascript ? `<span class="wv-chip gelb">◐ KAUM LESBAR</span>` : `<span class="wv-chip">✓ ${s.preise?.length || 0} PREISE</span>`;
    return `<div class="wv-seite ${seite} ${s.ok ? "" : "kaputt"}"><div class="wv-logo">${esc(buchstabe(s))}</div><div class="t">
      <b>${esc(s.anzeige)}</b>
      ${u ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer" title="${esc(u)}">${esc(kurzUrl(u).slice(0, 60))} ↗</a>` : ""}
      <div>${chip}</div></div></div>`;
  }

  function kopfTeil(d) {
    const s = d.seiten;
    if (s.length === 1) return `<div class="wv-duell" style="grid-template-columns:1fr">${seiteKarte(s[0], "a")}</div>`;
    return `<div class="wv-duell">${seiteKarte(s[0], "a")}<div class="wv-vs">VS</div>${seiteKarte(s[1], "b")}</div>`;
  }

  // Sätze trennen, aber nicht bei „sushiforyou.de“ oder „12,8 %“: nur Punkt + Leerzeichen + Großbuchstabe.
  function saetze(t) { return String(t || "").split(/(?<=[.!?])\s+(?=[A-ZÄÖÜ„"0-9])/).filter(Boolean); }
  function ergebnisTeil(d) {
    const v = d.vergleich;
    const namen = d.seiten.map((s) => s.anzeige);
    const st = saetze(d.ansage);
    const kurz = st.slice(0, 2).join(" ");
    const rest = st.slice(2).join(" ");
    const ansage = `<div class="wv-ansage"><div class="q">${esc(kurz)}</div>${rest.trim() ? `<details><summary>GANZE ANSAGE ▾</summary><div class="q" style="margin-top:8px">${esc(rest)}</div></details>` : ""}</div>`;
    let ring = "", urteil = "";
    const a = v?.aufschlag;
    if (a && a.anzahl) {
      const teurer = a.prozent > 0.05, guenstiger = a.prozent < -0.05;
      const farbe = teurer ? "var(--wv-rot)" : guenstiger ? "var(--wv-gruen)" : "var(--wv)";
      const anteil = Math.round((v.unterschiedlich.length / Math.max(1, v.gemeinsam)) * 100);
      ring = `<div class="wv-ring" style="--p:${Math.max(4, anteil)};--f:${farbe}"><div><b>${esc(pz(a.prozent))}</b><small>${esc(namen[1])} im Schnitt</small></div></div>`;
      urteil = !v.unterschiedlich.length ? `Alle <em>${v.gemeinsam}</em> gemeinsamen Angebote kosten auf beiden Seiten gleich viel.`
        : `Auf <em style="--f:${farbe}">${esc(namen[1])}</em> ist es im Schnitt <em style="--f:${farbe}">${teurer ? "teurer" : guenstiger ? "günstiger" : "gleich teuer"}</em>. Bei ${v.unterschiedlich.length} von ${v.gemeinsam} Angeboten weicht der Preis ab.`;
    } else {
      const lesbar = d.seiten.filter((s) => s.ok).length;
      ring = `<div class="wv-ring" style="--p:${lesbar ? 100 : 0};--f:${lesbar ? "var(--wv)" : "var(--wv-rot)"}"><div><b>${d.art === "lesen" ? (d.seiten[0]?.preise?.length || 0) : lesbar}</b><small>${d.art === "lesen" ? "Preise gefunden" : `von ${d.seiten.length} Seiten lesbar`}</small></div></div>`;
      urteil = d.art === "lesen" ? esc(d.seiten[0]?.titel || d.seiten[0]?.anzeige || "Seite gelesen") : "Kein Preisvergleich möglich, Details unten.";
    }
    return `<div class="wv-ergebnis">${ring}<div><div class="wv-urteil">${urteil}</div>${ansage}</div></div>`;
  }

  function zahlenTeil(d) {
    const v = d.vergleich;
    if (!v) return "";
    const namen = d.seiten.map((s) => s.anzeige);
    const k = [["Auf beiden", v.gemeinsam, "var(--wv)"], ["Preis weicht ab", v.unterschiedlich.length, "var(--wv-rot)"],
      ["Größte Differenz", v.unterschiedlich[0] ? euro(v.unterschiedlich[0].diff) : "–", "var(--wv-rot)"],
      ...v.nurBei.map((l, i) => [`Nur auf ${namen[i]}`, l.length, "#ffcf6b"])];
    return `<div class="wv-zahlen">${k.map(([t, w, f]) => `<div class="wv-zahl" style="--z:${f}"><small title="${esc(t)}">${esc(t)}</small><b>${esc(w)}</b></div>`).join("")}</div>`;
  }

  function auffTeil(d) {
    const v = d.vergleich;
    if (!v) return "";
    const namen = d.seiten.map((s) => s.anzeige);
    const funde = [
      ...v.abweichungen.map((x) => {
        const [titel, ...rest] = String(x.text).split(": ");
        return `<div class="wv-fund"><i>${ICON[x.art] || "!"}</i><div><b>${esc(titel)} unterschiedlich</b><span>${esc(rest.join(": "))}</span></div></div>`;
      }),
      ...v.unterschiedlich.slice(0, 4).map((z) => `<div class="wv-fund preis"><i>€</i><div><b>${esc(z.name)}</b><span>${z.preise.map((p, i) => (p == null ? "" : `${esc(namen[i])} ${esc(euro(p))}`)).filter(Boolean).join(" · ")}</span></div></div>`),
    ];
    if (!funde.length) return `<div class="wv-abschnitt"><div class="wv-ueber">AUFFÄLLIG</div><div class="wv-gut">✓ Keine Widersprüche gefunden. Preise, Telefon, Adresse und Liefer-Bedingungen passen zusammen, soweit sie auf den Seiten stehen.</div></div>`;
    return `<div class="wv-abschnitt"><div class="wv-ueber rot">AUFFÄLLIG · ${funde.length}</div><div class="wv-auff">${funde.join("")}</div></div>`;
  }

  function infoTeil(d) {
    const felder = INFO.filter(([k]) => d.seiten.some((s) => s.info?.[k] != null && s.info[k] !== ""));
    if (!felder.length) return "";
    const ziffern = (x) => String(x).replace(/\D/g, "").replace(/^(0049|49)/, "0");
    const zeilen = felder.map(([k, t, f, ic]) => {
      const werte = d.seiten.map((s) => s.info?.[k]);
      const da = werte.filter((w) => w != null && w !== "");
      const anders = da.length > 1 && !da.every((w) => (k === "telefon" ? ziffern(w) === ziffern(da[0]) : String(w).toLowerCase() === String(da[0]).toLowerCase()));
      return `<tr class="${anders ? "anders" : ""}"><td>${ic} ${esc(t)}</td>${werte.map((w) => `<td>${w == null || w === "" ? "–" : esc(f ? f(w) : w)}</td>`).join("")}</tr>`;
    }).join("");
    return `<div class="wv-abschnitt"><div class="wv-ueber">INFOS DER SEITEN</div><table class="wv-infos"><thead><tr><th></th>${d.seiten.map((s) => `<th>${esc(s.anzeige)}</th>`).join("")}</tr></thead><tbody>${zeilen}</tbody></table></div>`;
  }

  function listeTeil(d) {
    const namen = d.seiten.map((s) => s.anzeige);
    const v = d.vergleich;
    let zeilen;
    let knoepfe = "";
    const n = v ? namen.length : 1;
    if (v) {
      const alle = v.zeilen;
      const ab = alle.filter((z) => z.diff >= 0.05);
      const nur = namen.map((_, i) => alle.filter((z) => z.preise[i] != null && z.preise.filter((p) => p != null).length === 1));
      knoepfe = [["alle", "Alle", alle.length], ["ab", "Preis weicht ab", ab.length], ...namen.map((nm, i) => [`nur${i}`, `Nur auf ${nm}`, nur[i].length])]
        .map(([k, t, c]) => `<button type="button" class="wv-pill ${k === filter ? "on" : ""}" data-f="${k}">${esc(t)}<span>${c}</span></button>`).join("");
      zeilen = filter === "ab" ? ab : filter.startsWith("nur") ? nur[Number(filter.slice(3))] || [] : alle;
      zeilen = [...zeilen].sort((x, y) => (y.diff ?? -1) - (x.diff ?? -1) || String(x.name).localeCompare(String(y.name), "de"));
    } else {
      zeilen = (d.seiten[0]?.preise || []).map((p) => ({ name: p.name, preise: [p.preis], beschreibung: p.beschreibung, kategorie: p.kategorie }));
    }
    const max = Math.max(1, ...zeilen.flatMap((z) => z.preise.filter((p) => p != null)));
    const kopf = `<div class="wv-zeile kopf" style="--n:${n}"><div>Angebot</div>${namen.slice(0, n).map((nm) => `<div>${esc(nm)}</div>`).join("")}<div class="wv-diff-zelle" style="text-align:right">${v ? "Unterschied" : ""}</div></div>`;
    const body = zeilen.slice(0, 600).map((z) => {
      const da = z.preise.filter((p) => p != null);
      const hi = Math.max(...da), lo = Math.min(...da);
      const abw = v && z.diff >= 0.05;
      const andere = (z.namen || []).filter((nm, i) => nm && nm !== z.name && i > 0);
      const unter = andere.length ? `dort: ${andere.join(" / ")}` : z.beschreibung || z.kategorie || "";
      let diff = "";
      if (v) {
        if (da.length < 2) diff = `<span class="wv-diff nur">nur hier</span>`;
        else if (!abw) diff = `<span class="wv-diff gleich">gleich</span>`;
        else {
          const b0 = z.preise[0], b1 = z.preise[1];
          const plus = b0 != null && b1 != null ? b1 - b0 : z.diff;
          diff = `<span class="wv-diff ${plus > 0 ? "mehr" : "weniger"}">${plus > 0 ? "+" : "−"}${esc(euro(Math.abs(plus)))}${b0 ? ` · ${esc(pz((plus / b0) * 100))}` : ""}</span>`;
        }
      }
      return `<div class="wv-zeile" style="--n:${n}"><div class="wv-gericht"><b>${esc(z.name)}</b>${unter ? `<small>${esc(unter)}</small>` : ""}</div>
        ${z.preise.map((p) => (p == null ? `<div class="wv-preis leer">–</div>` : `<div class="wv-preis ${abw && p === hi ? "hoch" : abw && p === lo ? "tief" : ""}">${esc(euro(p))}<i style="width:${Math.round((p / max) * 100)}%"></i></div>`)).join("")}
        <div class="wv-diff-zelle">${diff}</div></div>`;
    }).join("");
    const leer = `<div class="wv-leer">Keine Einträge${v ? " für diesen Filter" : ""}.</div>`;
    return `<div class="wv-abschnitt"><div class="wv-ueber">ALLE ANGEBOTE</div>${knoepfe ? `<div class="wv-filter">${knoepfe}</div>` : ""}<div class="wv-liste">${zeilen.length ? kopf + body : leer}</div></div>`;
  }

  function zeichne(animiert = true) {
    const d = daten;
    const ziel = $("wv-inhalt");
    if (!d) {
      $("wv-name").textContent = "Webseiten-Vergleich"; $("wv-zeit").textContent = "";
      ziel.innerHTML = `<div class="wv-leer" style="margin-top:18px">Sag zum Beispiel: „Friday, öffne sushiforyou.de und Lieferando Sushiforyou und vergleiche die Preise.“</div>`;
      return;
    }
    $("wv-name").textContent = d.art === "lesen" ? `${d.seiten[0]?.anzeige || "Webseite"} gelesen` : d.seiten.map((s) => s.anzeige).join("  ×  ");
    try { $("wv-zeit").textContent = `Stand ${new Date(d.zeit).toLocaleString("de-DE", { dateStyle: "medium", timeStyle: "short" })} Uhr`; } catch { $("wv-zeit").textContent = ""; }
    ziel.className = animiert ? "wv-rein" : "";
    ziel.innerHTML = kopfTeil(d) + ergebnisTeil(d) + zahlenTeil(d) + auffTeil(d) + infoTeil(d) + listeTeil(d);
  }
  $("wv-inhalt").addEventListener("click", (e) => {
    const b = e.target.closest("[data-f]");
    if (b) { filter = b.dataset.f; zeichne(false); }
  });

  async function holeJson(pfad, opts) {
    const r = await api(pfad, opts);
    let d = {};
    try { d = await r.json(); } catch { /* leer */ }
    if (!r.ok) throw new Error(d.error || `Fehler ${r.status}`);
    return d;
  }
  const status = (t, laeuft = false) => { $("wv-status").textContent = t; $("wv-status").classList.toggle("laeuft", laeuft); };

  $("wv-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const seiten = [$("wv-a").value.trim(), $("wv-b").value.trim()].filter(Boolean);
    if (!seiten.length) { $("wv-a").focus(); return; }
    status(seiten.length > 1 ? "Friday liest und vergleicht die Seiten …" : "Friday liest die Seite …", true);
    try {
      daten = await holeJson("/api/webvergleich", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ seiten }) });
      filter = "alle";
      status("");
      zeichne();
      sheet.querySelector(".wv-box").scrollTop = 0;
    } catch (err) { status(err.message); }
  });

  /** id eines gespeicherten Vergleichs, oder leer = letzter Vergleich. */
  async function open(id = "") {
    sheet.classList.remove("hidden");
    status("");
    try {
      let wahl = String(id || "").trim();
      if (!wahl) wahl = (await holeJson("/api/webvergleich")).liste?.[0]?.id || "";
      if (wahl && wahl !== daten?.id) { daten = await holeJson(`/api/webvergleich/${encodeURIComponent(wahl)}`); filter = "alle"; }
      if (daten?.seiten) { $("wv-a").value = kurzUrl(daten.seiten[0]?.url || ""); $("wv-b").value = kurzUrl(daten.seiten[1]?.url || ""); }
    } catch (err) { status(err.message); }
    zeichne();
    sheet.querySelector(".wv-box").scrollTop = 0;
  }
  window.FridayWebvergleich = { open, close, zustand: () => ({ id: daten?.id || null, filter, offen: !sheet.classList.contains("hidden") }) };
})();
