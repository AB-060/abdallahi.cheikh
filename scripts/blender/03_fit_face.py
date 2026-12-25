"""Stage 3: fit the MPFB head to the fused photo landmarks (robust version).

1. Bake MPFB targets, scale body to 1.80 m.
2. Render the base head frontally (ortho), detect 478 MediaPipe landmarks on the render.
3. Correspondence (once): each landmark -> 3 nearest *camera-visible skin vertices* in the
   image plane, inverse-distance weights. (No ray hits into eye/mouth openings.)
4. Target: the fused photo landmarks (target_face.json), beard-compensated, similarity-
   aligned to the base landmarks. Depth delta comes from MediaPipe z (photo vs render),
   damped by DEPTH_GAIN.
5. Solve: several passes of regularised 3D TPS + Laplacian smoothing of the displacement,
   re-evaluating landmark positions through the fixed vertex weights each pass.
   Eyeballs translate rigidly with their eyelid landmarks.
6. Validate: render again, re-detect, report error vs target.
Run: blender -b --python scripts/blender/03_fit_face.py
"""
import sys, os, json, subprocess
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, mathutils, numpy as np
from mathutils.bvhtree import BVHTree
from common import *

HEIGHT = 1.80
DEPTH_GAIN = float(os.environ.get("DEPTH_GAIN", "0.5"))
PASSES = int(os.environ.get("FIT_PASSES", "2"))
FACEPY = os.path.expanduser("~/opt/facevenv/bin/python")

load("01_base.blend")
bpy.ops.preferences.addon_enable(module="bl_ext.user_default.mpfb")
S = mpfb()
body = bpy.data.objects["Body"]
S["targetservice"].bake_targets(body)
me = body.data
bodyvg = body.vertex_groups["body"].index
in_body = np.array([any(g.group == bodyvg for g in v.groups) for v in me.vertices])
co = np.array([v.co for v in me.vertices])
top = co[in_body, 2].max(); low = co[in_body, 2].min()
co[:, 2] -= low; co *= HEIGHT / (top - low)
me.vertices.foreach_set("co", co.ravel()); me.update()


def group_verts(name):
    gi = body.vertex_groups[name].index
    return np.array([v.index for v in me.vertices if any(g.group == gi for g in v.groups)])


eyesL, eyesR = group_verts("helper-l-eye"), group_verts("helper-r-eye")
fv = body.vertex_groups.new(name="fitvis")
keep = [body.vertex_groups[n].index for n in ("body", "helper-l-eye", "helper-r-eye")]
fv.add([v.index for v in me.vertices if any(g.group in keep for g in v.groups)], 1.0, "REPLACE")
mask = [m for m in body.modifiers if m.type == "MASK"][0]
mask.vertex_group = "fitvis"

# ---------- render setup
scn = bpy.context.scene
skin = bpy.data.materials.new("fit_skin"); skin.use_nodes = True
b = skin.node_tree.nodes["Principled BSDF"]
b.inputs["Base Color"].default_value = (0.30, 0.18, 0.12, 1); b.inputs["Roughness"].default_value = 0.55
eye = bpy.data.materials.new("fit_eye"); eye.use_nodes = True
eye.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.03, 0.02, 0.015, 1)
me.materials.clear(); me.materials.append(skin); me.materials.append(eye)
eyeset = set(eyesL.tolist()) | set(eyesR.tolist())
for p in me.polygons:
    p.material_index = 1 if all(i in eyeset for i in p.vertices) else 0
headsel = in_body & (co[:, 2] > HEIGHT - 0.27) & (np.abs(co[:, 0]) < 0.13)
hc = co[headsel]
cx = (hc[:, 0].min() + hc[:, 0].max()) / 2
cz = (hc[:, 2].min() + hc[:, 2].max()) / 2 - 0.015
size = (hc[:, 2].max() - hc[:, 2].min()) * 1.25
y0 = hc[:, 1].min() - 1.0
cam = bpy.data.objects.new("FitCam", bpy.data.cameras.new("FitCam")); scn.collection.objects.link(cam)
cam.data.type = "ORTHO"; cam.data.ortho_scale = size
cam.location = (cx, y0, cz); cam.rotation_euler = (1.5708, 0, 0); scn.camera = cam
for name, loc, e in (("key", (cx - 0.6, y0 - 0.2, cz + 0.4), 30), ("fill", (cx + 0.8, y0, cz), 12)):
    L = bpy.data.objects.new(name, bpy.data.lights.new(name, "AREA"))
    L.data.energy = e; L.data.size = 1.0; L.location = loc
    L.rotation_euler = (mathutils.Vector((cx, 0, cz)) - mathutils.Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    scn.collection.objects.link(L)
scn.world = bpy.data.worlds.new("w"); scn.world.use_nodes = True
scn.world.node_tree.nodes["Background"].inputs[0].default_value = (0.8, 0.8, 0.8, 1)
scn.world.node_tree.nodes["Background"].inputs[1].default_value = 0.25
scn.render.engine = "BLENDER_EEVEE_NEXT"
scn.render.resolution_x = scn.render.resolution_y = 1024


def render_detect(tag):
    png = os.path.join(WORK, f"fit_{tag}.png"); js = png.replace(".png", ".json")
    scn.render.filepath = png
    bpy.ops.render.render(write_still=True)
    r = subprocess.run([FACEPY, os.path.join(ROOT, "scripts/face/detect_single.py"), png, js], capture_output=True, text=True)
    if "ok" not in r.stdout:
        raise RuntimeError("detection failed " + r.stdout + r.stderr[-400:])
    lm = np.array(json.load(open(js)))
    return np.stack([cx + (lm[:, 0] - 0.5) * size, -lm[:, 2] * size, cz - (lm[:, 1] - 0.5) * size], 1)  # X, fwd, Z


# ---------- target
T = np.array(json.load(open(os.path.join(REF, "target_face.json")))["points"])
lip_y = T[17, 1]; men_y = T[152, 1]; ear_y = T[[234, 454], 1].mean()
cen = T[[234, 454]].mean(0)
for i in range(478):  # beard compensation (graded)
    y = T[i, 1]
    if y < lip_y:
        t = np.clip((lip_y - y) / (lip_y - men_y), 0, 1) ** 1.2
        T[i, 1] += 0.07 * t; T[i, 2] -= 0.035 * t
    if y < ear_y:
        t = np.clip((ear_y - y) / (ear_y - men_y), 0, 1)
        dx = T[i, 0] - cen[0]
        T[i, 0] -= np.sign(dx) * min(abs(dx), 0.08 * t * min(1, abs(dx) / 0.6))
T3 = np.stack([T[:, 0], T[:, 2], T[:, 1]], 1)  # X, fwd, Z

LIPS = [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 185, 40, 39, 37, 0, 267, 269, 270, 409,
        78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308, 191, 80, 81, 82, 13, 312, 311, 310, 415]
LEYE = [263, 249, 390, 373, 374, 380, 381, 382, 362, 466, 388, 387, 386, 385, 384, 398]
REYE = [33, 7, 163, 144, 145, 153, 154, 155, 133, 246, 161, 160, 159, 158, 157, 173]
STABLE = np.ones(478); STABLE[LIPS] = 0.3


def procrustes(src, dst, w):
    w = w / w.sum()
    ms, md = (src * w[:, None]).sum(0), (dst * w[:, None]).sum(0)
    a, bb = src - ms, dst - md
    U, Sg, Vt = np.linalg.svd((a * w[:, None]).T @ bb)
    D = np.diag([1, 1, np.sign(np.linalg.det(Vt.T @ U.T))])
    R = Vt.T @ D @ U.T
    sc = (Sg * np.diag(D)).sum() / (w * (a ** 2).sum(1)).sum()
    return sc * (src - ms) @ R.T + md


def tps(ctrl, disp, pts, lam):
    n = len(ctrl)
    K = np.linalg.norm(ctrl[:, None] - ctrl[None], axis=2)
    P = np.hstack([np.ones((n, 1)), ctrl])
    A = np.zeros((n + 4, n + 4)); A[:n, :n] = K + lam * np.eye(n); A[:n, n:] = P; A[n:, :n] = P.T
    rhs = np.zeros((n + 4, 3)); rhs[:n] = disp
    sol = np.linalg.solve(A, rhs)
    out = np.zeros_like(pts)
    for i in range(0, len(pts), 3000):
        q = pts[i:i + 3000]
        out[i:i + 3000] = np.linalg.norm(q[:, None] - ctrl[None], axis=2) @ sol[:n] + np.hstack([np.ones((len(q), 1)), q]) @ sol[n:]
    return out


# ---------- base detection + fixed correspondence
B = render_detect("base")
dg = bpy.context.evaluated_depsgraph_get()
bvh = BVHTree.FromObject(body, dg)
co = np.array([v.co for v in me.vertices])
cand = np.where(in_body & (co[:, 2] > HEIGHT - 0.32) & (co[:, 1] < co[headsel, 1].mean() + 0.02))[0]
vis = []
for i in cand:  # camera visibility test (ortho, looking +Y)
    p = mathutils.Vector(co[i])
    hit = bvh.ray_cast(mathutils.Vector((p.x, y0, p.z)), mathutils.Vector((0, 1, 0)))
    if hit[0] is not None and (hit[0] - p).length < 0.003:
        vis.append(i)
vis = np.array(vis)
print("visible skin verts:", len(vis))
P2 = co[vis][:, [0, 2]]
corr_idx = np.zeros((478, 3), int); corr_w = np.zeros((478, 3))
for k in range(478):
    d = np.linalg.norm(P2 - B[k, [0, 2]], axis=1)
    nn = np.argsort(d)[:3]
    w = 1 / (d[nn] + 1e-4); corr_idx[k] = vis[nn]; corr_w[k] = w / w.sum()


def lm_pos(c):
    return (c[corr_idx] * corr_w[:, :, None]).sum(1)  # world xyz


Tw = procrustes(T3, B, STABLE)
delta = Tw - B
delta_world = np.stack([delta[:, 0], -delta[:, 1] * DEPTH_GAIN, delta[:, 2]], 1)
L0 = lm_pos(co)
goal = L0 + delta_world
print("mean |delta| mm:", np.linalg.norm(delta_world, axis=1).mean() * 1000)
np.save(os.path.join(WORK, "corr_idx.npy"), corr_idx); np.save(os.path.join(WORK, "corr_w.npy"), corr_w)

# ---------- Laplacian-energy deformation (sparse least squares on the head's own topology)
import scipy.sparse as sp
from scipy.sparse.linalg import spsolve
from scipy.spatial import cKDTree
E = np.array([e.vertices[:] for e in me.edges])
eyeidx = np.concatenate([eyesL, eyesR])
reg = np.where(in_body & (co[:, 2] > HEIGHT - 0.40))[0]
n = len(reg); loc = -np.ones(len(co), int); loc[reg] = np.arange(n)
Er = E[(loc[E[:, 0]] >= 0) & (loc[E[:, 1]] >= 0)]
i0, i1 = loc[Er[:, 0]], loc[Er[:, 1]]
A = sp.coo_matrix((np.ones(len(i0) * 2), (np.r_[i0, i1], np.r_[i1, i0])), shape=(n, n)).tocsr()
dgv = np.asarray(A.sum(1)).ravel()
Lm = sp.eye(n) - sp.diags(1 / np.maximum(dgv, 1)) @ A
rows, cols, vals = [], [], []
okc = np.array([all(loc[corr_idx[k, j]] >= 0 for j in range(3)) for k in range(478)])
okc[468:478] = False  # iris points lie on the eyeball, not on skin
lw = np.ones(478); lw[LEYE + REYE] = 0.35
ks = np.where(okc)[0]
for r_, k in enumerate(ks):
    for j in range(3):
        rows.append(r_); cols.append(loc[corr_idx[k, j]]); vals.append(corr_w[k, j] * lw[k])
C = sp.coo_matrix((vals, (rows, cols)), shape=(len(ks), n)).tocsr()
fixed = np.zeros(n); fixed[co[reg, 2] < HEIGHT - 0.36] = 1e4  # neck boundary stays put
W_LM = float(os.environ.get("W_LM", "30"))
ORDER = int(os.environ.get("LAP_ORDER", "2"))  # 1 = membrane, 2 = thin-plate (bi-harmonic)
Q = Lm.T @ Lm if ORDER == 2 else (Lm + Lm.T) / 2
M = (Q + W_LM * C.T @ C + sp.diags(fixed + 1e-6)).tocsc()
rhs = W_LM * (C.T @ (delta_world[ks] * lw[ks, None]))
dsol = np.column_stack([spsolve(M, rhs[:, c]) for c in range(3)])
new = co.copy(); new[reg] += dsol
# non-body vertices near the head (teeth, tongue, lash helpers...) follow the nearest skin vertex
others = np.where(~in_body & (co[:, 2] > HEIGHT - 0.40))[0]
others = np.setdiff1d(others, eyeidx)
_, nj = cKDTree(co[reg]).query(co[others])
new[others] = co[others] + (new[reg[nj]] - co[reg[nj]])
for grp, lids in ((eyesL, LEYE), (eyesR, REYE)):
    new[grp] = co[grp] + (lm_pos(new)[lids] - lm_pos(co)[lids]).mean(0)
me.vertices.foreach_set("co", new.ravel()); me.update()
res = np.linalg.norm(goal - lm_pos(new), axis=1)
print(f"solve: residual mean {res.mean()*1000:.2f} mm, max {res.max()*1000:.2f} mm, region {n} verts")

# ---------- validation by re-detection
A = render_detect("fitted")
Tw2 = procrustes(T3, A, STABLE)
e0 = np.linalg.norm((Tw - B)[:, [0, 2]], axis=1).mean() * 1000
e1 = np.linalg.norm((Tw2 - A)[:, [0, 2]], axis=1).mean() * 1000
print(f"VALIDATION: detector-measured 2D error vs photo target: base {e0:.2f} mm -> fitted {e1:.2f} mm")
json.dump({"base_mm": e0, "fitted_mm": e1}, open(os.path.join(WORK, "fit_log.json"), "w"))

body.vertex_groups.remove(body.vertex_groups["fitvis"])
mask.vertex_group = "body"
me.materials.clear()
for o in [o for o in bpy.data.objects if o.name in ("FitCam", "key", "fill")]:
    bpy.data.objects.remove(o)
save("03_fitted.blend")
