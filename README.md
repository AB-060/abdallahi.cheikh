# Abdallahi Med Sidina: immersive 3D portfolio

A cinematic, scroll-driven 3D portfolio built around a digital twin of me, in one continuous
monochrome world. You arrive in front of a large circular portal. Inside it my avatar stands and
smokes, surrounded by a slowly drifting field of code fragments (`0`, `1`, `</01>`, `{ }`, `=>`…).
One click and the portal opens: the camera sweeps up as my name rises out of the floor in giant
extruded letters, with the avatar riding on top. From there, scrolling drives the whole scene
through About, Skills, Projects and Contact: camera, lighting, typography and the avatar's position.
Scrolling back up plays it all in reverse. It is one scene with one avatar from start to end: he
keeps smoking, with live particle smoke from the cigarette, and the code field never stops.

![Intro portal](docs/screenshots/desktop-01-intro.jpg)

| | |
|---|---|
| Stack | Vite, React 19, TypeScript, three.js r188, React Three Fiber 9, Drei 10, GSAP 3 + ScrollTrigger |
| Architecture | [`docs/website-architecture.md`](docs/website-architecture.md) |
| Testing and performance | [`docs/testing/testing-report.md`](docs/testing/testing-report.md) |
| Screenshots | [`docs/screenshots/`](docs/screenshots/) (desktop, tablet, mobile, reduced motion, pre-rendered no-WebGL version) |
| Content (single source) | [`src/content/profile.ts`](src/content/profile.ts) |

## Run it

Requires Node 20+ (tested with Node 24).

```bash
npm install
```

```bash
npm run dev          # http://localhost:5173
```

```bash
npm run build        # type-check + production build into dist/
```

```bash
npm run preview      # serve the production build
```

End-to-end test: Playwright on a real GPU-backed Chromium. Keep `npm run dev` running in another terminal.

```bash
npx playwright install chromium   # first time only
```

```bash
npm run test:e2e                  # writes docs/screenshots/*.jpg and docs/testing/e2e-report.json
```

Browsers without WebGL get a pre-rendered version of the same scenes (frames from the 3D scene
in `public/stills/`). After changing the 3D scene, regenerate those frames:

```bash
node tools/capture-stills.mjs
```

## Deployment (Vercel)

**Live site: https://abdallahi-cheikh.vercel.app**

The site is a static Vite build, deployed on Vercel (Hobby plan) from this GitHub repository.
Every push to `main` deploys to production; other branches and pull requests get preview
deployments.

| Setting | Value |
|---|---|
| Framework preset | Vite |
| Install command | `npm ci` |
| Build command | `npm run build` (type check, then `vite build`) |
| Output directory | `dist` |
| Environment variables | none (see `.env.example`) |

`vercel.json` sets these values and a few response headers:

- long caching for the hashed files in `/assets`;
- one day of caching for the model, fonts and images;
- basic security headers;
- a fallback to `index.html` for paths without a file extension.

`.vercelignore` keeps personal photos, secrets and local tooling out of any CLI upload.

## Contact and GitHub projects

The Contact section is three social cards (GitHub, Instagram, WhatsApp), set in
`profile.contact.socials`. Each opens in a new tab with `rel="noopener noreferrer"`. There is no
form and no server: the site is a fully static build. Details:
[`docs/contact-and-projects.md`](docs/contact-and-projects.md).

The Projects section lists the public repositories of github.com/AB-060 that have a description.
It starts from a saved snapshot and refreshes from the public GitHub API in the browser. To
update the snapshot:

```bash
npm run sync:github
```

## Editing the content

All text, skills and links live in `src/content/profile.ts`. Each skill has a level
(`used`, `exploring` or `familiar`). A `used` skill is one used in my projects; when it appears in
a public repository, `evidence` names it and the chip shows it on hover. Levels with no skill are
not shown in the filters or the legend. Empty optional fields (education, screenshots) are simply not rendered, so
nothing is ever shown as a placeholder. Projects that are not public GitHub repositories go in
`otherProjects`.

---

# The 3D character

The avatar (`public/models/character.glb`) was built from my reference photos with a fully local,
free and open-source pipeline. The website uses it unchanged.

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
public/fonts/           Anton typeface JSON for the extruded 3D letters
public/images/          avatar stills (fallback, social card)
src/content/            profile.ts: all site content; github-projects.json: GitHub snapshot
src/experience/         3D scene: camera rig, avatar (+ sunglasses), name monument, stage, skills ring
src/ui/                 DOM layer: loader, enter gate, HUD, sections, project card, fallback
src/lib/                scroll journey, motion store, device detection, audio, GitHub
tools/                  font converter, end-to-end tests, GitHub sync, stills capture
scripts/face/           landmark + texture tools (OpenCV/MediaPipe)
scripts/blender/        Blender pipeline stages 01–10 and helpers
docs/                   character docs, website architecture, testing report, screenshots
```

## Credits and licences

- Fonts: Anton, Inter and JetBrains Mono (SIL Open Font License), self-hosted via Fontsource.
- Libraries: three.js, React Three Fiber, Drei, GSAP (see `package.json` for versions and licences).
- Base mesh, rig, eyes, brows, lashes, suit and shoes: MakeHuman / MPFB2 system assets (CC0).
- Likeness, textures and grooming: derived from my own photos.
