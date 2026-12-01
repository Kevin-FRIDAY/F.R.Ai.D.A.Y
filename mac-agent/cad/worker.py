#!/usr/bin/env python3
"""Friday local CAD worker: validated Friday build-plan JSON -> STEP + STL via CadQuery/OCCT."""
import json, math, os, re, sys
from pathlib import Path
import cadquery as cq

MAX_PARTS = 1200
MAX_COORD = 500.0
SAFE_NAME = re.compile(r"[^A-Za-z0-9._-]+")

def vec3(v, default=(0.0, 0.0, 0.0)):
    if not isinstance(v, list) or len(v) != 3:
        return cq.Vector(*default)
    nums = [float(x) for x in v]
    if not all(math.isfinite(x) and abs(x) <= MAX_COORD for x in nums):
        raise ValueError("Koordinate außerhalb des erlaubten Bereichs")
    return cq.Vector(*nums)

def positive(v, default, maximum=MAX_COORD, allow_zero=False):
    n = float(v if v is not None else default)
    if not math.isfinite(n) or n < 0 or (n == 0 and not allow_zero) or n > maximum:
        raise ValueError("Ungültiges oder zu großes Maß")
    return n

def rotation(p):
    """Friday-Drehung [x, y, z] in Grad wie three.js (Euler XYZ): erst z, dann y, dann x."""
    d = p.get("drehung")
    if not isinstance(d, list) or len(d) != 3:
        return (0.0, 0.0, 0.0)
    vals = [float(x or 0) for x in d]
    if not all(math.isfinite(x) and abs(x) <= 3600 for x in vals):
        raise ValueError("Ungültige Drehung")
    return tuple(vals)

def place(shape, p, pos):
    """Lokal (um den Ursprung) gebautes Teil drehen und an seine Position schieben."""
    rx, ry, rz = rotation(p)
    o = cq.Vector(0, 0, 0)
    if rz: shape = shape.rotate(o, cq.Vector(0, 0, 1), rz)
    if ry: shape = shape.rotate(o, cq.Vector(0, 1, 0), ry)
    if rx: shape = shape.rotate(o, cq.Vector(1, 0, 0), rx)
    return shape.translate(pos)

def local_part(p):
    form = str(p.get("form", "")).lower()
    if form == "box":
        size = p.get("groesse")
        if not isinstance(size, list) or len(size) != 3: raise ValueError("Quader ohne Maße")
        sx, sy, sz = [positive(x, 1, 100) for x in size]
        return cq.Workplane("XY").box(sx, sy, sz).val()
    if form == "zylinder":
        r1 = positive(p.get("radius"), 0.25, 50)
        h = positive(p.get("hoehe"), 1, 200)
        r2 = positive(p.get("radius2"), r1, 50, allow_zero=True) if p.get("radius2") is not None else r1
        axis = str(p.get("achse", "y")).lower()
        direction = {"x": cq.Vector(1,0,0), "y": cq.Vector(0,1,0), "z": cq.Vector(0,0,1)}.get(axis)
        if direction is None: raise ValueError("Ungültige Zylinderachse")
        # Wie in der Werkstatt-Ansicht: bei Achse x liegt "radius" am +x-Ende, sonst am Anfang der Achse.
        a, b = (r2, r1) if axis == "x" else (r1, r2)
        base = direction.multiply(-h / 2)
        return cq.Solid.makeCone(a, b, h, base, direction) if abs(a - b) > 1e-8 else cq.Solid.makeCylinder(a, h, base, direction)
    if form == "kugel":
        r = positive(p.get("radius"), 0.5, 50)
        return cq.Solid.makeSphere(r, cq.Vector(0, 0, 0))
    if form == "profil":
        pts = p.get("punkte2d")
        if not isinstance(pts,list) or len(pts)<3 or len(pts)>200: raise ValueError("Ungültiges Profil")
        width = positive(p.get("breite"), 0.1, 100)
        wire = cq.Workplane("XY").polyline([(coord(q[0]), coord(q[1])) for q in pts]).close()
        return wire.extrude(width).val().translate(cq.Vector(0, 0, -width / 2))
    if form == "flaeche":
        pts = p.get("punkte2d")
        if not isinstance(pts,list) or len(pts)<3 or len(pts)>200: raise ValueError("Ungültige Fläche")
        thick = positive(p.get("dicke"), 0.05, 100)
        # Draw in XZ and extrude symmetrically through Y.
        wire = cq.Workplane("XZ").polyline([(coord(q[0]), coord(q[1])) for q in pts]).close()
        return wire.extrude(thick/2, both=True).val()
    if form == "rohr":
        pts = p.get("punkte")
        if not isinstance(pts,list) or len(pts)<2 or len(pts)>200: raise ValueError("Ungültiger Rohrverlauf")
        radius = positive(p.get("dicke"), 0.05, 20)/2
        vectors = [vec3(q) for q in pts]
        solids=[]
        for a,b in zip(vectors,vectors[1:]):
            delta=b-a
            dx,dy,dz = delta.toTuple()
            length = math.sqrt(dx*dx+dy*dy+dz*dz)
            if length < 1e-6: continue
            direction = cq.Vector(dx/length,dy/length,dz/length)
            solids.append(cq.Solid.makeCylinder(radius,length,a,direction))
        if not solids: raise ValueError("Rohr hat keine Länge")
        return cq.Compound.makeCompound(solids)
    raise ValueError("Nicht unterstützte Bauteilform: "+form)

def coord(v):
    n = float(v)
    if not math.isfinite(n) or abs(n) > MAX_COORD: raise ValueError("Koordinate außerhalb des erlaubten Bereichs")
    return n

def make_part(p):
    form = str(p.get("form", "")).lower()
    shape = local_part(p)
    pos = vec3(p.get("pos"))
    # Wie in der Werkstatt: Rohre liegen absolut, Profile nur über pos.z, alle anderen am Mittelpunkt pos.
    if form == "rohr": pos = cq.Vector(0, 0, 0)
    elif form == "profil": pos = cq.Vector(0, 0, pos.z)
    return place(shape, p, pos)

def main(source):
    data=json.loads(Path(source).read_text(encoding="utf-8"))
    title=str(data.get("titel") or "Friday Konstruktion")[:100]
    steps=data.get("schritte")
    if not isinstance(steps,list): raise ValueError("Bauplan enthält keine Bauabschnitte")
    parts=[]
    for step in steps:
        for part in (step.get("teile") or []):
            if isinstance(part,dict): parts.append(part)
    if not parts or len(parts)>MAX_PARTS: raise ValueError("Bauteilzahl muss zwischen 1 und 1200 liegen")
    safe=SAFE_NAME.sub("-",title).strip("-._")[:70] or "Konstruktion"
    outdir=Path.home()/"Friday"/"Konstruktionen"
    outdir.mkdir(parents=True,exist_ok=True)
    assembly=cq.Assembly(name=safe)
    solids=[]
    errors=[]
    for index,p in enumerate(parts):
        try:
            shape=make_part(p)
            name=str(p.get("name") or f"Bauteil-{index+1}")[:80]
            assembly.add(shape,name=f"{index+1:04d}-{SAFE_NAME.sub('-',name)[:60]}")
            solids.append(shape)
        except Exception as exc:
            errors.append(f"{index+1}: {str(exc)[:120]}")
    if not solids: raise ValueError("Kein Bauteil konnte in CAD-Geometrie umgewandelt werden")
    compound=cq.Compound.makeCompound(solids)
    step_path=outdir/(safe+".step")
    stl_path=outdir/(safe+".stl")
    assembly.save(str(step_path), exportType="STEP")
    cq.exporters.export(compound,str(stl_path),exportType="STL",tolerance=0.15,angularTolerance=0.1)
    result={"ok":True,"titel":title,"teile_geplant":len(parts),"teile_exportiert":len(solids),"fehler":errors[:30],
            "step":str(step_path),"stl":str(stl_path),"kernel":"CadQuery / OpenCascade"}
    print(json.dumps(result,ensure_ascii=False))

if __name__=="__main__":
    try: main(sys.argv[1])
    except Exception as exc:
        print(json.dumps({"ok":False,"error":str(exc)[:300]},ensure_ascii=False))
        sys.exit(2)
