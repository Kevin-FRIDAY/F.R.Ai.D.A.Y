// F.R.Ai.D.A.Y Bauteil im Detail (v17.5.0)
// Kevin (2026-12-29): „Zeig mal, wie so ein Brückenteil aufgebaut wird“ – und: „achte darauf, dass alles schön detailliert ist.
// Nicht, dass ihr einfach da 2 Klötze hinstellt und sagt fertig.“
//
// Aus einem Bauschritt des letzten Baus auf der Karte (geobau.js) wird EIN Bauteil ausgesucht (ein Pfeiler mit seiner Gründung,
// ein Abschnitt des Überbaus, ein Seil, ein Stahlträger …) und daraus eine echte Bauabfolge gerechnet:
//   Beton:  Bohrpfähle (bohren, Bewehrungskorb, Kontraktorbeton) → Pfahlkopfplatte (Bewehrung oben/unten, Beton)
//           → Bewehrungskorb des Bauteils (Längsstäbe + Bügel) → Kletterschalung mit Arbeitsbühne → Betonieren in Takten
//           → Ausschalen → Pfeilerkopf, Lager
//   Stahl:  Untergurt, Stege, Obergurt, Schweißnähte, Quersteifen, Schraubenstoß, Korrosionsschutz
//   Seil:   Litzen einziehen, PE-Mantel, Ankerkopf, Spannen
//   Fahrbahn: Platte bewehren und betonieren, Abdichtung, Schutzschicht, Deckschicht, Markierung, Kappen, Geländer
// Zahlen: Maße aus dem Plan, Bewehrung über übliche Bewehrungsgrade, Gewichte über Dichten. Der Rechenweg steht in den Karten.
// Das Dashboard (dashboard/bauteil.js) baut es in einem eigenen 3D-Fenster Schritt für Schritt auf und liest jeden Schritt vor.
const r2 = (v) => Math.round(v * 100) / 100;
const de = (n, d = 0) => Number(n).toLocaleString("de-DE", { minimumFractionDigits: d, maximumFractionDigits: d });
const norm = (s) => String(s || "").toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss");

const ROH_BETON = 2.5; // t/m³ Stahlbeton
const ROH_STAHL = 7.85; // t/m³
// übliche Bewehrungsgrade (kg Betonstahl je m³ Beton)
const BEWEHRUNG = { pfeiler: 150, pfahl: 100, platte: 120, ueberbau: 180, wand: 110, sonst: 120 };

const istBeton = (p) => /^beton/.test(p.mat || "") || (!p.mat && p.farbe === "grau" && p.form !== "rohr");
const istStahl = (p) => /^(stahl|edelstahl|alu|metall)/.test(p.mat || "");
const istSeil = (p) => p.mat === "seil" || p.form === "rohr";
const istBelag = (p) => /^(asphalt|markierung)/.test(p.mat || "");

/** Ausmaße eines Teils (lokal: x = Achse, y = oben, z = quer) */
export function kasten(p) {
  const [x, y, z] = p.pos || [0, 0, 0];
  if (p.form === "box") { const [a, b, c] = p.groesse || [1, 1, 1]; return { lo: [x - a / 2, y - b / 2, z - c / 2], hi: [x + a / 2, y + b / 2, z + c / 2] }; }
  if (p.form === "zylinder") {
    const r = Math.max(p.radius || 0.3, p.radius2 || 0), h = p.hoehe || 1;
    const e = p.achse === "x" ? [h / 2, r, r] : p.achse === "z" ? [r, r, h / 2] : [r, h / 2, r];
    return { lo: [x - e[0], y - e[1], z - e[2]], hi: [x + e[0], y + e[1], z + e[2]] };
  }
  if (p.form === "kugel") { const r = p.radius || 0.5; return { lo: [x - r, y - r, z - r], hi: [x + r, y + r, z + r] }; }
  if (p.form === "rohr" && p.punkte?.length) {
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const q of p.punkte) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], q[i]); hi[i] = Math.max(hi[i], q[i]); }
    return { lo, hi };
  }
  return { lo: [x - 0.5, y - 0.5, z - 0.5], hi: [x + 0.5, y + 0.5, z + 0.5] };
}
const volumen = (p) => {
  if (p.form === "box") { const g = p.groesse || [1, 1, 1]; return g[0] * g[1] * g[2]; }
  if (p.form === "zylinder") { const r = p.radius || 0.3, r2_ = Number.isFinite(p.radius2) ? p.radius2 : r; return (Math.PI * (p.hoehe || 1) * (r * r + r * r2_ + r2_ * r2_)) / 3; }
  if (p.form === "rohr" && p.punkte?.length > 1) { let L = 0; for (let i = 1; i < p.punkte.length; i++) L += Math.hypot(...p.punkte[i].map((v, k) => v - p.punkte[i - 1][k])); return L * Math.PI * ((p.dicke || 0.1) / 2) ** 2; }
  return 0.5;
};

/** Ein Bauteil aus dem Schritt wählen: das größte (passend zum Wort), dazu alles, was direkt dazugehört (Gründung, Kopf, Lager). */
export function waehle(schritt, wort = null) {
  const alle = (schritt?.teile || []).filter((p) => p && !p.umgebung && Array.isArray(p.pos));
  const oben = alle.filter((p) => !p.unterirdisch);
  if (!oben.length) return null;
  const r = wort ? new RegExp(wort) : null;
  const kand = (r && oben.filter((p) => r.test(norm(p.name)))) || [];
  const pool = kand.length ? kand : oben;
  const haupt = pool.slice().sort((a, b) => volumen(b) - volumen(a))[0];
  const hk = kasten(haupt);
  const lang = hk.hi[0] - hk.lo[0];
  // Lange Teile (Überbau, Fahrbahn, Seil): ein Abschnitt von 20 m
  const fenster = lang > 30 ? (() => { const m = (hk.lo[0] + hk.hi[0]) / 2; return [m - 10, m + 10]; })() : [hk.lo[0] - 2.5, hk.hi[0] + 2.5];
  const zSeite = (hk.lo[2] + hk.hi[2]) / 2;
  const unten = hk.lo[1];
  let gruppe = alle.filter((p) => {
    if (lang > 30 && p !== haupt && kasten(p).hi[1] < unten - 0.3) return false; // beim Überbau-Abschnitt keine Pfeiler darunter
    if (p === haupt) return true;
    if (istSeil(p) && !istSeil(haupt)) return false;
    const k = kasten(p);
    if (k.hi[0] < fenster[0] || k.lo[0] > fenster[1]) return false;
    if (lang <= 30 && (k.hi[0] - k.lo[0]) > 30) return false; // Überbau gehört nicht zum Pfeiler
    // Doppelpfeiler: nur die eigene Seite (z) – außer Teile, die über die ganze Breite gehen
    if (Math.abs(zSeite) > 1 && (k.hi[2] - k.lo[2]) < Math.abs(zSeite) && Math.sign((k.lo[2] + k.hi[2]) / 2 || zSeite) !== Math.sign(zSeite)) return false;
    return true;
  });
  // lange Teile auf den Abschnitt zuschneiden
  const schneide = (p) => {
    const k = kasten(p);
    if (lang <= 30 || (k.lo[0] >= fenster[0] && k.hi[0] <= fenster[1])) return p;
    const lo = Math.max(k.lo[0], fenster[0]), hi = Math.min(k.hi[0], fenster[1]);
    if (p.form === "box") return { ...p, pos: [(lo + hi) / 2, p.pos[1], p.pos[2]], groesse: [hi - lo, p.groesse[1], p.groesse[2]] };
    if (p.form === "zylinder" && p.achse === "x") return { ...p, pos: [(lo + hi) / 2, p.pos[1], p.pos[2]], hoehe: hi - lo };
    return p;
  };
  const hauptNeu = schneide(haupt);
  gruppe = gruppe.map((p) => (p === haupt ? hauptNeu : schneide(p)));
  return { haupt: hauptNeu, gruppe, fenster, lang: lang > 30 };
}

// ------------------------------------------------------------------ Baukasten für das Dashboard
// Jedes Stück: { form: "box"|"zyl", pos, groesse | radius+hoehe+achse, mat, phase, t0, dauer, anim, weg?, wird?, inst? }
function Bau() {
  const stuecke = [], schilder = [], phasen = [];
  const api = {
    stuecke, schilder, phasen,
    phase(art, titel, satz, karte, extra = {}) { phasen.push({ art, titel, satz, karte, ...extra }); return phasen.length - 1; },
    box(pos, groesse, mat, ph, t0 = 0, dauer = 0.8, anim = "ein", extra = {}) {
      stuecke.push({ form: "box", pos: pos.map(r2), groesse: groesse.map((v) => r2(Math.max(0.01, v))), mat, phase: ph, t0: r2(t0), dauer: r2(dauer), anim, ...extra });
    },
    zyl(pos, radius, hoehe, achse, mat, ph, t0 = 0, dauer = 0.8, anim = "ein", extra = {}) {
      stuecke.push({ form: "zyl", pos: pos.map(r2), radius: r2(Math.max(0.005, radius)), hoehe: r2(Math.max(0.01, hoehe)), achse, mat, phase: ph, t0: r2(t0), dauer: r2(dauer), anim, ...extra });
    },
    schild(text, pos, ph, bis = null) { schilder.push({ text, pos: pos.map(r2), phase: ph, bis }); },
  };
  return api;
}
const zeile = (label, wert) => ({ label, wert });

// Bewehrungskorb um einen Quader (außen, Betondeckung c), optional zweiter Korb innen (Hohlquerschnitt)
function korb(B, { x, z, y0, H, a, b, c = 0.06, ph, t0 = 0, dauer = 4, hohl = null, gekappt = 48 }) {
  const ringe = (aa, bb) => {
    const pts = [];
    const n = Math.max(8, Math.min(gekappt, Math.round((2 * (aa + bb)) / 0.6)));
    for (let i = 0; i < n; i++) {
      const s = (i / n) * 2 * (aa + bb);
      let px, pz;
      if (s < aa) { px = -aa / 2 + s; pz = -bb / 2; } else if (s < aa + bb) { px = aa / 2; pz = -bb / 2 + (s - aa); } else if (s < 2 * aa + bb) { px = aa / 2 - (s - aa - bb); pz = bb / 2; } else { px = -aa / 2; pz = bb / 2 - (s - 2 * aa - bb); }
      pts.push([px, pz]);
    }
    return pts;
  };
  const lagen = [[a - 2 * c, b - 2 * c]];
  if (hohl) lagen.push([a - 2 * hohl + 2 * c, b - 2 * hohl + 2 * c]);
  // Längsstäbe wachsen von unten nach oben
  let k = 0;
  for (const [aa, bb] of lagen) for (const [px, pz] of ringe(aa, bb)) {
    B.box([x + px, y0 + H / 2, z + pz], [0.05, H, 0.05], "bewehrung", ph, t0 + (k++ % 24) * 0.05, dauer * 0.5, "wachsen", { inst: "laengs" });
  }
  // Bügel: alle paar Meter ein Ring (gezeichnet), real alle 20 cm
  const nBuegel = Math.max(3, Math.min(36, Math.round(H / 1)));
  for (let i = 0; i <= nBuegel; i++) {
    const y = y0 + 0.15 + (i / nBuegel) * (H - 0.3), t = t0 + dauer * 0.45 + (i / nBuegel) * dauer * 0.5;
    for (const [aa, bb] of lagen) {
      B.box([x, y, z - bb / 2], [aa, 0.04, 0.04], "bewehrung", ph, t, 0.2, "ein", { inst: "buegel" });
      B.box([x, y, z + bb / 2], [aa, 0.04, 0.04], "bewehrung", ph, t, 0.2, "ein", { inst: "buegel" });
      B.box([x - aa / 2, y, z], [0.04, 0.04, bb], "bewehrung", ph, t, 0.2, "ein", { inst: "buegel" });
      B.box([x + aa / 2, y, z], [0.04, 0.04, bb], "bewehrung", ph, t, 0.2, "ein", { inst: "buegel" });
    }
  }
}
// Bewehrungsmatte (Platte): Stäbe in beide Richtungen, oben und unten
function matte(B, { x, z, y, a, b, ph, t0 = 0, dauer = 3, lagen = [0], abstand = 0.6 }) {
  const nx = Math.max(4, Math.min(40, Math.round(a / abstand))), nz = Math.max(4, Math.min(40, Math.round(b / abstand)));
  let k = 0;
  for (const dy of lagen) {
    for (let i = 0; i <= nz; i++) B.box([x, y + dy, z - b / 2 + (i / nz) * b], [a, 0.04, 0.04], "bewehrung", ph, t0 + (k++ / (nx + nz + 2)) * dauer * 0.5, 0.3, "lang", { inst: "matte" });
    for (let i = 0; i <= nx; i++) B.box([x - a / 2 + (i / nx) * a, y + dy + 0.04, z], [0.04, 0.04, b], "bewehrung", ph, t0 + dauer * 0.5 + (i / nx) * dauer * 0.45, 0.3, "ein", { inst: "matte" });
  }
}
// Schalung als vier Tafeln mit Rahmen, dazu Arbeitsbühne mit Geländer
function schalung(B, { x, z, y0, h, a, b, ph, t0 = 0, bis, schnell = false, buehne = true }) {
  const d = 0.08, s = 0.12, T = (dt) => t0 + (schnell ? dt * 0.12 : dt), D = (dd) => (schnell ? 0.25 : dd);
  const tafeln = [[[x, y0 + h / 2, z - b / 2 - s], [a + 2 * s + 0.2, h, d]], [[x, y0 + h / 2, z + b / 2 + s], [a + 2 * s + 0.2, h, d]],
    [[x - a / 2 - s, y0 + h / 2, z], [d, h, b + 2 * s]], [[x + a / 2 + s, y0 + h / 2, z], [d, h, b + 2 * s]]];
  tafeln.forEach(([p, g], i) => B.box(p, g, "schalung", ph, T(i * 0.35), D(0.6), "fallen", { ...bis, gruppe: "schalung" }));
  // Gurte (Stahlriegel) außen auf den Tafeln
  for (let k = 1; k <= 3; k++) {
    const y = y0 + (k / 4) * h;
    B.box([x, y, z - b / 2 - s - 0.1], [a + 0.8, 0.14, 0.1], "stahl_grau", ph, T(1.4 + k * 0.1), D(0.3), "ein", { ...bis, gruppe: "schalung" });
    B.box([x, y, z + b / 2 + s + 0.1], [a + 0.8, 0.14, 0.1], "stahl_grau", ph, T(1.4 + k * 0.1), D(0.3), "ein", { ...bis, gruppe: "schalung" });
  }
  if (!buehne) return;
  const yb = y0 + h + 0.05;
  B.box([x, yb, z - b / 2 - 0.9], [a + 2.6, 0.06, 1.4], "holz_hell", ph, T(1.8), D(0.4), "ein", { ...bis, gruppe: "schalung" });
  B.box([x, yb, z + b / 2 + 0.9], [a + 2.6, 0.06, 1.4], "holz_hell", ph, T(1.8), D(0.4), "ein", { ...bis, gruppe: "schalung" });
  for (const sz of [-1, 1]) {
    B.box([x, yb + 1.05, z + sz * (b / 2 + 1.55)], [a + 2.6, 0.05, 0.05], "gelb", ph, T(2), D(0.3), "ein", { ...bis, gruppe: "schalung" });
    B.box([x, yb + 0.55, z + sz * (b / 2 + 1.55)], [a + 2.6, 0.05, 0.05], "gelb", ph, T(2), D(0.3), "ein", { ...bis, gruppe: "schalung" });
    for (let i = 0; i <= 4; i++) B.box([x - (a + 2.6) / 2 + (i / 4) * (a + 2.6), yb + 0.55, z + sz * (b / 2 + 1.55)], [0.05, 1.1, 0.05], "gelb", ph, T(2), D(0.3), "ein", { ...bis, gruppe: "schalung" });
  }
}

// ------------------------------------------------------------------ Abläufe
function betonAblauf(B, sel, schritt, info) {
  const { haupt, gruppe } = sel;
  const hk = kasten(haupt);
  const cx = (hk.lo[0] + hk.hi[0]) / 2, cz = (hk.lo[2] + hk.hi[2]) / 2;
  const name0 = String(haupt.name || "Bauteil").replace(/\s+(West|Ost|links|rechts|\d+)$/i, "");
  const name = sel.lang ? "Überbau-Abschnitt" : name0;
  const g = artikel(name);
  const verschiebe = (p) => [p[0] - cx, p[1] - hk.lo[1], p[2] - cz]; // Boden = Unterkante des Bauteils
  const pfaehle = gruppe.filter((p) => p.unterirdisch && p.form === "zylinder");
  const platten = gruppe.filter((p) => p.unterirdisch && p.form === "box");
  const kopf = gruppe.filter((p) => p !== haupt && !p.unterirdisch && istBeton(p) && kasten(p).lo[1] >= hk.hi[1] - 0.5);
  const lager = gruppe.filter((p) => p !== haupt && !p.unterirdisch && istStahl(p) && /lager/i.test(p.name || ""));
  const ausbau = gruppe.filter((p) => p !== haupt && !p.unterirdisch && !kopf.includes(p) && !lager.includes(p));
  const a = haupt.form === "box" ? haupt.groesse[0] : 2 * (haupt.radius || 0.5);
  const H = hk.hi[1] - hk.lo[1];
  const b = haupt.form === "box" ? haupt.groesse[2] : 2 * (haupt.radius || 0.5);
  const istUeberbau = sel.lang || /hohlkasten|ueberbau|fahrbahnplatte|deck|segment/.test(norm(haupt.name));
  const flach = istUeberbau || H < Math.min(a, b) * 0.6; // Platte / Überbau-Abschnitt
  const kastenQ = istUeberbau && /hohlkasten/.test(norm(haupt.name)) && H > 1.5; // Hohlkasten-Querschnitt
  const hohl = !flach && /hohl/i.test(schritt.sagen || "") && Math.min(a, b) > 3 ? Math.max(0.4, Math.min(0.7, Math.min(a, b) * 0.12)) : null;
  const art = flach ? (istUeberbau ? "ueberbau" : "platte") : /pfeiler|stuetze|pylon|turm|mast/.test(norm(haupt.name)) ? "pfeiler" : "wand";
  const grad = BEWEHRUNG[art] || BEWEHRUNG.sonst;
  const KQ = kastenQ ? { boden: Math.max(0.25, Math.min(0.5, H * 0.08)), steg: Math.max(0.4, Math.min(0.7, b * 0.08)), deckel: Math.max(0.3, Math.min(0.5, H * 0.09)) } : null;
  const vBeton = hohl ? (a * b - (a - 2 * hohl) * (b - 2 * hohl)) * H
    : KQ ? a * (b * KQ.boden + 2 * KQ.steg * (H - KQ.boden - KQ.deckel) + b * KQ.deckel) : a * b * H;
  const klasse = art === "ueberbau" ? "C45/55" : art === "pfeiler" ? "C35/45" : "C30/37";
  let tage = 0;

  // ---- Gründung: Bohrpfähle
  if (pfaehle.length) {
    const p0 = pfaehle[0], d = 2 * (p0.radius || 0.6), L = p0.hoehe || 15;
    const vP = pfaehle.reduce((s, p) => s + volumen(p), 0);
    const ph = B.phase("pfaehle", "Bohrpfähle", `Zuerst die Gründung: ${pfaehle.length} Bohrpfähle, jeder ${de(d, 1)} Meter dick und ${de(L)} Meter lang. Das Bohrgerät bohrt im Schutz einer Verrohrung, dann kommt der Bewehrungskorb rein und der Beton wird von unten nach oben eingefüllt, damit kein Wasser im Pfahl bleibt.`,
      [zeile("Pfähle", `${pfaehle.length} × Ø ${de(d, 1)} m`), zeile("Länge", `${de(L)} m`), zeile("Beton C30/37", `${de(vP)} m³`), zeile("Betonstahl", `${de((vP * BEWEHRUNG.pfahl) / 1000, 1)} t (${BEWEHRUNG.pfahl} kg/m³)`)], { boden: true });
    const proPfahl = Math.min(2.2, 12 / pfaehle.length);
    pfaehle.forEach((p, i) => {
      const [x, y, z] = verschiebe(p.pos), r = p.radius || 0.6, h = p.hoehe || L, t0 = 0.6 + i * proPfahl;
      B.zyl([x, y + h / 2 + 0.6, z], r + 0.05, 1.2, "y", "stahl_grau", ph, t0, 0.3, "ein", { bisPhase: ph + 1, bisT: 0 }); // Verrohrung oben
      for (let k = 0; k < 8; k++) { const w = (k / 8) * Math.PI * 2; B.box([x + Math.cos(w) * (r - 0.08), y, z + Math.sin(w) * (r - 0.08)], [0.04, h, 0.04], "bewehrung", ph, t0 + proPfahl * 0.3, proPfahl * 0.3, "runter", { inst: "pfahlkorb" }); }
      B.zyl([x, y, z], r, h, "y", "beton_frisch", ph, t0 + proPfahl * 0.55, proPfahl * 0.4, "wachsen", { wird: { phase: ph + 2, mat: "beton" } });
    });
    B.schild(`${pfaehle.length} Bohrpfähle · Ø ${de(d, 1)} m · ${de(L)} m tief`, verschiebe([pfaehle[0].pos[0], pfaehle[0].pos[1] - (p0.hoehe || L) / 4, pfaehle[0].pos[2]]), ph, ph + 2);
    tage += pfaehle.length * 1.5;
  }
  // ---- Pfahlkopfplatte
  for (const pk of platten.slice(0, 1)) {
    const [x, y, z] = verschiebe(pk.pos), [pa, ph_, pb] = pk.groesse;
    const v = pa * ph_ * pb;
    const ph = B.phase("platte", "Pfahlkopfplatte", `Auf die Pfähle kommt die Pfahlkopfplatte, ${de(pa, 1)} mal ${de(pb, 1)} Meter und ${de(ph_, 1)} Meter dick. Unten und oben je eine Bewehrungslage, dazwischen die Anschlusseisen für ${g.akk}, dann in einem Guss ${de(v)} Kubikmeter Beton.`,
      [zeile("Maße", `${de(pa, 1)} × ${de(pb, 1)} × ${de(ph_, 1)} m`), zeile("Beton C30/37", `${de(v)} m³ · ${de(v * ROH_BETON)} t`), zeile("Betonstahl", `${de((v * BEWEHRUNG.platte) / 1000, 1)} t (${BEWEHRUNG.platte} kg/m³)`)], { boden: true });
    matte(B, { x, z, y: y - ph_ / 2 + 0.08, a: pa - 0.2, b: pb - 0.2, ph, t0: 0.3, dauer: 3.5, lagen: [0, ph_ - 0.2] });
    // Anschlusseisen ragen nach oben
    korb(B, { x: 0, z: 0, y0: y - ph_ / 2 + 0.1, H: ph_ + 1.6, a, b, ph, t0: 3.6, dauer: 1.6, hohl, gekappt: 32 });
    B.box([x, y, z], [pa, ph_, pb], "beton_frisch", ph, 5.2, 2, "wachsen", { wird: { phase: ph + 1, mat: "beton" } });
    tage += 14;
  }
  // ---- Das Bauteil selbst
  const takt = flach ? H : H > 6 ? Math.max(4, H / 15) : H;
  const nTakt = Math.max(1, Math.round(H / takt));
  const tH = H / nTakt;
  const stahlT = (vBeton * grad) / 1000;
  const umfang = 2 * (a + b) + (hohl ? 2 * (a + b - 4 * hohl) : 0);
  const staebe = Math.round(umfang / 0.15);
  const phK = B.phase("bewehrung", "Bewehrungskorb", flach
    ? `Jetzt die Bewehrung für ${art === "ueberbau" ? "den Überbau-Abschnitt" : "die Platte"}: Stäbe in beiden Richtungen, oben und unten, insgesamt etwa ${de(stahlT, 1)} Tonnen Betonstahl.${art === "ueberbau" ? " Dazu kommen die Hüllrohre für die Spannglieder." : ""}`
    : `Dann der Bewehrungskorb für ${g.akk}: ${de(staebe)} Längsstäbe mit 28 Millimetern${hohl ? ", außen und innen," : ""} und alle 20 Zentimeter ein Bügel. Zusammen etwa ${de(stahlT, 1)} Tonnen Stahl, der Kran hebt ihn in Stücken ein.`,
    [zeile("Längsstäbe", flach ? "Ø 20–25 mm, beidseitig" : `${de(staebe)} × Ø 28 mm`), zeile("Bügel", flach ? "Ø 12 mm, alle 25 cm" : "Ø 16 mm, alle 20 cm"), zeile("Betonstahl", `${de(stahlT, 1)} t (${grad} kg/m³ × ${de(vBeton)} m³)`), zeile("Betondeckung", "5–6 cm")], { kran: !flach && H > 10 });
  if (flach) {
    matte(B, { x: 0, z: 0, y: 0.08, a: a - 0.2, b: b - 0.2, ph: phK, t0: 0.3, dauer: 4.5, lagen: [0, H - 0.2], abstand: 0.7 });
    if (art === "ueberbau") for (let i = -2; i <= 2; i++) B.zyl([0, H * 0.25, i * (b / 6)], 0.06, a - 0.3, "x", "huellrohr", phK, 4.5 + Math.abs(i) * 0.2, 0.6, "lang");
  } else korb(B, { x: 0, z: 0, y0: 0, H, a, b, ph: phK, t0: 0.4, dauer: 6, hohl });
  B.schild(flach ? "Bewehrung oben und unten" : `${de(staebe)} Längsstäbe Ø 28 · Bügel alle 20 cm`, [a / 2 + 0.4, Math.min(H, 8) * 0.6, b / 2 + 0.4], phK, phK + 1);

  const phS = B.phase("schalung", flach ? "Schalung" : "Kletterschalung", flach
    ? `Die Schalung kommt drunter und an die Seiten, Holztafeln mit Stahlgurten.${art === "ueberbau" ? " Beim Taktschieben steht sie fest hinter dem Widerlager, jeder Abschnitt wird dort betoniert und dann vorgeschoben." : ""}`
    : `Um die Bewehrung kommt die Kletterschalung, ${de(tH, 1)} Meter hoch, mit einer Arbeitsbühne und Geländer oben drauf. Mit ihr wird ${g.nom} Stück für Stück nach oben gebaut.`,
    [zeile("Schalung", flach ? "Holztafeln + Stahlgurte" : `Kletterschalung, ${de(tH, 1)} m je Takt`), zeile("Arbeitsbühne", flach ? "–" : "1,4 m breit, Geländer 1,1 m")], {});
  const phB = B.phase("betonieren", "Betonieren", KQ
    ? `Jetzt wird betoniert, wie im Taktkeller hinter dem Widerlager: zuerst die Bodenplatte und die beiden Stege, dann oben die Fahrbahnplatte. Zusammen ${de(vBeton)} Kubikmeter ${klasse}.`
    : nTakt > 1
    ? `Jetzt wird betoniert, in ${nTakt} Takten zu je ${de(tH, 1)} Metern. Nach jedem Takt härtet der Beton ein paar Tage, dann klettert die Schalung einen Takt nach oben. Insgesamt ${de(vBeton)} Kubikmeter ${klasse}.`
    : `Jetzt wird betoniert: ${de(vBeton)} Kubikmeter ${klasse} in einem Guss, mit Rüttlern verdichtet, damit keine Luftlöcher bleiben.`,
    [zeile("Beton", `${de(vBeton)} m³ ${klasse}`), zeile("Takte", nTakt > 1 ? `${nTakt} × ${de(tH, 1)} m` : "1 Guss"), zeile("Gewicht", `${de(vBeton * ROH_BETON)} t (${ROH_BETON} t/m³)`)], {});
  const phA = B.phase("ausschalen", "Ausschalen", `Ausschalen. ${gross(g.nom)} steht: ${flach ? `${de(a, 1)} Meter lang, ${de(b, 1)} breit und ${de(H, 1)} hoch` : `${de(H, 1)} Meter hoch, ${de(a, 1)} mal ${de(b, 1)} Meter`}${hohl ? `, innen hohl mit ${de(hohl * 100)} Zentimeter dicken Wänden` : ""}, zusammen ${de(vBeton * ROH_BETON + stahlT)} Tonnen.`,
    [zeile("Maße", `${de(a, 1)} × ${de(b, 1)} × ${de(H, 1)} m`), ...(hohl ? [zeile("Wanddicke", `${de(hohl * 100)} cm`)] : []), zeile("Gewicht", `${de(vBeton * ROH_BETON + stahlT)} t`)], {});
  // Schalung: erste Lage in der Schalungsphase, dann klettert sie je Takt mit (jede Lage verschwindet, wenn die nächste kommt)
  const proTakt = 9 / nTakt;
  for (let i = 0; i < nTakt; i++) {
    const t0 = i === 0 ? 0.3 : 0.4 + i * proTakt - Math.min(0.35, proTakt * 0.4);
    const naechste = 0.4 + (i + 1) * proTakt - Math.min(0.35, proTakt * 0.4);
    const bis = i === nTakt - 1 ? { bisPhase: phA, bisT: 0 } : { bisPhase: phB, bisT: r2(naechste) };
    schalung(B, { x: 0, z: 0, y0: i * tH, h: tH, a, b, ph: i === 0 ? phS : phB, t0, bis, schnell: i > 0, buehne: !flach });
  }
  for (let i = 0; i < nTakt; i++) {
    const y = i * tH + tH / 2, t0 = 0.4 + i * proTakt;
    if (KQ) {
      // Taktkeller: erst Bodenplatte + Stege, dann die Fahrbahnplatte (zweiter Guss)
      const w = { wird: { phase: phA, mat: "beton" } }, hs = H - KQ.boden - KQ.deckel;
      B.box([0, KQ.boden / 2, 0], [a, KQ.boden, b], "beton_frisch", phB, 0.4, 2.2, "lang", w);
      B.box([0, KQ.boden + hs / 2, -b / 2 + KQ.steg / 2], [a, hs, KQ.steg], "beton_frisch", phB, 2.8, 2.2, "wachsen", w);
      B.box([0, KQ.boden + hs / 2, b / 2 - KQ.steg / 2], [a, hs, KQ.steg], "beton_frisch", phB, 2.8, 2.2, "wachsen", w);
      B.box([0, H - KQ.deckel / 2, 0], [a, KQ.deckel, b], "beton_frisch", phB, 5.6, 2.6, "lang", w);
      break;
    }
    if (hohl) {
      B.box([0, y, -b / 2 + hohl / 2], [a, tH, hohl], "beton_frisch", phB, t0, proTakt * 0.8, "wachsen", { wird: { phase: phA, mat: "beton" } });
      B.box([0, y, b / 2 - hohl / 2], [a, tH, hohl], "beton_frisch", phB, t0, proTakt * 0.8, "wachsen", { wird: { phase: phA, mat: "beton" } });
      B.box([-a / 2 + hohl / 2, y, 0], [hohl, tH, b - 2 * hohl], "beton_frisch", phB, t0, proTakt * 0.8, "wachsen", { wird: { phase: phA, mat: "beton" } });
      B.box([a / 2 - hohl / 2, y, 0], [hohl, tH, b - 2 * hohl], "beton_frisch", phB, t0, proTakt * 0.8, "wachsen", { wird: { phase: phA, mat: "beton" } });
    } else if (haupt.form === "zylinder") B.zyl([0, y, 0], haupt.radius || 0.5, tH, "y", "beton_frisch", phB, t0, proTakt * 0.8, "wachsen", { wird: { phase: phA, mat: "beton" } });
    else B.box([0, y, 0], [a, tH, b], "beton_frisch", phB, t0, proTakt * 0.8, "wachsen", { wird: { phase: phA, mat: "beton" } });
    // Betonierkübel am Kran
    if (!flach) B.zyl([a / 2 - 0.6, (i + 1) * tH + 2.4, 0], 0.55, 1.2, "y", "gelb", phB, t0, proTakt * 0.7, "ein", { bisPhase: phB, bisT: r2(t0 + proTakt * 0.85), radius2: 0.25 });
  }
  if (hohl) B.box([0, H - 0.25, 0], [a - 2 * hohl, 0.5, b - 2 * hohl], "beton_frisch", phB, 0.4 + nTakt * proTakt - 0.4, 0.6, "ein", { wird: { phase: phA, mat: "beton" } }); // Deckel
  if (art === "ueberbau") {
    const phV = B.phase("spannen", "Spannen", `Ist der Beton fest, spannen hydraulische Pressen die Spannglieder, jedes mit rund 3.000 Kilonewton. Erst dadurch trägt der Überbau so weite Felder. Dann wird der Abschnitt mit Pressen ${de(Math.min(a, 25))} Meter nach vorne geschoben und hinten der nächste betoniert.`,
      [zeile("Spannglieder", "5 × 19 Litzen, je ≈ 3.000 kN"), zeile("Verfahren", "Taktschieben, ≈ 1 Abschnitt pro Woche"), zeile("Abschnitt", `${de(a, 1)} m`)], {});
    for (let i = -2; i <= 2; i++) {
      B.zyl([a / 2 + 0.5, H * 0.25, i * (b / 6)], 0.32, 1, "x", "gelb", phV, 0.4 + Math.abs(i) * 0.3, 0.4, "fallen", { bisPhase: phV, bisT: 5 });
      B.zyl([a / 2 + 0.06, H * 0.25, i * (b / 6)], 0.2, 0.12, "x", "stahl_grau", phV, 1.4 + Math.abs(i) * 0.3, 0.3, "ein");
    }
    for (const sz of [-1, 1]) B.box([0, -0.3, sz * b * 0.3], [a + 4, 0.6, 0.8], "stahl_grau", phV, 2.5, 1, "lang"); // Verschubbahn
    B.schild("Pressen spannen die Spannglieder", [a / 2 + 1, H * 0.5, 0], phV, phV + 1);
  }
  B.schild(`${klasse} · ${de(vBeton)} m³`, [a / 2 + 0.5, H * 0.5, -b / 2 - 0.5], phB, phA);
  B.schild(`${de(H, 1)} m`, [-a / 2 - 0.6, H * 0.5, b / 2 + 0.6], phA);
  tage += flach ? 21 : 7 + nTakt * 6;

  // ---- Kopf, Lager, Belag (was zu diesem Teil gehört)
  if (kopf.length) {
    const ph = art === "ueberbau"
      ? B.phase("kopf", "Fahrbahnplatte", `Dann die Fahrbahnplatte mit den Kragarmen links und rechts${kopf.some((p) => /gesims/i.test(p.name)) ? " und den Gesimsen am Rand" : ""}, auch bewehrt und betoniert. Die Kragarme tragen später Kappen, Radweg und Geländer.`,
        kopf.slice(0, 4).map((p) => zeile(p.name, p.form === "box" ? `${p.groesse.map((v) => de(v, 1)).join(" × ")} m` : "")), {})
      : B.phase("kopf", gross(String(kopf[0].name || "Kopf")), `Oben drauf ${kopf.length === 1 ? artikel(kopf[0].name).nom : `${kopf.length} Kopfteile`}, auch bewehrt und betoniert. Er verteilt die Last vom Überbau auf ${g.akk}.`,
      kopf.slice(0, 3).map((p) => zeile(p.name, p.form === "box" ? `${p.groesse.map((v) => de(v, 1)).join(" × ")} m` : "")), {});
    kopf.forEach((p, i) => {
      const [x, y, z] = verschiebe(p.pos);
      if (p.form === "box") {
        const [ka, kh, kb] = p.groesse;
        matte(B, { x, z, y: y - kh / 2 + 0.06, a: ka - 0.15, b: kb - 0.15, ph, t0: i * 1.5, dauer: 1.6, lagen: kh > 0.5 ? [0, kh - 0.14] : [0], abstand: 0.8 });
        B.box([x, y, z], [ka, kh, kb], "beton_frisch", ph, i * 1.5 + 1.7, 1, "wachsen", { wird: { phase: ph + 1, mat: "beton" } });
      } else B.zyl([x, y, z], p.radius || 0.5, p.hoehe || 1, p.achse || "y", "beton", ph, i * 1.5, 1, "wachsen");
    });
    tage += 10;
  }
  if (lager.length) {
    const ph = B.phase("lager", "Lager", `Dann die ${lager.length > 1 ? `${lager.length} Lager` : "Lager"} aus Stahl: unten eine Ankerplatte mit Dübeln, darauf die gleitende Kalotte und eine Oberplatte. Darauf liegt später der Überbau und kann sich bei Hitze und Kälte bewegen.`,
      [zeile("Lager", `${lager.length} × ${lager[0].name}`), zeile("Aufbau", "Ankerplatte · Kalotte · Gleitplatte · Oberplatte")], {});
    lager.slice(0, 4).forEach((p, i) => {
      const [x, y, z] = verschiebe(p.pos), [la, lh, lb] = p.form === "box" ? p.groesse : [1, 0.15, 1], t0 = i * 1.1;
      const yb = y - lh / 2;
      B.box([x, yb + 0.03, z], [la * 1.15, 0.06, lb * 1.15], "stahl_grau", ph, t0, 0.4, "fallen");
      for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B.zyl([x + dx * la * 0.45, yb - 0.15, z + dz * lb * 0.45], 0.025, 0.4, "y", "edelstahl", ph, t0 + 0.2, 0.3, "ein");
      B.zyl([x, yb + 0.06 + lh * 0.25, z], Math.min(la, lb) * 0.38, lh * 0.5, "y", "edelstahl", ph, t0 + 0.4, 0.4, "fallen", { radius2: Math.min(la, lb) * 0.3 });
      B.box([x, yb + lh * 0.75, z], [la * 0.95, 0.02, lb * 0.95], "ptfe", ph, t0 + 0.6, 0.3, "ein");
      B.box([x, yb + lh * 0.9, z], [la, lh * 0.2, lb], "stahl_grau", ph, t0 + 0.75, 0.4, "fallen");
    });
    tage += 3;
  }
  if (ausbau.length) ausbauAblauf(B, ausbau, verschiebe, { a });
  else if (art === "ueberbau" && /fahrbahn/.test(norm(schritt.status))) belagAblauf(B, { a, b, y0: H, name });
  info.tage = tage; info.beton = vBeton; info.stahlT = stahlT; info.H = H; info.a = a; info.b = b; info.titel = name; info.art = art;
}

// Ausbau mit den echten Teilen aus dem Plan (Asphalt, Kappen, Bordstein, Radweg, Markierung, Geländer, Abläufe, Licht)
const AUSBAU = [
  [/asphalt fahrbahn|^asphalt|deckschicht/, "Asphalt"], [/kappe/, "Kappen"], [/bord/, "Bordsteine"], [/radweg(?! linie)|gehweg/, "Radweg"],
  [/ablauf|entwaesser/, "Straßenabläufe"], [/linie|markierung/, "Markierung"], [/gelaender|pfosten|fuellstab|handlauf/, "Geländer"],
  [/licht|leuchte|mast/, "Beleuchtung"], [/schutzplanke|leitplanke/, "Schutzplanken"], [/laerm/, "Lärmschutz"],
];
function ausbauAblauf(B, teile, verschiebe, { a }) {
  const gruppeVon = (p) => { const n = norm(p.name); const i = AUSBAU.findIndex(([r]) => r.test(n)); return i < 0 ? AUSBAU.length : i; };
  const sortiert = teile.slice().sort((x, y) => gruppeVon(x) - gruppeVon(y) || kasten(x).lo[1] - kasten(y).lo[1]);
  const namen = [...new Set(sortiert.map((p) => (AUSBAU[gruppeVon(p)] || [0, null])[1]).filter(Boolean))];
  const asphalt = teile.find((p) => /asphalt/.test(p.mat || "") && p.form === "box");
  const liste = namen.length > 1 ? `${namen.slice(0, -1).join(", ")} und ${namen[namen.length - 1]}` : namen[0] || "die Ausstattung";
  const ph = B.phase("ausbau", "Ausbau", `Jetzt der Ausbau: ${asphalt ? "zuerst die Abdichtung aus Bitumenbahnen gegen Tausalz, dann " : ""}${liste}. ${teile.length} Teile auf diesem Abschnitt, alle in echter Größe.`,
    [...namen.slice(0, 6).map((n) => zeile(n, `${sortiert.filter((p) => (AUSBAU[gruppeVon(p)] || [])[1] === n).length} Teil(e)`)), ...(asphalt ? [zeile("Abdichtung", "Bitumen-Schweißbahn, 1 cm")] : [])], {});
  let t = 0.3;
  if (asphalt) {
    const [x, y, z] = verschiebe(asphalt.pos);
    B.box([x, y - asphalt.groesse[1] / 2 - 0.005, z], [asphalt.groesse[0], 0.01, asphalt.groesse[2]], "abdichtung", ph, t, 1, "lang");
    t += 1.2;
  }
  const dt = Math.max(0.12, Math.min(0.6, 9 / sortiert.length));
  for (const p of sortiert) {
    const [x, y, z] = verschiebe(p.pos), ex = { ...(p.drehung ? { drehung: p.drehung } : {}), ...(p.farbe ? { farbe: p.farbe } : {}) };
    const anim = /asphalt|markierung/.test(p.mat || "") ? "lang" : "fallen";
    if (p.form === "box") B.box([x, y, z], p.groesse, p.mat || "beton", ph, t, 0.5, anim, ex);
    else if (p.form === "zylinder") B.zyl([x, y, z], p.radius || 0.2, p.hoehe || 1, p.achse || "y", p.mat || "stahl_grau", ph, t, 0.5, "fallen", { ...ex, ...(Number.isFinite(p.radius2) ? { radius2: p.radius2 } : {}) });
    t += dt;
  }
  void a;
}

function belagAblauf(B, { a, b, y0 }) {
  const ph = B.phase("belag", "Fahrbahnbelag", "Jetzt der Belag: erst eine Abdichtung aus Bitumenbahnen, damit kein Salzwasser an den Stahl kommt, dann 3,5 Zentimeter Schutzschicht und 4 Zentimeter Deckschicht aus Asphalt. Zum Schluss die Kappen am Rand, das Geländer und die Markierung.",
    [zeile("Abdichtung", "Bitumen-Schweißbahn, 1 cm"), zeile("Schutzschicht", "Gussasphalt, 3,5 cm"), zeile("Deckschicht", "Gussasphalt, 4 cm"), zeile("Kappen", "Stahlbeton, 2 × 1,8 m")], {});
  const yb = y0;
  B.box([0, yb + 0.005, 0], [a, 0.01, b - 3.6], "abdichtung", ph, 0.3, 1.2, "lang");
  B.box([0, yb + 0.03, 0], [a, 0.035, b - 3.6], "asphalt", ph, 1.6, 1.2, "lang");
  B.box([0, yb + 0.07, 0], [a, 0.04, b - 3.6], "asphalt_fein", ph, 3, 1.2, "lang");
  for (const sz of [-1, 1]) {
    B.box([0, yb + 0.2, sz * (b / 2 - 0.9)], [a, 0.4, 1.8], "beton_hell", ph, 4.4, 0.8, "lang");
    for (let i = 0; i <= Math.min(20, Math.round(a / 2)); i++) B.box([-a / 2 + (i / Math.min(20, Math.round(a / 2))) * a, yb + 0.95, sz * (b / 2 - 0.25)], [0.06, 1.1, 0.06], "stahl_grau", ph, 5.4 + i * 0.04, 0.3, "fallen", { inst: "pfosten" });
    B.box([0, yb + 1.5, sz * (b / 2 - 0.25)], [a, 0.08, 0.08], "stahl_grau", ph, 6.4, 0.6, "lang");
  }
  const n = Math.max(2, Math.floor(a / 9));
  for (let i = 0; i < n; i++) B.box([-a / 2 + 3 + i * 9, yb + 0.095, 0], [6, 0.01, 0.15], "markierung", ph, 7 + i * 0.15, 0.3, "ein");
}

function stahlAblauf(B, sel, info) {
  const { haupt } = sel;
  const [L0, h, b] = haupt.form === "box" ? haupt.groesse : [6, 1, 1];
  const L = Math.min(L0, 20);
  const t = Math.max(0.025, Math.min(0.08, Math.min(h, b) * 0.03));
  const name = String(haupt.name || "Stahlträger");
  const ph1 = B.phase("bleche", "Bleche", `${gross(name)} ist ein geschweißter Kasten aus Stahlblechen. Zuerst kommt der Untergurt, ${de(t * 1000)} Millimeter dick, dann die zwei Stege und oben der Obergurt.`,
    [zeile("Querschnitt", `${de(b, 2)} × ${de(h, 2)} m`), zeile("Blechdicke", `${de(t * 1000)} mm`), zeile("Stahl", "S355")], {});
  B.box([0, t / 2, 0], [L, t, b], "stahl_roh", ph1, 0.3, 0.8, "fallen", { wird: { phase: ph1 + 4, mat: haupt.mat || "stahl_grau" } });
  B.box([0, h / 2, -b / 2 + t / 2 + b * 0.05], [L, h - 2 * t, t], "stahl_roh", ph1, 1.4, 0.8, "fallen", { wird: { phase: ph1 + 4, mat: haupt.mat || "stahl_grau" } });
  B.box([0, h / 2, b / 2 - t / 2 - b * 0.05], [L, h - 2 * t, t], "stahl_roh", ph1, 2.4, 0.8, "fallen", { wird: { phase: ph1 + 4, mat: haupt.mat || "stahl_grau" } });
  const ph2 = B.phase("schweissen", "Schweißen", "Die Bleche werden mit Unterpulver-Schweißnähten verbunden, jede Naht wird danach mit Ultraschall geprüft.", [zeile("Nähte", "4 Längsnähte, Kehlnaht a = 8 mm"), zeile("Prüfung", "Ultraschall, 100 %")], {});
  for (const [y, z] of [[t, -b / 2 + b * 0.05 + t], [t, b / 2 - b * 0.05 - t], [h - t, -b / 2 + b * 0.05 + t], [h - t, b / 2 - b * 0.05 - t]].slice(0, 2)) B.box([0, y, z], [L, 0.03, 0.03], "glut", ph2, 0.3 + (z > 0 ? 1.5 : 0), 1.5, "lang", { bisPhase: ph2, bisT: 4.5 });
  const nS = Math.max(2, Math.round(L / 3));
  const ph3 = B.phase("steifen", "Quersteifen", `Innen kommen alle 3 Meter Quersteifen rein, ${nS} Stück auf diesem Abschnitt, damit die Stege nicht ausbeulen. Dann wird der Obergurt aufgelegt und verschweißt.`, [zeile("Quersteifen", `${nS} × alle 3 m`)], {});
  for (let i = 0; i < nS; i++) B.box([-L / 2 + (i + 0.5) * (L / nS), h / 2, 0], [t, h - 2 * t, b * 0.9 - 2 * t], "stahl_roh", ph3, 0.3 + i * 0.25, 0.4, "fallen", { wird: { phase: ph3 + 2, mat: haupt.mat || "stahl_grau" } });
  B.box([0, h - t / 2, 0], [L, t, b], "stahl_roh", ph3, 0.6 + nS * 0.25, 0.8, "fallen", { wird: { phase: ph3 + 2, mat: haupt.mat || "stahl_grau" } });
  const ph4 = B.phase("schrauben", "Schraubenstoß", "An den Enden kommt der Montagestoß: Laschen und hochfeste Schrauben M24, mit Drehmoment vorgespannt. So wird der nächste Abschnitt auf der Baustelle angeschlossen.", [zeile("Schrauben", "M24, 10.9, vorgespannt"), zeile("Laschen", "beidseitig")], {});
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    B.box([sx * (L / 2 - 0.35), h / 2, sz * (b / 2 - b * 0.05 + 0.02)], [0.6, h * 0.8, 0.02], "stahl_roh", ph4, 0.3, 0.4, "fallen", { wird: { phase: ph4 + 1, mat: haupt.mat || "stahl_grau" } });
    const reihen = Math.max(3, Math.min(10, Math.round((h * 0.75) / 0.1)));
    for (let r = 0; r < reihen; r++) for (let c = 0; c < 3; c++) B.zyl([sx * (L / 2 - 0.55 + c * 0.2), h * 0.12 + (r / (reihen - 1)) * h * 0.76, sz * (b / 2 - b * 0.05 + 0.05)], 0.02, 0.06, "z", "edelstahl", ph4, 0.8 + r * 0.06, 0.2, "ein", { inst: "schrauben" });
  }
  const ph5 = B.phase("korrosion", "Korrosionsschutz", "Zum Schluss der Korrosionsschutz: sandstrahlen, Zinkgrund, Zwischenschicht und Deckschicht, zusammen gut 300 Mikrometer. Das hält über 25 Jahre.", [zeile("Beschichtung", "4 Schichten, ≥ 320 µm"), zeile("Gewicht", `${de(((2 * L * b + 2 * L * h) * t + nS * h * b * t) * ROH_STAHL, 1)} t Stahl`)], {});
  void ph5;
  info.titel = name; info.art = "stahl"; info.H = h; info.a = L; info.b = b; info.tage = 20;
}

function seilAblauf(B, sel, info) {
  const p = sel.haupt;
  const d = Math.max(0.06, Math.min(0.4, p.dicke || 0.15));
  const L = 8;
  const name = String(p.name || "Seil");
  // Litzen hexagonal packen
  const rL = d / 2 / 3.6;
  const pos = [[0, 0]];
  for (let ring = 1; ring <= 3; ring++) for (let k = 0; k < 6 * ring; k++) { const w = (k / (6 * ring)) * Math.PI * 2; pos.push([Math.cos(w) * ring * 2 * rL, Math.sin(w) * ring * 2 * rL]); }
  const n = pos.length;
  const ph1 = B.phase("litzen", "Litzen", `${gross(name)} besteht aus ${n} Litzen, jede aus sieben verzinkten Stahldrähten. Sie werden einzeln eingezogen und parallel gelegt.`, [zeile("Litzen", `${n} × 7 Drähte`), zeile("Seil-Ø", `${de(d * 1000)} mm`), zeile("Stahl", "Y1860, verzinkt")], { nah: true });
  pos.forEach(([y, z], i) => B.zyl([0, 1.2 + y, z], rL * 0.95, L, "x", "seil", ph1, 0.3 + i * (5 / n), 0.8, "lang", { inst: "litzen" }));
  const ph2 = B.phase("mantel", "Mantel", "Drum herum ein Mantel aus Polyethylen, er schützt vor Regen und Salz. Die Wendel außen verhindert, dass das Seil bei Wind und Regen anfängt zu schwingen.", [zeile("Mantel", "HDPE, 8 mm, mit Wendel")], { nah: true });
  B.zyl([0, 1.2, 0], d / 2 + 0.01, L, "x", "pe", ph2, 0.3, 2.5, "lang");
  for (let i = 0; i < 16; i++) B.box([-L / 2 + (i + 0.5) * (L / 16), 1.2 + d / 2 + 0.01, 0], [0.02, 0.02, d * 0.4], "pe_dunkel", ph2, 2.5 + i * 0.08, 0.2, "ein", { drehung: [0, 0, 30] });
  const ph3 = B.phase("anker", "Ankerkopf", "Am Ende sitzt der Ankerkopf: jede Litze wird mit Keilen festgeklemmt, dann zieht die Presse das Seil auf seine Kraft und der Ankerkopf wird festgeschraubt.", [zeile("Verankerung", "Keilanker je Litze"), zeile("Spannen", "hydraulische Presse")], { nah: true });
  B.zyl([L / 2 + 0.15, 1.2, 0], d * 1.3, 0.3, "x", "stahl_grau", ph3, 0.3, 0.6, "fallen");
  B.zyl([L / 2 + 0.45, 1.2, 0], d * 1.6, 0.3, "x", "stahl_grau", ph3, 1, 0.6, "fallen");
  B.zyl([L / 2 + 0.7, 1.2, 0], d * 1.25, 0.25, "x", "edelstahl", ph3, 1.7, 0.4, "ein");
  B.zyl([L / 2 + 1.3, 1.2, 0], d * 1.7, 0.9, "x", "gelb", ph3, 2.4, 0.5, "ein", { bisPhase: ph3, bisT: 6 });
  info.titel = name; info.art = "seil"; info.H = 2; info.a = L; info.b = d; info.tage = 5;
}

function teileAblauf(B, sel, info) {
  const { haupt, gruppe } = sel;
  const hk = kasten(haupt), cx = (hk.lo[0] + hk.hi[0]) / 2, cz = (hk.lo[2] + hk.hi[2]) / 2;
  const ph = B.phase("teile", "Teile", `${gross(String(haupt.name || "Das Bauteil"))} besteht aus ${gruppe.length} Teilen. Ich setze sie dir der Reihe nach zusammen.`, gruppe.slice(0, 6).map((p) => zeile(p.name || "Teil", p.form === "box" ? `${p.groesse.map((v) => de(v, 1)).join(" × ")} m` : "")), {});
  gruppe.filter((p) => !p.unterirdisch).sort((a, b) => kasten(a).lo[1] - kasten(b).lo[1]).forEach((p, i) => {
    const q = p.pos || [0, 0, 0], [x, y, z] = [q[0] - cx, q[1] - hk.lo[1], q[2] - cz];
    if (p.form === "box") B.box([x, y, z], p.groesse || [1, 1, 1], p.mat || "beton", ph, 0.3 + i * 0.5, 0.6, "fallen", p.drehung ? { drehung: p.drehung } : {});
    else if (p.form === "zylinder") B.zyl([x, y, z], p.radius || 0.3, p.hoehe || 1, p.achse || "y", p.mat || "beton", ph, 0.3 + i * 0.5, 0.6, "fallen", Number.isFinite(p.radius2) ? { radius2: p.radius2 } : {});
  });
  info.titel = String(haupt.name || "Bauteil"); info.art = "teile"; info.H = hk.hi[1] - hk.lo[1]; info.a = hk.hi[0] - hk.lo[0]; info.b = hk.hi[2] - hk.lo[2]; info.tage = 0;
}

const gross = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
// der/die/das für die Ansage
function artikel(name) {
  const n = norm(name);
  const fem = /(stuetze|platte|wand|kappe|schalung|bruecke|rampe|station)$/.test(n);
  const neu = /(lager|widerlager|fundament|seil|segment|teil|gelaender|bauteil)$/.test(n) && !/abschnitt/.test(n);
  return fem ? { nom: `die ${name}`, akk: `die ${name}` } : neu ? { nom: `das ${name}`, akk: `das ${name}` } : { nom: `der ${name}`, akk: `den ${name}` };
}

const ergebnisse = new Map();
export function holeBauteil(id) { return ergebnisse.get(String(id)) || null; }

/** Bauabfolge für ein Teil eines Bauschritts rechnen. */
export function plane(schritt, { wort = null, werk = "" } = {}) {
  const sel = waehle(schritt, wort);
  if (!sel) return null;
  const B = Bau(), info = {};
  const h = sel.haupt;
  if (istSeil(h)) seilAblauf(B, sel, info);
  else if (istBeton(h) && (h.form === "box" || h.form === "zylinder")) betonAblauf(B, sel, schritt, info);
  else if (istStahl(h) && h.form === "box" && Math.max(...h.groesse) > 2) stahlAblauf(B, sel, info);
  else teileAblauf(B, sel, info);
  B.phase("fertig", "Fertig", `Fertig. ${info.tage ? `Auf der Baustelle dauert das etwa ${info.tage >= 60 ? `${de(info.tage / 30, 1)} Monate` : `${de(Math.round(info.tage))} Arbeitstage`}. ` : ""}Und genau so ${sel.lang ? "geht es Abschnitt für Abschnitt weiter" : "entsteht jedes dieser Teile an der Brücke"}.`,
    [zeile("Bauteil", info.titel), ...(info.beton ? [zeile("Beton", `${de(info.beton)} m³`), zeile("Betonstahl", `${de(info.stahlT, 1)} t`)] : []), ...(info.tage ? [zeile("Bauzeit", `≈ ${de(Math.round(info.tage))} Arbeitstage`)] : [])], { rund: true });
  const id = Math.random().toString(36).slice(2, 10);
  const plan = {
    id, titel: `${info.titel}${werk ? ` · ${werk}` : ""}`, art: info.art, schritt: schritt.status || "",
    phasen: B.phasen, stuecke: B.stuecke, schilder: B.schilder,
    mass: { H: r2(info.H || 1), a: r2(info.a || 1), b: r2(info.b || 1), tiefe: r2(Math.max(0, ...B.stuecke.map((s) => -(s.pos[1] - (s.form === "box" ? s.groesse[1] / 2 : s.achse === "x" || s.achse === "z" ? s.radius : s.hoehe / 2))))) },
    ansage: B.phasen.map((p) => p.satz).join(" "),
  };
  ergebnisse.set(id, plan);
  if (ergebnisse.size > 8) ergebnisse.delete(ergebnisse.keys().next().value);
  return plan;
}
