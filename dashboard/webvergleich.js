// F.R.Ai.D.A.Y Webseiten-Vergleich (v8.2.0): „Öffne sushiforyou.de und Lieferando Sushiforyou und vergleiche die Preise“
// → Fenster mit allen Angeboten nebeneinander, Preisunterschieden, „nur auf einer Seite“ und Auffälligkeiten
// (Telefon, Adresse, Lieferkosten, Mindestbestellwert). Oben lässt sich auch von Hand ein neuer Vergleich starten.
// Daten: GET /api/webvergleich/:id, POST /api/webvergleich { seiten: [...] }.
(() => {
  "use strict";
  const F = window.Friday || {};
  const api = F.api;
  if (!api) return;
  const esc = F.escapeHtml || ((s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])));
  const euro = (n) => (n == null || !Number.isFinite(n) ? "–" : `${n.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`);
  const sicher = (u) => (/^https?:\/\//i.test(String(u || "")) ? String(u) : "");
  const INFO = [["lieferkosten", "Lieferkosten", euro], ["mindestbestellwert", "Mindestbestellwert", euro], ["lieferzeit", "Lieferzeit"], ["telefon", "Telefon"], ["adresse", "Adresse"], ["ort", "Ort"], ["oeffnungszeiten", "Öffnungszeiten"], ["bewertung", "Bewertung"]];

  const css = document.createElement("style");
  css.textContent = `
  #webvergleich .wv-box { width: min(1180px, 100%); max-height: 92vh; overflow-y: auto; padding: clamp(14px, 2.4vw, 26px); --wv: var(--cyan, #ff8a1e);
    background: linear-gradient(160deg, color-mix(in srgb, var(--wv) 8%, transparent), rgba(0,0,0,.55) 45%), rgba(8,6,4,.88); border: 1px solid color-mix(in srgb, var(--wv) 45%, transparent);
    box-shadow: 0 0 40px color-mix(in srgb, var(--wv) 18%, transparent), inset 0 0 60px rgba(0,0,0,.4); }
  #webvergleich .wv-kopf { display: flex; align-items: center; gap: 12px; position: relative; padding-right: 44px; }
  #webvergleich .wv-kopf h2 { margin: 0; flex: 1; font: 700 clamp(20px, 2.8vw, 28px)/1.1 var(--font-head, ui-monospace, Menlo, monospace); letter-spacing: .05em; color: #fff; text-shadow: 0 0 14px color-mix(in srgb, var(--wv) 60%, transparent); }
  #webvergleich .wv-x { position: absolute; top: 0; right: 0; }
  #webvergleich .wv-neu { display: flex; gap: 8px; flex-wrap: wrap; margin: 12px 0 4px; }
  #webvergleich .wv-neu input { flex: 1 1 220px; min-width: 0; font: 14px ui-monospace, Menlo, monospace; padding: 9px 11px; border-radius: 10px; border: 1px solid var(--line, rgba(255,255,255,.15)); background: rgba(0,0,0,.35); color: #fff; }
  #webvergleich .wv-knopf { font: 600 11px ui-monospace, Menlo, monospace; letter-spacing: .1em; padding: 9px 13px; border-radius: 14px; border: 1px solid var(--wv); background: color-mix(in srgb, var(--wv) 18%, transparent); color: #fff; cursor: pointer; }
  #webvergleich .wv-knopf.aus { border-color: var(--line, rgba(255,255,255,.15)); background: rgba(255,255,255,.03); color: var(--muted, #bbb); }
  #webvergleich .wv-knopf.on { color: #120a02; background: var(--wv); }
  #webvergleich .wv-status { min-height: 18px; margin: 8px 0; color: var(--muted, #bbb); font: 12px ui-monospace, Menlo, monospace; }
  #webvergleich .wv-ansage { margin: 6px 0 14px; line-height: 1.5; color: #f3e9dc; font-size: 14px; }
  #webvergleich .wv-seiten { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 10px; }
  #webvergleich .wv-karte { border: 1px solid var(--line, rgba(255,255,255,.12)); border-radius: 12px; padding: 11px 13px; background: rgba(255,255,255,.025); }
  #webvergleich .wv-karte h3 { margin: 0 0 6px; font: 700 12px ui-monospace, Menlo, monospace; letter-spacing: .12em; color: var(--wv); }
  #webvergleich .wv-karte a { color: #fff; word-break: break-all; font-size: 12px; }
  #webvergleich .wv-karte dl { display: grid; grid-template-columns: auto 1fr; gap: 3px 10px; margin: 8px 0 0; font-size: 12.5px; }
  #webvergleich .wv-karte dt { color: var(--muted, #aaa); } #webvergleich .wv-karte dd { margin: 0; color: #fff; }
  #webvergleich .wv-karte.kaputt { border-color: rgba(255,93,108,.5); }
  #webvergleich .wv-kacheln { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 8px; margin: 14px 0; }
  #webvergleich .wv-kacheln div { border: 1px solid var(--line, rgba(255,255,255,.12)); border-radius: 11px; padding: 9px 11px; background: rgba(255,255,255,.025); }
  #webvergleich .wv-kacheln small { display: block; color: var(--muted, #aaa); font: 10px ui-monospace, Menlo, monospace; letter-spacing: .1em; text-transform: uppercase; }
  #webvergleich .wv-kacheln b { font: 700 20px ui-monospace, Menlo, monospace; color: #fff; }
  #webvergleich .wv-auff { margin: 0 0 14px; padding: 10px 13px; border-radius: 12px; border: 1px solid rgba(255,93,108,.45); background: rgba(255,93,108,.07); }
  #webvergleich .wv-auff h3 { margin: 0 0 6px; font: 700 12px ui-monospace, Menlo, monospace; letter-spacing: .12em; color: #ff8d97; }
  #webvergleich .wv-auff li { margin: 3px 0; }
  #webvergleich .wv-filter { display: flex; gap: 6px; flex-wrap: wrap; margin: 4px 0 8px; }
  #webvergleich table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
  #webvergleich th { text-align: left; font: 600 10.5px ui-monospace, Menlo, monospace; letter-spacing: .1em; color: var(--muted, #aaa); padding: 6px 8px; border-bottom: 1px solid rgba(255,255,255,.12); position: sticky; top: 0; background: rgba(8,6,4,.96); }
  #webvergleich td { padding: 6px 8px; border-bottom: 1px solid rgba(255,255,255,.06); color: #f3e9dc; vertical-align: top; }
  #webvergleich td.z { text-align: right; font-family: ui-monospace, Menlo, monospace; white-space: nowrap; }
  #webvergleich td.leer { color: rgba(255,255,255,.3); text-align: right; }
  #webvergleich tr.ab td.z.hoch { color: #ff5d6c; } #webvergleich tr.ab td.z.tief { color: #4dffa6; }
  #webvergleich td small { display: block; color: var(--muted, #999); font-size: 11px; }
  #webvergleich .wv-leer { padding: 20px; text-align: center; color: var(--muted, #aaa); }
  @media (max-width: 700px) { #webvergleich .wv-ansage { font-size: 13px; } #webvergleich .wv-kopf h2 { font-size: 18px; } #webvergleich table { font-size: 12.5px; } #webvergleich td, #webvergleich th { padding: 5px 4px; } }
  `;
  document.head.appendChild(css);

  const sheet = document.createElement("section");
  sheet.id = "webvergleich";
  sheet.className = "sheet hidden";
  sheet.setAttribute("aria-label", "Webseiten-Vergleich");
  sheet.innerHTML = `
    <div class="panel sheet-box wv-box">
      <header class="wv-kopf"><h2>◆ WEBSEITEN-VERGLEICH</h2><button id="wv-x" class="ghost small wv-x" aria-label="Schließen">✕</button></header>
      <form class="wv-neu" id="wv-form">
        <input id="wv-a" placeholder="sushiforyou.de" autocomplete="off" aria-label="Erste Seite">
        <input id="wv-b" placeholder="Lieferando Sushiforyou" autocomplete="off" aria-label="Zweite Seite (leer = nur lesen)">
        <button class="wv-knopf" type="submit">VERGLEICHEN</button>
      </form>
      <div class="wv-status" id="wv-status"></div>
      <div id="wv-inhalt"></div>
    </div>`;
  document.body.appendChild(sheet);
  const $ = (id) => document.getElementById(id);
  let daten = null, filter = "alle";

  function close() { sheet.classList.add("hidden"); }
  $("wv-x").addEventListener("click", close);
  sheet.addEventListener("click", (e) => { if (e.target === sheet) close(); });

  function seitenKarten(d) {
    return `<div class="wv-seiten">${d.seiten.map((s) => {
      const u = sicher(s.url);
      const infos = INFO.filter(([k]) => s.info?.[k] != null && s.info[k] !== "").map(([k, t, f]) => `<dt>${t}</dt><dd>${esc(f ? f(s.info[k]) : s.info[k])}</dd>`).join("");
      return `<div class="wv-karte ${s.ok ? "" : "kaputt"}"><h3>${esc(s.anzeige)}</h3>
        ${u ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(u.replace(/^https?:\/\//, "").slice(0, 70))} ↗</a>` : ""}
        ${s.ok ? `<div style="margin-top:6px;font-size:12.5px">${esc(s.titel || "")}</div><div style="font-size:12px;color:var(--muted,#aaa)">${s.preise?.length || 0} Angebote mit Preis${s.gefundenUeber ? ` · gefunden über ${esc(s.gefundenUeber)}` : ""}</div>` : `<div style="color:#ff8d97;margin-top:6px">Nicht lesbar: ${esc(s.fehler || "")}</div>`}
        ${s.nurJavascript ? `<div style="color:#ffcf6b;font-size:12px;margin-top:4px">Seite baut ihren Inhalt erst im Browser auf – kaum lesbar.</div>` : ""}
        ${infos ? `<dl>${infos}</dl>` : ""}</div>`;
    }).join("")}</div>`;
  }

  function vergleichTeil(d) {
    const v = d.vergleich;
    if (!v) return "";
    const namen = d.seiten.map((s) => s.anzeige);
    const a = v.aufschlag;
    const kacheln = [
      ["Auf beiden", v.gemeinsam],
      ["Preis weicht ab", v.unterschiedlich.length],
      ...(a ? [[`${namen[1]} im Schnitt`, `${a.prozent > 0 ? "+" : ""}${String(a.prozent).replace(".", ",")} %`]] : []),
      ...v.nurBei.map((l, i) => [`Nur auf ${namen[i]}`, l.length]),
    ].map(([t, w]) => `<div><small>${esc(t)}</small><b>${esc(w)}</b></div>`).join("");
    const auff = [
      ...v.abweichungen.map((x) => x.text),
      ...v.unterschiedlich.slice(0, 5).map((z) => `${z.name}: ${z.preise.map((p, i) => (p == null ? null : `${namen[i]} ${euro(p)}`)).filter(Boolean).join(" · ")}`),
    ];
    return `<div class="wv-kacheln">${kacheln}</div>
      ${auff.length ? `<div class="wv-auff"><h3>AUFFÄLLIG</h3><ul>${auff.map((t) => `<li>${esc(t)}</li>`).join("")}</ul></div>` : ""}`;
  }

  function tabelle(d) {
    const namen = d.seiten.map((s) => s.anzeige);
    let zeilen;
    if (d.vergleich) {
      zeilen = d.vergleich.zeilen.map((z) => ({ name: z.name, namen: z.namen, preise: z.preise, diff: z.diff }));
      if (filter === "ab") zeilen = zeilen.filter((z) => z.diff >= 0.05);
      else if (filter.startsWith("nur")) { const i = Number(filter.slice(3)); zeilen = zeilen.filter((z) => z.preise[i] != null && z.preise.filter((p) => p != null).length === 1); }
      zeilen.sort((x, y) => (y.diff ?? -1) - (x.diff ?? -1) || String(x.name).localeCompare(String(y.name), "de"));
    } else {
      const s = d.seiten[0] || { preise: [] };
      zeilen = (s.preise || []).map((p) => ({ name: p.name, preise: [p.preis], beschreibung: p.beschreibung, kategorie: p.kategorie }));
    }
    const knoepfe = d.vergleich ? [["alle", "Alle"], ["ab", "Preis weicht ab"], ...namen.map((n, i) => [`nur${i}`, `Nur auf ${n}`])]
      .map(([k, t]) => `<button type="button" class="wv-knopf ${k === filter ? "on" : "aus"}" data-f="${k}">${esc(t)}</button>`).join("") : "";
    if (!zeilen.length) return `<div class="wv-filter">${knoepfe}</div><div class="wv-leer">Keine Einträge${d.vergleich ? " für diesen Filter" : ""}.</div>`;
    const kopf = `<tr><th>Angebot</th>${namen.slice(0, d.vergleich ? namen.length : 1).map((n) => `<th style="text-align:right">${esc(n)}</th>`).join("")}${d.vergleich ? "<th style=\"text-align:right\">Unterschied</th>" : ""}</tr>`;
    const body = zeilen.slice(0, 600).map((z) => {
      const da = z.preise.filter((p) => p != null);
      const max = Math.max(...da), min = Math.min(...da);
      const ab = d.vergleich && z.diff >= 0.05;
      const andere = (z.namen || []).filter((n, i) => n && n !== z.name && i > 0);
      return `<tr class="${ab ? "ab" : ""}"><td>${esc(z.name)}${andere.length ? `<small>dort: ${esc(andere.join(" / "))}</small>` : ""}${z.beschreibung ? `<small>${esc(z.beschreibung)}</small>` : ""}</td>
        ${z.preise.map((p) => (p == null ? `<td class="leer">–</td>` : `<td class="z ${ab && p === max ? "hoch" : ab && p === min ? "tief" : ""}">${euro(p)}</td>`)).join("")}
        ${d.vergleich ? `<td class="z">${z.diff == null ? "" : z.diff >= 0.005 ? euro(z.diff) : "gleich"}</td>` : ""}</tr>`;
    }).join("");
    return `<div class="wv-filter">${knoepfe}</div><table><thead>${kopf}</thead><tbody>${body}</tbody></table>`;
  }

  function zeichne() {
    const d = daten;
    if (!d) { $("wv-inhalt").innerHTML = `<div class="wv-leer">Sag zum Beispiel: „Friday, öffne sushiforyou.de und Lieferando Sushiforyou und vergleiche die Preise.“</div>`; return; }
    $("wv-inhalt").innerHTML = `<div class="wv-ansage">${esc(d.ansage || "")}</div>${seitenKarten(d)}${vergleichTeil(d)}${tabelle(d)}`;
  }
  $("wv-inhalt").addEventListener("click", (e) => {
    const b = e.target.closest("[data-f]");
    if (b) { filter = b.dataset.f; zeichne(); }
  });

  async function holeJson(pfad, opts) {
    const r = await api(pfad, opts);
    let d = {};
    try { d = await r.json(); } catch { /* leer */ }
    if (!r.ok) throw new Error(d.error || `Fehler ${r.status}`);
    return d;
  }

  $("wv-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const seiten = [$("wv-a").value.trim(), $("wv-b").value.trim()].filter(Boolean);
    if (!seiten.length) { $("wv-a").focus(); return; }
    $("wv-status").textContent = seiten.length > 1 ? "Friday liest und vergleicht die Seiten …" : "Friday liest die Seite …";
    try {
      daten = await holeJson("/api/webvergleich", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ seiten }) });
      filter = "alle";
      $("wv-status").textContent = "";
      zeichne();
    } catch (err) { $("wv-status").textContent = err.message; }
  });

  /** id eines gespeicherten Vergleichs, oder leer = letzter Vergleich. */
  async function open(id = "") {
    sheet.classList.remove("hidden");
    $("wv-status").textContent = "";
    try {
      let wahl = String(id || "").trim();
      if (!wahl) wahl = (await holeJson("/api/webvergleich")).liste?.[0]?.id || "";
      if (wahl && wahl !== daten?.id) { daten = await holeJson(`/api/webvergleich/${encodeURIComponent(wahl)}`); filter = "alle"; }
      if (daten?.seiten) { $("wv-a").value = daten.seiten[0]?.url || ""; $("wv-b").value = daten.seiten[1]?.url || ""; }
    } catch (err) { $("wv-status").textContent = err.message; }
    zeichne();
  }
  window.FridayWebvergleich = { open, close, zustand: () => ({ id: daten?.id || null, filter, offen: !sheet.classList.contains("hidden") }) };
})();
