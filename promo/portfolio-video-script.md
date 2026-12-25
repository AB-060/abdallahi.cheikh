# Portfolio video — script and timing

| | |
|---|---|
| File | `portfolio-desktop-16x9.mp4` |
| Format | 1920 × 1080, 16:9 landscape, 30 fps, H.264 High (yuv420p, BT.709), AAC 48 kHz stereo |
| Duration | 42.5 s |
| Cover | `portfolio-thumbnail.jpg` (1920 × 1080, frame at 39 s) |
| Source | the deployed site, https://abdallahi-cheikh.vercel.app, recorded in a 1920 × 1080 desktop viewport |

Every image comes from the real website. The only additions are the opening reveal, the dissolves,
the closing titles (set in the site's own typography and layout) and the fade-out.

## Scenes

### 1 — Opening (0 – 5 s)

- 0.0 Black screen. Binary characters of the background field appear out of the darkness.
- 1.1 The circular portal draws itself clockwise.
- 2.0 The avatar emerges inside the portal: black suit, fitted sunglasses, lit cigarette, smoke rising.
- 3.0 The intro titles fade in: **WELCOME TO MY DIGITAL WORLD** (left) and **ABDALLAHI MED SIDINA**, the roles and the statement (right).
- Sound: low drone, data blips, a riser into the cut.

### 2 — Identity (5 – 11.5 s)

- 5.0 Cut on an impact into the site's enter transition. The camera sweeps around the avatar and cranes over the 3D name monument (ABDALLAHI · MED · SIDINA), through the binary environment.
- 9.5 The Identity section comes in: **WHO AM I?**, the introduction, **ALWAYS LEARNING. ALWAYS BUILDING.**, and the Development / Cybersecurity / Networking / Innovation row.
- Sound: a pulse kick and arpeggio start.

### 3 — About & Skills (11.5 – 20 s)

- 11.5 Scroll to **ABOUT ME** (on screen from 13 s). The camera moves close to the avatar while the text, the strengths and the interests scroll past.
- 16.5 The camera arcs over the monument to the skills ring (FRONTEND, BACKEND, MOBILE, DATABASES, SECURITY, NETWORKING, TOOLS, LANGUAGES).
- 17.0 **TECHNICAL SKILLS**. The groups scroll through: programming languages, frontend, backend, mobile, systems programming, databases, cybersecurity, networking & infrastructure, development tools.
- Sound: full groove (kick, hats, bass).

### 4 — Projects (20 – 29 s)

- 20.0 Transition to **PROJECTS**: heading and the first cards, with the monument behind.
- 21.5 Slow descent through the real cards, read live from GitHub: SAHEL-SAT, VEYRO, CHEMAM, GAME-HUB, STATION, BLOCK-NOTES, KALI-SCRIPTS, BRICK-BREAKER, FLUTTER-HOMESCREEN-WIDGET, FLUTTER_QUIZ, SONG, EQUILIBRE, EINDAK (name, repository, description, languages).
- Sound: claps and small digital ticks join.

### 5 — Contact & Closing (29 – 42.5 s)

- 29.0 The camera pulls back to the front view of the monument. **LET'S BUILD SOMETHING SECURE.** with the three cards: GitHub `AB-060`, Instagram `abdallahi.sidina`, WhatsApp.
- 35.5 Dissolve on an impact back to the avatar inside the circular portal.
- 36.4 Closing titles: **EXPLORE MY DIGITAL WORLD**, then **ABDALLAHI MED SIDINA** with **DEVELOPER · CYBERSECURITY · NETWORKING**, then the address `abdallahi-cheikh.vercel.app`.
- 41.1 Fade to black.
- Sound: drums drop out, pad and arpeggio tail, fade.

## Music and sound

Original track composed for this video and synthesized from scratch in Python by
`tools/promo/music.py`. It uses no samples and no third-party music, so there is no licensing
restriction. Ambient / cinematic electronic, 120 BPM, A minor (Am9 · Fmaj7 · Cadd9 · G6/B), mixed at
about −17 dBFS RMS so it stays under the picture. Risers and impacts land on each cut (5, 11, 20,
29, 35.5 s).

## How it was made (reproducible)

1. `node tools/promo/record.mjs intro|journey|closing <dir>` records the deployed site frame by
   frame in headless Chromium (no browser interface), at 1920 × 1080. The page clock is virtualised
   during capture, so every frame is fully rendered and camera moves are perfectly smooth. Scroll
   paths follow the site's own section anchors. Recording-only CSS hides the scrollbar, the
   "PRESS ENTER" hint in the opening, and the intro text in the closing take. The site itself is
   unchanged.
2. `node tools/promo/titles.mjs <dir>` renders the closing titles from the site's intro gate as
   transparent layers.
3. `python tools/promo/music.py <dir>/music.wav` renders the soundtrack.
4. `python tools/promo/edit.py <dir> promo/portfolio-desktop-16x9.mp4 <ffmpeg>` edits and encodes
   (libx264 CRF 17, preset slow, `+faststart`).

## Quality check (done on the exported file)

- Exactly 1920 × 1080 (16:9 landscape), 30 fps, 42.5 s, H.264 High, AAC stereo 48 kHz.
- Watched in full, frame by frame every 0.5 s, plus full-resolution crops of the avatar,
  sunglasses, project cards, contact cards and titles. All text is sharp and readable.
- Black only during the planned opening (0 – 1.3 s, binary characters appearing) and the final
  fade (last 0.2 s). No frozen segment after the opening, no letterboxing, no phone frame, no
  vertical scene, no loading screen and no browser interface.
- Audio peak −3.5 dBFS, mean −17 dB: no clipping.
