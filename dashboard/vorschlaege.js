// F.R.Ai.D.A.Y – Agenten-Vorschläge (v2.4.0)
// Alles, was die Agenten vorschlagen, an einem Ort: neue Designs (Design-Atelier), neue Module (Modul-Schmiede),
// Reparaturen (Friday-Doktor), Spar-Tipps (Spar-Berater) und Funde für die 3D-Werkstatt (Werkstatt-Scout).
// Gefällt dir etwas, übernimmst du es mit einem Knopf:
//   • Design → ist sofort aktiv (vorher „Ansehen“ ohne zu speichern)
//   • Modul  → wird eingeschaltet (Module sind JSON, keine Programme – vorher in der Sandbox getestet)
//   • Reparatur → läuft sofort (nur sichere Wege: neu versuchen, nachstellen, alte Fassung zurückholen)
//   • Was Programmierarbeit braucht → ehrlich als Bau-Auftrag gemerkt (Ideen-Tresor + Text für Claude zum Kopieren)
// Öffnen: Werkzeug-Menü → Friday → Agenten-Vorschläge, Büro (💡-Knopf), Sprache „Zeig mir die Vorschläge“, Aktion "vorschlaege[:agent]".
(() => {
  "use strict";
  const H = window.FridayHelfer;
  if (!H) return;
  const { esc, json } = H;

  const AGENTEN = [
    { id: "", name: "Alle", icon: "✦" },
    { id: "atelier", name: "Designs", icon: "🎨" },
    { id: "schmiede", name: "Module", icon: "🧩" },
    { id: "doktor", name: "Doktor", icon: "🩺" },
    { id: "sparer", name: "Sparen", icon: "💡" },
    { id: "scout", name: "3D-Werkstatt", icon: "🛰️" },
    { id: "gewohnheiten", name: "Gewohnheiten", icon: "🔁" },
  ];
  const ICON = Object.fromEntries(AGENTEN.map((a) => [a.id, a.icon]));
  const STATUS = { uebernommen: "✓ übernommen", gemerkt: "⭐ als Auftrag gemerkt", verworfen: "✕ verworfen", behoben: "✓ von selbst behoben", erledigt: "✓ erledigt", abgelaufen: "⌛ abgelaufen", durchgefallen: "⚠ Test nicht bestanden" };
  let agent = "";
  let ansicht = "offen";
  let daten = { vorschlaege: [], zahlen: { offen: 0, je: {} }, namen: {} };
  let vorschau = null; // id des Designs, das gerade angesehen wird

  const w = H.fenster({
    id: "vorschlaege", titel: "💡 Agenten-Vorschläge", klasse: "vs-box",
    html: `
      <p class="hf-hinweis vs-intro">Deine Agenten arbeiten im Hintergrund und sammeln hier Vorschläge. Nichts wird von selbst geändert – gefällt dir etwas, übernimm es mit einem Knopf.</p>
      <div id="vs-filter" class="vs-filter" role="tablist"></div>
      <div class="vs-leiste">
        <div class="vs-umschalter" role="group" aria-label="Ansicht"><button type="button" data-ansicht="offen" class="an">Offen</button><button type="button" data-ansicht="alle">Erledigt</button></div>
        <button type="button" id="vs-los" class="ghost small vs-los">▶ Agent jetzt losschicken</button>
      </div>
      <div id="vs-liste" class="vs-liste"></div>
      <div id="vs-status" class="hf-status"></div>
      <div id="vs-vorschau" class="vs-vorschau hidden" role="status"><span id="vs-vs-text"></span><button type="button" class="vs-ok" data-vs-uebernehmen>✓ Übernehmen</button><button type="button" class="ghost small" data-vs-zurueck>✕ Zurück</button></div>`,
    onOpen: (opts = {}) => { if (opts && typeof opts.agent === "string") agent = opts.agent; laden(); },
  });
  const $ = (s) => w.$(s);
  // Die Vorschau-Leiste hängt direkt am <body>, damit sie sichtbar bleibt, während das Fenster unsichtbar ist.
  const bar = w.$("#vs-vorschau");
  document.body.appendChild(bar);
  const status = (t = "", f = false) => { const s = $("#vs-status"); s.textContent = t; s.classList.toggle("fehler", f); };
  const sicherUrl = (u) => (/^https?:\/\//i.test(String(u || "")) ? u : "#");
  const zeit = (iso) => { const t = Date.parse(iso); if (!Number.isFinite(t)) return ""; const d = new Date(t); const heute = new Date().toDateString() === d.toDateString(); return heute ? `heute ${d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })}` : d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" }); };

  async function laden() {
    status("");
    try { daten = await json(`/api/vorschlaege?status=${ansicht === "offen" ? "offen" : "alle"}`); } catch (err) { status(err.message, true); }
    malen();
    zahlSetzen(daten.zahlen?.offen || 0);
  }

  function filterMalen() {
    const je = daten.zahlen?.je || {};
    $("#vs-filter").innerHTML = AGENTEN.map((a) => {
      const n = a.id ? je[a.id] || 0 : daten.zahlen?.offen || 0;
      return `<button type="button" class="vs-chip${a.id === agent ? " an" : ""}" data-agent="${a.id}" role="tab" aria-selected="${a.id === agent}"><span>${a.icon}</span>${esc(a.name)}${n ? `<b>${n}</b>` : ""}</button>`;
    }).join("");
    const los = $("#vs-los");
    los.hidden = !agent;
    los.textContent = `▶ ${daten.namen?.[agent] || "Agent"} jetzt losschicken`;
  }

  function knoepfe(v) {
    if (v.status !== "neu") return `<span class="vs-erledigt">${esc(STATUS[v.status] || v.status)}${v.erledigt ? ` · ${esc(zeit(v.erledigt))}` : ""}</span>`;
    const u = v.uebernehmen || {};
    const ansehen = v.art === "design" ? `<button type="button" class="ghost small" data-ansehen="${esc(v.id)}">👁 Ansehen</button>` : "";
    return `${ansehen}<button type="button" class="vs-ok" data-uebernehmen="${esc(v.id)}">✓ ${esc(u.knopf || "Übernehmen")}</button><button type="button" class="ghost small" data-verwerfen="${esc(v.id)}">✕ ${v.agent === "doktor" ? "Ausblenden" : "Verwerfen"}</button>`;
  }

  function inhalt(v) {
    const d = v.daten || {};
    if (v.art === "design") {
      return `<div class="vs-design" style="--d-bg:${esc(d.bg)};--d-ak:${esc(d.akzent)};--d-ak2:${esc(d.akzent2)};--d-tx:${esc(d.text)};--d-mu:${esc(d.muted)};--d-glas:${(d.glas || []).join(",")}">
          <div class="vs-mini" aria-hidden="true"><i class="vs-m-side"><i></i><i></i><i></i></i><i class="vs-m-mitte"><i class="vs-m-kreis"></i><i class="vs-m-text">F.R.Ai.D.A.Y</i><i class="vs-m-reihe"><i></i><i></i><i></i></i></i></div>
          <div class="vs-farben">${[["Hintergrund", d.bg], ["Akzent", d.akzent], ["Zweitfarbe", d.akzent2], ["Text", d.text]].map(([n, c]) => `<span><i style="background:${esc(c)}"></i>${n}<small>${esc(c)}</small></span>`).join("")}</div>
        </div>`;
    }
    if (v.art === "modul" && d.probe) return `<div class="vs-probe"><small>Probe in der Sandbox</small>🗣 „${esc(d.beispiel || d.frage || "")}“<br>🤖 ${esc(String(d.probe).replace(/^→\s*/, ""))}</div>${(d.tests || []).length ? `<div class="vs-tests">${d.tests.map((t) => `<span class="${t.ok ? "ok" : "nein"}">${t.ok ? "✓" : "✕"} ${esc(t.name)}</span>`).join("")}</div>` : ""}`;
    if (v.art === "werkstatt" && v.link) return `<a class="vs-link" href="${esc(sicherUrl(v.link))}" target="_blank" rel="noopener">${esc(v.quelle || "Quelle")} ansehen ↗</a>`;
    return "";
  }

  function malen() {
    filterMalen();
    const l = (daten.vorschlaege || []).filter((v) => !agent || v.agent === agent);
    const el = $("#vs-liste");
    if (!l.length) {
      el.innerHTML = `<div class="hf-leer vs-leer">${ansicht === "offen" ? `Gerade keine offenen Vorschläge${agent ? ` von hier` : ""}. Die Agenten arbeiten im Hintergrund weiter${agent ? " – oder schick sie oben gleich los" : ""}.` : "Noch nichts erledigt."}</div>`;
      return;
    }
    el.innerHTML = l.map((v) => `
      <article class="vs-karte vs-${esc(v.agent)}${v.schwere ? ` vs-${esc(v.schwere)}` : ""}${v.status !== "neu" ? " vs-fertig" : ""}" data-id="${esc(v.id)}">
        <header><span class="vs-icon">${ICON[v.agent] || "•"}</span><div><b>${esc(v.titel)}</b><small>${esc(daten.namen?.[v.agent] || v.agent)} · ${esc(zeit(v.at))}${v.schwere === "hoch" ? ' · <em class="vs-dringend">wichtig</em>' : ""}</small></div></header>
        ${v.text ? `<p>${esc(v.text)}</p>` : ""}
        ${inhalt(v)}
        <div class="vs-knoepfe">${knoepfe(v)}</div>
        <div class="vs-ergebnis hidden"></div>
      </article>`).join("");
  }

  // ---------- Design ansehen (ohne zu speichern) ----------
  function ansehen(id) {
    const v = daten.vorschlaege.find((x) => x.id === id);
    if (!v || !window.FridayDesign?.atelierAnsehen) return;
    window.FridayDesign.atelierAnsehen(v.daten);
    vorschau = id;
    bar.querySelector("#vs-vs-text").textContent = `Vorschau: ${v.daten.name}`;
    bar.classList.remove("hidden");
    w.sheet.classList.add("vs-mini-modus");
  }
  function vorschauBeenden({ behalten = false } = {}) {
    if (!vorschau) return;
    if (!behalten) window.FridayDesign?.zurueck();
    vorschau = null;
    bar.classList.add("hidden");
    w.sheet.classList.remove("vs-mini-modus");
  }

  async function uebernehmen(id, knopf) {
    const karte = w.sheet.querySelector(`.vs-karte[data-id="${CSS.escape(id)}"]`);
    if (knopf) { knopf.disabled = true; knopf.textContent = "… läuft"; }
    try {
      const r = await json(`/api/vorschlaege/${encodeURIComponent(id)}/uebernehmen`, { body: {} });
      if (r.art === "design" && r.design) { vorschauBeenden({ behalten: true }); window.FridayDesign?.atelierUebernehmen(r.design); }
      const erg = karte?.querySelector(".vs-ergebnis");
      if (erg) {
        erg.classList.remove("hidden");
        erg.innerHTML = `<p>✓ ${esc(r.text || "Erledigt.")}</p>${r.auftrag ? `<textarea readonly rows="5">${esc(r.auftrag)}</textarea><button type="button" class="ghost small" data-kopieren>📋 Auftrag kopieren</button>` : ""}`;
      }
      karte?.querySelector(".vs-knoepfe")?.remove();
      if (r.geklappt === false && karte) { const n = karte.querySelector(".vs-ergebnis p"); if (n) n.textContent = `⚠ ${r.text}`; }
      try { window.Friday?.say?.(String(r.text || "").split(/(?<=[.!?])\s/)[0]); } catch { /* egal */ }
      const z = Math.max(0, (daten.zahlen?.offen || 1) - 1); zahlSetzen(z);
      if (!r.auftrag) setTimeout(laden, 2500);
    } catch (err) {
      if (knopf) { knopf.disabled = false; knopf.textContent = "✓ Nochmal versuchen"; }
      status(err.message, true);
    }
  }
  async function verwerfen(id) {
    if (vorschau === id) vorschauBeenden();
    try { await json(`/api/vorschlaege/${encodeURIComponent(id)}/verwerfen`, { body: {} }); } catch (err) { status(err.message, true); return; }
    laden();
  }
  async function losschicken() {
    if (!agent) return;
    const b = $("#vs-los");
    b.disabled = true; b.textContent = "… arbeitet";
    try {
      const r = await window.Friday.api(`/api/agents/${encodeURIComponent(agent)}/einsatz`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ eingabe: "" }) });
      const d = await r.json().catch(() => ({}));
      status(d.text || "Fertig.");
    } catch (err) { status(err.message, true); }
    b.disabled = false;
    laden();
  }

  w.sheet.addEventListener("click", (e) => {
    const t = e.target;
    const f = t.closest("[data-agent]"); if (f) { agent = f.dataset.agent; malen(); return; }
    const a = t.closest("[data-ansicht]"); if (a) { ansicht = a.dataset.ansicht; w.$$("[data-ansicht]").forEach((x) => x.classList.toggle("an", x === a)); laden(); return; }
    const an = t.closest("[data-ansehen]"); if (an) { ansehen(an.dataset.ansehen); return; }
    const ue = t.closest("[data-uebernehmen]"); if (ue) { uebernehmen(ue.dataset.uebernehmen, ue); return; }
    const vw = t.closest("[data-verwerfen]"); if (vw) { verwerfen(vw.dataset.verwerfen); return; }
    const k = t.closest("[data-kopieren]");
    if (k) { const ta = k.previousElementSibling; try { navigator.clipboard.writeText(ta.value); k.textContent = "✓ Kopiert"; } catch { ta.select(); } return; }
    if (t.id === "vs-los") losschicken();
  });
  bar.addEventListener("click", (e) => {
    if (e.target.closest("[data-vs-uebernehmen]") && vorschau) { const id = vorschau; uebernehmen(id, w.sheet.querySelector(`[data-uebernehmen="${CSS.escape(id)}"]`)); return; }
    if (e.target.closest("[data-vs-zurueck]")) vorschauBeenden();
  });
  // Fenster zu, während ein Design angesehen wird → zurück zum gespeicherten Look.
  new MutationObserver(() => { if (w.sheet.classList.contains("hidden") && vorschau) vorschauBeenden(); }).observe(w.sheet, { attributes: true, attributeFilter: ["class"] });

  // ---------- Zahl der offenen Vorschläge im Werkzeug-Menü ----------
  function zahlSetzen(n) {
    document.querySelectorAll('[data-target="vorschlaege-open"]').forEach((b) => {
      let z = b.querySelector(".vs-zahl");
      if (!z) { z = document.createElement("b"); z.className = "vs-zahl"; b.appendChild(z); }
      z.textContent = n > 99 ? "99+" : String(n);
      z.hidden = !n;
    });
  }
  async function zahlHolen() {
    if (!window.Friday?.api) return;
    try { const d = await json("/api/vorschlaege"); zahlSetzen(d.zahlen?.offen || 0); } catch { /* nicht angemeldet */ }
  }
  setTimeout(zahlHolen, 4000);
  setInterval(zahlHolen, 10 * 60 * 1000);

  window.FridayVorschlaege = { open: (opts = {}) => w.auf(opts), zu: w.zu, laden };
})();
