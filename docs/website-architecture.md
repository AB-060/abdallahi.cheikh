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
            │ Sections / ProjectCard / HUD (reveals)    │
            └───────────────────┬───────────────────────┘
                                │  motion (plain object, no re-renders)
            ┌───────────────────▼───────────────────────┐
            │ Canvas (fixed)                            │
            │  CameraRig   progress → smooth → shot     │
            │  Avatar      Idle + SmokeDrift, yaw, y    │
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
| `src/experience/NameMonument.tsx` | Per-letter extruded `TextGeometry` spelling "ABDALLAHI MED SIDINA". The avatar stands on the E of MED. |
| `src/experience/SkillsRing.tsx` | Skill words orbiting the avatar in the Skills scene, always turned toward the camera. |
| `src/experience/Stage.tsx` | Ground with radial fade and grid, studio lights, environment, light beam, dust. |
| `src/ui/*` | Loader, EnterGate, HUD (section rail + sound toggle), Sections, ProjectCard, StillScene (the pre-rendered version). |
| `tools/capture-stills.mjs` | Renders clean frames of every scene from the real 3D scene into `public/stills/` for the pre-rendered version. |
| `src/App.tsx` | Picks the 3D or fallback path, lazy-loads the canvas, starts the journey after entering. |

## The intro and the enter transition

- **Before entering:** `html.is-locked` disables scrolling. The camera holds `INTRO_*`: the avatar is centred, full height, on a dark floor under a key light. He idles and smokes (`Idle` + `SmokeDrift`).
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

- Shadow casting is turned off on the hair, beard, lash, eye and smoke shells.
- The smoke material is set to `depthWrite = false` and drawn last.
- `Idle` and `SmokeDrift` loop.
- He smokes on his own: `SmokeGesture` plays about 3.5 s after the page opens, then every 9 to 14 s, and cross-fades back to `Idle`. It never plays during the enter transition.
- Clicking the avatar triggers an extra drag.
- An additive head turn follows the pointer (disabled with reduced motion and on touch screens).
- A small warm sprite and point light follow the `EmberTip` node, which is the lit end of the cigarette.

## Performance

- The canvas, three.js and the GLB load lazily (`React.lazy`), so the first paint is only the DOM loader.
- **Bundles** (production): DOM app 356 kB (121 kB gzip). 3D chunk 1.07 MB (291 kB gzip). Character GLB 3.9 MB with WebP textures. Font JSON 28 kB.
- **Device pixel ratio:** capped at 1.75, or 1.35 on the low tier. Drei's `PerformanceMonitor` lowers it further when frames drop, and `AdaptiveDpr` lowers it while moving.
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
