// v6.0.0: Innenausbau für die Haus-Werkstatt.
// Kevin: "So sieht eine Wohnung aus? Mach das detailliert, auch von innen sieht das Mist aus."
// Vorher waren Wände volle Kästen (keine Türen, Fenster nur als Scheibe außen drauf), Möbel graue Klötze,
// keine Decke. Hier entstehen:
//  - Wände mit echten Öffnungen: Fenster (Rahmen, Glas, Fensterbank), Türen (Zarge, offenes Türblatt, Griff),
//    Wohnungs- und Haustür, offene Durchgänge Wohnen ↔ Küche/Essen
//  - Böden je Raum (Parkett, Fliesen, Estrich, Stein), Decke (nur im Rundgang sichtbar), Lampen
//  - detaillierte Möbel (Sofa mit Kissen, Bett mit Decke, Esstisch mit Stühlen, Küchenzeile, Bad …)
// Jedes Teil hat weiter seine Hologramm-Farbe ("farbe") und zusätzlich ein echtes Material ("mat"),
// das die Werkstatt in "Massiv" und im Rundgang benutzt. Möbel & Co. sind "detail" – bei sehr großen
// Häusern baut die Werkstatt sie erst, wenn man eine Etage wählt oder hineingeht.

const r1 = (v) => Math.round(v * 100) / 100;
const EPS = 0.05;

function teil(form, pos, groesse, farbe, mat, ebene, etage, extra = {}) {
  return { form, pos: pos.map(r1), groesse: groesse.map((g) => r1(Math.max(0.01, g))), farbe, mat, ebene, etage, ...extra };
}
const quader = (pos, groesse, farbe, mat, ebene, etage, extra) => teil("box", pos, groesse, farbe, mat, ebene, etage, extra);
function zylinder(pos, radius, hoehe, farbe, mat, ebene, etage, extra = {}) {
  return { form: "zylinder", pos: pos.map(r1), radius: r1(radius), hoehe: r1(hoehe), achse: "y", farbe, mat, ebene, etage, ...extra };
}
function kugel(pos, radius, farbe, mat, ebene, etage, extra = {}) {
  return { form: "kugel", pos: pos.map(r1), radius: r1(radius), farbe, mat, ebene, etage, ...extra };
}

export const BODEN_MAT = { bad: "fliesen", wc: "fliesen", kueche: "fliesen", keller: "estrich", technik: "estrich", treppenhaus: "stein", abstell: "parkett", garderobe: "parkett" };
const bodenMat = (typ) => BODEN_MAT[typ] || "parkett";

// ---------- Wand mit Öffnungen ----------
// achse "x": Wand läuft entlang x bei z = c (Länge a..b). achse "z": entlang z bei x = c.
// oeff: [{ t0, t1, u0, u1 }] – t entlang der Wand, u = Höhe über Fußboden.
function wandStuecke({ achse, c, a, b, dicke, y0, hoehe, oeff, farbe, mat, ebene, etage }) {
  const out = [];
  const seg = (t0, t1, u0, u1) => {
    if (t1 - t0 < 0.02 || u1 - u0 < 0.02) return;
    const tm = (t0 + t1) / 2, um = y0 + (u0 + u1) / 2;
    out.push(achse === "x"
      ? quader([tm, um, c], [t1 - t0, u1 - u0, dicke], farbe, mat, ebene, etage)
      : quader([c, um, tm], [dicke, u1 - u0, t1 - t0], farbe, mat, ebene, etage));
  };
  const liste = oeff.map((o) => ({ ...o, t0: Math.max(a + 0.08, o.t0), t1: Math.min(b - 0.08, o.t1) }))
    .filter((o) => o.t1 - o.t0 > 0.3).sort((p, q) => p.t0 - q.t0);
  let cur = a;
  for (const o of liste) {
    if (o.t0 < cur + 0.05) continue; // überlappt die vorige Öffnung
    seg(cur, o.t0, 0, hoehe);
    seg(o.t0, o.t1, 0, o.u0);
    seg(o.t0, o.t1, o.u1, hoehe);
    cur = o.t1;
  }
  seg(cur, b, 0, hoehe);
  return out;
}

// ---------- Fenster und Türen ----------
// Rahmen + Glas mittig in der Wand, innen eine Fensterbank. innen = +1/-1: Richtung ins Rauminnere.
function fensterTeile({ achse, c, t0, t1, u0, u1, y0, dicke, innen, etage, sprossen = true }) {
  const out = [], w = t1 - t0, h = u1 - u0, tm = (t0 + t1) / 2, um = y0 + (u0 + u1) / 2;
  const P = (t, u, sw, sh, sd, farbe, mat, dv = 0, extra) => out.push(achse === "x"
    ? quader([t, u, c + dv], [sw, sh, sd], farbe, mat, "struktur", etage, extra)
    : quader([c + dv, u, t], [sd, sh, sw], farbe, mat, "struktur", etage, extra));
  const rb = 0.07, rd = 0.09;
  P(tm, y0 + u1 - rb / 2, w, rb, rd, "weiss", "rahmen"); // oben
  P(tm, y0 + u0 + rb / 2, w, rb, rd, "weiss", "rahmen"); // unten
  P(t0 + rb / 2, um, rb, h, rd, "weiss", "rahmen"); // links
  P(t1 - rb / 2, um, rb, h, rd, "weiss", "rahmen"); // rechts
  if (sprossen && w > 1.5) { // mehrflügelig
    const n = Math.min(3, Math.floor(w / 1.2));
    for (let k = 1; k <= n; k++) P(t0 + (w * k) / (n + 1), um, 0.06, h - rb, rd * 0.9, "weiss", "rahmen");
  }
  P(tm, um, w - rb, h - rb, 0.02, "glas", "fensterglas");
  if (u0 > 0.3) P(tm, y0 + u0 - 0.015, w + 0.12, 0.03, 0.24, "weiss", "stein", innen * (dicke / 2 - 0.02)); // Fensterbank innen
  return out;
}

// Tür in einer Wand (t0..t1). auf: Richtung, in die das Türblatt aufschlägt (+1/-1). offen=false: geschlossen.
function tuerTeile({ achse, c, t0, t1, y0, dicke, auf, etage, art = "tuer" }) {
  const out = [], w = t1 - t0, hT = art === "haustuer" || art === "wohnungstuer" ? 2.2 : 2.08;
  const P = (t, u, sw, sh, sd, dv, farbe, mat, extra) => out.push(achse === "x"
    ? quader([t, y0 + u, c + dv], [sw, sh, sd], farbe, mat, "raeume", etage, extra)
    : quader([c + dv, y0 + u, t], [sd, sh, sw], farbe, mat, "raeume", etage, extra));
  const zd = dicke + 0.04, zb = 0.06;
  const zMat = art === "haustuer" ? "rahmen" : "lack";
  P(t0 + zb / 2, hT / 2, zb, hT, zd, 0, "weiss", zMat); // Zarge links
  P(t1 - zb / 2, hT / 2, zb, hT, zd, 0, "weiss", zMat); // Zarge rechts
  P((t0 + t1) / 2, hT + zb / 2, w, zb, zd, 0, "weiss", zMat); // Zarge oben
  const bw = w - 2 * zb, bh = hT - 0.02;
  if (art === "haustuer" || art === "wohnungstuer") {
    // geschlossen, mittig in der Wand, mit Griff auf beiden Seiten
    const mat = art === "haustuer" ? "holz_dunkel" : "lack";
    P((t0 + t1) / 2, bh / 2, bw, bh, 0.06, 0, "grau", mat, { detail: true });
    if (art === "haustuer") P((t0 + t1) / 2 - bw * 0.25, bh * 0.62, bw * 0.18, bh * 0.5, 0.065, 0, "glas", "fensterglas", { detail: true });
    for (const s of [-1, 1]) P(t1 - zb - 0.12, 1.05, 0.03, 0.18, 0.03, s * 0.05, "chrom", "chrom", { detail: true });
    return out;
  }
  // Innentür: um 90° geöffnet, Scharnier an t0, Türblatt steht in den Raum (Richtung auf)
  const tb = 0.04, v = auf * (dicke / 2 + bw / 2);
  out.push(achse === "x"
    ? quader([t0 + zb + tb / 2, y0 + bh / 2, c + v], [tb, bh, bw], "weiss", "lack", "raeume", etage, { detail: true })
    : quader([c + v, y0 + bh / 2, t0 + zb + tb / 2], [bw, bh, tb], "weiss", "lack", "raeume", etage, { detail: true }));
  const vg = auf * (dicke / 2 + bw - 0.08);
  out.push(achse === "x"
    ? quader([t0 + zb + tb / 2, y0 + 1.05, c + vg], [0.12, 0.025, 0.025], "chrom", "chrom", "raeume", etage, { detail: true })
    : quader([c + vg, y0 + 1.05, t0 + zb + tb / 2], [0.025, 0.025, 0.12], "chrom", "chrom", "raeume", etage, { detail: true }));
  return out;
}

// ---------- Möbel im Raum-Koordinatensystem ----------
// Wand "e" (x0/x1/z0/z1). u = Position entlang der Wand (Welt), v = Abstand der Mitte von der Wand.
// Maße: [entlang Wand, Höhe, von der Wand weg]. y = Unterkante über Fußboden.
function anWandFn(r, e, y0, etage, ebene = "moebel") {
  const [x0, z0, x1, z1] = r;
  return (u, v, y, [sw, sh, sd], farbe, mat, form = "box", extra = {}) => {
    let x, z;
    if (e === "x0") { x = x0 + v; z = u; } else if (e === "x1") { x = x1 - v; z = u; } else if (e === "z0") { x = u; z = z0 + v; } else { x = u; z = z1 - v; }
    const g = e === "z0" || e === "z1" ? [sw, sh, sd] : [sd, sh, sw];
    if (form === "zyl") return zylinder([x, y0 + y + sh / 2, z], sw / 2, sh, farbe, mat, ebene, etage, { detail: true, ...extra });
    if (form === "kugel") return kugel([x, y0 + y + sw / 2, z], sw / 2, farbe, mat, ebene, etage, { detail: true, ...extra });
    return quader([x, y0 + y + sh / 2, z], g, farbe, mat, ebene, etage, { detail: true, ...extra });
  };
}
const seiten = (r) => ({ x0: [r[1], r[3]], x1: [r[1], r[3]], z0: [r[0], r[2]], z1: [r[0], r[2]] });
const gegen = { x0: "x1", x1: "x0", z0: "z1", z1: "z0" };
const quer = { x0: ["z0", "z1"], x1: ["z0", "z1"], z0: ["x0", "x1"], z1: ["x0", "x1"] };

// Freier Platz an einer Wand: Mitte, aber weg von Türen.
function freiAn(raum, e, breite) {
  const [a, b] = seiten(raum.r)[e];
  const tueren = (raum.tueren || []).filter((t) => t.e === e);
  const kandidaten = [];
  for (let k = 0; k <= 12; k++) kandidaten.push(a + 0.15 + breite / 2 + ((b - a - 0.3 - breite) * k) / 12);
  const mitte = (a + b) / 2;
  const frei = kandidaten.filter((u) => tueren.every((t) => u + breite / 2 < t.t0 - 0.1 || u - breite / 2 > t.t1 + 0.1));
  if (!frei.length) return null;
  return frei.sort((p, q) => Math.abs(p - mitte) - Math.abs(q - mitte))[0];
}
// Welche Wand für das große Möbelstück? Innenwand ohne Fenster, möglichst lang und ohne Tür im Weg.
function hauptWand(raum, breite) {
  const r = raum.r, len = { x0: r[3] - r[1], x1: r[3] - r[1], z0: r[2] - r[0], z1: r[2] - r[0] };
  const liste = ["z0", "z1", "x0", "x1"].filter((e) => !raum.fenster?.includes(e))
    .map((e) => ({ e, u: freiAn(raum, e, breite), l: len[e] }))
    .filter((k) => k.u !== null && k.l >= breite + 0.3)
    .sort((p, q) => q.l - p.l);
  return liste[0] || null;
}

function sofa(W, u, v0, farbe = "grau", mat = "stoff") {
  const L = 2.2, T = 0.92;
  return [
    W(u, v0 + T / 2, 0.05, [L, 0.33, T], farbe, mat), // Sockel
    W(u, v0 + 0.12, 0.38, [L, 0.48, 0.24], farbe, mat), // Rücken
    W(u - L / 2 + 0.11, v0 + T / 2, 0.05, [0.22, 0.58, T], farbe, mat), // Armlehnen
    W(u + L / 2 - 0.11, v0 + T / 2, 0.05, [0.22, 0.58, T], farbe, mat),
    W(u - 0.45, v0 + 0.55, 0.38, [0.86, 0.14, 0.62], farbe, "stoff_hell"), // Sitzkissen
    W(u + 0.45, v0 + 0.55, 0.38, [0.86, 0.14, 0.62], farbe, "stoff_hell"),
    W(u - 0.55, v0 + 0.3, 0.5, [0.45, 0.4, 0.14], "orange", "kissen_akzent"), // Zierkissen
    W(u + 0.6, v0 + 0.3, 0.5, [0.42, 0.38, 0.14], "weiss", "kissen"),
  ];
}
function tisch(W, u, v, L, T, h = 0.75, mat = "holz_hell") {
  const out = [W(u, v, h - 0.04, [L, 0.04, T], "braun", mat)];
  for (const su of [-1, 1]) for (const sv of [-1, 1]) out.push(W(u + su * (L / 2 - 0.06), v + sv * (T / 2 - 0.06), 0, [0.05, h - 0.04, 0.05], "schwarz", "metall_schwarz"));
  return out;
}
function stuhl(W, u, v, blick) { // blick: +1 = Lehne zur Wand hin (v kleiner), -1 umgekehrt
  return [
    W(u, v, 0.43, [0.44, 0.05, 0.44], "braun", "holz_hell"),
    W(u, v + blick * 0.2, 0.48, [0.44, 0.42, 0.04], "braun", "holz_hell"),
    W(u, v, 0, [0.36, 0.43, 0.36], "schwarz", "metall_schwarz", "box", { leicht: true }),
  ];
}
function esstisch(W, u, v, plaetze = 6) {
  const L = plaetze >= 6 ? 1.8 : 1.3, T = 0.9;
  const out = tisch(W, u, v, L, T);
  const n = plaetze / 2;
  for (let k = 0; k < n; k++) {
    const uu = u - L / 2 + (L * (k + 0.5)) / n;
    out.push(...stuhl(W, uu, v - T / 2 - 0.12, -1), ...stuhl(W, uu, v + T / 2 + 0.12, 1));
  }
  return out;
}
function pflanze(W, u, v, gross = true) {
  const h = gross ? 0.42 : 0.25;
  return [W(u, v, 0, [0.34, h, 0.34], "weiss", "keramik_matt", "zyl"), W(u, v, h - 0.05, [gross ? 0.7 : 0.4, 0, 0], "gruen", "pflanze", "kugel")];
}
function regal(W, u, v, L, H, T = 0.35) {
  const out = [W(u - L / 2 + 0.02, v, 0, [0.04, H, T], "braun", "holz_hell"), W(u + L / 2 - 0.02, v, 0, [0.04, H, T], "braun", "holz_hell")];
  const n = Math.max(3, Math.round(H / 0.38));
  const buchFarben = ["buch_rot", "buch_blau", "buch_gruen", "buch_beige"];
  for (let k = 0; k <= n; k++) {
    const y = (H - 0.03) * (k / n);
    out.push(W(u, v, y, [L - 0.08, 0.03, T], "braun", "holz_hell"));
    if (k < n && k % 2 === 0) { // ein paar Bücher
      const bh = Math.min(0.3, H / n - 0.06);
      out.push(W(u - L * 0.18, v, y + 0.03, [L * 0.4, bh, T * 0.75], "weiss", buchFarben[k % 4]));
    }
  }
  return out;
}
function schrank(W, u, v0, L, H = 2.2, T = 0.6) {
  const out = [W(u, v0 + T / 2, 0, [L, H, T], "weiss", "lack")];
  const n = Math.max(2, Math.round(L / 0.55));
  for (let k = 1; k < n; k++) out.push(W(u - L / 2 + (L * k) / n, v0 + T + 0.004, 0.02, [0.006, H - 0.04, 0.008], "grau", "fuge"));
  for (let k = 0; k < n; k++) if (k % 2 === 0 || k === n - 1) out.push(W(u - L / 2 + (L * (k + 0.5)) / n + 0.18, v0 + T + 0.02, H * 0.42, [0.02, 0.3, 0.02], "chrom", "chrom"));
  return out;
}
function bett(W, u, v0, B, L) {
  const out = [
    W(u, v0 + 0.05, 0, [B + 0.1, 1.05, 0.1], "grau", "stoff"), // Kopfteil
    W(u, v0 + 0.1 + L / 2, 0, [B, 0.3, L], "braun", "holz_dunkel"), // Rahmen
    W(u, v0 + 0.1 + L / 2, 0.3, [B - 0.06, 0.22, L - 0.06], "weiss", "bettwaesche"), // Matratze
    W(u, v0 + 0.1 + L * 0.62, 0.5, [B, 0.08, L * 0.7], "blau", "stoff_blau"), // Bettdecke
    W(u, v0 + 0.1 + L - 0.25, 0.53, [B + 0.02, 0.04, 0.5], "grau", "stoff_hell"), // Überwurf
  ];
  const k = B > 1.2 ? 2 : 1;
  for (let i = 0; i < k; i++) out.push(W(u + (k === 2 ? (i ? 1 : -1) * B * 0.24 : 0), v0 + 0.38, 0.52, [k === 2 ? B * 0.42 : B * 0.7, 0.14, 0.42], "weiss", "kissen"));
  return out;
}
function nachttisch(W, u, v) {
  return [W(u, v, 0, [0.45, 0.45, 0.4], "braun", "holz_hell"), W(u, v, 0.45, [0.14, 0.24, 0.14], "weiss", "keramik_matt", "zyl"), W(u, v, 0.66, [0.26, 0.2, 0.26], "gelb", "lampenschirm", "zyl")];
}
function teppich(W, u, v, L, T, mat = "teppich") { return [W(u, v, 0.02, [L, 0.012, T], "grau", mat)]; }

// Möbel je Raum
function moebelRaum(raum, y0, etage) {
  const out = [];
  const r = raum.r, [x0, z0, x1, z1] = r;
  const lx = x1 - x0, lz = z1 - z0;
  const typ = raum.typ;
  if (["wohnen", "schlafen", "kind", "essen"].includes(typ) && Math.min(lx, lz) < 2) return out;

  if (typ === "wohnen") {
    const hw = hauptWand(raum, 2.3);
    if (hw) {
      const W = anWandFn(r, hw.e, y0, etage);
      const tiefe = hw.e[0] === "x" ? lx : lz;
      const laengs = hw.e[0] === "x" ? lz : lx;
      out.push(...sofa(W, hw.u, 0.08));
      if (tiefe >= 3.2) {
        out.push(...teppich(W, hw.u, 1.65, 2.4, 1.6));
        out.push(...tisch(W, hw.u, 1.55, 1.1, 0.6, 0.42, "holz_dunkel"));
        // TV-Wand gegenüber
        const Wg = anWandFn(r, gegen[hw.e], y0, etage);
        const ug = freiAn(raum, gegen[hw.e], 1.8) ?? hw.u;
        if (!raum.fenster?.includes(gegen[hw.e]) || tiefe >= 4.2) {
          const v = raum.fenster?.includes(gegen[hw.e]) ? 0.55 : 0.25;
          out.push(Wg(ug, v, 0, [1.8, 0.48, 0.4], "weiss", "lack"), Wg(ug, v, 0.5, [1.25, 0.72, 0.05], "schwarz", "tv"), Wg(ug, v, 0.48, [0.3, 0.02, 0.2], "schwarz", "metall_schwarz"));
        }
      }
      out.push(...pflanze(W, hw.u + 1.45, 0.3));
      // Essplatz im großen Wohnraum (Wohnen/Essen)
      if ((raum.name || "").includes("Essen") && laengs >= 5.2 && tiefe >= 3) {
        const uE = hw.u + (hw.u - (hw.e[0] === "x" ? (z0 + z1) / 2 : (x0 + x1) / 2) > 0 ? -1 : 1) * Math.min(2.2, laengs * 0.33);
        out.push(...esstisch(W, uE, Math.min(tiefe - 1.2, 1.7), laengs >= 6.5 ? 6 : 4));
      }
    }
    // Stehlampe in einer Ecke
    out.push(zylinder([x0 + 0.35, y0 + 0.8, z0 + 0.35], 0.015, 1.6, "schwarz", "metall_schwarz", "moebel", etage, { detail: true }),
      zylinder([x0 + 0.35, y0 + 1.65, z0 + 0.35], 0.18, 0.26, "gelb", "lampenschirm", "moebel", etage, { detail: true }));
  } else if (typ === "essen") {
    const hw = hauptWand(raum, 1.8) || { e: "z0", u: (x0 + x1) / 2 };
    const W = anWandFn(r, hw.e, y0, etage);
    const tiefe = hw.e[0] === "x" ? lx : lz;
    out.push(...esstisch(W, hw.u, tiefe / 2, (hw.e[0] === "x" ? lz : lx) >= 3 ? 6 : 4));
    out.push(W(hw.u, 0.25, 0, [1.6, 0.85, 0.45], "weiss", "holz_hell")); // Sideboard
    out.push(...pflanze(W, hw.u + 1.15, 0.3, false));
  } else if (typ === "schlafen" || typ === "kind") {
    const doppel = typ === "schlafen";
    const hw = hauptWand(raum, doppel ? 2.0 : 1.1);
    if (hw) {
      const W = anWandFn(r, hw.e, y0, etage);
      const B = doppel ? 1.8 : 0.9;
      out.push(...bett(W, hw.u, 0, B, 2.05));
      out.push(...teppich(W, hw.u, 1.2, B + 0.9, 1.4, "teppich_hell"));
      if (doppel) out.push(...nachttisch(W, hw.u - B / 2 - 0.32, 0.25), ...nachttisch(W, hw.u + B / 2 + 0.32, 0.25));
      else out.push(...nachttisch(W, hw.u + B / 2 + 0.3, 0.25));
      // Schrank (Eltern) bzw. Schreibtisch + Regal (Kind) an einer Querwand
      for (const q of quer[hw.e]) {
        if (raum.fenster?.includes(q)) continue;
        const ql = q[0] === "x" ? lz : lx;
        const L = doppel ? Math.min(2.4, ql - 0.9) : Math.min(1.2, ql - 0.9);
        if (L < 0.9) continue;
        const uq = freiAn(raum, q, L);
        if (uq === null) continue;
        const Wq = anWandFn(r, q, y0, etage);
        if (doppel) out.push(...schrank(Wq, uq, 0, L));
        else {
          out.push(...tisch(Wq, uq, 0.32, L, 0.6, 0.75, "lack"), ...stuhl(Wq, uq, 0.85, 1));
          out.push(Wq(uq - L / 2 + 0.2, 0.25, 0.75, [0.16, 0.36, 0.16], "schwarz", "metall_schwarz"), Wq(uq - L / 2 + 0.2, 0.3, 1.05, [0.2, 0.1, 0.2], "gelb", "lampenschirm", "zyl"));
          const ur = freiAn(raum, gegen[q], 0.8);
          if (ur !== null) out.push(...regal(anWandFn(r, gegen[q], y0, etage), ur, 0.2, 0.8, 1.8));
        }
        break;
      }
    }
  } else if (typ === "flur") {
    const hw = hauptWand(raum, 1.2);
    if (hw) {
      const W = anWandFn(r, hw.e, y0, etage);
      out.push(W(hw.u, 0.2, 0, [1.1, 0.45, 0.38], "braun", "holz_hell")); // Bank
      out.push(W(hw.u, 0.02, 1.55, [1.1, 0.05, 0.04], "chrom", "metall_schwarz")); // Hakenleiste
      out.push(W(hw.u, 0.18, 1.62, [1.1, 0.03, 0.3], "braun", "holz_hell")); // Hutablage
      out.push(W(hw.u - 0.3, 0.1, 0.9, [0.4, 0.7, 0.12], "grau", "stoff_blau"), W(hw.u + 0.2, 0.1, 1.0, [0.35, 0.6, 0.12], "grau", "stoff")); // Jacken
    }
    const lang = lx >= lz;
    out.push(quader([(x0 + x1) / 2, y0 + 0.026, (z0 + z1) / 2], lang ? [Math.max(0.5, lx - 1.6), 0.012, Math.min(0.8, lz - 0.6)] : [Math.min(0.8, lx - 0.6), 0.012, Math.max(0.5, lz - 1.6)], "grau", "teppich", "moebel", etage, { detail: true }));
  } else if (typ === "abstell" || typ === "garderobe" || typ === "keller") {
    const hw = hauptWand(raum, 1.0) || null;
    if (hw) {
      const W = anWandFn(r, hw.e, y0, etage);
      const ql = hw.e[0] === "x" ? lz : lx;
      const L = Math.min(2.2, ql - 0.4);
      if (typ === "garderobe") out.push(...schrank(W, hw.u, 0, L, 2.2, 0.5));
      else {
        out.push(...regal(W, hw.u, 0.22, L, 1.9, 0.42));
        out.push(W(hw.u - L * 0.25, 0.25, 0.0, [0.5, 0.35, 0.38], "braun", "karton"), W(hw.u + L * 0.2, 0.25, 0.4, [0.4, 0.3, 0.36], "braun", "karton"));
      }
    }
  }
  return out;
}

// Küche und Bad: an der Wand mit den Anschlüssen (kommt aus haus.js), detailliert.
export function sanitaerTeil(raum, e, o, y0, etage, anWand) {
  const R = raum.r;
  const W = anWandFn(R, e, y0, etage);
  const out = [];
  switch (o.was) {
    case "zeile": {
      const L = o.breite;
      out.push(W(o.t, 0.3, 0, [L, 0.1, 0.5], "schwarz", "sockel")); // Sockel
      out.push(W(o.t, 0.3, 0.1, [L, 0.78, 0.58], "weiss", "lack")); // Unterschränke
      const n = Math.max(2, Math.round(L / 0.6));
      for (let k = 1; k < n; k++) out.push(W(o.t - L / 2 + (L * k) / n, 0.595, 0.12, [0.006, 0.74, 0.006], "grau", "fuge"));
      out.push(W(o.t, 0.31, 0.88, [L + 0.02, 0.04, 0.63], "schwarz", "arbeitsplatte")); // Arbeitsplatte
      out.push(W(o.t, 0.012, 0.92, [L, 0.6, 0.02], "weiss", "fliesen_wand")); // Nischenrückwand
      out.push(W(o.t, 0.19, 1.52, [L, 0.7, 0.36], "weiss", "lack")); // Hängeschränke
      for (let k = 1; k < n; k++) out.push(W(o.t - L / 2 + (L * k) / n, 0.375, 1.54, [0.006, 0.66, 0.006], "grau", "fuge"));
      // Kochfeld + Backofen + Dunstabzug
      const uK = o.t + (L > 2 ? L * 0.22 : 0);
      out.push(W(uK, 0.32, 0.92, [0.6, 0.01, 0.5], "schwarz", "glaskeramik"));
      out.push(W(uK, 0.6, 0.2, [0.58, 0.56, 0.01], "schwarz", "glaskeramik"));
      out.push(W(uK, 0.25, 1.5, [0.6, 0.06, 0.45], "chrom", "edelstahl"));
      break;
    }
    case "spuele": {
      out.push(W(o.t, 0.3, 0.905, [0.6, 0.02, 0.45], "chrom", "edelstahl"));
      out.push(W(o.t, 0.08, 0.92, [0.03, 0.28, 0.03], "chrom", "chrom"), W(o.t, 0.15, 1.18, [0.03, 0.03, 0.17], "chrom", "chrom")); // Armatur
      break;
    }
    case "kuehl": out.push(W(o.t, 0.32, 0, [0.6, 1.9, 0.64], "weiss", "lack"), W(o.t - 0.22, 0.645, 0.9, [0.02, 0.5, 0.02], "chrom", "chrom")); break;
    case "wc":
      out.push(W(o.t, 0.07, 0.15, [0.5, 1.05, 0.14], "weiss", "keramik")); // Vorwand
      out.push(W(o.t, 0.34, 0.32, [0.36, 0.1, 0.52], "weiss", "keramik")); // Schüssel (Wand-WC)
      out.push(W(o.t, 0.34, 0.42, [0.37, 0.025, 0.5], "weiss", "lack")); // Deckel
      out.push(W(o.t, 0.145, 1.0, [0.22, 0.14, 0.01], "weiss", "chrom")); // Drückerplatte
      break;
    case "wt":
      out.push(W(o.t, 0.24, 0.45, [0.7, 0.36, 0.46], "braun", "holz_hell")); // Unterschrank
      out.push(W(o.t, 0.25, 0.81, [0.62, 0.1, 0.44], "weiss", "keramik")); // Becken
      out.push(W(o.t, 0.08, 0.91, [0.03, 0.2, 0.03], "chrom", "chrom"));
      out.push(W(o.t, 0.012, 1.15, [0.7, 0.75, 0.02], "glas", "spiegel")); // Spiegel
      out.push(W(o.t, 0.04, 1.95, [0.6, 0.04, 0.06], "weiss", "licht")); // Spiegelleuchte
      break;
    case "wanne":
      out.push(W(o.t, 0.39, 0, [1.7, 0.57, 0.76], "weiss", "keramik"));
      out.push(W(o.t, 0.39, 0.5, [1.56, 0.05, 0.62], "blau", "wasser"));
      out.push(W(o.t + 0.7, 0.06, 0.7, [0.04, 0.04, 0.16], "chrom", "chrom"));
      break;
    case "dusche":
      out.push(W(o.t, 0.47, 0, [0.9, 0.04, 0.9], "weiss", "keramik")); // Duschwanne bodengleich
      out.push(W(o.t, 0.92, 0, [0.9, 2.0, 0.01], "glas", "fensterglas")); // Glaswand
      out.push(W(o.t, 0.06, 1.0, [0.03, 1.2, 0.03], "chrom", "chrom"), W(o.t, 0.2, 2.1, [0.25, 0.02, 0.25], "chrom", "chrom", "zyl")); // Stange + Kopfbrause
      break;
    default: break;
  }
  // Fliesenspiegel an der Installationswand (Bad/WC)
  if ((raum.typ === "bad" || raum.typ === "wc") && (o.was === "wc" || o.was === "wt")) {
    out.push(W(o.t, 0.006, 0, [o.was === "wc" ? 0.9 : 1.0, 1.2, 0.012], "weiss", "fliesen_wand"));
  }
  return out;
}

// Lampe je Raum (Pendel über dem Esstisch/Küche, sonst Deckenleuchte) + Decke (nur im Rundgang)
function deckeUndLicht(raum, y0, hoehe, etage) {
  const [x0, z0, x1, z1] = raum.r, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const out = [quader([cx, y0 + hoehe - 0.01, cz], [x1 - x0, 0.02, z1 - z0], "weiss", "decke", "raeume", etage, { nurInnen: true, detail: true })];
  const pendel = raum.typ === "essen" || (raum.typ === "kueche" && Math.min(x1 - x0, z1 - z0) > 2.6);
  if (pendel) {
    out.push(zylinder([cx, y0 + hoehe - 0.4, cz], 0.006, 0.8, "schwarz", "metall_schwarz", "raeume", etage, { detail: true }));
    out.push(zylinder([cx, y0 + hoehe - 0.88, cz], 0.22, 0.2, "schwarz", "metall_schwarz", "raeume", etage, { detail: true, radius2: 0.05 }));
    out.push(kugel([cx, y0 + hoehe - 0.97, cz], 0.07, "gelb", "licht", "raeume", etage, { detail: true }));
  } else {
    out.push(zylinder([cx, y0 + hoehe - 0.04, cz], raum.typ === "flur" ? 0.12 : 0.2, 0.05, "gelb", "licht", "raeume", etage, { detail: true }));
  }
  return out;
}

// ---------- Ganze Etage ----------
// raeume: [{ name, typ, r:[x0,z0,x1,z1], whg }] in Weltkoordinaten. Liefert alle Teile der Etage
// (Wände mit Öffnungen, Fenster, Türen, Böden, Decken, Lampen, Möbel). Möbel brauchen die Türen,
// darum hier alles in einem Durchgang. Sanitär (Küche/Bad) macht haus.js über sanitaerTeil().
export function etageInnen({ raeume, B, T, y0, etage, hoehe, AW, IW, eg, efh, ohneKern, keller = false, plan = null }) {
  const out = [];
  // v16.9.0 – Kevin: „verfeinern und präziser“. plan sammelt für den Architekten-Grundriss die echten
  // Wandstücke (mit Lücken für Türen/Fenster), Fenster und Türen samt Aufschlag – in Weltkoordinaten (x, z).
  const P = plan || { waende: [], fenster: [], tueren: [] };
  const wandPlan = (teile, art) => {
    for (const t of teile) {
      if (t.groesse[1] < hoehe - 0.02) continue; // nur raumhohe Stücke (Brüstungen/Stürze zählen nicht)
      const [x, , z] = t.pos, [w, , d] = t.groesse;
      P.waende.push({ r: [x - w / 2, z - d / 2, x + w / 2, z + d / 2].map(r1), art });
    }
    return teile;
  };
  const aussen = { z0: (r) => Math.abs(r[1] + T / 2) < EPS, z1: (r) => Math.abs(r[3] - T / 2) < EPS, x0: (r) => Math.abs(r[0] + B / 2) < EPS, x1: (r) => Math.abs(r[2] - B / 2) < EPS };
  for (const raum of raeume) { raum.tueren = []; raum.fenster = []; }

  // 1) Außenöffnungen: Fenster je Raum, Haus-/Treppenhaustür im EG
  const oeffAussen = { z0: [], z1: [], x0: [], x1: [] };
  const tuerRaum = (() => {
    if (!eg || keller) return null;
    if (!ohneKern) return null; // MFH: Eingang über das Treppenhaus
    const kand = ["flur", "garderobe", "wohnen"].map((t) => raeume.find((r) => r.typ === t && Object.values(aussen).some((f) => f(r.r)))).filter(Boolean);
    return kand[0] || null;
  })();
  for (const raum of raeume) {
    const r = raum.r;
    for (const s of ["z0", "z1", "x0", "x1"]) {
      if (!aussen[s](r)) continue;
      const [a, b] = s[0] === "z" ? [r[0], r[2]] : [r[1], r[3]];
      const L = b - a, m = (a + b) / 2;
      let o = null;
      if (raum === tuerRaum && !raum.haustuer) {
        raum.haustuer = true;
        const w = 1.1, t0 = Math.max(a + 0.4, Math.min(b - 0.4 - w, m - w / 2));
        o = { t0, t1: t0 + w, u0: 0, u1: 2.2, art: "haustuer" };
      } else if (raum.typ === "treppenhaus") {
        if (s !== "z0") continue;
        o = eg ? { t0: m - 0.7, t1: m + 0.7, u0: 0, u1: 2.2, art: "haustuer" } : { t0: m - 0.8, t1: m + 0.8, u0: 0.5, u1: 2.6, art: "fenster" };
      } else if (keller || raum.typ === "technik") {
        o = { t0: m - 0.5, t1: m + 0.5, u0: 2.05, u1: 2.5, art: "fenster", sprossen: false };
      } else if (["abstell", "garderobe"].includes(raum.typ)) {
        continue;
      } else if (raum.typ === "flur") {
        if (L < 1.6) continue;
        o = { t0: m - 0.45, t1: m + 0.45, u0: 1.0, u1: 2.3, art: "fenster", sprossen: false };
      } else if (raum.typ === "bad" || raum.typ === "wc") {
        const w = Math.min(1.0, L * 0.5);
        o = { t0: m - w / 2, t1: m + w / 2, u0: 1.35, u1: 2.3, art: "fenster", sprossen: false };
      } else if (raum.typ === "kueche") {
        const w = Math.min(1.6, L * 0.5);
        o = { t0: m - w / 2, t1: m + w / 2, u0: 1.05, u1: 2.3, art: "fenster" };
      } else if (raum.typ === "wohnen" || raum.typ === "essen") {
        const w = Math.min(raum.typ === "wohnen" ? 3.6 : 2.4, L * 0.62);
        o = { t0: m - w / 2, t1: m + w / 2, u0: 0.05, u1: 2.35, art: "fenster" }; // bodentief
      } else {
        const w = Math.min(1.8, L * 0.55);
        o = { t0: m - w / 2, t1: m + w / 2, u0: 0.85, u1: 2.3, art: "fenster" };
      }
      if (!o || o.t1 - o.t0 < 0.4) continue;
      raum.fenster.push(s);
      oeffAussen[s].push(o);
    }
  }
  const yM = y0;
  const wandAussen = (s) => {
    const achse = s[0] === "z" ? "x" : "z";
    const c = s === "z0" ? -T / 2 + AW / 2 : s === "z1" ? T / 2 - AW / 2 : s === "x0" ? -B / 2 + AW / 2 : B / 2 - AW / 2;
    const [a, b] = achse === "x" ? [-B / 2, B / 2] : [-T / 2 + AW, T / 2 - AW];
    out.push(...wandPlan(wandStuecke({ achse, c, a, b, dicke: AW, y0: yM, hoehe, oeff: oeffAussen[s], farbe: "cyan", mat: "fassade", ebene: "struktur", etage }), "aussen"));
    const innen = s === "z0" || s === "x0" ? 1 : -1;
    for (const o of oeffAussen[s]) {
      if (o.art === "haustuer") P.tueren.push({ achse, c: r1(c), t0: r1(o.t0), t1: r1(o.t1), dicke: AW, auf: innen, art: "haustuer" });
      else P.fenster.push({ achse, c: r1(c), t0: r1(o.t0), t1: r1(o.t1), dicke: AW, bruestung: r1(o.u0), hoehe: r1(o.u1 - o.u0) });
      if (o.art === "haustuer") out.push(...tuerTeile({ achse, c, t0: o.t0, t1: o.t1, y0, dicke: AW, auf: innen, etage, art: "haustuer" }));
      else out.push(...fensterTeile({ achse, c, t0: o.t0, t1: o.t1, u0: o.u0, u1: o.u1, y0, dicke: AW, innen, etage, sprossen: o.sprossen !== false }));
    }
  };
  ["z0", "z1", "x0", "x1"].forEach(wandAussen);

  // 2) Innenwände mit Türen
  const paare = [];
  for (const A of raeume) {
    const [ax0, az0, ax1, az1] = A.r;
    for (const N of raeume) {
      if (N === A) continue;
      const [nx0, nz0, nx1, nz1] = N.r;
      if (Math.abs(nx0 - ax1) < EPS) { const o0 = Math.max(az0, nz0), o1 = Math.min(az1, nz1); if (o1 - o0 > 0.05) paare.push({ A, N, achse: "z", c: ax1, o0, o1 }); }
      if (Math.abs(nz0 - az1) < EPS) { const o0 = Math.max(ax0, nx0), o1 = Math.min(ax1, nx1); if (o1 - o0 > 0.05) paare.push({ A, N, achse: "x", c: az1, o0, o1 }); }
    }
  }
  const gleicheWhg = (p, q) => (p.whg ?? "x") === (q.whg ?? "x");
  const istFlur = (r) => r.typ === "flur";
  const offen = new Set(["wohnen", "essen", "kueche"]);
  const tueren = []; // { paar, art, w }
  const hatTuer = new Set();
  const setze = (p, art, w) => {
    if (p.o1 - p.o0 < w + 0.25) { if (p.o1 - p.o0 < 0.75) return false; w = p.o1 - p.o0 - 0.2; }
    tueren.push({ p, art, w }); hatTuer.add(p.A); hatTuer.add(p.N); return true;
  };
  for (const p of paare) {
    const { A, N } = p;
    const typen = [A.typ, N.typ];
    if (typen.includes("treppenhaus")) {
      const anderer = A.typ === "treppenhaus" ? N : A;
      if (istFlur(anderer) || (keller && anderer.typ !== "treppenhaus")) setze(p, keller ? "tuer" : "wohnungstuer", 1.0);
      continue;
    }
    if (!gleicheWhg(A, N)) continue;
    if (istFlur(A) || istFlur(N)) setze(p, istFlur(A) && istFlur(N) ? "durchgang" : "tuer", istFlur(A) && istFlur(N) ? 1.2 : (typen.includes("bad") || typen.includes("wc") ? 0.8 : 0.9));
    else if (offen.has(A.typ) && offen.has(N.typ)) setze(p, "durchgang", 1.4);
    else if (keller) setze(p, "tuer", 0.9);
  }
  // Räume ohne Tür (z. B. kleine Wohnung ohne Flur): Tür zum größten Nachbarn derselben Wohnung
  for (const raum of raeume) {
    if (hatTuer.has(raum) || raum.typ === "treppenhaus") continue;
    // v16.9.0: Abstellraum ohne Flur geht bevorzugt von der Küche ab (Speisekammer), nie vom Bad/WC.
    const nachbar = (p) => (p.A === raum ? p.N : p.A);
    const wert = (p) => (p.o1 - p.o0) + (raum.typ === "abstell" && nachbar(p).typ === "kueche" ? 5 : 0) - (["bad", "wc"].includes(nachbar(p).typ) ? 5 : 0);
    const kand = paare.filter((p) => (p.A === raum || p.N === raum) && gleicheWhg(p.A, p.N) && p.A.typ !== "treppenhaus" && p.N.typ !== "treppenhaus").sort((p, q) => wert(q) - wert(p));
    if (kand[0]) setze(kand[0], "tuer", ["bad", "wc"].includes(raum.typ) ? 0.8 : 0.9);
  }
  // MFH: jede Wohnung braucht eine Wohnungstür
  if (!ohneKern && !keller) {
    const whgs = [...new Set(raeume.filter((r) => r.typ !== "treppenhaus").map((r) => r.whg))];
    for (const w of whgs) {
      if (tueren.some((t) => t.art === "wohnungstuer" && (t.p.A.whg === w || t.p.N.whg === w))) continue;
      const kand = paare.filter((p) => [p.A.typ, p.N.typ].includes("treppenhaus") && (p.A.whg === w || p.N.whg === w)).sort((p, q) => (q.o1 - q.o0) - (p.o1 - p.o0));
      if (kand[0]) setze(kand[0], "wohnungstuer", 1.0);
    }
  }
  // Tür-Position: nahe einer Ecke (wie in echten Wohnungen), Aufschlag in den Raum, der kein Flur ist
  const oeffInnen = new Map(); // Wand-Schlüssel → Öffnungen
  for (const t of tueren) {
    const { p, w } = t;
    const t0 = p.o1 - p.o0 > w + 1.2 ? p.o0 + 0.25 : (p.o0 + p.o1) / 2 - w / 2;
    t.t0 = t0; t.t1 = t0 + w;
    const key = `${p.A.r.join(",")}|${p.achse}`;
    if (!oeffInnen.has(key)) oeffInnen.set(key, []);
    oeffInnen.get(key).push({ t0: t.t0, t1: t.t1, u0: 0, u1: t.art === "durchgang" ? 2.25 : 2.14 });
    // Für die Möbel: Tür an welcher Seite der beiden Räume
    p.A.tueren.push({ e: p.achse === "z" ? "x1" : "z1", t0: t.t0 - 0.1, t1: t.t1 + 0.9 });
    p.N.tueren.push({ e: p.achse === "z" ? "x0" : "z0", t0: t.t0 - 0.1, t1: t.t1 + 0.9 });
    const auf = istFlur(p.A) || p.A.typ === "treppenhaus" ? 1 : -1; // in den Raum hinein, nicht in den Flur
    P.tueren.push({ achse: p.achse, c: r1(p.c), t0: r1(t.t0), t1: r1(t.t1), dicke: IW, auf: t.art === "wohnungstuer" ? (p.A.typ === "treppenhaus" ? 1 : -1) : auf, art: t.art });
    if (t.art !== "durchgang") {
      out.push(...tuerTeile({ achse: p.achse, c: p.c, t0: t.t0, t1: t.t1, y0, dicke: IW, auf, etage, art: t.art }));
      // Lichtschalter neben der Tür (Griffseite, 1,05 m) im Raum, in den die Tür aufgeht
      const sv = auf * (IW / 2 + 0.012), su = Math.min(t.t1 + 0.14, p.o1 - 0.06);
      out.push(p.achse === "x"
        ? quader([su, y0 + 1.05, p.c + sv], [0.08, 0.08, 0.012], "weiss", "lack", "raeume", etage, { detail: true })
        : quader([p.c + sv, y0 + 1.05, su], [0.012, 0.08, 0.08], "weiss", "lack", "raeume", etage, { detail: true }));
    }
  }
  // Innenwände wie bisher je Raum (rechte und hintere Kante), jetzt mit Öffnungen
  for (const raum of raeume) {
    const [x0, z0, x1, z1] = raum.r;
    if (Math.abs(x1 - B / 2) > EPS) out.push(...wandPlan(wandStuecke({ achse: "z", c: x1, a: Math.max(z0, -T / 2 + AW), b: Math.min(z1, T / 2 - AW), dicke: IW, y0, hoehe, oeff: oeffInnen.get(`${raum.r.join(",")}|z`) || [], farbe: "cyan", mat: "putz", ebene: "struktur", etage }), "innen"));
    if (Math.abs(z1 - T / 2) > EPS) out.push(...wandPlan(wandStuecke({ achse: "x", c: z1, a: Math.max(x0, -B / 2 + AW), b: Math.min(x1, B / 2 - AW), dicke: IW, y0, hoehe, oeff: oeffInnen.get(`${raum.r.join(",")}|x`) || [], farbe: "cyan", mat: "putz", ebene: "struktur", etage }), "innen"));
  }

  // 3) Böden, Decken, Lampen, Möbel
  for (const raum of raeume) {
    const [x0, z0, x1, z1] = raum.r;
    const nassRaum = ["bad", "wc", "kueche"].includes(raum.typ);
    out.push(quader([(x0 + x1) / 2, y0 + 0.01, (z0 + z1) / 2], [x1 - x0 - 0.02, 0.02, z1 - z0 - 0.02], nassRaum ? "glas" : raum.typ === "technik" ? "orange" : raum.typ === "treppenhaus" ? "grau" : "weiss", bodenMat(raum.typ), "raeume", etage));
    out.push(...deckeUndLicht(raum, y0, hoehe, etage));
    out.push(...moebelRaum(raum, y0, etage));
  }
  return out;
}
