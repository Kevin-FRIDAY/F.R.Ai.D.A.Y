"""Friday 3D-Engine: läuft IN Blender (blender -b --factory-startup --python engine_blender.py -- <glb> <zielordner>).
GLB importieren -> FBX + OBJ + .blend speichern + Vorschaubild (Workbench) rendern. Ausgabe: eine JSON-Zeile mit FRIDAY_JSON-Präfix."""
import bpy, sys, json, os, math
from mathutils import Vector
args = sys.argv[sys.argv.index("--") + 1:]
glb, ziel = args[0], args[1]
os.makedirs(ziel, exist_ok=True)
name = os.path.splitext(os.path.basename(glb))[0]
erg = {"ok": True, "programm": "Blender " + bpy.app.version_string, "dateien": [], "fehler": []}
try:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=glb)
    objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    erg["objekte"] = len(objs)
    def merke(p, fmt):
        if os.path.exists(p): erg["dateien"].append({"pfad": p, "format": fmt, "bytes": os.path.getsize(p)})
    p = os.path.join(ziel, name + ".fbx")
    try:
        bpy.ops.export_scene.fbx(filepath=p, use_selection=False); merke(p, "FBX")
    except Exception as e: erg["fehler"].append("FBX: " + str(e)[:150])
    p = os.path.join(ziel, name + "-blender.obj")
    try:
        bpy.ops.wm.obj_export(filepath=p); merke(p, "OBJ (Blender)")
    except Exception as e: erg["fehler"].append("OBJ: " + str(e)[:150])
    # Vorschau: Kamera auf Hüllquader ausrichten
    pts = [o.matrix_world @ Vector(c) for o in objs for c in o.bound_box]
    if pts:
        lo = Vector((min(v.x for v in pts), min(v.y for v in pts), min(v.z for v in pts)))
        hi = Vector((max(v.x for v in pts), max(v.y for v in pts), max(v.z for v in pts)))
        mitte, gross = (lo + hi) / 2, max((hi - lo).length, 1e-3)
        cam = bpy.data.objects.new("Kamera", bpy.data.cameras.new("Kamera"))
        bpy.context.scene.collection.objects.link(cam)
        cam.location = mitte + Vector((1.2, -1.6, 0.9)) * gross
        cam.rotation_euler = (mitte - cam.location).to_track_quat("-Z", "Y").to_euler()
        cam.data.clip_end = gross * 20
        sc = bpy.context.scene; sc.camera = cam
        sc.render.engine = "BLENDER_WORKBENCH"
        sc.render.resolution_x, sc.render.resolution_y = 1200, 800
        sc.display.shading.light = "STUDIO"; sc.display.shading.color_type = "MATERIAL"
        sc.display.shading.show_cavity = True
        sc.render.film_transparent = True
        p = os.path.join(ziel, name + "-vorschau.png"); sc.render.filepath = p
        try:
            bpy.ops.render.render(write_still=True); merke(p, "PNG (Blender-Vorschau)")
        except Exception as e: erg["fehler"].append("Render: " + str(e)[:150])
    p = os.path.join(ziel, name + ".blend")
    bpy.ops.wm.save_as_mainfile(filepath=p); merke(p, "BLEND (Blender nativ)")
except Exception as e:
    erg = {"ok": False, "error": str(e)[:300]}
print("FRIDAY_JSON" + json.dumps(erg, ensure_ascii=False))
