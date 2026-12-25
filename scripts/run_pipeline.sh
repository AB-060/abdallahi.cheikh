#!/usr/bin/env bash
# Rebuild the 3D character end to end (or from a given stage).
#   scripts/run_pipeline.sh            # everything
#   scripts/run_pipeline.sh 04         # from stage 04 onward
# Requires: ~/opt/blender-4.5.18-linux-x64 (+scipy in its python), ~/opt/facevenv (mediapipe, opencv),
#           ~/opt/face_landmarker.task, ~/opt/mh_assets (MakeHuman CC0 system assets), MPFB2 extension.
set -euo pipefail
cd "$(dirname "$0")/.."
B=${BLENDER:-$HOME/opt/blender-4.5.18-linux-x64/blender}
PY=${FACEPY:-$HOME/opt/facevenv/bin/python}
FROM=${1:-00}
run() { local id=$1; shift; if [[ "$id" > "$FROM" || "$id" == "$FROM" ]]; then echo "=== stage $id: $*"; "$@" 2>&1 | grep -vE "^(Read prefs|\[INFO|WARNING: Could not register)" | tail -15; fi; }
bl() { "$B" -b --python "scripts/blender/$1" "${@:2}"; }
run 00 "$PY" scripts/face/detect_landmarks.py
run 00 "$PY" scripts/face/build_target.py
run 01 bl 01_base_human.py
run 03 bl 03_fit_face.py
run 03 bl 03b_refine_multiview.py
run 03 bl 03c_close_mouth.py
run 04 bl 04_project_photo.py
run 06 bl 06a_zones.py
run 06 "$PY" scripts/face/compose_textures.py
run 06 "$PY" scripts/face/recolor_outfit.py
run 06 "$PY" scripts/face/recolor_eyes.py
run 06 bl 05_assemble.py
run 06 bl 06b_materials_groom.py
run 07 bl 07_pose_props_anim.py
run 08 bl 08_render.py
run 09 bl 09_export_glb.py
run 09 bl 10_validate_glb.py
