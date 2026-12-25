"""Recolour the CC0 suit to an all-black monochrome outfit and make fabric/leather detail maps.
Outputs (assets/3d/textures): suit_albedo.png, fabric_normal.png (tileable twill), shoes_albedo.png"""
import os, numpy as np, cv2

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
T = os.path.join(ROOT, "assets/3d/textures")
A = os.path.expanduser("~/opt/mh_assets/clothes")
s = cv2.imread(f"{A}/male_elegantsuit01/male_elegantsuit01_diffuse.png").astype(np.float32) / 255
hsv = cv2.cvtColor(s, cv2.COLOR_BGR2HSV)
L = hsv[..., 2]; sat = hsv[..., 1]
shirt = ((L > 0.5) & (sat < 0.25)).astype(np.float32)
tie = ((sat > 0.25) & (hsv[..., 0] > 180) & (hsv[..., 0] < 280)).astype(np.float32)
tie = np.maximum(tie, cv2.dilate(tie, np.ones((5, 5))) * (L > 0.25))
tie = cv2.morphologyEx(tie, cv2.MORPH_CLOSE, np.ones((25, 25), np.uint8))  # fill the light stripes
shirt = shirt * (1 - tie)
shirt = cv2.GaussianBlur(shirt, (0, 0), 1.5); tie = cv2.GaussianBlur(np.clip(tie, 0, 1), (0, 0), 1.5)
suit = np.clip(1 - shirt - tie, 0, 1)
ms = np.median(L[suit > 0.9])
detail = L - cv2.GaussianBlur(L, (0, 0), 25)          # keep seams/folds/stitch detail
v_suit = np.clip(0.018 + 0.6 * (L - ms) * 0.25 + 0.25 * detail, 0.008, 0.09)
v_shirt = np.clip(0.030 + 0.12 * detail + 0.02 * (L - 0.85), 0.015, 0.05)  # charcoal
v_tie = np.clip(0.016 + 0.04 * detail, 0.008, 0.03)
v = suit * v_suit + shirt * v_shirt + tie * v_tie
out = np.dstack([v * 0.98, v * 0.99, v])               # neutral, a hair cool
cv2.imwrite(os.path.join(T, "suit_albedo.png"), (np.clip(out, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8))
cv2.imwrite(os.path.join(T, "suit_region.png"), (np.dstack([suit, shirt, tie]) * 255).astype(np.uint8))

# tileable 2/2 twill height -> normal (512px tile, ~1 cm per tile when UV-scaled)
n = 512; yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)
period = 8
tw = np.sin(2 * np.pi * (xx + yy) / period) * 0.5 + 0.5
weft = np.sin(2 * np.pi * yy / (period / 2)) * 0.25
rng = np.random.default_rng(3)
big = np.tile(rng.normal(0, 1, (n, n)).astype(np.float32), (3, 3))
noise = cv2.GaussianBlur(big, (0, 0), 1.2)[n:2 * n, n:2 * n] * 0.25  # wrap-safe tileable blur
h = tw + weft + noise
gx = np.roll(h, -1, 1) - np.roll(h, 1, 1); gy = np.roll(h, -1, 0) - np.roll(h, 1, 0)
nr = np.dstack([np.ones_like(h), -gy * 0.6, -gx * 0.6]); nr /= np.linalg.norm(nr, axis=2, keepdims=True)
cv2.imwrite(os.path.join(T, "fabric_normal.png"), ((nr * 0.5 + 0.5) * 255).astype(np.uint8))

sh = cv2.imread(f"{A}/shoes04/shoes04_diffuse.png").astype(np.float32) / 255
g = cv2.cvtColor(sh, cv2.COLOR_BGR2GRAY)
g = np.clip(0.02 + (g - np.median(g)) * 0.35 + 0.01, 0.005, 0.12)
cv2.imwrite(os.path.join(T, "shoes_albedo.png"), (np.dstack([g, g, g]) ** (1 / 2.2) * 255).astype(np.uint8))
print("suit px:", int((suit > .5).sum()), "shirt px:", int((shirt > .5).sum()), "tie px:", int((tie > .5).sum()))
