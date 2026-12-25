"""Original soundtrack for the portfolio video, synthesized from scratch (no samples, no third-party music).

Cinematic electronic / ambient, 120 BPM, A minor. Every section change lands on a cue of the edit:
    0 opening · 5 identity · 11 about & skills · 20 projects · 29 contact · 35.5 closing · 42.5 end

    python tools/promo/music.py out.wav
"""
import sys
import numpy as np
from scipy.signal import fftconvolve, butter, sosfilt

SR = 48000
DUR = 42.5
CUES = [0, 5, 11, 20, 29, 35.5, DUR]
BEAT = 0.5
rng = np.random.default_rng(60)
N = int(SR * DUR)
t_all = np.arange(N) / SR


def hz(m):
    return 440 * 2 ** ((m - 69) / 12)


def env_adsr(n, a, r, sus=1.0):
    e = np.full(n, sus)
    na, nr = max(1, int(a * SR)), max(1, int(r * SR))
    e[:na] *= np.linspace(0, 1, na)
    e[-nr:] *= np.linspace(1, 0, nr)
    return e


def lp(x, f, order=2):
    return sosfilt(butter(order, f, 'low', fs=SR, output='sos'), x)


def hp(x, f, order=2):
    return sosfilt(butter(order, f, 'high', fs=SR, output='sos'), x)


def bp(x, lo, hi):
    return sosfilt(butter(2, [lo, hi], 'band', fs=SR, output='sos'), x)


def place(buf, x, at, gain=1.0, pan=0.0):
    i = int(at * SR)
    if i >= N:
        return
    x = x[: N - i]
    l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
    buf[0, i:i + len(x)] += x * gain * l * 1.414
    buf[1, i:i + len(x)] += x * gain * r * 1.414


def saw(f, n, phase=0.0):
    ph = (np.arange(n) * f / SR + phase) % 1.0
    return 2 * ph - 1


def level(t, pts):
    """piecewise-linear automation"""
    xs, ys = zip(*pts)
    return np.interp(t, xs, ys)


pads = np.zeros((2, N))
bass = np.zeros((2, N))
drums = np.zeros((2, N))
arp = np.zeros((2, N))
fx = np.zeros((2, N))

# chords, 2 bars (4 s) each: Am9 · Fmaj7 · C(add9) · G6/B — voiced low and wide
PROG = [[57, 60, 64, 67, 71], [53, 57, 60, 64, 69], [48, 55, 60, 62, 64], [47, 55, 59, 62, 64]]
ROOTS = [33, 29, 36, 35]
CH = 4.0

# --- pads: detuned saws, slowly opening filter, long crossfades
for k, start in enumerate(np.arange(0, DUR, CH)):
    ch = PROG[k % 4]
    n = int((CH + 1.5) * SR)
    for side, det in ((0, -0.07), (1, 0.07)):
        x = np.zeros(n)
        for m in ch:
            for d in (-det, det, 0.0):
                x += saw(hz(m + d / 1.0), n, rng.random())
        cutoff = float(level(start, [(0, 500), (5, 900), (11, 1500), (20, 2200), (29, 1800), (35.5, 1100), (DUR, 600)]))
        x = lp(x, cutoff, 2) * env_adsr(n, 1.4, 1.5)
        pads[side, int(start * SR):int(start * SR) + n][: N - int(start * SR)] += x[: N - int(start * SR)] * 0.018

# --- sub bass from the identity cue: sine + soft octave, eighth-note pulse ducked by the kick
for k, start in enumerate(np.arange(0, DUR, CH)):
    f = hz(ROOTS[k % 4])
    n = int(CH * SR)
    tt = np.arange(n) / SR
    x = np.sin(2 * np.pi * f * tt) + 0.25 * np.sin(4 * np.pi * f * tt)
    x *= env_adsr(n, 0.05, 0.3)
    place(bass, x, start, 0.16)

# --- drums
def kick():
    n = int(0.55 * SR)
    tt = np.arange(n) / SR
    f = 46 + 90 * np.exp(-tt * 28)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt * 7.5)


def hat(open_=False):
    n = int((0.22 if open_ else 0.05) * SR)
    return hp(rng.standard_normal(n), 7500) * np.exp(-np.arange(n) / SR * (14 if open_ else 70))


def clap():
    n = int(0.3 * SR)
    x = bp(rng.standard_normal(n), 900, 4000)
    e = np.exp(-np.arange(n) / SR * 18)
    for d in (0.0, 0.012, 0.024):
        e += np.roll(np.exp(-np.arange(n) / SR * 120), int(d * SR)) * 0.6
    return x * e


K, HC, HO, CL = kick(), hat(), hat(True), clap()
duck = np.ones(N)
b = 5.0
while b < 35.5 - 1e-6:
    beat_in_bar = round((b - 5.0) / BEAT) % 4
    sec = 0 if b < 11 else 1
    if sec == 0:  # identity: heartbeat kick on 1, hats on the off-beat
        if beat_in_bar == 0:
            place(drums, K, b, 0.55)
        place(drums, HC, b + 0.25, 0.05, 0.3)
    else:
        if beat_in_bar in (0, 2) or (b >= 20 and beat_in_bar == 3 and round((b - 5) / 2) % 2 == 1):
            place(drums, K, b, 0.7)
            i = int(b * SR)
            duck[i:i + int(0.3 * SR)] = np.minimum(duck[i:i + int(0.3 * SR)], 0.35 + 0.65 * np.linspace(0, 1, int(0.3 * SR)))
        if beat_in_bar in (1, 3) and b >= 20:
            place(drums, CL, b, 0.14, 0.0)
        for s in (0.0, 0.25):
            place(drums, HC, b + s, 0.06 if s else 0.035, -0.25 if s else 0.25)
        if beat_in_bar == 3 and b >= 20:
            place(drums, HO, b + 0.25, 0.04, 0.4)
    b += BEAT
bass *= duck
pads *= 0.55 + 0.45 * duck

# --- arpeggio: plucked triangle, sixteenths over the chord, ping-pong delay
def pluck(f, dur=0.22):
    n = int(dur * SR)
    tt = np.arange(n) / SR
    ph = (tt * f) % 1
    tri = 2 * np.abs(2 * ph - 1) - 1
    return lp(tri, 3500, 1) * np.exp(-tt * 16)


step = BEAT / 4
pattern = [0, 2, 4, 2, 1, 3, 4, 3]
s = 5.0
i = 0
while s < 35.5 - 1e-6:
    ch = PROG[int(s // CH) % 4]
    note = ch[pattern[i % 8]] + 12 + (12 if (i % 16) in (6, 14) and s >= 20 else 0)
    g = float(level(s, [(5, 0.02), (11, 0.05), (20, 0.065), (29, 0.05), (35.5, 0.0)]))
    place(arp, pluck(hz(note)), s, g, 0.35 * np.sin(i * 0.7))
    s += step
    i += 1
d1, d2 = int(0.375 * SR), int(0.75 * SR)
arp[0, d1:] += arp[1, :-d1] * 0.35
arp[1, d2:] += arp[0, :-d2] * 0.25

# --- sound design
def riser(dur):
    n = int(dur * SR)
    tt = np.linspace(0, 1, n)
    x = rng.standard_normal(n)
    out = np.zeros(n)
    for a in range(0, n, 2048):  # sweeping band-pass, block by block
        c = 400 + 7000 * tt[a] ** 2
        out[a:a + 2048] = bp(x[a:a + 2048 + 512], c * 0.7, min(c * 1.4, 20000))[: len(out[a:a + 2048])]
    return out * tt ** 2.2


def impact():
    n = int(2.6 * SR)
    tt = np.arange(n) / SR
    boom = np.sin(2 * np.pi * np.cumsum(38 + 60 * np.exp(-tt * 9)) / SR) * np.exp(-tt * 2.2)
    air = lp(rng.standard_normal(n), 1800) * np.exp(-tt * 3.5) * 0.5
    return boom + air


def blip(f):
    n = int(0.06 * SR)
    tt = np.arange(n) / SR
    return np.sign(np.sin(2 * np.pi * f * tt)) * np.exp(-tt * 60) * 0.5 + np.sin(2 * np.pi * 2 * f * tt) * np.exp(-tt * 40) * 0.5


# opening: binary data blips emerging out of silence
for k in range(26):
    at = 0.4 + 4.3 * (k / 26) ** 0.8 + rng.random() * 0.12
    place(fx, blip(float(rng.choice([1760, 2093, 2349, 2637, 3136]))), at, 0.025 + 0.02 * k / 26, float(rng.uniform(-0.8, 0.8)))
# low drone under the opening
n0 = int(6 * SR)
tt = np.arange(n0) / SR
place(fx, np.sin(2 * np.pi * hz(33) * tt) * env_adsr(n0, 3.5, 1.5) * 0.9, 0, 0.12)
for c, dur, g in ((5, 2.2, 0.05), (11, 1.6, 0.045), (20, 1.6, 0.045), (29, 1.6, 0.04), (35.5, 2.5, 0.05)):
    place(fx, riser(dur), c - dur, g, 0)
for c, g in ((5, 0.32), (11, 0.22), (20, 0.2), (29, 0.18), (35.5, 0.34)):
    place(fx, impact(), c, g)
# small digital ticks with each card / section beat of the projects scene
for k in range(8):
    place(fx, blip(2637 if k % 2 else 3520), 20.25 + k * 1.0, 0.018, 0.6 if k % 2 else -0.6)

# --- reverb (synthetic decaying-noise impulse), mix and master
ir_n = int(3.2 * SR)
irt = np.arange(ir_n) / SR
ir = np.stack([lp(rng.standard_normal(ir_n), 6000) * np.exp(-irt * 1.9) for _ in range(2)])
ir /= np.abs(ir).sum(axis=1, keepdims=True) ** 0.5 * 12

dry = pads * 1.0 + bass + drums + arp * 1.0 + fx
wet_src = pads * 0.8 + arp * 1.2 + fx * 1.0 + drums * 0.15
wet = np.stack([fftconvolve(wet_src[c], ir[c])[:N] for c in range(2)])
mix = dry + wet * 0.55
mix = hp(mix, 28)

# overall arc: rise from silence, settle under the closing titles, fade out
master = level(t_all, [(0, 0.0), (0.6, 0.55), (5, 0.8), (11, 0.95), (29, 0.95), (35.5, 0.85), (40.5, 0.75), (DUR, 0.0)])
mix *= master
mix = np.tanh(mix * 1.4) / 1.4
rms = np.sqrt(np.mean(mix ** 2))
mix *= 10 ** (-17 / 20) / rms  # ~ -17 dBFS RMS: music sits under the picture, not over it
peak = np.abs(mix).max()
if peak > 0.89:
    mix *= 0.89 / peak

out = sys.argv[1] if len(sys.argv) > 1 else 'music.wav'
import wave
with wave.open(out, 'wb') as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes((mix.T * 32767).astype('<i2').tobytes())
print(f'{out}: {DUR}s, rms {20*np.log10(np.sqrt(np.mean(mix**2))):.1f} dBFS, peak {20*np.log10(np.abs(mix).max()):.1f} dBFS')
