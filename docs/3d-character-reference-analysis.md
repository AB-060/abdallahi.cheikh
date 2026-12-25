# 3D Character: Reference Photo Analysis

Source: `photos/` (14 JPEGs, phone shots, 607×1080 or similar; WhatsApp-compressed).
I studied every photo by eye and also ran **MediaPipe Face Landmarker** (478 points, fully offline)
on all of them. Scripts: `scripts/face/detect_landmarks.py` and `scripts/face/build_target.py`.
Outputs: `assets/3d/reference/landmarks.json`, `target_face.json` and annotated crops in `assets/3d/reference/crops/`.

> Privacy: no photo was uploaded anywhere. All detection and fitting ran locally.

## 1. Per-photo inventory

| # | File (`WhatsApp Image 2026-12-24 at …`) | Content | Face px | Head pose (yaw/pitch/roll) | Reference value |
|---|---|---|---|---|---|
| 1 | `23.08.59.jpeg` | Indoor, white wall, black tee, neutral face | 184 | +6 / +3 / 0 | **Primary frontal.** Even, soft light, neutral expression. Best for shape and texture projection |
| 2 | `23.01.42 (7).jpeg` | Night rooftop, white daraa robe over black tee | 134 | −13 / −3 / +11 | **Secondary frontal.** Neutral, slight turn to his right, good beard and jaw read |
| 3 | `23.01.42 (1).jpeg` | Night, seated, **smoking**, hand at mouth | 173 | +16 / +7 / −11 | **Signature smoking gesture.** Cigarette held between index and middle finger of the right hand, hand raised to lips. Good eyes, brows and hairline |
| 4 | `23.08.31.jpeg` | Desert, arms spread, looking up, grey tee + white robe | 219 | +39 / −10 / +19 | **Three-quarter / near-profile.** Ear, nose projection, beard depth, skull shape, hair fade |
| 5 | `23.01.43 (3).jpeg` | Sunset terrace, light blue robe, looking down | 103 | +14 / +8 / −12 | Brow ridge, beard, short hair top. Eyes lowered (eye shape excluded) |
| 6 | `23.01.42 (6).jpeg` | Night garden, white robe, slight smile | 85 | −3 / −4 / +12 | Frontal, low resolution |
| 7 | `23.01.42 (9).jpeg` | Stairwell, sunglasses, white/gold robe, smiling | 157 | −2 / +15 / +8 | Hairline, head shape, beard outline. Eyes hidden, mouth smiling (both excluded) |
| 8 | `23.01.42 (2).jpeg` | Night parking, grey polo, big smile | 122 | −5 / −4 / −1 | Shoulder width, lighter beard in the past. Smile, not used for shape |
| 9 | `23.01.42 (3).jpeg` | **Full body**, rooftop, black tee, shorts, barefoot | 41 | — | **Body proportions**, posture, slim build, legs, arms |
| 10 | `23.01.43.jpeg` | Terrace, blue robe, laughing | 50 | — | Expression only |
| 11 | `23.01.43 (1).jpeg` | Terrace, looking down at phone | 50 | pitch +40 | Top of head and hair texture |
| 12 | `23.01.43 (2).jpeg` | Same scene, other angle | 52 | pitch +43 | Top of head, shoulders |
| 13 | `23.01.42 (11).jpeg` | Desert, reclining, hand at chin | 56 | +18 / 0 / −10 | Hand shape, forearm |
| 14 | `23.01.42 (12).jpeg` | Desert, reclining, **side and back of head** | none (profile) | — | **Back and side of head**, hair fade, ear, neck, beard from the side |

## 2. Observed features

All proportions are from the **multi-photo fused landmark set**. Units: inter-pupillary distance (IPD) = 1.0, about 63 mm for an adult male.

### Face shape
- **Oval-oblong face** with a long lower third. Face height (hairline to chin) / width = **1.26**.
- Face width at the cheekbones ≈ 2.05 IPD. Jaw width ≈ 0.81 of face width: a **defined but not square jaw** that tapers to a moderately pointed chin. Part of the chin's apparent length comes from the beard.
- Lower face (subnasale to menton) 1.10 vs mid face (nasion to subnasale) 0.78. **The lower third is clearly dominant**, partly beard volume.
- Cheekbones moderately high. Cheeks lean, with slight hollowing under the zygoma (photos 2 and 4).

### Forehead and hairline
- Medium-high forehead, gently sloped. The hairline is **straight and slightly rounded at the front**, with mild recession at the temples (clear in #1, #3 and #7).

### Eyes and eyebrows
- **Almond-shaped eyes**, medium size (width 0.42 IPD each). Inner canthal distance 0.56 IPD, so the eyes are set slightly close.
- Eye opening 0.13 IPD: **slightly hooded upper lids**, giving a calm, relaxed gaze (#1, #2, #3).
- Iris **dark brown**, near black in low light.
- Eyebrows: **dark, medium-thick, fairly straight with a soft low arch**, tapering toward the temples. Brow-to-eye distance is small (0.37 IPD), so the brows sit low and close to the eyes, which gives an intense look.

### Nose
- **Long, straight nasal bridge** (nasion to subnasale 0.78 IPD), medium-narrow at the bridge.
- Alar width 0.63 IPD: a **moderately wide base** with rounded alae.
- Strong projection: the tip projects clearly beyond the alae (#4 profile). The tip is slightly rounded and a little downturned.

### Lips and mouth
- Mouth width 0.77 IPD.
- **Full lips**, the lower lip a little fuller (upper 0.13, lower 0.16 IPD). Neutral mouth line is straight to very slightly downturned at the corners. Lips are darker than the surrounding skin.

### Jaw, chin, facial hair
- **Full, short, well-groomed beard**, roughly 6–12 mm. It is densest on the chin and along the jaw and is connected to a **full moustache**.
- Cheek line **low and cleanly shaped**, running diagonally from the sideburn to the mouth corner. Upper cheeks are clean-shaven.
- The neck line is trimmed below the jaw. Sideburns are faded into the haircut.
- In #8 (older photo) the beard is lighter. I modelled the current, fuller beard.

### Ears
- Medium-sized ears **set close to the head**, top roughly level with the brows and lobes about level with the nose base (#4, #14). Attached-to-semi-free lobes.

### Hair
- **Very short, tightly curled (type 4) black hair.** About 1.5–2 cm on top, with a **low/mid fade** on the sides and back (#4, #14). Crisp line-up at the forehead and temples.
- Dense, uniform texture on top. No parting.

### Skin
- **Medium-brown / olive-brown skin** (Fitzpatrick IV–V), warm undertone. The forehead and nose catch specular highlight. The beard area is darker from hair shadow.
- No visible scars or moles at this photo resolution. **I invented none.**

### Body
- From #9 (full body), #3 and #8:
  - **Slim, lean, athletic build** with narrow waist and hips. Shoulders moderately broad relative to the waist.
  - **Tall-proportioned.** Long legs and long arms, about 7.5 head heights total. Assumed height **1.80 m**; it cannot be measured from the photos.
  - Long neck with visible sternocleidomastoid and a slight forward head carriage.
  - Long hands with slender fingers (#1, #11 and #13).

### Clothing seen
- Frequently a **plain black crew-neck T-shirt** (#1, #9, #14), also a white or light-blue traditional *daraa* robe.
- The 3D outfit follows the brief's elegant, minimalist black direction and his own black tee. It is a fitted black crew-neck T-shirt, black tailored trousers and black leather shoes.

### Signature pose
- #1 shows his natural smoking gesture: **cigarette held between the index and middle fingers of the RIGHT hand**, palm toward the face, wrist bent, elbow down. The 3D pose uses the right hand for the cigarette.

## 3. What is reliable vs. estimated

| Aspect | Confidence | Note |
|---|---|---|
| Frontal proportions (eyes, nose, mouth, face width/height) | High | 7 photos fused, 3 near-frontal neutral |
| Nose projection / profile depth | Medium | One 3/4 view (#4) plus MediaPipe depth estimates |
| Ear shape | Medium-low | Small in every photo |
| Skull back shape | Medium | #14 and #4 |
| Height | Low | No scale reference. Assumed 1.80 m |
| Skin texture detail (pores) | Low | Compressed photos. Procedural micro detail added |

## 4. Modelling decisions derived from this analysis
1. **Base mesh:** MakeHuman/MPFB2 (CC0) male, about 25 years old, lean. Macros were tuned toward the measured proportions, starting from an African/Caucasian mix.
2. **Face fit:** the base head's landmarks were found automatically. I rendered the base head, ran the same landmark detector on the render and ray-cast the points onto the mesh. I then warped the face with an RBF so its 478 landmarks match the fused target. Jaw and chin targets were pulled about 6 mm inward to account for beard thickness, because the beard is modelled as separate volume.
3. **Texture:** the primary frontal photo (#1) is projected onto the fitted face for colour, blended into a matched base skin.
4. **Beard and hair:** separate mesh shells with alpha and normal detail, which work in Three.js. Particle hair does not export to glTF.
