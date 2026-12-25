"""Stage 4: project the reference photo(s) onto the fitted head and bake into body UV space.

For each photo:
  * mesh landmark positions (fixed vertex correspondences from stage 3) <-> photo landmarks
  * solve a 3x4 perspective camera by DLT, then a 2D TPS correction of the residuals so
    eyes / brows / lips / beard line land exactly on the sculpted features
  * per-vertex photo UV + visibility (ray cast from the solved camera centre) + facing weight
  * Cycles EMIT bake of the photo through those UVs into the body UV layout
Outputs (assets/3d/textures/): face_proj_<tag>.png (colour) and face_mask_<tag>.png (weight)
Run: blender -b --python scripts/blender/04_project_photo.py
"""
import sys, os, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, mathutils, numpy as np
from mathutils.bvhtree import BVHTree
from common import *

RES = int(os.environ.get("BAKE_RES", "4096"))
P = "WhatsApp Image 2026-12-24 at "
PHOTOS = {"front": P + "23.08.59.jpeg", "side": P + "23.08.31.jpeg", "front2": P + "23.01.42 (7).jpeg"}

load("03b_refined.blend")
body = bpy.data.objects["Body"]; me = body.data
for m in body.modifiers:
    m.show_render = m.show_viewport = False  # bake on full mesh; helpers get no texture anyway
co = np.array([v.co for v in me.vertices])
nrm = np.array([v.normal for v in me.vertices])
corr_idx = np.load(os.path.join(WORK, "corr_idx.npy")); corr_w = np.load(os.path.join(WORK, "corr_w.npy"))
Lm = (co[corr_idx] * corr_w[:, :, None]).sum(1)
data = json.load(open(os.path.join(REF, "landmarks.json")))
bodyvg = body.vertex_groups["body"].index
in_body = np.array([any(g.group == bodyvg for g in v.groups) for v in me.vertices])
# occlusion test against real skin only (helper proxies would block every ray)
skin_polys = [list(p.vertices) for p in me.polygons if all(in_body[i] for i in p.vertices)]
bvh = BVHTree.FromPolygons([tuple(c) for c in co], skin_polys)
use = np.ones(478, bool); use[468:] = False


from camfit import *


scn = bpy.context.scene
scn.render.engine = "CYCLES"; scn.cycles.device = "CPU"; scn.cycles.samples = 1
scn.render.bake.margin = 8

for tag, name in PHOTOS.items():
    d = data[name]; w, h = d["size"]
    x = np.array(d["landmarks"])[:, :2] * [w, h]
    (Pm, Cc), prm = pnp(Lm[use], x[use], w, h)
    err0 = np.linalg.norm(proj(Pm, Lm[use]) - x[use], axis=1).mean()
    print(f"  {tag}: yaw {np.degrees(prm[0]):.1f} pitch {np.degrees(prm[1]):.1f} roll {np.degrees(prm[2]):.1f} dist {prm[3]:.2f}m f {prm[7]:.0f}px")
    uv = proj(Pm, co)
    uv = tps2d(proj(Pm, Lm[use]), x[use], uv, lam=30.0 * (d["face_px"] / 180.0) ** 2)
    err1 = np.linalg.norm(tps2d(proj(Pm, Lm[use]), x[use], proj(Pm, Lm[use])) - x[use], axis=1).mean()
    print(f"{tag}: DLT reprojection {err0:.2f}px -> after TPS {err1:.2f}px (face {d['face_px']:.0f}px), cam {Cc}")
    # weights: facing the camera, visible, and inside the face region
    view = Cc[None] - co; dist = np.linalg.norm(view, axis=1); view /= dist[:, None]
    facing = np.clip((nrm * view).sum(1), 0, 1)
    vis = np.zeros(len(co))
    for i in np.where(in_body & (facing > 0.05) & (co[:, 2] > 1.45))[0]:
        hit = bvh.ray_cast(mathutils.Vector(Cc), mathutils.Vector(-view[i]))
        if hit[0] is not None and (hit[0] - mathutils.Vector(co[i])).length < 0.002:
            vis[i] = 1
    # spatial falloff: within the landmark hull (+ margin) of this photo
    hull_c = x[use].mean(0); r = np.linalg.norm(x[use] - hull_c, axis=1).max()
    inside = np.clip((1.15 * r - np.linalg.norm(uv - hull_c, axis=1)) / (0.25 * r), 0, 1)
    wgt = vis * facing ** 1.5 * inside
    # write photo UVs and weight colour attribute
    uvl = me.uv_layers.get("photo_" + tag) or me.uv_layers.new(name="photo_" + tag)
    loops_v = np.zeros(len(me.loops), int); me.loops.foreach_get("vertex_index", loops_v)
    uvn = uv[loops_v] / [w, h]; uvn[:, 1] = 1 - uvn[:, 1]
    uvl.data.foreach_set("uv", uvn.ravel())
    ca = me.color_attributes.get("w_" + tag) or me.color_attributes.new("w_" + tag, "FLOAT_COLOR", "POINT")
    cols = np.repeat(wgt[:, None], 4, 1); cols[:, 3] = 1
    ca.data.foreach_set("color", cols.ravel())
    me.uv_layers.active = me.uv_layers["UVMap"]
    for kind in ("proj", "mask"):
        img = bpy.data.images.new(f"face_{kind}_{tag}", RES, RES, float_buffer=False)
        mat = bpy.data.materials.new("bake"); mat.use_nodes = True
        nt = mat.node_tree; nt.nodes.clear()
        out = nt.nodes.new("ShaderNodeOutputMaterial"); em = nt.nodes.new("ShaderNodeEmission")
        nt.links.new(em.outputs[0], out.inputs[0])
        if kind == "proj":
            uvn_ = nt.nodes.new("ShaderNodeUVMap"); uvn_.uv_map = "photo_" + tag
            ti = nt.nodes.new("ShaderNodeTexImage"); ti.image = bpy.data.images.load(os.path.join(ROOT, "photos", name))
            ti.extension = "EXTEND"
            nt.links.new(uvn_.outputs[0], ti.inputs[0]); nt.links.new(ti.outputs[0], em.inputs[0])
            img.colorspace_settings.name = "sRGB"
        else:
            at = nt.nodes.new("ShaderNodeVertexColor"); at.layer_name = "w_" + tag
            nt.links.new(at.outputs[0], em.inputs[0])
            img.colorspace_settings.name = "Non-Color"
        tgt = nt.nodes.new("ShaderNodeTexImage"); tgt.image = img; nt.nodes.active = tgt
        me.materials.clear(); me.materials.append(mat)
        bpy.ops.object.select_all(action="DESELECT"); body.select_set(True); bpy.context.view_layer.objects.active = body
        bpy.ops.object.bake(type="EMIT", uv_layer="UVMap")
        img.filepath_raw = os.path.join(TEX, f"face_{kind}_{tag}.png"); img.file_format = "PNG"; img.save()
        print("baked", img.filepath_raw)
me.materials.clear()
save("04_projected.blend")
