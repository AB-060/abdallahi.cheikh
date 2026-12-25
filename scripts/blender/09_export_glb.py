"""Stage 9: export the web-optimized GLB.

Writes public/models/character.glb and assets/3d/exports/character.glb.
Works on a throw-away copy of character.blend in memory (the source file is never saved):
  * Subdivision modifiers are dropped (web gets the base cage; the .blend keeps level-1 subsurf).
  * Mask modifiers (hide skin under the suit) are applied, armature skinning is kept.
  * Every texture is capped at 2048 px (skin normal 1024 px) and embedded as WebP (EXT_texture_webp, q 88);
    three.js GLTFLoader and all current browsers decode it natively.
  * Lights are excluded; the "EmberTip" empty is exported as a node (anchor for web effects).
  * All actions are exported as separate glTF animations: Pose, Idle, SmokeGesture
    (skeleton) and SmokeDrift (smoke morph targets).
  * +Y up, metres, the static signature pose (Pose action, frame 0) as the default state.
"""
import sys, os, shutil, tempfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from common import ROOT

SRC = os.path.join(ROOT, "assets/3d/source/character.blend")
OUT_PUBLIC = os.path.join(ROOT, "public/models/character.glb")
OUT_EXPORTS = os.path.join(ROOT, "assets/3d/exports/character.glb")
MAX_TEX = 2048

bpy.ops.wm.open_mainfile(filepath=SRC)
scn = bpy.context.scene
rig = bpy.data.objects["Armature"]

# ---- static default pose
if "Pose" in bpy.data.actions:
    rig.animation_data_create(); rig.animation_data.action = bpy.data.actions["Pose"]
scn.frame_set(0)

# ---- geometry: drop subsurf, keep armature (exporter applies the rest via export_apply)
for ob in scn.objects:
    if ob.type != "MESH":
        continue
    ob.data.name = ob.name  # readable glTF mesh names (MPFB leaves 'base', 'high-poly', ...)
    for md in list(ob.modifiers):
        if md.type == "SUBSURF":
            ob.modifiers.remove(md)

# ---- textures: cap size, opaque -> JPEG, alpha -> PNG
alpha_imgs = set()
for mat in bpy.data.materials:
    if not mat.use_nodes:
        continue
    for lk in mat.node_tree.links:
        if lk.from_node.type == "TEX_IMAGE" and lk.from_socket.name == "Alpha" and lk.from_node.image:
            alpha_imgs.add(lk.from_node.image.name)
tmp = tempfile.mkdtemp(prefix="glbtex_")
report = []
for img in bpy.data.images:
    if img.source != "FILE" or not img.users or img.size[0] == 0:
        continue
    w, h = img.size
    cap = 1024 if img.name.startswith("skin_normal") else MAX_TEX   # pore detail: 1K is plenty at strength 0.12
    if max(w, h) > cap:
        s = cap / max(w, h); img.scale(int(w * s), int(h * s))
    base = os.path.splitext(os.path.basename(img.filepath_raw or img.name))[0]
    if img.name in alpha_imgs:
        img.filepath_raw = os.path.join(tmp, base + ".png"); img.file_format = "PNG"
    else:
        img.filepath_raw = os.path.join(tmp, base + ".jpg"); img.file_format = "JPEG"
        scn.render.image_settings.quality = 90
    img.save()
    img.reload()
    report.append((img.name, img.size[0], img.size[1], img.file_format))
for r in sorted(report):
    print("TEX", *r)

# ---- export
for out in (OUT_PUBLIC, OUT_EXPORTS):
    os.makedirs(os.path.dirname(out), exist_ok=True)
kw = dict(
    filepath=OUT_PUBLIC, export_format="GLB", use_selection=False, use_visible=False,
    export_yup=True, export_apply=True, export_texcoords=True, export_normals=True,
    export_tangents=False, export_materials="EXPORT", export_image_format="WEBP", export_image_quality=88,
    export_image_add_webp=False, export_image_webp_fallback=False, export_jpeg_quality=90, export_cameras=False, export_lights=False, export_extras=True,
    export_skins=True, export_all_influences=False, export_def_bones=False,
    export_morph=True, export_morph_normal=False, export_morph_tangent=False,
    export_animations=True, export_animation_mode="ACTIONS", export_frame_range=False,
    export_force_sampling=True, export_current_frame=True, export_anim_single_armature=True,
    export_bake_animation=False, export_optimize_animation_size=True,
)
import inspect
props = {p.identifier for p in bpy.ops.export_scene.gltf.get_rna_type().properties}
kw = {k: v for k, v in kw.items() if k in props}
# never export the set lights / ember light
for ob in [o for o in scn.objects if o.type == "LIGHT"]:
    bpy.data.objects.remove(ob)
bpy.ops.export_scene.gltf(**kw)
shutil.copyfile(OUT_PUBLIC, OUT_EXPORTS)
print("EXPORTED", OUT_PUBLIC, round(os.path.getsize(OUT_PUBLIC) / 1e6, 2), "MB")
shutil.rmtree(tmp, ignore_errors=True)
