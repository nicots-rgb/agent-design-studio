"""pacing_check.py: measure a rendered video's pacing from its pixels, before human review.

Taken 2026-10-25 from claude-video-2 (repos/claude-video-2/scripts/pacing_check.py, Jack Roberts) with the same
thresholds and checks; the pixel maths moved to numpy so a one-minute film takes seconds instead of minutes.

usage: python tools/pacing_check.py <video.mp4> [--max-gap 1.0] [--min-hold 0.3] [--end-hold 0] [--loop] [--json out.json]

Checks:
  1. Dead gaps: something visibly changes at least every --max-gap seconds.
     A change is a 0.1 s step in which more than 0.4% of pixels (--min-change) move by more than 14 grey levels
     (on a 240 px copy).
  2. Flashes: no shot shorter than --min-hold seconds between two hard cuts (more than 35% of pixels change in one
     frame), and nothing that pops in and out again within --min-hold seconds.
Writes <video>-contact.jpg (one frame per second) and <video>-pacing.json next to the video.
Small, slow changes (a label sliding, a slow colour fade, a caption swap) may not count as a change, which is the
point: the viewer reads them as stillness too. A narrated explainer may hold longer on purpose; pass --max-gap to
match the piece and --end-hold for the end card. Exit code 0 = pass, 1 = fail."""
import argparse, json, os, subprocess, sys
import numpy as np


def probe(path):
    out = subprocess.check_output(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                                   "stream=width,height,r_frame_rate:format=duration", "-of", "json", path])
    info = json.loads(out)
    s = info["streams"][0]
    num, den = s.get("r_frame_rate", "30/1").split("/")
    return {"w": s["width"], "h": s["height"], "dur": float(info.get("format", {}).get("duration", 0) or 0),
            "fps": float(num) / float(den or 1)}


def gray_frames(path, fps, width, info):
    """All frames at fps, scaled to width, as a uint8 array (n, h, w)."""
    h = int(round(width * info["h"] / info["w"] / 2) * 2)
    raw = subprocess.check_output(["ffmpeg", "-v", "error", "-i", path, "-vf", f"fps={fps},scale={width}:{h},format=gray",
                                   "-f", "rawvideo", "-"])
    n = width * h
    return np.frombuffer(raw[: len(raw) // n * n], np.uint8).reshape(-1, h, width)


def moved(a, b, thr=14):
    """Share of pixels that changed by more than thr grey levels between two frames."""
    return float((np.abs(a.astype(np.int16) - b.astype(np.int16)) > thr).mean())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("video")
    ap.add_argument("--max-gap", type=float, default=1.0)
    ap.add_argument("--min-hold", type=float, default=0.3)
    ap.add_argument("--end-hold", type=float, default=0.0, help="a final hold this long is allowed")
    ap.add_argument("--loop", action="store_true", help="it loops: also measure the gap across the loop point")
    ap.add_argument("--json", help="where to write the report (default <video>-pacing.json)")
    ap.add_argument("--min-change", type=float, default=0.004,
                    help="share of pixels that must move in a 0.1 s step to count as a change (0.004 = the original; "
                         "thin-line styles such as line art need about 0.001, or their drawing reads as stillness)")
    a = ap.parse_args()
    info = probe(a.video)
    dur = info["dur"]

    # 1. dead gaps, at 10 steps per second
    f10 = gray_frames(a.video, 10, 240, info)
    events = [round(i / 10, 2) for i in range(1, len(f10)) if moved(f10[i - 1], f10[i]) > a.min_change]
    pts = [0.0] + events + [round(dur, 2)]
    gaps = [(pts[i], pts[i + 1], round(pts[i + 1] - pts[i], 2)) for i in range(len(pts) - 1)]
    if a.loop and len(pts) > 2:
        gaps.append((pts[-2], pts[1], round((pts[-1] - pts[-2]) + (pts[1] - pts[0]), 2)))
    dead = [g for g in gaps if g[2] > a.max_gap + 0.05]
    if a.end_hold:
        dead = [g for g in dead if not (g[1] >= dur - 0.05 and g[2] <= a.end_hold + 0.05)]

    # 2. flashes, at 30 steps per second
    f30 = gray_frames(a.video, 30, 160, info)
    k = max(1, int(round(a.min_hold / 2 * 30)))
    cuts = [i / 30 for i in range(1, len(f30)) if moved(f30[i - 1], f30[i], 30) > 0.35]
    flashes = []
    for i in range(k, len(f30) - k, 2):
        ac, ab = moved(f30[i - k], f30[i], 30), moved(f30[i - k], f30[i + k], 30)
        if ac > 0.01 and ab < 0.25 * ac:
            flashes.append(round(i / 30, 2))
    shots = [0.0] + cuts + [dur]
    short = [(round(shots[i], 2), round(shots[i + 1], 2)) for i in range(len(shots) - 1) if shots[i + 1] - shots[i] < a.min_hold - 0.01]
    merged = []
    for t in flashes:
        if merged and t - merged[-1][1] <= 0.1:
            merged[-1][1] = t
        else:
            merged.append([t, t])

    # contact sheet, one frame per second
    base = os.path.splitext(a.video)[0]
    cols = 6 if info["w"] >= info["h"] else 8
    rows = max(1, int((dur + cols - 1) // cols))
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", a.video, "-vf",
                    f"fps=1:round=down,scale={320 if info['w'] >= info['h'] else 180}:-2,tile={cols}x{rows}:padding=8:margin=8:color=white",
                    "-frames:v", "1", "-q:v", "4", base + "-contact.jpg"], check=False)

    rep = {"video": a.video, "duration": round(dur, 2), "change_steps": len(events), "longest_gap_s": max(g[2] for g in gaps),
           "dead_gaps": dead, "hard_cuts": [round(c, 2) for c in cuts], "too_short_shots": short, "flashes": merged,
           "pass": not dead and not short and not merged}
    json.dump(rep, open(a.json or base + "-pacing.json", "w"), indent=1)
    print(f"pacing: longest gap {rep['longest_gap_s']} s (limit {a.max_gap}), {len(events)} change steps, {len(cuts)} hard cuts")
    for g in dead:
        print(f"  FAIL dead gap {g[0]} to {g[1]} s ({g[2]} s with nothing moving)")
    for s in short:
        print(f"  FAIL shot {s[0]} to {s[1]} s is shorter than {a.min_hold} s")
    for m in merged:
        print(f"  FAIL something pops in and out around {m[0]} to {m[1]} s (on screen under {a.min_hold} s)")
    print("PASS" if rep["pass"] else "FAIL", "| contact sheet:", base + "-contact.jpg")
    sys.exit(0 if rep["pass"] else 1)


if __name__ == "__main__":
    main()
