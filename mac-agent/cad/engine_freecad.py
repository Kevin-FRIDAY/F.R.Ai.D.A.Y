"""Friday 3D-Engine: läuft IN FreeCAD (freecadcmd engine_freecad.py), Pfade über Umgebungsvariablen
FRIDAY_STEP (Eingabe) und FRIDAY_ZIEL (Ordner). STEP -> FreeCAD-Dokument (.FCStd) + IGES + Prüfung mit FreeCAD-Kern."""
import os, json
erg = {"ok": True, "dateien": [], "fehler": []}
try:
    import FreeCAD, Part
    erg["programm"] = "FreeCAD " + ".".join(FreeCAD.Version()[:3])
    step, ziel = os.environ["FRIDAY_STEP"], os.environ["FRIDAY_ZIEL"]
    os.makedirs(ziel, exist_ok=True)
    name = os.path.splitext(os.path.basename(step))[0]
    form = Part.read(step)
    doc = FreeCAD.newDocument("Friday")
    obj = doc.addObject("Part::Feature", "Konstruktion"); obj.Shape = form
    doc.recompute()
    erg["volumen_cm3"] = round(form.Volume / 1000, 2)
    bb = form.BoundBox
    erg["abmessungen_mm"] = [round(bb.XLength, 1), round(bb.YLength, 1), round(bb.ZLength, 1)]
    erg["koerper"] = len(form.Solids)
    erg["gueltig"] = bool(form.isValid())
    p = os.path.join(ziel, name + ".FCStd"); doc.saveAs(p)
    erg["dateien"].append({"pfad": p, "format": "FCStd (FreeCAD nativ)", "bytes": os.path.getsize(p)})
    p = os.path.join(ziel, name + "-freecad.iges"); form.exportIges(p)
    erg["dateien"].append({"pfad": p, "format": "IGES (FreeCAD)", "bytes": os.path.getsize(p)})
except Exception as e:
    erg = {"ok": False, "error": str(e)[:300]}
print("FRIDAY_JSON" + json.dumps(erg, ensure_ascii=False))
