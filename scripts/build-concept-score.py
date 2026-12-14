#!/usr/bin/env python3
"""Music and quiet room sounds of the Concept Design film, computed from nothing: no samples, no recordings, no models.

  score.m4a        a slow pad with a few bells, 160 s; begins and ends in silence, so it can repeat
  air-valley.m4a   wind over an open valley          (scene 3)
  air-rain.m4a     steady rain                       (scenes 4 and 5, until the climb leaves the weather)
  air-room.m4a     ventilation of a clean room       (scenes 18 to 20 and 31 to 33)

No sound is given to anything in space. The launch of scene 34 is seen from above the air, so it has none either. The files are mastered at their playing level, because an iPhone does not let a
page change the volume. Usage: ~/.venvs/cubetwin-narration/bin/python scripts/build-concept-score.py   (needs ffmpeg)
"""
import os, subprocess, tempfile
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfiltfilt

SR = 44100
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets/concept-design/audio")
rng = np.random.default_rng(49)
hz = lambda midi: 440 * 2 ** ((midi - 69) / 12)


def band(x, lo=None, hi=None, order=2):
    if lo and hi: s = butter(order, [lo, hi], "bandpass", fs=SR, output="sos")
    elif lo: s = butter(order, lo, "highpass", fs=SR, output="sos")
    else: s = butter(order, hi, "lowpass", fs=SR, output="sos")
    return sosfiltfilt(s, x, axis=0)


def wrap(x, n):
    """Adds everything after n samples back to the start, so that a loop has no seam."""
    y = x[:n].copy()
    for k in range(n, len(x), n): y[: len(x[k:k + n])] += x[k:k + n]
    return y


def hall(x, seconds, wet):
    n = int(seconds * SR); t = np.arange(n) / SR
    ir = rng.standard_normal((n, 2)) * np.exp(-t * 5.2 / seconds)[:, None] * np.clip(t / 0.04, 0, 1)[:, None]
    ir = band(ir, 140, 3800); ir /= np.sqrt((ir ** 2).sum(0))
    m = len(x) + n
    y = np.fft.irfft(np.fft.rfft(x, m, axis=0) * np.fft.rfft(ir, m, axis=0), m, axis=0)
    out = np.zeros((m, 2)); out[: len(x)] = x * (1 - wet); return out + y * wet


def voice(f, seconds, attack, release, bright, gain, pan):
    """One held tone: three slightly detuned copies of a soft harmonic series that opens and closes slowly."""
    n = int((seconds + release) * SR); t = np.arange(n) / SR
    env = np.clip(t / attack, 0, 1) ** 1.6 * np.clip((seconds + release - t) / release, 0, 1) ** 1.6
    swell = 0.5 - 0.5 * np.cos(2 * np.pi * np.clip(t / (seconds + release), 0, 1)); y = np.zeros((n, 2))
    for d, side in ((-0.0016, -0.5), (0.0, 0.0), (0.0019, 0.5)):
        ph = 2 * np.pi * f * (1 + d) * t + rng.uniform(0, 6.28); s = np.zeros(n)
        for h in range(1, 9):
            if f * h > 5200: break
            s += np.sin(h * ph + rng.uniform(0, 6.28)) * h ** -(2.6 - bright * swell)
        p = np.clip(pan + side, -1, 1); y[:, 0] += s * np.sqrt((1 - p) / 2); y[:, 1] += s * np.sqrt((1 + p) / 2)
    return y * env[:, None] * gain


def bell(f, gain, pan):
    n = int(7 * SR); t = np.arange(n) / SR
    s = np.sin(2 * np.pi * f * t + 0.7 * np.exp(-t * 2.2) * np.sin(2 * np.pi * 2.005 * f * t)) * np.exp(-t * 0.85) + 0.18 * np.sin(2 * np.pi * 3.01 * f * t) * np.exp(-t * 2.4)
    s *= np.clip(t / 0.012, 0, 1) * gain
    return np.stack([s * np.sqrt((1 - pan) / 2), s * np.sqrt((1 + pan) / 2)], 1)


def score():
    # Ten chords of 16 s around D. Bass, then the voices above it; the last one thins out to the open fifth of the first.
    chords = [(38, 57, 62, 64), (35, 54, 62, 66), (31, 55, 59, 66), (33, 52, 57, 62), (38, 54, 61, 64),
              (36, 55, 59, 64), (31, 50, 59, 62), (28, 55, 59, 62), (33, 52, 59, 64), (38, 57, 62)]
    # Bells: (chord, second within it, note). Few, and never two close together.
    bells = [(0, 9, 74), (1, 3, 78), (1, 11, 76), (2, 6, 74), (3, 9, 71), (4, 4, 73), (4, 12, 69), (5, 7, 76), (6, 5, 74), (6, 13, 71), (7, 8, 78), (8, 4, 76), (8, 11, 74), (9, 2, 69)]
    bar, total = 16, 160; buf = np.zeros(((total + 20) * SR, 2))
    def put(x, at): k = int(at * SR); buf[k:k + len(x)] += x[: len(buf) - k]
    for i, c in enumerate(chords):
        held = bar - 2 if i < 9 else bar - 9
        put(voice(hz(c[0]), held, 4.0, 6.0 if i < 9 else 5.0, 0.2, 0.30, 0.0), i * bar)
        for j, m in enumerate(c[1:]): put(voice(hz(m), held - j * 0.6, 5.5, 6.5 if i < 9 else 5.0, 0.75, 0.135 - 0.018 * j, (-0.4, 0.35, 0.05)[j]), i * bar + j * 0.9)
    for i, at, m in bells: put(bell(hz(m), 0.055, rng.uniform(-0.6, 0.6)), i * bar + at)
    y = hall(buf, 5.0, 0.42)[: total * SR]; y = band(y, 32); y = band(y, None, 7500)
    t = np.arange(len(y)) / SR
    return y * (np.clip(t / 3, 0, 1) * np.clip((total - t) / 5, 0, 1))[:, None]


def noise(seconds, extra=2):
    return rng.standard_normal((int((seconds + extra) * SR), 2))


def loop(x, seconds):
    """Cross-fades the tail of x over its start."""
    n = int(seconds * SR); k = len(x) - n; f = np.linspace(0, np.pi / 2, k)[:, None]
    y = x[:n].copy(); y[:k] = y[:k] * np.sin(f) + x[n:] * np.cos(f); return y


def slow(seconds, every, depth):
    n = int(seconds * SR); k = int(seconds / every) + 2
    return 1 + depth * np.interp(np.arange(n) / SR, np.arange(k) * every, rng.uniform(-1, 1, k))


def valley():
    s = 32; x = noise(s); g = slow(s + 2, 3.5, 0.7)[:, None]
    return loop(band(x, 90, 420) * g * 1.0 + band(noise(s), 500, 1500) * g ** 2 * 0.10, s)


def rain():
    s = 30; x = band(noise(s), 900, 9000, 1) * 0.32 + band(noise(s), 180, 900, 1) * 0.14
    n = len(x); drops = np.zeros((n, 2))
    for _ in range(s * 34):
        k = rng.integers(0, n - 900); f = rng.uniform(1100, 3600); t = np.arange(900) / SR; p = rng.uniform(0, 1)
        d = np.sin(2 * np.pi * f * t) * np.exp(-t * rng.uniform(180, 420)) * rng.uniform(0.05, 0.4) ** 1.5
        drops[k:k + 900, 0] += d * p; drops[k:k + 900, 1] += d * (1 - p)
    return loop(x * slow(s + 2, 4, 0.18)[:, None] + drops * 1.4, s)


def room():
    s = 24; t = np.arange((s + 2) * SR) / SR
    hum = sum(a * np.sin(2 * np.pi * f * t) for f, a in ((50, 0.05), (100, 0.07), (150, 0.02)))
    return loop(band(noise(s), 60, 520, 1) * 0.5 + band(noise(s), 520, 3000, 1) * 0.07 + hum[:, None], s)


def save(name, x, lufs, rate):
    x = x / np.abs(x).max() * 0.5
    with tempfile.TemporaryDirectory() as d:
        w = os.path.join(d, "a.wav"); sf.write(w, x, SR, subtype="FLOAT")
        r = subprocess.run(["ffmpeg", "-hide_banner", "-i", w, "-af", "ebur128", "-f", "null", "-"], capture_output=True, text=True).stderr
        now = float(r[r.rindex("I:"):].split()[1]); g = lufs - now
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", w, "-af", f"volume={g:.2f}dB,alimiter=limit=0.7:level=false", "-c:a", "aac", "-b:a", rate, "-movflags", "+faststart", "-map_metadata", "-1", os.path.join(OUT, name + ".m4a")], check=True)
    print(f"{name:12s} {len(x) / SR:6.1f} s  {now:6.1f} -> {lufs} LUFS  {os.path.getsize(os.path.join(OUT, name + '.m4a')) // 1024} KB")


if __name__ == "__main__":
    save("score", score(), -29, "80k")
    save("air-valley", valley(), -38, "48k"); save("air-rain", rain(), -33, "64k"); save("air-room", room(), -41, "40k")
