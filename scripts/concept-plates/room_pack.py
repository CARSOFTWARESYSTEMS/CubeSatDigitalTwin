"""The room's two pictures for the web. Blender's python: room_pack.py read DIR; any python with Pillow and SciPy: room_pack.py write DIR OUT
Both hold sqrt(x / (1 + x)) of the linear light x, so that lamps keep their strength in eight bits; room.ts undoes it."""
import os, sys
import numpy as np

mode, d = sys.argv[1:3]
if mode == "read":
    import OpenImageIO as oiio
    for n in ("room", "room-back"): np.save(f"{d}/{n}.npy", oiio.ImageInput.open(f"{d}/{n}.exr").read_image(oiio.FLOAT)[..., :3].astype(np.float32))
    sys.exit()
from PIL import Image
from scipy.signal import fftconvolve

def lens(a, deg):
    """Out of focus: every point becomes the disc of an open lens, with a slightly brighter rim."""
    h, w = a.shape[:2]; r = deg / 360 * w; n = int(r) + 2; y, x = np.mgrid[-n:n + 1, -n:n + 1]; q = np.hypot(x, y); k = np.clip(r + 0.5 - q, 0, 1) * (0.85 + 0.3 * (q / r) ** 4); k /= k.sum()
    b = np.concatenate((a[:, -2 * n:], a, a[:, :2 * n]), 1); b = np.pad(b, ((2 * n, 2 * n), (0, 0), (0, 0)), mode="edge"); return np.stack([fftconvolve(b[..., c], k, mode="same")[2 * n:-2 * n, 2 * n:-2 * n] for c in range(3)], -1)
def save(a, size, name, q):
    h, w = a.shape[:2]; f = w // size; a = a[:h // f * f, :w // f * f].reshape(h // f, f, w // f, f, 3).mean((1, 3)); a = np.maximum(a, 0); e = np.sqrt(a / (1 + a)); e = e + (np.random.default_rng(1).random(e.shape[:2])[..., None] - 0.5) / 255
    Image.fromarray(np.clip(e * 255 + 0.5, 0, 255).astype(np.uint8)).save(f"{sys.argv[3]}/{name}.webp", quality=q, method=6); print(name, w // f, round(os.path.getsize(f"{sys.argv[3]}/{name}.webp") / 1024), "KB")

save(np.load(f"{d}/room.npy"), 1024, "room-light", 92); save(lens(np.load(f"{d}/room-back.npy"), 0.85), 2048, "room-back", 86)
