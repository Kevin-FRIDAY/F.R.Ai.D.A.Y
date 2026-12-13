// F.R.Ai.D.A.Y Zerleger (v6.0.0): JEDES Modell zerlegen – echte 3D-Modelle (Bugatti, BMW, Triebwerk …)
// genauso wie Fridays eigene Modelle (Werkstatt-Bauten, Haus, Auto-Studio).
//  • Teile erkennen: Namen aus der Modelldatei (Rad, Tür, Scheibe, Sitz …), Material (Glas, Licht) und Form.
//    Besteht ein Modell nur aus einem großen Block, schneidet Friday es in seine zusammenhängenden Stücke.
//  • Auseinanderfahren (Regler), Baugruppen herausnehmen, „nur dieses Teil“, Teil antippen → Steckbrief.
//  • Alles läuft im Browser, ohne Claude, und wird beim Beenden exakt wieder zusammengesetzt.
// Wird von werkstatt.js und autostudio.js benutzt: window.FridayZerleger.starte({...}).
(() => {
  "use strict";
  const THREE = window.THREE;
  if (!THREE || !window.Friday) return;
  const { escapeHtml } = window.Friday;

  // ---------- Wissen: was ist das für ein Teil? (Reihenfolge zählt: "steering wheel" ist ein Lenkrad, kein Rad) ----------
  const ARTEN = [
    { id: "scheibe", name: "Scheibe", gruppe: "glas", re: /\b(glass|glas|window|windshield|windscreen|scheibe|frontscheibe|heckscheibe|fenster)/, funktion: "Freie Sicht nach außen. Die Frontscheibe ist Verbundglas und macht die Karosserie zusätzlich steif.", material: "Verbund- bzw. Einscheiben-Sicherheitsglas" },
    { id: "lenkrad", name: "Lenkrad", gruppe: "innen", re: /\b(steering|lenkrad|lenker wheel)/, funktion: "Gibt die Lenkbewegung über die Lenksäule an das Lenkgetriebe weiter; darin sitzt der Fahrer-Airbag.", material: "Magnesium-Skelett, Leder oder Alcantara" },
    { id: "spiegel", name: "Außenspiegel", gruppe: "karosserie", re: /\b(mirror|spiegel|wing ?mirror)/, funktion: "Blick nach hinten; oft beheizt, elektrisch verstellbar und mit Blinker.", material: "Kunststoff-Gehäuse, Spiegelglas" },
    { id: "bremse", name: "Bremse", gruppe: "rad", re: /\b(brake|bremse|caliper|sattel|disc|disk|rotor|bremsscheibe)/, funktion: "Der Bremssattel drückt die Beläge an die Scheibe und wandelt Bewegung in Wärme um.", material: "Grauguss- oder Carbon-Keramik-Scheibe, Aluminium-Sattel" },
    { id: "reifen", name: "Reifen", gruppe: "rad", re: /\b(tire|tyre|reifen|rubber|gummi|pneu)/, funktion: "Die einzige Verbindung zur Straße: überträgt Antrieb, Bremskraft und Lenkkräfte.", material: "Gummimischung mit Stahl- und Textilgürtel" },
    { id: "felge", name: "Felge", gruppe: "rad", re: /\b(rim|felge|spoke|speiche|hub|nabe|lug|radmutter|radschraube)/, funktion: "Trägt den Reifen und verbindet ihn über die Nabe mit dem Fahrzeug.", material: "Aluminium-Guss oder geschmiedet" },
    { id: "rad", name: "Rad", gruppe: "rad", re: /\b(wheel|rad|raeder|räder|wheels)\b/, funktion: "Reifen und Felge zusammen – trägt das Auto und bringt die Kraft auf die Straße.", material: "Aluminium-Felge, Gummireifen" },
    { id: "licht", name: "Leuchte", gruppe: "licht", re: /\b(light|lamp|headlight|taillight|tail ?light|head ?light|led|scheinwerfer|leuchte|ruecklicht|rücklicht|blinker|indicator|fog|nebel|drl|lens)/, funktion: "Sehen und gesehen werden: Abblend- und Fernlicht, Tagfahrlicht, Blinker, Brems- und Rücklicht.", material: "Polycarbonat-Streuscheibe, LED-Module" },
    { id: "sitz", name: "Sitz", gruppe: "innen", re: /\b(seat|sitz|sitze|bench|polster)/, funktion: "Hält Fahrer und Beifahrer; enthält Gurtstraffer, oft Heizung und Seiten-Airbags.", material: "Stahl- oder Carbon-Rahmen, Schaum, Leder" },
    { id: "innenraum", name: "Innenraum", gruppe: "innen", re: /\b(interior|innen|innenraum|dash|dashboard|cockpit|armatur|console|konsole|carpet|teppich|pedal|gauge|tacho|display|screen|roof ?liner|himmel|belt|gurt|handle inner)/, funktion: "Cockpit mit Armaturen, Bildschirmen und Bedienung – hier sitzt man.", material: "Kunststoff, Leder, Alcantara, Aluminium-Zierteile" },
    { id: "fluegel", name: "Heckflügel / Spoiler", gruppe: "karosserie", re: /\b(spoiler|wing|fluegel|flügel|heckfluegel|diffuser|diffusor|splitter|aero)/, funktion: "Lenkt die Luft so, dass das Auto bei hohem Tempo auf die Straße gedrückt wird (Abtrieb).", material: "Carbon oder Kunststoff" },
    { id: "auspuff", name: "Abgasanlage", gruppe: "antrieb", re: /\b(exhaust|auspuff|muffler|tailpipe|endrohr|pipe|kat|catalyst)/, funktion: "Führt die Abgase ab, der Katalysator reinigt sie, Schalldämpfer formen den Klang.", material: "Edelstahl oder Titan" },
    { id: "motor", name: "Motor", gruppe: "antrieb", re: /\b(engine|motor|block|turbo|intake manifold|zylinder|cylinder|piston|kolben|gearbox|getriebe|transmission)/, funktion: "Wandelt Kraftstoff (oder Strom) in Drehbewegung, die über das Getriebe zu den Rädern geht.", material: "Aluminium-Block, Kurbeltrieb aus Stahl" },
    { id: "tuer", name: "Tür", gruppe: "karosserie", re: /\b(door|tuer|tür|tuere|türe)/, funktion: "Einstieg; enthält Seitenaufprallschutz, Fensterheber, Lautsprecher und Schloss.", material: "Stahl- oder Aluminium-Blech, innen Kunststoff-Verkleidung" },
    { id: "haube", name: "Motorhaube / Klappe", gruppe: "karosserie", re: /\b(hood|bonnet|haube|trunk|boot|kofferraum|heckklappe|deckel|lid|tailgate)/, funktion: "Deckel über Motor- bzw. Kofferraum; bei Unfällen knautscht die Haube gezielt.", material: "Aluminium, Stahl oder Carbon" },
    { id: "stossfaenger", name: "Stoßfänger", gruppe: "karosserie", re: /\b(bumper|stoss|stoß|stossstange|schuerze|schürze|fascia)/, funktion: "Nimmt leichte Stöße auf und trägt Lufteinlässe, Parksensoren und Kennzeichen.", material: "Kunststoff (PP), dahinter ein Aufprallträger aus Alu" },
    { id: "grill", name: "Kühlergrill / Lufteinlass", gruppe: "karosserie", re: /\b(grill|grille|intake|vent|kuehler|kühler|radiator|luft|air ?duct|scoop)/, funktion: "Lässt Kühlluft an Kühler, Motor und Bremsen.", material: "Kunststoff oder Aluminium-Gitter" },
    { id: "fahrwerk", name: "Fahrwerk", gruppe: "rad", re: /\b(suspension|shock|spring|damper|stossdaempfer|stoßdämpfer|feder|axle|achse|fahrwerk|control ?arm|querlenker|strut)/, funktion: "Federn, Dämpfer und Lenker halten die Räder auf der Straße und schlucken Unebenheiten.", material: "Stahl, Aluminium-Schmiedeteile" },
    { id: "unterboden", name: "Unterboden / Rahmen", gruppe: "antrieb", re: /\b(chassis|frame|underbody|under ?carriage|floor|unterboden|rahmen|bottom|monocoque|tub|plattform|platform)/, funktion: "Das tragende Grundgerüst, an dem Motor, Fahrwerk und Karosserie hängen.", material: "Stahl, Aluminium oder Carbon-Monocoque" },
    { id: "emblem", name: "Emblem / Schriftzug", gruppe: "karosserie", re: /\b(badge|logo|emblem|schriftzug|lettering|decal|sticker)/, funktion: "Marken- und Modellkennzeichnung.", material: "Verchromter Kunststoff oder Metall" },
    { id: "kennzeichen", name: "Kennzeichen", gruppe: "karosserie", re: /\b(plate|kennzeichen|license|licence|nummernschild)/, funktion: "Amtliches Kennzeichen mit Halter.", material: "Geprägtes Aluminium" },
    { id: "karosserie", name: "Karosserie", gruppe: "karosserie", re: /\b(body|karosserie|paint|lack|carpaint|car ?paint|shell|exterior|aussen|außen|chassis ?paint|panel|fender|kotfluegel|kotflügel|quarter|roof|dach|pillar|saeule|säule|sill|schweller)/, funktion: "Außenhaut und tragende Struktur – schützt die Insassen und gibt die Form für die Aerodynamik.", material: "Stahl, Aluminium oder Carbon, lackiert" },
  ];
  const SONST = { id: "teil", name: "Bauteil", gruppe: "sonst", funktion: "Teil des Modells. Friday kennt seine genaue Aufgabe nicht – der Name stammt aus der Modelldatei.", material: "–" };
  const ART = Object.fromEntries([...ARTEN, SONST].map((a) => [a.id, a]));
  const GRUPPEN = {
    karosserie: { name: "Karosserie & Anbauteile", sym: "🚘" },
    rad: { name: "Räder, Bremsen & Fahrwerk", sym: "🛞" },
    glas: { name: "Scheiben", sym: "🪟" },
    licht: { name: "Licht", sym: "💡" },
    innen: { name: "Innenraum", sym: "💺" },
    antrieb: { name: "Antrieb & Unterboden", sym: "⚙️" },
    sonst: { name: "Weitere Teile", sym: "🔩" },
  };
  const REIHENFOLGE = ["karosserie", "glas", "rad", "licht", "innen", "antrieb", "sonst"];

  const norm = (s) => String(s || "").toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
    .replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_\-.:/|()[\]]+/g, " ").replace(/\d+/g, " ").replace(/\s+/g, " ").trim();
  // Unbrauchbare Namen aus Exporten ("Object_12", "mesh_0", "Plane.003", "defaultMaterial") nicht anzeigen.
  const LEER = /^(object|mesh|node|group|primitive|polysurface|plane|cube|cylinder|sphere|default|default material|material|mat|geometry|geo|root|scene|sketchfab model|sketchfab|gltf|model|obj|part|teil|null|empty|collection|untitled|unnamed|component|body \d*|solid)?$/;
  function schoenerName(roh) {
    let s = String(roh || "").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_]+/g, " ").replace(/\.\d+$/, "").replace(/\s+\d+$/, "").replace(/\s+/g, " ").trim();
    if (!s || LEER.test(norm(s)) || s.length > 48 || /^[0-9a-f]{12,}$/i.test(s)) return "";
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  function istGlas(m) { return m && (m.transmission > 0 || (m.transparent && (m.opacity ?? 1) < 0.75)); }
  function istLicht(m) { return m && m.emissive && (m.emissive.r + m.emissive.g + m.emissive.b) > 0.6 && (m.emissiveIntensity ?? 1) > 0.3; }
  const mats = (o) => (Array.isArray(o.material) ? o.material : [o.material]).filter(Boolean);
  const dreieckeVon = (g) => (g.index ? g.index.count / 3 : (g.attributes.position?.count || 0) / 3);

  // ---------- Teile finden ----------
  // Ein großes Netz in seine zusammenhängenden Stücke schneiden (gleiche Punkte werden verschweißt).
  function stuecke(mesh) {
    const g = mesh.geometry, pos = g.attributes.position;
    if (!pos || mesh.isSkinnedMesh || Array.isArray(mesh.material) || g.morphAttributes?.position) return null;
    const n = pos.count, idx = g.index ? g.index.array : null, tris = idx ? idx.length / 3 : n / 3;
    if (tris < 200 || tris > 600000) return null;
    const rep = new Int32Array(n), schluessel = new Map(), q = 1e4;
    for (let i = 0; i < n; i++) {
      const k = `${Math.round(pos.getX(i) * q)},${Math.round(pos.getY(i) * q)},${Math.round(pos.getZ(i) * q)}`;
      const v = schluessel.get(k);
      if (v === undefined) { schluessel.set(k, i); rep[i] = i; } else rep[i] = v;
    }
    const eltern = new Int32Array(n);
    for (let i = 0; i < n; i++) eltern[i] = i;
    const finde = (a) => { while (eltern[a] !== a) { eltern[a] = eltern[eltern[a]]; a = eltern[a]; } return a; };
    const vereine = (a, b) => { a = finde(a); b = finde(b); if (a !== b) eltern[b] = a; };
    const ecke = (t, k) => rep[idx ? idx[t * 3 + k] : t * 3 + k];
    for (let t = 0; t < tris; t++) { const a = ecke(t, 0); vereine(a, ecke(t, 1)); vereine(a, ecke(t, 2)); }
    const komp = new Map();
    for (let t = 0; t < tris; t++) { const r = finde(ecke(t, 0)); let l = komp.get(r); if (!l) komp.set(r, (l = [])); l.push(t); }
    if (komp.size < 2) return null;
    // Große Stücke einzeln, viele Kleinteile zusammen (sonst werden es tausende Schräubchen)
    const liste = [...komp.values()].sort((a, b) => b.length - a.length);
    const grenze = Math.max(40, tris * 0.004);
    const gross = liste.filter((l) => l.length >= grenze).slice(0, 48);
    const rest = liste.filter((l) => !gross.includes(l));
    if (rest.length) gross.push(rest.flat());
    if (gross.length < 2) return null;
    return gross.map((tl) => teilGeometrie(g, tl, idx));
  }
  function teilGeometrie(g, tl, idx) {
    const alt2neu = new Map(), neuIdx = [];
    for (const t of tl) for (let k = 0; k < 3; k++) {
      const v = idx ? idx[t * 3 + k] : t * 3 + k;
      let nv = alt2neu.get(v);
      if (nv === undefined) { nv = alt2neu.size; alt2neu.set(v, nv); }
      neuIdx.push(nv);
    }
    const neu = new THREE.BufferGeometry();
    for (const [name, attr] of Object.entries(g.attributes)) {
      const s = attr.itemSize, arr = new attr.array.constructor(alt2neu.size * s);
      for (const [a, b] of alt2neu) for (let j = 0; j < s; j++) arr[b * s + j] = attr.getComponent ? attr.getComponent(a, j) : attr.array[a * s + j];
      neu.setAttribute(name, new THREE.BufferAttribute(arr, s, attr.normalized));
    }
    neu.setIndex(alt2neu.size > 65535 ? new THREE.Uint32BufferAttribute(neuIdx, 1) : new THREE.Uint16BufferAttribute(neuIdx, 1));
    return neu;
  }

  function nameVon(o) {
    let k = o, text = [];
    for (let i = 0; k && i < 4; i++, k = k.parent) { if (k.name) text.push(k.name); if (k.userData?.zgWurzel) break; }
    return text;
  }

  /** Teile eines Objekts bestimmen. vorgabe: [{ objekt, name, art?, gruppe?, info? }] für Fridays eigene Modelle. */
  function analysiere(wurzel, vorgabe) {
    wurzel.updateMatrixWorld(true);
    const geteilt = []; // [{ original, neue[] }] zum Zurücksetzen
    let teile = [];
    if (vorgabe?.length) {
      teile = vorgabe.filter((v) => v.objekt || v.objekte?.length).map((v) => ({ objs: v.objekte || [v.objekt], roh: [v.name || ""], vorgabe: v }));
    } else {
      const netze = [];
      wurzel.traverse((o) => { if (o.isMesh && !o.isLineSegments && o.visible && o.geometry?.attributes?.position && !o.userData.zgHilfe) netze.push(o); });
      // Nur ein paar große Blöcke? Dann in Stücke schneiden.
      const gesamt = netze.reduce((s, o) => s + dreieckeVon(o.geometry), 0);
      if (netze.length < 10) {
        for (const o of [...netze]) {
          if (dreieckeVon(o.geometry) < gesamt * 0.15) continue;
          const st = stuecke(o);
          if (!st) continue;
          const neue = st.map((geo, i) => {
            const m = new THREE.Mesh(geo, o.material);
            m.name = `${o.name || "Teil"} ${i + 1}`;
            m.position.copy(o.position); m.quaternion.copy(o.quaternion); m.scale.copy(o.scale);
            m.castShadow = o.castShadow; m.receiveShadow = o.receiveShadow; m.renderOrder = o.renderOrder;
            if (o._orig) Object.defineProperty(m, "_orig", { value: o._orig, writable: true });
            m.userData.zgStueck = true;
            o.parent.add(m);
            return m;
          });
          o.visible = false;
          geteilt.push({ original: o, neue });
          netze.splice(netze.indexOf(o), 1, ...neue);
        }
        wurzel.updateMatrixWorld(true);
      }
      teile = netze.map((o) => ({ objs: [o], roh: [...nameVon(o), ...mats(o).map((m) => m.name || "")] }));
      // Sehr viele Netze (z. B. 600 Schrauben): nach gemeinsamem Elternknoten zusammenfassen
      if (teile.length > 90) {
        const nachEltern = new Map();
        for (const t of teile) { const e = t.objs[0].parent; let l = nachEltern.get(e); if (!l) nachEltern.set(e, (l = [])); l.push(t); }
        if (nachEltern.size > 1 && nachEltern.size < teile.length) teile = [...nachEltern.entries()].map(([e, l]) => ({ objs: l.flatMap((t) => t.objs), roh: [e.name || "", ...l.flatMap((t) => t.roh)] }));
      }
      if (teile.length > 90) {
        teile.sort((a, b) => dreieckeAlle(b) - dreieckeAlle(a));
        const rest = teile.splice(89);
        teile.push({ objs: rest.flatMap((t) => t.objs), roh: ["Kleinteile"], klein: true });
      }
    }
    const box = new THREE.Box3();
    for (const t of teile) {
      t.box = new THREE.Box3();
      for (const o of t.objs) t.box.union(new THREE.Box3().setFromObject(o));
      if (t.box.isEmpty()) continue;
      box.union(t.box);
      t.mitte = t.box.getCenter(new THREE.Vector3());
      t.groesse = t.box.getSize(new THREE.Vector3());
      t.dreiecke = dreieckeAlle(t);
    }
    teile = teile.filter((t) => t.mitte);
    return { teile, box, geteilt };
  }
  function dreieckeAlle(t) { let s = 0; for (const o of t.objs) o.traverse((k) => { if (k.isMesh && k.geometry) s += dreieckeVon(k.geometry); }); return s; }

  // Art bestimmen: Name → Material → Form/Lage
  function bestimme(teile, box) {
    const G = box.getSize(new THREE.Vector3()), M = box.getCenter(new THREE.Vector3());
    const laengsX = G.x >= G.z, L = Math.max(G.x, G.z), B = Math.min(G.x, G.z), H = G.y;
    const istAuto = L > 2.5 && L < 8 && H < L * 0.6;
    let groesster = null, maxVol = 0;
    for (const t of teile) {
      const v = t.groesse.x * t.groesse.y * t.groesse.z;
      if (!t.vorgabe?.art && v > maxVol) { maxVol = v; groesster = t; }
    }
    teile.forEach((t, i) => {
      t.nr = i + 1;
      if (t.vorgabe) {
        t.art = ART[t.vorgabe.art] ? t.vorgabe.art : "teil";
        t.name = t.vorgabe.name || ART[t.art].name;
        t.gruppeName = t.vorgabe.gruppe || "";
        return;
      }
      const text = ` ${norm(t.roh.join(" "))} `;
      const a = ARTEN.find((x) => x.re.test(text));
      let art = a?.id || "";
      const ms = t.objs.flatMap((o) => mats(o));
      if (!art && ms.length && ms.every(istGlas)) art = "scheibe";
      if (!art && ms.some(istLicht)) art = "licht";
      if (!art && istAuto) {
        // Rund, unten, an den Ecken → Rad
        const g = t.groesse, dl = laengsX ? g.x : g.z, db = laengsX ? g.z : g.x;
        const lageL = Math.abs((laengsX ? t.mitte.x - M.x : t.mitte.z - M.z) / (L / 2));
        if (t.mitte.y < H * 0.42 && g.y > H * 0.25 && g.y < H * 0.62 && Math.abs(dl - g.y) < g.y * 0.3 && db < g.y * 0.75 && lageL > 0.35) art = "rad";
      }
      if (!art && t === groesster && t.groesse.length() > G.length() * 0.6) art = istAuto ? "karosserie" : "teil";
      t.art = art || "teil";
      const eigen = t.roh.map(schoenerName).find(Boolean);
      t.name = t.klein ? "Kleinteile" : eigen && !/^(material|paint)/i.test(eigen) ? eigen : ART[t.art].name;
    });
    // Gleiche Namen durchnummerieren ("Rad 1", "Rad 2" …), damit man sie unterscheiden kann
    const zaehl = {};
    for (const t of teile) zaehl[t.name] = (zaehl[t.name] || 0) + 1;
    const lauf = {};
    for (const t of teile) if (zaehl[t.name] > 1) { lauf[t.name] = (lauf[t.name] || 0) + 1; t.name = `${t.name} ${lauf[t.name]}`; }
    return { L, B, H, laengsX, istAuto, M };
  }

  // Wohin fliegt ein Teil beim Auseinanderfahren? (Weltkoordinaten bei voller Explosion)
  function richtungen(teile, mass, box) {
    const { L, B, H, laengsX, M } = mass;
    const S = Math.max(L, H, B);
    for (const t of teile) {
      const d = t.mitte.clone().sub(M);
      const quer = laengsX ? d.z : d.x, laengs = laengsX ? d.x : d.z;
      const sq = Math.sign(quer) || 1, sl = Math.sign(laengs) || 1;
      const v = new THREE.Vector3();
      const setze = (q, l, y) => { if (laengsX) v.set(l, y, q); else v.set(q, y, l); };
      const gr = ART[t.art]?.gruppe;
      switch (t.art) {
        case "karosserie": setze(quer * 0.3, laengs * 0.3, H * 0.85 + Math.max(0, d.y) * 0.3); break;
        case "haube": setze(0, sl * L * 0.18, H * 0.8); break;
        case "tuer": setze(sq * B * 0.85, laengs * 0.25, H * 0.25); break;
        case "scheibe": setze(quer * 0.6, laengs * 0.5, H * 0.7); break;
        case "rad": case "reifen": case "felge": setze(sq * B * 0.95, laengs * 0.35, 0); break;
        case "bremse": setze(sq * B * 0.55, laengs * 0.35, 0); break;
        case "fahrwerk": setze(sq * B * 0.35, laengs * 0.3, -H * 0.05); break;
        case "licht": case "stossfaenger": case "grill": case "kennzeichen": setze(quer * 0.3, sl * L * 0.28, H * 0.1); break;
        case "spiegel": setze(sq * B * 0.75, laengs * 0.2, H * 0.35); break;
        case "fluegel": setze(0, sl * L * 0.22, H * 0.55); break;
        case "sitz": case "lenkrad": case "innenraum": setze(quer * 0.7, laengs * 0.5, H * 0.55); break;
        case "motor": case "auspuff": setze(quer * 0.4, laengs * 0.45, -H * 0.05 + H * 0.4); break;
        case "unterboden": setze(0, 0, -Math.min(H * 0.35, t.mitte.y - box.min.y + 0.01) * 0); break;
        default: {
          // Allgemein: vom Mittelpunkt weg, etwas nach oben, damit nichts im Boden verschwindet
          const n = d.lengthSq() > 1e-8 ? d.clone() : new THREE.Vector3(0, 1, 0);
          n.multiplyScalar(0.9);
          if (n.length() < S * 0.12) n.setLength(S * 0.12);
          n.y = Math.max(n.y, gr === "innen" ? H * 0.4 : -t.mitte.y + box.min.y + t.groesse.y * 0.5 + 0.02 > n.y ? n.y : n.y);
          v.copy(n);
        }
      }
      // nichts unter den Boden schieben
      const unten = t.box.min.y + v.y;
      if (unten < box.min.y) v.y += box.min.y - unten;
      t.weg = v;
    }
  }

  // ---------- Oberfläche ----------
  let stilDa = false;
  function stil() {
    if (stilDa) return;
    stilDa = true;
    const s = document.createElement("style");
    s.textContent = `
.zg-panel { position: absolute; right: 16px; top: var(--zg-top, 112px); width: 272px; max-height: calc(100% - var(--zg-top, 112px) - 170px); overflow-y: auto; z-index: 6; padding: 10px 12px 12px; border-radius: 12px;
  background: linear-gradient(180deg, rgba(10,14,22,.86), rgba(4,7,12,.9)); border: 1px solid color-mix(in srgb, var(--cyan, #ff8a1e) 70%, transparent);
  box-shadow: 0 0 22px -6px color-mix(in srgb, var(--cyan, #ff8a1e) 55%, transparent), inset 0 1px 0 rgba(255,255,255,.06); color: #eef3f8; font: 12px ui-monospace, Menlo, monospace; scrollbar-width: none; -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px); }
.zg-panel::-webkit-scrollbar { display: none; }
.zg-panel.hidden, .zg-info.hidden { display: none; }
.zg-panel > summary { list-style: none; cursor: pointer; display: flex; align-items: center; gap: 8px; font-weight: 700; letter-spacing: .18em; color: var(--cyan, #ff8a1e); }
.zg-panel > summary::-webkit-details-marker { display: none; }
.zg-panel > summary::before { content: "◆"; font-size: 10px; text-shadow: 0 0 8px var(--cyan, #ff8a1e); }
.zg-panel > summary i { font-style: normal; margin-left: auto; color: #9fb0c2; letter-spacing: .06em; font-weight: 600; }
.zg-label { margin: 10px 0 5px; font-size: 10px; letter-spacing: .18em; color: #8fc7de; }
.zg-regler { display: flex; align-items: center; gap: 8px; }
.zg-regler input { flex: 1; accent-color: var(--cyan, #ff8a1e); }
.zg-regler b { min-width: 38px; text-align: right; color: #fff; }
.zg-gruppen { display: flex; flex-direction: column; gap: 5px; }
.zg-gr { display: flex; gap: 5px; }
.zg-gr button { font: inherit; cursor: pointer; border-radius: 9px; border: 1px solid rgba(255,255,255,.12); background: rgba(255,255,255,.04); color: #eef3f8; }
.zg-gr .zg-g { flex: 1; display: flex; align-items: center; gap: 7px; padding: 7px 9px; text-align: left; font-family: var(--font-ui, system-ui, sans-serif); font-size: 13px; }
.zg-gr .zg-g small { margin-left: auto; font: 11px ui-monospace, Menlo, monospace; color: #9fb0c2; }
.zg-gr .zg-n { width: 40px; flex: none; padding: 0; font-size: 11px; }
.zg-gr.raus .zg-g { border-color: var(--cyan, #ff8a1e); background: color-mix(in srgb, var(--cyan, #ff8a1e) 16%, transparent); }
.zg-gr.raus .zg-g small { color: var(--cyan, #ff8a1e); }
.zg-gr.nur .zg-n { border-color: var(--cyan, #ff8a1e); color: var(--cyan, #ff8a1e); }
.zg-knoepfe { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
.zg-k { flex: 1 1 auto; padding: 8px 10px; border-radius: 10px; border: 1px solid var(--cyan, #ff8a1e); color: #120800; font: 700 12.5px var(--font-ui, system-ui, sans-serif); cursor: pointer; white-space: nowrap;
  background: linear-gradient(135deg, color-mix(in srgb, var(--cyan, #ff8a1e) 85%, #fff), var(--cyan, #ff8a1e)); box-shadow: 0 0 14px -2px color-mix(in srgb, var(--cyan, #ff8a1e) 60%, transparent); }
.zg-k.leise { background: rgba(0,0,0,.35); color: var(--cyan, #ff8a1e); box-shadow: none; }
.zg-hinweis { margin: 8px 0 0; font: 11px/1.4 var(--font-ui, system-ui, sans-serif); color: #9fb0c2; }
.zg-info { position: absolute; left: 16px; bottom: 96px; width: min(340px, calc(100% - 32px)); z-index: 7; padding: 12px 14px; border-radius: 12px; color: #eef3f8;
  background: linear-gradient(180deg, rgba(10,14,22,.9), rgba(4,7,12,.94)); border: 1.5px solid var(--cyan, #ff8a1e); box-shadow: 0 0 26px -6px color-mix(in srgb, var(--cyan, #ff8a1e) 65%, transparent); -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px); }
.zg-info .zg-kopf { display: flex; align-items: flex-start; gap: 8px; }
.zg-info small { display: block; font: 700 10px ui-monospace, Menlo, monospace; letter-spacing: .16em; color: var(--cyan, #ff8a1e); text-transform: uppercase; }
.zg-info .zg-titel { font: 700 16px ui-monospace, Menlo, monospace; letter-spacing: .04em; margin-top: 2px; }
.zg-info .zg-zu { margin-left: auto; background: none; border: 0; color: #fff; opacity: .7; font-size: 18px; cursor: pointer; }
.zg-info dl { margin: 8px 0 0; display: grid; grid-template-columns: 78px 1fr; gap: 5px 10px; font: 12.5px/1.4 var(--font-ui, system-ui, sans-serif); }
.zg-info dt { font: 10px ui-monospace, Menlo, monospace; letter-spacing: .12em; color: #8fc7de; text-transform: uppercase; padding-top: 2px; }
.zg-info dd { margin: 0; }
.zg-info dd.zg-gelb { color: color-mix(in srgb, var(--cyan, #ff8a1e) 60%, #ffe9a8); font-family: ui-monospace, Menlo, monospace; }
@media (max-width: 900px) {
  .zg-panel { left: 8px; right: 8px; width: auto; top: var(--zg-top-handy, 96px); max-height: 42%; padding: 8px 10px; }
  .zg-panel:not([open]) { left: auto; width: auto; }
  .zg-info { left: 8px; right: 8px; width: auto; bottom: calc(150px + env(safe-area-inset-bottom)); max-height: 40%; overflow-y: auto; }
}`;
    document.head.appendChild(s);
  }

  const f2 = (n) => Number(n).toLocaleString("de-DE", { maximumFractionDigits: n < 1 ? 2 : 1 });

  /**
   * Zerlegen starten.
   * opts: { wurzel, host, kamera(): Camera, canvas, vorgabe?: [{objekt,name,art,gruppe,info}], meldung?(text), name?, nachTeilen?() }
   * Rückgabe: { update(dt), tippen(e) → bool, befehl(text) → bool, ende(), aktiv }
   */
  function starte(opts) {
    stil();
    const { wurzel, host } = opts;
    const { teile, box, geteilt } = analysiere(wurzel, opts.vorgabe);
    if (teile.length < 2) { opts.meldung?.("Dieses Modell besteht aus einem einzigen Stück – da gibt es nichts zu zerlegen."); for (const g of geteilt) { g.neue.forEach((m) => m.parent?.remove(m)); g.original.visible = true; } return null; }
    const mass = bestimme(teile, box);
    richtungen(teile, mass, box);
    opts.nachTeilen?.();

    // Lokale Verschiebung je Objekt vorbereiten (Eltern können gedreht/skaliert sein)
    const objTeil = new Map();
    for (const t of teile) {
      t.drin = true; t.raus = 0; t.rausZiel = 0;
      t.lokal = t.objs.map((o) => {
        const m3 = new THREE.Matrix3().setFromMatrix4(o.parent.matrixWorld).invert();
        return { o, basis: o.position.clone(), sicht: o.visible, richtung: t.weg.clone().applyMatrix3(m3) };
      });
      for (const o of t.objs) o.traverse((k) => objTeil.set(k, t));
    }
    let explo = 0, exploZiel = 0.75, auswahl = null, nur = null, aktiv = true, zeigeZeit = 0;
    const S = Math.max(mass.L, mass.H, mass.B);
    const rahmen = new THREE.Box3Helper(new THREE.Box3(), new THREE.Color(0xffd84d));
    rahmen.userData.zgHilfe = true; rahmen.material.depthTest = false; rahmen.material.transparent = true; rahmen.renderOrder = 999; rahmen.visible = false;
    wurzel.parent?.add(rahmen);

    // Baugruppen
    const gruppen = {};
    for (const t of teile) {
      const gid = t.gruppeName ? `v:${t.gruppeName}` : ART[t.art].gruppe;
      t.gid = gid;
      (gruppen[gid] ||= { id: gid, name: t.gruppeName || GRUPPEN[gid]?.name || gid, sym: t.gruppeName ? "🔩" : GRUPPEN[gid]?.sym || "🔩", teile: [], raus: false });
      gruppen[gid].teile.push(t);
    }
    const gListe = Object.values(gruppen).sort((a, b) => (REIHENFOLGE.indexOf(a.id) + 99 * a.id.startsWith("v:")) - (REIHENFOLGE.indexOf(b.id) + 99 * b.id.startsWith("v:")) || b.teile.length - a.teile.length).slice(0, 14);

    // DOM
    const panel = document.createElement("details");
    panel.className = "zg-panel";
    panel.open = window.innerWidth >= 900;
    panel.innerHTML = `<summary>ZERLEGT <i>${teile.length} Teile</i></summary>
      <div class="zg-label">AUSEINANDER</div>
      <div class="zg-regler"><input type="range" min="0" max="100" value="${Math.round(exploZiel * 100)}" aria-label="Auseinanderfahren"><b>${Math.round(exploZiel * 100)} %</b></div>
      <div class="zg-label">BAUGRUPPEN · tippen = raus/rein</div>
      <div class="zg-gruppen">${gListe.map((g) => `<div class="zg-gr" data-g="${escapeHtml(g.id)}"><button type="button" class="zg-g">${g.sym} ${escapeHtml(g.name)}<small>${g.teile.length}</small></button><button type="button" class="zg-n" title="Nur diese Baugruppe zeigen">nur</button></div>`).join("")}</div>
      <div class="zg-knoepfe"><button type="button" class="zg-k" data-a="zusammen">↺ Zusammenbauen</button><button type="button" class="zg-k leise" data-a="ende">✓ Fertig</button></div>
      ${opts.labor ? `<div class="zg-knoepfe"><button type="button" class="zg-k leise" data-a="labor">🔧 Motor & Getriebe im Labor</button></div>` : ""}
      <p class="zg-hinweis">Teil antippen = Steckbrief. ${opts.vorgabe ? "" : "Die Teile stammen aus der Modelldatei – wie fein das geht, hängt davon ab, wie der Ersteller das Modell aufgebaut hat."}</p>`;
    const info = document.createElement("div");
    info.className = "zg-info hidden";
    info.setAttribute("role", "dialog");
    host.append(panel, info);
    const regler = panel.querySelector("input"), wert = panel.querySelector(".zg-regler b");
    const setzeExplo = (v) => { exploZiel = Math.max(0, Math.min(1, v)); regler.value = Math.round(exploZiel * 100); wert.textContent = `${regler.value} %`; };
    regler.addEventListener("input", () => setzeExplo(regler.value / 100));

    function grMarkieren() {
      panel.querySelectorAll(".zg-gr").forEach((el) => {
        const g = gruppen[el.dataset.g];
        el.classList.toggle("raus", Boolean(g?.raus));
        el.classList.toggle("nur", nur === g);
      });
    }
    function sichtbarkeit() {
      for (const t of teile) {
        const zeigen = t.drin && (!nur || (nur.teile ? nur.teile.includes(t) : nur === t));
        for (const l of t.lokal) l.o.visible = zeigen && l.sicht;
      }
      if (auswahl && !auswahl.lokal[0].o.visible) zeigeInfo(null);
    }
    panel.addEventListener("click", (e) => {
      const a = e.target.closest("[data-a]")?.dataset.a;
      if (a === "zusammen") return zusammen();
      if (a === "ende") return opts.beenden ? opts.beenden() : ende();
      if (a === "labor") return opts.labor?.();
      const zeile = e.target.closest(".zg-gr");
      if (!zeile) return;
      const g = gruppen[zeile.dataset.g];
      if (e.target.closest(".zg-n")) { nur = nur === g ? null : g; for (const t of teile) t.drin = true; gListe.forEach((x) => { x.raus = false; }); sichtbarkeit(); grMarkieren(); opts.meldung?.(nur ? `Nur noch: ${g.name}.` : "Wieder alles sichtbar."); return; }
      g.raus = !g.raus;
      for (const t of g.teile) t.rausZiel = g.raus ? 1 : 0;
      grMarkieren();
      opts.meldung?.(`${g.name} ${g.raus ? "herausgenommen" : "wieder eingebaut"}.`);
    });

    function zeigeInfo(t) {
      auswahl = t;
      rahmen.visible = Boolean(t);
      if (!t) { info.classList.add("hidden"); return; }
      const a = ART[t.art] || SONST, v = t.vorgabe;
      const g = t.groesse;
      info.innerHTML = `<div class="zg-kopf"><div><small>${escapeHtml(v?.gruppe || GRUPPEN[a.gruppe]?.name || "Bauteil")} · Teil ${t.nr}/${teile.length}</small><div class="zg-titel">${escapeHtml(t.name)}</div></div><button type="button" class="zg-zu" aria-label="Schließen">✕</button></div>
        <dl>${v?.info ? `<dt>Info</dt><dd>${escapeHtml(v.info)}</dd>` : `<dt>Aufgabe</dt><dd>${escapeHtml(a.funktion)}</dd><dt>Material</dt><dd>${escapeHtml(a.material)}</dd>`}
        <dt>Maße</dt><dd class="zg-gelb">${f2(g.x)} × ${f2(g.z)} × ${f2(g.y)} m</dd>${t.dreiecke ? `<dt>Flächen</dt><dd class="zg-gelb">${Math.round(t.dreiecke).toLocaleString("de-DE")}</dd>` : ""}</dl>
        <div class="zg-knoepfe"><button type="button" class="zg-k" data-t="raus">${t.rausZiel ? "Wieder einbauen" : "Herausnehmen"}</button><button type="button" class="zg-k leise" data-t="nur">${nur === t ? "Alle zeigen" : "Nur dieses"}</button><button type="button" class="zg-k leise" data-t="weg">Ausblenden</button></div>`;
      info.classList.remove("hidden");
      host.classList.add("zg-info-offen");
    }
    info.addEventListener("click", (e) => {
      if (e.target.closest(".zg-zu")) { zeigeInfo(null); host.classList.remove("zg-info-offen"); return; }
      const a = e.target.closest("[data-t]")?.dataset.t;
      if (!a || !auswahl) return;
      const t = auswahl;
      if (a === "raus") { t.rausZiel = t.rausZiel ? 0 : 1; zeigeInfo(t); }
      if (a === "nur") { nur = nur === t ? null : t; sichtbarkeit(); grMarkieren(); zeigeInfo(t); }
      if (a === "weg") { t.drin = false; sichtbarkeit(); zeigeInfo(null); opts.meldung?.(`${t.name} ausgeblendet. „Zusammenbauen“ holt alles zurück.`); }
    });

    const ray = new THREE.Raycaster();
    function tippen(e) {
      if (!aktiv) return false;
      const r = opts.canvas.getBoundingClientRect();
      const m = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(m, opts.kamera());
      const ziele = teile.flatMap((t) => t.lokal.filter((l) => l.o.visible).map((l) => l.o));
      const hit = ray.intersectObjects(ziele, true).find((h) => objTeil.has(h.object) && h.object.visible);
      zeigeInfo(hit ? objTeil.get(hit.object) : null);
      if (!hit) host.classList.remove("zg-info-offen");
      return true;
    }

    const tmp = new THREE.Vector3(), ease = (x) => x * x * (3 - 2 * x);
    function update(dt = 0.016) {
      if (!aktiv) return;
      zeigeZeit += dt;
      explo += (exploZiel - explo) * Math.min(1, dt * 3.5);
      for (const t of teile) {
        t.raus += (t.rausZiel - t.raus) * Math.min(1, dt * 4);
        // gestaffelt: äußere Teile zuerst, dann die inneren (sieht aus wie echtes Zerlegen)
        const k = ease(Math.max(0, Math.min(1, explo * 1.25 - (t.stufe || 0) * 0.25)));
        const faktor = k + ease(t.raus) * 1.6;
        for (const l of t.lokal) l.o.position.copy(l.basis).addScaledVector(l.richtung, faktor);
      }
      if (auswahl && rahmen.visible) {
        rahmen.box.makeEmpty();
        for (const l of auswahl.lokal) rahmen.box.union(tmp.set(0, 0, 0) && new THREE.Box3().setFromObject(l.o));
        rahmen.material.opacity = 0.65 + 0.35 * Math.sin(zeigeZeit * 5);
      }
    }
    // Staffelung: Hülle fliegt zuerst, Innenleben danach
    for (const t of teile) t.stufe = ["karosserie", "haube", "tuer", "scheibe", "fluegel", "spiegel"].includes(t.art) ? 0 : ["innenraum", "sitz", "lenkrad", "motor"].includes(t.art) ? 0.8 : 0.4;

    function zusammen() {
      setzeExplo(0); nur = null;
      for (const t of teile) { t.drin = true; t.rausZiel = 0; }
      gListe.forEach((g) => { g.raus = false; });
      sichtbarkeit(); grMarkieren(); zeigeInfo(null);
      opts.meldung?.("Alles wieder zusammengebaut.");
    }

    function ende() {
      if (!aktiv) return;
      aktiv = false;
      for (const t of teile) for (const l of t.lokal) { l.o.position.copy(l.basis); l.o.visible = l.sicht; }
      for (const g of geteilt) { g.neue.forEach((m) => { m.parent?.remove(m); m.geometry.dispose(); }); g.original.visible = true; }
      rahmen.parent?.remove(rahmen);
      panel.remove(); info.remove();
      host.classList.remove("zg-info-offen");
      opts.amEnde?.();
    }

    // Sprache/Text: "Räder raus", "nur die Scheiben", "zusammenbauen", "weiter auseinander"
    function befehl(text) {
      const t = ` ${norm(text)} `;
      if (/zusammen|alles rein|einbauen alles|reset/.test(t)) { zusammen(); return true; }
      if (/weiter|mehr|ganz|explosion|komplett/.test(t) && /auseinander|zerleg|explosion/.test(t)) { setzeExplo(1); opts.meldung?.("Ganz auseinander."); return true; }
      const g = gListe.find((x) => {
        const w = norm(x.name).split(" ").filter((s) => s.length > 3);
        return w.some((s) => t.includes(` ${s.replace(/(en|n|e)$/, "")}`)) || (x.id === "rad" && /\b(rad|raeder|reifen|felge)/.test(t)) || (x.id === "glas" && /scheibe|fenster|glas/.test(t)) || (x.id === "innen" && /innen|sitz|cockpit|lenkrad/.test(t));
      });
      if (g && /\bnur\b/.test(t)) { nur = g; sichtbarkeit(); grMarkieren(); opts.meldung?.(`Nur noch: ${g.name}.`); return true; }
      if (g && /\b(rein|einbauen|zurueck|wieder)\b/.test(t)) { g.raus = false; g.teile.forEach((x) => { x.rausZiel = 0; }); grMarkieren(); return true; }
      if (g) { g.raus = true; g.teile.forEach((x) => { x.rausZiel = 1; }); grMarkieren(); opts.meldung?.(`${g.name} herausgenommen.`); return true; }
      if (/zerleg|auseinander/.test(t)) { setzeExplo(0.75); return true; }
      return false;
    }

    opts.meldung?.(`${opts.name ? `${opts.name}: ` : ""}${teile.length} Teile erkannt. Tipp ein Teil an oder nimm eine Baugruppe heraus.`);
    return { update, tippen, befehl, ende, zusammen, setzeExplo, get aktiv() { return aktiv; }, get anzahl() { return teile.length; }, get weite() { return S; } };
  }

  window.FridayZerleger = { starte, analysiere, ARTEN };
})();
