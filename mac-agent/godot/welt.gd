# Friday-Bauwelt (v9.3.0): lädt Fridays Bau (bau.glb), macht ihn begehbar und setzt dich davor.
# Steuerung: W A S D laufen · Maus umsehen · Leertaste springen · Shift rennen · F fliegen an/aus
#            (im Flug: Leertaste hoch, C runter) · R zurück zum Start · Esc Maus frei · Q beenden
extends Node3D

var spieler: CharacterBody3D
var kopf: Node3D
var kamera: Camera3D
var hinweis: Label
var fliegen := false
var tempo := 6.0
var start := Vector3.ZERO
var blick := Vector2.ZERO
const SCHWERKRAFT := 18.0

func _ready() -> void:
	var info := {}
	if FileAccess.file_exists("res://bau.json"):
		info = JSON.parse_string(FileAccess.get_file_as_string("res://bau.json"))
		if typeof(info) != TYPE_DICTIONARY: info = {}
	var titel := str(info.get("titel", "Friday-Bau"))
	DisplayServer.window_set_title("Friday Bauwelt · " + titel)

	# Himmel, Sonne, Licht
	var umgebung := WorldEnvironment.new()
	var env := Environment.new()
	var himmel := Sky.new()
	var sky_mat := ProceduralSkyMaterial.new()
	himmel.sky_material = sky_mat
	env.background_mode = Environment.BG_SKY
	env.sky = himmel
	env.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
	env.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	env.ssao_enabled = true
	umgebung.environment = env
	add_child(umgebung)
	var sonne := DirectionalLight3D.new()
	sonne.rotation_degrees = Vector3(-50, -40, 0)
	sonne.shadow_enabled = true
	sonne.directional_shadow_max_distance = 1500.0
	add_child(sonne)

	# Fridays Bau laden (zur Laufzeit, ohne Import-Schritt)
	var doc := GLTFDocument.new()
	var zustand := GLTFState.new()
	var fehler := doc.append_from_file(ProjectSettings.globalize_path("res://bau.glb"), zustand)
	if fehler != OK:
		push_error("bau.glb ließ sich nicht laden (%d)" % fehler)
		return
	var bau: Node3D = doc.generate_scene(zustand)
	add_child(bau)
	var kiste := AABB()
	var erste := true
	for m in bau.find_children("*", "MeshInstance3D", true, false):
		var mi := m as MeshInstance3D
		mi.create_trimesh_collision()  # alles ist begehbar
		var a: AABB = mi.global_transform * mi.get_aabb()
		kiste = a if erste else kiste.merge(a)
		erste = false
	var groesse := kiste.size.length()
	tempo = clamp(groesse / 60.0, 4.0, 25.0)

	# Spieler: Kapsel mit Kamera
	spieler = CharacterBody3D.new()
	var form := CollisionShape3D.new()
	var kapsel := CapsuleShape3D.new()
	kapsel.radius = 0.35
	kapsel.height = 1.8
	form.shape = kapsel
	spieler.add_child(form)
	kopf = Node3D.new()
	kopf.position.y = 0.75
	spieler.add_child(kopf)
	kamera = Camera3D.new()
	kamera.far = max(4000.0, groesse * 6.0)
	kamera.fov = 70
	kopf.add_child(kamera)
	add_child(spieler)

	# Start: vorne am Bau, auf der Mittellinie, von oben auf den Boden fallen lassen
	var mitte := kiste.get_center()
	var lang_x := kiste.size.x >= kiste.size.z
	if lang_x:
		start = Vector3(kiste.position.x + kiste.size.x * 0.1, kiste.end.y + 3.0, mitte.z)
		blick.x = -PI / 2
	else:
		start = Vector3(mitte.x, kiste.end.y + 3.0, kiste.position.z + kiste.size.z * 0.1)
		blick.x = PI
	if groesse < 25.0:  # kleine Modelle (Auto, Maschine): davor stehen statt drauf
		start = Vector3(kiste.end.x + 4.0, kiste.position.y + 1.0, mitte.z)
		blick.x = PI / 2
		fliegen = false
	spieler.position = start

	# Hinweis oben links
	var leiste := CanvasLayer.new()
	hinweis = Label.new()
	hinweis.position = Vector2(18, 14)
	hinweis.add_theme_font_size_override("font_size", 18)
	hinweis.add_theme_color_override("font_outline_color", Color(0, 0, 0))
	hinweis.add_theme_constant_override("outline_size", 6)
	leiste.add_child(hinweis)
	add_child(leiste)
	_hinweis(titel)
	if not ("--write-movie" in OS.get_cmdline_args()):  # Probeaufnahme: Maus nicht fangen
		Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
	print("FRIDAY_WELT bereit teile=%d groesse=%.1f start=%s" % [bau.find_children("*", "MeshInstance3D", true, false).size(), groesse, str(start)])

func _hinweis(titel := "") -> void:
	if titel != "": hinweis.set_meta("titel", titel)
	hinweis.text = "Friday Bauwelt · %s\nW A S D laufen · Maus umsehen · Leertaste springen · Shift rennen\nF %s · R zum Start · Esc Maus frei · Q beenden" % [hinweis.get_meta("titel", ""), "Laufen" if fliegen else "Fliegen"]

func _unhandled_input(e: InputEvent) -> void:
	if e is InputEventMouseMotion and Input.mouse_mode == Input.MOUSE_MODE_CAPTURED:
		blick.x -= e.relative.x * 0.0025
		blick.y = clamp(blick.y - e.relative.y * 0.0025, -1.45, 1.45)
	elif e is InputEventMouseButton and e.pressed:
		Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
	elif e is InputEventKey and e.pressed and not e.echo:
		match e.keycode:
			KEY_ESCAPE: Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
			KEY_F:
				fliegen = not fliegen
				_hinweis()
			KEY_R:
				spieler.position = start
				spieler.velocity = Vector3.ZERO
			KEY_Q: get_tree().quit()

func _physics_process(dt: float) -> void:
	if spieler == null: return
	spieler.rotation.y = blick.x
	kopf.rotation.x = blick.y
	var ein := Input.get_vector("ui_left", "ui_right", "ui_up", "ui_down")
	if Input.is_key_pressed(KEY_A): ein.x -= 1
	if Input.is_key_pressed(KEY_D): ein.x += 1
	if Input.is_key_pressed(KEY_W): ein.y -= 1
	if Input.is_key_pressed(KEY_S): ein.y += 1
	ein = ein.limit_length(1.0)
	var v := tempo * (3.0 if Input.is_key_pressed(KEY_SHIFT) else 1.0)
	if fliegen:
		var richtung := (kamera.global_transform.basis * Vector3(ein.x, 0, ein.y))
		if Input.is_key_pressed(KEY_SPACE): richtung.y += 1
		if Input.is_key_pressed(KEY_C): richtung.y -= 1
		spieler.velocity = richtung.limit_length(1.0) * v * 2.0
	else:
		var r := (spieler.global_transform.basis * Vector3(ein.x, 0, ein.y))
		spieler.velocity.x = r.x * v
		spieler.velocity.z = r.z * v
		if spieler.is_on_floor():
			if Input.is_key_pressed(KEY_SPACE): spieler.velocity.y = 6.5
		else:
			spieler.velocity.y -= SCHWERKRAFT * dt
	spieler.move_and_slide()
	if spieler.position.y < start.y - 2000.0:  # ins Leere gefallen
		spieler.position = start
		spieler.velocity = Vector3.ZERO
