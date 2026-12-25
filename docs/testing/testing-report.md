# Testing and performance report

Date: 2026-12-25. Machine: Linux laptop, Intel UHD Graphics 620 (integrated GPU), Node 24.

Everything below was actually run. The raw output of the last automated run is in [`e2e-report.json`](e2e-report.json). Screenshots are in [`../screenshots/`](../screenshots/).

## How it was tested

| What | How |
|---|---|
| Type safety | `tsc --noEmit` (strict, no unused locals or parameters): no errors. |
| Production build | `vite build`: succeeds. |
| End-to-end | `tools/e2e.mjs`: Playwright, headless Chromium on the real GPU through ANGLE/OpenGL (`ANGLE (Intel, Mesa Intel(R) UHD Graphics 620 (WHL GT2), OpenGL ES 3.2)`), against `npm run dev`. |
| No-WebGL version | Chromium launched with `--disable-webgl --disable-3d-apis` (profiles `still` and `still-mobile`), and an embedded desktop browser that has no WebGL. |
| Animation blends | A dedicated script tracked both hands every 50 ms through two full smoking cycles. |
| External links | Every URL in `src/content/profile.ts` fetched with a GET request. |
| Visual review | Every screenshot inspected by eye, then fixes and re-runs (see "Defects found and fixed"). |

## Results of the last full run: 142 / 142 checks pass

| Profile | Viewport | Checks |
|---|---|---|
| Desktop | 1440×900 | 32 / 32 |
| Tablet (iPad Pro 11) | 834×1194, touch | 28 / 28 |
| Mobile (Pixel 7) | 412×915, touch | 28 / 28 |
| Reduced motion | 1440×900, `prefers-reduced-motion: reduce` | 24 / 24 |
| No WebGL, desktop | 1440×900 | 15 / 15 |
| No WebGL, mobile | 412×915, touch | 15 / 15 |

What each 3D profile checks:

- **Intro and portal:**
  - The gate appears and scrolling is locked.
  - The portal is centred on screen (NDC offset < 0.01; measured 0.0000, 0.0000).
  - The portal is fully on screen, ticks included.
  - The whole body is inside the circle. Head and feet sit at 0.78 of the radius on desktop, 0.77 on tablet and 0.74–0.75 on mobile.
- **Smoking:**
  - The avatar starts `SmokeGesture` without any click.
  - The inhale is detected (cigarette at the lips).
  - Then the exhale from the mouth.
- **Enter and journey:**
  - The click plays the transition and unlocks scrolling.
  - Scrolling down to About, Skills, Projects and Contact reaches each section.
  - Scrolling back up to Identity returns to the same states.
- **Desktop interactions:**
  - Clicking the avatar adds a drag, and the gesture blends back to Idle.
  - Clicking on text does not trigger it.
  - Hovering a skill selects its 3D word.
- **Continuity across the whole journey**, sampled every 100 ms from the intro to the end:
  - Live smoke particles never drop below a minimum: 136 on desktop over 922 samples, 127 on tablet, 100 on mobile, 129 with reduced motion.
  - The binary field is present in every sample (minimum presence 0.90).
  - Its clock never resets.
  - The avatar keeps smoking: 6 drags started while scrolling on desktop, 3 on tablet, 3 on mobile and 1 with reduced motion. Desktop had automatic smoking off during its click test.

### Architecture evidence (same values on all four 3D profiles)

| Claim | Evidence measured in the page |
|---|---|
| The GLB is loaded once | 1 network request for `/models/character.glb` during the whole run. |
| Exactly one avatar | 1 skeleton (all 23 skinned meshes bound to the same bone hierarchy), 1 `Cigarette`, 1 `EmberTip`, 1 `head` bone, 1 smoke system, 1 canvas. |
| One persistent scene and renderer | The scene, the renderer, the avatar's scene graph, the animation mixer, the binary field mesh and the smoke points are the same JavaScript objects at the start (intro) and at the end (after scrolling down and back up). |
| One mixer, never reset | Same `AnimationMixer` object, and its time only moved forward. |
| The background is never recreated | Same binary field mesh object, and its shader clock kept increasing. |
| Nothing is recreated while navigating | Renderer memory after the first full pass vs after scrolling back: geometries 67 → 67, textures 26 → 26, shader programs 31 → 31 (desktop). The increase from the intro (42 geometries) happens once, when the skill words and letters are first drawn. |
| Smoke stays active during transitions | Minimum live particles during the journey: 100–136 (see above). |

The JavaScript heap size was not measured. The renderer counts above are the memory evidence.

## Animation blending

Both hands were tracked every 50 ms over two smoking cycles (24 s):

- The idle left hand stayed within 0.7 cm.
- The largest move between two samples was 1 mm.
- The weights of Idle and SmokeGesture always summed to 1.

The model therefore never passes through its rest pose.

## Performance

Measured with `requestAnimationFrame` over 2–3 s.

**Before the redesign:** on an otherwise idle machine, the same scene ran at a steady 60 FPS in every section on desktop and mobile emulation.

**During the final runs:** the laptop was shared with a Firefox window rendering the same 3D site, a virtual machine (qemu) and another browser. The load average was about 4. Measured frame rates were 21–31 FPS on desktop, 16–32 on tablet, 43–50 on mobile emulation and 22–29 with reduced motion.

To check whether the new features caused the drop, the binary field and the smoke were turned off and on in the same page, under the same load:

| Configuration | FPS (two passes) | Draw calls |
|---|---|---|
| Everything on | 33 / 21 | 47 |
| Binary field off | 34 / 22 | 46 |
| Smoke off | 32 / 18 | 46 |
| Both off | 21 / 19 | 45 |

The numbers vary with the external load and show no measurable cost from either feature. The binary field is one instanced draw call and the smoke is one points draw call.

**Not measured:** a final frame rate on an idle machine after the redesign.

**Production bundle:**

- DOM app: 357 kB (121 kB gzip).
- 3D chunk: 1.09 MB (297 kB gzip), lazy-loaded.
- Character GLB: 3.9 MB.
- Pre-rendered frames: 0.9 MB, loaded only without WebGL.

## Console

No errors on any profile. One warning remains, `THREE.Clock: This module has been deprecated`. It comes from inside `@react-three/fiber` 9.8 (its internal clock), not from this project.

## Defects found and fixed during this work

1. **Smoke disappearing mid-gesture.** The smoke ribbon baked into the GLB shrank to nothing during the gesture. It is replaced by the live particle system.
2. **Rest-pose flash.** At the end of every gesture, the arms briefly spread out: Idle faded in from a finished, disabled action. The blend now starts before the end, with the gesture held on its last pose.
3. **The avatar stopped smoking after a few drags.** three.js disables an action whose fade-out completes, so `finished` never fired. The gesture is now released when its fade-out completes.
4. **The gesture was not visible to the smoke system.** It read the action before drei had created it. Inhale and exhale never triggered.
5. **Mobile Projects.** The avatar was completely hidden behind the card shading. Now each card has its own backing and the shot is closer.
6. **Gate overlap.** "CLICK TO ENTER" sat on the avatar's feet, and a header label crossed the portal rim.
7. **Frame-rate dependence.** The pre-rendered version and the smoke emission slowed down on slow frames. Both are now time-based.
8. **Pre-rendered frames.** The capture script started the gesture without the blend logic, so some frames showed the rest pose. It now uses the site's own gesture function.

## Not covered / known limits

- **Real devices:** tested only through emulation (viewport, touch, scale factor) on a laptop GPU, not on physical phones or tablets.
- **Other browsers:** Firefox and Safari/WebKit were not run by the automated suite.
- **Mid-transition overlap:** during the camera move from About to Skills, the Skills heading fades in while the avatar crosses that side of the frame for a fraction of a second (`desktop-04c-transition-about-to-skills.jpg`).
- **Audio:** the toggle works only after a user gesture. The audible result was not verified automatically.
