"""Stage 2a: render the current head frontally (orthographic) for landmark correspondence.
Args after '--': <input.blend> <output_prefix>
Writes <prefix>.png and <prefix>_cam.json (ortho camera frame) for 02b ray casting.
"""
import sys, os, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, mathutils
from common import *

argv = sys.argv[sys.argv.index("--") + 1:]
src, prefix = argv[0], argv[1]
bpy.ops.wm.open_mainfile(filepath=src)
body = bpy.data.objects["Body"]
fv = body.vertex_groups.new(name="fitvis")
keep = [body.vertex_groups[n].index for n in ("body", "helper-l-eye", "helper-r-eye")]
fv.add([v.index for v in body.data.vertices if any(g.group in keep for g in v.groups)], 1.0, "REPLACE")
for m in body.modifiers:
    if m.type == "MASK":
        m.vertex_group = "fitvis"  # body + helper eyeballs

dg = bpy.context.evaluated_depsgraph_get()
ev = body.evaluated_get(dg)
mw = body.matrix_world
vg = body.vertex_groups["body"].index
allp = [mw @ ev.data.vertices[v.index].co for v in body.data.vertices
        if any(g.group == vg for g in v.groups)]
top = max(p.z for p in allp)
pts = [p for p in allp if p.z > top - 0.25 and abs(p.x) < 0.12]
xs = [p.x for p in pts]; ys = [p.y for p in pts]; zs = [p.z for p in pts]
cx, cz = (min(xs) + max(xs)) / 2, (min(zs) + max(zs)) / 2
size = (max(zs) - min(zs)) * 1.15

# materials: simple skin, darker eye helpers
skin = bpy.data.materials.new("fit_skin"); skin.use_nodes = True
bsdf = skin.node_tree.nodes["Principled BSDF"]
bsdf.inputs["Base Color"].default_value = (0.38, 0.23, 0.16, 1)
bsdf.inputs["Roughness"].default_value = 0.55
eye = bpy.data.materials.new("fit_eye"); eye.use_nodes = True
eye.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.03, 0.02, 0.015, 1)
body.data.materials.clear(); body.data.materials.append(skin); body.data.materials.append(eye)
eyeidx = set()
for gname in ("helper-l-eye", "helper-r-eye"):
    if gname in body.vertex_groups:
        gi = body.vertex_groups[gname].index
        eyeidx |= {v.index for v in body.data.vertices if any(g.group == gi for g in v.groups)}
for p in body.data.polygons:
    p.material_index = 1 if all(i in eyeidx for i in p.vertices) else 0

scn = bpy.context.scene
cam = bpy.data.objects.new("FitCam", bpy.data.cameras.new("FitCam"))
scn.collection.objects.link(cam)
cam.data.type = "ORTHO"; cam.data.ortho_scale = size
cam.location = (cx, min(ys) - 1.0, cz)
cam.rotation_euler = (1.5708, 0, 0)
scn.camera = cam
for name, loc, e in (("key", (cx - 0.6, min(ys) - 1.2, cz + 0.4), 60), ("fill", (cx + 0.8, min(ys) - 1.0, cz), 25)):
    L = bpy.data.objects.new(name, bpy.data.lights.new(name, "AREA"))
    L.data.energy = e; L.data.size = 1.0; L.location = loc
    L.rotation_euler = (mathutils.Vector((cx, 0, cz)) - mathutils.Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    scn.collection.objects.link(L)
scn.world = bpy.data.worlds.new("w"); scn.world.use_nodes = True
scn.world.node_tree.nodes["Background"].inputs[0].default_value = (0.8, 0.8, 0.8, 1)
scn.world.node_tree.nodes["Background"].inputs[1].default_value = 0.25
scn.render.engine = "BLENDER_EEVEE_NEXT"
scn.render.resolution_x = scn.render.resolution_y = 1024
scn.render.filepath = prefix + ".png"
bpy.ops.render.render(write_still=True)
json.dump({"cx": cx, "cz": cz, "size": size, "y0": min(ys) - 1.0, "res": 1024}, open(prefix + "_cam.json", "w"))
print("rendered", prefix)
