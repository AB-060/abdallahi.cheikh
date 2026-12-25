"""Stage 8: cinematic presentation renders (dark studio, soft key, rim lights, monochrome set).
Renders (assets/3d/renders/): front, side, back, three_quarter, closeup_face, fullbody_hero,
plus *_bw.png monochrome variants of the hero and close-up.
Engine: EEVEE Next (GPU-less laptop friendly), raytraced shadows/AO, AgX.
Args after '--' (optional): list of shot names to render.
"""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Vector
from common import *

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
bpy.ops.wm.open_mainfile(filepath=os.path.join(ROOT, "assets/3d/source/character.blend"))
scn = bpy.context.scene
scn.frame_set(0)
RQ = float(os.environ.get("RENDER_SCALE", "1.0"))

# ---------- set: black cyclorama + floor
bpy.ops.mesh.primitive_plane_add(size=1)
floor = bpy.context.active_object; floor.name = "Set_Cyclorama"
import bmesh
me = floor.data; bm = bmesh.new(); bm.from_mesh(me); bm.free()
bm = bmesh.new()
prof = [(y, 0.0) for y in [-6, -2, 1.0, 1.6]] + [(1.6 + 0.8 * math.sin(a), 0.8 - 0.8 * math.cos(a)) for a in [0.3, 0.6, 0.9, 1.2, 1.5708]] + [(2.4, 2.0), (2.4, 6.0)]
rows = []
for x in (-8, 8):
    rows.append([bm.verts.new((x, y, z)) for y, z in prof])
for i in range(len(prof) - 1):
    bm.faces.new((rows[0][i], rows[1][i], rows[1][i + 1], rows[0][i + 1]))
bm.to_mesh(me); bm.free()
for p in me.polygons:
    p.use_smooth = True
m = bpy.data.materials.new("Set_Black"); m.use_nodes = True
b = m.node_tree.nodes["Principled BSDF"]; b.inputs["Base Color"].default_value = (0.006, 0.006, 0.006, 1)
b.inputs["Roughness"].default_value = 0.6
me.materials.append(m)

# ---------- lights
for o in [o for o in scn.objects if o.type == "LIGHT" and o.name != "EmberLight"]:
    bpy.data.objects.remove(o)
TGT = Vector((0, 0, 1.25))


def area(name, loc, energy, size, color=(1, 1, 1), tgt=TGT, spread=None):
    L = bpy.data.objects.new(name, bpy.data.lights.new(name, "AREA"))
    L.data.energy = energy; L.data.size = size; L.data.color = color; L.data.shape = "RECTANGLE"; L.data.size_y = size * 1.6
    if spread:
        L.data.spread = math.radians(spread)
    L.location = loc; L.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    scn.collection.objects.link(L); return L


area("Key", (-1.8, -2.4, 2.6), 120, 1.4, (1.0, 0.98, 0.96), tgt=(0, 0, 1.45), spread=70)
area("Fill", (2.6, -2.0, 1.4), 9, 2.5, (0.95, 0.97, 1.0))
area("Rim_L", (-1.4, 2.4, 2.4), 95, 0.6, (0.92, 0.95, 1.0), tgt=(0, 0, 1.4), spread=50)
area("Rim_R", (1.7, 1.8, 2.0), 120, 0.6, (0.92, 0.95, 1.0), tgt=(0, 0, 1.3), spread=50)
area("Top", (0, 0.3, 3.4), 18, 1.0, tgt=(0, 0, 1.6))
if "EmberLight" in bpy.data.objects:
    bpy.data.objects["EmberLight"].data.energy = 0.12

scn.world = bpy.data.worlds.new("Studio"); scn.world.use_nodes = True
scn.world.node_tree.nodes["Background"].inputs[0].default_value = (0.0012, 0.0012, 0.0012, 1)
scn.world.node_tree.nodes["Background"].inputs[1].default_value = 1.0

scn.render.engine = "BLENDER_EEVEE_NEXT"
ee = scn.eevee
for attr, val in (("use_raytracing", True), ("use_shadows", True), ("shadow_ray_count", 2), ("shadow_step_count", 8),
                  ("taa_render_samples", 96), ("use_gtao", True), ("fast_gi_method", "GLOBAL_ILLUMINATION")):
    if hasattr(ee, attr):
        try:
            setattr(ee, attr, val)
        except Exception:
            pass
scn.view_settings.view_transform = "AgX"
try:
    scn.view_settings.look = "AgX - Medium High Contrast"
except Exception:
    pass
scn.render.film_transparent = False
scn.render.image_settings.file_format = "PNG"

cam = bpy.data.objects.new("RenderCam", bpy.data.cameras.new("RenderCam")); scn.collection.objects.link(cam); scn.camera = cam
cam.data.sensor_width = 36

SHOTS = {
    #  name           yaw  target            dist  lens  res          dof_fstop
    "front":         (0,   (0, 0, 0.93),     6.2,  70,  (1200, 1800), None),
    "side":          (-90, (0, 0, 0.93),     6.2,  70,  (1200, 1800), None),
    "back":          (180, (0, 0, 0.93),     6.2,  70,  (1200, 1800), None),
    "three_quarter": (-35, (0, 0, 0.95),     6.2,  70,  (1200, 1800), None),
    "closeup_face":  (-18, (0.0, -0.05, 1.63), 1.05, 85, (1400, 1750), 2.8),
    "fullbody_hero": (-28, (0, 0, 1.0),      5.0,  58,  (1440, 1920), 4.0),
}
want = argv or list(SHOTS)
os.makedirs(RENDERS, exist_ok=True)
for name in want:
    yaw, tgt, dist, lens, res, fstop = SHOTS[name]
    a = math.radians(yaw); tgt = Vector(tgt)
    cam.data.lens = lens
    floor.rotation_euler.z = a  # keep the cyclorama wall behind the subject for every camera yaw
    elev = 0.02 if name != "fullbody_hero" else 0.06
    cam.location = tgt + Vector((math.sin(a), -math.cos(a), elev)).normalized() * dist
    cam.rotation_euler = (tgt - cam.location).to_track_quat("-Z", "Y").to_euler()
    cam.data.dof.use_dof = fstop is not None
    if fstop:
        cam.data.dof.focus_distance = dist; cam.data.dof.aperture_fstop = fstop
    scn.render.resolution_x, scn.render.resolution_y = int(res[0] * RQ), int(res[1] * RQ)
    scn.render.filepath = os.path.join(RENDERS, f"{name}.png")
    bpy.ops.render.render(write_still=True)
    print("rendered", name)
    if name in ("fullbody_hero", "closeup_face"):
        scn.view_settings.look = "None"
        try:
            scn.view_settings.look = "AgX - Greyscale"
        except Exception:
            pass
        scn.render.filepath = os.path.join(RENDERS, f"{name}_bw.png")
        bpy.ops.render.render(write_still=True)
        try:
            scn.view_settings.look = "AgX - Medium High Contrast"
        except Exception:
            scn.view_settings.look = "None"
        print("rendered", name + "_bw")
