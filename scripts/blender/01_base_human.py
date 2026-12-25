"""Stage 1: MPFB2 base human with macro settings derived from the reference analysis.
Run: blender -b --python scripts/blender/01_base_human.py
"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from common import *

clear_scene()
bpy.ops.preferences.addon_enable(module="bl_ext.user_default.mpfb")
S = mpfb()
HS, TS = S["humanservice"], S["targetservice"]

macros = {
    "gender": 1.0,        # male
    "age": 0.5,           # MakeHuman 0.5 = 25 years
    "muscle": 0.62,       # lean, athletic
    "weight": 0.38,       # slim (photo 9)
    "proportions": 0.75,  # idealised (long limbs)
    "height": 0.68,       # ~1.80 m
    "cupsize": 0.5, "firmness": 0.5,
    "race": {"african": 0.45, "caucasian": 0.52, "asian": 0.03},
}
human = HS.create_human(mask_helpers=True, detailed_helpers=True, extra_vertex_groups=True,
                        feet_on_ground=True, scale=0.1, macro_detail_dict=macros)
human.name = "Body"

# Head / face targets guided by the analysis (oval-oblong face, long nose, full lips, low brows)
T = {
    "head-oval": 0.45,
    "head-scale-vert-incr": 0.15,
    "nose-scale-vert-incr": 0.25,      # long nose
    "nose-greek-incr": 0.0,
    "nose-flaring-incr": 0.15,
    "mouth-lowerlip-volume-incr": 0.35,
    "mouth-upperlip-volume-incr": 0.2,
    "eyebrows-trans-down": 0.25,
    "chin-height-incr": 0.2,
    "neck-scale-vert-incr": 0.25,      # long neck
}
for name, v in T.items():
    try:
        TS.load_target(human, TS.target_full_path(name), weight=v, name=name)
    except Exception as e:
        print("target fail", name, e)

h = max(v.co.z for v in human.data.vertices if True)
print("HEIGHT (incl helpers) m:", h)
save("01_base.blend")
