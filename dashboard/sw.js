// Speichert die Oberfläche, damit die App schnell startet. Antworten von Friday kommen immer frisch vom Server.
const CACHE = "friday-v468";
const SHELL = ["/", "/index.html", "/style.css", "/einstellungen-sync.js", "/designs.js", "/kachel-aufbau.js", "/designs.css", "/kommando.css", "/kommando.js", "/crimson.css", "/crimson.js", "/hologramm.css", "/hologramm.js", "/designs/hologramm-figur.jpg", "/designs/vorschau-hologramm.jpg", "/feiertage.css", "/land-puls.css", "/feiertage.js", "/silvester.js", "/command.css", "/command.js", "/command-lage.js", "/command-globus.js", "/command-markt.js", "/command-info.js", "/designs/command-welle.svg", "/designs/kommando-skyline.svg", "/menue.css", "/bearbeitung.css", "/einheit.css", "/design-schliff.css", "/hologramm-fenster.css", "/designs/vorschau-standard.jpg", "/designs/vorschau-royal.jpg", "/designs/vorschau-platinum.jpg", "/designs/vorschau-kommando.jpg", "/designs/vorschau-command.jpg", "/designs/vorschau-crimson.jpg", "/bearbeitung.js", "/ueber-mich.js", "/erweiterung.js", "/modi-daten.js", "/menue-plus.js", "/modi.js", "/einheit.js", "/designs/platin-kontrollraum.svg", "/gespeichert.js", "/leistung.js", "/fenster.js", "/sprechweise.js", "/app.js", "/lagezentrum.js", "/lagebild.js", "/lageplus.js", "/gehirn-stil.js", "/klimazonen.js", "/gelaende.js", "/welt3d.js", "/geobau.js", "/satelliten.js", "/globus-leinwand.js", "/schiffe.js", "/flugzeuge.js", "/welttour.js", "/lage-immersiv.js", "/vision-show.js", "/vision-show.css", "/livecams.js", "/orte-globus.js", "/windpark.js", "/feinteile.js", "/windrad.js", "/tunnelbau.js", "/solartisch.js", "/bauteil.js", "/globus-staedte.js", "/globus-plus.js", "/globus-fokus.js", "/steckbrief.js", "/sat-worker.js", "/vendor/satellite.min.js", "/agenten.js", "/energie.js", "/webseiten.js", "/vision.js", "/fotograf.js", "/lauschmodus.js", "/higgsfield.js", "/stimmgeraet.js", "/schnitt.js", "/markt.css", "/markt.js", "/trading-suite-ui.js", "/marktplus.js", "/kursfenster.js", "/kursansage.js", "/marktshow.js", "/webvergleich.js", "/wikifund.js", "/vendor/RGBELoader.js", "/fotostudio.js", "/vendor/studio.hdr", "/zerleger.js", "/autostudio.js", "/vendor/GLTFExporter.js", "/erfinder.js", "/werkstatt.js", "/werkstatt-quellen.js", "/erweiterungszentrum.js", "/werkstatt-plus-ui.js", "/werkstatt-werkzeuge.js", "/engine3d.js", "/zerlegelabor.js", "/sport.js", "/lage-ebenen.js", "/zentralen.js", "/uhr.js", "/anlagenplaner.js", "/alexa.js", "/land.js", "/dienste.js", "/aktiv.js", "/postfach.js", "/syscheck.js", "/systemzentrale.js", "/gehirn.js", "/einstellungen-plus.js", "/einstellungen-neu.js", "/fernseher.js", "/sicherung.js", "/update-balken.js", "/auftrag-balken.js", "/dokumente.js", "/grossauftrag.js", "/cockpit.js", "/cockpit-gedaechtnis.js", "/cockpit-agenten.js", "/cockpit-welt.js", "/cockpit-alltag.js", "/cockpit-arzt.js", "/cockpit-denken.js", "/cockpit-firma.js", "/cockpit-labor.js", "/cockpit-forschung.js", "/cockpit-zwilling.js", "/cockpit-steuerung.js", "/cockpit-meintag.js", "/cockpit-omniverse.js", "/archiv.js", "/logbuch.js", "/wachstum.js", "/zentrale.js", "/oekosystem.js", "/spiele.js", "/routen.js", "/helfer.js", "/werkzeugkasten.js", "/oeffentlich.js", "/vendor/qrcode.js", "/kuehlschrank.js", "/profil.js", "/kennenlernen.js", "/stimmen.js", "/glocke.js", "/dauerwaechter.js", "/dokwissen.js", "/apple.js", "/konten.js", "/appzentrale.js", "/hoeren.js", "/whisper-ohr.js", "/klatschen.js", "/wache.js", "/kern.js", "/beamer.js", "/lernen.js", "/kaufberater.js", "/gegenrede.js", "/ideen.js", "/wunschliste.js", "/vorschlaege.js", "/sternideen.js", "/datenbank.js", "/klangbild.js", "/klangraum.js", "/vollbild.js", "/hud.js", "/status-ring.js", "/face.js", "/gesicht-haushalt.js", "/face2d.js", "/vendor/three.min.js", "/vendor/GLTFLoader.js", "/buero.js", "/vendor/three-extras.js", "/vendor/roboter.glb", "/vendor/head.glb", "/manifest.webmanifest", "/icon.svg", "/icon-180.png", "/icon-192.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

// v10.0.0 Schneller Start: Wenn das Netz hängt (Mac schläft, Tailscale langsam), zeigt die App nach kurzer Wartezeit
// die gespeicherte Fassung statt einer weißen Seite. Die Netz-Antwort ersetzt den Speicher trotzdem im Hintergrund.
function mitFrist(anfrage, ms, schluessel) {
  const netz = fetch(anfrage).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(schluessel || anfrage, copy)); }
    return res;
  });
  const gespeichert = new Promise((ok) => setTimeout(() => caches.match(schluessel || anfrage).then(ok), ms));
  return Promise.race([netz.catch(() => caches.match(schluessel || anfrage)), gespeichert.then((r) => r || netz)])
    .then((r) => r || netz);
}
// Offline-Speicher für die Startseite: nur harmlose Anzeige-Daten (Wetter, Erinnerungen, Oberflächen-Einstellungen; der Status bleibt immer echt).
// Erst Netz (max. 4 s), sonst die letzte gespeicherte Antwort mit Kennzeichen „X-Friday-Offline“.
const OFFLINE_API = /^\/api\/(weather|reminders|einstellungen\/oberflaeche)$/;
function apiOffline(e, url) {
  const schluessel = new Request(url.origin + url.pathname);
  const alt = () => caches.match(schluessel).then((r) => {
    if (!r) return Response.json({ error: "Offline" }, { status: 503 });
    const h = new Headers(r.headers); h.set("X-Friday-Offline", "1");
    return r.blob().then((b) => new Response(b, { status: 200, headers: h }));
  });
  const netz = fetch(e.request).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(schluessel, copy)); }
    return res;
  });
  return Promise.race([netz, new Promise((_, nein) => setTimeout(() => nein(new Error("frist")), 4000))]).catch(alt);
}

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method === "GET" && url.origin === self.location.origin && OFFLINE_API.test(url.pathname) && !url.search) {
    e.respondWith(apiOffline(e, url));
    return;
  }
  // /datei/ = private Dateien aus der Dateisuche (z. B. Lohnabrechnungen): nie im App-Speicher ablegen.
  if (e.request.method !== "GET" || url.pathname.startsWith("/api/") || url.pathname.startsWith("/datei/")) return;
  // Videos/Audio (z. B. Stimmungs-Sound-Videos von Wikimedia) nicht anfassen: die laden stückweise (Range) und wären zu groß für den Speicher.
  if (e.request.destination === "video" || e.request.destination === "audio" || e.request.headers.has("range")) return;
  // 3D-Welt (v7.2.0): Cesium lädt tausende Gelände-/Bild-/Gebäude-Kacheln – nie in den App-Speicher (würde ihn sprengen).
  if (/(^|\.)(cesium\.com|virtualearth\.net|tile\.googleapis\.com)$/.test(url.hostname) || url.pathname.includes("/npm/cesium@")) return;
  // Startseite und eigene Dateien: Netz, aber nach 2,5 s ohne Antwort die gespeicherte Fassung (schneller Start).
  if (url.origin === self.location.origin && (e.request.mode === "navigate" || SHELL.includes(url.pathname))) {
    e.respondWith(mitFrist(e.request, 2500, e.request.mode === "navigate" && (url.pathname === "/" || url.pathname === "/index.html") ? "/index.html" : undefined));
    return;
  }
  // Erst Netz, bei Ausfall die gespeicherte Version.
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request)),
  );
});
