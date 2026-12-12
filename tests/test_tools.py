"""Offline unit tests for agent-design-studio custom tools (zero API/network calls)."""
from __future__ import annotations

import json
import pathlib
import subprocess
import sys
import tempfile
import unittest

from PIL import Image, ImageDraw

REPO_ROOT = pathlib.Path(__file__).resolve().parent.parent
HOUSE_LINT = REPO_ROOT / "tools" / "qa" / "house_lint.py"
LOOP_CHECK = REPO_ROOT / "tools" / "qa" / "loop_check.py"
STRIP = REPO_ROOT / "tools" / "qa" / "strip.py"
GEN_PLATE = REPO_ROOT / "tools" / "image" / "gen_plate.py"
AUDIT = REPO_ROOT / "tools" / "qa" / "browser_launch_audit.py"
LOOK_DRAW = REPO_ROOT / "tools" / "look" / "look_draw.py"


class TestAgentDesignStudioTools(unittest.TestCase):
    def test_cli_help_smoke(self) -> None:
        for script in (HOUSE_LINT, LOOP_CHECK, STRIP, GEN_PLATE, LOOK_DRAW):
            r = subprocess.run([sys.executable, str(script), "--help"], capture_output=True, text=True)
            self.assertEqual(r.returncode, 0, f"{script.name} --help failed: {r.stderr}")

    def test_house_lint_pass_and_anchor_board(self) -> None:
        with tempfile.TemporaryDirectory() as td:
            base = pathlib.Path(td)
            anchor = base / "anchor.png"
            im = Image.new("RGB", (480, 270), (14, 17, 22))
            d = ImageDraw.Draw(im)
            d.rectangle([30, 30, 160, 120], fill=(16, 185, 129))
            d.ellipse([220, 60, 340, 180], fill=(217, 119, 6))
            im.save(anchor)
            second = base / "alternate.png"
            im.transpose(Image.Transpose.FLIP_LEFT_RIGHT).save(second)

            proj = base / "proj_ok"
            (proj / "frames").mkdir(parents=True)
            im.save(proj / "frames" / "f01.png")
            (proj / "index.html").write_text("<html><body><h1>Clean Beat</h1><p>Short line</p></body></html>", encoding="utf-8")
            (proj / "CONTRACT.json").write_text(json.dumps({
                "tier": 2,
                "house_layer": str(REPO_ROOT / "skills" / "studio" / "SKILL.md"),
                "allowed_palette_hex": ["#0E1116", "#E5E7EB", "#10B981", "#D97706"],
                "max_hue_drift_pct": 5.0,
                "max_text_nodes": 10,
                "anchor_frames": [str(anchor), str(second)],
                "asset_sources": [{"name": "hero", "kind": "illustration", "engine": "nb3"}],
            }), encoding="utf-8")

            out = base / "out_ok"
            r = subprocess.run([sys.executable, str(HOUSE_LINT), str(proj), "--out", str(out)], capture_output=True, text=True)
            self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
            self.assertTrue((out / "anchor-board.png").is_file())

    def test_house_lint_catches_drift_density_and_raw_svg(self) -> None:
        with tempfile.TemporaryDirectory() as td:
            base = pathlib.Path(td)
            proj = base / "proj_bad"
            (proj / "frames").mkdir(parents=True)
            im = Image.new("RGB", (480, 270), (110, 185, 255))
            ImageDraw.Draw(im).ellipse([320, 20, 440, 140], fill=(255, 230, 45))
            im.save(proj / "frames" / "f01.png")
            labels = "".join(f"<span>Label {i}</span>" for i in range(16))
            (proj / "index.html").write_text(f"<html><body>{labels}</body></html>", encoding="utf-8")
            (proj / "CONTRACT.json").write_text(json.dumps({
                "tier": 2,
                "house_layer": str(REPO_ROOT / "skills" / "studio" / "SKILL.md"),
                "allowed_palette_hex": ["#0E1116", "#10B981"],
                "max_hue_drift_pct": 4.0,
                "max_text_nodes": 10,
                "anchor_frames": [],
                "asset_sources": [{"name": "mascot", "kind": "character", "engine": "raw_svg"}],
            }), encoding="utf-8")

            out = base / "out_bad"
            r = subprocess.run([sys.executable, str(HOUSE_LINT), str(proj), "--out", str(out)], capture_output=True, text=True)
            self.assertEqual(r.returncode, 1)
            rep = json.loads((out / "house-lint-report.json").read_text(encoding="utf-8"))
            self.assertEqual({f["check"] for f in rep["findings"]}, {"media_split", "palette_hue", "text_density", "anchors"})

    def test_browser_launch_audit_flags_unsafe_puppeteer(self) -> None:
        with tempfile.TemporaryDirectory() as td:
            d = pathlib.Path(td)
            (d / "bad.cjs").write_text(
                'const puppeteer = require("puppeteer-core");\npuppeteer.launch({ headless: true });\n',
                encoding="utf-8",
            )
            r = subprocess.run([sys.executable, str(AUDIT), str(d)], capture_output=True, text=True)
            self.assertEqual(r.returncode, 1)
            self.assertIn("UNSAFE", r.stdout)

    def test_node_syntax_check_on_js_tools(self) -> None:
        for js in (REPO_ROOT / "tools" / "qa" / "chrome_launch.cjs", REPO_ROOT / "tools" / "web" / "slop_check.cjs"):
            txt = js.read_text(encoding="utf-8")
            self.assertIn('"use strict";', txt)
            self.assertGreater(len(txt), 5000)


if __name__ == "__main__":
    unittest.main()
