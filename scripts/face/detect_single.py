"""Detect 478 landmarks on one image (e.g. a render of the 3D head). Usage: detect_single.py img.png out.json"""
import sys, json, os
import cv2, mediapipe as mp
from mediapipe.tasks.python import vision, BaseOptions

det = vision.FaceLandmarker.create_from_options(vision.FaceLandmarkerOptions(
    base_options=BaseOptions(model_asset_path=os.path.expanduser("~/opt/face_landmarker.task")), num_faces=1))
bgr = cv2.imread(sys.argv[1])
r = det.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)))
if not r.face_landmarks:
    print("NO FACE"); sys.exit(1)
lm = r.face_landmarks[0]
json.dump([[p.x, p.y, p.z] for p in lm], open(sys.argv[2], "w"))
h, w = bgr.shape[:2]
for p in lm:
    cv2.circle(bgr, (int(p.x * w), int(p.y * h)), 2, (0, 255, 0), -1)
cv2.imwrite(sys.argv[2].replace(".json", "_vis.png"), bgr)
print("ok", len(lm))
