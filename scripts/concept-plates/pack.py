"""Turns the renders of one plate into what the film loads (assets/concept-design/plates).
  Blender's python:  pack.py read DIR SHOT       EXR -> npy
  system python3:    pack.py write DIR SHOT OUT EXPOSURE [QUALITY]
Colour goes through the film's own tone curve (the shader undoes it, so 8 bits are enough). A second picture per slice
holds: R distance (log, within the slice), G height above the river's normal level (-4 to 12 m), B leaves."""
import json, os, sys
import numpy as np

mode, d, shot = sys.argv[1:4]; J = json.load(open(f"{d}/{shot}.json")); N = len(J["cut"]) + 1
if mode == "read":
    from look import read
    for k in ["sky", *range(N)]: c, z, m = read(f"{d}/{shot}-{k}.exr"); np.save(f"{d}/{shot}-{k}.npy", np.concatenate([c, z[..., None], m[..., None]], -1).astype(np.float32))
    sys.exit()
from PIL import Image
from scipy import ndimage as nd

out, ex, Q = sys.argv[4], float(sys.argv[5]), int((sys.argv + ["80"])[6]); W, H = J["size"]


def curve(c):
    A = np.array([[0.59719, 0.35458, 0.04823], [0.07600, 0.90834, 0.01566], [0.02840, 0.13383, 0.83777]]); B = np.array([[1.60475, -0.53108, -0.07367], [-0.10208, 1.10813, -0.00605], [-0.00327, -0.07276, 1.07602]])
    c = np.maximum(c, 0) @ A.T; c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.4329510) + 0.238081); c = np.clip(c @ B.T, 0, 0.985); return np.where(c < 0.0031308, c * 12.92, 1.055 * np.power(np.maximum(c, 1e-9), 1 / 2.4) - 0.055)


def small(a, w, h): return np.asarray(Image.fromarray(a.astype(np.float32)).resize((w, h), Image.BOX)) if a.ndim == 2 else np.stack([small(a[..., i], w, h) for i in range(a.shape[-1])], -1)
def save(a, name, q, **kw): im = Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)); im.save(f"{out}/{shot}-{name}.webp", quality=q, method=6, **kw); return im


x, y = np.meshgrid((np.arange(W) + 0.5) / W * 2 - 1, 1 - (np.arange(H) + 0.5) / H * 2); up = J["forward"][2] + x * J["tan"][0] * J["right"][2] + y * J["tan"][1] * J["up"][2]
edges = [0.8, *J["cut"], 60000.0]; sky = np.load(f"{d}/{shot}-sky.npy")[..., :3]; both = sky.copy(); front = np.full((H, W), 60000.0); high = np.full((H, W), 12.0); info = []
save(curve(small(sky, W // 2, H // 2) * ex), "sky", Q + 6)
for i in range(N - 1, -1, -1):
    a = np.load(f"{d}/{shot}-{i}.npy"); c, al, z, leaf = a[..., :3], np.clip(a[..., 3], 0, 1), a[..., 4], a[..., 5]; 
    # Seen from under the ground: a slice begins inside the hill or the plain there. Nothing of it may show.
    if i: under = np.asarray(Image.fromarray(np.load(f"{d}/{shot}-under-{i}.npy").astype(np.uint8) * 255).resize((W, H), Image.BILINEAR)) > 100; al = np.where(nd.binary_dilation(under, iterations=2), 0, al)
    solid = al > 0.35
    both = c + both * (1 - al[..., None]); front = np.where(al > 0.5, z, front); h = np.clip(J["eye"][2] + z * up, -4, 12); high = np.where(al > 0.5, h, high)
    # Outside the solid parts the colours and distances of the nearest solid pixel go on, so that edges stay clean.
    near = nd.distance_transform_edt(~solid, return_distances=False, return_indices=True) if solid.any() else np.indices(solid.shape)
    col = np.where(al[..., None] > 0.02, c / np.maximum(al[..., None], 0.02), 0); col = np.where(solid[..., None], col, np.where(al[..., None] > 0.1, 0.5 * col + 0.5 * col[tuple(near)], col[tuple(near)])); zz = np.where(solid, z, z[tuple(near)]); lo, hi = max(edges[i] * 0.96, 0.98 * float(z[solid].min())) if solid.any() else edges[i] * 0.96, min(edges[i + 1], 1.02 * float(z[solid].max())) if solid.any() else edges[i + 1]
    im = Image.fromarray((np.clip(np.concatenate([curve(col * ex), al[..., None]], -1), 0, 1) * 255 + 0.5).astype(np.uint8)); im.save(f"{out}/{shot}-{i}.webp", quality=Q, alpha_quality=70, method=6); im.resize((W // 2, H // 2), Image.LANCZOS).save(f"{out}/{shot}-{i}-s.webp", quality=Q, alpha_quality=70, method=6)
    w2, h2 = W // 2, H // 2; D = small(np.log(np.clip(zz, lo, hi) / lo) / np.log(hi / lo), w2, h2); G = small((np.where(solid, h, 12) + 4) / 16, w2, h2); L = small(np.where(solid, leaf, 0), w2, h2)
    save(np.stack([D, G, L], -1), f"{i}-d", 88); info.append([lo, hi])
w2, h2 = W // 3, H // 3; save(curve(small(both, w2, h2) * ex), "all", 84); save(np.stack([small(np.log(np.clip(front, 1, 60000)) / np.log(60000), w2, h2), small((high + 4) / 16, w2, h2), 0 * small(high, w2, h2)], -1), "all-d", 90)
J2 = {k: J[k] for k in ("eye", "right", "up", "forward", "tan", "sun", "stand") if k in J}; J2["light"] = [round(v * ex, 4) for v in J["light"]]; J2["slices"] = [[round(float(v), 3) for v in q] for q in info]
json.dump({k: ([round(float(q), 6) for q in v] if isinstance(v, list) and v and not isinstance(v[0], list) else v) for k, v in J2.items()}, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../packages/three/src/concept/plates", f"{shot}.json"), "w"), separators=(",", ":"))
print(shot, {f: round(os.path.getsize(f"{out}/{f}") / 1024) for f in sorted(os.listdir(out)) if f.startswith(shot + "-")}, "KB")
