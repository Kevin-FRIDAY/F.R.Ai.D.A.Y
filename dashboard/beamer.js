// F.R.Ai.D.A.Y Beamer-Modus (v6.9.0) – Fenster „📽 Beamer“ in Friday.
// Jeder Beamer, der am Mac als zweiter Bildschirm hängt (Kabel oder AirPlay), zeigt die Seite /beamer.html im Vollbild.
// Hier wählst du, was an der Wand zu sehen ist, und passt das Bild an (Ecken, Drehen, Spiegeln, Helligkeit, Größe).
// Idee aus dem Beitrag „immersive-projection“ (friday-beitraege, MIT), für Friday neu gebaut.
(() => {
  "use strict";
  const H = window.FridayHelfer;
  if (!H) return;
  const { esc, json } = H;

  const SZENEN = [
    ["kopf", "🙂", "Kopf"], ["kern", "🔆", "Kern"], ["globus", "🌍", "Globus"], ["modell", "🛠", "Modell"],
    ["uhr", "🕒", "Uhr"], ["testbild", "▦", "Testbild"], ["schwarz", "⬛", "Schwarz"],
  ];
  const NAME = Object.fromEntries(SZENEN.map(([id, , n]) => [id, n]));
  NAME.ort = "Ort";
  const SAG = [
    "„Zeig mir was in der Welt passiert“ und dann „Zeig mir das in groß“: die Wand geht ab jetzt automatisch mit",
    "„Friday, zeig mir Berlin an der Wand“",
    "„Wirf Japan auf den Beamer“",
    "„Zeig den Globus an der Wand“",
    "„Zeig das Modell an der Wand“",
    "„Zeig dich an der Wand“",
    "„Beamer Testbild“",
    "„Beamer kalibrieren“ · „Beamer drehen“ · „Beamer spiegeln“",
    "„Beamer aus“ (Bild wird schwarz)",
  ];

  const w = H.fenster({
    id: "beamer", titel: "📽 Beamer", klasse: "bm-box",
    html: `
      <style>
        .bm-box .bm-status { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; font-size: 14px; }
        .bm-box .bm-punkt { width: 12px; height: 12px; border-radius: 50%; background: currentColor; box-shadow: 0 0 10px currentColor; flex: none; }
        .bm-box .bm-oeffnen { font-size: 17px; padding: 14px 18px; width: 100%; }
        .bm-box .bm-szenen { display: grid; grid-template-columns: repeat(auto-fill, minmax(104px, 1fr)); gap: 8px; }
        .bm-box .bm-szene { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 12px 6px; font-size: 13px; }
        .bm-box .bm-szene i { font-style: normal; font-size: 24px; line-height: 1; }
        .bm-box .bm-szene.an { border-color: var(--cyan); background: color-mix(in srgb, var(--cyan) 26%, transparent); box-shadow: 0 0 16px color-mix(in srgb, var(--cyan) 40%, transparent); }
        .bm-box .bm-regler { display: grid; grid-template-columns: 110px 1fr 52px; align-items: center; gap: 10px; font-size: 13px; color: var(--muted); }
        .bm-box .bm-regler input { width: 100%; accent-color: var(--cyan); }
        .bm-box .bm-regler b { color: var(--text); text-align: right; font-weight: 600; }
        .bm-box details summary { cursor: pointer; font-size: 13px; letter-spacing: .08em; text-transform: uppercase; color: var(--u-titel, var(--cyan)); }
        .bm-box details ol, .bm-box .bm-sag { margin: 8px 0 0; padding-left: 20px; font-size: 13.5px; line-height: 1.55; }
        .bm-box .hf-btn.an { background: color-mix(in srgb, var(--cyan) 30%, transparent); }
        @media (max-width: 900px) { .bm-box .bm-regler { grid-template-columns: 90px 1fr 46px; } }
      </style>
      <div class="hf-karte">
        <div id="bm-status" class="bm-status"><span class="bm-punkt hf-info"></span><span>Prüfe Beamer …</span></div>
      </div>
      <button id="bm-oeffnen" class="hf-btn haupt bm-oeffnen">📽 Beamer-Seite öffnen</button>
      <div id="bm-hinweis" class="hf-hinweis"></div>
      <div class="hf-karte">
        <h3>An die Wand</h3>
        <div id="bm-szenen" class="bm-szenen">${SZENEN.map(([id, ic, n]) => `<button class="hf-btn bm-szene" data-szene="${id}"><i>${ic}</i>${n}</button>`).join("")}</div>
        <div class="hf-reihe" style="margin-top:10px">
          <input id="bm-ort" class="hf-input grow" placeholder="Ort an die Wand, z. B. Berlin" maxlength="60" autocomplete="off">
          <button id="bm-ort-los" class="hf-btn">📍 Zeigen</button>
        </div>
      </div>
      <div class="hf-karte">
        <h3>Bild anpassen</h3>
        <div class="hf-reihe">
          <button id="bm-ecken" class="hf-btn">⤡ Ecken anpassen</button>
          <button id="bm-drehen" class="hf-btn">↻ Drehen 180°</button>
          <button id="bm-spiegeln" class="hf-btn">⇋ Spiegeln</button>
          <button id="bm-reset" class="hf-btn leise">Zurücksetzen</button>
        </div>
        <div style="display:flex;flex-direction:column;gap:8px;margin-top:12px">
          <label class="bm-regler">Helligkeit <input id="bm-hell" type="range" min="30" max="150" step="5" value="100"><b id="bm-hell-w">100 %</b></label>
          <label class="bm-regler">Größe <input id="bm-groesse" type="range" min="50" max="100" step="1" value="100"><b id="bm-groesse-w">100 %</b></label>
        </div>
        <p class="hf-hinweis" style="margin:8px 0 0">Ecken anpassen: Auf der Beamer-Wand erscheinen vier Griffe. Zieh sie mit der Maus auf die Ecken deiner Wand oder Leinwand, Enter speichert. Drehen ist für Beamer an der Decke, Spiegeln für Leinwände, die von hinten beleuchtet werden.</p>
      </div>
      <div id="bm-meldung" class="hf-status"></div>
      <div class="hf-karte">
        <details>
          <summary>So schließt du den Beamer an</summary>
          <ol>
            <li><b>Mit Kabel:</b> Beamer per HDMI an den Mac stecken. Hat dein Mac nur USB-C, brauchst du einen Adapter USB-C → HDMI.</li>
            <li><b>Ohne Kabel (AirPlay):</b> Am Mac oben rechts das Kontrollzentrum öffnen → „Bildschirmsynchronisierung“ → deinen Beamer oder dein Apple TV wählen → „Als separaten Bildschirm verwenden“.</li>
            <li>Systemeinstellungen → Bildschirme: Der Beamer soll ein <b>eigener</b> Bildschirm sein, also <b>nicht</b> „Synchronisieren“.</li>
            <li>Fertig. Sag „Zeig mir das in groß“: Friday öffnet die Beamer-Seite selbst im Vollbild auf dem Beamer (am besten mit Google Chrome auf dem Mac).</li>
            <li>Klappt das nicht, hier oben auf „Beamer-Seite öffnen“ tippen, das Fenster auf den Beamer ziehen und <b>F</b> drücken.</li>
          </ol>
        </details>
      </div>
      <div class="hf-karte">
        <h3>Das kannst du sagen</h3>
        <ul class="bm-sag">${SAG.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>
      </div>
      <p class="hf-hinweis">Friday kann den Beamer selbst nicht ein- oder ausschalten, das machst du am Gerät. Ein normaler Beamer macht kein echtes Hologramm, er wirft ein Bild auf die Wand.</p>`,
    onOpen: () => { laden(); starteTakt(); },
  });
  const $ = w.$;
  let zustand = null, takt = 0;

  const meldung = (t, fehler = false) => { const s = $("#bm-meldung"); s.textContent = t || ""; s.classList.toggle("fehler", fehler); };

  function zeige(z) {
    zustand = z;
    const verbunden = Boolean(z?.verbunden);
    const szene = z?.szene === "ort" && z?.ort ? `Ort: ${z.ort.titel || z.ort.name || ""}` : NAME[z?.szene] || z?.szene || "–";
    $("#bm-status").innerHTML = `<span class="bm-punkt ${verbunden ? "hf-gut" : "hf-warn"}"></span>
      <span><b>${verbunden ? "Beamer-Seite verbunden" : "Beamer-Seite nicht offen"}</b></span>
      <span class="hf-badge hf-info">An der Wand: ${esc(szene)}</span>${z?.kalibrieren ? `<span class="hf-badge hf-warn">Ecken-Editor an</span>` : ""}`;
    w.$$(".bm-szene").forEach((b) => b.classList.toggle("an", b.dataset.szene === z?.szene));
    const k = z?.kalibrierung || {};
    $("#bm-drehen").classList.toggle("an", Boolean(k.drehen));
    $("#bm-spiegeln").classList.toggle("an", Boolean(k.spiegeln));
    $("#bm-ecken").classList.toggle("an", Boolean(z?.kalibrieren));
    $("#bm-ecken").textContent = z?.kalibrieren ? "✓ Ecken fertig" : "⤡ Ecken anpassen";
    // Regler nur setzen, wenn der Nutzer gerade nicht daran zieht.
    if (!reglerAktiv.hell && Number.isFinite(k.helligkeit)) { $("#bm-hell").value = k.helligkeit; $("#bm-hell-w").textContent = `${k.helligkeit} %`; }
    if (!reglerAktiv.groesse && Number.isFinite(k.groesse)) { $("#bm-groesse").value = k.groesse; $("#bm-groesse-w").textContent = `${k.groesse} %`; }
  }

  async function laden() {
    try { zeige(await json("/api/beamer")); }
    catch (err) { $("#bm-status").innerHTML = `<span class="bm-punkt hf-schlecht"></span><span>${esc(err.message)}</span>`; }
  }
  function starteTakt() {
    clearInterval(takt);
    takt = setInterval(() => { if (!w.offen()) { clearInterval(takt); takt = 0; return; } laden(); }, 5000);
  }

  async function schicke(pfad, body, ok) {
    meldung("");
    try { zeige(await json(pfad, { body })); if (ok) meldung(ok); }
    catch (err) { meldung(err.message, true); }
  }

  // ---------- Beamer-Seite öffnen ----------
  async function oeffneSeite() {
    const hinweis = $("#bm-hinweis");
    hinweis.textContent = "";
    // v6.10.0: Zuerst öffnet Friday die Seite selbst auf dem Beamer (Mac-Helfer, Vollbild, ohne Anmelden).
    try {
      const r = await json("/api/beamer/oeffnen", { body: {} });
      if (["offen", "schon", "gerade"].includes(r?.status)) { hinweis.textContent = r.status === "schon" ? "Die Beamer-Seite läuft schon an der Wand." : "Ich öffne die Beamer-Seite gerade auf dem Beamer (Vollbild)."; return; }
      if (r?.status === "kein_bildschirm") hinweis.textContent = "Ich sehe keinen Beamer am Mac. Ist er angeschlossen und nicht auf „Synchronisieren“ gestellt?";
    } catch { /* weiter mit dem Fenster hier */ }
    if (typeof window.getScreenDetails === "function") {
      try {
        const d = await window.getScreenDetails();
        const zweiter = d.screens.find((s) => s !== d.currentScreen && !s.isPrimary) || d.screens.find((s) => s !== d.currentScreen);
        if (zweiter) {
          const f = window.open("/beamer.html", "friday-beamer", `left=${zweiter.availLeft},top=${zweiter.availTop},width=${zweiter.availWidth},height=${zweiter.availHeight}`);
          if (f) { hinweis.textContent = "Die Beamer-Seite ist auf dem zweiten Bildschirm. Einmal hineinklicken oder F drücken für Vollbild."; return; }
        } else {
          hinweis.textContent = "Ich finde keinen zweiten Bildschirm. Ist der Beamer angeschlossen und nicht auf „Synchronisieren“ gestellt?";
        }
      } catch { /* Erlaubnis verweigert oder nicht möglich → normales Fenster */ }
    }
    const f = window.open("/beamer.html", "friday-beamer", "width=1280,height=720");
    if (!f) { hinweis.textContent = "Das Fenster wurde blockiert. Erlaube Pop-ups für Friday oder öffne /beamer.html von Hand."; return; }
    if (!hinweis.textContent) hinweis.textContent = "Fenster auf den Beamer ziehen, dann F drücken (oder hineinklicken) für Vollbild.";
  }
  $("#bm-oeffnen").addEventListener("click", oeffneSeite);

  // ---------- Szenen ----------
  w.$$(".bm-szene").forEach((b) => b.addEventListener("click", () => schicke("/api/beamer/szene", { szene: b.dataset.szene })));
  async function ortZeigen() {
    const ort = $("#bm-ort").value.trim();
    if (!ort) { $("#bm-ort").focus(); return; }
    meldung(`Suche ${ort} …`);
    await schicke("/api/beamer/szene", { szene: "ort", ort }, `${ort} ist an der Wand.`);
  }
  $("#bm-ort-los").addEventListener("click", ortZeigen);
  $("#bm-ort").addEventListener("keydown", (e) => { if (e.key === "Enter") ortZeigen(); });

  // ---------- Bild anpassen ----------
  $("#bm-ecken").addEventListener("click", () => schicke("/api/beamer/kalibrieren", { an: !zustand?.kalibrieren }));
  $("#bm-drehen").addEventListener("click", () => schicke("/api/beamer/kalibrierung", { drehen: !zustand?.kalibrierung?.drehen }));
  $("#bm-spiegeln").addEventListener("click", () => schicke("/api/beamer/kalibrierung", { spiegeln: !zustand?.kalibrierung?.spiegeln }));
  $("#bm-reset").addEventListener("click", () => schicke("/api/beamer/kalibrierung", { zuruecksetzen: true }, "Bild zurückgesetzt."));

  const reglerAktiv = { hell: false, groesse: false };
  const timer = {};
  function regler(id, schluessel, feld) {
    const el = $(`#bm-${id}`), wert = $(`#bm-${id}-w`);
    el.addEventListener("input", () => {
      reglerAktiv[schluessel] = true;
      wert.textContent = `${el.value} %`;
      clearTimeout(timer[id]);
      timer[id] = setTimeout(async () => {
        await schicke("/api/beamer/kalibrierung", { [feld]: Number(el.value) });
        reglerAktiv[schluessel] = false;
      }, 250);
    });
  }
  regler("hell", "hell", "helligkeit");
  regler("groesse", "groesse", "groesse");

  window.FridayBeamer = { open: () => w.auf() };
})();
