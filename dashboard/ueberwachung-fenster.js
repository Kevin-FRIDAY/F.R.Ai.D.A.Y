// Überwachung als Fenster IN Friday (v3.3.0).
// „Friday, starte die Überwachung“ öffnet die Überwachung (Lagezentrale, Kontrollzentrum, Geo-Karte) direkt hier
// statt in einem neuen Tab – so hört Friday weiter zu. Danach „USA“ → die Karte springt hin und rechts erscheint
// die Tiefen-Lage: was das Auswärtige Amt schreibt, was die Lokalpresse meldet, Beben und Katastrophen.
// Nur öffentliche Quellen. Aktionen vom Server: ueberwachung_zentrale, ueberwachung_ort:lat|lng|zoom|Name,
// ueberwachung_suche:Ort, tiefenlage:<Land-id>.
(() => {
  "use strict";
  const F = window.Friday || {};
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const api = (p) => (F.api ? F.api(p) : fetch(p, { headers: { Authorization: `Bearer ${localStorage.getItem("friday_token") || ""}` } }));
  let box = null, rahmen = null, warteschlange = [];

  function bauen(params) {
    box = document.createElement("div");
    box.id = "uew";
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-label", "Überwachung");
    box.innerHTML = `
      <div class="uew-kopf">
        <span class="uew-punkt"></span><b>Überwachung</b><small>nur öffentliche Quellen</small>
        <button type="button" class="uew-tl-knopf" title="Tiefen-Lage ein/aus">◆ Tiefen-Lage</button>
        <button type="button" class="uew-zu" title="Schließen (Esc)" aria-label="Schließen">✕</button>
      </div>
      <div class="uew-koerper">
        <iframe title="Überwachung" allow="geolocation; fullscreen"></iframe>
        <aside class="uew-tl" hidden><div class="uew-tl-inhalt"></div></aside>
      </div>`;
    rahmen = box.querySelector("iframe");
    // v3.7.0: eingebettet=1 → die Zentrale blendet ihre eigenen Reiter aus, die Welt-Zentrale-Leiste oben übernimmt.
    const q = new URLSearchParams({ eingebettet: "1", ...(params || {}) });
    rahmen.src = "/ueberwachung-zentrale/" + (q.toString() ? "?" + q : "");
    rahmen.addEventListener("load", () => {
      // Der Zurück-Pfeil der Zentrale schließt hier einfach das Fenster.
      try {
        rahmen.contentDocument.querySelectorAll('a[href="/"]').forEach((a) => a.addEventListener("click", (e) => { e.preventDefault(); zu(); }));
      } catch {}
      setTimeout(abarbeiten, 300);
    });
    box.querySelector(".uew-zu").addEventListener("click", zu);
    box.querySelector(".uew-tl-knopf").addEventListener("click", () => { const a = box.querySelector(".uew-tl"); a.hidden = !a.hidden; });
    document.body.appendChild(box);
  }

  function zentrale() { try { return rahmen?.contentWindow?.FridayUeberwachung || null; } catch { return null; } }

  function abarbeiten(versuch = 0) {
    const z = zentrale();
    if (!z) { if (versuch < 40) setTimeout(() => abarbeiten(versuch + 1), 150); return; }
    const liste = warteschlange; warteschlange = [];
    for (const [art, wert] of liste) { try { art === "ort" ? z.zeigeOrt(wert) : art === "ansicht" ? z.zeige(wert) : art === "dossier" ? z.dossier(wert) : z.suche(wert); } catch {} }
  }

  function auf(opts = {}) {
    const neu = !box;
    if (neu) {
      const p = {};
      if (opts.ort) Object.assign(p, { lat: opts.ort.lat, lng: opts.ort.lng, zoom: opts.ort.zoom, label: opts.ort.label });
      else if (opts.suche) p.ort = opts.suche;
      if (opts.ansicht) p.ansicht = opts.ansicht;
      bauen(p);
    } else {
      box.hidden = false;
      if (opts.ansicht) { warteschlange.push(["ansicht", opts.ansicht]); abarbeiten(); }
      if (opts.ort) { warteschlange.push(["ort", opts.ort]); abarbeiten(); }
      else if (opts.suche) { warteschlange.push(["suche", opts.suche]); abarbeiten(); }
    }
    document.documentElement.classList.add("uew-offen");
    // v4.2.0 Ein Globus: die Überwachung läuft IM Globus-Fenster – also den Globus mit öffnen.
    if (!window.FridayLage?.offen?.()) window.FridayLage?.open?.({ stumm: true });
    // v4.5.0: Läuft gerade die schwebende Welt-Runde, weicht sie – die Bühne gehört der Überwachung.
    if (window.FridayLageImmersiv?.aktiv) window.FridayLageImmersiv.aus();
    if (opts.tiefe) tiefenlage(opts.tiefe);
    // v4.10.0: Orts-Dossier (dossier_job:<id> / dossier:<id>)
    if (opts.dossier) { warteschlange.push(["dossier", opts.dossier]); if (!neu) abarbeiten(); }
    melde(true, opts.ansicht);
  }

  function zu() {
    if (!box || box.hidden) return;
    box.hidden = true;
    document.documentElement.classList.remove("uew-offen");
    melde(false);
  }

  // v3.7.0: Die Welt-Zentrale (weltzentrale.js) hört mit, damit Lagezentrum und Überwachung EIN Fenster sind.
  function melde(offen, ansicht) {
    try { dispatchEvent(new CustomEvent("friday-uew", { detail: { offen, ansicht: ansicht || zentrale()?.aktiv || null } })); } catch {}
  }
  function tiefenSchalter() { const a = box?.querySelector(".uew-tl"); if (a) a.hidden = !a.hidden; }

  async function tiefenlage(id) {
    const aside = box?.querySelector(".uew-tl");
    if (!aside) return;
    const inhalt = aside.querySelector(".uew-tl-inhalt");
    aside.hidden = false;
    inhalt.innerHTML = `<div class="uew-tl-titel">Tiefen-Lage</div><p class="uew-leise">Ich grabe in Quellen, die nicht jeder liest …</p>`;
    try {
      const r = await api(`/api/tiefenlage/${encodeURIComponent(id)}`);
      if (!r.ok) throw new Error(`Fehler ${r.status}`);
      inhalt.innerHTML = zeichne(await r.json());
    } catch (e) {
      inhalt.innerHTML = `<div class="uew-tl-titel">Tiefen-Lage</div><p class="uew-leise">Gerade nicht erreichbar (${esc(e.message || e)}).</p>`;
    }
  }

  const STUFE = { warnung: ["Reisewarnung", "rot"], teilwarnung: ["Teil-Reisewarnung", "rot"], hinweis: ["Sicherheitshinweis", "gelb"], teilhinweis: ["Teil-Sicherheitshinweis", "gelb"], keine: ["keine Warnung", "gruen"] };
  const zeit = (iso) => { const t = Date.parse(iso || ""); return Number.isFinite(t) ? new Date(t).toLocaleString("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : ""; };
  const gdeltZeit = (s) => { const m = String(s || "").match(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)/); return m ? `${m[3]}.${m[2]}. ${m[4]}:${m[5]}` : ""; };
  const link = (u, t) => /^https?:\/\//.test(u || "") ? `<a href="${esc(u)}" target="_blank" rel="noopener">${t}</a>` : t;

  function zeichne(d) {
    const teile = [`<div class="uew-tl-titel">${esc(d.land?.flag || "")} ${esc(d.land?.name || "")}<small>Tiefen-Lage</small></div>`];
    if (d.aa) {
      const [txt, farbe] = STUFE[d.aa.stufe] || [d.aa.text || "", "gelb"];
      teile.push(`<section><h4>Auswärtiges Amt <span class="uew-chip ${farbe}">${esc(txt)}</span></h4>
        ${d.aa.aktuelles ? `<p>${esc(d.aa.aktuelles)}</p>` : ""}${d.aa.kriminalitaet ? `<p class="uew-leise">Kriminalität: ${esc(d.aa.kriminalitaet)}</p>` : ""}
        <p class="uew-quelle">${link(d.aa.link, "Quelle: Auswärtiges Amt")}${d.aa.stand ? ` · Stand ${esc(zeit(d.aa.stand))}` : ""}</p></section>`);
    }
    if (d.stabilitaet) teile.push(`<section><h4>Fridays Stabilitäts-Wert</h4><p><b>${esc(d.stabilitaet.wert)}</b> von 100 · ${esc(d.stabilitaet.stufe)}</p></section>`);
    if (d.katastrophen?.length) teile.push(`<section><h4>Katastrophen (GDACS)</h4><ul>${d.katastrophen.map((k) => `<li>${link(k.bericht, esc(`${k.titel} ${k.name}`))} <span class="uew-chip ${k.stufe === "Red" ? "rot" : k.stufe === "Orange" ? "gelb" : "gruen"}">${esc(k.stufe)}</span></li>`).join("")}</ul></section>`);
    if (d.beben?.length) teile.push(`<section><h4>Erdbeben, 48 Std. (USGS)</h4><ul>${d.beben.map((b) => `<li>M ${esc(String(b.staerke).replace(".", ","))} · ${esc(b.ort)} <span class="uew-leise">${esc(zeit(b.zeit))}</span></li>`).join("")}</ul></section>`);
    teile.push(`<section><h4>Lokalpresse, die kaum einer liest</h4>${d.lokal?.length
      ? `<ul>${d.lokal.map((l) => `<li>${link(l.url, esc(l.titel))}<span class="uew-leise"> · ${esc(l.quelle)}${l.sprache ? ` · ${esc(l.sprache)}` : ""}${l.zeit ? ` · ${esc(gdeltZeit(l.zeit))}` : ""}</span></li>`).join("")}</ul>`
      : `<p class="uew-leise">Gerade keine Krisen-Meldungen aus der Lokalpresse (oder GDELT lässt mich kurz warten).</p>`}</section>`);
    teile.push(`<p class="uew-quelle">Quellen: ${esc((d.quellen || []).join(" · "))}. Alles öffentlich.</p>`);
    return teile.join("");
  }

  addEventListener("keydown", (e) => { if (e.key === "Escape" && box && !box.hidden) zu(); });

  addEventListener("friday-aktionen", (e) => {
    const acts = (e.detail?.actions || []).filter((x) => typeof x === "string");
    const hat = (p) => acts.find((a) => a === p || a.startsWith(p + ":"));
    if (hat("modus:aus")) { zu(); return; }
    const o = hat("ueberwachung_ort"), s = hat("ueberwachung_suche"), t = hat("tiefenlage"), dj = hat("dossier_job"), di = hat("dossier");
    if (!hat("ueberwachung_zentrale") && !o && !s && !t && !dj && !di) return;
    const opts = {};
    if (dj) { opts.dossier = "job:" + dj.slice("dossier_job:".length); opts.ansicht = "dossier"; }
    else if (di && di.startsWith("dossier:")) { opts.dossier = "id:" + di.slice("dossier:".length); opts.ansicht = "dossier"; }
    if (o) {
      const [lat, lng, zoom, ...name] = o.slice("ueberwachung_ort:".length).split("|");
      opts.ort = { lat: Number(lat), lng: Number(lng), zoom: Number(zoom) || 6, label: name.join(" ") || "Ort von Friday" };
    } else if (s) opts.suche = s.slice("ueberwachung_suche:".length);
    if (t) opts.tiefe = t.slice("tiefenlage:".length);
    auf(opts);
  });

  window.FridayUeberwachungFenster = Object.freeze({ auf, zu, tiefenSchalter, get offen() { return Boolean(box && !box.hidden); } });

  const st = document.createElement("style");
  st.textContent = `
/* v4.2.0 Ein Globus: Schwebefenster ÜBER dem Globus, der dahinter sichtbar bleibt. */
#uew { position: fixed; inset: calc(var(--wz-h, 52px) + 12px) 14px 14px 14px; z-index: 9000; display: flex; flex-direction: column;
  background: rgba(5, 8, 12, .82); border: 1px solid rgba(255, 255, 255, .09); border-radius: 18px;
  box-shadow: 0 18px 60px rgba(0, 0, 0, .5); backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); overflow: hidden; }
@media (max-width: 700px) { #uew { inset: calc(var(--wz-h, 52px) + 8px) 8px calc(8px + env(safe-area-inset-bottom, 0px)) 8px; border-radius: 14px; } }
#uew[hidden] { display: none; }
#uew .uew-kopf { display: flex; align-items: center; gap: 10px; padding: 8px 12px; padding-top: max(8px, env(safe-area-inset-top));
  border-bottom: 1px solid color-mix(in srgb, var(--cyan, #ff8a1e) 45%, transparent); color: #fff; font-size: 14px; }
#uew .uew-kopf small { color: rgba(255,255,255,.55); font-size: 11px; letter-spacing: .08em; }
#uew .uew-punkt { width: 9px; height: 9px; border-radius: 50%; background: #ff4d6d; box-shadow: 0 0 10px #ff4d6d; animation: uewPuls 1.6s infinite; }
@keyframes uewPuls { 50% { opacity: .35; } }
#uew .uew-tl-knopf { margin-left: auto; }
#uew .uew-kopf button { background: rgba(255,138,30,.12); color: var(--cyan, #ff8a1e); border: 1px solid color-mix(in srgb, var(--cyan, #ff8a1e) 50%, transparent);
  border-radius: 10px; padding: 6px 10px; font: inherit; font-size: 13px; cursor: pointer; }
#uew .uew-koerper { flex: 1; display: flex; min-height: 0; }
#uew iframe { flex: 1; border: 0; min-width: 0; background: #090d12; }
#uew .uew-tl { width: 340px; overflow: auto; border-left: 1px solid color-mix(in srgb, var(--cyan, #ff8a1e) 35%, transparent);
  background: linear-gradient(180deg, rgba(255,138,30,.07), rgba(0,0,0,.2)); color: #e9edf2; padding: 12px 14px 24px; font-size: 13px; line-height: 1.45; }
#uew .uew-tl[hidden] { display: none; }
#uew .uew-tl-titel { font-size: 17px; font-weight: 700; color: #fff; margin-bottom: 8px; text-shadow: 0 0 12px color-mix(in srgb, var(--cyan, #ff8a1e) 60%, transparent); }
#uew .uew-tl-titel small { display: block; font-size: 10px; font-weight: 600; letter-spacing: .2em; text-transform: uppercase; color: var(--cyan, #ff8a1e); }
#uew section { margin: 12px 0; padding: 10px; border: 1px solid rgba(255,255,255,.08); border-radius: 12px; background: rgba(255,255,255,.03); }
#uew h4 { margin: 0 0 6px; font-size: 11px; letter-spacing: .14em; text-transform: uppercase; color: var(--cyan, #ff8a1e); display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
#uew p { margin: 4px 0; } #uew ul { margin: 0; padding-left: 16px; } #uew li { margin: 5px 0; }
#uew a { color: #ffd3a8; text-decoration: none; } #uew a:hover { text-decoration: underline; }
#uew .uew-leise { color: rgba(233,237,242,.6); font-size: 12px; }
#uew .uew-quelle { color: rgba(233,237,242,.5); font-size: 11px; }
#uew .uew-chip { font-size: 10px; letter-spacing: .06em; padding: 2px 7px; border-radius: 99px; text-transform: none; }
#uew .uew-chip.rot { background: rgba(255,60,80,.2); color: #ff7a8c; } #uew .uew-chip.gelb { background: rgba(255,200,60,.18); color: #ffd36b; } #uew .uew-chip.gruen { background: rgba(60,220,140,.16); color: #6be3a5; }
@media (max-width: 900px) {
  #uew .uew-koerper { flex-direction: column; }
  #uew .uew-tl { width: auto; max-height: 42vh; border-left: 0; border-top: 1px solid color-mix(in srgb, var(--cyan, #ff8a1e) 35%, transparent); padding-bottom: max(24px, env(safe-area-inset-bottom)); }
  #uew .uew-kopf small { display: none; }
}`;
  document.head.appendChild(st);
})();
