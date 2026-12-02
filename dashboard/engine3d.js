// Friday 3D-Engine (v2.6.0, seit v2.9.0 70 Programme) – Fenster in der Werkstatt: Projekte, Programme, Programmauswahl.
// Zeigt nur, was wirklich gerechnet wurde. Nichts wird als „freigegeben“ dargestellt.
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const panel = $("engine3d"), openBtn = $("engine3d-open");
  if (!panel || !openBtn || !window.Friday?.api) return;
  const api = window.Friday.api;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = String(text); return e; };
  let daten = null, tab = "projekte", aktuell = null, timer = null, blobUrls = [];

  const STATUS = {
    installiert: ["ok", "✅"], installierbar: ["frei", "⬇"], fehlt: ["fehlt", "○"], konto: ["konto", "🔑"], browser: ["konto", "🌐"],
    nicht_mac: ["nein", "⛔"], eingeschraenkt: ["warn", "⚠︎"], nicht_kompatibel: ["warn", "⚠︎"], installiert_gerade: ["laeuft", "⏳"],
  };
  const FRIDAY = { rechnet: "Friday rechnet selbst", oeffnen: "Friday erkennt & öffnet", konto: "Konto/Cloud – nicht eingebaut", browser: "nur Browser", nicht_mac: "läuft nicht auf dem Mac", eingeschraenkt: "nur über Umwege", nicht_kompatibel: "derzeit nicht nutzbar" };

  function zeigeTab(t) {
    tab = t;
    panel.querySelectorAll(".e3d-tab").forEach((b) => b.classList.toggle("an", b.dataset.tab === t));
    panel.querySelectorAll(".e3d-seite").forEach((s) => s.classList.toggle("hidden", s.dataset.seite !== t));
    if (t === "projekte" && !aktuell) zeigeListe();
  }
  async function lade() {
    try { daten = await (await api("/api/engine3d")).json(); } catch { $("e3d-status").textContent = "3D-Engine nicht erreichbar."; return; }
    $("e3d-zaehler").textContent = `${daten.zaehler.installiert}/${daten.zaehler.gesamt} installiert · ${daten.zaehler.rechnet} rechnen echt`;
    $("e3d-status").textContent = daten.macOnline ? (daten.scan ? `Mac verbunden · zuletzt erkannt ${new Date(daten.scan.zeit).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" })}` : "Mac verbunden · Programme noch nicht erkannt") : "Mac nicht verbunden – Friday kann gerade nichts rechnen.";
    zeichneProgramme();
    if (tab === "projekte") aktuell ? await zeigeProjekt(aktuell, true) : zeigeListe();
    planePolling();
  }
  function planePolling() {
    clearTimeout(timer);
    if (panel.classList.contains("hidden")) return;
    const laeuft = (daten?.projekte || []).some((p) => p.laeuft) || (daten?.programme || []).some((p) => p.status === "installiert_gerade");
    if (laeuft) timer = setTimeout(lade, 3000);
  }
  function oeffnen() {
    panel.classList.remove("hidden"); openBtn.setAttribute("aria-expanded", "true");
    $("werkstatt-quellen")?.classList.add("hidden");
    lade().then(() => { if (daten && !daten.scan && daten.macOnline) erkennen(); });
  }
  function schliessen() { panel.classList.add("hidden"); openBtn.setAttribute("aria-expanded", "false"); clearTimeout(timer); }

  // ---------------- Programme
  function zeichneProgramme() {
    const box = $("e3d-programme");
    box.replaceChildren();
    for (const bereich of daten.bereiche) {
      const kopf = el("div", "wq-abschnitt"); kopf.append(el("b", null, bereich.toUpperCase()));
      const liste = daten.programme.filter((p) => p.bereich === bereich);
      kopf.append(el("span", null, `${liste.filter((p) => p.status === "installiert").length}/${liste.length}`));
      const grid = el("div", "e3d-grid");
      for (const p of liste) grid.append(karte(p));
      box.append(kopf, grid);
    }
  }
  function karte(p) {
    const [cls, icon] = STATUS[p.status] || ["fehlt", "○"];
    const k = el("article", `e3d-prog s-${cls}`);
    const h = el("div", "e3d-prog-kopf");
    h.append(el("b", null, `${p.nr}. ${p.name}`), el("span", `e3d-chip c-${cls}`, `${icon} ${p.text}`));
    k.append(h);
    k.append(el("small", null, `${p.lizenz} · ${p.kosten}`));
    if (p.zweck) k.append(el("small", "e3d-zweck", p.zweck));
    k.append(el("p", "e3d-kann", p.kann));
    const meta = el("div", "e3d-meta");
    meta.append(el("span", `e3d-friday f-${p.friday}`, FRIDAY[p.friday] || p.friday), el("span", null, `Schnittstelle: ${p.automatisierung}`), el("span", null, `Formate: ${p.formate.join(", ")}`));
    if (p.hinweis) meta.append(el("span", null, p.hinweis));
    if (p.installJob?.status === "fehler") meta.append(el("span", "e3d-fehler", `Installation fehlgeschlagen: ${p.installJob.meldung || ""}`));
    k.append(meta);
    const fuss = el("div", "wq-source-foot");
    if (p.status === "installierbar") {
      const b = el("button", "wq-build", "⬇ Installieren (kostenlos)");
      b.type = "button";
      b.addEventListener("click", async () => {
        if (!b.dataset.sicher) { b.dataset.sicher = "1"; b.textContent = `Wirklich installieren? Braucht ${p.install?.groesse || "Speicher"}`; return; }
        b.disabled = true; b.textContent = "Startet …";
        const r = await (await api("/api/engine3d/install", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: p.id }) })).json().catch(() => ({}));
        if (!r.ok) { b.textContent = r.error || "Fehlgeschlagen"; return; }
        lade();
      });
      fuss.append(b);
    }
    if (/^https:\/\//.test(p.url)) { const a = el("a", "wq-link", "Website ↗"); a.href = p.url; a.target = "_blank"; a.rel = "noopener noreferrer"; fuss.append(a); }
    else if (p.url) { const a = el("a", "wq-link", "Website ↗"); a.href = p.url; a.target = "_blank"; a.rel = "noopener noreferrer"; fuss.append(a); }
    k.append(fuss);
    return k;
  }
  async function erkennen() {
    const b = $("e3d-erkennen"); b.disabled = true; b.textContent = "Erkenne …";
    $("e3d-status").textContent = `Friday sucht auf dem Mac nach den ${daten?.zaehler?.gesamt || 70} Programmen …`;
    try {
      const r = await (await api("/api/engine3d/scan", { method: "POST" })).json();
      if (!r.ok) $("e3d-status").textContent = r.error || "Erkennung fehlgeschlagen.";
    } catch { $("e3d-status").textContent = "Erkennung fehlgeschlagen."; }
    b.disabled = false; b.textContent = "↻ Neu erkennen";
    await lade();
  }

  // ---------------- Projekte
  function zeigeListe() {
    aktuell = null;
    const box = $("e3d-projekt"); box.replaceChildren();
    const neu = el("button", "werkstatt-go e3d-neu", "＋ Aktuelles Werkstatt-Modell als Projekt übernehmen");
    neu.type = "button";
    neu.addEventListener("click", async () => {
      neu.disabled = true; neu.textContent = "Lege Projekt an …";
      const r = await (await api("/api/engine3d/projekte", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" })).json().catch(() => ({ error: "Fehlgeschlagen." }));
      if (!r.ok) { neu.disabled = false; neu.textContent = r.error || "Fehlgeschlagen"; return; }
      aktuell = r.projekt.id;
      await lade();
    });
    box.append(neu, el("p", "e3d-leise", `Projekte liegen auf dem Mac in ${daten?.ordner || "~/Friday-Werkstatt"}/Projekte. Jede Änderung wird als Version gesichert.`));
    const liste = daten?.projekte || [];
    if (!liste.length) { box.append(el("p", "wq-empty", "Noch keine Projekte. Bau in der Werkstatt etwas (z. B. „bau mir eine Turbine“) und übernimm es hier.")); return; }
    for (const p of liste) {
      const k = el("button", "e3d-pkarte"); k.type = "button";
      k.append(el("b", null, p.name), el("small", null, `${p.art} · ${p.teile} Teile${p.abmessungen_mm ? ` · ${p.abmessungen_mm.map((x) => Math.round(x)).join(" × ")} mm` : ""}`), el("span", `e3d-chip ${chipKlasse(p.status)}`, p.laeuft ? `⏳ rechnet (${p.laeuft})` : p.status));
      k.addEventListener("click", () => zeigeProjekt(p.id));
      box.append(k);
    }
  }
  const chipKlasse = (s) => (/befund|fehl/i.test(s) ? "c-warn" : /geprüft/.test(s) ? "c-ok" : "c-fehlt");
  const zahl = (x, d = 1) => (x == null ? "–" : Number(x).toLocaleString("de-DE", { maximumFractionDigits: d }));
  const progStatus = (id) => daten?.programme?.find((p) => p.id === id);

  async function holeBlob(id, pfad) {
    const r = await api(`/api/engine3d/projekte/${encodeURIComponent(id)}/datei?pfad=${encodeURIComponent(pfad)}`);
    if (!r.ok) throw new Error("Datei fehlt");
    const u = URL.createObjectURL(await r.blob()); blobUrls.push(u); return u;
  }

  async function zeigeProjekt(id, still = false) {
    let pr;
    try { const r = await api(`/api/engine3d/projekte/${encodeURIComponent(id)}`); if (!r.ok) throw 0; pr = await r.json(); } catch { zeigeListe(); return; }
    aktuell = id;
    const box = $("e3d-projekt");
    const scroll = box.scrollTop;
    blobUrls.forEach((u) => URL.revokeObjectURL(u)); blobUrls = [];
    box.replaceChildren();
    const zur = el("button", "ghost small e3d-zurueck", "‹ Alle Projekte"); zur.type = "button"; zur.addEventListener("click", () => { zeigeListe(); });
    box.append(zur);
    const kopf = el("div", "e3d-pkopf");
    kopf.append(el("b", null, pr.name), el("small", null, `${pr.art} · angelegt ${new Date(pr.erstellt).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" })} · ${pr.versionen?.length || 0} Versionen gesichert`));
    const chips = el("div", "e3d-chips");
    chips.append(el("span", `e3d-chip ${chipKlasse(pr.status)}`, pr.status), el("span", "e3d-chip c-nein", "🔒 Keine Freigabe für sicherheitskritische Teile"));
    kopf.append(chips);
    if (pr.beschreibung) kopf.append(el("p", "e3d-leise", pr.beschreibung));
    box.append(kopf);
    const kz = el("div", "e3d-kennzahlen");
    const kachel = (l, w) => { const d = el("div"); d.append(el("small", null, l), el("b", null, w)); kz.append(d); };
    kachel("Bauteile", pr.teile);
    kachel("Abmessungen", pr.abmessungen_mm ? `${pr.abmessungen_mm.map((x) => zahl(x, 0)).join(" × ")} mm` : "noch nicht gerechnet");
    kachel("Masse (berechnet)", pr.masse_kg != null ? `${zahl(pr.masse_kg, 2)} kg` : "–");
    kachel("Programme", pr.programme?.length ? pr.programme.join(", ") : "–");
    box.append(kz);

    // Laufende Prozesse
    if (pr.laufend?.length) {
      const l = el("div", "e3d-laufend");
      for (const j of pr.laufend) l.append(el("div", null, `⏳ ${j.titel} läuft in ${j.programm} … seit ${Math.max(1, Math.round((Date.now() - new Date(j.start)) / 1000))} s`));
      box.append(l);
    }
    if (pr.letzterFehler) box.append(el("div", "e3d-fehlerbox", `✖ ${new Date(pr.letzterFehler.zeit).toLocaleTimeString("de-DE")} – ${pr.letzterFehler.fehler}`));

    // Aufgaben
    const aufg = el("div", "e3d-aufgaben");
    aufg.append(el("div", "wq-abschnitt", "BERECHNUNGEN"));
    const reihe = el("div", "e3d-knoepfe");
    for (const a of daten.aufgaben) {
      const st = progStatus(a.programm);
      const b = el("button", "wq-build", `${a.titel}`); b.type = "button";
      b.title = `${a.name}: ${st?.text || ""}`;
      b.append(el("small", null, a.name));
      const laeuft = pr.laufend?.some((j) => j.aufgabe === a.id);
      const braucht = ["netz", "blender", "freecad"].includes(a.id) && !(pr.dateien || []).length;
      if (st?.status !== "installiert" || laeuft || braucht) { b.disabled = true; if (st?.status !== "installiert") b.append(el("small", "e3d-rot", "nicht installiert")); else if (braucht) b.append(el("small", null, "erst CAD rechnen")); }
      b.addEventListener("click", () => starte(pr.id, a.id, b));
      reihe.append(b);
    }
    aufg.append(reihe);
    const fem = el("div", "e3d-fem");
    fem.innerHTML = `<label>Bauteil-Nr. <input id="e3d-fem-teil" type="number" min="1" max="${Number(pr.teile) || 1}" placeholder="auto"></label><label>Kraft in N <input id="e3d-fem-kraft" type="number" min="1" max="10000000" value="1000"></label><span>für „Festigkeit (FEM)“: ein Ende fest, Kraft quer am anderen Ende</span>`;
    aufg.append(fem);
    box.append(aufg);

    // Öffnen in installierten Programmen
    const oeff = daten.programme.filter((p) => p.status === "installiert" && p.pfad && !String(p.pfad).startsWith("friday-cad") && /\.app$/.test(p.pfad));
    if ((pr.dateien || []).length && oeff.length) {
      const o = el("div", "e3d-knoepfe e3d-oeffnen");
      o.append(el("span", "e3d-leise", "Öffnen in:"));
      for (const p of oeff) { const b = el("button", "ghost small", p.name); b.type = "button"; b.addEventListener("click", () => oeffne(pr.id, p.id, b)); o.append(b); }
      const f = el("button", "ghost small", "📁 Ordner"); f.type = "button"; f.addEventListener("click", () => oeffne(pr.id, null, f)); o.append(f);
      box.append(o);
    }

    // Vorschau
    const bilder = [pr.vorschau, ...(pr.dateien || []).filter((d) => /\.svg$/.test(d.datei)).map((d) => d.datei)].filter(Boolean);
    if (bilder.length) {
      const v = el("div", "e3d-vorschau");
      for (const b of bilder.slice(0, 4)) {
        const fig = el("figure");
        const img = el("img"); img.alt = b; img.loading = "lazy";
        holeBlob(pr.id, b).then((u) => { img.src = u; }).catch(() => fig.remove());
        fig.append(img, el("figcaption", null, /\.png$/.test(b) ? "Blender-Vorschau" : b.replace(/^zeichnungen\//, "").replace(".svg", "")));
        v.append(fig);
      }
      box.append(v);
    }

    // Prüfbericht
    if (pr.pruefung) {
      const p = pr.pruefung, s = el("details", "e3d-bericht"); s.open = true;
      s.append(el("summary", null, "PRÜFBERICHT (rechnerisch, OpenCascade)"));
      const ul = el("ul");
      const zeile = (ok, t) => ul.append(el("li", ok ? "gut" : "warn", `${ok ? "✓" : "!"} ${t}`));
      zeile(p.geometrie.gueltig === p.geometrie.von, `Geometrie: ${p.geometrie.gueltig} von ${p.geometrie.von} Bauteilen gültige Volumenkörper`);
      zeile(!p.masshaltigkeit.abweichungen.length, `Maßhaltigkeit: ${p.masshaltigkeit.ok} Teile geprüft, ${p.masshaltigkeit.abweichungen.length} Abweichungen über ${p.masshaltigkeit.toleranz_mm} mm`);
      for (const a of p.masshaltigkeit.abweichungen.slice(0, 5)) ul.append(el("li", "klein", `Teil ${a.teil} „${a.name}“: Soll ${a.soll_mm.map((x) => zahl(x)).join("×")} mm, Ist ${a.ist_mm.map((x) => zahl(x)).join("×")} mm`));
      const u = p.ueberschneidungen;
      zeile(!u.treffer, `Kollisionen: ${u.treffer} Teilepaare ragen ineinander (${u.geprueft}/${u.paare_huellquader} Paare${u.vollstaendig ? "" : ", Zeitlimit erreicht"})`);
      for (const t of u.groesste.slice(0, 5)) ul.append(el("li", "klein", `${t.namen[0]} ↔ ${t.namen[1]}: ${zahl(t.volumen_mm3 / 1000, 2)} cm³`));
      ul.append(el("li", "klein", u.hinweis));
      if (p.werkstoff_annahmen) ul.append(el("li", "warn", `! Werkstoff bei ${p.werkstoff_annahmen} Teilen angenommen (Stahl), weil der Bauplan nur eine Farbe kennt. Masse ist eine Schätzung; Überschneidungen zählen doppelt.`));
      if (pr.cadFehler?.length) for (const f of pr.cadFehler.slice(0, 5)) ul.append(el("li", "warn", `! ${f.name}: ${f.fehler}`));
      s.append(ul, el("p", "e3d-leise", p.hinweis));
      box.append(s);
    }
    // FEM
    for (const f of (pr.simulationen || []).slice(-3).reverse()) {
      const s = el("details", "e3d-bericht"); s.open = true;
      s.append(el("summary", null, `FESTIGKEIT · ${f.name} (CalculiX)`));
      const ul = el("ul");
      ul.append(el("li", null, `Lastfall: ${f.lastfall}, ${zahl(f.kraft_n, 0)} N in Richtung ${f.lastrichtung}, Länge ${zahl(f.laenge_mm)} mm`));
      ul.append(el("li", null, `Werkstoff: ${f.werkstoff}${f.werkstoff_annahme && !/Annahme/.test(f.werkstoff) ? " (angenommen)" : ""}, Streckgrenze ${f.streckgrenze_mpa} MPa`));
      ul.append(el("li", null, `Netz: ${zahl(f.knoten, 0)} Knoten, ${zahl(f.elemente, 0)} ${f.elementtyp}, Rechenzeit ${zahl(f.rechenzeit_s)} s`));
      ul.append(el("li", "gut", `Max. Verformung: ${zahl(f.max_verschiebung_mm, 4)} mm · max. Vergleichsspannung: ${zahl(f.max_vergleichsspannung_mpa, 2)} MPa (${f.spannung_bereich || "ganzes Teil"})`));
      if (f.spitze_gesamt_mpa != null) ul.append(el("li", "klein", `Örtliche Spitze an Einspannung/Lastfläche: ${zahl(f.spitze_gesamt_mpa, 1)} MPa (Rechen-Artefakt der Randbedingung, nicht bewertet) · Zonen je ${zahl(f.zone_mm, 1)} mm`));
      const sf = f.sicherheit_gegen_fliessen;
      ul.append(el("li", sf != null && sf >= 1.5 ? "gut" : "warn", `Sicherheit gegen Fließen: ${sf ?? "–"}${sf != null && sf < 1.5 ? " – zu knapp" : ""}`));
      const pv = f.pruefrechnung;
      if (pv) ul.append(el("li", pv.bestanden ? "gut" : "warn", `Prüfrechnung (${pv.fall}): FEM ${zahl(pv.fem_mm, 3)} mm, Balkentheorie ${zahl(pv.theorie_mm, 3)} mm → ${zahl(pv.abweichung_prozent, 2)} % Abweichung; Spannung ${zahl(pv.fem_spannung_mpa, 1)} / ${zahl(pv.theorie_spannung_mpa, 1)} MPa`));
      s.append(ul, el("p", "e3d-leise", f.hinweis));
      box.append(s);
    }
    if (pr.druck) {
      const d = pr.druck, s = el("details", "e3d-bericht");
      s.append(el("summary", null, "3D-DRUCK (PrusaSlicer)"));
      const ul = el("ul");
      ul.append(el("li", "gut", `Druckzeit: ${d.druckzeit || "–"} · Filament: ${d.filament_cm3 || "–"} cm³ (${d.filament_mm ? zahl(d.filament_mm / 1000, 1) + " m" : "–"})`));
      ul.append(el("li", null, `Maßstab 1:${zahl(1 / d.massstab, 1)} → ${d.druckgroesse_mm.map((x) => zahl(x)).join(" × ")} mm`));
      ul.append(el("li", "klein", d.profil));
      s.append(ul); box.append(s);
    }
    if (pr.netz) {
      const n = pr.netz, s = el("details", "e3d-bericht");
      s.append(el("summary", null, `NETZPRÜFUNG (${n.programm})`));
      const ul = el("ul");
      for (const [l, k] of [["Dreiecke", "dreiecke"], ["Offene Kanten", "offene_kanten"], ["Nicht-mannigfaltige Kanten", "nicht_mannigfaltige_kanten"], ["Zusammenhängende Teile", "teile_zusammenhaengend"]]) ul.append(el("li", null, `${l}: vorher ${zahl(n.vorher[k], 0)} → nachher ${zahl(n.nachher[k], 0)}`));
      s.append(ul); box.append(s);
    }
    if (pr.gegenprobe) {
      const g = pr.gegenprobe, s = el("details", "e3d-bericht");
      s.append(el("summary", null, "GEGENPROBE (OpenSCAD)"));
      const ul = el("ul");
      ul.append(el("li", g.gegenprobe_ok ? "gut" : "warn", `OpenSCAD ${g.abmessungen_mm.map((x) => zahl(x)).join(" × ")} mm gegen CAD ${(g.cad_abmessungen_mm || []).map((x) => zahl(x)).join(" × ")} mm → Abweichung ${zahl(g.abweichung_mm, 2)} mm`));
      s.append(ul); box.append(s);
    }
    if (pr.freecad) {
      const g = pr.freecad, s = el("details", "e3d-bericht");
      s.append(el("summary", null, `FREECAD-KONTROLLE (${g.programm})`));
      const ul = el("ul");
      ul.append(el("li", g.gueltig ? "gut" : "warn", `${g.koerper} Körper, gültig: ${g.gueltig ? "ja" : "nein"}, Volumen ${zahl(g.volumen_cm3)} cm³, ${g.abmessungen_mm.map((x) => zahl(x)).join(" × ")} mm`));
      s.append(ul); box.append(s);
    }
    // Dateien
    if (pr.dateien?.length) {
      const s = el("details", "e3d-bericht");
      s.append(el("summary", null, `DATEIEN (${pr.dateien.length})`));
      const ul = el("ul", "e3d-dateien");
      for (const d of pr.dateien) {
        const li = el("li");
        li.append(el("b", null, d.format), el("span", null, `${d.datei}${d.bytes ? ` · ${zahl(d.bytes / 1024, 0)} KB` : ""} · ${d.programm}`));
        if (!d.datei.endsWith("/")) {
          const a = el("button", "ghost small", "⬇"); a.type = "button"; a.title = "Herunterladen";
          a.addEventListener("click", async () => { try { const u = await holeBlob(pr.id, d.datei); const l = document.createElement("a"); l.href = u; l.download = d.datei.split("/").pop(); l.click(); } catch { a.textContent = "✖"; } });
          li.append(a);
        }
        ul.append(li);
      }
      s.append(ul); box.append(s);
    }
    // Protokoll
    if (pr.protokoll?.length) {
      const s = el("details", "e3d-bericht");
      s.append(el("summary", null, "PROTOKOLL"));
      const ul = el("ul");
      for (const p of pr.protokoll.slice(-15).reverse()) ul.append(el("li", p.ok ? "klein" : "warn", `${new Date(p.zeit).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "medium" })} · ${p.programm} · ${p.schritt}${p.meldung ? ` – ${p.meldung}` : ""}${p.dauer_s ? ` (${zahl(p.dauer_s)} s)` : ""}`));
      s.append(ul); box.append(s);
    }
    if (still) box.scrollTop = scroll;
  }
  async function starte(id, aufgabe, b) {
    const opt = {};
    if (aufgabe === "fem") { opt.teil = Number($("e3d-fem-teil")?.value) || 0; opt.kraft_n = Number($("e3d-fem-kraft")?.value) || 1000; }
    b.disabled = true;
    const r = await (await api(`/api/engine3d/projekte/${encodeURIComponent(id)}/aufgabe`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ aufgabe, opt }) })).json().catch(() => ({ error: "Fehlgeschlagen." }));
    if (!r.ok) { $("e3d-status").textContent = r.error || "Fehlgeschlagen."; b.disabled = false; return; }
    $("e3d-status").textContent = `${r.titel} läuft auf dem Mac …`;
    await lade();
  }
  async function oeffne(id, programm, b) {
    const alt = b.textContent; b.disabled = true;
    const r = await (await api(`/api/engine3d/projekte/${encodeURIComponent(id)}/oeffnen`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ programm }) })).json().catch(() => ({ error: "Fehlgeschlagen." }));
    $("e3d-status").textContent = r.ok ? `Auf dem Mac geöffnet: ${r.geoeffnet} in ${r.programm}.` : (r.error || "Öffnen fehlgeschlagen.");
    b.disabled = false; b.textContent = alt;
  }

  // ---------------- Programmauswahl
  async function analysiere(ev) {
    ev?.preventDefault();
    const text = $("e3d-wunsch").value.trim();
    const box = $("e3d-auswahl"); box.replaceChildren();
    if (!text) return;
    const r = await (await api("/api/engine3d/analyse", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }) })).json().catch(() => null);
    if (!r) return;
    box.append(el("p", "wq-status", `${r.art.name}: ${r.satz}`));
    for (const v of r.vorschlag) {
      const k = el("div", `e3d-vorschlag ${v.nutzbar ? "an" : ""}`);
      k.append(el("b", null, `${v.nutzbar ? "✅" : "○"} ${v.name}`), el("small", null, `${v.grund} · ${v.text}`), el("p", null, v.kann));
      box.append(k);
    }
  }

  openBtn.addEventListener("click", () => (panel.classList.contains("hidden") ? oeffnen() : schliessen()));
  $("engine3d-close")?.addEventListener("click", schliessen);
  $("e3d-erkennen")?.addEventListener("click", erkennen);
  $("e3d-form")?.addEventListener("submit", analysiere);
  panel.querySelectorAll(".e3d-tab").forEach((b) => b.addEventListener("click", () => zeigeTab(b.dataset.tab)));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !panel.classList.contains("hidden")) schliessen(); });
  window.FridayEngine3d = {
    open() {
      window.FridayWerkstatt?.open?.();
      oeffnen();
    },
  };
})();
