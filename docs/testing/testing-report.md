# Testing and performance report

Date: 2026-12-25. Machine: Linux laptop, Intel UHD Graphics 620 (integrated GPU), Node 24.

Everything below was actually run. The raw output of the last automated run is in [`e2e-report.json`](e2e-report.json). Screenshots are in [`../screenshots/`](../screenshots/).

## Update — Projects title, removed texts, refined sunglasses (2026-12-25)

Everything below was run on the final code.

| Suite | Result |
|---|---|
| `npm run typecheck` and `npm run build` | no errors |
| `npm run test:e2e`, 6 profiles | **240 / 240** (desktop 50, tablet 44, mobile 44, reduced motion 40, no WebGL 31, no WebGL mobile 31) |
| Links | **17 / 17** answer 200 (an earlier run had one network failure on wa.me, which then answered 200 on every retry; the check now retries once) |

**Texts (new checks, every profile):**

- The Projects section title is exactly "Projects", and "GitHub projects" appears nowhere in the page.
- These texts are absent everywhere, including the production bundle:
  - "Three.js · React Three Fiber · GSAP · Blender";
  - "Live from GitHub · N repositories", and the saved/unreachable variants of that status line;
  - "github.com/AB-060 ↗".
- The live GitHub refresh still works: on desktop the simulated new repository appears among the cards.

**Sunglasses, made to measure:**

- **New measurements:** the face was measured again in head-bone space. The first fit had used positions skinned twice by mistake, which offset them. The new data covers:
  - eye centres and corneas;
  - a height map of the skin, eyebrows and eyelashes;
  - the sides of the head (skin and hair) at temple height;
  - the ears.
- **Fit:**
  - lenses 47 × 36 mm, their centres 63 mm apart for a 61 mm pupil distance;
  - the front follows the 3.7° turn of the face in the bone's frame, with a 6° pantoscopic tilt;
  - the bridge rests on the nose with about 1 mm to spare;
  - the rims clear brows, lashes and cheeks;
  - the temple arms run 1.5–3 mm outside the hair, rest on the ears and bend down behind them.
- **Inspection:** rendered close-ups from the front, the left and right three-quarters, the left and right sides, above and below, at three moments of the smoking gesture, and at very close range. Everything that looked wrong was corrected before the final renders:
  - arms passing above the ears;
  - bridge ends showing inside the lens openings;
  - faceted shading on the bent acetate.
- **Following the head:** 14 samples during the gesture, with the pointer moving. The head had 14 different orientations; the pose of the glasses relative to the head bone was identical in all of them.
- **Single avatar:** 1 skeleton, 1 `head` node and 1 `Sunglasses` group. No console errors. Draw calls 75, about 122 k triangles.
- **Stills:** `public/stills` (the no-WebGL version) was re-captured.

## Update — sunglasses, skills levels, social contact cards (2026-12-25)

Everything below was run on the final code.

| Suite | Result |
|---|---|
| `npm run typecheck` and `npm run build` | no errors |
| `npm run test:e2e`, 6 profiles | **234 / 234** (desktop 49, tablet 43, mobile 43, reduced motion 39, no WebGL 30, no WebGL mobile 30) |
| Links (profile, Instagram, WhatsApp, every repository and homepage) | 17 / 17 answer 200 |

**Sunglasses** (`src/experience/Sunglasses.ts`):

- **Attachment:** one `Sunglasses` group, a child of the avatar's `head` bone.
- **Following the head:** 14 samples were taken during the smoking gesture while the pointer moved. The head had 14 different world orientations. The pose of the glasses relative to the head was identical in all 14.
- **Fit:** checked on close-up renders from the front, three-quarter, both profiles and during the gesture:
  - the lenses cover the eyes;
  - the frame clears the brows, cheeks and nose bridge;
  - the arms pass outside the hair and rest on the ears.
- **Single avatar:** the census still reports 1 skeleton, 1 `head` node, 1 canvas and 1 GLB request. The GLB file is unchanged.
- **Stills:** `public/stills` (the no-WebGL version) was re-captured with the glasses.
- **Not updated:** the social card image `public/images/og.jpg` is an older render, without the glasses.

**Skills (new checks, every profile):**

- **Databases:** MongoDB, Firebase, Supabase, PostgreSQL, SQL, Database Design, Data Modeling, Authentication and Database Integration are all "used in projects".
- **Systems programming:** Memory Management, C, C++, Rust, Linux and System Programming are "used in projects".
- **Networking & infrastructure, Cybersecurity and Development tools:** every skill is "used in projects".
- **Totals:** 87 skills, of which 85 are used and 2 familiar (Go, Operating Systems). There are no "exploring" skills left, so that filter and legend entry are hidden.
- **Still checked:** no percentages, years or certifications.

**Contact (new checks, every profile):**

- No `form`, `input` or `textarea`, and no SEND MESSAGE text anywhere in the page.
- Three cards in this order: GitHub / AB-060, Instagram / abdallahi.sidina, WhatsApp / +22248115983. Each has its icon and exact URL, and opens with `target="_blank"` and `rel="noopener noreferrer"`.
- The production bundle contains no nodemailer, mail endpoint or form code.

**Layout:** screenshots were taken at 1440×900, 1366×700 and 390×844.

- The cards sit right under the title, with no gap left by the form.
- Nothing overflows horizontally.
- The hover state inverts the card.

**Unchanged and re-checked:**

- **Persistent world:** the portal, binary field, camera journey and reverse scroll still pass.
- **Smoke:** never below 82 live particles.
- **Recreation:** no geometry or texture is recreated when scrolling back.
- **Console:** no errors. The only warnings are the deliberate network abort of the GitHub API in tests and a three.js deprecation notice (`THREE.Clock`).

**Flaky check fixed:** the reduced-motion profile could scroll for less than one gesture interval (16–21 s) and see no drag. The check now waits up to one more interval before counting.

## Update — About, Skills, Projects and Contact (2026-12-25)

Everything below was run on the final code.

| Suite | Result |
|---|---|
| `npm run typecheck` (site + server, at the time) and `npm run build` | no errors |
| `npm run test:e2e`, 6 profiles | **217 / 217** (desktop 46, tablet 40, mobile 40, reduced motion 36, no WebGL 27, no WebGL mobile 28) |
| `npm run test:contact` (removed since, with the form) | **69 / 69** |
| Links (every repository and homepage on the Projects page) | 15 / 15 answer 200 |

**New e2e checks, on every profile:**

- **About:** the profile text and the six approach points.
- **Skills:**
  - nine categories and 85 skills (52 used in projects, 3 exploring, 30 familiar);
  - every "used" skill names its evidence;
  - no percentages, scores, years or certifications appear;
  - desktop only: the level filter dims the other skills, hovering a skill shows its evidence, and hovering a category lights its 3D ring word.
- **Projects:**
  - The GitHub API is never called by the tests.
  - Desktop gets a simulated live answer. A new repository appears in it, while a repository without a description and an excluded one stay out.
  - Every other profile gets a network error. The 12 saved repositories stay listed, and the page says GitHub is unreachable.
  - Every card links to its own `github.com/AB-060/…` page.
  - Digital Twin is absent from the listing.
- **Contact:** the three fields and the SEND MESSAGE button are present, and the recipient address does not appear in the page. The production bundle was also searched: it contains neither the address nor any server code.
- **3D architecture**, re-checked on all four 3D profiles:
  - 1 GLB request, 1 skeleton, 1 canvas;
  - the same scene, renderer, mixer, avatar, binary field and smoke objects from start to end;
  - geometries and textures unchanged when scrolling back;
  - the smoke never dropped below 84 live particles.

**Avatar not covered:** the avatar's screen box was measured at each section's camera anchor, at 1440×900, 1280×720, 834×1194 and 412×915.

- About, Skills and Contact text never overlaps it.
- Projects is clear on desktop.
- On portrait screens the project cards fill the width and scroll over him. Each card has a translucent backing so he stays faintly visible.

**Contact tests** (`tools/test-contact.mjs`, local SMTP test server, nothing sent outside the machine):

- **Validation:**
  - empty, malformed, two-`@` and TLD-less emails;
  - an email or subject carrying `\r\nBcc:` (header injection);
  - a missing or too long subject;
  - an empty, whitespace-only or too long message;
  - non-string values.
- **Malformed requests:** malformed JSON (400), wrong content type (415), oversized body (413), GET (405).
- **Spam traps:** honeypot filled; form sent in under 2.5 s.
- **Delivery:**
  - The envelope and `To` contain only `CONTACT_TO_EMAIL`, even when the request adds `to`, `cc`, `bcc` or header fields.
  - `Reply-To` is the visitor's address; `Subject` is the visitor's subject.
  - The body contains the email, subject, message and date.
- **Rate limit:** the sixth message from one address in 15 minutes gets 429.
- **Errors:** the SMTP server rejecting the recipient or being unreachable gives 502; missing credentials, recipient or Resend key gives 503.
- **Browser, desktop and mobile:**
  - error messages appear and nothing is sent for invalid input;
  - the loading state shows and the button is disabled while sending;
  - a double click sends one request and one email;
  - the success message appears and the form is cleared;
  - backend and network failures show the failure message, never a success.

**Not done:**

- **No real email was delivered:** no SMTP or Resend credentials are configured (see `docs/contact-and-projects.md`).
- **The live GitHub refresh was not tested against the real API:** the unauthenticated rate limit (60 requests per hour) was used up by the repository scan. The snapshot itself was fetched from the real API.

**Flaky check:** in one full run before the final one, the reduced-motion profile reported no smoking gesture during its short scroll (about 15 s, against a 16–21 s gesture interval). It passed in two reruns and in the final full run. The smoking code did not change.

**Frame rate:** 28–60 FPS on desktop during the final run, with the machine under load from other applications. On an earlier, less loaded run it was 54–60 FPS on desktop and 60 on mobile.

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
