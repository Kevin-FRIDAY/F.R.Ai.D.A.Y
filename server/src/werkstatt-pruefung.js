// v14.0.0 Feinschliff Werkstatt: Bau-Prüfung nach jedem Bauplan.
// Friday misst ihr fertiges Modell nach (Länge × Breite × Höhe aus allen Teilen), vergleicht es mit den
// echten Maßen aus den Kennzahlen und findet Teile, die im Boden stecken, schweben oder doppelt heißen.
// Das Ergebnis steht in plan.pruefung und als Kennzahlen „Modell-Maße“ / „Maß-Abgleich“ in der Infokarte.
// Reine Rechnung ohne Claude. Drehungen werden für die Maße nicht eingerechnet (grobe, aber ehrliche Näherung).

const n = (x, d = 0) => (Number.isFinite(Number(x)) ? Number(x) : d);
const de = (x, s = 2) => (Math.round(x * 10 ** s) / 10 ** s).toLocaleString("de-DE", { maximumFractionDigits: s });

/** Grobe Hülle eines Teils: [[minX,minY,minZ],[maxX,maxY,maxZ]] oder null. */
export function huelle(t) {
  if (!t || typeof t !== "object") return null;
  const p = Array.isArray(t.pos) ? t.pos.map((v) => n(v)) : [0, 0, 0];
  const sk = Array.isArray(t.skala) ? t.skala.map((v) => n(v, 1) || 1) : [1, 1, 1];
  const box = (mx, my, mz) => [[p[0] - mx, p[1] - my, p[2] - mz], [p[0] + mx, p[1] + my, p[2] + mz]];
  switch (t.form) {
    case "box": { const g = Array.isArray(t.groesse) ? t.groesse.map((v) => Math.abs(n(v))) : [0, 0, 0]; return box(g[0] / 2, g[1] / 2, g[2] / 2); }
    case "kugel": { const r = Math.abs(n(t.radius)); return box(r * sk[0], r * sk[1], r * sk[2]); }
    case "zylinder": {
      const r = Math.max(Math.abs(n(t.radius)), Math.abs(n(t.radius2))), h = Math.abs(n(t.hoehe)) / 2;
      const a = t.achse === "x" ? 0 : t.achse === "z" ? 2 : 1;
      const m = [r, r, r]; m[a] = h;
      return box(m[0], m[1], m[2]);
    }
    case "profil": {
      const pts = (t.punkte2d || []).filter((q) => Array.isArray(q) && q.length >= 2);
      if (!pts.length) return null;
      const xs = pts.map((q) => n(q[0])), ys = pts.map((q) => n(q[1])), b = Math.abs(n(t.breite)) / 2;
      return [[Math.min(...xs), Math.min(...ys), p[2] - b], [Math.max(...xs), Math.max(...ys), p[2] + b]];
    }
    case "flaeche": {
      const pts = (t.punkte2d || []).filter((q) => Array.isArray(q) && q.length >= 2);
      if (!pts.length) return null;
      const xs = pts.map((q) => p[0] + n(q[0])), zs = pts.map((q) => p[2] + n(q[1])), d = Math.abs(n(t.dicke, 0.02)) / 2;
      return [[Math.min(...xs), p[1] - d, Math.min(...zs)], [Math.max(...xs), p[1] + d, Math.max(...zs)]];
    }
    case "rohr": {
      const pts = (t.punkte || []).filter((q) => Array.isArray(q) && q.length >= 3);
      if (!pts.length) return null;
      const d = Math.abs(n(t.dicke, 0.02)) / 2;
      const ach = (i) => pts.map((q) => n(q[i]));
      return [[Math.min(...ach(0)) - d, Math.min(...ach(1)) - d, Math.min(...ach(2)) - d], [Math.max(...ach(0)) + d, Math.max(...ach(1)) + d, Math.max(...ach(2)) + d]];
    }
    default: return null;
  }
}

// Echte Länge aus den Kennzahlen lesen („Länge: 4.762 mm“, „Länge 4,76 m“, „Höhe 828 m“).
export function echteLaenge(kennzahlen = []) {
  for (const k of kennzahlen || []) {
    const label = String(k?.label || "").toLowerCase();
    if (!/l(ä|ae)nge|h(ö|oe)he|spannweite/.test(label) || /radstand|breite|zeit|strecke|reichweite/.test(label)) continue;
    const m = String(k.wert || "").replace(/\s/g, "").match(/([\d.,]+)(mm|cm|m)\b/i);
    if (!m) continue;
    let zahl = m[1];
    // „4.762“ (Tausenderpunkt) vs. „4,76“ (Komma)
    zahl = /^\d{1,3}(\.\d{3})+$/.test(zahl) ? zahl.replace(/\./g, "") : zahl.replace(/\./g, "").replace(",", ".");
    const v = Number(zahl) / ({ mm: 1000, cm: 100, m: 1 }[m[2].toLowerCase()]);
    if (Number.isFinite(v) && v > 0) return { wert: v, art: /spannweite/.test(label) ? "spannweite" : /h(ö|oe)he/.test(label) ? "hoehe" : "laenge" };
  }
  return null;
}

/** Prüft einen fertigen Bauplan. */
export function bauPruefung(plan) {
  const teile = (plan?.schritte || []).flatMap((s) => (s?.teile || []).map((t) => ({ ...t, _abschnitt: s.status || "" })));
  const mit = teile.map((t) => ({ t, h: huelle(t) })).filter((x) => x.h);
  const hinweise = [];
  if (!mit.length) return { teile: teile.length, abschnitte: (plan?.schritte || []).length, masse: null, hinweise: ["Keine messbaren Teile."] };
  const min = [0, 1, 2].map((i) => Math.min(...mit.map((x) => x.h[0][i])));
  const max = [0, 1, 2].map((i) => Math.max(...mit.map((x) => x.h[1][i])));
  const masse = { laenge: max[0] - min[0], hoehe: max[1] - min[1], breite: max[2] - min[2] };
  const unterBoden = mit.filter((x) => x.h[0][1] < -0.05).map((x) => x.t.name || "Teil");
  if (unterBoden.length) hinweise.push(`${unterBoden.length} Teil${unterBoden.length === 1 ? "" : "e"} unter dem Boden: ${unterBoden.slice(0, 3).join(", ")}`);
  const namen = new Map();
  for (const t of teile) { const k = String(t.name || "").trim().toLowerCase(); if (k) namen.set(k, (namen.get(k) || 0) + 1); }
  const doppelt = [...namen.entries()].filter(([, c]) => c > 1).length;
  if (doppelt) hinweise.push(`${doppelt} Teilname${doppelt === 1 ? "" : "n"} doppelt`);
  const ohneName = teile.filter((t) => !String(t.name || "").trim()).length;
  if (ohneName) hinweise.push(`${ohneName} Teil${ohneName === 1 ? "" : "e"} ohne Namen`);
  const leer = (plan?.schritte || []).filter((s) => !(s?.teile || []).length).map((s) => s.status || "?");
  if (leer.length) hinweise.push(`Abschnitt ohne Teile: ${leer.join(", ")}`);
  // Mit dem Original vergleichen
  const echt = echteLaenge(plan?.kennzahlen);
  let abgleich = null;
  if (echt) {
    const modell = echt.art === "hoehe" ? masse.hoehe : echt.art === "spannweite" ? masse.breite : Math.max(masse.laenge, echt.art === "laenge" ? 0 : masse.hoehe);
    const abw = modell / echt.wert - 1;
    abgleich = { art: echt.art, echt: echt.wert, modell, abweichung: abw };
    if (Math.abs(abw) > 0.2) hinweise.push(`${echt.art === "hoehe" ? "Höhe" : echt.art === "spannweite" ? "Spannweite" : "Länge"} weicht ${Math.round(Math.abs(abw) * 100)} % vom Original ab`);
  }
  return {
    teile: teile.length, abschnitte: (plan?.schritte || []).length, masse, abgleich, hinweise,
    note: hinweise.length ? "mit Hinweisen" : "sauber",
  };
}

/** Prüfung in den Plan schreiben und als Kennzahlen in die Infokarte (alte Prüf-Zeilen werden ersetzt). */
export function pruefungEintragen(plan) {
  if (!plan || !Array.isArray(plan.schritte)) return null;
  const p = bauPruefung(plan);
  plan.pruefung = p;
  if (!p.masse) return p;
  const kz = (plan.kennzahlen || []).filter((k) => !["Modell-Maße", "Maß-Abgleich", "Bau-Prüfung"].includes(k.label));
  kz.push({ label: "Modell-Maße", wert: `${de(p.masse.laenge)} × ${de(p.masse.breite)} × ${de(p.masse.hoehe)} m (L × B × H)` });
  if (p.abgleich) kz.push({ label: "Maß-Abgleich", wert: `Modell ${de(p.abgleich.modell)} m, Original ${de(p.abgleich.echt)} m (${p.abgleich.abweichung >= 0 ? "+" : "−"}${de(Math.abs(p.abgleich.abweichung) * 100, 0)} %)` });
  kz.push({ label: "Bau-Prüfung", wert: `${p.teile} Teile in ${p.abschnitte} Abschnitten · ${p.hinweise.length ? p.hinweise.slice(0, 2).join("; ") : "alles sauber"}` });
  plan.kennzahlen = kz;
  return p;
}
