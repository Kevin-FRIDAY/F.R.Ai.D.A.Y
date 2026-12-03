// v2.6.2: Rundgang durch Fridays Wohnung/Haus ("Friday, zeig mir die Wohnung von innen").
// Ohne Claude: Friday kennt jeden Raum aus dem eigenen Entwurf (haus.js) und schickt der Werkstatt,
// in welchen Raum die Kamera gehen soll. Reine Funktion, damit sie sich leicht testen lässt.

function norm(text) {
  return String(text || "").toLowerCase()
    .replace(/^\s*(hey |hallo |ok |okay )?friday[,.!:]?\s*/, "")
    .replace(/[!?.,;:"„“]/g, " ")
    .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
    .replace(/\s+/g, " ").trim();
}

const INNEN = /\b(von innen|innen ?ansicht|innen ?raum|innen ?leben|rundgang|rund ?gang|(rein|hinein|herein)(gehen|laufen|schauen|gucken)?\b|geh(e|en)? (rein|hinein|ins innere)|ins innere|begehen|begehung|durchlaufen|(fuehr|fuehre) mich|durch (die|das|den|meine[rnm]?) (wohnung|haus|raeume|zimmer)( gehen| laufen| fuehren| fuehrst)?\b|ego ?perspektive|wie (sieht|sehen) (es|die wohnung|das haus|die raeume) (drinnen|innen) aus|von drinnen)/;
const HAUSWORT = /\b(wohnung|haus|einfamilienhaus|mehrfamilienhaus|gebaeude|raeume|zimmer|grundriss|bungalow|apartment|appartement)\b/;
const AUSSEN = /\b(von aussen|aussen ?ansicht|wieder raus|geh(e)? raus|raus ?gehen|rundgang (beenden|ende|stopp|aus)|ende (des|vom) rundgang|zurueck nach (aussen|draussen)|nach draussen)\b/;
const WEITER = /\b(naechste[rnms]?|weiter|weitergehen|anderer?|anderen) ?(raum|zimmer)?\b/;
const ZURUECK = /\b(vorherige[rnms]?|letzte[rnms]?|zurueck)( raum| zimmer)\b/;

// Raumwörter → Raumtyp (aus haus.js). Reihenfolge: spezieller zuerst.
const RAUMWORTE = [
  [/\b(gaeste ?-?wc|gaestetoilette|wc|toilette|klo)\b/, "wc"],
  [/\b(badezimmer|bad|dusche)\b/, "bad"],
  [/\b(kueche|kochen|kochbereich)\b/, "kueche"],
  [/\b(esszimmer|essbereich|essen|essplatz)\b/, "essen"],
  [/\b(wohnzimmer|wohnbereich|wohnraum|wohnen|stube|sofa)\b/, "wohnen"],
  [/\b(kinderzimmer|kinder|kind)( ?\d| eins| zwei| 1| 2)?\b/, "kind"],
  [/\b(schlafzimmer|schlafen|eltern|elternschlafzimmer)\b/, "schlafen"],
  [/\b(flur|diele|eingang|treppe)\b/, "flur"],
  [/\b(garderobe)\b/, "garderobe"],
  [/\b(abstellraum|abstellkammer|abstell|hauswirtschaft|hwr|ankleide|speisekammer)\b/, "abstell"],
];
const TYP_NAME = { wohnen: "Wohnzimmer", essen: "Essbereich", schlafen: "Schlafzimmer", kind: "Kinderzimmer", kueche: "Küche", bad: "Bad", wc: "WC", flur: "Flur", abstell: "Abstellraum", garderobe: "Garderobe" };

function raumWunsch(t) {
  for (const [re, typ] of RAUMWORTE) {
    const m = t.match(re);
    if (m) { const n = t.match(/\b(\d|eins|zwei|drei|vier|zweite[snm]?|dritte[snm]?)\b/); return { typ, nr: n ? ({ eins: 1, zwei: 2, drei: 3, vier: 4 }[n[1]] || (/^zweit/.test(n[1]) ? 2 : /^dritt/.test(n[1]) ? 3 : Number(n[1]))) : 0 }; }
  }
  return null;
}

// Rundgang-Liste: bei Einzelwohnung/EFH alle Räume (ohne Treppenhaus), beim MFH die erste Wohnung im EG.
export function rundgang(haus) {
  const liste = [];
  const etagen = (haus?.etagen || []).filter((e) => e.nr >= 0).sort((a, b) => a.nr - b.nr);
  const mfh = new Set(etagen.flatMap((e) => (e.raeume || []).map((r) => r.whg)).filter(Boolean)).size > 1;
  for (const e of etagen) {
    (e.raeume || []).forEach((r, i) => {
      if (r.typ === "treppenhaus" || !Array.isArray(r.rect)) return;
      liste.push({ etage: e.nr, raum: i, name: r.name, typ: r.typ, flaeche: r.flaeche, whg: r.whg || null, y: e.y });
    });
  }
  if (!mfh) return liste.map((r) => ({ ...r, whg: null }));
  const erste = liste.find((r) => r.whg)?.whg;
  return erste ? liste.filter((r) => r.whg === erste) : liste;
}

const qm = (v) => `${Math.round(Number(v) || 0)} Quadratmeter`;
// "Das Wohnzimmer", "Die Küche", "Das Kinderzimmer 2" – so, wie man es sagt.
function raumText(r) {
  const nr = (String(r.name).match(/\d+$/) || [""])[0];
  if (r.typ === "wohnen") return /essen/i.test(r.name) ? "Das Wohnzimmer mit Essbereich" : "Das Wohnzimmer";
  if (r.typ === "essen") return "Der Essbereich";
  if (r.typ === "schlafen") return /eltern/i.test(r.name) ? "Das Elternschlafzimmer" : "Das Schlafzimmer";
  if (r.typ === "kind") return /kind/i.test(r.name) ? `Das Kinderzimmer${nr ? ` ${nr}` : ""}` : `Das ${r.name}`;
  if (r.typ === "kueche") return "Die Küche";
  if (r.typ === "bad") return "Das Bad";
  if (r.typ === "wc") return /g(ä|ae)ste/i.test(r.name) ? "Das Gäste-WC" : "Das WC";
  if (r.typ === "flur") return /treppe/i.test(r.name) ? "Der Flur mit Treppe" : /diele/i.test(r.name) ? "Die Diele" : "Der Flur";
  if (r.typ === "garderobe") return "Die Garderobe";
  if (/hauswirtschaft/i.test(r.name)) return "Der Hauswirtschaftsraum";
  if (/ankleide/i.test(r.name)) return "Die Ankleide";
  return `Der ${r.name}`;
}
const RUNDGANG_MS = 15 * 60 * 1000; // "nächster Raum" zählt nur in den 15 Minuten nach dem letzten Raum

/**
 * text: was Kevin gesagt hat. bau: letzter Werkstatt-Bau mit Haus (oder null). stand: { id, idx } vom letzten Mal.
 * Gibt null zurück (nicht zuständig) oder { answer, actions, stand }.
 */
export function innenAntwort(text, bau, stand = {}) {
  const t = norm(text);
  if (!t || t.length > 160) return null;
  const haus = bau?.plan?.haus || null;
  const imRundgang = Boolean(haus && stand.id === bau.id && stand.idx >= 0 && Date.now() - (stand.zeit || 0) < RUNDGANG_MS);
  const innen = INNEN.test(t);
  const raum = raumWunsch(t);
  const zeigVerb = /^(bitte )?(zeig|zeige|geh|gehe|geh mal|lauf|bring mich|wechsel|wechsle|schau|spring|und|jetzt|dann|in (die|das|den))\b/.test(t);

  if (AUSSEN.test(t) && haus && (imRundgang || /rundgang|wohnung|haus/.test(t))) {
    return { answer: "Okay, wir sind wieder draußen.", actions: ["werkstatt_aussen"], stand: { id: bau.id, idx: -1 } };
  }

  // Ohne gebautes Haus: nur antworten, wenn klar nach einer Innenansicht gefragt wird.
  if (!haus) {
    if (innen && (HAUSWORT.test(t) || raum)) {
      return {
        answer: "Ich habe gerade keine Wohnung und kein Haus gebaut, das ich dir von innen zeigen kann. Sag zum Beispiel: Friday, bau mir eine Wohnung mit 80 Quadratmetern. Danach sagst du: Friday, zeig mir die Wohnung von innen.",
        actions: [],
        stand: { id: 0, idx: -1 },
      };
    }
    return null;
  }

  const liste = rundgang(haus);
  if (!liste.length) return null;

  let idx = -1, erstes = false;
  if (raum && (innen || imRundgang || zeigVerb)) {
    const passend = liste.map((r, i) => ({ r, i })).filter(({ r }) => r.typ === raum.typ || (raum.typ === "wohnen" && r.typ === "essen" && /wohnen/i.test(r.name)));
    if (!passend.length) {
      const da = [...new Set(liste.map((r) => r.name))].slice(0, 8).join(", ");
      return { answer: `${TYP_NAME[raum.typ] ? `Ein${raum.typ === "kueche" || raum.typ === "garderobe" ? "e" : ""} ${TYP_NAME[raum.typ]}` : "Den Raum"} gibt es in diesem Entwurf nicht. Da sind: ${da}.`, actions: [], stand };
    }
    // "Kinderzimmer 2": erst den Raum mit dieser Nummer im Namen, sonst den zweiten seiner Art.
    const mitNr = raum.nr ? passend.find(({ r }) => new RegExp(`\\b${raum.nr}$`).test(r.name)) || passend[raum.nr - 1] : null;
    idx = (mitNr || passend[0]).i;
    erstes = !imRundgang;
  } else if (imRundgang && ZURUECK.test(t)) {
    idx = (stand.idx - 1 + liste.length) % liste.length;
  } else if (imRundgang && WEITER.test(t) && (/\b(raum|zimmer)\b/.test(t) ? t.split(" ").length <= 6 : t.split(" ").length <= 2)) {
    // v3.0.0: "Wann ist der nächste Raketenstart?" ist kein Rundgang-Befehl – ohne "Raum" nur kurze Sätze wie "weiter".
    idx = (stand.idx + 1) % liste.length;
  } else if (innen && (HAUSWORT.test(t) || imRundgang || t.split(" ").length <= 5)) {
    idx = Math.max(0, liste.findIndex((r) => r.typ === "flur" || r.typ === "garderobe"));
    if (liste[idx]?.typ !== "flur") idx = Math.max(0, liste.findIndex((r) => r.typ === "wohnen"));
    erstes = true;
  } else return null;

  const r = liste[idx];
  const wo = haus.etagen.filter((e) => e.nr >= 0).length > 1 ? ` im ${r.etage === 0 ? "Erdgeschoss" : `${r.etage}. Obergeschoss`}` : "";
  const whg = r.whg && r.whg !== "Haus" ? ` Wir sind in ${r.whg.replace("Whg", "Wohnung")}.` : "";
  const answer = erstes
    ? `Okay, ich gehe mit dir rein.${whg} ${raumText(r)}${wo}, rund ${qm(r.flaeche)}. Sag „nächster Raum“ oder nenn einen Raum, zum Beispiel Küche oder Bad. Mit „von außen“ gehen wir wieder raus.`
    : `${raumText(r)}${wo}, rund ${qm(r.flaeche)}.`;
  return {
    answer,
    actions: [`werkstatt_innen:${JSON.stringify({ id: bau.id, etage: r.etage, raum: r.raum })}`],
    stand: { id: bau.id, idx, zeit: Date.now() },
  };
}
