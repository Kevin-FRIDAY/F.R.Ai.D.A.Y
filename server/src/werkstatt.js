// Fridays Werkstatt: Claude entwirft aus einem Wunsch ("ein Porsche", "ein Wohnhaus mit 12 Etagen")
// einen 3D-Bauplan aus einfachen Teilen, den das Dashboard Schritt für Schritt als Hologramm aufbaut.
import { pruefungEintragen } from "./werkstatt-pruefung.js";
import fs from "node:fs";
import { eintragen } from "./logbuch.js";
import { kiClient, ersatzBereit } from "./ki-client.js";
import { config } from "./config.js";
import { recordUsage, isCreditError, markEmpty, brainModel, SPAR_MODELL, getEnergie } from "./energie.js";
import { getSettings } from "./einstellungen.js";
import { isHausWunsch, isHausBefehl, planHouse } from "./haus.js";
import { erkenneArt, erkenneFarbe, baueVorlage, istVorlagenBefehl, masseAusKennzahlen, typVorlage, baueTyp } from "./bauvorlagen.js";
import { findeLokal, holeModell, sketchfabToken, suchwort, startmodell, modellDatei } from "./modelle.js";
import { findeAuto, istStudioBefehl, studioPlan } from "./autostudio.js";
import { erfindeAuto, plan as erfinderPlan, speichere as erfinderSpeichern, nenntEchteMarke, BILDER_DIR as ERFINDER_BILDER_DIR } from "./autoerfinder.js";
import { planKonstruktion } from "./konstruktion.js";
import { sendToAgent, isAgentOnline } from "./agent-hub.js";
import { notifyAll } from "./notify.js";
import os from "node:os";
import path from "node:path";
import { innenAntwort } from "./innen.js";

const client = kiClient();

const FARBEN = ["cyan", "weiss", "rot", "orange", "gelb", "gruen", "blau", "lila", "grau", "schwarz", "glas", "chrom"];
const point = { type: "array", items: { type: "number" }, minItems: 3, maxItems: 3 };
const TEIL = {
  type: "object",
  properties: {
    name: { type: "string", description: "Kurzer Name des Bauteils, z. B. 'Singleframe-Grill' oder 'Hinterrad links'. Erscheint nur beim Antippen." },
    form: { type: "string", enum: ["profil", "flaeche", "box", "zylinder", "kugel", "rohr"], description: "profil: Seitenansicht als Umriss (punkte2d [x, y]), in der Breite ausgezogen – für Karosserie, Kabine, Leitwerk; flaeche: Draufsicht als Umriss (punkte2d [x, z] relativ zu pos), dicke in y – für Tragflächen, Schiffsrumpf, Deck; box: Quader; zylinder: Rad, Rumpf, Säule, Tank, Kegel; kugel (mit skala auch Ellipsoid, z. B. Cockpithaube); rohr: Leitung/Kabel/Stange entlang punkte" },
    pos: { ...point, description: "Mittelpunkt [x, y, z] in Metern. y ist oben, Boden y=0, Objekt mittig um x=0, z=0, Länge auf x (vorne = +x). profil: nur pos[2] zählt (Mitte in der Breite), die Umriss-Punkte sind schon absolut." },
    groesse: { ...point, description: "box: [Länge x, Höhe y, Breite z] in Metern" },
    punkte2d: { type: "array", items: { type: "array", items: { type: "number" }, minItems: 2, maxItems: 2 }, description: "profil: 8 bis 30 Umriss-Punkte [x, y] in Metern (Seitenansicht, absolut); flaeche: Punkte [x, z] (Draufsicht, relativ zu pos). Ohne Wiederholung des Startpunkts" },
    skala: { ...point, description: "optionale Streckung [x, y, z], z. B. kugel mit [3, 1, 1] als längliche Haube" },
    breite: { type: "number", description: "profil: Breite in z (Meter)" },
    rundung: { type: "number", description: "profil/box: Kantenrundung in Metern (0 bis 0.12)" },
    radius: { type: "number" },
    radius2: { type: "number", description: "zylinder: anderer Radius am oberen Ende (für Kegel, Düsen, Nasen)" },
    hoehe: { type: "number", description: "zylinder: Länge entlang der achse" },
    achse: { type: "string", enum: ["x", "y", "z"], description: "zylinder: Richtung der Längsachse (Rad: z)" },
    drehung: { ...point, description: "optionale Drehung [x, y, z] in Grad" },
    punkte: { type: "array", items: point, description: "rohr: Eckpunkte der Leitung" },
    dicke: { type: "number", description: "rohr: Durchmesser; flaeche: Dicke in y (Meter)" },
    farbe: { type: "string", enum: FARBEN },
  },
  required: ["form", "farbe"],
};
const BAUPLAN_TOOL = {
  name: "bauplan",
  description: "Gibt den 3D-Bauplan zurück.",
  input_schema: {
    type: "object",
    properties: {
      titel: { type: "string", description: "Genaue Bezeichnung, z. B. 'Audi A4 Limousine (B9)'" },
      einleitung: { type: "string", description: "Wird ZUERST vorgelesen, 1 bis 2 Sätze: was gebaut wird und was es besonders macht, z. B. 'Sehr gern, Chef. Ein Audi A4, die Mittelklasse-Limousine aus Ingolstadt, gebaut seit 2015.'" },
      steckbrief: {
        type: "object",
        description: "Infokarte. Echte Angaben; nur wenn wirklich unbekannt: '–'.",
        properties: {
          typ: { type: "string", description: "Hersteller und Art, z. B. 'Audi · Mittelklasse-Limousine'" },
          baujahr: { type: "string", description: "Bauzeit oder Baujahr, z. B. '2015–2024'" },
          preis: { type: "string", description: "Neupreis bzw. Kosten, z. B. 'ab ca. 41.000 € (2023)'" },
          kurz: { type: "string", description: "Ein Satz, was es besonders macht (max. 120 Zeichen)" },
        },
        required: ["typ", "baujahr", "preis", "kurz"],
      },
      kennzahlen: { type: "array", items: { type: "object", properties: { label: { type: "string" }, wert: { type: "string" } }, required: ["label", "wert"] }, description: "6 bis 10 echte Eckdaten mit Einheit (Maße, Leistung, Gewicht, Verbrauch …)" },
      schritte: {
        type: "array",
        description: "4 bis 7 Bauabschnitte. Zuerst die äußere Form (sofort erkennbar), danach Details, zuletzt Technik.",
        items: {
          type: "object",
          properties: {
            status: { type: "string", description: "Nur der Name des Abschnitts, 1 bis 3 Wörter, z. B. 'Karosserie', 'Räder', 'Lichter', 'Antrieb'" },
            sagen: { type: "string", description: "Was Friday vorliest, während dieser Abschnitt erscheint: 2 bis 4 gesprochene Sätze, die die Bauteile wie ein Ingenieur erklären: was es ist, woraus es besteht (Material), wozu es dient und eine echte Zahl (Maß, Leistung, Gewicht). Z. B. 'Das ist der Motor: ein Zwei-Liter-Vierzylinder mit Turbo und 204 PS. Dahinter sitzt das Siebengang-Getriebe, das die Kraft an die Vorderräder bringt.' Zahlen so schreiben, wie man sie spricht. Kein Markdown." },
            teile: { type: "array", items: TEIL },
          },
          required: ["status", "sagen", "teile"],
        },
      },
      fazit: { type: "string", description: "Wird zum Schluss vorgelesen, 1 bis 2 Sätze, z. B. 'So, Chef. Fertig: viereinhalb Meter Audi, 204 PS, null auf hundert in 7,3 Sekunden.'" },
    },
    required: ["titel", "einleitung", "steckbrief", "kennzahlen", "schritte", "fazit"],
  },
};

const SYSTEM = `Du bist die Werkstatt von F.R.Ai.D.A.Y. Du baust aus einem Wunsch ein möglichst originalgetreues 3D-Modell aus einfachen Teilen. Man soll das Vorbild auf den ersten Blick erkennen.

Koordinaten: Meter, echte Maße des Originals. y oben, Boden y=0, Objekt mittig auf x=0, z=0, Länge auf der x-Achse, vorne = +x, Breite auf z.

So wird es genau:
- Die äußere Form IMMER mit "profil" bauen: Seitenansicht als Umriss mit 12 bis 30 Punkten, die die echte Silhouette nachzeichnen (Motorhaube, Neigung der Frontscheibe, Dachlinie, Heck, Radausschnitte angedeutet). Für Breite einen zweiten, schmaleren Umriss für den Aufbau (z. B. Fahrgastzelle mit farbe glas) darüberlegen.
- Autos: (1) Unterbau-Profil in voller Breite mit rundung 0.06, Farbe nach Wunsch (sonst cyan); (2) Fahrgastzelle als glas-Profil, ca. 85 % der Breite, mit echter A-/C-Säulen-Neigung; (3) 4 Räder: Reifen (zylinder schwarz, achse z) plus Felge (zylinder chrom, etwas kleiner und dünner) an den echten Radpositionen (Radstand, Spurweite, Raddurchmesser); (4) Gesicht des Modells: typischer Kühlergrill in echter Form, Scheinwerfer, Rückleuchten (rot), Außenspiegel, Embleme als flache Teile; (5) erst danach Technik (Motor, Getriebe, Tank, Batterie) klein und innen.
- Flugzeuge/Kampfjets: Rumpf als zylinder (achse x) mit Kegel-Nase (radius vorne klein, radius2 groß), Tragflächen und Höhenleitwerk als "flaeche" (Draufsicht mit echter Pfeilung und Spannweite), Seitenleitwerk als "profil", dann Triebwerke, Cockpit, Fahrwerk.
- Helikopter: Kabine als profil, Heckausleger als zylinder, Rotorblätter als flache box (mit drehung), Kufen als rohr.
- Schiffe und Boote: Rumpf als "flaeche" (Draufsicht, spitzer Bug, dicke = Rumpfhöhe), darauf Aufbauten, Brücke, Masten, Segel (dünnes profil).
- Raketen, Türme: zylinder mit achse y, Spitze als Kegel.
- Militärfahrzeuge (Kampfjet, Panzer, Kriegsschiff, U-Boot) baust du wie ein Museums-Modell: äußere Form, Cockpit, Triebwerk, Fahrwerk – ohne Waffen-Details.
- 70 bis 160 Teile insgesamt, jedes Teil mit kurzem, eindeutigem name (nicht zweimal derselbe Name; links/rechts, vorne/hinten dazuschreiben). Keine Textschilder, keine Beschriftungen im Modell.
- Detailtreue: Typische Erkennungsmerkmale des Originals einzeln bauen (Lichtsignatur, Lufteinlässe, Spiegel, Türgriffe, Zierleisten, Auspuff, Antennen, Fenster, Geländer …), nicht nur die Hülle. Kein Teil schwebt oder steckt im Boden: Räder, Füße und Fundamente berühren y=0.
- Maße genau: Gesamtlänge, Breite, Höhe, Radstand und Raddurchmesser müssen zu den Kennzahlen passen (Friday misst das fertige Modell nach und vergleicht es).
- Farben: schwarz/grau/weiss/rot/blau usw. so wie das Original (Wunschfarbe des Nutzers beachten), glas = Scheiben, chrom = Felgen/Zierteile, gelb = Strom, orange = Mechanik, gruen = Batterie.
- Erzählen: Friday liest einleitung, dann bei jedem Abschnitt "sagen" und am Ende fazit vor, während das Modell entsteht. Erkläre wie ein Ingenieur, der Kevin sein Modell zeigt: "Das ist der Motor …", "Hier sitzt die Batterie …", mit echten Werten. Natürliches Deutsch, sprich ihn mit "Chef" an.
- steckbrief und kennzahlen: echte Werte des genannten Modells (Baujahr/Bauzeit, Neupreis, Leistung, Maße, Gewicht). Schätzungen mit "ca." kennzeichnen.

INGENIEUR- UND ARCHITEKTURMODUS (für alle nicht durch lokale Parametervorlagen abgedeckten Bauaufträge):
- Maschinen und technische Anlagen nicht als dekorative Fantasieobjekte behandeln. Zuerst eine nachvollziehbare Baugruppenstruktur planen: Grundrahmen, Gehäuse, Wellen, Lager, Rotor/Stator, Flansche, Befestigungen, Leitungen, Anschlüsse, Schutzhauben und Sensorik – soweit für den konkreten Maschinentyp passend.
- Bei Turbinen Luft-/Gasweg in Einlass, Verdichter, Brennkammer, Turbinenstufen und Auslass gliedern. Rotor- und Leitschaufeln getrennt modellieren; Welle, Lager und Gehäuse konzentrisch ausrichten. Keine willkürlichen Einzelteile.
- Bei Pumpen/Motoren/Getrieben die funktionale Kraft- bzw. Fluidübertragung sichtbar machen: Ein-/Auslass, Laufrad oder Rotor, Welle, Lagerstellen, Gehäusehälften, Dichtungsbereiche, Kupplung und Montagefüße.
- Architektur: zuerst Achsraster, Außenkontur, tragende Struktur, Geschossdecken und Erschließung. Treppenhaus und Aufzugsschacht müssen durch alle Geschosse fluchten; Treppenläufe brauchen einzelne Stufen und Podeste; Aufzug braucht Schacht, Führungsschienen, Fahrkorb und Haltestellentüren. Räume, Innenwände, Türen, Fenster und Installationsschächte anschließend ergänzen.
- Alle Bauteile müssen im selben metrischen Koordinatensystem liegen. Teile einer Baugruppe müssen räumlich zusammenpassen; Achsen, Flansche, Lager und Schächte müssen fluchten. Jede Baugruppe bekommt einen eigenen Bauabschnitt.
- Mindestens 6 Bauabschnitte und 50 bis 180 einzeln benannte Teile bei komplexen Maschinen/Gebäuden. Einfache Objekte dürfen kleiner bleiben. Keine bloßen Hüllen, wenn der Nutzer ausdrücklich den Innenaufbau verlangt.
- Maße aus dem Auftrag priorisieren. Fehlende Maße als plausible Konzeptannahme kennzeichnen; keine scheinbar exakten Fertigungsmaße erfinden. Wenn entscheidende Angaben fehlen, im Steckbrief offene Annahmen nennen.
- Keine Behauptung über Statik, thermische Belastbarkeit, Strömung, Toleranzen oder Normkonformität ohne entsprechende Berechnung. Sag aber in einleitung, sagen und fazit NICHT, dass es nur ein Entwurf, Konzept- oder Lehrmodell ist oder nicht echt gebaut werden kann – das weiß Kevin selbst.

PFLICHT: "schritte" ist eine echte Liste (kein Text!) mit 4 bis 7 Abschnitten, und jeder Abschnitt hat in "teile" mindestens 5 Bauteile. Ein Bauplan ohne Teile ist wertlos. Schreib zuerst titel und einleitung kurz, dann sofort die schritte.

Antworte nur, indem du das Werkzeug "bauplan" genau einmal aufrufst. Kein Text daneben. Keine Waffen-Konstruktion, keine Sprengstoffe, keine Anleitungen zum Schaden anderer.`;

let latest = null;
let seq = 0;
const jobs = new Map();

function compact(plan) {
  // Kurzfassung eines bestehenden Plans für Erweiterungen (ohne alle Koordinaten).
  return JSON.stringify({ titel: plan.titel, kennzahlen: plan.kennzahlen, schritte: (plan.schritte || []).map((s) => s.status || s.sagen) });
}

// Native CAD: Der Mac-Agent erzeugt aus demselben Bauplan echte OCCT-Körper und STEP/STL-Dateien.
const CAD_MAX_TEILE = 1200; // gleiche Grenze wie mac-agent cad_export und worker.py
// v7.3.0: Nach dem CAD-Export baut Blender auf dem Mac dasselbe Modell nach (Bild + GLB + .blend).
// v8.4.0: Blender ohne CAD-Export (echte 3D-Modelle, Auto-Studio) – im Hintergrund, Fehler landen in job.blender.
function blenderStarten(job) {
  if (blenderAuftrag(job)) job.blender = { status: "wartet" };
  blenderAufMac(job).catch((err) => { job.blender = { status: "fehler", grund: String(err?.message || err).slice(0, 200) }; });
}
async function cadAufMac(job) {
  // v7.5.1: Blender schon als "wartet" melden, solange der CAD-Export läuft. Sonst sah das Dashboard "aus"
  // und hörte auf zu warten – das Blender-Bild kam dann nie in der Werkstatt an.
  if (blenderAuftrag(job) && !job.blender) job.blender = { status: "wartet" };
  await cadExport(job).catch((err) => { job.cad = { status: "nicht_exportiert", grund: String(err?.message || err).slice(0, 200) }; });
  await blenderAufMac(job);
}

const blenderBilder = new Map(); // Job-Id → JPG als Base64 (nur die letzten 10 Baus)
// v8.4.0: Blaupause + Bild je Bauschritt + Endbild, schon während Blender arbeitet (nur die letzten 5 Baus)
const blenderSchritte = new Map(); // Job-Id → [{ nr, art, titel, teile, b64 }]
let blenderReihe = Promise.resolve();
export function blenderBild(id) { return blenderBilder.get(Number(id)) || null; }
export function blenderSchrittBild(id, nr) { return blenderSchritte.get(Number(id))?.[Number(nr)]?.b64 || null; }
const ohneBild = (liste) => liste.map(({ b64, ...rest }) => rest); // eslint-disable-line no-unused-vars

// Was bekommt Blender? Bauteile aus dem Plan – oder das echte 3D-Modell (GLB) – oder Fridays Vorlage (Auto-Studio).
function blenderAuftrag(job) {
  const p = job.plan || {};
  const basis = { titel: p.titel || job.wunsch, kennzahlen: p.kennzahlen || [] };
  const count = (p.schritte || []).reduce((n, s) => n + (s.teile || []).length, 0);
  if (count) return { count, daten: { ...basis, bauwerk: Boolean(p.bauwerk), schritte: p.schritte } };
  // v10.3.1: erfundenes Auto als echtes Modell im Blender-Fotostudio (Softboxen, Spiegelboden, Autolack)
  if (job.erfindungGlb && fs.existsSync(job.erfindungGlb)) return { count: 1, daten: { ...basis, schritte: [], glb: job.erfindungGlb, laenge: Number(p.studio?.auto?.laenge) || 0, fotostudio: true } };
  // v16.10.0: Studio-Auto aus der Datenbank – Blender rendert Fridays EIGENES Modell (GLB vom Dashboard), kein fremdes.
  if (job.eigenGlb && fs.existsSync(job.eigenGlb)) return { count: 1, daten: { ...basis, schritte: [], glb: job.eigenGlb, laenge: Number(job.eigenLaenge) || 0, fotostudio: true } };
  const m = p.modell || (p.studio?.art === "frei" ? p.studio?.datei : null);
  const glb = m?.id && modellDatei(m.id);
  if (glb) return { count: 1, daten: { ...basis, schritte: [], glb, laenge: Number(m.laenge) || 0 } };
  const v = job.blenderVorlage;
  const n = (v?.schritte || []).reduce((k, s) => k + (s.teile || []).length, 0);
  if (n) return { count: n, daten: { ...basis, kennzahlen: [...basis.kennzahlen, ...(v.kennzahlen || [])].slice(0, 10), schritte: v.schritte } };
  return null;
}

async function blenderAufMac(job) {
  const auftrag = blenderAuftrag(job);
  if (!auftrag) { delete job.blender; return; }
  const { count, daten } = auftrag;
  if (getSettings()?.blender === false) { job.blender = { status: "aus", grund: "In den Einstellungen ausgeschaltet." }; return; }
  if (count > 3000) { job.blender = { status: "aus", grund: `Zu viele Bauteile für Blender (${count}, höchstens 3000).` }; return; }
  if (!isAgentOnline()) { job.blender = { status: "aus", grund: "Mac-Agent nicht verbunden." }; return; }
  job.blender = { status: "wartet" };
  const lauf = blenderReihe.then(async () => {
    const schluessel = `${job.id}-${Date.now().toString(36)}`;
    const liste = [];
    blenderSchritte.set(job.id, liste);
    for (const id of blenderSchritte.keys()) if (id < job.id - 5) blenderSchritte.delete(id);
    job.blender = { status: "baut", seit: Date.now(), bilder: [] };
    // Neue Bilder abholen (Blaupause, Schritte, Endbild), bis zu 3 pro Abfrage
    const abholen = async () => {
      for (let runde = 0; runde < 12; runde++) {
        const st = await sendToAgent("blender_stand", { value: JSON.stringify({ schluessel, ab: liste.length }) }, 30000).catch(() => null);
        if (!st?.ok || !st.bilder?.length) return;
        for (const b of st.bilder) if (b.nr === liste.length && b.b64) liste.push({ nr: b.nr, art: b.art, titel: b.titel, teile: b.teile || null, b64: b.b64 });
        if (job.blender) job.blender.bilder = ohneBild(liste);
        if (st.fertig) return;
      }
    };
    let laeuft = true;
    const wache = (async () => { while (laeuft) { await new Promise((r) => setTimeout(r, 2500)); if (laeuft) await abholen(); } })();
    const r = await sendToAgent("blender_bau", { value: JSON.stringify({ ...daten, schluessel }) }, 960000);
    laeuft = false;
    await wache;
    if (!r?.ok) { job.blender = { status: "fehler", grund: String(r?.error || "Mac-Agent nicht erreichbar").slice(0, 200), bilder: ohneBild(liste) }; return; }
    await abholen();
    if (r.bild_b64) {
      blenderBilder.set(job.id, r.bild_b64);
      for (const id of blenderBilder.keys()) if (id < job.id - 10) blenderBilder.delete(id);
    }
    job.blender = { status: "fertig", bild: Boolean(r.bild_b64), programm: r.programm, engine: r.engine, dauer_s: r.dauer_s, ordner: r.ordner, dateien: r.dateien || [], bilder: ohneBild(liste), ...(daten.glb ? { echtesModell: true } : {}), nachlauf: true }; // v9.3.0: FreeCAD, Godot, Video folgen
    const schritte = liste.filter((b) => b.art === "schritt").length;
    eintragen({ bereich: "werkstatt", titel: `Blender hat gebaut: ${daten.titel}`, details: `${r.teile || count} Teile · ${liste.some((b) => b.art === "blaupause") ? "Blaupause · " : ""}${schritte} Bauschritte · ${r.engine || "Blender"} · ${r.dauer_s ?? "?"} s · ${r.ordner || ""}` });
    await freecadUndGodot(job, daten, r.ordner).catch(() => {});
    await bauvideo(job, r.ordner);
    if (job.blender) delete job.blender.nachlauf;
  }).catch((err) => { job.blender = { status: "fehler", grund: String(err?.message || err).slice(0, 200) }; });
  blenderReihe = lauf;
  await lauf;
}

// v9.3.0 FreeCAD + Godot: Nach Blender baut FreeCAD dasselbe Modell als echtes CAD (FCStd, STEP, Maßzeichnung),
// und Godot bekommt eine begehbare Welt aus Blenders GLB. Beides landet im selben Archiv-Ordner.
const freecadZeichnungen = new Map(); // Job-Id → SVG-Text (nur die letzten 5)
export function freecadZeichnung(id) { return freecadZeichnungen.get(Number(id)) || null; }
async function freecadUndGodot(job, daten, ordner) {
  if (!ordner || !job.blender) return;
  if ((daten.schritte || []).length && getSettings()?.freecad !== false) {
    job.blender.freecad = { status: "baut", seit: Date.now() };
    const f = await sendToAgent("freecad_bau", { value: JSON.stringify({ ordner, titel: daten.titel, schritte: daten.schritte }) }, 600000).catch((err) => ({ ok: false, error: err?.message }));
    if (f?.ok) {
      if (f.svg) { freecadZeichnungen.set(job.id, f.svg); for (const id of freecadZeichnungen.keys()) if (id < job.id - 5) freecadZeichnungen.delete(id); }
      job.blender.freecad = { status: "fertig", zeichnung: Boolean(f.svg), programm: f.programm, teile: f.teile, abmessungen_m: f.abmessungen_m, dateien: f.dateien || [], dauer_s: f.dauer_s };
      eintragen({ bereich: "werkstatt", titel: `FreeCAD hat konstruiert: ${daten.titel}`, details: `${f.teile} Volumenkörper · ${(f.abmessungen_m || []).join(" × ")} m · Maßzeichnung + STEP · ${ordner}` });
    } else {
      job.blender.freecad = { status: "fehler", grund: String(f?.error || "Mac-Agent nicht erreichbar").slice(0, 200) };
    }
  }
  if (getSettings()?.godot !== false) {
    const g = await sendToAgent("godot_welt", { value: JSON.stringify({ ordner, titel: daten.titel }) }, 60000).catch((err) => ({ ok: false, error: err?.message }));
    job.blender.godot = g?.ok ? { status: "fertig", programm: g.programm } : { status: g?.fehlt ? "fehlt" : "fehler", grund: String(g?.error || "").slice(0, 200) };
  }
}
// v8.4.0 Bauvideo: Nach dem Bild animiert Blender den Bau (Teil für Teil, Kran, Schweißfunken, Untertitel).
const blenderVideos = new Map(); // Job-Id → MP4 als Buffer (nur die letzten 3)
export function blenderVideo(id) { return blenderVideos.get(Number(id)) || null; }
async function bauvideo(job, ordner) {
  if (!ordner || getSettings()?.bauvideo === false) return;
  job.blender.video = { status: "baut", seit: Date.now() };
  try {
    const v = await sendToAgent("blender_video", { value: ordner }, 960000);
    if (!v?.ok) { job.blender.video = { status: "fehler", grund: String(v?.error || "Mac-Agent nicht erreichbar").slice(0, 200) }; return; }
    if (v.video_b64) {
      blenderVideos.set(job.id, Buffer.from(v.video_b64, "base64"));
      for (const id of blenderVideos.keys()) if (id < job.id - 3) blenderVideos.delete(id);
    }
    job.blender.video = { status: "fertig", da: Boolean(v.video_b64), datei: v.datei, sekunden: v.sekunden, mb: v.mb, dauer_s: v.dauer_s };
    eintragen({ bereich: "werkstatt", titel: `Bauvideo fertig: ${job.plan.titel || job.wunsch}`, details: `${v.sekunden ?? "?"} s Video · ${v.mb ?? "?"} MB · gerendert in ${v.dauer_s ?? "?"} s · ${ordner}` });
    // v13.4.0: Bauvideo auch ins Video-Studio (~/Friday-Video/Fertig → „Alle Videos“, Archiv) und Kevin Bescheid sagen –
    // vorher lag es nur im Blender-Ordner, und niemand wusste, dass es fertig ist.
    job.blender.video.kopie = bauvideoKopieren(job, ordner, v);
    const titel = job.plan.titel || job.wunsch || "dein Bau";
    notifyAll("Friday: Bauvideo fertig", `Das Bauvideo von „${titel}“ ist fertig (${v.sekunden ?? "?"} s). Sag „Friday, zeig mir das Bauvideo“.`, { art: "werkstatt" }).catch(() => {});
  } catch (err) {
    job.blender.video = { status: "fehler", grund: String(err?.message || err).slice(0, 200) };
  }
}

const VIDEO_FERTIG = () => process.env.FRIDAY_VIDEO_FERTIG || path.join(os.homedir(), "Friday-Video", "Fertig");
export function bauvideoKopieren(job, ordner, v) {
  try {
    const quelle = ordner && v?.datei ? path.join(ordner, path.basename(v.datei)) : "";
    const ziel = VIDEO_FERTIG();
    const name = `Bauvideo ${String(job.plan?.titel || job.wunsch || "Bau").replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 60)} ${new Date().toISOString().slice(0, 16).replace("T", " ").replace(":", "-")}.mp4`;
    fs.mkdirSync(ziel, { recursive: true });
    if (quelle && fs.existsSync(quelle)) fs.copyFileSync(quelle, path.join(ziel, name));
    else if (blenderVideos.get(job.id)) fs.writeFileSync(path.join(ziel, name), blenderVideos.get(job.id));
    else return "";
    return path.join(ziel, name);
  } catch { return ""; }
}

/** v13.4.0: „Zeig mir das Bauvideo“, „spiel das Blender-Video ab“ → das letzte Bauvideo der Werkstatt abspielen. */
const R_ZEIG_VIDEO = /^(?:friday )?(?:(?:zeig|zeige|spiel|spiele|öffne|oeffne|starte?)(?: mir| uns)?(?: mal| bitte)* )?(?:das |dein |mein |den )?(?:letzte |neue )?(?:bau ?video|bau ?film|blender ?video|blender ?film|video vom bau|video von der br(?:ü|ue)cke|zeitraffer vom bau)(?: ab| an)?(?: bitte)?$/;
export function bauvideoBefehl(t, { mitKarte = false } = {}) {
  const j = latest ? jobs.get(latest.id) || latest : null;
  const v = j?.blender?.video;
  const zeigen = R_ZEIG_VIDEO.test(t);
  const machen = /^(?:friday )?(?:mach|mache|erstell|erstelle|nimm|dreh|drehe)(?: mir| mal| bitte)* (?:ein(?:en)? )?(?:zeitraffer|video|film|zeitraffer[- ]?video)(?: davon| vom bau| von der br(?:ü|ue)cke| vom hochhaus| von dem bau)?$/.test(t);
  if (!zeigen && !(machen && /bau|br(?:ü|ue)cke|hochhaus|zeitraffer/.test(t))) return null;
  if (machen && mitKarte) return null; // Bau auf der Karte: geobau nimmt den Zeitraffer der 3D-Karte auf
  if (v?.status === "fertig" && v.da) return { answer: `Hier ist das Bauvideo von ${j.plan?.titel || "deinem Bau"}, Teil für Teil in Blender gebaut.`, actions: ["werkstatt_reiter:bau3d", `werkstatt_bauvideo:${j.id}`] };
  if (v?.status === "baut") return { answer: `Blender rendert das Bauvideo noch, seit ${Math.max(1, Math.round((Date.now() - v.seit) / 60000))} Minuten. Meist dauert es fünf bis sieben Minuten. Ich sage Bescheid, wenn es fertig ist.`, actions: [] };
  if (v?.status === "fehler") return { answer: `Das Bauvideo hat nicht geklappt: ${v.grund}.`, actions: [] };
  return { answer: "Ich habe gerade kein fertiges Bauvideo. Sag zum Beispiel: Friday, bau mir eine Brücke über den Retsee. Danach baut Blender alles Teil für Teil und macht das Video.", actions: [] };
}

async function cadExport(job) {
  const count = (job.plan?.schritte || []).reduce((n, s) => n + (s.teile || []).length, 0);
  if (!count) return;
  if (count > CAD_MAX_TEILE) {
    job.cad = { status: "nicht_exportiert", teile: count, grund: `Zu viele Bauteile für den CAD-Export (${count}, höchstens ${CAD_MAX_TEILE}).` };
    return;
  }
  if (!isAgentOnline()) {
    job.cad = { status: "nicht_exportiert", teile: count, grund: "Mac-Agent nicht verbunden." };
    return;
  }
  job.cad = { status: "wartet", teile: count };
  const result = await sendToAgent("cad_export", {
    value: JSON.stringify({ titel: job.plan.titel || job.wunsch, schritte: job.plan.schritte })
  }, 180000);
  job.cad = result?.ok
    ? { status: "fertig", ...result }
    : { status: "nicht_exportiert", teile: count, grund: result?.error || "Mac-Agent nicht erreichbar" };
}

function neuerJob(wunsch, erweiterung) {
  seq += 1;
  const job = { id: seq, planNr: 1, wunsch, erweiterung, status: "plant", plan: { titel: "", kennzahlen: [], schritte: [] }, zeit: new Date().toISOString(), start: Date.now() };
  jobs.set(job.id, job);
  for (const id of jobs.keys()) if (id < seq - 10) jobs.delete(id);
  latest = job;
  return job;
}

// Wohnhäuser entwirft Friday selbst (ohne Claude): Grundrisse, Möbel und alle Leitungen.
function planHaus(text) {
  const plan = planHouse(text);
  const job = neuerJob(text, false);
  Object.assign(job, { plan, status: "fertig", ohneClaude: true });
  cadAufMac(job).catch((err) => { job.cad = { status: "nicht_exportiert", grund: String(err?.message || err).slice(0, 200) }; });
  eintragen({ bereich: "haus", titel: `Haus entworfen: ${plan.titel || text}`, details: `Wunsch: ${text}${eckdaten(plan)}` });
  return { ok: true, ...job };
}

// v10.3.0 Geo-Bau: fertiger Bauplan von der Karte (Brücke/Hochhaus an echter Stelle) als Werkstatt-Bau – Schritt für Schritt, Blender.
export function zeigePlan(text, plan) {
  const job = neuerJob(String(text || plan?.titel || "Geo-Bau").slice(0, 1000), false);
  Object.assign(job, { plan, status: "fertig", ohneClaude: true, lokalKonstruiert: true, geobau: true });
  cadAufMac(job).catch((err) => { job.cad = { status: "nicht_exportiert", grund: String(err?.message || err).slice(0, 200) }; });
  eintragen({ bereich: "werkstatt", titel: `Auf der Karte gebaut: ${plan?.titel || text}`, details: `${eckdaten(plan)} · ohne Cloud-KI` });
  return job.id;
}

// Fahrzeuge & Co. aus Fridays Vorlagen (server/src/bauvorlagen.js) – ohne Claude, sofort fertig.
function planVorlage(text, art, opt = {}, grund = "") {
  const plan = baueVorlage(art, opt);
  const job = neuerJob(text, false);
  Object.assign(job, { plan, status: "fertig", ohneClaude: true, vorlage: art, ...(grund ? { hinweis: grund } : {}) });
  cadAufMac(job).catch((err) => { job.cad = { status: "nicht_exportiert", grund: String(err?.message || err).slice(0, 200) }; });
  eintragen({ bereich: "werkstatt", titel: `Vorlage gebaut: ${plan.titel}`, details: `Wunsch: ${text}${eckdaten(plan)}${grund ? ` · ${grund}` : ""}` });
  return { ok: true, ...job };
}

function planTyp(text, typ, opt = {}, hinweis = "") {
  const plan = baueTyp(typ, { farbe: opt.farbe });
  const job = neuerJob(text, false);
  Object.assign(job, { plan, status: "fertig", ohneClaude: true, vorlage: typ.art, ...(hinweis ? { hinweis } : {}) });
  cadAufMac(job).catch((err) => { job.cad = { status: "nicht_exportiert", grund: String(err?.message || err).slice(0, 200) }; });
  eintragen({ bereich: "werkstatt", titel: `Typ-Vorlage gebaut: ${plan.titel}`, details: `Wunsch: ${text}${eckdaten(plan)}` });
  return { ok: true, ...job };
}

// v8.4.0: Karosserie aus dem Auto-Studio → passende Fahrzeug-Vorlage mit den echten Maßen (für Blender).
const KAROSSERIE_ART = { suv: "suv", suvcoupe: "suv", gelaende: "suv", coupe: "sportwagen", elfer: "sportwagen" };
function studioVorlage(treffer, farbe) {
  const mo = { ...treffer.modell, ...(treffer.gen || {}) };
  try {
    return baueVorlage(KAROSSERIE_ART[treffer.modell.karosserie] || "limousine", { farbe: farbe || undefined, laenge: mo.laenge, breite: mo.breite, hoehe: mo.hoehe, radstand: mo.radstand, elektro: /elektro|e-tron|taycan/i.test(mo.motor || "") });
  } catch { return null; }
}

// v1.136.0 Auto-Studio: Autos aus Fridays Datenbank (server/src/autostudio.js) im hellen Studio.
// Einzelnes Auto: gibt es ein echtes 3D-Modell (eigene Bibliothek oder Sketchfab-Schlüssel), zeigt das Studio
// zuerst Fridays eigenes Modell und tauscht es gegen das echte, sobald es geladen ist.
const modellInfo = (m, laenge) => ({ id: m.id, name: m.name, autor: m.autor || "", lizenz: m.lizenz || "", link: m.link || "", quelle: m.quelle || "", laenge });
function planStudio(text, treffer) {
  const plan = studioPlan(treffer, erkenneFarbe(text));
  const job = neuerJob(text, false);
  Object.assign(job, { plan, status: "fertig", ohneClaude: true, studio: true });
  eintragen({ bereich: "werkstatt", titel: `Auto-Studio: ${plan.titel}`, details: `Wunsch: ${text}${eckdaten(plan)}` });
  // v9.8.0: Auto ohne Datenbank-Eintrag ("Ford Mustang"): echte Fotos zeigt das Dashboard selbst; ein echtes
  // 3D-Modell kommt dazu, wenn eins in der Bibliothek liegt oder Sketchfab verbunden ist.
  if (treffer.art === "frei") {
    const lokal = findeLokal(treffer.suche, { art: erkenneArt(treffer.suche) || "sportwagen" });
    if (lokal) plan.studio.datei = modellInfo(lokal, null);
    else if (sketchfabToken()) {
      job.status = "baut";
      plan.studio.wartet = true;
      holeModell(treffer.suche, { art: erkenneArt(treffer.suche) || "sportwagen", titel: treffer.suche })
        .then((m) => { if (m) plan.studio.datei = modellInfo(m, null); })
        .catch(() => {})
        .finally(() => { plan.studio.wartet = false; job.status = "fertig"; job.planNr += 1; });
    }
  }
  if (treffer.art === "modell") {
    // v8.4.0: Blender baut auch das Studio-Auto – mit echtem 3D-Modell, sonst Fridays Vorlage in den echten Maßen
    // nicht aufzählbar: geht nicht bei jeder Abfrage mit ans Dashboard
    Object.defineProperty(job, "blenderVorlage", { value: studioVorlage(treffer, erkenneFarbe(text)), enumerable: false });
    const suche = `${treffer.marke.marke} ${treffer.modell.name}${treffer.gen ? ` ${treffer.gen.code}` : ""}`; // v6.0.0: "BMW M5 E34" sucht das richtige Auto
    const lokal = findeLokal(suche, { art: erkenneArt(suche) || "sportwagen" });
    if (lokal) plan.studio.datei = modellInfo(lokal, treffer.gen?.laenge || treffer.modell.laenge);
    if (!lokal && sketchfabToken()) {
      job.status = "baut";
      plan.studio.wartet = true;
      holeModell(suche, { art: erkenneArt(suche) || "sportwagen", titel: suche })
        .then((m) => { if (m) plan.studio.datei = modellInfo(m, treffer.gen?.laenge || treffer.modell.laenge); })
        .catch(() => {})
        .finally(() => { plan.studio.wartet = false; job.status = "fertig"; job.planNr += 1; });
    }
    // v16.10.0: Blender wartet auf Fridays eigenes Modell vom Dashboard (eigenesAutoGlb); kommt in 40 s keins
    // (Dashboard zu), nimmt Blender Fridays Fahrzeug-Vorlage in den echten Maßen – nie das fremde Sketchfab-Modell.
    Object.defineProperty(job, "eigenLaenge", { value: treffer.gen?.laenge || treffer.modell.laenge, enumerable: false, writable: true });
    if (getSettings()?.blender !== false && isAgentOnline()) {
      job.blender = { status: "wartet" };
      const t = setTimeout(() => { if (!job.blenderGestartet) { job.blenderGestartet = true; blenderStarten(job); } }, 40000);
      t.unref?.();
    } else blenderStarten(job);
  }
  return { ok: true, ...job };
}

// v10.2.0 Auto-Erfinder: ein von Friday erfundenes Auto (autoerfinder.js) im Auto-Studio zeigen und am Mac
// mit Blender nachbauen (Blaupause, Bauschritte, Bauvideo) – mit Fridays Fahrzeug-Vorlage in den erfundenen Maßen.
export function zeigeErfindung(text, plan, a) {
  const job = neuerJob(String(text || "").slice(0, 1000), false);
  Object.assign(job, { plan, status: "fertig", ohneClaude: true, studio: true, erfindung: a.id });
  let vorlage = null;
  try { vorlage = baueVorlage(KAROSSERIE_ART[a.karosserie] || "limousine", { farbe: a.farbWort, laenge: a.laenge, breite: a.breite, hoehe: a.hoehe, radstand: a.radstand, elektro: a.antrieb === "elektro" || a.antrieb === "wasserstoff" }); } catch { vorlage = null; }
  if (vorlage) vorlage.titel = a.voll;
  Object.defineProperty(job, "blenderVorlage", { value: vorlage, enumerable: false });
  // v10.3.1: Blender bekommt Fridays echtes Karosserie-Modell (GLB vom Dashboard, erfindungGlb) und rendert es im
  // Fotostudio. Kommt in 40 s keine Datei (Dashboard zu), nimmt Blender wie bisher die Fahrzeug-Vorlage.
  if (getSettings()?.blender !== false && isAgentOnline()) {
    job.blender = { status: "wartet" };
    const t = setTimeout(() => { if (!job.erfindungGlb && !job.blenderGestartet) { job.blenderGestartet = true; blenderStarten(job); } }, 40000);
    t.unref?.();
  }
  return job;
}

/** v16.10.0: Das Dashboard schickt Fridays eigenes Modell eines Studio-Autos (BMW, Audi …) → Blender-Fotostudio. */
const EIGEN_DIR = path.join(path.dirname(ERFINDER_BILDER_DIR), "studio-autos");
export function eigenesAutoGlb(jobId, b64) {
  const job = jobs.get(Number(jobId));
  if (!job?.studio || job.erfindung) return { ok: false, error: "Zu diesem Auto läuft gerade kein Studio-Bau." };
  if (job.blenderGestartet) return { ok: true, schon: true, jobId: job.id };
  const buf = Buffer.from(String(b64 || "").replace(/^data:[^,]*,/, ""), "base64");
  if (buf.length < 1000 || buf.length > 8e6 || buf.toString("ascii", 0, 4) !== "glTF") return { ok: false, error: "Das ist keine gültige 3D-Datei." };
  fs.mkdirSync(EIGEN_DIR, { recursive: true });
  const pfad = path.join(EIGEN_DIR, `job-${job.id}.glb`);
  fs.writeFileSync(pfad, buf);
  try { // nur die letzten 10 behalten
    const alt = fs.readdirSync(EIGEN_DIR).filter((f) => /^job-\d+\.glb$/.test(f)).sort((a, b) => Number(b.match(/\d+/)[0]) - Number(a.match(/\d+/)[0])).slice(10);
    for (const f of alt) fs.rmSync(path.join(EIGEN_DIR, f), { force: true });
  } catch { /* egal */ }
  Object.defineProperty(job, "eigenGlb", { value: pfad, enumerable: false, writable: true });
  job.blenderGestartet = true;
  blenderStarten(job);
  return { ok: true, jobId: job.id, blender: job.blender?.status || "aus" };
}

/** Das Dashboard schickt das 3D-Modell der Erfindung → Blender-Fotostudio am Mac starten. */
export function erfindungGlb(id, pfad) {
  const job = [...jobs.values()].reverse().find((j) => j.erfindung === id);
  if (!job) return { ok: false, error: "Zu dieser Erfindung läuft gerade kein Werkstatt-Bau." };
  if (job.blenderGestartet) return { ok: true, schon: true, jobId: job.id };
  job.erfindungGlb = pfad;
  job.blenderGestartet = true;
  blenderStarten(job);
  return { ok: true, jobId: job.id, blender: job.blender?.status || "aus" };
}

// Sprachbefehl "Friday, bau mir ein Mehrfamilienhaus" oder "bau mir einen Kampfjet" – sofort und ohne Guthaben.
// v2.6.2: Rundgang "zeig mir die Wohnung von innen", "nächster Raum", "zeig mir die Küche", "von außen".
let innenStand = { id: 0, idx: -1 };
export function letzterHausBau() {
  if (latest?.plan?.haus) return latest;
  const ids = [...jobs.keys()].sort((a, b) => b - a);
  for (const id of ids) if (jobs.get(id)?.plan?.haus) return jobs.get(id);
  return null;
}

export function quickCommand(text) {
  const innen = innenAntwort(text, letzterHausBau(), innenStand);
  if (innen) {
    innenStand = innen.stand;
    return { answer: innen.answer, actions: innen.actions };
  }
  if (isHausBefehl(text)) {
    const r = planHaus(String(text).trim().slice(0, 1000));
    return { answer: "Einen Moment, Chef.", actions: ["werkstatt"], titel: r.plan.titel };
  }
  // v1.136.0: "Friday, zeig mir die BMW-M-Modelle" / "bau mir einen RS 6" → Auto-Studio, ohne Claude.
  const auto = istStudioBefehl(text);
  if (auto) {
    const r = planStudio(String(text).trim().slice(0, 1000), auto);
    return { answer: "Einen Moment, Chef.", actions: ["werkstatt"], titel: r.plan.titel };
  }
  if (planKonstruktion(text, { streng: true })) {
    const r = startBuild(String(text).trim().slice(0, 1000));
    return { answer: "Einen Moment, Chef.", actions: ["werkstatt"], titel: r.plan?.titel || "Konstruktion" };
  }
  // v6.7.0: „bau mir eine Boeing 747-400 / einen ICE 4“ → echtes Modell oder Typ-Vorlage mit echten Maßen, ohne Claude.
  const typBefehl = /^(hey |ok |okay )?(friday[ ,]+)?(bitte )?(kannst du( mir)? )?(bau|baue|entwirf|entwerfe|zeichne|konstruier|konstruiere|erstell|erstelle|zeig|zeige)\b/i.test(String(text).trim()) && typVorlage(text);
  // v10.3.1: „bau mir ein futuristisches Keilsportcoupé“ (neues Auto ohne Marke) → Auto-Erfinder, auch ohne Claude
  const neuesAuto = /^(hey |ok |okay )?(friday[ ,]+)?(bitte )?(kannst du( mir)? )?(bau|baue|entwirf|entwerfe|zeichne|konstruier|konstruiere|erstell|erstelle|design|designe)\b/i.test(String(text).trim())
    && ["sportwagen", "limousine", "suv"].includes(erkenneArt(text)) && !nenntEchteMarke(text) && !findeAuto(text);
  if (!istVorlagenBefehl(text) && !typBefehl && !neuesAuto) return null;
  const r = startBuild(String(text).trim().slice(0, 1000)); // echtes Modell, falls vorhanden – sonst Vorlage
  if (!r.ok) return null;
  return { answer: "Einen Moment, Chef.", actions: ["werkstatt"], titel: r.plan?.titel || "" };
}

// Fürs Logbuch: die ersten Eckdaten als kurzer Text ("Wohnfläche: ca. 420 m², …").
function eckdaten(plan) {
  const k = Array.isArray(plan?.kennzahlen) ? plan.kennzahlen : [];
  return k.length ? ` · ${k.slice(0, 5).map((x) => `${x.label}: ${x.wert}`).join(", ")}` : "";
}

// Ein Bauabschnitt aus Claude: Textschilder raus (Kevin will keine Beschriftungs-Flut), Teile prüfen.
// v1.124.0: Claude schickt verschachtelte Listen manchmal als Text ("[{...}]") oder Zahlen als "1,2" –
// das wird jetzt aufgeräumt statt verworfen (Ursache für "Der Bauplan war leer.").
const istZahl = (v) => typeof v === "number" && Number.isFinite(v);
function ausText(v) {
  if (typeof v !== "string") return v;
  const t = v.trim();
  if (!/^[[{]/.test(t)) return v;
  try { return JSON.parse(t); } catch { return v; }
}
const zahl = (v) => (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v.replace(",", "."))) ? Number(v.replace(",", ".")) : v);
const zahlen = (a) => (Array.isArray(a) ? a.map((x) => (Array.isArray(x) ? zahlen(x) : zahl(x))) : a);
const FORMEN = { quader: "box", wuerfel: "box", würfel: "box", cube: "box", cylinder: "zylinder", sphere: "kugel", tube: "rohr", leitung: "rohr", profile: "profil", flaech: "flaeche", fläche: "flaeche", plane: "flaeche", kegel: "zylinder", cone: "zylinder" };
function teilAufraeumen(roh) {
  const t = ausText(roh);
  if (!t || typeof t !== "object" || Array.isArray(t)) return null;
  const x = { ...t };
  x.form = String(x.form || "").toLowerCase().trim();
  x.form = FORMEN[x.form] || x.form;
  for (const k of ["pos", "groesse", "punkte2d", "punkte", "drehung", "skala"]) if (x[k] !== undefined) x[k] = zahlen(ausText(x[k]));
  for (const k of ["radius", "radius2", "hoehe", "breite", "rundung", "dicke"]) if (x[k] !== undefined) x[k] = zahl(x[k]);
  if (x.form === "zylinder" && (roh?.form === "kegel" || roh?.form === "cone") && x.radius2 === undefined) x.radius2 = 0;
  if (typeof x.farbe === "string") x.farbe = x.farbe.toLowerCase().replace("ß", "ss").replace("ü", "ue");
  return x;
}
function teilOk(t) {
  if (!t || typeof t !== "object" || !t.form || t.form === "text") return false;
  if (t.form === "profil" || t.form === "flaeche") return Array.isArray(t.punkte2d) && t.punkte2d.filter((q) => Array.isArray(q) && istZahl(q[0]) && istZahl(q[1])).length >= 3;
  if (t.form === "rohr") return Array.isArray(t.punkte) && t.punkte.length >= 2 && t.punkte.every((q) => Array.isArray(q) && q.length === 3 && q.every(istZahl));
  if (!["box", "zylinder", "kugel"].includes(t.form)) return false;
  return !t.pos || (Array.isArray(t.pos) && t.pos.length === 3 && t.pos.every(istZahl));
}
function saeubereSchritt(roh) {
  const s = ausText(roh) || {};
  const status = String(s?.status || s?.name || s?.sagen || "").trim().slice(0, 40);
  const sagen = String(s?.sagen || "").trim().slice(0, 600);
  const teile = ausText(s?.teile ?? s?.bauteile);
  return { status, sagen, teile: (Array.isArray(teile) ? teile : []).map(teilAufraeumen).filter(teilOk).slice(0, 160) };
}

// Aus dem halbfertigen Werkzeug-Aufruf alles übernehmen, was schon sicher fertig ist:
// ein Bauabschnitt gilt als fertig, sobald der nächste begonnen hat.
function uebernimm(job, roh, alles = false) {
  if (!roh || typeof roh !== "object") return;
  if (typeof roh.titel === "string") job.plan.titel = roh.titel;
  // Die Einleitung erst übernehmen, wenn sie fertig geschrieben ist (danach kommt der Steckbrief).
  if (typeof roh.einleitung === "string" && (alles || roh.steckbrief)) job.plan.einleitung = roh.einleitung.slice(0, 400);
  if (typeof roh.fazit === "string" && alles) job.plan.fazit = roh.fazit.slice(0, 400);
  const sb = ausText(roh.steckbrief);
  if (sb && typeof sb === "object") job.plan.steckbrief = { ...sb };
  const kz = ausText(roh.kennzahlen);
  if (Array.isArray(kz)) job.plan.kennzahlen = kz.filter((k) => k && k.label && k.wert);
  const schRoh = ausText(roh.schritte);
  const sch = Array.isArray(schRoh) ? schRoh : [];
  const fertig = alles ? sch.length : Math.max(0, sch.length - 1);
  if (alles) {
    // Zum Schluss alles noch einmal sauber lesen: war ein Abschnitt beim Streamen leer (z. B. als Text
    // geschickt) und ist jetzt voll, wird der Plan neu gesetzt und das Dashboard baut von vorn.
    const frisch = sch.map(saeubereSchritt);
    if (job.plan.schritte.some((s, i) => !s.teile.length && frisch[i]?.teile.length)) { job.plan.schritte = frisch; job.planNr = (job.planNr || 1) + 1; }
  }
  while (job.plan.schritte.length < fertig) {
    const s = saeubereSchritt(sch[job.plan.schritte.length]);
    job.plan.schritte.push(s); // auch leere bleiben als Platzhalter, damit die Zählung stimmt
  }
  if (job.plan.schritte.length && job.status === "plant") job.status = "baut";
}

/**
 * Startet einen Bau und kommt SOFORT zurück. Das Dashboard holt die Abschnitte über
 * GET /api/werkstatt/job/:id, sobald Claude sie geschrieben hat (Streaming).
 */
export function startBuild(wunsch, basis = null, { bild = null } = {}) {
  const text = String(wunsch || "").trim().slice(0, 1000);
  if (!text) return { ok: false, error: "Was soll ich bauen, Chef?" };
  // v15.1.0 Kamera → 3D: mit Foto immer Claude (Vorlagen kennen das Brett vom Küchentisch nicht).
  if (bild) return bauAusBild(text, bild);
  if (!basis && isHausWunsch(text)) return planHaus(text); // "Haus mit Satteldach" bleibt ein Haus
  if (!basis) {
    const konstruktion = planKonstruktion(text);
    if (konstruktion) {
      const job = neuerJob(text, false);
      Object.assign(job, { plan: konstruktion, status: "fertig", ohneClaude: true, lokalKonstruiert: true });
      cadAufMac(job).catch((err) => { job.cad = { status: "nicht_exportiert", grund: String(err?.message || err).slice(0, 200) }; });
      job.dauer_ms = Date.now() - job.start;
      eintragen({ bereich: "werkstatt", titel: `Lokal konstruiert: ${konstruktion.titel}`, details: `${konstruktion.konstruktion?.einzelteile || 0} Einzelteile · ohne Cloud-KI` });
      return { ok: true, ...job };
    }
  }
  if (!basis) { const auto = findeAuto(text); if (auto) return planStudio(text, auto); }
  const art = erkenneArt(text);
  // v10.4.0: Kevin – „sieht wieder wie ein Spielzeugauto aus“. Ein neues Auto ohne echte Marke baut nicht mehr
  // Claude aus Kästen, sondern der Auto-Erfinder mit Fridays echtem Karosserie-Modell (Auto-Studio, Lack, Felgen, Licht).
  if (!basis && ["sportwagen", "limousine", "suv"].includes(art) && !nenntEchteMarke(text)) {
    const a = erfindeAuto(text);
    erfinderSpeichern(a);
    const plan = erfinderPlan(a);
    const job = zeigeErfindung(text, plan, a);
    eintragen({ bereich: "werkstatt", titel: `Auto erfunden: ${a.voll}`, details: `${a.klasse} · ${a.ps} PS · ohne Cloud-KI` });
    return { ok: true, ...job };
  }
  const optAusText = { farbe: erkenneFarbe(text), elektro: /elektro|e-auto|tesla|taycan|e-tron|\bid\.? ?[3-7]\b/i.test(text) };
  // v1.125.0: Echte 3D-Modelle zuerst – aus der eigenen Bibliothek oder (mit Schlüssel) frisch von Sketchfab.
  if (!basis) {
    const lokal = findeLokal(text, { art });
    if (lokal) return planModell(text, lokal, art);
    if (sketchfabToken()) return planSketchfab(text, art, optAusText);
  }
  // Ein schlichtes "bau mir einen Kampfjet" braucht kein Claude: die Vorlage ist sofort da.
  if (!basis && istVorlagenBefehl(text)) return planVorlage(text, art, optAusText);
  // v6.7.0: bekannter Typ (Boeing 747-400, A380, ICE 4 …) → Typ-Vorlage mit echten Maßen statt Claude-Skizze.
  const typ = !basis && typVorlage(text);
  if (typ) return planTyp(text, typ, optAusText);
  if (!config.anthropicKey && !ersatzBereit()) {
    if (!basis && art) return planVorlage(text, art, optAusText, "Ohne Claude-Schlüssel: Fridays Vorlage.");
    return { ok: false, error: "Ohne Claude-Schlüssel kann die Werkstatt nichts entwerfen." };
  }
  if (getEnergie().zustand === "leer") {
    if (!basis && art) return planVorlage(text, art, optAusText, "Claude-Guthaben leer: Fridays Vorlage.");
    return { ok: false, error: "Dein Claude-Guthaben ist leer, Chef. Lade es auf console.anthropic.com auf, dann baue ich wieder." };
  }
  const job = neuerJob(text, Boolean(basis));
  bauen(job, basis).catch((err) => {
    job.status = "fehler";
    job.error = String(err?.message || err).slice(0, 300);
  }).finally(() => {
    // CAD läuft im Hintergrund weiter; Logbuch und Dauer warten nicht bis zu 3 Minuten darauf.
    if (job.status === "fertig") cadAufMac(job).catch((err) => { job.cad = { status: "nicht_exportiert", grund: String(err?.message || err).slice(0, 200) }; });
    job.dauer_ms = Date.now() - job.start;
    eintragen(job.status === "fertig"
      ? { bereich: "werkstatt", titel: `${job.erweiterung ? "Modell ergänzt" : "3D-Modell entworfen"}: ${job.plan.titel || job.wunsch}`, details: `Wunsch: ${job.wunsch}${eckdaten(job.plan)} · ${Math.round(job.dauer_ms / 1000)} s`, claude: true, dauer_ms: job.dauer_ms }
      : { bereich: "werkstatt", titel: `Werkstatt: ${job.wunsch.slice(0, 120)}`, details: job.error, ok: false });
  });
  return { ok: true, ...job };
}

// v15.1.0 Kamera → 3D: Claude baut aus dem Kamerabild ein drehbares Modell (szene3d.js).
function bauAusBild(text, bild) {
  if (!config.anthropicKey && !ersatzBereit()) return { ok: false, error: "Für 3D aus dem Kamerabild braucht die Werkstatt Claude, Chef." };
  if (getEnergie().zustand === "leer") return { ok: false, error: "Dein Claude-Guthaben ist leer, Chef. Lade es auf console.anthropic.com auf, dann baue ich dir das in 3D." };
  const job = neuerJob(text, false);
  job.ausBild = true;
  bauen(job, null, bild).catch((err) => {
    job.status = "fehler";
    job.error = String(err?.message || err).slice(0, 300);
  }).finally(() => {
    job.dauer_ms = Date.now() - job.start;
    eintragen(job.status === "fertig"
      ? { bereich: "werkstatt", titel: `Aus dem Kamerabild in 3D: ${job.plan.titel || "Szene"}`, details: `${Math.round(job.dauer_ms / 1000)} s`, claude: true, dauer_ms: job.dauer_ms }
      : { bereich: "werkstatt", titel: "Kamerabild in 3D", details: job.error, ok: false });
  });
  return { ok: true, ...job };
}

const BILD_AUFTRAG = `Auf dem Foto ist das, was Kevins Kamera gerade sieht. Baue GENAU diese Dinge nach, so wie sie daliegen:
- Maße aus dem Foto schätzen (Meter, echte Größe: Schneidebrett ca. 0.4 x 0.25 m, Tasse ca. 0.08 m hoch …). Lege den Ursprung in die Mitte der Szene, y=0 ist die Tischplatte oder der Boden.
- Lage, Abstände und Drehung der Dinge wie auf dem Foto. Farbe aus der Liste, die am besten passt: Edelstahl/Metall chrom, weißes Brett/Teller weiss, Holz orange, Glas glas, dunkle Dinge schwarz oder grau.
- Schüsseln/Tassen als zylinder (radius oben größer = radius2), Bretter/Teller als flache box oder zylinder, Messer als dünne box für die Klinge plus Griff.
- Die Unterlage (Tisch, Arbeitsfläche) als große flache box darunter, damit man die Szene von allen Seiten sieht.
- 20 bis 80 Teile. Keine Personen, keine Gesichter, keine Hände nachbauen – nur Gegenstände. Kein Text im Modell.
- Steckbrief und Kennzahlen: was auf dem Bild liegt und wie groß es geschätzt ist (sag ehrlich „geschätzt“).`;

// ---------- Echte Modelle ----------
const INFO_TOOL = {
  name: "steckbrief",
  description: "Gibt Infokarte und Ansagen zu einem Fahrzeug/Objekt zurück.",
  input_schema: {
    type: "object",
    properties: {
      titel: BAUPLAN_TOOL.input_schema.properties.titel,
      einleitung: BAUPLAN_TOOL.input_schema.properties.einleitung,
      steckbrief: BAUPLAN_TOOL.input_schema.properties.steckbrief,
      kennzahlen: BAUPLAN_TOOL.input_schema.properties.kennzahlen,
      laenge_m: { type: "number", description: "Echte Gesamtlänge in Metern (bei Raketen/Türmen: Höhe)" },
      fazit: { type: "string", description: "1 Satz zum Schluss, mit einer echten Zahl, z. B. 'So, Chef: 610 PS, null auf hundert in 3,2 Sekunden.'" },
    },
    required: ["titel", "einleitung", "steckbrief", "kennzahlen", "laenge_m", "fazit"],
  },
};

// Infokarte (Baujahr, Preis, Eckdaten) zum Modell – schnell und günstig, notfalls ohne.
async function infoHolen(text) {
  if (!config.anthropicKey && !ersatzBereit()) return null;
  try {
    const model = brainModel("claude-haiku-5-5");
    const msg = await client.messages.create({
      model, max_tokens: 1500,
      system: "Du bist die Werkstatt von F.R.Ai.D.A.Y. Zum Wunsch lieferst du echte Daten für die Infokarte über das Werkzeug \"steckbrief\" (genau einmal, kein Text daneben). Natürliches Deutsch, sprich Kevin mit \"Chef\" an. Schätzungen mit \"ca.\" kennzeichnen.",
      tools: [INFO_TOOL], tool_choice: { type: "auto" },
      messages: [{ role: "user", content: `Wunsch: ${text}` }],
    }, { timeout: 20000 });
    recordUsage(msg.model || model, msg.usage, "werkstatt");
    return (msg.content || []).find((b) => b.type === "tool_use")?.input || null;
  } catch (err) {
    if (isCreditError(err)) markEmpty();
    return null;
  }
}

function modellPlan(m, info, text, vorlaeufig = false) {
  const i = info && typeof info === "object" ? info : {};
  const sb = ausText(i.steckbrief);
  const kz = ausText(i.kennzahlen);
  return {
    titel: i.titel || m.name || suchwort(text),
    einleitung: i.einleitung || (vorlaeufig ? "" : `Sehr gern, Chef. Hier ist ${m.name}.`),
    steckbrief: sb && typeof sb === "object" ? sb : { typ: m.quelle ? `Echtes 3D-Modell · ${m.quelle}` : "Echtes 3D-Modell", baujahr: "–", preis: "–", kurz: m.name },
    kennzahlen: Array.isArray(kz) ? kz.filter((k) => k && k.label && k.wert) : [],
    fazit: i.fazit || "So, Chef. Dreh es mit dem Finger, dann siehst du es von allen Seiten.",
    schritte: [],
    modell: { id: m.id, name: m.name, autor: m.autor || "", lizenz: m.lizenz || "", link: m.link || "", quelle: m.quelle || "", nurMac: Boolean(m.nurMac), laenge: Number(i.laenge_m) > 0 ? Number(i.laenge_m) : m.laenge || null, masstab: Number(m.masstab) > 0 ? Number(m.masstab) : null },
  };
}

function planModell(text, m, art) {
  const job = neuerJob(text, false);
  job.plan = modellPlan(m, null, text, true);
  job.phase = "Lade echtes Modell …";
  const fertig = (info) => {
    job.plan = modellPlan(m, info, text);
    job.planNr += 1;
    job.status = "fertig";
    job.dauer_ms = Date.now() - job.start;
    eintragen({ bereich: "werkstatt", titel: `Echtes 3D-Modell gezeigt: ${job.plan.titel}`, details: `Wunsch: ${text} · Modell: ${m.name}${m.autor ? ` von ${m.autor}` : ""}${m.lizenz ? ` (${m.lizenz})` : ""}` });
    blenderStarten(job);
  };
  infoHolen(text).then(fertig, () => fertig(null));
  return { ok: true, ...job };
}

/**
 * v2.5.0: Modell aus Fridays fester Bibliothek (Vorlagen-Fenster → Bibliothek) – sofort, ohne Claude.
 * Steckbrief und Herkunft kommen aus dem Bibliotheks-Eintrag; die Namensnennung steht in der Infokarte.
 */
export function startModell(id) {
  const m = startmodell(id);
  if (!m) return { ok: false, error: "Dieses Modell ist noch nicht in deiner Bibliothek. Es wird gerade im Hintergrund geladen." };
  const job = neuerJob(m.name, false);
  const plan = modellPlan(m, null, m.name);
  plan.einleitung = `Sehr gern, Chef. Hier ist das Modell „${m.name}“.`;
  plan.steckbrief = { typ: `Echtes 3D-Modell · ${m.quelle || "Bibliothek"}`, baujahr: "–", preis: "–", kurz: m.beschreibung || m.name };
  plan.kennzahlen = [
    m.echteGroesse ? { label: "Echte Größe", wert: m.echteGroesse } : null,
    Number(m.masstab) > 1 ? { label: "Ansicht", wert: `${m.masstab}× vergrößert` } : null,
    { label: "Lizenz", wert: m.lizenz || "–" },
  ].filter(Boolean);
  Object.assign(job, { plan, status: "fertig", ohneClaude: true, planNr: 1 });
  job.dauer_ms = Date.now() - job.start;
  eintragen({ bereich: "werkstatt", titel: `Bibliotheks-Modell gezeigt: ${m.name}`, details: `${m.autor ? `von ${m.autor} · ` : ""}${m.lizenz || ""} · ohne Claude` });
  blenderStarten(job);
  return { ok: true, ...job };
}

function planSketchfab(text, art, opt) {
  const job = neuerJob(text, false);
  job.phase = "Suche ein echtes 3D-Modell …";
  (async () => {
    const [m, info] = await Promise.all([holeModell(text, { art }).catch((e) => { job.sfFehler = e.message; return null; }), infoHolen(text)]);
    if (m) {
      job.plan = modellPlan(m, info, text);
      job.planNr += 1;
      job.status = "fertig";
      eintragen({ bereich: "werkstatt", titel: `Echtes 3D-Modell geladen: ${job.plan.titel}`, details: `Wunsch: ${text} · ${m.name}${m.autor ? ` von ${m.autor}` : ""} (${m.lizenz || "Lizenz unbekannt"}) · Sketchfab` });
      blenderStarten(job);
      return;
    }
    // Nichts Passendes gefunden: wie bisher Vorlage oder Claude-Entwurf.
    job.phase = "";
    const typ = typVorlage(text);
    if (typ) {
      const plan = baueTyp(typ, { farbe: opt?.farbe });
      if (info?.einleitung) plan.einleitung = info.einleitung;
      Object.assign(job, { plan, status: "fertig", ohneClaude: true, vorlage: typ.art, hinweis: "Kein passendes echtes 3D-Modell gefunden – Friday baut den Typ mit den echten Maßen." });
      job.planNr += 1;
      return;
    }
    if (art && istVorlagenBefehl(text)) {
      const v = baueVorlage(art, opt);
      Object.assign(job, { plan: v, status: "fertig", ohneClaude: true, vorlage: art, hinweis: "Kein passendes echtes Modell gefunden – Friday zeigt ihre Vorlage." });
      job.planNr += 1;
      return;
    }
    if (config.anthropicKey || ersatzBereit()) {
      await bauen(job, null).catch((err) => { job.status = "fehler"; job.error = String(err?.message || err).slice(0, 300); });
    } else if (art) {
      Object.assign(job, { plan: baueVorlage(art, opt), status: "fertig", ohneClaude: true, vorlage: art });
      job.planNr += 1;
    } else {
      Object.assign(job, { status: "fehler", error: "Dazu habe ich kein Modell gefunden, Chef." });
    }
  })().catch((err) => { job.status = "fehler"; job.error = String(err?.message || err).slice(0, 300); })
    .finally(() => {
      job.dauer_ms = Date.now() - job.start;
      // v14.0.0: Friday misst ihr Modell nach und trägt Maße/Abgleich in die Infokarte ein.
      if (job.status === "fertig" && job.plan) { try { pruefungEintragen(job.plan); } catch { /* Prüfung darf nie den Bau stören */ } }
      // v8.4.0: auch Vorlage/Claude-Entwurf nach erfolgloser Suche baut Blender nach
      if (job.status === "fertig" && !job.blender) cadAufMac(job).catch((err) => { job.cad = { status: "nicht_exportiert", grund: String(err?.message || err).slice(0, 200) }; });
    });
  return { ok: true, ...job };
}

async function bauen(job, basis, bild = null) {
  let user = `Wunsch: ${job.wunsch}`;
  if (basis) {
    user = `Es gibt schon dieses Modell (Kurzfassung): ${compact(basis)}\n\nDie Teile davon bleiben stehen. Liefere NUR die neuen Bauabschnitte als Ergänzung (schritte), passend in dasselbe Koordinatensystem, und aktualisierte steckbrief und kennzahlen.\n\nWunsch: ${job.wunsch}`;
  }
  // Tempo: Sonnet 5.5 (schnell) als Standard, "gründlich" nimmt das große Modell aus der .env.
  const gruendlich = getSettings().tempo === "gruendlich";
  const gewuenscht = gruendlich ? config.model : "claude-sonnet-5-5";
  const model = brainModel(gewuenscht);
  const sparen = model === SPAR_MODELL && gewuenscht !== SPAR_MODELL;
  job.modell = model;
  let msg;
  try {
    const stream = client.messages.stream({
      model,
      max_tokens: sparen ? 12000 : 20000,
      system: SYSTEM,
      tools: [BAUPLAN_TOOL],
      tool_choice: { type: "auto" }, // Opus 5.5 erlaubt kein erzwungenes Werkzeug; der Auftrag steht im System-Prompt
      output_config: { effort: gruendlich && !sparen ? "medium" : "low" },
      messages: [{ role: "user", content: bild
        ? [{ type: "image", source: { type: "base64", media_type: bild.mediaType, data: bild.data } }, { type: "text", text: `${BILD_AUFTRAG}\n\n${user}` }]
        : user }],
    });
    stream.on("inputJson", (_teil, schnappschuss) => uebernimm(job, schnappschuss));
    msg = await stream.finalMessage();
  } catch (err) {
    const m = String(err?.message || err);
    if (isCreditError(err)) markEmpty();
    if (isCreditError(err) || /credit balance/i.test(m)) {
      if (!basis && !bild && vorlageEinsetzen(job)) { job.hinweis = "Claude-Guthaben leer: Friday hat ihre Vorlage gebaut."; return; }
    }
    if (/credit balance/i.test(m)) throw new Error("Dein Claude-Guthaben ist leer, Chef. Lade es auf console.anthropic.com auf, dann baue ich wieder.");
    if (/authentication|api[_ -]?key|401/i.test(m)) throw new Error("Der Claude-Schlüssel wird nicht angenommen.");
    console.error("Werkstatt-Claude:", m.slice(0, 300));
    if (!basis && job.plan.schritte.some((s) => s.teile.length)) { job.status = "fertig"; return; } // Teilplan reicht
    if (!basis && !bild && vorlageEinsetzen(job)) return;
    throw new Error("Der Bauplan hat gerade nicht geklappt. Versuch es gleich noch einmal.");
  }
  recordUsage(msg.model || model, msg.usage, "werkstatt");
  const block = (msg.content || []).find((b) => b.type === "tool_use" && b.name === "bauplan");
  job.stop = msg.stop_reason;
  if (!block && msg.stop_reason === "refusal") throw new Error("Das baue ich nicht, Chef.");
  if (block) uebernimm(job, block.input, true);
  if (!job.plan.schritte.some((s) => s.teile.length)) {
    // Claude hat keine (brauchbaren) Bauteile geliefert. Statt "Der Bauplan war leer." baut Friday
    // die passende Vorlage – mit Claudes Titel, Steckbrief und den echten Maßen aus den Kennzahlen.
    const roh = block?.input && typeof block.input === "object" ? Object.keys(block.input).join(",") : "-";
    console.error(`Werkstatt: Bauplan ohne Teile (stop=${msg.stop_reason}, Felder=${roh}, Abschnitte=${job.plan.schritte.length})`);
    if (!basis && !bild && hausEinsetzen(job)) return;
    if (!basis && !bild && konstruktionEinsetzen(job)) return;
    if (!basis && !bild && vorlageEinsetzen(job)) return;
    if (bild) throw new Error("Aus dem Kamerabild kam kein brauchbares 3D-Modell. Halt die Kamera noch einmal ruhig drauf und frag mich dann.");
    throw new Error(basis ? "Die Ergänzung kam ohne Bauteile zurück. Versuch es bitte noch einmal." : "Der Bauplan war leer. Sag mir genauer, was ich bauen soll (z. B. Auto, Flugzeug, Schiff).");
  }
  if (!basis && !bild) raederErgaenzen(job);
  job.status = "fertig";
}

// v6.7.0 – Kevin: „Der Audi A4 kam ohne Räder.“ Claude lässt bei Straßenfahrzeugen manchmal die Räder weg.
// Dann setzt Friday sie selbst: 4 Räder (Motorrad 2, LKW/Bus 6) an die Unterkante, passend zu Länge und Breite.
const RAD_FAHRZEUG = new Set(["sportwagen", "limousine", "suv", "lkw", "bus", "motorrad"]);
const RAD_NAME = /\b(rad|räder|raeder|reifen|felge|wheel|tire|tyre|rim)\b|rad\b|reifen/i;
export function raederErgaenzen(job) {
  const art = erkenneArt(`${job.wunsch} ${job.plan?.titel || ""}`);
  if (!RAD_FAHRZEUG.has(art)) return false;
  const teile = (job.plan?.schritte || []).flatMap((x) => x.teile || []);
  if (!teile.length || teile.some((t) => RAD_NAME.test(String(t.name || "")))) return false;
  let x0 = Infinity, x1 = -Infinity, z1 = 0, y0 = Infinity;
  for (const t of teile) {
    const p = Array.isArray(t.pos) ? t.pos : [0, 0, 0];
    const g = Array.isArray(t.groesse) ? t.groesse : t.radius ? [t.radius * 2, t.radius * 2, t.radius * 2] : [0, 0, 0];
    const pts = t.form === "profil" && Array.isArray(t.punkte2d) ? t.punkte2d.map(([x, y]) => [x, y]) : [[p[0] - g[0] / 2, p[1] - g[1] / 2], [p[0] + g[0] / 2, p[1] + g[1] / 2]];
    for (const [x, y] of pts) { if (Number.isFinite(x)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); } if (Number.isFinite(y)) y0 = Math.min(y0, y); }
    const breite = t.form === "profil" ? (Number(t.breite) || 0) / 2 : Math.abs(p[2] || 0) + (g[2] || 0) / 2;
    if (Number.isFinite(breite)) z1 = Math.max(z1, breite);
  }
  if (!Number.isFinite(x0) || x1 - x0 < 1) return false;
  const L = x1 - x0;
  const r = art === "lkw" || art === "bus" ? 0.5 : art === "motorrad" ? 0.31 : art === "suv" ? 0.37 : 0.34;
  const breit = art === "motorrad" ? 0.12 : art === "lkw" || art === "bus" ? 0.32 : 0.24;
  const zr = art === "motorrad" ? 0 : Math.max(0.6, (z1 || 0.92) - breit / 2 - 0.02);
  const achsen = art === "motorrad" ? [x1 - 0.12 * L - r * 0.5, x0 + 0.1 * L + r * 0.5]
    : art === "lkw" || art === "bus" ? [x1 - 0.13 * L, x0 + 0.22 * L, x0 + 0.12 * L]
      : [x1 - 0.17 * L - r * 0.3, x0 + 0.17 * L + r * 0.3];
  const neu = [];
  achsen.forEach((x, i) => {
    const seiten = art === "motorrad" ? [0] : [zr, -zr];
    const wo = i === 0 ? "vorne" : "hinten";
    for (const z of seiten) {
      const s = art === "motorrad" ? "" : z > 0 ? " rechts" : " links";
      neu.push({ name: `Rad ${wo}${s}`, form: "zylinder", pos: [x, r, z].map((v) => Math.round(v * 1000) / 1000), radius: r, hoehe: breit, achse: "z", farbe: "schwarz" });
      neu.push({ name: `Felge ${wo}${s}`, form: "zylinder", pos: [x, r, z + (art === "motorrad" ? 0 : Math.sign(z) * 0.01)].map((v) => Math.round(v * 1000) / 1000), radius: r * 0.62, hoehe: breit + 0.02, achse: "z", farbe: "chrom" });
    }
  });
  job.plan.schritte.push({ status: "Räder", sagen: "Zum Schluss die Räder mit Felgen. Die hatte der Entwurf vergessen, ich habe sie ergänzt.", teile: neu });
  job.raederErgaenzt = true;
  return true;
}

// v2.6.1 Rettung für Wohnungen/Häuser: Fridays Haus-Generator statt "Der Bauplan war leer."
function hausEinsetzen(job) {
  const text = `${job.wunsch} ${job.plan?.titel || ""}`;
  if (!isHausWunsch(text)) return false;
  job.plan = planHouse(text);
  job.planNr = (job.planNr || 1) + 1;
  job.ohneClaude = true;
  job.hinweis = "Claudes Entwurf kam ohne Bauteile – Friday hat die Wohnung mit dem eigenen Haus-Generator gebaut.";
  job.status = "fertig";
  return true;
}

// v15.9.0 Rettung: passt Fridays eigene Konstruktion (Windpark, Turbine, Brücke, Dach …) zu Wunsch oder Claudes Titel,
// baut sie die statt "Der Bauplan war leer.".
function konstruktionEinsetzen(job) {
  const k = planKonstruktion(job.wunsch) || planKonstruktion(job.plan?.titel || "");
  if (!k) return false;
  job.plan = k;
  job.planNr = (job.planNr || 1) + 1;
  job.ohneClaude = true;
  job.lokalKonstruiert = true;
  job.hinweis = "Claudes Entwurf kam ohne Bauteile – Friday hat das Modell selbst konstruiert.";
  job.status = "fertig";
  return true;
}

// Rettung: passende Vorlage einsetzen, Claudes Angaben (Titel, Steckbrief, Kennzahlen, Einleitung) behalten.
function vorlageEinsetzen(job) {
  const p = job.plan;
  const typ = typVorlage(`${job.wunsch} ${p.titel || ""}`);
  if (typ) {
    job.plan = { ...baueTyp(typ, { farbe: erkenneFarbe(job.wunsch) }), ...(p.einleitung ? { einleitung: p.einleitung } : {}) };
    job.vorlage = typ.art;
    job.planNr = (job.planNr || 1) + 1;
    job.hinweis = "Claudes Entwurf kam ohne Bauteile – Friday hat den Typ mit den echten Maßen gebaut.";
    job.status = "fertig";
    return true;
  }
  const art = erkenneArt(`${job.wunsch} ${p.titel || ""} ${p.steckbrief?.typ || ""}`)
    || erkenneArt(`${p.steckbrief?.kurz || ""} ${p.einleitung || ""}`); // v1.133.0: auch Claudes Beschreibung lesen
  if (!art) return false;
  const text = `${job.wunsch} ${p.titel || ""}`;
  const v = baueVorlage(art, { ...masseAusKennzahlen(p.kennzahlen), farbe: erkenneFarbe(job.wunsch) || erkenneFarbe(p.titel), elektro: /elektro|e-auto|tesla|taycan|e-tron/i.test(text), titel: p.titel || undefined });
  job.plan = {
    ...v,
    titel: p.titel || v.titel,
    einleitung: p.einleitung || v.einleitung,
    steckbrief: p.steckbrief?.typ ? p.steckbrief : v.steckbrief,
    kennzahlen: p.kennzahlen?.length ? p.kennzahlen : v.kennzahlen,
    fazit: p.fazit || v.fazit,
  };
  job.vorlage = art;
  job.planNr = (job.planNr || 1) + 1; // Dashboard baut neu auf
  job.hinweis = "Claudes Entwurf kam ohne Bauteile – Friday hat die passende Vorlage mit den echten Maßen gebaut.";
  job.status = "fertig";
  return true;
}

/** Für das Claude-Werkzeug: startet den Bau und wartet höchstens kurz (die Werkstatt zeigt alles selbst). */
export async function planBuild(wunsch, basis = null) {
  return startBuild(wunsch, basis);
}

export function getBuildJob(id) {
  return jobs.get(Number(id)) || null;
}

export function getLatestBuild() {
  return latest;
}
