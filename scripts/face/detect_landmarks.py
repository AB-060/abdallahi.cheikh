"""Run MediaPipe Face Landmarker (fully offline) on every reference photo.

Outputs (assets/3d/reference/):
  landmarks.json       per-photo 478 landmarks (normalised x,y,z), head pose, blendshapes
  crops/<name>.png     face crop with landmarks drawn, for visual review
Usage: facevenv/bin/python scripts/face/detect_landmarks.py
"""
import json, math, os, sys, glob
import numpy as np, cv2
import mediapipe as mp
from mediapipe.tasks.python import vision, BaseOptions

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
PHOTOS = os.path.join(ROOT, "photos")
OUT = os.path.join(ROOT, "assets/3d/reference")
MODEL = os.path.expanduser("~/opt/face_landmarker.task")
os.makedirs(os.path.join(OUT, "crops"), exist_ok=True)

opts = vision.FaceLandmarkerOptions(
    base_options=BaseOptions(model_asset_path=MODEL),
    output_face_blendshapes=True,
    output_facial_transformation_matrixes=True,
    num_faces=3,
)
det = vision.FaceLandmarker.create_from_options(opts)


def euler(m):
    r = np.array(m)[:3, :3]
    sy = math.hypot(r[0, 0], r[1, 0])
    pitch = math.degrees(math.atan2(r[2, 1], r[2, 2]))
    yaw = math.degrees(math.atan2(-r[2, 0], sy))
    roll = math.degrees(math.atan2(r[1, 0], r[0, 0]))
    return yaw, pitch, roll


results = {}
for path in sorted(glob.glob(os.path.join(PHOTOS, "*.jpeg"))):
    name = os.path.basename(path)
    bgr = cv2.imread(path)
    h, w = bgr.shape[:2]
    img = mp.Image(image_format=mp.ImageFormat.SRGB, data=cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB))
    r = det.detect(img)
    if not r.face_landmarks:
        # fallback: sliding windows, upscaled, for small faces in wide shots
        win = int(min(w, h) * 0.45); found = None
        for wy in range(0, h - win + 1, win // 3):
            for wx in range(0, w - win + 1, win // 3):
                sub = cv2.resize(bgr[wy:wy + win, wx:wx + win], (768, 768), interpolation=cv2.INTER_CUBIC)
                rr = det.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=cv2.cvtColor(sub, cv2.COLOR_BGR2RGB)))
                if rr.face_landmarks:
                    lm0 = rr.face_landmarks[0]
                    span = max(p.x for p in lm0) - min(p.x for p in lm0)
                    if found is None or span > found[0]:
                        found = (span, rr, wx, wy)
        if found:
            _, r, wx, wy = found
            for lmset in r.face_landmarks:
                for p in lmset:
                    p.x = (wx + p.x * win) / w; p.y = (wy + p.y * win) / h; p.z = p.z * win / w
    if not r.face_landmarks:
        results[name] = None
        print(f"{name}: no face")
        continue
    # choose the largest face (the subject)
    best, area = 0, 0
    for i, lm in enumerate(r.face_landmarks):
        xs = [p.x for p in lm]; ys = [p.y for p in lm]
        a = (max(xs) - min(xs)) * (max(ys) - min(ys))
        if a > area:
            best, area = i, a
    lm = r.face_landmarks[best]
    pts = np.array([[p.x * w, p.y * h, p.z * w] for p in lm])
    yaw, pitch, roll = euler(r.facial_transformation_matrixes[best])
    x0, y0 = pts[:, :2].min(0); x1, y1 = pts[:, :2].max(0)
    face_px = float(max(x1 - x0, y1 - y0))
    bs = {c.category_name: round(c.score, 3) for c in r.face_blendshapes[best]}
    results[name] = dict(
        size=[w, h], face_px=face_px, yaw=yaw, pitch=pitch, roll=roll,
        landmarks=[[p.x, p.y, p.z] for p in lm],
        matrix=np.array(r.facial_transformation_matrixes[best]).tolist(),
        smile=bs.get("mouthSmileLeft", 0) + bs.get("mouthSmileRight", 0),
        jawOpen=bs.get("jawOpen", 0),
    )
    pad = face_px * 0.35
    cx0, cy0 = int(max(0, x0 - pad)), int(max(0, y0 - pad))
    cx1, cy1 = int(min(w, x1 + pad)), int(min(h, y1 + pad))
    vis = bgr.copy()
    for x, y, _ in pts:
        cv2.circle(vis, (int(x), int(y)), 1, (0, 255, 0), -1)
    crop = vis[cy0:cy1, cx0:cx1]
    s = 512 / max(crop.shape[:2])
    crop = cv2.resize(crop, None, fx=s, fy=s)
    cv2.imwrite(os.path.join(OUT, "crops", name.replace(".jpeg", ".png")), crop)
    print(f"{name}: face {face_px:.0f}px yaw {yaw:+.1f} pitch {pitch:+.1f} roll {roll:+.1f} "
          f"smile {results[name]['smile']:.2f} jaw {results[name]['jawOpen']:.2f}")

json.dump(results, open(os.path.join(OUT, "landmarks.json"), "w"))
