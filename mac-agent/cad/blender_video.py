"""Friday-Bauvideo (v7.10.0): man sieht, wie Friday baut – Teil für Teil, mit Werkzeugen.

Läuft IN Blender:  Blender -b <bau.blend> --python blender_video.py -- <video.mp4>

Öffnet die .blend aus blender_bau.py und animiert den Bau:
  - die Teile kommen in Bau-Reihenfolge (Abschnitt für Abschnitt) von oben und setzen auf
  - ein Turmdrehkran dreht sich zu den großen Teilen, der Haken bringt sie an ihren Platz
  - Schweißfunken bei Stahl/Metall, Staub bei Beton, Erde und Stein
  - Untertitel je Abschnitt mit den Werkzeugen, die Friday gerade benutzt
  - die Kamera fährt langsam um die Baustelle
Speichert das MP4 und die .blend mit der Animation (Leertaste in Blender spielt sie ab).
Ausgabe: eine JSON-Zeile mit FRIDAY_JSON-Präfix. Liest nur Daten aus der .blend, kein Code.
"""
import bpy, bmesh, glob, json, math, os, random, sys, time
from mathutils import Vector, Matrix

args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
ziel = args[0] if args else os.path.splitext(bpy.data.filepath)[0] + "-bau.mp4"
start = time.time()
FPS = 24
METALL = ("stahl", "seil", "chrom", "alu", "titan", "kupfer", "edelstahl", "metall", "rahmen", "hydraulik", "maschine", "grau")
STAUB = ("beton", "erde", "fels", "schotter", "stein", "estrich", "asphalt", "gras", "ziegel", "putz", "fassade", "sockel")
ERDE = ("erde", "fels", "gras", "schotter", "fluss")
KRAN_FARBE = (0.95, 0.62, 0.05, 1)


def mat(name, farbe, rau=0.5, metall=0.0, licht=0.0, alpha=1.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF")
    b.inputs["Base Color"].default_value = farbe
    b.inputs["Roughness"].default_value = rau
    b.inputs["Metallic"].default_value = metall
    if licht:
        for n in ("Emission Color", "Emission"):
            if n in b.inputs: b.inputs[n].default_value = farbe; break
        if "Emission Strength" in b.inputs: b.inputs["Emission Strength"].default_value = licht
    if alpha < 1:
        b.inputs["Alpha"].default_value = alpha
        if hasattr(m, "surface_render_method"): m.surface_render_method = "BLENDED"
        elif hasattr(m, "blend_method"): m.blend_method = "BLEND"
    return m


def klotz(name, groesse, ort, material, eltern=None, kugel=False):
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    if kugel: bmesh.ops.create_uvsphere(bm, u_segments=12, v_segments=8, radius=0.5)
    else: bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=groesse, verts=bm.verts); bm.to_mesh(me); bm.free()
    if kugel:
        for p in me.polygons: p.use_smooth = True
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    me.materials.append(material)
    if eltern: ob.parent = eltern
    ob.location = ort
    return ob


def leer(name, ort=(0, 0, 0), eltern=None):
    ob = bpy.data.objects.new(name, None); bpy.context.scene.collection.objects.link(ob)
    if eltern: ob.parent = eltern
    ob.location = ort
    return ob


def zeigen(ob, ab, bis=None):
    """Sichtbar ab Frame `ab` (bis `bis`), vorher und danach ausgeblendet – harte Sprünge."""
    pref = bpy.context.preferences.edit; alt = pref.keyframe_new_interpolation_type
    pref.keyframe_new_interpolation_type = "CONSTANT"
    for f, aus in ((0, True), (ab, False)) + (((bis, True),) if bis else ()):
        if f < 0: continue
        ob.hide_render = aus; ob.keyframe_insert("hide_render", frame=f)
        ob.hide_viewport = aus; ob.keyframe_insert("hide_viewport", frame=f)
    pref.keyframe_new_interpolation_type = alt


def taste(ob, pfad, frame, wert=None, idx=-1):
    if wert is not None:
        if idx >= 0: getattr(ob, pfad)[idx] = wert
        else: setattr(ob, pfad, wert)
    ob.keyframe_insert(pfad, frame=frame, index=idx)


def main():
    sc = bpy.context.scene
    cam = sc.camera
    teile = sorted([o for o in sc.objects if o.type == "MESH" and "friday_nr" in o], key=lambda o: o["friday_nr"])
    if not teile:  # ältere .blend (vor v7.10.0): Teile aus Fridays Sammlung, in ihrer Reihenfolge, ein Abschnitt
        for k, o in enumerate(o for c in sc.collection.children for o in c.all_objects if o.type == "MESH"):
            o["friday_nr"] = k; o["friday_abschnitt"] = 0
            o["friday_mat"] = o.active_material.name if o.active_material else ""
            teile.append(o)
    if not teile or not cam:
        raise ValueError("In der Blender-Datei fehlen Friday-Bauteile oder die Kamera.")
    abschnitte = json.loads(sc.get("friday_abschnitte", "[]")) or ["Bau"]
    titel = sc.get("friday_titel", "") or "Friday baut"
    random.seed(7)

    # Größe der Baustelle
    pts = [o.matrix_world @ Vector(c) for o in teile for c in o.bound_box]
    lo = Vector((min(v.x for v in pts), min(v.y for v in pts), min(v.z for v in pts)))
    hi = Vector((max(v.x for v in pts), max(v.y for v in pts), max(v.z for v in pts)))
    mitte, groesse = (lo + hi) / 2, hi - lo
    L = max(groesse.x, groesse.y, groesse.z, 1e-3)
    gross = groesse.length

    # Zeitplan: Abschnitte nacheinander, jeder bekommt Zeit nach Teilezahl (mindestens 1,6 s)
    n = len(teile)
    bau = int(max(170, min(380, n * 1.1)))
    je_abschnitt = {}
    for o in teile: je_abschnitt.setdefault(int(o.get("friday_abschnitt", 0)), []).append(o)
    reihen = sorted(je_abschnitt)
    min_len = 38
    gewicht = {a: len(je_abschnitt[a]) for a in reihen}
    rest = max(0, bau - min_len * len(reihen))
    summe = sum(gewicht.values()) or 1
    # v7.10.0: Das Video beginnt mit Fridays Blaupause (3,5 s), dann wird gebaut
    blaupausen = sorted(glob.glob(os.path.join(os.path.dirname(bpy.data.filepath), "*-blaupause.jpg")))
    INTRO = 84 if blaupausen else 0
    f = 14 + INTRO
    plan_f = {}  # Objekt -> (start, landung)
    abschnitt_f = {}
    for a in reihen:
        dauer = min_len + int(rest * gewicht[a] / summe)
        abschnitt_f[a] = (f, f + dauer)
        obs = je_abschnitt[a]
        flug = max(5, min(14, int(dauer * 0.35)))
        for k, o in enumerate(obs):
            s0 = f + int((dauer - flug) * k / max(1, len(obs)))
            plan_f[o] = (s0, s0 + flug)
        f += dauer
    ende_bau = f + 6
    ende = ende_bau + 48
    sc.frame_start, sc.frame_end = 1, ende
    sc.render.fps = FPS

    # Große Teile trägt der Kran (höchstens ~1 pro 9 Frames), der Rest fällt von etwas oben ein
    def vol(o):
        d = o.dimensions; return d.x * d.y * d.z + 1e-9
    kran_teile = set()
    letzte = -99
    for a in reihen:
        obs = je_abschnitt[a]
        vols = sorted(vol(o) for o in obs)
        grenze = vols[int(len(vols) * 0.4)]
        # nach Zeit, immer erst wenn der Haken wieder frei ist; kleine Teile bleiben dem Schrauber
        for o in sorted(obs, key=lambda o: plan_f[o][0]):
            if plan_f[o][0] >= letzte + 6 and vol(o) >= grenze:
                kran_teile.add(o); letzte = plan_f[o][1] + 4

    # Teile animieren
    for o in teile:
        s0, s1 = plan_f[o]
        ziel_ort = o.location.copy()
        hub = L * (0.16 if o in kran_teile else 0.035)
        o.location = ziel_ort + Vector((0, 0, hub)); o.keyframe_insert("location", frame=s0)
        o.location = ziel_ort; o.keyframe_insert("location", frame=s1)
        zeigen(o, s0)

    # Turmdrehkran hinter der Baustelle (Kamera schaut von -y)
    gelb = mat("Kran", KRAN_FARBE, 0.45, 0.2)
    dunkel = mat("Kran dunkel", (0.08, 0.08, 0.09, 1), 0.6, 0.5)
    seil_m = mat("Kranseil", (0.15, 0.15, 0.16, 1), 0.4, 0.9)
    fuss = Vector((mitte.x - groesse.x * 0.08, hi.y + max(groesse.y * 0.25, L * 0.06), lo.z))
    H = hi.z - lo.z + max(L * 0.14, (hi.z - lo.z) * 0.35)
    t = max(L * 0.012, 0.05)
    reich = max((Vector((p.x, p.y, 0)) - Vector((fuss.x, fuss.y, 0))).length for p in pts) * 1.04
    kran = leer("Friday-Kran", fuss)
    klotz("Kran Fundament", (t * 4, t * 4, t * 0.8), (0, 0, t * 0.4), dunkel, kran)
    klotz("Kran Mast", (t, t, H), (0, 0, H / 2), gelb, kran)
    dreh = leer("Kran Drehwerk", (0, 0, H), kran)
    klotz("Kran Ausleger", (reich + t, t * 0.8, t * 0.8), (reich / 2, 0, t * 0.4), gelb, dreh)
    klotz("Kran Gegenausleger", (reich * 0.28, t * 0.8, t * 0.8), (-reich * 0.14, 0, t * 0.4), gelb, dreh)
    klotz("Kran Gegengewicht", (t * 3, t * 2.2, t * 2.2), (-reich * 0.25, 0, -t * 0.5), dunkel, dreh)
    klotz("Kran Führerhaus", (t * 1.8, t * 1.6, t * 1.5), (t * 1.2, -t * 1.2, -t * 0.4), mat("Kabine", (0.55, 0.7, 0.8, 1), 0.1, 0.3), dreh)
    klotz("Kran Turmspitze", (t * 0.7, t * 0.7, t * 3), (0, 0, t * 1.8), gelb, dreh)
    katze = leer("Kran Laufkatze", (reich * 0.5, 0, 0), dreh)
    klotz("Laufkatze", (t * 1.6, t * 1.4, t * 0.6), (0, 0, 0), dunkel, katze)
    seil = klotz("Kranseil", (t * 0.12, t * 0.12, 1.0), (0, 0, 0), seil_m, katze)
    for v in seil.data.vertices: v.co.z -= 0.5  # Ursprung oben, das Seil hängt nach unten
    haken = klotz("Kranhaken", (t * 0.9, t * 0.9, t * 0.9), (0, 0, -H * 0.3), mat("Haken", (0.9, 0.1, 0.08, 1), 0.4, 0.3), katze)

    def kran_ziel(frame, p_welt, unter_haken):
        lokal = Vector((p_welt.x - fuss.x, p_welt.y - fuss.y))
        winkel = math.atan2(lokal.y, lokal.x)
        letzter = dreh.get("_w")
        if letzter is not None:
            while winkel - letzter > math.pi: winkel -= 2 * math.pi
            while winkel - letzter < -math.pi: winkel += 2 * math.pi
        dreh["_w"] = winkel
        taste(dreh, "rotation_euler", frame, winkel, 2)
        taste(katze, "location", frame, max(t * 2, min(reich, lokal.length)), 0)
        laenge = max(t, (fuss.z + H) - unter_haken)
        taste(seil, "scale", frame, laenge, 2)
        taste(haken, "location", frame, -laenge, 2)

    for o in sorted(kran_teile, key=lambda o: plan_f[o][0]):
        s0, s1 = plan_f[o]
        ziel_ort = o.matrix_world.translation.copy()  # aktuell (Frame-unabhängig gesetzt: Landeort)
        top = max((o.matrix_world @ Vector(c)).z for c in o.bound_box)
        hub = L * 0.16
        kran_ziel(max(1, s0 - 1), ziel_ort, top + hub + t)
        kran_ziel(s1, ziel_ort, top + t)
        kran_ziel(s1 + 4, ziel_ort, top + t + L * 0.05)  # Haken los, kurz hoch
    if not kran_teile:
        kran_ziel(1, mitte, hi.z)
    kran_ziel(ende_bau + 10, Vector((fuss.x + reich * 0.4, fuss.y, 0)), fuss.z + H * 0.6)

    # Funken (Schweißen) und Staub (Beton, Erde) – kleine Vorräte, die wiederverwendet werden
    funke_m = mat("Funke", (1.0, 0.62, 0.18, 1), 0.3, 0, licht=40)
    staub_m = mat("Staub", (0.62, 0.58, 0.52, 1), 1.0, 0, alpha=0.45)
    funken, staube = [], []
    r_f = max(L * 0.006, 0.02)
    for i in range(10):
        ob = klotz(f"Schweißfunke {i}", (r_f, r_f, r_f), (0, 0, 0), funke_m, kugel=True)
        li = bpy.data.lights.new(f"Schweißlicht {i}", "POINT"); li.color = (1, 0.65, 0.3)
        li.energy = 400 * (r_f * 40) ** 2; li.shadow_soft_size = r_f
        lo_ = bpy.data.objects.new(li.name, li); sc.collection.objects.link(lo_); lo_.parent = ob
        funken.append([ob, lo_, -99])
    for i in range(10):
        ob = klotz(f"Staubwolke {i}", (1, 1, 1), (0, 0, 0), staub_m, kugel=True)
        staube.append([ob, None, -99])

    def effekt(vorrat, frame, ort, dauer, groesse):
        frei = next((v for v in vorrat if v[2] + 1 < frame), None)
        if not frei: return False
        ob = frei[0]
        pref = bpy.context.preferences.edit; alt = pref.keyframe_new_interpolation_type
        pref.keyframe_new_interpolation_type = "CONSTANT"
        ob.location = ort; ob.keyframe_insert("location", frame=frame)
        pref.keyframe_new_interpolation_type = alt
        ob.scale = (groesse * 0.4,) * 3; ob.keyframe_insert("scale", frame=frame)
        ob.scale = (groesse * random.uniform(0.9, 1.4),) * 3; ob.keyframe_insert("scale", frame=frame + dauer)
        for x in [ob] + ([frei[1]] if frei[1] else []):
            for fr, aus in ((frame, False), (frame + dauer, True)):
                pref.keyframe_new_interpolation_type = "CONSTANT"
                x.hide_render = aus; x.keyframe_insert("hide_render", frame=fr)
                x.hide_viewport = aus; x.keyframe_insert("hide_viewport", frame=fr)
                pref.keyframe_new_interpolation_type = alt
        frei[2] = frame + dauer
        return True

    for v in funken + staube:
        for x in [v[0]] + ([v[1]] if v[1] else []):
            x.hide_render = True; x.keyframe_insert("hide_render", frame=0)
            x.hide_viewport = True; x.keyframe_insert("hide_viewport", frame=0)

    werkzeuge = {a: {"Kran"} if any(o in kran_teile for o in je_abschnitt[a]) else set() for a in reihen}
    for o in teile:
        s0, s1 = plan_f[o]
        m = str(o.get("friday_mat", "")).lower()
        a = int(o.get("friday_abschnitt", 0))
        bb = [o.matrix_world @ Vector(c) for c in o.bound_box]
        unten = Vector((sum(p.x for p in bb) / 8, sum(p.y for p in bb) / 8, min(p.z for p in bb)))
        if any(k in m for k in METALL):
            werkzeuge[a].add("Schweißgerät")
            effekt(funken, s1, unten + Vector((random.uniform(-1, 1) * o.dimensions.x * 0.3, 0, 0)), 5, 1.0)
        elif any(k in m for k in STAUB):
            werkzeuge[a].add("Bagger" if any(k in m for k in ERDE) else "Betonpumpe")
            effekt(staube, s1, unten, 9, max(min(o.dimensions.x, o.dimensions.y, L * 0.08), L * 0.015))
        else:
            werkzeuge[a].add("Akkuschrauber")

    # Kamera: langsame Fahrt um die Baustelle
    drehpunkt = leer("Kamerafahrt", mitte)
    welt = cam.matrix_world.copy()
    cam.parent = drehpunkt; cam.matrix_parent_inverse = drehpunkt.matrix_world.inverted(); cam.matrix_world = welt
    taste(drehpunkt, "rotation_euler", 1, math.radians(-24), 2)
    taste(drehpunkt, "rotation_euler", ende, math.radians(14), 2)

    # Untertitel unten im Bild (an der Kamera befestigt)
    d = max(cam.data.clip_start * 4, gross * 0.02)
    hb = d * 18 / cam.data.lens; hh = hb * 9 / 16
    schrift_m = mat("Untertitel", (1, 1, 1, 1), 1, 0, licht=6)
    platte_m = mat("Untertitel Hintergrund", (0.01, 0.015, 0.03, 1), 1, 0, alpha=0.62)
    platte = klotz("Untertitel Leiste", (hb * 2.2, hh * 0.36, d * 0.001), (0, -hh * 0.8, -d * 1.001), platte_m, cam)
    if hasattr(platte, "visible_shadow"): platte.visible_shadow = False

    def untertitel(text, ab, bis):
        cu = bpy.data.curves.new("Text", "FONT"); cu.body = text; cu.size = hh * 0.1; cu.align_x = "LEFT"; cu.align_y = "CENTER"
        cu.space_line = 1.15
        ob = bpy.data.objects.new("Untertitel", cu); sc.collection.objects.link(ob)
        ob.data.materials.append(schrift_m); ob.parent = cam
        ob.location = (-hb * 0.92, -hh * 0.8, -d)
        if hasattr(ob, "visible_shadow"): ob.visible_shadow = False
        zeigen(ob, ab, bis)

    if INTRO:
        bild = bpy.data.images.load(blaupausen[-1])
        def leucht(name, farbe=None):  # reines Leuchten: das Blatt sieht aus wie gezeichnet, kein Licht der Szene
            m = bpy.data.materials.new(name); m.use_nodes = True
            nt = m.node_tree
            for n in list(nt.nodes): nt.nodes.remove(n)
            em = nt.nodes.new("ShaderNodeEmission"); em.inputs[1].default_value = 1.0
            nt.links.new(em.outputs[0], nt.nodes.new("ShaderNodeOutputMaterial").inputs[0])
            if farbe: em.inputs[0].default_value = farbe
            else:
                tex = nt.nodes.new("ShaderNodeTexImage"); tex.image = bild
                nt.links.new(tex.outputs[0], em.inputs[0])
            return m
        bm_ = leucht("Blaupause")
        hinter = klotz("Blaupause Hintergrund", (hb * 2.4, hh * 2.4, d * 0.001), (0, 0, -d * 1.004), leucht("Blaupapier", (0.004, 0.03, 0.12, 1)), cam)
        # Platz zwischen oberem Bildrand und der Untertitel-Leiste
        hoch = hh * 1.5; breit = hoch * bild.size[0] / max(1, bild.size[1])
        if breit > hb * 1.9: breit = hb * 1.9; hoch = breit * bild.size[1] / max(1, bild.size[0])
        me = bpy.data.meshes.new("Blaupause"); me.from_pydata([(-breit / 2, -hoch / 2, 0), (breit / 2, -hoch / 2, 0), (breit / 2, hoch / 2, 0), (-breit / 2, hoch / 2, 0)], [], [(0, 1, 2, 3)])
        me.uv_layers.new(); uv = me.uv_layers[0].data
        for i, (u, v) in enumerate(((0, 0), (1, 0), (1, 1), (0, 1))): uv[i].uv = (u, v)
        me.materials.append(bm_)
        blatt = bpy.data.objects.new("Blaupause", me); sc.collection.objects.link(blatt); blatt.parent = cam
        blatt.location = (0, hh * 0.2, -d * 1.003)
        for ob in (hinter, blatt):
            if hasattr(ob, "visible_shadow"): ob.visible_shadow = False
            zeigen(ob, 1, INTRO)
        untertitel(f"Friday zeichnet die Blaupause: {titel}\nWerkzeug: Blender", 1, INTRO)
    untertitel(f"Friday baut: {titel}\nWerkzeug: Kran wird aufgestellt", INTRO + 1, abschnitt_f[reihen[0]][0])
    for k, a in enumerate(reihen):
        name = abschnitte[a] if a < len(abschnitte) else f"Abschnitt {a + 1}"
        wz = ", ".join(sorted(werkzeuge[a], key=["Kran", "Bagger", "Betonpumpe", "Schweißgerät", "Akkuschrauber"].index)) or "Hände"
        bis = abschnitt_f[reihen[k + 1]][0] if k + 1 < len(reihen) else ende_bau
        untertitel(f"Schritt {k + 1}/{len(reihen)}: {name}\nWerkzeug: {wz}", abschnitt_f[a][0], bis)
    untertitel(f"Fertig, Chef! {titel}\n{n} Teile verbaut", ende_bau, None)

    # Video rendern (Eevee, 1280×720)
    r = sc.render
    r.resolution_x, r.resolution_y, r.resolution_percentage = 1280, 720, 100
    for eng in ("BLENDER_EEVEE_NEXT", "BLENDER_EEVEE"):
        try: r.engine = eng; break
        except TypeError: continue
    try: sc.eevee.taa_render_samples = 16
    except Exception: pass
    s = r.image_settings
    if hasattr(s, "media_type"): s.media_type = "VIDEO"
    s.file_format = "FFMPEG"
    r.ffmpeg.format = "MPEG4"; r.ffmpeg.codec = "H264"
    try: r.ffmpeg.constant_rate_factor = "MEDIUM"
    except TypeError: pass
    try: r.ffmpeg.ffmpeg_preset = "GOOD"
    except TypeError: pass
    r.ffmpeg.audio_codec = "NONE"
    basis = os.path.splitext(ziel)[0]
    for alt in glob.glob(basis + "*.mp4"):
        os.remove(alt)
    r.filepath = basis
    r.use_file_extension = True
    bpy.ops.render.render(animation=True)
    erzeugt = sorted(glob.glob(basis + "*.mp4"), key=os.path.getmtime)
    if not erzeugt:
        raise RuntimeError("Blender hat kein Video geschrieben.")
    if erzeugt[-1] != ziel:
        os.replace(erzeugt[-1], ziel)
    sc.frame_set(ende)
    bpy.context.preferences.filepaths.save_version = 0  # keine .blend1-Sicherung daneben
    bpy.ops.wm.save_mainfile()
    return {"ok": True, "video": ziel, "frames": ende, "sekunden": round(ende / FPS, 1), "teile": n,
            "abschnitte": len(reihen), "dauer_s": round(time.time() - start, 1)}


try:
    ergebnis = main()
except Exception as e:
    ergebnis = {"ok": False, "error": str(e)[:300]}
print("FRIDAY_JSON" + json.dumps(ergebnis, ensure_ascii=False))
