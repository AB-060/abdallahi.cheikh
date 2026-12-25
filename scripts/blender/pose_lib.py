"""Signature pose ("standing, smoking") as a parametric function, shared by the static pose and
the animations. Character faces -Y; his right side is -X. Units: metres / degrees."""
import math
from mathutils import Vector
from posekit import reset, set_dir, two_bone, curl, rot_local, head_pos

BASE = dict(
    breath=0.0,            # -1..1 chest expansion
    head_yaw=-6.0, head_pitch=-4.0, head_roll=-4.0,
    wrist_r=(-0.215, -0.215, 1.255),      # cigarette hand at lower-chest height, in front
    hand_r_dir=(0.6452, -0.1697, 0.7449), hand_r_twist=-15.45,  # ember up/forward/out (solved)
    wrist_l=(0.215, -0.03, 0.905), hand_l_dir=(0.03, -0.12, -1.0), hand_l_twist=0.0,
    idx_r=(8, 14, 10), mid_r=(10, 16, 10), ring_r=(38, 48, 30), pinky_r=(48, 52, 35), thumb_r=(6, 12, 8),
    curl_l=(22, 32, 22),
    pelvis_roll=2.0,
)


def apply(rig, p=None):
    q = dict(BASE); q.update(p or {})
    reset(rig)
    b = q["breath"]
    # pelvis / spine: weight on the right leg, gentle S-curve, chest lifts on inhale
    set_dir(rig, "pelvis", (math.sin(math.radians(q["pelvis_roll"])), 0.37, 1.0))
    set_dir(rig, "spine_01", (0.0, -0.10, 1.0))
    set_dir(rig, "spine_02", (-0.01, -0.02 - 0.012 * b, 1.0))
    set_dir(rig, "spine_03", (-0.015, 0.14 - 0.03 * b, 1.0))
    set_dir(rig, "neck_01", (0.0, -0.30, 1.0))
    yaw, pit, rol = (math.radians(q[k]) for k in ("head_yaw", "head_pitch", "head_roll"))
    set_dir(rig, "head", (math.sin(rol), -math.sin(pit) + 0.05, 1.0), twist_deg=q["head_yaw"])
    for side, s in (("l", 1), ("r", -1)):
        set_dir(rig, f"clavicle_{side}", (s * 1.0, 0.03, -0.12 + 0.03 * b))
    # legs: right leg straight under the hip (weight), left relaxed, knee soft, toe out
    set_dir(rig, "thigh_r", (0.02, 0.0, -1.0)); set_dir(rig, "calf_r", (0.005, 0.03, -1.0))
    set_dir(rig, "foot_r", (-0.06, -0.9, -0.45)); set_dir(rig, "ball_r", (-0.05, -1.0, 0.08))
    set_dir(rig, "thigh_l", (0.04, -0.09, -1.0)); set_dir(rig, "calf_l", (0.035, 0.08, -1.0))
    set_dir(rig, "foot_l", (0.28, -0.88, -0.42)); set_dir(rig, "ball_l", (0.25, -1.0, 0.06))
    # right arm: cigarette hand raised, elbow down/back
    two_bone(rig, "upperarm_r", "lowerarm_r", q["wrist_r"], pole=(-0.35, 0.45, -1.0))
    set_dir(rig, "hand_r", q["hand_r_dir"], twist_deg=q["hand_r_twist"])
    curl(rig, "index", "r", q["idx_r"]); curl(rig, "middle", "r", q["mid_r"])
    curl(rig, "ring", "r", q["ring_r"]); curl(rig, "pinky", "r", q["pinky_r"]); curl(rig, "thumb", "r", q["thumb_r"])
    # left arm relaxed along the body
    two_bone(rig, "upperarm_l", "lowerarm_l", q["wrist_l"], pole=(0.25, 1.0, -0.2))
    set_dir(rig, "hand_l", q["hand_l_dir"], twist_deg=q["hand_l_twist"])
    for f in ("index", "middle", "ring", "pinky"):
        curl(rig, f, "l", q["curl_l"])
    curl(rig, "thumb", "l", (8, 14, 10))
    return q
