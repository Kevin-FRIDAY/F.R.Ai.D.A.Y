// Weltgeschehen-Ebenen standardmäßig aus (v3.3.0, Kevins Wunsch: „blende alle Ebenen aus – Flugzeuge, Schiffe und so
// weiter – blende sie erst ein, wenn sie benötigt werden oder ich sie manuell anmache“).
// • Beim Start sind alle Ebenen im Fenster „⚙ Ebenen“ aus.
// • Schaltest du eine Ebene selbst an (oder aus), merkt Friday sich das (friday_lz_<id>, wird mit dem Mac abgeglichen).
// • Braucht Friday eine Ebene für eine Antwort („zeig mir die Schiffe“, „Flugzeuge in Not“, „Welt-Alarm“),
//   blendet sie diese nur für diesmal ein – beim nächsten Start ist sie wieder aus.
// Läuft nach lagezentrum.js, lageplus.js, flugzeuge.js, schiffe.js und satelliten.js.
(() => {
  "use strict";
  const KEY = (id) => "friday_lz_" + id;
  const lies = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  const schreib = (k, v) => { try { localStorage.setItem(k, v); } catch { /* egal */ } };
  const schalter = () => [...document.querySelectorAll("#lage-legend .legend-groups input[type=checkbox]")].filter((b) => b.id);
  let still = false;

  function setze(b, an) {
    if (!b || b.checked === an) return;
    still = true;
    b.checked = an;
    try { b.dispatchEvent(new Event("change", { bubbles: true })); } finally { still = false; }
  }

  // Start: alles aus, außer was Kevin selbst angeschaltet hat.
  function anwenden() { for (const b of schalter()) setze(b, lies(KEY(b.id)) === "1"); }
  anwenden();
  // Manche Module setzen ihre Schalter erst nach dem Laden (gespeicherte Auswahl) – kurz danach nochmal.
  addEventListener("load", () => setTimeout(anwenden, 50), { once: true });

  // Von Hand geschaltet → merken.
  document.addEventListener("change", (e) => {
    const b = e.target;
    if (still || !e.isTrusted || !(b instanceof HTMLInputElement) || b.type !== "checkbox" || !b.closest("#lage-legend .legend-groups")) return;
    schreib(KEY(b.id), b.checked ? "1" : "0");
  });

  // Friday braucht eine Ebene für die Antwort → nur jetzt einblenden (nicht merken).
  const BEDARF = [
    [/^(flugzeug|flugzeuge|fluggruppe)(:|$)/, ["lage-planes-on"]],
    [/^fluggruppe:notfall$/, ["lage-lp-notflug-on"]],
    [/^(schiff|schiffe|schiffgruppe)(:|$)/, ["lage-ships-on"]],
    [/^(satellit|satelliten|satgruppe|iss)(:|$)/, ["lage-sats-on"]],
    [/^klimazonen$/, ["lage-klima-on"]],
    [/^(welt_alarm|lage_alarm|alarm|katastrophen)(:|$)/, ["lage-quakes-on", "lage-fires-on", "lage-volc-on", "lage-storms-on", "lage-weitere-on"]],
    [/^(erdbeben|beben)(:|$)/, ["lage-quakes-on"]],
    [/^(feuer|waldbrand)(:|$)/, ["lage-fires-on"]],
    [/^(vulkan|vulkane)(:|$)/, ["lage-volc-on"]],
    [/^(unwetter|sturm|hurrikan)(:|$)/, ["lage-storms-on", "lage-lp-hurrikan-on"]],
    [/^(reisewarnung|reisewarnungen)(:|$)/, ["lage-lp-reise-on"]],
    [/^(konflikt|konflikte)(:|$)/, ["lage-lb-konflikt-on"]],
  ];
  addEventListener("friday-aktionen", (e) => {
    const acts = (e.detail?.actions || []).filter((x) => typeof x === "string");
    const ids = new Set();
    for (const a of acts) for (const [re, liste] of BEDARF) if (re.test(a)) liste.forEach((id) => ids.add(id));
    if (!ids.size) return;
    // Erst nachdem das Weltgeschehen offen ist (die Aktion „weltgeschehen“ kommt meist mit).
    setTimeout(() => ids.forEach((id) => setze(document.getElementById(id), true)), 120);
  });

  window.FridayLageEbenen = Object.freeze({
    /** Für Friday-Module: Ebene einblenden, ohne sie dauerhaft zu merken. */
    zeige(id) { setze(document.getElementById(id), true); },
    alleAus() { for (const b of schalter()) { schreib(KEY(b.id), "0"); setze(b, false); } },
  });
})();
