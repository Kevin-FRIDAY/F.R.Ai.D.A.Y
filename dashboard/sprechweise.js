// Fridays Sprechweise (v6.3.0): Die Apple-Stimme klingt je nach Stimmung anders.
// Der Server schickt den Sprechtext mit Regie-Zeichen ([witzig] … [lacht] … [ernst] …).
// Hier wird daraus ein Plan aus kurzen Stücken: jedes mit eigenem Tempo, eigener Tonhöhe und Pause danach.
//   ernst      → langsamer, tiefer, mehr Pause zwischen den Sätzen
//   witzig     → etwas schneller und heller
//   frech      → schneller, höher, kleine Kunstpausen
//   warm       → ruhiger, leicht heller
//   begeistert → schnell und hell
//   ruhig      → langsam und weich
//   [lacht] → ein kurzes „Haha!“ (hoch und schnell), [kichert] → „Hihi.“, [seufzt] → „Hach.“, [pause] → Kunstpause
// Aus- und einschalten: Einstellungen → Stimme → „Lebendige Stimme“ (friday_lebendig, Standard an).
(function () {
  "use strict";
  const STIL = {
    normal: { rate: 1, pitch: 1, satzPause: 0 },
    witzig: { rate: 1.04, pitch: 1.06, satzPause: 0 },
    frech: { rate: 1.07, pitch: 1.09, satzPause: 0 },
    warm: { rate: 0.96, pitch: 1.03, satzPause: 120 },
    begeistert: { rate: 1.1, pitch: 1.12, satzPause: 0 },
    ernst: { rate: 0.9, pitch: 0.9, satzPause: 280 },
    ruhig: { rate: 0.88, pitch: 0.96, satzPause: 220 },
  };
  const LACHER = ["Haha!", "Hahaha!", "Ha, ha!", "Hah, ha!"];
  const KICHERN = ["Hihi.", "Hihihi."];
  const SEUFZER = ["Hach.", "Tja."];
  const ZEICHEN = /\[(normal|witzig|frech|warm|ernst|begeistert|ruhig|lacht|kichert|seufzt|pause)\]/gi;
  let letzterLacher = "";

  const an = () => {
    try { return localStorage.getItem("friday_lebendig") !== "0"; } catch { return true; }
  };
  const zufall = (liste) => {
    let x = liste[Math.floor(Math.random() * liste.length)];
    if (x === letzterLacher && liste.length > 1) x = liste[(liste.indexOf(x) + 1) % liste.length];
    letzterLacher = x;
    return x;
  };
  // Hat ein Stück überhaupt etwas zum Sprechen? (nicht nur Satzzeichen)
  const sprechbar = (s) => /[\p{L}\p{N}]/u.test(s);

  /** Nur den Text, ohne Zeichen. */
  function ohneZeichen(text) {
    return String(text || "").replace(ZEICHEN, " ").replace(/[ \t]{2,}/g, " ").replace(/\s+([.,!?…])/g, "$1").trim();
  }

  /**
   * Plan zum Vorlesen.
   * @returns {{text: string, rate: number, pitch: number, pause: number, effekt?: string}[]}
   *   rate/pitch sind Faktoren auf die eingestellte Stimme; pause = Millisekunden Stille danach.
   */
  function plane(text, stimmung) {
    const roh = String(text || "");
    if (!an()) return [{ text: ohneZeichen(roh), rate: 1, pitch: 1, pause: 0 }];
    let stil = STIL[stimmung] ? stimmung : "normal";
    const ernsteLage = stil === "ernst";
    const plan = [];
    let lacher = 0;
    const dazu = (t, s, extra = {}) => {
      const st = STIL[s] || STIL.normal;
      plan.push({ text: t, rate: st.rate, pitch: st.pitch, pause: 0, stil: s, ...extra });
    };
    const pauseDanach = (ms) => { if (plan.length) plan[plan.length - 1].pause = Math.max(plan[plan.length - 1].pause, ms); };

    // In Stücke zwischen den Zeichen teilen.
    const teile = roh.split(/(\[(?:normal|witzig|frech|warm|ernst|begeistert|ruhig|lacht|kichert|seufzt|pause)\])/i);
    for (const teil of teile) {
      const z = /^\[(\w+)\]$/.exec(teil);
      if (z) {
        const w = z[1].toLowerCase();
        if (STIL[w]) { stil = w; continue; }
        if (w === "pause") { pauseDanach(stil === "ernst" ? 500 : 420); continue; }
        // In ernster Lage nie lachen; mehr als zwei Lacher pro Antwort wirken albern.
        if (ernsteLage || stil === "ernst" || stil === "ruhig") continue;
        if ((w === "lacht" || w === "kichert") && lacher >= 2) continue;
        if (w === "lacht") { lacher++; pauseDanach(90); dazu(zufall(LACHER), stil, { rate: 1.18, pitch: 1.3, effekt: "lacht" }); pauseDanach(160); continue; }
        if (w === "kichert") { lacher++; pauseDanach(80); dazu(zufall(KICHERN), stil, { rate: 1.22, pitch: 1.4, effekt: "kichert" }); pauseDanach(140); continue; }
        if (w === "seufzt") { dazu(zufall(SEUFZER), stil, { rate: 0.8, pitch: 0.88, effekt: "seufzt" }); pauseDanach(260); continue; }
        continue;
      }
      // Gedankenpausen: „…“ und „ – “ werden zu kurzer Stille.
      const stuecke = teil.split(/(…|\.\.\.|\s[–—]\s)/);
      for (const st of stuecke) {
        if (/^(…|\.\.\.)$/.test(st)) { pauseDanach(stil === "ernst" ? 450 : 350); continue; }
        if (/^\s[–—]\s$/.test(st)) { pauseDanach(180); continue; }
        const sauber = st.replace(/\s+/g, " ").trim();
        if (!sprechbar(sauber)) continue;
        dazu(sauber, stil);
        // Ernst/warm/ruhig: zwischen den Sätzen etwas mehr Luft (nur durch Pause danach, nicht durch Zerstückeln).
        if (STIL[stil].satzPause) pauseDanach(STIL[stil].satzPause);
      }
    }
    // Benachbarte Stücke mit gleicher Stimme und ohne Pause zusammenlegen (weniger Einzelansagen = weniger Hänger auf dem iPhone).
    const out = [];
    for (const p of plan) {
      const v = out[out.length - 1];
      if (v && !v.effekt && !p.effekt && v.pause === 0 && v.rate === p.rate && v.pitch === p.pitch) { v.text += " " + p.text; v.pause = p.pause; }
      else out.push({ ...p });
    }
    out.forEach((p) => { delete p.stil; });
    if (out.length) out[out.length - 1].pause = 0;
    return out.length ? out : [{ text: ohneZeichen(roh), rate: 1, pitch: 1, pause: 0 }];
  }

  window.FridaySprechweise = { plane, ohneZeichen, an, STIL };
})();
