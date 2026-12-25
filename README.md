# myWebSite: 3D digital twin

A portfolio website project. This repository currently holds the **3D character** (a digital twin
built from my reference photos), ready to drop into a three.js / React Three Fiber page.

| | |
|---|---|
| Web model | `public/models/character.glb`: 3.9 MB, 55.7k triangles, 54-joint skeleton, 4 animations |
| Editable source | `assets/3d/source/character.blend` (Blender 4.5 LTS) |
| Renders | `assets/3d/renders/` |
| Technical docs | [`docs/3d-character-documentation.md`](docs/3d-character-documentation.md) |
| Photo analysis | [`docs/3d-character-reference-analysis.md`](docs/3d-character-reference-analysis.md) |

Animations in the GLB:
- `Pose`: static signature pose.
- `Idle`: breathing loop, 8 s.
- `SmokeGesture`: hand to the lips and exhale, 7 s.
- `SmokeDrift`: smoke morph loop.

## Quick start (three.js)

```js
const gltf = await new GLTFLoader().loadAsync('/models/character.glb');
scene.add(gltf.scene);
const mixer = new THREE.AnimationMixer(gltf.scene);
for (const n of ['Idle', 'SmokeDrift']) mixer.clipAction(THREE.AnimationClip.findByName(gltf.animations, n)).play();
// each frame: mixer.update(dt)
```

Full example: cross-fading the smoking gesture, attaching a glow to the `EmberTip` node, and lighting for the dark cinematic look. See §9 of the technical docs.

## Rebuilding the character

Everything is scripted with free, open-source tools: Blender + MPFB2, MakeHuman CC0 assets,
MediaPipe and OpenCV. Processing is fully local; no photo leaves the machine.

```bash
scripts/run_pipeline.sh        # full rebuild (about 1 h on a laptop iGPU, renders excluded)
```

```bash
scripts/run_pipeline.sh 06     # from a given stage, e.g. after editing textures/groom
```

```bash
RENDER_SCALE=0.5 ~/opt/blender-4.5.18-linux-x64/blender -b --python scripts/blender/08_render.py -- closeup_face
```

```bash
~/opt/blender-4.5.18-linux-x64/blender -b --python scripts/blender/10_validate_glb.py   # re-check the GLB
```

Requirements, expected under `~/opt/`:
- Blender 4.5.18 with SciPy in its Python.
- The MPFB2 extension.
- `facevenv` (Python 3.11 with mediapipe, opencv-python-headless, numpy, scipy, pillow).
- `face_landmarker.task`.
- `mh_assets` (the MakeHuman system assets).

## Layout

```
photos/                 original reference photos (read-only input, never modified)
assets/3d/reference/    landmarks + fused target face + annotated crops
assets/3d/source/       character.blend (+ work/ per-stage files)
assets/3d/textures/     source texture maps
assets/3d/exports/      character.glb copy + validation_report.json
assets/3d/renders/      presentation renders
public/models/          character.glb served by the website
scripts/face/           landmark + texture tools (OpenCV/MediaPipe)
scripts/blender/        Blender pipeline stages 01–10 and helpers
docs/                   analysis + technical documentation
```

## Credits and licences

- Base mesh, rig, eyes, brows, lashes, suit and shoes: MakeHuman / MPFB2 system assets (CC0).
- Likeness, textures and grooming: derived from my own photos.
