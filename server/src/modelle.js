// Fridays Modell-Bibliothek: echte, fertige 3D-Modelle (glTF/GLB) statt einfacher Grundformen.
//
// - Liegt in ~/Friday-Modelle (außerhalb des Repos, Updates fassen sie nie an).
// - Startmodell: der "Car Concept" von Khronos (CC BY 4.0) wird beim ersten Start geladen.
// - Mit einem kostenlosen Sketchfab-Schlüssel sucht Friday selbst ein passendes, frei herunterladbares
//   Modell ("Lamborghini Huracán", "Boeing 747", "Titanic" …), lädt es herunter und merkt es sich.
//   Urheber und Lizenz werden gespeichert und in der Werkstatt angezeigt (Pflicht bei CC BY).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { get as verbindungHolen, set as verbindungSetzen, clear as verbindungLoeschen, holeJson, passt, norm } from "./verbindungen.js";

export const MODELLE_DIR = process.env.FRIDAY_MODELLE_DIR || path.join(os.homedir(), "Friday-Modelle");
const INDEX = () => path.join(MODELLE_DIR, "modelle.json");
const MAX_BYTES = 60 * 1024 * 1024; // größere Modelle laden auf dem iPhone zu lange
const MAX_BYTES_MAC = 200 * 1024 * 1024; // v12.3.0: nurMac-Modelle aus der festen Bibliothek
const MAX_FACES = 900000;

const STARTMODELLE = [
  {
    id: "khronos-carconcept",
    name: "Car Concept",
    begriffe: ["auto", "sportwagen", "konzeptauto", "car", "concept car", "supersportwagen"],
    art: "sportwagen",
    autor: "Unity Fan / Khronos Group",
    lizenz: "CC BY 4.0",
    link: "https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept",
    url: "https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/CarConcept/glTF-Binary/CarConcept.glb",
    laenge: 4.6,
    beschreibung: "Offizielles glTF-Beispielauto der Khronos Group, gut zum Testen von Lack, Glas und Licht.",
  },
  // v2.5.0: Funde des Werkstatt-Scouts. Poly Haven = CC0 (frei, ohne Namensnennung), kommt als glTF und
  // wird beim Laden zu einer GLB-Datei gepackt. Maße in Metern (Poly Haven modelliert in echter Größe).
  {
    id: "ph-old-drill-press", polyhaven: "old_drill_press", name: "Alte Ständerbohrmaschine",
    begriffe: ["staenderbohrmaschine", "bohrmaschine", "saeulenbohrmaschine", "drill press", "old drill press", "werkstattmaschine"],
    art: "werkzeug", autor: "Poly Haven (Project Lighthouse)", lizenz: "CC0", link: "https://polyhaven.com/a/old_drill_press", masstab: 1,
    beschreibung: "Alte Säulen-Bohrmaschine aus einer Werkstatt, fotorealistische Texturen.", echteGroesse: "ca. 1,05 m hoch",
  },
  {
    id: "ph-old-gas-mask", polyhaven: "old_gas_mask", name: "Alte Gasmaske",
    begriffe: ["gasmaske", "atemschutzmaske", "gas mask", "old gas mask"],
    art: "requisite", autor: "Poly Haven (Project Lighthouse)", lizenz: "CC0", link: "https://polyhaven.com/a/old_gas_mask", masstab: 1,
    beschreibung: "Historische Gasmaske mit Schlauch und Filter, Industrie-Requisite.", echteGroesse: "ca. 1,1 m mit Schlauch",
  },
  {
    id: "ph-medical-tape", polyhaven: "medical_tape", name: "Medizinisches Klebeband",
    begriffe: ["klebeband", "pflaster", "tape", "medical tape", "heftpflaster"],
    art: "requisite", autor: "Poly Haven (Project Lighthouse)", lizenz: "CC0", link: "https://polyhaven.com/a/medical_tape", masstab: 6,
    beschreibung: "Kleine Rolle Heftpflaster. Wird 6-fach vergrößert gezeigt, damit man sie gut sieht.", echteGroesse: "ca. 4,5 cm breit",
  },
  // Sketchfab (CC BY = Namensnennung, steht in der Werkstatt). Download nur mit Kevins Sketchfab-Schlüssel.
  {
    id: "sf-74c6aceed86b4a41aaad3b93afc3e262", sketchfab: "74c6aceed86b4a41aaad3b93afc3e262", name: "Turbofan-Triebwerk",
    begriffe: ["triebwerk", "turbofan", "strahltriebwerk", "duesentriebwerk", "jet engine", "turbofan engine", "flugzeugtriebwerk"],
    art: "maschine", autor: "blenderbirb", lizenz: "CC Attribution", link: "https://sketchfab.com/3d-models/none-74c6aceed86b4a41aaad3b93afc3e262", laenge: 4,
    beschreibung: "Detailliertes Turbofan-Strahltriebwerk (ca. 236.000 Flächen).",
  },
  {
    id: "sf-8568d9d14a994b9cae59499f0dbed21e", sketchfab: "8568d9d14a994b9cae59499f0dbed21e", name: "Porsche 911 Turbo (930, 1975)",
    begriffe: ["porsche 911 turbo", "porsche 930", "911 turbo 1975", "porsche 911 930"],
    art: "sportwagen", autor: "Lionsharp Studios", lizenz: "CC Attribution", link: "https://sketchfab.com/3d-models/none-8568d9d14a994b9cae59499f0dbed21e", laenge: 4.29,
    beschreibung: "Klassischer Porsche 911 Turbo von 1975 (ca. 241.000 Flächen).",
  },
  // v12.3.0: Funde des Werkstatt-Scouts aus dem Ideen-Tresor (24.12.2026) – nur CC BY, höchstens ~320.000 Flächen.
  {
    id: "sf-505241c829c540a4921533000736904e", sketchfab: "505241c829c540a4921533000736904e", name: "Mercedes-Benz 300 SL Flügeltürer",
    begriffe: ["mercedes 300 sl", "300 sl", "fluegeltuerer", "flügeltürer", "gullwing", "mercedes fluegeltuerer", "300sl"], tags: ["car", "mercedes", "gullwing"],
    art: "sportwagen", autor: "Lexyc16", lizenz: "CC Attribution", link: "https://sketchfab.com/3d-models/none-505241c829c540a4921533000736904e", laenge: 4.52,
    beschreibung: "Legendärer Mercedes-Benz 300 SL mit Flügeltüren aus den 1950ern (ca. 96.000 Flächen).",
  },
  {
    id: "sf-48db6facb4b64e99b60f36b8c01185e1", sketchfab: "48db6facb4b64e99b60f36b8c01185e1", name: "Fiat Punto GT (1995)",
    begriffe: ["fiat punto", "punto gt", "fiat punto gt", "punto"], tags: ["car", "fiat"],
    art: "auto", autor: "Lionsharp Studios", lizenz: "CC Attribution", link: "https://sketchfab.com/3d-models/none-48db6facb4b64e99b60f36b8c01185e1", laenge: 3.76,
    beschreibung: "Kleiner Fiat Punto GT von 1995 (ca. 35.000 Flächen).",
  },
  {
    id: "sf-20f9af9b8a404d5cb022ac6fe87f21f5", sketchfab: "20f9af9b8a404d5cb022ac6fe87f21f5", name: "Auto-Paket (Alltagsautos)",
    begriffe: ["autopaket", "auto paket", "alltagsautos", "pkw paket", "car pack", "stadtverkehr"], tags: ["car", "pack"],
    art: "fahrzeugpaket", autor: "Comrade1280", lizenz: "CC Attribution", link: "https://sketchfab.com/3d-models/none-20f9af9b8a404d5cb022ac6fe87f21f5",
    beschreibung: "Mehrere einfache Alltagsautos in einem Paket, gut für Straßen und Stadtszenen (ca. 69.000 Flächen).",
  },
  {
    id: "sf-ba8c9ca82b204222834997996dfc1e1e", sketchfab: "ba8c9ca82b204222834997996dfc1e1e", name: "Kampfjet",
    begriffe: ["kampfjet", "duesenjaeger", "düsenjäger", "jet fighter", "fighter jet"], tags: ["jet", "fighter"],
    art: "kampfjet", autor: "Ameer Studio", lizenz: "CC Attribution", link: "https://sketchfab.com/3d-models/none-ba8c9ca82b204222834997996dfc1e1e", laenge: 19,
    beschreibung: "Moderner Kampfjet, schlichtes Modell (ca. 41.000 Flächen).",
  },
  {
    id: "sf-3403b6f0f47d428eb2dd098f864d9ae1", sketchfab: "3403b6f0f47d428eb2dd098f864d9ae1", name: "Suchoi Su-15TM (Kampfjet)",
    begriffe: ["suchoi su 15", "sukhoi su 15", "su 15", "su15", "suchoi"], tags: ["sukhoi", "fighter", "jet"],
    art: "kampfjet", autor: "Tim Samedov", lizenz: "CC Attribution", link: "https://sketchfab.com/3d-models/none-3403b6f0f47d428eb2dd098f864d9ae1", laenge: 22,
    beschreibung: "Sowjetischer Abfangjäger Suchoi Su-15TM aus den 1970ern (ca. 41.000 Flächen).",
  },
  {
    id: "sf-bed59d60b4c24c528737e3a505e124c5", sketchfab: "bed59d60b4c24c528737e3a505e124c5", name: "Raumstation „Rotor Nexus“",
    begriffe: ["raumstation", "space station", "weltraumstation", "rotor nexus", "sci fi station"], tags: ["space", "station"],
    art: "raumfahrt", autor: "rivetech", lizenz: "CC Attribution", link: "https://sketchfab.com/3d-models/none-bed59d60b4c24c528737e3a505e124c5",
    beschreibung: "Sci-Fi-Raumstation mit drehendem Ring (ca. 21.000 Flächen).",
  },
  {
    id: "sf-f73af15ccc2849098df32f48133cba9b", sketchfab: "f73af15ccc2849098df32f48133cba9b", name: "Alien-Erkundungsfahrzeug",
    begriffe: ["alien explorer", "erkundungsfahrzeug", "alien world explorer", "sci fi fahrzeug", "planeten rover"], tags: ["sci-fi", "explorer"],
    art: "raumfahrt", autor: "Sharon Kunne", lizenz: "CC Attribution", link: "https://sketchfab.com/3d-models/none-f73af15ccc2849098df32f48133cba9b",
    beschreibung: "Sci-Fi-Erkundungsfahrzeug für fremde Planeten (ca. 72.000 Flächen).",
  },
  {
    id: "sf-801d2a245e4a4405a0c2152b35b5e486", sketchfab: "801d2a245e4a4405a0c2152b35b5e486", name: "Zweibein-Roboter",
    begriffe: ["roboter", "zweibein roboter", "biped robot", "laufroboter", "robot"], tags: ["robot"],
    art: "roboter", autor: "Willy Decarpentrie", lizenz: "CC Attribution", link: "https://sketchfab.com/3d-models/none-801d2a245e4a4405a0c2152b35b5e486",
    beschreibung: "Laufender Roboter auf zwei Beinen (ca. 17.000 Flächen).",
  },
  {
    id: "sf-3e0ca3c6fdf14badbb5750220e6ca7ee", sketchfab: "3e0ca3c6fdf14badbb5750220e6ca7ee", name: "Alte Windturbine",
    begriffe: ["windturbine", "alte windturbine", "historisches windrad", "wind turbine"], tags: ["wind", "turbine"],
    art: "maschine", autor: "David Falke", lizenz: "CC Attribution", link: "https://sketchfab.com/3d-models/none-3e0ca3c6fdf14badbb5750220e6ca7ee",
    beschreibung: "Historisches Windrad aus Metall, sehr leicht und schnell geladen (ca. 5.600 Flächen).",
  },
  {
    id: "sf-1d79acb10553424eb1dfda079af880cd", sketchfab: "1d79acb10553424eb1dfda079af880cd", name: "Rostige Flüssigkeitstanks",
    begriffe: ["rostige tanks", "fluessigkeitstanks", "flüssigkeitstanks", "industrietanks", "storage tanks", "industrie tanks"], tags: ["tank", "industrial"],
    art: "requisite", autor: "maxpsr", lizenz: "CC Attribution", link: "https://sketchfab.com/3d-models/none-1d79acb10553424eb1dfda079af880cd",
    beschreibung: "Verrostete Industrie-Tanks mit Rohren (ca. 21.000 Flächen).",
  },
  {
    id: "sf-c2208f5ccc004f1681d27de67fe75799", sketchfab: "c2208f5ccc004f1681d27de67fe75799", name: "Wüstenfelsen (Paket)",
    begriffe: ["felsen", "wuestenfelsen", "wüstenfelsen", "steine", "rocks", "stones", "desert rocks"], tags: ["rocks", "desert"],
    art: "natur", autor: "YadroGames", lizenz: "CC Attribution", link: "https://sketchfab.com/3d-models/none-c2208f5ccc004f1681d27de67fe75799",
    beschreibung: "Paket mit Felsen und Steinen aus der Wüste (ca. 14.000 Flächen).",
  },
  {
    id: "sf-e0209ac5bb684d2d85e5ade96c92d2ff", sketchfab: "e0209ac5bb684d2d85e5ade96c92d2ff", name: "Low-Poly-Stadthäuser",
    begriffe: ["stadthaeuser", "stadthäuser", "low poly stadt", "city buildings", "stadt modell"], tags: ["city", "buildings"],
    art: "gebaeude", autor: "smooth998", lizenz: "CC Attribution", link: "https://sketchfab.com/3d-models/none-e0209ac5bb684d2d85e5ade96c92d2ff",
    beschreibung: "Einfache Low-Poly-Häuser für eine kleine Stadt (ca. 7.000 Flächen).",
  },
  {
    id: "sf-494788a17a7e4c6d9ea62b43e2730607", sketchfab: "494788a17a7e4c6d9ea62b43e2730607", name: "Baumhaus",
    begriffe: ["baumhaus", "tree house", "treehouse"], tags: ["house", "tree"],
    art: "gebaeude", autor: "Grigorii Ischenko", lizenz: "CC Attribution", link: "https://sketchfab.com/3d-models/none-494788a17a7e4c6d9ea62b43e2730607",
    beschreibung: "Gemütliches Baumhaus (ca. 38.000 Flächen).",
  },
  {
    id: "sf-bc4782005e9646fb9e6e18df61bfd28d", sketchfab: "bc4782005e9646fb9e6e18df61bfd28d", name: "Haus am Meer",
    begriffe: ["haus am meer", "sea house", "strandhaus", "haus am wasser"], tags: ["house", "sea"],
    art: "gebaeude", autor: "Alyona Shek", lizenz: "CC Attribution", link: "https://sketchfab.com/3d-models/none-bc4782005e9646fb9e6e18df61bfd28d",
    beschreibung: "Stilisiertes Haus am Meer (ca. 319.000 Flächen, das schwerste der neuen Modelle).",
  },
  {
    id: "sf-6db0b351424141099e30834c6115f40a", sketchfab: "6db0b351424141099e30834c6115f40a", name: "Kleines Iso-Zimmer",
    begriffe: ["iso zimmer", "isometrisches zimmer", "tiny room", "kleines zimmer", "isometric room"], tags: ["room", "isometric"],
    art: "gebaeude", autor: "3DECraft", lizenz: "CC Attribution", link: "https://sketchfab.com/3d-models/none-6db0b351424141099e30834c6115f40a",
    beschreibung: "Kleines Zimmer in isometrischer Ansicht mit Möbeln (ca. 7.000 Flächen).",
  },
  // v12.3.0 (Kevins Wunsch): die übrigen Tresor-Funde NUR AM MAC – zu schwer fürs iPhone oder Lizenz nur für privat.
  // nurMac: Knopf und Laden sind auf dem Handy aus. NonCommercial = nur privat, nie verkaufen/weitergeben.
  {
    id: "sf-508de5c48845456bb033fb267ebe1d1e", sketchfab: "508de5c48845456bb033fb267ebe1d1e", name: "F-22 Raptor", nurMac: true,
    begriffe: ["f 22", "f22", "f 22 raptor", "raptor"], tags: ["f-22", "fighter", "jet"],
    art: "kampfjet", autor: "bohmerang", lizenz: "CC Attribution-NonCommercial-ShareAlike", link: "https://sketchfab.com/3d-models/none-508de5c48845456bb033fb267ebe1d1e", laenge: 18.9,
    beschreibung: "US-Tarnkappenjäger F-22 Raptor (ca. 41.000 Flächen).",
  },
  {
    id: "sf-59995d6f34ba4bb7990195be3a745fc5", sketchfab: "59995d6f34ba4bb7990195be3a745fc5", name: "Suchoi Su-57 (Kampfjet)", nurMac: true,
    begriffe: ["su 57", "su57", "suchoi su 57", "sukhoi su 57", "felon"], tags: ["sukhoi", "fighter", "jet"],
    art: "kampfjet", autor: "bohmerang", lizenz: "CC Attribution-NonCommercial-ShareAlike", link: "https://sketchfab.com/3d-models/none-59995d6f34ba4bb7990195be3a745fc5", laenge: 20.1,
    beschreibung: "Russischer Tarnkappenjäger Su-57 (ca. 32.000 Flächen).",
  },
  {
    id: "sf-2b509d1bce104224b147c81757f6f43a", sketchfab: "2b509d1bce104224b147c81757f6f43a", name: "Chevrolet Corvette C7", nurMac: true,
    begriffe: ["corvette", "corvette c7", "chevrolet corvette", "c7 corvette"], tags: ["car", "chevrolet", "corvette"],
    art: "sportwagen", autor: "Martin Trafas", lizenz: "CC Attribution", link: "https://sketchfab.com/3d-models/none-2b509d1bce104224b147c81757f6f43a", laenge: 4.49,
    beschreibung: "Chevrolet Corvette der siebten Generation, sehr detailliert (ca. 1,07 Mio. Flächen).",
  },
  {
    id: "sf-914bbca2f7f54783a00062a695bae0ea", sketchfab: "914bbca2f7f54783a00062a695bae0ea", name: "Lamborghini Urus (Tuning)", nurMac: true,
    begriffe: ["urus", "lamborghini urus", "urus absolut"], tags: ["car", "lamborghini", "suv"],
    art: "suv", autor: "SDC PERFORMANCE", lizenz: "CC Attribution-NonCommercial", link: "https://sketchfab.com/3d-models/none-914bbca2f7f54783a00062a695bae0ea", laenge: 5.11,
    beschreibung: "Getunter Lamborghini Urus, sehr detailliert (ca. 1,26 Mio. Flächen).",
  },
  {
    id: "sf-8fa21fe97a6042a2a09e0b09fd546b91", sketchfab: "8fa21fe97a6042a2a09e0b09fd546b91", name: "BMW M3 E30 (1986)", nurMac: true,
    begriffe: ["bmw m3 e30", "m3 e30", "e30", "bmw e30"], tags: ["car", "bmw"],
    art: "sportwagen", autor: "Lexyc16", lizenz: "CC Attribution-NonCommercial", link: "https://sketchfab.com/3d-models/none-8fa21fe97a6042a2a09e0b09fd546b91", laenge: 4.35,
    beschreibung: "Klassischer BMW M3 Coupé der Baureihe E30 (ca. 272.000 Flächen).",
  },
  {
    id: "sf-8810e677eca543a6b840cf67dd064aa4", sketchfab: "8810e677eca543a6b840cf67dd064aa4", name: "Nissan Skyline GT-R (R32)", nurMac: true,
    begriffe: ["skyline", "skyline r32", "nissan skyline", "gt r r32", "r32"], tags: ["car", "nissan", "skyline"],
    art: "sportwagen", autor: "Lexyc16", lizenz: "CC Attribution-NonCommercial", link: "https://sketchfab.com/3d-models/none-8810e677eca543a6b840cf67dd064aa4", laenge: 4.55,
    beschreibung: "Nissan Skyline GT-R R32 (ca. 25.000 Flächen).",
  },
  {
    id: "sf-081cf9a708bb4b8b8f14d55b56ffdfe9", sketchfab: "081cf9a708bb4b8b8f14d55b56ffdfe9", name: "Porsche 911 Turbo S", nurMac: true,
    begriffe: ["porsche 911 turbo s", "911 turbo s", "porsche turbo s"], tags: ["car", "porsche"],
    art: "sportwagen", autor: "3D Cars Studio", lizenz: "CC Attribution-NonCommercial-ShareAlike", link: "https://sketchfab.com/3d-models/none-081cf9a708bb4b8b8f14d55b56ffdfe9", laenge: 4.54,
    beschreibung: "Moderner Porsche 911 Turbo S (ca. 539.000 Flächen).",
  },
  {
    id: "sf-c6d865257d344523be373f543323ae18", sketchfab: "c6d865257d344523be373f543323ae18", name: "DeLorean DMC-12 Zeitmaschine", nurMac: true,
    begriffe: ["delorean", "dmc 12", "zeitmaschine", "delorean zeitmaschine"], tags: ["car", "delorean"],
    art: "sportwagen", autor: "Ddiaz Design", lizenz: "CC Attribution-NonCommercial-ShareAlike", link: "https://sketchfab.com/3d-models/none-c6d865257d344523be373f543323ae18", laenge: 4.21,
    beschreibung: "DeLorean DMC-12 als Zeitmaschine (ca. 462.000 Flächen).",
  },
  {
    id: "sf-580639479363467a9ad6f6f3f7e515dc", sketchfab: "580639479363467a9ad6f6f3f7e515dc", name: "Sci-Fi-Dreirad „Ion“", nurMac: true,
    begriffe: ["ion dreirad", "sci fi motorrad", "ion tricycle", "sci fi dreirad"], tags: ["motorcycle", "sci-fi"],
    art: "motorrad", autor: "ill_drakon", lizenz: "CC Attribution-NonCommercial-ShareAlike", link: "https://sketchfab.com/3d-models/none-580639479363467a9ad6f6f3f7e515dc",
    beschreibung: "Futuristisches Dreirad-Motorrad, 3D-druckbar (ca. 1,03 Mio. Flächen).",
  },
  {
    id: "sf-c6c91c73e93444f4b72d6c24db778e73", sketchfab: "c6c91c73e93444f4b72d6c24db778e73", name: "Raumschiff „Chernovan Nemesis“", nurMac: true,
    begriffe: ["chernovan", "nemesis", "chernovan nemesis", "sci fi raumschiff"], tags: ["spaceship", "sci-fi"],
    art: "raumfahrt", autor: "Swiss_Fox", lizenz: "CC Attribution-NonCommercial", link: "https://sketchfab.com/3d-models/none-c6c91c73e93444f4b72d6c24db778e73",
    beschreibung: "Sci-Fi-Raumschiff (ca. 27.000 Flächen).",
  },
  {
    id: "sf-a85d3a2c93d6449f8634e2ec89bb237d", sketchfab: "a85d3a2c93d6449f8634e2ec89bb237d", name: "Sci-Fi-Szene „NOTFreedom“", nurMac: true,
    begriffe: ["notfreedom", "not freedom"], tags: ["sci-fi", "scene"],
    art: "szene", autor: "peregarin", lizenz: "CC Attribution-NonCommercial", link: "https://sketchfab.com/3d-models/none-a85d3a2c93d6449f8634e2ec89bb237d",
    beschreibung: "Große Sci-Fi-Szene (ca. 399.000 Flächen).",
  },
  {
    id: "sf-9c5f775f4c4b447496c9846ce7638b4b", sketchfab: "9c5f775f4c4b447496c9846ce7638b4b", name: "Getriebe (Propellerturbine)", nurMac: true,
    begriffe: ["getriebe", "propellerturbine", "gearbox", "turbinengetriebe", "propeller getriebe"], tags: ["gearbox", "turbine"],
    art: "maschine", autor: "T-FLEX CAD ST (Free)", lizenz: "CC Attribution", link: "https://sketchfab.com/3d-models/none-9c5f775f4c4b447496c9846ce7638b4b",
    beschreibung: "Getriebe einer Propellerturbine aus einem CAD-Programm (ca. 649.000 Flächen).",
  },
  {
    id: "sf-3a794d46f6ce41658eb911abbdcd530b", sketchfab: "3a794d46f6ce41658eb911abbdcd530b", name: "Verrostete Maschinen", nurMac: true,
    begriffe: ["verrostete maschinen", "rostige maschinen", "corroded machinery", "alte maschinen"], tags: ["machinery", "industrial"],
    art: "requisite", autor: "Renafox", lizenz: "CC Attribution-NonCommercial-ShareAlike", link: "https://sketchfab.com/3d-models/none-3a794d46f6ce41658eb911abbdcd530b",
    beschreibung: "Verrostete Industrie-Maschinen (ca. 18.000 Flächen).",
  },
  {
    id: "sf-d471ea8c6235457b8e131842e2cf3783", sketchfab: "d471ea8c6235457b8e131842e2cf3783", name: "DJI-FPV-Drohne", nurMac: true,
    begriffe: ["dji fpv", "fpv drohne", "dji drohne", "renndrohne"], tags: ["drone", "dji"],
    art: "drohne", autor: "SDC PERFORMANCE", lizenz: "CC Attribution", link: "https://sketchfab.com/3d-models/none-d471ea8c6235457b8e131842e2cf3783",
    beschreibung: "Schnelle FPV-Drohne von DJI (ca. 430.000 Flächen).",
  },
  {
    id: "sf-6bc6e70b2c6b467d95f4d7e1756e116f", sketchfab: "6bc6e70b2c6b467d95f4d7e1756e116f", name: "Flammenwerfer-Drohne", nurMac: true,
    begriffe: ["flammenwerfer drohne", "flamethrower drone"], tags: ["drone", "sci-fi"],
    art: "drohne", autor: "Jonas Prunskus", lizenz: "CC Attribution", link: "https://sketchfab.com/3d-models/none-6bc6e70b2c6b467d95f4d7e1756e116f",
    beschreibung: "Sci-Fi-Drohne mit Flammenwerfer (ca. 166.000 Flächen).",
  },
  {
    id: "sf-d63c3e0d97464bc5b2a58cadf35e52f5", sketchfab: "d63c3e0d97464bc5b2a58cadf35e52f5", name: "Gewehr L1A1 SLR", nurMac: true,
    begriffe: ["l1a1", "l1a1 slr", "slr gewehr"], tags: ["rifle"],
    art: "waffe", autor: "Aperture Aerospace", lizenz: "CC Attribution", link: "https://sketchfab.com/3d-models/none-d63c3e0d97464bc5b2a58cadf35e52f5",
    beschreibung: "Historisches Selbstladegewehr L1A1, modular (ca. 53.000 Flächen).",
  },
  {
    id: "sf-8c24d7374ea64bdab1c30f49c69d5ed8", sketchfab: "8c24d7374ea64bdab1c30f49c69d5ed8", name: "Leichtes Maschinengewehr (LMG)", nurMac: true,
    begriffe: ["lmg", "leichtes maschinengewehr"], tags: ["lmg"],
    art: "waffe", autor: "DJMaesen", lizenz: "CC Attribution", link: "https://sketchfab.com/3d-models/none-8c24d7374ea64bdab1c30f49c69d5ed8",
    beschreibung: "Leichtes Maschinengewehr als Spiel-Modell (ca. 27.000 Flächen).",
  },
  {
    id: "sf-e392fc2d7d61449b9b20bfb997171b7b", sketchfab: "e392fc2d7d61449b9b20bfb997171b7b", name: "Sci-Fi-Kunstwerk „Singularity 001“", nurMac: true,
    begriffe: ["singularity", "singularity 001"], tags: ["sci-fi"],
    art: "szene", autor: "Swarmrider", lizenz: "CC Attribution", link: "https://sketchfab.com/3d-models/none-e392fc2d7d61449b9b20bfb997171b7b",
    beschreibung: "Sci-Fi-Kunstwerk (ca. 789.000 Flächen).",
  },
  {
    id: "sf-1a18f6f206b14073884e1a9c31c03cbc", sketchfab: "1a18f6f206b14073884e1a9c31c03cbc", name: "Figur „Soulless“", nurMac: true,
    begriffe: ["soulless"], tags: ["character"],
    art: "figur", autor: "Ali Rahimi", lizenz: "CC Attribution", link: "https://sketchfab.com/3d-models/none-1a18f6f206b14073884e1a9c31c03cbc",
    beschreibung: "Detaillierte Fantasy-Figur (ca. 499.000 Flächen).",
  },
  {
    id: "sf-5092e20e84754029ab1c49848a007639", sketchfab: "5092e20e84754029ab1c49848a007639", name: "Cyber-Comicfigur", nurMac: true,
    begriffe: ["cyber figur", "cyber maedchen", "cyber mädchen", "comicfigur"], tags: ["character", "cartoon"],
    art: "figur", autor: "OSCAR CREATIVO", lizenz: "CC Attribution", link: "https://sketchfab.com/3d-models/none-5092e20e84754029ab1c49848a007639",
    beschreibung: "Comicfigur im Cyber-Stil (ca. 574.000 Flächen, ca. 143 MB).",
  },
  {
    id: "sf-0803d30489984f9883c7cb2647699ab6", sketchfab: "0803d30489984f9883c7cb2647699ab6", name: "Gliederpuppe (Neon)", nurMac: true,
    begriffe: ["gliederpuppe", "puppe", "ball joint doll"], tags: ["doll"],
    art: "figur", autor: "ChamberSu", lizenz: "CC Attribution", link: "https://sketchfab.com/3d-models/none-0803d30489984f9883c7cb2647699ab6",
    beschreibung: "Gliederpuppe als Grundmodell in Neon (ca. 1,36 Mio. Flächen).",
  },
  {
    id: "sf-2f5bb270b50445a9adf4d1c1f581a285", sketchfab: "2f5bb270b50445a9adf4d1c1f581a285", name: "Thron des Wikingerkönigs", nurMac: true,
    begriffe: ["wikinger thron", "thron", "wikingerthron"], tags: ["throne", "viking"],
    art: "requisite", autor: "Machin", lizenz: "CC Attribution-NonCommercial-NoDerivs", link: "https://sketchfab.com/3d-models/none-2f5bb270b50445a9adf4d1c1f581a285",
    beschreibung: "Fotoscan eines Wikinger-Throns (ca. 8.000 Flächen).",
  },
  {
    id: "sf-8754d3a4f1d14f698228723f54c69b6c", sketchfab: "8754d3a4f1d14f698228723f54c69b6c", name: "Felsen in der Wüste (Fotoscan)", nurMac: true,
    begriffe: ["felsen wueste scan", "wuestenfelsen scan", "fotoscan felsen"], tags: ["rocks", "desert"],
    art: "natur", autor: "Machin", lizenz: "CC Attribution-NonCommercial-NoDerivs", link: "https://sketchfab.com/3d-models/none-8754d3a4f1d14f698228723f54c69b6c",
    beschreibung: "Fotoscan von Felsen in der Wüste (ca. 105.000 Flächen).",
  },
  {
    id: "sf-1386c844619e4006a916383158f7ade5", sketchfab: "1386c844619e4006a916383158f7ade5", name: "Feldweg (Fotoscan)", nurMac: true,
    begriffe: ["feldweg", "staubiger weg", "dusty path"], tags: ["path", "scan"],
    art: "natur", autor: "3dhdscan", lizenz: "CC Attribution", link: "https://sketchfab.com/3d-models/none-1386c844619e4006a916383158f7ade5",
    beschreibung: "Fotoscan eines staubigen Feldwegs (ca. 448.000 Flächen).",
  },
  {
    id: "sf-53e0980d555a4af6b921cc00c208e4a3", sketchfab: "53e0980d555a4af6b921cc00c208e4a3", name: "Osaka Innenstadt", nurMac: true,
    begriffe: ["osaka", "osaka innenstadt", "osaka downtown"], tags: ["city", "osaka"],
    art: "gebaeude", autor: "matousekfoto", lizenz: "CC Attribution", link: "https://sketchfab.com/3d-models/none-53e0980d555a4af6b921cc00c208e4a3",
    beschreibung: "Fotoscan eines Stücks Innenstadt von Osaka (ca. 794.000 Flächen).",
  },
  {
    id: "sf-ae5aadde1c6f48a19b32b309417a669b", sketchfab: "ae5aadde1c6f48a19b32b309417a669b", name: "U-Bahn-Station mit R46-Zug", nurMac: true,
    begriffe: ["u bahn station", "ubahnstation", "subway station", "r46"], tags: ["subway", "station"],
    art: "gebaeude", autor: "Alex Murias", lizenz: "CC Attribution", link: "https://sketchfab.com/3d-models/none-ae5aadde1c6f48a19b32b309417a669b",
    beschreibung: "New Yorker U-Bahn-Station mit Zug R46 (ca. 1,11 Mio. Flächen).",
  },
  {
    id: "sf-af9782245c134c21ae0c8df7f57077e6", sketchfab: "af9782245c134c21ae0c8df7f57077e6", name: "Bürohaus", nurMac: true,
    begriffe: ["buerohaus", "bürohaus", "office building", "buerogebaeude"], tags: ["office", "building"],
    art: "gebaeude", autor: "Nikitos & 3130", lizenz: "CC Attribution", link: "https://sketchfab.com/3d-models/none-af9782245c134c21ae0c8df7f57077e6",
    beschreibung: "Modernes Bürogebäude (ca. 645.000 Flächen).",
  },
];
// Absichtlich NICHT dabei: "Wind Turbine" (Sketchfab, 632.000 Flächen, CC BY-SA) – zu schwer fürs iPhone.
// v12.3.0: Schwere Modelle (bis 200 MB) und Lizenzen „nur privat“ stehen mit nurMac: true drin – nur am Mac.

const POLYHAVEN_ERLAUBT = /^https:\/\/dl\.polyhaven\.org\//;
async function holePuffer(url, ms = 60000) {
  const res = await fetch(url, { signal: AbortSignal.timeout(ms) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}
/** Poly-Haven-Modell (1k-Texturen) holen und zu einer GLB packen. */
async function polyhavenGlb(assetId) {
  const r = await holeJson(`https://api.polyhaven.com/files/${encodeURIComponent(assetId)}`, { timeout: 20000 });
  const g = r.data?.gltf?.["1k"]?.gltf;
  if (!r.ok || !g?.url || !POLYHAVEN_ERLAUBT.test(g.url)) throw new Error("Poly Haven liefert keine glTF-Datei.");
  const basis = g.url.slice(0, g.url.lastIndexOf("/") + 1);
  const gltf = JSON.parse((await holePuffer(g.url, 30000)).toString("utf8"));
  const { gltfZuGlb } = await import("./glb-packer.js");
  return gltfZuGlb(gltf, (uri) => {
    const ziel = g.include?.[uri]?.url || basis + uri;
    if (!POLYHAVEN_ERLAUBT.test(ziel)) throw new Error("Fremde Adresse");
    return holePuffer(ziel);
  });
}

function liesIndex() {
  try {
    const d = JSON.parse(fs.readFileSync(INDEX(), "utf8"));
    return Array.isArray(d.modelle) ? d : { modelle: [] };
  } catch {
    return { modelle: [] };
  }
}
function schreibIndex(d) {
  fs.mkdirSync(MODELLE_DIR, { recursive: true });
  const tmp = INDEX() + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(d, null, 2));
  fs.renameSync(tmp, INDEX());
}
const sicher = (id) => String(id || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 80);
const dateiVon = (m) => path.join(MODELLE_DIR, `${sicher(m.id)}.glb`);

export function liste() {
  return liesIndex().modelle.filter((m) => fs.existsSync(dateiVon(m)));
}
export function modellDatei(id) {
  const m = liste().find((x) => x.id === sicher(id));
  return m ? dateiVon(m) : null;
}

// Füllwörter weg: "Friday, bau mir bitte einen roten Lamborghini Huracán" → "lamborghini huracan"
const WEG = new Set("friday hey hallo bitte bau baue bauen entwirf entwerfe zeichne konstruier konstruiere mach erstell erstelle zeig zeige mir uns mal ein eine einen einem einer der die das den dem in werkstatt 3d modell hologramm als von und mit kannst du koenntest echtes echten echte realistisch realistisches neues neuen".split(" "));
const FARBEN = /^(rot|rote|roten|roter|rotes|gelb\w*|blau\w*|gruen\w*|schwarz\w*|weiss\w*|silber\w*|grau\w*|orange\w*|lila|violett\w*)$/;
const ohneAkzent = (t) => String(t || "").replace(/ß/g, "ss").replace(/[äÄ]/g, "ae").replace(/[öÖ]/g, "oe").replace(/[üÜ]/g, "ue").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
export function suchwort(text) {
  return norm(ohneAkzent(text)).split(" ").filter((w) => w && !WEG.has(w) && !FARBEN.test(w)).join(" ").trim();
}

// Deutsch → Englisch für die Suche (Sketchfab ist fast nur englisch beschriftet).
const UEBERSETZT = {
  auto: "car", sportwagen: "sports car", supersportwagen: "supercar", limousine: "sedan car", gelaendewagen: "suv", lkw: "truck", laster: "truck", sattelzug: "semi truck",
  bus: "bus", motorrad: "motorcycle", zug: "train", lokomotive: "locomotive", flugzeug: "airliner airplane", verkehrsflugzeug: "airliner", passagierflugzeug: "airliner",
  kampfjet: "fighter jet", kampfflugzeug: "fighter jet", helikopter: "helicopter", hubschrauber: "helicopter", schiff: "ship", containerschiff: "container ship",
  kreuzfahrtschiff: "cruise ship", frachter: "cargo ship", boot: "boat", motorboot: "motor boat", yacht: "yacht", segelboot: "sailboat", segelyacht: "sailing yacht",
  "u boot": "submarine", uboot: "submarine", rakete: "rocket", panzer: "tank", traktor: "tractor", bagger: "excavator", feuerwehrauto: "fire truck", elektroauto: "electric car",
  flugzeugtraeger: "aircraft carrier", haus: "house", burg: "castle", schloss: "castle", bruecke: "bridge", turm: "tower", raumschiff: "spaceship", roboter: "robot",
};
export function englisch(q) {
  let t = ` ${q} `;
  for (const [de, en] of Object.entries(UEBERSETZT)) t = t.replace(new RegExp(` ${de} `, "g"), ` ${en} `);
  return t.trim();
}

// Wie gut passt ein Modellname zur Suche? Wichtig: alle Suchwörter sollen drinstecken
// ("Container Ship" schlägt "Container" bei der Suche nach "container ship").
function treffer(q, name) {
  const qw = norm(ohneAkzent(q)).split(" ").filter(Boolean), nw = norm(ohneAkzent(name)).split(" ").filter(Boolean);
  if (!qw.length || !nw.length) return 0;
  const gleich = (a, b) => a === b || (a.length > 3 && b.length > 3 && (a.startsWith(b) || b.startsWith(a)));
  const cov = qw.filter((w) => nw.some((x) => gleich(w, x))).length / qw.length;
  const prec = nw.filter((x) => qw.some((w) => gleich(w, x))).length / nw.length;
  return cov * 0.75 + prec * 0.25;
}

// v6.7.0 – Kevin: „ICE 4“ zeigte ein Eis („Ice Cream“). Ein Treffer muss jetzt wirklich passen:
//  1) Kennungen (Zahlen wie 4, 747, 400, A4 → „a“+„4“) müssen ALLE im Modellnamen oder den Schlagwörtern stehen.
//  2) Zur erkannten Art (Zug, Flugzeug, Auto …) muss ein passendes Wort oder die passende Sketchfab-Kategorie da sein.
//  3) Essen, Figuren, Tiere, Spielzeug usw. fliegen bei Fahrzeugen ganz raus.
export const tokens = (t) => norm(ohneAkzent(t)).replace(/([a-z])(\d)/g, "$1 $2").replace(/(\d)([a-z])/g, "$1 $2").split(" ").filter(Boolean);
const STOPP = new Set(["db", "der", "die", "das", "the", "of", "and", "baureihe", "br", "typ", "modell", "model", "version", "serie", "series"]);
export function kennungenPassen(q, name, tags = []) {
  const qt = tokens(q).filter((w) => /^\d+$/.test(w));
  if (!qt.length) return true;
  const nt = new Set([...tokens(name), ...tags.flatMap((x) => tokens(x))]);
  return qt.every((w) => nt.has(w));
}
const ART_WORT = {
  zug: /\b(train|trains|ice|tgv|locomotive|loco|railway|rail|railcar|tram|metro|subway|shinkansen|zug|bahn|eisenbahn|lokomotive|multiple unit|emu|velaro|icx|intercity|high ?speed)\b/,
  flugzeug: /\b(aircraft|airplane|aeroplane|plane|airliner|jet|jetliner|boeing|airbus|jumbo|flugzeug|cessna|embraer|bombardier|concorde)\b/,
  kampfjet: /\b(fighter|jet|aircraft|plane|eurofighter|typhoon|tornado|rafale|gripen|mig|sukhoi|f ?\d+|kampfjet)\b/,
  helikopter: /\b(helicopter|heli|chopper|hubschrauber|rotorcraft|apache|blackhawk|black hawk|chinook)\b/,
  rakete: /\b(rocket|launcher|falcon|saturn|starship|ariane|shuttle|rakete|soyuz|sls)\b/,
  bus: /\b(bus|coach)\b/,
  lkw: /\b(truck|lorry|tractor|semi|lkw|excavator|digger|fire ?truck)\b/,
  motorrad: /\b(motorcycle|motorbike|bike|scooter|moped|ducati|harley|kawasaki|yamaha|honda|bmw|ktm)\b/,
};
const SCHIFF = /\b(ship|boat|vessel|yacht|carrier|cruise|liner|tanker|freighter|ferry|submarine|sub|sailboat|schiff|boot|titanic)\b/;
const AUTO_WORT = /\b(car|cars|auto|sedan|coupe|wagon|avant|estate|suv|hatchback|sportscar|supercar|vehicle|convertible|roadster|limousine)\b/;
for (const a of ["containerschiff", "kreuzfahrtschiff", "motorboot", "segelboot", "uboot"]) ART_WORT[a] = SCHIFF;
const FREMD = /\b(food|ice ?cream|icecream|cream|cake|cupcake|donut|burger|pizza|fruit|candy|dessert|drink|cocktail|coffee|character|anime|chibi|girl|boy|woman|man|people|person|animal|cat|dog|horse|bird|fish|plush|figurine|figure|toy|lego|minecraft|roblox|cartoon|meme|emoji|logo|icon|keychain|skin|fortnite)\b/;
const KAT_FREMD = new Set(["food-drink", "characters-creatures", "animals-pets", "people", "fashion-style", "art-abstract", "nature-plants", "music"]);
const KAT_FAHRZEUG = new Set(["cars-vehicles", "weapons-military", "science-technology"]);
const FAHRZEUG_ARTEN = new Set(["sportwagen", "limousine", "suv", "auto", "coupe", "kombi", "lkw", "bus", "motorrad", "zug", "flugzeug", "kampfjet", "helikopter", "containerschiff", "kreuzfahrtschiff", "motorboot", "segelboot", "uboot", "rakete"]);
/** Passt das Modell zur gewünschten Art? (Name + Schlagwörter + Sketchfab-Kategorien) */
export function artPasst(art, name, tags = [], kategorien = []) {
  if (!art || !FAHRZEUG_ARTEN.has(art)) return true;
  const text = ` ${tokens([name, ...tags].join(" ")).join(" ")} `;
  if (FREMD.test(text) && !/\b(car|train|aircraft|airplane|ship|truck|bus)\b/.test(text)) return false;
  if (kategorien.some((k) => KAT_FREMD.has(k))) return false;
  const wort = ART_WORT[art] || AUTO_WORT;
  if (wort.test(text)) return true;
  if (!tags.length && !kategorien.length) return true; // alte Einträge ohne Schlagwörter: nur die harten Ausschlüsse
  return kategorien.some((k) => KAT_FAHRZEUG.has(k));
}
// Räder gehören zum Auto: Modelle, die ausdrücklich ohne Räder kommen, nehmen wir nicht.
const OHNE_RAEDER = /\b(no|without|ohne) (wheels?|tires?|tyres?|raeder|rader)\b|\bbody ?(only|shell)\b|\bshell only\b|\bbody ?kit\b|\bchassis only\b/;
export const RAD_ARTEN = new Set(["sportwagen", "limousine", "suv", "auto", "coupe", "kombi", "lkw", "bus", "motorrad"]);

// Ist ein (älterer) Bibliotheks-Eintrag für diese Suche glaubwürdig? Alte Downloads hatten zu lockere Treffer
// (Begriff „ice 4“ am Modell „Ice Cream“) – die Begriffe gelten nur noch, wenn auch der Modellname passt.
const radCache = new Map();
function eintragPasst(q, m, art) {
  if (!kennungenPassen(q, m.name, m.tags || [])) return false;
  if (!artPasst(art || m.art, m.name, m.tags || [], m.kategorien || [])) return false;
  if (RAD_ARTEN.has(art || m.art)) {
    if (OHNE_RAEDER.test(norm(m.name))) return false;
    // Ältere Downloads wurden nie auf Räder geprüft → einmal die Datei ansehen (Ergebnis merken).
    if (!m.geprueft) {
      if (!radCache.has(m.id)) { let ok = true; try { ok = hatRaeder(fs.readFileSync(dateiVon(m))); } catch { /* Datei fehlt: liste() filtert */ } radCache.set(m.id, ok); }
      if (!radCache.get(m.id)) return false;
    }
  }
  return true;
}

// Passendes Modell aus der eigenen Bibliothek.
export function findeLokal(text, { art } = {}) {
  const q = suchwort(text);
  if (!q) return null;
  let best = null, score = 0;
  for (const m of liste()) {
    if (m.quelle === "Sketchfab" && !eintragPasst(q, m, art)) continue;
    for (const n of [m.name, ...(m.begriffe || [])]) {
      const s = Math.max(treffer(q, n), passt(q, n));
      if (s > score) { best = m; score = s; }
    }
  }
  return score >= 0.72 ? best : null;
}

// ---------- Sketchfab ----------
export function sketchfabToken() {
  return process.env.SKETCHFAB_API_TOKEN || verbindungHolen("sketchfab").token || "";
}
export function status() {
  const da = new Set(liste().map((m) => m.id));
  const token = Boolean(sketchfabToken());
  // Fehlt ein Startmodell (z. B. frisch nach dem Update), still im Hintergrund nachladen.
  if (STARTMODELLE.some((s) => !da.has(s.id) && (!s.sketchfab || token))) startmodelleLaden().catch(() => {});
  return {
    ordner: MODELLE_DIR, sketchfab: token, konto: verbindungHolen("sketchfab").name || "",
    modelle: liste().map(({ id, name, autor, lizenz, link }) => ({ id, name, autor, lizenz, link })),
    // v2.5.0: feste Bibliothek für das Vorlagen-Fenster (mit Herkunft, damit die Namensnennung sichtbar ist)
    bibliothek: STARTMODELLE.map((s) => ({
      id: s.id, name: s.name, autor: s.autor, lizenz: s.lizenz, link: s.link, art: s.art, nurMac: Boolean(s.nurMac),
      quelle: s.polyhaven ? "Poly Haven" : s.sketchfab ? "Sketchfab" : "Khronos",
      da: da.has(s.id), braucht: !da.has(s.id) && s.sketchfab && !token ? "sketchfab" : "",
    })),
  };
}
/** v12.3.0: Kennungen der festen Bibliothek (für den Tresor-Abgleich der Scout-Funde). */
export function bibliothekIds() {
  return STARTMODELLE.map((s) => s.id);
}
/** Startmodell-Eintrag (für Bau ohne Claude aus dem Vorlagen-Fenster). */
export function startmodell(id) {
  const s = STARTMODELLE.find((x) => x.id === sicher(id));
  const m = s && liste().find((x) => x.id === s.id);
  return m ? { ...m, ...Object.fromEntries(["beschreibung", "echteGroesse", "masstab", "laenge"].filter((k) => s[k] != null).map((k) => [k, s[k]])) } : null;
}
export async function sketchfabVerbinden(token) {
  const t = String(token || "").trim();
  if (!/^[a-zA-Z0-9]{20,64}$/.test(t)) return { ok: false, error: "Das sieht nicht wie ein Sketchfab-API-Schlüssel aus (32 Zeichen, nur Buchstaben und Zahlen)." };
  const r = await holeJson("https://api.sketchfab.com/v3/me", { headers: { Authorization: `Token ${t}` } });
  if (r.netz) return { ok: false, error: "Sketchfab ist gerade nicht erreichbar." };
  if (!r.ok) return { ok: false, error: "Sketchfab kennt diesen Schlüssel nicht. Kopier ihn bitte noch einmal unter sketchfab.com → Einstellungen → Password & API." };
  verbindungSetzen("sketchfab", { token: t, name: r.data?.displayName || r.data?.username || "" });
  return { ok: true, name: r.data?.displayName || r.data?.username || "" };
}
export function sketchfabTrennen() {
  verbindungLoeschen("sketchfab");
  return { ok: true };
}

const TEILE = /\b(wheel|rim|tire|tyre|engine|motor block|interior|seat|steering|cockpit only|dashboard|logo|badge|emblem|key|headlight|taillight|exhaust|spoiler|door|mirror|brake|caliper|piston|gearbox|propeller only|parts?|kit|pack|collection|scene|diorama|garage|showroom|toy|lego|minecraft|cartoon|low ?poly|lowpoly|sketch|wip|blueprint)\b/i;

const AUTO_ARTEN = new Set(["sportwagen", "limousine", "suv", "auto", "coupe", "kombi"]);

export async function sucheSketchfab(text, { art } = {}) {
  const q0 = suchwort(text);
  let q = englisch(q0) || q0;
  if (!q) return [];
  // v6.7.0: Art-Wort dazu („ice 4“ → „ice 4 train“), damit Sketchfab im richtigen Bereich sucht.
  const ART_EN = { zug: "train", flugzeug: "aircraft", kampfjet: "fighter jet", helikopter: "helicopter", rakete: "rocket", bus: "bus", lkw: "truck", motorrad: "motorcycle", containerschiff: "ship", kreuzfahrtschiff: "cruise ship", motorboot: "boat", segelboot: "sailboat", uboot: "submarine" };
  if (ART_EN[art] && !(ART_WORT[art] || AUTO_WORT).test(` ${q} `.replace(/\bice\b/, ""))) q = `${q} ${ART_EN[art]}`;
  const url = `https://api.sketchfab.com/v3/search?type=models&downloadable=true&count=24&q=${encodeURIComponent(q)}`;
  const r = await holeJson(url, { timeout: 15000 });
  if (!r.ok) return [];
  const kandidaten = (r.data?.results || []).map((m) => {
    const glb = m.archives?.glb;
    const name = String(m.name || "");
    const tags = (m.tags || []).map((x) => String(x?.name || x?.slug || x || "")).filter(Boolean).slice(0, 40);
    const kategorien = (m.categories || []).map((x) => String(x?.slug || x?.name || x || "").toLowerCase()).filter(Boolean);
    let s = Math.max(treffer(q, name), treffer(q0, name));
    // v6.7.0: harte Prüfungen – sonst wird aus „ICE 4“ ein Eis
    if (!kennungenPassen(q0, name, tags)) s -= 2;
    if (!artPasst(art, name, tags, kategorien)) s -= 2;
    if (RAD_ARTEN.has(art) && OHNE_RAEDER.test(norm(`${name} ${m.description || ""}`))) s -= 2;
    if (TEILE.test(name)) s -= 0.6;
    if (!glb || !glb.size || glb.size > MAX_BYTES) s -= 2;
    if ((m.faceCount || 0) > MAX_FACES) s -= 0.5;
    if ((m.faceCount || 0) < 3000) s -= 0.3; // sehr grob → wirkt nicht echt
    // v1.175.0: Autos brauchen viele Flächen, sonst wirken sie wieder wie Spielzeug
    if (AUTO_ARTEN.has(art) && (m.faceCount || 0) < 25000) s -= 0.35;
    if (AUTO_ARTEN.has(art) && (m.faceCount || 0) >= 80000) s += 0.08;
    if (/^(cc0|cc ?by(?! ?-?nc)(?! ?-?nd)|cc attribution$)/i.test(String((m.license && (m.license.label || m.license)) || "").trim())) s += 0.05; // frei auch für Weitergabe
    if ((glb?.size || 0) > 30e6) s -= 0.1; // große Dateien laden auf dem iPhone lange
    s += Math.min(0.25, Math.log10(1 + (m.likeCount || 0)) / 12);
    return { uid: m.uid, name, autor: m.user?.displayName || m.user?.username || "", lizenz: (m.license && (m.license.label || m.license)) || "", link: m.viewerUrl, groesse: glb?.size || 0, faces: m.faceCount || 0, score: s, art, tags: tags.slice(0, 15), kategorien };
  });
  // v6.7.0: Schwelle hoch (vorher 0,3 – da reichte „Ice“ aus „Ice Cream“ für „ICE 4“).
  return kandidaten.filter((k) => k.score >= 0.55).sort((a, b) => b.score - a.score);
}

async function herunterladen(k, token) {
  const r = await holeJson(`https://api.sketchfab.com/v3/models/${encodeURIComponent(k.uid)}/download`, { headers: { Authorization: `Token ${token}` }, timeout: 15000 });
  if (r.status === 401 || r.status === 403) throw new Error("Sketchfab lehnt den Schlüssel ab.");
  const url = r.data?.glb?.url;
  if (!r.ok || !url) return null;
  const res = await fetch(url, { signal: AbortSignal.timeout(120000) });
  if (!res.ok) return null;
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > (k.nurMac ? MAX_BYTES_MAC : MAX_BYTES * 1.2) || buf.subarray(0, 4).toString() !== "glTF") return null;
  fs.mkdirSync(MODELLE_DIR, { recursive: true });
  if (RAD_ARTEN.has(k.art) && !hatRaeder(buf)) return null; // v6.7.0: Auto ohne Räder (z. B. Audi A4) → nächstes Modell
  const m = { id: sicher(`sf-${k.uid}`), name: k.name, autor: k.autor, lizenz: k.lizenz, link: k.link, quelle: "Sketchfab", art: k.art || null, tags: k.tags || [], kategorien: k.kategorien || [], geprueft: 2, geladen: new Date().toISOString() };
  fs.writeFileSync(dateiVon(m), buf);
  return m;
}

/**
 * v6.7.0: Hat ein Fahrzeug-Modell Räder? Liest die Namen im GLB (Knoten, Netze, Materialien).
 * Heißt irgendwas wheel/tire/rim/reifen/felge → ja. Sind die Namen nichtssagend („Object_12“), lässt sich nichts
 * sagen → ja (nicht wegwerfen). Gibt es viele sprechende Namen, aber kein einziges Rad → nein.
 */
export function hatRaeder(buf) {
  try {
    if (buf.subarray(0, 4).toString() !== "glTF") return true;
    const len = buf.readUInt32LE(12);
    const json = JSON.parse(buf.subarray(20, 20 + len).toString("utf8"));
    const namen = [...(json.nodes || []), ...(json.meshes || []), ...(json.materials || [])].map((x) => String(x?.name || "")).filter(Boolean);
    const alle = namen.join(" ").toLowerCase();
    if (/wheel|tire|tyre|rim\b|rims\b|reifen|felge|\brad\b|räder|raeder|rueda|roue|ruota|pneu|gomma/.test(alle)) return true;
    const sprechend = namen.filter((n) => !/^(object|mesh|node|material|mat|primitive|root|scene|group|gltf|sketchfab|rootnode|defaultmaterial|lambert|blinn|phong|standard|polysurface|pcube|pcylinder|cylinder|cube|plane|sphere|box|circle|torus|geometry|model|untitled)?[\s_.:-]*\d*([\s_.:-]*\d+)*$/i.test(n.trim()));
    return sprechend.length < 6;
  } catch {
    return true;
  }
}

/** Sucht auf Sketchfab und lädt das beste Modell in die Bibliothek. Liefert den Eintrag oder null. */
export async function holeModell(text, { art, titel } = {}) {
  const token = sketchfabToken();
  if (!token) return null;
  let kandidaten = await sucheSketchfab(titel || text, { art });
  if (!kandidaten.length && titel) kandidaten = await sucheSketchfab(text, { art });
  for (const k of kandidaten.slice(0, 3)) {
    try {
      const m = await herunterladen(k, token);
      if (!m) continue;
      const d = liesIndex();
      m.begriffe = [...new Set([suchwort(text), suchwort(titel || ""), suchwort(k.name)].filter(Boolean))];
      d.modelle = [...d.modelle.filter((x) => x.id !== m.id), m];
      schreibIndex(d);
      return m;
    } catch (err) {
      if (/Schlüssel/.test(err.message)) throw err;
    }
  }
  return null;
}

/** Startmodelle einmalig herunterladen (still im Hintergrund, nur wenn sie fehlen). */
let laedtGerade = null;
export function startmodelleLaden() {
  if (!laedtGerade) laedtGerade = startmodelleLadenIntern().finally(() => { laedtGerade = null; });
  return laedtGerade;
}
async function startmodelleLadenIntern() {
  const d = liesIndex();
  let neu = false;
  const token = sketchfabToken();
  for (const s of STARTMODELLE) {
    if (d.modelle.some((m) => m.id === s.id) && fs.existsSync(dateiVon(s))) continue;
    try {
      const { url, polyhaven, sketchfab, beschreibung, echteGroesse, ...eintrag } = s;
      if (sketchfab) {
        // Sketchfab-Downloads brauchen einen (kostenlosen) Schlüssel – ohne bleibt das Modell weg.
        if (!token) continue;
        const m = await herunterladen({ uid: sketchfab, name: s.name, autor: s.autor, lizenz: s.lizenz, link: s.link, art: s.art, nurMac: s.nurMac }, token);
        if (!m) continue;
        const frisch = liesIndex();
        frisch.modelle = [...frisch.modelle.filter((x) => x.id !== s.id), { ...m, ...eintrag, quelle: "Sketchfab" }];
        schreibIndex(frisch);
        d.modelle = frisch.modelle;
        continue;
      }
      const buf = polyhaven ? await polyhavenGlb(polyhaven) : await holePuffer(url);
      if (buf.subarray(0, 4).toString() !== "glTF" || buf.length > MAX_BYTES) continue;
      fs.mkdirSync(MODELLE_DIR, { recursive: true });
      fs.writeFileSync(dateiVon(s), buf);
      d.modelle = [...d.modelle.filter((m) => m.id !== s.id), { ...eintrag, quelle: polyhaven ? "Poly Haven" : "Khronos glTF Sample Assets" }];
      neu = true;
    } catch { /* später noch einmal */ }
  }
  if (neu) schreibIndex(d);
}

/**
 * v1.175.0 Auto-Studio: echtes Modell für "BMW M4" & Co. Erst die eigene Bibliothek, dann Sketchfab.
 * Antwort: { ok, datei } oder { ok: false, grund: "kein-schluessel" | "nichts-gefunden" | "schluessel-falsch", text }.
 */
export async function autoModell(suche, laenge = null) {
  const q = String(suche || "").trim().slice(0, 120);
  if (!q) return { ok: false, grund: "nichts-gefunden", text: "Welches Auto?" };
  const info = (m) => ({ id: m.id, name: m.name, autor: m.autor || "", lizenz: m.lizenz || "", link: m.link || "", quelle: m.quelle || "", laenge });
  const lokal = findeLokal(q, { art: "sportwagen" });
  if (lokal && lokal.id !== "khronos-carconcept") return { ok: true, datei: info(lokal) };
  if (!sketchfabToken()) return { ok: false, grund: "kein-schluessel", text: "Für echte 3D-Modelle braucht Friday einmalig einen kostenlosen Sketchfab-Schlüssel." };
  try {
    const m = await holeModell(q, { art: "sportwagen", titel: q });
    if (m) return { ok: true, datei: info(m) };
  } catch (err) {
    return { ok: false, grund: "schluessel-falsch", text: err.message };
  }
  return { ok: false, grund: "nichts-gefunden", text: `Auf Sketchfab gibt es gerade kein frei ladbares, detailreiches Modell für „${q}“.` };
}
