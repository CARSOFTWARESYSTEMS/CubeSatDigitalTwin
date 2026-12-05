"""Encode the frame sequences from scripts/capture-project-loops.mjs into seamless loops.

Usage: python3 scripts/encode-project-loops.py <framesDir> <outDir>

For each scene: optional crossfade at the seam (scenes whose motions are not commensurate),
trim the frame's 8-pixel border, scale to 960 px wide, write VP9 WebM, H.264 MP4 (for Safari)
and a WebP poster that is the loop's first frame. Requires ffmpeg and Pillow.
"""
import json
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image

# Same table as capture-project-loops.mjs (loop seconds, fps, crossfade seconds).
SCENES = {
    "space-applications": (2 * 3.141592653589793 / 0.35, 20, 1.2),
    "satellite-engineering": (2 * 3.141592653589793 / 0.14, 20, 0.0),
    "space-station": (2 * 3.141592653589793 / 0.08, 15, 0.0),
    "rocket-engine-digital-twin": (2 * 3.141592653589793 / 0.12, 15, 0.0),
    "rocket-engine-digital-twin-advanced": (2 * 3.141592653589793 / 0.10, 15, 0.0),
}
WIDTH = 960
BORDER = 8


def main(frames_dir: Path, out_dir: Path) -> None:
    out_dir.mkdir(parents=True, exist_ok=True)
    report = []
    for key, (seconds, fps, crossfade) in SCENES.items():
        src = frames_dir / key
        frames = sorted(src.glob("*.png"))
        if not frames:
            print(f"skip {key}: no frames")
            continue
        loop = round(seconds * fps)
        overlap = round(crossfade * fps)
        if len(frames) < loop + overlap:
            loop = len(frames) - overlap
        with tempfile.TemporaryDirectory() as tmp:
            tmp = Path(tmp)
            for k in range(loop):
                img = Image.open(frames[k]).convert("RGB")
                if k < overlap:
                    # Blend from the frames that follow the loop's end into its start, so the wrap is continuous.
                    tail = Image.open(frames[loop + k]).convert("RGB")
                    img = Image.blend(tail, img, k / overlap)
                w, h = img.size
                img = img.crop((BORDER, BORDER, w - BORDER, h - BORDER))
                img.save(tmp / f"{k:05d}.png")
            scale = f"scale={WIDTH}:-2:flags=lanczos"
            common = ["ffmpeg", "-y", "-loglevel", "error", "-framerate", str(fps), "-i", str(tmp / "%05d.png"), "-vf", scale, "-an"]
            webm = out_dir / f"{key}.webm"
            mp4 = out_dir / f"{key}.mp4"
            subprocess.run(common + ["-c:v", "libvpx-vp9", "-b:v", "0", "-crf", "40", "-row-mt", "1", "-deadline", "good", "-cpu-used", "2", "-pix_fmt", "yuv420p", str(webm)], check=True)
            subprocess.run(common + ["-c:v", "libx264", "-preset", "slow", "-crf", "27", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(mp4)], check=True)
            poster = Image.open(tmp / "00000.png")
            poster = poster.resize((WIDTH, round(poster.height * WIDTH / poster.width)), Image.LANCZOS)
            poster.save(out_dir / f"{key}.webp", "WEBP", quality=80, method=6)
        report.append({"key": key, "frames": loop, "fps": fps, "seconds": round(loop / fps, 2), "crossfadeSeconds": crossfade,
                       "webmBytes": webm.stat().st_size, "mp4Bytes": mp4.stat().st_size})
    print(json.dumps(report, indent=1))


if __name__ == "__main__":
    if shutil.which("ffmpeg") is None:
        sys.exit("ffmpeg is required")
    main(Path(sys.argv[1]), Path(sys.argv[2]))
