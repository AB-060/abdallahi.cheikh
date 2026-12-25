"""Stage 3b: multi-view refinement of the fitted head (mainly profile depth).

The frontal fit (stage 3) fixes x/z well but depth comes from MediaPipe's z estimate. Here
every usable photo gets its own camera (orbit-parameterised PnP incl. focal length) and the
3D landmark positions are updated by multi-view least squares (Gauss-Newton on reprojection
error, per landmark, using only views where the landmark faces the camera). Landmarks in
the beard zone are treated as lying on the beard surface (skin + graded thickness along the
normal). Updates are applied through the same Laplacian-energy mesh solve as stage 3.

Run: blender -b --python scripts/blender/03b_refine_multiview.py   (in: 03_fitted.blend, out: 03b_refined.blend)
"""
import sys, os, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, numpy as np
import scipy.sparse as sp
from scipy.sparse.linalg import spsolve
from scipy.spatial import cKDTree
from common import *
from camfit import proj, pnp

ITERS = int(os.environ.get("MV_ITERS", "3"))
HEIGHT = 1.80
P = "WhatsApp Image 2026-12-24 at "
LIPS = [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 185, 40, 39, 37, 0, 267, 269, 270, 409,
        78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308, 191, 80, 81, 82, 13, 312, 311, 310, 415]
LEYE = [263, 249, 390, 373, 374, 380, 381, 382, 362, 466, 388, 387, 386, 385, 384, 398]
REYE = [33, 7, 163, 144, 145, 153, 154, 155, 133, 246, 161, 160, 159, 158, 157, 173]
VIEWS = {  # photo: (weight, excluded landmark sets)
    P + "23.08.59.jpeg": (1.0, []),
    P + "23.08.31.jpeg": (1.0, [LIPS]),
    P + "23.01.42 (7).jpeg": (0.8, []),
    P + "23.01.42 (1).jpeg": (0.6, [LIPS]),
    P + "23.01.43 (3).jpeg": (0.5, [LEYE, REYE]),
}

load("03_fitted.blend")
body = bpy.data.objects["Body"]; me = body.data
data = json.load(open(os.path.join(REF, "landmarks.json")))
corr_idx = np.load(os.path.join(WORK, "corr_idx.npy")); corr_w = np.load(os.path.join(WORK, "corr_w.npy"))
bodyvg = body.vertex_groups["body"].index
in_body = np.array([any(g.group == bodyvg for g in v.groups) for v in me.vertices])


def group_verts(name):
    gi = body.vertex_groups[name].index
    return np.array([v.index for v in me.vertices if any(g.group == gi for g in v.groups)])


eyesL, eyesR = group_verts("helper-l-eye"), group_verts("helper-r-eye")
eyeidx = np.concatenate([eyesL, eyesR])
co = np.array([v.co for v in me.vertices])
E = np.array([e.vertices[:] for e in me.edges])
reg = np.where(in_body & (co[:, 2] > HEIGHT - 0.40))[0]
n = len(reg); loc = -np.ones(len(co), int); loc[reg] = np.arange(n)
Er = E[(loc[E[:, 0]] >= 0) & (loc[E[:, 1]] >= 0)]
i0, i1 = loc[Er[:, 0]], loc[Er[:, 1]]
Aadj = sp.coo_matrix((np.ones(len(i0) * 2), (np.r_[i0, i1], np.r_[i1, i0])), shape=(n, n)).tocsr()
Lap = sp.eye(n) - sp.diags(1 / np.maximum(np.asarray(Aadj.sum(1)).ravel(), 1)) @ Aadj
Qm = Lap.T @ Lap
fixed = np.zeros(n); fixed[co[reg, 2] < HEIGHT - 0.36] = 1e4
others = np.setdiff1d(np.where(~in_body & (co[:, 2] > HEIGHT - 0.40))[0], eyeidx)
_, nj = cKDTree(co[reg]).query(co[others])


def lm_pos(c):
    return (c[corr_idx] * corr_w[:, :, None]).sum(1)


def vert_normals():
    me.update()
    return np.array([v.normal for v in me.vertices])


def deform(delta, wts):
    co = np.array([v.co for v in me.vertices])
    ks = np.where(wts > 0)[0]
    rows, cols, vals = [], [], []
    for r_, k in enumerate(ks):
        for j in range(3):
            if loc[corr_idx[k, j]] >= 0:
                rows.append(r_); cols.append(loc[corr_idx[k, j]]); vals.append(corr_w[k, j] * wts[k])
    C = sp.coo_matrix((vals, (rows, cols)), shape=(len(ks), n)).tocsr()
    M = (Qm + 30 * C.T @ C + sp.diags(fixed + 1e-6)).tocsc()
    rhs = 30 * (C.T @ (delta[ks] * wts[ks, None]))
    d = np.column_stack([spsolve(M, rhs[:, c]) for c in range(3)])
    new = co.copy(); new[reg] += d
    new[others] = co[others] + (new[reg[nj]] - co[reg[nj]])
    for grp, lids in ((eyesL, LEYE), (eyesR, REYE)):
        new[grp] = co[grp] + (lm_pos(new)[lids] - lm_pos(co)[lids]).mean(0)
    me.vertices.foreach_set("co", new.ravel()); me.update()


# beard thickness per landmark (metres), graded like stage 3, measured on the fused target
T = np.array(json.load(open(os.path.join(REF, "target_face.json")))["points"])
lip_y, men_y, ear_y = T[17, 1], T[152, 1], T[[234, 454], 1].mean()
beard = np.zeros(478)
for k in range(478):
    y = T[k, 1]
    if y < lip_y:
        beard[k] = max(beard[k], 0.007 * np.clip((lip_y - y) / (lip_y - men_y), 0, 1) ** 1.2)
    if y < ear_y and abs(T[k, 0] - T[[234, 454], 0].mean()) > 0.5:
        beard[k] = max(beard[k], 0.005 * np.clip((ear_y - y) / (ear_y - men_y), 0, 1))
beard[LIPS] = 0

use = np.ones(478, bool); use[468:] = False
# contour landmarks slide along the silhouette with head pose -> not anatomical, exclude
FACE_OVAL = [338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400,
             149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109, 176]
upd = use.copy(); upd[FACE_OVAL] = False
earv = set(group_verts("ears").tolist())
for k in range(478):
    if any(int(v) in earv for v in corr_idx[k]):
        upd[k] = False
L_start = None
TOTAL_CAP = 0.008
log = []
for it in range(ITERS + 1):
    co = np.array([v.co for v in me.vertices]); nv = vert_normals()
    L = lm_pos(co)
    if L_start is None:
        L_start = L.copy()
    Ln = (nv[corr_idx] * corr_w[:, :, None]).sum(1); Ln /= np.linalg.norm(Ln, axis=1)[:, None]
    Ls = L + Ln * beard[:, None]  # surface the camera actually sees
    JTJ = np.zeros((478, 3, 3)); JTr = np.zeros((478, 3)); errs = {}
    for name, (vw, excl) in VIEWS.items():
        d = data.get(name)
        if not d:
            continue
        w, h = d["size"]; x = np.array(d["landmarks"])[:, :2] * [w, h]
        m = use.copy()
        for grp in excl:
            m[grp] = False
        (Pm, Cc), prm = pnp(Ls[m], x[m], w, h)
        u = proj(Pm, Ls)
        r = x - u
        errs[name[-14:]] = float(np.linalg.norm(r[m], axis=1).mean() / d["face_px"] * 100)
        view = Cc - Ls; view /= np.linalg.norm(view, axis=1)[:, None]
        facing = (Ln * view).sum(1)
        eps = 1e-4
        J = np.zeros((478, 2, 3))
        for a in range(3):
            dX = np.zeros(3); dX[a] = eps
            J[:, :, a] = (proj(Pm, Ls + dX) - u) / eps
        sc = 1.0 / d["face_px"]  # normalise pixels by face size
        vwk = vw * np.clip((facing - 0.15) / 0.35, 0, 1) * m
        JTJ += vwk[:, None, None] * np.einsum("kia,kib->kab", J, J) * sc ** 2
        JTr += vwk[:, None] * np.einsum("kia,ki->ka", J, r) * sc ** 2
    log.append(errs)
    print(f"iter {it}: reprojection error (% of face size): " + ", ".join(f"{k}={v:.2f}" for k, v in errs.items()))
    if it == ITERS:
        break
    lam = 0.05 * np.trace(JTJ, axis1=1, axis2=2).mean() / 3
    dX = np.linalg.solve(JTJ + lam * np.eye(3)[None], JTr[:, :, None])[:, :, 0]
    conf = np.clip(np.trace(JTJ, axis1=1, axis2=2) / (np.trace(JTJ, axis1=1, axis2=2).mean() + 1e-12), 0, 1)
    dX = np.clip(dX, -0.004, 0.004) * 0.6
    # smooth the update field over neighbouring landmarks (no conflicting local pulls)
    nbr = np.argsort(np.linalg.norm(L[:, None] - L[None], axis=2), axis=1)[:, :7]
    for _ in range(2):
        dX = np.where(upd[:, None], 0.5 * dX + 0.5 * (dX[nbr] * upd[nbr][:, :, None]).sum(1) / np.maximum(upd[nbr].sum(1), 1)[:, None], 0)
    # cap cumulative change relative to the frontal fit
    tot = (L + dX) - L_start; tn = np.linalg.norm(tot, axis=1)
    dX = np.where((tn > TOTAL_CAP)[:, None], L_start + tot * (TOTAL_CAP / np.maximum(tn, 1e-9))[:, None] - L, dX)
    wts = conf * upd + 0.5 * (use & ~upd)  # excluded landmarks are held in place
    print(f"  mean |update| {np.linalg.norm(dX[use], axis=1).mean()*1000:.2f} mm")
    deform(dX, wts)

json.dump(log, open(os.path.join(WORK, "multiview_log.json"), "w"), indent=1)
save("03b_refined.blend")
