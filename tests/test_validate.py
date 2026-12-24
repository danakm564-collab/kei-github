import shutil
import tempfile
import unittest
from pathlib import Path

from scripts.validate import ROOT, SKILL_REL, validate


class ValidationTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        shutil.copytree(ROOT / "skills", self.root / "skills")
        self.skill = self.root / SKILL_REL

    def tearDown(self):
        self.temp.cleanup()

    def test_valid_bundle(self):
        self.assertEqual(validate(self.root), [])

    def test_bad_name(self):
        source = self.skill / "SKILL.md"
        source.write_text(source.read_text().replace("name: kei-github", "name: bad-name", 1))
        self.assertTrue(any("directory name" in e for e in validate(self.root)))

    def test_missing_reference(self):
        (self.skill / "references/coordination.md").unlink()
        self.assertTrue(any("Missing" in e for e in validate(self.root)))

    def test_bad_relative_link(self):
        source = self.skill / "SKILL.md"
        source.write_text(source.read_text() + "\n[Missing](references/no-file.md)\n")
        self.assertTrue(any("Invalid local skill reference" in e for e in validate(self.root)))

    def test_hardcoded_repo_link(self):
        source = self.skill / "SKILL.md"
        source.write_text(source.read_text() + "\nhttps://github.com/example/private-repo\n")
        self.assertTrue(any("Hard-coded GitHub repository URL" in e for e in validate(self.root)))

    def test_credential_canary(self):
        source = self.skill / "SKILL.md"
        source.write_text(source.read_text() + "\nghp_" + ("X" * 36) + "\n")
        errors = validate(self.root)
        self.assertTrue(any("Possible credential material" in e for e in errors))
        self.assertFalse(any("X" * 36 in e for e in errors))

    def test_invalid_icon(self):
        (self.skill / "assets/icon.svg").write_text("<bad/>")
        self.assertTrue(any("Invalid SVG icon" in e for e in validate(self.root)))


if __name__ == "__main__":
    unittest.main()
