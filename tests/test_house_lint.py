"""Offline CLI regression tests."""
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

from PIL import Image

SCRIPT = Path(__file__).resolve().parents[1] / "tools" / "qa" / "house_lint.py"


class HouseLintTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        (self.root / "style.md").write_text("red")
        self.contract = dict(tier=2, house_layer="style.md", allowed_palette_hex=["#FF0000"],
                             anchor_frames=["a.png", "b.png"])
        for name in ["draft.png", "a.png", "b.png"]:
            Image.new("RGB", (12, 12), "red").save(self.root / name)

    def check(self, code, status, *args):
        (self.root / "CONTRACT.json").write_text(json.dumps(self.contract))
        result = subprocess.run([sys.executable, "-B", str(SCRIPT), ".", "--out", "qa", *args],
                                cwd=self.root, capture_output=True, text=True)
        self.assertEqual(result.returncode, code, result.stdout + result.stderr)
        report = json.loads((self.root / "qa/house-lint-report.json").read_text())
        self.assertEqual(report["status"], status, report)
        return report

    def test_empty_project_and_html_only(self):
        self.check(2, "INCOMPLETE")
        (self.root / "page.html").write_text("<p>Hi</p>")
        self.check(2, "INCOMPLETE")

    def test_staged_reviews(self):
        self.contract["anchor_frames"] = []
        self.check(0, "CONTRACT_ONLY", "--contract-only")
        self.check(2, "INCOMPLETE", "--png", "draft.png")
        self.check(0, "INCOMPLETE", "--first-episode", "--png", "draft.png")
        self.check(2, "INCOMPLETE", "--first-episode")

    def test_no_silent_skips(self):
        for flag in ["--frames", "--html", "--png"]:
            self.check(2, "INCOMPLETE", "--png", "draft.png", flag, "missing")
        self.contract["anchor_frames"] = ["a.png", "missing.png"]
        self.check(2, "INCOMPLETE", "--first-episode", "--png", "draft.png")

    def test_one_anchor_needs_another(self):
        self.contract["anchor_frames"] = ["a.png"]
        self.check(2, "INCOMPLETE", "--png", "draft.png")

    def test_valid_board(self):
        report = self.check(0, "PASS", "--png", "draft.png")
        self.assertTrue(Path(report["anchor_board"]).is_file())

    def test_drift_overrides_missing_anchors(self):
        self.contract.update(anchor_frames=[], allowed_palette_hex=["#0000FF"])
        self.check(1, "FAIL", "--first-episode", "--png", "draft.png")

    def test_media_failure_before_storyboard(self):
        self.contract["asset_sources"] = [dict(kind="mascot", engine="raw_svg")]
        self.check(1, "FAIL", "--contract-only")


if __name__ == "__main__":
    unittest.main()
