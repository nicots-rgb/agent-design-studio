#!/usr/bin/env python3
"""Compaction-proof house-layer contract & visual-drift linter for `studio`.

Reads `CONTRACT.json` in a project directory (or `--contract <path>`) and runs:
  1. Contract & Media Split check: validates `tier`, `house_layer` existence,
     and fails if any illustrated/character/photoreal element uses `raw_svg`.
  2. Palette-Hue compliance on rendered PNGs: checks saturated pixels against
     `allowed_palette_hex` (+/- `hue_tolerance_deg`), catching palette drift
     (e.g., invented blue skies, yellow suns, or off-brand hues).
  3. Text-node density check on HTML/SVG files:
     catches overloaded diagram slides exceeding `max_text_nodes`.
  4. Side-by-side Anchor Board (`anchor-board.png`): composites draft PNGs
     directly beside canonical house `anchor_frames` for instant visual comparison.

Usage:
  python house_lint.py <project_dir> [--contract CONTRACT.json] [--frames <dir>]
                       [--png a.png b.png] [--html index.html] --out <out_dir>
"""
from __future__ import annotations

import argparse
import colorsys
import json
import pathlib
import re
import sys
from html.parser import HTMLParser
from typing import Any

ILLUSTRATED_KINDS = {"character", "mascot", "illustration", "illustrated", "photo", "photoreal", "scene"}


def ensure_pil() -> None:
    import PIL  # noqa: F401


def hex_to_hsv(hx: str) -> tuple[float, float, float]:
    s = hx.strip().lstrip("#")
    if len(s) == 3:
        s = "".join(c * 2 for c in s)
    r, g, b = int(s[0:2], 16) / 255.0, int(s[2:4], 16) / 255.0, int(s[4:6], 16) / 255.0
    h, sat, val = colorsys.rgb_to_hsv(r, g, b)
    return h * 360.0, sat, val


class VisibleTextCounter(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self._skip_depth = 0
        self.chunks: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        t = tag.lower()
        attr_map = {k.lower(): (v or "") for k, v in attrs}
        if t in {"script", "style", "noscript", "title", "head", "defs", "metadata"} or attr_map.get("aria-hidden") == "true":
            self._skip_depth += 1
        elif self._skip_depth > 0:
            self._skip_depth += 1

    def handle_endtag(self, tag: str) -> None:
        if self._skip_depth > 0:
            self._skip_depth -= 1

    def handle_data(self, data: str) -> None:
        if self._skip_depth > 0:
            return
        cleaned = re.sub(r"\s+", " ", data).strip()
        if cleaned:
            self.chunks.append(cleaned)


def check_contract_fields(contract: dict[str, Any], project_dir: pathlib.Path) -> list[dict[str, Any]]:
    findings: list[dict[str, Any]] = []
    tier = contract.get("tier")
    if tier not in (1, 2, 3):
        findings.append({"level": "FAIL", "check": "contract", "msg": f"Invalid or missing tier: {tier!r} (must be 1, 2, or 3)"})

    hl = contract.get("house_layer")
    if not hl:
        findings.append({"level": "INCOMPLETE", "check": "house_layer", "msg": "Specify the series house layer"})
    else:
        hl_path = pathlib.Path(hl)
        if not hl_path.is_absolute():
            hl_path = (project_dir / hl_path).resolve()
        if not hl_path.is_file():
            findings.append({"level": "FAIL", "check": "house_layer", "msg": f"Declared house_layer does not exist: {hl_path}"})

    for item in contract.get("asset_sources", []):
        name = item.get("name", "<unnamed>")
        kind = str(item.get("kind", "")).lower()
        engine = str(item.get("engine", "")).lower()
        if kind in ILLUSTRATED_KINDS and engine in {"raw_svg", "svg_polygon", "inline_svg_standin", "css_crop"}:
            findings.append({
                "level": "FAIL",
                "check": "media_split",
                "msg": f"Asset '{name}' (kind={kind}) uses banned engine '{engine}'. Route to nb3/sunburst (gen_plate.py) or rigged SVG per drawing-and-rigging.md.",
            })
    return findings


def check_palette_on_png(
    png_path: pathlib.Path,
    allowed_hex: list[str],
    hue_tol: float,
    min_sat: float,
    min_val: float,
    max_drift_pct: float,
) -> dict[str, Any]:
    from PIL import Image

    im = Image.open(png_path).convert("RGB")
    im.thumbnail((240, 240), Image.Resampling.BILINEAR)
    pixels = list(im.getdata())
    total_px = len(pixels)

    allowed_hues = []
    for hx in allowed_hex:
        ah, asat, aval = hex_to_hsv(hx)
        if asat >= 0.12 and aval >= 0.10:
            allowed_hues.append(ah)

    sat_px = 0
    bad_px = 0
    bad_bins: dict[int, list[Any]] = {}

    for r8, g8, b8 in pixels:
        h01, sat, val = colorsys.rgb_to_hsv(r8 / 255.0, g8 / 255.0, b8 / 255.0)
        if sat < min_sat or val < min_val:
            continue
        sat_px += 1
        h_deg = h01 * 360.0
        matched = False
        for ah in allowed_hues:
            diff = abs(h_deg - ah)
            if min(diff, 360.0 - diff) <= hue_tol:
                matched = True
                break
        if not matched:
            bad_px += 1
            b_id = int(h_deg // 15) % 24
            entry = bad_bins.get(b_id)
            if entry is None:
                bad_bins[b_id] = [1, (r8, g8, b8)]
            else:
                entry[0] += 1

    if sat_px == 0 or total_px == 0:
        return {"file": str(png_path), "status": "PASS", "drift_pct": 0.0, "sat_pct": 0.0, "offending_hues": []}

    drift_pct = 100.0 * bad_px / total_px
    sat_pct = 100.0 * sat_px / total_px

    offending: list[dict[str, Any]] = []
    for b_id, (cnt, sample) in sorted(bad_bins.items(), key=lambda kv: kv[1][0], reverse=True)[:4]:
        pct = round(100.0 * cnt / total_px, 2)
        if pct < 0.25:
            continue
        offending.append({
            "hue_deg": f"{b_id * 15}..{(b_id + 1) * 15}",
            "pct_of_frame": pct,
            "sample_hex": f"#{sample[0]:02X}{sample[1]:02X}{sample[2]:02X}",
        })

    status = "FAIL" if drift_pct > max_drift_pct else "PASS"
    return {
        "file": str(png_path),
        "status": status,
        "drift_pct": round(drift_pct, 2),
        "max_drift_pct": max_drift_pct,
        "sat_pct": round(sat_pct, 2),
        "offending_hues": offending,
    }


def check_html_density(html_path: pathlib.Path, max_nodes: int) -> dict[str, Any]:
    parser = VisibleTextCounter()
    parser.feed(html_path.read_text(encoding="utf-8-sig", errors="replace"))
    count = len(parser.chunks)
    status = "FAIL" if count > max_nodes else "PASS"
    return {
        "file": str(html_path),
        "status": status,
        "visible_text_nodes": count,
        "max_text_nodes": max_nodes,
        "sample_nodes": parser.chunks[:8],
    }


def build_anchor_board(
    anchors: list[pathlib.Path],
    drafts: list[pathlib.Path],
    out_path: pathlib.Path,
) -> str | None:
    from PIL import Image, ImageDraw

    valid_anchors = [p for p in anchors if p.is_file()][:2]
    valid_drafts = [p for p in drafts if p.is_file()][:4]
    if not valid_anchors or not valid_drafts:
        return None

    tile_h = 360
    pad = 16
    header_h = 28

    def load_scaled(p: pathlib.Path, label: str) -> Image.Image:
        im = Image.open(p).convert("RGB")
        scale = tile_h / max(1, im.height)
        nw = max(64, int(round(im.width * scale)))
        im = im.resize((nw, tile_h), Image.Resampling.LANCZOS)
        card = Image.new("RGB", (nw, tile_h + header_h), (24, 24, 28))
        card.paste(im, (0, header_h))
        draw = ImageDraw.Draw(card)
        draw.text((8, 6), label[:48], fill=(235, 235, 240))
        return card

    anchor_cards = [load_scaled(p, f"ANCHOR: {p.name}") for p in valid_anchors]
    draft_cards = [load_scaled(p, f"DRAFT: {p.name}") for p in valid_drafts]

    row1_w = sum(c.width for c in anchor_cards) + pad * (len(anchor_cards) + 1)
    row2_w = sum(c.width for c in draft_cards) + pad * (len(draft_cards) + 1)
    board_w = max(row1_w, row2_w)
    board_h = (tile_h + header_h) * 2 + pad * 3

    board = Image.new("RGB", (board_w, board_h), (14, 14, 18))
    x = pad
    for c in anchor_cards:
        board.paste(c, (x, pad))
        x += c.width + pad
    x = pad
    y2 = pad * 2 + tile_h + header_h
    for c in draft_cards:
        board.paste(c, (x, y2))
        x += c.width + pad

    out_path.parent.mkdir(parents=True, exist_ok=True)
    board.save(out_path, format="PNG")
    return str(out_path)


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("project_dir", help="Project folder containing CONTRACT.json")
    ap.add_argument("--contract", help="Optional explicit path to CONTRACT.json")
    ap.add_argument("--frames", help="Folder of rendered draft PNGs to check")
    ap.add_argument("--png", nargs="+", default=[], help="Explicit PNG files to check")
    ap.add_argument("--html", nargs="+", default=[], help="Explicit HTML/SVG files for text-density check")
    ap.add_argument("--out", required=True, help="Output folder for house-lint-report.json and anchor-board.png (required, no default)")
    mode = ap.add_mutually_exclusive_group()
    mode.add_argument("--contract-only", action="store_true", help="Check metadata before drafts exist")
    mode.add_argument("--first-episode", action="store_true", help="Allow an unanchored first draft, still marked INCOMPLETE")
    args = ap.parse_args()
    if args.contract_only and (args.frames or args.png or args.html):
        ap.error("--contract-only cannot be combined with visual inputs")
    if not args.contract_only:
        ensure_pil()

    proj = pathlib.Path(args.project_dir).resolve()
    out_dir = pathlib.Path(args.out).resolve()
    out_dir.mkdir(parents=True, exist_ok=True)

    contract_path = pathlib.Path(args.contract).resolve() if args.contract else (proj / "CONTRACT.json")
    if not contract_path.is_file():
        print(f"FAIL: CONTRACT.json not found at {contract_path}")
        return 1

    contract = json.loads(contract_path.read_text(encoding="utf-8-sig"))
    findings = check_contract_fields(contract, proj)

    def incomplete(check: str, msg: str) -> None:
        findings.append({"level": "INCOMPLETE", "check": check, "msg": msg})

    pngs: list[pathlib.Path] = [pathlib.Path(p).resolve() for p in args.png]
    if args.frames:
        fdir = pathlib.Path(args.frames).resolve()
        frames = sorted(fdir.glob("*.png")) if fdir.is_dir() else []
        if not frames:
            incomplete("frames", f"No draft PNGs found in {fdir}")
        pngs.extend(frames)
    elif not pngs and not args.contract_only:
        for sub in ("frames", "stills", "renders"):
            d = proj / sub
            if d.is_dir():
                pngs.extend(sorted(d.glob("*.png")))
                if pngs:
                    break

    allowed_hex = contract.get("allowed_palette_hex", [])
    if not allowed_hex:
        incomplete("palette", "Set allowed_palette_hex for hue checks")
    if not pngs and not args.contract_only:
        incomplete("frames", "Supply rendered PNGs via --frames or --png")
    hue_tol = float(contract.get("hue_tolerance_deg", 22.0))
    min_sat = float(contract.get("min_saturation", 0.22))
    min_val = float(contract.get("min_value", 0.18))
    max_drift = float(contract.get("max_hue_drift_pct", 5.0))

    palette_results: list[dict[str, Any]] = []
    drafts = []
    for p in dict.fromkeys(pngs):
        if not p.is_file():
            incomplete("frames", f"Missing draft: {p}")
            continue
        if allowed_hex:
            try:
                res = check_palette_on_png(p, allowed_hex, hue_tol, min_sat, min_val, max_drift)
            except OSError as exc:
                incomplete("frames", f"Unreadable draft {p}: {exc}")
                continue
            drafts.append(p)
            palette_results.append(res)
            if res["status"] == "FAIL":
                findings.append({
                    "level": "FAIL",
                    "check": "palette_hue",
                    "msg": f"{p.name}: {res['drift_pct']}% off-palette hues (limit {max_drift}%) -> {res['offending_hues']}",
                })

    max_text_nodes = int(contract.get("max_text_nodes", 12))
    html_files = [pathlib.Path(h).resolve() for h in args.html]
    if not html_files and not args.contract_only:
        for cand in sorted(proj.glob("*.html")):
            html_files.append(cand)
    density_results: list[dict[str, Any]] = []
    for hf in html_files:
        if not hf.is_file():
            incomplete("text_density", f"Missing document: {hf}")
        else:
            dres = check_html_density(hf, max_text_nodes)
            density_results.append(dres)
            if dres["status"] == "FAIL":
                findings.append({
                    "level": "FAIL",
                    "check": "text_density",
                    "msg": f"{hf.name}: {dres['visible_text_nodes']} visible text nodes (limit {max_text_nodes})",
                })

    anchors = []
    for a in ([] if args.contract_only else contract.get("anchor_frames", [])):
        apth = pathlib.Path(a)
        if not apth.is_absolute():
            apth = (proj / apth).resolve()
        if not apth.is_file():
            incomplete("anchors", f"Missing anchor: {apth}")
        elif apth in drafts:
            incomplete("anchors", f"Draft cannot serve as its own anchor: {apth}")
        elif apth not in anchors:
            anchors.append(apth)
    board_path = None
    debut = args.first_episode and not contract.get("anchor_frames")
    if not args.contract_only:
        if len(anchors) < 2 and not debut:
            incomplete("anchors", "Set two distinct approved anchor_frames in the project contract")
        if anchors and drafts:
            try:
                board_path = build_anchor_board(anchors, drafts, out_dir / "anchor-board.png")
            except OSError as exc:
                incomplete("anchor_board", f"Could not build comparison: {exc}")

    failed = any(f["level"] == "FAIL" for f in findings)
    missing = any(f["level"] == "INCOMPLETE" for f in findings)
    if debut:
        incomplete("anchors", "First episode has no approved anchors yet. Review the draft manually.")
    status = "CONTRACT_ONLY" if args.contract_only else "PASS"
    if missing or debut:
        status = "INCOMPLETE"
    if failed:
        status = "FAIL"
    report = {
        "status": status,
        "project": str(proj),
        "contract": str(contract_path),
        "tier": contract.get("tier"),
        "findings": findings,
        "palette_results": palette_results,
        "density_results": density_results,
        "anchor_board": board_path,
    }
    (out_dir / "house-lint-report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")

    print(f"house_lint: {report['status']} (tier={report['tier']}, pngs={len(palette_results)}, html={len(density_results)}, findings={len(findings)})")
    for f in findings:
        print(f"  [{f['level']}] {f['check']}: {f['msg']}")
    if board_path:
        print(f"  anchor board: {board_path}")
    return 1 if failed else (2 if missing else 0)


if __name__ == "__main__":
    sys.exit(main())
