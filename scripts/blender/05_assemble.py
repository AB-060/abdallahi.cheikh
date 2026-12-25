"""Stage 5: rig + face parts + outfit via MPFB2 (CC0 MakeHuman assets).
Rig: MPFB "game_engine" (53 bones incl. 3-segment fingers; Unreal/Unity style naming).
Assets: high-poly eyes, eyebrow012, eyelashes01, teeth_base, tongue01, male_elegantsuit01.
Run: blender -b --python scripts/blender/05_assemble.py   (in 03b_refined.blend -> 05_assembled.blend)
"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from common import *

A = os.path.expanduser("~/opt/mh_assets")
load("03b_refined.blend")
bpy.ops.preferences.addon_enable(module="bl_ext.user_default.mpfb")
S = mpfb()
HS = S["humanservice"]
body = bpy.data.objects["Body"]

rig = HS.add_builtin_rig(body, "game_engine", import_weights=True)
rig.name = rig.data.name = "Armature"
print("rig bones:", len(rig.data.bones))

ASSETS = [
    ("eyes/high-poly/high-poly.mhclo", "Eyes"),
    ("eyebrows/eyebrow012/eyebrow012.mhclo", "Eyebrows"),
    ("eyelashes/eyelashes01/eyelashes01.mhclo", "Eyelashes"),
    ("teeth/teeth_base/teeth_base.mhclo", "Teeth"),
    ("tongue/tongue01/tongue01.mhclo", "Tongue"),
    ("clothes/male_elegantsuit01/male_elegantsuit01.mhclo", "Clothes"),
]
for rel, kind in ASSETS:
    obj = HS.add_mhclo_asset(os.path.join(A, rel), body, asset_type=kind, subdiv_levels=0, material_type="MAKESKIN")
    obj.name = kind if kind != "Clothes" else "Suit"
    print("added", rel, "->", obj.name, len(obj.data.vertices), "verts", [m.type for m in obj.modifiers])
print("body modifiers:", [(m.name, m.type, getattr(m, "vertex_group", "")) for m in body.modifiers])
save("05_assembled.blend")
