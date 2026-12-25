"""Shared helpers for the character pipeline (imported by the numbered stage scripts)."""
import os, sys, bpy

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
WORK = os.path.join(ROOT, "assets/3d/source/work")
TEX = os.path.join(ROOT, "assets/3d/textures")
REF = os.path.join(ROOT, "assets/3d/reference")
RENDERS = os.path.join(ROOT, "assets/3d/renders")
for d in (WORK, TEX, RENDERS):
    os.makedirs(d, exist_ok=True)


def mpfb():
    """Import MPFB service modules (installed as Blender extension)."""
    import importlib
    base = "bl_ext.user_default.mpfb"
    m = {}
    for n in ("humanservice", "targetservice", "objectservice", "rigservice", "materialservice"):
        mod = importlib.import_module(f"{base}.services.{n}")
        m[n] = getattr(mod, "".join(p.capitalize() for p in n.replace("service", "_service").split("_")))
    return m


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def save(name):
    p = os.path.join(WORK, name)
    bpy.ops.wm.save_as_mainfile(filepath=p, compress=True)
    print("saved", p)
    return p


def load(name):
    bpy.ops.wm.open_mainfile(filepath=os.path.join(WORK, name))
