"""Frame strips and close crops from a rendered video, for reviewing motion frame by frame.

  python strip.py <video.mp4> --from 1.8 --to 3.4 [--fps N] [--crop x,y,w,h] [--width 280] [--cols 8] [--out strip.png]
      one image with every frame of that window in a grid, left to right, top to bottom
      (every frame by default; --fps 15 takes every other frame of a 30 fps video)
  python strip.py <video.mp4> --at 2.0,2.5,3.1 [--crop x,y,w,h] [--out-dir crops]
      full-resolution stills (or crops) at those times

--crop is in the video's own pixels: x and y of the top-left corner, then width and height.
Never overwrites a file: it adds -2, -3 to the name instead.
"""
import argparse
import json
import math
import pathlib
import shutil
import subprocess
import sys


def free(path):
    path = pathlib.Path(path)
    if not path.exists():
        return path
    for k in range(2, 1000):
        cand = path.with_name(f"{path.stem}-{k}{path.suffix}")
        if not cand.exists():
            return cand
    sys.exit("too many files with that name")


def video_info(video):
    ffprobe = shutil.which("ffprobe") or sys.exit("ffprobe not found: it comes with ffmpeg")
    out = subprocess.run([ffprobe, "-v", "error", "-select_streams", "v:0", "-show_entries",
                          "stream=r_frame_rate:format=duration", "-of", "json", str(video)],
                         capture_output=True, text=True).stdout
    d = json.loads(out)
    num, den = d["streams"][0]["r_frame_rate"].split("/")
    return float(num) / float(den), float(d["format"]["duration"])


def crop_filter(crop):
    if not crop:
        return []
    x, y, w, h = (int(float(v)) for v in crop.split(","))
    w -= w % 2
    h -= h % 2
    return [f"crop={w}:{h}:{x}:{y}"]


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("video")
    ap.add_argument("--from", dest="t0", type=float)
    ap.add_argument("--to", dest="t1", type=float)
    ap.add_argument("--fps", type=float, help="frames per second to take (default: every frame)")
    ap.add_argument("--crop")
    ap.add_argument("--width", type=int, default=280, help="width of each frame in the strip")
    ap.add_argument("--cols", type=int, default=8)
    ap.add_argument("--out")
    ap.add_argument("--at", help="comma-separated times for full-resolution stills")
    ap.add_argument("--out-dir")
    a = ap.parse_args()

    ffmpeg = shutil.which("ffmpeg") or sys.exit("ffmpeg not found")
    video = pathlib.Path(a.video)
    if not video.exists():
        sys.exit(f"not found: {video}")
    rate, duration = video_info(video)
    last = duration - 1.0 / rate

    if a.at:
        out_dir = pathlib.Path(a.out_dir or video.parent / f"{video.stem}-crops")
        out_dir.mkdir(parents=True, exist_ok=True)
        failed = False
        for t in (float(v) for v in a.at.split(",")):
            if t < 0 or t > last + 1e-6:
                print(f"skipped {t:.2f} s: the video's last frame starts at {last:.2f} s")
                failed = True
                continue
            out = free(out_dir / f"{video.stem}-t{t:.2f}s.png")
            cmd = [ffmpeg, "-v", "error", "-ss", f"{t}", "-i", str(video), "-frames:v", "1"]
            vf = crop_filter(a.crop)
            if vf:
                cmd += ["-vf", ",".join(vf)]
            subprocess.run(cmd + [str(out)])
            if out.exists():
                print(out)
            else:
                print(f"failed at {t:.2f} s: no file written")
                failed = True
        sys.exit(1 if failed else 0)

    if a.t0 is None or a.t1 is None or a.t1 <= a.t0:
        sys.exit("give --from and --to (seconds), or --at")
    fps = a.fps or rate
    n = max(1, int(math.ceil(round((a.t1 - a.t0) * fps, 6))))
    rows = int(math.ceil(n / a.cols))
    out = free(a.out or video.parent / f"{video.stem}-strip-{a.t0:.2f}-{a.t1:.2f}.png")
    vf = [f"fps={fps}"] + crop_filter(a.crop) + [f"scale={a.width}:-2", f"tile={a.cols}x{rows}"]
    subprocess.run([ffmpeg, "-v", "error", "-ss", f"{a.t0}", "-t", f"{a.t1 - a.t0}", "-i", str(video),
                    "-vf", ",".join(vf), "-frames:v", "1", str(out)])
    if not out.exists():
        sys.exit("no strip written: check the times and the crop")
    print(out)
    print(f"{n} frames, {a.cols} per row; frame k (counting from 0) is at about {a.t0:.2f} + k/{fps:g} s")


if __name__ == "__main__":
    main()
