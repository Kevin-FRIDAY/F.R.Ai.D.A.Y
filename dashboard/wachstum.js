// F.R.Ai.D.A.Y – Wissens-Wachstum (v5.7.0): Friday lernt jeden Tag 1 % dazu, in 20 Bereichen.
// Öffnen: Werkzeug-Menü → Wissens-Wachstum, Knopf in Fridays Datenbank, oder per Sprache
// „Friday, wie viel hast du heute gelernt?“ / „Friday, lern jetzt“. Alle Zahlen kommen aus /api/wachstum.
(() => {
  "use strict";
  const F = window.Friday || {};
  const api = F.api;
  if (!api || window.__fridayWachstum) return;
  window.__fridayWachstum = true;
  const esc = F.escapeHtml || ((s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])));
  const zahl = (n) => Number(n || 0).toLocaleString("de-DE");
  const proz = (n, d = 2) => `${Number(n || 0).toLocaleString("de-DE", { minimumFractionDigits: 0, maximumFractionDigits: d })} %`;
  const datum = (t) => (t ? new Date(`${t}T12:00:00`).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" }) : "");

  const css = document.createElement("style");
  css.textContent = `
.ww-box { width: min(1180px, 100%); }
.ww-top { gap: 12px; align-items: center; }
.ww-unter { font: 500 12.5px ui-monospace, Menlo, monospace; color: var(--cyan); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ww-held { display: grid; grid-template-columns: 170px 1fr; gap: 18px; align-items: center; padding: 14px 16px; margin-bottom: 12px; border-radius: 22px;
  border: 1px solid var(--u-rand, rgba(255,138,30,.55)); background: radial-gradient(ellipse at 15% 50%, color-mix(in srgb, var(--cyan) 16%, transparent), transparent 60%), linear-gradient(180deg, rgba(28,16,6,.85), rgba(10,7,4,.9));
  box-shadow: 0 0 34px color-mix(in srgb, var(--cyan) 14%, transparent), inset 0 0 40px rgba(255,138,30,.05); }
.ww-ring { position: relative; width: 160px; height: 160px; }
.ww-ring svg { width: 100%; height: 100%; transform: rotate(-90deg); }
.ww-ring .bg { fill: none; stroke: rgba(255,138,30,.14); stroke-width: 10; }
.ww-ring .fg { fill: none; stroke: var(--cyan); stroke-width: 10; stroke-linecap: round; filter: drop-shadow(0 0 6px var(--cyan)); transition: stroke-dashoffset .8s ease; }
.ww-ring .fg.voll { stroke: #38e08c; filter: drop-shadow(0 0 7px #38e08c); }
.ww-ring div { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; }
.ww-ring b { font: 700 30px var(--font-head, var(--font)); color: #fff; text-shadow: 0 0 14px var(--cyan); }
.ww-ring small { font-size: 11px; color: var(--muted); letter-spacing: .06em; }
.ww-ring em { font-style: normal; font-size: 12px; color: var(--cyan); margin-top: 2px; }
.ww-rechts { min-width: 0; display: flex; flex-direction: column; gap: 10px; }
.ww-kacheln { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
.ww-k { padding: 8px 10px; border-radius: 12px; border: 1px solid var(--u-rand-soft, rgba(255,138,30,.3)); background: var(--u-karte, rgba(255,138,30,.06)); min-width: 0; }
.ww-k small { display: block; font-size: 10px; letter-spacing: .08em; color: var(--muted); text-transform: uppercase; }
.ww-k b { display: block; font: 700 19px var(--font-ui, var(--font)); color: var(--cyan); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ww-k em { display: block; font-style: normal; font-size: 10.5px; opacity: .7; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ww-knoepfe { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.ww-schalter { display: inline-flex; align-items: center; gap: 8px; font-size: 13px; cursor: pointer; }
.ww-schalter input { accent-color: var(--cyan); width: 18px; height: 18px; }
.ww-status { font-size: 12px; color: var(--muted); }
.ww-status.ok { color: #38e08c; } .ww-status.fehler { color: var(--bad, #ff5d6c); }
.ww-tage { display: flex; align-items: flex-end; gap: 3px; height: 54px; padding-top: 4px; border-bottom: 1px solid rgba(255,138,30,.25); }
.ww-tage i { position: relative; flex: 1; min-height: 2px; border-radius: 2px 2px 0 0; background: linear-gradient(180deg, #ffb066, rgba(255,138,30,.35)); }
.ww-tage i.voll { background: linear-gradient(180deg, #8dffc2, rgba(56,224,140,.45)); box-shadow: 0 0 6px rgba(56,224,140,.4); }
.ww-tage i.heute { outline: 1px solid #fff; }
.ww-h { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; margin: 6px 2px 8px; font: 700 11.5px var(--font-head, var(--font)); letter-spacing: .2em; color: #fff; text-shadow: 0 0 10px color-mix(in srgb, var(--cyan) 70%, transparent); }
.ww-h span { font: 500 11px var(--font-ui, var(--font)); letter-spacing: .02em; color: var(--muted); text-shadow: none; }
.ww-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(215px, 1fr)); gap: 9px; margin-bottom: 12px; }
.ww-b { position: relative; padding: 10px 12px; border-radius: 14px; border: 1px solid var(--u-rand-soft, rgba(255,138,30,.3)); background: linear-gradient(180deg, rgba(255,138,30,.08), rgba(0,0,0,.25)); min-width: 0; }
.ww-b.aus { opacity: .45; }
.ww-b h4 { margin: 0 0 6px; display: flex; align-items: center; gap: 7px; font: 650 13.5px var(--font-ui, var(--font)); color: #fff; }
.ww-b h4 span { font-size: 16px; }
.ww-b h4 small { margin-left: auto; font: 500 11px var(--font-ui, var(--font)); color: var(--cyan); }
.ww-balken { height: 6px; border-radius: 4px; background: rgba(255,138,30,.14); overflow: hidden; }
.ww-balken i { display: block; height: 100%; border-radius: 4px; background: linear-gradient(90deg, var(--cyan), #ffd08a); box-shadow: 0 0 8px var(--cyan); transition: width .6s ease; }
.ww-balken.voll i { background: linear-gradient(90deg, #38e08c, #b6ffd8); box-shadow: 0 0 8px #38e08c; }
.ww-b p { margin: 6px 0 0; font-size: 11.5px; line-height: 1.4; opacity: .85; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.ww-b .ww-rat { font-size: 10px; letter-spacing: .04em; color: #ffe28a; opacity: .8; }
.ww-b label { position: absolute; top: 9px; right: 10px; }
.ww-b label input { accent-color: var(--cyan); }
.ww-b h4 small { margin-right: 22px; }
.ww-neu { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 8px; }
.ww-n { padding: 9px 11px; border-radius: 12px; background: rgba(255,138,30,.06); border: 1px solid rgba(255,138,30,.18); min-width: 0; }
.ww-n b { display: block; font-size: 13px; color: #fff; }
.ww-n p { margin: 3px 0 0; font-size: 12px; line-height: 1.45; opacity: .85; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
.ww-n a { font-size: 11px; color: var(--cyan); }
.ww-fuss { margin-top: 12px; font-size: 12px; }
@media (max-width: 900px) {
  .ww-held { grid-template-columns: 1fr; justify-items: center; text-align: center; }
  .ww-rechts { width: 100%; }
  .ww-kacheln { grid-template-columns: 1fr 1fr; }
  .ww-knoepfe { justify-content: center; }
  .ww-grid, .ww-neu { grid-template-columns: 1fr; }
}`;
  document.head.appendChild(css);

  const sheet = document.createElement("section");
  sheet.id = "wachstum";
  sheet.className = "sheet hidden";
  sheet.setAttribute("aria-label", "Wissens-Wachstum");
  sheet.innerHTML = `<div class="panel sheet-box ww-box">
      <header class="sheet-top ww-top"><h2>🌱 Wissens-Wachstum</h2><span id="ww-unter" class="ww-unter">Lade …</span><button id="ww-x" class="ghost small" aria-label="Schließen">✕</button></header>
      <div class="ww-held">
        <div class="ww-ring"><svg viewBox="0 0 120 120"><circle class="bg" cx="60" cy="60" r="52"/><circle id="ww-ring" class="fg" cx="60" cy="60" r="52" stroke-dasharray="326.7" stroke-dashoffset="326.7"/></svg>
          <div><small>HEUTE</small><b id="ww-heute">–</b><em id="ww-heute-ziel"></em></div></div>
        <div class="ww-rechts">
          <div id="ww-kacheln" class="ww-kacheln"></div>
          <div class="ww-knoepfe">
            <label class="ww-schalter"><input id="ww-an" type="checkbox"> Jeden Tag automatisch lernen</label>
            <button id="ww-los" class="chip" type="button">⚡ Jetzt lernen</button>
            <span id="ww-status" class="ww-status"></span>
          </div>
          <div><div class="ww-h">LETZTE 30 TAGE <span id="ww-tage-info"></span></div><div id="ww-tage" class="ww-tage" aria-label="Gelernt pro Tag"></div></div>
        </div>
      </div>
      <div class="ww-h">BEREICHE <span id="ww-b-info"></span></div>
      <div id="ww-grid" class="ww-grid"></div>
      <div class="ww-h">ZULETZT GELERNT <span>antippen öffnet die Quelle</span></div>
      <div id="ww-neu" class="ww-neu"><span class="muted">–</span></div>
      <p class="muted ww-fuss">Friday lernt jede Stunde ein Stück, bis sie heute 1 % mehr weiß als heute früh. Quelle ist die deutsche Wikipedia (frei, CC BY-SA 4.0), mit Link zu jedem Eintrag. Kostenlos, ohne Claude-Guthaben. Bei Gesundheit, Ernährung, Finanzen, Recht und Psychologie ist das Allgemeinwissen und ersetzt keinen Arzt, keine Beratung und keinen Anwalt. Gespeichert auf deinem Mac (server/data/lexikon-gelernt.json), Updates löschen nichts. Frag einfach: „Friday, was hast du über Gesundheit gelernt?“</p>
    </div>`;
  document.getElementById("app")?.appendChild(sheet) || document.body.appendChild(sheet);
  // Unsichtbarer Knopf für Werkzeug-Menü (data-target) und Sprachaktion "oeffne:wachstum-open"
  const trigger = document.createElement("button");
  trigger.id = "wachstum-open"; trigger.className = "hidden"; trigger.setAttribute("aria-hidden", "true"); trigger.tabIndex = -1;
  document.body.appendChild(trigger);

  const $ = (id) => document.getElementById(id);
  let daten = null, timer = null;

  function zeichnen() {
    const d = daten; if (!d) return;
    const h = d.heute;
    const anteil = Math.min(1, h.ziel ? h.neu / h.ziel : 0);
    $("ww-ring").style.strokeDashoffset = String(326.7 * (1 - anteil));
    $("ww-ring").classList.toggle("voll", anteil >= 1);
    $("ww-heute").textContent = `+${proz(h.prozent)}`;
    $("ww-heute-ziel").textContent = `${zahl(h.neu)} / ${zahl(h.ziel)} Einträge`;
    $("ww-unter").textContent = d.laeuft ? "Lernt gerade …" : anteil >= 1 ? "✓ Tagesziel erreicht" : `Ziel heute: +1 % (${zahl(h.ziel)} Einträge)`;
    $("ww-kacheln").innerHTML = [
      ["Wissen gesamt", zahl(d.gesamt), "Lexikon-Einträge"],
      ["Seit Start", `+${proz(d.seitProzent, 1)}`, `seit ${datum(d.seit)}`],
      ["Neu gelernt", zahl(d.wachstumGelernt), "in 20 Bereichen"],
      ["Serie", `${zahl(d.serie)} ${d.serie === 1 ? "Tag" : "Tage"}`, "Ziel in Folge erreicht"],
    ].map(([a, b, c]) => `<div class="ww-k"><small>${esc(a)}</small><b>${esc(b)}</b><em>${esc(c)}</em></div>`).join("");
    $("ww-an").checked = !!d.an;
    // 30 Tage
    const tage = d.tage || [];
    const max = Math.max(1, ...tage.map((t) => Math.max(t.neu, t.ziel)));
    $("ww-tage").innerHTML = tage.map((t) => `<i class="${t.neu >= t.ziel ? "voll" : ""}${t.tag === h.tag ? " heute" : ""}" style="height:${Math.max(3, Math.round((t.neu / max) * 100))}%" title="${esc(datum(t.tag))}: ${zahl(t.neu)} von ${zahl(t.ziel)} (+${esc(proz(t.prozent))})"></i>`).join("");
    const erreicht = tage.filter((t) => t.neu >= t.ziel).length;
    $("ww-tage-info").textContent = tage.length ? `${erreicht} von ${tage.length} Tagen Ziel erreicht` : "";
    // Bereiche
    const an = d.bereiche.filter((b) => b.an).length;
    $("ww-b-info").textContent = `${an} von ${d.bereiche.length} an · je ${zahl(h.zielProBereich)} pro Tag`;
    $("ww-grid").innerHTML = d.bereiche.map((b) => {
      const p = Math.min(100, Math.round((b.heute / Math.max(1, b.ziel)) * 100));
      const z = b.zuletzt[0];
      return `<div class="ww-b${b.an ? "" : " aus"}">
        <label title="${b.an ? "Bereich ausschalten" : "Bereich einschalten"}"><input type="checkbox" data-bereich="${esc(b.id)}"${b.an ? " checked" : ""}></label>
        <h4><span>${esc(b.icon)}</span>${esc(b.name)}<small>${zahl(b.gesamt)}</small></h4>
        <div class="ww-balken${p >= 100 ? " voll" : ""}" title="Heute ${b.heute} von ${b.ziel}"><i style="width:${b.an ? p : 0}%"></i></div>
        <p>${z ? `Neu: <b>${esc(z.titel)}</b>${b.zuletzt[1] ? `, ${esc(b.zuletzt[1].titel)}` : ""}` : '<span class="muted">Noch nichts gelernt</span>'}</p>
        ${b.hinweis ? '<span class="ww-rat">Allgemeinwissen, kein Rat-Ersatz</span>' : ""}
      </div>`;
    }).join("");
    // Neueste
    $("ww-neu").innerHTML = d.neueste.length ? d.neueste.map((e) => `<div class="ww-n"><b>${esc(e.icon)} ${esc(e.titel)}</b><p>${esc(e.text)}</p>${/^https:\/\//.test(e.link || "") ? `<a href="${esc(e.link)}" target="_blank" rel="noopener">Wikipedia ↗</a>` : ""}</div>`).join("") : '<span class="muted">Noch nichts – tippe auf „Jetzt lernen“ oder warte auf den nächsten automatischen Lauf.</span>';
  }

  async function laden() {
    try {
      const r = await api("/api/wachstum");
      if (!r.ok) throw new Error();
      daten = await r.json();
      zeichnen();
    } catch { $("ww-unter").textContent = "Konnte nicht geladen werden."; }
  }

  const status = (t, art = "") => { const s = $("ww-status"); s.textContent = t; s.className = `ww-status ${art}`; };

  $("ww-los").addEventListener("click", async () => {
    const b = $("ww-los"); b.disabled = true; status("Lerne aus der Wikipedia …");
    try {
      const r = await api("/api/wachstum/lernen", { method: "POST", body: "{}" });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || `Fehler ${r.status}`);
      status(j.text || "Fertig.", "ok");
    } catch (err) { status(err.message || "Hat nicht geklappt.", "fehler"); }
    b.disabled = false; laden();
  });
  async function einstellen(body) {
    try {
      const r = await api("/api/wachstum/einstellen", { method: "POST", body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { status(j.error || "Ging nicht.", "fehler"); return laden(); }
      daten = j; zeichnen();
    } catch { status("Ging nicht.", "fehler"); }
  }
  $("ww-an").addEventListener("change", (e) => einstellen({ an: e.target.checked }));
  $("ww-grid").addEventListener("change", (e) => { const i = e.target.closest("input[data-bereich]"); if (i) einstellen({ bereich: i.dataset.bereich, bereichAn: i.checked }); });

  function offen() { return !sheet.classList.contains("hidden"); }
  function oeffnen() {
    sheet.classList.remove("hidden");
    document.querySelector("#menu-pop")?.classList.add("hidden");
    status("");
    laden();
    clearInterval(timer);
    timer = setInterval(() => { if (offen() && !document.hidden) laden(); }, 15000);
  }
  function schliessen() { sheet.classList.add("hidden"); clearInterval(timer); timer = null; }
  $("ww-x").addEventListener("click", schliessen);
  trigger.addEventListener("click", oeffnen);
  sheet.addEventListener("click", (e) => { if (e.target === sheet) schliessen(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && offen()) schliessen(); });

  // Knopf in Fridays Datenbank (Kopfzeile)
  const dbKopf = $("db-kopfzeile"); // v9.5.0: Datenbank-Reiter im System-Fenster
  if (dbKopf && !$("db-wachstum")) {
    const k = document.createElement("button");
    k.id = "db-wachstum"; k.className = "chip"; k.type = "button"; k.textContent = "🌱 Wachstum";
    k.title = "Wie viel Friday jeden Tag dazulernt";
    k.addEventListener("click", oeffnen);
    dbKopf.appendChild(k);
  }

  window.FridayWachstum = { open: oeffnen, close: schliessen, offen };
})();
