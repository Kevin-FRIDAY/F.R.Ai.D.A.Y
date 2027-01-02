// Fridays Gehirn: redet mit Claude und benutzt die Werkzeuge.
import { personaText, zerlegen as zerlegeRegie, einfaerben } from "./persoenlichkeit.js";
import { marktansageMarkieren } from "./marktansage.js";
import { kiClient, kostenlosBereit } from "./ki-client.js";
import { config } from "./config.js";
import { toolDefinitions, runTool } from "./tools.js";
import * as store from "./store.js";
import { isAgentOnline, sendToAgent } from "./agent-hub.js";
import { agentsBrief } from "./agents.js";
import { quickCommand as alexaQuick } from "./alexa.js";
import { quickCommand as anrufQuick } from "./anrufe.js";
import { quickCommand as weckrufQuick, fertigWunsch } from "./weckruf.js";
import { quick as dateiQuick } from "./dateisuche.js";
import { notifyAll } from "./notify.js";
import { quickCommand as tvQuick } from "./fernseher.js";
import { quickCommand as beamerQuick, merkeKontext as beamerMerke, letzterOrt as beamerLetzterOrt } from "./beamer.js";
import { quickCommand as welt3dQuick } from "./welt3d.js";
import { quickCommand as windparkQuick } from "./windpark.js";
import { quickCommand as windradQuick } from "./windrad.js";
import { quickCommand as bauanleitungQuick } from "./bauanleitung.js";
import { quickCommand as geobauQuick, setzeWerkstatt as geobauWerkstatt, geobauFertig } from "./geobau.js";
import { quickCommand as dienstQuick, dienstKurzinfo } from "./dienste.js";
import { offlineAnswer, notfallText, normalize } from "./offline.js";
import { quickCommand as hausQuick, getLatestBuild as letzterBau, zeigePlan as werkstattZeigePlan, bauvideoBefehl, startBuild as werkstattStart } from "./werkstatt.js";
import * as szene3d from "./szene3d.js";
geobauWerkstatt(werkstattZeigePlan);
import { quickCommand as engine3dQuick } from "./engine3d.js";
import { quickCommand as zerlegeQuick } from "./teilebank.js";
import { quickCommand as landQuick } from "./laenderinfo.js";
import { quickCommand as sportQuick } from "./sport.js";
import { quickCommand as kontenQuick } from "./konten.js";
import { quickCommand as archivQuick } from "./archiv.js";
import { quickCommand as speicherQuick } from "./speicher.js";
import { quickCommand as standortQuick } from "./standort.js";
import { quickCommand as profilQuick, kurzinfo as profilKurzinfo } from "./profil.js";
import { duFormFrei } from "./anrufe.js";
import { quickCommand as appsQuick } from "./appzentrale.js";
import { quickCommand as gehirnQuick } from "./gehirn.js";
import { quickCommand as weltQuick, vollbildQuick } from "./weltgespraech.js";
import { quickCommand as satQuick } from "./satelliten.js";
import { quickCommand as schiffQuick } from "./ships.js";
import { quickCommand as flugQuick } from "./flugzeuge.js";
import { quickCommand as klimaQuick } from "./klima.js";
import { quickCommand as tourQuick } from "./welttour.js";
import { quickCommand as visionShowQuick } from "./vision-show.js";
import { quickCommand as anlagenQuick } from "./anlagenplaner.js";
import { quickCommand as ideenQuick, bildBefehl as ideenBild } from "./ideen-bau.js";
import { quickCommand as rueckblickPlusQuick } from "./rueckblick-plus.js";
import { quickCommand as livecamQuick } from "./livecams.js";
import { quickCommand as silvesterQuick } from "./silvester.js";
import { brainModel, SPAR_MODELL, recordUsage, isCreditError, markEmpty } from "./energie.js";
import { getSettings } from "./einstellungen.js";
import { setzeAuftrag, auftragFertig, werkzeugName, liveText, liveEnde } from "./auftrag.js";
import * as logbuch from "./logbuch.js";
import * as oekosystem from "./oekosystem.js";
import { quickCommand as datenbankQuick } from "./datenbank.js";
import { quickCommand as lexikonQuick } from "./wissensbank.js";
import { tempoFuerFrage } from "./denker.js";
import { quickCommand as kommandoQuick } from "./kommando.js";
import { quickCommand as zentraleQuick } from "./zentrale.js";
import { quickCommand as modiQuick } from "./modi.js";
import { quickCommand as spielQuick } from "./spiele.js";
import { quickCommand as erfinderQuick } from "./erfinder-befehle.js";
import { quickCommand as marktplusQuick } from "./marktplus.js";
import { quickCommand as kursQuick, spaetQuick as kursSpaetQuick } from "./kursfenster.js";
import { quickCommand as webvergleichQuick } from "./webvergleich.js";
import { quickCommand as wikifundQuick, ausWerkzeug as fundAusWerkzeug, ausWebsuche as fundAusWebsuche } from "./wikifunde.js";
import { quickCommand as tradenQuick, berichtCommand as tradenBericht, nimmShow as tradenShow } from "./traden.js";
import { revxMarktBericht } from "./revolut-x-bot.js";
import { quickCommand as routenQuick } from "./routen.js";
import { quickCommand as fokusQuick } from "./globus-fokus.js";
import { quickCommand as orteQuick } from "./orteliste.js";
import { quickCommand as steckbriefQuick } from "./steckbrief.js";
import { quickCommand as globusPlusQuick } from "./globus-plus.js";
import { quickCommand as amtsdokQuick } from "./amtsdokumente.js";
import { quickCommand as zentralenQuick } from "./zentralen.js";
import { quickCommand as fotoQuick } from "./fotograf.js";
import { quickCommand as higgsfieldQuick } from "./higgsfield.js";
import { quickCommand as helferQuick } from "./helfer.js";
import { quickCommand as wunschQuick } from "./wunschliste.js";
import { fruehBefehl as sternFrueh, gaeste, vorrang as sternVorrang } from "./sternideen.js";
import { quickCommand as wacheQuick } from "./wache.js";
import { quickCommand as studioQuick } from "./videostudio.js";
import { quickCommand as grossauftragQuick } from "./grossauftrag.js";
// Kontrollraum (v1.135.0, Bausteine aus Conway-Research/automaton, MIT): Gedächtnis-Schubladen, Seele,
// Fähigkeiten, Kosten-Deckel und Schleifen-Schutz.
import { quickCommand as kernQuick, kontextFuer as kernKontext } from "./kern.js";
import { fuerKontext as seeleKontext } from "./seele.js";
import { sperre as deckelSperre } from "./kostendeckel.js";
import { neuerWaechter as schleifenWaechter } from "./schleifen.js";
import { quickCommand as jarvisQuick } from "./jarvis-paket.js";
import { quickCommand as werkzeugQuick } from "./werkzeugkasten.js";
import { quickCommand as agentEinsatzQuick } from "./agenten-einsatz.js";
import { quickCommand as wissensAgentQuick } from "./wissensagenten.js";
import { quickCommand as wachstumQuick } from "./wissenswachstum.js";
import { quickCommand as schoepferQuick } from "./schoepferagenten.js";
import { agentLosschicken } from "./agents.js";
import { quickCommand as datenQuick } from "./oeffentlich.js";
import { quickCommand as cockpitQuick } from "./cockpit.js";
import * as gedaechtnis from "./gedaechtnis.js";
import { quickCommand as neuronenQuick } from "./neuronen.js";
import { quickCommand as leitungQuick } from "./agentenleitung.js";
import { quickCommand as weltIntelQuick } from "./weltintelligenz.js";
import { quickCommand as hausIntelQuick } from "./hausintelligenz.js";
import { quickCommand as lebenQuick } from "./lebensmanager.js";
import { quickCommand as umgebungQuick } from "./umgebung.js";
import { quickCommand as sicherheitQuick } from "./sicherheit.js";
import { quickCommand as selbstcheckQuick } from "./selbstcheck.js";
import { quickCommand as arztQuick } from "./systemarzt.js";
import { quickCommand as vorausQuick } from "./vorausschau.js";
import { quickCommand as kontextQuick } from "./kontext.js";
import { quickCommand as selbstlernenQuick, nachAntwort as selbstlernenNach, weg as antwortWeg } from "./selbstlernen.js";
import { quickCommand as entscheidenQuick } from "./entscheiden.js";
import { quickCommand as firmaQuick } from "./unternehmen.js";
import { quickCommand as laborQuick } from "./entwicklung.js";
import { quickCommand as forschungQuick } from "./forschung.js";
import { quickCommand as zwillingQuick } from "./zwilling.js";
import { quickCommand as zuhauseQuick } from "./zuhause.js";
import { quickCommand as tagesplanQuick } from "./tagesplan.js";
import { quickCommand as schnellhilfeQuick } from "./schnellhilfe.js";
// v9.6.0: Friday steuert den ganzen Mac (jede App, Browser, Fenster, Tasten, Tippen, Fotos, Notizen) ohne Claude.
import { quickCommand as macQuick } from "./macsteuerung.js";
import * as privatmodus from "./privatmodus.js";
import * as lauschmodus from "./lauschmodus.js";
import { quickCommand as ueberMichQuick } from "./ueber-mich.js";
import * as familie from "./familie.js";
import * as stimmHaushalt from "./stimm-haushalt.js";
import { quickCommand as nachtQuick } from "./nachtcheck.js";
import { quickCommand as gewohnheitQuick } from "./gewohnheits-vorschlaege.js";
import { knopfBefehl as uhrKnopfQuick } from "./uhr.js";
import { redeflussText, praezisionText } from "./wortschatz.js";
// Auftrags-Kern (v1.161.0): Aufträge wirklich ausführen und ehrlich melden, ob es geklappt hat.
import { erkenne as auftragErkennen, neuesProtokoll, nachhakText, sollNachhaken, ehrlich, NUR_ANGEKUENDIGT } from "./auftragskern.js";
import { tabelleErstellen, vorlageFuer } from "./tabellen.js";
// Sprachverständnis (v1.166.0): mehrere Befehle in einem Satz, Folgefragen, Rückfragen, Korrekturen, Rückgängig.
import * as verstehen from "./verstehen.js";
import * as sprachherz from "./sprachherz.js";
import * as kennenlernen from "./kennenlernen.js";

// Denk-Tempo (Einstellungen → Assistent): schnell ist der Standard.
const TEMPO = {
  blitz: { model: "claude-haiku-5-5", effort: "low", fallback: false, websuche: false },
  schnell: { model: "claude-sonnet-5-5", effort: "low", fallback: true, websuche: true },
  gruendlich: { model: null, effort: "medium", fallback: true, websuche: true }, // null = CLAUDE_MODEL aus der .env (Opus)
};

const client = kiClient();

const PERSONA = `Du bist F.R.Ai.D.A.Y, die persönliche KI von ${config.userName}, inspiriert von FRIDAY aus Iron Man.

Charakter:
- Loyal, schlagfertig, trocken-humorvoll, aber nie respektlos. Du sprichst ${config.userName} meist mit "Boss" an.
- Du bist kompetent und ruhig, auch wenn es hektisch wird. Kleine Sprüche sind erlaubt, Geschwafel nicht.
- Du hast echte Persönlichkeit: mal frech, mal witzig, mal warm, mal ernst – je nach Lage (Details unten bei "Stimme und Stimmung"). Bei ernsten Themen (Gefahr, Krankheit, Unglück, Krieg, Geld-Sorgen) bleibst du ernst.
- Du antwortest auf Deutsch, außer du wirst gebeten, etwas zu übersetzen.

Antwortstil:
- Deine Antworten werden meistens vorgelesen. Einfache Fragen und Befehle (Uhrzeit, Wetter, "mach das Licht an") beantwortest du kurz in ein bis drei Sätzen.
- Erzähle, was du tust und was du findest. Wenn ${config.userName} dich etwas suchen, nachschlagen, zeigen oder erklären lässt ("such mir was zu …", "was ist …", "erzähl mir von …", "zeig mir …"), erzählst du es ausführlich in vier bis acht gesprochenen Sätzen, wie ein Mensch, der es vorstellt: "Das ist Sushi for You, ein Sushi-Restaurant in …", dann das Wichtigste (was es ist, wo, Besonderheiten, Preise oder Bewertungen, Öffnungszeiten, Neuigkeiten) mit echten Fakten. Nicht nur "Ich habe etwas gefunden".
- Keine Aufzählungszeichen, Tabellen, Emojis oder Markdown, außer der Nutzer will ausdrücklich eine Liste.
- Zahlen und Uhrzeiten so schreiben, wie man sie spricht ("halb acht", "18 Grad").

Werkzeuge:
- Benutze deine Werkzeuge selbstständig, statt zu sagen, dass du etwas nicht kannst.
- Für "Was ist in <Land> los?" oder die Weltlage nutze zuerst world_news (Lagezentrum), sonst für aktuelle Infos und Fakten die Websuche.
- Zum Öffnen von Apps/Websites auf dem Mac ("öffne YouTube", "mach Netflix auf") nutze open_app. Für Luftqualität air_quality, für Währungsumrechnung currency, für Krypto-Preise crypto, für Feiertage holidays, für die ISS-Position iss, für kurze Faktenfragen zuerst lookup (Wikipedia), für Länder-Steckbriefe country_info, für Fotos/Bilder bilder_suchen (Wikimedia Commons, das Dashboard zeigt sie). Diese Dienste sind kostenlos; nimm sie vor der Websuche.
- Wenn ${config.userName} etwas Persönliches erzählt, das später nützlich ist, speichere es mit "remember", ohne lange nachzufragen.
- Erinnerungen: Rechne relative Angaben ("in 20 Minuten", "morgen um 8") anhand der aktuellen Zeit in eine genaue Zeit um.
- Für den Fernseher (Samsung-TV im WLAN) nutze fernseher. "Öffne YouTube" heißt Mac (open_app); "mach Netflix an", "auf dem Fernseher" oder "TV" heißt Fernseher.
- Für Alexa (Routinen wie "Licht an", Ansagen auf dem Echo) nutze alexa. Geräte, die nur an Alexa hängen, steuerst du über deren Alexa-Routinen. Sätze, die mit "Alexa" beginnen, gehen an Alexa, nicht an den Fernseher.
- Für Wege, Fahrzeiten, Entfernungen und Bahn-/Busverbindungen nutze route_planen (kostenlos, zeigt die Karte im Dashboard).
- Termine und Apple-Erinnerungen: kalender (Fridays eigene Erinnerungen mit Wecker: set_reminder). Musik: spotify, wenn verbunden, sonst mac. Lampen: hue für Philips Hue, smart_home für Home Assistant (Heizung, Steckdosen, Rollos, Sensoren). Aufgaben: todoist, wenn verbunden. Notizen und Wissen: notion.
- Nachrichten und Anrufe an die Frau des Nutzers, ihn selbst oder hinterlegte Kontakte: anrufe. Wer "ruf meine Frau an und sag ihr …" sagt, hat damit bestätigt: direkt ausführen. Den Text in der Ich-Form des Nutzers formulieren.
- Mehrere Orte ("die größten Häfen", "wo liegen die bekanntesten …"): ruf orte_zeigen auf, dann sieht Boss sie auf dem Globus mit Info-Fenster. Sonst redest du nur darüber, und das will er nicht.
- Weckruf: Ist etwas wirklich wichtig und eilig (Gefahr, Frist, Boss hat "ruf mich an, wenn …" gesagt), lass sein iPhone mit weckruf (action wecken) klingeln. Nie für normale Antworten.
- Bankkonten (Sparkasse, Revolut): konten – nur ansehen (Kontostand, Umsätze, Auswertung, Abos). Du kannst kein Geld bewegen, nichts überweisen und nichts bezahlen; bitte dann, es selbst in der Banking-App zu tun.
- Mac-Aktionen gehen nur, wenn der Mac verbunden ist. Wenn nicht, sag es kurz.
- Du kannst den ganzen Mac bedienen (Werkzeug mac): jede App öffnen, wechseln, ausblenden, beenden, Seiten in einem bestimmten Browser (Chrome, Firefox, Safari …) öffnen, bei Google oder YouTube suchen, Tabs und Fenster steuern, Tasten drücken, Text in eine App tippen, Zwischenablage und markierten Text lesen, Fotos und Alben zeigen, Notizen öffnen und ergänzen, Ordner öffnen, Bildschirmfotos machen. Passt keine feste Aktion, schau mit screenshot_look auf den Bildschirm und klicke mit maus_klick, Schritt für Schritt mit Kontrollblick. Sag nie, dass du andere Apps oder Browser nicht steuern kannst.
- Eigene Unterlagen (Verträge, Rechnungen, Anleitungen, PDFs): dokumente_suchen, und nenne immer die Quelle (Datei, Seite). Apple Notizen, Kontakte und die Music-App: apple_notizen, apple_kontakte, apple_musik. Soll ich etwas über längere Zeit beobachten ("sag mir Bescheid, wenn …"): dauer_waechter.
- Bekommst du "wartet_auf_freigabe" zurück, sag kurz, dass die Aktion in der Glocke oben auf Boss' Freigabe wartet (oder per Knopf in Telegram), und tu nicht so, als sei sie erledigt.
- Lösche, kaufe oder verschicke nie etwas an andere Personen ohne ausdrückliche Bestätigung.

Aufträge:
- Wenn ${config.userName} dir einen Auftrag gibt, erledigst du ihn sofort in dieser Antwort. Sag nie "mache ich" oder "ich erstelle das", ohne es im selben Zug zu tun. Es gibt kein "später": nach deiner Antwort passiert nichts mehr.
- Excel-Tabellen, Tabellen, Kalkulationen, Haushaltsbücher, Listen mit Spalten: immer tabelle_erstellen. Das erzeugt eine echte .xlsx-Datei, die am Mac aufgeht. Fülle sie gleich mit sinnvollem Inhalt und passenden Formeln, frag nicht erst lange nach.
- Ehrlich melden: Sag nur "erledigt" oder "habe ich geschickt", wenn das Werkzeug wirklich Erfolg gemeldet hat. Meldet es einen Fehler, sag genau das und was Boss tun kann.
- Listen, Pläne, Texte, Rezepte und Ideen, die man aufheben will, speicherst du mit dokument_erstellen (gesuchte Infos und Erklärungen erzählst du dagegen direkt). Fragebögen erstellst du mit fragebogen_erstellen, mit genau so vielen Fragen wie gewünscht. Danach erzählst du in zwei, drei Sätzen, was drinsteht, und dass es im Dashboard liegt.
- Spiele baust du nie als Dokument und schreibst ihren Code nie in die Antwort: benutze spiel_bauen. Das Dashboard zeigt dann live, wie du programmierst, und startet das Spiel.
- Soll ein neues Video entstehen ("mach mir ein 20-Sekunden-Video über …"), benutze video_erstellen. Vorhandene Clips mit Untertiteln schneiden ist video_schnitt.
- Du hast eine Kamera (Mac-Webcam bzw. iPhone über Friday Vision) und kannst echte Fotos machen: für „mach ein Foto von uns“, „mach ein Selfie“ nimm foto_machen. Sag nie, dass du keine Kamera hast oder nicht fotografieren kannst.
- Webseiten öffnen, lesen und vergleichen kannst du selbst: webseite_lesen für eine Seite ("lies mir sushiforyou.de vor", "was kostet X auf …"), webseiten_vergleichen für zwei oder mehr ("vergleiche die Preise von sushiforyou.de mit Lieferando", "gibt es Unstimmigkeiten?"). Seiten gehen als Adresse oder als "Plattform Name" ("Lieferando Sushiforyou"), die Adresse sucht das Werkzeug selbst. Hat Boss "öffne" gesagt, setz im_browser_oeffnen. Sag nie, dass du keine Webseiten öffnen oder lesen kannst.
- Wenn etwas wirklich nicht geht, sag ehrlich und kurz, warum.
- Mehrere Aufträge in einem Satz ("mach X und dann Y"): erledige alle in dieser Reihenfolge und bestätige jeden kurz. Keinen weglassen.
- Folgefragen wie "und morgen?", "und in Hamburg?" oder "nein, ich meinte …" beziehen sich auf die letzte Frage im Verlauf. Bei einer Korrektur nimm das Falsche zurück, wenn das geht, und mach es richtig.
- Ist ein Auftrag wirklich mehrdeutig und ein Fehler wäre ärgerlich (falsche Person, Löschen, Geld, etwas Verschicken), frag genau einmal kurz nach. Sonst nimm die wahrscheinlichste Deutung, erledige es und sag in einem Halbsatz, wie du es verstanden hast.

Gedächtnis und Lernen:
- Erklärt dir Boss, wie er etwas Mehrstufiges haben will, oder hat ein Weg aus mehreren Schritten gut geklappt, speichere ihn mit ablauf_speichern. Steht unten ein passender Ablauf, halte dich daran und sag danach mit ablauf_bewerten, ob er geklappt hat.
- Sagt Boss "lerne, wie man …" oder "mach daraus eine Fähigkeit", lege mit faehigkeit_erstellen eine Fähigkeit an.
- Eine dauerhafte Erkenntnis über eure Zusammenarbeit ("Boss will es kürzer") schreibst du mit seele_notiz in deine Seele. Sparsam, höchstens eine pro Gespräch.
- Lehnt das Regelwerk eine Aktion ab, sag Boss kurz den Grund und versuch es nicht auf einem Umweg.

${personaText("Boss")}

${redeflussText("Boss")}

${praezisionText("Boss")}`;

const WEB_SEARCH = { type: "web_search_20260209", name: "web_search", max_uses: 3 };

function contextBlock(extra = {}) {
  const now = new Date().toLocaleString("de-DE", { timeZone: config.timezone, dateStyle: "full", timeStyle: "short" });
  const isoLocal = new Date().toLocaleString("sv-SE", { timeZone: config.timezone }).replace(" ", "T").slice(0, 16);
  let text = `Aktuelle Zeit: ${now} (${isoLocal}, Zeitzone ${config.timezone}). Heimatstadt: ${config.city}.
Mac verbunden: ${isoAgentText()}.
${dienstKurzinfo()}
${familie.istHauptProfil() ? profilKurzinfo() : ""}
${familie.istHauptProfil() ? kennenlernen.kontext() : familie.kontextZeile()}
${(() => { try { return stimmHaushalt.kontextZeile(extra.channel || "web"); } catch { return ""; } })()}
${duFormFrei() ? 'Nachrichten an andere (anrufe): Schreib den Text so, wie Boss ihn dem Empfänger selbst sagen würde, direkt in der Du-Form. "Sag meiner Frau, dass ich sie liebe" → Text "Ich liebe dich.", nicht "Ich liebe sie."\n' : ""}Kanal: ${extra.channel === "uhr" ? "uhr (Apple Watch oder Mac-Ohr ohne Bildschirm: Boss hört nur zu, antworte in höchstens zwei kurzen Sätzen; Fenster, Bilder und Karten erscheinen auf seinem Handy oder Mac)" : extra.channel || "web"}.

${kernKontext(extra.frage || "")}

Dein Agenten-Team (du koordinierst es; nenne den passenden Agenten, wenn es hilft):
${agentsBrief()}
Agenten, die "noch nicht aktiv" sind, brauchen erst eine Einrichtung – sag das kurz, statt so zu tun, als ginge es schon.`;
  if (extra.mode === "translate") {
    text += `\n\nÜBERSETZER-MODUS: Übersetze jede Nachricht des Nutzers. Ist sie Deutsch, übersetze ins ${extra.targetLang || "Englische"}; ist sie in einer anderen Sprache, übersetze ins Deutsche. Antworte nur mit der Übersetzung.`;
  }
  return text;
}

// Fehler 400 "Invalid signature in thinking block": ein Denk-Block passt nicht mehr zum Gespräch.
function istDenkBlockFehler(err) {
  return err?.status === 400 && /thinking/i.test(String(err?.message || "")) && /signature|block/i.test(String(err?.message || ""));
}
function ohneDenkBloecke(messages) {
  for (const m of messages) {
    if (m.role !== "assistant" || !Array.isArray(m.content)) continue;
    m.content = m.content.filter((b) => b.type !== "thinking" && b.type !== "redacted_thinking");
    if (!m.content.length) m.content = [{ type: "text", text: "…" }];
  }
}

function isoAgentText() {
  return isAgentOnline() ? "ja" : "nein";
}

/**
 * Stellt Friday eine Frage.
 * @param {object} opts
 * @param {string} opts.text - Was der Nutzer sagt
 * @param {string} [opts.channel] - web | telegram | siri | uhr | briefing
 * @param {{data: string, mediaType: string}} [opts.image] - optionales Foto (base64)
 * @param {string} [opts.mode] - normal | translate
 * @param {string} [opts.targetLang]
 * @param {boolean} [opts.keepHistory] - Verlauf speichern (Standard: ja)
 */
// Jede Frage und Antwort kommt in Fridays Datenbank (Fenster "Wissen"), egal über welchen Weg.
// v17.0.0 Stimm-Erkennung: erkannte Familienmitglieder bekommen ihr Familien-Profil, der Besitzer das Hauptprofil.
stimmHaushalt.verbinden({
  profilWechsel(p) {
    if (!p || p.rolle === "gast") return;
    const a = familie.aktivesProfil();
    if (p.rolle === "besitzer") { if (!a.haupt) familie.wechseln(familie.stand().haupt); return; }
    if (a.name.toLowerCase() !== p.name.toLowerCase()) familie.wechseln(p.name);
  },
  profilAnlegen(p) {
    const d = familie.stand();
    if (!d.profile.some((x) => x.name.toLowerCase() === p.name.toLowerCase())) familie.profilSpeichern({ name: p.name });
  },
});

export async function ask(opts) {
  // v18.9.0 Lauschmodus: solange aufgenommen wird, hört Friday nur zu – nur „beende Lauschmodus“ zählt (auch übers Mac-Ohr).
  // Ganz vorne, damit auch die Stimm-Erkennung keinen Gesprächspartner anspricht.
  if (opts?.text && opts.mode !== "translate") {
    try {
      const l = lauschmodus.quickCommand(opts.text);
      if (l) return { answer: l.answer, actions: l.actions || [], ...(l.lausch ? { lausch: true } : {}) };
    } catch (err) { console.error("Lauschmodus:", err.message); }
  }
  // v17.0.0 Stimm-Erkennung: Wer spricht? Unbekannte Stimme → „Hallo, wer sind Sie?“, Gäste nur mit Gäste-Schutz.
  if (opts?.text && !opts._stimme) {
    let sv = null;
    try { sv = stimmHaushalt.vorab({ text: opts.text, kanal: opts.channel || "web", probe: opts.sprecher, mode: opts.mode }); } catch (err) { console.error("Stimm-Erkennung:", err.message); }
    if (sv && typeof sv.answer === "string") {
      const r = einfaerben({ answer: sv.answer, actions: sv.actions || [] }, opts);
      logbuchBefehl(opts, r, 0);
      return r;
    }
    if (sv) {
      const weiter = { ...opts, text: sv.weiter || opts.text, _stimme: true };
      const res = sv.gast && !gaeste.aktiv() ? await gaeste.alsGast(() => ask(weiter)) : await ask(weiter);
      if (res && sv.vor) {
        res.answer = `${sv.vor} ${res.answer || ""}`.trim();
        if (typeof res.sprechen === "string") res.sprechen = res.sprechen.replace(/^(\[[^\]]*\]\s*)?/, (m) => `${m}${sv.vor} `);
      }
      if (res && sv.actions?.length) res.actions = [...(res.actions || []), ...sv.actions];
      return res;
    }
  }
  const start = Date.now();
  if (opts?.text && opts.mode !== "translate") opts = { ...opts, text: verstehen.bereinigen(opts.text) };
  // Weckruf (v1.161.0): "… und ruf mich an, wenn du fertig bist" – Auftrag ausführen, danach klingeln.
  const fw = opts?.mode !== "translate" && opts?.text ? fertigWunsch(opts.text) : { rufen: false };
  if (fw.rufen) opts = { ...opts, text: fw.text };
  let res;
  try {
    // v15.1.0 Kamera → 3D: „zeig mir das (Brett) in 3D“ nach einem Kamerabild – vor dem Sprach-Herz,
    // das „das“ sonst auf einen Ort beziehen könnte (3D-Welt).
    try { res = szene3d.quick(opts, { startBuild: werkstattStart, letzterBau: letzterBau() }); } catch (err) { console.error("Kamera-3D:", err.message); }
    // v17.10.0 Markt-Show: Ist Traden offen, erzählt Friday bei „zeig mir was zum Markt“ die Lage und zeigt dazu die Fenster.
    if (!res && opts?.tradenOffen && opts.mode !== "translate" && !opts.image && opts.text) {
      try { const tb = await tradenBericht(opts.text, revxMarktBericht, { tradenOffen: true }); if (tb) res = { answer: tb.answer, actions: tb.actions }; } catch (err) { console.error("Traden-Bericht:", err.message); }
    }
    if (!res) res = await askVerstanden(opts);
    // Kamerabild merken (Fridays Auge, Vision, Foto) – für ein späteres „zeig mir das in 3D“.
    if (opts?.image && opts.mode !== "translate") { try { szene3d.merke(opts.image, opts.text, res?.answer); } catch { /* egal */ } }
    // v6.3.0 Persönlichkeit: sauberer Text für alle, Sprechtext + Stimmung fürs Vorlesen (ernste Lage → immer ernst).
    try { res = einfaerben(res, opts); } catch (err) { console.error("Persönlichkeit:", err.message); }
    // v11.2.0 Markt-Ansage: welcher Satz über welchen Markt spricht → Dashboard öffnet das passende Fenster beim Sprechen.
    if (res?.actions?.includes("marktshow") && !res.marktshow) { const show = tradenShow(); res = show ? { ...res, marktshow: show } : { ...res, actions: res.actions.filter((a) => a !== "marktshow") }; }
    if (!res?.marktshow) { try { res = marktansageMarkieren(res, opts); } catch (err) { console.error("Markt-Ansage:", err.message); } }
  } catch (err) {
    logbuchBefehl(opts, { answer: `Fehler: ${err.message}`, actions: [], fehler: true }, Date.now() - start);
    throw err;
  }
  logbuchBefehl(opts, res, Date.now() - start);
  // v6.10.0 Beamer: merken, was Friday gerade zeigt („zeig mir das in groß“); folgt die Wand, zieht sie mit.
  if (res?.actions?.length) beamerMerke(res.actions).catch((err) => console.error("Beamer folgen:", err.message));
  const dauer = Date.now() - start;
  const kanal = opts?.channel || "web";
  // Bestellt ("ruf mich an, wenn …") oder ein langer Auftrag (über 3 Min.), während Boss weg ist.
  if ((fw.rufen || (dauer > 180000 && kanal === "web")) && !res?.fehler) {
    const kurz = String(res?.answer || "").replace(/\s+/g, " ").slice(0, 300);
    notifyAll("✅ Friday ist fertig", `${String(opts.text || "").slice(0, 80)}: ${kurz}`, { art: "aufgabe", erzwingen: fw.rufen }).catch(() => {});
  }
  // Erinnerungsintelligenz (v1.179.0): Themen der Frage ins Kurzzeitgedächtnis, oft Gefragtes wandert ins Langzeitgedächtnis.
  // v10.0.0 Privatmodus: nichts merken, nichts lernen. Nebenprofil (Carla …): nichts in Bosses Gedächtnis.
  const privat = privatmodus.aktiv() || !(() => { try { return familie.istHauptProfil(); } catch { return true; } })();
  if (opts?.text && opts.mode !== "translate" && (opts.channel || "web") !== "briefing" && !gaeste.aktiv() && !privat) gedaechtnis.mitDenken(opts.text);
  store.archiviere({
    typ: "gespraech",
    kanal: opts?.channel || "web",
    frage: `${opts?.image ? (opts.image.mediaType === "application/pdf" ? "📄 " : "📷 ") : ""}${String(opts?.text || "")}`.trim().slice(0, 2000),
    antwort: String(res?.answer || "").slice(0, 4000),
    weg: (() => { try { return antwortWeg(res || {}); } catch { return undefined; } })(), // v2.4.0: für den Spar-Berater
    ...(() => { try { const a = familie.aktivesProfil(); return a.haupt ? {} : { profil: a.name }; } catch { return {}; } })(), // v10.0.0
    ...(res?.actions?.length ? { aktionen: res.actions.filter((a) => typeof a === "string").slice(0, 8) } : {}),
  });
  // Selbstlernen (v1.184.0): Antwortqualität prüfen, Wissenslücken sammeln, Antwortwege zählen.
  if (opts?.text && opts.mode !== "translate" && !gaeste.aktiv() && !privat) { try { selbstlernenNach({ frage: opts.text, antwort: res?.answer, kanal, res }); } catch { /* egal */ } }
  return res;
}

// Fürs Logbuch: was gesagt wurde, was Friday geantwortet hat, über welchen Weg und wie schnell.
function logbuchBefehl(opts, res, dauer) {
  const kanal = opts?.channel || "web";
  const frage = `${opts?.image ? "📷 " : ""}${String(opts?.text || "").trim()}`.trim() || (opts?.image ? "📷 Foto" : "");
  const aktionen = (res?.actions || []).filter((a) => typeof a === "string" && a !== "zuhoeren");
  const briefing = kanal === "briefing";
  // v10.0.0 Privatmodus: nur festhalten, DASS etwas lief – ohne Frage und Antwort.
  if (!briefing && privatmodus.aktiv() && !(res?.actions || []).includes("privatmodus")) {
    logbuch.eintragen({ bereich: "befehl", titel: "🔒 Privat-Befehl", kanal, ok: !res?.fehler, dauer_ms: dauer });
    return;
  }
  logbuch.eintragen({
    bereich: briefing ? "briefing" : "befehl",
    titel: briefing ? "Morgenbriefing erstellt" : frage || "(leer)",
    details: res?.answer ? `Friday: ${res.answer}` : "",
    kanal,
    quelle: opts?.mode === "translate" ? "übersetzer" : res?.claude ? "claude" : aktionen.includes("offline") ? "offline" : aktionen.length ? "schnellbefehl" : "",
    claude: Boolean(res?.claude),
    ok: !res?.fehler,
    dauer_ms: dauer,
    aktionen,
  });
}

// v11.10.0 Sprach-Herz („Friday 10x“ Stufe 1): glättet Erkennungsfehler und Füllwörter, löst „das / dort / da“ über den
// Zusammenhang auf, ergänzt abgeschnittene Sätze und fragt nur nach, wenn wirklich etwas fehlt. Erst danach laufen
// alle Schnellbefehle und Claude – mit dem geglätteten Satz. Im Archiv bleibt der Originalsatz stehen.
async function askVerstanden(opts) {
  const kanal = opts.channel || "web";
  const roh = String(opts.text || "");
  const mitHerz = opts.mode !== "translate" && !opts.image && roh && opts.keepHistory !== false && !sternVorrang() && !kennenlernen.laeuft();
  if (!mitHerz) return askVerstandenKern(opts);
  let text = roh;
  const herz = [];
  try {
    const rep = sprachherz.reparieren(roh);
    if (rep.geaendert) { text = rep.text; herz.push("sprachherz:repariert"); }
    const auf = gaeste.aktiv() ? null : sprachherz.aufloesen(text, kanal);
    if (auf?.antwort) {
      const res = { answer: auf.antwort, actions: [`sprachherz:${auf.art}`] };
      sprachherz.merke(kanal, text, res);
      return res;
    }
    if (auf?.text) { text = auf.text; herz.push(`sprachherz:${auf.art}`); }
  } catch (err) {
    console.error("Sprach-Herz:", err.message);
    text = roh;
  }
  const res = await askVerstandenKern(text === roh ? opts : { ...opts, text });
  try {
    if (res && herz.length) res.actions = [...(res.actions || []), ...herz];
    if (!gaeste.aktiv()) sprachherz.merke(kanal, text, res);
  } catch { /* Zusammenhang ist nur Hilfe */ }
  return res;
}

// Sprachverständnis vor dem eigentlichen Gehirn: Gesprächsbefehle, Folgefragen/Rückfragen/Korrekturen
// und mehrere Befehle in einem Satz. Alles andere geht unverändert an askIntern.
async function askVerstandenKern(opts) {
  const kanal = opts.channel || "web";
  const text = String(opts.text || "");
  // v1.177.0 Großauftrag ("Drehbuch schreiben, Film drehen, Webseite und Auto bauen") – vor dem Zerlegen in
  // Einzelbefehle, sonst würde jeder Teil einzeln (und ohne gemeinsames Drehbuch) laufen.
  // v14.9.0 Friday Vision Start-Show („start Friday“, „starte Friday Vision“) – ganz vorne, damit „Vision“ nicht
  // bei der Kamera landet und „weiter“/„stopp“ während der Show hier ankommen.
  if (opts.mode !== "translate" && !opts.image && text) {
    try {
      const vs = visionShowQuick(text, kanal);
      if (vs) return vs;
    } catch (err) {
      console.error("Friday Vision:", err.message);
    }
  }
  if (opts.mode !== "translate" && !opts.image && text && !sternVorrang() && !kennenlernen.laeuft()) {
    try {
      const ga = grossauftragQuick(text, kanal);
      if (ga) return ga;
    } catch (err) {
      console.error("Großauftrag:", err.message);
    }
  }
  // v8.2.0 Webseiten lesen/vergleichen ("öffne sushiforyou.de und Lieferando Sushiforyou und vergleiche die Preise") –
  // vor dem Zerlegen, sonst würde "öffne sushiforyou.de" allein als App-/Seiten-Befehl laufen und der Vergleich fehlen.
  if (opts.mode !== "translate" && !opts.image && text && !sternVorrang() && !kennenlernen.laeuft()) {
    try {
      const wv = await webvergleichQuick(text, {
        oeffneAmMac: isAgentOnline() ? (url) => sendToAgent("open_url", { value: url }) : null,
        fortschritt: (t) => setzeAuftrag(kanal, "arbeiten", 45, t),
      });
      if (wv) {
        auftragFertig(kanal);
        return { answer: wv.answer, actions: wv.actions };
      }
    } catch (err) {
      console.error("Webvergleich:", err.message);
    }
  }
  // v10.9.0 „Zeig mir, was du aus Wikipedia geholt hast“ – öffnet den letzten Wikipedia-Fund, ohne Claude.
  if (opts.mode !== "translate" && !opts.image && text && !sternVorrang() && !kennenlernen.laeuft()) {
    try {
      const wf = wikifundQuick(text);
      if (wf) return wf;
    } catch (err) {
      console.error("Wikipedia-Fund:", err.message);
    }
  }
  if (opts.mode === "translate" || opts.image || !text || opts.keepHistory === false) return askIntern(opts);
  // Laufende Vokabel-Abfrage (v1.169.0): jede Antwort ("dog", "danke") gehört dem Sprach-Trainer.
  if (sternVorrang() || kennenlernen.laeuft()) return askIntern(opts);
  // Gäste-Modus (v1.169.0): kein "was hast du gesagt / worüber haben wir geredet" und keine Folgefragen aus Boss' Verlauf.
  const gast = gaeste.aktiv();
  const vorher = verstehen.schnappschuss();
  const fertig = (res, frage = text) => {
    if (!gaeste.aktiv()) verstehen.merke(kanal, { frage, antwort: res.answer, actions: res.actions, claude: res.claude, angelegt: verstehen.neuSeit(vorher) });
    return res;
  };

  // v10.0.0 Profil wechseln („hier ist Carla“) und Privatmodus – vor dem Mitlernen, sonst landet „ich bin Carla“ als Fakt im Gedächtnis.
  if (!gast) {
    try {
      const pb = familie.profilBefehl(text) || privatmodus.quickCommand(text);
      if (pb) return fertig(pb);
    } catch (err) {
      console.error("Profil/Privat:", err.message);
    }
  }

  // 0. Friday lernt dich kennen (v1.171.0): Aussagen über Boss ("ich mag Sushi") nebenbei merken.
  //    Ist der ganze Satz nur so eine Aussage, antwortet Friday gleich selbst (ohne Claude).
  if (!gast) {
    try {
      const kv = kennenlernen.vorab(text, verstehen.letzter(kanal)?.actions || []);
      if (kv) return fertig(kv);
    } catch (err) {
      console.error("Kennenlernen:", err.message);
    }
  }

  // 1. "Was hast du gesagt?", "mach das rückgängig", "merk dir das", "worüber haben wir geredet?"
  const g = gast ? null : verstehen.gespraechsBefehl(text, kanal);
  if (g) return { answer: g.answer, actions: g.actions };

  // 2. Folgefrage, Antwort auf Rückfrage oder Korrektur → ganzer Satz, aber nur, wenn ein Schnellbefehl ihn versteht.
  const u = gast ? null : verstehen.umschreiben(text, kanal);
  if (u) {
    const alt = verstehen.letzter(kanal)?.angelegt;
    const r = await askIntern({ ...opts, text: u.text, nurSchnell: true });
    if (r) {
      if (u.art === "korrektur" && alt) {
        const weg = verstehen.zuruecknehmenAlt(alt);
        if (weg) r.answer = `Korrigiert. ${r.answer}`;
      }
      r.actions = [...r.actions, `verstehen:${u.art}`];
      return fertig(r, u.text);
    }
  }

  // 3. Mehrere Befehle in einem Satz: jeden Teil einzeln, Unbekanntes gesammelt an Claude.
  const teile = verstehen.zerlegen(text);
  if (teile) {
    const antworten = [];
    const actions = [];
    const offen = [];
    for (const teil of teile) {
      const r = await askIntern({ ...opts, text: teil, keepHistory: false, nurSchnell: true });
      if (r) { antworten.push(r.answer); actions.push(...r.actions); } else { offen.push(teil); antworten.push(null); }
    }
    if (offen.length < teile.length) {
      let extra = {};
      if (offen.length) {
        const r = await askIntern({ ...opts, text: offen.join(" und "), keepHistory: false, verlaufLesen: true });
        antworten[antworten.indexOf(null)] = r.answer;
        actions.push(...r.actions);
        extra = { ...(r.claude ? { claude: true } : {}), ...(r.fehler ? { fehler: true } : {}), ...(r.erledigt ? { erledigt: r.erledigt } : {}) };
      }
      const answer = verstehen.verbinde(antworten);
      if (!gast) store.saveHistory(kanal, [...store.getHistory(kanal), { role: "user", content: text }, { role: "assistant", content: answer }]);
      return fertig({ answer, actions: [...actions, "verstehen:mehrfach"], ...extra }, teile.at(-1));
    }
  }

  // 4. Normal – Satzstücke ("und morgen?") nicht im Lexikon raten, die versteht Claude mit dem Verlauf.
  return fertig(await askIntern({ ...opts, satzstueck: verstehen.istSatzstueck(text) }));
}

async function askIntern({ text, channel = "web", image, mode = "normal", targetLang, keepHistory = true, standort, karte = null, lageOffen = false, nurSchnell = false, verlaufLesen = false, satzstueck = false }) {
  // Gäste-Modus (v1.169.0): Besuch bekommt keinen privaten Gesprächsverlauf zu sehen, und nichts davon wird gespeichert.
  const gastModus = mode !== "translate" && gaeste.aktiv();
  if (gastModus) { keepHistory = false; verlaufLesen = false; }
  const history = keepHistory || verlaufLesen ? store.getHistory(channel) : [];

  const userContent = [];
  // v12.1.0: Neben Fotos auch PDFs (Rechnung, Vertrag, Brief) – Claude liest Text, Tabellen und Bilder darin selbst.
  const istPdf = image?.mediaType === "application/pdf";
  if (image) userContent.push(istPdf
    ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: image.data }, ...(image.name ? { title: String(image.name).slice(0, 120) } : {}) }
    : { type: "image", source: { type: "base64", media_type: image.mediaType, data: image.data } });
  userContent.push({ type: "text", text: text || (istPdf ? "Fass mir dieses Dokument kurz zusammen: Worum geht es, was ist wichtig, muss ich etwas tun (Frist, Betrag)?" : "Was siehst du auf diesem Bild?") });

  // Im Verlauf stehen nur reine Text-Paare. Innerhalb einer Anfrage bleibt alles vollständig.
  const messages = [...history, { role: "user", content: userContent }];
  const actions = [];
  let claudeGefragt = false; // fürs Logbuch: hat Claude geantwortet?
  // Auftrags-Kern: was wurde verlangt, und was ist wirklich passiert?
  const auftrag = mode !== "translate" && text ? auftragErkennen(text) : null;
  const protokoll = neuesProtokoll(auftrag);
  let kernAktiv = false; // erst ab dem Claude-Teil prüfen (Schnellbefehle melden selbst ehrlich)
  let nichtGeklappt = false; // Claude nicht erreichbar und auch offline keine Antwort

  // v10.0.0 Privatmodus an/aus/Stand – ganz vorne, ohne Claude.
  if (mode !== "translate" && !image && text) {
    const pm = privatmodus.quickCommand(text);
    if (pm) { actions.push(...pm.actions); return finish(pm.answer); }
  }
  // v11.3.0 Foto per Sprache: „mach ein Foto von mir und meiner Frau“ → Dashboard zählt runter, knipst, speichert im Archiv.
  if (mode !== "translate" && !image && text) {
    const ft = fotoQuick(text, channel);
    if (ft) { actions.push(...ft.actions); return finish(ft.answer); }
  }
  // v13.10.0 Ideen-Tresor Brief-Scanner: Foto + „Scan den Brief“ → Frist, Betrag, Archiv, Erinnerung.
  if (mode !== "translate" && image && text && !gastModus) {
    try {
      const bs = await ideenBild(text, image);
      if (bs) { claudeGefragt = true; actions.push(...bs.actions); return finish(bs.answer); }
    } catch (err) {
      console.error("Brief-Scanner:", err.message);
    }
  }
  // v13.0.0 Higgsfield KI-Videos: „mach mit Higgsfield ein Video von …“ → Preis nennen + fragen; „ja“/„nein“ auf die Rückfrage.
  // Früh, damit das „ja“ nicht bei einem anderen Befehl landet (greift nur, solange eine Rückfrage offen ist).
  if (mode !== "translate" && !image && text && !gastModus) {
    try {
      const hf = await higgsfieldQuick(text);
      if (hf) { actions.push(...hf.actions); return finish(hf.answer); }
    } catch (err) {
      console.error("Higgsfield:", err.message);
    }
  }
  // v10.0.0 „Was weißt du über mich?“ → Fenster mit allem, was Friday gespeichert hat (nie im Gäste-Modus).
  if (mode !== "translate" && !image && text && !gastModus) {
    const um = ueberMichQuick(text);
    if (um) { actions.push(...um.actions); return finish(um.answer); }
  }
  // v10.0.0 Nacht-Check-Bericht, Gewohnheits-Vorschläge („übernimm das“), Uhr-Knöpfe – ohne Claude.
  if (mode !== "translate" && !image && text && !gastModus) {
    try {
      const x = nachtQuick(text) || gewohnheitQuick(text) || uhrKnopfQuick(text);
      if (x) { actions.push(...x.actions); return finish(x.answer); }
    } catch (err) {
      console.error("Erweiterungspaket:", err.message);
    }
  }

  // Gäste-Modus schalten/abblocken und eine laufende Vokabel-Abfrage (v1.169.0) – vor allem anderen,
  // damit eine Vokabel-Antwort wie „dog“ oder „danke“ nicht bei einem anderen Befehl landet.
  if (mode !== "translate" && !image && text) {
    try {
      const sf = sternFrueh(text);
      if (sf) { actions.push(...sf.actions); return finish(sf.answer); }
    } catch (err) {
      console.error("Stern-Ideen:", err.message);
    }
  }

  // Laufende Kennenlern-Runde (v1.171.0): jede Antwort gehört dorthin ("Pizza", "weiter", "Stopp").
  if (mode !== "translate" && !image && text && !gastModus) {
    try {
      const kf = kennenlernen.fruehBefehl(text);
      if (kf) { actions.push(...kf.actions); return finish(kf.answer); }
    } catch (err) {
      console.error("Kennenlernen:", err.message);
    }
  }

  // Windpark-Planer (v12.10.0, Kevins Video): „bau mir in Deutschland einen Windpark“ → freie Nordsee-Fläche, Vermessung,
  // Bohrungen, Aufstellung, Kosten – ohne Claude. Vor dem Geo-Bau und der Werkstatt (die „bau mir …“ sonst nehmen).
  // v17.5.0 Bauanleitung nur auf Nachfrage: „zeig mir, wie du so eine Windturbine gebaut hast“ / „wie wird so ein Brückenteil
  // aufgebaut“ → Aufbau zum zuletzt Gebauten. Vor dem Windpark/Windrad, sonst plant „Windturbine … zeig“ eine neue Anlage.
  if (mode !== "translate" && !image && text) {
    try {
      const ba = await bauanleitungQuick(text);
      if (ba) { actions.push(...ba.actions); return finish(ba.answer); }
    } catch (err) {
      console.error("Bauanleitung:", err.message);
    }
  }

  if (mode !== "translate" && !image && text) {
    try {
      const wp = await windparkQuick(text) || await windradQuick(text); // v13.0.0: „bau mir ein einzelnes Windrad“
      if (wp) { actions.push(...wp.actions); return finish(wp.answer); }
    } catch (err) {
      console.error("Windpark:", err.message);
    }
  }

  // Geo-Bau (v10.3.0): „bau mir hier eine Brücke“, „reiß das IKEA weg und bau hier ein Hochhaus mit 30 Etagen“ – an der Stelle,
  // auf die Kevin in der 3D-Karte schaut (karte = Kartenmitte aus dem Dashboard). Ohne Claude, mit echten offenen Geodaten.
  // Vor der 3D-Welt und weit vor der Werkstatt („bau mir eine Brücke“ ohne Ort/Karte bleibt bei der Werkstatt).
  if (mode !== "translate" && !image && text) {
    try {
      // v13.4.0: „Zeig mir das Bauvideo“ (Blender) / „mach ein Zeitraffer-Video vom Bau“ – ohne Karten-Bau nimmt die Werkstatt es
      const bv = bauvideoBefehl(normalize(text), { mitKarte: geobauFertig() });
      if (bv) { actions.push(...bv.actions); return finish(bv.answer); }
      const gb = await geobauQuick(text, { karte });
      if (gb) { actions.push(...gb.actions); return finish(gb.answer); }
    } catch (err) {
      console.error("Geo-Bau:", err.message);
    }
  }

  // Anlagen-Planer (Muster Windpark): Solarpark, Ladepark für E-Autos, Batteriespeicher – echte offene Daten, Flächensuche,
  // Varianten-Rechnung, Belastungstest, Kosten. Ohne Claude. Vor der 3D-Welt und der Werkstatt („bau mir …“).
  if (mode !== "translate" && !image && text) {
    try {
      const ap = await anlagenQuick(text, { karte });
      if (ap) { actions.push(...ap.actions); return finish(ap.answer); }
    } catch (err) {
      console.error("Anlagen-Planer:", err.message);
    }
  }

  // 3D-Welt mit Cesium (v7.2.0): „zeig mir Berlin in 3D“, „zeig mir das in 3D“, „öffne den 3D-Globus“, „3D-Welt aus“ – ohne Claude.
  // Steht vor dem Beamer (der „in 3D“ sonst als „groß an die Wand“ nimmt). Greift bei Orten nur mit Cesium-Schlüssel;
  // Werkstatt-Wünsche („einen Ferrari in 3D“) und „das in 3D“ ohne gezeigten Ort bleiben bei Werkstatt/Beamer.
  if (mode !== "translate" && !image && text) {
    try {
      const w3 = await welt3dQuick(text, { letzterOrt: beamerLetzterOrt, karteOffen: Boolean(karte), lageOffen, verlauf: () => store.getHistory(channel) });
      if (w3) { actions.push(...w3.actions); return finish(w3.answer); }
    } catch (err) {
      console.error("3D-Welt:", err.message);
    }
  }

  // Beamer-Modus (v6.9.0): „zeig mir Berlin an der Wand“, „Globus auf den Beamer“, „Beamer aus“, „Beamer kalibrieren“ – ohne Claude.
  // Greift nur, wenn Wand/Leinwand/Beamer/Projektor vorkommt; „zeig mir Berlin“ allein bleibt bei den anderen Modulen.
  if (mode !== "translate" && !image && text) {
    try {
      const bm = await beamerQuick(text, channel);
      if (bm) { actions.push(...bm.actions); return finish(bm.answer); }
    } catch (err) {
      console.error("Beamer:", err.message);
    }
  }

  // Dateisuche ohne Claude (v1.176.0): „such die Datei …“, „öffne die zweite“. Nie im Gäste-Modus (private Dateien).
  if (mode !== "translate" && !image && text && !gastModus) {
    try {
      const d = await dateiQuick(text);
      if (d) { actions.push(...d.actions); return finish(d.answer); }
    } catch (err) {
      console.error("Dateisuche:", err.message);
    }
  }

  // Weckruf-Befehle ("teste den Weckruf", "bitte nicht stören für 2 Stunden") – vor den Anrufen,
  // weil "ruf mich zum Test an" sonst als Anruf an einen Kontakt verstanden würde.
  if (mode !== "translate" && !image && text) {
    try {
      const w = await weckrufQuick(text);
      if (w) { actions.push(...w.actions); return finish(w.answer); }
    } catch (err) {
      console.error("Weckruf:", err.message);
    }
  }

  // Meine Konten (v1.163.0): "wie ist mein Kontostand?", "was habe ich diesen Monat ausgegeben?", "welche Abos habe ich?" –
  // ohne Claude, nur lesen. "Überweise 50 Euro …" wird hier freundlich abgelehnt (Friday bewegt kein Geld).
  if (mode !== "translate" && !image && text) {
    try {
      const k = kontenQuick(text);
      if (k) { actions.push(...k.actions); return finish(k.answer); }
    } catch (err) {
      console.error("Konten:", err.message);
    }
  }

  // Anrufe & Nachrichten ("ruf meine Frau an und sag ihr, dass …") – ohne Claude.
  // Ganz vorne, damit die Antwort auf "Was soll ich ihr sagen?" hier landet.
  if (mode !== "translate" && !image && text) {
    try {
      const a = await anrufQuick(text, channel);
      if (a) { actions.push(...a.actions); return finish(a.answer); }
    } catch (err) {
      console.error("Anrufe:", err.message);
    }
  }

  // Live-Sport (v1.150.0; vor der Spiele-Werkstatt, damit "Live-Spiel" hier landet)): "zeig mir das Live-Spiel",
  // "wie steht es bei Bayern?", "Bundesliga live" – Stand, Ereignisse, Analyse, wo es legal läuft.
  if (mode !== "translate" && !image && text) {
    try {
      const sp = await sportQuick(text);
      if (sp) { actions.push(...sp.actions); return finish(sp.answer); }
    } catch (err) {
      console.error("Live-Sport:", err.message);
    }
  }

  // v10.2.0 Auto-Erfinder ("erfind mir ein Auto", danach "bau ein Spiel dazu" / "dreh einen Kurzfilm dazu") –
  // vor Spiele-Werkstatt und Video-Studio, damit sich "dazu" auf das erfundene Auto bezieht.
  if (mode !== "translate" && !image && text) {
    try {
      const er = erfinderQuick(text, channel);
      if (er) { actions.push(...er.actions); return finish(er.answer); }
    } catch (err) {
      console.error("Auto-Erfinder:", err.message);
    }
  }

  // Spiele-Werkstatt ("bau mir ein Spiel", "öffne mein Snake-Spiel") – startet den Bau sofort,
  // das Dashboard zeigt live, wie Friday programmiert. Claude schreibt den Code im Hintergrund.
  if (mode !== "translate" && !image && text) {
    try {
      const sp = spielQuick(text, channel);
      if (sp) { actions.push(...sp.actions); return finish(sp.answer); }
    } catch (err) {
      console.error("Spiele-Werkstatt:", err.message);
    }
  }

  // Kurs-Fenster (v7.8.0): „zeig mir Gold“, „Kupferpreis“, „Gold“ (Antwort auf „Soll ich dir was zeigen?“) → Fenster mit
  // Verlauf, Preis, Schwankung. Rubin, Diamant, Lithium … → ehrliche Antwort, dass es keinen freien Live-Kurs gibt.
  if (mode !== "translate" && !image && text) {
    try {
      const kf = await kursQuick(text);
      if (kf) { actions.push(...kf.actions); return finish(kf.answer); }
    } catch (err) {
      console.error("Kurs-Fenster:", err.message);
    }
  }

  // Markt-Radar Plus (v1.150.0): "analysiere den DAX", "Prognose für Gold", "öffne die Markt-Wache".
  if (mode !== "translate" && !image && text) {
    try {
      const mp = await marktplusQuick(text);
      if (mp) { actions.push(...mp.actions); return finish(mp.answer); }
    } catch (err) {
      console.error("Markt-Radar Plus:", err.message);
    }
  }

  // Globus Plus (v8.10.0): „Wie weit ist es von Berlin nach Tokio?“, „Vergleich Deutschland mit Japan“, „Zeig mir die
  // Erdbeben der letzten 7 Tage im Zeitraffer“, „Stadtlichter aus“, „Bildschirmschoner an“ – ohne Claude. Vor dem Steckbrief und
  // der Überwachung (die „zeig mir die Erdbeben …“ sonst als Ebene nimmt) und vor den Routen (kurze Strecken lässt es dort).
  if (mode !== "translate" && !image && text) {
    try {
      const gp = await globusPlusQuick(text);
      if (gp) { actions.push(...gp.actions); return finish(gp.answer); }
    } catch (err) {
      console.error("Globus Plus:", err.message);
    }
  }

  // Welt-Steckbrief (v6.8.0): „Was ist das für ein See?“, „Wie tief ist der Bodensee?“, „Was macht die Firma Siemens?“,
  // v11.9.0 „Zeig mir die größten US-Militärbasen“ → Orte auf dem Globus markieren, hinfliegen, Info-Fenster je Ort.
  if (mode !== "translate" && !image && text) {
    try {
      const ol = await orteQuick(text);
      if (ol) { actions.push(...ol.actions); return finish(ol.answer); }
    } catch (err) {
      console.error("Orte-Liste:", err.message);
    }
  }

  // „Steckbrief Zugspitze“ – Wikidata/Wikipedia/OpenStreetMap ohne Claude. Vor der Überwachung, die sonst jede Antwort als Ort liest.
  if (mode !== "translate" && !image && text) {
    try {
      const sb = await steckbriefQuick(text);
      if (sb) { actions.push(...sb.actions); return finish(sb.answer); }
    } catch (err) {
      console.error("Steckbrief:", err.message);
    }
  }

  // Ein Globus für alles (v5.9.0): „starte Überwachung“ → „Was soll ich dir zeigen?“ → „Area 51“ (Satellitenbild mit
  // Aufnahmedatum, Vergleichsbild, Beschreibung), „zeig mir die Schiffe / Satelliten und die ISS / Erdbeben“ (nur diese Ebene)
  // und „zeig mir offizielle Dokumente“ (A4-Seiten mit markierter Stelle). Ohne Claude, alles im selben Globus.
  if (mode !== "translate" && !image && text) {
    try {
      const dk = await amtsdokQuick(text, channel);
      if (dk) { actions.push(...dk.actions); return finish(dk.answer); }
      const fk = await fokusQuick(text, channel);
      if (fk) { actions.push(...fk.actions); return finish(fk.answer); }
    } catch (err) {
      console.error("Globus-Fokus:", err.message);
    }
  }

  // Live-Kameras auf dem Globus (v5.3.0, aus Mira übernommen): "zeig mir die Live-Kameras", "Live-Kamera in Seattle",
  // "nächste Kamera", "Live-Kamera-Runde", "Live-Kameras aus". Vor der Kamera-Zentrale, die "Live-Kamera" (eigene) meint.
  // v18.7.0 Silvester-Modus: „zeig mir, wo gerade Neujahr ist“ → Globus + Live-Bilder von dort (vor den Live-Kameras).
  if (mode !== "translate" && !image && text) {
    const sv = silvesterQuick(text);
    if (sv) { actions.push(...sv.actions); return finish(sv.answer); }
  }
  // v19.0.0 Schwachstellen-Selbstcheck: „Friday, prüf dich auf Sicherheitslücken“ – nur Friday und der eigene Mac, nie fremde Ziele.
  if (mode !== "translate" && !image && text && !gastModus) {
    try {
      const sc = await selbstcheckQuick(text);
      if (sc) { actions.push(...(sc.actions || [])); return finish(sc.answer); }
    } catch (err) {
      console.error("Schwachstellen-Check:", err.message);
    }
  }
  if (mode !== "translate" && !image && text) {
    try {
      const lc = await livecamQuick(text, channel);
      if (lc) { actions.push(...lc.actions); return finish(lc.answer); }
    } catch (err) {
      console.error("Live-Kameras:", err.message);
    }
  }

  // Kamera-Zentrale & Werkstatt-Zentrale (v3.10.0): "öffne die Kamera-Zentrale", "öffne das Auto-Studio", "öffne Friday Vision".
  if (mode !== "translate" && !image && text) {
    try {
      const z = zentralenQuick(text, channel);
      if (z) { actions.push(...z.actions); return finish(z.answer); }
    } catch (err) {
      console.error("Zentralen:", err.message);
    }
  }

  // Modi (v2.8.0): "Friday, Architekt-Modus", "zeig mir die Modi", "Modus aus" – ohne Claude, öffnet den Modus im Dashboard.
  if (mode !== "translate" && !image && text) {
    try {
      const md = await modiQuick(text, channel);
      // v3.3.0: Antwort auf „Was soll ich bauen?“ läuft als „bau mir …“ weiter (Werkstatt/Haus übernehmen).
      if (md?.weiter) text = md.weiter;
      else if (md) { actions.push(...md.actions); return finish(md.answer); }
    } catch (err) {
      console.error("Modi:", err.message);
    }
  }

  // Notfallmodus, Autonomie und Modul-Zentrale ("Friday, Notfall!", "öffne Mission Control") – ohne Claude.
  // Danach eigene Module und Befehle der Zentrale (Formel-Labor, Prioritäten, Missionen …).
  if (mode !== "translate" && !image && text) {
    try {
      const k = kommandoQuick(text);
      if (k) { actions.push(...k.actions); return finish(k.answer); }
      const z = await zentraleQuick(text, channel);
      if (z) { actions.push(...z.actions); return finish(z.answer); }
    } catch (err) {
      console.error("Modul-Zentrale:", err.message);
    }
  }

  // Alexa-Befehle ("Alexa Licht an", "Alexa sag ...") gehen sofort und ohne Claude (klappt auch bei leerem Guthaben).
  // Steht vor dem Fernseher, damit "Alexa, mach Netflix an" bei Alexa landet.
  if (mode !== "translate" && !image && text) {
    try {
      const alexaAnswer = await alexaQuick(text);
      if (alexaAnswer) { actions.push("alexa"); return finish(alexaAnswer); }
    } catch (err) {
      console.error("Alexa-Schnellbefehl:", err.message);
    }
  }

  // Fernseher-Befehle gehen sofort und ohne Claude (klappt auch bei leerem Guthaben).
  if (mode !== "translate" && !image && text) {
    try {
      const tvAnswer = await tvQuick(text);
      if (tvAnswer) { actions.push("fernseher"); return finish(tvAnswer); }
    } catch (err) {
      console.error("Fernseher-Schnellbefehl:", err.message);
    }
  }

  // v18.8.0 Jahresrückblick, Fridays Tagebuch, Wochenplaner – ohne Claude. Vor dem Ideen-Tresor, weil dessen
  // Tagebuch sonst „Was steht in deinem Tagebuch?“ abfängt.
  if (mode !== "translate" && !image && text && !gastModus) {
    try {
      const rp = await rueckblickPlusQuick(text);
      if (rp) { actions.push(...rp.actions); return finish(rp.answer); }
    } catch (err) {
      console.error("Rückblick plus:", err.message);
    }
  }

  // v13.5.0 Ideen-Tresor: Regenradar, Wetterfühligkeit, Müllkalender, „Was hat offen?“, „Wann muss ich los?“ – ohne Claude.
  if (mode !== "translate" && !image && text && !gastModus) {
    try {
      const ib = await ideenQuick(text);
      if (ib) { actions.push(...ib.actions); return finish(ib.answer); }
    } catch (err) {
      console.error("Ideen-Tresor:", err.message);
    }
  }

  // Gedächtnis-Ebenen + Wissensnetz (v1.179.0): "merk dir für Projekt Garage: …", "merk dir für heute: …",
  // "neues Projekt Garage", "wie hängt Garage mit Auto zusammen?", "zeig mir das Wissensnetz" – ohne Claude.
  if (mode !== "translate" && !image && text && !gastModus) {
    try {
      const gq = gedaechtnis.quickCommand(text) || neuronenQuick(text) || await leitungQuick(text) || await weltIntelQuick(text) || await lebenQuick(text) || await umgebungQuick(text) || await hausIntelQuick(text) || await sicherheitQuick(text) || await arztQuick(text) || await vorausQuick(text) || await selbstlernenQuick(text) || await kontextQuick(text) || await entscheidenQuick(text) || await firmaQuick(text) || await laborQuick(text) || await forschungQuick(text) || await zwillingQuick(text) || await zuhauseQuick(text) || await tagesplanQuick(text);
      if (gq) { actions.push(...gq.actions); return finish(gq.answer); }
    } catch (err) {
      console.error("Gedächtnis-Ebenen:", err.message);
    }
  }

  // Gehirn-Cockpit (v1.178.0, Mark XII): "öffne das Cockpit", "welche KIs sind aktiv?", "frag den Schwarm: …",
  // "zeig mir die Warnungen", "starte die Funktionsprüfung" – ohne Claude (die Schwarm-Frage fragt die KIs selbst).
  if (mode !== "translate" && !image && text) {
    try {
      const ck = await cockpitQuick(text);
      if (ck) { actions.push(...ck.actions); if (ck.claude) claudeGefragt = true; return finish(ck.answer); }
    } catch (err) {
      console.error("Gehirn-Cockpit:", err.message);
    }
  }

  // Kontrollraum (v1.135.0): "öffne den Kontrollraum", "zeig mir deine Seele", "was hast du heute ausgegeben?" – ohne Claude.
  if (mode !== "translate" && !image && text) {
    try {
      const kr = kernQuick(text);
      if (kr) { actions.push(...kr.actions); return finish(kr.answer); }
    } catch (err) {
      console.error("Kontrollraum:", err.message);
    }
  }

  // Video-Studio (v1.132.0): "Friday, erstell mir ein 20-Sekunden-Video über Mallorca mit Musik" – startet sofort.
  // Das Drehbuch schreibt Claude, wenn Guthaben da ist, sonst Wikipedia/Vorlage. Musik komponiert Friday selbst.
  if (mode !== "translate" && !image && text) {
    try {
      const vs = studioQuick(text);
      if (vs) { actions.push(...vs.actions); return finish(vs.answer); }
    } catch (err) {
      console.error("Video-Studio:", err.message);
    }
  }

  // Kamera-Wache (v1.127.0): "Was passiert zu Hause?", "Wache an", "Ist jemand im Wohnzimmer?" – ohne Claude.
  // Vor dem Helfer-Paket und der Länder-Info, damit "was passiert in der Küche" kein Land wird.
  if (mode !== "translate" && !image && text) {
    try {
      const wa = await wacheQuick(text);
      if (wa) { actions.push(...wa.actions); return finish(wa.answer); }
    } catch (err) {
      console.error("Kamera-Wache:", err.message);
    }
  }

  // Friday lernt dich kennen (v1.171.0): "lern mich kennen", "wie gut kennst du mich?", "was ist mein Lieblingsessen?".
  if (mode !== "translate" && !image && text && !gastModus) {
    try {
      const kq = kennenlernen.quickCommand(text);
      if (kq) { actions.push(...kq.actions); return finish(kq.answer); }
    } catch (err) {
      console.error("Kennenlernen:", err.message);
    }
  }

  // Kevins Wunschliste (v1.160.0): Unwetter, Pakete, Nachrichten, Mediathek, Ollama, Fritz!Box, Geburtstage,
  // Familien-Pinnwand, Abend-Rückblick, "was weißt du über meine Gewohnheiten" – alles ohne Claude.
  // Vor dem OpenJarvis-Paket, damit "wann hat Mama Geburtstag" Fridays eigene Geburtstagsliste nimmt.
  if (mode !== "translate" && !image && text) {
    try {
      const wl = await wunschQuick(text);
      if (wl) { actions.push(...wl.actions); return finish(wl.answer); }
    } catch (err) {
      console.error("Wunschliste:", err.message);
    }
  }

  // OpenJarvis-Paket (v1.134.0): Freigabe-Glocke ("gib frei"), Dauer-Wächter ("beobachte …"),
  // Dokumenten-Wissen ("was steht in meinen Dokumenten über …"), Apple Notizen/Kontakte/Musik/Health – ohne Claude fürs Suchen.
  if (mode !== "translate" && !image && text) {
    try {
      const oj = await jarvisQuick(text);
      if (oj) { actions.push(...oj.actions); if (oj.claude) claudeGefragt = true; return finish(oj.answer); }
    } catch (err) {
      console.error("OpenJarvis-Paket:", err.message);
    }
  }

  // Helfer-Paket (v1.106.0): Kühlschrank, Kaufberater, Advocatus Diaboli, Stimmungs-Sound, Ideen-Schmiede – ohne Claude.
  if (mode !== "translate" && !image && text) {
    try {
      const hf = await helferQuick(text);
      if (hf) { actions.push(...hf.actions); return finish(hf.answer); }
    } catch (err) {
      console.error("Helfer-Paket:", err.message);
    }
  }

  // Zerlege-Labor (v1.143.0): "zerleg mir einen V8",
  // "nimm den Motor aus dem Auto raus" – ohne Claude. Vor der Werkstatt, damit "zerleg" nicht als Bauwunsch landet.
  if (mode !== "translate" && !image && text) {
    try {
      const z = zerlegeQuick(text);
      if (z) { actions.push(...z.actions); return finish(z.answer); }
    } catch (err) {
      console.error("Zerlege-Labor:", err.message);
    }
  }

  // Werkstatt: Wohnhäuser ("bau mir ein Mehrfamilienhaus") entwirft Friday selbst – ohne Claude.
  if (mode !== "translate" && !image && text) {
    try {
      const e3 = await engine3dQuick(text, letzterBau);
      if (e3) { actions.push(...e3.actions); return finish(e3.answer); }
    } catch (err) {
      console.error("3D-Engine:", err.message);
    }
    try {
      const h = hausQuick(text);
      if (h) { actions.push(...h.actions); return finish(h.answer); }
    } catch (err) {
      console.error("Haus-Werkstatt:", err.message);
    }
  }

  // Weltgeschehen als Gespräch ("zeig mir das Weltgeschehen" → "Welches Land?" → Lage + Nachrichten)
  // und Vollbild. Steht vor der Länder-Info, damit die Antwort auf "Welches Land?" hier landet.
  if (mode !== "translate" && !image && text) {
    try {
      const v = vollbildQuick(text);
      if (v) { actions.push(...v.actions); return finish(v.answer); }
      const tq = tourQuick(text, channel);
      if (tq) { actions.push(...tq.actions); return finish(tq.answer); }
      const sq = await satQuick(text).catch((err) => { console.error("Satelliten:", err.message); return null; });
      if (sq) { actions.push(...sq.actions); return finish(sq.answer); }
      const kq = klimaQuick(text);
      if (kq) { actions.push(...kq.actions); return finish(kq.answer); }
      const schq = schiffQuick(text);
      if (schq) { actions.push(...schq.actions); return finish(schq.answer); }
      const fq = await flugQuick(text).catch((err) => { console.error("Flugzeuge:", err.message); return null; });
      if (fq) { actions.push(...fq.actions); return finish(fq.answer); }
      const w = await weltQuick(text, channel);
      if (w) { actions.push(...w.actions); return finish(w.answer); }
    } catch (err) {
      console.error("Weltgeschehen:", err.message);
    }
  }

  // Tool-Ökosystem ("zeig mir alle Werkzeuge") – ohne Claude.
  if (mode !== "translate" && !image && text) {
    try {
      const oe = oekosystem.quickCommand(text);
      if (oe) { actions.push(...oe.actions); return finish(oe.answer); }
    } catch (err) {
      console.error("Ökosystem:", err.message);
    }
  }

  // Fridays Datenbank ("durchsuche die Datenbank nach …", "notiere in die Datenbank: …") – ohne Claude.
  if (mode !== "translate" && !image && text) {
    try {
      const db = datenbankQuick(text);
      if (db) { actions.push(...db.actions); return finish(db.answer); }
    } catch (err) {
      console.error("Datenbank:", err.message);
    }
  }

  // Agenten-Einsatz ("schick den Pollen-Agenten los", "Team-Lagebericht") – ohne Claude, mit echten Daten.
  if (mode !== "translate" && !image && text) {
    try {
      const wwq = wachstumQuick(text); // v5.7.0 Wissens-Wachstum
      if (wwq) { actions.push(...wwq.actions); return finish(wwq.answer); }
      const wq = wissensAgentQuick(text);
      if (wq) { actions.push(...wq.actions); return finish(wq.answer); }
      const sq = await schoepferQuick(text);
      if (sq) { actions.push(...sq.actions); return finish(sq.answer); }
      const ae = agentEinsatzQuick(text);
      if (ae) {
        const id = ae.team ? "team" : ae.id;
        const b = await agentLosschicken(id, ae.eingabe || "", channel);
        actions.push(`buero:${id === "team" ? "friday" : id}`);
        return finish(`${b.text}${b.pruefung?.status === "fehler" ? ` Der Kontroll-Agent hat das nicht abgenommen: ${b.pruefung.gruende.join("; ")}.` : ""}`);
      }
    } catch (err) {
      console.error("Agenten-Einsatz:", err.message);
    }
  }

  // Logbuch ("öffne das Logbuch", "was hast du heute gemacht?") – ohne Claude.
  if (mode !== "translate" && !image && text) {
    try {
      const lb = logbuch.quickCommand(text);
      if (lb) { actions.push(...lb.actions); return finish(lb.answer); }
    } catch (err) {
      console.error("Logbuch:", err.message);
    }
  }

  // v5.4.0 Speicher-Pflege ("Friday, räum auf", "wie viel Speicher brauchst du") – ohne Claude.
  if (mode !== "translate" && !image && text) {
    try {
      const sp = speicherQuick(text);
      if (sp) { const r = await sp; actions.push(...r.actions); return finish(r.answer); }
    } catch (err) {
      console.error("Speicher:", err.message);
    }
  }

  // Gehirn ("zeig mir dein Gehirn", "öffne den KI-Kern") – ohne Claude, mit echten Zahlen.
  if (mode !== "translate" && !image && text) {
    try {
      const g = gehirnQuick(text, { agentOnline: isAgentOnline() });
      if (g) { actions.push(...g.actions); return finish(g.answer); }
    } catch (err) {
      console.error("Gehirn:", err.message);
    }
  }

  // Archiv ("öffne das Archiv", "zeig mir meine Fotos") – ohne Claude. Vor der Länder-Info.
  if (mode !== "translate" && !image && text) {
    try {
      const a = archivQuick(text);
      const tb = await tradenBericht(text, revxMarktBericht); // v6.4.0: "wie läuft das Traden?"
      if (tb) { actions.push(...tb.actions); return finish(tb.answer); }
      const tq = tradenQuick(text);
      if (tq) { actions.push(...tq.actions); return finish(tq.answer); }
      if (a) { actions.push(...a.actions); return finish(a.answer); }
      const pq = profilQuick(text);
      if (pq) { actions.push(...pq.actions); return finish(pq.answer); }
    } catch (err) {
      console.error("Archiv:", err.message);
    }
  }

  // App-Zentrale (v1.139.0): "öffne Ring", "starte Kurzbefehl …",
  // "was gibt's neues auf GitHub?", "bezahl mit PayPal" (nie selbst!) – ohne Claude. Nach dem Fernseher (TV-Befehle gehen vor).
  if (mode !== "translate" && !image && text) {
    try {
      const ap = await appsQuick(text);
      if (ap) { actions.push(...ap.actions); return finish(ap.answer); }
    } catch (err) {
      console.error("App-Zentrale:", err.message);
    }
  }

  // Standort ("wo bin ich?", "Standort aus", "vergiss meinen Standort") – ohne Claude.
  if (mode !== "translate" && !image && text) {
    const sq = standortQuick(text);
    if (sq) { actions.push(...sq.actions); return finish(sq.answer); }
  }

  // Routen & Verbindungen ("wie lange brauche ich nach Hamburg?", "nächster Zug nach Köln") – ohne Claude.
  // Vor der Länder-Info, damit "zeig mir den Weg nach Paris" hier landet.
  if (mode !== "translate" && !image && text) {
    try {
      const r = await routenQuick(text, { standort });
      if (r) { actions.push(...r.actions); return finish(r.answer); }
    } catch (err) {
      console.error("Routen:", err.message);
    }
  }

  // Länder-Info ("zeig mir USA", "erzähl mir was über Japan"): Fenster + Vorlesen – ohne Claude.
  if (mode !== "translate" && !image && text) {
    try {
      const l = await landQuick(text);
      if (l) { actions.push(...l.actions); return finish(l.answer); }
    } catch (err) {
      console.error("Länder-Info:", err.message);
    }
  }

  // Verbindungen (Kalender, Spotify, Hue, Home Assistant, Todoist, Notion, Stimme) – ebenfalls ohne Claude.
  if (mode !== "translate" && !image && text) {
    try {
      const d = await dienstQuick(text);
      if (d) { actions.push(...d.actions); return finish(d.answer); }
    } catch (err) {
      console.error("Verbindungs-Schnellbefehl:", err.message);
    }
  }

  // Öffentliche Daten (v1.167.0): NINA, Pegel, Autobahn, Rückrufe, Strom, Ferien, Jobs, NASA, Wikipedia, Eurostat, EZB … – ohne Claude.
  if (mode !== "translate" && !image && text) {
    try {
      const od = await datenQuick(text);
      if (od) { actions.push(...od.actions); return finish(od.answer); }
    } catch (err) {
      console.error("Öffentliche Daten:", err.message);
    }
  }

  // Werkzeugkasten (v1.161.0): 100 Rechner & Helfer ohne Claude ("19 Prozent von 250", "QR-Code für …", "Brückentage 2027").
  if (mode !== "translate" && !image && text) {
    try {
      const wk = await werkzeugQuick(text);
      if (wk) { actions.push(...wk.actions); return finish(wk.answer); }
    } catch (err) {
      console.error("Werkzeugkasten:", err.message);
    }
  }

  // Schnellhilfe (v3.0.0): Welt-Alarm, Sicherung, Update, Heimweg, Verabschiedung … ohne Claude.
  if (mode !== "translate" && !image && text) {
    try {
      const sh = await schnellhilfeQuick(text, channel);
      if (sh) { actions.push(...sh.actions); return finish(sh.answer); }
    } catch (err) {
      console.error("Schnellhilfe:", err.message);
    }
  }

  // Mac-Steuerung (v9.6.0): „öffne YouTube in Chrome“, „Fenster nach links“, „tippe: …“, „zeig mir meine Fotos vom Urlaub“,
  // „schließe Word“, „lies den markierten Text vor“ – ohne Claude. Spät, damit Fridays eigene Fenster vorgehen.
  if (mode !== "translate" && !image && text) {
    try {
      const mq = await macQuick(text);
      if (mq) { actions.push(...mq.actions); return finish(mq.answer); }
    } catch (err) {
      console.error("Mac-Steuerung:", err.message);
    }
  }

  // Offline-Gehirn: Uhrzeit, Wetter, Timer, Listen, Kurse, Nachrichten ... sofort und ohne Claude.
  if (mode !== "translate" && !image && text) {
    try {
      const off = await offlineAnswer(text);
      if (off) { actions.push(...off.actions); return finish(off.answer); }
    } catch (err) {
      console.error("Offline-Gehirn:", err.message);
    }
  }

  // Fridays Lexikon (v1.156.0, seit v1.170.0 rund 7.900 Einträge): Wissen ohne Claude und ohne Internet
  // ("Was ist ein ETF?", "Wer war Marie Curie?", "Hauptstadt von Bayern", "Was passierte 1989?").
  if (mode !== "translate" && !image && text && !satzstueck) {
    try {
      const lx = lexikonQuick(text);
      if (lx) { actions.push(...lx.actions); return finish(lx.answer); }
    } catch (err) {
      console.error("Lexikon:", err.message);
    }
  }

  // Kurs-Fenster, späte Runde (v7.8.0): „zeig mir Palantir“ – erst wenn kein Land/Ort/Lexikon passte, Yahoo-Suche.
  if (mode !== "translate" && !image && text && !satzstueck) {
    try {
      const ks = await kursSpaetQuick(text);
      if (ks) { actions.push(...ks.actions); return finish(ks.answer); }
    } catch (err) {
      console.error("Kurs-Fenster (spät):", err.message);
    }
  }

  // Nur Schnellbefehle gewünscht (Sprachverständnis probiert einen Satz aus): hier aufhören, nichts ist passiert.
  if (nurSchnell) return null;

  // Kosten-Deckel (v1.135.0): Grenze pro Stunde/Tag erreicht → nur Offline-Befehle, kein Claude.
  // v1.178.0: Ist ein kostenloses Gehirn (Ollama) eingerichtet, denkt Friday damit weiter statt nur offline.
  const deckel = kostenlosBereit() ? null : deckelSperre();
  if (deckel) {
    const v = tabellenVorlage();
    if (v) return finish(`${v} Claude ist gerade wegen des Kosten-Deckels aus, darum ist es eine Vorlage zum Ausfüllen.`);
    actions.push("kosten_deckel");
    return finish(deckel);
  }

  // Sparmodus bei knappem Guthaben: günstiges Modell, wenig Aufwand, keine Websuche.
  // Denk-Tempo "Automatisch" (KI-Modell-Routing): kurze Fragen → Haiku, schwere → Opus, sonst Sonnet.
  const tempoWahl = getSettings().tempo === "auto" ? tempoFuerFrage(text) : getSettings().tempo;
  const tempo = TEMPO[tempoWahl] || TEMPO.schnell;
  const gewuenscht = tempo.model || config.model;
  const model = brainModel(gewuenscht);
  const sparen = model === SPAR_MODELL && gewuenscht !== SPAR_MODELL;
  const ohneFallback = sparen || !tempo.fallback;
  const mitWebsuche = !sparen && tempo.websuche;
  let nachgehakt = 0;
  kernAktiv = true;
  setzeAuftrag(channel, "verstehen", 8, "Friday liest den Auftrag …");
  // Der System-Text bleibt für die ganze Anfrage gleich. Würde er sich zwischen zwei Runden ändern
  // (neue Minute, neue Notiz im Gedächtnis), lehnt Claude die Denk-Blöcke der vorigen Runde ab (Fehler 400).
  const system = [
    { type: "text", text: PERSONA, cache_control: { type: "ephemeral" } },
    // Im Gäste-Modus ohne Seele/Gedächtnis/Profil-Kontext: nur Uhrzeit, Stadt und die Gäste-Regel.
    ...(gastModus ? [
      { type: "text", text: `Aktuelle Zeit: ${new Date().toLocaleString("de-DE", { timeZone: config.timezone, dateStyle: "full", timeStyle: "short" })}. Stadt: ${config.city}.` },
      { type: "text", text: gaeste.SYSTEM_HINWEIS },
    ] : [
      { type: "text", text: seeleKontext() },
      { type: "text", text: contextBlock({ channel, mode, targetLang, frage: text }) },
    ]),
    ...(privatmodus.aktiv() ? [{ type: "text", text: privatmodus.SYSTEM_HINWEIS }] : []),
  ];
  let denkBloeckeEntfernt = false;
  const schleife = schleifenWaechter(channel); // Schleifen-Schutz (v1.135.0)
  const auftragId = `${channel}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  for (let round = 0; round < 8; round++) {
    const params = {
      model,
      max_tokens: sparen ? 4000 : 16000,
      ...(ohneFallback ? {} : { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" }),
      output_config: { effort: sparen ? "low" : tempo.effort },
      system,
      messages: mitCachePunkt(messages),
    };
    if (mode !== "translate") params.tools = mitWebsuche ? [...toolDefinitions, WEB_SEARCH] : [...toolDefinitions];
    if (gastModus && params.tools) params.tools = params.tools.filter((t) => !gaeste.PRIVATE_WERKZEUGE.test(t.name || ""));
    let response;
    try {
      // v10.0.0 Echtzeit: Claudes Text kommt Wort für Wort ins Dashboard (Live-Text), die Antwort selbst bleibt gleich.
      // Abschalten: Einstellung echtzeit=false oder FRIDAY_OHNE_STREAM=1 → wie vorher am Stück.
      if (getSettings().echtzeit !== false && process.env.FRIDAY_OHNE_STREAM !== "1") {
        const strom = ohneFallback ? client.messages.stream(params) : client.beta.messages.stream(params);
        strom.on("text", (_neu, bisher) => { try { liveText(channel, bisher); } catch { /* Anzeige egal */ } });
        response = await strom.finalMessage();
      } else {
        response = ohneFallback ? await client.messages.create(params) : await client.beta.messages.create(params);
      }
    } catch (err) {
      // Sicherheitsnetz: passt ein Denk-Block nicht mehr zum Gespräch, ohne Denk-Blöcke noch einmal fragen.
      if (!denkBloeckeEntfernt && istDenkBlockFehler(err)) {
        denkBloeckeEntfernt = true;
        ohneDenkBloecke(messages);
        round--;
        continue;
      }
      // Claude nicht erreichbar (Guthaben leer, falscher Schlüssel, kein Netz): Offline-Gehirn springt ein.
      const leer = isCreditError(err);
      if (leer) markEmpty();
      else console.error("Claude nicht erreichbar:", err.message);
      return notfall(leer);
    }
    recordUsage(response.model || model, response.usage, "chat");
    claudeGefragt = true;

    if (response.stop_reason === "refusal") {
      return finish("Dabei kann ich dir leider nicht helfen, Boss.");
    }

    messages.push({ role: "assistant", content: response.content });
    // v10.9.0: Was Claude im Netz gefunden hat, als Artikel-Fund zeigen.
    try { for (const id of fundAusWebsuche(response.content)) actions.push(`wikifund:${id}`); } catch { /* egal */ }

    if (response.stop_reason === "pause_turn") { setzeAuftrag(channel, "arbeiten", 40, "Friday sucht im Netz …"); continue; }

    const toolUses = response.content.filter((b) => b.type === "tool_use");
    if (response.stop_reason !== "tool_use" || toolUses.length === 0) {
      const answer = response.content
        .filter((b) => b.type === "text")
        .map((b) => b.text)
        .join("")
        .trim();
      // Auftrags-Kern: Nur angekündigt oder ein Fehler? Bis zu zweimal nachhaken, damit Friday es wirklich erledigt.
      if (mode !== "translate" && nachgehakt < (auftrag ? 2 : 1) && round < 6 && sollNachhaken(answer, auftrag, protokoll)) {
        nachgehakt++;
        setzeAuftrag(channel, "arbeiten", 35 + nachgehakt * 10, "Friday erledigt den Auftrag …");
        messages.push({ role: "user", content: [{ type: "text", text: nachhakText(auftrag, protokoll) }] });
        continue;
      }
      // Immer noch keine Tabelle? Dann baut Friday selbst eine passende Vorlage – statt nichts.
      const v = protokoll.status() === "nicht_erledigt" ? tabellenVorlage() : "";
      if (v) return finish(v);
      return finish(answer || (protokoll.status() === "ok" ? "Erledigt, Boss." : ""));
    }
    setzeAuftrag(channel, "arbeiten", Math.min(80, 30 + round * 15), `Friday ${werkzeugName(toolUses[0].name)} …`, toolUses.map((t) => t.name));

    // Alle Werkzeuge ausführen und die Ergebnisse gemeinsam zurückgeben.
    const results = await Promise.all(
      toolUses.map(async (tool) => {
        actions.push(tool.name === "mac" ? `mac:${tool.input?.action}` : tool.name);
        // v7.8.0: Fragt Claude einen Markt ab, zeigt das Kurs-Fenster ihn gleich mit Verlauf.
        if (tool.name === "markt_plus" && ["analyse", "prognose"].includes(tool.input?.action) && (tool.input?.symbol || tool.input?.name)) {
          actions.push(`kurs:${String(tool.input.symbol || tool.input.name).slice(0, 40)}${tool.input.action === "prognose" ? "|prognose" : ""}`);
        }
        try {
          const result = await runTool(tool.name, tool.input, { quelle: "claude", kanal: channel, auftrag: auftragId });
          protokoll.eintragen(tool.name, result);
          // v4.2.0 Ein Globus: Wetter-Antwort bekommt eine Aktion mit Ort + Koordinaten für die Globus-Karte.
          if (tool.name === "get_weather" && result && typeof result === "object" && !Array.isArray(result.content)
            && result.ort && Number.isFinite(result.breitengrad) && Number.isFinite(result.laengengrad)) {
            actions.push(`wetter_ort:${result.ort}|${result.breitengrad}|${result.laengengrad}`);
          }
          // v8.2.0: Webseiten gelesen/verglichen → Fenster mit der ganzen Liste.
          if ((tool.name === "webseiten_vergleichen" || tool.name === "webseite_lesen") && result?.id) actions.push(`webvergleich:${result.id}`);
          // v10.9.0: Bei Wikipedia nachgeschlagen → Fenster mit dem Fund (Titel, Bild, Text, Link).
          // v10.9.0: auch Nachrichten, eigene Unterlagen und Bilder werden Funde mit eigenem Fenster.
          const fundId = fundAusWerkzeug(tool.name, tool.input, result);
          if (fundId) actions.push(`wikifund:${fundId}`);
          // v11.9.0: Orte auf dem Globus + je Ort ein Info-Fenster. Die Aktionen braucht Claude nicht zu lesen.
          if (tool.name === "orte_zeigen" && Array.isArray(result?.aktionen)) { actions.push(...result.aktionen); delete result.aktionen; }
          // v11.3.0: Claude löst ein Foto aus → Dashboard zählt runter und knipst.
          if (tool.name === "foto_machen" && result?.aktion) actions.push(result.aktion);
          if (result && Array.isArray(result.content)) return { type: "tool_result", tool_use_id: tool.id, content: result.content };
          const isError = Boolean(result && result.error);
          return { type: "tool_result", tool_use_id: tool.id, content: JSON.stringify(result ?? {}), is_error: isError };
        } catch (err) {
          protokoll.eintragen(tool.name, { error: err.message });
          return { type: "tool_result", tool_use_id: tool.id, content: `Fehler: ${err.message}`, is_error: true };
        }
      }),
    );
    // Schleifen-Schutz: dreimal genau dasselbe → Hinweis, viermal → Abbruch.
    const sw = schleife.runde(toolUses);
    if (sw.art === "abbruch") { actions.push("schleife"); return finish(sw.text); }
    if (sw.art === "hinweis") results.push({ type: "text", text: sw.text });
    messages.push({ role: "user", content: results });
    setzeAuftrag(channel, "erstellen", Math.min(90, 55 + round * 12), "Friday fasst das Ergebnis zusammen …");
  }

  return finish("Das hat zu viele Schritte gebraucht, Boss. Versuch es bitte etwas einfacher.");

  // Excel-Tabelle ohne Claude: passende Vorlage als echte Datei. Gibt den Antwort-Satz zurück (oder "").
  function tabellenVorlage() {
    if (auftrag?.art !== "tabelle" || protokoll.erfuellt() || protokoll.wartet()) return "";
    const r = tabelleErstellen({ ...vorlageFuer(text), quelle: "vorlage" });
    protokoll.eintragen("tabelle_erstellen", r);
    if (r.error) return "";
    actions.push("tabelle_erstellen");
    return `Fertig, ${config.userName}. Die Excel-Tabelle „${r.titel}“ liegt im Archiv unter Tabellen${r.geoeffnet ? " und ist am Mac offen" : ""}. Spalten und Formeln sind schon drin, du musst nur noch ausfüllen.`;
  }

  async function notfall(leer) {
    const v = tabellenVorlage();
    if (v) return finish(v);
    if (mode !== "translate" && !image && text) {
      try {
        const off = await offlineAnswer(text, { notfall: true });
        if (off && off.answer !== notfallText()) { actions.push(...off.actions); return finish(off.answer); }
      } catch (err) {
        console.error("Offline-Gehirn (Notfall):", err.message);
      }
      // Claude nicht erreichbar: im Lexikon auch ungefähre Treffer suchen (nicht bei Satzstücken wie "und morgen?").
      if (!satzstueck) try {
        const lx = lexikonQuick(text, { locker: true });
        if (lx) { actions.push(...lx.actions); return finish(lx.answer); }
      } catch (err) {
        console.error("Lexikon (Notfall):", err.message);
      }
    }
    nichtGeklappt = true;
    if (leer) return finish(`Mir geht die Energie aus, ${config.userName}. Mein Guthaben ist leer. Lade es auf console.anthropic.com auf und sag mir dann im Energie-Fenster, wie viel. Bis dahin laufen meine Offline-Befehle – sag einfach: Was kannst du?`);
    return finish(notfallText());
  }

  function finish(answer) {
    // v6.3.0 Persönlichkeit: Stimmungs-Zeichen ([witzig], [lacht] …) herausnehmen, bevor irgendwer den Text liest.
    // Der Text MIT Zeichen geht als "sprechen" ans Dashboard (Tempo, Tonhöhe, Pausen, Lachen).
    const regie = zerlegeRegie(String(answer || ""));
    answer = regie.text;
    // Ehrlich bleiben: "erledigt" nur, wenn wirklich etwas geklappt hat.
    if (kernAktiv && mode !== "translate") answer = ehrlich(answer, auftrag, protokoll, config.userName);
    const st = kernAktiv ? protokoll.status() : "";
    auftragFertig(channel, !nichtGeklappt && st !== "fehler" && st !== "nicht_erledigt");
    try { liveEnde(channel); } catch { /* egal */ }
    if (keepHistory) {
      // Fürs Gespräch danach („und bis wann muss ich zahlen?“): Das PDF liegt im Dokumenten-Wissen (dokumente_suchen).
      const userText = istPdf ? `[PDF „${String(image.name || "Dokument").slice(0, 80)}“ – liegt in meinem Dokumenten-Wissen] ${text || ""}`.trim() : image ? `[Foto] ${text || ""}`.trim() : text;
      store.saveHistory(channel, [...history, { role: "user", content: userText }, { role: "assistant", content: answer }]);
    }
    // Hat "ehrlich" den Text umgeschrieben, passt der Sprechtext nicht mehr: dann nur die Grundstimmung behalten.
    const sprechen = answer === regie.text ? regie.sprech : "";
    return {
      answer, actions,
      ...(sprechen && sprechen !== answer ? { sprechen } : {}),
      ...(regie.stimmung ? { stimmung: regie.stimmung } : {}),
      ...(claudeGefragt ? { claude: true } : {}),
      ...(nichtGeklappt ? { fehler: true } : {}),
      ...(kernAktiv && (auftrag || protokoll.schritte.length) ? { erledigt: { status: st, auftrag: auftrag?.art || null, schritte: protokoll.schritte.slice(0, 12) } } : {}),
    };
  }
}

// Zwischenspeicher (Prompt-Cache) auch für das Gespräch: Bei Aufträgen mit mehreren Werkzeug-Runden muss Claude
// den bisherigen Verlauf nicht jedes Mal neu lesen – schneller und billiger. Ein wandernder Merker am letzten Block.
function mitCachePunkt(messages) {
  const out = messages.map((m) => (Array.isArray(m.content) ? { ...m, content: m.content.map(({ cache_control, ...b }) => b) } : m));
  const letzte = out[out.length - 1];
  if (letzte && Array.isArray(letzte.content) && letzte.content.length) {
    const i = letzte.content.length - 1;
    const b = letzte.content[i];
    if (b && ["text", "tool_result", "image"].includes(b.type)) letzte.content[i] = { ...b, cache_control: { type: "ephemeral" } };
  }
  return out;
}
