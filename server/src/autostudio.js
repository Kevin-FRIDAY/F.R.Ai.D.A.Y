// v1.136.0 Auto-Studio: Fridays eigene Auto-Datenbank für die Werkstatt.
// Kevin wollte Autos wie auf den KI-Bildern aus TikTok: Seitenansicht im hellen Studio mit Spiegelboden,
// echte Markenfarben und dazu die Daten (Motor, PS, 0–100, Spitze) – gern als ganze Modellreihe.
// Alles ohne Claude: die Daten stehen hier, das Dashboard (dashboard/autostudio.js) baut die Autos selbst.
// Werte: Herstellerangaben (gerundet, je nach Ausstattung/Modelljahr leicht anders). Logos werden NICHT
// nachgebaut – nur Schriftzug in Markenfarben.

// Karosserie-Arten, die dashboard/autostudio.js kennt:
// coupe, limousine, sportback, kombi, schraeg, suv, suvcoupe, gelaende, elfer
const M = (id, name, motor, ps, null100, spitze, karosserie, masse, farbe, extra = {}) => ({ id, name, motor, ps, null100, spitze, karosserie, ...masse, farbe, ...extra });
const mm = (laenge, hoehe, radstand, rad = 0.36, breite = 1.9) => ({ laenge, hoehe, radstand, rad, breite });

export const MARKEN = [
  {
    id: "bmw-m", familie: "bmw", marke: "BMW", reihe: "M", titel: "BMW M",
    // Die drei M-Farben als Streifen (keine Nachbildung des Logos).
    akzent: ["#1c69d4", "#3b2a8f", "#e4202c"], bremse: "#1f56d6", schrift: "#111318",
    begriffe: ["bmw m", "m modelle", "m-modelle", "m reihe", "m-reihe", "bmw m gmbh", "m power"],
    modelle: [
      M("bmw-m2", "M2", "3.0 l Reihensechser TwinPower Turbo", 480, 4.0, "250 km/h (285 mit M Driver's Package)", "coupe", mm(4.58, 1.40, 2.75, 0.355, 1.89), "#14161b", { muster: /\bm ?2\b/ }),
      M("bmw-m3-touring", "M3 Touring", "3.0 l Reihensechser TwinPower Turbo", 530, 3.6, "250 km/h (280 mit M Driver's Package)", "kombi", mm(4.81, 1.44, 2.86, 0.36, 1.90), "#14161b", { zusatz: "Competition M xDrive", muster: /\bm ?3\b.*touring|touring.*\bm ?3\b/ }),
      M("bmw-m3", "M3 Limousine", "3.0 l Reihensechser TwinPower Turbo", 530, 3.5, "250 km/h (290 mit M Driver's Package)", "limousine", mm(4.80, 1.43, 2.86, 0.36, 1.90), "#14161b", { zusatz: "Competition M xDrive", ohne: ["touring"], muster: /\bm ?3\b/, inReihe: false }),
      M("bmw-m4", "M4", "3.0 l Reihensechser TwinPower Turbo", 530, 3.5, "250 km/h (290 mit M Driver's Package)", "coupe", mm(4.80, 1.39, 2.86, 0.36, 1.89), "#14161b", { zusatz: "Competition Coupé M xDrive", muster: /\bm ?4\b/ }),
      M("bmw-m5", "M5", "4.4 l V8 TwinPower Turbo, Plug-in-Hybrid", 727, 3.5, "250 km/h (305 mit M Driver's Package)", "limousine", mm(5.10, 1.51, 3.01, 0.37, 1.97), "#14161b", { muster: /\bm ?5\b/ }),
      M("bmw-m8", "M8", "4.4 l V8 TwinPower Turbo", 625, 3.2, "250 km/h (305 mit M Driver's Package)", "coupe", mm(4.87, 1.36, 2.83, 0.36, 1.91), "#14161b", { zusatz: "Competition Coupé", muster: /\bm ?8\b/ }),
      M("bmw-x5m", "X5 M", "4.4 l V8 TwinPower Turbo, Mildhybrid", 625, 3.8, "250 km/h (290 mit M Driver's Package)", "suv", mm(4.94, 1.75, 2.97, 0.40, 2.02), "#14161b", { zusatz: "Competition", muster: /\bx ?5 ?m\b/ }),
    ],
  },
  {
    id: "amg", familie: "mercedes", marke: "Mercedes-AMG", reihe: "AMG", titel: "Mercedes-AMG",
    akzent: ["#d40f2a"], bremse: "#d40f2a", schrift: "#111318",
    begriffe: ["amg", "mercedes amg", "mercedes-amg", "amg modelle"],
    modelle: [
      M("amg-a45s", "A 45 S", "2.0 l Vierzylinder Turbo", 421, 3.9, "270 km/h", "schraeg", mm(4.45, 1.41, 2.73, 0.35, 1.85), "#8d939b", { zusatz: "4MATIC+", muster: /\ba ?45\b/ }),
      M("amg-c63s", "C 63 S", "2.0 l Vierzylinder Turbo, Plug-in-Hybrid", 680, 3.4, "280 km/h (mit Paket)", "limousine", mm(4.83, 1.45, 2.87, 0.36, 1.90), "#8e0f1d", { zusatz: "E PERFORMANCE", muster: /\bc ?63\b/ }),
      M("amg-gt63s", "GT 63 S", "4.0 l V8 Biturbo", 639, 3.2, "315 km/h", "sportback", mm(5.05, 1.45, 2.95, 0.37, 1.95), "#14161b", { zusatz: "4-Türer Coupé", bremse: "#d8a21c", muster: /\bgt ?63 ?s\b|4-?t[üu]rer/ }),
      M("amg-gt63", "GT 63 Coupé", "4.0 l V8 Biturbo", 585, 3.2, "315 km/h", "coupe", mm(4.73, 1.35, 2.70, 0.36, 1.98), "#e8b21a", { zusatz: "4MATIC+", inReihe: false, muster: /\bamg gt\b|\bgt ?63\b/ }),
      M("amg-gle63s", "GLE 63 S", "4.0 l V8 Biturbo, Mildhybrid", 612, 3.8, "280 km/h (mit Paket)", "suv", mm(4.96, 1.77, 2.99, 0.40, 2.01), "#16264f", { zusatz: "4MATIC+", muster: /\bgle ?63\b/ }),
      M("amg-g63", "G 63", "4.0 l V8 Biturbo, Mildhybrid", 585, 4.4, "220 km/h (240 mit Paket)", "gelaende", mm(4.87, 1.97, 2.89, 0.41, 1.98), "#14161b", { muster: /\bg ?63\b|\bg ?klasse\b/ }),
    ],
  },
  {
    id: "vw-r", familie: "vw", marke: "Volkswagen", reihe: "R", titel: "Volkswagen R",
    akzent: ["#1d5be0"], bremse: "#1d5be0", schrift: "#0e1a33",
    begriffe: ["vw r", "volkswagen r", "r modelle", "r-modelle", "vw r modelle"],
    modelle: [
      M("vw-golf-r", "Golf R", "2.0 l TSI 4MOTION", 333, 4.6, "250 km/h (270 mit R-Performance)", "schraeg", mm(4.29, 1.46, 2.63, 0.345, 1.79), "#e9ecef", { muster: /\bgolf ?r\b(?!.*variant)/ }),
      M("vw-golf-r-variant", "Golf R Variant", "2.0 l TSI 4MOTION", 333, 4.8, "250 km/h (270 mit R-Performance)", "kombi", mm(4.65, 1.46, 2.67, 0.345, 1.79), "#14161b", { muster: /golf ?r ?variant|golf variant r/ }),
      M("vw-t-roc-r", "T-Roc R", "2.0 l TSI 4MOTION", 300, 4.9, "250 km/h", "suv", mm(4.24, 1.57, 2.59, 0.36, 1.82), "#8d939b", { muster: /t-? ?roc ?r\b/ }),
      M("vw-tiguan-r", "Tiguan R", "2.0 l TSI 4MOTION", 320, 4.9, "250 km/h", "suv", mm(4.52, 1.66, 2.68, 0.37, 1.86), "#1d2a44", { muster: /tiguan ?r\b/ }),
      M("vw-arteon-r", "Arteon R Shooting Brake", "2.0 l TSI 4MOTION", 320, 4.9, "250 km/h", "kombi", mm(4.87, 1.46, 2.84, 0.36, 1.87), "#1d3f8c", { muster: /arteon ?r\b/ }),
      M("vw-touareg-r", "Touareg R", "3.0 l V6 TSI, Plug-in-Hybrid", 462, 5.1, "250 km/h", "suv", mm(4.88, 1.70, 2.90, 0.40, 1.98), "#3a3f46", { zusatz: "eHybrid", muster: /touareg ?r\b/ }),
    ],
  },
  {
    id: "audi-rs", familie: "audi", marke: "Audi", reihe: "RS", titel: "Audi RS",
    akzent: ["#bb0a30"], bremse: "#c8102e", schrift: "#111318",
    begriffe: ["audi rs", "rs modelle", "rs-modelle", "audi sport", "rs reihe", "rs-reihe"],
    modelle: [
      M("audi-rs3", "RS 3", "2.5 l TFSI Fünfzylinder", 400, 3.8, "250 km/h (290 optional)", "limousine", mm(4.54, 1.41, 2.63, 0.35, 1.85), "#14161b", { zusatz: "Limousine", muster: /\brs ?3\b/ }),
      M("audi-rs4", "RS 4 Avant", "2.9 l TFSI V6 Biturbo", 450, 4.1, "250 km/h (290 optional)", "kombi", mm(4.78, 1.42, 2.83, 0.36, 1.87), "#14161b", { muster: /\brs ?4\b/ }),
      M("audi-rs5", "RS 5 Coupé", "2.9 l TFSI V6 Biturbo", 450, 3.9, "250 km/h (280 optional)", "coupe", mm(4.72, 1.37, 2.77, 0.36, 1.86), "#14161b", { muster: /\brs ?5\b/ }),
      M("audi-rs6", "RS 6 Avant", "4.0 l TFSI V8 Biturbo", 630, 3.4, "250 km/h (305 optional)", "kombi", mm(4.99, 1.46, 2.93, 0.37, 1.95), "#14161b", { zusatz: "performance", muster: /\brs ?6\b/ }),
      M("audi-rs7", "RS 7 Sportback", "4.0 l TFSI V8 Biturbo", 630, 3.4, "250 km/h (305 optional)", "sportback", mm(5.01, 1.42, 2.93, 0.37, 1.95), "#14161b", { zusatz: "performance", muster: /\brs ?7\b/ }),
      M("audi-rsq8", "RS Q8", "4.0 l TFSI V8 Biturbo", 640, 3.6, "250 km/h (305 optional)", "suvcoupe", mm(5.01, 1.69, 3.00, 0.40, 2.00), "#14161b", { zusatz: "performance", muster: /\brs ?q ?8\b/ }),
      M("audi-rs-etron-gt", "RS e-tron GT", "Elektro, zwei Motoren", 925, 2.5, "250 km/h", "sportback", mm(4.99, 1.40, 2.90, 0.37, 1.96), "#5d6670", { zusatz: "performance (mit Boost)", muster: /e-? ?tron ?gt/ }),
    ],
  },
  {
    id: "porsche", familie: "porsche", marke: "Porsche", reihe: "", titel: "Porsche",
    akzent: ["#d5001c", "#b39b5a"], bremse: "#e8c21a", schrift: "#111318",
    begriffe: ["porsche", "porsche modelle", "911er", "elfer"],
    modelle: [
      M("porsche-911-carrera", "911 Carrera", "3.0 l Sechszylinder-Boxer Biturbo", 394, 4.1, "294 km/h", "elfer", mm(4.54, 1.30, 2.45, 0.355, 1.85), "#c9ccd1", { bremse: "#1b1d22", foto: ["911 carrera", "992 carrera", "911"], ohne: ["carreragt", "turbo", "gt3", "targa", "cabrio", "rsr", "cup"], muster: /911 ?carrera\b(?! ?gts)|\b911\b(?!.*(gt3|turbo|gts))/ }),
      M("porsche-911-gts", "911 Carrera GTS", "3.6 l Sechszylinder-Boxer, T-Hybrid", 541, 3.0, "312 km/h", "elfer", mm(4.55, 1.30, 2.45, 0.355, 1.85), "#1d4fa8", { foto: ["carrera gts", "911 gts", "992 gts"], ohne: ["cabrio", "targa"], muster: /911.*gts|carrera gts/ }),
      M("porsche-911-gt3", "911 GT3", "4.0 l Sechszylinder-Boxer (Sauger)", 510, 3.4, "311 km/h", "elfer", mm(4.57, 1.28, 2.46, 0.355, 1.85), "#e6e8eb", { fluegel: true, foto: ["911 gt3", "992 gt3", "gt3"], ohne: ["gt3rs", "cup", "gt3r", "rsr", "touring"], muster: /\bgt ?3\b(?! ?rs)/ }),
      M("porsche-911-gt3-rs", "911 GT3 RS", "4.0 l Sechszylinder-Boxer (Sauger)", 525, 3.2, "296 km/h", "elfer", mm(4.57, 1.32, 2.46, 0.36, 1.90), "#e6e8eb", { fluegel: true, foto: ["gt3 rs", "gt3rs"], ohne: ["991", "997", "996"], muster: /\bgt ?3 ?rs\b/ }),
      M("porsche-911-turbo-s", "911 Turbo S", "3.6 l Sechszylinder-Boxer Biturbo, T-Hybrid", 711, 2.5, "322 km/h", "elfer", mm(4.55, 1.30, 2.45, 0.36, 1.90), "#14161b", { foto: ["911 turbo s", "992 turbo s", "911 turbo", "turbo s"], ohne: ["cayenne", "panamera", "taycan", "macan", "930", "964", "993", "996", "997"], muster: /^(?!.*(taycan|cayenne|panamera|macan)).*(911 ?turbo|turbo ?s\b)/ }),
      M("porsche-718-gt4rs", "718 Cayman GT4 RS", "4.0 l Sechszylinder-Boxer (Sauger)", 500, 3.4, "315 km/h", "coupe", mm(4.46, 1.27, 2.48, 0.35, 1.82), "#e8b21a", { fluegel: true, foto: ["gt4 rs", "cayman gt4", "718 gt4"], muster: /\b718\b|cayman|boxster|gt ?4/ }),
      M("porsche-panamera-turbo", "Panamera Turbo E-Hybrid", "4.0 l V8 Biturbo, Plug-in-Hybrid", 680, 3.2, "315 km/h", "sportback", mm(5.05, 1.42, 2.95, 0.38, 1.94), "#16264f", { foto: ["panamera"], ohne: ["970", "sport turismo 2017"], muster: /panamera/ }),
      M("porsche-macan-turbo", "Macan Turbo Electric", "Elektro, zwei Motoren", 639, 3.3, "260 km/h", "suvcoupe", mm(4.78, 1.62, 2.89, 0.39, 1.94), "#5d6670", { zusatz: "mit Launch Control", foto: ["macan"], muster: /macan/ }),
      M("porsche-taycan-turbo-s", "Taycan Turbo S", "Elektro, zwei Motoren", 952, 2.4, "260 km/h", "sportback", mm(4.96, 1.38, 2.90, 0.37, 1.97), "#2a4d3a", { zusatz: "mit Launch Control", foto: ["taycan"], muster: /taycan/ }),
      M("porsche-cayenne-turbo", "Cayenne Turbo E-Hybrid", "4.0 l V8 Biturbo, Plug-in-Hybrid", 739, 3.7, "295 km/h", "suv", mm(4.93, 1.70, 2.90, 0.40, 1.98), "#8d939b", { foto: ["cayenne"], muster: /cayenne/ }),
    ],
  },
  // v9.8.0: Kevin – „nur echte Autos“. Die ganze Datenbank zeigt jetzt echte Fotos (Wikimedia Commons, freie Lizenzen,
  // server/src/autofotos.js). Dazu die normalen Baureihen von BMW, Audi, Mercedes und VW sowie Supersportwagen.
  // foto: Kürzel, von denen eins im Dateinamen des Fotos stehen muss (ohne Leerzeichen), ohne: was nicht drinstehen darf.
  // brauchtMarke: Name allein ist zu allgemein ("296", "Roma", "Model S") → nur mit Markennamen.
  {
    id: "bmw", familie: "bmw", marke: "BMW", reihe: "", titel: "BMW",
    akzent: ["#1c69d4", "#e9ecef"], bremse: "#3a3f46", schrift: "#111318",
    begriffe: ["bmw", "bmw modelle", "bayerische motoren werke"],
    modelle: [
      M("bmw-330i", "330i Limousine", "2.0 l Vierzylinder TwinPower Turbo", 245, 5.8, "250 km/h", "limousine", mm(4.71, 1.44, 2.85, 0.35, 1.83), "#1d3f8c", { foto: ["330i", "3series", "3er"], ohne: ["m3", "touring"], brauchtMarke: true, muster: /\b3er\b|\b3 ?series\b|\b33[05][ie]\b|\b320[di]\b/ }),
      M("bmw-i5", "i5 eDrive40", "Elektro, ein Motor", 340, 6.0, "193 km/h", "limousine", mm(5.06, 1.52, 3.00, 0.37, 1.90), "#8d939b", { foto: ["i5", "5series", "g60"], ohne: ["m5"], brauchtMarke: true, muster: /\b5er\b|\bi ?5\b|\b5 ?series\b|\b5[24]0[di]\b/ }),
      M("bmw-i7", "i7 xDrive60", "Elektro, zwei Motoren", 544, 4.7, "240 km/h", "limousine", mm(5.39, 1.54, 3.22, 0.38, 1.95), "#14161b", { foto: ["i7", "7series", "g70"], brauchtMarke: true, muster: /\b7er\b|\bi ?7\b|\b7 ?series\b|\b7[46]0[di]\b/ }),
      M("bmw-i4", "i4 eDrive40", "Elektro, ein Motor", 340, 5.7, "190 km/h", "sportback", mm(4.78, 1.45, 2.86, 0.36, 1.85), "#e9ecef", { foto: ["i4"], brauchtMarke: true, muster: /\bi ?4\b|gran coup/ }),
      M("bmw-x5", "X5 xDrive40i", "3.0 l Reihensechser TwinPower Turbo, Mildhybrid", 381, 5.4, "250 km/h", "suv", mm(4.94, 1.75, 2.98, 0.40, 2.00), "#3a3f46", { foto: ["x5"], ohne: ["x5m"], brauchtMarke: true, muster: /\bx ?5\b(?! ?m\b)/ }),
      M("bmw-x6", "X6 xDrive40i", "3.0 l Reihensechser TwinPower Turbo, Mildhybrid", 381, 5.4, "250 km/h", "suvcoupe", mm(4.96, 1.70, 2.98, 0.41, 2.00), "#14161b", { foto: ["x6"], ohne: ["x6m"], brauchtMarke: true, muster: /\bx ?6\b(?! ?m\b)|\b6 ?x\b/ }),
      M("bmw-x3", "X3 M50 xDrive", "3.0 l Reihensechser TwinPower Turbo, Mildhybrid", 398, 4.6, "250 km/h", "suv", mm(4.76, 1.66, 2.87, 0.39, 1.92), "#1d3f8c", { foto: ["x3"], ohne: ["x3m"], brauchtMarke: true, muster: /\bx ?3\b(?! ?m\b)/ }),
      M("bmw-x7", "X7 xDrive40i", "3.0 l Reihensechser TwinPower Turbo, Mildhybrid", 381, 5.8, "250 km/h", "suv", mm(5.18, 1.83, 3.11, 0.41, 2.00), "#c9ccd1", { foto: ["x7"], brauchtMarke: true, muster: /\bx ?7\b/ }),
      M("bmw-ix", "iX xDrive60", "Elektro, zwei Motoren", 544, 4.6, "250 km/h", "suv", mm(4.95, 1.70, 3.00, 0.40, 1.97), "#c9ccd1", { foto: ["bmw ix"], brauchtMarke: true, muster: /\bix\b/ }),
      M("bmw-z4", "Z4 M40i", "3.0 l Reihensechser TwinPower Turbo", 340, 4.5, "250 km/h", "coupe", mm(4.32, 1.30, 2.47, 0.35, 1.86), "#8e0f1d", { zusatz: "Roadster", foto: ["z4"], brauchtMarke: true, muster: /\bz ?4\b/ }),
    ],
  },
  {
    id: "audi", familie: "audi", marke: "Audi", reihe: "", titel: "Audi",
    akzent: ["#bb0a30", "#c9ccd1"], bremse: "#3a3f46", schrift: "#111318",
    begriffe: ["audi", "audi modelle"],
    modelle: [
      M("audi-a3", "A3 Sportback", "1.5 l TFSI Vierzylinder", 150, 8.4, "224 km/h", "schraeg", mm(4.35, 1.43, 2.64, 0.34, 1.82), "#c9ccd1", { zusatz: "35 TFSI", foto: ["a3"], ohne: ["rs3", "s3"], brauchtMarke: true, muster: /\ba ?3\b/ }),
      M("audi-a6-etron", "A6 Avant e-tron", "Elektro, zwei Motoren", 367, 5.4, "210 km/h", "kombi", mm(4.93, 1.48, 2.95, 0.37, 1.92), "#5d6670", { zusatz: "performance", foto: ["a6"], ohne: ["rs6", "s6"], brauchtMarke: true, muster: /\ba ?6\b/ }),
      M("audi-a8", "A8 L 60 TFSI e", "3.0 l V6 TFSI, Plug-in-Hybrid", 462, 4.9, "250 km/h", "limousine", mm(5.32, 1.49, 3.13, 0.38, 1.95), "#14161b", { zusatz: "quattro", foto: ["a8"], ohne: ["s8"], brauchtMarke: true, muster: /\ba ?8\b/ }),
      M("audi-q7", "Q7 55 TFSI", "3.0 l V6 TFSI, Mildhybrid", 340, 5.6, "250 km/h", "suv", mm(5.07, 1.74, 3.00, 0.40, 1.97), "#e9ecef", { zusatz: "quattro", foto: ["q7"], ohne: ["sq7"], brauchtMarke: true, muster: /\bq ?7\b/ }),
      M("audi-q8", "Q8 55 TFSI", "3.0 l V6 TFSI, Mildhybrid", 340, 5.6, "250 km/h", "suvcoupe", mm(5.00, 1.70, 3.00, 0.40, 2.00), "#16264f", { zusatz: "quattro", foto: ["q8"], ohne: ["rsq8", "sq8", "etron"], brauchtMarke: true, muster: /(?<!rs |rs|s)\bq ?8\b/ }),
      M("audi-r8", "R8 V10 performance", "5.2 l V10 (Sauger)", 620, 3.1, "331 km/h", "coupe", mm(4.43, 1.24, 2.65, 0.35, 1.94), "#e8b21a", { zusatz: "quattro · bis 2024", foto: ["r8"], ohne: ["lms", "gt3", "gt4"], muster: /\br ?8\b/ }),
    ],
  },
  {
    id: "mercedes", familie: "mercedes", marke: "Mercedes-Benz", reihe: "", titel: "Mercedes-Benz",
    akzent: ["#c9ccd1", "#111318"], bremse: "#3a3f46", schrift: "#111318",
    begriffe: ["mercedes", "mercedes benz", "mercedes-benz", "benz", "daimler"],
    modelle: [
      M("mb-c300", "C 300", "2.0 l Vierzylinder Turbo, Mildhybrid", 258, 6.0, "250 km/h", "limousine", mm(4.75, 1.44, 2.87, 0.35, 1.82), "#c9ccd1", { zusatz: "Limousine", foto: ["c class", "c300", "w206"], ohne: ["c63", "amg"], muster: /\bc ?klasse\b|\bc ?(200|220|300)\b|\bc ?class\b/ }),
      M("mb-e450", "E 450 4MATIC", "3.0 l Reihensechser Turbo, Mildhybrid", 381, 4.5, "250 km/h", "limousine", mm(4.95, 1.47, 2.96, 0.36, 1.88), "#14161b", { foto: ["e class", "w214", "e450"], ohne: ["e63", "amg"], muster: /\be ?klasse\b|\be ?(200|220|300|450)\b|\be ?class\b/ }),
      M("mb-s580", "S 580 4MATIC", "4.0 l V8 Biturbo, Mildhybrid", 503, 4.4, "250 km/h", "limousine", mm(5.29, 1.50, 3.22, 0.38, 1.95), "#14161b", { zusatz: "lang", foto: ["s class", "w223", "s580"], ohne: ["maybach", "amg"], muster: /\bs ?klasse\b|\bs ?(450|500|580)\b|\bs ?class\b/ }),
      M("mb-eqs", "EQS 580 4MATIC", "Elektro, zwei Motoren", 544, 4.4, "210 km/h", "sportback", mm(5.22, 1.51, 3.21, 0.38, 1.93), "#e9ecef", { foto: ["eqs"], ohne: ["suv"], muster: /\beqs\b(?! ?suv)/ }),
      M("mb-gle450", "GLE 450 4MATIC", "3.0 l Reihensechser Turbo, Mildhybrid", 381, 5.6, "250 km/h", "suv", mm(4.92, 1.77, 2.99, 0.40, 2.02), "#8d939b", { foto: ["gle"], ohne: ["gle63", "amg", "coupe"], muster: /\bgle\b(?! ?63)/ }),
      M("mb-g580", "G 580 mit EQ-Technologie", "Elektro, vier Motoren", 587, 4.7, "180 km/h", "gelaende", mm(4.73, 1.99, 2.89, 0.41, 1.98), "#2a4d3a", { foto: ["g580", "eqg", "g class"], ohne: ["g63", "amg"], muster: /\bg ?580\b|\beq ?g\b|elektrische g/ }),
    ],
  },
  {
    id: "vw", familie: "vw", marke: "Volkswagen", reihe: "", titel: "Volkswagen",
    akzent: ["#1d5be0", "#e9ecef"], bremse: "#3a3f46", schrift: "#0e1a33",
    begriffe: ["vw", "volkswagen", "vw modelle", "volkswagen modelle"],
    modelle: [
      M("vw-golf", "Golf eTSI", "1.5 l TSI Vierzylinder, Mildhybrid", 150, 8.5, "224 km/h", "schraeg", mm(4.28, 1.46, 2.62, 0.34, 1.79), "#c9ccd1", { zusatz: "Golf 8", foto: ["golf"], ohne: ["golfr", "gti", "variant", "gtd", "gte"], muster: /\bgolf\b(?! ?(r|gti|variant)\b)/ }),
      M("vw-golf-gti", "Golf GTI", "2.0 l TSI Vierzylinder", 265, 5.9, "250 km/h", "schraeg", mm(4.29, 1.46, 2.63, 0.345, 1.79), "#8e0f1d", { foto: ["golf gti", "gti"], ohne: ["clubsport"], muster: /\bgti\b/ }),
      M("vw-id3", "ID.3 Pro S", "Elektro, ein Motor", 231, 7.9, "160 km/h", "schraeg", mm(4.26, 1.56, 2.77, 0.36, 1.81), "#e9ecef", { foto: ["id3"], muster: /\bid ?3\b/ }),
      M("vw-id4", "ID.4 Pro", "Elektro, ein Motor", 286, 6.7, "180 km/h", "suv", mm(4.58, 1.64, 2.77, 0.38, 1.85), "#1d3f8c", { foto: ["id4"], ohne: ["gtx"], muster: /\bid ?4\b/ }),
      M("vw-id7", "ID.7 Pro S", "Elektro, ein Motor", 286, 6.6, "180 km/h", "sportback", mm(4.96, 1.54, 2.97, 0.37, 1.86), "#5d6670", { foto: ["id7"], muster: /\bid ?7\b/ }),
      M("vw-passat", "Passat Variant", "1.5 l eTSI Vierzylinder, Mildhybrid", 150, 9.3, "224 km/h", "kombi", mm(4.92, 1.50, 2.84, 0.36, 1.85), "#14161b", { foto: ["passat"], brauchtMarke: true, muster: /passat/ }),
      M("vw-tiguan", "Tiguan 2.0 TSI", "2.0 l TSI Vierzylinder, 4MOTION", 265, 5.9, "240 km/h", "suv", mm(4.54, 1.64, 2.68, 0.38, 1.84), "#8d939b", { foto: ["tiguan"], ohne: ["tiguanr", "allspace"], muster: /\btiguan\b(?! ?r\b)/ }),
    ],
  },
  {
    id: "ferrari", familie: "ferrari", marke: "Ferrari", reihe: "", titel: "Ferrari",
    akzent: ["#d40000", "#ffd300"], bremse: "#ffd300", schrift: "#111318",
    begriffe: ["ferrari", "ferrari modelle"],
    modelle: [
      M("ferrari-sf90", "SF90 Stradale", "4.0 l V8 Biturbo, Plug-in-Hybrid", 1000, 2.5, "340 km/h", "coupe", mm(4.71, 1.19, 2.65, 0.36, 1.97), "#d40000", { foto: ["sf90"], ohne: ["spider", "xx"], muster: /\bsf ?90\b/ }),
      M("ferrari-296", "296 GTB", "3.0 l V6 Biturbo, Plug-in-Hybrid", 830, 2.9, "330 km/h", "coupe", mm(4.57, 1.19, 2.60, 0.35, 1.96), "#d40000", { foto: ["296 gtb", "296"], ohne: ["gts", "challenge"], brauchtMarke: true, muster: /\b296\b/ }),
      M("ferrari-12cilindri", "12Cilindri", "6.5 l V12 (Sauger)", 830, 2.9, "340 km/h", "coupe", mm(4.73, 1.29, 2.70, 0.36, 2.18), "#e8b21a", { foto: ["12cilindri"], muster: /12 ?cilindri|dodici/ }),
      M("ferrari-purosangue", "Purosangue", "6.5 l V12 (Sauger)", 725, 3.3, "310 km/h", "suvcoupe", mm(4.97, 1.59, 3.02, 0.40, 2.03), "#16264f", { foto: ["purosangue"], muster: /purosangue/ }),
      M("ferrari-roma", "Roma", "3.9 l V8 Biturbo", 620, 3.4, "320 km/h", "coupe", mm(4.66, 1.30, 2.67, 0.36, 1.97), "#8d939b", { foto: ["ferrari roma"], ohne: ["spider"], brauchtMarke: true, muster: /\broma\b/ }),
      M("ferrari-f80", "F80", "3.0 l V6 Biturbo, Hybrid", 1200, 2.15, "350 km/h", "coupe", mm(4.84, 1.14, 2.67, 0.37, 2.06), "#d40000", { zusatz: "799 Stück", foto: ["ferrari f80", "f80"], ohne: ["bmw", "m3"], brauchtMarke: true, muster: /\bf ?80\b/ }),
    ],
  },
  {
    id: "lamborghini", familie: "lamborghini", marke: "Lamborghini", reihe: "", titel: "Lamborghini",
    akzent: ["#ddb321", "#111318"], bremse: "#ddb321", schrift: "#111318",
    begriffe: ["lamborghini", "lambo", "lamborghini modelle"],
    modelle: [
      M("lambo-revuelto", "Revuelto", "6.5 l V12 (Sauger), Plug-in-Hybrid", 1015, 2.5, "350 km/h", "coupe", mm(4.95, 1.16, 2.78, 0.37, 2.03), "#2a8f3a", { foto: ["revuelto"], muster: /revuelto/ }),
      M("lambo-temerario", "Temerario", "4.0 l V8 Biturbo, Plug-in-Hybrid", 920, 2.7, "343 km/h", "coupe", mm(4.71, 1.20, 2.66, 0.36, 2.00), "#e5621c", { foto: ["temerario"], muster: /temerario/ }),
      M("lambo-huracan-sto", "Huracán STO", "5.2 l V10 (Sauger)", 640, 3.0, "310 km/h", "coupe", mm(4.55, 1.22, 2.62, 0.35, 1.95), "#1d5be0", { fluegel: true, foto: ["huracan sto", "huracan"], ohne: ["gt3", "super trofeo", "supertrofeo", "police"], muster: /hurac[aá]n/ }),
      M("lambo-urus-se", "Urus SE", "4.0 l V8 Biturbo, Plug-in-Hybrid", 800, 3.4, "312 km/h", "suvcoupe", mm(5.12, 1.64, 3.00, 0.41, 2.02), "#e8b21a", { foto: ["urus"], muster: /\burus\b/ }),
    ],
  },
  {
    id: "bugatti", familie: "bugatti", marke: "Bugatti", reihe: "", titel: "Bugatti",
    akzent: ["#1d3f8c", "#111318"], bremse: "#1d3f8c", schrift: "#111318",
    begriffe: ["bugatti", "bugatti modelle"],
    modelle: [
      M("bugatti-tourbillon", "Tourbillon", "8.3 l V16 (Sauger), Hybrid", 1800, 2.0, "445 km/h", "coupe", mm(4.67, 1.19, 2.73, 0.37, 2.05), "#1d3f8c", { zusatz: "250 Stück", foto: ["tourbillon"], muster: /tourbillon/ }),
      M("bugatti-chiron-ss", "Chiron Super Sport", "8.0 l W16 Quad-Turbo", 1600, 2.4, "440 km/h", "coupe", mm(4.64, 1.21, 2.71, 0.37, 2.04), "#14161b", { foto: ["chiron"], muster: /chiron/ }),
      M("bugatti-veyron", "Veyron 16.4", "8.0 l W16 Quad-Turbo", 1001, 2.5, "407 km/h", "coupe", mm(4.46, 1.21, 2.71, 0.36, 2.00), "#8e0f1d", { zusatz: "2005–2015", foto: ["veyron"], muster: /veyron/ }),
    ],
  },
  {
    id: "tesla", familie: "tesla", marke: "Tesla", reihe: "", titel: "Tesla",
    akzent: ["#e82127", "#c9ccd1"], bremse: "#3a3f46", schrift: "#111318",
    begriffe: ["tesla", "tesla modelle"],
    modelle: [
      M("tesla-model-s", "Model S Plaid", "Elektro, drei Motoren", 1020, 2.1, "322 km/h", "sportback", mm(5.02, 1.43, 2.96, 0.37, 1.96), "#e9ecef", { foto: ["model s"], brauchtMarke: true, muster: /model ?s\b/ }),
      M("tesla-model-3", "Model 3 Performance", "Elektro, zwei Motoren", 460, 3.1, "262 km/h", "limousine", mm(4.72, 1.44, 2.88, 0.36, 1.85), "#8e0f1d", { foto: ["model3"], brauchtMarke: true, muster: /model ?3\b/ }),
      M("tesla-model-x", "Model X Plaid", "Elektro, drei Motoren", 1020, 2.6, "262 km/h", "suv", mm(5.06, 1.68, 2.97, 0.39, 2.00), "#14161b", { foto: ["model x"], brauchtMarke: true, muster: /model ?x\b/ }),
      M("tesla-model-y", "Model Y Long Range", "Elektro, zwei Motoren", 514, 4.8, "201 km/h", "suv", mm(4.80, 1.62, 2.89, 0.38, 1.92), "#1d3f8c", { zusatz: "Allradantrieb", foto: ["model y"], brauchtMarke: true, muster: /model ?y\b/ }),
      M("tesla-cybertruck", "Cybertruck Cyberbeast", "Elektro, drei Motoren", 857, 2.7, "209 km/h", "gelaende", mm(5.68, 1.79, 3.81, 0.43, 2.03), "#c9ccd1", { foto: ["cybertruck"], muster: /cyber ?truck|cyberbeast/ }),
    ],
  },
];

// v6.0.0: Frühere Generationen. Echte 3D-Modelle (Sketchfab) zeigen oft ein älteres Auto – z. B. den M5 E34 –,
// dann sollen auch die Daten zu genau diesem Auto passen (nicht 727 PS vom aktuellen Hybrid-M5).
// Werte: Herstellerangaben, gerundet (Serienversion ohne Sondermodelle). von/bis = Baujahre.
const G = (code, von, bis, motor, ps, null100, spitze, laenge, extra = {}) => ({ code, von, bis, motor, ps, null100, spitze, laenge, ...extra });
export const GENERATIONEN = {
  "bmw-m5": [
    G("E28", 1985, 1988, "3.5 l Reihensechser (Saugmotor)", 286, 6.5, "245 km/h", 4.62),
    G("E34", 1988, 1995, "3.6 / 3.8 l Reihensechser (Saugmotor)", 340, 5.9, "250 km/h (abgeregelt)", 4.72, { hinweis: "3.8 l ab 1992 mit 340 PS; 3.6 l bis 1991 mit 315 PS (0–100 in 6,3 s)" }),
    G("E39", 1998, 2003, "4.9 l V8 (Saugmotor)", 400, 5.3, "250 km/h (abgeregelt)", 4.78),
    G("E60", 2005, 2010, "5.0 l V10 (Saugmotor)", 507, 4.7, "250 km/h (305 mit M Driver's Package)", 4.86),
    G("F10", 2011, 2016, "4.4 l V8 TwinPower Turbo", 560, 4.4, "250 km/h (305 mit M Driver's Package)", 4.91),
    G("F90", 2017, 2023, "4.4 l V8 TwinPower Turbo", 600, 3.4, "250 km/h (305 mit M Driver's Package)", 4.97, { hinweis: "Competition: 625 PS, 3,3 s" }),
    G("G90", 2024, 2099, "4.4 l V8 TwinPower Turbo, Plug-in-Hybrid", 727, 3.5, "250 km/h (305 mit M Driver's Package)", 5.10),
  ],
  "bmw-m3": [
    G("E30", 1986, 1991, "2.3 l Vierzylinder (Saugmotor)", 195, 6.7, "235 km/h", 4.35, { hinweis: "Version mit Katalysator; ohne Kat 200 PS, Evo-Modelle bis 238 PS" }),
    G("E36", 1992, 1999, "3.2 l Reihensechser (Saugmotor)", 321, 5.5, "250 km/h (abgeregelt)", 4.43, { hinweis: "bis 1995: 3.0 l mit 286 PS" }),
    G("E46", 2000, 2006, "3.2 l Reihensechser (Saugmotor)", 343, 5.2, "250 km/h (abgeregelt)", 4.49),
    G("E90", 2007, 2013, "4.0 l V8 (Saugmotor)", 420, 4.8, "250 km/h (abgeregelt)", 4.62, { codes: ["e90", "e92", "e93"] }),
    G("F80", 2014, 2018, "3.0 l Reihensechser TwinPower Turbo", 431, 4.1, "250 km/h (280 mit M Driver's Package)", 4.67),
    G("G80", 2021, 2099, "3.0 l Reihensechser TwinPower Turbo", 530, 3.5, "250 km/h (290 mit M Driver's Package)", 4.80, { hinweis: "Competition M xDrive" }),
  ],
  "porsche-911-turbo-s": [
    G("930", 1975, 1989, "3.0 l Sechszylinder-Boxer Turbo", 260, 5.5, "250 km/h", 4.29, { name: "911 Turbo", hinweis: "ab 1978: 3.3 l mit 300 PS" }),
    G("964", 1990, 1994, "3.3 l Sechszylinder-Boxer Turbo", 320, 5.0, "270 km/h", 4.25, { name: "911 Turbo" }),
    G("993", 1995, 1998, "3.6 l Sechszylinder-Boxer Biturbo", 408, 4.5, "290 km/h", 4.25, { name: "911 Turbo" }),
    G("996", 2000, 2005, "3.6 l Sechszylinder-Boxer Biturbo", 420, 4.2, "305 km/h", 4.44, { name: "911 Turbo" }),
    G("997", 2006, 2012, "3.6 l Sechszylinder-Boxer Biturbo", 480, 3.9, "310 km/h", 4.45, { name: "911 Turbo" }),
  ],
};
function genPasst(g, t) {
  const codes = (g.codes || [g.code]).map((c) => c.toLowerCase());
  if (codes.some((c) => new RegExp(`(^|[^a-z0-9])${c}($|[^a-z0-9])`).test(t))) return true;
  const jahr = (t.match(/\b(19[5-9]\d|20[0-3]\d)\b/) || [])[1];
  return Boolean(jahr && Number(jahr) >= g.von && Number(jahr) <= g.bis);
}
/** Generation zu einem Modell aus Text oder Modellnamen ("BMW M5 (E34)", "Porsche 911 Turbo 1975"). */
export function findeGeneration(modellId, text) {
  const t = norm(text);
  return (GENERATIONEN[modellId] || []).find((g) => genPasst(g, t)) || null;
}

const norm = (t) => String(t || "").toLowerCase().replace(/[-_]/g, " ").replace(/ß/g, "ss").replace(/\s+/g, " ").trim();
const zahlDe = (n) => String(n).replace(".", ",");

// Für das Dashboard: ohne RegExp (lassen sich nicht als JSON schicken).
function oeffentlich(marke, modell) {
  const { muster, ...m } = modell;
  return { ...m, bremse: m.bremse || marke.bremse, ...(GENERATIONEN[m.id] ? { generationen: GENERATIONEN[m.id] } : {}) };
}
function markeOeffentlich(marke, nurReihe = true) {
  const { begriffe, modelle, ...rest } = marke;
  return { ...rest, modelle: modelle.filter((m) => !nurReihe || m.inReihe !== false).map((m) => oeffentlich(marke, m)) };
}
export function alleMarken() {
  return MARKEN.map((m) => markeOeffentlich(m, false));
}

const REIHE_WORT = /modell ?reihe|modelle\b|reihe\b|vergleich|vergleiche|alle\b|übersicht|uebersicht|lineup|line up|familie|palette|aufstellung|nebeneinander/;

// Welche Marke ist gemeint? "bmw m" schlägt "bmw", "audi rs" schlägt "audi".
function findeMarke(t) {
  let best = null, len = 0;
  for (const m of MARKEN) {
    for (const b of [m.titel.toLowerCase(), ...m.begriffe]) {
      const re = new RegExp(`(^|[^a-z0-9])${norm(b).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^a-z0-9])`);
      if (re.test(t) && b.length > len) { best = m; len = b.length; }
    }
  }
  return best;
}

// v9.8.0: Marken, die (noch) nicht in der Datenbank stehen. Mit Modellnamen dahinter ("Ford Mustang") zeigt das
// Studio trotzdem echte Fotos und den Wikipedia-Steckbrief – keine gezeichneten Spielzeug-Autos mehr.
// Mehrdeutige Wörter (Jaguar = Tier, Mini, Smart) zählen nur mit Modellnamen dahinter.
const FREMDMARKEN = ["alfa romeo", "aston martin", "bentley", "byd", "cadillac", "chevrolet", "corvette", "citroen", "citroën", "cupra", "dacia", "dodge",
  "fiat", "ford", "genesis", "honda", "hyundai", "jaguar", "jeep", "kia", "koenigsegg", "land rover", "range rover", "lexus", "lotus", "lucid", "maserati",
  "mazda", "mclaren", "mini", "mitsubishi", "nissan", "opel", "pagani", "peugeot", "polestar", "renault", "rimac", "rolls royce", "rolls-royce", "seat",
  "skoda", "škoda", "smart", "subaru", "suzuki", "toyota", "volvo", "xpeng", "nio", "alpine", "gmc", "ram", "lancia", "maybach", "abarth", "ds"];
const FREMD_STOPP = /^(in|im|mit|als|und|oder|bitte|mal|jetzt|von|vom|auf|fuer|für|aus|der|die|das|den|ein|eine|einen|rot|blau|schwarz|weiss|weiß|gelb|grün|gruen|grau|silber|orange|modelle?|reihe|bauen|zeigen|an)$/;
function findeFremd(t) {
  for (const m of FREMDMARKEN) {
    const re = new RegExp(`(^|[^a-z0-9])${m.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} ([a-z0-9äöüé.\\-]+(?: [a-z0-9äöüé.\\-]+){0,2})`);
    const tr = t.match(re);
    if (!tr) continue;
    const worte = [];
    for (const w of tr[2].split(" ")) { if (FREMD_STOPP.test(w)) break; worte.push(w); }
    if (!worte.length) continue;
    const gross = (w) => (/\d/.test(w) && w.length <= 4 ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1));
    const markeName = m.split(/([ -])/).map((w) => (/[ -]/.test(w) ? w : gross(w))).join("");
    return { art: "frei", marke: { id: `frei-${m.replace(/[^a-z]/g, "")}`, marke: markeName, titel: markeName, akzent: ["#ff8a1e"], modelle: [] }, suche: `${markeName} ${worte.map(gross).join(" ")}`, name: worte.map(gross).join(" ") };
  }
  return null;
}

/**
 * Erkennt Autos aus Fridays Datenbank.
 * → { art: "reihe", marke } für "zeig mir die BMW M Modelle", "AMG Vergleich", "Audi RS"
 * → { art: "modell", marke, modell } für "bau mir einen M4", "RS 6 in Rot"
 * → { art: "frei", marke, suche } für Autos ohne Datenbank-Eintrag ("zeig mir einen Ford Mustang") – nur Fotos + Wikipedia
 */
export function findeAuto(text) {
  const t = norm(text);
  if (!t) return null;
  const marke = findeMarke(t);
  // Einzelnes Modell (auch ohne Markennamen: "bau mir einen RS6"). v9.8.0: erst die genannte Marke,
  // dann ihre Schwester-Reihen ("BMW M4" steht in "BMW M", "Audi RS 6" in "Audi RS").
  const kandidaten = marke ? [marke, ...MARKEN.filter((m) => m !== marke && m.familie === marke.familie)] : MARKEN;
  for (const mk of kandidaten) {
    for (const mo of mk.modelle) {
      if (mo.muster && mo.muster.test(t)) {
        if (mo.brauchtMarke && (!marke || marke.familie !== mk.familie) && !/\b(auto|autos|wagen|suv|limousine|kombi)\b/.test(t)) continue; // "296", "Roma", "A3", "Model S" allein sind kein Auto
        // "BMW M3" allein: die Touring-Regel greift nur mit "touring"; sonst Limousine.
        if (REIHE_WORT.test(t) && !/\b(bau|zeig|zeige)\b.*\b(einen|ein|eine|den|die|das)\b/.test(t)) return { art: "reihe", marke: mk, start: mo.id };
        // Mehrdeutige Kürzel ("m2", "g63") nur mit Markenbezug oder Bau-Befehl werten.
        const kurz = /^[a-z] ?\d{1,2}$/.test(mo.name.toLowerCase().split(" ")[0]) && mo.name.length <= 4;
        if (kurz && !marke && t.replace(/ /g, "") !== mo.name.toLowerCase().replace(/ /g, "") && !/\b(bmw|mercedes|amg|audi|auto|wagen|bau|baue|zeig|zeige)\b/.test(t)) continue;
        return { art: "modell", marke: mk, modell: mo, gen: findeGeneration(mo.id, t) };
      }
    }
  }
  const einzeln = /\b(einen|ein|eine|einem)\b/.test(t) && !REIHE_WORT.test(t); // "bau mir einen Porsche" = ein Auto, keine Reihe
  // v9.8.0: "bau mir einen Porsche" → das bekannteste Modell der Marke (erstes der Liste) statt einer Claude-Skizze.
  if (marke && einzeln && marke.begriffe.concat(marke.titel.toLowerCase()).some((b) => t.endsWith(norm(b)))) return { art: "modell", marke, modell: marke.modelle[0], gen: null };
  if (marke && !einzeln && (REIHE_WORT.test(t) || t.replace(/\b(friday|hey|bitte|zeig|zeige|mir|mal|die|der|das|den|von|baue?|bauen|werkstatt|im|in|studio|auto|autos)\b/g, "").trim() === norm(marke.titel) || marke.begriffe.some((b) => t.endsWith(norm(b))))) {
    return { art: "reihe", marke };
  }
  if (!marke) return findeFremd(t);
  return null;
}

// Nur echte Bau-/Zeig-Befehle für die Sprachsteuerung ("Friday, zeig mir die AMG-Modelle").
export function istStudioBefehl(text) {
  const t = norm(text);
  if (!/\b(bau|baue|bauen|zeig|zeige|zeigen|vergleich|vergleiche|stell|stelle|werkstatt|studio|modelle|modellreihe)\b/.test(t)) return null;
  return findeAuto(t);
}

const psSatz = (m) => `${m.ps} PS, null auf hundert in ${zahlDe(m.null100)} Sekunden`;

/** Werkstatt-Plan für das Auto-Studio (ohne Claude). */
// v9.8.1: Das zuletzt gezeigte Auto merken – damit „bau mit dem Auto ein Spiel“ weiß, welches Auto gemeint ist.
let zuletzt = null;
export function letztesAuto(maxAlterMs = 6 * 3600e3) {
  return zuletzt && Date.now() - zuletzt.zeit < maxAlterMs ? zuletzt : null;
}
export function merkeAuto(treffer, farbe = null) {
  if (!treffer?.marke) return;
  const mk = treffer.marke, mo = treffer.modell;
  zuletzt = treffer.art === "modell" && mo
    ? { name: `${mk.marke} ${mo.name}`.replace(/^(BMW|Audi|Mercedes-AMG|Porsche) \1 /, "$1 "), ps: mo.ps, null100: mo.null100, spitze: mo.spitze, karosserie: mo.karosserie, farbe: farbe || mo.farbe, akzent: mk.akzent, zeit: Date.now() }
    : { name: treffer.art === "frei" ? treffer.suche : mk.titel, karosserie: null, farbe: farbe || null, akzent: mk.akzent, zeit: Date.now() };
}

// v10.2.0: Auch ein von Friday erfundenes Auto (autoerfinder.js) ist danach „das Auto“ für Spiel und Film.
export function merkeErfindung(a) {
  if (!a?.voll) return;
  zuletzt = { id: a.id, erfunden: true, name: a.voll, ps: a.ps, null100: a.null100, spitze: a.spitze, karosserie: a.karosserie, farbe: a.farbe, akzent: a.akzent, besonderheiten: a.besonderheiten, zeit: Date.now() };
}

export function studioPlan(treffer, farbe = null) {
  const mk = treffer.marke;
  merkeAuto(treffer, farbe);
  if (treffer.art === "frei") {
    return {
      titel: treffer.suche,
      einleitung: `Sehr gern, Chef. Der ${treffer.suche} – echte Fotos kommen sofort.`,
      steckbrief: { typ: `${mk.marke}`, baujahr: "–", preis: "–", kurz: "Fotos und Steckbrief aus Wikipedia" },
      kennzahlen: [],
      fazit: "",
      schritte: [],
      studio: { art: "frei", marke: { ...mk }, suche: treffer.suche, name: treffer.name, farbe },
    };
  }
  if (treffer.art === "reihe") {
    const reihe = markeOeffentlich(mk);
    const staerkster = [...reihe.modelle].sort((a, b) => b.ps - a.ps)[0];
    const schnellster = [...reihe.modelle].sort((a, b) => a.null100 - b.null100)[0];
    return {
      titel: `${mk.titel} · Modellreihe`,
      einleitung: `Sehr gern, Chef. Die ${mk.titel}-Familie im Studio: ${reihe.modelle.length} Modelle nebeneinander.`,
      steckbrief: { typ: `${mk.marke} · Modellreihe`, baujahr: "aktuell", preis: "–", kurz: `${reihe.modelle.map((m) => m.name).join(", ")}` },
      kennzahlen: [
        { label: "Stärkster", wert: `${staerkster.name} · ${staerkster.ps} PS` },
        { label: "Schnellster 0–100", wert: `${schnellster.name} · ${zahlDe(schnellster.null100)} s` },
      ],
      fazit: `Am stärksten ist der ${staerkster.name} mit ${staerkster.ps} PS, am schnellsten auf hundert der ${schnellster.name} mit ${zahlDe(schnellster.null100)} Sekunden.`,
      schritte: [],
      studio: { art: "reihe", marke: reihe, start: treffer.start || null, farbe },
    };
  }
  const g = treffer.gen;
  const mo = { ...oeffentlich(mk, treffer.modell), ...(g ? { name: g.name || treffer.modell.name, motor: g.motor, ps: g.ps, null100: g.null100, spitze: g.spitze, laenge: g.laenge, zusatz: `${g.code} · ${g.von}–${g.bis > 2090 ? "heute" : g.bis}` } : {}) };
  const name = `${mk.marke === "Mercedes-AMG" ? "Mercedes-AMG" : mk.marke} ${mo.name}`;
  return {
    titel: `${name}${mo.zusatz ? ` ${mo.zusatz}` : ""}`,
    einleitung: `Sehr gern, Chef. Der ${name} im Studio.`,
    steckbrief: { typ: `${mk.marke} · ${mk.titel}`, baujahr: "aktuell", preis: "–", kurz: mo.motor },
    kennzahlen: [
      { label: "Motor", wert: mo.motor },
      { label: "Leistung", wert: `${mo.ps} PS` },
      { label: "0–100 km/h", wert: `${zahlDe(mo.null100)} s` },
      { label: "Spitze", wert: mo.spitze },
      { label: "Länge", wert: `${zahlDe(mo.laenge)} m` },
    ],
    fazit: `${psSatz(mo)}, Spitze ${mo.spitze.replace(/ \(.*\)/, "")}.`,
    schritte: [],
    studio: { art: "modell", marke: markeOeffentlich(mk, false), modell: mo.id, farbe, ...(g ? { gen: g.code } : {}) },
  };
}
