"""Stage 7: signature pose, cigarette (bone-parented to the right hand), smoke, animations.

Actions (armature; every bone keyed so each clip is self-contained in Three.js):
  Pose          static signature pose (standing, cigarette hand raised)      2 frames
  Idle          breathing, subtle head/weight motion, small cigarette-hand moves  loop 0-240 (8 s @30fps)
  SmokeGesture  hand to lips, inhale hold, lower, exhale head tilt           loop 0-210 (7 s)
Smoke: crossed ribbon strips with a wispy RGBA texture; 3 shape keys animated by the
object action "SmokeDrift" (loop 0-240) -> glTF morph-target animation.
Empty "EmberTip" is bone-parented at the ember so web code can attach particles/smoke to it.
Run: blender -b --python scripts/blender/07_pose_props_anim.py   (06_dressed -> character.blend)
"""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh, numpy as np
from mathutils import Vector, Matrix, Quaternion
from common import *
import pose_lib
from posekit import key_all, reset

FPS = 30
load("06_dressed.blend")
scn = bpy.context.scene; scn.render.fps = FPS
rig = bpy.data.objects["Armature"]
rig.animation_data_create()
TEX_DIR = TEX


def ease(t):
    t = max(0.0, min(1.0, t)); return t * t * (3 - 2 * t)


def lerp(a, b, t):
    return tuple(x + (y - x) * t for x, y in zip(a, b))



# ---- smoke anchor bone (non-deforming): sits at the ember of the static pose, child of Root, so
# the smoke rises vertically; SmokeGesture scales it away while the hand is at the lips.
import cigkit
pose_lib.apply(rig, {}); bpy.context.view_layer.update()
_s0, _d0 = cigkit.cig_frame(rig); TIP0 = _s0 + _d0 * cigkit.L_TOTAL
bpy.context.view_layer.objects.active = rig; bpy.ops.object.mode_set(mode="EDIT")
_eb = rig.data.edit_bones.new("smoke_anchor")
_eb.head = rig.matrix_world.inverted() @ TIP0; _eb.tail = _eb.head + Vector((0, 0, 0.04))
_eb.parent = rig.data.edit_bones["Root"]; _eb.use_deform = False
bpy.ops.object.mode_set(mode="OBJECT")
reset(rig)

# ------------------------------------------------------------------ actions
def make_action(name, frames, fn, step=5):
    act = bpy.data.actions.new(name); act.use_fake_user = True
    rig.animation_data.action = act
    for f in range(frames[0], frames[1] + 1, step):
        pose_lib.apply(rig, fn(f))
        key_all(rig, f)
    if (frames[1] - frames[0]) % step:
        pose_lib.apply(rig, fn(frames[1])); key_all(rig, frames[1])
    for fc in act.fcurves:
        for kp in fc.keyframe_points:
            kp.interpolation = "BEZIER"
    print("action", name, frames)
    return act


B = pose_lib.BASE
act_pose = make_action("Pose", (0, 1), lambda f: {}, step=1)


def idle(f):
    t = f / FPS
    br = math.sin(2 * math.pi * t / 4.0)                     # 4 s breath cycle
    w = B["wrist_r"]
    return dict(breath=br,
                head_yaw=B["head_yaw"] + 2.0 * math.sin(2 * math.pi * t / 8.0),
                head_pitch=B["head_pitch"] + 1.2 * math.sin(2 * math.pi * t / 4.0 + 0.6),
                head_roll=B["head_roll"] + 1.0 * math.sin(2 * math.pi * t / 8.0 + 1.3),
                wrist_r=(w[0] + 0.004 * math.sin(2 * math.pi * t / 8.0), w[1], w[2] + 0.006 * math.sin(2 * math.pi * t / 4.0 + 0.4)),
                idx_r=tuple(c + 3 * math.sin(2 * math.pi * t / 8.0) for c in B["idx_r"]),
                mid_r=tuple(c + 3 * math.sin(2 * math.pi * t / 8.0 + 0.3) for c in B["mid_r"]),
                pelvis_roll=B["pelvis_roll"] + 0.6 * math.sin(2 * math.pi * t / 8.0))


act_idle = make_action("Idle", (0, 240), idle)

# solved numerically (scripts/blender/solve_gesture.py): filter end 4 mm between the lips,
# wrist in front of / below the mouth, ember pointing forward-out-up
MOUTH_WRIST = (-0.0191, -0.179, 1.494)
MOUTH_HAND_DIR = (-0.0743, 0.0282, 0.9968)
MOUTH_HAND_TWIST = 0.0


def smoke_gesture(f):
    # 0-45 raise, 45-85 at lips (inhale), 85-130 lower, 130-175 exhale (head up), 175-210 settle
    up = ease(f / 45) if f < 85 else 1 - ease((f - 85) / 45)
    t = f / FPS
    br = 0.8 * ease((f - 45) / 40) if f < 85 else (0.8 - 1.6 * ease((f - 130) / 45) if f >= 130 else 0.8)
    if f >= 175:
        br = -0.8 + 0.8 * ease((f - 175) / 35)
    exhale = ease((f - 130) / 20) * (1 - ease((f - 165) / 40))
    return dict(breath=br,
                wrist_r=tuple(c + o for c, o in zip(lerp(B["wrist_r"], MOUTH_WRIST, up),
                                                     (0.0, -0.06 * math.sin(math.pi * up), 0.0))),  # arc clear of the chest
                hand_r_dir=lerp(B["hand_r_dir"], MOUTH_HAND_DIR, up),
                hand_r_twist=B["hand_r_twist"] + (MOUTH_HAND_TWIST - B["hand_r_twist"]) * up,
                head_pitch=B["head_pitch"] + 4 * up - 10 * exhale,
                head_yaw=B["head_yaw"] + 3 * up,
                head_roll=B["head_roll"] + 2 * exhale,
                idx_r=lerp(B["idx_r"], (4, 8, 6), up), mid_r=lerp(B["mid_r"], (6, 10, 6), up))


act_smoke = make_action("SmokeGesture", (0, 210), smoke_gesture)


def key_anchor(act, keys):
    rig.animation_data.action = act
    pb = rig.pose.bones["smoke_anchor"]
    for f, sc in keys:
        pb.scale = (sc, sc, sc); pb.keyframe_insert("scale", frame=f, group=pb.name)
    pb.scale = (1, 1, 1)


key_anchor(act_pose, [(0, 1.0), (1, 1.0)])
key_anchor(act_idle, [(0, 1.0), (240, 1.0)])
# smoke dissipates as the hand leaves (0-14), gone while at the lips, regrows from the ember after
key_anchor(act_smoke, [(0, 1.0), (14, 0.001), (135, 0.001), (200, 1.0), (210, 1.0)])

# leave the rig in the static pose by default (Pose action active, frame 0)
rig.animation_data.action = act_pose
scn.frame_set(0)
pose_lib.apply(rig, {})
bpy.context.view_layer.update()

# ------------------------------------------------------------------ cigarette
pb = rig.pose.bones
P = lambda n: rig.matrix_world @ pb[n].head
Pt = lambda n: rig.matrix_world @ pb[n].tail
import cigkit
start, cig_dir = cigkit.cig_frame(rig)   # realistic grip: through the index/middle gap, filter on the palm side
L_TOTAL, L_FILTER, R = cigkit.L_TOTAL, cigkit.L_FILTER, cigkit.R


def cylinder(name, r, length, segs=24):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=segs, radius1=r, radius2=r, depth=length)
    bmesh.ops.translate(bm, verts=bm.verts, vec=(0, 0, length / 2))
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for p in me.polygons:
        p.use_smooth = True
    return me


cig = bpy.data.objects.new("Cigarette", None); cig.empty_display_size = 0.02
scn.collection.objects.link(cig)
q = Vector((0, 0, 1)).rotation_difference(cig_dir)
cig.matrix_world = Matrix.Translation(start) @ q.to_matrix().to_4x4()


def part(name, r, z0, length, mat, segs=24):
    o = bpy.data.objects.new(name, cylinder(name, r, length, segs)); scn.collection.objects.link(o)
    o.parent = cig; o.location = (0, 0, z0); o.data.materials.append(mat)
    return o


def mat(name, col, rough, emit=None, strength=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*col, 1); b.inputs["Roughness"].default_value = rough
    if emit:
        b.inputs["Emission Color"].default_value = (*emit, 1); b.inputs["Emission Strength"].default_value = strength
    return m


m_paper = mat("Cig_Paper", (0.82, 0.81, 0.79), 0.55)
m_filter = mat("Cig_Filter", (0.62, 0.6, 0.57), 0.7)
m_band = mat("Cig_Band", (0.35, 0.34, 0.33), 0.4)
m_ash = mat("Cig_Ash", (0.22, 0.21, 0.2), 0.95)
m_ember = mat("Cig_Ember", (0.2, 0.04, 0.0), 0.8, emit=(1.0, 0.32, 0.06), strength=8.0)
part("Cig_FilterPart", R, 0.0, L_FILTER, m_filter)
part("Cig_BandPart", R * 1.02, L_FILTER - 0.0012, 0.0024, m_band)
part("Cig_PaperPart", R, L_FILTER, L_TOTAL - L_FILTER - 0.006, m_paper)
part("Cig_AshPart", R * 0.97, L_TOTAL - 0.006, 0.0045, m_ash, 12)
emb = part("Cig_EmberPart", R * 0.9, L_TOTAL - 0.0015, 0.0018, m_ember, 12)
# join into one mesh, parented to hand_r
parts = [o for o in cig.children]
bpy.ops.object.select_all(action="DESELECT")
for o in parts:
    o.select_set(True)
bpy.context.view_layer.objects.active = parts[2]
bpy.ops.object.join()
cigmesh = bpy.context.view_layer.objects.active; cigmesh.name = cigmesh.data.name = "Cigarette"
keep_mw = cigmesh.matrix_world.copy(); cigmesh.parent = None; cigmesh.matrix_world = keep_mw
tip_world = cig.matrix_world @ Vector((0, 0, L_TOTAL))
bpy.data.objects.remove(cig)
cigmesh.name = "Cigarette"  # the helper empty held the name until now
m = cigmesh.matrix_world.copy()
cigmesh.parent = rig; cigmesh.parent_type = "BONE"; cigmesh.parent_bone = "hand_r"; cigmesh.matrix_world = m
tip = bpy.data.objects.new("EmberTip", None); tip.empty_display_size = 0.01; scn.collection.objects.link(tip)
tip.parent = rig; tip.parent_type = "BONE"; tip.parent_bone = "hand_r"; tip.matrix_world = Matrix.Translation(tip_world)
L = bpy.data.objects.new("EmberLight", bpy.data.lights.new("EmberLight", "POINT"))
L.data.energy = 0.08; L.data.color = (1.0, 0.45, 0.15); L.data.shadow_soft_size = 0.002
scn.collection.objects.link(L); L.parent = tip; L.location = (0, 0, 0)
print("cigarette tip at", tuple(round(c, 3) for c in tip_world))

# ------------------------------------------------------------------ smoke
W_, H_ = 256, 1024
v = np.linspace(0, 1, H_)[:, None]; u = np.linspace(0, 1, W_)[None, :]
rng = np.random.default_rng(5)


def smooth_noise(n, s):
    x = rng.normal(0, 1, n); k = np.exp(-np.linspace(-3, 3, int(s * 6) | 1) ** 2); k /= k.sum()
    return np.convolve(np.pad(x, len(k), mode="wrap"), k, "same")[len(k):-len(k)]


wob = smooth_noise(H_, 40)[:, None] * 0.05
width = 0.05 + 0.32 * v ** 1.2
core = np.exp(-((u - 0.5 - wob * (0.3 + v)) / width) ** 2)
streaks = np.zeros((H_, W_))
for k in range(6):
    ph = rng.uniform(0, 2 * np.pi); fr = rng.uniform(3, 9)
    streaks += 0.5 + 0.5 * np.sin(2 * np.pi * (u * fr + v * rng.uniform(0.5, 2.0)) + ph + smooth_noise(H_, 25)[:, None] * 2)
streaks /= 6
alpha = core * (0.35 + 0.65 * streaks ** 2) * np.clip(v / 0.03, 0, 1) * (1 - v) ** 1.8 * 0.38
rgba = np.dstack([np.full_like(alpha, 0.72), np.full_like(alpha, 0.72), np.full_like(alpha, 0.74), alpha])
simg = bpy.data.images.new("smoke_wisp", W_, H_, alpha=True)
simg.pixels = rgba.ravel()  # Blender rows start at the bottom: v=0 (smoke base) is row 0
simg.filepath_raw = os.path.join(TEX_DIR, "smoke_wisp.png"); simg.file_format = "PNG"; simg.save()

m_smoke = bpy.data.materials.new("Smoke"); m_smoke.use_nodes = True
nt = m_smoke.node_tree; bsdf = nt.nodes["Principled BSDF"]
ti = nt.nodes.new("ShaderNodeTexImage"); ti.image = bpy.data.images.load(simg.filepath_raw, check_existing=True)
nt.links.new(ti.outputs["Color"], bsdf.inputs["Base Color"]); nt.links.new(ti.outputs["Alpha"], bsdf.inputs["Alpha"])
bsdf.inputs["Roughness"].default_value = 1.0
m_smoke.surface_render_method = "BLENDED"; m_smoke.use_backface_culling = False

SEG, HEIGHT_S = 48, 0.30


def ribbon_points(seed, phase):
    g = np.random.default_rng(seed)
    t = np.linspace(0, 1, SEG + 1)
    fx = sum(g.uniform(0.004, 0.012) * np.sin(2 * np.pi * (t * g.uniform(0.8, 2.6)) + phase + g.uniform(0, 6)) for _ in range(3))
    fy = sum(g.uniform(0.004, 0.012) * np.sin(2 * np.pi * (t * g.uniform(0.8, 2.6)) + phase * 1.3 + g.uniform(0, 6)) for _ in range(3))
    drift = np.stack([fx * (0.2 + 3 * t ** 1.4), fy * (0.2 + 3 * t ** 1.4), HEIGHT_S * t ** 1.05], 1)
    drift[:, 0] -= 0.11 * t ** 1.6  # drift outward, away from the face (air movement)
    drift[:, 1] += 0.05 * t ** 1.6  # and slightly back
    return drift, 0.003 + 0.05 * t ** 1.3


bm = bmesh.new(); uvl = bm.loops.layers.uv.new("UVMap")
ribbons = [(11, 0.0, 0.0), (23, 1.7, 1.05), (37, 3.1, 2.1)]
vert_rows = []
for seed, ph, rot in ribbons:
    pts, wdt = ribbon_points(seed, ph)
    for cross in (0, 1):
        ang = rot + cross * math.pi / 2
        side = np.array([math.cos(ang), math.sin(ang), 0])
        rows = []
        for i, (p, w) in enumerate(zip(pts, wdt)):
            rows.append((bm.verts.new(p - side * w), bm.verts.new(p + side * w)))
        for i in range(SEG):
            f = bm.faces.new((rows[i][0], rows[i][1], rows[i + 1][1], rows[i + 1][0]))
            vv = [i / SEG, i / SEG, (i + 1) / SEG, (i + 1) / SEG]; uu = [0, 1, 1, 0]
            for lp, a, b in zip(f.loops, uu, vv):
                lp[uvl].uv = (a, b)
        vert_rows.append((seed, ph, rot, cross, rows))
sme = bpy.data.meshes.new("Smoke"); bm.to_mesh(sme)
smoke = bpy.data.objects.new("Smoke", sme); scn.collection.objects.link(smoke)
smoke.data.materials.append(m_smoke)
smoke.location = tip_world + Vector((0, 0, 0.004))
basis = smoke.shape_key_add(name="Basis")
keys = [smoke.shape_key_add(name=f"Drift{k}", from_mix=False) for k in range(3)]
for seed, ph, rot, cross, rows in vert_rows:
    for k, key in enumerate(keys):
        pts, wdt = ribbon_points(seed, ph + (k + 1) * 2.1)
        ang = rot + cross * math.pi / 2 + (k + 1) * 0.35
        side = np.array([math.cos(ang), math.sin(ang), 0])
        for i, (p, w) in enumerate(zip(pts, wdt)):
            for j, sgn in enumerate((-1, 1)):
                vi = rows[i][j].index
                key.data[vi].co = Vector(p + sgn * side * w * (1 + 0.25 * k))
bm.free()
smoke.data.shape_keys.use_relative = True
sk_act = bpy.data.actions.new("SmokeDrift"); sk_act.use_fake_user = True
smoke.data.shape_keys.animation_data_create(); smoke.data.shape_keys.animation_data.action = sk_act
for f in range(0, 241, 10):
    t = f / 240
    for k, key in enumerate(keys):
        key.value = 0.5 + 0.5 * math.sin(2 * math.pi * (t + k / 3))
        key.value = max(0.0, min(1.0, key.value)) * 0.7
        key.keyframe_insert("value", frame=f)
bpy.context.view_layer.update()
_mw = smoke.matrix_world.copy()
smoke.parent = rig; smoke.parent_type = "BONE"; smoke.parent_bone = "smoke_anchor"; smoke.matrix_world = _mw
print("smoke verts", len(sme.vertices))

scn.frame_start, scn.frame_end = 0, 240
scn.frame_set(0)
os.makedirs(os.path.join(ROOT, "assets/3d/source"), exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, "assets/3d/source/character.blend"), compress=True)
print("saved character.blend")
