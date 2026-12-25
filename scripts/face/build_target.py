"""Fuse landmarks from several reference photos into one frontalised 3D target face.

Each photo's 478 landmarks (pixel x, y and MediaPipe relative depth z) are aligned to the
best frontal photo with a 3D similarity Procrustes, then a weighted average is taken.
Expression-affected regions (mouth when smiling, eyes when looking down/sunglasses) get
zero weight from those photos. The result is rotated to a symmetric frontal frame and
partially symmetrised.

Output: assets/3d/reference/target_face.json  (478 x 3, units = interocular distance = 1,
        +x = subject's left, +y = up, +z = towards camera) and metrics printed to stdout.
"""
import json, os
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
REF = os.path.join(ROOT, "assets/3d/reference")
data = json.load(open(os.path.join(REF, "landmarks.json")))

P = "WhatsApp Image 2026-12-24 at "
# weight per photo, and regions to exclude
SOURCES = {
    P + "23.08.59.jpeg": (3.0, set()),            # neutral, near frontal, even light
    P + "23.01.42 (7).jpeg": (2.0, set()),        # neutral, yaw -13
    P + "23.01.43 (3).jpeg": (1.2, {"eyes"}),     # looking down
    P + "23.01.42 (1).jpeg": (1.0, {"mouth"}),    # hand/cigarette over mouth
    P + "23.08.31.jpeg": (0.8, {"mouth"}),        # 3/4, strong depth cue, slight smile
    P + "23.01.42 (6).jpeg": (0.6, set()),
    P + "23.01.42 (9).jpeg": (0.5, {"eyes", "mouth"}),  # sunglasses + smile
}

# MediaPipe mesh index groups
LIPS = {61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 185, 40, 39, 37, 0, 267, 269, 270, 409,
        78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308, 191, 80, 81, 82, 13, 312, 311, 310, 415}
LEYE = {263, 249, 390, 373, 374, 380, 381, 382, 362, 466, 388, 387, 386, 385, 384, 398}
REYE = {33, 7, 163, 144, 145, 153, 154, 155, 133, 246, 161, 160, 159, 158, 157, 173}
EYES = LEYE | REYE | set(range(468, 478))


def pts_of(name):
    d = data[name]
    w, h = d["size"]
    a = np.array(d["landmarks"], float)
    return np.stack([a[:, 0] * w, -a[:, 1] * h, -a[:, 2] * w], 1)  # y up, z towards camera


def procrustes(src, dst, wts):
    wts = wts / wts.sum()
    ms, md = (src * wts[:, None]).sum(0), (dst * wts[:, None]).sum(0)
    s0, d0 = src - ms, dst - md
    H = (s0 * wts[:, None]).T @ d0
    U, S, Vt = np.linalg.svd(H)
    D = np.diag([1, 1, np.sign(np.linalg.det(Vt.T @ U.T))])
    R = Vt.T @ D @ U.T
    sc = (S * np.diag(D)).sum() / (wts * (s0 ** 2).sum(1)).sum()
    return lambda x: sc * (x - ms) @ R.T + md


ref = pts_of(P + "23.08.59.jpeg")
stable = np.ones(478); stable[list(LIPS)] = 0.2  # align on rigid-ish structure
acc = np.zeros((478, 3)); wsum = np.zeros(478)
for name, (w, excl) in SOURCES.items():
    if not data.get(name):
        continue
    x = pts_of(name)
    for _ in range(2):
        f = procrustes(x, ref if not wsum.any() else acc / np.maximum(wsum, 1e-9)[:, None], stable)
    y = f(x)
    pw = np.full(478, w)
    if "mouth" in excl:
        pw[list(LIPS)] = 0; pw[[0, 13, 14, 17, 37, 267, 164, 2]] = 0
    if "eyes" in excl:
        pw[list(EYES)] = 0
    acc += y * pw[:, None]; wsum += pw
avg = acc / wsum[:, None]

# --- frontalise: find mirror pairs by reflecting through the best-fit midsagittal plane
mid = [10, 151, 9, 8, 168, 6, 197, 195, 5, 4, 1, 19, 94, 2, 164, 0, 11, 12, 13, 14, 15, 16, 17, 18, 200, 199, 175, 152]
c = avg.mean(0)
_, _, Vt = np.linalg.svd(avg[mid] - avg[mid].mean(0))
n = Vt[2]  # normal of plane fitted through midline points
up = avg[10] - avg[152]; up -= n * (up @ n); up /= np.linalg.norm(up)
fwd = np.cross(n, up)
if fwd @ (avg[1] - c) < 0:
    fwd = -fwd; n = -n
R = np.stack([n, up, fwd])  # rows: x (subject left/right), y up, z forward
F = (avg - avg[mid].mean(0)) @ R.T
mir = F * np.array([-1, 1, 1])
pairs = np.array([np.argmin(((mir[i] - F) ** 2).sum(1)) for i in range(478)])
sym = 0.5 * (F + mir[pairs])
target = 0.65 * sym + 0.35 * F  # keep a little natural asymmetry

iod = np.linalg.norm(target[468] - target[473])  # iris centres
target /= iod
json.dump({"points": target.tolist(), "pairs": pairs.tolist()}, open(os.path.join(REF, "target_face.json"), "w"))


def d(a, b):
    return np.linalg.norm(target[a] - target[b])


face_w = d(234, 454)
print("Units: inter-pupillary distance = 1.00")
print(f"face width (zygion approx 234-454):   {face_w:.2f}")
print(f"face height (trichion 10 - menton 152): {d(10, 152):.2f}  -> H/W {d(10,152)/face_w:.2f}")
print(f"jaw width (gonion approx 172-397):     {d(172, 397):.2f}  -> jaw/face {d(172,397)/face_w:.2f}")
print(f"nose width (alar 129-358):              {d(129, 358):.2f}")
print(f"nose length (nasion 168 - subnasale 2): {d(168, 2):.2f}")
print(f"nose projection (tip z - alar z):       {target[1,2]-0.5*(target[129,2]+target[358,2]):.2f}")
print(f"mouth width (61-291):                   {d(61, 291):.2f}")
print(f"upper lip height (0-13):                {d(0, 13):.2f}, lower lip (14-17): {d(14, 17):.2f}")
print(f"eye width R (33-133) {d(33,133):.2f}  L (362-263) {d(362,263):.2f}")
print(f"eye opening R (159-145) {d(159,145):.2f}  L (386-374) {d(386,374):.2f}")
print(f"inner canthal (133-362):                {d(133, 362):.2f}")
print(f"brow-to-eye (105-159):                  {d(105, 159):.2f}")
print(f"lower face (subnasale 2 - menton 152):  {d(2, 152):.2f}  mid face (nasion 168 - 2): {d(168,2):.2f}")
print(f"chin height (17-152):                   {d(17, 152):.2f}")
