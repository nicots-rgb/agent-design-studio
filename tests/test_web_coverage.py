"""Compare synthetic reports without launching a browser."""
import json
import pathlib
import shutil
import subprocess
import tempfile
import unittest

SCRIPT = pathlib.Path(__file__).resolve().parents[1] / "tools/web/slop_check.cjs"


@unittest.skipUnless(shutil.which("node"), "Node required")
class CoverageTests(unittest.TestCase):
    def test_long_single_section_only(self):
        with tempfile.TemporaryDirectory() as tmp:
            paths = []
            for name, heights in [("short", [900]), ("long", [8203]), ("normal", [1800, 950])]:
                report = dict(tool="slop_check", target=name, sizes=[dict(width=1440, height=900)],
                              summary=dict(tellsHit=0, tells=[], packHit=0, copyHit=0),
                              fingerprint=dict(skeleton=" > ".join("hero" for _ in heights)),
                              details=dict(desktop=dict(sections=[dict(height=h) for h in heights])))
                p = pathlib.Path(tmp) / name / "report.json"
                p.parent.mkdir()
                p.write_text(json.dumps(report))
                paths.append(str(p))
            r = subprocess.run(["node", str(SCRIPT), "compare", *paths],
                               capture_output=True, text=True, encoding="utf8", check=True)
            self.assertEqual(r.stdout.count("Limited coverage"), 1)
            self.assertIn("Limited coverage for long", r.stdout)
