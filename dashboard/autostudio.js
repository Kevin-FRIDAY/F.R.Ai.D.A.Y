// F.R.Ai.D.A.Y Auto-Studio (v1.136.0): Autos wie auf Kevins TikTok-Bildern – Seitenansicht im hellen Studio,
// Spiegelboden, Markenfarben, Daten (Motor, PS, 0–100, Spitze) und ganze Modellreihen zum Vergleichen.
// Die Autos baut Friday selbst (keine Dateien, kein Claude): Karosserie als Hülle aus Querschnitten,
// Lack mit Klarlack, getönte Scheiben, Felgen mit Speichen und Bremssätteln in Markenfarbe.
// Logos werden nicht nachgebaut – nur Schriftzug und Farben.
// v9.8.0: Kevin – „nur echte Autos“. Das Studio zeigt jetzt zuerst ECHTE FOTOS (Wikimedia Commons, freie Lizenzen,
// server/src/autofotos.js), auch in der Modellreihe. Fridays gezeichnetes Auto gibt es nur noch auf Wunsch (Knopf 3D)
// und zum Zerlegen; ein echtes 3D-Modell (Bibliothek/Sketchfab) ersetzt es dort wie bisher.
// v17.3.0: Kevin – „Das hat sie doch nicht selbst gebaut“ + „sieht aus wie Spielzeug“. Jetzt baut Friday JEDES Auto selbst
// (sichtbar Schritt für Schritt) und realistischer (Draufsicht, Haube, Dach, Profil-Reifen, Felgen, Gesicht je Marke).
// Fotos sind nur noch „Vorbild“ zum Vergleich, ein fremdes 3D-Modell gibt es nur auf Knopfdruck und klar beschriftet.
(() => {
  "use strict";
  const THREE = window.THREE;
  const $ = (id) => document.getElementById(id);
  const host = $("werkstatt");
  if (!THREE || !host || !window.Friday) return;
  const { escapeHtml } = window.Friday;

  // ---------- Karosserie-Formen (Seitenansicht, u = 0 Heck … 1 Front; Höhen als Anteil der Gesamthöhe) ----------
  // nase: Höhe vorne, haube: Haube an der Frontscheibe, guertel: Fensterunterkante hinten, heck: Heckkante,
  // uRw/uRe/uRf/uWs: Heckscheibe unten, Dach hinten, Dach vorne, Frontscheibe unten; boden: Bodenfreiheit (m).
  const FORMEN = {
    coupe: { nase: 0.45, haube: 0.68, guertel: 0.71, heck: 0.64, uRw: 0.13, uRe: 0.36, uRf: 0.57, uWs: 0.71, boden: 0.12, vorne: 0.45, n: 4.6, bPfosten: false },
    limousine: { nase: 0.49, haube: 0.67, guertel: 0.71, heck: 0.66, uRw: 0.19, uRe: 0.34, uRf: 0.6, uWs: 0.72, boden: 0.13, vorne: 0.46, n: 4.6, bPfosten: true },
    sportback: { nase: 0.47, haube: 0.66, guertel: 0.71, heck: 0.62, uRw: 0.06, uRe: 0.38, uRf: 0.6, uWs: 0.72, boden: 0.12, vorne: 0.46, n: 4.6, bPfosten: true },
    kombi: { nase: 0.49, haube: 0.66, guertel: 0.71, heck: 0.67, uRw: 0.035, uRe: 0.13, dachFall: 0.045, uRf: 0.61, uWs: 0.72, boden: 0.13, vorne: 0.46, n: 4.6, bPfosten: true, dPfosten: true },
    schraeg: { nase: 0.5, haube: 0.66, guertel: 0.70, heck: 0.64, uRw: 0.07, uRe: 0.22, dachFall: 0.05, uRf: 0.6, uWs: 0.71, boden: 0.13, vorne: 0.47, n: 4.6, bPfosten: true },
    suv: { nase: 0.57, haube: 0.64, guertel: 0.67, heck: 0.64, uRw: 0.045, uRe: 0.14, dachFall: 0.05, uRf: 0.63, uWs: 0.74, boden: 0.2, vorne: 0.47, n: 4.6, bPfosten: true, dPfosten: true, beplankung: true },
    suvcoupe: { nase: 0.55, haube: 0.63, guertel: 0.67, heck: 0.62, uRw: 0.04, uRe: 0.3, uRf: 0.62, uWs: 0.74, boden: 0.2, vorne: 0.47, n: 4.6, bPfosten: true, beplankung: true },
    gelaende: { nase: 0.56, haube: 0.6, guertel: 0.6, heck: 0.6, uRw: 0.012, uRe: 0.03, uRf: 0.78, uWs: 0.8, boden: 0.24, vorne: 0.5, n: 7, bPfosten: true, dPfosten: true, eckig: true },
    // v17.3.0: Mittelmotor-Sportwagen (Ferrari, Lamborghini, Bugatti, R8): Kabine weit vorn, kurze Haube, langes Motorheck
    mittel: { nase: 0.34, haube: 0.52, guertel: 0.7, heck: 0.72, uRw: 0.1, uRe: 0.4, uRf: 0.62, uWs: 0.77, boden: 0.1, vorne: 0.42, n: 4.6, bPfosten: false },
    elfer: { nase: 0.42, haube: 0.62, guertel: 0.68, heck: 0.63, uRw: 0.05, uRe: 0.44, uRf: 0.58, uWs: 0.7, boden: 0.11, vorne: 0.43, n: 4.6, bPfosten: false },
  };

  const lin = (hex) => new THREE.Color(hex).convertSRGBToLinear();
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

  // v17.3.0: Waben-Gitter für Grill und Lufteinlässe (einmal gemalt, alle Autos teilen es)
  let wabenTex = null;
  function wabenTextur() {
    if (wabenTex) return wabenTex;
    const c = document.createElement("canvas"); c.width = 128; c.height = 148;
    const g = c.getContext("2d"); g.fillStyle = "#3a3d42"; g.fillRect(0, 0, 128, 148);
    const sechs = (cx, cy, r) => { g.beginPath(); for (let k = 0; k < 6; k++) { const a = Math.PI / 6 + k * Math.PI / 3; g.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a)); } g.closePath(); g.fill(); };
    g.fillStyle = "#020203";
    for (const [cx, cy] of [[0, 0], [128, 0], [64, 37], [0, 74], [128, 74], [64, 111], [0, 148], [128, 148]]) sechs(cx, cy, 30);
    wabenTex = new THREE.CanvasTexture(c); wabenTex.wrapS = wabenTex.wrapT = THREE.RepeatWrapping; wabenTex.encoding = THREE.sRGBEncoding; wabenTex.anisotropy = 4;
    return wabenTex;
  }
  // Materialien pro Auto (Lackfarbe wechselt, der Rest bleibt).
  function materialien(spec, lackHex) {
    const hell = new THREE.Color(lackHex).getHSL({}).l;
    const lack = new THREE.MeshPhysicalMaterial({ color: lin(lackHex), metalness: hell < 0.15 ? 0.25 : 0.5, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.025, envMapIntensity: hell < 0.15 ? 0.8 : 1.05 });
    const m = {
      lack,
      glas: new THREE.MeshPhysicalMaterial({ color: lin(0x0a0c0f), metalness: 0.1, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 2, transparent: true, opacity: 0.84 }), // v17.3.0: leicht durchsichtig – Innenraum sichtbar
      trim: new THREE.MeshPhysicalMaterial({ color: lin(0x0c0d10), metalness: 0.2, roughness: 0.35, clearcoat: 0.6, envMapIntensity: 0.9 }),
      matt: new THREE.MeshStandardMaterial({ color: lin(0x111214), metalness: 0, roughness: 0.85 }),
      grill: new THREE.MeshPhysicalMaterial({ color: lin(0x0b0c0f), metalness: 0.35, roughness: 0.4, clearcoat: 0.8, clearcoatRoughness: 0.1, envMapIntensity: 0.9, side: THREE.DoubleSide, map: wabenTextur(), bumpMap: wabenTextur(), bumpScale: 0.6 }),
      fuge: new THREE.MeshStandardMaterial({ color: lin(0x050506), roughness: 0.9, metalness: 0 }),
      innen: new THREE.MeshStandardMaterial({ color: lin(0x1b1c1f), roughness: 0.8, metalness: 0 }),
      leder: new THREE.MeshStandardMaterial({ color: lin(0x26211d), roughness: 0.55, metalness: 0 }),
      display: new THREE.MeshStandardMaterial({ color: 0x0a1420, emissive: 0x1a3a5a, emissiveIntensity: 0.6, roughness: 0.2 }),
      rueckGlas: new THREE.MeshPhysicalMaterial({ color: lin(0x3a0408), metalness: 0.1, roughness: 0.08, clearcoat: 1, envMapIntensity: 1.3, emissive: 0x400006, emissiveIntensity: 0.6 }),
      gummi: new THREE.MeshStandardMaterial({ color: lin(0x17181a), metalness: 0, roughness: 0.78, envMapIntensity: 0.5 }),
      felge: new THREE.MeshPhysicalMaterial({ color: lin(spec.felge || 0xa2a8b0), metalness: 0.9, roughness: 0.22, clearcoat: 0.6, envMapIntensity: 1.25 }),
      felgeTief: new THREE.MeshStandardMaterial({ color: lin(0x0b0c0e), metalness: 0.4, roughness: 0.6 }),
      scheibe: new THREE.MeshStandardMaterial({ color: lin(0x3a3d42), metalness: 0.9, roughness: 0.5, envMapIntensity: 0.6 }),
      sattel: new THREE.MeshPhysicalMaterial({ color: lin(spec.bremse || ((spec.ps || 0) >= 500 ? "#c8102e" : "#2e3136")), metalness: 0.2, roughness: 0.35, clearcoat: 1, envMapIntensity: 1 }),
      chrom: new THREE.MeshStandardMaterial({ color: lin(0xd9dde2), metalness: 1, roughness: 0.12, envMapIntensity: 1.3 }),
      licht: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 1.6, roughness: 0.2 }),
      blinker: new THREE.MeshStandardMaterial({ color: 0xff9a2a, emissive: 0xff7a00, emissiveIntensity: 0.5, roughness: 0.25 }),
      lichtGlas: new THREE.MeshPhysicalMaterial({ color: lin(0x15181c), metalness: 0.3, roughness: 0.05, clearcoat: 1, envMapIntensity: 1.6 }),
      radhaus: new THREE.MeshStandardMaterial({ color: lin(0x0c0c0d), roughness: 0.95, metalness: 0, side: THREE.DoubleSide }),
      reling: new THREE.MeshStandardMaterial({ color: lin(0xb9bec5), metalness: 1, roughness: 0.28, envMapIntensity: 1.2 }),
      rueck: new THREE.MeshStandardMaterial({ color: lin(0x7a0710), emissive: 0xff1a2a, emissiveIntensity: 1.2, roughness: 0.3 }),
    };
    for (const [name, mat] of Object.entries(m)) mat.name = `friday_${name}`; // v10.3.1: Blender erkennt so Lack, Glas, Felge …
    return m;
  }

  // Hülle aus Querschnitten: ring(i) liefert für Schritt i die Punkte [z, y] und x; mats(i, j) das Material.
  function huelle(stufen, ringPunkte, ringFn, matFn, matListe) {
    const pos = [], gruppen = matListe.map(() => []);
    for (let i = 0; i <= stufen; i++) {
      const { x, punkte } = ringFn(i);
      for (const [z, y] of punkte) pos.push(x, y, z);
    }
    const N = ringPunkte;
    for (let i = 0; i < stufen; i++) {
      for (let j = 0; j < N; j++) {
        const a = i * N + j, b = i * N + ((j + 1) % N), c = (i + 1) * N + j, d = (i + 1) * N + ((j + 1) % N);
        gruppen[matFn(i, j)].push(a, c, b, b, c, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    const index = [];
    gruppen.forEach((g, k) => { if (g.length) { geo.addGroup(index.length, g.length, k); for (const v of g) index.push(v); } }); // v17.3.0: ohne Spread (große Gitter sprengen sonst den Stack)
    geo.setIndex(index);
    geo.computeVertexNormals();
    return new THREE.Mesh(geo, matListe);
  }

  /**
   * Baut ein Auto. spec: { karosserie, laenge, hoehe, breite, radstand, rad, bremse, fluegel }.
   * Front zeigt nach +x, Boden y = 0, Mitte z = 0.
   */
  // v17.3.0: Kevin – „Karosserie näher an die originale“. Modelle mit eigener Silhouette bekommen eigene Formwerte
  // (Lage von Frontscheibe/Dach/Heckscheibe, Haubenhöhe, Dachabfall) statt nur der Werte ihrer Karosserieform.
  const MODELL_FORM = [
    [/^(ferrari-(sf90|296|f80)|lambo-(revuelto|temerario|huracan)|bugatti-|audi-r8|porsche-718)/, { basis: "mittel" }],
    [/^ferrari-(12cilindri|roma)/, { uWs: 0.64, uRf: 0.53, uRe: 0.35, uRw: 0.12, nase: 0.42, haube: 0.62 }],
    [/^tesla-model-y/, { basis: "suvcoupe", uWs: 0.77, uRf: 0.66, uRe: 0.3, uRw: 0.07, nase: 0.5, haube: 0.6, guertel: 0.64, dachFall: 0.05, beplankung: false }],
    [/^tesla-model-3/, { uWs: 0.76, uRf: 0.64, uRe: 0.33, uRw: 0.13, nase: 0.46, haube: 0.6 }],
    [/^tesla-model-s/, { uWs: 0.74, uRf: 0.62, uRe: 0.38, nase: 0.45, haube: 0.6 }],
    [/^tesla-model-x/, { uWs: 0.78, uRf: 0.7, uRe: 0.22, uRw: 0.06, dPfosten: false, nase: 0.5, haube: 0.58 }],
    [/^(porsche-taycan|audi-rs-etron-gt)/, { nase: 0.4, haube: 0.56, guertel: 0.68, uWs: 0.71, uRf: 0.6, uRe: 0.42, uRw: 0.08 }],
    [/^porsche-panamera/, { nase: 0.44, haube: 0.6, uWs: 0.69, uRf: 0.58, uRe: 0.4, uRw: 0.07 }],
    [/^audi-a6-etron/, { nase: 0.5, haube: 0.64, guertel: 0.7, uWs: 0.73, uRf: 0.62, uRe: 0.15, uRw: 0.045, dachFall: 0.07 }],
    [/^(vw-golf|audi-a3|audi-rs3|amg-a45)/, { uWs: 0.735, uRf: 0.62 }],
    [/^vw-id3/, { uWs: 0.8, uRf: 0.68, uRe: 0.2, nase: 0.52, haube: 0.6 }],
    [/^vw-id(4|7)/, { uWs: 0.77, uRf: 0.65 }],
    [/^bmw-ix\b|^bmw-ix$/, { uWs: 0.76, uRf: 0.64, dachFall: 0.06 }],
    [/^(mb-s580|bmw-i7|audi-a8)/, { uWs: 0.7, uRf: 0.59, uRe: 0.33, haube: 0.68 }],
    [/^mb-eqs/, { uWs: 0.77, uRf: 0.66, uRe: 0.36, uRw: 0.08, nase: 0.47, haube: 0.6 }],
  ];
  const umrissCache = new Map(); // v17.3.0: Vermessungen echter Autos (id → umriss)
  function modellForm(spec) {
    const id = String(spec.id || "");
    for (const [re, wert] of MODELL_FORM) if (re.test(id)) return wert;
    return null;
  }
  function baueAuto(spec, lackHex) {
    // v10.2.0: erfundene Autos bringen eigene Form-Werte mit (autoerfinder.js) – jede Erfindung sieht anders aus
    const mf = spec.form ? null : modellForm(spec);
    const f = { ...(FORMEN[mf?.basis] || FORMEN[spec.karosserie] || FORMEN.limousine), ...(mf || {}), ...(spec.form || {}) };
    // v17.3.0: Hat Friday das echte Auto auf Fotos vermessen (server/src/autoumriss.js), formt sie nach diesen Linien.
    const umQ = spec.umriss || umrissCache.get(spec.id), um = umQ && Array.isArray(umQ.oben) ? umQ : null;
    const kurve = (pts) => (u) => { if (u <= pts[0][0]) return pts[0][1]; for (let k = 1; k < pts.length; k++) if (u <= pts[k][0]) { const [a0, b0] = pts[k - 1], [a1, b1] = pts[k]; return b0 + (b1 - b0) * ((u - a0) / Math.max(1e-6, a1 - a0)); } return pts.at(-1)[1]; };
    const umFo = um?.fenster_oben?.length >= 2 ? kurve(um.fenster_oben) : null;
    const umOben = um ? kurve(um.oben) : null, umUnten = um?.unten ? kurve(um.unten) : null, umGurt = um?.fenster_unten ? kurve(um.fenster_unten) : null;
    if (um) {
      const sa = um.saeulen;
      Object.assign(f, { uRw: sa.heckscheibe_unten_x, uRe: sa.dach_hinten_x, uRf: sa.dach_vorne_x, uWs: sa.frontscheibe_unten_x });
      const hx = um.raeder.hinten_x, vx = um.raeder.vorne_x;
      f.vorne = clamp((1 - vx) / Math.max(0.05, (1 - vx) + hx), 0.3, 0.7);
      if (um.fenster_unten) f.guertel = um.fenster_unten.reduce((a, q) => a + q[1], 0) / um.fenster_unten.length;
      if (um.unten) f.boden = Math.max(0.08, Math.min(...um.unten.filter((q) => q[0] > 0.2 && q[0] < 0.8).map((q) => q[1]), 0.3) * (spec.hoehe || 1.42));
      if (um.tueren === 2) { f.bPfosten = false; }
      if (um.dachreling) f.reling = true;
    }
    const L = spec.laenge || 4.7, H = spec.hoehe || 1.42, B = spec.breite || 1.9, R = spec.radstand || 2.85, r = spec.rad || 0.36;
    const mat = materialien(spec, lackHex);
    const auto = new THREE.Group();
    const xF = L / 2 - (L - R) * f.vorne, xH = xF - R;
    const ra = r + 0.026; // Radlauf (v10.2.0: enger, Reifen füllen den Radlauf wie beim echten Auto)
    const X = (u) => -L / 2 + u * L;

    // Oberkante Unterbau (Haube, Gürtellinie, Heckdeckel)
    const ys = (u) => Math.max(ysGrund(u), kotfluegelOben(u));
    // v17.3.0: Kotflügel wölben sich immer über die Räder (flache Mittelmotor-Hauben lagen sonst unter dem Reifen)
    const kotfluegelOben = (u) => {
      const x = X(u); let y = 0;
      for (const xa of [xF, xH]) { const dx = x - xa, R2 = ra + 0.1; if (Math.abs(dx) < R2) y = Math.max(y, r + 0.035 + Math.sqrt(R2 * R2 - dx * dx) * (ra + 0.02) / R2); }
      return y;
    };
    const ysGrund = (u) => {
      if (um) return H * (u >= f.uWs || u <= f.uRw || !umGurt ? umOben(u) : umGurt(u));
      if (u >= f.uWs) { const t = (u - f.uWs) / (1 - f.uWs); return H * (f.nase + (f.haube - f.nase) * (1 - Math.pow(t, f.eckig ? 6 : (f.haubeK || 1.7)))); } // v17.3.0: Haube fällt gleichmäßig zur Nase ab (kein Buckel)
      if (u >= f.uRw) return H * (f.guertel + (f.haube - f.guertel) * ((u - f.uRw) / (f.uWs - f.uRw)));
      const t = u / f.uRw;
      // v10.4.0: Heckkante abgerundet statt senkrechter Kastenwand
      const kante = f.eckig ? 0 : 0.07 * H * Math.pow(Math.max(0, 1 - u / 0.045), 2);
      return H * (f.heck + (f.guertel - f.heck) * Math.pow(smooth(t), 0.6)) - kante;
    };
    // Dachlinie (nur zwischen Heck- und Frontscheibe)
    const yt = (u) => {
      if (u <= f.uRw || u >= f.uWs) return ys(u);
      if (um) return Math.max(ys(u) + 0.004, H * umOben(u));
      if (u >= f.uRf) { const t = (u - f.uRf) / (f.uWs - f.uRf); return H + (ys(f.uWs) - H) * Math.pow(t, f.eckig ? 1 : 1.25); }
      if (u <= f.uRe) { const t = (f.uRe - u) / (f.uRe - f.uRw), Hr = H * (1 - (f.dachFall || 0)); return Hr + (ys(f.uRw) - Hr) * Math.pow(t, f.eckig ? 1 : 1.35); }
      const m = (f.uRe + f.uRf) / 2, h = (f.uRf - f.uRe) / 2;
      // v17.3.0: Dach fällt nach hinten leicht ab (Kombi/SUV wie das echte Auto, nicht wie ein Kasten)
      const fall = (f.dachFall || 0) * H * smooth((f.uRf - u) / (f.uRf - f.uRe));
      return H - fall - (f.eckig ? 0.004 : 0.018) * H * Math.pow((u - m) / h, 2);
    };
    // Unterkante mit Radläufen und hochgezogenen Enden (Frontlippe, Diffusor)
    const ybGrund = (u) => (umUnten ? Math.max(0.06, H * umUnten(u)) : f.boden + (u > 0.93 ? (u - 0.93) / 0.07 * 0.16 : 0) + (u < 0.06 ? (0.06 - u) / 0.06 * 0.14 : 0));
    const yb = (u) => {
      const x = X(u);
      let y = ybGrund(u);
      for (const xa of [xF, xH]) { const dx = x - xa; if (Math.abs(dx) < ra) y = Math.max(y, r + Math.sqrt(ra * ra - dx * dx)); }
      return y;
    };
    // Halbe Breite in der Draufsicht (vorn/hinten gerundet)
    const hw = (u) => {
      const t = Math.abs(u * 2 - 1);
      // v17.3.0: Kevin – „sieht aus wie Spielzeug“. Flankenvoll bis kurz vor die Enden, Front/Heck mit engem Eckradius
      // (wie beim echten Blech) statt der runden „Seifenstück“-Draufsicht.
      const p = f.eckig ? 9 : u < 0.5 ? (f.pHeck || 4.2) : (f.pFront || 3.4); // v17.3.0: Front/Heck in der Draufsicht rund (Kevin: „wie gegen die Wand gefahren“)
      if (f.eckig) return (B / 2) * Math.pow(Math.max(0, 1 - Math.pow(t, p)), 1 / p);
      // v17.3.0: volle Breite bis über die Räder, dann eine große runde Ecke (Stoßfänger umschließt die Front)
      const t0 = u < 0.5 ? 0.6 : 0.56, tt = Math.max(0, (t - t0) / (1 - t0)), q = u < 0.5 ? 3 : 2.5;
      return (B / 2) * Math.pow(Math.max(0, 1 - Math.pow(tt, q)), 1 / q);
    };

    // --- Unterbau ---
    const S = 280, NU = 144; // v17.3.0: feinere Querschnitte, damit Schulterlinie und Sicke scharf werden
    // Querschnitt: abgerundetes Rechteck mit Schulterlinie (fängt das Licht) und Kotflügel-Wölbung über den Rädern.
    const superRing = (n, z0, y0, wz, hy, N, x) => {
      const pts = [];
      let fl = 0;
      for (const xa of [xF, xH]) fl = Math.max(fl, smooth((ra * 1.5 - Math.abs(x - xa)) / (ra * 0.35))); // v17.3.0: Radlauf-Backen mit klarer Kante statt weichem Hügel
      for (let j = 0; j < N; j++) {
        const a = (j / N) * Math.PI * 2;
        const c = Math.cos(a), s = Math.sin(a);
        const ys2 = Math.sign(s) * Math.pow(Math.abs(s), 2 / n);
        const yAbs = y0 + hy * ys2;
        // v10.2.0: scharfe Schulterlinie (fängt das Licht wie beim echten Blech) und eine Sicke unten in den Türen
        const dS = yAbs - (um?.schulter_y ? H * um.schulter_y : y0 + hy * 0.55); // v17.3.0: oben scharf abgesetzt, unten weich auslaufend – die Kante fängt einen klaren Lichtstreifen
        const ende = smooth(Math.min(1, Math.min((x + L / 2) / L, 1 - (x + L / 2) / L) / 0.14)); // Kanten laufen vorn/hinten sanft aus (keine Dellen)
        // v17.3.0: richtige Linien – scharfe Schulterkante (oben deutlich eingezogen), darunter gespannte Türfläche,
        // unten eine klare Sicke mit eingezogenem Schwellerbereich (Licht-/Schattenkante wie beim echten Blech)
        const ySk = (um?.sicke_y ? H * um.sicke_y : y0 - hy * 0.25 + 0.05 * clamp((xF - x) / (xF - xH), 0, 1)), dK = yAbs - ySk;
        const schulter = ende * (0.034 * Math.exp(-Math.pow(dS / (dS > 0 ? 0.012 : 0.09), 2)) - 0.012 * smooth(dS / 0.05))
          - (f.eckig ? 0 : ende * (dK < 0 ? 0.02 * smooth(-dK / 0.035) * (1 - 0.6 * smooth(-dK / 0.2)) : 0.004 * Math.exp(-Math.pow(dK / 0.01, 2))));
        // v10.2.0: echte Karosserie statt Kasten – unten eingezogen (Schweller), oben zur Scheibe hin eingerollt,
        // ausgestellte Kotflügel über den Rädern und eine schmalere Taille dazwischen.
        const v = (ys2 + 1) / 2;
        // v17.3.0: keine „Wespentaille“ mehr zwischen den Rädern – Flanke glatt, Kotflügel nur leicht ausgestellt
        const form = f.eckig ? 1 - 0.02 * smooth((0.2 - v) / 0.2) : 1 - 0.055 * smooth((0.28 - v) / 0.28) - 0.035 * smooth((v - 0.72) / 0.28);
        // v17.3.0: Kotflügel deutlich ausgestellt mit Kante (Radlauf-Backen), auch an Limousinen sichtbar
        const kotfluegel = ende * (f.eckig ? 0.016 * fl : 0.03 * Math.pow(fl, 1.6) * smooth(1 - Math.abs(yAbs - r * 1.2) / 0.42));
        const zz = Math.sign(c) * Math.pow(Math.abs(c), 2 / n);
        // v17.3.0: zwei Haubenlinien (Powerdome) auf der Motorhaube
        const haube = s > 0 && x > X(f.uWs) + 0.05 && !f.eckig ? smooth((x - X(f.uWs) - 0.05) / 0.25) * ende * 0.009 * Math.exp(-Math.pow((Math.abs(zz) - 0.5) / 0.07, 2)) * smooth((ys2 - 0.8) / 0.2) : 0;
        pts.push([z0 + wz * (1 + schulter + kotfluegel) * form * zz, yAbs + haube]);
      }
      return pts;
    };
    const uOf = (i) => { const t = i / S; return 0.5 - 0.5 * Math.cos(Math.PI * t); }; // dichter an den Enden
    const uBm = um?.saeulen?.b_saeule_x, uCm = um?.saeulen?.c_saeule_x; // v17.3.0: gemessene B-/C-Säule
    const xA = X(f.uWs) - 0.06, xBp = X(uBm ?? f.uRe + (f.uRf - f.uRe) * 0.45);
    const fugen = f.bPfosten ? [xA, xBp, uCm != null ? X(uCm) + 0.04 : X(f.uRe) + (f.dPfosten ? 0.25 : 0.05)] : [xA, uCm != null ? X(uCm) + 0.04 : X(f.uRe) + 0.25];
    const querFugen = f.eckig ? [] : [X(f.uWs + (1 - f.uWs) * 0.82), X(f.uRw * 0.3)];
    const unterbau = huelle(S, NU, (i) => {
      const u = uOf(i), top = ys(u), bot = Math.min(yb(u), top - 0.02);
      return { x: X(u), punkte: superRing(f.n, 0, (top + bot) / 2, Math.max(0.002, hw(u) * 0.965), Math.max(0.005, (top - bot) / 2), NU, X(u)) };
    }, (i, j) => {
      const s = Math.sin(((j + 0.5) / NU) * Math.PI * 2), c = Math.abs(Math.cos(((j + 0.5) / NU) * Math.PI * 2));
      if (s < -0.82) return 1; // Unterboden/Schweller dunkel
      // v10.2.0: Seitenschweller in Schwarz glänzend zwischen den Rädern (streckt das Auto optisch)
      if (!f.eckig && s < -0.66 && c > 0.5) { const x = X((uOf(i) + uOf(i + 1)) / 2); if (x < xF - ra - 0.04 && x > xH + ra + 0.04) return 2; }
      // Türfugen: schmale dunkle Linien auf der Flanke
      // v17.3.0: Türfugen kommen als feine Linien (fugeLinie) – kein 2 cm breiter schwarzer Streifen mehr
      // v10.4.0: Querfugen von Motorhaube und Heckdeckel oben auf dem Blech
      if (s > 0.5 && c < 0.8) { const x0 = X(uOf(i)), x1 = X(uOf(i + 1)); if (querFugen.some((xf) => xf >= x0 && xf < x1)) return 2; }
      if (f.beplankung && s < -0.55) { const u = uOf(i), x = X(u); if ([xF, xH].some((xa) => Math.abs(x - xa) < ra + 0.08)) return 1; }
      return 0;
    }, [mat.lack, mat.matt, mat.trim]);
    unterbau.castShadow = true;
    auto.add(unterbau);

    // --- Aufbau (Fenster, Dach, Säulen) ---
    const uB = uBm ?? f.uRe + (f.uRf - f.uRe) * 0.45;
    const SG = 110, NG = 64, nG = f.eckig ? 8 : 5.5; // v17.3.0: kantigerer Glasaufbau – flache Seitenscheiben, schlanke A-Säule statt Glasblase
    const uG = (i) => f.uRw + (f.uWs - f.uRw) * (i / SG);
    const aufbau = huelle(SG, NG, (i) => {
      const u = uG(i), y0 = ys(u) - 0.02, y1 = Math.max(yt(u), y0 + 0.004), w = hw(u);
      const qs = um?.front?.querschnitt; // v17.3.0: Dach- und Schulterbreite aus der Frontansicht gemessen
      const wb = qs?.schulter_breite ? clamp(qs.schulter_breite * B / 2, w * 0.8, w * 0.98) : w * 0.93, wt = qs?.dach_breite ? clamp(qs.dach_breite * B / 2, w * 0.45, w * 0.95) : w * (f.eckig ? 0.86 : 0.7);
      const pts = [];
      for (let j = 0; j < NG; j++) {
        const a = (j / NG) * Math.PI * 2;
        const c = Math.cos(a), s = Math.sin(a);
        if (s >= 0) {
          const yv = Math.pow(s, 2 / nG);
          const zz = Math.sign(c) * Math.pow(Math.abs(c), 2 / nG);
          pts.push([zz * (wb + (wt - wb) * yv), y0 + yv * (y1 - y0)]);
        } else pts.push([c * wb * 0.98, y0 - 0.03 * -s]);
      }
      return { x: X(u), punkte: pts };
    }, (i, j) => {
      const u = uG(i + 0.5), a = ((j + 0.5) / NG) * Math.PI * 2, s = Math.sin(a), c = Math.abs(Math.cos(a));
      if (s < 0) return 2;
      const yv = Math.pow(s, 2 / nG);
      const dach = u > f.uRe + 0.005 && u < f.uRf - 0.005;
      if (dach && yv > 0.93) return 0; // Dach in Wagenfarbe
      if (yv < 0.07) return 2; // Fensterleiste unten
      // v17.3.0: echte Fensterform – über der gemessenen Oberkante der Seitenscheiben Blech (mit Chromlinie)
      if (umFo && c > 0.55 && u >= um.fenster_oben[0][0] - 0.005 && u <= um.fenster_oben.at(-1)[0] + 0.005) {
        const yy = ys(u) - 0.02 + yv * (Math.max(yt(u), ys(u) - 0.016) - (ys(u) - 0.02)), yF = H * umFo(u);
        if (yy > yF + 0.014) return 0;
        if (yy > yF && !f.eckig) return 3;
      }
      if (u >= f.uRf) return Math.abs(c - 0.72) < (f.eckig ? 0.12 : 0.075) ? 0 : 1; // v17.3.0: schlanke A-Säule genau an der Ecke, davor Frontscheibe, dahinter Seitenscheibe
      if (u <= f.uRe) {
        // v17.3.0: Kombi/SUV mit dritter Seitenscheibe und schlanker D-Säule statt großer Blechfläche
        if (f.dPfosten) return u > f.uRw + (f.uRe - f.uRw) * 0.42 ? (Math.abs(c - 0.72) < 0.075 ? 0 : 1) : (c > 0.66 ? 0 : 1);
        return c > 0.72 ? 0 : 1;
      }
      if (f.bPfosten && Math.abs(X(u) - X(uB)) < 0.05 && c > 0.6) return 2; // B-Säule schwarz
      if (f.dPfosten && Math.abs(u - f.uRe) < 0.011 && c > 0.6) return 2; // C-Säule schwarz glänzend (v17.3.0)
      if (dach && yv > 0.89) return 2; // Dachkante
      if (dach && yv > 0.855 && !f.eckig) return 3; // v17.3.0: Chrom-Fensterrahmen oben wie beim echten Auto
      return 1;
    }, [mat.lack, mat.glas, mat.trim, mat.chrom]);
    aufbau.castShadow = true;
    auto.add(aufbau);

    // v17.3.0: Türfugen als feine dunkle Linien, die der Karosserie folgen (wie echte 4-mm-Spalte)
    for (const xf of fugen) {
      const u = clamp((xf + L / 2) / L, 0, 1), top = ys(u), bot = Math.min(yb(u), top - 0.02);
      const ring = superRing(f.n, 0, (top + bot) / 2, hw(u) * 0.965, (top - bot) / 2, 160, xf);
      for (const sz of [-1, 1]) {
        const pts = ring.filter(([z, y]) => Math.sign(z) === sz && y > bot + 0.06 && y < top - 0.035).map(([z, y]) => new THREE.Vector3(xf, y, z * 1.004));
        if (pts.length < 3) continue;
        const o = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.0028, 5, false), mat.fuge);
        o.userData.zuKarosserie = true; auto.add(o);
      }
    }
    // v17.3.0: Innenraum – durch die getönten Scheiben sieht man Sitze, Armaturenbrett und Lenkrad
    {
      const innen = new THREE.Group();
      innen.userData.teil = "Innenraum"; innen.userData.bauStufe = 2;
      const uV = f.uWs, uH = Math.max(f.uRw + 0.02, f.uRe - 0.02), xV = X(uV) - 0.08, xH = X(uH) + 0.05;
      const yBoden = f.boden + 0.18, yGurt = Math.min(ys(0.5), ys(uH)) - 0.03;
      const bi = Math.min(hw(0.5), hw(uH)) * 0.965 * 0.86;
      const add = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); innen.add(o); return o; };
      add(new THREE.BoxGeometry(Math.max(0.3, xV - xH), 0.04, bi * 2), mat.innen, (xV + xH) / 2, yBoden + 0.18, 0); // Boden
      for (const sz of [-1, 1]) add(new THREE.BoxGeometry(Math.max(0.3, xV - xH), Math.max(0.05, yGurt - yBoden), 0.04), mat.innen, (xV + xH) / 2, (yGurt + yBoden) / 2, sz * bi); // Türverkleidung
      const xB = X(uB);
      const ySitz = yBoden + 0.36, yDach = Math.min(yt(0.5), yt(uH + 0.03)) - 0.1; // Sitzfläche ~55 cm über der Straße
      const sitz = (x, z, breit) => {
        add(new THREE.BoxGeometry(0.5, 0.12, breit), mat.leder, x, ySitz, z);
        const hoch = Math.max(0.3, Math.min(0.62, yDach - ySitz - 0.2));
        add(new THREE.BoxGeometry(0.11, hoch, breit * 0.92), mat.leder, x - 0.27, ySitz + hoch / 2 + 0.03, z, 0, 0, 0.2);
        add(new THREE.BoxGeometry(0.09, 0.14, breit * 0.55), mat.leder, x - 0.27 - 0.2 * hoch, Math.min(yDach - 0.07, ySitz + hoch + 0.12), z, 0, 0, 0.18); // Kopfstütze
      };
      const zS = bi * 0.5;
      sitz(xB + 0.05, -zS, 0.5); sitz(xB + 0.05, zS, 0.5); // vorne
      if (xB - 0.85 > xH + 0.25) sitz(xB - 0.85, 0, bi * 1.8); // Rückbank
      const yA = ys(uV) - 0.01;
      add(new THREE.BoxGeometry(0.45, 0.12, bi * 1.95), mat.innen, xV - 0.18, yA - 0.04, 0, 0, 0, -0.25); // Armaturenbrett
      const lenk = add(new THREE.TorusGeometry(0.17, 0.018, 10, 32), mat.leder, xV - 0.42, yA + 0.02, -zS, 0, Math.PI / 2, 0);
      lenk.rotateOnWorldAxis(new THREE.Vector3(0, 0, 1), 0.45); // Lenkrad schräg zum Fahrer
      add(new THREE.BoxGeometry(0.02, 0.16, 0.36), mat.display, xV - 0.2, yA + 0.07, -zS * 0.2, 0, 0, -0.2); // Bildschirm
      auto.add(innen);
    }

    // --- Räder ---
    // v17.3.0: Felgen-Design und -Farbe je Marke und Modell (fest, damit dasselbe Auto immer gleich aussieht)
    const hashS = [...String(spec.id || spec.name || spec.karosserie)].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);
    const famR = spec.familie || "", elektroR = /elektro/i.test(spec.motor || "");
    const STILE = /bmw/.test(famR) ? ["y5", "doppel5", "multi"] : /mercedes|amg/.test(famR) ? ["multi", "multi15", "doppel5"] : /porsche/.test(famR) ? ["fuenf", "rotor", "multi"]
      : /audi/.test(famR) ? ["rotor", "doppel5", "fuenf"] : /vw/.test(famR) ? ["doppel5", "fuenf", "y5"] : /tesla/.test(famR) ? ["aero", "rotor"] : /ferrari|lambo|bugatti/.test(famR) ? ["fuenf", "y5", "multi15"] : ["doppel5", "fuenf", "multi", "y5"];
    const umF = um?.felge, umStil = umF ? ({ doppel: "doppel5", einfach: umF.speichen >= 8 ? "multi" : "fuenf", y: "y5", viel: umF.speichen >= 13 ? "multi15" : "multi", geschlossen: "aero", rotor: "rotor" })[umF.art] : null;
    const felgenStil = spec.felgenStil || umStil || (elektroR && hashS % 3 === 0 ? "aero" : STILE[hashS % STILE.length]);
    if (!spec.felge) mat.felge.color.copy(lin(umF ? { silber: 0xa2a8b0, hell: 0xc6cbd1, dunkel: 0x50545b, schwarz: 0x2a2c30 }[umF.farbe] : [0xa2a8b0, 0x50545b, 0xc6cbd1, 0x2a2c30][(hashS >>> 3) % 4]));
    const tb = 0.26 + (r - 0.35) * 0.4;
    for (const xa of [xF, xH]) for (const seite of [-1, 1]) {
      const rd = rad(r, tb, seite, mat, xa === xF, felgenStil);
      const uA = (xa + L / 2) / L, aussen = hw(uA) * 0.965 * (f.eckig ? 1.012 : 1.03) - 0.018; // Reifenflanke bündig mit dem Kotflügel
      rd.position.set(xa, r, seite * (aussen - tb / 2));
      auto.add(rd);
      // dunkles Radhaus, damit man nicht durchs Auto schaut
      const haus = new THREE.Mesh(new THREE.CircleGeometry(ra, 32), mat.matt);
      haus.position.set(xa, r, seite * (aussen - tb - 0.04));
      haus.rotation.y = seite < 0 ? Math.PI : 0;
      haus.scale.y = clamp((ys(uA) - 0.03 - r) / ra, 0.5, 1); // v10.2.0: darf nicht durch die Motorhaube schauen
      auto.add(haus);
      const haus2 = haus.clone(); haus2.rotation.y += Math.PI; auto.add(haus2);
    }

    // --- Lichter, Spiegel, Details (v10.2.0: auf der Karosserie-Kontur statt aufgesetzter Kästen) ---
    const box = (gr, m, pos, rot) => { const o = new THREE.Mesh(new THREE.BoxGeometry(...gr), m); o.position.set(...pos); if (rot) o.rotation.set(...rot); auto.add(o); return o; };
    // x der Außenhaut bei seitlichem Abstand z (vorne oder hinten), aus der Draufsicht hw() zurückgerechnet
    // Halbe Breite der Außenhaut bei u in Höhe y (gleiche Rechnung wie superRing)
    const breiteBei = (u, y) => {
      const w = hw(u) * 0.965;
      if (y == null) return w;
      // Unterkante ohne Radläufe (die sind nur seitlich offen, Front und Heck haben dort Blech)
      const top = ys(u), bot = Math.min(ybGrund(u), top - 0.02);
      if (y <= bot || y >= top) return 0;
      const ys2 = (y - (top + bot) / 2) / ((top - bot) / 2), sn = Math.pow(Math.abs(ys2), f.n / 2), cs = Math.sqrt(Math.max(0, 1 - sn * sn));
      const v = (ys2 + 1) / 2, form = f.eckig ? 1 : 1 - 0.055 * smooth((0.28 - v) / 0.28) - 0.035 * smooth((v - 0.72) / 0.28);
      return w * form * Math.pow(cs, 2 / f.n);
    };
    // (in Höhe y: nur dort, wo die Karosserie in dieser Höhe auch Blech hat – Frontlippe/Diffusor steigen an)
    const kanteX = (z, vorne, y = null) => {
      const da = (m) => breiteBei(m, y) > Math.abs(z);
      let a = vorne ? 0.5 : 0, b = vorne ? 1 : 0.5;
      for (let k = 0; k < 30; k++) { const m = (a + b) / 2, innen = da(m); if (vorne ? innen : !innen) a = m; else b = m; }
      return X((a + b) / 2);
    };
    // Lichtband als flaches Rohr entlang der Kontur
    const band = (z0, z1, y, vorne, dicke, m, raus = 0.006, n = 24) => {
      const pts = [];
      for (let k = 0; k <= n; k++) { const z = z0 + (z1 - z0) * (k / n); pts.push(new THREE.Vector3(kanteX(z, vorne, y) + (vorne ? raus : -raus), y, z)); }
      const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n * 2, dicke, 8, false);
      const o = new THREE.Mesh(geo, m); o.scale.y = 0.55; o.position.y = y * 0.45; auto.add(o); return o;
    };
    // v17.3.0: Flächen, die sich an die Front/das Heck schmiegen (Grill, Scheinwerferglas, Lufteinlässe).
    // zeile(y) → [zLinks, zRechts] oder null; jedes Gitter-Eck sitzt genau auf der Karosserie (kanteX) + abstand.
    const flaeche = (zeile, y0, y1, vorne, m, abstand = 0.004, nz = 28, ny = 10) => {
      const pos = [], idx = [];
      for (let iy = 0; iy <= ny; iy++) {
        const y = y0 + (y1 - y0) * (iy / ny), zz = zeile(y) || [0, 0];
        for (let iz = 0; iz <= nz; iz++) {
          const z = zz[0] + (zz[1] - zz[0]) * (iz / nz);
          pos.push(kanteX(z, vorne, y) + (vorne ? abstand : -abstand), y, z);
        }
      }
      for (let iy = 0; iy < ny; iy++) for (let iz = 0; iz < nz; iz++) {
        const a = iy * (nz + 1) + iz, b = a + 1, c = a + nz + 1, d = c + 1;
        if (vorne) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
      }
      const geo = new THREE.BufferGeometry();
      const uv = []; for (let k = 0; k < pos.length; k += 3) uv.push(pos[k + 2] / 0.055, pos[k + 1] / 0.055); // Waben ~5 cm
      geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
      const o = new THREE.Mesh(geo, m); auto.add(o); return o;
    };
    const lerp = (a, b, t) => a + (b - a) * clamp(t, 0, 1);
    const elektrisch = /elektro|wasserstoff|brennstoff/i.test(`${spec.motor || ""} ${spec.auto?.antrieb || ""}`);
    const wF = hw(0.93) * 0.965, wR = hw(0.04) * 0.965;
    const mitte = (o) => (o && o.y_unten != null && o.y_oben != null && o.y_oben > o.y_unten ? H * (o.y_unten + o.y_oben) / 2 : null);
    const yl = mitte(um?.scheinwerfer) ?? ys(0.93) - (f.eckig ? 0.13 : 0.075), yr = mitte(um?.rueckleuchte) ?? ys(0.03) - 0.075;
    for (const s of [-1, 1]) {
      // Scheinwerfer: schmales dunkles Glas, darin das Tagfahrlicht
      // v17.3.0: Scheinwerfer als flaches Glas auf der Front (innen schmal, außen höher – wie beim echten Auto)
      const sw = um?.front?.scheinwerfer; // v17.3.0: Scheinwerfer so breit, hoch und weit innen wie auf dem Foto gemessen
      const swI = sw ? clamp(sw.x_innen, 0.15, 0.8) : 0.4, swA = sw ? clamp(sw.x_aussen, swI + 0.1, 0.97) : 0.93;
      const sy0 = sw ? H * sw.y_unten : yl - 0.05, sy1 = sw ? Math.max(H * sw.y_oben, sy0 + 0.025) : yl + 0.04;
      flaeche((y) => { const t = (y - sy0) / (sy1 - sy0); return s < 0 ? [-wF * swA, -wF * lerp(swI, swI + 0.1, t)] : [wF * lerp(swI, swI + 0.1, t), wF * swA]; }, sy0, sy1, true, mat.lichtGlas, 0.006, 16, 6);
      band(s * wF * (swI + 0.02), s * wF * Math.min(0.95, swA + 0.02), sw ? sy1 - 0.012 : yl + 0.008, true, 0.01, mat.licht, f.eckig ? 0.045 : 0.03);
      // Außenspiegel: flaches Gehäuse auf einem Arm (oder Kamera)
      const uS = f.uWs - 0.03, xS = X(uS), zS = hw(uS) * 0.93;
      const kamera = (spec.auto?.besonderheiten || []).some((t) => /Kamera/i.test(t));
      // v17.3.0: echtes Spiegelgehäuse (vorn tropfenförmig gerundet, hinten flach mit Spiegelglas) statt einer Kugel
      const sb = kamera ? 0.12 : 0.24, sh = kamera ? 0.06 : 0.12, st = kamera ? 0.07 : 0.1;
      const rund = (w, hh, rr) => { const q = new THREE.Shape(); q.moveTo(-w / 2 + rr, -hh / 2); q.lineTo(w / 2 - rr, -hh / 2); q.quadraticCurveTo(w / 2, -hh / 2, w / 2, -hh / 2 + rr); q.lineTo(w / 2, hh / 2 - rr * 1.6); q.quadraticCurveTo(w / 2, hh / 2, w / 2 - rr * 1.6, hh / 2); q.lineTo(-w / 2 + rr, hh / 2); q.quadraticCurveTo(-w / 2, hh / 2, -w / 2, hh / 2 - rr); q.lineTo(-w / 2, -hh / 2 + rr); q.quadraticCurveTo(-w / 2, -hh / 2, -w / 2 + rr, -hh / 2); return q; };
      const sGeo = new THREE.ExtrudeGeometry(rund(sb, sh, sh * 0.35), { depth: st, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.01, bevelSegments: 3, curveSegments: 8, steps: 4 });
      { const pa = sGeo.attributes.position; for (let k = 0; k < pa.count; k++) { const t = Math.max(0, Math.min(1, pa.getZ(k) / st)), q = 1 - 0.38 * t * t; pa.setX(k, pa.getX(k) * q); pa.setY(k, pa.getY(k) * (1 - 0.3 * t * t)); } sGeo.computeVertexNormals(); }
      const kopf = new THREE.Mesh(sGeo, mat.lack);
      kopf.rotation.y = Math.PI / 2;
      const zK = s * (zS + 0.04 + sb / 2), yK = ys(uS) + 0.085;
      kopf.position.set(xS - 0.06, yK, zK);
      auto.add(kopf);
      if (!kamera) { const sg = new THREE.Mesh(new THREE.ShapeGeometry(rund(sb * 0.88, sh * 0.8, sh * 0.25), 6), mat.chrom); sg.rotation.y = -Math.PI / 2; sg.position.set(xS - 0.06 - 0.0135, yK, zK); auto.add(sg); }
      box([0.1, 0.03, 0.07], mat.trim, [xS - 0.02, ys(uS) + 0.035, s * (zS + 0.035)]); // Spiegelfuß
      // Türgriff (bündig)
      const uG2 = f.uRe + (f.uRf - f.uRe) * (f.bPfosten ? 0.62 : 0.4);
      box([0.17, 0.016, 0.012], mat.trim, [X(uG2), um?.tuergriff_y ? H * um.tuergriff_y : ys(uG2) - 0.11, s * (hw(uG2) * 0.965 * 0.99)]);
      // v10.4.0: Blinker im Spiegel, Zierleiste an der Fensterunterkante, Scheibenwischer
      if (!kamera) { const bl = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.09), mat.blinker); bl.position.set(xS - 0.06 + st * 0.6, yK - sh * 0.32, s * (zS + 0.04 + sb * 0.8)); auto.add(bl); }
      const leiste = [];
      for (let k = 0; k <= 40; k++) { const u = f.uRw + 0.015 + (f.uWs - f.uRw - 0.03) * (k / 40); leiste.push(new THREE.Vector3(X(u), ys(u) - 0.012, s * (hw(u) * 0.93 + 0.004))); }
      auto.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(leiste), 80, 0.006, 6, false), f.eckig ? mat.trim : mat.chrom));
      const wi = box([0.018, 0.014, B * 0.28], mat.trim, [X(f.uWs) + 0.03, ys(f.uWs) + 0.012, s * B * 0.13], [0, s * 0.12, 0]);
      wi.rotation.z = 0.25;
    }
    // ---------- v17.3.0: Feinschliff wie beim Sammlermodell ----------
    const rohr = (pts, dicke, m, seg = 6) => { const o = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), Math.max(8, pts.length * 3), dicke, seg, false), m); auto.add(o); return o; };
    const topY = (u, frac) => { const top = ys(u), bot = Math.min(yb(u), top - 0.02), y0 = (top + bot) / 2, hy = (top - bot) / 2; return y0 + hy * Math.pow(1 - Math.pow(frac, f.n), 1 / f.n); };
    for (const s of [-1, 1]) {
      // Haubenfuge oben am Kotflügel (Haube liegt zwischen den Kotflügeln)
      const hf = [];
      for (let k = 0; k <= 30; k++) { const u = f.uWs + 0.006 + (0.975 - f.uWs - 0.006) * (k / 30), fr = 0.8; hf.push(new THREE.Vector3(X(u), topY(u, fr) + 0.002, s * hw(u) * 0.965 * fr)); }
      if (!f.eckig) rohr(hf, 0.0022, mat.fuge, 4);
      // Rückleuchten laufen um die Ecke in die Flanke
      const rl = [], rg = [];
      for (let k = 0; k <= 12; k++) { const u = 0.004 + 0.045 * (k / 12), z = breiteBei(u, yr) + 0.003; if (z > 0.05) { rl.push(new THREE.Vector3(X(u), yr, s * (z + 0.002))); rg.push(new THREE.Vector3(X(u), yr + 0.008, s * z)); } }
      if (rl.length > 3) { rohr(rg, 0.022, mat.rueckGlas, 8).scale.set(1, 1, 1); rohr(rl, 0.007, mat.rueck); }
      // Schwellerleiste (Chrom/Alu) und Radhausschalen
      const leiste = [];
      for (let k = 0; k <= 24; k++) {
        const x = xH + ra + 0.07 + (xF - xH - 2 * ra - 0.14) * (k / 24), u = (x + L / 2) / L, top = ys(u), bot = Math.min(yb(u), top - 0.02);
        const ring = superRing(f.n, 0, (top + bot) / 2, hw(u) * 0.965, (top - bot) / 2, 96, x), p = ring[s > 0 ? 85 : 59];
        leiste.push(new THREE.Vector3(x, p[1], p[0] * 1.006));
      }
      if (!f.eckig && !f.beplankung) rohr(leiste, 0.0045, mat.chrom, 5);
      for (const [xa, uA] of [[xF, (xF + L / 2) / L], [xH, (xH + L / 2) / L]]) {
        const schale = new THREE.Mesh(new THREE.CylinderGeometry(ra - 0.004, ra - 0.004, 0.3, 36, 1, true, Math.PI / 2, Math.PI), mat.radhaus);
        schale.rotation.x = Math.PI / 2; schale.position.set(xa, r, s * (hw(uA) * 0.965 - 0.16)); auto.add(schale);
      }
      // Lade-/Tankklappe hinten links (Fahrerseite rechts gespiegelt nur links)
      if (s < 0) {
        const xk = xH + ra + 0.12, uk = (xk + L / 2) / L, yk = ys(uk) - 0.13, zk = s * (breiteBei(uk, yk) + 0.002), w2 = 0.085, h2 = 0.065;
        const ecken = [[w2, h2], [-w2, h2], [-w2, -h2], [w2, -h2]];
        const kl = [];
        for (let k = 0; k <= 40; k++) { const t = (k / 40) * 4, e = Math.floor(t) % 4, q = t - Math.floor(t), A = ecken[e], Bq = ecken[(e + 1) % 4]; kl.push(new THREE.Vector3(xk + A[0] + (Bq[0] - A[0]) * q, yk + A[1] + (Bq[1] - A[1]) * q, zk)); }
        rohr(kl, 0.0018, mat.fuge, 4);
      }
      // Scheinwerfer: zweite feine LED-Linie unter dem Tagfahrlicht (Linsen sahen wie Augen aus – weggelassen)
      band(s * wF * 0.55, s * wF * 0.9, yl - 0.022, true, 0.004, mat.licht, 0.01, 12);
    }
    // Dachreling (Kombi, SUV, Geländewagen)
    if (f.reling ?? f.dPfosten) {
      for (const s of [-1, 1]) {
        const pts = [], u0 = f.uRe - 0.01, u1 = f.uRf - 0.015;
        for (let k = 0; k <= 30; k++) { const u = u0 + (u1 - u0) * (k / 30); pts.push(new THREE.Vector3(X(u), yt(u) + 0.022, s * hw(u) * (f.eckig ? 0.8 : 0.6))); }
        rohr(pts, 0.012, mat.reling, 8);
        for (const t of [0.02, 0.98]) { const u = u0 + (u1 - u0) * t; box([0.12, 0.04, 0.03], mat.trim, [X(u), yt(u) + 0.005, s * hw(u) * (f.eckig ? 0.8 : 0.6)]); }
      }
    }
    // Haifischflossen-Antenne hinten auf dem Dach
    { const uA2 = f.uRe + 0.02, fin = new THREE.Mesh(new THREE.SphereGeometry(0.1, 20, 12), mat.trim);
      fin.scale.set(0.9, 0.45, 0.22); fin.position.set(X(uA2), yt(uA2) + 0.005, 0); auto.add(fin); }
    // Kennzeichen vorne und hinten (Name des Autos statt Buchstaben/Zahlen)
    {
      const cv = document.createElement("canvas"); cv.width = 520; cv.height = 110;
      const g = cv.getContext("2d"); g.fillStyle = "#f4f4f2"; g.fillRect(0, 0, 520, 110); g.strokeStyle = "#111"; g.lineWidth = 6; g.strokeRect(4, 4, 512, 102);
      g.fillStyle = "#1d3f9a"; g.fillRect(7, 7, 46, 96); g.fillStyle = "#111"; g.font = "bold 70px Arial, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
      g.fillText(String(spec.kennzeichen || "FRIDAY 1").toUpperCase().slice(0, 10), 286, 58);
      const tex = new THREE.CanvasTexture(cv); tex.encoding = THREE.sRGBEncoding;
      const schild = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45, name: "friday_kennzeichen" });
      const yV = f.boden + 0.27, yH = yr - 0.2;
      for (const [vorne, yk] of [[true, yV], [false, yH]]) {
        const p = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.11), schild);
        const xk = kanteX(0, vorne, yk);
        p.position.set(xk + (vorne ? 0.012 : -0.012), yk, 0); p.rotation.y = vorne ? Math.PI / 2 : -Math.PI / 2;
        auto.add(p);
      }
    }
    // Rückleuchten: durchgehendes Lichtband über das ganze Heck
    // v17.3.0: Rückleuchten als rotes Glas auf dem Heck (außen höher), darin das leuchtende Band
    const rl = um?.heck?.rueckleuchte, rlI = rl ? clamp(rl.x_innen, 0.2, 0.85) : 0.6;
    const ry0 = rl ? H * rl.y_unten : yr - 0.045, ry1 = rl ? Math.max(H * rl.y_oben, ry0 + 0.025) : yr + 0.04, band2 = rl ? rl.band !== false : true;
    for (const sz of [-1, 1]) flaeche((y) => { const t = (y - ry0) / (ry1 - ry0), a = wR * lerp(rlI, rlI - 0.07, t); return sz < 0 ? [-wR * 0.92, -a] : [a, wR * 0.92]; }, ry0, ry1, false, mat.rueckGlas, 0.005, 12, 5);
    if (band2) { flaeche(() => [-wR * (rlI - 0.04), wR * (rlI - 0.04)], (ry0 + ry1) / 2 - 0.012, (ry0 + ry1) / 2 + 0.012, false, mat.rueckGlas, 0.005, 20, 2); band(-wR * 0.95, wR * 0.95, (ry0 + ry1) / 2, false, 0.012, mat.rueck, 0.012); }
    else for (const sz of [-1, 1]) band(sz * wR * rlI, sz * wR * 0.9, (ry0 + ry1) / 2, false, 0.012, mat.rueck, 0.012);
    // v17.3.0: Gesicht nach Marke (Formen, keine Logos): Audi großer Achteck-Grill, BMW zwei Nieren, Mercedes breiter
    // Grill mit Querstreben, VW schmale Leiste, Sportwagen/Tesla nur Lufteinlässe. Elektro: Grill geschlossen (glatt).
    const fam = spec.familie || "";
    const yG0 = f.boden + 0.17, yG1 = yl - 0.035, gm = elektrisch ? mat.trim : mat.grill;
    const sport = /coupe|elfer/.test(spec.karosserie) || /ferrari|lambo|bugatti|porsche/.test(fam);
    const gr = um?.front?.grill; // v17.3.0: Grill so groß und so geformt wie auf dem Foto gemessen
    if (gr && !f.eckig) {
      const gy0 = H * gr.y_unten, gy1 = Math.max(H * gr.y_oben, gy0 + 0.04), gw = clamp(gr.breite, 0.15, 0.9) * wF, gmm = gr.form === "geschlossen" ? mat.trim : gm;
      if (gr.form === "nieren") for (const sz of [-1, 1]) flaeche((y) => { const t = (y - gy0) / (gy1 - gy0), r0 = Math.sin(Math.PI * clamp(t, 0, 1)) ** 0.25; return sz < 0 ? [-gw * (0.08 + 0.9 * r0) / 2 - 0.02, -0.02] : [0.02, gw * (0.08 + 0.9 * r0) / 2 + 0.02]; }, gy0, gy1, true, gmm, 0.006, 10, 12);
      else flaeche((y) => { const t = (y - gy0) / (gy1 - gy0), w = gr.form === "achteck" ? gw * (t > 0.8 ? lerp(1, 0.8, (t - 0.8) / 0.2) : t < 0.15 ? lerp(0.88, 1, t / 0.15) : 1) : gr.form === "schmal" ? gw : gw * (1 - 0.06 * t); return [-w, w]; }, gy0, gy1, true, gmm, 0.006, 24, 14);
      if (fam.includes("mercedes") && !elektrisch) for (let k = 1; k < 4; k++) band(-gw * 0.95, gw * 0.95, gy0 + (gy1 - gy0) * k / 4, true, 0.006, mat.chrom, 0.012);
    } else if (!f.eckig && /audi/.test(fam)) {
      flaeche((y) => { const t = (y - yG0) / (yG1 - yG0), w = wF * (t > 0.82 ? lerp(0.44, 0.36, (t - 0.82) / 0.18) : t < 0.15 ? lerp(0.4, 0.46, t / 0.15) : 0.46); return [-w, w]; }, yG0, yG1, true, gm, 0.006, 24, 14);
    } else if (!f.eckig && /bmw/.test(fam)) {
      for (const sz of [-1, 1]) flaeche((y) => { const t = (y - yG0) / (yG1 - yG0), r0 = Math.sin(Math.PI * clamp(t, 0, 1)) ** 0.25; return sz < 0 ? [-wF * (0.02 + 0.22 * r0), -wF * 0.03] : [wF * 0.03, wF * (0.02 + 0.22 * r0)]; }, yG0 + 0.03, yG1 + 0.01, true, gm, 0.006, 10, 12);
    } else if (!f.eckig && /mercedes/.test(fam)) {
      const yA = yG0 + 0.06, yB = yG1;
      flaeche((y) => { const t = (y - yA) / (yB - yA), w = wF * (0.4 - 0.04 * t); return [-w, w]; }, yA, yB, true, gm, 0.006, 24, 10);
      if (!elektrisch) for (let k = 1; k < 4; k++) band(-wF * 0.38, wF * 0.38, yA + (yB - yA) * k / 4, true, 0.006, mat.chrom, 0.012);
    } else if (!f.eckig && !sport && !/tesla/.test(fam)) {
      flaeche(() => [-wF * 0.36, wF * 0.36], yl - 0.035, yl + 0.015, true, gm, 0.006, 20, 4); // schmale Leiste zwischen den Scheinwerfern
    }
    if (f.eckig && !elektrisch) band(-wF * 0.36, wF * 0.36, H * f.nase * 0.66, true, H * 0.08, mat.trim, 0.002);
    // Lufteinlässe unten: Mitte (nicht bei Audi/BMW/Mercedes-Grill bis unten) + seitliche Einlässe
    const grossGrill = gr ? H * gr.y_unten < f.boden + 0.2 : /audi|mercedes/.test(fam) && !f.eckig;
    const ei = um?.front?.einlass;
    if (ei && ei.y_oben > ei.y_unten) { const ew = clamp(ei.breite, 0.2, 0.95) * wF, e0 = H * ei.y_unten, e1 = Math.max(H * ei.y_oben, e0 + 0.03); flaeche((y) => { const t = (y - e0) / (e1 - e0), w = ew * lerp(1, 0.92, t); return [-w, w]; }, e0, e1, true, mat.grill, 0.005, 20, 4); }
    else if (!grossGrill) flaeche((y) => { const t = (y - (f.boden + 0.07)) / 0.12, w = wF * lerp(0.48, 0.42, t); return [-w, w]; }, f.boden + 0.07, f.boden + 0.19, true, mat.grill, 0.005, 20, 4);
    for (const sz of [-1, 1]) flaeche((y) => { const t = (y - (f.boden + 0.08)) / 0.16, a = wF * lerp(0.62, 0.66, t), b = wF * lerp(0.9, 0.84, t); return sz < 0 ? [-b, -a] : [a, b]; }, f.boden + 0.08, f.boden + 0.24, true, mat.grill, 0.005, 10, 6);
    band(-wR * 0.8, wR * 0.8, f.boden + 0.12, false, 0.1, mat.trim, -0.075); // Diffusor
    if (!elektrisch) {
      const rohre = spec.ps >= 500 ? [-0.62, -0.5, 0.5, 0.62] : [-0.55, 0.55];
      for (const zr of rohre) {
        const z = zr * wR * 0.85, ro = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.1, 24, 1, true), mat.chrom);
        ro.rotation.z = Math.PI / 2; ro.position.set(kanteX(z, false, f.boden + 0.1) + 0.02, f.boden + 0.1, z); auto.add(ro);
        const loch = new THREE.Mesh(new THREE.CircleGeometry(0.036, 20), mat.matt); loch.rotation.y = -Math.PI / 2; loch.position.set(kanteX(z, false, f.boden + 0.1) - 0.028, f.boden + 0.1, z); auto.add(loch);
      }
    }
    if (spec.karosserie === "gelaende") { // Reserverad hinten
      const rr = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.95, r * 0.95, 0.24, 36), mat.gummi);
      rr.rotation.z = Math.PI / 2; rr.position.set(-L / 2 - 0.1, H * 0.42, 0); auto.add(rr);
      box([0.04, H * 0.08, B * 0.92], mat.trim, [0, H * 0.62, 0]); // Zierleiste umlaufend angedeutet
    }
    if (spec.fluegel) { // Heckflügel (GT3)
      const yF = ys(0.06) + 0.16; // v10.2.0: Flügel knapp über dem Heckdeckel statt über dem Dach
      box([0.3, 0.04, B * 0.8], mat.trim, [X(0.05), yF, 0], [0, 0, -0.08]);
      for (const s of [-1, 1]) { box([0.012, 0.09, 0.3], mat.trim, [X(0.05), yF, s * B * 0.4]); box([0.07, 0.17, 0.018], mat.trim, [X(0.07), yF - 0.085, s * 0.36]); }
    }

    auto.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    auto.userData.masse = { L, H, B };
    return auto;
  }

  // Ein Rad: Reifen, Felge mit Doppelspeichen, Bremsscheibe, Bremssattel in Markenfarbe. seite -1 = links (Kamera).
  function rad(r, tb, seite, mat, vorne, stil = "doppel5") {
    // v17.3.0: Reifen als gedrehtes Profil (flache Lauffläche, schmale Flanke) statt dicker „Spielzeug-Donuts“,
    // große Leichtmetallfelge in Silber mit 5 Doppelspeichen, tiefem Felgenbett und gelochter Bremsscheibe.
    const g = new THREE.Group();
    const rr = r * 0.74, h = tb / 2;
    const profil = [[rr - 0.005, -h + 0.012], [rr + 0.012, -h], [r - 0.03, -h + 0.004], [r - 0.008, -h + 0.02], [r, -h + 0.045], [r, h - 0.045], [r - 0.008, h - 0.02], [r - 0.03, h - 0.004], [rr + 0.012, h], [rr - 0.005, h - 0.012]].map(([x, y]) => new THREE.Vector2(x, y));
    const reifen = new THREE.Mesh(new THREE.LatheGeometry(profil, 72), mat.gummi);
    reifen.rotation.x = Math.PI / 2; g.add(reifen);
    const aussen = seite * (h - 0.012); // Felgenebene außen
    const tief = new THREE.Mesh(new THREE.CylinderGeometry(rr * 0.97, rr * 0.97, tb * 0.8, 48, 1, true), mat.felgeTief);
    tief.rotation.x = Math.PI / 2; g.add(tief);
    const boden = new THREE.Mesh(new THREE.CircleGeometry(rr * 0.97, 48), mat.felgeTief);
    boden.position.z = -seite * tb * 0.3; boden.rotation.y = seite < 0 ? Math.PI : 0; g.add(boden);
    // Bremsscheibe (gelocht angedeutet) + Sattel hinter den Speichen
    const scheibe = new THREE.Mesh(new THREE.CylinderGeometry(rr * 0.8, rr * 0.8, 0.028, 48), mat.scheibe);
    scheibe.rotation.x = Math.PI / 2; scheibe.position.z = seite * (h - 0.11); g.add(scheibe);
    const sattel = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.08, 0.07), mat.sattel);
    const wink = vorne ? Math.PI * 0.2 : Math.PI * 0.8; // vorn hinter, hinten vor der Achse
    sattel.position.set(Math.cos(wink) * rr * 0.72, Math.sin(wink) * rr * 0.72, seite * (h - 0.075));
    sattel.rotation.z = wink - Math.PI / 2; g.add(sattel);
    // Felgenhorn (glänzender Rand)
    const horn = new THREE.Mesh(new THREE.TorusGeometry(rr * 0.985, 0.012, 10, 72), mat.felge);
    horn.position.z = aussen; g.add(horn);
    // v17.3.0: Felgen-Design je Marke/Modell (Kevin: „alle Autos haben dieselben Felgen“)
    // Speiche = Keil von r0 bis r1 (Breite w0 innen, w1 außen), konkav zur Mitte, Winkel a, optional verdreht (dreh).
    const geoCache = {};
    const speiche = (a, r0, r1, w0, w1, tiefe = 0.045, dreh = 0, dicke = 0.03) => {
      const key = [r0, r1, w0, w1, tiefe, dreh, dicke].map((v) => v.toFixed(4)).join("|");
      let geo = geoCache[key];
      if (!geo) {
        const q = new THREE.Shape(); q.moveTo(r0, -w0 / 2); q.lineTo(r1, -w1 / 2 + dreh); q.lineTo(r1, w1 / 2 + dreh); q.lineTo(r0, w0 / 2); q.closePath();
        geo = new THREE.ExtrudeGeometry(q, { depth: dicke, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.006, bevelSegments: 3, steps: 1, curveSegments: 1 });
        const pa = geo.attributes.position; for (let k = 0; k < pa.count; k++) { const t = pa.getX(k) / (rr * 0.92); pa.setZ(k, pa.getZ(k) + tiefe * Math.pow(1 - Math.min(1, Math.max(0, t)), 1.5)); }
        geo.computeVertexNormals(); geoCache[key] = geo;
      }
      const m = new THREE.Mesh(geo, mat.felge);
      m.rotation.set(0, seite > 0 ? Math.PI : 0, a); m.position.z = aussen; g.add(m); return m;
    };
    const R1 = rr * 0.93, T = Math.PI * 2;
    if (stil === "fuenf") for (let k = 0; k < 5; k++) { speiche(k * T / 5 - 0.055, 0, R1, 0.026, 0.034, 0.05); speiche(k * T / 5 + 0.055, 0, R1, 0.026, 0.034, 0.05); } // 5 kräftige Speichen mit Mittelnut
    else if (stil === "y5") for (let k = 0; k < 5; k++) { const a = k * T / 5; speiche(a, 0, rr * 0.5, 0.032, 0.04); for (const d of [-1, 1]) { const m = speiche(a + d * 0.0, rr * 0.42, R1, 0.03, 0.026, 0.02, d * rr * 0.16, 0.026); m.position.z = aussen; } }
    else if (stil === "multi") for (let k = 0; k < 10; k++) speiche(k * T / 10, 0, R1, 0.018, 0.026, 0.05);
    else if (stil === "multi15") for (let k = 0; k < 15; k++) speiche(k * T / 15, 0, R1, 0.012, 0.02, 0.055);
    else if (stil === "rotor") for (let k = 0; k < 7; k++) speiche(k * T / 7, 0, R1, 0.03, 0.07, 0.035, rr * 0.22);
    else if (stil === "aero") {
      // geschlossene Aero-Felge (Elektroautos): Scheibe mit schmalen Schlitzen
      const sch = new THREE.Mesh(new THREE.CircleGeometry(R1, 64), mat.felge); sch.rotation.y = seite < 0 ? Math.PI : 0; sch.position.z = aussen + seite * 0.004; g.add(sch);
      for (let k = 0; k < 10; k++) { const a = k * T / 10, sl = new THREE.Mesh(new THREE.PlaneGeometry(rr * 0.42, 0.022), mat.felgeTief); sl.rotation.set(0, seite < 0 ? Math.PI : 0, a + 0.25); sl.position.set(Math.cos(a) * rr * 0.6, Math.sin(a) * rr * 0.6, aussen + seite * 0.006); g.add(sl); }
      for (let k = 0; k < 5; k++) speiche(k * T / 5 + T / 10, 0, R1, 0.03, 0.05, 0.0, 0, 0.012);
    } else for (let k = 0; k < 10; k++) speiche((Math.floor(k / 2) * (T / 5)) + (k % 2 ? 0.17 : -0.17), 0, rr * 0.92, 0.036, 0.06); // 5 Doppelspeichen
    const nabe = new THREE.Mesh(new THREE.CylinderGeometry(rr * 0.2, rr * 0.24, 0.06, 32), mat.felge);
    nabe.rotation.x = Math.PI / 2; nabe.position.z = aussen - seite * 0.035; g.add(nabe);
    for (let k = 0; k < 5; k++) { // Radschrauben
      const a = k * (Math.PI * 2 / 5) + Math.PI / 5, sc = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.02, 10), mat.chrom);
      sc.rotation.x = Math.PI / 2; sc.position.set(Math.cos(a) * rr * 0.13, Math.sin(a) * rr * 0.13, aussen - seite * 0.002); g.add(sc);
    }
    const deckel = new THREE.Mesh(new THREE.CircleGeometry(rr * 0.075, 24), mat.trim);
    deckel.position.z = aussen + seite * 0.0; deckel.rotation.y = seite < 0 ? Math.PI : 0; g.add(deckel);
    return g;
  }

  // ---------- Studio: v6.0.0 dunkle Bühne wie die 3D-Werkstatt (Bugatti-Look): Gitterboden, Spiegelung, Neon-Schein ----------
  const BODEN = "#070b11";
  function verlaufTextur(stops, w = 4, h = 256, radial = false) {
    const c = document.createElement("canvas"); c.width = radial ? h : w; c.height = h;
    const g = c.getContext("2d");
    const gr = radial ? g.createRadialGradient(h / 2, h / 2, 0, h / 2, h / 2, h / 2) : g.createLinearGradient(0, 0, 0, h);
    for (const [p, col] of stops) gr.addColorStop(p, col);
    g.fillStyle = gr; g.fillRect(0, 0, c.width, c.height);
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding;
    return t;
  }
  function studioUmgebung(renderer) {
    const env = new THREE.Scene();
    const raum = new THREE.Mesh(new THREE.BoxGeometry(24, 12, 24), new THREE.MeshBasicMaterial({ color: 0x55595f, side: THREE.BackSide }));
    raum.position.y = 5; env.add(raum);
    const flaeche = (w, h, pos, rot, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 1, 1).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(...pos); m.rotation.set(...rot); env.add(m); };
    flaeche(24, 24, [0, -0.9, 0], [-Math.PI / 2, 0, 0], 0.85); // heller Studioboden spiegelt sich in den Flanken
    flaeche(14, 5, [0, 10.9, 0], [Math.PI / 2, 0, 0], 5); // große Deckenbox
    flaeche(1.2, 10, [-5, 10.8, 0], [Math.PI / 2, 0, 0], 6);
    flaeche(1.2, 10, [5, 10.8, 0], [Math.PI / 2, 0, 0], 6);
    flaeche(16, 1.1, [0, 4.2, -11.9], [0, 0, 0], 4); // Lichtstreifen hinten (Kante im Lack)
    flaeche(16, 1.1, [0, 4.2, 11.9], [0, Math.PI, 0], 4);
    flaeche(6, 4, [-11.9, 4, 0], [0, Math.PI / 2, 0], 2.5);
    flaeche(6, 4, [11.9, 4, 0], [0, -Math.PI / 2, 0], 2.5);
    const pm = new THREE.PMREMGenerator(renderer);
    const tex = pm.fromScene(env, 0.02).texture;
    pm.dispose();
    return tex;
  }

  // Bühne: Boden mit Spiegelbild (Kopie des Autos, an y gespiegelt), weicher Schatten, Licht.
  function buehne(renderer, mitHintergrund) {
    const scene = new THREE.Scene();
    const foto = window.FridayFoto;
    // v1.175.0: echtes Studio-Licht (HDR-Aufnahme + Softboxen), sonst die alte selbst gerechnete Umgebung
    scene.environment = foto ? foto.umgebung(renderer, { hell: false, fertig: (t) => { scene.environment = t; } }) : studioUmgebung(renderer);
    if (mitHintergrund) {
      scene.background = verlaufTextur([[0, "#02060b"], [0.32, "#06101b"], [0.47, "#0b1a28"], [0.5, BODEN], [1, BODEN]]);
      scene.fog = new THREE.Fog(BODEN, 14, 38);
    }
    scene.add(new THREE.HemisphereLight(0xdfeaff, 0x1a222c, 0.5));
    const sonne = new THREE.DirectionalLight(0xffffff, 0.9); sonne.position.set(2, 8, -3); scene.add(sonne);
    // Spiegelboden: halbdurchsichtige Fläche über dem gespiegelten Auto; zur Kamera hin deckender (Spiegelung blendet aus).
    // Oben im Verlauf = Kameraseite (−z): dort deckend, unter dem Auto durchsichtiger (kräftige Spiegelung).
    // Stufen in Metern ab Automitte (z), Fläche 400 × 400 m, damit nirgends eine Kante zu sehen ist.
    const T = 400, stufe = (z, a) => [(z + T / 2) / T, `rgba(7,11,17,${a})`];
    const bodenTex = verlaufTextur([[0, "rgba(7,11,17,1)"], stufe(-7.2, 0.97), stufe(-4, 0.78), stufe(-2, 0.66), stufe(0, 0.62), stufe(2, 0.84), stufe(4, 0.97), [1, "rgba(7,11,17,1)"]], 4, 4096);
    const boden = new THREE.Mesh(new THREE.PlaneGeometry(T, T), new THREE.MeshBasicMaterial({ map: bodenTex, transparent: true, depthWrite: false, fog: true, toneMapped: false }));
    boden.rotation.x = -Math.PI / 2; boden.renderOrder = 1; scene.add(boden);
    const schatten = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: verlaufTextur([[0, "rgba(0,0,0,0.55)"], [0.55, "rgba(0,0,0,0.25)"], [1, "rgba(0,0,0,0)"]], 4, 256, true), transparent: true, depthWrite: false, toneMapped: false }));
    schatten.rotation.x = -Math.PI / 2; schatten.position.y = 0.004; schatten.renderOrder = 2; scene.add(schatten);
    // v1.175.0: echter Kontaktschatten (dunkel unter den Reifen, weich nach außen) statt nur einem runden Fleck
    const kontakt = foto ? foto.kontaktSchatten(renderer, { schichten: [{ hoehe: 0.22, weich: 1, dunkel: 1.1 }, { hoehe: 1.2, weich: 5, dunkel: 0.42 }] }) : null;
    if (kontakt) { scene.add(kontakt.gruppe); schatten.material.opacity = 0.35; }
    // Gitterboden + Neon-Schein unter dem Auto wie in der 3D-Werkstatt
    // als Textur-Fläche: Linien-Gitter fehlten auf manchen Grafikchips in Blickrichtung
    const gc = document.createElement("canvas"); gc.width = gc.height = 128;
    const gg = gc.getContext("2d"); gg.strokeStyle = "rgba(79,216,255,0.9)"; gg.lineWidth = 3; gg.strokeRect(0, 0, 128, 128);
    const gtex = new THREE.CanvasTexture(gc); gtex.wrapS = gtex.wrapT = THREE.RepeatWrapping; gtex.repeat.set(80, 80); gtex.anisotropy = 8;
    const gitter = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshBasicMaterial({ map: gtex, transparent: true, opacity: 0.28, depthWrite: false, toneMapped: false }));
    gitter.rotation.x = -Math.PI / 2; gitter.position.y = 0.003; gitter.renderOrder = 3;
    scene.add(gitter);
    const schein = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: verlaufTextur([[0, "rgba(79,216,255,0.42)"], [0.45, "rgba(79,216,255,0.12)"], [1, "rgba(79,216,255,0)"]], 4, 256, true), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    schein.rotation.x = -Math.PI / 2; schein.position.y = 0.005; schein.renderOrder = 4; scene.add(schein);
    return { scene, renderer, boden, schatten, kontakt, gitter, schein, auto: null, spiegel: null };
  }
  function setzeAuto(b, auto) {
    if (b === buehneLive) { zerlegenEnde(); if (aufbau) { const alt = aufbau; aufbau = null; if (alt.lack && alt.lackZiel) alt.lack.color.copy(alt.lackZiel); } }
    if (b.auto) { b.scene.remove(b.auto); if (b.auto !== auto) entsorge(b.auto); }
    b.auto = auto;
    b.scene.add(auto);
    spiegelNeu(b);
    b.kontakt?.rechne(b.scene, auto);
    const { L, B } = auto.userData.masse;
    b.schatten.scale.set(L * 1.12, B * 1.35, 1);
    b.schein?.scale.set(L * 2.2, L * 1.6, 1);
    // Boden-Verlauf: Mitte des Autos bei v = 0.5 → Fläche so legen, dass der deckende Teil zur Kamera (−z) zeigt.
    b.boden.position.set(0, 0, 0);
  }
  // Spiegelbild im Boden: Kopie des Autos, an y gespiegelt; blendet nach unten in die Bodenfarbe aus.
  function spiegelNeu(b) {
    if (b.spiegel) { b.scene.remove(b.spiegel); b.spiegel.traverse((k) => { if (k.isMesh) (Array.isArray(k.material) ? k.material : [k.material]).forEach((m) => m?.dispose?.()); }); }
    b.spiegel = b.auto.clone(true); b.spiegel.scale.y = -1;
    if (window.FridayFoto) window.FridayFoto.spiegelMaterial(b.spiegel, BODEN, Math.max(0.6, (b.auto.userData.masse?.H || 1.4) * 0.65));
    b.scene.add(b.spiegel);
  }
  function entsorge(o) {
    o.traverse((k) => { if (k.isMesh) { k.geometry?.dispose(); (Array.isArray(k.material) ? k.material : [k.material]).forEach((m) => m?.dispose?.()); } });
  }

  // Kamera: Seitenansicht von links (Front zeigt nach links wie auf Kevins Bildern).
  function kameraSetzen(cam, masse, yaw, pitch, aspekt, rand = 1.12) {
    const { L, H } = masse;
    const ziel = new THREE.Vector3(0, H * 0.46, 0);
    const vfov = (cam.fov * Math.PI) / 180;
    const breiteDist = (L * rand / 2) / Math.tan(Math.atan(Math.tan(vfov / 2) * aspekt));
    const hoeheDist = (H * 2.2 / 2) / Math.tan(vfov / 2);
    const d = Math.max(breiteDist, hoeheDist) + 1.2;
    cam.position.set(ziel.x + d * Math.cos(pitch) * Math.sin(yaw), ziel.y + d * Math.sin(pitch), ziel.z - d * Math.cos(pitch) * Math.cos(yaw));
    cam.lookAt(ziel);
  }

  // ---------- Live-Studio im Werkstatt-Fenster ----------
  let renderer = null, buehneLive = null, cam = null, raf = 0, ansicht = { yaw: 0, pitch: 0.06, drehen: false };
  let aktuell = null; // { marke, modell, farbe }
  const el = document.createElement("section");
  el.id = "autostudio"; el.className = "autostudio hidden"; el.setAttribute("aria-label", "Auto-Studio");
  el.innerHTML = `
    <canvas id="as-canvas" class="as-canvas"></canvas>
    <div id="as-fotobuehne" class="as-fotobuehne hidden" aria-label="Echte Fotos">
      <div class="as-foto-hg"></div>
      <img id="as-foto-gross" class="as-foto-gross" alt="">
      <span id="as-foto-laedt" class="as-lädt as-foto-laedt">echte Fotos werden geladen …</span>
      <button type="button" class="as-pfeil links" data-foto-schritt="-1" aria-label="Voriges Foto">‹</button>
      <button type="button" class="as-pfeil rechts" data-foto-schritt="1" aria-label="Nächstes Foto">›</button>
      <div id="as-foto-leiste" class="as-foto-leiste"></div>
      <div id="as-foto-quelle" class="as-foto-quelle"></div>
    </div>
    <header class="as-top">
      <div class="as-brand">FRIDAY · AUTO-STUDIO</div>
      <span class="as-top-knoepfe">
        <button type="button" id="as-x" class="as-knopf" title="Zurück zur Werkstatt">↩ Werkstatt</button>
        <button type="button" id="as-werkstatt-zu" class="as-knopf as-zu" title="Werkstatt ganz schließen (Esc)">⏻ Schließen</button>
      </span>
    </header>
    <div id="as-karte" class="as-karte"></div>
    <div class="as-leiste">
      <div id="as-farben" class="as-farben" aria-label="Lackfarbe"></div>
      <div class="as-knoepfe">
        <button type="button" data-modus="3d" class="as-knopf as-modus on" title="Von Friday selbst gebaut">🛠 Friday baut</button>
        <button type="button" data-modus="fotos" class="as-knopf as-modus" title="Fotos vom echten Auto zum Vergleich">📷 Vorbild</button>
        <button type="button" data-ansicht="seite" class="as-knopf on">Seite</button>
        <button type="button" data-ansicht="vorne" class="as-knopf">Schräg vorn</button>
        <button type="button" data-ansicht="hinten" class="as-knopf">Schräg hinten</button>
        <button type="button" data-ansicht="drehen" class="as-knopf">360°</button>
        <button type="button" id="as-reihe-knopf" class="as-knopf as-haupt">Modellreihe</button>
        <button type="button" id="as-zerlegen" class="as-knopf" title="Auto in seine Teile zerlegen">🔧 Zerlegen</button>
        <button type="button" id="as-foto" class="as-knopf">📸 Bild</button>
      </div>
    </div>
    <section id="as-reihe" class="as-reihe hidden" aria-label="Modellreihe">
      <div class="as-reihe-kopf"><button type="button" id="as-reihe-foto" class="as-knopf as-haupt">📸 Als Bild speichern</button><button type="button" id="as-reihe-x" class="as-knopf">✕</button></div>
      <div id="as-reihe-inhalt" class="as-reihe-inhalt"></div>
    </section>`;
  host.appendChild(el);

  const LACKE = [["Schwarz", "#14161b"], ["Weiß", "#e9ecef"], ["Grau", "#8d939b"], ["Silber", "#c9ccd1"], ["Rot", "#8e0f1d"], ["Blau", "#1d3f8c"], ["Dunkelblau", "#16264f"], ["Grün", "#2a4d3a"], ["Gelb", "#e8b21a"], ["Orange", "#e5621c"]];
  const FARBWORT = { schwarz: "#14161b", weiss: "#e9ecef", grau: "#8d939b", chrom: "#c9ccd1", rot: "#a3101f", blau: "#1d3f8c", gruen: "#2a4d3a", gelb: "#e8b21a", orange: "#e5621c", lila: "#4b2a7a", braun: "#5a3a22" };
  $("as-farben").innerHTML = LACKE.map(([n, h]) => `<button type="button" data-lack="${h}" title="${n}" style="--lack:${h}"></button>`).join("");

  function initLive() {
    if (renderer) return;
    renderer = new THREE.WebGLRenderer({ canvas: $("as-canvas"), antialias: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    buehneLive = buehne(renderer, true);
    cam = new THREE.PerspectiveCamera(26, 1, 0.1, 200);
    let zug = null;
    const c = renderer.domElement;
    c.addEventListener("pointerdown", (e) => { zug = { x: e.clientX, y: e.clientY, yaw: ansicht.yaw, pitch: ansicht.pitch }; c.setPointerCapture(e.pointerId); });
    c.addEventListener("pointermove", (e) => { if (!zug) return; if (Math.hypot(e.clientX - zug.x, e.clientY - zug.y) >= 6) { ansicht.drehen = false; knopfAn(null); } ansicht.yaw = zug.yaw + (e.clientX - zug.x) * 0.006; ansicht.pitch = clamp(zug.pitch + (e.clientY - zug.y) * 0.003, 0.0, zerleger ? 1.2 : 0.7); });
    c.addEventListener("pointerup", (e) => { if (zug && zerleger && Math.hypot(e.clientX - zug.x, e.clientY - zug.y) < 6) zerleger.tippen(e); zug = null; });
    window.addEventListener("resize", groesse);
  }
  function groesse() {
    if (!renderer) return;
    const c = renderer.domElement, w = c.clientWidth || 800, h = c.clientHeight || 500;
    renderer.setSize(w, h, false);
    cam.aspect = w / h; cam.updateProjectionMatrix();
  }
  function schleife(t) {
    raf = requestAnimationFrame(schleife);
    if (!buehneLive?.auto) return;
    if (ansicht.drehen) ansicht.yaw += zerleger ? 0.002 : 0.004;
    if (zerleger) { const dt = zgZeit ? Math.min(0.1, (t - zgZeit) / 1000) : 0.016; zgZeit = t; zerleger.update(dt); }
    if (aufbau) aufbauSchritt(t);
    const schmal = cam.aspect < 1.1;
    // Handy (hochkant): Auto etwas kleiner, Platz für die Datenkarte darüber; zerlegt braucht es mehr Platz
    kameraSetzen(cam, buehneLive.auto.userData.masse, ansicht.yaw, ansicht.pitch, cam.aspect, (schmal ? 1.08 : 1.5) * (zerleger ? 1.9 : 1));
    if (schmal) { cam.position.y += 0.35; cam.lookAt(0, buehneLive.auto.userData.masse.H * 0.75, 0); }
    renderer.render(buehneLive.scene, cam);
  }
  function knopfAn(name) { el.querySelectorAll("[data-ansicht]").forEach((b) => b.classList.toggle("on", b.dataset.ansicht === name)); }

  const zahl = (n) => (Number.isFinite(n) ? n.toFixed(1) : String(n)).replace(".", ",");
  const spitzeKurz = (s) => String(s || "").replace(/\s*\(.*\)\s*$/, "");
  function akzent(marke, gross = false) {
    const farben = marke.akzent?.length ? marke.akzent : ["#ff8a1e"];
    return `<span class="as-akzent${gross ? " gross" : ""}">${farben.map((c) => `<i style="background:${c}"></i>`).join("")}</span>`;
  }
  function datenZeilen(m) {
    return `<li>${escapeHtml(m.motor)}</li><li><b>${m.ps} PS</b></li><li>0–100 km/h: ${zahl(m.null100)} s</li><li>Spitze: ${escapeHtml(m.spitze)}</li>`;
  }
  // v10.2.0: Datenkarte einer Friday-Erfindung – Daten, Design-Ideen, Knöpfe für Spiel und Kurzfilm.
  const tsd = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  function erfundenKarte(a) {
    return `<ul class="as-daten">${datenZeilen(a)}<li>Reichweite: ${a.reichweite} km</li><li>${tsd(a.gewicht)} kg · ${a.sitze} Sitze · ca. ${tsd(a.preis)} €</li></ul>
      <ul class="as-erf-ideen">${a.besonderheiten.map((b) => `<li>${escapeHtml(b)}</li>`).join("")}</ul>
      <div class="as-erf-slogan">„${escapeHtml(a.slogan)}“ · Lack ${escapeHtml(a.farbName)}</div>
      <div class="as-erf-knoepfe"><button type="button" class="as-knopf as-haupt" data-erf-spiel="${escapeHtml(a.id)}">🎮 Spiel dazu</button><button type="button" class="as-knopf as-haupt" data-erf-film="${escapeHtml(a.id)}">🎬 Kurzfilm drehen</button></div>
      <div class="as-hinweis">Von Friday erfunden · gibt es nur hier</div>`;
  }
  /** Erfindung (Server: autoerfinder.js) → Marke + Modell fürs Studio. */
  function erfindungModell(a) {
    const marke = { id: `erf-${a.id}`, marke: a.marke, titel: a.marke, akzent: a.akzent, bremse: a.bremse, modelle: [] };
    const modell = { id: a.id, name: a.name, zusatz: `${a.klasse} · ${a.antriebWort}`, motor: a.motor, ps: a.ps, null100: a.null100, spitze: a.spitze, karosserie: a.karosserie, laenge: a.laenge, hoehe: a.hoehe, radstand: a.radstand, rad: a.rad, breite: a.breite, farbe: a.farbe, bremse: a.bremse, felge: a.felge, fluegel: a.fluegel, form: a.form, erfunden: true, auto: a, inReihe: false };
    marke.modelle.push(modell);
    return { marke, modell };
  }
  function zeigeKarte() {
    const { marke, modell } = aktuell;
    const wiki = aktuell.wiki;
    $("as-karte").innerHTML = `<div class="as-marke">${akzent(marke)}<span>${escapeHtml(marke.titel)}</span></div>
      <h2 class="as-name">${escapeHtml(modell.name)}</h2>${modell.zusatz ? `<div class="as-zusatz">${escapeHtml(modell.zusatz)}</div>` : ""}
      ${modell.erfunden ? erfundenKarte(modell.auto) : modell.frei
        ? `<p class="as-wiki">${wiki?.text ? escapeHtml(wiki.text) : "Steckbrief wird geladen …"}</p>${wiki?.link ? `<div class="as-hinweis">Text: <a href="${escapeHtml(wiki.link)}" target="_blank" rel="noopener">Wikipedia</a> · noch nicht in Fridays Datenbank</div>` : ""}`
        : `<ul class="as-daten">${datenZeilen(modell)}</ul>
      ${modell.genHinweis ? `<div class="as-gen">${escapeHtml(modell.genHinweis)}</div>` : ""}
      <div class="as-hinweis">Herstellerangaben, gerundet · je nach Ausstattung</div>`}
      <div id="as-echt" class="as-quelle"></div>`;
    echtHinweis();
    el.querySelectorAll("[data-lack]").forEach((b) => b.classList.toggle("on", b.dataset.lack.toLowerCase() === aktuell.farbe.toLowerCase()));
    $("as-reihe-knopf").classList.toggle("hidden", reiheVon(marke).length < 2);
    karteMessen();
  }
  // v9.8.0 iPhone: Foto beginnt direkt unter der Datenkarte (Karte ist unterschiedlich hoch)
  function karteMessen() {
    requestAnimationFrame(() => {
      const k = $("as-karte"); if (!k || el.classList.contains("hidden")) return;
      el.style.setProperty("--as-karte-unten", `${Math.round(k.getBoundingClientRect().bottom - el.getBoundingClientRect().top + 10)}px`);
    });
  }
  window.addEventListener("resize", karteMessen);
  // v1.175.0: Hinweis "Fridays Zeichnung" + Knopf für ein echtes 3D-Modell (Sketchfab, kostenloser Schlüssel)
  let echtLaeuft = false;
  function echtHinweis(text) {
    const box = $("as-echt");
    if (!box || !aktuell || aktuell.echt || aktuell.modell.erfunden) return;
    if (echtLaeuft) { box.innerHTML = "⏳ Friday lädt ein fremdes 3D-Modell zum Vergleich …"; return; }
    if (text === "schluessel") {
      box.innerHTML = `<span>🔑 Einmalig einen kostenlosen Sketchfab-Schlüssel einfügen (<a href="https://sketchfab.com/settings/password" target="_blank" rel="noopener">sketchfab.com → Einstellungen → Password &amp; API</a>):</span>
        <span class="as-schluessel"><input type="password" autocomplete="off" placeholder="API-Schlüssel" aria-label="Sketchfab-Schlüssel"><button type="button" data-as-schluessel>Verbinden</button></span>`;
      return;
    }
    // v17.3.0: Fremdes Modell nur zum Vergleich, klar als „nicht von Friday“ beschriftet
    if (kiLaeuft) { box.innerHTML = `⏳ ${escapeHtml(kiLaeuft)}`; return; }
    if (text === "ki-frage") {
      box.innerHTML = `<span>✨ Eine KI baut dieses Auto als echt aussehendes 3D-Modell. Kostet einmal ${escapeHtml(aktuell.ki?.preis || "etwa 40 Cent")} Tripo-Guthaben, danach ist es gespeichert.</span> <button type="button" data-as-ki-ja>Ja, echt bauen</button> <button type="button" data-as-ki-nein>Nein</button>`;
      return;
    }
    // v17.3.0: Kevin will alle Autos so echt wie den KI-A6 → Knopf „Echt bauen lassen“ (fragt vorher mit Preis)
    const kiKnopf = aktuell.modell.frei || aktuell.modell.erfunden ? "" : `<button type="button" data-as-ki>✨ Echt bauen lassen</button> `;
    const fremdKnopf = `${kiKnopf}<button type="button" data-as-echt>Fremdes 3D-Modell zum Vergleich</button>`;
    if (aktuell.modus === "fotos" && !text) { box.innerHTML = `${aktuell.modell.frei ? "" : "Fotos = Vorbild. "}${fremdKnopf}`; karteMessen(); return; }
    box.innerHTML = `${text ? `${escapeHtml(text)} · ` : aktuell.modell.frei ? "" : "🛠 Von Friday selbst gebaut (nach den echten Maßen). "}${fremdKnopf}`;
  }
  // ---------- v17.3.0: echte KI-3D-Autos (Tripo) ----------
  let kiLaeuft = "";
  const kiDatei = (m) => ({ id: `ki-${m.id}`, url: `/api/autos/ki/${encodeURIComponent(m.id)}/glb`, name: `${aktuell?.marke?.marke || ""} ${m.name}`.trim(), laenge: m.laenge, ki: true });
  async function kiPruefen(a) {
    let r = null;
    try { r = await (await window.Friday.api(`/api/autos/ki/${encodeURIComponent(a.modell.id)}`)).json(); } catch { r = null; }
    if (aktuell !== a) return;
    if (!r?.ok) { umrissAnwenden(a); return; }
    a.ki = r;
    if (r.da && await echt(kiDatei(a.modell))) return; // fertiges KI-Modell → gleich zeigen
    umrissAnwenden(a);
    if (r.auftrag && !r.auftrag.ende) kiVerfolgen(a);
    else echtHinweis();
  }
  async function kiBestellen() {
    const a = aktuell;
    if (!a) return;
    kiLaeuft = "Friday bestellt das Modell …"; echtHinweis();
    let r = null;
    try { r = await (await window.Friday.api(`/api/autos/ki/${encodeURIComponent(a.modell.id)}`, { method: "POST", body: JSON.stringify({ ja: true, name: `${a.marke.marke} ${a.modell.name}` }) })).json(); } catch { r = { ok: false, error: "Friday ist gerade nicht erreichbar." }; }
    kiLaeuft = "";
    if (aktuell !== a) return;
    if (!r?.ok) { echtHinweis(r?.grund === "kein-schluessel" ? "Tripo ist noch nicht verbunden: Werkzeuge → Verbindungen → 🚗 Tripo" : r?.error || "Das hat nicht geklappt."); return; }
    if (r.da) { await echt(kiDatei(a.modell)); return; }
    kiVerfolgen(a);
  }
  async function kiVerfolgen(a) {
    kiLaeuft = "Die KI baut das Auto (meist 3–6 Minuten) …"; echtHinweis();
    for (let i = 0; i < 240 && aktuell === a; i++) {
      await new Promise((ok) => setTimeout(ok, 5000));
      let r = null;
      try { r = await (await window.Friday.api(`/api/autos/ki/${encodeURIComponent(a.modell.id)}`)).json(); } catch { continue; }
      if (aktuell !== a) break;
      if (r?.da) { kiLaeuft = ""; await echt(kiDatei(a.modell)); return; }
      if (r?.auftrag?.ende) { kiLaeuft = ""; echtHinweis(r.auftrag.text); return; }
      if (r?.auftrag?.text) { kiLaeuft = r.auftrag.text; echtHinweis(); }
    }
    kiLaeuft = "";
  }
  async function echtHolen() {
    if (!aktuell || echtLaeuft) return;
    if (aktuell.fremd && await echt(aktuell.fremd)) return; // v17.3.0: liegt schon bereit (Bibliothek/Sketchfab)
    const fuer = aktuell.modell.id;
    echtLaeuft = true; echtHinweis();
    let r = null;
    try { r = await (await window.Friday.api("/api/modelle/auto", { method: "POST", body: JSON.stringify({ suche: `${aktuell.marke.marke} ${aktuell.modell.name}`, laenge: aktuell.modell.laenge }) })).json(); } catch { r = { ok: false, text: "Friday ist gerade nicht erreichbar." }; }
    echtLaeuft = false;
    if (!aktuell || aktuell.modell.id !== fuer) return;
    if (r?.ok && r.datei && await echt(r.datei)) return;
    if (r?.grund === "kein-schluessel" || r?.grund === "schluessel-falsch") { echtHinweis("schluessel"); return; }
    echtHinweis(r?.text || "Kein passendes Modell gefunden.");
  }
  el.addEventListener("click", async (e) => {
    if (e.target.closest("[data-as-echt]")) { echtHolen(); return; }
    if (e.target.closest("[data-as-ki]")) { echtHinweis("ki-frage"); return; }
    if (e.target.closest("[data-as-ki-nein]")) { echtHinweis(); return; }
    if (e.target.closest("[data-as-ki-ja]")) { kiBestellen(); return; }
    const k = e.target.closest("[data-as-schluessel]");
    if (!k) return;
    const token = k.parentElement.querySelector("input")?.value || "";
    k.disabled = true;
    let r = null;
    try { r = await (await window.Friday.api("/api/modelle/sketchfab", { method: "POST", body: JSON.stringify({ token }) })).json(); } catch { r = { ok: false, error: "Friday ist gerade nicht erreichbar." }; }
    k.disabled = false;
    if (r?.ok) echtHolen(); else echtHinweis(r?.error || "Der Schlüssel hat nicht geklappt.");
  });
  // v6.0.0: Daten der passenden Generation (M5 E34 statt aktuellem M5), Liste kommt vom Server (generationen).
  function mitGeneration(modell, gen) {
    if (!gen) return modell;
    return { ...modell, name: gen.name || modell.name, motor: gen.motor, ps: gen.ps, null100: gen.null100, spitze: gen.spitze, laenge: gen.laenge, zusatz: `${gen.code} · ${gen.von}–${gen.bis > 2090 ? "heute" : gen.bis}`, genHinweis: gen.hinweis || "", gen: gen.code };
  }
  function generationZu(modell, text) {
    const t = ` ${String(text || "").toLowerCase().replace(/[_()[\],.-]+/g, " ")} `;
    const jahr = Number((t.match(/\b(19[5-9]\d|20[0-3]\d)\b/) || [])[1] || 0);
    return (modell.generationen || []).find((g) => (g.codes || [g.code]).some((c) => t.includes(` ${c.toLowerCase()} `)) || (jahr && jahr >= g.von && jahr <= g.bis)) || null;
  }
  // Sieht der Modellname nach einer anderen Generation aus, die Friday nicht kennt? ("E21", "1972", "W124")
  const fremdeGeneration = (text) => /\b([efg]\d{2}|w\d{3}|b\d|c\d|19[5-9]\d|200\d|201\d)\b/i.test(String(text || ""));
  const reiheVon = (marke) => (marke.modelle || []).filter((m) => m.inReihe !== false);

  function zeigeModell(marke, modell, farbe, wartet = false, modus = "3d") {
    initLive();
    const vorher = aktuell;
    aktuell = { marke, modell, farbe: farbe || modell.farbe || "#14161b", wartet, modus, fotos: null, fotoNr: 0, fremd: vorher?.modell?.id === modell.id ? vorher.fremd : null };
    if (wartet) { const a = aktuell; setTimeout(() => { if (aktuell === a && !a.echt) { a.wartet = false; echtHinweis(); } }, 95000); }
    el.classList.remove("ist-echt");
    if (modell.frei) { if (buehneLive.auto) { buehneLive.scene.remove(buehneLive.auto); buehneLive.scene.remove(buehneLive.spiegel); buehneLive.auto = null; } }
    else {
      setzeAuto(buehneLive, baueAuto(modell, aktuell.farbe));
      // v17.3.0: neues Auto → Friday baut es sichtbar auf (Umlackieren baut nicht neu)
      if (vorher?.modell?.id !== modell.id || vorher?.echt) aufbauStarten(modell, aktuell.farbe);
    }
    zeigeKarte();
    modusSetzen(modell.erfunden ? "3d" : modus);
    if (!modell.erfunden) fotosZeigen(aktuell); // v10.2.0: eine Erfindung hat keine Fotos, nur Fridays 3D-Modell
    // v17.3.0: liegt ein KI-Modell bereit, wird es gezeigt (kein Vermessen nötig), sonst vermisst Friday nach Fotos
    if (!modell.erfunden && !modell.frei) { if (kiAus) umrissAnwenden(aktuell); else kiPruefen(aktuell); }
    kiAus = false;
  }
  let kiAus = false; // „Fridays eigenes Modell zeigen“ → einmal ohne KI-Modell

  // ---------- v17.3.0: Friday guckt sich das echte Auto auf Fotos ab ----------
  // Kevin: „… dass sie sich bei echten Autos aus dem Netz Karosserie, Felgen, Scheiben, Türgriffe, Lichter abguckt und dann selbst baut“.
  // Bis zu 3 Fotos (verkleinert) → Server lässt Claude die Seitenansicht vermessen → baueAuto formt nach diesen Linien.
  function verkleinern(url, max = 1280) {
    return new Promise((ok) => {
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement("canvas"); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        try { ok(c.toDataURL("image/jpeg", 0.85).split(",")[1] || ""); } catch { ok(""); }
      };
      img.onerror = () => ok("");
      img.src = url;
    });
  }
  async function umrissAnwenden(a) {
    const m = a.modell;
    if (!m?.id || umrissCache.has(m.id)) return;
    let r = null;
    try { r = await (await window.Friday.api(`/api/autos/umriss/${encodeURIComponent(m.id)}`)).json(); } catch { return; }
    if (!r?.ok) {
      const liste = await fotosHolen(m);
      if (aktuell !== a || !liste?.ok || !liste.fotos?.length) return;
      meldung("📐 Friday vermisst das echte Auto auf den Fotos …");
      const bilder = [];
      for (const fo of liste.fotos.slice(0, 3)) { const url = await fotoUrl(fo); const data = url ? await verkleinern(url) : ""; if (data) bilder.push({ data, mediaType: "image/jpeg" }); }
      if (!bilder.length || aktuell !== a) return;
      try { r = await (await Promise.race([new Promise((_, nein) => setTimeout(() => nein(new Error("zu lange")), 90000)), window.Friday.api(`/api/autos/umriss/${encodeURIComponent(m.id)}`, { method: "POST", body: JSON.stringify({ name: `${a.marke?.marke || ""} ${m.name}`.trim(), bilder }) })])).json(); } catch { r = null; }
      if (!r?.ok) { if (aktuell === a) meldung(`📐 Vermessen ging nicht${r?.error ? `: ${r.error}` : ""} – Friday baut nach den Maßen.`); return; }
    }
    umrissCache.set(m.id, r.umriss);
    if (aktuell !== a || a.echt || buehneLive?.auto?.userData?.echt) return;
    // Kevin: „nicht dass der Bau jetzt 10 Minuten dauert“ – das Auto steht sofort da, die Vermessung läuft nebenher;
    // danach wird die Form nur still ausgetauscht (kein zweiter Aufbau). Beim nächsten Mal ist sie sofort da.
    const lief = !!aufbau;
    setzeAuto(buehneLive, baueAuto(m, a.farbe));
    if (lief) aufbauStarten(m, a.farbe); else meldung(`📐 ${m.name}: Form nach echten Fotos angepasst.`);
  }

  // ---------- v17.3.0: Friday baut das Auto sichtbar auf (wie Windrad/Brücke in der Werkstatt) ----------
  // 1 Räder & Bremsen → 2 Karosserie wächst vom Boden hoch → 3 Dach, Säulen & Scheiben → 4 Licht, Grill & Details → 5 Lack.
  let aufbau = null;
  const BAU_TEXTE = ["Räder, Felgen & Bremsen", "Karosserie aus Blech", "Dach, Säulen & Scheiben", "Licht, Grill & Details", "Lack & Klarlack"];
  function aufbauStarten(modell, farbe) {
    const auto = buehneLive?.auto;
    if (!auto || auto.userData.echt) return;
    const [unterbau, aufbauNetz] = auto.children;
    const teile = auto.children.map((o, i) => {
      let stufe = 3;
      if (i === 0) stufe = 1; else if (i === 1) stufe = 2;
      else if (o.userData.bauStufe != null) stufe = o.userData.bauStufe;
      else if (o.userData.zuKarosserie) stufe = 1;
      else if (o.isGroup || o.type === "Group") stufe = 0;
      else if (o.geometry?.type === "CircleGeometry" && o.material === unterbau.material?.[1]) stufe = 1; // Radhäuser gehören zum Blech
      return { o, stufe, pos: o.position.clone(), skal: o.scale.clone() };
    });
    let gurt = 0.9;
    aufbauNetz?.geometry?.computeBoundingBox?.(); if (aufbauNetz?.geometry?.boundingBox) gurt = aufbauNetz.geometry.boundingBox.min.y;
    const lack = unterbau.material?.[0], lackZiel = lack?.color?.clone();
    if (lack) lack.color.setRGB(0.32, 0.34, 0.37); // grundiert (Grau) bis zum letzten Schritt
    if (buehneLive.spiegel) buehneLive.spiegel.visible = false;
    for (const t of teile) t.o.visible = false;
    aufbau = { teile, t0: 0, stufe: -1, gurt, lack, lackZiel, name: `${modell.name}`, vermessen: umrissCache.has(modell.id) };
  }
  const DAUER = 0.9; // Sekunden je Schritt
  function aufbauSchritt(t) {
    const a = aufbau;
    if (!a.t0) a.t0 = t;
    const zeit = (t - a.t0) / 1000, st = Math.floor(zeit / DAUER), k = smooth((zeit % DAUER) / DAUER);
    if (st !== a.stufe && st < BAU_TEXTE.length) { a.stufe = st; meldung(`🛠 Friday baut · Schritt ${st + 1}/${BAU_TEXTE.length}: ${BAU_TEXTE[st]}`); }
    for (const p of a.teile) {
      const o = p.o;
      if (p.stufe > st) { o.visible = false; continue; }
      o.visible = true;
      const f = p.stufe === st ? k : 1;
      o.position.copy(p.pos); o.scale.copy(p.skal);
      if (p.stufe === 0) o.position.y = p.pos.y + (1 - f) * 0.8; // Räder senken sich auf den Boden
      else if (p.stufe === 1) o.scale.y = Math.max(0.001, f); // Blech wächst vom Boden hoch
      else if (p.stufe === 2) { o.scale.y = Math.max(0.001, f); o.position.y = a.gurt * (1 - o.scale.y); } // Dach wächst aus der Gürtellinie
      else if (p.stufe === 3) o.position.y = p.pos.y + (1 - f) * 0.35; // Anbauteile werden von oben eingesetzt
    }
    if (st >= 4 && a.lack && a.lackZiel) a.lack.color.copy(new THREE.Color(0.32, 0.34, 0.37).lerp(a.lackZiel, st > 4 ? 1 : k));
    if (st > 4) aufbauEnde();
  }
  function aufbauEnde() {
    const a = aufbau; if (!a) return;
    aufbau = null;
    for (const p of a.teile) { p.o.visible = true; p.o.position.copy(p.pos); p.o.scale.copy(p.skal); }
    if (a.lack && a.lackZiel) a.lack.color.copy(a.lackZiel);
    if (buehneLive?.auto) { spiegelNeu(buehneLive); buehneLive.kontakt?.rechne(buehneLive.scene, buehneLive.auto); }
    meldung(`✓ ${a.name} fertig – komplett von Friday gebaut${a.vermessen ? ", nach echten Fotos vermessen" : ""}.`);
  }

  // ---------- v9.8.0: Echte Fotos ----------
  const fotoListen = new Map(), blobUrls = new Map();
  function fotosHolen(modell) {
    const key = modell.frei ? `q:${modell.suche}` : `${modell.id}|${modell.gen || ""}`;
    if (!fotoListen.has(key)) {
      const q = modell.frei ? `q=${encodeURIComponent(modell.suche)}` : `id=${encodeURIComponent(modell.id)}${modell.gen ? `&gen=${encodeURIComponent(modell.gen)}` : ""}`;
      const p = window.Friday.api(`/api/autos/fotos?${q}`).then((r) => r.json()).catch(() => ({ ok: false, fotos: [] }));
      fotoListen.set(key, p);
      p.then((r) => { if (!r?.ok) setTimeout(() => fotoListen.delete(key), 60000); }); // offline: später nochmal versuchen
    }
    return fotoListen.get(key);
  }
  async function fotoUrl(f) {
    if (!f?.bild) return "";
    if (!blobUrls.has(f.id)) {
      blobUrls.set(f.id, window.Friday.api(f.bild).then(async (r) => (r.ok ? URL.createObjectURL(await r.blob()) : "")).catch(() => ""));
    }
    const url = await blobUrls.get(f.id);
    if (!url) blobUrls.delete(f.id);
    return url;
  }
  const nachweis = (f) => `Foto: ${escapeHtml(f.autor || "unbekannt")} · ${escapeHtml(f.lizenz || "")}${/^https:\/\//.test(f.seite || "") ? ` · <a href="${escapeHtml(f.seite)}" target="_blank" rel="noopener">Wikimedia Commons</a>` : " · Wikimedia Commons"}`;
  async function fotosZeigen(a) {
    const buehne = $("as-fotobuehne");
    buehne.classList.add("laedt");
    $("as-foto-gross").removeAttribute("src");
    $("as-foto-leiste").innerHTML = ""; $("as-foto-quelle").innerHTML = "";
    const r = await fotosHolen(a.modell);
    if (aktuell !== a) return;
    if (a.modell.frei && (r?.text || r?.link)) { a.wiki = { text: r.text || "", link: r.link || "" }; zeigeKarte(); }
    a.fotos = r?.ok ? r.fotos : [];
    if (!a.fotos.length) {
      buehne.classList.remove("laedt");
      if (a.modell.frei) { $("as-foto-laedt").textContent = "Keine freien Fotos gefunden – ist Friday online?"; return; }
      // Keine Fotos (offline): dann Fridays 3D-Modell, mit ehrlichem Hinweis
      if (a.modus === "fotos") { modusSetzen("3d"); meldung("Keine Vorbild-Fotos erreichbar – hier ist Fridays eigenes Modell."); }
      return;
    }
    $("as-foto-leiste").innerHTML = a.fotos.map((f, i) => `<button type="button" data-foto-nr="${i}" class="${i === 0 ? "on" : ""}" aria-label="Foto ${i + 1}"><img alt=""></button>`).join("");
    a.fotos.forEach(async (f, i) => { const u = await fotoUrl(f); const img = $("as-foto-leiste").querySelector(`[data-foto-nr="${i}"] img`); if (u && img && aktuell === a) img.src = u; });
    fotoWaehlen(0);
  }
  async function fotoWaehlen(nr) {
    const a = aktuell;
    if (!a?.fotos?.length) return;
    a.fotoNr = (nr + a.fotos.length) % a.fotos.length;
    const f = a.fotos[a.fotoNr];
    el.querySelectorAll("[data-foto-nr]").forEach((b) => b.classList.toggle("on", Number(b.dataset.fotoNr) === a.fotoNr));
    $("as-foto-quelle").innerHTML = nachweis(f);
    el.classList.toggle("ein-foto", a.fotos.length < 2);
    const url = await fotoUrl(f);
    if (aktuell !== a || a.fotos[a.fotoNr] !== f) return;
    const img = $("as-foto-gross");
    img.alt = `${a.marke.titel} ${a.modell.name}`;
    img.onload = () => $("as-fotobuehne").classList.remove("laedt");
    img.src = url;
    $("as-fotobuehne").querySelector(".as-foto-hg").style.backgroundImage = url ? `url("${url}")` : "";
  }
  function modusSetzen(modus) {
    if (!aktuell) return;
    // Freie Autos (nicht in der Datenbank) haben kein Friday-Modell – 3D nur mit echtem 3D-Modell.
    if (modus === "3d" && aktuell.modell.frei && !aktuell.echt) { meldung("Dieses Auto steht noch nicht in Fridays Datenbank – darum zeige ich Fotos vom Vorbild."); modus = "fotos"; }
    aktuell.modus = modus;
    const fotos = modus === "fotos";
    el.classList.toggle("foto-an", fotos);
    $("as-fotobuehne").classList.toggle("hidden", !fotos);
    el.querySelectorAll("[data-modus]").forEach((b) => b.classList.toggle("on", b.dataset.modus === modus));
    const k3d = el.querySelector('[data-modus="3d"]');
    k3d.textContent = aktuell.echt ? (aktuell.echt.ki ? "✨ KI-3D" : "🧊 Fremdes 3D") : "🛠 Friday baut";
    k3d.classList.toggle("hidden", Boolean(aktuell.modell.frei && !aktuell.echt));
    el.querySelector('[data-modus="fotos"]')?.classList.toggle("hidden", Boolean(aktuell.modell.erfunden));
    if (fotos) zerlegenEnde();
    echtHinweis();
  }

  // ---------- Modellreihe (wie die TikTok-Bilder) ----------
  const FOTO_H = 600, SCHRIFT = "#f2f5f8"; // v6.0.0: helle Schrift auf dunkler Bühne
  let fotoRenderer = null, fotoBuehne = null, fotoCam = null;
  const bildCache = new Map();
  function fotoInit() {
    if (fotoRenderer) return;
    const c = document.createElement("canvas");
    fotoRenderer = new THREE.WebGLRenderer({ canvas: c, antialias: true, preserveDrawingBuffer: true });
    fotoRenderer.setPixelRatio(1);
    fotoRenderer.setSize(1200, FOTO_H, false);
    fotoRenderer.outputEncoding = THREE.sRGBEncoding;
    fotoRenderer.toneMapping = THREE.ACESFilmicToneMapping;
    fotoBuehne = buehne(fotoRenderer, false);
    fotoBuehne.scene.background = new THREE.Color(BODEN).convertSRGBToLinear(); // gleiche Farbe wie das Blatt → nahtlos
    fotoBuehne.gitter.visible = false; // Gitter endet sonst hart am Bildrand
    fotoCam = new THREE.PerspectiveCamera(16, 1200 / FOTO_H, 0.1, 200);
  }
  // Ein Foto des Autos (Seitenansicht) als Bild-URL. Alle Autos einer Reihe im selben Maßstab (größtes = Bildbreite).
  function fotoVon(modell, farbe, massstabL) {
    const key = `${modell.id}|${farbe}|${massstabL}`;
    if (bildCache.has(key)) return bildCache.get(key);
    fotoInit();
    const auto = baueAuto(modell, farbe);
    setzeAuto(fotoBuehne, auto);
    // gleiche Kamera für alle: am längsten Auto der Reihe ausgerichtet, Auto rechtsbündig wie auf den Vorlagen
    // Abstand so, dass das längste Auto der Reihe ~94 % der Bildbreite füllt; Spiegelung unten im Bild.
    const hf = 2 * Math.atan(Math.tan((fotoCam.fov * Math.PI) / 360) * fotoCam.aspect);
    const d = Math.max((massstabL * 1.08 / 2) / Math.tan(hf / 2), 1.55 / Math.tan((fotoCam.fov * Math.PI) / 360)) + 0.95;
    const xc = (massstabL - auto.userData.masse.L) / 2; // kürzere Autos rechtsbündig wie auf den Vorlagen
    fotoCam.position.set(-xc, 0.95, -d);
    fotoCam.lookAt(-xc, 0.62, 0);
    fotoRenderer.render(fotoBuehne.scene, fotoCam);
    const url = fotoRenderer.domElement.toDataURL("image/png");
    bildCache.set(key, url);
    return url;
  }
  const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
  async function zeigeReihe(marke) {
    const liste = reiheVon(marke);
    const inhalt = $("as-reihe-inhalt");
    $("as-reihe").classList.remove("hidden");
    inhalt.innerHTML = `<header class="as-reihe-titel">${akzent(marke, true)}<h2>${escapeHtml(marke.titel)}</h2></header>
      <ol class="as-reihe-liste">${liste.map((m, i) => `<li data-i="${i}" tabindex="0" title="Im Studio ansehen">
        <div class="as-reihe-text"><h3>${akzent(marke)}${escapeHtml(m.name)}</h3>${m.zusatz ? `<small>${escapeHtml(m.zusatz)}</small>` : ""}
        <ul>${datenZeilen({ ...m, spitze: spitzeKurz(m.spitze) })}</ul>
        <div class="as-balken" title="Leistung im Vergleich"><i style="width:${Math.round((m.ps / Math.max(...liste.map((x) => x.ps))) * 100)}%;background:${(marke.akzent || ["#ff8a1e"]).slice(-1)[0]}"></i></div></div>
        <div class="as-reihe-bild"><span class="as-lädt">Friday baut …</span></div></li>`).join("")}</ol>
      <p class="as-reihe-fuss">Alle Autos hat Friday selbst gebaut (nach den echten Maßen) · Werte: Herstellerangaben, gerundet, je nach Ausstattung</p>`;
    inhalt.scrollTop = 0;
    const maxL = Math.max(...liste.map((m) => m.laenge));
    // v17.3.0: Kevin will Fridays eigene Autos sehen, keine fremden Fotos – jedes Auto der Reihe baut Friday selbst.
    for (const [i, m] of liste.entries()) {
      await frame();
      if ($("as-reihe").classList.contains("hidden")) return;
      const zelle = inhalt.querySelector(`li[data-i="${i}"] .as-reihe-bild`);
      if (zelle) zelle.innerHTML = `<img alt="${escapeHtml(m.name)}" src="${fotoVon(m, m.farbe, maxL)}"><small>🛠 von Friday gebaut</small>`;
    }
  }
  const reiheFotos = new Map();
  $("as-reihe-inhalt").addEventListener("click", (e) => {
    const li = e.target.closest("li[data-i]");
    if (!li || !aktuell) return;
    if (e.target.closest("a")) return; // Bildnachweis-Link
    const m = reiheVon(aktuell.marke)[Number(li.dataset.i)];
    $("as-reihe").classList.add("hidden");
    zeigeModell(aktuell.marke, m, m.farbe);
  });

  // ---------- Als Bild speichern ----------
  function lade(url) { return new Promise((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = fail; i.src = url; }); }
  function hintergrund(g, w, h) {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, "#0b1a28"); gr.addColorStop(0.12, BODEN); gr.addColorStop(1, BODEN);
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  }
  function akzentMalen(g, farben, x, y, hoch) {
    const b = hoch * 0.42;
    (farben?.length ? farben : ["#ff8a1e"]).forEach((c, i) => {
      g.fillStyle = c; g.beginPath();
      const x0 = x + i * (b + 4);
      g.moveTo(x0 + hoch * 0.35, y); g.lineTo(x0 + hoch * 0.35 + b, y); g.lineTo(x0 + b, y + hoch); g.lineTo(x0, y + hoch); g.closePath(); g.fill();
    });
    return (farben?.length || 1) * (b + 4) + hoch * 0.35 + 8;
  }
  async function reiheAlsBild(marke) {
    const liste = reiheVon(marke), W = 1080, H = 1920;
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    const g = c.getContext("2d");
    hintergrund(g, W, H);
    g.fillStyle = SCHRIFT;
    g.font = "italic 900 84px system-ui, -apple-system, 'Helvetica Neue', Arial, sans-serif";
    const tw = g.measureText(marke.titel).width;
    const aw = akzentMalen(g, marke.akzent, (W - tw) / 2 - 90, 92, 62);
    g.fillStyle = SCHRIFT;
    g.fillText(marke.titel, (W - tw) / 2 - 90 + aw, 150);
    const top = 220, zeile = (H - top - 60) / liste.length;
    const maxL = Math.max(...liste.map((m) => m.laenge));
    for (let i = 0; i < liste.length; i++) {
      const m = liste[i], y = top + i * zeile;
      const echtFoto = reiheFotos.get(m.id);
      const bw = 640, bh = Math.min(zeile - 24, bw / 1.6);
      if (echtFoto) {
        // echtes Foto: mittig zugeschnitten, abgerundet
        const img = await lade(echtFoto.url);
        const zx = W - bw - 24, zy = y + (zeile - bh) / 2, k = Math.max(bw / img.width, bh / img.height);
        const sw = bw / k, sh = bh / k;
        g.save(); g.beginPath(); g.roundRect?.(zx, zy, bw, bh, 18) || g.rect(zx, zy, bw, bh); g.clip();
        g.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, zx, zy, bw, bh); g.restore();
        g.font = "500 13px system-ui, sans-serif"; g.fillStyle = "#8a95a3";
        g.fillText(`Foto: ${echtFoto.f.autor} · ${echtFoto.f.lizenz} · Wikimedia Commons`.slice(0, 90), zx, zy + bh + 16);
      } else {
        const img = await lade(fotoVon(m, m.farbe, maxL));
        const bh2 = 700 * (FOTO_H / 1200);
        g.drawImage(img, W - 710, y + zeile * 0.5 - bh2 * 0.62, 700, bh2);
      }
      g.fillStyle = SCHRIFT;
      g.font = "italic 900 50px system-ui, -apple-system, 'Helvetica Neue', Arial, sans-serif";
      const a = akzentMalen(g, marke.akzent, 36, y + zeile * 0.18, 40);
      let name = m.name;
      while (g.measureText(name).width > 380 - a && name.length > 4) name = name.slice(0, -2);
      g.fillText(name === m.name ? name : `${name}…`, 36 + a, y + zeile * 0.18 + 38);
      g.font = "500 24px system-ui, -apple-system, 'Helvetica Neue', Arial, sans-serif";
      const motor = m.motor.length > 30 ? m.motor.replace(/,.*$/, "") : m.motor;
      [motor, `${m.ps} PS`, `0–100 km/h: ${zahl(m.null100)} s`, `Spitze: ${spitzeKurz(m.spitze)}`].forEach((t, k) => {
        g.font = `${k === 1 ? 800 : 500} 25px system-ui, -apple-system, 'Helvetica Neue', Arial, sans-serif`;
        g.fillText(t, 40, y + zeile * 0.18 + 78 + k * 31);
      });
    }
    g.font = "500 18px system-ui, sans-serif"; g.fillStyle = "#8a95a3";
    g.fillText("F.R.Ai.D.A.Y Auto-Studio · Herstellerangaben, gerundet", 36, H - 28);
    return c;
  }
  function speichern(canvas, name) {
    canvas.toBlob(async (blob) => {
      if (!blob) return;
      const datei = new File([blob], `${name}.png`, { type: "image/png" });
      // iPhone: Teilen-Menü ("Bild sichern"), Mac: normaler Download.
      try { if (navigator.canShare?.({ files: [datei] }) && /iphone|ipad|android/i.test(navigator.userAgent)) { await navigator.share({ files: [datei], title: name }); return; } } catch { /* abgebrochen */ }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = datei.name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }, "image/png");
  }
  const dateiname = (t) => `friday-${String(t).toLowerCase().replace(/[^a-z0-9äöü]+/g, "-").replace(/^-|-$/g, "")}`;

  $("as-reihe-foto").addEventListener("click", async () => { if (!aktuell) return; speichern(await reiheAlsBild(aktuell.marke), dateiname(`${aktuell.marke.titel}-modellreihe`)); });
  $("as-foto").addEventListener("click", async () => {
    if (!aktuell) return;
    if (aktuell.modus === "fotos" && aktuell.fotos?.length) { speichern(await fotoAlsBild(), dateiname(`${aktuell.marke.titel}-${aktuell.modell.name}`)); return; }
    if (!renderer) return;
    renderer.render(buehneLive.scene, cam);
    const bild = renderer.domElement.toDataURL("image/png");
    lade(bild).then((img) => {
      const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
      const g = c.getContext("2d"); g.drawImage(img, 0, 0);
      const k = img.width / 1200, { marke, modell } = aktuell;
      g.fillStyle = SCHRIFT;
      const a = akzentMalen(g, marke.akzent, 40 * k, 40 * k, 46 * k);
      g.font = `italic 900 ${54 * k}px system-ui, -apple-system, Arial, sans-serif`; g.fillText(modell.name, 40 * k + a, 84 * k);
      g.font = `500 ${24 * k}px system-ui, -apple-system, Arial, sans-serif`;
      [modell.motor, `${modell.ps} PS`, `0–100 km/h: ${zahl(modell.null100)} s`, `Spitze: ${spitzeKurz(modell.spitze)}`].forEach((t, i) => g.fillText(t, 44 * k, (124 + i * 32) * k));
      speichern(c, dateiname(`${marke.titel}-${modell.name}`));
    });
  });

  // v9.8.0: echtes Foto mit Namen und Daten als Bild (1600 px breit, Bildnachweis unten).
  async function fotoAlsBild() {
    const { marke, modell } = aktuell, f = aktuell.fotos[aktuell.fotoNr];
    const img = await lade(await fotoUrl(f));
    const W = 1600, H = Math.round(W / Math.max(1.3, img.width / img.height));
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    const g = c.getContext("2d");
    const k = Math.max(W / img.width, H / img.height), sw = W / k, sh = H / k;
    g.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, 0, 0, W, H);
    const v = g.createLinearGradient(0, 0, W * 0.6, 0); v.addColorStop(0, "rgba(5,7,10,.78)"); v.addColorStop(1, "rgba(5,7,10,0)");
    g.fillStyle = v; g.fillRect(0, 0, W, H);
    g.fillStyle = SCHRIFT;
    const a = akzentMalen(g, marke.akzent, 48, 50, 52);
    g.font = "italic 900 64px system-ui, -apple-system, Arial, sans-serif"; g.fillText(modell.name, 48 + a, 100);
    g.font = "500 28px system-ui, -apple-system, Arial, sans-serif";
    const zeilen = modell.frei ? [] : [modell.motor, `${modell.ps} PS`, `0–100 km/h: ${zahl(modell.null100)} s`, `Spitze: ${spitzeKurz(modell.spitze)}`];
    zeilen.forEach((t, i) => g.fillText(t, 52, 150 + i * 38));
    g.font = "500 16px system-ui, sans-serif"; g.fillStyle = "rgba(255,255,255,.75)";
    g.fillText(`F.R.Ai.D.A.Y Auto-Studio · Foto: ${f.autor} · ${f.lizenz} · Wikimedia Commons`.slice(0, 150), 24, H - 20);
    return c;
  }

  // ---------- v6.0.0: Zerlegen (Fridays Auto und echte 3D-Modelle, dashboard/zerleger.js) ----------
  let zerleger = null, zgZeit = 0, zgVorher = null;
  function zerlegenEnde() {
    if (!zerleger) return;
    const z = zerleger; zerleger = null;
    z.ende();
  }
  function zerlegen(befehl = "") {
    if (aktuell?.modus === "fotos" && !zerleger) { if (aktuell.modell.frei && !aktuell.echt) { meldung("Zum Zerlegen brauche ich ein 3D-Modell – tippe auf „Echtes 3D-Modell holen“."); return true; } modusSetzen("3d"); } // Fotos lassen sich nicht zerlegen → 3D
    if (!buehneLive?.auto || !window.FridayZerleger) return false;
    if (zerleger) { if (befehl) zerleger.befehl(befehl); else zerlegenEnde(); return true; }
    const b = buehneLive;
    const z = window.FridayZerleger.starte({
      wurzel: b.auto, host: el, canvas: renderer.domElement, kamera: () => cam,
      name: aktuell ? `${aktuell.marke.titel} ${aktuell.modell.name}` : "",
      vorgabe: aktuell?.echt ? null : fridayTeile(b.auto),
      meldung: (t) => meldung(t),
      beenden: () => zerlegenEnde(),
      amEnde: () => {
        el.classList.remove("zg-an"); $("as-zerlegen").classList.remove("on");
        if (b.spiegel) b.spiegel.visible = true; if (b.kontakt) b.kontakt.gruppe.visible = true; b.schatten.visible = true;
        if (zgVorher) Object.assign(ansicht, zgVorher);
      },
    });
    if (!z) return true;
    zerleger = z; zgZeit = 0;
    zgVorher = { yaw: ansicht.yaw, pitch: ansicht.pitch, drehen: ansicht.drehen };
    Object.assign(ansicht, { yaw: 0.65, pitch: 0.32, drehen: true }); knopfAn("drehen");
    if (b.spiegel) b.spiegel.visible = false; if (b.kontakt) b.kontakt.gruppe.visible = false; b.schatten.visible = false;
    el.classList.add("zg-an"); $("as-zerlegen").classList.add("on");
    if (befehl) z.befehl(befehl);
    return true;
  }
  // Fridays eigenes Auto: Teile benennen (Karosserie, Scheiben, Räder …) – die Netze selbst haben keine Namen.
  // Front zeigt nach +x, links (Kameraseite) ist −z.
  function fridayTeile(auto) {
    const [unterbau, aufbau] = auto.children;
    if (!unterbau?.isMesh || !aufbau?.isMesh) return null;
    const [lack, matt, trim] = unterbau.material;
    const L = auto.userData.masse?.L || 4.6, H = auto.userData.masse?.H || 1.4;
    const seite = (o) => (o.position.z < -0.05 ? " links" : o.position.z > 0.05 ? " rechts" : "");
    const karosserie = { objekte: [unterbau], art: "karosserie", name: "Karosserie", gruppe: "" };
    const liste = [karosserie, { objekt: aufbau, art: "scheibe", name: "Dach, Säulen & Scheiben" }];
    for (const o of auto.children.slice(2)) {
      const m = o.material;
      if (o.userData.zuKarosserie) { karosserie.objekte.push(o); continue; }
      if (o.userData.teil) { liste.push({ objekt: o, art: o.userData.teilArt || "teil", name: o.userData.teil }); continue; }
      if (o.isGroup || o.type === "Group") { liste.push({ objekt: o, art: "rad", name: `Rad ${o.position.x > 0 ? "vorne" : "hinten"}${seite(o)}` }); continue; }
      if (!o.isMesh) continue;
      if (o.geometry?.type === "CircleGeometry" && m === matt) { karosserie.objekte.push(o); continue; } // Radhäuser bleiben an der Karosserie
      if (m === lack) liste.push({ objekt: o, art: "spiegel", name: `Außenspiegel${seite(o)}` });
      else if (m?.emissive && m.emissive.r + m.emissive.g + m.emissive.b > 0.3 && m.emissiveIntensity > 0.5) liste.push({ objekt: o, art: "licht", name: o.position.x > 0 ? `Tagfahrlicht${seite(o)}` : `Rückleuchte${seite(o)}` });
      else if (m?.metalness === 1 && m.roughness < 0.2) liste.push({ objekt: o, art: "auspuff", name: "Endrohr" });
      else if (m === matt) liste.push({ objekt: o, art: "fluegel", name: "Diffusor" });
      else if (m === trim && o.position.y > H * 0.8) liste.push({ objekt: o, art: "fluegel", name: "Heckflügel" });
      else if (m === trim && Math.abs(o.position.z) < 0.05 && o.position.x > L * 0.4) liste.push({ objekt: o, art: "grill", name: "Kühlergrill / Lufteinlass" });
      else if (m === trim) liste.push({ objekt: o, art: "tuer", name: `Türgriff / Spiegelfuß${seite(o)}` });
      else liste.push({ objekt: o, art: o.position.x > 0 ? "licht" : "teil", name: o.position.x > 0 ? `Scheinwerfer${seite(o)}` : "Reserverad" });
    }
    return liste;
  }
  let meldT = 0;
  function meldung(t) {
    let m = el.querySelector(".as-meldung");
    if (!m) { m = document.createElement("div"); m.className = "as-meldung"; el.appendChild(m); }
    m.textContent = t; m.classList.remove("aus");
    clearTimeout(meldT); meldT = setTimeout(() => m.classList.add("aus"), 5000);
  }
  $("as-zerlegen").addEventListener("click", () => zerlegen());

  // ---------- Bedienung ----------
  el.addEventListener("click", (e) => {
    const lack = e.target.closest("[data-lack]");
    if (lack && aktuell) {
      // v1.175.0: echtes Modell bleibt stehen und wird umlackiert
      if (aktuell.echt && aktuell.lackTeile?.length && window.FridayFoto) {
        aktuell.farbe = lack.dataset.lack;
        aktuell.lackTeile = window.FridayFoto.lackFaerben(buehneLive.auto, aktuell.lackTeile, aktuell.farbe);
        spiegelNeu(buehneLive);
        el.querySelectorAll("[data-lack]").forEach((b) => b.classList.toggle("on", b.dataset.lack.toLowerCase() === aktuell.farbe.toLowerCase()));
        return;
      }
      zeigeModell(aktuell.marke, aktuell.modell, lack.dataset.lack, false, aktuell.modus); return;
    }
    const md = e.target.closest("[data-modus]");
    if (md) { modusSetzen(md.dataset.modus); return; }
    const fs = e.target.closest("[data-foto-schritt]");
    if (fs && aktuell) { fotoWaehlen(aktuell.fotoNr + Number(fs.dataset.fotoSchritt)); return; }
    const fn = e.target.closest("[data-foto-nr]");
    if (fn) { fotoWaehlen(Number(fn.dataset.fotoNr)); return; }
    const a = e.target.closest("[data-ansicht]");
    if (!a) return;
    const v = a.dataset.ansicht;
    ansicht.drehen = v === "drehen";
    if (v === "seite") Object.assign(ansicht, { yaw: 0, pitch: 0.06 });
    if (v === "vorne") Object.assign(ansicht, { yaw: 0.75, pitch: 0.14 });
    if (v === "hinten") Object.assign(ansicht, { yaw: -0.75, pitch: 0.14 });
    knopfAn(v);
  });
  $("as-reihe-knopf").addEventListener("click", () => aktuell && zeigeReihe(aktuell.marke));
  $("as-reihe-x").addEventListener("click", () => $("as-reihe").classList.add("hidden"));
  $("as-x").addEventListener("click", schliessen);
  $("as-werkstatt-zu").addEventListener("click", () => { schliessen(); window.FridayWerkstatt?.schliessen?.(); });
  // Wischen auf dem Foto (iPhone): nächstes/voriges Foto
  let wisch = null;
  $("as-fotobuehne").addEventListener("pointerdown", (e) => { wisch = { x: e.clientX, y: e.clientY }; });
  $("as-fotobuehne").addEventListener("pointerup", (e) => { if (!wisch || !aktuell) return; const dx = e.clientX - wisch.x; if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(e.clientY - wisch.y)) fotoWaehlen(aktuell.fotoNr + (dx < 0 ? 1 : -1)); wisch = null; });
  document.addEventListener("keydown", (e) => { if (el.classList.contains("hidden") || !aktuell || aktuell.modus !== "fotos" || /input|textarea/i.test(document.activeElement?.tagName || "")) return; if (e.key === "ArrowRight") fotoWaehlen(aktuell.fotoNr + 1); if (e.key === "ArrowLeft") fotoWaehlen(aktuell.fotoNr - 1); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !el.classList.contains("hidden")) { e.stopImmediatePropagation(); if (!$("as-reihe").classList.contains("hidden")) $("as-reihe").classList.add("hidden"); else schliessen(); } }, true);

  function oeffnen() {
    el.classList.remove("hidden");
    initLive(); groesse();
    cancelAnimationFrame(raf); raf = requestAnimationFrame(schleife);
  }
  function schliessen() {
    zerlegenEnde();
    el.classList.add("hidden");
    $("as-reihe").classList.add("hidden");
    cancelAnimationFrame(raf);
  }
  // Werkstatt zu → Studio auch zu (spart Akku).
  new MutationObserver(() => { if (host.classList.contains("hidden")) schliessen(); }).observe(host, { attributes: true, attributeFilter: ["class"] });

  /** Von der Werkstatt aufgerufen: studio = { art: "reihe"|"modell", marke, modell, start, farbe } */
  function zeige(studio) {
    if (studio?.art === "erfindung" && studio.auto) {
      const { marke, modell } = erfindungModell(studio.auto);
      oeffnen();
      $("as-reihe").classList.add("hidden");
      Object.assign(ansicht, { yaw: -0.75, pitch: 0.1, drehen: true }); knopfAn("drehen");
      zeigeModell(marke, modell, modell.farbe, false, "3d");
      glbSenden(studio.auto);
      return true;
    }
    if (studio?.art === "frei" && studio.suche) {
      oeffnen();
      $("as-reihe").classList.add("hidden");
      const marke = { akzent: ["#ff8a1e"], ...studio.marke, modelle: [] };
      zeigeModell(marke, { id: `frei-${String(studio.suche).toLowerCase().replace(/[^a-z0-9]+/g, "-")}`, name: studio.name || studio.suche, frei: true, suche: studio.suche, laenge: 4.7 }, null, Boolean(studio.wartet || studio.datei));
      return true;
    }
    if (!studio?.marke?.modelle?.length) return false;
    // v17.3.0: Marke ans Modell hängen – Friday baut damit das passende Gesicht (Grill-Form)
    const marke = { ...studio.marke, modelle: studio.marke.modelle.map((m) => ({ familie: studio.marke.familie || studio.marke.id, ...m })) };
    const farbe = studio.farbe ? FARBWORT[studio.farbe] : null;
    oeffnen();
    Object.assign(ansicht, { yaw: 0, pitch: 0.06, drehen: false }); knopfAn("seite");
    const wartet = Boolean(studio.wartet || studio.datei);
    if (studio.art === "reihe") {
      const start = marke.modelle.find((m) => m.id === studio.start) || reiheVon(marke)[0];
      zeigeModell(marke, start, farbe || start.farbe);
      zeigeReihe(marke);
    } else {
      const m0 = marke.modelle.find((x) => x.id === studio.modell) || marke.modelle[0];
      const m = mitGeneration(m0, studio.gen ? (m0.generationen || []).find((g) => g.code === studio.gen) : null);
      zeigeModell(marke, m, farbe || m.farbe, wartet);
      if (studio.jobId) eigenesGlbSenden(studio.jobId, m, farbe || m.farbe); // v17.3.0: Blender rendert Fridays eigenes Modell
    }
    return true;
  }
  // ---------- Echtes 3D-Modell (aus Fridays Bibliothek / Sketchfab) im Studio ----------
  async function echt(datei) {
    if (!datei?.id || !aktuell || !THREE.GLTFLoader) return false;
    const fuer = aktuell.modell.id;
    try {
      const res = await window.Friday.api(datei.url || `/api/modelle/datei/${encodeURIComponent(datei.id)}`);
      if (!res.ok) return false;
      const gltf = await new Promise(async (ok, fail) => new THREE.GLTFLoader().parse(await res.arrayBuffer(), "", ok, fail));
      if (!aktuell || aktuell.modell.id !== fuer) return false; // inzwischen anderes Auto gewählt
      const obj = gltf.scene || gltf.scenes?.[0];
      if (!obj) return false;
      obj.updateMatrixWorld(true);
      let bb = new THREE.Box3().setFromObject(obj), size = bb.getSize(new THREE.Vector3());
      if (size.z > size.x) { obj.rotation.y = Math.PI / 2; obj.updateMatrixWorld(true); bb = new THREE.Box3().setFromObject(obj); size = bb.getSize(new THREE.Vector3()); }
      const k = (Number(datei.laenge) || aktuell.modell.laenge || 4.7) / Math.max(size.x, 1e-6);
      const wrap = new THREE.Group();
      obj.scale.multiplyScalar(k); wrap.add(obj); wrap.updateMatrixWorld(true);
      bb = new THREE.Box3().setFromObject(wrap);
      const c = bb.getCenter(new THREE.Vector3());
      obj.position.x -= c.x; obj.position.z -= c.z; obj.position.y -= bb.min.y;
      wrap.updateMatrixWorld(true);
      const tief = window.FridayFoto?.tiefsterPunkt(wrap); // Reifen genau auf den Boden setzen
      if (tief != null && Math.abs(tief) < 0.5) { obj.position.y -= tief; wrap.updateMatrixWorld(true); }
      bb = new THREE.Box3().setFromObject(wrap); size = bb.getSize(new THREE.Vector3());
      const foto = window.FridayFoto;
      if (foto && datei.ki) {
        foto.modellAufbereiten(obj); // KI-Modell: Lack steckt in der Textur, nicht umlackieren
        aktuell.lackTeile = [];
      } else if (foto) {
        foto.modellAufbereiten(obj);
        // Lack erkennen und in der gewünschten Farbe lackieren (die Farbknöpfe wirken auch hier)
        aktuell.lackTeile = foto.lackFaerben(obj, foto.lackTeile(obj), aktuell.farbe);
      } else {
        obj.traverse((o) => {
          if (!o.isMesh) return;
          for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
            if (m && m.transmission > 0) { m.transmission = 0; m.transparent = true; m.opacity = Math.min(m.opacity ?? 1, 0.35); m.color?.setRGB(0.04, 0.05, 0.06); m.roughness = 0.03; m.depthWrite = false; m.needsUpdate = true; }
            if (m && "envMapIntensity" in m) m.envMapIntensity = Math.max(m.envMapIntensity || 1, 1.1);
          }
        });
      }
      wrap.userData.masse = { L: size.x, H: size.y, B: size.z };
      if (datei.ki) aufbau = null; // KI-Modell ersetzt Fridays Aufbau-Animation
      setzeAuto(buehneLive, wrap);
      if (datei.ki) { if (buehneLive.spiegel) buehneLive.spiegel.visible = true; meldung(`✨ ${datei.name}: KI-3D-Modell.`); }
      // v6.0.0: Daten an die Generation des echten Modells anpassen (z. B. "BMW M5 (E34)" → 340 PS statt 727)
      const basis = aktuell.marke.modelle?.find((x) => x.id === aktuell.modell.id) || aktuell.modell;
      const gen = generationZu(basis, datei.name);
      if (gen && gen.code !== aktuell.modell.gen) { aktuell.modell = mitGeneration(basis, gen); zeigeKarte(); }
      else if (!gen && !aktuell.modell.gen && fremdeGeneration(datei.name)) { aktuell.modell = { ...aktuell.modell, genHinweis: "Achtung: Das 3D-Modell zeigt eine ältere Generation – die Werte gelten für das aktuelle Modell." }; zeigeKarte(); }
      aktuell.echt = datei;
      modusSetzen(aktuell.modus); // Knopf heißt jetzt „Echtes 3D“
      el.classList.add("ist-echt");
      el.classList.toggle("kein-lack", !aktuell.lackTeile?.length);
      $("as-echt")?.remove();
      const q = document.createElement("div");
      q.className = "as-quelle";
      q.innerHTML = datei.ki ? `✨ KI-3D-Modell (von Friday bei Tripo in Auftrag gegeben) · <button type="button" data-friday-modell>🛠 Fridays eigenes Modell zeigen</button>` : `⚠ Fremdes 3D-Modell (nicht von Friday gebaut): ${escapeHtml(datei.name || "")}${datei.autor ? ` · ${escapeHtml(datei.autor)}` : ""}${datei.lizenz ? ` · ${escapeHtml(datei.lizenz)}` : ""}${/^https:\/\//.test(datei.link || "") ? ` · <a href="${escapeHtml(datei.link)}" target="_blank" rel="noopener">Quelle</a>` : ""} · <button type="button" data-friday-modell>🛠 Zurück zu Fridays Modell</button>`;
      $("as-karte").appendChild(q);
      return true;
    } catch (err) {
      console.warn("Auto-Studio, echtes Modell:", err);
      return false;
    }
  }
  el.addEventListener("click", (e) => { if (e.target.closest("[data-friday-modell]") && aktuell && !aktuell.modell.frei) (kiAus = true, zeigeModell(aktuell.marke, aktuell.modell, aktuell.farbe, false, "3d")); });

  // ---------- v10.2.0: Fotos für den Kurzfilm (8 Blickwinkel, 16:9, dunkle Studio-Bühne) ----------
  async function filmBilder(a, { breite = 1600, hoehe = 900, nur = null } = {}) {
    const { modell } = erfindungModell(a);
    const c = document.createElement("canvas");
    const r = new THREE.WebGLRenderer({ canvas: c, antialias: true, preserveDrawingBuffer: true });
    try {
      r.setPixelRatio(1); r.setSize(breite, hoehe, false);
      r.outputEncoding = THREE.sRGBEncoding; r.toneMapping = THREE.ACESFilmicToneMapping;
      const b = buehne(r, true);
      // v10.2.0: auf das echte Studio-Licht (HDR) warten – sonst wirkt der Lack wie Plastik
      if (window.FridayFoto?.ladeHdr) { await window.FridayFoto.ladeHdr(); await frame(); await frame(); }
      const auto = baueAuto(modell, modell.farbe);
      setzeAuto(b, auto);
      if (b.gitter) b.gitter.material.opacity = 0.1; // v10.2.0: Fotostudio-Look – Gitter nur noch angedeutet
      const kam = new THREE.PerspectiveCamera(30, breite / hoehe, 0.1, 200);
      const m = auto.userData.masse;
      // [Drehung um das Auto, Höhe, Abstand, Brennweite] – Front, Seite, Heck, Nahaufnahmen, Heldenbild
      // yaw 0 = Seitenansicht, positiv = Richtung Front (+x), negativ = Richtung Heck
      const shots = [[0.7, 0.1, 1.05, 30], [0, 0.05, 1, 30], [-0.8, 0.15, 1.1, 30], [0.35, 0.02, 0.62, 24], [1.57, 0.06, 1, 30], [-1.57, 0.08, 0.95, 30], [0.9, 0.55, 1.2, 28], [0.5, 0.04, 0.95, 22]];
      const bilder = [];
      for (const [k, [yaw, pitch, nah, fov]] of shots.entries()) {
        if (nur && !nur.includes(k)) continue;
        kam.fov = fov; kam.updateProjectionMatrix();
        kameraSetzen(kam, m, yaw, pitch, kam.aspect, 1.25 * nah);
        if (nah < 0.8) kam.lookAt(m.L * 0.35, m.H * 0.4, 0);
        r.render(b.scene, kam);
        bilder.push(c.toDataURL("image/jpeg", 0.86));
        await frame();
      }
      entsorge(auto);
      return bilder;
    } finally { r.dispose(); r.forceContextLoss?.(); }
  }
  // ---------- v10.3.1: das erfundene Auto als 3D-Datei (GLB) an Friday – Blender rendert am Mac ein Foto davon ----------
  const glbGesendet = new Set();
  function exporterLaden() {
    if (THREE.GLTFExporter) return Promise.resolve(true);
    return new Promise((ok) => { const s = document.createElement("script"); s.src = "vendor/GLTFExporter.js"; s.onload = () => ok(Boolean(THREE.GLTFExporter)); s.onerror = () => ok(false); document.head.appendChild(s); });
  }
  async function alsGlb(a) {
    if (!(await exporterLaden())) return null;
    const { modell } = erfindungModell(a);
    const auto = baueAuto(modell, modell.farbe);
    auto.name = a.voll || "Friday-Erfindung";
    auto.updateMatrixWorld(true);
    const daten = await new Promise((ok) => new THREE.GLTFExporter().parse(auto, ok, { binary: true }));
    entsorge(auto);
    return daten instanceof ArrayBuffer ? daten : null;
  }
  // v17.3.0: dasselbe für Studio-Autos aus der Datenbank (BMW, Audi …) – Blender bekommt Fridays eigenes Modell.
  async function eigenesGlbSenden(jobId, modell, farbe) {
    try {
      if (!(await exporterLaden())) return;
      const auto = baueAuto(modell, farbe);
      auto.name = modell.name || "Friday-Auto";
      auto.updateMatrixWorld(true);
      const buf = await new Promise((ok) => new THREE.GLTFExporter().parse(auto, ok, { binary: true }));
      entsorge(auto);
      if (!(buf instanceof ArrayBuffer)) return;
      const bytes = new Uint8Array(buf); let bin = "";
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
      await window.Friday.api(`/api/werkstatt/job/${encodeURIComponent(jobId)}/eigenes-auto`, { method: "POST", body: JSON.stringify({ glb: btoa(bin) }) });
    } catch (err) { console.warn("Auto-Studio, eigenes Modell für Blender:", err); }
  }
  async function glbSenden(a) {
    if (!a?.id || glbGesendet.has(a.id)) return;
    glbGesendet.add(a.id);
    try {
      const buf = await alsGlb(a);
      if (!buf) return;
      const bytes = new Uint8Array(buf); let bin = "";
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
      await window.Friday.api(`/api/erfinder/${encodeURIComponent(a.id)}/glb`, { method: "POST", body: JSON.stringify({ glb: btoa(bin) }) });
    } catch (err) { console.warn("Auto-Studio, GLB für Blender:", err); }
  }

  // v10.3.1: Fotos aus dem Blender-Fotostudio in der Datenkarte; antippen = groß
  function blenderFotos(fotos) {
    const karte = $("as-karte");
    if (!karte || !fotos?.length) return;
    karte.querySelector(".as-erf-fotos")?.remove();
    const box = document.createElement("div");
    box.className = "as-erf-fotos";
    box.innerHTML = `<div class="as-erf-fotos-titel">📸 Fotos aus Blender</div><div class="as-erf-fotos-reihe">${fotos.map((f, i) => `<button type="button" data-foto="${i}" title="${escapeHtml(f.titel || "")}"><img src="${escapeHtml(f.url)}" alt="${escapeHtml(f.titel || "Foto")}"></button>`).join("")}</div>`;
    box.addEventListener("click", (e) => {
      const b = e.target.closest("[data-foto]");
      if (!b) return;
      const f = fotos[Number(b.dataset.foto)];
      const gross = document.createElement("div");
      gross.className = "as-foto-gross";
      gross.innerHTML = `<img src="${escapeHtml(f.url)}" alt=""><div>${escapeHtml(f.titel || "")}</div>`;
      gross.addEventListener("click", () => gross.remove());
      el.appendChild(gross);
    });
    karte.appendChild(box);
  }

  el.addEventListener("click", (e) => {
    const sp = e.target.closest("[data-erf-spiel]"), fi = e.target.closest("[data-erf-film]");
    if (sp) window.FridayErfinder?.spiel(sp.dataset.erfSpiel);
    if (fi) window.FridayErfinder?.film(fi.dataset.erfFilm, fi);
  });

  // Gemeinsamer Name mit dem Schnitt-Team (schnitt.js): zusammenführen statt überschreiben.
  // v3.10.0 (Werkstatt-Zentrale): zuletzt gezeigtes Auto wieder aufmachen; false, wenn noch keins da war.
  const auf = () => { if (!aktuell) return false; oeffnen(); return true; };
  // v17.3.0: fremdes 3D-Modell (Bibliothek/Sketchfab) NICHT mehr automatisch zeigen – nur merken, Knopf lädt es.
  // Ausnahme: ein freies Auto ohne Datenbank-Eintrag – dafür hat Friday kein eigenes Modell.
  const fremdMerken = (datei) => { if (!aktuell || !datei) return; aktuell.fremd = datei; if (aktuell.modell.frei) echt(datei); };
  window.FridayStudio = Object.assign(window.FridayStudio || {}, { zeige, schliessen, baueAuto, echt, fremdMerken, auf, zerlegen, zerlegenEnde, filmBilder, alsGlb, blenderFotos });
  Object.defineProperty(window.FridayStudio, "autoOffen", { get: () => !el.classList.contains("hidden"), configurable: true });
})();
