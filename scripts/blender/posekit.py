"""Small FK/IK toolkit for posing the MPFB game_engine rig by world-space directions."""
import bpy, math
from mathutils import Vector, Quaternion, Matrix


def reset(rig):
    for pb in rig.pose.bones:
        pb.rotation_mode = "QUATERNION"
        pb.rotation_quaternion = (1, 0, 0, 0); pb.location = (0, 0, 0); pb.scale = (1, 1, 1)
    bpy.context.view_layer.update()


def inherited(pb):
    """Armature-space matrix the bone would have with no local rotation (follows posed parent)."""
    b = pb.bone
    if pb.parent is None:
        return b.matrix_local.copy()
    return pb.parent.matrix @ pb.parent.bone.matrix_local.inverted() @ b.matrix_local


def set_dir(rig, name, direction, twist_deg=0.0):
    pb = rig.pose.bones[name]
    M = inherited(pb)
    y = M.col[1].xyz.normalized()
    d = Vector(direction).normalized()
    q = y.rotation_difference(d)
    if twist_deg:
        q = Quaternion(d, math.radians(twist_deg)) @ q
    R = q.to_matrix() @ M.to_3x3()
    pb.matrix = Matrix.Translation(M.translation) @ R.to_4x4()
    bpy.context.view_layer.update()


def rot_local(rig, name, axis, deg):
    """Rotate a bone about one of its own rest axes (e.g. finger curl about X)."""
    pb = rig.pose.bones[name]
    q = Quaternion(Vector(axis), math.radians(deg))
    pb.rotation_quaternion = pb.rotation_quaternion @ q
    bpy.context.view_layer.update()


def head_pos(rig, name):
    return rig.pose.bones[name].head.copy()


def length(rig, name):
    return rig.data.bones[name].length


def two_bone(rig, upper, lower, target, pole):
    """Analytic 2-bone IK: aim upper/lower so lower's tail reaches target; elbow toward pole dir."""
    S = head_pos(rig, upper)
    a, b = length(rig, upper), length(rig, lower)
    T = Vector(target); d = T - S; dist = min(d.length, (a + b) * 0.999); dn = d.normalized()
    cosA = (a * a + dist * dist - b * b) / (2 * a * dist)
    A = math.acos(max(-1, min(1, cosA)))
    p = Vector(pole); p = (p - dn * p.dot(dn)).normalized()
    E = S + (dn * math.cos(A) + p * math.sin(A)) * a
    set_dir(rig, upper, E - S)
    set_dir(rig, lower, (S + dn * dist) - head_pos(rig, lower))
    return E


def curl(rig, finger, side, degs, axis=(1, 0, 0)):
    for i, dg in enumerate(degs, 1):
        rot_local(rig, f"{finger}_0{i}_{side}", axis, dg)


def key_all(rig, frame):
    for pb in rig.pose.bones:
        pb.keyframe_insert("rotation_quaternion", frame=frame, group=pb.name)
        if pb.name in ("Root", "pelvis"):
            pb.keyframe_insert("location", frame=frame, group=pb.name)
