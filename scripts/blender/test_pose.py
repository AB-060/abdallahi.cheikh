"""Apply the signature pose to 06_dressed and save a test file (iteration helper)."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from common import *
import pose_lib
load("06_dressed.blend")
rig = bpy.data.objects["Armature"]
pose_lib.apply(rig)
for n in ("hand_r", "index_02_r", "middle_02_r", "head"):
    print("POS", n, tuple(round(x, 3) for x in rig.pose.bones[n].head))
save("test_pose.blend")
