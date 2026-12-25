"""Edit the recorded takes into the 1920×1080 promo video.

    python tools/promo/edit.py <work dir with take-intro/ take-journey/ take-closing/ titles/ music.wav> <out.mp4> <ffmpeg>

Timeline (seconds, cuts land on the soundtrack's cues):
    0–5      opening   intro take: the scene emerges from darkness, brightest parts first
    5–11.5   identity  journey take, played at 1× from here to 35.5: enter sweep, Identity section
    11.5–20  about     About, then the skills
    20–29    projects  project cards
    29–35.5  contact   GitHub, Instagram, WhatsApp
    35.5–42.5 closing  closing take: portal and avatar, closing titles, fade out
"""
import json
import subprocess
import sys
from functools import lru_cache
from pathlib import Path

import cv2
import numpy as np

W, H, FPS, DUR = 1920, 1080, 30, 42.5
work, out, ffmpeg = Path(sys.argv[1]), sys.argv[2], sys.argv[3]
cfg = json.loads((work / 'edit.json').read_text()) if (work / 'edit.json').exists() else {}
INTRO_AT = cfg.get('intro_at', 0.0)  # where in the intro take the opening starts
CLOSE_AT = cfg.get('close_at', 2.0)


@lru_cache(maxsize=48)
def load(take, i):
    d = work / f'take-{take}'
    n = len(list(d.glob('f*.jpg')))
    i = min(max(0, i), n - 1)
    return cv2.imread(str(d / f'f{i:05d}.jpg')).astype(np.float32)


def at(take, t):
    """frame of a take at time t, blending neighbours for fractional positions"""
    x = t * FPS
    i = int(np.floor(x))
    f = x - i
    a = load(take, i)
    return a if f < 1e-3 else a * (1 - f) + load(take, i + 1) * f


def smooth(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


def remap(t, pts):
    xs, ys = zip(*pts)
    return float(np.interp(t, xs, ys))


titles = {}
for n in ('left', 'right', 'bottom'):
    L = cv2.imread(str(work / 'titles' / f'title-{n}.png'), cv2.IMREAD_UNCHANGED).astype(np.float32)
    titles[n] = (L[..., :3], L[..., 3:] / 255)


def overlay(img, name, alpha, dy=0.0):
    if alpha <= 0:
        return img
    rgb, a = titles[name]
    if abs(dy) > 0.25:
        M = np.float32([[1, 0, 0], [0, 1, dy]])
        rgb = cv2.warpAffine(rgb, M, (W, H))
        a = cv2.warpAffine(a, M, (W, H))[..., None]
    a = a * alpha
    return img * (1 - a) + rgb * a


def journey(t_out):
    # piecewise time remap: output time → journey take time
    return t_out - 5.0  # recorded at final timing: no retiming, no frame blending


# opening zones (intro framing: portal centred at 960,535, ring radius ~455 px)
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
rr = np.hypot(xx - 960, yy - 535)
band = lambda v, a, b: np.clip((v - a) / (b - a), 0, 1)
Z_RING = (band(rr, 405, 425) * (1 - band(rr, 495, 515)))[..., None]
Z_IN = (1 - band(rr, 405, 425))[..., None]
Z_TEXT = np.maximum((1 - band(np.abs(yy - 520), 190, 230)) * np.maximum(1 - band(xx, 470, 520), band(xx, 1400, 1450)),
                    1 - band(yy, 50, 70))[..., None]  # gate titles and the top bar
Z_OUT = np.clip(1 - Z_RING - Z_IN - Z_TEXT, 0, 1)
ANG = ((np.arctan2(xx - 960, -(yy - 535)) / (2 * np.pi)) % 1.0)[..., None]  # 0 at the top, clockwise


def emerge(img, k):
    """luminance threshold falling from white to black: brightest details appear first"""
    thr = (1 - smooth(k)) * 240
    return np.clip((img - thr) / max(1e-3, 255 - thr) * 255, 0, 255) * smooth(k * 4)


def opening(img, t):
    # binary field first, then the portal ring, then the avatar, then the welcome title
    k = lambda a, b: (t - a) / (b - a)
    base = cv2.GaussianBlur(img, (0, 0), 14)
    detail = img - base  # binary glyphs and fine ticks, without the ambient light
    out = np.clip(detail * (4.0 - 3.0 * smooth(k(1.2, 3.0))) * smooth(k(0.1, 1.4)) + base * smooth(k(1.6, 3.4)), 0, 255)
    sweep = np.clip((k(1.1, 2.3) * 1.08 - ANG) / 0.08, 0, 1)  # the portal ring draws itself clockwise
    return (Z_OUT * out + Z_RING * img * sweep
            + Z_IN * emerge(img, k(2.0, 3.9)) + Z_TEXT * img * smooth(k(3.0, 4.0)))


def frame(t):
    if t < 5:
        img = opening(at('intro', INTRO_AT + t), t)
    elif t < 35.5:
        img = at('journey', journey(t))
        if t < 5.4:  # dissolve from the opening into the enter sweep (same shot, same state)
            w = smooth((t - 5) / 0.4)
            img = at('intro', INTRO_AT + t) * (1 - w) + img * w
    else:
        img = at('closing', CLOSE_AT + (t - 35.5))
        if t < 36.3:  # contact → closing: short dissolve on the impact
            w = smooth((t - 35.5) / 0.8)
            img = at('journey', min(31.6, journey(35.5) + (t - 35.5))) * (1 - w) + img * w
        # closing titles: left, right, then the address
        for name, start in (('left', 36.4), ('right', 36.9), ('bottom', 37.6)):
            a = smooth((t - start) / 0.9)
            img = overlay(img, name, a, dy=(1 - a) * 22)
        img = img * smooth((DUR - t) / 1.4)  # fade out to black
    return np.clip(img, 0, 255).astype(np.uint8)


if len(sys.argv) > 4:  # preview stills: edit.py work out_dir ffmpeg t1,t2,...
    Path(out).mkdir(parents=True, exist_ok=True)
    for t in map(float, sys.argv[4].split(',')):
        cv2.imwrite(f'{out}/t{t:05.2f}.jpg', frame(t))
    sys.exit(0)

cmd = [ffmpeg, '-y', '-loglevel', 'error',
       '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
       '-i', str(work / 'music.wav'),
       '-map', '0:v', '-map', '1:a',
       '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-profile:v', 'high', '-level', '4.2',
       '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
       '-g', '60', '-bf', '2', '-x264-params', 'colorprim=bt709:transfer=bt709:colormatrix=bt709',
       '-c:a', 'aac', '-b:a', '256k', '-ar', '48000',
       '-t', str(DUR), '-movflags', '+faststart', out]
p = subprocess.Popen(cmd, stdin=subprocess.PIPE)
n = int(round(DUR * FPS))
for f in range(n):
    p.stdin.write(frame(f / FPS).tobytes())
    if f % 150 == 0:
        print(f'{f}/{n}', flush=True)
p.stdin.close()
sys.exit(p.wait())
