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
    return sprechbarMachen(String(text || "").replace(ZEICHEN, " ")).replace(/[ \t]{2,}/g, " ").replace(/\s+([.,!?…])/g, "$1").trim();
  }

  // v9.6.0 Redefluss: Text so umschreiben, wie man ihn spricht. Die Apple-Stimme stolpert sonst über
  // Abkürzungen („z. B.“ → „zett be“), Zeichen („%“, „€“, „/“), Klammern, Links, Aufzählungen und Markdown.
  const ABK = [
    [/\bz\.\s?B\./g, "zum Beispiel"], [/\bu\.\s?a\./g, "unter anderem"], [/\bd\.\s?h\./g, "das heißt"], [/\bo\.\s?ä\./g, "oder Ähnliches"],
    [/\bu\.\s?U\./g, "unter Umständen"], [/\bi\.\s?d\.\s?R\./g, "in der Regel"], [/\bv\.\s?a\./g, "vor allem"], [/\bs\.\s?o\./g, "siehe oben"],
    [/\bbzw\./g, "beziehungsweise"], [/\busw\./g, "und so weiter"], [/\betc\./g, "und so weiter"], [/\bca\./g, "circa"], [/\binkl\./g, "inklusive"],
    [/\bexkl\./g, "exklusive"], [/\bevtl\./g, "eventuell"], [/\bggf\./g, "gegebenenfalls"], [/\bvgl\./g, "vergleiche"], [/\bsog\./g, "sogenannte"],
    [/\bNr\.\s?(?=\d)/g, "Nummer "], [/\bMio\./g, "Millionen"], [/\bMrd\./g, "Milliarden"], [/\bTsd\./g, "tausend"], [/\bStd\./g, "Stunden"],
    [/\bMin\.(?=\s|$)/g, "Minuten"], [/\bSek\./g, "Sekunden"], [/\bDr\.\s/g, "Doktor "], [/\bProf\.\s/g, "Professor "], [/\bvs\.\s/g, "gegen "],
    [/\bmax\.\s/g, "maximal "], [/\bmin\.\s(?=\d)/g, "mindestens "], [/\bjhd\.|\bJh\./g, "Jahrhundert"], [/\bgem\.\s/g, "gemäß "], [/\bbzgl\./g, "bezüglich"],
  ];
  const EINHEIT = [
    // v14.0.0: Vorzeichen und Rechenzeichen bei Zahlen genau vorlesen (Kurse, Maße)
    [/(^|[\s(])\+\s?(\d)/g, "$1plus $2"], [/(^|[\s(])[−-]\s?(\d[\d.,]*\s?(?:%|Prozent|€|Euro|\$|Grad|°))/g, "$1minus $2"],
    [/(\d)\s?%-?Pkt\.?/g, "$1 Prozentpunkte"], [/(\d)\s?×\s?(\d)/g, "$1 mal $2"], [/×\s?(\d)/g, "mal $1"], [/≈\s?/g, "ungefähr "],
    [/(\d)\s?km\/h\b/g, "$1 Kilometer pro Stunde"], [/(\d)\s?m\/s\b/g, "$1 Meter pro Sekunde"], [/(\d)\s?°\s?C\b/g, "$1 Grad"], [/(\d)\s?°/g, "$1 Grad"],
    [/(\d)\s?km²/g, "$1 Quadratkilometer"], [/(\d)\s?m²/g, "$1 Quadratmeter"], [/(\d)\s?m³/g, "$1 Kubikmeter"], [/(\d)\s?km\b/g, "$1 Kilometer"],
    [/(\d)\s?kg\b/g, "$1 Kilo"], [/(\d)\s?kWh\b/g, "$1 Kilowattstunden"], [/(\d)\s?kW\b/g, "$1 Kilowatt"], [/(\d)\s?PS\b/g, "$1 PS"],
    [/(\d)\s?%/g, "$1 Prozent"], [/(\d)\s?€/g, "$1 Euro"], [/€\s?(\d[\d.,]*)/g, "$1 Euro"], [/\$\s?(\d[\d.,]*)/g, "$1 Dollar"], [/(\d)\s?\$/g, "$1 Dollar"],
    [/(\d)\s?£/g, "$1 Pfund"], [/(\d)\s?mm\b/g, "$1 Millimeter"], [/(\d)\s?cm\b/g, "$1 Zentimeter"], [/(\d)\s?ml\b/g, "$1 Milliliter"], [/(\d)\s?m\b(?![²³/])/g, "$1 Meter"],
  ];
  function sprechbarMachen(roh) {
    let s = String(roh || "");
    s = s.replace(/https?:\/\/(?:www\.)?([^\s/]+)\S*/g, "$1"); // Links nur als Seitenname
    s = s.replace(/```[\s\S]*?```/g, " ").replace(/`([^`]*)`/g, "$1"); // Code
    s = s.replace(/\*\*([^*]+)\*\*|__([^_]+)__/g, "$1$2").replace(/(^|\s)[*_]([^*_\n]+)[*_](?=\s|[.,!?]|$)/g, "$1$2");
    s = s.replace(/^\s{0,3}#{1,6}\s*/gm, "").replace(/^\s*(?:[-*•–]|\d+[.)])\s+/gm, ""); // Überschriften, Aufzählungen
    s = s.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{1F000}-\u{1F2FF}\u{FE0F}]/gu, ""); // Emojis
    for (const [re, w] of ABK) s = s.replace(re, w);
    for (const [re, w] of EINHEIT) s = s.replace(re, w);
    s = s.replace(/\bund\/oder\b/g, "und oder").replace(/\s*→\s*/g, ", dann ").replace(/\s+&\s+/g, " und ").replace(/(\p{L})\/(\p{L})/gu, "$1 oder $2").replace(/\s\/\s/g, " oder ");
    s = s.replace(/\s*\(([^()]{1,120})\)/g, ", $1,").replace(/[()[\]{}]/g, " "); // Klammern als Einschub
    s = s.replace(/(\d)\s?–\s?(\d)/g, "$1 bis $2") // 10–12 Uhr
      .replace(/(\d{1,4}(?:[.,:]\d+)?)-(\d{1,4}(?:[.,:]\d+)?)(?=\s(?:Uhr|Grad|Prozent|Euro|Dollar|Jahre|Minuten|Stunden|Tage|Wochen|Kilometer|Kilo|Meter|Millionen|Milliarden)\b)/g, "$1 bis $2");
    s = s.replace(/\s*\n{2,}\s*/g, ". ").replace(/\s*\n\s*/g, ", ");
    s = s.replace(/([:;])\s*,/g, "$1").replace(/,\s*([–—])/g, " $1").replace(/,\s*([.,!?])/g, "$1").replace(/([.!?])\s*,/g, "$1").replace(/,{2,}/g, ",").replace(/\.{2}(?!\.)/g, ".");
    return s.replace(/[ \t]{2,}/g, " ").trim();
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
      // Gedankenpausen: „…“ und „ – “ werden zu kurzer Stille. Vorher sprechbar machen (Abkürzungen, Zeichen, Klammern).
      const stuecke = sprechbarMachen(teil).split(/(…|\.\.\.|\s[–—]\s)/);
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

  window.FridaySprechweise = { plane, ohneZeichen, an, STIL, sprechbarMachen };
})();
