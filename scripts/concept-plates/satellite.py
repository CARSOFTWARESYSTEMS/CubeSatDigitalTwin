"""The real satellite images of the film: the flood of May 2022 in the Brahmaputra valley, Assam, India, and the same
place in the dry season before it. Copernicus Sentinel-2 level-2A true-colour images at 10 m, tiles 46RDQ and 46RDP, 28 May 2022 (S2B) and
15 February 2022 (S2A), from the public archive sentinel-cogs on Amazon S3 (see THIRD_PARTY_NOTICES.md).
    python3 -I satellite.py SRC OUT [--check FILE]      SRC holds flood_DQ.tif flood_DP.tif dry_DQ.tif dry_DP.tif
The map is made from the two images by colour alone: an illustration of the method, not a flood product."""
import os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as nd

Image.MAX_IMAGE_PIXELS = None
src, out = sys.argv[1:3]; X, Y = 5000, 9160; N = 2560          # the corner of the picture in tile 46RDQ, pixels of 10 m
WX, WY, WN = X + N // 2 - 3072, Y + N // 2 - 3072, 6144         # the wider surroundings


def cut(name, x, y, n):
    """A square from the two tiles; 46RDP begins 9996 rows below 46RDQ."""
    S = Image.new("RGB", (n, n)); q = Image.open(f"{src}/{name}_DQ.tif").convert("RGB"); p = Image.open(f"{src}/{name}_DP.tif").convert("RGB")
    S.paste(p.crop((x, y - 9996, x + n, y - 9996 + n)), (0, 0)); part = q.crop((x, y, x + n, 10980)); S.paste(part, (0, 0)); return S


flood, dry = cut("flood", X, Y, N), cut("dry", X, Y, N)
f, d = (np.asarray(i.filter(ImageFilter.GaussianBlur(1.1))).astype(float) for i in (flood, dry))
bright = lambda a: a.mean(-1); warm = lambda a: a[..., 0] - a[..., 2]; green = lambda a: a[..., 1] - a[..., 0]
cloud = (f.min(-1) > 205)
# Water full of silt: light, warmer than it is blue, and not green. Compared with the dry image to leave out bare sand and fields.
silt = (bright(f) > 148) & (warm(f) > 26) & (green(f) < 6) & ~cloud
calm = (bright(f) > 118) & (warm(f) > 14) & (np.abs(green(f)) < 14) & (bright(f) - bright(d) > 24) & ~cloud
water = silt | calm
# A map for people leaves out what is smaller than a field: islands and ponds under about one hectare and a half.
water = nd.median_filter(water, 7)
for value in (True, False): lab, n = nd.label(water == value); size = np.bincount(lab.ravel()); water = np.where((size[lab] < 150) & (lab > 0), not value, water)
m = Image.fromarray((water * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.5))
road = Image.new("L", (N * 2, N * 2)); g = ImageDraw.Draw(road)
# Roads that stand out of the water, traced by hand from the image (pixels of flood.png, whose corner is 4400, 8600).
for line in ([(2166, 2043), (2162, 2063), (2157, 2080), (2147, 2100), (2145, 2117), (2142, 2142), (2132, 2157), (2127, 2175), (2135, 2185), (2135, 2205), (2128, 2233), (2120, 2257), (2115, 2277), (2110, 2300), (2103, 2317)],
             [(2220, 2046), (2222, 2013), (2227, 1988), (2247, 1963), (2257, 1940), (2262, 1928), (2293, 1927), (2327, 1925), (2360, 1903)]):
    g.line([((x + 4400 - X) * 2, (y + 8600 - Y) * 2) for x, y in line], fill=255, width=9, joint="curve")
road = road.resize((N, N), Image.LANCZOS); M = Image.merge("RGB", (m, Image.fromarray((cloud * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.5)), road))
if "--check" in sys.argv:
    a = np.asarray(flood).astype(float); k = np.asarray(m)[..., None] / 255.0; a = a * (1 - 0.55 * k) + np.array([30, 110, 220]) * 0.55 * k; a[np.asarray(road) > 100] = (255, 60, 0)
    S = Image.new("RGB", (2400, 1200)); S.paste(Image.fromarray(a.astype(np.uint8)).resize((1200, 1200), Image.LANCZOS), (0, 0)); S.paste(dry.resize((1200, 1200), Image.LANCZOS), (1200, 0)); S.save(sys.argv[sys.argv.index("--check") + 1], quality=90)
wide, back = cut("flood", WX, WY, WN).resize((1536, 1536), Image.LANCZOS), cut("dry", WX, WY, WN).resize((1536, 1536), Image.LANCZOS); w, b = np.asarray(wide).astype(float), np.asarray(back).astype(float)
gap = Image.fromarray(((w.sum(-1) < 12) * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(3)); k = np.asarray(gap)[..., None] / 255.0
# Outside the flood image's own strip the dry image goes on, at the same brightness.
both = (w.sum(-1) > 30) & (b.sum(-1) > 30) & (w.min(-1) < 190); b = b * (np.median(w[both], 0) / np.median(b[both], 0)); wide = Image.fromarray(np.clip(w * (1 - k) + b * k, 0, 255).astype(np.uint8))
os.makedirs(out, exist_ok=True); low = lambda i: i.resize((N // 2, N // 2), Image.LANCZOS)
for name, im, q in (("sat-flood", flood, 80), ("sat-flood-s", low(flood), 80), ("sat-dry", dry, 78), ("sat-dry-s", low(dry), 78), ("sat-map", M.resize((N // 2, N // 2), Image.LANCZOS), 88), ("sat-wide", wide, 78)):
    im.save(f"{out}/{name}.webp", quality=q, method=6, lossless=name == "sat-map"); print(name, im.size, round(os.path.getsize(f"{out}/{name}.webp") / 1024), "KB")
