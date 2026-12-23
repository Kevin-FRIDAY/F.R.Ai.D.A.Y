// F.R.Ai.D.A.Y – „Was Friday über mich weiß“ (v10.0.0)
// Ein Fenster mit allem, was Friday über dich gespeichert hat: Gedächtnis, Kurzzeit, Projekte, Kennenlernen,
// nebenbei Gelerntes, Profil, Abläufe und Gesprächsverläufe. Jeder Eintrag lässt sich einzeln löschen,
// jeder Bereich auf einmal (mit Rückfrage). Oben: Privatmodus (nichts speichern) und „Nebenbei mitlernen“.
// Öffnen: Sprache „Was weißt du über mich?“ (Aktion "ueber_mich"), Menü → Kommando → Du & Friday, ⌘K.
(() => {
  "use strict";
  const H = window.FridayHelfer;
  if (!H) return;
  const { esc, json } = H;

  const BEREICHE = [
    { art: "gedaechtnis", titel: "🧠 Gedächtnis (dauerhaft)", liste: (b) => b.gedaechtnis, id: (x) => x.id, text: (x) => `${x.symbol} ${x.text}`, klein: (x) => x.bereich },
    { art: "kurzzeit", titel: "⏳ Kurzzeit (vergisst sich von selbst)", liste: (b) => b.kurzzeit, id: (x) => x.id, text: (x) => x.text },
    { art: "kennenlernen", titel: "🧬 Aus dem Kennenlernen", liste: (b) => b.kennenlernen, id: (x) => x.id, text: (x) => `${x.label}: ${x.antwort}` },
    { art: "nebenbei", titel: "👂 Nebenbei gelernt", liste: (b) => b.nebenbei, id: (x) => x.schluessel, text: (x) => x.text },
    { art: "profil", titel: "👤 Profil", liste: (b) => b.profil, id: (x) => x.feld, text: (x) => `${x.label}: ${x.wert}` },
    { art: "projekt", titel: "📁 Projekte", liste: (b) => b.projekte, id: (x) => x.id, text: (x) => `${x.name}${x.aktiv ? " (aktiv)" : ""}`, klein: (x) => `${x.notizen} Notizen` },
    { art: "ablauf", titel: "🔁 Gelernte Abläufe", liste: (b) => b.ablaeufe, id: (x) => x.id, text: (x) => x.name, klein: (x) => `${x.schritte} Schritte` },
    { art: "verlauf", titel: "💬 Gesprächsverläufe", liste: (b) => b.verlauf, id: (x) => x.kanal, text: (x) => KANAL[x.kanal] || x.kanal, klein: (x) => `${x.nachrichten} Nachrichten` },
  ];
  const KANAL = { web: "Dashboard", telegram: "Telegram", siri: "Siri", uhr: "Apple Watch", briefing: "Briefing" };
  let bild = null;

  const w = H.fenster({
    id: "uebermich", titel: "🧠 Was Friday über mich weiß", klasse: "um-box",
    html: `
      <div class="um-oben">
        <button type="button" id="um-privat" class="um-schalter" aria-pressed="false"><b>🔒 Privatmodus</b><small>Nichts speichern</small></button>
        <button type="button" id="um-lernen" class="um-schalter" aria-pressed="true"><b>👂 Nebenbei mitlernen</b><small>Friday merkt sich Kleinigkeiten</small></button>
      </div>
      <p id="um-zahl" class="hf-hinweis"></p>
      <div id="um-liste" class="um-liste"></div>
      <div id="um-status" class="hf-status"></div>`,
    onOpen: () => laden(),
  });
  const $ = (s) => w.$(s);
  const status = (t = "", f = false) => { const s = $("#um-status"); s.textContent = t; s.classList.toggle("fehler", f); };

  async function laden() {
    status("Lade …");
    try { bild = await json("/api/ueber-mich"); status(""); } catch (err) { status(err.message, true); return; }
    malen();
  }

  function malen() {
    const b = bild;
    const p = b.privat || {};
    const pk = $("#um-privat");
    pk.setAttribute("aria-pressed", String(Boolean(p.an)));
    pk.classList.toggle("an", Boolean(p.an));
    pk.querySelector("small").textContent = p.an ? `An${p.bis ? ` bis ${new Date(p.bis).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })}` : ""} – nichts wird gespeichert` : "Aus – tippen zum Einschalten";
    const lk = $("#um-lernen");
    lk.setAttribute("aria-pressed", String(b.mitlernen !== false));
    lk.classList.toggle("an", b.mitlernen !== false);
    lk.querySelector("small").textContent = b.mitlernen !== false ? "An – Friday merkt sich Kleinigkeiten" : "Aus – Friday lernt nichts nebenbei";
    $("#um-zahl").textContent = b.summe ? `Friday kennt dich zu etwa ${b.kennt_prozent || 0} %. ${b.summe} gespeicherte Einträge, ${b.archiv || 0} Fragen in der Datenbank.` : "Friday hat sich noch nichts über dich gemerkt.";
    const html = BEREICHE.map((B) => {
      const liste = B.liste(b) || [];
      if (!liste.length) return "";
      const zeilen = liste.slice(0, 200).map((x) => `<li><span class="um-text">${esc(B.text(x))}${B.klein ? `<small>${esc(B.klein(x) || "")}</small>` : ""}</span><button type="button" class="ghost small um-weg" data-art="${B.art}" data-id="${esc(B.id(x))}" aria-label="Löschen">🗑</button></li>`).join("");
      return `<section class="um-bereich"><header><h3>${B.titel} <b>${liste.length}</b></h3><button type="button" class="ghost small" data-alles="${B.art}">Alle löschen</button></header><ul>${zeilen}</ul></section>`;
    }).join("");
    const gew = b.gewohnheiten ? `<section class="um-bereich"><header><h3>📈 Erkannte Gewohnheiten</h3><button type="button" class="ghost small um-weg" data-art="gewohnheiten" data-id="-">Zurücksetzen</button></header><p class="um-satz">${esc(b.gewohnheiten)}</p></section>` : "";
    $("#um-liste").innerHTML = html + gew || `<p class="hf-hinweis">Noch leer.</p>`;
  }

  w.sheet.addEventListener("click", async (e) => {
    const weg = e.target.closest(".um-weg");
    const alles = e.target.closest("[data-alles]");
    try {
      if (weg) {
        weg.disabled = true;
        const r = await json("/api/ueber-mich/loeschen", { body: { art: weg.dataset.art, id: weg.dataset.id } });
        bild = r.bild; malen(); status("Gelöscht.");
      } else if (alles) {
        // Keine confirm()-Box (Safari im Vollbild zeigt sie nicht richtig): zweimal tippen.
        if (alles.dataset.sicher !== "1") {
          alles.dataset.sicher = "1"; alles.textContent = "Sicher? Nochmal tippen";
          setTimeout(() => { alles.dataset.sicher = ""; alles.textContent = "Alle löschen"; }, 4000);
          return;
        }
        const r = await json("/api/ueber-mich/loeschen", { body: { art: alles.dataset.alles, alles: true } });
        bild = r.bild; malen(); status(`${r.geloescht || 0} Einträge gelöscht.`);
      } else if (e.target.closest("#um-privat")) {
        const an = !bild?.privat?.an;
        await json("/api/privatmodus", { body: { an } });
        await laden();
        window.FridayErweiterung?.chips();
      } else if (e.target.closest("#um-lernen")) {
        bild = await json("/api/ueber-mich/mitlernen", { body: { an: bild?.mitlernen === false } });
        malen();
      }
    } catch (err) { status(err.message, true); }
  });

  window.addEventListener("friday-aktionen", (e) => {
    const a = e.detail?.actions || [];
    if (a.includes("ueber_mich")) { if (!w.offen()) w.auf(); else laden(); }
    if (a.includes("privatmodus") && w.offen()) laden();
  });

  const css = document.createElement("style");
  css.textContent = `
.um-box { max-width: 720px; }
.um-oben { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 8px; }
.um-schalter { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; padding: 10px 12px; border-radius: 12px; text-align: left; cursor: pointer;
  background: rgba(255,255,255,.04); border: 1px solid color-mix(in srgb, var(--cyan, #ff8a1e) 25%, transparent); color: inherit; font: inherit; }
.um-schalter small { opacity: .7; font-size: 12px; }
.um-schalter.an { border-color: var(--cyan, #ff8a1e); box-shadow: 0 0 calc(16px * var(--glow, 1)) color-mix(in srgb, var(--cyan, #ff8a1e) 30%, transparent); }
#um-privat.an { border-color: #7fd1ff; box-shadow: 0 0 16px rgba(127,209,255,.35); }
.um-liste { display: flex; flex-direction: column; gap: 12px; max-height: 62vh; overflow: auto; }
.um-bereich header { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.um-bereich h3 { margin: 0; font-size: 14px; letter-spacing: .04em; }
.um-bereich h3 b { opacity: .6; font-weight: 400; margin-left: 4px; }
.um-bereich ul { list-style: none; margin: 6px 0 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
.um-bereich li { display: flex; align-items: center; gap: 8px; padding: 6px 8px; border-radius: 8px; background: rgba(255,255,255,.03); }
.um-text { flex: 1; min-width: 0; overflow-wrap: anywhere; font-size: 13px; }
.um-text small { display: block; opacity: .55; font-size: 11px; }
.um-satz { font-size: 13px; opacity: .85; margin: 6px 0 0; }
@media (max-width: 600px) { .um-oben { grid-template-columns: 1fr; } }`;
  document.head.appendChild(css);

  window.FridayUeberMich = { oeffne: () => w.auf(), laden };
})();
