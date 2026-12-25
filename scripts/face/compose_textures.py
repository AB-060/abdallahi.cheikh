"""Compose the character's skin & grooming textures in body-UV space (runs locally, OpenCV).

Inputs (assets/3d/textures): face_proj_*.png / face_mask_*.png (stage 4), zone_*.png (stage 6a)
        + CC0 MakeHuman skin 'young_african_male' as the base for areas no photo covers.
Outputs:
  skin_albedo.png      photo-projected face blended into a colour-matched base skin (de-lit)
  skin_normal.png      pore / micro-detail tangent-space normal map
  skin_roughness.png   T-zone slightly glossier, beard area rougher
  beard_alpha.png      RGBA: rgb = beard colour, a = density * strand noise (fur-shell cut-offs)
  hair_alpha.png       RGBA: rgb = hair colour,  a = density * coil noise * length
"""
import os, numpy as np, cv2

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
T = os.path.join(ROOT, "assets/3d/textures")
BASE = os.path.expanduser("~/opt/mh_assets/skins/young_african_male/young_darkskinned_male_diffuse.png")
N = 4096
rd = lambda n, f=1: cv2.imread(os.path.join(T, n), f)
f32 = lambda a: a.astype(np.float32) / 255.0
rng = np.random.default_rng(7)


def lab(img):  # float bgr 0..1 -> float LAB
    return cv2.cvtColor(img.astype(np.float32), cv2.COLOR_BGR2LAB)


def bgr(l):
    return np.clip(cv2.cvtColor(l.astype(np.float32), cv2.COLOR_LAB2BGR), 0, 1)


def nblur(img, w, s):  # normalised (masked) gaussian blur
    num = cv2.GaussianBlur(img * (w[..., None] if img.ndim == 3 else w), (0, 0), s)
    den = cv2.GaussianBlur(w, (0, 0), s)
    return num / np.maximum(den[..., None] if img.ndim == 3 else den, 1e-4)


photos = {k: (f32(rd(f"face_proj_{k}.png")), f32(rd(f"face_mask_{k}.png", 0))) for k in ("front", "front2", "side")}
zb, zs, zl = f32(rd("zone_beard.png", 0)), f32(rd("zone_scalp.png", 0)), f32(rd("zone_hairlen.png", 0))
zlips, zears = f32(rd("zone_lips.png", 0)), f32(rd("zone_ears.png", 0))
zface = f32(rd("zone_face.png", 0))

# ---- skin reference colour from the frontal photo (clean skin = confident mask, outside hair/beard zones)
P0, W0 = photos["front"]
L0 = lab(P0)
skin_sel = (W0 > 0.6) & (zb < 0.05) & (zs < 0.05) & (zlips < 0.1)
Ls = L0[skin_sel]
lo, hi = np.percentile(Ls[:, 0], [35, 85])
Ls = Ls[(Ls[:, 0] > lo) & (Ls[:, 0] < hi)]
skin_mean, skin_std = Ls.mean(0), Ls.std(0)
print("photo skin LAB mean", skin_mean.round(1), "std", skin_std.round(1))

# ---- de-light + colour-match each photo
proc = {}
for k, (P, W) in photos.items():
    Lk = lab(P)
    dark = np.clip((skin_mean[0] - Lk[..., 0]) / (0.45 * skin_mean[0]), 0, 1)
    wsk = (W > 0.2).astype(np.float32) * (1 - dark) * (1 - zlips)
    shade = nblur(Lk[..., 0], wsk + 1e-6 * (W > 0.2), 60)
    ref = np.median(Lk[..., 0][wsk > 0.5]) if (wsk > 0.5).any() else skin_mean[0]
    ratio = np.clip(shade / max(ref, 1), 0.55, 1.8)
    Lk[..., 0] = Lk[..., 0] / ratio ** 0.75
    sel = (W > 0.5) & (zb < 0.05) & (zs < 0.05) & (zlips < 0.1) & (dark < 0.3)
    m_, s_ = Lk[sel].mean(0), Lk[sel].std(0) + 1e-3
    Lk = (Lk - m_) * (skin_std / s_) ** 0.5 + skin_mean  # match to the frontal skin colour
    proc[k] = (Lk, W)

wt = {"front": 1.0, "front2": 0.45, "side": 0.7}
num = np.zeros((N, N, 3), np.float32); den = np.zeros((N, N), np.float32)
for k, (Lk, W) in proc.items():
    w = W ** 2 * wt[k]
    if k != "front":
        w = w * (1 - 0.85 * np.clip(photos["front"][1] * 1.5, 0, 1))  # front wins where it sees well
    num += Lk * w[..., None]; den += w
photo_lab = num / np.maximum(den, 1e-6)[..., None]
alpha = cv2.GaussianBlur(np.clip(den * 2.0, 0, 1) * zface, (0, 0), 6)

# ---- base skin, colour-transferred to the photo skin tone
base = f32(cv2.resize(cv2.imread(BASE), (N, N), interpolation=cv2.INTER_CUBIC))
Lb = lab(base)
bsel = (Lb[..., 0] > 15)
mb, sb = Lb[bsel].mean(0), Lb[bsel].std(0) + 1e-3
Lb = (Lb - mb) * np.array([0.9, 0.8, 0.8]) * (skin_std / sb) ** 0.3 + skin_mean
# subtle darker lips on base too
Lb[..., 0] -= 8 * zlips
out_lab = photo_lab * alpha[..., None] + Lb * (1 - alpha[..., None])
# grade to a plausible albedo: the photo was brightly exposed; medium-brown skin albedo ~ L 50
ALB_L = 50.0
out_lab[..., 0] = (out_lab[..., 0] - skin_mean[0]) * 1.15 + ALB_L
out_lab[..., 1:] = (out_lab[..., 1:] - skin_mean[1:]) * 1.1 + skin_mean[1:] * 1.12
albedo = bgr(out_lab)
skin_mean = skin_mean.copy(); skin_mean[0] = ALB_L
# keep sRGB-ish albedo in a physically plausible range (no baked highlights)
cv2.imwrite(os.path.join(T, "skin_albedo.png"), (albedo * 255).astype(np.uint8))
cv2.imwrite(os.path.join(T, "skin_albedo_2k.png"), cv2.resize((albedo * 255).astype(np.uint8), (2048, 2048), interpolation=cv2.INTER_AREA))

# ---- darkness map -> beard / hair density (photo where seen, zone defaults elsewhere)
Lfin = out_lab[..., 0]
dark = np.clip((skin_mean[0] - Lfin) / (0.40 * skin_mean[0]), 0, 1)
seen = np.clip(den * 2, 0, 1)
beard_d = zb * (seen * np.clip(dark * 1.6, 0, 1) + (1 - seen) * 0.8)
core = np.clip((cv2.GaussianBlur((zb > 0.5).astype(np.float32), (0, 0), 40) - 0.55) * 4, 0, 1)
beard_d = np.maximum(beard_d, core * 0.72)  # dense full beard inside; photo darkness shapes the edges
beard_d = cv2.GaussianBlur(beard_d, (0, 0), 3) * (1 - zlips)
hair_d = zs * (seen * np.clip(dark * 1.8, 0, 1) + (1 - seen) * 0.95)
hair_d = cv2.GaussianBlur(hair_d, (0, 0), 3) * (1 - zears)


def fiber_noise(n, cell, seed):
    """Random dot field: each strand = small soft dot, value ~ strand height (cone profile)."""
    g = np.random.default_rng(seed)
    img = np.zeros((n, n), np.float32)
    cnt = int((n / cell) ** 2 * 1.6)
    xs, ys = g.integers(0, n, cnt), g.integers(0, n, cnt)
    img[ys, xs] = g.uniform(0.6, 1.0, cnt)
    k = cell * 0.55
    img = cv2.dilate(img, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (int(k) | 1, int(k) | 1)))
    return cv2.GaussianBlur(img, (0, 0), k * 0.35)


bn = fiber_noise(N, 5, 1)
cn = fiber_noise(N, 7, 2) * 0.7 + fiber_noise(N, 13, 3) * 0.5  # coils: clumped, two scales
cn = np.clip(cn / cn.max(), 0, 1)
def edge_soft(z, px):  # 0 at the zone boundary rising to 1 inside: outer shells vanish at edges
    zb_ = cv2.GaussianBlur((z > 0.5).astype(np.float32), (0, 0), px)
    return np.clip((zb_ - 0.5) * 2.2, 0, 1)
beard_a = np.clip(beard_d * (0.0 + 1.05 * bn) * edge_soft(zb, 30), 0, 1)
hair_a = np.clip(hair_d * (0.04 + 1.0 * cn) * (0.06 + 0.94 * zl) * edge_soft(zs, 70), 0, 1)
# dark hair/beard base colour in the albedo so gaps between strands read as hair, not skin
alb = albedo.copy()
hair_rgb = np.array([0.045, 0.05, 0.06], np.float32)  # BGR display-space near-black brown
beard_rgb = np.array([0.055, 0.065, 0.08], np.float32)
hb = np.clip(hair_d * 0.92 * (0.6 + 0.4 * cv2.GaussianBlur(zl, (0, 0), 4)), 0, 0.92)[..., None]
bb = np.clip(beard_d * 0.85, 0, 0.88)[..., None]
alb = alb * (1 - hb) + hair_rgb * hb
alb = alb * (1 - bb) + beard_rgb * bb
cv2.imwrite(os.path.join(T, "skin_albedo.png"), (alb * 255).astype(np.uint8))
cv2.imwrite(os.path.join(T, "skin_albedo_2k.png"), cv2.resize((alb * 255).astype(np.uint8), (2048, 2048), interpolation=cv2.INTER_AREA))
beard_col = np.zeros((N, N, 3), np.float32); beard_col[:] = (0.020, 0.026, 0.035)  # BGR near-black brown
hair_col = np.zeros((N, N, 3), np.float32); hair_col[:] = (0.016, 0.020, 0.026)
vary = cv2.GaussianBlur(rng.normal(0, 1, (N, N)).astype(np.float32), (0, 0), 2)[..., None] * 0.006
for nm, col, a in (("beard_alpha", beard_col + vary, beard_a), ("hair_alpha", hair_col + vary, hair_a)):
    rgba = np.dstack([np.clip(col, 0, 1), a])
    cv2.imwrite(os.path.join(T, nm + ".png"), (rgba * 255).astype(np.uint8))
    cv2.imwrite(os.path.join(T, nm + "_2k.png"), cv2.resize((rgba * 255).astype(np.uint8), (2048, 2048), interpolation=cv2.INTER_AREA))

# ---- skin normal (pores + fine wrinkles) and roughness
h = np.zeros((N, N), np.float32)
for s, a in ((1.2, 0.5), (2.5, 0.35), (6, 0.25), (18, 0.15)):
    h += a * cv2.GaussianBlur(rng.normal(0, 1, (N, N)).astype(np.float32), (0, 0), s)
pores = fiber_noise(N, 9, 4)
h -= 0.6 * pores
gx = cv2.Sobel(h, cv2.CV_32F, 1, 0, ksize=3); gy = cv2.Sobel(h, cv2.CV_32F, 0, 1, ksize=3)
strength = 0.9
nrm = np.dstack([np.ones_like(h), -gy * strength, -gx * strength])  # B,G,R = z, y, x
nrm /= np.linalg.norm(nrm, axis=2, keepdims=True)
cv2.imwrite(os.path.join(T, "skin_normal.png"), ((nrm * 0.5 + 0.5) * 255).astype(np.uint8))
cv2.imwrite(os.path.join(T, "skin_normal_2k.png"), cv2.resize(((nrm * 0.5 + 0.5) * 255).astype(np.uint8), (2048, 2048), interpolation=cv2.INTER_AREA))
rough = 0.52 + 0.08 * zb - 0.08 * zlips + 0.36 * zs * (1 - zb)  # scalp under hair: matte
rough = rough + 0.04 * cv2.GaussianBlur(rng.normal(0, 1, (N, N)).astype(np.float32), (0, 0), 20)
cv2.imwrite(os.path.join(T, "skin_roughness.png"), (np.clip(rough, 0, 1) * 255).astype(np.uint8))
cv2.imwrite(os.path.join(T, "skin_roughness_2k.png"), cv2.resize((np.clip(rough, 0, 1) * 255).astype(np.uint8), (2048, 2048), interpolation=cv2.INTER_AREA))
print("beard coverage px", int((beard_d > 0.3).sum()), "hair coverage px", int((hair_d > 0.3).sum()))
