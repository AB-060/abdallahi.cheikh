"""Recolour the CC0 brown eye texture's iris to a very dark brown (photos: near-black irises)."""
import os, cv2, numpy as np
src = os.path.expanduser("~/opt/mh_assets/eyes/materials/brown_eye.png")
dst = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "assets/3d/textures/eye_darkbrown.png")
a = cv2.imread(src, -1); bgr = a[:, :, :3].astype(np.float32) / 255
hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)
iris = np.clip((hsv[..., 1] - 0.35) / 0.2, 0, 1)
iris = cv2.GaussianBlur(iris, (0, 0), 1.5)[..., None]
lum = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)[..., None]
dark = np.concatenate([lum * 0.22, lum * 0.32, lum * 0.45], 2) * 1.1   # BGR warm dark brown, keeps fibre detail
out = bgr * 0.82 * (1 - iris) + dark * iris   # sclera slightly dimmed (photos: no bright whites)
a[:, :, :3] = np.clip(out * 255, 0, 255).astype(np.uint8)
cv2.imwrite(dst, a); print("wrote", dst)
