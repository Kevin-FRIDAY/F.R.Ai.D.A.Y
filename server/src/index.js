// F.R.Ai.D.A.Y Server - startet alles.
import { hochladen as dokwissenHochladen } from "./dokwissen.js";
import { gaeste } from "./sternideen.js";
import { holeJob as holeGeobau, videoSpeichern as geobauVideoSpeichern, gueltigePunkte } from "./geobau.js";
import { ortFinden as geobauOrt } from "./welt3d.js";
import { fotosFuer as autoFotos, bild as autoBild } from "./autofotos.js";
import { umrissLesen, umrissMessen } from "./autoumriss.js";
import { kiStatus, bestellen as kiBestellen, modellDatei as kiDatei } from "./autoki.js";
import { textur as texturFoto } from "./texturen.js";
import { getTiefenlage } from "./tiefenlage.js";
import * as dateisuche from "./dateisuche.js";
import http from "node:http";
import express from "express";
import { config, checkConfig, DASHBOARD_DIR} from "./config.js";
import { requireAuth, requireShortcutOrAuth, verifyToken, verifyPassword, createToken, loginAllowed, recordFailure, clearFailures } from "./auth.js";
import { ask } from "./brain.js";
import { attachAgentHub, isAgentOnline, getAgentInfo, sendToAgent } from "./agent-hub.js";
import { mailConfigured, getMailOverview, sortMail } from "./mail.js";
import { runSystemCheck } from "./syscheck.js";
import { systemLive } from "./systemlive.js";
import { gehirnStand } from "./gehirn.js";
import { getWeather, getProtocols, runTool } from "./tools.js";
import { agentsWithStatus, agentLosschicken } from "./agents.js";
import { getVideoJob, startVideoJob, openVideoDir } from "./videoteam.js";
import { getStudio, starteStudio, listeVideos, zeigeImFinder, posterPfad } from "./videostudio.js";
import { leseAnweisung } from "./regieplan.js";
import { komponiere, STIMMUNG_IDS } from "./musik.js";
import { getForecast } from "./markt.js";
import { planBuild, getLatestBuild, getBuildJob, blenderBild, blenderVideo, freecadZeichnung, blenderSchrittBild, startModell as startWerkstattModell, erfindungGlb, eigenesAutoGlb } from "./werkstatt.js";
import { listeWerkstattQuellen, sucheWerkstattQuellen } from "./werkstatt-quellen.js";
import * as engine3d from "./engine3d.js";
import { status as modelleStatus, modellDatei, sketchfabVerbinden, sketchfabTrennen, startmodelleLaden, autoModell } from "./modelle.js";
import { getEnergie, aufladen, einnahme } from "./energie.js";
import { getSettings, setSettings, markActive, getUiSettings, setUiSettings } from "./einstellungen.js";
import { listSites, buildSite, getSiteHtml, markSold, openSiteDir, startLive, getLiveJob, getLiveAktuell, liveFrei, baueVorlage, vorlagenOptionen, getSiteQualitaet } from "./webseiten.js";
import * as autoErfinder from "./autoerfinder.js";
import { anlagenRouten } from "./anlagenplaner.js";
import { spielZu as erfinderSpiel, filmZu as erfinderFilm } from "./erfinder-befehle.js";
import { listeSpiele, spielHtml, starteSpiel, jobStand, aktuellerJob, spielWegwerfen, claudeBereit, vorlagenListe, plusFrei } from "./spiele.js";
import { startScheduler, makeBriefing, getLatestBriefing } from "./scheduler.js";
import { weckrufStart } from "./weckruf.js";
import { helferRouten, helferStart } from "./helfer.js";
import { wunschRouten, wunschStart, widgetRoute } from "./wunschliste.js";
import { routen as kennenlernenRouten } from "./kennenlernen.js";
import { werkzeugRouten } from "./werkzeugkasten.js";
import { datenRouten } from "./oeffentlich.js";
import { wacheRouten, wacheStart } from "./wache.js";
import { kernRouten, kernStart } from "./kern.js";
import { startShips, getShips, shipsStatus, schiffeRouten } from "./ships.js";
import { getISS } from "./extras.js";
import * as alexa from "./alexa.js";
import * as fernseher from "./fernseher.js";
import { DIENSTE, alleStatus } from "./dienste.js";
import * as higgsfield from "./higgsfield.js";
import { callback as spotifyCallback } from "./spotify.js";
import { hueSprechenAn, sprechen as hueSprechen } from "./hue.js";
import { haBereit } from "./homeassistant.js";
import { startTelegram } from "./telegram.js";
import * as store from "./store.js";
import * as logbuch from "./logbuch.js";
import * as geraeteDiag from "./geraete-diag.js";
import * as datenbank from "./datenbank.js";
import { statistik as lexikonStatistik, zufallsFakt as lexikonFakt } from "./wissensbank.js";
const { alleEintraege } = datenbank;
import { alleDokumente, dokument, antwortenSpeichern } from "./dokumente.js";
import { tabellenPfad, amMacOeffnen } from "./tabellen.js";
import { auftragStand, liveRoute } from "./auftrag.js";
import { grossauftragRouten, grossauftragStart, erkenne as grossauftragErkennen, starte as grossauftragStarte, standFuerTask } from "./grossauftrag.js";
import { COUNTRIES, findCountry, getOverview, getQuakes, getEonet, getSatellites, getInfra, getMedia, getNewsImages, getCountryInfo, getCountryNews, REGIONS, ROUTES, HOTSPOTS, getRegionNews, getPlanes, startAutoScan, getSummary, friendlyError, getWorldVideos, getAlarm } from "./lagezentrum.js";
import { getLandInfo, findeLand } from "./laenderinfo.js";
import { plane, getOrte, setzeOrt, holeErgebnis, letzteRouteId } from "./routen.js";
import { RADTYPEN, radMerken } from "./routen-plus.js";
import * as googleOrte from "./google-orte.js";
import * as gesundheitEmpfang from "./gesundheit-empfang.js";
import { standortRouten, kurzbefehlRoute, merke as standortMerken, pruefe as standortPruefen, zahl as zahlMitKomma } from "./standort.js";
import { karteSchluessel as googleKartenSchluessel, karteAn as googleKarteAn } from "./googlemaps.js";
import { fuersDashboard as cesiumFuersDashboard } from "./cesium.js";

// Standort vom Gerät (nur wenn im Routen-Fenster erlaubt): { lat, lon }
function gueltigerStandort(s) {
  const lat = Number(s?.lat), lon = Number(s?.lon);
  return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : undefined;
}
import { localVersion, checkForUpdate, startUpdate, getUpdateStatus, updateProgress, runningVersion, githubTokenStatus, setGithubToken, forgetGithubToken } from "./updater.js";
import { archivUebersicht, speichereFoto, einsortieren, dateiPfad, fotoWegwerfen, oeffneOrdner, archivStart } from "./archiv.js";
import { zentraleRouten, zentraleStart } from "./zentrale.js";
import { verlaufSpeichern } from "./apple.js";
import { jarvisRouten, jarvisStart } from "./jarvis-paket.js";
import { lagebildRouten } from "./lagebild.js";
import { lageplusRouten, reisewarnungFuer, stabilitaetFuer } from "./lageplus.js";
import { satellitenRouten } from "./satelliten.js";
import { flugzeugeRouten } from "./flugzeuge.js";
import { welttourRouten } from "./welttour.js";
import { visionShowRouten } from "./vision-show.js"; // v14.9.0 Friday Vision Start-Show
import { livecamsRouten } from "./livecams.js";
import { silvesterRouten } from "./silvester.js";
import { dossierRouten, starteDossierWache } from "./dossier.js";
import { waybackRouten } from "./wayback.js";
import { amtsdokumenteRouten } from "./amtsdokumente.js";
import { globusFokusRouten } from "./globus-fokus.js";
import { steckbriefRouten } from "./steckbrief.js";
import { globusPlusRouten, landPuls } from "./globus-plus.js";
import { holePlan as windparkPlan, holeSuche as windparkSuche } from "./windpark.js";
import { holeWindrad, fuerPark as windradFuerPark } from "./windrad.js";
import { holeBauteil } from "./bauteil.js";
import { beamerRouten, beamerAnmeldeRoute } from "./beamer.js";
import { appsRouten } from "./appzentrale.js";
import { zerlegeRouten } from "./teilebank.js";
import { sportRouten } from "./sport.js";
import { profilRouten } from "./profil.js";
import { kontenRouten, kontenRueckrufRoute, kontenStart } from "./konten.js";
import { revolutXRouten } from "./revolut-x.js";
import { revolutXBotRouten, revxBotStartBeiNeustart, revxBotStatus, revxMarktBericht } from "./revolut-x-bot.js";
import { marktplusRouten, marktWacheStart } from "./marktplus.js";
import { kursfensterRouten } from "./kursfenster.js";
import { webvergleichRouten } from "./webvergleich.js";
import { wikifundeRouten } from "./wikifunde.js";
import { bearbeitungRouten } from "./bearbeitung.js";
import { tradingSuiteRouten } from "./trading-suite-api.js";
import { speicherStart, speicherBericht, aufraeumen as speicherAufraeumen } from "./speicher.js";
import * as produkt from "./produkt.js";
import { listBackups, createBackup, startRestore, getRestoreStatus, backupDir } from "./backup.js";
import { ereignisRouten } from "./ereignisbus.js";
import * as uhr from "./uhr.js";
import { privatRouten } from "./privatmodus.js"; // v10.0.0 Erweiterungspaket
import { lauschRouten } from "./lauschmodus.js"; // v18.9.0 Lauschmodus
import { ueberMichRouten } from "./ueber-mich.js";
import { nachtRouten, nachtStart } from "./nachtcheck.js";
import { gewohnheitsStart } from "./gewohnheits-vorschlaege.js";
import { cockpitRouten } from "./cockpit.js";
import { agentenleitungRouten } from "./agentenleitung.js";
import { weltRouten, weltStart } from "./weltintelligenz.js";
import { hausRouten, hausStart } from "./hausintelligenz.js";
import { lebenRouten, lebenStart } from "./lebensmanager.js";
import { umgebungRouten, umgebungStart } from "./umgebung.js";
import { sicherheitRouten, sicherheitStart, anmeldung as sicherheitAnmeldung } from "./sicherheit.js";
import { arztRouten, arztStart, messer as leistungsMesser } from "./systemarzt.js";
import { vorausRouten, vorausStart } from "./vorausschau.js";
import { ideenStart } from "./ideen-bau.js";
import { kontextRouten, kontextStart, lageErkennen } from "./kontext.js";
import { selbstlernenRouten, selbstlernenStart } from "./selbstlernen.js";
import { wissensagentenRouten, wissensagentenStart } from "./wissensagenten.js";
import { wachstumRouten, wachstumStart } from "./wissenswachstum.js";
import { schoepferRouten, schoepferStart } from "./schoepferagenten.js";
import { entscheidenRouten, entscheidenStart } from "./entscheiden.js";
import { taktikRouten } from "./taktik.js";
import { unternehmenRouten, unternehmenStart } from "./unternehmen.js";
import { entwicklungRouten, entwicklungStart } from "./entwicklung.js";
import { forschungRouten, forschungStart } from "./forschung.js";
import { zwillingRouten, zwillingStart } from "./zwilling.js";
import { zuhauseRouten, zuhauseStart } from "./zuhause.js";
import { tagesplanRouten, tagesplanStart } from "./tagesplan.js";
import { funktionstestStart } from "./funktionstest.js";
import { mark13Routen } from "./mark13.js";
import { faceIntelligenceRouten } from "./face-intelligence.js";
import { gesichtHaushaltRouten } from "./gesicht-haushalt.js";
import { stimmHaushaltRouten } from "./stimm-haushalt.js";
import { macOhrRouten, webBefehl as macOhrWebBefehl } from "./mac-ohr.js";
import { erweiterungsRouten } from "./erweiterungszentrum.js";

const missing = checkConfig();
if (missing.length) {
  console.error("Friday kann nicht starten. In der .env fehlt:\n - " + missing.join("\n - "));
  process.exit(1);
}

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", "loopback");
app.use(leistungsMesser); // Performance-Labor (v1.183.0): misst jede /api-Anfrage
app.use(express.json({ limit: "12mb" }));

app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  // v5.9.0: Keine eingebetteten Unterseiten mehr (Überwachungs-Zentrale, Geo-Karte, Gebiets-Wache, Dossier liegen in extras/ausgebaut).
  res.setHeader("X-Frame-Options", "DENY");
  // Nur die Herkunft (z. B. https://…ts.net) an fremde Seiten, nie Pfad oder Parameter.
  // YouTube verlangt diese Angabe für eingebettete Videos (sonst "Video kann nicht eingebettet werden").
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(self), microphone=(self), geolocation=()");
  next();
});

const asyncRoute = (fn) => (req, res) =>
  Promise.resolve(fn(req, res)).catch((err) => {
    console.error(`${req.method} ${req.path}:`, err.message);
    res.status(500).json({ error: "Da ist etwas schiefgelaufen." });
  });

// --- Anmeldung ---
app.post("/api/login", (req, res) => {
  const ip = req.ip;
  if (!loginAllowed(ip)) { sicherheitAnmeldung("gesperrt", req); return res.status(429).json({ error: "Zu viele Versuche. Warte 15 Minuten." }); }
  if (!verifyPassword(req.body?.password, config.passwordHash)) {
    recordFailure(ip);
    sicherheitAnmeldung("falsch", req);
    return res.status(401).json({ error: "Falsches Passwort" });
  }
  clearFailures(ip);
  sicherheitAnmeldung("ok", req);
  res.json({ token: createToken(), name: config.userName });
});

// Für Siri-Kurzbefehle, Apple Watch und CarPlay: antwortet mit reinem Text.
// v7.0.0 Apple Watch: mit "quelle": "uhr" redet man nur an der Uhr, alles Sichtbare erscheint am Handy/Mac.
app.post("/api/siri", requireShortcutOrAuth, asyncRoute(async (req, res) => {
  const text = String(req.body?.text || "").slice(0, 4000);
  const vonUhr = String(req.body?.quelle || req.query?.quelle || "").toLowerCase() === "uhr";
  // v7.5.0: An der Uhr heißt "nichts gesagt" = Gespräch zu Ende (kein Fragezeichen → Kurzbefehl hört auf).
  if (!text.trim()) return res.type("text/plain").send(vonUhr ? uhr.TSCHUESS : "Ich habe dich nicht verstanden, Boss.");
  if (!vonUhr) {
    const { answer } = await ask({ text, channel: "siri" });
    return res.type("text/plain").send(answer);
  }
  // v7.5.0: "Danke"/"Stopp" beendet das Gespräch (der Kurzbefehl hört auf, weil keine Frage kommt).
  if (uhr.istEnde(text)) return res.type("text/plain").send(uhr.TSCHUESS);
  // Leise-Modus: gewünscht ("leise, …") oder automatisch im Termin/Schlafmodus → Antwort mit 🔕 vorne,
  // der Kurzbefehl zeigt sie dann nur als Mitteilung (vibriert) statt sie vorzulesen.
  const l = uhr.leiseAusText(text);
  let leise = l.leise;
  if (!leise && !l.laut) {
    const lage = await Promise.race([lageErkennen().catch(() => null), new Promise((r) => setTimeout(() => r(null), 1500))]);
    leise = Boolean(uhr.leiseAusLage(lage));
  }
  const senden = (antwort) => res.type("text/plain").send(leise ? `${uhr.LEISE_ZEICHEN} ${antwort}` : antwort);
  // Standort von der Uhr (Felder lat/lon, deutsches Komma erlaubt): für Wetter "hier", Routen "nach Hause" …
  const st = standortPruefen(req.body?.lat, req.body?.lon);
  if (st) standortMerken({ ...st, quelle: "kurzbefehl", geraet: "Apple Watch" });
  const { ziel, text: auftrag } = uhr.zielAusText(l.text || text);
  if (!auftrag.trim()) return senden("Ja, Boss?");
  // Gesundheit ohne Claude (Werte vom Kurzbefehl "Friday Gesundheit")
  const gesund = uhr.gesundheitAntwort(auftrag);
  if (gesund) return senden(gesund);
  const bildschirm = uhr.hatBildschirm(ziel);
  // Mit offenem Friday denkt sie wie im Dashboard (Fenster, Globus …), sonst wie Siri (reiner Text).
  const ergebnis = await ask({ text: auftrag, channel: bildschirm ? "uhr" : "siri", ...(st ? { standort: st } : {}) });
  const geraete = uhr.verbundeneGeraete();
  const weg = await uhr.weitergeben({ frage: auftrag, res: ergebnis, ziel });
  const zeigt = uhr.zeigtWas(ergebnis);
  const sichtbar = bildschirm || weg.macGeoeffnet;
  senden(uhr.uhrAnsage(ergebnis.answer, { zeigt, bildschirm: sichtbar, ziel: weg.macGeoeffnet && !bildschirm ? "mac" : ziel, geraete }));
}));

// v18.10.0: Gesundheit vom iPhone. Versteht rohe Proben-Listen aus dem Kurzbefehl (Friday rechnet selbst)
// und das Format der App „Health Auto Export“. Antwort als Klartext-Satz, damit der Kurzbefehl ihn anzeigen kann.
app.post("/api/health", requireShortcutOrAuth, (req, res) => {
  const { quelle, tage } = gesundheitEmpfang.empfangAuswerten(req.body || {});
  const mitWerten = tage.filter((t) => Object.keys(t.werte).length);
  if (!mitWerten.length) {
    return res.status(400).json({ ok: false, antwort: "Friday hat keine Gesundheitswerte gefunden. Prüf die Feldnamen im Kurzbefehl (z. B. steps, sleepHours, restingHeartRate)." });
  }
  const felder = new Set();
  for (const { tag, werte } of mitWerten) {
    verlaufSpeichern(werte, tag || undefined, quelle === "Kurzbefehl" ? "kurzbefehl" : "auto-export");
    Object.keys(werte).forEach((k) => felder.add(k));
  }
  // „Letzte Werte“ für Uhr/Briefing: mit dem alten Stand zusammenführen, damit fehlende Felder nicht verschwinden.
  const heute = mitWerten.at(-1).werte;
  const alt = store.getHealth() || {};
  const tagVon = (iso) => (iso ? new Date(iso).toLocaleDateString("sv-SE", { timeZone: config.timezone }) : "");
  const gleicherTag = alt.received && tagVon(alt.received) === tagVon(new Date().toISOString());
  store.saveHealth(gleicherTag ? { ...alt, ...heute } : heute);
  const stand = gesundheitEmpfang.empfangMerken({ quelle, felder: [...felder], tage: mitWerten.length });
  const n = felder.size;
  res.json({ ok: true, quelle, felder: [...felder], tage: mitWerten.length, anzahl: stand.anzahl, antwort: `Friday hat ${n} ${n === 1 ? "Wert" : "Werte"}${mitWerten.length > 1 ? ` für ${mitWerten.length} Tage` : ""} bekommen.` });
});
app.get("/api/health/stand", requireAuth, (req, res) => {
  // Die Tailscale-Adresse merken, sobald Friday einmal darüber geöffnet wurde (dann kennt sie auch der Mac).
  const host = String(req.headers.host || "").toLowerCase();
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)*\.ts\.net$/.test(host)) store.save("iphone-adresse", `https://${host}`);
  res.json({ empfang: gesundheitEmpfang.empfangStand(), letzte: store.getHealth(), adresse: store.load("iphone-adresse", null) });
});

// iPhone-Kurzbefehl "Friday Standort" (Automation): schickt den Standort auch, wenn Friday zu ist.
kurzbefehlRoute(app, requireShortcutOrAuth);
// iPhone-Widget (Scriptable, v1.160.0): lädt mit dem Kurzbefehl-Schlüssel.
widgetRoute(app, requireShortcutOrAuth);
// v10.0.0 Watch-Knöpfe: Liste für den Kurzbefehl „Friday Knöpfe“ (Kurzbefehl-Schlüssel reicht).
uhr.knoepfeRoute(app, requireShortcutOrAuth);

// Spotify schickt den Browser nach der Anmeldung hierher zurück. Öffentlich, aber nur mit dem einmaligen "state" gültig.
app.get("/api/spotify/callback", asyncRoute(async (req, res) => {
  const q = req.query || {};
  const r = await spotifyCallback({ code: typeof q.code === "string" ? q.code : "", state: typeof q.state === "string" ? q.state : "", error: typeof q.error === "string" ? q.error : "" });
  const titel = r.ok ? "Spotify ist verbunden" : "Das hat nicht geklappt";
  const text = r.ok ? "Du kannst dieses Fenster schließen. Sag einfach: „Friday, spiel meine Lieblingssongs.“" : r.error;
  const esc = (x) => String(x).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  res.status(r.ok ? 200 : 400).type("html").send(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(titel)}</title>
<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#050505;color:#f5e9dc;font-family:-apple-system,system-ui,sans-serif">
<div style="max-width:420px;padding:28px;border:1px solid rgba(255,138,30,.45);border-radius:18px;background:rgba(255,138,30,.06);box-shadow:0 0 40px rgba(255,138,30,.18);text-align:center">
<div style="font-size:42px">${r.ok ? "🎵" : "⚠️"}</div><h1 style="color:#ff8a1e;font-size:20px;letter-spacing:.08em">${esc(titel)}</h1><p style="line-height:1.5">${esc(text)}</p>
<p><a href="/" style="color:#ff8a1e">Zurück zu Friday</a></p></div></body>`);
}));

// v1.176.0: Gefundene Datei ansehen/laden. Der Link enthält ein einmaliges Ticket (10 Min., nur für genau diese Datei),
// das nur ein angemeldetes Dashboard über POST /api/find/:id/link bekommt.
app.get("/datei/:ticket/:name", asyncRoute(async (req, res) => dateisuche.ausliefern(req, res)));

// Alles ab hier braucht eine Anmeldung.
// Archiv-Dateien (Fotos, Videos, Webseiten) für <img>/<video>: Anmeldung per Kopfzeile, Cookie oder ?t=
app.get(/^\/api\/archiv\/datei\/(foto|video|webseite|spiel|gespraech)\/(.+)$/, (req, res) => {
  const kopf = (req.headers.authorization || "").replace(/^Bearer /, "");
  const cookie = (req.headers.cookie || "").match(/(?:^|;\s*)friday_session=([^;]+)/)?.[1];
  if (![kopf, cookie && decodeURIComponent(cookie), String(req.query.t || "")].some((t) => t && verifyToken(t))) return res.status(401).json({ error: "Nicht angemeldet" });
  let rel; try { rel = decodeURIComponent(req.params[1]); } catch { return res.status(400).end(); }
  const p = dateiPfad(req.params[0], rel);
  if (!p) return res.status(404).json({ error: "Nicht gefunden" });
  res.setHeader("Cache-Control", req.params[0] === "gespraech" ? "private, no-cache" : "private, max-age=86400");
  res.setHeader("X-Content-Type-Options", "nosniff");
  // Webseiten laufen abgeschottet, damit sie nicht an Fridays Anmeldung kommen.
  if (req.params[0] === "webseite" || req.params[0] === "spiel") res.setHeader("Content-Security-Policy", "sandbox allow-scripts allow-forms allow-popups allow-modals");
  res.type(p.mime);
  res.sendFile(p.voll, { dotfiles: "deny" });
});

// Vorschaubilder fertiger Studio-Videos für <img>/<video poster>: Anmeldung per Kopfzeile, Cookie oder ?t=
app.get("/api/studio/poster/:name", (req, res) => {
  const kopf = (req.headers.authorization || "").replace(/^Bearer /, "");
  const cookie = (req.headers.cookie || "").match(/(?:^|;\s*)friday_session=([^;]+)/)?.[1];
  if (![kopf, cookie && decodeURIComponent(cookie), String(req.query.t || "")].some((t) => t && verifyToken(t))) return res.status(401).json({ error: "Nicht angemeldet" });
  const f = posterPfad(req.params.name);
  if (!f) return res.status(404).end();
  res.setHeader("Cache-Control", "private, max-age=86400");
  res.type("image/jpeg").sendFile(f);
});

// Meine Konten: die Bank schickt den Browser nach der Anmeldung hierher zurück (nur mit einmaligem "state" gültig).
kontenRueckrufRoute(app, asyncRoute);

beamerAnmeldeRoute(app, createToken); // v6.10.0: Beamer-Seite, die Friday selbst öffnet, meldet sich mit Einmal-Code an
app.use("/api", requireAuth);
faceIntelligenceRouten(app);
// v4.0.0: Haushalts-Erkennung (nur angelernte Haushaltsmitglieder mit Zustimmung, Merkmale verschlüsselt, keine Bilder).
gesichtHaushaltRouten(app);
stimmHaushaltRouten(app);
macOhrRouten(app); // v18.3.0 Mac-Ohr ohne Browser
// v3.3.3 Geräte-Diagnose: Das iPhone schickt seine Diagnose-Schritte (Mikrofon, Weckwort, Fehler) hierher.
// Steht VOR dem Aktivitäts-Merker, damit es Auto-Updates nicht blockiert.
app.post("/api/diag/geraet", (req, res) => { geraeteDiag.speichern(req.body || {}, req.get("user-agent") || ""); res.json({ ok: true }); });
app.get("/api/diag/geraet", (req, res) => res.json({ eintraege: geraeteDiag.lesen(Number(req.query.n) || 300) }));
// Aktivität merken (für automatische Updates nur in ruhigen Momenten).
app.use("/api", (req, res, next) => { if (req.method !== "GET") markActive(); next(); });

// Logbuch: Knöpfe im Dashboard, die nicht schon an anderer Stelle festgehalten werden.
// Nur Pfad und wenige harmlose Felder – nie Schlüssel oder Passwörter.
const nr = (v) => (Number.isFinite(Number(v)) ? Number(v).toLocaleString("de-DE") : "");
const DASHBOARD_LOG = [
  ["POST", /^\/update$/, "update", () => "Update gestartet (von Hand)"],
  ["POST", /^\/backups$/, "sicherung", () => "Sicherung erstellt (von Hand)"],
  ["POST", /^\/backups\/([^/]+)\/restore$/, "sicherung", (q, m) => `Sicherung zurückgeholt: ${decodeURIComponent(m[1])}${q.body?.programm ? " (mit Programm)" : ""}`],
  ["POST", /^\/webseite\/live$/, "webseite", (q) => `Webseite live gebaut: ${String(q.body?.auftrag || "").slice(0, 120)}`],
  ["POST", /^\/webseite\/vorlage$/, "webseite", (q) => `Webseite als Profi-Vorlage gebaut: ${String(q.body?.auftrag || "").slice(0, 120)}`],
  ["POST", /^\/webseite$/, "webseite", (q) => `Webseite gebaut: ${String(q.body?.auftrag || "").slice(0, 120)}`],
  ["POST", /^\/webseite\/([^/]+)\/verkauft$/, "energie", (q) => `Webseite verkauft für ${nr(q.body?.betrag)} €`],
  ["POST", /^\/energie\/aufgeladen$/, "energie", (q) => `Guthaben aufgeladen: ${nr(q.body?.betrag)} $`],
  ["POST", /^\/energie\/einnahme$/, "energie", (q) => `Einnahme eingetragen: ${nr(q.body?.betrag)} € ${String(q.body?.wofuer || "").slice(0, 60)}`],
  ["POST", /^\/markt\/([^/]+)\/neu$/, "markt", (q, m) => `Prognose neu berechnet: ${m[1]}`],
  ["POST", /^\/marktplus\/wache\/markt$/, "markt", (q) => `Markt-Wache: ${String(q.body?.name || q.body?.symbol || "").slice(0, 60)} eingestellt`],
  ["POST", /^\/marktplus\/wache\/entfernen$/, "markt", () => "Markt-Wache: Markt entfernt"],
  ["POST", /^\/video-job$/, "video", (q) => `Videoschnitt gestartet${q.body?.look ? ` (Look ${String(q.body.look).slice(0, 20)})` : ""}`],
  ["POST", /^\/dienste\/([^/]+)\/vergessen$/, "verbindung", (q, m) => `Verbindung getrennt: ${m[1]}`],
  ["POST", /^\/dienste\/([^/]+)\/befehl$/, null, (q, m) => `${m[1]}: ${String(q.body?.action || "")} ${String(q.body?.value ?? "").slice(0, 60)}`],
  ["POST", /^\/fernseher\/koppeln$/, "tv", () => "Fernseher gekoppelt"],
  ["POST", /^\/fernseher\/vergessen$/, "tv", () => "Fernseher vergessen"],
  ["POST", /^\/alexa\/schluessel$/, "verbindung", () => "Alexa-Schlüssel gespeichert"],
  ["POST", /^\/alexa\/vergessen$/, "verbindung", () => "Alexa getrennt"],
  ["POST", /^\/update\/schluessel$/, "verbindung", () => "GitHub-Schlüssel gespeichert"],
  ["POST", /^\/update\/schluessel\/vergessen$/, "verbindung", () => "GitHub-Schlüssel entfernt"],
  ["POST", /^\/einstellungen$/, "system", (q) => `Einstellungen geändert: ${Object.keys(q.body || {}).slice(0, 6).join(", ")}`],
  ["POST", /^\/archiv\/wegwerfen$/, "archiv", () => "Foto in den Papierkorb gelegt"],
  ["POST", /^\/archiv\/einsortieren$/, "archiv", () => "Fotos aus Downloads einsortiert"],
  ["POST", /^\/history\/clear$/, "system", () => "Neues Gespräch begonnen"],
  ["POST", /^\/lage\/([^/]+)\/einschaetzung$/, "welt", (q, m) => `Lage-Einschätzung: ${decodeURIComponent(m[1])}`],
  ["DELETE", /^\/reminders\/([^/]+)$/, "erinnerung", () => "Erinnerung gelöscht"],
];
const DIENST_BEREICH = { openrouter: "system", anrufe: "anruf", kalender: "kalender", spotify: "musik", hue: "smarthome", homeassistant: "smarthome", todoist: "aufgabe", notion: "suche", stimme: "system", cesium: "welt", higgsfield: "video" };
app.use("/api", (req, res, next) => {
  if (req.method === "GET") return next();
  for (const [methode, muster, bereich, titel] of DASHBOARD_LOG) {
    if (req.method !== methode) continue;
    const m = req.path.match(muster);
    if (!m) continue;
    res.on("finish", () => {
      try {
        const ok = res.statusCode < 400;
        logbuch.eintragen({ bereich: bereich || DIENST_BEREICH[m[1]] || "verbindung", titel: titel(req, m), quelle: "dashboard", ok, ...(ok ? {} : { details: `Fehler ${res.statusCode}` }) });
      } catch { /* egal */ }
    });
    break;
  }
  next();
});

app.get("/api/shortcut-token", (req, res) => res.json({ token: config.shortcutToken }));

// v12.1.0: auch PDFs (bis ~8 MB, Grenze ist das 12-MB-JSON-Limit) – über denselben Weg wie Fotos.
const validImage = (img) =>
  img && typeof img.data === "string" && /^(image\/(jpeg|png|webp|gif)|application\/pdf)$/.test(img.mediaType)
    ? { data: img.data, mediaType: img.mediaType, ...(typeof img.name === "string" ? { name: img.name.slice(0, 140) } : {}) }
    : undefined;

app.post("/api/chat", asyncRoute(async (req, res) => {
  const { text = "", image, mode, targetLang, standort, karte, lage, traden, sprecher } = req.body || {};
  if (!text.trim() && !validImage(image)) return res.status(400).json({ error: "Keine Nachricht" });
  // v10.3.0 Geo-Bau: Mitte der offenen 3D-Karte („bau mir hier eine Brücke“)
  const kartenBlick = karte && Number.isFinite(+karte.lat) && Number.isFinite(+karte.lon) && Math.abs(+karte.lat) <= 85 && Math.abs(+karte.lon) <= 180 ? { lat: +karte.lat, lon: +karte.lon, hoehe: Number(karte.hoehe) || null, punkte: gueltigePunkte(karte.punkte) } : null;
  const st = gueltigerStandort(standort);
  if (st) standortMerken({ ...st, quelle: "app" });
  // v12.1.0: Ein geschicktes PDF kommt zusätzlich ins Dokumenten-Wissen (~/Friday-Wissen), damit spätere Fragen es finden.
  const bild = validImage(image);
  if (bild?.mediaType === "application/pdf" && !gaeste.aktiv()) {
    dokwissenHochladen({ name: /\.pdf$/i.test(bild.name || "") ? bild.name : `${bild.name || `Dokument ${new Date().toISOString().slice(0, 10)}`}.pdf`, data: bild.data })
      .catch((e) => console.error("PDF ins Dokumenten-Wissen:", e.message));
  }
  if (text.trim()) macOhrWebBefehl(text); // v18.3.0: das Mac-Ohr führt denselben Befehl nicht doppelt aus
  const result = await ask({
    text: String(text).slice(0, 4000),
    image: bild,
    mode: mode === "translate" ? "translate" : "normal",
    targetLang: typeof targetLang === "string" ? targetLang.slice(0, 40) : undefined,
    channel: "web",
    standort: st,
    karte: kartenBlick,
    sprecher: typeof sprecher === "string" ? sprecher.slice(0, 40) : undefined, // v17.0.0 Stimm-Erkennung (Kennung der Stimmprobe)
    tradenOffen: traden === true, // v17.10.0: Traden ist offen → „zeig mir was zum Markt“ = Markt-Show
    lageOffen: lage === true, // v14.1.0: Lagezentrum ist offen → „zeig mir in den USA den Canyon“ fliegt in echtem 3D hin
  });
  res.json(result);
}));

// v1.123.0: ElevenLabs ist entfernt. Friday spricht nur noch mit der Apple-Stimme des Geräts.
app.post("/api/tts", (req, res) => res.status(410).json({ error: "ElevenLabs ist entfernt, Friday nutzt die Gerätestimme." }));


app.get("/api/status", (req, res) => {
  res.json({
    name: config.userName,
    agent: { online: isAgentOnline(), ...getAgentInfo() },
    voice: false,
    voiceHinweis: null,
    hueSprechen: hueSprechenAn(),
    telegram: Boolean(config.telegramToken),
    push: Boolean(config.ntfyTopic),
    smartHome: haBereit(),
    schiffe: shipsStatus(),
    briefing: getLatestBriefing(),
    uptime: Math.round(process.uptime()),
    version: runningVersion(),
    update: (() => { const st = getUpdateStatus(); return st ? { state: st.state, time: st.time, auto: Boolean(st.auto), ziel: st.ziel || null } : null; })(),
    sicherung: (() => { const all = listBackups(); return { letzte: all[0]?.zeit || null, anzahl: all.length }; })(),
  });
});

// Live-Werte für die System-Zentrale (Prozessor, Speicher, Platte, Fridays Verbrauch)
app.get("/api/system/live", (req, res) => res.json(systemLive()));
// Fridays Gehirn (KI-Kern): echte Zahlen aus Logbuch, Gedächtnis, Archiv, Energie und Auftrag.
app.get("/api/gehirn", (req, res) => res.json(gehirnStand({ agentOnline: isAgentOnline(), version: runningVersion() })));

// --- Updates ---
app.get("/api/update", asyncRoute(async (req, res) => res.json({ ...(await checkForUpdate()), status: getUpdateStatus(), githubSchluessel: githubTokenStatus() })));
// GitHub-Schlüssel für ein privates Repo. Wird nie zurückgegeben, nur ob einer da ist.
app.post("/api/update/schluessel", asyncRoute(async (req, res) => { const r = await setGithubToken(req.body?.token); res.status(r.ok ? 200 : 400).json(r); }));
app.post("/api/update/schluessel/vergessen", (req, res) => res.json(forgetGithubToken()));
app.get("/api/update/fortschritt", (req, res) => res.json(updateProgress()));
app.post("/api/update", (req, res) => res.json(startUpdate()));

// --- Sicherungen ---
app.get("/api/backups", (req, res) => res.json({ ordner: backupDir(), sicherungen: listBackups(), status: getRestoreStatus() }));
app.post("/api/backups", asyncRoute(async (req, res) => {
  try {
    const b = await createBackup("manuell", { programm: true });
    res.json({ ok: true, sicherung: b });
  } catch (err) {
    res.status(500).json({ error: err.message || "Sicherung hat nicht geklappt." });
  }
}));
app.post("/api/backups/:name/restore", (req, res) => res.json(startRestore(req.params.name, { programm: req.body?.programm === true })));

// Mac und iPhone fragen alle paar Sekunden: ein Ergebnis für alle, höchstens alle 6 s neu messen.
let systemCache = null, systemZeit = 0, systemLaeuft = null;
app.get("/api/system", asyncRoute(async (req, res) => {
  if (!isAgentOnline()) return res.json({ online: false });
  if (systemCache && Date.now() - systemZeit < 6000) return res.json(systemCache);
  if (!systemLaeuft) {
    systemLaeuft = sendToAgent("system_info", {}, 12000)
      .then((r) => {
        if (!r || r.ok === false) return { online: false };
        const { ok, ...info } = r;
        systemCache = { online: true, ...info };
        systemZeit = Date.now();
        return systemCache;
      })
      .catch(() => ({ online: false }))
      .finally(() => { systemLaeuft = null; });
  }
  res.json(await systemLaeuft);
}));
app.get("/api/weather", asyncRoute(async (req, res) => res.json(await getWeather())));
// --- Organizer: Aufgaben + Einkaufsliste ---
app.get("/api/activity", (req, res) => res.json(store.getActivity()));

// ---------- Friday-Datenbank (Fenster "Wissen"): alles, was gesprochen und gemacht wurde ----------
store.archivStarten();
// Dokumente und Fragebögen, die Friday erstellt hat.
app.get("/api/dokumente", (req, res) => res.json(alleDokumente().slice().reverse().map(({ inhalt, fragen, blaetter, ...d }) => ({ ...d, fragen: fragen?.length, beantwortet: fragen?.filter((f) => f.antwort.trim()).length }))));
app.get("/api/dokumente/:id", (req, res) => { const d = dokument(req.params.id); return d ? res.json(d) : res.status(404).json({ error: "Nicht gefunden" }); });
app.post("/api/dokumente/:id/antworten", (req, res) => {
  const r = antwortenSpeichern(req.params.id, Array.isArray(req.body?.antworten) ? req.body.antworten : [], Boolean(req.body?.fertig));
  return r.error ? res.status(404).json(r) : res.json(r);
});
// Excel-Tabellen (v1.161.0): herunterladen und am Mac öffnen.
app.get("/api/tabellen/:id/datei", (req, res) => {
  const p = tabellenPfad(req.params.id);
  if (!p) return res.status(404).json({ error: "Die Datei gibt es nicht mehr." });
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.download(p.voll, p.name, { dotfiles: "deny" });
});
app.post("/api/tabellen/:id/oeffnen", (req, res) => {
  const p = tabellenPfad(req.params.id);
  if (!p) return res.status(404).json({ error: "Die Datei gibt es nicht mehr." });
  return amMacOeffnen(p.voll) ? res.json({ ok: true }) : res.status(400).json({ error: "Öffnen geht nur, wenn Friday auf dem Mac läuft." });
});
// Wie weit Friday mit dem aktuellen Auftrag ist (Arbeits-Balken).
liveRoute(app); // v10.0.0 Echtzeit-Antworten (Live-Text)
app.get("/api/auftrag/fortschritt", (req, res) => res.json(auftragStand(String(req.query.kanal || "web")) || {}));

app.get("/api/wissen/datenbank", (req, res) => {
  const alle = alleEintraege();
  const typ = String(req.query.typ || "");
  const q = String(req.query.q || "").trim().toLowerCase();
  const vor = String(req.query.vor || "");
  const limit = Math.min(300, Math.max(10, Number(req.query.limit) || 120));
  const stats = { gesamt: alle.length, seit: alle.length ? alle[alle.length - 1].at : null };
  for (const e of alle) stats[e.typ] = (stats[e.typ] || 0) + 1;
  let liste = alle;
  if (typ) liste = liste.filter((e) => e.typ === typ);
  if (q) liste = datenbank.filtern(liste, { q });
  const treffer = liste.length;
  if (vor) liste = liste.filter((e) => e.at < vor);
  res.json({ stats, treffer, eintraege: liste.slice(0, limit), mehr: liste.length > limit });
});
app.get("/api/wissen/export", (req, res) => {
  const tag = new Date().toISOString().slice(0, 10);
  if (req.query.format === "csv") {
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="friday-datenbank-${tag}.csv"`);
    return res.send(datenbank.alsCsv(datenbank.filtern(alleEintraege(), { typ: String(req.query.typ || ""), q: String(req.query.q || "") })));
  }
  res.setHeader("Content-Disposition", `attachment; filename="friday-datenbank-${tag}.json"`);
  res.json({ exportiert: new Date().toISOString(), eintraege: alleEintraege() });
});
// v1.130.0: Übersicht im Gehirn-Stil (Speicher-Karte, 30 Tage, Themen, Rückblick) + eigene Notizen.
app.get("/api/wissen/uebersicht", (req, res) => res.json(datenbank.uebersicht()));
// v1.156.0: Fridays Lexikon (eingebautes Wissen ohne Internet): Suche, Bereich, Seiten.
app.get("/api/wissen/lexikon", (req, res) => {
  const limit = Math.min(200, Math.max(5, Number(req.query.limit) || 60));
  const offset = Math.max(0, Number(req.query.offset) || 0);
  const r = datenbank.lexikonListe({ q: String(req.query.q || "").slice(0, 120), kat: String(req.query.kat || "").slice(0, 40), limit, offset });
  res.json({ ...r, ...lexikonStatistik() });
});
app.get("/api/wissen/lexikon/zufall", (req, res) => res.json({ fakt: lexikonFakt() }));
app.post("/api/wissen/notiz", (req, res) => { try { res.json(datenbank.notizSpeichern(req.body || {})); } catch (err) { res.status(400).json({ error: err.message }); } });
app.delete("/api/wissen/notiz/:id", (req, res) => res.json({ ok: datenbank.notizLoeschen(req.params.id) }));
app.get("/api/systemcheck", asyncRoute(async (req, res) => res.json(await runSystemCheck())));
app.get("/api/mail", asyncRoute(async (req, res) => res.json(await getMailOverview(req.query.force === "1"))));
app.post("/api/mail/sort", asyncRoute(async (req, res) => res.json(await sortMail())));
app.get("/api/tasks", (req, res) => res.json(store.getTasks().map((t) => { const ga = standFuerTask(t.id); return ga ? { ...t, grossauftrag: ga } : t; })));
app.post("/api/tasks", (req, res) => {
  const text = String(req.body?.text || "");
  const t = store.addTask(text);
  store.logActivity("aufgabe", `Aufgabe erstellt: ${t?.text || ""}`, { logbuch: false });
  // v1.177.0: Auftrag mit mehreren Teilen ("Drehbuch, Film, Webseite, Auto") → Friday erledigt ihn selbst.
  if (t && grossauftragErkennen(text)) {
    const r = grossauftragStarte(text, { quelle: "organizer", taskId: t.id });
    if (r.ok) return res.json({ ...t, grossauftrag: standFuerTask(t.id) });
  }
  res.json(t);
});
app.patch("/api/tasks/:id", (req, res) => { const t = store.toggleTask(req.params.id) || {}; if (t.done) store.logActivity("aufgabe", `Aufgabe erledigt: ${t.text || ""}`, { logbuch: false }); res.json(t); });
app.delete("/api/tasks/:id", (req, res) => res.json({ ok: store.deleteTask(req.params.id) }));
app.get("/api/shopping", (req, res) => res.json(store.getShopping()));
app.post("/api/shopping", (req, res) => res.json(store.addShopping(String(req.body?.text || ""))));
app.patch("/api/shopping/:id", (req, res) => res.json(store.toggleShopping(req.params.id) || {}));
app.delete("/api/shopping/:id", (req, res) => res.json({ ok: store.deleteShopping(req.params.id) }));
app.get("/api/reminders", (req, res) => res.json(store.getReminders().filter((r) => !r.done)));
app.post("/api/reminders", (req, res) => {
  const text = String(req.body?.text || "").slice(0, 300);
  const due = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  res.json(store.addReminder(text, due));
});
app.delete("/api/reminders/:id", (req, res) => {
  const list = store.getReminders().filter((r) => r.id !== req.params.id);
  store.updateReminders(list); res.json({ ok: true });
});
// v1.176.0: Dateisuche – Treffer bekommen Nummern, Öffnen/Ansehen nur über diese Nummern (server/src/dateisuche.js).
app.get("/api/find", asyncRoute(async (req, res) => res.json(await dateisuche.sucheFuerDashboard(req.query.q))));
app.get("/api/find/letzte", (req, res) => res.json(dateisuche.letzteTreffer()));
app.post("/api/find/:id/oeffnen", asyncRoute(async (req, res) => { const r = await dateisuche.amMac(req.params.id, req.body?.art === "finder" ? "finder" : "oeffnen"); if (r.ok) store.logActivity("dateien", `Datei am Mac geöffnet: ${r.name}`, { logbuch: false }); res.status(r.ok ? 200 : r.status || 400).json(r); }));
app.post("/api/find/:id/link", (req, res) => { const r = dateisuche.link(req.params.id, Boolean(req.body?.laden)); res.status(r.ok ? 200 : r.status || 400).json(r); });
app.get("/api/memory", (req, res) => res.json(store.getMemories()));
app.post("/api/memory", (req, res) => {
  const text = String(req.body?.text || "").trim();
  if (!text) return res.status(400).json({ error: "Kein Text" });
  const m = store.addMemory(text);
  store.logActivity("gedaechtnis", `Gemerkt: ${text}`, { logbuch: false });
  return res.json(m);
});
app.delete("/api/memory/:id", (req, res) => res.json({ geloescht: store.forgetMemory(req.params.id) }));
app.post("/api/history/clear", (req, res) => {
  store.clearHistory("web");
  res.json({ ok: true });
});

// --- Lagezentrum ---
app.get("/api/lage", (req, res) => res.json(getOverview()));
app.get("/api/lage-brennpunkte", (req, res) => res.json({ regionen: REGIONS, routen: ROUTES, hotspots: HOTSPOTS }));
app.get("/api/lage-region/:id", asyncRoute(async (req, res) => {
  const region = REGIONS.find((r) => r.id === req.params.id);
  if (!region) return res.status(404).json({ error: "Region nicht gefunden" });
  res.json({ ...region, meldungen: await getRegionNews(region) });
}));
app.get("/api/lage-schiffe", asyncRoute(async (req, res) => {
  const st = shipsStatus();
  if (!st.aktiv) return res.json({ aktiv: false, schiffe: [] });
  let box;
  if (req.query.region) {
    const r = REGIONS.find((x) => x.id === req.query.region);
    if (!r) return res.status(404).json({ error: "Region nicht gefunden" });
    const d = 7; box = [r.lon - d, r.lat - d, r.lon + d, r.lat + d];
  } else if (req.query.near) {
    const [lon, lat] = String(req.query.near).split(",").map(Number);
    if (Number.isNaN(lon) || Number.isNaN(lat)) return res.status(400).json({ error: "near ungültig" });
    const d = 8; box = [lon - d, lat - d, lon + d, lat + d];
  } else {
    return res.status(400).json({ error: "region oder near nötig" });
  }
  res.json({ aktiv: true, verbunden: st.verbunden, schiffe: getShips(box[0], box[1], box[2], box[3]) });
}));
app.get("/api/lage-flug", asyncRoute(async (req, res) => {
  let lat, lon, dist = 180;
  if (req.query.region) {
    const r = REGIONS.find((x) => x.id === req.query.region);
    if (!r) return res.status(404).json({ error: "Region nicht gefunden" });
    lat = r.lat; lon = r.lon; dist = 230;
  } else if (req.query.near) {
    [lon, lat] = String(req.query.near).split(",").map(Number);
    if (Number.isNaN(lon) || Number.isNaN(lat)) return res.status(400).json({ error: "near ungültig" });
  } else return res.status(400).json({ error: "region oder near nötig" });
  res.json({ flugzeuge: await getPlanes(lat, lon, dist) });
}));
app.get("/api/lage-iss", asyncRoute(async (req, res) => {
  const i = await getISS();
  res.json({ lat: i.breitengrad, lon: i.laengengrad, hoehe_km: i.hoehe_km, tempo_kmh: i.geschwindigkeit_kmh, ueber: i.ueber });
}));
app.get("/api/lage-beben", asyncRoute(async (req, res) => res.json(await getQuakes())));
app.get("/api/lage-ereignisse", asyncRoute(async (req, res) => res.json(await getEonet())));
app.get("/api/lage-satelliten", asyncRoute(async (req, res) => res.json(await getSatellites())));
app.get("/api/lage-infra", asyncRoute(async (req, res) => res.json(getInfra(String(req.query.typ || "")))));
app.get("/api/lage-videos", asyncRoute(async (req, res) => res.json(await getWorldVideos())));
lagebildRouten(app, asyncRoute);
lageplusRouten(app, asyncRoute);
satellitenRouten(app, asyncRoute);
schiffeRouten(app, asyncRoute);
flugzeugeRouten(app, asyncRoute);
welttourRouten(app, asyncRoute);
// v14.9.0 Friday Vision: Rundflug Lagezentrum + Markt (nur lesen, nie Aufträge)
visionShowRouten(app, asyncRoute, { marktStatus: async () => { await revxMarktBericht().catch(() => null); return revxBotStatus(); } });
// v5.3.0: Live-Kameras auf dem Globus (öffentliche Verkehrskameras, signierter Stream-Durchreicher unter /livecam/stream)
livecamsRouten(app, asyncRoute);
silvesterRouten(app, asyncRoute);
// v4.10.0: Orts-Dossier („Friday, zeig mir den Flughafen BER“) – Schnittstellen + automatische Aktualisierung
dossierRouten(app, asyncRoute);
// v5.9.0: Ein Globus – Satellitenbilder mit Aufnahmedatum, offizielle Dokumente, Orte für die Überwachung
waybackRouten(app, asyncRoute);
amtsdokumenteRouten(app, asyncRoute);
globusFokusRouten(app, asyncRoute);
steckbriefRouten(app, asyncRoute);
globusPlusRouten(app, asyncRoute);
// v13.0.0 Einzelnes Windrad (3D-Werkstatt)
app.get("/api/windrad/fuer/:planId", asyncRoute(async (req, res) => { const r = await windradFuerPark(req.params.planId); if (!r) return res.status(404).json({ error: "Windpark-Plan nicht gefunden." }); res.json(r); }));
app.get("/api/bauteil/:id", (req, res) => { const r = holeBauteil(req.params.id); if (!r) return res.status(404).json({ error: "Bauteil nicht gefunden." }); res.json(r); });
app.get("/api/windrad/:id", (req, res) => { const r = holeWindrad(req.params.id); if (!r) return res.status(404).json({ error: "Windrad nicht gefunden." }); res.json(r); });
// v12.10.0 Windpark-Planer: fertiger Plan zum Zeichnen im Dashboard
app.get("/api/windpark/suche/:id", (req, res) => { const j = windparkSuche(req.params.id); if (!j) return res.status(404).json({ error: "Suchlauf nicht gefunden." }); res.json(j); });
app.get("/api/windpark/:id", (req, res) => { const p = windparkPlan(req.params.id); if (!p) return res.status(404).json({ error: "Plan nicht gefunden." }); res.json(p); });
beamerRouten(app, asyncRoute); // v6.9.0 Beamer-Modus (/beamer.html)
starteDossierWache();
app.get("/api/lage-alarm", asyncRoute(async (req, res) => res.json(await getAlarm())));
// Fernseher (Samsung-TV im WLAN)
app.get("/api/fernseher", asyncRoute(async (req, res) => res.json(await fernseher.status())));
app.post("/api/fernseher/suchen", asyncRoute(async (req, res) => res.json({ gefunden: await fernseher.discover() })));
app.post("/api/fernseher/koppeln", asyncRoute(async (req, res) => { const r = await fernseher.pair(req.body?.ip); res.status(r.ok ? 200 : 400).json(r); }));
app.post("/api/fernseher/vergessen", (req, res) => res.json(fernseher.forget()));
app.post("/api/fernseher/befehl", asyncRoute(async (req, res) => {
  const { action, value, anzahl } = req.body || {};
  const r = await fernseher.command({ action: String(action || ""), value: value == null ? undefined : String(value).slice(0, 60), anzahl });
  if (action !== "status") {
    const was = `Fernseher: ${action}${value ? " " + value : ""}`;
    if (r.ok) store.logActivity("mac", was, { bereich: "tv", quelle: "dashboard" });
    else logbuch.eintragen({ bereich: "tv", titel: was, details: r.error, quelle: "dashboard", ok: false });
  }
  res.status(r.ok ? 200 : 400).json(r);
}));
// Alexa (über Voice Monkey)
app.get("/api/alexa", asyncRoute(async (req, res) => res.json(await alexa.status())));
app.post("/api/alexa/schluessel", asyncRoute(async (req, res) => { const r = await alexa.setToken(req.body?.token); res.status(r.ok ? 200 : 400).json(r); }));
app.post("/api/alexa/aktualisieren", asyncRoute(async (req, res) => { const r = await alexa.refreshDevices(); res.status(r.ok ? 200 : 400).json(r.ok ? await alexa.status() : r); }));
app.post("/api/alexa/standard", (req, res) => { const r = alexa.setStandard(String(req.body?.id || "")); res.status(r.ok ? 200 : 400).json(r); });
app.post("/api/alexa/vergessen", (req, res) => res.json(alexa.forget()));
app.post("/api/alexa/befehl", asyncRoute(async (req, res) => {
  const { action, value, lautsprecher } = req.body || {};
  const r = await alexa.command({ action: String(action || ""), value: value == null ? undefined : String(value).slice(0, 900), lautsprecher: lautsprecher ? String(lautsprecher).slice(0, 60) : undefined });
  if (action !== "liste") {
    const was = action === "ansage" ? `Alexa: Ansage „${String(value || "").slice(0, 80)}“` : `Alexa: ${r.routine || value || action}`;
    if (r.ok) store.logActivity("mac", was, { bereich: "alexa", quelle: "dashboard" });
    else logbuch.eintragen({ bereich: "alexa", titel: was, details: r.error, quelle: "dashboard", ok: false });
  }
  res.status(r.ok ? 200 : 400).json(r);
}));
// Verbindungen (Kalender, Stimme, Spotify, Home Assistant, Hue, Todoist, Notion)
const dienstVon = (req) => (Object.hasOwn(DIENSTE, req.params.id) ? DIENSTE[req.params.id] : null);
const nurText = (body, max = 1000) => Object.fromEntries(Object.entries(body || {}).filter(([, v]) => ["string", "number", "boolean"].includes(typeof v)).map(([k, v]) => [k, typeof v === "string" ? v.slice(0, max) : v]));
app.get("/api/dienste", asyncRoute(async (req, res) => res.json(await alleStatus())));
app.post("/api/dienste/hue/sprechen", asyncRoute(async (req, res) => res.json(await hueSprechen(Boolean(req.body?.an)))));
app.post("/api/dienste/:id/einrichten", asyncRoute(async (req, res) => {
  const m = dienstVon(req);
  if (!m) return res.status(404).json({ ok: false, error: "Unbekannter Dienst" });
  const r = await m.einrichten(nurText(req.body));
  if (r.ok) store.logActivity("system", `Verbunden: ${m.info.name}`);
  res.status(r.ok ? 200 : 400).json(r);
}));
app.post("/api/dienste/:id/einstellen", asyncRoute(async (req, res) => {
  const m = dienstVon(req);
  if (!m) return res.status(404).json({ ok: false, error: "Unbekannter Dienst" });
  const r = await m.einstellen(nurText(req.body, 200));
  res.status(r.ok ? 200 : 400).json(r);
}));
app.post("/api/dienste/:id/vergessen", asyncRoute(async (req, res) => {
  const m = dienstVon(req);
  if (!m) return res.status(404).json({ ok: false, error: "Unbekannter Dienst" });
  res.json(m.vergessen());
}));
app.post("/api/dienste/:id/befehl", asyncRoute(async (req, res) => {
  const m = dienstVon(req);
  if (!m) return res.status(404).json({ ok: false, error: "Unbekannter Dienst" });
  const r = await m.command(nurText(req.body));
  res.status(r.ok ? 200 : 400).json(r);
}));
// v12.8.0 Higgsfield KI-Videos: Rückfrage mit Preis bestätigen, Stand eines Auftrags abfragen.
app.post("/api/higgsfield/bestaetigen", asyncRoute(async (req, res) => {
  const r = await higgsfield.bestaetigen(req.body?.ja === true);
  res.status(r.ok ? 200 : 400).json(r);
}));
app.get("/api/higgsfield/auftrag/:id", (req, res) => {
  const a = higgsfield.auftrag(req.params.id);
  res.setHeader("Cache-Control", "no-store");
  if (!a) return res.status(404).json({ ok: false, error: "Diesen Auftrag kenne ich nicht (mehr)." });
  res.json({ ok: true, auftrag: a });
});
app.get("/api/agents", (req, res) => res.json(agentsWithStatus()));
// Agenten-Einsatz (v1.165.0): Agent losschicken, Bericht zurück ("team" = Team-Lagebericht)
app.post("/api/agents/:id/einsatz", asyncRoute(async (req, res) => {
  const id = String(req.params.id || "").replace(/[^a-z0-9_-]/gi, "").slice(0, 30);
  const eingabe = typeof req.body?.eingabe === "string" ? req.body.eingabe.slice(0, 500) : "";
  res.json(await agentLosschicken(id, eingabe, "dashboard"));
}));
app.get("/api/video-job", (req, res) => res.json(getVideoJob()));
app.post("/api/video-job", (req, res) => { const r = startVideoJob({ look: req.body?.look, anweisung: typeof req.body?.anweisung === "string" ? req.body.anweisung : "" }); res.status(r.ok ? 200 : 400).json(r); });
app.post("/api/video-open", (req, res) => res.json(openVideoDir(String(req.body?.which || ""))));
// Video-Studio: Videos auf Zuruf (Drehbuch, freie Fotos/eigene Clips, eigene Musik, Sprecher)
app.get("/api/studio", (req, res) => res.json(getStudio()));
app.post("/api/studio", (req, res) => {
  const b = req.body || {};
  const r = starteStudio({ thema: b.thema, anweisung: typeof b.anweisung === "string" ? b.anweisung : undefined, sekunden: b.sekunden, format: b.format, musik: b.musik, bilder: b.bilder, sprecher: b.sprecher === true, stil: b.stil });
  res.status(r.ok ? 200 : 400).json(r);
});
// Vorschau im Schnitt-Team: was Friday aus dem Text als Regie-Anweisung liest (ohne Claude, sofort)
app.post("/api/regie/verstehen", (req, res) => {
  const text = typeof req.body?.text === "string" ? req.body.text.slice(0, 900) : "";
  const art = req.body?.art === "schnitt" ? "schnitt" : "studio";
  const p = leseAnweisung(text, { art });
  res.json({ kern: p.kern, verstanden: p.verstanden });
});
app.get("/api/studio/videos", (req, res) => res.json({ videos: listeVideos() }));
app.get("/api/studio/hoerprobe/:stimmung", (req, res) => {
  if (!STIMMUNG_IDS.includes(req.params.stimmung)) return res.status(404).json({ error: "Unbekannte Stimmung" });
  const m = komponiere({ stimmung: req.params.stimmung, sekunden: 9, seed: 7 });
  res.type("audio/wav").setHeader("Cache-Control", "private, max-age=3600");
  res.send(m.wav);
});
app.post("/api/studio/finder", (req, res) => res.json(zeigeImFinder(req.body?.name)));
app.get("/api/markt/:asset", (req, res) => res.json(getForecast(req.params.asset)));
app.post("/api/markt/:asset/neu", (req, res) => res.json(getForecast(req.params.asset, { force: true })));
app.post("/api/werkstatt", asyncRoute(async (req, res) => {
  const r = await planBuild(req.body?.wunsch, req.body?.basis || null);
  res.status(r.ok ? 200 : 400).json(r);
}));
app.post("/api/werkstatt/modell", (req, res) => { const r = startWerkstattModell(String(req.body?.id || "")); res.status(r.ok ? 200 : 404).json(r); });
app.get("/api/werkstatt/latest", (req, res) => res.json(getLatestBuild() || {}));
app.get("/api/werkstatt/job/:id/blender", (req, res) => { const j = getBuildJob(req.params.id); if (!j) return res.status(404).json({ error: "Unbekannter Bau." }); const b = blenderBild(j.id); res.json({ ...(j.blender || { status: "aus" }), bild: b ? `data:image/jpeg;base64,${b}` : null }); });
// v8.4.0: Blaupause, Bauschritte und Endbild aus Blender (Nummer wie in job.blender.bilder)
app.get("/api/werkstatt/job/:id/blender/bild/:nr", (req, res) => { const j = getBuildJob(req.params.id); const b = j && blenderSchrittBild(j.id, req.params.nr); if (!b) return res.status(404).json({ error: "Kein Bild." }); res.type("image/jpeg").setHeader("Cache-Control", "private, max-age=3600"); res.send(Buffer.from(b, "base64")); });
app.get("/api/werkstatt/job/:id/freecad/zeichnung", (req, res) => { const j = getBuildJob(req.params.id); const z = j && freecadZeichnung(j.id); if (!z) return res.status(404).json({ error: "Keine Zeichnung." }); res.type("image/svg+xml").setHeader("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'"); res.send(z); });
app.get("/api/werkstatt/job/:id/blender/video", (req, res) => { const j = getBuildJob(req.params.id); const v = j && blenderVideo(j.id); if (!v) return res.status(404).json({ error: "Kein Bauvideo." }); res.type("video/mp4").setHeader("Cache-Control", "private, max-age=3600"); res.send(v); });
app.get("/api/werkstatt/job/:id", (req, res) => { const j = getBuildJob(req.params.id); if (!j) return res.status(404).json({ error: "Unbekannter Bau." }); res.json(j); });
// v2.6.0: Friday 3D-Engine – 30 Programme, Projekte, echte Berechnungen auf dem Mac.
app.get("/api/engine3d", (_req, res) => res.json({ ...engine3d.uebersicht(), projekte: engine3d.listeProjekte(), aufgaben: engine3d.aufgabenListe() }));
app.post("/api/engine3d/scan", asyncRoute(async (_req, res) => { const r = await engine3d.scanne(); res.status(r.ok ? 200 : 503).json(r); }));
app.post("/api/engine3d/install", asyncRoute(async (req, res) => { const r = await engine3d.installiere(req.body?.id); res.status(r.ok ? 200 : 400).json(r); }));
app.post("/api/engine3d/analyse", (req, res) => res.json(engine3d.analysiere(String(req.body?.text || "").slice(0, 1000))));
app.post("/api/engine3d/projekte", asyncRoute(async (req, res) => {
  const bau = getLatestBuild();
  const r = engine3d.erstelleProjekt({ name: req.body?.name || bau?.plan?.titel, beschreibung: req.body?.beschreibung || bau?.wunsch, plan: bau?.plan });
  if (r.ok && req.body?.rechnen !== false) r.start = await engine3d.starteAufgabe(r.projekt.id, "bauen").catch((e) => ({ ok: false, error: e.message }));
  res.status(r.ok ? 200 : 400).json(r);
}));
app.get("/api/engine3d/projekte/:id", (req, res) => { const p = engine3d.holeProjekt(req.params.id); if (!p) return res.status(404).json({ error: "Projekt nicht gefunden." }); res.json(p); });
app.post("/api/engine3d/projekte/:id/aufgabe", asyncRoute(async (req, res) => { const r = await engine3d.starteAufgabe(req.params.id, String(req.body?.aufgabe || ""), req.body?.opt || {}); res.status(r.ok ? 200 : 400).json(r); }));
app.post("/api/engine3d/projekte/:id/oeffnen", asyncRoute(async (req, res) => { const r = await engine3d.oeffne(req.params.id, req.body?.programm || null, req.body?.datei || ""); res.status(r.ok ? 200 : 400).json(r); }));
app.get("/api/engine3d/projekte/:id/datei", (req, res) => {
  const p = engine3d.dateiPfad(req.params.id, req.query?.pfad);
  if (!p) return res.status(404).json({ error: "Datei nicht gefunden." });
  if (/\.(png|svg)$/i.test(p)) { res.setHeader("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'"); return res.sendFile(p); }
  res.download(p);
});
app.get("/api/werkstatt/quellen", (_req, res) => res.json({ quellen: listeWerkstattQuellen() }));
app.get("/api/werkstatt/quellen/suche", asyncRoute(async (req, res) => {
  const r = await sucheWerkstattQuellen(String(req.query?.quelle || "sketchfab"), String(req.query?.q || ""));
  res.status(r.ok ? 200 : 400).json(r);
}));
// v1.125.0: Modell-Bibliothek (echte 3D-Modelle in ~/Friday-Modelle, optional frisch von Sketchfab).
// v9.5.0: Echte Auto-Fotos (Wikimedia Commons) fürs Auto-Studio – statt gezeichneter Spielzeug-Autos.
// v17.1.0: Friday vermisst echte Autos auf Fotos (Claude schaut hin) und baut danach
app.get("/api/autos/umriss/:id", (req, res) => { const u = umrissLesen(String(req.params.id || "")); res.json(u ? { ok: true, umriss: u } : { ok: false }); });
app.post("/api/autos/umriss/:id", asyncRoute(async (req, res) => res.json(await umrissMessen(String(req.params.id || ""), { name: String(req.body?.name || "").slice(0, 80), bilder: req.body?.bilder }))));
// v17.3.0: echte KI-3D-Autos (Tripo) – Status/Bestellen (nur nach Kevins Ja im Dashboard) und die fertige GLB-Datei
app.get("/api/autos/ki/:id", (req, res) => res.json(kiStatus(String(req.params.id || ""))));
app.post("/api/autos/ki/:id", asyncRoute(async (req, res) => {
  if (req.body?.ja !== true) return res.status(400).json({ ok: false, error: "Ohne Ja bestellt Friday nichts." });
  res.json(await kiBestellen(String(req.params.id || ""), { name: String(req.body?.name || "").slice(0, 80), farbe: typeof req.body?.farbe === "string" ? req.body.farbe.slice(0, 30) : undefined }));
}));
app.get("/api/autos/ki/:id/glb", (req, res) => {
  const p = kiDatei(String(req.params.id || ""));
  if (!p) return res.status(404).json({ ok: false });
  res.type("model/gltf-binary").set("Cache-Control", "private, max-age=86400").sendFile(p);
});
app.get("/api/autos/fotos", asyncRoute(async (req, res) => res.json(await autoFotos({ id: String(req.query.id || "").slice(0, 60), q: String(req.query.q || "").slice(0, 80), gen: String(req.query.gen || "").slice(0, 12) }))));
app.get("/api/autos/bild/:id", asyncRoute(async (req, res) => {
  const b = await autoBild(req.params.id).catch(() => null);
  if (!b) return res.status(404).json({ error: "Foto nicht da." });
  res.type(b.typ).setHeader("Cache-Control", "private, max-age=2592000");
  res.send(b.buf);
}));
// v10.4.0: echte Oberflächen-Fotos (Poly Haven, CC0) für Beton, Asphalt, Stein und Stahl.
app.get("/api/texturen/:art", asyncRoute(async (req, res) => {
  const b = await texturFoto(String(req.params.art || "").slice(0, 20)).catch(() => null);
  if (!b) return res.status(404).json({ error: "Kein Foto." });
  res.type(b.typ).setHeader("Cache-Control", "private, max-age=2592000");
  res.send(b.buf);
}));
app.get("/api/modelle", (req, res) => res.json(modelleStatus()));
app.post("/api/modelle/sketchfab", asyncRoute(async (req, res) => { const r = await sketchfabVerbinden(req.body?.token); res.status(r.ok ? 200 : 400).json(r); }));
app.delete("/api/modelle/sketchfab", (req, res) => res.json(sketchfabTrennen()));
// v1.175.0: echtes 3D-Modell für ein Auto aus dem Auto-Studio (eigene Bibliothek, sonst Sketchfab).
app.post("/api/modelle/auto", asyncRoute(async (req, res) => res.json(await autoModell(req.body?.suche, Number(req.body?.laenge) || null))));
app.get("/api/modelle/datei/:id", (req, res) => {
  const f = modellDatei(req.params.id);
  if (!f) return res.status(404).json({ error: "Modell nicht gefunden." });
  res.set("Cache-Control", "private, max-age=86400");
  res.type("model/gltf-binary").sendFile(f);
});
setTimeout(() => startmodelleLaden().catch(() => {}), 20000); // Startmodell still im Hintergrund holen
app.get("/api/energie", (req, res) => res.json(getEnergie()));
app.get("/api/einstellungen", (req, res) => res.json(getSettings()));
app.post("/api/einstellungen", (req, res) => res.json(setSettings(req.body || {})));
// Dashboard-Einstellungen für alle Geräte (Mac + iPhone gleich), dauerhaft in data/oberflaeche.json
app.get("/api/einstellungen/oberflaeche", (req, res) => res.json(getUiSettings()));
app.post("/api/einstellungen/oberflaeche", (req, res) => {
  try { res.json(setUiSettings(req.body || {})); } catch (e) { console.error("oberflaeche:", e.message); res.status(500).json({ error: "Konnte nicht speichern." }); }
});
// Friday Vision: Produkt-Scan (Strichcode → Open Food Facts + Open Prices, sonst Foto-Erkennung)
app.get("/api/produkt/code/:code", asyncRoute(async (req, res) => res.json(await produkt.perCode(req.params.code))));
app.post("/api/produkt/bild", asyncRoute(async (req, res) => res.json(await produkt.perBild(req.body?.image))));
app.get("/api/produkt/verlauf", (req, res) => res.json({ verlauf: produkt.verlauf() }));
// Archiv: alles von Friday nach Jahr → Monat
app.get("/api/archiv", (req, res) => res.json(archivUebersicht()));
app.post("/api/archiv/foto", (req, res) => {
  try { const r = speichereFoto({ bild: req.body?.bild, quelle: String(req.body?.quelle || "vision"), zeit: req.body?.zeit }); if (r.ok) store.logActivity("archiv", `Foto im Archiv gespeichert: ${r.datei}`); res.status(r.ok ? 200 : 400).json(r); }
  catch (e) { console.error("Archiv:", e.message); res.status(500).json({ ok: false, error: "Foto konnte nicht gespeichert werden." }); }
});
app.post("/api/archiv/einsortieren", asyncRoute(async (req, res) => res.json(await einsortieren())));
app.post("/api/archiv/wegwerfen", (req, res) => { const r = fotoWegwerfen(req.body?.datei); res.status(r.ok ? 200 : 400).json(r); });
app.post("/api/archiv/ordner", (req, res) => res.json(oeffneOrdner(req.body?.jahr, req.body?.monat)));
app.get("/api/webseiten", (req, res) => res.json(listSites()));
app.get("/api/webseiten/optionen", (req, res) => res.json(vorlagenOptionen()));
app.post("/api/webseite/vorlage", asyncRoute(async (req, res) => { const r = await baueVorlage(req.body?.auftrag, { stil: req.body?.stil, branche: req.body?.branche, eigen: req.body?.eigen }); res.status(r.ok ? 200 : 400).json(r); }));
app.get("/api/webseite/:id/qualitaet", (req, res) => { const q = getSiteQualitaet(req.params.id); if (!q) return res.status(404).json({ error: "Nicht gefunden" }); res.json(q); });
// Spiele-Werkstatt: bauen (Code kommt live), Stand abfragen, spielen, wegwerfen.
app.get("/api/spiele", (req, res) => res.json({ spiele: listeSpiele(), claude: claudeBereit(), vorlagen: vorlagenListe(), plus: plusFrei(), aktuell: aktuellerJob() }));
app.post("/api/spiel", (req, res) => res.json(starteSpiel(req.body?.auftrag, { basis: req.body?.basis || null, vorlage: req.body?.vorlage || null, kanal: "web" })));
app.get("/api/spiel/job/:id", (req, res) => { const j = jobStand(req.params.id, req.query.ab); if (!j) return res.status(404).json({ error: "Auftrag nicht gefunden" }); res.json(j); });
app.get("/api/spiel/:id/html", (req, res) => { const html = spielHtml(req.params.id); if (html == null) return res.status(404).json({ error: "Nicht gefunden" }); res.json({ html }); });
app.post("/api/spiel/:id/weg", (req, res) => { const r = spielWegwerfen(req.params.id); res.status(r.ok ? 200 : 404).json(r); });
// v10.2.0 Auto-Erfinder: erfundene Autos, Spiel und Kurzfilm dazu (Bilder macht das Dashboard aus dem 3D-Modell).
app.get("/api/erfinder", (req, res) => res.json({ autos: autoErfinder.liste() }));
app.get("/api/erfinder/:id", (req, res) => { const a = autoErfinder.hole(req.params.id); if (!a) return res.status(404).json({ error: "Diese Erfindung kenne ich nicht." }); res.json({ auto: a }); });
app.post("/api/erfinder/:id/spiel", (req, res) => { const a = autoErfinder.hole(req.params.id); if (!a) return res.status(404).json({ ok: false, error: "Diese Erfindung kenne ich nicht." }); autoErfinder.speichere(a); const r = erfinderSpiel(a, "web"); res.status(r.ok ? 200 : 400).json(r); });
// v10.3.1: Dashboard schickt Fridays 3D-Modell des erfundenen Autos → Blender rendert es am Mac im Fotostudio
app.post("/api/erfinder/:id/glb", (req, res) => {
  const g = autoErfinder.speichereGlb(req.params.id, req.body?.glb);
  if (!g.ok) return res.status(400).json(g);
  res.json(erfindungGlb(g.auto.id, g.pfad));
});
// v17.1.0: Fridays eigenes Modell eines Studio-Autos → Blender-Fotostudio (statt fremdem Sketchfab-Modell)
app.post("/api/werkstatt/job/:id/eigenes-auto", (req, res) => { const r = eigenesAutoGlb(req.params.id, req.body?.glb); res.status(r.ok ? 200 : 400).json(r); });
app.post("/api/erfinder/:id/film", (req, res) => {
  const b = autoErfinder.speichereBilder(req.params.id, req.body?.bilder);
  if (!b.ok) return res.status(404).json(b);
  const r = erfinderFilm(b.auto, b.pfade, "dashboard");
  res.status(r.ok ? 200 : 400).json({ ...r, bilder: b.pfade.length });
});
// Live-Bau mit Countdown (v1.145.0).
const liveGesperrt = (res) => { if (liveFrei()) return false; res.status(423).json({ ok: false, gesperrt: true, error: "Diese Funktion ist gerade nicht verfügbar." }); return true; };
app.post("/api/webseite/live", (req, res) => { if (liveGesperrt(res)) return; const r = startLive(req.body?.auftrag, req.body?.basis || null, { stil: req.body?.stil, branche: req.body?.branche, eigen: req.body?.eigen }); res.status(r.ok ? 200 : 400).json(r); });
app.get("/api/webseite/live/aktuell", (req, res) => { if (liveGesperrt(res)) return; res.json({ job: getLiveAktuell() }); });
app.get("/api/webseite/live/:id", (req, res) => { if (liveGesperrt(res)) return; const j = getLiveJob(req.params.id, req.query.ab); if (!j) return res.status(404).json({ error: "Unbekannter Bau." }); res.json(j); });
app.post("/api/webseite", asyncRoute(async (req, res) => { const r = await buildSite(req.body?.auftrag, req.body?.basis || null, { stil: req.body?.stil, branche: req.body?.branche, eigen: req.body?.eigen }); res.status(r.ok ? 200 : 400).json(r); }));
app.get("/api/webseite/:id/html", (req, res) => { const html = getSiteHtml(req.params.id); if (html == null) return res.status(404).json({ error: "Nicht gefunden" }); res.json({ html }); });
app.post("/api/webseite/:id/verkauft", asyncRoute(async (req, res) => { const r = await markSold(req.params.id, req.body?.betrag); res.status(r.ok ? 200 : 400).json(r); }));
app.post("/api/webseite/:id/ordner", (req, res) => res.json(openSiteDir(req.params.id)));
app.post("/api/energie/aufgeladen", (req, res) => { const r = aufladen(req.body?.betrag); res.status(r.ok ? 200 : 400).json(r); });
app.post("/api/energie/einnahme", (req, res) => { const r = einnahme(req.body?.betrag, req.body?.wofuer); res.status(r.ok ? 200 : 400).json(r); });

// Fridays Kern (Orb auf dem Zweitgerät, /core.html): das Dashboard meldet den Zustand,
// der Kern wartet per Long-Poll auf Änderungen.
let coreState = { mode: "", seq: 0 };
const coreWaiters = new Set();
app.post("/api/core-state", (req, res) => {
  const mode = String(req.body?.mode || "").slice(0, 20);
  if (mode !== coreState.mode) {
    coreState = { mode, seq: coreState.seq + 1 };
    for (const wake of [...coreWaiters]) wake();
  }
  res.json({ ok: true });
});
app.get("/api/core-state", (req, res) => {
  if (Number(req.query.since) !== coreState.seq) return res.json(coreState);
  const done = () => { clearTimeout(timer); coreWaiters.delete(done); if (!res.headersSent) res.json(coreState); };
  const timer = setTimeout(done, 25000);
  coreWaiters.add(done);
  req.on("close", () => { clearTimeout(timer); coreWaiters.delete(done); });
});
app.get("/api/lage/:id", asyncRoute(async (req, res) => {
  const country = findCountry(req.params.id);
  if (!country) return res.status(404).json({ error: "Land nicht gefunden" });
  const news = await getCountryNews(country);
  res.json({ ...country, stand: new Date(news.at).toISOString(), meldungen: news.items });
}));
app.get("/api/lage/:id/medien", asyncRoute(async (req, res) => {
  const country = findCountry(req.params.id);
  if (!country) return res.status(404).json({ error: "Land nicht gefunden" });
  res.json(await getMedia(country));
}));
// Standort-Gedächtnis (v1.157.0): letzter Punkt vom Gerät, nur lokal, abschaltbar
standortRouten(app);
// Google-Karte im Routen-Fenster: Schlüssel nur für angemeldete Geräte und nur, wenn die Karte an ist
// Cesium 3D-Welt (v7.2.0): Schlüssel nur an angemeldete Geräte (Ion-Tokens sind für den Browser gedacht).
// v10.3.0 Geo-Bau: Stand eines Baus auf der Karte (Analyse läuft im Hintergrund), Skizze als SVG.
app.get("/api/geobau/suche", asyncRoute(async (req, res) => {
  const q = String(req.query.q || "").trim().slice(0, 120);
  if (!q) return res.status(400).json({ error: "Kein Ort." });
  const o = await geobauOrt(q).catch(() => null);
  res.json(o || {});
}));
app.get("/api/geobau/:id", (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const j = holeGeobau(req.params.id);
  if (!j) return res.status(404).json({ error: "Unbekannter Bau." });
  const { ergebnis, ...rest } = j;
  res.json(ergebnis ? { ...rest, ergebnis: { ...ergebnis, plan: undefined, skizze: undefined, blaetter: ergebnis.blaetter?.map((b) => b.titel), hatSkizze: Boolean(ergebnis.skizze), schritte: ergebnis.plan?.schritte } } : rest);
});
// v12.5.0 „Friday 10x“ Stufe 4: Zeitraffer-Video eines Baus auf der Karte (im Browser aufgenommen) → ~/Friday-Video/Fertig
app.post("/api/geobau/:id/video", express.raw({ type: () => true, limit: "300mb" }), asyncRoute(async (req, res) => {
  const r = geobauVideoSpeichern(req.params.id, req.body, String(req.headers["content-type"] || ""));
  if (r.error) return res.status(400).json(r);
  res.json(r);
}));
app.get("/api/geobau/:id/skizze", (req, res) => {
  // v12.9.0: ?blatt=n = Blatt n der Planmappe (Bogen-Talbrücke)
  const e = holeGeobau(req.params.id)?.ergebnis, n = Number(req.query.blatt);
  const s = Number.isInteger(n) && e?.blaetter ? e.blaetter[n]?.svg : e?.skizze;
  if (!s) return res.status(404).json({ error: "Keine Skizze." });
  res.type("image/svg+xml").setHeader("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'");
  res.send(s);
});
app.get("/api/welt3d/schluessel", (req, res) => { res.setHeader("Cache-Control", "no-store"); res.json(cesiumFuersDashboard()); });
app.get("/api/routen/googlekarte", (req, res) => res.json({ an: googleKarteAn(), key: googleKartenSchluessel() }));
// Routen & Verbindungen: Auto, Fahrrad, zu Fuß, Bahn & Bus (alles kostenlos, ohne Claude)
app.get("/api/routen/orte", (req, res) => res.json(getOrte()));
app.post("/api/routen/orte", asyncRoute(async (req, res) => {
  const { art, text } = req.body || {};
  try { res.json({ ok: true, ort: await setzeOrt(art, text), orte: getOrte() }); } catch (err) { res.status(400).json({ error: err.message }); }
}));
// v15.5.0: Gespeicherte/markierte Orte aus Google Maps (Google-Takeout-Datei hochladen)
app.get("/api/routen/google-orte", (req, res) => res.json({ orte: googleOrte.alle() }));
app.post("/api/routen/google-orte", express.raw({ type: () => true, limit: "200mb" }), (req, res) => {
  const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
  if (!buf.length) return res.status(400).json({ error: "Keine Datei angekommen." });
  let orte;
  try { orte = googleOrte.lese(String(req.query.name || ""), buf); } catch (err) { return res.status(400).json({ error: err.message }); }
  if (!orte.length) return res.status(400).json({ error: "In der Datei habe ich keine Orte gefunden. Nimm die Google-Takeout-ZIP mit „Maps (Meine Orte)“ und „Gespeichert“ oder die Datei „Gespeicherte Orte.json“." });
  res.json({ ok: true, gelesen: orte.length, ...googleOrte.uebernehmen(orte), orte: googleOrte.alle() });
});
app.delete("/api/routen/google-orte/:id", (req, res) => res.json({ ok: true, gesamt: googleOrte.loeschen(req.params.id === "alle" ? null : req.params.id) }));
app.get("/api/routen/ergebnis/:id", (req, res) => {
  const e = req.params.id === "neuestes" ? holeErgebnis(letzteRouteId()) : holeErgebnis(req.params.id);
  if (!e) return res.status(404).json({ error: "Diese Route ist nicht mehr da. Bitte neu berechnen." });
  res.json(e);
});
// v14.1.0: Wünsche aus dem Routen-Fenster (ohne Autobahn/Maut/Fähre, Fahrrad-Typ, ruhig, flach)
function routenWuensche(b) {
  const v = b.vermeiden && typeof b.vermeiden === "object" ? b.vermeiden : null;
  const r = b.rad && typeof b.rad === "object" ? b.rad : null;
  const rad = r ? { ...(RADTYPEN[r.typ] ? { typ: r.typ } : {}), ...(typeof r.ruhig === "boolean" ? { ruhig: r.ruhig } : {}), ...(typeof r.flach === "boolean" ? { flach: r.flach } : {}) } : null;
  if (rad && b.radMerken) radMerken(rad);
  return {
    ...(v ? { vermeiden: { autobahn: v.autobahn === true, maut: v.maut === true, faehre: v.faehre === true } } : {}),
    ...(rad ? { rad } : {}),
  };
}
app.post("/api/routen/planen", asyncRoute(async (req, res) => {
  const b = req.body || {};
  const zeit = b.zeit && !Number.isNaN(new Date(b.zeit).getTime()) ? new Date(b.zeit) : null;
  try {
    res.json(await plane({
      nach: String(b.nach || "").slice(0, 160), von: b.von ? String(b.von).slice(0, 160) : "",
      standort: gueltigerStandort(b.standort), zeit, ankunft: Boolean(b.ankunft),
      modus: ["auto", "rad", "fuss", "oepnv"].includes(b.modus) ? b.modus : "",
      ...routenWuensche(b),
    }));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
}));

// Länder-Fenster ("zeig mir USA"): Steckbrief, Wikipedia, Fotos, Schlagzeilen in einem Rutsch
app.get("/api/land/:id", asyncRoute(async (req, res) => {
  const country = findCountry(req.params.id) || findeLand(req.params.id);
  if (!country) return res.status(404).json({ error: "Land nicht gefunden" });
  // Reisewarnung (Auswärtiges Amt) + Fridays Stabilitäts-Wert gleich mitliefern (höchstens 4 s warten).
  const kurz = (p) => Promise.race([p.catch(() => null), new Promise((r) => setTimeout(() => r(null), 4000))]);
  const [info, reise, stabil] = await Promise.all([getLandInfo(country), kurz(reisewarnungFuer(country)), kurz(stabilitaetFuer(country))]);
  res.json({ ...info, reisewarnung: reise, stabilitaet: stabil });
}));
// v3.3.0 Tiefen-Lage für die Überwachung ("Friday, USA"): Auswärtiges Amt, Lokalpresse, Beben, Katastrophen.
app.get("/api/tiefenlage/:id", asyncRoute(async (req, res) => {
  const country = findCountry(req.params.id) || findeLand(req.params.id);
  if (!country) return res.status(404).json({ error: "Land nicht gefunden" });
  res.json(await getTiefenlage(country));
}));
app.get("/api/lage/:id/info", asyncRoute(async (req, res) => {
  const country = findCountry(req.params.id);
  if (!country) return res.status(404).json({ error: "Land nicht gefunden" });
  // v10.10.0: dazu der „Puls“ (Wetter + Ortszeit der Hauptstadt, Fläche, Lebenserwartung) – fehlt er, bleibt der Rest.
  const [info, puls] = await Promise.all([getCountryInfo(country), landPuls(country).catch(() => null)]);
  res.json({ ...info, ...(puls || {}) });
}));
app.get("/api/lage/:id/nachrichten-bilder", asyncRoute(async (req, res) => {
  const country = findCountry(req.params.id);
  if (!country) return res.status(404).json({ error: "Land nicht gefunden" });
  res.json(await getNewsImages(country));
}));
app.post("/api/lage/:id/einschaetzung", asyncRoute(async (req, res) => {
  const country = findCountry(req.params.id);
  if (!country) return res.status(404).json({ error: "Land nicht gefunden" });
  try {
    res.json(await getSummary(country));
  } catch (err) {
    console.error("Lagezentrum:", err.message);
    res.status(502).json({ error: friendlyError(err) });
  }
}));

app.post("/api/briefing", asyncRoute(async (req, res) => res.json({ text: await makeBriefing() })));
app.get("/api/protocols", (req, res) => res.json(getProtocols()));
// Fridays Logbuch: alles, was Friday getan hat, nach Tag.
app.get("/api/logbuch", (req, res) => res.json(logbuch.tag({ tag: String(req.query.tag || ""), bereich: String(req.query.bereich || ""), q: String(req.query.q || ""), fehler: req.query.fehler === "1", limit: Number(req.query.limit) || 1000 })));
app.get("/api/logbuch/tage", (req, res) => res.json(logbuch.tage({ anzahl: Number(req.query.anzahl) || 60 })));
app.get("/api/logbuch/suche", (req, res) => res.json({ eintraege: logbuch.suche({ q: String(req.query.q || ""), bereich: String(req.query.bereich || ""), limit: Math.min(1000, Number(req.query.limit) || 300) }), bereiche: logbuch.BEREICHE }));
app.get("/api/logbuch/export", (req, res) => {
  const t = String(req.query.tag || "");
  const liste = t === "alle" ? logbuch.suche({ limit: 100000 }) : logbuch.tag({ tag: t, limit: 5000 }).eintraege;
  const name = t === "alle" ? "friday-logbuch-alles" : `friday-logbuch-${logbuch.tag({ tag: t, limit: 1 }).tag}`;
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${name}.csv"`);
  res.send(logbuch.alsCsv(liste));
});

app.post("/api/protocols/:name/run", asyncRoute(async (req, res) => res.json(await runTool("run_protocol", { name: req.params.name }))));

// Modul-Zentrale: Kontrolle, Missionen, Automationen, Labor, Rechnen, Sicherheit, Module, Netzwerk.
zentraleRouten(app, asyncRoute);
// MARK XIII: zentraler Integrations- und Sicherheitsstatus.
mark13Routen(app);

// Helfer-Paket: Kühlschrank, Kaufberater, Advocatus Diaboli, Ideen-Schmiede (v1.106.0).
helferRouten(app, asyncRoute);
// Kevins Wunschliste aus der Ideen-Schmiede (v1.160.0).
wunschRouten(app, asyncRoute);
kennenlernenRouten(app, asyncRoute);
werkzeugRouten(app, asyncRoute);
datenRouten(app, asyncRoute);
appsRouten(app, asyncRoute);
zerlegeRouten(app);
sportRouten(app, asyncRoute);
profilRouten(app);
kontenRouten(app, asyncRoute);
revolutXRouten(app, asyncRoute);
revolutXBotRouten(app);
marktplusRouten(app, asyncRoute);
kursfensterRouten(app, asyncRoute); // v7.8.0 Kurs-Fenster
webvergleichRouten(app, asyncRoute); // v8.2.0 Webseiten lesen und vergleichen
wikifundeRouten(app); // v10.8.0 Wikipedia-Funde zeigen
bearbeitungRouten(app, asyncRoute); // v9.1.0 Bearbeitungsmodus (Funktion wählen, Rest gesperrt, Wünsche an Claude Code)
// v3.9.0: Traden-Zentrale (Beitrag #14) – Strategie-Labor, Preis-Alarme, KI-Vergleich. v5.8.0: Paper-Depot (Spielgeld) entfernt.
tradingSuiteRouten(app);
wacheRouten(app, asyncRoute);
// Kontrollraum (v1.135.0): Regelwerk, Schleifen-Schutz, Gedächtnis, Herzschlag, Kosten-Deckel, Seele, Fähigkeiten, Änderungen.
kernRouten(app, asyncRoute);
grossauftragRouten(app);
// OpenJarvis-Paket (v1.134.0): Freigabe-Glocke, Dauer-Wächter, Dokumenten-Wissen, Apple-Apps, Whisper.
jarvisRouten(app, asyncRoute);

// Mark XII (v1.178.0): Ereignis-Bus (Live-Strom) und Gehirn-Cockpit (KI-Schwarm, Labor, Tests, Warnungen, System, Freigaben).
ereignisRouten(app);
uhr.uhrRouten(app);
privatRouten(app); // v10.0.0 Privatmodus
lauschRouten(app, asyncRoute); // v18.9.0 Lauschmodus (Aufnahme + Protokoll)
ueberMichRouten(app); // v10.0.0 Was Friday über mich weiß
nachtRouten(app, asyncRoute); // v10.0.0 Nacht-Check
cockpitRouten(app, asyncRoute);
agentenleitungRouten(app, asyncRoute);
weltRouten(app, asyncRoute);
hausRouten(app, asyncRoute);
lebenRouten(app, asyncRoute);
umgebungRouten(app, asyncRoute);
sicherheitRouten(app, asyncRoute);
arztRouten(app, asyncRoute);
vorausRouten(app, asyncRoute);
kontextRouten(app, asyncRoute);
selbstlernenRouten(app, asyncRoute);
wissensagentenRouten(app, asyncRoute);
wachstumRouten(app, asyncRoute);
schoepferRouten(app, asyncRoute);
entscheidenRouten(app, asyncRoute);
taktikRouten(app, asyncRoute);
unternehmenRouten(app, asyncRoute);
entwicklungRouten(app, asyncRoute);
// v5.4.0 Speicher-Pflege (auch per Sprache: „Friday, räum auf“)
app.get("/api/speicher", asyncRoute(async (req, res) => res.json(await speicherBericht())));
app.post("/api/speicher/aufraeumen", asyncRoute(async (req, res) => res.json(await speicherAufraeumen())));
forschungRouten(app, asyncRoute);
zwillingRouten(app, asyncRoute);
zuhauseRouten(app, asyncRoute);
tagesplanRouten(app, asyncRoute);
anlagenRouten(app); // Anlagen-Planer: Solarpark, Ladepark, Batteriespeicher (GET /api/anlagenplaner/:id)
erweiterungsRouten(app, () => ({ version: runningVersion(), agentOnline: isAgentOnline() }));

// --- Dashboard ---
app.use(express.static(DASHBOARD_DIR, { index: "index.html" }));

const server = http.createServer(app);
attachAgentHub(server);
server.listen(config.port, config.host, () => {
  console.log(`F.R.Ai.D.A.Y ist online: http://${config.host}:${config.port}`);
});
logbuch.beimStart(runningVersion(), getUpdateStatus());
startScheduler();
weckrufStart(); // v1.161.0: Termin-Wächter für Weckrufe
helferStart();
wunschStart();
wacheStart();
marktWacheStart(); // Markt-Radar Plus
revxBotStartBeiNeustart();
kernStart();
funktionstestStart().catch((err) => console.error("Funktionsprüfung:", err.message));
weltStart().catch(() => {});
hausStart().catch(() => {});
lebenStart().catch(() => {});
umgebungStart().catch(() => {});
sicherheitStart().catch(() => {});
arztStart().catch(() => {});
nachtStart().catch((err) => console.error("Nacht-Check:", err.message)); // v10.0.0
gewohnheitsStart().catch((err) => console.error("Gewohnheits-Vorschläge:", err.message)); // v10.0.0
vorausStart().catch(() => {});
ideenStart().catch(() => {});
kontextStart().catch(() => {});
selbstlernenStart().catch(() => {});
wissensagentenStart().catch(() => {});
wachstumStart().catch(() => {});
schoepferStart().catch(() => {});
entscheidenStart().catch(() => {});
unternehmenStart().catch(() => {});
entwicklungStart().catch(() => {});
speicherStart().catch(() => {});
forschungStart().catch(() => {});
zwillingStart().catch(() => {});
zuhauseStart().catch(() => {});
tagesplanStart().catch(() => {});
grossauftragStart();
kontenStart(); // Meine Konten: alle 6 Std. frische Kontostände (nur lesen)
zentraleStart(ask);
jarvisStart();
startTelegram();
startShips(); // aisstream erlaubt nur eine Verbindung
startAutoScan();
archivStart();
