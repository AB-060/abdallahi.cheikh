"""Cigarette placement in the right hand, shared by stage 7 and the gesture solver.

Realistic grip: the cigarette passes through the gap between the index and middle proximal
phalanges, roughly along the palm normal -- filter end on the palm side (~2 cm), ember out of
the back of the hand, tilted slightly toward the fingertips.
"""
from mathutils import Vector

L_TOTAL, L_FILTER, R = 0.074, 0.024, 0.0039
FILTER_OUT = 0.020        # filter end protrudes this far on the palm side of the grip


def cig_frame(rig):
    """World-space (filter_end, unit_dir_to_ember) for the current pose of `rig`."""
    pb = rig.pose.bones
    P = lambda n: rig.matrix_world @ pb[n].head
    Pt = lambda n: rig.matrix_world @ pb[n].tail
    grip = (P("index_01_r") + Pt("index_01_r") + P("middle_01_r") + Pt("middle_01_r")) * 0.25 \
        + (Pt("index_01_r") - P("index_01_r")) * 0.15
    fdir = ((Pt("index_01_r") - P("index_01_r")) + (Pt("middle_01_r") - P("middle_01_r"))).normalized()
    across = (P("index_01_r") - P("pinky_01_r")).normalized()
    palm_n = fdir.cross(across).normalized()
    # which side is the palm? curled fingers bend toward it (ring finger is always curled)
    base = P("ring_01_r"); d1 = (Pt("ring_01_r") - base).normalized()
    off = Pt("ring_03_r") - base; off = off - d1 * off.dot(d1)
    if off.dot(palm_n) > 0:
        palm_n = -palm_n                      # palm_n now points out of the back of the hand
    cig_dir = (palm_n + fdir * 0.08).normalized()
    return grip - cig_dir * FILTER_OUT, cig_dir
