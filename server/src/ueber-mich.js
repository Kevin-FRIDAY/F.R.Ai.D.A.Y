// "Was Friday über mich weiß" (v10.0.0, Erweiterungspaket Punkt 7).
// Ein Fenster, das ALLES zeigt, was Friday über Boss gespeichert hat – aus den vorhandenen Modulen, nichts doppelt:
//   Gedächtnis (Langzeit, mit Schubladen) · Kurzzeit · Projekte · Kennenlernen · Mein Profil · erkannte Gewohnheiten ·
//   gelernte Abläufe · Gesprächsverläufe · Fridays Datenbank (nur Anzahl, Inhalt im Fenster Datenbank).
// Jeder Eintrag lässt sich einzeln löschen, jeder Bereich auch ganz (mit Rückfrage im Dashboard).
import * as store from "./store.js";
import * as gedaechtnis from "./gedaechtnis.js";
import * as kennenlernen from "./kennenlernen.js";
import * as profil from "./profil.js";
import * as vorlieben from "./vorlieben.js";
import * as privatmodus from "./privatmodus.js";
import { eintragen } from "./logbuch.js";
import { sauber } from "./wunsch-hilfe.js";

const KANAELE = ["web", "telegram", "siri", "uhr", "briefing"];

/** Gesamtbild für das Fenster. */
export function bild() {
  const fakten = gedaechtnis.fakten().slice().reverse();
  const kurz = gedaechtnis.kurzzeit().slice().reverse();
  const projekte = gedaechtnis.projekte();
  const kl = kennenlernen.stand();
  const p = profil.laden();
  const profilFelder = Object.entries(profil.FELDER)
    .filter(([k]) => p[k])
    .map(([k, [label]]) => ({ feld: k, label, wert: String(p[k]).slice(0, 200) }));
  let gewohnheiten = "";
  try { const v = vorlieben.gespeichert(); if (v) gewohnheiten = vorlieben.satz(v).replace(/\s+/g, " ").trim(); } catch { /* egal */ }
  const verlauf = KANAELE.map((k) => ({ kanal: k, nachrichten: store.getHistory(k).length })).filter((x) => x.nachrichten);
  let archiv = 0;
  try { archiv = store.leseArchiv().length; } catch { /* egal */ }
  const schubladen = gedaechtnis.SCHUBLADEN;
  return {
    privat: privatmodus.stand(),
    mitlernen: kl.mitlernen,
    kennt_prozent: kl.grad,
    gedaechtnis: fakten.map((m) => ({ id: m.id, text: m.text, schublade: m.schublade, symbol: schubladen[m.schublade]?.[0] || "📌", bereich: schubladen[m.schublade]?.[1] || "Sonstiges", quelle: m.quelle || "", at: m.created || null })),
    kurzzeit: kurz.map((k) => ({ id: k.id, text: k.art === "thema" ? `Thema: ${k.text}` : k.text, art: k.art, at: k.zuletzt || k.erstellt || null })),
    projekte: projekte.map((x) => ({ id: x.id, name: x.name, notizen: (x.notizen || []).length, aktiv: Boolean(x.aktiv), status: x.status })),
    kennenlernen: kl.fragen.filter((f) => f.antwort).map((f) => ({ id: f.id, label: f.label, antwort: f.antwort })),
    nebenbei: kl.gelernt.map((g) => ({ schluessel: g.schluessel, text: g.du || g.text })),
    profil: profilFelder,
    profil_friday_darf: p.friday_darf !== false,
    gewohnheiten,
    ablaeufe: gedaechtnis.ablaeufe().map((a) => ({ id: a.id, name: a.name, schritte: a.schritte.length })),
    verlauf,
    archiv,
    summe: fakten.length + kurz.length + projekte.length + profilFelder.length + kl.gelernt.length,
  };
}

/** Einen Eintrag löschen. art: gedaechtnis | kurzzeit | projekt | kennenlernen | nebenbei | profil | ablauf | verlauf | gewohnheiten */
export function loeschen(art, id) {
  const i = String(id || "");
  switch (art) {
    case "gedaechtnis": {
      const m = store.getMemories().find((x) => x.id === i);
      if (!m) return { error: "Eintrag nicht gefunden." };
      // Einträge aus dem Kennenlernen gehören dort mit gelöscht, sonst tauchen sie wieder auf.
      if (m.schluessel?.startsWith("kl:")) { kennenlernen.merkeAntwort(m.schluessel.slice(3), ""); return { ok: true }; }
      if (m.schluessel) { kennenlernen.gelerntLoeschen(m.schluessel); store.save("memory", store.getMemories().filter((x) => x.id !== i)); return { ok: true }; }
      return gedaechtnis.faktLoeschen(i);
    }
    case "kurzzeit": return gedaechtnis.kurzWeg(i);
    case "projekt": return gedaechtnis.projektSetzen(i, { weg: true });
    case "kennenlernen": return kennenlernen.merkeAntwort(i, "");
    case "nebenbei": return kennenlernen.gelerntLoeschen(i);
    case "profil": {
      if (!profil.FELDER[i]) return { error: "Unbekanntes Feld." };
      return profil.speichern({ [i]: "" });
    }
    case "ablauf": return gedaechtnis.ablaufLoeschen(i);
    case "verlauf": {
      if (!KANAELE.includes(i)) return { error: "Unbekannter Kanal." };
      store.clearHistory(i);
      eintragen({ bereich: "gedaechtnis", titel: `Gesprächsverlauf gelöscht (${i})`, quelle: "dashboard" });
      return { ok: true };
    }
    case "gewohnheiten": {
      store.save("vorlieben", {});
      eintragen({ bereich: "gedaechtnis", titel: "Erkannte Gewohnheiten zurückgesetzt", quelle: "dashboard" });
      return { ok: true };
    }
    default: return { error: "Unbekannte Art." };
  }
}

/** Einen ganzen Bereich leeren (Dashboard fragt vorher nach). */
export function bereichLeeren(art) {
  const b = bild();
  let n = 0;
  const weg = (a, id) => { const r = loeschen(a, id); if (!r?.error) n++; };
  if (art === "gedaechtnis") b.gedaechtnis.forEach((x) => weg("gedaechtnis", x.id));
  else if (art === "kurzzeit") b.kurzzeit.forEach((x) => weg("kurzzeit", x.id));
  else if (art === "projekt") b.projekte.forEach((x) => weg("projekt", x.id));
  else if (art === "kennenlernen") b.kennenlernen.forEach((x) => weg("kennenlernen", x.id));
  else if (art === "nebenbei") b.nebenbei.forEach((x) => weg("nebenbei", x.schluessel));
  else if (art === "profil") b.profil.forEach((x) => weg("profil", x.feld));
  else if (art === "ablauf") b.ablaeufe.forEach((x) => weg("ablauf", x.id));
  else if (art === "verlauf") b.verlauf.forEach((x) => weg("verlauf", x.kanal));
  else return { error: "Unbekannter Bereich." };
  eintragen({ bereich: "gedaechtnis", titel: `Bereich geleert: ${art} (${n} Einträge)`, quelle: "dashboard" });
  return { ok: true, geloescht: n };
}

const OEFFNEN = /^(?:(?:zeig|zeige|öffne|oeffne)(?: mir)? (?:alles,? )?(?:was du (?:alles )?über mich (?:weißt|weisst|gespeichert hast)|was friday über mich weiß|meine (?:gespeicherten )?daten|mein gedächtnis|deine daten über mich)|was hast du (?:alles )?(?:über mich )?gespeichert|was speicherst du (?:alles )?über mich|was friday über mich weiß|was weißt du (?:alles )?über mich|was weisst du (?:alles )?(?:über|ueber) mich|was weißt du von mir)$/;

/** Sprachbefehl ohne Claude: öffnet das Fenster und sagt kurz, wie viel Friday weiß. */
export function quickCommand(text) {
  const { k } = sauber(text);
  if (!OEFFNEN.test(k)) return null;
  const b = bild();
  const beispiele = [...b.kennenlernen.slice(0, 2).map((x) => `${x.label}: ${x.antwort}`), ...b.gedaechtnis.filter((x) => !x.text.startsWith("Friday hat")).slice(0, 2).map((x) => x.text)];
  const teile = [];
  if (b.gedaechtnis.length) teile.push(`${b.gedaechtnis.length} ${b.gedaechtnis.length === 1 ? "Sache" : "Sachen"} im Gedächtnis`);
  if (b.profil.length) teile.push(`${b.profil.length} Angaben im Profil`);
  if (b.projekte.length) teile.push(`${b.projekte.length} ${b.projekte.length === 1 ? "Projekt" : "Projekte"}`);
  const anfang = teile.length ? `Ich habe ${teile.join(", ")}.` : "Ich habe mir noch kaum etwas über dich gemerkt.";
  const bsp = beispiele.length ? ` Zum Beispiel: ${beispiele.slice(0, 3).join("; ")}.` : "";
  return { answer: `${anfang}${bsp} Alles siehst du jetzt im Fenster, dort kannst du jeden Eintrag löschen.${b.privat.an ? " Der Privatmodus ist gerade an, ich speichere also nichts Neues." : ""}`, actions: ["ueber_mich"] };
}

export function ueberMichRouten(app) {
  app.get("/api/ueber-mich", (_req, res) => res.json(bild()));
  app.post("/api/ueber-mich/loeschen", (req, res) => {
    const { art, id, alles } = req.body || {};
    const r = alles ? bereichLeeren(String(art || "")) : loeschen(String(art || ""), id);
    if (r?.error) return res.status(400).json(r);
    res.json({ ok: true, ...r, bild: bild() });
  });
  app.post("/api/ueber-mich/mitlernen", (req, res) => {
    kennenlernen.einstellen({ mitlernen: req.body?.an !== false });
    res.json(bild());
  });
}
