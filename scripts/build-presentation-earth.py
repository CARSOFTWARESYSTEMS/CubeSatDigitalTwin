#!/usr/bin/env python3
"""Earth imagery of the /presentation scenes, built from public NASA sources (provenance: THIRD_PARTY_NOTICES.md).

Sources, downloaded into --src by --fetch:
  * NASA EOSDIS GIBS, layer VIIRS_NOAA20_CorrectedReflectance_TrueColor (real clouds): the 14 January 2023 global mosaic,
    the 21 March 2023 mosaic for the latitudes in polar night in January, 50-95 E, 5 S-40 N at 4096 x 4096 (14 January),
    and the close-ups in GROUND at about 0.45 km per pixel, close to the instrument's own 375 m.
  * Blue Marble: Next Generation, November 2004 (land/ocean mask, and the gaps near the poles).
  * Black Marble 2016, 3 km (city lights).

The daily mosaic shows the instrument's own Sun-glint streaks over open ocean; the scenes compute glint from their own
Sun direction, so the smooth part of the streaks is removed over ocean. Nothing else is painted in or removed.
Needs Pillow and NumPy. Usage: python3 scripts/build-presentation-earth.py --src <folder> [--fetch]
"""
import argparse
import os
import urllib.request

import numpy as np
from PIL import Image, ImageFilter

Image.MAX_IMAGE_PIXELS = None
GIBS = ("https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.1.1&SRS=EPSG:4326"
        "&FORMAT=image/jpeg&LAYERS=VIIRS_NOAA20_CorrectedReflectance_TrueColor&TIME={t}&BBOX={b}&WIDTH={w}&HEIGHT={h}")
NASA = "https://assets.science.nasa.gov/content/dam/science/esd/eo/images"
REGION = (50.0, -5.0, 95.0, 40.0)  # west, south, east, north (degrees)
# Close-ups of the ground below each orbital shot: west, south, east, north (degrees), width, height (pixels), day.
# The same table is in packages/three/src/cinema/sky.ts (a test compares them).
GROUND = {
    "siberia": (66, 50, 90, 69, 3072, 4096, "2023-03-21"),
    "steppe": (61, 43, 94, 60, 4608, 4096, "2023-03-21"),
    "mongolia": (92, 43, 106, 56, 2560, 3328, "2023-03-21"),
    "india": (63, 1, 83, 20, 4608, 4352, "2023-01-14"),
    "arabian": (57, 2, 70, 15, 3072, 3072, "2023-01-14"),
    "southern": (55, -52, 77, -33, 4096, 4608, "2023-01-14"),
    "mediterranean": (9, 33, 35, 50, 4608, 4096, "2023-01-14"),
    "atlantic": (-49, 32, -33, 43, 3072, 2560, "2023-01-14"),
}
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "earth", "presentation")


def sources():
    s = {
        "bmng-21k.jpg": f"{NASA}/bmng/bmng-topography-bathymetry/november/world.topo.bathy.200411.3x21600x10800.jpg",
        "bm3km.jpg": f"{NASA}/imagerecords/144000/144898/BlackMarble_2016_3km.jpg",
    }
    for t in ("2023-01-14", "2023-03-21"):
        for i in (0, 1):
            s[f"G-{t}-{i}.jpg"] = GIBS.format(t=t, b=f"{-180 + 180 * i},-90,{180 * i},90", w=4096, h=4096)
    w, so, _, _ = REGION
    for i in (0, 1):
        for j in (0, 1):
            b = f"{w + 22.5 * i},{so + 22.5 * j},{w + 22.5 * (i + 1)},{so + 22.5 * (j + 1)}"
            s[f"r-{i}-{j}.jpg"] = GIBS.format(t="2023-01-14", b=b, w=2048, h=2048)
    for n, (w, so, e, no, x, y, t) in GROUND.items():
        s[f"c-{n}.jpg"] = GIBS.format(t=t, b=f"{w},{so},{e},{no}", w=x, h=y)
    return s


def f32(im):
    return np.asarray(im.convert("RGB"), dtype=np.float32) / 255


def smooth(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def grey(a):
    return a @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)


def blur(a, r):
    return np.asarray(Image.fromarray(np.uint8(np.clip(a, 0, 1) * 255)).filter(ImageFilter.GaussianBlur(r)), dtype=np.float32) / 255


def background(lum, px):
    """Slowly varying part of the luminance: a local minimum over about 2 x px pixels, smoothed."""
    h, w = lum.shape
    k = max(1, px // 4)
    small = Image.fromarray(np.uint8(np.clip(lum, 0, 1) * 255)).resize((w // k, h // k), Image.BILINEAR)
    small = small.filter(ImageFilter.MinFilter(9)).filter(ImageFilter.GaussianBlur(6))
    return np.asarray(small.resize((w, h), Image.BICUBIC), dtype=np.float32) / 255


def deglint(rgb, ocean, px):
    bg = background(grey(rgb), px)
    excess = np.clip(bg - 0.09, 0, 0.5) * (1 - smooth(bg, 0.5, 0.7)) * ocean
    return np.clip((rgb - excess[..., None]) / (1 - excess[..., None]), 0, 1)


def ocean_mask(bm):
    r, g, b = bm[..., 0], bm[..., 1], bm[..., 2]
    return blur(((b > r * 1.35) & (b > g * 1.05) & (r < 0.24)).astype(np.float32), 2)


def save(a, name, q):
    p = os.path.join(OUT, name)
    Image.fromarray(np.uint8(np.clip(a, 0, 1) * 255 + 0.5)).save(p, "WEBP", quality=q, method=6)
    print(name, a.shape[1], "x", a.shape[0], f"{os.path.getsize(p) / 1e6:.2f} MB")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", required=True)
    ap.add_argument("--fetch", action="store_true")
    src = (a := ap.parse_args()).src
    if a.fetch:
        os.makedirs(src, exist_ok=True)
        for name, url in sources().items():
            p = os.path.join(src, name)
            if not os.path.exists(p):
                print("fetch", name)
                urllib.request.urlretrieve(url, p)
    os.makedirs(OUT, exist_ok=True)
    at = lambda n: Image.open(os.path.join(src, n))

    W, H = 4096, 2048
    mosaic = lambda t: np.concatenate([f32(at(f"G-{t}-{i}.jpg").resize((W // 2, H), Image.LANCZOS)) for i in (0, 1)], axis=1)
    jan, mar = mosaic("2023-01-14"), mosaic("2023-03-21")
    bm = f32(at("bmng-21k.jpg").resize((W, H), Image.LANCZOS))
    ocean = ocean_mask(bm)
    lat = (90 - (np.arange(H) + 0.5) * 180 / H)[:, None, None]
    k = smooth(lat, 52, 60)
    day = jan * (1 - k) + mar * k
    ice = np.full_like(day, 0.9) * np.array([0.97, 0.99, 1.0], dtype=np.float32)
    gap = np.maximum(smooth(lat, 74, 80), smooth(-lat, 87, 88.5)) * np.ones_like(day)
    # The mosaic's empty wedges near the pole, widened a little so their dark edge goes too.
    void = np.asarray(Image.fromarray(np.uint8((grey(day) < 0.012) * 255)).filter(ImageFilter.MinFilter(5)).filter(ImageFilter.MaxFilter(21)), dtype=np.float32) / 255
    gap = np.maximum(gap, np.clip(blur(void, 8) * 1.6, 0, 1)[..., None] * (np.abs(lat) > 62))
    day = deglint(day, ocean, 10)
    day = day * (1 - gap) + ice * gap
    save(day, "earth-day-viirs-4k.webp", 84)
    save(f32(Image.fromarray(np.uint8(day * 255)).resize((2048, 1024), Image.LANCZOS)), "earth-day-viirs-2k.webp", 82)

    top = np.concatenate([f32(at(f"r-{i}-1.jpg")) for i in (0, 1)], axis=1)
    low = np.concatenate([f32(at(f"r-{i}-0.jpg")) for i in (0, 1)], axis=1)
    reg = np.concatenate([top, low], axis=0)
    w, s, e, n = REGION
    crop = lambda size, w, s, e, n: tuple(int(v) for v in ((w + 180) * size / 360, (90 - n) * size / 360, (e + 180) * size / 360, (90 - s) * size / 360))
    px = lambda size: crop(size, w, s, e, n)
    ro = ocean_mask(f32(at("bmng-21k.jpg").crop(px(21600)).resize((4096, 4096), Image.BICUBIC)))
    reg = deglint(reg, ro, 64)
    save(reg, "earth-region-viirs-4k.webp", 82)
    save(f32(Image.fromarray(np.uint8(reg * 255)).resize((2048, 2048), Image.LANCZOS)), "earth-region-viirs-2k.webp", 80)

    night = at("bm3km.jpg")
    save(f32(night.resize((2048, 1024), Image.LANCZOS)), "earth-night-2k.webp", 82)
    save(f32(night.crop(px(13500)).resize((1536, 1536), Image.LANCZOS)), "earth-region-night.webp", 84)

    for name, (w, s, e, n, x, y, _) in GROUND.items():
        a = f32(at(f"c-{name}.jpg"))
        o = ocean_mask(f32(at("bmng-21k.jpg").crop(crop(21600, w, s, e, n)).resize((x // 4, y // 4), Image.BICUBIC)))
        o = np.asarray(Image.fromarray(np.uint8(o * 255)).resize((x, y), Image.BICUBIC), dtype=np.float32) / 255
        a = deglint(a, o, round(0.7 * x / (e - w)))
        save(a, f"ground-{name}.webp", 78)
        save(f32(Image.fromarray(np.uint8(a * 255)).resize((x // 2, y // 2), Image.LANCZOS)), f"ground-{name}-half.webp", 78)


if __name__ == "__main__":
    main()
