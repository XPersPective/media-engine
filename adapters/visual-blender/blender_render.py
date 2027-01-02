# Blender 5.3.1 EEVEE final render engine — reads the EXACT same scene.json as Three.js!
# Usage: blender --background --python blender_render.py -- scene.json frames_char out_frames
import bpy, os, sys, json, math, time, random, subprocess

argv = sys.argv
if "--" in argv:
    args = argv[argv.index("--") + 1:]
else:
    args = []

BASE = os.path.dirname(os.path.abspath(__file__))
gate = os.path.abspath(os.path.join(BASE, "..", "..", "core", "authorize-script.mjs"))
node = os.environ.get("MEDIA_NODE", "node")
subprocess.run([node, gate, "blender", *args[3:]], check=True)
scene_path = args[0] if len(args) > 0 else os.path.join(BASE, "scene.json")
char_dir = args[1] if len(args) > 1 else os.path.join(BASE, "frames_char")
out_dir = args[2] if len(args) > 2 else os.path.join(BASE, "blender_frames")
os.makedirs(out_dir, exist_ok=True)

with open(scene_path, "r", encoding="utf-8") as f:
    cfg = json.load(f)

W = cfg.get("width", 1280)
H = cfg.get("height", 720)
FPS = cfg.get("fps", 24)
DUR = cfg.get("duration", 12.0)
FRAMES = int(round(DUR * FPS))
M = cfg.get("mood", {})

def hex_rgb(h):
    h = h.lstrip("#")
    return tuple(pow(int(h[i:i+2], 16) / 255.0, 2.2) for i in (0, 2, 4))

def ease(x):
    x = max(0.0, min(1.0, x))
    return 4 * x * x * x if x < 0.5 else 1 - pow(-2 * x + 2, 3) / 2

def three_to_bl(p):
    # Three.js (x right, y up, z toward viewer) -> Blender (x right, y forward/-z, z up)
    return (p[0], -p[2], p[1])

t0 = time.time()
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.frame_start = 1
scene.frame_end = FRAMES
scene.render.fps = FPS
scene.render.resolution_x = W
scene.render.resolution_y = H
scene.render.image_settings.file_format = 'JPEG'
scene.render.image_settings.quality = 92
scene.render.filepath = os.path.join(out_dir, "b_")

for eng in ('BLENDER_EEVEE_NEXT', 'BLENDER_EEVEE'):
    try:
        scene.render.engine = eng
        break
    except Exception:
        pass
try:
    scene.eevee.taa_render_samples = 16
    scene.eevee.use_raytracing = False
except Exception:
    pass
scene.view_settings.view_transform = 'AgX'
scene.view_settings.exposure = 0.15

# Stormy night world
world = bpy.data.worlds.new("SinemaWorld")
scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes.get("Background")
bg.inputs[0].default_value = (*hex_rgb(M.get("skyHorizon", "#1d293d")), 1.0)
bg.inputs[1].default_value = 0.95

def make_mat(name, color, rough=0.8, metal=0.0, emit=None, emit_str=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if emit is not None:
        bsdf.inputs["Emission Color"].default_value = (*emit, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emit_str
    return m

# Wet cobblestone street with subtle procedural noise roughness
bpy.ops.mesh.primitive_plane_add(size=54, location=(0, 0, 0))
road = bpy.context.active_object
rm = make_mat("WetRoad", (0.04, 0.055, 0.09), rough=0.14, metal=0.38)
nt = rm.node_tree
noise = nt.nodes.new("ShaderNodeTexNoise")
noise.inputs["Scale"].default_value = 14.0
noise.inputs["Detail"].default_value = 6.0
ramp = nt.nodes.new("ShaderNodeValToRGB")
ramp.color_ramp.elements[0].position = 0.35
ramp.color_ramp.elements[0].color = (0.07, 0.07, 0.07, 1.0)
ramp.color_ramp.elements[1].position = 0.7
ramp.color_ramp.elements[1].color = (0.34, 0.34, 0.34, 1.0)
bsdf = nt.nodes.get("Principled BSDF")
nt.links.new(noise.outputs["Fac"], ramp.inputs["Fac"])
nt.links.new(ramp.outputs["Color"], bsdf.inputs["Roughness"])
road.data.materials.append(rm)

# Sidewalk curb & iron fence
bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 2.6, 0.08))
curb = bpy.context.active_object; curb.scale = (44, 4.0, 0.16)
curb.data.materials.append(make_mat("Curb", (0.06, 0.075, 0.11), rough=0.45))

iron_mat = make_mat("Iron", (0.02, 0.025, 0.04), rough=0.38, metal=0.88)
bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 3.5, 0.92))
rail = bpy.context.active_object; rail.scale = (36, 0.07, 0.07); rail.data.materials.append(iron_mat)
for x in range(-14, 15):
    bpy.ops.mesh.primitive_cylinder_add(radius=0.028, depth=1.0, location=(x * 0.85, 3.5, 0.5))
    bpy.context.active_object.data.materials.append(iron_mat)

# European pitched-roof skyline + glowing windows
rng = random.Random(1889)
b_mat = make_mat("Wall", (0.055, 0.075, 0.13), rough=0.86)
roof_mat = make_mat("Roof", (0.028, 0.036, 0.068), rough=0.8)
w_warm = make_mat("WinWarm", (1.0, 0.78, 0.42), emit=(1.0, 0.74, 0.36), emit_str=3.0)
w_cool = make_mat("WinCool", (0.4, 0.62, 0.92), emit=(0.4, 0.62, 0.92), emit_str=1.3)
x = -14.0
while x <= 14.0:
    bw = rng.uniform(2.2, 3.6)
    bh = rng.uniform(4.2, 8.6)
    by = rng.uniform(6.2, 9.6)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, by, bh / 2))
    b = bpy.context.active_object; b.scale = (bw, 2.8, bh); b.data.materials.append(b_mat)
    if rng.random() < 0.75:
        bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=bw * 0.75, depth=1.8, location=(x, by, bh + 0.9), rotation=(0, 0, math.pi / 4))
        bpy.context.active_object.data.materials.append(roof_mat)
    for wy in [1.4, 2.6, 3.8, 5.0]:
        if wy > bh - 0.9: continue
        for wx in (-bw * 0.24, bw * 0.24):
            if rng.random() < 0.36:
                bpy.ops.mesh.primitive_plane_add(size=0.38, location=(x + wx, by - 1.42, wy), rotation=(math.pi / 2, 0, 0))
                bpy.context.active_object.data.materials.append(w_warm if rng.random() < 0.72 else w_cool)
    x += bw + rng.uniform(0.3, 0.9)

# Distant spire
bpy.ops.mesh.primitive_cube_add(size=1, location=(-4.2, 14.5, 4.1))
sb = bpy.context.active_object; sb.scale = (1.4, 1.4, 8.2); sb.data.materials.append(b_mat)
bpy.ops.mesh.primitive_cone_add(vertices=6, radius1=0.68, depth=5.2, location=(-4.2, 14.5, 10.6))
bpy.context.active_object.data.materials.append(roof_mat)

# Victorian streetlamp (matching exact lampPosition from scene.json!)
lp_three = M.get("lampPosition", [1.55, 0, -0.55])
LX, LY, _ = three_to_bl(lp_three)
LH = M.get("lampHeight", 4.45)
lamp_rgb = hex_rgb(M.get("lampColor", "#ffbe6b"))
bpy.ops.mesh.primitive_cylinder_add(radius=0.2, depth=0.55, location=(LX, LY, 0.275))
bpy.context.active_object.data.materials.append(iron_mat)
bpy.ops.mesh.primitive_cylinder_add(radius=0.06, depth=LH, location=(LX, LY, LH / 2))
bpy.context.active_object.data.materials.append(iron_mat)
bpy.ops.mesh.primitive_cube_add(size=0.42, location=(LX, LY, LH + 0.2))
bpy.context.active_object.data.materials.append(make_mat("Lantern", lamp_rgb, emit=lamp_rgb, emit_str=12.0))
bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=0.46, depth=0.34, location=(LX, LY, LH + 0.58), rotation=(0, 0, math.pi / 4))
bpy.context.active_object.data.materials.append(iron_mat)

# Warm SpotLight + soft rim fill
bpy.ops.object.light_add(type='SPOT', location=(LX, LY, LH + 0.05))
spot = bpy.context.active_object
spot.data.energy = 3200
spot.data.color = lamp_rgb
spot.data.spot_size = math.radians(72)
spot.data.spot_blend = 0.68
spot.data.shadow_soft_size = 0.28

# Subtle warm front fill so painted faces read crisply
bpy.ops.object.light_add(type='AREA', location=(LX - 0.6, -2.5, 3.0), rotation=(math.radians(65), 0, math.radians(-15)))
fill = bpy.context.active_object
fill.data.energy = 140
fill.data.color = (1.0, 0.85, 0.65)
fill.data.size = 2.6

# Moon / animated lightning SUN light
lt_sec = M.get("lightningAt", 5.6)
lt_f = int(round(lt_sec * FPS)) + 1
bpy.ops.object.light_add(type='SUN', location=(-6, -5, 11), rotation=(math.radians(46), 0, math.radians(-28)))
sun = bpy.context.active_object
sun.data.color = (0.68, 0.80, 1.0)
for f, e in [(1, 0.7), (lt_f - 4, 0.7), (lt_f, 9.0), (lt_f + 3, 0.9), (lt_f + 6, 4.5), (lt_f + 11, 0.7), (FRAMES, 0.7)]:
    sun.data.energy = e
    sun.data.keyframe_insert(data_path="energy", frame=max(1, min(FRAMES, f)))

# 3D diagonal rain streaks
rain_mat = make_mat("Rain", (0.76, 0.86, 1.0), emit=(0.72, 0.82, 1.0), emit_str=1.5)
for i in range(160):
    rx = rng.uniform(-7.5, 7.5)
    ry = rng.uniform(-3.0, 5.5)
    rz = rng.uniform(0.3, 6.2)
    bpy.ops.mesh.primitive_plane_add(size=1, location=(rx, ry, rz), rotation=(math.pi / 2, math.radians(10), 0))
    d = bpy.context.active_object
    d.scale = (0.012, 0.44, 1.0)
    d.data.materials.append(rain_mat)
    d.keyframe_insert(data_path="location", frame=1)
    d.location = (rx - 1.4, ry, rz - 6.8)
    d.keyframe_insert(data_path="location", frame=FRAMES)

# 2.5D CharPainted transparent image-sequence plane (aligned exactly to y=0 wet cobblestones!)
stage = cfg["actors"]["stage"]
pw = cfg["actors"].get("planeWidth", 10.6)
ph = cfg["actors"].get("planeHeight", 5.96)
pz_three = cfg["actors"].get("planeZ", 0.15)
ground_norm = stage.get("ground", 615) / float(H)
z_center = (ground_norm - 0.5) * ph
bpy.ops.mesh.primitive_plane_add(size=1, location=(0.0, -pz_three, z_center), rotation=(math.pi / 2, 0, 0))
plane = bpy.context.active_object
plane.scale = (pw, ph, 1.0)
pm = bpy.data.materials.new("CharPaintedPlane")
pm.use_nodes = True
pnt = pm.node_tree
pnt.nodes.clear()
out_n = pnt.nodes.new("ShaderNodeOutputMaterial")
trans = pnt.nodes.new("ShaderNodeBsdfTransparent")
emit = pnt.nodes.new("ShaderNodeEmission")
mix = pnt.nodes.new("ShaderNodeMixShader")
tex = pnt.nodes.new("ShaderNodeTexImage")
img = bpy.data.images.load(os.path.join(char_dir, "f_0000.png"))
img.source = 'SEQUENCE'
tex.image = img
tex.image_user.frame_duration = FRAMES
tex.image_user.frame_start = 1
tex.image_user.frame_offset = -1
tex.image_user.use_auto_refresh = True
pnt.links.new(tex.outputs["Color"], emit.inputs["Color"])
emit.inputs["Strength"].default_value = 0.96
pnt.links.new(tex.outputs["Alpha"], mix.inputs["Fac"])
pnt.links.new(trans.outputs["BSDF"], mix.inputs[1])
pnt.links.new(emit.outputs["Emission"], mix.inputs[2])
pnt.links.new(mix.outputs["Shader"], out_n.inputs["Surface"])
if hasattr(pm, "blend_method"):
    pm.blend_method = 'BLEND'
plane.data.materials.append(pm)

# Multi-shot cinematic camera driven directly by scene.json shots!
bpy.ops.object.empty_add(type='PLAIN_AXES', location=(0, 0, 1.55))
target = bpy.context.active_object
bpy.ops.object.camera_add(location=three_to_bl(cfg["shots"][0]["camFrom"]))
cam = bpy.context.active_object
scene.camera = cam
trk = cam.constraints.new(type='TRACK_TO')
trk.target = target
trk.track_axis = 'TRACK_NEGATIVE_Z'
trk.up_axis = 'UP_Y'
cam.data.dof.use_dof = True
cam.data.dof.focus_object = target

for sh in cfg["shots"]:
    f0 = int(round(sh["t0"] * FPS)) + 1
    f1 = min(FRAMES, int(round(sh["t1"] * FPS)))
    for fr in (f0, f1):
        u = ease((fr - f0) / max(1, f1 - f0))
        cp = [sh["camFrom"][i] + (sh["camTo"][i] - sh["camFrom"][i]) * u for i in range(3)]
        lp = [sh["lookFrom"][i] + (sh["lookTo"][i] - sh["lookFrom"][i]) * u for i in range(3)]
        cam.location = three_to_bl(cp)
        cam.data.lens = sh.get("lens", 42)
        cam.data.dof.aperture_fstop = sh.get("fstop", 3.2)
        target.location = three_to_bl(lp)
        cam.keyframe_insert(data_path="location", frame=fr)
        cam.data.keyframe_insert(data_path="lens", frame=fr)
        cam.data.dof.keyframe_insert(data_path="aperture_fstop", frame=fr)
        target.keyframe_insert(data_path="location", frame=fr)

# Force sharp cut transitions (CONSTANT) at shot boundaries where requested
for fcurve in (cam.animation_data.action.fcurves if cam.animation_data and cam.animation_data.action and hasattr(cam.animation_data.action, "fcurves") else []):
    for kp in fcurve.keyframe_points:
        kp.interpolation = 'LINEAR'

print(f"BLENDER_SETUP_SEC={time.time() - t0:.2f}")
r0 = time.time()
bpy.ops.render.render(animation=True)
print(f"BLENDER_RENDER_SEC={time.time() - r0:.2f}")
