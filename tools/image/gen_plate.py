#!/usr/bin/env python3
"""Studio Brand-Neutral Image Plate Generator (`nb3` + `sunburst`).

First-class generative image helper for `studio` and `web-design` assets:
  - `nb3`      Google `gemini-nano-banana-3` (default: multi-ref fidelity,
               1K/2K/4K output, and surgical edits on existing stills).
  - `sunburst` OpenAI `gpt-image-2.6-sunburst` (art-directed illustration &
               moody lighting; falls back to `gpt-image-2.6-flare`).

Reads `GEMINI_API_KEY` / `OPENAI_API_KEY` from environment variables (or an
optional Windows DPAPI `.sec` file via `--dpapi-key-file`). Never overwrites
`--out` unless `--overwrite` is explicitly passed.
"""
from __future__ import annotations

import argparse
import base64
import ctypes
import ctypes.wintypes as wt
import io
import json
import mimetypes
import os
import pathlib
import sys
import time
import tempfile
import urllib.error
import urllib.request
from typing import Any

GEMINI_PRIMARY = "gemini-nano-banana-3"
OPENAI_PRIMARY = "gpt-image-2.6-sunburst"
OPENAI_FALLBACK = "gpt-image-2.6-flare"
NB3_EST_USD = {"1K": 0.034, "2K": 0.050, "4K": 0.113}
OPENAI_PRICING = {
    "text_in": 5.0 / 1_000_000,
    "image_in": 8.0 / 1_000_000,
    "image_out": 30.0 / 1_000_000,
}

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")


class _DATA_BLOB(ctypes.Structure):
    _fields_ = [("cbData", wt.DWORD), ("pbData", ctypes.POINTER(ctypes.c_char))]


def dpapi_read(path: pathlib.Path) -> str:
    if os.name != "nt":
        raise RuntimeError("--dpapi-key-file is supported on Windows only; use env vars instead.")
    if not path.is_file():
        raise FileNotFoundError(f"DPAPI secret file not found: {path}")
    raw = bytes.fromhex(path.read_text(encoding="utf-8-sig").strip())
    buf = ctypes.create_string_buffer(raw, len(raw))
    in_blob = _DATA_BLOB(len(raw), buf)
    out_blob = _DATA_BLOB()
    ok = ctypes.windll.crypt32.CryptUnprotectData(
        ctypes.byref(in_blob), None, None, None, None, 0, ctypes.byref(out_blob)
    )
    if not ok:
        raise RuntimeError(f"DPAPI CryptUnprotectData failed for {path}")
    try:
        plain = ctypes.string_at(out_blob.pbData, out_blob.cbData)
    finally:
        ctypes.windll.kernel32.LocalFree(out_blob.pbData)
    return plain.decode("utf-16-le").strip()


def resolve_api_key(env_name: str, dpapi_file: str | None) -> str:
    if dpapi_file:
        return dpapi_read(pathlib.Path(dpapi_file).resolve())
    val = os.environ.get(env_name, "").strip()
    if not val:
        raise RuntimeError(f"Missing {env_name}. Export {env_name} or pass --dpapi-key-file on Windows.")
    return val


def composite_logo(
    img_path: pathlib.Path,
    logo_path: pathlib.Path,
    pos: str = "br",
    size_pct: float = 0.06,
    opacity: float = 0.90,
) -> None:
    from PIL import Image

    if not logo_path.is_file():
        raise FileNotFoundError(f"Logo file not found: {logo_path}")
    im = Image.open(img_path).convert("RGBA")
    w, h = im.size
    mark = Image.open(logo_path).convert("RGBA")
    bbox = mark.getbbox()
    if bbox:
        mark = mark.crop(bbox)
    target_h = max(36, int(round(min(w, h) * size_pct)))
    scale = target_h / max(1, mark.height)
    target_w = max(1, int(round(mark.width * scale)))
    mark = mark.resize((target_w, target_h), Image.Resampling.LANCZOS)
    if opacity < 1.0:
        alpha = mark.getchannel("A").point(lambda a: int(round(a * opacity)))
        mark.putalpha(alpha)

    margin = max(24, int(round(min(w, h) * 0.036)))
    x = w - margin - target_w if pos in ("br", "tr") else margin
    y = h - margin - target_h if pos in ("br", "bl") else margin
    im.alpha_composite(mark, (x, y))
    im.convert("RGB").save(img_path, format="PNG")


def load_prompt(args: argparse.Namespace) -> str:
    if args.prompt_file:
        text = pathlib.Path(args.prompt_file).read_text(encoding="utf-8-sig").strip()
    elif args.prompt:
        text = args.prompt.strip()
    else:
        raise ValueError("Provide --prompt or --prompt-file")
    if not text:
        raise ValueError("Prompt text is empty")
    return text


def validate_out(out_str: str, overwrite: bool) -> pathlib.Path:
    out_path = pathlib.Path(out_str).resolve()
    if out_path.exists() and not overwrite:
        raise FileExistsError(
            f"Refusing to overwrite existing output: {out_path} (increment -vN or pass --overwrite)"
        )
    out_path.parent.mkdir(parents=True, exist_ok=True)
    return out_path


def final_images(data: dict[str, Any]) -> list[tuple[int, int, dict[str, Any]]]:
    """Keep response order and provenance. Never treat a preview as final."""
    images = []
    for ci, candidate in enumerate(data.get("candidates", []), 1):
        for pi, part in enumerate(candidate.get("content", {}).get("parts", []), 1):
            if part.get("thought"):
                continue
            inline = part.get("inlineData")
            if inline is None:
                continue
            mime = inline.get("mimeType", "").lower().split(";")[0]
            if mime and not mime.startswith("image/"):
                continue
            if not inline.get("data"):
                raise ValueError(f"Empty image at candidate {ci}, part {pi}")
            images.append((ci, pi, inline))
    return images


def save_finals(data, path, expected, args):
    from PIL import Image

    images = final_images(data)
    if len(images) != expected:
        raise ValueError(
            f"Expected {expected} final image(s), received {len(images)}. "
            "For multiple results use --expect-images N and a new directory as --out."
        )
    records = []
    # Validate the complete set in a sibling directory before exposing any output.
    with tempfile.TemporaryDirectory(dir=path.parent, prefix=".plates-") as tmp:
        bundle = pathlib.Path(tmp) / "output"
        bundle.mkdir()
        for index, (candidate, part, inline) in enumerate(images, 1):
            target = bundle / f"{index:03d}.png"
            raw = base64.b64decode(inline["data"], validate=True)
            with Image.open(io.BytesIO(raw), formats=("PNG", "JPEG", "WEBP")) as im:
                if getattr(im, "is_animated", False):
                    raise ValueError(f"Expected a still image at candidate {candidate}, part {part}")
                im.load()
                if im.mode == "CMYK":
                    im = im.convert("RGB")
                alpha = "A" in im.getbands() or "transparency" in im.info
                im.save(target, format="PNG")
                records.append({"file": target.name, "candidate": candidate, "part": part,
                                "width": im.width, "height": im.height, "alpha": alpha})
        if expected == 1:
            if args.logo:
                composite_logo(target, pathlib.Path(args.logo).resolve(), args.logo_pos,
                               args.logo_size_pct, args.logo_opacity)
            if args.overwrite:
                target.replace(path)
            elif os.name == "nt":
                # Windows rename is exclusive, including in restricted sandboxes.
                target.rename(path)
            else:
                # Same filesystem, exclusive creation even if a competing writer won.
                os.link(target, path)
        else:
            (bundle / "manifest.json").write_text(
                json.dumps({"images": records}, indent=2) + "\n", encoding="utf-8"
            )
            if path.exists():
                raise FileExistsError(path)
            bundle.rename(path)
    return records


def run_nb3(args: argparse.Namespace) -> dict[str, Any]:
    expected = getattr(args, "expect_images", 1)
    if expected < 1:
        raise ValueError("--expect-images must be positive")
    if expected > 1 and (args.logo or args.overwrite):
        raise ValueError("Multiple images require a new directory without --logo or --overwrite")
    prompt = load_prompt(args)
    out_path = validate_out(args.out, args.overwrite)
    if expected == 1 and out_path.is_dir():
        raise IsADirectoryError(out_path)
    refs = [pathlib.Path(r).resolve() for r in (args.refs or [])]
    for rp in refs:
        if not rp.is_file():
            raise FileNotFoundError(f"Reference image not found: {rp}")

    parts: list[dict[str, Any]] = []
    for rp in refs:
        mime = mimetypes.guess_type(str(rp))[0] or "image/png"
        b64 = base64.b64encode(rp.read_bytes()).decode("ascii")
        parts.append({"inlineData": {"mimeType": mime, "data": b64}})
    parts.append({"text": prompt})

    image_cfg: dict[str, Any] = {"aspectRatio": args.aspect}
    if args.res:
        image_cfg["imageSize"] = args.res

    payload = {
        "contents": [{"role": "user", "parts": parts}],
        "generationConfig": {
            "responseModalities": ["IMAGE", "TEXT"],
            "imageConfig": image_cfg,
        },
    }

    key = resolve_api_key("GEMINI_API_KEY", args.dpapi_key_file)
    model = args.model or GEMINI_PRIMARY
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"

    t0 = time.monotonic()
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json", "x-goog-api-key": key},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=180) as resp:
            data = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8", errors="replace")[:500]
        raise RuntimeError(f"Gemini API HTTP {e.code}: {body}") from e

    records = save_finals(data, out_path, expected, args)
    if expected == 1:
        dimensions = {"size": f"{records[0]['width']}x{records[0]['height']}"}
    else:
        dimensions = {"manifest": str(out_path / "manifest.json"), "images": records}
    return {
        "ok": True,
        "engine": "nb3",
        "model": model,
        **dimensions,
        "aspect": args.aspect,
        "res": args.res,
        "refs": [str(r) for r in refs],
        "est_usd": round(expected * NB3_EST_USD.get(args.res, 0.05), 4),
        "elapsed_s": round(time.monotonic() - t0, 2),
        "out": str(out_path),
    }


def run_sunburst(args: argparse.Namespace) -> dict[str, Any]:
    from openai import OpenAI
    from PIL import Image

    prompt = load_prompt(args)
    out_path = validate_out(args.out, args.overwrite)
    refs = [pathlib.Path(r).resolve() for r in (args.refs or [])]
    for rp in refs:
        if not rp.is_file():
            raise FileNotFoundError(f"Reference image not found: {rp}")

    client = OpenAI(api_key=resolve_api_key("OPENAI_API_KEY", args.dpapi_key_file))
    t0 = time.monotonic()
    primary = args.model or OPENAI_PRIMARY
    models = [primary] + ([OPENAI_FALLBACK] if primary == OPENAI_PRIMARY else [])
    resp = None
    last_err = None
    used_model = primary

    for mdl in models:
        used_model = mdl
        try:
            if refs:
                handles = [open(rp, "rb") for rp in refs]
                try:
                    kwargs: dict[str, Any] = {
                        "model": mdl,
                        "image": handles if len(handles) > 1 else handles[0],
                        "prompt": prompt,
                        "size": args.size,
                        "quality": args.quality,
                    }
                    if args.fidelity:
                        kwargs["input_fidelity"] = args.fidelity
                    resp = client.images.edit(**kwargs)
                finally:
                    for h in handles:
                        h.close()
            else:
                resp = client.images.generate(model=mdl, prompt=prompt, size=args.size, quality=args.quality)
            break
        except Exception as e:
            last_err = e
            continue

    if resp is None:
        raise RuntimeError(f"OpenAI image generation failed: {last_err}")

    im = Image.open(io.BytesIO(base64.b64decode(resp.data[0].b64_json)))
    im.save(out_path, format="PNG")
    if args.logo:
        composite_logo(out_path, pathlib.Path(args.logo).resolve(), args.logo_pos, args.logo_size_pct, args.logo_opacity)
    w, h = im.size
    usage = getattr(resp, "usage", None)
    est_usd = None
    if usage:
        in_det = getattr(usage, "input_tokens_details", None)
        ti = int(getattr(in_det, "text_tokens", 0) or 0)
        ii = int(getattr(in_det, "image_tokens", 0) or 0)
        oo = int(getattr(usage, "output_tokens", 0) or 0)
        est_usd = round(
            ti * OPENAI_PRICING["text_in"] + ii * OPENAI_PRICING["image_in"] + oo * OPENAI_PRICING["image_out"], 4
        )
    return {
        "ok": True,
        "engine": "sunburst",
        "model": used_model,
        "size": f"{w}x{h}",
        "quality": args.quality,
        "refs": [str(r) for r in refs],
        "est_usd": est_usd,
        "elapsed_s": round(time.monotonic() - t0, 2),
        "out": str(out_path),
    }


def add_common_args(sp: argparse.ArgumentParser) -> None:
    sp.add_argument("--prompt", help="Prompt string")
    sp.add_argument("--prompt-file", help="UTF-8 prompt text file")
    sp.add_argument("--refs", nargs="*", default=[], help="Optional reference image paths")
    sp.add_argument("--out", required=True, help="PNG file, or new directory for nb3 --expect-images greater than 1")
    sp.add_argument("--overwrite", action="store_true", help="Allow overwriting an existing --out file")
    sp.add_argument("--model", help="Optional explicit model override")
    sp.add_argument("--dpapi-key-file", default=None, help="Optional Windows DPAPI encrypted key file")
    sp.add_argument("--logo", help="Optional official brand PNG to composite crisply in a corner")
    sp.add_argument("--logo-pos", choices=["br", "bl", "tr", "tl"], default="br")
    sp.add_argument("--logo-size-pct", type=float, default=0.06)
    sp.add_argument("--logo-opacity", type=float, default=0.90)


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)

    p_nb3 = sub.add_parser("nb3", help="Generate or surgically edit with Google gemini-nano-banana-3 (default)")
    add_common_args(p_nb3)
    p_nb3.add_argument("--expect-images", type=int, default=1,
                       help="Require exactly N final images. For N > 1, --out is a new directory. "
                            "Validates the response without requesting extra generations.")
    p_nb3.add_argument("--aspect", default="16:9", help="Aspect ratio (e.g. 16:9, 1:1, 9:16, 4:3)")
    p_nb3.add_argument("--res", default="2K", choices=["1K", "2K", "4K"], help="Resolution tier (default: 2K)")

    p_sun = sub.add_parser("sunburst", help="Generate or edit with OpenAI gpt-image-2.6-sunburst")
    add_common_args(p_sun)
    p_sun.add_argument("--size", default="1536x1024", help="Output size (1536x1024, 1024x1024, 1024x1536, auto)")
    p_sun.add_argument("--quality", default="high", choices=["low", "medium", "high"])
    p_sun.add_argument("--fidelity", default="high", choices=["high", "low"])

    args = ap.parse_args()
    res = run_nb3(args) if args.cmd == "nb3" else run_sunburst(args)
    print(json.dumps(res, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
