"""Alternating-frame flicker check: finds pixels that switch between two fixed states on every other frame and keep doing
it (A B A B A B A B A), the signature of a render glitch that comes and goes, such as a parallel render worker keeping
a stale strip of an old frame. Over nine frames, the flagged pixel's own state and the other state each stay put, and
the two differ. Motion, including a fast zoom over a repeating pattern, does not hold still like that.

python flicker_check.py video.mp4 [--min 15] [--report N]
Prints the flagged runs (times, frames, the rows and columns they span); exit code 1 if a run lasts --run frames or more.
(Example: catches alternating-frame artifacts left by parallel headless render workers.)"""
import argparse, subprocess, sys
import numpy as np

ap = argparse.ArgumentParser()
ap.add_argument("video")
ap.add_argument("--min", type=int, default=15, help="flagged pixels for a frame to count (default 15)")
ap.add_argument("--report", type=int, default=40, help="how many runs to list")
ap.add_argument("--run", type=int, default=12, help="frames a run must last to count as a glitch (default 12, 0.4 s at 30 fps)")
a = ap.parse_args()

probe = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height,r_frame_rate",
                        "-of", "csv=p=0", a.video], capture_output=True, text=True, check=True).stdout.strip().split(",")
W, H = int(probe[0]), int(probe[1]); num, den = map(int, probe[2].split("/")); fps = num / den
p = subprocess.Popen(["ffmpeg", "-v", "error", "-i", a.video, "-f", "rawvideo", "-pix_fmt", "gray", "-"], stdout=subprocess.PIPE)
size = W * H
same = lambda x, y: np.abs(x - y) < 10
win, hits, i = [], [], 0
while True:
    buf = p.stdout.read(size)
    if len(buf) < size:
        break
    win.append(np.frombuffer(buf, np.uint8).reshape(H, W).astype(np.int16))
    if len(win) == 9:
        f = win[4]
        m = (np.abs(f - win[3]) > 30) & (np.abs(f - win[5]) > 30)
        for k in (0, 2, 6, 8):                       # this state holds two and four frames away
            m &= same(f, win[k])
        for k in (1, 5, 7):                          # and so does the other one
            m &= same(win[3], win[k])
        n = int(m.sum())
        if n >= a.min:
            ys, xs = np.nonzero(m)
            hits.append(((i - 4) / fps, n, int(ys.min()), int(ys.max()), int(xs.min()), int(xs.max())))
        win.pop(0)
    i += 1
p.wait()
# group flagged frames into runs (consecutive frames, overlapping boxes). A glitch holds for many frames (the 46 s strip:
# 35); a fast zoom over text or a repeating pattern can match for a few (up to 8 seen, checked by eye), so only runs of
# --run or more fail
runs = []
for h in hits:
    r = runs[-1] if runs else None
    if r and abs(h[0] - r[-1][0]) < 1.5 / fps and not (h[3] < r[-1][2] - 4 or h[2] > r[-1][3] + 4 or h[5] < r[-1][4] - 4 or h[4] > r[-1][5] + 4):
        r.append(h)
    else:
        runs.append([h])
bad = [r for r in runs if len(r) >= a.run]
print(f"{a.video}: {i} frames, {len(hits)} flagged in {len(runs)} runs; {len(bad)} run(s) of {a.run}+ frames (a glitch that holds)")
for r in runs[: a.report]:
    y0, y1, x0, x1 = min(h[2] for h in r), max(h[3] for h in r), min(h[4] for h in r), max(h[5] for h in r)
    print(f"  {'GLITCH' if len(r) >= a.run else 'brief '} {r[0][0]:7.3f}-{r[-1][0]:7.3f} s  {len(r):3d} frames  up to {max(h[1] for h in r)} px  rows {y0}-{y1}  cols {x0}-{x1}")
sys.exit(1 if bad else 0)
