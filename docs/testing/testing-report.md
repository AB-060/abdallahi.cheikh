# Testing and performance report

Date: 2026-12-25. Machine: Linux laptop, Intel UHD Graphics 620 (integrated GPU), Node 24.

Everything below was actually run. The raw output of the automated run is in [`e2e-report.json`](e2e-report.json). Screenshots are in [`../screenshots/`](../screenshots/).

## How it was tested

| What | How |
|---|---|
| Type safety | `tsc --noEmit` (strict, no unused locals or parameters): no errors. |
| Production build | `vite build`: succeeds. |
| End-to-end | `tools/e2e.mjs`: Playwright 1.6x, headless Chromium on the real GPU through ANGLE/OpenGL (`ANGLE (Intel, Mesa Intel(R) UHD Graphics 620 (WHL GT2), OpenGL ES 3.2)`), against `npm run dev`. |
| No-WebGL version | Chromium launched with `--disable-webgl --disable-3d-apis` (profiles `still` and `still-mobile`), and the Claude desktop app's built-in browser, which has no WebGL. |
| External links | Every URL in `src/content/profile.ts` fetched with a GET request. |
| Visual review | Every screenshot inspected by eye. The camera shots were re-tuned after review: identity framing, Skills ring overlapping the list, avatar hidden by text on portrait screens. |

## End-to-end checks (89 in total, 6 profiles)

Each profile runs these checks:

1. The page loads, the "CLICK TO ENTER" gate appears and scrolling is locked.
2. Clicking the gate plays the transition (`motion.enter` reaches 1) and unlocks scrolling.
3. Scrolling down to About, Skills, Projects and Contact sets `progress` and the damped camera value to the right section.
4. Scrolling back up through Projects, Skills, About and Identity returns to the same values (reversibility).
5. `Idle` is running and the animation mixer advances in real time.
6. `SmokeDrift` is running, the Smoke mesh is visible, and its morph weights change over time.
7. The cigarette is present.
8. Console errors and warnings, page errors and failed requests are recorded.

On the 3D profiles except reduced motion, one more check: the avatar starts smoking on his own (`SmokeGesture` without any click) within 8 s of the gate appearing. The "Idle playing" check accepts the gesture too, since he may be mid-drag.

On the pre-rendered profiles, checks 5–7 are replaced by:

- a check that no canvas exists and the pre-rendered scene is shown;
- a check, at each section, that the right frame is fully visible.

Desktop only, 4 more checks:

- Clicking the avatar in the About shot plays `SmokeGesture`.
- The gesture cross-fades back to `Idle`.
- Clicking on a text panel does not trigger the gesture.
- Hovering a skill in the list selects its 3D ring word (`motion.hoverSkill`).

| Profile | Viewport | Checks | Load to gate | FPS (intro / identity) |
|---|---|---|---|---|
| Desktop | 1440×900 | 18 / 18 pass | 3.9 s (cold dev server) | 60 / 60 |
| Tablet (iPad Pro 11) | 834×1194, touch | 14 / 14 pass | 1.7 s | 48 / 57 |
| Mobile (Pixel 7) | 412×915, touch | 14 / 14 pass | 1.7 s | 60 / 60 |
| Reduced motion | 1440×900, `prefers-reduced-motion: reduce` | 13 / 13 pass | 1.5 s | 60 / 60 |
| No WebGL, desktop | 1440×900 | 15 / 15 pass | 0.5 s | n/a |
| No WebGL, mobile | 412×915, touch | 15 / 15 pass | 0.3 s | n/a |

Desktop FPS was measured with `requestAnimationFrame` over 2–3 s in every section: 60 in intro, identity, about and projects, 50 in skills and 49 in contact, the two widest shots (the whole monument, the ring and the shadows in view). FPS is capped by the display refresh rate. This last run shared the laptop with a separate dev server and browser, and earlier runs measured 55–60 in those two sections. On weaker GPUs, the adaptive DPR lowers the resolution in these shots. The adaptive DPR exists for exactly this case.

**Console:** no errors on any profile. One warning remains: `THREE.Clock: This module has been deprecated`. It comes from inside `@react-three/fiber` 9.8 (its internal clock), not from this project's code, and is harmless.

Problems found by the tests and the visual review, all fixed:

- A React "setState while rendering" error: load progress is now reported outside render.
- A `PCFSoftShadowMap has been removed` warning: the canvas now uses PCF shadows.
- 3D clicks and hovers never reached the canvas, because the text layer sits on top of it. Pointer events are now routed from the page root.
- During the smoking gesture, the ember's point light tinted the eyes red. The glow now fades as it nears the head.

**No-WebGL version:** a browser without WebGL used to get a plain page with one static image. Seen in the desktop app's built-in browser, that looked nothing like the screenshots. It now gets the pre-rendered version: the same gate, scroll journey and layout, over frames rendered from the 3D scene. That includes the smoking frames.

- **Automated:** both no-WebGL profiles check the gate, the enter transition, every section down and back up, and the right frame at each section.
- **By hand:** the result was also checked in the desktop app's built-in browser (intro, enter, identity, about, skills).

Screenshots: `still-*.jpg`, `still-mobile-*.jpg`.

**Links:** HTTP 200 for github.com/AB-060, AB-060/Chemam, AB-060/game-hub, AB-060/Block-Notes and AB-060/abdallahi.cheikh. Eindak's repository is private (404 when signed out), so the site shows no link for it, only the note "Team repository (private)".

## Production bundle

| Asset | Size | Gzip |
|---|---|---|
| `index-*.js` (React, GSAP, DOM UI) | 356 kB | 121 kB |
| `Experience-*.js` (three.js, R3F, Drei, scene), lazy | 1,073 kB | 291 kB |
| CSS | 44 kB | 19 kB |
| `character.glb` (WebP textures) | 3.9 MB | n/a |
| `anton.typeface.json` | 28 kB | n/a |

## Not covered / known limits

- **Real devices:** tested only through Playwright emulation (viewport, touch, device scale factor) on a laptop GPU, not on physical phones or tablets. GPU performance on low-end phones is untested.
- **Other browsers:** Firefox and Safari/WebKit were not run.
- **Audio:** the toggle is checked to work only after a user gesture. The audible result was not verified by an automated test.
- **Hover on the 3D ring words themselves** (as opposed to the list) is not asserted. Neither are the CSS hover styles, which were only seen in screenshots.
- **Screenshot timing:** screenshots come from headless runs, so the film grain and the smoke are frozen at the moment of capture.
