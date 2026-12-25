"""QC: render the head (clay) from several yaw angles into one strip.
Args after '--': <blend> <out.png> [yaw angles...]"""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, mathutils
from common import *

argv = sys.argv[sys.argv.index("--") + 1:]
bpy.ops.wm.open_mainfile(filepath=argv[0])
out = argv[1]
yaws = [float(a) for a in argv[2:]] or [0, -40, -90]
scn = bpy.context.scene
body = bpy.data.objects["Body"]
clay = bpy.data.materials.new("clay"); clay.use_nodes = True
clay.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.32, 0.2, 0.14, 1)
clay.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.5
for o in scn.objects:
    if o.type == "MESH" and o.name.startswith("Body"):
        o.data.materials.clear(); o.data.materials.append(clay)
target = mathutils.Vector((0, 0.0, 1.66))
cam = bpy.data.objects.new("QC", bpy.data.cameras.new("QC")); scn.collection.objects.link(cam)
cam.data.lens = 85; scn.camera = cam
L = bpy.data.objects.new("k", bpy.data.lights.new("k", "AREA")); L.data.energy = 40; L.data.size = 1.5
scn.collection.objects.link(L)
L2 = bpy.data.objects.new("r", bpy.data.lights.new("r", "AREA")); L2.data.energy = 25; L2.data.size = 1
scn.collection.objects.link(L2)
scn.world = bpy.data.worlds.new("w"); scn.world.use_nodes = True
scn.world.node_tree.nodes["Background"].inputs[0].default_value = (0.5, 0.5, 0.5, 1)
scn.world.node_tree.nodes["Background"].inputs[1].default_value = 0.3
scn.render.engine = "BLENDER_EEVEE_NEXT"
scn.render.resolution_x, scn.render.resolution_y = 600, 750
files = []
for i, yw in enumerate(yaws):
    a = math.radians(yw)
    d = mathutils.Vector((math.sin(a), -math.cos(a), 0.05)) * 1.25
    cam.location = target + d
    cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()
    L.location = target + mathutils.Vector((math.sin(a - 0.7), -math.cos(a - 0.7), 0.5)) * 1.5
    L.rotation_euler = (target - L.location).to_track_quat("-Z", "Y").to_euler()
    L2.location = target + mathutils.Vector((math.sin(a + 2.2), -math.cos(a + 2.2), 0.3)) * 1.5
    L2.rotation_euler = (target - L2.location).to_track_quat("-Z", "Y").to_euler()
    f = out.replace(".png", f"_{i}.png"); scn.render.filepath = f
    bpy.ops.render.render(write_still=True); files.append(f)
imgs = [bpy.data.images.load(f) for f in files]
import numpy as np
arrs = [np.array(im.pixels[:]).reshape(750, 600, 4)[::-1] for im in imgs]
strip = np.concatenate(arrs, 1)
res = bpy.data.images.new("strip", strip.shape[1], strip.shape[0])
res.pixels = strip[::-1].ravel()
res.filepath_raw = out; res.file_format = "PNG"; res.save()
for f in files:
    os.remove(f)
