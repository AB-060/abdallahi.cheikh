"""Stage 6b: shoes, PBR materials (glTF-compatible node setups), fur-shell hair & beard.

Hair/beard = N stacked shells duplicated from the scalp/beard region of the body (they keep
the body's UVs and skin weights, so they deform with the rig). One shared RGBA texture per
groom; each shell uses glTF alpha MASK with a rising cutoff, so strands thin out toward the
tips and short areas (fade, sideburns) only exist in the inner shells.
Run: blender -b --python scripts/blender/06b_materials_groom.py  (05_assembled -> 06_dressed)
"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh, numpy as np
from common import *

A = os.path.expanduser("~/opt/mh_assets")
load("05_assembled.blend")
bpy.ops.preferences.addon_enable(module="bl_ext.user_default.mpfb")
S = mpfb(); HS = S["humanservice"]
body = bpy.data.objects["Body"]; rig = bpy.data.objects["Armature"]
if "Shoes" not in bpy.data.objects:
    sh = HS.add_mhclo_asset(os.path.join(A, "clothes/shoes04/shoes04.mhclo"), body, asset_type="Clothes", subdiv_levels=0)
    sh.name = "Shoes"


def img(name, colour=True):
    p = os.path.join(TEX, name)
    im = bpy.data.images.load(p, check_existing=True)
    im.colorspace_settings.name = "sRGB" if colour else "Non-Color"
    return im


def principled(name, base=None, base_tex=None, normal_tex=None, normal_strength=0.5, rough=0.5, rough_tex=None,
               alpha_clip=None, alpha_blend=False, tint=None, uv_scale=None, sheen=0.0, metallic=0.0, coat=0.0, ior=1.45):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; N = nt.nodes; Lk = nt.links
    b = N["Principled BSDF"]
    b.inputs["Roughness"].default_value = rough; b.inputs["Metallic"].default_value = metallic
    b.inputs["IOR"].default_value = ior
    if sheen:
        # glTF KHR_materials_sheen has no weight: put the strength in the tint so render == web
        b.inputs["Sheen Weight"].default_value = 1.0; b.inputs["Sheen Roughness"].default_value = 0.6
        b.inputs["Sheen Tint"].default_value = (sheen, sheen, sheen, 1.0)
    if coat:
        b.inputs["Coat Weight"].default_value = coat; b.inputs["Coat Roughness"].default_value = 0.25
    if base is not None:
        b.inputs["Base Color"].default_value = (*base, 1)
    tex = None
    if base_tex:
        tex = N.new("ShaderNodeTexImage"); tex.image = img(base_tex)
        if tint:
            mix = N.new("ShaderNodeMix"); mix.data_type = "RGBA"; mix.blend_type = "MULTIPLY"
            mix.inputs[0].default_value = 1.0; mix.inputs[7].default_value = (*tint, 1)
            Lk.new(tex.outputs["Color"], mix.inputs[6]); Lk.new(mix.outputs[2], b.inputs["Base Color"])
        else:
            Lk.new(tex.outputs["Color"], b.inputs["Base Color"])
        if alpha_clip is not None:
            lt = N.new("ShaderNodeMath"); lt.operation = "LESS_THAN"; lt.inputs[1].default_value = alpha_clip
            inv = N.new("ShaderNodeMath"); inv.operation = "SUBTRACT"; inv.inputs[0].default_value = 1.0
            Lk.new(tex.outputs["Alpha"], lt.inputs[0]); Lk.new(lt.outputs[0], inv.inputs[1]); Lk.new(inv.outputs[0], b.inputs["Alpha"])
            m.surface_render_method = "DITHERED"
        elif alpha_blend:
            Lk.new(tex.outputs["Alpha"], b.inputs["Alpha"]); m.surface_render_method = "BLENDED"
    if rough_tex:
        rt = N.new("ShaderNodeTexImage"); rt.image = img(rough_tex, False)
        Lk.new(rt.outputs["Color"], b.inputs["Roughness"])
    if normal_tex:
        nt_ = N.new("ShaderNodeTexImage"); nt_.image = img(normal_tex, False)
        nm = N.new("ShaderNodeNormalMap"); nm.inputs["Strength"].default_value = normal_strength
        if uv_scale:
            tc = N.new("ShaderNodeTexCoord"); mp = N.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (uv_scale, uv_scale, 1)
            Lk.new(tc.outputs["UV"], mp.inputs["Vector"]); Lk.new(mp.outputs[0], nt_.inputs["Vector"])
        Lk.new(nt_.outputs["Color"], nm.inputs["Color"]); Lk.new(nm.outputs[0], b.inputs["Normal"])
    return m


def setmat(obj, mat):
    obj.data.materials.clear(); obj.data.materials.append(mat)
    for p in obj.data.polygons:
        p.material_index = 0


skin = principled("Skin", base_tex="skin_albedo.png", normal_tex="skin_normal.png", normal_strength=0.12,
                  rough_tex="skin_roughness.png", ior=1.4)
bs = skin.node_tree.nodes["Principled BSDF"]
bs.inputs["Subsurface Weight"].default_value = 0.12
bs.inputs["Subsurface Radius"].default_value = (1.0, 0.4, 0.25); bs.inputs["Subsurface Scale"].default_value = 0.006
setmat(body, skin)
setmat(bpy.data.objects["Eyes"], principled("Eyes", base_tex="eye_darkbrown.png", rough=0.08, alpha_blend=True, ior=1.38))
setmat(bpy.data.objects["Eyebrows"], principled("Eyebrows", base_tex="eyebrow012.png", alpha_clip=0.35, tint=(0.08, 0.06, 0.05), rough=0.6))
setmat(bpy.data.objects["Eyelashes"], principled("Eyelashes", base_tex="eyelashes01.png", alpha_clip=0.4, tint=(0.05, 0.04, 0.035), rough=0.5))
# mouth stays closed (no jaw bone in the web rig): teeth/tongue would only peek through the lip line
for nm in ("Teeth", "Tongue"):
    if nm in bpy.data.objects:
        bpy.data.objects.remove(bpy.data.objects[nm])
setmat(bpy.data.objects["Suit"], principled("Suit_Wool", base_tex="suit_albedo.png", normal_tex="fabric_normal.png",
                                            normal_strength=0.35, uv_scale=90, rough=0.8, sheen=0.06))
bpy.data.materials["Suit_Wool"].node_tree.nodes["Principled BSDF"].inputs["Specular IOR Level"].default_value = 0.2  # matte black wool (F0 ~0.8%)
setmat(bpy.data.objects["Shoes"], principled("Shoes_Leather", base_tex="shoes_albedo.png", normal_tex="shoes_normal.png",
                                             normal_strength=0.6, rough=0.32, coat=0.35))

# ---------------- fur shells
zones = np.load(os.path.join(WORK, "zones_vertex.npz"))
bodyvg = body.vertex_groups["body"].index
in_body = np.array([any(g.group == bodyvg for g in v.groups) for v in body.data.vertices])


def build_shells(name, zone, tex, n_shells, length, start, cut0, cut1, tint):
    me = body.data.copy(); me.name = name
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    ob.parent = rig
    for m in body.modifiers:
        if m.type == "ARMATURE":
            mod = ob.modifiers.new("Armature", "ARMATURE"); mod.object = rig
    bm = bmesh.new(); bm.from_mesh(me)
    keep = (zone > 0.02) & in_body
    bm.verts.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not keep[v.index]], context="VERTS")
    bm.normal_update()
    base_faces = list(bm.faces)
    base_co = {v: (v.co.copy(), v.normal.copy()) for v in bm.verts}
    layers = []
    for i in range(n_shells):
        ret = bmesh.ops.duplicate(bm, geom=base_faces)
        vmap = ret["vert_map"]
        off = start + length * (i / max(n_shells - 1, 1))
        for v0, v1 in vmap.items():
            if v0 in base_co:
                c, nn = base_co[v0]; v1.co = c + nn * off
        for f in ret["face_map"].values():
            f.material_index = i
        layers.append(ret)
    bmesh.ops.delete(bm, geom=base_faces, context="FACES_ONLY")
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
    me.materials.clear()  # must happen before to_mesh: clearing slots afterwards resets every face to slot 0
    for i in range(n_shells):
        t = i / max(n_shells - 1, 1)
        shade = 0.55 + 0.6 * t  # roots in shadow, tips catch light
        sm = principled(f"{name}_shell{i:02d}", base_tex=tex, alpha_clip=cut0 + (cut1 - cut0) * t ** 0.85,
                        tint=tuple(c * shade for c in tint), rough=0.78 + 0.1 * (1 - t))
        sm.node_tree.nodes["Principled BSDF"].inputs["Specular IOR Level"].default_value = 0.08
        me.materials.append(sm)
    bm.to_mesh(me); bm.free()
    import collections
    print(name, "faces per shell material", sorted(collections.Counter(p.material_index for p in me.polygons).items()))
    for k in [k for k in ob.keys()]:
        del ob[k]
    print(f"{name}: {len(me.polygons)} faces in {n_shells} shells")
    return ob


hair = build_shells("Hair", zones["zone_scalp"], "hair_alpha.png", 9, 0.0095, 0.0008, 0.13, 0.72, (1.6, 1.5, 1.4))
beard = build_shells("Beard", zones["zone_beard"], "beard_alpha.png", 8, 0.0065, 0.0004, 0.06, 0.5, (1.6, 1.5, 1.4))

# smoother body silhouette (kept as a live modifier; applied on export)
if not any(m.type == "SUBSURF" for m in body.modifiers):
    sd = body.modifiers.new("Subdivision", "SUBSURF"); sd.levels = 1; sd.render_levels = 1
for o in ("Suit",):
    ob = bpy.data.objects[o]
    if not any(m.type == "SUBSURF" for m in ob.modifiers):
        sd = ob.modifiers.new("Subdivision", "SUBSURF"); sd.levels = 1; sd.render_levels = 1
save("06_dressed.blend")
