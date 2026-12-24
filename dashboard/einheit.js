// v11.5.0 Einheits-Stil – Bereichsfarben wie im Werkzeug-Menü überall (Kevins Wahl 24.12.).
//
// Das Werkzeug-Menü ordnet jede Funktion einem Bereich zu (Architekt violett, Überwachung pink,
// Planung blau, Bau bernstein, Welt türkis, Handel grün, Kreativ lila, Zuhause himmelblau,
// Unterwegs gelb, Wissen gold, Kommando orange, System silber). Diese Datei sorgt dafür, dass jedes
// Fenster GENAU die Farbe und den Namen seines Menü-Bereichs trägt – Kopf, Ring, Reiter, Knöpfe,
// Felder (einheit.css liest die Farbe über --gs-c). So sieht z. B. „Aufgaben & Termine“ im Menü
// und im Fenster gleich blau aus.
//
// Die Zuordnung wird aus modi-daten.js gelesen (Öffner wie "#organizer-btn" → Fenster #organizer),
// neue Funktionen bekommen ihre Farbe also automatisch, sobald sie im Menü stehen.
(() => {
  "use strict";
  if (window.FridayEinheit) return;

  // Fenster, die nicht über "#id-btn/#id-open" geöffnet werden
  const EXTRA = {
    "fn:FridayKamera": "kz", "#werkstatt-open": "wkz",
  };
  const zuordnung = new Map(); // Fenster-ID → { farbe, name }

  function fensterAus(oeffner) {
    const o = String(oeffner || "");
    const ids = [];
    for (const [k, v] of Object.entries(EXTRA)) if (o.startsWith(k)) ids.push(v);
    // "#a-btn>#b-open": erster Teil öffnet das Fenster, zweiter einen Reiter darin
    const erster = o.split(">")[0];
    const m = /^#([\w-]+?)(?:-btn|-open|-oeffnen)?$/.exec(erster);
    if (m) ids.push(m[1]);
    return ids;
  }

  function aufbauen() {
    const MODI = window.FridayModiDaten?.MODI;
    if (!MODI || zuordnung.size) return;
    for (const mo of MODI) {
      const eintrag = { farbe: mo.farbe, name: String(mo.name || "").toUpperCase() };
      // Einträge sind nach dem Laden Objekte { name, o, ziel, teile } (früher Listen [Name, Hinweis, Öffner, Teile, Ziel])
      const lies = (t) => (Array.isArray(t) ? { o: t[2], ziel: typeof t[3] === "string" ? t[3] : t[4], teile: Array.isArray(t[3]) ? t[3] : [] } : t || {});
      for (const roh of mo.f || []) {
        const f = lies(roh);
        for (const t of [f, ...(f.teile || []).map(lies)]) {
          for (const id of fensterAus(t.o)) if (!zuordnung.has(id)) zuordnung.set(id, eintrag);
          // Ziel = alter Menü-Ziel-Alias (z. B. "wache-open")
          if (typeof t.ziel === "string" && !/^modus-/.test(t.ziel)) for (const id of fensterAus("#" + t.ziel)) if (!zuordnung.has(id)) zuordnung.set(id, eintrag);
        }
      }
    }
    // Fenster ohne eigenen Menü-Eintrag
    const M = (id) => MODI.find((m) => m.id === id);
    const nimm = (id, mo) => { if (mo && !zuordnung.has(id)) zuordnung.set(id, { farbe: mo.farbe, name: mo.name.toUpperCase() }); };
    const NACHTRAG = {
      system: ["settings", "brain", "syscheck", "backups", "logbuch", "bm-wahl"],
      kommando: ["cockpit", "energie", "werkzeugkasten", "uebermich"],
      wissen: ["archiv", "wachstum", "dateien"],
      planung: ["kalender"],
      welt: ["land", "wikifund", "webvergleich", "lage"],
      handel: ["kurs", "markt", "handelsbudget"],
      ueberwachung: ["wache", "kz", "vision", "camera"],
      kreativ: ["wunsch", "webseiten"],
      bau: ["wkz", "werkstatt"],
    };
    // Nachträge zuerst: das Cockpit z. B. steckt in vielen Bereichen, gehört aber zu „Kommando“
    for (const [mo, ids] of Object.entries(NACHTRAG)) for (const id of ids) { zuordnung.delete(id); nimm(id, M(mo)); }
  }

  function faerben(el, e) {
    if (!el || !e) return;
    if (el.dataset.eFarbe !== e.farbe) {
      el.dataset.eFarbe = e.farbe;
      el.style.setProperty("--gs-c", e.farbe);
      el.style.setProperty("--e-bereich", e.farbe);
      // Auch alles, was im Fenster fest „Akzent“ benutzt (Ringe, Balken, Karten …), nimmt die Bereichsfarbe
      const n = parseInt(e.farbe.slice(1), 16);
      const rgb = `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`;
      el.style.setProperty("--cyan", e.farbe);
      el.style.setProperty("--akzent-rgb", rgb);
      el.style.setProperty("--cyan-soft", `rgba(${rgb},0.12)`);
      el.style.setProperty("--line", `rgba(${rgb},0.24)`);
    }
    const kicker = el.querySelector(".gs-kicker");
    const soll = `F.R.Ai.D.A.Y · ${e.name}`;
    if (kicker && kicker.textContent !== soll) kicker.textContent = soll;
  }

  function alle() {
    aufbauen();
    if (!zuordnung.size) return;
    for (const [id, e] of zuordnung) {
      const f = document.getElementById(id);
      if (!f) continue;
      const box = f.querySelector(":scope > .sheet-box") || f.querySelector(".sheet-box") || f;
      box.classList.add("e-bereich");
      faerben(box, e);
      // Studio-Köpfe (Werkstatt, Markt …) haben eigene Kopfleisten
      f.querySelectorAll(".gs-studio-kopf").forEach((k) => faerben(k, e));
    }
  }

  let wartet = false;
  const bald = () => { if (wartet) return; wartet = true; setTimeout(() => { wartet = false; try { alle(); } catch { /* egal */ } }, 60); };
  function start() {
    alle();
    setTimeout(alle, 1500);
    setTimeout(alle, 5000);
    // Fenster werden teils erst beim Öffnen gebaut → nach jedem Klick kurz nachfärben
    document.addEventListener("click", bald, true);
    document.addEventListener("friday-sz-reiter", bald);
  }
  window.FridayEinheit = { farbe: (id) => (aufbauen(), zuordnung.get(id) || null), alle };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
