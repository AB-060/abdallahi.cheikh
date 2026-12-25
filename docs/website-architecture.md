# Website architecture

## Overview

The page has two layers:

1. **One fixed WebGL canvas** (React Three Fiber). It holds the whole 3D world: the studio, the avatar, the name monument and the skills ring.
2. **The normal scrolling DOM page** on top of it. It holds five `<section data-section>` blocks with the text.

The two layers never talk to each other through React state on every frame. They share a small mutable object, `motion` in `src/lib/store.ts`:

- **DOM side:** the enter gate and GSAP ScrollTrigger write `motion.enter` and `motion.progress`.
- **3D side:** `useFrame` reads those values every frame and damps them.

Low-frequency UI state (loaded, entered, current section, sound) lives in a tiny external store. It is read with `useSyncExternalStore`.

```
            ┌────────────── DOM (scrolls) ──────────────┐
 click ───▶ │ EnterGate ── gsap.to(motion.enter 0→1)    │
 scroll ──▶ │ journey.ts ── ScrollTrigger → motion.progress (0..4)
            │ Sections / panels / HUD (reveals)         │
            └───────────────────┬───────────────────────┘
                                │  motion (plain object, no re-renders)
            ┌───────────────────▼───────────────────────┐
            │ Canvas (fixed)                            │
            │  CameraRig   progress → smooth → shot     │
            │  Avatar      Idle + SmokeGesture, yaw, y  │
            │  Smoke       world-space particles        │
            │  BinaryField one instanced code field     │
            │  Portal      intro ring, fades on enter   │
            │  NameMonument letters rise / dim / wave   │
            │  SkillsRing  visible around section 2     │
            │  Stage       lights follow enter/progress │
            └───────────────────────────────────────────┘
```

## Source layout

| Path | Role |
|---|---|
| `src/content/profile.ts` | Every piece of text, skill, project and link, each with a note on where it came from. Optional empty fields are not rendered. |
| `src/lib/store.ts` | `motion` (per-frame values) and the UI store (`setUi`, `getUi`, `useUi`). |
| `src/lib/timeline.ts` | Three-free constants and easing used by both layers: monument height, section ids, `smoothstep`, `bell`, `riseAt`. |
| `src/lib/journey.ts` | Scroll mapping: section anchors, the master ScrollTrigger, text reveals, `scrollToSection`. |
| `src/lib/device.ts` | WebGL detection, reduced motion, touch, quality tier. |
| `src/lib/audio.ts` | Optional procedural WebAudio (drone + whoosh). Created only after the visitor turns sound on. |
| `src/experience/Experience.tsx` | Canvas setup: AgX tone mapping, shadows, DPR limits, fog, PerformanceMonitor, AdaptiveDpr, context-loss handling. |
| `src/experience/keyframes.ts` | Camera shots (desktop and portrait sets) and `resolveShot`. |
| `src/experience/CameraRig.tsx` | Intro shot → enter sweep → per-section shots. Also damping, pointer parallax and fog distance. |
| `src/experience/Avatar.tsx` | Loads the approved GLB and plays its clips. Also the ember glow and the head following the pointer. |
| `src/experience/Sunglasses.ts` | Black acetate sunglasses built at runtime and added to the avatar's `head` bone, so they follow every head movement and animation. Made to measure from the skinned face in head space (eye centres, nose bridge, brows, cheeks, sides of the head, ears): wrapped front with 6° pantoscopic tilt, keyhole bridge on the nose, tapered temple arms swept along the head onto the ears. The GLB is not modified. |
| `src/experience/NameMonument.tsx` | Per-letter extruded `TextGeometry` spelling "ABDALLAHI MED SIDINA". The avatar stands on the E of MED. |
| `src/experience/SkillsRing.tsx` | Skill words orbiting the avatar in the Skills scene, always turned toward the camera. |
| `src/experience/Portal.tsx` | The intro portal: a camera-facing ring centred on the line of sight through the avatar, with glow, rotating ticks, a ring of code and a backlight. It publishes its screen position for the binary field. |
| `src/experience/BinaryField.tsx` | The permanent digital environment: code fragments in one instanced mesh (one draw call), wrapped in a box that follows the camera. |
| `src/experience/Smoke.tsx` | Continuous cigarette smoke: a particle pool simulated in world space, emitted from the `EmberTip` node, with inhale and exhale. |
| `src/experience/Stage.tsx` | Ground with radial fade and grid, studio lights, environment, light beam, dust. |
| `src/ui/*` | Loader, EnterGate, HUD (section rail + sound toggle), Sections, SkillsPanel, ProjectsPanel (GitHub cards), SocialLinks (contact cards), StillScene (the pre-rendered version). |
| `src/lib/github.ts` | GitHub projects: committed snapshot, refreshed once per session from the public API. |
| `tools/capture-stills.mjs` | Renders clean frames of every scene from the real 3D scene into `public/stills/` for the pre-rendered version. |
| `src/App.tsx` | Picks the 3D or fallback path, lazy-loads the canvas, starts the journey after entering. |

## The intro and the enter transition

- **Before entering:** `html.is-locked` disables scrolling. The camera holds `INTRO_*`: the avatar is centred, full height, on a dark floor under a key light. He stands inside the portal, idles and smokes. The camera distance is fitted to the aspect ratio so the ring fills 84 % of the smaller screen side and the whole body stays inside it.
- **On click, tap or Enter:** `motion.enter` is tweened from 0 to 1 over 4.2 s (1.2 s with reduced motion). Everything in the transition is a pure function of `enter`:
  - The camera blends from the intro shot to the identity shot with `easeInOutCubic`, adding a sideways sweep (`sin(π·e)`) and a crane up.
  - Each monument letter rises from below the floor with `riseAt(enter, delay)`. Its delay grows with distance from the centre, so the name forms outward from MED.
  - The avatar's height is `MONUMENT_TOP · riseAt(enter, 0)`, so he rides up on the E of MED.
  - The lights move from the intro set-up to the monument set-up.
- **When the tween ends:** scrolling is unlocked and `entered` is set, which starts the scroll journey.

## Scroll journey (reversible by construction)

`journey.ts` computes an **anchor scroll position** for every section: the scroll position where that section is centred in the viewport, clamped to the page. One ScrollTrigger spans the whole page. On every update it finds the two anchors around the current scroll position and writes:

```
motion.progress = i + smoothstep((scrollY − anchor[i]) / (anchor[i+1] − anchor[i]))
```

Because `progress` depends only on `scrollY`, scrolling up retraces exactly the same states. Nothing is triggered once and left behind. Anchors are recomputed on resize (`ScrollTrigger.refresh`).

On the 3D side, `CameraRig` damps `progress` into `motion.smooth`, the single value that everything else reads. It samples the shot list at `smooth`:

1. It finds the two shots around `smooth`.
2. It interpolates position, target, fov and the avatar's yaw with an eased blend.
3. It lifts the path in an arc between distant shots so the camera never passes through the letters.

Each shot has a `shift`. `shift` slides the subject sideways in the frame (along the camera's right axis), leaving room on the other side for that section's text panel. Portrait screens (aspect < 0.85) use their own shot list (`SHOTS_PORTRAIT`). There, the avatar is framed in the upper half and the panels come up from below.

Text reveals are separate GSAP tweens on `[data-reveal]` elements. They use `toggleActions: 'play reverse play reverse'`, so they also reverse when scrolling up.

## Avatar integration

The GLB is used as exported (`public/models/character.glb`); nothing in it is changed at runtime except the following:

- Shadow casting is turned off on the hair, beard, lash and eye shells.
- The smoke ribbon baked into the GLB (it shrinks away during the gesture) is hidden. The live particle system replaces it. The asset itself is unchanged.
- `Idle` loops. A slow, irregular head sway is added on top of it.
- He smokes on his own: `SmokeGesture` plays about 3.5 s after the page opens, then every 16 to 21 s (gesture plus pause). It never plays during the enter transition.
- The blend back to `Idle` starts 0.8 s before the gesture ends, with the gesture held on its last pose. Fading in from a finished action would briefly show the rest pose. The gesture is released when its fade-out completes.
- Clicking the avatar triggers an extra drag.
- An additive head turn follows the pointer (disabled with reduced motion and on touch screens).
- A small warm sprite and point light follow the `EmberTip` node, which is the lit end of the cigarette.

## One persistent world

There is one `<Canvas>`, mounted once for the lifetime of the page. It holds one scene, one renderer, one camera rig, one avatar (one `useGLTF` load, one `AnimationMixer`), one smoke pool and one binary field. Sections are camera shots and avatar transforms inside that world, not separate scenes. Nothing is created or disposed when scrolling. Resources are disposed only when the canvas unmounts. The e2e test verifies this on every 3D run:

- the GLB is requested once;
- there is one skeleton, one `Cigarette`, one `EmberTip` and one canvas;
- the scene, renderer, mixer, avatar, binary field and smoke objects are identical at the start and at the end;
- the mixer time only moves forward;
- the renderer's geometry and texture counts do not change while scrolling back through every section.

## Continuous smoking

1. **Gesture loop:** the avatar component plays `SmokeGesture` on a timer (see above), cross-fading from and back to `Idle`.
2. **Stream:** every frame, `Smoke.tsx` reads the world position of `EmberTip` (child of `hand_r`) and emits about 22 particles per second from it. The stream therefore follows the hand wherever it goes: relaxed, at the lips, and while the avatar moves between sections.
3. **Particles:** they live in the scene root, so once emitted they drift on their own (buoyancy, turbulence that grows with age, drag). They grow and fade over 3–5 s, drawn as soft points with an uneven edge in a light grey.
4. **Inhale:** when the gesture is running and the ember is within 20 cm of the head bone (measured at 16 cm at the lips), the ember sprite burns brighter and the stream thickens.
5. **Exhale:** when the hand leaves the lips, a puff is pushed forward from the mouth for 1.5 s, then rises.
6. **Continuity:** the pool is created once and never cleared, so sections, scrolling, camera moves and animation blends never interrupt it. The time step is clamped, so a hidden tab does not produce one huge jump.

## Binary environment

- **Fragments:** 3,400 code fragments (1,500 on the low tier): `0`, `1`, `01`, `10`, `01>`, `</`, `</01>`, `{ }`, `[ ]`, `=>`, `//`, `0x`, `&&`, `::`, `$_` and `1010`. They come from one glyph atlas, in one instanced draw call.
- **Variety:** each fragment has its own size layer (many small, some medium, a few large and faint), tone, opacity, twinkle, drift direction and speed. A few slowly flip to another token.
- **Endless field with real parallax:** positions are fixed in the world but wrap inside a 44 × 24 × 44 m box that follows the camera. Fragments fade at the box edges, in the distance, and right in front of the lens.
- **Hierarchy:** fragments between the camera and the avatar are faded to about a fifth, so the character comes first.
- **Portal:** in the intro, fragments inside the portal circle are brighter and those outside it are dimmed. This fades out as the visitor enters.
- **Persistence:** it is one component for the whole site: never re-created, never hidden, still moving during transitions.

## Performance

- The canvas, three.js and the GLB load lazily (`React.lazy`), so the first paint is only the DOM loader.
- **Bundles** (production): DOM app 356 kB (121 kB gzip). 3D chunk 1.07 MB (291 kB gzip). Character GLB 3.9 MB with WebP textures. Font JSON 28 kB.
- **Device pixel ratio:** capped at 1.75, or 1.35 on the low tier. Drei's `PerformanceMonitor` lowers it further when frames drop, and `AdaptiveDpr` lowers it while moving.
- **Paused when hidden:** rendering stops when the tab is hidden (`visibilitychange` sets the frame loop to `never`).
- **Rendering cost:** one shadow-casting light at 2048² (1024² on the low tier).
- **Other optimisations:** letters share two materials. The skills ring stops rendering when it is not visible. Fog follows the camera distance, so distant geometry fades instead of popping.

## Accessibility and fallbacks

- **No WebGL**, or a scene error (an error boundary plus the loading manager's `onError`): the page switches to the **pre-rendered version**, `StillScene`. It is the same page:
  - the same loader, gate, HUD, sections and scroll journey;
  - over frames rendered from the real 3D scene (`public/stills/`, 18 JPEGs, 0.7 MB, separate sets for landscape and portrait screens);
  - frames cross-fade as `motion.enter` and `motion.progress` change, with a slow push-in and pointer parallax;
  - in the intro and About frames, the avatar regularly cross-fades to a frame captured with the cigarette at his lips.

  Regenerate the frames with `node tools/capture-stills.mjs` (dev server running) after changing the scene.
- **`prefers-reduced-motion`:**
  - shorter enter transition;
  - no pointer parallax and no head follow;
  - no ring spin, grain animation or decorative CSS animation.
  - Scrolling still moves the camera between shots, since that is how the story is told.
- **Keyboard:** the gate responds to Enter and Space. The section rail buttons jump to sections. Focus outlines are visible.
- **Text:** all content is real DOM text (selectable, indexable, readable by screen readers). The 3D name is decorative and duplicated in the page heading.
- **Audio:** off by default, never autoplays. It is created only when the visitor presses the sound toggle.
