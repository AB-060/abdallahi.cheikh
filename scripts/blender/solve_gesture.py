"""Numerical solve of the signature pose hand orientation and the hand-to-lips pose of the
SmokeGesture (filter end between the lips, wrist in front of/below the mouth). Prints values that
are pasted into pose_lib.BASE and 07_pose_props_anim.MOUTH_*. Run: blender -b --python solve_gesture.py"""
import bpy, sys, os, math, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import ROOT
from mathutils import Vector, Matrix
import pose_lib, cigkit
from scipy.optimize import minimize
bpy.ops.wm.open_mainfile(filepath=os.path.join(ROOT, "assets/3d/source/work/06_dressed.blend"))
rig=bpy.data.objects["Armature"]; body=bpy.data.objects["Body"]; vl=bpy.context.view_layer
if rig.animation_data: rig.animation_data.action=None
for md in body.modifiers:
    if md.type in ("MASK","SUBSURF"): md.show_viewport=False
B=pose_lib.BASE
MOUTHP=dict(head_pitch=B["head_pitch"]+4, head_yaw=B["head_yaw"]+3, idx_r=(4,8,6), mid_r=(6,10,6))
pose_lib.apply(rig,MOUTHP); vl.update(); dg=bpy.context.evaluated_depsgraph_get(); me=body.evaluated_get(dg).data
gi=body.vertex_groups["lips"].index
idx=[v.index for v in body.data.vertices if any(g.group==gi and g.weight>0.5 for g in v.groups)]
Pl=np.array([(body.matrix_world@me.vertices[i].co)[:] for i in idx]); front=Pl[Pl[:,1]<np.percentile(Pl[:,1],15)]
mouth=Vector(front.mean(0)); target=mouth+Vector((-0.010,0.004,0.0))
for o in bpy.data.objects:
    if o.type=="MESH": o.hide_viewport=True
vl.update()
def sph(az,el): return Vector((math.cos(el)*math.cos(az),math.cos(el)*math.sin(az),math.sin(el)))
def tosph(d): d=Vector(d).normalized(); return math.atan2(d.y,d.x), math.asin(d.z)
hand=rig.pose.bones["hand_r"]
# ---- 1. static pose: wrist fixed, choose hand dir/twist so the ember points up/forward/out
want_s=Vector((-0.30,-0.45,0.84)).normalized()
az0,el0=tosph(B["hand_r_dir"])
def cs(x,v=False):
    pose_lib.apply(rig,dict(hand_r_dir=tuple(sph(x[0],x[1])),hand_r_twist=x[2])); vl.update()
    f,d=cigkit.cig_frame(rig)
    reg=0.3*(1-sph(x[0],x[1]).dot(sph(az0,el0)))
    if v: print("STATIC dir",[round(c,3) for c in d],"dot",round(d.dot(want_s),3),"filter",[round(c,3) for c in f])
    return (1-d.dot(want_s))+reg
best=None
for tw in (-150,-90,-35,30,90,150):
    r=minimize(cs,np.array([az0,el0,tw]),method="Nelder-Mead",options=dict(maxiter=300))
    if best is None or r.fun<best.fun: best=r
cs(best.x,True); sd=sph(best.x[0],best.x[1])
print("STATIC_SOL hand_r_dir",[round(c,4) for c in sd],"twist",round(float(best.x[2]),2))
static=dict(hand_r_dir=tuple(sd),hand_r_twist=float(best.x[2]))
# cigarette rigid in hand space (built at the static pose)
pose_lib.apply(rig,static); vl.update()
f,d=cigkit.cig_frame(rig); Hm=(rig.matrix_world@hand.matrix).inverted()
fl=Hm@f; tl=Hm@(f+d*cigkit.L_TOTAL)
# ---- 2. mouth pose
want_m=Vector((-0.45,-0.88,-0.05)).normalized()
def cm(x,v=False):
    p=dict(MOUTHP,wrist_r=(x[0],x[1],x[2]),hand_r_dir=tuple(sph(x[3],x[4])),hand_r_twist=x[5])
    pose_lib.apply(rig,p); vl.update()
    M=rig.matrix_world@hand.matrix; ff=M@fl; tt=M@tl; dd=(tt-ff).normalized()
    w=rig.matrix_world@hand.head
    e=(ff-target).length
    pen=3000*max(0.0,w.y-(mouth.y-0.02))**2+3000*max(0.0,w.x-(mouth.x-0.01))**2+3000*max(0.0,0.09-(w-mouth).length)**2+3000*max(0.0,w.z-(mouth.z-0.02))**2
    if v: print("MOUTH filter err mm",round(e*1000,2),"dot",round(dd.dot(want_m),3),"wrist",[round(c,3) for c in w],"tip",[round(c,3) for c in tt],"pen",round(pen,5))
    return 4000*e*e+1.0*(1-dd.dot(want_m))+pen
best=None
for az in (-2.2,-1.2,0.0,1.2):
  for el in (0.3,1.0):
    for tw in (-90,0,90):
      r=minimize(cm,np.array([-0.07,-0.25,1.52,az,el,tw]),method="Nelder-Mead",options=dict(maxiter=400))
      if best is None or r.fun<best.fun: best=r
x=best.x; cm(x,True)
print("MOUTH_SOL wrist",[round(float(c),4) for c in x[:3]],"dir",[round(c,4) for c in sph(x[3],x[4])],"twist",round(float(x[5]),2))
