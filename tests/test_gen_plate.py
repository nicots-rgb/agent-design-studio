"""Offline response handling tests. No keys, API or real assets."""
import base64
import io
import json
import pathlib
import runpy
import tempfile
import unittest
from argparse import Namespace
from unittest.mock import patch

from PIL import Image

SCRIPT = pathlib.Path(__file__).resolve().parents[1] / "tools/image/gen_plate.py"


def part(value, **flags):
    buf = io.BytesIO()
    Image.new("RGBA", (3, 2), (value, 1, 2, 128)).save(buf, "PNG")
    return dict(inlineData=dict(mimeType="image/png",
                               data=base64.b64encode(buf.getvalue()).decode()), **flags)


class ImageResponseTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = pathlib.Path(tmp.name)
        self.path = self.root / "result"
        self.fn = runpy.run_path(str(SCRIPT))["run_nb3"]
        self.fn.__globals__.update(resolve_api_key=lambda *_: "test", dpapi_read=lambda *_: "test")
        self.args = Namespace(prompt="test", prompt_file=None, refs=[], aspect="3:2", res="1K",
                              model="offline", dpapi_key_file=None, logo=None, overwrite=False,
                              out=str(self.path))

    def run_mock(self, *candidates):
        doc = dict(candidates=[dict(content=dict(parts=parts)) for parts in candidates])
        response = io.BytesIO(json.dumps(doc).encode())
        with patch("urllib.request.urlopen", return_value=response):
            return self.fn(self.args)

    def test_single_skips_intermediate_and_non_image_parts(self):
        result = self.run_mock([part(9, thought=True), {"text": "skip"},
                                {"inlineData": {"mimeType": "audio/wav", "data": "AA=="}}, part(3)])
        self.assertEqual(result["size"], "3x2")
        self.assertEqual(result["out"], str(self.path.resolve()))
        with Image.open(self.path) as im:
            self.assertEqual(im.getpixel((0, 0)), (3, 1, 2, 128))

    def test_unexpected_count_preserves_prior_output(self):
        self.path.write_bytes(b"prior")
        self.args.overwrite = True
        for parts in ([], [part(0, thought=True)], [part(1), part(2)]):
            with self.assertRaisesRegex(ValueError, "Expected 1"):
                self.run_mock(parts)
            self.assertEqual(self.path.read_bytes(), b"prior")

    def test_ordered_set_and_manifest(self):
        self.args.expect_images = 4
        result = self.run_mock([part(9, thought=True), part(1), part(2)], [part(3), part(4)])
        rows = json.loads(pathlib.Path(result["manifest"]).read_text())["images"]
        self.assertEqual(rows, result["images"])
        self.assertEqual([(r["candidate"], r["part"]) for r in rows], [(1, 2), (1, 3), (2, 1), (2, 2)])
        for i, row in enumerate(rows, 1):
            self.assertTrue(row["alpha"])
            self.assertEqual(row["file"], f"{i:03d}.png")
            with Image.open(self.path / row["file"]) as im:
                self.assertEqual(im.getpixel((0, 0)), (i, 1, 2, 128))

    def test_invalid_or_incomplete_set_leaves_no_partial_files(self):
        self.args.expect_images = 2
        for parts in ([part(1)], [part(1), {"inlineData": {"data": "bad!"}}],
                      [part(1), {"inlineData": {"data": "AA=="}}]):
            with self.assertRaises((ValueError, OSError)):
                self.run_mock(parts)
            self.assertEqual(list(self.root.iterdir()), [])

    def test_rejects_invalid_target_before_request(self):
        with patch("urllib.request.urlopen") as net:
            for args in (dict(expect_images=0), dict(expect_images=2, logo="mark.png"),
                         dict(expect_images=2, overwrite=True)):
                with self.assertRaises(ValueError):
                    self.fn(Namespace(**{**vars(self.args), **args}))
            self.path.mkdir()
            self.args.expect_images = 2
            with self.assertRaises(FileExistsError):
                self.fn(self.args)
            net.assert_not_called()

    def test_single_overwrite_is_explicit(self):
        self.path.write_bytes(b"prior")
        with self.assertRaises(FileExistsError):
            self.run_mock([part(4)])
        self.args.overwrite = True
        self.run_mock([part(4)])
        with Image.open(self.path) as im:
            self.assertEqual(im.getpixel((0, 0))[0], 4)
