"""Stage 6a: bake region masks into the body UV layout (4K, Non-Color):
  zone_beard.png  where beard may grow (cheek line -> neckline, in front of the ears, minus lips)
  zone_scalp.png  where scalp hair may grow, with a fade gradient on the sides/back
  zone_lips.png, zone_ears.png
Boundaries are anchored to the fitted landmarks (vertex correspondences from stage 3).
"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, numpy as np
from common import *

RES = 4096
load("03b_refined.blend")
body = bpy.data.objects["Body"]; me = body.data
for m in body.modifiers:
    m.show_render = m.show_viewport = False
co = np.array([v.co for v in me.vertices])
ci = np.load(os.path.join(WORK, "corr_idx.npy")); cw = np.load(os.path.join(WORK, "corr_w.npy"))
L = (co[ci] * cw[:, :, None]).sum(1)


def grp(name):
    gi = body.vertex_groups[name].index
    a = np.zeros(len(co))
    for v in me.vertices:
        for g in v.groups:
            if g.group == gi:
                a[v.index] = g.weight
    return a


lips, ears, scalp_g, inbody = grp("lips"), grp("ears"), grp("scalp"), grp("body") > 0
x, y, z = co[:, 0], co[:, 1], co[:, 2]
ax = np.abs(x)
z_men = L[152, 2]; z_sub = L[2, 2]; z_alar = L[[129, 358], 2].mean(); z_eye = L[[33, 263], 2].mean()
z_mouth = L[[61, 291], 2].mean(); x_mouth = np.abs(L[[61, 291], 0]).mean()
ear_x = np.abs(L[[234, 454], 0]).mean(); ear_y = L[[234, 454], 1].mean()
z_brow = L[[105, 334], 2].mean(); z_top = z[inbody].max()
print(f"menton {z_men:.3f} subnasale {z_sub:.3f} eye {z_eye:.3f} brow {z_brow:.3f} top {z_top:.3f}")


def smooth(t):
    t = np.clip(t, 0, 1); return t * t * (3 - 2 * t)


# --- beard zone: cheek line runs from the sideburn (ear, ~eye level - 1cm) down to just above
# the mouth corner; moustache band between subnasale and upper lip; neckline ~2.5 cm under menton
u = np.clip((ax - x_mouth) / max(ear_x - x_mouth, 1e-3), 0, 1)          # 0 at mouth corner -> 1 at ear
z_cheek = (z_mouth + 0.012) * (1 - u) + (z_eye - 0.022) * u + 0.036 * u ** 4   # sideburn joins the hair
top_ok = smooth((z_cheek - z) / 0.006)
mous = smooth((z_sub - 0.002 - z) / 0.003) * (ax < x_mouth + 0.006)
top_ok = np.maximum(top_ok, mous)
front = smooth((ear_y + 0.008 - y) / 0.008)                              # in front of the ears
neck = smooth((z - (z_men - 0.03)) / 0.012)
beard = top_ok * front * neck * (1 - smooth(lips / 0.5)) * (1 - ears) * inbody
# --- scalp: MakeHuman scalp group, extended down to the hairline; fade: full on top, short on sides/back
scalp = np.clip(scalp_g * 1.5, 0, 1)
head_c = np.array([0, L[[234, 454], 1].mean() + 0.01, z_eye])
rel_h = (z - (z_eye + 0.02)) / max(z_top - (z_eye + 0.02), 1e-3)
fade = 0.15 + 0.85 * smooth((rel_h - 0.25) / 0.4)                         # length factor
hair_region = inbody & (z > z_eye - 0.01) & (y > L[10, 1] - 0.01) & (ears < 0.5)
hair_region = hair_region.astype(float) * smooth((z - (z_eye - 0.03)) / 0.02)
# hairline at the forehead: above brow + ~45 mm at the midline (photo: medium-high forehead)
fh = smooth((z - (z_brow + 0.045 - 0.012 * np.clip(ax / 0.05, 0, 1))) / 0.006)
frontal = y < (L[10, 1] + 0.035)
hair_region = np.where(frontal, hair_region * fh, hair_region)
# behind the ear / nape: down to about mouth level at the back
nape = (y > ear_y + 0.01) & inbody & (z > z_mouth - 0.01) & (ears < 0.5)
hair_region = np.maximum(hair_region, nape * smooth((z - (z_mouth - 0.01)) / 0.02))
scalp_zone = np.clip(hair_region, 0, 1)
scalp_len = scalp_zone * fade

# face zone: where photo projection may be used (excludes the neck under the jaw: baked shadow)
face_zone = np.maximum(smooth((z - (z_men - 0.004)) / 0.01), beard * smooth((z - (z_men - 0.02)) / 0.01))
masks = {"zone_face": face_zone, "zone_beard": beard, "zone_scalp": scalp_zone, "zone_hairlen": scalp_len, "zone_lips": lips, "zone_ears": ears}
np.savez(os.path.join(WORK, "zones_vertex.npz"), **masks)
scn = bpy.context.scene; scn.render.engine = "CYCLES"; scn.cycles.samples = 1; scn.render.bake.margin = 16
for name, vals in masks.items():
    ca = me.color_attributes.new(name, "FLOAT_COLOR", "POINT")
    c = np.repeat(np.asarray(vals, float)[:, None], 4, 1); c[:, 3] = 1
    ca.data.foreach_set("color", c.ravel())
    img = bpy.data.images.new(name, RES, RES); img.colorspace_settings.name = "Non-Color"
    mat = bpy.data.materials.new("b_" + name); mat.use_nodes = True; nt = mat.node_tree; nt.nodes.clear()
    o = nt.nodes.new("ShaderNodeOutputMaterial"); e = nt.nodes.new("ShaderNodeEmission")
    vc = nt.nodes.new("ShaderNodeVertexColor"); vc.layer_name = name
    nt.links.new(vc.outputs[0], e.inputs[0]); nt.links.new(e.outputs[0], o.inputs[0])
    t = nt.nodes.new("ShaderNodeTexImage"); t.image = img; nt.nodes.active = t
    me.materials.clear(); me.materials.append(mat)
    bpy.context.view_layer.objects.active = body; body.select_set(True)
    bpy.ops.object.bake(type="EMIT", uv_layer="UVMap")
    img.filepath_raw = os.path.join(TEX, name + ".png"); img.file_format = "PNG"; img.save()
    print("baked", name)
