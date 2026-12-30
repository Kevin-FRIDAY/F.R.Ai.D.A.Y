"""Friday baut mit Blender (v7.3.0, Bauvideo-Daten seit v8.4.0).

Läuft IN Blender:  Blender -b --factory-startup --python blender_bau.py -- <plan.json> <zielordner>
(oder mit dem bpy-Modul: python blender_bau.py <plan.json> <zielordner>)

v8.4.0: zuerst eine Blaupause (eigene Szene), dann ein Bild pro Bauschritt, dann das fertige Bild –
jedes Bild steht sofort in <zielordner>/stand.json. Statt Bauteilen geht auch ein echtes 3D-Modell ("glb": Pfad).

Liest einen Friday-Bauplan (dieselben Bauteile wie die 3D-Werkstatt: box, zylinder, kugel, profil, flaeche, rohr),
baut daraus echte Blender-Objekte mit Materialien, stellt Sonne, Himmel und Kamera auf und speichert:
  <name>.jpg   fotorealistisches Bild (Eevee, sonst Cycles)
  <name>.glb   3D-Modell mit Materialien
  <name>.blend Blender-Datei zum Weiterbearbeiten
Ausgabe: eine JSON-Zeile mit FRIDAY_JSON-Präfix. Nur Daten aus dem Plan, kein Python aus dem Plan.
"""
import bpy, bmesh, json, math, os, sys, time
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from blender_blaupause import blaupause, gruppen_bilden, schritt_bilder  # noqa: E402  (v8.4.0)

MAX_TEILE = 3000
MAX_KOORD = 5000.0

args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:]
plan_pfad, ziel = args[0], args[1]
os.makedirs(ziel, exist_ok=True)
start = time.time()

# Gleiche Farben/Materialien wie dashboard/werkstatt.js (COLORS, echtesMaterial, MATS).
# Wert: (Farbe hex, Rauheit, Metall, Extra)
FARBEN = {
    "cyan": (0x4fd8ff, .32, .45), "weiss": (0xf2f6ff, .32, .45), "rot": (0xc8202e, .32, .45), "orange": (0xff7a1a, .32, .45),
    "gelb": (0xf5c518, .32, .45), "gruen": (0x2f8f55, .32, .45), "blau": (0x2457c5, .32, .45), "lila": (0x7d4bc9, .32, .45),
    "grau": (0x8d939b, .38, .55), "schwarz": (0x17191d, .82, 0), "chrom": (0xe8edf2, .12, 1), "braun": (0x8a5a32, .6, 0),
    "hellorange": (0xffc078, .32, .45), "alu": (0xc9ced4, .3, 1), "titan": (0x8e939b, .24, 1), "kupfer": (0xd08a5e, .22, 1),
    "gummi": (0x1d1f23, .92, 0), "solar": (0x0f1f4d, .16, .55), "ziegel": (0x7e2e1d, .78, 0), "holz": (0xb7864f, .74, 0),
}
MATS = {
    "putz": (0xf1ede6, .92, 0), "fassade": (0xe8e4dc, .88, 0), "beton": (0xa9a7a2, .9, 0), "decke": (0xf7f5f1, .95, 0),
    "parkett": (0xc69563, .55, 0), "fliesen": (0xdfe1e2, .35, 0), "fliesen_wand": (0xf4f5f5, .25, 0), "estrich": (0x9b9a95, .85, 0),
    "stein": (0xc9c4bb, .6, 0), "dach": (0x3b3f45, .8, 0), "solar": (0x102246, .18, .5), "rahmen": (0x3a3e44, .45, .3),
    "lack": (0xf5f4f1, .38, 0), "fuge": (0x8f949a, .6, 0), "sockel": (0x2b2d31, .7, 0), "spiegel": (0xdfe7ee, .02, 1),
    "stoff": (0x6c7077, 1, 0), "stoff_hell": (0x8a8e95, 1, 0), "stoff_blau": (0x3f5675, 1, 0), "kissen": (0xebe5da, 1, 0),
    "kissen_akzent": (0xd9773a, 1, 0), "bettwaesche": (0xf4f1ea, .95, 0), "teppich": (0x8c8379, 1, 0), "teppich_hell": (0xd6cfc2, 1, 0),
    "karton": (0xb08a5a, .95, 0), "holz_hell": (0xc99c6b, .6, 0), "holz_dunkel": (0x5e4029, .55, 0), "metall_schwarz": (0x1f2124, .45, .6),
    "chrom": (0xe6eaee, .12, 1), "edelstahl": (0xb9bec4, .28, 1), "keramik": (0xfafafa, .12, 0), "keramik_matt": (0xece8e1, .7, 0),
    "arbeitsplatte": (0x2c2e31, .3, 0), "glaskeramik": (0x0c0d10, .08, 0), "tv": (0x07080a, .06, 0), "pflanze": (0x3d7a3a, .9, 0),
    "buch_rot": (0x8e2f2a, .8, 0), "buch_blau": (0x2c4a73, .8, 0), "buch_gruen": (0x3d5e3a, .8, 0), "buch_beige": (0xcbb994, .8, 0),
    "asphalt": (0x2c2e31, .88, 0), "markierung": (0xf4f4ef, .55, 0), "markierung_gelb": (0xf2c418, .55, 0), "beton_hell": (0xc9c6bf, .86, 0),
    "stahl_rot": (0xb8402c, .48, .25), "stahl_weiss": (0xeef0f1, .4, .15), "stahl_gruen": (0x45614c, .55, .25), "stahl_grau": (0x6f757c, .45, .6),
    "seil": (0x9aa0a6, .32, .9), "schotter": (0x77716a, 1, 0), "gras": (0x5d7f3b, .96, 0), "fels": (0x575148, .97, 0), "erde": (0x5f4b39, 1, 0),
    "fluss": (0x1b3f4c, .04, 0), "maschine_blau": (0x2a4f86, .4, .2), "maschine_grau": (0x4d535b, .5, .35), "maschine_gelb": (0xe5ab17, .42, .1),
    "hydraulik": (0xb3261e, .5, 0),
}
GLAS = {"glas": (0x6f8798, .38), "fensterglas": (0xbfd8e6, .22), "wasser": (0x8fc6dc, .6)}
LEUCHTEN = {"licht": (0xfff3dc, 1.4), "lampenschirm": (0xf3e6c8, .6), "licht_gruen": (0x3fe07a, 1.2)}


def lin(h):
    """sRGB-Hex -> lineare RGBA-Farbe (wie THREE.Color.convertSRGBToLinear)."""
    def k(c):
        c /= 255.0
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (k((h >> 16) & 255), k((h >> 8) & 255), k(h & 255), 1.0)


def eingang(bsdf, *namen):
    for n in namen:
        if n in bsdf.inputs:
            return bsdf.inputs[n]
    return None


_mats = {}
def material(teil):
    schluessel = str(teil.get("mat") or "") if teil.get("mat") in {**MATS, **GLAS, **LEUCHTEN} else str(teil.get("farbe") or "grau")
    if schluessel in _mats:
        return _mats[schluessel]
    m = bpy.data.materials.new(schluessel)
    m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF")
    if schluessel in GLAS:
        c, deck = GLAS[schluessel]
        b.inputs["Base Color"].default_value = lin(c)
        b.inputs["Roughness"].default_value = 0.03
        e = eingang(b, "Transmission Weight", "Transmission")
        if e: e.default_value = 1.0 - deck * 0.5
        b.inputs["Alpha"].default_value = max(0.35, deck)
        if hasattr(m, "surface_render_method"): m.surface_render_method = "BLENDED"
        elif hasattr(m, "blend_method"): m.blend_method = "BLEND"
    elif schluessel in LEUCHTEN:
        c, staerke = LEUCHTEN[schluessel]
        b.inputs["Base Color"].default_value = lin(c)
        e = eingang(b, "Emission Color", "Emission")
        if e: e.default_value = lin(c)
        s = eingang(b, "Emission Strength")
        if s: s.default_value = 4 * staerke
    else:
        c, r, me = MATS.get(schluessel) or FARBEN.get(schluessel) or FARBEN["grau"]
        b.inputs["Base Color"].default_value = lin(c)
        b.inputs["Roughness"].default_value = r
        b.inputs["Metallic"].default_value = me
        if schluessel in FARBEN and schluessel not in ("grau", "schwarz", "braun", "gummi", "holz", "ziegel") and me < 1:
            cc = eingang(b, "Coat Weight", "Clearcoat")  # Autolack mit Klarlack
            if cc: cc.default_value = 1.0
    _mats[schluessel] = m
    return m


def zahl(v, d=0.0, mi=-MAX_KOORD, ma=MAX_KOORD):
    try:
        f = float(v)
    except (TypeError, ValueError):
        return d
    if not math.isfinite(f):
        return d
    return max(mi, min(ma, f))


def vec(v, d=(0.0, 0.0, 0.0)):
    if not isinstance(v, list) or len(v) != 3:
        return Vector(d)
    return Vector([zahl(x) for x in v])


def glaetten(pts, runden=2):
    a = pts
    for _ in range(runden):
        b = []
        for i in range(len(a)):
            (x0, y0), (x1, y1) = a[i], a[(i + 1) % len(a)]
            b += [(x0 * .75 + x1 * .25, y0 * .75 + y1 * .25), (x0 * .25 + x1 * .75, y0 * .25 + y1 * .75)]
        a = b
    return a


def prisma(bm, umriss, z0, z1, ebene="xy"):
    """Umriss extrudieren. ebene xy: Punkte (x,y), Tiefe in z. ebene xz: Punkte (x,z), Dicke in y."""
    unten, oben = [], []
    for (a, b) in umriss:
        if ebene == "xy":
            unten.append(bm.verts.new((a, b, z0))); oben.append(bm.verts.new((a, b, z1)))
        else:
            unten.append(bm.verts.new((a, z0, b))); oben.append(bm.verts.new((a, z1, b)))
    n = len(umriss)
    try:
        bm.faces.new(list(reversed(unten))); bm.faces.new(oben)
    except ValueError:
        pass
    for i in range(n):
        j = (i + 1) % n
        try:
            bm.faces.new((unten[i], unten[j], oben[j], oben[i]))
        except ValueError:
            pass


# three.js -> Blender: y oben wird z oben (x bleibt, z wird -y).
ACHSEN = Matrix.Rotation(math.radians(90), 4, "X")


def zylinder_bm(bm, r_unten, r_oben, h, achse, seg=40):
    geo = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=seg, radius1=max(r_unten, 0.0005), radius2=max(r_oben, 0.0), depth=h)
    verts = geo["verts"]
    # Blender-Kegel steht in z; in three.js liegt der Zylinder in y (radius unten = -y).
    m = Matrix.Rotation(math.radians(-90), 4, "X")
    if achse == "x": m = Matrix.Rotation(math.radians(90), 4, "Z") @ m
    elif achse == "z": m = Matrix.Rotation(math.radians(90), 4, "X") @ m
    bmesh.ops.transform(bm, matrix=m, verts=verts)


def teil_bauen(p, nr):
    form = str(p.get("form", "")).lower()
    bm = bmesh.new()
    pos = vec(p.get("pos"), (0, 0.5, 0))
    fase = 0.0
    if form == "box":
        g = p.get("groesse") if isinstance(p.get("groesse"), list) and len(p.get("groesse")) == 3 else [1, 1, 1]
        sx, sy, sz = [zahl(v, 1, 0.002, MAX_KOORD) for v in g]
        bmesh.ops.create_cube(bm, size=1.0)
        bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
        fase = min(min(sx, sy, sz) * 0.18, 0.03)
    elif form == "zylinder":
        r1 = zahl(p.get("radius"), 0.3, 0.0005, MAX_KOORD)
        r2 = zahl(p.get("radius2"), r1, 0, MAX_KOORD) if p.get("radius2") is not None else r1
        zylinder_bm(bm, r1, r2, zahl(p.get("hoehe"), 1, 0.001, MAX_KOORD), p.get("achse"))
    elif form == "kugel":
        bmesh.ops.create_uvsphere(bm, u_segments=32, v_segments=18, radius=zahl(p.get("radius"), 0.5, 0.001, MAX_KOORD))
    elif form == "profil":
        pts = [(zahl(q[0]), zahl(q[1])) for q in (p.get("punkte2d") or []) if isinstance(q, list) and len(q) >= 2]
        if len(pts) < 3: return None
        if p.get("glatt") is not False and len(pts) >= 5 and not p.get("ebene"): pts = glaetten(pts, 1 if len(pts) > 40 else 2)
        br = zahl(p.get("breite"), 1, 0.02, MAX_KOORD)
        prisma(bm, pts, -br / 2, br / 2, "xy")
        pos = Vector((0, 0, pos.z))
        fase = min(0.12, zahl(p.get("rundung"), 0, 0, 1), br / 4)
    elif form == "flaeche":
        pts = [(zahl(q[0]), zahl(q[1])) for q in (p.get("punkte2d") or []) if isinstance(q, list) and len(q) >= 2]
        if len(pts) < 3: return None
        d = zahl(p.get("dicke"), 0.1, 0.01, MAX_KOORD)
        prisma(bm, pts, -d / 2, d / 2, "xz")
    elif form == "rohr":
        pkte = [vec(q) for q in (p.get("punkte") or []) if isinstance(q, list) and len(q) == 3]
        if len(pkte) < 2: return None
        r = zahl(p.get("dicke"), 0.05, 0.002, MAX_KOORD) / 2
        for a, b in zip(pkte, pkte[1:]):
            d = b - a
            if d.length < 1e-6: continue
            tmp = bmesh.new()
            zylinder_bm(tmp, r, r, d.length, "y", seg=14)
            rot = Vector((0, 1, 0)).rotation_difference(d.normalized()).to_matrix().to_4x4()
            bmesh.ops.transform(tmp, matrix=Matrix.Translation((a + b) / 2) @ rot, verts=tmp.verts)
            me = bpy.data.meshes.new("_s"); tmp.to_mesh(me); tmp.free()
            bm.from_mesh(me); bpy.data.meshes.remove(me)
        pos = Vector((0, 0, 0))
    else:
        bm.free()
        return None
    me = bpy.data.meshes.new(str(p.get("name") or f"Teil {nr}")[:60])
    bm.normal_update()
    bm.to_mesh(me); bm.free()
    if form in ("zylinder", "kugel", "rohr"):
        for poly in me.polygons: poly.use_smooth = True
        if hasattr(me, "set_sharp_from_angle"): me.set_sharp_from_angle(angle=math.radians(35))  # Deckel bleiben flach
    ob = bpy.data.objects.new(me.name, me)
    dreh = p.get("drehung") if isinstance(p.get("drehung"), list) and len(p.get("drehung")) == 3 else [0, 0, 0]
    rx, ry, rz = [math.radians(zahl(v, 0, -3600, 3600)) for v in dreh]
    # three.js Euler XYZ: Matrix = Rx · Ry · Rz
    r = Matrix.Rotation(rx, 4, "X") @ Matrix.Rotation(ry, 4, "Y") @ Matrix.Rotation(rz, 4, "Z")
    sk = p.get("skala")
    s = Matrix.Diagonal((*[zahl(v, 1, 0.01, 20) for v in sk], 1)) if isinstance(sk, list) and len(sk) == 3 else Matrix.Identity(4)
    ob.matrix_world = ACHSEN @ Matrix.Translation(pos) @ r @ s
    ob.data.materials.append(material(p))
    if fase > 0.002 and form in ("box", "profil"):
        mod = ob.modifiers.new("Fase", "BEVEL")
        mod.width = fase; mod.segments = 2; mod.limit_method = "ANGLE"
    return ob


def welt_und_licht(gross, mitte):
    sc = bpy.context.scene
    w = bpy.data.worlds.new("Himmel"); sc.world = w; w.use_nodes = True
    nt = w.node_tree; bg = nt.nodes.get("Background")
    try:
        sky = nt.nodes.new("ShaderNodeTexSky")
        for typ in ("MULTIPLE_SCATTERING", "SINGLE_SCATTERING", "NISHITA", "HOSEK_WILKIE"):
            try:
                sky.sky_type = typ; break
            except TypeError:
                continue
        if hasattr(sky, "sun_elevation"): sky.sun_elevation = math.radians(38)
        if hasattr(sky, "sun_rotation"): sky.sun_rotation = math.radians(220)
        nt.links.new(sky.outputs[0], bg.inputs[0])
        bg.inputs[1].default_value = 0.3
        # Hintergrund im Bild: heller Himmel wie in der 3D-Werkstatt (unter dem Horizont wäre der Sky dunkel)
        hell = nt.nodes.new("ShaderNodeBackground"); hell.inputs[0].default_value = (0.42, 0.6, 0.82, 1); hell.inputs[1].default_value = 1.0
        mix = nt.nodes.new("ShaderNodeMixShader"); weg = nt.nodes.new("ShaderNodeLightPath")
        aus = nt.nodes.get("World Output")
        nt.links.new(weg.outputs["Is Camera Ray"], mix.inputs[0])
        nt.links.new(bg.outputs[0], mix.inputs[1]); nt.links.new(hell.outputs[0], mix.inputs[2])
        nt.links.new(mix.outputs[0], aus.inputs[0])
    except Exception:
        bg.inputs[0].default_value = (0.55, 0.7, 0.85, 1); bg.inputs[1].default_value = 1.0
    sonne = bpy.data.lights.new("Sonne", "SUN"); sonne.energy = 2.4; sonne.angle = math.radians(1.2)
    so = bpy.data.objects.new("Sonne", sonne); sc.collection.objects.link(so)
    so.rotation_euler = (math.radians(52), 0, math.radians(220))


def kamera(objs):
    pts = [o.matrix_world @ Vector(c) for o in objs for c in o.bound_box]
    lo = Vector((min(v.x for v in pts), min(v.y for v in pts), min(v.z for v in pts)))
    hi = Vector((max(v.x for v in pts), max(v.y for v in pts), max(v.z for v in pts)))
    mitte, groesse = (lo + hi) / 2, hi - lo
    gross = max(groesse.length, 1e-3)
    flach = groesse.z < 0.35 * max(groesse.x, groesse.y)  # Brücken & Co.: lang und flach
    cam = bpy.data.objects.new("Kamera", bpy.data.cameras.new("Kamera"))
    bpy.context.scene.collection.objects.link(cam)
    cam.data.lens = 35
    richtung = Vector((0.5, -0.8, 0.42 if flach else 0.45)).normalized()
    # v17.8.2 (Live-Test Holzhocker): Bei hohen Teilen schnitt das 16:9-Bild oben ab. Abstand jetzt so, dass die
    # ganze Hüllkugel in den engeren (senkrechten) Bildwinkel passt – nie näher als vorher.
    halb_hoch = math.atan((36 * 9 / 16) / 2 / cam.data.lens)
    passt = (gross / 2) / math.sin(halb_hoch) * 1.04
    cam.location = mitte + richtung * (gross * 0.98 if flach else max(gross * 1.12, passt))
    cam.rotation_euler = (mitte - cam.location).to_track_quat("-Z", "Y").to_euler()
    cam.data.clip_start = max(0.01, gross / 2000); cam.data.clip_end = gross * 30
    bpy.context.scene.camera = cam
    return lo, mitte, gross


def boden(lo, mitte, gross, wiese=False):
    me = bpy.data.meshes.new("Boden")
    bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=gross * 6); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new("Boden", me); bpy.context.scene.collection.objects.link(ob)
    ob.location = (mitte.x, mitte.y, lo.z - 0.002)
    m = bpy.data.materials.new("Boden"); m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF"); b.inputs["Base Color"].default_value = lin(0x4f6b34 if wiese else 0x7d7f80); b.inputs["Roughness"].default_value = 0.9
    me.materials.append(m)


def rendern(pfad, schnell=False, sc=None, aufloesung=(1600, 900), flach=False):
    """Bild rendern: Eevee, sonst Cycles. flach = Blaupause (nur flache Farben, Standard-Farbraum)."""
    sc = sc or bpy.context.scene
    if aufloesung: sc.render.resolution_x, sc.render.resolution_y = aufloesung
    sc.render.resolution_percentage = 100
    sc.render.image_settings.file_format = "JPEG"; sc.render.image_settings.quality = 90
    if not flach:
        sc.view_settings.view_transform = "AgX" if "AgX" in [i.identifier for i in sc.view_settings.bl_rna.properties["view_transform"].enum_items] else "Filmic"
        try: sc.view_settings.look = "AgX - Medium High Contrast" if sc.view_settings.view_transform == "AgX" else "None"
        except TypeError: pass
        sc.view_settings.exposure = -0.3
    sc.render.filepath = pfad
    fehler = []
    if not schnell:
        for eng in ("BLENDER_EEVEE_NEXT", "BLENDER_EEVEE"):
            try:
                sc.render.engine = eng
            except TypeError:
                continue
            try:
                bpy.ops.render.render(write_still=True, scene=sc.name)
                if os.path.exists(pfad): return "Eevee", fehler
            except Exception as e:
                fehler.append(f"Eevee: {str(e)[:120]}")
            break
    sc.render.engine = "CYCLES"
    sc.cycles.samples = 8 if flach else 24 if schnell else 64
    try: sc.cycles.use_denoising = not flach
    except Exception: pass
    bpy.ops.render.render(write_still=True, scene=sc.name)
    return "Cycles", fehler


# ---------- v10.3.1: Fotostudio für Fridays erfundene Autos (GLB aus dem Auto-Studio) ----------
# Dunkles Studio mit großen Softboxen und Lichtstreifen, glänzender Boden, echter Autolack mit Klarlack.
# Die Materialien heißen im GLB friday_lack, friday_glas, friday_felge … (dashboard/autostudio.js).
AUTO_MATS = {  # Name: (Rauheit, Metall, Klarlack, Klarlack-Rauheit)
    "lack": (0.32, 0.55, 1.0, 0.02), "glas": (0.06, 0.0, 0.0, 0.0), "trim": (0.38, 0.05, 0.25, 0.1), "matt": (0.8, 0.0, 0, 0),
    "gummi": (0.86, 0.0, 0, 0), "felge": (0.22, 1.0, 0, 0), "felgeTief": (0.5, 0.6, 0, 0), "scheibe": (0.45, 1.0, 0, 0),
    "sattel": (0.35, 0.1, 1.0, 0.05), "chrom": (0.06, 1.0, 0, 0), "kennzeichen": (0.4, 0.0, 0.3, 0.1), "blinker": (0.25, 0.0, 0.5, 0.05), "lichtGlas": (0.08, 0.1, 0.3, 0.05), "grill": (0.42, 0.3, 0.8, 0.1), "innen": (0.08, 0.8, 0.0, 0.0), "leder": (0.12, 0.55, 0.0, 0.0), "rueckGlas": (0.25, 0.08, 0.1, 1.0),
}


def auto_materialien(objs):
    """Materialien aus dem Auto-Studio auf Fotoqualität bringen (Klarlack, Metall, Licht leuchtet)."""
    fertig = set()
    for o in objs:
        for slot in o.material_slots:
            m = slot.material
            if not m or m.name in fertig or not m.use_nodes: continue
            fertig.add(m.name)
            name = m.name.split(".")[0].replace("friday_", "")
            b = next((n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
            if not b: continue
            if name in ("licht", "rueck", "blinker"):
                eingang(b, "Emission Strength") and setattr(eingang(b, "Emission Strength"), "default_value", {"licht": 6.0, "rueck": 4.0}.get(name, 2.0))
                continue
            werte = AUTO_MATS.get(name)
            if not werte: continue
            rau, metall, coat, coat_rau = werte
            b.inputs["Roughness"].default_value = rau
            b.inputs["Metallic"].default_value = metall
            c = eingang(b, "Coat Weight", "Clearcoat")
            if c: c.default_value = coat
            cr = eingang(b, "Coat Roughness", "Clearcoat Roughness")
            if cr: cr.default_value = coat_rau
            if name == "lack":
                for n in ("Specular IOR Level", "Specular"):
                    if eingang(b, n): eingang(b, n).default_value = 0.6; break
                try:  # Metallic-Flocken: feines Rauschen auf der Rauheit unter dem Klarlack
                    nt = m.node_tree; rausch = nt.nodes.new("ShaderNodeTexNoise"); rausch.inputs["Scale"].default_value = 1800.0
                    ramp = nt.nodes.new("ShaderNodeMapRange"); ramp.inputs["To Min"].default_value = rau - 0.1; ramp.inputs["To Max"].default_value = rau + 0.1
                    nt.links.new(rausch.outputs["Fac"], ramp.inputs["Value"]); nt.links.new(ramp.outputs["Result"], b.inputs["Roughness"])
                except Exception: pass
            if name == "gummi":  # Reifen: fast schwarz, feine Struktur auf der Flanke
                b.inputs["Base Color"].default_value = (0.012, 0.012, 0.013, 1)
                try:
                    nt = m.node_tree; rausch = nt.nodes.new("ShaderNodeTexNoise"); rausch.inputs["Scale"].default_value = 400.0
                    bump = nt.nodes.new("ShaderNodeBump"); bump.inputs["Strength"].default_value = 0.15
                    nt.links.new(rausch.outputs["Fac"], bump.inputs["Height"]); nt.links.new(bump.outputs["Normal"], b.inputs["Normal"])
                except Exception: pass
    for o in objs:
        try:
            for poly in o.data.polygons: poly.use_smooth = True
        except Exception: pass


def fotostudio(lo, mitte, gross, objs):
    """Studio wie beim Auto-Fotografen: dunkler Raum, Softbox von oben, zwei Lichtstreifen, Spiegelboden."""
    sc = bpy.context.scene
    w = bpy.data.worlds.new("Studio"); sc.world = w; w.use_nodes = True
    nt = w.node_tree; bg = nt.nodes.get("Background"); bg.inputs[0].default_value = (0.012, 0.014, 0.018, 1); bg.inputs[1].default_value = 1.0
    # v10.4.0: echte Umgebungsaufnahme (liegt Blender bei) nur für Spiegelungen im Lack – im Bild bleibt das Studio dunkel
    try:
        hdr = os.path.join(bpy.utils.system_resource("DATAFILES", path="studiolights/world"), "studio.exr")
        if os.path.exists(hdr):
            env = nt.nodes.new("ShaderNodeTexEnvironment"); env.image = bpy.data.images.load(hdr)
            refl = nt.nodes.new("ShaderNodeBackground"); refl.inputs[1].default_value = 0.55
            nt.links.new(env.outputs[0], refl.inputs[0])
            mix = nt.nodes.new("ShaderNodeMixShader"); weg = nt.nodes.new("ShaderNodeLightPath")
            nt.links.new(weg.outputs["Is Camera Ray"], mix.inputs[0])
            nt.links.new(refl.outputs[0], mix.inputs[1]); nt.links.new(bg.outputs[0], mix.inputs[2])
            nt.links.new(mix.outputs[0], nt.nodes.get("World Output").inputs[0])
    except Exception:
        pass
    pts = [o.matrix_world @ Vector(c) for o in objs for c in o.bound_box]
    L = max(max(v.x for v in pts) - lo.x, 1.0)
    h = max(max(v.z for v in pts) - lo.z, 0.5)
    def flaeche(name, groesse, ort, energie, farbe=(1, 1, 1), form="RECTANGLE"):
        li = bpy.data.lights.new(name, "AREA"); li.shape = form; li.size, li.size_y = groesse; li.energy = energie; li.color = farbe
        ob = bpy.data.objects.new(name, li); sc.collection.objects.link(ob); ob.location = ort
        ob.rotation_euler = (mitte - Vector(ort)).to_track_quat("-Z", "Y").to_euler()
        return ob
    flaeche("Softbox oben", (L * 1.2, L * 0.45), (mitte.x, mitte.y, h + 2.4), 600 * L / 4.5)
    flaeche("Streifen links", (L * 1.5, 0.3), (mitte.x, mitte.y + 3.4, h * 1.7), 240 * L / 4.5)
    flaeche("Streifen rechts", (L * 1.5, 0.3), (mitte.x, mitte.y - 3.6, h * 1.7), 300 * L / 4.5)
    flaeche("Kante hinten", (0.6, 2.5), (mitte.x - L * 1.1, mitte.y + 1.2, h * 1.4), 160 * L / 4.5, (0.75, 0.85, 1.0))
    # Spiegelboden: dunkel, leicht glänzend – das Auto spiegelt sich weich darin
    me = bpy.data.meshes.new("Studioboden")
    bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=gross * 8); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new("Studioboden", me); sc.collection.objects.link(ob); ob.location = (mitte.x, mitte.y, lo.z - 0.001)
    m = bpy.data.materials.new("Studioboden"); m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF"); b.inputs["Base Color"].default_value = (0.005, 0.006, 0.008, 1); b.inputs["Roughness"].default_value = 0.24
    me.materials.append(m)


def foto_kamera(sc, mitte, gross, richtung, linse=50, abstand=1.0, ziel_z=0.42):
    cam = sc.camera
    if cam is None:
        cam = bpy.data.objects.new("Kamera", bpy.data.cameras.new("Kamera")); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.lens = linse
    ziel = Vector((mitte.x, mitte.y, mitte.z * ziel_z / 0.5))
    cam.location = ziel + Vector(richtung).normalized() * gross * 1.32 * abstand * (linse / 50)
    cam.rotation_euler = (ziel - cam.location).to_track_quat("-Z", "Y").to_euler()
    cam.data.clip_start = 0.05; cam.data.clip_end = gross * 40
    # leichte Tiefenschärfe wie beim echten Objektiv (Blende 5.6, scharf auf die Automitte)
    try:
        cam.data.dof.use_dof = True; cam.data.dof.focus_distance = (cam.location - ziel).length; cam.data.dof.aperture_fstop = 5.6
    except Exception: pass
    return cam


FOTO_BLICKE = [  # Titel, Richtung (x vorn, -y = rechte Seite), Brennweite, Abstand
    ("Foto: schräg vorne", (0.78, -0.6, 0.14), 70, 1.0),
    ("Foto: Seite", (0.0, -1.0, 0.07), 50, 1.05),
    ("Foto: schräg hinten", (-0.75, -0.62, 0.2), 50, 1.0),
    ("Foto: von vorne", (1.0, -0.12, 0.1), 70, 0.85),
    ("Foto: von oben", (0.45, -0.55, 1.0), 40, 0.95),
]


def gpu_an():
    """Cycles auf der Grafikkarte (Mac: Metal), wenn es geht."""
    try:
        prefs = bpy.context.preferences.addons["cycles"].preferences
        for typ in ("METAL", "OPTIX", "CUDA", "HIP"):
            try:
                prefs.compute_device_type = typ; prefs.get_devices()
                if any(d.type == typ for d in prefs.devices):
                    for d in prefs.devices: d.use = True
                    bpy.context.scene.cycles.device = "GPU"; return typ
            except Exception: continue
    except Exception: pass
    return None


def foto_rendern(sc, pfad, schnell=False, aufloesung=(1920, 1080)):
    """Fotos immer mit Cycles (echte Spiegelungen im Lack), mit Entrauschen."""
    sc.render.resolution_x, sc.render.resolution_y = aufloesung; sc.render.resolution_percentage = 100
    sc.render.image_settings.file_format = "JPEG"; sc.render.image_settings.quality = 92
    sc.view_settings.view_transform = "AgX" if "AgX" in [i.identifier for i in sc.view_settings.bl_rna.properties["view_transform"].enum_items] else "Filmic"
    try: sc.view_settings.look = "AgX - Punchy" if sc.view_settings.view_transform == "AgX" else "None"
    except TypeError: pass
    sc.view_settings.exposure = 0.0
    sc.render.engine = "CYCLES"
    sc.cycles.samples = 24 if schnell else 160
    sc.cycles.max_bounces = 8
    try: sc.cycles.use_denoising = True
    except Exception: pass
    sc.render.filepath = pfad
    bpy.ops.render.render(write_still=True, scene=sc.name)
    return "Cycles"


GLB_ABSCHNITTE = ["Fundament und Unterbau", "Tragende Struktur", "Hauptkörper", "Verkleidung", "Aufbauten", "Details und Feinschliff"]


def glb_laden(pfad, laenge, sammlung):
    """v8.4.0: Echtes 3D-Modell (GLB) importieren, auf echte Länge bringen und von unten nach oben in Bauabschnitte teilen."""
    vorher = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=pfad)
    neu = [o for o in bpy.data.objects if o not in vorher]
    meshes = [o for o in neu if o.type == "MESH"]
    if not meshes:
        raise ValueError("Im 3D-Modell sind keine Flächen.")
    if len(meshes) > MAX_TEILE:
        raise ValueError(f"Das 3D-Modell hat zu viele Einzelteile ({len(meshes)}, höchstens {MAX_TEILE}).")
    for o in meshes:  # Eltern lösen, Lage behalten (die Blaupause zeigt Kopien ohne Eltern)
        mw = o.matrix_world.copy(); o.parent = None; o.matrix_world = mw
    for o in neu:
        for c in list(o.users_collection): c.objects.unlink(o)
        if o.type == "MESH": sammlung.objects.link(o)
        else: bpy.data.objects.remove(o)
    pts = [o.matrix_world @ Vector(c) for o in meshes for c in o.bound_box]
    lo = Vector((min(v.x for v in pts), min(v.y for v in pts), min(v.z for v in pts)))
    hi = Vector((max(v.x for v in pts), max(v.y for v in pts), max(v.z for v in pts)))
    lang = max(hi.x - lo.x, hi.y - lo.y, 1e-6)
    f = zahl(laenge, 0, 0, MAX_KOORD) / lang if zahl(laenge, 0, 0, MAX_KOORD) > 0 else 1.0
    if f * lang > MAX_KOORD or f * lang < 0.05: f = 1.0
    m = Matrix.Scale(f, 4) @ Matrix.Translation((-(lo.x + hi.x) / 2, -(lo.y + hi.y) / 2, -lo.z))
    for o in meshes: o.matrix_world = m @ o.matrix_world
    hoehe = lambda o: min((o.matrix_world @ Vector(c)).z for c in o.bound_box)
    reihe = sorted(meshes, key=hoehe)
    n_gr = max(1, min(len(GLB_ABSCHNITTE), len(reihe)))
    for i, o in enumerate(reihe):
        o["friday_nr"] = i
        o["friday_abschnitt"] = min(n_gr - 1, i * n_gr // len(reihe))
        o["friday_mat"] = o.active_material.name if o.active_material else ""
    return reihe, GLB_ABSCHNITTE[:n_gr] if n_gr > 1 else ["Modell"]


def main():
    with open(plan_pfad, encoding="utf-8") as f:
        plan = json.load(f)
    schritte = [s for s in (plan.get("schritte") or []) if isinstance(s, dict)]
    teile = [(si, t) for si, s in enumerate(schritte) for t in (s.get("teile") or []) if isinstance(t, dict)]
    glb_quelle = plan.get("glb") if isinstance(plan.get("glb"), str) else None
    if not glb_quelle and (not teile or len(teile) > MAX_TEILE):
        raise ValueError(f"Der Bauplan muss 1 bis {MAX_TEILE} Bauteile haben.")
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sammlung = bpy.data.collections.new(str(plan.get("titel") or "Friday")[:60]); sc.collection.children.link(sammlung)
    objs = []
    if glb_quelle:
        objs, abschnitte = glb_laden(glb_quelle, plan.get("laenge"), sammlung)
    else:
        for i, (si, t) in enumerate(teile):
            if str(t.get("form", "")).lower() == "text": continue
            ob = teil_bauen(t, i + 1)
            if ob:
                sammlung.objects.link(ob); objs.append(ob)
                # v8.4.0 Bauvideo: Reihenfolge, Bauabschnitt und Material merken (blender_video.py liest das aus der .blend)
                ob["friday_nr"] = i; ob["friday_abschnitt"] = si; ob["friday_mat"] = str(t.get("mat") or t.get("farbe") or "")
        abschnitte = [str(s.get("status") or s.get("titel") or f"Abschnitt {k + 1}")[:60] for k, s in enumerate(schritte)]
    sc["friday_abschnitte"] = json.dumps(abschnitte, ensure_ascii=False)
    sc["friday_titel"] = str(plan.get("titel") or "")[:60]
    if not objs:
        raise ValueError("Keins der Bauteile ließ sich bauen.")
    foto = bool(plan.get("fotostudio")) and bool(glb_quelle)
    lo, mitte, gross = kamera(objs)
    if foto:  # v10.3.1: erfundenes Auto im Fotostudio
        auto_materialien(objs)
        fotostudio(lo, mitte, gross, objs)
        gpu_an()
    else:
        welt_und_licht(gross, mitte)
        if not plan.get("bauwerk"): boden(lo, mitte, gross)  # Brücken bringen ihr Gelände selbst mit
    name = "".join(c if c.isalnum() or c in "-_" else "-" for c in str(plan.get("titel") or "friday-bau").lower()).strip("-")[:50] or "friday-bau"
    programm = "Blender " + bpy.app.version_string
    erg = {"ok": True, "programm": programm, "teile": len(objs), "dateien": [], "fehler": []}
    schnell = bool(os.environ.get("FRIDAY_BLENDER_SCHNELL"))

    # v8.4.0: Fortschritt für Friday – jedes fertige Bild steht sofort in stand.json (Blaupause, Schritte, Endbild).
    stand = {"bilder": [], "fertig": False, "titel": sc["friday_titel"]}
    def melde(art, titel, pfad, **extra):
        stand["bilder"].append({"nr": len(stand["bilder"]), "art": art, "titel": titel, "datei": os.path.relpath(pfad, ziel), **extra})
        tmp = os.path.join(ziel, ".stand.json")
        with open(tmp, "w", encoding="utf-8") as f: json.dump(stand, f, ensure_ascii=False)
        os.replace(tmp, os.path.join(ziel, "stand.json"))

    # GLB gleich zu Anfang (nur die Bau-Szene, bevor die Blaupause als zweite Szene dazukommt)
    glb = os.path.join(ziel, name + ".glb")
    try:
        try: bpy.ops.export_scene.gltf(filepath=glb, export_format="GLB", export_apply=True, use_selection=False, use_active_scene=True)
        except TypeError: bpy.ops.export_scene.gltf(filepath=glb, export_format="GLB", export_apply=True, use_selection=False)
        erg["glb"] = glb
    except Exception as e:
        erg["fehler"].append("GLB: " + str(e)[:150])

    gruppen = gruppen_bilden(objs, abschnitte)
    # 1. Blaupause
    blaupause_bild = os.path.join(ziel, name + "-blaupause.jpg")
    try:
        _, f = blaupause(objs, plan, gruppen, abschnitte, blaupause_bild, programm,
                         lambda s, p, flach: rendern(p, schnell, sc=s, aufloesung=None, flach=flach))
        erg["fehler"] += f
        if os.path.exists(blaupause_bild):
            melde("blaupause", f"Blaupause: {sc['friday_titel'] or 'Friday-Bau'}", blaupause_bild)
            erg["dateien"].append({"pfad": blaupause_bild, "format": "JPG (Blaupause)"})
    except Exception as e:
        erg["fehler"].append("Blaupause: " + str(e)[:150])
    # 2. Jeder Bauschritt
    if os.environ.get("FRIDAY_BLENDER_SCHRITTE", "1") != "0":
        erg["fehler"] += schritt_bilder(sc, objs, gruppen, os.path.join(ziel, "schritte"),
                                        lambda s, p, flach: rendern(p, schnell, sc=s, aufloesung=None), melde)
        n_schritte = sum(1 for b in stand["bilder"] if b["art"] == "schritt")
        if n_schritte: erg["dateien"].append({"pfad": os.path.join(ziel, "schritte"), "format": f"{n_schritte} Schritt-Bilder"})
    # 3. Fertiges Bild (Fotostudio: Heldenbild + weitere Blickwinkel, alles mit Cycles)
    bild = os.path.join(ziel, name + ".jpg")
    if foto:
        for i, (titel, richtung, linse, abstand) in enumerate(FOTO_BLICKE[1:], 1):
            try:
                foto_kamera(sc, mitte, gross, richtung, linse, abstand)
                p = os.path.join(ziel, f"{name}-foto-{i}.jpg")
                foto_rendern(sc, p, schnell, (1280, 720) if schnell else (1920, 1080))
                if os.path.exists(p):
                    melde("foto", titel, p); erg["dateien"].append({"pfad": p, "format": f"JPG ({titel})"})
            except Exception as e:
                erg["fehler"].append(f"{titel}: {str(e)[:120]}")
        foto_kamera(sc, mitte, gross, *FOTO_BLICKE[0][1:])
        engine = foto_rendern(sc, bild, schnell, (1280, 720) if schnell else (1920, 1080))
    else:
        engine, f = rendern(bild, schnell=schnell)
        erg["fehler"] += f
    erg["engine"] = engine
    if os.path.exists(bild):
        erg["bild"] = bild; erg["dateien"].append({"pfad": bild, "format": "JPG (Blender-Bild)"})
        melde("fertig", f"Fertig: {sc['friday_titel'] or 'Friday-Bau'}", bild)
    if erg.get("glb"): erg["dateien"].append({"pfad": glb, "format": "GLB"})
    blend = os.path.join(ziel, name + ".blend")
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=blend)
    erg["dateien"].append({"pfad": blend, "format": "BLEND (Blender, mit Blaupause als zweite Szene)"})
    stand["fertig"] = True
    melde_ende = os.path.join(ziel, "stand.json")
    with open(melde_ende, "w", encoding="utf-8") as f: json.dump(stand, f, ensure_ascii=False)
    erg["bilder"] = stand["bilder"]
    erg["dauer_s"] = round(time.time() - start, 1)
    return erg


try:
    ergebnis = main()
except Exception as e:
    ergebnis = {"ok": False, "error": str(e)[:300]}
print("FRIDAY_JSON" + json.dumps(ergebnis, ensure_ascii=False))
