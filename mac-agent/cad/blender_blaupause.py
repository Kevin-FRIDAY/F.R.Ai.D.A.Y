"""Blaupause und Bauschritte für Friday (v7.10.0) – wird von blender_bau.py importiert, läuft IN Blender.

blaupause(...)      zeichnet ein technisches Blatt in einer eigenen Szene „Blaupause“:
                    Seitenansicht, Vorderansicht, Draufsicht und Schrägbild mit weißen Kanten auf Blau,
                    Maßketten (Länge, Breite, Höhe), Raster, Rahmen, Schriftfeld, Stückliste und technische Daten.
schritt_bilder(...) rendert für jeden Bauabschnitt ein Bild: alles bisher Gebaute, die neuen Teile orange umrandet.

Beides schreibt nach jedem Bild in stand.json, damit Friday die Bilder schon während Blender arbeitet zeigen kann.
Nur Daten aus dem Bauplan, kein Code aus dem Plan.
"""
import bpy, bmesh, json, math, os, time
from mathutils import Matrix, Vector

BLAU = 0x0d3b7a        # Papier
FUELLUNG = 0x164c94    # Körper (etwas heller als das Papier)
RASTER = 0x24589e      # Rasterlinien
LINIE = 0xeef5ff       # Kanten, Maße, Schrift
AKZENT = 0xffb15c      # Titel im Schriftfeld (Friday-Orange)
NEU = (1.0, 0.22, 0.0)  # Umrandung der neuen Teile in den Schritt-Bildern


def lin(h):
    def k(c):
        c /= 255.0
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (k((h >> 16) & 255), k((h >> 8) & 255), k(h & 255), 1.0)


def leucht_mat(name, farbe):
    """Flache Farbe, die in Eevee, Cycles und Workbench gleich aussieht (Emission + Viewport-Farbe)."""
    m = bpy.data.materials.new(name)
    m.diffuse_color = lin(farbe)
    m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes): nt.nodes.remove(n)
    em = nt.nodes.new("ShaderNodeEmission"); em.inputs[0].default_value = lin(farbe); em.inputs[1].default_value = 1.0
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(em.outputs[0], out.inputs[0])
    return m


def zahl_de(v):
    """4.623 → '4,62 m'; 123.4 → '123 m'; 0.42 → '42 cm'."""
    if v < 1: return f"{round(v * 100)} cm"
    s = f"{v:.2f}" if v < 10 else f"{v:.1f}" if v < 100 else f"{round(v)}"
    return s.replace(".", ",") + " m"


def mat_name(m):
    m = str(m or "").replace("_", " ").strip()
    return (m[:1].upper() + m[1:])[:11] if m else "–"


class Blatt:
    """Zeichenhelfer: alles liegt in der x/z-Ebene bei y = 0, die Kamera schaut von vorn (−y) darauf."""

    def __init__(self, sc, coll):
        self.sc, self.coll = sc, coll
        self.weiss = leucht_mat("BP Linie", LINIE)
        self.raster = leucht_mat("BP Raster", RASTER)
        self.orange = leucht_mat("BP Akzent", AKZENT)

    def strich(self, a, b, dicke, mat=None, y=-0.01):
        a, b = Vector((a[0], 0, a[1])), Vector((b[0], 0, b[1]))
        d = b - a
        if d.length < 1e-9: return None
        me = bpy.data.meshes.new("Strich"); bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0)
        bmesh.ops.scale(bm, vec=(d.length, dicke * 0.2, dicke), verts=bm.verts)
        bm.to_mesh(me); bm.free()
        ob = bpy.data.objects.new("Strich", me); self.coll.objects.link(ob)
        ob.matrix_world = Matrix.Translation((a + b) / 2 + Vector((0, y, 0))) @ Matrix.Rotation(math.atan2(-d.z, d.x), 4, "Y")
        me.materials.append(mat or self.weiss)
        return ob

    def rahmen(self, x0, z0, x1, z1, dicke, mat=None):
        for a, b in (((x0, z0), (x1, z0)), ((x1, z0), (x1, z1)), ((x1, z1), (x0, z1)), ((x0, z1), (x0, z0))):
            self.strich(a, b, dicke, mat)

    def text(self, body, x, z, groesse, align="LEFT", mat=None):
        cu = bpy.data.curves.new("Text", "FONT")
        cu.body = str(body)
        cu.size = groesse
        cu.align_x = align
        cu.align_y = "BOTTOM"
        ob = bpy.data.objects.new("Text", cu); self.coll.objects.link(ob)
        ob.rotation_euler = (math.radians(90), 0, 0)  # Text liegt in x/y → aufrichten in x/z
        ob.location = (x, -0.02, z)
        cu.materials.append(mat or self.weiss)
        return ob

    def mass(self, a, b, versatz, text, dicke, groesse):
        """Maßkette zwischen den Punkten a und b (x/z), um versatz senkrecht verschoben, mit Hilfslinien und Schrägstrichen."""
        a, b = Vector(a), Vector(b)
        d = (b - a); lang = d.length
        if lang < 1e-9: return
        r = d / lang
        n = Vector((-r.y, r.x))
        a2, b2 = a + n * versatz, b + n * versatz
        self.strich(a2, b2, dicke)
        ueber = n * (abs(versatz) * 0.18) * (1 if versatz > 0 else -1)
        self.strich(a + n * (versatz * 0.15), a2 + ueber, dicke * 0.7)
        self.strich(b + n * (versatz * 0.15), b2 + ueber, dicke * 0.7)
        t = groesse * 0.45
        for p in (a2, b2):
            s = (r + n).normalized() * t
            self.strich(p - s, p + s, dicke * 1.4)
        mitte = (a2 + b2) / 2
        if abs(r.x) >= abs(r.y):  # waagerecht: Zahl über der Linie
            self.text(text, mitte.x, mitte.y + groesse * 0.35 * (1 if versatz > 0 else -2.4), groesse, "CENTER")
        else:  # senkrecht: Zahl links neben der Linie, von unten nach oben zu lesen
            ob = self.text(text, mitte.x - groesse * 0.35, mitte.y, groesse, "CENTER")
            ob.rotation_euler = (math.radians(90), math.radians(-90), 0)


def _bbox(objs, matrix=None):
    m = matrix or Matrix.Identity(4)
    pts = [m @ (o.matrix_world @ Vector(c)) for o in objs for c in o.bound_box]
    lo = Vector((min(v.x for v in pts), min(v.y for v in pts), min(v.z for v in pts)))
    hi = Vector((max(v.x for v in pts), max(v.y for v in pts), max(v.z for v in pts)))
    return lo, hi


def _freestyle(sc, vl, coll, farbe, dicke, name="Kanten"):
    sc.render.use_freestyle = True
    if hasattr(sc.render, "line_thickness_mode"): sc.render.line_thickness_mode = "ABSOLUTE"
    vl.use_freestyle = True
    fs = vl.freestyle_settings
    fs.crease_angle = math.radians(134)
    for ls in list(fs.linesets): fs.linesets.remove(ls)
    ls = fs.linesets.new(name)
    ls.select_by_visibility = True; ls.visibility = "VISIBLE"
    ls.select_by_edge_types = True
    ls.select_silhouette = True; ls.select_border = True; ls.select_crease = True
    ls.select_by_collection = True; ls.collection = coll
    st = ls.linestyle
    st.color = farbe; st.thickness = dicke
    return ls


def blaupause(objs, plan, gruppen, abschnitte, pfad, programm, render):
    """Technisches Blatt als eigene Szene; render(scene, pfad, flach=True) macht das Bild. Gibt (engine, fehler) zurück."""
    haupt = bpy.context.scene
    sc = bpy.data.scenes.new("Blaupause")
    vl = sc.view_layers[0]
    welt = bpy.data.worlds.new("Blaupapier"); sc.world = welt; welt.color = lin(BLAU)[:3]
    welt.use_nodes = True
    bg = welt.node_tree.nodes.get("Background")
    bg.inputs[0].default_value = lin(BLAU); bg.inputs[1].default_value = 1.0
    sc.view_settings.view_transform = "Standard"
    try: sc.view_settings.look = "None"
    except TypeError: pass
    sc.view_settings.exposure = 0

    # Kopie der Teile (teilt die Geometrie) mit flacher Blaupausen-Farbe – das Original bleibt unverändert.
    modell = bpy.data.collections.new("BP Modell")
    fuell = leucht_mat("BP Körper", FUELLUNG)
    for o in objs:
        k = o.copy()
        k.animation_data_clear() if k.animation_data else None
        for s in k.material_slots:
            s.link = "OBJECT"; s.material = fuell
        if not k.material_slots:
            k.data = k.data.copy(); k.data.materials.append(fuell)
        k.hide_render = False
        modell.objects.link(k)
    lo, hi = _bbox(objs)
    mitte = (lo + hi) / 2
    modell.instance_offset = mitte
    L, B, H = max(hi.x - lo.x, 1e-3), max(hi.y - lo.y, 1e-3), max(hi.z - lo.z, 1e-3)
    # Längsachse immer waagerecht in der Seitenansicht (manche echten Modelle liegen längs der y-Achse)
    R0 = Matrix.Identity(4)
    if B > L * 1.05:
        R0 = Matrix.Rotation(math.radians(90), 4, "Z"); L, B = B, L
    gross = max(L, B, H)

    blatt_coll = bpy.data.collections.new("BP Blatt"); sc.collection.children.link(blatt_coll)
    ansichten = bpy.data.collections.new("BP Ansichten"); sc.collection.children.link(ansichten)
    bl = Blatt(sc, blatt_coll)

    def ansicht(name, mat, ort, skala=1.0):
        e = bpy.data.objects.new(name, None)
        e.instance_type = "COLLECTION"; e.instance_collection = modell
        e.matrix_world = Matrix.Translation((ort[0], 0, ort[1])) @ mat @ R0 @ Matrix.Scale(skala, 4)
        ansichten.objects.link(e)
        return e

    g = 0.22 * gross                         # Abstand zwischen den Ansichten
    seite = Matrix.Identity(4)               # von vorn (−y): x nach rechts, z nach oben
    vorn = Matrix.Rotation(math.radians(-90), 4, "Z")   # Stirnseite (+x) zur Kamera
    oben = Matrix.Rotation(math.radians(90), 4, "X")    # Dach (+z) zur Kamera
    iso = Matrix.Rotation(math.radians(30), 4, "X") @ Matrix.Rotation(math.radians(-38), 4, "Z")
    # Schrägbild: Größe nach der gedrehten Hülle
    ecken = [iso @ R0 @ (Vector(c) - mitte) for c in [(x, y, z) for x in (lo.x, hi.x) for y in (lo.y, hi.y) for z in (lo.z, hi.z)]]
    iw = max(v.x for v in ecken) - min(v.x for v in ecken)
    ih = max(v.z for v in ecken) - min(v.z for v in ecken)
    zelle_w, zelle_h = max(B, 0.55 * L), max(B, 0.4 * H)
    iskala = min(zelle_w / iw, zelle_h / ih) * 0.95

    # Raster der Zeichenfläche: oben Seiten- und Vorderansicht, unten Draufsicht und Schrägbild
    x_s, x_v = L / 2, L + g + zelle_w / 2
    z_unten = zelle_h / 2
    z_oben = zelle_h + g + H / 2
    ansicht("Seitenansicht", seite, (x_s, z_oben))
    ansicht("Vorderansicht", vorn, (x_v, z_oben))
    ansicht("Draufsicht", oben, (x_s, z_unten))
    ansicht("Schrägbild", iso, (x_v, z_unten), iskala)

    t = 0.045 * (L + g + zelle_w)            # Schriftgröße
    dicke = t * 0.06
    # Beschriftung der Ansichten
    bl.text("SEITENANSICHT", L / 2, z_oben - H / 2 - t * 1.0, t * 0.55, "CENTER", mat=bl.orange)
    bl.text("VORDERANSICHT", x_v, z_oben - H / 2 - t * 1.0, t * 0.55, "CENTER", mat=bl.orange)
    bl.text("DRAUFSICHT", L / 2, z_unten - zelle_h / 2 - t * 1.0, t * 0.55, "CENTER", mat=bl.orange)
    bl.text("SCHRÄGBILD", x_v, z_unten - zelle_h / 2 - t * 1.0, t * 0.55, "CENTER", mat=bl.orange)
    # Maßketten
    v = t * 1.4
    bl.mass((0, z_oben + H / 2), (L, z_oben + H / 2), v, zahl_de(L), dicke, t * 0.7)                 # Länge
    bl.mass((0, z_oben - H / 2), (0, z_oben + H / 2), v, zahl_de(H), dicke, t * 0.7)                 # Höhe
    bl.mass((x_v - B / 2, z_oben + H / 2), (x_v + B / 2, z_oben + H / 2), v, zahl_de(B), dicke, t * 0.7)  # Breite
    bl.mass((0, z_unten - B / 2), (0, z_unten + B / 2), v, zahl_de(B), dicke, t * 0.7)               # Breite (Draufsicht)

    # Zeichenfläche + Seitenleiste (Stückliste, Daten, Schriftfeld)
    rand = t * 3.2
    zx0, zx1 = -rand, L + g + zelle_w + rand * 0.6
    zz0, zz1 = -t * 3.4, zelle_h + g + H + t * 4.6
    breite_l = (zx1 - zx0) * 0.42
    sx0, sx1 = zx1 + t * 0.8, zx1 + t * 0.8 + breite_l
    hoehe = zz1 - zz0
    # Blatt auf DIN-Querformat (1 : √2) bringen
    gesamt_w = sx1 - zx0 + rand * 0.8
    if gesamt_w / hoehe < math.sqrt(2): gesamt_w = hoehe * math.sqrt(2); sx1 = zx0 - rand * 0.4 + gesamt_w - rand * 0.4
    else: zz0 -= (gesamt_w / math.sqrt(2) - hoehe) / 2; zz1 += (gesamt_w / math.sqrt(2) - hoehe) / 2; hoehe = zz1 - zz0
    bx0, bz0 = zx0 - rand * 0.4, zz0 - rand * 0.4
    bx1, bz1 = bx0 + gesamt_w, bz0 + gesamt_w / math.sqrt(2)
    # Raster
    schritt = gross / 8
    k = 0
    x = zx0
    while x <= zx1 and k < 60: bl.strich((x, zz0), (x, zz1), dicke * 0.35, bl.raster, y=0.05); x += schritt; k += 1
    z = zz0; k = 0
    while z <= zz1 and k < 60: bl.strich((zx0, z), (zx1, z), dicke * 0.35, bl.raster, y=0.05); z += schritt; k += 1
    bl.rahmen(bx0, bz0, bx1, bz1, dicke * 1.2)
    bl.rahmen(bx0 + rand * 0.18, bz0 + rand * 0.18, bx1 - rand * 0.18, bz1 - rand * 0.18, dicke * 2.4)
    bl.strich((sx0, bz0 + rand * 0.18), (sx0, bz1 - rand * 0.18), dicke * 1.6)

    # Seitenleiste von oben nach unten
    px = sx0 + t * 0.7
    pw = bx1 - rand * 0.18 - px - t * 0.5
    z = bz1 - rand * 0.18 - t * 1.6
    titel = str(plan.get("titel") or "Friday-Bau")
    bl.text("STÜCKLISTE", px, z, t * 0.8, mat=bl.orange); z -= t * 1.25
    ts = t * 0.52
    spalten = (px, px + pw * 0.11, px + pw * 0.68, px + pw * 0.82)
    for s, txt in zip(spalten, ("Pos", "Bauabschnitt", "Teile", "Material")): bl.text(txt, s, z, ts, mat=bl.orange)
    z -= ts * 0.5; bl.strich((px, z), (px + pw, z), dicke * 0.8); z -= ts * 1.5
    zeilen = gruppen[:16]
    for nr, gr in enumerate(zeilen, 1):
        mats = {}
        for o in gr["objs"]: mats[o.get("friday_mat", "")] = mats.get(o.get("friday_mat", ""), 0) + 1
        haupt_mat = max(mats, key=mats.get) if mats else ""
        name = gr["titel"]
        name = name if len(name) <= 30 else name[:29] + "…"
        for s, txt in zip(spalten, (str(nr), name, str(len(gr["objs"])), mat_name(haupt_mat))): bl.text(txt, s, z, ts)
        z -= ts * 1.45
    if len(gruppen) > 16: bl.text(f"… und {len(gruppen) - 16} weitere Abschnitte", spalten[1], z, ts); z -= ts * 1.45
    z -= ts * 0.4; bl.strich((px, z), (px + pw, z), dicke * 0.8)
    bl.text(f"Summe: {len(objs)} Teile in {len(gruppen)} Bauabschnitten", px, z - ts * 1.5, ts); z -= ts * 4.6

    daten = [("Länge", zahl_de(L)), ("Breite", zahl_de(B)), ("Höhe", zahl_de(H))]
    for kz in (plan.get("kennzahlen") or [])[:7]:
        if isinstance(kz, dict) and kz.get("label") and kz.get("wert") and kz["label"] not in ("Länge", "Breite", "Höhe"):
            daten.append((str(kz["label"])[:22], str(kz["wert"])[:26]))
    bl.text("TECHNISCHE DATEN", px, z, t * 0.8, mat=bl.orange); z -= t * 1.2
    for lab, wert in daten[:10]:
        bl.text(lab, px, z, ts); bl.text(wert, px + pw * 0.45, z, ts); z -= ts * 1.45

    # Schriftfeld unten rechts
    fz0 = bz0 + rand * 0.18
    fh = t * 6.4
    bl.strich((sx0, fz0 + fh), (bx1 - rand * 0.18, fz0 + fh), dicke * 1.6)
    zeile = fz0 + fh - t * 1.35
    bl.text("F.R.Ai.D.A.Y · WERKSTATT", px, zeile, t * 0.62, mat=bl.orange)
    bl.text("BLAUPAUSE", px + pw, zeile, t * 0.62, "RIGHT", mat=bl.orange)
    zeile -= t * 1.35
    kurz = titel if len(titel) <= 34 else titel[:33] + "…"
    bl.text(kurz, px, zeile, t * 0.9)
    zeile -= t * 1.2
    papier = 0.42  # DIN A3 quer in Metern
    massstab = gesamt_w / papier
    stufen = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000, 20000, 50000]
    m = next((s for s in stufen if s >= massstab), round(massstab))
    bl.text(f"Maßstab 1:{m} (A3)   ·   Maße in Metern", px, zeile, ts)
    zeile -= ts * 1.5
    bl.text(f"Datum {time.strftime('%d.%m.%Y')}   ·   Blatt 1/1", px, zeile, ts)
    zeile -= ts * 1.5
    bl.text(f"Gezeichnet: Friday   ·   {programm}", px, zeile, ts)

    # Kamera (orthografisch) auf das ganze Blatt
    cam = bpy.data.objects.new("BP Kamera", bpy.data.cameras.new("BP Kamera"))
    sc.collection.objects.link(cam)
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = bx1 - bx0
    cam.location = ((bx0 + bx1) / 2, -gross * 10 - 10, (bz0 + bz1) / 2)
    cam.rotation_euler = (math.radians(90), 0, 0)
    cam.data.clip_start = 0.01; cam.data.clip_end = gross * 40 + 50
    sc.camera = cam
    sc.render.resolution_x, sc.render.resolution_y = 2400, round(2400 / math.sqrt(2))
    _freestyle(sc, vl, modell, (0.93, 0.96, 1.0), 1.6, "Blaupause")
    return render(sc, pfad, True)


def gruppen_bilden(objs, abschnitte, max_gruppen=16):
    """Teile nach Bauabschnitt; mehr als max_gruppen Abschnitte werden zusammengelegt."""
    je = {}
    for o in objs: je.setdefault(int(o.get("friday_abschnitt", 0)), []).append(o)
    reihen = sorted(je)
    gr = [{"titel": (abschnitte[a] if a < len(abschnitte) else f"Abschnitt {a + 1}"), "objs": je[a]} for a in reihen]
    while len(gr) > max_gruppen:
        # die beiden kleinsten Nachbarn zusammenlegen
        i = min(range(len(gr) - 1), key=lambda k: len(gr[k]["objs"]) + len(gr[k + 1]["objs"]))
        a, b = gr[i], gr.pop(i + 1)
        a["titel"] = a["titel"] if a["titel"] == b["titel"] else f"{a['titel']} + {b['titel']}"[:60]
        a["objs"] = a["objs"] + b["objs"]
    return gr


def schritt_bilder(sc, objs, gruppen, ordner, render, melde):
    """Ein Bild pro Bauabschnitt: bisher Gebautes normal, die neuen Teile orange umrandet."""
    os.makedirs(ordner, exist_ok=True)
    neu = bpy.data.collections.new("Friday Neu")
    sc.collection.children.link(neu)  # ohne Verknüpfung zählt Blender die Nutzer falsch
    vl = sc.view_layers[0]
    linien = _freestyle(sc, vl, neu, NEU, 3.6, "Neue Teile")
    alt_x, alt_y = sc.render.resolution_x, sc.render.resolution_y
    sc.render.resolution_x, sc.render.resolution_y = 1280, 720
    fehler = []
    try:
        for o in objs: o.hide_render = True
        for k, gr in enumerate(gruppen):
            for o in list(neu.objects): neu.objects.unlink(o)
            for o in gr["objs"]:
                o.hide_render = False
                neu.objects.link(o)
            pfad = os.path.join(ordner, f"schritt-{k + 1:02d}.jpg")
            try:
                render(sc, pfad, False)
                if os.path.exists(pfad): melde("schritt", f"Schritt {k + 1}/{len(gruppen)}: {gr['titel']}", pfad, teile=len(gr["objs"]))
            except Exception as e:
                fehler.append(f"Schritt {k + 1}: {str(e)[:100]}")
    finally:
        for o in list(neu.objects): neu.objects.unlink(o)
        vl.freestyle_settings.linesets.remove(linien)
        sc.collection.children.unlink(neu)
        bpy.data.collections.remove(neu)
        for o in objs: o.hide_render = False
        sc.render.use_freestyle = False
        sc.render.resolution_x, sc.render.resolution_y = alt_x, alt_y
    return fehler
