"""Stage 3c: close the slight lip gap (relaxed closed mouth, as in the neutral photos).
Upper/lower inner-lip landmark pairs are moved toward their midpoints; the rest of the face
follows through the same Laplacian-energy solve as stages 3/3b. In/out: 03b_refined.blend
"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, numpy as np
import scipy.sparse as sp
from scipy.sparse.linalg import spsolve
from common import *

load("03b_refined.blend")
body = bpy.data.objects["Body"]; me = body.data
ci = np.load(os.path.join(WORK, "corr_idx.npy")); cw = np.load(os.path.join(WORK, "corr_w.npy"))
co = np.array([v.co for v in me.vertices])
bodyvg = body.vertex_groups["body"].index
in_body = np.array([any(g.group == bodyvg for g in v.groups) for v in me.vertices])
lm = lambda c: (c[ci] * cw[:, :, None]).sum(1)
L = lm(co)
PAIRS = [(13, 14), (82, 87), (81, 178), (80, 88), (191, 95), (312, 317), (311, 402), (310, 318), (415, 324)]
gaps = [L[a, 2] - L[b, 2] for a, b in PAIRS]
print("lip gaps (mm):", np.round(np.array(gaps) * 1000, 2))
delta = np.zeros((478, 3)); w = np.zeros(478)
for a, b in PAIRS:
    mid = (L[a] + L[b]) / 2
    delta[a] = (mid - L[a]) * 0.9 + np.array([0, 0, 0.0002]); delta[b] = (mid - L[b]) * 0.9 - np.array([0, 0, 0.0002])
    w[a] = w[b] = 1
# hold the outer lip contour and the rest of the face where they are
for k in [61, 291, 0, 17, 37, 267, 84, 314, 1, 2, 152, 33, 263]:
    w[k] = 1
reg = np.where(in_body & (co[:, 2] > 1.50) & (np.abs(co[:, 0]) < 0.08) & (co[:, 1] < L[1, 1] + 0.06))[0]
n = len(reg); loc = -np.ones(len(co), int); loc[reg] = np.arange(n)
E = np.array([e.vertices[:] for e in me.edges]); Er = E[(loc[E[:, 0]] >= 0) & (loc[E[:, 1]] >= 0)]
i0, i1 = loc[Er[:, 0]], loc[Er[:, 1]]
A = sp.coo_matrix((np.ones(len(i0) * 2), (np.r_[i0, i1], np.r_[i1, i0])), shape=(n, n)).tocsr()
Lap = sp.eye(n) - sp.diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
rows, cols, vals = [], [], []
ks = np.where(w > 0)[0]
for r_, k in enumerate(ks):
    for j in range(3):
        if loc[ci[k, j]] >= 0:
            rows.append(r_); cols.append(loc[ci[k, j]]); vals.append(cw[k, j])
C = sp.coo_matrix((vals, (rows, cols)), shape=(len(ks), n)).tocsr()
# boundary of region fixed
deg_full = np.bincount(E.ravel(), minlength=len(co)); deg_reg = np.asarray(A.sum(1)).ravel()
fixed = np.where(deg_reg < deg_full[reg], 1e4, 0)
M = (Lap.T @ Lap + 50 * C.T @ C + sp.diags(fixed + 1e-6)).tocsc()
rhs = 50 * (C.T @ delta[ks])
d = np.column_stack([spsolve(M, rhs[:, c]) for c in range(3)])
new = co.copy(); new[reg] += d
# helpers near the mouth (teeth/tongue proxies) are untouched; MPFB refits real assets later
me.vertices.foreach_set("co", new.ravel()); me.update()
L2 = lm(new)
print("after (mm):", np.round(np.array([L2[a, 2] - L2[b, 2] for a, b in PAIRS]) * 1000, 2))
save("03b_refined.blend")
