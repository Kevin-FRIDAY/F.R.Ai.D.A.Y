#!/usr/bin/env python3
"""Friday 3D-Engine (v2.6.0): echte Berechnungen auf dem Mac.

Aufruf:  python engine.py <befehl> <projektordner> [json-optionen]
Befehle:
  bauen      Bauplan -> STEP/STL/3MF/GLB/OBJ/PLY/IGES/BREP + Zeichnungen (SVG/DXF) + Stückliste + Prüfbericht
  fem        Festigkeit eines Bauteils mit Gmsh + CalculiX (Kragarm-Lastfall) inkl. Prüfrechnung
  netz       Netzprüfung/-reparatur mit PyMeshLab (MeshLab)
  openscad   Gegenprobe: Bauplan als OpenSCAD-Skript, STL mit OpenSCAD rechnen, Maße vergleichen
  slicen     3D-Druck: G-Code mit PrusaSlicer, Druckzeit + Filament aus dem G-Code
  pakete     installierte Python-Pakete melden
Jede Ausgabe endet mit genau einer JSON-Zeile. Nichts wird als berechnet gemeldet, was nicht gerechnet wurde.
"""
import json, math, os, re, shutil, subprocess, sys, tempfile, time
from pathlib import Path

HIER = Path(__file__).resolve().parent
sys.path.insert(0, str(HIER))
WURZEL = Path(os.environ.get("FRIDAY_WERKSTATT_DIR") or (Path.home() / "Friday-Werkstatt")).resolve()
MM = 1000.0  # Friday-Baupläne sind in Metern, CAD-Dateien in Millimetern

# Werkstoffe: Dichte kg/m³, E-Modul MPa, Querkontraktion, Streckgrenze MPa (Richtwerte, keine Normfreigabe)
WERKSTOFFE = {
    "stahl":  {"name": "Baustahl S235 (Annahme)", "dichte": 7850, "E": 210000, "nu": 0.30, "re": 235},
    "alu":    {"name": "Aluminium EN AW-6061-T6", "dichte": 2700, "E": 69000, "nu": 0.33, "re": 240},
    "titan":  {"name": "Titan Ti-6Al-4V", "dichte": 4430, "E": 114000, "nu": 0.34, "re": 880},
    "kupfer": {"name": "Kupfer (weich)", "dichte": 8960, "E": 117000, "nu": 0.34, "re": 70},
    "chrom":  {"name": "Stahl verchromt", "dichte": 7850, "E": 210000, "nu": 0.30, "re": 235},
    "holz":   {"name": "Fichte (längs, vereinfacht isotrop)", "dichte": 450, "E": 11000, "nu": 0.30, "re": 40},
    "gummi":  {"name": "Gummi", "dichte": 1100, "E": 10, "nu": 0.49, "re": None},
    "glas":   {"name": "Glas", "dichte": 2500, "E": 70000, "nu": 0.22, "re": None},
    "solar":  {"name": "Solarglas/Silizium", "dichte": 2500, "E": 70000, "nu": 0.22, "re": None},
    "ziegel": {"name": "Ziegel", "dichte": 1800, "E": 10000, "nu": 0.20, "re": None},
}

def werkstoff(teil):
    key = str(teil.get("farbe") or "").lower()
    if key in WERKSTOFFE:
        return key, WERKSTOFFE[key], False
    return "stahl", WERKSTOFFE["stahl"], True  # Farbe ist kein Werkstoff -> Annahme, wird so gekennzeichnet

def ausgabe(obj, code=0):
    print(json.dumps(obj, ensure_ascii=False))
    sys.exit(code)

def projekt_ordner(arg):
    p = Path(arg).resolve()
    if WURZEL not in p.parents:
        raise ValueError("Projektordner liegt nicht in ~/Friday-Werkstatt.")
    if not (p / "plan.json").exists():
        raise ValueError("Im Projekt fehlt plan.json.")
    return p

def lade_teile(ordner):
    plan = json.loads((ordner / "plan.json").read_text(encoding="utf-8"))
    teile = []
    for s in plan.get("schritte") or []:
        for t in s.get("teile") or []:
            if isinstance(t, dict):
                teile.append(t)
    if not teile:
        raise ValueError("Der Bauplan hat keine Bauteile.")
    if len(teile) > 1200:
        raise ValueError("Mehr als 1200 Bauteile – zu viel für die CAD-Berechnung.")
    return plan, teile

def sicherer_name(text, n=60):
    return re.sub(r"[^A-Za-z0-9._-]+", "-", str(text or "")).strip("-._")[:n] or "Teil"

# ---------------------------------------------------------------- bauen
def bauen(ordner, opt):
    import cadquery as cq
    from worker import make_part, local_part
    t0 = time.time()
    plan, teile = lade_teile(ordner)
    titel = str(plan.get("titel") or ordner.name)[:100]
    name = sicherer_name(titel, 70)
    for d in ("modell", "teile", "zeichnungen", "export"):
        (ordner / d).mkdir(exist_ok=True)
    formen, fehler, stueck = [], [], []
    asm = cq.Assembly(name=name)
    for i, t in enumerate(teile):
        tname = str(t.get("name") or f"Bauteil {i+1}")[:80]
        try:
            s = make_part(t).scale(MM)
        except Exception as e:
            fehler.append({"teil": i + 1, "name": tname, "fehler": str(e)[:160]})
            continue
        formen.append((i, tname, t, s))
        asm.add(s, name=f"{i+1:04d}-{sicherer_name(tname)}")
    if not formen:
        raise ValueError("Kein Bauteil ließ sich in CAD-Geometrie umwandeln.")
    gesamt = cq.Compound.makeCompound([f[3] for f in formen])
    dateien = []
    def merke(pfad, fmt, prog="CadQuery/OCCT"):
        if pfad.exists():
            dateien.append({"datei": str(pfad.relative_to(ordner)), "format": fmt, "bytes": pfad.stat().st_size, "programm": prog})
    m = ordner / "modell"
    asm.save(str(m / f"{name}.step"), exportType="STEP"); merke(m / f"{name}.step", "STEP")
    cq.exporters.export(gesamt, str(m / f"{name}.stl"), exportType="STL", tolerance=0.2, angularTolerance=0.15); merke(m / f"{name}.stl", "STL")
    try:
        cq.exporters.export(gesamt, str(m / f"{name}.3mf"), exportType="3MF", tolerance=0.2, angularTolerance=0.15); merke(m / f"{name}.3mf", "3MF")
    except Exception as e:
        fehler.append({"teil": 0, "name": "3MF-Export", "fehler": str(e)[:160]})
    try:
        asm.save(str(m / f"{name}.glb"), exportType="GLTF"); merke(m / f"{name}.glb", "GLB")
    except Exception as e:
        fehler.append({"teil": 0, "name": "GLB-Export", "fehler": str(e)[:160]})
    gesamt.exportBrep(str(m / f"{name}.brep")); merke(m / f"{name}.brep", "BREP (OpenCascade nativ)")
    try:
        from OCP.IGESControl import IGESControl_Writer
        w = IGESControl_Writer("MM", 0); w.AddShape(gesamt.wrapped); w.ComputeModel()
        if w.Write(str(m / f"{name}.igs")): merke(m / f"{name}.igs", "IGES")
    except Exception as e:
        fehler.append({"teil": 0, "name": "IGES-Export", "fehler": str(e)[:160]})
    netz_schreiben(formen, m / f"{name}.obj", m / f"{name}.ply"); merke(m / f"{name}.obj", "OBJ"); merke(m / f"{name}.ply", "PLY")
    # Einzelbauteile als STEP (bis 250 Stück, sonst wird der Ordner riesig)
    if len(formen) <= 250:
        for i, tname, t, s in formen:
            p = ordner / "teile" / f"{i+1:04d}-{sicherer_name(tname)}.step"
            cq.exporters.export(s, str(p), exportType="STEP")
        dateien.append({"datei": "teile/", "format": f"STEP je Bauteil ({len(formen)})", "bytes": 0, "programm": "CadQuery/OCCT"})
    # Technische Ansichten (SVG) und Schnitt in halber Höhe (DXF)
    z = ordner / "zeichnungen"
    for ansicht, richtung in (("vorne", (0, 0, 1)), ("oben", (0, 1, 0)), ("seite", (1, 0, 0))):
        try:
            cq.exporters.export(gesamt, str(z / f"ansicht-{ansicht}.svg"), exportType="SVG",
                                opt={"projectionDir": richtung, "showHidden": False, "width": 900, "height": 600, "marginLeft": 20, "marginTop": 20, "strokeWidth": -1})
            merke(z / f"ansicht-{ansicht}.svg", "SVG (Ansicht)")
        except Exception as e:
            fehler.append({"teil": 0, "name": f"SVG {ansicht}", "fehler": str(e)[:160]})
    bb = gesamt.BoundingBox()
    try:
        hoehe = (bb.ymin + bb.ymax) / 2
        ebene = cq.Face.makePlane(basePnt=cq.Vector(bb.center.x, hoehe, bb.center.z), dir=cq.Vector(0, 1, 0), length=bb.xlen * 3 + 10, width=bb.zlen * 3 + 10)
        cut = gesamt.intersect(ebene)
        if cut.Faces():
            # In die XY-Ebene drehen, damit DXF eine flache Zeichnung bekommt
            flach = cut.rotate(cq.Vector(0, 0, 0), cq.Vector(1, 0, 0), 90).translate(cq.Vector(0, 0, 0))
            cq.exporters.export(cq.Workplane("XY").add(flach), str(z / "schnitt-mitte.dxf"), exportType="DXF")
            merke(z / "schnitt-mitte.dxf", "DXF (Schnitt halbe Höhe)")
    except Exception as e:
        fehler.append({"teil": 0, "name": "DXF-Schnitt", "fehler": str(e)[:160]})
    # Stückliste mit Volumen und Masse
    masse_summe, annahmen = 0.0, 0
    for i, tname, t, s in formen:
        key, w, annahme = werkstoff(t)
        annahmen += 1 if annahme else 0
        vol_mm3 = max(0.0, s.Volume())
        masse = vol_mm3 * 1e-9 * w["dichte"]
        masse_summe += masse
        b = s.BoundingBox()
        stueck.append({"nr": i + 1, "name": tname, "form": t.get("form"), "werkstoff": w["name"], "werkstoff_annahme": annahme,
                       "masse_mm": [round(b.xlen, 2), round(b.ylen, 2), round(b.zlen, 2)], "volumen_cm3": round(vol_mm3 / 1000, 3), "masse_kg": round(masse, 4)})
    with open(ordner / "export" / "stueckliste.csv", "w", encoding="utf-8") as f:
        f.write("Nr;Name;Form;Werkstoff;Werkstoff angenommen;Länge mm;Höhe mm;Breite mm;Volumen cm³;Masse kg\n")
        for r in stueck:
            f.write(";".join(str(x).replace(";", ",") for x in [r["nr"], r["name"], r["form"], r["werkstoff"], "ja" if r["werkstoff_annahme"] else "nein", *r["masse_mm"], r["volumen_cm3"], r["masse_kg"]]) + "\n")
    merke(ordner / "export" / "stueckliste.csv", "CSV (Stückliste)")
    pruef = pruefen(formen, local_part, opt)
    pruef["werkstoff_annahmen"] = annahmen
    pruef["dauer_s"] = round(time.time() - t0, 1)
    ergebnis = {
        "ok": True, "befehl": "bauen", "titel": titel, "teile_geplant": len(teile), "teile_gebaut": len(formen), "fehler": fehler[:40],
        "abmessungen_mm": [round(bb.xlen, 1), round(bb.ylen, 1), round(bb.zlen, 1)], "masse_kg": round(masse_summe, 3),
        "dateien": dateien, "stueckliste": stueck[:1200], "pruefung": pruef, "kern": "CadQuery " + cq.__version__ + " / OpenCascade",
        "einheit": "mm", "freigabe": False,
    }
    (ordner / "export" / "pruefbericht.json").write_text(json.dumps({k: v for k, v in ergebnis.items() if k != "stueckliste"}, ensure_ascii=False, indent=1), encoding="utf-8")
    return ergebnis

def netz_schreiben(formen, obj_pfad, ply_pfad):
    verts, tris = [], []
    for _, _, _, s in formen:
        v, t = s.tessellate(0.5, 0.3)
        off = len(verts)
        verts.extend((p.x, p.y, p.z) for p in v)
        tris.extend((a + off, b + off, c + off) for a, b, c in t)
    with open(obj_pfad, "w") as f:
        f.write("# Friday 3D-Engine, Einheit mm\n")
        for x, y, z in verts: f.write(f"v {x:.4f} {y:.4f} {z:.4f}\n")
        for a, b, c in tris: f.write(f"f {a+1} {b+1} {c+1}\n")
    with open(ply_pfad, "w") as f:
        f.write(f"ply\nformat ascii 1.0\ncomment Friday 3D-Engine mm\nelement vertex {len(verts)}\nproperty float x\nproperty float y\nproperty float z\nelement face {len(tris)}\nproperty list uchar int vertex_indices\nend_header\n")
        for x, y, z in verts: f.write(f"{x:.4f} {y:.4f} {z:.4f}\n")
        for a, b, c in tris: f.write(f"3 {a} {b} {c}\n")

def pruefen(formen, local_part, opt):
    """Echte Geometrieprüfungen mit OpenCascade: Gültigkeit, Maßhaltigkeit, Überschneidungen."""
    gueltig, ungueltig = 0, []
    mass_ok, mass_abw = 0, []
    for i, tname, t, s in formen:
        try:
            ok = s.isValid() and s.Volume() > 0
        except Exception:
            ok = False
        if ok: gueltig += 1
        else: ungueltig.append({"teil": i + 1, "name": tname})
        soll = soll_masse(t)
        if soll:
            try:
                b = local_part(t).scale(MM).BoundingBox()
                ist = sorted([b.xlen, b.ylen, b.zlen])
                abw = max(abs(a - c) for a, c in zip(ist, sorted(soll)))
                if abw <= 0.1: mass_ok += 1
                else: mass_abw.append({"teil": i + 1, "name": tname, "soll_mm": sorted(soll), "ist_mm": [round(x, 2) for x in ist], "abweichung_mm": round(abw, 3)})
            except Exception:
                pass
    # Überschneidungen: erst Hüllquader, dann echtes Schnittvolumen (zeitbegrenzt)
    grenze = float(opt.get("zeit_kollision", 60))
    boxen = [(i, n, s, s.BoundingBox()) for i, n, _, s in formen]
    kandidaten = []
    for a in range(len(boxen)):
        for b in range(a + 1, len(boxen)):
            A, B = boxen[a][3], boxen[b][3]
            if A.xmin <= B.xmax and B.xmin <= A.xmax and A.ymin <= B.ymax and B.ymin <= A.ymax and A.zmin <= B.zmax and B.zmin <= A.zmax:
                kandidaten.append((a, b))
    start, geprueft, treffer = time.time(), 0, []
    for a, b in kandidaten:
        if time.time() - start > grenze: break
        geprueft += 1
        try:
            v = boxen[a][2].intersect(boxen[b][2]).Volume()
        except Exception:
            continue
        if v > 1.0:  # mehr als 1 mm³
            treffer.append({"a": boxen[a][0] + 1, "b": boxen[b][0] + 1, "namen": [boxen[a][1], boxen[b][1]], "volumen_mm3": round(v, 1)})
    treffer.sort(key=lambda x: -x["volumen_mm3"])
    return {
        "geometrie": {"gueltig": gueltig, "ungueltig": ungueltig[:50], "von": len(formen)},
        "masshaltigkeit": {"ok": mass_ok, "abweichungen": mass_abw[:50], "toleranz_mm": 0.1},
        "ueberschneidungen": {"paare_huellquader": len(kandidaten), "geprueft": geprueft, "vollstaendig": geprueft == len(kandidaten), "treffer": len(treffer), "groesste": treffer[:25],
                              "hinweis": "Überschneidungen sind bei zusammengesteckten Bauteilen oft gewollt (z. B. Rad in Achse). Sie zeigen, wo Teile ineinander ragen."},
        "freigabe": False,
        "hinweis": "Rechnerische Prüfung der Geometrie. Keine Freigabe für sicherheitskritische Bauteile.",
    }

def soll_masse(t):
    f = str(t.get("form") or "").lower()
    try:
        if f == "box":
            return [float(x) * MM for x in t["groesse"]]
        if f == "kugel":
            d = 2 * float(t.get("radius", 0.5)) * MM
            return [d, d, d]
        if f == "zylinder":
            r = max(float(t.get("radius", 0.25)), float(t.get("radius2") if t.get("radius2") is not None else t.get("radius", 0.25)))
            return [2 * r * MM, 2 * r * MM, float(t.get("hoehe", 1)) * MM]
    except Exception:
        return None
    return None

# ---------------------------------------------------------------- FEM (Gmsh + CalculiX)
def ccx_pfad():
    for p in (Path(sys.executable).parent / "ccx", Path(sys.executable).parent / "ccx_2.24", shutil.which("ccx")):
        if p and Path(p).exists(): return str(p)
    for p in sorted(Path(sys.executable).parent.glob("ccx*")):
        return str(p)
    return None

def fem_rechnen(shape_mm, w, kraft_n, arbeitsordner, feinheit=25):
    """Kragarm: Ende mit kleinster Koordinate der längsten Achse fest, Kraft verteilt aufs andere Ende, quer nach unten."""
    import gmsh
    ccx = ccx_pfad()
    if not ccx: raise RuntimeError("CalculiX (ccx) ist nicht installiert.")
    arbeitsordner.mkdir(parents=True, exist_ok=True)
    step = arbeitsordner / "teil.step"
    import cadquery as cq
    cq.exporters.export(shape_mm, str(step), exportType="STEP")
    bb = shape_mm.BoundingBox()
    laengen = [bb.xlen, bb.ylen, bb.zlen]
    achse = laengen.index(max(laengen))
    last = 1 if achse != 1 else 0  # Kraft quer: nach unten (-y), bei senkrechten Teilen in -x
    gmsh.initialize(["-v", "0"])
    try:
        gmsh.option.setNumber("General.Terminal", 0)
        gmsh.model.occ.importShapes(str(step)); gmsh.model.occ.synchronize()
        h = max(laengen) / feinheit
        gmsh.option.setNumber("Mesh.MeshSizeMax", h)
        gmsh.option.setNumber("Mesh.MeshSizeMin", h / 4)
        gmsh.option.setNumber("Mesh.ElementOrder", 2)
        gmsh.option.setNumber("Mesh.HighOrderOptimize", 1)
        gmsh.model.mesh.generate(3)
        tags, coords, _ = gmsh.model.mesh.getNodes()
        etypes, etags, enodes = gmsh.model.mesh.getElements(3)
    finally:
        gmsh.finalize()
    if 11 not in list(etypes): raise RuntimeError("Gmsh hat kein Tetraeder-Netz erzeugt.")
    k = list(etypes).index(11)
    el = list(enodes[k].reshape(-1, 10)) if hasattr(enodes[k], "reshape") else [enodes[k][i:i+10] for i in range(0, len(enodes[k]), 10)]
    benutzt = set(int(n) for e in el for n in e)
    xyz = {int(t): (coords[3*i], coords[3*i+1], coords[3*i+2]) for i, t in enumerate(tags) if int(t) in benutzt}
    if len(xyz) > 400000: raise RuntimeError("Netz zu groß für eine schnelle Berechnung.")
    lo = min(p[achse] for p in xyz.values()); hi = max(p[achse] for p in xyz.values())
    # Einspann- und Lastzone: mindestens 1 % der Länge, so weit vergrößern (max. 10 %), bis genug Knoten drin sind –
    # sonst würde eine spitze Kante punktförmig gehalten und die Spannung dort unsinnig hoch.
    L = hi - lo
    quer = [a for a in range(3) if a != achse]
    breite = [max(p[a] for p in xyz.values()) - min(p[a] for p in xyz.values()) for a in quer]
    def flaechig(knoten):
        # Zone muss mindestens 30 % des Querschnitts überdecken (keine Spitze/Kante)
        if len(knoten) < 6: return False
        return all((max(xyz[n][a] for n in knoten) - min(xyz[n][a] for n in knoten)) >= 0.3 * b for a, b in zip(quer, breite))
    for anteil in (0.01, 0.02, 0.04, 0.07, 0.10):
        tol = L * anteil
        fest = [n for n, p in xyz.items() if p[achse] <= lo + tol]
        lastk = [n for n, p in xyz.items() if p[achse] >= hi - tol]
        if flaechig(fest) and flaechig(lastk): break
    if not fest or not lastk: raise RuntimeError("Einspannung oder Lastfläche nicht gefunden.")
    innen_lo, innen_hi = lo + 0.1 * L, hi - 0.1 * L
    mitte = {}
    for i, e in enumerate(el):
        mitte[i + 1] = sum(xyz[int(n)][achse] for n in e[:4]) / 4
    inp = arbeitsordner / "fem.inp"
    with open(inp, "w") as f:
        f.write("*HEADING\nFriday 3D-Engine Kragarm\n*NODE, NSET=NALL\n")
        for n, (x, y, z) in xyz.items(): f.write(f"{n},{x:.6f},{y:.6f},{z:.6f}\n")
        f.write("*ELEMENT, TYPE=C3D10, ELSET=EALL\n")
        for i, e in enumerate(el):
            e = [int(x) for x in e]
            e = e[:8] + [e[9], e[8]]  # Gmsh- -> CalculiX-Knotenreihenfolge
            f.write(f"{i+1}," + ",".join(map(str, e)) + "\n")
        f.write("*NSET, NSET=FEST\n" + "\n".join(f"{n}," for n in fest) + "\n")
        f.write(f"*MATERIAL, NAME=M\n*ELASTIC\n{w['E']},{w['nu']}\n*SOLID SECTION, ELSET=EALL, MATERIAL=M\n")
        f.write("*BOUNDARY\nFEST,1,3,0\n*STEP\n*STATIC\n*CLOAD\n")
        anteil = -abs(kraft_n) / len(lastk)
        for n in lastk: f.write(f"{n},{last+1},{anteil:.8g}\n")
        f.write("*NODE PRINT, NSET=NALL\nU\n*EL PRINT, ELSET=EALL\nS\n*NODE FILE\nU\n*EL FILE\nS\n*END STEP\n")
    t0 = time.time()
    r = subprocess.run([ccx, "-i", "fem"], cwd=arbeitsordner, capture_output=True, text=True, timeout=900, env={**os.environ, "OMP_NUM_THREADS": "4"})
    dat = arbeitsordner / "fem.dat"
    if r.returncode != 0 or not dat.exists() or "*ERROR" in r.stdout:
        raise RuntimeError("CalculiX meldet einen Fehler: " + (re.findall(r"\*ERROR.*", r.stdout) or [r.stdout[-300:]])[0][:300])
    umax, smax, sinnen, modus = 0.0, 0.0, 0.0, None
    for zeile in dat.read_text(errors="ignore").splitlines():
        z = zeile.strip().lower()
        if z.startswith("displacements"): modus = "u"; continue
        if z.startswith("stresses"): modus = "s"; continue
        teile = zeile.split()
        if not teile: continue
        try:
            werte = [float(x) for x in teile]
        except ValueError:
            continue
        if modus == "u" and len(werte) == 4:
            umax = max(umax, math.sqrt(werte[1]**2 + werte[2]**2 + werte[3]**2))
        elif modus == "s" and len(werte) == 8:
            sx, sy, sz, txy, txz, tyz = werte[2:8]
            vm = math.sqrt(0.5*((sx-sy)**2 + (sy-sz)**2 + (sz-sx)**2) + 3*(txy**2 + txz**2 + tyz**2))
            smax = max(smax, vm)
            if innen_lo <= mitte.get(int(werte[0]), lo) <= innen_hi: sinnen = max(sinnen, vm)
    return {"knoten": len(xyz), "elemente": len(el), "elementtyp": "C3D10 (quadratische Tetraeder)", "feste_knoten": len(fest), "lastknoten": len(lastk),
            "achse": "xyz"[achse], "lastrichtung": "-" + "xyz"[last], "laenge_mm": round(hi - lo, 2),
            "zone_mm": round(tol, 2), "max_verschiebung_mm": round(umax, 5), "max_vergleichsspannung_mpa": round(sinnen or smax, 3),
            "spitze_gesamt_mpa": round(smax, 3), "rechenzeit_s": round(time.time() - t0, 1)}

def pruefrechnung(arbeitsordner):
    """Validierung: Stahl-Kragarm 1000x100x100 mm, 10 kN – FEM gegen Balkentheorie (Euler-Bernoulli)."""
    import cadquery as cq
    w = WERKSTOFFE["stahl"]
    balken = cq.Solid.makeBox(1000, 100, 100)
    r = fem_rechnen(balken, w, 10000, arbeitsordner, feinheit=40)
    I = 100 * 100**3 / 12
    d_ana = 10000 * 1000**3 / (3 * w["E"] * I)
    s_ana = 10000 * 900 * 50 / I  # Biegespannung bei 10 % Länge (Beginn des ausgewerteten Bereichs)
    abw = abs(r["max_verschiebung_mm"] - d_ana) / d_ana * 100
    return {"fall": "Stahl-Kragarm 1000×100×100 mm, 10 kN am Ende", "fem_mm": r["max_verschiebung_mm"], "theorie_mm": round(d_ana, 4),
            "abweichung_prozent": round(abw, 2), "theorie_spannung_mpa": round(s_ana, 1), "fem_spannung_mpa": r["max_vergleichsspannung_mpa"], "spannung_abweichung_prozent": round(abs(r["max_vergleichsspannung_mpa"] - s_ana) / s_ana * 100, 1),
            "bestanden": abw < 5, "hinweis": "Kleine Abweichung ist normal (Schubverformung, Lasteinleitung)."}

def fem(ordner, opt):
    from worker import make_part
    plan, teile = lade_teile(ordner)
    nr = int(opt.get("teil") or 0)
    if nr < 1 or nr > len(teile): raise ValueError(f"Bauteil-Nummer 1 bis {len(teile)} angeben.")
    t = teile[nr - 1]
    kraft = float(opt.get("kraft_n") or 1000)
    if not (0 < kraft <= 1e7): raise ValueError("Kraft muss zwischen 0 und 10 MN liegen.")
    key, w, annahme = werkstoff(t)
    if not w.get("re"): raise ValueError(f"Für {w['name']} rechnet Friday keine Festigkeit (spröde oder gummiartig, kein linear-elastischer Stahlbau-Fall).")
    shape = make_part(t).scale(MM)
    arbeit = ordner / "simulation" / f"fem-teil{nr:04d}-{int(time.time())}"
    pruef = pruefrechnung(arbeit / "pruefrechnung")
    if not pruef["bestanden"]:
        raise RuntimeError(f"Prüfrechnung nicht bestanden ({pruef['abweichung_prozent']} % Abweichung) – Ergebnis wird nicht gemeldet.")
    r = fem_rechnen(shape, w, kraft, arbeit)
    sf = (w["re"] / r["max_vergleichsspannung_mpa"]) if r["max_vergleichsspannung_mpa"] > 0 else None
    ergebnis = {"ok": True, "befehl": "fem", "programm": "Gmsh + CalculiX", "teil": nr, "name": t.get("name") or f"Bauteil {nr}",
                "werkstoff": w["name"], "werkstoff_annahme": annahme, "streckgrenze_mpa": w["re"], "kraft_n": kraft, "lastfall": "Kragarm (ein Ende fest, Kraft am anderen Ende quer)", "spannung_bereich": "10–90 % der Länge (ohne örtliche Spitzen an Einspannung und Lastfläche)",
                **r, "sicherheit_gegen_fliessen": round(sf, 2) if sf else None, "pruefrechnung": pruef, "ordner": str(arbeit.relative_to(ordner)),
                "freigabe": False, "hinweis": "Vereinfachter linear-elastischer Lastfall. Spannungen gelten an den Integrationspunkten (an der Oberfläche etwas höher, an Einspannung/Lastfläche örtlich verfälscht). Keine Bauteilfreigabe."}
    (arbeit / "ergebnis.json").write_text(json.dumps(ergebnis, ensure_ascii=False, indent=1), encoding="utf-8")
    return ergebnis

# ---------------------------------------------------------------- Netz (PyMeshLab)
def netz(ordner, opt):
    import pymeshlab
    stl = next((ordner / "modell").glob("*.stl"), None)
    if not stl: raise ValueError("Erst das Modell berechnen (STL fehlt).")
    ms = pymeshlab.MeshSet(); ms.load_new_mesh(str(stl))
    def mess():
        topo = ms.get_topological_measures()
        try: geo = ms.get_geometric_measures()
        except Exception: geo = {}
        m = ms.current_mesh()
        return {"punkte": m.vertex_number(), "dreiecke": m.face_number(), "offene_kanten": int(topo.get("boundary_edges", -1)),
                "teile_zusammenhaengend": int(topo.get("connected_components_number", -1)), "nicht_mannigfaltige_kanten": int(topo.get("non_two_manifold_edges", -1)),
                "loecher": int(topo.get("number_holes", topo.get("holes_number", -1))), "flaeche_mm2": round(float(geo.get("surface_area", 0) or 0), 1)}
    vorher = mess()
    schritte = []
    for filt, kw in (("meshing_remove_duplicate_vertices", {}), ("meshing_remove_duplicate_faces", {}), ("meshing_remove_null_faces", {}),
                     ("meshing_repair_non_manifold_edges", {}), ("meshing_close_holes", {"maxholesize": 60})):
        try:
            getattr(ms, filt)(**kw); schritte.append(filt)
        except Exception as e:
            schritte.append(f"{filt}: übersprungen ({str(e)[:60]})")
    nachher = mess()
    ziel = ordner / "modell" / (stl.stem + "-repariert.stl")
    ms.save_current_mesh(str(ziel))
    ply = ordner / "modell" / (stl.stem + "-repariert.ply"); ms.save_current_mesh(str(ply), binary=True)
    return {"ok": True, "befehl": "netz", "programm": "MeshLab (PyMeshLab " + paket_version("pymeshlab") + ")", "vorher": vorher, "nachher": nachher, "schritte": schritte,
            "dateien": [{"datei": str(ziel.relative_to(ordner)), "format": "STL (repariert)", "bytes": ziel.stat().st_size, "programm": "MeshLab"},
                        {"datei": str(ply.relative_to(ordner)), "format": "PLY (repariert)", "bytes": ply.stat().st_size, "programm": "MeshLab"}]}

# ---------------------------------------------------------------- OpenSCAD-Gegenprobe
def scad_teil(t):
    f = str(t.get("form") or "").lower()
    rx, ry, rz = [float(x or 0) for x in (t.get("drehung") or [0, 0, 0])][:3] if isinstance(t.get("drehung"), list) and len(t["drehung"]) == 3 else (0, 0, 0)
    pos = [float(x) * MM for x in (t.get("pos") or [0, 0, 0])]
    rot = f"rotate([{rx},0,0]) rotate([0,{ry},0]) rotate([0,0,{rz}])"
    if f == "box":
        sx, sy, sz = [float(x) * MM for x in t["groesse"]]
        return f"translate([{pos[0]},{pos[1]},{pos[2]}]) {rot} cube([{sx},{sy},{sz}], center=true);"
    if f == "kugel":
        return f"translate([{pos[0]},{pos[1]},{pos[2]}]) {rot} sphere(r={float(t.get('radius',0.5))*MM}, $fn=48);"
    if f == "zylinder":
        r1 = float(t.get("radius", 0.25)) * MM; r2 = float(t.get("radius2")) * MM if t.get("radius2") is not None else r1
        h = float(t.get("hoehe", 1)) * MM; a = str(t.get("achse", "y")).lower()
        if a == "x": r1, r2 = r2, r1
        ausr = {"x": "rotate([0,90,0])", "y": "rotate([-90,0,0])", "z": ""}[a]
        return f"translate([{pos[0]},{pos[1]},{pos[2]}]) {rot} {ausr} translate([0,0,{-h/2}]) cylinder(h={h}, r1={r1}, r2={r2}, $fn=48);"
    if f == "profil":
        pts = [[float(p[0]) * MM, float(p[1]) * MM] for p in t["punkte2d"]]; b = float(t.get("breite", 0.1)) * MM
        return f"translate([0,0,{pos[2]}]) {rot} translate([0,0,{-b/2}]) linear_extrude(height={b}) polygon({json.dumps(pts)});"
    if f == "flaeche":
        pts = [[float(p[0]) * MM, float(p[1]) * MM] for p in t["punkte2d"]]; d = float(t.get("dicke", 0.05)) * MM
        return f"translate([{pos[0]},{pos[1]},{pos[2]}]) {rot} rotate([90,0,0]) translate([0,0,{-d/2}]) linear_extrude(height={d}) polygon({json.dumps(pts)});"
    if f == "rohr":
        r = float(t.get("dicke", 0.05)) * MM / 2; pts = [[float(c) * MM for c in p] for p in t["punkte"]]
        return "\n".join(f"hull(){{translate({json.dumps(a)}) sphere(r={r},$fn=16); translate({json.dumps(b)}) sphere(r={r},$fn=16);}}" for a, b in zip(pts, pts[1:]))
    return None

def openscad(ordner, opt):
    prog = opt.get("programm")
    if not prog or not Path(prog).exists(): raise ValueError("OpenSCAD ist nicht installiert.")
    plan, teile = lade_teile(ordner)
    zeilen = ["// Friday 3D-Engine – automatisch aus dem Friday-Bauplan erzeugt, Einheit mm", "union() {"]
    for t in teile:
        try:
            s = scad_teil(t)
            if s: zeilen.append("  " + s)
        except Exception:
            pass
    zeilen.append("}")
    scad = ordner / "modell" / "openscad-gegenprobe.scad"; scad.parent.mkdir(exist_ok=True)
    scad.write_text("\n".join(zeilen), encoding="utf-8")
    out = ordner / "modell" / "openscad-gegenprobe.stl"
    t0 = time.time()
    r = subprocess.run([prog, "--backend=Manifold", "-o", str(out), str(scad)], capture_output=True, text=True, timeout=600)
    if r.returncode != 0 or not out.exists():
        r = subprocess.run([prog, "-o", str(out), str(scad)], capture_output=True, text=True, timeout=900)
    if r.returncode != 0 or not out.exists(): raise RuntimeError("OpenSCAD-Fehler: " + (r.stderr or r.stdout)[-300:])
    import trimesh
    m = trimesh.load(str(out), force="mesh")
    ext = [round(float(x), 1) for x in m.extents]
    cad = None
    try:
        bericht = json.loads((ordner / "export" / "pruefbericht.json").read_text(encoding="utf-8"))
        cad = bericht.get("abmessungen_mm")
    except Exception:
        pass
    abw = round(max(abs(a - b) for a, b in zip(ext, cad)), 2) if cad else None
    return {"ok": True, "befehl": "openscad", "programm": "OpenSCAD", "rechenzeit_s": round(time.time() - t0, 1), "abmessungen_mm": ext, "cad_abmessungen_mm": cad,
            "abweichung_mm": abw, "gegenprobe_ok": (abw is not None and abw <= 1.0), "volumen_cm3": round(float(m.volume) / 1000, 2) if m.is_volume else None,
            "dateien": [{"datei": str(scad.relative_to(ordner)), "format": "SCAD (OpenSCAD nativ)", "bytes": scad.stat().st_size, "programm": "OpenSCAD"},
                        {"datei": str(out.relative_to(ordner)), "format": "STL (OpenSCAD)", "bytes": out.stat().st_size, "programm": "OpenSCAD"}]}

# ---------------------------------------------------------------- 3D-Druck (PrusaSlicer)
def slicen(ordner, opt):
    prog = opt.get("programm")
    if not prog or not Path(prog).exists(): raise ValueError("PrusaSlicer ist nicht installiert.")
    import cadquery as cq
    from worker import make_part
    plan, teile = lade_teile(ordner)
    formen = []
    for t in teile:
        try: formen.append(make_part(t).scale(MM))
        except Exception: pass
    if not formen: raise ValueError("Keine druckbaren Bauteile.")
    ziel = float(opt.get("max_mm") or 180)
    ges = cq.Compound.makeCompound(formen)
    bb = ges.BoundingBox()
    massstab = min(1.0, ziel / max(bb.xlen, bb.ylen, bb.zlen))
    druck = ordner / "export" / "druck"; druck.mkdir(parents=True, exist_ok=True)
    stl = druck / "druckmodell.stl"
    # Druckbett: y (oben in Friday) wird zu z (oben im Drucker)
    gedreht = ges.rotate(cq.Vector(0, 0, 0), cq.Vector(1, 0, 0), 90).scale(massstab)
    cq.exporters.export(gedreht, str(stl), exportType="STL", tolerance=0.05, angularTolerance=0.1)
    gcode = druck / "druckmodell.gcode"
    t0 = time.time()
    befehl = [prog, "--export-gcode", "--center", "100,100", "--layer-height", str(float(opt.get("schicht_mm") or 0.2)), "--fill-density", f"{int(opt.get('fuellung') or 15)}%", "--support-material", "--output", str(gcode), str(stl)]
    r = subprocess.run(befehl, capture_output=True, text=True, timeout=900)
    if r.returncode != 0 or not gcode.exists(): raise RuntimeError("PrusaSlicer-Fehler: " + (r.stderr or r.stdout)[-400:])
    zeit = filament_mm = filament_cm3 = filament_g = None
    with open(gcode, errors="ignore") as f:
        for z in f:
            if not z.startswith(";"): continue
            if "estimated printing time (normal mode)" in z: zeit = z.split("=", 1)[1].strip()
            elif z.startswith("; filament used [mm]"): filament_mm = z.split("=", 1)[1].strip()
            elif z.startswith("; filament used [cm3]"): filament_cm3 = z.split("=", 1)[1].strip()
            elif z.startswith("; filament used [g]"): filament_g = z.split("=", 1)[1].strip()
    return {"ok": True, "befehl": "slicen", "programm": "PrusaSlicer", "rechenzeit_s": round(time.time() - t0, 1), "massstab": round(massstab, 5),
            "druckgroesse_mm": [round(bb.xlen * massstab, 1), round(bb.zlen * massstab, 1), round(bb.ylen * massstab, 1)],
            "druckzeit": zeit, "filament_mm": filament_mm, "filament_cm3": filament_cm3, "filament_g": filament_g,
            "profil": "PrusaSlicer-Standardprofil (kein Druckerprofil gewählt) – Werte sind Richtwerte",
            "dateien": [{"datei": str(stl.relative_to(ordner)), "format": "STL (druckfertig skaliert)", "bytes": stl.stat().st_size, "programm": "CadQuery"},
                        {"datei": str(gcode.relative_to(ordner)), "format": "G-Code", "bytes": gcode.stat().st_size, "programm": "PrusaSlicer"}]}

def paket_version(name):
    try:
        from importlib.metadata import version
        return version(name)
    except Exception:
        return "?"

def pakete():
    out = {"python": sys.version.split()[0]}
    for mod in ("cadquery", "build123d", "gmsh", "pymeshlab", "trimesh", "OCP"):
        try:
            m = __import__(mod); out[mod] = getattr(m, "__version__", None) or (paket_version(mod) if mod != "OCP" else "ok")
        except ModuleNotFoundError:
            out[mod] = None
        except Exception as e:
            out[mod] = "fehler: " + str(e)[:80]  # installiert, aber nicht ladbar
    # Zusatz-Pakete der 70er-Liste (v2.9.0): nur nachsehen, ob sie da sind – nicht laden (schnell)
    import importlib.util
    for mod in ("openseespy", "jsbsim", "mujoco", "open3d", "CoolProp", "ifcopenshell", "ladybug"):
        try:
            out[mod] = "ok" if importlib.util.find_spec(mod) else None
        except Exception:
            out[mod] = None
    out["ccx"] = ccx_pfad()
    if out["ccx"]:
        try:
            v = re.search(r"Version\s+([0-9.]+)", subprocess.run([out["ccx"], "-v"], capture_output=True, text=True, timeout=20).stdout)
            out["ccx_version"] = v.group(1) if v else None
        except Exception:
            out["ccx_version"] = None
    return {"ok": True, "befehl": "pakete", "pakete": out}

def main():
    if len(sys.argv) < 2: ausgabe({"ok": False, "error": "Befehl fehlt."}, 2)
    befehl = sys.argv[1]
    if befehl == "pakete": ausgabe(pakete())
    if befehl == "pruefrechnung":
        ordner = Path(tempfile.mkdtemp(prefix="friday-fem-"))
        ausgabe({"ok": True, **pruefrechnung(ordner)})
    ordner = projekt_ordner(sys.argv[2] if len(sys.argv) > 2 else "")
    opt = json.loads(sys.argv[3]) if len(sys.argv) > 3 and sys.argv[3] else {}
    fn = {"bauen": bauen, "fem": fem, "netz": netz, "openscad": openscad, "slicen": slicen}.get(befehl)
    if not fn: ausgabe({"ok": False, "error": "Unbekannter Befehl."}, 2)
    ausgabe(fn(ordner, opt))

if __name__ == "__main__":
    try:
        main()
    except SystemExit:
        raise
    except Exception as e:
        ausgabe({"ok": False, "error": str(e)[:400]}, 2)
