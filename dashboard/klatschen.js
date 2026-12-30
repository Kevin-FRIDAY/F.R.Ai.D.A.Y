// Friday per Klatschen wecken (v17.2.0).
// Kevin: „Kannst du machen, dass Friday sich aktiviert, wenn ich klatsche?“ – und: „sag dann z. B. Willkommen
// zuhause, Boss, wie war dein Tag – aber nicht jedes Mal, wenn ich zehnmal am Tag mit ihr rede.“
//
// So erkennt Friday ein Klatschen:
// • Ein Klatscher ist ein sehr kurzer, sehr lauter Knall: steigt in ~10 ms steil an und ist nach höchstens
//   0,15 s wieder weg. Sprache, Musik, Fernseher und Türen dauern länger oder steigen langsamer an.
// • Gezählt wird NUR DOPPELT klatschen (zwei Klatscher, 0,12–0,8 s Abstand), davor ~1 s Ruhe und danach
//   kein dritter Knall. Ein einzelner Knall, Klopfen oder Musik im Takt weckt Friday also nicht.
// • Während Friday spricht, nachdenkt oder schon zuhört: wird nichts ausgewertet.
// Danach begrüßt Friday passend (erstes Mal am Tag / nach langer Pause ausführlich, sonst kurz) und hört
// auf deinen Befehl – wie nach „Friday“.
//
// Mikrofon: Läuft schon das Whisper-Ohr (iPhone mit Whisper, Mac mit Whisper), füttert es diesen Melder mit.
// Sonst öffnet Friday am Mac/PC ein eigenes Mikrofon. Auf dem iPhone ohne Whisper geht es nicht (Safari
// erlaubt neben der Spracherkennung kein zweites Mikrofon, ohne Fridays Stimme stumm zu schalten).
// Einstellungen → Stimme & Hören: friday_klatschen "1" (Standard) | "0"; friday_klatschen_stufe 1–3 (Standard 2).
(() => {
  "use strict";
  const IOS = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const lies = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  const schreib = (k, v) => { try { localStorage.setItem(k, v); } catch { /* egal */ } };
  const F = () => window.Friday || {};
  const diag = (t, s) => { try { window.FridayDiag?.schritt?.(t, s); } catch { /* egal */ } };
  const an = () => lies("friday_klatschen") !== "0";
  const stufe = () => Math.min(3, Math.max(1, Number(lies("friday_klatschen_stufe")) || 1)); // v17.9.2: Standard „vorsichtig“

  // ---------- Klatsch-Melder (reine Rechnung, ohne Mikrofon testbar) ----------
  // Je Stufe: Mindest-Spitze (0..1), wie viel lauter als das Grundrauschen, wie steil der Anstieg.
  const STUFEN = {
    1: { spitze: 0.32, ueber: 14, steil: 3.5 }, // vorsichtig: nur kräftiges Klatschen
    2: { spitze: 0.2, ueber: 9, steil: 2.8 },   // normal
    3: { spitze: 0.11, ueber: 6, steil: 2.2 },  // empfindlich: auch leiseres Klatschen / weiter weg
  };
  const MAX_KNALL = 15;    // Rahmen à 10 ms: ein Klatscher ist spätestens nach 150 ms abgeklungen
  const LANG = 30;         // länger als 300 ms laut = Sprache/Musik/Geräusch, kein Klatscher
  const ABSTAND_MIN = 120, ABSTAND_MAX = 800; // ms zwischen den zwei Klatschern
  const RUHE_DAVOR = 1000; // ms ohne Knall/Lärm vor dem ersten Klatscher
  const WARTE_DANACH = 650; // ms nach dem zweiten Klatscher: kommt kein dritter, zählt es
  const PAUSE_NACH_WECKEN = 4000;
  // v17.9.2: Ein Klatschen ist ein heller Knall (viele Nulldurchgänge, ~1–5 kHz). Tür, Tasse, Klopfen, Bass
  // aus dem Fernseher sind dumpf. Und die zwei Klatscher müssen ähnlich laut sein (höchstens 2,5-fach).
  const HELL_MIN = 0.05, GLEICH_MAX = 2.5;

  function neuerMelder(onDoppel, { planen = setTimeout, abbrechen = clearTimeout } = {}) {
    let bg = 0.003, prevRms = 0, rahmen = null, rahmenPos = 0, rahmenGroesse = 0;
    let ereignis = null;      // { start, frames, spitze, startRms }
    let klatscher = [];       // Zeitpunkte (ms) erkannter Klatscher
    let spitzen = [];         // v17.9.2: Lautstärke je Klatscher – zwei echte Klatscher sind etwa gleich laut
    let letzterLaerm = -1e9;  // Ende des letzten langen Geräuschs / Zeit des letzten Knalls vor der Gruppe
    let timer = null, gesperrtBis = 0, zeit = 0, hallBis = 0; // zeit = Stream-Zeit in ms (unabhängig von der Uhr, testbar)

    function rahmenFertig(rms, spitze, zcr = 1) {
      zeit += 10;
      const s = STUFEN[stufe()];
      if (!ereignis) {
        const schwelle = Math.max(s.spitze * 0.22, bg * s.ueber);
        if (rms > schwelle && spitze > s.spitze && rms > Math.max(prevRms, bg) * s.steil) {
          ereignis = { start: zeit, frames: 1, spitze, startRms: rms, hell: zcr };
        } else {
          bg = bg * 0.985 + Math.min(rms, 0.08) * 0.015; // Grundrauschen langsam mitlernen
          if (zeit > hallBis && rms > Math.max(s.spitze * 0.22, bg * s.ueber) * 0.6) letzterLaerm = zeit; // lautes, aber flaches Geräusch (Nachhall des Klatschers zählt nicht)
        }
      } else {
        ereignis.frames++;
        ereignis.spitze = Math.max(ereignis.spitze, spitze);
        if (ereignis.frames <= 3) ereignis.hell = Math.max(ereignis.hell, zcr);
        if (rms < Math.max(ereignis.startRms * 0.2, bg * 3)) { // abgeklungen
          const e = ereignis; ereignis = null;
          // v17.9.2 (Kevin: „nicht jedes Geräusch für Klatschen halten“): nur helle Knalle zählen.
          if (e.frames <= MAX_KNALL && e.hell >= HELL_MIN) { hallBis = zeit + 500; knall(e.start, e.spitze); }
          else if (e.frames <= MAX_KNALL) { hallBis = zeit + 500; letzterLaerm = zeit; klatscher = []; }
          else { letzterLaerm = zeit; klatscher = []; }
        } else if (ereignis.frames > LANG) { // Dauerlärm
          ereignis = null; letzterLaerm = zeit; klatscher = [];
        }
      }
      prevRms = rms;
    }

    function knall(t, sp = 1) {
      if (t < gesperrtBis) return;
      klatscher.push(t);
      spitzen.push(sp); if (spitzen.length > klatscher.length) spitzen.splice(0, spitzen.length - klatscher.length);
      klatscher = klatscher.filter((k) => t - k <= 3000);
      abbrechen(timer);
      timer = planen(() => melder.pruefen(), WARTE_DANACH);
    }

    const melder = {
      // Rohdaten (Float32, beliebige Abtastrate) in 10-ms-Rahmen zerlegen.
      fuettern(daten, rate) {
        const n = Math.max(1, Math.round(rate / 100));
        if (n !== rahmenGroesse) { rahmenGroesse = n; rahmen = { q: 0, p: 0, z: 0, v: 0 }; rahmenPos = 0; }
        for (let i = 0; i < daten.length; i++) {
          const x = daten[i];
          rahmen.q += x * x;
          if ((x < 0) !== (rahmen.v < 0)) rahmen.z++; // Nulldurchgänge: Klatschen ist hell (viele), Tür/Klopfen dumpf (wenige)
          rahmen.v = x;
          const a = x < 0 ? -x : x;
          if (a > rahmen.p) rahmen.p = a;
          if (++rahmenPos >= n) {
            rahmenFertig(Math.sqrt(rahmen.q / n), rahmen.p, rahmen.z / n);
            rahmen.q = 0; rahmen.p = 0; rahmen.z = 0; rahmenPos = 0;
          }
        }
      },
      // Gruppe der letzten Klatscher bewerten: genau zwei, passender Abstand, Ruhe davor, nichts danach.
      pruefen() {
        if (!klatscher.length) return false;
        const letzte = klatscher[klatscher.length - 1];
        const gruppe = [letzte];
        for (let i = klatscher.length - 2; i >= 0; i--) {
          if (gruppe[0] - klatscher[i] <= ABSTAND_MAX) gruppe.unshift(klatscher[i]); else break;
        }
        const davor = klatscher.slice(0, klatscher.length - gruppe.length);
        const ruhig = gruppe[0] - Math.max(letzterLaerm, davor.length ? davor[davor.length - 1] : -1e9) >= RUHE_DAVOR;
        const sp = spitzen.slice(-2);
        const gleich = sp.length < 2 || Math.max(sp[0], sp[1]) / Math.max(1e-6, Math.min(sp[0], sp[1])) <= GLEICH_MAX;
        const ok = gruppe.length === 2 && gruppe[1] - gruppe[0] >= ABSTAND_MIN && ruhig && gleich;
        klatscher = []; spitzen = [];
        if (!ok) { letzterLaerm = Math.max(letzterLaerm, letzte); return false; } // zählt als Knall „davor“

        gesperrtBis = zeit + PAUSE_NACH_WECKEN;
        try { onDoppel(); } catch { /* egal */ }
        return true;
      },
      zuruecksetzen() { klatscher = []; spitzen = []; ereignis = null; abbrechen(timer); },
      zustand: () => ({ bg, klatscher: klatscher.slice(), zeit, ereignis: !!ereignis }),
    };
    return melder;
  }

  // ---------- Begrüßung: passt sich an, wie oft und wann du heute schon da warst ----------
  // Erstes Mal am Tag oder nach über 4 Stunden: ausführlich nach Tageszeit („Willkommen zuhause, Boss. Wie war
  // dein Tag?“). Nach 30 Min. bis 4 Std.: „Wieder da, Boss?“. Sonst nur kurz („Ja, Boss?“). Nie zweimal
  // hintereinander derselbe Satz.
  const GRUSS = {
    morgen: ["Guten Morgen, Boss. Gut geschlafen?", "Morgen, Boss. Bereit für den Tag?", "Guten Morgen, Boss. Was steht heute an?"],
    tag: ["Hallo Boss, schön, dass du da bist. Was kann ich tun?", "Willkommen zurück, Boss. Was gibt's?", "Da bist du ja, Boss. Wie läuft dein Tag?"],
    abend: ["Willkommen zuhause, Boss. Wie war dein Tag?", "Schön, dass du zuhause bist, Boss. Wie war's heute?", "Guten Abend, Boss. Willkommen daheim. Langer Tag?"],
    nacht: ["Noch wach, Boss? Was brauchst du?", "Spät geworden, Boss. Was kann ich tun?"],
    wieder: ["Wieder da, Boss? Was gibt's?", "Willkommen zurück, Boss.", "Da bist du wieder, Boss. Was brauchst du?"],
    kurz: ["Ja, Boss?", "Ich höre.", "Was gibt's, Boss?", "Ja?", "Bin da, Boss."],
  };
  function tagKey(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; }
  function grussWaehlen(jetzt = new Date(), merker = {}, zufall = Math.random) {
    const zuletzt = Number(merker.zuletzt) || 0;
    const seit = jetzt.getTime() - zuletzt;
    const ersterHeute = merker.tag !== tagKey(jetzt);
    const h = jetzt.getHours();
    let art;
    if (ersterHeute || seit > 4 * 3600e3) art = h >= 4 && h < 11 ? "morgen" : h >= 11 && h < 17 ? "tag" : h >= 17 && h < 23 ? "abend" : "nacht";
    else if (seit > 30 * 60e3) art = "wieder";
    else art = "kurz";
    const liste = GRUSS[art].filter((s) => s !== merker.satz);
    const satz = liste[Math.floor(zufall() * liste.length) % liste.length];
    return { art, satz, frage: /\?\s*$/.test(satz) && art !== "kurz" };
  }

  // Antwort auf die Begrüßung („Gut geschlafen?“ → „Ja, super“): passend reagieren, ohne Claude.
  // Nur kurze Antworten mit einer Stimmung; klingt es nach einem Befehl, gibt es null (dann normal ausführen).
  const BEFEHL = /(?:^|\s)(zeig|zeige|oeffne|öffne|mach|mache|spiel|spiele|starte?|such|suche|wie wird|wetter|erinner|schreib|ruf|bau|baue|sag mir|was kostet|wie spaet|wie spät|wieviel|wie viel)/i;
  const ANTWORT = {
    gut: {
      morgen: ["Freut mich, Boss. Dann starten wir stark in den Tag. Was steht an?", "Perfekt. Ausgeschlafen bist du unschlagbar, Boss. Was machen wir heute?"],
      abend: ["Das freut mich zu hören, Boss. Dann genieß den Abend. Kann ich noch was für dich tun?", "Schön, Boss. Ein guter Tag verdient einen entspannten Abend. Was brauchst du?"],
      sonst: ["Freut mich, Boss. Was kann ich für dich tun?", "Sehr gut, Boss. Womit legen wir los?"],
    },
    schlecht: {
      morgen: ["Oh, das tut mir leid, Boss. Dann mach ich es dir heute so leicht wie möglich. Was brauchst du?"],
      abend: ["Oh, das tut mir leid, Boss. Jetzt bist du zuhause, lehn dich zurück. Kann ich dir was abnehmen?", "Klingt nach einem harten Tag, Boss. Ich kümmere mich um den Rest. Was kann ich tun?"],
      sonst: ["Das tut mir leid, Boss. Kann ich dir was abnehmen?"],
    },
    muede: {
      morgen: ["Dann erst mal einen starken Kaffee, Boss. Ich halte dir den Rücken frei. Was brauchst du?"],
      abend: ["Dann mach es dir gemütlich, Boss. Soll ich dir noch was abnehmen?"],
      sonst: ["Verstehe, Boss. Dann halte ich es kurz. Was brauchst du?"],
    },
    mittel: {
      morgen: ["Verstehe, Boss. Mal sehen, ob ich den Tag besser machen kann. Was steht an?"],
      abend: ["Verstehe, Boss. Vielleicht wird wenigstens der Abend schön. Was kann ich tun?"],
      sonst: ["Verstehe, Boss. Was kann ich für dich tun?"],
    },
  };
  function antwortAufGruss(text, art = "tag", zufall = Math.random) {
    const t = String(text || "").toLowerCase().replace(/[.!?,]+/g, " ").replace(/\s+/g, " ").trim();
    if (!t || t.split(" ").length > 9 || BEFEHL.test(t)) return null;
    let stimmung = null;
    if (/(nicht (so |besonders |wirklich )?(gut|toll|super)|schlecht|mies|beschissen|scheiß|scheiss|stressig|anstrengend|horror|katastroph|ätzend|aetzend|zum vergessen)/.test(t)) stimmung = "schlecht";
    else if (/(müde|muede|kaum geschlafen|wenig geschlafen|schlecht geschlafen|erschöpft|erschoepft|platt|k\.?o\.?\b|kaputt|fertig)/.test(t)) stimmung = "muede";
    else if (/(geht so|naja|na ja|es geht|so lala|mittel|normal|wie immer|passt schon|ganz ok|okay|\bok\b)/.test(t)) stimmung = "mittel";
    else if (/(gut|super|toll|klasse|prima|bestens|top|wunderbar|hervorragend|spitze|geil|perfekt|genial|traumhaft|wie ein baby|ausgeschlafen|richtig schön|schön)/.test(t)) stimmung = "gut";
    if (!stimmung) return null;
    const zeit = art === "morgen" ? "morgen" : art === "abend" || art === "nacht" ? "abend" : "sonst";
    const liste = ANTWORT[stimmung][zeit];
    let satz = liste[Math.floor(zufall() * liste.length) % liste.length];
    if (/(und (dir|du|bei dir)|wie geht('?s| es) dir|wie war (dein|deiner))/.test(t)) satz = `Mir geht's bestens, danke der Nachfrage. ${satz}`;
    return satz;
  }

  // ---------- Wecken ----------
  let letztesWecken = 0;
  function darf() {
    const f = F();
    if (!an() || !f.klatschWeck) return false;
    if (f.mikroBelegt || f.beschaeftigt?.() || f.ohrZustand?.().speaking) return false;
    if (document.visibilityState === "hidden" && IOS) return false;
    return true;
  }
  let ruheBis = 0; // kurz nach Fridays eigener Stimme nichts zählen (Echo, Lautsprecher-Knackser)
  // v17.9.1 (Kevin: „warum fängt Friday die ganze Zeit an von allein zu reden?“): Fernseher/Video im Raum.
  // Harte Laute in Sprache sahen wie zwei Klatscher aus, Friday grüßte ungefragt. Jetzt: Hat das Ohr in den
  // letzten Sekunden (oder gleich danach) Sprache gehört, zählt das Klatschen nicht.
  let spracheZuletzt = 0;
  const SPRACHE_DAVOR = 8000, SPRACHE_DANACH = 1800;
  function wecken() {
    if (!darf() || Date.now() < ruheBis || Date.now() - letztesWecken < PAUSE_NACH_WECKEN) return;
    const t = Date.now();
    if (t - spracheZuletzt < SPRACHE_DAVOR) { diag("👏 Klatschen ignoriert: im Raum wird gesprochen", "info"); return; }
    // Whisper liefert den Text erst nach dem Ton – kurz warten, ob in den Klatschern Sprache steckte.
    letztesWecken = t;
    setTimeout(() => {
      if (spracheZuletzt >= t - SPRACHE_DAVOR) { diag("👏 Klatschen ignoriert: im Raum wird gesprochen", "info"); return; }
      if (!darf()) return;
      begruessen();
    }, SPRACHE_DANACH);
  }
  function begruessen() {
    let merker = {};
    try { merker = JSON.parse(lies("friday_klatsch_merker") || "{}") || {}; } catch { merker = {}; }
    const g = grussWaehlen(new Date(), merker);
    schreib("friday_klatsch_merker", JSON.stringify({ zuletzt: Date.now(), tag: tagKey(new Date()), satz: g.satz }));
    diag(`👏 Doppelt geklatscht – ${g.art === "kurz" ? "kurz" : "Begrüßung"}: „${g.satz}“`, "ok");
    F().klatschWeck(g.satz, { frage: g.frage, art: g.art });
  }
  const melder = neuerMelder(wecken);

  // Füttern: vom Whisper-Ohr (whisper-ohr.js) oder vom eigenen Mikrofon.
  let gefuettertVonAussen = 0;
  function fuettern(daten, rate, vonAussen = true) {
    if (vonAussen) gefuettertVonAussen = Date.now();
    if (!an()) return;
    const f = F();
    if (f.mikroBelegt || f.beschaeftigt?.() || f.ohrZustand?.().speaking) {
      ruheBis = Date.now() + 1000;
      melder.zuruecksetzen();
      return;
    }
    melder.fuettern(daten, rate);
  }

  // ---------- Eigenes Mikrofon (nur Mac/PC, nur wenn das Whisper-Ohr nicht schon füttert) ----------
  const kann = Boolean(navigator.mediaDevices?.getUserMedia && (window.AudioContext || window.webkitAudioContext));
  let ctx = null, stream = null, quelle = null, proz = null, startet = false, verweigert = false;
  const eigenesGewollt = () => !IOS && kann && an() && !verweigert && Date.now() - gefuettertVonAussen > 2000;
  async function mikroAn() {
    if (stream || startet || document.visibilityState === "hidden") return;
    startet = true;
    try {
      // Ohne Rauschunterdrückung/Auto-Lautstärke: die würden den Knall glätten.
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: false, channelCount: 1 } });
      if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state !== "running") await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 600))]);
      if (ctx.state !== "running") throw Object.assign(new Error("Ton braucht einen Klick"), { tipp: true });
      quelle = ctx.createMediaStreamSource(stream);
      proz = ctx.createScriptProcessor(1024, 1, 1);
      proz.onaudioprocess = (e) => { try { fuettern(e.inputBuffer.getChannelData(0), ctx.sampleRate, false); } catch { /* egal */ } };
      const stumm = ctx.createGain(); stumm.gain.value = 0;
      quelle.connect(proz); proz.connect(stumm); stumm.connect(ctx.destination);
      stream.getAudioTracks().forEach((t) => { t.onended = () => mikroAus(); });
      diag("👏 Klatsch-Ohr an: zweimal klatschen weckt Friday", "ok");
    } catch (e) {
      mikroAus();
      if (/notallowed|denied|permission/i.test(`${e?.name} ${e?.message}`)) { verweigert = true; diag("👏 Klatsch-Ohr: Mikrofon nicht erlaubt", "warn"); }
    } finally { startet = false; }
  }
  function mikroAus() {
    try { proz && (proz.onaudioprocess = null); proz?.disconnect(); quelle?.disconnect(); } catch { /* egal */ }
    proz = quelle = null;
    stream?.getTracks().forEach((t) => t.stop());
    stream = null;
    melder.zuruecksetzen();
  }
  setInterval(() => {
    if (eigenesGewollt()) { if (!stream && !startet && F().api) mikroAn(); }
    else if (stream) mikroAus();
  }, 1500);
  const geste = () => { verweigert = false; try { ctx?.resume?.(); } catch { /* egal */ } if (eigenesGewollt() && !stream) mikroAn(); };
  document.addEventListener("click", geste, true);
  document.addEventListener("keydown", geste, true);

  // ---------- Einstellungen → Stimme & Hören ----------
  function einstellungen() {
    const box = document.getElementById("set-klatschen");
    if (box && !box.dataset.gebunden) {
      box.dataset.gebunden = "1";
      box.checked = an();
      box.addEventListener("change", () => { schreib("friday_klatschen", box.checked ? "1" : "0"); window.dispatchEvent(new Event("friday-settings")); });
    }
    const sel = document.getElementById("set-klatschen-stufe");
    if (sel && !sel.dataset.gebunden) {
      sel.dataset.gebunden = "1";
      sel.value = String(stufe());
      sel.addEventListener("change", () => { schreib("friday_klatschen_stufe", sel.value); window.dispatchEvent(new Event("friday-settings")); });
    }
    const info = document.getElementById("set-klatschen-info");
    if (info && IOS && !window.FridayWhisperOhr?.aktiv?.()) info.textContent = "Auf dem iPhone geht Klatschen nur, wenn Friday über Whisper auf dem Mac hört (Einstellungen → Spracherkennung). Am Mac klappt es immer.";
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", einstellungen); else einstellungen();
  setTimeout(einstellungen, 3000);

  window.FridayKlatschen = Object.freeze({
    fuettern: (d, r) => fuettern(d, r, true),
    antwort: (text, art) => antwortAufGruss(text, art),
    sprache: () => { spracheZuletzt = Date.now(); }, // v17.9.1: Ohr hat Sprache ohne „Friday“ gehört
    neuerMelder, grussWaehlen, antwortAufGruss, // für Tests
    laeuft: () => !!stream || Date.now() - gefuettertVonAussen < 2000,
  });
})();
