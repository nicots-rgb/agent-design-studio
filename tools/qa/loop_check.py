"""Loop and motion check for a rendered video, or a seam check for two stills.

  python loop_check.py <video.mp4>            loop seam, pops (a patch that jumps out and back for one frame), holds
  python loop_check.py --png <a.png> <b.png>  are two stills the same? (snapshot at 0 against snapshot at the loop length)

Reads the video through ffmpeg at a small size, so it takes a few seconds. Exits 1 on a FAIL.
"""
import json
import pathlib
import shutil
import subprocess
import sys

TILE = 20  # pops are looked for in tiles of 20 x 20 px on a 320 px wide copy (about 120 px on a 1920 px video)


def fail(msg):
    print(msg)
    sys.exit(2)


def probe(path):
    ffprobe = shutil.which("ffprobe") or fail("ffprobe not found: it comes with ffmpeg")
    out = subprocess.run([ffprobe, "-v", "error", "-select_streams", "v:0", "-show_entries",
                          "stream=width,height,r_frame_rate", "-of", "json", str(path)],
                         capture_output=True, text=True).stdout
    s = json.loads(out)["streams"][0]
    num, den = s["r_frame_rate"].split("/")
    return int(s["width"]), int(s["height"]), float(num) / float(den)


def frames(path, w, h):
    import numpy as np
    sw = 320
    sh = max(TILE, int(round(sw * h / w / 2)) * 2)
    ffmpeg = shutil.which("ffmpeg") or fail("ffmpeg not found")
    raw = subprocess.run([ffmpeg, "-v", "error", "-i", str(path), "-vf", f"scale={sw}:{sh},format=gray",
                          "-f", "rawvideo", "-"], capture_output=True).stdout
    n = len(raw) // (sw * sh)
    return np.frombuffer(raw[: n * sw * sh], dtype=np.uint8).reshape(n, sh, sw).astype(np.float32)


def tile_diffs(a, b):
    """Mean absolute difference per tile, as a 2D array."""
    import numpy as np
    h, w = a.shape
    th, tw = h // TILE, w // TILE
    d = np.abs(a[: th * TILE, : tw * TILE] - b[: th * TILE, : tw * TILE])
    return d.reshape(th, TILE, tw, TILE).mean(axis=(1, 3))


def check_video(path):
    import numpy as np
    w, h, fps = probe(path)
    f = frames(path, w, h)
    n = len(f)
    if n < 20:
        fail(f"only {n} frames decoded; a loop check needs at least 20")
    steps = np.array([float(np.mean(np.abs(f[i] - f[i + 1]))) for i in range(n - 1)])
    wrap = float(np.mean(np.abs(f[-1] - f[0])))
    bad = False
    print(f"{path}: {n} frames at {fps:g} fps ({n / fps:.2f} s), {w}x{h}")

    near = np.concatenate([steps[:8], steps[-8:]])
    local = float(np.median(near))
    ratio = wrap / max(local, 0.05)
    seam_ok = ratio <= 2.5
    bad |= not seam_ok
    print(f"seam: last -> first step {wrap:.3f}; the 16 steps around the join, median {local:.3f}; "
          f"ratio {ratio:.1f} (limit 2.5) -> {'PASS' if seam_ok else 'FAIL (the loop jumps at the join)'}")

    td = [tile_diffs(f[i], f[(i + 1) % n]) for i in range(n)]
    typical = np.median(np.stack(td), axis=0)
    pops = []
    for i in range(n):
        d1, d2 = td[i - 1], td[i]
        skip = tile_diffs(f[i - 1], f[(i + 1) % n])
        lo = np.minimum(d1, d2)
        hit = (lo > np.maximum(4 * typical, 6.0)) & (skip < 0.4 * lo)
        if hit.any():
            pops.append((i, int(hit.sum())))
    bad |= bool(pops)
    if pops:
        print("pops: FAIL at " + ", ".join(f"frame {i} ({i / fps:.2f} s, {k} tile{'s' if k > 1 else ''})"
                                           for i, k in pops[:20]))
    else:
        print("pops: PASS (no patch jumps out and back for one frame)")

    still = steps < 0.02
    run = best = start = best_start = 0
    for i, s in enumerate(still):
        if s:
            if run == 0:
                start = i
            run += 1
            if run > best:
                best, best_start = run, start
        else:
            run = 0
    print(f"longest hold: {best / fps:.2f} s" + (f" from {best_start / fps:.2f} s" if best else ""))

    top = np.argsort(steps)[::-1][:5]
    print("biggest steps (look at these in a strip): " +
          ", ".join(f"{i / fps:.2f} s ({steps[i]:.2f})" for i in sorted(top)))
    return bad


def check_pngs(a, b):
    import numpy as np
    from PIL import Image
    ia = np.asarray(Image.open(a).convert("RGB"), dtype=np.int16)
    ib = np.asarray(Image.open(b).convert("RGB"), dtype=np.int16)
    if ia.shape != ib.shape:
        print(f"FAIL: sizes differ {ia.shape} vs {ib.shape}")
        return True
    d = np.abs(ia - ib)
    off = float(np.mean(d.max(axis=2) > 8))
    ok = off < 0.0005
    print(f"{a} vs {b}: mean difference {float(d.mean()):.4f}, share of pixels off by more than 8 levels {off:.5f} -> "
          f"{'PASS' if ok else 'FAIL (the two frames differ: something is not periodic, or depends on earlier frames)'}")
    return not ok


if __name__ == "__main__":
    args = sys.argv[1:]
    if not args or args[0] in ("-h", "--help"):
        print(__doc__)
        sys.exit(0 if args else 2)
    if args[0] == "--png":
        if len(args) != 3:
            fail("usage: loop_check.py --png <a.png> <b.png>")
        sys.exit(1 if check_pngs(*args[1:]) else 0)
    p = pathlib.Path(args[0])
    if not p.exists():
        fail(f"not found: {p}")
    sys.exit(1 if check_video(p) else 0)
