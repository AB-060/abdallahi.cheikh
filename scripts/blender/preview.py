"""QC preview: render <blend> from preset shots into a strip.
Args after '--': <blend> <out.png> <shot>:<yaw> ...   shot in {full, head, bust, hands}
Uses the file's own materials; adds neutral studio lights if the scene has none."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, mathutils, numpy as np

argv = sys.argv[sys.argv.index("--") + 1:]
bpy.ops.wm.open_mainfile(filepath=argv[0])
out = argv[1]
shots = [(a.split(":")[0], float(a.split(":")[1])) for a in argv[2:]]
scn = bpy.context.scene
PRESET = {"full": ((0, 0, 0.92), 4.6, 50, (500, 900)), "head": ((0, -0.02, 1.66), 0.75, 85, (600, 750)),
          "bust": ((0, 0, 1.45), 1.6, 70, (600, 750)), "hands": ((0.1, -0.1, 1.2), 1.4, 60, (600, 750))}
for o in [o for o in scn.objects if o.type == "CAMERA"]:
    bpy.data.objects.remove(o)
cam = bpy.data.objects.new("QC", bpy.data.cameras.new("QC")); scn.collection.objects.link(cam); scn.camera = cam
if not any(o.type == "LIGHT" for o in scn.objects):
    for n, e, pos in (("key", 400, (-2, -3, 3)), ("fill", 150, (3, -2, 1.5)), ("rim", 300, (1, 3, 3))):
        L = bpy.data.objects.new(n, bpy.data.lights.new(n, "AREA")); L.data.energy = e; L.data.size = 2
        L.location = pos; L.rotation_euler = (mathutils.Vector((0, 0, 1.2)) - mathutils.Vector(pos)).to_track_quat("-Z", "Y").to_euler()
        scn.collection.objects.link(L)
    if scn.world is None:
        scn.world = bpy.data.worlds.new("w")
    scn.world.use_nodes = True
    scn.world.node_tree.nodes["Background"].inputs[0].default_value = (0.35, 0.35, 0.35, 1)
    scn.world.node_tree.nodes["Background"].inputs[1].default_value = 0.4
scn.render.engine = "BLENDER_EEVEE_NEXT"
scn.view_settings.view_transform = "AgX"
arrs = []
for i, (shot, yw) in enumerate(shots):
    tgt, dist, lens, res = PRESET[shot]
    tgt = mathutils.Vector(tgt); a = math.radians(yw)
    cam.data.lens = lens
    cam.location = tgt + mathutils.Vector((math.sin(a), -math.cos(a), 0.03)) * dist
    cam.rotation_euler = (tgt - cam.location).to_track_quat("-Z", "Y").to_euler()
    scn.render.resolution_x, scn.render.resolution_y = res
    f = out.replace(".png", f"_{i}.png"); scn.render.filepath = f
    bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(f); w, h = im.size
    a_ = np.array(im.pixels[:]).reshape(h, w, 4)
    if h != 750:
        import math as m
        idx = (np.arange(750) * h / 750).astype(int); jdx = (np.arange(int(w * 750 / h)) * h / 750).astype(int)
        a_ = a_[idx][:, jdx]
    arrs.append(a_); os.remove(f)
strip = np.concatenate(arrs, 1)
img = bpy.data.images.new("strip", strip.shape[1], strip.shape[0]); img.pixels = strip.ravel()
img.filepath_raw = out; img.file_format = "PNG"; img.save()
