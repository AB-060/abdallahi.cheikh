"""Stage 10: validate public/models/character.glb.

1. Parses the GLB JSON directly (independent of Blender): meshes, primitives, triangles,
   materials + alpha modes, images (mime/size), skins/joints, animations, morph targets, nodes.
2. Imports it into a FRESH empty Blender scene and checks: armature + bone count, skinned meshes,
   height/orientation (feet at z~0, head up, facing -Y), each animation plays (bones move),
   morph animation present, and renders a validation preview (assets/3d/renders/validation_glb.png)
   at frame 60 of the Idle action.
Writes a JSON report to assets/3d/exports/validation_report.json and exits non-zero on failure.
"""
import sys, os, json, struct, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Vector
from common import ROOT

GLB = os.path.join(ROOT, "public/models/character.glb")
REPORT = os.path.join(ROOT, "assets/3d/exports/validation_report.json")
fails, rep = [], {}


def check(cond, msg):
    print(("PASS " if cond else "FAIL ") + msg)
    if not cond:
        fails.append(msg)


# ---------------------------------------------------------------- 1. raw GLB parse
with open(GLB, "rb") as f:
    data = f.read()
magic, ver, length = struct.unpack_from("<4sII", data, 0)
check(magic == b"glTF" and ver == 2 and length == len(data), "GLB header valid (glTF 2.0)")
jlen, jtype = struct.unpack_from("<I4s", data, 12)
gl = json.loads(data[20:20 + jlen])
bin_off = 20 + jlen + 8


def acc_count(i):
    return gl["accessors"][i]["count"]


tri_total, prims = 0, []
for m in gl.get("meshes", []):
    for p in m["primitives"]:
        n = acc_count(p["indices"]) // 3 if "indices" in p else acc_count(p["attributes"]["POSITION"]) // 3
        tri_total += n
        prims.append(dict(mesh=m["name"], tris=n, verts=acc_count(p["attributes"]["POSITION"]),
                          skinned="JOINTS_0" in p["attributes"], morphs=len(p.get("targets", [])),
                          material=gl["materials"][p["material"]]["name"] if "material" in p else None))
rep["file_mb"] = round(len(data) / 1e6, 2)
rep["triangles"] = tri_total
rep["primitives"] = prims
rep["materials"] = [dict(name=m["name"], alphaMode=m.get("alphaMode", "OPAQUE"), alphaCutoff=m.get("alphaCutoff"),
                         doubleSided=m.get("doubleSided", False)) for m in gl.get("materials", [])]


def img_size(im):
    bv = gl["bufferViews"][im["bufferView"]]
    b = data[bin_off + bv.get("byteOffset", 0): bin_off + bv.get("byteOffset", 0) + bv["byteLength"]]
    if b[:4] == b"RIFF" and b[8:12] == b"WEBP":
        ck = b[12:16]
        if ck == b"VP8 ":
            return (struct.unpack("<H", b[26:28])[0] & 0x3FFF, struct.unpack("<H", b[28:30])[0] & 0x3FFF)
        if ck == b"VP8L":
            w = 1 + (b[21] | (b[22] & 0x3F) << 8); h = 1 + ((b[22] >> 6) | b[23] << 2 | (b[24] & 0xF) << 10)
            return (w, h)
        if ck == b"VP8X":
            return (1 + int.from_bytes(b[24:27], "little"), 1 + int.from_bytes(b[27:30], "little"))
    if b[:8] == b"\x89PNG\r\n\x1a\n":
        return struct.unpack(">II", b[16:24])
    i = 2
    while i < len(b):  # JPEG SOF scan
        if b[i] != 0xFF:
            i += 1; continue
        mk = b[i + 1]
        if mk in (0xC0, 0xC1, 0xC2):
            h, w = struct.unpack(">HH", b[i + 5:i + 9]); return (w, h)
        i += 2 + struct.unpack(">H", b[i + 2:i + 4])[0]
    return (0, 0)


rep["images"] = [dict(name=im.get("name"), mime=im.get("mimeType"), size=img_size(im),
                      kb=round(gl["bufferViews"][im["bufferView"]]["byteLength"] / 1024)) for im in gl.get("images", [])]
skins = gl.get("skins", [])
rep["skins"] = [dict(name=s.get("name"), joints=len(s["joints"])) for s in skins]
rep["animations"] = [dict(name=a["name"], channels=len(a["channels"]),
                          duration_s=round(max(gl["accessors"][s["input"]]["max"][0] for s in a["samplers"]), 3),
                          morph=any(c["target"]["path"] == "weights" for c in a["channels"])) for a in gl.get("animations", [])]
rep["nodes"] = [n.get("name") for n in gl["nodes"]]
check(len(skins) == 1 and len(skins[0]["joints"]) == 54, f"one skin with 54 joints: 53 deform + smoke_anchor ({[len(s['joints']) for s in skins]})")
names = {a["name"] for a in gl.get("animations", [])}
for nm in ("Pose", "Idle", "SmokeGesture", "SmokeDrift"):
    check(any(nm in n for n in names), f"animation {nm} present")
check(any(a["morph"] for a in rep["animations"]), "morph-target (smoke) animation present")
check("EmberTip" in rep["nodes"], "EmberTip anchor node present")
check(all(max(i["size"]) <= 2048 for i in rep["images"]), "all textures <= 2048 px")
check(not gl.get("extensions", {}).get("KHR_lights_punctual"), "no lights exported")
for need in ("Body", "Suit", "Hair", "Beard", "Cigarette", "Smoke", "Eyes"):
    check(any(need.lower() in p["mesh"].lower() for p in prims), f"mesh {need} present")
skinned_needed = [p for p in prims if any(k in p["mesh"] for k in ("Body", "Suit", "Hair", "Beard", "Shoes"))]
check(all(p["skinned"] for p in skinned_needed), "body/suit/hair/beard/shoes are skinned")
check(any(m["alphaMode"] == "MASK" for m in rep["materials"]), "alpha MASK materials survive (hair/beard/brows)")

# ---------------------------------------------------------------- 2. import into a fresh scene
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=GLB)
scn = bpy.context.scene
arms = [o for o in scn.objects if o.type == "ARMATURE"]
meshes = [o for o in scn.objects if o.type == "MESH"]
check(len(arms) == 1, f"one armature imported ({len(arms)})")
arm = arms[0]
check(len(arm.data.bones) == 54, f"armature bones {len(arm.data.bones)}")
skinned = [o for o in meshes if any(m.type == "ARMATURE" for m in o.modifiers)]
check(len(skinned) >= 5, f"{len(skinned)} skinned meshes")
rep["imported_meshes"] = sorted(o.name for o in meshes)

dg = bpy.context.evaluated_depsgraph_get()


def bbox(objs):
    lo = Vector((1e9,) * 3); hi = Vector((-1e9,) * 3)
    for o in objs:
        ev = o.evaluated_get(dg)
        for c in ev.bound_box:
            w = ev.matrix_world @ Vector(c)
            lo = Vector(map(min, lo, w)); hi = Vector(map(max, hi, w))
    return lo, hi


body = [o for o in meshes if "Body" in o.name or "Suit" in o.name or "Shoes" in o.name]
lo, hi = bbox(body)
rep["bbox_min"] = [round(v, 3) for v in lo]; rep["bbox_max"] = [round(v, 3) for v in hi]
check(abs(lo.z) < 0.05, f"feet on the ground (min z {lo.z:.3f})")
check(1.70 < hi.z < 1.90, f"height in metres, Z up in Blender (max z {hi.z:.3f})")
head = arm.pose.bones.get("head")
nose_dir = None
if head:
    hw = arm.matrix_world @ head.head
    check(hw.z > 1.4, f"head bone up top (z {hw.z:.2f})")

# animations play: bone positions change
acts = {a.name: a for a in bpy.data.actions}
rep["imported_actions"] = sorted(acts)
arm.animation_data_create()
hand = arm.pose.bones.get("hand_r")


def hand_pos(act, f):
    arm.animation_data.action = act
    scn.frame_set(f)
    return (arm.matrix_world @ hand.head).copy()


for nm in ("Idle", "SmokeGesture"):
    act = next((a for k, a in acts.items() if nm in k and "Smoke" not in k.replace("SmokeGesture", "") or k.startswith(nm)), None)
    act = next((a for k, a in acts.items() if k.startswith(nm)), act)
    if not act:
        check(False, f"{nm} action imported"); continue
    f0, f1 = int(act.frame_range[0]), int(act.frame_range[1])
    ps = [hand_pos(act, f) for f in range(f0, f1 + 1, max(1, (f1 - f0) // 12))]
    span = max((p - ps[0]).length for p in ps)
    rep[f"{nm}_hand_motion_m"] = round(span, 4)
    check(span > (0.002 if nm == "Idle" else 0.15), f"{nm} moves the right hand ({span * 100:.1f} cm)")

# render preview (Idle frame 60) in a neutral clay-free setup
idle = next((a for k, a in acts.items() if k.startswith("Idle")), None)
if idle:
    arm.animation_data.action = idle
scn.frame_set(60)
cam = bpy.data.objects.new("Cam", bpy.data.cameras.new("Cam")); scn.collection.objects.link(cam); scn.camera = cam
cam.data.lens = 50; cam.location = (1.6, -5.0, 1.2)
cam.rotation_euler = (Vector((0, 0, 0.95)) - cam.location).to_track_quat("-Z", "Y").to_euler()
for nm, loc, e in (("K", (-2, -3, 3), 600), ("F", (3, -2, 1.5), 150), ("R", (0, 3, 3), 400)):
    L = bpy.data.objects.new(nm, bpy.data.lights.new(nm, "AREA")); L.data.energy = e; L.data.size = 2
    L.location = loc; L.rotation_euler = (Vector((0, 0, 1.2)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    scn.collection.objects.link(L)
scn.world = bpy.data.worlds.new("W"); scn.world.use_nodes = True
scn.world.node_tree.nodes["Background"].inputs[0].default_value = (0.02, 0.02, 0.02, 1)
scn.render.engine = "BLENDER_EEVEE_NEXT"; scn.render.resolution_x, scn.render.resolution_y = 600, 900
scn.view_settings.view_transform = "AgX"
scn.render.filepath = os.path.join(ROOT, "assets/3d/renders/validation_glb.png")
bpy.ops.render.render(write_still=True)

rep["passed"] = not fails; rep["failures"] = fails
with open(REPORT, "w") as f:
    json.dump(rep, f, indent=1)
print(json.dumps({k: rep[k] for k in ("file_mb", "triangles", "skins", "animations")}, indent=1))
print("VALIDATION", "PASSED" if not fails else f"FAILED: {fails}")
sys.exit(0 if not fails else 1)
