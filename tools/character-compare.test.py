"""Offline checks for the optional tb-character tool. Run with Python and Pillow."""
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from PIL import Image, ImageDraw


SCRIPT = Path(__file__).resolve().parents[1] / ".agents/skills/tb-character/scripts/compare.py"


class CompareTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder = Path(tmp.name)
        blank = Image.new("RGB", (80, 100), "white")
        blank.save(self.folder / "blank.png")
        for name, left in (("front", 20), ("narrow", 30)):
            image = blank.copy()
            ImageDraw.Draw(image).rectangle((left, 10, 79-left, 89), fill="black")
            image.save(self.folder / (name + ".png"))

    def compare(self, *args, ok=True):
        result = subprocess.run([sys.executable, "-B", str(SCRIPT), *args], cwd=self.folder,
                                capture_output=True, text=True, check=False)
        self.assertEqual(result.returncode, 0 if ok else 2, result.stderr)
        self.assertNotIn("Traceback", result.stderr)
        return result.stdout

    def test_scale_and_overlay(self):
        measured = self.compare("measure", "front.png", "--height", "1.6", "--rows", "4")
        self.assertIn("20.000 mm per pixel", measured)
        self.assertIn("0.800", measured)
        auto = self.compare("overlay", "front.png", "front.png", "same.png")
        self.assertIn("agree 100.0 %", auto)
        marked = self.compare("overlay", "front.png", "narrow.png", "diff.png",
                              "--ref-marks", "40,10,40,90", "--render-marks", "40,10,40,90")
        self.assertIn("agree 50.0 %", marked)
        with Image.open(self.folder / "diff.png") as diff:
            self.assertEqual(diff.getpixel((205, 50)), (0, 255, 255))

    def test_sheet_and_crop(self):
        self.compare("sheet", "round.png", "2", "80", "A=front.png@0,0,80,100", "B=narrow.png")
        with Image.open(self.folder / "round.png") as sheet:
            self.assertEqual(sheet.size, (184, 142))

    def test_invalid_input_preserves_originals(self):
        source = self.folder / "front.png"
        baseline = source.read_bytes()
        self.compare("measure", "front.png", "--height", "1", "--rows", "0", ok=False)
        self.compare("sheet", "out.png", "1", "10", "A=front.png@0,0,90,110", ok=False)
        self.compare("overlay", "front.png", "narrow.png", "front.png", ok=False)
        self.compare("overlay", "front.png", "narrow.png", "out.png", "--ref-marks", "0,0,0,1", ok=False)
        self.compare("overlay", "front.png", "narrow.png", "out.png",
                     "--ref-marks", "0,0,0,1", "--render-marks", "0,0,0,0", ok=False)
        self.assertEqual(source.read_bytes(), baseline)
        self.assertFalse((self.folder / "out.png").exists())


if __name__ == "__main__":
    unittest.main()
