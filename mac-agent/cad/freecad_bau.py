"""Friday baut mit FreeCAD (v9.3.0).

Läuft IN FreeCAD:  freecadcmd freecad_bau.py   (Pfade über FRIDAY_PLAN und FRIDAY_ZIEL)

Liest denselben Friday-Bauplan wie blender_bau.py (box, zylinder, kugel, profil, flaeche, rohr) und baut
daraus echte Volumenkörper in Millimetern, eine Gruppe je Bauabschnitt. Speichert:
  <name>.FCStd         FreeCAD-Datei (Gruppen = Bauabschnitte, jedes Teil mit Namen)
  <name>-freecad.step  STEP für jedes CAD-Programm
  <name>-zeichnung.svg Maßzeichnung A3: Ansicht von vorne, von oben, von der Seite, Gesamtmaße, Schriftfeld
Ausgabe: eine JSON-Zeile mit FRIDAY_JSON-Präfix. Nur Daten aus dem Plan, kein Code aus dem Plan.
"""
import json, math, os, time
from xml.sax.saxutils import escape

start = time.time()
MAX_TEILE = 3000
MAX_KOORD = 5000.0
MM = 1000.0  # Plan in Metern, CAD in Millimetern


def zahl(v, d=0.0, mi=-MAX_KOORD, ma=MAX_KOORD):
    try:
        f = float(v)
    except (TypeError, ValueError):
        return d
    if not math.isfinite(f):
        return d
    return max(mi, min(ma, f))


def glaetten(pts, runden=2):
    a = pts
    for _ in range(runden):
        b = []
        for i in range(len(a)):
            (x0, y0), (x1, y1) = a[i], a[(i + 1) % len(a)]
            b += [(x0 * .75 + x1 * .25, y0 * .75 + y1 * .25), (x0 * .25 + x1 * .75, y0 * .25 + y1 * .75)]
        a = b
    return a


def main():
    import FreeCAD, Part, TechDraw
    from FreeCAD import Vector, Rotation, Placement, Matrix
    plan_pfad, ziel = os.environ["FRIDAY_PLAN"], os.environ["FRIDAY_ZIEL"]
    os.makedirs(ziel, exist_ok=True)
    with open(plan_pfad, encoding="utf-8") as f:
        plan = json.load(f)
    schritte = [s for s in (plan.get("schritte") or []) if isinstance(s, dict)]
    teile = [(si, t) for si, s in enumerate(schritte) for t in (s.get("teile") or []) if isinstance(t, dict)]
    if not teile or len(teile) > MAX_TEILE:
        raise ValueError(f"Der Bauplan muss 1 bis {MAX_TEILE} Bauteile haben.")

    def v3(v, d=(0, 0, 0)):
        if not isinstance(v, list) or len(v) != 3:
            return Vector(*d)
        return Vector(*[zahl(x) * MM for x in v])

    def polygon(pts):
        p = [Vector(a, b, 0) for a, b in pts]
        # doppelte Nachbarpunkte weg, sonst scheitert das Polygon
        q = [p[0]] + [b for a, b in zip(p, p[1:]) if (b - a).Length > 1e-3]
        if (q[-1] - q[0]).Length < 1e-3: q = q[:-1]
        if len(q) < 3: return None
        return Part.Face(Part.makePolygon(q + [q[0]]))

    def kegel(r1, r2, h, achse):
        r1, r2 = max(r1, 0.5), max(r2, 0.0)
        if achse == "x": p, d = Vector(h / 2, 0, 0), Vector(-1, 0, 0)
        elif achse == "z": p, d = Vector(0, 0, -h / 2), Vector(0, 0, 1)
        else: p, d = Vector(0, -h / 2, 0), Vector(0, 1, 0)
        if abs(r1 - r2) < 1e-6: return Part.makeCylinder(r1, h, p, d)
        return Part.makeCone(r1, r2, h, p, d)

    def teil(p):
        form = str(p.get("form", "")).lower()
        pos = v3(p.get("pos"), (0, 0.5, 0))
        if form == "box":
            g = p.get("groesse") if isinstance(p.get("groesse"), list) and len(p.get("groesse")) == 3 else [1, 1, 1]
            sx, sy, sz = [zahl(x, 1, 0.002) * MM for x in g]
            s = Part.makeBox(sx, sy, sz, Vector(-sx / 2, -sy / 2, -sz / 2))
        elif form == "zylinder":
            r1 = zahl(p.get("radius"), 0.3, 0.0005) * MM
            r2 = zahl(p.get("radius2"), 0, 0) * MM if p.get("radius2") is not None else r1
            s = kegel(r1, r2, zahl(p.get("hoehe"), 1, 0.001) * MM, p.get("achse"))
        elif form == "kugel":
            s = Part.makeSphere(zahl(p.get("radius"), 0.5, 0.001) * MM)
        elif form in ("profil", "flaeche"):
            pts = [(zahl(q[0]) * MM, zahl(q[1]) * MM) for q in (p.get("punkte2d") or []) if isinstance(q, list) and len(q) >= 2]
            if len(pts) < 3: return None
            if form == "profil":
                if p.get("glatt") is not False and len(pts) >= 5 and not p.get("ebene"): pts = glaetten(pts, 1 if len(pts) > 40 else 2)
                br = zahl(p.get("breite"), 1, 0.02) * MM
                fl = polygon(pts)
                if fl is None: return None
                s = fl.extrude(Vector(0, 0, br)); s.translate(Vector(0, 0, -br / 2))
                pos = Vector(0, 0, pos.z)
            else:  # Draufsicht (x, z), Dicke in y
                d = zahl(p.get("dicke"), 0.1, 0.01) * MM
                fl = polygon(pts)
                if fl is None: return None
                s = fl.extrude(Vector(0, 0, d)); s.translate(Vector(0, 0, -d / 2))
                s.transformShape(Matrix(1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0))  # (x, y, z) -> (x, z, y)
        elif form == "rohr":
            pk = [v3(q) for q in (p.get("punkte") or []) if isinstance(q, list) and len(q) == 3]
            if len(pk) < 2: return None
            r = max(zahl(p.get("dicke"), 0.05, 0.002) * MM / 2, 0.5)
            stuecke = [Part.makeCylinder(r, (b - a).Length, a, (b - a)) for a, b in zip(pk, pk[1:]) if (b - a).Length > 1e-3]
            stuecke += [Part.makeSphere(r, x) for x in pk[1:-1]]  # saubere Knicke
            if not stuecke: return None
            s = Part.makeCompound(stuecke)
            pos = Vector(0, 0, 0)
        else:
            return None
        dreh = p.get("drehung") if isinstance(p.get("drehung"), list) and len(p.get("drehung")) == 3 else [0, 0, 0]
        rx, ry, rz = [zahl(x, 0, -3600, 3600) for x in dreh]
        sk = p.get("skala")
        if isinstance(sk, list) and len(sk) == 3 and any(abs(zahl(x, 1) - 1) > 1e-6 for x in sk):
            m = Matrix(); m.scale(*[zahl(x, 1, 0.01, 20) for x in sk]); s = s.transformGeometry(m)
        rot = Rotation(Vector(1, 0, 0), rx).multiply(Rotation(Vector(0, 1, 0), ry)).multiply(Rotation(Vector(0, 0, 1), rz))  # wie three.js XYZ
        s.Placement = Placement(pos, rot).multiply(s.Placement)
        return s

    # three.js (y oben) -> FreeCAD (z oben): x bleibt, y wird z, z wird -y
    achsen = Placement(Vector(0, 0, 0), Rotation(Vector(1, 0, 0), 90))
    titel = str(plan.get("titel") or "Friday-Bau")[:60]
    doc = FreeCAD.newDocument("Friday")
    doc.Comment = f"Friday-Bauplan: {titel}"
    gruppen = []
    for k, s in enumerate(schritte):
        g = doc.addObject("App::DocumentObjectGroup", f"Abschnitt{k + 1}")
        g.Label = f"{k + 1} {str(s.get('status') or s.get('titel') or 'Abschnitt')[:50]}"
        gruppen.append(g)
    koerper, fehler = [], []
    for i, (si, t) in enumerate(teile):
        if str(t.get("form", "")).lower() == "text": continue
        try:
            s = teil(t)
        except Exception as e:
            s = None; fehler.append(f"{i + 1}: {str(e)[:60]}")
        if s is None or s.isNull():
            continue
        s.Placement = achsen.multiply(s.Placement)
        ob = doc.addObject("Part::Feature", f"Teil{i + 1}")
        ob.Label = str(t.get("name") or f"Teil {i + 1}")[:60]
        ob.Shape = s
        gruppen[si].addObject(ob)
        koerper.append(s)
    if not koerper:
        raise ValueError("Keins der Bauteile ließ sich in FreeCAD bauen.")
    doc.recompute()
    alles = Part.makeCompound(koerper)
    bb = alles.BoundBox
    name = "".join(c if c.isalnum() or c in "-_" else "-" for c in titel.lower()).strip("-")[:50] or "friday-bau"
    erg = {"ok": True, "programm": "FreeCAD " + ".".join(FreeCAD.Version()[:3]), "teile": len(koerper), "geplant": len(teile),
           "abschnitte": len(schritte), "abmessungen_m": [round(bb.XLength / MM, 2), round(bb.YLength / MM, 2), round(bb.ZLength / MM, 2)],
           "dateien": [], "fehler": fehler[:20]}
    try:
        erg["volumen_m3"] = round(sum(abs(s.Volume) for s in koerper) / 1e9, 2)
    except Exception:
        pass
    p = os.path.join(ziel, name + ".FCStd"); doc.saveAs(p)
    for alt in os.listdir(ziel):  # FreeCAD legt beim Speichern Sicherungen an – im Archiv unnötig
        if alt.endswith(".FCBak"): os.remove(os.path.join(ziel, alt))
    erg["dateien"].append({"pfad": p, "format": "FCStd (FreeCAD)"})
    p = os.path.join(ziel, name + "-freecad.step")
    try:
        alles.exportStep(p); erg["dateien"].append({"pfad": p, "format": "STEP (FreeCAD)"})
    except Exception as e:
        erg["fehler"].append("STEP: " + str(e)[:100])
    try:
        p = os.path.join(ziel, name + "-zeichnung.svg")
        zeichnung(alles, bb, titel, erg, p, TechDraw, Vector, Matrix)
        erg["zeichnung"] = p; erg["dateien"].append({"pfad": p, "format": "SVG (Maßzeichnung)"})
    except Exception as e:
        erg["fehler"].append("Zeichnung: " + str(e)[:150])
    erg["dauer_s"] = round(time.time() - start, 1)
    return erg


def zeichnung(form, bb, titel, erg, pfad, TechDraw, Vector, Matrix):
    """A3-Blatt (420 × 297 mm) mit drei Ansichten aus FreeCADs Verdeckte-Kanten-Rechnung (HLR) und Gesamtmaßen."""
    W, H = 420.0, 297.0
    # Ansichten: (Blickrichtung, horizontale Achse, vertikale Achse, Breite, Höhe)
    ansichten = [
        ("Ansicht von vorne", Vector(0, -1, 0), bb.XLength, bb.ZLength),
        ("Draufsicht", Vector(0, 0, 1), bb.XLength, bb.YLength),
        ("Seitenansicht", Vector(1, 0, 0), bb.YLength, bb.ZLength),
    ]
    # Platz: vorne oben links, Draufsicht darunter, Seite rechts neben vorne
    rand, schrift_h = 18.0, 34.0
    breite_frei = W - 2 * rand - 30
    hoehe_frei = H - 2 * rand - schrift_h - 30
    gx = bb.XLength + bb.YLength or 1
    gy = bb.ZLength + bb.YLength or 1
    m = min(breite_frei / gx, hoehe_frei / gy)
    normen = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000, 20000, 25000, 50000]
    nenner = next((n for n in normen if 1.0 / n <= m), normen[-1])
    s = 1.0 / nenner
    x0, y0 = rand + 12, rand + 10
    platz = {
        "Ansicht von vorne": (x0, y0, bb.XLength * s, bb.ZLength * s),
        "Draufsicht": (x0, y0 + bb.ZLength * s + 22, bb.XLength * s, bb.YLength * s),
        "Seitenansicht": (x0 + bb.XLength * s + 22, y0, bb.YLength * s, bb.ZLength * s),
    }
    teile_svg = []
    for name, blick, bw, bh in ansichten:
        px, py, pw, ph = platz[name]
        # Jede Ansicht als Draufsicht rechnen: Form so drehen, dass die Blickrichtung nach unten zeigt,
        # waagrecht und senkrecht im Blatt sind dann x und y (sonst dreht die HLR die Ansicht beliebig).
        dreh = {"Ansicht von vorne": (1, 0, 0, 0, 0, 1, 0, -1, 0), "Seitenansicht": (0, 1, 0, 0, 0, 1, 1, 0, 0), "Draufsicht": None}[name]
        f2 = form
        if dreh:
            mt = Matrix(dreh[0], dreh[1], dreh[2], 0, dreh[3], dreh[4], dreh[5], 0, dreh[6], dreh[7], dreh[8], 0)
            f2 = form.copy(); f2.transformShape(mt)
        r = TechDraw.projectEx(f2, Vector(0, 0, 1))
        sicht = [r[i] for i in (0, 1, 3) if i < len(r) and r[i] and not r[i].isNull()]  # sichtbar: Kanten, glatte Kanten, Umriss
        pts_all = [v for sh in sicht for v in (sh.BoundBox.XMin, sh.BoundBox.XMax)]
        if not pts_all:
            continue
        bx = min(sh.BoundBox.XMin for sh in sicht); by = max(sh.BoundBox.YMax for sh in sicht)
        bx1 = max(sh.BoundBox.XMax for sh in sicht); by0 = min(sh.BoundBox.YMin for sh in sicht)
        ws, hs = (bx1 - bx) * s, (by - by0) * s
        ox, oy = px + (pw - ws) / 2, py + (ph - hs) / 2
        pfade = []
        for sh in sicht:
            for e in sh.Edges:
                try:
                    n = 2 if e.Curve.TypeId == "Part::GeomLine" else max(6, min(48, int(e.Length * s / 1.5)))
                    pk = e.discretize(n)
                except Exception:
                    continue
                pfade.append("M" + " L".join(f"{ox + (q.x - bx) * s:.2f},{oy + (by - q.y) * s:.2f}" for q in pk))
        teile_svg.append(f'<path d="{" ".join(pfade)}" class="k"/>')
        teile_svg.append(f'<text x="{ox:.1f}" y="{py - 4:.1f}" class="t">{escape(name)}</text>')
        # Gesamtmaße: unten Breite, links Höhe
        bm, hm = (bx1 - bx) / 1000.0, (by - by0) / 1000.0
        uy = oy + hs + 7
        teile_svg.append(f'<path d="M{ox:.2f},{uy:.2f} H{ox + ws:.2f} M{ox:.2f},{uy - 2:.2f} V{uy + 2:.2f} M{ox + ws:.2f},{uy - 2:.2f} V{uy + 2:.2f}" class="m"/>')
        teile_svg.append(f'<text x="{ox + ws / 2:.1f}" y="{uy - 1.5:.1f}" class="z" text-anchor="middle">{bm:.2f} m</text>')
        lx = ox - 7
        teile_svg.append(f'<path d="M{lx:.2f},{oy:.2f} V{oy + hs:.2f} M{lx - 2:.2f},{oy:.2f} H{lx + 2:.2f} M{lx - 2:.2f},{oy + hs:.2f} H{lx + 2:.2f}" class="m"/>')
        teile_svg.append(f'<text transform="translate({lx - 1.5:.1f},{oy + hs / 2:.1f}) rotate(-90)" class="z" text-anchor="middle">{hm:.2f} m</text>')
    # Schriftfeld
    sx, sy, sw = W - rand - 180, H - rand - schrift_h, 180
    feld = [
        f'<rect x="{sx}" y="{sy}" width="{sw}" height="{schrift_h}" class="r"/>',
        f'<path d="M{sx},{sy + 14} H{sx + sw} M{sx + 90},{sy + 14} V{sy + schrift_h}" class="r"/>',
        f'<text x="{sx + 4}" y="{sy + 10}" class="g">{escape(titel)}</text>',
        f'<text x="{sx + 4}" y="{sy + 21}" class="t">Maßstab 1:{nenner}</text>',
        f'<text x="{sx + 4}" y="{sy + 29}" class="t">{erg["teile"]} Teile · {erg["abschnitte"]} Bauabschnitte</text>',
        f'<text x="{sx + 94}" y="{sy + 21}" class="t">Gezeichnet: Friday mit {escape(erg["programm"])}</text>',
        f'<text x="{sx + 94}" y="{sy + 29}" class="t">{time.strftime("%d.%m.%Y")} · Konzeptmodell, keine Statik</text>',
    ]
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}mm" height="{H}mm" viewBox="0 0 {W} {H}">'
           '<style>.k{fill:none;stroke:#111;stroke-width:.25;stroke-linecap:round;stroke-linejoin:round}'
           '.m{fill:none;stroke:#1f5fbf;stroke-width:.2}.r{fill:none;stroke:#111;stroke-width:.5}'
           '.t{font-family:Helvetica,Arial,sans-serif;font-size:3.4px;fill:#111}.g{font-family:Helvetica,Arial,sans-serif;font-size:6px;font-weight:bold;fill:#111}'
           '.z{font-family:Helvetica,Arial,sans-serif;font-size:3.2px;fill:#1f5fbf}</style>'
           f'<rect width="{W}" height="{H}" fill="#fff"/><rect x="10" y="10" width="{W - 20}" height="{H - 20}" class="r"/>'
           + "".join(teile_svg) + "".join(feld) + "</svg>")
    with open(pfad, "w", encoding="utf-8") as f:
        f.write(svg)


try:
    ergebnis = main()
except Exception as e:
    ergebnis = {"ok": False, "error": str(e)[:300]}
print("FRIDAY_JSON" + json.dumps(ergebnis))  # ASCII: freecadcmd schreibt nur ASCII sauber
