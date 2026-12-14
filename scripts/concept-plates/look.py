"""A quick look at a plate as the film would show it: the slices together, with haze, through the film's tone curve.
blender-python look.py DIR SHOT OUT.png [exposure] [haze per km] [fog height m]"""
import json, sys
import numpy as np, OpenImageIO as oiio


def read(path):
    b = oiio.ImageBuf(path); s = b.spec(); p = np.asarray(b.get_pixels(oiio.FLOAT)); n = [c.split(".")[-1] if "Combined" in c else "Z" if "Depth" in c else "M" if "IndexMA" in c else c for c in s.channelnames]
    return np.stack([p[..., n.index(k)] for k in "RGBA"], -1), p[..., n.index("Z")], (p[..., n.index("M")] if "M" in n else 0 * p[..., 0])


def aces(c):
    A = np.array([[0.59719, 0.35458, 0.04823], [0.07600, 0.90834, 0.01566], [0.02840, 0.13383, 0.83777]]); B = np.array([[1.60475, -0.53108, -0.07367], [-0.10208, 1.10813, -0.00605], [-0.00327, -0.07276, 1.07602]])
    c = c @ A.T; c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.4329510) + 0.238081); c = np.clip(c @ B.T, 0, 1)
    return np.where(c < 0.0031308, c * 12.92, 1.055 * np.power(np.maximum(c, 1e-9), 1 / 2.4) - 0.055)


if __name__ == "__main__":
    d, shot, out = sys.argv[1:4]; ex, haze, hh = (float(x) for x in (sys.argv[4:] + ["1", "0.12", "400"][len(sys.argv) - 4:])); J = json.load(open(f"{d}/{shot}.json")); n = len(J["cut"]) + 1; pic = None
    for i in ["sky", *range(n - 1, -1, -1)]:
        c, z, _ = read(f"{d}/{shot}-{i}.exr"); h, w, _ = c.shape
        if pic is None:
            x, y = np.meshgrid((np.arange(w) + 0.5) / w * 2 - 1, 1 - (np.arange(h) + 0.5) / h * 2); V = np.array(J["forward"]) + x[..., None] * J["tan"][0] * np.array(J["right"]) + y[..., None] * J["tan"][1] * np.array(J["up"]); pic = np.zeros((h, w, 3))
        sky = z > 5e4; P = np.array(J["eye"]) + V * np.minimum(z, 3e4)[..., None]; dist = np.linalg.norm(V, axis=-1) * np.minimum(z, 3e4) / 1000; m = np.exp(-np.maximum(0, (P[..., 2] + J["eye"][2]) / 2) / hh); f = np.where(sky, 0, 1 - np.exp(-haze * dist * m))[..., None]
        air = np.array([0.62, 0.70, 0.82]) * 0.75; a = np.clip(c[..., 3:], 0, 1); rgb = c[..., :3] * (1 - f) + air * f * a; pic = rgb + pic * (1 - a)
    v = (255 * aces(pic * ex) + 0.5).clip(0, 255).astype(np.uint8); b = oiio.ImageBuf(oiio.ImageSpec(w, h, 3, oiio.UINT8)); b.set_pixels(oiio.ROI(0, w, 0, h), v); b.write(out); print(out, w, h, "mean", pic.mean())
